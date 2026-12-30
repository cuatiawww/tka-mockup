'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import {
  IconCheck,
  IconClose,
  IconDownload,
  IconEdit,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconShield,
  IconUpload,
} from '@/components/Icons';
import { ModalPortal } from '@/components/ModalPortal';
import { PaginationBar } from '@/components/PaginationBar';
import { useTKA } from '@/components/TKAProvider';
import {
  apiAdminBulkSyncSchools,
  apiAdminCreateImportBatch,
  apiAdminCreateSchool,
  apiAdminExternalPreview,
  apiAdminListSchoolRequests,
  apiAdminListSchools,
  apiAdminReviewSchoolRequest,
  apiAdminUpdateSchool,
  apiPublicListSchools,
  type ExternalSchoolPreviewItem,
  type MasterSchoolDTO,
  type MasterSchoolRequestDTO,
} from '@/lib/master-data-api';

const OFFLINE_FALLBACK_SCHOOLS: MasterSchoolDTO[] = [
  { id: 'loc-1', npsn: '20100101', name: 'SDN Menteng 01 Jakarta', level_id: 'sd', level_code: 'SD', level_name: 'SD / MI', city: 'Jakarta Pusat', province: 'DKI Jakarta', form_code: 'SD', ownership: 'NEGERI', address: 'Jl. Besuki No. 4, Menteng', status: 'ACTIVE', source_code: null, source_name: 'Referensi Utama', last_synced_at: null, updated_at: '2026-12-30T00:00:00Z' },
  { id: 'loc-2', npsn: '20100102', name: 'SDN Gondangdia 05 Pagi', level_id: 'sd', level_code: 'SD', level_name: 'SD / MI', city: 'Jakarta Pusat', province: 'DKI Jakarta', form_code: 'SD', ownership: 'NEGERI', address: null, status: 'ACTIVE', source_code: null, source_name: 'Referensi Utama', last_synced_at: null, updated_at: '2026-12-30T00:00:00Z' },
  { id: 'loc-3', npsn: '20201101', name: 'SDN 032 Tilil Bandung', level_id: 'sd', level_code: 'SD', level_name: 'SD / MI', city: 'Kota Bandung', province: 'Jawa Barat', form_code: 'SD', ownership: 'NEGERI', address: null, status: 'ACTIVE', source_code: null, source_name: 'Referensi Utama', last_synced_at: null, updated_at: '2026-12-30T00:00:00Z' },
  { id: 'loc-4', npsn: '20100201', name: 'SMPN 1 Jakarta', level_id: 'smp', level_code: 'SMP', level_name: 'SMP / MTs', city: 'Jakarta Pusat', province: 'DKI Jakarta', form_code: 'SMP', ownership: 'NEGERI', address: 'Jl. Cikini Raya No. 87', status: 'ACTIVE', source_code: null, source_name: 'Referensi Utama', last_synced_at: null, updated_at: '2026-12-30T00:00:00Z' },
  { id: 'loc-5', npsn: '20219201', name: 'SMPN 2 Bandung', level_id: 'smp', level_code: 'SMP', level_name: 'SMP / MTs', city: 'Kota Bandung', province: 'Jawa Barat', form_code: 'SMP', ownership: 'NEGERI', address: null, status: 'ACTIVE', source_code: null, source_name: 'Referensi Utama', last_synced_at: null, updated_at: '2026-12-30T00:00:00Z' },
  { id: 'loc-6', npsn: '20403201', name: 'SMPN 5 Yogyakarta', level_id: 'smp', level_code: 'SMP', level_name: 'SMP / MTs', city: 'Kota Yogyakarta', province: 'DI Yogyakarta', form_code: 'SMP', ownership: 'NEGERI', address: null, status: 'ACTIVE', source_code: null, source_name: 'Referensi Utama', last_synced_at: null, updated_at: '2026-12-30T00:00:00Z' },
  { id: 'loc-7', npsn: '20100216', name: 'SMAN 1 Jakarta', level_id: 'sma', level_code: 'SMA', level_name: 'SMA / MA / SMK', city: 'Kota Jakarta Pusat', province: 'DKI Jakarta', form_code: 'SMA', ownership: 'NEGERI', address: 'Jl. Budi Utomo No. 7', status: 'ACTIVE', source_code: 'API_SEKOLAH_WANRABBAE', source_name: 'API Sekolah Indonesia', last_synced_at: null, updated_at: '2026-12-30T00:00:00Z' },
  { id: 'loc-8', npsn: '20219301', name: 'SMAN 3 Bandung', level_id: 'sma', level_code: 'SMA', level_name: 'SMA / MA / SMK', city: 'Kota Bandung', province: 'Jawa Barat', form_code: 'SMA', ownership: 'NEGERI', address: 'Jl. Belitung No. 8', status: 'ACTIVE', source_code: null, source_name: 'Referensi Utama', last_synced_at: null, updated_at: '2026-12-30T00:00:00Z' },
  { id: 'loc-9', npsn: '20532301', name: 'SMAN 5 Surabaya', level_id: 'sma', level_code: 'SMA', level_name: 'SMA / MA / SMK', city: 'Kota Surabaya', province: 'Jawa Timur', form_code: 'SMA', ownership: 'NEGERI', address: null, status: 'ACTIVE', source_code: null, source_name: 'Referensi Utama', last_synced_at: null, updated_at: '2026-12-30T00:00:00Z' },
  { id: 'loc-10', npsn: '20613301', name: 'SMA Garuda Nusantara', level_id: 'sma', level_code: 'SMA', level_name: 'SMA / MA / SMK', city: 'Kota Tangerang Selatan', province: 'Banten', form_code: 'SMA', ownership: 'SWASTA', address: null, status: 'ACTIVE', source_code: null, source_name: 'Referensi Utama', last_synced_at: null, updated_at: '2026-12-30T00:00:00Z' },
];

