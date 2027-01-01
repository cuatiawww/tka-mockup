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
  MENTORING_UPDATED_EVENT,
  relativeTimeID,
  useStudentMentoring,
} from '@/lib/use-student-mentoring';
import {
  apiMeRespondMentoringOffer,
  apiMeReviewMentoring,
  type MentoringRequestDTO,
} from '@/lib/payments-api';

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

function StarDisplay({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-0.5 text-[#D97706]" aria-label={`${rating} dari 5 bintang`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <span key={star} className={star <= rating ? 'text-[#F59E0B]' : 'text-[#CBD5E1]'}>
          ★
        </span>
      ))}
    </span>
  );
}

function ReviewForm({
  session,
  onSubmitted,
}: {
  session: MentoringRequestDTO;
  onSubmitted: (msg: string) => void;
}) {
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || review.trim().length < 5) return;
    setSubmitting(true);
    setErr(null);
    const res = await apiMeReviewMentoring(session.id, { rating, review: review.trim() });
    if (res.ok) {
      window.dispatchEvent(new Event(MENTORING_UPDATED_EVENT));
      onSubmitted(
        `Terima kasih! Ulasan ${rating} bintang untuk ${session.assigned_counselor_name || 'pendampingmu'} telah tersimpan.`
      );
    } else {
      setErr(res.detail || 'Gagal menyimpan ulasan. Coba lagi.');
    }
    setSubmitting(false);
  };

  return (
    <form onSubmit={handleSubmit} className="mt-3 pt-3 border-t border-[#F1F5F9] space-y-3">
      <div>
        <p className="text-xs font-extrabold text-[#0F172A] mb-1.5">
          Beri rating &amp; ulasan untuk sesi ini
        </p>
        <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Rating bintang bimbingan">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => setRating(star)}
              aria-label={`${star} bintang`}
              aria-pressed={rating === star}
              className={`min-h-[38px] min-w-[38px] rounded-xl text-xl leading-none cursor-pointer transition-transform hover:scale-110 ${
                star <= rating ? 'text-[#F59E0B] bg-[#FFFBEB]' : 'text-[#CBD5E1] bg-[#F8FAFC]'
              }`}
            >
              ★
            </button>
          ))}
          <span className="ml-2 text-xs font-extrabold text-[#B45309]">{rating}/5 Bintang</span>
        </div>
      </div>

      <div>
        <label htmlFor={`rev-${session.id}`} className="sr-only">
          Ulasan bimbingan
        </label>
        <textarea
          id={`rev-${session.id}`}
          rows={2}
          required
          minLength={5}
          value={review}
          onChange={(e) => setReview(e.target.value)}
          placeholder="Ceritakan apa yang paling membantu dari sesi bimbingan ini..."
          className="w-full rounded-xl border border-[#CBD5E1] px-3 py-2 text-xs sm:text-sm"
        />
      </div>

      {err && <p className="text-xs font-semibold text-[#B91C1C]">{err}</p>}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={submitting || review.trim().length < 5}
          className="min-h-[40px] px-4 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
        >
          {submitting ? 'Mengirim...' : 'Kirim Ulasan & Bintang'}
        </button>
      </div>
    </form>
  );
}

function RequestRow({
  m,
  isNew,
  onReviewed,
}: {
  m: MentoringRequestDTO;
  isNew: boolean;
  onReviewed: (msg: string) => void;
}) {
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
            <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[#B91C1C] text-white">
              Baru
            </span>
          )}
          <span className={`px-2.5 py-0.5 rounded-full text-xs font-extrabold ${meta.tone}`}>
            {meta.label}
          </span>
        </div>
      </div>
      <p className="text-xs text-[#475569]">{m.topic_note}</p>
      <p className="text-xs font-semibold text-[#334155]">
        {m.confirmed_schedule ? `Jadwal: ${m.confirmed_schedule}` : `Usulan jadwalmu: ${m.preferred_schedule}`}
      </p>
      {m.counselor_note && <p className="text-xs text-[#475569]">Catatan pendamping: {m.counselor_note}</p>}

      {m.status === 'COMPLETED' && m.student_rating ? (
        <div className="pt-2 space-y-1">
          <div className="flex items-center gap-2 text-xs">
            <StarDisplay rating={m.student_rating} />
            <span className="font-extrabold text-[#0F172A]">{m.student_rating}/5</span>
            <span className="text-[#94A3B8]">• Ulasanmu tersimpan</span>
          </div>
          {m.student_review && <p className="text-xs text-[#334155] italic">“{m.student_review}”</p>}
        </div>
      ) : m.status === 'COMPLETED' ? (
        <ReviewForm session={m} onSubmitted={onReviewed} />
      ) : null}

      <p className="text-[11px] text-[#94A3B8]">Diajukan {relativeTimeID(m.created_at)}</p>
    </div>
  );
}

