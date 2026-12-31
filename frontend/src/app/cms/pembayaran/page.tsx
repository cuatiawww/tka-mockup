'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { formatJakartaDateTime } from '@/lib/tryout-packages-api';
import {
  apiAdminCreateVoucher,
  apiAdminListMentoring,
  apiAdminListPayments,
  apiAdminListVouchers,
  apiAdminRefundOrder,
  apiAdminUpdateMentoring,
  apiAdminUpdateVoucher,
  formatIDR,
  labelOrderStatus,
  labelPaymentMethod,
  loadLocalMentoring,
  loadLocalOrders,
  loadLocalVouchers,
  saveLocalMentoring,
  saveLocalOrders,
  saveLocalVouchers,
  toneOrderStatus,
  type AdminVoucherDTO,
  type MentoringRequestDTO,
  type OrderDTO,
} from '@/lib/payments-api';

type FinanceTab = 'payments' | 'vouchers' | 'mentoring';

export default function CMSPembayaranPage() {
  const { currentUser } = useTKA();
  const isAdmin = currentUser?.role === 'super_admin';

  const [tab, setTab] = useState<FinanceTab>('payments');
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [vouchers, setVouchers] = useState<AdminVoucherDTO[]>([]);
  const [mentoring, setMentoring] = useState<MentoringRequestDTO[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [query, setQuery] = useState('');

  // Refund modal
  const [refundOrder, setRefundOrder] = useState<OrderDTO | null>(null);
  const [refundReason, setRefundReason] = useState('');
  const [submittingRefund, setSubmittingRefund] = useState(false);

  // Create Voucher modal
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [vCode, setVCode] = useState('');
  const [vTitle, setVTitle] = useState('');
  const [vType, setVType] = useState<'PERCENT' | 'FIXED'>('PERCENT');
  const [vValue, setVValue] = useState('20');
  const [vMaxDisc, setVMaxDisc] = useState('10000');
  const [vMinOrder, setVMinOrder] = useState('0');
  const [vQuota, setVQuota] = useState('100');
  const [savingVoucher, setSavingVoucher] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [pRes, vRes, mRes] = await Promise.all([
      apiAdminListPayments(),
      apiAdminListVouchers(),
      apiAdminListMentoring(),
    ]);
    setOrders(pRes.ok ? pRes.data : loadLocalOrders());
    setVouchers(vRes.ok ? vRes.data : loadLocalVouchers());
    setMentoring(mRes.ok ? mRes.data : loadLocalMentoring());
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !vCode.trim()) return;
    setSavingVoucher(true);
    setFeedback(null);
    const payload = {
      code: vCode.trim().toUpperCase(),
      title: vTitle.trim() || `Voucher ${vCode.trim().toUpperCase()}`,
      discount_type: vType,
      value: Math.max(1, Number(vValue) || 1),
      max_discount_idr: vType === 'PERCENT' && Number(vMaxDisc) > 0 ? Number(vMaxDisc) : null,
      min_order_idr: Math.max(0, Number(vMinOrder) || 0),
      quota: Math.max(1, Number(vQuota) || 1),
      per_student_limit: 1,
      active: true,
    };
    const res = await apiAdminCreateVoucher(payload);
    if (res.ok) {
      setVouchers((prev) => [res.data, ...prev]);
      setVoucherModalOpen(false);
      setVCode('');
      setVTitle('');
      setFeedback({ type: 'ok', text: `Voucher "${res.data.code}" berhasil dibuat.` });
    } else if (res.unreachable) {
      const nextItem: AdminVoucherDTO = {
        id: `vch-local-${Date.now()}`,
        code: payload.code,
        title: payload.title,
        discount_type: payload.discount_type,
        value: payload.value,
        max_discount_idr: payload.max_discount_idr,
        min_order_idr: payload.min_order_idr,
        quota: payload.quota,
        per_student_limit: payload.per_student_limit,
        redeemed_count: 0,
        reserved_count: 0,
        remaining_quota: payload.quota,
        active: true,
        created_at: new Date().toISOString(),
      };
      const nextList = [nextItem, ...vouchers];
      saveLocalVouchers(nextList);
      setVouchers(nextList);
      setVoucherModalOpen(false);
      setVCode('');
      setVTitle('');
      setFeedback({ type: 'ok', text: `Voucher "${nextItem.code}" berhasil dibuat.` });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setSavingVoucher(false);
  };

  const handleToggleVoucher = async (v: AdminVoucherDTO) => {
    if (!isAdmin) return;
    const nextActive = !v.active;
    const res = await apiAdminUpdateVoucher(v.id, { active: nextActive });
    if (res.ok || (!res.ok && res.unreachable)) {
      const nextList = vouchers.map((item) =>
        item.id === v.id ? { ...item, active: nextActive } : item
      );
      if (!res.ok && res.unreachable) saveLocalVouchers(nextList);
      setVouchers(nextList);
      setFeedback({
        type: 'ok',
        text: `Voucher "${v.code}" ${nextActive ? 'diaktifkan' : 'dinonaktifkan'}.`,
      });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
  };

  const handleSubmitRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !refundOrder || refundReason.trim().length < 5) return;
    setSubmittingRefund(true);
    setFeedback(null);
    const res = await apiAdminRefundOrder(refundOrder.order_id, refundReason.trim());
    if (res.ok) {
      setOrders((prev) =>
        prev.map((o) => (o.order_id === res.data.order_id ? res.data : o))
      );
      setRefundOrder(null);
      setRefundReason('');
      setFeedback({
        type: 'ok',
        text:
          res.data.status === 'REFUNDED'
            ? `Pengembalian dana untuk ${res.data.order_no} berhasil diproses dan hak akses dicabut.`
            : `Pesanan ${res.data.order_no} telah memiliki percobaan CBT sehingga masuk antrean Tinjauan Pengembalian tanpa menghapus hasil ujian.`,
      });
    } else if (res.unreachable) {
      const used = refundOrder.grant_used_attempts > 0;
      const updated: OrderDTO = {
        ...refundOrder,
        status: used ? 'REFUND_PENDING' : 'REFUNDED',
        grant_status: used ? refundOrder.grant_status : 'REVOKED',
        refund: {
          id: `rfn-${Date.now()}`,
          status: used ? 'MANUAL_REVIEW' : 'REFUNDED',
          amount_idr: refundOrder.total_idr,
          reason: refundReason.trim(),
          created_at: new Date().toISOString(),
        },
      };
      const nextList = orders.map((o) => (o.order_id === updated.order_id ? updated : o));
      saveLocalOrders(nextList);
      setOrders(nextList);
      setRefundOrder(null);
      setRefundReason('');
      setFeedback({
        type: 'ok',
        text: used
          ? `Pesanan ${updated.order_no} masuk peninjauan manual tanpa menghapus hasil ujian.`
          : `Pengembalian dana untuk ${updated.order_no} selesai dan hak akses dicabut.`,
      });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setSubmittingRefund(false);
  };

  const handleMentoringStatus = async (
    req: MentoringRequestDTO,
    nextStatus: 'CONFIRMED' | 'COMPLETED' | 'CANCELLED'
  ) => {
    const res = await apiAdminUpdateMentoring(req.id, nextStatus);
    if (res.ok || (!res.ok && res.unreachable)) {
      const nextList = mentoring.map((m) =>
        m.id === req.id ? { ...m, status: nextStatus } : m
      );
      if (!res.ok && res.unreachable) saveLocalMentoring(nextList);
      setMentoring(nextList);
      setFeedback({ type: 'ok', text: 'Status permintaan bimbingan berhasil diperbarui.' });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
  };

  const filteredOrders = orders.filter((o) => {
    if (statusFilter !== 'ALL' && o.status !== statusFilter) return false;
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      const hay = `${o.order_no} ${o.student_name ?? ''} ${o.student_email ?? ''} ${o.package_title}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const paidRevenue = orders
    .filter((o) => o.status === 'PAID')
    .reduce((acc, o) => acc + o.total_idr, 0);

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6">
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
              Operasional Transaksi &amp; Pendampingan
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Pembayaran, Voucher &amp; Bimbingan
            </h1>
            <p className="text-sm text-[#475569]">
              Pantau rekonsiliasi pesanan try out, kelola kuota voucher promo, dan tindak lanjuti permintaan bimbingan siswa.
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setTab('vouchers');
                setVoucherModalOpen(true);
              }}
              className="min-h-[42px] px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer shrink-0"
            >
              + Buat Voucher Promo
            </button>
          )}
        </section>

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

        {/* 3 Compact KPI Tiles */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div className="rounded-2xl bg-white px-5 py-4 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-xs font-bold text-[#64748B]">Total Penerimaan Lunas</p>
            <p className="text-2xl font-extrabold text-[#047857] tabular-nums-mono mt-1">
              {formatIDR(paidRevenue)}
            </p>
          </div>
          <div className="rounded-2xl bg-white px-5 py-4 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-xs font-bold text-[#64748B]">Voucher Promo Aktif</p>
            <p className="text-2xl font-extrabold text-[#B91C1C] tabular-nums-mono mt-1">
              {vouchers.filter((v) => v.active).length}
            </p>
          </div>
          <div className="rounded-2xl bg-white px-5 py-4 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-xs font-bold text-[#64748B]">Permintaan Bimbingan</p>
            <p className="text-2xl font-extrabold text-[#0F172A] tabular-nums-mono mt-1">
              {mentoring.length}
            </p>
          </div>
        </section>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3">
          {(
            [
              { id: 'payments', label: `Transaksi (${orders.length})` },
              { id: 'vouchers', label: `Voucher Promo (${vouchers.length})` },
              { id: 'mentoring', label: `Permintaan Bimbingan (${mentoring.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-bold cursor-pointer ${
                tab === t.id
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-white text-[#475569] border border-[#E2E8F0] hover:bg-[#F8FAFC]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Memuat data operasional pembayaran...
          </div>
        ) : tab === 'payments' ? (
          <section className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F1F5F9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', 'PAID', 'PENDING', 'EXPIRED', 'REFUNDED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]'
                    }`}
                  >
                    {st === 'ALL' ? 'Semua' : labelOrderStatus(st)}
                  </button>
                ))}
              </div>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari no. pesanan, siswa, paket..."
                className="min-h-[38px] rounded-xl border border-[#CBD5E1] px-3 text-xs sm:text-sm text-[#0F172A] sm:w-64"
              />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 px-4 font-extrabold">Pesanan &amp; Peserta</th>
                    <th className="py-3 px-3 font-extrabold">Paket</th>
                    <th className="py-3 px-3 font-extrabold">Metode</th>
                    <th className="py-3 px-3 font-extrabold text-right">Total</th>
                    <th className="py-3 px-3 font-extrabold">Status</th>
                    <th className="py-3 px-4 font-extrabold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-[#64748B]">
                        Belum ada transaksi yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((o) => (
                      <tr key={o.order_id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3.5 px-4">
                          <p className="font-mono text-xs font-extrabold text-[#0F172A]">{o.order_no}</p>
                          <p className="text-xs text-[#475569]">{o.student_name ?? 'Siswa'}</p>
                          <p className="text-[11px] text-[#64748B]">{formatJakartaDateTime(o.created_at)}</p>
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="font-bold text-[#0F172A]">{o.package_title}</p>
                          {o.voucher_code && (
                            <p className="text-[11px] text-[#047857] font-semibold">
                              Voucher {o.voucher_code} (−{formatIDR(o.discount_idr)})
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-xs font-semibold text-[#334155] whitespace-nowrap">
                          {labelPaymentMethod(o.payment_method)}
                        </td>
                        <td className="py-3.5 px-3 text-right font-extrabold text-[#0F172A] tabular-nums-mono whitespace-nowrap">
                          {formatIDR(o.total_idr)}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${toneOrderStatus(o.status)}`}>
                            {labelOrderStatus(o.status)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {isAdmin && o.status === 'PAID' && o.total_idr > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                setRefundOrder(o);
                                setRefundReason('');
                              }}
                              className="min-h-[34px] px-3 py-1 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-bold text-[#B91C1C] cursor-pointer"
                            >
                              Ajukan Refund
                            </button>
                          ) : (
                            <span className="text-xs text-[#94A3B8]">—</span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        ) : tab === 'vouchers' ? (
          <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#64748B]">
                  <th className="py-2.5 pr-4 font-extrabold">Kode</th>
                  <th className="py-2.5 pr-4 font-extrabold">Nama Program</th>
                  <th className="py-2.5 pr-4 font-extrabold">Potongan</th>
                  <th className="py-2.5 pr-4 font-extrabold text-right">Terpakai / Kuota</th>
                  <th className="py-2.5 pr-4 font-extrabold">Status</th>
                  {isAdmin && <th className="py-2.5 font-extrabold text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {vouchers.map((v) => (
                  <tr key={v.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 pr-4 font-mono font-extrabold text-[#B91C1C]">{v.code}</td>
                    <td className="py-3 pr-4 font-bold text-[#0F172A]">{v.title}</td>
                    <td className="py-3 pr-4 text-[#334155] font-semibold">
                      {v.discount_type === 'PERCENT'
                        ? `${v.value}%${v.max_discount_idr ? ` (maks ${formatIDR(v.max_discount_idr)})` : ''}`
                        : formatIDR(v.value)}
                    </td>
                    <td className="py-3 pr-4 text-right tabular-nums-mono font-semibold text-[#0F172A]">
                      {v.redeemed_count + v.reserved_count} / {v.quota}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          v.active ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#F1F5F9] text-[#64748B]'
                        }`}
                      >
                        {v.active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    {isAdmin && (
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleToggleVoucher(v)}
                          className="min-h-[32px] px-3 py-1 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-bold text-[#334155] cursor-pointer"
                        >
                          {v.active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ) : (
          <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#64748B]">
                  <th className="py-2.5 pr-4 font-extrabold">Siswa &amp; Jadwal</th>
                  <th className="py-2.5 pr-4 font-extrabold">Pendamping</th>
                  <th className="py-2.5 pr-4 font-extrabold">Topik / Catatan</th>
                  <th className="py-2.5 pr-4 font-extrabold">Status</th>
                  <th className="py-2.5 font-extrabold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {mentoring.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#64748B]">
                      Belum ada permintaan bimbingan dari siswa.
                    </td>
                  </tr>
                ) : (
                  mentoring.map((m) => (
                    <tr key={m.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 pr-4">
                        <p className="font-bold text-[#0F172A]">{m.student_name ?? 'Siswa'}</p>
                        <p className="text-[11px] text-[#64748B]">{m.preferred_schedule}</p>
                      </td>
                      <td className="py-3 pr-4 font-semibold text-[#334155]">
                        {m.mentor_type === 'PSYCHOLOGIST' ? 'Psikolog Pendidikan' : 'Guru Pembimbing'}
                      </td>
                      <td className="py-3 pr-4 text-[#475569] max-w-xs">{m.topic_note}</td>
                      <td className="py-3 pr-4">
                        <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-xs font-bold">
                          {m.status === 'CONFIRMED'
                            ? 'Terkonfirmasi'
                            : m.status === 'COMPLETED'
                            ? 'Selesai'
                            : m.status === 'CANCELLED'
                            ? 'Dibatalkan'
                            : 'Menunggu'}
                        </span>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          {m.status === 'PENDING' && (
                            <button
                              type="button"
                              onClick={() => handleMentoringStatus(m, 'CONFIRMED')}
                              className="min-h-[32px] px-3 py-1 rounded-lg bg-[#047857] text-white text-xs font-bold cursor-pointer"
                            >
                              Konfirmasi
                            </button>
                          )}
                          {m.status === 'CONFIRMED' && (
                            <button
                              type="button"
                              onClick={() => handleMentoringStatus(m, 'COMPLETED')}
                              className="min-h-[32px] px-3 py-1 rounded-lg bg-[#0F172A] text-white text-xs font-bold cursor-pointer"
                            >
                              Tandai Selesai
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        )}

        {/* Refund Modal */}
        {refundOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-[#0F172A]/50" onClick={() => setRefundOrder(null)} />
            <form
              onSubmit={handleSubmitRefund}
              role="dialog"
              aria-modal="true"
              aria-label="Proses pengembalian dana"
              className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <h3 className="text-lg font-extrabold text-[#0F172A]">
                Ajukan Pengembalian Dana ({refundOrder.order_no})
              </h3>
              <p className="text-xs text-[#475569]">
                Nominal: <strong>{formatIDR(refundOrder.total_idr)}</strong>. Jika hak akses belum dipakai, sistem mencabut akses secara otomatis. Jika sudah dipakai, permintaan masuk peninjauan manual tanpa menghapus hasil ujian.
              </p>
              <textarea
                required
                minLength={5}
                rows={3}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Tuliskan alasan pengembalian dana (min. 5 karakter)..."
                className="w-full rounded-xl border border-[#CBD5E1] p-3 text-sm text-[#0F172A]"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRefundOrder(null)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#F1F5F9] text-xs font-bold text-[#334155] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingRefund || refundReason.trim().length < 5}
                  className="min-h-[40px] px-5 rounded-xl bg-[#B91C1C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {submittingRefund ? 'Memproses...' : 'Konfirmasi Refund'}
                </button>
              </div>
            </form>
          </div>
        )}

        {/* Create Voucher Modal */}
        {voucherModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div className="fixed inset-0 bg-[#0F172A]/50" onClick={() => setVoucherModalOpen(false)} />
            <form
              onSubmit={handleCreateVoucher}
              role="dialog"
              aria-modal="true"
              aria-label="Buat voucher promo baru"
              className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <h3 className="text-lg font-extrabold text-[#0F172A]">Buat Voucher Promo Baru</h3>
              <div className="space-y-3 text-sm">
                <input
                  type="text"
                  required
                  value={vCode}
                  onChange={(e) => setVCode(e.target.value.toUpperCase())}
                  placeholder="Kode Voucher (contoh: SMA25)"
                  className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 uppercase font-bold"
                />
                <input
                  type="text"
                  required
                  value={vTitle}
                  onChange={(e) => setVTitle(e.target.value)}
                  placeholder="Nama Promo (contoh: Diskon Try Out SMA 25%)"
                  className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    aria-label="Tipe diskon"
                    value={vType}
                    onChange={(e) => setVType(e.target.value as 'PERCENT' | 'FIXED')}
                    className="min-h-[42px] rounded-xl border border-[#CBD5E1] px-3"
                  >
                    <option value="PERCENT">Persentase (%)</option>
                    <option value="FIXED">Nominal (Rp)</option>
                  </select>
                  <input
                    type="number"
                    required
                    min={1}
                    value={vValue}
                    onChange={(e) => setVValue(e.target.value)}
                    placeholder="Nilai"
                    className="min-h-[42px] rounded-xl border border-[#CBD5E1] px-3"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="number"
                    min={0}
                    value={vMaxDisc}
                    onChange={(e) => setVMaxDisc(e.target.value)}
                    placeholder="Maks Diskon"
                    className="min-h-[40px] rounded-xl border border-[#CBD5E1] px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={vMinOrder}
                    onChange={(e) => setVMinOrder(e.target.value)}
                    placeholder="Min Belanja"
                    className="min-h-[40px] rounded-xl border border-[#CBD5E1] px-2.5 text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    value={vQuota}
                    onChange={(e) => setVQuota(e.target.value)}
                    placeholder="Kuota"
                    className="min-h-[40px] rounded-xl border border-[#CBD5E1] px-2.5 text-xs"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVoucherModalOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#F1F5F9] text-xs font-bold text-[#334155] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingVoucher}
                  className="min-h-[40px] px-5 rounded-xl bg-[#B91C1C] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingVoucher ? 'Menyimpan...' : 'Simpan Voucher'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
