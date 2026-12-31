"""GC-09 Deterministic Server-Side Scoring Engine (EXACT_MATCH_V1).

Strictly separated from GC-08 active CBT exam endpoints so answer keys (`question_keys`)
are never loaded while a student attempt is `IN_PROGRESS`.
"""

from __future__ import annotations

import hashlib
import json
from datetime import datetime, timezone
from decimal import Decimal, ROUND_HALF_UP
from typing import Any
from uuid import UUID

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.cbt_attempts import (
    CbtAttempt,
    CbtAttemptAnswer,
    CbtAttemptAnswerRevision,
    CbtAttemptEvent,
    CbtAttemptQuestion,
    CbtAttemptSubmission,
)
from app.models.question_bank import (
    Competency,
    QuestionKey,
    QuestionOption,
    QuestionVersion,
    Topic,
)
from app.models.results_evaluation import (
    AttemptBehaviorSummary,
    AttemptResult,
    ResultBreakdown,
    ResultQuestionItem,
)
from app.models.tryout_packages import TryoutPackageVersion

SUPPORTED_POLICIES = {"EXACT_MATCH_V1"}

FORMAT_LABELS = {
    "SINGLE_CHOICE": "Pilihan Ganda Tunggal",
    "MULTIPLE_CHOICE": "Pilihan Ganda Kompleks",
    "TRUE_FALSE_GROUP": "Benar / Salah Kategori",
}

DIFFICULTY_LABELS = {
    "EASY": "Mudah",
    "MEDIUM": "Sedang",
    "HARD": "Sulit",
}


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _round2(val: Decimal) -> Decimal:
    return val.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def compute_internal_predicate(score: Decimal) -> str:
    """Internal predicate proposal (not official TKA government result)."""
    if score >= Decimal("85.00"):
        return "Istimewa"
    if score >= Decimal("70.00"):
        return "Baik"
    if score >= Decimal("55.00"):
        return "Memadai"
    return "Kurang"


def _is_unanswered(answer_spec: dict[str, Any] | None) -> bool:
    if not answer_spec or not isinstance(answer_spec, dict):
        return True
    sel = answer_spec.get("selected_option_ids")
    if isinstance(sel, list) and len(sel) > 0:
        return False
    tf = answer_spec.get("statement_truth")
    if isinstance(tf, dict) and len(tf) > 0:
        return False
    return True


def _extract_expected_option_ids(
    qtype: str,
    opts: list[QuestionOption],
    qkey: QuestionKey,
) -> tuple[set[str], dict[str, bool]]:
    """Normalize GC-05 QuestionKey.answer_spec into option UUID sets / truth maps."""
    spec = qkey.answer_spec if isinstance(qkey.answer_spec, dict) else {}
    id_by_label = {o.label.upper(): str(o.id) for o in opts}
    valid_ids = {str(o.id) for o in opts}

    if qtype == "SINGLE_CHOICE":
        raw_id = spec.get("option_id") or spec.get("correct_option_id")
        if raw_id and str(raw_id) in valid_ids:
            return {str(raw_id)}, {}
        raw_ids = spec.get("option_ids") or spec.get("correct_option_ids")
        if isinstance(raw_ids, list) and len(raw_ids) == 1 and str(raw_ids[0]) in valid_ids:
            return {str(raw_ids[0])}, {}
        raw_lbl = spec.get("label") or spec.get("correct_key")
        if raw_lbl and str(raw_lbl).upper() in id_by_label:
            return {id_by_label[str(raw_lbl).upper()]}, {}
        raise ValueError("Kunci jawaban pilihan ganda tunggal tidak valid atau kosong.")

    if qtype == "MULTIPLE_CHOICE":
        raw_ids = spec.get("option_ids") or spec.get("correct_option_ids")
        if isinstance(raw_ids, list) and len(raw_ids) >= 1:
            norm = {str(x) for x in raw_ids if str(x) in valid_ids}
            if norm:
                return norm, {}
        raw_lbls = spec.get("labels") or spec.get("correct_keys")
        if isinstance(raw_lbls, list) and len(raw_lbls) >= 1:
            norm = {id_by_label[str(x).upper()] for x in raw_lbls if str(x).upper() in id_by_label}
            if norm:
                return norm, {}
        raise ValueError("Kunci jawaban pilihan ganda kompleks tidak valid atau kosong.")

    if qtype == "TRUE_FALSE_GROUP":
        tf_raw = (
            spec.get("statement_truth")
            or spec.get("truth_map")
            or spec.get("answers")
            or spec.get("statements")
        )
        truth_map: dict[str, bool] = {}
        if isinstance(tf_raw, dict):
            for k, v in tf_raw.items():
                ks = str(k)
                if ks in valid_ids:
                    truth_map[ks] = bool(v)
                elif ks.upper() in id_by_label:
                    truth_map[id_by_label[ks.upper()]] = bool(v)
        elif isinstance(tf_raw, list):
            for idx, item in enumerate(tf_raw):
                if isinstance(item, dict):
                    oid = str(item.get("option_id") or "")
                    lbl = str(item.get("label") or "").upper()
                    val = item.get("is_true")
                    if val is None:
                        val = item.get("value", item.get("correct", False))
                    if oid in valid_ids:
                        truth_map[oid] = bool(val)
                    elif lbl in id_by_label:
                        truth_map[id_by_label[lbl]] = bool(val)
                elif idx < len(opts):
                    truth_map[str(opts[idx].id)] = bool(item)
        if not truth_map:
            raise ValueError("Kunci jawaban pernyataan Benar/Salah tidak valid atau kosong.")
        return set(), truth_map

    raise ValueError(f"Jenis soal '{qtype}' tidak didukung oleh policy skoring.")