export default function LMSBimbinganPage() {
  const { items, loaded, offers, refresh, markAllSeen } = useStudentMentoring(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [newIds, setNewIds] = useState<Set<string>>(new Set());
  const capturedRef = useRef(false);

  useEffect(() => {
    if (!loaded || capturedRef.current) return;
    capturedRef.current = true;
    const unread = items.filter((m) => m.is_unread).map((m) => m.id);
    if (unread.length === 0) return;
    setNewIds(new Set(unread));
    const t = window.setTimeout(() => void markAllSeen(), 1200);
    return () => window.clearTimeout(t);
  }, [loaded, items, markAllSeen]);

  const handleOfferAction = async (offer: MentoringRequestDTO, action: 'ACCEPT' | 'DECLINE') => {
    setRespondingId(offer.id);
    setNotice(null);
    const res = await apiMeRespondMentoringOffer(offer.id, { action });
    if (res.ok) {
      setNotice(
        action === 'ACCEPT'
          ? `Tawaran bimbingan dari ${offer.assigned_counselor_name || 'Guru'} diterima! Jadwalmu sudah aktif.`
          : 'Tawaran bimbingan ditandai belum diperlukan.'
      );
      window.dispatchEvent(new Event(MENTORING_UPDATED_EVENT));
      await refresh();
    } else {
      setNotice(res.detail || 'Gagal memproses tawaran bimbingan.');
    }
    setRespondingId(null);
  };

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
              <p className="text-sm text-[#64748B]">
                Jadwal konsultasi, tawaran bantuan guru, dan ulasan sesi belajarmu.
              </p>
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
              {/* Proactive Teacher Offers (OFFERED) */}
              {offers.map((offer) => (
                <section
                  key={offer.id}
                  aria-label="Tawaran bantuan dari guru"
                  className="rounded-3xl bg-gradient-to-br from-[#FFFBEB] via-white to-white border border-[#FDE68A] p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#B45309]">
                      Tawaran bantuan dari guru
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#B91C1C] text-white">
                      Perlu Konfirmasi
                    </span>
                  </div>
                  <div className="space-y-1">
                    <p className="text-lg font-black text-[#0F172A]">{offer.topic_note}</p>
                    <p className="text-sm font-semibold text-[#475569]">
                      {mentorTypeLabel(offer.mentor_type)}
                      {offer.assigned_counselor_name ? ` — ${offer.assigned_counselor_name}` : ''}
                    </p>
                    <p className="text-xs font-bold text-[#0F172A]">
                      Usulan jadwal: {offer.confirmed_schedule ?? offer.preferred_schedule}
                    </p>
                    {offer.counselor_note && (
                      <p className="text-xs text-[#475569] pt-1">“{offer.counselor_note}”</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      disabled={respondingId === offer.id}
                      onClick={() => void handleOfferAction(offer, 'ACCEPT')}
                      className="min-h-[44px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-extrabold cursor-pointer disabled:opacity-50"
                    >
                      {respondingId === offer.id ? 'Memproses...' : 'Terima Jadwal Bimbingan'}
                    </button>
                    <button
                      type="button"
                      disabled={respondingId === offer.id}
                      onClick={() => void handleOfferAction(offer, 'DECLINE')}
                      className="min-h-[44px] px-4 rounded-xl bg-white border border-[#CBD5E1] text-[#334155] text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-50"
                    >
                      Belum Perlu
                    </button>
                  </div>
                </section>
              ))}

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
              ) : offers.length === 0 ? (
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
              ) : null}

              {/* Other lists in a single surface, separated by thin dividers */}
              {(otherUpcoming.length > 0 || pending.length > 0 || history.length > 0) && (
                <section className="bg-white rounded-3xl p-6 sm:p-7 shadow-[0_8px_30px_rgba(15,23,42,0.05)] space-y-6">
                  {otherUpcoming.length > 0 && (
                    <div className="space-y-3">
                      <h2 className="text-sm font-extrabold text-[#0F172A]">Jadwal lainnya ({otherUpcoming.length})</h2>
                      <div className="divide-y divide-[#F1F5F9]">
                        {otherUpcoming.map((m) => (
                          <RequestRow
                            key={m.id}
                            m={m}
                            isNew={newIds.has(m.id)}
                            onReviewed={(msg) => {
                              setNotice(msg);
                              void refresh();
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  {pending.length > 0 && (
                    <div className="space-y-3">
                      <h2 className="text-sm font-extrabold text-[#0F172A]">Menunggu jadwal guru ({pending.length})</h2>
                      <div className="divide-y divide-[#F1F5F9]">
                        {pending.map((m) => (
                          <RequestRow
                            key={m.id}
                            m={m}
                            isNew={false}
                            onReviewed={(msg) => {
                              setNotice(msg);
                              void refresh();
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                  {history.length > 0 && (
                    <div className="space-y-3">
                      <h2 className="text-sm font-extrabold text-[#0F172A]">Riwayat &amp; Ulasan ({history.length})</h2>
                      <div className="divide-y divide-[#F1F5F9]">
                        {history.map((m) => (
                          <RequestRow
                            key={m.id}
                            m={m}
                            isNew={newIds.has(m.id)}
                            onReviewed={(msg) => {
                              setNotice(msg);
                              void refresh();
                            }}
                          />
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
                  ['Ajukan atau terima tawaran', 'Kamu bisa mengajukan sesi atau menerima tawaran bantuan langsung dari guru.'],
                  ['Guru menetapkan jadwal', 'Guru mengonfirmasi waktu dan tautan pertemuan lalu notifikasi masuk ke loncengmu.'],
                  ['Beri ulasan & bintang', 'Setelah sesi selesai, berikan rating 1–5 bintang agar mutu bimbingan terus meningkat.'],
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
