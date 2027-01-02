'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { AIModelTooltip } from '@/components/AIModelTooltip';
import { PaginationBar } from '@/components/PaginationBar';
import { useTKA } from '@/components/TKAProvider';
import { apiAdminOfferMentoring } from '@/lib/payments-api';
import {
  apiAdminListStudentsAnalytics,
  loadLocalAdminStudentAnalytics,
  type AdminStudentAnalyticsDTO,
} from '@/lib/study-planner-api';

type AttentionTier = 'CRITICAL' | 'WATCH' | 'STABLE' | 'NEW';

function classifyAttention(row: AdminStudentAnalyticsDTO): {
  tier: AttentionTier;
  label: string;
  tone: string;
  rank: number;
} {
  if (row.latest_score === null) {
    return { tier: 'NEW', label: 'Belum Try Out', tone: 'bg-[#F1F5F9] text-[#64748B]', rank: 3 };
  }
  if (row.latest_score < 55 || (row.weakest_competency && row.weakest_competency.score < 55)) {
    return { tier: 'CRITICAL', label: 'Perlu Perhatian', tone: 'bg-[#FEF2F2] text-[#B91C1C]', rank: 0 };
  }
  if (row.latest_score < 75 || (row.weakest_competency && row.weakest_competency.score < 75)) {
    return { tier: 'WATCH', label: 'Perlu Penguatan', tone: 'bg-[#FFFBEB] text-[#B45309]', rank: 1 };
  }
  return { tier: 'STABLE', label: 'Stabil', tone: 'bg-[#ECFDF5] text-[#047857]', rank: 2 };
}

function predicateTone(predicate: string | null): string {
  const p = (predicate || '').toLowerCase();
  if (p.includes('istimewa')) return 'bg-[#ECFDF5] text-[#047857]';
  if (p.includes('baik')) return 'bg-[#EFF6FF] text-[#1D4ED8]';
  if (p.includes('memadai') || p.includes('cukup')) return 'bg-[#FFFBEB] text-[#B45309]';
  if (p.includes('kurang') || p.includes('perlu')) return 'bg-[#FEF2F2] text-[#B91C1C]';
  return 'bg-[#F1F5F9] text-[#475569]';
}

