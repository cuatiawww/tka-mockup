'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  apiMeListMentoring,
  apiMeMarkMentoringSeen,
  loadLocalMentoring,
  saveLocalMentoring,
  type MentoringRequestDTO,
} from '@/lib/payments-api';

export const MENTORING_UPDATED_EVENT = 'gc-mentoring-updated';
const POLL_MS = 30_000;

export function mentorTypeLabel(t: MentoringRequestDTO['mentor_type']): string {
  return t === 'PSYCHOLOGIST' ? 'Psikolog Pendidikan' : 'Guru Pembimbing Akademik';
}

export function mentoringStatusMeta(status: MentoringRequestDTO['status']) {
  switch (status) {
    case 'OFFERED':
      return { label: 'Tawaran Guru', tone: 'bg-[#FEF2F2] text-[#B91C1C]', dot: 'bg-[#B91C1C]' };
    case 'CONFIRMED':
      return { label: 'Dijadwalkan', tone: 'bg-[#ECFDF5] text-[#047857]', dot: 'bg-[#059669]' };
    case 'COMPLETED':
      return { label: 'Selesai', tone: 'bg-[#EFF6FF] text-[#1D4ED8]', dot: 'bg-[#2563EB]' };
    case 'CANCELLED':
      return { label: 'Dibatalkan', tone: 'bg-[#F1F5F9] text-[#64748B]', dot: 'bg-[#94A3B8]' };
    default:
      return { label: 'Menunggu Jadwal', tone: 'bg-[#FFFBEB] text-[#B45309]', dot: 'bg-[#F59E0B]' };
  }
}

/** Short, student-friendly notification copy for a mentoring request. */
export function mentoringNotification(m: MentoringRequestDTO): { title: string; body: string } {
  const who = m.assigned_counselor_name ? ` oleh ${m.assigned_counselor_name}` : '';
  switch (m.status) {
    case 'OFFERED':
      return {
        title: 'Guru menawarkan bantuan belajar',
        body: `${m.assigned_counselor_name || 'Guru pembimbing'} menawarkan sesi: ${m.topic_note}`,
      };
    case 'CONFIRMED':
      return {
        title: 'Jadwal bimbingan sudah dikonfirmasi',
        body: `${m.confirmed_schedule ?? m.preferred_schedule}${who}`,
      };
    case 'COMPLETED':
      return {
        title: m.student_rating ? 'Sesi bimbingan selesai' : 'Sesi selesai — Beri rating & ulasan',
        body: m.student_rating
          ? `Ratingmu: ${m.student_rating}/5 bintang${who}.`
          : `Bagikan ulasan & bintang untuk sesi bersama ${m.assigned_counselor_name || 'pendampingmu'}.`,
      };
    case 'CANCELLED':
      return {
        title: 'Permintaan bimbingan dibatalkan',
        body: m.counselor_note || 'Kamu bisa mengajukan jadwal baru kapan saja.',
      };
    default:
      return { title: 'Menunggu jadwal dari guru', body: `Usulanmu: ${m.preferred_schedule}` };
  }
}

export function relativeTimeID(iso?: string | null): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60000);
  if (min < 1) return 'Baru saja';
  if (min < 60) return `${min} menit lalu`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} jam lalu`;
  const d = Math.round(hr / 24);
  if (d < 7) return `${d} hari lalu`;
  return new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Student-side mentoring feed: polls every 30s, refreshes on window focus and on the
 * `gc-mentoring-updated` event, and exposes unread count + mark-as-seen.
 */
export function useStudentMentoring(enabled = true) {
  const [items, setItems] = useState<MentoringRequestDTO[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    const res = await apiMeListMentoring();
    if (res.ok) {
      setItems(res.data);
    } else if (res.unreachable) {
      setItems(loadLocalMentoring());
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
    const onUpdated = () => void refresh();
    const onFocus = () => void refresh();
    const timer = window.setInterval(() => void refresh(), POLL_MS);
    window.addEventListener(MENTORING_UPDATED_EVENT, onUpdated);
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(MENTORING_UPDATED_EVENT, onUpdated);
      window.removeEventListener('focus', onFocus);
    };
  }, [enabled, refresh]);

  const unreadCount = useMemo(() => items.filter((m) => m.is_unread).length, [items]);

  const upcoming = useMemo(() => items.filter((m) => m.status === 'CONFIRMED'), [items]);
  const offers = useMemo(() => items.filter((m) => m.status === 'OFFERED'), [items]);
  const needsReview = useMemo(
    () => items.filter((m) => m.status === 'COMPLETED' && !m.student_rating),
    [items]
  );

  const markAllSeen = useCallback(async () => {
    if (!items.some((m) => m.is_unread)) return;
    const res = await apiMeMarkMentoringSeen();
    const seenAt = new Date().toISOString();
    const next = items.map((m) => (m.is_unread ? { ...m, is_unread: false, student_seen_at: seenAt } : m));
    setItems(next);
    if (!res.ok && res.unreachable) saveLocalMentoring(next);
    window.dispatchEvent(new Event(MENTORING_UPDATED_EVENT));
  }, [items]);

  return { items, loaded, unreadCount, upcoming, offers, needsReview, refresh, markAllSeen };
}
