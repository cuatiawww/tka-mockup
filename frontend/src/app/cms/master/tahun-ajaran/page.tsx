'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { IconCheck, IconClose, IconPlus, IconRefresh } from '@/components/Icons';
import { ModalPortal } from '@/components/ModalPortal';
import { useTKA } from '@/components/TKAProvider';
import {
  apiAdminCreateAcademicYear,
  apiAdminListAcademicYears,
  apiAdminUpdateAcademicYear,
  type MasterAcademicYearDTO,
} from '@/lib/master-data-api';

const FALLBACK_YEARS: MasterAcademicYearDTO[] = [
  {
    id: 'ay-2026',
    label: '2026/2027',
    starts_on: '2026-07-01',
    ends_on: '2027-06-30',
    is_default: true,
    is_active: true,
  },
  {
    id: 'ay-2025',
    label: '2025/2026',
    starts_on: '2025-07-01',
    ends_on: '2026-06-30',
    is_default: false,
    is_active: true,
  },
];

export default function MasterDataTahunAjaranPage() {
  const { currentUser } = useTKA();
  const isSuperAdmin = currentUser?.role === 'super_admin';

  const [years, setYears] = useState<MasterAcademicYearDTO[]>(FALLBACK_YEARS);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [label, setLabel] = useState('2027/2028');
  const [startsOn, setStartsOn] = useState('2027-07-01');
  const [endsOn, setEndsOn] = useState('2028-06-30');
  const [isDefault, setIsDefault] = useState(false);

  const loadYears = useCallback(async () => {
    setLoading(true);
    const res = await apiAdminListAcademicYears();
    if (res.ok && res.data.length > 0) setYears(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadYears();
  }, [loadYears]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiAdminCreateAcademicYear({
      label: label.trim(),
      starts_on: startsOn,
      ends_on: endsOn,
      is_default: isDefault,
    });
    if (res.ok) {
      setModalOpen(false);
      setBanner(`Tahun ajaran ${res.data.label} berhasil ditambahkan.`);
      void loadYears();
    } else {
      setBanner(res.detail);
    }
  };

  const handleSetDefault = async (y: MasterAcademicYearDTO) => {
    const res = await apiAdminUpdateAcademicYear(y.id, { is_default: true, is_active: true });
    if (res.ok) {
      setBanner(`Tahun ajaran ${y.label} ditetapkan sebagai periode default aktif.`);
      void loadYears();
    } else {
      setBanner(res.detail);
    }
  };

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
              Master Data • Periode Akademik
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] mt-0.5">
              Tahun Ajaran
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Kelola periode tahun ajaran untuk paket try out dan laporan hasil belajar (hanya satu periode default aktif).
            </p>
          </div>
          <div className="flex items-center gap-2">
            {isSuperAdmin && (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="tka-btn min-h-[42px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <IconPlus className="w-4 h-4" />
                <span>Tambah Tahun Ajaran</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadYears()}
              className="min-h-[42px] px-3.5 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#334155] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <IconRefresh className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat ulang</span>
            </button>
          </div>
        </div>

        {banner && (
          <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0F766E] px-4 py-3 text-sm font-semibold">
            {banner}
          </div>
        )}

        <section className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.05)] p-5 sm:p-6">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[600px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 pr-3">Tahun Ajaran</th>
                  <th className="py-3 px-3">Mulai</th>
                  <th className="py-3 px-3">Berakhir</th>
                  <th className="py-3 px-3">Periode Default</th>
                  <th className="py-3 px-3">Status</th>
                  {isSuperAdmin && <th className="py-3 pl-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {years.map((y) => (
                  <tr key={y.id} className="hover:bg-[#FFFBFB]">
                    <td className="py-3.5 pr-3 font-extrabold text-[#0F172A] tabular-nums-mono">
                      {y.label}
                    </td>
                    <td className="py-3.5 px-3 text-[#334155] tabular-nums-mono">{y.starts_on}</td>
                    <td className="py-3.5 px-3 text-[#334155] tabular-nums-mono">{y.ends_on}</td>
                    <td className="py-3.5 px-3">
                      {y.is_default ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-xs font-extrabold">
                          <IconCheck className="w-3.5 h-3.5" /> Default Aktif
                        </span>
                      ) : (
                        <span className="text-xs text-[#94A3B8]">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F766E] text-xs font-extrabold">
                        {y.is_active ? 'Aktif' : 'Arsip'}
                      </span>
                    </td>
                    {isSuperAdmin && (
                      <td className="py-3.5 pl-3 text-right">
                        {!y.is_default && (
                          <button
                            type="button"
                            onClick={() => void handleSetDefault(y)}
                            className="px-3 py-1.5 rounded-lg border border-[#FECACA] text-xs font-bold text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                          >
                            Jadikan Default
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {modalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/55 backdrop-blur-[2px]"
              onClick={() => setModalOpen(false)}
            />
            <form
              onSubmit={handleCreate}
              className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-[#0F172A]">Tambah Tahun Ajaran</h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-2 text-[#64748B] cursor-pointer"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Label *</label>
                <input
                  required
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="2027/2028"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Mulai *</label>
                  <input
                    type="date"
                    required
                    value={startsOn}
                    onChange={(e) => setStartsOn(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Berakhir *</label>
                  <input
                    type="date"
                    required
                    value={endsOn}
                    onChange={(e) => setEndsOn(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isDefault}
                  onChange={(e) => setIsDefault(e.target.checked)}
                  className="w-4 h-4 accent-[#B91C1C]"
                />
                <span>Tetapkan sebagai tahun ajaran default aktif</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#475569] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-5 rounded-xl bg-[#B91C1C] text-white text-xs font-extrabold cursor-pointer"
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}
    </AppShell>
  );
}
