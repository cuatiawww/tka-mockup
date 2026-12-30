'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AdaptivePreviewModal } from '@/components/AdaptivePreviewModal';
import { MASCOT_POSES } from '@/components/BrandLogo';
import { StudentProfileView } from '@/components/StudentProfileView';
import { useTKA } from '@/components/TKAProvider';
import type { ExamPackage } from '@/types/tka';

export default function LMSProfilAIPage() {
  const { currentUser, getStudentProfile, createAdaptivePractice } = useTKA();
  const router = useRouter();
  const [questionCount, setQuestionCount] = useState<number>(8);
  const [generatedAdaptive, setGeneratedAdaptive] = useState<ExamPackage | null>(null);

  const profile = useMemo(() => {
    if (!currentUser) return null;
    return getStudentProfile(currentUser.id);
  }, [currentUser, getStudentProfile]);

  const handleGenerate = () => {
    const pkg = createAdaptivePractice(questionCount);
    if (pkg) {
      setGeneratedAdaptive(pkg);
    }
  };

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={MASCOT_POSES.graduate}
              alt="Maskot profil kemampuan Garuda Cerdas"
              className="w-14 h-14 object-contain shrink-0"
            />
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                Profil Kemampuan &amp; Rekomendasi
              </h1>
              <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
                Peta kekuatan, subtopik lemah, dan arah belajar personal.
              </p>
            </div>
          </div>

          {profile && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Jumlah soal latihan adaptif"
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="min-h-[42px] px-3.5 py-2 text-xs font-bold rounded-full border border-[#CBD5E1] bg-white tabular-nums-mono"
              >
                <option value={6}>6 Soal</option>
                <option value={8}>8 Soal</option>
                <option value={10}>10 Soal</option>
              </select>
              <button
                type="button"
                onClick={handleGenerate}
                className="tka-btn min-h-[42px] px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                Buat Latihan Adaptif
              </button>
            </div>
          )}
        </div>

        {currentUser && (
          <StudentProfileView
            student={currentUser}
            profile={profile}
            showAdaptiveButton={Boolean(profile)}
            onStartAdaptive={handleGenerate}
          />
        )}

        {!profile && (
          <div className="text-center">
            <Link
              href="/lms"
              className="tka-btn min-h-[46px] inline-flex items-center px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold"
            >
              Pilih Paket Try Out
            </Link>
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
