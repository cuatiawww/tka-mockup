'use client';

import React from 'react';
import { MASCOT_POSES, type MascotPose } from '@/components/BrandLogo';
import { LottieBadge } from '@/components/LottieBadge';

interface GarudaMascotProps {
  size?: 'sm' | 'md' | 'lg';
  pose?: MascotPose;
  showBadge?: boolean;
  className?: string;
}

const POSE_ALTS: Record<MascotPose, string> = {
  welcome: 'Maskot Garuda Cerdas menyapa hangat',
  laptop: 'Maskot Garuda Cerdas belajar dengan laptop',
  reading: 'Maskot Garuda Cerdas membaca buku materi',
  thinking: 'Maskot Garuda Cerdas sedang berpikir',
  success: 'Maskot Garuda Cerdas merayakan keberhasilan',
  cheer: 'Maskot Garuda Cerdas memberi semangat belajar',
  graduate: 'Maskot Garuda Cerdas dengan topi wisuda dan sertifikat',
  ai: 'Maskot Garuda Cerdas asisten belajar AI',
};

export function GarudaMascot({
  size = 'md',
  pose = 'laptop',
  showBadge = true,
  className = '',
}: GarudaMascotProps) {
  const boxClass =
    size === 'sm'
      ? 'w-24 h-24'
      : size === 'lg'
      ? 'w-56 sm:w-64 h-56 sm:h-64'
      : 'w-40 h-40';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${boxClass} ${className}`}
    >
      {/* Soft warm crimson-gold halo */}
      <div
        className="absolute inset-3 rounded-full bg-gradient-to-br from-[#FEE2E2] via-[#FEF3C7] to-transparent blur-xl opacity-80 gc-pulse-soft"
        aria-hidden="true"
      />

      {/* Floating Lottie Sparkle Accent */}
      {showBadge && (
        <>
          <div className="absolute -top-1 right-1 z-20 gc-float-slow">
            <LottieBadge
              name="sparkles"
              className={size === 'sm' ? 'w-6 h-6' : 'w-8 h-8'}
            />
          </div>
          {size !== 'sm' && (
            <div className="absolute bottom-2 -left-2 z-20 bg-white rounded-2xl border border-[#FECACA] shadow-md px-2.5 py-1.5 flex items-center gap-1.5 gc-float-delayed">
              <LottieBadge name="grad-cap" className="w-6 h-6" />
              <span className="text-[11px] font-extrabold text-[#991B1B] whitespace-nowrap">
                Siap TKA!
              </span>
            </div>
          )}
        </>
      )}

      {/* Official Garuda Cerdas Transparent Mascot Character Pose */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={MASCOT_POSES[pose]}
        alt={POSE_ALTS[pose]}
        className="relative z-10 w-full h-full object-contain drop-shadow-[0_12px_20px_rgba(185,28,28,0.14)] gc-float"
      />
    </div>
  );
}
