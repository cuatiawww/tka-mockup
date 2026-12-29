'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import {
  CognitiveBarChart,
  QuestionFormatDoughnutChart,
  RoleDistributionDoughnutChart,
  SubtopicMasteryBarChart,
} from '@/components/CMSCharts';
import { GarudaMascot } from '@/components/GarudaMascot';
import { LottieBadge } from '@/components/LottieBadge';
import { useTKA } from '@/components/TKAProvider';
import { IconPlus, IconUsers } from '@/components/Icons';
import { COGNITIVE_LABELS } from '@/lib/ai-engine';
import { labelJenjang } from '@/lib/formatters';
import type { CognitiveLevel } from '@/types/tka';

export default function CMSDashboardPage() {
  const { store, currentUser } = useTKA();
  const isSuperAdmin = currentUser?.role === 'super_admin';

  const stats = useMemo(() => {
    const superAdminCount = store.users.filter((u) => u.role === 'super_admin').length;
    const guruCount = store.users.filter((u) => u.role === 'guru').length;
    const muridCount = store.users.filter((u) => u.role === 'murid').length;
    const publishedExams = store.exams.filter((e) => e.status === 'published' && !e.isAdaptive).length;
    const classroomCount = store.classrooms?.length ?? 0;
    const activeVouchers = (store.vouchers ?? []).filter((v) => v.active).length;

    const subMap = new Map<
      string,
      { label: string; subjectName: string; count: number; sumRatio: number }
    >();
    const subjectNameMap = new Map(store.subjects.map((s) => [s.id, s.name]));
    const cogMap: Record<CognitiveLevel, { total: number; sum: number }> = {
      pemahaman: { total: 0, sum: 0 },
      aplikasi: { total: 0, sum: 0 },
      penalaran: { total: 0, sum: 0 },
    };

    for (const att of store.attempts) {
      for (const r of att.evaluation.questionResults) {
        const key = `${r.subjectId}::${r.subtopic}`;
        const cur = subMap.get(key) ?? {
          label: r.subtopic,
          subjectName: subjectNameMap.get(r.subjectId) ?? r.subjectId,
          count: 0,
          sumRatio: 0,
        };
        cur.count += 1;
        cur.sumRatio += r.scoreRatio;
        subMap.set(key, cur);

        cogMap[r.cognitiveLevel].total += 1;
        cogMap[r.cognitiveLevel].sum += r.scoreRatio;
      }
    }

    const subtopicChartItems = Array.from(subMap.values())
      .map((s) => ({
        label: s.label,
        subjectName: s.subjectName,
        count: s.count,
        avgPct: Math.round((s.sumRatio / s.count) * 100),
      }))
      .sort((a, b) => a.avgPct - b.avgPct)
      .slice(0, 7);

    const cognitiveItems = (['pemahaman', 'aplikasi', 'penalaran'] as CognitiveLevel[]).map(
      (lvl) => ({
        label: COGNITIVE_LABELS[lvl],
        total: cogMap[lvl].total,
        accuracyPct:
          cogMap[lvl].total > 0 ? Math.round((cogMap[lvl].sum / cogMap[lvl].total) * 100) : 0,
      })
    );

    const formatTotals = {
      pg: store.questions.filter((q) => q.format === 'pg').length,
      mcma: store.questions.filter((q) => q.format === 'pgk_mcma').length,
      kategori: store.questions.filter((q) => q.format === 'pgk_kategori').length,
    };

    const bankBySubject = store.subjects
      .map((subj) => {
        const qs = store.questions.filter((q) => q.subjectId === subj.id);
        return {
          id: subj.id,
          name: subj.name,
          jenjang: subj.jenjang[0],
          total: qs.length,
          pg: qs.filter((q) => q.format === 'pg').length,
          mcma: qs.filter((q) => q.format === 'pgk_mcma').length,
          kategori: qs.filter((q) => q.format === 'pgk_kategori').length,
        };
      })
      .filter((row) => row.total > 0);

    return {
      superAdminCount,
      guruCount,
      muridCount,
      publishedExams,
      classroomCount,
      activeVouchers,
      subtopicChartItems,
      cognitiveItems,
      formatTotals,
      bankBySubject,
    };
  }, [store]);

  const firstName =
    currentUser?.name.replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] ?? 'Admin';

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6">
        {/* Compact Visual Header */}
        <section className="tka-card tka-hero-surface border-[#FECACA] p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="hidden sm:block shrink-0">
                <GarudaMascot size="sm" showBadge={false} />
              </div>
              <div>
                <p className="text-xs font-extrabold text-[#B91C1C] uppercase tracking-wider">
                  {isSuperAdmin ? 'Dashboard Super Admin' : 'Dashboard Analitik Guru'}
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] mt-0.5">
                  Halo, {firstName}!
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              {isSuperAdmin && (
                <Link
                  href="/cms/pengguna"
                  className="tka-btn min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs sm:text-sm font-bold"
                >
                  <IconUsers className="w-4 h-4" />
                  <span>Kelola Akun &amp; Guru</span>
                </Link>
              )}
              <Link
                href="/cms/bank-soal?new=1"
                className="tka-btn min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold"
              >
                <IconPlus className="w-4 h-4" />
                <span>Input Soal</span>
              </Link>
            </div>
          </div>
        </section>

        {/* 4 KPI Summary Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          <Link
            href="/cms/bank-soal"
            className="tka-card tka-card-interactive p-4 sm:p-5 flex items-center gap-3.5 group"
          >
            <LottieBadge name="books" className="w-11 h-11" />
            <div className="min-w-0">
              <p className="text-2xl font-extrabold text-[#B91C1C] tabular-nums-mono">
                {store.questions.length}
              </p>
              <p className="text-xs font-bold text-[#0F172A] group-hover:text-[#B91C1C] truncate">
                Bank Soal
              </p>
            </div>
          </Link>

          <Link
            href="/cms/paket-ujian"
            className="tka-card tka-card-interactive p-4 sm:p-5 flex items-center gap-3.5 group"
          >
            <LottieBadge name="laptop" className="w-11 h-11" />
            <div className="min-w-0">
              <p className="text-2xl font-extrabold text-[#D97706] tabular-nums-mono">
                {stats.publishedExams}
              </p>
              <p className="text-xs font-bold text-[#0F172A] group-hover:text-[#B91C1C] truncate">
                Paket Try Out
              </p>
            </div>
          </Link>

          <Link
            href="/cms/siswa"
            className="tka-card tka-card-interactive p-4 sm:p-5 flex items-center gap-3.5 group"
          >
            <LottieBadge name="grad-cap" className="w-11 h-11" />
            <div className="min-w-0">
              <p className="text-2xl font-extrabold text-[#0F766E] tabular-nums-mono">
                {stats.muridCount}
              </p>
              <p className="text-xs font-bold text-[#0F172A] group-hover:text-[#B91C1C] truncate">
                Siswa ({store.attempts.length} sesi)
              </p>
            </div>
          </Link>

          {isSuperAdmin ? (
            <Link
              href="/cms/kelas"
              className="tka-card tka-card-interactive p-4 sm:p-5 flex items-center gap-3.5 group"
            >
              <LottieBadge name="trophy" className="w-11 h-11" />
              <div className="min-w-0">
                <p className="text-2xl font-extrabold text-[#0F172A] tabular-nums-mono">
                  {stats.classroomCount}
                </p>
                <p className="text-xs font-bold text-[#0F172A] group-hover:text-[#B91C1C] truncate">
                  Kelas • {stats.activeVouchers} Voucher
                </p>
              </div>
            </Link>
          ) : (
            <Link
              href="/cms/siswa"
              className="tka-card tka-card-interactive p-4 sm:p-5 flex items-center gap-3.5 group"
            >
              <LottieBadge name="direct-hit" className="w-11 h-11" />
              <div className="min-w-0">
                <p className="text-2xl font-extrabold text-[#B91C1C] tabular-nums-mono">
                  {stats.subtopicChartItems.filter((s) => s.avgPct < 55).length}
                </p>
                <p className="text-xs font-bold text-[#0F172A] group-hover:text-[#B91C1C] truncate">
                  Subtopik Remediasi
                </p>
              </div>
            </Link>
          )}
        </section>

        {/* Super Admin Quick Management Shortcuts */}
        {isSuperAdmin && (
          <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
            {[
              {
                href: '/cms/pengguna?role=guru',
                title: 'Manajemen Guru',
                sub: `${stats.guruCount} akun pengajar aktif`,
                badge: 'Staff',
              },
              {
                href: '/cms/pengguna?role=murid',
                title: 'Manajemen Akun Siswa',
                sub: `${stats.muridCount} peserta terdaftar`,
                badge: 'Peserta',
              },
              {
                href: '/cms/kelas',
                title: 'Manajemen Kelas & Mapel',
                sub: `${stats.classroomCount} rombel • ${store.subjects.length} mapel`,
                badge: 'Master',
              },
              {
                href: '/cms/kelas?tab=vouchers',
                title: 'Manajemen Voucher',
                sub: `${stats.activeVouchers} kode aktif`,
                badge: 'Akses',
              },
            ].map((item) => (
              <Link
                key={item.title}
                href={item.href}
                className="tka-card tka-card-interactive p-4 flex items-center justify-between gap-3 group"
              >
                <div className="min-w-0">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C]">
                    {item.badge}
                  </span>
                  <p className="text-sm font-extrabold text-[#0F172A] group-hover:text-[#B91C1C] mt-1.5 truncate">
                    {item.title}
                  </p>
                  <p className="text-xs text-[#64748B] truncate">{item.sub}</p>
                </div>
                <span className="text-sm font-extrabold text-[#94A3B8] group-hover:text-[#B91C1C] shrink-0">
                  →
                </span>
              </Link>
            ))}
          </section>
        )}

        {/* Interactive Chart.js Analytics Row */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Chart 1: Subtopic Mastery Bar Chart */}
          <div className="xl:col-span-7 tka-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  Grafik Penguasaan Subtopik Siswa
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  Merah (&lt;55% Remediasi) • Kuning (55–74%) • Hijau (≥75% Dikuasai)
                </p>
              </div>
              <Link href="/cms/siswa" className="text-xs font-bold text-[#B91C1C] hover:underline shrink-0">
                Detail Siswa →
              </Link>
            </div>
            <SubtopicMasteryBarChart items={stats.subtopicChartItems} />
          </div>

          {/* Chart 2: Cognitive Level Accuracy (Guru) or Role Distribution (Super Admin) */}
          <div className="xl:col-span-5 tka-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  {isSuperAdmin ? 'Distribusi Akun Sistem' : 'Akurasi Level Kognitif'}
                </h2>
                <p className="text-[11px] text-[#64748B]">
                  {isSuperAdmin
                    ? `Total ${store.users.length} akun terdaftar`
                    : 'Pemahaman, Aplikasi & Penalaran (HOTS)'}
                </p>
              </div>
              <Link
                href={isSuperAdmin ? '/cms/pengguna' : '/cms/siswa'}
                className="text-xs font-bold text-[#B91C1C] hover:underline shrink-0"
              >
                Kelola →
              </Link>
            </div>
            {isSuperAdmin ? (
              <RoleDistributionDoughnutChart
                superAdmins={stats.superAdminCount}
                teachers={stats.guruCount}
                students={stats.muridCount}
              />
            ) : (
              <CognitiveBarChart items={stats.cognitiveItems} />
            )}
          </div>
        </section>

        {/* Second Analytics Row: Question Format Doughnut + Subject Bank Matrix */}
        <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <div className="xl:col-span-4 tka-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
              <h2 className="text-base font-extrabold text-[#0F172A]">Format Bank Soal</h2>
              <Link href="/cms/bank-soal" className="text-xs font-bold text-[#B91C1C] hover:underline">
                Matriks →
              </Link>
            </div>
            <QuestionFormatDoughnutChart
              pg={stats.formatTotals.pg}
              mcma={stats.formatTotals.mcma}
              kategori={stats.formatTotals.kategori}
            />
          </div>

          <div className="xl:col-span-8 tka-card p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#F1F5F9] pb-3">
              <h2 className="text-base font-extrabold text-[#0F172A]">
                {isSuperAdmin ? 'Akurasi Kognitif & Sebaran Mapel' : 'Sebaran Bank Soal per Mapel'}
              </h2>
              <Link href="/cms/bank-soal" className="text-xs font-bold text-[#B91C1C] hover:underline">
                Kelola Bank Soal →
              </Link>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#64748B]">
                    <th className="py-2.5 pr-4 font-extrabold">Mapel</th>
                    <th className="py-2.5 pr-4 font-extrabold">Jenjang</th>
                    <th className="py-2.5 pr-4 font-extrabold text-right">PG</th>
                    <th className="py-2.5 pr-4 font-extrabold text-right">Multi</th>
                    <th className="py-2.5 pr-4 font-extrabold text-right">B/S</th>
                    <th className="py-2.5 font-extrabold text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-xs sm:text-sm">
                  {stats.bankBySubject.map((row) => (
                    <tr key={row.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-2.5 pr-4 font-bold text-[#0F172A]">{row.name}</td>
                      <td className="py-2.5 pr-4 text-[#64748B]">{labelJenjang(row.jenjang)}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums-mono">{row.pg}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums-mono">{row.mcma}</td>
                      <td className="py-2.5 pr-4 text-right tabular-nums-mono">{row.kategori}</td>
                      <td className="py-2.5 text-right font-extrabold tabular-nums-mono text-[#0F172A]">
                        {row.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
