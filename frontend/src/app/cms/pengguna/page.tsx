'use client';

import React, { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { PaginationBar } from '@/components/PaginationBar';
import { useTKA } from '@/components/TKAProvider';
import { IconAlert, IconPlus, IconRefresh } from '@/components/Icons';
import { formatDateTimeID, labelJenjang, labelRole } from '@/lib/formatters';
import type { Jenjang, UserRole } from '@/types/tka';

function CMSUsersContent() {
  const { store, currentUser, patchUser, createStaffOrStudent, resetDemoData } = useTKA();
  const searchParams = useSearchParams();
  const initialRoleParam = searchParams.get('role');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>(
    initialRoleParam === 'guru' || initialRoleParam === 'murid' || initialRoleParam === 'super_admin'
      ? initialRoleParam
      : 'all'
  );
  const [showCreate, setShowCreate] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('guru');
  const [jenjang, setJenjang] = useState<Jenjang>('SMA_SMK');
  const [kelas, setKelas] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filteredUsers = store.users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    const q = userSearch.trim().toLowerCase();
    if (q) {
      const hay = `${u.name} ${u.email} ${u.kelas ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredUsers.length / pageSize)));
  const paginatedUsers = filteredUsers.slice((safePage - 1) * pageSize, safePage * pageSize);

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
    setNotice(`Akun ${res.user.name} (${labelRole(res.user.role)}) berhasil ditambahkan.`);
    setTimeout(() => setNotice(null), 4000);
  };

  return (
    <AppShell allowedRoles={['super_admin']}>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Manajemen Pengguna
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              Kelola akun guru, admin, dan siswa.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setRole('guru');
                setShowCreate(true);
              }}
              className="tka-btn min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <IconPlus className="w-4 h-4" />
              <span>Tambah Guru</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRole('murid');
                setShowCreate(true);
              }}
              className="tka-btn min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <IconPlus className="w-4 h-4" />
              <span>Tambah Siswa</span>
            </button>
            <button
              type="button"
              onClick={() => {
                resetDemoData();
                setNotice('Data demo berhasil direset.');
                setTimeout(() => setNotice(null), 4000);
              }}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-[#0F172A] text-xs sm:text-sm font-bold cursor-pointer"
            >
              <IconRefresh className="w-4 h-4" />
              <span>Reset Demo</span>
            </button>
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

        {showCreate && (
          <form onSubmit={handleCreate} className="tka-card p-5 space-y-4" noValidate>
            <h2 className="text-sm font-extrabold text-[#0F172A]">Tambah Akun Baru</h2>
            {error && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] px-4 py-3 text-xs sm:text-sm"
              >
                <IconAlert className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label htmlFor="u-name" className="block text-xs font-bold text-[#0F172A] mb-1">
                  Nama Lengkap
                </label>
                <input
                  id="u-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama lengkap"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="u-email" className="block text-xs font-bold text-[#0F172A] mb-1">
                  Email
                </label>
                <input
                  id="u-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@garudacerdas.id"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="u-pass" className="block text-xs font-bold text-[#0F172A] mb-1">
                  Kata Sandi
                </label>
                <input
                  id="u-pass"
                  type="text"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 karakter"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white"
                />
              </div>
              <div>
                <label htmlFor="u-role" className="block text-xs font-bold text-[#0F172A] mb-1">
                  Peran
                </label>
                <select
                  id="u-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as UserRole)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                >
                  <option value="guru">Admin / Guru</option>
                  <option value="murid">Murid</option>
                  <option value="super_admin">Super Admin</option>
                </select>
              </div>
            </div>

            {role === 'murid' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="u-jenjang" className="block text-xs font-bold text-[#0F172A] mb-1">
                    Jenjang
                  </label>
                  <select
                    id="u-jenjang"
                    value={jenjang}
                    onChange={(e) => setJenjang(e.target.value as Jenjang)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                  >
                    <option value="SMA_SMK">SMA / SMK</option>
                    <option value="SMP">SMP / MTs</option>
                    <option value="SD">SD / MI</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="u-kelas" className="block text-xs font-bold text-[#0F172A] mb-1">
                    Kelas
                  </label>
                  <input
                    id="u-kelas"
                    type="text"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    placeholder="XII IPA 2"
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-bold border border-[#CBD5E1] bg-white cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                className="tka-btn min-h-[40px] px-5 py-2 rounded-full text-xs sm:text-sm font-bold bg-[#B91C1C] hover:bg-[#991B1B] text-white cursor-pointer"
              >
                Simpan
              </button>
            </div>
          </form>
        )}

        {/* Role Filter Pills + Search */}
        <div className="tka-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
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
                onClick={() => {
                  setRoleFilter(tab.id);
                  setPage(1);
                }}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                  roleFilter === tab.id
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#0F172A]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={userSearch}
            onChange={(e) => {
              setUserSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nama, email, kelas..."
            className="min-h-[40px] w-full sm:w-64 px-3.5 py-1.5 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
          />
        </div>

        {/* Mobile Cards (< md) */}
        <div className="md:hidden space-y-3">
          {paginatedUsers.map((u) => {
            const isSelf = u.id === currentUser?.id;
            return (
              <div key={u.id} className="tka-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#0F172A] truncate">{u.name}</p>
                    <p className="text-xs text-[#64748B] tabular-nums-mono truncate">{u.email}</p>
                  </div>
                  <button
                    type="button"
                    disabled={isSelf}
                    onClick={() => patchUser(u.id, { active: !u.active })}
                    className={`min-h-[34px] px-3 py-1 rounded-full text-[11px] font-bold border shrink-0 cursor-pointer disabled:opacity-60 ${
                      u.active
                        ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                        : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                    }`}
                  >
                    {u.active ? 'Aktif' : 'Nonaktif'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#F1F5F9]">
                  <select
                    aria-label={`Ubah peran ${u.name}`}
                    disabled={isSelf}
                    value={u.role}
                    onChange={(e) => patchUser(u.id, { role: e.target.value as UserRole })}
                    className="min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold border border-[#CBD5E1] bg-[#F8FAFC] disabled:opacity-60"
                  >
                    <option value="super_admin">Super Admin</option>
                    <option value="guru">Admin / Guru</option>
                    <option value="murid">Murid</option>
                  </select>
                  <span className="text-[11px] text-[#64748B] truncate">
                    {u.role === 'murid'
                      ? `${labelJenjang(u.jenjang)}${u.kelas ? ` • ${u.kelas}` : ''}`
                      : 'Lintas jenjang'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Desktop Table (md+) */}
        <div className="hidden md:block tka-card overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs text-[#64748B]">
                <th className="py-3.5 px-5 font-bold">Pengguna</th>
                <th className="py-3.5 px-5 font-bold">Peran</th>
                <th className="py-3.5 px-5 font-bold">Jenjang / Kelas</th>
                <th className="py-3.5 px-5 font-bold">Terdaftar</th>
                <th className="py-3.5 px-5 font-bold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {paginatedUsers.map((u) => {
                const isSelf = u.id === currentUser?.id;
                return (
                  <tr key={u.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3.5 px-5">
                      <p className="font-extrabold text-[#0F172A]">{u.name}</p>
                      <p className="text-xs text-[#64748B] tabular-nums-mono">{u.email}</p>
                    </td>
                    <td className="py-3.5 px-5">
                      <select
                        aria-label={`Ubah peran ${u.name}`}
                        disabled={isSelf}
                        value={u.role}
                        onChange={(e) => patchUser(u.id, { role: e.target.value as UserRole })}
                        className="min-h-[38px] px-3 py-1 rounded-xl text-xs font-bold border border-[#CBD5E1] bg-[#F8FAFC] disabled:opacity-60"
                      >
                        <option value="super_admin">Super Admin</option>
                        <option value="guru">Admin / Guru</option>
                        <option value="murid">Murid</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-5 text-xs text-[#64748B]">
                      {u.role === 'murid'
                        ? `${labelJenjang(u.jenjang)}${u.kelas ? ` • ${u.kelas}` : ''}`
                        : 'Lintas jenjang'}
                    </td>
                    <td className="py-3.5 px-5 text-xs text-[#64748B] tabular-nums-mono whitespace-nowrap">
                      {formatDateTimeID(u.createdAt)}
                    </td>
                    <td className="py-3.5 px-5">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() => patchUser(u.id, { active: !u.active })}
                        className={`min-h-[36px] px-3.5 py-1 rounded-full text-xs font-bold border cursor-pointer disabled:opacity-60 ${
                          u.active
                            ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                            : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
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

        <PaginationBar
          totalItems={filteredUsers.length}
          page={safePage}
          pageSize={pageSize}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
          itemLabel="akun"
        />
      </div>
    </AppShell>
  );
}

export default function CMSUsersPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] text-sm text-[#64748B]">
          Memuat manajemen akun...
        </div>
      }
    >
      <CMSUsersContent />
    </Suspense>
  );
}
