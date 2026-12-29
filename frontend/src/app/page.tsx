'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandMark } from '@/components/AppShell';
import { GarudaMascot } from '@/components/GarudaMascot';
import { LottieBadge, type LottieAssetName } from '@/components/LottieBadge';
import { SchoolCharactersScene } from '@/components/SchoolCharactersScene';
import { useTKA } from '@/components/TKAProvider';
import { labelRole } from '@/lib/formatters';
import type { Jenjang } from '@/types/tka';

const CYCLE_STEPS: { step: string; title: string; sub: string; lottie: LottieAssetName }[] = [
  { step: '01', title: 'Daftar', sub: 'Akun + izin orang tua', lottie: 'writing-hand' },
  { step: '02', title: 'Try Out', sub: 'CBT berwaktu / voucher', lottie: 'laptop' },
  { step: '03', title: 'Hasil', sub: 'Skor & pembahasan', lottie: 'trophy' },
  { step: '04', title: 'Latihan AI', sub: 'Fokus subtopik lemah', lottie: 'direct-hit' },
  { step: '05', title: 'Profil', sub: 'Rekomendasi jurusan', lottie: 'rocket' },
];

export default function HomePage() {
  const { store, currentUser, loginAsDemoUser } = useTKA();
  const router = useRouter();

  const demoUsers = store.users.filter((u) => u.isDemoSeed && u.active);
  const publishedExamsCount = store.exams.filter((e) => e.status === 'published' && !e.isAdaptive).length;
  const totalQuestionsCount = store.questions.length;

  const enterAs = (userId: string) => {
    const user = loginAsDemoUser(userId);
    if (!user) return;
    router.push(user.role === 'murid' ? '/lms' : '/cms');
  };

  const goRegisterJenjang = (jenjang: Jenjang) => {
    router.push(`/register?jenjang=${jenjang}`);
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <div className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-extrabold text-[15px] tracking-tight text-[#0F172A]">
              GARUDACERDAS
            </span>
          </Link>

          <nav aria-label="Navigasi beranda" className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/tentang"
              className="hidden sm:inline-flex min-h-[42px] items-center px-3.5 py-2 rounded-full text-sm font-bold text-[#475569] hover:text-[#0F172A]"
            >
              Tentang Sistem
            </Link>
            {currentUser ? (
              <Link
                href={currentUser.role === 'murid' ? '/lms' : '/cms'}
                className="tka-btn min-h-[42px] inline-flex items-center px-5 py-2 rounded-full text-sm font-bold bg-[#B91C1C] text-white hover:bg-[#991B1B]"
              >
                Buka {labelRole(currentUser.role)}
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-full text-sm font-bold text-[#0F172A] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="tka-btn min-h-[42px] inline-flex items-center px-5 py-2 rounded-full text-sm font-bold bg-[#B91C1C] text-white hover:bg-[#991B1B]"
                >
                  Daftar Gratis
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 w-full">
        {/* Hero Section: Garuda Cerdas Mascot + Crisp Headline */}
        <section className="w-full tka-hero-surface border-b border-[#FEE2E2]">
          <div className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-12 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <div className="lg:col-span-7 space-y-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-xs font-bold text-[#B91C1C]">
                <span>Try Out TKA Online</span>
                <span aria-hidden="true">•</span>
                <span>SD • SMP • SMA</span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0F172A] leading-[1.12]">
                Siap TKA untuk{' '}
                <span className="text-[#B91C1C]">SD, SMP, dan SMA</span>
              </h1>

              <p className="text-base sm:text-lg text-[#475569] max-w-xl">
                Try out CBT, latihan adaptif AI, dan pemetaan jurusan dalam satu tempat.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/register"
                  className="tka-btn min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full text-sm font-bold bg-[#B91C1C] text-white hover:bg-[#991B1B] shadow-[0_6px_18px_rgba(185,28,28,0.22)]"
                >
                  <span>Mulai Daftar Siswa</span>
                </Link>
                <Link
                  href="/login"
                  className="tka-btn min-h-[48px] inline-flex items-center justify-center px-6 py-3 rounded-full text-sm font-bold bg-white border border-[#CBD5E1] text-[#0F172A] hover:border-[#B91C1C] hover:text-[#B91C1C]"
                >
                  Masuk Akun
                </Link>
              </div>

              {/* Compact Stats Pills */}
              <div className="pt-2 flex flex-wrap gap-3 text-xs font-bold">
                <div className="bg-white border border-[#E2E8F0] rounded-2xl px-4 py-2.5 flex items-center gap-2">
                  <span className="text-lg font-extrabold text-[#B91C1C] tabular-nums-mono">
                    {totalQuestionsCount}
                  </span>
                  <span className="text-[#475569]">Soal Aktif</span>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-2xl px-4 py-2.5 flex items-center gap-2">
                  <span className="text-lg font-extrabold text-[#D97706] tabular-nums-mono">
                    {publishedExamsCount}
                  </span>
                  <span className="text-[#475569]">Paket Try Out</span>
                </div>
                <div className="bg-white border border-[#E2E8F0] rounded-2xl px-4 py-2.5 flex items-center gap-2">
                  <span className="text-lg font-extrabold text-[#0F766E] tabular-nums-mono">
                    Rp20rb
                  </span>
                  <span className="text-[#475569]">Mulai / Tes</span>
                </div>
              </div>
            </div>

            {/* Right Visual Stage: Animated Garuda Mascot + Compact Quick Demo */}
            <div className="lg:col-span-5 flex flex-col items-center gap-5">
              <GarudaMascot size="lg" />

              <aside className="w-full tka-panel-float p-4 sm:p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                    Akses Cepat
                  </h2>
                  <span className="text-[11px] font-semibold text-[#64748B]">Pilih Peran</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {demoUsers.map((user) => (
                    <button
                      key={user.id}
                      type="button"
                      onClick={() => enterAs(user.id)}
                      className="text-left rounded-xl bg-[#F8FAFC] hover:bg-[#FEF2F2] border border-[#E2E8F0] hover:border-[#FCA5A5] px-3 py-2.5 transition-all cursor-pointer group"
                    >
                      <p className="text-xs font-extrabold text-[#0F172A] group-hover:text-[#B91C1C] truncate">
                        {user.name.replace(/\(.*?\)/g, '').trim()}
                      </p>
                      <p className="text-[11px] font-semibold text-[#64748B] truncate">
                        {user.id === 'user-siswa-2' ? 'Murid Baru' : labelRole(user.role)}
                      </p>
                    </button>
                  ))}
                </div>
              </aside>
            </div>
          </div>
        </section>

        {/* Animated School Characters by Jenjang */}
        <section className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-12 py-10 space-y-5">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                Pilih Jenjang Sekolahmu
              </h2>
              <p className="text-sm text-[#475569] mt-0.5">
                Klik karakter untuk langsung daftar sesuai jenjang.
              </p>
            </div>
          </div>

          <SchoolCharactersScene onSelectJenjang={goRegisterJenjang} />
        </section>

        {/* 5-Step Animated Learning Cycle (from Proposal Page 4) */}
        <section className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-12 pb-12 space-y-5">
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
            Alur Belajar Garuda Cerdas
          </h2>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
            {CYCLE_STEPS.map((item) => (
              <div
                key={item.step}
                className="tka-card tka-card-interactive p-4 flex flex-col items-center text-center gap-2"
              >
                <span className="text-[10px] font-extrabold tabular-nums-mono px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C]">
                  {item.step}
                </span>
                <LottieBadge name={item.lottie} className="w-12 h-12" />
                <p className="text-sm font-extrabold text-[#0F172A]">{item.title}</p>
                <p className="text-xs text-[#64748B]">{item.sub}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="w-full bg-white border-t border-[#E2E8F0] py-4 px-5 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
          <p className="font-semibold text-[#0F172A]">GARUDACERDAS • garudacerdas.id</p>
          <div className="flex items-center gap-4">
            <Link href="/tentang" className="font-bold text-[#475569] hover:text-[#0F172A]">
              Tentang Sistem
            </Link>
            <Link href="/login" className="font-bold text-[#0F172A] hover:text-[#B91C1C]">
              Masuk
            </Link>
            <Link href="/register" className="font-bold text-[#B91C1C] hover:underline">
              Daftar Siswa
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
