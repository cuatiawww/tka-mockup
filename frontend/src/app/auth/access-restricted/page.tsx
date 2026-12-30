'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { GarudaMascot } from '@/components/GarudaMascot';
import { useTKA } from '@/components/TKAProvider';
import { IconShield } from '@/components/Icons';

export default function AccessRestrictedPage() {
  const { logout } = useTKA();
  const router = useRouter();

  const handleLogout = async () => {
    await logout();
    router.push('/login');
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-gradient-to-b from-[#FFF6F6] via-[#FFFBFB] to-white text-[#0F172A] overflow-x-hidden">
      <header className="w-full bg-white/95 backdrop-blur border-b border-[#F1E4E4]">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center shrink-0">
            <BrandLogo size="md" />
          </Link>
        </div>
      </header>

      <main className="flex-1 w-full max-w-md mx-auto px-4 sm:px-6 py-12 flex items-center justify-center">
        <section className="w-full bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-8 text-center space-y-5">
          <div className="flex justify-center">
            <GarudaMascot size="sm" pose="cheer" showBadge={false} />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl font-extrabold text-[#0F172A]">Akses dibatasi</h1>
            <p className="text-sm text-[#64748B] leading-relaxed">
              Akun atau profil ini sedang tidak aktif. Silakan hubungi tim bantuan Garuda Cerdas jika Anda memerlukan aktivasi kembali.
            </p>
          </div>

          <div className="flex flex-col gap-3 pt-2">
            <button
              type="button"
              onClick={handleLogout}
              className="tka-btn min-h-[48px] w-full px-6 py-3 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white font-extrabold text-sm cursor-pointer"
            >
              Keluar ke halaman masuk
            </button>
            <Link
              href="/tentang"
              className="text-sm font-bold text-[#64748B] hover:text-[#0F172A] underline"
            >
              Informasi bantuan
            </Link>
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
