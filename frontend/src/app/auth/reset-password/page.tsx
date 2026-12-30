'use client';

import React, { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import { GarudaMascot } from '@/components/GarudaMascot';
import { LottieBadge } from '@/components/LottieBadge';
import { IconAlert, IconCheck, IconShield } from '@/components/Icons';
import { apiResetPassword } from '@/lib/api';
import { evaluatePasswordStrength } from '@/lib/registration-api';

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError('Tautan reset password tidak ditemukan atau sudah tidak berlaku.');
      return;
    }
    if (!strength.valid) {
      setError('Password baru minimal 12 karakter dan tidak boleh menggunakan kata sandi umum.');
      return;
    }
    if (password !== confirmation) {
      setError('Konfirmasi password belum sama dengan password baru.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiResetPassword(token, password, confirmation);
      if (res.kind === 'http_error') {
        setError(res.detail);
        return;
      }
      if (res.kind === 'unreachable') {
        setError('Layanan sedang tidak dapat dijangkau. Coba lagi beberapa saat.');
        return;
      }
      setDone(true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-gradient-to-b from-[#FFF6F6] via-[#FFFBFB] to-white text-[#0F172A] overflow-x-hidden">
      <header className="w-full bg-white/95 backdrop-blur border-b border-[#F1E4E4] sticky top-0 z-40">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center shrink-0">
            <BrandLogo size="md" />
          </Link>
          <div className="text-xs sm:text-sm text-[#64748B] flex items-center gap-1.5 whitespace-nowrap">
            <span className="hidden sm:inline">Sudah punya akun?</span>
            <Link href="/login" className="font-extrabold text-[#B91C1C] hover:underline">
              Masuk
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-md mx-auto px-4 sm:px-6 py-10 sm:py-14 flex flex-col items-center justify-center">
        <div className="mb-4">
          <GarudaMascot size="md" pose="thinking" showBadge={false} />
        </div>

        <div className="text-center space-y-1.5 mb-6">
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
            Buat password baru
          </h1>
          <p className="text-sm text-[#64748B]">
            Password baru akan menggantikan sesi lama di semua perangkat.
          </p>
        </div>

        <section className="w-full bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-6 sm:p-8">
          {!done ? (
            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {error && (
                <div
                  role="alert"
                  className="flex flex-col gap-2 rounded-2xl bg-[#FEF2F2] text-[#B91C1C] px-4 py-3 text-sm font-medium"
                >
                  <div className="flex items-start gap-2.5">
                    <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                  <Link
                    href="/auth/forgot-password"
                    className="text-xs font-extrabold underline pl-6"
                  >
                    Minta tautan reset password baru →
                  </Link>
                </div>
              )}

              <div>
                <label htmlFor="rp-pw" className="block text-xs font-bold text-[#334155] mb-1.5">
                  Password baru
                </label>
                <div className="relative">
                  <input
                    id="rp-pw"
                    type={showPw ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 12 karakter"
                    className="w-full min-h-[48px] pl-4 pr-11 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-label="Tampilkan password baru"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                  >
                    <EyeIcon visible={showPw} />
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-3">
                  <div className="flex-1 grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((seg) => (
                      <div
                        key={seg}
                        className={`h-1.5 rounded-full transition-colors ${
                          strength.score >= seg
                            ? strength.score >= 3
                              ? 'bg-[#0F766E]'
                              : strength.score === 2
                                ? 'bg-[#D97706]'
                                : 'bg-[#DC2626]'
                            : 'bg-[#E2E8F0]'
                        }`}
                      />
                    ))}
                  </div>
                  <span className="text-[11px] font-bold text-[#64748B] shrink-0">
                    {strength.label}
                  </span>
                </div>
              </div>

              <div>
                <label htmlFor="rp-cpw" className="block text-xs font-bold text-[#334155] mb-1.5">
                  Konfirmasi password
                </label>
                <div className="relative">
                  <input
                    id="rp-cpw"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                    placeholder="Ulangi password baru"
                    className="w-full min-h-[48px] pl-4 pr-11 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label="Tampilkan konfirmasi password"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                  >
                    <EyeIcon visible={showConfirm} />
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="tka-btn w-full min-h-[48px] rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white font-extrabold text-sm px-6 py-3 cursor-pointer shadow-sm mt-2"
              >
                {submitting ? 'Menyimpan...' : 'Simpan password'}
              </button>
            </form>
          ) : (
            <div className="text-center space-y-5">
              <div className="flex justify-center">
                <LottieBadge name="trophy" className="w-14 h-14" />
              </div>
              <div className="space-y-1.5">
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F766E]">
                  <IconCheck className="w-3.5 h-3.5" /> Password Berhasil Diperbarui
                </p>
                <p className="text-sm text-[#475569]">
                  Seluruh sesi lama telah dicabut demi keamanan. Silakan masuk kembali dengan password baru Anda.
                </p>
              </div>
              <Link
                href="/login"
                className="tka-btn min-h-[48px] w-full inline-flex items-center justify-center px-6 py-3 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white font-extrabold text-sm"
              >
                Masuk dengan Password Baru
              </Link>
            </div>
          )}
        </section>
      </main>

      <footer className="w-full py-5 px-5 text-center text-xs text-[#94A3B8] flex items-center justify-center gap-2">
        <IconShield className="w-3.5 h-3.5 text-[#94A3B8]" />
        <span>© 2026 Garuda Cerdas • Platform Try Out TKA Indonesia</span>
      </footer>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#FFF8F8] text-sm text-[#475569]">
          Memuat halaman reset password...
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
