"""GC-04 External Indonesian School API connector, normalizer & staging batch engine."""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timezone
from typing import Any
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request as UrlRequest, urlopen
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.master_data import (
    MasterDataSource,
    Region,
    SchoolImportBatch,
    SchoolImportRow,
)
from app.models.registration import AuditLog, Level, School, StudentProfile


class ExternalSchoolApiError(Exception):
    """Raised when an external Indonesian school directory API fails or times out."""


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _clean_str(val: Any) -> str:
    if val is None:
        return ""
    return re.sub(r"\s+", " ", str(val)).strip()


def _clean_code(val: Any) -> str:
    if val is None:
        return ""
    return str(val).strip()


def _clean_province(name: str) -> str:
    cleaned = _clean_str(name)
    if cleaned.lower().startswith("prov. "):
        cleaned = cleaned[6:].strip()
    if cleaned.upper() == "D.K.I. JAKARTA":
        return "DKI Jakarta"
    if cleaned.upper() == "D.I. YOGYAKARTA":
        return "DI Yogyakarta"
    return cleaned


def map_form_to_level_code(form_code: str) -> str | None:
    code = _clean_str(form_code).upper()
    if code in {"SD", "MI", "SDLB"}:
        return "SD"
    if code in {"SMP", "MTS", "SMPLB"}:
        return "SMP"
    if code in {"SMA", "MA", "SMK", "SMALB", "SMA_SMK"}:
        return "SMA"
    return None


def map_ownership(raw_status: Any) -> str | None:
    code = _clean_str(raw_status).upper()
    if code in {"N", "NEGERI"}:
        return "NEGERI"
    if code in {"S", "SWASTA"}:
        return "SWASTA"
    return None


def fetch_external_schools(
    base_url: str,
    *,
    mode: str = "search",
    query: str | None = None,
    npsn: str | None = None,
    level_form: str | None = None,
    page: int = 1,
    per_page: int = 20,
    timeout_seconds: float = 8.0,
) -> list[dict[str, Any]]:
    """Fetch schools from api-sekolah-indonesia (zero PII sent externally)."""
    root = base_url.rstrip("/")
    per_page = max(1, min(per_page, 50))
    page = max(1, page)

    if mode == "npsn" and npsn:
        url = f"{root}/sekolah?{urlencode({'npsn': _clean_code(npsn)})}"
    elif mode == "level" and level_form:
        safe_form = _clean_str(level_form).upper()
        if safe_form not in {"SD", "SMP", "SMA", "SMK"}:
            safe_form = "SMA"
        url = f"{root}/sekolah/{safe_form}?{urlencode({'page': page, 'perPage': per_page})}"
    elif query and len(_clean_str(query)) >= 2:
        url = f"{root}/sekolah/s?{urlencode({'sekolah': _clean_str(query), 'page': page, 'perPage': per_page})}"
    else:
        url = f"{root}/sekolah?{urlencode({'page': page, 'perPage': per_page})}"

    req = UrlRequest(
        url,
        headers={
            "Accept": "application/json",
            "User-Agent": "GarudaCerdas-MasterData/1.0",
        },
        method="GET",
    )
    try:
        with urlopen(req, timeout=timeout_seconds) as resp:
            raw_bytes = resp.read()
            payload = json.loads(raw_bytes.decode("utf-8"))
    except HTTPError as exc:
        raise ExternalSchoolApiError(
            f"Sumber data eksternal mengembalikan status HTTP {exc.code}."
        ) from exc
    except (URLError, TimeoutError, OSError) as exc:
        raise ExternalSchoolApiError(
            "Sumber data eksternal sedang tidak dapat dijangkau atau timeout. Data lokal tetap dapat digunakan."
        ) from exc
    except json.JSONDecodeError as exc:
        raise ExternalSchoolApiError("Format respons sumber data eksternal tidak valid.") from exc

    rows = payload.get("dataSekolah") or payload.get("data") or []
    if not isinstance(rows, list):
        return []
    return [r for r in rows if isinstance(r, dict)][:per_page]


