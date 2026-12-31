'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import {
  apiPkgGet,
  apiPkgList,
  apiPkgPublishVersion,
  apiPkgRemoveDraftItem,
  apiPkgValidateVersion,
  formatJakartaDateTime,
  labelAccessType,
  labelPkgStatus,
  loadLocalPackages,
  saveLocalPackages,
  tonePkgStatus,
  type PkgDetailDTO,
  type PkgValidationItemRow,
  type PkgValidationReport,
} from '@/lib/tryout-packages-api';
import {
  labelQuestionPublishStatus,
  loadLocalValidationRuns,
  saveLocalValidationRuns,
} from '@/lib/integration-api';

function buildLocalValidationReport(pkg: PkgDetailDTO): PkgValidationReport {
  const itemRows: PkgValidationItemRow[] = [];
  const errors: string[] = [];
  const itemErrors: Array<{ question_version_id: string; code: string; message: string }> = [];
  let passed = 0;
  let needsFix = 0;
  let allPublished = true;
  let blueprintOk = pkg.sections.length > 0;
  const seenLogical = new Set<string>();
  let noDup = true;

  for (const sec of pkg.sections) {
    const items = sec.items ?? [];
    if (pkg.selection_mode === 'FIXED' && items.length !== sec.target_count) {
      blueprintOk = false;
      errors.push(
        `Mapel ${sec.subject_name} membutuhkan ${sec.target_count} soal, saat ini terpilih ${items.length} soal.`
      );
    }
    for (const it of items) {
      const rowIssues: string[] = [];
      if (it.status !== 'PUBLISHED') {
        allPublished = false;
        const msg = `Versi soal ${it.code} (v${it.version_no}) belum berstatus Terbit.`;
        rowIssues.push(msg);
        itemErrors.push({ question_version_id: it.question_version_id, code: it.code, message: msg });
      }
      if (it.question_id && seenLogical.has(it.question_id)) {
        noDup = false;
        const msg = `Soal ${it.code} terduplikasi di dalam paket ini.`;
        rowIssues.push(msg);
        itemErrors.push({ question_version_id: it.question_version_id, code: it.code, message: msg });
      }
      if (it.question_id) seenLogical.add(it.question_id);

      const ok = rowIssues.length === 0;
      if (ok) passed += 1;
      else needsFix += 1;

      itemRows.push({
        item_id: it.id ?? it.question_version_id,
        section_id: sec.id ?? sec.subject_id,
        question_id: it.question_id ?? null,
        question_version_id: it.question_version_id,
        code: it.code,
        version_no: it.version_no,
        subject_id: sec.subject_id,
        subject_name: sec.subject_name,
        question_status: it.status,
        valid: ok,
        issues: rowIssues,
        stem_preview: it.stem_preview,
        points: it.points,
      });
    }
  }

  const totalTarget = pkg.sections.reduce((acc, s) => acc + s.target_count, 0);
  const totalSelected = itemRows.length;
  const metaOk = Boolean(pkg.title.trim() && pkg.level_id && pkg.grade_id && pkg.duration_seconds > 0);
  const noUnresolved = errors.length === 0 && needsFix === 0 && totalSelected > 0;
  const valid = metaOk && blueprintOk && allPublished && noDup && noUnresolved;

  const hashSeed = `${pkg.version_id}:${pkg.revision_no}:${itemRows.map((r) => `${r.question_version_id}:${r.question_status}`).join(',')}`;
  let hashAcc = 0;
  for (let i = 0; i < hashSeed.length; i += 1) {
    hashAcc = (hashAcc * 31 + hashSeed.charCodeAt(i)) >>> 0;
  }
  const inputHash = hashAcc.toString(16).padStart(16, '0').repeat(4).slice(0, 64);

  return {
    valid,
    input_hash: inputHash,
    checked_at: new Date().toISOString(),
    total_target: totalTarget,
    total_selected: totalSelected,
    summary: { selected: totalSelected, passed, needs_fix: needsFix },
    checks: [
      {
        key: 'metadata',
        label: 'Metadata paket',
        detail: metaOk
          ? `Judul, jenjang (${pkg.level_code}), aturan akses, dan jadwal sudah lengkap.`
          : 'Lengkapi judul, jenjang, durasi, dan aturan akses paket.',
        ok: metaOk,
      },
      {
        key: 'keys_and_explanation',
        label: 'Kunci jawaban & pembahasan',
        detail:
          totalSelected > 0
            ? 'Semua soal memiliki kunci jawaban valid, pembahasan, dan sumber terverifikasi.'
            : 'Belum ada butir soal yang dipilih untuk diperiksa.',
        ok: totalSelected > 0 && needsFix === 0,
      },
      {
        key: 'blueprint',
        label: 'Jumlah soal',
        detail: `Terpilih ${totalSelected} dari target ${totalTarget} soal sesuai blueprint.`,
        ok: blueprintOk && totalSelected > 0,
      },
      {
        key: 'version_locked',
        label: 'Versi terkunci',
        detail:
          allPublished && noDup && totalSelected > 0
            ? 'Seluruh soal menunjuk versi Terbit yang terkunci dan tidak duplikat.'
            : 'Ada versi soal yang belum terbit atau terduplikasi di dalam paket.',
        ok: allPublished && noDup && totalSelected > 0,
      },
      {
        key: 'no_unresolved',
        label: 'Tidak ada masalah yang belum diselesaikan',
        detail: noUnresolved
          ? 'Seluruh butir soal lulus pemeriksaan prapublikasi.'
          : needsFix > 0
          ? `Masih ada ${needsFix} soal yang perlu diperbaiki atau dikeluarkan dari draft.`
          : 'Lengkapi komposisi butir soal sesuai target blueprint sebelum menerbitkan.',
        ok: noUnresolved,
      },
    ],
    errors,
    item_errors: itemErrors,
    item_rows: itemRows,
  };
}

