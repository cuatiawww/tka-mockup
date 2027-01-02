"""Public SMA Question Bank synchronization (IndoMMLU MIT + RACE High School + TKA Matematika SMA)
and automatic Kemendikdasmen-standard SMA Try Out package provisioning.
"""

from __future__ import annotations

import csv
import hashlib
import html
import io
import json
import re
import urllib.request
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.academic import Subject
from app.models.master_data import AcademicYear
from app.models.question_bank import (
    Competency,
    QuestionBankItem,
    QuestionKey,
    QuestionOption,
    QuestionVersion,
)
from app.models.registration import Grade, Level
from app.models.tryout_packages import (
    PackagePublicationLog,
    PackageQuestionItem,
    PackageSection,
    TryoutPackage,
    TryoutPackageVersion,
)

INDOMMLU_CSV_URL = "https://raw.githubusercontent.com/fajri91/IndoMMLU/main/data/indoMMLU.csv"
RACE_HIGH_API_URL = (
    "https://datasets-server.huggingface.co/rows?dataset=ehovy/race&config=high&split=test&offset=40&length=20"
)
BUNDLED_BANK_PATH = Path(__file__).resolve().parent.parent / "data" / "public_sma_bank.json"

_TAG_RE = re.compile(r"<[^>]+>")


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _plain(raw: str | None) -> str:
    return re.sub(r"\s+", " ", _TAG_RE.sub(" ", raw or "")).strip()


def _content_hash(stem_text: str, opt_texts: list[str], qtype: str) -> str:
    norm = f"{qtype}|{_plain(stem_text).lower()}|" + "|".join(_plain(o).lower() for o in opt_texts)
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


def _parse_indo_options(raw: str) -> list[tuple[str, str]]:
    out: list[tuple[str, str]] = []
    for ln in (raw or "").splitlines():
        m = re.match(r"^\s*([A-E])[\.\)]\s*(.+)$", ln.strip())
        if m:
            out.append((m.group(1).upper(), m.group(2).strip()))
    return out


