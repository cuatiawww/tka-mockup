'use client';

import React, { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { IconPlus, IconTrash } from '@/components/Icons';
import { labelJenjang, subjectChipTone } from '@/lib/formatters';
import type { ClassroomRecord, Jenjang, Subject, VoucherRecord } from '@/types/tka';

type MasterTab = 'classrooms' | 'subjects' | 'vouchers';

function CMSMasterContent() {
  const { store, saveClassroom, removeClassroom, saveSubject, saveVoucher, removeVoucher } =
    useTKA();
  const searchParams = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<MasterTab>(
    initialTabParam === 'subjects' || initialTabParam === 'vouchers' ? initialTabParam : 'classrooms'
  );
  const [notice, setNotice] = useState<string | null>(null);

  // Classroom form state
  const [showClsForm, setShowClsForm] = useState(false);
  const [clsName, setClsName] = useState('');
  const [clsJenjang, setClsJenjang] = useState<Jenjang>('SMA_SMK');
  const [clsSchool, setClsSchool] = useState('SMA Garuda Nusantara');
  const [clsTeacherId, setClsTeacherId] = useState('user-guru-1');
  const [clsCapacity, setClsCapacity] = useState(32);

  // Subject form state
  const [showSubjForm, setShowSubjForm] = useState(false);
  const [subjCode, setSubjCode] = useState('');
  const [subjName, setSubjName] = useState('');
  const [subjJenjang, setSubjJenjang] = useState<Jenjang>('SMA_SMK');
  const [subjCategory, setSubjCategory] = useState<'wajib' | 'pilihan'>('pilihan');

  // Voucher form state
  const [showVoucherForm, setShowVoucherForm] = useState(false);
  const [vCode, setVCode] = useState('');
  const [vType, setVType] = useState<'gratis' | 'sekolah' | 'beasiswa'>('gratis');
  const [vDiscount, setVDiscount] = useState(100);
  const [vMaxUses, setVMaxUses] = useState(100);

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

  const handleAddClassroom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clsName.trim()) return;
    const rec: ClassroomRecord = {
      id: `cls-${Date.now().toString(36)}`,
      name: clsName.trim(),
      jenjang: clsJenjang,
      schoolName: clsSchool.trim() || 'Sekolah Mitra',
      teacherId: clsTeacherId || undefined,
      capacity: Math.max(5, Number(clsCapacity) || 30),
      active: true,
      createdAt: new Date().toISOString(),
    };
    saveClassroom(rec);
    setClsName('');
    setShowClsForm(false);
    toast(`Kelas ${rec.name} berhasil ditambahkan.`);
  };

  const handleAddSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjName.trim() || !subjCode.trim()) return;
    const slug = subjName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    const rec: Subject = {
      id: `${slug}-${Date.now().toString(36).slice(-3)}`,
      code: subjCode.trim().toUpperCase(),
      name: subjName.trim(),
      jenjang: [subjJenjang],
      category: subjCategory,
      description: `Mata pelajaran ${subjName.trim()} (${labelJenjang(subjJenjang)}).`,
      topics: [{ id: `${slug}-umum`, name: 'Materi Inti', subtopics: ['Konsep Dasar'] }],
    };
    saveSubject(rec);
    setSubjCode('');
    setSubjName('');
    setShowSubjForm(false);
    toast(`Mata pelajaran ${rec.name} berhasil ditambahkan.`);
  };

  const handleAddVoucher = (e: React.FormEvent) => {
    e.preventDefault();
    if (!vCode.trim()) return;
    const rec: VoucherRecord = {
      id: `vch-${Date.now().toString(36)}`,
      code: vCode.trim().toUpperCase().replace(/\s+/g, ''),
      voucherType: vType,
      discountPct: Math.min(100, Math.max(1, Number(vDiscount) || 100)),
      maxUses: Math.max(1, Number(vMaxUses) || 50),
      usedCount: 0,
      active: true,
      createdAt: new Date().toISOString(),
    };
    saveVoucher(rec);
    setVCode('');
    setShowVoucherForm(false);
    toast(`Voucher ${rec.code} berhasil dibuat.`);
  };

  return (
    <AppShell allowedRoles={['super_admin']}>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Manajemen Kelas &amp; Master Data
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              Kelola rombel kelas, wali kelas, mata pelajaran, dan kuota voucher try out.
            </p>
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0F766E] px-4 py-3 text-xs sm:text-sm font-bold"
          >
            {notice}
          </div>
        )}

        {/* 3 Master Tabs */}
        <div
          role="tablist"
          className="inline-flex flex-wrap rounded-2xl bg-white border border-[#E2E8F0] p-1 gap-1 shadow-xs"
        >
          {(
            [
              { id: 'classrooms', label: 'Manajemen Kelas', count: classrooms.length },
              { id: 'subjects', label: 'Mata Pelajaran', count: store.subjects.length },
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
            TAB 1: MANAJEMEN KELAS & WALI KELAS
           ============================================================ */}
        {activeTab === 'classrooms' && (
          <div className="tka-enter space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowClsForm((v) => !v)}
                className="tka-btn min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                <IconPlus className="w-4 h-4" />
                <span>{showClsForm ? 'Tutup Form' : 'Tambah Kelas'}</span>
              </button>
            </div>

            {showClsForm && (
              <form onSubmit={handleAddClassroom} className="tka-card p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label htmlFor="cls-name" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Nama Kelas
                    </label>
                    <input
                      id="cls-name"
                      type="text"
                      required
                      value={clsName}
                      onChange={(e) => setClsName(e.target.value)}
                      placeholder="Contoh: XII IPA 2"
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cls-jenjang" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Jenjang
                    </label>
                    <select
                      id="cls-jenjang"
                      value={clsJenjang}
                      onChange={(e) => setClsJenjang(e.target.value as Jenjang)}
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                    >
                      <option value="SMA_SMK">SMA / SMK</option>
                      <option value="SMP">SMP / MTs</option>
                      <option value="SD">SD / MI</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cls-school" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Sekolah
                    </label>
                    <input
                      id="cls-school"
                      type="text"
                      value={clsSchool}
                      onChange={(e) => setClsSchool(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="cls-teacher" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Wali / Guru Pengampu
                    </label>
                    <select
                      id="cls-teacher"
                      value={clsTeacherId}
                      onChange={(e) => setClsTeacherId(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                    >
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name.replace(/\(.*?\)/g, '').trim()}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cls-cap" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Kapasitas
                    </label>
                    <input
                      id="cls-cap"
                      type="number"
                      min={5}
                      max={100}
                      value={clsCapacity}
                      onChange={(e) => setClsCapacity(Number(e.target.value))}
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] tabular-nums-mono"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="tka-btn min-h-[40px] px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer"
                  >
                    Simpan Kelas
                  </button>
                </div>
              </form>
            )}

            <div className="tka-card overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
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
                      <tr key={cls.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3.5 px-5">
                          <p className="font-extrabold text-[#0F172A]">{cls.name}</p>
                          <p className="text-xs text-[#64748B]">{cls.schoolName}</p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#0F172A]">
                            {labelJenjang(cls.jenjang)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <select
                            aria-label={`Wali kelas ${cls.name}`}
                            value={cls.teacherId ?? ''}
                            onChange={(e) =>
                              saveClassroom({ ...cls, teacherId: e.target.value || undefined })
                            }
                            className="min-h-[36px] px-2.5 py-1 rounded-xl text-xs font-bold border border-[#CBD5E1] bg-white"
                          >
                            <option value="">Belum ditetapkan</option>
                            {teachers.map((t) => (
                              <option key={t.id} value={t.id}>
                                {teacherNameMap.get(t.id)}
                              </option>
                            ))}
                          </select>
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
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Hapus kelas ${cls.name}?`)) {
                                removeClassroom(cls.id);
                                toast(`Kelas ${cls.name} dihapus.`);
                              }
                            }}
                            aria-label={`Hapus kelas ${cls.name}`}
                            className="min-h-[34px] inline-flex items-center px-2.5 py-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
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
          </div>
        )}

        {/* ============================================================
            TAB 2: MASTER MATA PELAJARAN
           ============================================================ */}
        {activeTab === 'subjects' && (
          <div className="tka-enter space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowSubjForm((v) => !v)}
                className="tka-btn min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                <IconPlus className="w-4 h-4" />
                <span>{showSubjForm ? 'Tutup Form' : 'Tambah Mapel'}</span>
              </button>
            </div>

            {showSubjForm && (
              <form onSubmit={handleAddSubject} className="tka-card p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="s-code" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Kode Mapel
                    </label>
                    <input
                      id="s-code"
                      type="text"
                      required
                      value={subjCode}
                      onChange={(e) => setSubjCode(e.target.value)}
                      placeholder="KIM-P"
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="s-name" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Nama Mata Pelajaran
                    </label>
                    <input
                      id="s-name"
                      type="text"
                      required
                      value={subjName}
                      onChange={(e) => setSubjName(e.target.value)}
                      placeholder="Kimia"
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label htmlFor="s-jenjang" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Jenjang
                    </label>
                    <select
                      id="s-jenjang"
                      value={subjJenjang}
                      onChange={(e) => setSubjJenjang(e.target.value as Jenjang)}
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                    >
                      <option value="SMA_SMK">SMA / SMK</option>
                      <option value="SMP">SMP / MTs</option>
                      <option value="SD">SD / MI</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="s-cat" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Kategori
                    </label>
                    <select
                      id="s-cat"
                      value={subjCategory}
                      onChange={(e) => setSubjCategory(e.target.value as 'wajib' | 'pilihan')}
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                    >
                      <option value="wajib">Wajib</option>
                      <option value="pilihan">Pilihan</option>
                    </select>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="tka-btn min-h-[40px] px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer"
                  >
                    Simpan Mapel
                  </button>
                </div>
              </form>
            )}

            <div className="tka-card overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                    <th className="py-3.5 px-5 font-extrabold">Kode &amp; Mapel</th>
                    <th className="py-3.5 px-4 font-extrabold">Jenjang</th>
                    <th className="py-3.5 px-4 font-extrabold">Kategori</th>
                    <th className="py-3.5 px-4 font-extrabold text-right">Topik</th>
                    <th className="py-3.5 px-5 font-extrabold text-right">Bank Soal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {store.subjects.map((s) => {
                    const qCount = store.questions.filter((q) => q.subjectId === s.id).length;
                    return (
                      <tr key={s.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-2">
                            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${subjectChipTone(s.id)}`}>
                              {s.code}
                            </span>
                            <span className="font-extrabold text-[#0F172A]">{s.name}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#475569]">{labelJenjang(s.jenjang[0])}</td>
                        <td className="py-3.5 px-4">
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#0F172A]">
                            {s.category === 'wajib' ? 'Wajib' : 'Pilihan'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums-mono font-bold text-[#475569]">
                          {s.topics.length}
                        </td>
                        <td className="py-3.5 px-5 text-right tabular-nums-mono font-extrabold text-[#0F172A]">
                          {qCount}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ============================================================
            TAB 3: MANAJEMEN VOUCHER TRY OUT (PROPOSAL PAGE 8)
           ============================================================ */}
        {activeTab === 'vouchers' && (
          <div className="tka-enter space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowVoucherForm((v) => !v)}
                className="tka-btn min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
              >
                <IconPlus className="w-4 h-4" />
                <span>{showVoucherForm ? 'Tutup Form' : 'Buat Voucher'}</span>
              </button>
            </div>

            {showVoucherForm && (
              <form onSubmit={handleAddVoucher} className="tka-card p-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label htmlFor="v-code" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Kode Voucher
                    </label>
                    <input
                      id="v-code"
                      type="text"
                      required
                      value={vCode}
                      onChange={(e) => setVCode(e.target.value)}
                      placeholder="GARUDA2027"
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] uppercase tabular-nums-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="v-type" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Jenis
                    </label>
                    <select
                      id="v-type"
                      value={vType}
                      onChange={(e) =>
                        setVType(e.target.value as 'gratis' | 'sekolah' | 'beasiswa')
                      }
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                    >
                      <option value="gratis">Gratis (Pilot)</option>
                      <option value="sekolah">Mitra Sekolah</option>
                      <option value="beasiswa">Beasiswa</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="v-disc" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Diskon (%)
                    </label>
                    <input
                      id="v-disc"
                      type="number"
                      min={1}
                      max={100}
                      value={vDiscount}
                      onChange={(e) => setVDiscount(Number(e.target.value))}
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] tabular-nums-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="v-max" className="block text-xs font-bold text-[#0F172A] mb-1">
                      Kuota Maksimal
                    </label>
                    <input
                      id="v-max"
                      type="number"
                      min={1}
                      value={vMaxUses}
                      onChange={(e) => setVMaxUses(Number(e.target.value))}
                      className="w-full min-h-[40px] px-3 py-1.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] tabular-nums-mono"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="tka-btn min-h-[40px] px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer"
                  >
                    Simpan Voucher
                  </button>
                </div>
              </form>
            )}

            <div className="tka-card overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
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
                      <tr key={v.id} className="hover:bg-[#F8FAFC]">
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
                        <td className="py-3.5 px-5 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Hapus voucher ${v.code}?`)) {
                                removeVoucher(v.id);
                                toast(`Voucher ${v.code} dihapus.`);
                              }
                            }}
                            aria-label={`Hapus voucher ${v.code}`}
                            className="min-h-[34px] inline-flex items-center px-2.5 py-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] cursor-pointer"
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
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function CMSMasterPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] text-sm text-[#64748B]">
          Memuat master data...
        </div>
      }
    >
      <CMSMasterContent />
    </Suspense>
  );
}
