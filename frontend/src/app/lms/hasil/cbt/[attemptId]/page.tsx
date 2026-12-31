'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { formatDateTimeID } from '@/lib/formatters';
import {
  apiMeGetAttemptResult,
  apiMeGetAttemptReview,
  apiMeListResults,
  FALLBACK_PILOT_RESULT,
  FALLBACK_PILOT_REVIEW,
  formatDurationMMSS,
  formatScoreDecimal,
  labelOutcome,
  labelResultState,
  loadLocalCanonicalResults,
  toneOutcome,
  toneResultState,
  type CanonicalResultDTO,
  type QuestionOutcome,
  type ResultReviewResponse,
} from '@/lib/results-api';
import {
  apiMeCreateMentoring,
  loadLocalMentoring,
  saveLocalMentoring,
} from '@/lib/payments-api';

type ResultTab = 'ringkasan' | 'kompetensi' | 'pembahasan' | 'riwayat';

function CanonicalResultContent() {
  const params = useParams<{ attemptId: string }>();
  const attemptId = params?.attemptId ?? '';

  const [activeTab, setActiveTab] = useState<ResultTab>('ringkasan');
  const [result, setResult] = useState<CanonicalResultDTO | null>(null);
  const [review, setReview] = useState<ResultReviewResponse | null>(null);
  const [reviewBlockedReason, setReviewBlockedReason] = useState<string | null>(null);
  const [history, setHistory] = useState<CanonicalResultDTO[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadingReview, setLoadingReview] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'ALL' | QuestionOutcome>('ALL');

  // Voluntary Mentoring Modal (End-to-End SMA Step 9 — E2E-07)
  const [mentoringOpen, setMentoringOpen] = useState(false);
  const [mentorType, setMentorType] = useState<'TEACHER' | 'PSYCHOLOGIST'>('TEACHER');
  const [mentorSchedule, setMentorSchedule] = useState('Sabtu, 10:00 WIB');
  const [mentorTopic, setMentorTopic] = useState('');
  const [mentorConsent, setMentorConsent] = useState(false);
  const [savingMentoring, setSavingMentoring] = useState(false);
  const [mentoringNotice, setMentoringNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!attemptId) return;
    setLoading(true);
    setErrorText(null);
    const [resApi, histApi] = await Promise.all([
      apiMeGetAttemptResult(attemptId),
      apiMeListResults(1, 20),
    ]);
    if (resApi.ok) {
      setResult(resApi.data);
    } else if (resApi.unreachable) {
      const localList = loadLocalCanonicalResults();
      const matched =
        localList.find((r) => r.attempt_id === attemptId) ?? {
          ...FALLBACK_PILOT_RESULT,
          attempt_id: attemptId,
        };
      setResult(matched);
    } else {
      setErrorText(resApi.detail);
      setResult(null);
    }

    if (histApi.ok) {
      setHistory(histApi.data.items);
    } else if (histApi.unreachable) {
      setHistory(loadLocalCanonicalResults());
    }
    setLoading(false);
  }, [attemptId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const ensureReviewLoaded = useCallback(async () => {
    if (!attemptId || review || loadingReview) return;
    setLoadingReview(true);
    setReviewBlockedReason(null);
    const res = await apiMeGetAttemptReview(attemptId);
    if (res.ok) {
      setReview(res.data);
    } else if (res.unreachable) {
      setReview({ ...FALLBACK_PILOT_REVIEW, attempt_id: attemptId });
    } else {
      setReviewBlockedReason(res.detail);
    }
    setLoadingReview(false);
  }, [attemptId, loadingReview, review]);

  useEffect(() => {
    if (activeTab === 'pembahasan' && result?.state === 'READY') {
      ensureReviewLoaded();
    }
  }, [activeTab, ensureReviewLoaded, result?.state]);

  const filteredReviewItems = useMemo(() => {
    if (!review) return [];
    if (reviewFilter === 'ALL') return review.items;
    return review.items.filter((it) => it.outcome === reviewFilter);
  }, [review, reviewFilter]);

  const handleSubmitMentoring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mentorConsent || mentorTopic.trim().length < 5) return;
    setSavingMentoring(true);
    const res = await apiMeCreateMentoring({
      result_id: result?.result_id ?? null,
      mentor_type: mentorType,
      preferred_schedule: mentorSchedule.trim() || 'Jadwal fleksibel',
      topic_note: mentorTopic.trim(),
      consent_accepted: mentorConsent,
    });
    if (res.ok) {
      setMentoringNotice(
        `Permintaan bimbingan dengan ${
          mentorType === 'PSYCHOLOGIST' ? 'Psikolog Pendidikan' : 'Guru Pembimbing'
        } telah dicatat. Tim akan mengonfirmasi jadwalmu.`
      );
      setMentoringOpen(false);
      setMentorTopic('');
      setMentorConsent(false);
    } else if (res.unreachable) {
      const existing = loadLocalMentoring();
      saveLocalMentoring([
        {
          id: `mnt-${Date.now()}`,
          student_name: 'Alya Pratama',
          result_id: result?.result_id ?? null,
          mentor_type: mentorType,
          preferred_schedule: mentorSchedule.trim() || 'Jadwal fleksibel',
          topic_note: mentorTopic.trim(),
          consent_accepted: true,
          status: 'PENDING',
          created_at: new Date().toISOString(),
        },
        ...existing,
      ]);
      setMentoringNotice(
        `Permintaan bimbingan dengan ${
          mentorType === 'PSYCHOLOGIST' ? 'Psikolog Pendidikan' : 'Guru Pembimbing'
        } telah dicatat.`
      );
      setMentoringOpen(false);
      setMentorTopic('');
      setMentorConsent(false);
    }
    setSavingMentoring(false);
  };

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="space-y-6">
        {/* Breadcrumb & Page Title (matching Gambar 1, zero demo badge) */}
        <section className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B]">
            <Link href="/lms/paket" className="hover:text-[#B91C1C]">
              Try Out
            </Link>
            <span>›</span>
            <Link href="/lms/riwayat" className="hover:text-[#B91C1C]">
              Riwayat &amp; Hasil
            </Link>
            <span>›</span>
            <span className="text-[#0F172A]">Hasil Try Out</span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                Hasil {result?.package_title ?? 'Try Out'}
              </h1>
              <p className="text-sm text-[#475569] mt-0.5">
                Ringkasan hasil, capaian per mata pelajaran, dan rekomendasi belajar untuk meningkatkan kemampuanmu.
              </p>
            </div>
            {result?.submitted_at && (
              <span className="text-xs font-semibold text-[#64748B] shrink-0">
                Selesai: {formatDateTimeID(result.submitted_at)}
              </span>
            )}
          </div>
        </section>

        {loading ? (
          <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Menyiapkan rapor hasil try out...
          </div>
        ) : errorText || !result ? (
          <div className="bg-white rounded-3xl p-8 text-center space-y-4 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-base font-extrabold text-[#0F172A]">Hasil Belum Dapat Ditampilkan</p>
            <p className="text-sm text-[#64748B]">
              {errorText || 'Data hasil try out tidak ditemukan.'}
            </p>
            <Link
              href="/lms/riwayat"
              className="inline-flex min-h-[42px] items-center px-5 py-2 rounded-full bg-[#B91C1C] text-white text-sm font-bold"
            >
              ← Kembali ke Riwayat Try Out
            </Link>
          </div>
        ) : result.state !== 'READY' ? (
          /* RES-006: PENDING or FAILED never displayed as score 0 */
          <div className="bg-white rounded-3xl p-8 sm:p-10 text-center space-y-4 shadow-[0_8px_30px_rgba(15,23,42,0.05)] max-w-2xl mx-auto">
            <span
              className={`inline-flex px-3 py-1 rounded-full text-xs font-extrabold ${toneResultState(
                result.state
              )}`}
            >
              {labelResultState(result.state)}
            </span>
            <h2 className="text-xl font-extrabold text-[#0F172A]">
              {result.state === 'FAILED'
                ? 'Proses Penilaian Memerlukan Pemeriksaan'
                : 'Penilaian Sedang Diproses'}
            </h2>
            <p className="text-sm text-[#475569] leading-relaxed">
              {result.error_message ||
                'Jawabanmu telah tersimpan aman di server. Penilaian sedang disiapkan dan tidak pernah diubah menjadi nilai 0.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={loadData}
                className="min-h-[42px] px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold cursor-pointer"
              >
                Muat Ulang Status
              </button>
              <Link
                href="/lms/riwayat"
                className="min-h-[42px] px-5 py-2 rounded-full border border-[#CBD5E1] bg-white text-sm font-bold text-[#0F172A] inline-flex items-center"
              >
                Kembali ke Riwayat
              </Link>
            </div>
          </div>
        ) : (
          <>
            {/* 4 Clean Horizontal Tabs matching Gambar 1 */}
            <div
              role="tablist"
              aria-label="Bagian hasil try out"
              className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3"
            >
              {(
                [
                  { id: 'ringkasan', label: 'Ringkasan' },
                  { id: 'kompetensi', label: 'Kompetensi' },
                  { id: 'pembahasan', label: 'Pembahasan' },
                  { id: 'riwayat', label: `Riwayat (${history.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[42px] px-5 py-2 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
                    activeTab === tab.id
                      ? 'bg-[#B91C1C] text-white shadow-[0_6px_16px_rgba(185,28,28,0.2)]'
                      : 'bg-white text-[#334155] border border-[#E2E8F0] hover:bg-[#FFF5F5] hover:text-[#B91C1C]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* TAB 1: RINGKASAN (modeled directly on Gambar 1) */}
            {activeTab === 'ringkasan' && (
              <div className="space-y-5">
                {/* Top 2-Card Summary Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Left Card: Overall Score + Counts + Duration */}
                  <div className="lg:col-span-5 bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] flex flex-col sm:flex-row items-stretch sm:items-center gap-5">
                    <div className="rounded-2xl bg-[#FFF5F5] px-6 py-5 text-center sm:min-w-[180px] flex flex-col items-center justify-center">
                      <p className="text-xs font-extrabold text-[#334155]">Skor Keseluruhan</p>
                      <p className="mt-1.5 flex items-baseline justify-center gap-0.5 tabular-nums-mono">
                        <span className="text-5xl font-black text-[#B91C1C] tracking-tight">
                          {formatScoreDecimal(result.score)}
                        </span>
                        <span className="text-xl font-extrabold text-[#0F172A]">/100</span>
                      </p>
                      {result.predicate && (
                        <span className="mt-2.5 inline-flex items-center px-3 py-0.5 rounded-full bg-white text-xs font-extrabold text-[#B91C1C]">
                          {result.predicate}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 space-y-2.5 text-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-[#10B981] text-white inline-flex items-center justify-center text-xs font-extrabold shrink-0">
                          ✓
                        </span>
                        <span className="font-extrabold text-[#0F172A] tabular-nums-mono">
                          {result.counts?.correct ?? 0}
                        </span>
                        <span className="text-[#475569]">benar</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-[#B91C1C] text-white inline-flex items-center justify-center text-xs font-extrabold shrink-0">
                          ×
                        </span>
                        <span className="font-extrabold text-[#0F172A] tabular-nums-mono">
                          {result.counts?.incorrect ?? 0}
                        </span>
                        <span className="text-[#475569]">salah</span>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 h-5 rounded-full bg-[#94A3B8] text-white inline-flex items-center justify-center text-xs font-extrabold shrink-0">
                          −
                        </span>
                        <span className="font-extrabold text-[#0F172A] tabular-nums-mono">
                          {result.counts?.unanswered ?? 0}
                        </span>
                        <span className="text-[#475569]">
                          kosong (dari {result.counts?.total ?? 0} soal)
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 pt-1 border-t border-[#F1F5F9]">
                        <span className="w-5 h-5 rounded-full bg-[#F1F5F9] text-[#475569] inline-flex items-center justify-center text-[11px] font-extrabold shrink-0">
                          ◷
                        </span>
                        <span className="text-[#475569]">Durasi:</span>
                        <span className="font-extrabold text-[#0F172A] tabular-nums-mono">
                          {formatDurationMMSS(result.duration_seconds)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right Card: Subject Breakdown Bars */}
                  <div className="lg:col-span-7 bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] flex flex-col justify-center space-y-4">
                    <div className="divide-y divide-[#F1F5F9]">
                      {result.subject_breakdowns.map((subj) => (
                        <div
                          key={subj.dimension_id}
                          className="py-3 first:pt-0 last:pb-0 grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-4"
                        >
                          <p className="sm:col-span-4 text-sm font-extrabold text-[#0F172A] truncate">
                            {subj.label}
                          </p>
                          <div className="sm:col-span-5">
                            <div className="w-full h-3.5 rounded-full bg-[#E2E8F0] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#B91C1C] transition-all duration-500"
                                style={{ width: `${Math.min(100, Math.max(0, subj.score))}%` }}
                              />
                            </div>
                          </div>
                          <div className="sm:col-span-3 flex items-center sm:justify-end gap-2 tabular-nums-mono text-sm">
                            <span
                              className="font-extrabold text-[#B91C1C]"
                              title={`Skor tepat: ${formatScoreDecimal(subj.score)}%`}
                            >
                              {subj.score_rounded}%
                            </span>
                            <span className="text-xs font-semibold text-[#64748B]">
                              ({subj.correct_count}/{subj.question_count})
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#64748B]">
                      {result.predicate_note ||
                        'Predikat internal Garuda Cerdas; bukan nilai resmi TKA pemerintah.'}
                    </p>
                  </div>
                </div>

                {/* Primary CTA Row matching Gambar 1 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('pembahasan')}
                    className="min-h-[48px] px-6 py-3 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(185,28,28,0.22)] cursor-pointer"
                  >
                    <span>Lihat Pembahasan →</span>
                  </button>
                  <Link
                    href="/lms/latihan-ai"
                    className="min-h-[48px] px-6 py-3 rounded-2xl bg-white hover:bg-[#FFF5F5] border-2 border-[#B91C1C] text-[#B91C1C] text-sm font-extrabold inline-flex items-center justify-center gap-2"
                  >
                    <span>Latihan Rekomendasi</span>
                  </Link>
                </div>

                {/* Prioritas Topik Akademik (Zero psychological conclusions — RES-012) */}
                <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#0F172A]">
                      Prioritas Topik Akademik
                    </h2>
                    <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                      Topik yang paling disarankan untuk kamu pelajari terlebih dahulu berdasarkan hasil try out ini.
                    </p>
                  </div>

                  <div className="divide-y divide-[#F1F5F9]">
                    {result.topic_priorities.map((tp) => (
                      <div
                        key={tp.competency_id}
                        className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-[#FEF2F2] text-[#B91C1C] text-xs font-extrabold inline-flex items-center justify-center shrink-0 tabular-nums-mono">
                            {tp.rank}
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FFF5F5] text-[#B91C1C] text-xs font-bold shrink-0">
                            {tp.subject_name}
                          </span>
                          <span className="text-sm font-extrabold text-[#0F172A]">
                            {tp.competency_name}
                          </span>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0 pl-9 sm:pl-0">
                          <span className="text-xs font-bold text-[#475569] tabular-nums-mono">
                            {formatScoreDecimal(tp.score)}% ({tp.correct_count}/{tp.question_count} soal)
                          </span>
                          {tp.limited_data && (
                            <span className="px-2 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] text-[11px] font-bold">
                              Data terbatas
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {result.evidence_notice && (
                    <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-[#1E3A8A]">
                      <span className="font-extrabold shrink-0">ⓘ</span>
                      <p className="font-medium">{result.evidence_notice}</p>
                    </div>
                  )}
                </section>

                {/* Optional Mentoring & Next Try Out Strip (End-to-End SMA Steps 9 & 10 — E2E-07, E2E-08) */}
                <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-2 pt-1">
                  <div className="space-y-0.5">
                    <p className="text-sm font-extrabold text-[#0F172A]">
                      Ingin berdiskusi lebih lanjut atau lanjut try out berikutnya?
                    </p>
                    <p className="text-xs text-[#64748B]">
                      Bimbingan bersifat sukarela dan tidak memengaruhi akses try out kamu.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setMentoringOpen(true)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#CBD5E1] hover:border-[#FECACA] text-xs sm:text-sm font-bold text-[#0F172A] hover:text-[#B91C1C] cursor-pointer"
                    >
                      Minta Bimbingan (Opsional)
                    </button>
                    <Link
                      href="/lms/paket"
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs sm:text-sm font-bold inline-flex items-center"
                    >
                      Try Out Berikutnya →
                    </Link>
                  </div>
                </section>

                {mentoringNotice && (
                  <div
                    role="status"
                    className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-xs sm:text-sm font-semibold text-[#047857]"
                  >
                    {mentoringNotice}
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: KOMPETENSI */}
            {activeTab === 'kompetensi' && (
              <div className="space-y-5">
                <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                  <div className="pb-3 border-b border-[#F1F5F9]">
                    <h2 className="text-base font-extrabold text-[#0F172A]">
                      Rincian Capaian per Kompetensi
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Dihitung dari poin diraih dibagi poin maksimum tiap kelompok kompetensi.
                    </p>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#64748B]">
                          <th className="py-2.5 pr-4 font-extrabold">Kompetensi</th>
                          <th className="py-2.5 pr-4 font-extrabold">Mata Pelajaran</th>
                          <th className="py-2.5 pr-4 font-extrabold text-right">Jumlah Soal</th>
                          <th className="py-2.5 pr-4 font-extrabold text-right">Poin</th>
                          <th className="py-2.5 font-extrabold text-right">Capaian</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {result.competency_breakdowns.map((c) => (
                          <tr key={c.dimension_id} className="hover:bg-[#F8FAFC]">
                            <td className="py-3 pr-4 font-bold text-[#0F172A]">
                              <span>{c.label}</span>
                              {c.limited_data && (
                                <span className="ml-2 px-2 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] text-[10px] font-bold">
                                  Data terbatas
                                </span>
                              )}
                            </td>
                            <td className="py-3 pr-4 text-[#475569]">
                              {String(c.meta?.subject_name ?? '—')}
                            </td>
                            <td className="py-3 pr-4 text-right tabular-nums-mono">
                              {c.correct_count}/{c.question_count} benar
                            </td>
                            <td className="py-3 pr-4 text-right tabular-nums-mono text-[#475569]">
                              {formatScoreDecimal(c.earned_points)} / {formatScoreDecimal(c.max_points)}
                            </td>
                            <td className="py-3 text-right font-extrabold tabular-nums-mono text-[#B91C1C]">
                              {formatScoreDecimal(c.score)}%
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-3">
                    <h3 className="text-sm font-extrabold text-[#0F172A]">Berdasarkan Bentuk Soal</h3>
                    <div className="divide-y divide-[#F1F5F9] text-sm">
                      {result.format_breakdowns.map((f) => (
                        <div key={f.dimension_id} className="py-2.5 flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#334155]">{f.label}</span>
                          <span className="font-extrabold tabular-nums-mono text-[#0F172A]">
                            {formatScoreDecimal(f.score)}%{' '}
                            <span className="text-xs font-normal text-[#64748B]">
                              ({f.correct_count}/{f.question_count})
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-3">
                    <h3 className="text-sm font-extrabold text-[#0F172A]">Berdasarkan Tingkat Kesulitan</h3>
                    <div className="divide-y divide-[#F1F5F9] text-sm">
                      {result.difficulty_breakdowns.map((d) => (
                        <div key={d.dimension_id} className="py-2.5 flex items-center justify-between gap-2">
                          <span className="font-semibold text-[#334155]">{d.label}</span>
                          <span className="font-extrabold tabular-nums-mono text-[#0F172A]">
                            {formatScoreDecimal(d.score)}%{' '}
                            <span className="text-xs font-normal text-[#64748B]">
                              ({d.correct_count}/{d.question_count})
                            </span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            )}

            {/* TAB 3: PEMBAHASAN (Release-Policy Gated — RES-007 & RES-009) */}
            {activeTab === 'pembahasan' && (
              <div className="space-y-4">
                {loadingReview ? (
                  <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
                    Memuat pembahasan per soal...
                  </div>
                ) : reviewBlockedReason ? (
                  <div className="bg-white rounded-3xl p-8 text-center space-y-2 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
                    <p className="text-base font-extrabold text-[#0F172A]">Pembahasan Belum Dibuka</p>
                    <p className="text-sm text-[#64748B]">{reviewBlockedReason}</p>
                  </div>
                ) : !review ? (
                  <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
                    Data pembahasan belum tersedia.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          { id: 'ALL', label: `Semua (${review.items.length})` },
                          {
                            id: 'CORRECT',
                            label: `Benar (${review.items.filter((i) => i.outcome === 'CORRECT').length})`,
                          },
                          {
                            id: 'INCORRECT',
                            label: `Salah (${review.items.filter((i) => i.outcome === 'INCORRECT').length})`,
                          },
                          {
                            id: 'UNANSWERED',
                            label: `Kosong (${review.items.filter((i) => i.outcome === 'UNANSWERED').length})`,
                          },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setReviewFilter(f.id)}
                          className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                            reviewFilter === f.id
                              ? 'bg-[#0F172A] text-white'
                              : 'bg-white text-[#475569] border border-[#E2E8F0] hover:bg-[#F8FAFC]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-4">
                      {filteredReviewItems.map((item) => (
                        <article
                          key={item.attempt_question_id}
                          className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-lg bg-[#0F172A] text-white text-xs font-extrabold tabular-nums-mono">
                                Soal #{item.position}
                              </span>
                              <span className="text-xs font-bold text-[#B91C1C]">
                                {item.subject_name}
                              </span>
                              <span className="text-xs text-[#64748B]">• {item.competency_name}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${toneOutcome(
                                  item.outcome
                                )}`}
                              >
                                {labelOutcome(item.outcome)}
                              </span>
                              <span className="text-xs font-extrabold text-[#0F172A] tabular-nums-mono">
                                {formatScoreDecimal(item.earned_points)} /{' '}
                                {formatScoreDecimal(item.max_points)} poin
                              </span>
                            </div>
                          </div>

                          <div
                            className="prose prose-sm max-w-none text-[#0F172A]"
                            dangerouslySetInnerHTML={{ __html: item.stem_html }}
                          />

                          <div className="space-y-2">
                            {item.options.map((opt) => {
                              const ringClass = opt.is_correct
                                ? 'bg-[#ECFDF5] border-[#6EE7B7] text-[#065F46]'
                                : opt.is_selected && !opt.is_correct
                                ? 'bg-[#FEF2F2] border-[#FCA5A5] text-[#991B1B]'
                                : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#334155]';
                              return (
                                <div
                                  key={opt.id}
                                  className={`rounded-xl border px-3.5 py-2.5 flex items-start justify-between gap-3 text-sm ${ringClass}`}
                                >
                                  <div className="flex items-start gap-2.5 min-w-0">
                                    <span className="font-extrabold shrink-0">{opt.label}.</span>
                                    <div
                                      className="prose prose-sm max-w-none"
                                      dangerouslySetInnerHTML={{ __html: opt.content_html }}
                                    />
                                  </div>
                                  <div className="flex items-center gap-1.5 shrink-0 text-[11px] font-extrabold">
                                    {opt.is_selected && <span>Jawabanmu</span>}
                                    {opt.is_correct && <span>✓ Kunci</span>}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {item.explanation_html && (
                            <div className="rounded-2xl bg-[#F8FAFC] px-4 py-3.5 space-y-1">
                              <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
                                Pembahasan
                              </p>
                              <div
                                className="prose prose-sm max-w-none text-[#334155]"
                                dangerouslySetInnerHTML={{ __html: item.explanation_html }}
                              />
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* TAB 4: RIWAYAT */}
            {activeTab === 'riwayat' && (
              <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                <div className="pb-3 border-b border-[#F1F5F9]">
                  <h2 className="text-base font-extrabold text-[#0F172A]">Riwayat Hasil Try Out</h2>
                  <p className="text-xs text-[#64748B]">
                    Bandingkan perkembangan skor dari beberapa sesi try out yang sudah kamu selesaikan.
                  </p>
                </div>

                <div className="divide-y divide-[#F1F5F9]">
                  {history.map((h) => (
                    <div
                      key={h.attempt_id}
                      className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-extrabold text-[#0F172A]">{h.package_title}</p>
                        <p className="text-xs text-[#64748B]">
                          Percobaan ke-{h.attempt_no} •{' '}
                          {h.submitted_at ? formatDateTimeID(h.submitted_at) : '—'} • Durasi{' '}
                          {formatDurationMMSS(h.duration_seconds)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="px-3 py-1 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-xs font-extrabold tabular-nums-mono">
                          {h.score !== null ? `${formatScoreDecimal(h.score)}/100` : labelResultState(h.state)}
                        </span>
                        {h.attempt_id === result.attempt_id ? (
                          <span className="text-xs font-bold text-[#64748B]">Sedang dibuka</span>
                        ) : (
                          <Link
                            href={`/lms/hasil/cbt/${encodeURIComponent(h.attempt_id)}`}
                            className="text-xs font-bold text-[#B91C1C] hover:underline"
                          >
                            Buka Rapor →
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* Voluntary Consent-Gated Mentoring Modal (E2E-07) */}
        {mentoringOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/50"
              onClick={() => setMentoringOpen(false)}
              aria-hidden="true"
            />
            <form
              onSubmit={handleSubmitMentoring}
              role="dialog"
              aria-modal="true"
              aria-label="Ajukan bimbingan sukarela"
              className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-extrabold text-[#0F172A]">
                    Permintaan Bimbingan (Opsional)
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Pilih pendamping akademik atau psikolog pendidikan secara sukarela.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMentoringOpen(false)}
                  className="min-h-[34px] min-w-[34px] rounded-xl bg-[#F1F5F9] text-[#475569] font-bold cursor-pointer"
                >
                  ×
                </button>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <label htmlFor="mentor-type" className="block text-xs font-bold text-[#334155] mb-1">
                    Pilih Pendamping
                  </label>
                  <select
                    id="mentor-type"
                    value={mentorType}
                    onChange={(e) => setMentorType(e.target.value as 'TEACHER' | 'PSYCHOLOGIST')}
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                  >
                    <option value="TEACHER">Guru Pembimbing Akademik</option>
                    <option value="PSYCHOLOGIST">Psikolog Pendidikan (Konsultasi Belajar)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="mentor-schedule" className="block text-xs font-bold text-[#334155] mb-1">
                    Preferensi Jadwal
                  </label>
                  <input
                    id="mentor-schedule"
                    type="text"
                    required
                    value={mentorSchedule}
                    onChange={(e) => setMentorSchedule(e.target.value)}
                    placeholder="Contoh: Sabtu, 10:00 WIB"
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="mentor-topic" className="block text-xs font-bold text-[#334155] mb-1">
                    Topik yang Ingin Dibahas
                  </label>
                  <textarea
                    id="mentor-topic"
                    required
                    minLength={5}
                    rows={3}
                    value={mentorTopic}
                    onChange={(e) => setMentorTopic(e.target.value)}
                    placeholder="Contoh: Ingin membahas strategi soal Persamaan Linear & manajemen waktu."
                    className="w-full rounded-xl border border-[#CBD5E1] p-3 text-sm"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={mentorConsent}
                    onChange={(e) => setMentorConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#B91C1C] shrink-0"
                  />
                  <span>
                    Saya menyetujui secara sukarela agar ringkasan capaian akademik try out ini dibagikan secara terbatas kepada pendamping yang saya pilih.
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMentoringOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#F1F5F9] text-xs font-bold text-[#334155] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingMentoring || !mentorConsent || mentorTopic.trim().length < 5}
                  className="min-h-[40px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingMentoring ? 'Mengirim...' : 'Kirim Permintaan'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function LMSCanonicalResultPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FFF9F9] text-sm text-[#475569]">
          Memuat hasil try out...
        </div>
      }
    >
      <CanonicalResultContent />
    </Suspense>
  );
}
