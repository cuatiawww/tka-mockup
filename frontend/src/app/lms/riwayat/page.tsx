'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { LottieBadge } from '@/components/LottieBadge';
import { useTKA } from '@/components/TKAProvider';
import { formatDateTimeID, formatDuration, tkaCategoryTone } from '@/lib/formatters';
import {
  apiMeListResults,
  formatDurationMMSS,
  formatScoreDecimal,
  labelResultState,
  loadLocalCanonicalResults,
  toneResultState,
  type CanonicalResultDTO,
} from '@/lib/results-api';

export default function LMSRiwayatPage() {
  const { store, currentUser } = useTKA();
  const [canonicalResults, setCanonicalResults] = useState<CanonicalResultDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const res = await apiMeListResults(1, 30);
      if (!active) return;
      if (res.ok) {
        setCanonicalResults(res.data.items);
      } else if (res.unreachable) {
        setCanonicalResults(loadLocalCanonicalResults());
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const legacyAttempts = useMemo(() => {
    if (!currentUser) return [];
    return store.attempts
      .filter((a) => a.userId === currentUser.id)
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }, [currentUser, store.attempts]);

  const totalSessions = canonicalResults.length + legacyAttempts.length;

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Riwayat &amp; Hasil Try Out
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              {loading ? 'Memuat riwayat sesi...' : `${canonicalResults.length} hasil try out resmi tersimpan`}
            </p>
          </div>
          <Link
            href="/lms/paket"
            className="tka-btn min-h-[42px] inline-flex items-center px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold shrink-0"
          >
            Kerjakan Try Out
          </Link>
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Memuat riwayat hasil try out...
          </div>
        ) : totalSessions === 0 ? (
          <div className="bg-white rounded-3xl p-8 sm:p-10 text-center flex flex-col items-center gap-3 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <LottieBadge name="books" className="w-16 h-16" />
            <p className="text-base font-extrabold text-[#0F172A]">Belum ada riwayat ujian</p>
            <Link
              href="/lms/paket"
              className="tka-btn min-h-[44px] inline-flex items-center px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold"
            >
              Mulai Try Out Pertama
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Canonical Scored CBT Results (GC-09) */}
            {canonicalResults.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#B91C1C]">
                    Hasil Try Out Aktual
                  </h2>
                </div>

                {/* Mobile Card List */}
                <div className="md:hidden space-y-3">
                  {canonicalResults.map((res) => (
                    <Link
                      key={res.attempt_id}
                      href={`/lms/hasil/cbt/${encodeURIComponent(res.attempt_id)}`}
                      className="block bg-white rounded-2xl p-4 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-[#0F172A] leading-snug">
                            {res.package_title}
                          </p>
                          <p className="text-[11px] text-[#64748B] tabular-nums-mono mt-1">
                            {res.submitted_at ? formatDateTimeID(res.submitted_at) : '—'} • Durasi{' '}
                            {formatDurationMMSS(res.duration_seconds)}
                          </p>
                        </div>
                        {res.state === 'READY' && res.score !== null ? (
                          <span className="shrink-0 px-3 py-1 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-xs font-extrabold tabular-nums-mono">
                            {formatScoreDecimal(res.score)}/100
                          </span>
                        ) : (
                          <span
                            className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold ${toneResultState(
                              res.state
                            )}`}
                          >
                            {labelResultState(res.state)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between pt-2.5 border-t border-[#F1F5F9] text-xs">
                        <span className="font-semibold text-[#475569] tabular-nums-mono">
                          {res.counts
                            ? `Benar ${res.counts.correct}/${res.counts.total} • ${res.predicate ?? ''}`
                            : 'Menunggu hasil penilaian'}
                        </span>
                        <span className="font-bold text-[#B91C1C]">Lihat Rapor →</span>
                      </div>
                    </Link>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#64748B]">
                        <th className="py-3.5 px-5 font-bold">Paket Try Out</th>
                        <th className="py-3.5 px-4 font-bold">Tanggal</th>
                        <th className="py-3.5 px-4 font-bold">Durasi</th>
                        <th className="py-3.5 px-4 font-bold text-right">Benar / Salah / Kosong</th>
                        <th className="py-3.5 px-4 font-bold text-right">Skor</th>
                        <th className="py-3.5 px-5 font-bold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {canonicalResults.map((res) => (
                        <tr key={res.attempt_id} className="hover:bg-[#F8FAFC]">
                          <td className="py-4 px-5">
                            <p className="font-bold text-[#0F172A]">{res.package_title}</p>
                            <p className="text-[11px] text-[#64748B] mt-0.5">
                              {res.package_code} • Percobaan ke-{res.attempt_no}
                            </p>
                          </td>
                          <td className="py-4 px-4 text-xs text-[#64748B] tabular-nums-mono whitespace-nowrap">
                            {res.submitted_at ? formatDateTimeID(res.submitted_at) : '—'}
                          </td>
                          <td className="py-4 px-4 text-xs text-[#64748B] tabular-nums-mono whitespace-nowrap">
                            {formatDurationMMSS(res.duration_seconds)}
                          </td>
                          <td className="py-4 px-4 text-right text-xs font-bold tabular-nums-mono whitespace-nowrap">
                            {res.counts ? (
                              <span>
                                <span className="text-[#047857]">{res.counts.correct}</span>
                                {' / '}
                                <span className="text-[#B91C1C]">{res.counts.incorrect}</span>
                                {' / '}
                                <span className="text-[#64748B]">{res.counts.unanswered}</span>
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-4 px-4 text-right whitespace-nowrap">
                            {res.state === 'READY' && res.score !== null ? (
                              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-xs font-extrabold tabular-nums-mono">
                                <span>{formatScoreDecimal(res.score)}</span>
                                <span className="font-semibold text-[#64748B]">({res.predicate})</span>
                              </span>
                            ) : (
                              <span
                                className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${toneResultState(
                                  res.state
                                )}`}
                              >
                                {labelResultState(res.state)}
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-5 text-right whitespace-nowrap">
                            <Link
                              href={`/lms/hasil/cbt/${encodeURIComponent(res.attempt_id)}`}
                              className="tka-btn min-h-[38px] inline-flex items-center px-4 py-1.5 rounded-full text-xs font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white"
                            >
                              Lihat Rapor &amp; Pembahasan
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Latihan Sebelumnya (Legacy practice attempts, kept clearly separated) */}
            {legacyAttempts.length > 0 && (
              <section className="space-y-3">
                <div className="px-1">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                    Riwayat Latihan Sebelumnya
                  </h2>
                </div>
                <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#64748B]">
                        <th className="py-3 px-5 font-bold">Latihan</th>
                        <th className="py-3 px-4 font-bold">Tanggal</th>
                        <th className="py-3 px-4 font-bold">Durasi</th>
                        <th className="py-3 px-4 font-bold text-right">Skor</th>
                        <th className="py-3 px-5 font-bold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {legacyAttempts.map((att) => (
                        <tr key={att.id} className="hover:bg-[#F8FAFC]">
                          <td className="py-3.5 px-5 font-bold text-[#0F172A]">{att.examTitle}</td>
                          <td className="py-3.5 px-4 text-xs text-[#64748B] tabular-nums-mono whitespace-nowrap">
                            {formatDateTimeID(att.submittedAt)}
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#64748B] tabular-nums-mono whitespace-nowrap">
                            {formatDuration(att.durationUsedSeconds)}
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <span
                              className={`inline-flex items-center gap-1.5 px-3 py-0.5 text-xs font-bold ${tkaCategoryTone(
                                att.evaluation.tkaCategory
                              )}`}
                            >
                              {att.evaluation.weightedScorePct}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <Link
                              href={`/lms/hasil/${att.id}`}
                              className="text-xs font-bold text-[#B91C1C] hover:underline"
                            >
                              Pembahasan →
                            </Link>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
