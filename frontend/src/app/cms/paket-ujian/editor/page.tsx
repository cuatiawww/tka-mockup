'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { IconCheck, IconClose, IconPlus, IconSearch, IconTrash } from '@/components/Icons';
import { labelQBDifficulty, toneQBDifficulty } from '@/lib/question-bank-api';
import {
  apiPkgCreate,
  apiPkgGet,
  apiPkgGetMeta,
  apiPkgListPublishedQuestions,
  apiPkgPublishVersion,
  apiPkgUpdateVersion,
  FALLBACK_PKG_META,
  FALLBACK_PUBLISHED_POOL,
  formatRupiah,
  labelAccessType,
  loadLocalPackages,
  saveLocalPackages,
  type PkgAccessType,
  type PkgDetailDTO,
  type PkgMetaResponse,
  type PkgSavePayload,
  type PkgSectionType,
  type PublishedQuestionPoolItem,
} from '@/lib/tryout-packages-api';

interface SectionDraft {
  subject_id: string;
  section_type: PkgSectionType;
  target_count: number;
  question_version_ids: string[];
}

function toLocalDateTimeInput(iso: string | null | undefined): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return '';
  }
}

function PackageEditorInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editPackageId = searchParams.get('id');

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [meta, setMeta] = useState<PkgMetaResponse>(FALLBACK_PKG_META);
  const [pool, setPool] = useState<PublishedQuestionPoolItem[]>(FALLBACK_PUBLISHED_POOL);
  const [poolLoading, setPoolLoading] = useState(false);
  const [existing, setExisting] = useState<PkgDetailDTO | null>(null);
  const [loadingInit, setLoadingInit] = useState(Boolean(editPackageId));

  // Step 1: Informasi Paket
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [levelId, setLevelId] = useState('lv-sma');
  const [gradeId, setGradeId] = useState('gr-sma-12');
  const [academicYearId, setAcademicYearId] = useState('ay-2026');
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [maxAttempts, setMaxAttempts] = useState(1);

  // Step 2: Komposisi Soal (Blueprint + Pinned Published Questions)
  const [sections, setSections] = useState<SectionDraft[]>([
    { subject_id: 'matematika-wajib', section_type: 'REQUIRED', target_count: 4, question_version_ids: [] },
    { subject_id: 'bahasa-indonesia', section_type: 'REQUIRED', target_count: 3, question_version_ids: [] },
    { subject_id: 'bahasa-inggris', section_type: 'REQUIRED', target_count: 3, question_version_ids: [] },
  ]);
  const [addSubjectId, setAddSubjectId] = useState('');
  const [pickerSubject, setPickerSubject] = useState('ALL');
  const [pickerDifficulty, setPickerDifficulty] = useState('ALL');
  const [pickerQuery, setPickerQuery] = useState('');
  const [previewQuestion, setPreviewQuestion] = useState<PublishedQuestionPoolItem | null>(null);

  // Step 3: Akses & Publikasi
  const [accessType, setAccessType] = useState<PkgAccessType>('PILOT_FREE');
  const [priceIdr, setPriceIdr] = useState(0);
  const [accessDays, setAccessDays] = useState(30);
  const [opensAt, setOpensAt] = useState('');
  const [closesAt, setClosesAt] = useState('');
  const [showScoreImmediate, setShowScoreImmediate] = useState(true);
  const [showExplanationAfterSubmit, setShowExplanationAfterSubmit] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load metadata & existing draft if editing
  useEffect(() => {
    let active = true;
    (async () => {
      const mRes = await apiPkgGetMeta();
      const loadedMeta = mRes.ok ? mRes.data : FALLBACK_PKG_META;
      if (!active) return;
      setMeta(loadedMeta);

      if (editPackageId) {
        const pRes = await apiPkgGet(editPackageId);
        let found: PkgDetailDTO | null = null;
        if (pRes.ok) {
          found = pRes.data;
        } else {
          found = loadLocalPackages().find((p) => p.package_id === editPackageId) || null;
        }
        if (active && found) {
          setExisting(found);
          setTitle(found.title);
          setDescription(found.description || '');
          setLevelId(found.level_id);
          setGradeId(found.grade_id);
          setAcademicYearId(found.academic_year_id);
          setDurationMinutes(found.duration_minutes);
          setMaxAttempts(found.max_attempts);
          setAccessType(found.access_type);
          setPriceIdr(found.price_idr);
          setAccessDays(found.access_days);
          setOpensAt(toLocalDateTimeInput(found.opens_at));
          setClosesAt(toLocalDateTimeInput(found.closes_at));
          setShowScoreImmediate(found.release_policy?.show_score_immediately ?? true);
          setShowExplanationAfterSubmit(found.release_policy?.show_explanation_after_submit ?? true);
          setSections(
            found.sections.map((s) => ({
              subject_id: s.subject_id,
              section_type: s.section_type,
              target_count: s.target_count,
              question_version_ids: (s.items || []).map((it) => it.question_version_id),
            }))
          );
        }
        if (active) setLoadingInit(false);
      } else {
        const defaultLv = loadedMeta.levels.find((l) => l.code === 'SMA') || loadedMeta.levels[0];
        const defaultGr =
          loadedMeta.grades.find((g) => g.level_id === defaultLv?.id && g.grade_no === 12) ||
          loadedMeta.grades.find((g) => g.level_id === defaultLv?.id);
        const defaultAy =
          loadedMeta.academic_years.find((a) => a.is_default) || loadedMeta.academic_years[0];
        if (defaultLv) setLevelId(defaultLv.id);
        if (defaultGr) setGradeId(defaultGr.id);
        if (defaultAy) setAcademicYearId(defaultAy.id);
      }
    })();
    return () => {
      active = false;
    };
  }, [editPackageId]);

  // Fetch PUBLISHED GC-05 question pool for selected level
  const loadPublishedPool = useCallback(async () => {
    setPoolLoading(true);
    const res = await apiPkgListPublishedQuestions({
      level_id: levelId,
      subject_id: pickerSubject !== 'ALL' ? pickerSubject : undefined,
      difficulty: pickerDifficulty !== 'ALL' ? pickerDifficulty : undefined,
      query: pickerQuery.trim() || undefined,
      limit: 100,
    });
    if (res.ok) {
      setPool(res.data.items);
    } else {
      const qLower = pickerQuery.trim().toLowerCase();
      setPool(
        FALLBACK_PUBLISHED_POOL.filter((item) => {
          if (levelId && item.level_id !== levelId) return false;
          if (pickerSubject !== 'ALL' && item.subject_id !== pickerSubject) return false;
          if (pickerDifficulty !== 'ALL' && item.difficulty !== pickerDifficulty) return false;
          if (qLower) {
            const hay = `${item.code} ${item.stem_text} ${item.subject_name}`.toLowerCase();
            if (!hay.includes(qLower)) return false;
          }
          return true;
        })
      );
    }
    setPoolLoading(false);
  }, [levelId, pickerDifficulty, pickerQuery, pickerSubject]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadPublishedPool();
    }, 150);
    return () => clearTimeout(t);
  }, [loadPublishedPool]);

  const selectedLevel = useMemo(
    () => meta.levels.find((l) => l.id === levelId) || null,
    [levelId, meta.levels]
  );
  const filteredGrades = useMemo(
    () => meta.grades.filter((g) => g.level_id === levelId),
    [levelId, meta.grades]
  );
  const activeGradeId = useMemo(() => {
    if (filteredGrades.some((g) => g.id === gradeId)) return gradeId;
    return filteredGrades[0]?.id || '';
  }, [filteredGrades, gradeId]);
  const selectedGrade = filteredGrades.find((g) => g.id === activeGradeId);
  const selectedAy = meta.academic_years.find((a) => a.id === academicYearId);

  const eligibleSubjects = useMemo(() => {
    if (!selectedLevel) return meta.subjects;
    return meta.subjects.filter((s) =>
      selectedLevel.code === 'SMA'
        ? s.jenjang.includes('SMA_SMK') || s.jenjang.includes('SMA')
        : s.jenjang.includes(selectedLevel.code)
    );
  }, [meta.subjects, selectedLevel]);

  const subjectMap = useMemo(() => new Map(meta.subjects.map((s) => [s.id, s])), [meta.subjects]);

  const availableSubjectsToAdd = useMemo(
    () => eligibleSubjects.filter((s) => !sections.some((sec) => sec.subject_id === s.id)),
    [eligibleSubjects, sections]
  );

  const selectedVersionSet = useMemo(() => {
    const set = new Set<string>();
    sections.forEach((s) => s.question_version_ids.forEach((id) => set.add(id)));
    return set;
  }, [sections]);

  const totalTarget = useMemo(
    () => sections.reduce((acc, s) => acc + Math.max(1, s.target_count), 0),
    [sections]
  );
  const totalSelected = selectedVersionSet.size;

  const handleLevelChange = (nextLvId: string) => {
    setLevelId(nextLvId);
    const nextGr = meta.grades.find((g) => g.level_id === nextLvId);
    if (nextGr) setGradeId(nextGr.id);
    const nextLv = meta.levels.find((l) => l.id === nextLvId);
    const nextSubjs = meta.subjects.filter((s) =>
      nextLv?.code === 'SMA'
        ? s.jenjang.includes('SMA_SMK') || s.jenjang.includes('SMA')
        : s.jenjang.includes(nextLv?.code || '')
    );
    setSections(
      nextSubjs.slice(0, 3).map((s) => ({
        subject_id: s.id,
        section_type: s.category === 'pilihan' ? 'ELECTIVE' : 'REQUIRED',
        target_count: 3,
        question_version_ids: [],
      }))
    );
    setPickerSubject('ALL');
  };

  const handleAddSection = () => {
    const targetSubj = addSubjectId || availableSubjectsToAdd[0]?.id;
    if (!targetSubj) return;
    const subjObj = subjectMap.get(targetSubj);
    setSections((prev) => [
      ...prev,
      {
        subject_id: targetSubj,
        section_type: subjObj?.category === 'pilihan' ? 'ELECTIVE' : 'REQUIRED',
        target_count: 3,
        question_version_ids: [],
      },
    ]);
    setAddSubjectId('');
  };

  const handleRemoveSection = (subjId: string) => {
    setSections((prev) => prev.filter((s) => s.subject_id !== subjId));
  };

  const handleSectionTargetChange = (subjId: string, count: number) => {
    const safe = Math.max(1, Math.min(100, Number(count) || 1));
    setSections((prev) =>
      prev.map((s) => (s.subject_id === subjId ? { ...s, target_count: safe } : s))
    );
  };

  const handleSectionTypeChange = (subjId: string, section_type: PkgSectionType) => {
    setSections((prev) =>
      prev.map((s) => (s.subject_id === subjId ? { ...s, section_type } : s))
    );
  };

  const togglePoolQuestion = (q: PublishedQuestionPoolItem) => {
    setSections((prev) => {
      const idx = prev.findIndex((s) => s.subject_id === q.subject_id);
      if (idx === -1) {
        // Automatically add section if teacher checks a question from a subject not yet in blueprint
        return [
          ...prev,
          {
            subject_id: q.subject_id,
            section_type:
              subjectMap.get(q.subject_id)?.category === 'pilihan' ? 'ELECTIVE' : 'REQUIRED',
            target_count: 1,
            question_version_ids: [q.version_id],
          },
        ];
      }
      return prev.map((sec, i) => {
        if (i !== idx) return sec;
        const exists = sec.question_version_ids.includes(q.version_id);
        return {
          ...sec,
          question_version_ids: exists
            ? sec.question_version_ids.filter((id) => id !== q.version_id)
            : [...sec.question_version_ids, q.version_id],
        };
      });
    });
  };

  // Real-time Validation Checklist
  const validationChecks = useMemo(() => {
    const infoOk = title.trim().length >= 3 && Boolean(levelId && activeGradeId && academicYearId);
    const blueprintSectionsOk = sections.length > 0;
    const blueprintFilledOk =
      blueprintSectionsOk &&
      sections.every((s) => s.question_version_ids.length === s.target_count);
    const accessOk =
      durationMinutes >= 5 &&
      maxAttempts >= 1 &&
      accessDays >= 1 &&
      (accessType !== 'PILOT_FREE' || priceIdr === 0) &&
      (accessType !== 'PAID' || priceIdr > 0) &&
      (!opensAt || !closesAt || new Date(opensAt).getTime() < new Date(closesAt).getTime());

    return [
      { key: 'info', label: 'Informasi paket, jenjang, kelas & tahun ajaran lengkap', ok: infoOk },
      {
        key: 'bp',
        label: `Komposisi soal cocok dengan blueprint (${totalSelected}/${totalTarget} soal)`,
        ok: blueprintFilledOk,
      },
      {
        key: 'pub',
        label: 'Seluruh soal dipilih dari Bank Soal berstatus Terbit',
        ok: totalSelected > 0,
      },
      { key: 'access', label: 'Durasi, batas percobaan, harga & jadwal akses valid', ok: accessOk },
    ];
  }, [
    academicYearId,
    accessDays,
    accessType,
    activeGradeId,
    closesAt,
    durationMinutes,
    levelId,
    maxAttempts,
    opensAt,
    priceIdr,
    sections,
    title,
    totalSelected,
    totalTarget,
  ]);

  const allValid = validationChecks.every((c) => c.ok);

  const handleSave = async (publishAfterSave: boolean) => {
    setError(null);
    if (title.trim().length < 3) {
      setError('Judul paket try out minimal 3 karakter.');
      setStep(1);
      return;
    }
    if (sections.length === 0) {
      setError('Tambahkan minimal 1 mata pelajaran pada Blueprint Paket.');
      setStep(2);
      return;
    }
    if (accessType === 'PAID' && priceIdr <= 0) {
      setError('Paket Berbayar harus memiliki harga lebih dari Rp0.');
      setStep(3);
      return;
    }
    if (opensAt && closesAt && new Date(opensAt) >= new Date(closesAt)) {
      setError('Jadwal buka harus lebih awal dari jadwal tutup.');
      setStep(3);
      return;
    }
    if (publishAfterSave && !allValid) {
      setError('Lengkapi seluruh syarat validasi konfigurasi sebelum mempublikasikan paket.');
      setStep(3);
      return;
    }

    setSubmitting(true);
    const payload: PkgSavePayload = {
      title: title.trim(),
      description: description.trim() || null,
      level_id: levelId,
      grade_id: activeGradeId,
      academic_year_id: academicYearId,
      access_type: accessType,
      price_idr: accessType === 'PILOT_FREE' ? 0 : Math.max(0, Math.round(priceIdr)),
      duration_seconds: Math.max(60, Math.round(durationMinutes) * 60),
      max_attempts: Math.max(1, Math.round(maxAttempts)),
      opens_at: opensAt ? new Date(opensAt).toISOString() : null,
      closes_at: closesAt ? new Date(closesAt).toISOString() : null,
      access_days: Math.max(1, Math.round(accessDays)),
      selection_mode: 'FIXED',
      scoring_policy: 'EXACT_MATCH_V1',
      release_policy: {
        show_score_immediately: showScoreImmediate,
        show_explanation_after_submit: showExplanationAfterSubmit,
        hide_key_during_exam: true,
      },
      sections: sections.map((s, idx) => ({
        subject_id: s.subject_id,
        section_type: s.section_type,
        position: idx + 1,
        target_count: s.target_count,
        items: s.question_version_ids.map((qvid, qIdx) => ({
          question_version_id: qvid,
          position: qIdx + 1,
          points: 10,
        })),
      })),
      revision_no: existing?.revision_no,
    };

    const saveRes = existing
      ? await apiPkgUpdateVersion(existing.version_id, payload)
      : await apiPkgCreate(payload);

    if (saveRes.ok) {
      if (publishAfterSave) {
        const pubRes = await apiPkgPublishVersion(saveRes.data.version_id, saveRes.data.revision_no);
        if (!pubRes.ok) {
          setError(pubRes.detail);
          setExisting(saveRes.data);
          setSubmitting(false);
          return;
        }
        router.push(`/cms/paket-ujian/${pubRes.data.package_id}?published=1`);
        return;
      }
      router.push(`/cms/paket-ujian/${saveRes.data.package_id}?saved=1`);
      return;
    }

    // Offline local fallback
    if (saveRes.unreachable) {
      const list = loadLocalPackages();
      const nowIso = new Date().toISOString();
      const pkgId = existing?.package_id || `pkg-local-${Date.now().toString(36)}`;
      const verId = existing?.version_id || `${pkgId}-v1`;
      const code =
        existing?.code ||
        `PKG-${selectedLevel?.code || 'SMA'}-${String(list.length + 1).padStart(3, '0')}`;
      const poolMap = new Map(pool.map((p) => [p.version_id, p]));

      const savedObj: PkgDetailDTO = {
        package_id: pkgId,
        version_id: verId,
        code,
        slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
        version_no: existing?.version_no || 1,
        revision_no: (existing?.revision_no || 0) + 1,
        status: publishAfterSave ? 'PUBLISHED' : 'DRAFT',
        title: payload.title,
        description: payload.description || '',
        level_id: levelId,
        level_code: selectedLevel?.code || 'SMA',
        level_name: selectedLevel?.name || 'SMA / MA / SMK',
        grade_id: activeGradeId,
        grade_no: selectedGrade?.grade_no || 12,
        grade_name: selectedGrade?.name || 'Kelas 12',
        academic_year_id: academicYearId,
        academic_year_label: selectedAy?.label || '2026/2027',
        access_type: payload.access_type,
        price_idr: payload.price_idr,
        duration_seconds: payload.duration_seconds,
        duration_minutes: durationMinutes,
        max_attempts: payload.max_attempts,
        opens_at: payload.opens_at || null,
        closes_at: payload.closes_at || null,
        access_days: payload.access_days,
        selection_mode: 'FIXED',
        scoring_policy: 'EXACT_MATCH_V1',
        release_policy: payload.release_policy,
        total_target: totalTarget,
        total_selected: totalSelected,
        grants_count: existing?.grants_count || 0,
        published_at: publishAfterSave ? nowIso : null,
        created_at: existing?.created_at || nowIso,
        updated_at: nowIso,
        sections: sections.map((s, idx) => {
          const subj = subjectMap.get(s.subject_id);
          return {
            id: `sec-${idx + 1}`,
            subject_id: s.subject_id,
            subject_code: subj?.code || s.subject_id,
            subject_name: subj?.name || s.subject_id,
            section_type: s.section_type,
            position: idx + 1,
            target_count: s.target_count,
            selected_count: s.question_version_ids.length,
            items: s.question_version_ids.map((qvid, qi) => {
              const q = poolMap.get(qvid);
              return {
                id: `it-${idx}-${qi}`,
                question_version_id: qvid,
                question_id: q?.question_id || qvid,
                code: q?.code || `SOAL-${qi + 1}`,
                version_no: q?.version_no || 1,
                status: 'PUBLISHED',
                difficulty: q?.difficulty || 'MEDIUM',
                question_type: q?.question_type || 'SINGLE_CHOICE',
                stem_preview: q?.stem_text || '',
                position: qi + 1,
                points: 10,
              };
            }),
          };
        }),
        versions: [
          {
            version_id: verId,
            version_no: existing?.version_no || 1,
            status: publishAfterSave ? 'PUBLISHED' : 'DRAFT',
            price_idr: payload.price_idr,
            updated_at: nowIso,
            published_at: publishAfterSave ? nowIso : null,
          },
        ],
        publication_logs: existing?.publication_logs || [],
      };

      const nextList = existing
        ? list.map((p) => (p.package_id === pkgId ? savedObj : p))
        : [savedObj, ...list];
      saveLocalPackages(nextList);
      router.push(`/cms/paket-ujian/${pkgId}?${publishAfterSave ? 'published=1' : 'saved=1'}`);
      return;
    }

    setError(saveRes.detail);
    setSubmitting(false);
  };

  if (loadingInit) {
    return <div className="p-8 text-sm text-[#64748B]">Memuat editor paket try out...</div>;
  }

  const stepsMeta: Array<{ num: 1 | 2 | 3; label: string }> = [
    { num: 1, label: 'Informasi Paket' },
    { num: 2, label: 'Komposisi Soal' },
    { num: 3, label: 'Akses & Publikasi' },
  ];

  return (
    <div className="space-y-6 pb-10">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
        <div>
          <Link
            href="/cms/paket-ujian"
            className="text-xs font-bold text-[#B91C1C] hover:underline inline-block mb-1"
          >
            ← Kembali ke Daftar Paket Try Out
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            {existing ? `Sunting Paket: ${existing.code}` : 'Buat Paket Try Out'}
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Susun paket try out secara terstruktur dari informasi dasar, komposisi soal terbit, hingga aturan akses.
          </p>
        </div>
      </div>

      {/* Horizontal 3-Step Stepper */}
      <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-5 py-1">
        {stepsMeta.map((s, idx) => {
          const active = step === s.num;
          const done = step > s.num;
          return (
            <React.Fragment key={s.num}>
              <button
                type="button"
                onClick={() => setStep(s.num)}
                className="inline-flex items-center gap-2.5 cursor-pointer group"
              >
                <span
                  className={`w-8 h-8 rounded-full text-xs font-extrabold inline-flex items-center justify-center transition-colors ${
                    active
                      ? 'bg-[#B91C1C] text-white shadow-xs'
                      : done
                      ? 'bg-[#0F766E] text-white'
                      : 'bg-white border border-[#CBD5E1] text-[#64748B] group-hover:border-[#0F172A]'
                  }`}
                >
                  {done ? <IconCheck className="w-4 h-4" /> : s.num}
                </span>
                <span
                  className={`text-xs sm:text-sm font-bold ${
                    active ? 'text-[#B91C1C]' : done ? 'text-[#0F172A]' : 'text-[#64748B]'
                  }`}
                >
                  {s.label}
                </span>
              </button>
              {idx < stepsMeta.length - 1 && (
                <span
                  className={`hidden sm:block w-16 lg:w-24 h-0.5 rounded-full ${
                    step > s.num ? 'bg-[#B91C1C]' : 'bg-[#CBD5E1]'
                  }`}
                  aria-hidden="true"
                />
              )}
            </React.Fragment>
          );
        })}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-semibold text-[#B91C1C]"
        >
          {error}
        </div>
      )}

      {/* 2-Column Workspace: Left Ringkasan Paket + Right Active Step */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Sticky Summary */}
        <aside className="xl:col-span-4 xl:sticky xl:top-4 bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 divide-y divide-[#F1F5F9]">
          <div className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#64748B]">
                Ringkasan Paket
              </p>
              <span className="px-2.5 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-[11px] font-bold">
                {labelAccessType(accessType)}
              </span>
            </div>
            <h2 className="text-lg font-extrabold text-[#0F172A] leading-snug">
              {title.trim() || 'Nama Paket Belum Diisi'}
            </h2>
            {description.trim() && (
              <p className="text-xs text-[#64748B] line-clamp-3 leading-relaxed">{description}</p>
            )}
          </div>

          <dl className="p-5 space-y-3 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[#64748B]">Jenjang</dt>
              <dd className="font-extrabold text-[#0F172A]">{selectedLevel?.name || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#64748B]">Kelas</dt>
              <dd className="font-extrabold text-[#0F172A]">{selectedGrade?.name || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#64748B]">Tahun Ajaran</dt>
              <dd className="font-extrabold text-[#0F172A]">{selectedAy?.label || '—'}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#64748B]">Durasi Pengerjaan</dt>
              <dd className="font-extrabold text-[#0F172A] tabular-nums-mono">
                {durationMinutes} menit
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#64748B]">Komposisi Soal</dt>
              <dd
                className={`font-extrabold tabular-nums-mono ${
                  totalSelected === totalTarget && totalTarget > 0
                    ? 'text-[#047857]'
                    : 'text-[#B45309]'
                }`}
              >
                {totalSelected} / {totalTarget} soal
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#64748B]">Batas Percobaan</dt>
              <dd className="font-extrabold text-[#0F172A] tabular-nums-mono">
                {maxAttempts}x • {accessDays} hari
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[#64748B]">Harga</dt>
              <dd className="font-extrabold text-[#B91C1C] tabular-nums-mono">
                {formatRupiah(accessType === 'PILOT_FREE' ? 0 : priceIdr)}
              </dd>
            </div>
          </dl>

          <div className="p-5 space-y-2.5">
            <p className="text-xs font-extrabold text-[#0F172A]">Checklist Siap Terbit</p>
            <ul className="space-y-2">
              {validationChecks.map((c) => (
                <li key={c.key} className="flex items-start gap-2 text-xs">
                  <span
                    className={`w-4 h-4 mt-0.5 rounded-full inline-flex items-center justify-center shrink-0 ${
                      c.ok ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#FFFBEB] text-[#B45309]'
                    }`}
                  >
                    {c.ok ? <IconCheck className="w-3 h-3" /> : <span className="text-[10px] font-bold">!</span>}
                  </span>
                  <span className={c.ok ? 'text-[#334155]' : 'text-[#64748B]'}>{c.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>

        {/* Right Main Step Canvas */}
        <div className="xl:col-span-8 space-y-5">
          {/* STEP 1: Informasi Paket */}
          {step === 1 && (
            <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-6 sm:p-7 space-y-5">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F172A]">1. Informasi Paket</h2>
                <p className="text-xs text-[#64748B]">
                  Tentukan identitas paket, sasaran jenjang/kelas, serta durasi pengerjaan siswa.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label htmlFor="pkg-title" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Nama Paket Try Out <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="pkg-title"
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Contoh: Pilot SMA Diagnostik — Gelombang 1"
                    className="w-full min-h-[44px] px-4 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                  />
                </div>

                <div>
                  <label htmlFor="pkg-desc" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Deskripsi &amp; Tujuan Paket
                  </label>
                  <textarea
                    id="pkg-desc"
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Jelaskan cakupan mata pelajaran dan tujuan evaluasi paket try out ini..."
                    className="w-full px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label htmlFor="pkg-lv" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                      Jenjang <span className="text-[#B91C1C]">*</span>
                    </label>
                    <select
                      id="pkg-lv"
                      value={levelId}
                      onChange={(e) => handleLevelChange(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                    >
                      {meta.levels.map((lv) => (
                        <option key={lv.id} value={lv.id}>
                          {lv.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="pkg-gr" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                      Kelas <span className="text-[#B91C1C]">*</span>
                    </label>
                    <select
                      id="pkg-gr"
                      value={activeGradeId}
                      onChange={(e) => setGradeId(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                    >
                      {filteredGrades.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="pkg-ay" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                      Tahun Ajaran <span className="text-[#B91C1C]">*</span>
                    </label>
                    <select
                      id="pkg-ay"
                      value={academicYearId}
                      onChange={(e) => setAcademicYearId(e.target.value)}
                      className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                    >
                      {meta.academic_years.map((ay) => (
                        <option key={ay.id} value={ay.id}>
                          {ay.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="pkg-dur" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                      Durasi Pengerjaan (menit) <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="pkg-dur"
                      type="number"
                      min={5}
                      max={300}
                      value={durationMinutes}
                      onChange={(e) => setDurationMinutes(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white tabular-nums-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="pkg-att" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                      Maksimal Percobaan (Attempt) <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="pkg-att"
                      type="number"
                      min={1}
                      max={20}
                      value={maxAttempts}
                      onChange={(e) => setMaxAttempts(Number(e.target.value))}
                      className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white tabular-nums-mono"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleSave(false)}
                  className="min-h-[44px] px-5 py-2 rounded-full border border-[#CBD5E1] bg-white hover:border-[#0F172A] text-sm font-bold text-[#0F172A] cursor-pointer"
                >
                  Simpan Draft
                </button>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="tka-btn min-h-[44px] px-6 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold cursor-pointer"
                >
                  Lanjut: Komposisi Soal →
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Komposisi Soal (Blueprint + Pilih Soal Terbit GC-05) */}
          {step === 2 && (
            <div className="space-y-5">
              {/* Blueprint Paket */}
              <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-extrabold text-[#0F172A]">Blueprint Paket</h2>
                    <p className="text-xs text-[#64748B]">
                      Atur mata pelajaran dan target jumlah soal yang harus dipenuhi pada paket ini.
                    </p>
                  </div>
                  {availableSubjectsToAdd.length > 0 && (
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Pilih mapel untuk ditambahkan"
                        value={addSubjectId || availableSubjectsToAdd[0]?.id || ''}
                        onChange={(e) => setAddSubjectId(e.target.value)}
                        className="min-h-[38px] px-3 py-1.5 text-xs rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                      >
                        {availableSubjectsToAdd.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleAddSection}
                        className="min-h-[38px] inline-flex items-center gap-1 px-3.5 py-1.5 rounded-xl bg-[#0F172A] hover:bg-[#B91C1C] text-white text-xs font-bold cursor-pointer"
                      >
                        <IconPlus className="w-3.5 h-3.5" />
                        <span>Tambah Mapel</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#64748B]">
                        <th className="py-2.5 px-3 font-extrabold">Mata Pelajaran</th>
                        <th className="py-2.5 px-3 font-extrabold">Kategori</th>
                        <th className="py-2.5 px-3 font-extrabold text-center">Target Soal</th>
                        <th className="py-2.5 px-3 font-extrabold text-center">Terpilih</th>
                        <th className="py-2.5 px-2 text-right font-extrabold">Hapus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {sections.map((sec) => {
                        const subj = subjectMap.get(sec.subject_id);
                        const filled = sec.question_version_ids.length;
                        const matched = filled === sec.target_count;
                        return (
                          <tr key={sec.subject_id}>
                            <td className="py-3 px-3 font-bold text-[#0F172A]">
                              {subj?.name || sec.subject_id}
                            </td>
                            <td className="py-3 px-3">
                              <select
                                value={sec.section_type}
                                onChange={(e) =>
                                  handleSectionTypeChange(
                                    sec.subject_id,
                                    e.target.value as PkgSectionType
                                  )
                                }
                                className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] text-xs font-semibold bg-[#F8FAFC]"
                              >
                                <option value="REQUIRED">Wajib</option>
                                <option value="ELECTIVE">Pilihan</option>
                              </select>
                            </td>
                            <td className="py-3 px-3 text-center">
                              <input
                                type="number"
                                min={1}
                                max={100}
                                value={sec.target_count}
                                onChange={(e) =>
                                  handleSectionTargetChange(sec.subject_id, Number(e.target.value))
                                }
                                className="w-16 min-h-[34px] text-center rounded-lg border border-[#CBD5E1] font-extrabold tabular-nums-mono"
                              />
                            </td>
                            <td className="py-3 px-3 text-center">
                              <span
                                className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-extrabold tabular-nums-mono ${
                                  matched
                                    ? 'bg-[#ECFDF5] text-[#047857]'
                                    : filled > sec.target_count
                                    ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                    : 'bg-[#FFFBEB] text-[#B45309]'
                                }`}
                              >
                                {filled} / {sec.target_count}
                              </span>
                            </td>
                            <td className="py-3 px-2 text-right">
                              <button
                                type="button"
                                onClick={() => handleRemoveSection(sec.subject_id)}
                                aria-label={`Hapus ${subj?.name || sec.subject_id}`}
                                className="w-8 h-8 rounded-lg hover:bg-[#FEF2F2] text-[#94A3B8] hover:text-[#B91C1C] inline-flex items-center justify-center cursor-pointer"
                              >
                                <IconTrash className="w-4 h-4" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot>
                      <tr className="bg-[#FFF6F6] border-t border-[#FECACA]/60">
                        <td colSpan={2} className="py-3 px-3 font-extrabold text-[#0F172A]">
                          Total Soal
                        </td>
                        <td className="py-3 px-3 text-center font-extrabold text-[#0F172A] tabular-nums-mono">
                          {totalTarget}
                        </td>
                        <td className="py-3 px-3 text-center font-extrabold text-[#B91C1C] tabular-nums-mono">
                          {totalSelected}
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>

              {/* Pilih Soal untuk Paket (Published GC-05 Pool) */}
              <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-6 space-y-4">
                <div>
                  <h2 className="text-base font-extrabold text-[#0F172A]">Pilih Soal untuk Paket</h2>
                  <p className="text-xs text-[#64748B]">
                    Pilih soal dari Bank Soal yang sudah diterbitkan. Hanya soal berstatus{' '}
                    <span className="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#047857] font-bold">
                      Terbit
                    </span>{' '}
                    yang dapat dimasukkan ke paket.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <select
                    aria-label="Filter mapel bank soal"
                    value={pickerSubject}
                    onChange={(e) => setPickerSubject(e.target.value)}
                    className="min-h-[40px] px-3 py-1.5 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                  >
                    <option value="ALL">Semua Mapel ({selectedLevel?.code || 'Semua'})</option>
                    {eligibleSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filter kesulitan soal"
                    value={pickerDifficulty}
                    onChange={(e) => setPickerDifficulty(e.target.value)}
                    className="min-h-[40px] px-3 py-1.5 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
                  >
                    <option value="ALL">Semua Kesulitan</option>
                    <option value="EASY">Mudah</option>
                    <option value="MEDIUM">Sedang</option>
                    <option value="HARD">Sulit</option>
                  </select>

                  <div className="relative">
                    <IconSearch className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={pickerQuery}
                      onChange={(e) => setPickerQuery(e.target.value)}
                      placeholder="Cari kode soal..."
                      className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white"
                    />
                  </div>
                </div>

                {poolLoading ? (
                  <p className="text-xs text-[#64748B] py-6 text-center">
                    Memuat soal terbit dari Bank Soal...
                  </p>
                ) : pool.length === 0 ? (
                  <div className="py-8 text-center space-y-2">
                    <p className="text-sm font-bold text-[#0F172A]">
                      Belum ada soal berstatus Terbit yang cocok dengan filter ini.
                    </p>
                    <Link
                      href="/cms/bank-soal"
                      className="text-xs font-bold text-[#B91C1C] hover:underline"
                    >
                      Buka Bank Soal untuk menerbitkan soal →
                    </Link>
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-[#E2E8F0] rounded-2xl">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                          <th className="py-2.5 px-3 w-10 text-center">Pilih</th>
                          <th className="py-2.5 px-3 font-extrabold">Kode</th>
                          <th className="py-2.5 px-2 font-extrabold">Versi</th>
                          <th className="py-2.5 px-3 font-extrabold">Mapel</th>
                          <th className="py-2.5 px-2.5 font-extrabold">Kesulitan</th>
                          <th className="py-2.5 px-2.5 font-extrabold">Status</th>
                          <th className="py-2.5 px-3 font-extrabold text-right">Lihat</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {pool.map((q) => {
                          const checked = selectedVersionSet.has(q.version_id);
                          return (
                            <tr
                              key={q.version_id}
                              onClick={() => togglePoolQuestion(q)}
                              className={`cursor-pointer transition-colors ${
                                checked ? 'bg-[#FEF2F2]/60' : 'hover:bg-[#F8FAFC]'
                              }`}
                            >
                              <td className="py-3 px-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => togglePoolQuestion(q)}
                                  onClick={(e) => e.stopPropagation()}
                                  aria-label={`Pilih soal ${q.code}`}
                                  className="w-4 h-4 accent-[#B91C1C] cursor-pointer"
                                />
                              </td>
                              <td className="py-3 px-3 font-extrabold text-[#0F172A] tabular-nums-mono whitespace-nowrap">
                                {q.code}
                              </td>
                              <td className="py-3 px-2 whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded-md bg-[#EFF6FF] text-[#1D4ED8] text-[11px] font-bold">
                                  v{q.version_no}
                                </span>
                              </td>
                              <td className="py-3 px-3 font-semibold text-[#334155]">
                                <p>{q.subject_name}</p>
                                <p className="text-[11px] text-[#64748B] line-clamp-1 max-w-[220px]">
                                  {q.stem_text}
                                </p>
                              </td>
                              <td className="py-3 px-2.5 whitespace-nowrap">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${toneQBDifficulty(
                                    q.difficulty
                                  )}`}
                                >
                                  {labelQBDifficulty(q.difficulty)}
                                </span>
                              </td>
                              <td className="py-3 px-2.5 whitespace-nowrap">
                                <span className="inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#ECFDF5] text-[#047857]">
                                  Terbit
                                </span>
                              </td>
                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setPreviewQuestion(q);
                                  }}
                                  className="text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
                                >
                                  Pratinjau
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="pt-4 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="min-h-[42px] px-4 py-2 rounded-full border border-[#CBD5E1] bg-white text-xs sm:text-sm font-bold text-[#334155] cursor-pointer"
                  >
                    ← Informasi Paket
                  </button>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSave(false)}
                      className="min-h-[42px] px-5 py-2 rounded-full border border-[#0F172A] bg-white hover:bg-[#F8FAFC] text-xs sm:text-sm font-bold text-[#0F172A] cursor-pointer"
                    >
                      Simpan Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="tka-btn min-h-[42px] px-6 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
                    >
                      Tinjau &amp; Akses →
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Akses & Publikasi */}
          {step === 3 && (
            <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-6 sm:p-7 space-y-5">
              <div>
                <h2 className="text-lg font-extrabold text-[#0F172A]">3. Akses &amp; Publikasi</h2>
                <p className="text-xs text-[#64748B]">
                  Atur model akses, harga (IDR), jadwal ketersediaan (WIB), dan kebijakan tampilan hasil.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label htmlFor="pkg-acc" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Model Akses <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    id="pkg-acc"
                    value={accessType}
                    onChange={(e) => {
                      const next = e.target.value as PkgAccessType;
                      setAccessType(next);
                      if (next === 'PILOT_FREE') setPriceIdr(0);
                      if (next === 'PAID' && priceIdr === 0) setPriceIdr(25000);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                  >
                    <option value="PILOT_FREE">Gratis Pilot</option>
                    <option value="VOUCHER">Voucher Mitra / Sekolah</option>
                    <option value="PAID">Berbayar</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="pkg-price" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Harga Paket (Rp)
                  </label>
                  <input
                    id="pkg-price"
                    type="number"
                    min={0}
                    step={1000}
                    disabled={accessType === 'PILOT_FREE'}
                    value={accessType === 'PILOT_FREE' ? 0 : priceIdr}
                    onChange={(e) => setPriceIdr(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white disabled:bg-[#F8FAFC] tabular-nums-mono"
                  />
                </div>

                <div>
                  <label htmlFor="pkg-days" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Masa Berlaku Akses (hari)
                  </label>
                  <input
                    id="pkg-days"
                    type="number"
                    min={1}
                    max={365}
                    value={accessDays}
                    onChange={(e) => setAccessDays(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white tabular-nums-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="pkg-open" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Jadwal Buka (WIB) <span className="text-[#94A3B8] font-normal">(opsional)</span>
                  </label>
                  <input
                    id="pkg-open"
                    type="datetime-local"
                    value={opensAt}
                    onChange={(e) => setOpensAt(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="pkg-close" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Jadwal Tutup (WIB) <span className="text-[#94A3B8] font-normal">(opsional)</span>
                  </label>
                  <input
                    id="pkg-close"
                    type="datetime-local"
                    value={closesAt}
                    onChange={(e) => setClosesAt(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                  />
                </div>
              </div>

              <div className="pt-2 space-y-2.5">
                <p className="text-xs font-extrabold text-[#0F172A]">Kebijakan Penilaian &amp; Pembahasan</p>
                <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showScoreImmediate}
                    onChange={(e) => setShowScoreImmediate(e.target.checked)}
                    className="w-4 h-4 accent-[#B91C1C]"
                  />
                  <span>Tampilkan skor akhir segera setelah siswa menyelesaikan try out</span>
                </label>
                <label className="flex items-center gap-2.5 text-sm text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showExplanationAfterSubmit}
                    onChange={(e) => setShowExplanationAfterSubmit(e.target.checked)}
                    className="w-4 h-4 accent-[#B91C1C]"
                  />
                  <span>Buka pembahasan soal setelah pengiriman jawaban (kunci tetap tersembunyi selama ujian)</span>
                </label>
              </div>

              <div className="pt-5 border-t border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="min-h-[44px] px-4 py-2 rounded-full border border-[#CBD5E1] bg-white text-sm font-bold text-[#334155] cursor-pointer"
                >
                  ← Komposisi Soal
                </button>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSave(false)}
                    className="min-h-[44px] px-5 py-2 rounded-full border border-[#0F172A] bg-white hover:bg-[#F8FAFC] text-sm font-bold text-[#0F172A] disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan Draft'}
                  </button>
                  <button
                    type="button"
                    disabled={submitting || !allValid}
                    onClick={() => handleSave(true)}
                    className="tka-btn min-h-[44px] px-6 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? 'Memproses...' : 'Simpan & Publikasikan'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Quick Question Preview Modal */}
      {previewQuestion && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/50"
            onClick={() => setPreviewQuestion(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Pratinjau Soal Terbit"
            className="tka-modal-panel relative z-10 w-full max-w-xl max-h-[85vh] bg-white rounded-3xl shadow-2xl border border-[#E2E8F0] flex flex-col overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#F1F5F9] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A] tabular-nums-mono">
                  {previewQuestion.code} • v{previewQuestion.version_no}
                </h3>
                <p className="text-xs text-[#64748B]">
                  {previewQuestion.subject_name} • {previewQuestion.competency_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewQuestion(null)}
                aria-label="Tutup pratinjau"
                className="w-8 h-8 rounded-full hover:bg-[#F1F5F9] inline-flex items-center justify-center text-[#64748B] cursor-pointer"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4">
              <div
                className="text-sm text-[#0F172A] leading-relaxed"
                dangerouslySetInnerHTML={{ __html: previewQuestion.stem_html }}
              />
              <div className="space-y-2">
                {previewQuestion.options.map((opt) => (
                  <div
                    key={opt.id}
                    className={`rounded-xl px-3.5 py-2 text-xs sm:text-sm border flex items-center justify-between gap-2 ${
                      opt.is_correct
                        ? 'border-[#10B981] bg-[#ECFDF5] text-[#065F46] font-bold'
                        : 'border-[#E2E8F0] text-[#334155]'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <span className="font-extrabold">{opt.label}.</span>
                      <span dangerouslySetInnerHTML={{ __html: opt.content_html }} />
                    </div>
                    {opt.is_correct && <IconCheck className="w-4 h-4 text-[#047857] shrink-0" />}
                  </div>
                ))}
              </div>
            </div>
            <div className="px-6 py-3.5 border-t border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPreviewQuestion(null)}
                className="min-h-[38px] px-4 py-1.5 rounded-full border border-[#CBD5E1] bg-white text-xs font-bold text-[#334155] cursor-pointer"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  togglePoolQuestion(previewQuestion);
                  setPreviewQuestion(null);
                }}
                className="min-h-[38px] px-5 py-1.5 rounded-full bg-[#B91C1C] text-white text-xs font-bold cursor-pointer"
              >
                {selectedVersionSet.has(previewQuestion.version_id)
                  ? 'Hapus dari Paket'
                  : 'Masukkan ke Paket'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ExamEditorPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4 text-sm text-[#64748B]">
          Memuat editor paket try out...
        </div>
      }
    >
      <AppShell allowedRoles={['super_admin', 'guru']}>
        <PackageEditorInner />
      </AppShell>
    </Suspense>
  );
}
