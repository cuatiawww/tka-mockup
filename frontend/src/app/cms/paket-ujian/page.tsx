'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { PaginationBar } from '@/components/PaginationBar';
import { IconPlus, IconSearch, IconTicket } from '@/components/Icons';
import {
  apiPkgGetMeta,
  apiPkgList,
  FALLBACK_PKG_META,
  formatRupiah,
  labelAccessType,
  labelPkgStatus,
  loadLocalPackages,
  toneAccessType,
  tonePkgStatus,
  type PkgAccessType,
  type PkgDetailDTO,
  type PkgListResponse,
  type PkgMetaResponse,
  type PkgStatus,
} from '@/lib/tryout-packages-api';

function PaketTryOutListInner() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      router.replace('/cms/paket-ujian/editor');
    }
  }, [router, searchParams]);

  const [meta, setMeta] = useState<PkgMetaResponse>(FALLBACK_PKG_META);
  const [items, setItems] = useState<PkgDetailDTO[]>([]);
  const [summary, setSummary] = useState<PkgListResponse['summary']>({
    total: 0,
    draft: 0,
    published: 0,
    archived: 0,
  });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  const [levelFilter, setLevelFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | PkgStatus>('ALL');
  const [accessFilter, setAccessFilter] = useState<'ALL' | PkgAccessType>('ALL');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await apiPkgGetMeta();
      if (active && res.ok) setMeta(res.data);
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadPackages = useCallback(async () => {
    setLoading(true);
    const res = await apiPkgList({
      level_id: levelFilter,
      status: statusFilter,
      access_type: accessFilter,
      query: query.trim() || undefined,
      page,
      limit: pageSize,
    });

    if (res.ok) {
      setItems(res.data.items);
      setSummary(res.data.summary);
      setTotal(res.data.total);
      setLoading(false);
      return;
    }

    const allLocal = loadLocalPackages();
    const nextSummary = {
      total: allLocal.length,
      draft: allLocal.filter((p) => p.status === 'DRAFT').length,
      published: allLocal.filter((p) => p.status === 'PUBLISHED').length,
      archived: allLocal.filter((p) => p.status === 'ARCHIVED').length,
    };
    const qLower = query.trim().toLowerCase();
    const filtered = allLocal.filter((p) => {
      if (levelFilter !== 'ALL' && p.level_id !== levelFilter) return false;
      if (statusFilter !== 'ALL' && p.status !== statusFilter) return false;
      if (accessFilter !== 'ALL' && p.access_type !== accessFilter) return false;
      if (qLower) {
        const hay = `${p.code} ${p.title} ${p.level_name} ${p.grade_name}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
    const start = (page - 1) * pageSize;
    setSummary(nextSummary);
    setTotal(filtered.length);
    setItems(filtered.slice(start, start + pageSize));
    setLoading(false);
  }, [accessFilter, levelFilter, page, pageSize, query, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadPackages();
    }, 150);
    return () => clearTimeout(t);
  }, [loadPackages]);

  const resetFilters = () => {
    setLevelFilter('ALL');
    setStatusFilter('ALL');
    setAccessFilter('ALL');
    setQuery('');
    setPage(1);
  };

  const hasFilter =
    levelFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    accessFilter !== 'ALL' ||
    query.trim().length > 0;

  const kpiCards: Array<{
    key: 'ALL' | PkgStatus;
    label: string;
    count: number;
    accent: string;
    activeClass: string;
  }> = [
    {
      key: 'ALL',
      label: 'Total Paket',
      count: summary.total,
      accent: 'text-[#0F172A]',
      activeClass: 'border-[#0F172A] bg-[#F8FAFC]',
    },
    {
      key: 'PUBLISHED',
      label: 'Dipublikasikan',
      count: summary.published,
      accent: 'text-[#047857]',
      activeClass: 'border-[#0F766E] bg-[#ECFDF5]',
    },
    {
      key: 'DRAFT',
      label: 'Draft',
      count: summary.draft,
      accent: 'text-[#B45309]',
      activeClass: 'border-[#D97706] bg-[#FFFBEB]',
    },
    {
      key: 'ARCHIVED',
      label: 'Diarsipkan',
      count: summary.archived,
      accent: 'text-[#B91C1C]',
      activeClass: 'border-[#B91C1C] bg-[#FEF2F2]',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Paket Try Out
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Susun paket ujian berversi dari soal terbit Bank Soal, atur durasi, harga, dan hak akses peserta.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/cms/paket-ujian/akses"
            className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-xs sm:text-sm font-bold text-[#0F172A]"
          >
            <IconTicket className="w-4 h-4 text-[#B91C1C]" />
            <span>Hak Akses Peserta</span>
          </Link>
          <Link
            href="/cms/paket-ujian/editor"
            className="tka-btn min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold"
          >
            <IconPlus className="w-4 h-4" />
            <span>Buat Paket Baru</span>
          </Link>
        </div>
      </div>

      {/* 4 Clickable Status KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpiCards.map((card) => {
          const active = statusFilter === card.key && card.key !== 'ALL';
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => {
                setStatusFilter(card.key === 'ALL' ? 'ALL' : active ? 'ALL' : card.key);
                setPage(1);
              }}
              className={`text-left rounded-2xl p-4 sm:p-5 border transition-all cursor-pointer ${
                active
                  ? `${card.activeClass} shadow-xs`
                  : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1] shadow-[0_4px_16px_rgba(15,23,42,0.03)]'
              }`}
            >
              <p className="text-xs font-bold text-[#64748B]">{card.label}</p>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <p className={`text-2xl sm:text-3xl font-extrabold tabular-nums-mono ${card.accent}`}>
                  {card.count}
                </p>
                {active && <span className="text-[11px] font-bold text-[#0F172A]">Filter aktif</span>}
              </div>
            </button>
          );
        })}
      </div>

      {/* Single-surface Filter & Matrix Table */}
      <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#F1F5F9] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <select
              aria-label="Filter Jenjang"
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
            >
              <option value="ALL">Semua Jenjang</option>
              {meta.levels.map((lv) => (
                <option key={lv.id} value={lv.id}>
                  {lv.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Tipe Akses"
              value={accessFilter}
              onChange={(e) => {
                setAccessFilter(e.target.value as 'ALL' | PkgAccessType);
                setPage(1);
              }}
              className="min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
            >
              <option value="ALL">Semua Tipe Akses</option>
              <option value="PILOT_FREE">Gratis Pilot</option>
              <option value="VOUCHER">Voucher</option>
              <option value="PAID">Berbayar</option>
            </select>

            <select
              aria-label="Filter Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'ALL' | PkgStatus);
                setPage(1);
              }}
              className="min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
            >
              <option value="ALL">Semua Status</option>
              <option value="PUBLISHED">Dipublikasikan</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Diarsipkan</option>
            </select>

            <div className="relative">
              <IconSearch className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari kode atau judul paket..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
              />
            </div>
          </div>

          {hasFilter && (
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>
                Menampilkan <strong className="text-[#0F172A]">{total}</strong> paket sesuai filter.
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="font-bold text-[#B91C1C] hover:underline cursor-pointer"
              >
                Reset filter
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[#64748B]">Memuat daftar paket try out...</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-base font-extrabold text-[#0F172A]">
              Belum ada paket try out yang cocok.
            </p>
            <div className="flex items-center justify-center gap-2">
              {hasFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[40px] px-4 py-2 rounded-full border border-[#CBD5E1] text-xs font-bold text-[#0F172A] cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
              <Link
                href="/cms/paket-ujian/editor"
                className="min-h-[40px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#B91C1C] text-white text-xs font-bold"
              >
                <IconPlus className="w-4 h-4" />
                <span>Buat Paket Baru</span>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#475569]">
                    <th className="py-3.5 px-4 font-extrabold">Paket Try Out</th>
                    <th className="py-3.5 px-3 font-extrabold">Jenjang</th>
                    <th className="py-3.5 px-3 font-extrabold">Komposisi &amp; Durasi</th>
                    <th className="py-3.5 px-3 font-extrabold">Akses &amp; Harga</th>
                    <th className="py-3.5 px-2.5 font-extrabold">Status</th>
                    <th className="py-3.5 px-4 font-extrabold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {items.map((pkg) => (
                    <tr key={pkg.version_id} className="hover:bg-[#F8FAFC]/80 transition-colors">
                      <td className="py-3.5 px-4 max-w-[300px]">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/cms/paket-ujian/${pkg.package_id}`}
                            className="font-extrabold text-[#0F172A] hover:text-[#B91C1C] leading-snug"
                          >
                            {pkg.title}
                          </Link>
                        </div>
                        <p className="text-[11px] text-[#64748B] mt-0.5 tabular-nums-mono">
                          {pkg.code} • v{pkg.version_no} • TA {pkg.academic_year_label}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <p className="text-xs font-extrabold text-[#0F172A]">{pkg.level_code}</p>
                        <p className="text-[11px] text-[#64748B]">{pkg.grade_name}</p>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <p className="text-xs font-extrabold text-[#0F172A] tabular-nums-mono">
                          {pkg.total_selected}/{pkg.total_target} soal • {pkg.duration_minutes} mnt
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {pkg.sections.length} mapel • Maks {pkg.max_attempts}x percobaan
                        </p>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold ${toneAccessType(
                            pkg.access_type
                          )}`}
                        >
                          {labelAccessType(pkg.access_type)}
                        </span>
                        <p className="text-xs font-extrabold text-[#0F172A] tabular-nums-mono mt-0.5">
                          {formatRupiah(pkg.price_idr)}
                        </p>
                      </td>
                      <td className="py-3.5 px-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold ${tonePkgStatus(
                            pkg.status
                          )}`}
                        >
                          {labelPkgStatus(pkg.status)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {pkg.status === 'DRAFT' && (
                            <Link
                              href={`/cms/paket-ujian/editor?id=${pkg.package_id}`}
                              className="min-h-[34px] inline-flex items-center px-3 py-1 rounded-xl border border-[#CBD5E1] hover:border-[#0F172A] text-xs font-bold text-[#334155] hover:text-[#0F172A]"
                            >
                              Sunting
                            </Link>
                          )}
                          <Link
                            href={`/cms/paket-ujian/${pkg.package_id}`}
                            className="min-h-[34px] inline-flex items-center px-3.5 py-1 rounded-xl bg-[#0F172A] hover:bg-[#B91C1C] text-white text-xs font-bold transition-colors"
                          >
                            Kelola
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3 border-t border-[#F1F5F9]">
              <PaginationBar
                totalItems={total}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={(n) => {
                  setPageSize(n);
                  setPage(1);
                }}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function PaketUjianPage() {
  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <Suspense fallback={<div className="p-8 text-sm text-[#64748B]">Memuat Paket Try Out...</div>}>
        <PaketTryOutListInner />
      </Suspense>
    </AppShell>
  );
}
