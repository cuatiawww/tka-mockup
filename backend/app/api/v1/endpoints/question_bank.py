"""GC-05 Bank Soal FastAPI endpoints: Versioned CRUD, Review Workflow, Publish/Archive & Bulk Import."""

from __future__ import annotations

import csv
import hashlib
import io
import json
import re
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from app.api.v1.deps import AuthBundle, get_full_scope_bundle
from app.db.session import get_db
from app.models.academic import Subject
from app.models.integration import SubjectCodeAlias
from app.models.master_data import GradeSubject
from app.models.question_bank import (
    Competency,
    QuestionBankItem,
    QuestionImportBatch,
    QuestionImportRow,
    QuestionKey,
    QuestionOption,
    QuestionReview,
    QuestionVersion,
    Topic,
)
from app.models.registration import AuditLog, Grade, Level
from app.models.user import User

router = APIRouter(tags=["question-bank"])


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _req_id(request: Request) -> str:
    return request.headers.get("X-Request-Id") or str(uuid4())


def _require_qb_author(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN", "GURU", "TEACHER"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Anda tidak memiliki akses ke Bank Soal.",
    )


def _require_qb_publisher(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Hanya Super Admin / Publisher yang dapat mempublikasikan atau mengarsipkan soal.",
    )


# ---------------------------------------------------------------------------
# HTML Sanitizer & Plain Text Helper
# ---------------------------------------------------------------------------

_SCRIPT_STYLE_RE = re.compile(r"<\s*(script|style|iframe|object|embed)[^>]*>.*?<\s*/\s*\1\s*>", re.I | re.S)
_EVENT_ATTR_RE = re.compile(r"\s+on[a-z]+\s*=\s*(\"[^\"]*\"|'[^']*'|[^\s>]+)", re.I)
_JS_URI_RE = re.compile(r"javascript\s*:", re.I)
_TAG_RE = re.compile(r"<[^>]+>")


def sanitize_rich_html(raw: str | None) -> str:
    if not raw:
        return ""
    cleaned = _SCRIPT_STYLE_RE.sub("", raw)
    cleaned = _EVENT_ATTR_RE.sub("", cleaned)
    cleaned = _JS_URI_RE.sub("", cleaned)
    return cleaned.strip()


def html_to_plain_text(raw: str | None) -> str:
    if not raw:
        return ""
    no_tags = _TAG_RE.sub(" ", raw)
    no_tags = (
        no_tags.replace("&nbsp;", " ")
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", '"')
    )
    return re.sub(r"\s+", " ", no_tags).strip()


def compute_content_hash(stem_text: str, option_texts: list[str], question_type: str) -> str:
    norm = json.dumps(
        {
            "type": question_type,
            "stem": stem_text.lower().strip(),
            "options": [o.lower().strip() for o in option_texts],
        },
        sort_keys=True,
        ensure_ascii=False,
    )
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


def generate_next_question_code(db: Session) -> str:
    total = int(db.scalar(select(func.count(QuestionBankItem.id))) or 0)
    seq = total + 1
    while True:
        candidate = f"GC-Q-{seq:06d}"
        if not db.scalar(select(QuestionBankItem.id).where(QuestionBankItem.code == candidate)):
            return candidate
        seq += 1


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------


class OptionIn(BaseModel):
    position: int = Field(ge=1, le=6)
    label: str = Field(min_length=1, max_length=8)
    content_html: str = Field(min_length=1)
    image_url: str | None = None
    is_correct: bool = False  # used for SINGLE_CHOICE, MULTIPLE_CHOICE, and TRUE_FALSE_GROUP (True/False)


class QuestionSaveIn(BaseModel):
    level_id: UUID
    grade_id: UUID
    subject_id: str = Field(min_length=1, max_length=64)
    competency_id: UUID
    topic_id: UUID | None = None
    question_type: Literal["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE_GROUP"] = "SINGLE_CHOICE"
    difficulty: Literal["EASY", "MEDIUM", "HARD"] = "MEDIUM"
    stimulus_html: str | None = None
    stem_html: str = Field(min_length=1)
    explanation_html: str | None = None
    points: float = Field(default=1.0, gt=0)
    image_url: str | None = None
    image_alt: str | None = None
    source_type: Literal["ORIGINAL", "LICENSED", "PUBLIC_DOMAIN", "UNKNOWN"] = "ORIGINAL"
    source_ref: str | None = None
    rights_note: str | None = None
    tags: list[str] = Field(default_factory=list)
    options: list[OptionIn] = Field(default_factory=list)
    revision_no: int | None = None
    submit_for_review: bool = False


class ReviewDecisionIn(BaseModel):
    decision: Literal["APPROVE", "REQUEST_CHANGES"]
    note: str | None = Field(default=None, max_length=1000)


class ArchiveIn(BaseModel):
    reason: str = Field(default="Diarsipkan oleh pengelola Bank Soal", min_length=3, max_length=500)


class QuestionImportIn(BaseModel):
    filename: str = Field(default="impor-soal.csv", max_length=200)
    rows: list[dict[str, Any]] = Field(min_length=1, max_length=500)


# ---------------------------------------------------------------------------
# Validation & Serialization Helpers
# ---------------------------------------------------------------------------


def _validate_classification(
    db: Session,
    *,
    level_id: UUID,
    grade_id: UUID,
    subject_id: str,
    competency_id: UUID,
    topic_id: UUID | None,
) -> tuple[Level, Grade, Subject, Competency, Topic | None]:
    lv = db.get(Level, level_id)
    gr = db.get(Grade, grade_id)
    subj = db.get(Subject, subject_id)
    comp = db.get(Competency, competency_id)
    if not lv or not gr or gr.level_id != lv.id:
        raise HTTPException(status_code=422, detail="Pasangan jenjang dan kelas tidak cocok.")
    if not subj:
        raise HTTPException(status_code=422, detail="Mata pelajaran tidak ditemukan.")
    if not comp or comp.subject_id != subj.id or comp.level_id != lv.id:
        raise HTTPException(
            status_code=422,
            detail="Kompetensi harus sesuai dengan mata pelajaran dan jenjang yang dipilih.",
        )
    top: Topic | None = None
    if topic_id:
        top = db.get(Topic, topic_id)
        if not top or top.competency_id != comp.id:
            raise HTTPException(status_code=422, detail="Topik tidak sesuai dengan kompetensi.")
    return lv, gr, subj, comp, top


