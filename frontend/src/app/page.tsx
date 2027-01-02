'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AnimatedBrandIcon,
  BRAND_ASSETS,
  BRAND_LEVEL_ICONS,
  BrandLogo,
  MASCOT_POSES,
  type AnimatedBrandIconName,
} from '@/components/BrandLogo';
import {
  IconArrowRight,
  IconCheck,
  IconChevronDown,
  IconClock,
  IconClose,
  IconLayers,
} from '@/components/Icons';
import { ModalPortal } from '@/components/ModalPortal';
import { useTKA } from '@/components/TKAProvider';
import {
  apiGetPublicPackages,
  apiRecordFunnelEvent,
  type PublicPackageDTO,
} from '@/lib/api';

type LevelFilter = 'ALL' | 'SD' | 'SMP' | 'SMA';

const DEFAULT_PACKAGES: PublicPackageDTO[] = [
  {
    id: 'exam-sd-1',
    slug: 'try-out-tka-sd-paket-pengenalan',
    level_code: 'SD',
    level_label: 'SD / MI',
    name: 'Try Out TKA SD — Literasi & Numerasi',
    short_description:
      'Simulasi TKA tingkat Sekolah Dasar untuk mengenali kemampuan literasi dan numerasi anak bersama pendampingan orang tua.',
    subjects: ['Matematika SD', 'Bahasa Indonesia SD'],
    question_count: 20,
    duration_minutes: 45,
    price_idr: 20000,
    price_unit: 'tes',
    price_note: '2 mata pelajaran wajib SD • Pendaftaran melalui orang tua/wali',
    requires_guardian_registration: true,
    status: 'PUBLISHED',
  },
  {
    id: 'exam-smp-1',
    slug: 'try-out-tka-smp-literasi-numerasi',
    level_code: 'SMP',
    level_label: 'SMP / MTs',
    name: 'Try Out TKA SMP — Literasi & Numerasi',
    short_description:
      'Latihan TKA berwaktu untuk siswa SMP guna memetakan kesiapan materi inti dan arah lanjut ke SMA/SMK.',
    subjects: ['Matematika SMP', 'Bahasa Indonesia SMP'],
    question_count: 30,
    duration_minutes: 60,
    price_idr: 20000,
    price_unit: 'tes',
    price_note: '2 mata pelajaran wajib SMP • Dilengkapi pembahasan per soal',
    requires_guardian_registration: false,
    status: 'PUBLISHED',
  },
  {
    id: 'exam-sma-1',
    slug: 'try-out-tka-sma-paket-diagnostik',
    level_code: 'SMA',
    level_label: 'SMA / SMK',
    name: 'Try Out TKA SMA/SMK — Mapel Wajib & Pilihan',
    short_description:
      'Simulasi TKA komprehensif mencakup 3 mata pelajaran wajib dan mata pelajaran pilihan dengan skor per kompetensi serta pembahasan.',
    subjects: ['Matematika Wajib', 'Bahasa Indonesia', 'Bahasa Inggris', 'Mapel Pilihan'],
    question_count: 40,
    duration_minutes: 90,
    price_idr: 25000,
    price_unit: 'tes',
    price_note: '3 mapel wajib + 2 pilihan • Skor per kompetensi & pembahasan',
    requires_guardian_registration: false,
    status: 'PUBLISHED',
  },
];

const LEVEL_CARDS: Array<{
  code: 'SD' | 'SMP' | 'SMA';
  title: string;
  description: string;
  helper: string;
  asset: string;
  registerJenjang: string;
  accentBg: string;
}> = [
    {
      code: 'SD',
      title: 'SD',
      description: 'Try out TKA tingkat Sekolah Dasar.',
      helper: 'Didaftarkan & didampingi orang tua',
      asset: BRAND_ASSETS.characterSD,
      registerJenjang: 'SD',
      accentBg: 'from-[#FFF5F5] to-white',
    },
    {
      code: 'SMP',
      title: 'SMP',
      description: 'Try out TKA tingkat Sekolah Menengah Pertama.',
      helper: 'Pemetaan literasi & numerasi SMP',
      asset: BRAND_ASSETS.characterSMP,
      registerJenjang: 'SMP',
      accentBg: 'from-[#FFF8F6] to-white',
    },
    {
      code: 'SMA',
      title: 'SMA / SMK',
      description: 'Try out TKA tingkat Sekolah Menengah Atas & Kejuruan.',
      helper: 'Mapel wajib & pilihan terukur',
      asset: BRAND_ASSETS.characterSMA,
      registerJenjang: 'SMA_SMK',
      accentBg: 'from-[#FFF7F5] to-white',
    },
  ];