def _evaluate_item(
    qtype: str,
    max_points: Decimal,
    answer_spec: dict[str, Any] | None,
    expected_ids: set[str],
    expected_tf: dict[str, bool],
    scoring_policy: str,
) -> tuple[Decimal, str]:
    """Evaluate a single question item under the requested scoring policy."""
    if _is_unanswered(answer_spec):
        return Decimal("0.00"), "UNANSWERED"

    assert answer_spec is not None
    if scoring_policy == "EXACT_MATCH_V1":
        if qtype in {"SINGLE_CHOICE", "MULTIPLE_CHOICE"}:
            selected = {str(x) for x in (answer_spec.get("selected_option_ids") or [])}
            if selected == expected_ids:
                return _round2(max_points), "CORRECT"
            return Decimal("0.00"), "INCORRECT"

        if qtype == "TRUE_FALSE_GROUP":
            submitted_tf = answer_spec.get("statement_truth") or {}
            if not isinstance(submitted_tf, dict):
                return Decimal("0.00"), "INCORRECT"
            all_match = all(
                (oid in submitted_tf and bool(submitted_tf[oid]) is expected_val)
                for oid, expected_val in expected_tf.items()
            )
            if all_match and len(submitted_tf) >= len(expected_tf):
                return _round2(max_points), "CORRECT"
            return Decimal("0.00"), "INCORRECT"

    raise ValueError(f"Policy skoring '{scoring_policy}' tidak dikenali.")


def _compute_input_digest(
    attempt: CbtAttempt,
    submission: CbtAttemptSubmission | None,
    aqs: list[CbtAttemptQuestion],
    scoring_policy: str,
) -> str:
    payload = {
        "attempt_id": str(attempt.id),
        "scoring_policy": scoring_policy,
        "final_answers_digest": submission.final_answers_digest if submission else "",
        "questions": [
            {
                "aq_id": str(aq.id),
                "qv_id": str(aq.question_version_id),
                "points": str(aq.points),
                "position": aq.position,
            }
            for aq in aqs
        ],
    }
    return hashlib.sha256(
        json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
    ).hexdigest()


