"""GC-10 Adaptive Remediation Practice, AI Career/Study Planner & Canonical Guru/Admin Student Analytics endpoints."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.v1.deps import AuthBundle, get_full_scope_bundle
from app.db.session import get_db
from app.models.cbt_attempts import CbtAttempt
from app.models.payments import MentoringRequest
from app.models.registration import AuditLog, Grade, Level, StudentProfile
from app.models.results_evaluation import (
    AttemptBehaviorSummary,
    AttemptResult,
    ResultBreakdown,
)
from app.models.study_planner import (
    AdaptivePracticeSession,
    StudentGoal,
    StudyInterestProfile,
    StudyProgram,
)
from app.models.tryout_packages import TryoutPackage, TryoutPackageVersion
from app.models.user import User
from app.services.adaptive_remediation import (
    build_non_clinical_study_notes,
    build_target_evaluation_insight,
    generate_remediation_questions,
    rank_exploration_programs,
)

router = APIRouter(tags=["study-planner-remediation"])

INTEREST_TAG_OPTIONS = [
    "Pemrograman & Teknologi",
    "Analisis Data & Matematika",
    "Ekonomi & Bisnis",
    "Kesehatan & Kedokteran",
    "Teknik & Rekayasa",
    "Komunikasi & Bahasa",
    "Desain & Arsitektur",
    "Hukum & Kebijakan Publik",
]


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _req_id(request: Request) -> str:
    return request.headers.get("X-Request-Id") or str(uuid4())


def _resolve_active_student(bundle: AuthBundle, db: Session) -> StudentProfile:
    student_id = bundle.session.active_student_id if bundle.session else None
    stu = db.get(StudentProfile, student_id) if student_id else None
    if not stu:
        stu = db.scalar(select(StudentProfile).where(StudentProfile.user_id == bundle.user.id))
    if not stu:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Profil siswa aktif tidak ditemukan.",
        )
    return stu


def _require_cms_viewer(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN", "GURU", "TEACHER"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Anda tidak memiliki akses ke analitik siswa.",
    )


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------


class StudyPlannerProfileIn(BaseModel):
    exploration_mode: Literal["UNDECIDED", "TARGETED"] = "UNDECIDED"
    target_program_id: UUID | None = None
    target_program_label: str | None = Field(default=None, max_length=160)
    target_institution_name: str | None = Field(default=None, max_length=160)
    target_year: int | None = Field(default=2027, ge=2025, le=2035)
    target_score: int | None = Field(default=None, ge=0, le=100)
    weekly_study_hours: int = Field(default=4, ge=1, le=40)
    interest_tags: list[str] = Field(default_factory=list)
    learning_style: str = Field(default="LATIHAN_BERTAHAP", max_length=64)


class RemediationCreateIn(BaseModel):
    source_attempt_id: UUID | None = None
    question_count: int = Field(default=6, ge=3, le=10)
    subject_focus: Literal["ALL", "MTK", "BIN", "BIG", "PILIHAN"] = "ALL"


class RemediationSubmitIn(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)


# ---------------------------------------------------------------------------
# Helper: Student Canonical Academic Snapshot
# ---------------------------------------------------------------------------


def _load_student_canonical_evidence(db: Session, student_id: UUID) -> dict[str, Any]:
    attempts = list(
        db.scalars(
            select(CbtAttempt)
            .where(
                CbtAttempt.student_id == student_id,
                CbtAttempt.state.in_(["SUBMITTED", "AUTO_SUBMITTED"]),
            )
            .order_by(CbtAttempt.submitted_at.desc())
        ).all()
    )
    ready_results: list[tuple[CbtAttempt, AttemptResult]] = []
    for att in attempts:
        res = db.scalar(
            select(AttemptResult).where(
                AttemptResult.attempt_id == att.id,
                AttemptResult.is_current.is_(True),
                AttemptResult.state == "READY",
            )
        )
        if res:
            ready_results.append((att, res))

    latest_att, latest_res = ready_results[0] if ready_results else (None, None)
    subject_scores: dict[str, float] = {}
    competency_gaps: list[dict[str, Any]] = []
    latest_behavior: dict[str, Any] | None = None
    total_questions_seen = 0

    for _, res in ready_results:
        total_questions_seen += res.correct_count + res.incorrect_count + res.unanswered_count

    if latest_res:
        bds = list(
            db.scalars(
                select(ResultBreakdown).where(ResultBreakdown.result_id == latest_res.id)
            ).all()
        )
        for b in bds:
            if b.dimension == "SUBJECT":
                subject_scores[b.dimension_id] = float(b.score)
            elif b.dimension == "COMPETENCY":
                competency_gaps.append(
                    {
                        "competency_id": b.dimension_id,
                        "competency_name": b.label_snapshot,
                        "subject_id": str((b.meta_snapshot or {}).get("subject_id") or ""),
                        "subject_name": str((b.meta_snapshot or {}).get("subject_name") or ""),
                        "score": float(b.score),
                        "correct_count": b.correct_count,
                        "question_count": b.question_count,
                        "limited_data": b.question_count < 3,
                    }
                )
        competency_gaps.sort(key=lambda x: (x["score"], -x["question_count"]))

        beh = db.scalar(
            select(AttemptBehaviorSummary).where(AttemptBehaviorSummary.result_id == latest_res.id)
        )
        if beh:
            latest_behavior = beh.summary

    return {
        "attempts_count": len(ready_results),
        "total_questions_seen": total_questions_seen,
        "latest_attempt": latest_att,
        "latest_result": latest_res,
        "subject_scores": subject_scores,
        "competency_gaps": competency_gaps,
        "latest_behavior": latest_behavior,
    }


def _serialize_remediation_session(
    sess: AdaptivePracticeSession, *, include_keys: bool = False
) -> dict[str, Any]:
    questions = []
    for q in sess.questions_snapshot or []:
        item = {
            "id": q.get("id"),
            "position": q.get("position"),
            "subject_id": q.get("subject_id"),
            "subject_name": q.get("subject_name"),
            "competency_name": q.get("competency_name"),
            "variation_tag": q.get("variation_tag"),
            "stimulus": q.get("stimulus"),
            "stem": q.get("stem"),
            "options": q.get("options") or [],
        }
        if include_keys or sess.status == "COMPLETED":
            item["correct_label"] = q.get("correct_label")
            item["explanation"] = q.get("explanation")
            item["student_answer"] = (sess.answers_json or {}).get(str(q.get("id")))
            item["is_correct"] = item["student_answer"] == item["correct_label"]
        questions.append(item)

    return {
        "id": str(sess.id),
        "source_attempt_id": str(sess.source_attempt_id) if sess.source_attempt_id else None,
        "title": sess.title,
        "target_competencies": sess.target_competencies or [],
        "total_questions": sess.total_questions,
        "correct_count": sess.correct_count,
        "score": float(sess.score) if sess.score is not None else None,
        "status": sess.status,
        "created_at": sess.created_at.isoformat(),
        "completed_at": sess.completed_at.isoformat() if sess.completed_at else None,
        "questions": questions,
    }


# ---------------------------------------------------------------------------
# 1. Student Study Planner & Adaptive Remediation Endpoints (Section 7 / GC-10)
# ---------------------------------------------------------------------------


@router.get("/me/study-planner")
def student_get_study_planner(
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    ev = _load_student_canonical_evidence(db, student.id)

    goal = db.scalar(select(StudentGoal).where(StudentGoal.student_id == student.id))
    interest = db.scalar(
        select(StudyInterestProfile).where(StudyInterestProfile.student_id == student.id)
    )
    programs_rows = list(
        db.scalars(
            select(StudyProgram)
            .where(StudyProgram.status == "ACTIVE")
            .order_by(StudyProgram.name.asc())
        ).all()
    )
    programs_catalog = [
        {
            "id": str(p.id),
            "code": p.code,
            "name": p.name,
            "field": p.field,
            "description": p.description,
            "typical_activities": p.typical_activities or [],
            "related_subjects": p.related_subjects or [],
            "interest_tags": p.interest_tags or [],
            "source_url": p.source_url,
            "source_updated_at": p.source_updated_at.isoformat() if p.source_updated_at else None,
            "verified": p.verified,
        }
        for p in programs_rows
    ]

    interest_tags = list(interest.interest_tags) if interest else []
    recommended_programs = rank_exploration_programs(
        programs_catalog,
        interest_tags=interest_tags,
        subject_scores=ev["subject_scores"],
        attempts_count=ev["attempts_count"],
        total_questions_seen=ev["total_questions_seen"],
    )

    latest_res: AttemptResult | None = ev["latest_result"]
    target_evaluation_insight = build_target_evaluation_insight(
        goal_mode=goal.exploration_mode if goal else "UNDECIDED",
        target_program_id=str(goal.target_program_id) if goal and goal.target_program_id else None,
        target_program_label=goal.target_program_label if goal else None,
        target_institution_name=goal.target_institution_name if goal else None,
        target_score=goal.target_score if goal else 80,
        latest_score=float(latest_res.score) if latest_res else None,
        subject_scores=ev["subject_scores"],
        programs_catalog=programs_catalog,
    )
    counts = (
        {
            "correct": latest_res.correct_count,
            "incorrect": latest_res.incorrect_count,
            "unanswered": latest_res.unanswered_count,
        }
        if latest_res
        else None
    )
    study_strategy_notes = build_non_clinical_study_notes(ev["latest_behavior"], counts)

    # Weekly adaptive learning plan items derived from weakest competencies
    learning_plan = [
        {
            "step": idx,
            "subject_name": gap["subject_name"],
            "competency_name": gap["competency_name"],
            "current_score": gap["score"],
            "task": f"Kerjakan 1 sesi latihan variasi baru pada topik {gap['competency_name']} minggu ini.",
            "reason": f"Capaian saat ini {round(gap['score'])}% ({gap['correct_count']}/{gap['question_count']} soal).",
        }
        for idx, gap in enumerate(ev["competency_gaps"][:3], start=1)
    ]

    sessions = list(
        db.scalars(
            select(AdaptivePracticeSession)
            .where(AdaptivePracticeSession.student_id == student.id)
            .order_by(AdaptivePracticeSession.created_at.desc())
            .limit(15)
        ).all()
    )

    return {
        "interest_tag_options": INTEREST_TAG_OPTIONS,
        "goal": (
            {
                "exploration_mode": goal.exploration_mode,
                "target_program_id": str(goal.target_program_id) if goal.target_program_id else None,
                "target_program_label": goal.target_program_label,
                "target_institution_name": goal.target_institution_name,
                "target_year": goal.target_year,
                "target_score": goal.target_score,
                "weekly_study_hours": goal.weekly_study_hours,
                "updated_at": goal.updated_at.isoformat(),
            }
            if goal
            else {
                "exploration_mode": "UNDECIDED",
                "target_program_id": None,
                "target_program_label": None,
                "target_institution_name": None,
                "target_year": 2027,
                "target_score": 80,
                "weekly_study_hours": 4,
                "updated_at": None,
            }
        ),
        "interest_profile": {
            "interest_tags": interest_tags,
            "learning_style": interest.learning_style if interest else "LATIHAN_BERTAHAP",
            "version": interest.version if interest else 0,
        },
        "evidence_summary": {
            "attempts_count": ev["attempts_count"],
            "total_questions_seen": ev["total_questions_seen"],
            "latest_attempt_id": str(ev["latest_attempt"].id) if ev["latest_attempt"] else None,
            "latest_score": float(latest_res.score) if latest_res else None,
            "latest_predicate": latest_res.predicate if latest_res else None,
            "limited_evidence": ev["attempts_count"] < 3 or ev["total_questions_seen"] < 30,
            "disclaimer": (
                "Rekomendasi ini membantu eksplorasi belajar dan bukan diagnosis psikologis ataupun prediksi kelulusan perguruan tinggi. Pilihan tetap sepenuhnya milik siswa."
            ),
        },
        "competency_gaps": ev["competency_gaps"],
        "study_strategy_notes": study_strategy_notes,
        "learning_plan": learning_plan,
        "programs_catalog": programs_catalog,
        "recommended_programs": recommended_programs,
        "target_evaluation_insight": target_evaluation_insight,
        "remediation_sessions": [
            _serialize_remediation_session(s, include_keys=False) for s in sessions
        ],
    }


@router.put("/me/study-planner/profile")
def student_update_study_planner_profile(
    payload: StudyPlannerProfileIn,
    request: Request,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    goal = db.scalar(select(StudentGoal).where(StudentGoal.student_id == student.id))
    prog = db.get(StudyProgram, payload.target_program_id) if payload.target_program_id else None
    prog_label = prog.name if prog else (payload.target_program_label.strip() if payload.target_program_label else None)

    if not goal:
        goal = StudentGoal(student_id=student.id)
        db.add(goal)
    goal.exploration_mode = payload.exploration_mode
    goal.target_program_id = prog.id if prog else None
    goal.target_program_label = prog_label if payload.exploration_mode == "TARGETED" else None
    goal.target_institution_name = (
        payload.target_institution_name.strip()
        if payload.target_institution_name and payload.exploration_mode == "TARGETED"
        else None
    )
    goal.target_year = payload.target_year
    goal.target_score = payload.target_score
    goal.weekly_study_hours = payload.weekly_study_hours

    interest = db.scalar(
        select(StudyInterestProfile).where(StudyInterestProfile.student_id == student.id)
    )
    clean_tags = [t.strip() for t in payload.interest_tags if t.strip()][:6]
    if not interest:
        interest = StudyInterestProfile(
            student_id=student.id,
            version=1,
            interest_tags=clean_tags,
            learning_style=payload.learning_style,
        )
        db.add(interest)
    else:
        interest.version += 1
        interest.interest_tags = clean_tags
        interest.learning_style = payload.learning_style

    db.add(
        AuditLog(
            actor_user_id=bundle.user.id,
            action="STUDY_PLANNER_PROFILE_UPDATED",
            object_type="student_goal",
            object_id=student.id,
            request_id=_req_id(request),
            event_metadata={"mode": goal.exploration_mode, "tags_count": len(clean_tags)},
        )
    )
    db.commit()
    return student_get_study_planner(bundle, db)


@router.post("/me/remediation-sessions", status_code=status.HTTP_201_CREATED)
def student_create_remediation_session(
    payload: RemediationCreateIn,
    request: Request,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Auto-generate a fresh randomized adaptive practice session targeting missed competencies."""
    student = _resolve_active_student(bundle, db)
    ev = _load_student_canonical_evidence(db, student.id)

    source_att_id = payload.source_attempt_id or (
        ev["latest_attempt"].id if ev["latest_attempt"] else None
    )
    weak_targets = [g for g in ev["competency_gaps"] if g["score"] < 80] or ev["competency_gaps"]

    questions = generate_remediation_questions(
        weak_targets,
        count=payload.question_count,
        subject_focus=payload.subject_focus,
    )
    focus_names = list(dict.fromkeys([q["competency_name"] for q in questions]))[:3]
    title = (
        f"Latihan Penguatan: {', '.join(focus_names)}"
        if focus_names
        else "Latihan Rekomendasi Adaptif TKA SMA"
    )

    sess = AdaptivePracticeSession(
        student_id=student.id,
        source_attempt_id=source_att_id,
        title=title[:195],
        target_competencies=weak_targets[:5],
        questions_snapshot=questions,
        answers_json={},
        total_questions=len(questions),
        correct_count=0,
        status="IN_PROGRESS",
    )
    db.add(sess)
    db.flush()
    db.add(
        AuditLog(
            actor_user_id=bundle.user.id,
            action="ADAPTIVE_REMEDIATION_CREATED",
            object_type="adaptive_practice_session",
            object_id=sess.id,
            request_id=_req_id(request),
            event_metadata={"total_questions": len(questions), "focus": focus_names},
        )
    )
    db.commit()
    return _serialize_remediation_session(sess, include_keys=False)


