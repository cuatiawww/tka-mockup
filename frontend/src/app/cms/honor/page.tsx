'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { apiGuruGetEarnings, formatIDR, type GuruEarningsDTO } from '@/lib/payments-api';
import { formatDateTimeID } from '@/lib/formatters';

function statusBadge(status: string): { label: string; tone: string } {
  switch (status) {
    case 'PUBLISHED':
      return { label: 'Lolos & Terbit', tone: 'bg-[#ECFDF5] text-[#047857]' };
    case 'IN_REVIEW':
      return { label: 'Menunggu Review Admin', tone: 'bg-[#FFFBEB] text-[#B45309]' };
    case 'APPROVED':
      return { label: 'Disetujui', tone: 'bg-[#EFF6FF] text-[#1D4ED8]' };
    case 'REVISION_REQUIRED':
      return { label: 'Perlu Revisi', tone: 'bg-[#FEF2F2] text-[#B91C1C]' };
    default:
      return { label: 'Draft', tone: 'bg-[#F1F5F9] text-[#475569]' };
  }
}

export default function CMSHonorUlasanPage() {
  const [data, setData] = useState<GuruEarningsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qFilter, setQFilter] = useState<'ALL' | 'PUBLISHED' | 'IN_REVIEW' | 'DRAFT'>('ALL');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await apiGuruGetEarnings();
    if (res.ok) {
      setData(res.data);
    } else {
      setError(res.detail || 'Gagal memuat rekap honor dan ulasan.');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredQuestions = useMemo(() => {
    if (!data) return [];
    if (qFilter === 'ALL') return data.question_contributions;
    if (qFilter === 'DRAFT') {
      return data.question_contributions.filter(
        (q) => q.status === 'DRAFT' || q.status === 'REVISION_REQUIRED'
      );
    }
    return data.question_contributions.filter((q) => q.status === qFilter);
  }, [data, qFilter]);

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="w-full space-y-6 overflow-x-hidden">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
          <div className="space-y-1 min-w-0">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Honor &amp; Ulasan Bimbingan
            </h1>
            <p className="text-xs sm:text-sm text-[#475569]">
              Rekap honor mengajar bimbingan, bonus feedback siswa, dan fee usulan soal yang lolos review Admin.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link
              href="/cms/bimbingan"
              className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-xl bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-xs sm:text-sm font-bold text-[#0F172A] transition-colors"
            >
              Kelola Bimbingan
            </Link>
            <Link
              href="/cms/bank-soal/tambah"
              className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold transition-colors"
            >
              + Input Usulan Soal
            </Link>
          </div>
        </header>

        {loading ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-10 text-center text-sm text-[#64748B]">
            Memuat rekap honor &amp; ulasan...
          </div>
        ) : error || !data ? (
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-8 text-center space-y-3">
            <p className="text-sm font-bold text-[#B91C1C]">{error || 'Data tidak tersedia.'}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="min-h-[40px] px-5 rounded-xl bg-[#0F172A] text-white text-xs font-bold cursor-pointer"
            >
              Muat Ulang
            </button>
          </div>
        ) : (
          <>
            {/* Row 1: Equal-Height 4-Column Auto-Layout KPI Strip */}
            <section
              aria-label="Ringkasan honor guru"
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch"
            >
              <div className="h-full flex flex-col justify-between gap-2 bg-white rounded-2xl border border-[#E2E8F0] p-5">
                <p className="text-xs font-bold text-[#64748B]">Total Estimasi Honor</p>
                <p className="text-2xl sm:text-3xl font-black text-[#0F766E] tabular-nums-mono tracking-tight">
                  {formatIDR(data.total_earnings_idr)}
                </p>
                <p className="text-xs text-[#64748B]">
                  Bimbingan, bonus feedback &amp; soal lolos
                </p>
              </div>

              <div className="h-full flex flex-col justify-between gap-2 bg-white rounded-2xl border border-[#E2E8F0] p-5">
                <p className="text-xs font-bold text-[#64748B]">Honor Bimbingan &amp; Bonus</p>
                <p className="text-2xl sm:text-3xl font-black text-[#0F172A] tabular-nums-mono tracking-tight">
                  {formatIDR(data.mentoring_earnings_idr + (data.feedback_bonus_idr ?? 0))}
                </p>
                <p className="text-xs text-[#64748B] flex flex-wrap items-center gap-x-1.5">
                  <span>{data.completed_sessions_count} sesi selesai</span>
                  <span>•</span>
                  <span className="font-bold text-[#B45309]">
                    Bonus {formatIDR(data.feedback_bonus_idr ?? 0)}
                  </span>
                </p>
              </div>

              <div className="h-full flex flex-col justify-between gap-2 bg-white rounded-2xl border border-[#E2E8F0] p-5">
                <p className="text-xs font-bold text-[#64748B]">Fee Soal Lolos Review</p>
                <p className="text-2xl sm:text-3xl font-black text-[#0F172A] tabular-nums-mono tracking-tight">
                  {formatIDR(data.question_earnings_idr)}
                </p>
                <p className="text-xs text-[#64748B]">
                  {data.published_questions_count} terbit × {formatIDR(data.question_fee_idr)} •{' '}
                  {data.in_review_questions_count} review
                </p>
              </div>

              <div className="h-full flex flex-col justify-between gap-2 bg-white rounded-2xl border border-[#E2E8F0] p-5">
                <p className="text-xs font-bold text-[#64748B]">Rating Ulasan Siswa</p>
                <p className="text-2xl sm:text-3xl font-black text-[#D97706] tabular-nums-mono tracking-tight">
                  {data.average_rating !== null ? `★ ${data.average_rating.toFixed(1)}` : '—'}
                </p>
                <p className="text-xs text-[#64748B]">
                  {data.total_reviews} ulasan • ★5 +Rp25rb, ★4 +Rp15rb
                </p>
              </div>
            </section>

            {/* Row 2: Balanced Equal-Height 2-Column Auto-Layout (Zero Empty Void!) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Left: Student Reviews & Completed Sessions */}
              <section className="lg:col-span-7 h-full flex flex-col bg-white rounded-2xl border border-[#E2E8F0] p-6">
                <div className="pb-4 border-b border-[#F1F5F9]">
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Ulasan &amp; Honor Sesi Bimbingan ({data.reviews.length})
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Honor sesi tercatat otomatis saat sesi selesai, dan bonus feedback cair setelah siswa memberi ulasan.
                  </p>
                </div>

                {data.reviews.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center py-10 text-center">
                    <p className="text-sm text-[#64748B] max-w-md">
                      Belum ada sesi bimbingan yang selesai. Tandai sesi selesai di menu Konsultasi &amp; Bimbingan agar siswa dapat memberi ulasan.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-[#F1F5F9] mt-2">
                    {data.reviews.map((rev) => (
                      <div key={rev.id} className="py-4 first:pt-2 last:pb-0 space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-extrabold text-[#0F172A]">{rev.student_name}</p>
                            <p className="text-xs text-[#64748B]">{rev.confirmed_schedule}</p>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <span className="inline-flex px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#047857] text-xs font-extrabold tabular-nums-mono">
                              +{formatIDR(rev.session_fee_idr)}
                            </span>
                            {rev.bonus_fee_idr > 0 && (
                              <span className="inline-flex px-2.5 py-1 rounded-lg bg-[#FFFBEB] text-[#B45309] text-xs font-extrabold tabular-nums-mono">
                                +{formatIDR(rev.bonus_fee_idr)} {rev.bonus_label || 'Bonus Feedback'}
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-[#475569]">Topik: {rev.topic_note}</p>
                        {rev.student_rating ? (
                          <div className="space-y-1 pt-0.5">
                            <div className="flex items-center gap-1.5 text-xs">
                              <span className="text-[#F59E0B] tracking-tight">
                                {'★'.repeat(rev.student_rating)}
                                <span className="text-[#CBD5E1]">{'★'.repeat(5 - rev.student_rating)}</span>
                              </span>
                              <span className="font-extrabold text-[#0F172A]">{rev.student_rating}/5</span>
                            </div>
                            {rev.student_review && (
                              <p className="text-xs text-[#334155] leading-relaxed italic">
                                “{rev.student_review}”
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs font-semibold text-[#94A3B8]">
                            Menunggu ulasan &amp; rating bintang dari siswa
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Right: Rating Distribution + Proposal Fee Schedule */}
              <section className="lg:col-span-5 h-full flex flex-col justify-between gap-6 bg-white rounded-2xl border border-[#E2E8F0] p-6">
                <div className="space-y-4">
                  <div className="pb-3 border-b border-[#F1F5F9]">
                    <h2 className="text-base font-extrabold text-[#0F172A]">Distribusi Rating Bintang</h2>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Penilaian langsung dari siswa setelah menyelesaikan sesi bimbingan.
                    </p>
                  </div>
                  <div className="space-y-2.5">
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = data.rating_breakdown[String(star)] ?? 0;
                      const pct = data.total_reviews > 0 ? Math.round((count / data.total_reviews) * 100) : 0;
                      return (
                        <div key={star} className="flex items-center gap-3 text-xs">
                          <span className="w-10 font-extrabold text-[#D97706] shrink-0 tabular-nums-mono">
                            {star} ★
                          </span>
                          <div className="flex-1 h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#F59E0B] transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="w-8 text-right font-bold text-[#475569] tabular-nums-mono">
                            {count}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Compact Honor Rate Reference (clean divider, zero nested box) */}
                <div className="pt-4 border-t border-[#F1F5F9] space-y-2">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                    Skema Honor &amp; Bonus Aktif
                  </p>
                  <dl className="divide-y divide-[#F1F5F9] text-xs">
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-[#475569]">Honor Bimbingan Selesai</dt>
                      <dd className="font-extrabold text-[#0F172A] tabular-nums-mono">
                        {formatIDR(data.mentoring_rate_idr)} / sesi
                      </dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-[#475569]">Bonus Feedback Siswa</dt>
                      <dd className="font-extrabold text-[#B45309] tabular-nums-mono">
                        +Rp25rb (5★) / +Rp15rb (4★)
                      </dd>
                    </div>
                    <div className="py-2 flex items-center justify-between gap-2">
                      <dt className="text-[#475569]">Fee Usulan Soal Lolos Admin</dt>
                      <dd className="font-extrabold text-[#0F766E] tabular-nums-mono">
                        {formatIDR(data.question_fee_idr)} / soal
                      </dd>
                    </div>
                  </dl>
                </div>
              </section>
            </div>

            {/* Row 3: Full-Width Matrix Table for Question Contributions */}
            <section className="bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
              <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E2E8F0]">
                <div>
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Kontribusi Usulan Soal ({data.question_contributions.length})
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Daftar butir soal yang Anda ajukan beserta status review Admin dan fee yang diperoleh.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      ['ALL', 'Semua'],
                      ['PUBLISHED', 'Lolos & Terbit'],
                      ['IN_REVIEW', 'Review Admin'],
                      ['DRAFT', 'Draft'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setQFilter(val)}
                      className={`min-h-[34px] px-3 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                        qFilter === val
                          ? 'bg-[#0F172A] text-white'
                          : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  <Link
                    href="/cms/bank-soal"
                    className="min-h-[34px] inline-flex items-center px-3 text-xs font-extrabold text-[#B91C1C] hover:underline"
                  >
                    Kelola semua →
                  </Link>
                </div>
              </div>

              {filteredQuestions.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#64748B]">
                  Tidak ada usulan soal pada filter ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-xs uppercase tracking-wider text-[#475569]">
                        <th className="py-3.5 px-5 font-extrabold">Kode Soal</th>
                        <th className="py-3.5 px-4 font-extrabold">Mata Pelajaran &amp; Jenjang</th>
                        <th className="py-3.5 px-4 font-extrabold">Status Review</th>
                        <th className="py-3.5 px-4 font-extrabold">Diperbarui</th>
                        <th className="py-3.5 px-5 font-extrabold text-right">Fee</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {filteredQuestions.slice(0, 12).map((q) => {
                        const st = statusBadge(q.status);
                        return (
                          <tr key={q.id} className="hover:bg-[#F8FAFC] transition-colors">
                            <td className="py-3.5 px-5 font-extrabold text-[#0F172A] tabular-nums-mono whitespace-nowrap">
                              {q.code}
                            </td>
                            <td className="py-3.5 px-4 text-[#334155]">
                              <span className="font-semibold text-[#0F172A]">{q.subject_name}</span>{' '}
                              <span className="text-xs text-[#64748B]">({q.level_code})</span>
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-extrabold ${st.tone}`}>
                                {st.label}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-xs text-[#64748B] whitespace-nowrap">
                              {formatDateTimeID(q.updated_at)}
                            </td>
                            <td className="py-3.5 px-5 text-right whitespace-nowrap font-extrabold tabular-nums-mono">
                              {q.fee_idr > 0 ? (
                                <span className="text-[#047857]">+{formatIDR(q.fee_idr)}</span>
                              ) : (
                                <span className="text-[#94A3B8]">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