def _fetch_extra_live_items() -> list[dict[str, Any]]:
    """Best-effort live pull of extra SMA questions from MIT IndoMMLU & RACE High School API."""
    extra: list[dict[str, Any]] = []

    # 1. Extra IndoMMLU Bahasa Indonesia + Biologi SMA
    try:
        req = urllib.request.Request(INDOMMLU_CSV_URL, headers={"User-Agent": "GarudaCerdas/1.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            text_data = resp.read().decode("utf-8", errors="ignore")
        reader = csv.DictReader(io.StringIO(text_data))
        counts = {"Bahasa Indonesia": 0, "Biologi": 0}
        for row in reader:
            lv = row.get("level") or ""
            subj = row.get("subject") or ""
            if "SMA" not in lv or subj not in counts:
                continue
            if counts[subj] >= 10:
                continue
            kunci = (row.get("kunci") or "").strip().upper()
            soal = re.sub(r"\s+", " ", (row.get("soal") or "")).strip()
            if not re.match(r"^[A-E]$", kunci) or not (45 <= len(soal) <= 850):
                continue
            opts = _parse_indo_options(row.get("jawaban") or "")
            if len(opts) < 4 or kunci not in {lbl for lbl, _ in opts}:
                continue
            counts[subj] += 1
            sid = "bahasa-indonesia" if subj == "Bahasa Indonesia" else "biologi"
            prefix = "BIN-LIVE" if sid == "bahasa-indonesia" else "BIO-LIVE"
            extra.append(
                {
                    "code": f"{prefix}-{row.get('id') or counts[subj]}",
                    "subject_id": sid,
                    "subject_code": "BIN-SMA" if sid == "bahasa-indonesia" else "BIO-SMA",
                    "subject_name": subj,
                    "competency_id": f"comp-{sid}-live",
                    "competency_name": f"Literasi & Konsep {subj} SMA",
                    "question_type": "SINGLE_CHOICE",
                    "difficulty": "MEDIUM",
                    "stimulus_html": None,
                    "stem_html": f"<p>{html.escape(soal)}</p>",
                    "stem_text": soal,
                    "explanation_html": f"<p>Kunci jawaban benar adalah opsi <strong>{kunci}</strong> (Referensi IndoMMLU MIT #{row.get('id')}).</p>",
                    "source_ref": f"IndoMMLU MIT #{row.get('id')}",
                    "options": [
                        {
                            "id": f"o-{lbl.lower()}",
                            "label": lbl,
                            "content_html": f"<p>{html.escape(txt)}</p>",
                            "is_correct": lbl == kunci,
                        }
                        for lbl, txt in opts
                    ],
                }
            )
            if all(v >= 10 for v in counts.values()):
                break
    except Exception:
        pass

    # 2. Extra RACE High School Reading Comprehension
    try:
        req = urllib.request.Request(RACE_HIGH_API_URL, headers={"User-Agent": "GarudaCerdas/1.0"})
        with urllib.request.urlopen(req, timeout=15) as resp:
            payload = json.loads(resp.read().decode("utf-8", errors="ignore"))
        labels = ["A", "B", "C", "D"]
        added = 0
        for entry in payload.get("rows") or []:
            if added >= 10:
                break
            r = entry.get("row") or {}
            art = re.sub(r"\s+", " ", str(r.get("article") or "")).strip()
            qtext = re.sub(r"\s+", " ", str(r.get("question") or "")).strip()
            ans = str(r.get("answer") or "").strip().upper()
            raw_opts = r.get("options") or []
            if not art or not qtext or len(raw_opts) < 4 or ans not in labels:
                continue
            if len(art) > 1600:
                art = art[:1550] + "..."
            added += 1
            ex_id = re.sub(r"[^a-zA-Z0-9_-]+", "", str(r.get("example_id") or added))[:24]
            extra.append(
                {
                    "code": f"BIG-LIVE-{ex_id}-{added}",
                    "subject_id": "bahasa-inggris",
                    "subject_code": "BIG-SMA",
                    "subject_name": "Bahasa Inggris",
                    "competency_id": "comp-big-sma-read",
                    "competency_name": "Reading Comprehension & Inference",
                    "question_type": "SINGLE_CHOICE",
                    "difficulty": "MEDIUM",
                    "stimulus_html": f"<p>{html.escape(art)}</p>",
                    "stem_html": f"<p>{html.escape(qtext)}</p>",
                    "stem_text": qtext,
                    "explanation_html": f"<p>Berdasarkan bacaan di atas, opsi paling tepat adalah <strong>{ans}</strong> (Referensi RACE High School #{ex_id}).</p>",
                    "source_ref": f"RACE High School #{ex_id}",
                    "options": [
                        {
                            "id": f"o-{labels[i].lower()}",
                            "label": labels[i],
                            "content_html": f"<p>{html.escape(str(raw_opts[i]).strip())}</p>",
                            "is_correct": labels[i] == ans,
                        }
                        for i in range(4)
                    ],
                }
            )
    except Exception:
        pass

    return extra


def sync_public_sma_questions(
    db: Session,
    actor_user_id: UUID,
    *,
    fetch_live: bool = False,
) -> dict[str, Any]:
    """Idempotently import public SMA questions (IndoMMLU MIT, RACE High School & TKA Math)
    and publish the 4 Kemendikdasmen-standard SMA Try Out packages.
    """
    now = _utcnow()
    sma_level = db.scalar(select(Level).where(Level.code == "SMA"))
    if not sma_level:
        return {"created_questions": 0, "created_packages": 0, "by_subject": {}}

    sma_grade12 = db.scalar(
        select(Grade).where(Grade.level_id == sma_level.id, Grade.grade_no == 12)
    ) or db.scalar(select(Grade).where(Grade.level_id == sma_level.id))
    default_ay = db.scalar(select(AcademicYear).where(AcademicYear.is_default.is_(True))) or db.scalar(
        select(AcademicYear)
    )
    if not (sma_grade12 and default_ay):
        return {"created_questions": 0, "created_packages": 0, "by_subject": {}}

    items: list[dict[str, Any]] = []
    if BUNDLED_BANK_PATH.exists():
        items.extend(json.loads(BUNDLED_BANK_PATH.read_text(encoding="utf-8-sig")))
    if fetch_live:
        items.extend(_fetch_extra_live_items())

    # Cache competencies per subject
    comp_by_key: dict[tuple[str, str], Competency] = {}
    for c in db.scalars(select(Competency).where(Competency.level_id == sma_level.id)).all():
        comp_by_key[(c.subject_id, c.code)] = c

    created_questions = 0
    by_subject: dict[str, int] = {}

    for item in items:
        code = str(item.get("code") or "").strip()[:64]
        subject_id = str(item.get("subject_id") or "").strip()
        if not code or not db.get(Subject, subject_id):
            continue
        if db.scalar(select(QuestionBankItem.id).where(QuestionBankItem.code == code)):
            continue

        comp_code = re.sub(r"[^A-Z0-9_-]+", "_", str(item.get("competency_id") or f"COMP_{subject_id}").upper())[:48]
        comp_obj = comp_by_key.get((subject_id, comp_code))
        if not comp_obj:
            comp_obj = db.scalar(select(Competency).where(Competency.code == comp_code))
        if not comp_obj:
            comp_obj = Competency(
                subject_id=subject_id,
                level_id=sma_level.id,
                code=comp_code,
                name=str(item.get("competency_name") or f"Kompetensi {subject_id}")[:160],
                is_active=True,
            )
            db.add(comp_obj)
            db.flush()
        comp_by_key[(subject_id, comp_code)] = comp_obj

        qb = QuestionBankItem(code=code, created_by=actor_user_id)
        db.add(qb)
        db.flush()

        qtype = str(item.get("question_type") or "SINGLE_CHOICE")
        stem_html = str(item.get("stem_html") or "")
        stem_text = str(item.get("stem_text") or _plain(stem_html))
        src_ref = str(item.get("source_ref") or "Bank Soal Publik")
        src_type = "PUBLIC_DOMAIN" if ("IndoMMLU" in src_ref or "RACE" in src_ref) else "ORIGINAL"

        ver = QuestionVersion(
            question_id=qb.id,
            version_no=1,
            revision_no=1,
            status="PUBLISHED",
            level_id=sma_level.id,
            grade_id=sma_grade12.id,
            subject_id=subject_id,
            competency_id=comp_obj.id,
            question_type=qtype,
            difficulty=str(item.get("difficulty") or "MEDIUM"),
            stimulus_html=item.get("stimulus_html"),
            stem_html=stem_html,
            stem_text=stem_text,
            explanation_html=item.get("explanation_html"),
            points=Decimal("10.00"),
            source_type=src_type,
            source_ref=src_ref[:255],
            tags=["SMA", "TKA", subject_id],
            author_id=actor_user_id,
            submitted_at=now,
            published_at=now,
        )
        db.add(ver)
        db.flush()

        correct_ids: list[str] = []
        opt_texts: list[str] = []
        for pos, opt_cfg in enumerate(item.get("options") or [], start=1):
            c_html = str(opt_cfg.get("content_html") or "")
            c_txt = _plain(c_html)
            opt_texts.append(c_txt)
            opt = QuestionOption(
                question_version_id=ver.id,
                position=pos,
                label=str(opt_cfg.get("label") or chr(64 + pos)),
                content_html=c_html,
                content_text=c_txt,
            )
            db.add(opt)
            db.flush()
            if opt_cfg.get("is_correct"):
                correct_ids.append(str(opt.id))

        ver.content_hash = _content_hash(stem_text, opt_texts, qtype)
        db.add(
            QuestionKey(
                question_version_id=ver.id,
                scoring_mode="EXACT_MATCH",
                answer_spec={"correct_option_ids": correct_ids[:1]} if qtype == "SINGLE_CHOICE" else {"correct_option_ids": correct_ids},
            )
        )
        created_questions += 1
        by_subject[subject_id] = by_subject.get(subject_id, 0) + 1

    db.flush()

    # Provision 4 Kemendikdasmen-Standard Published SMA Packages (idempotent by code)
    def _published_qvs(subject_id: str, limit: int) -> list[QuestionVersion]:
        return list(
            db.scalars(
                select(QuestionVersion)
                .where(
                    QuestionVersion.level_id == sma_level.id,
                    QuestionVersion.subject_id == subject_id,
                    QuestionVersion.status == "PUBLISHED",
                )
                .order_by(QuestionVersion.created_at.asc())
                .limit(limit)
            ).all()
        )

    pkg_specs = [
        (
            "PKG-SMA-MTK-25",
            "tryout-tka-sma-matematika-wajib-25",
            "Try Out TKA SMA/SMK — Matematika Wajib (25 Soal)",
            "Simulasi resmi Matematika Wajib TKA SMA/SMK (25 soal • 75 menit) mencakup Aljabar, Kuadrat, Barisan, Statistika, Peluang, Fungsi, Trigonometri, dan Kalkulus Dasar.",
            25000,
            4500,
            [("matematika-wajib", "REQUIRED", 25)],
        ),
        (
            "PKG-SMA-BIN-20",
            "tryout-tka-sma-bahasa-indonesia-20",
            "Try Out TKA SMA/SMK — Bahasa Indonesia Wajib (20 Soal)",
            "Simulasi Bahasa Indonesia Wajib TKA SMA/SMK (20 soal • 75 menit) menguji pemahaman bacaan, gagasan utama, kebahasaan, dan penalaran teks berbasis korpus IndoMMLU.",
            25000,
            4500,
            [("bahasa-indonesia", "REQUIRED", 20)],
        ),
        (
            "PKG-SMA-BIG-20",
            "tryout-tka-sma-bahasa-inggris-20",
            "Try Out TKA SMA/SMK — Bahasa Inggris Wajib (20 Soal)",
            "Simulasi Bahasa Inggris Wajib TKA SMA/SMK (20 soal • 75 menit) dengan wacana Reading Comprehension & Inference setara SMA/SMK berbasis korpus RACE High School.",
            25000,
            4500,
            [("bahasa-inggris", "REQUIRED", 20)],
        ),
        (
            "PKG-SMA-FULL-65",
            "tryout-tka-sma-lengkap-65-soal",
            "Try Out TKA SMA/SMK Lengkap — 3 Mapel Wajib (65 Soal)",
            "Paket lengkap gabungan 3 mata pelajaran wajib TKA SMA/SMK (25 Matematika + 20 Bahasa Indonesia + 20 Bahasa Inggris) dengan analisis kompetensi menyeluruh.",
            45000,
            9000,
            [
                ("matematika-wajib", "REQUIRED", 25),
                ("bahasa-indonesia", "REQUIRED", 20),
                ("bahasa-inggris", "REQUIRED", 20),
            ],
        ),
    ]

    created_packages = 0
    for code, slug, title, desc, price_idr, dur_sec, sec_defs in pkg_specs:
        if db.scalar(select(TryoutPackage.id).where(TryoutPackage.code == code)):
            continue

        # Verify enough questions exist per section before publishing
        resolved_secs: list[tuple[str, str, int, list[QuestionVersion]]] = []
        ready = True
        for subj_id, stype, target_cnt in sec_defs:
            qvs = _published_qvs(subj_id, target_cnt)
            if len(qvs) < target_cnt:
                ready = False
                break
            resolved_secs.append((subj_id, stype, target_cnt, qvs))
        if not ready:
            continue

        pkg = TryoutPackage(code=code, slug=slug, created_by=actor_user_id)
        db.add(pkg)
        db.flush()

        ver = TryoutPackageVersion(
            package_id=pkg.id,
            version_no=1,
            revision_no=1,
            status="PUBLISHED",
            title=title,
            description=desc,
            level_id=sma_level.id,
            grade_id=sma_grade12.id,
            academic_year_id=default_ay.id,
            access_type="PAID",
            price_idr=price_idr,
            duration_seconds=dur_sec,
            max_attempts=2,
            opens_at=now - timedelta(days=1),
            closes_at=now + timedelta(days=365),
            access_days=30,
            selection_mode="FIXED",
            scoring_policy="EXACT_MATCH_V1",
            release_policy={
                "show_score_immediately": True,
                "show_explanation_after_submit": True,
                "hide_key_during_exam": True,
            },
            published_at=now,
        )
        db.add(ver)
        db.flush()

        for s_pos, (subj_id, stype, target_cnt, qvs) in enumerate(resolved_secs, start=1):
            sec = PackageSection(
                package_version_id=ver.id,
                subject_id=subj_id,
                section_type=stype,
                position=s_pos,
                target_count=target_cnt,
            )
            db.add(sec)
            db.flush()
            for q_pos, qv in enumerate(qvs, start=1):
                db.add(
                    PackageQuestionItem(
                        section_id=sec.id,
                        question_version_id=qv.id,
                        position=q_pos,
                        points=Decimal("10.00"),
                    )
                )

        db.add(
            PackagePublicationLog(
                version_id=ver.id,
                actor_id=actor_user_id,
                action="PUBLISHED",
                note=f"Publikasi otomatis paket standar TKA SMA ({sum(x[2] for x in resolved_secs)} soal).",
            )
        )
        created_packages += 1

    db.flush()
    return {
        "created_questions": created_questions,
        "created_packages": created_packages,
        "by_subject": by_subject,
    }
