'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { BrandMark } from '@/components/AppShell';
import { ModalPortal } from '@/components/ModalPortal';
import { useTKA } from '@/components/TKAProvider';
import {
  IconAlert,
  IconCheck,
  IconClock,
  IconClose,
  IconFlag,
  IconPanelRight,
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
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [analyzingStep, setAnalyzingStep] = useState<number>(0); // 0 = idle, 1..3 = AI pipeline steps
  const [demoFillNotice, setDemoFillNotice] = useState<string | null>(null);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [desktopNavOpen, setDesktopNavOpen] = useState(true);
  const [showAdaptiveInfo, setShowAdaptiveInfo] = useState(false);
  const submittedRef = useRef(false);

  const currentQuestion = questions[currentIndex] ?? null;

  const finalizeSubmit = useCallback(
    (latestAnswers: Record<string, UserAnswer>, currentRemaining: number) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setShowSubmitModal(false);
      setAnalyzingStep(1);

      const totalDuration = exam.durationMinutes * 60;
      const usedSeconds = Math.max(1, totalDuration - currentRemaining);
      const attempt = recordAttempt({
        exam,
        answers: latestAnswers,
        startedAt,
        durationUsedSeconds: usedSeconds,
      });

      // Brief transparent AI pipeline transition so stakeholders see the 3 diagnostic stages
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
      // On standard tryout, intentionally miss ~45% of questions (concentrated on some subtopics)
      // so AI weakness detection & adaptive extra questions trigger clearly for stakeholders.
      // On adaptive drill, answer ~90% correctly to showcase mastery improvement!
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
    setDemoFillNotice(
      exam.isAdaptive
        ? 'Simulasi demo terisi (mayoritas tepat) untuk memperlihatkan kenaikan skor pasca latihan adaptif. Klik Selesai untuk melihat hasil AI.'
        : 'Simulasi demo terisi (campuran benar & keliru) agar AI mendeteksi kelemahan subtopik. Klik Selesai untuk melihat analisis AI.'
    );
    setTimeout(() => setDemoFillNotice(null), 5000);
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
        setShowMobileNav(false);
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
  const isLowTime = remainingSeconds <= 300;

  const textSizeClass =
    fontScale === 'sm' ? 'text-sm' : fontScale === 'lg' ? 'text-lg' : 'text-base';

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden w-full flex flex-col bg-[#F4F7FB] text-[#0F172A]">
      {/* Full-Width Minimal Airy CBT Top Bar */}
      <header className="shrink-0 z-30 w-full bg-white border-b border-[#E2E8F0]">
        <div className="w-full px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
          <div className="min-w-0 flex items-center gap-3">
            <Link
              href="/lms"
              className="tka-btn min-h-[40px] px-3.5 py-1.5 rounded-full text-xs font-bold bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] shrink-0 inline-flex items-center gap-2"
            >
              <BrandMark size="sm" />
              <span>Keluar</span>
            </Link>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold truncate text-[#0F172A]">{exam.title}</p>
              <p className="text-[11px] text-[#475569] tabular-nums-mono">
                Soal {currentIndex + 1} dari {questions.length} | Dijawab {answeredCount}/{questions.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div className="hidden md:flex items-center rounded-full bg-[#F4F7FB] border border-[#E2E8F0] p-1">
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
                  className={`min-h-[34px] px-3 rounded-full text-xs font-bold cursor-pointer ${
                    fontScale === sz.id ? 'bg-[#1D4ED8] text-white' : 'text-[#475569]'
                  }`}
                >
                  {sz.label}
                </button>
              ))}
            </div>

            <div
              role="timer"
              aria-live="off"
              className={`min-h-[42px] px-3.5 py-1.5 rounded-full inline-flex items-center gap-1.5 tabular-nums-mono text-sm font-bold ${
                isLowTime
                  ? 'bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA]'
                  : 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]'
              }`}
            >
              <IconClock className="w-4 h-4" />
              <span>{formatDuration(remainingSeconds)}</span>
            </div>

            <button
              type="button"
              onClick={handleQuickDemoFill}
              title="Isi cepat jawaban simulasi untuk presentasi stakeholder"
              className="tka-btn hidden sm:inline-flex min-h-[42px] items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#FED7AA] bg-[#FFF7ED] hover:bg-[#FFEDD5] text-xs font-bold text-[#C2410C] cursor-pointer"
            >
              <span>Isi Cepat Demo</span>
            </button>

            <button
              type="button"
              onClick={() => setDesktopNavOpen((v) => !v)}
              aria-expanded={desktopNavOpen}
              title={desktopNavOpen ? 'Sembunyikan navigasi soal' : 'Tampilkan navigasi soal'}
              className="tka-btn hidden lg:inline-flex min-h-[42px] items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#CBD5E1] bg-white hover:border-[#1D4ED8] text-xs font-bold text-[#0F172A] cursor-pointer"
            >
              <IconPanelRight className="w-4 h-4 text-[#1D4ED8]" />
              <span>{desktopNavOpen ? 'Lipat Navigasi' : 'Navigasi Soal'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="tka-btn min-h-[44px] px-5 py-2 rounded-full bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              Selesai
            </button>
          </div>
        </div>
      </header>

      {/* Adaptive Allocation Context Banner */}
      {demoFillNotice && (
        <div
          role="status"
          className="tka-enter bg-[#ECFDF5] border-b border-[#A7F3D0] text-[#0F766E] text-xs font-bold px-4 sm:px-8 py-2.5 text-center"
        >
          {demoFillNotice}
        </div>
      )}

      {exam.isAdaptive && exam.adaptiveSummary && (
        <div className="w-full tka-ambient-banner border-b border-[#E7E8EC] px-4 sm:px-8 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#111318] flex items-center gap-1.5">
              <IconTarget className="w-4 h-4 text-[#C2462A] shrink-0" />
              <span>
                Mode Latihan Adaptif AI: {exam.adaptiveSummary.remediationSharePct}% soal difokuskan pada subtopik terlemah Anda.
              </span>
            </p>
            <button
              type="button"
              onClick={() => setShowAdaptiveInfo((v) => !v)}
              className="text-xs font-bold text-[#C2462A] underline cursor-pointer"
            >
              {showAdaptiveInfo ? 'Sembunyikan Rincian' : 'Lihat Alasan Pemilihan Soal'}
            </button>
          </div>
          {showAdaptiveInfo && (
            <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pb-1">
              {exam.adaptiveSummary.buckets.map((b) => (
                <div key={`${b.subjectName}-${b.subtopic}`} className="bg-white/90 rounded-2xl border border-[#E7E8EC] p-3 text-xs">
                  <p className="font-bold text-[#111318]">
                    {b.subtopic} ({b.allocatedCount} soal)
                  </p>
                  <p className="text-[11px] text-[#525866] mt-0.5">{b.reason}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Full-Width 2-Pane CBT Workspace (independent center scroll on desktop) */}
      <main className="flex-1 min-h-0 w-full flex flex-col lg:flex-row">
        <div className="flex-1 min-w-0 lg:overflow-y-auto scroll-smooth tka-scroll px-4 sm:px-8 py-6">
          {currentQuestion && (
            <section
              key={currentQuestion.id}
              className="tka-enter tka-card overflow-hidden flex flex-col"
            >
            <div className="px-6 py-4 border-b border-[#E2E8F0] bg-[#EFF6FF]/60 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-extrabold px-3 py-1 rounded-full bg-[#1D4ED8] text-white tabular-nums-mono">
                  SOAL #{currentIndex + 1}
                </span>
                <span className="font-bold text-[#0F172A]">
                  {subjectMap.get(currentQuestion.subjectId) ?? currentQuestion.subjectId}
                </span>
                <span className="text-[#475569]">| {currentQuestion.subtopic}</span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-3 py-1 rounded-full bg-white border border-[#BFDBFE] font-bold text-[#1D4ED8]">
                  {labelFormat(currentQuestion.format)}
                </span>
                <span className="text-[#475569] hidden sm:inline font-medium">
                  {labelDifficulty(currentQuestion.difficulty)}
                </span>
              </div>
            </div>

            <div className={`p-6 sm:p-8 space-y-6 ${textSizeClass}`}>
              {currentQuestion.stimulus && (
                <div className="rounded-2xl bg-[#F4F7FB] border border-[#E2E8F0] p-5 sm:p-6 leading-relaxed text-[#0F172A]">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#475569] mb-2">
                    Wacana / Stimulus
                  </p>
                  <p className="whitespace-pre-line">{currentQuestion.stimulus}</p>
                </div>
              )}

              {currentQuestion.imageUrl && (
                <figure className="rounded-2xl border border-[#BFDBFE] bg-[#F8FAFC] p-4 sm:p-5 text-center space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setZoomImageUrl(currentQuestion.imageUrl ?? null)}
                    className="block mx-auto cursor-zoom-in group"
                    title="Klik untuk memperbesar gambar"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={currentQuestion.imageUrl}
                      alt={currentQuestion.imageCaption ?? 'Gambar soal TKA'}
                      className="max-h-72 w-auto mx-auto object-contain rounded-xl border border-[#E2E8F0] bg-white p-1.5 transition-transform duration-200 group-hover:scale-[1.01]"
                    />
                  </button>
                  <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#475569]">
                    {currentQuestion.imageCaption && <span>{currentQuestion.imageCaption}</span>}
                    <button
                      type="button"
                      onClick={() => setZoomImageUrl(currentQuestion.imageUrl ?? null)}
                      className="font-bold text-[#1D4ED8] underline cursor-pointer"
                    >
                      Perbesar Gambar
                    </button>
                  </div>
                </figure>
              )}

              <div className="space-y-1.5">
                <p className="font-extrabold text-[#111318] leading-relaxed">{currentQuestion.stem}</p>
                <p className="text-xs text-[#525866]">
                  {currentQuestion.format === 'pg' && 'Petunjuk: Pilih satu jawaban yang paling tepat.'}
                  {currentQuestion.format === 'pgk_mcma' &&
                    'Petunjuk: Pilih semua pernyataan yang benar (bisa lebih dari satu jawaban).'}
                  {currentQuestion.format === 'pgk_kategori' &&
                    'Petunjuk: Tentukan status Benar atau Salah untuk setiap pernyataan di bawah ini.'}
                </p>
              </div>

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
                            ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#0F172A] shadow-xs'
                            : 'bg-white border-[#E2E8F0] hover:border-[#93C5FD] text-[#0F172A]'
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
                            className="mt-1 w-4 h-4 accent-[#1D4ED8] shrink-0"
                          />
                          <span className="font-extrabold tabular-nums-mono shrink-0">{opt.key}.</span>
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
                            ? 'bg-[#EFF6FF] border-[#1D4ED8] text-[#0F172A] shadow-xs'
                            : 'bg-white border-[#E2E8F0] hover:border-[#93C5FD] text-[#0F172A]'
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
                            className="mt-1 w-4 h-4 accent-[#1D4ED8] shrink-0"
                          />
                          <span className="font-extrabold tabular-nums-mono shrink-0">{opt.key}.</span>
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

              {currentQuestion.format === 'pgk_kategori' && currentQuestion.statements && (
                <div className="overflow-x-auto rounded-2xl border border-[#E7E8EC]">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#F4F5F7] border-b border-[#E7E8EC] text-xs text-[#525866]">
                        <th className="p-3.5 font-bold">Pernyataan</th>
                        <th className="p-3.5 font-bold text-center w-24">Benar</th>
                        <th className="p-3.5 font-bold text-center w-24">Salah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFF0F4]">
                      {currentQuestion.statements.map((st) => {
                        const val = currentAns?.categoryAnswers?.[st.id];
                        return (
                          <tr key={st.id} className="bg-white">
                            <td className="p-3.5 leading-relaxed text-[#111318]">{st.text}</td>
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
                                className={`min-h-[44px] min-w-[76px] px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                                  val === true
                                    ? 'bg-[#156E48] text-white border-[#156E48]'
                                    : 'bg-white text-[#525866] border-[#D4D7DF] hover:border-[#111318]'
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
                                className={`min-h-[44px] min-w-[76px] px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                                  val === false
                                    ? 'bg-[#BA2525] text-white border-[#BA2525]'
                                    : 'bg-white text-[#525866] border-[#D4D7DF] hover:border-[#111318]'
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

            <div className="px-6 py-4 border-t border-[#E7E8EC] bg-[#FAFAFB] flex flex-wrap items-center justify-between gap-2.5">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                className="min-h-[44px] px-5 py-2 rounded-full text-sm font-bold border border-[#D4D7DF] bg-white text-[#111318] disabled:opacity-40 cursor-pointer"
              >
                Sebelumnya
              </button>

              <button
                type="button"
                aria-pressed={Boolean(currentAns?.flagged)}
                onClick={() =>
                  updateCurrentAnswer((prev) => ({ ...prev, flagged: !prev.flagged }))
                }
                className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-bold border cursor-pointer ${
                  currentAns?.flagged
                    ? 'bg-[#FEF5E6] border-[#8E5200] text-[#8E5200]'
                    : 'bg-white border-[#D4D7DF] text-[#525866] hover:border-[#8E5200]'
                }`}
              >
                <IconFlag className="w-4 h-4" />
                <span>{currentAns?.flagged ? 'Ditandai Ragu-Ragu' : 'Tandai Ragu-Ragu'}</span>
              </button>

              {currentIndex < questions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                  className="tka-btn min-h-[44px] px-6 py-2 rounded-full text-sm font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
                >
                  Soal Berikutnya
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(true)}
                  className="tka-btn min-h-[44px] px-6 py-2 rounded-full text-sm font-bold bg-[#C2410C] hover:bg-[#9A3412] text-white cursor-pointer"
                >
                  Kumpulkan Ujian
                </button>
              )}
            </div>
          </section>
          )}
        </div>

        {/* Floating Right Question Navigator Panel (smoothly collapsible on desktop, toggleable on mobile) */}
        <aside
          className={`shrink-0 transition-[width,padding,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            desktopNavOpen
              ? 'lg:w-[320px] xl:w-[340px] px-4 sm:px-8 lg:pl-0 lg:pr-6 py-4 lg:py-6 lg:overflow-y-auto tka-scroll opacity-100'
              : 'px-4 sm:px-8 py-4 lg:w-0 lg:p-0 lg:overflow-hidden lg:opacity-0 lg:pointer-events-none'
          } space-y-4`}
        >
          <div className="lg:hidden">
            <button
              type="button"
              onClick={() => setShowMobileNav((v) => !v)}
              className="w-full min-h-[44px] px-4 py-2 rounded-2xl bg-white border border-[#E7E8EC] text-sm font-bold text-[#111318] flex items-center justify-between cursor-pointer"
            >
              <span>Daftar Nomor Soal ({answeredCount}/{questions.length})</span>
              <span>{showMobileNav ? 'Tutup' : 'Buka'}</span>
            </button>
          </div>

          <div
            className={`tka-panel-float p-5 space-y-4 lg:w-[296px] xl:w-[316px] ${
              showMobileNav ? 'block tka-enter' : 'hidden lg:block'
            }`}
          >
            <div className="flex items-center justify-between border-b border-[#E7E8EC] pb-3">
              <h2 className="text-sm font-extrabold text-[#111318]">Navigasi Soal</h2>
              <span className="text-xs font-bold text-[#525866] tabular-nums-mono">
                {answeredCount}/{questions.length}
              </span>
            </div>

            <div className="grid grid-cols-5 gap-2">
              {questions.map((q, idx) => {
                const ans = answers[q.id];
                const answered = isAnswerProvided(q, ans);
                const flagged = Boolean(ans?.flagged);
                const isCurrent = idx === currentIndex;

                let style = 'bg-[#F4F7FB] border-[#E2E8F0] text-[#0F172A] hover:border-[#1D4ED8]';
                if (flagged) {
                  style = 'bg-[#FEF3C7] border-[#D97706] text-[#92400E]';
                } else if (answered) {
                  style = 'bg-[#0F766E] border-[#0F766E] text-white';
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setShowMobileNav(false);
                    }}
                    aria-label={`Soal nomor ${idx + 1}, ${
                      flagged ? 'ragu-ragu' : answered ? 'sudah dijawab' : 'belum dijawab'
                    }`}
                    aria-current={isCurrent ? 'step' : undefined}
                    className={`min-h-[44px] rounded-xl text-sm font-bold tabular-nums-mono border cursor-pointer ${style} ${
                      isCurrent ? 'ring-2 ring-offset-2 ring-[#1D4ED8]' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-[#E7E8EC] grid grid-cols-2 gap-2 text-xs text-[#525866]">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-[#156E48] inline-block shrink-0" />
                <span>Terjawab ({answeredCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-[#FEF5E6] border border-[#8E5200] inline-block shrink-0" />
                <span>Ragu ({flaggedCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-[#F4F5F7] border border-[#D4D7DF] inline-block shrink-0" />
                <span>Kosong ({unansweredCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-white border-2 border-[#111318] inline-block shrink-0" />
                <span>Aktif</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowSubmitModal(true)}
              className="tka-btn w-full min-h-[46px] rounded-full bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              Selesai &amp; Analisis AI
            </button>
          </div>
        </aside>
      </main>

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
          <div className="tka-modal-panel bg-white rounded-3xl border border-[#E7E8EC] shadow-2xl w-full max-w-md p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E7E8EC] pb-3">
              <h2 id="submit-modal-title" className="text-lg font-extrabold text-[#111318]">
                Konfirmasi Pengumpulan Ujian
              </h2>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                aria-label="Tutup konfirmasi"
                className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[#F4F5F7] inline-flex items-center justify-center cursor-pointer"
              >
                <IconClose className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-[#EAF7F0] border border-[#BCE5CE] p-3">
                <p className="text-xl font-extrabold text-[#156E48] tabular-nums-mono">{answeredCount}</p>
                <p className="text-[11px] font-bold text-[#156E48]">Terjawab</p>
              </div>
              <div className="rounded-2xl bg-[#FEF5E6] border border-[#F5DCB0] p-3">
                <p className="text-xl font-extrabold text-[#8E5200] tabular-nums-mono">{flaggedCount}</p>
                <p className="text-[11px] font-bold text-[#8E5200]">Ragu-Ragu</p>
              </div>
              <div className="rounded-2xl bg-[#FDEEEE] border border-[#F8D0D0] p-3">
                <p className="text-xl font-extrabold text-[#BA2525] tabular-nums-mono">{unansweredCount}</p>
                <p className="text-[11px] font-bold text-[#BA2525]">Kosong</p>
              </div>
            </div>

            {unansweredCount > 0 && (
              <div className="flex items-start gap-2 rounded-2xl bg-[#FEF5E6] border border-[#F5DCB0] text-[#8E5200] p-3.5 text-xs">
                <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Masih ada {unansweredCount} soal belum dijawab. Anda dapat meninjau ulang atau tetap mengumpulkan sekarang.
                </span>
              </div>
            )}

            <p className="text-xs text-[#525866]">
              Setelah dikumpulkan, nilai TKA, pembahasan per soal, dan profil kelemahan AI akan langsung ditampilkan.
            </p>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="min-h-[44px] px-4 py-2 rounded-full text-sm font-bold border border-[#D4D7DF] bg-white cursor-pointer"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                onClick={() => finalizeSubmit(answers, remainingSeconds)}
                className="tka-btn min-h-[44px] px-5 py-2 rounded-full text-sm font-bold bg-[#C2410C] hover:bg-[#9A3412] text-white cursor-pointer"
              >
                Ya, Kumpulkan
              </button>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}
      {analyzingStep > 0 && (
        <ModalPortal>
          <div
            role="status"
            aria-live="polite"
            className="tka-modal-backdrop fixed inset-0 z-50 bg-[#0F172A]/55 flex items-center justify-center p-4"
          >
            <div className="tka-modal-panel bg-white rounded-3xl border border-[#BFDBFE] shadow-2xl w-full max-w-md p-6 sm:p-7 space-y-5">
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[#1D4ED8] uppercase tracking-wider tabular-nums-mono flex items-center gap-1.5">
                  <IconTarget className="w-4 h-4" />
                  <span>Mesin Diagnostik AI Sedang Bekerja</span>
                </p>
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  Menganalisis Jawaban &amp; Profil Kelemahan
                </h2>
              </div>

              <div className="space-y-3 text-xs sm:text-sm">
                {[
                  {
                    step: 1,
                    title: 'Menilai jawaban PG, PGK Multi-Jawaban, & PGK Kategori',
                    sub: 'Menghitung skor berbobot kesulitan dan level kognitif.',
                  },
                  {
                    step: 2,
                    title: 'Memprediksi subtopik terlemah & pola kesalahan',
                    sub: 'Menggabungkan akurasi, durasi pengerjaan, dan penanda ragu.',
                  },
                  {
                    step: 3,
                    title: 'Menyusun skema porsi soal latihan adaptif',
                    sub: 'Mengalokasikan 65 sampai 75 persen soal ke materi prioritas.',
                  },
                ].map((item) => {
                  const done = analyzingStep >= item.step;
                  return (
                    <div
                      key={item.step}
                      className={`rounded-2xl p-3.5 border flex items-start gap-3 transition-all duration-300 ${
                        done
                          ? 'bg-[#EFF6FF] border-[#BFDBFE] text-[#0F172A]'
                          : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#94A3B8]'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full inline-flex items-center justify-center shrink-0 mt-0.5 text-xs font-bold ${
                          done ? 'bg-[#0F766E] text-white' : 'bg-[#E2E8F0] text-[#64748B]'
                        }`}
                      >
                        {done ? <IconCheck className="w-3.5 h-3.5" /> : item.step}
                      </span>
                      <div>
                        <p className="font-bold leading-snug">{item.title}</p>
                        <p className="text-[11px] text-[#475569] mt-0.5">{item.sub}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
      {zoomImageUrl && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pratinjau perbesaran gambar soal"
            className="tka-modal-backdrop fixed inset-0 z-50 bg-[#0F172A]/75 flex items-center justify-center p-4"
            onClick={() => setZoomImageUrl(null)}
          >
            <div
              className="tka-modal-panel relative max-w-4xl w-full bg-white rounded-3xl p-4 sm:p-5 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setZoomImageUrl(null)}
                aria-label="Tutup perbesaran gambar"
                className="absolute top-3 right-3 min-h-[44px] min-w-[44px] rounded-full bg-[#F4F7FB] hover:bg-[#E2E8F0] inline-flex items-center justify-center text-[#0F172A] cursor-pointer"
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
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFB] text-sm text-[#525866]">
        Menyiapkan ruang ujian CBT...
      </div>
    );
  }

  if (!exam || questions.length === 0) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAFAFB] p-4">
        <div className="tka-card max-w-md w-full p-7 text-center space-y-4">
          <h1 className="text-lg font-extrabold text-[#111318]">Paket Ujian Tidak Ditemukan</h1>
          <p className="text-sm text-[#525866]">
            Paket ujian yang Anda buka tidak tersedia atau belum memiliki butir soal.
          </p>
          <Link
            href="/lms"
            className="min-h-[44px] inline-flex items-center justify-center px-6 py-2 rounded-full bg-[#111318] text-white text-sm font-bold"
          >
            Kembali ke Beranda LMS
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
        <div className="min-h-screen flex items-center justify-center bg-[#FAFAFB] text-sm text-[#525866]">
          Menyiapkan ruang ujian CBT...
        </div>
      }
    >
      <CBTExamRunnerContent />
    </Suspense>
  );
}
