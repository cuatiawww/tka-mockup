'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { ImageFieldInput } from '@/components/ImageFieldInput';
import { ModalPortal } from '@/components/ModalPortal';
import { useTKA } from '@/components/TKAProvider';
import {
  IconAlert,
  IconClose,
  IconDownload,
  IconEdit,
  IconImage,
  IconPlus,
  IconTrash,
  IconUpload,
} from '@/components/Icons';
import { labelDifficulty, labelFormat, labelJenjang, subjectChipTone } from '@/lib/formatters';
import { COGNITIVE_LABELS } from '@/lib/ai-engine';
import type {
  CategoryStatement,
  CognitiveLevel,
  Difficulty,
  Jenjang,
  Question,
  QuestionFormat,
  QuestionOption,
} from '@/types/tka';

function createBlankQuestion(createdBy: string): Question {
  const now = new Date().toISOString();
  return {
    id: `q-${Date.now().toString(36)}`,
    jenjang: 'SMA_SMK',
    subjectId: 'matematika-wajib',
    topic: 'Aljabar dan Fungsi',
    subtopic: 'Sistem Persamaan Linear',
    format: 'pg',
    difficulty: 'sedang',
    cognitiveLevel: 'aplikasi',
    stimulus: '',
    stem: '',
    options: [
      { key: 'A', text: '' },
      { key: 'B', text: '' },
      { key: 'C', text: '' },
      { key: 'D', text: '' },
    ],
    correctKey: 'A',
    correctKeys: ['A', 'B'],
    statements: [
      { id: 's1', text: '', isTrue: true },
      { id: 's2', text: '', isTrue: false },
      { id: 's3', text: '', isTrue: true },
    ],
    explanation: '',
    createdBy,
    createdAt: now,
    updatedAt: now,
  };
}

