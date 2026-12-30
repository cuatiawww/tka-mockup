'use client';

import React from 'react';

export const BRAND_ASSETS = {
  logoHorizontal: '/assets/garuda-cerdas/logo-garudacerdas-original-transparan.webp',
  iconMark: '/assets/garuda-cerdas/icon-aplikasi-garuda-konsep.webp',
  mascot: '/assets/garuda-cerdas/mascot/02-belajar-laptop.webp',
  mascotOriginal: '/assets/garuda-cerdas/maskot-garuda-original-transparan.webp',
  heroBackground: '/assets/garuda-cerdas/hero-background.webp',
  heroStudents: '/assets/garuda-cerdas/hero-siswa-sd-smp-sma.webp',
  characterSD: '/assets/garuda-cerdas/karakter-siswa-sd.webp',
  characterSMP: '/assets/garuda-cerdas/karakter-siswa-smp.webp',
  characterSMA: '/assets/garuda-cerdas/karakter-siswa-sma.webp',
} as const;

export const MASCOT_POSES = {
  welcome: '/assets/garuda-cerdas/mascot/01-selamat-datang.webp',
  laptop: '/assets/garuda-cerdas/mascot/02-belajar-laptop.webp',
  reading: '/assets/garuda-cerdas/mascot/03-membaca-buku.webp',
  thinking: '/assets/garuda-cerdas/mascot/04-berpikir.webp',
  success: '/assets/garuda-cerdas/mascot/05-sukses.webp',
  cheer: '/assets/garuda-cerdas/mascot/06-semangat-lagi.webp',
  graduate: '/assets/garuda-cerdas/mascot/07-wisuda-sertifikat.webp',
  ai: '/assets/garuda-cerdas/mascot/08-asisten-ai.webp',
} as const;

export type MascotPose = keyof typeof MASCOT_POSES;

export const BRAND_ANIMATED_ICONS = {
  daftarGratis: {
    animated: '/assets/garuda-cerdas/icons/01-daftar-gratis.webp',
    staticImg: '/assets/garuda-cerdas/icons/01-daftar-gratis-static.webp',
    alt: 'Daftar gratis Garuda Cerdas',
  },
  pilihPaket: {
    animated: '/assets/garuda-cerdas/icons/02-pilih-paket.webp',
    staticImg: '/assets/garuda-cerdas/icons/02-pilih-paket-static.webp',
    alt: 'Pilih paket try out',
  },
  bayarVoucher: {
    animated: '/assets/garuda-cerdas/icons/03-bayar-voucher.webp',
    staticImg: '/assets/garuda-cerdas/icons/03-bayar-voucher-static.webp',
    alt: 'Bayar atau pakai voucher',
  },
  kerjakanTryout: {
    animated: '/assets/garuda-cerdas/icons/04-kerjakan-tryout.webp',
    staticImg: '/assets/garuda-cerdas/icons/04-kerjakan-tryout-static.webp',
    alt: 'Kerjakan try out TKA',
  },
  lihatHasil: {
    animated: '/assets/garuda-cerdas/icons/05-lihat-hasil.webp',
    staticImg: '/assets/garuda-cerdas/icons/05-lihat-hasil-static.webp',
    alt: 'Lihat hasil dan pembahasan',
  },
} as const;

export type AnimatedBrandIconName = keyof typeof BRAND_ANIMATED_ICONS;

export const BRAND_LEVEL_ICONS = {
  SD: '/assets/garuda-cerdas/icons/06-jenjang-sd.webp',
  SMP: '/assets/garuda-cerdas/icons/07-jenjang-smp.webp',
  SMA: '/assets/garuda-cerdas/icons/08-jenjang-sma.webp',
} as const;

export function AnimatedBrandIcon({
  name,
  className = 'w-14 h-14',
  alt,
  priority = false,
}: {
  name: AnimatedBrandIconName;
  className?: string;
  alt?: string;
  priority?: boolean;
}) {
  const asset = BRAND_ANIMATED_ICONS[name];
  return (
    <picture className={`inline-flex items-center justify-center shrink-0 ${className}`}>
      <source srcSet={asset.staticImg} media="(prefers-reduced-motion: reduce)" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={asset.animated}
        alt={alt ?? asset.alt}
        width={160}
        height={160}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        className="w-full h-full object-contain select-none"
      />
    </picture>
  );
}

export function getStudentCharacterAsset(jenjang?: string | null): string {
  const code = (jenjang ?? '').toUpperCase();
  if (code === 'SD') return BRAND_ASSETS.characterSD;
  if (code === 'SMP') return BRAND_ASSETS.characterSMP;
  return BRAND_ASSETS.characterSMA;
}

export function BrandMark({
  size = 'md',
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const dim =
    size === 'sm' ? 'w-8 h-8 p-1' : size === 'lg' ? 'w-11 h-11 p-1.5' : 'w-9 h-9 p-1';
  return (
    <span
      className={`${dim} rounded-xl bg-white border border-[#FECACA]/80 inline-flex items-center justify-center shrink-0 shadow-[0_3px_10px_rgba(196,25,32,0.12)] ${className}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={BRAND_ASSETS.iconMark}
        alt="Logo Garuda Cerdas"
        width={128}
        height={128}
        loading="eager"
        decoding="async"
        className="w-full h-full object-contain select-none"
      />
    </span>
  );
}

export function BrandLogo({
  size = 'md',
  theme = 'light',
  showWordmark = true,
  subtitle,
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  theme?: 'light' | 'dark';
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}) {
  if (!showWordmark) {
    return <BrandMark size={size === 'lg' ? 'md' : 'sm'} className={className} />;
  }

  if (theme === 'dark') {
    return (
      <span className={`inline-flex items-center gap-2.5 min-w-0 ${className}`}>
        <BrandMark size="sm" />
        <span className="leading-tight min-w-0">
          <span className="block font-extrabold text-sm tracking-tight text-white truncate">
            GARUDACERDAS
          </span>
          {subtitle && (
            <span className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider truncate">
              {subtitle}
            </span>
          )}
        </span>
      </span>
    );
  }

  const heightClass =
    size === 'sm' ? 'h-6 sm:h-7' : size === 'lg' ? 'h-8 sm:h-9' : 'h-7 sm:h-8';

  return (
    <span className={`inline-flex flex-col items-start min-w-0 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={BRAND_ASSETS.logoHorizontal}
        alt="GARUDACERDAS"
        width={480}
        height={83}
        loading="eager"
        fetchPriority="high"
        decoding="sync"
        className={`${heightClass} w-auto max-w-[190px] sm:max-w-[220px] object-contain object-left select-none`}
      />
      {subtitle && (
        <span className="text-[11px] font-bold text-[#B91C1C] truncate pl-0.5 mt-0.5">
          {subtitle}
        </span>
      )}
    </span>
  );
}
