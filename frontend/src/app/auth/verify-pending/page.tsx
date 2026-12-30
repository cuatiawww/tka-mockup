'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { GarudaMascot } from '@/components/GarudaMascot';
import { LottieBadge } from '@/components/LottieBadge';
import { useTKA } from '@/components/TKAProvider';
import { IconCheck, IconShield } from '@/components/Icons';
import { apiResendVerificationFromSession } from '@/lib/api';

export default function VerifyPendingPage() {
  const { authContext, currentUser, logout } = useTKA();
  const router = useRouter();
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [verifyPath, setVerifyPath] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const email = authContext?.actor.email || currentUser?.email || '';

  const handleResend = async () => {
    if (cooldown > 0) return;
    const res = await apiResendVerificationFromSession(email || undefined);
    if (res.kind === 'ok') {
      setNotice('Tautan verifikasi baru telah dikirim ke email Anda. Cek kotak masuk.');
      if (res.data.dev_preview?.verify_token) {
        setVerifyPath(`/register/verify?token=${encodeURIComponent(res.data.dev_preview.verify_token)}`);
      }
    } else {
      setNotice('Permintaan kirim ulang diproses. Cek kotak masuk email Anda.');
    }
    setCooldown(30);
  };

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
          <button
            type="button"
            onClick={handleLogout}
            className="text-xs sm:text-sm font-extrabold text-[#B91C1C] hover:underline cursor-pointer"
          >
            Keluar
          </button>
        </div>
      </header>

      <main className="flex-1 w-full max-w-md mx-auto px-4 sm:px-6 py-12 flex items-center justify-center">
        <section className="w-full bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-8 text-center space-y-5">
          <div className="flex justify-center items-center gap-2">
            <GarudaMascot size="md" pose="reading" showBadge={false} />
            <LottieBadge name="sparkles" className="w-10 h-10" />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
              Akun belum dapat diakses
            </h1>
            <p className="text-sm text-[#64748B]">
              Verifikasi email Anda terlebih dahulu sebelum masuk ke layanan belajar.
            </p>
          </div>

          {email && (
            <p className="text-sm font-extrabold text-[#0F172A] py-2 px-5 rounded-full bg-[#F8FAFC] inline-block">
              {email}
            </p>
          )}

          {notice && (
            <div className="rounded-2xl bg-[#ECFDF5] text-[#0F766E] px-4 py-3 text-xs font-bold flex items-center justify-center gap-2">
              <IconCheck className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <div className="flex flex-col gap-3 pt-2">
            {verifyPath && (
              <Link
                href={verifyPath}
                className="tka-btn min-h-[46px] w-full inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white font-extrabold text-sm"
              >
                Lanjutkan Verifikasi Email →
              </Link>
            )}

            <button
              type="button"
              disabled={cooldown > 0}
              onClick={handleResend}
              className="tka-btn min-h-[48px] w-full px-6 py-3 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-50 text-white font-extrabold text-sm cursor-pointer"
            >
              {cooldown > 0 ? `Kirim ulang email (${cooldown} dtk)` : 'Kirim ulang email'}
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="text-sm font-bold text-[#64748B] hover:text-[#0F172A] underline pt-1 cursor-pointer"
            >
              Keluar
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
