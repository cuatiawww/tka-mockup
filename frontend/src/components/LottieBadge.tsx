'use client';

import React from 'react';
import { LottieSvg } from 'lottie-react';

export type LottieAssetName =
  | 'grad-cap'
  | 'books'
  | 'laptop'
  | 'trophy'
  | 'direct-hit'
  | 'rocket'
  | 'lightbulb'
  | 'sparkles'
  | 'eagle'
  | 'owl'
  | 'writing-hand';

interface LottieBadgeProps {
  name: LottieAssetName;
  className?: string;
  loop?: boolean;
  label?: string;
}

export function LottieBadge({
  name,
  className = 'w-12 h-12',
  loop = true,
  label,
}: LottieBadgeProps) {
  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden [&_svg]:!w-full [&_svg]:!h-full [&_svg]:max-w-full [&_svg]:max-h-full ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <LottieSvg
        src={`/assets/lottie/${name}.json`}
        loop={loop}
        autoplay
        style={{ width: '100%', height: '100%' }}
        className="block w-full h-full"
      />
    </span>
  );
}