def _compute_behavior_summary(
    db: Session,
    attempt: CbtAttempt,
    aqs: list[CbtAttemptQuestion],
    duration_seconds: int,
    answered_count: int,
    unanswered_count: int,
) -> tuple[dict[str, Any], dict[str, Any]]:
    """Aggregate behavioral evidence and event quality flags (RES-010, zero clinical inference)."""
    events = list(
        db.scalars(
            select(CbtAttemptEvent)
            .where(CbtAttemptEvent.attempt_id == attempt.id)
            .order_by(CbtAttemptEvent.server_received_at.asc())
        ).all()
    )
    aq_ids = [aq.id for aq in aqs]
    rev_count = (
        int(
            db.scalar(
                select(func.count(CbtAttemptAnswerRevision.id)).where(
                    CbtAttemptAnswerRevision.attempt_question_id.in_(aq_ids)
                )
            )
            or 0
        )
        if aq_ids
        else 0
    )

    ev_type_counts: dict[str, int] = {}
    late_events_count = 0
    visited_questions: dict[str, int] = {}
    focus_lost_count = 0
    offline_count = 0
    flag_changes_count = 0

    for ev in events:
        ev_type_counts[ev.event_type] = ev_type_counts.get(ev.event_type, 0) + 1
        if ev.late:
            late_events_count += 1
        if ev.event_type == "QUESTION_VIEWED" and ev.attempt_question_id:
            k = str(ev.attempt_question_id)
            visited_questions[k] = visited_questions.get(k, 0) + 1
        elif ev.event_type in {"WINDOW_BLUR", "VISIBILITY_HIDDEN"}:
            focus_lost_count += 1
        elif ev.event_type == "OFFLINE_DETECTED":
            offline_count += 1
        elif ev.event_type == "FLAG_CHANGED":
            flag_changes_count += 1

    revisit_count = sum(max(0, c - 1) for c in visited_questions.values())
    total_q = max(1, len(aqs))
    avg_sec_per_q = round(duration_seconds / total_q, 1)

    has_view_events = ev_type_counts.get("QUESTION_VIEWED", 0) > 0
    incomplete_event_log = (len(events) < 2) or (answered_count > 0 and not has_view_events)

    summary = {
        "total_events": len(events),
        "answer_revisions": rev_count,
        "flag_changes": flag_changes_count,
        "question_revisits": revisit_count,
        "focus_switches": focus_lost_count,
        "offline_interruptions": offline_count,
        "estimated_avg_seconds_per_question": avg_sec_per_q,
        "answered_count": answered_count,
        "unanswered_count": unanswered_count,
    }
    quality_flags = {
        "event_log_incomplete": incomplete_event_log,
        "missing_navigation_events": not has_view_events,
        "late_events_count": late_events_count,
        "auto_submitted": attempt.state == "AUTO_SUBMITTED",
        "score_reliability": "VERIFIED_FROM_ANSWERS",
    }
    return summary, quality_flags


