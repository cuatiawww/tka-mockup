'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { getStudentCharacterAsset } from '@/components/BrandLogo';
import { IconLogout, IconShield } from '@/components/Icons';
import { useTKA } from '@/components/TKAProvider';
import { labelJenjang } from '@/lib/formatters';

export default function StudentAccountPage() {
  const { currentUser, authContext, logout, logoutAll, exitStudentContext } = useTKA();
  const router = useRouter();

  const cleanName = (authContext?.active_student?.full_name || currentUser?.name || 'Siswa')
    .replace(/\(.*?\)/g, '')
    .trim();
  const isGuardianMode = Boolean(
    authContext?.roles.includes('GUARDIAN') && authContext?.active_student
  );

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  const handleLogoutAll = async () => {
    await logoutAll();
    router.push('/login');
  };

  const handleBackGuardian = async () => {
    await exitStudentContext();
    router.push('/guardian/dashboard');
  };

  return (
    <AppShell allowedRoles={['murid']}>
      <div className="max-w-3xl space-y-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172033]">
            Akun &amp; Keamanan
          </h1>
          <p className="text-sm text-[#64748B] mt-1">
            Informasi profil belajar dan pengaturan sesi aktif akunmu.
          </p>
        </div>

        <section className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(23,32,51,0.05)] p-6 sm:p-7 space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-[#FFF5F5] border border-[#FECACA] flex items-center justify-center shrink-0 overflow-hidden p-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={getStudentCharacterAsset(
                  authContext?.active_student?.level_code || currentUser?.jenjang
                )}
                alt={cleanName}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-extrabold text-[#172033] truncate">{cleanName}</h2>
              <p className="text-sm text-[#64748B] truncate">
                {authContext?.active_student
                  ? `${authContext.active_student.level_code} • ${authContext.active_student.grade_name}`
                  : `${labelJenjang(currentUser?.jenjang)}${currentUser?.kelas ? ` • ${currentUser.kelas}` : ''}`}
              </p>
            </div>
          </div>

          <div className="divide-y divide-[#F1F5F9] text-sm">
            <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-[#64748B]">Status profil</span>
              <span className="inline-flex items-center gap-1.5 font-extrabold text-[#0F766E]">
                <IconShield className="w-4 h-4" /> Aktif
              </span>
            </div>
            <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-[#64748B]">Email terdaftar</span>
              <span className="font-bold text-[#172033]">{currentUser?.email ?? '—'}</span>
            </div>
            {authContext?.active_student?.school_name && (
              <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="text-[#64748B]">Sekolah</span>
                <span className="font-bold text-[#172033]">
                  {authContext.active_student.school_name}
                </span>
              </div>
            )}
            {isGuardianMode && (
              <div className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="text-[#64748B]">Mode akses</span>
                <button
                  type="button"
                  onClick={handleBackGuardian}
                  className="text-xs font-extrabold text-[#C41920] hover:underline cursor-pointer text-left sm:text-right"
                >
                  Sedang didampingi orang tua • Ganti profil anak →
                </button>
              </div>
            )}
          </div>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link
              href="/auth/forgot-password"
              className="min-h-[42px] px-4 py-2 rounded-xl border border-[#CBD5E1] hover:border-[#C41920] text-xs sm:text-sm font-bold text-[#172033] hover:text-[#C41920] inline-flex items-center"
            >
              Ubah / reset password
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs sm:text-sm font-extrabold text-[#B91C1C] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <IconLogout className="w-4 h-4" />
              <span>Keluar</span>
            </button>
            <button
              type="button"
              onClick={handleLogoutAll}
              className="text-xs font-bold text-[#64748B] hover:text-[#172033] cursor-pointer ml-auto"
            >
              Keluar dari semua perangkat
            </button>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
