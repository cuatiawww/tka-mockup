'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AdaptivePreviewModal } from '@/components/AdaptivePreviewModal';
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

  return (
    <AppShell allowedRoles={['murid']}>
      <div className="space-y-6">
        {/* Compact, Action-First Hero Banner (keeps Tryout cards immediately visible above the fold!) */}
        <section className="tka-card tka-hero-surface border-[#BFDBFE] p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-2 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#1D4ED8] text-white">
                  {labelJenjang(currentUser?.jenjang)}
                  {currentUser?.kelas ? ` | ${currentUser.kelas}` : ''}
                </span>
                {studentProfile && (
                  <span className={`px-2.5 py-0.5 text-[11px] font-bold ${tkaCategoryTone(studentProfile.tkaCategory)}`}>
                    Kesiapan AI: {studentProfile.overallScore}/100 ({studentProfile.tkaCategory})
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                Halo, {firstName}!
              </h1>

              {studentProfile ? (
                <p className="text-sm text-[#475569] leading-relaxed">
                  {studentProfile.weakestSubtopics.length > 0 ? (
                    <>
                      AI memetakan prioritas latihan Anda pada{' '}
                      <strong className="text-[#C2410C]">
                        {studentProfile.weakestSubtopics
                          .slice(0, 2)
                          .map((w) => `${w.subtopic} (${w.masteryIndex}%)`)
                          .join(' & ')}
                      </strong>
                      . Mulai latihan adaptif agar penguasaan segera meningkat.
                    </>
                  ) : (
                    'Seluruh subtopik yang diujikan sudah berada di kategori Dikuasai. Pertahankan dengan tryout lanjutan.'
                  )}
                </p>
              ) : (
                <p className="text-sm text-[#475569] leading-relaxed">
                  Pilih salah satu paket tryout TKA di bawah untuk mulai simulasi CBT. Setelah selesai, AI otomatis memetakan kelemahan materi dan menyiapkan latihan adaptif khusus Anda.
                </p>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap lg:flex-col gap-2.5 shrink-0">
              {studentProfile ? (
                <>
                  <button
                    type="button"
                    onClick={handleGenerateAdaptive}
                    className="tka-btn min-h-[46px] px-5 py-2.5 rounded-full bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <IconTarget className="w-4 h-4" />
                    <span>Buat Latihan Adaptif AI</span>
                  </button>
                  <Link
                    href="/lms/profil-ai"
                    className="tka-btn min-h-[44px] px-5 py-2 rounded-full bg-white border border-[#BFDBFE] hover:border-[#1D4ED8] text-[#1D4ED8] text-xs font-bold inline-flex items-center justify-center"
                  >
                    Lihat Profil AI Lengkap
                  </Link>
                </>
              ) : (
                primaryTryout && (
                  <Link
                    href={`/lms/ujian/${primaryTryout.id}`}
                    className="tka-btn min-h-[48px] px-6 py-3 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold inline-flex items-center justify-center"
                  >
                    Mulai Tryout Pertama
                  </Link>
                )
              )}
            </div>
          </div>
        </section>

        {/* Personalized Adaptive Practice Sets (when generated) */}
        {myAdaptiveExams.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#0F172A] flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#C2410C]" aria-hidden="true" />
                <span>Paket Latihan Adaptif Khusus Anda ({myAdaptiveExams.length})</span>
              </h2>
            </div>
            <div className="tka-auto-grid-wide">
              {myAdaptiveExams.map((exam) => (
                <article
                  key={exam.id}
                  className="tka-card tka-card-interactive border-[#FED7AA] bg-[#FFFBF7] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]">
                        Latihan Adaptif AI
                      </span>
                      {exam.adaptiveSummary && (
                        <span className="text-xs font-bold tabular-nums-mono text-[#C2410C]">
                          {exam.adaptiveSummary.remediationSharePct}% soal remediasi
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-extrabold text-[#0F172A]">{exam.title}</h3>
                    <p className="text-xs text-[#475569] leading-relaxed">{exam.description}</p>
                  </div>
                  <div className="pt-3 border-t border-[#FFEDD5] flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#475569] inline-flex items-center gap-1.5 tabular-nums-mono">
                      <IconClock className="w-3.5 h-3.5 text-[#C2410C]" />
                      {exam.questionIds.length} soal | {exam.durationMinutes} mnt
                    </span>
                    <Link
                      href={`/lms/ujian/${exam.id}`}
                      className="tka-btn min-h-[42px] inline-flex items-center px-4 py-2 rounded-full bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs font-bold"
                    >
                      Kerjakan Latihan
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}

        {/* Main Content Immediately Visible: Published Standard TKA Exam Packages */}
        <section className="space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                Paket Tryout TKA Tersedia ({standardExams.length})
              </h2>
              <p className="text-xs text-[#475569]">
                Paket soal resmi TKA yang disusun Guru di CMS Bank Soal.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#475569] bg-white border border-[#E2E8F0] px-3 py-2 rounded-full cursor-pointer hover:border-[#93C5FD]">
              <input
                type="checkbox"
                checked={showAllJenjang}
                onChange={(e) => setShowAllJenjang(e.target.checked)}
                className="w-4 h-4 accent-[#1D4ED8]"
              />
              <span>Tampilkan jenjang lain (SD/SMP/SMA)</span>
            </label>
          </div>

          {standardExams.length === 0 ? (
            <div className="tka-card p-6 text-sm text-[#475569]">
              Belum ada paket ujian terbit untuk jenjang {labelJenjang(currentUser?.jenjang)}. Centang opsi di atas untuk melihat jenjang lain.
            </div>
          ) : (
            <div className="tka-auto-grid">
              {standardExams.map((exam) => {
                const attemptCount = myAttempts.filter((a) => a.examId === exam.id).length;
                return (
                  <article
                    key={exam.id}
                    className="tka-card tka-card-interactive p-5 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8]">
                          {labelJenjang(exam.jenjang)}
                        </span>
                        {attemptCount > 0 && (
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F766E]">
                            Selesai {attemptCount}x
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-extrabold text-[#0F172A] leading-snug">{exam.title}</h3>
                      <p className="text-xs text-[#475569] leading-relaxed">{exam.description}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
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
                        <IconClock className="w-3.5 h-3.5 text-[#1D4ED8]" />
                        {exam.questionIds.length} soal | {exam.durationMinutes} mnt
                      </span>
                      <Link
                        href={`/lms/ujian/${exam.id}`}
                        className="tka-btn min-h-[42px] inline-flex items-center px-4 py-2 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold"
                      >
                        {attemptCount > 0 ? 'Kerjakan Ulang' : 'Mulai Ujian'}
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