def score_cbt_attempt(
    db: Session,
    attempt_id: UUID,
    *,
    scoring_policy: str | None = None,
    force_new_version: bool = False,
) -> AttemptResult:
    """Idempotently compute and persist a versioned deterministic AttemptResult for a finalized CBT attempt."""
    attempt = db.scalar(
        select(CbtAttempt).where(CbtAttempt.id == attempt_id).with_for_update()
    )
    if not attempt:
        raise ValueError("Sesi ujian tidak ditemukan.")
    if attempt.state not in {"SUBMITTED", "AUTO_SUBMITTED"}:
        raise ValueError("Hanya sesi ujian yang sudah dikirim yang dapat dinilai.")

    pv = db.get(TryoutPackageVersion, attempt.package_version_id)
    policy = (scoring_policy or (pv.scoring_policy if pv else "EXACT_MATCH_V1") or "EXACT_MATCH_V1").upper()
    if policy not in SUPPORTED_POLICIES:
        policy = "EXACT_MATCH_V1"

    submission = db.scalar(
        select(CbtAttemptSubmission).where(CbtAttemptSubmission.attempt_id == attempt.id)
    )
    aqs = list(
        db.scalars(
            select(CbtAttemptQuestion)
            .where(CbtAttemptQuestion.attempt_id == attempt.id)
            .order_by(CbtAttemptQuestion.position.asc())
        ).all()
    )

    input_digest = _compute_input_digest(attempt, submission, aqs, policy)

    # RES-005: Idempotent retry returns existing READY current result for identical input_digest
    if not force_new_version:
        existing_ready = db.scalar(
            select(AttemptResult).where(
                AttemptResult.attempt_id == attempt.id,
                AttemptResult.is_current.is_(True),
                AttemptResult.state == "READY",
                AttemptResult.input_digest == input_digest,
            )
        )
        if existing_ready:
            attempt.scoring_status = "COMPLETE"
            return existing_ready

    now = _utcnow()
    max_ver = int(
        db.scalar(
            select(func.coalesce(func.max(AttemptResult.result_version), 0)).where(
                AttemptResult.attempt_id == attempt.id
            )
        )
        or 0
    )
    next_ver = max_ver + 1

    # Server duration clamped to deadline (RES-001)
    effective_submit = attempt.submitted_at or now
    clamped_end = min(effective_submit, attempt.deadline_at) if attempt.deadline_at else effective_submit
    duration_seconds = max(0, int((clamped_end - attempt.started_at).total_seconds()))

    if not aqs:
        return _record_failed_result(
            db,
            attempt=attempt,
            result_version=next_ver,
            scoring_policy=policy,
            input_digest=input_digest,
            duration_seconds=duration_seconds,
            error_message="Snapshot butir soal kosong; penilaian tidak dapat dijalankan.",
        )

    aq_ids = [aq.id for aq in aqs]
    ans_map = {
        a.attempt_question_id: a
        for a in db.scalars(
            select(CbtAttemptAnswer).where(CbtAttemptAnswer.attempt_question_id.in_(aq_ids))
        ).all()
    }

    qv_ids = list({aq.question_version_id for aq in aqs})
    qv_map = {
        qv.id: qv
        for qv in db.scalars(
            select(QuestionVersion).where(QuestionVersion.id.in_(qv_ids))
        ).all()
    }
    key_map = {
        qk.question_version_id: qk
        for qk in db.scalars(
            select(QuestionKey).where(QuestionKey.question_version_id.in_(qv_ids))
        ).all()
    }
    opts_by_qv: dict[UUID, list[QuestionOption]] = {}
    for opt in db.scalars(
        select(QuestionOption)
        .where(QuestionOption.question_version_id.in_(qv_ids))
        .order_by(QuestionOption.position.asc())
    ).all():
        opts_by_qv.setdefault(opt.question_version_id, []).append(opt)

    comp_ids = list({qv.competency_id for qv in qv_map.values() if qv.competency_id})
    comp_map = (
        {c.id: c for c in db.scalars(select(Competency).where(Competency.id.in_(comp_ids))).all()}
        if comp_ids
        else {}
    )
    topic_ids = list({qv.topic_id for qv in qv_map.values() if qv.topic_id})
    topic_map = (
        {t.id: t for t in db.scalars(select(Topic).where(Topic.id.in_(topic_ids))).all()}
        if topic_ids
        else {}
    )

    total_earned = Decimal("0.00")
    total_max = Decimal("0.00")
    correct_count = 0
    incorrect_count = 0
    unanswered_count = 0
    partial_count = 0

    item_records: list[dict[str, Any]] = []
    # (dimension, dimension_id) -> agg dict
    breakdowns: dict[tuple[str, str], dict[str, Any]] = {}

    def _accum(
        dimension: str,
        dim_id: str,
        label: str,
        earned: Decimal,
        max_p: Decimal,
        is_correct: bool,
        meta: dict[str, Any] | None = None,
    ) -> None:
        key = (dimension, dim_id)
        slot = breakdowns.get(key)
        if not slot:
            slot = {
                "dimension": dimension,
                "dimension_id": dim_id,
                "label_snapshot": label,
                "meta_snapshot": meta or {},
                "question_count": 0,
                "correct_count": 0,
                "earned_points": Decimal("0.00"),
                "max_points": Decimal("0.00"),
            }
            breakdowns[key] = slot
        slot["question_count"] += 1
        if is_correct:
            slot["correct_count"] += 1
        slot["earned_points"] += earned
        slot["max_points"] += max_p

    try:
        for aq in aqs:
            qv = qv_map.get(aq.question_version_id)
            qkey = key_map.get(aq.question_version_id)
            opts = opts_by_qv.get(aq.question_version_id, [])
            if not qv or not qkey or not opts:
                raise ValueError(
                    f"Data versi soal atau kunci jawaban untuk nomor {aq.position} tidak lengkap."
                )

            max_p = Decimal(str(aq.points))
            if max_p <= 0:
                raise ValueError(f"Bobot poin soal nomor {aq.position} tidak valid.")

            expected_ids, expected_tf = _extract_expected_option_ids(qv.question_type, opts, qkey)
            ans = ans_map.get(aq.id)
            ans_spec = ans.answer_spec if ans else None
            ans_rev = ans.revision_no if ans else 0

            earned, outcome = _evaluate_item(
                qv.question_type,
                max_p,
                ans_spec,
                expected_ids,
                expected_tf,
                policy,
            )

            total_earned += earned
            total_max += max_p
            is_corr = outcome == "CORRECT"
            if outcome == "CORRECT":
                correct_count += 1
            elif outcome == "INCORRECT":
                incorrect_count += 1
            elif outcome == "UNANSWERED":
                unanswered_count += 1
            else:
                partial_count += 1

            item_records.append(
                {
                    "attempt_question_id": aq.id,
                    "earned_points": earned,
                    "max_points": max_p,
                    "outcome": outcome,
                    "answer_revision_no": ans_rev,
                }
            )

            # Dimension 1: SUBJECT
            _accum(
                "SUBJECT",
                aq.subject_id,
                aq.subject_name,
                earned,
                max_p,
                is_corr,
                {"subject_id": aq.subject_id},
            )
            # Dimension 2: COMPETENCY
            comp = comp_map.get(qv.competency_id)
            comp_label = comp.name if comp else "Kompetensi Umum"
            _accum(
                "COMPETENCY",
                str(qv.competency_id),
                comp_label,
                earned,
                max_p,
                is_corr,
                {
                    "subject_id": aq.subject_id,
                    "subject_name": aq.subject_name,
                    "competency_code": comp.code if comp else "",
                },
            )
            # Dimension 3: TOPIC (if present)
            if qv.topic_id and qv.topic_id in topic_map:
                tp = topic_map[qv.topic_id]
                _accum(
                    "TOPIC",
                    str(tp.id),
                    tp.name,
                    earned,
                    max_p,
                    is_corr,
                    {"subject_id": aq.subject_id, "subject_name": aq.subject_name},
                )
            # Dimension 4: FORMAT
            _accum(
                "FORMAT",
                qv.question_type,
                FORMAT_LABELS.get(qv.question_type, qv.question_type),
                earned,
                max_p,
                is_corr,
            )
            # Dimension 5: DIFFICULTY
            _accum(
                "DIFFICULTY",
                qv.difficulty,
                DIFFICULTY_LABELS.get(qv.difficulty, qv.difficulty),
                earned,
                max_p,
                is_corr,
            )

        if total_max <= 0:
            raise ValueError("Total poin maksimum tidak valid (<= 0).")

        final_score = _round2((Decimal("100") * total_earned) / total_max)
        predicate = compute_internal_predicate(final_score)
    except Exception as exc:
        # RES-006: Never convert a scoring failure into score 0!
        return _record_failed_result(
            db,
            attempt=attempt,
            result_version=next_ver,
            scoring_policy=policy,
            input_digest=input_digest,
            duration_seconds=duration_seconds,
            error_message=str(exc),
        )

    # Atomically supersede any previous current result
    prev_results = list(
        db.scalars(
            select(AttemptResult).where(
                AttemptResult.attempt_id == attempt.id,
                AttemptResult.is_current.is_(True),
            )
        ).all()
    )
    for pr in prev_results:
        pr.is_current = False
        if pr.state == "READY":
            pr.state = "SUPERSEDED"
    db.flush()

    result = AttemptResult(
        attempt_id=attempt.id,
        result_version=next_ver,
        scoring_policy=policy,
        state="READY",
        earned_points=_round2(total_earned),
        max_points=_round2(total_max),
        score=final_score,
        predicate=predicate,
        correct_count=correct_count,
        incorrect_count=incorrect_count,
        unanswered_count=unanswered_count,
        partial_count=partial_count,
        duration_seconds=duration_seconds,
        submitted_at=effective_submit,
        scored_at=now,
        input_digest=input_digest,
        is_current=True,
        error_message=None,
    )
    db.add(result)
    db.flush()

    for rec in item_records:
        db.add(ResultQuestionItem(result_id=result.id, **rec))

    for slot in breakdowns.values():
        b_max = slot["max_points"]
        b_score = _round2((Decimal("100") * slot["earned_points"]) / b_max) if b_max > 0 else Decimal("0.00")
        db.add(
            ResultBreakdown(
                result_id=result.id,
                dimension=slot["dimension"],
                dimension_id=slot["dimension_id"],
                label_snapshot=slot["label_snapshot"],
                meta_snapshot=slot["meta_snapshot"],
                question_count=slot["question_count"],
                correct_count=slot["correct_count"],
                earned_points=_round2(slot["earned_points"]),
                max_points=_round2(b_max),
                score=b_score,
            )
        )

    beh_summary, quality_flags = _compute_behavior_summary(
        db,
        attempt=attempt,
        aqs=aqs,
        duration_seconds=duration_seconds,
        answered_count=correct_count + incorrect_count + partial_count,
        unanswered_count=unanswered_count,
    )
    db.add(
        AttemptBehaviorSummary(
            result_id=result.id,
            metrics_version="BEHAVIOR_V1",
            summary=beh_summary,
            quality_flags=quality_flags,
        )
    )

    attempt.scoring_status = "COMPLETE"
    db.flush()
    return result


