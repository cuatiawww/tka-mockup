'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { AnimatedBrandIcon, BRAND_LEVEL_ICONS } from '@/components/BrandLogo';
import { IconArrowRight, IconCheck, IconClock, IconLayers } from '@/components/Icons';
import { useTKA } from '@/components/TKAProvider';
import { labelJenjang, subjectChipTone } from '@/lib/formatters';
import { apiCbtStartAttempt, getTabClientSessionId } from '@/lib/cbt-api';
import {
  apiMePackageGrants,
  apiPublicListPackages,
  formatJakartaDateTime,
  formatRupiah,
  labelAccessType,
  labelGrantStatus,
  loadLocalGrants,
  loadLocalPackages,
  toneGrantStatus,
  type PkgDetailDTO,
  type StudentGrantDTO,
} from '@/lib/tryout-packages-api';

function StudentPackagesInner() {
  const { store, currentUser } = useTKA();
  const router = useRouter();
  const searchParams = useSearchParams();
  const showVoucherFocus = searchParams.get('voucher') === '1';

  const [showAllJenjang, setShowAllJenjang] = useState(false);
  const [voucherCode, setVoucherCode] = useState('');
  const [voucherFeedback, setVoucherFeedback] = useState<{
    tone: 'info' | 'error';
    text: string;
  } | null>(null);

  const [grants, setGrants] = useState<StudentGrantDTO[]>([]);
  const [catalogPackages, setCatalogPackages] = useState<PkgDetailDTO[]>([]);
  const [startingGrantId, setStartingGrantId] = useState<string | null>(null);
  const [startError, setStartError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [gRes, pRes] = await Promise.all([apiMePackageGrants(), apiPublicListPackages()]);
      if (!active) return;
      if (gRes.ok) {
        setGrants(gRes.data);
      } else if (gRes.unreachable) {
        setGrants(loadLocalGrants());
      }
      if (pRes.ok) {
        setCatalogPackages(pRes.data);
      } else if (pRes.unreachable) {
        setCatalogPackages(loadLocalPackages().filter((p) => p.status === 'PUBLISHED'));
      }
    })();
    return () => {
      active = false;
    };
  }, []);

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

  const handleStartFromGrant = async (grant: StudentGrantDTO) => {
    if (startingGrantId) return;
    setStartingGrantId(grant.id);
    setStartError(null);

    // Deterministic per-grant+attempt idempotency key so double-clicks create only 1 attempt (CBT-002)
    const idempKey = `start-${grant.id}-att-${grant.used_attempts + 1}`;
    const res = await apiCbtStartAttempt({
      grant_id: grant.id,
      idempotency_key: idempKey,
      client_session_id: getTabClientSessionId(),
    });

    if (res.ok) {
      router.push(`/lms/cbt/${res.data.attempt_id}`);
      return;
    }

    if (res.unreachable) {
      router.push(`/lms/cbt/att-local-${grant.id}`);
      return;
    }

    setStartError(res.detail);
    setStartingGrantId(null);
  };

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
    const targetPkg =
      catalogPackages.find((p) => p.price_idr > 0) ?? catalogPackages[0];
    if (targetPkg) {
      router.push(
        `/lms/checkout/${encodeURIComponent(targetPkg.package_id)}?voucher=${encodeURIComponent(cleaned)}`
      );
      return;
    }
    setVoucherFeedback({
      tone: 'info',
      text: `Kode "${cleaned}" siap digunakan saat memilih paket try out di bawah.`,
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
              Pilih simulasi TKA yang sudah aktif pada akunmu atau jelajahi paket sesuai jenjang.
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

        {startError && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-semibold text-[#B91C1C]"
          >
            {startError}
          </div>
        )}

        {/* Active GC-06 / GC-08 Granted Packages Ready for CBT */}
        {grants.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-extrabold text-[#172033]">
                Akses Try Out Aktif ({grants.length})
              </h2>
              <span className="text-xs font-semibold text-[#64748B]">
                Siap dikerjakan di ruang ujian CBT
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {grants.map((grant) => {
                const isStarting = startingGrantId === grant.id;
                const matchingPkg = catalogPackages.find(
                  (p) => p.version_id === grant.package_version_id
                );
                return (
                  <article
                    key={grant.id}
                    className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.06)] border border-[#FECACA]/70 p-6 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFF5F5] text-[#C41920]">
                            {grant.package_level_code} • v{grant.package_version_no}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${toneGrantStatus(
                              grant.status
                            )}`}
                          >
                            {labelGrantStatus(grant.status)}
                          </span>
                        </div>
                        <span className="text-[11px] font-bold text-[#64748B] tabular-nums-mono">
                          Sisa {grant.remaining_attempts}/{grant.max_attempts} percobaan
                        </span>
                      </div>

                      <h3 className="text-lg font-extrabold text-[#172033] leading-snug">
                        {grant.package_title}
                      </h3>

                      {matchingPkg && matchingPkg.sections.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {matchingPkg.sections.map((s) => (
                            <span
                              key={s.subject_id}
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${subjectChipTone(
                                s.subject_id
                              )}`}
                            >
                              {s.subject_name} ({s.selected_count})
                            </span>
                          ))}
                        </div>
                      )}

                      <p className="text-xs text-[#64748B]">
                        Berlaku hingga:{' '}
                        <strong className="text-[#334155]">
                          {formatJakartaDateTime(grant.expires_at)}
                        </strong>
                      </p>
                      {!grant.is_eligible && grant.eligibility_reason && (
                        <p className="text-xs font-semibold text-[#B91C1C]">
                          {grant.eligibility_reason}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#475569] inline-flex items-center gap-1.5 tabular-nums-mono">
                        <IconClock className="w-3.5 h-3.5 text-[#C41920]" />
                        {matchingPkg ? `${matchingPkg.total_selected} soal • ` : ''}
                        {grant.package_duration_minutes} menit
                      </span>
                      <button
                        type="button"
                        disabled={!grant.is_eligible || isStarting}
                        onClick={() => void handleStartFromGrant(grant)}
                        className="tka-btn min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#C41920] hover:bg-[#94151A] text-white text-xs sm:text-sm font-extrabold disabled:opacity-50 cursor-pointer"
                      >
                        <span>{isStarting ? 'Membuka CBT...' : 'Mulai Try Out'}</span>
                        <IconArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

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
                  Voucher sekolah mitra atau promo berlaku sesuai kuota dan masa aktif paket.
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
                placeholder="Contoh: SMA20 atau GRATIS100"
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

        {/* Published Catalog Packages (GC-06) */}
        {catalogPackages.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-base sm:text-lg font-extrabold text-[#172033]">
              Katalog Paket Terbit ({catalogPackages.length})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {catalogPackages.map((pkg) => {
                const levelKey =
                  pkg.level_code === 'SD' ? 'SD' : pkg.level_code === 'SMP' ? 'SMP' : 'SMA';
                const activeGrant = grants.find(
                  (g) => g.package_version_id === pkg.version_id && g.is_eligible
                );
                return (
                  <article
                    key={pkg.version_id}
                    className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.05)] border border-[#F3E6E6] p-6 flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-extrabold px-2.5 py-0.5 rounded-full bg-[#FFF5F5] text-[#C41920]">
                            {pkg.level_code} • {pkg.grade_name}
                          </span>
                          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155]">
                            {labelAccessType(pkg.access_type)}
                          </span>
                        </div>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={BRAND_LEVEL_ICONS[levelKey]}
                          alt={`Ikon paket ${pkg.level_name}`}
                          className="w-11 h-11 object-contain shrink-0"
                        />
                      </div>

                      <h3 className="text-base font-extrabold text-[#172033] leading-snug">
                        {pkg.title}
                      </h3>

                      <div className="flex flex-wrap gap-1.5">
                        {pkg.sections.map((s) => (
                          <span
                            key={s.subject_id}
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${subjectChipTone(
                              s.subject_id
                            )}`}
                          >
                            {s.subject_name}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#475569] inline-flex items-center gap-1.5 tabular-nums-mono">
                          <IconClock className="w-3.5 h-3.5 text-[#C41920]" />
                          {pkg.total_selected} soal • {pkg.duration_minutes} mnt
                        </p>
                        <p className="text-xs font-extrabold text-[#172033] mt-0.5">
                          {formatRupiah(pkg.price_idr)}
                        </p>
                      </div>
                      {activeGrant ? (
                        <button
                          type="button"
                          onClick={() => void handleStartFromGrant(activeGrant)}
                          className="tka-btn min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C41920] hover:bg-[#94151A] text-white text-xs font-extrabold cursor-pointer"
                        >
                          <span>Mulai</span>
                          <IconArrowRight className="w-3.5 h-3.5" />
                        </button>
                      ) : (
                        <Link
                          href={`/lms/checkout/${encodeURIComponent(pkg.package_id)}`}
                          className="tka-btn min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#B91C1C] text-white text-xs font-extrabold transition-colors"
                        >
                          <span>{pkg.price_idr > 0 ? 'Beli Paket' : 'Aktifkan'}</span>
                          <IconArrowRight className="w-3.5 h-3.5" />
                        </Link>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {/* Latihan Simulasi Tambahan */}
        {standardExams.length === 0 ? (
          <div className="bg-white rounded-3xl shadow-xs p-8 text-center space-y-2">
            <IconLayers className="w-10 h-10 text-[#CBD5E1] mx-auto" />
            <p className="text-sm font-semibold text-[#475569]">
              Belum ada paket latihan tambahan untuk {labelJenjang(currentUser?.jenjang)}.
            </p>
          </div>
        ) : (
          <section className="space-y-3">
            <h2 className="text-base sm:text-lg font-extrabold text-[#172033]">
              Latihan Simulasi Mandiri
            </h2>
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
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${subjectChipTone(
                              sid
                            )}`}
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
                        <span>{attemptCount > 0 ? 'Kerjakan lagi' : 'Mulai latihan'}</span>
                        <IconArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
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
