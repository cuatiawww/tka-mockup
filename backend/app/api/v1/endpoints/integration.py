"""GC-05-06 Integration FastAPI endpoints: Canonical Dashboard Reconciliation, Subject Code Aliases, Dry-Run Legacy Audit & Validation Runs."""

from __future__ import annotations

import hashlib
import re
from datetime import datetime, timezone
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.deps import AuthBundle, get_full_scope_bundle
from app.db.session import get_db
from app.models.academic import Attempt, ExamPackage, Question, Subject
from app.models.cbt_attempts import CbtAttempt
from app.models.integration import (
    PackageValidationRun,
    QuestionLegacyMapping,
    SubjectCodeAlias,
)
from app.models.question_bank import QuestionBankItem, QuestionVersion
from app.models.registration import AuditLog, GuardianProfile, Level, StudentProfile
from app.models.tryout_packages import (
    StudentPackageGrant,
    TryoutPackage,
    TryoutPackageVersion,
)
from app.models.user import User

router = APIRouter(tags=["integration"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _req_id(request: Request) -> str:
    return request.headers.get("X-Request-Id") or str(uuid4())


def _require_cms_viewer(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN", "GURU", "TEACHER"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Anda tidak memiliki akses ke ringkasan dan audit integrasi.",
    )


def _require_admin_integrator(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Hanya Admin yang berwenang mengubah alias kode mapel atau menjalankan audit migrasi.",
    )


def _normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", text or "")).strip().lower()


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------


class SubjectAliasCreateIn(BaseModel):
    source_namespace: str = Field(default="IMPORT_CSV", min_length=2, max_length=64)
    legacy_code: str = Field(min_length=2, max_length=40)
    subject_id: str = Field(min_length=1, max_length=64)


# ---------------------------------------------------------------------------
# 1. Canonical Summary & Reconciliation (INT-001, INT-009)
# ---------------------------------------------------------------------------


@router.get("/admin/integration/summary")
def admin_integration_summary(
    _: User = Depends(_require_cms_viewer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Single canonical source-of-truth counts for CMS Ringkasan & Audit Integrasi."""
    # Latest version per canonical QuestionBankItem (GC-05)
    latest_qb_sub = (
        select(
            QuestionVersion.question_id,
            func.max(QuestionVersion.version_no).label("max_ver"),
        )
        .group_by(QuestionVersion.question_id)
        .subquery()
    )
    latest_qvs = list(
        db.scalars(
            select(QuestionVersion).join(
                latest_qb_sub,
                (QuestionVersion.question_id == latest_qb_sub.c.question_id)
                & (QuestionVersion.version_no == latest_qb_sub.c.max_ver),
            )
        ).all()
    )

    published_qb_count = int(
        db.scalar(
            select(func.count(QuestionVersion.id)).where(QuestionVersion.status == "PUBLISHED")
        )
        or 0
    )

    subjects = list(db.scalars(select(Subject).order_by(Subject.name.asc())).all())
    subject_map = {s.id: s for s in subjects}

    by_type = {
        "SINGLE_CHOICE": 0,
        "MULTIPLE_CHOICE": 0,
        "TRUE_FALSE_GROUP": 0,
    }
    by_status = {
        "total": len(latest_qvs),
        "published": published_qb_count,
        "draft": 0,
        "in_review": 0,
        "approved": 0,
        "archived": 0,
    }
    subj_agg: dict[str, dict[str, Any]] = {}

    for qv in latest_qvs:
        if qv.status in {"DRAFT", "REVISION_REQUIRED"}:
            by_status["draft"] += 1
        elif qv.status == "IN_REVIEW":
            by_status["in_review"] += 1
        elif qv.status == "APPROVED":
            by_status["approved"] += 1
        elif qv.status == "ARCHIVED":
            by_status["archived"] += 1

        if qv.question_type in by_type:
            by_type[qv.question_type] += 1

        row = subj_agg.get(qv.subject_id)
        if not row:
            subj = subject_map.get(qv.subject_id)
            row = {
                "subject_id": qv.subject_id,
                "subject_code": subj.code if subj else qv.subject_id,
                "subject_name": subj.name if subj else qv.subject_id,
                "jenjang": (subj.jenjang[0] if subj and subj.jenjang else "SMA"),
                "total": 0,
                "published": 0,
                "pg": 0,
                "mcma": 0,
                "kategori": 0,
            }
            subj_agg[qv.subject_id] = row

        row["total"] += 1
        if qv.status == "PUBLISHED":
            row["published"] += 1
        if qv.question_type == "SINGLE_CHOICE":
            row["pg"] += 1
        elif qv.question_type == "MULTIPLE_CHOICE":
            row["mcma"] += 1
        else:
            row["kategori"] += 1

    # Latest version per canonical TryoutPackage (GC-06)
    latest_pkg_sub = (
        select(
            TryoutPackageVersion.package_id,
            func.max(TryoutPackageVersion.version_no).label("max_ver"),
        )
        .group_by(TryoutPackageVersion.package_id)
        .subquery()
    )
    latest_pkg_statuses = list(
        db.scalars(
            select(TryoutPackageVersion.status).join(
                latest_pkg_sub,
                (TryoutPackageVersion.package_id == latest_pkg_sub.c.package_id)
                & (TryoutPackageVersion.version_no == latest_pkg_sub.c.max_ver),
            )
        ).all()
    )
    pkg_published_active = int(
        db.scalar(
            select(func.count(TryoutPackageVersion.id)).where(
                TryoutPackageVersion.status == "PUBLISHED"
            )
        )
        or 0
    )
    packages_summary = {
        "total": len(latest_pkg_statuses),
        "published": pkg_published_active,
        "draft": sum(1 for s in latest_pkg_statuses if s == "DRAFT"),
        "archived": sum(1 for s in latest_pkg_statuses if s == "ARCHIVED"),
        "superseded": sum(1 for s in latest_pkg_statuses if s == "SUPERSEDED"),
    }

    # Grants (GC-06)
    now = _utcnow()
    grants = list(db.scalars(select(StudentPackageGrant)).all())
    grants_summary = {
        "total": len(grants),
        "active": sum(1 for g in grants if g.status == "ACTIVE" and g.expires_at > now),
        "expired": sum(1 for g in grants if g.status == "EXPIRED" or (g.status == "ACTIVE" and g.expires_at <= now)),
        "revoked": sum(1 for g in grants if g.status == "REVOKED"),
    }

    # Real CBT Attempts (GC-08)
    cbt_states = list(db.scalars(select(CbtAttempt.state)).all())
    cbt_summary = {
        "total": len(cbt_states),
        "in_progress": sum(1 for s in cbt_states if s == "IN_PROGRESS"),
        "submitted": sum(1 for s in cbt_states if s in {"SUBMITTED", "AUTO_SUBMITTED"}),
        "expired": sum(1 for s in cbt_states if s == "AUTO_SUBMITTED"),
        "invalidated": sum(1 for s in cbt_states if s == "INVALIDATED"),
    }

    # Accounts
    users = list(db.scalars(select(User)).all())
    student_profiles_count = int(db.scalar(select(func.count(StudentProfile.id))) or 0)
    guardian_profiles_count = int(db.scalar(select(func.count(GuardianProfile.id))) or 0)
    accounts_summary = {
        "total_users": len(users),
        "super_admins": sum(1 for u in users if u.role.lower() in {"super_admin", "admin"}),
        "teachers": sum(1 for u in users if u.role.lower() in {"guru", "teacher"}),
        "students": max(student_profiles_count, sum(1 for u in users if u.role.lower() in {"murid", "student"})),
        "guardians": guardian_profiles_count,
    }

    # Legacy tables audit (read-only)
    legacy_questions_count = int(db.scalar(select(func.count(Question.id))) or 0)
    legacy_packages_count = int(db.scalar(select(func.count(ExamPackage.id))) or 0)
    legacy_attempts_count = int(db.scalar(select(func.count(Attempt.id))) or 0)

    mapping_statuses = list(db.scalars(select(QuestionLegacyMapping.status)).all())
    aliases_count = int(db.scalar(select(func.count(SubjectCodeAlias.id))) or 0)
    val_runs_count = int(db.scalar(select(func.count(PackageValidationRun.id))) or 0)

    legacy_audit = {
        "legacy_questions_count": legacy_questions_count,
        "legacy_packages_count": legacy_packages_count,
        "legacy_attempts_count": legacy_attempts_count,
        "mapped_verified": sum(1 for s in mapping_statuses if s == "VERIFIED"),
        "mapped_pending": sum(1 for s in mapping_statuses if s == "PENDING"),
        "mapped_conflict": sum(1 for s in mapping_statuses if s == "CONFLICT"),
        "aliases_count": aliases_count,
        "validation_runs_count": val_runs_count,
    }

    reconciliation_rows = [
        {
            "key": "bank_soal",
            "metric": "Bank Soal Aktif",
            "canonical_count": by_status["total"],
            "canonical_detail": f"{by_status['published']} Terbit • {by_status['draft']} Draft • {by_status['in_review']} Review",
            "legacy_count": legacy_questions_count,
            "status": "SYNCED" if legacy_questions_count == 0 or legacy_audit["mapped_conflict"] == 0 else "NEEDS_AUDIT",
        },
        {
            "key": "paket_tryout",
            "metric": "Paket Try Out",
            "canonical_count": packages_summary["total"],
            "canonical_detail": f"{packages_summary['published']} Terbit • {packages_summary['draft']} Draft",
            "legacy_count": legacy_packages_count,
            "status": "SYNCED",
        },
        {
            "key": "sesi_cbt",
            "metric": "Sesi Ujian Aktual",
            "canonical_count": cbt_summary["total"],
            "canonical_detail": f"{cbt_summary['submitted']} Selesai • {cbt_summary['in_progress']} Berlangsung",
            "legacy_count": legacy_attempts_count,
            "status": "SYNCED",
        },
    ]

    return {
        "generated_at": _utcnow().isoformat(),
        "bank_soal": {
            **by_status,
            "by_type": by_type,
            "by_subject": sorted(subj_agg.values(), key=lambda r: r["total"], reverse=True),
        },
        "tryout_packages": packages_summary,
        "grants": grants_summary,
        "cbt_attempts": cbt_summary,
        "accounts": accounts_summary,
        "legacy_audit": legacy_audit,
        "reconciliation_rows": reconciliation_rows,
    }


# ---------------------------------------------------------------------------
# 2. Subject Code Aliases CRUD (INT-002)
# ---------------------------------------------------------------------------


@router.get("/admin/integration/subject-aliases")
def admin_list_subject_aliases(
    _: User = Depends(_require_cms_viewer),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    rows = list(
        db.scalars(
            select(SubjectCodeAlias).order_by(
                SubjectCodeAlias.source_namespace.asc(),
                SubjectCodeAlias.legacy_code.asc(),
            )
        ).all()
    )
    subj_map = {s.id: s for s in db.scalars(select(Subject)).all()}
    return [
        {
            "id": str(r.id),
            "source_namespace": r.source_namespace,
            "legacy_code": r.legacy_code,
            "subject_id": r.subject_id,
            "subject_code": subj_map[r.subject_id].code if r.subject_id in subj_map else r.subject_id,
            "subject_name": subj_map[r.subject_id].name if r.subject_id in subj_map else r.subject_id,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/admin/integration/subject-aliases", status_code=status.HTTP_201_CREATED)
def admin_create_subject_alias(
    payload: SubjectAliasCreateIn,
    request: Request,
    actor: User = Depends(_require_admin_integrator),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    subj = db.get(Subject, payload.subject_id)
    if not subj:
        raise HTTPException(status_code=422, detail="Mata pelajaran kanonik tidak ditemukan.")
    ns = payload.source_namespace.strip().upper()
    code = payload.legacy_code.strip().upper()

    existing = db.scalar(
        select(SubjectCodeAlias).where(
            SubjectCodeAlias.source_namespace == ns,
            SubjectCodeAlias.legacy_code == code,
        )
    )
    if existing:
        existing.subject_id = subj.id
        alias = existing
    else:
        alias = SubjectCodeAlias(
            source_namespace=ns,
            legacy_code=code,
            subject_id=subj.id,
        )
        db.add(alias)
        db.flush()

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="INTEGRATION_SUBJECT_ALIAS_SAVED",
            object_type="subject_code_alias",
            object_id=alias.id,
            request_id=_req_id(request),
            event_metadata={"namespace": ns, "legacy_code": code, "subject_id": subj.id},
        )
    )
    db.commit()
    return {
        "id": str(alias.id),
        "source_namespace": alias.source_namespace,
        "legacy_code": alias.legacy_code,
        "subject_id": alias.subject_id,
        "subject_code": subj.code,
        "subject_name": subj.name,
        "created_at": alias.created_at.isoformat(),
    }


@router.delete(
    "/admin/integration/subject-aliases/{alias_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
)
def admin_delete_subject_alias(
    alias_id: UUID,
    request: Request,
    actor: User = Depends(_require_admin_integrator),
    db: Session = Depends(get_db),
) -> Response:
    alias = db.get(SubjectCodeAlias, alias_id)
    if not alias:
        raise HTTPException(status_code=404, detail="Alias kode mapel tidak ditemukan.")
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="INTEGRATION_SUBJECT_ALIAS_DELETED",
            object_type="subject_code_alias",
            object_id=alias.id,
            request_id=_req_id(request),
            event_metadata={"namespace": alias.source_namespace, "legacy_code": alias.legacy_code},
        )
    )
    db.delete(alias)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# 3. Legacy Question Mapping & Safe Non-Destructive Dry-Run Audit (INT-008)
# ---------------------------------------------------------------------------


@router.get("/admin/integration/legacy-mappings")
def admin_list_legacy_mappings(
    status_filter: str | None = Query(default=None, alias="status"),
    _: User = Depends(_require_cms_viewer),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(QuestionLegacyMapping).order_by(QuestionLegacyMapping.updated_at.desc())
    if status_filter in {"PENDING", "VERIFIED", "CONFLICT"}:
        stmt = stmt.where(QuestionLegacyMapping.status == status_filter)
    rows = list(db.scalars(stmt.limit(200)).all())

    q_ids = {r.question_id for r in rows if r.question_id}
    qb_map = (
        {q.id: q.code for q in db.scalars(select(QuestionBankItem).where(QuestionBankItem.id.in_(q_ids))).all()}
        if q_ids
        else {}
    )
    return [
        {
            "id": str(r.id),
            "source_namespace": r.source_namespace,
            "legacy_id": r.legacy_id,
            "question_id": str(r.question_id) if r.question_id else None,
            "question_code": qb_map.get(r.question_id) if r.question_id else None,
            "question_version_id": str(r.question_version_id) if r.question_version_id else None,
            "status": r.status,
            "conflict_reason": r.conflict_reason,
            "raw_source": r.raw_source,
            "updated_at": r.updated_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/admin/integration/dry-run")
def admin_run_legacy_dry_run(
    request: Request,
    actor: User = Depends(_require_admin_integrator),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Non-destructive dry-run audit comparing legacy `questions` against canonical GC-05 Bank Soal (INT-008)."""
    legacy_questions = list(db.scalars(select(Question).order_by(Question.id.asc())).all())
    subjects_by_id = {s.id: s for s in db.scalars(select(Subject)).all()}
    subjects_by_code = {s.code.upper(): s for s in subjects_by_id.values()}
    aliases = {
        a.legacy_code.upper(): a.subject_id
        for a in db.scalars(select(SubjectCodeAlias)).all()
    }
    levels = {lv.code.upper(): lv for lv in db.scalars(select(Level)).all()}

    # Build lookup of canonical question versions by normalized stem hash
    canonical_qvs = list(db.scalars(select(QuestionVersion)).all())
    canonical_by_stem: dict[str, QuestionVersion] = {}
    for qv in canonical_qvs:
        norm = _normalize_text(qv.stem_text)
        if norm:
            h = hashlib.sha256(norm.encode("utf-8")).hexdigest()
            canonical_by_stem[h] = qv

    counts = {"scanned": len(legacy_questions), "verified": 0, "pending": 0, "conflict": 0}
    audit_items: list[dict[str, Any]] = []

    for lq in legacy_questions:
        conflicts: list[str] = []

        # 1. Level check
        lv_code = "SMA" if lq.jenjang.upper() in {"SMA", "SMA_SMK", "SMK"} else lq.jenjang.upper()
        if lv_code not in levels:
            conflicts.append(f"Jenjang '{lq.jenjang}' tidak dikenali.")

        # 2. Subject resolution via canonical id, code, or SubjectCodeAlias
        resolved_subj_id = None
        if lq.subject_id in subjects_by_id:
            resolved_subj_id = lq.subject_id
        elif lq.subject_id.upper() in subjects_by_code:
            resolved_subj_id = subjects_by_code[lq.subject_id.upper()].id
        elif lq.subject_id.upper() in aliases:
            resolved_subj_id = aliases[lq.subject_id.upper()]
        else:
            conflicts.append(f"Kode mapel '{lq.subject_id}' belum memiliki pemetaan kanonik.")

        # 3. Answer key & explanation check
        has_key = bool(lq.correct_key or (lq.correct_keys and len(lq.correct_keys) > 0) or (lq.statements and len(lq.statements) > 0))
        if not has_key:
            conflicts.append("Kunci jawaban kosong atau tidak lengkap.")
        if not (lq.explanation or "").strip():
            conflicts.append("Pembahasan soal kosong.")

        # 4. Canonical stem match check
        stem_hash = hashlib.sha256(_normalize_text(lq.stem).encode("utf-8")).hexdigest()
        matched_qv = canonical_by_stem.get(stem_hash)

        if conflicts:
            map_status = "CONFLICT"
            counts["conflict"] += 1
        elif matched_qv:
            map_status = "VERIFIED"
            counts["verified"] += 1
        else:
            map_status = "PENDING"
            counts["pending"] += 1

        existing_map = db.scalar(
            select(QuestionLegacyMapping).where(
                QuestionLegacyMapping.source_namespace == "LEGACY_QUESTIONS",
                QuestionLegacyMapping.legacy_id == lq.id,
            )
        )
        raw_snapshot = {
            "jenjang": lq.jenjang,
            "subject_id": lq.subject_id,
            "resolved_subject_id": resolved_subj_id,
            "format": lq.format,
            "stem_preview": (lq.stem or "")[:120],
        }
        if existing_map:
            existing_map.question_id = matched_qv.question_id if matched_qv else None
            existing_map.question_version_id = matched_qv.id if matched_qv else None
            existing_map.status = map_status
            existing_map.conflict_reason = "; ".join(conflicts) if conflicts else None
            existing_map.raw_source = raw_snapshot
            existing_map.updated_at = _utcnow()
        else:
            db.add(
                QuestionLegacyMapping(
                    source_namespace="LEGACY_QUESTIONS",
                    legacy_id=lq.id,
                    question_id=matched_qv.question_id if matched_qv else None,
                    question_version_id=matched_qv.id if matched_qv else None,
                    status=map_status,
                    conflict_reason="; ".join(conflicts) if conflicts else None,
                    raw_source=raw_snapshot,
                )
            )

        audit_items.append(
            {
                "legacy_id": lq.id,
                "jenjang": lq.jenjang,
                "subject_id": lq.subject_id,
                "resolved_subject_id": resolved_subj_id,
                "status": map_status,
                "conflict_reason": "; ".join(conflicts) if conflicts else None,
                "matched_question_version_id": str(matched_qv.id) if matched_qv else None,
                "stem_preview": (lq.stem or "")[:100],
            }
        )

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="INTEGRATION_DRY_RUN_COMPLETED",
            object_type="question_legacy_mapping",
            object_id=None,
            request_id=_req_id(request),
            event_metadata=counts,
        )
    )
    db.commit()

    return {
        "checked_at": _utcnow().isoformat(),
        "mutated_canonical": False,
        "counts": counts,
        "items": audit_items[:100],
    }


# ---------------------------------------------------------------------------
# 4. Package Validation Runs History
# ---------------------------------------------------------------------------


@router.get("/admin/integration/validation-runs")
def admin_list_validation_runs(
    package_version_id: UUID | None = Query(default=None),
    limit: int = Query(default=30, ge=1, le=100),
    _: User = Depends(_require_cms_viewer),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(PackageValidationRun).order_by(PackageValidationRun.checked_at.desc())
    if package_version_id:
        stmt = stmt.where(PackageValidationRun.package_version_id == package_version_id)
    runs = list(db.scalars(stmt.limit(limit)).all())

    pv_ids = {r.package_version_id for r in runs}
    actor_ids = {r.actor_id for r in runs}

    pvs = (
        {pv.id: pv for pv in db.scalars(select(TryoutPackageVersion).where(TryoutPackageVersion.id.in_(pv_ids))).all()}
        if pv_ids
        else {}
    )
    pkg_ids = {pv.package_id for pv in pvs.values()}
    pkgs = (
        {p.id: p for p in db.scalars(select(TryoutPackage).where(TryoutPackage.id.in_(pkg_ids))).all()}
        if pkg_ids
        else {}
    )
    actors = (
        {u.id: u.name for u in db.scalars(select(User).where(User.id.in_(actor_ids))).all()}
        if actor_ids
        else {}
    )

    out: list[dict[str, Any]] = []
    for r in runs:
        pv = pvs.get(r.package_version_id)
        pkg = pkgs.get(pv.package_id) if pv else None
        out.append(
            {
                "id": str(r.id),
                "package_id": str(pkg.id) if pkg else "",
                "package_code": pkg.code if pkg else "-",
                "package_title": pv.title if pv else "-",
                "package_version_id": str(r.package_version_id),
                "version_no": pv.version_no if pv else 1,
                "input_hash": r.input_hash,
                "status": r.status,
                "checked_at": r.checked_at.isoformat(),
                "actor_name": actors.get(r.actor_id, "Admin"),
                "issues": r.issues or {},
            }
        )
    return out
