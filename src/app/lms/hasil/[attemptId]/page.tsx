'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AdaptivePreviewModal } from '@/components/AdaptivePreviewModal';
import { useTKA } from '@/components/TKAProvider';
import { IconAlert, IconCheck, IconClose, IconTarget } from '@/components/Icons';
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

function LMSHasilUjianContent() {
  const params = useParams<{ attemptId: string }>();
  const attemptId = params?.attemptId ?? '';
  const router = useRouter();
  const { store, currentUser, getStudentProfile, createAdaptivePractice } = useTKA();

  const [reviewFilter, setReviewFilter] = useState<'all' | 'incorrect' | 'correct'>('all');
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

  // Live deterministic preview of what the AI Adaptive Engine will allocate next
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
            className="tka-btn min-h-[44px] inline-flex items-center px-6 py-2 rounded-full bg-[#1D4ED8] text-white text-sm font-bold"
          >
            Kembali ke Beranda LMS
          </Link>
        </div>
      </AppShell>
    );
  }

  const weakSessionTopics = sessionSubtopics.filter((s) => s.status !== 'dikuasai');
  const adaptiveSummary = adaptivePlanPreview?.adaptiveSummary;
  const remediationPct = adaptiveSummary?.remediationSharePct ?? 70;
  const retentionPct = Math.max(0, 100 - remediationPct);

  const reviewRows = attempt.evaluation.questionResults
    .map((res, idx) => ({
      index: idx + 1,
      result: res,
      question: questionMap.get(res.questionId) as Question | undefined,
      answer: attempt.answers[res.questionId],
    }))
    .filter((row) => {
      if (reviewFilter === 'incorrect') return !row.result.isFullyCorrect;
      if (reviewFilter === 'correct') return row.result.isFullyCorrect;
      return true;
    });

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="space-y-6">
        {/* 1. Score Summary Header */}
        <section className="tka-card p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`px-3 py-0.5 text-xs font-bold ${tkaCategoryTone(
                    attempt.evaluation.tkaCategory
                  )}`}
                >
                  Predikat TKA: {attempt.evaluation.tkaCategory}
                </span>
                {attempt.isAdaptive && (
                  <span className="px-3 py-0.5 text-xs font-bold rounded-full bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]">
                    Sesi Latihan Adaptif AI
                  </span>
                )}
                <span className="text-xs text-[#475569] tabular-nums-mono">
                  {formatDateTimeID(attempt.submittedAt)}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                {attempt.examTitle}
              </h1>
              <p className="text-sm text-[#475569]">
                Analisis AI otomatis memetakan celah pemahaman Anda di bawah ini dan menyiapkan paket latihan adaptif lanjutan.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 shrink-0">
              <div className="rounded-2xl bg-[#1D4ED8] text-white px-4 py-3 text-center">
                <p className="text-2xl sm:text-3xl font-extrabold tabular-nums-mono">
                  {attempt.evaluation.weightedScorePct}
                </p>
                <p className="text-[11px] text-[#DBEAFE]">Skor TKA</p>
              </div>
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-center">
                <p className="text-2xl sm:text-3xl font-extrabold text-[#0F766E] tabular-nums-mono">
                  {attempt.evaluation.fullyCorrectCount}/{attempt.evaluation.totalQuestions}
                </p>
                <p className="text-[11px] text-[#0F766E]">Benar Penuh</p>
              </div>
              <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] px-4 py-3 text-center">
                <p className="text-2xl sm:text-3xl font-extrabold text-[#1D4ED8] tabular-nums-mono">
                  {formatDuration(attempt.durationUsedSeconds)}
                </p>
                <p className="text-[11px] text-[#1D4ED8]">Durasi</p>
              </div>
            </div>
          </div>

          {/* Before -> After Improvement Proof Banner (when finishing an adaptive or follow-up session) */}
          {studentProfile?.progressionDelta && (
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-extrabold text-[#0F766E] uppercase tracking-wider">
                  Bukti Perkembangan Pasca Latihan
                </p>
                <p className="text-sm font-bold text-[#0F172A]">
                  Perbandingan sesi sebelumnya ({studentProfile.progressionDelta.previousAttemptTitle}) ke sesi ini:
                </p>
                {studentProfile.progressionDelta.improvedSubtopics.length > 0 && (
                  <p className="text-xs text-[#0F766E] font-semibold">
                    Subtopik yang meningkat:{' '}
                    {studentProfile.progressionDelta.improvedSubtopics
                      .map((s) => `${s.subtopic} (${s.before}% -> ${s.after}%)`)
                      .join(', ')}
                  </p>
                )}
              </div>
              <div className="shrink-0 rounded-2xl bg-white border border-[#A7F3D0] px-4 py-2.5 text-center tabular-nums-mono">
                <p className="text-xs text-[#475569]">Perubahan Skor</p>
                <p className="text-lg font-extrabold text-[#0F766E]">
                  {studentProfile.progressionDelta.previousScore} -&gt; {studentProfile.progressionDelta.latestScore}{' '}
                  ({studentProfile.progressionDelta.delta >= 0 ? '+' : ''}
                  {studentProfile.progressionDelta.delta})
                </p>
              </div>
            </div>
          )}
        </section>

        {/* 2. CLOSED-LOOP AI DIAGNOSTIC & ADAPTIVE ALLOCATION STUDIO */}
        <section className="tka-card tka-hero-surface border-[#BFDBFE] p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#DBEAFE] pb-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold text-[#C2410C] uppercase tracking-wider flex items-center gap-1.5">
                <IconTarget className="w-4 h-4" />
                <span>Alur Diagnostik AI &amp; Rekomendasi Soal Lebih Banyak</span>
              </p>
              <h2 className="text-xl font-extrabold text-[#0F172A]">
                {weakSessionTopics.length > 0
                  ? `AI Memprediksi ${weakSessionTopics.length} Subtopik Lemah dan Menyiapkan Soal Tambahan`
                  : 'Penguasaan Sangat Baik! AI Menyiapkan Paket Pengayaan Lanjutan'}
              </h2>
              {studentProfile && (
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed max-w-3xl">
                  {studentProfile.narrativeSummary}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <label htmlFor="res-adaptive-size" className="text-xs font-bold text-[#475569]">
                Target Soal:
              </label>
              <select
                id="res-adaptive-size"
                value={adaptiveCount}
                onChange={(e) => setAdaptiveCount(Number(e.target.value))}
                className="min-h-[42px] px-3 py-1.5 rounded-full text-xs font-bold border border-[#BFDBFE] bg-white text-[#0F172A] tabular-nums-mono"
              >
                <option value={6}>6 Soal</option>
                <option value={8}>8 Soal</option>
                <option value={10}>10 Soal</option>
              </select>
            </div>
          </div>

          {/* Visual Side-by-Side: Left = Detected Weaknesses | Right = AI Extra Questions Allocation */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Step A: Weaknesses detected from this exam */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#0F172A]">
                  1. Kelemahan Terdeteksi (Sesi Ini)
                </h3>
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#FEE2E2] text-[#B91C1C]">
                  {weakSessionTopics.length} subtopik
                </span>
              </div>

              {weakSessionTopics.length === 0 ? (
                <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-3.5 text-xs text-[#0F766E] font-semibold">
                  Tidak ada subtopik di bawah 75% pada sesi ini. Semua materi sudah dikuasai dengan baik.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {weakSessionTopics.map((item) => {
                    const tone = masteryStatusTone(item.status);
                    return (
                      <div
                        key={`${item.subjectId}-${item.subtopic}`}
                        className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-1.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#0F172A]">{item.subtopic}</p>
                            <p className="text-[11px] text-[#475569]">
                              {item.subjectName} | rata-rata {item.avgTime} dtk/soal
                            </p>
                          </div>
                          <span className={`px-2 py-0.5 text-[10px] font-bold shrink-0 ${tone.badge}`}>
                            {item.pct}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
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

            {/* Step B: AI Adaptive Extra Question Distribution */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-[#FED7AA] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#0F172A]">
                  2. Skema Pemberian Soal Lebih Banyak oleh AI ({adaptiveCount} Soal Berikutnya)
                </h3>
                <span className="text-xs font-extrabold text-[#C2410C] tabular-nums-mono">
                  {remediationPct}% Fokus Kelemahan
                </span>
              </div>

              {/* Stacked Proportion Bar */}
              <div className="space-y-1.5">
                <div className="w-full h-3.5 rounded-full bg-[#EFF6FF] overflow-hidden flex">
                  <div
                    className="h-full bg-[#C2410C] transition-[width] duration-500"
                    style={{ width: `${remediationPct}%` }}
                  />
                  <div
                    className="h-full bg-[#1D4ED8] transition-[width] duration-500"
                    style={{ width: `${retentionPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] font-bold">
                  <span className="text-[#C2410C]">
                    Remediasi Subtopik Lemah ({remediationPct}%)
                  </span>
                  <span className="text-[#1D4ED8]">
                    Penguatan &amp; Retensi ({retentionPct}%)
                  </span>
                </div>
              </div>

              {/* Per-Subtopic Allocation Cards */}
              {adaptiveSummary && adaptiveSummary.buckets.length > 0 && (
                <div className="space-y-2">
                  {adaptiveSummary.buckets.map((bucket) => (
                    <div
                      key={`${bucket.subjectName}-${bucket.subtopic}`}
                      className="rounded-xl bg-[#FFFBF7] border border-[#FFEDD5] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#0F172A]">
                          {bucket.subtopic}{' '}
                          <span className="font-normal text-[#475569]">({bucket.subjectName})</span>
                        </p>
                        <p className="text-[11px] text-[#475569] mt-0.5">{bucket.reason}</p>
                      </div>
                      <span className="shrink-0 px-3 py-1 rounded-full bg-[#C2410C] text-white text-xs font-extrabold tabular-nums-mono self-start sm:self-center">
                        +{bucket.allocatedCount} soal
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Primary Closed-Loop Launch Buttons */}
              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleLaunchAdaptiveNow}
                  className="tka-btn min-h-[48px] flex-1 sm:flex-none px-6 py-2.5 rounded-full bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <IconTarget className="w-4 h-4" />
                  <span>Mulai Latihan Adaptif AI ({adaptiveCount} Soal)</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenPreviewModal}
                  className="tka-btn min-h-[46px] px-4 py-2 rounded-full bg-white border border-[#FED7AA] hover:border-[#C2410C] text-[#C2410C] text-xs font-bold cursor-pointer"
                >
                  Simpan Paket ke Beranda
                </button>
                <Link
                  href="/lms/profil-ai"
                  className="tka-btn min-h-[46px] inline-flex items-center px-4 py-2 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] hover:border-[#1D4ED8] text-[#1D4ED8] text-xs font-bold"
                >
                  Profil AI Lengkap
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Full Session Subtopic Breakdown */}
        <section className="tka-card p-6 space-y-4">
          <h2 className="text-base font-extrabold text-[#0F172A]">Pemetaan Semua Subtopik pada Sesi Ini</h2>
          <div className="tka-auto-grid-sm">
            {sessionSubtopics.map((item) => {
              const tone = masteryStatusTone(item.status);
              return (
                <div
                  key={`${item.subjectName}-${item.subtopic}`}
                  className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F172A]">{item.subtopic}</p>
                      <p className="text-xs text-[#475569]">
                        {item.subjectName} | {item.count} soal
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 text-[10px] font-bold ${tone.badge}`}>
                        {labelMasteryStatus(item.status)}
                      </span>
                      <span className={`text-sm font-extrabold tabular-nums-mono ${tone.text}`}>
                        {item.pct}%
                      </span>
                    </div>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#E2E8F0] overflow-hidden">
                    <div
                      className={`h-full rounded-full ${tone.bar}`}
                      style={{ width: `${Math.max(4, item.pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 4. Question-by-Question Review & Pembahasan */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-[#0F172A]">Pembahasan Tiap Butir Soal</h2>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'all', label: `Semua (${attempt.evaluation.totalQuestions})` },
                  {
                    id: 'incorrect',
                    label: `Perlu Diperbaiki (${
                      attempt.evaluation.totalQuestions - attempt.evaluation.fullyCorrectCount
                    })`,
                  },
                  { id: 'correct', label: `Benar Penuh (${attempt.evaluation.fullyCorrectCount})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReviewFilter(tab.id)}
                  className={`min-h-[40px] px-4 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                    reviewFilter === tab.id
                      ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                      : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#1D4ED8]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {reviewRows.map(({ index, result, question, answer }) => {
              if (!question) return null;
              const statusLabel = result.isFullyCorrect
                ? 'Benar Penuh'
                : result.scoreRatio > 0
                ? `Parsial (${Math.round(result.scoreRatio * 100)}%)`
                : 'Belum Tepat';
              const statusClass = result.isFullyCorrect
                ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                : result.scoreRatio > 0
                ? 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
                : 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]';

              return (
                <article key={question.id} className="tka-card p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-bold px-2.5 py-0.5 rounded-full bg-[#1D4ED8] text-white tabular-nums-mono">
                        #{index}
                      </span>
                      <span className={`font-bold px-2.5 py-0.5 rounded-full ${subjectChipTone(question.subjectId)}`}>
                        {subjectMap.get(question.subjectId) ?? question.subjectId}
                      </span>
                      <span className="text-[#C2410C] font-bold">| {question.subtopic}</span>
                      <span className="text-[#475569]">({labelFormat(question.format)})</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#475569] tabular-nums-mono">
                        {result.timeSpentSeconds} dtk
                      </span>
                      <span className={`px-3 py-0.5 rounded-full text-xs font-bold border inline-flex items-center gap-1 ${statusClass}`}>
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
                    <p className="text-xs sm:text-sm text-[#475569] bg-[#F4F7FB] rounded-2xl p-4 leading-relaxed">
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
                        <figcaption className="text-xs text-[#475569]">{question.imageCaption}</figcaption>
                      )}
                    </figure>
                  )}

                  <p className="text-sm sm:text-base font-extrabold text-[#0F172A]">{question.stem}</p>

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
                        let box = 'border-[#F1F5F9] bg-white text-[#475569]';
                        if (isKey) box = 'border-[#0F766E] bg-[#ECFDF5] text-[#0F172A] font-semibold';
                        else if (isPicked) box = 'border-[#B91C1C] bg-[#FEE2E2] text-[#B91C1C] font-semibold';
                        return (
                          <div key={opt.key} className={`px-4 py-2.5 rounded-2xl border space-y-2 ${box}`}>
                            <div className="flex items-center justify-between gap-2">
                              <span>
                                <strong className="tabular-nums-mono mr-2">{opt.key}.</strong>
                                {opt.text}
                              </span>
                              <span className="text-xs font-bold shrink-0">
                                {isKey && isPicked && 'Jawaban Anda (Benar)'}
                                {isKey && !isPicked && 'Kunci Benar'}
                                {!isKey && isPicked && 'Jawaban Anda'}
                              </span>
                            </div>
                            {opt.imageUrl && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={opt.imageUrl}
                                alt={`Gambar opsi ${opt.key}`}
                                className="max-h-32 w-auto object-contain rounded-xl border border-[#E2E8F0] bg-white p-1"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {question.format === 'pgk_mcma' && question.options && (
                    <div
                      className={
                        question.options.some((o) => Boolean(o.imageUrl))
                          ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm'
                          : 'space-y-2 text-sm'
                      }
                    >
                      {question.options.map((opt) => {
                        const isKey = (question.correctKeys ?? []).includes(opt.key);
                        const isPicked = (answer?.selectedKeys ?? []).includes(opt.key);
                        let box = 'border-[#F1F5F9] bg-white text-[#475569]';
                        if (isKey) box = 'border-[#0F766E] bg-[#ECFDF5] text-[#0F172A] font-semibold';
                        else if (isPicked) box = 'border-[#B91C1C] bg-[#FEE2E2] text-[#B91C1C] font-semibold';
                        return (
                          <div key={opt.key} className={`px-4 py-2.5 rounded-2xl border space-y-2 ${box}`}>
                            <div className="flex items-center justify-between gap-2">
                              <span>
                                <strong className="tabular-nums-mono mr-2">{opt.key}.</strong>
                                {opt.text}
                              </span>
                              <span className="text-xs font-bold shrink-0">
                                {isKey && isPicked && 'Dipilih (Tepat)'}
                                {isKey && !isPicked && 'Seharusnya Dipilih'}
                                {!isKey && isPicked && 'Keliru Dipilih'}
                              </span>
                            </div>
                            {opt.imageUrl && (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                src={opt.imageUrl}
                                alt={`Gambar opsi ${opt.key}`}
                                className="max-h-32 w-auto object-contain rounded-xl border border-[#E2E8F0] bg-white p-1"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {question.format === 'pgk_kategori' && question.statements && (
                    <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                      <table className="w-full text-xs sm:text-sm border-collapse">
                        <thead>
                          <tr className="bg-[#F4F7FB] border-b border-[#E2E8F0]">
                            <th className="p-3 text-left">Pernyataan</th>
                            <th className="p-3 text-center w-28">Jawaban Anda</th>
                            <th className="p-3 text-center w-24">Kunci</th>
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
                                  {typeof given === 'boolean' ? (given ? 'Benar' : 'Salah') : 'Kosong'}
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

                  <div className="rounded-2xl bg-[#EFF6FF]/60 border border-[#DBEAFE] p-4 text-xs sm:text-sm">
                    <p className="font-extrabold text-[#1D4ED8] mb-1">Pembahasan:</p>
                    <p className="text-[#475569] leading-relaxed">{question.explanation}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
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
        <div className="min-h-screen flex items-center justify-center bg-[#F4F7FB] text-sm text-[#475569]">
          Memuat hasil ujian dan pembahasan...
        </div>
      }
    >
      <LMSHasilUjianContent />
    </Suspense>
  );
}