def normalize_external_row(raw: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    """Normalize either api-sekolah-indonesia or manual CSV/JSON row to canonical GC-04 format."""
    errors: list[str] = []

    npsn = _clean_code(raw.get("npsn")) or None
    name = _clean_str(raw.get("sekolah") or raw.get("name") or raw.get("nama"))
    form_code = _clean_str(raw.get("bentuk") or raw.get("form_code") or raw.get("jenjang")).upper()
    level_code = map_form_to_level_code(form_code) or map_form_to_level_code(
        raw.get("level_code") or ""
    )
    ownership = map_ownership(raw.get("status") or raw.get("ownership"))
    province = _clean_province(raw.get("propinsi") or raw.get("province") or raw.get("provinsi") or "")
    city = _clean_str(
        raw.get("kabupaten_kota") or raw.get("city") or raw.get("kabupaten") or ""
    )
    district = _clean_str(raw.get("kecamatan") or raw.get("district") or "")
    address = _clean_str(raw.get("alamat_jalan") or raw.get("address") or raw.get("alamat")) or None
    external_id = _clean_code(raw.get("id") or raw.get("external_id")) or None

    kode_prop = _clean_code(raw.get("kode_prop")) or None
    kode_kab = _clean_code(raw.get("kode_kab_kota")) or None
    kode_kec = _clean_code(raw.get("kode_kec")) or None

    if not name:
        errors.append("Nama sekolah wajib diisi.")
    if not level_code:
        errors.append(f"Bentuk/jenjang '{form_code or '-'}' belum termasuk cakupan SD/SMP/SMA.")
    if not province:
        errors.append("Provinsi wajib diisi.")
    if not city:
        errors.append("Kabupaten/Kota wajib diisi.")
    if npsn and len(npsn) > 32:
        errors.append("Panjang NPSN melebihi 32 karakter.")

    normalized = {
        "npsn": npsn,
        "name": name,
        "form_code": form_code or level_code,
        "level_code": level_code,
        "ownership": ownership,
        "province": province,
        "city": city,
        "district": district or None,
        "address": address,
        "external_id": external_id,
        "kode_prop": kode_prop,
        "kode_kab_kota": kode_kab,
        "kode_kec": kode_kec,
    }
    return normalized, errors


def _snapshot_school(school: School, level_code: str) -> dict[str, Any]:
    return {
        "id": str(school.id),
        "npsn": school.npsn,
        "name": school.name,
        "level_code": level_code,
        "city": school.city,
        "province": school.province,
        "form_code": school.form_code,
        "ownership": school.ownership,
        "address": school.address,
        "status": school.status,
    }


def _upsert_region_hierarchy(
    db: Session,
    namespace: str,
    normalized: dict[str, Any],
) -> UUID | None:
    """Upsert PROVINCE -> REGENCY -> DISTRICT preserving leading-zero external codes."""
    parent_id: UUID | None = None
    leaf_id: UUID | None = None

    chain = [
        ("PROVINCE", normalized.get("kode_prop"), normalized.get("province")),
        ("REGENCY", normalized.get("kode_kab_kota"), normalized.get("city")),
        ("DISTRICT", normalized.get("kode_kec"), normalized.get("district")),
    ]
    for kind, ext_code, label in chain:
        if not ext_code or not label:
            continue
        reg = db.scalar(
            select(Region).where(
                Region.source_namespace == namespace,
                Region.external_code == ext_code,
            )
        )
        if not reg:
            reg = Region(
                parent_id=parent_id,
                kind=kind,
                source_namespace=namespace,
                external_code=ext_code,
                name=label,
            )
            db.add(reg)
            db.flush()
        parent_id = reg.id
        leaf_id = reg.id
    return leaf_id


def stage_school_import_batch(
    db: Session,
    *,
    source: MasterDataSource,
    uploaded_by: UUID,
    raw_rows: list[dict[str, Any]],
    request_id: str,
) -> tuple[SchoolImportBatch, bool]:
    """Create (or return existing idempotent) staged school import batch with diff preview."""
    canonical_bytes = json.dumps(raw_rows, sort_keys=True, ensure_ascii=False).encode("utf-8")
    checksum = hashlib.sha256(canonical_bytes).hexdigest()

    existing_batch = db.scalar(
        select(SchoolImportBatch).where(
            SchoolImportBatch.source_id == source.id,
            SchoolImportBatch.checksum == checksum,
        )
    )
    if existing_batch:
        return existing_batch, True

    levels_by_code = {lv.code: lv for lv in db.scalars(select(Level)).all()}
    levels_by_id = {lv.id: lv.code for lv in levels_by_code.values()}

    batch = SchoolImportBatch(
        source_id=source.id,
        uploaded_by=uploaded_by,
        checksum=checksum,
        status="STAGED",
        summary={},
    )
    db.add(batch)
    db.flush()

    counts = {"total": 0, "new": 0, "update": 0, "skip": 0, "conflict": 0, "invalid": 0}
    seen_npsns: set[str] = set()

    for idx, raw in enumerate(raw_rows, start=1):
        counts["total"] += 1
        norm, errors = normalize_external_row(raw)
        action = "NEW"
        before_data: dict[str, Any] | None = None
        target_school_id: UUID | None = None

        npsn = norm["npsn"]
        if npsn and npsn in seen_npsns:
            errors.append(f"Duplikat NPSN {npsn} di dalam batch yang sama.")
        if npsn:
            seen_npsns.add(npsn)

        if errors:
            action = "INVALID"
            counts["invalid"] += 1
        else:
            existing: School | None = None
            if npsn:
                existing = db.scalar(select(School).where(School.npsn == npsn))
            elif norm["external_id"]:
                existing = db.scalar(
                    select(School).where(
                        School.source_id == source.id,
                        School.external_id == norm["external_id"],
                    )
                )

            if existing:
                existing_level = levels_by_id.get(existing.level_id, "")
                before_data = _snapshot_school(existing, existing_level)
                target_school_id = existing.id

                if existing_level != norm["level_code"]:
                    action = "CONFLICT"
                    errors.append(
                        f"Konflik jenjang untuk NPSN {npsn}: lokal={existing_level}, sumber={norm['level_code']}."
                    )
                    counts["conflict"] += 1
                elif (
                    existing.name == norm["name"]
                    and existing.city == norm["city"]
                    and existing.province == norm["province"]
                    and (existing.form_code or "") == (norm["form_code"] or "")
                    and (existing.ownership or "") == (norm["ownership"] or "")
                    and (existing.address or "") == (norm["address"] or "")
                ):
                    action = "SKIP"
                    counts["skip"] += 1
                else:
                    action = "UPDATE"
                    counts["update"] += 1
            else:
                action = "NEW"
                counts["new"] += 1

        db.add(
            SchoolImportRow(
                batch_id=batch.id,
                row_no=idx,
                raw_data=raw,
                normalized_data=norm,
                errors=errors,
                action=action,
                before_data=before_data,
                after_data=None,
                target_school_id=target_school_id,
            )
        )

    batch.summary = counts
    batch.status = "VALIDATED" if counts["total"] > 0 else "FAILED"

    db.add(
        AuditLog(
            actor_user_id=uploaded_by,
            action="SCHOOL_IMPORT_STAGED",
            object_type="school_import_batch",
            object_id=batch.id,
            request_id=request_id,
            event_metadata={"source_code": source.code, "summary": counts},
        )
    )
    db.commit()
    db.refresh(batch)
    return batch, False


def apply_school_import_batch(
    db: Session,
    *,
    batch: SchoolImportBatch,
    actor_user_id: UUID,
    request_id: str,
) -> SchoolImportBatch:
    """Apply an APPROVED batch atomically to PostgreSQL `schools` & `regions`."""
    now = _utcnow()
    source = db.get(MasterDataSource, batch.source_id)
    namespace = source.code.lower() if source else "external"
    levels_by_code = {lv.code: lv for lv in db.scalars(select(Level)).all()}

    rows = list(
        db.scalars(
            select(SchoolImportRow)
            .where(SchoolImportRow.batch_id == batch.id)
            .order_by(SchoolImportRow.row_no.asc())
        ).all()
    )

    applied_new = 0
    applied_update = 0

    for row in rows:
        if row.action not in {"NEW", "UPDATE"}:
            continue
        norm = row.normalized_data
        lv = levels_by_code.get(norm.get("level_code", ""))
        if not lv:
            continue

        region_id = _upsert_region_hierarchy(db, namespace, norm)

        if row.action == "NEW":
            # Safety guard if NPSN appeared since staging
            if norm.get("npsn"):
                dup = db.scalar(select(School).where(School.npsn == norm["npsn"]))
                if dup:
                    row.action = "CONFLICT"
                    row.errors = [*row.errors, "NPSN sudah terdaftar sebelum batch diterapkan."]
                    continue
            school = School(
                npsn=norm.get("npsn"),
                name=norm["name"],
                level_id=lv.id,
                city=norm["city"],
                province=norm["province"],
                region_id=region_id,
                form_code=norm.get("form_code"),
                ownership=norm.get("ownership"),
                address=norm.get("address"),
                status="ACTIVE",
                source_id=batch.source_id,
                external_id=norm.get("external_id"),
                last_synced_at=now,
            )
            db.add(school)
            db.flush()
            row.target_school_id = school.id
            row.after_data = _snapshot_school(school, lv.code)
            applied_new += 1
        elif row.action == "UPDATE" and row.target_school_id:
            school = db.get(School, row.target_school_id)
            if not school:
                continue
            school.name = norm["name"]
            school.city = norm["city"]
            school.province = norm["province"]
            if region_id:
                school.region_id = region_id
            school.form_code = norm.get("form_code")
            school.ownership = norm.get("ownership")
            school.address = norm.get("address")
            school.source_id = batch.source_id
            if norm.get("external_id"):
                school.external_id = norm["external_id"]
            school.last_synced_at = now
            db.flush()
            row.after_data = _snapshot_school(school, lv.code)
            applied_update += 1

    batch.status = "APPLIED"
    batch.applied_at = now
    batch.summary = {
        **(batch.summary or {}),
        "applied_new": applied_new,
        "applied_update": applied_update,
    }

    db.add(
        AuditLog(
            actor_user_id=actor_user_id,
            action="SCHOOL_IMPORT_APPLIED",
            object_type="school_import_batch",
            object_id=batch.id,
            request_id=request_id,
            event_metadata={"applied_new": applied_new, "applied_update": applied_update},
        )
    )
    db.commit()
    db.refresh(batch)
    return batch


def rollback_school_import_batch(
    db: Session,
    *,
    batch: SchoolImportBatch,
    actor_user_id: UUID,
    request_id: str,
) -> SchoolImportBatch:
    """Safely rollback an APPLIED batch without breaking student_profiles foreign keys."""
    rows = list(
        db.scalars(
            select(SchoolImportRow)
            .where(SchoolImportRow.batch_id == batch.id)
            .order_by(SchoolImportRow.row_no.desc())
        ).all()
    )

    reverted_updates = 0
    deactivated_new = 0
    deleted_new = 0

    for row in rows:
        if not row.target_school_id:
            continue
        school = db.get(School, row.target_school_id)
        if not school:
            continue

        if row.action == "UPDATE" and row.before_data:
            school.name = row.before_data.get("name", school.name)
            school.city = row.before_data.get("city", school.city)
            school.province = row.before_data.get("province", school.province)
            school.form_code = row.before_data.get("form_code")
            school.ownership = row.before_data.get("ownership")
            school.address = row.before_data.get("address")
            school.status = row.before_data.get("status", "ACTIVE")
            reverted_updates += 1
        elif row.action == "NEW":
            ref_count = db.scalar(
                select(func.count(StudentProfile.id)).where(
                    StudentProfile.school_id == school.id
                )
            ) or 0
            if ref_count > 0:
                school.status = "INACTIVE"
                deactivated_new += 1
            else:
                row.target_school_id = None
                db.flush()
                db.delete(school)
                deleted_new += 1

    batch.status = "ROLLED_BACK"
    batch.summary = {
        **(batch.summary or {}),
        "rollback": {
            "reverted_updates": reverted_updates,
            "deactivated_new": deactivated_new,
            "deleted_new": deleted_new,
        },
    }

    db.add(
        AuditLog(
            actor_user_id=actor_user_id,
            action="SCHOOL_IMPORT_ROLLED_BACK",
            object_type="school_import_batch",
            object_id=batch.id,
            request_id=request_id,
            event_metadata=batch.summary["rollback"],
        )
    )
    db.commit()
    db.refresh(batch)
    return batch
