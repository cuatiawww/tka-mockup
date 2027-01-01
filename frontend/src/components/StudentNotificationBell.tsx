'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { IconBell } from '@/components/Icons';
import type { MentoringRequestDTO } from '@/lib/payments-api';
import { mentoringNotification, mentoringStatusMeta, relativeTimeID } from '@/lib/use-student-mentoring';

interface Props {
  items: MentoringRequestDTO[];
  unreadCount: number;
  onMarkAllSeen: () => void;
  /** Where the dropdown opens: below (topbar) */
  align?: 'right' | 'left';
}

export function StudentNotificationBell({ items, unreadCount, onMarkAllSeen, align = 'right' }: Props) {
  const [open, setOpen] = useState(false);

  // Unread first, then most recently changed.
  const feed = [...items]
    .sort((a, b) => {
      if (Boolean(a.is_unread) !== Boolean(b.is_unread)) return a.is_unread ? -1 : 1;
      const ta = new Date(a.status_changed_at ?? a.created_at).getTime();
      const tb = new Date(b.status_changed_at ?? b.created_at).getTime();
      return tb - ta;
    })
    .slice(0, 6);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={unreadCount > 0 ? `Notifikasi, ${unreadCount} belum dibaca` : 'Notifikasi'}
        className="relative min-h-[42px] min-w-[42px] rounded-xl bg-[#FFF5F5] hover:bg-[#FEE2E2] text-[#B91C1C] inline-flex items-center justify-center cursor-pointer"
      >
        <IconBell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-[#B91C1C] text-white text-[11px] font-extrabold inline-flex items-center justify-center ring-2 ring-white">
            <span className="absolute inset-0 rounded-full bg-[#B91C1C] animate-ping opacity-40" aria-hidden="true" />
            <span className="relative">{unreadCount}</span>
          </span>
        )}
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            role="dialog"
            aria-label="Notifikasi"
            className={`tka-modal-panel absolute ${
              align === 'right' ? 'right-0' : 'left-0'
            } top-full mt-2 w-[min(360px,calc(100vw-2rem))] bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl z-50 overflow-hidden`}
          >
            <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[#F1F5F9]">
              <p className="text-sm font-extrabold text-[#0F172A]">Notifikasi</p>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllSeen}
                  className="text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
                >
                  Tandai sudah dibaca
                </button>
              )}
            </div>

            {feed.length === 0 ? (
              <p className="px-4 py-6 text-sm text-[#64748B] text-center">Belum ada notifikasi.</p>
            ) : (
              <ul className="max-h-[60vh] overflow-y-auto divide-y divide-[#F1F5F9]">
                {feed.map((m) => {
                  const n = mentoringNotification(m);
                  const meta = mentoringStatusMeta(m.status);
                  return (
                    <li key={m.id}>
                      <Link
                        href="/lms/bimbingan"
                        onClick={() => setOpen(false)}
                        className={`flex gap-3 px-4 py-3 hover:bg-[#FFF9F9] ${m.is_unread ? 'bg-[#FFF5F5]' : ''}`}
                      >
                        <span className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${meta.dot}`} aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] font-extrabold text-[#0F172A]">{n.title}</span>
                          <span className="block text-xs text-[#475569] line-clamp-2">{n.body}</span>
                          <span className="block text-[11px] text-[#94A3B8] mt-0.5">
                            {relativeTimeID(m.status_changed_at ?? m.created_at)}
                          </span>
                        </span>
                        {m.is_unread && (
                          <span className="self-center text-[10px] font-extrabold text-[#B91C1C] shrink-0">BARU</span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}

            <Link
              href="/lms/bimbingan"
              onClick={() => setOpen(false)}
              className="block px-4 py-3 text-center text-xs font-extrabold text-[#B91C1C] border-t border-[#F1F5F9] hover:bg-[#FFF9F9]"
            >
              Lihat semua bimbingan →
            </Link>
          </div>
        </>
      )}
    </div>
  );
}
