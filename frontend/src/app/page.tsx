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
  const { store, currentUser } = useTKA();
  const router = useRouter();

  const publishedExamsCount = store.exams.filter((e) => e.status === 'published' && !e.isAdaptive).length;
  const totalQuestionsCount = store.questions.length;

  const goRegisterJenjang = (jenjang: Jenjang) => {
    router.push(`/register?jenjang=${jenjang}`);
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F8FAFC] text-[#0F172A] overflow-x-hidden">
      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <div className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <BrandMark />
            <span className="font-extrabold text-[15px] tracking-tight text-[#0F172A]">
              GARUDACERDAS
            </span>
          </Link>

          <nav aria-label="Navigasi beranda" className="flex items-center gap-2 sm:gap-3 shrink-0">
            <Link
              href="/tentang"
              className="hidden sm:inline-flex min-h-[42px] items-center px-3.5 py-2 rounded-full text-sm font-bold text-[#475569] hover:text-[#0F172A] whitespace-nowrap"
            >
              Tentang Sistem
            </Link>
            {currentUser ? (
              <Link
                href={currentUser.role === 'murid' ? '/lms' : '/cms'}
                className="tka-btn min-h-[42px] inline-flex items-center px-5 py-2 rounded-full text-sm font-bold bg-[#B91C1C] text-white hover:bg-[#991B1B] whitespace-nowrap"
              >
                Buka {labelRole(currentUser.role)}
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-full text-sm font-bold text-[#0F172A] hover:bg-[#FEF2F2] hover:text-[#B91C1C] whitespace-nowrap"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="tka-btn min-h-[42px] inline-flex items-center px-5 py-2 rounded-full text-sm font-bold bg-[#B91C1C] text-white hover:bg-[#991B1B] whitespace-nowrap"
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
          <div className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-12 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-7 space-y-5">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                Try Out TKA Online • SD • SMP • SMA
              </p>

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
                  className="tka-btn min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full text-sm font-extrabold bg-[#B91C1C] text-white hover:bg-[#991B1B] shadow-[0_6px_18px_rgba(185,28,28,0.22)]"
                >
                  <span>Mulai Daftar Siswa</span>
                </Link>
                <Link
                  href="/login"
                  className="tka-btn min-h-[48px] inline-flex items-center justify-center px-7 py-3 rounded-full text-sm font-extrabold bg-white border border-[#CBD5E1] text-[#0F172A] hover:border-[#B91C1C] hover:text-[#B91C1C]"
                >
                  Masuk Akun
                </Link>
              </div>

              {/* Clean Stats Row */}
              <div className="pt-3 flex flex-wrap gap-6 sm:gap-8 text-xs font-bold">
                <div>
                  <span className="block text-2xl font-extrabold text-[#B91C1C] tabular-nums-mono">
                    {totalQuestionsCount}+
                  </span>
                  <span className="text-[#64748B]">Butir Soal Aktif</span>
                </div>
                <div>
                  <span className="block text-2xl font-extrabold text-[#D97706] tabular-nums-mono">
                    {publishedExamsCount}
                  </span>
                  <span className="text-[#64748B]">Paket Try Out</span>
                </div>
                <div>
                  <span className="block text-2xl font-extrabold text-[#0F766E] tabular-nums-mono">
                    SD–SMA
                  </span>
                  <span className="text-[#64748B]">Kurasi Berjenjang</span>
                </div>
              </div>
            </div>

            {/* Right Visual Stage: Clean Animated Garuda Mascot directly on canvas */}
            <div className="lg:col-span-5 flex flex-col items-center text-center gap-4">
              <GarudaMascot size="lg" />
              <div className="space-y-1 max-w-sm">
                <p className="text-base font-extrabold text-[#0F172A]">
                  Belajar terarah bersama Garuda Cerdas
                </p>
                <p className="text-xs sm:text-sm text-[#64748B]">
                  Masuk dengan akun terdaftar atau buat akun baru untuk memulai simulasi TKA sesuai jenjangmu.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Animated School Characters by Jenjang */}
        <section className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-12 py-10 space-y-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
              Pilih Jenjang Sekolahmu
            </h2>
            <p className="text-sm text-[#475569] mt-0.5">
              Klik karakter untuk langsung daftar sesuai jenjang.
            </p>
          </div>

          <SchoolCharactersScene onSelectJenjang={goRegisterJenjang} />
        </section>

        {/* 5-Step Animated Learning Cycle */}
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
          <p className="font-semibold text-[#0F172A]">© 2026 Garuda Cerdas • garudacerdas.id</p>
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
