'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { IconCheck, IconClose, IconDownload, IconRefresh, IconShield } from '@/components/Icons';
import { ModalPortal } from '@/components/ModalPortal';
import { useTKA } from '@/components/TKAProvider';
import {
  apiAdminApplyBatch,
  apiAdminApproveBatch,
  apiAdminCreateImportBatch,
  apiAdminGetImportBatch,
  apiAdminListImportBatches,
  apiAdminListSources,
  apiAdminRollbackBatch,
  apiAdminUpdateSource,
  type MasterDataSourceDTO,
  type SchoolImportBatchDetailDTO,
  type SchoolImportBatchSummaryDTO,
} from '@/lib/master-data-api';
import { formatDateTimeID } from '@/lib/formatters';

const FALLBACK_SOURCES: MasterDataSourceDTO[] = [
  {
    id: 'src-1',
    code: 'API_SEKOLAH_WANRABBAE',
    name: 'API Sekolah Indonesia (Mirror Dapodik Publik)',
    base_url: 'https://api-sekolah-indonesia.vercel.app',
    license_note: 'Endpoint REST publik komunitas (SD/SMP/SMA/SMK) untuk sinkronisasi referensi NPSN ke master lokal.',
    enabled: true,
    updated_at: '2026-12-30T00:00:00Z',
  },
  {
    id: 'src-2',
    code: 'KEMENDIKDASMEN_IMPORT',
    name: 'Data Induk Satuan Pendidikan Kemendikdasmen (Impor File)',
    base_url: 'https://data.kemendikdasmen.go.id/data-induk/satpen/daftar',
    license_note: 'Sumber resmi utama melalui impor dataset terverifikasi dengan staging dan persetujuan Super Admin.',
    enabled: true,
    updated_at: '2026-12-30T00:00:00Z',
  },
  {
    id: 'src-3',
    code: 'REFERENSI_NPSN',
    name: 'Referensi NPSN Kemendikdasmen',
    base_url: 'https://referensi.data.kemendikdasmen.go.id/satpen/cari',
    license_note: 'Rujukan pengecekan manual NPSN saat meninjau permintaan sekolah siswa atau konflik data.',
    enabled: true,
    updated_at: '2026-12-30T00:00:00Z',
  },
];

function labelBatchStatus(status: string): string {
  switch (status) {
    case 'STAGED':
    case 'VALIDATED':
      return 'Menunggu Persetujuan';
    case 'APPROVED':
      return 'Disetujui (Siap Terapkan)';
    case 'APPLIED':
      return 'Diterapkan';
    case 'ROLLED_BACK':
      return 'Dikembalikan';
    case 'FAILED':
      return 'Gagal';
    default:
      return status;
  }
}

