'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { formatJakartaDateTime } from '@/lib/tryout-packages-api';
import {
  apiAdminApproveRegrade,
  apiAdminCreateRegradeRequest,
  apiAdminGetResultActivitySummary,
  apiAdminGetResultDetail,
  apiAdminListResults,
  apiAdminRejectRegrade,
  apiAdminRescoreAttempt,
  FALLBACK_ACTIVITY_SUMMARY,
  formatDurationMMSS,
  formatScoreDecimal,
  labelResultState,
  loadLocalCanonicalResults,
  saveLocalCanonicalResults,
  toneResultState,
  type CanonicalResultDTO,
  type ResultActivitySummaryDTO,
} from '@/lib/results-api';

export default function CMSHasilEvaluasiPage() {
  const { currentUser } = useTKA();
  const isAdmin = currentUser?.role === 'super_admin';

  const [rows, setRows] = useState<CanonicalResultDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [stateFilter, setStateFilter] = useState<'ALL' | 'READY' | 'PENDING' | 'FAILED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Detail & Regrade Drawer
  const [selected, setSelected] = useState<CanonicalResultDTO | null>(null);
  const [activitySummary, setActivitySummary] = useState<ResultActivitySummaryDTO | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [regradeReason, setRegradeReason] = useState('');
  const [regradePolicy, setRegradePolicy] = useState('EXACT_MATCH_V1');
  const [submittingRegrade, setSubmittingRegrade] = useState(false);
  const [actingRequestId, setActingRequestId] = useState<string | null>(null);
  const [rescoringId, setRescoringId] = useState<string | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    const res = await apiAdminListResults();
    if (res.ok) {
      setRows(res.data);
    } else if (res.unreachable) {
      setRows(loadLocalCanonicalResults());
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  const openDetail = async (row: CanonicalResultDTO) => {
    setSelected(row);
    setActivitySummary(null);
    setRegradeReason('');
    setFeedback(null);
    if (!row.result_id) return;

    setLoadingDetail(true);
    const [detRes, actRes] = await Promise.all([
      apiAdminGetResultDetail(row.result_id),
      apiAdminGetResultActivitySummary(row.result_id),
    ]);
    if (detRes.ok) setSelected(detRes.data);
    if (actRes.ok) {
      setActivitySummary(actRes.data);
    } else if (actRes.unreachable) {
      setActivitySummary({ ...FALLBACK_ACTIVITY_SUMMARY, result_id: row.result_id });
    }
    setLoadingDetail(false);
  };

  const handleRescore = async (row: CanonicalResultDTO) => {
    if (!isAdmin) return;
    setRescoringId(row.attempt_id);
    setFeedback(null);
    const res = await apiAdminRescoreAttempt(row.attempt_id);
    if (res.ok) {
      setRows((prev) => prev.map((r) => (r.attempt_id === row.attempt_id ? res.data : r)));
      if (selected?.attempt_id === row.attempt_id) setSelected(res.data);
      setFeedback({ type: 'ok', text: `Penilaian ulang untuk ${row.student_name ?? 'peserta'} selesai.` });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setRescoringId(null);
  };

  const handleRequestRegrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected?.result_id || regradeReason.trim().length < 5) return;
    setSubmittingRegrade(true);
    setFeedback(null);
    const res = await apiAdminCreateRegradeRequest(selected.result_id, {
      proposed_policy: regradePolicy,
      reason: regradeReason.trim(),
    });
    if (res.ok) {
      const detRes = await apiAdminGetResultDetail(selected.result_id);
      if (detRes.ok) setSelected(detRes.data);
      setRegradeReason('');
      setFeedback({
        type: 'ok',
        text: 'Pengajuan penilaian ulang (regrade) dicatat. Menunggu persetujuan Admin.',
      });
    } else if (res.unreachable) {
      const newReq = {
        id: `rg-${Date.now()}`,
        result_id: selected.result_id,
        proposed_policy: regradePolicy,
        reason: regradeReason.trim(),
        status: 'PENDING' as const,
        requested_by_name: currentUser?.name ?? 'Admin',
        created_at: new Date().toISOString(),
      };
      const updatedSelected: CanonicalResultDTO = {
        ...selected,
        regrade_requests: [newReq, ...(selected.regrade_requests ?? [])],
      };
      setSelected(updatedSelected);
      const nextRows = rows.map((r) => (r.attempt_id === updatedSelected.attempt_id ? updatedSelected : r));
      setRows(nextRows);
      saveLocalCanonicalResults(nextRows);
      setRegradeReason('');
      setFeedback({
        type: 'ok',
        text: 'Pengajuan penilaian ulang (regrade) dicatat. Menunggu persetujuan Admin.',
      });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setSubmittingRegrade(false);
  };

  const handleApproveRegrade = async (reqId: string) => {
    if (!isAdmin || !selected) return;
    setActingRequestId(reqId);
    setFeedback(null);
    const res = await apiAdminApproveRegrade(reqId, 'Disetujui oleh Admin setelah audit kunci & jawaban.');
    if (res.ok) {
      setSelected(res.data.result);
      setRows((prev) =>
        prev.map((r) => (r.attempt_id === res.data.result.attempt_id ? res.data.result : r))
      );
      setFeedback({
        type: 'ok',
        text: `Penilaian ulang disetujui. Versi hasil baru (v${res.data.result.result_version}) aktif; versi lama tetap tersimpan.`,
      });
    } else if (res.unreachable) {
      const nextVer = (selected.result_version ?? 1) + 1;
      const newResId = `${selected.result_id}-v${nextVer}`;
      const updatedReqs = (selected.regrade_requests ?? []).map((rq) =>
        rq.id === reqId
          ? {
              ...rq,
              status: 'APPROVED' as const,
              approved_by_name: currentUser?.name ?? 'Admin',
              decision_note: 'Disetujui dan dihitung versi baru.',
              diff_summary: {
                old_version: selected.result_version ?? 1,
                new_version: nextVer,
                old_score: selected.score ?? 0,
                new_score: selected.score ?? 0,
                score_delta: 0,
                policy: rq.proposed_policy,
              },
              new_result_id: newResId,
              decided_at: new Date().toISOString(),
            }
          : rq
      );
      const updatedVersions = [
        {
          result_id: newResId,
          result_version: nextVer,
          scoring_policy: selected.scoring_policy,
          state: 'READY' as const,
          score: selected.score,
          is_current: true,
          scored_at: new Date().toISOString(),
        },
        ...(selected.versions ?? []).map((v) => ({
          ...v,
          is_current: false,
          state: 'SUPERSEDED' as const,
        })),
      ];
      const updatedSelected: CanonicalResultDTO = {
        ...selected,
        result_id: newResId,
        result_version: nextVer,
        versions: updatedVersions,
        regrade_requests: updatedReqs,
      };
      setSelected(updatedSelected);
      const nextRows = rows.map((r) => (r.attempt_id === updatedSelected.attempt_id ? updatedSelected : r));
      setRows(nextRows);
      saveLocalCanonicalResults(nextRows);
      setFeedback({
        type: 'ok',
        text: `Penilaian ulang disetujui. Versi hasil baru (v${nextVer}) aktif dan versi sebelumnya tetap tersimpan.`,
      });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setActingRequestId(null);
  };

  const handleRejectRegrade = async (reqId: string) => {
    if (!isAdmin || !selected) return;
    setActingRequestId(reqId);
    setFeedback(null);
    const res = await apiAdminRejectRegrade(reqId, 'Tidak ditemukan selisih kebijakan skoring.');
    if (res.ok) {
      if (selected.result_id) {
        const detRes = await apiAdminGetResultDetail(selected.result_id);
        if (detRes.ok) setSelected(detRes.data);
      }
      setFeedback({ type: 'ok', text: 'Pengajuan penilaian ulang ditolak.' });
    } else if (res.unreachable) {
      const updatedReqs = (selected.regrade_requests ?? []).map((rq) =>
        rq.id === reqId
          ? {
              ...rq,
              status: 'REJECTED' as const,
              approved_by_name: currentUser?.name ?? 'Admin',
              decision_note: 'Ditolak oleh Admin.',
              decided_at: new Date().toISOString(),
            }
          : rq
      );
      const updatedSelected = { ...selected, regrade_requests: updatedReqs };
      setSelected(updatedSelected);
      const nextRows = rows.map((r) => (r.attempt_id === updatedSelected.attempt_id ? updatedSelected : r));
      setRows(nextRows);
      saveLocalCanonicalResults(nextRows);
      setFeedback({ type: 'ok', text: 'Pengajuan penilaian ulang ditolak.' });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setActingRequestId(null);
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((r) => {
      if (stateFilter !== 'ALL' && r.state !== stateFilter) return false;
      if (q) {
        const hay = `${r.student_name ?? ''} ${r.student_email ?? ''} ${r.package_title} ${r.package_code}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rows, searchQuery, stateFilter]);

  const readyCount = rows.filter((r) => r.state === 'READY').length;
  const failedOrPendingCount = rows.filter((r) => r.state === 'FAILED' || r.state === 'PENDING').length;
  const avgScore = useMemo(() => {
    const scored = rows.filter((r) => r.state === 'READY' && r.score !== null);
    if (scored.length === 0) return null;
    const sum = scored.reduce((acc, r) => acc + (r.score ?? 0), 0);
    return Math.round((sum / scored.length) * 100) / 100;
  }, [rows]);

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6">
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B]">
              <Link href="/cms/paket-ujian" className="hover:text-[#B91C1C]">
                Paket Try Out
              </Link>
              <span>/</span>
              <span className="text-[#0F172A]">Hasil &amp; Evaluasi</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Hasil &amp; Evaluasi Peserta
            </h1>
            <p className="text-sm text-[#475569]">
              Hasil penilaian deterministik identik dengan rapor siswa, dilengkapi bukti aktivitas dan alur regrade berversi.
            </p>
          </div>

          <button
            type="button"
            onClick={loadList}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#CBD5E1] text-sm font-bold text-[#0F172A] hover:text-[#B91C1C] cursor-pointer shrink-0"
          >
            Muat Ulang
          </button>
        </section>

        {feedback && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3 text-sm font-semibold ${
              feedback.type === 'ok'
                ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]'
                : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {/* 3 Compact KPI Tiles */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="rounded-2xl bg-white px-5 py-4 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-xs font-bold text-[#64748B]">Selesai Dinilai</p>
            <p className="text-2xl font-extrabold text-[#047857] tabular-nums-mono mt-1">
              {readyCount}
            </p>
          </div>
          <div className="rounded-2xl bg-white px-5 py-4 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-xs font-bold text-[#64748B]">Rata-Rata Skor Aktual</p>
            <p className="text-2xl font-extrabold text-[#B91C1C] tabular-nums-mono mt-1">
              {avgScore !== null ? `${formatScoreDecimal(avgScore)}/100` : '—'}
            </p>
          </div>
          <div className="rounded-2xl bg-white px-5 py-4 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-xs font-bold text-[#64748B]">Menunggu / Perlu Penilaian Ulang</p>
            <p className="text-2xl font-extrabold text-[#0F172A] tabular-nums-mono mt-1">
              {failedOrPendingCount}
            </p>
          </div>
        </section>

        {/* Canonical Results Matrix */}
        <section className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#F1F5F9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'ALL', label: `Semua (${rows.length})` },
                  { id: 'READY', label: `Selesai (${readyCount})` },
                  { id: 'PENDING', label: 'Menunggu' },
                  { id: 'FAILED', label: 'Gagal' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStateFilter(f.id)}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                    stateFilter === f.id
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari siswa atau paket..."
              className="min-h-[38px] rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs sm:text-sm text-[#0F172A] focus:outline-none focus:border-[#B91C1C] sm:w-64"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 px-4 font-extrabold">Peserta</th>
                  <th className="py-3 px-3 font-extrabold">Paket Try Out</th>
                  <th className="py-3 px-3 font-extrabold">Versi</th>
                  <th className="py-3 px-3 font-extrabold text-right">B / S / K</th>
                  <th className="py-3 px-3 font-extrabold text-right">Skor</th>
                  <th className="py-3 px-3 font-extrabold">Status</th>
                  <th className="py-3 px-4 font-extrabold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#64748B]">
                      Memuat daftar hasil evaluasi...
                    </td>
                  </tr>
                ) : filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[#64748B]">
                      Belum ada hasil try out yang cocok dengan filter ini.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => (
                    <tr key={row.attempt_id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-[#0F172A]">{row.student_name ?? 'Peserta'}</p>
                        <p className="text-[11px] text-[#64748B]">{row.student_email ?? '—'}</p>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-bold text-[#0F172A]">{row.package_title}</p>
                        <p className="text-[11px] text-[#64748B]">
                          {row.package_code} • Durasi {formatDurationMMSS(row.duration_seconds)}
                        </p>
                      </td>
                      <td className="py-3.5 px-3 font-semibold text-[#475569] tabular-nums-mono whitespace-nowrap">
                        {row.result_version ? `v${row.result_version}` : '—'}
                      </td>
                      <td className="py-3.5 px-3 text-right font-bold tabular-nums-mono whitespace-nowrap">
                        {row.counts ? (
                          <span>
                            <span className="text-[#047857]">{row.counts.correct}</span>
                            {' / '}
                            <span className="text-[#B91C1C]">{row.counts.incorrect}</span>
                            {' / '}
                            <span className="text-[#64748B]">{row.counts.unanswered}</span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {row.state === 'READY' && row.score !== null ? (
                          <span className="font-extrabold text-[#B91C1C] tabular-nums-mono">
                            {formatScoreDecimal(row.score)}{' '}
                            <span className="text-[11px] font-semibold text-[#64748B]">
                              ({row.predicate})
                            </span>
                          </span>
                        ) : (
                          <span className="text-[#64748B]">—</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold ${toneResultState(
                            row.state
                          )}`}
                        >
                          {labelResultState(row.state)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openDetail(row)}
                            className="min-h-[34px] px-3 py-1 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-bold cursor-pointer"
                          >
                            Rincian &amp; Bukti
                          </button>
                          {isAdmin && row.state !== 'READY' && (
                            <button
                              type="button"
                              onClick={() => handleRescore(row)}
                              disabled={rescoringId === row.attempt_id}
                              className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#B91C1C] text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              {rescoringId === row.attempt_id ? '...' : 'Nilai Ulang'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Canonical Detail, Activity Evidence & Audited Regrade Modal */}
        {selected && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/60"
              onClick={() => setSelected(null)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Rincian hasil evaluasi peserta"
              className="relative z-10 w-full max-w-3xl max-h-[90vh] overflow-y-auto tka-scroll bg-white rounded-3xl shadow-2xl p-6 space-y-6"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#F1F5F9] pb-4">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                    Rapor Kanonik • Versi Hasil v{selected.result_version ?? 1}
                  </p>
                  <h2 className="text-xl font-extrabold text-[#0F172A] mt-0.5">
                    {selected.student_name ?? 'Peserta'} — {selected.package_title}
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Kebijakan skoring: {selected.scoring_policy} • Selesai:{' '}
                    {formatJakartaDateTime(selected.submitted_at)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#475569] font-bold cursor-pointer"
                >
                  ×
                </button>
              </div>

              {loadingDetail ? (
                <p className="text-sm text-[#64748B] py-4 text-center">Memuat rincian hasil...</p>
              ) : (
                <>
                  {/* Identical Canonical Score & Subject Breakdowns (RES-008) */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                    <div className="md:col-span-4 rounded-2xl bg-[#FFF5F5] p-4 text-center flex flex-col justify-center">
                      <p className="text-xs font-bold text-[#475569]">Skor Kanonik</p>
                      <p className="text-4xl font-black text-[#B91C1C] tabular-nums-mono mt-1">
                        {selected.score !== null ? formatScoreDecimal(selected.score) : '—'}
                      </p>
                      <p className="text-xs font-bold text-[#0F172A] mt-1">
                        {selected.predicate ?? labelResultState(selected.state)}
                      </p>
                      {selected.counts && (
                        <p className="text-[11px] text-[#64748B] mt-1.5">
                          {selected.counts.correct} benar • {selected.counts.incorrect} salah •{' '}
                          {selected.counts.unanswered} kosong
                        </p>
                      )}
                    </div>

                    <div className="md:col-span-8 space-y-2">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                        Capaian per Mata Pelajaran
                      </p>
                      <div className="divide-y divide-[#F1F5F9] text-sm">
                        {selected.subject_breakdowns.map((s) => (
                          <div key={s.dimension_id} className="py-2 flex items-center justify-between gap-2">
                            <span className="font-bold text-[#0F172A]">{s.label}</span>
                            <span className="font-extrabold text-[#B91C1C] tabular-nums-mono">
                              {formatScoreDecimal(s.score)}%{' '}
                              <span className="text-xs font-normal text-[#64748B]">
                                ({s.correct_count}/{s.question_count})
                              </span>
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Behavioral Evidence & Quality Flags (RES-010 — Zero clinical inference) */}
                  {activitySummary && (
                    <div className="rounded-2xl bg-[#F8FAFC] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#0F172A]">
                          Ringkasan Aktivitas &amp; Kualitas Log
                        </h3>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            activitySummary.quality_flags.event_log_incomplete
                              ? 'bg-[#FFFBEB] text-[#B45309]'
                              : 'bg-[#ECFDF5] text-[#047857]'
                          }`}
                        >
                          {activitySummary.quality_flags.event_log_incomplete
                            ? 'Log aktivitas tidak lengkap (skor dari jawaban tetap sah)'
                            : 'Log aktivitas lengkap & terverifikasi'}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                        <div>
                          <p className="text-[#64748B]">Total Event</p>
                          <p className="font-extrabold text-[#0F172A] tabular-nums-mono">
                            {activitySummary.summary.total_events ?? 0}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#64748B]">Revisi Jawaban</p>
                          <p className="font-extrabold text-[#0F172A] tabular-nums-mono">
                            {activitySummary.summary.answer_revisions ?? 0}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#64748B]">Tanda Ragu-Ragu</p>
                          <p className="font-extrabold text-[#0F172A] tabular-nums-mono">
                            {activitySummary.summary.flag_changes ?? 0}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#64748B]">Rerata Waktu/Soal</p>
                          <p className="font-extrabold text-[#0F172A] tabular-nums-mono">
                            {activitySummary.summary.estimated_avg_seconds_per_question ?? 0} dtk
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Audited Regrade Workflow & Version History (RES-011) */}
                  <div className="space-y-3 border-t border-[#F1F5F9] pt-4">
                    <h3 className="text-sm font-extrabold text-[#0F172A]">
                      Riwayat Versi &amp; Pengajuan Penilaian Ulang (Regrade)
                    </h3>

                    {selected.versions && selected.versions.length > 0 && (
                      <div className="flex flex-wrap gap-2">
                        {selected.versions.map((v) => (
                          <span
                            key={v.result_id}
                            className={`px-3 py-1 rounded-full text-xs font-bold ${
                              v.is_current
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : 'bg-[#F1F5F9] text-[#64748B]'
                            }`}
                          >
                            v{v.result_version} • {v.score !== null ? `${formatScoreDecimal(v.score)}` : v.state}{' '}
                            {v.is_current ? '(Aktif)' : '(Arsip)'}
                          </span>
                        ))}
                      </div>
                    )}

                    {selected.regrade_requests && selected.regrade_requests.length > 0 && (
                      <div className="divide-y divide-[#F1F5F9] rounded-2xl border border-[#E2E8F0] px-4">
                        {selected.regrade_requests.map((rq) => (
                          <div key={rq.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="space-y-0.5">
                              <p className="font-bold text-[#0F172A]">
                                {rq.proposed_policy} — <span className="text-[#475569]">{rq.reason}</span>
                              </p>
                              <p className="text-[#64748B]">
                                Diajukan oleh {rq.requested_by_name} • {formatJakartaDateTime(rq.created_at)}
                                {rq.diff_summary
                                  ? ` • v${rq.diff_summary.old_version} → v${rq.diff_summary.new_version} (Δ ${rq.diff_summary.score_delta})`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {rq.status === 'PENDING' && isAdmin ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleApproveRegrade(rq.id)}
                                    disabled={actingRequestId === rq.id}
                                    className="min-h-[32px] px-3 py-1 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    Setujui
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRejectRegrade(rq.id)}
                                    disabled={actingRequestId === rq.id}
                                    className="min-h-[32px] px-3 py-1 rounded-lg bg-[#FEF2F2] text-[#B91C1C] font-bold cursor-pointer disabled:opacity-50"
                                  >
                                    Tolak
                                  </button>
                                </>
                              ) : (
                                <span
                                  className={`px-2.5 py-0.5 rounded-full font-bold ${
                                    rq.status === 'APPROVED'
                                      ? 'bg-[#ECFDF5] text-[#047857]'
                                      : rq.status === 'REJECTED'
                                      ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                      : 'bg-[#FFFBEB] text-[#B45309]'
                                  }`}
                                >
                                  {rq.status === 'APPROVED'
                                    ? 'Disetujui'
                                    : rq.status === 'REJECTED'
                                    ? 'Ditolak'
                                    : 'Menunggu Persetujuan'}
                                </span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {selected.result_id && (
                      <form onSubmit={handleRequestRegrade} className="space-y-2.5 pt-1">
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                          <select
                            aria-label="Kebijakan skoring usulan"
                            value={regradePolicy}
                            onChange={(e) => setRegradePolicy(e.target.value)}
                            className="sm:col-span-4 min-h-[40px] rounded-xl border border-[#CBD5E1] px-3 text-xs font-semibold text-[#0F172A]"
                          >
                            <option value="EXACT_MATCH_V1">EXACT_MATCH_V1</option>
                          </select>
                          <input
                            type="text"
                            required
                            minLength={5}
                            value={regradeReason}
                            onChange={(e) => setRegradeReason(e.target.value)}
                            placeholder="Alasan pengajuan penilaian ulang (min. 5 karakter)..."
                            className="sm:col-span-8 min-h-[40px] rounded-xl border border-[#CBD5E1] px-3 text-xs text-[#0F172A]"
                          />
                        </div>
                        <div className="flex justify-end">
                          <button
                            type="submit"
                            disabled={submittingRegrade || regradeReason.trim().length < 5}
                            className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {submittingRegrade ? 'Mengajukan...' : 'Ajukan Penilaian Ulang'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
