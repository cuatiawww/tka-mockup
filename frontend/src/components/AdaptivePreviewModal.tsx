'use client';

import React, { useEffect } from 'react';
import { IconClose, IconTarget } from '@/components/Icons';
import { ModalPortal } from '@/components/ModalPortal';
import type { ExamPackage } from '@/types/tka';

interface AdaptivePreviewModalProps {
  exam: ExamPackage | null;
  onClose: () => void;
  onStartExam: (examId: string) => void;
}

export function AdaptivePreviewModal({
  exam,
  onClose,
  onStartExam,
}: AdaptivePreviewModalProps) {
  useEffect(() => {
    if (!exam) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [exam, onClose]);

  if (!exam) return null;

  const summary = exam.adaptiveSummary;

  return (
    <ModalPortal>
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="adaptive-modal-title"
      className="tka-modal-backdrop fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="tka-modal-panel bg-white rounded-3xl border border-[#E2E8F0] shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto tka-scroll p-6 sm:p-7 space-y-5">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-4">
          <div className="space-y-1">
            <p className="text-xs font-bold text-[#C2410C] uppercase tracking-wider tabular-nums-mono flex items-center gap-1.5">
              <IconTarget className="w-4 h-4" />
              <span>Paket Latihan Adaptif AI Siap Dikerjakan</span>
            </p>
            <h2 id="adaptive-modal-title" className="text-xl font-extrabold text-[#0F172A]">
              {exam.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup ringkasan paket adaptif"
            className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[#F4F7FB] inline-flex items-center justify-center text-[#475569] cursor-pointer"
          >
            <IconClose className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-[#475569] leading-relaxed">{exam.description}</p>

        {summary && (
          <div className="bg-[#FFF7ED] border border-[#FED7AA] rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#FED7AA]">
              <span className="text-xs font-extrabold text-[#0F172A]">
                Komposisi Alokasi Soal oleh Mesin Diagnostik
              </span>
              <span className="text-xs font-bold tabular-nums-mono text-[#C2410C]">
                {summary.remediationSharePct}% fokus remediasi | {summary.totalQuestions} soal | {exam.durationMinutes} mnt
              </span>
            </div>

            <div className="space-y-2.5">
              {summary.buckets.map((bucket) => (
                <div
                  key={`${bucket.subjectName}-${bucket.subtopic}`}
                  className="bg-white rounded-2xl border border-[#E2E8F0] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0F172A]">
                      {bucket.subtopic}{' '}
                      <span className="font-normal text-[#475569]">({bucket.subjectName})</span>
                    </p>
                    <p className="text-[11px] text-[#475569] mt-0.5">{bucket.reason}</p>
                  </div>
                  <span className="shrink-0 text-xs font-bold tabular-nums-mono px-3 py-1 rounded-full bg-[#1D4ED8] text-white self-start sm:self-center">
                    {bucket.allocatedCount} soal
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="tka-btn min-h-[46px] px-5 py-2 rounded-full text-sm font-bold border border-[#CBD5E1] bg-white text-[#0F172A] hover:bg-[#F4F7FB] cursor-pointer"
          >
            Simpan untuk Nanti
          </button>
          <button
            type="button"
            onClick={() => onStartExam(exam.id)}
            className="tka-btn min-h-[46px] px-6 py-2 rounded-full text-sm font-bold bg-[#C2410C] hover:bg-[#9A3412] text-white cursor-pointer"
          >
            Mulai Kerjakan Sekarang
          </button>
        </div>
      </div>
    </div>
    </ModalPortal>
  );
}
