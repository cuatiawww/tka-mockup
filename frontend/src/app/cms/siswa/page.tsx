'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { PaginationBar } from '@/components/PaginationBar';
import { useTKA } from '@/components/TKAProvider';
import { labelJenjang, tkaCategoryTone } from '@/lib/formatters';
import type { Jenjang, TKACategory } from '@/types/tka';

export default function CMSSiswaMatrixPage() {
  const { store, getStudentProfile } = useTKA();

  const [query, setQuery] = useState('');
  const [jenjangFilter, setJenjangFilter] = useState<'all' | Jenjang>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'done' | 'none' | TKACategory>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const studentRows = useMemo(() => {
    return store.users
      .filter((u) => u.role === 'murid')
      .map((student) => {
        const profile = getStudentProfile(student.id);
        return { student, profile };
      });
  }, [getStudentProfile, store.users]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return studentRows.filter(({ student, profile }) => {
      if (jenjangFilter !== 'all' && student.jenjang !== jenjangFilter) return false;
      if (statusFilter === 'done' && !profile) return false;
      if (statusFilter === 'none' && profile) return false;
      if (
        statusFilter !== 'all' &&
        statusFilter !== 'done' &&
        statusFilter !== 'none' &&
        profile?.tkaCategory !== statusFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${student.name} ${student.email} ${student.nisn ?? ''} ${student.kelas ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jenjangFilter, query, statusFilter, studentRows]);

  const summary = useMemo(() => {
    const withProfile = studentRows.filter((r) => Boolean(r.profile));
    const avgScore =
      withProfile.length > 0
        ? Math.round(
            withProfile.reduce((acc, r) => acc + (r.profile?.overallScore ?? 0), 0) /
              withProfile.length
          )
        : 0;
    const needRemediation = withProfile.filter(
      (r) => (r.profile?.weakestSubtopics.length ?? 0) > 0
    ).length;
    return {
      total: studentRows.length,
      tested: withProfile.length,
      avgScore,
      needRemediation,
    };
  }, [studentRows]);

  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredRows.length / pageSize)));
  const paginatedRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Matriks Analitik Siswa
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
              Klik <strong>Lihat Analitik</strong> pada baris siswa untuk membuka rapor diagnostik AI lengkapnya.
            </p>
          </div>
          <Link
            href="/cms/panduan"
            className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-full bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-xs font-bold text-[#0F172A] self-start sm:self-auto"
          >
            Panduan Membaca Analitik
          </Link>
        </div>

        {/* 4 Clear KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="tka-card px-4 py-4">
            <p className="text-xs font-bold text-[#64748B]">Total Siswa</p>
            <p className="text-2xl font-extrabold text-[#0F172A] tabular-nums-mono mt-1">
              {summary.total}
            </p>
          </div>
          <div className="tka-card px-4 py-4">
            <p className="text-xs font-bold text-[#0F766E]">Sudah Try Out</p>
            <p className="text-2xl font-extrabold text-[#0F766E] tabular-nums-mono mt-1">
              {summary.tested}
            </p>
          </div>
          <div className="tka-card px-4 py-4">
            <p className="text-xs font-bold text-[#1D4ED8]">Rata-Rata Skor AI</p>
            <p className="text-2xl font-extrabold text-[#1D4ED8] tabular-nums-mono mt-1">
              {summary.avgScore}/100
            </p>
          </div>
          <div className="tka-card px-4 py-4">
            <p className="text-xs font-bold text-[#B91C1C]">Perlu Remediasi</p>
            <p className="text-2xl font-extrabold text-[#B91C1C] tabular-nums-mono mt-1">
              {summary.needRemediation}
            </p>
          </div>
        </div>

        {/* Senior-Friendly Filter Bar */}
        <div className="tka-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2">
            <label htmlFor="stu-search" className="block text-xs font-bold text-[#0F172A] mb-1">
              Cari Nama, NISN, Kelas, atau Email
            </label>
            <input
              id="stu-search"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Ketik nama siswa atau kelas..."
              className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
            />
          </div>
          <div>
            <label htmlFor="stu-jenjang" className="block text-xs font-bold text-[#0F172A] mb-1">
              Jenjang
            </label>
            <select
              id="stu-jenjang"
              value={jenjangFilter}
              onChange={(e) => {
                setJenjangFilter(e.target.value as 'all' | Jenjang);
                setPage(1);
              }}
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
            >
              <option value="all">Semua Jenjang</option>
              <option value="SMA_SMK">SMA / SMK</option>
              <option value="SMP">SMP / MTs</option>
              <option value="SD">SD / MI</option>
            </select>
          </div>
          <div>
            <label htmlFor="stu-status" className="block text-xs font-bold text-[#0F172A] mb-1">
              Status / Predikat
            </label>
            <select
              id="stu-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'all' | 'done' | 'none' | TKACategory);
                setPage(1);
              }}
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
            >
              <option value="all">Semua Status</option>
              <option value="done">Sudah Pernah Try Out</option>
              <option value="none">Belum Try Out</option>
              <option value="Istimewa">Predikat: Istimewa</option>
              <option value="Baik">Predikat: Baik</option>
              <option value="Memadai">Predikat: Memadai</option>
              <option value="Kurang">Predikat: Kurang</option>
            </select>
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <div className="tka-card p-10 text-center space-y-3">
            <p className="text-base font-extrabold text-[#0F172A]">
              Tidak ada siswa yang sesuai filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setJenjangFilter('all');
                setStatusFilter('all');
                setPage(1);
              }}
              className="min-h-[40px] px-5 py-2 rounded-full border border-[#0F172A] text-xs font-bold text-[#0F172A] bg-white cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <>
            {/* Mobile Compact Cards (< md) */}
            <div className="md:hidden space-y-3">
              {paginatedRows.map(({ student, profile }) => (
                <div key={student.id} className="tka-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0F172A] truncate">
                        {student.name.replace(/\(.*?\)/g, '').trim()}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {labelJenjang(student.jenjang)} {student.kelas ? `• ${student.kelas}` : ''}
                      </p>
                    </div>
                    {profile ? (
                      <span
                        className={`shrink-0 px-2.5 py-0.5 text-xs font-bold tabular-nums-mono ${tkaCategoryTone(
                          profile.tkaCategory
                        )}`}
                      >
                        {profile.overallScore} ({profile.tkaCategory})
                      </span>
                    ) : (
                      <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-xs font-bold text-[#64748B]">
                        Belum Ujian
                      </span>
                    )}
                  </div>
                  {profile?.weakestSubtopics[0] && (
                    <p className="text-xs text-[#B91C1C] font-semibold">
                      Fokus: {profile.weakestSubtopics[0].subtopic} ({profile.weakestSubtopics[0].masteryIndex}%)
                    </p>
                  )}
                  <Link
                    href={`/cms/siswa/${student.id}`}
                    className="tka-btn w-full min-h-[42px] rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold inline-flex items-center justify-center"
                  >
                    Lihat Analitik Siswa →
                  </Link>
                </div>
              ))}
            </div>

            {/* Desktop Senior-Friendly Matrix Table (md+) */}
            <div className="hidden md:block tka-card overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs uppercase tracking-wider text-[#475569]">
                    <th className="py-4 px-5 font-extrabold">Nama Siswa &amp; NISN</th>
                    <th className="py-4 px-4 font-extrabold">Jenjang &amp; Kelas</th>
                    <th className="py-4 px-4 font-extrabold text-center">Sesi</th>
                    <th className="py-4 px-4 font-extrabold">Skor AI &amp; Predikat</th>
                    <th className="py-4 px-4 font-extrabold">Prioritas Remediasi</th>
                    <th className="py-4 px-5 font-extrabold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {paginatedRows.map(({ student, profile }) => (
                    <tr key={student.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-4 px-5">
                        <p className="font-extrabold text-[#0F172A] text-sm">
                          {student.name.replace(/\(.*?\)/g, '').trim()}
                        </p>
                        <p className="text-xs text-[#64748B] tabular-nums-mono mt-0.5">
                          {student.nisn ? `NISN ${student.nisn}` : student.email}
                        </p>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#0F172A]">
                          {labelJenjang(student.jenjang)}
                        </span>
                        {student.kelas && (
                          <span className="ml-2 text-xs font-semibold text-[#475569]">
                            {student.kelas}
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-4 text-center font-extrabold tabular-nums-mono text-[#0F172A]">
                        {profile?.totalAttempts ?? 0}
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        {profile ? (
                          <div className="flex items-center gap-2">
                            <span className="text-base font-extrabold tabular-nums-mono text-[#0F172A]">
                              {profile.overallScore}
                            </span>
                            <span className={`px-2.5 py-0.5 text-xs font-bold ${tkaCategoryTone(profile.tkaCategory)}`}>
                              {profile.tkaCategory}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#64748B]">
                            Belum Try Out
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        {profile?.weakestSubtopics[0] ? (
                          <div>
                            <p className="text-xs font-extrabold text-[#B91C1C]">
                              {profile.weakestSubtopics[0].subtopic}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              Penguasaan {profile.weakestSubtopics[0].masteryIndex}%
                            </p>
                          </div>
                        ) : profile ? (
                          <span className="text-xs font-bold text-[#0F766E]">Semua Dikuasai</span>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <Link
                          href={`/cms/siswa/${student.id}`}
                          className="tka-btn min-h-[38px] inline-flex items-center px-4 py-1.5 rounded-full bg-[#FEF2F2] hover:bg-[#B91C1C] text-[#B91C1C] hover:text-white border border-[#FECACA] text-xs font-bold"
                        >
                          Lihat Analitik →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <PaginationBar
              totalItems={filteredRows.length}
              page={safePage}
              pageSize={pageSize}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel="siswa"
            />
          </>
        )}
      </div>
    </AppShell>
  );
}
