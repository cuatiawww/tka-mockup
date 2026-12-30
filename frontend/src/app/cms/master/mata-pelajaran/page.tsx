'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { IconClose, IconPlus, IconRefresh } from '@/components/Icons';
import { ModalPortal } from '@/components/ModalPortal';
import { useTKA } from '@/components/TKAProvider';
import { labelJenjang } from '@/lib/formatters';
import type { Jenjang } from '@/types/tka';
import {
  apiAdminCreateSubject,
  apiAdminListSubjects,
  apiAdminUpdateSubject,
  type MasterSubjectDTO,
} from '@/lib/master-data-api';

export default function MasterDataMataPelajaranPage() {
  const { store, currentUser } = useTKA();
  const isSuperAdmin = currentUser?.role === 'super_admin';

  const fallbackSubjects = useMemo<MasterSubjectDTO[]>(
    () =>
      store.subjects.map((s) => ({
        id: s.id,
        code: s.code,
        name: s.name,
        jenjang: s.jenjang,
        category: s.category,
        description: s.description,
        is_active: true,
        grades: [],
      })),
    [store.subjects]
  );

  const [subjects, setSubjects] = useState<MasterSubjectDTO[]>(fallbackSubjects);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'wajib' | 'pilihan'>('wajib');
  const [jenjang, setJenjang] = useState('SMA_SMK');
  const [description, setDescription] = useState('');

  const loadSubjects = useCallback(async () => {
    setLoading(true);
    const res = await apiAdminListSubjects();
    if (res.ok && res.data.length > 0) setSubjects(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadSubjects();
  }, [loadSubjects]);

  const filtered = useMemo(
    () => subjects.filter((s) => (!categoryFilter ? true : s.category === categoryFilter)),
    [categoryFilter, subjects]
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiAdminCreateSubject({
      code: code.trim(),
      name: name.trim(),
      jenjang: [jenjang],
      category,
      description: description.trim(),
    });
    if (res.ok) {
      setModalOpen(false);
      setCode('');
      setName('');
      setDescription('');
      setBanner(`Mata pelajaran "${res.data.name}" berhasil ditambahkan.`);
      void loadSubjects();
    } else {
      setBanner(res.detail);
    }
  };

  const handleToggle = async (s: MasterSubjectDTO) => {
    const res = await apiAdminUpdateSubject(s.id, { is_active: !s.is_active });
    if (res.ok) {
      setBanner(`Status "${s.name}" diperbarui.`);
      void loadSubjects();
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
              Master Data • Kurikulum TKA
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] mt-0.5">
              Mata Pelajaran
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Daftar mata pelajaran wajib dan pilihan yang digunakan oleh Bank Soal serta Paket Ujian.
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
                <span>Tambah Mapel</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadSubjects()}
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

        <section className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.05)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap gap-2">
            {(['', 'wajib', 'pilihan'] as const).map((cat) => (
              <button
                key={cat || 'all'}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                }`}
              >
                {cat === '' ? 'Semua Kategori' : cat === 'wajib' ? 'Mapel Wajib' : 'Mapel Pilihan'}
              </button>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 pr-3">Kode</th>
                  <th className="py-3 px-3">Mata Pelajaran</th>
                  <th className="py-3 px-3">Kategori</th>
                  <th className="py-3 px-3">Cakupan Jenjang / Kelas</th>
                  <th className="py-3 px-3">Status</th>
                  {isSuperAdmin && <th className="py-3 pl-3 text-right">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#FFFBFB]">
                    <td className="py-3.5 pr-3 font-extrabold text-[#B91C1C] tabular-nums-mono">
                      {s.code}
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-bold text-[#0F172A]">{s.name}</p>
                      {s.description && (
                        <p className="text-xs text-[#64748B] line-clamp-1">{s.description}</p>
                      )}
                    </td>
                    <td className="py-3.5 px-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                          s.category === 'wajib'
                            ? 'bg-[#FEF2F2] text-[#B91C1C]'
                            : 'bg-[#EFF6FF] text-[#1D4ED8]'
                        }`}
                      >
                        {s.category === 'wajib' ? 'Wajib' : 'Pilihan'}
                      </span>
                    </td>
                    <td className="py-3.5 px-3 text-xs text-[#475569]">
                      {s.grades.length > 0
                        ? s.grades.map((g) => g.grade_name).join(', ')
                        : s.jenjang
                            .map((j) =>
                              j === 'SD' || j === 'SMP' || j === 'SMA_SMK'
                                ? labelJenjang(j as Jenjang)
                                : j
                            )
                            .join(', ')}
                    </td>
                    <td className="py-3.5 px-3">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${
                          s.is_active
                            ? 'bg-[#ECFDF5] text-[#0F766E]'
                            : 'bg-[#F1F5F9] text-[#64748B]'
                        }`}
                      >
                        {s.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                    </td>
                    {isSuperAdmin && (
                      <td className="py-3.5 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => void handleToggle(s)}
                          className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:border-[#B91C1C] text-xs font-bold text-[#475569] hover:text-[#B91C1C] cursor-pointer"
                        >
                          {s.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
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
                <h3 className="text-lg font-extrabold text-[#0F172A]">Tambah Mata Pelajaran</h3>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="p-2 text-[#64748B] cursor-pointer"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Kode *</label>
                <input
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Contoh: KIM-SMA"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm uppercase"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Nama *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Kimia"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Jenjang</label>
                  <select
                    value={jenjang}
                    onChange={(e) => setJenjang(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm font-semibold"
                  >
                    <option value="SD">SD</option>
                    <option value="SMP">SMP</option>
                    <option value="SMA_SMK">SMA / SMK</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Kategori</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as 'wajib' | 'pilihan')}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm font-semibold"
                  >
                    <option value="wajib">Wajib</option>
                    <option value="pilihan">Pilihan</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">Deskripsi</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ringkasan cakupan mata pelajaran"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>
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
