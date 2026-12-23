'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AdaptivePreviewModal } from '@/components/AdaptivePreviewModal';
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
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E7E8EC]">
          <div>
            <p className="text-xs font-bold text-[#C2462A] uppercase tracking-wider tabular-nums-mono">
              Diagnostik &amp; Latihan Adaptif AI
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111318] mt-1">
              Profil Kemampuan Akademik Saya
            </h1>
            <p className="text-sm text-[#525866] mt-1">
              Pemetaan kelemahan otomatis berdasarkan akurasi, tingkat kesulitan soal, level kognitif, dan kecepatan pengerjaan.
            </p>
          </div>

          {profile && (
            <div className="flex flex-wrap items-center gap-2.5">
              <label htmlFor="adaptive-size" className="text-xs font-bold text-[#525866]">
                Jumlah Soal:
              </label>
              <select
                id="adaptive-size"
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="min-h-[44px] px-3.5 py-2 text-xs font-bold rounded-full border border-[#D4D7DF] bg-white tabular-nums-mono"
              >
                <option value={6}>6 Soal (Cepat)</option>
                <option value={8}>8 Soal (Standar)</option>
                <option value={10}>10 Soal (Intensif)</option>
              </select>
              <button
                type="button"
                onClick={handleGenerate}
                className="tka-btn min-h-[44px] px-5 py-2 rounded-full bg-[#C2410C] hover:bg-[#9A3412] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                Susun Latihan Adaptif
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
              className="tka-btn min-h-[46px] inline-flex items-center px-6 py-2.5 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold"
            >
              Pilih Paket Tryout di Beranda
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
