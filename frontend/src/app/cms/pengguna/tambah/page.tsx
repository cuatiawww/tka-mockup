'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { IconAlert, IconShield } from '@/components/Icons';
import { useTKA } from '@/components/TKAProvider';
import { apiAdminCreateUser, type AdminUserRole } from '@/lib/users-api';
import type { Jenjang } from '@/types/tka';

function CreateUserFormContent() {
  const { createStaffOrStudent } = useTKA();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRole = searchParams.get('role');

  const [role, setRole] = useState<AdminUserRole>(
    initialRole === 'super_admin' ||
      initialRole === 'guru' ||
      initialRole === 'orang_tua' ||
      initialRole === 'murid'
      ? initialRole
      : 'guru'
  );
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Student-only fields
  const [jenjang, setJenjang] = useState<Jenjang>('SMA_SMK');
  const [kelas, setKelas] = useState('');
  const [nisn, setNisn] = useState('');
  const [schoolName, setSchoolName] = useState('');
  const [parentName, setParentName] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const generateStrongPassword = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#';
    let pwd = 'Gc#';
    for (let i = 0; i < 9; i += 1) {
      pwd += chars[Math.floor(Math.random() * chars.length)];
    }
    setPassword(pwd);
    setShowPassword(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    if (!email.includes('@')) {
      setError('Format email tidak valid.');
      return;
    }
    if (password.length < 8) {
      setError('Kata sandi minimal 8 karakter.');
      return;
    }

    setSubmitting(true);
    const res = await apiAdminCreateUser({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim() || null,
      password,
      role,
      jenjang: role === 'murid' ? jenjang : null,
      kelas: role === 'murid' ? kelas.trim() || null : null,
      nisn: role === 'murid' ? nisn.trim() || null : null,
      school_name: role === 'murid' ? schoolName.trim() || null : null,
      parent_name: role === 'murid' ? parentName.trim() || null : null,
      parent_consent: role === 'murid',
    });

    if (res.ok) {
      router.push(`/cms/pengguna?created=${encodeURIComponent(res.data.name)}`);
      return;
    }

    if (res.unreachable && role !== 'orang_tua') {
      const localRes = createStaffOrStudent({
        name: name.trim(),
        email: email.trim().toLowerCase(),
        password,
        role: role === 'super_admin' || role === 'guru' ? role : 'murid',
        jenjang: role === 'murid' ? jenjang : undefined,
        kelas: role === 'murid' ? kelas.trim() : undefined,
        nisn: role === 'murid' ? nisn.trim() : undefined,
      });
      if (localRes.ok) {
        router.push(`/cms/pengguna?created=${encodeURIComponent(localRes.user.name)}`);
        return;
      }
      setError(localRes.error);
      setSubmitting(false);
      return;
    }

    setError(res.detail);
    setSubmitting(false);
  };

  return (
    <AppShell allowedRoles={['super_admin']}>
      <div className="max-w-3xl space-y-6">
        {/* Breadcrumb & Header */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-[#64748B]">
            <Link href="/cms/pengguna" className="hover:text-[#B91C1C]">
              ← Manajemen Akun
            </Link>
            <span>/</span>
            <span className="text-[#0F172A]">Tambah Akun Baru</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Tambah Akun Pengguna Baru
          </h1>
          <p className="text-sm text-[#64748B]">
            Buat akun baru langsung aktif untuk Super Admin, Guru, Orang Tua/Wali, atau Siswa.
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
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

          {/* Role Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
              Peran Akun *
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {(
                [
                  { id: 'super_admin', label: 'Super Admin', desc: 'Akses penuh sistem' },
                  { id: 'guru', label: 'Guru', desc: 'Bank soal & analitik' },
                  { id: 'orang_tua', label: 'Orang Tua', desc: 'Pendamping siswa SD' },
                  { id: 'murid', label: 'Siswa', desc: 'Portal belajar & CBT' },
                ] as const
              ).map((opt) => {
                const active = role === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRole(opt.id)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[#B91C1C] bg-[#FFF5F5] ring-2 ring-[#B91C1C]/15'
                        : 'border-[#E2E8F0] hover:border-[#94A3B8] bg-white'
                    }`}
                  >
                    <p
                      className={`text-sm font-extrabold ${
                        active ? 'text-[#B91C1C]' : 'text-[#0F172A]'
                      }`}
                    >
                      {opt.label}
                    </p>
                    <p className="text-[11px] text-[#64748B] mt-0.5">{opt.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Identity Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="create-name" className="block text-xs font-bold text-[#334155] mb-1.5">
                Nama Lengkap *
              </label>
              <input
                id="create-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Ibu Sari Wulandari"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white focus:border-[#B91C1C] outline-none text-sm"
              />
            </div>

            <div>
              <label htmlFor="create-email" className="block text-xs font-bold text-[#334155] mb-1.5">
                Email *
              </label>
              <input
                id="create-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@garudacerdas.id"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white focus:border-[#B91C1C] outline-none text-sm"
              />
            </div>

            <div>
              <label htmlFor="create-phone" className="block text-xs font-bold text-[#334155] mb-1.5">
                Nomor HP (opsional)
              </label>
              <input
                id="create-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="081234567890"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white focus:border-[#B91C1C] outline-none text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="create-pass" className="text-xs font-bold text-[#334155]">
                  Kata Sandi Awal *
                </label>
                <button
                  type="button"
                  onClick={generateStrongPassword}
                  className="text-[11px] font-extrabold text-[#B91C1C] hover:underline cursor-pointer"
                >
                  Buat otomatis
                </button>
              </div>
              <div className="relative">
                <input
                  id="create-pass"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 8 karakter"
                  className="w-full min-h-[44px] pl-3.5 pr-16 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white focus:border-[#B91C1C] outline-none text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                >
                  {showPassword ? 'Sembunyi' : 'Lihat'}
                </button>
              </div>
            </div>
          </div>

          {/* Student Extra Fields */}
          {role === 'murid' && (
            <div className="pt-4 border-t border-[#F1F5F9] space-y-4">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                Data Akademik Siswa
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="create-jenjang" className="block text-xs font-bold text-[#334155] mb-1.5">
                    Jenjang
                  </label>
                  <select
                    id="create-jenjang"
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
                  <label htmlFor="create-kelas" className="block text-xs font-bold text-[#334155] mb-1.5">
                    Kelas
                  </label>
                  <input
                    id="create-kelas"
                    type="text"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    placeholder="Contoh: XII IPA 2"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="create-nisn" className="block text-xs font-bold text-[#334155] mb-1.5">
                    NISN (opsional)
                  </label>
                  <input
                    id="create-nisn"
                    type="text"
                    value={nisn}
                    onChange={(e) => setNisn(e.target.value)}
                    placeholder="10 digit NISN"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white text-sm tabular-nums-mono"
                  />
                </div>
                <div>
                  <label htmlFor="create-school" className="block text-xs font-bold text-[#334155] mb-1.5">
                    Asal Sekolah (opsional)
                  </label>
                  <input
                    id="create-school"
                    type="text"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="Contoh: SMAN 1 Jakarta"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="create-parent" className="block text-xs font-bold text-[#334155] mb-1.5">
                    Nama Orang Tua / Wali (opsional)
                  </label>
                  <input
                    id="create-parent"
                    type="text"
                    value={parentName}
                    onChange={(e) => setParentName(e.target.value)}
                    placeholder="Nama orang tua atau wali siswa"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] focus:bg-white text-sm"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 text-xs text-[#64748B] pt-1">
            <IconShield className="w-4 h-4 text-[#0F766E] shrink-0" />
            <span>Akun yang dibuat oleh Super Admin langsung berstatus Aktif dan siap digunakan untuk masuk.</span>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 pt-4 border-t border-[#F1F5F9]">
            <Link
              href="/cms/pengguna"
              className="min-h-[44px] px-5 rounded-xl border border-[#CBD5E1] hover:bg-[#F8FAFC] text-sm font-bold text-[#475569] inline-flex items-center"
            >
              Batal
            </Link>
            <button
              type="submit"
              disabled={submitting}
              className="tka-btn min-h-[44px] px-6 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Akun Baru'}
            </button>
          </div>
        </form>
      </div>
    </AppShell>
  );
}

export default function CMSCreateUserPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F1F5F9]" />}>
      <CreateUserFormContent />
    </Suspense>
  );
}
