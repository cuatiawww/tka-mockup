'use client';

import React from 'react';
import { LottieBadge } from '@/components/LottieBadge';

interface GarudaMascotProps {
  size?: 'sm' | 'md' | 'lg';
  showBadge?: boolean;
  className?: string;
}

export function GarudaMascot({
  size = 'md',
  showBadge = true,
  className = '',
}: GarudaMascotProps) {
  const boxClass =
    size === 'sm' ? 'w-28 h-24' : size === 'lg' ? 'w-64 sm:w-72 h-56 sm:h-64' : 'w-44 h-36';

  return (
    <div className={`relative inline-flex items-center justify-center select-none ${boxClass} ${className}`}>
      {/* Soft animated crimson-gold halo */}
      <div
        className="absolute inset-3 rounded-full bg-gradient-to-br from-[#FEE2E2] via-[#FEF3C7] to-transparent blur-xl opacity-80 gc-pulse-soft"
        aria-hidden="true"
      />

      {/* Floating Lottie Sparkle Accent */}
      {showBadge && (
        <>
          <div className={`absolute -top-2 right-1 z-20 gc-float-slow`}>
            <LottieBadge name="sparkles" className={size === 'sm' ? 'w-6 h-6' : 'w-9 h-9'} />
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

      {/* Animated Garuda Cerdas Mascot SVG (from proposal identity) */}
      <svg
        viewBox="0 0 260 220"
        fill="none"
        className="relative z-10 w-full h-full drop-shadow-[0_12px_20px_rgba(185,28,28,0.14)] gc-float"
        role="img"
        aria-label="Maskot Garuda Cerdas belajar dengan laptop"
      >
        <ellipse cx="132" cy="204" rx="84" ry="9" fill="#CBD5E1" opacity="0.6" />

        {/* Garuda body & crest */}
        <path
          d="M110 105 C110 62, 162 46, 194 64 C210 56, 222 50, 226 48 C222 62, 217 72, 212 78 C226 84, 232 95, 226 108 C236 122, 236 154, 222 178 C206 196, 152 198, 128 186 Z"
          fill="#C81E1E"
        />
        <path
          d="M126 112 C130 82, 168 72, 192 86 C206 108, 206 152, 186 176 C164 186, 134 180, 126 164 Z"
          fill="#DC2626"
        />

        {/* Graduation cap + swaying gold tassel */}
        <polygon points="154,32 198,44 162,59 118,46" fill="#991B1B" />
        <path d="M135 51 L135 64 C147 71, 171 71, 182 63 L182 51 Z" fill="#7F1D1D" />
        <g className="gc-sway" style={{ transformOrigin: '196px 45px' }}>
          <path d="M196 45 L204 68" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
          <circle cx="205" cy="71" r="4.5" fill="#F59E0B" />
        </g>

        {/* Golden beak */}
        <path d="M122 92 C98 92, 86 106, 92 126 C99 117, 110 116, 124 114 Z" fill="#F59E0B" />
        <path d="M98 112 C106 109, 114 109, 122 110" stroke="#B45309" strokeWidth="2" strokeLinecap="round" />

        {/* Glasses & Blinking Eyes */}
        <circle cx="134" cy="96" r="13" fill="#FFFFFF" stroke="#1E293B" strokeWidth="4" />
        <circle cx="164" cy="96" r="13" fill="#FFFFFF" stroke="#1E293B" strokeWidth="4" />
        <line x1="147" y1="96" x2="151" y2="96" stroke="#1E293B" strokeWidth="4" />
        <g className="gc-blink" style={{ transformOrigin: '149px 96px' }}>
          <circle cx="132" cy="96" r="4.5" fill="#0F172A" />
          <circle cx="162" cy="96" r="4.5" fill="#0F172A" />
          <circle cx="130" cy="94" r="1.6" fill="#FFFFFF" />
          <circle cx="160" cy="94" r="1.6" fill="#FFFFFF" />
        </g>

        {/* Typing Wing */}
        <path
          className="gc-type"
          style={{ transformOrigin: '174px 164px' }}
          d="M168 144 C156 144, 146 154, 146 168 C146 179, 158 184, 174 182 C192 180, 200 166, 194 152 Z"
          fill="#B91C1C"
        />

        {/* Sleek Navy Laptop */}
        <path
          d="M36 122 L120 122 C125 122, 128 126, 127 131 L118 186 L46 186 L31 129 C30 125, 32 122, 36 122 Z"
          fill="#1D4ED8"
        />
        <ellipse cx="78" cy="154" rx="9" ry="12" fill="#60A5FA" opacity="0.7" />
        <rect x="44" y="184" width="128" height="12" rx="6" fill="#1E3A8A" />
        <rect x="64" y="187" width="84" height="4" rx="2" fill="#3B82F6" />
      </svg>
    </div>
  );
}
