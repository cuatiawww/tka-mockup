'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ModalPortal } from '@/components/ModalPortal';
import { useTKA } from '@/components/TKAProvider';
import {
  IconAlert,
  IconCheck,
  IconClock,
  IconClose,
  IconFlag,
  IconTarget,
} from '@/components/Icons';
import { isAnswerProvided } from '@/lib/ai-engine';
import { formatDuration, labelDifficulty, labelFormat } from '@/lib/formatters';
import { loadExamDraft, saveExamDraft } from '@/lib/store';
import type { ExamPackage, Question, UserAccount, UserAnswer } from '@/types/tka';

interface CBTExamSessionProps {
  exam: ExamPackage;
  questions: Question[];
  currentUser: UserAccount;
  subjectMap: Map<string, string>;
}

function CBTExamSession({ exam, questions, currentUser, subjectMap }: CBTExamSessionProps) {
  const router = useRouter();
  const { recordAttempt } = useTKA();

  const initialDraft = useMemo(
    () => loadExamDraft(currentUser.id, exam.id),
    [currentUser.id, exam.id]
  );

  const [startedAt] = useState<string>(() => initialDraft?.startedAt ?? new Date().toISOString());
  const [remainingSeconds, setRemainingSeconds] = useState<number>(
    () => initialDraft?.remainingSeconds ?? exam.durationMinutes * 60
  );
  const [currentIndex, setCurrentIndex] = useState<number>(() =>
    Math.min(initialDraft?.currentIndex ?? 0, Math.max(0, questions.length - 1))
  );
  const [answers, setAnswers] = useState<Record<string, UserAnswer>>(
    () => initialDraft?.answers ?? {}
  );
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showNavModal, setShowNavModal] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [analyzingStep, setAnalyzingStep] = useState<number>(0);
  const [demoFillNotice, setDemoFillNotice] = useState<string | null>(null);
  const submittedRef = useRef(false);

  const currentQuestion = questions[currentIndex] ?? null;

  const finalizeSubmit = useCallback(
    (latestAnswers: Record<string, UserAnswer>, currentRemaining: number) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setShowSubmitModal(false);
      setShowNavModal(false);
      setAnalyzingStep(1);

      const totalDuration = exam.durationMinutes * 60;
      const usedSeconds = Math.max(1, totalDuration - currentRemaining);
      const attempt = recordAttempt({
        exam,
        answers: latestAnswers,
        startedAt,
        durationUsedSeconds: usedSeconds,
      });

      window.setTimeout(() => setAnalyzingStep(2), 450);
      window.setTimeout(() => setAnalyzingStep(3), 900);
      window.setTimeout(() => {
        if (attempt) {
          router.replace(`/lms/hasil/${attempt.id}`);
        } else {
          router.replace('/lms');
        }
      }, 1350);
    },
    [exam, recordAttempt, router, startedAt]
  );

  const handleQuickDemoFill = () => {
    const simulated: Record<string, UserAnswer> = {};
    questions.forEach((q, idx) => {
      const shouldBeCorrect = exam.isAdaptive ? idx !== questions.length - 1 : idx % 2 === 0;
      const timeSec = shouldBeCorrect ? 42 + (idx % 3) * 12 : 115 + (idx % 3) * 20;

      if (q.format === 'pg' && q.options && q.options.length > 0) {
        const wrongOpt = q.options.find((o) => o.key !== q.correctKey)?.key ?? q.options[0].key;
        simulated[q.id] = {
          questionId: q.id,
          selectedKey: shouldBeCorrect ? q.correctKey : wrongOpt,
          flagged: !shouldBeCorrect && idx % 3 === 1,
          timeSpentSeconds: timeSec,
        };
      } else if (q.format === 'pgk_mcma' && q.options && q.options.length > 0) {
        const wrongOpt = q.options.find((o) => !(q.correctKeys ?? []).includes(o.key))?.key;
        simulated[q.id] = {
          questionId: q.id,
          selectedKeys: shouldBeCorrect
            ? [...(q.correctKeys ?? [])]
            : wrongOpt
            ? [wrongOpt]
            : [q.options[0].key],
          flagged: !shouldBeCorrect,
          timeSpentSeconds: timeSec,
        };
      } else if (q.format === 'pgk_kategori' && q.statements) {
        const map: Record<string, boolean> = {};
        q.statements.forEach((st, sIdx) => {
          map[st.id] = shouldBeCorrect ? st.isTrue : sIdx === 0 ? st.isTrue : !st.isTrue;
        });
        simulated[q.id] = {
          questionId: q.id,
          categoryAnswers: map,
          flagged: !shouldBeCorrect,
          timeSpentSeconds: timeSec,
        };
      }
    });

    setAnswers(simulated);
    setDemoFillNotice('Jawaban simulasi demo terisi. Klik Selesai untuk melihat hasil & analisis AI.');
    setTimeout(() => setDemoFillNotice(null), 4000);
  };

  useEffect(() => {
    if (!currentQuestion) return;
    const qId = currentQuestion.id;
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
      setAnswers((prev) => {
        const cur = prev[qId] ?? { questionId: qId, flagged: false, timeSpentSeconds: 0 };
        return {
          ...prev,
          [qId]: { ...cur, timeSpentSeconds: cur.timeSpentSeconds + 1 },
        };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [currentQuestion]);

  useEffect(() => {
    if (remainingSeconds === 0 && !submittedRef.current) {
      finalizeSubmit(answers, 0);
    }
  }, [answers, finalizeSubmit, remainingSeconds]);

  useEffect(() => {
    if (submittedRef.current) return;
    saveExamDraft({
      examId: exam.id,
      userId: currentUser.id,
      startedAt,
      remainingSeconds,
      currentIndex,
      answers,
    });
  }, [answers, currentIndex, currentUser.id, exam.id, remainingSeconds, startedAt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowSubmitModal(false);
        setShowNavModal(false);
        setZoomImageUrl(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const updateCurrentAnswer = (updater: (prev: UserAnswer) => UserAnswer) => {
    if (!currentQuestion) return;
    const qId = currentQuestion.id;
    setAnswers((prev) => {
      const existing: UserAnswer = prev[qId] ?? {
        questionId: qId,
        flagged: false,
        timeSpentSeconds: 0,
      };
      return {
        ...prev,
        [qId]: updater(existing),
      };
    });
  };

  const currentAns = currentQuestion ? answers[currentQuestion.id] : undefined;
  const answeredCount = questions.filter((q) => isAnswerProvided(q, answers[q.id])).length;
  const flaggedCount = questions.filter((q) => answers[q.id]?.flagged).length;
  const unansweredCount = questions.length - answeredCount;
  const progressPct = Math.round((answeredCount / Math.max(1, questions.length)) * 100);
  const isLowTime = remainingSeconds <= 300;
  const isCriticalTime = remainingSeconds <= 120;

  const textSizeClass =
    fontScale === 'sm' ? 'text-sm' : fontScale === 'lg' ? 'text-lg' : 'text-base';

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Distraction-Free Sticky Top Bar (NO sidebar!) */}
      <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
          {/* Back Button + Exam Title */}
          <div className="min-w-0 flex items-center gap-2.5 sm:gap-3">
            <Link
              href="/lms"
              title="Kembali ke beranda (progres otomatis tersimpan)"
              className="tka-btn min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#F1F5F9] hover:bg-[#FEF2F2] text-[#0F172A] hover:text-[#B91C1C] shrink-0 inline-flex items-center gap-1.5"
            >
              <span aria-hidden="true">←</span>
              <span>Kembali</span>
            </Link>

            <div className="min-w-0 hidden sm:block">
              <p className="text-xs sm:text-sm font-extrabold truncate text-[#0F172A]">
                {exam.title}
              </p>
              <p className="text-[11px] text-[#64748B] tabular-nums-mono">
                Soal {currentIndex + 1}/{questions.length} • Dijawab {answeredCount}
              </p>
            </div>
          </div>

          {/* Timer + Optional Question List + Submit */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Font size toggle (md+) */}
            <div className="hidden md:flex items-center rounded-full bg-[#F1F5F9] p-0.5">
              {(
                [
                  { id: 'sm', label: 'A-' },
                  { id: 'md', label: 'A' },
                  { id: 'lg', label: 'A+' },
                ] as const
              ).map((sz) => (
                <button
                  key={sz.id}
                  type="button"
                  onClick={() => setFontScale(sz.id)}
                  aria-label={`Ukuran teks ${sz.label}`}
                  className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-bold cursor-pointer ${
                    fontScale === sz.id ? 'bg-white text-[#B91C1C] shadow-xs' : 'text-[#64748B]'
                  }`}
                >
                  {sz.label}
                </button>
              ))}
            </div>

            {/* Countdown Timer */}
            <div
              role="timer"
              aria-live="off"
              className={`min-h-[40px] px-3 sm:px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5 tabular-nums-mono text-xs sm:text-sm font-extrabold border ${
                isCriticalTime
                  ? 'bg-[#B91C1C] text-white border-[#B91C1C] animate-pulse'
                  : isLowTime
                  ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                  : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
              }`}
            >
              <IconClock className="w-4 h-4 shrink-0" />
              <span>{formatDuration(remainingSeconds)}</span>
            </div>

            {/* Popup Question Navigator Button */}
            <button
              type="button"
              onClick={() => setShowNavModal(true)}
              className="tka-btn min-h-[40px] px-3 py-1.5 rounded-full border border-[#CBD5E1] bg-white hover:border-[#0F172A] text-xs font-bold text-[#0F172A] tabular-nums-mono cursor-pointer"
            >
              {currentIndex + 1}/{questions.length}
            </button>

            <button
              type="button"
              onClick={handleQuickDemoFill}
              title="Isi cepat untuk demo"
              className="hidden sm:inline-flex min-h-[40px] items-center px-3 py-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#B91C1C] text-[11px] font-bold text-[#475569] cursor-pointer"
            >
              Demo Isi
            </button>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="tka-btn min-h-[40px] px-4 py-1.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>

        {/* Thin Live Progress Bar */}
        <div className="w-full h-1 bg-[#F1F5F9]">
          <div
            className="h-full bg-[#B91C1C] transition-[width] duration-300"
            style={{ width: `${Math.max(4, progressPct)}%` }}
          />
        </div>
      </header>

      {demoFillNotice && (
        <div
          role="status"
          className="tka-enter bg-[#ECFDF5] border-b border-[#A7F3D0] text-[#0F766E] text-xs font-bold px-4 py-2 text-center"
        >
          {demoFillNotice}
        </div>
      )}

      {/* Centered Single-Page Distraction-Free Question Area */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {currentQuestion && (
          <section
            key={currentQuestion.id}
            className="tka-enter tka-card overflow-hidden flex flex-col"
          >
            {/* Question Metadata Bar */}
            <div className="px-5 sm:px-7 py-3.5 border-b border-[#F1F5F9] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-extrabold px-2.5 py-0.5 rounded-full bg-[#B91C1C] text-white tabular-nums-mono">
                  #{currentIndex + 1}
                </span>
                <span className="font-extrabold text-[#0F172A]">
                  {subjectMap.get(currentQuestion.subjectId) ?? currentQuestion.subjectId}
                </span>
                <span className="text-[#64748B]">• {currentQuestion.subtopic}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-white border border-[#E2E8F0] font-bold text-[#475569]">
                  {labelFormat(currentQuestion.format)}
                </span>
                <span className="text-[#64748B] hidden sm:inline">
                  {labelDifficulty(currentQuestion.difficulty)}
                </span>
              </div>
            </div>

            {/* Question Body */}
            <div className={`p-5 sm:p-7 space-y-5 ${textSizeClass}`}>
              {currentQuestion.stimulus && (
                <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 sm:p-5 leading-relaxed text-[#0F172A]">
                  <p className="whitespace-pre-line">{currentQuestion.stimulus}</p>
                </div>
              )}

              {currentQuestion.imageUrl && (
                <figure className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center space-y-2">
                  <button
                    type="button"
                    onClick={() => setZoomImageUrl(currentQuestion.imageUrl ?? null)}
                    className="block mx-auto cursor-zoom-in group"
                    title="Klik untuk memperbesar gambar"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={currentQuestion.imageUrl}
                      alt={currentQuestion.imageCaption ?? 'Gambar soal'}
                      className="max-h-72 w-auto mx-auto object-contain rounded-xl border border-[#E2E8F0] bg-white p-1.5 transition-transform duration-200 group-hover:scale-[1.01]"
                    />
                  </button>
                  {currentQuestion.imageCaption && (
                    <figcaption className="text-xs text-[#64748B]">
                      {currentQuestion.imageCaption}
                    </figcaption>
                  )}
                </figure>
              )}

              <div className="space-y-1">
                <p className="font-extrabold text-[#0F172A] leading-relaxed">
                  {currentQuestion.stem}
                </p>
                <p className="text-xs text-[#64748B]">
                  {currentQuestion.format === 'pg' && 'Pilih satu jawaban paling tepat.'}
                  {currentQuestion.format === 'pgk_mcma' &&
                    'Pilih semua pernyataan yang benar (lebih dari satu).'}
                  {currentQuestion.format === 'pgk_kategori' &&
                    'Tentukan Benar atau Salah untuk setiap pernyataan.'}
                </p>
              </div>

              {/* Format 1: PG */}
              {currentQuestion.format === 'pg' && currentQuestion.options && (
                <div
                  role="radiogroup"
                  aria-label="Pilihan jawaban"
                  className={
                    currentQuestion.options.some((o) => Boolean(o.imageUrl))
                      ? 'grid grid-cols-1 sm:grid-cols-2 gap-3'
                      : 'space-y-2.5'
                  }
                >
                  {currentQuestion.options.map((opt) => {
                    const selected = currentAns?.selectedKey === opt.key;
                    return (
                      <label
                        key={opt.key}
                        className={`min-h-[54px] flex flex-col gap-2.5 p-4 rounded-2xl border transition-all cursor-pointer ${
                          selected
                            ? 'bg-[#FEF2F2] border-[#B91C1C] text-[#0F172A] shadow-xs'
                            : 'bg-white border-[#E2E8F0] hover:border-[#FCA5A5] text-[#0F172A]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name={`q-${currentQuestion.id}`}
                            checked={selected}
                            onChange={() =>
                              updateCurrentAnswer((prev) => ({
                                ...prev,
                                selectedKey: opt.key,
                              }))
                            }
                            className="mt-1 w-4 h-4 accent-[#B91C1C] shrink-0"
                          />
                          <span className="font-extrabold tabular-nums-mono shrink-0">
                            {opt.key}.
                          </span>
                          {opt.text && <span className="leading-relaxed">{opt.text}</span>}
                        </div>
                        {opt.imageUrl && (
                          <div className="pl-7">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={opt.imageUrl}
                              alt={`Gambar pilihan ${opt.key}`}
                              className="max-h-40 w-auto object-contain rounded-xl border border-[#E2E8F0] bg-white p-1"
                            />
                          </div>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}

              {/* Format 2: PGK MCMA */}
              {currentQuestion.format === 'pgk_mcma' && currentQuestion.options && (
                <div
                  role="group"
                  aria-label="Pilihan jawaban kompleks"
                  className={
                    currentQuestion.options.some((o) => Boolean(o.imageUrl))
                      ? 'grid grid-cols-1 sm:grid-cols-2 gap-3'
                      : 'space-y-2.5'
                  }
                >
                  {currentQuestion.options.map((opt) => {
                    const selectedKeys = currentAns?.selectedKeys ?? [];
                    const checked = selectedKeys.includes(opt.key);
                    return (
                      <label
                        key={opt.key}
                        className={`min-h-[54px] flex flex-col gap-2.5 p-4 rounded-2xl border transition-all cursor-pointer ${
                          checked
                            ? 'bg-[#FEF2F2] border-[#B91C1C] text-[#0F172A] shadow-xs'
                            : 'bg-white border-[#E2E8F0] hover:border-[#FCA5A5] text-[#0F172A]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              updateCurrentAnswer((prev) => {
                                const prevKeys = prev.selectedKeys ?? [];
                                const nextKeys = prevKeys.includes(opt.key)
                                  ? prevKeys.filter((k) => k !== opt.key)
                                  : [...prevKeys, opt.key];
                                return { ...prev, selectedKeys: nextKeys };
                              })
                            }
                            className="mt-1 w-4 h-4 accent-[#B91C1C] shrink-0"
                          />
                          <span className="font-extrabold tabular-nums-mono shrink-0">
                            {opt.key}.
                          </span>
                          {opt.text && <span className="leading-relaxed">{opt.text}</span>}
                        </div>
                        {opt.imageUrl && (
                          <div className="pl-7">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={opt.imageUrl}
                              alt={`Gambar pilihan ${opt.key}`}
                              className="max-h-40 w-auto object-contain rounded-xl border border-[#E2E8F0] bg-white p-1"
                            />
                          </div>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}

              {/* Format 3: PGK Kategori */}
              {currentQuestion.format === 'pgk_kategori' && currentQuestion.statements && (
                <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0]">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs text-[#64748B]">
                        <th className="p-3.5 font-bold">Pernyataan</th>
                        <th className="p-3.5 font-bold text-center w-24">Benar</th>
                        <th className="p-3.5 font-bold text-center w-24">Salah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {currentQuestion.statements.map((st) => {
                        const val = currentAns?.categoryAnswers?.[st.id];
                        return (
                          <tr key={st.id} className="bg-white">
                            <td className="p-3.5 leading-relaxed text-[#0F172A]">{st.text}</td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                aria-pressed={val === true}
                                onClick={() =>
                                  updateCurrentAnswer((prev) => ({
                                    ...prev,
                                    categoryAnswers: {
                                      ...(prev.categoryAnswers ?? {}),
                                      [st.id]: true,
                                    },
                                  }))
                                }
                                className={`min-h-[40px] min-w-[70px] px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                                  val === true
                                    ? 'bg-[#0F766E] text-white border-[#0F766E]'
                                    : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#0F766E]'
                                }`}
                              >
                                Benar
                              </button>
                            </td>
                            <td className="p-2 text-center">
                              <button
                                type="button"
                                aria-pressed={val === false}
                                onClick={() =>
                                  updateCurrentAnswer((prev) => ({
                                    ...prev,
                                    categoryAnswers: {
                                      ...(prev.categoryAnswers ?? {}),
                                      [st.id]: false,
                                    },
                                  }))
                                }
                                className={`min-h-[40px] min-w-[70px] px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                                  val === false
                                    ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                    : 'bg-white text-[#475569] border-[#CBD5E1] hover:border-[#B91C1C]'
                                }`}
                              >
                                Salah
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Clean Footer Navigation */}
            <div className="px-5 sm:px-7 py-4 border-t border-[#F1F5F9] bg-[#F8FAFC] flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="min-h-[44px] px-4 sm:px-5 py-2 rounded-full text-xs sm:text-sm font-bold border border-[#CBD5E1] bg-white text-[#0F172A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                ← Sebelumnya
              </button>

              <button
                type="button"
                aria-pressed={Boolean(currentAns?.flagged)}
                onClick={() =>
                  updateCurrentAnswer((prev) => ({ ...prev, flagged: !prev.flagged }))
                }
                className={`min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold border cursor-pointer ${
                  currentAns?.flagged
                    ? 'bg-[#FFFBEB] border-[#D97706] text-[#B45309]'
                    : 'bg-white border-[#CBD5E1] text-[#64748B] hover:border-[#D97706]'
                }`}
              >
                <IconFlag className="w-4 h-4" />
                <span>{currentAns?.flagged ? 'Ragu-Ragu' : 'Tandai Ragu'}</span>
              </button>

              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="tka-btn min-h-[44px] px-5 sm:px-6 py-2 rounded-full text-xs sm:text-sm font-bold bg-[#0F172A] hover:bg-[#1E293B] text-white cursor-pointer"
                >
                  Berikutnya →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(true)}
                  className="tka-btn min-h-[44px] px-5 sm:px-6 py-2 rounded-full text-xs sm:text-sm font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white cursor-pointer"
                >
                  Kumpulkan Ujian
                </button>
              )}
            </div>
          </section>
        )}
      </main>

      {/* Optional On-Demand Question List Modal (only when clicked!) */}
      {showNavModal && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Daftar nomor soal"
            className="tka-modal-backdrop fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowNavModal(false);
            }}
          >
            <div className="tka-modal-panel bg-white rounded-3xl border border-[#E2E8F0] shadow-2xl w-full max-w-sm p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3">
                <div>
                  <h2 className="text-sm font-extrabold text-[#0F172A]">Daftar Soal</h2>
                  <p className="text-[11px] text-[#64748B] tabular-nums-mono">
                    Terjawab {answeredCount} • Ragu {flaggedCount} • Kosong {unansweredCount}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowNavModal(false)}
                  aria-label="Tutup daftar soal"
                  className="min-h-[38px] min-w-[38px] rounded-full hover:bg-[#F1F5F9] inline-flex items-center justify-center cursor-pointer"
                >
                  <IconClose className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const ans = answers[q.id];
                  const answered = isAnswerProvided(q, ans);
                  const flagged = Boolean(ans?.flagged);
                  const isCurrent = idx === currentIndex;

                  let style = 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A] hover:border-[#B91C1C]';
                  if (flagged) style = 'bg-[#FFFBEB] border-[#D97706] text-[#B45309]';
                  else if (answered) style = 'bg-[#0F766E] border-[#0F766E] text-white';

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setCurrentIndex(idx);
                        setShowNavModal(false);
                      }}
                      className={`min-h-[42px] rounded-xl text-sm font-bold tabular-nums-mono border cursor-pointer ${style} ${
                        isCurrent ? 'ring-2 ring-offset-2 ring-[#B91C1C]' : ''
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowNavModal(false);
                  setShowSubmitModal(true);
                }}
                className="tka-btn w-full min-h-[44px] rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer"
              >
                Selesai &amp; Kumpulkan
              </button>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="submit-modal-title"
            className="tka-modal-backdrop fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowSubmitModal(false);
            }}
          >
            <div className="tka-modal-panel bg-white rounded-3xl border border-[#E2E8F0] shadow-2xl w-full max-w-md p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3">
                <h2 id="submit-modal-title" className="text-base font-extrabold text-[#0F172A]">
                  Kumpulkan Ujian?
                </h2>
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  aria-label="Tutup konfirmasi"
                  className="min-h-[38px] min-w-[38px] rounded-full hover:bg-[#F1F5F9] inline-flex items-center justify-center cursor-pointer"
                >
                  <IconClose className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-3">
                  <p className="text-xl font-extrabold text-[#0F766E] tabular-nums-mono">
                    {answeredCount}
                  </p>
                  <p className="text-[11px] font-bold text-[#0F766E]">Terjawab</p>
                </div>
                <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-3">
                  <p className="text-xl font-extrabold text-[#B45309] tabular-nums-mono">
                    {flaggedCount}
                  </p>
                  <p className="text-[11px] font-bold text-[#B45309]">Ragu</p>
                </div>
                <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-3">
                  <p className="text-xl font-extrabold text-[#B91C1C] tabular-nums-mono">
                    {unansweredCount}
                  </p>
                  <p className="text-[11px] font-bold text-[#B91C1C]">Kosong</p>
                </div>
              </div>

              {unansweredCount > 0 && (
                <div className="flex items-start gap-2 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-[#B45309] p-3 text-xs">
                  <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>Masih ada {unansweredCount} soal belum dijawab.</span>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="min-h-[42px] px-4 py-2 rounded-full text-xs sm:text-sm font-bold border border-[#CBD5E1] bg-white cursor-pointer"
                >
                  Periksa Lagi
                </button>
                <button
                  type="button"
                  onClick={() => finalizeSubmit(answers, remainingSeconds)}
                  className="tka-btn min-h-[42px] px-5 py-2 rounded-full text-xs sm:text-sm font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white cursor-pointer"
                >
                  Ya, Kumpulkan
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* 3-Step AI Analyzing Transition */}
      {analyzingStep > 0 && (
        <ModalPortal>
          <div
            role="status"
            aria-live="polite"
            className="tka-modal-backdrop fixed inset-0 z-50 bg-[#0F172A]/55 flex items-center justify-center p-4"
          >
            <div className="tka-modal-panel bg-white rounded-3xl border border-[#FECACA] shadow-2xl w-full max-w-md p-6 space-y-4">
              <p className="text-xs font-extrabold text-[#B91C1C] uppercase tracking-wider flex items-center gap-1.5">
                <IconTarget className="w-4 h-4" />
                <span>Menganalisis Hasil Ujian</span>
              </p>

              <div className="space-y-2.5 text-xs sm:text-sm">
                {[
                  { step: 1, title: 'Menghitung skor berbobot TKA' },
                  { step: 2, title: 'Memetakan subtopik terlemah' },
                  { step: 3, title: 'Menyiapkan rekomendasi latihan adaptif' },
                ].map((item) => {
                  const done = analyzingStep >= item.step;
                  return (
                    <div
                      key={item.step}
                      className={`rounded-2xl p-3.5 border flex items-center gap-3 transition-all ${
                        done
                          ? 'bg-[#FEF2F2] border-[#FECACA] text-[#0F172A]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8]'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 text-xs font-bold ${
                          done ? 'bg-[#0F766E] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                        }`}
                      >
                        {done ? <IconCheck className="w-3.5 h-3.5" /> : item.step}
                      </span>
                      <p className="font-bold">{item.title}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Image Zoom Modal */}
      {zoomImageUrl && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Perbesaran gambar soal"
            className="tka-modal-backdrop fixed inset-0 z-50 bg-[#0F172A]/75 flex items-center justify-center p-4"
            onClick={() => setZoomImageUrl(null)}
          >
            <div
              className="tka-modal-panel relative max-w-4xl w-full bg-white rounded-3xl p-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setZoomImageUrl(null)}
                aria-label="Tutup perbesaran gambar"
                className="absolute top-3 right-3 min-h-[40px] min-w-[40px] rounded-full bg-[#F1F5F9] hover:bg-[#E2E8F0] inline-flex items-center justify-center text-[#0F172A] cursor-pointer"
              >
                <IconClose className="w-5 h-5" />
              </button>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={zoomImageUrl}
                alt="Perbesaran gambar soal"
                className="max-h-[80vh] w-auto mx-auto object-contain rounded-2xl"
              />
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}

function CBTExamRunnerContent() {
  const params = useParams<{ examId: string }>();
  const examId = params?.examId ?? '';
  const router = useRouter();
  const { ready, store, currentUser } = useTKA();

  const exam = useMemo(
    () => store.exams.find((e) => e.id === examId) ?? null,
    [examId, store.exams]
  );

  const questions = useMemo(() => {
    if (!exam) return [];
    const qMap = new Map(store.questions.map((q) => [q.id, q]));
    return exam.questionIds
      .map((id) => qMap.get(id))
      .filter((q): q is Question => Boolean(q));
  }, [exam, store.questions]);

  const subjectMap = useMemo(
    () => new Map(store.subjects.map((s) => [s.id, s.name])),
    [store.subjects]
  );

  useEffect(() => {
    if (!ready) return;
    if (!currentUser) {
      router.replace('/login');
    } else if (currentUser.role !== 'murid') {
      router.replace('/cms');
    }
  }, [currentUser, ready, router]);

  if (!ready || !currentUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-[#64748B]">
        Menyiapkan ujian CBT...
      </div>
    );
  }

  if (!exam || questions.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-4">
        <div className="tka-card max-w-md w-full p-7 text-center space-y-4">
          <h1 className="text-lg font-extrabold text-[#0F172A]">Paket Ujian Tidak Ditemukan</h1>
          <Link
            href="/lms"
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-2 rounded-full bg-[#B91C1C] text-white text-sm font-bold"
          >
            Kembali ke Beranda
          </Link>
        </div>
      </div>
    );
  }

  return (
    <CBTExamSession
      key={`${currentUser.id}-${exam.id}`}
      exam={exam}
      questions={questions}
      currentUser={currentUser}
      subjectMap={subjectMap}
    />
  );
}

export default function CBTExamRunnerPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-[#64748B]">
          Menyiapkan ujian CBT...
        </div>
      }
    >
      <CBTExamRunnerContent />
    </Suspense>
  );
}
