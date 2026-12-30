'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { IconGradCap, IconRefresh } from '@/components/Icons';
import { useTKA } from '@/components/TKAProvider';
import {
  apiAdminListLevels,
  apiAdminToggleGrade,
  type MasterLevelDTO,
} from '@/lib/master-data-api';

const FALLBACK_LEVELS: MasterLevelDTO[] = [
  {
    id: 'sd',
    code: 'SD',
    name: 'SD / MI',
    is_active: true,
    school_count: 3,
    grades: [1, 2, 3, 4, 5, 6].map((n) => ({
      id: `sd-${n}`,
      grade_no: n,
      name: `Kelas ${n}`,
      is_active: true,
    })),
  },
  {
    id: 'smp',
    code: 'SMP',
    name: 'SMP / MTs',
    is_active: true,
    school_count: 3,
    grades: [7, 8, 9].map((n) => ({
      id: `smp-${n}`,
      grade_no: n,
      name: `Kelas ${n}`,
      is_active: true,
    })),
  },
  {
    id: 'sma',
    code: 'SMA',
    name: 'SMA / MA / SMK',
    is_active: true,
    school_count: 4,
    grades: [10, 11, 12].map((n) => ({
      id: `sma-${n}`,
      grade_no: n,
      name: `Kelas ${n}`,
      is_active: true,
    })),
  },
];

export default function MasterDataJenjangPage() {
  const { currentUser } = useTKA();
  const isSuperAdmin = currentUser?.role === 'super_admin';

  const [levels, setLevels] = useState<MasterLevelDTO[]>(FALLBACK_LEVELS);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadLevels = useCallback(async () => {
    setLoading(true);
    const res = await apiAdminListLevels();
    if (res.ok && res.data.length > 0) setLevels(res.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadLevels();
  }, [loadLevels]);

  const handleToggleGrade = async (gradeId: string, nextActive: boolean) => {
    const res = await apiAdminToggleGrade(gradeId, nextActive);
    if (res.ok) {
      setFeedback(`${res.data.name} berhasil diubah menjadi ${nextActive ? 'Aktif' : 'Nonaktif'}.`);
      void loadLevels();
    } else {
      setFeedback(res.detail);
    }
  };

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
              Master Data • Struktur Pendidikan
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] mt-0.5">
              Jenjang &amp; Kelas
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Referensi resmi jenjang SD (Kelas 1–6), SMP (Kelas 7–9), dan SMA (Kelas 10–12).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadLevels()}
            className="min-h-[40px] px-4 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#334155] inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <IconRefresh className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Muat ulang</span>
          </button>
        </div>

        {feedback && (
          <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] text-[#0F766E] px-4 py-3 text-sm font-semibold">
            {feedback}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {levels.map((lv) => (
            <section
              key={lv.id}
              className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.05)] p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#FEF2F2] text-[#B91C1C] inline-flex items-center justify-center shrink-0">
                    <IconGradCap className="w-5 h-5" />
                  </span>
                  <div>
                    <h2 className="text-lg font-extrabold text-[#0F172A]">{lv.name}</h2>
                    <p className="text-xs text-[#64748B]">
                      {lv.school_count} sekolah terdaftar • {lv.grades.length} tingkat kelas
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F766E] text-xs font-extrabold">
                  {lv.is_active ? 'Aktif' : 'Nonaktif'}
                </span>
              </div>

              <div className="divide-y divide-[#F1F5F9]">
                {lv.grades.map((g) => (
                  <div key={g.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <span className="font-bold text-[#0F172A]">{g.name}</span>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-extrabold ${
                          g.is_active ? 'text-[#0F766E]' : 'text-[#94A3B8]'
                        }`}
                      >
                        {g.is_active ? 'Aktif' : 'Nonaktif'}
                      </span>
                      {isSuperAdmin && (
                        <button
                          type="button"
                          onClick={() => void handleToggleGrade(g.id, !g.is_active)}
                          className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] hover:border-[#B91C1C] text-[11px] font-bold text-[#475569] hover:text-[#B91C1C] cursor-pointer"
                        >
                          {g.is_active ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
