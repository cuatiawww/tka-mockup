'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { PaginationBar } from '@/components/PaginationBar';
import { useTKA } from '@/components/TKAProvider';
import { IconPlus } from '@/components/Icons';
import { labelJenjang, subjectChipTone } from '@/lib/formatters';
import type { Jenjang } from '@/types/tka';

function BankSoalMatrixContent() {
  const { store } = useTKA();
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      router.replace('/cms/bank-soal/semua?new=1');
    }
  }, [router, searchParams]);

  const [query, setQuery] = useState('');
  const [jenjangFilter, setJenjangFilter] = useState<'all' | Jenjang>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'wajib' | 'pilihan'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const matrixRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return store.subjects
      .filter((subj) => {
        if (jenjangFilter !== 'all' && !subj.jenjang.includes(jenjangFilter)) return false;
        if (categoryFilter !== 'all' && subj.category !== categoryFilter) return false;
        if (q) {
          const hay = `${subj.name} ${subj.code} ${subj.description}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((subj) => {
        const qs = store.questions.filter((item) => item.subjectId === subj.id);
        return {
          id: subj.id,
          code: subj.code,
          name: subj.name,
          category: subj.category,
          jenjang: subj.jenjang[0],
          pg: qs.filter((item) => item.format === 'pg').length,
          mcma: qs.filter((item) => item.format === 'pgk_mcma').length,
          kategori: qs.filter((item) => item.format === 'pgk_kategori').length,
          mudah: qs.filter((item) => item.difficulty === 'mudah').length,
          sedang: qs.filter((item) => item.difficulty === 'sedang').length,
          sulit: qs.filter((item) => item.difficulty === 'sulit').length,
          withImage: qs.filter(
            (item) => Boolean(item.imageUrl) || item.options?.some((o) => Boolean(o.imageUrl))
          ).length,
          total: qs.length,
        };
      });
  }, [categoryFilter, jenjangFilter, query, store.questions, store.subjects]);

  const totals = useMemo(
    () =>
      matrixRows.reduce(
        (acc, r) => ({
          pg: acc.pg + r.pg,
          mcma: acc.mcma + r.mcma,
          kategori: acc.kategori + r.kategori,
          mudah: acc.mudah + r.mudah,
          sedang: acc.sedang + r.sedang,
          sulit: acc.sulit + r.sulit,
          withImage: acc.withImage + r.withImage,
          total: acc.total + r.total,
        }),
        { pg: 0, mcma: 0, kategori: 0, mudah: 0, sedang: 0, sulit: 0, withImage: 0, total: 0 }
      ),
    [matrixRows]
  );

  const safePage = Math.min(page, Math.max(1, Math.ceil(matrixRows.length / pageSize)));
  const paginatedRows = matrixRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Matriks Bank Soal
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Pilih mata pelajaran di bawah lalu klik <strong>Lihat &amp; Kelola Soal</strong> untuk menambah atau menyunting butir soal.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link
            href="/cms/bank-soal/semua"
            className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-full bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-xs sm:text-sm font-bold text-[#0F172A]"
          >
            Lihat Semua Soal ({store.questions.length})
          </Link>
          <Link
            href="/cms/bank-soal/semua?new=1"
            className="tka-btn min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold"
          >
            <IconPlus className="w-4 h-4" />
            <span>Tambah Soal Baru</span>
          </Link>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <div className="tka-card px-4 py-3.5">
          <p className="text-xs font-bold text-[#64748B]">Total Soal</p>
          <p className="text-2xl font-extrabold text-[#0F172A] tabular-nums-mono mt-0.5">
            {totals.total}
          </p>
        </div>
        <div className="tka-card px-4 py-3.5">
          <p className="text-xs font-bold text-[#1D4ED8]">PG Tunggal</p>
          <p className="text-2xl font-extrabold text-[#1D4ED8] tabular-nums-mono mt-0.5">
            {totals.pg}
          </p>
        </div>
        <div className="tka-card px-4 py-3.5">
          <p className="text-xs font-bold text-[#B91C1C]">PGK Multi</p>
          <p className="text-2xl font-extrabold text-[#B91C1C] tabular-nums-mono mt-0.5">
            {totals.mcma}
          </p>
        </div>
        <div className="tka-card px-4 py-3.5">
          <p className="text-xs font-bold text-[#0F766E]">PGK Benar/Salah</p>
          <p className="text-2xl font-extrabold text-[#0F766E] tabular-nums-mono mt-0.5">
            {totals.kategori}
          </p>
        </div>
        <div className="tka-card px-4 py-3.5 col-span-2 sm:col-span-1">
          <p className="text-xs font-bold text-[#B45309]">Soal Bergambar</p>
          <p className="text-2xl font-extrabold text-[#B45309] tabular-nums-mono mt-0.5">
            {totals.withImage}
          </p>
        </div>
      </div>

      {/* Senior-Friendly Filter Bar */}
      <div className="tka-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="lg:col-span-2">
          <label htmlFor="m-search" className="block text-xs font-bold text-[#0F172A] mb-1">
            Cari Mata Pelajaran / Kode
          </label>
          <input
            id="m-search"
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Contoh: Matematika, Fisika, MTK-W..."
            className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
          />
        </div>
        <div>
          <label htmlFor="m-jenjang" className="block text-xs font-bold text-[#0F172A] mb-1">
            Jenjang
          </label>
          <select
            id="m-jenjang"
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
          <label htmlFor="m-cat" className="block text-xs font-bold text-[#0F172A] mb-1">
            Kategori Mapel
          </label>
          <select
            id="m-cat"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value as 'all' | 'wajib' | 'pilihan');
              setPage(1);
            }}
            className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
          >
            <option value="all">Wajib &amp; Pilihan</option>
            <option value="wajib">Mapel Wajib</option>
            <option value="pilihan">Mapel Pilihan</option>
          </select>
        </div>
      </div>

      {matrixRows.length === 0 ? (
        <div className="tka-card p-10 text-center space-y-3">
          <p className="text-base font-extrabold text-[#0F172A]">
            Tidak ada mata pelajaran yang cocok.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setJenjangFilter('all');
              setCategoryFilter('all');
              setPage(1);
            }}
            className="min-h-[40px] px-5 py-2 rounded-full border border-[#0F172A] text-xs font-bold text-[#0F172A] bg-white cursor-pointer"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <>
          <div className="tka-card overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs uppercase tracking-wider text-[#475569]">
                  <th className="py-4 px-5 font-extrabold">Mata Pelajaran</th>
                  <th className="py-4 px-3 font-extrabold">Jenjang</th>
                  <th className="py-4 px-3 font-extrabold text-center">PG</th>
                  <th className="py-4 px-3 font-extrabold text-center">Multi</th>
                  <th className="py-4 px-3 font-extrabold text-center">B/S</th>
                  <th className="py-4 px-3 font-extrabold text-center">Mudah</th>
                  <th className="py-4 px-3 font-extrabold text-center">Sedang</th>
                  <th className="py-4 px-3 font-extrabold text-center">Sulit</th>
                  <th className="py-4 px-4 font-extrabold text-right">Total</th>
                  <th className="py-4 px-5 font-extrabold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {paginatedRows.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F8FAFC] transition-colors">
                    <td className="py-4 px-5">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full shrink-0 ${subjectChipTone(
                            row.id
                          )}`}
                        >
                          {row.code}
                        </span>
                        <div className="min-w-0">
                          <p className="font-extrabold text-[#0F172A] text-sm truncate">
                            {row.name}
                          </p>
                          <p className="text-xs text-[#64748B]">
                            {row.category === 'wajib' ? 'Mapel Wajib' : 'Mapel Pilihan'}
                            {row.withImage > 0 ? ` • ${row.withImage} bergambar` : ''}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-4 px-3 text-xs font-bold text-[#475569] whitespace-nowrap">
                      {labelJenjang(row.jenjang)}
                    </td>
                    <td className="py-4 px-3 text-center">
                      <Link
                        href={`/cms/bank-soal/${row.id}?format=pg`}
                        className="inline-block min-w-[34px] px-2 py-1 rounded-lg text-xs font-extrabold tabular-nums-mono text-[#0F172A] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                      >
                        {row.pg}
                      </Link>
                    </td>
                    <td className="py-4 px-3 text-center">
                      <Link
                        href={`/cms/bank-soal/${row.id}?format=pgk_mcma`}
                        className="inline-block min-w-[34px] px-2 py-1 rounded-lg text-xs font-extrabold tabular-nums-mono text-[#0F172A] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        {row.mcma}
                      </Link>
                    </td>
                    <td className="py-4 px-3 text-center">
                      <Link
                        href={`/cms/bank-soal/${row.id}?format=pgk_kategori`}
                        className="inline-block min-w-[34px] px-2 py-1 rounded-lg text-xs font-extrabold tabular-nums-mono text-[#0F172A] hover:bg-[#ECFDF5] hover:text-[#0F766E]"
                      >
                        {row.kategori}
                      </Link>
                    </td>
                    <td className="py-4 px-3 text-center text-xs tabular-nums-mono text-[#0F766E] font-bold">
                      {row.mudah}
                    </td>
                    <td className="py-4 px-3 text-center text-xs tabular-nums-mono text-[#B45309] font-bold">
                      {row.sedang}
                    </td>
                    <td className="py-4 px-3 text-center text-xs tabular-nums-mono text-[#B91C1C] font-bold">
                      {row.sulit}
                    </td>
                    <td className="py-4 px-4 text-right font-extrabold tabular-nums-mono text-[#0F172A]">
                      {row.total}
                    </td>
                    <td className="py-4 px-5 text-right whitespace-nowrap">
                      <Link
                        href={`/cms/bank-soal/${row.id}`}
                        className="tka-btn min-h-[38px] inline-flex items-center px-4 py-1.5 rounded-full text-xs font-bold bg-[#FEF2F2] hover:bg-[#B91C1C] text-[#B91C1C] hover:text-white border border-[#FECACA]"
                      >
                        Lihat &amp; Kelola Soal →
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#E2E8F0] bg-[#F8FAFC] text-xs font-extrabold text-[#0F172A] tabular-nums-mono">
                  <td className="py-3.5 px-5" colSpan={2}>
                    Total ({matrixRows.length} Mata Pelajaran)
                  </td>
                  <td className="py-3.5 px-3 text-center">{totals.pg}</td>
                  <td className="py-3.5 px-3 text-center">{totals.mcma}</td>
                  <td className="py-3.5 px-3 text-center">{totals.kategori}</td>
                  <td className="py-3.5 px-3 text-center text-[#0F766E]">{totals.mudah}</td>
                  <td className="py-3.5 px-3 text-center text-[#B45309]">{totals.sedang}</td>
                  <td className="py-3.5 px-3 text-center text-[#B91C1C]">{totals.sulit}</td>
                  <td className="py-3.5 px-4 text-right">{totals.total}</td>
                  <td className="py-3.5 px-5 text-right">
                    <Link href="/cms/bank-soal/semua" className="text-[#B91C1C] hover:underline">
                      Semua Soal →
                    </Link>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <PaginationBar
            totalItems={matrixRows.length}
            page={safePage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[5, 10, 20]}
            itemLabel="mata pelajaran"
          />
        </>
      )}
    </div>
  );
}

export default function CMSBankSoalMatrixPage() {
  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <Suspense fallback={<div className="p-6 text-sm text-[#475569]">Memuat matriks bank soal...</div>}>
        <BankSoalMatrixContent />
      </Suspense>
    </AppShell>
  );
}
