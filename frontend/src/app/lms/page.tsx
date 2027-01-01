'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AdaptivePreviewModal } from '@/components/AdaptivePreviewModal';
import { AnimatedBrandIcon, MASCOT_POSES } from '@/components/BrandLogo';
import {
  IconArrowRight,
  IconChart,
  IconCheck,
  IconClipboard,
  IconClock,
  IconGradCap,
  IconLayers,
  IconRefresh,
  IconSparkles,
  IconTarget,
  IconTicket,
} from '@/components/Icons';
import { useTKA } from '@/components/TKAProvider';
import { apiGetStudentDashboard, type StudentDashboardDTO } from '@/lib/api';
import {
  apiMeListResults,
  loadLocalCanonicalResults,
  type CanonicalResultDTO,
} from '@/lib/results-api';
import {
  apiMeGetStudyPlanner,
  loadLocalStudyPlannerDashboard,
  type StudyPlannerDashboardDTO,
} from '@/lib/study-planner-api';
import {
  apiMePackageGrants,
  loadLocalGrants,
  type StudentGrantDTO,
} from '@/lib/tryout-packages-api';
import { formatDateTimeID, labelJenjang } from '@/lib/formatters';
import { useStudentMentoring } from '@/lib/use-student-mentoring';
import type { ExamPackage } from '@/types/tka';

interface ProgressPoint {
  label: string;
  score: number;
}

