import type {
  Difficulty,
  Jenjang,
  MasteryStatus,
  QuestionFormat,
  TKACategory,
  UserRole,
} from '@/types/tka';

export function labelJenjang(jenjang?: Jenjang): string {
  if (jenjang === 'SD') return 'SD / MI';
  if (jenjang === 'SMP') return 'SMP / MTs';
  return 'SMA / MA / SMK';
}

export function labelRole(role: UserRole): string {
  if (role === 'super_admin') return 'Super Admin';
  if (role === 'guru') return 'Admin / Guru';
  return 'Murid';
}

export function labelFormat(format: QuestionFormat): string {
  if (format === 'pg') return 'PG Tunggal';
  if (format === 'pgk_mcma') return 'PGK Multi-Jawaban';
  return 'PGK Benar/Salah';
}

export function labelDifficulty(difficulty: Difficulty): string {
  if (difficulty === 'mudah') return 'Mudah';
  if (difficulty === 'sedang') return 'Sedang';
  return 'Sulit';
}

export function labelMasteryStatus(status: MasteryStatus): string {
  if (status === 'prioritas_remediasi') return 'Prioritas Remediasi';
  if (status === 'perlu_penguatan') return 'Perlu Penguatan';
  return 'Dikuasai';
}

export function masteryStatusTone(status: MasteryStatus): {
  badge: string;
  bar: string;
  text: string;
} {
  if (status === 'prioritas_remediasi') {
    return {
      badge: 'bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] rounded-full',
      bar: 'bg-[#DC2626]',
      text: 'text-[#B91C1C]',
    };
  }
  if (status === 'perlu_penguatan') {
    return {
      badge: 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] rounded-full',
      bar: 'bg-[#D97706]',
      text: 'text-[#92400E]',
    };
  }
  return {
    badge: 'bg-[#ECFDF5] text-[#0F766E] border border-[#A7F3D0] rounded-full',
    bar: 'bg-[#0D9488]',
    text: 'text-[#0F766E]',
  };
}

export function tkaCategoryTone(category: TKACategory): string {
  if (category === 'Istimewa') return 'bg-[#ECFDF5] text-[#0F766E] border border-[#A7F3D0] rounded-full';
  if (category === 'Baik') return 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] rounded-full';
  if (category === 'Memadai') return 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] rounded-full';
  return 'bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] rounded-full';
}

export function subjectChipTone(subjectId: string): string {
  if (subjectId.includes('matematika')) {
    return 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]';
  }
  if (subjectId.includes('bahasa-indonesia')) {
    return 'bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]';
  }
  if (subjectId.includes('bahasa-inggris')) {
    return 'bg-[#ECFDF5] text-[#0F766E] border border-[#A7F3D0]';
  }
  if (subjectId.includes('fisika') || subjectId.includes('biologi')) {
    return 'bg-[#F0F9FF] text-[#0369A1] border border-[#BAE6FD]';
  }
  return 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]';
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatDateTimeID(iso: string): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function getInitials(name: string): string {
  const clean = name.replace(/\(.*?\)/g, '').trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'TK';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
