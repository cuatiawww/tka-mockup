'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { GarudaMascot } from '@/components/GarudaMascot';
import { LottieBadge } from '@/components/LottieBadge';
import { useTKA } from '@/components/TKAProvider';
import { IconAlert, IconShield } from '@/components/Icons';

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function LoginPage() {
  const { ready, currentUser, authContext, loginWithBackend } = useTKA();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) return;
    if (authContext?.next_route) {
      router.replace(authContext.next_route);
      return;
    }
    if (currentUser) {
      router.replace(currentUser.role === 'murid' ? '/lms' : '/cms');
    }
  }, [authContext, currentUser, ready, router]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Masukkan email dan kata sandi terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await loginWithBackend(email.trim(), password, rememberMe);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(res.nextRoute || (res.user.role === 'murid' ? '/lms' : '/cms'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-gradient-to-b from-[#FFF6F6] via-[#FFFBFB] to-white text-[#0F172A] overflow-x-hidden">
      <header className="w-full bg-white/95 backdrop-blur border-b border-[#F1E4E4] sticky top-0 z-40">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center shrink-0">
            <BrandLogo size="md" />
          </Link>

          <div className="flex items-center gap-4 sm:gap-6 shrink-0">
            <Link
              href="/tentang"
              className="hidden sm:inline-flex text-xs sm:text-sm font-semibold text-[#475569] hover:text-[#B91C1C] whitespace-nowrap"
            >
              Tentang Sistem
            </Link>
            <div className="text-xs sm:text-sm text-[#64748B] flex items-center gap-1.5 whitespace-nowrap">
              <span className="hidden sm:inline">Belum punya akun?</span>
              <Link href="/register" className="font-extrabold text-[#B91C1C] hover:underline">
                Daftar gratis
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-10 sm:py-14 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          {/* Left Animated Garuda Mascot — Open on Canvas (GC-02 Mockup 13) */}
          <aside className="order-2 lg:order-1 lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-left space-y-5 px-2">
            <div className="relative self-center">
              <GarudaMascot size="lg" pose="welcome" />
              <div className="absolute -bottom-1 -right-2">
                <LottieBadge name="books" className="w-11 h-11" />
              </div>
            </div>

            <div className="space-y-2 max-w-sm">
              <h2 className="text-2xl font-extrabold text-[#0F172A] leading-snug">
                Satu pintu masuk untuk semua peran
              </h2>
              <p className="text-sm text-[#64748B] leading-relaxed">
                Masuk dengan email akun siswa, orang tua/wali, guru, atau admin. Sistem akan otomatis mengarahkan ke ruang belajar atau panel Anda.
              </p>
            </div>
          </aside>

          {/* Right Clean Login Surface (GC-02 Mockup 13) */}
          <section className="order-1 lg:order-2 lg:col-span-7 bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-6 sm:p-10">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Masuk ke Garuda Cerdas
            </h1>
            <p className="text-sm text-[#64748B] mt-1">Selamat datang kembali!</p>

            {error && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#FEF2F2] text-[#B91C1C] px-4 py-3 text-sm font-medium"
              >
                <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="login-email" className="block text-xs font-bold text-[#334155] mb-1.5">
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Masukkan email"
                  className="w-full min-h-[48px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C] text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-bold text-[#334155] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full min-h-[48px] pl-4 pr-11 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C] text-[#0F172A]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label="Tampilkan atau sembunyikan password"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    <EyeIcon visible={showPw} />
                  </button>
                </div>
              </div>

              {/* Ingat saya (unchecked by default) + Lupa password? */}
              <div className="flex items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-sm text-[#334155] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 accent-[#B91C1C] rounded"
                  />
                  <span>Ingat saya</span>
                </label>
                <Link
                  href="/auth/forgot-password"
                  className="text-sm font-bold text-[#B91C1C] hover:underline"
                >
                  Lupa password?
                </Link>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="tka-btn w-full min-h-[48px] rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white font-extrabold text-sm px-5 py-3 cursor-pointer shadow-sm mt-2"
              >
                {submitting ? 'Memproses...' : 'Masuk'}
              </button>
            </form>

            <p className="mt-6 pt-5 border-t border-[#F1F5F9] text-center text-sm text-[#64748B]">
              Belum punya akun?{' '}
              <Link href="/register" className="font-extrabold text-[#B91C1C] hover:underline">
                Daftar gratis
              </Link>
            </p>
          </section>
        </div>
      </main>

      <footer className="w-full py-5 px-5 text-center text-xs text-[#94A3B8] flex items-center justify-center gap-2">
        <IconShield className="w-3.5 h-3.5 text-[#94A3B8]" />
        <span>© 2026 Garuda Cerdas • Platform Try Out TKA Indonesia</span>
      </footer>
    </div>
  );
}
