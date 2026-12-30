'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AdaptivePreviewModal } from '@/components/AdaptivePreviewModal';
import { MASCOT_POSES } from '@/components/BrandLogo';
import { LottieBadge } from '@/components/LottieBadge';
import { useTKA } from '@/components/TKAProvider';
import {
  IconAlert,
  IconBook,
  IconChart,
  IconCheck,
  IconClose,
  IconTarget,
} from '@/components/Icons';
import {
  formatDateTimeID,
  formatDuration,
  labelFormat,
  labelMasteryStatus,
  masteryStatusTone,
  subjectChipTone,
  tkaCategoryTone,
} from '@/lib/formatters';
import { classifyMasteryStatus, generateAdaptiveExamPackage } from '@/lib/ai-engine';
import type { ExamPackage, Question } from '@/types/tka';

type ResultTab = 'overview' | 'ai' | 'pembahasan';

function LMSHasilUjianContent() {
  const params = useParams<{ attemptId: string }>();
  const attemptId = params?.attemptId ?? '';
  const router = useRouter();
  const { store, currentUser, getStudentProfile, createAdaptivePractice } = useTKA();

  const [activeTab, setActiveTab] = useState<ResultTab>('overview');
  const [reviewFilter, setReviewFilter] = useState<'all' | 'incorrect' | 'correct'>('all');
  const [selectedQuestionId, setSelectedQuestionId] = useState<string | null>(null);
  const [revealedExplanationIds, setRevealedExplanationIds] = useState<Record<string, boolean>>({});
  const [adaptiveCount, setAdaptiveCount] = useState<number>(8);
  const [generatedAdaptive, setGeneratedAdaptive] = useState<ExamPackage | null>(null);

  const attempt = useMemo(
    () => store.attempts.find((a) => a.id === attemptId) ?? null,
    [attemptId, store.attempts]
  );

  const questionMap = useMemo(
    () => new Map(store.questions.map((q) => [q.id, q])),
    [store.questions]
  );
  const subjectMap = useMemo(
    () => new Map(store.subjects.map((s) => [s.id, s.name])),
    [store.subjects]
  );

  const studentProfile = useMemo(() => {
    if (!currentUser) return null;
    return getStudentProfile(currentUser.id);
  }, [currentUser, getStudentProfile]);

  const adaptivePlanPreview = useMemo(() => {
    if (!currentUser || !studentProfile || !attempt) return null;
    return generateAdaptiveExamPackage(
      currentUser,
      studentProfile,
      store.questions,
      store.subjects,
      store.attempts,
      adaptiveCount,
      attempt.submittedAt
    );
  }, [adaptiveCount, attempt, currentUser, store.attempts, store.questions, store.subjects, studentProfile]);

  const sessionSubtopics = useMemo(() => {
    if (!attempt) return [];
    const map = new Map<
      string,
      { subjectId: string; subtopic: string; subjectName: string; count: number; sum: number; timeSum: number }
    >();
    for (const r of attempt.evaluation.questionResults) {
      const key = `${r.subjectId}::${r.subtopic}`;
      const cur = map.get(key) ?? {
        subjectId: r.subjectId,
        subtopic: r.subtopic,
        subjectName: subjectMap.get(r.subjectId) ?? r.subjectId,
        count: 0,
        sum: 0,
        timeSum: 0,
      };
      cur.count += 1;
      cur.sum += r.scoreRatio;
      cur.timeSum += r.timeSpentSeconds;
      map.set(key, cur);
    }
    return Array.from(map.values())
      .map((item) => {
        const pct = Math.round((item.sum / item.count) * 100);
        return {
          ...item,
          pct,
          avgTime: Math.round(item.timeSum / item.count),
          status: classifyMasteryStatus(pct),
        };
      })
      .sort((a, b) => a.pct - b.pct);
  }, [attempt, subjectMap]);

  const handleLaunchAdaptiveNow = () => {
    const pkg = createAdaptivePractice(adaptiveCount);
    if (pkg) {
      router.push(`/lms/ujian/${pkg.id}`);
    }
  };

  const handleOpenPreviewModal = () => {
    const pkg = createAdaptivePractice(adaptiveCount);
    if (pkg) {
      setGeneratedAdaptive(pkg);
    }
  };

  if (!attempt || (currentUser && attempt.userId !== currentUser.id)) {
    return (
      <AppShell allowedRoles={['murid']} hideRightPanel>
        <div className="tka-card p-10 text-center space-y-4">
          <h1 className="text-lg font-extrabold text-[#0F172A]">Hasil Ujian Tidak Ditemukan</h1>
          <Link
            href="/lms"
            className="tka-btn min-h-[44px] inline-flex items-center px-6 py-2 rounded-full bg-[#B91C1C] text-white text-sm font-bold"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </AppShell>
    );
  }

  const weakSessionTopics = sessionSubtopics.filter((s) => s.status !== 'dikuasai');
  const adaptiveSummary = adaptivePlanPreview?.adaptiveSummary;
  const remediationPct = adaptiveSummary?.remediationSharePct ?? 70;
  const retentionPct = Math.max(0, 100 - remediationPct);
  const incorrectCount = attempt.evaluation.totalQuestions - attempt.evaluation.fullyCorrectCount;

  const allReviewRows = attempt.evaluation.questionResults.map((res, idx) => ({
    index: idx + 1,
    result: res,
    question: questionMap.get(res.questionId) as Question | undefined,
    answer: attempt.answers[res.questionId],
  }));

  const filteredReviewRows = allReviewRows.filter((row) => {
    if (reviewFilter === 'incorrect') return !row.result.isFullyCorrect;
    if (reviewFilter === 'correct') return row.result.isFullyCorrect;
    return true;
  });

  const activeReviewIndex = Math.max(
    0,
    filteredReviewRows.findIndex((r) => r.result.questionId === selectedQuestionId)
  );
  const activeReviewRow = filteredReviewRows[activeReviewIndex] ?? filteredReviewRows[0] ?? null;

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="space-y-5">
        {/* 1. Compact Celebratory Score Banner */}
        <section className="tka-card tka-hero-surface border-[#FECACA] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="hidden sm:flex w-16 h-16 rounded-2xl bg-white border border-[#FECACA] shadow-xs items-center justify-center shrink-0 p-1">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    attempt.evaluation.weightedScorePct >= 70
                      ? MASCOT_POSES.success
                      : MASCOT_POSES.cheer
                  }
                  alt={
                    attempt.evaluation.weightedScorePct >= 70
                      ? 'Maskot Garuda Cerdas merayakan hasil baik'
                      : 'Maskot Garuda Cerdas memberi semangat'
                  }
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 text-xs font-bold ${tkaCategoryTone(
                      attempt.evaluation.tkaCategory
                    )}`}
                  >
                    {attempt.evaluation.tkaCategory}
                  </span>
                  {attempt.isAdaptive && (
                    <span className="px-2.5 py-0.5 text-[11px] font-bold rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                      Adaptif AI
                    </span>
                  )}
                  <span className="text-[11px] text-[#64748B] tabular-nums-mono">
                    {formatDateTimeID(attempt.submittedAt)}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#0F172A] leading-snug">
                  {attempt.examTitle}
                </h1>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2.5 shrink-0">
              <div className="rounded-2xl bg-[#B91C1C] text-white px-3.5 py-2.5 text-center">
                <p className="text-xl sm:text-2xl font-extrabold tabular-nums-mono">
                  {attempt.evaluation.weightedScorePct}
                </p>
                <p className="text-[10px] font-semibold text-[#FEE2E2]">Skor TKA</p>
              </div>
              <div className="rounded-2xl bg-white border border-[#A7F3D0] px-3.5 py-2.5 text-center">
                <p className="text-xl sm:text-2xl font-extrabold text-[#0F766E] tabular-nums-mono">
                  {attempt.evaluation.fullyCorrectCount}/{attempt.evaluation.totalQuestions}
                </p>
                <p className="text-[10px] font-semibold text-[#0F766E]">Benar</p>
              </div>
              <div className="rounded-2xl bg-white border border-[#E2E8F0] px-3.5 py-2.5 text-center">
                <p className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums-mono">
                  {formatDuration(attempt.durationUsedSeconds)}
                </p>
                <p className="text-[10px] font-semibold text-[#64748B]">Durasi</p>
              </div>
            </div>
          </div>

          {studentProfile?.progressionDelta && (
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#0F766E]">
                Progres dari sesi sebelumnya:
                {studentProfile.progressionDelta.improvedSubtopics.length > 0
                  ? ` ${studentProfile.progressionDelta.improvedSubtopics
                      .map((s) => `${s.subtopic} (${s.before}%→${s.after}%)`)
                      .join(', ')}`
                  : ' terus tingkatkan lewat latihan adaptif.'}
              </span>
              <span className="font-extrabold tabular-nums-mono text-[#0F766E]">
                {studentProfile.progressionDelta.previousScore} → {studentProfile.progressionDelta.latestScore} (
                {studentProfile.progressionDelta.delta >= 0 ? '+' : ''}
                {studentProfile.progressionDelta.delta})
              </span>
            </div>
          )}
        </section>

        {/* 2. Interactive Segmented Tab Navigation */}
        <div
          role="tablist"
          aria-label="Bagian hasil ujian"
          className="bg-white border border-[#E2E8F0] rounded-2xl p-1.5 grid grid-cols-3 gap-1.5 shadow-xs"
        >
          {(
            [
              {
                id: 'overview' as const,
                label: 'Ringkasan',
                badge: `${sessionSubtopics.length}`,
                icon: <IconChart className="w-4 h-4" />,
              },
              {
                id: 'ai' as const,
                label: 'Analisis AI',
                badge: weakSessionTopics.length > 0 ? `${weakSessionTopics.length} lemah` : 'Siap',
                icon: <IconTarget className="w-4 h-4" />,
              },
              {
                id: 'pembahasan' as const,
                label: 'Pembahasan',
                badge: `${attempt.evaluation.totalQuestions} soal`,
                icon: <IconBook className="w-4 h-4" />,
              },
            ]
          ).map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[46px] px-2.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 transition-all cursor-pointer ${
                  selected
                    ? 'bg-[#B91C1C] text-white shadow-sm'
                    : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                <span
                  className={`hidden md:inline-flex px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums-mono ${
                    selected ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-[#475569]'
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>

        {/* ============================================================
            TAB 1: RINGKASAN & PEMETAAN SUBTOPIK
           ============================================================ */}
        {activeTab === 'overview' && (
          <div role="tabpanel" className="tka-enter space-y-5">
            <section className="tka-card p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  Capaian Subtopik ({sessionSubtopics.length})
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('ai')}
                    className="text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
                  >
                    Rencana AI →
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {sessionSubtopics.map((item) => {
                  const tone = masteryStatusTone(item.status);
                  return (
                    <div
                      key={`${item.subjectName}-${item.subtopic}`}
                      className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#0F172A] leading-snug">
                            {item.subtopic}
                          </p>
                          <p className="text-[11px] text-[#64748B] mt-0.5">
                            {item.subjectName} • {item.count} soal
                          </p>
                        </div>
                        <span className={`text-sm font-extrabold tabular-nums-mono shrink-0 ${tone.text}`}>
                          {item.pct}%
                        </span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                        <div
                          className={`h-full rounded-full ${tone.bar}`}
                          style={{ width: `${Math.max(5, item.pct)}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[10px]">
                        <span className={`px-2 py-0.5 font-bold ${tone.badge}`}>
                          {labelMasteryStatus(item.status)}
                        </span>
                        <span className="text-[#64748B] tabular-nums-mono">{item.avgTime} dtk/soal</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Quick Next-Step Action Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => setActiveTab('ai')}
                className="tka-card tka-card-interactive border-[#FECACA] bg-[#FEF2F2]/60 p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <LottieBadge name="direct-hit" className="w-10 h-10" />
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#B91C1C]">Buka Analisis AI</p>
                    <p className="text-xs text-[#475569] truncate">
                      {weakSessionTopics.length > 0
                        ? `${weakSessionTopics.length} subtopik perlu remediasi`
                        : 'Susun paket pengayaan lanjutan'}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-extrabold text-[#B91C1C] shrink-0">→</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setReviewFilter(incorrectCount > 0 ? 'incorrect' : 'all');
                  setSelectedQuestionId(null);
                  setActiveTab('pembahasan');
                }}
                className="tka-card tka-card-interactive p-4 flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <LottieBadge name="books" className="w-10 h-10" />
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#0F172A]">Ulas Pembahasan Soal</p>
                    <p className="text-xs text-[#475569] truncate">
                      {incorrectCount > 0
                        ? `${incorrectCount} soal belum tepat siap diulas`
                        : `Semua ${attempt.evaluation.totalQuestions} soal benar penuh`}
                    </p>
                  </div>
                </div>
                <span className="text-sm font-extrabold text-[#0F172A] shrink-0">→</span>
              </button>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 2: ANALISIS AI & GENERATOR LATIHAN ADAPTIF
           ============================================================ */}
        {activeTab === 'ai' && (
          <section role="tabpanel" className="tka-enter tka-card p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
              <div className="flex items-center gap-3">
                <LottieBadge name="direct-hit" className="w-10 h-10" />
                <div>
                  <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A]">
                    Rekomendasi Latihan Adaptif AI
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    AI mengatur proporsi soal lebih banyak di subtopik terlemahmu.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs font-bold text-[#64748B]">Target:</span>
                <div className="inline-flex rounded-full bg-[#F1F5F9] p-1">
                  {[6, 8, 10].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setAdaptiveCount(count)}
                      className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold tabular-nums-mono cursor-pointer transition-colors ${
                        adaptiveCount === count
                          ? 'bg-[#B91C1C] text-white'
                          : 'text-[#475569] hover:text-[#0F172A]'
                      }`}
                    >
                      {count}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: Weaknesses */}
              <div className="lg:col-span-5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                    Prioritas Remediasi
                  </h3>
                  <span className="text-[11px] font-bold text-[#64748B]">
                    {weakSessionTopics.length} subtopik
                  </span>
                </div>

                {weakSessionTopics.length === 0 ? (
                  <p className="text-xs text-[#0F766E] bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl p-3 font-semibold">
                    Semua subtopik di sesi ini sudah di atas 75%!
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {weakSessionTopics.map((item) => {
                      const tone = masteryStatusTone(item.status);
                      return (
                        <div
                          key={`${item.subjectId}-${item.subtopic}`}
                          className="rounded-xl bg-white border border-[#E2E8F0] p-3 space-y-1.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-xs font-extrabold text-[#0F172A] truncate">
                              {item.subtopic}
                            </p>
                            <span className={`px-2 py-0.5 text-[10px] font-bold shrink-0 ${tone.badge}`}>
                              {item.pct}%
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${tone.bar}`}
                              style={{ width: `${Math.max(5, item.pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Right: Allocation Bar + Launch */}
              <div className="lg:col-span-7 rounded-2xl bg-[#FFFBEB]/60 border border-[#FDE68A] p-4 sm:p-5 space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-extrabold">
                    <span className="text-[#B91C1C]">Remediasi ({remediationPct}%)</span>
                    <span className="text-[#0F766E]">Retensi ({retentionPct}%)</span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-[#ECFDF5] overflow-hidden flex">
                    <div
                      className="h-full bg-[#B91C1C] transition-[width] duration-500"
                      style={{ width: `${remediationPct}%` }}
                    />
                    <div
                      className="h-full bg-[#0F766E] transition-[width] duration-500"
                      style={{ width: `${retentionPct}%` }}
                    />
                  </div>
                </div>

                {adaptiveSummary && adaptiveSummary.buckets.length > 0 && (
                  <div className="space-y-2">
                    {adaptiveSummary.buckets.map((bucket) => (
                      <div
                        key={`${bucket.subjectName}-${bucket.subtopic}`}
                        className="rounded-xl bg-white border border-[#FDE68A] px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#0F172A] truncate">
                            {bucket.subtopic}
                          </p>
                          <p className="text-[11px] text-[#64748B] truncate">{bucket.subjectName}</p>
                        </div>
                        <span className="shrink-0 px-2.5 py-1 rounded-full bg-[#B91C1C] text-white text-xs font-extrabold tabular-nums-mono">
                          +{bucket.allocatedCount} soal
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleLaunchAdaptiveNow}
                    className="tka-btn flex-1 sm:flex-none min-h-[46px] px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <IconTarget className="w-4 h-4" />
                    <span>Mulai Latihan ({adaptiveCount} Soal)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenPreviewModal}
                    className="tka-btn min-h-[46px] px-4 py-2 rounded-full bg-white border border-[#FCD34D] hover:border-[#B91C1C] text-[#0F172A] text-xs font-bold cursor-pointer"
                  >
                    Simpan ke Beranda
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ============================================================
            TAB 3: PEMBAHASAN INTERAKTIF PER SOAL (NO ENDLESS SCROLL!)
           ============================================================ */}
        {activeTab === 'pembahasan' && (
          <section role="tabpanel" className="tka-enter space-y-4">
            {/* Filter + Interactive Question Number Pill Strip */}
            <div className="tka-card p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'all', label: `Semua (${attempt.evaluation.totalQuestions})` },
                      { id: 'incorrect', label: `Salah (${incorrectCount})` },
                      { id: 'correct', label: `Benar (${attempt.evaluation.fullyCorrectCount})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => {
                        setReviewFilter(f.id);
                        setSelectedQuestionId(null);
                      }}
                      className={`min-h-[36px] px-3.5 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                        reviewFilter === f.id
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-white text-[#475569] border-[#E2E8F0] hover:border-[#0F172A]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                {activeReviewRow && (
                  <span className="text-xs font-bold text-[#64748B] tabular-nums-mono">
                    Soal {activeReviewIndex + 1} / {filteredReviewRows.length}
                  </span>
                )}
              </div>

              {/* Number Navigator Buttons */}
              {filteredReviewRows.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#F1F5F9]">
                  {filteredReviewRows.map((row) => {
                    const isCurrent = row.result.questionId === activeReviewRow?.result.questionId;
                    const colorTone = row.result.isFullyCorrect
                      ? isCurrent
                        ? 'bg-[#0F766E] text-white border-[#0F766E]'
                        : 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                      : row.result.scoreRatio > 0
                      ? isCurrent
                        ? 'bg-[#D97706] text-white border-[#D97706]'
                        : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                      : isCurrent
                      ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                      : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]';

                    return (
                      <button
                        key={row.result.questionId}
                        type="button"
                        onClick={() => setSelectedQuestionId(row.result.questionId)}
                        className={`w-10 h-10 rounded-xl border text-xs font-extrabold tabular-nums-mono transition-all cursor-pointer ${colorTone} ${
                          isCurrent ? 'ring-2 ring-offset-1 ring-[#0F172A]/25 scale-105' : 'hover:scale-105'
                        }`}
                      >
                        {row.index}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Active Question Card */}
            {!activeReviewRow || !activeReviewRow.question ? (
              <div className="tka-card p-8 text-center text-sm text-[#64748B]">
                Tidak ada soal pada filter ini.
              </div>
            ) : (
              (() => {
                const { index, result, question, answer } = activeReviewRow;
                const isRevealed = Boolean(revealedExplanationIds[question.id]);
                const statusLabel = result.isFullyCorrect
                  ? 'Benar'
                  : result.scoreRatio > 0
                  ? `Parsial ${Math.round(result.scoreRatio * 100)}%`
                  : 'Belum Tepat';
                const statusClass = result.isFullyCorrect
                  ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                  : result.scoreRatio > 0
                  ? 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                  : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]';

                return (
                  <article key={question.id} className="tka-enter tka-card p-5 sm:p-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-extrabold px-2.5 py-0.5 rounded-full bg-[#0F172A] text-white tabular-nums-mono">
                          #{index}
                        </span>
                        <span className={`font-bold px-2.5 py-0.5 rounded-full ${subjectChipTone(question.subjectId)}`}>
                          {subjectMap.get(question.subjectId) ?? question.subjectId}
                        </span>
                        <span className="text-[#B91C1C] font-bold">{question.subtopic}</span>
                        <span className="text-[#64748B] hidden sm:inline">
                          ({labelFormat(question.format)})
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[#64748B] tabular-nums-mono">
                          {result.timeSpentSeconds} dtk
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-bold border inline-flex items-center gap-1 ${statusClass}`}
                        >
                          {result.isFullyCorrect ? (
                            <IconCheck className="w-3.5 h-3.5" />
                          ) : result.scoreRatio > 0 ? (
                            <IconAlert className="w-3.5 h-3.5" />
                          ) : (
                            <IconClose className="w-3.5 h-3.5" />
                          )}
                          <span>{statusLabel}</span>
                        </span>
                      </div>
                    </div>

                    {question.stimulus && (
                      <p className="text-xs sm:text-sm text-[#475569] bg-[#F8FAFC] rounded-2xl p-4 leading-relaxed border border-[#E2E8F0]">
                        {question.stimulus}
                      </p>
                    )}

                    {question.imageUrl && (
                      <figure className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center space-y-1.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={question.imageUrl}
                          alt={question.imageCaption ?? 'Gambar soal'}
                          className="max-h-56 w-auto mx-auto object-contain rounded-xl bg-white p-1 border border-[#E2E8F0]"
                        />
                        {question.imageCaption && (
                          <figcaption className="text-xs text-[#64748B]">{question.imageCaption}</figcaption>
                        )}
                      </figure>
                    )}

                    <p className="text-sm sm:text-base font-extrabold text-[#0F172A] leading-relaxed">
                      {question.stem}
                    </p>

                    {question.format === 'pg' && question.options && (
                      <div
                        className={
                          question.options.some((o) => Boolean(o.imageUrl))
                            ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm'
                            : 'space-y-2 text-sm'
                        }
                      >
                        {question.options.map((opt) => {
                          const isKey = question.correctKey === opt.key;
                          const isPicked = answer?.selectedKey === opt.key;
                          let box = 'border-[#E2E8F0] bg-white text-[#475569]';
                          if (isKey) box = 'border-[#0F766E] bg-[#ECFDF5] text-[#0F172A] font-semibold';
                          else if (isPicked) box = 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C] font-semibold';
                          return (
                            <div key={opt.key} className={`px-4 py-2.5 rounded-2xl border space-y-2 ${box}`}>
                              <div className="flex items-center justify-between gap-2">
                                <span>
                                  <strong className="tabular-nums-mono mr-2">{opt.key}.</strong>
                                  {opt.text}
                                </span>
                                <span className="text-[11px] font-bold shrink-0">
                                  {isKey && isPicked && 'Benar'}
                                  {isKey && !isPicked && 'Kunci'}
                                  {!isKey && isPicked && 'Pilihanmu'}
                                </span>
                              </div>
                              {opt.imageUrl && (
                                /* eslint-disable-next-line @next/next/no-img-element */
                                <img
                                  src={opt.imageUrl}
                                  alt={`Opsi ${opt.key}`}
                                  className="max-h-32 w-auto object-contain rounded-xl border border-[#E2E8F0] bg-white p-1"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {question.format === 'pgk_mcma' && question.options && (
                      <div className="space-y-2 text-sm">
                        {question.options.map((opt) => {
                          const isKey = (question.correctKeys ?? []).includes(opt.key);
                          const isPicked = (answer?.selectedKeys ?? []).includes(opt.key);
                          let box = 'border-[#E2E8F0] bg-white text-[#475569]';
                          if (isKey) box = 'border-[#0F766E] bg-[#ECFDF5] text-[#0F172A] font-semibold';
                          else if (isPicked) box = 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C] font-semibold';
                          return (
                            <div key={opt.key} className={`px-4 py-2.5 rounded-2xl border flex items-center justify-between gap-2 ${box}`}>
                              <span>
                                <strong className="tabular-nums-mono mr-2">{opt.key}.</strong>
                                {opt.text}
                              </span>
                              <span className="text-[11px] font-bold shrink-0">
                                {isKey && isPicked && 'Tepat'}
                                {isKey && !isPicked && 'Kunci'}
                                {!isKey && isPicked && 'Keliru'}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {question.format === 'pgk_kategori' && question.statements && (
                      <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                        <table className="w-full text-xs sm:text-sm border-collapse">
                          <thead>
                            <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                              <th className="p-3 text-left">Pernyataan</th>
                              <th className="p-3 text-center w-24">Kamu</th>
                              <th className="p-3 text-center w-20">Kunci</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F1F5F9]">
                            {question.statements.map((st) => {
                              const given = answer?.categoryAnswers?.[st.id];
                              const ok = typeof given === 'boolean' && given === st.isTrue;
                              return (
                                <tr key={st.id}>
                                  <td className="p-3">{st.text}</td>
                                  <td className={`p-3 text-center font-bold ${ok ? 'text-[#0F766E]' : 'text-[#B91C1C]'}`}>
                                    {typeof given === 'boolean' ? (given ? 'Benar' : 'Salah') : '—'}
                                  </td>
                                  <td className="p-3 text-center font-bold text-[#0F172A]">
                                    {st.isTrue ? 'Benar' : 'Salah'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {/* Interactive Step-by-Step Explanation Reveal (Proposal Page 6) */}
                    <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#B45309]">
                          Pembahasan &amp; Langkah Penyelesaian
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setRevealedExplanationIds((prev) => ({
                              ...prev,
                              [question.id]: !prev[question.id],
                            }))
                          }
                          className="text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
                        >
                          {isRevealed ? 'Sembunyikan' : 'Tampilkan Pembahasan'}
                        </button>
                      </div>
                      {isRevealed ? (
                        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                          {question.explanation}
                        </p>
                      ) : (
                        <p className="text-xs text-[#92400E]">
                          Coba ingat konsep <strong>{question.subtopic}</strong> dulu, lalu klik &ldquo;Tampilkan Pembahasan&rdquo; untuk melihat penjelasan lengkap.
                        </p>
                      )}
                    </div>

                    {/* Prev / Next Stepper Buttons */}
                    <div className="pt-2 border-t border-[#F1F5F9] flex items-center justify-between gap-3">
                      <button
                        type="button"
                        disabled={activeReviewIndex <= 0}
                        onClick={() => {
                          const prev = filteredReviewRows[activeReviewIndex - 1];
                          if (prev) setSelectedQuestionId(prev.result.questionId);
                        }}
                        className="tka-btn min-h-[42px] px-4 py-2 rounded-full border border-[#CBD5E1] bg-white hover:border-[#0F172A] disabled:opacity-40 text-xs font-bold text-[#0F172A] cursor-pointer disabled:cursor-not-allowed"
                      >
                        ← Sebelumnya
                      </button>

                      <button
                        type="button"
                        disabled={activeReviewIndex >= filteredReviewRows.length - 1}
                        onClick={() => {
                          const next = filteredReviewRows[activeReviewIndex + 1];
                          if (next) setSelectedQuestionId(next.result.questionId);
                        }}
                        className="tka-btn min-h-[42px] px-5 py-2 rounded-full bg-[#0F172A] hover:bg-[#1E293B] disabled:opacity-40 text-xs font-bold text-white cursor-pointer disabled:cursor-not-allowed"
                      >
                        Berikutnya →
                      </button>
                    </div>
                  </article>
                );
              })()
            )}
          </section>
        )}
      </div>

      <AdaptivePreviewModal
        exam={generatedAdaptive}
        onClose={() => setGeneratedAdaptive(null)}
        onStartExam={(examId) => {
          setGeneratedAdaptive(null);
          router.push(`/lms/ujian/${examId}`);
        }}
      />
    </AppShell>
  );
}

export default function LMSHasilUjianPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-[#475569]">
          Memuat hasil ujian...
        </div>
      }
    >
      <LMSHasilUjianContent />
    </Suspense>
  );
}