export default function MasterDataSumberDataPage() {
  const { currentUser } = useTKA();
  const isSuperAdmin = currentUser?.role === 'super_admin';

  const [sources, setSources] = useState<MasterDataSourceDTO[]>(FALLBACK_SOURCES);
  const [batches, setBatches] = useState<SchoolImportBatchSummaryDTO[]>([]);
  const [detailBatch, setDetailBatch] = useState<SchoolImportBatchDetailDTO | null>(null);
  const [loading, setLoading] = useState(false);
  const [pullingLevel, setPullingLevel] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [srcRes, batchRes] = await Promise.all([
      apiAdminListSources(),
      apiAdminListImportBatches(),
    ]);
    if (srcRes.ok) setSources(srcRes.data);
    if (batchRes.ok) setBatches(batchRes.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleToggleSource = async (s: MasterDataSourceDTO) => {
    const res = await apiAdminUpdateSource(s.id, { enabled: !s.enabled });
    if (res.ok) {
      setBanner({
        tone: 'ok',
        text: `Sumber "${s.name}" diubah menjadi ${!s.enabled ? 'Aktif' : 'Nonaktif'}.`,
      });
      void loadAll();
    } else {
      setBanner({ tone: 'err', text: res.detail });
    }
  };

  const handleQuickPullLevel = async (levelForm: 'SD' | 'SMP' | 'SMA' | 'SMK') => {
    setPullingLevel(levelForm);
    setBanner(null);
    const res = await apiAdminCreateImportBatch({
      source_code: 'API_SEKOLAH_WANRABBAE',
      mode: 'external_api',
      external_mode: 'level',
      level_form: levelForm,
      page: 1,
      per_page: 20,
      auto_approve_and_apply: false,
    });
    setPullingLevel(null);
    if (res.ok) {
      setBanner({
        tone: 'ok',
        text: res.data.idempotent_reused
          ? `Batch jenjang ${levelForm} sudah pernah ditarik sebelumnya (checksum identik).`
          : `Berhasil menarik 20 sekolah jenjang ${levelForm} ke Staging! Tinjau lalu Setujui & Terapkan di tabel bawah.`,
      });
      void loadAll();
    } else {
      setBanner({ tone: 'err', text: res.detail });
    }
  };

  const handleInspectBatch = async (batchId: string) => {
    const res = await apiAdminGetImportBatch(batchId);
    if (res.ok) setDetailBatch(res.data);
    else setBanner({ tone: 'err', text: res.detail });
  };

  const handleBatchAction = async (
    batchId: string,
    action: 'approve' | 'apply' | 'rollback'
  ) => {
    const res =
      action === 'approve'
        ? await apiAdminApproveBatch(batchId)
        : action === 'apply'
        ? await apiAdminApplyBatch(batchId)
        : await apiAdminRollbackBatch(batchId);
    if (res.ok) {
      setBanner({
        tone: 'ok',
        text:
          action === 'approve'
            ? 'Batch disetujui dan siap diterapkan ke master sekolah.'
            : action === 'apply'
            ? 'Batch berhasil diterapkan ke master sekolah.'
            : 'Perubahan batch berhasil dikembalikan secara aman.',
      });
      setDetailBatch(null);
      void loadAll();
    } else {
      setBanner({ tone: 'err', text: res.detail });
    }
  };

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
              Master Data • Integrasi Eksternal &amp; Staging
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] mt-0.5">
              Sumber Data &amp; Impor Sekolah
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Atur koneksi API sekolah Indonesia, tarik data ke staging, setujui, terapkan, atau rollback secara aman.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadAll()}
            className="min-h-[42px] px-4 rounded-xl bg-white border border-[#E2E8F0] text-xs font-bold text-[#334155] hover:border-[#B91C1C] inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          >
            <IconRefresh className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Muat ulang</span>
          </button>
        </div>

        {banner && (
          <div
            role="status"
            className={`rounded-2xl px-4 py-3 text-sm font-semibold flex items-center justify-between gap-3 ${
              banner.tone === 'ok'
                ? 'bg-[#ECFDF5] text-[#0F766E] border border-[#A7F3D0]'
                : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
            }`}
          >
            <span>{banner.text}</span>
            <button type="button" onClick={() => setBanner(null)} className="p-1 cursor-pointer">
              <IconClose className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Section 1: Master Data Sources */}
        <section className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.05)] p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-[#0F172A]">
                Sumber Referensi Terdaftar
              </h2>
              <p className="text-xs text-[#64748B]">
                Pendaftaran siswa selalu membaca master lokal; sumber eksternal hanya ditarik melalui alur staging admin.
              </p>
            </div>
            {isSuperAdmin && (
              <div className="flex flex-wrap gap-2">
                {(['SD', 'SMP', 'SMA', 'SMK'] as const).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    disabled={pullingLevel !== null}
                    onClick={() => void handleQuickPullLevel(lv)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <IconDownload className="w-3.5 h-3.5" />
                    <span>{pullingLevel === lv ? 'Menarik...' : `Tarik 20 ${lv}`}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="divide-y divide-[#F1F5F9]">
            {sources.map((src) => (
              <div
                key={src.id}
                className="py-4 first:pt-1 last:pb-0 flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <IconShield className="w-4 h-4 text-[#0F766E] shrink-0" />
                    <p className="text-sm font-extrabold text-[#0F172A]">{src.name}</p>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                        src.enabled
                          ? 'bg-[#ECFDF5] text-[#0F766E]'
                          : 'bg-[#F1F5F9] text-[#64748B]'
                      }`}
                    >
                      {src.enabled ? 'Aktif' : 'Nonaktif'}
                    </span>
                  </div>
                  {src.base_url && (
                    <p className="text-xs font-semibold text-[#1D4ED8] break-all">{src.base_url}</p>
                  )}
                  {src.license_note && (
                    <p className="text-xs text-[#64748B] leading-relaxed">{src.license_note}</p>
                  )}
                </div>

                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => void handleToggleSource(src)}
                    className="min-h-[38px] px-4 rounded-xl border border-[#CBD5E1] hover:border-[#B91C1C] text-xs font-extrabold text-[#334155] hover:text-[#B91C1C] shrink-0 cursor-pointer self-start md:self-center"
                  >
                    {src.enabled ? 'Nonaktifkan' : 'Aktifkan'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* Section 2: Staging Import Batches */}
        <section className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.05)] p-6 space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Riwayat Batch Impor &amp; Persetujuan
            </h2>
            <p className="text-xs text-[#64748B]">
              Alur aman: Tarik ke Staging → Tinjau perubahan → Setujui (Super Admin) → Terapkan → Rollback jika diperlukan.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[700px]">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                  <th className="py-3 pr-3">Waktu</th>
                  <th className="py-3 px-3">Sumber</th>
                  <th className="py-3 px-3">Ringkasan Baris</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 pl-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-sm">
                {batches.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-[#64748B]">
                      Belum ada batch impor. Klik tombol &ldquo;Tarik 20 SD/SMP/SMA&rdquo; di atas untuk memulai sinkronisasi pertama.
                    </td>
                  </tr>
                ) : (
                  batches.map((b) => {
                    const sum = (b.summary || {}) as Record<string, number>;
                    return (
                      <tr key={b.id} className="hover:bg-[#FFFBFB]">
                        <td className="py-3.5 pr-3 text-xs text-[#475569] tabular-nums-mono whitespace-nowrap">
                          {formatDateTimeID(b.created_at)}
                        </td>
                        <td className="py-3.5 px-3 font-bold text-[#0F172A]">{b.source_name}</td>
                        <td className="py-3.5 px-3 text-xs text-[#334155]">
                          Baru: <strong>{sum.new ?? 0}</strong> • Ubah:{' '}
                          <strong>{sum.update ?? 0}</strong> • Lewati:{' '}
                          <strong>{sum.skip ?? 0}</strong> • Konflik/Invalid:{' '}
                          <strong>{(sum.conflict ?? 0) + (sum.invalid ?? 0)}</strong>
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-extrabold ${
                              b.status === 'APPLIED'
                                ? 'bg-[#ECFDF5] text-[#0F766E]'
                                : b.status === 'ROLLED_BACK'
                                ? 'bg-[#F1F5F9] text-[#64748B]'
                                : 'bg-[#FFFBEB] text-[#B45309]'
                            }`}
                          >
                            {b.status === 'APPLIED' && <IconCheck className="w-3.5 h-3.5" />}
                            {labelBatchStatus(b.status)}
                          </span>
                        </td>
                        <td className="py-3.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => void handleInspectBatch(b.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] text-xs font-bold text-[#334155] hover:border-[#94A3B8] cursor-pointer"
                          >
                            Pratinjau
                          </button>
                          {isSuperAdmin && (b.status === 'STAGED' || b.status === 'VALIDATED') && (
                            <button
                              type="button"
                              onClick={() => void handleBatchAction(b.id, 'approve')}
                              className="px-2.5 py-1.5 rounded-lg bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
                            >
                              Setujui
                            </button>
                          )}
                          {isSuperAdmin && b.status === 'APPROVED' && (
                            <button
                              type="button"
                              onClick={() => void handleBatchAction(b.id, 'apply')}
                              className="px-2.5 py-1.5 rounded-lg bg-[#B91C1C] text-white text-xs font-bold cursor-pointer"
                            >
                              Terapkan
                            </button>
                          )}
                          {isSuperAdmin && b.status === 'APPLIED' && (
                            <button
                              type="button"
                              onClick={() => void handleBatchAction(b.id, 'rollback')}
                              className="px-2.5 py-1.5 rounded-lg border border-[#FECACA] text-[#B91C1C] text-xs font-bold hover:bg-[#FEF2F2] cursor-pointer"
                            >
                              Rollback
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Modal: Pratinjau Baris Staging */}
      {detailBatch && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-[2px]"
              onClick={() => setDetailBatch(null)}
            />
            <div className="relative z-10 w-full max-w-3xl bg-white rounded-3xl shadow-2xl p-6 space-y-4 max-h-[88vh] flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-extrabold text-[#0F172A]">
                    Pratinjau Batch Impor — {detailBatch.source_name}
                  </h3>
                  <p className="text-xs text-[#64748B]">
                    Status: <strong>{labelBatchStatus(detailBatch.status)}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailBatch(null)}
                  className="p-2 rounded-xl hover:bg-[#F8FAFC] text-[#64748B] cursor-pointer"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto border border-[#E2E8F0] rounded-2xl">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#F8FAFC] sticky top-0 border-b border-[#E2E8F0] text-[#64748B]">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">NPSN</th>
                      <th className="py-2.5 px-3">Nama Sekolah</th>
                      <th className="py-2.5 px-3">Wilayah</th>
                      <th className="py-2.5 px-3">Aksi Baris</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9]">
                    {detailBatch.rows.map((r) => {
                      const n = r.normalized_data as Record<string, string | null>;
                      return (
                        <tr key={r.id}>
                          <td className="py-2 px-3 tabular-nums-mono text-[#64748B]">{r.row_no}</td>
                          <td className="py-2 px-3 font-bold tabular-nums-mono">{n.npsn || '—'}</td>
                          <td className="py-2 px-3 font-bold text-[#0F172A]">
                            {n.name || '—'}
                            {r.errors.length > 0 && (
                              <span className="block text-[11px] font-medium text-[#B91C1C]">
                                {r.errors.join(' ')}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-[#475569]">
                            {n.city || '—'}, {n.province || '—'}
                          </td>
                          <td className="py-2 px-3 font-extrabold">
                            {r.action === 'NEW'
                              ? 'Baru'
                              : r.action === 'UPDATE'
                              ? 'Perbarui'
                              : r.action === 'SKIP'
                              ? 'Lewati'
                              : r.action === 'CONFLICT'
                              ? 'Konflik'
                              : 'Tidak Valid'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDetailBatch(null)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E2E8F0] text-xs font-bold text-[#475569] cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </AppShell>
  );
}
