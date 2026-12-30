'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { BrandLogo } from '@/components/BrandLogo';
import { GarudaMascot } from '@/components/GarudaMascot';
import { IconAlert, IconCheck, IconShield } from '@/components/Icons';
import { apiForgotPassword } from '@/lib/api';
import { isValidEmail } from '@/lib/registration-api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [resetPath, setResetPath] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidEmail(email)) {
      setError('Masukkan alamat email yang valid.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiForgotPassword(email.trim().toLowerCase());
      if (res.kind === 'http_error') {
        setError(res.detail);
        return;
      }
      if (res.kind === 'ok') {
        setSubmittedMsg(res.data.message);
        if (res.data.dev_preview?.reset_token) {
          setResetPath(`/auth/reset-password?token=${encodeURIComponent(res.data.dev_preview.reset_token)}`);
        }
        return;
      }
      // Graceful fallback when backend is offline locally
      setSubmittedMsg(
        'Jika alamat email terdaftar, kami telah mengirim tautan untuk membuat kata sandi baru. Cek kotak masuk Anda.'
      );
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
            Lupa password
          </h1>
          <p className="text-sm text-[#64748B]">Masukkan email akun Anda.</p>
        </div>

        <section className="w-full bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-6 sm:p-8">
          {!submittedMsg ? (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-2xl bg-[#FEF2F2] text-[#B91C1C] px-4 py-3 text-sm font-medium"
                >
                  <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label htmlFor="fp-email" className="block text-xs font-bold text-[#334155] mb-1.5">
                  Email
                </label>
                <input
                  id="fp-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Masukkan email"
                  className="w-full min-h-[48px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="tka-btn w-full min-h-[48px] rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white font-extrabold text-sm px-6 py-3 cursor-pointer shadow-sm"
              >
                {submitting ? 'Mengirim tautan...' : 'Kirim tautan reset'}
              </button>

              <div className="text-center pt-1">
                <Link
                  href="/login"
                  className="text-sm font-bold text-[#B91C1C] hover:underline"
                >
                  Kembali ke halaman masuk
                </Link>
              </div>
            </form>
          ) : (
            <div className="text-center space-y-5">
              <span className="w-12 h-12 rounded-full bg-[#ECFDF5] text-[#0F766E] inline-flex items-center justify-center mx-auto">
                <IconCheck className="w-6 h-6" />
              </span>
              <p className="text-sm text-[#334155] leading-relaxed">{submittedMsg}</p>

              <div className="flex flex-col gap-3 pt-1">
                {resetPath && (
                  <Link
                    href={resetPath}
                    className="tka-btn min-h-[46px] w-full inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white font-extrabold text-sm"
                  >
                    Buka Tautan Buat Password Baru →
                  </Link>
                )}
                <Link
                  href="/login"
                  className="min-h-[46px] w-full inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white font-extrabold text-sm"
                >
                  Kembali ke halaman masuk
                </Link>
              </div>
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