export default function CMSSiswaMatrixPage() {
  const { currentUser } = useTKA();
  const isSuperAdmin = currentUser?.role === 'super_admin';
  const [rows, setRows] = useState<AdminStudentAnalyticsDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState<'ALL' | 'SMA' | 'SMP' | 'SD'>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'CRITICAL' | 'WATCH' | 'STABLE' | 'UNTESTED'
  >('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [selectedStudent, setSelectedStudent] = useState<AdminStudentAnalyticsDTO | null>(null);

  // Proactive "Tawarkan Bantuan" modal
  const [offerStudent, setOfferStudent] = useState<AdminStudentAnalyticsDTO | null>(null);
  const [offerSchedule, setOfferSchedule] = useState('Rabu, 07 Jan 2027 • 15:30 WIB');
  const [offerTopic, setOfferTopic] = useState('');
  const [offerLink, setOfferLink] = useState('https://meet.google.com/garuda-bimbingan');
  const [offerNote, setOfferNote] = useState('');
  const [sendingOffer, setSendingOffer] = useState(false);
  const [offerNotice, setOfferNotice] = useState<string | null>(null);

  const openOfferModal = (row: AdminStudentAnalyticsDTO) => {
    setOfferStudent(row);
    const weakText = row.weakest_competency
      ? `Penguatan ${row.weakest_competency.subject_name} (${row.weakest_competency.competency_name}, capaian ${Math.round(row.weakest_competency.score)}%)`
      : row.latest_score !== null
      ? `Pendampingan evaluasi hasil Try Out (skor ${row.latest_score}/100)`
      : 'Persiapan Try Out TKA pertama dan pemetaan target belajar';
    setOfferTopic(weakText);
    setOfferNote(
      `Halo ${row.full_name.split(' ')[0]}, saya melihat hasil latihan terakhirmu dan siap membantu membedah soal-soal yang masih menantang.`
    );
  };

  const handleSendOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerStudent || sendingOffer || offerTopic.trim().length < 5) return;
    setSendingOffer(true);
    setOfferNotice(null);
    const res = await apiAdminOfferMentoring({
      student_id: offerStudent.student_id,
      mentor_type: 'TEACHER',
      proposed_schedule: offerSchedule.trim() || 'Jadwal fleksibel',
      topic_note: offerTopic.trim(),
      meeting_link: offerLink.trim() || null,
      counselor_note: offerNote.trim() || null,
    });
    if (res.ok) {
      setOfferNotice(
        `Tawaran bantuan berhasil dikirim ke ${offerStudent.full_name}. Siswa langsung menerima notifikasi di lonceng & menu Bimbingan.`
      );
      setOfferStudent(null);
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('gc-mentoring-updated'));
      void loadAnalytics();
    } else {
      setOfferNotice(res.detail || 'Gagal mengirim tawaran bantuan.');
    }
    setSendingOffer(false);
  };

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    const res = await apiAdminListStudentsAnalytics();
    if (res.ok) {
      setRows(res.data);
    } else if (res.unreachable) {
      setRows(loadLocalAdminStudentAnalytics());
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((row) => {
        if (levelFilter !== 'ALL' && row.level_code.toUpperCase() !== levelFilter) return false;
        const att = classifyAttention(row);
        if (statusFilter === 'CRITICAL' && att.tier !== 'CRITICAL') return false;
        if (statusFilter === 'WATCH' && att.tier !== 'WATCH') return false;
        if (statusFilter === 'STABLE' && att.tier !== 'STABLE') return false;
        if (statusFilter === 'UNTESTED' && att.tier !== 'NEW') return false;
        if (q) {
          const hay =
            `${row.full_name} ${row.email ?? ''} ${row.level_code} ${row.grade_name} ${row.target_program_label}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const ra = classifyAttention(a).rank;
        const rb = classifyAttention(b).rank;
        if (ra !== rb) return ra - rb;
        return (a.latest_score ?? 999) - (b.latest_score ?? 999);
      });
  }, [levelFilter, query, rows, statusFilter]);

  const summary = useMemo(() => {
    const tested = rows.filter((r) => r.latest_score !== null);
    const avgScore =
      tested.length > 0
        ? Math.round(
            (tested.reduce((acc, r) => acc + (r.latest_score ?? 0), 0) / tested.length) * 10
          ) / 10
        : 0;
    const totalRemCompleted = rows.reduce((acc, r) => acc + r.remediation_completed, 0);
    const needFollowUp = rows.filter((r) => classifyAttention(r).tier === 'CRITICAL').length;

    return {
      total: rows.length,
      tested: tested.length,
      avgScore,
      totalRemCompleted,
      needFollowUp,
    };
  }, [rows]);

  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredRows.length / pageSize)));
  const paginatedRows = filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Analitik &amp; Manajemen Siswa
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
              Pantau hasil try out aktual, progres latihan variasi adaptif, target studi, dan permintaan bimbingan setiap siswa.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              onClick={loadAnalytics}
              className="min-h-[40px] px-4 py-2 rounded-full bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-xs font-bold text-[#0F172A] cursor-pointer"
            >
              Muat Ulang Data
            </button>
            {isSuperAdmin && (
              <Link
                href="/cms/paket-ujian/hasil"
                className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-full bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-bold"
              >
                Monitoring Rapor →
              </Link>
            )}
            <Link
              href="/cms/bimbingan"
              className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold"
            >
              Kelola Bimbingan →
            </Link>
          </div>
        </div>

        {offerNotice && (
          <div
            role="status"
            className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-xs sm:text-sm font-semibold text-[#047857] flex items-center justify-between gap-3"
          >
            <span>{offerNotice}</span>
            <button
              type="button"
              onClick={() => setOfferNotice(null)}
              className="font-bold cursor-pointer"
              aria-label="Tutup"
            >
              ×
            </button>
          </div>
        )}

        {/* 4 Clear KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-2xl px-5 py-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-bold text-[#64748B]">Total Siswa Aktif</p>
            <p className="text-2xl font-extrabold text-[#0F172A] tabular-nums-mono mt-1">
              {summary.total}
            </p>
          </div>
          <div className="bg-white rounded-2xl px-5 py-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-bold text-[#0F766E]">Rata-Rata Skor Try Out</p>
            <p className="text-2xl font-extrabold text-[#0F766E] tabular-nums-mono mt-1">
              {summary.tested > 0 ? `${summary.avgScore}/100` : '—'}
            </p>
          </div>
          <div className="bg-white rounded-2xl px-5 py-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-bold text-[#1D4ED8]">Sesi Remediasi Selesai</p>
            <p className="text-2xl font-extrabold text-[#1D4ED8] tabular-nums-mono mt-1">
              {summary.totalRemCompleted}
            </p>
          </div>
          <div className="bg-white rounded-2xl px-5 py-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-bold text-[#B91C1C]">Perlu Pendampingan</p>
            <p className="text-2xl font-extrabold text-[#B91C1C] tabular-nums-mono mt-1">
              {summary.needFollowUp}
            </p>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white rounded-2xl p-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="lg:col-span-2">
            <label htmlFor="stu-search" className="block text-xs font-bold text-[#0F172A] mb-1">
              Cari Nama, Email, Kelas, atau Target Prodi
            </label>
            <input
              id="stu-search"
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Ketik nama siswa atau program studi..."
              className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
            />
          </div>
          <div>
            <label htmlFor="stu-jenjang" className="block text-xs font-bold text-[#0F172A] mb-1">
              Jenjang
            </label>
            <select
              id="stu-jenjang"
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value as 'ALL' | 'SMA' | 'SMP' | 'SD');
                setPage(1);
              }}
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
            >
              <option value="ALL">Semua Jenjang</option>
              <option value="SMA">SMA / SMK</option>
              <option value="SMP">SMP / MTs</option>
              <option value="SD">SD / MI</option>
            </select>
          </div>
          <div>
            <label htmlFor="stu-status" className="block text-xs font-bold text-[#0F172A] mb-1">
              Status Pemantauan
            </label>
            <select
              id="stu-status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(
                  e.target.value as 'ALL' | 'CRITICAL' | 'WATCH' | 'STABLE' | 'UNTESTED'
                );
                setPage(1);
              }}
              className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
            >
              <option value="ALL">Semua Siswa</option>
              <option value="CRITICAL">Perlu Perhatian (&lt; 55)</option>
              <option value="WATCH">Perlu Penguatan (55–74)</option>
              <option value="STABLE">Stabil (≥ 75)</option>
              <option value="UNTESTED">Belum Try Out</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Memuat matriks analitik siswa...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 text-center space-y-3 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-base font-extrabold text-[#0F172A]">
              Tidak ada siswa yang sesuai filter.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setLevelFilter('ALL');
                setStatusFilter('ALL');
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
              {paginatedRows.map((row) => (
                <div
                  key={row.student_id}
                  className="bg-white rounded-2xl p-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)] space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0F172A] truncate">
                        {row.full_name}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {row.level_code} {row.grade_name ? `• ${row.grade_name}` : ''}
                      </p>
                    </div>
                    {row.latest_score !== null ? (
                      <span
                        className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold tabular-nums-mono ${predicateTone(
                          row.latest_predicate
                        )}`}
                      >
                        {row.latest_score} ({row.latest_predicate || 'Selesai'})
                      </span>
                    ) : (
                      <span className="shrink-0 px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-xs font-bold text-[#64748B]">
                        Belum Ujian
                      </span>
                    )}
                  </div>

                  <div className="text-xs text-[#475569] space-y-1">
                    {row.weakest_competency && (
                      <p className="text-[#B91C1C] font-semibold">
                        Fokus: {row.weakest_competency.competency_name} (
                        {Math.round(row.weakest_competency.score)}%)
                      </p>
                    )}
                    <p>
                      Remediasi: <strong>{row.remediation_completed}</strong> sesi selesai
                      {row.latest_remediation_score !== null
                        ? ` (terbaru ${Math.round(row.latest_remediation_score)}/100)`
                        : ''}
                    </p>
                    <p>
                      Target Studi: <strong>{row.target_program_label}</strong>
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openOfferModal(row)}
                      className="min-h-[42px] rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold cursor-pointer"
                    >
                      Tawarkan Bantuan
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedStudent(row)}
                      className="min-h-[42px] rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-[#0F172A] text-xs font-bold cursor-pointer"
                    >
                      Lihat Rapor
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Matrix Table (md+) */}
            <div className="hidden md:block bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs uppercase tracking-wider text-[#475569]">
                    <th className="py-4 px-5 font-extrabold">Siswa &amp; Jenjang</th>
                    <th className="py-4 px-4 font-extrabold">Status Perhatian</th>
                    <th className="py-4 px-4 font-extrabold">Rekap Nilai TO</th>
                    <th className="py-4 px-4 font-extrabold">Kompetensi Prioritas</th>
                    <th className="py-4 px-4 font-extrabold">Target &amp; Remediasi</th>
                    <th className="py-4 px-5 font-extrabold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {paginatedRows.map((row) => {
                    const att = classifyAttention(row);
                    return (
                    <tr key={row.student_id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-4 px-5">
                        <p className="font-extrabold text-[#0F172A] text-sm">{row.full_name}</p>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          {row.level_code} {row.grade_name ? `• ${row.grade_name}` : ''}
                          {row.email ? ` • ${row.email}` : ''}
                        </p>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold ${att.tone}`}
                        >
                          {att.tier === 'CRITICAL' && (
                            <span className="w-2 h-2 rounded-full bg-[#B91C1C] animate-pulse" aria-hidden="true" />
                          )}
                          {att.label}
                        </span>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        {row.latest_score !== null ? (
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-base font-extrabold tabular-nums-mono text-[#0F172A]">
                                {row.latest_score}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${predicateTone(
                                  row.latest_predicate
                                )}`}
                              >
                                {row.latest_predicate || 'Tersedia'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#64748B] mt-0.5">
                              {row.attempts_count}× try out selesai
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs font-semibold text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        {row.weakest_competency ? (
                          <div>
                            <p className="text-xs font-extrabold text-[#B91C1C]">
                              {row.weakest_competency.competency_name}
                            </p>
                            <p className="text-[11px] text-[#64748B]">
                              {row.weakest_competency.subject_name} •{' '}
                              {Math.round(row.weakest_competency.score)}%
                            </p>
                          </div>
                        ) : (
                          <span className="text-xs text-[#94A3B8]">—</span>
                        )}
                      </td>
                      <td className="py-4 px-4">
                        <p className="text-xs font-bold text-[#0F172A]">
                          {row.target_program_label}
                        </p>
                        <p className="text-[11px] text-[#64748B] mt-0.5">
                          Remediasi: {row.remediation_completed} selesai
                          {row.mentoring_requests_count > 0
                            ? ` • ${row.mentoring_requests_count} bimbingan`
                            : ''}
                        </p>
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openOfferModal(row)}
                            className="min-h-[36px] inline-flex items-center px-3.5 py-1.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold cursor-pointer transition-colors"
                          >
                            Tawarkan Bantuan
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedStudent(row)}
                            className="min-h-[36px] inline-flex items-center px-3.5 py-1.5 rounded-full bg-white hover:bg-[#F8FAFC] text-[#0F172A] border border-[#CBD5E1] text-xs font-bold cursor-pointer transition-colors"
                          >
                            Rapor
                          </button>
                        </div>
                      </td>
                    </tr>
                  );})}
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

        {/* Student Strategy & Remediation Detail Modal */}
        {selectedStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/50"
              onClick={() => setSelectedStudent(null)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Detail analitik ${selectedStudent.full_name}`}
              className="relative z-10 w-full max-w-2xl max-h-[88vh] overflow-y-auto bg-white rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5"
            >
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
                <div>
                  <p className="text-xs font-bold text-[#B91C1C]">
                    {selectedStudent.level_code}{' '}
                    {selectedStudent.grade_name ? `• ${selectedStudent.grade_name}` : ''}
                  </p>
                  <h2 className="text-xl font-extrabold text-[#0F172A]">
                    {selectedStudent.full_name}
                  </h2>
                  {selectedStudent.email && (
                    <p className="text-xs text-[#64748B]">{selectedStudent.email}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-[#F1F5F9] text-[#475569] font-bold cursor-pointer"
                >
                  ×
                </button>
              </div>

              {/* Compact Metrics Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="rounded-2xl bg-[#FFF5F5] p-3">
                  <p className="text-[11px] font-bold text-[#64748B]">Skor Try Out</p>
                  <p className="text-xl font-black text-[#B91C1C] tabular-nums-mono mt-0.5">
                    {selectedStudent.latest_score !== null
                      ? `${selectedStudent.latest_score}`
                      : '—'}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#ECFDF5] p-3">
                  <p className="text-[11px] font-bold text-[#64748B]">Remediasi Selesai</p>
                  <p className="text-xl font-black text-[#047857] tabular-nums-mono mt-0.5">
                    {selectedStudent.remediation_completed}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F8FAFC] p-3">
                  <p className="text-[11px] font-bold text-[#64748B]">Skor Remediasi</p>
                  <p className="text-xl font-black text-[#0F172A] tabular-nums-mono mt-0.5">
                    {selectedStudent.latest_remediation_score !== null
                      ? `${Math.round(selectedStudent.latest_remediation_score)}`
                      : '—'}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#F8FAFC] p-3">
                  <p className="text-[11px] font-bold text-[#64748B]">Target Studi</p>
                  <p className="text-xs font-extrabold text-[#0F172A] mt-1.5 line-clamp-2">
                    {selectedStudent.target_program_label}
                  </p>
                </div>
              </div>

              {/* Competency Gaps */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-extrabold text-[#0F172A]">
                  Peta Capaian Kompetensi Try Out Terakhir
                </h3>
                {selectedStudent.competency_gaps.length > 0 ? (
                  <div className="divide-y divide-[#F1F5F9] text-sm">
                    {selectedStudent.competency_gaps.map((g) => (
                      <div
                        key={g.competency_id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="font-bold text-[#0F172A]">{g.competency_name}</p>
                          <p className="text-xs text-[#64748B]">
                            {g.subject_name} • {g.correct_count}/{g.question_count} benar
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums-mono ${
                            g.score < 60
                              ? 'bg-[#FEF2F2] text-[#B91C1C]'
                              : g.score < 80
                              ? 'bg-[#FFFBEB] text-[#B45309]'
                              : 'bg-[#ECFDF5] text-[#047857]'
                          }`}
                        >
                          {Math.round(g.score)}%
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#64748B]">
                    Siswa belum memiliki hasil try out yang dinilai.
                  </p>
                )}
              </div>

              {/* Non-Clinical Study Strategy Notes */}
              {selectedStudent.study_strategy_notes.length > 0 && (
                <div className="space-y-2.5 pt-3 border-t border-[#F1F5F9]">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-extrabold text-[#0F172A]">
                      Catatan Strategi Pengerjaan (Non-Klinis)
                    </h3>
                    <AIModelTooltip variant="result_analysis" />
                  </div>
                  <div className="divide-y divide-[#F1F5F9]">
                    {selectedStudent.study_strategy_notes.map((n, i) => (
                      <div key={i} className="py-2.5 first:pt-0 last:pb-0 space-y-1">
                        <p className="text-xs font-extrabold text-[#0F172A]">
                          [{n.category}] {n.title}
                        </p>
                        <p className="text-xs text-[#475569]">{n.observation}</p>
                        <p className="text-xs font-semibold text-[#0F766E]">
                          Saran pendampingan: {n.action}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-3 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#64748B]">
                  Catatan ini membantu pendampingan belajar guru dan bukan penilaian psikologis klinis.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const stu = selectedStudent;
                      setSelectedStudent(null);
                      openOfferModal(stu);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Tawarkan Bantuan
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedStudent(null)}
                    className="min-h-[40px] px-5 rounded-xl bg-[#0F172A] text-white text-xs font-bold cursor-pointer"
                  >
                    Tutup
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Proactive Teacher Offer Modal ("Tawarkan Bantuan") */}
        {offerStudent && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/50"
              onClick={() => setOfferStudent(null)}
              aria-hidden="true"
            />
            <form
              onSubmit={handleSendOffer}
              role="dialog"
              aria-modal="true"
              aria-label={`Tawarkan bantuan ke ${offerStudent.full_name}`}
              className="relative z-10 w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                <div>
                  <p className="text-xs font-extrabold text-[#B91C1C]">Tawaran Bimbingan Proaktif</p>
                  <h3 className="text-lg font-extrabold text-[#0F172A] mt-0.5">
                    {offerStudent.full_name}
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    {offerStudent.level_code}
                    {offerStudent.latest_score !== null
                      ? ` • Skor Try Out terakhir: ${offerStudent.latest_score}/100`
                      : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOfferStudent(null)}
                  className="min-h-[34px] min-w-[34px] rounded-xl bg-[#F1F5F9] text-[#475569] font-bold cursor-pointer"
                >
                  ×
                </button>
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <label htmlFor="offer-topic" className="block text-xs font-bold text-[#334155] mb-1">
                    Fokus / Topik Bantuan
                  </label>
                  <input
                    id="offer-topic"
                    type="text"
                    required
                    minLength={5}
                    value={offerTopic}
                    onChange={(e) => setOfferTopic(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="offer-sched" className="block text-xs font-bold text-[#334155] mb-1">
                    Usulan Jadwal Bimbingan
                  </label>
                  <input
                    id="offer-sched"
                    type="text"
                    required
                    value={offerSchedule}
                    onChange={(e) => setOfferSchedule(e.target.value)}
                    placeholder="Contoh: Rabu, 07 Jan 2027 • 15:30 WIB"
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="offer-link" className="block text-xs font-bold text-[#334155] mb-1">
                    Tautan Pertemuan / Lokasi (Opsional)
                  </label>
                  <input
                    id="offer-link"
                    type="text"
                    value={offerLink}
                    onChange={(e) => setOfferLink(e.target.value)}
                    placeholder="https://meet.google.com/..."
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="offer-note" className="block text-xs font-bold text-[#334155] mb-1">
                    Pesan untuk Siswa
                  </label>
                  <textarea
                    id="offer-note"
                    rows={3}
                    value={offerNote}
                    onChange={(e) => setOfferNote(e.target.value)}
                    className="w-full rounded-xl border border-[#CBD5E1] p-3 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setOfferStudent(null)}
                  className="min-h-[42px] px-4 rounded-xl bg-[#F1F5F9] text-xs font-bold text-[#334155] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={sendingOffer || offerTopic.trim().length < 5}
                  className="min-h-[42px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {sendingOffer ? 'Mengirim...' : 'Kirim Tawaran Bantuan →'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
