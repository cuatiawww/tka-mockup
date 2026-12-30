'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { RichTextEditor } from '@/components/RichTextEditor';
import { IconCheck, IconPlus, IconTrash } from '@/components/Icons';
import {
  labelQBDifficulty,
  labelQBStatus,
  labelQBType,
  stripHtmlToText,
  toneQBStatus,
  type QBDetailDTO,
  type QBDifficulty,
  type QBMetaResponse,
  type QBQuestionType,
  type QBSourceType,
  type QBUpsertPayload,
} from '@/lib/question-bank-api';

interface OptionDraft {
  label: string;
  content_html: string;
  is_correct: boolean;
}

interface QuestionAuthoringFormProps {
  meta: QBMetaResponse;
  initial?: QBDetailDTO | null;
  authorName: string;
  submitting: boolean;
  errorMessage: string | null;
  onSave: (payload: QBUpsertPayload, submitForReview: boolean) => Promise<void>;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E'];

function buildInitialOptions(initial?: QBDetailDTO | null): OptionDraft[] {
  if (initial && initial.options.length > 0) {
    return initial.options.map((o) => ({
      label: o.label,
      content_html: o.content_html || '',
      is_correct: Boolean(o.is_correct),
    }));
  }
  return [
    { label: 'A', content_html: '', is_correct: false },
    { label: 'B', content_html: '', is_correct: false },
    { label: 'C', content_html: '', is_correct: false },
    { label: 'D', content_html: '', is_correct: false },
  ];
}

export function QuestionAuthoringForm({
  meta,
  initial,
  authorName,
  submitting,
  errorMessage,
  onSave,
}: QuestionAuthoringFormProps) {
  const defaultLevelId = initial?.level_id || meta.levels[1]?.id || meta.levels[0]?.id || '';
  const initialGrades = meta.grades.filter((g) => g.level_id === defaultLevelId);
  const defaultGradeId = initial?.grade_id || initialGrades[0]?.id || '';

  const [questionCode, setQuestionCode] = useState(initial?.question_code || '');
  const [levelId, setLevelId] = useState(defaultLevelId);
  const [gradeId, setGradeId] = useState(defaultGradeId);
  const [subjectId, setSubjectId] = useState(initial?.subject_id || '');
  const [competencyId, setCompetencyId] = useState(initial?.competency_id || '');
  const [topicId, setTopicId] = useState(initial?.topic_id || '');
  const [questionType, setQuestionType] = useState<QBQuestionType>(
    initial?.question_type || 'MCQ_SINGLE'
  );
  const [difficulty, setDifficulty] = useState<QBDifficulty>(initial?.difficulty || 'MEDIUM');
  const [estimatedSeconds, setEstimatedSeconds] = useState<number>(
    initial?.estimated_seconds || 90
  );

  const [showStimulus, setShowStimulus] = useState<boolean>(
    Boolean(initial?.stimulus_html && stripHtmlToText(initial.stimulus_html).length > 0)
  );
  const [stimulusHtml, setStimulusHtml] = useState(initial?.stimulus_html || '');
  const [stemHtml, setStemHtml] = useState(initial?.stem_html || '');
  const [stemImageUrl, setStemImageUrl] = useState<string | null>(initial?.stem_image_url || null);
  const [stemImageAlt, setStemImageAlt] = useState(initial?.stem_image_alt || '');
  const [explanationHtml, setExplanationHtml] = useState(initial?.explanation_html || '');

  const [sourceType, setSourceType] = useState<QBSourceType>(initial?.source_type || 'ORIGINAL');
  const [sourceNote, setSourceNote] = useState(initial?.source_note || '');
  const [tagsText, setTagsText] = useState((initial?.tags || []).join(', '));
  const [options, setOptions] = useState<OptionDraft[]>(() => buildInitialOptions(initial));

  const [previewShowKey, setPreviewShowKey] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  // Cascading lists
  const selectedLevel = useMemo(
    () => meta.levels.find((l) => l.id === levelId) || null,
    [levelId, meta.levels]
  );

  const filteredGrades = useMemo(
    () => meta.grades.filter((g) => g.level_id === levelId),
    [levelId, meta.grades]
  );

  const filteredSubjects = useMemo(() => {
    if (!selectedLevel) return meta.subjects;
    const lvCode = selectedLevel.code;
    return meta.subjects.filter((s) => {
      if (!s.jenjang || s.jenjang.length === 0) return true;
      if (lvCode === 'SMA') return s.jenjang.includes('SMA_SMK') || s.jenjang.includes('SMA');
      return s.jenjang.includes(lvCode);
    });
  }, [meta.subjects, selectedLevel]);

  const activeSubjectId = useMemo(() => {
    if (filteredSubjects.some((s) => s.id === subjectId)) return subjectId;
    return filteredSubjects[0]?.id || '';
  }, [filteredSubjects, subjectId]);

  const filteredCompetencies = useMemo(
    () =>
      meta.competencies.filter(
        (c) => c.subject_id === activeSubjectId && (!levelId || c.level_id === levelId)
      ),
    [activeSubjectId, levelId, meta.competencies]
  );

  const activeCompetencyId = useMemo(() => {
    if (filteredCompetencies.some((c) => c.id === competencyId)) return competencyId;
    return filteredCompetencies[0]?.id || '';
  }, [competencyId, filteredCompetencies]);

  const filteredTopics = useMemo(
    () => meta.topics.filter((t) => t.competency_id === activeCompetencyId),
    [activeCompetencyId, meta.topics]
  );

  const activeGradeId = useMemo(() => {
    if (filteredGrades.some((g) => g.id === gradeId)) return gradeId;
    return filteredGrades[0]?.id || '';
  }, [filteredGrades, gradeId]);

  const activeTopicId = useMemo(() => {
    if (!topicId) return '';
    return filteredTopics.some((t) => t.id === topicId) ? topicId : '';
  }, [filteredTopics, topicId]);

  const handleLevelChange = (nextLevelId: string) => {
    setLevelId(nextLevelId);
    const nextGrades = meta.grades.filter((g) => g.level_id === nextLevelId);
    setGradeId(nextGrades[0]?.id || '');
    setSubjectId('');
    setCompetencyId('');
    setTopicId('');
  };

  const handleTypeChange = (nextType: QBQuestionType) => {
    setQuestionType(nextType);
    if (nextType === 'TRUE_FALSE_GROUP') {
      setOptions((prev) =>
        prev.slice(0, 4).map((o, idx) => ({
          ...o,
          label: String(idx + 1),
        }))
      );
    } else {
      setOptions((prev) => {
        const base =
          prev.length >= 4
            ? prev
            : [
                ...prev,
                ...Array.from({ length: 4 - prev.length }, () => ({
                  label: '',
                  content_html: '',
                  is_correct: false,
                })),
              ];
        let foundOne = false;
        return base.slice(0, 5).map((o, idx) => {
          const keepCorrect =
            nextType === 'MCQ_SINGLE'
              ? o.is_correct && !foundOne
                ? ((foundOne = true), true)
                : false
              : o.is_correct;
          return { ...o, label: LETTERS[idx] || String(idx + 1), is_correct: keepCorrect };
        });
      });
    }
  };

  const updateOptionText = (idx: number, content_html: string) => {
    setOptions((prev) => prev.map((o, i) => (i === idx ? { ...o, content_html } : o)));
  };

  const toggleOptionCorrect = (idx: number, truthVal?: boolean) => {
    setOptions((prev) =>
      prev.map((o, i) => {
        if (questionType === 'MCQ_SINGLE') {
          return { ...o, is_correct: i === idx };
        }
        if (questionType === 'TRUE_FALSE_GROUP') {
          return i === idx ? { ...o, is_correct: truthVal ?? !o.is_correct } : o;
        }
        return i === idx ? { ...o, is_correct: !o.is_correct } : o;
      })
    );
  };

  const addOption = () => {
    if (options.length >= 5) return;
    const nextLabel =
      questionType === 'TRUE_FALSE_GROUP'
        ? String(options.length + 1)
        : LETTERS[options.length] || String(options.length + 1);
    setOptions((prev) => [...prev, { label: nextLabel, content_html: '', is_correct: false }]);
  };

  const removeOption = (idx: number) => {
    const minOpts = questionType === 'TRUE_FALSE_GROUP' ? 2 : 3;
    if (options.length <= minOpts) return;
    setOptions((prev) =>
      prev
        .filter((_, i) => i !== idx)
        .map((o, i) => ({
          ...o,
          label: questionType === 'TRUE_FALSE_GROUP' ? String(i + 1) : LETTERS[i] || String(i + 1),
        }))
    );
  };

  // Real-time Validation Checklist
  const validation = useMemo(() => {
    const metadataOk = Boolean(levelId && activeGradeId && activeSubjectId && activeCompetencyId);
    const stemOk = stripHtmlToText(stemHtml).length >= 5;
    const nonEmptyOpts = options.filter((o) => stripHtmlToText(o.content_html).length > 0);
    const normalizedTexts = nonEmptyOpts.map((o) =>
      stripHtmlToText(o.content_html).toLowerCase()
    );
    const hasDuplicates = new Set(normalizedTexts).size !== normalizedTexts.length;
    const minReq = questionType === 'TRUE_FALSE_GROUP' ? 2 : 3;
    const optionsOk = nonEmptyOpts.length === options.length && options.length >= minReq && !hasDuplicates;

    const correctCount = options.filter((o) => o.is_correct).length;
    const keyOk =
      questionType === 'MCQ_SINGLE'
        ? correctCount === 1
        : questionType === 'MCQ_MULTI'
        ? correctCount >= 1
        : options.length >= 2;

    const explanationOk = stripHtmlToText(explanationHtml).length >= 5;
    const imageAltOk = !stemImageUrl || stemImageAlt.trim().length >= 3;

    const items = [
      { key: 'meta', label: 'Metadata lengkap', ok: metadataOk },
      { key: 'stem', label: 'Pertanyaan soal terisi', ok: stemOk },
      {
        key: 'opts',
        label: hasDuplicates
          ? 'Ada pilihan jawaban yang sama'
          : questionType === 'TRUE_FALSE_GROUP'
          ? 'Semua pernyataan terisi'
          : 'Semua pilihan jawaban terisi',
        ok: optionsOk,
      },
      {
        key: 'key',
        label:
          questionType === 'MCQ_MULTI'
            ? 'Minimal 1 jawaban benar dipilih'
            : questionType === 'TRUE_FALSE_GROUP'
            ? 'Status Benar/Salah pernyataan ditetapkan'
            : 'Kunci jawaban sudah dipilih',
        ok: keyOk,
      },
      { key: 'exp', label: 'Pembahasan sudah diisi', ok: explanationOk },
      ...(stemImageUrl
        ? [{ key: 'alt', label: 'Deskripsi gambar (Alt Text) terisi', ok: imageAltOk }]
        : []),
    ];

    return {
      items,
      allValid: items.every((i) => i.ok),
      passedCount: items.filter((i) => i.ok).length,
    };
  }, [
    activeCompetencyId,
    activeGradeId,
    activeSubjectId,
    explanationHtml,
    levelId,
    options,
    questionType,
    stemHtml,
    stemImageAlt,
    stemImageUrl,
  ]);

  const handleSubmit = async (submitForReview: boolean) => {
    setLocalError(null);
    if (!levelId || !activeGradeId || !activeSubjectId || !activeCompetencyId) {
      setLocalError('Lengkapi Jenjang, Kelas, Mata Pelajaran, dan Kompetensi terlebih dahulu.');
      return;
    }
    if (stripHtmlToText(stemHtml).length < 5) {
      setLocalError('Pertanyaan soal harus diisi minimal 5 karakter.');
      return;
    }
    if (stemImageUrl && stemImageAlt.trim().length < 3) {
      setLocalError('Isi deskripsi gambar (Alt Text) minimal 3 karakter.');
      return;
    }
    if (submitForReview && !validation.allValid) {
      setLocalError('Lengkapi seluruh checklist validasi soal sebelum mengajukan review.');
      return;
    }
    const cleanOptions = options.map((o, idx) => ({
      position: idx + 1,
      label: o.label,
      content_html: o.content_html.trim() || `<p>${o.label}</p>`,
      is_correct: o.is_correct,
    }));
    const hasEmptyOption = options.some((o) => stripHtmlToText(o.content_html).length === 0);
    if (hasEmptyOption) {
      setLocalError('Pastikan seluruh pilihan jawaban sudah diisi teksnya.');
      return;
    }
    if (questionType === 'MCQ_SINGLE' && options.filter((o) => o.is_correct).length !== 1) {
      setLocalError('Pilih tepat 1 kunci jawaban benar.');
      return;
    }
    if (questionType === 'MCQ_MULTI' && options.filter((o) => o.is_correct).length < 1) {
      setLocalError('Pilih minimal 1 jawaban benar untuk Pilihan Ganda Kompleks.');
      return;
    }
    if (stripHtmlToText(explanationHtml).length < 5) {
      setLocalError('Pembahasan soal wajib diisi agar siswa memahami penyelesaiannya.');
      return;
    }

    const payload: QBUpsertPayload = {
      question_code: questionCode.trim() || null,
      level_id: levelId,
      grade_id: activeGradeId,
      subject_id: activeSubjectId,
      competency_id: activeCompetencyId,
      topic_id: activeTopicId || null,
      question_type: questionType,
      difficulty,
      estimated_seconds: Math.max(15, Math.min(900, Number(estimatedSeconds) || 90)),
      stimulus_html: showStimulus && stripHtmlToText(stimulusHtml) ? stimulusHtml : null,
      stem_html: stemHtml,
      stem_image_url: stemImageUrl,
      stem_image_alt: stemImageUrl ? stemImageAlt.trim() : null,
      explanation_html: explanationHtml,
      source_type: sourceType,
      source_note: sourceNote.trim() || null,
      tags: tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      options: cleanOptions,
      submit_for_review: submitForReview,
    };

    await onSave(payload, submitForReview);
  };

  const selectedSubject = filteredSubjects.find((s) => s.id === activeSubjectId);
  const selectedCompetency = filteredCompetencies.find((c) => c.id === activeCompetencyId);
  const selectedGrade = filteredGrades.find((g) => g.id === activeGradeId);

  return (
    <div className="space-y-6 pb-10">
      {(errorMessage || localError) && (
        <div
          role="alert"
          className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-sm font-semibold text-[#B91C1C]"
        >
          {localError || errorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: Structured Authoring Form (Single clean card with dividers) */}
        <div className="xl:col-span-8 bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 divide-y divide-[#F1F5F9]">
          {/* Section 1: Metadata Soal */}
          <section className="p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">Metadata Soal</h2>
                <p className="text-xs text-[#64748B]">
                  Klasifikasi kurikulum agar soal mudah ditemukan dan masuk ke paket try out yang tepat.
                </p>
              </div>
              {questionCode && (
                <span className="px-2.5 py-1 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-extrabold tabular-nums-mono text-[#334155]">
                  {questionCode}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              <div>
                <label htmlFor="qb-level" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Jenjang <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="qb-level"
                  value={levelId}
                  onChange={(e) => handleLevelChange(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                >
                  {meta.levels.map((lv) => (
                    <option key={lv.id} value={lv.id}>
                      {lv.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="qb-grade" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Kelas <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="qb-grade"
                  value={activeGradeId}
                  onChange={(e) => setGradeId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                >
                  {filteredGrades.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="qb-subject" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Mata Pelajaran <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="qb-subject"
                  value={activeSubjectId}
                  onChange={(e) => {
                    setSubjectId(e.target.value);
                    setCompetencyId('');
                    setTopicId('');
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                >
                  {filteredSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 lg:col-span-2">
                <label htmlFor="qb-comp" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Kompetensi <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="qb-comp"
                  value={activeCompetencyId}
                  onChange={(e) => {
                    setCompetencyId(e.target.value);
                    setTopicId('');
                  }}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                >
                  {filteredCompetencies.length === 0 ? (
                    <option value="">Belum ada kompetensi untuk mapel ini</option>
                  ) : (
                    filteredCompetencies.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="qb-topic" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Topik <span className="text-[#94A3B8] font-normal">(opsional)</span>
                </label>
                <select
                  id="qb-topic"
                  value={activeTopicId}
                  onChange={(e) => setTopicId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                >
                  <option value="">Umum / Tanpa Topik Spesifik</option>
                  {filteredTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="qb-type" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Tipe Soal <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="qb-type"
                  value={questionType}
                  onChange={(e) => handleTypeChange(e.target.value as QBQuestionType)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                >
                  <option value="MCQ_SINGLE">Pilihan Ganda</option>
                  <option value="MCQ_MULTI">Pilihan Ganda Kompleks (Multi Jawaban)</option>
                  <option value="TRUE_FALSE_GROUP">Benar / Salah (Kelompok Pernyataan)</option>
                </select>
              </div>

              <div>
                <label htmlFor="qb-diff" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Tingkat Kesulitan <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="qb-diff"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as QBDifficulty)}
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                >
                  <option value="EASY">Mudah</option>
                  <option value="MEDIUM">Sedang</option>
                  <option value="HARD">Sulit</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="qb-sec" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Estimasi (detik)
                  </label>
                  <input
                    id="qb-sec"
                    type="number"
                    min={15}
                    max={900}
                    step={15}
                    value={estimatedSeconds}
                    onChange={(e) => setEstimatedSeconds(Number(e.target.value))}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C] tabular-nums-mono"
                  />
                </div>
                <div>
                  <label htmlFor="qb-code" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Kode Soal
                  </label>
                  <input
                    id="qb-code"
                    type="text"
                    value={questionCode}
                    disabled={Boolean(initial)}
                    onChange={(e) => setQuestionCode(e.target.value.toUpperCase())}
                    placeholder="Otomatis"
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white disabled:bg-[#F8FAFC] focus:border-[#B91C1C] tabular-nums-mono"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: Stimulus & Pertanyaan Soal (WYSIWYG) */}
          <section className="p-5 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">Pertanyaan Soal</h2>
                <p className="text-xs text-[#64748B]">
                  Gunakan toolbar editor untuk menebalkan teks, simbol matematika, pangkat, atau melampirkan gambar.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowStimulus((v) => !v)}
                className="text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
              >
                {showStimulus ? '− Sembunyikan Wacana / Stimulus' : '+ Tambah Wacana / Stimulus (Opsional)'}
              </button>
            </div>

            {showStimulus && (
              <RichTextEditor
                id="qb-stimulus"
                label="Wacana / Stimulus Bacaan"
                helperText="Opsional — tampil di kotak bacaan atas sebelum pertanyaan"
                value={stimulusHtml}
                onChange={setStimulusHtml}
                placeholder="Tulis teks bacaan, kutipan data, atau studi kasus pendukung soal..."
                minHeight={105}
              />
            )}

            <RichTextEditor
              id="qb-stem"
              label="Isi Pertanyaan"
              required
              value={stemHtml}
              onChange={setStemHtml}
              placeholder="Contoh: Jika 3x + 5 = 20, maka nilai x adalah ..."
              minHeight={145}
              allowImage
              imageUrl={stemImageUrl}
              imageAlt={stemImageAlt}
              onImageChange={(url, alt) => {
                setStemImageUrl(url);
                setStemImageAlt(alt);
              }}
            />
          </section>

          {/* Section 3: Pilihan Jawaban / Pernyataan Benar-Salah */}
          <section className="p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  {questionType === 'TRUE_FALSE_GROUP' ? 'Daftar Pernyataan & Kunci' : 'Pilihan Jawaban'}
                </h2>
                <p className="text-xs text-[#64748B]">
                  {questionType === 'MCQ_SINGLE'
                    ? 'Tandai tepat satu jawaban yang paling benar.'
                    : questionType === 'MCQ_MULTI'
                    ? 'Centang satu atau lebih jawaban yang benar.'
                    : 'Tentukan status Benar atau Salah untuk setiap pernyataan.'}
                </p>
              </div>
              {options.length < 5 && (
                <button
                  type="button"
                  onClick={addOption}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#CBD5E1] hover:border-[#0F172A] text-xs font-bold text-[#0F172A] cursor-pointer"
                >
                  <IconPlus className="w-3.5 h-3.5" />
                  <span>{questionType === 'TRUE_FALSE_GROUP' ? 'Tambah Pernyataan' : 'Tambah Pilihan'}</span>
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {options.map((opt, idx) => {
                const isHighlighted = questionType !== 'TRUE_FALSE_GROUP' && opt.is_correct;
                return (
                  <div
                    key={`${opt.label}-${idx}`}
                    className={`rounded-2xl border p-3 transition-colors flex flex-col sm:flex-row sm:items-center gap-3 ${
                      isHighlighted
                        ? 'border-[#10B981] bg-[#ECFDF5]/60'
                        : 'border-[#E2E8F0] bg-[#F8FAFC]/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 shrink-0">
                      {questionType !== 'TRUE_FALSE_GROUP' && (
                        <input
                          type={questionType === 'MCQ_SINGLE' ? 'radio' : 'checkbox'}
                          name="qb-correct-key"
                          checked={opt.is_correct}
                          onChange={() => toggleOptionCorrect(idx)}
                          aria-label={`Tandai pilihan ${opt.label} sebagai jawaban benar`}
                          className="w-4 h-4 accent-[#0F766E] cursor-pointer"
                        />
                      )}
                      <span
                        className={`w-8 h-8 rounded-xl text-xs font-extrabold inline-flex items-center justify-center shrink-0 ${
                          isHighlighted
                            ? 'bg-[#0F766E] text-white'
                            : 'bg-white border border-[#CBD5E1] text-[#0F172A]'
                        }`}
                      >
                        {opt.label}
                      </span>
                    </div>

                    <input
                      type="text"
                      value={stripHtmlToText(opt.content_html)}
                      onChange={(e) =>
                        updateOptionText(
                          idx,
                          e.target.value ? `<p>${e.target.value}</p>` : ''
                        )
                      }
                      placeholder={
                        questionType === 'TRUE_FALSE_GROUP'
                          ? `Tulis pernyataan ${opt.label}...`
                          : `Tulis teks pilihan ${opt.label}...`
                      }
                      className="flex-1 min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    />

                    <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                      {questionType === 'TRUE_FALSE_GROUP' ? (
                        <div className="inline-flex rounded-xl border border-[#CBD5E1] bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() => toggleOptionCorrect(idx, true)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                              opt.is_correct
                                ? 'bg-[#0F766E] text-white'
                                : 'text-[#64748B] hover:text-[#0F172A]'
                            }`}
                          >
                            Benar
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleOptionCorrect(idx, false)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                              !opt.is_correct
                                ? 'bg-[#B91C1C] text-white'
                                : 'text-[#64748B] hover:text-[#0F172A]'
                            }`}
                          >
                            Salah
                          </button>
                        </div>
                      ) : isHighlighted ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ECFDF5] text-[#047857] text-xs font-extrabold whitespace-nowrap">
                          <IconCheck className="w-3.5 h-3.5" />
                          <span>Jawaban Benar</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleOptionCorrect(idx)}
                          className="text-xs font-semibold text-[#64748B] hover:text-[#0F766E] px-2 py-1 cursor-pointer whitespace-nowrap"
                        >
                          Jadikan Kunci
                        </button>
                      )}

                      {options.length > (questionType === 'TRUE_FALSE_GROUP' ? 2 : 3) && (
                        <button
                          type="button"
                          onClick={() => removeOption(idx)}
                          title="Hapus baris"
                          aria-label={`Hapus pilihan ${opt.label}`}
                          className="w-8 h-8 rounded-lg hover:bg-[#FEF2F2] text-[#94A3B8] hover:text-[#B91C1C] inline-flex items-center justify-center cursor-pointer"
                        >
                          <IconTrash className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Section 4: Pembahasan */}
          <section className="p-5 sm:p-7 space-y-4">
            <RichTextEditor
              id="qb-explanation"
              label="Pembahasan Soal"
              required
              helperText="Ditampilkan ke siswa setelah selesai mengerjakan try out"
              value={explanationHtml}
              onChange={setExplanationHtml}
              placeholder="Tuliskan langkah penyelesaian soal secara runtut dan mudah dipahami siswa..."
              minHeight={120}
            />
          </section>

          {/* Section 5: Sumber & Hak Pakai */}
          <section className="p-5 sm:p-7 space-y-4">
            <h2 className="text-base font-extrabold text-[#0F172A]">Sumber &amp; Kata Kunci</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label htmlFor="qb-src-type" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Sumber Soal
                </label>
                <select
                  id="qb-src-type"
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value as QBSourceType)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                >
                  <option value="ORIGINAL">Karya Asli Tim</option>
                  <option value="ADAPTED">Adaptasi Kisi-Kisi</option>
                  <option value="LICENSED">Berlisensi Resmi</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="qb-src-note" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Catatan Sumber / Penyusun
                </label>
                <input
                  id="qb-src-note"
                  type="text"
                  value={sourceNote}
                  onChange={(e) => setSourceNote(e.target.value)}
                  placeholder="Contoh: Tim Penyusun Matematika Garuda Cerdas 2026"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="qb-tags" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Tag Pencarian <span className="text-[#94A3B8] font-normal">(pisahkan dengan koma)</span>
                </label>
                <input
                  id="qb-tags"
                  type="text"
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  placeholder="Contoh: aljabar, persamaan-linear, numerasi"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                />
              </div>
            </div>
          </section>

          {/* Bottom Action Bar */}
          <div className="p-5 sm:p-7 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3 bg-[#F8FAFC]/80 rounded-b-3xl">
            <Link
              href="/cms/bank-soal"
              className="min-h-[44px] px-5 py-2.5 rounded-full border border-[#CBD5E1] bg-white hover:border-[#0F172A] text-sm font-bold text-[#334155] inline-flex items-center justify-center"
            >
              Batal
            </Link>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit(false)}
                className="min-h-[44px] px-5 py-2.5 rounded-full border border-[#0F172A] bg-white hover:bg-[#F8FAFC] text-sm font-bold text-[#0F172A] disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Menyimpan...' : 'Simpan Draft'}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => handleSubmit(true)}
                className="tka-btn min-h-[44px] px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Memproses...' : 'Ajukan Review'}
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Preview + Status + Real-time Validation (Sticky on Desktop) */}
        <aside className="xl:col-span-4 xl:sticky xl:top-4 space-y-5">
          {/* Live Student Preview */}
          <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#0F172A]">Pratinjau Soal</h3>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] cursor-pointer">
                <input
                  type="checkbox"
                  checked={previewShowKey}
                  onChange={(e) => setPreviewShowKey(e.target.checked)}
                  className="accent-[#0F766E]"
                />
                <span>Lihat Kunci</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
              {selectedLevel && (
                <span className="px-2 py-0.5 rounded-md bg-[#FEF2F2] text-[#B91C1C]">
                  {selectedLevel.code} {selectedGrade ? `• ${selectedGrade.name}` : ''}
                </span>
              )}
              {selectedSubject && (
                <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[#334155]">
                  {selectedSubject.name}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-md bg-[#FFFBEB] text-[#B45309]">
                {labelQBDifficulty(difficulty)}
              </span>
            </div>

            {showStimulus && stripHtmlToText(stimulusHtml) && (
              <div
                className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 text-xs sm:text-sm text-[#334155] leading-relaxed [&_p]:mb-1"
                dangerouslySetInnerHTML={{ __html: stimulusHtml }}
              />
            )}

            <div className="space-y-3">
              {stripHtmlToText(stemHtml) ? (
                <div
                  className="text-sm text-[#0F172A] leading-relaxed [&_p]:mb-1.5 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
                  dangerouslySetInnerHTML={{ __html: stemHtml }}
                />
              ) : (
                <p className="text-sm text-[#94A3B8] italic">
                  Ketik pertanyaan di sebelah kiri untuk melihat pratinjau tampilan siswa secara langsung.
                </p>
              )}

              {stemImageUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={stemImageUrl}
                  alt={stemImageAlt || 'Ilustrasi soal'}
                  className="w-full max-h-44 object-contain rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1"
                />
              )}
            </div>

            <div className="space-y-2 pt-1">
              {options.map((opt, idx) => {
                const txt = stripHtmlToText(opt.content_html);
                const highlight = previewShowKey && questionType !== 'TRUE_FALSE_GROUP' && opt.is_correct;
                return (
                  <div
                    key={`prev-${opt.label}-${idx}`}
                    className={`rounded-xl px-3 py-2.5 text-xs sm:text-sm flex items-center justify-between gap-2 border ${
                      highlight
                        ? 'border-[#10B981] bg-[#ECFDF5] text-[#065F46] font-bold'
                        : 'border-[#E2E8F0] bg-white text-[#334155]'
                    }`}
                  >
                    <div className="flex items-start gap-2 min-w-0">
                      <span className="font-extrabold shrink-0">{opt.label}.</span>
                      <span className="break-words">{txt || `Pilihan ${opt.label}`}</span>
                    </div>
                    {previewShowKey && questionType === 'TRUE_FALSE_GROUP' && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                          opt.is_correct
                            ? 'bg-[#ECFDF5] text-[#047857]'
                            : 'bg-[#FEF2F2] text-[#B91C1C]'
                        }`}
                      >
                        {opt.is_correct ? 'Benar' : 'Salah'}
                      </span>
                    )}
                    {highlight && <IconCheck className="w-4 h-4 text-[#047857] shrink-0" />}
                  </div>
                );
              })}
            </div>

            {previewShowKey && stripHtmlToText(explanationHtml) && (
              <div className="pt-3 border-t border-[#F1F5F9] space-y-1">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0F766E]">
                  Pembahasan
                </p>
                <div
                  className="text-xs text-[#475569] leading-relaxed"
                  dangerouslySetInnerHTML={{ __html: explanationHtml }}
                />
              </div>
            )}
          </div>

          {/* Status & Real-Time Validation (Clean Canvas — no nested cards!) */}
          <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 divide-y divide-[#F1F5F9]">
            <div className="p-5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#0F172A]">Status Soal</h3>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${toneQBStatus(
                    initial?.status || 'DRAFT'
                  )}`}
                >
                  {labelQBStatus(initial?.status || 'DRAFT')}
                </span>
              </div>
              <dl className="text-xs space-y-1.5 text-[#475569]">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Versi</dt>
                  <dd className="font-bold text-[#0F172A]">v{initial?.version_no || 1}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Tipe</dt>
                  <dd className="font-bold text-[#0F172A]">{labelQBType(questionType)}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748B]">Penyusun</dt>
                  <dd className="font-bold text-[#0F172A] truncate">{initial?.author_name || authorName}</dd>
                </div>
                {selectedCompetency && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748B]">Kompetensi</dt>
                    <dd className="font-bold text-[#0F172A] text-right truncate">
                      {selectedCompetency.name}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#0F172A]">Validasi Soal</h3>
                <span
                  className={`text-xs font-extrabold tabular-nums-mono ${
                    validation.allValid ? 'text-[#0F766E]' : 'text-[#D97706]'
                  }`}
                >
                  {validation.passedCount}/{validation.items.length}
                </span>
              </div>
              <ul className="space-y-2">
                {validation.items.map((item) => (
                  <li key={item.key} className="flex items-center gap-2 text-xs">
                    <span
                      className={`w-5 h-5 rounded-full inline-flex items-center justify-center shrink-0 ${
                        item.ok
                          ? 'bg-[#ECFDF5] text-[#0F766E]'
                          : 'bg-[#FFFBEB] text-[#D97706]'
                      }`}
                    >
                      {item.ok ? <IconCheck className="w-3 h-3" /> : <span className="font-bold">!</span>}
                    </span>
                    <span className={item.ok ? 'text-[#334155] font-medium' : 'text-[#64748B]'}>
                      {item.label}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
