'use client';

import React from 'react';
import { IconAlert, IconCheck } from '@/components/Icons';
import { LottieBadge } from '@/components/LottieBadge';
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

function getJenjangRecommendation(student: UserAccount, profile: StudentAIProfile) {
  const strongest = [...profile.subjectBreakdown]
    .sort((a, b) => b.masteryIndex - a.masteryIndex)
    .slice(0, 2)
    .map((s) => s.subjectName);

  if (student.jenjang === 'SD') {
    return {
      title: 'Peta Literasi & Numerasi SD',
      detail: `Kekuatan utama: ${strongest.join(' & ') || 'Literasi & Numerasi'}. Fokus penguatan konsep dasar tanpa penjurusan.`,
    };
  }
  if (student.jenjang === 'SMP') {
    return {
      title: 'Arah SMA / SMK & Mapel Pilihan',
      detail: `Kuat di ${strongest.join(' & ') || 'Matematika & Bahasa'}. Cocok diarahkan ke rumpun Sains/Teknologi atau Bisnis Manajemen.`,
    };
  }
  return {
    title: 'Rekomendasi Prodi SMA/SMK',
    detail: `Mapel pendukung kuat: ${strongest.join(' & ') || 'Matematika & Bahasa'}. Contoh prodi cocok: Teknik Informatika, Sistem Informasi, Statistika, atau Manajemen.`,
  };
}

