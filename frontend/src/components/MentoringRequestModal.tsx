'use client';

import React, { useMemo, useState } from 'react';
import {
  apiMeCreateMentoring,
  loadLocalMentoring,
  saveLocalMentoring,
  type MentoringRequestDTO,
} from '@/lib/payments-api';
import { MENTORING_UPDATED_EVENT } from '@/lib/use-student-mentoring';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (created: MentoringRequestDTO, message: string) => void;
  /** Used only for the offline fallback record. */
  fallbackTargetLabel?: string | null;
  fallbackLatestScore?: number | null;
}

const TIME_SLOTS = ['08:00', '09:00', '10:00', '13:00', '14:00', '15:00', '16:00', '19:00', '20:00'];

function defaultDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  return d.toISOString().slice(0, 10);
}

function formatSchedule(dateStr: string, time: string): string {
  if (!dateStr) return 'Jadwal fleksibel';
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.toLocaleDateString('id-ID', { weekday: 'long' });
  const date = d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  return `${day}, ${date} • ${time} WIB`;
}

export function MentoringRequestModal({
  open,
  onClose,
  onCreated,
  fallbackTargetLabel,
  fallbackLatestScore,
}: Props) {
  const [mentorType, setMentorType] = useState<'TEACHER' | 'PSYCHOLOGIST'>('TEACHER');
  const [date, setDate] = useState(defaultDate);
  const [time, setTime] = useState('15:00');
  const [topic, setTopic] = useState('');
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const preview = formatSchedule(date, time);

  if (!open) return null;

  const reset = () => {
    setTopic('');
    setConsent(false);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consent || topic.trim().length < 5) return;
    setSaving(true);
    setError(null);
    const mentorName = mentorType === 'PSYCHOLOGIST' ? 'Psikolog Pendidikan' : 'Guru Pembimbing';
    const message = `Permintaan bimbingan dengan ${mentorName} terkirim. Kamu akan mendapat notifikasi saat jadwal dikonfirmasi.`;
    const res = await apiMeCreateMentoring({
      result_id: null,
      mentor_type: mentorType,
      preferred_schedule: preview,
      topic_note: topic.trim(),
      consent_accepted: consent,
    });
    if (res.ok) {
      onCreated(res.data, message);
      reset();
      window.dispatchEvent(new Event(MENTORING_UPDATED_EVENT));
    } else if (res.unreachable) {
      const created: MentoringRequestDTO = {
        id: `mnt-${Date.now()}`,
        latest_score: fallbackLatestScore ?? null,
        target_program_label: fallbackTargetLabel ?? 'Eksplorasi Jurusan',
        result_id: null,
        mentor_type: mentorType,
        preferred_schedule: preview,
        topic_note: topic.trim(),
        consent_accepted: true,
        status: 'PENDING',
        created_at: new Date().toISOString(),
      };
      saveLocalMentoring([created, ...loadLocalMentoring()]);
      onCreated(created, message);
      reset();
      window.dispatchEvent(new Event(MENTORING_UPDATED_EVENT));
    } else {
      setError('Permintaan belum terkirim. Coba lagi sebentar.');
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/50" onClick={onClose} aria-hidden="true" />
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Ajukan bimbingan"
        className="tka-modal-panel relative z-10 w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl p-6 space-y-4 max-h-[92vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-lg font-extrabold text-[#0F172A]">Ajukan Bimbingan</h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Diskusikan strategi belajar atau pilihan jurusan. Sepenuhnya opsional.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="min-h-[36px] min-w-[36px] rounded-xl bg-[#F1F5F9] text-[#475569] font-bold cursor-pointer"
          >
            ×
          </button>
        </div>

        <div className="space-y-3.5 text-sm">
          <fieldset>
            <legend className="block text-xs font-bold text-[#334155] mb-1.5">Pendamping</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['TEACHER', 'Guru Pembimbing'],
                  ['PSYCHOLOGIST', 'Psikolog Pendidikan'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setMentorType(val)}
                  aria-pressed={mentorType === val}
                  className={`min-h-[44px] rounded-xl px-3 text-xs font-bold border transition-colors cursor-pointer ${
                    mentorType === val
                      ? 'border-[#B91C1C] bg-[#FEF2F2] text-[#B91C1C]'
                      : 'border-[#E2E8F0] text-[#334155] hover:border-[#FECACA]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="mnt-date" className="block text-xs font-bold text-[#334155] mb-1">
                Usulan tanggal
              </label>
              <input
                id="mnt-date"
                type="date"
                required
                min={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
              />
            </div>
            <div>
              <label htmlFor="mnt-time" className="block text-xs font-bold text-[#334155] mb-1">
                Jam
              </label>
              <select
                id="mnt-time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
              >
                {TIME_SLOTS.map((t) => (
                  <option key={t} value={t}>
                    {t} WIB
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="text-xs text-[#64748B] -mt-1">
            Usulan: <strong className="text-[#0F172A]">{preview}</strong>. Guru dapat menyesuaikan jadwal.
          </p>

          <div>
            <label htmlFor="mnt-topic" className="block text-xs font-bold text-[#334155] mb-1">
              Apa yang ingin dibahas?
            </label>
            <textarea
              id="mnt-topic"
              required
              minLength={5}
              rows={3}
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Contoh: Strategi Matematika dan pilihan Informatika vs Sistem Informasi."
              className="w-full rounded-xl border border-[#CBD5E1] p-3 text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#334155] cursor-pointer">
            <input
              type="checkbox"
              required
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#B91C1C] shrink-0"
            />
            <span>Saya setuju ringkasan hasil try out dan minat saya dibagikan kepada pendamping yang saya pilih.</span>
          </label>

          {error && <p className="text-xs font-semibold text-[#B91C1C]">{error}</p>}
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl bg-[#F1F5F9] text-xs font-bold text-[#334155] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={saving || !consent || topic.trim().length < 5}
            className="min-h-[44px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Mengirim...' : 'Kirim Permintaan'}
          </button>
        </div>
      </form>
    </div>
  );
}
