'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { GarudaMascot } from '@/components/GarudaMascot';
import { LottieBadge } from '@/components/LottieBadge';
import { IconAlert, IconCheck, IconClock } from '@/components/Icons';
import { verifyEmailToken, type VerifyEmailDTO } from '@/lib/registration-api';

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [result, setResult] = useState<VerifyEmailDTO | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!token) {
      setStatus('error');
      setError('Tautan sudah tidak berlaku. Kirim tautan baru.');
      return;
    }

    verifyEmailToken(token).then((res) => {
      if (!active) return;
      if (res.ok) {
        setResult(res.data);
        setStatus('ok');
      } else {
        setError(res.error);
        setStatus('error');
      }
    });
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-b from-[#FFF5F5] via-[#FFFBFB] to-[#F8FAFC] text-[#0F172A]">
      <header className="w-full bg-white border-b border-[#F1E4E4] px-5 sm:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center shrink-0">
          <BrandLogo size="md" />
        </Link>
        <Link href="/login" className="text-sm font-extrabold text-[#B91C1C] hover:underline">
          Masuk
        </Link>
      </header>

      <main className="flex-1 flex items-center justify-center p-5">
        <div className="w-full max-w-lg bg-white rounded-3xl border border-[#E2E8F0] shadow-sm p-8 text-center space-y-5">
          {status === 'loading' && (
            <>
              <div className="flex justify-center">
                <LottieBadge name="rocket" className="w-16 h-16" />
              </div>
              <h1 className="text-2xl font-extrabold">Memverifikasi tautan email...</h1>
              <p className="text-sm text-[#64748B]">Mohon tunggu sebentar.</p>
            </>
          )}

          {status === 'error' && (
            <>
              <div className="flex justify-center">
                <span className="w-16 h-16 rounded-full bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center">
                  <IconAlert className="w-8 h-8" />
                </span>
              </div>
              <h1 className="text-2xl font-extrabold text-[#0F172A]">Tautan Tidak Berlaku</h1>
              <p className="text-sm text-[#475569]">
                {error || 'Tautan sudah tidak berlaku. Kirim tautan baru.'}
              </p>
              <div className="flex flex-col sm:flex-row gap-3 pt-2">
                <Link
                  href="/register"
                  className="min-h-[46px] flex-1 inline-flex items-center justify-center px-5 py-2.5 rounded-full bg-[#B91C1C] text-white font-extrabold text-sm"
                >
                  Daftar / Kirim Ulang
                </Link>
                <Link
                  href="/login"
                  className="min-h-[46px] flex-1 inline-flex items-center justify-center px-5 py-2.5 rounded-full border border-[#CBD5E1] text-[#334155] font-bold text-sm"
                >
                  Halaman Masuk
                </Link>
              </div>
            </>
          )}

          {status === 'ok' && result && (
            <>
              <div className="flex justify-center items-center gap-3">
                <LottieBadge
                  name={result.requires_guardian_consent ? 'lightbulb' : 'trophy'}
                  className="w-14 h-14"
                />
                <GarudaMascot size="sm" />
              </div>

              {result.requires_guardian_consent ? (
                <>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]">
                    <IconClock className="w-3.5 h-3.5" /> Menunggu Persetujuan Orang Tua
                  </span>
                  <h1 className="text-2xl font-extrabold">Email Siswa Terverifikasi!</h1>
                  <p className="text-sm text-[#475569]">{result.message}</p>
                  {result.guardian_email && (
                    <div className="inline-flex px-4 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-sm font-bold">
                      {result.guardian_email}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold bg-[#ECFDF5] text-[#0F766E]">
                    <IconCheck className="w-3.5 h-3.5" /> Akun Terverifikasi &amp; Aktif
                  </span>
                  <h1 className="text-2xl font-extrabold">Verifikasi Berhasil!</h1>
                  <p className="text-sm text-[#475569]">{result.message}</p>
                </>
              )}

              <div className="pt-2 flex flex-col sm:flex-row gap-3">
                <Link
                  href={result.requires_guardian_consent ? '/lms' : '/lms/minat-target'}
                  className="tka-btn min-h-[46px] flex-1 inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white font-extrabold text-sm"
                >
                  {result.requires_guardian_consent
                    ? 'Masuk ke Dashboard →'
                    : 'Lanjut Isi Profil & Minat →'}
                </Link>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FFF8F8] text-sm text-[#475569]">
          Memproses verifikasi...
        </div>
      }
    >
      <VerifyEmailContent />
    </Suspense>
  );
}
