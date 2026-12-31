'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { IconClose, IconSearch } from '@/components/Icons';
import { formatJakartaDateTime } from '@/lib/tryout-packages-api';
import {
  apiAdminGetCbtAttempt,
  apiAdminInvalidateCbtAttempt,
  apiAdminListCbtAttempts,
  labelAttemptState,
  labelCbtEventType,
  labelScoringStatus,
  loadLocalAdminAttempts,
  toneAttemptState,
  type AdminCbtAttemptDetailDTO,
  type AdminCbtAttemptSummaryDTO,
  type CbtAttemptState,
} from '@/lib/cbt-api';

function CbtActivityLogContent() {
  const { currentUser } = useTKA();
  const [items, setItems] = useState<AdminCbtAttemptSummaryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [stateFilter, setStateFilter] = useState<'ALL' | CbtAttemptState>('ALL');
  const [query, setQuery] = useState('');

  const [detail, setDetail] = useState<AdminCbtAttemptDetailDTO | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [invalidateReason, setInvalidateReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadList = useCallback(async () => {
    setLoading(true);
    const res = await apiAdminListCbtAttempts({
      state: stateFilter !== 'ALL' ? stateFilter : undefined,
      query: query.trim() || undefined,
    });
    if (res.ok) {
      setItems(res.data);
    } else {
      const local = loadLocalAdminAttempts();
      const qLower = query.trim().toLowerCase();
      setItems(
        local.filter((x) => {
          if (stateFilter !== 'ALL' && x.state !== stateFilter) return false;
          if (qLower) {
            const hay = `${x.student_name} ${x.package_title} ${x.package_code}`.toLowerCase();
            if (!hay.includes(qLower)) return false;
          }
          return true;
        })
      );
    }
    setLoading(false);
  }, [query, stateFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadList();
    }, 150);
    return () => clearTimeout(t);
  }, [loadList]);

  const openDetail = async (attemptId: string) => {
    setDetailLoading(true);
    setInvalidateReason('');
    const res = await apiAdminGetCbtAttempt(attemptId);
    if (res.ok) {
      setDetail(res.data);
    } else {
      const found = items.find((i) => i.attempt_id === attemptId);
      if (found) {
        setDetail({
          attempt_id: found.attempt_id,
          student_name: found.student_name,
          student_email: found.student_email,
          package_code: found.package_code,
          package_title: found.package_title,
          package_version_no: found.package_version_no,
          attempt_no: found.attempt_no,
          state: found.state,
          scoring_status: found.scoring_status,
          started_at: found.started_at,
          deadline_at: found.deadline_at,
          submitted_at: found.submitted_at,
          invalidated_reason: found.invalidated_reason,
          final_answers_digest: null,
          questions_summary: [],
          events: [
            {
              id: 'ev-local-1',
              event_type: 'ATTEMPT_STARTED',
              question_position: null,
              server_received_at: found.started_at,
              late: false,
              payload: {},
            },
          ],
        });
      }
    }
    setDetailLoading(false);
  };

  const handleInvalidate = async () => {
    if (!detail) return;
    if (invalidateReason.trim().length < 5) {
      setBanner({ type: 'error', text: 'Tuliskan alasan pembatalan minimal 5 karakter.' });
      return;
    }
    setBusy(true);
    setBanner(null);
    const res = await apiAdminInvalidateCbtAttempt(detail.attempt_id, invalidateReason.trim());
    if (res.ok) {
      setBanner({
        type: 'success',
        text: 'Sesi try out berhasil dibatalkan secara teraudit. Kuota percobaan tidak diubah otomatis.',
      });
      setDetail(null);
      void loadList();
    } else {
      setBanner({ type: 'error', text: res.detail });
    }
    setBusy(false);
  };

  const isAdmin = currentUser?.role === 'super_admin';

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div>
          <Link
            href="/cms/paket-ujian"
            className="text-xs font-bold text-[#B91C1C] hover:underline inline-block mb-1"
          >
            ← Kembali ke Daftar Paket Try Out
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Log Aktivitas CBT
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Pantau riwayat pengerjaan aktual siswa, revisi jawaban, dan log aktivitas ujian secara kronologis.
          </p>
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-sm font-semibold border ${
            banner.type === 'success'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#F1F5F9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'IN_PROGRESS', 'SUBMITTED', 'AUTO_SUBMITTED', 'INVALIDATED'] as const).map(
              (st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStateFilter(st)}
                  className={`min-h-[36px] px-3.5 py-1 rounded-full text-xs font-bold cursor-pointer ${
                    stateFilter === st
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {st === 'ALL' ? 'Semua' : labelAttemptState(st)}
                </button>
              )
            )}
          </div>

          <div className="relative w-full sm:w-64">
            <IconSearch className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari siswa atau paket..."
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[#64748B]">Memuat riwayat sesi CBT...</div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-base font-extrabold text-[#0F172A]">
              Belum ada sesi pengerjaan CBT tercatat.
            </p>
            <p className="text-xs text-[#64748B]">
              Sesi pengerjaan siswa yang dimulai dari katalog paket aktif akan tampil secara otomatis di sini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#475569]">
                  <th className="py-3.5 px-4 font-extrabold">Peserta</th>
                  <th className="py-3.5 px-3 font-extrabold">Paket &amp; Percobaan</th>
                  <th className="py-3.5 px-3 font-extrabold">Mulai / Kirim (WIB)</th>
                  <th className="py-3.5 px-3 font-extrabold text-center">Terjawab</th>
                  <th className="py-3.5 px-3 font-extrabold">Status Sesi</th>
                  <th className="py-3.5 px-4 font-extrabold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {items.map((row) => (
                  <tr key={row.attempt_id} className="hover:bg-[#F8FAFC]/80">
                    <td className="py-3.5 px-4">
                      <p className="font-extrabold text-[#0F172A]">{row.student_name}</p>
                      {row.student_email && (
                        <p className="text-[11px] text-[#64748B]">{row.student_email}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-bold text-[#0F172A]">{row.package_title}</p>
                      <p className="text-[11px] text-[#64748B] tabular-nums-mono">
                        {row.package_code} • v{row.package_version_no} • Percobaan #{row.attempt_no}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap text-xs text-[#475569]">
                      <p>Mulai: {formatJakartaDateTime(row.started_at)}</p>
                      {row.submitted_at && (
                        <p className="text-[11px] text-[#047857]">
                          Kirim: {formatJakartaDateTime(row.submitted_at)}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      <p className="font-extrabold text-[#0F172A] tabular-nums-mono">
                        {row.answered_count}/{row.total_questions}
                      </p>
                      <p className="text-[11px] text-[#64748B] tabular-nums-mono">
                        {row.events_count} log
                      </p>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${toneAttemptState(
                          row.state
                        )}`}
                      >
                        {labelAttemptState(row.state)}
                      </span>
                      <p className="text-[11px] text-[#64748B] mt-0.5">
                        {labelScoringStatus(row.scoring_status)}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => void openDetail(row.attempt_id)}
                        className="min-h-[34px] px-3.5 py-1 rounded-xl bg-[#0F172A] hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer transition-colors"
                      >
                        Lihat Log
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Activity & Revisions Detail Modal */}
      {(detail || detailLoading) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/50"
            onClick={() => setDetail(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Detail Log Aktivitas CBT"
            className="tka-modal-panel relative z-10 w-full max-w-3xl max-h-[88vh] bg-white rounded-3xl shadow-2xl border border-[#E2E8F0] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#F1F5F9] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  {detail ? `${detail.student_name} — ${detail.package_title}` : 'Memuat log...'}
                </h2>
                {detail && (
                  <p className="text-xs text-[#64748B]">
                    {detail.package_code} • v{detail.package_version_no} •{' '}
                    {labelAttemptState(detail.state)} • {labelScoringStatus(detail.scoring_status)}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setDetail(null)}
                aria-label="Tutup modal"
                className="w-8 h-8 rounded-full hover:bg-[#F1F5F9] inline-flex items-center justify-center text-[#64748B] cursor-pointer"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto tka-scroll space-y-6">
              {detailLoading || !detail ? (
                <p className="text-sm text-[#64748B]">Memuat riwayat aktivitas...</p>
              ) : (
                <>
                  {detail.questions_summary.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                        Ringkasan Jawaban &amp; Revisi per Nomor
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        {detail.questions_summary.map((qs) => (
                          <div
                            key={qs.position}
                            className={`rounded-xl border p-2.5 text-xs ${
                              qs.flagged
                                ? 'border-[#F59E0B] bg-[#FFFBEB]'
                                : qs.answered
                                ? 'border-[#A7F3D0] bg-[#ECFDF5]'
                                : 'border-[#E2E8F0] bg-[#F8FAFC]'
                            }`}
                          >
                            <p className="font-extrabold text-[#0F172A]">Soal #{qs.position}</p>
                            <p className="text-[11px] text-[#64748B] truncate">{qs.subject_name}</p>
                            <p className="text-[11px] font-bold mt-1 tabular-nums-mono">
                              {qs.revision_count}x revisi{qs.flagged ? ' • Ragu' : ''}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                      Kronologi Event Aktivitas ({detail.events.length})
                    </h3>
                    <div className="divide-y divide-[#F1F5F9] border border-[#E2E8F0] rounded-2xl overflow-hidden">
                      {detail.events.map((ev) => (
                        <div
                          key={ev.id}
                          className="px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 bg-white"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-extrabold text-[#0F172A]">
                              {labelCbtEventType(ev.event_type)}
                            </span>
                            {ev.question_position && (
                              <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#334155] font-bold tabular-nums-mono">
                                Soal #{ev.question_position}
                              </span>
                            )}
                            {ev.late && (
                              <span className="px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#B91C1C] font-bold">
                                Terlambat
                              </span>
                            )}
                          </div>
                          <span className="text-[#64748B] tabular-nums-mono">
                            {formatJakartaDateTime(ev.server_received_at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {isAdmin && detail.state === 'IN_PROGRESS' && (
                    <div className="pt-4 border-t border-[#F1F5F9] space-y-2.5">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                        Pembatalan Sesi Khusus Admin
                      </h3>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={invalidateReason}
                          onChange={(e) => setInvalidateReason(e.target.value)}
                          placeholder="Tuliskan alasan audit pembatalan sesi..."
                          className="flex-1 min-h-[40px] px-3.5 py-1.5 text-xs rounded-xl border border-[#CBD5E1]"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleInvalidate}
                          className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#B91C1C] text-white text-xs font-bold disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          Batalkan Sesi
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CbtActivityLogPage() {
  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <CbtActivityLogContent />
    </AppShell>
  );
}