def _validate_for_submission(
    ver: QuestionVersion,
    options: list[QuestionOption],
    key: QuestionKey | None,
) -> list[str]:
    errs: list[str] = []
    if len(ver.stem_text.strip()) < 5:
        errs.append("Pertanyaan minimal 5 karakter.")
    if not html_to_plain_text(ver.explanation_html):
        errs.append("Pembahasan wajib diisi sebelum diajukan review.")
    if ver.source_type == "UNKNOWN":
        errs.append("Status hak pakai tidak boleh 'Belum Diketahui' saat diajukan review.")
    if ver.image_url and not (ver.image_alt and ver.image_alt.strip()):
        errs.append("Teks alternatif (Alt Text) wajib diisi untuk gambar soal.")

    norm_opts = [o.content_text.lower().strip() for o in options]
    if ver.question_type in {"SINGLE_CHOICE", "MULTIPLE_CHOICE"}:
        if len(options) < 3 or len(options) > 5:
            errs.append("Pilihan jawaban harus berjumlah 3 sampai 5 opsi.")
        if len(set(norm_opts)) != len(norm_opts):
            errs.append("Isi pilihan jawaban tidak boleh duplikat.")
        correct_ids = (key.answer_spec or {}).get("correct_option_ids", []) if key else []
        if ver.question_type == "SINGLE_CHOICE" and len(correct_ids) != 1:
            errs.append("Pilihan ganda tunggal harus memiliki tepat 1 jawaban benar.")
        if ver.question_type == "MULTIPLE_CHOICE" and len(correct_ids) < 1:
            errs.append("Pilihan ganda kompleks harus memiliki minimal 1 jawaban benar.")
    elif ver.question_type == "TRUE_FALSE_GROUP":
        if len(options) < 2 or len(options) > 5:
            errs.append("Soal Benar/Salah harus memiliki 2 sampai 5 pernyataan.")
        tf_map = (key.answer_spec or {}).get("statement_truth", {}) if key else {}
        if len(tf_map) != len(options):
            errs.append("Setiap pernyataan Benar/Salah harus memiliki kunci jawaban.")
    return errs


def _save_options_and_key(
    db: Session,
    ver: QuestionVersion,
    options_in: list[OptionIn],
) -> tuple[list[QuestionOption], QuestionKey]:
    db.execute(delete(QuestionOption).where(QuestionOption.question_version_id == ver.id))
    db.execute(delete(QuestionKey).where(QuestionKey.question_version_id == ver.id))
    db.flush()

    created_opts: list[QuestionOption] = []
    correct_ids: list[str] = []
    tf_map: dict[str, bool] = {}

    for idx, opt_in in enumerate(sorted(options_in, key=lambda o: o.position), start=1):
        clean_html = sanitize_rich_html(opt_in.content_html)
        plain = html_to_plain_text(clean_html)
        opt = QuestionOption(
            question_version_id=ver.id,
            position=idx,
            label=opt_in.label.strip().upper()[:8],
            content_html=clean_html,
            content_text=plain,
            image_url=opt_in.image_url,
        )
        db.add(opt)
        db.flush()
        created_opts.append(opt)
        if ver.question_type == "TRUE_FALSE_GROUP":
            tf_map[str(opt.id)] = bool(opt_in.is_correct)
        elif opt_in.is_correct:
            correct_ids.append(str(opt.id))

    answer_spec: dict[str, Any] = (
        {"statement_truth": tf_map}
        if ver.question_type == "TRUE_FALSE_GROUP"
        else {"correct_option_ids": correct_ids}
    )
    qkey = QuestionKey(
        question_version_id=ver.id,
        scoring_mode="EXACT_MATCH",
        answer_spec=answer_spec,
    )
    db.add(qkey)
    db.flush()
    return created_opts, qkey


def _serialize_version_detail(
    db: Session,
    q: QuestionBankItem,
    ver: QuestionVersion,
    include_versions: bool = False,
) -> dict[str, Any]:
    lv = db.get(Level, ver.level_id)
    gr = db.get(Grade, ver.grade_id)
    subj = db.get(Subject, ver.subject_id)
    comp = db.get(Competency, ver.competency_id)
    top = db.get(Topic, ver.topic_id) if ver.topic_id else None
    author = db.get(User, ver.author_id)

    opts = list(
        db.scalars(
            select(QuestionOption)
            .where(QuestionOption.question_version_id == ver.id)
            .order_by(QuestionOption.position.asc())
        ).all()
    )
    qkey = db.get(QuestionKey, ver.id)
    correct_ids = set((qkey.answer_spec or {}).get("correct_option_ids", [])) if qkey else set()
    tf_map = (qkey.answer_spec or {}).get("statement_truth", {}) if qkey else {}

    reviews = list(
        db.scalars(
            select(QuestionReview)
            .where(QuestionReview.question_version_id == ver.id)
            .order_by(QuestionReview.created_at.desc())
        ).all()
    )
    reviewer_map = {
        u.id: u.name
        for u in db.scalars(
            select(User).where(User.id.in_([r.reviewer_id for r in reviews] or [ver.author_id]))
        ).all()
    }

    payload: dict[str, Any] = {
        "question_id": str(q.id),
        "version_id": str(ver.id),
        "code": q.code,
        "version_no": ver.version_no,
        "revision_no": ver.revision_no,
        "status": ver.status,
        "level_id": str(ver.level_id),
        "level_code": lv.code if lv else "",
        "level_name": lv.name if lv else "",
        "grade_id": str(ver.grade_id),
        "grade_no": gr.grade_no if gr else 0,
        "grade_name": gr.name if gr else "",
        "subject_id": ver.subject_id,
        "subject_code": subj.code if subj else "",
        "subject_name": subj.name if subj else "",
        "competency_id": str(ver.competency_id),
        "competency_code": comp.code if comp else "",
        "competency_name": comp.name if comp else "",
        "topic_id": str(ver.topic_id) if ver.topic_id else None,
        "topic_name": top.name if top else None,
        "question_type": ver.question_type,
        "difficulty": ver.difficulty,
        "stimulus_html": ver.stimulus_html,
        "stem_html": ver.stem_html,
        "stem_text": ver.stem_text,
        "explanation_html": ver.explanation_html,
        "points": float(ver.points),
        "image_url": ver.image_url,
        "image_alt": ver.image_alt,
        "source_type": ver.source_type,
        "source_ref": ver.source_ref,
        "rights_note": ver.rights_note,
        "tags": ver.tags or [],
        "author_id": str(ver.author_id),
        "author_name": author.name if author else "Tim Konten",
        "submitted_at": ver.submitted_at.isoformat() if ver.submitted_at else None,
        "published_at": ver.published_at.isoformat() if ver.published_at else None,
        "archived_reason": ver.archived_reason,
        "created_at": ver.created_at.isoformat(),
        "updated_at": ver.updated_at.isoformat(),
        "options": [
            {
                "id": str(o.id),
                "position": o.position,
                "label": o.label,
                "content_html": o.content_html,
                "content_text": o.content_text,
                "image_url": o.image_url,
                "is_correct": (
                    bool(tf_map.get(str(o.id), False))
                    if ver.question_type == "TRUE_FALSE_GROUP"
                    else str(o.id) in correct_ids
                ),
            }
            for o in opts
        ],
        "reviews": [
            {
                "id": str(r.id),
                "decision": r.decision,
                "note": r.note,
                "reviewer_name": reviewer_map.get(r.reviewer_id, "Reviewer"),
                "created_at": r.created_at.isoformat(),
            }
            for r in reviews
        ],
    }

    if include_versions:
        all_vers = list(
            db.scalars(
                select(QuestionVersion)
                .where(QuestionVersion.question_id == q.id)
                .order_by(QuestionVersion.version_no.desc())
            ).all()
        )
        payload["versions"] = [
            {
                "version_id": str(v.id),
                "version_no": v.version_no,
                "status": v.status,
                "updated_at": v.updated_at.isoformat(),
                "published_at": v.published_at.isoformat() if v.published_at else None,
            }
            for v in all_vers
        ]
    return payload