@router.get("/me/remediation-sessions")
def student_list_remediation_sessions(
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    student = _resolve_active_student(bundle, db)
    rows = list(
        db.scalars(
            select(AdaptivePracticeSession)
            .where(AdaptivePracticeSession.student_id == student.id)
            .order_by(AdaptivePracticeSession.created_at.desc())
            .limit(20)
        ).all()
    )
    return [_serialize_remediation_session(r, include_keys=False) for r in rows]


@router.post("/me/remediation-sessions/{session_id}/submit")
def student_submit_remediation_session(
    session_id: UUID,
    payload: RemediationSubmitIn,
    request: Request,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    sess = db.get(AdaptivePracticeSession, session_id)
    if not sess or sess.student_id != student.id:
        raise HTTPException(status_code=404, detail="Sesi latihan adaptif tidak ditemukan.")

    questions = sess.questions_snapshot or []
    correct = 0
    for q in questions:
        qid = str(q.get("id"))
        ans = (payload.answers.get(qid) or "").strip().upper()
        if ans and ans == str(q.get("correct_label") or "").upper():
            correct += 1

    total = max(1, len(questions))
    score_val = Decimal(str(round((correct * 100.0) / total, 2)))
    sess.answers_json = {str(k): str(v).strip().upper() for k, v in payload.answers.items()}
    sess.correct_count = correct
    sess.total_questions = len(questions)
    sess.score = score_val
    sess.status = "COMPLETED"
    sess.completed_at = _utcnow()

    db.add(
        AuditLog(
            actor_user_id=bundle.user.id,
            action="ADAPTIVE_REMEDIATION_COMPLETED",
            object_type="adaptive_practice_session",
            object_id=sess.id,
            request_id=_req_id(request),
            event_metadata={"score": float(score_val), "correct": correct, "total": len(questions)},
        )
    )
    db.commit()
    return _serialize_remediation_session(sess, include_keys=True)


# ---------------------------------------------------------------------------
# 2. Canonical Guru & Admin Student Management Analytics (Synced with GC-09 & GC-10)
# ---------------------------------------------------------------------------


@router.get("/admin/students/analytics")
def admin_list_students_analytics(
    query: str | None = Query(default=None, max_length=120),
    _: User = Depends(_require_cms_viewer),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    students = list(
        db.scalars(
            select(StudentProfile)
            .where(StudentProfile.status == "ACTIVE")
            .order_by(StudentProfile.full_name.asc())
            .limit(150)
        ).all()
    )
    level_map = {lv.id: lv for lv in db.scalars(select(Level)).all()}
    grade_map = {g.id: g for g in db.scalars(select(Grade)).all()}
    user_ids = [s.user_id for s in students if s.user_id]
    user_map = (
        {u.id: u for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()}
        if user_ids
        else {}
    )

    out: list[dict[str, Any]] = []
    for stu in students:
        u = user_map.get(stu.user_id) if stu.user_id else None
        lv = level_map.get(stu.level_id)
        gr = grade_map.get(stu.grade_id)
        ev = _load_student_canonical_evidence(db, stu.id)
        latest_res: AttemptResult | None = ev["latest_result"]

        rem_sessions = list(
            db.scalars(
                select(AdaptivePracticeSession)
                .where(AdaptivePracticeSession.student_id == stu.id)
                .order_by(desc(AdaptivePracticeSession.created_at))
                .limit(5)
            ).all()
        )
        completed_rem = [r for r in rem_sessions if r.status == "COMPLETED"]
        goal = db.scalar(select(StudentGoal).where(StudentGoal.student_id == stu.id))
        mentoring_cnt = len(
            list(
                db.scalars(
                    select(MentoringRequest.id).where(MentoringRequest.student_id == stu.id)
                ).all()
            )
        )

        row = {
            "student_id": str(stu.id),
            "full_name": stu.full_name,
            "email": u.email if u else None,
            "level_code": lv.code if lv else "",
            "grade_name": gr.name if gr else "",
            "attempts_count": ev["attempts_count"],
            "latest_attempt_id": str(ev["latest_attempt"].id) if ev["latest_attempt"] else None,
            "latest_result_id": str(latest_res.id) if latest_res else None,
            "latest_score": float(latest_res.score) if latest_res else None,
            "latest_predicate": latest_res.predicate if latest_res else None,
            "weakest_competency": ev["competency_gaps"][0] if ev["competency_gaps"] else None,
            "subject_scores": ev["subject_scores"],
            "competency_gaps": ev["competency_gaps"],
            "remediation_total": len(rem_sessions),
            "remediation_completed": len(completed_rem),
            "latest_remediation_score": (
                float(completed_rem[0].score)
                if completed_rem and completed_rem[0].score is not None
                else None
            ),
            "target_program_label": (
                goal.target_program_label
                if goal and goal.exploration_mode == "TARGETED"
                else "Eksplorasi"
            ),
            "mentoring_requests_count": mentoring_cnt,
            "study_strategy_notes": build_non_clinical_study_notes(
                ev["latest_behavior"],
                (
                    {
                        "correct": latest_res.correct_count,
                        "incorrect": latest_res.incorrect_count,
                        "unanswered": latest_res.unanswered_count,
                    }
                    if latest_res
                    else None
                ),
            ),
        }
        if query and query.strip():
            ql = query.strip().lower()
            hay = f"{row['full_name']} {row['email'] or ''} {row['level_code']} {row['grade_name']}".lower()
            if ql not in hay:
                continue
        out.append(row)
    return out
