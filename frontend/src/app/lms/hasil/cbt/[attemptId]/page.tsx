'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AIModelTooltip } from '@/components/AIModelTooltip';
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
  loadLocalCanonicalReview,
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
import {
  apiMeGetStudyPlanner,
  apiMeUpdateStudyPlannerProfile,
  INDONESIAN_CAMPUS_OPTIONS,
  loadLocalStudyPlannerDashboard,
  saveLocalStudyPlannerProfile,
  type StudyPlannerDashboardDTO,
} from '@/lib/study-planner-api';

type ResultTab = 'ringkasan' | 'kompetensi' | 'pembahasan' | 'target_prodi' | 'riwayat';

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

  // Section 7: AI Career & Study Planner state
  const [planner, setPlanner] = useState<StudyPlannerDashboardDTO | null>(null);
  const [explorationMode, setExplorationMode] = useState<'UNDECIDED' | 'TARGETED'>('UNDECIDED');
  const [targetProgramId, setTargetProgramId] = useState<string>('');
  const [targetInstitution, setTargetInstitution] = useState<string>('');
  const [targetYear, setTargetYear] = useState<number>(2027);
  const [targetScore, setTargetScore] = useState<number>(80);
  const [weeklyHours, setWeeklyHours] = useState<number>(4);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [savingPlanner, setSavingPlanner] = useState(false);
  const [plannerNotice, setPlannerNotice] = useState<string | null>(null);

  // Voluntary Mentoring Modal (End-to-End SMA Step 9 — E2E-07)
  const [mentoringOpen, setMentoringOpen] = useState(false);
  const [mentorType, setMentorType] = useState<'TEACHER' | 'PSYCHOLOGIST'>('TEACHER');
  const [mentorSchedule, setMentorSchedule] = useState('Sabtu, 10:00 WIB');
  const [mentorTopic, setMentorTopic] = useState('');
  const [mentorConsent, setMentorConsent] = useState(false);
  const [savingMentoring, setSavingMentoring] = useState(false);
  const [mentoringNotice, setMentoringNotice] = useState<string | null>(null);

  const hydratePlannerForm = useCallback((data: StudyPlannerDashboardDTO) => {
    setPlanner(data);
    setExplorationMode(data.goal.exploration_mode);
    setTargetProgramId(data.goal.target_program_id ?? '');
    setTargetInstitution(data.goal.target_institution_name ?? '');
    setTargetYear(data.goal.target_year ?? 2027);
    setTargetScore(data.goal.target_score ?? 80);
    setWeeklyHours(data.goal.weekly_study_hours ?? 4);
    setSelectedInterests(data.interest_profile.interest_tags ?? []);
  }, []);

  const loadData = useCallback(async () => {
    if (!attemptId) return;
    setLoading(true);
    setErrorText(null);
    const [resApi, histApi, plannerApi] = await Promise.all([
      apiMeGetAttemptResult(attemptId),
      apiMeListResults(1, 20),
      apiMeGetStudyPlanner(),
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

    if (plannerApi.ok) {
      hydratePlannerForm(plannerApi.data);
    } else if (plannerApi.unreachable) {
      hydratePlannerForm(loadLocalStudyPlannerDashboard());
    }
    setLoading(false);
  }, [attemptId, hydratePlannerForm]);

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
      const saved = loadLocalCanonicalReview(attemptId);
      setReview(saved ?? { ...FALLBACK_PILOT_REVIEW, attempt_id: attemptId });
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

  const strengthsAndGaps = useMemo(() => {
    const comps = result?.competency_breakdowns ?? [];
    const sorted = [...comps].sort((a, b) => b.score - a.score);
    const strengths = sorted.filter((c) => c.score >= 70).slice(0, 3);
    const weaknesses = [...comps].sort((a, b) => a.score - b.score).filter((c) => c.score < 70).slice(0, 3);
    return { strengths, weaknesses };
  }, [result?.competency_breakdowns]);

  const toggleInterestTag = (tag: string) => {
    setSelectedInterests((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 4) return prev;
      return [...prev, tag];
    });
  };

  const handleSavePlannerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPlanner(true);
    setPlannerNotice(null);
    const chosenProg = planner?.programs_catalog.find((p) => p.id === targetProgramId) ?? null;
    const payload = {
      exploration_mode: explorationMode,
      target_program_id: explorationMode === 'TARGETED' && chosenProg ? chosenProg.id : null,
      target_program_label: explorationMode === 'TARGETED' ? chosenProg?.name ?? null : null,
      target_institution_name:
        explorationMode === 'TARGETED' && targetInstitution.trim()
          ? targetInstitution.trim()
          : null,
      target_year: targetYear,
      target_score: targetScore,
      weekly_study_hours: weeklyHours,
      interest_tags: selectedInterests,
      learning_style: 'LATIHAN_BERTAHAP',
    };
    const res = await apiMeUpdateStudyPlannerProfile(payload);
    if (res.ok) {
      hydratePlannerForm(res.data);
      setPlannerNotice('Preferensi belajar & minat studi tersimpan. Opsi eksplorasi diperbarui.');
    } else if (res.unreachable) {
      const updated = saveLocalStudyPlannerProfile(payload);
      hydratePlannerForm(updated);
      setPlannerNotice('Preferensi belajar & minat studi tersimpan. Opsi eksplorasi diperbarui.');
    } else {
      setPlannerNotice(res.detail);
    }
    setSavingPlanner(false);
  };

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
            {/* 5 Clean Horizontal Tabs */}
            <div
              role="tablist"
              aria-label="Bagian hasil try out"
              className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3"
            >
              {(
                [
                  { id: 'ringkasan', label: 'Ringkasan & Analisis' },
                  { id: 'kompetensi', label: 'Kompetensi' },
                  { id: 'pembahasan', label: 'Pembahasan' },
                  { id: 'target_prodi', label: 'Target & Prodi' },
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

                {/* Primary CTA Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <Link
                    href={`/lms/latihan-ai?fromAttempt=${encodeURIComponent(attemptId)}&auto=1`}
                    className="min-h-[48px] px-6 py-3 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(185,28,28,0.22)]"
                  >
                    <span>Latihan Variasi Soal Baru (Salah → Angka Baru) →</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setActiveTab('pembahasan')}
                    className="min-h-[48px] px-6 py-3 rounded-2xl bg-white hover:bg-[#FFF5F5] border-2 border-[#B91C1C] text-[#B91C1C] text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>Lihat Pembahasan Lengkap</span>
                  </button>
                </div>

                {/* Analisis & Rekomendasi AI dari Hasil Try Out */}
                <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-extrabold text-[#0F172A]">
                          Analisis &amp; Rekomendasi AI dari Hasil Try Out
                        </h2>
                        <AIModelTooltip variant="result_analysis" />
                      </div>
                      <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                        Peta kekuatan akademik, topik prioritas, dan saran strategi belajar yang dianalisis AI dari hasil try out ini.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('target_prodi')}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#FFF5F5] hover:bg-[#FEF2F2] text-[#B91C1C] text-xs font-extrabold cursor-pointer self-start sm:self-auto"
                    >
                      Eksplorasi Target &amp; Prodi →
                    </button>
                  </div>

                  {planner?.target_evaluation_insight?.headline && (
                    <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] px-4 py-3 text-xs sm:text-sm font-semibold text-[#78350F] leading-relaxed">
                      {planner.target_evaluation_insight.headline}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="space-y-2.5">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#047857]">
                        Kompetensi Terkuat
                      </p>
                      {strengthsAndGaps.strengths.length > 0 ? (
                        <ul className="divide-y divide-[#F1F5F9] text-sm">
                          {strengthsAndGaps.strengths.map((c) => (
                            <li key={c.dimension_id} className="py-2 flex items-center justify-between gap-2">
                              <span className="font-bold text-[#0F172A]">{c.label}</span>
                              <span className="font-extrabold text-[#047857] tabular-nums-mono shrink-0">
                                {formatScoreDecimal(c.score)}%
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#64748B]">
                          Terus bangun penguasaan bertahap melalui latihan variasi soal baru.
                        </p>
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                        Perlu Latihan Variasi Baru
                      </p>
                      {strengthsAndGaps.weaknesses.length > 0 ? (
                        <ul className="divide-y divide-[#F1F5F9] text-sm">
                          {strengthsAndGaps.weaknesses.map((c) => (
                            <li key={c.dimension_id} className="py-2 flex items-center justify-between gap-2">
                              <span className="font-bold text-[#0F172A]">{c.label}</span>
                              <span className="font-extrabold text-[#B91C1C] tabular-nums-mono shrink-0">
                                {formatScoreDecimal(c.score)}%
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-xs text-[#047857] font-semibold">
                          Seluruh kompetensi pada sesi ini sudah mencapai target ≥ 70%.
                        </p>
                      )}
                    </div>
                  </div>

                  {planner && planner.study_strategy_notes.length > 0 && (
                    <div className="pt-4 border-t border-[#F1F5F9] space-y-3">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">
                        Observasi Pola Pengerjaan &amp; Rencana Aksi
                      </p>
                      <div className="divide-y divide-[#F1F5F9]">
                        {planner.study_strategy_notes.map((note, idx) => (
                          <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155] text-[11px] font-bold">
                                {note.category}
                              </span>
                              <p className="text-sm font-extrabold text-[#0F172A]">{note.title}</p>
                            </div>
                            <p className="text-xs text-[#475569]">{note.observation}</p>
                            <p className="text-xs font-semibold text-[#0F766E]">
                              Langkah disarankan: {note.action}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </section>

                {/* Prioritas Topik Akademik (Zero psychological conclusions — RES-012) */}
                <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-extrabold text-[#0F172A]">
                        Prioritas Topik Akademik
                      </h2>
                      <AIModelTooltip variant="topic_priority" />
                    </div>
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

            {/* TAB 4: TARGET & PRODI (Section 7 — AI Career & Study Planner SMA ke Perguruan Tinggi) */}
            {activeTab === 'target_prodi' && planner && (
              <div className="space-y-6">
                {/* Guardrail Notice (E2E-14: Non-diagnostic, non-exclusionary) */}
                <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] px-4 py-3.5 flex items-start gap-2.5 text-xs sm:text-sm text-[#1E3A8A]">
                  <span className="font-extrabold shrink-0">ⓘ</span>
                  <p className="font-medium">{planner.evidence_summary.disclaimer}</p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Left: Target Saya & Minat Belajar (Optional, Reversible) */}
                  <form
                    onSubmit={handleSavePlannerProfile}
                    className="lg:col-span-5 bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-5"
                  >
                    <div>
                      <h2 className="text-base font-extrabold text-[#0F172A]">
                        Target Studi &amp; Minat Belajar
                      </h2>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Opsional dan dapat diubah kapan saja. Kamu tetap bebas memilih mode eksplorasi jika belum menentukan jurusan.
                      </p>
                    </div>

                    {/* Mode Toggle */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setExplorationMode('UNDECIDED')}
                        className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer border ${
                          explorationMode === 'UNDECIDED'
                            ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                            : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#FFF5F5]'
                        }`}
                      >
                        Belum Tahu / Eksplorasi
                      </button>
                      <button
                        type="button"
                        onClick={() => setExplorationMode('TARGETED')}
                        className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-extrabold cursor-pointer border ${
                          explorationMode === 'TARGETED'
                            ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                            : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#FFF5F5]'
                        }`}
                      >
                        Sudah Punya Target
                      </button>
                    </div>

                    {explorationMode === 'TARGETED' && (
                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor="planner-prog"
                            className="block text-xs font-bold text-[#334155] mb-1"
                          >
                            Program Studi Tujuan
                          </label>
                          <select
                            id="planner-prog"
                            value={targetProgramId}
                            onChange={(e) => setTargetProgramId(e.target.value)}
                            className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm bg-white"
                          >
                            <option value="">Pilih program studi...</option>
                            {planner.programs_catalog.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} ({p.field})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label
                            htmlFor="planner-inst"
                            className="block text-xs font-bold text-[#334155] mb-1"
                          >
                            Perguruan Tinggi / Kampus Impian (Opsional)
                          </label>
                          <select
                            id="planner-inst"
                            value={
                              INDONESIAN_CAMPUS_OPTIONS.includes(targetInstitution)
                                ? targetInstitution
                                : targetInstitution
                                ? '__CUSTOM__'
                                : ''
                            }
                            onChange={(e) => {
                              const v = e.target.value;
                              if (v === '__CUSTOM__') setTargetInstitution(' ');
                              else setTargetInstitution(v);
                            }}
                            className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm bg-white"
                          >
                            <option value="">Belum memilih universitas tertentu</option>
                            {INDONESIAN_CAMPUS_OPTIONS.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                            <option value="__CUSTOM__">Universitas lainnya...</option>
                          </select>
                          {targetInstitution &&
                            !INDONESIAN_CAMPUS_OPTIONS.includes(targetInstitution) && (
                              <input
                                type="text"
                                value={targetInstitution.trimStart()}
                                onChange={(e) => setTargetInstitution(e.target.value)}
                                placeholder="Ketik nama universitas tujuanmu..."
                                className="mt-2 w-full min-h-[40px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                              />
                            )}
                          <p className="text-[11px] text-[#64748B] mt-1">
                            Nama universitas/PTN/PTS incaranmu (misal UI, ITB, UGM).
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-3 gap-2.5">
                      <div>
                        <label
                          htmlFor="planner-year"
                          className="block text-[11px] font-bold text-[#334155] mb-1"
                        >
                          Tahun Masuk
                        </label>
                        <input
                          id="planner-year"
                          type="number"
                          min={2025}
                          max={2032}
                          value={targetYear}
                          onChange={(e) => setTargetYear(Number(e.target.value) || 2027)}
                          className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] px-2.5 text-sm tabular-nums-mono"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="planner-score"
                          className="block text-[11px] font-bold text-[#334155] mb-1"
                        >
                          Target Skor
                        </label>
                        <input
                          id="planner-score"
                          type="number"
                          min={50}
                          max={100}
                          value={targetScore}
                          onChange={(e) => setTargetScore(Number(e.target.value) || 80)}
                          className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] px-2.5 text-sm tabular-nums-mono"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="planner-hours"
                          className="block text-[11px] font-bold text-[#334155] mb-1"
                        >
                          Jam/Minggu
                        </label>
                        <input
                          id="planner-hours"
                          type="number"
                          min={1}
                          max={30}
                          value={weeklyHours}
                          onChange={(e) => setWeeklyHours(Number(e.target.value) || 4)}
                          className="w-full min-h-[40px] rounded-xl border border-[#CBD5E1] px-2.5 text-sm tabular-nums-mono"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-bold text-[#334155]">
                        Minat Belajar (pilih hingga 4 topik)
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {planner.interest_tag_options.map((tag) => {
                          const active = selectedInterests.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => toggleInterestTag(tag)}
                              className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#0F172A] text-white'
                                  : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#FEF2F2] hover:text-[#B91C1C]'
                              }`}
                            >
                              {active ? `✓ ${tag}` : tag}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {plannerNotice && (
                      <p className="text-xs font-semibold text-[#047857] bg-[#ECFDF5] rounded-xl px-3 py-2">
                        {plannerNotice}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={savingPlanner}
                      className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {savingPlanner ? 'Menyimpan...' : 'Simpan & Perbarui Eksplorasi'}
                    </button>
                  </form>

                  {/* Right: Explainable Exploration Options & Weekly Plan */}
                  <div className="lg:col-span-7 space-y-5">
                    <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                      <div className="pb-3 border-b border-[#F1F5F9]">
                        <h2 className="text-base font-extrabold text-[#0F172A]">
                          Opsi Eksplorasi Program Studi
                        </h2>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          Disusun transparan dari minat yang kamu pilih dan penguatan mata pelajaran terkait — bukan penentu kelulusan.
                        </p>
                      </div>

                      <div className="divide-y divide-[#F1F5F9]">
                        {planner.recommended_programs.map((prog) => (
                          <div key={prog.program_id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                                  {prog.name}
                                </p>
                                <p className="text-xs font-semibold text-[#B91C1C]">{prog.field}</p>
                              </div>
                              <a
                                href={prog.source_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-bold text-[#0F766E] hover:underline"
                              >
                                Referensi PDDIKTI ↗
                              </a>
                            </div>

                            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                              {prog.description}
                            </p>

                            <ul className="space-y-1 text-xs text-[#334155]">
                              {(prog.match_reasons ?? []).map((r, idx) => (
                                <li key={idx} className="flex items-start gap-1.5">
                                  <span className="text-[#047857] font-extrabold">•</span>
                                  <span>{r}</span>
                                </li>
                              ))}
                            </ul>

                            <p className="text-[11px] text-[#64748B] italic">
                              {prog.limitation_note || ''}
                            </p>
                          </div>
                        ))}
                      </div>
                    </section>

                    {/* Weekly Study Plan */}
                    <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                        <div>
                          <h3 className="text-base font-extrabold text-[#0F172A]">
                            Rencana Belajar Minggu Ini ({weeklyHours} jam/minggu)
                          </h3>
                          <p className="text-xs text-[#64748B]">
                            Fokus pada topik prioritas dari hasil try out terakhirmu.
                          </p>
                        </div>
                        <Link
                          href={`/lms/latihan-ai?fromAttempt=${encodeURIComponent(attemptId)}&auto=1`}
                          className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold inline-flex items-center"
                        >
                          Mulai Latihan Variasi →
                        </Link>
                      </div>

                      <div className="divide-y divide-[#F1F5F9]">
                        {planner.learning_plan.map((item) => (
                          <div key={item.step} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                            <span className="w-6 h-6 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums-mono">
                              {item.step}
                            </span>
                            <div className="space-y-0.5">
                              <p className="text-sm font-extrabold text-[#0F172A]">{item.task}</p>
                              <p className="text-xs text-[#64748B]">
                                {item.subject_name} • {item.reason}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 5: RIWAYAT */}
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
