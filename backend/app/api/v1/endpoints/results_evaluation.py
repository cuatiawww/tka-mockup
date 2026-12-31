"""GC-09 Results & Evaluation FastAPI endpoints: Student Result, Release-Gated Review, History, Admin/Guru Canonical Results, Activity Evidence & Audited Regrade."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.v1.deps import AuthBundle, get_full_scope_bundle
from app.db.session import get_db
from app.models.cbt_attempts import (
    CbtAttempt,
    CbtAttemptAnswer,
    CbtAttemptQuestion,
)
from app.models.question_bank import (
    Competency,
    QuestionBankItem,
    QuestionKey,
    QuestionOption,
    QuestionVersion,
)
from app.models.registration import AuditLog, Grade, Level, StudentProfile
from app.models.results_evaluation import (
    AttemptBehaviorSummary,
    AttemptResult,
    ResultBreakdown,
    ResultQuestionItem,
    ResultRegradeRequest,
)
from app.models.tryout_packages import TryoutPackage, TryoutPackageVersion
from app.models.user import User
from app.services.scoring_engine import (
    SUPPORTED_POLICIES,
    build_pseudonymous_gc10_event,
    score_cbt_attempt,
)

router = APIRouter(tags=["results-evaluation"])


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
            detail="Profil siswa aktif tidak ditemukan untuk akun ini.",
        )
    return stu


def _require_results_viewer(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN", "GURU", "TEACHER"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Anda tidak memiliki akses untuk melihat hasil evaluasi peserta.",
    )


def _require_results_admin(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Hanya Admin yang berwenang menyetujui atau menolak penilaian ulang (regrade).",
    )


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------


class RegradeCreateIn(BaseModel):
    proposed_policy: str = Field(default="EXACT_MATCH_V1", max_length=32)
    reason: str = Field(min_length=5, max_length=500)


class RegradeDecisionIn(BaseModel):
    note: str | None = Field(default=None, max_length=500)


# ---------------------------------------------------------------------------
# Serialization Helpers (Identical canonical shape for Student & Admin — RES-008)
# ---------------------------------------------------------------------------


def _serialize_canonical_result(
    db: Session,
    attempt: CbtAttempt,
    result: AttemptResult | None,
    *,
    include_student_info: bool = False,
    include_versions: bool = False,
) -> dict[str, Any]:
    pv = db.get(TryoutPackageVersion, attempt.package_version_id)
    pkg = db.get(TryoutPackage, pv.package_id) if pv else None
    lv = db.get(Level, pv.level_id) if pv else None
    gr = db.get(Grade, pv.grade_id) if pv else None

    completed_attempts_count = int(
        db.scalar(
            select(func.count(CbtAttempt.id)).where(
                CbtAttempt.student_id == attempt.student_id,
                CbtAttempt.state.in_(["SUBMITTED", "AUTO_SUBMITTED"]),
            )
        )
        or 0
    )

    base: dict[str, Any] = {
        "attempt_id": str(attempt.id),
        "attempt_no": attempt.attempt_no,
        "attempt_state": attempt.state,
        "scoring_status": attempt.scoring_status,
        "package_id": str(pkg.id) if pkg else "",
        "package_code": pkg.code if pkg else "",
        "package_title": pv.title if pv else "Try Out TKA",
        "package_version_no": pv.version_no if pv else 1,
        "level_code": lv.code if lv else "",
        "grade_name": gr.name if gr else "",
        "release_policy": (pv.release_policy if pv else {}) or {},
        "completed_attempts_count": completed_attempts_count,
        "source_scope": "CANONICAL_CBT",
    }

    if include_student_info:
        stu = db.get(StudentProfile, attempt.student_id)
        stu_user = db.get(User, stu.user_id) if stu and stu.user_id else None
        base["student_id"] = str(attempt.student_id)
        base["student_name"] = stu.full_name if stu else "-"
        base["student_email"] = stu_user.email if stu_user else None

    if not result:
        # RES-006: Never fabricate score 0 when PENDING or FAILED!
        base.update(
            {
                "result_id": None,
                "result_version": None,
                "scoring_policy": pv.scoring_policy if pv else "EXACT_MATCH_V1",
                "state": "FAILED" if attempt.scoring_status == "FAILED" else "PENDING",
                "score": None,
                "earned_points": None,
                "max_points": None,
                "predicate": None,
                "counts": None,
                "duration_seconds": None,
                "submitted_at": attempt.submitted_at.isoformat() if attempt.submitted_at else None,
                "scored_at": None,
                "error_message": (
                    "Penilaian sedang diproses atau mengalami kendala. Skor sementara tidak ditampilkan."
                ),
                "subject_breakdowns": [],
                "competency_breakdowns": [],
                "format_breakdowns": [],
                "difficulty_breakdowns": [],
                "topic_priorities": [],
                "evidence_notice": None,
            }
        )
        return base

    if result.state != "READY":
        base.update(
            {
                "result_id": str(result.id),
                "result_version": result.result_version,
                "scoring_policy": result.scoring_policy,
                "state": result.state,
                "score": None,
                "earned_points": None,
                "max_points": None,
                "predicate": None,
                "counts": None,
                "duration_seconds": result.duration_seconds,
                "submitted_at": result.submitted_at.isoformat() if result.submitted_at else None,
                "scored_at": None,
                "error_message": result.error_message
                or "Penilaian gagal diselesaikan. Hubungi admin untuk pemeriksaan ulang.",
                "subject_breakdowns": [],
                "competency_breakdowns": [],
                "format_breakdowns": [],
                "difficulty_breakdowns": [],
                "topic_priorities": [],
                "evidence_notice": None,
            }
        )
        return base

    bds = list(
        db.scalars(
            select(ResultBreakdown)
            .where(ResultBreakdown.result_id == result.id)
            .order_by(ResultBreakdown.dimension.asc(), ResultBreakdown.score.asc())
        ).all()
    )
    behavior = db.scalar(
        select(AttemptBehaviorSummary).where(AttemptBehaviorSummary.result_id == result.id)
    )

    def _fmt_bd(b: ResultBreakdown) -> dict[str, Any]:
        return {
            "dimension_id": b.dimension_id,
            "label": b.label_snapshot,
            "meta": b.meta_snapshot or {},
            "question_count": b.question_count,
            "correct_count": b.correct_count,
            "earned_points": float(b.earned_points),
            "max_points": float(b.max_points),
            "score": float(b.score),
            "score_rounded": int(round(float(b.score))),
            "limited_data": b.question_count < 3,
        }

    subj_bds = [_fmt_bd(b) for b in bds if b.dimension == "SUBJECT"]
    comp_bds = [_fmt_bd(b) for b in bds if b.dimension == "COMPETENCY"]
    fmt_bds = [_fmt_bd(b) for b in bds if b.dimension == "FORMAT"]
    diff_bds = [_fmt_bd(b) for b in bds if b.dimension == "DIFFICULTY"]

    # Ranked academic topic priorities (weakest competencies first, zero psychological inference!)
    sorted_comps = sorted(comp_bds, key=lambda c: (c["score"], -c["question_count"]))
    topic_priorities = [
        {
            "rank": idx,
            "subject_id": str(c["meta"].get("subject_id") or ""),
            "subject_name": str(c["meta"].get("subject_name") or "Mata Pelajaran"),
            "competency_id": c["dimension_id"],
            "competency_name": c["label"],
            "score": c["score"],
            "correct_count": c["correct_count"],
            "question_count": c["question_count"],
            "limited_data": c["limited_data"],
        }
        for idx, c in enumerate(sorted_comps[:5], start=1)
    ]

    # RES-012: Evidence sufficiency notice for major recommendation
    evidence_notice = (
        f"Data terbatas: {completed_attempts_count} sesi; belum cukup untuk rekomendasi jurusan."
        if completed_attempts_count < 3
        else f"Berdasarkan {completed_attempts_count} sesi tersimpan. Rekomendasi jurusan tetap memerlukan pemetaan minat dan verifikasi lanjutan."
    )

    total_q = (
        result.correct_count
        + result.incorrect_count
        + result.unanswered_count
        + result.partial_count
    )

    base.update(
        {
            "result_id": str(result.id),
            "result_version": result.result_version,
            "scoring_policy": result.scoring_policy,
            "state": result.state,
            "is_current": result.is_current,
            "score": float(result.score),
            "score_rounded": int(round(float(result.score))),
            "earned_points": float(result.earned_points),
            "max_points": float(result.max_points),
            "predicate": result.predicate,
            "predicate_note": "Predikat internal Garuda Cerdas; bukan nilai resmi TKA pemerintah.",
            "counts": {
                "total": total_q,
                "correct": result.correct_count,
                "incorrect": result.incorrect_count,
                "unanswered": result.unanswered_count,
                "partial": result.partial_count,
            },
            "duration_seconds": result.duration_seconds,
            "submitted_at": result.submitted_at.isoformat() if result.submitted_at else None,
            "scored_at": result.scored_at.isoformat() if result.scored_at else None,
            "input_digest": result.input_digest,
            "error_message": None,
            "subject_breakdowns": subj_bds,
            "competency_breakdowns": comp_bds,
            "format_breakdowns": fmt_bds,
            "difficulty_breakdowns": diff_bds,
            "topic_priorities": topic_priorities,
            "evidence_notice": evidence_notice,
            "gc10_event_ready": build_pseudonymous_gc10_event(
                result, attempt.student_id, bds, behavior
            ),
        }
    )

    if include_versions:
        all_vers = list(
            db.scalars(
                select(AttemptResult)
                .where(AttemptResult.attempt_id == attempt.id)
                .order_by(AttemptResult.result_version.desc())
            ).all()
        )
        regrades = list(
            db.scalars(
                select(ResultRegradeRequest)
                .where(ResultRegradeRequest.result_id.in_([v.id for v in all_vers]))
                .order_by(ResultRegradeRequest.created_at.desc())
            ).all()
        )
        user_ids = {
            uid
            for r in regrades
            for uid in (r.requested_by, r.approved_by)
            if uid is not None
        }
        user_map = (
            {u.id: u.name for u in db.scalars(select(User).where(User.id.in_(user_ids))).all()}
            if user_ids
            else {}
        )
        base["versions"] = [
            {
                "result_id": str(v.id),
                "result_version": v.result_version,
                "scoring_policy": v.scoring_policy,
                "state": v.state,
                "score": float(v.score) if v.state == "READY" else None,
                "is_current": v.is_current,
                "scored_at": v.scored_at.isoformat() if v.scored_at else None,
            }
            for v in all_vers
        ]
        base["regrade_requests"] = [
            {
                "id": str(r.id),
                "result_id": str(r.result_id),
                "proposed_policy": r.proposed_policy,
                "reason": r.reason,
                "status": r.status,
                "requested_by_name": user_map.get(r.requested_by, "Admin"),
                "approved_by_name": user_map.get(r.approved_by) if r.approved_by else None,
                "decision_note": r.decision_note,
                "diff_summary": r.diff_summary,
                "new_result_id": str(r.new_result_id) if r.new_result_id else None,
                "created_at": r.created_at.isoformat(),
                "decided_at": r.decided_at.isoformat() if r.decided_at else None,
            }
            for r in regrades
        ]

    return base


def _get_latest_result_for_attempt(db: Session, attempt_id: UUID) -> AttemptResult | None:
    current = db.scalar(
        select(AttemptResult).where(
            AttemptResult.attempt_id == attempt_id,
            AttemptResult.is_current.is_(True),
            AttemptResult.state == "READY",
        )
    )
    if current:
        return current
    return db.scalar(
        select(AttemptResult)
        .where(AttemptResult.attempt_id == attempt_id)
        .order_by(AttemptResult.result_version.desc())
        .limit(1)
    )


# ---------------------------------------------------------------------------
# 1. Student Endpoints (GC-09 Section 5)
# ---------------------------------------------------------------------------


@router.get("/me/results")
def student_list_my_results(
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=20, ge=1, le=50),
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    stmt = (
        select(CbtAttempt)
        .where(
            CbtAttempt.student_id == student.id,
            CbtAttempt.state.in_(["SUBMITTED", "AUTO_SUBMITTED"]),
        )
        .order_by(CbtAttempt.submitted_at.desc())
    )
    total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
    attempts = list(db.scalars(stmt.offset((page - 1) * limit).limit(limit)).all())

    items: list[dict[str, Any]] = []
    for att in attempts:
        res = _get_latest_result_for_attempt(db, att.id)
        if not res and att.scoring_status == "PENDING":
            try:
                res = score_cbt_attempt(db, att.id)
                db.commit()
            except Exception:
                db.rollback()
                res = _get_latest_result_for_attempt(db, att.id)
        items.append(_serialize_canonical_result(db, att, res))

    return {"items": items, "total": total, "page": page, "limit": limit}


@router.get("/me/attempts/{attempt_id}/result")
def student_get_attempt_result(
    attempt_id: UUID,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    attempt = db.get(CbtAttempt, attempt_id)
    if not attempt or attempt.student_id != student.id:
        raise HTTPException(status_code=404, detail="Hasil try out tidak ditemukan.")

    if attempt.state == "IN_PROGRESS":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Hasil belum tersedia selama sesi ujian masih berlangsung.",
        )

    res = _get_latest_result_for_attempt(db, attempt.id)
    if not res and attempt.state in {"SUBMITTED", "AUTO_SUBMITTED"} and attempt.scoring_status == "PENDING":
        res = score_cbt_attempt(db, attempt.id)
        db.commit()

    return _serialize_canonical_result(db, attempt, res)


@router.get("/me/attempts/{attempt_id}/result/review")
def student_get_attempt_result_review(
    attempt_id: UUID,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Release-policy gated question-by-question review (RES-007 & RES-009)."""
    student = _resolve_active_student(bundle, db)
    attempt = db.get(CbtAttempt, attempt_id)
    if not attempt or attempt.student_id != student.id:
        raise HTTPException(status_code=404, detail="Pembahasan try out tidak ditemukan.")

    # RES-009: Strictly block review & answer keys while exam is IN_PROGRESS
    if attempt.state == "IN_PROGRESS":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Kunci jawaban dan pembahasan tidak dapat diakses saat ujian sedang berlangsung.",
        )

    pv = db.get(TryoutPackageVersion, attempt.package_version_id)
    release = (pv.release_policy if pv else {}) or {}
    if release.get("show_explanation_after_submit") is False:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Pembahasan untuk paket ini belum dibuka sesuai kebijakan rilis.",
        )

    result = _get_latest_result_for_attempt(db, attempt.id)
    if not result or result.state != "READY":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Hasil penilaian belum selesai diproses.",
        )

    aqs = list(
        db.scalars(
            select(CbtAttemptQuestion)
            .where(CbtAttemptQuestion.attempt_id == attempt.id)
            .order_by(CbtAttemptQuestion.position.asc())
        ).all()
    )
    aq_ids = [aq.id for aq in aqs]
    qv_ids = [aq.question_version_id for aq in aqs]

    rqi_map = {
        r.attempt_question_id: r
        for r in db.scalars(
            select(ResultQuestionItem).where(ResultQuestionItem.result_id == result.id)
        ).all()
    }
    ans_map = {
        a.attempt_question_id: a
        for a in db.scalars(
            select(CbtAttemptAnswer).where(CbtAttemptAnswer.attempt_question_id.in_(aq_ids))
        ).all()
    }
    qv_map = {
        q.id: q for q in db.scalars(select(QuestionVersion).where(QuestionVersion.id.in_(qv_ids))).all()
    }
    q_ids = [q.question_id for q in qv_map.values()]
    qb_map = {
        q.id: q for q in db.scalars(select(QuestionBankItem).where(QuestionBankItem.id.in_(q_ids))).all()
    }
    key_map = {
        k.question_version_id: k
        for k in db.scalars(select(QuestionKey).where(QuestionKey.question_version_id.in_(qv_ids))).all()
    }
    comp_ids = list({q.competency_id for q in qv_map.values() if q.competency_id})
    comp_map = (
        {c.id: c.name for c in db.scalars(select(Competency).where(Competency.id.in_(comp_ids))).all()}
        if comp_ids
        else {}
    )

    opts_by_qv: dict[UUID, list[QuestionOption]] = {}
    for o in db.scalars(
        select(QuestionOption)
        .where(QuestionOption.question_version_id.in_(qv_ids))
        .order_by(QuestionOption.position.asc())
    ).all():
        opts_by_qv.setdefault(o.question_version_id, []).append(o)

    review_items: list[dict[str, Any]] = []
    for aq in aqs:
        qv = qv_map.get(aq.question_version_id)
        qb = qb_map.get(qv.question_id) if qv else None
        rqi = rqi_map.get(aq.id)
        ans = ans_map.get(aq.id)
        qkey = key_map.get(aq.question_version_id)
        raw_opts = opts_by_qv.get(aq.question_version_id, [])

        opt_by_id = {str(o.id): o for o in raw_opts}
        ordered_opts = [opt_by_id[oid] for oid in (aq.option_order or []) if oid in opt_by_id] or raw_opts

        spec = (qkey.answer_spec if qkey and isinstance(qkey.answer_spec, dict) else {})
        correct_ids = set(str(x) for x in (spec.get("correct_option_ids") or spec.get("option_ids") or []))
        if spec.get("option_id") or spec.get("correct_option_id"):
            correct_ids.add(str(spec.get("option_id") or spec.get("correct_option_id")))
        tf_truth = spec.get("statement_truth") or spec.get("truth_map") or {}

        stu_spec = (ans.answer_spec if ans and isinstance(ans.answer_spec, dict) else {}) or {}
        stu_selected_ids = set(str(x) for x in (stu_spec.get("selected_option_ids") or []))
        stu_tf = stu_spec.get("statement_truth") or {}

        review_items.append(
            {
                "position": aq.position,
                "attempt_question_id": str(aq.id),
                "question_code": qb.code if qb else f"SOAL-{aq.position}",
                "question_version_no": qv.version_no if qv else 1,
                "subject_id": aq.subject_id,
                "subject_name": aq.subject_name,
                "competency_name": comp_map.get(qv.competency_id, "Kompetensi Umum") if qv else "",
                "question_type": qv.question_type if qv else "SINGLE_CHOICE",
                "difficulty": qv.difficulty if qv else "MEDIUM",
                "stimulus_html": qv.stimulus_html if qv else None,
                "stem_html": qv.stem_html if qv else "",
                "image_url": qv.image_url if qv else None,
                "image_alt": qv.image_alt if qv else None,
                "explanation_html": qv.explanation_html if qv else "",
                "outcome": rqi.outcome if rqi else "UNANSWERED",
                "earned_points": float(rqi.earned_points) if rqi else 0.0,
                "max_points": float(rqi.max_points) if rqi else float(aq.points),
                "answer_revision_no": rqi.answer_revision_no if rqi else 0,
                "options": [
                    {
                        "id": str(o.id),
                        "label": o.label,
                        "content_html": o.content_html,
                        "is_correct": (
                            bool(tf_truth.get(str(o.id)))
                            if qv and qv.question_type == "TRUE_FALSE_GROUP"
                            else str(o.id) in correct_ids
                        ),
                        "is_selected": (
                            str(o.id) in stu_tf
                            if qv and qv.question_type == "TRUE_FALSE_GROUP"
                            else str(o.id) in stu_selected_ids
                        ),
                        "student_truth": (
                            bool(stu_tf[str(o.id)])
                            if qv and qv.question_type == "TRUE_FALSE_GROUP" and str(o.id) in stu_tf
                            else None
                        ),
                    }
                    for o in ordered_opts
                ],
            }
        )

    return {
        "result_id": str(result.id),
        "result_version": result.result_version,
        "attempt_id": str(attempt.id),
        "scoring_policy": result.scoring_policy,
        "items": review_items,
    }