# ---------------------------------------------------------------------------
# 1. Metadata Endpoint (Levels, Grades, Subjects, Competencies, Topics)
# ---------------------------------------------------------------------------


@router.get("/admin/question-bank/meta")
def get_question_bank_meta(
    _: User = Depends(_require_qb_author),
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
    grade_subjects = list(
        db.scalars(select(GradeSubject).where(GradeSubject.is_active.is_(True))).all()
    )
    competencies = list(
        db.scalars(
            select(Competency)
            .where(Competency.is_active.is_(True))
            .order_by(Competency.name.asc())
        ).all()
    )
    topics = list(
        db.scalars(select(Topic).where(Topic.is_active.is_(True)).order_by(Topic.name.asc())).all()
    )

    return {
        "levels": [
            {"id": str(lv.id), "code": lv.code, "name": lv.name} for lv in levels
        ],
        "grades": [
            {
                "id": str(g.id),
                "level_id": str(g.level_id),
                "grade_no": g.grade_no,
                "name": g.name,
            }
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
        "grade_subjects": [
            {"grade_id": str(gs.grade_id), "subject_id": gs.subject_id} for gs in grade_subjects
        ],
        "competencies": [
            {
                "id": str(c.id),
                "subject_id": c.subject_id,
                "level_id": str(c.level_id),
                "code": c.code,
                "name": c.name,
            }
            for c in competencies
        ],
        "topics": [
            {
                "id": str(t.id),
                "competency_id": str(t.competency_id),
                "code": t.code,
                "name": t.name,
            }
            for t in topics
        ],
    }


# ---------------------------------------------------------------------------
# 2. List, Detail, Create & Edit Draft
# ---------------------------------------------------------------------------


@router.get("/admin/questions")
def admin_list_questions(
    level_id: UUID | None = Query(default=None),
    grade_id: UUID | None = Query(default=None),
    subject_id: str | None = Query(default=None),
    competency_id: UUID | None = Query(default=None),
    difficulty: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    question_type: str | None = Query(default=None),
    query: str | None = Query(default=None, max_length=150),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=10, ge=1, le=50),
    mine_only: bool = Query(default=False),
    actor: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    is_admin = actor.role.upper() in {"SUPER_ADMIN", "ADMIN"}
    restrict_to_actor = mine_only or (not is_admin)

    # Latest version per logical question
    latest_sub = (
        select(
            QuestionVersion.question_id,
            func.max(QuestionVersion.version_no).label("max_ver"),
        )
        .group_by(QuestionVersion.question_id)
        .subquery()
    )

    base_join = (
        select(QuestionVersion, QuestionBankItem)
        .join(QuestionBankItem, QuestionBankItem.id == QuestionVersion.question_id)
        .join(
            latest_sub,
            (QuestionVersion.question_id == latest_sub.c.question_id)
            & (QuestionVersion.version_no == latest_sub.c.max_ver),
        )
    )
    if restrict_to_actor:
        base_join = base_join.where(QuestionBankItem.created_by == actor.id)

    # Status summary counts across visible latest versions
    status_stmt = (
        select(QuestionVersion.status)
        .join(QuestionBankItem, QuestionBankItem.id == QuestionVersion.question_id)
        .join(
            latest_sub,
            (QuestionVersion.question_id == latest_sub.c.question_id)
            & (QuestionVersion.version_no == latest_sub.c.max_ver),
        )
    )
    if restrict_to_actor:
        status_stmt = status_stmt.where(QuestionBankItem.created_by == actor.id)
    all_latest_statuses = list(db.scalars(status_stmt).all())
    summary_counts = {
        "total": len(all_latest_statuses),
        "draft": sum(1 for s in all_latest_statuses if s in {"DRAFT", "REVISION_REQUIRED"}),
        "in_review": sum(1 for s in all_latest_statuses if s == "IN_REVIEW"),
        "approved": sum(1 for s in all_latest_statuses if s == "APPROVED"),
        "published": sum(1 for s in all_latest_statuses if s == "PUBLISHED"),
        "archived": sum(1 for s in all_latest_statuses if s == "ARCHIVED"),
    }

    stmt = base_join
    if level_id:
        stmt = stmt.where(QuestionVersion.level_id == level_id)
    if grade_id:
        stmt = stmt.where(QuestionVersion.grade_id == grade_id)
    if subject_id:
        stmt = stmt.where(QuestionVersion.subject_id == subject_id)
    if competency_id:
        stmt = stmt.where(QuestionVersion.competency_id == competency_id)
    if difficulty in {"EASY", "MEDIUM", "HARD"}:
        stmt = stmt.where(QuestionVersion.difficulty == difficulty)
    if question_type in {"SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE_GROUP"}:
        stmt = stmt.where(QuestionVersion.question_type == question_type)
    if status_filter:
        if status_filter == "DRAFT_GROUP":
            stmt = stmt.where(QuestionVersion.status.in_(["DRAFT", "REVISION_REQUIRED"]))
        else:
            stmt = stmt.where(QuestionVersion.status == status_filter)
    if query and query.strip():
        pat = f"%{query.strip()}%"
        stmt = stmt.where(
            or_(
                QuestionBankItem.code.ilike(pat),
                QuestionVersion.stem_text.ilike(pat),
            )
        )

    total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
    rows = list(
        db.execute(
            stmt.order_by(QuestionVersion.updated_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        ).all()
    )

    items = [_serialize_version_detail(db, q_item, q_ver) for q_ver, q_item in rows]
    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
        "summary": summary_counts,
    }


@router.get("/admin/questions/{question_id}")
def admin_get_question(
    question_id: UUID,
    version_id: UUID | None = Query(default=None),
    _: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    q = db.get(QuestionBankItem, question_id)
    if not q:
        raise HTTPException(status_code=404, detail="Soal tidak ditemukan.")
    if version_id:
        ver = db.get(QuestionVersion, version_id)
        if not ver or ver.question_id != q.id:
            raise HTTPException(status_code=404, detail="Versi soal tidak ditemukan.")
    else:
        ver = db.scalar(
            select(QuestionVersion)
            .where(QuestionVersion.question_id == q.id)
            .order_by(QuestionVersion.version_no.desc())
            .limit(1)
        )
    if not ver:
        raise HTTPException(status_code=404, detail="Versi soal tidak ditemukan.")
    return _serialize_version_detail(db, q, ver, include_versions=True)


@router.get("/admin/questions/{question_id}/versions")
def admin_get_question_versions(
    question_id: UUID,
    _: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    q = db.get(QuestionBankItem, question_id)
    if not q:
        raise HTTPException(status_code=404, detail="Soal tidak ditemukan.")
    vers = list(
        db.scalars(
            select(QuestionVersion)
            .where(QuestionVersion.question_id == q.id)
            .order_by(QuestionVersion.version_no.desc())
        ).all()
    )
    return [_serialize_version_detail(db, q, v) for v in vers]


@router.post("/admin/questions", status_code=status.HTTP_201_CREATED)
def admin_create_question(
    payload: QuestionSaveIn,
    request: Request,
    actor: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    _validate_classification(
        db,
        level_id=payload.level_id,
        grade_id=payload.grade_id,
        subject_id=payload.subject_id,
        competency_id=payload.competency_id,
        topic_id=payload.topic_id,
    )

    stem_html = sanitize_rich_html(payload.stem_html)
    stem_text = html_to_plain_text(stem_html)
    if not stem_text:
        raise HTTPException(status_code=422, detail="Pertanyaan wajib diisi.")

    q_item = QuestionBankItem(
        code=generate_next_question_code(db),
        created_by=actor.id,
    )
    db.add(q_item)
    db.flush()

    ver = QuestionVersion(
        question_id=q_item.id,
        version_no=1,
        revision_no=1,
        status="DRAFT",
        level_id=payload.level_id,
        grade_id=payload.grade_id,
        subject_id=payload.subject_id,
        competency_id=payload.competency_id,
        topic_id=payload.topic_id,
        question_type=payload.question_type,
        difficulty=payload.difficulty,
        stimulus_html=sanitize_rich_html(payload.stimulus_html) or None,
        stem_html=stem_html,
        stem_text=stem_text,
        explanation_html=sanitize_rich_html(payload.explanation_html) or None,
        points=Decimal(str(round(payload.points, 2))),
        image_url=payload.image_url,
        image_alt=payload.image_alt.strip() if payload.image_alt else None,
        source_type=payload.source_type,
        source_ref=payload.source_ref.strip() if payload.source_ref else None,
        rights_note=payload.rights_note.strip() if payload.rights_note else None,
        tags=[t.strip() for t in payload.tags if t.strip()][:10],
        author_id=actor.id,
    )
    db.add(ver)
    db.flush()

    opts, qkey = _save_options_and_key(db, ver, payload.options)
    ver.content_hash = compute_content_hash(
        ver.stem_text, [o.content_text for o in opts], ver.question_type
    )

    if payload.submit_for_review:
        errs = _validate_for_submission(ver, opts, qkey)
        if errs:
            db.rollback()
            raise HTTPException(status_code=422, detail=" ".join(errs))
        ver.status = "IN_REVIEW"
        ver.submitted_at = _utcnow()

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="QB_QUESTION_CREATED",
            object_type="question_version",
            object_id=ver.id,
            request_id=_req_id(request),
            event_metadata={"code": q_item.code, "status": ver.status},
        )
    )
    db.commit()
    return _serialize_version_detail(db, q_item, ver, include_versions=True)


@router.patch("/admin/question-versions/{version_id}")
def admin_update_question_version(
    version_id: UUID,
    payload: QuestionSaveIn,
    request: Request,
    actor: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ver = db.get(QuestionVersion, version_id)
    if not ver:
        raise HTTPException(status_code=404, detail="Versi soal tidak ditemukan.")
    if ver.status not in {"DRAFT", "REVISION_REQUIRED"}:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Hanya soal berstatus Draft atau Perlu Revisi yang dapat disunting langsung. Buat versi baru untuk merevisi soal ini.",
        )
    if payload.revision_no is not None and payload.revision_no != ver.revision_no:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Draft ini telah diubah di sesi lain. Muat ulang halaman sebelum menyimpan.",
        )

    _validate_classification(
        db,
        level_id=payload.level_id,
        grade_id=payload.grade_id,
        subject_id=payload.subject_id,
        competency_id=payload.competency_id,
        topic_id=payload.topic_id,
    )

    stem_html = sanitize_rich_html(payload.stem_html)
    stem_text = html_to_plain_text(stem_html)
    if not stem_text:
        raise HTTPException(status_code=422, detail="Pertanyaan wajib diisi.")

    ver.level_id = payload.level_id
    ver.grade_id = payload.grade_id
    ver.subject_id = payload.subject_id
    ver.competency_id = payload.competency_id
    ver.topic_id = payload.topic_id
    ver.question_type = payload.question_type
    ver.difficulty = payload.difficulty
    ver.stimulus_html = sanitize_rich_html(payload.stimulus_html) or None
    ver.stem_html = stem_html
    ver.stem_text = stem_text
    ver.explanation_html = sanitize_rich_html(payload.explanation_html) or None
    ver.points = Decimal(str(round(payload.points, 2)))
    ver.image_url = payload.image_url
    ver.image_alt = payload.image_alt.strip() if payload.image_alt else None
    ver.source_type = payload.source_type
    ver.source_ref = payload.source_ref.strip() if payload.source_ref else None
    ver.rights_note = payload.rights_note.strip() if payload.rights_note else None
    ver.tags = [t.strip() for t in payload.tags if t.strip()][:10]
    ver.status = "DRAFT"
    ver.revision_no += 1

    opts, qkey = _save_options_and_key(db, ver, payload.options)
    ver.content_hash = compute_content_hash(
        ver.stem_text, [o.content_text for o in opts], ver.question_type
    )

    if payload.submit_for_review:
        errs = _validate_for_submission(ver, opts, qkey)
        if errs:
            db.rollback()
            raise HTTPException(status_code=422, detail=" ".join(errs))
        ver.status = "IN_REVIEW"
        ver.submitted_at = _utcnow()

    q_item = db.get(QuestionBankItem, ver.question_id)
    assert q_item is not None
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="QB_VERSION_UPDATED",
            object_type="question_version",
            object_id=ver.id,
            request_id=_req_id(request),
            event_metadata={"code": q_item.code, "version_no": ver.version_no, "status": ver.status},
        )
    )
    db.commit()
    return _serialize_version_detail(db, q_item, ver, include_versions=True)


