'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import {
  apiListMyOrders,
  formatIDR,
  labelOrderStatus,
  labelPaymentMethod,
  loadLocalOrders,
  toneOrderStatus,
  type OrderDTO,
} from '@/lib/payments-api';
import { formatJakartaDateTime } from '@/lib/tryout-packages-api';

export default function LMSTransaksiPage() {
  const [orders, setOrders] = useState<OrderDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const res = await apiListMyOrders();
      if (!active) return;
      if (res.ok) setOrders(res.data);
      else if (res.unreachable) setOrders(loadLocalOrders());
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Riwayat Transaksi
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              Pantau status pesanan paket try out, potongan voucher, dan aktivasi hak akses.
            </p>
          </div>
          <Link
            href="/lms/paket"
            className="min-h-[42px] px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold inline-flex items-center"
          >
            Pilih Paket Try Out
          </Link>
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Memuat riwayat transaksi...
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white rounded-3xl p-8 sm:p-10 text-center space-y-3 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-base font-extrabold text-[#0F172A]">Belum ada transaksi paket</p>
            <p className="text-sm text-[#64748B]">
              Pilih paket try out di katalog untuk memulai proses checkout atau aktivasi voucher.
            </p>
            <Link
              href="/lms/paket"
              className="inline-flex min-h-[44px] items-center px-6 py-2.5 rounded-full bg-[#B91C1C] text-white text-sm font-bold"
            >
              Jelajahi Katalog Paket
            </Link>
          </div>
        ) : (
          <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                  <th className="py-3.5 px-5 font-extrabold">No. Pesanan &amp; Paket</th>
                  <th className="py-3.5 px-4 font-extrabold">Waktu</th>
                  <th className="py-3.5 px-4 font-extrabold">Metode</th>
                  <th className="py-3.5 px-4 font-extrabold text-right">Total</th>
                  <th className="py-3.5 px-4 font-extrabold">Status</th>
                  <th className="py-3.5 px-5 font-extrabold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {orders.map((ord) => (
                  <tr key={ord.order_id} className="hover:bg-[#F8FAFC]">
                    <td className="py-4 px-5">
                      <p className="font-bold text-[#0F172A]">{ord.package_title}</p>
                      <p className="text-[11px] text-[#64748B] font-mono">
                        {ord.order_no}
                        {ord.voucher_code ? ` • Voucher ${ord.voucher_code}` : ''}
                      </p>
                    </td>
                    <td className="py-4 px-4 text-xs text-[#64748B] whitespace-nowrap">
                      {formatJakartaDateTime(ord.created_at)}
                    </td>
                    <td className="py-4 px-4 text-xs font-semibold text-[#334155] whitespace-nowrap">
                      {labelPaymentMethod(ord.payment_method)}
                    </td>
                    <td className="py-4 px-4 text-right font-extrabold text-[#0F172A] tabular-nums-mono whitespace-nowrap">
                      {formatIDR(ord.total_idr)}
                    </td>
                    <td className="py-4 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${toneOrderStatus(
                          ord.status
                        )}`}
                      >
                        {labelOrderStatus(ord.status)}
                      </span>
                    </td>
                    <td className="py-4 px-5 text-right whitespace-nowrap">
                      <Link
                        href={`/lms/pesanan/${encodeURIComponent(ord.order_id)}`}
                        className="text-xs font-bold text-[#B91C1C] hover:underline"
                      >
                        Lihat Rincian →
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
