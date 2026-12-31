'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { newUuid } from '@/lib/cbt-api';
import {
  apiCheckoutQuote,
  apiCreateOrder,
  apiGetPackageCheckout,
  evaluateLocalVoucher,
  FALLBACK_METHODS,
  formatIDR,
  loadLocalOrders,
  saveLocalOrders,
  type CheckoutInfoDTO,
  type CheckoutQuoteDTO,
  type OrderDTO,
  type PaymentMethodCode,
} from '@/lib/payments-api';
import {
  loadLocalGrants,
  loadLocalPackages,
  saveLocalGrants,
} from '@/lib/tryout-packages-api';

function CheckoutPackageInner() {
  const params = useParams<{ packageId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { currentUser } = useTKA();

  const packageId = params?.packageId ?? '';
  const initialVoucher = searchParams.get('voucher') ?? '';

  const [info, setInfo] = useState<CheckoutInfoDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [voucherInput, setVoucherInput] = useState(initialVoucher);
  const [quote, setQuote] = useState<CheckoutQuoteDTO | null>(null);
  const [checkingVoucher, setCheckingVoucher] = useState(false);

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodCode>('QRIS');
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setLoadError(null);
      const res = await apiGetPackageCheckout(packageId);
      if (!active) return;

      let resolved: CheckoutInfoDTO | null = null;
      if (res.ok) {
        resolved = res.data;
      } else if (res.unreachable) {
        const pkg =
          loadLocalPackages().find((p) => p.package_id === packageId) ??
          loadLocalPackages().find((p) => p.status === 'PUBLISHED');
        if (pkg) {
          resolved = {
            package_id: pkg.package_id,
            package_version_id: pkg.version_id,
            code: pkg.code,
            title: pkg.title,
            description: pkg.description,
            level_code: pkg.level_code,
            grade_name: pkg.grade_name,
            question_count: pkg.total_selected || pkg.total_target || 10,
            duration_minutes: pkg.duration_minutes,
            access_days: pkg.access_days,
            max_attempts: 1,
            price_idr: pkg.price_idr,
            currency: 'IDR',
            access_type: pkg.access_type,
            methods: FALLBACK_METHODS,
            existing_active_grant_id: null,
            refund_policy_summary:
              'Pengembalian dana dapat diajukan jika hak akses belum digunakan untuk memulai CBT. Jika ujian sudah dimulai, pengajuan melalui peninjauan tim layanan.',
          };
        }
      } else {
        setLoadError(res.detail);
      }

      if (resolved) {
        setInfo(resolved);
        const baseQuote: CheckoutQuoteDTO = {
          valid_voucher: false,
          voucher_code: null,
          voucher_message: null,
          subtotal_idr: resolved.price_idr,
          discount_idr: 0,
          total_idr: resolved.price_idr,
          currency: 'IDR',
          is_zero_total: resolved.price_idr === 0,
        };
        setQuote(baseQuote);
        if (initialVoucher.trim()) {
          const qRes = await apiCheckoutQuote({
            package_version_id: resolved.package_version_id,
            voucher_code: initialVoucher.trim(),
          });
          if (active) {
            setQuote(
              qRes.ok
                ? qRes.data
                : evaluateLocalVoucher(resolved.price_idr, initialVoucher.trim())
            );
          }
        }
      }
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [initialVoucher, packageId]);

  const handleApplyVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!info) return;
    setCheckingVoucher(true);
    setSubmitError(null);
    const code = voucherInput.trim().toUpperCase();
    const res = await apiCheckoutQuote({
      package_version_id: info.package_version_id,
      voucher_code: code || null,
    });
    if (res.ok) {
      setQuote(res.data);
    } else if (res.unreachable) {
      setQuote(evaluateLocalVoucher(info.price_idr, code));
    } else {
      setSubmitError(res.detail);
    }
    setCheckingVoucher(false);
  };

  const handleProceedOrder = async () => {
    if (!info || !quote || submitting) return;
    if (!termsAccepted) {
      setSubmitError('Setujui ketentuan akses dan kebijakan pengembalian terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);

    const idempKey = `ord-${info.package_version_id}-${quote.voucher_code ?? 'none'}-${newUuid().slice(0, 8)}`;
    const method: PaymentMethodCode = quote.is_zero_total ? 'ZERO_TOTAL' : selectedMethod;

    const res = await apiCreateOrder({
      package_version_id: info.package_version_id,
      voucher_code: quote.valid_voucher ? quote.voucher_code : null,
      payment_method: method,
      terms_accepted: termsAccepted,
      idempotency_key: idempKey,
    });

    if (res.ok) {
      router.push(`/lms/pesanan/${encodeURIComponent(res.data.order_id)}`);
      return;
    }

    if (res.unreachable) {
      const now = new Date();
      const orderId = `ord-local-${Date.now()}`;
      const orderNo = `GC-ORD-${now.toISOString().slice(0, 10).replace(/-/g, '')}-${String(
        Math.floor(1000 + Math.random() * 9000)
      )}`;
      const isZero = quote.total_idr === 0;
      const grantId = isZero ? `grant-ord-${Date.now()}` : null;

      const localOrder: OrderDTO = {
        order_id: orderId,
        order_no: orderNo,
        status: isZero ? 'PAID' : 'PENDING',
        package_id: info.package_id,
        package_code: info.code,
        package_version_id: info.package_version_id,
        package_version_no: 1,
        package_title: info.title,
        level_code: info.level_code,
        duration_minutes: info.duration_minutes,
        access_days: info.access_days,
        subtotal_idr: quote.subtotal_idr,
        discount_idr: quote.discount_idr,
        total_idr: quote.total_idr,
        currency: 'IDR',
        payment_method: method,
        voucher_code: quote.valid_voucher ? quote.voucher_code : null,
        grant_id: grantId,
        grant_status: isZero ? 'ACTIVE' : null,
        grant_used_attempts: 0,
        expires_at: new Date(now.getTime() + 30 * 60 * 1000).toISOString(),
        paid_at: isZero ? now.toISOString() : null,
        created_at: now.toISOString(),
        student_name: (currentUser?.name ?? 'Alya Pratama').replace(/\s*\([^)]*Demo[^)]*\)/gi, '').trim(),
        student_email: currentUser?.email ?? 'siswa@garudacerdas.id',
        transaction: isZero
          ? null
          : {
              id: `tx-${Date.now()}`,
              provider: 'SANDBOX',
              provider_ref: `SBX-${orderNo.slice(-6)}`,
              method,
              amount_idr: quote.total_idr,
              status: 'PENDING',
              payment_code:
                method === 'VIRTUAL_ACCOUNT'
                  ? '8808001234567890'
                  : `00020101021226GARUDACERDAS${orderNo.slice(-6)}`,
              paid_at: null,
            },
        refund: null,
      };

      const existing = loadLocalOrders();
      saveLocalOrders([localOrder, ...existing]);

      if (isZero && grantId) {
        const grants = loadLocalGrants();
        saveLocalGrants([
          {
            id: grantId,
            student_id: 'stu-alya-sma',
            student_name: (currentUser?.name ?? 'Alya Pratama').replace(/\s*\([^)]*Demo[^)]*\)/gi, '').trim(),
            student_email: currentUser?.email ?? 'siswa@garudacerdas.id',
            student_level_code: info.level_code,
            student_grade_name: info.grade_name,
            package_id: info.package_id,
            package_code: info.code,
            package_version_id: info.package_version_id,
            package_version_no: 1,
            package_title: info.title,
            package_level_code: info.level_code,
            package_duration_minutes: info.duration_minutes,
            source_type: quote.valid_voucher ? 'VOUCHER' : 'ORDER',
            source_ref: orderNo,
            status: 'ACTIVE',
            granted_at: now.toISOString(),
            expires_at: new Date(now.getTime() + info.access_days * 86400000).toISOString(),
            max_attempts: 1,
            used_attempts: 0,
            remaining_attempts: 1,
            price_snapshot_idr: 0,
            note: `Aktivasi pesanan ${orderNo}`,
            revoked_reason: null,
            is_eligible: true,
            eligibility_reason: null,
          },
          ...grants,
        ]);
      }

      router.push(`/lms/pesanan/${encodeURIComponent(orderId)}`);
      return;
    }

    setSubmitError(res.detail);
    setSubmitting(false);
  };

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="space-y-6">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B]">
            <Link href="/lms/paket" className="hover:text-[#B91C1C]">
              Paket Try Out
            </Link>
            <span>›</span>
            <span className="text-[#0F172A]">Checkout Paket</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Checkout Paket
          </h1>
          <p className="text-sm text-[#475569]">
            Periksa rincian paket, terapkan kode voucher bila ada, lalu pilih metode pembayaran.
          </p>
        </div>

        {submitError && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-semibold text-[#B91C1C]"
          >
            {submitError}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Menyiapkan rincian checkout paket...
          </div>
        ) : loadError || !info || !quote ? (
          <div className="bg-white rounded-3xl p-8 text-center space-y-4 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-base font-extrabold text-[#0F172A]">Paket Tidak Tersedia untuk Checkout</p>
            <p className="text-sm text-[#64748B]">{loadError || 'Paket tidak ditemukan.'}</p>
            <Link
              href="/lms/paket"
              className="inline-flex min-h-[42px] items-center px-5 py-2 rounded-full bg-[#B91C1C] text-white text-sm font-bold"
            >
              ← Kembali ke Katalog Paket
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Package Card + Voucher + Payment Method (matching gc_doc1_ui.png) */}
            <div className="lg:col-span-8 space-y-5">
              {/* Package Info Card */}
              <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] flex items-start gap-4">
                <div className="w-14 h-14 rounded-2xl bg-[#FFF5F5] text-[#B91C1C] flex items-center justify-center text-2xl font-extrabold shrink-0">
                  ▤
                </div>
                <div className="min-w-0 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">
                      {info.title}
                    </h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#FFF5F5] text-[#B91C1C] text-xs font-bold">
                      {info.level_code} • {info.grade_name}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm font-semibold text-[#475569]">
                    <span>{info.question_count} soal</span>
                    <span className="text-[#CBD5E1]">|</span>
                    <span>{info.duration_minutes} menit</span>
                    <span className="text-[#CBD5E1]">|</span>
                    <span>1 kali akses (berlaku {info.access_days} hari)</span>
                  </div>
                </div>
              </section>

              {/* Voucher Card */}
              <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-3.5">
                <label htmlFor="checkout-voucher" className="block text-base font-extrabold text-[#0F172A]">
                  Kode voucher
                </label>
                <form onSubmit={handleApplyVoucher} className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="checkout-voucher"
                    type="text"
                    value={voucherInput}
                    onChange={(e) => setVoucherInput(e.target.value.toUpperCase())}
                    placeholder="Masukkan kode voucher (opsional)"
                    className="flex-1 min-h-[46px] rounded-xl border border-[#CBD5E1] px-4 text-sm font-bold text-[#0F172A] uppercase focus:outline-none focus:border-[#B91C1C]"
                  />
                  <button
                    type="submit"
                    disabled={checkingVoucher}
                    className="min-h-[46px] px-6 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {checkingVoucher ? 'Memeriksa...' : 'Terapkan'}
                  </button>
                </form>

                {quote.voucher_message && (
                  <div
                    role="status"
                    className={`rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold flex items-center gap-2 ${
                      quote.valid_voucher
                        ? 'bg-[#ECFDF5] text-[#047857]'
                        : 'bg-[#FEF2F2] text-[#B91C1C]'
                    }`}
                  >
                    <span>{quote.valid_voucher ? '✓' : '!'}</span>
                    <span>{quote.voucher_message}</span>
                  </div>
                )}
              </section>

              {/* Payment Method Card (hidden when Total is Rp0 — PAY-05) */}
              {quote.is_zero_total ? (
                <section className="rounded-3xl bg-[#ECFDF5] border border-[#A7F3D0] p-5 sm:p-6 space-y-1.5">
                  <h2 className="text-base font-extrabold text-[#065F46]">
                    Total Pembayaran Rp0 — Tanpa Gateway Eksternal
                  </h2>
                  <p className="text-sm text-[#047857]">
                    Hak akses paket akan diverifikasi dan diaktifkan langsung oleh server setelah Anda mengonfirmasi pesanan.
                  </p>
                </section>
              ) : (
                <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Pilih Metode Pembayaran
                  </h2>

                  <div className="space-y-3">
                    {info.methods.map((m) => {
                      const isSelected = selectedMethod === m.code;
                      return (
                        <label
                          key={m.code}
                          className={`flex items-center justify-between gap-4 rounded-2xl border-2 px-4 py-3.5 cursor-pointer transition-colors ${
                            isSelected
                              ? 'border-[#B91C1C] bg-[#FFF8F8]'
                              : 'border-[#E2E8F0] hover:border-[#CBD5E1] bg-white'
                          }`}
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <input
                              type="radio"
                              name="payment_method"
                              value={m.code}
                              checked={isSelected}
                              onChange={() => setSelectedMethod(m.code)}
                              className="w-4 h-4 accent-[#B91C1C] shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                                {m.label}
                              </p>
                              <p className="text-xs text-[#64748B] mt-0.5">{m.description}</p>
                            </div>
                          </div>
                          {isSelected && (
                            <span className="px-2.5 py-1 rounded-full bg-[#FEE2E2] text-[#B91C1C] text-xs font-extrabold shrink-0">
                              Dipilih
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Terms & Refund Transparency (clean, no nested border card) */}
              <div className="px-1 space-y-2">
                <label className="flex items-start gap-2.5 cursor-pointer text-xs sm:text-sm text-[#334155]">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#B91C1C] shrink-0"
                  />
                  <span>
                    Saya memahami harga, masa berlaku akses ({info.access_days} hari, 1 kali percobaan), dan kebijakan pengembalian dana Garuda Cerdas.
                  </span>
                </label>
                <p className="text-xs text-[#64748B] pl-6.5">{info.refund_policy_summary}</p>
              </div>
            </div>

            {/* RIGHT STICKY COLUMN: Ringkasan Pesanan (matching gc_doc1_ui.png) */}
            <aside className="lg:col-span-4 lg:sticky lg:top-6 bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-5">
              <h2 className="text-lg font-extrabold text-[#0F172A] pb-3 border-b border-[#F1F5F9]">
                Ringkasan Pesanan
              </h2>

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#475569]">Harga tes</span>
                  <span className="font-bold text-[#0F172A] tabular-nums-mono">
                    {formatIDR(quote.subtotal_idr)}
                  </span>
                </div>

                {quote.discount_idr > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#475569]">
                      Diskon voucher {quote.voucher_code ? `(${quote.voucher_code})` : ''}
                    </span>
                    <span className="font-bold text-[#047857] tabular-nums-mono">
                      −{formatIDR(quote.discount_idr)}
                    </span>
                  </div>
                )}

                <div className="pt-3 border-t border-[#F1F5F9] flex items-center justify-between gap-2">
                  <span className="text-base font-extrabold text-[#0F172A]">Total</span>
                  <span className="text-2xl font-black text-[#B91C1C] tabular-nums-mono">
                    {formatIDR(quote.total_idr)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={submitting || !termsAccepted}
                onClick={handleProceedOrder}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold shadow-[0_6px_18px_rgba(185,28,28,0.22)] cursor-pointer disabled:opacity-50"
              >
                {submitting
                  ? 'Memproses Pesanan...'
                  : quote.is_zero_total
                  ? 'Aktifkan Akses Sekarang →'
                  : 'Lanjut ke Pembayaran →'}
              </button>

              <p className="text-xs text-[#64748B] flex items-start gap-2">
                <span className="font-extrabold text-[#475569] shrink-0">ⓘ</span>
                <span>Akses dibuka setelah pembayaran terverifikasi.</span>
              </p>
            </aside>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function LMSCheckoutPackagePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FFF9F9] text-sm text-[#475569]">
          Memuat halaman checkout...
        </div>
      }
    >
      <CheckoutPackageInner />
    </Suspense>
  );
}
