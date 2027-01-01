'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { MASCOT_POSES } from '@/components/BrandLogo';
import { IconChat, IconClock, IconPlus } from '@/components/Icons';
import { MentoringRequestModal } from '@/components/MentoringRequestModal';
import {
  mentorTypeLabel,
  mentoringStatusMeta,
  relativeTimeID,
  useStudentMentoring,
} from '@/lib/use-student-mentoring';
import type { MentoringRequestDTO } from '@/lib/payments-api';

function MeetingLink({ link, primary = false }: { link: string; primary?: boolean }) {
  if (!link.startsWith('http')) {
    return <span className="text-xs font-semibold text-[#334155]">Lokasi: {link}</span>;
  }
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      className={
        primary
          ? 'min-h-[46px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2'
          : 'text-xs font-bold text-[#0F766E] hover:underline break-all'
      }
    >
      {primary ? 'Gabung Pertemuan ↗' : `${link} ↗`}
    </a>
  );
}

function RequestRow({ m, isNew }: { m: MentoringRequestDTO; isNew: boolean }) {
  const meta = mentoringStatusMeta(m.status);
  return (
    <div className="py-4 first:pt-0 last:pb-0 space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-extrabold text-[#0F172A]">
          {mentorTypeLabel(m.mentor_type)}
          {m.assigned_counselor_name ? ` — ${m.assigned_counselor_name}` : ''}
        </p>
        <div className="flex items-center gap-1.5">
          {isNew && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#B91C1C] text-white">Baru</span>
          )}
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${meta.tone}`}>{meta.label}</span>
        </div>
      </div>
      <p className="text-xs text-[#475569]">{m.topic_note}</p>
      <p className="text-xs font-semibold text-[#334155]">
        {m.confirmed_schedule ? `Jadwal: ${m.confirmed_schedule}` : `Usulan jadwalmu: ${m.preferred_schedule}`}
      </p>
      {m.counselor_note && <p className="text-xs text-[#475569]">Catatan pendamping: {m.counselor_note}</p>}
      <p className="text-[11px] text-[#94A3B8]">Diajukan {relativeTimeID(m.created_at)}</p>
    </div>
  );
}

export default function LMSBimbinganPage() {
  const { items, loaded, refresh, markAllSeen } = useStudentMentoring(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const capturedRef = useRef(false);

  // Remember which updates were unread on arrival (to keep the "Baru" label this visit),
  // then mark them as seen so the bell & sidebar badge clear.
  useEffect(() => {
    if (!loaded || capturedRef.current) return;
    capturedRef.current = true;
    const unread = items.filter((m) => m.is_unread).map((m) => m.id);
    if (unread.length === 0) return;
    setNewIds(new Set(unread));
    const t = window.setTimeout(() => void markAllSeen(), 1200);
    return () => window.clearTimeout(t);
  }, [loaded, items, markAllSeen]);

  const upcoming = items.filter((m) => m.status === 'CONFIRMED');
  const pending = items.filter((m) => m.status === 'PENDING');
  const history = items.filter((m) => m.status === 'COMPLETED' || m.status === 'CANCELLED');
  const next = upcoming[0] ?? null;
  const otherUpcoming = upcoming.slice(1);

  return (
    <AppShell allowedRoles={['murid']} hideRightPanel>
      <div className="space-y-7 overflow-x-hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={MASCOT_POSES.graduate} alt="" className="w-14 h-14 object-contain shrink-0" />
            <div>
              <h1 className="text-2xl sm:text-3xl font-black text-[#0F172A]">Bimbingan</h1>
              <p className="text-sm text-[#64748B]">Jadwal konsultasi dengan guru atau psikolog pendampingmu.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="min-h-[46px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <IconPlus className="w-4 h-4" />
            Ajukan Bimbingan
          </button>
        </div>

        {notice && (
          <div
            role="status"
            className="rounded-2xl bg-[#ECFDF5] text-[#047857] text-sm font-semibold px-4 py-3 flex items-start justify-between gap-3"
          >
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice(null)} className="font-bold cursor-pointer" aria-label="Tutup">
              ×
            </button>
          </div>
        )}

        {!loaded ? (
          <div className="bg-white rounded-3xl p-6 text-sm text-[#64748B]">Memuat jadwal bimbingan...</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
            <div className="lg:col-span-8 space-y-6">
              {/* Next confirmed session */}
              {next ? (
                <section
                  aria-label="Sesi bimbingan berikutnya"
                  className="rounded-3xl bg-gradient-to-br from-[#FFF5F5] via-white to-white border border-[#FECACA] p-6 sm:p-7 space-y-4"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                      Sesi berikutnya
                    </span>
                    {newIds.has(next.id) && (
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#B91C1C] text-white">
                        Baru dikonfirmasi
                      </span>
                    )}
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="w-11 h-11 rounded-2xl bg-[#B91C1C] text-white inline-flex items-center justify-center shrink-0">
                      <IconClock className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xl sm:text-2xl font-black text-[#0F172A] leading-tight">
                        {next.confirmed_schedule ?? next.preferred_schedule}
                      </p>
                      <p className="text-sm font-semibold text-[#475569] mt-1">
                        {mentorTypeLabel(next.mentor_type)}
                        {next.assigned_counselor_name ? ` — ${next.assigned_counselor_name}` : ''}
                      </p>
                    </div>
                  </div>
                  <dl className="divide-y divide-[#F1E4E4] text-sm">
                    <div className="py-2.5 grid sm:grid-cols-4 gap-1">
                      <dt className="text-xs font-bold text-[#64748B]">Topik</dt>
                      <dd className="sm:col-span-3 text-[#0F172A]">{next.topic_note}</dd>
                    </div>
                    {next.counselor_note && (
                      <div className="py-2.5 grid sm:grid-cols-4 gap-1">
                        <dt className="text-xs font-bold text-[#64748B]">Pesan guru</dt>
                        <dd className="sm:col-span-3 text-[#0F172A]">{next.counselor_note}</dd>
                      </div>
                    )}
                    {next.meeting_link && (
                      <div className="py-2.5 grid sm:grid-cols-4 gap-1">
                        <dt className="text-xs font-bold text-[#64748B]">Tautan</dt>
                        <dd className="sm:col-span-3">
                          <MeetingLink link={next.meeting_link} />
                        </dd>
                      </div>
                    )}
                  </dl>
                  {next.meeting_link && (
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <MeetingLink link={next.meeting_link} primary />
                    </div>
                  )}
                </section>
              ) : (
                <section className="bg-white rounded-3xl p-6 sm:p-7 shadow-[0_8px_30px_rgba(15,23,42,0.05)] flex flex-col sm:flex-row items-center gap-5 text-center sm:text-left">
                  <IconClock className="w-14 h-14 text-[#FECACA] shrink-0" />
                  <div className="space-y-1 flex-1">
                    <p className="text-base font-extrabold text-[#0F172A]">Belum ada sesi terjadwal</p>
                    <p className="text-sm text-[#64748B]">
                      {pending.length > 0
                        ? 'Permintaanmu sedang ditinjau. Kamu akan mendapat notifikasi saat guru menetapkan jadwal.'
                        : 'Ajukan bimbingan untuk membahas hasil try out, strategi belajar, atau pilihan jurusan.'}
                    </p>
                  </div>
                </section>
              )}

              {/* Other lists in a single surface, separated by thin dividers */}
              {(otherUpcoming.length > 0 || pending.length > 0 || history.length > 0) && (
                <section className="bg-white rounded-3xl p-6 sm:p-7 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-6">
                  {otherUpcoming.length > 0 && (
                    <div className="space-y-3">
                      <h2 className="text-sm font-extrabold text-[#0F172A]">Jadwal lainnya ({otherUpcoming.length})</h2>
                      <div className="divide-y divide-[#F1F5F9]">
                        {otherUpcoming.map((m) => (
                          <RequestRow key={m.id} m={m} isNew={newIds.has(m.id)} />
                        ))}
                      </div>
                    </div>
                  )}
                  {pending.length > 0 && (
                    <div className="space-y-3">
                      <h2 className="text-sm font-extrabold text-[#0F172A]">Menunggu jadwal guru ({pending.length})</h2>
                      <div className="divide-y divide-[#F1F5F9]">
                        {pending.map((m) => (
                          <RequestRow key={m.id} m={m} isNew={false} />
                        ))}
                      </div>
                    </div>
                  )}
                  {history.length > 0 && (
                    <div className="space-y-3">
                      <h2 className="text-sm font-extrabold text-[#0F172A]">Riwayat ({history.length})</h2>
                      <div className="divide-y divide-[#F1F5F9]">
                        {history.map((m) => (
                          <RequestRow key={m.id} m={m} isNew={newIds.has(m.id)} />
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* How it works — directly on canvas */}
            <aside className="lg:col-span-4 space-y-4">
              <h2 className="text-sm font-extrabold text-[#0F172A] flex items-center gap-2">
                <IconChat className="w-4 h-4 text-[#B91C1C]" />
                Cara kerja bimbingan
              </h2>
              <ol className="space-y-4">
                {[
                  ['Ajukan permintaan', 'Pilih pendamping, usulan waktu, dan topik yang ingin dibahas.'],
                  ['Guru menetapkan jadwal', 'Guru meninjau hasil belajarmu lalu mengonfirmasi waktu dan tautan pertemuan.'],
                  ['Dapat notifikasi', 'Lonceng di atas dan menu Bimbingan menandai jadwal baru. Tinggal klik Gabung Pertemuan.'],
                ].map(([title, body], i) => (
                  <li key={title} className="flex gap-3">
                    <span className="w-7 h-7 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-xs font-extrabold inline-flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-[#0F172A]">{title}</p>
                      <p className="text-xs text-[#64748B]">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <Link href="/lms/profil-ai" className="inline-block text-xs font-bold text-[#B91C1C] hover:underline">
                Lihat analisis target &amp; karier →
              </Link>
            </aside>
          </div>
        )}
      </div>

      <MentoringRequestModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={(_, message) => {
          setModalOpen(false);
          setNotice(message);
          void refresh();
        }}
      />
    </AppShell>
  );
}