const HOW_IT_WORKS_STEPS: Array<{
  num: string;
  title: string;
  desc: string;
  icon: AnimatedBrandIconName;
}> = [
    {
      num: '1',
      title: 'Daftar gratis',
      desc: 'Buat akun Garuda Cerdas tanpa biaya.',
      icon: 'daftarGratis',
    },
    {
      num: '2',
      title: 'Pilih paket',
      desc: 'Tentukan jenjang dan paket try out.',
      icon: 'pilihPaket',
    },
    {
      num: '3',
      title: 'Bayar / pakai voucher',
      desc: 'Lakukan pembayaran atau gunakan voucher saat checkout.',
      icon: 'bayarVoucher',
    },
    {
      num: '4',
      title: 'Kerjakan try out',
      desc: 'Ikuti tes berwaktu sesuai paket yang dipilih.',
      icon: 'kerjakanTryout',
    },
    {
      num: '5',
      title: 'Lihat hasil',
      desc: 'Cek skor, pembahasan, dan lanjutkan latihan.',
      icon: 'lihatHasil',
    },
  ];

const FAQ_ITEMS: Array<{ q: string; a: string }> = [
  {
    q: 'Apakah mendaftar di Garuda Cerdas gratis?',
    a: 'Ya, pendaftaran akun di Garuda Cerdas sepenuhnya gratis tanpa biaya. Kamu bebas melihat katalog paket terlebih dahulu, dan hanya perlu melakukan pembayaran atau menggunakan voucher saat memilih paket try out.',
  },
  {
    q: 'Siapa yang mendaftarkan akun untuk siswa SD?',
    a: 'Untuk jenjang SD, akun dibuat dan dikelola melalui orang tua/wali terlebih dahulu. Anak tidak memerlukan email atau kata sandi sendiri, dan orang tua dapat mendampingi satu atau beberapa profil anak dari satu akun.',
  },
  {
    q: 'Bagaimana cara menggunakan voucher try out?',
    a: 'Jika kamu memiliki kode voucher dari sekolah mitra atau program resmi Garuda Cerdas, masukkan kode tersebut saat checkout paket. Potongan berlaku sesuai kuota dan masa aktif voucher.',
  },
  {
    q: 'Kapan hasil try out dan pembahasan tampil?',
    a: 'Segera setelah kamu menyelesaikan seluruh soal dan mengirim jawaban try out, skor akhir, rincian kompetensi, serta pembahasan soal langsung tersedia di halaman Riwayat & Hasil.',
  },
];

function formatIDR(amount: number): string {
  return `Rp${amount.toLocaleString('id-ID')}`;
}