function BankSoalContent({ initialNew }: { initialNew: boolean }) {
  const { store, currentUser, saveQuestion, removeQuestion, importQuestions } = useTKA();
  const router = useRouter();

  const [query, setQuery] = useState('');
  const [jenjangFilter, setJenjangFilter] = useState<'all' | Jenjang>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [formatFilter, setFormatFilter] = useState<'all' | QuestionFormat>('all');

  const [editing, setEditing] = useState<Question | null>(() =>
    initialNew ? createBlankQuestion(currentUser?.id ?? 'user-guru-1') : null
  );
  const [isNewModal, setIsNewModal] = useState<boolean>(initialNew);
  const [formError, setFormError] = useState<string | null>(null);
  const [previewQ, setPreviewQ] = useState<Question | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const closeEditor = () => {
    setEditing(null);
    setFormError(null);
    if (initialNew) {
      router.replace('/cms/bank-soal');
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditing(null);
        setPreviewQ(null);
        setImportOpen(false);
        if (initialNew) {
          router.replace('/cms/bank-soal');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [initialNew, router]);

  const subjectMap = useMemo(() => new Map(store.subjects.map((s) => [s.id, s])), [store.subjects]);

  const filteredQuestions = useMemo(() => {
    const qLower = query.trim().toLowerCase();
    return store.questions.filter((item) => {
      if (jenjangFilter !== 'all' && item.jenjang !== jenjangFilter) return false;
      if (subjectFilter !== 'all' && item.subjectId !== subjectFilter) return false;
      if (formatFilter !== 'all' && item.format !== formatFilter) return false;
      if (qLower) {
        const hay = `${item.stem} ${item.stimulus ?? ''} ${item.topic} ${item.subtopic}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    });
  }, [formatFilter, jenjangFilter, query, store.questions, subjectFilter]);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const openNewQuestion = () => {
    setFormError(null);
    setIsNewModal(true);
    setEditing(createBlankQuestion(currentUser?.id ?? 'user-guru-1'));
  };

  const openEditQuestion = (q: Question) => {
    setFormError(null);
    setIsNewModal(false);
    setEditing({
      ...structuredClone(q),
      options: q.options?.length
        ? structuredClone(q.options)
        : [
            { key: 'A', text: '' },
            { key: 'B', text: '' },
            { key: 'C', text: '' },
            { key: 'D', text: '' },
          ],
      correctKey: q.correctKey ?? 'A',
      correctKeys: q.correctKeys?.length ? [...q.correctKeys] : ['A'],
      statements: q.statements?.length
        ? structuredClone(q.statements)
        : [
            { id: 's1', text: '', isTrue: true },
            { id: 's2', text: '', isTrue: false },
            { id: 's3', text: '', isTrue: true },
          ],
    });
  };

  const handleSaveQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setFormError(null);

    if (!editing.stem.trim()) {
      setFormError('Teks pertanyaan (pokok soal) wajib diisi.');
      return;
    }
    if (!editing.topic.trim() || !editing.subtopic.trim()) {
      setFormError('Topik dan Subtopik wajib diisi agar mesin diagnostik AI dapat memetakan soal ini.');
      return;
    }

    const cleaned: Question = {
      ...editing,
      stimulus: editing.stimulus?.trim() || undefined,
      imageUrl: editing.imageUrl?.trim() || undefined,
      imageCaption: editing.imageCaption?.trim() || undefined,
      stem: editing.stem.trim(),
      topic: editing.topic.trim(),
      subtopic: editing.subtopic.trim(),
      explanation: editing.explanation.trim() || 'Pembahasan belum diisi.',
      updatedAt: new Date().toISOString(),
    };

    if (cleaned.format === 'pg') {
      const validOpts = (cleaned.options ?? []).filter(
        (o) => o.text.trim().length > 0 || Boolean(o.imageUrl)
      );
      if (validOpts.length < 2) {
        setFormError('Minimal 2 pilihan jawaban (teks atau gambar) harus diisi untuk PG Tunggal.');
        return;
      }
      if (!validOpts.some((o) => o.key === cleaned.correctKey)) {
        setFormError('Pilih salah satu kunci jawaban yang terisi.');
        return;
      }
      cleaned.options = validOpts;
      cleaned.correctKeys = undefined;
      cleaned.statements = undefined;
    } else if (cleaned.format === 'pgk_mcma') {
      const validOpts = (cleaned.options ?? []).filter(
        (o) => o.text.trim().length > 0 || Boolean(o.imageUrl)
      );
      const validKeys = (cleaned.correctKeys ?? []).filter((k) => validOpts.some((o) => o.key === k));
      if (validOpts.length < 3 || validKeys.length < 1) {
        setFormError('PGK Multi-Jawaban memerlukan minimal 3 pilihan (teks atau gambar) dan minimal 1 kunci jawaban benar.');
        return;
      }
      cleaned.options = validOpts;
      cleaned.correctKeys = validKeys;
      cleaned.correctKey = undefined;
      cleaned.statements = undefined;
    } else if (cleaned.format === 'pgk_kategori') {
      const validSt = (cleaned.statements ?? []).filter((s) => s.text.trim().length > 0);
      if (validSt.length < 2) {
        setFormError('PGK Kategori Benar/Salah memerlukan minimal 2 pernyataan.');
        return;
      }
      cleaned.statements = validSt;
      cleaned.options = undefined;
      cleaned.correctKey = undefined;
      cleaned.correctKeys = undefined;
    }

    saveQuestion(cleaned);
    closeEditor();
    showToast(isNewModal ? 'Soal baru berhasil disimpan ke Bank Soal JSON.' : 'Perubahan soal berhasil disimpan.');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(filteredQuestions, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bank-soal-tka-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Berhasil mengekspor ${filteredQuestions.length} butir soal ke file JSON.`);
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    const res = importQuestions(importText);
    if (!res.ok) {
      setImportError(res.error);
      return;
    }
    setImportOpen(false);
    setImportText('');
    showToast(`Berhasil mengimpor ${res.addedCount} butir soal dari JSON.`);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImportText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const editorSubjects = useMemo(() => {
    if (!editing) return [];
    return store.subjects.filter((s) => s.jenjang.includes(editing.jenjang));
  }, [editing, store.subjects]);

  const activeSubjectObj = editing ? subjectMap.get(editing.subjectId) : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-[#E7E8EC]">
        <div>
          <p className="text-xs font-bold text-[#C2462A] uppercase tracking-wider tabular-nums-mono">
            CMS Bank Soal JSON
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111318] mt-1">
            Manajemen Bank Soal TKA
          </h1>
          <p className="text-sm text-[#525866] mt-1">
            Input, sunting, dan pratinjau soal dalam 3 format resmi Kemendikdasmen lengkap dengan tag subtopik AI.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openNewQuestion}
            className="tka-btn min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold cursor-pointer"
          >
            <IconPlus className="w-4 h-4" />
            <span>Tambah Soal</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setImportError(null);
              setImportOpen(true);
            }}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#D4D7DF] hover:border-[#111318] text-sm font-bold text-[#111318] cursor-pointer"
          >
            <IconUpload className="w-4 h-4" />
            <span>Import JSON</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white border border-[#D4D7DF] hover:border-[#111318] text-sm font-bold text-[#111318] cursor-pointer"
          >
            <IconDownload className="w-4 h-4" />
            <span>Export JSON</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-2xl bg-[#EAF7F0] border border-[#BCE5CE] text-[#156E48] px-4 py-3 text-sm font-bold"
        >
          {notice}
        </div>
      )}

      {/* Filter Bar */}
      <div className="tka-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label htmlFor="q-search" className="block text-xs font-bold text-[#525866] mb-1">
            Cari Teks / Subtopik
          </label>
          <input
            id="q-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik kata kunci soal..."
            className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white focus:border-[#111318]"
          />
        </div>
        <div>
          <label htmlFor="q-jenjang" className="block text-xs font-bold text-[#525866] mb-1">
            Jenjang
          </label>
          <select
            id="q-jenjang"
            value={jenjangFilter}
            onChange={(e) => setJenjangFilter(e.target.value as 'all' | Jenjang)}
            className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
          >
            <option value="all">Semua Jenjang</option>
            <option value="SMA_SMK">SMA / MA / SMK</option>
            <option value="SMP">SMP / MTs</option>
            <option value="SD">SD / MI</option>
          </select>
        </div>
        <div>
          <label htmlFor="q-subject" className="block text-xs font-bold text-[#525866] mb-1">
            Mata Pelajaran
          </label>
          <select
            id="q-subject"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
          >
            <option value="all">Semua Mata Pelajaran</option>
            {store.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({labelJenjang(s.jenjang[0])})
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="q-format" className="block text-xs font-bold text-[#525866] mb-1">
            Bentuk Soal TKA
          </label>
          <select
            id="q-format"
            value={formatFilter}
            onChange={(e) => setFormatFilter(e.target.value as 'all' | QuestionFormat)}
            className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
          >
            <option value="all">Semua Bentuk Soal</option>
            <option value="pg">Pilihan Ganda Tunggal</option>
            <option value="pgk_mcma">PGK Multi-Jawaban</option>
            <option value="pgk_kategori">PGK Kategori (Benar/Salah)</option>
          </select>
        </div>
      </div>

      <p className="text-xs font-bold text-[#525866]">
        Menampilkan <span className="text-[#111318] tabular-nums-mono">{filteredQuestions.length}</span> dari{' '}
        <span className="tabular-nums-mono">{store.questions.length}</span> butir soal.
      </p>

      {filteredQuestions.length === 0 ? (
        <div className="tka-card p-10 text-center space-y-3">
          <p className="text-base font-extrabold text-[#111318]">Tidak ada soal yang cocok dengan filter ini.</p>
          <p className="text-sm text-[#525866]">
            Ubah kata kunci pencarian atau tambahkan butir soal baru untuk topik tersebut.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setJenjangFilter('all');
              setSubjectFilter('all');
              setFormatFilter('all');
            }}
            className="min-h-[44px] px-5 py-2 rounded-full text-sm font-bold border border-[#111318] text-[#111318] bg-white cursor-pointer"
          >
            Reset Filter
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredQuestions.map((q) => {
            const subj = subjectMap.get(q.subjectId);
            return (
              <article
                key={q.id}
                className="tka-card p-5 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-bold px-2.5 py-0.5 rounded-full ${subjectChipTone(q.subjectId)}`}>
                      {subj?.name ?? q.subjectId}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#F4F5F7] text-[#111318] font-bold">
                      {labelFormat(q.format)}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full border border-[#E7E8EC] text-[#525866] font-medium">
                      {labelDifficulty(q.difficulty)} | {COGNITIVE_LABELS[q.cognitiveLevel]}
                    </span>
                    <span className="text-[#525866] tabular-nums-mono">{labelJenjang(q.jenjang)}</span>
                    {(q.imageUrl || q.options?.some((o) => Boolean(o.imageUrl))) && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] font-bold">
                        <IconImage className="w-3 h-3" />
                        <span>
                          {q.imageUrl && q.options?.some((o) => Boolean(o.imageUrl))
                            ? 'Soal & Opsi Bergambar'
                            : q.imageUrl
                            ? 'Soal Bergambar'
                            : 'Opsi Bergambar'}
                        </span>
                      </span>
                    )}
                  </div>

                  <p className="text-xs font-bold text-[#C2462A]">
                    {q.topic} / {q.subtopic}
                  </p>

                  {q.imageUrl && (
                    <div className="inline-block rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={q.imageUrl}
                        alt={q.imageCaption ?? 'Gambar soal'}
                        className="max-h-24 w-auto object-contain rounded-lg"
                      />
                    </div>
                  )}

                  {q.stimulus && (
                    <p className="text-xs text-[#525866] bg-[#F4F5F7] rounded-xl px-3.5 py-2 line-clamp-2">
                      {q.stimulus}
                    </p>
                  )}

                  <p className="text-sm font-bold text-[#111318] leading-relaxed">{q.stem}</p>
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewQ(q)}
                    className="min-h-[42px] px-3.5 py-2 rounded-full text-xs font-bold bg-[#F4F5F7] hover:bg-[#E7E8EC] text-[#111318] cursor-pointer"
                  >
                    Pratinjau CBT
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditQuestion(q)}
                    aria-label={`Ubah soal ${q.id}`}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border border-[#D4D7DF] bg-white hover:border-[#111318] text-[#111318] cursor-pointer"
                  >
                    <IconEdit className="w-3.5 h-3.5" />
                    <span>Ubah</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm('Hapus butir soal ini dari Bank Soal JSON?')) {
                        removeQuestion(q.id);
                        showToast('Soal berhasil dihapus dari Bank Soal.');
                      }
                    }}
                    aria-label={`Hapus soal ${q.id}`}
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-bold border border-[#F8D0D0] bg-[#FDEEEE] text-[#BA2525] hover:bg-[#FADADA] cursor-pointer"
                  >
                    <IconTrash className="w-3.5 h-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Question Editor Modal (rendered via Portal directly on document.body) */}
      {editing && (
        <ModalPortal>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="editor-title"
            className="tka-modal-backdrop fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeEditor();
            }}
          >
            <div className="tka-modal-panel bg-white rounded-3xl border border-[#E2E8F0] shadow-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto tka-scroll p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] pb-3.5">
                <h2 id="editor-title" className="text-lg font-extrabold text-[#0F172A]">
                  {isNewModal ? 'Tambah Butir Soal TKA Baru' : 'Sunting Butir Soal TKA'}
                </h2>
                <button
                  type="button"
                  onClick={closeEditor}
                  aria-label="Tutup editor soal"
                  className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[#F4F7FB] inline-flex items-center justify-center text-[#475569] cursor-pointer"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>

            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl bg-[#FDEEEE] border border-[#F8D0D0] text-[#BA2525] px-4 py-3 text-sm"
              >
                <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveQuestion} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="ed-jenjang" className="block text-xs font-bold text-[#111318] mb-1">
                    Jenjang
                  </label>
                  <select
                    id="ed-jenjang"
                    value={editing.jenjang}
                    onChange={(e) => {
                      const nextJenjang = e.target.value as Jenjang;
                      const firstSub = store.subjects.find((s) => s.jenjang.includes(nextJenjang));
                      setEditing({
                        ...editing,
                        jenjang: nextJenjang,
                        subjectId: firstSub?.id ?? editing.subjectId,
                        topic: firstSub?.topics[0]?.name ?? editing.topic,
                        subtopic: firstSub?.topics[0]?.subtopics[0] ?? editing.subtopic,
                      });
                    }}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7]"
                  >
                    <option value="SMA_SMK">SMA / MA / SMK</option>
                    <option value="SMP">SMP / MTs</option>
                    <option value="SD">SD / MI</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="ed-subject" className="block text-xs font-bold text-[#111318] mb-1">
                    Mata Pelajaran
                  </label>
                  <select
                    id="ed-subject"
                    value={editing.subjectId}
                    onChange={(e) => {
                      const sub = subjectMap.get(e.target.value);
                      setEditing({
                        ...editing,
                        subjectId: e.target.value,
                        topic: sub?.topics[0]?.name ?? '',
                        subtopic: sub?.topics[0]?.subtopics[0] ?? '',
                      });
                    }}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7]"
                  >
                    {editorSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ed-format" className="block text-xs font-bold text-[#111318] mb-1">
                    Bentuk Soal TKA
                  </label>
                  <select
                    id="ed-format"
                    value={editing.format}
                    onChange={(e) => setEditing({ ...editing, format: e.target.value as QuestionFormat })}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7]"
                  >
                    <option value="pg">Pilihan Ganda Tunggal</option>
                    <option value="pgk_mcma">PGK Multi-Jawaban</option>
                    <option value="pgk_kategori">PGK Kategori (Benar/Salah)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ed-topic" className="block text-xs font-bold text-[#111318] mb-1">
                    Topik Materi
                  </label>
                  <input
                    id="ed-topic"
                    list="topic-suggestions"
                    type="text"
                    value={editing.topic}
                    onChange={(e) => setEditing({ ...editing, topic: e.target.value })}
                    placeholder="Contoh: Geometri dan Pengukuran"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                  />
                  <datalist id="topic-suggestions">
                    {activeSubjectObj?.topics.map((t) => (
                      <option key={t.id} value={t.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label htmlFor="ed-subtopic" className="block text-xs font-bold text-[#111318] mb-1">
                    Subtopik (Tag Diagnostik AI)
                  </label>
                  <input
                    id="ed-subtopic"
                    list="subtopic-suggestions"
                    type="text"
                    value={editing.subtopic}
                    onChange={(e) => setEditing({ ...editing, subtopic: e.target.value })}
                    placeholder="Contoh: Trigonometri Terapan"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                  />
                  <datalist id="subtopic-suggestions">
                    {activeSubjectObj?.topics.flatMap((t) =>
                      t.subtopics.map((st) => <option key={`${t.id}-${st}`} value={st} />)
                    )}
                  </datalist>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="ed-diff" className="block text-xs font-bold text-[#111318] mb-1">
                    Tingkat Kesulitan
                  </label>
                  <select
                    id="ed-diff"
                    value={editing.difficulty}
                    onChange={(e) => setEditing({ ...editing, difficulty: e.target.value as Difficulty })}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7]"
                  >
                    <option value="mudah">Mudah</option>
                    <option value="sedang">Sedang</option>
                    <option value="sulit">Sulit</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ed-cog" className="block text-xs font-bold text-[#111318] mb-1">
                    Level Kognitif
                  </label>
                  <select
                    id="ed-cog"
                    value={editing.cognitiveLevel}
                    onChange={(e) =>
                      setEditing({ ...editing, cognitiveLevel: e.target.value as CognitiveLevel })
                    }
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7]"
                  >
                    <option value="pemahaman">Pemahaman</option>
                    <option value="aplikasi">Aplikasi</option>
                    <option value="penalaran">Penalaran (HOTS)</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="ed-stimulus" className="block text-xs font-bold text-[#111318] mb-1">
                  Stimulus / Wacana / Konteks Soal (Opsional)
                </label>
                <textarea
                  id="ed-stimulus"
                  rows={3}
                  value={editing.stimulus ?? ''}
                  onChange={(e) => setEditing({ ...editing, stimulus: e.target.value })}
                  placeholder="Tulis teks bacaan, studi kasus, atau data pengantar..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                />
              </div>

              {/* Question Image Uploader + Caption */}
              <div className="space-y-2">
                <ImageFieldInput
                  value={editing.imageUrl}
                  onChange={(url) => setEditing({ ...editing, imageUrl: url })}
                  label="Gambar Soal / Diagram / Grafik (Opsional)"
                  maxWidth={960}
                />
                {editing.imageUrl && (
                  <input
                    type="text"
                    value={editing.imageCaption ?? ''}
                    onChange={(e) => setEditing({ ...editing, imageCaption: e.target.value })}
                    placeholder="Keterangan gambar (opsional), misal: Gambar 1. Grafik fungsi kuadrat"
                    className="w-full min-h-[40px] px-3.5 py-2 text-xs rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white"
                  />
                )}
              </div>

              <div>
                <label htmlFor="ed-stem" className="block text-xs font-bold text-[#111318] mb-1">
                  Pertanyaan (Pokok Soal)
                </label>
                <textarea
                  id="ed-stem"
                  rows={2}
                  value={editing.stem}
                  onChange={(e) => setEditing({ ...editing, stem: e.target.value })}
                  placeholder="Tulis pertanyaan yang harus dijawab peserta..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                />
              </div>

              {(editing.format === 'pg' || editing.format === 'pgk_mcma') && (
                <div className="rounded-2xl bg-[#F4F5F7] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-[#111318]">
                      {editing.format === 'pg'
                        ? 'Opsi Jawaban (Pilih 1 Kunci Benar)'
                        : 'Opsi Jawaban (Centang Semua Kunci Benar)'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const opts = editing.options ?? [];
                        const nextKey = String.fromCharCode(65 + opts.length);
                        if (opts.length < 5) {
                          setEditing({ ...editing, options: [...opts, { key: nextKey, text: '' }] });
                        }
                      }}
                      className="text-xs font-bold text-[#C2462A] underline cursor-pointer"
                    >
                      + Tambah Opsi
                    </button>
                  </div>

                  <div className="space-y-3">
                    {(editing.options ?? []).map((opt: QuestionOption, idx: number) => {
                      const isCorrect =
                        editing.format === 'pg'
                          ? editing.correctKey === opt.key
                          : (editing.correctKeys ?? []).includes(opt.key);
                      return (
                        <div
                          key={opt.key}
                          className="rounded-2xl border border-[#E2E8F0] bg-white p-3 space-y-2.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <label className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-bold text-[#0F172A] shrink-0 cursor-pointer">
                              {editing.format === 'pg' ? (
                                <input
                                  type="radio"
                                  name="correctKey"
                                  checked={isCorrect}
                                  onChange={() => setEditing({ ...editing, correctKey: opt.key })}
                                  className="w-4 h-4 accent-[#1D4ED8]"
                                />
                              ) : (
                                <input
                                  type="checkbox"
                                  checked={isCorrect}
                                  onChange={() => {
                                    const prev = editing.correctKeys ?? [];
                                    const next = prev.includes(opt.key)
                                      ? prev.filter((k) => k !== opt.key)
                                      : [...prev, opt.key];
                                    setEditing({ ...editing, correctKeys: next });
                                  }}
                                  className="w-4 h-4 accent-[#1D4ED8]"
                                />
                              )}
                              <span className="tabular-nums-mono">{opt.key}.</span>
                            </label>
                            <input
                              type="text"
                              value={opt.text}
                              onChange={(e) => {
                                const nextOpts = [...(editing.options ?? [])];
                                nextOpts[idx] = { ...opt, text: e.target.value };
                                setEditing({ ...editing, options: nextOpts });
                              }}
                              placeholder={`Teks pilihan ${opt.key} (boleh kosong jika memakai gambar)`}
                              className="flex-1 min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] focus:bg-white"
                            />
                          </div>
                          <div className="pl-7">
                            <ImageFieldInput
                              compact
                              maxWidth={520}
                              value={opt.imageUrl}
                              onChange={(url) => {
                                const nextOpts = [...(editing.options ?? [])];
                                nextOpts[idx] = { ...opt, imageUrl: url };
                                setEditing({ ...editing, options: nextOpts });
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {editing.format === 'pgk_kategori' && (
                <div className="rounded-2xl bg-[#F4F5F7] p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-extrabold text-[#111318]">
                      Daftar Pernyataan (Tentukan Kunci Benar / Salah)
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        const list = editing.statements ?? [];
                        setEditing({
                          ...editing,
                          statements: [
                            ...list,
                            { id: `s${list.length + 1}`, text: '', isTrue: true },
                          ],
                        });
                      }}
                      className="text-xs font-bold text-[#C2462A] underline cursor-pointer"
                    >
                      + Tambah Pernyataan
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {(editing.statements ?? []).map((st: CategoryStatement, idx: number) => (
                      <div key={st.id} className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <input
                          type="text"
                          value={st.text}
                          onChange={(e) => {
                            const next = [...(editing.statements ?? [])];
                            next[idx] = { ...st, text: e.target.value };
                            setEditing({ ...editing, statements: next });
                          }}
                          placeholder={`Pernyataan ${idx + 1}`}
                          className="flex-1 min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-white"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...(editing.statements ?? [])];
                              next[idx] = { ...st, isTrue: true };
                              setEditing({ ...editing, statements: next });
                            }}
                            className={`min-h-[44px] px-3.5 rounded-full text-xs font-bold border cursor-pointer ${
                              st.isTrue
                                ? 'bg-[#156E48] text-white border-[#156E48]'
                                : 'bg-white text-[#525866] border-[#D4D7DF]'
                            }`}
                          >
                            Benar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const next = [...(editing.statements ?? [])];
                              next[idx] = { ...st, isTrue: false };
                              setEditing({ ...editing, statements: next });
                            }}
                            className={`min-h-[44px] px-3.5 rounded-full text-xs font-bold border cursor-pointer ${
                              !st.isTrue
                                ? 'bg-[#BA2525] text-white border-[#BA2525]'
                                : 'bg-white text-[#525866] border-[#D4D7DF]'
                            }`}
                          >
                            Salah
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label htmlFor="ed-expl" className="block text-xs font-bold text-[#111318] mb-1">
                  Pembahasan Detail
                </label>
                <textarea
                  id="ed-expl"
                  rows={3}
                  value={editing.explanation}
                  onChange={(e) => setEditing({ ...editing, explanation: e.target.value })}
                  placeholder="Jelaskan langkah penyelesaian atau alasan kunci jawaban..."
                  className="w-full px-3.5 py-2.5 text-sm rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                />
              </div>

              <div className="pt-3 border-t border-[#E2E8F0] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={closeEditor}
                  className="min-h-[44px] px-5 py-2 rounded-full text-sm font-bold border border-[#CBD5E1] bg-white cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="tka-btn min-h-[44px] px-6 py-2 rounded-full text-sm font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
                >
                  Simpan ke Bank Soal JSON
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* CBT Preview Modal */}
      {previewQ && (
        <ModalPortal>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-title"
          className="tka-modal-backdrop fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewQ(null);
          }}
        >
          <div className="tka-modal-panel bg-white rounded-3xl border border-[#E7E8EC] shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto tka-scroll p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E7E8EC] pb-3.5">
              <div>
                <p className="text-xs font-bold text-[#C2462A] tabular-nums-mono">
                  PRATINJAU TAMPILAN CBT MURID
                </p>
                <h2 id="preview-title" className="text-base font-extrabold text-[#111318]">
                  {subjectMap.get(previewQ.subjectId)?.name ?? previewQ.subjectId} | {previewQ.subtopic}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setPreviewQ(null)}
                aria-label="Tutup pratinjau"
                className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[#F4F5F7] inline-flex items-center justify-center text-[#525866] cursor-pointer"
              >
                <IconClose className="w-5 h-5" />
              </button>
            </div>

            {previewQ.stimulus && (
              <div className="rounded-2xl bg-[#F4F5F7] p-4 text-sm text-[#111318] leading-relaxed">
                {previewQ.stimulus}
              </div>
            )}

            {previewQ.imageUrl && (
              <figure className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 text-center space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewQ.imageUrl}
                  alt={previewQ.imageCaption ?? 'Ilustrasi soal'}
                  className="max-h-64 w-auto mx-auto object-contain rounded-xl"
                />
                {previewQ.imageCaption && (
                  <figcaption className="text-xs text-[#475569]">{previewQ.imageCaption}</figcaption>
                )}
              </figure>
            )}

            <p className="text-base font-extrabold text-[#111318] leading-relaxed">{previewQ.stem}</p>

            {previewQ.options && (
              <div
                className={
                  previewQ.options.some((o) => Boolean(o.imageUrl))
                    ? 'grid grid-cols-1 sm:grid-cols-2 gap-3'
                    : 'space-y-2'
                }
              >
                {previewQ.options.map((opt) => {
                  const isKey =
                    previewQ.format === 'pg'
                      ? previewQ.correctKey === opt.key
                      : (previewQ.correctKeys ?? []).includes(opt.key);
                  return (
                    <div
                      key={opt.key}
                      className={`p-3.5 rounded-2xl border text-sm space-y-2 ${
                        isKey
                          ? 'bg-[#ECFDF5] border-[#0F766E] text-[#0F172A]'
                          : 'bg-white border-[#E2E8F0] text-[#0F172A]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-bold tabular-nums-mono">{opt.key}.</span>
                        {opt.text && <span className="flex-1">{opt.text}</span>}
                        {isKey && (
                          <span className="text-xs font-bold text-[#0F766E] shrink-0">Kunci</span>
                        )}
                      </div>
                      {opt.imageUrl && (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={opt.imageUrl}
                          alt={`Gambar opsi ${opt.key}`}
                          className="max-h-36 w-auto mx-auto object-contain rounded-xl border border-[#E2E8F0] bg-white p-1"
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {previewQ.statements && (
              <div className="overflow-x-auto rounded-2xl border border-[#E7E8EC]">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#F4F5F7] border-b border-[#E7E8EC] text-xs">
                      <th className="p-3 text-left">Pernyataan</th>
                      <th className="p-3 text-center w-24">Kunci</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF0F4]">
                    {previewQ.statements.map((st) => (
                      <tr key={st.id}>
                        <td className="p-3">{st.text}</td>
                        <td className="p-3 text-center font-bold">
                          <span className={st.isTrue ? 'text-[#156E48]' : 'text-[#BA2525]'}>
                            {st.isTrue ? 'Benar' : 'Salah'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="rounded-2xl bg-[#F4F5F7] p-4 space-y-1">
              <p className="text-xs font-extrabold text-[#111318]">Pembahasan Guru:</p>
              <p className="text-xs sm:text-sm text-[#525866] leading-relaxed">{previewQ.explanation}</p>
            </div>
          </div>
        </div>
        </ModalPortal>
      )}

      {/* Import JSON Modal */}
      {importOpen && (
        <ModalPortal>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="import-title"
          className="tka-modal-backdrop fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setImportOpen(false);
          }}
        >
          <div className="tka-modal-panel bg-white rounded-3xl border border-[#E7E8EC] shadow-2xl w-full max-w-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E7E8EC] pb-3.5">
              <h2 id="import-title" className="text-lg font-extrabold text-[#111318]">
                Import Bank Soal dari File JSON
              </h2>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                aria-label="Tutup dialog import"
                className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[#F4F5F7] inline-flex items-center justify-center cursor-pointer"
              >
                <IconClose className="w-5 h-5" />
              </button>
            </div>

            {importError && (
              <div
                role="alert"
                className="rounded-2xl bg-[#FDEEEE] border border-[#F8D0D0] text-[#BA2525] px-4 py-3 text-sm"
              >
                {importError}
              </div>
            )}

            <form onSubmit={handleImportSubmit} className="space-y-4">
              <div>
                <label htmlFor="json-file" className="block text-xs font-bold text-[#111318] mb-1.5">
                  Pilih Berkas .json (Opsional)
                </label>
                <input
                  id="json-file"
                  type="file"
                  accept=".json,application/json"
                  onChange={handleFileUpload}
                  className="text-xs text-[#525866]"
                />
              </div>
              <div>
                <label htmlFor="json-text" className="block text-xs font-bold text-[#111318] mb-1.5">
                  Atau Tempel Array JSON Soal
                </label>
                <textarea
                  id="json-text"
                  rows={8}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder='[{"subjectId":"matematika-wajib","jenjang":"SMA_SMK","topic":"Aljabar","subtopic":"SPL","format":"pg","stem":"...","options":[{"key":"A","text":"..."}],"correctKey":"A"}]'
                  className="w-full p-3.5 text-xs tabular-nums-mono rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-full text-sm font-bold border border-[#D4D7DF] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="tka-btn min-h-[44px] px-6 py-2 rounded-full text-sm font-bold bg-[#1D4ED8] hover:bg-[#1E40AF] text-white cursor-pointer"
                >
                  Proses Import JSON
                </button>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}

function BankSoalRouteBridge() {
  const searchParams = useSearchParams();
  const isNew = searchParams.get('new') === '1';
  return <BankSoalContent key={isNew ? 'new' : 'list'} initialNew={isNew} />;
}

export default function CMSBankSoalPage() {
  return (
    <AppShell allowedRoles={['super_admin', 'guru']} hideRightPanel>
      <Suspense fallback={<div className="p-6 text-sm text-[#475569]">Memuat Bank Soal...</div>}>
        <BankSoalRouteBridge />
      </Suspense>
    </AppShell>
  );
}
