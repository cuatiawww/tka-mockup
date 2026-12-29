'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { PaginationBar } from '@/components/PaginationBar';
import { useTKA } from '@/components/TKAProvider';
import { IconEdit, IconPlus, IconTrash } from '@/components/Icons';
import { labelJenjang, subjectChipTone } from '@/lib/formatters';
import type { Jenjang } from '@/types/tka';

function PaketUjianMatrixContent() {
  const { store, saveExam, removeExam } = useTKA();
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      router.replace('/cms/paket-ujian/editor');
    }
  }, [router, searchParams]);

  const [searchQuery, setSearchQuery] = useState('');
  const [jenjangFilter, setJenjangFilter] = useState<'all' | Jenjang>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [notice, setNotice] = useState<string | null>(null);

  const subjectMap = useMemo(() => new Map(store.subjects.map((s) => [s.id, s])), [store.subjects]);

  const standardExams = store.exams.filter((e) => !e.isAdaptive);
  const adaptiveCount = store.exams.filter((e) => e.isAdaptive).length;
  const publishedCount = standardExams.filter((e) => e.status === 'published').length;
  const draftCount = standardExams.length - publishedCount;

  const filteredExams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return standardExams.filter((exam) => {
      if (jenjangFilter !== 'all' && exam.jenjang !== jenjangFilter) return false;
      if (statusFilter !== 'all' && exam.status !== statusFilter) return false;
      if (q) {
        const hay = `${exam.title} ${exam.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jenjangFilter, searchQuery, standardExams, statusFilter]);

  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredExams.length / pageSize)));
  const paginatedExams = filteredExams.slice((safePage - 1) * pageSize, safePage * pageSize);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Matriks Paket Ujian
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            {standardExams.length} paket standar • {adaptiveCount} paket adaptif AI
          </p>
        </div>

        <Link
          href="/cms/paket-ujian/editor"
          className="tka-btn min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold shrink-0"
        >
          <IconPlus className="w-4 h-4" />
          <span>Buat Paket Baru</span>
        </Link>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0F766E] px-4 py-3 text-sm font-bold"
        >
          {notice}
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="tka-card px-4 py-3.5">
          <p className="text-xs font-bold text-[#64748B]">Total Paket</p>
          <p className="text-2xl font-extrabold text-[#0F172A] tabular-nums-mono mt-0.5">
            {standardExams.length}
          </p>
        </div>
        <div className="tka-card px-4 py-3.5">
          <p className="text-xs font-bold text-[#0F766E]">Terbit di LMS</p>
          <p className="text-2xl font-extrabold text-[#0F766E] tabular-nums-mono mt-0.5">
            {publishedCount}
          </p>
        </div>
        <div className="tka-card px-4 py-3.5">
          <p className="text-xs font-bold text-[#B45309]">Draf</p>
          <p className="text-2xl font-extrabold text-[#B45309] tabular-nums-mono mt-0.5">
            {draftCount}
          </p>
        </div>
        <div className="tka-card px-4 py-3.5">
          <p className="text-xs font-bold text-[#B91C1C]">Adaptif AI</p>
          <p className="text-2xl font-extrabold text-[#B91C1C] tabular-nums-mono mt-0.5">
            {adaptiveCount}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="tka-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="lg:col-span-2">
          <label htmlFor="ex-search" className="block text-xs font-bold text-[#0F172A] mb-1">
            Cari Judul Paket
          </label>
          <input
            id="ex-search"
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Ketik judul paket ujian..."
            className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
          />
        </div>
        <div>
          <label htmlFor="ex-f-jenjang" className="block text-xs font-bold text-[#0F172A] mb-1">
            Jenjang
          </label>
          <select
            id="ex-f-jenjang"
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
          <label htmlFor="ex-f-status" className="block text-xs font-bold text-[#0F172A] mb-1">
            Status LMS
          </label>
          <select
            id="ex-f-status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | 'published' | 'draft');
              setPage(1);
            }}
            className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
          >
            <option value="all">Semua Status</option>
            <option value="published">Terbit di LMS</option>
            <option value="draft">Draf</option>
          </select>
        </div>
      </div>

      {filteredExams.length === 0 ? (
        <div className="tka-card p-10 text-center text-sm text-[#64748B]">
          Tidak ada paket ujian yang cocok dengan filter.
        </div>
      ) : (
        <>
          {/* Mobile Compact Cards (< md) */}
          <div className="md:hidden space-y-3">
            {paginatedExams.map((exam) => (
              <div key={exam.id} className="tka-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#0F172A]">
                      {labelJenjang(exam.jenjang)}
                    </span>
                    <h2 className="text-sm font-extrabold text-[#0F172A] mt-1.5 leading-snug">
                      {exam.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      saveExam({
                        ...exam,
                        status: exam.status === 'published' ? 'draft' : 'published',
                      })
                    }
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                      exam.status === 'published'
                        ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                        : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
                    }`}
                  >
                    {exam.status === 'published' ? 'Terbit' : 'Draf'}
                  </button>
                </div>

                <div className="pt-2.5 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#64748B] tabular-nums-mono">
                    {exam.questionIds.length} soal • {exam.durationMinutes} mnt
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Link
                      href={`/cms/paket-ujian/editor?id=${exam.id}`}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3.5 py-1 rounded-full text-xs font-bold border border-[#CBD5E1] bg-white text-[#0F172A]"
                    >
                      <IconEdit className="w-3.5 h-3.5" />
                      <span>Ubah</span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Hapus paket "${exam.title}"?`)) {
                          removeExam(exam.id);
                          showToast('Paket ujian dihapus.');
                        }
                      }}
                      aria-label={`Hapus paket ${exam.title}`}
                      className="min-h-[36px] inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
                    >
                      <IconTrash className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Matrix Table (md+) */}
          <div className="hidden md:block tka-card overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs uppercase tracking-wider text-[#475569]">
                  <th className="py-4 px-5 font-extrabold">Paket Ujian</th>
                  <th className="py-4 px-4 font-extrabold">Jenjang</th>
                  <th className="py-4 px-4 font-extrabold">Mata Pelajaran</th>
                  <th className="py-4 px-4 font-extrabold text-right">Soal</th>
                  <th className="py-4 px-4 font-extrabold text-right">Durasi</th>
                  <th className="py-4 px-4 font-extrabold text-center">Status LMS</th>
                  <th className="py-4 px-5 font-extrabold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {paginatedExams.map((exam) => (
                  <tr key={exam.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-4 px-5 max-w-md">
                      <p className="font-extrabold text-[#0F172A] leading-snug">{exam.title}</p>
                      <p className="text-xs text-[#64748B] line-clamp-1 mt-0.5">
                        {exam.description}
                      </p>
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#0F172A]">
                        {labelJenjang(exam.jenjang)}
                      </span>
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {exam.subjectIds.map((sid) => (
                          <span
                            key={sid}
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${subjectChipTone(sid)}`}
                          >
                            {subjectMap.get(sid)?.name ?? sid}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-4 px-4 text-right font-extrabold tabular-nums-mono text-[#0F172A] whitespace-nowrap">
                      {exam.questionIds.length}
                    </td>
                    <td className="py-4 px-4 text-right text-xs font-bold tabular-nums-mono text-[#475569] whitespace-nowrap">
                      {exam.durationMinutes} mnt
                    </td>
                    <td className="py-4 px-4 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() =>
                          saveExam({
                            ...exam,
                            status: exam.status === 'published' ? 'draft' : 'published',
                          })
                        }
                        title="Klik untuk ubah status Terbit / Draf"
                        className={`min-h-[34px] px-3.5 py-1 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                          exam.status === 'published'
                            ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0] hover:bg-[#D1FAE5]'
                            : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] hover:bg-[#FEF3C7]'
                        }`}
                      >
                        {exam.status === 'published' ? 'Terbit' : 'Draf'}
                      </button>
                    </td>
                    <td className="py-4 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/cms/paket-ujian/editor?id=${exam.id}`}
                          className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-bold border border-[#CBD5E1] bg-white hover:border-[#0F172A] text-[#0F172A]"
                        >
                          <IconEdit className="w-3.5 h-3.5" />
                          <span>Ubah</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Hapus paket "${exam.title}"?`)) {
                              removeExam(exam.id);
                              showToast('Paket ujian dihapus.');
                            }
                          }}
                          aria-label={`Hapus paket ${exam.title}`}
                          className="min-h-[36px] inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] cursor-pointer"
                        >
                          <IconTrash className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PaginationBar
            totalItems={filteredExams.length}
            page={safePage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            itemLabel="paket ujian"
          />
        </>
      )}
    </div>
  );
}

export default function CMSPaketUjianPage() {
  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <Suspense fallback={<div className="p-6 text-sm text-[#475569]">Memuat paket ujian...</div>}>
        <PaketUjianMatrixContent />
      </Suspense>
    </AppShell>
  );
}
