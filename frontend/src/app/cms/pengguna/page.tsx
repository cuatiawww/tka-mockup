'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { ModalPortal } from '@/components/ModalPortal';
import { PaginationBar } from '@/components/PaginationBar';
import { useTKA } from '@/components/TKAProvider';
import {
  IconAlert,
  IconClose,
  IconEdit,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconTrash,
} from '@/components/Icons';
import {
  apiAdminDeleteUser,
  apiAdminListUsers,
  apiAdminUpdateUser,
  labelAdminUserRole,
  type AdminUserDTO,
} from '@/lib/users-api';
import { formatDateTimeID, labelJenjang } from '@/lib/formatters';

function CMSUsersContent() {
  const { store, currentUser, patchUser } = useTKA();
  const searchParams = useSearchParams();
  const initialRoleParam = searchParams.get('role');
  const createdBanner = searchParams.get('created');
  const updatedBanner = searchParams.get('updated');
  const deletedBanner = searchParams.get('deleted');

  const [roleFilter, setRoleFilter] = useState<string>(
    initialRoleParam && ['super_admin', 'guru', 'orang_tua', 'murid'].includes(initialRoleParam)
      ? initialRoleParam
      : 'all'
  );
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [userSearch, setUserSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const fallbackUsers = useMemo<AdminUserDTO[]>(
    () =>
      store.users.map((u) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        phone: null,
        status: u.active ? 'ACTIVE' : 'SUSPENDED',
        role: u.role,
        active: u.active,
        nisn: u.nisn ?? null,
        jenjang: u.jenjang ?? null,
        kelas: u.kelas ?? null,
        school_name: null,
        chosen_subject_ids: u.chosenSubjectIds ?? [],
        parent_name: null,
        parent_consent: false,
        created_at: u.createdAt,
      })),
    [store.users]
  );

  const [users, setUsers] = useState<AdminUserDTO[]>(fallbackUsers);
  const [usingBackend, setUsingBackend] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(() => {
    if (createdBanner) return { tone: 'ok', text: `Akun "${createdBanner}" berhasil dibuat.` };
    if (updatedBanner) return { tone: 'ok', text: `Perubahan akun "${updatedBanner}" berhasil disimpan.` };
    if (deletedBanner) return { tone: 'ok', text: deletedBanner };
    return null;
  });

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<AdminUserDTO | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const res = await apiAdminListUsers();
    if (res.ok) {
      setUsers(res.data);
      setUsingBackend(true);
    } else if (res.unreachable) {
      setUsers(fallbackUsers);
      setUsingBackend(false);
    } else if (res.status === 401 || res.status === 403) {
      setNotice({
        tone: 'err',
        text: 'Sesi admin telah berakhir. Silakan keluar lalu masuk kembali sebagai Super Admin.',
      });
    }
    setLoading(false);
  }, [fallbackUsers]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'active' && !u.active) return false;
      if (statusFilter === 'inactive' && u.active) return false;
      const q = userSearch.trim().toLowerCase();
      if (q) {
        const hay = `${u.name} ${u.email} ${u.kelas ?? ''} ${u.school_name ?? ''} ${u.phone ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [roleFilter, statusFilter, userSearch, users]);

  const safePage = Math.min(page, Math.max(1, Math.ceil(filteredUsers.length / pageSize)));
  const paginatedUsers = filteredUsers.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleToggleActive = async (u: AdminUserDTO) => {
    if (u.id === currentUser?.id) return;
    if (usingBackend) {
      const res = await apiAdminUpdateUser(u.id, { active: !u.active });
      if (res.ok) {
        setUsers((prev) => prev.map((row) => (row.id === u.id ? res.data : row)));
        setNotice({
          tone: 'ok',
          text: `Status akun "${u.name}" diubah menjadi ${!u.active ? 'Aktif' : 'Nonaktif'}.`,
        });
      } else {
        setNotice({ tone: 'err', text: res.detail });
      }
    } else {
      patchUser(u.id, { active: !u.active });
      setUsers((prev) =>
        prev.map((row) => (row.id === u.id ? { ...row, active: !u.active } : row))
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    if (usingBackend) {
      const res = await apiAdminDeleteUser(deleteTarget.id);
      setDeleting(false);
      setDeleteTarget(null);
      if (res.ok) {
        setNotice({ tone: 'ok', text: res.data.message });
        void loadUsers();
      } else {
        setNotice({ tone: 'err', text: res.detail });
      }
    } else {
      patchUser(deleteTarget.id, { active: false });
      setUsers((prev) =>
        prev.map((r) => (r.id === deleteTarget.id ? { ...r, active: false } : r))
      );
      setDeleting(false);
      setDeleteTarget(null);
      setNotice({ tone: 'ok', text: `Akun "${deleteTarget.name}" dinonaktifkan.` });
    }
  };

  const roleCounts = useMemo(
    () => ({
      all: users.length,
      super_admin: users.filter((u) => u.role === 'super_admin').length,
      guru: users.filter((u) => u.role === 'guru').length,
      orang_tua: users.filter((u) => u.role === 'orang_tua').length,
      murid: users.filter((u) => u.role === 'murid').length,
    }),
    [users]
  );

  return (
    <AppShell allowedRoles={['super_admin']}>
      <div className="space-y-5">
        {/* Clean Header — CTA navigates to dedicated Create Account page */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
              Panel Manajemen • Kontrol Akses
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] mt-0.5">
              Manajemen Akun &amp; Pengguna
            </h1>
            <p className="text-xs sm:text-sm text-[#64748B] mt-0.5">
              Kelola penuh akun Super Admin, Guru, Orang Tua/Wali, dan Siswa.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/cms/pengguna/tambah?role=guru"
              className="tka-btn min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold whitespace-nowrap"
            >
              <IconPlus className="w-4 h-4" />
              <span>Tambah Akun</span>
            </Link>
            <button
              type="button"
              onClick={() => void loadUsers()}
              className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#94A3B8] text-xs font-bold text-[#334155] cursor-pointer"
            >
              <IconRefresh className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span>Muat ulang</span>
            </button>
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold flex items-center justify-between gap-3 ${
              notice.tone === 'ok'
                ? 'bg-[#ECFDF5] border border-[#A7F3D0] text-[#0F766E]'
                : 'bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]'
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Tutup notifikasi"
              className="p-1 cursor-pointer"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Filter Bar + Search */}
        <section className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.05)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: `Semua (${roleCounts.all})` },
                  { id: 'super_admin', label: `Super Admin (${roleCounts.super_admin})` },
                  { id: 'guru', label: `Guru (${roleCounts.guru})` },
                  { id: 'orang_tua', label: `Orang Tua (${roleCounts.orang_tua})` },
                  { id: 'murid', label: `Siswa (${roleCounts.murid})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setRoleFilter(tab.id);
                    setPage(1);
                  }}
                  className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-extrabold border cursor-pointer transition-colors ${
                    roleFilter === tab.id
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-white text-[#334155] border-[#E2E8F0] hover:border-[#0F172A]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                aria-label="Filter status akun"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as 'all' | 'active' | 'inactive');
                  setPage(1);
                }}
                className="min-h-[40px] px-3 rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] text-xs font-bold text-[#334155]"
              >
                <option value="all">Semua Status</option>
                <option value="active">Aktif</option>
                <option value="inactive">Nonaktif</option>
              </select>

              <div className="relative">
                <IconSearch className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Cari nama, email, sekolah..."
                  className="min-h-[40px] w-full sm:w-64 pl-9 pr-3.5 py-1.5 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C] outline-none"
                />
              </div>
            </div>
          </div>

          {/* Mobile Cards (< md) */}
          <div className="md:hidden space-y-3">
            {paginatedUsers.map((u) => {
              const isSelf = u.id === currentUser?.id;
              return (
                <article
                  key={u.id}
                  className="rounded-2xl border border-[#E2E8F0] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-[#0F172A] truncate">{u.name}</p>
                      <p className="text-xs text-[#64748B] tabular-nums-mono truncate">{u.email}</p>
                    </div>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold shrink-0 ${
                        u.active
                          ? 'bg-[#ECFDF5] text-[#0F766E]'
                          : 'bg-[#FEF2F2] text-[#B91C1C]'
                      }`}
                    >
                      {u.active ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#F1F5F9]">
                    <span className="text-xs font-bold text-[#334155]">
                      {labelAdminUserRole(u.role)}
                      {u.role === 'murid' && u.jenjang ? ` • ${labelJenjang(u.jenjang)}` : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/cms/pengguna/${u.id}`}
                        className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-bold text-[#0F172A]"
                      >
                        Ubah
                      </Link>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(u)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-xs font-bold cursor-pointer"
                        >
                          Hapus
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Matrix Table (md+) */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm min-w-[760px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 pr-4">Pengguna</th>
                  <th className="py-3 px-3">Peran</th>
                  <th className="py-3 px-3">Jenjang / Sekolah</th>
                  <th className="py-3 px-3">Terdaftar</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {paginatedUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[#64748B]">
                      {loading ? 'Memuat data akun...' : 'Tidak ada akun yang cocok dengan filter.'}
                    </td>
                  </tr>
                ) : (
                  paginatedUsers.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    return (
                      <tr key={u.id} className="hover:bg-[#FFFBFB] transition-colors">
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-2">
                            <p className="font-extrabold text-[#0F172A]">{u.name}</p>
                            {isSelf && (
                              <span className="px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-[10px] font-extrabold">
                                Anda
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#64748B] tabular-nums-mono">{u.email}</p>
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="px-2.5 py-1 rounded-full bg-[#F1F5F9] text-[#0F172A] text-xs font-extrabold">
                            {labelAdminUserRole(u.role)}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-xs text-[#475569]">
                          {u.role === 'murid' ? (
                            <>
                              <p className="font-semibold text-[#0F172A]">
                                {labelJenjang(u.jenjang ?? undefined)}
                                {u.kelas ? ` • ${u.kelas}` : ''}
                              </p>
                              {u.school_name && <p className="text-[#64748B]">{u.school_name}</p>}
                            </>
                          ) : u.phone ? (
                            <span className="tabular-nums-mono">{u.phone}</span>
                          ) : (
                            'Lintas jenjang'
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-xs text-[#64748B] tabular-nums-mono whitespace-nowrap">
                          {formatDateTimeID(u.created_at)}
                        </td>
                        <td className="py-3.5 px-3">
                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => void handleToggleActive(u)}
                            title={isSelf ? 'Akun sendiri tidak dapat dinonaktifkan' : 'Klik untuk ubah status'}
                            className={`min-h-[32px] px-3 py-1 rounded-full text-xs font-extrabold border cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                              u.active
                                ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                                : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                            }`}
                          >
                            {u.active ? 'Aktif' : 'Nonaktif'}
                          </button>
                        </td>
                        <td className="py-3.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                          <Link
                            href={`/cms/pengguna/${u.id}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:border-[#B91C1C] text-xs font-bold text-[#334155] hover:text-[#B91C1C]"
                          >
                            <IconEdit className="w-3.5 h-3.5" />
                            <span>Detail / Ubah</span>
                          </Link>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(u)}
                              aria-label={`Hapus akun ${u.name}`}
                              className="inline-flex items-center p-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] align-middle cursor-pointer"
                            >
                              <IconTrash className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <PaginationBar
            totalItems={filteredUsers.length}
            page={safePage}
            pageSize={pageSize}
            onPageChange={setPage}
            onPageSizeChange={(n) => {
              setPageSize(n);
              setPage(1);
            }}
            itemLabel="akun"
          />
        </section>
      </div>

      {/* Delete / Deactivate Confirmation Modal */}
      {deleteTarget && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-[2px]"
              onClick={() => !deleting && setDeleteTarget(null)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Konfirmasi hapus akun"
              className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-start gap-3">
                <span className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#B91C1C] inline-flex items-center justify-center shrink-0">
                  <IconAlert className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="text-lg font-extrabold text-[#0F172A]">Hapus Akun Ini?</h2>
                  <p className="text-xs text-[#64748B] mt-1 leading-relaxed">
                    Anda akan menghapus akun <strong className="text-[#0F172A]">{deleteTarget.name}</strong> ({deleteTarget.email}). Jika akun memiliki riwayat ujian atau audit terkait, sistem akan menonaktifkan akun dan mencabut seluruh sesinya secara aman.
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteTarget(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#475569] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete()}
                  className="min-h-[40px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {deleting ? 'Memproses...' : 'Ya, Hapus Akun'}
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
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
