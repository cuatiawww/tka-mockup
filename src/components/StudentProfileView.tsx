'use client';

import React from 'react';
import { IconAlert, IconCheck, IconTarget } from '@/components/Icons';
import {
  labelMasteryStatus,
  masteryStatusTone,
  tkaCategoryTone,
} from '@/lib/formatters';
import type { StudentAIProfile, UserAccount } from '@/types/tka';

interface StudentProfileViewProps {
  student: UserAccount;
  profile: StudentAIProfile | null;
  onStartAdaptive?: () => void;
  showAdaptiveButton?: boolean;
}

export function StudentProfileView({
  student,
  profile,
  onStartAdaptive,
  showAdaptiveButton = false,
}: StudentProfileViewProps) {
  if (!profile) {
    return (
      <div className="tka-card tka-ambient-banner p-10 text-center space-y-3 border-[#BFDBFE]">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-[#EFF6FF] text-[#1D4ED8] inline-flex items-center justify-center">
          <IconTarget className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-extrabold text-[#0F172A]">Profil Diagnostik AI Belum Terbentuk</h2>
        <p className="text-sm text-[#475569] max-w-lg mx-auto leading-relaxed">
          {student.name} belum menyelesaikan sesi tryout TKA. Setelah menyelesaikan minimal satu paket ujian, sistem akan memetakan kelemahan per subtopik dan menyiapkan latihan adaptif.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Diagnostic Summary Hero Card */}
      <section className="tka-card tka-ambient-banner border-[#BFDBFE] p-6 sm:p-7">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
          <div className="space-y-3 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`inline-flex items-center px-3 py-1 text-xs font-bold ${tkaCategoryTone(
                  profile.tkaCategory
                )}`}
              >
                Predikat TKA: {profile.tkaCategory}
              </span>
              <span className="text-xs font-semibold text-[#475569] tabular-nums-mono">
                {profile.totalAttempts} sesi selesai | {profile.totalQuestionsAnswered} butir soal dianalisis
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
              Indeks Kesiapan Akademik:{' '}
              <span className="tabular-nums-mono text-[#1D4ED8]">{profile.overallScore}/100</span>
            </h2>

            <p className="text-sm text-[#475569] leading-relaxed">{profile.narrativeSummary}</p>
          </div>

          {showAdaptiveButton && onStartAdaptive && (
            <div className="xl:w-80 shrink-0 bg-white rounded-2xl border border-[#FED7AA] p-4 space-y-3 shadow-xs">
              <p className="text-xs font-extrabold text-[#C2410C]">Latihan Adaptif AI Personal</p>
              <p className="text-xs text-[#475569] leading-relaxed">
                {profile.weakestSubtopics.length > 0
                  ? `Alokasi 65 sampai 75 persen soal baru diarahkan ke ${profile.weakestSubtopics
                      .slice(0, 2)
                      .map((w) => w.subtopic)
                      .join(' dan ')}.`
                  : 'Semua subtopik sudah kuat. Susun paket pengayaan untuk menjaga retensi.'}
              </p>
              <button
                type="button"
                onClick={onStartAdaptive}
                className="tka-btn w-full min-h-[46px] px-4 py-2.5 rounded-full bg-[#C2410C] hover:bg-[#9A3412] text-white text-sm font-bold cursor-pointer"
              >
                Buat Paket Latihan Adaptif
              </button>
            </div>
          )}
        </div>

        {profile.progressionDelta && (
          <div className="mt-5 pt-4 border-t border-[#DBEAFE] flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white/90 rounded-2xl px-4 py-3">
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-[#0F172A]">
                Progres Terbaru ({profile.progressionDelta.previousAttemptTitle} ke{' '}
                {profile.progressionDelta.latestAttemptTitle})
              </p>
              {profile.progressionDelta.improvedSubtopics.length > 0 ? (
                <p className="text-xs text-[#0F766E] font-semibold">
                  Subtopik meningkat:{' '}
                  {profile.progressionDelta.improvedSubtopics
                    .map((s) => `${s.subtopic} (${s.before}% ke ${s.after}%)`)
                    .join(', ')}
                </p>
              ) : (
                <p className="text-xs text-[#475569]">
                  Lanjutkan latihan adaptif pada subtopik prioritas agar grafik penguasaan naik.
                </p>
              )}
            </div>
            <div className="shrink-0 tabular-nums-mono text-sm font-extrabold">
              <span className="text-[#475569]">{profile.progressionDelta.previousScore}</span>
              <span className="mx-1.5 text-[#475569]">-&gt;</span>
              <span
                className={
                  profile.progressionDelta.delta >= 0 ? 'text-[#0F766E]' : 'text-[#B91C1C]'
                }
              >
                {profile.progressionDelta.latestScore} ({profile.progressionDelta.delta >= 0 ? '+' : ''}
                {profile.progressionDelta.delta})
              </span>
            </div>
          </div>
        )}
      </section>

      {/* Main Diagnostic Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 tka-card p-6 space-y-5">
          <div className="border-b border-[#E2E8F0] pb-3.5">
            <h3 className="text-base font-extrabold text-[#0F172A]">
              Peta Penguasaan per Subtopik (Urutan Prioritas Kelemahan)
            </h3>
            <p className="text-xs text-[#475569] mt-1">
              Subtopik di bawah 55% otomatis mendapat porsi soal terbanyak pada paket adaptif berikutnya.
            </p>
          </div>

          <div className="space-y-4">
            {profile.subtopicDiagnostics.map((sub) => {
              const tone = masteryStatusTone(sub.status);
              return (
                <div key={`${sub.subjectId}-${sub.subtopic}`} className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F172A]">{sub.subtopic}</p>
                      <p className="text-xs text-[#475569]">
                        {sub.subjectName} | {sub.topic} ({sub.totalQuestions} soal, rata-rata {sub.avgTimeSeconds} dtk)
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2.5 py-0.5 text-[11px] font-bold ${tone.badge}`}>
                        {labelMasteryStatus(sub.status)}
                      </span>
                      <span className={`text-sm font-extrabold tabular-nums-mono ${tone.text}`}>
                        {sub.masteryIndex}%
                      </span>
                    </div>
                  </div>
                  <div
                    className="w-full h-2.5 rounded-full bg-[#EDF2F9] overflow-hidden"
                    role="progressbar"
                    aria-valuenow={sub.masteryIndex}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Penguasaan ${sub.subtopic}: ${sub.masteryIndex} persen`}
                  >
                    <div
                      className={`h-full rounded-full transition-[width] duration-500 ease-out ${tone.bar}`}
                      style={{ width: `${Math.max(4, sub.masteryIndex)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <div className="lg:col-span-5 space-y-6">
          <section className="tka-card p-6 space-y-4">
            <h3 className="text-base font-extrabold text-[#0F172A]">Capaian per Mata Pelajaran</h3>
            <div className="space-y-3">
              {profile.subjectBreakdown.map((subj) => (
                <div
                  key={subj.subjectId}
                  className="flex items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9] last:border-b-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F172A] truncate">{subj.subjectName}</p>
                    <p className="text-xs text-[#475569]">
                      {subj.category === 'wajib' ? 'Mapel Wajib' : 'Mapel Pilihan'} | {subj.totalQuestions} soal
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`px-2.5 py-0.5 text-[11px] font-bold ${tkaCategoryTone(subj.tkaCategory)}`}>
                      {subj.tkaCategory}
                    </span>
                    <span className="text-sm font-extrabold tabular-nums-mono text-[#0F172A] w-10 text-right">
                      {subj.masteryIndex}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="tka-card p-6 space-y-4">
            <h3 className="text-base font-extrabold text-[#0F172A]">Akurasi Level Kognitif &amp; Bentuk Soal</h3>
            <div className="space-y-3">
              {profile.cognitiveBreakdown.map((cog) => (
                <div key={cog.level} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0F172A]">
                      {cog.label} ({cog.totalQuestions} soal)
                    </span>
                    <span className="font-extrabold tabular-nums-mono text-[#1D4ED8]">{cog.accuracyPct}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#EDF2F9] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#1D4ED8] transition-[width] duration-500 ease-out"
                      style={{ width: `${cog.totalQuestions > 0 ? Math.max(4, cog.accuracyPct) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {profile.formatBreakdown.length > 0 && (
              <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                <p className="text-xs font-bold text-[#475569]">Akurasi per Bentuk Soal TKA</p>
                <div className="grid grid-cols-1 gap-2">
                  {profile.formatBreakdown.map((fmt) => (
                    <div
                      key={fmt.format}
                      className="flex items-center justify-between text-xs rounded-xl bg-[#F4F7FB] px-3.5 py-2.5"
                    >
                      <span className="text-[#0F172A] font-semibold">
                        {fmt.label} ({fmt.totalQuestions})
                      </span>
                      <span className="font-extrabold tabular-nums-mono text-[#1D4ED8]">{fmt.accuracyPct}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="tka-card p-6 space-y-3">
            <h3 className="text-base font-extrabold text-[#0F172A]">Rencana Tindakan Belajar</h3>
            <ul className="space-y-2.5 text-xs sm:text-sm text-[#0F172A]">
              {profile.actionPlan.map((step, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="mt-0.5 text-[#C2410C] shrink-0">
                    {profile.weakestSubtopics.length > 0 ? (
                      <IconAlert className="w-4 h-4" />
                    ) : (
                      <IconCheck className="w-4 h-4 text-[#0F766E]" />
                    )}
                  </span>
                  <span className="leading-relaxed text-[#475569]">{step}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
