'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { IconCheck, IconDownload, IconUpload } from '@/components/Icons';
import { formatDateTimeID } from '@/lib/formatters';
import {
  apiQBApplyImportBatch,
  apiQBCreateImportBatch,
  apiQBGetImportBatch,
  apiQBGetMeta,
  apiQBListImportBatches,
  FALLBACK_QB_CSV_TEMPLATE,
  FALLBACK_QB_META,
  getQBTemplateDownloadUrl,
  loadLocalQBStore,
  saveLocalQBStore,
  stripHtmlToText,
  type QBDetailDTO,
  type QBDifficulty,
  type QBImportBatchDTO,
  type QBImportRowDTO,
  type QBImportRowInput,
  type QBMetaResponse,
  type QBQuestionType,
  type QBSourceType,
} from '@/lib/question-bank-api';

/** RFC-4180 compliant CSV parser (supports quoted fields, commas, and newlines inside HTML). */
function parseCsvMatrix(raw: string): string[][] {
  const clean = raw.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function parseImportRowsFromFile(filename: string, content: string): QBImportRowInput[] {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.json')) {
    const parsed = JSON.parse(content) as unknown;
    const arr = Array.isArray(parsed)
      ? parsed
      : typeof parsed === 'object' && parsed && 'rows' in parsed && Array.isArray((parsed as { rows: unknown[] }).rows)
      ? (parsed as { rows: Record<string, unknown>[] }).rows
      : [];
    return arr.map((item, idx) => {
      const r = item as Record<string, unknown>;
      return {
        row_number: Number(r.row_number) || idx + 1,
        question_code: String(r.question_code || '').trim(),
        level_code: String(r.level_code || '').trim().toUpperCase(),
        grade_no: Number(r.grade_no) || 0,
        subject_code: String(r.subject_code || '').trim().toUpperCase(),
        competency_code: String(r.competency_code || '').trim().toUpperCase(),
        topic_code: String(r.topic_code || '').trim().toUpperCase(),
        question_type: String(r.question_type || 'MCQ_SINGLE').trim().toUpperCase(),
        difficulty: String(r.difficulty || 'MEDIUM').trim().toUpperCase(),
        estimated_seconds: Number(r.estimated_seconds) || 90,
        stimulus_html: String(r.stimulus_html || '').trim(),
        stem_html: String(r.stem_html || '').trim(),
        explanation_html: String(r.explanation_html || '').trim(),
        option_a: String(r.option_a || '').trim(),
        option_b: String(r.option_b || '').trim(),
        option_c: String(r.option_c || '').trim(),
        option_d: String(r.option_d || '').trim(),
        option_e: String(r.option_e || '').trim(),
        correct_labels: String(r.correct_labels || '').trim().toUpperCase(),
        source_type: String(r.source_type || 'ORIGINAL').trim().toUpperCase(),
        source_note: String(r.source_note || '').trim(),
        tags: String(r.tags || '').trim(),
      };
    });
  }

  const matrix = parseCsvMatrix(content);
  if (matrix.length < 2) return [];
  const headers = matrix[0].map((h) => h.toLowerCase().trim());
  const getCol = (cols: string[], name: string) => {
    const idx = headers.indexOf(name);
    return idx >= 0 ? cols[idx] || '' : '';
  };

  return matrix.slice(1).map((cols, idx) => ({
    row_number: idx + 2,
    question_code: getCol(cols, 'external_ref') || getCol(cols, 'question_code'),
    level_code: getCol(cols, 'level_code').toUpperCase(),
    grade_no: Number(getCol(cols, 'grade_no')) || 0,
    subject_code: getCol(cols, 'subject_code').toUpperCase(),
    competency_code: getCol(cols, 'competency_code').toUpperCase(),
    topic_code: getCol(cols, 'topic_code').toUpperCase(),
    question_type: (getCol(cols, 'type') || getCol(cols, 'question_type') || 'SINGLE_CHOICE').toUpperCase(),
    difficulty: (getCol(cols, 'difficulty') || 'MEDIUM').toUpperCase(),
    estimated_seconds: Number(getCol(cols, 'estimated_seconds')) || 90,
    stimulus_html: getCol(cols, 'stimulus_html'),
    stem_html: getCol(cols, 'stem') || getCol(cols, 'stem_html'),
    explanation_html: getCol(cols, 'explanation') || getCol(cols, 'explanation_html'),
    option_a: getCol(cols, 'option_a'),
    option_b: getCol(cols, 'option_b'),
    option_c: getCol(cols, 'option_c'),
    option_d: getCol(cols, 'option_d'),
    option_e: getCol(cols, 'option_e'),
    correct_labels: (getCol(cols, 'correct_options') || getCol(cols, 'correct_labels')).toUpperCase(),
    source_type: (getCol(cols, 'source_type') || 'ORIGINAL').toUpperCase(),
    source_note: getCol(cols, 'source_ref') || getCol(cols, 'source_note'),
    tags: getCol(cols, 'tags'),
  }));
}

