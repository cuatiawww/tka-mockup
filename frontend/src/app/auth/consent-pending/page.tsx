'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BRAND_ASSETS, BrandLogo } from '@/components/BrandLogo';
import { LottieBadge } from '@/components/LottieBadge';
import { useTKA } from '@/components/TKAProvider';
import { IconCheck, IconClock, IconShield } from '@/components/Icons';
import { loadAuthToken } from '@/lib/api';
import { resendGuardianInvite } from '@/lib/registration-api';

export default function ConsentPendingPage() {
  const { authContext, logout } = useTKA();
  const router = useRouter();
  const [cooldown, setCooldown] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [invitePath, setInvitePath] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const studentId = authContext?.active_student?.id;
  const guardianEmail = authContext?.guardian_email || '';

  const handleResend = async () => {
    if (cooldown > 0 || !studentId || !guardianEmail) return;
    const res = await resendGuardianInvite(studentId, guardianEmail, loadAuthToken());
    setNotice(res.message);
    if (res.dev_preview?.guardian_invite_token) {
      setInvitePath(
        `/register/guardian-invite?token=${encodeURIComponent(res.dev_preview.guardian_invite_token)}`
      );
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
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={BRAND_ASSETS.characterSMP}
              alt="Menunggu persetujuan orang tua"
              className="w-24 h-28 object-contain gc-float"
            />
            <LottieBadge name="lightbulb" className="w-11 h-11" />
          </div>

          <div className="space-y-2">
            <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#B45309]">
              <IconClock className="w-3.5 h-3.5" /> Menunggu Persetujuan Orang Tua
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
              Profil belum aktif
            </h1>
            <p className="text-sm text-[#64748B] leading-relaxed">
              Orang tua atau wali perlu menyetujui pendaftaran terlebih dahulu sebelum layanan try out dibuka.
            </p>
          </div>

          {guardianEmail && (
            <p className="text-sm font-extrabold text-[#0F172A] py-2 px-5 rounded-full bg-[#F8FAFC] inline-block">
              {guardianEmail}
            </p>
          )}

          {notice && (
            <div className="rounded-2xl bg-[#ECFDF5] text-[#0F766E] px-4 py-3 text-xs font-bold flex items-center justify-center gap-2">
              <IconCheck className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <div className="flex flex-col gap-3 pt-2">
            {invitePath && (
              <Link
                href={invitePath}
                className="tka-btn min-h-[46px] w-full inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white font-extrabold text-sm"
              >
                Buka Konfirmasi Orang Tua →
              </Link>
            )}

            {studentId && guardianEmail && (
              <button
                type="button"
                disabled={cooldown > 0}
                onClick={handleResend}
                className="tka-btn min-h-[48px] w-full px-6 py-3 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-50 text-white font-extrabold text-sm cursor-pointer"
              >
                {cooldown > 0 ? `Kirim ulang undangan (${cooldown} dtk)` : 'Kirim ulang undangan'}
              </button>
            )}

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
