'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { CognitiveBarChart, SubtopicMasteryBarChart } from '@/components/CMSCharts';
import { LottieBadge } from '@/components/LottieBadge';
import { useTKA } from '@/components/TKAProvider';
import { IconAlert, IconBook, IconChart, IconCheck, IconClipboard, IconTarget } from '@/components/Icons';
import {
  formatDateTimeID,
  formatDuration,
  labelJenjang,
  labelMasteryStatus,
  masteryStatusTone,
  subjectChipTone,
  tkaCategoryTone,
} from '@/lib/formatters';
import type { StudentAIProfile, UserAccount } from '@/types/tka';

type DetailTab = 'grafik' | 'kompetensi' | 'paket';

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

function CMSSiswaDetailContent() {
  const params = useParams<{ studentId: string }>();
  const studentId = params?.studentId ?? '';
  const { store, getStudentProfile } = useTKA();
  const [activeTab, setActiveTab] = useState<DetailTab>('grafik');

  const student = useMemo(
    () => store.users.find((u) => u.id === studentId && u.role === 'murid') ?? null,
    [store.users, studentId]
  );

  const profile = useMemo(() => {
    if (!student) return null;
    return getStudentProfile(student.id);
  }, [getStudentProfile, student]);

  const subjectMap = useMemo(
    () => new Map(store.subjects.map((s) => [s.id, s.name])),
    [store.subjects]
  );

  const matchedClassroom = useMemo(() => {
    if (!student?.kelas) return null;
    return (
      (store.classrooms ?? []).find(
        (c) => c.name.toLowerCase() === student.kelas?.toLowerCase()
      ) ?? null
    );
  }, [store.classrooms, student]);

  const waliKelasName = useMemo(() => {
    if (!matchedClassroom?.teacherId) return 'Belum ditetapkan';
    const t = store.users.find((u) => u.id === matchedClassroom.teacherId);
    return t ? t.name.replace(/\(.*?\)/g, '').trim() : 'Belum ditetapkan';
  }, [matchedClassroom, store.users]);

  const studentAttempts = useMemo(() => {
    if (!student) return [];
    return store.attempts
      .filter((a) => a.userId === student.id)
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }, [store.attempts, student]);

  // Packages taken + personal adaptive packages + published packages matching student's jenjang
  const studentPackages = useMemo(() => {
    if (!student) return { taken: [], adaptive: [], availableCount: 0 };
    const takenIds = Array.from(new Set(studentAttempts.map((a) => a.examId)));
    const taken = takenIds.map((examId) => {
      const pkg = store.exams.find((e) => e.id === examId);
      const latestAtt = studentAttempts.find((a) => a.examId === examId);
      return {
        id: examId,
        title: pkg?.title ?? latestAtt?.examTitle ?? examId,
        isAdaptive: Boolean(pkg?.isAdaptive ?? latestAtt?.isAdaptive),
        attemptsCount: studentAttempts.filter((a) => a.examId === examId).length,
        latestScore: latestAtt?.evaluation.weightedScorePct ?? 0,
        latestCategory: latestAtt?.evaluation.tkaCategory ?? 'Kurang',
      };
    });
    const adaptive = store.exams.filter(
      (e) => e.isAdaptive && e.targetUserId === student.id
    );
    const availableCount = store.exams.filter(
      (e) => e.status === 'published' && !e.isAdaptive && e.jenjang === (student.jenjang ?? 'SMA_SMK')
    ).length;
    return { taken, adaptive, availableCount };
  }, [store.exams, student, studentAttempts]);

  if (!student) {
    return (
      <AppShell allowedRoles={['super_admin', 'guru']}>
        <div className="tka-card p-10 text-center space-y-4">
          <h1 className="text-lg font-extrabold text-[#0F172A]">Data Siswa Tidak Ditemukan</h1>
          <Link
            href="/cms/siswa"
            className="tka-btn min-h-[42px] inline-flex items-center px-5 py-2 rounded-full bg-[#B91C1C] text-white text-sm font-bold"
          >
            ← Kembali ke Matriks Siswa
          </Link>
        </div>
      </AppShell>
    );
  }

  const cleanName = student.name.replace(/\(.*?\)/g, '').trim();
  const characterAsset =
    student.jenjang === 'SD'
      ? '/assets/characters/student-sd.svg'
      : student.jenjang === 'SMP'
      ? '/assets/characters/student-smp.svg'
      : '/assets/characters/student-sma.svg';

  const schoolName =
    matchedClassroom?.schoolName ??
    (student.jenjang === 'SD'
      ? 'SD Garuda Cerdas'
      : student.jenjang === 'SMP'
      ? 'SMP Garuda Cerdas'
      : 'SMA Garuda Nusantara');

  const recommendation = profile ? getJenjangRecommendation(student, profile) : null;

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6">
        {/* Top Breadcrumb Action */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/cms/siswa"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#B91C1C] hover:underline"
          >
            <span>←</span>
            <span>Kembali ke Matriks Analitik Siswa</span>
          </Link>
          <span className="text-xs text-[#64748B] tabular-nums-mono">
            Terdaftar: {formatDateTimeID(student.createdAt)}
          </span>
        </div>

        {/* ================================================================
            SECTION 1: KARTU PROFILING, ASAL SEKOLAH, TINGKAT & PAKET PILIHAN
           ================================================================ */}
        <section className="tka-card overflow-hidden">
          {/* Upper Profiling Banner */}
          <div className="tka-hero-surface border-b border-[#FEE2E2] p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-16 h-20 sm:w-20 sm:h-24 rounded-2xl bg-white border border-[#FECACA] shadow-xs flex items-center justify-center shrink-0 overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={characterAsset}
                    alt={`Karakter siswa ${labelJenjang(student.jenjang)}`}
                    className="w-14 h-18 sm:w-16 sm:h-20 object-contain"
                  />
                </div>
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#B91C1C] text-white">
                      {labelJenjang(student.jenjang)}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                        student.active
                          ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                          : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                      }`}
                    >
                      {student.active ? 'Akun Aktif' : 'Nonaktif'}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                      Akses: Pilot / Voucher
                    </span>
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] truncate">
                    {cleanName}
                  </h1>
                  <p className="text-xs sm:text-sm text-[#475569] tabular-nums-mono truncate">
                    {student.email}
                  </p>
                </div>
              </div>

              {/* Single Unified Readiness Score Box (no duplicate card below!) */}
              <div className="flex items-center gap-3 shrink-0">
                {profile ? (
                  <div className="rounded-2xl bg-white border border-[#FECACA] px-5 py-3.5 shadow-xs flex items-center gap-4">
                    <div>
                      <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                        Skor Kesiapan AI
                      </p>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-3xl font-extrabold text-[#B91C1C] tabular-nums-mono">
                          {profile.overallScore}
                        </span>
                        <span className="text-xs font-bold text-[#64748B]">/ 100</span>
                        <span className={`px-2.5 py-0.5 text-xs font-bold ${tkaCategoryTone(profile.tkaCategory)}`}>
                          {profile.tkaCategory}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#64748B] tabular-nums-mono mt-0.5">
                        {profile.totalAttempts} sesi • {profile.totalQuestionsAnswered} butir soal
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-white border border-[#E2E8F0] px-5 py-3.5 text-center">
                    <p className="text-xs font-extrabold text-[#64748B]">Belum Ada Sesi Try Out</p>
                    <p className="text-[11px] text-[#94A3B8] mt-0.5">Menunggu tes pertama</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Structured Biodata & Academic Info Grid */}
          <div className="p-5 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-b border-[#F1F5F9]">
            <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3">
              <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                Asal Sekolah
              </p>
              <p className="text-sm font-extrabold text-[#0F172A] mt-1">{schoolName}</p>
            </div>
            <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3">
              <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                Tingkat / Jenjang
              </p>
              <p className="text-sm font-extrabold text-[#0F172A] mt-1">
                {labelJenjang(student.jenjang)}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3">
              <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                Kelas &amp; Wali Kelas
              </p>
              <p className="text-sm font-extrabold text-[#0F172A] mt-1">
                {student.kelas ?? 'Belum diatur'}
              </p>
              <p className="text-[11px] text-[#64748B] truncate">{waliKelasName}</p>
            </div>
            <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] px-4 py-3">
              <p className="text-[11px] font-bold text-[#64748B] uppercase tracking-wider">
                NISN / Nomor Peserta
              </p>
              <p className="text-sm font-extrabold text-[#0F172A] tabular-nums-mono mt-1">
                {student.nisn ?? 'Belum diisi'}
              </p>
            </div>
          </div>

          {/* Chosen Subjects & Selected/Taken Exam Packages Strip */}
          <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5 bg-white">
            <div className="lg:col-span-5 space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">
                Mata Pelajaran Pilihan Siswa
              </p>
              {student.chosenSubjectIds && student.chosenSubjectIds.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {student.chosenSubjectIds.map((sid) => (
                    <span
                      key={sid}
                      className={`px-3 py-1 rounded-full text-xs font-bold ${subjectChipTone(sid)}`}
                    >
                      {subjectMap.get(sid) ?? sid}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#64748B]">
                  {student.jenjang === 'SMA_SMK'
                    ? 'Belum memilih mata pelajaran pilihan.'
                    : 'Mengikuti paket mata pelajaran wajib sesuai ketentuan TKA.'}
                </p>
              )}
            </div>

            <div className="lg:col-span-7 space-y-2 lg:border-l lg:border-[#F1F5F9] lg:pl-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">
                  Paket Try Out yang Diikuti ({studentPackages.taken.length} dari{' '}
                  {studentPackages.availableCount} paket jenjang)
                </p>
                {studentPackages.taken.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('paket')}
                    className="text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
                  >
                    Lihat Riwayat →
                  </button>
                )}
              </div>

              {studentPackages.taken.length === 0 ? (
                <p className="text-xs text-[#64748B]">
                  Siswa belum mengerjakan paket try out apapun.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {studentPackages.taken.map((pkg) => (
                    <span
                      key={pkg.id}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-bold text-[#0F172A]"
                    >
                      <span className="truncate max-w-[260px]">{pkg.title}</span>
                      <span className={`px-2 py-0.5 text-[10px] font-extrabold ${tkaCategoryTone(pkg.latestCategory)}`}>
                        {pkg.latestScore}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* ================================================================
            SECTION 2: TABBED ANALYTICS WORKSPACE
           ================================================================ */}
        {!profile ? (
          <div className="tka-card p-10 text-center flex flex-col items-center gap-3">
            <LottieBadge name="direct-hit" className="w-16 h-16" />
            <h2 className="text-lg font-extrabold text-[#0F172A]">
              Analitik AI Belum Terbentuk
            </h2>
            <p className="text-sm text-[#475569] max-w-md">
              Grafik penguasaan subtopik, level kognitif, dan rekomendasi jurusan akan otomatis muncul setelah {cleanName} menyelesaikan minimal 1 paket try out.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Clean 3-Tab Switcher */}
            <div
              role="tablist"
              aria-label="Detail analitik siswa"
              className="bg-white border border-[#E2E8F0] rounded-2xl p-1.5 grid grid-cols-3 gap-1.5 shadow-xs"
            >
              {(
                [
                  { id: 'grafik' as const, label: 'Grafik & Rekomendasi', icon: <IconChart className="w-4 h-4" /> },
                  {
                    id: 'kompetensi' as const,
                    label: `Peta Kompetensi (${profile.subtopicDiagnostics.length})`,
                    icon: <IconTarget className="w-4 h-4" />,
                  },
                  {
                    id: 'paket' as const,
                    label: `Riwayat Paket (${studentAttempts.length})`,
                    icon: <IconClipboard className="w-4 h-4" />,
                  },
                ]
              ).map((tab) => {
                const selected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setActiveTab(tab.id)}
                    className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#0F172A] text-white shadow-xs'
                        : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    }`}
                  >
                    {tab.icon}
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: GRAFIK CHART.JS + RINGKASAN & REKOMENDASI */}
            {activeTab === 'grafik' && (
              <div role="tabpanel" className="tka-enter space-y-5">
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                  <div className="xl:col-span-7 tka-card p-5 sm:p-6 space-y-3">
                    <div className="border-b border-[#F1F5F9] pb-2.5">
                      <h2 className="text-base font-extrabold text-[#0F172A]">
                        Grafik Penguasaan Subtopik
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Merah (&lt;55% Remediasi) • Kuning (55–74%) • Hijau (≥75% Dikuasai)
                      </p>
                    </div>
                    <SubtopicMasteryBarChart
                      items={profile.subtopicDiagnostics.slice(0, 7).map((s) => ({
                        label: s.subtopic,
                        subjectName: s.subjectName,
                        avgPct: s.masteryIndex,
                        count: s.totalQuestions,
                      }))}
                    />
                  </div>

                  <div className="xl:col-span-5 tka-card p-5 sm:p-6 space-y-3">
                    <div className="border-b border-[#F1F5F9] pb-2.5">
                      <h2 className="text-base font-extrabold text-[#0F172A]">
                        Akurasi Level Kognitif
                      </h2>
                      <p className="text-xs text-[#64748B]">
                        Pemahaman, Aplikasi &amp; Penalaran (HOTS)
                      </p>
                    </div>
                    <CognitiveBarChart
                      items={profile.cognitiveBreakdown.map((c) => ({
                        label: c.label,
                        accuracyPct: c.accuracyPct,
                        total: c.totalQuestions,
                      }))}
                    />
                  </div>
                </div>

                {/* Recommendation & Teacher Action Plan */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {recommendation && (
                    <div className="lg:col-span-6 tka-card p-5 sm:p-6 space-y-3 bg-[#FFFBEB]/50 border-[#FDE68A]">
                      <div className="flex items-center gap-2.5">
                        <LottieBadge name="rocket" className="w-9 h-9" />
                        <h3 className="text-base font-extrabold text-[#0F172A]">
                          {recommendation.title}
                        </h3>
                      </div>
                      <p className="text-sm text-[#334155] leading-relaxed">
                        {recommendation.detail}
                      </p>
                      <p className="text-xs text-[#64748B] leading-relaxed pt-2 border-t border-[#FDE68A]">
                        {profile.narrativeSummary}
                      </p>
                    </div>
                  )}

                  <div className="lg:col-span-6 tka-card p-5 sm:p-6 space-y-3">
                    <div className="flex items-center gap-2">
                      <IconBook className="w-4 h-4 text-[#B91C1C]" />
                      <h3 className="text-base font-extrabold text-[#0F172A]">
                        Rekomendasi Bimbingan Guru
                      </h3>
                    </div>
                    <ul className="space-y-2.5 text-sm text-[#334155]">
                      {profile.actionPlan.map((step, i) => (
                        <li key={i} className="flex items-start gap-2.5">
                          <span className="mt-0.5 text-[#B91C1C] shrink-0">
                            {profile.weakestSubtopics.length > 0 ? (
                              <IconAlert className="w-4 h-4" />
                            ) : (
                              <IconCheck className="w-4 h-4 text-[#0F766E]" />
                            )}
                          </span>
                          <span className="leading-relaxed">{step}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: PETA KOMPETENSI & MAPEL */}
            {activeTab === 'kompetensi' && (
              <div role="tabpanel" className="tka-enter grid grid-cols-1 lg:grid-cols-12 gap-5">
                <section className="lg:col-span-7 tka-card p-5 sm:p-6 space-y-4">
                  <h2 className="text-base font-extrabold text-[#0F172A] border-b border-[#F1F5F9] pb-3">
                    Detail Penguasaan Subtopik (Terlemah ke Terkuat)
                  </h2>
                  <div className="space-y-4">
                    {profile.subtopicDiagnostics.map((sub) => {
                      const tone = masteryStatusTone(sub.status);
                      return (
                        <div key={`${sub.subjectId}-${sub.subtopic}`} className="space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-[#0F172A]">{sub.subtopic}</p>
                              <p className="text-xs text-[#64748B]">
                                {sub.subjectName} • {sub.totalQuestions} soal • rata-rata {sub.avgTimeSeconds} dtk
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
                          <div className="w-full h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${tone.bar}`}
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
                    <h2 className="text-base font-extrabold text-[#0F172A] border-b border-[#F1F5F9] pb-3">
                      Skor per Mata Pelajaran
                    </h2>
                    <div className="space-y-3">
                      {profile.subjectBreakdown.map((subj) => (
                        <div
                          key={subj.subjectId}
                          className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#F1F5F9] last:border-b-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#0F172A] truncate">
                              {subj.subjectName}
                            </p>
                            <p className="text-xs text-[#64748B]">{subj.totalQuestions} soal</p>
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

                  <section className="tka-card p-5 sm:p-6 space-y-3">
                    <h2 className="text-base font-extrabold text-[#0F172A] border-b border-[#F1F5F9] pb-3">
                      Akurasi per Format Soal
                    </h2>
                    <div className="space-y-2">
                      {profile.formatBreakdown.map((fmt) => (
                        <div
                          key={fmt.format}
                          className="flex items-center justify-between rounded-xl bg-[#F8FAFC] px-3.5 py-2.5 text-xs sm:text-sm"
                        >
                          <span className="font-bold text-[#0F172A]">
                            {fmt.label} ({fmt.totalQuestions})
                          </span>
                          <span className="font-extrabold tabular-nums-mono text-[#B91C1C]">
                            {fmt.accuracyPct}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            )}

            {/* TAB 3: RIWAYAT PAKET TRY OUT */}
            {activeTab === 'paket' && (
              <section role="tabpanel" className="tka-enter tka-card overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs uppercase tracking-wider text-[#475569]">
                      <th className="py-4 px-5 font-extrabold">Paket Try Out</th>
                      <th className="py-4 px-4 font-extrabold">Tanggal Selesai</th>
                      <th className="py-4 px-4 font-extrabold">Durasi</th>
                      <th className="py-4 px-4 font-extrabold text-right">Benar</th>
                      <th className="py-4 px-5 font-extrabold text-right">Skor &amp; Predikat</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {studentAttempts.map((att) => (
                      <tr key={att.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-4 px-5">
                          <p className="font-extrabold text-[#0F172A]">{att.examTitle}</p>
                          {att.isAdaptive && (
                            <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                              Latihan Adaptif AI
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-4 text-xs text-[#64748B] tabular-nums-mono whitespace-nowrap">
                          {formatDateTimeID(att.submittedAt)}
                        </td>
                        <td className="py-4 px-4 text-xs text-[#64748B] tabular-nums-mono whitespace-nowrap">
                          {formatDuration(att.durationUsedSeconds)}
                        </td>
                        <td className="py-4 px-4 text-right font-extrabold tabular-nums-mono text-[#0F172A]">
                          {att.evaluation.fullyCorrectCount}/{att.evaluation.totalQuestions}
                        </td>
                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          <span className={`px-3 py-0.5 text-xs font-bold ${tkaCategoryTone(att.evaluation.tkaCategory)}`}>
                            {att.evaluation.weightedScorePct} • {att.evaluation.tkaCategory}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function CMSSiswaDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] text-sm text-[#64748B]">
          Memuat profil dan analitik siswa...
        </div>
      }
    >
      <CMSSiswaDetailContent />
    </Suspense>
  );
}