# ---------------------------------------------------------------------------
# 3. Workflow Transitions: Submit, Review, Publish, Archive, New Version
# ---------------------------------------------------------------------------


@router.post("/admin/question-versions/{version_id}/submit")
def admin_submit_question_version(
    version_id: UUID,
    request: Request,
    actor: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ver = db.get(QuestionVersion, version_id)
    if not ver:
        raise HTTPException(status_code=404, detail="Versi soal tidak ditemukan.")
    if ver.status not in {"DRAFT", "REVISION_REQUIRED"}:
        raise HTTPException(status_code=409, detail="Hanya soal Draft atau Perlu Revisi yang dapat diajukan review.")

    opts = list(
        db.scalars(
            select(QuestionOption)
            .where(QuestionOption.question_version_id == ver.id)
            .order_by(QuestionOption.position.asc())
        ).all()
    )
    qkey = db.get(QuestionKey, ver.id)
    errs = _validate_for_submission(ver, opts, qkey)
    if errs:
        raise HTTPException(status_code=422, detail=" ".join(errs))

    ver.status = "IN_REVIEW"
    ver.submitted_at = _utcnow()
    q_item = db.get(QuestionBankItem, ver.question_id)
    assert q_item is not None

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="QB_VERSION_SUBMITTED",
            object_type="question_version",
            object_id=ver.id,
            request_id=_req_id(request),
            event_metadata={"code": q_item.code, "version_no": ver.version_no},
        )
    )
    db.commit()
    return _serialize_version_detail(db, q_item, ver, include_versions=True)