export function StudentProfileView({
  student,
  profile,
  onStartAdaptive,
  showAdaptiveButton = false,
}: StudentProfileViewProps) {
  if (!profile) {
    return (
      <div className="tka-card tka-ambient-banner p-8 sm:p-10 text-center flex flex-col items-center gap-3 border-[#FECACA]">
        <LottieBadge name="direct-hit" className="w-16 h-16" />
        <h2 className="text-lg font-extrabold text-[#0F172A]">Profil AI Belum Tersedia</h2>
        <p className="text-sm text-[#475569] max-w-md">
          Selesaikan minimal 1 paket try out agar AI memetakan kekuatan dan subtopik prioritas.
        </p>
      </div>
    );
  }

  const recommendation = getJenjangRecommendation(student, profile);

  return (
    <div className="space-y-6">
      {/* Top Diagnostic Summary Card */}
      <section className="tka-card tka-ambient-banner border-[#FECACA] p-5 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center px-3 py-0.5 text-xs font-bold ${tkaCategoryTone(
                  profile.tkaCategory
                )}`}
              >
                {profile.tkaCategory}
              </span>
              <span className="text-xs font-semibold text-[#64748B] tabular-nums-mono">
                {profile.totalAttempts} sesi • {profile.totalQuestionsAnswered} soal
              </span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A] tracking-tight">
              Skor Kesiapan:{' '}
              <span className="tabular-nums-mono text-[#B91C1C]">{profile.overallScore}/100</span>
            </h2>

            <p className="text-sm text-[#475569] leading-relaxed">{profile.narrativeSummary}</p>
          </div>

          {showAdaptiveButton && onStartAdaptive && (
            <div className="lg:w-72 shrink-0 bg-white rounded-2xl border border-[#FDE68A] p-4 space-y-3 shadow-xs">
              <div className="flex items-center gap-2">
                <LottieBadge name="direct-hit" className="w-7 h-7" />
                <p className="text-xs font-extrabold text-[#B91C1C]">Latihan Adaptif AI</p>
              </div>
              <p className="text-xs text-[#475569]">
                {profile.weakestSubtopics.length > 0
                  ? `Fokus 70% soal di ${profile.weakestSubtopics
                      .slice(0, 2)
                      .map((w) => w.subtopic)
                      .join(' & ')}.`
                  : 'Semua subtopik kuat. Lanjut paket pengayaan.'}
              </p>
              <button
                type="button"
                onClick={onStartAdaptive}
                className="tka-btn w-full min-h-[44px] px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                Mulai Latihan Adaptif
              </button>
            </div>
          )}
        </div>

        {/* Recommendation Banner per Jenjang (Proposal Page 7) */}
        <div className="rounded-2xl bg-white/95 border border-[#E2E8F0] p-4 flex items-start gap-3">
          <LottieBadge name="rocket" className="w-9 h-9 mt-0.5" />
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-[#B91C1C]">{recommendation.title}</p>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5 leading-relaxed">
              {recommendation.detail}
            </p>
          </div>
        </div>

        {profile.progressionDelta && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white/90 border border-[#E2E8F0] rounded-2xl px-4 py-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0F172A] truncate">
                Progres: {profile.progressionDelta.latestAttemptTitle}
              </p>
              {profile.progressionDelta.improvedSubtopics.length > 0 && (
                <p className="text-xs text-[#0F766E] font-semibold mt-0.5">
                  Naik:{' '}
                  {profile.progressionDelta.improvedSubtopics
                    .map((s) => `${s.subtopic} (${s.before}%→${s.after}%)`)
                    .join(', ')}
                </p>
              )}
            </div>
            <div className="shrink-0 tabular-nums-mono text-sm font-extrabold">
              <span className="text-[#64748B]">{profile.progressionDelta.previousScore}</span>
              <span className="mx-1.5 text-[#94A3B8]">→</span>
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

      {/* Main Responsive Diagnostic Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 tka-card p-5 sm:p-6 space-y-4">
          <div className="border-b border-[#E2E8F0] pb-3">
            <h3 className="text-base font-extrabold text-[#0F172A]">Penguasaan per Subtopik</h3>
          </div>

          <div className="space-y-4">
            {profile.subtopicDiagnostics.map((sub) => {
              const tone = masteryStatusTone(sub.status);
              return (
                <div key={`${sub.subjectId}-${sub.subtopic}`} className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F172A]">{sub.subtopic}</p>
                      <p className="text-xs text-[#64748B]">
                        {sub.subjectName} • {sub.totalQuestions} soal • {sub.avgTimeSeconds} dtk/soal
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 text-[10px] font-bold ${tone.badge}`}>
                        {labelMasteryStatus(sub.status)}
                      </span>
                      <span className={`text-sm font-extrabold tabular-nums-mono ${tone.text}`}>
                        {sub.masteryIndex}%
                      </span>
                    </div>
                  </div>
                  <div
                    className="w-full h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden"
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

        <div className="lg:col-span-5 space-y-5">
          <section className="tka-card p-5 sm:p-6 space-y-3.5">
            <h3 className="text-base font-extrabold text-[#0F172A]">Skor per Mapel</h3>
            <div className="space-y-3">
              {profile.subjectBreakdown.map((subj) => (
                <div
                  key={subj.subjectId}
                  className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9] last:border-b-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0F172A] truncate">{subj.subjectName}</p>
                    <p className="text-[11px] text-[#64748B]">{subj.totalQuestions} soal</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className={`px-2 py-0.5 text-[10px] font-bold ${tkaCategoryTone(subj.tkaCategory)}`}>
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

          <section className="tka-card p-5 sm:p-6 space-y-3.5">
            <h3 className="text-base font-extrabold text-[#0F172A]">Level Kognitif &amp; Format</h3>
            <div className="space-y-2.5">
              {profile.cognitiveBreakdown.map((cog) => (
                <div key={cog.level} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0F172A]">{cog.label}</span>
                    <span className="font-extrabold tabular-nums-mono text-[#B91C1C]">
                      {cog.accuracyPct}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#B91C1C]"
                      style={{ width: `${cog.totalQuestions > 0 ? Math.max(4, cog.accuracyPct) : 0}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            {profile.formatBreakdown.length > 0 && (
              <div className="pt-3 border-t border-[#F1F5F9] space-y-1.5">
                {profile.formatBreakdown.map((fmt) => (
                  <div
                    key={fmt.format}
                    className="flex items-center justify-between text-xs rounded-xl bg-[#F8FAFC] px-3 py-2"
                  >
                    <span className="text-[#0F172A] font-semibold truncate pr-2">{fmt.label}</span>
                    <span className="font-extrabold tabular-nums-mono text-[#0F172A] shrink-0">
                      {fmt.accuracyPct}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="tka-card p-5 sm:p-6 space-y-2.5">
            <h3 className="text-base font-extrabold text-[#0F172A]">Rencana Belajar</h3>
            <ul className="space-y-2 text-xs sm:text-sm">
              {profile.actionPlan.map((step, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="mt-0.5 text-[#B91C1C] shrink-0">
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
