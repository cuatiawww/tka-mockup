'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { PaginationBar } from '@/components/PaginationBar';
import { useTKA } from '@/components/TKAProvider';
import { IconAlert, IconCheck } from '@/components/Icons';
import { labelDifficulty, labelFormat, labelJenjang, subjectChipTone } from '@/lib/formatters';
import type { ExamPackage, Jenjang } from '@/types/tka';

function ExamEditorContent() {
  const { store, currentUser, saveExam } = useTKA();
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('id');

  const existing = useMemo(
    () => (editId ? store.exams.find((e) => e.id === editId) ?? null : null),
    [editId, store.exams]
  );

  const [title, setTitle] = useState(existing?.title ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [jenjang, setJenjang] = useState<Jenjang>(existing?.jenjang ?? 'SMA_SMK');
  const [durationMinutes, setDurationMinutes] = useState<number>(existing?.durationMinutes ?? 30);
  const [status, setStatus] = useState<'published' | 'draft'>(existing?.status ?? 'published');
  const [questionIds, setQuestionIds] = useState<string[]>(existing?.questionIds ?? []);

  const [pickerSubject, setPickerSubject] = useState<string>('all');
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerPage, setPickerPage] = useState(1);
  const [pickerPageSize, setPickerPageSize] = useState(10);
  const [error, setError] = useState<string | null>(null);

  const subjectMap = useMemo(() => new Map(store.subjects.map((s) => [s.id, s])), [store.subjects]);
  const questionMap = useMemo(() => new Map(store.questions.map((q) => [q.id, q])), [store.questions]);

  const eligibleSubjects = useMemo(
    () => store.subjects.filter((s) => s.jenjang.includes(jenjang)),
    [jenjang, store.subjects]
  );

  const eligibleQuestions = useMemo(() => {
    const q = pickerQuery.trim().toLowerCase();
    return store.questions.filter((item) => {
      if (item.jenjang !== jenjang) return false;
      if (pickerSubject !== 'all' && item.subjectId !== pickerSubject) return false;
      if (q) {
        const hay = `${item.stem} ${item.topic} ${item.subtopic}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jenjang, pickerQuery, pickerSubject, store.questions]);

  const safePickerPage = Math.min(
    pickerPage,
    Math.max(1, Math.ceil(eligibleQuestions.length / pickerPageSize))
  );
  const paginatedPool = eligibleQuestions.slice(
    (safePickerPage - 1) * pickerPageSize,
    safePickerPage * pickerPageSize
  );

  const toggleQuestion = (qId: string) => {
    setQuestionIds((prev) =>
      prev.includes(qId) ? prev.filter((id) => id !== qId) : [...prev, qId]
    );
  };

  const handleJenjangChange = (next: Jenjang) => {
    setJenjang(next);
    setPickerSubject('all');
    setPickerPage(1);
    setQuestionIds((prev) => prev.filter((id) => questionMap.get(id)?.jenjang === next));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Judul paket ujian wajib diisi.');
      return;
    }
    if (questionIds.length === 0) {
      setError('Pilih minimal 1 butir soal pada Langkah 2.');
      return;
    }
    const subjectIds = Array.from(
      new Set(
        questionIds
          .map((id) => questionMap.get(id)?.subjectId)
          .filter((sid): sid is string => Boolean(sid))
      )
    );

    const payload: ExamPackage = {
      id: existing?.id ?? `exam-${Date.now().toString(36)}`,
      title: title.trim(),
      description: description.trim() || 'Paket simulasi TKA.',
      jenjang,
      subjectIds,
      durationMinutes: Math.max(5, Number(durationMinutes) || 20),
      questionIds,
      status,
      createdBy: existing?.createdBy ?? currentUser?.id ?? 'user-guru-1',
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    saveExam(payload);
    router.push('/cms/paket-ujian');
  };

  return (
    <form onSubmit={handleSave} className="space-y-6" noValidate>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div className="space-y-1.5">
          <Link
            href="/cms/paket-ujian"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#B91C1C] hover:underline"
          >
            <span>←</span>
            <span>Kembali ke Daftar Paket Ujian</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            {existing ? 'Sunting Paket Ujian' : 'Buat Paket Ujian Baru'}
          </h1>
          <p className="text-xs sm:text-sm text-[#475569]">
            Isi informasi paket di Langkah 1, lalu centang butir soal di Langkah 2.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/cms/paket-ujian"
            className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-full border border-[#CBD5E1] bg-white text-xs sm:text-sm font-bold text-[#0F172A]"
          >
            Batal
          </Link>
          <button
            type="submit"
            className="tka-btn min-h-[42px] inline-flex items-center gap-2 px-6 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
          >
            <IconCheck className="w-4 h-4" />
            <span>Simpan Paket ({questionIds.length} Soal)</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] px-4 py-3 text-sm font-semibold"
        >
          <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Step 1: Exam Metadata */}
      <section className="tka-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5 border-b border-[#F1F5F9] pb-3">
          <span className="w-7 h-7 rounded-full bg-[#0F172A] text-white text-xs font-extrabold inline-flex items-center justify-center">
            1
          </span>
          <h2 className="text-base font-extrabold text-[#0F172A]">Informasi Paket Ujian</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="ex-title" className="block text-xs font-bold text-[#0F172A] mb-1.5">
              Judul Paket Ujian
            </label>
            <input
              id="ex-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Tryout TKA Wajib SMA - Paket B"
              className="w-full min-h-[44px] px-4 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
            />
          </div>

          <div>
            <label htmlFor="ex-jenjang" className="block text-xs font-bold text-[#0F172A] mb-1.5">
              Jenjang
            </label>
            <select
              id="ex-jenjang"
              value={jenjang}
              onChange={(e) => handleJenjangChange(e.target.value as Jenjang)}
              className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
            >
              <option value="SMA_SMK">SMA / SMK</option>
              <option value="SMP">SMP / MTs</option>
              <option value="SD">SD / MI</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="ex-dur" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                Durasi (mnt)
              </label>
              <input
                id="ex-dur"
                type="number"
                min={5}
                max={240}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] tabular-nums-mono"
              />
            </div>
            <div>
              <label htmlFor="ex-status" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                Status
              </label>
              <select
                id="ex-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
              >
                <option value="published">Terbit</option>
                <option value="draft">Draf</option>
              </select>
            </div>
          </div>
        </div>

        <div>
          <label htmlFor="ex-desc" className="block text-xs font-bold text-[#0F172A] mb-1.5">
            Deskripsi Singkat (Opsional)
          </label>
          <textarea
            id="ex-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Keterangan cakupan materi atau tujuan try out..."
            className="w-full px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
          />
        </div>
      </section>

      {/* Step 2: Select Questions from Bank Soal */}
      <section className="tka-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#F1F5F9] pb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-full bg-[#B91C1C] text-white text-xs font-extrabold inline-flex items-center justify-center">
              2
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A]">
                Pilih Butir Soal ({labelJenjang(jenjang)})
              </h2>
              <p className="text-xs text-[#64748B]">
                Terpilih: <strong className="text-[#B91C1C]">{questionIds.length} soal</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter mata pelajaran soal"
              value={pickerSubject}
              onChange={(e) => {
                setPickerSubject(e.target.value);
                setPickerPage(1);
              }}
              className="min-h-[40px] px-3 py-1.5 text-xs font-bold rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
            >
              <option value="all">Semua Mapel ({labelJenjang(jenjang)})</option>
              {eligibleSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="search"
              value={pickerQuery}
              onChange={(e) => {
                setPickerQuery(e.target.value);
                setPickerPage(1);
              }}
              placeholder="Cari teks atau subtopik..."
              className="min-h-[40px] w-full sm:w-56 px-3.5 py-1.5 text-xs rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-2xl">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs uppercase text-[#475569]">
                <th className="py-3 px-4 w-12 text-center">Pilih</th>
                <th className="py-3 px-4 font-extrabold">Subtopik &amp; Pertanyaan</th>
                <th className="py-3 px-4 font-extrabold">Mapel</th>
                <th className="py-3 px-4 font-extrabold">Format &amp; Level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {paginatedPool.map((q) => {
                const checked = questionIds.includes(q.id);
                return (
                  <tr
                    key={q.id}
                    onClick={() => toggleQuestion(q.id)}
                    className={`cursor-pointer transition-colors ${
                      checked ? 'bg-[#FEF2F2]/70' : 'hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <td className="py-3.5 px-4 text-center align-top">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleQuestion(q.id)}
                        onClick={(e) => e.stopPropagation()}
                        className="w-4 h-4 mt-1 accent-[#B91C1C]"
                      />
                    </td>
                    <td className="py-3.5 px-4 align-top max-w-xl">
                      <p className="text-xs font-extrabold text-[#B91C1C]">{q.subtopic}</p>
                      <p className="text-xs sm:text-sm font-semibold text-[#0F172A] line-clamp-2 mt-0.5">
                        {q.stem}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap">
                      <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${subjectChipTone(q.subjectId)}`}>
                        {subjectMap.get(q.subjectId)?.name ?? q.subjectId}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 align-top whitespace-nowrap text-xs text-[#475569]">
                      <p className="font-bold text-[#0F172A]">{labelFormat(q.format)}</p>
                      <p>{labelDifficulty(q.difficulty)}</p>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <PaginationBar
          totalItems={eligibleQuestions.length}
          page={safePickerPage}
          pageSize={pickerPageSize}
          onPageChange={setPickerPage}
          onPageSizeChange={setPickerPageSize}
          itemLabel="soal tersedia"
        />
      </section>
    </form>
  );
}

export default function CMSPaketUjianEditorPage() {
  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <Suspense fallback={<div className="p-6 text-sm text-[#475569]">Memuat editor paket...</div>}>
        <ExamEditorContent />
      </Suspense>
    </AppShell>
  );
}