export default function HomePage() {
  const { currentUser, authContext } = useTKA();
  const router = useRouter();

  const [packages, setPackages] = useState<PublicPackageDTO[]>(DEFAULT_PACKAGES);
  const [selectedLevel, setSelectedLevel] = useState<LevelFilter>('ALL');
  const [detailPkg, setDetailPkg] = useState<PublicPackageDTO | null>(null);
  const [openFaqIndex, setOpenFaqIndex] = useState<number>(0);

  useEffect(() => {
    let active = true;
    apiGetPublicPackages().then((res) => {
      if (active && res.kind === 'ok' && Array.isArray(res.data) && res.data.length > 0) {
        setPackages(res.data);
      }
    });
    void apiRecordFunnelEvent({ event_name: 'landing_view' });
    return () => {
      active = false;
    };
  }, []);

  const filteredPackages = useMemo(() => {
    if (selectedLevel === 'ALL') return packages;
    return packages.filter((p) => p.level_code === selectedLevel);
  }, [packages, selectedLevel]);

  const dashboardRoute = useMemo(() => {
    if (authContext?.roles.includes('GUARDIAN') && !authContext.active_student) {
      return '/guardian/dashboard';
    }
    if (!currentUser) return '/login';
    return currentUser.role === 'murid' ? '/lms' : '/cms';
  }, [authContext, currentUser]);

  const handleChooseLevel = (code: 'SD' | 'SMP' | 'SMA') => {
    setSelectedLevel(code);
    void apiRecordFunnelEvent({ event_name: 'level_selected', level_code: code });
    const el = document.getElementById('paket-try-out');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleOpenPackage = (pkg: PublicPackageDTO) => {
    setDetailPkg(pkg);
    void apiRecordFunnelEvent({
      event_name: 'package_viewed',
      level_code: pkg.level_code,
      package_slug: pkg.slug,
    });
  };

  const handleContinueFromPackage = (pkg: PublicPackageDTO) => {
    void apiRecordFunnelEvent({
      event_name: 'package_selected',
      level_code: pkg.level_code,
      package_slug: pkg.slug,
    });
    const jenjangParam = pkg.level_code === 'SMA' ? 'SMA_SMK' : pkg.level_code;
    if (currentUser?.role === 'murid') {
      router.push(`/lms/paket?jenjang=${jenjangParam}&package=${encodeURIComponent(pkg.slug)}`);
    } else {
      router.push(`/register?jenjang=${jenjangParam}&package=${encodeURIComponent(pkg.slug)}`);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#FFFBFB] text-[#172033] overflow-x-hidden">
      {/* Sticky Minimal Header */}
      <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-[#F1E4E4]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center shrink-0">
            <BrandLogo size="md" />
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-7 text-sm font-bold text-[#334155]"
          >
            <a href="#cara-kerja" className="hover:text-[#C41920] transition-colors whitespace-nowrap">
              Cara Kerja
            </a>
            <a href="#paket-try-out" className="hover:text-[#C41920] transition-colors whitespace-nowrap">
              Paket Try Out
            </a>
            <a href="#faq" className="hover:text-[#C41920] transition-colors whitespace-nowrap">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {currentUser ? (
              <Link
                href={dashboardRoute}
                className="tka-btn min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full text-sm font-extrabold bg-[#C41920] text-white hover:bg-[#94151A] whitespace-nowrap shadow-[0_6px_16px_rgba(196,25,32,0.22)]"
              >
                <span>Buka Dashboard</span>
                <IconArrowRight className="w-4 h-4" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="min-h-[42px] inline-flex items-center px-3.5 sm:px-4 py-2 rounded-full text-sm font-bold text-[#172033] hover:bg-[#FFF5F5] hover:text-[#C41920] whitespace-nowrap"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  onClick={() => void apiRecordFunnelEvent({ event_name: 'cta_register_clicked' })}
                  className="tka-btn min-h-[42px] inline-flex items-center px-4 sm:px-5 py-2 rounded-full text-sm font-extrabold bg-[#C41920] text-white hover:bg-[#94151A] whitespace-nowrap shadow-[0_6px_16px_rgba(196,25,32,0.22)]"
                >
                  Daftar Gratis
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full">
        {/* ============================================================
            SECTION 1: HERO (Optimized WebP Background + Priority Hero Art)
           ============================================================ */}
        <section className="relative w-full border-b border-[#F8E2E2] overflow-hidden bg-[#FFF9F8]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={BRAND_ASSETS.heroBackground}
            alt=""
            aria-hidden="true"
            width={1600}
            height={900}
            loading="eager"
            fetchPriority="high"
            decoding="sync"
            className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-right"
          />
          <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            {/* Left Copy & CTA (HTML text, always crisp & responsive) */}
            <div className="lg:col-span-6 space-y-5 text-left">
              <h1 className="text-4xl sm:text-5xl lg:text-[54px] font-extrabold tracking-tight leading-[1.08] text-[#172033]">
                Siap TKA,
                <span className="block text-[#C41920] mt-1">Lebih Percaya Diri.</span>
              </h1>

              <p className="text-base sm:text-lg text-[#475569] leading-relaxed max-w-lg">
                Try out TKA untuk SD, SMP, dan SMA/SMK. Kenali kemampuanmu, pahami hasil per
                kompetensi, dan belajar lebih terarah.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/register"
                  onClick={() => void apiRecordFunnelEvent({ event_name: 'cta_register_clicked' })}
                  className="tka-btn min-h-[48px] inline-flex items-center justify-center gap-2 px-7 py-3 rounded-2xl text-sm sm:text-base font-extrabold bg-[#C41920] text-white hover:bg-[#94151A] shadow-[0_10px_24px_rgba(196,25,32,0.24)]"
                >
                  <span>Daftar Gratis</span>
                  <IconArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#paket-try-out"
                  onClick={() => void apiRecordFunnelEvent({ event_name: 'cta_packages_clicked' })}
                  className="tka-btn min-h-[48px] inline-flex items-center justify-center px-7 py-3 rounded-2xl text-sm sm:text-base font-extrabold bg-white border-2 border-[#C41920]/80 text-[#172033] hover:bg-[#FFF5F5] hover:text-[#C41920]"
                >
                  Lihat Paket
                </a>
              </div>

              <p className="text-xs sm:text-sm font-medium text-[#64748B]">
                Daftar tanpa biaya. Pilih paket sesuai kebutuhan.
              </p>
            </div>

            {/* Right Official 3-Jenjang Student Illustration */}
            <div className="lg:col-span-6 flex items-center justify-center lg:justify-end">
              <div className="relative w-full max-w-[520px] aspect-[1040/693]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={BRAND_ASSETS.heroStudents}
                  alt="Siswa SD, SMP, dan SMA Garuda Cerdas siap mengikuti try out TKA"
                  width={1040}
                  height={693}
                  loading="eager"
                  fetchPriority="high"
                  decoding="sync"
                  className="w-full h-full object-contain drop-shadow-[0_18px_32px_rgba(23,32,51,0.12)] gc-float select-none"
                />
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            SECTION 2: PILIH JENJANGMU (SD / SMP / SMA Official Characters)
           ============================================================ */}
        <section className="max-w-6xl mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172033]">
                Pilih jenjangmu
              </h2>
              <p className="text-sm sm:text-base text-[#64748B] mt-1">
                Materi try out dan alur pendaftaran disesuaikan untuk setiap tingkat sekolah.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {LEVEL_CARDS.map((item) => {
              const isSelected = selectedLevel === item.code;
              return (
                <article
                  key={item.code}
                  className={`group rounded-3xl bg-gradient-to-br ${item.accentBg} border transition-all duration-200 p-5 sm:p-6 flex items-center gap-4 shadow-[0_8px_28px_rgba(23,32,51,0.04)] hover:shadow-[0_14px_34px_rgba(196,25,32,0.1)] hover:-translate-y-0.5 ${isSelected ? 'border-[#C41920] ring-2 ring-[#C41920]/15' : 'border-[#F1E4E4]'
                    }`}
                >
                  <div className="w-24 sm:w-28 h-32 shrink-0 flex items-end justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.asset}
                      alt={`Karakter siswa ${item.title}`}
                      width={373}
                      height={560}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2">
                    <h3 className="text-2xl font-extrabold text-[#172033] leading-none">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#475569] leading-snug">
                      {item.description}
                    </p>
                    <p className="text-[11px] font-semibold text-[#94151A]">{item.helper}</p>
                    <div className="pt-1 flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleChooseLevel(item.code)}
                        className="min-h-[38px] px-4 py-1.5 rounded-full border-2 border-[#C41920] text-[#C41920] hover:bg-[#C41920] hover:text-white text-xs font-extrabold transition-colors cursor-pointer"
                      >
                        Lihat paket
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* ============================================================
            SECTION 3: CARA KERJA GARUDA CERDAS (5 Steps)
           ============================================================ */}
        <section
          id="cara-kerja"
          className="scroll-mt-20 w-full bg-gradient-to-b from-[#FFF6F6] via-[#FFFBFB] to-white border-y border-[#F6E6E6] py-12 sm:py-16"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-8 space-y-8">
            <div className="text-center space-y-2">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172033]">
                Cara kerja <span className="text-[#C41920]">Garuda Cerdas</span>
              </h2>
              <p className="text-sm sm:text-base text-[#64748B] max-w-xl mx-auto">
                Mulai dari pendaftaran gratis hingga membaca hasil kompetensi dalam 5 langkah sederhana.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {HOW_IT_WORKS_STEPS.map((step) => (
                <div
                  key={step.num}
                  className="bg-white rounded-3xl shadow-[0_8px_26px_rgba(23,32,51,0.05)] p-5 flex flex-col items-start gap-3.5"
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="w-7 h-7 rounded-full bg-[#FEF2F2] text-[#C41920] text-xs font-extrabold inline-flex items-center justify-center tabular-nums-mono">
                      {step.num}
                    </span>
                    <AnimatedBrandIcon name={step.icon} className="w-16 h-16" alt={step.title} />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-sm sm:text-[15px] font-extrabold text-[#172033]">
                      {step.num}. {step.title}
                    </h3>
                    <p className="text-xs text-[#64748B] leading-relaxed">{step.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============================================================
            SECTION 4: PILIH PAKET SESUAI JENJANG + VOUCHER STRIP
           ============================================================ */}
        <section id="paket-try-out" className="scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-8">
          <div className="text-center space-y-4">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172033]">
              Pilih paket sesuai jenjang
            </h2>

            {/* Level filter tabs */}
            <div
              role="tablist"
              aria-label="Filter paket berdasarkan jenjang"
              className="inline-flex flex-wrap items-center justify-center gap-2 bg-white border border-[#F1E4E4] p-1.5 rounded-full shadow-xs"
            >
              {(['ALL', 'SD', 'SMP', 'SMA'] as LevelFilter[]).map((tab) => {
                const active = selectedLevel === tab;
                const label =
                  tab === 'ALL' ? 'Semua Jenjang' : tab === 'SMA' ? 'SMA/SMK' : tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedLevel(tab)}
                    className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs sm:text-sm font-extrabold transition-colors cursor-pointer ${active
                      ? 'bg-[#C41920] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#C41920]'
                      }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Package Cards */}
          <div
            className={`grid grid-cols-1 ${filteredPackages.length === 1 ? 'max-w-lg mx-auto' : 'md:grid-cols-3'
              } gap-6`}
          >
            {filteredPackages.map((pkg) => {
              const levelIcon = BRAND_LEVEL_ICONS[pkg.level_code];

              return (
                <article
                  key={pkg.id}
                  className="bg-white rounded-3xl shadow-[0_10px_32px_rgba(23,32,51,0.06)] border border-[#F3E6E6] p-6 flex flex-col justify-between gap-5"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1.5">
                        <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFF5F5] text-[#94151A] text-[11px] font-extrabold">
                          Harga usulan
                        </span>
                        <h3 className="text-2xl font-extrabold text-[#172033]">{pkg.level_code}</h3>
                      </div>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={levelIcon}
                        alt={`Ikon paket ${pkg.level_code}`}
                        width={256}
                        height={253}
                        loading="lazy"
                        decoding="async"
                        className="w-20 h-20 object-contain shrink-0"
                      />
                    </div>

                    <div>
                      <p className="text-3xl font-extrabold text-[#C41920] tabular-nums-mono">
                        {formatIDR(pkg.price_idr)}{' '}
                        <span className="text-sm font-bold text-[#64748B]">/ {pkg.price_unit}</span>
                      </p>
                      <p className="text-xs font-semibold text-[#475569] mt-1">{pkg.price_note}</p>
                    </div>

                    <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
                      {pkg.short_description}
                    </p>

                    <ul className="space-y-1.5 text-xs text-[#334155]">
                      <li className="flex items-center gap-2">
                        <IconCheck className="w-4 h-4 text-[#0F766E] shrink-0" />
                        <span>{pkg.subjects.join(' • ')}</span>
                      </li>
                      <li className="flex items-center gap-2">
                        <IconClock className="w-4 h-4 text-[#C41920] shrink-0" />
                        <span>
                          {pkg.question_count} soal terkurasi • {pkg.duration_minutes} menit
                        </span>
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-2 pt-2">
                    <button
                      type="button"
                      onClick={() => handleOpenPackage(pkg)}
                      className="tka-btn w-full min-h-[46px] rounded-2xl bg-[#C41920] hover:bg-[#94151A] text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span>Lihat paket</span>
                      <IconArrowRight className="w-4 h-4" />
                    </button>
                    {pkg.requires_guardian_registration && (
                      <p className="text-[11px] text-center text-[#64748B]">
                        Pendaftaran siswa SD dilakukan melalui akun orang tua/wali.
                      </p>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Transparent Voucher Strip */}
          <div className="rounded-2xl bg-[#FFF3F3] border border-[#F8D4D4] px-5 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
            <div className="flex items-center gap-3">
              <AnimatedBrandIcon name="bayarVoucher" className="w-12 h-12" alt="Ikon voucher try out" />
              <p className="text-sm text-[#172033]">
                <strong className="font-extrabold">Punya voucher?</strong>{' '}
                <span className="text-[#475569]">
                  Gunakan kode voucher sekolah mitra atau promo saat checkout sesuai kuota dan masa berlaku.
                </span>
              </p>
            </div>
            <Link
              href={currentUser ? '/lms/paket?voucher=1' : '/login'}
              className="text-xs sm:text-sm font-extrabold text-[#C41920] hover:underline whitespace-nowrap shrink-0"
            >
              Gunakan voucher →
            </Link>
          </div>
        </section>

        {/* ============================================================
            SECTION 5: NILAI PRODUK (Unboxed Clean Pillars)
           ============================================================ */}
        <section className="w-full bg-white border-y border-[#F1E4E4] py-12 sm:py-16">
          <div className="max-w-6xl mx-auto px-4 sm:px-8 space-y-8">
            <div className="max-w-2xl space-y-2">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172033]">
                Dirancang untuk persiapan TKA yang fokus dan terukur
              </h2>
              <p className="text-sm sm:text-base text-[#64748B]">
                Tanpa distraksi dan transparan untuk siswa maupun orang tua.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="space-y-3">
                <AnimatedBrandIcon name="kerjakanTryout" className="w-14 h-14" alt="Tes berwaktu realistis" />
                <h3 className="text-base font-extrabold text-[#172033]">Tes berwaktu realistis</h3>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  Layar pengerjaan fokus tanpa sidebar, lengkap dengan timer, daftar nomor soal, dan penanda ragu-ragu.
                </p>
              </div>

              <div className="space-y-3">
                <AnimatedBrandIcon name="lihatHasil" className="w-14 h-14" alt="Hasil per kompetensi" />
                <h3 className="text-base font-extrabold text-[#172033]">Hasil per kompetensi</h3>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  Baca skor akhir beserta peta subtopik yang sudah dikuasai dan bagian yang masih perlu dilatih.
                </p>
              </div>

              <div className="space-y-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={MASCOT_POSES.ai}
                  alt="Pembahasan dan latihan terarah"
                  width={520}
                  height={520}
                  loading="lazy"
                  decoding="async"
                  className="w-14 h-14 object-contain"
                />
                <h3 className="text-base font-extrabold text-[#172033]">Pembahasan &amp; latihan terarah</h3>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  Pelajari pembahasan tiap butir soal dan lanjutkan latihan sesuai kebutuhan belajar masing-masing jenjang.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            SECTION 6: FAQ ACCORDION
           ============================================================ */}
        <section id="faq" className="scroll-mt-20 max-w-4xl mx-auto px-4 sm:px-8 py-12 sm:py-16 space-y-6">
          <div className="text-center space-y-2">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#172033]">
              Pertanyaan yang sering diajukan
            </h2>
            <p className="text-sm sm:text-base text-[#64748B]">
              Informasi penting seputar pendaftaran, pendampingan orang tua, voucher, dan hasil try out.
            </p>
          </div>

          <div className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(23,32,51,0.05)] divide-y divide-[#F1F5F9] overflow-hidden">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div key={item.q}>
                  <button
                    type="button"
                    onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                    aria-expanded={isOpen}
                    className="w-full px-6 py-5 text-left flex items-center justify-between gap-4 hover:bg-[#FFFBFB] transition-colors cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-extrabold text-[#172033]">
                      {item.q}
                    </span>
                    <IconChevronDown
                      className={`w-5 h-5 text-[#C41920] shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''
                        }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-sm text-[#475569] leading-relaxed">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* ============================================================
            SECTION 7: CLOSING CRIMSON CTA BANNER
           ============================================================ */}
        <section className="w-full bg-gradient-to-r from-[#B91C1C] via-[#C41920] to-[#94151A] text-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-8 py-10 sm:py-12 flex flex-col sm:flex-row items-center justify-between gap-6 text-center sm:text-left">
            <div className="space-y-1.5">
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                Mulai perjalanan belajarmu
              </h2>
              <p className="text-sm sm:text-base text-white/85">
                Buat akun gratis sekarang dan kenali kesiapan TKA-mu sejak awal.
              </p>
            </div>
            <Link
              href={currentUser ? dashboardRoute : '/register'}
              onClick={() => void apiRecordFunnelEvent({ event_name: 'cta_register_clicked' })}
              className="tka-btn min-h-[48px] px-7 py-3 rounded-2xl bg-white text-[#C41920] hover:bg-[#FFF5F5] text-sm sm:text-base font-extrabold inline-flex items-center gap-2 shadow-lg whitespace-nowrap shrink-0"
            >
              <span>{currentUser ? 'Ke Dashboard Saya' : 'Daftar gratis'}</span>
              <IconArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>
      </main>

      {/* Clean Public Footer */}
      <footer className="w-full bg-white border-t border-[#F1E4E4] py-8 px-4 sm:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
            <BrandLogo size="sm" />
            <span className="hidden sm:inline text-[#CBD5E1]">•</span>
            <p className="text-xs text-[#64748B]">
              © 2026 Garuda Cerdas • Platform Try Out TKA Indonesia
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-5 text-xs font-bold text-[#475569]">
            <Link href="/tentang" className="hover:text-[#C41920]">
              Tentang Sistem
            </Link>
            <a href="#cara-kerja" className="hover:text-[#C41920]">
              Cara Kerja
            </a>
            <a href="#paket-try-out" className="hover:text-[#C41920]">
              Paket Try Out
            </a>
            <a href="#faq" className="hover:text-[#C41920]">
              FAQ
            </a>
            <Link href="/login" className="text-[#172033] hover:text-[#C41920]">
              Masuk
            </Link>
          </div>
        </div>
      </footer>

      {/* Transparent Package Detail Modal (No login required to inspect scope & pricing) */}
      {detailPkg && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/55 backdrop-blur-[2px]"
              onClick={() => setDetailPkg(null)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Detail ${detailPkg.name}`}
              className="tka-modal-panel relative z-10 w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 sm:p-7 space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#C41920]">
                    <IconLayers className="w-3.5 h-3.5" /> Jenjang {detailPkg.level_label}
                  </span>
                  <h3 className="text-xl font-extrabold text-[#172033]">{detailPkg.name}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailPkg(null)}
                  aria-label="Tutup detail paket"
                  className="min-h-[38px] min-w-[38px] rounded-xl hover:bg-[#F8FAFC] inline-flex items-center justify-center text-[#64748B] cursor-pointer"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>

              <p className="text-sm text-[#475569] leading-relaxed">
                {detailPkg.short_description}
              </p>

              <div className="divide-y divide-[#F1F5F9] text-sm">
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#64748B]">Harga usulan</span>
                  <strong className="text-lg font-extrabold text-[#C41920] tabular-nums-mono">
                    {formatIDR(detailPkg.price_idr)} / {detailPkg.price_unit}
                  </strong>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#64748B]">Cakupan mapel</span>
                  <span className="font-bold text-[#172033] text-right">
                    {detailPkg.subjects.join(', ')}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#64748B]">Jumlah soal &amp; durasi</span>
                  <span className="font-bold text-[#172033] tabular-nums-mono">
                    {detailPkg.question_count} soal • {detailPkg.duration_minutes} menit
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-3">
                  <span className="text-[#64748B]">Alur pendaftaran</span>
                  <span className="font-bold text-[#172033] text-right">
                    {detailPkg.requires_guardian_registration
                      ? 'Melalui akun orang tua / wali'
                      : 'Akun siswa langsung'}
                  </span>
                </div>
              </div>

              <p className="text-xs text-[#64748B] leading-relaxed">
                Harga final, masa aktif, dan kode voucher akan dikonfirmasi kembali sebelum kamu menyelesaikan checkout.
              </p>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleContinueFromPackage(detailPkg)}
                  className="tka-btn flex-1 min-h-[46px] rounded-2xl bg-[#C41920] hover:bg-[#94151A] text-white text-sm font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>
                    {currentUser?.role === 'murid'
                      ? 'Lanjut ke Paket Try Out'
                      : detailPkg.requires_guardian_registration
                        ? 'Daftar via Orang Tua'
                        : 'Daftar Gratis untuk Mulai'}
                  </span>
                  <IconArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setDetailPkg(null)}
                  className="min-h-[46px] px-5 rounded-2xl border border-[#E2E8F0] text-sm font-bold text-[#475569] hover:bg-[#F8FAFC] cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
