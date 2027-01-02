'use client';

import React, { useEffect, useRef, useState } from 'react';
import { IconSparkles } from '@/components/Icons';

export type AIEngineVariant =
  | 'result_analysis'
  | 'topic_priority'
  | 'career_recommendation'
  | 'learning_plan'
  | 'adaptive_practice';

interface VariantSpec {
  badge: string;
  title: string;
  modelName: string;
  role: string;
  description: string;
  privacyNote: string;
}

const SPECS: Record<AIEngineVariant, VariantSpec> = {
  result_analysis: {
    badge: 'Analisis AI',
    title: 'Analisis & Rekomendasi Hasil Try Out',
    modelName: 'Gemini 2.5 Pro + Mesin Penilaian Deterministik',
    role: 'Diagnosis Kelemahan & Strategi Belajar',
    description:
      'Bagian ini diisi oleh AI untuk menganalisis pola jawaban benar/salah, ketepatan waktu, dan capaian per kompetensi dari hasil Try Out siswa menjadi catatan strategi belajar personal.',
    privacyNote:
      'Identitas pribadi siswa tidak dikirim ke model AI; penilaian skor utama tetap dihitung secara deterministik.',
  },
  topic_priority: {
    badge: 'Prioritas AI',
    title: 'Pemeringkatan Prioritas Topik TKA',
    modelName: 'Gemini 2.5 Flash + Peta Kompetensi TKA',
    role: 'Urutan Belajar Berbasis Dampak Skor',
    description:
      'AI mengurutkan kompetensi yang paling mendesak dipelajari berdasarkan bobot materi TKA dan selisih capaian siswa pada sesi Try Out terbaru.',
    privacyNote:
      'Seluruh pemetaan mengacu pada kisi-kisi kurikulum TKA tanpa data identitas pribadi.',
  },
  career_recommendation: {
    badge: 'Rekomendasi AI',
    title: 'Evaluasi Target & Rekomendasi Jurusan',
    modelName: 'Gemini 2.5 Pro + Peta Kompetensi Prodi',
    role: 'Pemetaan Kekuatan Mapel ke Program Studi',
    description:
      'AI membandingkan tren nilai lintas Try Out, kekuatan mata pelajaran, dan minat siswa untuk menyusun 2 jalur: strategi mengejar target utama serta alternatif jurusan yang selaras.',
    privacyNote:
      'Rekomendasi bersifat suportif untuk eksplorasi dan tidak menutup peluang jurusan pilihan siswa.',
  },
  learning_plan: {
    badge: 'Rencana AI',
    title: 'Rencana Belajar Mingguan Adaptif',
    modelName: 'Gemini 2.5 Flash + Penjadwal Adaptif',
    role: 'Penyusunan Target Belajar Mingguan',
    description:
      'AI menyusun urutan aktivitas belajar sesuai alokasi jam belajar mingguan siswa agar fokus penguatan tepat sasaran sebelum Try Out berikutnya.',
    privacyNote:
      'Rencana belajar diperbarui otomatis setiap kali siswa menyelesaikan Try Out atau latihan baru.',
  },
  adaptive_practice: {
    badge: 'Latihan AI',
    title: 'Generator Variasi Soal Adaptif (Isomorfik)',
    modelName: 'Gemini 2.5 Flash + Kurasi Standar TKA',
    role: 'Pembuatan Soal Variasi dari Kompetensi Lemah',
    description:
      'AI membuat variasi soal baru pada kompetensi yang masih salah — mempertahankan konsep yang diuji namun mengganti angka, teks bacaan, konteks, dan kosakata agar siswa benar-benar paham.',
    privacyNote:
      'Pola soal mengacu pada bank kompetensi TKA yang telah ditelaah tim akademik.',
  },
};

interface Props {
  variant: AIEngineVariant;
  align?: 'left' | 'right';
}

export function AIModelTooltip({ variant, align = 'left' }: Props) {
  const spec = SPECS[variant];
  const [pinned, setPinned] = useState(false);
  const [hovered, setHovered] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const open = pinned || hovered;

  useEffect(() => {
    if (!pinned) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPinned(false);
        setHovered(false);
      }
    };
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setPinned(false);
        setHovered(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDocClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDocClick);
    };
  }, [pinned]);

  return (
    <div
      ref={wrapRef}
      className="relative inline-flex items-center"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <button
        type="button"
        onClick={() => setPinned((v) => !v)}
        aria-expanded={open}
        aria-label={`Penjelasan model AI: ${spec.title}`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FFF5F5] hover:bg-[#FEE2E2] border border-[#FECACA] text-[11px] font-extrabold text-[#B91C1C] cursor-pointer transition-colors"
      >
        <IconSparkles className="w-3.5 h-3.5 shrink-0" />
        <span>{spec.badge}</span>
        <span
          className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-[#B91C1C]/10 text-[10px] font-black leading-none"
          aria-hidden="true"
        >
          i
        </span>
      </button>

      {open && (
        <div
          role="tooltip"
          className={`tka-modal-panel absolute top-full mt-2 z-50 w-[min(360px,calc(100vw-2rem))] bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl p-4 text-left space-y-2.5 ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#F1F5F9]">
            <div className="min-w-0">
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#B91C1C]">
                Didukung Kecerdasan Buatan (AI)
              </p>
              <p className="text-sm font-extrabold text-[#0F172A] mt-0.5">{spec.title}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setPinned(false);
                setHovered(false);
              }}
              aria-label="Tutup info AI"
              className="w-6 h-6 rounded-lg bg-[#F1F5F9] text-[#475569] text-xs font-bold cursor-pointer shrink-0"
            >
              ×
            </button>
          </div>

          <div className="rounded-xl bg-[#F8FAFC] px-3 py-2 space-y-0.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
              Model &amp; Mesin Analisis
            </p>
            <p className="text-xs font-extrabold text-[#0F172A]">{spec.modelName}</p>
            <p className="text-[11px] font-semibold text-[#0F766E]">{spec.role}</p>
          </div>

          <p className="text-xs text-[#334155] leading-relaxed">{spec.description}</p>

          <p className="text-[11px] text-[#64748B] leading-relaxed pt-2 border-t border-[#F1F5F9]">
            {spec.privacyNote}
          </p>
        </div>
      )}
    </div>
  );
}
