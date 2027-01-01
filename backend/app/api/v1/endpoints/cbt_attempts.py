"""GC-08 Computer Based Test & Activity Log FastAPI endpoints.

STRICT SECURITY INVARIANT (CBT-010):
This module NEVER imports QuestionKey and NEVER returns answer keys or explanations
to student CBT endpoints.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timedelta, timezone
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.deps import AuthBundle, get_full_scope_bundle
from app.db.session import get_db
from app.models.academic import Subject
from app.models.cbt_attempts import (
    CbtAttempt,
    CbtAttemptAnswer,
    CbtAttemptAnswerRevision,
    CbtAttemptEvent,
    CbtAttemptQuestion,
    CbtAttemptSession,
    CbtAttemptSubmission,
)
from app.models.question_bank import QuestionBankItem, QuestionOption, QuestionVersion
from app.models.registration import AuditLog, Grade, Level, StudentProfile
from app.models.tryout_packages import (
    PackageQuestionItem,
    PackageSection,
    StudentPackageGrant,
    TryoutPackage,
    TryoutPackageVersion,
)
from app.models.user import User

router = APIRouter(tags=["cbt-attempts"])

LEASE_TTL_SECONDS = 120
SERVER_ONLY_EVENTS = {
    "ATTEMPT_STARTED",
    "ATTEMPT_SUBMITTED",
    "ATTEMPT_AUTO_SUBMITTED",
    "ATTEMPT_INVALIDATED",
}
ALLOWED_CLIENT_EVENTS = {
    "QUESTION_VIEWED",
    "QUESTION_LEFT",
    "ANSWER_SAVED",
    "FLAG_CHANGED",
    "CONNECTION_LOST",
    "CONNECTION_RESTORED",
    "VISIBILITY_CHANGED",
    "ATTEMPT_RESUMED",
}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _req_id(request: Request) -> str:
    return request.headers.get("X-Request-Id") or str(uuid4())


def _resolve_active_student(bundle: AuthBundle, db: Session) -> StudentProfile:
    student_id = bundle.session.active_student_id if bundle.session else None
    stu: StudentProfile | None = None
    if student_id:
        stu = db.get(StudentProfile, student_id)
    if not stu:
        stu = db.scalar(select(StudentProfile).where(StudentProfile.user_id == bundle.user.id))
    if not stu:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Profil siswa aktif tidak ditemukan untuk akun ini.",
        )
    return stu


def _require_cbt_inspector(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN", "GURU", "TEACHER"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Anda tidak memiliki akses ke log aktivitas CBT.",
    )


def _require_cbt_admin(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Hanya Admin berizin yang dapat membatalkan sesi ujian.",
    )


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------


class StartAttemptIn(BaseModel):
    grant_id: UUID
    idempotency_key: str = Field(min_length=4, max_length=120)
    client_session_id: UUID | None = None


class SaveAnswerIn(BaseModel):
    event_id: UUID
    revision_no: int = Field(ge=0)
    answer_spec: dict[str, Any] | None = None
    flagged: bool = False
    client_session_id: UUID | None = None
    client_at: datetime | None = None


class ClientEventIn(BaseModel):
    event_id: UUID
    event_type: str = Field(min_length=3, max_length=40)
    attempt_question_id: UUID | None = None
    client_session_id: UUID | None = None
    seq: int = Field(default=0, ge=0)
    client_at: datetime | None = None
    payload: dict[str, Any] = Field(default_factory=dict)


class BatchEventsIn(BaseModel):
    events: list[ClientEventIn] = Field(min_length=1, max_length=50)


class ResumeAttemptIn(BaseModel):
    client_session_id: UUID
    force_takeover: bool = False


class SubmitAttemptIn(BaseModel):
    idempotency_key: str = Field(min_length=4, max_length=120)


class InvalidateAttemptIn(BaseModel):
    reason: str = Field(min_length=5, max_length=500)


# ---------------------------------------------------------------------------
# Core Domain Helpers
# ---------------------------------------------------------------------------


def _is_answer_filled(answer_spec: dict[str, Any] | None) -> bool:
    if not answer_spec:
        return False
    sel = answer_spec.get("selected_option_ids")
    if isinstance(sel, list) and len(sel) > 0:
        return True
    tf = answer_spec.get("statement_truth")
    if isinstance(tf, dict) and len(tf) > 0:
        return True
    return False


def _compute_answers_digest(
    aqs: list[CbtAttemptQuestion],
    ans_map: dict[UUID, CbtAttemptAnswer],
) -> tuple[str, int]:
    canonical_rows: list[dict[str, Any]] = []
    answered_count = 0
    for aq in sorted(aqs, key=lambda x: x.position):
        ans = ans_map.get(aq.id)
        spec = ans.answer_spec if ans else None
        if _is_answer_filled(spec):
            answered_count += 1
        canonical_rows.append(
            {
                "pos": aq.position,
                "aq_id": str(aq.id),
                "qv_id": str(aq.question_version_id),
                "rev": ans.revision_no if ans else 0,
                "answer_spec": spec,
            }
        )
    raw = json.dumps(canonical_rows, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest(), answered_count


def _finalize_attempt_locked(
    db: Session,
    attempt: CbtAttempt,
    *,
    reason: str,
    now: datetime,
) -> CbtAttemptSubmission:
    """Atomically freeze an attempt into SUBMITTED or AUTO_SUBMITTED (idempotent — CBT-007)."""
    existing_sub = db.scalar(
        select(CbtAttemptSubmission).where(CbtAttemptSubmission.attempt_id == attempt.id)
    )
    if existing_sub:
        return existing_sub

    aqs = list(
        db.scalars(
            select(CbtAttemptQuestion)
            .where(CbtAttemptQuestion.attempt_id == attempt.id)
            .order_by(CbtAttemptQuestion.position.asc())
        ).all()
    )
    aq_ids = [aq.id for aq in aqs]
    ans_list = (
        list(
            db.scalars(
                select(CbtAttemptAnswer).where(CbtAttemptAnswer.attempt_question_id.in_(aq_ids))
            ).all()
        )
        if aq_ids
        else []
    )
    ans_map = {a.attempt_question_id: a for a in ans_list}
    digest, answered_count = _compute_answers_digest(aqs, ans_map)

    attempt.state = "AUTO_SUBMITTED" if reason == "AUTO_DEADLINE" else "SUBMITTED"
    attempt.submitted_at = now
    attempt.scoring_status = "PENDING"

    # Revoke active writer leases
    active_sessions = list(
        db.scalars(
            select(CbtAttemptSession).where(
                CbtAttemptSession.attempt_id == attempt.id,
                CbtAttemptSession.revoked_at.is_(None),
            )
        ).all()
    )
    for sess in active_sessions:
        sess.revoked_at = now

    sub = CbtAttemptSubmission(
        attempt_id=attempt.id,
        final_answers_digest=digest,
        answered_count=answered_count,
        total_questions=len(aqs),
        submitted_at=now,
        reason=reason,
    )
    db.add(sub)
    db.flush()

    db.add(
        CbtAttemptEvent(
            attempt_id=attempt.id,
            event_id=uuid4(),
            event_type="ATTEMPT_AUTO_SUBMITTED" if reason == "AUTO_DEADLINE" else "ATTEMPT_SUBMITTED",
            server_received_at=now,
            payload={
                "answered_count": answered_count,
                "total_questions": len(aqs),
                "final_revision_digest": digest,
                "reason": reason,
            },
            late=False,
        )
    )
    db.flush()
    # GC-09: Trigger deterministic server scoring right after submission freeze (lazy import keeps QuestionKey isolated from active CBT).
    try:
        from app.services.scoring_engine import score_cbt_attempt

        score_cbt_attempt(db, attempt.id)
    except Exception:
        attempt.scoring_status = "FAILED"
        db.flush()
    return sub


def _ensure_not_expired_or_auto_submit(db: Session, attempt: CbtAttempt, now: datetime) -> bool:
    """Returns True if attempt was auto-submitted due to server deadline."""
    if attempt.state == "IN_PROGRESS" and now >= attempt.deadline_at:
        _finalize_attempt_locked(db, attempt, reason="AUTO_DEADLINE", now=now)
        db.commit()
        return True
    return False


def _issue_or_refresh_lease(
    db: Session,
    attempt: CbtAttempt,
    client_session_id: UUID,
    now: datetime,
    force_takeover: bool = False,
) -> tuple[CbtAttemptSession | None, bool]:
    """Returns (active_session, has_conflict)."""
    active_sessions = list(
        db.scalars(
            select(CbtAttemptSession)
            .where(
                CbtAttemptSession.attempt_id == attempt.id,
                CbtAttemptSession.revoked_at.is_(None),
            )
            .order_by(CbtAttemptSession.last_seen_at.desc())
        ).all()
    )

    # Check if this exact session already holds lease
    for s in active_sessions:
        if s.client_session_id == client_session_id:
            s.last_seen_at = now
            s.lease_expires_at = now + timedelta(seconds=LEASE_TTL_SECONDS)
            db.flush()
            return s, False

    # Check if another unexpired session holds lease
    other_active = [s for s in active_sessions if s.lease_expires_at > now]
    if other_active and not force_takeover:
        return other_active[0], True

    # Revoke old leases and issue new lease
    for s in active_sessions:
        s.revoked_at = now

    new_sess = CbtAttemptSession(
        attempt_id=attempt.id,
        client_session_id=client_session_id,
        lease_expires_at=now + timedelta(seconds=LEASE_TTL_SECONDS),
        last_seen_at=now,
    )
    db.add(new_sess)
    db.flush()
    return new_sess, False


def _serialize_student_attempt(
    db: Session,
    attempt: CbtAttempt,
    *,
    client_session_id: UUID | None = None,
    session_conflict: bool = False,
) -> dict[str, Any]:
    """Serialize CBT attempt for student UI — STRICTLY ZERO answer keys or explanations (CBT-010)."""
    now = _utcnow()
    pv = db.get(TryoutPackageVersion, attempt.package_version_id)
    pkg = db.get(TryoutPackage, pv.package_id) if pv else None
    lv = db.get(Level, pv.level_id) if pv else None
    gr = db.get(Grade, pv.grade_id) if pv else None

    aqs = list(
        db.scalars(
            select(CbtAttemptQuestion)
            .where(CbtAttemptQuestion.attempt_id == attempt.id)
            .order_by(CbtAttemptQuestion.position.asc())
        ).all()
    )
    aq_ids = [aq.id for aq in aqs]
    qv_ids = [aq.question_version_id for aq in aqs]

    qv_map = (
        {q.id: q for q in db.scalars(select(QuestionVersion).where(QuestionVersion.id.in_(qv_ids))).all()}
        if qv_ids
        else {}
    )
    opt_rows = (
        list(
            db.scalars(
                select(QuestionOption)
                .where(QuestionOption.question_version_id.in_(qv_ids))
                .order_by(QuestionOption.position.asc())
            ).all()
        )
        if qv_ids
        else []
    )
    opts_by_qv: dict[UUID, list[QuestionOption]] = {}
    for o in opt_rows:
        opts_by_qv.setdefault(o.question_version_id, []).append(o)

    ans_map = (
        {
            a.attempt_question_id: a
            for a in db.scalars(
                select(CbtAttemptAnswer).where(CbtAttemptAnswer.attempt_question_id.in_(aq_ids))
            ).all()
        }
        if aq_ids
        else {}
    )

    sub = db.scalar(
        select(CbtAttemptSubmission).where(CbtAttemptSubmission.attempt_id == attempt.id)
    )

    questions_payload: list[dict[str, Any]] = []
    answered_count = 0
    for aq in aqs:
        qv = qv_map.get(aq.question_version_id)
        ans = ans_map.get(aq.id)
        if ans and _is_answer_filled(ans.answer_spec):
            answered_count += 1

        raw_opts = opts_by_qv.get(aq.question_version_id, [])
        opt_by_id = {str(o.id): o for o in raw_opts}
        ordered_opts: list[QuestionOption] = []
        if aq.option_order:
            for oid in aq.option_order:
                if oid in opt_by_id:
                    ordered_opts.append(opt_by_id[oid])
        if not ordered_opts:
            ordered_opts = raw_opts

        # STRICT CBT-010: NO is_correct, NO explanation_html, NO question_keys!
        questions_payload.append(
            {
                "attempt_question_id": str(aq.id),
                "position": aq.position,
                "subject_id": aq.subject_id,
                "subject_name": aq.subject_name,
                "question_type": qv.question_type if qv else "SINGLE_CHOICE",
                "points": float(aq.points),
                "stimulus_html": qv.stimulus_html if qv else None,
                "stem_html": qv.stem_html if qv else "",
                "image_url": qv.image_url if qv else None,
                "image_alt": qv.image_alt if qv else None,
                "options": [
                    {
                        "id": str(o.id),
                        "label": o.label,
                        "content_html": o.content_html,
                        "image_url": o.image_url,
                    }
                    for o in ordered_opts
                ],
                "saved_answer": {
                    "answer_spec": ans.answer_spec if ans else None,
                    "revision_no": ans.revision_no if ans else 0,
                    "flagged": ans.flagged if ans else False,
                    "saved_at": ans.saved_at.isoformat() if ans and ans.saved_at else None,
                },
            }
        )

    remaining_seconds = max(0, int((attempt.deadline_at - now).total_seconds()))
    return {
        "attempt_id": str(attempt.id),
        "grant_id": str(attempt.grant_id),
        "package_version_id": str(attempt.package_version_id),
        "package_code": pkg.code if pkg else "",
        "package_title": pv.title if pv else "Try Out TKA",
        "level_code": lv.code if lv else "",
        "grade_name": gr.name if gr else "",
        "attempt_no": attempt.attempt_no,
        "state": attempt.state,
        "scoring_status": attempt.scoring_status,
        "started_at": attempt.started_at.isoformat(),
        "deadline_at": attempt.deadline_at.isoformat(),
        "submitted_at": attempt.submitted_at.isoformat() if attempt.submitted_at else None,
        "server_now": now.isoformat(),
        "remaining_seconds": remaining_seconds if attempt.state == "IN_PROGRESS" else 0,
        "client_session_id": str(client_session_id) if client_session_id else None,
        "session_conflict": session_conflict,
        "answered_count": answered_count,
        "total_questions": len(questions_payload),
        "submission": (
            {
                "submission_id": str(sub.id),
                "final_answers_digest": sub.final_answers_digest,
                "answered_count": sub.answered_count,
                "total_questions": sub.total_questions,
                "submitted_at": sub.submitted_at.isoformat(),
                "reason": sub.reason,
            }
            if sub
            else None
        ),
        "questions": questions_payload,
    }


def _load_owned_attempt(
    db: Session,
    attempt_id: UUID,
    student: StudentProfile,
    *,
    for_update: bool = False,
) -> CbtAttempt:
    stmt = select(CbtAttempt).where(CbtAttempt.id == attempt_id)
    if for_update:
        stmt = stmt.with_for_update()
    attempt = db.scalar(stmt)
    # CBT-009: Reject unauthorized access to another student's attempt
    if not attempt or attempt.student_id != student.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Sesi try out tidak ditemukan.",
        )
    return attempt


# ---------------------------------------------------------------------------
# 1. Student CBT Endpoints (GC-08 Section 6)
# ---------------------------------------------------------------------------


@router.post("/attempts", status_code=status.HTTP_201_CREATED)
def start_cbt_attempt(
    payload: StartAttemptIn,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    now = _utcnow()
    client_sess_id = payload.client_session_id or uuid4()

    # CBT-002: Idempotency check by (student_id, idempotency_key)
    existing_by_key = db.scalar(
        select(CbtAttempt).where(
            CbtAttempt.student_id == student.id,
            CbtAttempt.idempotency_key == payload.idempotency_key,
        )
    )
    if existing_by_key:
        _ensure_not_expired_or_auto_submit(db, existing_by_key, now)
        if existing_by_key.state == "IN_PROGRESS":
            _, conflict = _issue_or_refresh_lease(db, existing_by_key, client_sess_id, now)
            db.commit()
            return _serialize_student_attempt(
                db, existing_by_key, client_session_id=client_sess_id, session_conflict=conflict
            )
        return _serialize_student_attempt(db, existing_by_key, client_session_id=client_sess_id)

    # Lock StudentPackageGrant transactionally to prevent concurrent double-start
    grant = db.scalar(
        select(StudentPackageGrant)
        .where(StudentPackageGrant.id == payload.grant_id)
        .with_for_update()
    )
    if not grant or grant.student_id != student.id:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Hak akses paket try out tidak ditemukan untuk akun siswa ini.",
        )

    # Check if there is already an IN_PROGRESS attempt for this grant
    active_attempt = db.scalar(
        select(CbtAttempt).where(
            CbtAttempt.grant_id == grant.id,
            CbtAttempt.state == "IN_PROGRESS",
        )
    )
    if active_attempt:
        if not _ensure_not_expired_or_auto_submit(db, active_attempt, now):
            _, conflict = _issue_or_refresh_lease(db, active_attempt, client_sess_id, now)
            db.commit()
            return _serialize_student_attempt(
                db, active_attempt, client_session_id=client_sess_id, session_conflict=conflict
            )

    # Eligibility guards (PK-006 / CBT-001)
    if grant.status != "ACTIVE":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hak akses paket ini sudah tidak aktif atau telah dicabut.",
        )
    if grant.expires_at <= now:
        grant.status = "EXPIRED"
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Masa berlaku hak akses paket sudah berakhir.",
        )
    if grant.used_attempts >= grant.max_attempts:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Kuota percobaan untuk paket ini sudah habis.",
        )

    pv = db.get(TryoutPackageVersion, grant.package_version_id)
    if not pv:
        raise HTTPException(status_code=404, detail="Versi paket try out tidak ditemukan.")
    if student.level_id != pv.level_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Jenjang siswa tidak sesuai dengan paket try out ini.",
        )
    if pv.opens_at and now < pv.opens_at:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Jadwal pengerjaan paket try out ini belum dibuka.",
        )
    if pv.closes_at and now > pv.closes_at:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Jadwal pengerjaan paket try out ini sudah ditutup.",
        )

    # Load immutable package sections & pinned question items
    sections = list(
        db.scalars(
            select(PackageSection)
            .where(PackageSection.package_version_id == pv.id)
            .order_by(PackageSection.position.asc())
        ).all()
    )
    snapshot_specs: list[tuple[PackageSection, str, PackageQuestionItem]] = []
    for sec in sections:
        subj = db.get(Subject, sec.subject_id)
        subj_name = subj.name if subj else sec.subject_id
        items = list(
            db.scalars(
                select(PackageQuestionItem)
                .where(PackageQuestionItem.section_id == sec.id)
                .order_by(PackageQuestionItem.position.asc())
            ).all()
        )
        for it in items:
            snapshot_specs.append((sec, subj_name, it))

    if not snapshot_specs:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Paket try out belum memiliki butir soal yang siap dikerjakan.",
        )

    next_attempt_no = int(
        db.scalar(
            select(func.coalesce(func.max(CbtAttempt.attempt_no), 0)).where(
                CbtAttempt.grant_id == grant.id
            )
        )
        or 0
    ) + 1

    attempt = CbtAttempt(
        student_id=student.id,
        grant_id=grant.id,
        package_version_id=pv.id,
        state="IN_PROGRESS",
        attempt_no=next_attempt_no,
        started_at=now,
        deadline_at=now + timedelta(seconds=pv.duration_seconds),
        scoring_status="PENDING",
        idempotency_key=payload.idempotency_key,
    )
    db.add(attempt)
    db.flush()

    grant.used_attempts += 1

    for global_pos, (sec, subj_name, item) in enumerate(snapshot_specs, start=1):
        opts = list(
            db.scalars(
                select(QuestionOption)
                .where(QuestionOption.question_version_id == item.question_version_id)
                .order_by(QuestionOption.position.asc())
            ).all()
        )
        aq = CbtAttemptQuestion(
            attempt_id=attempt.id,
            question_version_id=item.question_version_id,
            package_item_id=item.id,
            subject_id=sec.subject_id,
            subject_name=subj_name,
            position=global_pos,
            points=item.points,
            option_order=[str(o.id) for o in opts],
        )
        db.add(aq)
        db.flush()

        db.add(
            CbtAttemptAnswer(
                attempt_question_id=aq.id,
                answer_spec=None,
                revision_no=0,
                flagged=False,
                saved_at=None,
            )
        )

    _issue_or_refresh_lease(db, attempt, client_sess_id, now, force_takeover=True)

    # Server-authoritative ATTEMPT_STARTED event
    db.add(
        CbtAttemptEvent(
            attempt_id=attempt.id,
            event_id=uuid4(),
            event_type="ATTEMPT_STARTED",
            client_session_id=client_sess_id,
            seq=0,
            server_received_at=now,
            payload={
                "package_version_id": str(pv.id),
                "total_questions": len(snapshot_specs),
                "duration_seconds": pv.duration_seconds,
                "snapshot_version": pv.version_no,
            },
            late=False,
        )
    )
    db.commit()
    return _serialize_student_attempt(db, attempt, client_session_id=client_sess_id)


@router.get("/attempts/{attempt_id}")
def get_cbt_attempt(
    attempt_id: UUID,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    attempt = _load_owned_attempt(db, attempt_id, student)
    _ensure_not_expired_or_auto_submit(db, attempt, _utcnow())
    return _serialize_student_attempt(db, attempt)


@router.put("/attempts/{attempt_id}/answers/{attempt_question_id}")
def save_cbt_answer(
    attempt_id: UUID,
    attempt_question_id: UUID,
    payload: SaveAnswerIn,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    now = _utcnow()
    attempt = _load_owned_attempt(db, attempt_id, student, for_update=True)

    # CBT-006: Deadline authoritative check -> 410 Gone
    if attempt.state != "IN_PROGRESS" or now > attempt.deadline_at:
        if attempt.state == "IN_PROGRESS":
            _finalize_attempt_locked(db, attempt, reason="AUTO_DEADLINE", now=now)
            db.commit()
        raise HTTPException(
            status_code=status.HTTP_410_GONE,
            detail="Waktu pengerjaan telah berakhir atau ujian sudah dikirim. Jawaban baru tidak dapat disimpan.",
        )

    # CBT-012: Single active writer session lease check
    active_sess: CbtAttemptSession | None = None
    if payload.client_session_id:
        active_sess = db.scalar(
            select(CbtAttemptSession)
            .where(
                CbtAttemptSession.attempt_id == attempt.id,
                CbtAttemptSession.revoked_at.is_(None),
            )
            .order_by(CbtAttemptSession.last_seen_at.desc())
            .limit(1)
        )
        if active_sess and active_sess.client_session_id != payload.client_session_id and active_sess.lease_expires_at > now:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Sesi ujian sedang aktif di tab atau perangkat lain. Ambil alih sesi untuk melanjutkan.",
            )
        if active_sess and active_sess.client_session_id == payload.client_session_id:
            active_sess.last_seen_at = now
            active_sess.lease_expires_at = now + timedelta(seconds=LEASE_TTL_SECONDS)

    aq = db.get(CbtAttemptQuestion, attempt_question_id)
    if not aq or aq.attempt_id != attempt.id:
        raise HTTPException(status_code=404, detail="Butir soal tidak ditemukan dalam sesi ini.")

    # Validate option IDs against snapshot option_order (422 if invalid)
    valid_option_ids = set(aq.option_order or [])
    if payload.answer_spec:
        sel = payload.answer_spec.get("selected_option_ids")
        if sel is not None:
            if not isinstance(sel, list) or not set(str(x) for x in sel).issubset(valid_option_ids):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Pilihan jawaban tidak valid untuk butir soal ini.",
                )
        tf = payload.answer_spec.get("statement_truth")
        if tf is not None:
            if not isinstance(tf, dict) or not set(str(k) for k in tf.keys()).issubset(valid_option_ids):
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail="Kunci pernyataan Benar/Salah tidak valid untuk butir soal ini.",
                )

    # Idempotent retry check by event_id
    dup_rev = db.scalar(
        select(CbtAttemptAnswerRevision).where(
            CbtAttemptAnswerRevision.attempt_question_id == aq.id,
            CbtAttemptAnswerRevision.event_id == payload.event_id,
        )
    )
    ans = db.scalar(
        select(CbtAttemptAnswer)
        .where(CbtAttemptAnswer.attempt_question_id == aq.id)
        .with_for_update()
    )
    if not ans:
        ans = CbtAttemptAnswer(
            attempt_question_id=aq.id,
            answer_spec=None,
            revision_no=0,
            flagged=False,
        )
        db.add(ans)
        db.flush()

    if dup_rev:
        return {
            "ack": True,
            "duplicate": True,
            "attempt_question_id": str(aq.id),
            "revision_no": ans.revision_no,
            "flagged": ans.flagged,
            "saved_at": (ans.saved_at or now).isoformat(),
            "server_now": now.isoformat(),
        }

    # Optimistic concurrency guard: reject stale cross-session overwrites, while allowing rapid sequential clicks within the same active tab session
    is_same_active_session = bool(
        active_sess
        and payload.client_session_id
        and active_sess.client_session_id == payload.client_session_id
    )
    if payload.revision_no < ans.revision_no and not is_same_active_session:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Terdapat versi jawaban yang lebih baru di server. Sinkronkan ulang halaman.",
        )

    prev_flagged = ans.flagged
    next_rev = ans.revision_no + 1
    ans.answer_spec = payload.answer_spec
    ans.flagged = payload.flagged
    ans.revision_no = next_rev
    ans.saved_at = now

    db.add(
        CbtAttemptAnswerRevision(
            attempt_question_id=aq.id,
            revision_no=next_rev,
            answer_spec=payload.answer_spec,
            flagged=payload.flagged,
            event_id=payload.event_id,
            server_saved_at=now,
        )
    )

    # Record activity event idempotently
    if not db.scalar(
        select(CbtAttemptEvent.id).where(
            CbtAttemptEvent.attempt_id == attempt.id,
            CbtAttemptEvent.event_id == payload.event_id,
        )
    ):
        ev_type = (
            "FLAG_CHANGED"
            if prev_flagged != payload.flagged and payload.answer_spec == ans.answer_spec
            else "ANSWER_SAVED"
        )
        db.add(
            CbtAttemptEvent(
                attempt_id=attempt.id,
                event_id=payload.event_id,
                attempt_question_id=aq.id,
                event_type=ev_type,
                client_session_id=payload.client_session_id,
                client_at=payload.client_at,
                server_received_at=now,
                payload={
                    "revision_no": next_rev,
                    "flagged": payload.flagged,
                    "has_answer": _is_answer_filled(payload.answer_spec),
                },
                late=False,
            )
        )

    db.commit()
    return {
        "ack": True,
        "duplicate": False,
        "attempt_question_id": str(aq.id),
        "revision_no": next_rev,
        "flagged": ans.flagged,
        "saved_at": now.isoformat(),
        "server_now": now.isoformat(),
    }


@router.post("/attempts/{attempt_id}/events/batch")
def batch_cbt_events(
    attempt_id: UUID,
    payload: BatchEventsIn,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    now = _utcnow()
    attempt = _load_owned_attempt(db, attempt_id, student)

    valid_aq_ids = set(
        db.scalars(
            select(CbtAttemptQuestion.id).where(CbtAttemptQuestion.attempt_id == attempt.id)
        ).all()
    )
    existing_event_ids = set(
        db.scalars(
            select(CbtAttemptEvent.event_id).where(
                CbtAttemptEvent.attempt_id == attempt.id,
                CbtAttemptEvent.event_id.in_([e.event_id for e in payload.events]),
            )
        ).all()
    )

    is_late = attempt.state != "IN_PROGRESS" or now > attempt.deadline_at
    accepted = 0
    duplicates = 0
    rejected = 0
    seen_in_batch: set[UUID] = set()

    for ev in payload.events:
        if ev.event_id in existing_event_ids or ev.event_id in seen_in_batch:
            duplicates += 1
            continue
        seen_in_batch.add(ev.event_id)

        ev_type = ev.event_type.strip().upper()
        # CBT-011: Reject server-only lifecycle spoofing or unknown events
        if ev_type in SERVER_ONLY_EVENTS or ev_type not in ALLOWED_CLIENT_EVENTS:
            rejected += 1
            continue
        if ev.attempt_question_id and ev.attempt_question_id not in valid_aq_ids:
            rejected += 1
            continue
        # Payload size guard (4KB max per event)
        if len(json.dumps(ev.payload, ensure_ascii=False)) > 4096:
            rejected += 1
            continue

        db.add(
            CbtAttemptEvent(
                attempt_id=attempt.id,
                event_id=ev.event_id,
                attempt_question_id=ev.attempt_question_id,
                event_type=ev_type,
                client_session_id=ev.client_session_id,
                seq=ev.seq,
                client_at=ev.client_at,
                server_received_at=now,
                payload=ev.payload,
                late=is_late,
            )
        )
        accepted += 1

    db.commit()
    return {
        "accepted": accepted,
        "duplicates": duplicates,
        "rejected": rejected,
        "late": is_late,
        "server_now": now.isoformat(),
    }


@router.post("/attempts/{attempt_id}/resume")
def resume_cbt_attempt(
    attempt_id: UUID,
    payload: ResumeAttemptIn,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    now = _utcnow()
    attempt = _load_owned_attempt(db, attempt_id, student, for_update=True)
    _ensure_not_expired_or_auto_submit(db, attempt, now)

    conflict = False
    if attempt.state == "IN_PROGRESS":
        _, conflict = _issue_or_refresh_lease(
            db,
            attempt,
            payload.client_session_id,
            now,
            force_takeover=payload.force_takeover,
        )
        if not conflict:
            db.add(
                CbtAttemptEvent(
                    attempt_id=attempt.id,
                    event_id=uuid4(),
                    event_type="ATTEMPT_RESUMED",
                    client_session_id=payload.client_session_id,
                    server_received_at=now,
                    payload={"force_takeover": payload.force_takeover},
                    late=False,
                )
            )
        db.commit()

    return _serialize_student_attempt(
        db,
        attempt,
        client_session_id=payload.client_session_id,
        session_conflict=conflict,
    )


@router.post("/attempts/{attempt_id}/submit")
def submit_cbt_attempt(
    attempt_id: UUID,
    payload: SubmitAttemptIn,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    now = _utcnow()
    attempt = _load_owned_attempt(db, attempt_id, student, for_update=True)

    if attempt.state == "INVALIDATED":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Sesi ujian ini telah dibatalkan oleh admin.",
        )

    reason = "AUTO_DEADLINE" if now > attempt.deadline_at else "MANUAL_SUBMIT"
    sub = _finalize_attempt_locked(db, attempt, reason=reason, now=now)
    db.commit()
    return {
        "attempt_id": str(attempt.id),
        "submission_id": str(sub.id),
        "state": attempt.state,
        "scoring_status": attempt.scoring_status,
        "submitted_at": sub.submitted_at.isoformat(),
        "answered_count": sub.answered_count,
        "total_questions": sub.total_questions,
        "final_answers_digest": sub.final_answers_digest,
        "server_now": now.isoformat(),
    }


@router.get("/attempts/{attempt_id}/status")
def get_cbt_attempt_status(
    attempt_id: UUID,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    now = _utcnow()
    attempt = _load_owned_attempt(db, attempt_id, student)
    _ensure_not_expired_or_auto_submit(db, attempt, now)
    sub = db.scalar(
        select(CbtAttemptSubmission).where(CbtAttemptSubmission.attempt_id == attempt.id)
    )
    total_q = int(
        db.scalar(
            select(func.count(CbtAttemptQuestion.id)).where(
                CbtAttemptQuestion.attempt_id == attempt.id
            )
        )
        or 0
    )
    return {
        "attempt_id": str(attempt.id),
        "state": attempt.state,
        "scoring_status": attempt.scoring_status,
        "started_at": attempt.started_at.isoformat(),
        "deadline_at": attempt.deadline_at.isoformat(),
        "submitted_at": attempt.submitted_at.isoformat() if attempt.submitted_at else None,
        "answered_count": sub.answered_count if sub else 0,
        "total_questions": total_q,
        "final_answers_digest": sub.final_answers_digest if sub else None,
        "server_now": now.isoformat(),
    }


# ---------------------------------------------------------------------------
# 2. Admin / Guru Activity & Attempt Inspection Endpoints (CBT-013)
# ---------------------------------------------------------------------------


@router.get("/admin/cbt-attempts")
def admin_list_cbt_attempts(
    state: str | None = Query(default=None),
    query: str | None = Query(default=None, max_length=120),
    _: User = Depends(_require_cbt_inspector),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = select(CbtAttempt).order_by(CbtAttempt.started_at.desc()).limit(100)
    if state in {"IN_PROGRESS", "SUBMITTED", "AUTO_SUBMITTED", "INVALIDATED"}:
        stmt = stmt.where(CbtAttempt.state == state)
    attempts = list(db.scalars(stmt).all())

    results: list[dict[str, Any]] = []
    for att in attempts:
        stu = db.get(StudentProfile, att.student_id)
        stu_user = db.get(User, stu.user_id) if stu and stu.user_id else None
        pv = db.get(TryoutPackageVersion, att.package_version_id)
        pkg = db.get(TryoutPackage, pv.package_id) if pv else None
        sub = db.scalar(
            select(CbtAttemptSubmission).where(CbtAttemptSubmission.attempt_id == att.id)
        )
        total_q = int(
            db.scalar(
                select(func.count(CbtAttemptQuestion.id)).where(
                    CbtAttemptQuestion.attempt_id == att.id
                )
            )
            or 0
        )
        ev_count = int(
            db.scalar(
                select(func.count(CbtAttemptEvent.id)).where(CbtAttemptEvent.attempt_id == att.id)
            )
            or 0
        )
        row = {
            "attempt_id": str(att.id),
            "student_id": str(att.student_id),
            "student_name": stu.full_name if stu else "-",
            "student_email": stu_user.email if stu_user else None,
            "package_code": pkg.code if pkg else "-",
            "package_title": pv.title if pv else "-",
            "package_version_no": pv.version_no if pv else 1,
            "attempt_no": att.attempt_no,
            "state": att.state,
            "scoring_status": att.scoring_status,
            "started_at": att.started_at.isoformat(),
            "deadline_at": att.deadline_at.isoformat(),
            "submitted_at": att.submitted_at.isoformat() if att.submitted_at else None,
            "answered_count": sub.answered_count if sub else 0,
            "total_questions": total_q,
            "events_count": ev_count,
            "invalidated_reason": att.invalidated_reason,
        }
        if query and query.strip():
            ql = query.strip().lower()
            hay = f"{row['student_name']} {row['student_email'] or ''} {row['package_title']} {row['package_code']}".lower()
            if ql not in hay:
                continue
        results.append(row)
    return results


@router.get("/admin/cbt-attempts/{attempt_id}")
def admin_get_cbt_attempt_detail(
    attempt_id: UUID,
    _: User = Depends(_require_cbt_inspector),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    att = db.get(CbtAttempt, attempt_id)
    if not att:
        raise HTTPException(status_code=404, detail="Attempt CBT tidak ditemukan.")
    stu = db.get(StudentProfile, att.student_id)
    stu_user = db.get(User, stu.user_id) if stu and stu.user_id else None
    pv = db.get(TryoutPackageVersion, att.package_version_id)
    pkg = db.get(TryoutPackage, pv.package_id) if pv else None
    sub = db.scalar(select(CbtAttemptSubmission).where(CbtAttemptSubmission.attempt_id == att.id))

    aqs = list(
        db.scalars(
            select(CbtAttemptQuestion)
            .where(CbtAttemptQuestion.attempt_id == att.id)
            .order_by(CbtAttemptQuestion.position.asc())
        ).all()
    )
    aq_pos_map = {aq.id: aq.position for aq in aqs}
    aq_ids = [aq.id for aq in aqs]
    ans_map = (
        {
            a.attempt_question_id: a
            for a in db.scalars(
                select(CbtAttemptAnswer).where(CbtAttemptAnswer.attempt_question_id.in_(aq_ids))
            ).all()
        }
        if aq_ids
        else {}
    )
    rev_counts = (
        dict(
            db.execute(
                select(
                    CbtAttemptAnswerRevision.attempt_question_id,
                    func.count(CbtAttemptAnswerRevision.id),
                )
                .where(CbtAttemptAnswerRevision.attempt_question_id.in_(aq_ids))
                .group_by(CbtAttemptAnswerRevision.attempt_question_id)
            ).all()
        )
        if aq_ids
        else {}
    )
    events = list(
        db.scalars(
            select(CbtAttemptEvent)
            .where(CbtAttemptEvent.attempt_id == att.id)
            .order_by(CbtAttemptEvent.server_received_at.asc())
            .limit(300)
        ).all()
    )

    return {
        "attempt_id": str(att.id),
        "student_name": stu.full_name if stu else "-",
        "student_email": stu_user.email if stu_user else None,
        "package_code": pkg.code if pkg else "-",
        "package_title": pv.title if pv else "-",
        "package_version_no": pv.version_no if pv else 1,
        "attempt_no": att.attempt_no,
        "state": att.state,
        "scoring_status": att.scoring_status,
        "started_at": att.started_at.isoformat(),
        "deadline_at": att.deadline_at.isoformat(),
        "submitted_at": att.submitted_at.isoformat() if att.submitted_at else None,
        "invalidated_reason": att.invalidated_reason,
        "final_answers_digest": sub.final_answers_digest if sub else None,
        "questions_summary": [
            {
                "position": aq.position,
                "subject_name": aq.subject_name,
                "revision_count": int(rev_counts.get(aq.id, 0)),
                "flagged": ans_map[aq.id].flagged if aq.id in ans_map else False,
                "answered": _is_answer_filled(ans_map[aq.id].answer_spec)
                if aq.id in ans_map
                else False,
                "saved_at": (
                    ans_map[aq.id].saved_at.isoformat()
                    if aq.id in ans_map and ans_map[aq.id].saved_at
                    else None
                ),
            }
            for aq in aqs
        ],
        "events": [
            {
                "id": str(ev.id),
                "event_type": ev.event_type,
                "question_position": (
                    aq_pos_map.get(ev.attempt_question_id) if ev.attempt_question_id else None
                ),
                "server_received_at": ev.server_received_at.isoformat(),
                "late": ev.late,
                "payload": ev.payload,
            }
            for ev in events
        ],
    }


@router.post("/admin/cbt-attempts/{attempt_id}/invalidate")
def admin_invalidate_cbt_attempt(
    attempt_id: UUID,
    payload: InvalidateAttemptIn,
    request: Request,
    actor: User = Depends(_require_cbt_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Audited invalidation: never hard-deletes, never silently refunds quota."""
    att = db.get(CbtAttempt, attempt_id)
    if not att:
        raise HTTPException(status_code=404, detail="Attempt CBT tidak ditemukan.")
    now = _utcnow()
    att.state = "INVALIDATED"
    att.invalidated_reason = payload.reason.strip()

    for sess in db.scalars(
        select(CbtAttemptSession).where(
            CbtAttemptSession.attempt_id == att.id,
            CbtAttemptSession.revoked_at.is_(None),
        )
    ).all():
        sess.revoked_at = now

    db.add(
        CbtAttemptEvent(
            attempt_id=att.id,
            event_id=uuid4(),
            event_type="ATTEMPT_INVALIDATED",
            server_received_at=now,
            payload={"reason": att.invalidated_reason, "actor_id": str(actor.id)},
            late=False,
        )
    )
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="CBT_ATTEMPT_INVALIDATED",
            object_type="cbt_attempt",
            object_id=att.id,
            request_id=_req_id(request),
            event_metadata={"reason": att.invalidated_reason},
        )
    )
    db.commit()
    return {"attempt_id": str(att.id), "state": att.state, "reason": att.invalidated_reason}
