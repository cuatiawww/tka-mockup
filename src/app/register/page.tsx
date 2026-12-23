'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BrandMark } from '@/components/AppShell';
import { useTKA } from '@/components/TKAProvider';
import { IconAlert } from '@/components/Icons';
import type { Jenjang } from '@/types/tka';

export default function RegisterPage() {
  const { store, register } = useTKA();
  const router = useRouter();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [nisn, setNisn] = useState('');
  const [jenjang, setJenjang] = useState<Jenjang>('SMA_SMK');
  const [kelas, setKelas] = useState('XII IPA 1');
  const [chosenSubjectIds, setChosenSubjectIds] = useState<string[]>(['fisika', 'ekonomi']);
  const [error, setError] = useState<string | null>(null);

  const pilihanSubjects = store.subjects.filter(
    (s) => s.category === 'pilihan' && s.jenjang.includes('SMA_SMK')
  );

  const togglePilihan = (subjectId: string) => {
    setChosenSubjectIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId]
    );
  };

  const handleJenjangChange = (next: Jenjang) => {
    setJenjang(next);
    if (next === 'SD') setKelas('VI-A');
    else if (next === 'SMP') setKelas('IX-A');
    else setKelas('XII IPA 1');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Konfirmasi kata sandi tidak sama dengan kata sandi.');
      return;
    }

    const res = register({
      name,
      email,
      password,
      role: 'murid',
      nisn,
      jenjang,
      kelas,
      chosenSubjectIds: jenjang === 'SMA_SMK' ? chosenSubjectIds : [],
    });

    if (!res.ok) {
      setError(res.error);
      return;
    }

    router.push('/lms');
  };

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#FAFAFB] text-[#111318]">
      <header className="w-full bg-white border-b border-[#E7E8EC] px-5 sm:px-8 lg:px-12 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <BrandMark />
          <span className="font-extrabold text-[15px] tracking-tight text-[#111318]">TKA MOCKUP</span>
        </Link>
        <Link
          href="/login"
          className="min-h-[44px] inline-flex items-center px-4 py-2 rounded-full text-sm font-bold text-[#111318] hover:bg-[#F4F5F7]"
        >
          Sudah punya akun? Masuk
        </Link>
      </header>

      <main className="flex-1 w-full grid grid-cols-1 lg:grid-cols-12">
        {/* Left Context Column */}
        <aside className="lg:col-span-4 tka-ambient-banner px-6 sm:px-10 py-10 lg:py-14 border-b lg:border-b-0 lg:border-r border-[#E7E8EC] flex flex-col justify-between gap-8">
          <div className="space-y-4">
            <p className="text-xs font-bold text-[#C2462A] uppercase tracking-wider tabular-nums-mono">
              Registrasi Peserta Didik
            </p>
            <h1 className="text-3xl font-extrabold tracking-tight text-[#111318] leading-tight">
              Mulai pemetaan kemampuan akademik TKA Anda.
            </h1>
            <p className="text-sm text-[#525866] leading-relaxed">
              Pilih jenjang sesuai ketentuan TKA Kemendikdasmen. Setelah akun terbuat, Anda bisa langsung mengerjakan paket tryout dan melihat rekomendasi latihan adaptif personal.
            </p>
          </div>

          <div className="tka-card p-5 space-y-2.5 text-xs text-[#525866]">
            <p className="font-extrabold text-[#111318]">Penyimpanan Lokal Mockup</p>
            <p className="leading-relaxed">
              Akun baru disimpan ke JSON lokal browser (`localStorage`), sehingga langsung terdeteksi juga di halaman Analitik Siswa milik Guru dan Super Admin.
            </p>
          </div>
        </aside>

        {/* Right Full-Width Registration Form */}
        <section className="lg:col-span-8 bg-white px-6 sm:px-10 lg:px-14 py-10 lg:py-12">
          <div className="w-full max-w-3xl">
            <h2 className="text-xl font-extrabold text-[#111318]">Formulir Pendaftaran Murid</h2>
            <p className="text-xs text-[#525866] mt-1">
              Lengkapi identitas peserta dan jenjang pendidikan di bawah ini.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-2xl bg-[#FDEEEE] border border-[#F8D0D0] text-[#BA2525] px-4 py-3 text-sm"
              >
                <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-name" className="block text-xs font-bold text-[#111318] mb-1.5">
                    Nama Lengkap
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nama lengkap peserta"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white focus:border-[#111318]"
                  />
                </div>
                <div>
                  <label htmlFor="reg-nisn" className="block text-xs font-bold text-[#111318] mb-1.5">
                    NISN / Nomor Peserta (Opsional)
                  </label>
                  <input
                    id="reg-nisn"
                    type="text"
                    value={nisn}
                    onChange={(e) => setNisn(e.target.value)}
                    placeholder="10 digit angka"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white focus:border-[#111318] tabular-nums-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-email" className="block text-xs font-bold text-[#111318] mb-1.5">
                    Alamat Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white focus:border-[#111318]"
                  />
                </div>
                <div>
                  <label htmlFor="reg-kelas" className="block text-xs font-bold text-[#111318] mb-1.5">
                    Kelas
                  </label>
                  <input
                    id="reg-kelas"
                    type="text"
                    value={kelas}
                    onChange={(e) => setKelas(e.target.value)}
                    placeholder="Contoh: XII IPA 1"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white focus:border-[#111318]"
                  />
                </div>
              </div>

              <fieldset>
                <legend className="text-xs font-bold text-[#111318] mb-2">Jenjang Pendidikan TKA</legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { id: 'SMA_SMK', label: 'SMA / MA / SMK', sub: '3 Mapel Wajib + Pilihan' },
                      { id: 'SMP', label: 'SMP / MTs', sub: 'Matematika & B. Indonesia' },
                      { id: 'SD', label: 'SD / MI', sub: 'Matematika & B. Indonesia' },
                    ] as const
                  ).map((item) => {
                    const selected = jenjang === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleJenjangChange(item.id)}
                        className={`min-h-[64px] text-left p-4 rounded-2xl border transition-colors cursor-pointer ${
                          selected
                            ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                            : 'border-[#E2E8F0] bg-[#F4F7FB] text-[#0F172A] hover:border-[#93C5FD]'
                        }`}
                      >
                        <p className="text-sm font-bold">{item.label}</p>
                        <p className={`text-xs mt-0.5 ${selected ? 'text-[#DBEAFE]' : 'text-[#475569]'}`}>
                          {item.sub}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {jenjang === 'SMA_SMK' && (
                <fieldset className="rounded-2xl bg-[#F4F5F7] border border-[#E7E8EC] p-4">
                  <legend className="text-xs font-bold text-[#111318] px-1">
                    Mata Pelajaran Pilihan TKA (Sesuai Minat / Rumpun)
                  </legend>
                  <p className="text-xs text-[#525866] mb-3">
                    Selain 3 Mapel Wajib (Matematika Wajib, Bahasa Indonesia, Bahasa Inggris), peserta SMA/SMK dapat memilih mapel pilihan.
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {pilihanSubjects.map((sub) => {
                      const checked = chosenSubjectIds.includes(sub.id);
                      return (
                        <label
                          key={sub.id}
                          className={`min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full border text-xs font-bold cursor-pointer ${
                            checked
                              ? 'bg-[#1D4ED8] border-[#1D4ED8] text-white'
                              : 'bg-white border-[#CBD5E1] text-[#0F172A]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => togglePilihan(sub.id)}
                            className="w-4 h-4 accent-[#C2462A]"
                          />
                          <span>{sub.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-password" className="block text-xs font-bold text-[#111318] mb-1.5">
                    Kata Sandi
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white focus:border-[#111318]"
                  />
                </div>
                <div>
                  <label htmlFor="reg-confirm" className="block text-xs font-bold text-[#111318] mb-1.5">
                    Konfirmasi Kata Sandi
                  </label>
                  <input
                    id="reg-confirm"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi"
                    className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-2xl border border-[#E7E8EC] bg-[#F4F5F7] focus:bg-white focus:border-[#111318]"
                  />
                </div>
              </div>

              <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <button
                  type="submit"
                  className="tka-btn min-h-[50px] px-7 py-3 rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white font-bold text-sm cursor-pointer"
                >
                  Daftar dan Masuk ke Portal LMS
                </button>
                <Link href="/login" className="text-xs font-bold text-[#525866] hover:text-[#111318] underline text-center">
                  Kembali ke halaman masuk
                </Link>
              </div>
            </form>
          </div>
        </section>
      </main>
    </div>
  );
}
