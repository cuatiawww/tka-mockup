'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { IconClose, IconPlus, IconSearch } from '@/components/Icons';
import {
  apiPkgCreateGrant,
  apiPkgGetMeta,
  apiPkgList,
  apiPkgListGrants,
  apiPkgRevokeGrant,
  FALLBACK_PKG_META,
  formatJakartaDateTime,
  labelGrantSource,
  labelGrantStatus,
  loadLocalGrants,
  loadLocalPackages,
  saveLocalGrants,
  toneGrantStatus,
  type GrantStatus,
  type PkgDetailDTO,
  type PkgMetaResponse,
  type StudentGrantDTO,
} from '@/lib/tryout-packages-api';

function HakAksesPesertaContent() {
  const [meta, setMeta] = useState<PkgMetaResponse>(FALLBACK_PKG_META);
  const [publishedPackages, setPublishedPackages] = useState<PkgDetailDTO[]>([]);
  const [grants, setGrants] = useState<StudentGrantDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [usingLocal, setUsingLocal] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'ALL' | GrantStatus>('ALL');
  const [query, setQuery] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Create Grant Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [pkgVersionId, setPkgVersionId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [sourceType, setSourceType] = useState<'PILOT_ADMIN' | 'VOUCHER'>('PILOT_ADMIN');
  const [sourceRef, setSourceRef] = useState('PILOT-SMA-2026');
  const [accessDays, setAccessDays] = useState(30);
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Revoke Modal
  const [revokeTarget, setRevokeTarget] = useState<StudentGrantDTO | null>(null);
  const [revokeReason, setRevokeReason] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [mRes, pRes, gRes] = await Promise.all([
      apiPkgGetMeta(),
      apiPkgList({ status: 'PUBLISHED', limit: 50 }),
      apiPkgListGrants({
        status: statusFilter !== 'ALL' ? statusFilter : undefined,
        query: query.trim() || undefined,
      }),
    ]);

    if (mRes.ok) setMeta(mRes.data);
    if (pRes.ok) {
      setPublishedPackages(pRes.data.items);
    } else {
      setPublishedPackages(loadLocalPackages().filter((p) => p.status === 'PUBLISHED'));
    }

    if (gRes.ok) {
      setUsingLocal(false);
      setGrants(gRes.data);
    } else {
      setUsingLocal(true);
      const local = loadLocalGrants();
      const qLower = query.trim().toLowerCase();
      setGrants(
        local.filter((g) => {
          if (statusFilter !== 'ALL' && g.status !== statusFilter) return false;
          if (qLower) {
            const hay = `${g.student_name} ${g.student_email || ''} ${g.package_title} ${g.source_ref}`.toLowerCase();
            if (!hay.includes(qLower)) return false;
          }
          return true;
        })
      );
    }
    setLoading(false);
  }, [query, statusFilter]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadAll();
    }, 150);
    return () => clearTimeout(t);
  }, [loadAll]);

  const selectedPackage = useMemo(
    () => publishedPackages.find((p) => p.version_id === pkgVersionId) || publishedPackages[0] || null,
    [pkgVersionId, publishedPackages]
  );

  const matchingStudents = useMemo(() => {
    if (!selectedPackage) return meta.students;
    return meta.students.filter((s) => s.level_id === selectedPackage.level_id);
  }, [meta.students, selectedPackage]);

  const handleCreateGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosenPkg = selectedPackage;
    const chosenStu = studentId || matchingStudents[0]?.id;
    if (!chosenPkg || !chosenStu) {
      setBanner({ type: 'error', text: 'Pilih paket terbit dan siswa yang sesuai jenjangnya.' });
      return;
    }
    setBusy(true);
    setBanner(null);

    const res = await apiPkgCreateGrant({
      student_id: chosenStu,
      package_version_id: chosenPkg.version_id,
      source_type: sourceType,
      source_ref: sourceRef.trim() || 'PILOT-SMA-2026',
      access_days: accessDays,
      max_attempts: maxAttempts,
      note: note.trim() || undefined,
    });

    if (res.ok) {
      setCreateOpen(false);
      setBanner({
        type: 'success',
        text: res.data.already_existed
          ? `Akses ${res.data.student_name} untuk kode ${res.data.source_ref} sudah ada sebelumnya (tidak diduplikasi).`
          : `Hak akses berhasil diberikan kepada ${res.data.student_name}.`,
      });
      void loadAll();
      setBusy(false);
      return;
    }

    if (res.unreachable) {
      const stu = meta.students.find((s) => s.id === chosenStu);
      const local = loadLocalGrants();
      const refUp = (sourceRef.trim() || 'PILOT-SMA-2026').toUpperCase();
      const dup = local.find(
        (g) =>
          g.student_id === chosenStu &&
          g.package_version_id === chosenPkg.version_id &&
          g.source_ref === refUp
      );
      if (!dup && stu) {
        const now = new Date();
        const exp = new Date(now.getTime() + accessDays * 86400000);
        saveLocalGrants([
          {
            id: `grant-local-${Date.now().toString(36)}`,
            student_id: stu.id,
            student_name: stu.full_name,
            student_email: stu.email,
            student_level_code: stu.level_code,
            student_grade_name: stu.grade_name,
            package_id: chosenPkg.package_id,
            package_code: chosenPkg.code,
            package_version_id: chosenPkg.version_id,
            package_version_no: chosenPkg.version_no,
            package_title: chosenPkg.title,
            package_level_code: chosenPkg.level_code,
            package_duration_minutes: chosenPkg.duration_minutes,
            source_type: sourceType,
            source_ref: refUp,
            status: 'ACTIVE',
            granted_at: now.toISOString(),
            expires_at: exp.toISOString(),
            max_attempts: maxAttempts,
            used_attempts: 0,
            remaining_attempts: maxAttempts,
            price_snapshot_idr: 0,
            note: note.trim() || null,
            revoked_reason: null,
            is_eligible: true,
            eligibility_reason: null,
          },
          ...local,
        ]);
      }
      setCreateOpen(false);
      setBanner({
        type: 'success',
        text: dup
          ? 'Hak akses dengan kode tersebut sudah tercatat sebelumnya.'
          : `Hak akses berhasil diberikan kepada ${stu?.full_name || 'siswa'}.`,
      });
      void loadAll();
      setBusy(false);
      return;
    }

    setBanner({ type: 'error', text: res.detail });
    setBusy(false);
  };

  const handleRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget) return;
    if (revokeReason.trim().length < 3) {
      setBanner({ type: 'error', text: 'Tuliskan alasan pencabutan minimal 3 karakter.' });
      return;
    }
    setBusy(true);
    setBanner(null);

    if (usingLocal) {
      const next = loadLocalGrants().map((g) =>
        g.id === revokeTarget.id
          ? {
              ...g,
              status: 'REVOKED' as GrantStatus,
              revoked_reason: revokeReason.trim(),
              is_eligible: false,
            }
          : g
      );
      saveLocalGrants(next);
      setRevokeTarget(null);
      setRevokeReason('');
      setBanner({ type: 'success', text: 'Hak akses peserta berhasil dicabut.' });
      void loadAll();
      setBusy(false);
      return;
    }

    const res = await apiPkgRevokeGrant(revokeTarget.id, revokeReason.trim());
    if (res.ok) {
      setRevokeTarget(null);
      setRevokeReason('');
      setBanner({ type: 'success', text: 'Hak akses peserta berhasil dicabut.' });
      void loadAll();
    } else {
      setBanner({ type: 'error', text: res.detail });
    }
    setBusy(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div>
          <Link
            href="/cms/paket-ujian"
            className="text-xs font-bold text-[#B91C1C] hover:underline inline-block mb-1"
          >
            ← Kembali ke Daftar Paket Try Out
          </Link>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Hak Akses Peserta
          </h1>
          <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
            Kelola pemberian akses gratis pilot maupun voucher secara eksplisit, teraudit, dan terikat pada versi paket yang terbit.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const firstPkg = publishedPackages[0];
            if (firstPkg) {
              setPkgVersionId(firstPkg.version_id);
              setAccessDays(firstPkg.access_days);
              setMaxAttempts(firstPkg.max_attempts);
            }
            setCreateOpen(true);
          }}
          className="tka-btn min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
        >
          <IconPlus className="w-4 h-4" />
          <span>Berikan Hak Akses</span>
        </button>
      </div>

      {banner && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-sm font-semibold border ${
            banner.type === 'success'
              ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46]'
              : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-[#F1F5F9] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(['ALL', 'ACTIVE', 'EXPIRED', 'REVOKED'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`min-h-[36px] px-3.5 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                  statusFilter === st
                    ? 'bg-[#0F172A] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {st === 'ALL' ? 'Semua' : labelGrantStatus(st)}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-64">
            <IconSearch className="w-4 h-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari siswa, paket, kode..."
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 text-xs sm:text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-sm text-[#64748B]">Memuat data hak akses...</div>
        ) : grants.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <p className="text-base font-extrabold text-[#0F172A]">Belum ada hak akses peserta.</p>
            <p className="text-xs text-[#64748B]">
              Klik <strong>Berikan Hak Akses</strong> untuk membuka paket pilot atau voucher bagi siswa.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] uppercase tracking-wider text-[#475569]">
                  <th className="py-3.5 px-4 font-extrabold">Peserta</th>
                  <th className="py-3.5 px-3 font-extrabold">Paket &amp; Versi</th>
                  <th className="py-3.5 px-3 font-extrabold">Sumber &amp; Referensi</th>
                  <th className="py-3.5 px-3 font-extrabold">Sisa Kuota</th>
                  <th className="py-3.5 px-3 font-extrabold">Berlaku Hingga</th>
                  <th className="py-3.5 px-2.5 font-extrabold">Status</th>
                  <th className="py-3.5 px-4 font-extrabold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {grants.map((g) => (
                  <tr key={g.id} className="hover:bg-[#F8FAFC]/80">
                    <td className="py-3.5 px-4">
                      <p className="font-extrabold text-[#0F172A]">{g.student_name}</p>
                      <p className="text-[11px] text-[#64748B]">
                        {g.student_level_code} • {g.student_grade_name}
                        {g.student_email ? ` • ${g.student_email}` : ''}
                      </p>
                    </td>
                    <td className="py-3.5 px-3">
                      <p className="font-bold text-[#0F172A]">{g.package_title}</p>
                      <p className="text-[11px] text-[#64748B] tabular-nums-mono">
                        {g.package_code} • v{g.package_version_no}
                      </p>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap">
                      <p className="font-bold text-[#334155]">{labelGrantSource(g.source_type)}</p>
                      <p className="text-[11px] text-[#64748B] tabular-nums-mono">{g.source_ref}</p>
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap font-extrabold tabular-nums-mono text-[#0F172A]">
                      {g.remaining_attempts} / {g.max_attempts}x
                    </td>
                    <td className="py-3.5 px-3 whitespace-nowrap text-xs text-[#475569]">
                      {formatJakartaDateTime(g.expires_at)}
                    </td>
                    <td className="py-3.5 px-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-bold ${toneGrantStatus(
                          g.status
                        )}`}
                      >
                        {labelGrantStatus(g.status)}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {g.status === 'ACTIVE' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setRevokeTarget(g);
                            setRevokeReason('');
                          }}
                          className="text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
                        >
                          Cabut Akses
                        </button>
                      ) : (
                        <span className="text-xs text-[#94A3B8]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Grant Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/50"
            onClick={() => setCreateOpen(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleCreateGrant}
            role="dialog"
            aria-modal="true"
            aria-label="Berikan Hak Akses Baru"
            className="tka-modal-panel relative z-10 w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-[#E2E8F0] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#F1F5F9] flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#0F172A]">Berikan Hak Akses Peserta</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-full hover:bg-[#F1F5F9] inline-flex items-center justify-center text-[#64748B] cursor-pointer"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label htmlFor="m-pkg" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Paket Terbit <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="m-pkg"
                  value={selectedPackage?.version_id || ''}
                  onChange={(e) => {
                    setPkgVersionId(e.target.value);
                    const p = publishedPackages.find((x) => x.version_id === e.target.value);
                    if (p) {
                      setAccessDays(p.access_days);
                      setMaxAttempts(p.max_attempts);
                    }
                    setStudentId('');
                  }}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                >
                  {publishedPackages.map((p) => (
                    <option key={p.version_id} value={p.version_id}>
                      {p.title} ({p.code} • v{p.version_no} • {p.level_code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="m-stu" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Siswa ({selectedPackage?.level_code || 'Semua'}) <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="m-stu"
                  value={studentId || matchingStudents[0]?.id || ''}
                  onChange={(e) => setStudentId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                >
                  {matchingStudents.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.grade_name}{s.email ? ` • ${s.email}` : ''})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="m-src" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Sumber Akses
                  </label>
                  <select
                    id="m-src"
                    value={sourceType}
                    onChange={(e) => setSourceType(e.target.value as 'PILOT_ADMIN' | 'VOUCHER')}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                  >
                    <option value="PILOT_ADMIN">Pemberian Admin</option>
                    <option value="VOUCHER">Voucher</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="m-ref" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Kode Referensi
                  </label>
                  <input
                    id="m-ref"
                    type="text"
                    required
                    value={sourceRef}
                    onChange={(e) => setSourceRef(e.target.value.toUpperCase())}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white tabular-nums-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="m-days" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Masa Berlaku (hari)
                  </label>
                  <input
                    id="m-days"
                    type="number"
                    min={1}
                    max={365}
                    value={accessDays}
                    onChange={(e) => setAccessDays(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white tabular-nums-mono"
                  />
                </div>
                <div>
                  <label htmlFor="m-att" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Maks Percobaan
                  </label>
                  <input
                    id="m-att"
                    type="number"
                    min={1}
                    max={20}
                    value={maxAttempts}
                    onChange={(e) => setMaxAttempts(Number(e.target.value))}
                    className="w-full min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white tabular-nums-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="m-note" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Catatan (Opsional)
                </label>
                <input
                  id="m-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Contoh: Akses gratis peserta pilot SMA"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="min-h-[40px] px-4 py-1.5 rounded-full border border-[#CBD5E1] bg-white text-xs font-bold text-[#334155] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-5 py-1.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Memproses...' : 'Simpan Hak Akses'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Revoke Modal */}
      {revokeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/50"
            onClick={() => setRevokeTarget(null)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleRevoke}
            role="dialog"
            aria-modal="true"
            aria-label="Cabut Hak Akses Peserta"
            className="tka-modal-panel relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E2E8F0] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#F1F5F9] flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#0F172A]">Cabut Hak Akses</h2>
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                aria-label="Tutup"
                className="w-8 h-8 rounded-full hover:bg-[#F1F5F9] inline-flex items-center justify-center text-[#64748B] cursor-pointer"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <p className="text-xs sm:text-sm text-[#475569]">
                Cabut akses paket <strong>{revokeTarget.package_title}</strong> milik{' '}
                <strong>{revokeTarget.student_name}</strong>? Riwayat percobaan yang sudah berjalan tetap tersimpan.
              </p>
              <div>
                <label htmlFor="rev-reason" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Alasan Pencabutan <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  id="rev-reason"
                  rows={3}
                  required
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="Contoh: Salah penugasan akun uji coba"
                  className="w-full px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                />
              </div>
            </div>
            <div className="px-6 py-4 border-t border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevokeTarget(null)}
                className="min-h-[40px] px-4 py-1.5 rounded-full border border-[#CBD5E1] bg-white text-xs font-bold text-[#334155] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-5 py-1.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Mencabut...' : 'Cabut Hak Akses'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function HakAksesPesertaPage() {
  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <HakAksesPesertaContent />
    </AppShell>
  );
}
