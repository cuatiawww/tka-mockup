'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AnimatedBrandIcon, BRAND_LEVEL_ICONS } from '@/components/BrandLogo';
import { IconArrowRight, IconCheck, IconClock, IconLayers } from '@/components/Icons';
import { useTKA } from '@/components/TKAProvider';
import { labelJenjang, subjectChipTone } from '@/lib/formatters';

function StudentPackagesInner() {
  const { store, currentUser } = useTKA();
  const searchParams = useSearchParams();
  const showVoucherFocus = searchParams.get('voucher') === '1';

  const [showAllJenjang, setShowAllJenjang] = useState(false);
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherFeedback, setVoucherFeedback] = useState<{
    tone: 'info' | 'error';
    text: string;
  } | null>(null);

  const subjectMap = useMemo(
    () => new Map(store.subjects.map((s) => [s.id, s.name])),
    [store.subjects]
  );

  const myAttempts = useMemo(() => {
    if (!currentUser) return [];
    return store.attempts.filter((a) => a.userId === currentUser.id);
  }, [currentUser, store.attempts]);

  const standardExams = useMemo(() => {
    const jenjang = currentUser?.jenjang ?? 'SMA_SMK';
    return store.exams.filter((e) => {
      if (e.status !== 'published' || e.isAdaptive) return false;
      return showAllJenjang ? true : e.jenjang === jenjang;
    });
  }, [currentUser?.jenjang, showAllJenjang, store.exams]);

  const handleCheckVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = voucherCode.trim().toUpperCase();
    if (!cleaned) {
      setVoucherFeedback({
        tone: 'error',
        text: 'Masukkan kode voucher terlebih dahulu sebelum melanjutkan.',
      });
      return;
    }
    setVoucherFeedback({
      tone: 'info',
      text: `Kode "${cleaned}" akan divalidasi secara otomatis pada tahap checkout paket untuk memastikan kuota dan masa berlaku.`,
    });
  };

  return (
    <AppShell allowedRoles={['murid']}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172033]">
              Paket Try Out
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Pilih simulasi TKA sesuai jenjangmu atau masukkan kode voucher sekolah.
            </p>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-[#475569] bg-white border border-[#E2E8F0] px-3.5 py-2 rounded-full cursor-pointer hover:border-[#FCA5A5] self-start sm:self-auto">
            <input
              type="checkbox"
              checked={showAllJenjang}
              onChange={(e) => setShowAllJenjang(e.target.checked)}
              className="w-4 h-4 accent-[#C41920]"
            />
            <span>Tampilkan semua jenjang</span>
          </label>
        </div>

        {/* Voucher Strip */}
        <section
          className={`rounded-3xl p-5 sm:p-6 border ${
            showVoucherFocus
              ? 'bg-[#FFF3F3] border-[#C41920] ring-2 ring-[#C41920]/15'
              : 'bg-white border-[#F1E4E4]'
          }`}
        >
          <form
            onSubmit={handleCheckVoucher}
            className="flex flex-col md:flex-row md:items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5">
              <AnimatedBrandIcon name="bayarVoucher" className="w-12 h-12" alt="Ikon voucher try out" />
              <div>
                <h2 className="text-sm sm:text-base font-extrabold text-[#172033]">
                  Punya kode voucher try out?
                </h2>
                <p className="text-xs text-[#64748B] mt-0.5">
                  Voucher sekolah mitra atau promo berlaku sesuai kuota dan masa aktif pada saat checkout.
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 w-full md:w-auto">
              <input
                id="voucher-code"
                name="voucherCode"
                type="text"
                value={voucherCode}
                onChange={(e) => setVoucherCode(e.target.value)}
                placeholder="Contoh: SEKOLAH-TKA26"
                aria-label="Kode voucher"
                className="min-h-[44px] px-4 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:border-[#C41920] focus:bg-white outline-none text-sm font-semibold uppercase sm:w-56"
              />
              <button
                type="submit"
                className="tka-btn min-h-[44px] px-5 rounded-xl bg-[#C41920] hover:bg-[#94151A] text-white text-xs sm:text-sm font-extrabold cursor-pointer whitespace-nowrap"
              >
                Gunakan voucher
              </button>
            </div>
          </form>

          {voucherFeedback && (
            <p
              className={`mt-3 text-xs font-semibold ${
                voucherFeedback.tone === 'error' ? 'text-[#B91C1C]' : 'text-[#0F766E]'
              }`}
            >
              {voucherFeedback.text}
            </p>
          )}
        </section>

        {/* Package Cards */}
        {standardExams.length === 0 ? (
          <div className="bg-white rounded-3xl shadow-xs p-8 text-center space-y-2">
            <IconLayers className="w-10 h-10 text-[#CBD5E1] mx-auto" />
            <p className="text-sm font-semibold text-[#475569]">
              Belum ada paket untuk {labelJenjang(currentUser?.jenjang)}. Aktifkan &ldquo;Tampilkan semua jenjang&rdquo; untuk melihat paket lainnya.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {standardExams.map((exam) => {
              const attemptCount = myAttempts.filter((a) => a.examId === exam.id).length;
              const levelKey =
                exam.jenjang === 'SD' ? 'SD' : exam.jenjang === 'SMP' ? 'SMP' : 'SMA';
              return (
                <article
                  key={exam.id}
                  className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.05)] border border-[#F3E6E6] p-6 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFF5F5] text-[#C41920]">
                          {labelJenjang(exam.jenjang)}
                        </span>
                        {attemptCount > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F766E]">
                            <IconCheck className="w-3 h-3" /> {attemptCount}x selesai
                          </span>
                        )}
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={BRAND_LEVEL_ICONS[levelKey]}
                        alt={`Ikon paket ${labelJenjang(exam.jenjang)}`}
                        className="w-12 h-12 object-contain shrink-0"
                      />
                    </div>

                    <h3 className="text-base font-extrabold text-[#172033] leading-snug">
                      {exam.title}
                    </h3>

                    <div className="flex flex-wrap gap-1.5">
                      {exam.subjectIds.map((sid) => (
                        <span
                          key={sid}
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${subjectChipTone(sid)}`}
                        >
                          {subjectMap.get(sid) ?? sid}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#475569] inline-flex items-center gap-1.5 tabular-nums-mono">
                      <IconClock className="w-3.5 h-3.5 text-[#C41920]" />
                      {exam.questionIds.length} soal • {exam.durationMinutes} mnt
                    </span>
                    <Link
                      href={`/lms/ujian/${exam.id}`}
                      className="tka-btn min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C41920] hover:bg-[#94151A] text-white text-xs font-extrabold"
                    >
                      <span>{attemptCount > 0 ? 'Kerjakan lagi' : 'Mulai try out'}</span>
                      <IconArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function StudentPackagesPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FFF9F9]" />}>
      <StudentPackagesInner />
    </Suspense>
  );
}
