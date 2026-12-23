'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { IconBook, IconClipboard, IconPlus, IconTarget } from '@/components/Icons';
import { labelJenjang } from '@/lib/formatters';

export default function CMSDashboardPage() {
  const { store, currentUser } = useTKA();

  const stats = useMemo(() => {
    const muridCount = store.users.filter((u) => u.role === 'murid').length;
    const publishedExams = store.exams.filter((e) => e.status === 'published' && !e.isAdaptive).length;
    const adaptiveExams = store.exams.filter((e) => e.isAdaptive).length;

    const subMap = new Map<
      string,
      { subtopic: string; subjectName: string; count: number; sumRatio: number }
    >();
    const subjectNameMap = new Map(store.subjects.map((s) => [s.id, s.name]));

    for (const att of store.attempts) {
      for (const r of att.evaluation.questionResults) {
        const key = `${r.subjectId}::${r.subtopic}`;
        const cur = subMap.get(key) ?? {
          subtopic: r.subtopic,
          subjectName: subjectNameMap.get(r.subjectId) ?? r.subjectId,
          count: 0,
          sumRatio: 0,
        };
        cur.count += 1;
        cur.sumRatio += r.scoreRatio;
        subMap.set(key, cur);
      }
    }

    const hardestSubtopics = Array.from(subMap.values())
      .map((s) => ({
        ...s,
        avgPct: Math.round((s.sumRatio / s.count) * 100),
      }))
      .sort((a, b) => a.avgPct - b.avgPct)
      .slice(0, 5);

    const bankBySubject = store.subjects
      .map((subj) => {
        const qs = store.questions.filter((q) => q.subjectId === subj.id);
        return {
          id: subj.id,
          name: subj.name,
          category: subj.category,
          jenjang: subj.jenjang[0],
          total: qs.length,
          pg: qs.filter((q) => q.format === 'pg').length,
          mcma: qs.filter((q) => q.format === 'pgk_mcma').length,
          kategori: qs.filter((q) => q.format === 'pgk_kategori').length,
        };
      })
      .filter((row) => row.total > 0);

    return {
      muridCount,
      publishedExams,
      adaptiveExams,
      hardestSubtopics,
      bankBySubject,
    };
  }, [store]);

  const firstName =
    currentUser?.name.replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] ?? 'Admin';

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-7">
        {/* Clean Greeting + 3 Quick Action Authoring Cards */}
        <section className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-bold text-[#C2462A] uppercase tracking-wider tabular-nums-mono">
                Ruang Kerja {currentUser?.role === 'super_admin' ? 'Super Admin' : 'Admin & Guru'}
              </p>
              <h1 className="text-3xl font-extrabold tracking-tight text-[#111318] mt-1">
                Selamat datang, {firstName}!
              </h1>
              <p className="text-sm text-[#525866] mt-1">
                Kelola bank soal TKA, terbitkan paket tryout, dan pantau pemetaan kelemahan belajar siswa.
              </p>
            </div>
            <Link
              href="/cms/bank-soal?new=1"
              className="tka-btn min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold shrink-0"
            >
              <IconPlus className="w-4 h-4" />
              <span>Input Soal Baru</span>
            </Link>
          </div>

          <div className="tka-auto-grid-sm">
            <Link
              href="/cms/bank-soal?new=1"
              className="tka-card tka-card-interactive p-5 space-y-3 group block"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#FFF1EC] text-[#C2462A] inline-flex items-center justify-center">
                <IconBook className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-[#111318] group-hover:text-[#C2462A]">
                  Tambah &amp; Import Bank Soal
                </p>
                <p className="text-xs text-[#525866] mt-1 leading-relaxed">
                  Saat ini tersedia {store.questions.length} butir soal dalam 3 bentuk resmi TKA Kemendikdasmen.
                </p>
              </div>
            </Link>

            <Link
              href="/cms/paket-ujian?new=1"
              className="tka-card tka-card-interactive p-5 space-y-3 group block"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#EFF6FF] text-[#1D4ED8] inline-flex items-center justify-center">
                <IconClipboard className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8]">
                  Susun Paket Tryout TKA
                </p>
                <p className="text-xs text-[#525866] mt-1 leading-relaxed">
                  {stats.publishedExams} paket standar terbit dan {stats.adaptiveExams} paket adaptif AI aktif.
                </p>
              </div>
            </Link>

            <Link
              href="/cms/siswa"
              className="tka-card tka-card-interactive p-5 space-y-3 group block"
            >
              <div className="w-10 h-10 rounded-2xl bg-[#EAF7F0] text-[#156E48] inline-flex items-center justify-center">
                <IconTarget className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-extrabold text-[#111318] group-hover:text-[#156E48]">
                  Tinjau Profiling AI Siswa
                </p>
                <p className="text-xs text-[#525866] mt-1 leading-relaxed">
                  {stats.muridCount} murid terdaftar dengan {store.attempts.length} sesi ujian yang telah dianalisis.
                </p>
              </div>
            </Link>
          </div>
        </section>

        {/* Subtopik Tersulit */}
        <section className="tka-card p-6 space-y-4">
          <div className="flex items-start justify-between gap-3 border-b border-[#E7E8EC] pb-3.5">
            <div>
              <h2 className="text-base font-extrabold text-[#111318] flex items-center gap-2">
                <IconTarget className="w-4 h-4 text-[#C2462A]" />
                <span>Subtopik dengan Akurasi Terendah Siswa</span>
              </h2>
              <p className="text-xs text-[#525866] mt-1">
                Prioritaskan penambahan butir soal latihan remediasi pada subtopik di bawah ini.
              </p>
            </div>
            <Link href="/cms/siswa" className="text-xs font-bold text-[#C2462A] hover:underline shrink-0">
              Detail per Siswa
            </Link>
          </div>

          {stats.hardestSubtopics.length === 0 ? (
            <p className="text-sm text-[#525866] py-3">
              Belum ada riwayat jawaban murid yang masuk. Minta murid menyelesaikan paket tryout di portal LMS.
            </p>
          ) : (
            <div className="space-y-3.5">
              {stats.hardestSubtopics.map((item) => (
                <div key={`${item.subjectName}-${item.subtopic}`} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                    <div className="min-w-0">
                      <span className="font-bold text-[#111318]">{item.subtopic}</span>
                      <span className="text-[#525866]"> ({item.subjectName})</span>
                    </div>
                    <span
                      className={`font-extrabold tabular-nums-mono shrink-0 ${
                        item.avgPct < 55
                          ? 'text-[#BA2525]'
                          : item.avgPct < 75
                          ? 'text-[#8E5200]'
                          : 'text-[#156E48]'
                      }`}
                    >
                      {item.avgPct}% ({item.count} jwb)
                    </span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-[#EFF0F4] overflow-hidden">
                    <div
                      className={
                        item.avgPct < 55
                          ? 'h-full rounded-full bg-[#C2462A]'
                          : item.avgPct < 75
                          ? 'h-full rounded-full bg-[#C47A16]'
                          : 'h-full rounded-full bg-[#156E48]'
                      }
                      style={{ width: `${Math.max(4, item.avgPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Question Bank Coverage Table */}
        <section className="tka-card p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E7E8EC] pb-3.5">
            <div>
              <h2 className="text-base font-extrabold text-[#111318]">
                Sebaran Bank Soal per Mata Pelajaran dan Bentuk Soal
              </h2>
              <p className="text-xs text-[#525866] mt-0.5">
                Menjaga ketersediaan soal PG Tunggal, PGK Multi-Jawaban, dan PGK Benar/Salah untuk generator adaptif.
              </p>
            </div>
            <Link href="/cms/bank-soal" className="text-xs font-bold text-[#C2462A] hover:underline shrink-0">
              Kelola &amp; Import JSON
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E7E8EC] text-xs text-[#525866]">
                  <th className="py-3 pr-4 font-bold">Mata Pelajaran</th>
                  <th className="py-3 pr-4 font-bold">Jenjang</th>
                  <th className="py-3 pr-4 font-bold">Kategori</th>
                  <th className="py-3 pr-4 font-bold text-right">PG</th>
                  <th className="py-3 pr-4 font-bold text-right">PGK Multi</th>
                  <th className="py-3 pr-4 font-bold text-right">PGK B/S</th>
                  <th className="py-3 font-bold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF0F4] text-xs sm:text-sm">
                {stats.bankBySubject.map((row) => (
                  <tr key={row.id} className="hover:bg-[#FAFAFB]">
                    <td className="py-3 pr-4 font-bold text-[#111318]">{row.name}</td>
                    <td className="py-3 pr-4 text-[#525866]">{labelJenjang(row.jenjang)}</td>
                    <td className="py-3 pr-4 text-[#525866]">
                      {row.category === 'wajib' ? 'Wajib' : 'Pilihan'}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums-mono">{row.pg}</td>
                    <td className="py-3 pr-4 text-right tabular-nums-mono">{row.mcma}</td>
                    <td className="py-3 pr-4 text-right tabular-nums-mono">{row.kategori}</td>
                    <td className="py-3 text-right font-extrabold tabular-nums-mono text-[#111318]">
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
