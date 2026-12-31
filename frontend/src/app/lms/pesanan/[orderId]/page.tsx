'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { apiCbtStartAttempt, newUuid } from '@/lib/cbt-api';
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

function OrderDetailInner() {
  const params = useParams<{ orderId: string }>();
  const router = useRouter();
  const orderId = params?.orderId ?? '';

  const [order, setOrder] = useState<OrderDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [simulating, setSimulating] = useState<string | null>(null);
  const [startingCbt, setStartingCbt] = useState(false);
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
            ? 'Pembayaran terverifikasi oleh server. Hak akses try out sudah aktif.'
            : outcome === 'EXPIRED'
            ? 'Pesanan ditandai kedaluwarsa. Hak akses tidak diaktifkan.'
            : 'Pembayaran gagal. Silakan buat pesanan baru untuk mencoba kembali.',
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
          ? 'Pembayaran terverifikasi. Hak akses try out sudah aktif dan siap digunakan.'
          : 'Status pesanan diperbarui; hak akses tidak dibuka.',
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
      client_session_id: newUuid(),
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

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B]">
              <Link href="/lms/transaksi" className="hover:text-[#B91C1C]">
                Transaksi
              </Link>
              <span>›</span>
              <span className="text-[#0F172A]">Status Pesanan</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Rincian Pembayaran
            </h1>
          </div>

          <button
            type="button"
            onClick={loadOrder}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#CBD5E1] text-xs sm:text-sm font-bold text-[#0F172A] cursor-pointer"
          >
            Cek Status Pembayaran
          </button>
        </div>

        {feedback && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3 text-sm font-semibold ${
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
            Memeriksa status pesanan dari server...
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
        ) : (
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
                <dt className="font-extrabold text-[#0F172A]">Total Dibayar</dt>
                <dd className="text-lg font-black text-[#B91C1C] tabular-nums-mono">
                  {formatIDR(order.total_idr)}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-[#64748B]">
                  {order.status === 'PAID' ? 'Waktu Terverifikasi' : 'Batas Waktu Pembayaran'}
                </dt>
                <dd className="font-semibold text-[#334155]">
                  {formatJakartaDateTime(order.status === 'PAID' ? order.paid_at : order.expires_at)}
                </dd>
              </div>
            </dl>

            {/* Pending Payment Instructions + Sandbox Verification (PAY-09) */}
            {order.status === 'PENDING' && (
              <div className="rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] p-5 space-y-4">
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-[#92400E]">
                    Menunggu Konfirmasi Pembayaran
                  </p>
                  <p className="text-xs text-[#92400E]">
                    Akses ujian masih terkunci sampai pembayaran terverifikasi otomatis oleh sistem pembayaran.
                  </p>
                </div>

                {order.transaction?.payment_code && (
                  <div className="rounded-xl bg-white px-4 py-3 space-y-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                      Kode Pembayaran ({labelPaymentMethod(order.payment_method)})
                    </p>
                    <p className="font-mono text-xs sm:text-sm font-extrabold text-[#0F172A] break-all">
                      {order.transaction.payment_code}
                    </p>
                  </div>
                )}

                {order.transaction?.provider === 'SANDBOX' && (
                  <div className="pt-2 border-t border-[#FDE68A] space-y-2.5">
                    <p className="text-xs font-bold text-[#78350F]">
                      Verifikasi Transaksi Sandbox
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={Boolean(simulating)}
                        onClick={() => handleSimulate('SETTLED')}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50"
                      >
                        {simulating === 'SETTLED' ? 'Memverifikasi...' : 'Selesaikan Pembayaran'}
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(simulating)}
                        onClick={() => handleSimulate('EXPIRED')}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#CBD5E1] text-xs font-bold text-[#475569] cursor-pointer disabled:opacity-50"
                      >
                        Tandai Kedaluwarsa
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(simulating)}
                        onClick={() => handleSimulate('FAILED')}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#FECACA] text-xs font-bold text-[#B91C1C] cursor-pointer disabled:opacity-50"
                      >
                        Tandai Gagal
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* PAID Action — Start CBT immediately */}
            {order.status === 'PAID' && (
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-extrabold text-[#065F46]">
                    Hak Akses Try Out Aktif
                  </p>
                  <p className="text-xs text-[#047857]">
                    Satu hak pengerjaan paket ini telah aktif dan siap digunakan di ruang ujian CBT.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={startingCbt || !order.grant_id}
                  onClick={handleStartCbt}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50 shrink-0 shadow-[0_6px_18px_rgba(185,28,28,0.22)]"
                >
                  {startingCbt ? 'Membuka Ruang CBT...' : 'Mulai Try Out Sekarang →'}
                </button>
              </div>
            )}

            {/* EXPIRED / FAILED Retry Action */}
            {(order.status === 'EXPIRED' || order.status === 'FAILED') && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="text-xs text-[#64748B]">
                  Pesanan ini tidak dapat dibayar lagi. Buat pesanan baru untuk melanjutkan.
                </p>
                <Link
                  href={`/lms/checkout/${encodeURIComponent(order.package_id)}`}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold inline-flex items-center"
                >
                  Coba Checkout Lagi →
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
