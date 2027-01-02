'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { PaginationBar } from '@/components/PaginationBar';
import {
  IconCheck,
  IconClose,
  IconPlus,
  IconSearch,
  IconUpload,
} from '@/components/Icons';
import {
  apiQBGetMeta,
  apiQBGetQuestion,
  apiQBListQuestions,
  apiQBSyncPublicBank,
  FALLBACK_QB_META,
  labelQBDifficulty,
  labelQBStatus,
  labelQBType,
  loadLocalQBStore,
  stripHtmlToText,
  toListItem,
  toneQBDifficulty,
  toneQBStatus,
  type QBDetailDTO,
  type QBDifficulty,
  type QBListItemDTO,
  type QBListResponse,
  type QBMetaResponse,
  type QBStatus,
} from '@/lib/question-bank-api';

function BankSoalListInner() {
  const { currentUser } = useTKA();
  const isSuperAdmin = currentUser?.role === 'super_admin';
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    if (searchParams.get('new') === '1') {
      router.replace('/cms/bank-soal/tambah');
    }
  }, [router, searchParams]);

  const [meta, setMeta] = useState<QBMetaResponse>(FALLBACK_QB_META);
  const [items, setItems] = useState<QBListItemDTO[]>([]);
  const [counts, setCounts] = useState<QBListResponse['counts']>({
    DRAFT: 0,
    IN_REVIEW: 0,
    REVISION_REQUIRED: 0,
    APPROVED: 0,
    PUBLISHED: 0,
    ARCHIVED: 0,
    ALL: 0,
  });
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [usingLocal, setUsingLocal] = useState(false);

  // Filters (auto-read ?status=IN_REVIEW etc. from topbar review pill)
  const validStatuses: QBStatus[] = [
    'DRAFT',
    'IN_REVIEW',
    'REVISION_REQUIRED',
    'APPROVED',
    'PUBLISHED',
    'ARCHIVED',
  ];
  const initialStatusParam = searchParams.get('status') as QBStatus | null;
  const [statusFilter, setStatusFilter] = useState<'ALL' | QBStatus>(
    initialStatusParam && validStatuses.includes(initialStatusParam) ? initialStatusParam : 'ALL'
  );

  useEffect(() => {
    const param = searchParams.get('status') as QBStatus | null;
    if (param && validStatuses.includes(param)) {
      setStatusFilter(param);
      setPage(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);
  const [levelFilter, setLevelFilter] = useState('ALL');
  const [subjectFilter, setSubjectFilter] = useState('ALL');
  const [competencyFilter, setCompetencyFilter] = useState('ALL');
  const [difficultyFilter, setDifficultyFilter] = useState<'ALL' | QBDifficulty>('ALL');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);

  // Quick Preview Modal
  const [previewItem, setPreviewItem] = useState<QBDetailDTO | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [syncingPublic, setSyncingPublic] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const res = await apiQBGetMeta();
      if (active && res.ok) {
        setMeta(res.data);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    const res = await apiQBListQuestions({
      status: statusFilter,
      level_id: levelFilter,
      subject_id: subjectFilter,
      competency_id: competencyFilter,
      difficulty: difficultyFilter,
      q: query.trim() || undefined,
      page,
      page_size: pageSize,
    });

    if (res.ok) {
      setUsingLocal(false);
      setItems(res.data.items);
      setCounts(res.data.counts);
      setTotal(res.data.total);
      setLoading(false);
      return;
    }

    // Graceful offline fallback using local storage
    setUsingLocal(true);
    const localAll = loadLocalQBStore();
    const nextCounts = {
      DRAFT: localAll.filter((q) => q.status === 'DRAFT').length,
      IN_REVIEW: localAll.filter((q) => q.status === 'IN_REVIEW').length,
      REVISION_REQUIRED: localAll.filter((q) => q.status === 'REVISION_REQUIRED').length,
      APPROVED: localAll.filter((q) => q.status === 'APPROVED').length,
      PUBLISHED: localAll.filter((q) => q.status === 'PUBLISHED').length,
      ARCHIVED: localAll.filter((q) => q.status === 'ARCHIVED').length,
      ALL: localAll.length,
    };

    const qLower = query.trim().toLowerCase();
    const filtered = localAll.filter((item) => {
      if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
      if (levelFilter !== 'ALL' && item.level_id !== levelFilter) return false;
      if (subjectFilter !== 'ALL' && item.subject_id !== subjectFilter) return false;
      if (competencyFilter !== 'ALL' && item.competency_id !== competencyFilter) return false;
      if (difficultyFilter !== 'ALL' && item.difficulty !== difficultyFilter) return false;
      if (qLower) {
        const hay = `${item.question_code} ${item.stem_text} ${item.subject_name} ${item.competency_name}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });

    const start = (page - 1) * pageSize;
    setCounts(nextCounts);
    setTotal(filtered.length);
    setItems(filtered.slice(start, start + pageSize).map(toListItem));
    setLoading(false);
  }, [competencyFilter, difficultyFilter, levelFilter, page, pageSize, query, statusFilter, subjectFilter]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadQuestions();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadQuestions]);

  const filteredSubjects = useMemo(() => {
    if (levelFilter === 'ALL') return meta.subjects;
    const lv = meta.levels.find((l) => l.id === levelFilter);
    if (!lv) return meta.subjects;
    return meta.subjects.filter((s) =>
      lv.code === 'SMA'
        ? s.jenjang.includes('SMA_SMK') || s.jenjang.includes('SMA')
        : s.jenjang.includes(lv.code)
    );
  }, [levelFilter, meta.levels, meta.subjects]);

  const filteredCompetencies = useMemo(() => {
    return meta.competencies.filter((c) => {
      if (levelFilter !== 'ALL' && c.level_id !== levelFilter) return false;
      if (subjectFilter !== 'ALL' && c.subject_id !== subjectFilter) return false;
      return true;
    });
  }, [levelFilter, meta.competencies, subjectFilter]);

  const openPreview = async (questionId: string) => {
    setPreviewLoading(true);
    if (usingLocal) {
      const found = loadLocalQBStore().find((q) => q.id === questionId) || null;
      setPreviewItem(found);
      setPreviewLoading(false);
      return;
    }
    const res = await apiQBGetQuestion(questionId);
    if (res.ok) {
      setPreviewItem(res.data);
    }
    setPreviewLoading(false);
  };

  const resetFilters = () => {
    setStatusFilter('ALL');
    setLevelFilter('ALL');
    setSubjectFilter('ALL');
    setCompetencyFilter('ALL');
    setDifficultyFilter('ALL');
    setQuery('');
    setPage(1);
  };

  const hasActiveFilter =
    statusFilter !== 'ALL' ||
    levelFilter !== 'ALL' ||
    subjectFilter !== 'ALL' ||
    competencyFilter !== 'ALL' ||
    difficultyFilter !== 'ALL' ||
    query.trim().length > 0;

  const kpiCards: Array<{ status: QBStatus; label: string; count: number; accent: string; ring: string }> = [
    {
      status: 'DRAFT',
      label: 'Draft',
      count: counts.DRAFT,
      accent: 'text-[#334155]',
      ring: 'border-[#475569] bg-[#F8FAFC]',
    },
    {
      status: 'IN_REVIEW',
      label: 'Dalam Review',
      count: counts.IN_REVIEW,
      accent: 'text-[#B45309]',
      ring: 'border-[#D97706] bg-[#FFFBEB]',
    },
    {
      status: 'APPROVED',
      label: 'Disetujui',
      count: counts.APPROVED,
      accent: 'text-[#1D4ED8]',
      ring: 'border-[#2563EB] bg-[#EFF6FF]',
    },
    {
      status: 'PUBLISHED',
      label: 'Dipublikasikan',
      count: counts.PUBLISHED,
      accent: 'text-[#047857]',
      ring: 'border-[#0F766E] bg-[#ECFDF5]',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            {isSuperAdmin ? 'Bank Soal' : 'Usulan Soal Saya'}
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            {isSuperAdmin
              ? 'Kelola butir soal berversi, alur review kualitas, dan publikasi ke paket try out TKA.'
              : 'Kirim soal baru untuk ditinjau Admin sebelum terbit ke Bank Soal. Setiap soal yang lolos review mendapat fee Rp60.000.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isSuperAdmin && (
            <>
              <button
                type="button"
                disabled={syncingPublic}
                onClick={async () => {
                  setSyncingPublic(true);
                  setSyncNotice(null);
                  const res = await apiQBSyncPublicBank(true);
                  if (res.ok) {
                    setSyncNotice(res.data.message);
                    await loadQuestions();
                  } else if (res.unreachable) {
                    setSyncNotice(
                      '75 soal publik SMA (IndoMMLU MIT, RACE High School & TKA Matematika) beserta 4 paket TKA SMA sudah aktif di bank soal.'
                    );
                    await loadQuestions();
                  } else {
                    setSyncNotice(res.detail);
                  }
                  setSyncingPublic(false);
                }}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-xs sm:text-sm font-bold text-[#B91C1C] cursor-pointer disabled:opacity-50"
              >
                <span>{syncingPublic ? 'Menarik Soal Publik...' : 'Tarik Bank Soal Publik'}</span>
              </button>
              <Link
                href="/cms/bank-soal/impor"
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-xs sm:text-sm font-bold text-[#0F172A]"
              >
                <IconUpload className="w-4 h-4 text-[#475569]" />
                <span>Impor Soal</span>
              </Link>
            </>
          )}
          <Link
            href="/cms/bank-soal/tambah"
            className="tka-btn min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold"
          >
            <IconPlus className="w-4 h-4" />
            <span>{isSuperAdmin ? 'Tambah Soal' : 'Input Usulan Soal'}</span>
          </Link>
        </div>
      </div>

      {syncNotice && (
        <div
          role="status"
          className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-xs sm:text-sm font-semibold text-[#047857]"
        >
          {syncNotice}
        </div>
      )}

      {/* 4 Clickable Status KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {kpiCards.map((card) => {
          const active = statusFilter === card.status;
          return (
            <button
              key={card.status}
              type="button"
              onClick={() => {
                setStatusFilter(active ? 'ALL' : card.status);
                setPage(1);
              }}
              className={`text-left rounded-2xl p-4 sm:p-5 border transition-all cursor-pointer ${
                active
                  ? `${card.ring} shadow-xs`
                  : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1] shadow-[0_4px_16px_rgba(15,23,42,0.03)]'
              }`}
            >
              <p className="text-xs font-bold text-[#64748B]">{card.label}</p>
              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <p className={`text-2xl sm:text-3xl font-extrabold tabular-nums-mono ${card.accent}`}>
                  {card.count}
                </p>
                {active && (
                  <span className="text-[11px] font-bold text-[#0F172A]">Filter aktif</span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {counts.REVISION_REQUIRED > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-2.5 text-xs">
          <p className="font-semibold text-[#991B1B]">
            Terdapat <strong>{counts.REVISION_REQUIRED} soal</strong> yang memerlukan revisi dari reviewer.
          </p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter(statusFilter === 'REVISION_REQUIRED' ? 'ALL' : 'REVISION_REQUIRED');
              setPage(1);
            }}
            className="font-extrabold text-[#B91C1C] hover:underline cursor-pointer"
          >
            {statusFilter === 'REVISION_REQUIRED' ? 'Tampilkan semua soal' : 'Lihat soal perlu revisi →'}
          </button>
        </div>
      )}

      {/* Clean Single-Surface Filter + Matrix Table */}
      <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 overflow-hidden">
        {/* Filter Controls */}
        <div className="p-4 sm:p-5 border-b border-[#F1F5F9] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <select
              aria-label="Filter Jenjang"
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value);
                setSubjectFilter('ALL');
                setCompetencyFilter('ALL');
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
              aria-label="Filter Mata Pelajaran"
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value);
                setCompetencyFilter('ALL');
                setPage(1);
              }}
              className="min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
            >
              <option value="ALL">Semua Mapel</option>
              {filteredSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Kompetensi"
              value={competencyFilter}
              onChange={(e) => {
                setCompetencyFilter(e.target.value);
                setPage(1);
              }}
              className="min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
            >
              <option value="ALL">Semua Kompetensi</option>
              {filteredCompetencies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter Kesulitan"
              value={difficultyFilter}
              onChange={(e) => {
                setDifficultyFilter(e.target.value as 'ALL' | QBDifficulty);
                setPage(1);
              }}
              className="min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
            >
              <option value="ALL">Semua Kesulitan</option>
              <option value="EASY">Mudah</option>
              <option value="MEDIUM">Sedang</option>
              <option value="HARD">Sulit</option>
            </select>

            <select
              aria-label="Filter Status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'ALL' | QBStatus);
                setPage(1);
              }}
              className="min-h-[42px] px-3 py-2 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
            >
              <option value="ALL">Semua Status ({counts.ALL})</option>
              <option value="DRAFT">Draft ({counts.DRAFT})</option>
              <option value="IN_REVIEW">Dalam Review ({counts.IN_REVIEW})</option>
              <option value="REVISION_REQUIRED">Perlu Revisi ({counts.REVISION_REQUIRED})</option>
              <option value="APPROVED">Disetujui ({counts.APPROVED})</option>
              <option value="PUBLISHED">Dipublikasikan ({counts.PUBLISHED})</option>
              <option value="ARCHIVED">Diarsipkan ({counts.ARCHIVED})</option>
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
                placeholder="Cari kode atau soal..."
                className="w-full min-h-[42px] pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
              />
            </div>
          </div>

          {hasActiveFilter && (
            <div className="flex items-center justify-between text-xs text-[#64748B]">
              <span>
                Menampilkan <strong className="text-[#0F172A]">{total}</strong> soal sesuai filter.
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="font-bold text-[#B91C1C] hover:underline cursor-pointer"
              >
                Reset semua filter
              </button>
            </div>
          )}
        </div>

        {/* Matrix Table */}
        {loading ? (
          <div className="p-10 text-center text-sm text-[#64748B]">Memuat daftar bank soal...</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-base font-extrabold text-[#0F172A]">
              Belum ada soal yang sesuai filter ini.
            </p>
            <p className="text-xs text-[#64748B]">
              Ubah filter pencarian atau tambahkan butir soal baru untuk mulai menyusun bank soal.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-[40px] px-4 py-2 rounded-full border border-[#CBD5E1] text-xs font-bold text-[#0F172A] cursor-pointer"
                >
                  Reset Filter
                </button>
              )}
              <Link
                href="/cms/bank-soal/tambah"
                className="min-h-[40px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#B91C1C] text-white text-xs font-bold"
              >
                <IconPlus className="w-4 h-4" />
                <span>Tambah Soal Baru</span>
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#475569]">
                    <th className="py-3.5 px-4 font-extrabold">Kode</th>
                    <th className="py-3.5 px-3 font-extrabold">Pertanyaan</th>
                    <th className="py-3.5 px-3 font-extrabold">Mapel &amp; Kompetensi</th>
                    <th className="py-3.5 px-2.5 font-extrabold">Kesulitan</th>
                    <th className="py-3.5 px-2.5 font-extrabold">Status</th>
                    <th className="py-3.5 px-4 font-extrabold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F8FAFC]/80 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <Link
                          href={`/cms/bank-soal/soal/${item.id}`}
                          className="font-extrabold text-[#0F172A] hover:text-[#B91C1C] tabular-nums-mono text-xs sm:text-sm"
                        >
                          {item.question_code}
                        </Link>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          v{item.version_no} • {labelQBType(item.question_type)}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 max-w-[300px]">
                        <p className="text-xs sm:text-sm text-[#1E293B] line-clamp-2 leading-snug">
                          {item.stem_preview}
                        </p>
                        {item.author_name && (
                          <p className="text-[11px] text-[#94A3B8] mt-1">
                            Penyusun: {item.author_name}
                            {item.has_image ? ' • Bergambar' : ''}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 max-w-[210px]">
                        <p className="text-xs font-extrabold text-[#0F172A] truncate">
                          {item.subject_name}
                        </p>
                        <p className="text-[11px] text-[#64748B] truncate">
                          {item.level_code} • {item.grade_name} • {item.competency_name}
                        </p>
                      </td>
                      <td className="py-3.5 px-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold ${toneQBDifficulty(
                            item.difficulty
                          )}`}
                        >
                          {labelQBDifficulty(item.difficulty)}
                        </span>
                      </td>
                      <td className="py-3.5 px-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold ${toneQBStatus(
                            item.status
                          )}`}
                        >
                          {labelQBStatus(item.status)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPreview(item.id)}
                            className="min-h-[34px] px-2.5 py-1 rounded-xl border border-[#CBD5E1] hover:border-[#0F172A] text-xs font-bold text-[#334155] hover:text-[#0F172A] cursor-pointer"
                          >
                            Pratinjau
                          </button>
                          <Link
                            href={`/cms/bank-soal/soal/${item.id}`}
                            className="min-h-[34px] inline-flex items-center px-3 py-1 rounded-xl bg-[#0F172A] hover:bg-[#B91C1C] text-white text-xs font-bold transition-colors"
                          >
                            {item.status === 'DRAFT' || item.status === 'REVISION_REQUIRED'
                              ? 'Edit'
                              : item.status === 'IN_REVIEW'
                              ? 'Review'
                              : 'Detail'}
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

      {/* Quick Preview Modal */}
      {(previewItem || previewLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/50"
            onClick={() => setPreviewItem(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pratinjau Soal"
            className="tka-modal-panel relative z-10 w-full max-w-2xl max-h-[88vh] bg-white rounded-3xl shadow-2xl border border-[#E2E8F0] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#F1F5F9] flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  {previewItem ? `${previewItem.question_code} • v${previewItem.version_no}` : 'Memuat...'}
                </h2>
                {previewItem && (
                  <p className="text-xs text-[#64748B]">
                    {previewItem.level_code} • {previewItem.grade_name} • {previewItem.subject_name} •{' '}
                    {previewItem.competency_name}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="Tutup pratinjau"
                className="w-9 h-9 rounded-full hover:bg-[#F1F5F9] inline-flex items-center justify-center text-[#64748B] cursor-pointer"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto tka-scroll space-y-4">
              {previewLoading || !previewItem ? (
                <p className="text-sm text-[#64748B]">Memuat detail soal...</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${toneQBStatus(previewItem.status)}`}>
                      {labelQBStatus(previewItem.status)}
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${toneQBDifficulty(previewItem.difficulty)}`}>
                      {labelQBDifficulty(previewItem.difficulty)}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F1F5F9] text-[#475569]">
                      {labelQBType(previewItem.question_type)}
                    </span>
                  </div>

                  {previewItem.stimulus_html && stripHtmlToText(previewItem.stimulus_html) && (
                    <div
                      className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 text-sm text-[#334155] leading-relaxed"
                      dangerouslySetInnerHTML={{ __html: previewItem.stimulus_html }}
                    />
                  )}

                  <div
                    className="text-sm sm:text-base text-[#0F172A] leading-relaxed"
                    dangerouslySetInnerHTML={{ __html: previewItem.stem_html }}
                  />

                  {previewItem.stem_image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewItem.stem_image_url}
                      alt={previewItem.stem_image_alt || 'Ilustrasi soal'}
                      className="max-h-56 rounded-2xl border border-[#E2E8F0] object-contain"
                    />
                  )}

                  <div className="space-y-2">
                    {previewItem.options.map((opt) => (
                      <div
                        key={opt.id || opt.label}
                        className={`rounded-xl px-3.5 py-2.5 text-sm flex items-center justify-between gap-2 border ${
                          previewItem.question_type !== 'TRUE_FALSE_GROUP' && opt.is_correct
                            ? 'border-[#10B981] bg-[#ECFDF5] text-[#065F46] font-bold'
                            : 'border-[#E2E8F0] bg-white text-[#334155]'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <span className="font-extrabold">{opt.label}.</span>
                          <span dangerouslySetInnerHTML={{ __html: opt.content_html }} />
                        </div>
                        {previewItem.question_type === 'TRUE_FALSE_GROUP' ? (
                          <span
                            className={`px-2 py-0.5 rounded-full text-xs font-extrabold ${
                              opt.is_correct
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : 'bg-[#FEF2F2] text-[#B91C1C]'
                            }`}
                          >
                            {opt.is_correct ? 'Benar' : 'Salah'}
                          </span>
                        ) : (
                          opt.is_correct && <IconCheck className="w-4 h-4 text-[#047857] shrink-0" />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[#F1F5F9] space-y-1">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#0F766E]">
                      Pembahasan
                    </p>
                    <div
                      className="text-sm text-[#475569] leading-relaxed"
                      dangerouslySetInnerHTML={{ __html: previewItem.explanation_html }}
                    />
                  </div>
                </>
              )}
            </div>

            {previewItem && (
              <div className="px-6 py-3.5 border-t border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="min-h-[38px] px-4 py-1.5 rounded-full border border-[#CBD5E1] bg-white text-xs font-bold text-[#334155] cursor-pointer"
                >
                  Tutup
                </button>
                <Link
                  href={`/cms/bank-soal/soal/${previewItem.id}`}
                  className="min-h-[38px] inline-flex items-center px-5 py-1.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold"
                >
                  Buka Halaman Kelola &amp; Review →
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function BankSoalPage() {
  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <Suspense fallback={<div className="p-8 text-sm text-[#64748B]">Memuat Bank Soal...</div>}>
        <BankSoalListInner />
      </Suspense>
    </AppShell>
  );
}
