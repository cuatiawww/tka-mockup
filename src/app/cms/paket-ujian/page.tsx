'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { ModalPortal } from '@/components/ModalPortal';
import { useTKA } from '@/components/TKAProvider';
import { IconAlert, IconClose, IconEdit, IconPlus, IconTrash } from '@/components/Icons';
import { labelDifficulty, labelFormat, labelJenjang, subjectChipTone } from '@/lib/formatters';
import type { ExamPackage, Jenjang } from '@/types/tka';

function createBlankExam(createdBy: string): ExamPackage {
  return {
    id: `exam-${Date.now().toString(36)}`,
    title: '',
    description: '',
    jenjang: 'SMA_SMK',
    subjectIds: [],
    durationMinutes: 20,
    questionIds: [],
    status: 'published',
    createdBy,
    createdAt: new Date().toISOString(),
  };
}

function PaketUjianContent({ initialNew }: { initialNew: boolean }) {
  const { store, currentUser, saveExam, removeExam } = useTKA();
  const router = useRouter();

  const [editing, setEditing] = useState<ExamPackage | null>(() =>
    initialNew ? createBlankExam(currentUser?.id ?? 'user-guru-1') : null
  );
  const [isNew, setIsNew] = useState<boolean>(initialNew);
  const [pickerSubject, setPickerSubject] = useState<string>('all');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const closeEditor = () => {
    setEditing(null);
    setError(null);
    if (initialNew) {
      router.replace('/cms/paket-ujian');
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditing(null);
        if (initialNew) router.replace('/cms/paket-ujian');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [initialNew, router]);

  const subjectMap = useMemo(() => new Map(store.subjects.map((s) => [s.id, s])), [store.subjects]);
  const questionMap = useMemo(() => new Map(store.questions.map((q) => [q.id, q])), [store.questions]);

  const standardExams = store.exams.filter((e) => !e.isAdaptive);
  const adaptiveCount = store.exams.filter((e) => e.isAdaptive).length;

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const toggleQuestionSelection = (qId: string) => {
    if (!editing) return;
    const exists = editing.questionIds.includes(qId);
    const nextIds = exists
      ? editing.questionIds.filter((id) => id !== qId)
      : [...editing.questionIds, qId];
    const nextSubjects = Array.from(
      new Set(
        nextIds
          .map((id) => questionMap.get(id)?.subjectId)
          .filter((sid): sid is string => Boolean(sid))
      )
    );
    setEditing({ ...editing, questionIds: nextIds, subjectIds: nextSubjects });
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setError(null);
    if (!editing.title.trim()) {
      setError('Judul paket ujian wajib diisi.');
      return;
    }
    if (editing.questionIds.length === 0) {
      setError('Pilih minimal 1 butir soal dari Bank Soal.');
      return;
    }
    if (editing.durationMinutes < 1) {
      setError('Durasi ujian minimal 1 menit.');
      return;
    }
    saveExam({
      ...editing,
      title: editing.title.trim(),
      description: editing.description.trim() || 'Paket simulasi TKA.',
    });
    closeEditor();
    showToast(
      isNew
        ? 'Paket ujian baru berhasil dibuat dan langsung tampil di LMS Murid.'
        : 'Perubahan paket ujian berhasil disimpan.'
    );
  };

  const eligibleQuestions = useMemo(() => {
    if (!editing) return [];
    return store.questions.filter((q) => {
      if (q.jenjang !== editing.jenjang) return false;
      if (pickerSubject !== 'all' && q.subjectId !== pickerSubject) return false;
      return true;
    });
  }, [editing, pickerSubject, store.questions]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#E7E8EC]">
        <div>
          <p className="text-xs font-bold text-[#C2462A] uppercase tracking-wider tabular-nums-mono">
            CMS Paket Ujian TKA
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#111318] mt-1">
            Kelola Paket Tryout &amp; Ujian
          </h1>
          <p className="text-sm text-[#525866] mt-1">
            Susun paket ujian dari Bank Soal. Paket berstatus Terbit otomatis muncul di beranda LMS murid.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setError(null);
            setIsNew(true);
            setPickerSubject('all');
            setEditing(createBlankExam(currentUser?.id ?? 'user-guru-1'));
          }}
          className="tka-btn min-h-[44px] inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-sm font-bold cursor-pointer"
        >
          <IconPlus className="w-4 h-4" />
          <span>Buat Paket Ujian</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="rounded-2xl bg-[#EAF7F0] border border-[#BCE5CE] text-[#156E48] px-4 py-3 text-sm font-bold"
        >
          {notice}
        </div>
      )}

      {adaptiveCount > 0 && (
        <div className="rounded-2xl tka-ambient-banner border border-[#ECE8F4] px-5 py-3.5 text-xs text-[#111318]">
          Selain {standardExams.length} paket standar di bawah, terdapat{' '}
          <strong className="tabular-nums-mono">{adaptiveCount}</strong> paket latihan adaptif personal yang dibangkitkan otomatis oleh mesin diagnostik AI untuk murid.
        </div>
      )}

      <div className="tka-auto-grid">
        {standardExams.map((exam) => (
          <article key={exam.id} className="tka-card tka-card-interactive p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#F4F5F7] text-[#111318]">
                  {labelJenjang(exam.jenjang)}
                </span>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    exam.status === 'published'
                      ? 'bg-[#EAF7F0] text-[#156E48] border border-[#BCE5CE]'
                      : 'bg-[#FEF5E6] text-[#8E5200] border border-[#F5DCB0]'
                  }`}
                >
                  {exam.status === 'published' ? 'Terbit di LMS' : 'Draf'}
                </span>
              </div>

              <h2 className="text-base font-extrabold text-[#111318]">{exam.title}</h2>
              <p className="text-xs text-[#525866] leading-relaxed">{exam.description}</p>

              <div className="flex flex-wrap gap-1.5 pt-1">
                {exam.subjectIds.map((sid) => (
                  <span
                    key={sid}
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${subjectChipTone(sid)}`}
                  >
                    {subjectMap.get(sid)?.name ?? sid}
                  </span>
                ))}
              </div>
            </div>

            <div className="pt-3 border-t border-[#EFF0F4] flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#525866] tabular-nums-mono">
                {exam.questionIds.length} soal | {exam.durationMinutes} mnt
              </p>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    saveExam({
                      ...exam,
                      status: exam.status === 'published' ? 'draft' : 'published',
                    })
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-full text-xs font-bold bg-[#F4F5F7] hover:bg-[#E7E8EC] text-[#111318] cursor-pointer"
                >
                  {exam.status === 'published' ? 'Draf' : 'Terbitkan'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setIsNew(false);
                    setPickerSubject('all');
                    setEditing(structuredClone(exam));
                  }}
                  className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border border-[#D4D7DF] bg-white text-[#111318] cursor-pointer"
                >
                  <IconEdit className="w-3.5 h-3.5" />
                  <span>Ubah</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (window.confirm(`Hapus paket "${exam.title}"?`)) {
                      removeExam(exam.id);
                      showToast('Paket ujian berhasil dihapus.');
                    }
                  }}
                  aria-label={`Hapus paket ${exam.title}`}
                  className="min-h-[38px] inline-flex items-center px-2.5 py-1.5 rounded-full text-xs font-bold border border-[#F8D0D0] bg-[#FDEEEE] text-[#BA2525] cursor-pointer"
                >
                  <IconTrash className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Create / Edit Exam Modal */}
      {editing && (
        <ModalPortal>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exam-modal-title"
          className="tka-modal-backdrop fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeEditor();
          }}
        >
          <div className="tka-modal-panel bg-white rounded-3xl border border-[#E2E8F0] shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-y-auto tka-scroll p-6 sm:p-7 space-y-5">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3.5">
              <h2 id="exam-modal-title" className="text-lg font-extrabold text-[#0F172A]">
                {isNew ? 'Susun Paket Ujian TKA Baru' : 'Sunting Paket Ujian TKA'}
              </h2>
              <button
                type="button"
                onClick={closeEditor}
                aria-label="Tutup dialog paket ujian"
                className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[#F4F7FB] inline-flex items-center justify-center cursor-pointer"
              >
                <IconClose className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl bg-[#FDEEEE] border border-[#F8D0D0] text-[#BA2525] px-4 py-3 text-sm"
              >
                <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-6">
                  <label htmlFor="ex-title" className="block text-xs font-bold text-[#111318] mb-1">
                    Judul Paket Ujian
                  </label>
                  <input
                    id="ex-title"
                    type="text"
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    placeholder="Contoh: Tryout TKA Wajib SMA - Paket B"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="ex-jenjang" className="block text-xs font-bold text-[#111318] mb-1">
                    Jenjang
                  </label>
                  <select
                    id="ex-jenjang"
                    value={editing.jenjang}
                    onChange={(e) => {
                      setPickerSubject('all');
                      setEditing({
                        ...editing,
                        jenjang: e.target.value as Jenjang,
                        questionIds: [],
                        subjectIds: [],
                      });
                    }}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7]"
                  >
                    <option value="SMA_SMK">SMA / MA / SMK</option>
                    <option value="SMP">SMP / MTs</option>
                    <option value="SD">SD / MI</option>
                  </select>
                </div>
                <div className="sm:col-span-3">
                  <label htmlFor="ex-dur" className="block text-xs font-bold text-[#111318] mb-1">
                    Durasi (Menit)
                  </label>
                  <input
                    id="ex-dur"
                    type="number"
                    min={1}
                    max={180}
                    value={editing.durationMinutes}
                    onChange={(e) =>
                      setEditing({ ...editing, durationMinutes: Number(e.target.value) || 15 })
                    }
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] tabular-nums-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ex-desc" className="block text-xs font-bold text-[#111318] mb-1">
                  Deskripsi Singkat
                </label>
                <input
                  id="ex-desc"
                  type="text"
                  value={editing.description}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                  placeholder="Jelaskan cakupan materi dan tujuan tryout ini"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white"
                />
              </div>

              <div className="rounded-2xl bg-[#F4F5F7] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-[#111318]">
                      Pilih Butir Soal dari Bank Soal ({editing.questionIds.length} terpilih)
                    </p>
                    <p className="text-[11px] text-[#525866]">
                      Menampilkan soal jenjang {labelJenjang(editing.jenjang)}.
                    </p>
                  </div>
                  <select
                    aria-label="Filter mata pelajaran soal"
                    value={pickerSubject}
                    onChange={(e) => setPickerSubject(e.target.value)}
                    className="min-h-[40px] px-3 py-1.5 text-xs rounded-xl border border-[#E7E8EC] bg-white"
                  >
                    <option value="all">Semua Mapel Jenjang Ini</option>
                    {store.subjects
                      .filter((s) => s.jenjang.includes(editing.jenjang))
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                  {eligibleQuestions.map((q) => {
                    const checked = editing.questionIds.includes(q.id);
                    return (
                      <label
                        key={q.id}
                        className={`flex items-start gap-3 p-3.5 rounded-2xl border text-xs cursor-pointer ${
                          checked
                            ? 'bg-white border-[#111318]'
                            : 'bg-white/75 border-[#E7E8EC] hover:bg-white'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleQuestionSelection(q.id)}
                          className="mt-0.5 w-4 h-4 accent-[#111318]"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5 font-bold text-[#111318]">
                            <span>{subjectMap.get(q.subjectId)?.name ?? q.subjectId}</span>
                            <span className="text-[#C2462A]">| {q.subtopic}</span>
                            <span className="text-[#525866] font-medium">
                              ({labelFormat(q.format)}, {labelDifficulty(q.difficulty)})
                            </span>
                          </div>
                          <p className="text-[#525866] mt-1 line-clamp-2">{q.stem}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#E7E8EC]">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#111318] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.status === 'published'}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        status: e.target.checked ? 'published' : 'draft',
                      })
                    }
                    className="w-4 h-4 accent-[#111318]"
                  />
                  <span>Langsung terbitkan ke LMS Murid</span>
                </label>

                <div className="flex items-center gap-2">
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
                    Simpan Paket Ujian
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
        </ModalPortal>
      )}
    </div>
  );
}

function PaketUjianRouteBridge() {
  const searchParams = useSearchParams();
  const isNew = searchParams.get('new') === '1';
  return <PaketUjianContent key={isNew ? 'new' : 'list'} initialNew={isNew} />;
}

export default function CMSPaketUjianPage() {
  return (
    <AppShell allowedRoles={['super_admin', 'guru']} hideRightPanel>
      <Suspense fallback={<div className="p-6 text-sm text-[#475569]">Memuat Paket Ujian...</div>}>
        <PaketUjianRouteBridge />
      </Suspense>
    </AppShell>
  );
}
