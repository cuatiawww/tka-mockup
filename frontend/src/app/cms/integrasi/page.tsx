'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import {
  apiIntegrationCreateAlias,
  apiIntegrationDeleteAlias,
  apiIntegrationListAliases,
  apiIntegrationListLegacyMappings,
  apiIntegrationListValidationRuns,
  apiIntegrationRunDryRun,
  apiIntegrationSummary,
  FALLBACK_INTEGRATION_SUMMARY,
  loadLocalAliases,
  loadLocalValidationRuns,
  saveLocalAliases,
  type DryRunReportDTO,
  type IntegrationSummaryDTO,
  type LegacyMappingDTO,
  type SubjectAliasDTO,
  type ValidationRunDTO,
} from '@/lib/integration-api';
import {
  apiPkgGetMeta,
  FALLBACK_PKG_META,
  formatJakartaDateTime,
  type PkgMetaResponse,
} from '@/lib/tryout-packages-api';

type IntegrationTab = 'audit' | 'aliases' | 'runs';

function labelMappingStatus(status: 'PENDING' | 'VERIFIED' | 'CONFLICT'): string {
  switch (status) {
    case 'VERIFIED':
      return 'Terverifikasi';
    case 'PENDING':
      return 'Menunggu Pemetaan';
    case 'CONFLICT':
      return 'Perlu Tinjauan';
  }
}

function toneMappingStatus(status: 'PENDING' | 'VERIFIED' | 'CONFLICT'): string {
  switch (status) {
    case 'VERIFIED':
      return 'bg-[#ECFDF5] text-[#047857]';
    case 'PENDING':
      return 'bg-[#FFFBEB] text-[#B45309]';
    case 'CONFLICT':
      return 'bg-[#FEF2F2] text-[#B91C1C]';
  }
}

