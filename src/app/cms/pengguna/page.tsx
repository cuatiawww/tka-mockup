'use client';

import React, { useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { IconAlert, IconPlus, IconRefresh } from '@/components/Icons';
import { formatDateTimeID, labelJenjang, labelRole } from '@/lib/formatters';
import type { Jenjang, UserRole } from '@/types/tka';

export default function CMSUsersPage() {
  const { store, currentUser, patchUser, createStaffOrStudent, resetDemoData } = useTKA();
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [showCreate, setShowCreate] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('guru');
  const [jenjang, setJenjang] = useState<Jenjang>('SMA_SMK');
  const [kelas, setKelas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filteredUsers = store.users.filter((u) => (roleFilter === 'all' ? true : u.role === roleFilter));

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const res = createStaffOrStudent({
      name,
      email,
      password,
      role,
      jenjang: role === 'murid' ? jenjang : undefined,
      kelas: role === 'murid' ? kelas : undefined,
    });
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setName('');
    setEmail('');
    setPassword('');
    setKelas('');
    setShowCreate(false);
    setNotice(`Akun ${res.user.name} (${labelRole(res.user.role)}) berhasil ditambahkan ke JSON lokal.`);
    setTimeout(() => setNotice(null), 4000);
  };

  return (
    <AppShell allowedRoles={['super_admin']} hideRightPanel>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E7E8EC]">
          <div>
            <p className="text-xs font-bold text-[#C2462A] uppercase tracking-wider tabular-nums-mono">
              Kontrol Super Admin
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111318] mt-1">
              Manajemen Pengguna &amp; Peran
            </h1>
            <p className="text-sm text-[#525866] mt-1">
              Tambah akun Guru pembuat soal, atur hak akses, atau nonaktifkan peserta didik.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="tka-btn min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold cursor-pointer"
            >
              <IconPlus className="w-4 h-4" />
              <span>{showCreate ? 'Tutup Formulir' : 'Tambah Akun Baru'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetDemoData();
                setNotice('Seluruh data pengguna, bank soal, paket ujian, dan riwayat dikembalikan ke JSON bawaan.');
                setTimeout(() => setNotice(null), 4000);
              }}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#D4D7DF] hover:border-[#111318] text-[#111318] text-sm font-bold cursor-pointer"
            >
              <IconRefresh className="w-4 h-4" />
              <span>Reset Data Demo</span>
            </button>
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className="rounded-2xl bg-[#EAF7F0] border border-[#BCE5CE] text-[#156E48] px-4 py-3 text-sm font-bold"
          >
            {notice}
          </div>
        )}

        {showCreate && (
          <form onSubmit={handleCreate} className="tka-card p-6 space-y-4" noValidate>
            <h2 className="text-base font-extrabold text-[#111318]">Formulir Akun Baru</h2>
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-2xl bg-[#FDEEEE] border border-[#F8D0D0] text-[#BA2525] px-4 py-3 text-sm"
              >
                <IconAlert className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label htmlFor="u-name" className="block text-xs font-bold text-[#111318] mb-1">
                  Nama Lengkap
                </label>
                <input
                  id="u-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama lengkap"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="u-email" className="block text-xs font-bold text-[#111318] mb-1">
                  Email
                </label>
                <input
                  id="u-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="u-pass" className="block text-xs font-bold text-[#111318] mb-1">
                  Kata Sandi Awal
                </label>
                <input
                  id="u-pass"
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 karakter"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="u-role" className="block text-xs font-bold text-[#111318] mb-1">
                  Peran
                </label>
                <select
                  id="u-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7]"
                >
                  <option value="guru">Admin / Staff Guru</option>
                  <option value="murid">Murid</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
            </div>

            {role === 'murid' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="u-jenjang" className="block text-xs font-bold text-[#111318] mb-1">
                    Jenjang Murid
                  </label>
                  <select
                    id="u-jenjang"
                    value={jenjang}
                    onChange={(e) => setJenjang(e.target.value as Jenjang)}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7]"
                  >
                    <option value="SMA_SMK">SMA / MA / SMK</option>
                    <option value="SMP">SMP / MTs</option>
                    <option value="SD">SD / MI</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="u-kelas" className="block text-xs font-bold text-[#111318] mb-1">
                    Kelas
                  </label>
                  <input
                    id="u-kelas"
                    type="text"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    placeholder="Contoh: XII IPA 2"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="min-h-[44px] px-5 py-2 rounded-full text-sm font-bold border border-[#D4D7DF] bg-white cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="tka-btn min-h-[44px] px-6 py-2 rounded-full text-sm font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
              >
                Simpan Akun
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: `Semua (${store.users.length})` },
              {
                id: 'super_admin',
                label: `Super Admin (${store.users.filter((u) => u.role === 'super_admin').length})`,
              },
              { id: 'guru', label: `Guru (${store.users.filter((u) => u.role === 'guru').length})` },
              { id: 'murid', label: `Murid (${store.users.filter((u) => u.role === 'murid').length})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={`min-h-[42px] px-4 py-2 rounded-full text-xs font-bold border cursor-pointer ${
                roleFilter === tab.id
                  ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                  : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#1D4ED8]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="tka-card overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E7E8EC] bg-[#F4F5F7] text-xs text-[#525866]">
                <th className="py-3.5 px-5 font-bold">Nama &amp; Email</th>
                <th className="py-3.5 px-5 font-bold">Peran</th>
                <th className="py-3.5 px-5 font-bold">Jenjang / Kelas</th>
                <th className="py-3.5 px-5 font-bold">Terdaftar</th>
                <th className="py-3.5 px-5 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF0F4]">
              {filteredUsers.map((u) => {
                const isSelf = u.id === currentUser?.id;
                return (
                  <tr key={u.id} className="hover:bg-[#FAFAFB]">
                    <td className="py-4 px-5">
                      <p className="font-extrabold text-[#111318]">{u.name}</p>
                      <p className="text-xs text-[#525866] tabular-nums-mono">{u.email}</p>
                    </td>
                    <td className="py-4 px-5">
                      <select
                        aria-label={`Ubah peran ${u.name}`}
                        disabled={isSelf}
                        value={u.role}
                        onChange={(e) => patchUser(u.id, { role: e.target.value as UserRole })}
                        className="min-h-[40px] px-3 py-1 rounded-xl text-xs font-bold border border-[#E7E8EC] bg-[#F4F5F7] disabled:opacity-60"
                      >
                        <option value="super_admin">Super Admin</option>
                        <option value="guru">Admin / Guru</option>
                        <option value="murid">Murid</option>
                      </select>
                    </td>
                    <td className="py-4 px-5 text-xs text-[#525866]">
                      {u.role === 'murid'
                        ? `${labelJenjang(u.jenjang)}${u.kelas ? ` | ${u.kelas}` : ''}`
                        : 'Akses lintas jenjang'}
                    </td>
                    <td className="py-4 px-5 text-xs text-[#525866] tabular-nums-mono">
                      {formatDateTimeID(u.createdAt)}
                    </td>
                    <td className="py-4 px-5">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => patchUser(u.id, { active: !u.active })}
                        className={`min-h-[38px] px-3.5 py-1 rounded-full text-xs font-bold border cursor-pointer disabled:opacity-60 ${
                          u.active
                            ? 'bg-[#EAF7F0] text-[#156E48] border-[#BCE5CE]'
                            : 'bg-[#FDEEEE] text-[#BA2525] border-[#F8D0D0]'
                        }`}
                      >
                        {u.active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
