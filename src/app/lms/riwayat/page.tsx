'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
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
      <div className="space-y-6">
        <div className="pb-5 border-b border-[#E7E8EC]">
          <p className="text-xs font-bold text-[#C2462A] uppercase tracking-wider tabular-nums-mono">
            Arsip Sesi Ujian
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111318] mt-1">
            Riwayat Hasil Ujian TKA
          </h1>
          <p className="text-sm text-[#525866] mt-1">
            Tinjau kembali nilai, waktu pengerjaan, serta pembahasan lengkap dari setiap tryout maupun latihan adaptif.
          </p>
        </div>

        {attempts.length === 0 ? (
          <div className="tka-card p-10 text-center space-y-3">
            <p className="text-base font-extrabold text-[#111318]">Belum ada riwayat ujian tersimpan.</p>
            <p className="text-sm text-[#525866]">
              Mulai paket tryout pertama Anda di Beranda Ujian untuk mencatat hasil belajar.
            </p>
            <Link
              href="/lms"
              className="tka-btn min-h-[44px] inline-flex items-center px-6 py-2.5 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold"
            >
              Ke Beranda Ujian
            </Link>
          </div>
        ) : (
          <div className="tka-card overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E7E8EC] bg-[#F4F5F7] text-xs text-[#525866]">
                  <th className="py-3.5 px-5 font-bold">Paket Ujian</th>
                  <th className="py-3.5 px-5 font-bold">Tanggal Selesai</th>
                  <th className="py-3.5 px-5 font-bold">Durasi</th>
                  <th className="py-3.5 px-5 font-bold text-right">Benar Penuh</th>
                  <th className="py-3.5 px-5 font-bold text-right">Skor &amp; Predikat</th>
                  <th className="py-3.5 px-5 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF0F4]">
                {attempts.map((att) => (
                  <tr key={att.id} className="hover:bg-[#FAFAFB]">
                    <td className="py-4 px-5">
                      <p className="font-bold text-[#111318]">{att.examTitle}</p>
                      {att.isAdaptive && (
                        <span className="inline-block mt-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#FFF1EC] text-[#B53D22]">
                          Latihan Adaptif AI
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-5 text-xs text-[#525866] tabular-nums-mono whitespace-nowrap">
                      {formatDateTimeID(att.submittedAt)}
                    </td>
                    <td className="py-4 px-5 text-xs text-[#525866] tabular-nums-mono whitespace-nowrap">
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
                        className="tka-btn min-h-[40px] inline-flex items-center px-4 py-1.5 rounded-full text-xs font-bold border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8] hover:bg-[#1D4ED8] hover:text-white"
                      >
                        Lihat Hasil
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