def _record_failed_result(
    db: Session,
    *,
    attempt: CbtAttempt,
    result_version: int,
    scoring_policy: str,
    input_digest: str,
    duration_seconds: int,
    error_message: str,
) -> AttemptResult:
    """Persist FAILED result state without exposing a bogus 0 score (RES-006)."""
    res = AttemptResult(
        attempt_id=attempt.id,
        result_version=result_version,
        scoring_policy=scoring_policy,
        state="FAILED",
        earned_points=Decimal("0.00"),
        max_points=Decimal("1.00"),
        score=Decimal("0.00"),
        predicate="Belum Dinilai",
        correct_count=0,
        incorrect_count=0,
        unanswered_count=0,
        partial_count=0,
        duration_seconds=duration_seconds,
        submitted_at=attempt.submitted_at,
        scored_at=None,
        input_digest=input_digest,
        is_current=False,
        error_message=error_message[:500],
    )
    db.add(res)
    attempt.scoring_status = "FAILED"
    db.flush()
    return res


def build_pseudonymous_gc10_event(
    result: AttemptResult,
    student_id: UUID,
    breakdowns: list[ResultBreakdown],
    behavior: AttemptBehaviorSummary | None,
) -> dict[str, Any]:
    """Structured GC-10 handoff payload (strictly pseudonymous — ZERO PII!)."""
    learner_ref = hashlib.sha256(f"gc-learner:{student_id}".encode("utf-8")).hexdigest()[:24]
    return {
        "event": "result_ready",
        "result_id": str(result.id),
        "result_version": result.result_version,
        "scoring_policy": result.scoring_policy,
        "pseudonymous_learner_ref": f"lrn_{learner_ref}",
        "score": float(result.score),
        "earned_points": float(result.earned_points),
        "max_points": float(result.max_points),
        "counts": {
            "correct": result.correct_count,
            "incorrect": result.incorrect_count,
            "unanswered": result.unanswered_count,
        },
        "duration_seconds": result.duration_seconds,
        "subject_breakdowns": [
            {
                "subject_id": b.dimension_id,
                "label": b.label_snapshot,
                "question_count": b.question_count,
                "score": float(b.score),
                "limited_data": b.question_count < 3,
            }
            for b in breakdowns
            if b.dimension == "SUBJECT"
        ],
        "competency_breakdowns": [
            {
                "competency_id": b.dimension_id,
                "label": b.label_snapshot,
                "question_count": b.question_count,
                "score": float(b.score),
                "limited_data": b.question_count < 3,
            }
            for b in breakdowns
            if b.dimension == "COMPETENCY"
        ],
        "behavior_evidence": behavior.summary if behavior else {},
        "quality_flags": behavior.quality_flags if behavior else {},
    }
