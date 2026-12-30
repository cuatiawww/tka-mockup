"""Bulk synchronizer to pull real Indonesian schools (SD, SMP, SMA, SMK) from public API into PostgreSQL."""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
import time
from datetime import datetime, timezone
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request as UrlRequest, urlopen
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.master_data import MasterDataSource, SchoolImportBatch
from app.models.registration import AuditLog, Level, School
from app.models.user import User
from app.services.school_sync import (
    ExternalSchoolApiError,
    apply_school_import_batch,
    fetch_external_schools,
    normalize_external_row,
    stage_school_import_batch,
)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _fetch_large_page(
    base_url: str,
    *,
    level_form: str,
    page: int,
    per_page: int = 5000,
    timeout_seconds: float = 30.0,
) -> tuple[list[dict], int]:
    """Fetch a large paginated chunk (up to 5,000 rows) directly from api-sekolah-indonesia."""
    url = f"{base_url.rstrip('/')}/sekolah/{level_form}?{urlencode({'page': page, 'perPage': per_page})}"
    req = UrlRequest(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "GarudaCerdas-MasterData-NationalSync/1.0",
        },
        method="GET",
    )
    try:
        with urlopen(req, timeout=timeout_seconds) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
    except (HTTPError, URLError, TimeoutError, OSError, json.JSONDecodeError) as exc:
        raise ExternalSchoolApiError(f"Gagal menarik {level_form} halaman {page}: {exc}") from exc

    rows = payload.get("dataSekolah") or payload.get("data") or []
    total = int(payload.get("total_data") or len(rows))
    return ([r for r in rows if isinstance(r, dict)], total)


def _bulk_upsert_normalized_schools(
    db: Session,
    *,
    rows: list[dict],
    source_id: UUID,
    level_id_by_code: dict[str, UUID],
    now: datetime,
) -> int:
    """Fast PostgreSQL INSERT ... ON CONFLICT (npsn) DO UPDATE in 1,000-row batches."""
    dedup_by_npsn: dict[str, dict] = {}
    for raw in rows:
        norm, errors = normalize_external_row(raw)
        npsn = norm.get("npsn")
        lv_code = norm.get("level_code")
        if errors or not npsn or not lv_code or lv_code not in level_id_by_code:
            continue
        dedup_by_npsn[npsn] = {
            "npsn": npsn,
            "name": norm["name"][:200],
            "level_id": level_id_by_code[lv_code],
            "city": norm["city"][:80],
            "province": norm["province"][:80],
            "form_code": (norm.get("form_code") or lv_code)[:20],
            "ownership": norm.get("ownership"),
            "address": norm.get("address"),
            "status": "ACTIVE",
            "source_id": source_id,
            "external_id": norm.get("external_id"),
            "last_synced_at": now,
            "created_at": now,
            "updated_at": now,
        }

    records = list(dedup_by_npsn.values())
    if not records:
        return 0

    chunk_size = 1000
    for i in range(0, len(records), chunk_size):
        chunk = records[i : i + chunk_size]
        stmt = pg_insert(School).values(chunk)
        stmt = stmt.on_conflict_do_update(
            index_elements=[School.npsn],
            set_={
                "name": stmt.excluded.name,
                "city": stmt.excluded.city,
                "province": stmt.excluded.province,
                "form_code": stmt.excluded.form_code,
                "ownership": stmt.excluded.ownership,
                "address": stmt.excluded.address,
                "source_id": stmt.excluded.source_id,
                "last_synced_at": stmt.excluded.last_synced_at,
                "updated_at": stmt.excluded.updated_at,
            },
        )
        db.execute(stmt)
    db.commit()
    return len(records)


def run_full_national_sync(
    db: Session,
    *,
    actor_user_id: UUID,
    levels: list[str] | None = None,
    per_page: int = 5000,
    max_pages_per_level: int = 40,
    source_code: str = "API_SEKOLAH_WANRABBAE",
) -> dict:
    """Sync the complete Indonesian national school directory (SD, SMP, SMA, SMK) into PostgreSQL."""
    source = db.scalar(select(MasterDataSource).where(MasterDataSource.code == source_code))
    if not source or not source.base_url or not source.enabled:
        raise ExternalSchoolApiError("Sumber API Sekolah Indonesia belum aktif atau belum terdaftar.")

    level_id_by_code = {lv.code.upper(): lv.id for lv in db.scalars(select(Level)).all()}
    target_levels = levels or ["SMA", "SMK", "SMP", "SD"]
    now = _utcnow()

    per_level_stats: dict[str, int] = {}
    errors: list[str] = []

    for form in target_levels:
        form_upserted = 0
        page = 1
        while page <= max_pages_per_level:
            try:
                chunk, total_reported = _fetch_large_page(
                    source.base_url,
                    level_form=form,
                    page=page,
                    per_page=per_page,
                )
            except ExternalSchoolApiError as exc:
                errors.append(str(exc))
                print(f"[national_sync] WARN {exc}", flush=True)
                break

            if not chunk:
                break

            count = _bulk_upsert_normalized_schools(
                db,
                rows=chunk,
                source_id=source.id,
                level_id_by_code=level_id_by_code,
                now=now,
            )
            form_upserted += count
            print(
                f"[national_sync] {form} page {page}: +{count} upserted (running={form_upserted}/{total_reported})",
                flush=True,
            )
            if len(chunk) < per_page or (page * per_page) >= total_reported:
                break
            page += 1
            time.sleep(0.15)

        per_level_stats[form] = form_upserted

    total_schools_in_db = int(db.scalar(select(func.count(School.id))) or 0)

    # Record 1 summary APPLIED batch in school_import_batches + audit_logs
    checksum = hashlib.sha256(
        f"national-sync:{now.date().isoformat()}:{total_schools_in_db}".encode("utf-8")
    ).hexdigest()
    if not db.scalar(
        select(SchoolImportBatch).where(
            SchoolImportBatch.source_id == source.id,
            SchoolImportBatch.checksum == checksum,
        )
    ):
        batch = SchoolImportBatch(
            source_id=source.id,
            uploaded_by=actor_user_id,
            checksum=checksum,
            status="APPLIED",
            approved_by=actor_user_id,
            approved_at=now,
            applied_at=now,
            summary={
                "mode": "national_bulk_sync",
                "new": sum(per_level_stats.values()),
                "update": 0,
                "skip": 0,
                "conflict": 0,
                "invalid": 0,
                "per_level": per_level_stats,
                "total_schools_in_db": total_schools_in_db,
            },
        )
        db.add(batch)
        db.flush()
        db.add(
            AuditLog(
                actor_user_id=actor_user_id,
                action="SCHOOL_NATIONAL_SYNC_APPLIED",
                object_type="school_import_batch",
                object_id=batch.id,
                request_id="cli-national-sync",
                event_metadata={
                    "per_level": per_level_stats,
                    "total_schools_in_db": total_schools_in_db,
                },
            )
        )
        db.commit()

    return {
        "per_level": per_level_stats,
        "total_schools_in_db": total_schools_in_db,
        "errors": errors,
    }