@router.post("/admin/question-versions/{version_id}/review")
def admin_review_question_version(
    version_id: UUID,
    payload: ReviewDecisionIn,
    request: Request,
    actor: User = Depends(_require_qb_publisher),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ver = db.get(QuestionVersion, version_id)
    if not ver:
        raise HTTPException(status_code=404, detail="Versi soal tidak ditemukan.")
    if ver.status != "IN_REVIEW":
        raise HTTPException(
            status_code=409, detail="Soal tidak berada pada status Dalam Review."
        )
    # GC-05 QS-007: Author cannot self-approve their own version
    if ver.author_id == actor.id and payload.decision == "APPROVE":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Pembuat soal tidak dapat menyetujui versinya sendiri. Diperlukan peninjau (reviewer) lain.",
        )
    if payload.decision == "REQUEST_CHANGES" and not (payload.note and payload.note.strip()):
        raise HTTPException(
            status_code=422, detail="Catatan revisi wajib diisi saat meminta perbaikan."
        )

    db.add(
        QuestionReview(
            question_version_id=ver.id,
            reviewer_id=actor.id,
            decision=payload.decision,
            note=payload.note.strip() if payload.note else None,
        )
    )
    ver.status = "APPROVED" if payload.decision == "APPROVE" else "REVISION_REQUIRED"
    q_item = db.get(QuestionBankItem, ver.question_id)
    assert q_item is not None

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action=f"QB_VERSION_{payload.decision}",
            object_type="question_version",
            object_id=ver.id,
            request_id=_req_id(request),
            event_metadata={"code": q_item.code, "note": payload.note},
        )
    )
    db.commit()
    return _serialize_version_detail(db, q_item, ver, include_versions=True)


@router.post("/admin/question-versions/{version_id}/publish")
def admin_publish_question_version(
    version_id: UUID,
    request: Request,
    actor: User = Depends(_require_qb_publisher),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ver = db.get(QuestionVersion, version_id)
    if not ver:
        raise HTTPException(status_code=404, detail="Versi soal tidak ditemukan.")
    if ver.status == "PUBLISHED":
        q_item = db.get(QuestionBankItem, ver.question_id)
        assert q_item is not None
        return _serialize_version_detail(db, q_item, ver, include_versions=True)
    if ver.status != "APPROVED":
        raise HTTPException(
            status_code=409,
            detail="Hanya versi soal berstatus Disetujui (Approved) yang dapat dipublikasikan.",
        )

    # Atomic supersede any existing published version for this logical question
    prev_published = list(
        db.scalars(
            select(QuestionVersion).where(
                QuestionVersion.question_id == ver.question_id,
                QuestionVersion.status == "PUBLISHED",
                QuestionVersion.id != ver.id,
            )
        ).all()
    )
    for old_v in prev_published:
        old_v.status = "SUPERSEDED"
    db.flush()

    ver.status = "PUBLISHED"
    ver.published_at = _utcnow()
    q_item = db.get(QuestionBankItem, ver.question_id)
    assert q_item is not None

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="QB_VERSION_PUBLISHED",
            object_type="question_version",
            object_id=ver.id,
            request_id=_req_id(request),
            event_metadata={"code": q_item.code, "version_no": ver.version_no},
        )
    )
    db.commit()
    return _serialize_version_detail(db, q_item, ver, include_versions=True)


@router.post("/admin/question-versions/{version_id}/archive")
def admin_archive_question_version(
    version_id: UUID,
    payload: ArchiveIn,
    request: Request,
    actor: User = Depends(_require_qb_publisher),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    ver = db.get(QuestionVersion, version_id)
    if not ver:
        raise HTTPException(status_code=404, detail="Versi soal tidak ditemukan.")
    ver.status = "ARCHIVED"
    ver.archived_reason = payload.reason.strip()
    q_item = db.get(QuestionBankItem, ver.question_id)
    assert q_item is not None

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="QB_VERSION_ARCHIVED",
            object_type="question_version",
            object_id=ver.id,
            request_id=_req_id(request),
            event_metadata={"code": q_item.code, "reason": ver.archived_reason},
        )
    )
    db.commit()
    return _serialize_version_detail(db, q_item, ver, include_versions=True)


