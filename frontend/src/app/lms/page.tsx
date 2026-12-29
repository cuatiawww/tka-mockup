'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AdaptivePreviewModal } from '@/components/AdaptivePreviewModal';
import { LottieBadge } from '@/components/LottieBadge';
import { useTKA } from '@/components/TKAProvider';
import { IconClock, IconTarget } from '@/components/Icons';
import { labelJenjang, subjectChipTone, tkaCategoryTone } from '@/lib/formatters';
import type { ExamPackage } from '@/types/tka';

export default function LMSHomePage() {
  const { store, currentUser, getStudentProfile, createAdaptivePractice } = useTKA();
  const router = useRouter();
  const [showAllJenjang, setShowAllJenjang] = useState(false);
  const [generatedAdaptive, setGeneratedAdaptive] = useState<ExamPackage | null>(null);

  const studentProfile = useMemo(() => {
    if (!currentUser) return null;
    return getStudentProfile(currentUser.id);
  }, [currentUser, getStudentProfile]);

  const subjectMap = useMemo(
    () => new Map(store.subjects.map((s) => [s.id, s.name])),
    [store.subjects]
  );

  const myAttempts = useMemo(() => {
    if (!currentUser) return [];
    return store.attempts.filter((a) => a.userId === currentUser.id);
  }, [currentUser, store.attempts]);

  const myAdaptiveExams = useMemo(() => {
    if (!currentUser) return [];
    return store.exams.filter(
      (e) => e.status === 'published' && e.isAdaptive && e.targetUserId === currentUser.id
    );
  }, [currentUser, store.exams]);

  const standardExams = useMemo(() => {
    const jenjang = currentUser?.jenjang ?? 'SMA_SMK';
    return store.exams.filter((e) => {
      if (e.status !== 'published' || e.isAdaptive) return false;
      return showAllJenjang ? true : e.jenjang === jenjang;
    });
  }, [currentUser?.jenjang, showAllJenjang, store.exams]);

  const handleGenerateAdaptive = () => {
    const pkg = createAdaptivePractice(8);
    if (pkg) {
      setGeneratedAdaptive(pkg);
    }
  };

  const firstName =
    currentUser?.name.replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] ?? 'Peserta';
  const primaryTryout = standardExams[0] ?? null;

  const characterAsset =
    currentUser?.jenjang === 'SD'
      ? '/assets/characters/student-sd.svg'
      : currentUser?.jenjang === 'SMP'
      ? '/assets/characters/student-smp.svg'
      : '/assets/characters/student-sma.svg';

  const masteredCount = studentProfile?.strongestSubtopics.length ?? 0;
  const totalSubtopics = studentProfile?.subtopicDiagnostics.length ?? 0;

  return (
    <AppShell allowedRoles={['murid']}>
      <div className="space-y-6">
        {/* Full-Width Student Hero Banner */}
        <section className="tka-card tka-hero-surface border-[#FECACA] p-5 sm:p-6 lg:p-7">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="flex items-center gap-4 sm:gap-5 min-w-0">
              <div className="relative shrink-0 hidden sm:flex items-center justify-center w-20 h-24 rounded-2xl bg-white border border-[#FECACA] shadow-xs">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={characterAsset}
                  alt="Karakter siswa"
                  className="w-16 h-20 object-contain gc-float"
                />
                <div className="absolute -top-2 -right-2">
                  <LottieBadge name={studentProfile ? 'trophy' : 'sparkles'} className="w-7 h-7" />
                </div>
              </div>

              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#B91C1C] text-white">
                    {labelJenjang(currentUser?.jenjang)}
                    {currentUser?.kelas ? ` • ${currentUser.kelas}` : ''}
                  </span>
                  {studentProfile && (
                    <span className={`px-2.5 py-0.5 text-[11px] font-bold ${tkaCategoryTone(studentProfile.tkaCategory)}`}>
                      Skor AI: {studentProfile.overallScore}/100 ({studentProfile.tkaCategory})
                    </span>
                  )}
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                  Halo, {firstName}!
                </h1>

                {studentProfile?.weakestSubtopics[0] ? (
                  <p className="text-sm text-[#475569]">
                    Fokus berikutnya:{' '}
                    <strong className="text-[#B91C1C]">
                      {studentProfile.weakestSubtopics[0].subtopic}
                    </strong>{' '}
                    ({studentProfile.weakestSubtopics[0].masteryIndex}%)
                  </p>
                ) : (
                  <p className="text-sm text-[#475569]">
                    Pilih paket try out di bawah untuk mulai latihan.
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap sm:flex-nowrap md:flex-col lg:flex-row gap-2.5 shrink-0">
              {studentProfile ? (
                <>
                  <button
                    type="button"
                    onClick={handleGenerateAdaptive}
                    className="tka-btn min-h-[44px] px-5 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <IconTarget className="w-4 h-4" />
                    <span>Latihan Adaptif AI</span>
                  </button>
                  <Link
                    href="/lms/profil-ai"
                    className="tka-btn min-h-[44px] px-5 py-2.5 rounded-full bg-white border border-[#FECACA] hover:border-[#B91C1C] text-[#B91C1C] text-sm font-bold inline-flex items-center justify-center"
                  >
                    Profil &amp; Progres
                  </Link>
                </>
              ) : (
                primaryTryout && (
                  <Link
                    href={`/lms/ujian/${primaryTryout.id}`}
                    className="tka-btn min-h-[46px] px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold inline-flex items-center justify-center"
                  >
                    Mulai Try Out
                  </Link>
                )
              )}
            </div>
          </div>
        </section>

        {/* Full-Width 4-Card Learning Stats Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <Link
            href="/lms/profil-ai"
            className="tka-card tka-card-interactive p-4 sm:p-5 flex items-center gap-3.5"
          >
            <LottieBadge name="trophy" className="w-10 h-10" />
            <div className="min-w-0">
              <p className="text-xl sm:text-2xl font-extrabold text-[#B91C1C] tabular-nums-mono">
                {studentProfile ? `${studentProfile.overallScore}` : '—'}
              </p>
              <p className="text-xs font-bold text-[#64748B] truncate">Skor Kesiapan AI</p>
            </div>
          </Link>

          <Link
            href="/lms/riwayat"
            className="tka-card tka-card-interactive p-4 sm:p-5 flex items-center gap-3.5"
          >
            <LottieBadge name="laptop" className="w-10 h-10" />
            <div className="min-w-0">
              <p className="text-xl sm:text-2xl font-extrabold text-[#0F172A] tabular-nums-mono">
                {myAttempts.length}
              </p>
              <p className="text-xs font-bold text-[#64748B] truncate">Try Out Selesai</p>
            </div>
          </Link>

          <Link
            href="/lms/profil-ai"
            className="tka-card tka-card-interactive p-4 sm:p-5 flex items-center gap-3.5"
          >
            <LottieBadge name="books" className="w-10 h-10" />
            <div className="min-w-0">
              <p className="text-xl sm:text-2xl font-extrabold text-[#0F766E] tabular-nums-mono">
                {totalSubtopics > 0 ? `${masteredCount}/${totalSubtopics}` : '0'}
              </p>
              <p className="text-xs font-bold text-[#64748B] truncate">Subtopik Dikuasai</p>
            </div>
          </Link>

          <div className="tka-card p-4 sm:p-5 flex items-center gap-3.5">
            <LottieBadge name="direct-hit" className="w-10 h-10" />
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-[#0F172A] truncate">
                {studentProfile?.weakestSubtopics[0]?.subtopic ?? 'Siap Mulai'}
              </p>
              <p className="text-xs font-bold text-[#D97706] truncate">Prioritas Latihan</p>
            </div>
          </div>
        </section>

        {/* Adaptive Practice Sets */}
        {myAdaptiveExams.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
              <LottieBadge name="direct-hit" className="w-6 h-6" />
              <span>Latihan Adaptif ({myAdaptiveExams.length})</span>
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
              {myAdaptiveExams.map((exam) => (
                <article
                  key={exam.id}
                  className="tka-card tka-card-interactive border-[#FDE68A] bg-[#FFFBEB]/60 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C]">
                        Adaptif AI
                      </span>
                      {exam.adaptiveSummary && (
                        <span className="text-xs font-bold tabular-nums-mono text-[#B91C1C]">
                          {exam.adaptiveSummary.remediationSharePct}% remediasi
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-extrabold text-[#0F172A]">{exam.title}</h3>
                  </div>
                  <div className="pt-3 border-t border-[#FDE68A] flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#475569] inline-flex items-center gap-1.5 tabular-nums-mono">
                      <IconClock className="w-3.5 h-3.5 text-[#D97706]" />
                      {exam.questionIds.length} soal • {exam.durationMinutes} mnt
                    </span>
                    <Link
                      href={`/lms/ujian/${exam.id}`}
                      className="tka-btn min-h-[40px] inline-flex items-center px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold"
                    >
                      Kerjakan
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Standard TKA Exam Packages (Balanced 3-column desktop grid) */}
        <section className="space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h2 className="text-lg font-extrabold text-[#0F172A]">
              Paket Try Out ({standardExams.length})
            </h2>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#475569] bg-white border border-[#E2E8F0] px-3 py-1.5 rounded-full cursor-pointer hover:border-[#FCA5A5]">
              <input
                type="checkbox"
                checked={showAllJenjang}
                onChange={(e) => setShowAllJenjang(e.target.checked)}
                className="w-3.5 h-3.5 accent-[#B91C1C]"
              />
              <span>Semua jenjang</span>
            </label>
          </div>

          {standardExams.length === 0 ? (
            <div className="tka-card p-6 text-sm text-[#475569]">
              Belum ada paket untuk {labelJenjang(currentUser?.jenjang)}. Aktifkan &ldquo;Semua jenjang&rdquo;.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
              {standardExams.map((exam) => {
                const attemptCount = myAttempts.filter((a) => a.examId === exam.id).length;
                return (
                  <article
                    key={exam.id}
                    className="tka-card tka-card-interactive p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C]">
                          {labelJenjang(exam.jenjang)}
                        </span>
                        {attemptCount > 0 && (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F766E]">
                            {attemptCount}x selesai
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-extrabold text-[#0F172A] leading-snug">
                        {exam.title}
                      </h3>
                      <div className="flex flex-wrap gap-1.5">
                        {exam.subjectIds.map((sid) => (
                          <span
                            key={sid}
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${subjectChipTone(sid)}`}
                          >
                            {subjectMap.get(sid) ?? sid}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#475569] inline-flex items-center gap-1.5 tabular-nums-mono">
                        <IconClock className="w-3.5 h-3.5 text-[#B91C1C]" />
                        {exam.questionIds.length} soal • {exam.durationMinutes} mnt
                      </span>
                      <Link
                        href={`/lms/ujian/${exam.id}`}
                        className="tka-btn min-h-[40px] inline-flex items-center px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold"
                      >
                        {attemptCount > 0 ? 'Ulangi' : 'Mulai'}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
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
