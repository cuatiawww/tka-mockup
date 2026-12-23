'use client';

import React, { useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { StudentProfileView } from '@/components/StudentProfileView';
import { labelJenjang, tkaCategoryTone } from '@/lib/formatters';

export default function CMSSiswaAnalyticsPage() {
  const { store, getStudentProfile } = useTKA();

  const students = useMemo(
    () => store.users.filter((u) => u.role === 'murid'),
    [store.users]
  );

  const [selectedId, setSelectedId] = useState<string>(() => students[0]?.id ?? '');

  const studentRows = useMemo(() => {
    return students.map((student) => {
      const profile = getStudentProfile(student.id);
      return { student, profile };
    });
  }, [getStudentProfile, students]);

  const activeRow =
    studentRows.find((r) => r.student.id === selectedId) ?? studentRows[0] ?? null;

  return (
    <AppShell allowedRoles={['super_admin', 'guru']} hideRightPanel>
      <div className="space-y-6">
        <div className="pb-5 border-b border-[#E7E8EC]">
          <p className="text-xs font-bold text-[#C2462A] uppercase tracking-wider tabular-nums-mono">
            Pemantauan Diagnostik Siswa
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111318] mt-1">
            Profil Kelemahan &amp; Perkembangan Murid
          </h1>
          <p className="text-sm text-[#525866] mt-1">
            Pilih nama murid untuk meninjau hasil profiling AI, subtopik terlemah, dan progres pasca latihan adaptif.
          </p>
        </div>

        {studentRows.length === 0 ? (
          <div className="tka-card p-10 text-center text-sm text-[#525866]">
            Belum ada akun murid terdaftar.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <aside className="lg:col-span-4 xl:col-span-3 space-y-2.5">
              <p className="text-xs font-extrabold text-[#525866] uppercase tracking-wider px-1">
                Daftar Murid ({studentRows.length})
              </p>
              {studentRows.map(({ student, profile }) => {
                const isSelected = activeRow?.student.id === student.id;
                return (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => setSelectedId(student.id)}
                    className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-[#1D4ED8] text-white border-[#1D4ED8] shadow-md'
                        : 'bg-white text-[#0F172A] border-[#E2E8F0] hover:border-[#93C5FD]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-extrabold truncate">{student.name}</p>
                        <p className={`text-xs mt-0.5 ${isSelected ? 'text-[#DBEAFE]' : 'text-[#475569]'}`}>
                          {labelJenjang(student.jenjang)} {student.kelas ? `| ${student.kelas}` : ''}
                        </p>
                      </div>
                      {profile ? (
                        <span
                          className={`text-xs font-bold px-2.5 py-0.5 rounded-full shrink-0 tabular-nums-mono ${
                            isSelected
                              ? 'bg-white text-[#1D4ED8]'
                              : tkaCategoryTone(profile.tkaCategory)
                          }`}
                        >
                          {profile.overallScore}/100
                        </span>
                      ) : (
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full shrink-0 ${
                            isSelected ? 'bg-white/20 text-white' : 'bg-[#F4F7FB] text-[#475569]'
                          }`}
                        >
                          Belum Ujian
                        </span>
                      )}
                    </div>
                    {profile && profile.weakestSubtopics[0] && (
                      <p
                        className={`text-[11px] mt-2.5 pt-2 border-t ${
                          isSelected
                            ? 'border-white/20 text-[#FFEDD5]'
                            : 'border-[#F1F5F9] text-[#C2410C]'
                        }`}
                      >
                        Fokus remediasi: {profile.weakestSubtopics[0].subtopic} (
                        {profile.weakestSubtopics[0].masteryIndex}%)
                      </p>
                    )}
                  </button>
                );
              })}
            </aside>

            <div className="lg:col-span-8 xl:col-span-9">
              {activeRow && (
                <div className="space-y-4">
                  <div className="tka-card px-5 py-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-extrabold text-[#111318]">{activeRow.student.name}</h2>
                      <p className="text-xs text-[#525866]">
                        {activeRow.student.email} | {labelJenjang(activeRow.student.jenjang)}{' '}
                        {activeRow.student.kelas ? `| ${activeRow.student.kelas}` : ''}
                      </p>
                    </div>
                    {activeRow.student.nisn && (
                      <span className="text-xs font-bold tabular-nums-mono px-3 py-1 rounded-full bg-[#F4F5F7] text-[#111318]">
                        NISN: {activeRow.student.nisn}
                      </span>
                    )}
                  </div>

                  <StudentProfileView
                    student={activeRow.student}
                    profile={activeRow.profile}
                    showAdaptiveButton={false}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