@router.post("/admin/questions/{question_id}/new-version", status_code=status.HTTP_201_CREATED)
def admin_clone_new_version(
    question_id: UUID,
    request: Request,
    actor: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    q_item = db.get(QuestionBankItem, question_id)
    if not q_item:
        raise HTTPException(status_code=404, detail="Soal tidak ditemukan.")

    latest = db.scalar(
        select(QuestionVersion)
        .where(QuestionVersion.question_id == q_item.id)
        .order_by(QuestionVersion.version_no.desc())
        .limit(1)
    )
    if not latest:
        raise HTTPException(status_code=404, detail="Versi soal tidak ditemukan.")
    if latest.status == "DRAFT":
        return _serialize_version_detail(db, q_item, latest, include_versions=True)

    new_ver = QuestionVersion(
        question_id=q_item.id,
        version_no=latest.version_no + 1,
        revision_no=1,
        status="DRAFT",
        level_id=latest.level_id,
        grade_id=latest.grade_id,
        subject_id=latest.subject_id,
        competency_id=latest.competency_id,
        topic_id=latest.topic_id,
        question_type=latest.question_type,
        difficulty=latest.difficulty,
        stimulus_html=latest.stimulus_html,
        stem_html=latest.stem_html,
        stem_text=latest.stem_text,
        explanation_html=latest.explanation_html,
        points=latest.points,
        image_url=latest.image_url,
        image_alt=latest.image_alt,
        source_type=latest.source_type,
        source_ref=latest.source_ref,
        rights_note=latest.rights_note,
        tags=list(latest.tags or []),
        content_hash=latest.content_hash,
        author_id=actor.id,
    )
    db.add(new_ver)
    db.flush()

    old_opts = list(
        db.scalars(
            select(QuestionOption)
            .where(QuestionOption.question_version_id == latest.id)
            .order_by(QuestionOption.position.asc())
        ).all()
    )
    old_key = db.get(QuestionKey, latest.id)
    old_correct = set((old_key.answer_spec or {}).get("correct_option_ids", [])) if old_key else set()
    old_tf = (old_key.answer_spec or {}).get("statement_truth", {}) if old_key else {}

    new_correct: list[str] = []
    new_tf: dict[str, bool] = {}
    for o in old_opts:
        cloned = QuestionOption(
            question_version_id=new_ver.id,
            position=o.position,
            label=o.label,
            content_html=o.content_html,
            content_text=o.content_text,
            image_url=o.image_url,
        )
        db.add(cloned)
        db.flush()
        if new_ver.question_type == "TRUE_FALSE_GROUP":
            new_tf[str(cloned.id)] = bool(old_tf.get(str(o.id), False))
        elif str(o.id) in old_correct:
            new_correct.append(str(cloned.id))

    db.add(
        QuestionKey(
            question_version_id=new_ver.id,
            scoring_mode=old_key.scoring_mode if old_key else "EXACT_MATCH",
            answer_spec=(
                {"statement_truth": new_tf}
                if new_ver.question_type == "TRUE_FALSE_GROUP"
                else {"correct_option_ids": new_correct}
            ),
        )
    )
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="QB_NEW_VERSION_CLONED",
            object_type="question_version",
            object_id=new_ver.id,
            request_id=_req_id(request),
            event_metadata={"code": q_item.code, "from_version": latest.version_no, "to_version": new_ver.version_no},
        )
    )
    db.commit()
    return _serialize_version_detail(db, q_item, new_ver, include_versions=True)


@router.get("/admin/published-question-versions")
def admin_list_published_versions(
    level_id: UUID | None = Query(default=None),
    grade_id: UUID | None = Query(default=None),
    subject_id: str | None = Query(default=None),
    competency_id: UUID | None = Query(default=None),
    difficulty: str | None = Query(default=None),
    query: str | None = Query(default=None, max_length=150),
    page: int = Query(default=1, ge=1),
    limit: int = Query(default=25, ge=1, le=100),
    _: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    stmt = (
        select(QuestionVersion, QuestionBankItem)
        .join(QuestionBankItem, QuestionBankItem.id == QuestionVersion.question_id)
        .where(QuestionVersion.status == "PUBLISHED")
    )
    if level_id:
        stmt = stmt.where(QuestionVersion.level_id == level_id)
    if grade_id:
        stmt = stmt.where(QuestionVersion.grade_id == grade_id)
    if subject_id:
        stmt = stmt.where(QuestionVersion.subject_id == subject_id)
    if competency_id:
        stmt = stmt.where(QuestionVersion.competency_id == competency_id)
    if difficulty in {"EASY", "MEDIUM", "HARD"}:
        stmt = stmt.where(QuestionVersion.difficulty == difficulty)
    if query and query.strip():
        pat = f"%{query.strip()}%"
        stmt = stmt.where(
            or_(
                QuestionBankItem.code.ilike(pat),
                QuestionVersion.stem_text.ilike(pat),
            )
        )
    total = int(db.scalar(select(func.count()).select_from(stmt.subquery())) or 0)
    rows = list(
        db.execute(
            stmt.order_by(QuestionVersion.published_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        ).all()
    )
    return {
        "items": [_serialize_version_detail(db, q, v) for v, q in rows],
        "total": total,
        "page": page,
        "limit": limit,
    }


# ---------------------------------------------------------------------------
# 4. Bulk Question Import (Template CSV, Staging Preview, Idempotent Apply)
# ---------------------------------------------------------------------------


@router.get("/admin/question-imports/template")
def download_import_template(_: User = Depends(_require_qb_author)) -> Response:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "external_ref",
            "level_code",
            "grade_no",
            "subject_code",
            "competency_code",
            "difficulty",
            "type",
            "stem",
            "option_a",
            "option_b",
            "option_c",
            "option_d",
            "option_e",
            "correct_options",
            "points",
            "explanation",
            "source_type",
            "source_ref",
            "tags",
        ]
    )
    writer.writerow(
        [
            "Q-SMP-001",
            "SMP",
            "8",
            "MTK-SMP",
            "ALG",
            "MEDIUM",
            "SINGLE_CHOICE",
            "Jika 3x + 5 = 20, berapakah nilai x?",
            "3",
            "4",
            "5",
            "6",
            "",
            "C",
            "1",
            "Kurangi kedua ruas dengan 5 sehingga 3x = 15, lalu bagi 3 maka x = 5.",
            "ORIGINAL",
            "Tim Konten Garuda Cerdas",
            "Aljabar,PLSV",
        ]
    )
    writer.writerow(
        [
            "Q-SMA-002",
            "SMA",
            "12",
            "MTK-SMA",
            "ALG",
            "EASY",
            "MULTIPLE_CHOICE",
            "Manakah di antara bilangan berikut yang merupakan solusi dari x^2 - 5x + 6 = 0?",
            "1",
            "2",
            "3",
            "4",
            "",
            "B;C",
            "2",
            "Faktorkan menjadi (x - 2)(x - 3) = 0 sehingga x = 2 atau x = 3.",
            "ORIGINAL",
            "Tim Konten Garuda Cerdas",
            "Persamaan Kuadrat",
        ]
    )
    content = "\ufeff" + buf.getvalue()
    return Response(
        content=content,
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": 'attachment; filename="template-impor-soal-garuda-cerdas.csv"'
        },
    )


