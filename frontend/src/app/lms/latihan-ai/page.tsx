'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AdaptivePreviewModal } from '@/components/AdaptivePreviewModal';
import { MASCOT_POSES } from '@/components/BrandLogo';
import { IconArrowRight, IconClock, IconSparkles } from '@/components/Icons';
import { useTKA } from '@/components/TKAProvider';
import type { ExamPackage } from '@/types/tka';

export default function StudentAIPracticePage() {
  const { store, currentUser, getStudentProfile, createAdaptivePractice } = useTKA();
  const router = useRouter();
  const [generatedAdaptive, setGeneratedAdaptive] = useState<ExamPackage | null>(null);

  const studentProfile = useMemo(() => {
    if (!currentUser) return null;
    return getStudentProfile(currentUser.id);
  }, [currentUser, getStudentProfile]);

  const myAdaptiveExams = useMemo(() => {
    if (!currentUser) return [];
    return store.exams.filter(
      (e) => e.status === 'published' && e.isAdaptive && e.targetUserId === currentUser.id
    );
  }, [currentUser, store.exams]);

  const handleGenerate = () => {
    const pkg = createAdaptivePractice(8);
    if (pkg) setGeneratedAdaptive(pkg);
  };

  return (
    <AppShell allowedRoles={['murid']}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172033]">
              Latihan AI
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Rekomendasi latihan soal yang disesuaikan dengan kompetensi yang perlu ditingkatkan.
            </p>
          </div>

          {studentProfile && (
            <button
              type="button"
              onClick={handleGenerate}
              className="tka-btn min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#C41920] hover:bg-[#94151A] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer self-start sm:self-auto"
            >
              <IconSparkles className="w-4 h-4" />
              <span>Buat Latihan Baru</span>
            </button>
          )}
        </div>

        {!studentProfile ? (
          <section className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.05)] p-8 text-center space-y-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={MASCOT_POSES.ai}
              alt="Asisten belajar AI Garuda Cerdas"
              className="w-28 h-28 object-contain mx-auto gc-float"
            />
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="text-lg font-extrabold text-[#172033]">
                Selesaikan try out pertama terlebih dahulu
              </h2>
              <p className="text-sm text-[#64748B]">
                Setelah kamu menyelesaikan minimal satu try out, rekomendasi latihan AI akan otomatis disusun berdasarkan subtopik yang masih perlu diperkuat.
              </p>
            </div>
            <Link
              href="/lms/paket"
              className="tka-btn min-h-[44px] px-6 py-2.5 rounded-2xl bg-[#C41920] hover:bg-[#94151A] text-white text-sm font-extrabold inline-flex items-center gap-2"
            >
              <span>Lihat paket try out</span>
              <IconArrowRight className="w-4 h-4" />
            </Link>
          </section>
        ) : (
          <div className="space-y-6">
            {/* Priority Subtopics */}
            <section className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.04)] p-6 space-y-4">
              <h2 className="text-base font-extrabold text-[#172033]">
                Prioritas kompetensi untuk dilatih
              </h2>
              <div className="divide-y divide-[#F1F5F9]">
                {studentProfile.weakestSubtopics.slice(0, 4).map((sub) => (
                  <div
                    key={`${sub.subjectId}-${sub.subtopic}`}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#172033]">{sub.subtopic}</p>
                      <p className="text-xs text-[#64748B]">
                        Penguasaan saat ini: {sub.masteryIndex}%
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleGenerate}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[#C41920] text-[#C41920] hover:bg-[#C41920] hover:text-white text-xs font-extrabold transition-colors cursor-pointer shrink-0"
                    >
                      Latih sekarang
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Existing Adaptive Sets */}
            {myAdaptiveExams.length > 0 && (
              <section className="space-y-3">
                <h2 className="text-base font-extrabold text-[#172033]">
                  Paket latihan adaptif tersimpan ({myAdaptiveExams.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {myAdaptiveExams.map((exam) => (
                    <article
                      key={exam.id}
                      className="bg-white rounded-3xl border border-[#FDE68A] p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-2">
                        <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309]">
                          Latihan Adaptif
                        </span>
                        <h3 className="text-base font-extrabold text-[#172033]">{exam.title}</h3>
                      </div>
                      <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#475569] inline-flex items-center gap-1.5 tabular-nums-mono">
                          <IconClock className="w-3.5 h-3.5 text-[#D97706]" />
                          {exam.questionIds.length} soal • {exam.durationMinutes} mnt
                        </span>
                        <Link
                          href={`/lms/ujian/${exam.id}`}
                          className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#C41920] hover:bg-[#94151A] text-white text-xs font-extrabold inline-flex items-center"
                        >
                          Kerjakan
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}
          </div>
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
