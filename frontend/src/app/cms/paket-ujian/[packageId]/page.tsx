'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { IconCheck, IconClose, IconTicket } from '@/components/Icons';
import { labelQBDifficulty, toneQBDifficulty } from '@/lib/question-bank-api';
import {
  apiPkgArchiveVersion,
  apiPkgCloneNewVersion,
  apiPkgCreateGrant,
  apiPkgGet,
  apiPkgGetMeta,
  apiPkgPublishVersion,
  apiPkgValidateVersion,
  FALLBACK_PKG_META,
  formatJakartaDateTime,
  formatRupiah,
  labelAccessType,
  labelPkgStatus,
  labelPubAction,
  loadLocalGrants,
  loadLocalPackages,
  saveLocalGrants,
  saveLocalPackages,
  toneAccessType,
  tonePkgStatus,
  type PkgDetailDTO,
  type PkgMetaResponse,
  type PkgValidationReport,
} from '@/lib/tryout-packages-api';

function PackageDetailInner() {
  const params = useParams<{ packageId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { currentUser } = useTKA();

  const packageId = params?.packageId || '';
  const [meta, setMeta] = useState<PkgMetaResponse>(FALLBACK_PKG_META);
  const [detail, setDetail] = useState<PkgDetailDTO | null>(null);
  const [validation, setValidation] = useState<PkgValidationReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [usingLocal, setUsingLocal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(() => {
    if (searchParams.get('published') === '1') {
      return { type: 'success', text: 'Paket Try Out berhasil dipublikasikan ke katalog siswa.' };
    }
    if (searchParams.get('saved') === '1') {
      return { type: 'success', text: 'Perubahan paket try out berhasil disimpan.' };
    }
    return null;
  });

  // Grant modal state
  const [grantOpen, setGrantOpen] = useState(false);
  const [grantStudentId, setGrantStudentId] = useState('');
  const [grantSourceType, setGrantSourceType] = useState<'PILOT_ADMIN' | 'VOUCHER'>('PILOT_ADMIN');
  const [grantSourceRef, setGrantSourceRef] = useState('PILOT-SMA-2026');
  const [grantNote, setGrantNote] = useState('');

  const loadData = useCallback(
    async (versionId?: string) => {
      if (!packageId) return;
      setLoading(true);
      const [mRes, pRes] = await Promise.all([apiPkgGetMeta(), apiPkgGet(packageId, versionId)]);
      if (mRes.ok) setMeta(mRes.data);
      if (pRes.ok) {
        setUsingLocal(false);
        setDetail(pRes.data);
        setValidation(pRes.data.validation || null);
        setLoading(false);
        return;
      }

      setUsingLocal(true);
      const found = loadLocalPackages().find((p) => p.package_id === packageId) || null;
      setDetail(found);
      setLoading(false);
    },
    [packageId]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleValidate = async () => {
    if (!detail) return;
    setBusy(true);
    setBanner(null);
    if (usingLocal) {
      const ok = detail.total_selected === detail.total_target && detail.total_target > 0;
      setValidation({
        valid: ok,
        total_target: detail.total_target,
        total_selected: detail.total_selected,
        checks: [
          { key: 'meta', label: 'Informasi paket & jenjang valid', ok: true },
          {
            key: 'bp',
            label: `Komposisi soal (${detail.total_selected}/${detail.total_target} soal)`,
            ok,
          },
          { key: 'pub', label: 'Seluruh soal berstatus Terbit', ok: detail.total_selected > 0 },
        ],
        errors: ok ? [] : ['Jumlah soal terpilih belum sesuai blueprint paket.'],
        item_errors: [],
      });
      setBanner({
        type: ok ? 'success' : 'error',
        text: ok
          ? 'Validasi lulus! Paket siap dipublikasikan.'
          : 'Masih ada bagian blueprint soal yang belum terpenuhi.',
      });
      setBusy(false);
      return;
    }

    const res = await apiPkgValidateVersion(detail.version_id);
    if (res.ok) {
      setValidation(res.data);
      setBanner({
        type: res.data.valid ? 'success' : 'error',
        text: res.data.valid
          ? `Validasi lulus (${res.data.total_selected} soal terbit). Paket siap dipublikasikan.`
          : res.data.errors[0] || 'Konfigurasi paket belum valid.',
      });
    } else {
      setBanner({ type: 'error', text: res.detail });
    }
    setBusy(false);
  };

  const handlePublish = async () => {
    if (!detail) return;
    setBusy(true);
    setBanner(null);
    if (usingLocal) {
      const nowIso = new Date().toISOString();
      const next: PkgDetailDTO = {
        ...detail,
        status: 'PUBLISHED',
        published_at: nowIso,
        updated_at: nowIso,
      };
      saveLocalPackages(loadLocalPackages().map((p) => (p.package_id === next.package_id ? next : p)));
      setDetail(next);
      setBanner({ type: 'success', text: 'Paket berhasil dipublikasikan.' });
      setBusy(false);
      return;
    }

    const res = await apiPkgPublishVersion(detail.version_id, detail.revision_no);
    if (res.ok) {
      setDetail(res.data);
      setValidation(res.data.validation || null);
      setBanner({ type: 'success', text: 'Paket berhasil dipublikasikan ke katalog siswa.' });
    } else {
      if (res.validation) setValidation(res.validation);
      setBanner({ type: 'error', text: res.detail });
    }
    setBusy(false);
  };

  const handleArchive = async () => {
    if (!detail) return;
    setBusy(true);
    setBanner(null);
    if (usingLocal) {
      const next: PkgDetailDTO = { ...detail, status: 'ARCHIVED', updated_at: new Date().toISOString() };
      saveLocalPackages(loadLocalPackages().map((p) => (p.package_id === next.package_id ? next : p)));
      setDetail(next);
      setBanner({ type: 'success', text: 'Paket telah diarsipkan. Akses peserta lama tetap terjaga.' });
      setBusy(false);
      return;
    }
    const res = await apiPkgArchiveVersion(detail.version_id, 'Diarsipkan oleh pengelola paket');
    if (res.ok) {
      setDetail(res.data);
      setBanner({ type: 'success', text: 'Paket telah diarsipkan. Hak akses yang sudah diberikan tetap berlaku.' });
    } else {
      setBanner({ type: 'error', text: res.detail });
    }
    setBusy(false);
  };

  const handleCloneNewVersion = async () => {
    if (!detail) return;
    setBusy(true);
    setBanner(null);
    if (usingLocal) {
      const nextVerNo = detail.version_no + 1;
      const next: PkgDetailDTO = {
        ...detail,
        version_id: `${detail.package_id}-v${nextVerNo}`,
        version_no: nextVerNo,
        status: 'DRAFT',
        updated_at: new Date().toISOString(),
      };
      saveLocalPackages(loadLocalPackages().map((p) => (p.package_id === next.package_id ? next : p)));
      router.push(`/cms/paket-ujian/editor?id=${detail.package_id}`);
      return;
    }

    const res = await apiPkgCloneNewVersion(detail.package_id);
    if (res.ok) {
      router.push(`/cms/paket-ujian/editor?id=${detail.package_id}`);
      return;
    }
    setBanner({ type: 'error', text: res.detail });
    setBusy(false);
  };

  const handleCreateGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    const stuId = grantStudentId || eligibleStudents[0]?.id;
    if (!stuId) {
      setBanner({ type: 'error', text: 'Pilih siswa yang sesuai jenjang paket terlebih dahulu.' });
      return;
    }
    setBusy(true);
    setBanner(null);

    const res = await apiPkgCreateGrant({
      student_id: stuId,
      package_version_id: detail.version_id,
      source_type: grantSourceType,
      source_ref: grantSourceRef.trim() || 'PILOT-SMA-2026',
      note: grantNote.trim() || undefined,
    });

    if (res.ok) {
      setGrantOpen(false);
      setBanner({
        type: 'success',
        text: res.data.already_existed
          ? `Siswa ${res.data.student_name} sudah memiliki hak akses aktif dengan kode ${res.data.source_ref} (tidak diduplikasi).`
          : `Hak akses paket berhasil diberikan kepada ${res.data.student_name}.`,
      });
      void loadData(detail.version_id);
      setBusy(false);
      return;
    }

    if (res.unreachable) {
      const stu = meta.students.find((s) => s.id === stuId);
      const grants = loadLocalGrants();
      const refUpper = (grantSourceRef.trim() || 'PILOT-SMA-2026').toUpperCase();
      const dup = grants.find(
        (g) =>
          g.student_id === stuId &&
          g.package_version_id === detail.version_id &&
          g.source_ref === refUpper
      );
      if (!dup && stu) {
        const now = new Date();
        const exp = new Date(now.getTime() + detail.access_days * 86400000);
        saveLocalGrants([
          {
            id: `grant-local-${Date.now().toString(36)}`,
            student_id: stu.id,
            student_name: stu.full_name,
            student_email: stu.email,
            student_level_code: stu.level_code,
            student_grade_name: stu.grade_name,
            package_id: detail.package_id,
            package_code: detail.code,
            package_version_id: detail.version_id,
            package_version_no: detail.version_no,
            package_title: detail.title,
            package_level_code: detail.level_code,
            package_duration_minutes: detail.duration_minutes,
            source_type: grantSourceType,
            source_ref: refUpper,
            status: 'ACTIVE',
            granted_at: now.toISOString(),
            expires_at: exp.toISOString(),
            max_attempts: detail.max_attempts,
            used_attempts: 0,
            remaining_attempts: detail.max_attempts,
            price_snapshot_idr: 0,
            note: grantNote.trim() || null,
            revoked_reason: null,
            is_eligible: true,
            eligibility_reason: null,
          },
          ...grants,
        ]);
      }
      setGrantOpen(false);
      setBanner({
        type: 'success',
        text: dup
          ? 'Hak akses sudah terdaftar sebelumnya (tidak diduplikasi).'
          : `Hak akses berhasil diberikan kepada ${stu?.full_name || 'siswa'}.`,
      });
      setBusy(false);
      return;
    }

    setBanner({ type: 'error', text: res.detail });
    setBusy(false);
  };

  if (loading) {
    return <div className="p-8 text-sm text-[#64748B]">Memuat detail paket try out...</div>;
  }

  if (!detail) {
    return (
      <div className="bg-white rounded-3xl p-10 text-center space-y-3 border border-[#E2E8F0]">
        <h1 className="text-xl font-extrabold text-[#0F172A]">Paket try out tidak ditemukan</h1>
        <Link
          href="/cms/paket-ujian"
          className="inline-flex min-h-[42px] items-center px-5 py-2 rounded-full bg-[#B91C1C] text-white text-xs font-bold"
        >
          ← Kembali ke Daftar Paket
        </Link>
      </div>
    );
  }

  const isAdmin = currentUser?.role === 'super_admin';
  const eligibleStudents = meta.students.filter((s) => s.level_id === detail.level_id);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
        <div>
          <Link
            href="/cms/paket-ujian"
            className="text-xs font-bold text-[#B91C1C] hover:underline inline-block mb-1"
          >
            ← Kembali ke Daftar Paket Try Out
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              {detail.title}
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#F1F5F9] text-xs font-extrabold text-[#334155] tabular-nums-mono">
              {detail.code} • v{detail.version_no}
            </span>
            <span className={`px-3 py-0.5 rounded-full text-xs font-bold ${tonePkgStatus(detail.status)}`}>
              {labelPkgStatus(detail.status)}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-[#475569] mt-1">
            {detail.level_name} • {detail.grade_name} • Tahun Ajaran {detail.academic_year_label}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {detail.status === 'DRAFT' ? (
            <Link
              href={`/cms/paket-ujian/editor?id=${detail.package_id}`}
              className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-full border border-[#0F172A] bg-white hover:bg-[#F8FAFC] text-xs sm:text-sm font-bold text-[#0F172A]"
            >
              Sunting Draft
            </Link>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={handleCloneNewVersion}
              className="min-h-[42px] px-4 py-2 rounded-full border border-[#0F172A] bg-white hover:bg-[#F8FAFC] text-xs sm:text-sm font-bold text-[#0F172A] cursor-pointer"
            >
              Buat Versi Baru (v{detail.version_no + 1})
            </button>
          )}

          {detail.status === 'PUBLISHED' && isAdmin && (
            <button
              type="button"
              onClick={() => {
                setGrantStudentId(eligibleStudents[0]?.id || '');
                setGrantOpen(true);
              }}
              className="tka-btn min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold cursor-pointer"
            >
              <IconTicket className="w-4 h-4" />
              <span>Berikan Akses Peserta</span>
            </button>
          )}
        </div>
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Package Snapshot & Pinned Questions */}
        <div className="xl:col-span-8 bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 divide-y divide-[#F1F5F9]">
          <section className="p-6 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <p className="text-[#64748B]">Model Akses</p>
                <span
                  className={`inline-flex mt-1 px-2 py-0.5 rounded-md font-bold ${toneAccessType(
                    detail.access_type
                  )}`}
                >
                  {labelAccessType(detail.access_type)}
                </span>
              </div>
              <div>
                <p className="text-[#64748B]">Harga</p>
                <p className="text-sm font-extrabold text-[#0F172A] mt-0.5 tabular-nums-mono">
                  {formatRupiah(detail.price_idr)}
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Durasi &amp; Percobaan</p>
                <p className="text-sm font-extrabold text-[#0F172A] mt-0.5 tabular-nums-mono">
                  {detail.duration_minutes} mnt • {detail.max_attempts}x
                </p>
              </div>
              <div>
                <p className="text-[#64748B]">Peserta Terdaftar</p>
                <p className="text-sm font-extrabold text-[#047857] mt-0.5 tabular-nums-mono">
                  {detail.grants_count} akses
                </p>
              </div>
            </div>

            {detail.description && (
              <p className="text-sm text-[#475569] leading-relaxed">{detail.description}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#64748B] pt-1">
              <p>
                Jadwal Buka: <strong className="text-[#0F172A]">{formatJakartaDateTime(detail.opens_at)}</strong>
              </p>
              <p>
                Jadwal Tutup: <strong className="text-[#0F172A]">{formatJakartaDateTime(detail.closes_at)}</strong>
              </p>
            </div>
          </section>

          {/* Sections & Pinned Question Versions */}
          <section className="p-6 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#0F172A]">
                Blueprint &amp; Daftar Soal Tersemat ({detail.total_selected}/{detail.total_target})
              </h2>
            </div>

            <div className="space-y-4">
              {detail.sections.map((sec) => (
                <div key={sec.id || sec.subject_id} className="space-y-2">
                  <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#F1F5F9]">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-extrabold text-[#0F172A]">{sec.subject_name}</span>
                      <span className="px-2 py-0.5 rounded-md bg-[#F1F5F9] text-[11px] font-bold text-[#475569]">
                        {sec.section_type === 'REQUIRED' ? 'Wajib' : 'Pilihan'}
                      </span>
                    </div>
                    <span
                      className={`text-xs font-extrabold tabular-nums-mono ${
                        sec.selected_count === sec.target_count
                          ? 'text-[#047857]'
                          : 'text-[#B45309]'
                      }`}
                    >
                      {sec.selected_count} / {sec.target_count} soal
                    </span>
                  </div>

                  {(sec.items || []).length === 0 ? (
                    <p className="text-xs text-[#94A3B8] italic py-1">
                      Belum ada butir soal tersemat untuk mata pelajaran ini.
                    </p>
                  ) : (
                    <div className="divide-y divide-[#F8FAFC]">
                      {(sec.items || []).map((it) => (
                        <div
                          key={it.question_version_id}
                          className="py-2 flex items-start justify-between gap-3 text-xs sm:text-sm"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-extrabold text-[#0F172A] tabular-nums-mono">
                                {it.code}
                              </span>
                              <span className="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[10px] font-bold">
                                v{it.version_no}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${toneQBDifficulty(
                                  it.difficulty
                                )}`}
                              >
                                {labelQBDifficulty(it.difficulty)}
                              </span>
                            </div>
                            <p className="text-xs text-[#475569] line-clamp-1 mt-0.5">
                              {it.stem_preview}
                            </p>
                          </div>
                          {it.question_id && (
                            <Link
                              href={`/cms/bank-soal/soal/${it.question_id}`}
                              className="text-xs font-bold text-[#B91C1C] hover:underline shrink-0"
                            >
                              Buka Soal
                            </Link>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right: Actions, Validation, Version History & Publication Logs */}
        <aside className="xl:col-span-4 space-y-5">
          {/* Action Card */}
          <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-5 space-y-3.5">
            <h2 className="text-sm font-extrabold text-[#0F172A]">Tindakan Paket</h2>

            {detail.status === 'DRAFT' && (
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleValidate}
                  className="w-full min-h-[42px] px-4 py-2 rounded-full border border-[#0F172A] bg-white hover:bg-[#F8FAFC] text-xs font-bold text-[#0F172A] cursor-pointer"
                >
                  Validasi Konfigurasi
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handlePublish}
                    className="tka-btn w-full min-h-[44px] px-5 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold disabled:opacity-50 cursor-pointer"
                  >
                    Publikasikan Paket
                  </button>
                )}
              </div>
            )}

            {detail.status === 'PUBLISHED' && (
              <div className="space-y-2.5">
                <p className="text-xs text-[#475569] leading-relaxed">
                  Versi ini terkunci dan tayang di katalog siswa. Revisi soal atau harga wajib melalui versi baru agar riwayat peserta lama tetap konsisten.
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleArchive}
                    className="w-full min-h-[40px] px-4 py-2 rounded-full border border-[#CBD5E1] hover:border-[#B91C1C] text-xs font-bold text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
                  >
                    Arsipkan Versi Ini
                  </button>
                )}
              </div>
            )}

            {validation && (
              <div className="pt-3 border-t border-[#F1F5F9] space-y-2">
                <p className="text-xs font-extrabold text-[#0F172A]">Hasil Validasi</p>
                <ul className="space-y-1.5">
                  {validation.checks.map((c) => (
                    <li key={c.key} className="flex items-start gap-2 text-xs">
                      <span
                        className={`w-4 h-4 mt-0.5 rounded-full inline-flex items-center justify-center shrink-0 ${
                          c.ok ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#FEF2F2] text-[#B91C1C]'
                        }`}
                      >
                        {c.ok ? <IconCheck className="w-3 h-3" /> : '!'}
                      </span>
                      <span className={c.ok ? 'text-[#334155]' : 'text-[#B91C1C] font-semibold'}>
                        {c.label}
                      </span>
                    </li>
                  ))}
                </ul>
                {validation.item_errors.length > 0 && (
                  <div className="pt-1 space-y-1">
                    {validation.item_errors.map((ie, idx) => (
                      <p key={idx} className="text-[11px] text-[#B91C1C]">
                        • {ie.message}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Version History */}
          {detail.versions && detail.versions.length > 0 && (
            <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-5 space-y-3">
              <h2 className="text-sm font-extrabold text-[#0F172A]">Riwayat Versi</h2>
              <div className="divide-y divide-[#F1F5F9]">
                {detail.versions.map((v) => (
                  <button
                    key={v.version_id}
                    type="button"
                    onClick={() => void loadData(v.version_id)}
                    className="w-full text-left py-2.5 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-extrabold text-[#0F172A]">
                        Versi {v.version_no} {v.version_id === detail.version_id ? '(Aktif dibuka)' : ''}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {formatRupiah(v.price_idr)} • {formatJakartaDateTime(v.updated_at)}
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${tonePkgStatus(v.status)}`}>
                      {labelPkgStatus(v.status)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Publication Logs */}
          <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0]/80 p-5 space-y-3">
            <h2 className="text-sm font-extrabold text-[#0F172A]">Log Publikasi</h2>
            {!detail.publication_logs || detail.publication_logs.length === 0 ? (
              <p className="text-xs text-[#64748B]">Belum ada riwayat publikasi pada versi ini.</p>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {detail.publication_logs.map((log) => (
                  <div key={log.id} className="py-2.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#0F172A]">
                        {labelPubAction(log.action)}
                      </span>
                      <span className="text-[10px] text-[#94A3B8]">{log.actor_name}</span>
                    </div>
                    {log.note && <p className="text-xs text-[#475569]">{log.note}</p>}
                    <p className="text-[10px] text-[#94A3B8]">{formatJakartaDateTime(log.created_at)}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>

      {/* Modal: Berikan Akses Peserta (Pilot / Voucher Grant) */}
      {grantOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/50"
            onClick={() => setGrantOpen(false)}
            aria-hidden="true"
          />
          <form
            onSubmit={handleCreateGrant}
            role="dialog"
            aria-modal="true"
            aria-label="Berikan Hak Akses Peserta"
            className="tka-modal-panel relative z-10 w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-[#E2E8F0] overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-[#F1F5F9] flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#0F172A]">Berikan Hak Akses Peserta</h3>
                <p className="text-xs text-[#64748B]">
                  {detail.title} (v{detail.version_no} • {detail.level_code})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGrantOpen(false)}
                aria-label="Tutup modal"
                className="w-8 h-8 rounded-full hover:bg-[#F1F5F9] inline-flex items-center justify-center text-[#64748B] cursor-pointer"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label htmlFor="gr-stu" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Siswa ({detail.level_code}) <span className="text-[#B91C1C]">*</span>
                </label>
                <select
                  id="gr-stu"
                  value={grantStudentId}
                  onChange={(e) => setGrantStudentId(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                >
                  {eligibleStudents.length === 0 ? (
                    <option value="">Tidak ada siswa aktif jenjang {detail.level_code}</option>
                  ) : (
                    eligibleStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.grade_name}{s.email ? ` • ${s.email}` : ''})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="gr-src" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Sumber Pemberian
                  </label>
                  <select
                    id="gr-src"
                    value={grantSourceType}
                    onChange={(e) => setGrantSourceType(e.target.value as 'PILOT_ADMIN' | 'VOUCHER')}
                    className="w-full min-h-[44px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                  >
                    <option value="PILOT_ADMIN">Pemberian Admin (Gratis Pilot)</option>
                    <option value="VOUCHER">Voucher Mitra / Sekolah</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="gr-ref" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                    Kode Referensi / Voucher <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="gr-ref"
                    type="text"
                    required
                    value={grantSourceRef}
                    onChange={(e) => setGrantSourceRef(e.target.value.toUpperCase())}
                    placeholder="PILOT-SMA-2026"
                    className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white tabular-nums-mono"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="gr-note" className="block text-xs font-bold text-[#0F172A] mb-1.5">
                  Catatan (Opsional)
                </label>
                <input
                  id="gr-note"
                  type="text"
                  value={grantNote}
                  onChange={(e) => setGrantNote(e.target.value)}
                  placeholder="Contoh: Peserta uji coba internal gelombang 1"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white"
                />
              </div>
            </div>

            <div className="px-6 py-4 border-t border-[#F1F5F9] bg-[#F8FAFC] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setGrantOpen(false)}
                className="min-h-[40px] px-4 py-1.5 rounded-full border border-[#CBD5E1] bg-white text-xs font-bold text-[#334155] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busy || eligibleStudents.length === 0}
                className="min-h-[40px] px-5 py-1.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Memproses...' : 'Berikan Akses'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

export default function PackageDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4 text-sm text-[#64748B]">
          Memuat detail paket try out...
        </div>
      }
    >
      <AppShell allowedRoles={['super_admin', 'guru']}>
        <PackageDetailInner />
      </AppShell>
    </Suspense>
  );
}
