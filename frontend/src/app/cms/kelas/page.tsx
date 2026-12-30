'use client';

import React, { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { ModalPortal } from '@/components/ModalPortal';
import { useTKA } from '@/components/TKAProvider';
import { IconClose, IconEdit, IconPlus, IconTrash } from '@/components/Icons';
import { labelJenjang } from '@/lib/formatters';
import type { ClassroomRecord, Jenjang, VoucherRecord } from '@/types/tka';

type OperationalTab = 'classrooms' | 'vouchers';

function CMSMasterContent() {
  const { store, saveClassroom, removeClassroom, saveVoucher, removeVoucher } = useTKA();
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<OperationalTab>(
    initialTabParam === 'vouchers' ? 'vouchers' : 'classrooms'
  );
  const [notice, setNotice] = useState<string | null>(null);

  // Classroom Modal state (Create & Edit)
  const [clsModalOpen, setClsModalOpen] = useState(false);
  const [editingCls, setEditingCls] = useState<ClassroomRecord | null>(null);
  const [clsName, setClsName] = useState('');
  const [clsJenjang, setClsJenjang] = useState<Jenjang>('SMA_SMK');
  const [clsSchool, setClsSchool] = useState('SMA Garuda Nusantara');
  const [clsTeacherId, setClsTeacherId] = useState('user-guru-1');
  const [clsCapacity, setClsCapacity] = useState(32);

  // Voucher Modal state (Create & Edit)
  const [voucherModalOpen, setVoucherModalOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<VoucherRecord | null>(null);
  const [vCode, setVCode] = useState('');
  const [vType, setVType] = useState<'gratis' | 'sekolah' | 'beasiswa'>('gratis');
  const [vDiscount, setVDiscount] = useState(100);
  const [vMaxUses, setVMaxUses] = useState(100);

  // Delete confirmation modal
  const [deleteConfirm, setDeleteConfirm] = useState<{
    kind: 'classroom' | 'voucher';
    id: string;
    label: string;
  } | null>(null);

  const classrooms = store.classrooms ?? [];
  const vouchers = store.vouchers ?? [];
  const teachers = useMemo(
    () => store.users.filter((u) => u.role === 'guru' || u.role === 'super_admin'),
    [store.users]
  );
  const teacherNameMap = useMemo(
    () => new Map(teachers.map((t) => [t.id, t.name.replace(/\(.*?\)/g, '').trim()])),
    [teachers]
  );

  const toast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const openCreateClassroom = () => {
    setEditingCls(null);
    setClsName('');
    setClsJenjang('SMA_SMK');
    setClsSchool('SMA Garuda Nusantara');
    setClsTeacherId(teachers[0]?.id ?? '');
    setClsCapacity(32);
    setClsModalOpen(true);
  };

  const openEditClassroom = (cls: ClassroomRecord) => {
    setEditingCls(cls);
    setClsName(cls.name);
    setClsJenjang(cls.jenjang);
    setClsSchool(cls.schoolName);
    setClsTeacherId(cls.teacherId ?? '');
    setClsCapacity(cls.capacity);
    setClsModalOpen(true);
  };

  const handleSaveClassroom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsName.trim()) return;
    const rec: ClassroomRecord = {
      id: editingCls?.id ?? `cls-${Date.now().toString(36)}`,
      name: clsName.trim(),
      jenjang: clsJenjang,
      schoolName: clsSchool.trim() || 'Sekolah Mitra',
      teacherId: clsTeacherId || undefined,
      capacity: Math.max(5, Number(clsCapacity) || 30),
      active: editingCls ? editingCls.active : true,
      createdAt: editingCls?.createdAt ?? new Date().toISOString(),
    };
    saveClassroom(rec);
    setClsModalOpen(false);
    toast(editingCls ? `Kelas ${rec.name} diperbarui.` : `Kelas ${rec.name} berhasil ditambahkan.`);
  };

  const openCreateVoucher = () => {
    setEditingVoucher(null);
    setVCode('');
    setVType('gratis');
    setVDiscount(100);
    setVMaxUses(100);
    setVoucherModalOpen(true);
  };

  const openEditVoucher = (v: VoucherRecord) => {
    setEditingVoucher(v);
    setVCode(v.code);
    setVType(v.voucherType);
    setVDiscount(v.discountPct);
    setVMaxUses(v.maxUses);
    setVoucherModalOpen(true);
  };

  const handleSaveVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vCode.trim()) return;
    const rec: VoucherRecord = {
      id: editingVoucher?.id ?? `vch-${Date.now().toString(36)}`,
      code: vCode.trim().toUpperCase().replace(/\s+/g, ''),
      voucherType: vType,
      discountPct: Math.min(100, Math.max(1, Number(vDiscount) || 100)),
      maxUses: Math.max(1, Number(vMaxUses) || 50),
      usedCount: editingVoucher?.usedCount ?? 0,
      active: editingVoucher ? editingVoucher.active : true,
      createdAt: editingVoucher?.createdAt ?? new Date().toISOString(),
    };
    saveVoucher(rec);
    setVoucherModalOpen(false);
    toast(editingVoucher ? `Voucher ${rec.code} diperbarui.` : `Voucher ${rec.code} berhasil dibuat.`);
  };

  const handleExecuteDelete = () => {
    if (!deleteConfirm) return;
    if (deleteConfirm.kind === 'classroom') {
      removeClassroom(deleteConfirm.id);
      toast(`Kelas ${deleteConfirm.label} dihapus.`);
    } else {
      removeVoucher(deleteConfirm.id);
      toast(`Voucher ${deleteConfirm.label} dihapus.`);
    }
    setDeleteConfirm(null);
  };

  return (
    <AppShell allowedRoles={['super_admin']}>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
              Master Data • Operasional Sekolah
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] mt-0.5">
              Manajemen Kelas &amp; Voucher
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              Kelola rombel kelas, wali kelas, dan kuota voucher try out.
            </p>
          </div>

          <div>
            {activeTab === 'classrooms' ? (
              <button
                type="button"
                onClick={openCreateClassroom}
                className="tka-btn min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                <IconPlus className="w-4 h-4" />
                <span>Tambah Kelas</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={openCreateVoucher}
                className="tka-btn min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold cursor-pointer"
              >
                <IconPlus className="w-4 h-4" />
                <span>Buat Voucher</span>
              </button>
            )}
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0F766E] px-4 py-3 text-xs sm:text-sm font-bold flex items-center justify-between gap-2"
          >
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="p-1 cursor-pointer">
              <IconClose className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* 2 Focused Tabs: Manajemen Kelas & Voucher Try Out */}
        <div
          role="tablist"
          className="inline-flex flex-wrap rounded-2xl bg-white border border-[#E2E8F0] p-1 gap-1 shadow-xs"
        >
          {(
            [
              { id: 'classrooms', label: 'Manajemen Kelas', count: classrooms.length },
              { id: 'vouchers', label: 'Voucher Try Out', count: vouchers.length },
            ] as const
          ).map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(t.id)}
                className={`min-h-[38px] px-4 py-1.5 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                  active ? 'bg-[#0F172A] text-white' : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`px-2 py-0.5 text-[10px] rounded-full tabular-nums-mono ${
                    active ? 'bg-white/20 text-white' : 'bg-[#F1F5F9] text-[#0F172A]'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* ============================================================
            TAB 1: MANAJEMEN KELAS & WALI KELAS (Pure Matrix Table)
           ============================================================ */}
        {activeTab === 'classrooms' && (
          <div className="tka-enter bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.05)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm min-w-[700px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                  <th className="py-3.5 px-5 font-extrabold">Kelas &amp; Sekolah</th>
                  <th className="py-3.5 px-4 font-extrabold">Jenjang</th>
                  <th className="py-3.5 px-4 font-extrabold">Wali / Guru</th>
                  <th className="py-3.5 px-4 font-extrabold text-right">Siswa / Kapasitas</th>
                  <th className="py-3.5 px-4 font-extrabold text-center">Status</th>
                  <th className="py-3.5 px-5 font-extrabold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {classrooms.map((cls) => {
                  const enrolled = store.users.filter(
                    (u) => u.role === 'murid' && u.kelas?.toLowerCase() === cls.name.toLowerCase()
                  ).length;
                  return (
                    <tr key={cls.id} className="hover:bg-[#FFFBFB]">
                      <td className="py-3.5 px-5">
                        <p className="font-extrabold text-[#0F172A]">{cls.name}</p>
                        <p className="text-xs text-[#64748B]">{cls.schoolName}</p>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#0F172A]">
                          {labelJenjang(cls.jenjang)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-bold text-[#334155]">
                        {cls.teacherId
                          ? teacherNameMap.get(cls.teacherId) ?? 'Belum ditetapkan'
                          : 'Belum ditetapkan'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-extrabold tabular-nums-mono text-[#0F172A]">
                        {enrolled} / {cls.capacity}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => saveClassroom({ ...cls, active: !cls.active })}
                          className={`min-h-[32px] px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                            cls.active
                              ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                              : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                          }`}
                        >
                          {cls.active ? 'Aktif' : 'Arsip'}
                        </button>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEditClassroom(cls)}
                          aria-label={`Ubah kelas ${cls.name}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] hover:border-[#B91C1C] text-xs font-bold text-[#334155] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <IconEdit className="w-3.5 h-3.5" />
                          <span>Ubah</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({ kind: 'classroom', id: cls.id, label: cls.name })
                          }
                          aria-label={`Hapus kelas ${cls.name}`}
                          className="inline-flex items-center p-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] align-middle cursor-pointer"
                        >
                          <IconTrash className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* ============================================================
            TAB 2: MANAJEMEN VOUCHER TRY OUT (Pure Matrix Table)
           ============================================================ */}
        {activeTab === 'vouchers' && (
          <div className="tka-enter bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.05)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm min-w-[680px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                  <th className="py-3.5 px-5 font-extrabold">Kode</th>
                  <th className="py-3.5 px-4 font-extrabold">Jenis</th>
                  <th className="py-3.5 px-4 font-extrabold text-right">Diskon</th>
                  <th className="py-3.5 px-4 font-extrabold">Pemakaian Kuota</th>
                  <th className="py-3.5 px-4 font-extrabold text-center">Status</th>
                  <th className="py-3.5 px-5 font-extrabold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {vouchers.map((v) => {
                  const pct = Math.min(100, Math.round((v.usedCount / Math.max(1, v.maxUses)) * 100));
                  return (
                    <tr key={v.id} className="hover:bg-[#FFFBFB]">
                      <td className="py-3.5 px-5 font-extrabold tabular-nums-mono text-[#0F172A]">
                        {v.code}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A] capitalize">
                          {v.voucherType}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-extrabold tabular-nums-mono text-[#0F766E]">
                        {v.discountPct}%
                      </td>
                      <td className="py-3.5 px-4 min-w-[160px]">
                        <div className="flex items-center justify-between text-[11px] font-bold tabular-nums-mono text-[#475569] mb-1">
                          <span>
                            {v.usedCount} / {v.maxUses}
                          </span>
                          <span>{pct}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-[#F1F5F9] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#B91C1C]"
                            style={{ width: `${Math.max(4, pct)}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => saveVoucher({ ...v, active: !v.active })}
                          className={`min-h-[32px] px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                            v.active
                              ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                              : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                          }`}
                        >
                          {v.active ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => openEditVoucher(v)}
                          aria-label={`Ubah voucher ${v.code}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] hover:border-[#B91C1C] text-xs font-bold text-[#334155] hover:text-[#B91C1C] cursor-pointer"
                        >
                          <IconEdit className="w-3.5 h-3.5" />
                          <span>Ubah</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDeleteConfirm({ kind: 'voucher', id: v.id, label: v.code })
                          }
                          aria-label={`Hapus voucher ${v.code}`}
                          className="inline-flex items-center p-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] align-middle cursor-pointer"
                        >
                          <IconTrash className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Tambah / Ubah Kelas */}
      {clsModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-[2px]"
              onClick={() => setClsModalOpen(false)}
            />
            <form
              onSubmit={handleSaveClassroom}
              className="relative z-10 w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  {editingCls ? `Ubah Kelas ${editingCls.name}` : 'Tambah Kelas Baru'}
                </h2>
                <button
                  type="button"
                  onClick={() => setClsModalOpen(false)}
                  aria-label="Tutup modal kelas"
                  className="p-2 rounded-xl hover:bg-[#F8FAFC] text-[#64748B] cursor-pointer"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="cls-name" className="block text-xs font-bold text-[#334155] mb-1">
                    Nama Kelas *
                  </label>
                  <input
                    id="cls-name"
                    type="text"
                    required
                    value={clsName}
                    onChange={(e) => setClsName(e.target.value)}
                    placeholder="Contoh: XII IPA 2"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="cls-jenjang" className="block text-xs font-bold text-[#334155] mb-1">
                    Jenjang
                  </label>
                  <select
                    id="cls-jenjang"
                    value={clsJenjang}
                    onChange={(e) => setClsJenjang(e.target.value as Jenjang)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm font-semibold"
                  >
                    <option value="SMA_SMK">SMA / SMK</option>
                    <option value="SMP">SMP / MTs</option>
                    <option value="SD">SD / MI</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="cls-school" className="block text-xs font-bold text-[#334155] mb-1">
                  Sekolah
                </label>
                <input
                  id="cls-school"
                  type="text"
                  value={clsSchool}
                  onChange={(e) => setClsSchool(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="cls-teacher" className="block text-xs font-bold text-[#334155] mb-1">
                    Wali / Guru Pengampu
                  </label>
                  <select
                    id="cls-teacher"
                    value={clsTeacherId}
                    onChange={(e) => setClsTeacherId(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm font-semibold"
                  >
                    <option value="">Belum ditetapkan</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name.replace(/\(.*?\)/g, '').trim()}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="cls-cap" className="block text-xs font-bold text-[#334155] mb-1">
                    Kapasitas Siswa
                  </label>
                  <input
                    id="cls-cap"
                    type="number"
                    min={5}
                    max={100}
                    value={clsCapacity}
                    onChange={(e) => setClsCapacity(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm tabular-nums-mono"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClsModalOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#475569] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="tka-btn min-h-[40px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold cursor-pointer"
                >
                  {editingCls ? 'Simpan Perubahan' : 'Simpan Kelas'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Buat / Ubah Voucher */}
      {voucherModalOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-[2px]"
              onClick={() => setVoucherModalOpen(false)}
            />
            <form
              onSubmit={handleSaveVoucher}
              className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-[#0F172A]">
                  {editingVoucher ? `Ubah Voucher ${editingVoucher.code}` : 'Buat Voucher Baru'}
                </h2>
                <button
                  type="button"
                  onClick={() => setVoucherModalOpen(false)}
                  aria-label="Tutup modal voucher"
                  className="p-2 rounded-xl hover:bg-[#F8FAFC] text-[#64748B] cursor-pointer"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>
              <div>
                <label htmlFor="v-code" className="block text-xs font-bold text-[#334155] mb-1">
                  Kode Voucher *
                </label>
                <input
                  id="v-code"
                  type="text"
                  required
                  value={vCode}
                  onChange={(e) => setVCode(e.target.value)}
                  placeholder="GARUDA2027"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm uppercase tabular-nums-mono"
                />
              </div>
              <div>
                <label htmlFor="v-type" className="block text-xs font-bold text-[#334155] mb-1">
                  Jenis
                </label>
                <select
                  id="v-type"
                  value={vType}
                  onChange={(e) =>
                    setVType(e.target.value as 'gratis' | 'sekolah' | 'beasiswa')
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm font-semibold"
                >
                  <option value="gratis">Gratis (Pilot)</option>
                  <option value="sekolah">Mitra Sekolah</option>
                  <option value="beasiswa">Beasiswa</option>
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="v-disc" className="block text-xs font-bold text-[#334155] mb-1">
                    Diskon (%)
                  </label>
                  <input
                    id="v-disc"
                    type="number"
                    min={1}
                    max={100}
                    value={vDiscount}
                    onChange={(e) => setVDiscount(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm tabular-nums-mono"
                  />
                </div>
                <div>
                  <label htmlFor="v-max" className="block text-xs font-bold text-[#334155] mb-1">
                    Kuota Maksimal
                  </label>
                  <input
                    id="v-max"
                    type="number"
                    min={1}
                    value={vMaxUses}
                    onChange={(e) => setVMaxUses(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm tabular-nums-mono"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setVoucherModalOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#475569] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="tka-btn min-h-[40px] px-5 rounded-xl bg-[#B91C1C] text-white text-xs font-extrabold cursor-pointer"
                >
                  {editingVoucher ? 'Simpan Perubahan' : 'Simpan Voucher'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Konfirmasi Hapus Kelas / Voucher */}
      {deleteConfirm && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-[2px]"
              onClick={() => setDeleteConfirm(null)}
            />
            <div className="relative z-10 w-full max-w-sm bg-white rounded-3xl shadow-2xl p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                Hapus {deleteConfirm.kind === 'classroom' ? 'Kelas' : 'Voucher'} {deleteConfirm.label}?
              </h2>
              <p className="text-xs text-[#64748B]">
                Tindakan ini akan menghapus data dari daftar aktif.
              </p>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(null)}
                  className="min-h-[38px] px-4 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#475569] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleExecuteDelete}
                  className="min-h-[38px] px-5 rounded-xl bg-[#B91C1C] text-white text-xs font-extrabold cursor-pointer"
                >
                  Ya, Hapus
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </AppShell>
  );
}

export default function CMSMasterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] text-sm text-[#64748B]">
          Memuat manajemen kelas...
        </div>
      }
    >
      <CMSMasterContent />
    </Suspense>
  );
}
