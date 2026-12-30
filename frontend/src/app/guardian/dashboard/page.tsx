'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandLogo, getStudentCharacterAsset } from '@/components/BrandLogo';
import { GarudaMascot } from '@/components/GarudaMascot';
import { useTKA } from '@/components/TKAProvider';
import { IconAlert, IconCheck, IconLogout, IconPlus, IconShield } from '@/components/Icons';
import { apiGetContexts, type StudentContextItem } from '@/lib/api';

function childAvatarForLevel(levelCode: string): string {
  return getStudentCharacterAsset(levelCode);
}

export default function GuardianDashboardPage() {
  const { ready, currentUser, authContext, switchStudentContext, logout, logoutAll } = useTKA();
  const router = useRouter();

  const [students, setStudents] = useState<StudentContextItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (!currentUser && !authContext) {
      router.replace('/login');
      return;
    }

    let active = true;
    apiGetContexts().then((res) => {
      if (!active) return;
      if (res.kind === 'ok') {
        setStudents(res.data.students);
        if (res.data.students.length > 0) {
          setSelectedId(res.data.active_student_id || res.data.students[0].id);
        }
      } else if (res.kind === 'http_error' && res.status === 401) {
        router.replace('/login');
        return;
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [authContext, currentUser, ready, router]);

  const handleEnterAsStudent = async () => {
    if (!selectedId) return;
    setError(null);
    setSwitching(true);
    try {
      const res = await switchStudentContext(selectedId);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push('/lms');
    } finally {
      setSwitching(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  const handleLogoutAll = async () => {
    await logoutAll();
    router.push('/login');
  };

  const guardianName = authContext?.actor.name || currentUser?.name || 'Orang Tua / Wali';

  return (
    <div className="min-h-screen w-full flex flex-col bg-gradient-to-b from-[#FFF6F6] via-[#FFFBFB] to-white text-[#0F172A] overflow-x-hidden">
      <header className="w-full bg-white/95 backdrop-blur border-b border-[#F1E4E4] sticky top-0 z-40">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center shrink-0">
            <BrandLogo size="md" />
          </Link>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline text-xs font-bold text-[#475569] truncate max-w-[180px]">
              {guardianName}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-[#B91C1C] hover:underline cursor-pointer"
            >
              <IconLogout className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-8 py-10 sm:py-14 flex flex-col justify-center">
        {/* Header with Mascot (GC-02 Mockup 15 Left) */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-5 mb-7">
          <div className="space-y-1.5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
              Portal Orang Tua &amp; Wali
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Pilih profil belajar
            </h1>
            <p className="text-sm text-[#64748B]">
              Pilih profil anak yang akan digunakan untuk mulai belajar atau memantau try out.
            </p>
          </div>
          <div className="shrink-0 self-center sm:self-auto">
            <GarudaMascot size="sm" pose="welcome" showBadge={false} />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-2xl bg-[#FEF2F2] text-[#B91C1C] px-4 py-3 text-sm font-medium"
          >
            <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <section className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-6 sm:p-8 space-y-5">
          {loading ? (
            <p className="py-8 text-center text-sm text-[#64748B]">Memuat daftar profil anak...</p>
          ) : students.length === 0 ? (
            <div className="py-8 text-center space-y-4">
              <p className="text-sm text-[#475569]">
                Belum ada profil anak aktif yang tertaut dengan akun wali Anda.
              </p>
              <Link
                href="/register?jenjang=SD"
                className="tka-btn min-h-[46px] inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold"
              >
                <IconPlus className="w-4 h-4" />
                <span>Tambah Profil Anak</span>
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-3" role="radiogroup" aria-label="Daftar profil belajar anak">
                {students.map((child) => {
                  const selected = selectedId === child.id;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setSelectedId(child.id)}
                      className={`w-full rounded-2xl p-4 flex items-center justify-between gap-4 text-left transition-all cursor-pointer border-2 ${
                        selected
                          ? 'bg-[#FFF8F8] border-[#B91C1C] shadow-xs'
                          : 'bg-white border-[#E2E8F0] hover:border-[#FCA5A5]'
                      }`}
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <div className="w-14 h-14 rounded-full bg-[#FEF2F2] flex items-center justify-center shrink-0 overflow-hidden p-1.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={childAvatarForLevel(child.level_code)}
                            alt={child.full_name}
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-base font-extrabold text-[#0F172A] truncate">
                            {child.full_name}
                          </p>
                          <p className="text-xs sm:text-sm text-[#64748B] truncate">
                            {child.level_code} • {child.grade_name}
                            {child.school_name ? ` • ${child.school_name}` : ''}
                          </p>
                        </div>
                      </div>

                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          selected
                            ? 'bg-[#B91C1C] text-white'
                            : 'bg-[#F1F5F9] text-transparent'
                        }`}
                      >
                        <IconCheck className="w-4 h-4" />
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="pt-2 space-y-3">
                <button
                  type="button"
                  disabled={!selectedId || switching}
                  onClick={handleEnterAsStudent}
                  className="tka-btn w-full min-h-[48px] rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-50 text-white font-extrabold text-sm px-6 py-3 cursor-pointer shadow-sm"
                >
                  {switching ? 'Menyiapkan ruang belajar...' : 'Masuk sebagai siswa'}
                </button>

                <p className="text-xs text-center text-[#64748B]">
                  Identitas akun tetap tercatat sebagai orang tua/wali dan Anda dapat kembali kapan saja.
                </p>
              </div>
            </>
          )}

          <div className="pt-4 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3 text-xs">
            <Link
              href="/register?jenjang=SD"
              className="inline-flex items-center gap-1.5 font-bold text-[#B91C1C] hover:underline"
            >
              <IconPlus className="w-3.5 h-3.5" />
              <span>Tambah profil anak lain</span>
            </Link>
            <button
              type="button"
              onClick={handleLogoutAll}
              className="font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              Keluar dari semua perangkat
            </button>
          </div>
        </section>
      </main>

      <footer className="w-full py-5 px-5 text-center text-xs text-[#94A3B8] flex items-center justify-center gap-2">
        <IconShield className="w-3.5 h-3.5 text-[#94A3B8]" />
        <span>© 2026 Garuda Cerdas • Platform Try Out TKA Indonesia</span>
      </footer>
    </div>
  );
}
