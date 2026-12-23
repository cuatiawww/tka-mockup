'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandMark } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { IconBook, IconClipboard, IconTarget, IconUsers } from '@/components/Icons';
import { labelRole } from '@/lib/formatters';

export default function HomePage() {
  const { store, currentUser, loginAsDemoUser } = useTKA();
  const router = useRouter();

  const demoUsers = store.users.filter((u) => u.isDemoSeed && u.active);
  const publishedExamsCount = store.exams.filter((e) => e.status === 'published' && !e.isAdaptive).length;
  const totalQuestionsCount = store.questions.length;
  const totalSubjectsCount = store.subjects.length;

  const enterAs = (userId: string) => {
    const user = loginAsDemoUser(userId);
    if (!user) return;
    router.push(user.role === 'murid' ? '/lms' : '/cms');
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#FAFAFB] text-[#111318]">
      {/* Full-Width Minimal Top Bar */}
      <header className="sticky top-0 z-30 w-full bg-white/90 border-b border-[#E7E8EC]">
        <div className="w-full px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-extrabold text-[15px] tracking-tight text-[#111318]">
              TKA MOCKUP
            </span>
          </Link>

          <nav aria-label="Navigasi beranda" className="flex items-center gap-2 sm:gap-3">
            {currentUser ? (
              <Link
                href={currentUser.role === 'murid' ? '/lms' : '/cms'}
                className="tka-btn min-h-[44px] inline-flex items-center px-5 py-2 rounded-full text-sm font-bold bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
              >
                Buka Ruang {labelRole(currentUser.role)}
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-full text-sm font-bold text-[#1D4ED8] hover:bg-[#EFF6FF]"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  className="tka-btn min-h-[44px] inline-flex items-center px-5 py-2 rounded-full text-sm font-bold bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
                >
                  Daftar Murid
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      <main className="flex-1 w-full">
        {/* Full-Width Serene Hero Section echoing reference aesthetic */}
        <section className="w-full px-5 sm:px-8 lg:px-12 py-10 sm:py-14 tka-hero-surface border-b border-[#DBEAFE]">
          <div className="w-full grid grid-cols-1 xl:grid-cols-12 gap-8 xl:gap-12 items-center">
            {/* Left Focal Area */}
            <div className="xl:col-span-7 space-y-6">
              {/* Subtle geometric academic compass emblem echoing reference warmth */}
              <div className="inline-flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-white border border-[#ECE8F4] shadow-xs flex items-center justify-center relative overflow-hidden">
                  <span className="absolute inset-0 tka-emblem-glow opacity-75" aria-hidden="true" />
                  <svg className="w-6 h-6 text-[#111318] relative z-10" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M12 3L14.4 9.6L21 12L14.4 14.4L12 21L9.6 14.4L3 12L9.6 9.6L12 3Z"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      fill="white"
                      fillOpacity="0.65"
                    />
                  </svg>
                </div>
                <span className="text-xs font-bold text-[#525866]">
                  Platform CMS &amp; LMS Tes Kemampuan Akademik (JSON Lokal)
                </span>
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-[#111318] leading-[1.12] max-w-4xl">
                Ruang kerja TKA terpadu untuk menyusun bank soal, menjalankan CBT, dan memetakan kelemahan murid.
              </h1>

              <p className="text-base sm:text-lg text-[#525866] leading-relaxed max-w-3xl">
                Dirancang untuk presentasi stakeholder pendidikan. Guru menginput soal sesuai ketentuan TKA Kemendikdasmen, murid mengerjakan ujian CBT, lalu mesin diagnostik otomatis menyajikan porsi soal latihan adaptif lebih banyak pada subtopik yang masih lemah.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/register"
                  className="tka-btn min-h-[48px] inline-flex items-center justify-center px-6 py-3 rounded-full text-sm font-bold bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
                >
                  Daftar Akun Murid Baru
                </Link>
                <Link
                  href="/login"
                  className="tka-btn min-h-[48px] inline-flex items-center justify-center px-6 py-3 rounded-full text-sm font-bold bg-white border border-[#BFDBFE] text-[#1D4ED8] hover:border-[#1D4ED8]"
                >
                  Masuk dengan Akun
                </Link>
              </div>

              {/* Live real counts from local JSON store */}
              <div className="pt-4 grid grid-cols-3 gap-4 max-w-xl">
                <div className="bg-white rounded-2xl border border-[#BFDBFE] px-4 py-3">
                  <p className="text-2xl font-extrabold text-[#1D4ED8] tabular-nums-mono">
                    {totalQuestionsCount}
                  </p>
                  <p className="text-xs text-[#475569] mt-0.5">Butir soal JSON</p>
                </div>
                <div className="bg-white rounded-2xl border border-[#A7F3D0] px-4 py-3">
                  <p className="text-2xl font-extrabold text-[#0F766E] tabular-nums-mono">
                    {publishedExamsCount}
                  </p>
                  <p className="text-xs text-[#475569] mt-0.5">Paket tryout aktif</p>
                </div>
                <div className="bg-white rounded-2xl border border-[#FED7AA] px-4 py-3">
                  <p className="text-2xl font-extrabold text-[#C2410C] tabular-nums-mono">
                    {totalSubjectsCount}
                  </p>
                  <p className="text-xs text-[#475569] mt-0.5">Mapel SD, SMP, SMA</p>
                </div>
              </div>
            </div>

            {/* Right Floating Stakeholder Launcher Panel (echoing reference right panel) */}
            <aside className="xl:col-span-5 tka-panel-float p-6 sm:p-7 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E7E8EC]">
                <div>
                  <h2 className="text-base font-extrabold text-[#111318]">
                    Akses Cepat Demo Stakeholder
                  </h2>
                  <p className="text-xs text-[#525866] mt-0.5">
                    Pilih peran di bawah untuk langsung masuk ke ruang kerja terkait.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                {demoUsers.map((user) => (
                  <button
                    key={user.id}
                    type="button"
                    onClick={() => enterAs(user.id)}
                    className="w-full min-h-[64px] text-left rounded-2xl bg-[#F8FAFC] hover:bg-[#EFF6FF]/60 border border-[#E2E8F0] hover:border-[#93C5FD] px-4 py-3.5 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#0F172A] group-hover:text-[#1D4ED8]">
                        {user.name}
                      </span>
                      <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] shrink-0">
                        {labelRole(user.role)}
                      </span>
                    </div>
                    <p className="text-xs text-[#525866] mt-1 leading-snug">
                      {user.role === 'super_admin' &&
                        'Kelola akun guru dan murid, lihat rekap sekolah, serta akses penuh CMS.'}
                      {user.role === 'guru' &&
                        'Input soal PG/PGK baru, susun paket ujian, dan pantau kelemahan siswa.'}
                      {user.id === 'user-siswa-1' &&
                        'Sudah punya riwayat tryout: langsung buka Profil AI dan Latihan Adaptif.'}
                      {user.id === 'user-siswa-2' &&
                        'Akun murid baru tanpa riwayat: uji pengalaman mengerjakan tryout dari awal.'}
                    </p>
                  </button>
                ))}
              </div>
            </aside>
          </div>
        </section>

        {/* Full-Width Workflow Capabilities + Official TKA Subject Reference */}
        <section className="w-full px-5 sm:px-8 lg:px-12 py-10 sm:py-12 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
            <div className="tka-card p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#F4F5F7] text-[#111318] inline-flex items-center justify-center">
                <IconUsers className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-sm text-[#111318]">Registrasi &amp; Kontrol Peran</h3>
              <p className="text-xs text-[#525866] leading-relaxed">
                Murid mendaftar memilih jenjang SD, SMP, atau SMA/SMK beserta mapel pilihan. Super Admin mengatur akun dan peran staf.
              </p>
            </div>

            <div className="tka-card p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#F3F0FA] text-[#4B3B87] inline-flex items-center justify-center">
                <IconBook className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-sm text-[#111318]">CMS Bank Soal &amp; JSON</h3>
              <p className="text-xs text-[#525866] leading-relaxed">
                Guru menginput soal lengkap dengan wacana, tag subtopik, level kognitif, pembahasan, serta fitur ekspor dan impor JSON.
              </p>
            </div>

            <div className="tka-card p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#EAF7F0] text-[#156E48] inline-flex items-center justify-center">
                <IconClipboard className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-sm text-[#111318]">CBT 3 Bentuk Soal TKA</h3>
              <p className="text-xs text-[#525866] leading-relaxed">
                Mendukung Pilihan Ganda Tunggal, PGK Multi-Jawaban, dan PGK Kategori Benar/Salah dengan timer, ragu-ragu, dan auto-save.
              </p>
            </div>

            <div className="tka-card p-6 space-y-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFF1EC] text-[#C2462A] inline-flex items-center justify-center">
                <IconTarget className="w-5 h-5" />
              </div>
              <h3 className="font-extrabold text-sm text-[#111318]">Profiling AI &amp; Latihan Adaptif</h3>
              <p className="text-xs text-[#525866] leading-relaxed">
                Mendeteksi subtopik terlemah murid dan membangkitkan paket latihan baru dengan 65 sampai 75 persen soal fokus remediasi.
              </p>
            </div>
          </div>

          <div className="tka-card p-6 sm:p-7">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-[#E7E8EC]">
              <div>
                <h2 className="text-lg font-extrabold text-[#111318]">
                  Struktur Mata Pelajaran Sesuai Ketentuan TKA Kemendikdasmen
                </h2>
                <p className="text-xs text-[#525866] mt-1">
                  Penilaian capaian terbagi ke dalam 4 predikat resmi: Istimewa, Baik, Memadai, dan Kurang.
                </p>
              </div>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-[#E7E8EC] text-xs text-[#525866]">
                    <th className="py-3 pr-6 font-bold">Jenjang</th>
                    <th className="py-3 pr-6 font-bold">Mata Pelajaran Wajib</th>
                    <th className="py-3 font-bold">Mata Pelajaran Pilihan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF0F4] text-xs sm:text-sm">
                  <tr>
                    <td className="py-3.5 pr-6 font-bold text-[#111318] whitespace-nowrap">SMA / MA / SMK</td>
                    <td className="py-3.5 pr-6 text-[#111318]">
                      Matematika Wajib, Bahasa Indonesia, Bahasa Inggris
                    </td>
                    <td className="py-3.5 text-[#525866]">
                      Fisika, Ekonomi, Biologi (dapat ditambah oleh Guru melalui CMS)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-6 font-bold text-[#111318] whitespace-nowrap">SMP / MTs</td>
                    <td className="py-3.5 pr-6 text-[#111318]">Matematika SMP, Bahasa Indonesia SMP</td>
                    <td className="py-3.5 text-[#525866]">Tidak ada mapel pilihan (sesuai ketentuan TKA SMP)</td>
                  </tr>
                  <tr>
                    <td className="py-3.5 pr-6 font-bold text-[#111318] whitespace-nowrap">SD / MI</td>
                    <td className="py-3.5 pr-6 text-[#111318]">Matematika SD, Bahasa Indonesia SD</td>
                    <td className="py-3.5 text-[#525866]">Tidak ada mapel pilihan (sesuai ketentuan TKA SD)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      <footer className="w-full bg-white border-t border-[#E7E8EC] py-5 px-5 sm:px-8 lg:px-12">
        <div className="w-full flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#525866]">
          <p>TKA Mockup: Purwarupa CMS dan LMS lokal berbasis JSON + localStorage.</p>
          <div className="flex items-center gap-4">
            <Link href="/login" className="font-semibold text-[#111318] hover:underline">
              Masuk
            </Link>
            <Link href="/register" className="font-semibold text-[#111318] hover:underline">
              Registrasi Murid
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
