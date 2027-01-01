'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from '@/components/AppShell';
import { formatDateTimeID } from '@/lib/formatters';
import {
  apiAdminListMentoring,
  apiAdminUpdateMentoring,
  loadLocalMentoring,
  saveLocalMentoring,
  type MentoringRequestDTO,
} from '@/lib/payments-api';

function statusLabel(s: MentoringRequestDTO['status']): string {
  switch (s) {
    case 'OFFERED':
      return 'Ditawarkan Guru';
    case 'CONFIRMED':
      return 'Dijadwalkan';
    case 'COMPLETED':
      return 'Selesai';
    case 'CANCELLED':
      return 'Dibatalkan';
    default:
      return 'Menunggu Jadwal';
  }
}

function statusTone(s: MentoringRequestDTO['status']): string {
  switch (s) {
    case 'OFFERED':
      return 'bg-[#FEF2F2] text-[#B91C1C]';
    case 'CONFIRMED':
      return 'bg-[#ECFDF5] text-[#047857]';
    case 'COMPLETED':
      return 'bg-[#EFF6FF] text-[#1D4ED8]';
    case 'CANCELLED':
      return 'bg-[#F1F5F9] text-[#64748B]';
    default:
      return 'bg-[#FFFBEB] text-[#B45309]';
  }
}