@router.get("/admin/question-imports")
def admin_list_question_imports(
    _: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    batches = list(
        db.scalars(
            select(QuestionImportBatch).order_by(QuestionImportBatch.created_at.desc()).limit(20)
        ).all()
    )
    return [
        {
            "id": str(b.id),
            "filename": b.filename,
            "status": b.status,
            "summary": b.summary,
            "created_at": b.created_at.isoformat(),
        }
        for b in batches
    ]


@router.get("/admin/question-imports/{batch_id}")
def admin_get_question_import(
    batch_id: UUID,
    _: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    batch = db.get(QuestionImportBatch, batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Batch impor soal tidak ditemukan.")
    rows = list(
        db.scalars(
            select(QuestionImportRow)
            .where(QuestionImportRow.batch_id == batch.id)
            .order_by(QuestionImportRow.row_no.asc())
        ).all()
    )
    return {
        "id": str(batch.id),
        "filename": batch.filename,
        "status": batch.status,
        "summary": batch.summary,
        "created_at": batch.created_at.isoformat(),
        "rows": [
            {
                "id": str(r.id),
                "row_no": r.row_no,
                "raw_data": r.raw_data,
                "normalized_data": r.normalized_data,
                "errors": r.errors,
                "question_version_id": str(r.question_version_id) if r.question_version_id else None,
            }
            for r in rows
        ],
    }


@router.post("/admin/question-imports", status_code=status.HTTP_201_CREATED)
def admin_stage_question_import(
    payload: QuestionImportIn,
    actor: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    canonical = json.dumps(payload.rows, sort_keys=True, ensure_ascii=False).encode("utf-8")
    checksum = hashlib.sha256(canonical).hexdigest()

    existing = db.scalar(
        select(QuestionImportBatch).where(
            QuestionImportBatch.uploaded_by == actor.id,
            QuestionImportBatch.checksum == checksum,
        )
    )
    if existing:
        return admin_get_question_import(existing.id, actor, db)

    levels = {lv.code.upper(): lv for lv in db.scalars(select(Level)).all()}
    grades = {
        (g.level_id, g.grade_no): g for g in db.scalars(select(Grade)).all()
    }
    all_subjects = list(db.scalars(select(Subject)).all())
    subjects_by_id = {s.id: s for s in all_subjects}
    subjects_by_code = {s.code.upper(): s for s in all_subjects}
    alias_rows = list(db.scalars(select(SubjectCodeAlias)).all())
    subject_aliases: dict[str, Subject] = {}
    for al in alias_rows:
        target_s = subjects_by_id.get(al.subject_id)
        if target_s:
            subject_aliases[al.legacy_code.upper()] = target_s
    comps = list(db.scalars(select(Competency)).all())
    comp_by_key = {(c.subject_id, c.level_id, c.code.upper()): c for c in comps}
    comp_fallback = {(c.subject_id, c.level_id): c for c in comps}
    existing_hashes = set(
        db.scalars(select(QuestionVersion.content_hash).where(QuestionVersion.content_hash.is_not(None))).all()
    )

    batch = QuestionImportBatch(
        uploaded_by=actor.id,
        filename=payload.filename,
        checksum=checksum,
        status="VALIDATED",
        summary={},
    )
    db.add(batch)
    db.flush()

    counts = {"total": 0, "valid": 0, "invalid": 0, "duplicate": 0}
    seen_refs: set[str] = set()

    for idx, raw in enumerate(payload.rows, start=1):
        counts["total"] += 1
        errs: list[str] = []

        ext_ref = str(raw.get("external_ref") or f"ROW-{idx}").strip()
        if ext_ref in seen_refs:
            errs.append(f"Duplikat external_ref '{ext_ref}' di dalam file.")
        seen_refs.add(ext_ref)

        lv_code = str(raw.get("level_code") or "").strip().upper()
        lv = levels.get("SMA" if lv_code == "SMA_SMK" else lv_code)
        if not lv:
            errs.append(f"Jenjang '{lv_code or '-'}' tidak valid (gunakan SD, SMP, atau SMA).")

        grade_no_raw = str(raw.get("grade_no") or "").strip()
        gr = None
        if lv and grade_no_raw.isdigit():
            gr = grades.get((lv.id, int(grade_no_raw)))
        if not gr:
            errs.append(f"Kelas '{grade_no_raw or '-'}' tidak sesuai jenjang {lv_code or '-'}.")

        subj_code = str(raw.get("subject_code") or "").strip().upper()
        subj = subjects_by_code.get(subj_code) or subject_aliases.get(subj_code)
        if not subj:
            errs.append(f"Kode mapel '{subj_code or '-'}' tidak ditemukan di Master Data atau Alias Mapel.")

        comp_code = str(raw.get("competency_code") or "").strip().upper()
        comp = None
        if subj and lv:
            comp = comp_by_key.get((subj.id, lv.id, comp_code)) or comp_fallback.get((subj.id, lv.id))
        if not comp:
            errs.append("Kompetensi tidak ditemukan untuk mata pelajaran & jenjang tersebut.")

        qtype = str(raw.get("type") or "SINGLE_CHOICE").strip().upper()
        if qtype not in {"SINGLE_CHOICE", "MULTIPLE_CHOICE"}:
            errs.append(f"Jenis soal '{qtype}' tidak didukung di impor template CSV.")

        diff = str(raw.get("difficulty") or "MEDIUM").strip().upper()
        if diff not in {"EASY", "MEDIUM", "HARD"}:
            errs.append(f"Kesulitan '{diff}' tidak valid (EASY/MEDIUM/HARD).")

        stem = sanitize_rich_html(str(raw.get("stem") or "").strip())
        stem_plain = html_to_plain_text(stem)
        if len(stem_plain) < 5:
            errs.append("Pertanyaan terlalu pendek atau kosong.")

        opt_pairs: list[tuple[str, str]] = []
        for letter in ["A", "B", "C", "D", "E"]:
            val = str(raw.get(f"option_{letter.lower()}") or "").strip()
            if val:
                opt_pairs.append((letter, sanitize_rich_html(val)))
        if len(opt_pairs) < 3:
            errs.append("Minimal harus ada 3 pilihan jawaban (A–C).")

        correct_raw = str(raw.get("correct_options") or "").strip().upper()
        correct_letters = [
            c.strip() for c in re.split(r"[;,|]", correct_raw) if c.strip()
        ]
        available_letters = {ltr for ltr, _ in opt_pairs}
        if not correct_letters or not set(correct_letters).issubset(available_letters):
            errs.append("Kunci jawaban tidak cocok dengan pilihan yang diisi.")
        elif qtype == "SINGLE_CHOICE" and len(correct_letters) != 1:
            errs.append("Pilihan ganda tunggal harus punya tepat 1 kunci jawaban.")

        try:
            pts = float(raw.get("points") or 1)
            if pts <= 0:
                errs.append("Bobot poin harus lebih dari 0.")
        except ValueError:
            pts = 1.0
            errs.append("Bobot poin harus berupa angka.")

        source_type = str(raw.get("source_type") or "ORIGINAL").strip().upper()
        if source_type not in {"ORIGINAL", "LICENSED", "PUBLIC_DOMAIN", "UNKNOWN"}:
            source_type = "ORIGINAL"

        chash = compute_content_hash(
            stem_plain, [html_to_plain_text(t) for _, t in opt_pairs], qtype
        )
        is_dup = chash in existing_hashes
        if is_dup:
            counts["duplicate"] += 1

        if errs:
            counts["invalid"] += 1
            norm_data = None
        else:
            counts["valid"] += 1
            norm_data = {
                "external_ref": ext_ref,
                "level_id": str(lv.id),
                "level_code": lv.code,
                "grade_id": str(gr.id),
                "grade_no": gr.grade_no,
                "subject_id": subj.id,
                "subject_name": subj.name,
                "competency_id": str(comp.id),
                "competency_name": comp.name,
                "question_type": qtype,
                "difficulty": diff,
                "stem_html": stem,
                "stem_text": stem_plain,
                "options": [
                    {
                        "position": p_idx,
                        "label": ltr,
                        "content_html": txt,
                        "is_correct": ltr in correct_letters,
                    }
                    for p_idx, (ltr, txt) in enumerate(opt_pairs, start=1)
                ],
                "points": pts,
                "explanation_html": sanitize_rich_html(str(raw.get("explanation") or "")),
                "source_type": source_type,
                "source_ref": str(raw.get("source_ref") or "").strip() or None,
                "tags": [
                    t.strip()
                    for t in str(raw.get("tags") or "").split(",")
                    if t.strip()
                ][:10],
                "is_duplicate_content": is_dup,
            }

        db.add(
            QuestionImportRow(
                batch_id=batch.id,
                row_no=idx,
                raw_data=raw,
                normalized_data=norm_data,
                errors=errs,
            )
        )

    batch.summary = counts
    db.commit()
    return admin_get_question_import(batch.id, actor, db)


@router.post("/admin/question-imports/{batch_id}/apply")
def admin_apply_question_import(
    batch_id: UUID,
    request: Request,
    actor: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    batch = db.get(QuestionImportBatch, batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Batch impor tidak ditemukan.")
    if batch.status == "APPLIED":
        return admin_get_question_import(batch.id, actor, db)

    rows = list(
        db.scalars(
            select(QuestionImportRow)
            .where(QuestionImportRow.batch_id == batch.id)
            .order_by(QuestionImportRow.row_no.asc())
        ).all()
    )

    created_count = 0
    for r in rows:
        if r.errors or not r.normalized_data or r.question_version_id is not None:
            continue
        nd = r.normalized_data
        q_item = QuestionBankItem(
            code=generate_next_question_code(db),
            created_by=actor.id,
        )
        db.add(q_item)
        db.flush()

        ver = QuestionVersion(
            question_id=q_item.id,
            version_no=1,
            revision_no=1,
            status="DRAFT",  # GC-05: Bulk import NEVER auto-publishes
            level_id=UUID(nd["level_id"]),
            grade_id=UUID(nd["grade_id"]),
            subject_id=nd["subject_id"],
            competency_id=UUID(nd["competency_id"]),
            question_type=nd["question_type"],
            difficulty=nd["difficulty"],
            stem_html=nd["stem_html"],
            stem_text=nd["stem_text"],
            explanation_html=nd.get("explanation_html") or None,
            points=Decimal(str(round(float(nd.get("points", 1.0)), 2))),
            source_type=nd.get("source_type", "ORIGINAL"),
            source_ref=nd.get("source_ref"),
            tags=nd.get("tags", []),
            author_id=actor.id,
        )
        db.add(ver)
        db.flush()

        opts_in = [OptionIn(**o) for o in nd["options"]]
        opts, _ = _save_options_and_key(db, ver, opts_in)
        ver.content_hash = compute_content_hash(
            ver.stem_text, [o.content_text for o in opts], ver.question_type
        )
        r.question_version_id = ver.id
        created_count += 1

    batch.status = "APPLIED"
    batch.summary = {**(batch.summary or {}), "applied_drafts": created_count}
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="QB_IMPORT_APPLIED",
            object_type="question_import_batch",
            object_id=batch.id,
            request_id=_req_id(request),
            event_metadata={"applied_drafts": created_count},
        )
    )
    db.commit()
    return admin_get_question_import(batch.id, actor, db)


@router.post("/admin/questions/sync-public")
def admin_sync_public_question_bank(
    request: Request,
    fetch_live: bool = Query(default=True),
    actor: User = Depends(_require_qb_author),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Pull SMA public open-source questions (IndoMMLU MIT + RACE High School + TKA Math)
    and ensure the 4 Kemendikdasmen-standard SMA Try Out packages are published.
    """
    from app.services.sync_public_questions import sync_public_sma_questions

    summary = sync_public_sma_questions(db, actor.id, fetch_live=fetch_live)
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="QB_PUBLIC_SYNC_COMPLETED",
            object_type="question_bank",
            object_id=actor.id,
            request_id=_req_id(request),
            event_metadata=summary,
        )
    )
    db.commit()
    return {
        "ok": True,
        "message": (
            f"Sinkronisasi selesai: +{summary['created_questions']} soal publik & "
            f"+{summary['created_packages']} paket TKA SMA baru."
        ),
        **summary,
    }