function labelBatchStatus(status: QBImportBatchDTO['status']): string {
  switch (status) {
    case 'STAGED':
      return 'Menunggu Validasi';
    case 'VALIDATED':
      return 'Siap Diterapkan';
    case 'APPLIED':
      return 'Diterapkan';
    case 'FAILED':
      return 'Gagal';
  }
}

function labelRowStatus(status: QBImportRowDTO['status']): string {
  switch (status) {
    case 'VALID':
      return 'Valid';
    case 'INVALID':
      return 'Perlu Perbaikan';
    case 'DUPLICATE':
      return 'Duplikat';
    case 'APPLIED':
      return 'Tersimpan Draft';
  }
}

function ImporSoalContent() {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [meta, setMeta] = useState<QBMetaResponse>(FALLBACK_QB_META);
  const [batches, setBatches] = useState<QBImportBatchDTO[]>([]);
  const [activeBatch, setActiveBatch] = useState<QBImportBatchDTO | null>(null);
  const [usingLocal, setUsingLocal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadBatches = useCallback(async () => {
    const [mRes, bRes] = await Promise.all([apiQBGetMeta(), apiQBListImportBatches()]);
    if (mRes.ok) setMeta(mRes.data);
    if (bRes.ok) {
      setUsingLocal(false);
      setBatches(bRes.data);
    } else if (bRes.unreachable) {
      setUsingLocal(true);
    }
  }, []);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  const handleDownloadTemplate = async () => {
    try {
      const res = await fetch(getQBTemplateDownloadUrl(), { credentials: 'include' });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'template_impor_soal_garuda_cerdas.csv';
        a.click();
        URL.revokeObjectURL(url);
        return;
      }
    } catch {
      // Fallback to client template
    }
    const blob = new Blob([FALLBACK_QB_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template_impor_soal_garuda_cerdas.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const validateLocally = (filename: string, rows: QBImportRowInput[]): QBImportBatchDTO => {
    const existingCodes = new Set(loadLocalQBStore().map((q) => q.question_code.toUpperCase()));
    const seenCodes = new Set<string>();
    const evaluated: QBImportRowDTO[] = rows.map((r, idx) => {
      const errors: string[] = [];
      let status: QBImportRowDTO['status'] = 'VALID';
      const lv = meta.levels.find((l) => l.code === r.level_code);
      if (!lv) errors.push(`Jenjang "${r.level_code}" tidak dikenali`);
      const gr = lv ? meta.grades.find((g) => g.level_id === lv.id && g.grade_no === r.grade_no) : null;
      if (lv && !gr) errors.push(`Kelas ${r.grade_no} tidak sesuai jenjang ${r.level_code}`);
      const subj = meta.subjects.find((s) => s.code.toUpperCase() === r.subject_code);
      if (!subj) errors.push(`Kode mapel "${r.subject_code}" tidak ditemukan`);
      const comp = meta.competencies.find((c) => c.code.toUpperCase() === r.competency_code);
      if (!comp) errors.push(`Kode kompetensi "${r.competency_code}" tidak ditemukan`);
      if (stripHtmlToText(r.stem_html).length < 5) errors.push('Teks pertanyaan minimal 5 karakter');
      if (stripHtmlToText(r.explanation_html).length < 5) errors.push('Pembahasan wajib diisi');
      const opts = [r.option_a, r.option_b, r.option_c, r.option_d, r.option_e].filter(Boolean);
      if (opts.length < 3) errors.push('Minimal 3 pilihan jawaban harus terisi');
      if (!r.correct_labels) errors.push('Kunci jawaban belum diisi');

      if (r.question_code) {
        const up = r.question_code.toUpperCase();
        if (existingCodes.has(up) || seenCodes.has(up)) {
          status = 'DUPLICATE';
          errors.push(`Kode soal "${up}" sudah terdaftar`);
        }
        seenCodes.add(up);
      }

      if (errors.length > 0 && status !== 'DUPLICATE') {
        status = 'INVALID';
      }

      return {
        id: `row-${Date.now()}-${idx}`,
        row_number: r.row_number,
        status,
        error_message: errors.length > 0 ? errors.join('; ') : null,
        raw_payload: r as unknown as Record<string, unknown>,
        created_question_id: null,
      };
    });

    return {
      id: `batch-local-${Date.now().toString(36)}`,
      filename,
      status: 'VALIDATED',
      total_rows: evaluated.length,
      valid_rows: evaluated.filter((r) => r.status === 'VALID').length,
      invalid_rows: evaluated.filter((r) => r.status === 'INVALID').length,
      duplicate_rows: evaluated.filter((r) => r.status === 'DUPLICATE').length,
      applied_rows: 0,
      created_at: new Date().toISOString(),
      applied_at: null,
      rows: evaluated,
    };
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setMessage(null);
    setBusy(true);

    try {
      const content = await file.text();
      const rows = parseImportRowsFromFile(file.name, content);
      if (rows.length === 0) {
        setMessage({
          type: 'error',
          text: 'File kosong atau format kolom tidak sesuai template CSV/JSON.',
        });
        setBusy(false);
        return;
      }

      const res = await apiQBCreateImportBatch(file.name, rows);
      if (res.ok) {
        setUsingLocal(false);
        setActiveBatch(res.data);
        setBatches((prev) => [res.data, ...prev]);
        setMessage({
          type: 'success',
          text: `Berhasil memvalidasi ${res.data.total_rows} baris (${res.data.valid_rows} valid, ${res.data.invalid_rows} perlu perbaikan, ${res.data.duplicate_rows} duplikat).`,
        });
      } else if (res.unreachable) {
        setUsingLocal(true);
        const batch = validateLocally(file.name, rows);
        setActiveBatch(batch);
        setBatches((prev) => [batch, ...prev]);
        setMessage({
          type: 'success',
          text: `Validasi selesai: ${batch.valid_rows} baris valid siap diterapkan sebagai Draft.`,
        });
      } else {
        setMessage({ type: 'error', text: res.detail });
      }
    } catch {
      setMessage({
        type: 'error',
        text: 'Gagal membaca file. Pastikan format CSV atau JSON valid.',
      });
    }
    setBusy(false);
  };

  const handleApplyBatch = async () => {
    if (!activeBatch || activeBatch.valid_rows === 0) return;
    setBusy(true);
    setMessage(null);

    if (usingLocal) {
      const existing = loadLocalQBStore();
      const nowIso = new Date().toISOString();
      const createdList: QBDetailDTO[] = [];
      const nextRows: QBImportRowDTO[] = (activeBatch.rows || []).map((row) => {
        if (row.status !== 'VALID') return row;
        const r = row.raw_payload as unknown as QBImportRowInput;
        const lv = meta.levels.find((l) => l.code === r.level_code) || meta.levels[0];
        const gr =
          meta.grades.find((g) => g.level_id === lv.id && g.grade_no === r.grade_no) ||
          meta.grades[0];
        const subj =
          meta.subjects.find((s) => s.code.toUpperCase() === r.subject_code) || meta.subjects[0];
        const comp =
          meta.competencies.find((c) => c.code.toUpperCase() === r.competency_code) ||
          meta.competencies[0];
        const top = meta.topics.find((t) => t.code.toUpperCase() === (r.topic_code || ''));
        const id = `qb-imp-${Date.now().toString(36)}-${row.row_number}`;
        const vid = `${id}-v1`;
        const correctSet = new Set(
          (r.correct_labels || '')
            .split(/[;,|]/)
            .map((x) => x.trim().toUpperCase())
            .filter(Boolean)
        );
        const rawOpts = [
          ['A', r.option_a],
          ['B', r.option_b],
          ['C', r.option_c],
          ['D', r.option_d],
          ['E', r.option_e],
        ].filter(([, text]) => Boolean(text));

        createdList.push({
          id,
          question_code:
            r.question_code ||
            `Q-${subj.code.split('-')[0]}-${String(existing.length + createdList.length + 1).padStart(3, '0')}`,
          current_published_version_id: null,
          version_id: vid,
          version_no: 1,
          status: 'DRAFT',
          level_id: lv.id,
          level_code: lv.code,
          level_name: lv.name,
          grade_id: gr.id,
          grade_name: gr.name,
          subject_id: subj.id,
          subject_code: subj.code,
          subject_name: subj.name,
          competency_id: comp.id,
          competency_name: comp.name,
          topic_id: top?.id || null,
          topic_name: top?.name || null,
          question_type: (r.question_type as QBQuestionType) || 'MCQ_SINGLE',
          difficulty: (r.difficulty as QBDifficulty) || 'MEDIUM',
          estimated_seconds: r.estimated_seconds || 90,
          stimulus_html: r.stimulus_html || null,
          stem_html: r.stem_html.startsWith('<') ? r.stem_html : `<p>${r.stem_html}</p>`,
          stem_text: stripHtmlToText(r.stem_html),
          stem_image_url: null,
          stem_image_alt: null,
          explanation_html: r.explanation_html.startsWith('<')
            ? r.explanation_html
            : `<p>${r.explanation_html}</p>`,
          source_type: (r.source_type as QBSourceType) || 'ORIGINAL',
          source_note: r.source_note || 'Impor Massal Bank Soal',
          tags: (r.tags || '')
            .split(/[;,]/)
            .map((t) => t.trim())
            .filter(Boolean),
          author_id: 'user-admin-1',
          author_name: 'Tim Penyusun',
          submitted_at: null,
          approved_at: null,
          published_at: null,
          created_at: nowIso,
          updated_at: nowIso,
          options: rawOpts.map(([lbl, txt], idx) => ({
            id: `${vid}-opt-${idx + 1}`,
            position: idx + 1,
            label: lbl as string,
            content_html: `<p>${txt}</p>`,
            content_text: stripHtmlToText(txt as string),
            is_correct: correctSet.has(lbl as string),
          })),
          reviews: [],
          versions: [
            {
              id: vid,
              version_no: 1,
              status: 'DRAFT',
              author_name: 'Tim Penyusun',
              updated_at: nowIso,
              published_at: null,
            },
          ],
        });

        return { ...row, status: 'APPLIED', created_question_id: id };
      });

      saveLocalQBStore([...createdList, ...existing]);
      const appliedBatch: QBImportBatchDTO = {
        ...activeBatch,
        status: 'APPLIED',
        applied_rows: createdList.length,
        applied_at: nowIso,
        rows: nextRows,
      };
      setActiveBatch(appliedBatch);
      setBatches((prev) => prev.map((b) => (b.id === appliedBatch.id ? appliedBatch : b)));
      setMessage({
        type: 'success',
        text: `${createdList.length} soal berhasil dimasukkan ke Bank Soal dengan status Draft.`,
      });
      setBusy(false);
      return;
    }

    const res = await apiQBApplyImportBatch(activeBatch.id);
    if (res.ok) {
      setActiveBatch(res.data);
      setBatches((prev) => prev.map((b) => (b.id === res.data.id ? res.data : b)));
      setMessage({
        type: 'success',
        text: `${res.data.applied_rows} soal valid berhasil dibuat sebagai Draft di Bank Soal.`,
      });
    } else {
      setMessage({ type: 'error', text: res.detail });
    }
    setBusy(false);
  };

  const openBatchDetail = async (batch: QBImportBatchDTO) => {
    if (batch.rows) {
      setActiveBatch(batch);
      return;
    }
    setBusy(true);
    const res = await apiQBGetImportBatch(batch.id);
    if (res.ok) {
      setActiveBatch(res.data);
    }
    setBusy(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
        <div>
          <Link
            href="/cms/bank-soal"
            className="text-xs font-bold text-[#B91C1C] hover:underline inline-block mb-1"
          >
            ← Kembali ke Daftar Bank Soal
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Impor Soal Massal
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Unggah banyak soal sekaligus menggunakan file CSV atau JSON. Seluruh hasil impor masuk sebagai <strong>Draft</strong> untuk direview sebelum dipublikasikan.
          </p>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-sm font-semibold border ${
            message.type === 'success'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Steps 1 & 2 Side by Side */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-sm font-extrabold inline-flex items-center justify-center shrink-0">
              1
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A]">Unduh Template CSV</h2>
              <p className="text-xs text-[#64748B]">
                Gunakan format resmi agar jenjang, mata pelajaran, kompetensi, dan kunci jawaban terbaca akurat.
              </p>
            </div>
          </div>

          <div className="text-xs text-[#475569] space-y-1.5 leading-relaxed">
            <p>
              <strong>Kolom wajib:</strong> <code className="px-1.5 py-0.5 rounded bg-[#F1F5F9]">level_code</code>,{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#F1F5F9]">grade_no</code>,{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#F1F5F9]">subject_code</code>,{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#F1F5F9]">competency_code</code>,{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#F1F5F9]">stem_html</code>,{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#F1F5F9]">option_a..d</code>,{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#F1F5F9]">correct_labels</code>, dan{' '}
              <code className="px-1.5 py-0.5 rounded bg-[#F1F5F9]">explanation_html</code>.
            </p>
            <p>
              Contoh kode mapel aktif: <strong>MTK-SD</strong>, <strong>BIN-SD</strong>, <strong>MTK-SMP</strong>,{' '}
              <strong>MTK-SMA</strong>, <strong>FIS-SMA</strong>, <strong>EKO-SMA</strong>.
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-full border border-[#0F172A] bg-white hover:bg-[#F8FAFC] text-xs sm:text-sm font-bold text-[#0F172A] cursor-pointer"
          >
            <IconDownload className="w-4 h-4" />
            <span>Unduh Template CSV</span>
          </button>
        </div>

        <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-6 space-y-4">
          <div className="flex items-center gap-3">
            <span className="w-8 h-8 rounded-full bg-[#B91C1C] text-white text-sm font-extrabold inline-flex items-center justify-center shrink-0">
              2
            </span>
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A]">Unggah &amp; Validasi File</h2>
              <p className="text-xs text-[#64748B]">
                Sistem akan memeriksa setiap baris sebelum menyimpan data ke Bank Soal.
              </p>
            </div>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            onChange={handleFileSelected}
            className="hidden"
          />

          <div
            onClick={() => !busy && fileRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !busy) fileRef.current?.click();
            }}
            className="rounded-2xl border-2 border-dashed border-[#CBD5E1] hover:border-[#B91C1C] bg-[#F8FAFC] hover:bg-[#FFF9F9] p-6 text-center transition-colors cursor-pointer space-y-2"
          >
            <div className="w-10 h-10 mx-auto rounded-2xl bg-white border border-[#E2E8F0] inline-flex items-center justify-center text-[#B91C1C]">
              <IconUpload className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-[#0F172A]">
              {busy ? 'Sedang memvalidasi file...' : 'Klik untuk memilih file CSV atau JSON'}
            </p>
            <p className="text-xs text-[#64748B]">Maksimal 500 soal per sekali unggah</p>
          </div>
        </div>
      </div>

      {/* Step 3: Staging Validation Preview */}
      {activeBatch && (
        <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-[#F1F5F9] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                Langkah 3 • Pratinjau Validasi
              </p>
              <h2 className="text-lg font-extrabold text-[#0F172A] mt-0.5">
                {activeBatch.filename}
              </h2>
              <p className="text-xs text-[#64748B]">
                Total {activeBatch.total_rows} baris •{' '}
                <strong className="text-[#047857]">{activeBatch.valid_rows} valid</strong> •{' '}
                <strong className="text-[#B91C1C]">{activeBatch.invalid_rows} perlu perbaikan</strong> •{' '}
                <strong className="text-[#B45309]">{activeBatch.duplicate_rows} duplikat</strong>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {activeBatch.status === 'APPLIED' ? (
                <Link
                  href="/cms/bank-soal"
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#0F766E] text-white text-xs sm:text-sm font-bold"
                >
                  <IconCheck className="w-4 h-4" />
                  <span>Lihat {activeBatch.applied_rows} Draft di Bank Soal →</span>
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={busy || activeBatch.valid_rows === 0}
                  onClick={handleApplyBatch}
                  className="tka-btn min-h-[42px] px-6 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold disabled:opacity-50 cursor-pointer"
                >
                  {busy
                    ? 'Menerapkan...'
                    : `Terapkan ${activeBatch.valid_rows} Soal Valid sebagai Draft`}
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#475569]">
                  <th className="py-3 px-4 font-extrabold">Baris</th>
                  <th className="py-3 px-4 font-extrabold">Kode &amp; Mapel</th>
                  <th className="py-3 px-4 font-extrabold min-w-[240px]">Cuplikan Pertanyaan</th>
                  <th className="py-3 px-4 font-extrabold">Status</th>
                  <th className="py-3 px-4 font-extrabold">Catatan Validasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {(activeBatch.rows || []).map((row) => {
                  const p = row.raw_payload as Record<string, unknown>;
                  const stem = stripHtmlToText(String(p.stem_html || ''));
                  return (
                    <tr key={row.id} className="hover:bg-[#F8FAFC]/80">
                      <td className="py-3 px-4 font-bold tabular-nums-mono text-[#64748B]">
                        #{row.row_number}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-bold text-[#0F172A] tabular-nums-mono">
                          {String(p.question_code || 'Otomatis')}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          {String(p.level_code || '-')} • Kelas {String(p.grade_no || '-')} •{' '}
                          {String(p.subject_code || '-')}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-[#334155]">
                        <p className="line-clamp-2">{stem || '(Pertanyaan kosong)'}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                            row.status === 'VALID' || row.status === 'APPLIED'
                              ? 'bg-[#ECFDF5] text-[#047857]'
                              : row.status === 'DUPLICATE'
                              ? 'bg-[#FFFBEB] text-[#B45309]'
                              : 'bg-[#FEF2F2] text-[#B91C1C]'
                          }`}
                        >
                          {labelRowStatus(row.status)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#64748B]">
                        {row.error_message || 'Siap disimpan sebagai Draft'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Import Batch History */}
      <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 overflow-hidden">
        <div className="px-6 py-4 border-b border-[#F1F5F9]">
          <h2 className="text-base font-extrabold text-[#0F172A]">Riwayat Impor Soal</h2>
        </div>
        {batches.length === 0 ? (
          <p className="p-6 text-xs sm:text-sm text-[#64748B]">
            Belum ada riwayat impor soal. Unggah file CSV atau JSON pertama Anda di atas.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#475569]">
                  <th className="py-3 px-5 font-extrabold">Nama File</th>
                  <th className="py-3 px-4 font-extrabold">Waktu</th>
                  <th className="py-3 px-3 font-extrabold text-center">Total</th>
                  <th className="py-3 px-3 font-extrabold text-center">Valid</th>
                  <th className="py-3 px-3 font-extrabold text-center">Diterapkan</th>
                  <th className="py-3 px-4 font-extrabold">Status</th>
                  <th className="py-3 px-5 font-extrabold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {batches.map((b) => (
                  <tr key={b.id} className="hover:bg-[#F8FAFC]/80">
                    <td className="py-3.5 px-5 font-bold text-[#0F172A]">{b.filename}</td>
                    <td className="py-3.5 px-4 text-[#64748B] whitespace-nowrap">
                      {formatDateTimeID(b.created_at)}
                    </td>
                    <td className="py-3.5 px-3 text-center font-bold tabular-nums-mono">
                      {b.total_rows}
                    </td>
                    <td className="py-3.5 px-3 text-center font-bold tabular-nums-mono text-[#047857]">
                      {b.valid_rows}
                    </td>
                    <td className="py-3.5 px-3 text-center font-bold tabular-nums-mono text-[#1D4ED8]">
                      {b.applied_rows}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          b.status === 'APPLIED'
                            ? 'bg-[#ECFDF5] text-[#047857]'
                            : 'bg-[#FFFBEB] text-[#B45309]'
                        }`}
                      >
                        {labelBatchStatus(b.status)}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => openBatchDetail(b)}
                        className="text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
                      >
                        Lihat Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ImporSoalPage() {
  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <ImporSoalContent />
    </AppShell>
  );
}
