'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { QuestionAuthoringForm } from '@/components/QuestionAuthoringForm';
import { useTKA } from '@/components/TKAProvider';
import {
  apiQBCreateQuestion,
  apiQBGetMeta,
  FALLBACK_QB_META,
  loadLocalQBStore,
  saveLocalQBStore,
  stripHtmlToText,
  type QBDetailDTO,
  type QBMetaResponse,
  type QBUpsertPayload,
} from '@/lib/question-bank-api';

function TambahSoalContent() {
  const { currentUser } = useTKA();
  const router = useRouter();
  const [meta, setMeta] = useState<QBMetaResponse>(FALLBACK_QB_META);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await apiQBGetMeta();
      if (active && res.ok) {
        setMeta(res.data);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleSave = async (payload: QBUpsertPayload, submitForReview: boolean) => {
    setSubmitting(true);
    setErrorMessage(null);

    const res = await apiQBCreateQuestion({
      ...payload,
      submit_for_review: submitForReview,
    });

    if (res.ok) {
      router.push(`/cms/bank-soal/soal/${res.data.id}?saved=1`);
      return;
    }

    if (res.unreachable) {
      const list = loadLocalQBStore();
      const nowIso = new Date().toISOString();
      const lv = meta.levels.find((l) => l.id === payload.level_id);
      const gr = meta.grades.find((g) => g.id === payload.grade_id);
      const subj = meta.subjects.find((s) => s.id === payload.subject_id);
      const comp = meta.competencies.find((c) => c.id === payload.competency_id);
      const top = meta.topics.find((t) => t.id === payload.topic_id);
      const id = `qb-local-${Date.now().toString(36)}`;
      const vid = `qbv-local-${Date.now().toString(36)}`;
      const code =
        payload.question_code?.trim() ||
        `Q-${(subj?.code || 'TKA').split('-')[0]}-${String(list.length + 1).padStart(3, '0')}`;

      const created: QBDetailDTO = {
        id,
        question_code: code,
        current_published_version_id: null,
        version_id: vid,
        version_no: 1,
        status: submitForReview ? 'IN_REVIEW' : 'DRAFT',
        level_id: payload.level_id,
        level_code: lv?.code || 'SMP',
        level_name: lv?.name || 'SMP / MTs',
        grade_id: payload.grade_id,
        grade_name: gr?.name || 'Kelas 8',
        subject_id: payload.subject_id,
        subject_code: subj?.code || 'TKA',
        subject_name: subj?.name || 'Mata Pelajaran',
        competency_id: payload.competency_id,
        competency_name: comp?.name || 'Kompetensi',
        topic_id: payload.topic_id || null,
        topic_name: top?.name || null,
        question_type: payload.question_type,
        difficulty: payload.difficulty,
        estimated_seconds: payload.estimated_seconds,
        stimulus_html: payload.stimulus_html || null,
        stem_html: payload.stem_html,
        stem_text: stripHtmlToText(payload.stem_html),
        stem_image_url: payload.stem_image_url || null,
        stem_image_alt: payload.stem_image_alt || null,
        explanation_html: payload.explanation_html,
        source_type: payload.source_type,
        source_note: payload.source_note || null,
        tags: payload.tags,
        author_id: currentUser?.id || 'user-admin-1',
        author_name: currentUser?.name || 'Tim Penyusun',
        submitted_at: submitForReview ? nowIso : null,
        approved_at: null,
        published_at: null,
        created_at: nowIso,
        updated_at: nowIso,
        options: payload.options.map((o, idx) => ({
          id: `${vid}-opt-${idx + 1}`,
          position: o.position,
          label: o.label,
          content_html: o.content_html,
          content_text: stripHtmlToText(o.content_html),
          is_correct: o.is_correct,
        })),
        reviews: [],
        versions: [
          {
            id: vid,
            version_no: 1,
            status: submitForReview ? 'IN_REVIEW' : 'DRAFT',
            author_name: currentUser?.name || 'Tim Penyusun',
            updated_at: nowIso,
            published_at: null,
          },
        ],
      };

      saveLocalQBStore([created, ...list]);
      router.push(`/cms/bank-soal/soal/${created.id}?saved=1`);
      return;
    }

    setErrorMessage(res.detail);
    setSubmitting(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
        <div>
          <Link
            href="/cms/bank-soal"
            className="text-xs font-bold text-[#B91C1C] hover:underline inline-block mb-1"
          >
            ← Kembali ke Daftar Bank Soal
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Tambah Soal
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Susun butir soal baru lengkap dengan format teks, simbol matematika, gambar, kunci jawaban, dan pembahasan.
          </p>
        </div>
      </div>

      <QuestionAuthoringForm
        meta={meta}
        authorName={currentUser?.name || 'Tim Penyusun'}
        submitting={submitting}
        errorMessage={errorMessage}
        onSave={handleSave}
      />
    </div>
  );
}

export default function TambahSoalPage() {
  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <TambahSoalContent />
    </AppShell>
  );
}
