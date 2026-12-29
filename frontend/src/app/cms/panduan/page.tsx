'use client';

import React from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { LottieBadge, type LottieAssetName } from '@/components/LottieBadge';
import { useTKA } from '@/components/TKAProvider';

interface GuideSection {
  step: string;
  title: string;
  lottie: LottieAssetName;
  steps: string[];
  ctaLabel: string;
  ctaHref: string;
  adminOnly?: boolean;
}

const GUIDE_SECTIONS: GuideSection[] = [
  {
    step: '1',
    title: 'Mengelola Bank Soal (Dari Matriks ke Soal)',
    lottie: 'books',
    steps: [
      'Buka menu Bank Soal di sidebar kiri untuk melihat Matriks Kisi-Kisi per Mata Pelajaran.',
      'Gunakan kotak pencarian, filter Jenjang, atau halaman (Pagination) di bawah tabel jika mapel sudah banyak.',
      'Klik tombol "Lihat & Kelola Soal →" pada baris mapel yang diinginkan.',
      'Di halaman khusus mapel tersebut, klik "Tambah Soal" (mata pelajaran & jenjang sudah terisi otomatis), atau klik "Pratinjau" untuk melihat tampilan CBT seperti yang dilihat siswa.',
    ],
    ctaLabel: 'Buka Matriks Bank Soal →',
    ctaHref: '/cms/bank-soal',
  },
  {
    step: '2',
    title: 'Menyusun & Menerbitkan Paket Try Out',
    lottie: 'laptop',
    steps: [
      'Buka menu Paket Ujian untuk melihat daftar paket dalam bentuk tabel matriks.',
      'Klik "+ Buat Paket Baru" untuk masuk ke halaman editor 2 langkah yang lega.',
      'Langkah 1: Isi Judul Paket, pilih Jenjang, Durasi (menit), dan Status (Terbit / Draf).',
      'Langkah 2: Centang butir soal dari Bank Soal (bisa difilter per mapel), lalu klik "Simpan Paket". Paket berstatus "Terbit" langsung muncul di halaman siswa.',
    ],
    ctaLabel: 'Kelola Paket Ujian →',
    ctaHref: '/cms/paket-ujian',
  },
  {
    step: '3',
    title: 'Memantau Analitik & Kelemahan Siswa',
    lottie: 'direct-hit',
    steps: [
      'Buka menu Analitik Siswa untuk melihat matriks nilai seluruh siswa (dilengkapi filter kelas, jenjang, dan predikat).',
      'Klik "Lihat Analitik →" pada baris nama siswa tertentu untuk membuka halaman rapor AI khusus siswa tersebut.',
      'Perhatikan warna batang grafik: Merah (<55%) berarti Prioritas Remediasi, Kuning (55–74%) Perlu Penguatan, dan Hijau (≥75%) Dikuasai.',
    ],
    ctaLabel: 'Buka Analitik Siswa →',
    ctaHref: '/cms/siswa',
  },
  {
    step: '4',
    title: 'Administrasi Guru, Kelas & Voucher (Super Admin)',
    lottie: 'trophy',
    steps: [
      'Buka menu Akun & Guru untuk menambah akun pengajar ("+ Tambah Guru"), menambah siswa, mengubah peran, atau menonaktifkan akun.',
      'Buka menu Kelas & Master untuk mengelola rombel kelas, menetapkan Wali/Guru Pengampu, menambah Master Mata Pelajaran, serta mengatur kuota Voucher Try Out.',
    ],
    ctaLabel: 'Buka Kelas & Master →',
    ctaHref: '/cms/kelas',
    adminOnly: true,
  },
];

