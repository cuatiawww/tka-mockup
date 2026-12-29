'use client';

import React from 'react';
import { LottieBadge, type LottieAssetName } from '@/components/LottieBadge';
import type { Jenjang } from '@/types/tka';

interface CharacterCardItem {
  id: Jenjang;
  label: string;
  tag: string;
  asset: string;
  lottie: LottieAssetName;
  accentBg: string;
  accentBorder: string;
  badgeText: string;
  delayClass: string;
}

const SCHOOL_CHARACTERS: CharacterCardItem[] = [
  {
    id: 'SD',
    label: 'SD / MI',
    tag: 'Literasi & Numerasi',
    asset: '/assets/characters/student-sd.svg',
    lottie: 'books',
    accentBg: 'bg-[#FEF2F2]',
    accentBorder: 'border-[#FECACA]',
    badgeText: 'text-[#B91C1C]',
    delayClass: 'gc-float',
  },
  {
    id: 'SMP',
    label: 'SMP / MTs',
    tag: 'Arah SMA / SMK',
    asset: '/assets/characters/student-smp.svg',
    lottie: 'lightbulb',
    accentBg: 'bg-[#EFF6FF]',
    accentBorder: 'border-[#BFDBFE]',
    badgeText: 'text-[#1D4ED8]',
    delayClass: 'gc-float-delayed',
  },
  {
    id: 'SMA_SMK',
    label: 'SMA / SMK',
    tag: 'SNBP & Prodi',
    asset: '/assets/characters/student-sma.svg',
    lottie: 'grad-cap',
    accentBg: 'bg-[#FFFBEB]',
    accentBorder: 'border-[#FDE68A]',
    badgeText: 'text-[#B45309]',
    delayClass: 'gc-float-slow',
  },
];

interface SchoolCharactersSceneProps {
  selectedJenjang?: Jenjang;
  onSelectJenjang?: (jenjang: Jenjang) => void;
  compact?: boolean;
}

export function SchoolCharactersScene({
  selectedJenjang,
  onSelectJenjang,
  compact = false,
}: SchoolCharactersSceneProps) {
  return (
    <div className={`grid grid-cols-3 ${compact ? 'gap-2.5' : 'gap-3 sm:gap-4'}`}>
      {SCHOOL_CHARACTERS.map((char) => {
        const isSelected = selectedJenjang === char.id;
        const Wrapper = onSelectJenjang ? 'button' : 'div';
        return (
          <Wrapper
            key={char.id}
            {...(onSelectJenjang
              ? {
                  type: 'button' as const,
                  onClick: () => onSelectJenjang(char.id),
                }
              : {})}
            className={`group relative rounded-2xl border p-3 sm:p-4 text-center transition-all duration-200 ${
              isSelected
                ? 'bg-white border-[#B91C1C] ring-2 ring-[#B91C1C]/20 shadow-md -translate-y-0.5'
                : `${char.accentBg} ${char.accentBorder} hover:bg-white hover:shadow-md hover:-translate-y-0.5`
            } ${onSelectJenjang ? 'cursor-pointer' : ''}`}
          >
            <div className="absolute top-2 right-2">
              <LottieBadge name={char.lottie} className={compact ? 'w-6 h-6' : 'w-7 h-7'} />
            </div>

            <div className="flex justify-center pt-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={char.asset}
                alt={`Karakter siswa ${char.label}`}
                className={`${compact ? 'w-16 h-20' : 'w-20 h-24 sm:w-24 sm:h-28'} object-contain ${char.delayClass} group-hover:scale-105 transition-transform`}
              />
            </div>

            <p className={`mt-1 font-extrabold text-xs sm:text-sm ${char.badgeText}`}>
              {char.label}
            </p>
            {!compact && (
              <p className="text-[11px] font-medium text-[#475569] mt-0.5 truncate">
                {char.tag}
              </p>
            )}
          </Wrapper>
        );
      })}
    </div>
  );
}
