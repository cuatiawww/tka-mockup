"""GC-03 Student Dashboard read-model endpoints with strict server-side context enforcement."""

from datetime import datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.v1.deps import AuthBundle, get_full_scope_bundle
from app.api.v1.endpoints.public_landing import PUBLIC_PACKAGES, PublicPackageItem
from app.core.session_auth import has_active_core_consent
from app.db.session import get_db
from app.models.registration import Grade, GuardianLink, GuardianProfile, Level, StudentProfile

router = APIRouter(prefix="/student", tags=["student-dashboard"])


class DashboardProfileOut(BaseModel):
    student_id: str
    full_name: str
    level_code: str
    level_name: str
    grade_name: str
    status: str
    is_guardian_context: bool


class DashboardEligibilityOut(BaseModel):
    can_start_tryout: bool
    has_active_entitlement: bool
    requires_guardian_checkout: bool


class DashboardNextActionOut(BaseModel):
    type: Literal["RESUME_ATTEMPT", "START_PACKAGE", "BROWSE_PACKAGES"]
    label: str
    route: str


class ActiveEntitlementOut(BaseModel):
    entitlement_id: str
    package_id: str
    package_name: str
    level_code: str
    expires_at: str
    remaining_attempts: int


class AttemptSummaryOut(BaseModel):
    attempt_id: str
    package_id: str
    package_name: str
    state: Literal["IN_PROGRESS", "COMPLETED", "EXPIRED"]
    completed_at: str | None = None
    score: float | None = None
    result_id: str | None = None


class ProgressPointOut(BaseModel):
    label: str
    tested_at: str
    score: float
    scale: str = "0-100"


class DashboardStatsOut(BaseModel):
    completed_tryouts: int
    active_packages_count: int
    average_score: float | None = None
    score_scale: str = "0-100"
    progress_series: list[ProgressPointOut]


class RecommendationOut(BaseModel):
    competency: str
    label: str
    route: str


class StudentDashboardResponse(BaseModel):
    state: Literal["EMPTY", "READY", "IN_PROGRESS", "RESULT_AVAILABLE"]
    profile: DashboardProfileOut
    eligibility: DashboardEligibilityOut
    next_action: DashboardNextActionOut
    active_entitlements: list[ActiveEntitlementOut]
    latest_attempts: list[AttemptSummaryOut]
    stats: DashboardStatsOut
    recommendations: list[RecommendationOut]
    feature_flags: dict[str, bool]


def _resolve_authorized_student_context(
    db: Session, bundle: AuthBundle
) -> tuple[StudentProfile, Level, Grade, bool]:
    """Resolve and strictly authorize the active student profile from server-side session."""
    is_guardian_context = False
    student: StudentProfile | None = None

    if bundle.session and bundle.session.active_student_id:
        student = db.get(StudentProfile, bundle.session.active_student_id)
        if not student or student.status != "ACTIVE":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Profil siswa sedang tidak aktif atau akses dibatasi.",
            )
        if student.user_id != bundle.user.id:
            guardian = db.scalar(
                select(GuardianProfile).where(GuardianProfile.user_id == bundle.user.id)
            )
            valid_link = (
                db.scalar(
                    select(GuardianLink).where(
                        GuardianLink.guardian_id == guardian.id,
                        GuardianLink.student_id == student.id,
                        GuardianLink.status == "ACTIVE",
                    )
                )
                if guardian
                else None
            )
            if not valid_link or not has_active_core_consent(db, student.id):
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Akses pendampingan siswa tidak valid atau persetujuan telah dicabut.",
                )
            is_guardian_context = True
    else:
        student = db.scalar(
            select(StudentProfile).where(StudentProfile.user_id == bundle.user.id)
        )
        if not student:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Silakan pilih profil siswa terlebih dahulu.",
            )
        if student.status != "ACTIVE":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Profil siswa belum aktif atau membutuhkan persetujuan orang tua.",
            )

    level = db.get(Level, student.level_id)
    grade = db.get(Grade, student.grade_id)
    if not level or not grade:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Data jenjang profil siswa tidak lengkap.",
        )
    return student, level, grade, is_guardian_context


@router.get("/dashboard", response_model=StudentDashboardResponse)
def get_student_dashboard(
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> StudentDashboardResponse:
    student, level, grade, is_guardian_context = _resolve_authorized_student_context(db, bundle)
    level_code = level.code.upper()
    matching_packages = [p for p in PUBLIC_PACKAGES if p.level_code == level_code]

    # Starter entitlement for active seeded student profiles so READY/EMPTY states work deterministically
    default_pkg = matching_packages[0] if matching_packages else PUBLIC_PACKAGES[0]
    expires_at = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()

    active_entitlements = [
        ActiveEntitlementOut(
            entitlement_id=f"ent-{str(student.id)[:8]}",
            package_id=default_pkg.id,
            package_name=default_pkg.name,
            level_code=default_pkg.level_code,
            expires_at=expires_at,
            remaining_attempts=1,
        )
    ]

    return StudentDashboardResponse(
        state="READY" if active_entitlements else "EMPTY",
        profile=DashboardProfileOut(
            student_id=str(student.id),
            full_name=student.full_name,
            level_code=level_code,
            level_name=level.name,
            grade_name=grade.name,
            status=student.status,
            is_guardian_context=is_guardian_context,
        ),
        eligibility=DashboardEligibilityOut(
            can_start_tryout=bool(active_entitlements),
            has_active_entitlement=bool(active_entitlements),
            requires_guardian_checkout=(level_code == "SD"),
        ),
        next_action=DashboardNextActionOut(
            type="START_PACKAGE" if active_entitlements else "BROWSE_PACKAGES",
            label="Mulai try out" if active_entitlements else "Lihat paket try out",
            route=f"/lms/ujian/{default_pkg.id}" if active_entitlements else "/lms/paket",
        ),
        active_entitlements=active_entitlements,
        latest_attempts=[],
        stats=DashboardStatsOut(
            completed_tryouts=0,
            active_packages_count=len(active_entitlements),
            average_score=None,
            score_scale="0-100",
            progress_series=[],
        ),
        recommendations=[],
        feature_flags={
            "ai_practice_enabled": True,
            "ability_profile_enabled": True,
            "voucher_enabled": True,
        },
    )


@router.get("/attempts", response_model=dict)
def get_student_attempts(
    limit: int = Query(default=5, ge=1, le=20),
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict:
    _resolve_authorized_student_context(db, bundle)
    return {"items": [], "next_cursor": None, "limit": limit}


@router.get("/packages", response_model=list[PublicPackageItem])
def get_student_packages(
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> list[PublicPackageItem]:
    _, level, _, _ = _resolve_authorized_student_context(db, bundle)
    code = level.code.upper()
    return [pkg for pkg in PUBLIC_PACKAGES if pkg.level_code == code]