# ---------------------------------------------------------------------------
# 2. Admin & Guru Canonical Results, Activity Evidence & Regrade (RES-008..011)
# ---------------------------------------------------------------------------


@router.get("/admin/results")
def admin_list_results(
    student_id: UUID | None = Query(default=None),
    state: str | None = Query(default=None),
    query: str | None = Query(default=None, max_length=120),
    _: User = Depends(_require_results_viewer),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    stmt = (
        select(CbtAttempt)
        .where(CbtAttempt.state.in_(["SUBMITTED", "AUTO_SUBMITTED"]))
        .order_by(CbtAttempt.submitted_at.desc())
        .limit(100)
    )
    if student_id:
        stmt = stmt.where(CbtAttempt.student_id == student_id)
    attempts = list(db.scalars(stmt).all())

    rows: list[dict[str, Any]] = []
    for att in attempts:
        res = _get_latest_result_for_attempt(db, att.id)
        item = _serialize_canonical_result(db, att, res, include_student_info=True)
        if state and state != "ALL" and item["state"] != state:
            continue
        if query and query.strip():
            ql = query.strip().lower()
            hay = f"{item.get('student_name', '')} {item.get('student_email') or ''} {item['package_title']} {item['package_code']}".lower()
            if ql not in hay:
                continue
        rows.append(item)
    return rows


@router.get("/admin/results/{result_id}")
def admin_get_result_detail(
    result_id: UUID,
    _: User = Depends(_require_results_viewer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    res = db.get(AttemptResult, result_id)
    if not res:
        raise HTTPException(status_code=404, detail="Data hasil penilaian tidak ditemukan.")
    att = db.get(CbtAttempt, res.attempt_id)
    if not att:
        raise HTTPException(status_code=404, detail="Sesi try out tidak ditemukan.")
    return _serialize_canonical_result(
        db, att, res, include_student_info=True, include_versions=True
    )


@router.get("/admin/results/{result_id}/activity-summary")
def admin_get_result_activity_summary(
    result_id: UUID,
    _: User = Depends(_require_results_viewer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Aggregate behavioral evidence & quality flags (RES-010 — zero clinical diagnosis)."""
    res = db.get(AttemptResult, result_id)
    if not res:
        raise HTTPException(status_code=404, detail="Data hasil penilaian tidak ditemukan.")
    beh = db.scalar(
        select(AttemptBehaviorSummary).where(AttemptBehaviorSummary.result_id == res.id)
    )
    if not beh:
        return {
            "result_id": str(res.id),
            "metrics_version": "BEHAVIOR_V1",
            "summary": {},
            "quality_flags": {"event_log_incomplete": True},
            "created_at": res.created_at.isoformat(),
        }
    return {
        "result_id": str(res.id),
        "metrics_version": beh.metrics_version,
        "summary": beh.summary,
        "quality_flags": beh.quality_flags,
        "created_at": beh.created_at.isoformat(),
    }


@router.post("/admin/attempts/{attempt_id}/rescore")
def admin_rescore_attempt(
    attempt_id: UUID,
    request: Request,
    actor: User = Depends(_require_results_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Idempotent retry for PENDING/FAILED scoring jobs (RES-005, RES-006)."""
    att = db.get(CbtAttempt, attempt_id)
    if not att:
        raise HTTPException(status_code=404, detail="Sesi try out tidak ditemukan.")
    res = score_cbt_attempt(db, att.id)
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="RESULT_RESCORE_TRIGGERED",
            object_type="attempt_result",
            object_id=res.id,
            request_id=_req_id(request),
            event_metadata={"attempt_id": str(att.id), "state": res.state, "version": res.result_version},
        )
    )
    db.commit()
    return _serialize_canonical_result(db, att, res, include_student_info=True, include_versions=True)


@router.post("/admin/results/{result_id}/regrade-requests", status_code=status.HTTP_201_CREATED)
def admin_create_regrade_request(
    result_id: UUID,
    payload: RegradeCreateIn,
    request: Request,
    actor: User = Depends(_require_results_viewer),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Create audited regrade request (requires separate approval — RES-011)."""
    res = db.get(AttemptResult, result_id)
    if not res:
        raise HTTPException(status_code=404, detail="Hasil penilaian tidak ditemukan.")
    policy = payload.proposed_policy.strip().upper()
    if policy not in SUPPORTED_POLICIES:
        raise HTTPException(
            status_code=422,
            detail=f"Policy skoring '{policy}' belum disetujui. Policy aktif saat ini: {', '.join(sorted(SUPPORTED_POLICIES))}.",
        )

    req_row = ResultRegradeRequest(
        result_id=res.id,
        proposed_policy=policy,
        reason=payload.reason.strip(),
        requested_by=actor.id,
        status="PENDING",
    )
    db.add(req_row)
    db.flush()
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="RESULT_REGRADE_REQUESTED",
            object_type="result_regrade_request",
            object_id=req_row.id,
            request_id=_req_id(request),
            event_metadata={
                "result_id": str(res.id),
                "proposed_policy": policy,
                "reason": req_row.reason,
            },
        )
    )
    db.commit()
    return {
        "id": str(req_row.id),
        "result_id": str(req_row.result_id),
        "proposed_policy": req_row.proposed_policy,
        "reason": req_row.reason,
        "status": req_row.status,
        "requested_by_name": actor.name,
        "created_at": req_row.created_at.isoformat(),
    }


@router.post("/admin/regrade-requests/{request_id}/approve")
def admin_approve_regrade_request(
    request_id: UUID,
    payload: RegradeDecisionIn,
    request: Request,
    actor: User = Depends(_require_results_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Approve regrade request: creates result_version + 1, preserves previous version & logs diff (RES-011)."""
    req_row = db.get(ResultRegradeRequest, request_id)
    if not req_row:
        raise HTTPException(status_code=404, detail="Pengajuan penilaian ulang tidak ditemukan.")
    if req_row.status != "PENDING":
        raise HTTPException(status_code=409, detail="Pengajuan penilaian ulang sudah diproses.")

    old_res = db.get(AttemptResult, req_row.result_id)
    if not old_res:
        raise HTTPException(status_code=404, detail="Hasil penilaian asal tidak ditemukan.")

    new_res = score_cbt_attempt(
        db,
        old_res.attempt_id,
        scoring_policy=req_row.proposed_policy,
        force_new_version=True,
    )
    now = _utcnow()
    diff = {
        "old_version": old_res.result_version,
        "new_version": new_res.result_version,
        "old_score": float(old_res.score),
        "new_score": float(new_res.score),
        "score_delta": round(float(new_res.score) - float(old_res.score), 2),
        "policy": new_res.scoring_policy,
    }
    req_row.status = "APPROVED"
    req_row.approved_by = actor.id
    req_row.decision_note = payload.note.strip() if payload.note else "Disetujui dan dihitung ulang."
    req_row.diff_summary = diff
    req_row.new_result_id = new_res.id
    req_row.decided_at = now

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="RESULT_REGRADE_APPROVED",
            object_type="result_regrade_request",
            object_id=req_row.id,
            request_id=_req_id(request),
            event_metadata=diff,
        )
    )
    db.commit()

    att = db.get(CbtAttempt, new_res.attempt_id)
    assert att is not None
    return {
        "regrade_request_id": str(req_row.id),
        "status": req_row.status,
        "diff_summary": diff,
        "result": _serialize_canonical_result(
            db, att, new_res, include_student_info=True, include_versions=True
        ),
    }


@router.post("/admin/regrade-requests/{request_id}/reject")
def admin_reject_regrade_request(
    request_id: UUID,
    payload: RegradeDecisionIn,
    request: Request,
    actor: User = Depends(_require_results_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    req_row = db.get(ResultRegradeRequest, request_id)
    if not req_row:
        raise HTTPException(status_code=404, detail="Pengajuan penilaian ulang tidak ditemukan.")
    if req_row.status != "PENDING":
        raise HTTPException(status_code=409, detail="Pengajuan penilaian ulang sudah diproses.")

    req_row.status = "REJECTED"
    req_row.approved_by = actor.id
    req_row.decision_note = payload.note.strip() if payload.note else "Ditolak oleh admin."
    req_row.decided_at = _utcnow()

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="RESULT_REGRADE_REJECTED",
            object_type="result_regrade_request",
            object_id=req_row.id,
            request_id=_req_id(request),
            event_metadata={"note": req_row.decision_note},
        )
    )
    db.commit()
    return {
        "regrade_request_id": str(req_row.id),
        "status": req_row.status,
        "decision_note": req_row.decision_note,
    }