function LearningProgressChart({ points }: { points: ProgressPoint[] }) {
  const width = 420;
  const height = 148;
  const padLeft = 44;
  const padRight = 24;
  const padTop = 26;
  const padBottom = 26;

  const scores = points.map((p) => p.score);
  const minVal = Math.max(0, Math.floor((Math.min(...scores) - 10) / 10) * 10);
  const maxVal = Math.min(100, Math.ceil((Math.max(...scores) + 10) / 10) * 10);
  const span = Math.max(20, maxVal - minVal);
  const midVal = Math.round(minVal + span / 2);

  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const innerPadX = 16;

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? padLeft + plotW / 2
        : padLeft + innerPadX + (idx / (points.length - 1)) * Math.max(10, plotW - innerPadX * 2);
    const y = padTop + ((maxVal - p.score) / span) * plotH;
    return { x, y, ...p };
  });

  const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-36 overflow-visible"
      role="img"
      aria-label="Grafik perkembangan skor try out"
    >
      {[maxVal, midVal, minVal].map((tick) => {
        const y = padTop + ((maxVal - tick) / span) * plotH;
        return (
          <g key={tick}>
            <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#F1F5F9" strokeWidth="1" />
            <text
              x={padLeft - 8}
              y={y + 4}
              textAnchor="end"
              fontSize="10"
              fontWeight="600"
              fill="#94A3B8"
            >
              {tick}
            </text>
          </g>
        );
      })}

      <path d={linePath} fill="none" stroke="#C41920" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      {coords.map((pt, idx) => (
        <g key={`${pt.label}-${idx}`}>
          <circle cx={pt.x} cy={pt.y} r="5" fill="#C41920" stroke="#FFFFFF" strokeWidth="2" />
          <rect
            x={pt.x - 16}
            y={pt.y - 24}
            width="32"
            height="17"
            rx="8.5"
            fill="#FEF2F2"
          />
          <text
            x={pt.x}
            y={pt.y - 12.5}
            textAnchor="middle"
            fontSize="10"
            fontWeight="800"
            fill="#991B1B"
          >
            {Math.round(pt.score)}
          </text>
          <text
            x={pt.x}
            y={height - 6}
            textAnchor="middle"
            fontSize="10"
            fontWeight="600"
            fill="#64748B"
          >
            {pt.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

export default function LMSHomePage() {
  const { upcoming: upcomingMentoring, offers: mentoringOffers } = useStudentMentoring(true);
  const nextMentoring = upcomingMentoring[0] ?? null;
  const activeOffer = mentoringOffers[0] ?? null;
  const { store, currentUser, authContext, getStudentProfile, createAdaptivePractice } = useTKA();
  const router = useRouter();

  const [remoteDashboard, setRemoteDashboard] = useState<StudentDashboardDTO | null>(null);
  const [plannerSummary, setPlannerSummary] = useState<StudyPlannerDashboardDTO | null>(null);
  const [canonicalResults, setCanonicalResults] = useState<CanonicalResultDTO[]>([]);
  const [activeGrants, setActiveGrants] = useState<StudentGrantDTO[]>([]);
  const [loadingRemote, setLoadingRemote] = useState(false);
  const [remoteError, setRemoteError] = useState<string | null>(null);
  const [generatedAdaptive, setGeneratedAdaptive] = useState<ExamPackage | null>(null);

  const loadRemoteDashboard = useCallback(async () => {
    if (!authContext) return;
    setLoadingRemote(true);
    setRemoteError(null);
    const res = await apiGetStudentDashboard();
    if (res.kind === 'ok' && res.data) {
      setRemoteDashboard(res.data);
    } else if (res.kind === 'http_error' && res.status === 403) {
      router.replace('/auth/access-restricted');
      return;
    } else if (res.kind === 'http_error' && res.status >= 500) {
      setRemoteError('Sebagian ringkasan terbaru gagal dimuat. Kamu tetap bisa melanjutkan belajar.');
    }
    setLoadingRemote(false);
  }, [authContext, router]);

  useEffect(() => {
    let active = true;
    if (authContext && active) {
      void loadRemoteDashboard();
    }
    (async () => {
      const [pRes, rRes, gRes] = await Promise.all([
        apiMeGetStudyPlanner(),
        apiMeListResults(1, 10),
        apiMePackageGrants(),
      ]);
      if (!active) return;
      if (pRes.ok) setPlannerSummary(pRes.data);
      else if (pRes.unreachable) setPlannerSummary(loadLocalStudyPlannerDashboard());

      if (rRes.ok) setCanonicalResults(rRes.data.items);
      else if (rRes.unreachable) setCanonicalResults(loadLocalCanonicalResults());

      if (gRes.ok) setActiveGrants(gRes.data.filter((g) => g.is_eligible));
      else if (gRes.unreachable) setActiveGrants(loadLocalGrants().filter((g) => g.is_eligible));
    })();
    return () => {
      active = false;
    };
  }, [authContext, loadRemoteDashboard]);

  const studentProfile = useMemo(() => {
    if (!currentUser) return null;
    return getStudentProfile(currentUser.id);
  }, [currentUser, getStudentProfile]);

  const myAttempts = useMemo(() => {
    if (!currentUser) return [];
    return [...store.attempts]
      .filter((a) => a.userId === currentUser.id)
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }, [currentUser, store.attempts]);

  const eligiblePackages = useMemo(() => {
    const jenjang = currentUser?.jenjang ?? 'SMA_SMK';
    return store.exams.filter(
      (e) => e.status === 'published' && !e.isAdaptive && e.jenjang === jenjang
    );
  }, [currentUser?.jenjang, store.exams]);

  const readyCanonical = useMemo(
    () => canonicalResults.filter((r) => r.state === 'READY' && r.score !== null),
    [canonicalResults]
  );

  const completedCount = Math.max(readyCanonical.length, myAttempts.length);
  const activePackagesCount = Math.max(
    activeGrants.length,
    eligiblePackages.length,
    remoteDashboard?.stats.active_packages_count ?? 0
  );

  // GC-03 strict rule: NEVER show fake "0" average score when there are no final results
  const averageScore: number | null = useMemo(() => {
    if (readyCanonical.length > 0) {
      const sum = readyCanonical.reduce((acc, r) => acc + (r.score ?? 0), 0);
      return Math.round(sum / readyCanonical.length);
    }
    if (myAttempts.length === 0) return remoteDashboard?.stats.average_score ?? null;
    const sum = myAttempts.reduce((acc, a) => acc + a.evaluation.weightedScorePct, 0);
    return Math.round(sum / myAttempts.length);
  }, [myAttempts, readyCanonical, remoteDashboard?.stats.average_score]);

  const progressPoints: ProgressPoint[] = useMemo(() => {
    if (readyCanonical.length >= 2) {
      return [...readyCanonical]
        .reverse()
        .slice(-5)
        .map((r, idx) => ({
          label: `Tes ${idx + 1}`,
          score: r.score ?? 0,
        }));
    }
    if (myAttempts.length >= 2) {
      return [...myAttempts]
        .reverse()
        .slice(-5)
        .map((att, idx) => ({
          label: `Tes ${idx + 1}`,
          score: att.evaluation.weightedScorePct,
        }));
    }
    if (remoteDashboard && remoteDashboard.stats.progress_series.length >= 2) {
      return remoteDashboard.stats.progress_series.map((p) => ({
        label: p.label,
        score: p.score,
      }));
    }
    return [];
  }, [myAttempts, readyCanonical, remoteDashboard]);

  const isBrandNewEmpty =
    completedCount === 0 &&
    activePackagesCount === 0 &&
    (remoteDashboard?.state === 'EMPTY' || !remoteDashboard);

  const firstName =
    (authContext?.active_student?.full_name || currentUser?.name || 'Siswa')
      .replace(/\(.*?\)/g, '')
      .trim()
      .split(/\s+/)[0] ?? 'Siswa';

  const levelBadge = authContext?.active_student
    ? `${authContext.active_student.level_code} • ${authContext.active_student.grade_name}`
    : `${labelJenjang(currentUser?.jenjang)}${currentUser?.kelas ? ` • ${currentUser.kelas}` : ''}`;

  const primaryPackage = eligiblePackages[0] ?? null;
  const weakestSubtopic = studentProfile?.weakestSubtopics[0] ?? null;

  const handleGenerateAdaptive = () => {
    const pkg = createAdaptivePractice(8);
    if (pkg) setGeneratedAdaptive(pkg);
  };

  return (
    <AppShell allowedRoles={['murid']}>
      <div className="space-y-6">
        {/* Top Greeting Header (GC-03: name & level strictly from context) */}
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172033]">
              Halo, {firstName}!
            </h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF0F0] text-[#94151A] text-xs font-extrabold">
              <IconGradCap className="w-3.5 h-3.5" />
              <span>{levelBadge}</span>
            </span>
          </div>

          {remoteError && (
            <button
              type="button"
              onClick={() => void loadRemoteDashboard()}
              disabled={loadingRemote}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#FECACA] text-xs font-bold text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
            >
              <IconRefresh className="w-3.5 h-3.5" />
              <span>Muat ulang ringkasan</span>
            </button>
          )}
        </header>

        {remoteError && (
          <div
            role="status"
            className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] px-4 py-3 text-xs font-semibold text-[#92400E]"
          >
            {remoteError}
          </div>
        )}

        {/* Proactive Teacher Offer Banner on Beranda */}
        {activeOffer && (
          <section
            aria-label="Tawaran bantuan dari guru"
            className="rounded-3xl bg-gradient-to-r from-[#FFFBEB] to-white border border-[#FDE68A] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#B45309]">
                Tawaran Bantuan dari Guru
              </p>
              <p className="text-sm font-extrabold text-[#0F172A] truncate">
                {activeOffer.assigned_counselor_name || 'Guru Pembimbing'}: {activeOffer.topic_note}
              </p>
              <p className="text-xs text-[#475569]">
                Usulan jadwal: {activeOffer.confirmed_schedule ?? activeOffer.preferred_schedule}
              </p>
            </div>
            <Link
              href="/lms/bimbingan"
              className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold inline-flex items-center shrink-0"
            >
              Tinjau &amp; Terima →
            </Link>
          </section>
        )}

        {/* Upcoming confirmed mentoring session (notification surfaced on Beranda) */}
        {nextMentoring && (
          <section
            aria-label="Sesi bimbingan terjadwal"
            className="rounded-3xl bg-gradient-to-r from-[#ECFDF5] to-white border border-[#A7F3D0] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-start gap-3 min-w-0">
              <span className="w-10 h-10 rounded-2xl bg-[#0F766E] text-white inline-flex items-center justify-center shrink-0">
                <IconClock className="w-5 h-5" />
              </span>
              <div className="min-w-0 space-y-0.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E] flex items-center gap-2">
                  Sesi bimbingan terjadwal
                  {nextMentoring.is_unread && (
                    <span className="px-2 py-0.5 rounded-full bg-[#B91C1C] text-white text-[10px] normal-case tracking-normal">
                      Baru
                    </span>
                  )}
                </p>
                <p className="text-sm font-extrabold text-[#0F172A]">
                  {nextMentoring.confirmed_schedule ?? nextMentoring.preferred_schedule}
                </p>
                <p className="text-xs text-[#475569] truncate">
                  {nextMentoring.mentor_type === 'PSYCHOLOGIST' ? 'Psikolog Pendidikan' : 'Guru Pembimbing Akademik'}
                  {nextMentoring.assigned_counselor_name ? ` — ${nextMentoring.assigned_counselor_name}` : ''}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {nextMentoring.meeting_link?.startsWith('http') && (
                <a
                  href={nextMentoring.meeting_link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-extrabold inline-flex items-center"
                >
                  Gabung Pertemuan ↗
                </a>
              )}
              <Link
                href="/lms/bimbingan"
                className="min-h-[40px] px-4 py-1.5 rounded-xl border border-[#A7F3D0] bg-white hover:bg-[#F0FDF4] text-[#0F172A] text-xs font-bold inline-flex items-center"
              >
                Lihat detail
              </Link>
            </div>
          </section>
        )}

        {/* SMA Flowchart Entry Strip: Isi Profil & Minat -> Target Kuliah / Eksplorasi */}
        {plannerSummary && (
          <section className="rounded-3xl bg-white shadow-[0_8px_24px_rgba(23,32,51,0.04)] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                {plannerSummary.goal.exploration_mode === 'TARGETED' &&
                plannerSummary.goal.target_program_label
                  ? 'Target Kuliah Aktif'
                  : 'Profil Minat & Target Kuliah'}
              </p>
              <p className="text-sm font-extrabold text-[#0F172A] truncate">
                {plannerSummary.goal.exploration_mode === 'TARGETED' &&
                plannerSummary.goal.target_program_label
                  ? `${plannerSummary.goal.target_program_label}${
                      plannerSummary.goal.target_institution_name
                        ? ` — ${plannerSummary.goal.target_institution_name}`
                        : ''
                    } (Target skor ${plannerSummary.goal.target_score ?? 80}/100)`
                  : 'Sudah punya target kuliah atau ingin eksplorasi minat jurusan?'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Link
                href="/lms/minat-target"
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#FFF5F5] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-extrabold inline-flex items-center"
              >
                {plannerSummary.goal.updated_at ? 'Ubah Target & Minat' : 'Isi Profil & Minat →'}
              </Link>
              <Link
                href="/lms/profil-ai"
                className="min-h-[38px] px-4 py-1.5 rounded-xl border border-[#CBD5E1] bg-white hover:bg-[#F8FAFC] text-[#0F172A] text-xs font-bold inline-flex items-center"
              >
                Evaluasi Target &amp; Rekomendasi
              </Link>
            </div>
          </section>
        )}

        {/* ============================================================
            EMPTY STATE (GC-03 Mockup 10 — New Student without packages/results)
           ============================================================ */}
        {isBrandNewEmpty ? (
          <div className="space-y-6">
            <section className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(23,32,51,0.05)] p-6 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
              <div className="md:col-span-5 flex justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={MASCOT_POSES.welcome}
                  alt="Maskot Garuda Cerdas menyapa"
                  className="w-48 sm:w-56 h-auto object-contain gc-float"
                />
              </div>
              <div className="md:col-span-7 space-y-4 text-center md:text-left">
                <h2 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-[#172033]">
                  Mulai perjalanan TKA-mu
                </h2>
                <p className="text-sm sm:text-base text-[#475569] max-w-lg mx-auto md:mx-0">
                  Pilih paket try out untuk mengetahui kemampuan awalmu dan membaca hasil per kompetensi.
                </p>
                <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 pt-1">
                  <Link
                    href="/lms/paket"
                    className="tka-btn min-h-[48px] px-7 py-3 rounded-2xl bg-[#C41920] hover:bg-[#94151A] text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_8px_20px_rgba(196,25,32,0.22)]"
                  >
                    <span>Lihat paket try out</span>
                    <IconArrowRight className="w-4 h-4" />
                  </Link>
                  <Link
                    href="/lms/paket?voucher=1"
                    className="text-sm font-extrabold text-[#C41920] hover:underline inline-flex items-center gap-1.5"
                  >
                    <IconTicket className="w-4 h-4" />
                    <span>Gunakan voucher</span>
                  </Link>
                </div>
              </div>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <section className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.04)] p-6 flex flex-col items-center text-center gap-3 min-h-[210px] justify-center">
                <h3 className="text-base font-extrabold text-[#172033] self-start w-full text-left">
                  Riwayat try out
                </h3>
                <div className="flex-1 flex flex-col items-center justify-center gap-2 py-4">
                  <IconClipboard className="w-11 h-11 text-[#CBD5E1]" />
                  <p className="text-sm font-semibold text-[#64748B]">Belum ada try out</p>
                </div>
              </section>

              <section className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.04)] p-6 flex flex-col items-center text-center gap-3 min-h-[210px] justify-center">
                <h3 className="text-base font-extrabold text-[#172033] self-start w-full text-left">
                  Perkembangan belajar
                </h3>
                <div className="flex-1 flex flex-col items-center justify-center gap-2 py-4">
                  <IconChart className="w-11 h-11 text-[#CBD5E1]" />
                  <p className="text-sm font-semibold text-[#64748B]">
                    Hasil akan muncul setelah try out pertama
                  </p>
                </div>
              </section>
            </div>
          </div>
        ) : (
          /* ============================================================
             ACTIVE / READY / RESULT_AVAILABLE STATE (GC-03 Mockup 9)
             ============================================================ */
          <div className="space-y-5">
            {/* Row 1: Hero Banner + 3 Crisp KPI Tiles */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
              {/* Hero Banner */}
              <section className="xl:col-span-7 rounded-3xl bg-gradient-to-br from-[#FFF1F1] via-[#FFF8F8] to-white border border-[#F8D8D8] p-6 sm:p-7 flex flex-col sm:flex-row items-center justify-between gap-6">
                <div className="space-y-3.5 text-center sm:text-left max-w-md">
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172033] leading-tight">
                    Siap untuk try out berikutnya?
                  </h2>
                  <p className="text-sm text-[#475569] leading-relaxed">
                    Ukur kesiapanmu, latih strategi, dan lihat progres belajarmu bersama Garuda Cerdas.
                  </p>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3 pt-1">
                    <Link
                      href="/lms/paket"
                      className="tka-btn min-h-[46px] px-6 py-2.5 rounded-2xl bg-[#C41920] hover:bg-[#94151A] text-white text-sm font-extrabold inline-flex items-center gap-2 shadow-[0_8px_20px_rgba(196,25,32,0.22)]"
                    >
                      <span>{activeGrants.length > 0 ? 'Mulai try out' : 'Pilih paket try out'}</span>
                      <IconArrowRight className="w-4 h-4" />
                    </Link>
                    <Link
                      href="/lms/latihan-ai?auto=1"
                      className="text-xs sm:text-sm font-extrabold text-[#C41920] hover:underline"
                    >
                      Latihan Variasi Baru
                    </Link>
                  </div>
                </div>

                <div className="w-36 sm:w-44 shrink-0 flex items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={MASCOT_POSES.laptop}
                    alt="Maskot Garuda Cerdas belajar dengan laptop"
                    className="w-full h-auto object-contain gc-float"
                  />
                </div>
              </section>

              {/* 3 KPI Stat Cards (No fake 0 for average score!) */}
              <div className="xl:col-span-5 grid grid-cols-3 gap-3.5">
                <Link
                  href="/lms/riwayat"
                  className="bg-white rounded-3xl shadow-[0_8px_24px_rgba(23,32,51,0.04)] hover:shadow-[0_12px_28px_rgba(196,25,32,0.08)] transition-shadow p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2"
                >
                  <span className="w-9 h-9 rounded-xl bg-[#FFF5F5] text-[#C41920] inline-flex items-center justify-center">
                    <IconCheck className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-bold text-[#475569] leading-tight">
                    Try out selesai
                  </span>
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#172033] tabular-nums-mono">
                    {completedCount}
                  </span>
                </Link>

                <Link
                  href="/lms/paket"
                  className="bg-white rounded-3xl shadow-[0_8px_24px_rgba(23,32,51,0.04)] hover:shadow-[0_12px_28px_rgba(196,25,32,0.08)] transition-shadow p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2"
                >
                  <span className="w-9 h-9 rounded-xl bg-[#FFF5F5] text-[#C41920] inline-flex items-center justify-center">
                    <IconLayers className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-bold text-[#475569] leading-tight">
                    Paket aktif
                  </span>
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#172033] tabular-nums-mono">
                    {activePackagesCount}
                  </span>
                </Link>

                <Link
                  href="/lms/profil-ai"
                  className="bg-white rounded-3xl shadow-[0_8px_24px_rgba(23,32,51,0.04)] hover:shadow-[0_12px_28px_rgba(196,25,32,0.08)] transition-shadow p-4 sm:p-5 flex flex-col items-center justify-center text-center gap-2"
                >
                  <span className="w-9 h-9 rounded-xl bg-[#FFF5F5] text-[#C41920] inline-flex items-center justify-center">
                    <IconTarget className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-bold text-[#475569] leading-tight">
                    Rata-rata skor
                  </span>
                  <span className="text-2xl sm:text-3xl font-extrabold text-[#172033] tabular-nums-mono">
                    {averageScore !== null ? averageScore : '—'}
                  </span>
                </Link>
              </div>
            </div>

            {/* Row 2: Paket Aktif + Perkembangan Belajar */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Paket Aktif */}
              <section className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.04)] p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-[#172033] flex items-center gap-2">
                    <IconLayers className="w-5 h-5 text-[#C41920]" />
                    <span>Paket aktif</span>
                  </h2>
                  <Link
                    href="/lms/paket"
                    className="text-xs font-extrabold text-[#C41920] hover:underline"
                  >
                    Lihat semua
                  </Link>
                </div>

                {activeGrants.length > 0 ? (
                  <div className="divide-y divide-[#F1F5F9]">
                    {activeGrants.slice(0, 2).map((grant) => (
                      <div
                        key={grant.id}
                        className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-xl bg-[#FFF5F5] text-[#C41920] inline-flex items-center justify-center shrink-0 mt-0.5">
                            <IconClipboard className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-[#172033] leading-snug">
                              {grant.package_title}
                            </p>
                            <p className="text-xs text-[#64748B] mt-0.5 inline-flex items-center gap-1.5 tabular-nums-mono">
                              <IconClock className="w-3.5 h-3.5 text-[#94A3B8]" />
                              {grant.package_duration_minutes} menit • Sisa {grant.remaining_attempts}x akses
                            </p>
                          </div>
                        </div>

                        <Link
                          href="/lms/paket"
                          className="tka-btn min-h-[40px] px-4 py-2 rounded-xl bg-[#C41920] hover:bg-[#94151A] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                        >
                          <span>Buka CBT</span>
                          <IconArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ))}
                  </div>
                ) : eligiblePackages.length === 0 ? (
                  <div className="py-6 text-center space-y-3">
                    <p className="text-sm text-[#64748B]">
                      Belum ada paket aktif untuk jenjangmu.
                    </p>
                    <Link
                      href="/lms/paket"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FEF2F2] text-[#C41920] text-xs font-extrabold"
                    >
                      <span>Lihat paket try out</span>
                    </Link>
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1F5F9]">
                    {eligiblePackages.slice(0, 2).map((exam) => (
                      <div
                        key={exam.id}
                        className="py-3.5 first:pt-1 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span className="w-10 h-10 rounded-xl bg-[#FFF5F5] text-[#C41920] inline-flex items-center justify-center shrink-0 mt-0.5">
                            <IconClipboard className="w-5 h-5" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-[#172033] leading-snug">
                              {exam.title}
                            </p>
                            <p className="text-xs text-[#64748B] mt-0.5 inline-flex items-center gap-1.5 tabular-nums-mono">
                              <IconClock className="w-3.5 h-3.5 text-[#94A3B8]" />
                              {exam.questionIds.length} soal • {exam.durationMinutes} menit
                            </p>
                          </div>
                        </div>

                        <Link
                          href={`/lms/ujian/${exam.id}`}
                          className="tka-btn min-h-[40px] px-4 py-2 rounded-xl bg-[#C41920] hover:bg-[#94151A] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                        >
                          <span>Mulai try out</span>
                          <IconArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Perkembangan Belajar (Only draw trend if >= 2 comparable final results) */}
              <section className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.04)] p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-[#172033] flex items-center gap-2">
                    <IconChart className="w-5 h-5 text-[#C41920]" />
                    <span>Perkembangan belajar</span>
                  </h2>
                  {completedCount > 0 && (
                    <Link
                      href="/lms/riwayat"
                      className="min-h-[34px] px-3.5 py-1 rounded-xl border border-[#FECACA] text-xs font-extrabold text-[#C41920] hover:bg-[#FFF5F5] inline-flex items-center"
                    >
                      Lihat hasil
                    </Link>
                  )}
                </div>

                {progressPoints.length >= 2 ? (
                  <LearningProgressChart points={progressPoints} />
                ) : (
                  <div className="py-4 flex flex-col items-center justify-center text-center gap-2.5">
                    <AnimatedBrandIcon name="lihatHasil" className="w-16 h-16" alt="Perkembangan belajar" />
                    <p className="text-sm font-semibold text-[#64748B] max-w-xs">
                      {completedCount === 1
                        ? 'Selesaikan 1 try out lagi untuk melihat grafik tren perkembangan skor.'
                        : 'Grafik perkembangan akan muncul setelah kamu menyelesaikan minimal 2 try out.'}
                    </p>
                  </div>
                )}
              </section>
            </div>

            {/* Row 3: Rekomendasi Latihan + Riwayat Terbaru */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Rekomendasi Latihan */}
              <section className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.04)] p-6 space-y-4">
                <h2 className="text-base sm:text-lg font-extrabold text-[#172033] flex items-center gap-2">
                  <IconSparkles className="w-5 h-5 text-[#C41920]" />
                  <span>Rekomendasi latihan</span>
                </h2>

                {plannerSummary?.competency_gaps[0] || weakestSubtopic ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                    <div className="flex items-start gap-3.5 min-w-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={MASCOT_POSES.ai}
                        alt="Asisten belajar AI Garuda Cerdas"
                        className="w-14 h-14 object-contain shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold text-[#172033]">
                          {plannerSummary?.competency_gaps[0]?.competency_name ??
                            weakestSubtopic?.subtopic}
                        </p>
                        <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">
                          Penguasaan saat ini{' '}
                          {Math.round(
                            plannerSummary?.competency_gaps[0]?.score ??
                              weakestSubtopic?.masteryIndex ??
                              0
                          )}
                          %. Latih ulang dengan variasi angka &amp; bacaan baru agar konsep benar-benar dikuasai.
                        </p>
                      </div>
                    </div>

                    <Link
                      href="/lms/latihan-ai?auto=1"
                      className="min-h-[40px] px-4 py-2 rounded-xl border border-[#C41920] text-[#C41920] hover:bg-[#C41920] hover:text-white text-xs font-extrabold transition-colors shrink-0 inline-flex items-center justify-center"
                    >
                      Latih Variasi Baru
                    </Link>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
                    <div className="flex items-center gap-3.5 min-w-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={MASCOT_POSES.reading}
                        alt="Maskot Garuda Cerdas membaca materi"
                        className="w-14 h-14 object-contain shrink-0"
                      />
                      <p className="text-sm text-[#64748B]">
                        Selesaikan try out pertamamu agar sistem dapat menyusun rekomendasi latihan yang paling sesuai.
                      </p>
                    </div>
                    <Link
                      href="/lms/paket"
                      className="min-h-[38px] px-4 py-2 rounded-xl border border-[#E2E8F0] hover:border-[#C41920] text-xs font-extrabold text-[#172033] hover:text-[#C41920] inline-flex items-center justify-center shrink-0 whitespace-nowrap"
                    >
                      Pilih paket
                    </Link>
                  </div>
                )}
              </section>

              {/* Riwayat Terbaru (3–5 latest attempts) */}
              <section className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.04)] p-6 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base sm:text-lg font-extrabold text-[#172033] flex items-center gap-2">
                    <IconClock className="w-5 h-5 text-[#C41920]" />
                    <span>Riwayat terbaru</span>
                  </h2>
                  {myAttempts.length > 0 && (
                    <Link
                      href="/lms/riwayat"
                      className="text-xs font-extrabold text-[#C41920] hover:underline"
                    >
                      Semua riwayat
                    </Link>
                  )}
                </div>

                {readyCanonical.length > 0 ? (
                  <div className="divide-y divide-[#F1F5F9]">
                    {readyCanonical.slice(0, 4).map((res) => (
                      <Link
                        key={res.attempt_id}
                        href={`/lms/hasil/cbt/${encodeURIComponent(res.attempt_id)}`}
                        className="py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3 group"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#172033] group-hover:text-[#C41920] transition-colors truncate">
                            {res.package_title}
                          </p>
                          <p className="text-xs text-[#64748B] mt-0.5">
                            Selesai: {res.submitted_at ? formatDateTimeID(res.submitted_at) : '—'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2.5 py-1 rounded-full bg-[#FFF5F5] text-[#C41920] text-xs font-extrabold tabular-nums-mono">
                            {Math.round(res.score ?? 0)}
                          </span>
                          <IconArrowRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#C41920] transition-colors" />
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : myAttempts.length === 0 ? (
                  <p className="text-sm text-[#64748B] py-2">
                    Belum ada try out yang diselesaikan.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F1F5F9]">
                    {myAttempts.slice(0, 4).map((att) => (
                      <Link
                        key={att.id}
                        href={`/lms/hasil/${att.id}`}
                        className="py-3 first:pt-1 last:pb-0 flex items-center justify-between gap-3 group"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#172033] group-hover:text-[#C41920] transition-colors truncate">
                            {att.examTitle}
                          </p>
                          <p className="text-xs text-[#64748B] mt-0.5">
                            Selesai: {formatDateTimeID(att.submittedAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2.5 py-1 rounded-full bg-[#FFF5F5] text-[#C41920] text-xs font-extrabold tabular-nums-mono">
                            {Math.round(att.evaluation.weightedScorePct)}
                          </span>
                          <IconArrowRight className="w-4 h-4 text-[#94A3B8] group-hover:text-[#C41920] transition-colors" />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </section>
            </div>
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