export default function CMSPanduanPage() {
  const { currentUser } = useTKA();
  const isSuperAdmin = currentUser?.role === 'super_admin';

  const visibleGuides = GUIDE_SECTIONS.filter((g) => !g.adminOnly || isSuperAdmin);

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Panduan Penggunaan CMS
            </h1>
            <p className="text-sm text-[#475569] mt-1">
              Petunjuk langkah demi langkah mengelola Bank Soal, Paket Ujian, dan Analitik Siswa.
            </p>
          </div>
          <Link
            href="/tentang"
            className="min-h-[42px] inline-flex items-center px-4 py-2 rounded-full bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-xs sm:text-sm font-bold text-[#0F172A] self-start sm:self-auto"
          >
            Tentang Sistem Garuda Cerdas →
          </Link>
        </div>

        {/* Step-by-step Cards (Large readable typography for all ages) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visibleGuides.map((section) => (
            <article key={section.step} className="tka-card p-6 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="w-9 h-9 rounded-full bg-[#B91C1C] text-white text-sm font-extrabold inline-flex items-center justify-center shrink-0">
                      {section.step}
                    </span>
                    <h2 className="text-base sm:text-lg font-extrabold text-[#0F172A] leading-snug">
                      {section.title}
                    </h2>
                  </div>
                  <LottieBadge name={section.lottie} className="w-10 h-10" />
                </div>

                <ol className="space-y-2.5 text-sm text-[#334155] leading-relaxed list-decimal pl-5">
                  {section.steps.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ol>
              </div>

              <div className="pt-3 border-t border-[#F1F5F9]">
                <Link
                  href={section.ctaHref}
                  className="tka-btn min-h-[42px] inline-flex items-center px-5 py-2 rounded-full bg-[#FEF2F2] hover:bg-[#B91C1C] text-[#B91C1C] hover:text-white border border-[#FECACA] text-xs sm:text-sm font-bold"
                >
                  {section.ctaLabel}
                </Link>
              </div>
            </article>
          ))}
        </div>

        {/* Quick Reference Glossary & Tips */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 tka-card p-6 space-y-4">
            <h2 className="text-base font-extrabold text-[#0F172A]">
              Kamus Singkat Format Soal &amp; Predikat
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4">
                <p className="font-extrabold text-[#0F172A]">PG Tunggal</p>
                <p className="text-xs text-[#475569] mt-1">
                  Pilihan ganda biasa dengan tepat 1 kunci jawaban benar.
                </p>
              </div>
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4">
                <p className="font-extrabold text-[#0F172A]">PGK Multi-Jawaban</p>
                <p className="text-xs text-[#475569] mt-1">
                  Siswa mencentang lebih dari satu pilihan benar (mendukung nilai parsial).
                </p>
              </div>
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4">
                <p className="font-extrabold text-[#0F172A]">PGK Benar/Salah</p>
                <p className="text-xs text-[#475569] mt-1">
                  Siswa menentukan status Benar atau Salah untuk tiap baris pernyataan.
                </p>
              </div>
              <div className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4">
                <p className="font-extrabold text-[#0F172A]">4 Predikat TKA</p>
                <p className="text-xs text-[#475569] mt-1">
                  Istimewa (≥85), Baik (70–84), Memadai (55–69), Kurang (&lt;55).
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 tka-card p-6 space-y-3 bg-[#FFFBEB]/60 border-[#FDE68A]">
            <h2 className="text-base font-extrabold text-[#0F172A]">Tips Kenyamanan Tampilan</h2>
            <ul className="space-y-2.5 text-sm text-[#475569] leading-relaxed">
              <li>
                • Klik ikon kotak di pojok kanan atas sidebar (atau tekan{' '}
                <kbd className="px-2 py-0.5 rounded bg-white border border-[#CBD5E1] text-xs font-bold text-[#0F172A]">
                  Ctrl + B
                </kbd>
                ) untuk melipat sidebar agar tabel terlihat lebih lebar.
              </li>
              <li>
                • Klik tombol <strong>Aktivitas Siswa</strong> di pojok kanan atas untuk melihat riwayat ujian terbaru tanpa meninggalkan halaman aktif.
              </li>
              <li>
                • Gunakan menu <strong>Tampilkan: 10 / 20 / 50 baris</strong> di bawah setiap tabel agar daftar panjang tetap nyaman dibaca.
              </li>
            </ul>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
