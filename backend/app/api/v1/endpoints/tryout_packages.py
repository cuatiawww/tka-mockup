"""GC-06 Paket Try Out FastAPI endpoints: Versioned Packages, Blueprint Validation, Atomic Publish, Catalog & Pilot Grants."""

from __future__ import annotations

import hashlib
import json
import re
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Any, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.api.v1.deps import AuthBundle, get_full_scope_bundle
from app.api.v1.endpoints.question_bank import sanitize_rich_html
from app.db.session import get_db
from app.models.academic import Subject
from app.models.integration import PackageValidationRun
from app.models.master_data import AcademicYear
from app.models.question_bank import QuestionBankItem, QuestionKey, QuestionOption, QuestionVersion
from app.models.registration import AuditLog, Grade, Level, StudentProfile
from app.models.tryout_packages import (
    PackagePublicationLog,
    PackageQuestionItem,
    PackageSection,
    StudentPackageGrant,
    TryoutPackage,
    TryoutPackageVersion,
)
from app.models.user import User

router = APIRouter(tags=["tryout-packages"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _req_id(request: Request) -> str:
    return request.headers.get("X-Request-Id") or str(uuid4())


def _require_pkg_editor(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN", "GURU", "TEACHER"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Anda tidak memiliki akses ke pengelolaan Paket Try Out.",
    )


def _require_pkg_publisher(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Hanya Admin / Publisher yang berwenang mempublikasikan, mengarsipkan, atau memberikan hak akses paket.",
    )


def _slugify(title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower().strip()).strip("-")
    return (base or "paket-tryout")[:95]


def _generate_package_code(db: Session, level_code: str) -> str:
    total = int(db.scalar(select(func.count(TryoutPackage.id))) or 0)
    seq = total + 1
    prefix = f"PKG-{level_code.upper()[:3]}"
    while True:
        cand = f"{prefix}-{seq:03d}"
        if not db.scalar(select(TryoutPackage.id).where(TryoutPackage.code == cand)):
            return cand
        seq += 1


def _generate_unique_slug(db: Session, title: str, preferred: str | None = None) -> str:
    base = _slugify(preferred or title)
    cand = base
    n = 2
    while db.scalar(select(TryoutPackage.id).where(TryoutPackage.slug == cand)):
        cand = f"{base[:90]}-{n}"
        n += 1
    return cand


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------


class SectionItemIn(BaseModel):
    question_version_id: UUID
    position: int = Field(ge=1)
    points: float = Field(default=1.0, gt=0)


class SectionIn(BaseModel):
    subject_id: str = Field(min_length=1, max_length=64)
    section_type: Literal["REQUIRED", "ELECTIVE"] = "REQUIRED"
    position: int = Field(ge=1)
    target_count: int = Field(ge=1, le=200)
    items: list[SectionItemIn] = Field(default_factory=list)


class PackageSaveIn(BaseModel):
    code: str | None = Field(default=None, max_length=32)
    slug: str | None = Field(default=None, max_length=120)
    title: str = Field(min_length=3, max_length=200)
    description: str | None = None
    level_id: UUID
    grade_id: UUID
    academic_year_id: UUID
    access_type: Literal["PILOT_FREE", "PAID", "VOUCHER"] = "PILOT_FREE"
    price_idr: int = Field(default=0, ge=0)
    duration_seconds: int = Field(default=1500, ge=60, le=28800)
    max_attempts: int = Field(default=1, ge=1, le=50)
    opens_at: datetime | None = None
    closes_at: datetime | None = None
    access_days: int = Field(default=30, ge=1, le=365)
    selection_mode: Literal["FIXED", "RANDOM_BLUEPRINT"] = "FIXED"
    scoring_policy: str = Field(default="EXACT_MATCH_V1", max_length=32)
    release_policy: dict[str, Any] = Field(
        default_factory=lambda: {
            "show_score_immediately": True,
            "show_explanation_after_submit": True,
            "hide_key_during_exam": True,
        }
    )
    sections: list[SectionIn] = Field(default_factory=list)
    revision_no: int | None = None


class PublishPackageIn(BaseModel):
    revision_no: int | None = None
    expected_input_hash: str | None = Field(default=None, max_length=64)
    note: str | None = Field(default=None, max_length=500)


class ArchivePackageIn(BaseModel):
    note: str = Field(default="Diarsipkan oleh pengelola paket", min_length=3, max_length=500)


class PilotGrantCreateIn(BaseModel):
    student_id: UUID
    package_version_id: UUID
    source_type: Literal["PILOT_ADMIN", "VOUCHER"] = "PILOT_ADMIN"
    source_ref: str = Field(min_length=2, max_length=100)
    access_days: int | None = Field(default=None, ge=1, le=365)
    max_attempts: int | None = Field(default=None, ge=1, le=50)
    note: str | None = Field(default=None, max_length=500)


class GrantRevokeIn(BaseModel):
    reason: str = Field(min_length=3, max_length=500)


# ---------------------------------------------------------------------------
# Validation & Serialization Helpers
# ---------------------------------------------------------------------------


def _validate_package_metadata(
    db: Session,
    *,
    level_id: UUID,
    grade_id: UUID,
    academic_year_id: UUID,
    access_type: str,
    price_idr: int,
    opens_at: datetime | None,
    closes_at: datetime | None,
) -> tuple[Level, Grade, AcademicYear]:
    lv = db.get(Level, level_id)
    gr = db.get(Grade, grade_id)
    ay = db.get(AcademicYear, academic_year_id)
    if not lv or not gr or gr.level_id != lv.id:
        raise HTTPException(status_code=422, detail="Pasangan jenjang dan kelas tidak cocok.")
    if not ay:
        raise HTTPException(status_code=422, detail="Tahun ajaran tidak ditemukan.")
    if access_type == "PILOT_FREE" and price_idr != 0:
        raise HTTPException(status_code=422, detail="Paket Gratis Pilot harus memiliki harga Rp0.")
    if access_type == "PAID" and price_idr <= 0:
        raise HTTPException(status_code=422, detail="Paket Berbayar harus memiliki harga lebih dari Rp0.")
    if opens_at and closes_at and opens_at >= closes_at:
        raise HTTPException(
            status_code=422, detail="Jadwal buka paket harus lebih awal dari jadwal tutup."
        )
    return lv, gr, ay


def _replace_sections_and_items(
    db: Session,
    ver: TryoutPackageVersion,
    sections_in: list[SectionIn],
) -> None:
    db.execute(delete(PackageSection).where(PackageSection.package_version_id == ver.id))
    db.flush()

    seen_subjects: set[str] = set()
    for sec_idx, sec_in in enumerate(sorted(sections_in, key=lambda s: s.position), start=1):
        if sec_in.subject_id in seen_subjects:
            raise HTTPException(
                status_code=422,
                detail="Satu mata pelajaran tidak boleh muncul lebih dari sekali dalam paket yang sama.",
            )
        subj = db.get(Subject, sec_in.subject_id)
        if not subj:
            raise HTTPException(
                status_code=422, detail=f"Mata pelajaran '{sec_in.subject_id}' tidak ditemukan."
            )
        seen_subjects.add(sec_in.subject_id)

        sec = PackageSection(
            package_version_id=ver.id,
            subject_id=sec_in.subject_id,
            section_type=sec_in.section_type,
            position=sec_idx,
            target_count=sec_in.target_count,
        )
        db.add(sec)
        db.flush()

        seen_qv: set[UUID] = set()
        for item_idx, item_in in enumerate(sorted(sec_in.items, key=lambda i: i.position), start=1):
            if item_in.question_version_id in seen_qv:
                continue
            seen_qv.add(item_in.question_version_id)
            db.add(
                PackageQuestionItem(
                    section_id=sec.id,
                    question_version_id=item_in.question_version_id,
                    position=item_idx,
                    points=Decimal(str(round(item_in.points, 2))),
                )
            )
    db.flush()


def _is_valid_question_key(
    qv: QuestionVersion,
    opts: list[QuestionOption],
    qkey: QuestionKey | None,
) -> bool:
    """Verify QuestionKey integrity per question_type (GC-05-06 integration contract)."""
    if not qkey or not isinstance(qkey.answer_spec, dict) or not opts:
        return False
    spec = qkey.answer_spec
    opt_ids = {str(o.id) for o in opts}
    opt_labels = {o.label.upper() for o in opts}
    if qv.question_type == "SINGLE_CHOICE":
        raw_id = spec.get("option_id") or spec.get("correct_option_id")
        raw_ids = spec.get("option_ids") or spec.get("correct_option_ids")
        raw_lbl = spec.get("label") or spec.get("correct_key")
        if raw_id and str(raw_id) in opt_ids:
            return True
        if isinstance(raw_ids, list) and len(raw_ids) == 1 and str(raw_ids[0]) in opt_ids:
            return True
        if raw_lbl and str(raw_lbl).upper() in opt_labels:
            return True
        return False
    if qv.question_type == "MULTIPLE_CHOICE":
        raw_ids = spec.get("option_ids") or spec.get("correct_option_ids")
        raw_lbls = spec.get("labels") or spec.get("correct_keys")
        if isinstance(raw_ids, list) and len(raw_ids) >= 1 and all(str(x) in opt_ids for x in raw_ids):
            return True
        if isinstance(raw_lbls, list) and len(raw_lbls) >= 1 and all(str(x).upper() in opt_labels for x in raw_lbls):
            return True
        return False
    if qv.question_type == "TRUE_FALSE_GROUP":
        tf_map = (
            spec.get("statement_truth")
            or spec.get("truth_map")
            or spec.get("statements")
            or spec.get("answers")
        )
        if isinstance(tf_map, dict) and len(tf_map) >= 1:
            return True
        if isinstance(tf_map, list) and len(tf_map) >= 1:
            return True
        return False
    return False


def _run_package_validation(
    db: Session,
    ver: TryoutPackageVersion,
) -> dict[str, Any]:
    """Structured GC-05-06 integration validator with SHA-256 input_hash & per-item diagnostics."""
    checks: list[dict[str, Any]] = []
    errors: list[str] = []
    item_errors: list[dict[str, str]] = []
    item_rows: list[dict[str, Any]] = []

    lv = db.get(Level, ver.level_id)
    gr = db.get(Grade, ver.grade_id)
    meta_ok = bool(lv and gr and gr.level_id == lv.id and ver.title.strip())
    if not meta_ok:
        errors.append("Informasi jenjang, kelas, atau judul paket belum lengkap.")

    access_ok = (
        ver.duration_seconds > 0
        and ver.max_attempts > 0
        and ver.access_days > 0
        and ver.price_idr >= 0
        and (ver.access_type != "PILOT_FREE" or ver.price_idr == 0)
        and (ver.access_type != "PAID" or ver.price_idr > 0)
        and (not ver.opens_at or not ver.closes_at or ver.opens_at < ver.closes_at)
    )
    if not access_ok:
        errors.append("Konfigurasi durasi, harga, batas percobaan, atau jadwal akses belum valid.")

    sections = list(
        db.scalars(
            select(PackageSection)
            .where(PackageSection.package_version_id == ver.id)
            .order_by(PackageSection.position.asc())
        ).all()
    )
    has_sections = len(sections) > 0
    if not has_sections:
        errors.append("Minimal harus ada 1 mata pelajaran di dalam blueprint paket.")

    total_target = 0
    total_selected = 0
    passed_items_count = 0
    needs_fix_items_count = 0
    blueprint_ok = has_sections
    all_published_ok = True
    all_keys_and_expl_ok = True
    all_classification_ok = True
    no_dup_logical_ok = True
    seen_logical_q: set[UUID] = set()

    hash_sections: list[dict[str, Any]] = []

    for sec in sections:
        subj = db.get(Subject, sec.subject_id)
        subj_name = subj.name if subj else sec.subject_id
        total_target += sec.target_count

        items = list(
            db.scalars(
                select(PackageQuestionItem)
                .where(PackageQuestionItem.section_id == sec.id)
                .order_by(PackageQuestionItem.position.asc())
            ).all()
        )
        total_selected += len(items)

        if ver.selection_mode == "FIXED" and len(items) != sec.target_count:
            blueprint_ok = False
            errors.append(
                f"Mapel {subj_name} membutuhkan {sec.target_count} soal, saat ini terpilih {len(items)} soal."
            )

        hash_items: list[dict[str, Any]] = []

        for it in items:
            qv = db.get(QuestionVersion, it.question_version_id)
            row_issues: list[str] = []

            if not qv:
                all_published_ok = False
                all_keys_and_expl_ok = False
                msg = "Versi soal tidak ditemukan di Bank Soal."
                row_issues.append(msg)
                item_errors.append(
                    {
                        "question_version_id": str(it.question_version_id),
                        "code": "-",
                        "message": msg,
                    }
                )
                needs_fix_items_count += 1
                item_rows.append(
                    {
                        "item_id": str(it.id),
                        "section_id": str(sec.id),
                        "question_id": None,
                        "question_version_id": str(it.question_version_id),
                        "code": "-",
                        "version_no": 0,
                        "subject_id": sec.subject_id,
                        "subject_name": subj_name,
                        "question_status": "MISSING",
                        "valid": False,
                        "issues": row_issues,
                        "stem_preview": "",
                        "points": float(it.points),
                    }
                )
                hash_items.append({"item_id": str(it.id), "qv_id": str(it.question_version_id), "missing": True})
                continue

            qb = db.get(QuestionBankItem, qv.question_id)
            q_code = qb.code if qb else str(qv.question_id)[:8]
            opts = list(
                db.scalars(
                    select(QuestionOption)
                    .where(QuestionOption.question_version_id == qv.id)
                    .order_by(QuestionOption.position.asc())
                ).all()
            )
            qkey = db.get(QuestionKey, qv.id)
            key_ok = _is_valid_question_key(qv, opts, qkey)
            expl_ok = bool(re.sub(r"<[^>]+>", "", qv.explanation_html or "").strip())
            source_ok = qv.source_type != "UNKNOWN"
            points_ok = float(it.points) > 0

            # PK-002 / INT-003: Only PUBLISHED questions allowed
            if qv.status != "PUBLISHED":
                all_published_ok = False
                msg = f"Versi soal {q_code} (v{qv.version_no}) belum berstatus Terbit."
                row_issues.append(msg)
                item_errors.append(
                    {"question_version_id": str(qv.id), "code": q_code, "message": msg}
                )

            # INT-004: Key, explanation, source & points check
            if not key_ok:
                all_keys_and_expl_ok = False
                msg = f"Kunci jawaban soal {q_code} tidak valid atau belum lengkap."
                row_issues.append(msg)
                item_errors.append(
                    {"question_version_id": str(qv.id), "code": q_code, "message": msg}
                )
            if not expl_ok:
                all_keys_and_expl_ok = False
                msg = f"Pembahasan soal {q_code} masih kosong."
                row_issues.append(msg)
                item_errors.append(
                    {"question_version_id": str(qv.id), "code": q_code, "message": msg}
                )
            if not source_ok:
                all_keys_and_expl_ok = False
                msg = f"Sumber hak cipta soal {q_code} belum terverifikasi."
                row_issues.append(msg)
                item_errors.append(
                    {"question_version_id": str(qv.id), "code": q_code, "message": msg}
                )
            if not points_ok:
                all_keys_and_expl_ok = False
                msg = f"Bobot poin soal {q_code} harus lebih dari 0."
                row_issues.append(msg)
                item_errors.append(
                    {"question_version_id": str(qv.id), "code": q_code, "message": msg}
                )

            # PK-003: Level & subject match
            if qv.level_id != ver.level_id or qv.subject_id != sec.subject_id:
                all_classification_ok = False
                msg = f"Soal {q_code} tidak sesuai jenjang atau mata pelajaran {subj_name}."
                row_issues.append(msg)
                item_errors.append(
                    {"question_version_id": str(qv.id), "code": q_code, "message": msg}
                )

            # No duplicate logical question across sections
            if qv.question_id in seen_logical_q:
                no_dup_logical_ok = False
                msg = f"Soal {q_code} terduplikasi di dalam paket ini."
                row_issues.append(msg)
                item_errors.append(
                    {"question_version_id": str(qv.id), "code": q_code, "message": msg}
                )
            seen_logical_q.add(qv.question_id)

            row_valid = len(row_issues) == 0
            if row_valid:
                passed_items_count += 1
            else:
                needs_fix_items_count += 1

            item_rows.append(
                {
                    "item_id": str(it.id),
                    "section_id": str(sec.id),
                    "question_id": str(qv.question_id),
                    "question_version_id": str(qv.id),
                    "code": q_code,
                    "version_no": qv.version_no,
                    "subject_id": sec.subject_id,
                    "subject_name": subj_name,
                    "question_status": qv.status,
                    "valid": row_valid,
                    "issues": row_issues,
                    "stem_preview": (
                        qv.stem_text[:130] + "..." if len(qv.stem_text) > 130 else qv.stem_text
                    ),
                    "points": float(it.points),
                }
            )
            hash_items.append(
                {
                    "position": it.position,
                    "qv_id": str(qv.id),
                    "status": qv.status,
                    "points": str(it.points),
                    "content_hash": qv.content_hash or "",
                    "key_ok": key_ok,
                    "expl_ok": expl_ok,
                    "source_type": qv.source_type,
                }
            )

        hash_sections.append(
            {
                "subject_id": sec.subject_id,
                "position": sec.position,
                "target_count": sec.target_count,
                "items": hash_items,
            }
        )

    if not all_published_ok:
        errors.append("Terdapat soal yang versinya belum berstatus Terbit di Bank Soal.")
    if not all_keys_and_expl_ok:
        errors.append("Terdapat soal yang kunci jawaban, pembahasan, atau sumber hak ciptanya belum lengkap.")
    if not all_classification_ok:
        errors.append("Terdapat soal dengan jenjang atau mata pelajaran yang tidak sesuai.")
    if not no_dup_logical_ok:
        errors.append("Terdapat duplikasi butir soal di dalam paket.")

    hash_payload = {
        "version_id": str(ver.id),
        "revision_no": ver.revision_no,
        "title": ver.title,
        "level_id": str(ver.level_id),
        "grade_id": str(ver.grade_id),
        "access_type": ver.access_type,
        "price_idr": int(ver.price_idr),
        "duration_seconds": ver.duration_seconds,
        "max_attempts": ver.max_attempts,
        "selection_mode": ver.selection_mode,
        "sections": hash_sections,
    }
    input_hash = hashlib.sha256(
        json.dumps(hash_payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
    ).hexdigest()

    checks.append(
        {
            "key": "metadata",
            "label": "Metadata paket",
            "detail": (
                f"Judul, jenjang ({lv.code if lv else '-'}), aturan akses, dan jadwal sudah lengkap."
                if meta_ok and access_ok
                else "Lengkapi judul, jenjang, harga, durasi, dan jadwal paket."
            ),
            "ok": meta_ok and access_ok,
        }
    )
    checks.append(
        {
            "key": "keys_and_explanation",
            "label": "Kunci jawaban & pembahasan",
            "detail": (
                "Semua soal memiliki kunci jawaban valid, pembahasan, dan sumber terverifikasi."
                if all_keys_and_expl_ok and total_selected > 0
                else "Masih ada soal tanpa kunci jawaban valid, pembahasan, atau sumber hak cipta."
            ),
            "ok": all_keys_and_expl_ok and total_selected > 0,
        }
    )
    checks.append(
        {
            "key": "blueprint",
            "label": "Jumlah soal",
            "detail": f"Terpilih {total_selected} dari target {total_target} soal sesuai blueprint.",
            "ok": blueprint_ok and total_selected > 0,
        }
    )
    checks.append(
        {
            "key": "version_locked",
            "label": "Versi terkunci",
            "detail": (
                "Seluruh soal menunjuk versi Terbit yang terkunci dan sesuai jenjang/mapel."
                if all_published_ok and all_classification_ok and no_dup_logical_ok and total_selected > 0
                else "Ada versi soal yang belum terbit, tidak sesuai mapel, atau terduplikasi."
            ),
            "ok": all_published_ok and all_classification_ok and no_dup_logical_ok and total_selected > 0,
        }
    )
    no_unresolved_ok = len(errors) == 0 and needs_fix_items_count == 0 and total_selected > 0
    checks.append(
        {
            "key": "no_unresolved",
            "label": "Tidak ada masalah yang belum diselesaikan",
            "detail": (
                "Seluruh butir soal lulus pemeriksaan prapublikasi."
                if no_unresolved_ok
                else f"Masih ada {needs_fix_items_count} soal yang perlu diperbaiki atau dikeluarkan dari draft."
            ),
            "ok": no_unresolved_ok,
        }
    )

    is_valid = len(errors) == 0 and len(item_errors) == 0 and all(c["ok"] for c in checks)
    return {
        "valid": is_valid,
        "input_hash": input_hash,
        "total_target": total_target,
        "total_selected": total_selected,
        "summary": {
            "selected": total_selected,
            "passed": passed_items_count,
            "needs_fix": needs_fix_items_count,
        },
        "checks": checks,
        "errors": errors,
        "item_errors": item_errors,
        "item_rows": item_rows,
    }


def _serialize_package_version(
    db: Session,
    pkg: TryoutPackage,
    ver: TryoutPackageVersion,
    *,
    include_items: bool = False,
    include_history: bool = False,
) -> dict[str, Any]:
    lv = db.get(Level, ver.level_id)
    gr = db.get(Grade, ver.grade_id)
    ay = db.get(AcademicYear, ver.academic_year_id)

    sections = list(
        db.scalars(
            select(PackageSection)
            .where(PackageSection.package_version_id == ver.id)
            .order_by(PackageSection.position.asc())
        ).all()
    )

    sec_payloads: list[dict[str, Any]] = []
    total_target = 0
    total_selected = 0

    for sec in sections:
        subj = db.get(Subject, sec.subject_id)
        items = list(
            db.scalars(
                select(PackageQuestionItem)
                .where(PackageQuestionItem.section_id == sec.id)
                .order_by(PackageQuestionItem.position.asc())
            ).all()
        )
        total_target += sec.target_count
        total_selected += len(items)

        item_payloads: list[dict[str, Any]] = []
        if include_items:
            for it in items:
                qv = db.get(QuestionVersion, it.question_version_id)
                qb = db.get(QuestionBankItem, qv.question_id) if qv else None
                item_payloads.append(
                    {
                        "id": str(it.id),
                        "question_version_id": str(it.question_version_id),
                        "question_id": str(qv.question_id) if qv else None,
                        "code": qb.code if qb else "-",
                        "version_no": qv.version_no if qv else 1,
                        "status": qv.status if qv else "UNKNOWN",
                        "difficulty": qv.difficulty if qv else "MEDIUM",
                        "question_type": qv.question_type if qv else "SINGLE_CHOICE",
                        "stem_preview": (
                            qv.stem_text[:130] + "..."
                            if qv and len(qv.stem_text) > 130
                            else (qv.stem_text if qv else "")
                        ),
                        "position": it.position,
                        "points": float(it.points),
                    }
                )

        sec_payloads.append(
            {
                "id": str(sec.id),
                "subject_id": sec.subject_id,
                "subject_code": subj.code if subj else sec.subject_id,
                "subject_name": subj.name if subj else sec.subject_id,
                "section_type": sec.section_type,
                "position": sec.position,
                "target_count": sec.target_count,
                "selected_count": len(items),
                **({"items": item_payloads} if include_items else {}),
            }
        )

    grants_count = int(
        db.scalar(
            select(func.count(StudentPackageGrant.id)).where(
                StudentPackageGrant.package_version_id == ver.id
            )
        )
        or 0
    )

    out: dict[str, Any] = {
        "package_id": str(pkg.id),
        "version_id": str(ver.id),
        "code": pkg.code,
        "slug": pkg.slug,
        "version_no": ver.version_no,
        "revision_no": ver.revision_no,
        "status": ver.status,
        "title": ver.title,
        "description": ver.description or "",
        "level_id": str(ver.level_id),
        "level_code": lv.code if lv else "",
        "level_name": lv.name if lv else "",
        "grade_id": str(ver.grade_id),
        "grade_no": gr.grade_no if gr else 0,
        "grade_name": gr.name if gr else "",
        "academic_year_id": str(ver.academic_year_id),
        "academic_year_label": ay.label if ay else "",
        "access_type": ver.access_type,
        "price_idr": int(ver.price_idr),
        "duration_seconds": ver.duration_seconds,
        "duration_minutes": max(1, round(ver.duration_seconds / 60)),
        "max_attempts": ver.max_attempts,
        "opens_at": ver.opens_at.isoformat() if ver.opens_at else None,
        "closes_at": ver.closes_at.isoformat() if ver.closes_at else None,
        "access_days": ver.access_days,
        "selection_mode": ver.selection_mode,
        "scoring_policy": ver.scoring_policy,
        "release_policy": ver.release_policy or {},
        "total_target": total_target,
        "total_selected": total_selected,
        "grants_count": grants_count,
        "published_at": ver.published_at.isoformat() if ver.published_at else None,
        "created_at": ver.created_at.isoformat(),
        "updated_at": ver.updated_at.isoformat(),
        "sections": sec_payloads,
    }

    if include_history:
        all_vers = list(
            db.scalars(
                select(TryoutPackageVersion)
                .where(TryoutPackageVersion.package_id == pkg.id)
                .order_by(TryoutPackageVersion.version_no.desc())
            ).all()
        )
        logs = list(
            db.scalars(
                select(PackagePublicationLog)
                .where(PackagePublicationLog.version_id == ver.id)
                .order_by(PackagePublicationLog.created_at.desc())
            ).all()
        )
        actor_ids = {l.actor_id for l in logs}
        actor_map = (
            {u.id: u.name for u in db.scalars(select(User).where(User.id.in_(actor_ids))).all()}
            if actor_ids
            else {}
        )
        out["versions"] = [
            {
                "version_id": str(v.id),
                "version_no": v.version_no,
                "status": v.status,
                "price_idr": int(v.price_idr),
                "updated_at": v.updated_at.isoformat(),
                "published_at": v.published_at.isoformat() if v.published_at else None,
            }
            for v in all_vers
        ]
        out["publication_logs"] = [
            {
                "id": str(l.id),
                "action": l.action,
                "note": l.note,
                "actor_name": actor_map.get(l.actor_id, "Admin"),
                "created_at": l.created_at.isoformat(),
            }
            for l in logs
        ]

    return out


def _serialize_grant(db: Session, grant: StudentPackageGrant) -> dict[str, Any]:
    now = _utcnow()
    stu = db.get(StudentProfile, grant.student_id)
    stu_user = db.get(User, stu.user_id) if stu and stu.user_id else None
    stu_lv = db.get(Level, stu.level_id) if stu else None
    stu_gr = db.get(Grade, stu.grade_id) if stu else None
    pv = db.get(TryoutPackageVersion, grant.package_version_id)
    pkg = db.get(TryoutPackage, pv.package_id) if pv else None
    pkg_lv = db.get(Level, pv.level_id) if pv else None

    effective_status = grant.status
    if effective_status == "ACTIVE" and grant.expires_at <= now:
        effective_status = "EXPIRED"

    remaining = max(0, grant.max_attempts - grant.used_attempts)
    is_eligible = True
    reason: str | None = None

    if effective_status == "REVOKED":
        is_eligible = False
        reason = grant.revoked_reason or "Hak akses paket telah dicabut."
    elif effective_status == "EXPIRED":
        is_eligible = False
        reason = "Masa berlaku akses paket sudah berakhir."
    elif remaining <= 0:
        is_eligible = False
        reason = "Kuota percobaan try out sudah habis."
    elif stu and pv and stu.level_id != pv.level_id:
        is_eligible = False
        reason = "Jenjang siswa tidak sesuai dengan jenjang paket."
    elif pv and pv.opens_at and now < pv.opens_at:
        is_eligible = False
        reason = "Jadwal try out belum dibuka."
    elif pv and pv.closes_at and now > pv.closes_at:
        is_eligible = False
        reason = "Jadwal try out sudah ditutup."

    return {
        "id": str(grant.id),
        "student_id": str(grant.student_id),
        "student_name": stu.full_name if stu else "-",
        "student_email": stu_user.email if stu_user else None,
        "student_level_code": stu_lv.code if stu_lv else "",
        "student_grade_name": stu_gr.name if stu_gr else "",
        "package_id": str(pkg.id) if pkg else "",
        "package_code": pkg.code if pkg else "",
        "package_version_id": str(grant.package_version_id),
        "package_version_no": pv.version_no if pv else 1,
        "package_title": pv.title if pv else "-",
        "package_level_code": pkg_lv.code if pkg_lv else "",
        "package_duration_minutes": max(1, round(pv.duration_seconds / 60)) if pv else 25,
        "source_type": grant.source_type,
        "source_ref": grant.source_ref,
        "status": effective_status,
        "granted_at": grant.granted_at.isoformat(),
        "expires_at": grant.expires_at.isoformat(),
        "max_attempts": grant.max_attempts,
        "used_attempts": grant.used_attempts,
        "remaining_attempts": remaining,
        "price_snapshot_idr": int(grant.price_snapshot_idr),
        "note": grant.note,
        "revoked_reason": grant.revoked_reason,
        "is_eligible": is_eligible,
        "eligibility_reason": reason,
    }


# ---------------------------------------------------------------------------
# 1. Public / Student Catalog (ZERO answer keys — PK-004, PK-010)
# ---------------------------------------------------------------------------


@router.get("/tryout-packages")
def public_list_tryout_packages(
    level_code: str | None = Query(default=None),
    grade_no: int | None = Query(default=None),
    access_type: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    now = _utcnow()
    stmt = (
        select(TryoutPackageVersion, TryoutPackage)
        .join(TryoutPackage, TryoutPackage.id == TryoutPackageVersion.package_id)
        .where(
            TryoutPackageVersion.status == "PUBLISHED",
            or_(
                TryoutPackageVersion.closes_at.is_(None),
                TryoutPackageVersion.closes_at >= now,
            ),
        )
    )
    if level_code:
        lv = db.scalar(select(Level).where(Level.code == level_code.upper()))
        if lv:
            stmt = stmt.where(TryoutPackageVersion.level_id == lv.id)
    if grade_no:
        gr_ids = list(db.scalars(select(Grade.id).where(Grade.grade_no == grade_no)).all())
        if gr_ids:
            stmt = stmt.where(TryoutPackageVersion.grade_id.in_(gr_ids))
    if access_type in {"PILOT_FREE", "PAID", "VOUCHER"}:
        stmt = stmt.where(TryoutPackageVersion.access_type == access_type)

    rows = list(db.execute(stmt.order_by(TryoutPackageVersion.published_at.desc())).all())
    # Explicitly serialize WITHOUT question_keys or question answers (PK-010)
    return [_serialize_package_version(db, pkg, ver, include_items=False) for ver, pkg in rows]


# ---------------------------------------------------------------------------
# 2. Admin Meta, List, Detail, Create & Edit Draft
# ---------------------------------------------------------------------------


@router.get("/admin/tryout-packages/meta")
def admin_tryout_packages_meta(
    _: User = Depends(_require_pkg_editor),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    levels = list(db.scalars(select(Level).where(Level.is_active.is_(True))).all())
    order_rank = {"SD": 1, "SMP": 2, "SMA": 3}
    levels.sort(key=lambda lv: order_rank.get(lv.code.upper(), 99))

    grades = list(
        db.scalars(select(Grade).where(Grade.is_active.is_(True)).order_by(Grade.grade_no.asc())).all()
    )
    subjects = list(
        db.scalars(select(Subject).where(Subject.is_active.is_(True)).order_by(Subject.name.asc())).all()
    )
    academic_years = list(
        db.scalars(
            select(AcademicYear)
            .where(AcademicYear.is_active.is_(True))
            .order_by(AcademicYear.is_default.desc(), AcademicYear.label.desc())
        ).all()
    )

    students = list(
        db.scalars(
            select(StudentProfile)
            .where(StudentProfile.status == "ACTIVE")
            .order_by(StudentProfile.full_name.asc())
            .limit(100)
        ).all()
    )
    level_by_id = {lv.id: lv for lv in levels}
    grade_by_id = {g.id: g for g in grades}
    user_ids = [s.user_id for s in students if s.user_id]
    user_map = (
        {u.id: u for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()}
        if user_ids
        else {}
    )

    return {
        "levels": [{"id": str(lv.id), "code": lv.code, "name": lv.name} for lv in levels],
        "grades": [
            {"id": str(g.id), "level_id": str(g.level_id), "grade_no": g.grade_no, "name": g.name}
            for g in grades
        ],
        "subjects": [
            {
                "id": s.id,
                "code": s.code,
                "name": s.name,
                "category": s.category,
                "jenjang": s.jenjang,
            }
            for s in subjects
        ],
        "academic_years": [
            {
                "id": str(ay.id),
                "label": ay.label,
                "is_default": ay.is_default,
            }
            for ay in academic_years
        ],
        "students": [
            {
                "id": str(s.id),
                "full_name": s.full_name,
                "email": user_map[s.user_id].email if s.user_id and s.user_id in user_map else None,
                "level_id": str(s.level_id),
                "level_code": level_by_id[s.level_id].code if s.level_id in level_by_id else "",
                "grade_name": grade_by_id[s.grade_id].name if s.grade_id in grade_by_id else "",
            }
            for s in students
        ],
    }


@router.get("/admin/tryout-packages")
def admin_list_tryout_packages(
    level_id: UUID | None = Query(default=None),
    grade_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    access_type: str | None = Query(default=None),
    query: str | None = Query(default=None, max_length=150),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=15, ge=1, le=50),
    _: User = Depends(_require_pkg_editor),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    latest_sub = (
        select(
            TryoutPackageVersion.package_id,
            func.max(TryoutPackageVersion.version_no).label("max_ver"),
        )
        .group_by(TryoutPackageVersion.package_id)
        .subquery()
    )

    all_latest_statuses = list(
        db.scalars(
            select(TryoutPackageVersion.status).join(
                latest_sub,
                (TryoutPackageVersion.package_id == latest_sub.c.package_id)
                & (TryoutPackageVersion.version_no == latest_sub.c.max_ver),
            )
        ).all()
    )
    summary = {
        "total": len(all_latest_statuses),
        "draft": sum(1 for s in all_latest_statuses if s == "DRAFT"),
        "published": sum(1 for s in all_latest_statuses if s == "PUBLISHED"),
        "archived": sum(1 for s in all_latest_statuses if s == "ARCHIVED"),
    }

    stmt = (
        select(TryoutPackageVersion, TryoutPackage)
        .join(TryoutPackage, TryoutPackage.id == TryoutPackageVersion.package_id)
        .join(
            latest_sub,
            (TryoutPackageVersion.package_id == latest_sub.c.package_id)
            & (TryoutPackageVersion.version_no == latest_sub.c.max_ver),
        )
    )
    if level_id:
        stmt = stmt.where(TryoutPackageVersion.level_id == level_id)
    if grade_id:
        stmt = stmt.where(TryoutPackageVersion.grade_id == grade_id)
    if status_filter in {"DRAFT", "PUBLISHED", "SUPERSEDED", "ARCHIVED"}:
        stmt = stmt.where(TryoutPackageVersion.status == status_filter)
    if access_type in {"PILOT_FREE", "PAID", "VOUCHER"}:
        stmt = stmt.where(TryoutPackageVersion.access_type == access_type)
    if query and query.strip():
        pat = f"%{query.strip()}%"
        stmt = stmt.where(
            or_(
                TryoutPackage.code.ilike(pat),
                TryoutPackageVersion.title.ilike(pat),
            )
        )

    total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
    rows = list(
        db.execute(
            stmt.order_by(TryoutPackageVersion.updated_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        ).all()
    )

    return {
        "items": [_serialize_package_version(db, pkg, ver) for ver, pkg in rows],
        "total": total,
        "page": page,
        "limit": limit,
        "summary": summary,
    }


@router.get("/admin/tryout-packages/{package_id}")
def admin_get_tryout_package(
    package_id: UUID,
    version_id: UUID | None = Query(default=None),
    _: User = Depends(_require_pkg_editor),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    pkg = db.get(TryoutPackage, package_id)
    if not pkg:
        raise HTTPException(status_code=404, detail="Paket try out tidak ditemukan.")
    if version_id:
        ver = db.get(TryoutPackageVersion, version_id)
        if not ver or ver.package_id != pkg.id:
            raise HTTPException(status_code=404, detail="Versi paket tidak ditemukan.")
    else:
        ver = db.scalar(
            select(TryoutPackageVersion)
            .where(TryoutPackageVersion.package_id == pkg.id)
            .order_by(TryoutPackageVersion.version_no.desc())
            .limit(1)
        )
    if not ver:
        raise HTTPException(status_code=404, detail="Versi paket tidak ditemukan.")

    data = _serialize_package_version(db, pkg, ver, include_items=True, include_history=True)
    data["validation"] = _run_package_validation(db, ver)
    return data


@router.post("/admin/tryout-packages", status_code=status.HTTP_201_CREATED)
def admin_create_tryout_package(
    payload: PackageSaveIn,
    request: Request,
    actor: User = Depends(_require_pkg_editor),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    lv, _, _ = _validate_package_metadata(
        db,
        level_id=payload.level_id,
        grade_id=payload.grade_id,
        academic_year_id=payload.academic_year_id,
        access_type=payload.access_type,
        price_idr=payload.price_idr,
        opens_at=payload.opens_at,
        closes_at=payload.closes_at,
    )

    code = (payload.code.strip().upper() if payload.code else "") or _generate_package_code(
        db, lv.code
    )
    if db.scalar(select(TryoutPackage.id).where(TryoutPackage.code == code)):
        raise HTTPException(status_code=409, detail=f"Kode paket '{code}' sudah digunakan.")
    slug = _generate_unique_slug(db, payload.title, payload.slug)

    pkg = TryoutPackage(code=code, slug=slug, created_by=actor.id)
    db.add(pkg)
    db.flush()

    ver = TryoutPackageVersion(
        package_id=pkg.id,
        version_no=1,
        revision_no=1,
        status="DRAFT",
        title=payload.title.strip(),
        description=sanitize_rich_html(payload.description) or None,
        level_id=payload.level_id,
        grade_id=payload.grade_id,
        academic_year_id=payload.academic_year_id,
        access_type=payload.access_type,
        price_idr=payload.price_idr,
        duration_seconds=payload.duration_seconds,
        max_attempts=payload.max_attempts,
        opens_at=payload.opens_at,
        closes_at=payload.closes_at,
        access_days=payload.access_days,
        selection_mode=payload.selection_mode,
        scoring_policy=payload.scoring_policy,
        release_policy=payload.release_policy,
    )
    db.add(ver)
    db.flush()

    _replace_sections_and_items(db, ver, payload.sections)

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="PKG_CREATED",
            object_type="tryout_package_version",
            object_id=ver.id,
            request_id=_req_id(request),
            event_metadata={"code": pkg.code, "title": ver.title},
        )
    )
    db.commit()
    data = _serialize_package_version(db, pkg, ver, include_items=True, include_history=True)
    data["validation"] = _run_package_validation(db, ver)
    return data


@router.patch("/admin/package-versions/{version_id}")
def admin_update_package_version(
    version_id: UUID,
    payload: PackageSaveIn,
    request: Request,
    actor: User = Depends(_require_pkg_editor),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ver = db.get(TryoutPackageVersion, version_id)
    if not ver:
        raise HTTPException(status_code=404, detail="Versi paket tidak ditemukan.")
    if ver.status != "DRAFT":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Versi paket yang sudah dipublikasikan/diarsipkan bersifat terkunci. Buat versi baru untuk mengubah konfigurasi.",
        )
    # PK-009: Optimistic locking check
    if payload.revision_no is not None and payload.revision_no != ver.revision_no:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Draft paket telah diperbarui di sesi lain. Muat ulang halaman sebelum menyimpan.",
        )

    _validate_package_metadata(
        db,
        level_id=payload.level_id,
        grade_id=payload.grade_id,
        academic_year_id=payload.academic_year_id,
        access_type=payload.access_type,
        price_idr=payload.price_idr,
        opens_at=payload.opens_at,
        closes_at=payload.closes_at,
    )

    ver.title = payload.title.strip()
    ver.description = sanitize_rich_html(payload.description) or None
    ver.level_id = payload.level_id
    ver.grade_id = payload.grade_id
    ver.academic_year_id = payload.academic_year_id
    ver.access_type = payload.access_type
    ver.price_idr = payload.price_idr
    ver.duration_seconds = payload.duration_seconds
    ver.max_attempts = payload.max_attempts
    ver.opens_at = payload.opens_at
    ver.closes_at = payload.closes_at
    ver.access_days = payload.access_days
    ver.selection_mode = payload.selection_mode
    ver.scoring_policy = payload.scoring_policy
    ver.release_policy = payload.release_policy
    ver.revision_no += 1

    _replace_sections_and_items(db, ver, payload.sections)

    pkg = db.get(TryoutPackage, ver.package_id)
    assert pkg is not None
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="PKG_VERSION_UPDATED",
            object_type="tryout_package_version",
            object_id=ver.id,
            request_id=_req_id(request),
            event_metadata={"code": pkg.code, "version_no": ver.version_no, "revision_no": ver.revision_no},
        )
    )
    db.commit()
    data = _serialize_package_version(db, pkg, ver, include_items=True, include_history=True)
    data["validation"] = _run_package_validation(db, ver)
    return data


# ---------------------------------------------------------------------------
# 3. Validate, Publish, Archive & Clone New Version
# ---------------------------------------------------------------------------


@router.post("/admin/package-versions/{version_id}/validate")
def admin_validate_package_version(
    version_id: UUID,
    actor: User = Depends(_require_pkg_editor),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ver = db.get(TryoutPackageVersion, version_id)
    if not ver:
        raise HTTPException(status_code=404, detail="Versi paket tidak ditemukan.")
    report = _run_package_validation(db, ver)
    val_run = PackageValidationRun(
        package_version_id=ver.id,
        input_hash=report["input_hash"],
        status="PASS" if report["valid"] else "FAIL",
        checked_at=_utcnow(),
        actor_id=actor.id,
        issues={
            "summary": report["summary"],
            "errors": report["errors"],
            "item_errors": report["item_errors"],
        },
    )
    db.add(val_run)
    db.add(
        PackagePublicationLog(
            version_id=ver.id,
            actor_id=actor.id,
            action="VALIDATED",
            note=(
                f"Validasi lulus ({report['total_selected']} soal)."
                if report["valid"]
                else f"Validasi gagal: {'; '.join(report['errors'][:3])}"
            ),
        )
    )
    db.commit()
    report["validation_run_id"] = str(val_run.id)
    report["checked_at"] = val_run.checked_at.isoformat()
    return report


@router.delete("/admin/package-versions/{version_id}/items/{item_id}")
def admin_remove_package_item(
    version_id: UUID,
    item_id: UUID,
    request: Request,
    actor: User = Depends(_require_pkg_editor),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Remove an invalid/unwanted question item from a DRAFT package without editing Bank Soal."""
    ver = db.get(TryoutPackageVersion, version_id)
    if not ver:
        raise HTTPException(status_code=404, detail="Versi paket tidak ditemukan.")
    if ver.status != "DRAFT":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Butir soal hanya dapat dikeluarkan dari paket berstatus Draft.",
        )
    item = db.get(PackageQuestionItem, item_id)
    if not item:
        raise HTTPException(status_code=404, detail="Butir soal pada paket tidak ditemukan.")
    sec = db.get(PackageSection, item.section_id)
    if not sec or sec.package_version_id != ver.id:
        raise HTTPException(status_code=404, detail="Butir soal tidak termasuk dalam versi paket ini.")

    removed_qv = str(item.question_version_id)
    db.delete(item)
    ver.revision_no += 1
    db.flush()

    # Re-index positions in section
    remaining = list(
        db.scalars(
            select(PackageQuestionItem)
            .where(PackageQuestionItem.section_id == sec.id)
            .order_by(PackageQuestionItem.position.asc())
        ).all()
    )
    for idx, rem in enumerate(remaining, start=1):
        rem.position = idx

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="PKG_ITEM_REMOVED_FROM_DRAFT",
            object_type="tryout_package_version",
            object_id=ver.id,
            request_id=_req_id(request),
            event_metadata={"removed_question_version_id": removed_qv, "section_id": str(sec.id)},
        )
    )
    db.commit()
    pkg = db.get(TryoutPackage, ver.package_id)
    assert pkg is not None
    data = _serialize_package_version(db, pkg, ver, include_items=True, include_history=True)
    data["validation"] = _run_package_validation(db, ver)
    return data


@router.post("/admin/package-versions/{version_id}/publish")
def admin_publish_package_version(
    version_id: UUID,
    payload: PublishPackageIn,
    request: Request,
    actor: User = Depends(_require_pkg_publisher),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ver = db.scalar(
        select(TryoutPackageVersion)
        .where(TryoutPackageVersion.id == version_id)
        .with_for_update()
    )
    if not ver:
        raise HTTPException(status_code=404, detail="Versi paket tidak ditemukan.")
    if ver.status == "PUBLISHED":
        pkg = db.get(TryoutPackage, ver.package_id)
        assert pkg is not None
        return _serialize_package_version(db, pkg, ver, include_items=True, include_history=True)
    if ver.status != "DRAFT":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Hanya versi paket berstatus Draft yang dapat dipublikasikan.",
        )
    # PK-009: Reject stale publish attempt with 409
    if payload.revision_no is not None and payload.revision_no != ver.revision_no:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Konfigurasi paket berubah di sesi lain. Muat ulang dan validasi ulang sebelum publikasi.",
        )

    report = _run_package_validation(db, ver)

    # INT-006: Reject stale input_hash with 409 Conflict if any question/metadata changed after validation
    if payload.expected_input_hash and payload.expected_input_hash != report["input_hash"]:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Isi paket atau status soal berubah sejak validasi terakhir. Jalankan validasi ulang sebelum menerbitkan.",
        )

    db.add(
        PackageValidationRun(
            package_version_id=ver.id,
            input_hash=report["input_hash"],
            status="PASS" if report["valid"] else "FAIL",
            checked_at=_utcnow(),
            actor_id=actor.id,
            issues={
                "summary": report["summary"],
                "errors": report["errors"],
                "item_errors": report["item_errors"],
            },
        )
    )

    if not report["valid"]:
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "message": "Paket belum memenuhi seluruh syarat publikasi.",
                "validation": report,
            },
        )

    # Atomic supersede previous PUBLISHED version (old grants keep pinned version — PK-007/008)
    prev_published = list(
        db.scalars(
            select(TryoutPackageVersion).where(
                TryoutPackageVersion.package_id == ver.package_id,
                TryoutPackageVersion.status == "PUBLISHED",
                TryoutPackageVersion.id != ver.id,
            )
        ).all()
    )
    for old_v in prev_published:
        old_v.status = "SUPERSEDED"
        db.add(
            PackagePublicationLog(
                version_id=old_v.id,
                actor_id=actor.id,
                action="SUPERSEDED",
                note=f"Digantikan oleh Versi {ver.version_no}.",
            )
        )
    db.flush()

    ver.status = "PUBLISHED"
    ver.published_at = _utcnow()
    ver.revision_no += 1

    pkg = db.get(TryoutPackage, ver.package_id)
    assert pkg is not None

    db.add(
        PackagePublicationLog(
            version_id=ver.id,
            actor_id=actor.id,
            action="PUBLISHED",
            note=(payload.note or f"Dipublikasikan ({report['total_selected']} soal).").strip(),
        )
    )
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="PKG_VERSION_PUBLISHED",
            object_type="tryout_package_version",
            object_id=ver.id,
            request_id=_req_id(request),
            event_metadata={"code": pkg.code, "version_no": ver.version_no},
        )
    )
    db.commit()
    data = _serialize_package_version(db, pkg, ver, include_items=True, include_history=True)
    data["validation"] = report
    return data


@router.post("/admin/package-versions/{version_id}/archive")
def admin_archive_package_version(
    version_id: UUID,
    payload: ArchivePackageIn,
    request: Request,
    actor: User = Depends(_require_pkg_publisher),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ver = db.get(TryoutPackageVersion, version_id)
    if not ver:
        raise HTTPException(status_code=404, detail="Versi paket tidak ditemukan.")
    ver.status = "ARCHIVED"
    ver.revision_no += 1

    pkg = db.get(TryoutPackage, ver.package_id)
    assert pkg is not None
    db.add(
        PackagePublicationLog(
            version_id=ver.id,
            actor_id=actor.id,
            action="ARCHIVED",
            note=payload.note.strip(),
        )
    )
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="PKG_VERSION_ARCHIVED",
            object_type="tryout_package_version",
            object_id=ver.id,
            request_id=_req_id(request),
            event_metadata={"code": pkg.code, "version_no": ver.version_no, "note": payload.note},
        )
    )
    db.commit()
    return _serialize_package_version(db, pkg, ver, include_items=True, include_history=True)


@router.post("/admin/tryout-packages/{package_id}/new-version", status_code=status.HTTP_201_CREATED)
def admin_clone_package_version(
    package_id: UUID,
    request: Request,
    actor: User = Depends(_require_pkg_editor),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    pkg = db.get(TryoutPackage, package_id)
    if not pkg:
        raise HTTPException(status_code=404, detail="Paket try out tidak ditemukan.")
    latest = db.scalar(
        select(TryoutPackageVersion)
        .where(TryoutPackageVersion.package_id == pkg.id)
        .order_by(TryoutPackageVersion.version_no.desc())
        .limit(1)
    )
    if not latest:
        raise HTTPException(status_code=404, detail="Versi paket tidak ditemukan.")
    if latest.status == "DRAFT":
        data = _serialize_package_version(db, pkg, latest, include_items=True, include_history=True)
        data["validation"] = _run_package_validation(db, latest)
        return data

    new_ver = TryoutPackageVersion(
        package_id=pkg.id,
        version_no=latest.version_no + 1,
        revision_no=1,
        status="DRAFT",
        title=latest.title,
        description=latest.description,
        level_id=latest.level_id,
        grade_id=latest.grade_id,
        academic_year_id=latest.academic_year_id,
        access_type=latest.access_type,
        price_idr=latest.price_idr,
        duration_seconds=latest.duration_seconds,
        max_attempts=latest.max_attempts,
        opens_at=latest.opens_at,
        closes_at=latest.closes_at,
        access_days=latest.access_days,
        selection_mode=latest.selection_mode,
        scoring_policy=latest.scoring_policy,
        release_policy=dict(latest.release_policy or {}),
    )
    db.add(new_ver)
    db.flush()

    old_secs = list(
        db.scalars(
            select(PackageSection)
            .where(PackageSection.package_version_id == latest.id)
            .order_by(PackageSection.position.asc())
        ).all()
    )
    for old_s in old_secs:
        new_s = PackageSection(
            package_version_id=new_ver.id,
            subject_id=old_s.subject_id,
            section_type=old_s.section_type,
            position=old_s.position,
            target_count=old_s.target_count,
        )
        db.add(new_s)
        db.flush()

        old_items = list(
            db.scalars(
                select(PackageQuestionItem)
                .where(PackageQuestionItem.section_id == old_s.id)
                .order_by(PackageQuestionItem.position.asc())
            ).all()
        )
        for it in old_items:
            db.add(
                PackageQuestionItem(
                    section_id=new_s.id,
                    question_version_id=it.question_version_id,
                    position=it.position,
                    points=it.points,
                )
            )

    db.add(
        PackagePublicationLog(
            version_id=new_ver.id,
            actor_id=actor.id,
            action="CLONED",
            note=f"Versi {new_ver.version_no} dibuat dari Versi {latest.version_no}.",
        )
    )
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="PKG_NEW_VERSION_CLONED",
            object_type="tryout_package_version",
            object_id=new_ver.id,
            request_id=_req_id(request),
            event_metadata={"code": pkg.code, "from_version": latest.version_no, "to_version": new_ver.version_no},
        )
    )
    db.commit()
    data = _serialize_package_version(db, pkg, new_ver, include_items=True, include_history=True)
    data["validation"] = _run_package_validation(db, new_ver)
    return data


# ---------------------------------------------------------------------------
# 4. Pilot / Voucher Grants (Admin & Student Eligibility)
# ---------------------------------------------------------------------------


@router.get("/admin/pilot-grants")
def admin_list_pilot_grants(
    status_filter: str | None = Query(default=None, alias="status"),
    package_version_id: UUID | None = Query(default=None),
    query: str | None = Query(default=None, max_length=120),
    _: User = Depends(_require_pkg_publisher),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(StudentPackageGrant).order_by(StudentPackageGrant.granted_at.desc())
    if package_version_id:
        stmt = stmt.where(StudentPackageGrant.package_version_id == package_version_id)
    grants = list(db.scalars(stmt.limit(200)).all())
    serialized = [_serialize_grant(db, g) for g in grants]
    if status_filter in {"ACTIVE", "EXPIRED", "REVOKED"}:
        serialized = [g for g in serialized if g["status"] == status_filter]
    if query and query.strip():
        q = query.strip().lower()
        serialized = [
            g
            for g in serialized
            if q in g["student_name"].lower()
            or q in (g["student_email"] or "").lower()
            or q in g["package_title"].lower()
            or q in g["source_ref"].lower()
        ]
    return serialized


@router.post("/admin/pilot-grants", status_code=status.HTTP_201_CREATED)
def admin_create_pilot_grant(
    payload: PilotGrantCreateIn,
    request: Request,
    actor: User = Depends(_require_pkg_publisher),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stu = db.get(StudentProfile, payload.student_id)
    if not stu:
        raise HTTPException(status_code=404, detail="Profil siswa tidak ditemukan.")
    pv = db.get(TryoutPackageVersion, payload.package_version_id)
    if not pv:
        raise HTTPException(status_code=404, detail="Versi paket try out tidak ditemukan.")
    if pv.status != "PUBLISHED":
        raise HTTPException(
            status_code=422, detail="Hak akses hanya dapat diberikan untuk paket yang sudah Dipublikasikan."
        )
    # PK-006: Level eligibility guard
    if stu.level_id != pv.level_id:
        raise HTTPException(
            status_code=422,
            detail="Jenjang siswa tidak sesuai dengan jenjang paket try out yang dipilih.",
        )

    src_ref = payload.source_ref.strip().upper()
    # PK-005: Strict idempotency on (source_type, source_ref, student_id, package_version_id)
    existing = db.scalar(
        select(StudentPackageGrant).where(
            StudentPackageGrant.source_type == payload.source_type,
            StudentPackageGrant.source_ref == src_ref,
            StudentPackageGrant.student_id == stu.id,
            StudentPackageGrant.package_version_id == pv.id,
        )
    )
    if existing:
        out = _serialize_grant(db, existing)
        out["already_existed"] = True
        return out

    now = _utcnow()
    days = payload.access_days or pv.access_days
    attempts = payload.max_attempts or pv.max_attempts

    grant = StudentPackageGrant(
        student_id=stu.id,
        package_version_id=pv.id,
        source_type=payload.source_type,
        source_ref=src_ref,
        status="ACTIVE",
        granted_at=now,
        expires_at=now + timedelta(days=days),
        max_attempts=attempts,
        used_attempts=0,
        price_snapshot_idr=0 if payload.source_type in {"PILOT_ADMIN", "VOUCHER"} else int(pv.price_idr),
        note=payload.note.strip() if payload.note else None,
        created_by=actor.id,
    )
    db.add(grant)
    db.flush()

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="PKG_PILOT_GRANT_CREATED",
            object_type="student_package_grant",
            object_id=grant.id,
            request_id=_req_id(request),
            event_metadata={
                "student_id": str(stu.id),
                "package_version_id": str(pv.id),
                "source_type": grant.source_type,
                "source_ref": grant.source_ref,
            },
        )
    )
    db.commit()
    out = _serialize_grant(db, grant)
    out["already_existed"] = False
    return out


@router.post("/admin/pilot-grants/{grant_id}/revoke")
def admin_revoke_pilot_grant(
    grant_id: UUID,
    payload: GrantRevokeIn,
    request: Request,
    actor: User = Depends(_require_pkg_publisher),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    grant = db.get(StudentPackageGrant, grant_id)
    if not grant:
        raise HTTPException(status_code=404, detail="Hak akses peserta tidak ditemukan.")
    grant.status = "REVOKED"
    grant.revoked_reason = payload.reason.strip()
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="PKG_GRANT_REVOKED",
            object_type="student_package_grant",
            object_id=grant.id,
            request_id=_req_id(request),
            event_metadata={"reason": grant.revoked_reason},
        )
    )
    db.commit()
    return _serialize_grant(db, grant)


@router.get("/me/package-grants")
def student_my_package_grants(
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    student_id = bundle.session.active_student_id if bundle.session else None
    if not student_id:
        stu = db.scalar(select(StudentProfile).where(StudentProfile.user_id == bundle.user.id))
        student_id = stu.id if stu else None
    if not student_id:
        return []
    grants = list(
        db.scalars(
            select(StudentPackageGrant)
            .where(StudentPackageGrant.student_id == student_id)
            .order_by(StudentPackageGrant.granted_at.desc())
        ).all()
    )
    return [_serialize_grant(db, g) for g in grants]
