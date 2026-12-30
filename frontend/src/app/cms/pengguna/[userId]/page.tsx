'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { IconAlert, IconShield, IconTrash } from '@/components/Icons';
import { ModalPortal } from '@/components/ModalPortal';
import { useTKA } from '@/components/TKAProvider';
import {
  apiAdminDeleteUser,
  apiAdminGetUser,
  apiAdminUpdateUser,
  type AdminUserDTO,
  type AdminUserRole,
} from '@/lib/users-api';
import { formatDateTimeID } from '@/lib/formatters';
import type { Jenjang } from '@/types/tka';

function CMSEditUserInner() {
  const params = useParams<{ userId: string }>();
  const userId = params?.userId ?? '';
  const router = useRouter();
  const { store, currentUser, patchUser } = useTKA();

  const [user, setUser] = useState<AdminUserDTO | null>(null);
  const [usingBackend, setUsingBackend] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Editable fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<AdminUserRole>('guru');
  const [active, setActive] = useState(true);
  const [jenjang, setJenjang] = useState<Jenjang>('SMA_SMK');
  const [kelas, setKelas] = useState('');
  const [nisn, setNisn] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [parentName, setParentName] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Delete modal
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let mounted = true;
    async function hydrate() {
      setLoading(true);
      const res = await apiAdminGetUser(userId);
      if (!mounted) return;
      if (res.ok) {
        const u = res.data;
        setUser(u);
        setUsingBackend(true);
        setName(u.name);
        setEmail(u.email);
        setPhone(u.phone ?? '');
        setRole(
          u.role === 'super_admin' || u.role === 'guru' || u.role === 'orang_tua' || u.role === 'murid'
            ? u.role
            : 'murid'
        );
        setActive(u.active);
        setJenjang(u.jenjang ?? 'SMA_SMK');
        setKelas(u.kelas ?? '');
        setNisn(u.nisn ?? '');
        setSchoolName(u.school_name ?? '');
        setParentName(u.parent_name ?? '');
      } else if (res.unreachable) {
        const local = store.users.find((x) => x.id === userId);
        if (local) {
          const dto: AdminUserDTO = {
            id: local.id,
            name: local.name,
            email: local.email,
            phone: null,
            status: local.active ? 'ACTIVE' : 'SUSPENDED',
            role: local.role,
            active: local.active,
            nisn: local.nisn ?? null,
            jenjang: local.jenjang ?? null,
            kelas: local.kelas ?? null,
            school_name: null,
            chosen_subject_ids: local.chosenSubjectIds ?? [],
            parent_name: null,
            parent_consent: false,
            created_at: local.createdAt,
          };
          setUser(dto);
          setName(dto.name);
          setEmail(dto.email);
          setRole(
            dto.role === 'super_admin' || dto.role === 'guru' ? dto.role : 'murid'
          );
          setActive(dto.active);
          setJenjang(dto.jenjang ?? 'SMA_SMK');
          setKelas(dto.kelas ?? '');
          setNisn(dto.nisn ?? '');
        } else {
          setError('Akun tidak ditemukan.');
        }
      } else {
        setError(res.detail);
      }
      setLoading(false);
    }
    if (userId) void hydrate();
    return () => {
      mounted = false;
    };
  }, [store.users, userId]);

  const isSelf = user?.id === currentUser?.id;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    if (name.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (newPassword && newPassword.length < 8) {
      setError('Kata sandi baru minimal 8 karakter.');
      return;
    }

    setSaving(true);
    if (usingBackend) {
      const res = await apiAdminUpdateUser(user.id, {
        name: name.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || null,
        role: isSelf ? undefined : role,
        active: isSelf ? undefined : active,
        jenjang: role === 'murid' ? jenjang : null,
        kelas: role === 'murid' ? kelas.trim() || null : null,
        nisn: role === 'murid' ? nisn.trim() || null : null,
        school_name: role === 'murid' ? schoolName.trim() || null : null,
        parent_name: role === 'murid' ? parentName.trim() || null : null,
        new_password: newPassword.trim() || undefined,
      });
      setSaving(false);
      if (res.ok) {
        router.push(`/cms/pengguna?updated=${encodeURIComponent(res.data.name)}`);
      } else {
        setError(res.detail);
      }
    } else {
      patchUser(user.id, {
        name: name.trim(),
        role:
          isSelf
            ? undefined
            : role === 'super_admin' || role === 'guru'
            ? role
            : 'murid',
        active: isSelf ? undefined : active,
        jenjang: role === 'murid' ? jenjang : undefined,
        kelas: role === 'murid' ? kelas.trim() : undefined,
      });
      setSaving(false);
      router.push(`/cms/pengguna?updated=${encodeURIComponent(name.trim())}`);
    }
  };

  const handleDelete = async () => {
    if (!user || isSelf) return;
    setDeleting(true);
    if (usingBackend) {
      const res = await apiAdminDeleteUser(user.id);
      setDeleting(false);
      setDeleteOpen(false);
      if (res.ok) {
        router.push(`/cms/pengguna?deleted=${encodeURIComponent(res.data.message)}`);
      } else {
        setError(res.detail);
      }
    } else {
      patchUser(user.id, { active: false });
      setDeleting(false);
      setDeleteOpen(false);
      router.push(`/cms/pengguna?deleted=${encodeURIComponent(`Akun ${user.name} dinonaktifkan.`)}`);
    }
  };

  return (
    <AppShell allowedRoles={['super_admin']}>
      <div className="max-w-3xl space-y-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#64748B]">
            <Link href="/cms/pengguna" className="hover:text-[#B91C1C]">
              ← Manajemen Akun
            </Link>
            <span>/</span>
            <span className="text-[#0F172A]">Detail &amp; Ubah Akun</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            {loading ? 'Memuat akun...' : user ? user.name : 'Akun Tidak Ditemukan'}
          </h1>
          {user && (
            <p className="text-xs text-[#64748B] tabular-nums-mono">
              Terdaftar: {formatDateTimeID(user.created_at)} • {user.email}
            </p>
          )}
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl shadow-xs p-8 text-center text-sm text-[#64748B]">
            Memuat detail akun...
          </div>
        ) : !user ? (
          <div className="bg-white rounded-3xl shadow-xs p-8 text-center space-y-4">
            <p className="text-sm font-semibold text-[#B91C1C]">
              {error || 'Data akun tidak ditemukan.'}
            </p>
            <Link
              href="/cms/pengguna"
              className="inline-flex min-h-[42px] items-center px-5 rounded-xl bg-[#0F172A] text-white text-xs font-bold"
            >
              Kembali ke Daftar Akun
            </Link>
          </div>
        ) : (
          <form
            onSubmit={handleSave}
            className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.05)] p-6 sm:p-8 space-y-6"
            noValidate
          >
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] px-4 py-3 text-sm font-semibold"
              >
                <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="edit-name" className="block text-xs font-bold text-[#334155] mb-1.5">
                  Nama Lengkap *
                </label>
                <input
                  id="edit-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white focus:border-[#B91C1C] outline-none text-sm"
                />
              </div>

              <div>
                <label htmlFor="edit-email" className="block text-xs font-bold text-[#334155] mb-1.5">
                  Email *
                </label>
                <input
                  id="edit-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white focus:border-[#B91C1C] outline-none text-sm"
                />
              </div>

              <div>
                <label htmlFor="edit-phone" className="block text-xs font-bold text-[#334155] mb-1.5">
                  Nomor HP
                </label>
                <input
                  id="edit-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="081234567890"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white text-sm"
                />
              </div>

              <div>
                <label htmlFor="edit-role" className="block text-xs font-bold text-[#334155] mb-1.5">
                  Peran
                </label>
                <select
                  id="edit-role"
                  disabled={isSelf}
                  value={role}
                  onChange={(e) => setRole(e.target.value as AdminUserRole)}
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-semibold disabled:opacity-60"
                >
                  <option value="super_admin">Super Admin</option>
                  <option value="guru">Guru / Kontributor</option>
                  <option value="orang_tua">Orang Tua / Wali</option>
                  <option value="murid">Siswa</option>
                </select>
              </div>
            </div>

            {role === 'murid' && (
              <div className="pt-4 border-t border-[#F1F5F9] grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="edit-jenjang" className="block text-xs font-bold text-[#334155] mb-1.5">
                    Jenjang
                  </label>
                  <select
                    id="edit-jenjang"
                    value={jenjang}
                    onChange={(e) => setJenjang(e.target.value as Jenjang)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-semibold"
                  >
                    <option value="SD">SD / MI</option>
                    <option value="SMP">SMP / MTs</option>
                    <option value="SMA_SMK">SMA / SMK</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-kelas" className="block text-xs font-bold text-[#334155] mb-1.5">
                    Kelas
                  </label>
                  <input
                    id="edit-kelas"
                    type="text"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="edit-nisn" className="block text-xs font-bold text-[#334155] mb-1.5">
                    NISN
                  </label>
                  <input
                    id="edit-nisn"
                    type="text"
                    value={nisn}
                    onChange={(e) => setNisn(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm tabular-nums-mono"
                  />
                </div>
                <div>
                  <label htmlFor="edit-school" className="block text-xs font-bold text-[#334155] mb-1.5">
                    Asal Sekolah
                  </label>
                  <input
                    id="edit-school"
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="edit-parent" className="block text-xs font-bold text-[#334155] mb-1.5">
                    Nama Orang Tua / Wali
                  </label>
                  <input
                    id="edit-parent"
                    type="text"
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm"
                  />
                </div>
              </div>
            )}

            {/* Status & Optional Password Reset */}
            <div className="pt-4 border-t border-[#F1F5F9] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold text-[#0F172A]">Status Akses Akun</p>
                  <p className="text-xs text-[#64748B]">
                    Menonaktifkan akun akan langsung mencabut seluruh sesi login aktif pengguna.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isSelf}
                  onClick={() => setActive((v) => !v)}
                  className={`min-h-[38px] px-4 rounded-full text-xs font-extrabold border cursor-pointer disabled:opacity-60 ${
                    active
                      ? 'bg-[#ECFDF5] text-[#0F766E] border-[#A7F3D0]'
                      : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                  }`}
                >
                  {active ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>

              <div>
                <label htmlFor="edit-new-pass" className="block text-xs font-bold text-[#334155] mb-1.5">
                  Atur Ulang Kata Sandi (kosongkan jika tidak ingin diubah)
                </label>
                <input
                  id="edit-new-pass"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white focus:border-[#B91C1C] outline-none text-sm"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#F1F5F9]">
              {!isSelf ? (
                <button
                  type="button"
                  onClick={() => setDeleteOpen(true)}
                  className="min-h-[42px] px-4 rounded-xl border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <IconTrash className="w-4 h-4" />
                  <span>Hapus Akun</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#64748B]">
                  <IconShield className="w-4 h-4 text-[#0F766E]" /> Sedang masuk dengan akun ini
                </span>
              )}

              <div className="flex items-center gap-2.5 ml-auto">
                <Link
                  href="/cms/pengguna"
                  className="min-h-[44px] px-5 rounded-xl border border-[#CBD5E1] text-sm font-bold text-[#475569] inline-flex items-center"
                >
                  Batal
                </Link>
                <button
                  type="submit"
                  disabled={saving}
                  className="tka-btn min-h-[44px] px-6 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {deleteOpen && user && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-[2px]"
              onClick={() => !deleting && setDeleteOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Konfirmasi hapus akun"
              className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <h2 className="text-lg font-extrabold text-[#0F172A]">Hapus Akun {user.name}?</h2>
              <p className="text-xs text-[#64748B] leading-relaxed">
                Akun tanpa riwayat transaksi/audit akan dihapus permanen. Jika sudah terhubung ke data belajar atau log audit, akun akan dinonaktifkan dan seluruh sesinya dicabut secara aman.
              </p>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setDeleteOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#475569] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDelete()}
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

export default function CMSEditUserPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F1F5F9] text-sm text-[#64748B]">
          Memuat detail akun...
        </div>
      }
    >
      <CMSEditUserInner />
    </Suspense>
  );
}
