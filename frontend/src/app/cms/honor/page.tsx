'use client';

import React, { useCallback, useEffect, useState } from 'react';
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

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6 overflow-x-hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Honor &amp; Ulasan Bimbingan
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
              Rekap honor mengajar bimbingan, fee kontribusi soal yang lolos review Admin, serta rating bintang dari siswa.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
            <Link
              href="/cms/bimbingan"
              className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-full bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-xs font-bold text-[#0F172A]"
            >
              Kelola Bimbingan
            </Link>
            <Link
              href="/cms/bank-soal/tambah"
              className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold"
            >
              + Input Usulan Soal
            </Link>
          </div>
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Memuat rekap honor &amp; ulasan...
          </div>
        ) : error || !data ? (
          <div className="bg-white rounded-3xl p-8 text-center space-y-3 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-sm font-bold text-[#B91C1C]">{error || 'Data tidak tersedia.'}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="min-h-[40px] px-5 rounded-full bg-[#0F172A] text-white text-xs font-bold cursor-pointer"
            >
              Muat Ulang
            </button>
          </div>
        ) : (
          <>
            {/* 4 KPI Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-3xl p-5 shadow-[0_8px_26px_rgba(15,23,42,0.05)]">
                <p className="text-xs font-bold text-[#64748B]">Total Estimasi Honor</p>
                <p className="text-2xl sm:text-3xl font-black text-[#0F766E] tabular-nums-mono mt-1">
                  {formatIDR(data.total_earnings_idr)}
                </p>
                <p className="text-[11px] text-[#64748B] mt-1">
                  Bimbingan + bonus feedback + soal lolos
                </p>
              </div>

              <div className="bg-white rounded-3xl p-5 shadow-[0_8px_26px_rgba(15,23,42,0.05)]">
                <p className="text-xs font-bold text-[#64748B]">Honor Bimbingan &amp; Bonus</p>
                <p className="text-2xl sm:text-3xl font-black text-[#0F172A] tabular-nums-mono mt-1">
                  {formatIDR(data.mentoring_earnings_idr + (data.feedback_bonus_idr ?? 0))}
                </p>
                <p className="text-[11px] text-[#64748B] mt-1">
                  {data.completed_sessions_count} sesi ({formatIDR(data.mentoring_earnings_idr)}) + bonus feedback{' '}
                  <strong className="text-[#D97706]">{formatIDR(data.feedback_bonus_idr ?? 0)}</strong>
                </p>
              </div>

              <div className="bg-white rounded-3xl p-5 shadow-[0_8px_26px_rgba(15,23,42,0.05)]">
                <p className="text-xs font-bold text-[#64748B]">Fee Soal Lolos Review</p>
                <p className="text-2xl sm:text-3xl font-black text-[#0F172A] tabular-nums-mono mt-1">
                  {formatIDR(data.question_earnings_idr)}
                </p>
                <p className="text-[11px] text-[#64748B] mt-1">
                  {data.published_questions_count} soal terbit × {formatIDR(data.question_fee_idr)} •{' '}
                  {data.in_review_questions_count} dalam review
                </p>
              </div>

              <div className="bg-white rounded-3xl p-5 shadow-[0_8px_26px_rgba(15,23,42,0.05)]">
                <p className="text-xs font-bold text-[#64748B]">Rating Ulasan Siswa</p>
                <p className="text-2xl sm:text-3xl font-black text-[#D97706] tabular-nums-mono mt-1">
                  {data.average_rating !== null ? `★ ${data.average_rating.toFixed(1)}` : '—'}
                </p>
                <p className="text-[11px] text-[#64748B] mt-1">
                  {data.total_reviews} ulasan • Bonus ★5 +Rp25rb, ★4 +Rp15rb
                </p>
              </div>
            </div>

            {/* Skema Insentif (Proposal Reference, clean on canvas) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left: Student Reviews & Completed Sessions */}
              <section className="lg:col-span-7 bg-white rounded-3xl p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                  <div>
                    <h2 className="text-base font-extrabold text-[#0F172A]">
                      Ulasan &amp; Honor Sesi Bimbingan ({data.reviews.length})
                    </h2>
                    <p className="text-xs text-[#64748B]">
                      Setiap sesi bimbingan yang selesai tercatat honornya dan terbuka untuk rating bintang siswa.
                    </p>
                  </div>
                </div>

                {data.reviews.length === 0 ? (
                  <p className="text-sm text-[#64748B] py-6 text-center">
                    Belum ada sesi bimbingan yang ditandai selesai. Tandai sesi selesai di menu Konsultasi &amp; Bimbingan agar siswa dapat memberi ulasan.
                  </p>
                ) : (
                  <div className="divide-y divide-[#F1F5F9]">
                    {data.reviews.map((rev) => (
                      <div key={rev.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-extrabold text-[#0F172A]">{rev.student_name}</p>
                            <p className="text-xs text-[#64748B]">{rev.confirmed_schedule}</p>
                          </div>
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] text-xs font-extrabold tabular-nums-mono">
                              +{formatIDR(rev.session_fee_idr)}
                            </span>
                            {rev.bonus_fee_idr > 0 && (
                              <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] text-xs font-extrabold tabular-nums-mono">
                                +{formatIDR(rev.bonus_fee_idr)} {rev.bonus_label || 'Bonus Feedback'}
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="text-xs text-[#475569]">Topik: {rev.topic_note}</p>
                        {rev.student_rating ? (
                          <div className="pt-1 space-y-0.5">
                            <p className="text-xs font-extrabold text-[#D97706]">
                              {'★'.repeat(rev.student_rating)}
                              <span className="text-[#CBD5E1]">{'★'.repeat(5 - rev.student_rating)}</span>{' '}
                              <span className="text-[#0F172A] ml-1">{rev.student_rating}/5</span>
                            </p>
                            {rev.student_review && (
                              <p className="text-xs text-[#334155] italic">“{rev.student_review}”</p>
                            )}
                          </div>
                        ) : (
                          <p className="text-[11px] font-semibold text-[#94A3B8]">
                            Menunggu ulasan &amp; rating bintang dari siswa
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Right: Rating Distribution + Question Contributions */}
              <div className="lg:col-span-5 space-y-6">
                <section className="bg-white rounded-3xl p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-3">
                  <h2 className="text-base font-extrabold text-[#0F172A]">Distribusi Rating Bintang</h2>
                  <div className="space-y-2">
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = data.rating_breakdown[String(star)] ?? 0;
                      const pct = data.total_reviews > 0 ? Math.round((count / data.total_reviews) * 100) : 0;
                      return (
                        <div key={star} className="flex items-center gap-3 text-xs">
                          <span className="w-12 font-extrabold text-[#D97706] shrink-0">{star} ★</span>
                          <div className="flex-1 h-2.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#F59E0B]"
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
                </section>

                <section className="bg-white rounded-3xl p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-extrabold text-[#0F172A]">
                      Kontribusi Usulan Soal ({data.question_contributions.length})
                    </h2>
                    <Link
                      href="/cms/bank-soal"
                      className="text-xs font-extrabold text-[#B91C1C] hover:underline"
                    >
                      Lihat semua →
                    </Link>
                  </div>
                  {data.question_contributions.length === 0 ? (
                    <p className="text-xs text-[#64748B]">
                      Belum ada usulan soal. Setiap soal yang Anda kirim dan lolos review Admin bernilai fee{' '}
                      <strong>{formatIDR(data.question_fee_idr)}</strong>.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F1F5F9]">
                      {data.question_contributions.slice(0, 8).map((q) => {
                        const st = statusBadge(q.status);
                        return (
                          <div key={q.id} className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#0F172A] truncate">
                                {q.code} • {q.subject_name} ({q.level_code})
                              </p>
                              <p className="text-[11px] text-[#64748B]">{formatDateTimeID(q.updated_at)}</p>
                            </div>
                            <div className="text-right shrink-0">
                              <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold ${st.tone}`}>
                                {st.label}
                              </span>
                              {q.fee_idr > 0 && (
                                <p className="text-[11px] font-extrabold text-[#047857] tabular-nums-mono mt-0.5">
                                  +{formatIDR(q.fee_idr)}
                                </p>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
