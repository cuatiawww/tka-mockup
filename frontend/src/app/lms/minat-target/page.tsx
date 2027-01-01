'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { MASCOT_POSES } from '@/components/BrandLogo';
import {
  apiMeGetStudyPlanner,
  apiMeUpdateStudyPlannerProfile,
  INDONESIAN_CAMPUS_OPTIONS,
  loadLocalStudyPlannerDashboard,
  saveLocalStudyPlannerProfile,
  type StudyPlannerDashboardDTO,
} from '@/lib/study-planner-api';

export default function StudentInterestAndTargetPage() {
  const router = useRouter();
  const [planner, setPlanner] = useState<StudyPlannerDashboardDTO | null>(null);
  const [loading, setLoading] = useState(true);

  // Flowchart decision node: "Sudah punya target kuliah?" -> Sudah (TARGETED) | Belum (UNDECIDED)
  const [hasTarget, setHasTarget] = useState<'TARGETED' | 'UNDECIDED' | null>(null);
  const [targetProgramId, setTargetProgramId] = useState('');
  const [targetInstitution, setTargetInstitution] = useState('');
  const [customCampusMode, setCustomCampusMode] = useState(false);
  const [targetYear, setTargetYear] = useState(2027);
  const [targetScore, setTargetScore] = useState(80);
  const [weeklyHours, setWeeklyHours] = useState(4);
  const [selectedInterests, setSelectedInterests] = useState<string[]>([]);
  const [learningStyle, setLearningStyle] = useState('LATIHAN_BERTAHAP');

  const [saving, setSaving] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const hydrate = useCallback((data: StudyPlannerDashboardDTO) => {
    setPlanner(data);
    setHasTarget(data.goal.updated_at ? data.goal.exploration_mode : null);
    setTargetProgramId(data.goal.target_program_id ?? '');
    const inst = data.goal.target_institution_name ?? '';
    setTargetInstitution(inst);
    setCustomCampusMode(Boolean(inst && !INDONESIAN_CAMPUS_OPTIONS.includes(inst)));
    setTargetYear(data.goal.target_year ?? 2027);
    setTargetScore(data.goal.target_score ?? 80);
    setWeeklyHours(data.goal.weekly_study_hours ?? 4);
    setSelectedInterests(data.interest_profile.interest_tags ?? []);
    setLearningStyle(data.interest_profile.learning_style || 'LATIHAN_BERTAHAP');
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const res = await apiMeGetStudyPlanner();
      if (!active) return;
      if (res.ok) {
        hydrate(res.data);
      } else if (res.unreachable) {
        hydrate(loadLocalStudyPlannerDashboard());
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [hydrate]);

  const toggleInterest = (tag: string) => {
    setSelectedInterests((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 4) return prev;
      return [...prev, tag];
    });
  };

  const matchedPreviewPrograms = useMemo(() => {
    if (!planner) return [];
    if (selectedInterests.length === 0) return planner.programs_catalog.slice(0, 3);
    const set = new Set(selectedInterests.map((t) => t.toLowerCase()));
    return [...planner.programs_catalog]
      .sort((a, b) => {
        const scoreA = a.interest_tags.filter((t) => set.has(t.toLowerCase())).length;
        const scoreB = b.interest_tags.filter((t) => set.has(t.toLowerCase())).length;
        return scoreB - scoreA;
      })
      .slice(0, 3);
  }, [planner, selectedInterests]);

  const handleSaveAndContinue = async (nextRoute: '/lms/paket' | '/lms/profil-ai') => {
    if (!hasTarget) {
      setErrorText('Pilih terlebih dahulu apakah kamu sudah memiliki target kuliah atau ingin eksplorasi minat.');
      return;
    }
    if (hasTarget === 'TARGETED' && !targetProgramId) {
      setErrorText('Pilih jurusan target terlebih dahulu, atau pilih opsi "Belum, saya ingin eksplorasi minat".');
      return;
    }
    setSaving(true);
    setErrorText(null);
    const chosenProg = planner?.programs_catalog.find((p) => p.id === targetProgramId) ?? null;
    const payload = {
      exploration_mode: hasTarget,
      target_program_id: hasTarget === 'TARGETED' && chosenProg ? chosenProg.id : null,
      target_program_label: hasTarget === 'TARGETED' ? chosenProg?.name ?? null : null,
      target_institution_name:
        hasTarget === 'TARGETED' && targetInstitution.trim() ? targetInstitution.trim() : null,
      target_year: targetYear,
      target_score: targetScore,
      weekly_study_hours: weeklyHours,
      interest_tags: selectedInterests,
      learning_style: learningStyle,
    };
    const res = await apiMeUpdateStudyPlannerProfile(payload);
    if (res.ok) {
      router.push(nextRoute);
      return;
    }
    if (res.unreachable) {
      saveLocalStudyPlannerProfile(payload);
      router.push(nextRoute);
      return;
    }
    setErrorText(res.detail);
    setSaving(false);
  };

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B]">
              <Link href="/lms" className="hover:text-[#B91C1C]">
                Beranda
              </Link>
              <span>›</span>
              <span className="text-[#0F172A]">Profil &amp; Target Kuliah</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Isi Profil &amp; Minat Belajar
            </h1>
            <p className="text-sm text-[#475569]">
              Bantu kami menyesuaikan rekomendasi jurusan, evaluasi target, dan rencana belajar adaptif setelah try out-mu.
            </p>
          </div>
          <Link
            href="/lms/paket"
            className="text-xs sm:text-sm font-bold text-[#64748B] hover:text-[#B91C1C] shrink-0"
          >
            Lewati &amp; Langsung Pilih Paket →
          </Link>
        </div>

        {loading || !planner ? (
          <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Menyiapkan formulir profil dan minat...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            {/* Main Form Card (Single Clean Surface) */}
            <div className="lg:col-span-8 bg-white rounded-3xl p-6 sm:p-8 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-6">
              {/* Step 1: Decision Node "Sudah punya target kuliah?" */}
              <div className="space-y-3">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                  Langkah 1 dari 2
                </p>
                <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A]">
                  Apakah kamu sudah punya target jurusan kuliah?
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setHasTarget('TARGETED');
                      setErrorText(null);
                    }}
                    className={`min-h-[82px] text-left rounded-2xl border-2 p-4 transition-colors cursor-pointer ${
                      hasTarget === 'TARGETED'
                        ? 'border-[#B91C1C] bg-[#FFF5F5]'
                        : 'border-[#E2E8F0] bg-white hover:border-[#FECACA]'
                    }`}
                  >
                    <p className="text-sm font-extrabold text-[#0F172A]">
                      Sudah punya target
                    </p>
                    <p className="text-xs text-[#475569] mt-1">
                      Tentukan jurusan &amp; kampus incaran untuk memantau evaluasi kesiapan targetmu.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setHasTarget('UNDECIDED');
                      setErrorText(null);
                    }}
                    className={`min-h-[82px] text-left rounded-2xl border-2 p-4 transition-colors cursor-pointer ${
                      hasTarget === 'UNDECIDED'
                        ? 'border-[#B91C1C] bg-[#FFF5F5]'
                        : 'border-[#E2E8F0] bg-white hover:border-[#FECACA]'
                    }`}
                  >
                    <p className="text-sm font-extrabold text-[#0F172A]">
                      Belum, ingin eksplorasi minat
                    </p>
                    <p className="text-xs text-[#475569] mt-1">
                      Pilih bidang yang menarik bagimu dan dapatkan opsi jurusan untuk dieksplorasi.
                    </p>
                  </button>
                </div>
              </div>

              {/* Branch A: Sudah -> Tentukan Jurusan dan Kampus Target */}
              {hasTarget === 'TARGETED' && (
                <div className="pt-5 border-t border-[#F1F5F9] space-y-4">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                      Tentukan Jurusan &amp; Kampus Target
                    </p>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      Target ini dapat diubah kapan saja sesuai perkembangan belajarmu.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="onb-prog"
                        className="block text-xs font-bold text-[#334155] mb-1.5"
                      >
                        Jurusan / Program Studi Target *
                      </label>
                      <select
                        id="onb-prog"
                        value={targetProgramId}
                        onChange={(e) => setTargetProgramId(e.target.value)}
                        className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3 text-sm bg-white"
                      >
                        <option value="">Pilih jurusan target...</option>
                        {planner.programs_catalog.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.field})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="onb-campus-select"
                        className="block text-xs font-bold text-[#334155] mb-1.5"
                      >
                        Perguruan Tinggi / Kampus Impian (Opsional)
                      </label>
                      <select
                        id="onb-campus-select"
                        value={
                          customCampusMode
                            ? '__OTHER__'
                            : INDONESIAN_CAMPUS_OPTIONS.includes(targetInstitution)
                            ? targetInstitution
                            : ''
                        }
                        onChange={(e) => {
                          const v = e.target.value;
                          if (v === '__OTHER__') {
                            setCustomCampusMode(true);
                            setTargetInstitution('');
                          } else {
                            setCustomCampusMode(false);
                            setTargetInstitution(v);
                          }
                        }}
                        className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3 text-sm bg-white"
                      >
                        <option value="">Belum memilih universitas tertentu</option>
                        {INDONESIAN_CAMPUS_OPTIONS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                        <option value="__OTHER__">Kampus lainnya (ketik nama universitas)...</option>
                      </select>
                      {customCampusMode && (
                        <input
                          id="onb-campus"
                          type="text"
                          value={targetInstitution}
                          onChange={(e) => setTargetInstitution(e.target.value)}
                          placeholder="Ketik nama universitas / politeknik tujuanmu..."
                          className="mt-2 w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                        />
                      )}
                      <p className="text-[11px] text-[#64748B] mt-1">
                        Nama universitas atau perguruan tinggi tujuan kuliah (contoh: UI, ITB, UGM), bukan nilai skor.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Step 2: Minat Belajar & Preferensi (Shared for both Sudah & Belum) */}
              {hasTarget && (
                <div className="pt-5 border-t border-[#F1F5F9] space-y-5">
                  <div className="space-y-2.5">
                    <div>
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                        Langkah 2 dari 2 • {hasTarget === 'UNDECIDED' ? 'Eksplorasi Minat' : 'Minat & Target Belajar'}
                      </p>
                      <h3 className="text-base font-extrabold text-[#0F172A] mt-0.5">
                        Bidang apa yang paling menarik minatmu? (Pilih 1–4 topik)
                      </h3>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {planner.interest_tag_options.map((tag) => {
                        const active = selectedInterests.includes(tag);
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleInterest(tag)}
                            className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#0F172A] text-white'
                                : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#FEF2F2] hover:text-[#B91C1C]'
                            }`}
                          >
                            {active ? `✓ ${tag}` : tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Personal Study Rhythm */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label htmlFor="onb-year" className="block text-xs font-bold text-[#334155] mb-1">
                        Target Tahun Masuk
                      </label>
                      <input
                        id="onb-year"
                        type="number"
                        min={2025}
                        max={2032}
                        value={targetYear}
                        onChange={(e) => setTargetYear(Number(e.target.value) || 2027)}
                        className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm tabular-nums-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-score" className="block text-xs font-bold text-[#334155] mb-1">
                        Target Skor Try Out Pribadi
                      </label>
                      <input
                        id="onb-score"
                        type="number"
                        min={50}
                        max={100}
                        value={targetScore}
                        onChange={(e) => setTargetScore(Number(e.target.value) || 80)}
                        className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm tabular-nums-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="onb-hours" className="block text-xs font-bold text-[#334155] mb-1">
                        Waktu Belajar / Minggu (jam)
                      </label>
                      <input
                        id="onb-hours"
                        type="number"
                        min={1}
                        max={30}
                        value={weeklyHours}
                        onChange={(e) => setWeeklyHours(Number(e.target.value) || 4)}
                        className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm tabular-nums-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {errorText && (
                <div
                  role="alert"
                  className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs font-semibold text-[#B91C1C]"
                >
                  {errorText}
                </div>
              )}

              {/* Action Footer */}
              <div className="pt-3 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={saving || !hasTarget}
                  onClick={() => handleSaveAndContinue('/lms/paket')}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold cursor-pointer disabled:opacity-50 shadow-[0_6px_18px_rgba(185,28,28,0.22)]"
                >
                  {saving ? 'Menyimpan...' : 'Simpan & Pilih Paket Try Out →'}
                </button>
                <button
                  type="button"
                  disabled={saving || !hasTarget}
                  onClick={() => handleSaveAndContinue('/lms/profil-ai')}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-white hover:bg-[#FFF5F5] border border-[#CBD5E1] text-xs sm:text-sm font-bold text-[#0F172A] cursor-pointer disabled:opacity-50"
                >
                  Simpan &amp; Lihat Evaluasi Target
                </button>
              </div>
            </div>

            {/* Companion Column directly on canvas (no nested card borders) */}
            <aside className="lg:col-span-4 space-y-5 px-1">
              <div className="flex items-center gap-3.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={MASCOT_POSES.graduate}
                  alt="Maskot perencanaan studi Garuda Cerdas"
                  className="w-20 h-20 object-contain shrink-0"
                />
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-[#0F172A]">
                    Alur Persiapan SMA ke Kampus
                  </p>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    Semua data minat dan target bersifat opsional untuk membantumu belajar lebih terarah — bukan diagnosis psikologis ataupun penentu kelulusan.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#E2E8F0]">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#475569]">
                  Pratinjau Opsi Eksplorasi ({matchedPreviewPrograms.length})
                </p>
                <ul className="divide-y divide-[#E2E8F0] text-xs">
                  {matchedPreviewPrograms.map((p) => (
                    <li key={p.id} className="py-2.5 first:pt-0">
                      <p className="font-extrabold text-[#0F172A]">{p.name}</p>
                      <p className="text-[#64748B] mt-0.5">{p.field} • {p.related_subjects.join(', ')}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </aside>
          </div>
        )}
      </div>
    </AppShell>
  );
}
