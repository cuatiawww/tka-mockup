'use client';

import React from 'react';
import Link from 'next/link';
import { BrandMark } from '@/components/AppShell';
import { GarudaMascot } from '@/components/GarudaMascot';
import { LottieBadge, type LottieAssetName } from '@/components/LottieBadge';
import { IconCheck } from '@/components/Icons';

const QUALITY_STEPS: { num: string; title: string; desc: string; lottie: LottieAssetName }[] = [
  { num: '1', title: 'Dikirim Guru', desc: 'Soal & pembahasan disusun lewat portal guru.', lottie: 'writing-hand' },
  { num: '2', title: 'Kurasi Psikolog', desc: 'Menilai kejelasan bahasa & kesesuaian usia.', lottie: 'lightbulb' },
  { num: '3', title: 'Telaah Ahli Mapel', desc: 'Memvalidasi ketepatan konsep & kunci.', lottie: 'direct-hit' },
  { num: '4', title: 'Kalibrasi IRT', desc: 'Tingkat kesulitan dikalibrasi dari data uji coba.', lottie: 'trophy' },
];

const AI_GUARDRAILS = [
  'Soal berbantuan AI wajib ditelaah guru sebelum tayang ke siswa.',
  'Data identitas pribadi siswa tidak dikirim ke model AI.',
  'Akun jenjang SD digunakan bersama pendamping orang tua/wali.',
  'Rekomendasi jurusan bersifat opsional dengan persetujuan orang tua (kepatuhan PP Tunas).',
];

