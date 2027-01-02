'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AIModelTooltip } from '@/components/AIModelTooltip';
import { MASCOT_POSES } from '@/components/BrandLogo';
import { IconArrowRight, IconSparkles } from '@/components/Icons';
import { formatDateTimeID } from '@/lib/formatters';
import {
  apiMeCreateRemediationSession,
  apiMeGetStudyPlanner,
  apiMeSubmitRemediationSession,
  generateLocalRemediationSession,
  loadLocalStudyPlannerDashboard,
  submitLocalRemediationSession,
  type RemediationSessionDTO,
  type RemediationSubjectFocus,
  type StudyPlannerDashboardDTO,
} from '@/lib/study-planner-api';

const SUBJECT_FOCUS_OPTIONS: Array<{ id: RemediationSubjectFocus; label: string; hint: string }> = [
  { id: 'ALL', label: 'Otomatis (Campuran Lemah)', hint: 'Matematika + B. Indonesia + B. Inggris' },
  { id: 'MTK', label: 'Matematika Wajib', hint: 'Pola sama, angka diacak baru' },
  { id: 'BIN', label: 'Bahasa Indonesia', hint: 'Kompetensi sama, konteks bacaan & kalimat baru' },
  { id: 'BIG', label: 'Bahasa Inggris', hint: 'Reading, Vocabulary & Grammar variasi baru' },
  { id: 'PILIHAN', label: 'Fisika & Ekonomi', hint: 'Mapel pilihan dengan data & skenario acak' },
];

