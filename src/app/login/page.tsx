'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandMark } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { IconAlert } from '@/components/Icons';
import { labelRole } from '@/lib/formatters';

export default function LoginPage() {
  const { ready, currentUser, store, login, loginAsDemoUser } = useTKA();
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (ready && currentUser) {
      router.replace(currentUser.role === 'murid' ? '/lms' : '/cms');
    }
  }, [currentUser, ready, router]);

  const demoUsers = store.users.filter((u) => u.isDemoSeed && u.active);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Mohon isi alamat email dan kata sandi terlebih dahulu.');
      return;
    }
    const res = login(email, password);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    router.push(res.user.role === 'murid' ? '/lms' : '/cms');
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
    <div className="min-h-screen w-full flex flex-col bg-[#FAFAFB] text-[#111318]">
      <header className="w-full bg-white border-b border-[#E7E8EC] px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-extrabold text-[15px] tracking-tight text-[#111318]">TKA MOCKUP</span>
        </Link>
        <Link
          href="/register"
          className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-full text-sm font-bold text-[#111318] hover:bg-[#F4F5F7]"
        >
          Daftar Murid Baru
        </Link>
      </header>

      <main className="flex-1 w-full grid grid-cols-1 lg:grid-cols-12">
        {/* Left Form Column */}
        <section className="lg:col-span-6 bg-white px-6 sm:px-10 lg:px-14 py-10 sm:py-14 flex flex-col justify-center border-b lg:border-b-0 lg:border-r border-[#E7E8EC]">
          <div className="w-full max-w-lg mx-auto">
            <h1 className="text-3xl font-extrabold tracking-tight text-[#111318]">Masuk ke TKA Mockup</h1>
            <p className="text-sm text-[#525866] mt-1.5">
              Gunakan akun Super Admin, Guru Pembuat Soal, atau Murid yang terdaftar.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#FDEEEE] border border-[#F8D0D0] text-[#BA2525] px-4 py-3 text-sm"
              >
                <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label htmlFor="login-email" className="block text-xs font-bold text-[#111318] mb-1.5">
                  Alamat Email
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full min-h-[48px] px-4 py-2.5 text-sm rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white focus:border-[#111318] text-[#111318]"
                />
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-bold text-[#111318] mb-1.5">
                  Kata Sandi
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Masukkan kata sandi"
                  className="w-full min-h-[48px] px-4 py-2.5 text-sm rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white focus:border-[#111318] text-[#111318]"
                />
              </div>

              <button
                type="submit"
                className="tka-btn w-full min-h-[50px] rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm px-5 py-3 cursor-pointer"
              >
                Masuk ke Ruang Kerja
              </button>
            </form>

            <p className="mt-6 pt-5 border-t border-[#E7E8EC] text-xs text-[#525866]">
              Peserta didik baru?{' '}
              <Link href="/register" className="font-bold text-[#C2462A] underline">
                Buat akun murid dan pilih jenjang TKA
              </Link>
              .
            </p>
          </div>
        </section>

        {/* Right Full-Bleed Ambient Demo Switcher Column */}
        <aside className="lg:col-span-6 tka-ambient-banner px-6 sm:px-10 lg:px-14 py-10 sm:py-14 flex flex-col justify-center">
          <div className="w-full max-w-xl mx-auto space-y-5">
            <div>
              <h2 className="text-xl font-extrabold text-[#111318]">
                Akun Demo Stakeholder (Masuk 1 Klik)
              </h2>
              <p className="text-sm text-[#525866] mt-1">
                Klik tombol Masuk Langsung pada salah satu peran di bawah, atau gunakan email dan sandi tersebut di formulir sebelah kiri.
              </p>
            </div>

            <div className="space-y-3">
              {demoUsers.map((u) => (
                <div
                  key={u.id}
                  className="tka-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="text-sm font-extrabold text-[#111318]">{u.name}</p>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F4F5F7] text-[#111318]">
                        {labelRole(u.role)}
                      </span>
                    </div>
                    <p className="text-xs text-[#525866] tabular-nums-mono mt-1">
                      {u.email} | sandi: {u.password}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickLogin(u.id)}
                    className="tka-btn min-h-[44px] shrink-0 px-4 py-2 rounded-full text-xs font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
                  >
                    Masuk Langsung
                  </button>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  );
}
