'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { LottieBadge } from '@/components/LottieBadge';
import { useTKA } from '@/components/TKAProvider';
import { formatDateTimeID, formatDuration, tkaCategoryTone } from '@/lib/formatters';

export default function LMSRiwayatPage() {
  const { store, currentUser } = useTKA();

  const attempts = useMemo(() => {
    if (!currentUser) return [];
    return store.attempts
      .filter((a) => a.userId === currentUser.id)
      .sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }, [currentUser, store.attempts]);

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Riwayat Try Out
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              {attempts.length} sesi tersimpan
            </p>
          </div>
          <Link
            href="/lms"
            className="tka-btn min-h-[40px] inline-flex items-center px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold shrink-0"
          >
            Try Out Baru
          </Link>
        </div>

        {attempts.length === 0 ? (
          <div className="tka-card p-8 sm:p-10 text-center flex flex-col items-center gap-3">
            <LottieBadge name="books" className="w-16 h-16" />
            <p className="text-base font-extrabold text-[#0F172A]">Belum ada riwayat ujian</p>
            <Link
              href="/lms"
              className="tka-btn min-h-[44px] inline-flex items-center px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold"
            >
              Mulai Try Out Pertama
            </Link>
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden space-y-3">
              {attempts.map((att) => (
                <Link
                  key={att.id}
                  href={`/lms/hasil/${att.id}`}
                  className="tka-card tka-card-interactive block p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0F172A] leading-snug">
                        {att.examTitle}
                      </p>
                      <p className="text-[11px] text-[#64748B] tabular-nums-mono mt-1">
                        {formatDateTimeID(att.submittedAt)} • {formatDuration(att.durationUsedSeconds)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-2.5 py-0.5 text-xs font-bold tabular-nums-mono ${tkaCategoryTone(
                        att.evaluation.tkaCategory
                      )}`}
                    >
                      {att.evaluation.weightedScorePct}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2.5 border-t border-[#F1F5F9] text-xs">
                    <span className="font-semibold text-[#475569] tabular-nums-mono">
                      Benar: {att.evaluation.fullyCorrectCount}/{att.evaluation.totalQuestions}
                    </span>
                    <span className="font-bold text-[#B91C1C]">Lihat Pembahasan →</span>
                  </div>
                </Link>
              ))}
            </div>

            {/* Desktop Table (md+) */}
            <div className="hidden md:block tka-card overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#64748B]">
                    <th className="py-3.5 px-5 font-bold">Paket</th>
                    <th className="py-3.5 px-5 font-bold">Tanggal</th>
                    <th className="py-3.5 px-5 font-bold">Durasi</th>
                    <th className="py-3.5 px-5 font-bold text-right">Benar</th>
                    <th className="py-3.5 px-5 font-bold text-right">Skor</th>
                    <th className="py-3.5 px-5 font-bold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {attempts.map((att) => (
                    <tr key={att.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-4 px-5">
                        <p className="font-bold text-[#0F172A]">{att.examTitle}</p>
                        {att.isAdaptive && (
                          <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                            Adaptif AI
                          </span>
                        )}
                      </td>
                      <td className="py-4 px-5 text-xs text-[#64748B] tabular-nums-mono whitespace-nowrap">
                        {formatDateTimeID(att.submittedAt)}
                      </td>
                      <td className="py-4 px-5 text-xs text-[#64748B] tabular-nums-mono whitespace-nowrap">
                        {formatDuration(att.durationUsedSeconds)}
                      </td>
                      <td className="py-4 px-5 text-right font-bold tabular-nums-mono">
                        {att.evaluation.fullyCorrectCount}/{att.evaluation.totalQuestions}
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-0.5 text-xs font-bold ${tkaCategoryTone(
                            att.evaluation.tkaCategory
                          )}`}
                        >
                          <span>{att.evaluation.tkaCategory}</span>
                          <span className="tabular-nums-mono">{att.evaluation.weightedScorePct}</span>
                        </span>
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <Link
                          href={`/lms/hasil/${att.id}`}
                          className="tka-btn min-h-[38px] inline-flex items-center px-4 py-1.5 rounded-full text-xs font-bold border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#B91C1C] hover:text-white"
                        >
                          Pembahasan
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