export default function CMSBimbinganPage() {
  const [items, setItems] = useState<MentoringRequestDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'ALL' | MentoringRequestDTO['status']>('ALL');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // Scheduling Modal state
  const [editing, setEditing] = useState<MentoringRequestDTO | null>(null);
  const [nextStatus, setNextStatus] = useState<MentoringRequestDTO['status']>('CONFIRMED');
  const [confirmedSchedule, setConfirmedSchedule] = useState('');
  const [meetingLink, setMeetingLink] = useState('');
  const [counselorNote, setCounselorNote] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    const res = await apiAdminListMentoring();
    if (res.ok) {
      setItems(res.data);
    } else if (res.unreachable) {
      setItems(loadLocalMentoring());
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openScheduleModal = (item: MentoringRequestDTO) => {
    setEditing(item);
    setNextStatus(item.status === 'PENDING' ? 'CONFIRMED' : item.status);
    setConfirmedSchedule(item.confirmed_schedule || item.preferred_schedule || '');
    setMeetingLink(item.meeting_link || '');
    setCounselorNote(item.counselor_note || '');
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || saving) return;
    setSaving(true);
    setNotice(null);

    const payload = {
      status: nextStatus,
      confirmed_schedule: confirmedSchedule.trim() || null,
      meeting_link: meetingLink.trim() || null,
      counselor_note: counselorNote.trim() || null,
    };

    const res = await apiAdminUpdateMentoring(editing.id, payload);
    if (res.ok) {
      setItems((prev) =>
        prev.map((m) =>
          m.id === editing.id
            ? {
                ...m,
                status: nextStatus,
                confirmed_schedule: res.data.confirmed_schedule ?? payload.confirmed_schedule,
                meeting_link: res.data.meeting_link ?? payload.meeting_link,
                counselor_note: res.data.counselor_note ?? payload.counselor_note,
                assigned_counselor_name:
                  res.data.assigned_counselor_name ?? m.assigned_counselor_name,
              }
            : m
        )
      );
      setNotice(
        `Jadwal bimbingan untuk ${editing.student_name || 'siswa'} berhasil diperbarui menjadi "${statusLabel(nextStatus)}".`
      );
      setEditing(null);
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('gc-mentoring-updated'));
    } else if (res.unreachable) {
      const updated = loadLocalMentoring().map((m) =>
        m.id === editing.id
          ? {
              ...m,
              ...payload,
              assigned_counselor_name: 'Hendra Wijaya',
            }
          : m
      );
      saveLocalMentoring(updated);
      setItems(updated);
      setNotice(
        `Jadwal bimbingan untuk ${editing.student_name || 'siswa'} berhasil diperbarui menjadi "${statusLabel(nextStatus)}".`
      );
      setEditing(null);
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('gc-mentoring-updated'));
    } else {
      setNotice(res.detail);
    }
    setSaving(false);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((m) => {
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (q) {
        const hay =
          `${m.student_name || ''} ${m.student_email || ''} ${m.topic_note} ${m.target_program_label || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, query, statusFilter]);

  const counts = useMemo(
    () => ({
      pending: items.filter((i) => i.status === 'PENDING').length,
      confirmed: items.filter((i) => i.status === 'CONFIRMED').length,
      completed: items.filter((i) => i.status === 'COMPLETED').length,
      total: items.length,
    }),
    [items]
  );

  return (
    <AppShell allowedRoles={['super_admin', 'guru']}>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0F172A]">
              Konsultasi &amp; Jadwal Bimbingan
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
              Terima notifikasi permintaan bimbingan siswa, tinjau skor &amp; target kuliahnya, lalu konfirmasi jadwal sesi.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            className="min-h-[40px] px-4 py-2 rounded-full bg-white border border-[#CBD5E1] hover:border-[#0F172A] text-xs font-bold text-[#0F172A] cursor-pointer self-start sm:self-auto"
          >
            Muat Ulang
          </button>
        </div>

        {notice && (
          <div
            role="status"
            className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] px-4 py-3 text-xs sm:text-sm font-semibold text-[#047857]"
          >
            {notice}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white rounded-2xl px-5 py-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-bold text-[#B45309]">Menunggu Jadwal</p>
            <p className="text-2xl font-extrabold text-[#B45309] tabular-nums-mono mt-1">
              {counts.pending}
            </p>
          </div>
          <div className="bg-white rounded-2xl px-5 py-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-bold text-[#047857]">Sudah Dijadwalkan</p>
            <p className="text-2xl font-extrabold text-[#047857] tabular-nums-mono mt-1">
              {counts.confirmed}
            </p>
          </div>
          <div className="bg-white rounded-2xl px-5 py-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-bold text-[#1D4ED8]">Sesi Selesai</p>
            <p className="text-2xl font-extrabold text-[#1D4ED8] tabular-nums-mono mt-1">
              {counts.completed}
            </p>
          </div>
          <div className="bg-white rounded-2xl px-5 py-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)]">
            <p className="text-xs font-bold text-[#64748B]">Total Permintaan</p>
            <p className="text-2xl font-extrabold text-[#0F172A] tabular-nums-mono mt-1">
              {counts.total}
            </p>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="bg-white rounded-2xl p-4 shadow-[0_6px_20px_rgba(15,23,42,0.04)] flex flex-col sm:flex-row gap-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama siswa, topik diskusi, atau target prodi..."
            className="flex-1 min-h-[42px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC] focus:bg-white focus:border-[#B91C1C]"
          />
          <select
            aria-label="Filter status bimbingan"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | MentoringRequestDTO['status'])
            }
            className="sm:w-52 min-h-[42px] px-3 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-[#F8FAFC]"
          >
            <option value="ALL">Semua Status</option>
            <option value="PENDING">Menunggu Jadwal</option>
            <option value="CONFIRMED">Dijadwalkan</option>
            <option value="COMPLETED">Selesai</option>
            <option value="CANCELLED">Dibatalkan</option>
          </select>
        </div>

        {loading ? (
          <div className="bg-white rounded-3xl p-10 text-center text-sm text-[#64748B] shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            Memuat daftar permintaan konsultasi siswa...
          </div>
        ) : filtered.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 text-center space-y-2 shadow-[0_8px_30px_rgba(15,23,42,0.05)]">
            <p className="text-base font-extrabold text-[#0F172A]">
              Belum ada permintaan bimbingan pada filter ini.
            </p>
            <p className="text-xs text-[#64748B]">
              Permintaan konsultasi baru dari siswa akan otomatis muncul di halaman ini beserta notifikasi di menu atas.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs uppercase tracking-wider text-[#475569]">
                  <th className="py-4 px-5 font-extrabold">Siswa &amp; Target</th>
                  <th className="py-4 px-4 font-extrabold">Pendamping &amp; Topik</th>
                  <th className="py-4 px-4 font-extrabold">Jadwal</th>
                  <th className="py-4 px-4 font-extrabold">Status</th>
                  <th className="py-4 px-5 font-extrabold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-4 px-5 align-top">
                      <p className="font-extrabold text-[#0F172A]">{m.student_name || 'Siswa'}</p>
                      {m.student_email && (
                        <p className="text-xs text-[#64748B]">{m.student_email}</p>
                      )}
                      <p className="text-[11px] font-semibold text-[#334155] mt-1">
                        Target: {m.target_program_label || 'Eksplorasi'}
                        {m.latest_score !== null && m.latest_score !== undefined
                          ? ` • Skor TO: ${Math.round(m.latest_score)}`
                          : ''}
                      </p>
                    </td>
                    <td className="py-4 px-4 align-top max-w-xs">
                      <span className="inline-flex px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155] text-[11px] font-bold">
                        {m.mentor_type === 'PSYCHOLOGIST'
                          ? 'Psikolog Pendidikan'
                          : 'Guru Pembimbing'}
                      </span>
                      <p className="text-xs text-[#334155] mt-1.5 leading-relaxed">{m.topic_note}</p>
                      <p className="text-[11px] text-[#94A3B8] mt-1">
                        Diajukan: {formatDateTimeID(m.created_at)}
                      </p>
                    </td>
                    <td className="py-4 px-4 align-top">
                      <p className="text-xs font-bold text-[#0F172A]">
                        {m.confirmed_schedule || m.preferred_schedule}
                      </p>
                      <p className="text-[11px] text-[#64748B]">
                        {m.confirmed_schedule ? 'Jadwal terkonfirmasi' : 'Usulan siswa'}
                      </p>
                      {m.meeting_link && (
                        <p className="text-[11px] text-[#0F766E] font-semibold mt-1 truncate max-w-[200px]">
                          {m.meeting_link}
                        </p>
                      )}
                    </td>
                    <td className="py-4 px-4 align-top whitespace-nowrap space-y-1.5">
                      <span
                        className={`inline-block px-2.5 py-1 rounded-full text-xs font-extrabold ${statusTone(
                          m.status
                        )}`}
                      >
                        {statusLabel(m.status)}
                      </span>
                      {m.initiated_by === 'TEACHER' && (
                        <p className="text-[11px] font-semibold text-[#B45309]">Inisiatif Guru</p>
                      )}
                      {m.status === 'COMPLETED' && m.student_rating && (
                        <p className="text-xs font-extrabold text-[#D97706]">
                          {'★'.repeat(m.student_rating)}{' '}
                          <span className="text-[#0F172A]">{m.student_rating}/5</span>
                        </p>
                      )}
                      {m.status === 'COMPLETED' && m.student_review && (
                        <p className="text-[11px] text-[#475569] max-w-[180px] whitespace-normal line-clamp-2 italic">
                          “{m.student_review}”
                        </p>
                      )}
                    </td>
                    <td className="py-4 px-5 align-top text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openScheduleModal(m)}
                        className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#FEF2F2] hover:bg-[#B91C1C] text-[#B91C1C] hover:text-white border border-[#FECACA] text-xs font-bold cursor-pointer transition-colors"
                      >
                        {m.status === 'PENDING' ? 'Atur Jadwal →' : 'Kelola Sesi'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Scheduling & Confirmation Modal */}
        {editing && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <div
              className="fixed inset-0 bg-[#0F172A]/50"
              onClick={() => setEditing(null)}
              aria-hidden="true"
            />
            <form
              onSubmit={handleSaveSchedule}
              role="dialog"
              aria-modal="true"
              aria-label="Atur jadwal bimbingan"
              className="relative z-10 w-full max-w-lg bg-white rounded-3xl shadow-2xl p-6 sm:p-7 space-y-4"
            >
              <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#E2E8F0]">
                <div>
                  <h2 className="text-lg font-extrabold text-[#0F172A]">
                    Jadwalkan Bimbingan — {editing.student_name || 'Siswa'}
                  </h2>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Target: {editing.target_program_label || 'Eksplorasi'} • Usulan:{' '}
                    {editing.preferred_schedule}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="min-h-[34px] min-w-[34px] rounded-xl bg-[#F1F5F9] text-[#475569] font-bold cursor-pointer"
                >
                  ×
                </button>
              </div>

              <div className="rounded-2xl bg-[#F8FAFC] px-4 py-3 text-xs text-[#334155]">
                <span className="font-extrabold text-[#0F172A]">Topik siswa: </span>
                {editing.topic_note}
              </div>

              <div className="space-y-3 text-sm">
                <div>
                  <label htmlFor="sch-status" className="block text-xs font-bold text-[#334155] mb-1">
                    Status Permintaan
                  </label>
                  <select
                    id="sch-status"
                    value={nextStatus}
                    onChange={(e) =>
                      setNextStatus(e.target.value as MentoringRequestDTO['status'])
                    }
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm bg-white"
                  >
                    <option value="CONFIRMED">Dijadwalkan / Dikonfirmasi</option>
                    <option value="COMPLETED">Sesi Selesai</option>
                    <option value="PENDING">Menunggu Jadwal</option>
                    <option value="CANCELLED">Dibatalkan</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="sch-time" className="block text-xs font-bold text-[#334155] mb-1">
                    Jadwal Sesi Terkonfirmasi
                  </label>
                  <input
                    id="sch-time"
                    type="text"
                    required={nextStatus === 'CONFIRMED'}
                    value={confirmedSchedule}
                    onChange={(e) => setConfirmedSchedule(e.target.value)}
                    placeholder="Contoh: Sabtu, 04 Jan 2027 • 10:00 WIB"
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="sch-link" className="block text-xs font-bold text-[#334155] mb-1">
                    Link Pertemuan Online / Lokasi Ruang (Opsional)
                  </label>
                  <input
                    id="sch-link"
                    type="text"
                    value={meetingLink}
                    onChange={(e) => setMeetingLink(e.target.value)}
                    placeholder="Contoh: https://meet.google.com/abc-defg-hij atau Ruang BK"
                    className="w-full min-h-[42px] rounded-xl border border-[#CBD5E1] px-3 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="sch-note" className="block text-xs font-bold text-[#334155] mb-1">
                    Catatan / Agenda Persiapan untuk Siswa
                  </label>
                  <textarea
                    id="sch-note"
                    rows={3}
                    value={counselorNote}
                    onChange={(e) => setCounselorNote(e.target.value)}
                    placeholder="Contoh: Siapkan catatan soal Matematika yang masih ragu untuk kita bahas bersama."
                    className="w-full rounded-xl border border-[#CBD5E1] p-3 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#F1F5F9] text-xs font-bold text-[#334155] cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] px-5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan & Konfirmasi Jadwal'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppShell>
  );
}