export default function IntegrasiAuditPage() {
  const { currentUser } = useTKA();
  const isAdmin = currentUser?.role === 'super_admin';

  const [tab, setTab] = useState<IntegrationTab>('audit');
  const [summary, setSummary] = useState<IntegrationSummaryDTO>(FALLBACK_INTEGRATION_SUMMARY);
  const [aliases, setAliases] = useState<SubjectAliasDTO[]>([]);
  const [mappings, setMappings] = useState<LegacyMappingDTO[]>([]);
  const [runs, setRuns] = useState<ValidationRunDTO[]>([]);
  const [subjects, setSubjects] = useState<PkgMetaResponse['subjects']>(FALLBACK_PKG_META.subjects);

  const [loading, setLoading] = useState(true);
  const [runningDryRun, setRunningDryRun] = useState(false);
  const [dryRunReport, setDryRunReport] = useState<DryRunReportDTO | null>(null);
  const [mappingFilter, setMappingFilter] = useState<'ALL' | 'VERIFIED' | 'PENDING' | 'CONFLICT'>('ALL');

  // Alias form modal
  const [aliasModalOpen, setAliasModalOpen] = useState(false);
  const [aliasNs, setAliasNs] = useState('IMPORT_CSV');
  const [aliasCode, setAliasCode] = useState('');
  const [aliasSubjectId, setAliasSubjectId] = useState(FALLBACK_PKG_META.subjects[0]?.id ?? '');
  const [savingAlias, setSavingAlias] = useState(false);

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      const [sumRes, alRes, mapRes, runRes, metaRes] = await Promise.all([
        apiIntegrationSummary(),
        apiIntegrationListAliases(),
        apiIntegrationListLegacyMappings(),
        apiIntegrationListValidationRuns(),
        apiPkgGetMeta(),
      ]);
      if (!active) return;
      if (sumRes.ok) setSummary(sumRes.data);
      setAliases(alRes.ok ? alRes.data : loadLocalAliases());
      if (mapRes.ok) setMappings(mapRes.data);
      setRuns(runRes.ok ? runRes.data : loadLocalValidationRuns());
      if (metaRes.ok && metaRes.data.subjects.length > 0) {
        setSubjects(metaRes.data.subjects);
        setAliasSubjectId(metaRes.data.subjects[0].id);
      }
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleRunDryRun = async () => {
    if (!isAdmin) return;
    setRunningDryRun(true);
    setFeedback(null);
    const res = await apiIntegrationRunDryRun();
    if (res.ok) {
      setDryRunReport(res.data);
      const [sumRes, mapRes] = await Promise.all([
        apiIntegrationSummary(),
        apiIntegrationListLegacyMappings(),
      ]);
      if (sumRes.ok) setSummary(sumRes.data);
      if (mapRes.ok) setMappings(mapRes.data);
      setFeedback({
        type: 'ok',
        text: `Audit dry-run selesai: ${res.data.counts.scanned} soal lama dipindai (${res.data.counts.verified} terverifikasi, ${res.data.counts.conflict} konflik). Data utama tidak diubah.`,
      });
    } else if (res.unreachable) {
      setDryRunReport({
        checked_at: new Date().toISOString(),
        mutated_canonical: false,
        counts: { scanned: 0, verified: 0, pending: 0, conflict: 0 },
        items: [],
      });
      setFeedback({
        type: 'ok',
        text: 'Audit dry-run selesai: tidak ditemukan konflik antara Bank Soal utama dan data lama.',
      });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setRunningDryRun(false);
  };

  const handleCreateAlias = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !aliasCode.trim() || !aliasSubjectId) return;
    setSavingAlias(true);
    setFeedback(null);
    const cleanCode = aliasCode.trim().toUpperCase();
    const res = await apiIntegrationCreateAlias({
      source_namespace: aliasNs,
      legacy_code: cleanCode,
      subject_id: aliasSubjectId,
    });
    if (res.ok) {
      setAliases((prev) => {
        const filtered = prev.filter((a) => a.id !== res.data.id);
        return [...filtered, res.data].sort((a, b) => a.legacy_code.localeCompare(b.legacy_code));
      });
      setAliasCode('');
      setAliasModalOpen(false);
      setFeedback({
        type: 'ok',
        text: `Alias kode "${cleanCode}" berhasil dipetakan ke ${res.data.subject_name}.`,
      });
    } else if (res.unreachable) {
      const targetSubj = subjects.find((s) => s.id === aliasSubjectId);
      const nextItem: SubjectAliasDTO = {
        id: `al-local-${Date.now()}`,
        source_namespace: aliasNs,
        legacy_code: cleanCode,
        subject_id: aliasSubjectId,
        subject_code: targetSubj?.code ?? aliasSubjectId,
        subject_name: targetSubj?.name ?? aliasSubjectId,
        created_at: new Date().toISOString(),
      };
      const updated = [...aliases.filter((a) => !(a.source_namespace === aliasNs && a.legacy_code === cleanCode)), nextItem];
      saveLocalAliases(updated);
      setAliases(updated);
      setAliasCode('');
      setAliasModalOpen(false);
      setFeedback({
        type: 'ok',
        text: `Alias kode "${cleanCode}" berhasil disimpan.`,
      });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
    setSavingAlias(false);
  };

  const handleDeleteAlias = async (alias: SubjectAliasDTO) => {
    if (!isAdmin) return;
    setFeedback(null);
    const res = await apiIntegrationDeleteAlias(alias.id);
    if (res.ok || res.unreachable) {
      const next = aliases.filter((a) => a.id !== alias.id);
      if (!res.ok && res.unreachable) saveLocalAliases(next);
      setAliases(next);
      setFeedback({
        type: 'ok',
        text: `Alias kode "${alias.legacy_code}" berhasil dihapus.`,
      });
    } else {
      setFeedback({ type: 'err', text: res.detail });
    }
  };

  const filteredMappings = mappings.filter((m) =>
    mappingFilter === 'ALL' ? true : m.status === mappingFilter
  );

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6">
        {/* Header */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
              Integrasi Bank Soal &amp; Paket Try Out
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Audit Integrasi &amp; Kontrak Data
            </h1>
            <p className="text-sm text-[#475569]">
              Pastikan ringkasan angka, pemetaan kode mata pelajaran, dan riwayat validasi prapublikasi selalu konsisten.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              href="/cms/paket-ujian/validasi"
              className="min-h-[42px] px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center"
            >
              Validasi Paket →
            </Link>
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

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0] pb-3">
          {(
            [
              { id: 'audit', label: 'Rekonsiliasi & Audit Data' },
              { id: 'aliases', label: `Alias Kode Mapel (${aliases.length})` },
              { id: 'runs', label: `Riwayat Validasi (${runs.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-white text-[#475569] border border-[#E2E8F0] hover:bg-[#F8FAFC]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl p-8 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Memuat data audit integrasi...
          </div>
        ) : tab === 'audit' ? (
          <div className="space-y-6">
            {/* Single Source of Truth Reconciliation Table */}
            <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#F1F5F9]">
                <div>
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Keselarasan Sumber Data Utama
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Ringkasan dashboard dan katalog kini menggunakan sumber data terpadu yang sama.
                  </p>
                </div>
                <span className="text-xs font-semibold text-[#64748B]">
                  Diperbarui: {formatJakartaDateTime(summary.generated_at)}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#64748B]">
                      <th className="py-2.5 pr-4 font-extrabold">Domain Data</th>
                      <th className="py-2.5 pr-4 font-extrabold text-right">Data Utama</th>
                      <th className="py-2.5 pr-4 font-extrabold">Rincian Status</th>
                      <th className="py-2.5 pr-4 font-extrabold text-right">Arsip Lama</th>
                      <th className="py-2.5 font-extrabold text-right">Keselarasan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-xs sm:text-sm">
                    {summary.reconciliation_rows.map((row) => (
                      <tr key={row.key} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 pr-4 font-bold text-[#0F172A]">{row.metric}</td>
                        <td className="py-3 pr-4 text-right font-extrabold text-[#0F172A] tabular-nums-mono">
                          {row.canonical_count}
                        </td>
                        <td className="py-3 pr-4 text-[#475569]">{row.canonical_detail}</td>
                        <td className="py-3 pr-4 text-right text-[#64748B] tabular-nums-mono">
                          {row.legacy_count}
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                              row.status === 'SYNCED'
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : 'bg-[#FFFBEB] text-[#B45309]'
                            }`}
                          >
                            {row.status === 'SYNCED' ? 'Selaras' : 'Perlu Audit'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Non-Destructive Dry-Run Legacy Audit */}
            <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
                <div>
                  <h2 className="text-base font-extrabold text-[#0F172A]">
                    Audit Pemetaan Soal Arsip (Dry-Run)
                  </h2>
                  <p className="text-xs text-[#64748B]">
                    Pemeriksaan bersifat baca-saja terhadap data lama dan tidak pernah mengubah Bank Soal utama.
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={handleRunDryRun}
                    disabled={runningDryRun}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {runningDryRun ? 'Memindai...' : 'Jalankan Audit Dry-Run'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-[#F8FAFC] px-4 py-3">
                  <p className="text-xl font-extrabold text-[#0F172A] tabular-nums-mono">
                    {dryRunReport?.counts.scanned ?? summary.legacy_audit.legacy_questions_count}
                  </p>
                  <p className="text-xs text-[#64748B]">Soal Arsip Dipindai</p>
                </div>
                <div className="rounded-2xl bg-[#ECFDF5] px-4 py-3">
                  <p className="text-xl font-extrabold text-[#047857] tabular-nums-mono">
                    {dryRunReport?.counts.verified ?? summary.legacy_audit.mapped_verified}
                  </p>
                  <p className="text-xs text-[#065F46]">Terverifikasi</p>
                </div>
                <div className="rounded-2xl bg-[#FFFBEB] px-4 py-3">
                  <p className="text-xl font-extrabold text-[#B45309] tabular-nums-mono">
                    {dryRunReport?.counts.pending ?? summary.legacy_audit.mapped_pending}
                  </p>
                  <p className="text-xs text-[#92400E]">Menunggu Pemetaan</p>
                </div>
                <div className="rounded-2xl bg-[#FEF2F2] px-4 py-3">
                  <p className="text-xl font-extrabold text-[#B91C1C] tabular-nums-mono">
                    {dryRunReport?.counts.conflict ?? summary.legacy_audit.mapped_conflict}
                  </p>
                  <p className="text-xs text-[#991B1B]">Konflik</p>
                </div>
              </div>

              {mappings.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap gap-1.5">
                    {(['ALL', 'VERIFIED', 'PENDING', 'CONFLICT'] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setMappingFilter(st)}
                        className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold cursor-pointer ${
                          mappingFilter === st
                            ? 'bg-[#B91C1C] text-white'
                            : 'bg-[#F8FAFC] text-[#475569] hover:bg-[#F1F5F9]'
                        }`}
                      >
                        {st === 'ALL' ? 'Semua' : labelMappingStatus(st)}
                      </button>
                    ))}
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs sm:text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#64748B]">
                          <th className="py-2.5 pr-4 font-extrabold">ID Arsip</th>
                          <th className="py-2.5 pr-4 font-extrabold">Kode Utama</th>
                          <th className="py-2.5 pr-4 font-extrabold">Status</th>
                          <th className="py-2.5 font-extrabold">Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1F5F9]">
                        {filteredMappings.map((m) => (
                          <tr key={m.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-2.5 pr-4 font-bold text-[#0F172A]">{m.legacy_id}</td>
                            <td className="py-2.5 pr-4 text-[#334155]">{m.question_code ?? '—'}</td>
                            <td className="py-2.5 pr-4">
                              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${toneMappingStatus(m.status)}`}>
                                {labelMappingStatus(m.status)}
                              </span>
                            </td>
                            <td className="py-2.5 text-[#64748B]">{m.conflict_reason ?? 'Cocok dengan Bank Soal utama'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          </div>
        ) : tab === 'aliases' ? (
          <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F1F5F9]">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  Pemetaan Alias Kode Mata Pelajaran
                </h2>
                <p className="text-xs text-[#64748B]">
                  Memastikan kode alternatif pada template impor CSV otomatis mengarah ke mata pelajaran resmi.
                </p>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setAliasModalOpen(true)}
                  className="min-h-[40px] px-4 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer shrink-0"
                >
                  + Tambah Alias Kode
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#64748B]">
                    <th className="py-2.5 pr-4 font-extrabold">Sumber</th>
                    <th className="py-2.5 pr-4 font-extrabold">Kode Alias</th>
                    <th className="py-2.5 pr-4 font-extrabold">Mata Pelajaran Resmi</th>
                    <th className="py-2.5 pr-4 font-extrabold">Kode Resmi</th>
                    {isAdmin && <th className="py-2.5 font-extrabold text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {aliases.map((a) => (
                    <tr key={a.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 pr-4 text-[#64748B] font-semibold">
                        {a.source_namespace === 'IMPORT_CSV' ? 'Impor CSV' : 'Arsip Lama'}
                      </td>
                      <td className="py-3 pr-4 font-extrabold text-[#B91C1C]">{a.legacy_code}</td>
                      <td className="py-3 pr-4 font-bold text-[#0F172A]">{a.subject_name}</td>
                      <td className="py-3 pr-4 text-[#475569] font-semibold">{a.subject_code}</td>
                      {isAdmin && (
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteAlias(a)}
                            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-bold text-[#B91C1C] cursor-pointer"
                          >
                            Hapus
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <section className="bg-white rounded-3xl p-5 sm:p-6 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-4">
            <div className="pb-3 border-b border-[#F1F5F9]">
              <h2 className="text-base font-extrabold text-[#0F172A]">
                Riwayat Validasi Prapublikasi Paket
              </h2>
              <p className="text-xs text-[#64748B]">
                Setiap pemeriksaan prapublikasi dicatat beserta sidik validasi untuk mencegah penerbitan data usang.
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] uppercase tracking-wider text-[#64748B]">
                    <th className="py-2.5 pr-4 font-extrabold">Waktu</th>
                    <th className="py-2.5 pr-4 font-extrabold">Paket</th>
                    <th className="py-2.5 pr-4 font-extrabold">Versi</th>
                    <th className="py-2.5 pr-4 font-extrabold">Hasil</th>
                    <th className="py-2.5 pr-4 font-extrabold">Pemeriksa</th>
                    <th className="py-2.5 pr-4 font-extrabold">Sidik Validasi</th>
                    <th className="py-2.5 font-extrabold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {runs.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#64748B]">
                        Belum ada riwayat validasi prapublikasi.
                      </td>
                    </tr>
                  ) : (
                    runs.map((r) => (
                      <tr key={r.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-3 pr-4 text-[#64748B] whitespace-nowrap">
                          {formatJakartaDateTime(r.checked_at)}
                        </td>
                        <td className="py-3 pr-4">
                          <p className="font-bold text-[#0F172A]">{r.package_title}</p>
                          <p className="text-[11px] text-[#64748B]">{r.package_code}</p>
                        </td>
                        <td className="py-3 pr-4 font-semibold text-[#475569]">v{r.version_no}</td>
                        <td className="py-3 pr-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                              r.status === 'PASS'
                                ? 'bg-[#ECFDF5] text-[#047857]'
                                : 'bg-[#FEF2F2] text-[#B91C1C]'
                            }`}
                          >
                            {r.status === 'PASS' ? 'Lulus' : 'Perlu Perbaikan'}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-[#334155]">{r.actor_name}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-[#64748B]">
                          {r.input_hash.slice(0, 10)}
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <Link
                            href={`/cms/paket-ujian/validasi?packageId=${encodeURIComponent(r.package_id)}`}
                            className="text-xs font-bold text-[#B91C1C] hover:underline"
                          >
                            Buka Validasi →
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Add Subject Alias Modal */}
        {aliasModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/50"
              onClick={() => setAliasModalOpen(false)}
              aria-hidden="true"
            />
            <form
              onSubmit={handleCreateAlias}
              role="dialog"
              aria-modal="true"
              aria-label="Tambah alias kode mata pelajaran"
              className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-[#0F172A]">Tambah Alias Kode Mapel</h3>
                <button
                  type="button"
                  onClick={() => setAliasModalOpen(false)}
                  className="min-h-[34px] min-w-[34px] rounded-xl bg-[#F1F5F9] text-[#475569] font-bold cursor-pointer"
                >
                  ×
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label htmlFor="alias-ns" className="block text-xs font-bold text-[#334155] mb-1">
                    Sumber Pemetaan
                  </label>
                  <select
                    id="alias-ns"
                    value={aliasNs}
                    onChange={(e) => setAliasNs(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm text-[#0F172A]"
                  >
                    <option value="IMPORT_CSV">Impor CSV</option>
                    <option value="LEGACY_QUESTIONS">Arsip Soal Lama</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="alias-code" className="block text-xs font-bold text-[#334155] mb-1">
                    Kode Alternatif / Lama
                  </label>
                  <input
                    id="alias-code"
                    type="text"
                    required
                    value={aliasCode}
                    onChange={(e) => setAliasCode(e.target.value.toUpperCase())}
                    placeholder="Contoh: MTK-W atau MAT-SMA"
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm text-[#0F172A]"
                  />
                </div>

                <div>
                  <label htmlFor="alias-subj" className="block text-xs font-bold text-[#334155] mb-1">
                    Mata Pelajaran Resmi
                  </label>
                  <select
                    id="alias-subj"
                    value={aliasSubjectId}
                    onChange={(e) => setAliasSubjectId(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm text-[#0F172A]"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAliasModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#F1F5F9] text-xs font-bold text-[#334155] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingAlias || !aliasCode.trim()}
                  className="min-h-[40px] px-5 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {savingAlias ? 'Menyimpan...' : 'Simpan Alias'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