function AdaptivePracticeInner() {
  const searchParams = useSearchParams();
  const fromAttempt = searchParams.get('fromAttempt');
  const autoStart = searchParams.get('auto') === '1';

  const [planner, setPlanner] = useState<StudyPlannerDashboardDTO | null>(null);
  const [activeSession, setActiveSession] = useState<RemediationSessionDTO | null>(null);
  const [subjectFocus, setSubjectFocus] = useState<RemediationSubjectFocus>('ALL');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const autoTriggeredRef = useRef(false);

  const loadPlanner = useCallback(async () => {
    setLoading(true);
    const res = await apiMeGetStudyPlanner();
    if (res.ok) {
      setPlanner(res.data);
      const firstOpen = res.data.remediation_sessions.find((s) => s.status === 'IN_PROGRESS');
      if (firstOpen && !autoStart) {
        setActiveSession(firstOpen);
      }
    } else if (res.unreachable) {
      const local = loadLocalStudyPlannerDashboard();
      setPlanner(local);
      const firstOpen = local.remediation_sessions.find((s) => s.status === 'IN_PROGRESS');
      if (firstOpen && !autoStart) {
        setActiveSession(firstOpen);
      }
    }
    setLoading(false);
  }, [autoStart]);

  useEffect(() => {
    loadPlanner();
  }, [loadPlanner]);

  const handleGenerateSession = useCallback(
    async (overrideFocus?: RemediationSubjectFocus) => {
      if (creating) return;
      const chosenFocus = overrideFocus ?? subjectFocus;
      setCreating(true);
      setNotice(null);
      setAnswers({});

      const res = await apiMeCreateRemediationSession({
        source_attempt_id: fromAttempt || planner?.evidence_summary.latest_attempt_id || null,
        question_count: 6,
        subject_focus: chosenFocus,
      });
      if (res.ok) {
        setActiveSession(res.data);
        setPlanner((prev) =>
          prev
            ? { ...prev, remediation_sessions: [res.data, ...prev.remediation_sessions] }
            : prev
        );
        setNotice(
          'Sesi latihan variasi baru berhasil disiapkan — materi & kompetensi tetap sama dengan angka, teks bacaan, dan kosakata yang diperbarui.'
        );
      } else if (res.unreachable) {
        const gaps = planner?.competency_gaps ?? loadLocalStudyPlannerDashboard().competency_gaps;
        const localSess = generateLocalRemediationSession(gaps, fromAttempt, 6, chosenFocus);
        setActiveSession(localSess);
        setPlanner((prev) =>
          prev
            ? { ...prev, remediation_sessions: [localSess, ...prev.remediation_sessions] }
            : loadLocalStudyPlannerDashboard()
        );
        setNotice(
          'Sesi latihan variasi baru berhasil disiapkan — materi & kompetensi tetap sama dengan angka, teks bacaan, dan kosakata yang diperbarui.'
        );
      } else {
        setNotice(res.detail);
      }
      setCreating(false);
    },
    [creating, fromAttempt, planner, subjectFocus]
  );

  // Auto-generate when navigated from Rapor CTA (?auto=1)
  useEffect(() => {
    if (!loading && autoStart && !autoTriggeredRef.current) {
      autoTriggeredRef.current = true;
      handleGenerateSession();
    }
  }, [autoStart, handleGenerateSession, loading]);

  const answeredCount = useMemo(() => {
    if (!activeSession) return 0;
    return activeSession.questions.filter((q) => Boolean(answers[q.id])).length;
  }, [activeSession, answers]);

  const handleSubmitAnswers = async () => {
    if (!activeSession || submitting || activeSession.status === 'COMPLETED') return;
    setSubmitting(true);
    setNotice(null);

    const res = await apiMeSubmitRemediationSession(activeSession.id, answers);
    if (res.ok) {
      setActiveSession(res.data);
      setPlanner((prev) =>
        prev
          ? {
              ...prev,
              remediation_sessions: prev.remediation_sessions.map((s) =>
                s.id === res.data.id ? res.data : s
              ),
            }
          : prev
      );
      setNotice(
        `Latihan selesai! Skor kamu ${Math.round(res.data.score ?? 0)}/100 (${res.data.correct_count}/${res.data.total_questions} benar).`
      );
    } else if (res.unreachable) {
      const graded = submitLocalRemediationSession(activeSession.id, answers);
      if (graded) {
        setActiveSession(graded);
        setPlanner(loadLocalStudyPlannerDashboard());
        setNotice(
          `Latihan selesai! Skor kamu ${Math.round(graded.score ?? 0)}/100 (${graded.correct_count}/${graded.total_questions} benar).`
        );
      }
    } else {
      setNotice(res.detail);
    }
    setSubmitting(false);
  };

  const completedHistory = useMemo(() => {
    return (planner?.remediation_sessions ?? []).filter((s) => s.status === 'COMPLETED');
  }, [planner?.remediation_sessions]);

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B] mb-1">
              <Link href="/lms/riwayat" className="hover:text-[#B91C1C]">
                Riwayat &amp; Hasil
              </Link>
              <span>›</span>
              <span className="text-[#0F172A]">Latihan Adaptif Variasi Baru</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                Latihan Rekomendasi Adaptif
              </h1>
              <AIModelTooltip variant="adaptive_practice" />
            </div>
            <p className="text-sm text-[#475569] mt-1">
              Soal latihan disusun otomatis dari topik yang masih lemah dengan pola serupa namun angka dan bacaan baru agar pemahamanmu benar-benar teruji.
            </p>
          </div>

          <button
            type="button"
            disabled={creating}
            onClick={() => void handleGenerateSession()}
            className="tka-btn min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto shrink-0 disabled:opacity-50 shadow-[0_6px_18px_rgba(185,28,28,0.22)]"
          >
            <IconSparkles className="w-4 h-4" />
            <span>{creating ? 'Menyiapkan Variasi...' : 'Buat Variasi Soal Baru'}</span>
          </button>
        </div>

        {/* Subject Focus Selector (1 materi sama -> variasi angka / konteks bacaan / kosakata baru) */}
        <div className="flex flex-wrap items-center gap-2">
          {SUBJECT_FOCUS_OPTIONS.map((opt) => {
            const active = subjectFocus === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={creating}
                onClick={() => {
                  setSubjectFocus(opt.id);
                  void handleGenerateSession(opt.id);
                }}
                title={opt.hint}
                className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-white text-[#475569] border border-[#E2E8F0] hover:border-[#B91C1C] hover:text-[#B91C1C]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {notice && (
          <div
            role="status"
            className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-xs sm:text-sm font-semibold text-[#047857]"
          >
            {notice}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Memuat peta kompetensi &amp; latihan adaptif...
          </div>
        ) : (
          <div className="space-y-6">
            {/* ACTIVE INTERACTIVE PRACTICE RUNNER */}
            {activeSession ? (
              <section className="bg-white rounded-3xl p-5 sm:p-7 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                          activeSession.status === 'COMPLETED'
                            ? 'bg-[#ECFDF5] text-[#047857]'
                            : 'bg-[#FEF2F2] text-[#B91C1C]'
                        }`}
                      >
                        {activeSession.status === 'COMPLETED'
                          ? `Selesai • Skor ${Math.round(activeSession.score ?? 0)}/100`
                          : `Sedang Dikerjakan • ${answeredCount}/${activeSession.total_questions} terjawab`}
                      </span>
                      <span className="text-xs text-[#64748B]">
                        {activeSession.total_questions} soal variasi baru
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">
                      {activeSession.title}
                    </h2>
                  </div>

                  {activeSession.status === 'COMPLETED' && (
                    <button
                      type="button"
                      disabled={creating}
                      onClick={() => void handleGenerateSession()}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold cursor-pointer shrink-0"
                    >
                      Buat Variasi Baru Lagi →
                    </button>
                  )}
                </div>

                {/* Questions List (clean single surface with thin dividers) */}
                <div className="divide-y divide-[#E2E8F0]">
                  {activeSession.questions.map((q) => {
                    const chosen =
                      activeSession.status === 'COMPLETED'
                        ? q.student_answer ?? answers[q.id] ?? null
                        : answers[q.id] ?? null;
                    return (
                      <article key={q.id} className="py-6 first:pt-0 last:pb-0 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-0.5 rounded-lg bg-[#0F172A] text-white text-xs font-extrabold tabular-nums-mono">
                              Soal #{q.position}
                            </span>
                            <span className="text-xs font-bold text-[#B91C1C]">
                              {q.subject_name}
                            </span>
                            <span className="text-xs text-[#64748B]">• {q.competency_name}</span>
                          </div>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] text-[11px] font-bold">
                            {q.variation_tag}
                          </span>
                        </div>

                        {q.stimulus && (
                          <div className="rounded-2xl bg-[#F8FAFC] px-4 py-3 text-sm text-[#334155] leading-relaxed">
                            {q.stimulus}
                          </div>
                        )}

                        <p className="text-sm sm:text-base font-bold text-[#0F172A] leading-relaxed">
                          {q.stem}
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {q.options.map((opt) => {
                            const isSelected = chosen === opt.label;
                            const isKey =
                              activeSession.status === 'COMPLETED' &&
                              q.correct_label === opt.label;
                            const isWrongPick =
                              activeSession.status === 'COMPLETED' &&
                              isSelected &&
                              q.correct_label !== opt.label;

                            const btnTone = isKey
                              ? 'bg-[#ECFDF5] border-[#10B981] text-[#065F46]'
                              : isWrongPick
                              ? 'bg-[#FEF2F2] border-[#EF4444] text-[#991B1B]'
                              : isSelected
                              ? 'bg-[#FFF5F5] border-[#B91C1C] text-[#0F172A]'
                              : 'bg-white border-[#CBD5E1] text-[#334155] hover:border-[#B91C1C] hover:bg-[#FFF9F9]';

                            return (
                              <button
                                key={opt.label}
                                type="button"
                                disabled={activeSession.status === 'COMPLETED'}
                                onClick={() =>
                                  setAnswers((prev) => ({ ...prev, [q.id]: opt.label }))
                                }
                                className={`min-h-[48px] text-left rounded-xl border px-4 py-3 flex items-start justify-between gap-2.5 text-sm transition-colors ${
                                  activeSession.status === 'COMPLETED'
                                    ? 'cursor-default'
                                    : 'cursor-pointer'
                                } ${btnTone}`}
                              >
                                <span className="flex items-start gap-2.5">
                                  <span className="font-extrabold shrink-0">{opt.label}.</span>
                                  <span className="font-medium">{opt.text}</span>
                                </span>
                                {isKey && (
                                  <span className="text-[11px] font-extrabold text-[#047857] shrink-0">
                                    ✓ Kunci
                                  </span>
                                )}
                                {isWrongPick && (
                                  <span className="text-[11px] font-extrabold text-[#B91C1C] shrink-0">
                                    Jawabanmu
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {activeSession.status === 'COMPLETED' && q.explanation && (
                          <div className="rounded-2xl bg-[#F8FAFC] px-4 py-3.5 space-y-1">
                            <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
                              Pembahasan Langkah demi Langkah
                            </p>
                            <p className="text-xs sm:text-sm text-[#334155] leading-relaxed">
                              {q.explanation}
                            </p>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>

                {/* Submit Bar */}
                {activeSession.status !== 'COMPLETED' && (
                  <div className="pt-4 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs text-[#64748B]">
                      {answeredCount === activeSession.total_questions
                        ? 'Semua soal sudah terjawab. Kirim jawaban untuk melihat skor dan pembahasan.'
                        : `Masih ada ${
                            activeSession.total_questions - answeredCount
                          } soal yang belum dipilih.`}
                    </p>
                    <button
                      type="button"
                      disabled={submitting || answeredCount === 0}
                      onClick={handleSubmitAnswers}
                      className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50 shadow-[0_6px_16px_rgba(4,120,87,0.2)]"
                    >
                      {submitting ? 'Menilai Jawaban...' : 'Kirim & Lihat Pembahasan'}
                    </button>
                  </div>
                )}
              </section>
            ) : (
              /* Empty / Ready Welcome Section (clean canvas without nested cards) */
              <section className="bg-white rounded-3xl p-7 sm:p-9 shadow-[0_8px_30px_rgba(15,23,42,0.05)] flex flex-col sm:flex-row items-center gap-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={MASCOT_POSES.ai}
                  alt="Asisten belajar adaptif Garuda Cerdas"
                  className="w-28 h-28 object-contain shrink-0"
                />
                <div className="space-y-2 text-center sm:text-left flex-1">
                  <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">
                    Siap berlatih soal variasi baru?
                  </h2>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Sistem akan memilih kompetensi yang masih perlu ditingkatkan dari hasil try out terakhirmu, lalu membuatkan soal matematika dengan angka acak baru serta soal literasi paralel setara TKA SMA.
                  </p>
                  <div className="pt-2 flex flex-wrap justify-center sm:justify-start gap-2.5">
                    <button
                      type="button"
                      disabled={creating}
                      onClick={() => void handleGenerateSession()}
                      className="min-h-[44px] px-5 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>{creating ? 'Menyiapkan...' : 'Mulai Latihan Variasi Sekarang'}</span>
                      <IconArrowRight className="w-4 h-4" />
                    </button>
                    <Link
                      href="/lms/paket"
                      className="min-h-[44px] px-4 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-sm font-bold text-[#0F172A] inline-flex items-center"
                    >
                      Lihat Paket Try Out
                    </Link>
                  </div>
                </div>
              </section>
            )}

            {/* Priority Competencies + Completed History */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <section className="lg:col-span-6 bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Prioritas Kompetensi untuk Diperkuat
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Diambil dari hasil try out terbaru sebagai dasar penyusunan variasi soal.
                  </p>
                </div>

                {planner && planner.competency_gaps.length > 0 ? (
                  <div className="divide-y divide-[#F1F5F9]">
                    {planner.competency_gaps.slice(0, 5).map((gap) => (
                      <div
                        key={gap.competency_id}
                        className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#0F172A] truncate">
                            {gap.competency_name}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {gap.subject_name} • {gap.correct_count}/{gap.question_count} benar
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums-mono shrink-0 ${
                            gap.score < 60
                              ? 'bg-[#FEF2F2] text-[#B91C1C]'
                              : gap.score < 80
                              ? 'bg-[#FFFBEB] text-[#B45309]'
                              : 'bg-[#ECFDF5] text-[#047857]'
                          }`}
                        >
                          {Math.round(gap.score)}%
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Belum ada data try out. Kamu tetap dapat membuat latihan variasi standar TKA SMA.
                  </p>
                )}
              </section>

              <section className="lg:col-span-6 bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Riwayat Latihan Remediasi ({completedHistory.length})
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Progres latihanmu juga otomatis tersinkronisasi untuk pemantauan guru pembimbing.
                  </p>
                </div>

                {completedHistory.length > 0 ? (
                  <div className="divide-y divide-[#F1F5F9]">
                    {completedHistory.slice(0, 6).map((sess) => (
                      <div
                        key={sess.id}
                        className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#0F172A] truncate">
                            {sess.title}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {sess.completed_at ? formatDateTimeID(sess.completed_at) : '—'} •{' '}
                            {sess.correct_count}/{sess.total_questions} benar
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] text-xs font-extrabold tabular-nums-mono">
                            {Math.round(sess.score ?? 0)}/100
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveSession(sess)}
                            className="text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
                          >
                            Ulas
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Belum ada sesi latihan variasi yang diselesaikan. Mulai sesi pertamamu sekarang!
                  </p>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function StudentAIPracticePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FFF9F9] text-sm text-[#475569]">
          Memuat latihan adaptif...
        </div>
      }
    >
      <AdaptivePracticeInner />
    </Suspense>
  );
}
