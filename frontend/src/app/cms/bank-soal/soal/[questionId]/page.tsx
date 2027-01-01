'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { QuestionAuthoringForm } from '@/components/QuestionAuthoringForm';
import { useTKA } from '@/components/TKAProvider';
import { IconCheck } from '@/components/Icons';
import { formatDateTimeID } from '@/lib/formatters';
import {
  apiQBArchiveVersion,
  apiQBCreateNewVersion,
  apiQBGetMeta,
  apiQBGetQuestion,
  apiQBPublishVersion,
  apiQBReviewVersion,
  apiQBSubmitVersion,
  apiQBUpdateVersion,
  FALLBACK_QB_META,
  labelQBDifficulty,
  labelQBSourceType,
  labelQBStatus,
  labelQBType,
  loadLocalQBStore,
  saveLocalQBStore,
  stripHtmlToText,
  toneQBDifficulty,
  toneQBStatus,
  type QBDetailDTO,
  type QBMetaResponse,
  type QBUpsertPayload,
} from '@/lib/question-bank-api';

function SoalDetailInner() {
  const params = useParams<{ questionId: string }>();
  const searchParams = useSearchParams();
  const { currentUser } = useTKA();

  const questionId = params?.questionId || '';
  const [meta, setMeta] = useState<QBMetaResponse>(FALLBACK_QB_META);
  const [detail, setDetail] = useState<QBDetailDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [usingLocal, setUsingLocal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    searchParams.get('saved') === '1'
      ? { type: 'success', text: 'Soal berhasil disimpan ke Bank Soal.' }
      : null
  );
  const [reviewNotes, setReviewNotes] = useState('');

  const loadData = useCallback(
    async (versionId?: string) => {
      if (!questionId) return;
      setLoading(true);
      const [metaRes, qRes] = await Promise.all([
        apiQBGetMeta(),
        apiQBGetQuestion(questionId, versionId),
      ]);
      if (metaRes.ok) setMeta(metaRes.data);
      if (qRes.ok) {
        setUsingLocal(false);
        setDetail(qRes.data);
        setLoading(false);
        return;
      }

      // Offline local fallback
      setUsingLocal(true);
      const localAll = loadLocalQBStore();
      const found = localAll.find((q) => q.id === questionId) || null;
      setDetail(found);
      setLoading(false);
    },
    [questionId]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const updateLocalDetail = (updated: QBDetailDTO) => {
    const all = loadLocalQBStore();
    const next = all.map((q) => (q.id === updated.id ? updated : q));
    saveLocalQBStore(next);
    setDetail(updated);
  };

  const handleSaveDraftOrSubmit = async (payload: QBUpsertPayload, submitForReview: boolean) => {
    if (!detail) return;
    setBusy(true);
    setBanner(null);

    if (usingLocal) {
      const nowIso = new Date().toISOString();
      const lv = meta.levels.find((l) => l.id === payload.level_id);
      const gr = meta.grades.find((g) => g.id === payload.grade_id);
      const subj = meta.subjects.find((s) => s.id === payload.subject_id);
      const comp = meta.competencies.find((c) => c.id === payload.competency_id);
      const top = meta.topics.find((t) => t.id === payload.topic_id);
      const nextStatus = submitForReview ? 'IN_REVIEW' : 'DRAFT';
      const updated: QBDetailDTO = {
        ...detail,
        status: nextStatus,
        level_id: payload.level_id,
        level_code: lv?.code || detail.level_code,
        level_name: lv?.name || detail.level_name,
        grade_id: payload.grade_id,
        grade_name: gr?.name || detail.grade_name,
        subject_id: payload.subject_id,
        subject_code: subj?.code || detail.subject_code,
        subject_name: subj?.name || detail.subject_name,
        competency_id: payload.competency_id,
        competency_name: comp?.name || detail.competency_name,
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
        updated_at: nowIso,
        submitted_at: submitForReview ? nowIso : detail.submitted_at,
        options: payload.options.map((o, idx) => ({
          id: `${detail.version_id}-opt-${idx + 1}`,
          position: o.position,
          label: o.label,
          content_html: o.content_html,
          content_text: stripHtmlToText(o.content_html),
          is_correct: o.is_correct,
        })),
      };
      updateLocalDetail(updated);
      setBanner({
        type: 'success',
        text: submitForReview
          ? 'Soal berhasil diajukan untuk proses review.'
          : 'Perubahan draft berhasil disimpan.',
      });
      setBusy(false);
      return;
    }

    const res = await apiQBUpdateVersion(detail.version_id, payload);
    if (!res.ok) {
      setBanner({ type: 'error', text: res.detail });
      setBusy(false);
      return;
    }

    if (submitForReview) {
      const subRes = await apiQBSubmitVersion(detail.version_id);
      if (subRes.ok) {
        setDetail(subRes.data);
        setBanner({ type: 'success', text: 'Soal berhasil disimpan dan diajukan untuk review.' });
      } else {
        setDetail(res.data);
        setBanner({ type: 'error', text: subRes.detail });
      }
    } else {
      setDetail(res.data);
      setBanner({ type: 'success', text: 'Perubahan draft berhasil disimpan.' });
    }
    setBusy(false);
  };

  const handleReview = async (decision: 'APPROVE' | 'REQUEST_CHANGES') => {
    if (!detail) return;
    if (decision === 'REQUEST_CHANGES' && reviewNotes.trim().length < 5) {
      setBanner({
        type: 'error',
        text: 'Tuliskan catatan revisi minimal 5 karakter agar penyusun mengetahui bagian yang perlu diperbaiki.',
      });
      return;
    }
    setBusy(true);
    setBanner(null);

    if (usingLocal) {
      const nowIso = new Date().toISOString();
      const nextStatus = decision === 'APPROVE' ? 'APPROVED' : 'REVISION_REQUIRED';
      const updated: QBDetailDTO = {
        ...detail,
        status: nextStatus,
        approved_at: decision === 'APPROVE' ? nowIso : detail.approved_at,
        updated_at: nowIso,
        reviews: [
          {
            id: `rev-${Date.now()}`,
            reviewer_id: currentUser?.id || 'user-admin-1',
            reviewer_name: currentUser?.name || 'Reviewer',
            decision,
            notes: reviewNotes.trim() || null,
            created_at: nowIso,
          },
          ...detail.reviews,
        ],
      };
      updateLocalDetail(updated);
      setReviewNotes('');
      setBanner({
        type: 'success',
        text:
          decision === 'APPROVE'
            ? 'Soal disetujui dan siap dipublikasikan ke Bank Soal.'
            : 'Permintaan revisi telah dikirim ke penyusun soal.',
      });
      setBusy(false);
      return;
    }

    const res = await apiQBReviewVersion(detail.version_id, decision, reviewNotes.trim() || undefined);
    if (res.ok) {
      setDetail(res.data);
      setReviewNotes('');
      setBanner({
        type: 'success',
        text:
          decision === 'APPROVE'
            ? 'Soal disetujui dan siap dipublikasikan.'
            : 'Permintaan revisi telah dicatat.',
      });
    } else {
      setBanner({ type: 'error', text: res.detail });
    }
    setBusy(false);
  };

  const handlePublish = async () => {
    if (!detail) return;
    setBusy(true);
    setBanner(null);

    if (usingLocal) {
      const nowIso = new Date().toISOString();
      const updated: QBDetailDTO = {
        ...detail,
        status: 'PUBLISHED',
        current_published_version_id: detail.version_id,
        published_at: nowIso,
        updated_at: nowIso,
      };
      updateLocalDetail(updated);
      setBanner({
        type: 'success',
        text: 'Soal berhasil dipublikasikan dan kini tersedia untuk disusun ke paket try out.',
      });
      setBusy(false);
      return;
    }

    const res = await apiQBPublishVersion(detail.version_id);
    if (res.ok) {
      setDetail(res.data);
      setBanner({
        type: 'success',
        text: 'Soal berhasil dipublikasikan ke Bank Soal dan fee Rp60.000 tercatat untuk guru penyusun.',
      });
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('gc-qb-updated'));
    } else {
      setBanner({ type: 'error', text: res.detail });
    }
    setBusy(false);
  };

  const handleApproveAndPublish = async () => {
    if (!detail || !isAdmin) return;
    setBusy(true);
    setBanner(null);
    const revRes = await apiQBReviewVersion(
      detail.version_id,
      'APPROVE',
      reviewNotes.trim() || 'Lolos review kualitas Admin.'
    );
    if (!revRes.ok) {
      setBanner({ type: 'error', text: revRes.detail });
      setBusy(false);
      return;
    }
    const pubRes = await apiQBPublishVersion(detail.version_id);
    if (pubRes.ok) {
      setDetail(pubRes.data);
      setReviewNotes('');
      setBanner({
        type: 'success',
        text: 'Soal disetujui dan langsung dipublikasikan ke Bank Soal! Fee Rp60.000 tercatat untuk guru penyusun.',
      });
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('gc-qb-updated'));
    } else {
      setDetail(revRes.data);
      setBanner({ type: 'error', text: pubRes.detail });
    }
    setBusy(false);
  };

  const handleArchive = async () => {
    if (!detail) return;
    setBusy(true);
    setBanner(null);

    if (usingLocal) {
      const nowIso = new Date().toISOString();
      updateLocalDetail({ ...detail, status: 'ARCHIVED', updated_at: nowIso });
      setBanner({ type: 'success', text: 'Soal telah diarsipkan.' });
      setBusy(false);
      return;
    }

    const res = await apiQBArchiveVersion(detail.version_id);
    if (res.ok) {
      setDetail(res.data);
      setBanner({ type: 'success', text: 'Soal telah diarsipkan.' });
    } else {
      setBanner({ type: 'error', text: res.detail });
    }
    setBusy(false);
  };

  const handleNewVersion = async () => {
    if (!detail) return;
    setBusy(true);
    setBanner(null);

    if (usingLocal) {
      const nowIso = new Date().toISOString();
      const nextNo = detail.version_no + 1;
      const nextVid = `${detail.id}-v${nextNo}`;
      const updated: QBDetailDTO = {
        ...detail,
        version_id: nextVid,
        version_no: nextNo,
        status: 'DRAFT',
        updated_at: nowIso,
        versions: [
          {
            id: nextVid,
            version_no: nextNo,
            status: 'DRAFT',
            author_name: currentUser?.name || detail.author_name,
            updated_at: nowIso,
            published_at: null,
          },
          ...(detail.versions || []),
        ],
      };
      updateLocalDetail(updated);
      setBanner({
        type: 'success',
        text: `Draft versi baru v${nextNo} berhasil dibuat. Anda dapat menyuntingnya sekarang.`,
      });
      setBusy(false);
      return;
    }

    const res = await apiQBCreateNewVersion(detail.id);
    if (res.ok) {
      setDetail(res.data);
      setBanner({
        type: 'success',
        text: `Draft versi baru v${res.data.version_no} berhasil dibuat dan siap disunting.`,
      });
    } else {
      setBanner({ type: 'error', text: res.detail });
    }
    setBusy(false);
  };

  if (loading) {
    return <div className="p-8 text-sm text-[#64748B]">Memuat detail soal...</div>;
  }

  if (!detail) {
    return (
      <div className="bg-white rounded-3xl p-10 text-center space-y-3 border border-[#E2E8F0]">
        <h1 className="text-xl font-extrabold text-[#0F172A]">Soal tidak ditemukan</h1>
        <p className="text-sm text-[#64748B]">
          Butir soal yang Anda buka tidak tersedia atau telah dipindahkan.
        </p>
        <Link
          href="/cms/bank-soal"
          className="inline-flex min-h-[42px] items-center px-5 py-2 rounded-full bg-[#B91C1C] text-white text-xs font-bold"
        >
          ← Kembali ke Bank Soal
        </Link>
      </div>
    );
  }

  const isEditable = detail.status === 'DRAFT' || detail.status === 'REVISION_REQUIRED';
  const isAdmin = currentUser?.role === 'super_admin';
  const isAuthor = currentUser?.id === detail.author_id;
  const latestRevisionNote = detail.reviews.find((r) => r.decision === 'REQUEST_CHANGES');

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
        <div>
          <Link
            href="/cms/bank-soal"
            className="text-xs font-bold text-[#B91C1C] hover:underline inline-block mb-1"
          >
            ← Kembali ke Daftar Bank Soal
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] tabular-nums-mono">
              {detail.question_code}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-xs font-extrabold text-[#334155]">
              Versi {detail.version_no}
            </span>
            <span className={`px-3 py-0.5 rounded-full text-xs font-bold ${toneQBStatus(detail.status)}`}>
              {labelQBStatus(detail.status)}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#475569] mt-1">
            {detail.level_name} • {detail.grade_name} • {detail.subject_name} • {detail.competency_name}
          </p>
        </div>

        {!isEditable && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleNewVersion}
              className="min-h-[42px] px-4 py-2 rounded-full border border-[#0F172A] bg-white hover:bg-[#F8FAFC] text-xs sm:text-sm font-bold text-[#0F172A] disabled:opacity-50 cursor-pointer"
            >
              Buat Versi Baru (v{detail.version_no + 1})
            </button>
          </div>
        )}
      </div>

      {banner && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-sm font-semibold border ${
            banner.type === 'success'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {banner.text}
        </div>
      )}

      {detail.status === 'REVISION_REQUIRED' && latestRevisionNote && (
        <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] px-5 py-4 space-y-1">
          <p className="text-xs font-extrabold text-[#B45309] uppercase tracking-wider">
            Catatan Revisi dari {latestRevisionNote.reviewer_name || 'Reviewer'}
          </p>
          <p className="text-sm text-[#78350F] leading-relaxed">
            {latestRevisionNote.notes || 'Mohon periksa kembali isi pertanyaan dan kunci jawaban.'}
          </p>
        </div>
      )}

      {/* Editable Studio for DRAFT / REVISION_REQUIRED */}
      {isEditable ? (
        <QuestionAuthoringForm
          meta={meta}
          initial={detail}
          authorName={detail.author_name || currentUser?.name || 'Tim Penyusun'}
          submitting={busy}
          errorMessage={null}
          onSave={handleSaveDraftOrSubmit}
        />
      ) : (
        /* Immutable Detail + Review & Version History Studio */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: Full Question Render */}
          <div className="xl:col-span-8 bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 divide-y divide-[#F1F5F9]">
            <section className="p-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-full bg-[#F1F5F9] text-xs font-bold text-[#334155]">
                  {labelQBType(detail.question_type)}
                </span>
                <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${toneQBDifficulty(detail.difficulty)}`}>
                  {labelQBDifficulty(detail.difficulty)}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold text-[#475569]">
                  Estimasi {detail.estimated_seconds} detik
                </span>
              </div>

              {detail.stimulus_html && stripHtmlToText(detail.stimulus_html) && (
                <div className="space-y-1.5">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    Wacana / Stimulus
                  </p>
                  <div
                    className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 text-sm text-[#334155] leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: detail.stimulus_html }}
                  />
                </div>
              )}

              <div className="space-y-2">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                  Pertanyaan
                </p>
                <div
                  className="text-base text-[#0F172A] leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: detail.stem_html }}
                />
                {detail.stem_image_url && (
                  <div className="pt-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={detail.stem_image_url}
                      alt={detail.stem_image_alt || 'Ilustrasi soal'}
                      className="max-h-64 rounded-2xl border border-[#E2E8F0] object-contain bg-[#F8FAFC] p-2"
                    />
                    {detail.stem_image_alt && (
                      <p className="text-xs text-[#64748B] mt-1">
                        Keterangan gambar: {detail.stem_image_alt}
                      </p>
                    )}
                  </div>
                )}
              </div>
            </section>

            <section className="p-6 space-y-3">
              <h2 className="text-sm font-extrabold text-[#0F172A]">
                {detail.question_type === 'TRUE_FALSE_GROUP' ? 'Pernyataan & Kunci' : 'Pilihan Jawaban & Kunci'}
              </h2>
              <div className="space-y-2.5">
                {detail.options.map((opt) => (
                  <div
                    key={opt.id || opt.label}
                    className={`rounded-2xl px-4 py-3 text-sm flex items-center justify-between gap-3 border ${
                      detail.question_type !== 'TRUE_FALSE_GROUP' && opt.is_correct
                        ? 'border-[#10B981] bg-[#ECFDF5] text-[#065F46] font-bold'
                        : 'border-[#E2E8F0] bg-white text-[#334155]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="font-extrabold shrink-0">{opt.label}.</span>
                      <div dangerouslySetInnerHTML={{ __html: opt.content_html }} />
                    </div>
                    {detail.question_type === 'TRUE_FALSE_GROUP' ? (
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold shrink-0 ${
                          opt.is_correct
                            ? 'bg-[#ECFDF5] text-[#047857]'
                            : 'bg-[#FEF2F2] text-[#B91C1C]'
                        }`}
                      >
                        {opt.is_correct ? 'Benar' : 'Salah'}
                      </span>
                    ) : (
                      opt.is_correct && (
                        <span className="inline-flex items-center gap-1 text-xs font-extrabold text-[#047857] shrink-0">
                          <IconCheck className="w-4 h-4" />
                          <span>Jawaban Benar</span>
                        </span>
                      )
                    )}
                  </div>
                ))}
              </div>
            </section>

            <section className="p-6 space-y-2">
              <h2 className="text-sm font-extrabold text-[#0F766E]">Pembahasan Soal</h2>
              <div
                className="text-sm text-[#334155] leading-relaxed"
                dangerouslySetInnerHTML={{ __html: detail.explanation_html }}
              />
            </section>

            <section className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#475569]">
              <div>
                <p className="text-[#64748B]">Sumber Konten</p>
                <p className="font-bold text-[#0F172A] mt-0.5">
                  {labelQBSourceType(detail.source_type)}
                  {detail.source_note ? ` — ${detail.source_note}` : ''}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Kata Kunci</p>
                <div className="flex flex-wrap gap-1.5 mt-1">
                  {detail.tags.length === 0 ? (
                    <span className="text-[#94A3B8]">Tidak ada tag</span>
                  ) : (
                    detail.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#334155] font-semibold"
                      >
                        #{tag}
                      </span>
                    ))
                  )}
                </div>
              </div>
            </section>
          </div>

          {/* Right: Workflow Actions + Version History + Review Log */}
          <aside className="xl:col-span-4 space-y-5">
            {/* Workflow Action Panel */}
            <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-5 space-y-4">
              <h2 className="text-sm font-extrabold text-[#0F172A]">Tindakan Alur Kerja</h2>

              {detail.status === 'IN_REVIEW' && (
                <div className="space-y-3">
                  {!isAdmin ? (
                    <p className="text-xs text-[#64748B] leading-relaxed">
                      Usulan soal ini sedang menunggu review dari Admin sebelum masuk ke Bank Soal. Setelah lolos &amp; dipublikasikan, fee Rp60.000 otomatis tercatat di menu Honor &amp; Ulasan.
                    </p>
                  ) : (
                    <>
                      <div>
                        <label
                          htmlFor="review-notes"
                          className="block text-xs font-bold text-[#0F172A] mb-1.5"
                        >
                          Catatan Reviewer Admin
                        </label>
                        <textarea
                          id="review-notes"
                          rows={3}
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          placeholder="Tulis catatan verifikasi atau poin yang perlu direvisi..."
                          className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleApproveAndPublish}
                        className="tka-btn w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold disabled:opacity-50 cursor-pointer"
                      >
                        Setujui &amp; Publikasikan ke Bank Soal
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReview('REQUEST_CHANGES')}
                          className="min-h-[40px] px-3 py-2 rounded-xl border border-[#B91C1C] text-[#B91C1C] hover:bg-[#FEF2F2] text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          Minta Revisi
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleReview('APPROVE')}
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                        >
                          Setujui Saja
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {detail.status === 'APPROVED' && (
                <div className="space-y-3">
                  {isAdmin ? (
                    <>
                      <p className="text-xs text-[#475569] leading-relaxed">
                        Soal telah disetujui. Publikasikan agar masuk ke Bank Soal aktif dan siap disusun ke paket try out.
                      </p>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handlePublish}
                        className="tka-btn w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
                      >
                        Publikasikan ke Bank Soal
                      </button>
                    </>
                  ) : (
                    <p className="text-xs text-[#047857] font-semibold leading-relaxed">
                      Usulan soalmu sudah disetujui Admin dan sedang menunggu publikasi final ke Bank Soal.
                    </p>
                  )}
                </div>
              )}

              {detail.status === 'PUBLISHED' && (
                <div className="space-y-3">
                  <p className="text-xs text-[#475569] leading-relaxed">
                    Soal versi ini aktif dipublikasikan dan bersifat terkunci demi menjaga integritas riwayat ujian. Untuk mengubah isi soal, buat versi baru.
                  </p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleNewVersion}
                      className="w-full min-h-[42px] px-4 py-2 rounded-full bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                    >
                      Buat Versi Baru (v{detail.version_no + 1})
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleArchive}
                        className="w-full min-h-[40px] px-4 py-2 rounded-full border border-[#CBD5E1] hover:border-[#B91C1C] text-[#64748B] hover:text-[#B91C1C] text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        Arsipkan Soal
                      </button>
                    )}
                  </div>
                </div>
              )}

              {(detail.status === 'ARCHIVED' || detail.status === 'SUPERSEDED') && (
                <p className="text-xs text-[#64748B] leading-relaxed">
                  Versi ini berstatus {labelQBStatus(detail.status)}. Anda dapat membuat versi draft baru jika ingin menggunakannya kembali.
                </p>
              )}
            </div>

            {/* Version History */}
            {detail.versions && detail.versions.length > 0 && (
              <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-5 space-y-3">
                <h2 className="text-sm font-extrabold text-[#0F172A]">Riwayat Versi</h2>
                <div className="divide-y divide-[#F1F5F9]">
                  {detail.versions.map((v) => {
                    const active = v.id === detail.version_id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => void loadData(v.id)}
                        className={`w-full text-left py-2.5 flex items-center justify-between gap-2 cursor-pointer ${
                          active ? 'font-bold' : 'opacity-80 hover:opacity-100'
                        }`}
                      >
                        <div>
                          <p className="text-xs font-extrabold text-[#0F172A]">
                            Versi {v.version_no} {active ? '(Aktif dibuka)' : ''}
                          </p>
                          <p className="text-[11px] text-[#64748B]">
                            {v.author_name || 'Tim Penyusun'} • {formatDateTimeID(v.updated_at)}
                          </p>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${toneQBStatus(v.status)}`}>
                          {labelQBStatus(v.status)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Review History */}
            <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-[#0F172A]">Riwayat Review</h2>
              {detail.reviews.length === 0 ? (
                <p className="text-xs text-[#64748B]">Belum ada catatan review pada versi ini.</p>
              ) : (
                <div className="divide-y divide-[#F1F5F9]">
                  {detail.reviews.map((rev) => (
                    <div key={rev.id} className="py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-[#0F172A]">
                          {rev.reviewer_name || 'Reviewer'}
                        </p>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            rev.decision === 'APPROVE'
                              ? 'bg-[#ECFDF5] text-[#047857]'
                              : 'bg-[#FEF2F2] text-[#B91C1C]'
                          }`}
                        >
                          {rev.decision === 'APPROVE' ? 'Disetujui' : 'Perlu Revisi'}
                        </span>
                      </div>
                      {rev.notes && <p className="text-xs text-[#475569] leading-relaxed">{rev.notes}</p>}
                      <p className="text-[10px] text-[#94A3B8]">{formatDateTimeID(rev.created_at)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

export default function SoalDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4 text-sm text-[#64748B]">
          Memuat detail soal...
        </div>
      }
    >
      <AppShell allowedRoles={['super_admin', 'guru']}>
        <SoalDetailInner />
      </AppShell>
    </Suspense>
  );
}