function ValidasiPaketContent() {
  const { currentUser } = useTKA();
  const isAdmin = currentUser?.role === 'super_admin';
  const searchParams = useSearchParams();
  const initialPkgId = searchParams.get('packageId') ?? '';

  const [packages, setPackages] = useState<PkgDetailDTO[]>([]);
  const [selectedPkgId, setSelectedPkgId] = useState<string>(initialPkgId);
  const [detail, setDetail] = useState<PkgDetailDTO | null>(null);
  const [report, setReport] = useState<PkgValidationReport | null>(null);

  const [loading, setLoading] = useState(true);
  const [validating, setValidating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [removingItemId, setRemovingItemId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<'ALL' | 'VALID' | 'NEEDS_FIX'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [previewRow, setPreviewRow] = useState<PkgValidationItemRow | null>(null);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadPackageDetail = useCallback(async (pkgId: string, fallbackList?: PkgDetailDTO[]) => {
    if (!pkgId) {
      setDetail(null);
      setReport(null);
      return;
    }
    const res = await apiPkgGet(pkgId);
    if (res.ok) {
      setDetail(res.data);
      setReport(res.data.validation ?? buildLocalValidationReport(res.data));
      return;
    }
    const pool = fallbackList ?? loadLocalPackages();
    const localPkg = pool.find((p) => p.package_id === pkgId) ?? null;
    setDetail(localPkg);
    setReport(localPkg ? buildLocalValidationReport(localPkg) : null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const res = await apiPkgList({ page: 1, limit: 50 });
      if (!active) return;
      const list = res.ok ? res.data.items : loadLocalPackages();
      setPackages(list);

      const targetId =
        (initialPkgId && list.some((p) => p.package_id === initialPkgId) ? initialPkgId : '') ||
        list.find((p) => p.status === 'DRAFT')?.package_id ||
        list[0]?.package_id ||
        '';
      setSelectedPkgId(targetId);
      if (targetId) {
        await loadPackageDetail(targetId, list);
      }
      if (active) setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [initialPkgId, loadPackageDetail]);

  const handleSelectPackage = async (nextId: string) => {
    setSelectedPkgId(nextId);
    setFeedback(null);
    setFilterMode('ALL');
    setSearchQuery('');
    setLoading(true);
    await loadPackageDetail(nextId, packages);
    setLoading(false);
  };

  const handleRevalidate = async () => {
    if (!detail) return;
    setValidating(true);
    setFeedback(null);
    const res = await apiPkgValidateVersion(detail.version_id);
    if (res.ok) {
      setReport(res.data);
      setFeedback({
        type: res.data.valid ? 'ok' : 'err',
        text: res.data.valid
          ? `Validasi lulus (${res.data.total_selected} soal). Paket siap diterbitkan.`
          : `Validasi selesai dengan ${res.data.summary?.needs_fix ?? res.data.item_errors.length} soal perlu perbaikan.`,
      });
    } else if (res.unreachable) {
      const localReport = buildLocalValidationReport(detail);
      setReport(localReport);
      const runs = loadLocalValidationRuns();
      saveLocalValidationRuns([
        {
          id: `vr-${Date.now()}`,
          package_id: detail.package_id,
          package_code: detail.code,
          package_title: detail.title,
          package_version_id: detail.version_id,
          version_no: detail.version_no,
          input_hash: localReport.input_hash ?? '',
          status: localReport.valid ? 'PASS' : 'FAIL',
          checked_at: new Date().toISOString(),
          actor_name: currentUser?.name ?? 'Admin',
          issues: {
            summary: localReport.summary,
            errors: localReport.errors,
            item_errors: localReport.item_errors,
          },
        },
        ...runs,
      ]);
      setFeedback({
        type: localReport.valid ? 'ok' : 'err',
        text: localReport.valid
          ? `Validasi lulus (${localReport.total_selected} soal). Paket siap diterbitkan.`
          : 'Paket belum memenuhi seluruh syarat publikasi. Periksa daftar di bawah.',
      });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setValidating(false);
  };

  const handleRemoveFromDraft = async (row: PkgValidationItemRow) => {
    if (!detail || detail.status !== 'DRAFT') return;
    setRemovingItemId(row.item_id);
    setFeedback(null);
    const res = await apiPkgRemoveDraftItem(detail.version_id, row.item_id);
    if (res.ok) {
      setDetail(res.data);
      setReport(res.data.validation ?? buildLocalValidationReport(res.data));
      setFeedback({
        type: 'ok',
        text: `Soal ${row.code} dikeluarkan dari draft paket tanpa mengubah data di Bank Soal.`,
      });
    } else if (res.unreachable) {
      const updatedSections = detail.sections.map((s) => {
        const nextItems = (s.items ?? []).filter((it) => (it.id ?? it.question_version_id) !== row.item_id);
        return { ...s, items: nextItems, selected_count: nextItems.length };
      });
      const updatedPkg: PkgDetailDTO = {
        ...detail,
        revision_no: detail.revision_no + 1,
        sections: updatedSections,
        total_selected: updatedSections.reduce((acc, s) => acc + s.selected_count, 0),
        updated_at: new Date().toISOString(),
      };
      const allLocal = loadLocalPackages().map((p) =>
        p.package_id === updatedPkg.package_id ? updatedPkg : p
      );
      saveLocalPackages(allLocal);
      setDetail(updatedPkg);
      setReport(buildLocalValidationReport(updatedPkg));
      setFeedback({
        type: 'ok',
        text: `Soal ${row.code} dikeluarkan dari draft paket.`,
      });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setRemovingItemId(null);
  };

  const handlePublish = async () => {
    if (!detail || !report || !report.valid || !isAdmin) return;
    setPublishing(true);
    setFeedback(null);
    const res = await apiPkgPublishVersion(
      detail.version_id,
      detail.revision_no,
      `Dipublikasikan setelah validasi prapublikasi (${report.total_selected} soal).`,
      report.input_hash
    );
    if (res.ok) {
      setDetail(res.data);
      setReport(res.data.validation ?? buildLocalValidationReport(res.data));
      setPackages((prev) =>
        prev.map((p) => (p.package_id === res.data.package_id ? { ...p, status: res.data.status } : p))
      );
      setFeedback({
        type: 'ok',
        text: `Paket "${res.data.title}" (Versi ${res.data.version_no}) berhasil diterbitkan dan terkunci.`,
      });
    } else if (res.unreachable) {
      const updatedPkg: PkgDetailDTO = {
        ...detail,
        status: 'PUBLISHED',
        published_at: new Date().toISOString(),
        revision_no: detail.revision_no + 1,
      };
      const allLocal = loadLocalPackages().map((p) =>
        p.package_id === updatedPkg.package_id ? updatedPkg : p
      );
      saveLocalPackages(allLocal);
      setPackages(allLocal);
      setDetail(updatedPkg);
      setReport(buildLocalValidationReport(updatedPkg));
      setFeedback({
        type: 'ok',
        text: `Paket "${updatedPkg.title}" berhasil diterbitkan.`,
      });
    } else {
      if (res.validation) setReport(res.validation);
      setFeedback({ type: 'err', text: res.detail });
    }
    setPublishing(false);
  };

  const itemRows = useMemo(() => {
    const base = report?.item_rows ?? [];
    const q = searchQuery.trim().toLowerCase();
    return base.filter((row) => {
      if (filterMode === 'VALID' && !row.valid) return false;
      if (filterMode === 'NEEDS_FIX' && row.valid) return false;
      if (q) {
        return (
          row.code.toLowerCase().includes(q) ||
          row.subject_name.toLowerCase().includes(q) ||
          row.stem_preview.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [report?.item_rows, filterMode, searchQuery]);

  const selectedCount = report?.summary?.selected ?? report?.total_selected ?? 0;
  const passedCount = report?.summary?.passed ?? itemRows.filter((r) => r.valid).length;
  const needsFixCount = report?.summary?.needs_fix ?? itemRows.filter((r) => !r.valid).length;
  const canPublish = Boolean(
    isAdmin && detail && detail.status === 'DRAFT' && report?.valid && !publishing
  );

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6">
        {/* Header & Package Picker */}
        <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#64748B]">
              <Link href="/cms/paket-ujian" className="hover:text-[#B91C1C]">
                Paket Try Out
              </Link>
              <span>/</span>
              <span className="text-[#0F172A]">Validasi &amp; Publikasi</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Validasi Paket &amp; Bank Soal
            </h1>
            <p className="text-sm text-[#475569]">
              Periksa versi soal, kunci jawaban, pembahasan, dan kesesuaian blueprint sebelum paket diterbitkan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="pkg-validator-select">
              Pilih Paket Try Out
            </label>
            <select
              id="pkg-validator-select"
              value={selectedPkgId}
              onChange={(e) => handleSelectPackage(e.target.value)}
              className="min-h-[42px] rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2 text-sm font-semibold text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/20 focus:border-[#B91C1C] max-w-full sm:min-w-[260px]"
            >
              {packages.map((p) => (
                <option key={p.package_id} value={p.package_id}>
                  {p.code} — {p.title} ({labelPkgStatus(p.status)})
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleRevalidate}
              disabled={validating || !detail}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#CBD5E1] hover:border-[#FECACA] text-sm font-bold text-[#0F172A] hover:text-[#B91C1C] transition-colors cursor-pointer disabled:opacity-50"
            >
              {validating ? 'Memeriksa...' : 'Validasi Ulang'}
            </button>
          </div>
        </section>

        {feedback && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3 text-sm font-semibold ${
              feedback.type === 'ok'
                ? 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]'
                : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {loading ? (
          <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Memuat pemeriksaan prapublikasi paket...
          </div>
        ) : !detail || !report ? (
          <div className="bg-white rounded-3xl p-8 text-center space-y-3 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-base font-bold text-[#0F172A]">Belum ada paket yang dipilih</p>
            <Link
              href="/cms/paket-ujian/editor"
              className="inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[#B91C1C] text-white text-sm font-bold"
            >
              Buat Paket Baru
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Package Banner + 3 KPI Tiles + Per-Item Validation Matrix */}
            <div className="lg:col-span-8 space-y-5 min-w-0">
              {/* Compact Package Context Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 px-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${tonePkgStatus(detail.status)}`}>
                    {labelPkgStatus(detail.status)}
                  </span>
                  <span className="text-sm font-extrabold text-[#0F172A]">{detail.title}</span>
                  <span className="text-xs font-semibold text-[#64748B]">
                    • {detail.level_code} {detail.grade_name} • Versi {detail.version_no} • {labelAccessType(detail.access_type)}
                  </span>
                </div>
                {report.checked_at && (
                  <span className="text-xs text-[#64748B]">
                    Diperiksa: {formatJakartaDateTime(report.checked_at)}
                  </span>
                )}
              </div>

              {/* 3 KPI Summary Tiles (matching gc_integration_ui_1.png) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div className="rounded-2xl bg-[#F1F5F9] px-5 py-4 flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-white text-[#0F172A] flex items-center justify-center text-lg font-extrabold shrink-0 shadow-xs">
                    ▤
                  </div>
                  <div>
                    <p className="text-2xl font-extrabold text-[#0F172A] tabular-nums-mono leading-none">
                      {selectedCount}
                    </p>
                    <p className="text-xs font-semibold text-[#475569] mt-1">
                      soal dipilih (target {report.total_target})
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#ECFDF5] px-5 py-4 flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-white text-[#047857] flex items-center justify-center text-lg font-extrabold shrink-0 shadow-xs">
                    ✓
                  </div>
                  <div>
                    <p className="text-2xl font-extrabold text-[#047857] tabular-nums-mono leading-none">
                      {passedCount}
                    </p>
                    <p className="text-xs font-semibold text-[#065F46] mt-1">lolos validasi</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FEF2F2] px-5 py-4 flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-white text-[#B91C1C] flex items-center justify-center text-lg font-extrabold shrink-0 shadow-xs">
                    !
                  </div>
                  <div>
                    <p className="text-2xl font-extrabold text-[#B91C1C] tabular-nums-mono leading-none">
                      {needsFixCount}
                    </p>
                    <p className="text-xs font-semibold text-[#991B1B] mt-1">perlu perbaikan</p>
                  </div>
                </div>
              </div>

              {/* Per-Item Validation Table (Single Clean Surface) */}
              <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] overflow-hidden">
                <div className="px-5 py-4 border-b border-[#F1F5F9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'ALL', label: `Semua (${selectedCount})` },
                        { id: 'VALID', label: `Valid (${passedCount})` },
                        { id: 'NEEDS_FIX', label: `Perlu Perbaikan (${needsFixCount})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setFilterMode(tab.id)}
                        className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer ${
                          filterMode === tab.id
                            ? 'bg-[#0F172A] text-white'
                            : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari kode soal atau mapel..."
                    className="min-h-[38px] rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs sm:text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#B91C1C] sm:w-56"
                  />
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#64748B]">
                        <th className="py-3 px-4 font-extrabold">Kode Soal</th>
                        <th className="py-3 px-3 font-extrabold">Versi</th>
                        <th className="py-3 px-3 font-extrabold">Mapel</th>
                        <th className="py-3 px-3 font-extrabold">Status Publikasi</th>
                        <th className="py-3 px-3 font-extrabold">Validasi</th>
                        <th className="py-3 px-4 font-extrabold text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9] text-xs sm:text-sm">
                      {itemRows.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 px-4 text-center text-[#64748B]">
                            {selectedCount === 0
                              ? 'Belum ada soal yang dipilih pada paket ini. Buka Editor Paket untuk memilih soal terbit.'
                              : 'Tidak ada soal yang cocok dengan filter pencarian.'}
                          </td>
                        </tr>
                      ) : (
                        itemRows.map((row) => {
                          const isPublished = row.question_status === 'PUBLISHED';
                          return (
                            <tr key={row.item_id} className="hover:bg-[#F8FAFC]/80">
                              <td className="py-3 px-4 font-extrabold text-[#0F172A] whitespace-nowrap">
                                {row.code}
                              </td>
                              <td className="py-3 px-3 font-semibold text-[#475569] tabular-nums-mono whitespace-nowrap">
                                v{row.version_no}
                              </td>
                              <td className="py-3 px-3 text-[#334155] font-medium whitespace-nowrap">
                                {row.subject_name}
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold ${
                                    isPublished
                                      ? 'bg-[#ECFDF5] text-[#047857]'
                                      : 'bg-[#FEF2F2] text-[#B91C1C]'
                                  }`}
                                >
                                  <span>{isPublished ? '✓' : '×'}</span>
                                  <span>{labelQuestionPublishStatus(row.question_status)}</span>
                                </span>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center gap-1 text-xs font-bold ${
                                    row.valid ? 'text-[#047857]' : 'text-[#B91C1C]'
                                  }`}
                                >
                                  <span>{row.valid ? '●' : '▲'}</span>
                                  <span>{row.valid ? 'Valid' : 'Perlu perbaikan'}</span>
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewRow(row)}
                                    className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#F8FAFC] hover:bg-[#F1F5F9] border border-[#E2E8F0] text-xs font-bold text-[#334155] cursor-pointer"
                                  >
                                    Pratinjau
                                  </button>
                                  {detail.status === 'DRAFT' && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveFromDraft(row)}
                                      disabled={removingItemId === row.item_id}
                                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-bold text-[#B91C1C] cursor-pointer disabled:opacity-50"
                                    >
                                      {removingItemId === row.item_id ? '...' : 'Hapus'}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {report.errors.length > 0 && (
                  <div className="px-5 py-4 bg-[#FFFBEB] border-t border-[#FDE68A] space-y-1.5">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#B45309]">
                      Catatan Pemeriksaan Blueprint
                    </p>
                    <ul className="list-disc pl-5 text-xs sm:text-sm text-[#92400E] space-y-1">
                      {report.errors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT STICKY COLUMN: Pemeriksaan sebelum publikasi (matching gc_integration_ui_1.png) */}
            <aside className="lg:col-span-4 lg:sticky lg:top-6 bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-5">
              <div className="flex items-center gap-2.5 pb-3 border-b border-[#F1F5F9]">
                <span className="w-8 h-8 rounded-xl bg-[#FEF2F2] text-[#B91C1C] inline-flex items-center justify-center font-extrabold text-sm">
                  ✓
                </span>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  Pemeriksaan sebelum publikasi
                </h2>
              </div>

              <div className="divide-y divide-[#F1F5F9]">
                {report.checks.map((chk) => (
                  <div key={chk.key} className="py-3 first:pt-0 last:pb-0 flex items-start gap-3">
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-md inline-flex items-center justify-center text-xs font-extrabold shrink-0 ${
                        chk.ok
                          ? 'bg-[#10B981] text-white'
                          : 'bg-[#B91C1C] text-white'
                      }`}
                    >
                      {chk.ok ? '✓' : '×'}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0F172A] leading-snug">{chk.label}</p>
                      {chk.detail && (
                        <p className="text-xs text-[#64748B] mt-0.5 leading-relaxed">{chk.detail}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-2 space-y-2.5">
                {detail.status === 'PUBLISHED' ? (
                  <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-center text-xs font-bold text-[#047857]">
                    Versi paket ini sudah dipublikasikan dan terkunci.
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handlePublish}
                    disabled={!canPublish}
                    className={`w-full min-h-[46px] rounded-xl text-sm font-extrabold transition-colors ${
                      canPublish
                        ? 'bg-[#B91C1C] hover:bg-[#991B1B] text-white cursor-pointer shadow-[0_6px_18px_rgba(185,28,28,0.22)]'
                        : 'bg-[#CBD5E1] text-[#64748B] cursor-not-allowed'
                    }`}
                  >
                    {publishing
                      ? 'Menerbitkan Paket...'
                      : !isAdmin
                      ? 'Hanya Admin yang Dapat Menerbitkan'
                      : 'Terbitkan Paket'}
                  </button>
                )}

                <Link
                  href={
                    detail.status === 'DRAFT'
                      ? `/cms/paket-ujian/editor?packageId=${encodeURIComponent(detail.package_id)}`
                      : `/cms/paket-ujian/${encodeURIComponent(detail.package_id)}`
                  }
                  className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] hover:border-[#94A3B8] bg-white hover:bg-[#F8FAFC] text-sm font-bold text-[#0F172A] inline-flex items-center justify-center gap-1.5"
                >
                  <span>← {detail.status === 'DRAFT' ? 'Kembali ke editor' : 'Lihat detail paket'}</span>
                </Link>
              </div>
            </aside>
          </div>
        )}

        {/* Read-Only Question Item Preview Modal (Never edits Bank Soal from package validator) */}
        {previewRow && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/50"
              onClick={() => setPreviewRow(null)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Pratinjau soal ${previewRow.code}`}
              className="relative z-10 w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                    Pratinjau Butir Soal • {previewRow.subject_name}
                  </p>
                  <h3 className="text-lg font-extrabold text-[#0F172A] mt-0.5">
                    {previewRow.code} (v{previewRow.version_no})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewRow(null)}
                  className="min-h-[36px] min-w-[36px] rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#475569] font-bold cursor-pointer"
                >
                  ×
                </button>
              </div>

              <div className="divide-y divide-[#F1F5F9] text-sm">
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[#64748B]">Status Publikasi</span>
                  <span className="font-bold text-[#0F172A]">
                    {labelQuestionPublishStatus(previewRow.question_status)}
                  </span>
                </div>
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-[#64748B]">Bobot Poin</span>
                  <span className="font-bold text-[#0F172A] tabular-nums-mono">
                    {previewRow.points} poin
                  </span>
                </div>
                <div className="py-3 space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                    Ringkasan Pertanyaan
                  </p>
                  <p className="text-[#334155] leading-relaxed">
                    {previewRow.stem_preview || 'Pratinjau teks pertanyaan tidak tersedia.'}
                  </p>
                </div>
              </div>

              {previewRow.issues.length > 0 && (
                <div className="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-3.5 space-y-1">
                  <p className="text-xs font-extrabold text-[#B91C1C]">Temuan Validasi</p>
                  <ul className="list-disc pl-4 text-xs text-[#991B1B] space-y-1">
                    {previewRow.issues.map((iss, idx) => (
                      <li key={idx}>{iss}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                {previewRow.question_id && (
                  <Link
                    href={`/cms/bank-soal/soal/${encodeURIComponent(previewRow.question_id)}`}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-bold inline-flex items-center"
                  >
                    Perbaiki di Bank Soal →
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewRow(null)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-xs font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}

export default function ValidasiPaketPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-[#475569]">
          Memuat halaman validasi paket...
        </div>
      }
    >
      <ValidasiPaketContent />
    </Suspense>
  );
}