export default function TentangSistemPage() {
  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-30 w-full bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0]">
        <div className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-extrabold text-[15px] tracking-tight text-[#0F172A]">
              GARUDACERDAS
            </span>
          </Link>

          <nav aria-label="Navigasi tentang" className="flex items-center gap-2 sm:gap-3">
            <Link
              href="/"
              className="min-h-[40px] inline-flex items-center px-3.5 py-2 rounded-full text-sm font-bold text-[#475569] hover:text-[#0F172A]"
            >
              Beranda
            </Link>
            <Link
              href="/login"
              className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-full text-sm font-bold text-[#0F172A] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
            >
              Masuk
            </Link>
            <Link
              href="/register"
              className="tka-btn min-h-[40px] inline-flex items-center px-5 py-2 rounded-full text-sm font-bold bg-[#B91C1C] text-white hover:bg-[#991B1B]"
            >
              Daftar Gratis
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 w-full">
        {/* Hero */}
        <section className="w-full tka-hero-surface border-b border-[#FEE2E2]">
          <div className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-12 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] text-xs font-bold text-[#B91C1C]">
                Tentang Sistem • garudacerdas.id
              </span>
              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#0F172A] leading-tight">
                Ekosistem Try Out TKA Online untuk{' '}
                <span className="text-[#B91C1C]">SD, SMP, dan SMA</span>
              </h1>
              <p className="text-base sm:text-lg text-[#475569] max-w-2xl leading-relaxed">
                Garuda Cerdas menyatukan simulasi CBT berstandar TKA, latihan adaptif AI, rekomendasi jurusan, serta portal manajemen terstruktur untuk guru, sekolah, psikolog, dan orang tua.
              </p>
            </div>
            <div className="lg:col-span-4 flex justify-center">
              <GarudaMascot size="md" />
            </div>
          </div>
        </section>

        <div className="max-w-[1600px] mx-auto px-5 sm:px-8 lg:px-12 py-10 space-y-10">
          {/* 4-Step Question Quality Pipeline */}
          <section className="space-y-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A]">
                Alur Mutu &amp; Kurasi Bank Soal
              </h2>
              <p className="text-sm text-[#475569] mt-0.5">
                Setiap soal melewati verifikasi berlapis agar akurat dan sesuai usia peserta.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {QUALITY_STEPS.map((st) => (
                <div key={st.num} className="tka-card p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="w-8 h-8 rounded-full bg-[#B91C1C] text-white text-xs font-extrabold inline-flex items-center justify-center">
                      {st.num}
                    </span>
                    <LottieBadge name={st.lottie} className="w-10 h-10" />
                  </div>
                  <h3 className="text-base font-extrabold text-[#0F172A]">{st.title}</h3>
                  <p className="text-sm text-[#475569] leading-relaxed">{st.desc}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Official TKA Format & AI Guardrails Side-by-Side */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 tka-card p-6 space-y-4">
              <h2 className="text-lg font-extrabold text-[#0F172A]">
                Format Tes Mengikuti Ketentuan TKA
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-xs uppercase text-[#64748B]">
                      <th className="py-3 pr-4 font-extrabold">Jenjang</th>
                      <th className="py-3 pr-4 font-extrabold">Mata Pelajaran</th>
                      <th className="py-3 font-extrabold">Format Tes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-sm">
                    <tr>
                      <td className="py-3.5 pr-4 font-extrabold text-[#0F172A]">SD / MI</td>
                      <td className="py-3.5 pr-4 text-[#475569]">Matematika, Bahasa Indonesia</td>
                      <td className="py-3.5 text-[#0F172A] font-semibold">30 soal, 75 menit</td>
                    </tr>
                    <tr>
                      <td className="py-3.5 pr-4 font-extrabold text-[#0F172A]">SMP / MTs</td>
                      <td className="py-3.5 pr-4 text-[#475569]">Matematika, Bahasa Indonesia</td>
                      <td className="py-3.5 text-[#0F172A] font-semibold">30 soal, 75 menit</td>
                    </tr>
                    <tr>
                      <td className="py-3.5 pr-4 font-extrabold text-[#0F172A]">SMA Wajib</td>
                      <td className="py-3.5 pr-4 text-[#475569]">
                        B. Indonesia, B. Inggris, Matematika
                      </td>
                      <td className="py-3.5 text-[#0F172A] font-semibold">
                        25–30 soal, 75 menit
                      </td>
                    </tr>
                    <tr>
                      <td className="py-3.5 pr-4 font-extrabold text-[#0F172A]">SMA Pilihan</td>
                      <td className="py-3.5 pr-4 text-[#475569]">
                        Fisika, Ekonomi, Biologi, dsb. (pilih 2)
                      </td>
                      <td className="py-3.5 text-[#0F172A] font-semibold">60 menit</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-3xl bg-[#8B1A1A] text-white p-6 sm:p-7 space-y-4 shadow-md">
              <h2 className="text-lg font-extrabold text-[#FDE68A]">
                Batas Penggunaan AI &amp; Keamanan Anak
              </h2>
              <ul className="space-y-3 text-sm leading-relaxed">
                {AI_GUARDRAILS.map((rule) => (
                  <li key={rule} className="flex items-start gap-2.5">
                    <span className="mt-1 w-5 h-5 rounded-full bg-white/15 text-[#FDE68A] inline-flex items-center justify-center shrink-0">
                      <IconCheck className="w-3.5 h-3.5" />
                    </span>
                    <span className="text-white/95">{rule}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Bottom CTA */}
          <section className="tka-card tka-ambient-banner border-[#FECACA] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-extrabold text-[#0F172A]">
                Siap mencoba platform Garuda Cerdas?
              </h2>
              <p className="text-sm text-[#475569] mt-0.5">
                Daftar akun siswa atau masuk sebagai Guru dan Admin untuk mulai menggunakan seluruh fitur.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <Link
                href="/register"
                className="tka-btn min-h-[44px] inline-flex items-center px-6 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold"
              >
                Daftar Siswa
              </Link>
              <Link
                href="/login"
                className="tka-btn min-h-[44px] inline-flex items-center px-6 py-2 rounded-full bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-[#0F172A] text-sm font-bold"
              >
                Masuk Akun
              </Link>
            </div>
          </section>
        </div>
      </main>

      <footer className="w-full bg-white border-t border-[#E2E8F0] py-4 px-5 sm:px-8 lg:px-12">
        <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#64748B]">
          <p className="font-semibold text-[#0F172A]">GARUDACERDAS • garudacerdas.id</p>
          <Link href="/" className="font-bold text-[#B91C1C] hover:underline">
            ← Kembali ke Beranda
          </Link>
        </div>
      </footer>
    </div>
  );
}