def run_bulk_sync(
    db: Session,
    *,
    actor_user_id: UUID,
    levels: list[str] | None = None,
    pages_per_level: int = 3,
    per_page: int = 50,
    start_page: int = 1,
    source_code: str = "API_SEKOLAH_WANRABBAE",
    request_id: str = "bulk-sync",
) -> dict:
    """Pull paginated schools across SD/SMP/SMA/SMK via staged import batches (used by web UI)."""
    source = db.scalar(select(MasterDataSource).where(MasterDataSource.code == source_code))
    if not source or not source.base_url or not source.enabled:
        raise ExternalSchoolApiError("Sumber API Sekolah Indonesia belum aktif atau belum terdaftar.")

    target_levels = levels or ["SD", "SMP", "SMA", "SMK"]
    fetched_total = 0
    applied_new_total = 0
    applied_update_total = 0
    skipped_batches = 0
    errors: list[str] = []

    for form in target_levels:
        form_rows: list[dict] = []
        for p in range(start_page, start_page + pages_per_level):
            try:
                chunk = fetch_external_schools(
                    source.base_url,
                    mode="level",
                    level_form=form,
                    page=p,
                    per_page=per_page,
                    timeout_seconds=12.0,
                )
            except ExternalSchoolApiError as exc:
                errors.append(f"{form} hal.{p}: {exc}")
                break

            if not chunk:
                break
            form_rows.extend(chunk)
            fetched_total += len(chunk)
            time.sleep(0.15)

        if not form_rows:
            continue

        batch, reused = stage_school_import_batch(
            db,
            source=source,
            uploaded_by=actor_user_id,
            raw_rows=form_rows,
            request_id=f"{request_id}-{form.lower()}",
        )
        if reused and batch.status == "APPLIED":
            skipped_batches += 1
            continue

        if batch.status in {"STAGED", "VALIDATED"}:
            batch.status = "APPROVED"
            batch.approved_by = actor_user_id
            db.commit()

        if batch.status == "APPROVED":
            applied = apply_school_import_batch(
                db,
                batch=batch,
                actor_user_id=actor_user_id,
                request_id=f"{request_id}-{form.lower()}",
            )
            summary = applied.summary or {}
            applied_new_total += int(summary.get("applied_new", 0))
            applied_update_total += int(summary.get("applied_update", 0))

    total_schools_in_db = db.scalar(select(func.count(School.id))) or 0
    return {
        "levels": target_levels,
        "pages_per_level": pages_per_level,
        "per_page": per_page,
        "start_page": start_page,
        "fetched_total": fetched_total,
        "applied_new": applied_new_total,
        "applied_update": applied_update_total,
        "skipped_batches": skipped_batches,
        "total_schools_in_db": int(total_schools_in_db),
        "errors": errors,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Sync Indonesian schools from public API")
    parser.add_argument("--all", action="store_true", help="Pull ALL Indonesian schools (SD/SMP/SMA/SMK)")
    parser.add_argument("--per-page", type=int, default=5000, help="Schools per page for --all (default 5000)")
    parser.add_argument("--pages", type=int, default=4, help="Pages per level for non-all mode")
    args = parser.parse_args()

    db = SessionLocal()
    try:
        admin = db.scalar(
            select(User).where(User.role == "super_admin").order_by(User.created_at.asc())
        )
        if not admin:
            print("[sync_public_schools] No super_admin user found; run seed first.", file=sys.stderr)
            sys.exit(1)

        if args.all:
            result = run_full_national_sync(
                db,
                actor_user_id=admin.id,
                per_page=args.per_page,
            )
        else:
            result = run_bulk_sync(
                db,
                actor_user_id=admin.id,
                pages_per_level=args.pages,
                per_page=50,
                request_id="cli-bulk-sync",
            )
        print(f"[sync_public_schools] Done: {result}", flush=True)
    finally:
        db.close()


if __name__ == "__main__":
    main()
