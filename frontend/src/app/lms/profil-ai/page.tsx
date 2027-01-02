'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { AIModelTooltip } from '@/components/AIModelTooltip';
import { MASCOT_POSES } from '@/components/BrandLogo';
import {
  apiMeCreateMentoring,
  apiMeListMentoring,
  loadLocalMentoring,
  saveLocalMentoring,
  type MentoringRequestDTO,
} from '@/lib/payments-api';
import {
  apiMeGetStudyPlanner,
  loadLocalStudyPlannerDashboard,
  type StudyPlannerDashboardDTO,
} from '@/lib/study-planner-api';

type HubBranch = 'evaluasi_target' | 'rekomendasi_jurusan' | 'rencana_adaptif';

export default function LMSProfilAIHubPage() {
  const [planner, setPlanner] = useState<StudyPlannerDashboardDTO | null>(null);
  const [myMentoring, setMyMentoring] = useState<MentoringRequestDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeBranch, setActiveBranch] = useState<HubBranch>('evaluasi_target');

  // Optional Guru / Psychologist Mentoring Modal (Flowchart Branch: Rekomendasi Jurusan -> Bimbingan Guru atau Psikolog Opsional)
  const [mentoringOpen, setMentoringOpen] = useState(false);
  const [mentorType, setMentorType] = useState<'TEACHER' | 'PSYCHOLOGIST'>('TEACHER');
  const [mentorSchedule, setMentorSchedule] = useState('Sabtu, 10:00 WIB');
  const [mentorTopic, setMentorTopic] = useState('');
  const [mentorConsent, setMentorConsent] = useState(false);
  const [savingMentoring, setSavingMentoring] = useState(false);
  const [mentoringNotice, setMentoringNotice] = useState<string | null>(null);

  const loadPlanner = useCallback(async () => {
    setLoading(true);
    const [res, mRes] = await Promise.all([apiMeGetStudyPlanner(), apiMeListMentoring()]);
    if (res.ok) {
      setPlanner(res.data);
    } else if (res.unreachable) {
      setPlanner(loadLocalStudyPlannerDashboard());
    }
    if (mRes.ok) {
      setMyMentoring(mRes.data);
    } else if (mRes.unreachable) {
      setMyMentoring(loadLocalMentoring());
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadPlanner();
  }, [loadPlanner]);

  const targetEvaluation = useMemo(() => {
    if (!planner) return null;
    const latest = planner.evidence_summary.latest_score;
    const target = planner.goal.target_score ?? 80;
    const gap = latest !== null ? Math.round((target - latest) * 10) / 10 : null;
    const matchedProgram =
      planner.programs_catalog.find((p) => p.id === planner.goal.target_program_id) ?? null;
    const completedRemediation = planner.remediation_sessions.filter(
      (s) => s.status === 'COMPLETED'
    ).length;

    let statusLabel = 'Belum Ada Data Try Out';
    let statusTone = 'bg-[#F1F5F9] text-[#475569]';
    if (latest !== null) {
      if (latest >= target) {
        statusLabel = 'Target Skor Pribadi Tercapai';
        statusTone = 'bg-[#ECFDF5] text-[#047857]';
      } else if (target - latest <= 15) {
        statusLabel = 'Mendekati Target Belajar';
        statusTone = 'bg-[#FFFBEB] text-[#B45309]';
      } else {
        statusLabel = 'Tahap Penguatan Bertahap';
        statusTone = 'bg-[#FEF2F2] text-[#B91C1C]';
      }
    }

    return {
      latest,
      target,
      gap,
      matchedProgram,
      completedRemediation,
      statusLabel,
      statusTone,
    };
  }, [planner]);

  const handleSubmitMentoring = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mentorConsent || mentorTopic.trim().length < 5) return;
    setSavingMentoring(true);
    const res = await apiMeCreateMentoring({
      result_id: null,
      mentor_type: mentorType,
      preferred_schedule: mentorSchedule.trim() || 'Jadwal fleksibel',
      topic_note: mentorTopic.trim(),
      consent_accepted: mentorConsent,
    });
    if (res.ok) {
      setMyMentoring((prev) => [res.data, ...prev]);
      setMentoringNotice(
        `Permintaan bimbingan dengan ${mentorType === 'PSYCHOLOGIST' ? 'Psikolog Pendidikan' : 'Guru Pembimbing'
        } telah terkirim ke panel guru untuk dijadwalkan.`
      );
      setMentoringOpen(false);
      setMentorTopic('');
      setMentorConsent(false);
    } else if (res.unreachable) {
      const created: MentoringRequestDTO = {
        id: `mnt-${Date.now()}`,
        student_name: 'Alya Pratama',
        student_email: 'siswa@garudacerdas.id',
        latest_score: planner?.evidence_summary.latest_score ?? null,
        target_program_label:
          planner?.goal.exploration_mode === 'TARGETED' && planner.goal.target_program_label
            ? planner.goal.target_institution_name
              ? `${planner.goal.target_program_label} — ${planner.goal.target_institution_name}`
              : planner.goal.target_program_label
            : 'Eksplorasi Jurusan',
        result_id: null,
        mentor_type: mentorType,
        preferred_schedule: mentorSchedule.trim() || 'Jadwal fleksibel',
        topic_note: mentorTopic.trim(),
        consent_accepted: true,
        status: 'PENDING',
        created_at: new Date().toISOString(),
      };
      const existing = loadLocalMentoring();
      saveLocalMentoring([created, ...existing]);
      setMyMentoring([created, ...existing]);
      setMentoringNotice(
        `Permintaan bimbingan dengan ${mentorType === 'PSYCHOLOGIST' ? 'Psikolog Pendidikan' : 'Guru Pembimbing'
        } telah terkirim ke panel guru untuk dijadwalkan.`
      );
      setMentoringOpen(false);
      setMentorTopic('');
      setMentorConsent(false);
    }
    setSavingMentoring(false);
  };

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="space-y-6">
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={MASCOT_POSES.graduate}
              alt="Maskot profil dan target kuliah Garuda Cerdas"
              className="w-14 h-14 object-contain shrink-0"
            />
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
                Profil, Target Kuliah &amp; Rekomendasi AI
              </h1>
              <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Evaluasi target pribadimu, eksplorasi jurusan kuliah, dan jalankan rencana belajar adaptif.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <Link
              href="/lms/minat-target"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#FFF5F5] border border-[#CBD5E1] text-xs sm:text-sm font-bold text-[#0F172A] inline-flex items-center"
            >
              Ubah Profil &amp; Target
            </Link>
            <Link
              href="/lms/latihan-ai?auto=1"
              className="min-h-[42px] px-5 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold inline-flex items-center shadow-[0_6px_16px_rgba(185,28,28,0.2)]"
            >
              Mulai Latihan Adaptif →
            </Link>
          </div>
        </div>

        {mentoringNotice && (
          <div
            role="status"
            className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-xs sm:text-sm font-semibold text-[#047857]"
          >
            {mentoringNotice}
          </div>
        )}

        {loading || !planner || !targetEvaluation ? (
          <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Menyiapkan analisis target dan rekomendasi...
          </div>
        ) : (
          <>
            {/* Guardrail Banner */}
            <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] px-4 py-3 text-xs sm:text-sm text-[#1E3A8A] flex items-start gap-2.5">
              <span className="font-extrabold shrink-0">ⓘ</span>
              <p className="font-medium">{planner.evidence_summary.disclaimer}</p>
            </div>

            {/* 3 Flowchart Branches Tabs */}
            <div
              role="tablist"
              aria-label="Cabang rekomendasi belajar"
              className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3"
            >
              {(
                [
                  { id: 'evaluasi_target', label: 'Evaluasi Target Siswa' },
                  { id: 'rekomendasi_jurusan', label: 'Rekomendasi Jurusan & Bimbingan' },
                  { id: 'rencana_adaptif', label: 'Rencana Belajar Adaptif' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeBranch === tab.id}
                  onClick={() => setActiveBranch(tab.id)}
                  className={`min-h-[42px] px-5 py-2 rounded-xl text-xs sm:text-sm font-bold transition-colors cursor-pointer ${activeBranch === tab.id
                    ? 'bg-[#B91C1C] text-white shadow-[0_6px_16px_rgba(185,28,28,0.2)]'
                    : 'bg-white text-[#334155] border border-[#E2E8F0] hover:bg-[#FFF5F5] hover:text-[#B91C1C]'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* BRANCH 1: EVALUASI TARGET SISWA */}
            {activeBranch === 'evaluasi_target' && (
              <div className="space-y-5">
                <section className="bg-white rounded-3xl p-6 sm:p-7 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#F1F5F9]">
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                        {planner.goal.exploration_mode === 'TARGETED'
                          ? 'Mode Target Kuliah Aktif'
                          : 'Mode Eksplorasi Minat'}
                      </p>
                      <h2 className="text-xl font-extrabold text-[#0F172A] mt-0.5">
                        {planner.goal.exploration_mode === 'TARGETED' &&
                          planner.goal.target_program_label
                          ? `${planner.goal.target_program_label}${planner.goal.target_institution_name
                            ? ` — ${planner.goal.target_institution_name}`
                            : ''
                          }`
                          : 'Eksplorasi Jurusan Lintas Minat'}
                      </h2>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Target tahun masuk {planner.goal.target_year ?? 2027} • Komitmen{' '}
                        {planner.goal.weekly_study_hours} jam/minggu
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-extrabold ${targetEvaluation.statusTone}`}
                    >
                      {targetEvaluation.statusLabel}
                    </span>
                  </div>

                  {/* 4 Key Comparison Metrics */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div className="rounded-2xl bg-[#FFF5F5] p-4">
                      <p className="text-xs font-bold text-[#64748B]">Skor Try Out Terakhir</p>
                      <p className="text-2xl font-black text-[#B91C1C] tabular-nums-mono mt-1">
                        {targetEvaluation.latest !== null ? `${targetEvaluation.latest}/100` : '—'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#F8FAFC] p-4">
                      <p className="text-xs font-bold text-[#64748B]">Target Skor Pribadi</p>
                      <p className="text-2xl font-black text-[#0F172A] tabular-nums-mono mt-1">
                        {targetEvaluation.target}/100
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#F8FAFC] p-4">
                      <p className="text-xs font-bold text-[#64748B]">Selisih ke Target</p>
                      <p className="text-2xl font-black text-[#0F172A] tabular-nums-mono mt-1">
                        {targetEvaluation.gap === null
                          ? '—'
                          : targetEvaluation.gap <= 0
                            ? 'Tercapai'
                            : `+${targetEvaluation.gap} poin`}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-[#ECFDF5] p-4">
                      <p className="text-xs font-bold text-[#64748B]">Latihan Remediasi</p>
                      <p className="text-2xl font-black text-[#047857] tabular-nums-mono mt-1">
                        {targetEvaluation.completedRemediation} sesi
                      </p>
                    </div>
                  </div>

                  {/* AI Strength-Aware Target Insight & Alternatives */}
                  {planner.target_evaluation_insight && (
                    <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-extrabold uppercase tracking-wider text-[#92400E]">
                            Analisis &amp; Rekomendasi AI untuk Targetmu
                          </p>
                          <AIModelTooltip variant="career_recommendation" />
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {planner.target_evaluation_insight.strongest_subject && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] text-[11px] font-extrabold">
                              Kuat: {planner.target_evaluation_insight.strongest_subject.subject_name} (
                              {Math.round(planner.target_evaluation_insight.strongest_subject.score)}%)
                            </span>
                          )}
                          {planner.target_evaluation_insight.weakest_subject &&
                            planner.target_evaluation_insight.weakest_subject.subject_id !==
                            planner.target_evaluation_insight.strongest_subject?.subject_id && (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-[11px] font-extrabold">
                                Perlu Ditingkatkan:{' '}
                                {planner.target_evaluation_insight.weakest_subject.subject_name} (
                                {Math.round(planner.target_evaluation_insight.weakest_subject.score)}%)
                              </span>
                            )}
                        </div>
                      </div>

                      <p className="text-sm font-bold text-[#0F172A] leading-relaxed">
                        {planner.target_evaluation_insight.headline}
                      </p>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                        <div className="rounded-xl bg-white p-4 space-y-1.5">
                          <p className="text-xs font-extrabold text-[#B91C1C]">
                            Jalur 1 • Tetap Kejar Target Utamamu
                          </p>
                          <p className="text-xs text-[#475569] leading-relaxed">
                            {planner.target_evaluation_insight.target_path_summary}
                          </p>
                        </div>

                        <div className="rounded-xl bg-white p-4 space-y-2">
                          <p className="text-xs font-extrabold text-[#047857]">
                            Jalur 2 • Alternatif Jurusan Sesuai Kekuatanmu Saat Ini
                          </p>
                          {planner.target_evaluation_insight.strength_based_alternatives.length > 0 ? (
                            <ul className="divide-y divide-[#F1F5F9] text-xs">
                              {planner.target_evaluation_insight.strength_based_alternatives.map(
                                (alt) => (
                                  <li key={alt.program_id} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <span className="font-extrabold text-[#0F172A]">{alt.name}</span>
                                      <span className="text-[10px] font-bold text-[#047857]">
                                        {alt.strength_badge}
                                      </span>
                                    </div>
                                    <p className="text-[#475569]">{alt.why_it_fits}</p>
                                  </li>
                                )
                              )}
                            </ul>
                          ) : (
                            <p className="text-xs text-[#64748B]">
                              Selesaikan try out lengkap untuk melihat alternatif jurusan berdasarkan kekuatan mapelmu.
                            </p>
                          )}
                        </div>
                      </div>

                      <p className="text-[11px] text-[#78350F] italic">
                        {planner.target_evaluation_insight.non_exclusion_note}
                      </p>
                    </div>
                  )}

                  {/* Competency Gap Breakdown toward Target */}
                  <div className="space-y-3">
                    <h3 className="text-sm font-extrabold text-[#0F172A]">
                      Peta Kesiapan Kompetensi Saat Ini
                    </h3>
                    {planner.competency_gaps.length > 0 ? (
                      <div className="divide-y divide-[#F1F5F9]">
                        {planner.competency_gaps.map((g) => (
                          <div
                            key={g.competency_id}
                            className="py-3 grid grid-cols-1 sm:grid-cols-12 items-center gap-2 sm:gap-4"
                          >
                            <div className="sm:col-span-5">
                              <p className="text-sm font-extrabold text-[#0F172A]">
                                {g.competency_name}
                              </p>
                              <p className="text-xs text-[#64748B]">{g.subject_name}</p>
                            </div>
                            <div className="sm:col-span-5">
                              <div className="w-full h-3 rounded-full bg-[#E2E8F0] overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${g.score >= 75
                                    ? 'bg-[#10B981]'
                                    : g.score >= 55
                                      ? 'bg-[#F59E0B]'
                                      : 'bg-[#B91C1C]'
                                    }`}
                                  style={{ width: `${Math.min(100, Math.max(4, g.score))}%` }}
                                />
                              </div>
                            </div>
                            <div className="sm:col-span-2 sm:text-right text-sm font-extrabold tabular-nums-mono text-[#0F172A]">
                              {Math.round(g.score)}%
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-[#64748B]">
                        Selesaikan try out pertama agar evaluasi kesiapan kompetensi muncul otomatis.
                      </p>
                    )}
                  </div>

                  {/* Loop CTA to Latihan & Try Out Berikutnya */}
                  <div className="pt-4 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[#64748B]">
                      Perbaiki selisih target melalui latihan variasi soal baru, lalu uji kembali di try out berikutnya.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href="/lms/latihan-ai?auto=1"
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold inline-flex items-center"
                      >
                        Latihan Variasi Baru →
                      </Link>
                      <Link
                        href="/lms/paket"
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs sm:text-sm font-bold inline-flex items-center"
                      >
                        Try Out Berikutnya
                      </Link>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* BRANCH 2: REKOMENDASI JURUSAN KULIAH -> BIMBINGAN GURU / PSIKOLOG OPSIONAL */}
            {activeBranch === 'rekomendasi_jurusan' && (
              <div className="space-y-5">
                <section className="bg-white rounded-3xl p-6 sm:p-7 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#F1F5F9]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-extrabold text-[#0F172A]">
                          Rekomendasi Eksplorasi Jurusan Kuliah
                        </h2>
                        <AIModelTooltip variant="career_recommendation" />
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Minat aktif:{' '}
                        <strong className="text-[#0F172A]">
                          {planner.interest_profile.interest_tags.length > 0
                            ? planner.interest_profile.interest_tags.join(', ')
                            : 'Belum dipilih'}
                        </strong>
                      </p>
                    </div>
                    <Link
                      href="/lms/minat-target"
                      className="text-xs font-extrabold text-[#B91C1C] hover:underline"
                    >
                      Sesuaikan Minat →
                    </Link>
                  </div>

                  <div className="divide-y divide-[#F1F5F9]">
                    {planner.recommended_programs.map((prog) => (
                      <div key={prog.program_id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-base font-extrabold text-[#0F172A]">{prog.name}</p>
                            <p className="text-xs font-semibold text-[#B91C1C]">{prog.field}</p>
                          </div>
                          <a
                            href={prog.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-bold text-[#0F766E] hover:underline"
                          >
                            Referensi PDDIKTI ↗
                          </a>
                        </div>
                        <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                          {prog.description}
                        </p>
                        <ul className="space-y-1 text-xs text-[#334155]">
                          {(prog.match_reasons ?? []).map((r, i) => (
                            <li key={i} className="flex items-start gap-1.5">
                              <span className="text-[#047857] font-extrabold">•</span>
                              <span>{r}</span>
                            </li>
                          ))}
                        </ul>
                        <p className="text-[11px] text-[#64748B] italic">
                          {prog.limitation_note || ''}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>

                {/* Flowchart Next Step: Bimbingan Guru atau Psikolog Opsional */}
                <section className="rounded-3xl bg-gradient-to-r from-[#FFF5F5] to-white border border-[#FECACA] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                      Butuh diskusi memilih jurusan atau strategi belajar?
                    </p>
                    <p className="text-xs sm:text-sm text-[#475569]">
                      Kamu dapat mengajukan sesi bimbingan sukarela bersama Guru Pembimbing atau Psikolog Pendidikan. Sepenuhnya opsional.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMentoringOpen(true)}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold cursor-pointer shrink-0"
                  >
                    Bimbingan Guru / Psikolog (Opsional)
                  </button>
                </section>

                {/* Student's Submitted Mentoring Requests & Confirmed Schedules */}
                {myMentoring.length > 0 && (
                  <section className="bg-white rounded-3xl p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                    <div>
                      <h3 className="text-base font-extrabold text-[#0F172A]">
                        Status Permintaan Bimbinganmu ({myMentoring.length})
                      </h3>
                      <p className="text-xs text-[#64748B]">
                        Jadwal sesi dan tautan pertemuan akan muncul di sini setelah dikonfirmasi oleh guru atau psikolog.
                      </p>
                    </div>
                    <div className="divide-y divide-[#F1F5F9]">
                      {myMentoring.map((m) => (
                        <div key={m.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-extrabold text-[#0F172A]">
                              {m.mentor_type === 'PSYCHOLOGIST'
                                ? 'Psikolog Pendidikan'
                                : 'Guru Pembimbing Akademik'}
                              {m.assigned_counselor_name ? ` — ${m.assigned_counselor_name}` : ''}
                            </p>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${m.status === 'CONFIRMED'
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : m.status === 'COMPLETED'
                                  ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                                  : m.status === 'CANCELLED'
                                    ? 'bg-[#F1F5F9] text-[#64748B]'
                                    : 'bg-[#FFFBEB] text-[#B45309]'
                                }`}
                            >
                              {m.status === 'CONFIRMED'
                                ? 'Dijadwalkan'
                                : m.status === 'COMPLETED'
                                  ? 'Selesai'
                                  : m.status === 'CANCELLED'
                                    ? 'Dibatalkan'
                                    : 'Menunggu Jadwal Guru'}
                            </span>
                          </div>
                          <p className="text-xs text-[#475569]">Topik: {m.topic_note}</p>
                          <p className="text-xs font-semibold text-[#334155]">
                            {m.confirmed_schedule
                              ? `Jadwal terkonfirmasi: ${m.confirmed_schedule}`
                              : `Preferensi jadwalmu: ${m.preferred_schedule}`}
                          </p>
                          {m.meeting_link && (
                            <p className="text-xs text-[#0F766E] font-bold">
                              Tautan / Lokasi:{' '}
                              {m.meeting_link.startsWith('http') ? (
                                <a
                                  href={m.meeting_link}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="underline"
                                >
                                  {m.meeting_link} ↗
                                </a>
                              ) : (
                                <span>{m.meeting_link}</span>
                              )}
                            </p>
                          )}
                          {m.counselor_note && (
                            <p className="text-xs text-[#475569] bg-[#F8FAFC] rounded-xl px-3 py-2">
                              Catatan pendamping: {m.counselor_note}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* BRANCH 3: RENCANA BELAJAR ADAPTIF -> LATIHAN & TRY OUT BERIKUTNYA */}
            {activeBranch === 'rencana_adaptif' && (
              <div className="space-y-5">
                <section className="bg-white rounded-3xl p-6 sm:p-7 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F1F5F9]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-extrabold text-[#0F172A]">
                          Rencana Belajar Adaptif ({planner.goal.weekly_study_hours} jam/minggu)
                        </h2>
                        <AIModelTooltip variant="learning_plan" />
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        Langkah prioritas minggu ini untuk memperkuat kompetensi sebelum try out berikutnya.
                      </p>
                    </div>
                    <Link
                      href="/lms/latihan-ai?auto=1"
                      className="min-h-[42px] px-5 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold inline-flex items-center"
                    >
                      Jalankan Latihan Variasi Baru →
                    </Link>
                  </div>

                  <div className="divide-y divide-[#F1F5F9]">
                    {planner.learning_plan.map((item) => (
                      <div key={item.step} className="py-3.5 first:pt-0 last:pb-0 flex items-start gap-3">
                        <span className="w-7 h-7 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-xs font-extrabold inline-flex items-center justify-center shrink-0 mt-0.5 tabular-nums-mono">
                          {item.step}
                        </span>
                        <div className="space-y-0.5">
                          <p className="text-sm font-extrabold text-[#0F172A]">{item.task}</p>
                          <p className="text-xs text-[#64748B]">
                            {item.subject_name} • {item.reason}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {planner.study_strategy_notes.length > 0 && (
                    <div className="pt-4 border-t border-[#F1F5F9] space-y-3">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">
                        Catatan Strategi Pengerjaan (Non-Klinis)
                      </h3>
                      <div className="divide-y divide-[#F1F5F9]">
                        {planner.study_strategy_notes.map((n, idx) => (
                          <div key={idx} className="py-3 first:pt-0 last:pb-0 space-y-1">
                            <p className="text-sm font-extrabold text-[#0F172A]">
                              [{n.category}] {n.title}
                            </p>
                            <p className="text-xs text-[#475569]">{n.observation}</p>
                            <p className="text-xs font-semibold text-[#0F766E]">
                              Rekomendasi: {n.action}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Closing loop CTA */}
                  <div className="pt-4 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3">
                    <Link
                      href={
                        planner.evidence_summary.latest_attempt_id
                          ? `/lms/hasil/cbt/${encodeURIComponent(
                            planner.evidence_summary.latest_attempt_id
                          )}`
                          : '/lms/riwayat'
                      }
                      className="text-xs font-bold text-[#B91C1C] hover:underline"
                    >
                      ← Kembali ke Rapor Try Out Terakhir
                    </Link>
                    <Link
                      href="/lms/paket"
                      className="min-h-[42px] px-5 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs sm:text-sm font-bold inline-flex items-center"
                    >
                      Lanjut Try Out Berikutnya →
                    </Link>
                  </div>
                </section>
              </div>
            )}
          </>
        )}

        {/* Voluntary Consent-Gated Mentoring Modal */}
        {mentoringOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/50"
              onClick={() => setMentoringOpen(false)}
              aria-hidden="true"
            />
            <form
              onSubmit={handleSubmitMentoring}
              role="dialog"
              aria-modal="true"
              aria-label="Ajukan bimbingan guru atau psikolog"
              className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-lg font-extrabold text-[#0F172A]">
                    Bimbingan Guru / Psikolog (Opsional)
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Pilih pendamping secara sukarela untuk mendiskusikan pilihan jurusan atau strategi belajarmu.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMentoringOpen(false)}
                  className="min-h-[34px] min-w-[34px] rounded-xl bg-[#F1F5F9] text-[#475569] font-bold cursor-pointer"
                >
                  ×
                </button>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <label htmlFor="hub-mentor-type" className="block text-xs font-bold text-[#334155] mb-1">
                    Pilih Pendamping
                  </label>
                  <select
                    id="hub-mentor-type"
                    value={mentorType}
                    onChange={(e) => setMentorType(e.target.value as 'TEACHER' | 'PSYCHOLOGIST')}
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                  >
                    <option value="TEACHER">Guru Pembimbing Akademik</option>
                    <option value="PSYCHOLOGIST">Psikolog Pendidikan (Konsultasi Minat &amp; Belajar)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="hub-mentor-sched" className="block text-xs font-bold text-[#334155] mb-1">
                    Preferensi Jadwal
                  </label>
                  <input
                    id="hub-mentor-sched"
                    type="text"
                    required
                    value={mentorSchedule}
                    onChange={(e) => setMentorSchedule(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="hub-mentor-topic" className="block text-xs font-bold text-[#334155] mb-1">
                    Topik Diskusi
                  </label>
                  <textarea
                    id="hub-mentor-topic"
                    required
                    minLength={5}
                    rows={3}
                    value={mentorTopic}
                    onChange={(e) => setMentorTopic(e.target.value)}
                    placeholder="Contoh: Ingin mendiskusikan pilihan Informatika vs Sistem Informasi dan strategi Matematika."
                    className="w-full rounded-xl border border-[#CBD5E1] p-3 text-sm"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    required
                    checked={mentorConsent}
                    onChange={(e) => setMentorConsent(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#B91C1C] shrink-0"
                  />
                  <span>
                    Saya menyetujui secara sukarela agar ringkasan profil minat dan hasil try out dibagikan terbatas kepada pendamping yang saya pilih.
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMentoringOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#F1F5F9] text-xs font-bold text-[#334155] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingMentoring || !mentorConsent || mentorTopic.trim().length < 5}
                  className="min-h-[40px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingMentoring ? 'Mengirim...' : 'Kirim Permintaan'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
