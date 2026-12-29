'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BrandMark } from '@/components/AppShell';
import { GarudaMascot } from '@/components/GarudaMascot';
import { LottieBadge } from '@/components/LottieBadge';
import { IconAlert, IconCheck, IconShield } from '@/components/Icons';
import { loadAuthToken } from '@/lib/api';
import {
  confirmGuardianLink,
  getLocalInvitePreview,
  type GuardianLinkConfirmDTO,
  type GuardianRelationship,
} from '@/lib/registration-api';

function GuardianInviteContent() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') || '';

  const [inviteToken, setInviteToken] = useState(initialToken);
  const [relationship, setRelationship] = useState<GuardianRelationship>('MOTHER');
  const [coreConsent, setCoreConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GuardianLinkConfirmDTO | null>(null);

  const previewInfo = useMemo(
    () => (inviteToken ? getLocalInvitePreview(inviteToken) : null),
    [inviteToken]
  );

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!inviteToken.trim()) {
      setError('Token undangan orang tua/wali wajib diisi.');
      return;
    }
    if (!coreConsent) {
      setError('Centang persetujuan pemrosesan data pendidikan anak.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await confirmGuardianLink(
        {
          invitation_token: inviteToken.trim(),
          relationship,
          core_consent_accepted: coreConsent,
        },
        loadAuthToken()
      );
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setResult(res.data);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#FFF6F6] via-[#FFFBFB] to-white text-[#0F172A]">
      <header className="w-full bg-white/95 border-b border-[#F1E4E4]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-extrabold text-[15px] tracking-tight">GARUDACERDAS</span>
          </Link>
          <Link href="/login" className="text-sm font-extrabold text-[#B91C1C] hover:underline">
            Masuk
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-5">
        <div className="w-full max-w-xl bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-6 sm:p-8 space-y-5">
          {!result ? (
            <>
              <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#F1F5F9]">
                <div>
                  <p className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#B91C1C] mb-1">
                    <IconShield className="w-3.5 h-3.5" /> Persetujuan Orang Tua / Wali
                  </p>
                  <h1 className="text-2xl font-extrabold text-[#0F172A]">
                    Konfirmasi Tautan Anak
                  </h1>
                  <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                    Setujui pendaftaran anak agar profil siswa dapat aktif.
                  </p>
                </div>
                <GarudaMascot size="sm" />
              </div>

              {previewInfo && (
                <div className="pl-3.5 border-l-2 border-[#B91C1C] text-xs sm:text-sm space-y-1">
                  <p className="text-[#0F172A]">
                    Siswa: <strong>{previewInfo.studentName}</strong> ({previewInfo.studentEmail})
                  </p>
                  <p className="text-[#64748B]">
                    Email wali: <strong className="text-[#0F172A]">{previewInfo.guardianEmail}</strong>
                  </p>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl bg-[#FEF2F2] text-[#B91C1C] px-4 py-3 text-sm"
                >
                  <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleConfirm} className="space-y-4">
                <div>
                  <label htmlFor="gi-token" className="block text-xs font-bold text-[#334155] mb-1.5">
                    Token Undangan Wali <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="gi-token"
                    type="text"
                    value={inviteToken}
                    onChange={(e) => setInviteToken(e.target.value)}
                    placeholder="Tempel token dari tautan email undangan"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                  />
                </div>

                <div>
                  <label htmlFor="gi-rel" className="block text-xs font-bold text-[#334155] mb-1.5">
                    Hubungan dengan Anak <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    id="gi-rel"
                    value={relationship}
                    onChange={(e) => setRelationship(e.target.value as GuardianRelationship)}
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                  >
                    <option value="FATHER">Ayah</option>
                    <option value="MOTHER">Ibu</option>
                    <option value="LEGAL_GUARDIAN">Wali Legal</option>
                    <option value="OTHER">Lainnya (memerlukan tinjauan admin pusat)</option>
                  </select>
                </div>

                <label className="flex items-start gap-2.5 pt-1 text-sm text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={coreConsent}
                    onChange={(e) => setCoreConsent(e.target.checked)}
                    className="w-4 h-4 mt-1 accent-[#B91C1C] shrink-0"
                  />
                  <span>
                    Saya mengonfirmasi hubungan dengan anak di atas dan menyetujui{' '}
                    <strong>pemrosesan data pendidikan anak</strong> di Garuda Cerdas.
                  </span>
                </label>

                <div className="pt-3 flex items-center justify-between gap-3">
                  <Link
                    href="/register"
                    className="min-h-[46px] inline-flex items-center px-5 py-2.5 rounded-full text-sm font-bold text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9]"
                  >
                    ← Kembali
                  </Link>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="tka-btn min-h-[46px] px-7 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-sm font-extrabold cursor-pointer shadow-sm"
                  >
                    {submitting ? 'Mengonfirmasi...' : 'Setujui & Aktifkan Profil Anak'}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="text-center space-y-5 py-2">
              <div className="flex justify-center items-center gap-3">
                <LottieBadge name="trophy" className="w-16 h-16" />
                <GarudaMascot size="sm" />
              </div>
              <p
                className={`inline-flex items-center gap-1.5 text-xs font-extrabold ${
                  result.student_status === 'ACTIVE' ? 'text-[#0F766E]' : 'text-[#B45309]'
                }`}
              >
                <IconCheck className="w-3.5 h-3.5" />{' '}
                {result.student_status === 'ACTIVE'
                  ? 'Profil Siswa Aktif'
                  : 'Menunggu Tinjauan Admin'}
              </p>
              <h1 className="text-2xl font-extrabold text-[#0F172A]">Persetujuan Tercatat!</h1>
              <p className="text-sm text-[#64748B]">{result.message}</p>
              <div className="pt-2">
                <Link
                  href="/lms"
                  className="tka-btn min-h-[46px] inline-flex items-center justify-center px-8 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white font-extrabold text-sm"
                >
                  Masuk ke Dashboard →
                </Link>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default function GuardianInvitePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FFF8F8] text-sm text-[#475569]">
          Memuat halaman persetujuan wali...
        </div>
      }
    >
      <GuardianInviteContent />
    </Suspense>
  );
}
