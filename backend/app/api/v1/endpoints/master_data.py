"""GC-04 Master Data FastAPI endpoints: Schools, External API Sync, Levels/Grades, Subjects, Academic Years & School Requests."""

from __future__ import annotations

import re
from datetime import date, datetime, timezone
from typing import Any, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.v1.deps import AuthBundle, get_full_scope_bundle, require_roles
from app.db.session import get_db
from app.models.academic import Subject
from app.models.master_data import (
    AcademicYear,
    GradeSubject,
    MasterDataSource,
    SchoolImportBatch,
    SchoolImportRow,
)
from app.models.registration import AuditLog, Grade, Level, School, SchoolRequest, StudentProfile
from app.models.user import User
from app.services.school_sync import (
    ExternalSchoolApiError,
    apply_school_import_batch,
    fetch_external_schools,
    normalize_external_row,
    rollback_school_import_batch,
    stage_school_import_batch,
)
from app.services.sync_public_schools import run_bulk_sync

router = APIRouter(tags=["master-data"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _req_id(request: Request) -> str:
    return request.headers.get("X-Request-Id") or str(uuid4())


def _require_master_reader(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN", "GURU", "TEACHER"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Anda tidak memiliki izin untuk melihat master data.",
    )


def _require_master_writer(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Hanya Admin yang dapat mengubah master data.",
    )


def _require_super_admin(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    if bundle.user.role.upper() == "SUPER_ADMIN" or "SUPER_ADMIN" in {
        c.upper() for c in bundle.role_codes
    }:
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Tindakan ini memerlukan otorisasi Super Admin.",
    )


# ============================================================================
# Schemas
# ============================================================================


class SchoolCreateIn(BaseModel):
    npsn: str | None = Field(default=None, max_length=32)
    name: str = Field(min_length=2, max_length=200)
    level_code: Literal["SD", "SMP", "SMA"]
    city: str = Field(min_length=2, max_length=80)
    province: str = Field(min_length=2, max_length=80)
    form_code: str | None = Field(default=None, max_length=20)
    ownership: Literal["NEGERI", "SWASTA"] | None = None
    address: str | None = None


class SchoolPatchIn(BaseModel):
    npsn: str | None = Field(default=None, max_length=32)
    name: str | None = Field(default=None, min_length=2, max_length=200)
    level_code: Literal["SD", "SMP", "SMA"] | None = None
    city: str | None = Field(default=None, min_length=2, max_length=80)
    province: str | None = Field(default=None, min_length=2, max_length=80)
    form_code: str | None = Field(default=None, max_length=20)
    ownership: Literal["NEGERI", "SWASTA"] | None = None
    address: str | None = None
    status: Literal["ACTIVE", "INACTIVE"] | None = None


class SchoolImportCreateIn(BaseModel):
    source_code: str = Field(default="API_SEKOLAH_WANRABBAE", max_length=40)
    mode: Literal["external_api", "manual_rows"] = "external_api"
    external_mode: Literal["search", "npsn", "level"] = "search"
    query: str | None = None
    npsn: str | None = None
    level_form: Literal["SD", "SMP", "SMA", "SMK"] | None = None
    page: int = Field(default=1, ge=1, le=50)
    per_page: int = Field(default=20, ge=1, le=50)
    rows: list[dict[str, Any]] | None = None
    auto_approve_and_apply: bool = False


class BulkSyncIn(BaseModel):
    levels: list[Literal["SD", "SMP", "SMA", "SMK"]] = Field(
        default_factory=lambda: ["SD", "SMP", "SMA", "SMK"]
    )
    pages_per_level: int = Field(default=3, ge=1, le=10)
    per_page: int = Field(default=50, ge=10, le=50)
    start_page: int = Field(default=1, ge=1, le=100)


class SchoolRequestReviewIn(BaseModel):
    decision: Literal["APPROVE", "REJECT"]
    review_note: str | None = Field(default=None, max_length=500)
    existing_school_id: UUID | None = None
    create_school: SchoolCreateIn | None = None


class SubjectCreateIn(BaseModel):
    code: str = Field(min_length=2, max_length=30)
    name: str = Field(min_length=2, max_length=100)
    jenjang: list[str] = Field(default_factory=lambda: ["SMA_SMK"])
    category: Literal["wajib", "pilihan"] = "wajib"
    description: str = ""
    grade_ids: list[UUID] = Field(default_factory=list)


class SubjectPatchIn(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=100)
    category: Literal["wajib", "pilihan"] | None = None
    description: str | None = None
    is_active: bool | None = None
    grade_ids: list[UUID] | None = None


class AcademicYearCreateIn(BaseModel):
    label: str = Field(min_length=4, max_length=20)
    starts_on: date
    ends_on: date
    is_default: bool = False


class AcademicYearPatchIn(BaseModel):
    starts_on: date | None = None
    ends_on: date | None = None
    is_default: bool | None = None
    is_active: bool | None = None


class SourcePatchIn(BaseModel):
    name: str | None = Field(default=None, max_length=150)
    base_url: str | None = None
    license_note: str | None = None
    enabled: bool | None = None


class ActiveToggleIn(BaseModel):
    is_active: bool


# ============================================================================
# Helpers
# ============================================================================


def _serialize_school(
    school: School,
    level_map: dict[UUID, Level],
    source_map: dict[UUID, MasterDataSource],
) -> dict[str, Any]:
    lv = level_map.get(school.level_id)
    src = source_map.get(school.source_id) if school.source_id else None
    return {
        "id": str(school.id),
        "npsn": school.npsn,
        "name": school.name,
        "level_id": str(school.level_id),
        "level_code": lv.code if lv else "",
        "level_name": lv.name if lv else "",
        "city": school.city,
        "province": school.province,
        "form_code": school.form_code or (lv.code if lv else ""),
        "ownership": school.ownership,
        "address": school.address,
        "status": school.status,
        "source_code": src.code if src else None,
        "source_name": src.name if src else "Input Lokal",
        "last_synced_at": school.last_synced_at.isoformat() if school.last_synced_at else None,
        "updated_at": school.updated_at.isoformat(),
    }


def _query_schools_paginated(
    db: Session,
    *,
    query: str | None,
    level_code: str | None,
    level_id: UUID | None,
    province: str | None,
    city: str | None,
    status_filter: str | None,
    page: int,
    limit: int,
    public_only_active: bool,
) -> dict[str, Any]:
    levels = list(db.scalars(select(Level)).all())
    level_map = {lv.id: lv for lv in levels}
    level_by_code = {lv.code.upper(): lv for lv in levels}
    sources = list(db.scalars(select(MasterDataSource)).all())
    source_map = {s.id: s for s in sources}

    stmt = select(School)
    if public_only_active:
        stmt = stmt.where(School.status == "ACTIVE")
    elif status_filter in {"ACTIVE", "INACTIVE"}:
        stmt = stmt.where(School.status == status_filter)

    if level_id:
        stmt = stmt.where(School.level_id == level_id)
    elif level_code:
        norm_code = "SMA" if level_code.upper() == "SMA_SMK" else level_code.upper()
        lv = level_by_code.get(norm_code)
        if lv:
            stmt = stmt.where(School.level_id == lv.id)

    if province:
        stmt = stmt.where(func.lower(School.province) == province.strip().lower())
    if city:
        stmt = stmt.where(func.lower(School.city) == city.strip().lower())

    if query and query.strip():
        q = query.strip()
        like_pat = f"%{q}%"
        stmt = stmt.where(
            or_(
                School.npsn == q,
                School.npsn.ilike(like_pat),
                School.name.ilike(like_pat),
                School.city.ilike(like_pat),
            )
        )

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(School.updated_at.desc(), School.name.asc())
            .offset((page - 1) * limit)
            .limit(limit)
        ).all()
    )

    # Distinct filter facets
    provinces = sorted(
        {
            p
            for p in db.scalars(select(School.province).distinct()).all()
            if p
        }
    )
    city_stmt = select(School.city).distinct()
    if province:
        city_stmt = city_stmt.where(func.lower(School.province) == province.strip().lower())
    cities = sorted({c for c in db.scalars(city_stmt).all() if c})

    return {
        "items": [_serialize_school(s, level_map, source_map) for s in rows],
        "total": total,
        "page": page,
        "limit": limit,
        "provinces": provinces,
        "cities": cities,
    }


