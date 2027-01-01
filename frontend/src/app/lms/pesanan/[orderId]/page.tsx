'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { BrandLogo } from '@/components/BrandLogo';
import { apiCbtStartAttempt, getTabClientSessionId } from '@/lib/cbt-api';
import {
  apiGetOrder,
  apiSandboxSimulateOrder,
  formatIDR,
  labelOrderStatus,
  labelPaymentMethod,
  loadLocalOrders,
  saveLocalOrders,
  toneOrderStatus,
  type OrderDTO,
} from '@/lib/payments-api';
import {
  formatJakartaDateTime,
  loadLocalGrants,
  saveLocalGrants,
} from '@/lib/tryout-packages-api';

function formatCountdown(remainingSeconds: number): string {
  const safe = Math.max(0, Math.floor(remainingSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (v: number) => String(v).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

function paymentStepsFor(method: string): string[] {
  const m = method.toUpperCase();
  if (m === 'QRIS') {
    return [
      'Buka aplikasi m-Banking atau dompet digital yang mendukung QRIS.',
      'Salin atau pindai kode pembayaran QRIS di atas dan pastikan nominal sesuai.',
      'Selesaikan konfirmasi PIN — sistem otomatis menerbitkan invoice & membuka akses ujian.',
    ];
  }
  if (m === 'EWALLET') {
    return [
      'Buka aplikasi dompet digital pilihanmu dan pilih menu Bayar / Transfer Tagihan.',
      'Masukkan kode pembayaran di atas lalu periksa kesesuaian nominal tagihan.',
      'Konfirmasi pembayaran hingga invoice resmi berstatus LUNAS muncul di halaman ini.',
    ];
  }
  return [
    'Buka aplikasi m-Banking / ATM dan pilih menu Transfer Virtual Account.',
    'Masukkan nomor Virtual Account di atas lalu pastikan nama penerima Garuda Cerdas.',
    'Selesaikan transaksi — akses try out dan invoice resmi akan langsung aktif.',
  ];
}

function OrderDetailInner() {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const orderId = params?.orderId ?? '';

  const [order, setOrder] = useState<OrderDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState<string | null>(null);
  const [startingCbt, setStartingCbt] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadOrder = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    const res = await apiGetOrder(orderId);
    if (res.ok) {
      setOrder(res.data);
    } else if (res.unreachable) {
      const found = loadLocalOrders().find((o) => o.order_id === orderId) ?? null;
      setOrder(found);
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setLoading(false);
  }, [orderId]);

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  // Live ticking countdown while order is PENDING
  useEffect(() => {
    if (!order || order.status !== 'PENDING') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [order]);

  const remainingSeconds = useMemo(() => {
    if (!order?.expires_at) return 0;
    const targetMs = new Date(order.expires_at).getTime();
    if (Number.isNaN(targetMs)) return 0;
    return Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  }, [nowMs, order?.expires_at]);

  const invoiceNumber = useMemo(() => {
    if (!order) return '';
    return `INV-${order.order_no}`;
  }, [order]);

  const handleCopyCode = async () => {
    const code = order?.transaction?.payment_code;
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handlePrintInvoice = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const handleSimulate = async (outcome: 'SETTLED' | 'EXPIRED' | 'FAILED') => {
    if (!order || simulating) return;
    setSimulating(outcome);
    setFeedback(null);

    const res = await apiSandboxSimulateOrder(order.order_id, outcome);
    if (res.ok) {
      setOrder(res.data);
      setFeedback({
        type: outcome === 'SETTLED' ? 'ok' : 'err',
        text:
          outcome === 'SETTLED'
            ? 'Pembayaran berhasil dikonfirmasi! Invoice resmi diterbitkan dan hak akses try out kini aktif.'
            : outcome === 'EXPIRED'
            ? 'Batas waktu pesanan berakhir. Hak akses ujian tidak diaktifkan.'
            : 'Pembayaran gagal diproses. Silakan buat pesanan baru untuk melanjutkan.',
      });
    } else if (res.unreachable) {
      const now = new Date().toISOString();
      const isPaid = outcome === 'SETTLED';
      const grantId = isPaid ? order.grant_id ?? `grant-ord-${Date.now()}` : null;
      const updated: OrderDTO = {
        ...order,
        status: isPaid ? 'PAID' : outcome,
        paid_at: isPaid ? now : null,
        grant_id: grantId,
        grant_status: isPaid ? 'ACTIVE' : null,
        transaction: order.transaction
          ? { ...order.transaction, status: outcome, paid_at: isPaid ? now : null }
          : null,
      };
      const nextList = loadLocalOrders().map((o) => (o.order_id === order.order_id ? updated : o));
      saveLocalOrders(nextList);

      if (isPaid && grantId) {
        const grants = loadLocalGrants();
        if (!grants.some((g) => g.id === grantId)) {
          saveLocalGrants([
            {
              id: grantId,
              student_id: 'stu-alya-sma',
              student_name: order.student_name ?? 'Alya Pratama',
              student_email: order.student_email ?? 'siswa@garudacerdas.id',
              student_level_code: order.level_code || 'SMA',
              student_grade_name: 'Kelas 12',
              package_id: order.package_id,
              package_code: order.package_code,
              package_version_id: order.package_version_id,
              package_version_no: order.package_version_no,
              package_title: order.package_title,
              package_level_code: order.level_code || 'SMA',
              package_duration_minutes: order.duration_minutes,
              source_type: 'ORDER',
              source_ref: order.order_no,
              status: 'ACTIVE',
              granted_at: now,
              expires_at: new Date(Date.now() + order.access_days * 86400000).toISOString(),
              max_attempts: 1,
              used_attempts: 0,
              remaining_attempts: 1,
              price_snapshot_idr: order.total_idr,
              note: `Pembayaran pesanan ${order.order_no}`,
              revoked_reason: null,
              is_eligible: true,
              eligibility_reason: null,
            },
            ...grants,
          ]);
        }
      }
      setOrder(updated);
      setFeedback({
        type: isPaid ? 'ok' : 'err',
        text: isPaid
          ? 'Pembayaran berhasil dikonfirmasi! Invoice resmi diterbitkan dan hak akses try out kini aktif.'
          : 'Status pesanan diperbarui; hak akses ujian tidak dibuka.',
      });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setSimulating(null);
  };

  const handleStartCbt = async () => {
    if (!order?.grant_id || startingCbt) return;
    setStartingCbt(true);
    setFeedback(null);
    const res = await apiCbtStartAttempt({
      grant_id: order.grant_id,
      idempotency_key: `start-${order.grant_id}-att-1`,
      client_session_id: getTabClientSessionId(),
    });
    if (res.ok) {
      router.push(`/lms/cbt/${encodeURIComponent(res.data.attempt_id)}`);
      return;
    }
    if (res.unreachable) {
      router.push(`/lms/cbt/att-local-${encodeURIComponent(order.grant_id)}`);
      return;
    }
    setFeedback({ type: 'err', text: res.detail });
    setStartingCbt(false);
  };

  const isUrgent = order?.status === 'PENDING' && remainingSeconds > 0 && remainingSeconds <= 300;

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Top Page Header (hidden when printing invoice) */}
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B]">
              <Link href="/lms/transaksi" className="hover:text-[#B91C1C]">
                Transaksi
              </Link>
              <span>›</span>
              <span className="text-[#0F172A]">
                {order?.status === 'PAID' ? 'Invoice Pembayaran' : 'Status Pesanan'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              {order?.status === 'PAID' ? 'Invoice Pembayaran' : 'Rincian Pembayaran'}
            </h1>
          </div>

          <button
            type="button"
            onClick={loadOrder}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#CBD5E1] text-xs sm:text-sm font-bold text-[#0F172A] cursor-pointer"
          >
            Perbarui Status
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3 text-sm font-semibold print:hidden ${
              feedback.type === 'ok'
                ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]'
                : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Memeriksa status pesanan...
          </div>
        ) : !order ? (
          <div className="bg-white rounded-3xl p-8 text-center space-y-3 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-base font-extrabold text-[#0F172A]">Pesanan Tidak Ditemukan</p>
            <Link
              href="/lms/paket"
              className="inline-flex min-h-[42px] items-center px-5 py-2 rounded-full bg-[#B91C1C] text-white text-sm font-bold"
            >
              Lihat Paket Try Out
            </Link>
          </div>
        ) : order.status === 'PAID' ? (
          /* ================================================================
             OFFICIAL PRINTABLE INVOICE (when status === 'PAID')
             ================================================================ */
          <div className="space-y-5">
            {/* Primary Action Banner above invoice (hidden on print) */}
            <div className="rounded-3xl bg-[#ECFDF5] border border-[#A7F3D0] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 print:hidden">
              <div className="space-y-1">
                <p className="text-sm sm:text-base font-extrabold text-[#065F46]">
                  Pembayaran Lunas • Hak Akses Try Out Aktif
                </p>
                <p className="text-xs sm:text-sm text-[#047857]">
                  Invoice resmi telah diterbitkan. Kamu dapat mencetak invoice atau langsung memulai try out sekarang.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handlePrintInvoice}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#047857]/30 text-[#065F46] text-xs sm:text-sm font-extrabold cursor-pointer"
                >
                  Cetak / Unduh Invoice
                </button>
                <button
                  type="button"
                  disabled={startingCbt || !order.grant_id}
                  onClick={handleStartCbt}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50 shadow-[0_6px_18px_rgba(185,28,28,0.22)]"
                >
                  {startingCbt ? 'Membuka Ruang CBT...' : 'Mulai Try Out Sekarang →'}
                </button>
              </div>
            </div>

            {/* Official Printable Invoice Document */}
            <article className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_8px_30px_rgba(15,23,42,0.05)] print:shadow-none print:rounded-none print:p-0 space-y-6">
              {/* Invoice Brand Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
                <div className="space-y-1.5">
                  <BrandLogo size="sm" />
                  <p className="text-xs text-[#64748B]">
                    Platform Try Out TKA Online • garudacerdas.id
                  </p>
                </div>
                <div className="text-left sm:text-right space-y-1">
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#ECFDF5] text-[#047857] text-xs font-black tracking-wider uppercase">
                    LUNAS
                  </span>
                  <p className="text-sm font-extrabold text-[#0F172A] tabular-nums-mono">
                    {invoiceNumber}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    Diterbitkan: {formatJakartaDateTime(order.paid_at)}
                  </p>
                </div>
              </div>

              {/* Billing Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div className="space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Ditagihkan Kepada
                  </p>
                  <p className="font-extrabold text-[#0F172A]">
                    {(order.student_name || 'Peserta Garuda Cerdas').replace(/\s*\([^)]*Demo[^)]*\)/gi, '').trim()}
                  </p>
                  {order.student_email && (
                    <p className="text-xs text-[#475569]">{order.student_email}</p>
                  )}
                  <p className="text-xs text-[#64748B]">Jenjang {order.level_code || 'SMA'}</p>
                </div>

                <div className="space-y-1 sm:text-right">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    Detail Transaksi
                  </p>
                  <p className="text-xs text-[#334155]">
                    No. Pesanan:{' '}
                    <span className="font-bold text-[#0F172A] tabular-nums-mono">
                      {order.order_no}
                    </span>
                  </p>
                  <p className="text-xs text-[#334155]">
                    Metode:{' '}
                    <span className="font-bold text-[#0F172A]">
                      {labelPaymentMethod(order.payment_method)}
                    </span>
                  </p>
                  <p className="text-xs text-[#334155]">
                    Masa Berlaku Akses:{' '}
                    <span className="font-bold text-[#0F172A]">
                      {order.access_days} hari (1x pengerjaan)
                    </span>
                  </p>
                </div>
              </div>

              {/* Line Items Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-y border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#64748B]">
                      <th className="py-3 pr-4 font-extrabold">Deskripsi Paket</th>
                      <th className="py-3 pr-4 font-extrabold text-center">Kuota</th>
                      <th className="py-3 font-extrabold text-right">Nominal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    <tr>
                      <td className="py-4 pr-4">
                        <p className="font-extrabold text-[#0F172A]">{order.package_title}</p>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          Durasi ujian {order.duration_minutes} menit • Rapor analisis kompetensi &amp; pembahasan lengkap
                        </p>
                      </td>
                      <td className="py-4 pr-4 text-center font-semibold text-[#334155]">1x Tes</td>
                      <td className="py-4 text-right font-bold text-[#0F172A] tabular-nums-mono">
                        {formatIDR(order.subtotal_idr)}
                      </td>
                    </tr>
                    {order.discount_idr > 0 && (
                      <tr>
                        <td className="py-3 pr-4 text-[#047857] font-semibold">
                          Potongan Voucher {order.voucher_code ? `(${order.voucher_code})` : ''}
                        </td>
                        <td className="py-3 pr-4 text-center text-[#64748B]">—</td>
                        <td className="py-3 text-right font-bold text-[#047857] tabular-nums-mono">
                          −{formatIDR(order.discount_idr)}
                        </td>
                      </tr>
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#0F172A]">
                      <td colSpan={2} className="py-4 font-extrabold text-[#0F172A]">
                        Total Lunas
                      </td>
                      <td className="py-4 text-right text-lg font-black text-[#B91C1C] tabular-nums-mono">
                        {formatIDR(order.total_idr)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Invoice Verification Footer */}
              <div className="pt-4 border-t border-[#F1F5F9] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#64748B]">
                <p>
                  Invoice ini diterbitkan secara elektronik oleh sistem Garuda Cerdas dan sah sebagai bukti pembayaran resmi.
                </p>
                <Link
                  href="/lms/transaksi"
                  className="font-bold text-[#B91C1C] hover:underline shrink-0 print:hidden"
                >
                  Lihat Semua Transaksi →
                </Link>
              </div>
            </article>
          </div>
        ) : (
          /* ================================================================
             PENDING / EXPIRED / FAILED ORDER CARD + LIVE COUNTDOWN TIMER
             ================================================================ */
          <div className="bg-white rounded-3xl p-6 sm:p-8 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-6">
            {/* Status Header */}
            <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#F1F5F9]">
              <div>
                <p className="text-xs font-bold text-[#64748B] tabular-nums-mono">{order.order_no}</p>
                <h2 className="text-xl font-extrabold text-[#0F172A] mt-0.5">
                  {order.package_title}
                </h2>
              </div>
              <span
                className={`px-3 py-1 rounded-full text-xs font-extrabold ${toneOrderStatus(
                  order.status
                )}`}
              >
                {labelOrderStatus(order.status)}
              </span>
            </div>

            {/* Live Running Countdown Banner when PENDING */}
            {order.status === 'PENDING' && (
              <div
                className={`rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border ${
                  remainingSeconds === 0
                    ? 'bg-[#FEF2F2] border-[#FECACA]'
                    : isUrgent
                    ? 'bg-[#FEF2F2] border-[#FCA5A5]'
                    : 'bg-[#FFFBEB] border-[#FDE68A]'
                }`}
              >
                <div className="space-y-0.5">
                  <p
                    className={`text-xs font-extrabold uppercase tracking-wider ${
                      remainingSeconds === 0 || isUrgent ? 'text-[#B91C1C]' : 'text-[#92400E]'
                    }`}
                  >
                    {remainingSeconds === 0
                      ? 'Batas Waktu Pembayaran Berakhir'
                      : 'Sisa Waktu Pembayaran'}
                  </p>
                  <p className="text-xs text-[#475569]">
                    Selesaikan sebelum{' '}
                    <span className="font-bold text-[#0F172A]">
                      {formatJakartaDateTime(order.expires_at)}
                    </span>{' '}
                    agar invoice dan akses ujian langsung aktif.
                  </p>
                </div>

                <div
                  aria-live="polite"
                  className={`px-4 py-2 rounded-xl text-center shrink-0 tabular-nums-mono font-black text-2xl tracking-tight ${
                    remainingSeconds === 0 || isUrgent
                      ? 'bg-[#B91C1C] text-white'
                      : 'bg-white text-[#92400E] border border-[#FCD34D]'
                  }`}
                >
                  {formatCountdown(remainingSeconds)}
                </div>
              </div>
            )}

            {/* Order Receipt Breakdown */}
            <dl className="divide-y divide-[#F1F5F9] text-sm">
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-[#64748B]">Metode Pembayaran</dt>
                <dd className="font-bold text-[#0F172A]">{labelPaymentMethod(order.payment_method)}</dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-[#64748B]">Harga Tes</dt>
                <dd className="font-bold text-[#0F172A] tabular-nums-mono">
                  {formatIDR(order.subtotal_idr)}
                </dd>
              </div>
              {order.discount_idr > 0 && (
                <div className="py-2.5 flex justify-between gap-2">
                  <dt className="text-[#64748B]">
                    Potongan Voucher {order.voucher_code ? `(${order.voucher_code})` : ''}
                  </dt>
                  <dd className="font-bold text-[#047857] tabular-nums-mono">
                    −{formatIDR(order.discount_idr)}
                  </dd>
                </div>
              )}
              <div className="py-3 flex justify-between gap-2">
                <dt className="font-extrabold text-[#0F172A]">Total Tagihan</dt>
                <dd className="text-lg font-black text-[#B91C1C] tabular-nums-mono">
                  {formatIDR(order.total_idr)}
                </dd>
              </div>
            </dl>

            {/* Pending Payment Instructions & Confirmation */}
            {order.status === 'PENDING' && (
              <div className="space-y-4 pt-2 border-t border-[#F1F5F9]">
                {order.transaction?.payment_code && (
                  <div className="rounded-2xl bg-[#F8FAFC] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                        Kode Pembayaran ({labelPaymentMethod(order.payment_method)})
                      </p>
                      <p className="font-mono text-xs sm:text-sm font-extrabold text-[#0F172A] break-all">
                        {order.transaction.payment_code}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="min-h-[38px] px-4 py-1.5 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#CBD5E1] text-xs font-bold text-[#0F172A] cursor-pointer shrink-0"
                    >
                      {copiedCode ? 'Tersalin ✓' : 'Salin Kode'}
                    </button>
                  </div>
                )}

                <div className="space-y-1.5">
                  <p className="text-xs font-extrabold text-[#0F172A]">Cara Menyelesaikan Pembayaran</p>
                  <ol className="list-decimal list-inside space-y-1 text-xs text-[#475569]">
                    {paymentStepsFor(order.payment_method).map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>

                {order.transaction?.provider === 'SANDBOX' && (
                  <div className="pt-3 border-t border-[#F1F5F9] space-y-2.5">
                    <p className="text-xs font-bold text-[#475569]">
                      Konfirmasi Pembayaran Langsung
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={Boolean(simulating)}
                        onClick={() => handleSimulate('SETTLED')}
                        className="min-h-[44px] px-5 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50 shadow-[0_6px_16px_rgba(4,120,87,0.2)]"
                      >
                        {simulating === 'SETTLED'
                          ? 'Menerbitkan Invoice...'
                          : 'Konfirmasi Pembayaran & Terbitkan Invoice'}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(simulating)}
                        onClick={() => handleSimulate('EXPIRED')}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#F8FAFC] border border-[#CBD5E1] text-xs font-bold text-[#475569] cursor-pointer disabled:opacity-50"
                      >
                        Tandai Kedaluwarsa
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(simulating)}
                        onClick={() => handleSimulate('FAILED')}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#FECACA] text-xs font-bold text-[#B91C1C] cursor-pointer disabled:opacity-50"
                      >
                        Tandai Gagal
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* EXPIRED / FAILED Retry Action */}
            {(order.status === 'EXPIRED' || order.status === 'FAILED') && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F1F5F9]">
                <p className="text-xs text-[#64748B]">
                  Pesanan ini sudah tidak berlaku. Buat pesanan baru untuk melanjutkan try out.
                </p>
                <Link
                  href={`/lms/checkout/${encodeURIComponent(order.package_id)}`}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold inline-flex items-center"
                >
                  Buat Pesanan Baru →
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function LMSOrderDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FFF9F9] text-sm text-[#475569]">
          Memuat status pembayaran...
        </div>
      }
    >
      <OrderDetailInner />
    </Suspense>
  );
}