export default function MasterDataSekolahPage() {
  const { currentUser } = useTKA();
  const isSuperAdmin = currentUser?.role === 'super_admin';

  // Active tab: schools matrix vs pending requests queue
  const [activeTab, setActiveTab] = useState<'schools' | 'requests'>('schools');

  // Filter & Pagination state
  const [queryInput, setQueryInput] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [levelFilter, setLevelFilter] = useState('');
  const [provinceFilter, setProvinceFilter] = useState('');
  const [cityFilter, setCityFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Data state
  const [schools, setSchools] = useState<MasterSchoolDTO[]>(OFFLINE_FALLBACK_SCHOOLS);
  const [total, setTotal] = useState(OFFLINE_FALLBACK_SCHOOLS.length);
  const [provinces, setProvinces] = useState<string[]>([
    'Banten',
    'DI Yogyakarta',
    'DKI Jakarta',
    'Jawa Barat',
    'Jawa Timur',
  ]);
  const [cities, setCities] = useState<string[]>([
    'Jakarta Pusat',
    'Kota Bandung',
    'Kota Jakarta Pusat',
    'Kota Surabaya',
    'Kota Tangerang Selatan',
    'Kota Yogyakarta',
  ]);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  // School requests state
  const [requests, setRequests] = useState<MasterSchoolRequestDTO[]>([]);
  const [loadingReqs, setLoadingReqs] = useState(false);

  // Modals: Detail, Add/Edit, External API Sync
  const [detailSchool, setDetailSchool] = useState<MasterSchoolDTO | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<MasterSchoolDTO | null>(null);
  const [formNpsn, setFormNpsn] = useState('');
  const [formName, setFormName] = useState('');
  const [formLevel, setFormLevel] = useState<'SD' | 'SMP' | 'SMA'>('SMA');
  const [formCode, setFormCode] = useState('SMA');
  const [formOwnership, setFormOwnership] = useState<'NEGERI' | 'SWASTA'>('NEGERI');
  const [formProvince, setFormProvince] = useState('');
  const [formCity, setFormCity] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [savingForm, setSavingForm] = useState(false);

  // External API Sync Modal state
  const [syncOpen, setSyncOpen] = useState(false);
  const [extMode, setExtMode] = useState<'search' | 'npsn' | 'level'>('search');
  const [extQuery, setExtQuery] = useState('SMAN 1 Jakarta');
  const [extNpsn, setExtNpsn] = useState('');
  const [extLevelForm, setExtLevelForm] = useState<'SD' | 'SMP' | 'SMA' | 'SMK'>('SMA');
  const [extPerPage, setExtPerPage] = useState(15);
  const [extLoading, setExtLoading] = useState(false);
  const [extImporting, setExtImporting] = useState(false);
  const [bulkSyncing, setBulkSyncing] = useState(false);
  const [extItems, setExtItems] = useState<ExternalSchoolPreviewItem[]>([]);
  const [extError, setExtError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(queryInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [queryInput]);

  const loadSchools = useCallback(async () => {
    setLoading(true);
    const res = await apiAdminListSchools({
      query: debouncedQuery || undefined,
      level_code: levelFilter || undefined,
      province: provinceFilter || undefined,
      city: cityFilter || undefined,
      status: statusFilter || undefined,
      page,
      limit: pageSize,
    });
    if (res.ok) {
      setSchools(res.data.items);
      setTotal(res.data.total);
      setProvinces(res.data.provinces);
      setCities(res.data.cities);
    } else if (res.status === 401 || res.status === 403) {
      // Fall back to public master list so user still sees actual DB schools + prompt re-login
      const pubRes = await apiPublicListSchools({
        query: debouncedQuery || undefined,
        level_code: levelFilter || undefined,
        province: provinceFilter || undefined,
        city: cityFilter || undefined,
        page,
        limit: Math.min(pageSize, 20),
      });
      if (pubRes.ok) {
        setSchools(pubRes.data.items);
        setTotal(pubRes.data.total);
        setProvinces(pubRes.data.provinces);
        setCities(pubRes.data.cities);
      }
      setBanner({
        tone: 'err',
        text: 'Sesi admin pada server sudah kedaluwarsa. Silakan keluar lalu masuk kembali dengan akun Super Admin untuk menarik/mengubah data.',
      });
    } else if (res.unreachable) {
      // Client-side filter fallback when backend API is offline
      const filtered = OFFLINE_FALLBACK_SCHOOLS.filter((s) => {
        if (levelFilter && s.level_code !== levelFilter) return false;
        if (provinceFilter && s.province !== provinceFilter) return false;
        if (cityFilter && s.city !== cityFilter) return false;
        if (statusFilter && s.status !== statusFilter) return false;
        if (debouncedQuery) {
          const q = debouncedQuery.toLowerCase();
          return (
            s.name.toLowerCase().includes(q) ||
            (s.npsn ?? '').toLowerCase().includes(q) ||
            s.city.toLowerCase().includes(q)
          );
        }
        return true;
      });
      setTotal(filtered.length);
      const start = (page - 1) * pageSize;
      setSchools(filtered.slice(start, start + pageSize));
    }
    setLoading(false);
  }, [cityFilter, debouncedQuery, levelFilter, page, pageSize, provinceFilter, statusFilter]);

  const loadRequests = useCallback(async () => {
    setLoadingReqs(true);
    const res = await apiAdminListSchoolRequests();
    if (res.ok) setRequests(res.data);
    setLoadingReqs(false);
  }, []);

  useEffect(() => {
    void loadSchools();
  }, [loadSchools]);

  useEffect(() => {
    if (activeTab === 'requests') void loadRequests();
  }, [activeTab, loadRequests]);

  const openCreateModal = () => {
    setEditingSchool(null);
    setFormNpsn('');
    setFormName('');
    setFormLevel('SMA');
    setFormCode('SMA');
    setFormOwnership('NEGERI');
    setFormProvince('');
    setFormCity('');
    setFormAddress('');
    setFormOpen(true);
  };

  const openEditModal = (s: MasterSchoolDTO) => {
    setEditingSchool(s);
    setFormNpsn(s.npsn ?? '');
    setFormName(s.name);
    setFormLevel((s.level_code === 'SD' || s.level_code === 'SMP' ? s.level_code : 'SMA') as 'SD' | 'SMP' | 'SMA');
    setFormCode(s.form_code ?? s.level_code);
    setFormOwnership(s.ownership === 'SWASTA' ? 'SWASTA' : 'NEGERI');
    setFormProvince(s.province);
    setFormCity(s.city);
    setFormAddress(s.address ?? '');
    setFormOpen(true);
  };

  const handleSaveSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingForm(true);
    setBanner(null);
    const payload = {
      npsn: formNpsn.trim() || null,
      name: formName.trim(),
      level_code: formLevel,
      form_code: formCode.trim() || formLevel,
      ownership: formOwnership,
      province: formProvince.trim(),
      city: formCity.trim(),
      address: formAddress.trim() || null,
    };

    const res = editingSchool
      ? await apiAdminUpdateSchool(editingSchool.id, payload)
      : await apiAdminCreateSchool(payload);

    setSavingForm(false);
    if (res.ok) {
      setFormOpen(false);
      setBanner({
        tone: 'ok',
        text: editingSchool
          ? `Data sekolah "${res.data.name}" berhasil diperbarui.`
          : `Sekolah "${res.data.name}" berhasil ditambahkan ke Master Data.`,
      });
      void loadSchools();
    } else {
      setBanner({ tone: 'err', text: res.detail });
    }
  };

  const handleToggleStatus = async (s: MasterSchoolDTO) => {
    const nextStatus = s.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const res = await apiAdminUpdateSchool(s.id, { status: nextStatus });
    if (res.ok) {
      setBanner({
        tone: 'ok',
        text: `Sekolah "${s.name}" diubah menjadi ${nextStatus === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}.`,
      });
      void loadSchools();
    } else {
      setBanner({ tone: 'err', text: res.detail });
    }
  };

  const handleFetchExternalPreview = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setExtLoading(true);
    setExtError(null);
    const res = await apiAdminExternalPreview({
      mode: extMode,
      query: extMode === 'search' ? extQuery.trim() : undefined,
      npsn: extMode === 'npsn' ? extNpsn.trim() : undefined,
      level_form: extMode === 'level' ? extLevelForm : undefined,
      per_page: extPerPage,
    });
    setExtLoading(false);
    if (res.ok) {
      setExtItems(res.data.items);
      if (res.data.items.length === 0) {
        setExtError('Tidak ditemukan sekolah yang cocok pada sumber API eksternal.');
      }
    } else {
      setExtItems([]);
      setExtError(res.detail);
    }
  };

  const handleImportExternalBatch = async (autoApply: boolean) => {
    if (extItems.length === 0) return;
    setExtImporting(true);
    setExtError(null);
    const res = await apiAdminCreateImportBatch({
      source_code: 'API_SEKOLAH_WANRABBAE',
      mode: 'manual_rows',
      rows: extItems.map((it) => it.raw),
      auto_approve_and_apply: autoApply,
    });
    setExtImporting(false);
    if (res.ok) {
      setSyncOpen(false);
      setExtItems([]);
      setBanner({
        tone: 'ok',
        text: autoApply
          ? `Sinkronisasi berhasil diterapkan! Status batch: ${res.data.status}.`
          : `Batch impor berhasil dikirim ke Staging (${res.data.status}). Tinjau di menu Sumber Data & Impor.`,
      });
      void loadSchools();
    } else {
      setExtError(res.detail);
    }
  };

  const handleBulkSyncAll = async (pagesPerLevel = 3) => {
    setBulkSyncing(true);
    setBanner(null);
    const res = await apiAdminBulkSyncSchools({
      levels: ['SD', 'SMP', 'SMA', 'SMK'],
      pages_per_level: pagesPerLevel,
      per_page: 50,
    });
    setBulkSyncing(false);
    if (res.ok) {
      setBanner({
        tone: 'ok',
        text: `Sinkronisasi massal selesai! Berhasil menarik ${res.data.fetched_total} sekolah (${res.data.applied_new} baru, ${res.data.applied_update} diperbarui). Total di database sekarang: ${res.data.total_schools_in_db.toLocaleString('id-ID')} sekolah.`,
      });
      void loadSchools();
    } else {
      setBanner({ tone: 'err', text: res.detail });
    }
  };

  const handleReviewRequest = async (req: MasterSchoolRequestDTO, decision: 'APPROVE' | 'REJECT') => {
    const res = await apiAdminReviewSchoolRequest(
      req.id,
      decision === 'REJECT'
        ? { decision: 'REJECT', review_note: 'Ditolak setelah verifikasi NPSN.' }
        : {
            decision: 'APPROVE',
            review_note: 'Disetujui dan ditambahkan sebagai sekolah kanonik.',
            create_school: {
              name: req.name,
              level_code: 'SMA',
              city: req.city || 'Indonesia',
              province: 'Indonesia',
            },
          }
    );
    if (res.ok) {
      setBanner({
        tone: 'ok',
        text: `Permintaan sekolah "${req.name}" berhasil ${decision === 'APPROVE' ? 'disetujui' : 'ditolak'}.`,
      });
      void loadRequests();
      void loadSchools();
    } else {
      setBanner({ tone: 'err', text: res.detail });
    }
  };

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'PENDING').length,
    [requests]
  );

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
              Master Data • Referensi Satuan Pendidikan
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A] mt-0.5">
              Master Data Sekolah
            </h1>
            <p className="text-sm text-[#64748B] mt-1">
              Kelola referensi sekolah berdasarkan NPSN dan sinkronisasi dari API Sekolah Indonesia.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isSuperAdmin && (
              <>
                <button
                  type="button"
                  disabled={bulkSyncing}
                  onClick={() => void handleBulkSyncAll(3)}
                  className="tka-btn min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <IconRefresh className={`w-4 h-4 ${bulkSyncing ? 'animate-spin' : ''}`} />
                  <span>{bulkSyncing ? 'Menyinkronkan...' : 'Sinkron Massal API'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSyncOpen(true);
                    setExtError(null);
                  }}
                  className="tka-btn min-h-[44px] px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer"
                >
                  <IconDownload className="w-4 h-4" />
                  <span>Tarik API Sekolah</span>
                </button>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="tka-btn min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#FECACA] hover:border-[#B91C1C] text-[#B91C1C] text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <IconPlus className="w-4 h-4" />
                  <span>Tambah sekolah</span>
                </button>
              </>
            )}
            <Link
              href="/cms/master/sumber-data"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#94A3B8] text-[#334155] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            >
              <IconUpload className="w-4 h-4" />
              <span>Riwayat Impor</span>
            </Link>
          </div>
        </div>

        {/* Sub-view Tabs: Daftar Sekolah vs Permintaan Sekolah */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => setActiveTab('schools')}
            className={`px-4 py-2.5 text-sm font-extrabold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'schools'
                ? 'border-[#B91C1C] text-[#B91C1C]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            Daftar Sekolah ({total})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('requests')}
            className={`px-4 py-2.5 text-sm font-extrabold border-b-2 transition-colors inline-flex items-center gap-2 cursor-pointer ${
              activeTab === 'requests'
                ? 'border-[#B91C1C] text-[#B91C1C]'
                : 'border-transparent text-[#64748B] hover:text-[#0F172A]'
            }`}
          >
            <span>Permintaan Sekolah Siswa</span>
            {pendingCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-xs font-extrabold tabular-nums-mono">
                {pendingCount}
              </span>
            )}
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
            <button
              type="button"
              onClick={() => setBanner(null)}
              aria-label="Tutup notifikasi"
              className="p-1 cursor-pointer"
            >
              <IconClose className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeTab === 'schools' ? (
          <section className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.05)] p-5 sm:p-6 space-y-5">
            {/* Filter Controls (GC-04 Mockup) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-2">
                <label htmlFor="filter-jenjang" className="block text-[11px] font-bold text-[#64748B] mb-1">Jenjang</label>
                <select
                  id="filter-jenjang"
                  value={levelFilter}
                  onChange={(e) => {
                    setLevelFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-semibold text-[#0F172A] outline-none focus:border-[#B91C1C]"
                >
                  <option value="">Semua Jenjang</option>
                  <option value="SD">SD / MI</option>
                  <option value="SMP">SMP / MTs</option>
                  <option value="SMA">SMA / MA / SMK</option>
                </select>
              </div>

              <div className="lg:col-span-3">
                <label htmlFor="filter-provinsi" className="block text-[11px] font-bold text-[#64748B] mb-1">Provinsi</label>
                <select
                  id="filter-provinsi"
                  value={provinceFilter}
                  onChange={(e) => {
                    setProvinceFilter(e.target.value);
                    setCityFilter('');
                    setPage(1);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-semibold text-[#0F172A] outline-none focus:border-[#B91C1C]"
                >
                  <option value="">Semua Provinsi</option>
                  {provinces.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-3">
                <label htmlFor="filter-kota" className="block text-[11px] font-bold text-[#64748B] mb-1">
                  Kabupaten/Kota
                </label>
                <select
                  id="filter-kota"
                  value={cityFilter}
                  onChange={(e) => {
                    setCityFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-semibold text-[#0F172A] outline-none focus:border-[#B91C1C]"
                >
                  <option value="">Semua Kabupaten/Kota</option>
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="lg:col-span-4">
                <label htmlFor="filter-search-school" className="block text-[11px] font-bold text-[#64748B] mb-1">
                  Cari nama sekolah / NPSN
                </label>
                <div className="relative">
                  <IconSearch className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="filter-search-school"
                    type="search"
                    value={queryInput}
                    onChange={(e) => setQueryInput(e.target.value)}
                    placeholder="Ketik nama sekolah atau NPSN..."
                    className="w-full min-h-[42px] pl-10 pr-3 rounded-xl bg-[#F8FAFC] border border-[#CBD5E1] text-sm font-medium text-[#0F172A] outline-none focus:border-[#B91C1C] focus:bg-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2">
                {(['', 'ACTIVE', 'INACTIVE'] as const).map((st) => (
                  <button
                    key={st || 'all'}
                    type="button"
                    onClick={() => {
                      setStatusFilter(st);
                      setPage(1);
                    }}
                    className={`px-3 py-1 rounded-full font-bold cursor-pointer transition-colors ${
                      statusFilter === st
                        ? 'bg-[#0F172A] text-white'
                        : 'bg-[#F1F5F9] text-[#475569] hover:bg-[#E2E8F0]'
                    }`}
                  >
                    {st === '' ? 'Semua Status' : st === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void loadSchools()}
                className="inline-flex items-center gap-1.5 font-bold text-[#475569] hover:text-[#B91C1C] cursor-pointer"
              >
                <IconRefresh className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Muat ulang</span>
              </button>
            </div>

            {/* Matrix Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[11px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    <th className="py-3 pr-4">NPSN</th>
                    <th className="py-3 px-3">Nama Sekolah</th>
                    <th className="py-3 px-3">Jenjang</th>
                    <th className="py-3 px-3">Kabupaten/Kota</th>
                    <th className="py-3 px-3">Provinsi</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 pl-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9] text-sm">
                  {schools.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-[#64748B]">
                        {loading
                          ? 'Memuat data sekolah...'
                          : 'Belum ada sekolah yang cocok dengan filter.'}
                      </td>
                    </tr>
                  ) : (
                    schools.map((s) => (
                      <tr key={s.id} className="hover:bg-[#FFFBFB] transition-colors">
                        <td className="py-3.5 pr-4 font-bold text-[#334155] tabular-nums-mono">
                          {s.npsn || '—'}
                        </td>
                        <td className="py-3.5 px-3">
                          <p className="font-bold text-[#0F172A]">{s.name}</p>
                          <p className="text-[11px] text-[#64748B]">
                            {s.ownership === 'NEGERI'
                              ? 'Negeri'
                              : s.ownership === 'SWASTA'
                              ? 'Swasta'
                              : s.source_name}
                          </p>
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-[#0F172A] text-xs font-extrabold">
                            {s.form_code || s.level_code}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-[#334155]">{s.city}</td>
                        <td className="py-3.5 px-3 text-[#475569]">{s.province}</td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-extrabold ${
                              s.status === 'ACTIVE'
                                ? 'bg-[#ECFDF5] text-[#0F766E]'
                                : 'bg-[#F1F5F9] text-[#64748B]'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                s.status === 'ACTIVE' ? 'bg-[#10B981]' : 'bg-[#94A3B8]'
                              }`}
                            />
                            {s.status === 'ACTIVE' ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        <td className="py-3.5 pl-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            onClick={() => setDetailSchool(s)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] hover:border-[#94A3B8] text-xs font-bold text-[#334155] cursor-pointer"
                          >
                            Detail
                          </button>
                          {isSuperAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(s)}
                                aria-label={`Ubah ${s.name}`}
                                className="p-1.5 rounded-lg border border-[#E2E8F0] hover:border-[#B91C1C] text-[#475569] hover:text-[#B91C1C] inline-flex items-center align-middle cursor-pointer"
                              >
                                <IconEdit className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggleStatus(s)}
                                className="px-2.5 py-1.5 rounded-lg border border-[#FECACA] text-xs font-bold text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                              >
                                {s.status === 'ACTIVE' ? 'Nonaktifkan' : 'Aktifkan'}
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <PaginationBar
              page={page}
              pageSize={pageSize}
              totalItems={total}
              onPageChange={setPage}
              onPageSizeChange={(n) => {
                setPageSize(n);
                setPage(1);
              }}
              itemLabel="sekolah"
            />
          </section>
        ) : (
          /* School Requests Review Queue */
          <section className="bg-white rounded-3xl shadow-[0_8px_28px_rgba(15,23,42,0.05)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-extrabold text-[#0F172A]">
                  Permintaan Sekolah Belum Terdaftar
                </h2>
                <p className="text-xs text-[#64748B]">
                  Usulan sekolah baru dari pendaftaran siswa yang memerlukan verifikasi NPSN oleh admin.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadRequests()}
                className="text-xs font-bold text-[#475569] hover:text-[#B91C1C] inline-flex items-center gap-1 cursor-pointer"
              >
                <IconRefresh className={`w-3.5 h-3.5 ${loadingReqs ? 'animate-spin' : ''}`} />
                <span>Muat ulang</span>
              </button>
            </div>

            {requests.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#64748B]">
                Belum ada permintaan sekolah yang menunggu peninjauan.
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {requests.map((req) => (
                  <div
                    key={req.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <p className="text-sm font-extrabold text-[#0F172A]">{req.name}</p>
                      <p className="text-xs text-[#64748B]">
                        Kota: {req.city || '—'} • Diajukan untuk: {req.student_name || 'Siswa'}
                      </p>
                      {req.review_note && (
                        <p className="text-xs text-[#475569]">Catatan: {req.review_note}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {req.status === 'PENDING' && isSuperAdmin ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleReviewRequest(req, 'APPROVE')}
                            className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-extrabold cursor-pointer"
                          >
                            Setujui &amp; Tautkan
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReviewRequest(req, 'REJECT')}
                            className="min-h-[36px] px-3.5 py-1.5 rounded-xl border border-[#FECACA] text-[#B91C1C] hover:bg-[#FEF2F2] text-xs font-extrabold cursor-pointer"
                          >
                            Tolak
                          </button>
                        </>
                      ) : (
                        <span className="px-2.5 py-1 rounded-full bg-[#F1F5F9] text-xs font-bold text-[#475569]">
                          {req.status === 'APPROVED'
                            ? 'Disetujui'
                            : req.status === 'REJECTED'
                            ? 'Ditolak'
                            : 'Menunggu Tinjauan'}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Modal: Detail Sekolah */}
      {detailSchool && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/55 backdrop-blur-[2px]"
              onClick={() => setDetailSchool(null)}
            />
            <div className="relative z-10 w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold text-[#B91C1C]">
                    NPSN: {detailSchool.npsn || 'Belum tercatat'}
                  </p>
                  <h3 className="text-xl font-extrabold text-[#0F172A] mt-0.5">
                    {detailSchool.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailSchool(null)}
                  aria-label="Tutup detail sekolah"
                  className="p-2 rounded-xl hover:bg-[#F8FAFC] text-[#64748B] cursor-pointer"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>

              <div className="divide-y divide-[#F1F5F9] text-sm">
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#64748B]">Jenjang / Bentuk</span>
                  <strong className="text-[#0F172A]">
                    {detailSchool.level_name} ({detailSchool.form_code || detailSchool.level_code})
                  </strong>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#64748B]">Kepemilikan</span>
                  <strong className="text-[#0F172A]">
                    {detailSchool.ownership === 'NEGERI'
                      ? 'Negeri'
                      : detailSchool.ownership === 'SWASTA'
                      ? 'Swasta'
                      : '—'}
                  </strong>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#64748B]">Wilayah</span>
                  <strong className="text-[#0F172A] text-right">
                    {detailSchool.city}, {detailSchool.province}
                  </strong>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#64748B]">Alamat</span>
                  <span className="text-[#334155] text-right">
                    {detailSchool.address || '—'}
                  </span>
                </div>
                <div className="py-2.5 flex justify-between gap-4">
                  <span className="text-[#64748B]">Sumber Data</span>
                  <span className="font-semibold text-[#334155]">{detailSchool.source_name}</span>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setDetailSchool(null)}
                  className="min-h-[42px] px-5 rounded-xl bg-[#0F172A] text-white text-sm font-bold cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Tambah / Ubah Sekolah */}
      {formOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/55 backdrop-blur-[2px]"
              onClick={() => setFormOpen(false)}
            />
            <form
              onSubmit={handleSaveSchool}
              className="relative z-10 w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-extrabold text-[#0F172A]">
                  {editingSchool ? 'Ubah Data Sekolah' : 'Tambah Sekolah Baru'}
                </h3>
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  aria-label="Tutup formulir sekolah"
                  className="p-2 rounded-xl hover:bg-[#F8FAFC] text-[#64748B] cursor-pointer"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    NPSN (opsional jika belum ada)
                  </label>
                  <input
                    type="text"
                    value={formNpsn}
                    onChange={(e) => setFormNpsn(e.target.value)}
                    placeholder="Contoh: 20100216"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Jenjang *</label>
                  <select
                    value={formLevel}
                    onChange={(e) => {
                      const v = e.target.value as 'SD' | 'SMP' | 'SMA';
                      setFormLevel(v);
                      setFormCode(v);
                    }}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm font-semibold"
                  >
                    <option value="SD">SD / MI</option>
                    <option value="SMP">SMP / MTs</option>
                    <option value="SMA">SMA / MA / SMK</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Nama Resmi Sekolah *
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Contoh: SMAN 1 Jakarta"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Bentuk Satuan Pendidikan
                  </label>
                  <input
                    type="text"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="SD / MI / SMP / MTs / SMA / MA / SMK"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Status Kepemilikan
                  </label>
                  <select
                    value={formOwnership}
                    onChange={(e) => setFormOwnership(e.target.value as 'NEGERI' | 'SWASTA')}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm font-semibold"
                  >
                    <option value="NEGERI">Negeri</option>
                    <option value="SWASTA">Swasta</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">Provinsi *</label>
                  <input
                    type="text"
                    required
                    value={formProvince}
                    onChange={(e) => setFormProvince(e.target.value)}
                    placeholder="DKI Jakarta"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#334155] mb-1">
                    Kabupaten / Kota *
                  </label>
                  <input
                    type="text"
                    required
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    placeholder="Kota Jakarta Pusat"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#334155] mb-1">
                  Alamat (opsional)
                </label>
                <input
                  type="text"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder="Jl. Budi Utomo No. 7"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-[#E2E8F0] text-sm font-bold text-[#475569] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="tka-btn min-h-[42px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold cursor-pointer disabled:opacity-60"
                >
                  {savingForm ? 'Menyimpan...' : 'Simpan Sekolah'}
                </button>
              </div>
            </form>
          </div>
        </ModalPortal>
      )}

      {/* Modal: Live Sync dari API Sekolah Indonesia */}
      {syncOpen && (
        <ModalPortal>
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/60 backdrop-blur-[2px]"
              onClick={() => setSyncOpen(false)}
            />
            <div className="relative z-10 w-full max-w-3xl bg-white rounded-3xl shadow-2xl p-6 space-y-5 max-h-[90vh] flex flex-col">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F766E]">
                    <IconShield className="w-4 h-4" /> Koneksi API Sekolah Indonesia (NPSN)
                  </p>
                  <h3 className="text-xl font-extrabold text-[#0F172A] mt-0.5">
                    Tarik &amp; Sinkronisasi Data Sekolah
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Cari data satuan pendidikan langsung dari sumber API eksternal, tinjau hasilnya, lalu impor ke master lokal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSyncOpen(false)}
                  aria-label="Tutup modal tarik API sekolah"
                  className="p-2 rounded-xl hover:bg-[#F8FAFC] text-[#64748B] cursor-pointer"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>

              <form
                onSubmit={handleFetchExternalPreview}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold text-[#64748B] mb-1">
                    Mode Pencarian
                  </label>
                  <select
                    value={extMode}
                    onChange={(e) => setExtMode(e.target.value as 'search' | 'npsn' | 'level')}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm font-semibold"
                  >
                    <option value="search">Nama Sekolah</option>
                    <option value="npsn">Nomor NPSN</option>
                    <option value="level">Per Jenjang</option>
                  </select>
                </div>

                <div className="sm:col-span-5">
                  {extMode === 'search' && (
                    <>
                      <label className="block text-[11px] font-bold text-[#64748B] mb-1">
                        Kata Kunci Nama Sekolah
                      </label>
                      <input
                        type="text"
                        value={extQuery}
                        onChange={(e) => setExtQuery(e.target.value)}
                        placeholder="Contoh: SMAN 1 Bandung"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm"
                      />
                    </>
                  )}
                  {extMode === 'npsn' && (
                    <>
                      <label className="block text-[11px] font-bold text-[#64748B] mb-1">
                        Nomor NPSN (8 digit)
                      </label>
                      <input
                        type="text"
                        value={extNpsn}
                        onChange={(e) => setExtNpsn(e.target.value)}
                        placeholder="Contoh: 20100216"
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm tabular-nums-mono"
                      />
                    </>
                  )}
                  {extMode === 'level' && (
                    <>
                      <label className="block text-[11px] font-bold text-[#64748B] mb-1">
                        Pilih Jenjang
                      </label>
                      <select
                        value={extLevelForm}
                        onChange={(e) =>
                          setExtLevelForm(e.target.value as 'SD' | 'SMP' | 'SMA' | 'SMK')
                        }
                        className="w-full min-h-[42px] px-3 rounded-xl border border-[#CBD5E1] text-sm font-semibold"
                      >
                        <option value="SD">SD</option>
                        <option value="SMP">SMP</option>
                        <option value="SMA">SMA</option>
                        <option value="SMK">SMK</option>
                      </select>
                    </>
                  )}
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#64748B] mb-1">Jumlah</label>
                  <select
                    value={extPerPage}
                    onChange={(e) => setExtPerPage(Number(e.target.value))}
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-[#CBD5E1] text-sm font-semibold"
                  >
                    <option value={10}>10</option>
                    <option value={15}>15</option>
                    <option value={25}>25</option>
                    <option value={50}>50</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={extLoading}
                    className="tka-btn w-full min-h-[42px] rounded-xl bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60"
                  >
                    {extLoading ? 'Mencari...' : 'Cari API'}
                  </button>
                </div>
              </form>

              {extError && (
                <div className="rounded-xl bg-[#FEF2F2] text-[#B91C1C] px-4 py-2.5 text-xs font-semibold">
                  {extError}
                </div>
              )}

              <div className="flex-1 overflow-y-auto border border-[#E2E8F0] rounded-2xl min-h-[200px]">
                {extItems.length === 0 ? (
                  <p className="py-12 text-center text-sm text-[#64748B]">
                    Klik &ldquo;Cari API&rdquo; untuk menarik daftar sekolah secara langsung dari sumber eksternal.
                  </p>
                ) : (
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[#F8FAFC] sticky top-0 border-b border-[#E2E8F0] text-[#64748B]">
                      <tr>
                        <th className="py-2.5 px-3">NPSN</th>
                        <th className="py-2.5 px-3">Nama Sekolah</th>
                        <th className="py-2.5 px-3">Bentuk</th>
                        <th className="py-2.5 px-3">Wilayah</th>
                        <th className="py-2.5 px-3">Status Lokal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {extItems.map((item, i) => (
                        <tr key={`${item.normalized.npsn ?? i}-${i}`}>
                          <td className="py-2.5 px-3 font-bold tabular-nums-mono">
                            {item.normalized.npsn || '—'}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-[#0F172A]">
                            {item.normalized.name}
                          </td>
                          <td className="py-2.5 px-3">{item.normalized.form_code || '—'}</td>
                          <td className="py-2.5 px-3 text-[#475569]">
                            {item.normalized.city}, {item.normalized.province}
                          </td>
                          <td className="py-2.5 px-3">
                            {item.errors.length > 0 ? (
                              <span className="text-[#B91C1C] font-bold">
                                Perlu tinjau ({item.errors[0]})
                              </span>
                            ) : item.already_in_local_db ? (
                              <span className="inline-flex items-center gap-1 text-[#0F766E] font-bold">
                                <IconCheck className="w-3.5 h-3.5" /> Sudah terdaftar
                              </span>
                            ) : (
                              <span className="text-[#B45309] font-bold">Baru</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-[#64748B]">
                  {extItems.length} sekolah siap diproses melalui jalur staging aman.
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={extItems.length === 0 || extImporting}
                    onClick={() => void handleImportExternalBatch(false)}
                    className="min-h-[42px] px-4 rounded-xl border border-[#CBD5E1] text-xs font-extrabold text-[#0F172A] hover:bg-[#F8FAFC] cursor-pointer disabled:opacity-50"
                  >
                    Simpan ke Staging
                  </button>
                  <button
                    type="button"
                    disabled={extItems.length === 0 || extImporting}
                    onClick={() => void handleImportExternalBatch(true)}
                    className="tka-btn min-h-[42px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                  >
                    {extImporting ? 'Menyimpan...' : 'Setujui & Terapkan ke Master'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </ModalPortal>
      )}
    </AppShell>
  );
}