# ============================================================================
# 1. Public Master Read Endpoints (GC-04 Section 6)
# ============================================================================


@router.get("/master/levels")
def public_list_levels(db: Session = Depends(get_db)) -> list[dict[str, Any]]:
    levels = list(db.scalars(select(Level).where(Level.is_active.is_(True)).order_by(Level.code)).all())
    order_rank = {"SD": 1, "SMP": 2, "SMA": 3}
    levels.sort(key=lambda lv: order_rank.get(lv.code.upper(), 99))
    grades = list(
        db.scalars(
            select(Grade).where(Grade.is_active.is_(True)).order_by(Grade.grade_no.asc())
        ).all()
    )
    grades_by_level: dict[UUID, list[dict[str, Any]]] = {}
    for g in grades:
        grades_by_level.setdefault(g.level_id, []).append(
            {"id": str(g.id), "grade_no": g.grade_no, "name": g.name, "is_active": g.is_active}
        )
    return [
        {
            "id": str(lv.id),
            "code": lv.code,
            "name": lv.name,
            "is_active": lv.is_active,
            "grades": grades_by_level.get(lv.id, []),
        }
        for lv in levels
    ]


@router.get("/master/grades")
def public_list_grades(
    level_id: UUID | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(Grade).where(Grade.is_active.is_(True))
    if level_id:
        stmt = stmt.where(Grade.level_id == level_id)
    grades = list(db.scalars(stmt.order_by(Grade.grade_no.asc())).all())
    return [
        {
            "id": str(g.id),
            "level_id": str(g.level_id),
            "grade_no": g.grade_no,
            "name": g.name,
            "is_active": g.is_active,
        }
        for g in grades
    ]


@router.get("/master/schools")
def public_search_schools(
    query: str | None = Query(default=None, max_length=120),
    level_id: UUID | None = Query(default=None),
    level_code: str | None = Query(default=None, max_length=16),
    province: str | None = Query(default=None, max_length=80),
    city: str | None = Query(default=None, max_length=80),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=20),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return _query_schools_paginated(
        db,
        query=query,
        level_code=level_code,
        level_id=level_id,
        province=province,
        city=city,
        status_filter="ACTIVE",
        page=page,
        limit=limit,
        public_only_active=True,
    )


# ============================================================================
# 2. Admin Master Data — Schools CRUD + Live External School API Preview
# ============================================================================


@router.get("/admin/master/schools")
def admin_list_schools(
    query: str | None = Query(default=None, max_length=120),
    level_code: str | None = Query(default=None, max_length=16),
    province: str | None = Query(default=None, max_length=80),
    city: str | None = Query(default=None, max_length=80),
    status_filter: str | None = Query(default=None, alias="status"),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=100),
    _: User = Depends(_require_master_reader),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return _query_schools_paginated(
        db,
        query=query,
        level_code=level_code,
        level_id=None,
        province=province,
        city=city,
        status_filter=status_filter,
        page=page,
        limit=limit,
        public_only_active=False,
    )


@router.get("/admin/master/schools/external-preview")
def admin_preview_external_schools(
    source_code: str = Query(default="API_SEKOLAH_WANRABBAE"),
    mode: Literal["search", "npsn", "level"] = Query(default="search"),
    query: str | None = Query(default=None, max_length=100),
    npsn: str | None = Query(default=None, max_length=32),
    level_form: Literal["SD", "SMP", "SMA", "SMK"] | None = Query(default=None),
    page: int = Query(default=1, ge=1, le=50),
    per_page: int = Query(default=15, ge=1, le=50),
    _: User = Depends(_require_master_reader),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Live query against the configured Indonesian School API (zero PII sent)."""
    source = db.scalar(select(MasterDataSource).where(MasterDataSource.code == source_code))
    if not source or not source.base_url:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sumber data eksternal tidak ditemukan atau URL belum dikonfigurasi.",
        )
    if not source.enabled:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Sumber data eksternal sedang dinonaktifkan.",
        )

    try:
        raw_rows = fetch_external_schools(
            source.base_url,
            mode=mode,
            query=query,
            npsn=npsn,
            level_form=level_form,
            page=page,
            per_page=per_page,
        )
    except ExternalSchoolApiError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    npsns = [str(r.get("npsn")).strip() for r in raw_rows if r.get("npsn")]
    existing_npsns = (
        set(db.scalars(select(School.npsn).where(School.npsn.in_(npsns))).all()) if npsns else set()
    )

    items = []
    for raw in raw_rows:
        norm, errors = normalize_external_row(raw)
        items.append(
            {
                "raw": raw,
                "normalized": norm,
                "errors": errors,
                "already_in_local_db": bool(norm["npsn"] and norm["npsn"] in existing_npsns),
            }
        )

    return {
        "source": {
            "id": str(source.id),
            "code": source.code,
            "name": source.name,
            "base_url": source.base_url,
        },
        "count": len(items),
        "items": items,
    }


@router.post("/admin/master/schools", status_code=status.HTTP_201_CREATED)
def admin_create_school(
    payload: SchoolCreateIn,
    request: Request,
    actor: User = Depends(_require_master_writer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    level = db.scalar(select(Level).where(Level.code == payload.level_code))
    if not level:
        raise HTTPException(status_code=400, detail="Jenjang tidak valid.")

    npsn = payload.npsn.strip() if payload.npsn else None
    if npsn:
        dup = db.scalar(select(School).where(School.npsn == npsn))
        if dup:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"NPSN {npsn} sudah terdaftar pada sekolah '{dup.name}'.",
            )

    school = School(
        npsn=npsn,
        name=re.sub(r"\s+", " ", payload.name).strip(),
        level_id=level.id,
        city=payload.city.strip(),
        province=payload.province.strip(),
        form_code=(payload.form_code or payload.level_code).upper(),
        ownership=payload.ownership,
        address=payload.address.strip() if payload.address else None,
        status="ACTIVE",
    )
    db.add(school)
    db.flush()

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="MASTER_SCHOOL_CREATED",
            object_type="school",
            object_id=school.id,
            request_id=_req_id(request),
            event_metadata={"npsn": school.npsn, "name": school.name, "level": level.code},
        )
    )
    db.commit()
    db.refresh(school)
    return _serialize_school(school, {level.id: level}, {})


@router.patch("/admin/master/schools/{school_id}")
def admin_update_school(
    school_id: UUID,
    payload: SchoolPatchIn,
    request: Request,
    actor: User = Depends(_require_master_writer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    school = db.get(School, school_id)
    if not school:
        raise HTTPException(status_code=404, detail="Sekolah tidak ditemukan.")

    before = {
        "npsn": school.npsn,
        "name": school.name,
        "city": school.city,
        "province": school.province,
        "status": school.status,
    }

    if payload.npsn is not None:
        clean_npsn = payload.npsn.strip() or None
        if clean_npsn and clean_npsn != school.npsn:
            dup = db.scalar(select(School).where(School.npsn == clean_npsn))
            if dup:
                raise HTTPException(
                    status_code=409,
                    detail=f"NPSN {clean_npsn} sudah dipakai oleh '{dup.name}'.",
                )
        school.npsn = clean_npsn

    if payload.name is not None:
        school.name = re.sub(r"\s+", " ", payload.name).strip()
    if payload.level_code is not None:
        lv = db.scalar(select(Level).where(Level.code == payload.level_code))
        if not lv:
            raise HTTPException(status_code=400, detail="Jenjang tidak valid.")
        school.level_id = lv.id
    if payload.city is not None:
        school.city = payload.city.strip()
    if payload.province is not None:
        school.province = payload.province.strip()
    if payload.form_code is not None:
        school.form_code = payload.form_code.strip().upper() or None
    if payload.ownership is not None:
        school.ownership = payload.ownership
    if payload.address is not None:
        school.address = payload.address.strip() or None
    if payload.status is not None:
        school.status = payload.status

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="MASTER_SCHOOL_UPDATED",
            object_type="school",
            object_id=school.id,
            request_id=_req_id(request),
            event_metadata={
                "before": before,
                "after": {
                    "npsn": school.npsn,
                    "name": school.name,
                    "city": school.city,
                    "province": school.province,
                    "status": school.status,
                },
            },
        )
    )
    db.commit()
    db.refresh(school)
    levels = {lv.id: lv for lv in db.scalars(select(Level)).all()}
    sources = {s.id: s for s in db.scalars(select(MasterDataSource)).all()}
    return _serialize_school(school, levels, sources)


# ============================================================================
# 3. Admin Sources & Staging Import Pipeline (Approve -> Apply -> Rollback)
# ============================================================================


@router.get("/admin/master/sources")
def admin_list_sources(
    _: User = Depends(_require_master_reader),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    sources = list(db.scalars(select(MasterDataSource).order_by(MasterDataSource.name)).all())
    return [
        {
            "id": str(s.id),
            "code": s.code,
            "name": s.name,
            "base_url": s.base_url,
            "license_note": s.license_note,
            "enabled": s.enabled,
            "updated_at": s.updated_at.isoformat(),
        }
        for s in sources
    ]


@router.patch("/admin/master/sources/{source_id}")
def admin_update_source(
    source_id: UUID,
    payload: SourcePatchIn,
    _: User = Depends(_require_super_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    src = db.get(MasterDataSource, source_id)
    if not src:
        raise HTTPException(status_code=404, detail="Sumber data tidak ditemukan.")
    if payload.name is not None:
        src.name = payload.name.strip()
    if payload.base_url is not None:
        src.base_url = payload.base_url.strip() or None
    if payload.license_note is not None:
        src.license_note = payload.license_note.strip() or None
    if payload.enabled is not None:
        src.enabled = payload.enabled
    db.commit()
    db.refresh(src)
    return {
        "id": str(src.id),
        "code": src.code,
        "name": src.name,
        "base_url": src.base_url,
        "license_note": src.license_note,
        "enabled": src.enabled,
    }


@router.get("/admin/school-imports")
def admin_list_import_batches(
    _: User = Depends(_require_master_reader),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    batches = list(
        db.scalars(
            select(SchoolImportBatch).order_by(SchoolImportBatch.created_at.desc()).limit(30)
        ).all()
    )
    sources = {s.id: s for s in db.scalars(select(MasterDataSource)).all()}
    return [
        {
            "id": str(b.id),
            "source_code": sources[b.source_id].code if b.source_id in sources else "",
            "source_name": sources[b.source_id].name if b.source_id in sources else "",
            "checksum": b.checksum[:12],
            "status": b.status,
            "summary": b.summary,
            "created_at": b.created_at.isoformat(),
            "approved_at": b.approved_at.isoformat() if b.approved_at else None,
            "applied_at": b.applied_at.isoformat() if b.applied_at else None,
        }
        for b in batches
    ]


@router.get("/admin/school-imports/{batch_id}")
def admin_get_import_batch(
    batch_id: UUID,
    _: User = Depends(_require_master_reader),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    batch = db.get(SchoolImportBatch, batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Batch impor tidak ditemukan.")
    source = db.get(MasterDataSource, batch.source_id)
    rows = list(
        db.scalars(
            select(SchoolImportRow)
            .where(SchoolImportRow.batch_id == batch.id)
            .order_by(SchoolImportRow.row_no.asc())
            .limit(100)
        ).all()
    )
    return {
        "id": str(batch.id),
        "source_code": source.code if source else "",
        "source_name": source.name if source else "",
        "checksum": batch.checksum,
        "status": batch.status,
        "summary": batch.summary,
        "created_at": batch.created_at.isoformat(),
        "approved_at": batch.approved_at.isoformat() if batch.approved_at else None,
        "applied_at": batch.applied_at.isoformat() if batch.applied_at else None,
        "rows": [
            {
                "id": str(r.id),
                "row_no": r.row_no,
                "action": r.action,
                "normalized_data": r.normalized_data,
                "errors": r.errors,
                "before_data": r.before_data,
                "after_data": r.after_data,
            }
            for r in rows
        ],
    }


@router.post("/admin/school-imports", status_code=status.HTTP_201_CREATED)
def admin_create_import_batch(
    payload: SchoolImportCreateIn,
    request: Request,
    actor: User = Depends(_require_master_writer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    source = db.scalar(
        select(MasterDataSource).where(MasterDataSource.code == payload.source_code)
    )
    if not source:
        raise HTTPException(status_code=404, detail="Sumber data tidak ditemukan.")

    if payload.mode == "external_api":
        if not source.enabled or not source.base_url:
            raise HTTPException(
                status_code=400, detail="Sumber API eksternal belum diaktifkan."
            )
        try:
            raw_rows = fetch_external_schools(
                source.base_url,
                mode=payload.external_mode,
                query=payload.query,
                npsn=payload.npsn,
                level_form=payload.level_form,
                page=payload.page,
                per_page=payload.per_page,
            )
        except ExternalSchoolApiError as exc:
            raise HTTPException(status_code=502, detail=str(exc)) from exc
    else:
        raw_rows = payload.rows or []

    if not raw_rows:
        raise HTTPException(
            status_code=400,
            detail="Tidak ada baris sekolah yang ditemukan untuk diproses ke staging.",
        )

    rid = _req_id(request)
    batch, was_duplicate = stage_school_import_batch(
        db,
        source=source,
        uploaded_by=actor.id,
        raw_rows=raw_rows,
        request_id=rid,
    )

    is_super = actor.role.upper() == "SUPER_ADMIN"
    if payload.auto_approve_and_apply and is_super and batch.status in {"STAGED", "VALIDATED"}:
        batch.status = "APPROVED"
        batch.approved_by = actor.id
        batch.approved_at = _utcnow()
        db.commit()
        batch = apply_school_import_batch(
            db, batch=batch, actor_user_id=actor.id, request_id=rid
        )

    return {
        "id": str(batch.id),
        "status": batch.status,
        "idempotent_reused": was_duplicate,
        "summary": batch.summary,
    }


@router.post("/admin/master/schools/bulk-sync")
def admin_bulk_sync_schools(
    payload: BulkSyncIn,
    request: Request,
    actor: User = Depends(_require_super_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Pull multiple pages across SD/SMP/SMA/SMK from external public API directly into PostgreSQL."""
    try:
        return run_bulk_sync(
            db,
            actor_user_id=actor.id,
            levels=list(payload.levels),
            pages_per_level=payload.pages_per_level,
            per_page=payload.per_page,
            start_page=payload.start_page,
            request_id=_req_id(request),
        )
    except ExternalSchoolApiError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/admin/school-imports/{batch_id}/approve")
def admin_approve_import_batch(
    batch_id: UUID,
    request: Request,
    actor: User = Depends(_require_super_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    batch = db.get(SchoolImportBatch, batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Batch tidak ditemukan.")
    if batch.status not in {"STAGED", "VALIDATED"}:
        raise HTTPException(
            status_code=400,
            detail=f"Batch berstatus {batch.status} tidak dapat disetujui.",
        )
    batch.status = "APPROVED"
    batch.approved_by = actor.id
    batch.approved_at = _utcnow()
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="SCHOOL_IMPORT_APPROVED",
            object_type="school_import_batch",
            object_id=batch.id,
            request_id=_req_id(request),
            event_metadata={"summary": batch.summary},
        )
    )
    db.commit()
    return {"id": str(batch.id), "status": batch.status}


@router.post("/admin/school-imports/{batch_id}/apply")
def admin_apply_import_batch(
    batch_id: UUID,
    request: Request,
    actor: User = Depends(_require_super_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    batch = db.get(SchoolImportBatch, batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Batch tidak ditemukan.")
    if batch.status == "APPLIED":
        return {"id": str(batch.id), "status": batch.status, "summary": batch.summary}
    if batch.status != "APPROVED":
        raise HTTPException(
            status_code=400,
            detail="Batch harus disetujui (APPROVED) terlebih dahulu sebelum diterapkan.",
        )
    updated = apply_school_import_batch(
        db, batch=batch, actor_user_id=actor.id, request_id=_req_id(request)
    )
    return {"id": str(updated.id), "status": updated.status, "summary": updated.summary}


@router.post("/admin/school-imports/{batch_id}/rollback")
def admin_rollback_import_batch(
    batch_id: UUID,
    request: Request,
    actor: User = Depends(_require_super_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    batch = db.get(SchoolImportBatch, batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Batch tidak ditemukan.")
    if batch.status != "APPLIED":
        raise HTTPException(
            status_code=400, detail="Hanya batch berstatus APPLIED yang dapat di-rollback."
        )
    updated = rollback_school_import_batch(
        db, batch=batch, actor_user_id=actor.id, request_id=_req_id(request)
    )
    return {"id": str(updated.id), "status": updated.status, "summary": updated.summary}


# ============================================================================
# 4. Admin School Requests Review Queue
# ============================================================================


@router.get("/admin/school-requests")
def admin_list_school_requests(
    status_filter: str | None = Query(default=None, alias="status"),
    _: User = Depends(_require_master_reader),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(SchoolRequest).order_by(SchoolRequest.created_at.desc())
    if status_filter in {"PENDING", "APPROVED", "REJECTED"}:
        stmt = stmt.where(SchoolRequest.status == status_filter)
    reqs = list(db.scalars(stmt.limit(50)).all())
    students = {
        s.id: s for s in db.scalars(select(StudentProfile)).all()
    }
    return [
        {
            "id": str(r.id),
            "student_id": str(r.student_id),
            "student_name": students[r.student_id].full_name if r.student_id in students else "",
            "name": r.name,
            "city": r.city,
            "status": r.status,
            "school_id": str(r.school_id) if r.school_id else None,
            "review_note": r.review_note,
            "created_at": r.created_at.isoformat(),
            "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
        }
        for r in reqs
    ]


@router.post("/admin/school-requests/{req_id}/review")
def admin_review_school_request(
    req_id: UUID,
    payload: SchoolRequestReviewIn,
    request: Request,
    actor: User = Depends(_require_master_writer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    req_obj = db.get(SchoolRequest, req_id)
    if not req_obj:
        raise HTTPException(status_code=404, detail="Permintaan sekolah tidak ditemukan.")
    if req_obj.status != "PENDING":
        raise HTTPException(status_code=400, detail="Permintaan ini sudah pernah ditinjau.")

    now = _utcnow()
    if payload.decision == "REJECT":
        req_obj.status = "REJECTED"
        req_obj.reviewed_by = actor.id
        req_obj.reviewed_at = now
        req_obj.review_note = payload.review_note or "Ditolak oleh admin."
    else:
        target_school: School | None = None
        if payload.existing_school_id:
            target_school = db.get(School, payload.existing_school_id)
            if not target_school:
                raise HTTPException(status_code=404, detail="Sekolah rujukan tidak ditemukan.")
        elif payload.create_school:
            lv = db.scalar(select(Level).where(Level.code == payload.create_school.level_code))
            if not lv:
                raise HTTPException(status_code=400, detail="Jenjang tidak valid.")
            clean_npsn = payload.create_school.npsn.strip() if payload.create_school.npsn else None
            if clean_npsn:
                target_school = db.scalar(select(School).where(School.npsn == clean_npsn))
            if not target_school:
                target_school = School(
                    npsn=clean_npsn,
                    name=re.sub(r"\s+", " ", payload.create_school.name).strip(),
                    level_id=lv.id,
                    city=payload.create_school.city.strip(),
                    province=payload.create_school.province.strip(),
                    form_code=(payload.create_school.form_code or lv.code).upper(),
                    ownership=payload.create_school.ownership,
                    status="ACTIVE",
                )
                db.add(target_school)
                db.flush()
        else:
            raise HTTPException(
                status_code=400,
                detail="Pilih sekolah yang sudah ada atau buat sekolah kanonik baru saat menyetujui.",
            )

        req_obj.status = "APPROVED"
        req_obj.school_id = target_school.id
        req_obj.reviewed_by = actor.id
        req_obj.reviewed_at = now
        req_obj.review_note = payload.review_note or "Disetujui & ditautkan ke sekolah kanonik."

        student = db.get(StudentProfile, req_obj.student_id)
        if student and student.school_id is None:
            student.school_id = target_school.id

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action=f"SCHOOL_REQUEST_{req_obj.status}",
            object_type="school_request",
            object_id=req_obj.id,
            request_id=_req_id(request),
            event_metadata={
                "school_id": str(req_obj.school_id) if req_obj.school_id else None,
                "review_note": req_obj.review_note,
            },
        )
    )
    db.commit()
    return {
        "id": str(req_obj.id),
        "status": req_obj.status,
        "school_id": str(req_obj.school_id) if req_obj.school_id else None,
    }


# ============================================================================
# 5. Admin Master Data — Levels & Grades, Subjects, Academic Years
# ============================================================================


@router.get("/admin/master/levels")
def admin_list_levels(
    _: User = Depends(_require_master_reader),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    levels = list(db.scalars(select(Level)).all())
    order_rank = {"SD": 1, "SMP": 2, "SMA": 3}
    levels.sort(key=lambda lv: order_rank.get(lv.code.upper(), 99))
    grades = list(db.scalars(select(Grade).order_by(Grade.grade_no.asc())).all())
    school_counts = dict(
        db.execute(select(School.level_id, func.count(School.id)).group_by(School.level_id)).all()
    )
    grades_by_level: dict[UUID, list[dict[str, Any]]] = {}
    for g in grades:
        grades_by_level.setdefault(g.level_id, []).append(
            {"id": str(g.id), "grade_no": g.grade_no, "name": g.name, "is_active": g.is_active}
        )
    return [
        {
            "id": str(lv.id),
            "code": lv.code,
            "name": lv.name,
            "is_active": lv.is_active,
            "school_count": int(school_counts.get(lv.id, 0)),
            "grades": grades_by_level.get(lv.id, []),
        }
        for lv in levels
    ]


@router.patch("/admin/master/grades/{grade_id}")
def admin_toggle_grade(
    grade_id: UUID,
    payload: ActiveToggleIn,
    _: User = Depends(_require_master_writer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    grade = db.get(Grade, grade_id)
    if not grade:
        raise HTTPException(status_code=404, detail="Kelas tidak ditemukan.")
    grade.is_active = payload.is_active
    db.commit()
    return {"id": str(grade.id), "name": grade.name, "is_active": grade.is_active}


@router.get("/admin/master/subjects")
def admin_list_subjects(
    _: User = Depends(_require_master_reader),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    subjects = list(db.scalars(select(Subject).order_by(Subject.code.asc())).all())
    grades = {g.id: g for g in db.scalars(select(Grade)).all()}
    levels = {lv.id: lv.code for lv in db.scalars(select(Level)).all()}
    gs_rows = list(db.scalars(select(GradeSubject).where(GradeSubject.is_active.is_(True))).all())

    mapped_grades: dict[str, list[dict[str, Any]]] = {}
    for gs in gs_rows:
        gr = grades.get(gs.grade_id)
        if gr:
            mapped_grades.setdefault(gs.subject_id, []).append(
                {
                    "grade_id": str(gr.id),
                    "grade_no": gr.grade_no,
                    "grade_name": gr.name,
                    "level_code": levels.get(gr.level_id, ""),
                }
            )
    return [
        {
            "id": s.id,
            "code": s.code,
            "name": s.name,
            "jenjang": s.jenjang,
            "category": s.category,
            "description": s.description,
            "is_active": s.is_active,
            "grades": sorted(mapped_grades.get(s.id, []), key=lambda x: x["grade_no"]),
        }
        for s in subjects
    ]


@router.post("/admin/master/subjects", status_code=status.HTTP_201_CREATED)
def admin_create_subject(
    payload: SubjectCreateIn,
    _: User = Depends(_require_master_writer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    code = payload.code.strip().upper()
    if db.scalar(select(Subject).where(func.upper(Subject.code) == code)):
        raise HTTPException(status_code=409, detail=f"Kode mata pelajaran '{code}' sudah ada.")
    slug_id = re.sub(r"[^a-z0-9]+", "-", payload.name.strip().lower()).strip("-") or code.lower()
    if db.get(Subject, slug_id):
        slug_id = f"{slug_id}-{uuid4().hex[:4]}"

    subj = Subject(
        id=slug_id,
        code=code,
        name=payload.name.strip(),
        jenjang=payload.jenjang,
        category=payload.category,
        description=payload.description.strip(),
        topics=[],
        is_active=True,
    )
    db.add(subj)
    db.flush()
    for gid in payload.grade_ids:
        if db.get(Grade, gid):
            db.add(GradeSubject(grade_id=gid, subject_id=subj.id, is_active=True))
    db.commit()
    return {
        "id": subj.id,
        "code": subj.code,
        "name": subj.name,
        "category": subj.category,
        "is_active": subj.is_active,
    }


@router.patch("/admin/master/subjects/{subject_id}")
def admin_update_subject(
    subject_id: str,
    payload: SubjectPatchIn,
    _: User = Depends(_require_master_writer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    subj = db.get(Subject, subject_id)
    if not subj:
        raise HTTPException(status_code=404, detail="Mata pelajaran tidak ditemukan.")
    if payload.name is not None:
        subj.name = payload.name.strip()
    if payload.category is not None:
        subj.category = payload.category
    if payload.description is not None:
        subj.description = payload.description.strip()
    if payload.is_active is not None:
        subj.is_active = payload.is_active
    if payload.grade_ids is not None:
        existing_links = list(
            db.scalars(select(GradeSubject).where(GradeSubject.subject_id == subj.id)).all()
        )
        wanted = set(payload.grade_ids)
        existing_map = {gs.grade_id: gs for gs in existing_links}
        for gid, gs in existing_map.items():
            gs.is_active = gid in wanted
        for gid in wanted:
            if gid not in existing_map and db.get(Grade, gid):
                db.add(GradeSubject(grade_id=gid, subject_id=subj.id, is_active=True))
    db.commit()
    return {"id": subj.id, "code": subj.code, "name": subj.name, "is_active": subj.is_active}


@router.get("/admin/master/academic-years")
def admin_list_academic_years(
    _: User = Depends(_require_master_reader),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    years = list(
        db.scalars(select(AcademicYear).order_by(AcademicYear.starts_on.desc())).all()
    )
    return [
        {
            "id": str(y.id),
            "label": y.label,
            "starts_on": y.starts_on.isoformat(),
            "ends_on": y.ends_on.isoformat(),
            "is_default": y.is_default,
            "is_active": y.is_active,
        }
        for y in years
    ]


@router.post("/admin/master/academic-years", status_code=status.HTTP_201_CREATED)
def admin_create_academic_year(
    payload: AcademicYearCreateIn,
    _: User = Depends(_require_master_writer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    if payload.starts_on >= payload.ends_on:
        raise HTTPException(
            status_code=400, detail="Tanggal mulai harus lebih awal dari tanggal berakhir."
        )
    label = payload.label.strip()
    if db.scalar(select(AcademicYear).where(AcademicYear.label == label)):
        raise HTTPException(status_code=409, detail=f"Tahun ajaran '{label}' sudah ada.")

    if payload.is_default:
        for cur in db.scalars(select(AcademicYear).where(AcademicYear.is_default.is_(True))).all():
            cur.is_default = False
        db.flush()

    year = AcademicYear(
        label=label,
        starts_on=payload.starts_on,
        ends_on=payload.ends_on,
        is_default=payload.is_default,
        is_active=True,
    )
    db.add(year)
    db.commit()
    db.refresh(year)
    return {
        "id": str(year.id),
        "label": year.label,
        "starts_on": year.starts_on.isoformat(),
        "ends_on": year.ends_on.isoformat(),
        "is_default": year.is_default,
        "is_active": year.is_active,
    }


@router.patch("/admin/master/academic-years/{year_id}")
def admin_update_academic_year(
    year_id: UUID,
    payload: AcademicYearPatchIn,
    _: User = Depends(_require_master_writer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    year = db.get(AcademicYear, year_id)
    if not year:
        raise HTTPException(status_code=404, detail="Tahun ajaran tidak ditemukan.")
    next_start = payload.starts_on or year.starts_on
    next_end = payload.ends_on or year.ends_on
    if next_start >= next_end:
        raise HTTPException(
            status_code=400, detail="Tanggal mulai harus lebih awal dari tanggal berakhir."
        )
    year.starts_on = next_start
    year.ends_on = next_end
    if payload.is_active is not None:
        year.is_active = payload.is_active
    if payload.is_default is True:
        for cur in db.scalars(select(AcademicYear).where(AcademicYear.is_default.is_(True))).all():
            if cur.id != year.id:
                cur.is_default = False
        db.flush()
        year.is_default = True
        year.is_active = True
    elif payload.is_default is False:
        year.is_default = False
    db.commit()
    db.refresh(year)
    return {
        "id": str(year.id),
        "label": year.label,
        "starts_on": year.starts_on.isoformat(),
        "ends_on": year.ends_on.isoformat(),
        "is_default": year.is_default,
        "is_active": year.is_active,
    }
