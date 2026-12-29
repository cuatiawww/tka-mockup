'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandMark } from '@/components/AppShell';
import { GarudaMascot } from '@/components/GarudaMascot';
import { useTKA } from '@/components/TKAProvider';
import { IconAlert } from '@/components/Icons';
import { labelRole } from '@/lib/formatters';

export default function LoginPage() {
  const { ready, currentUser, store, loginWithBackend, loginAsDemoUser } = useTKA();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && currentUser) {
      router.replace(currentUser.role === 'murid' ? '/lms' : '/cms');
    }
  }, [currentUser, ready, router]);

  const demoUsers = store.users.filter((u) => u.isDemoSeed && u.active);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Isi email dan kata sandi terlebih dahulu.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await loginWithBackend(email, password);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      router.push(res.user.role === 'murid' ? '/lms' : '/cms');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickLogin = (userId: string) => {
    setError(null);
    const user = loginAsDemoUser(userId);
    if (!user) {
      setError('Akun demo tidak tersedia.');
      return;
    }
    router.push(user.role === 'murid' ? '/lms' : '/cms');
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="w-full bg-white border-b border-[#E2E8F0] px-5 sm:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-extrabold text-[15px] tracking-tight text-[#0F172A]">
            GARUDACERDAS
          </span>
        </Link>
        <Link
          href="/register"
          className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-full text-sm font-bold text-[#B91C1C] hover:bg-[#FEF2F2]"
        >
          Daftar Siswa
        </Link>
      </header>

      <main className="flex-1 w-full grid grid-cols-1 lg:grid-cols-12">
        {/* Left Clean Login Form */}
        <section className="lg:col-span-6 bg-white px-6 sm:px-10 lg:px-14 py-10 flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-[#E2E8F0]">
          <div className="w-full max-w-md mx-auto">
            <h1 className="text-3xl font-extrabold tracking-tight text-[#0F172A]">Masuk</h1>
            <p className="text-sm text-[#64748B] mt-1">
              Lanjutkan try out dan latihan adaptifmu.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] px-4 py-3 text-sm"
              >
                <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="login-email" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full min-h-[48px] px-4 py-2.5 text-sm rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C] text-[#0F172A]"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Kata Sandi
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full min-h-[48px] px-4 py-2.5 text-sm rounded-2xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C] text-[#0F172A]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="tka-btn w-full min-h-[50px] rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white font-bold text-sm px-5 py-3 cursor-pointer"
              >
                {submitting ? 'Memproses...' : 'Masuk'}
              </button>
            </form>

            <p className="mt-6 pt-5 border-t border-[#E2E8F0] text-xs text-[#64748B]">
              Belum punya akun?{' '}
              <Link href="/register" className="font-bold text-[#B91C1C] hover:underline">
                Daftar siswa baru
              </Link>
            </p>
          </div>
        </section>

        {/* Right Mascot + Compact Demo Switcher */}
        <aside className="lg:col-span-6 tka-ambient-banner px-6 sm:px-10 lg:px-14 py-10 flex flex-col justify-center items-center">
          <div className="w-full max-w-lg space-y-6">
            <div className="flex flex-col items-center text-center">
              <GarudaMascot size="md" />
              <h2 className="text-lg font-extrabold text-[#0F172A] mt-2">
                Akses Demo Cepat
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {demoUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleQuickLogin(u.id)}
                  className="tka-card tka-card-interactive p-4 text-left flex flex-col justify-between gap-2 cursor-pointer"
                >
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C]">
                      {u.id === 'user-siswa-2' ? 'Murid Baru' : labelRole(u.role)}
                    </span>
                    <p className="text-sm font-extrabold text-[#0F172A] mt-2 truncate">
                      {u.name.replace(/\(.*?\)/g, '').trim()}
                    </p>
                  </div>
                  <p className="text-[11px] text-[#64748B] tabular-nums-mono truncate">
                    {u.email}
                  </p>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
