'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTKA } from '@/components/TKAProvider';
import {
  IconBook,
  IconChart,
  IconClipboard,
  IconClose,
  IconLogout,
  IconMenu,
  IconPanelLeft,
  IconPanelRight,
  IconPlus,
  IconRefresh,
  IconTarget,
  IconUsers,
} from '@/components/Icons';
import {
  formatDateTimeID,
  getInitials,
  labelJenjang,
  labelRole,
  tkaCategoryTone,
} from '@/lib/formatters';
import type { UserRole } from '@/types/tka';

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
}

interface AppShellProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
  hideRightPanel?: boolean;
}

interface LayoutPrefs {
  leftCollapsed: boolean;
  rightOpen: boolean;
}

const PREFS_KEY = 'tka_mockup_layout_prefs_v1';
const DEFAULT_PREFS: LayoutPrefs = { leftCollapsed: false, rightOpen: true };
let prefsCache: LayoutPrefs | null = null;
const prefListeners = new Set<() => void>();

function getServerPrefs(): LayoutPrefs {
  return DEFAULT_PREFS;
}

function getClientPrefs(): LayoutPrefs {
  if (!prefsCache) {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(PREFS_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LayoutPrefs>;
        prefsCache = {
          leftCollapsed: Boolean(parsed.leftCollapsed),
          rightOpen: parsed.rightOpen !== undefined ? Boolean(parsed.rightOpen) : true,
        };
      } else {
        prefsCache = DEFAULT_PREFS;
      }
    } catch {
      prefsCache = DEFAULT_PREFS;
    }
  }
  return prefsCache;
}

function subscribePrefs(cb: () => void): () => void {
  prefListeners.add(cb);
  return () => {
    prefListeners.delete(cb);
  };
}

function setLayoutPrefs(patch: Partial<LayoutPrefs>) {
  const next = { ...getClientPrefs(), ...patch };
  prefsCache = next;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota issues in demo mode
  }
  prefListeners.forEach((fn) => fn());
}

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
  return (
    <span
      className={`${dim} rounded-xl bg-[#1D4ED8] text-white inline-flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(29,78,216,0.28)]`}
      aria-hidden="true"
    >
      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none">
        <path
          d="M4 7.5 12 4l8 3.5-8 3.5L4 7.5Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M6.5 9.5v5.2c0 1.4 2.5 2.8 5.5 2.8s5.5-1.4 5.5-2.8V9.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

export function AppShell({ allowedRoles, children, hideRightPanel = false }: AppShellProps) {
  const { ready, currentUser, store, loginAsDemoUser, logout, resetDemoData, getStudentProfile } =
    useTKA();
  const pathname = usePathname();
  const router = useRouter();

  const layoutPrefs = useSyncExternalStore(subscribePrefs, getClientPrefs, getServerPrefs);
  const { leftCollapsed, rightOpen } = layoutPrefs;

  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [overlayRightOpen, setOverlayRightOpen] = useState(false);
  const [demoSwitchOpen, setDemoSwitchOpen] = useState(false);
  const [toolsExpanded, setToolsExpanded] = useState(true);
  const [panelQuery, setPanelQuery] = useState('');
  const [resetNotice, setResetNotice] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!currentUser) {
      router.replace('/login');
      return;
    }
    if (!allowedRoles.includes(currentUser.role)) {
      router.replace(currentUser.role === 'murid' ? '/lms' : '/cms');
    }
  }, [allowedRoles, currentUser, ready, router]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileLeftOpen(false);
        setOverlayRightOpen(false);
        setDemoSwitchOpen(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setLayoutPrefs({ leftCollapsed: !getClientPrefs().leftCollapsed });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const userNameMap = useMemo(
    () => new Map(store.users.map((u) => [u.id, u.name])),
    [store.users]
  );

  const studentProfile = useMemo(() => {
    if (!currentUser || currentUser.role !== 'murid') return null;
    return getStudentProfile(currentUser.id);
  }, [currentUser, getStudentProfile]);

  const rightPanelAttempts = useMemo(() => {
    if (!currentUser) return [];
    const base =
      currentUser.role === 'murid'
        ? store.attempts.filter((a) => a.userId === currentUser.id)
        : store.attempts;
    const sorted = [...base].sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
    const q = panelQuery.trim().toLowerCase();
    if (!q) return sorted.slice(0, 8);
    return sorted
      .filter((a) => {
        const stuName = (userNameMap.get(a.userId) ?? '').toLowerCase();
        return a.examTitle.toLowerCase().includes(q) || stuName.includes(q);
      })
      .slice(0, 8);
  }, [currentUser, panelQuery, store.attempts, userNameMap]);

  if (!ready || !currentUser || !allowedRoles.includes(currentUser.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FB] px-4">
        <div className="tka-card px-6 py-4 text-sm text-[#475569]">
          Memuat ruang kerja TKA Mockup...
        </div>
      </div>
    );
  }

  const isMurid = currentUser.role === 'murid';
  const myAttemptsCount = store.attempts.filter((a) => a.userId === currentUser.id).length;
  const publishedCount = store.exams.filter((e) => e.status === 'published' && !e.isAdaptive).length;

  const primaryNav: NavItem[] = isMurid
    ? [
        { href: '/lms', label: 'Beranda Ujian', icon: <IconClipboard className="w-4 h-4" />, badge: publishedCount },
        { href: '/lms/profil-ai', label: 'Profil AI & Adaptif', icon: <IconTarget className="w-4 h-4" /> },
        { href: '/lms/riwayat', label: 'Riwayat Hasil', icon: <IconChart className="w-4 h-4" />, badge: myAttemptsCount || undefined },
      ]
    : [
        { href: '/cms', label: 'Ringkasan CMS', icon: <IconChart className="w-4 h-4" /> },
        { href: '/cms/bank-soal', label: 'Bank Soal', icon: <IconBook className="w-4 h-4" />, badge: store.questions.length },
        { href: '/cms/paket-ujian', label: 'Paket Ujian', icon: <IconClipboard className="w-4 h-4" />, badge: publishedCount },
        { href: '/cms/siswa', label: 'Analitik Siswa', icon: <IconTarget className="w-4 h-4" /> },
        ...(currentUser.role === 'super_admin'
          ? [
              {
                href: '/cms/pengguna',
                label: 'Pengguna',
                icon: <IconUsers className="w-4 h-4" />,
                badge: store.users.length,
              },
            ]
          : []),
      ];

  const toolShortcuts: NavItem[] = isMurid
    ? [
        { href: '/lms/profil-ai', label: 'Peta Kelemahan AI', icon: <IconTarget className="w-4 h-4" /> },
        { href: '/lms/riwayat', label: 'Arsip Pembahasan', icon: <IconBook className="w-4 h-4" /> },
      ]
    : [
        { href: '/cms/bank-soal?new=1', label: 'Input Soal Baru', icon: <IconPlus className="w-4 h-4" /> },
        { href: '/cms/paket-ujian?new=1', label: 'Susun Paket Baru', icon: <IconClipboard className="w-4 h-4" /> },
      ];

  const demoUsers = store.users.filter((u) => u.isDemoSeed && u.active);

  const handleDemoSwitch = (userId: string) => {
    const nextUser = loginAsDemoUser(userId);
    setDemoSwitchOpen(false);
    setMobileLeftOpen(false);
    if (nextUser) {
      router.push(nextUser.role === 'murid' ? '/lms' : '/cms');
    }
  };

  const handleReset = () => {
    resetDemoData();
    setResetNotice(true);
    setDemoSwitchOpen(false);
    setMobileLeftOpen(false);
    setTimeout(() => setResetNotice(false), 3000);
  };

  const isNavActive = (href: string) => {
    const cleanHref = href.split('?')[0];
    if (cleanHref === '/cms' || cleanHref === '/lms') {
      return pathname === cleanHref;
    }
    return pathname.startsWith(cleanHref);
  };

  const activeNavLabel =
    primaryNav.find((n) => isNavActive(n.href))?.label ??
    (pathname.startsWith('/lms/hasil') ? 'Hasil & Pembahasan' : isMurid ? 'Portal LMS' : 'Ruang CMS');

  const showDesktopRight = !hideRightPanel && rightOpen;

  const renderRightPanelBody = (onCloseClick: () => void) => (
    <div className="flex flex-col justify-between gap-4 h-full">
      <div className="flex flex-col min-h-0 flex-1 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-[15px] font-extrabold text-[#0F172A] truncate">
              {isMurid ? 'Riwayat & Progres' : 'Aktivitas Siswa'}
            </h2>
            <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#EFF6FF] text-[#1D4ED8] tabular-nums-mono shrink-0">
              {rightPanelAttempts.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseClick}
            title="Sembunyikan panel kanan"
            aria-label="Sembunyikan panel kanan"
            className="tka-btn min-h-[38px] min-w-[38px] rounded-full hover:bg-[#F4F7FB] inline-flex items-center justify-center text-[#475569] hover:text-[#0F172A] cursor-pointer shrink-0"
          >
            <IconClose className="w-4 h-4" />
          </button>
        </div>

        {rightPanelAttempts.length > 0 && (
          <div>
            <label htmlFor="panel-search" className="sr-only">
              Cari riwayat ujian
            </label>
            <input
              id="panel-search"
              type="search"
              value={panelQuery}
              onChange={(e) => setPanelQuery(e.target.value)}
              placeholder={isMurid ? 'Cari paket atau latihan...' : 'Cari nama murid atau ujian...'}
              className="w-full min-h-[42px] px-3.5 py-2 text-xs rounded-xl bg-[#F4F7FB] border border-[#E2E8F0] focus:border-[#1D4ED8] focus:bg-white text-[#0F172A] placeholder:text-[#64748B]"
            />
          </div>
        )}

        {/* Live AI Readiness Card for Murid with profile */}
        {isMurid && studentProfile && (
          <div className="tka-ambient-banner rounded-2xl p-4 border border-[#BFDBFE] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#1D4ED8]">Skor Kesiapan AI</span>
              <span className="text-base font-extrabold text-[#0F172A] tabular-nums-mono">
                {studentProfile.overallScore}/100
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white/80 overflow-hidden">
              <div
                className="h-full rounded-full bg-[#1D4ED8] transition-[width] duration-500"
                style={{ width: `${Math.max(6, studentProfile.overallScore)}%` }}
              />
            </div>
            {studentProfile.weakestSubtopics[0] && (
              <p className="text-[11px] text-[#475569] leading-snug pt-0.5">
                Prioritas latihan:{' '}
                <strong className="text-[#C2410C]">
                  {studentProfile.weakestSubtopics[0].subtopic}
                </strong>{' '}
                ({studentProfile.weakestSubtopics[0].masteryIndex}%)
              </p>
            )}
          </div>
        )}

        {/* Activity Feed OR Helpful Guided Onboarding for New Student (never a blank void!) */}
        <div className="flex-1 overflow-y-auto tka-scroll space-y-2.5 pr-1">
          {rightPanelAttempts.length === 0 ? (
            isMurid ? (
              <div className="space-y-3">
                <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-4 space-y-1.5">
                  <p className="text-xs font-extrabold text-[#1D4ED8]">Panduan Alur TKA Anda</p>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    Ikuti 3 langkah ringkas ini agar AI dapat memetakan materi yang perlu diperkuat.
                  </p>
                </div>

                <ol className="space-y-2.5 text-xs">
                  <li className="rounded-2xl bg-[#F4F7FB] border border-[#E2E8F0] p-3.5 flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#1D4ED8] text-white font-bold inline-flex items-center justify-center shrink-0 tabular-nums-mono">
                      1
                    </span>
                    <div>
                      <p className="font-bold text-[#0F172A]">Pilih Paket Tryout TKA</p>
                      <p className="text-[#475569] mt-0.5">
                        Mulai dari paket diagnostik di area utama.
                      </p>
                    </div>
                  </li>
                  <li className="rounded-2xl bg-[#F4F7FB] border border-[#E2E8F0] p-3.5 flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#0F766E] text-white font-bold inline-flex items-center justify-center shrink-0 tabular-nums-mono">
                      2
                    </span>
                    <div>
                      <p className="font-bold text-[#0F172A]">Selesaikan Simulasi CBT</p>
                      <p className="text-[#475569] mt-0.5">
                        Jawab soal PG Tunggal, PGK Multi-Jawaban, dan Benar/Salah.
                      </p>
                    </div>
                  </li>
                  <li className="rounded-2xl bg-[#FFF7ED] border border-[#FED7AA] p-3.5 flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#C2410C] text-white font-bold inline-flex items-center justify-center shrink-0 tabular-nums-mono">
                      3
                    </span>
                    <div>
                      <p className="font-bold text-[#0F172A]">Terima Latihan Adaptif AI</p>
                      <p className="text-[#475569] mt-0.5">
                        AI menyajikan lebih banyak soal pada subtopik yang masih lemah.
                      </p>
                    </div>
                  </li>
                </ol>
              </div>
            ) : (
              <div className="rounded-2xl bg-[#F4F7FB] border border-[#E2E8F0] p-4 text-xs text-[#475569] leading-relaxed">
                Belum ada hasil ujian murid yang cocok dengan pencarian.
              </div>
            )
          ) : (
            rightPanelAttempts.map((att) => {
              const href = isMurid ? `/lms/hasil/${att.id}` : '/cms/siswa';
              return (
                <Link
                  key={att.id}
                  href={href}
                  onClick={() => setOverlayRightOpen(false)}
                  className="block rounded-2xl border border-[#E2E8F0] hover:border-[#93C5FD] bg-[#F8FAFC] hover:bg-[#EFF6FF]/40 p-3.5 transition-all space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-bold text-[#0F172A] leading-snug line-clamp-2">
                      {att.examTitle}
                    </p>
                    <span className="text-xs font-extrabold tabular-nums-mono text-[#1D4ED8] shrink-0">
                      {att.evaluation.weightedScorePct}
                    </span>
                  </div>
                  {!isMurid && (
                    <p className="text-[11px] font-semibold text-[#475569] truncate">
                      {userNameMap.get(att.userId) ?? att.userId}
                    </p>
                  )}
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-bold ${tkaCategoryTone(
                        att.evaluation.tkaCategory
                      )}`}
                    >
                      {att.evaluation.tkaCategory}
                    </span>
                    <span className="text-[10px] text-[#475569] tabular-nums-mono">
                      {formatDateTimeID(att.submittedAt)}
                    </span>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </div>

      <Link
        href={isMurid ? '/lms/profil-ai' : '/cms/bank-soal?new=1'}
        onClick={() => setOverlayRightOpen(false)}
        className={`tka-btn w-full min-h-[46px] rounded-full text-white text-xs font-bold px-4 py-3 inline-flex items-center justify-center gap-2 shrink-0 ${
          isMurid
            ? 'bg-[#C2410C] hover:bg-[#9A3412]'
            : 'bg-[#1D4ED8] hover:bg-[#1E40AF]'
        }`}
      >
        <span>{isMurid ? 'Buka Profil AI & Latihan' : 'Input Soal Baru ke Bank'}</span>
      </Link>
    </div>
  );

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden w-full flex flex-col lg:flex-row bg-[#F4F7FB] text-[#0F172A]">
      {/* Mobile & Tablet Top Bar (< lg) */}
      <header className="lg:hidden sticky top-0 z-30 bg-white border-b border-[#E2E8F0] px-4 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileLeftOpen(true)}
            aria-label="Buka menu navigasi"
            className="tka-btn min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-bold text-[#1D4ED8] cursor-pointer shrink-0"
          >
            <IconMenu className="w-4 h-4" />
            <span>Menu</span>
          </button>
          <Link href={isMurid ? '/lms' : '/cms'} className="flex items-center gap-2 min-w-0">
            <BrandMark size="sm" />
            <span className="font-extrabold text-sm tracking-tight text-[#0F172A] truncate">
              TKA Mockup
            </span>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setOverlayRightOpen(true)}
          aria-label={isMurid ? 'Buka panel riwayat ujian' : 'Buka panel aktivitas siswa'}
          className="tka-btn min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[#CBD5E1] bg-white text-xs font-bold text-[#0F172A] cursor-pointer shrink-0"
        >
          <IconPanelRight className="w-4 h-4 text-[#1D4ED8]" />
          <span className="hidden sm:inline">{isMurid ? 'Progres' : 'Aktivitas'}</span>
          <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-[#1D4ED8] text-white tabular-nums-mono">
            {rightPanelAttempts.length}
          </span>
        </button>
      </header>

      {/* Mobile / Tablet Slide-Over Left Drawer (< lg) */}
      {mobileLeftOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setMobileLeftOpen(false)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Menu navigasi"
            className="tka-drawer-left relative z-10 w-[290px] max-w-[85vw] h-full bg-white border-r border-[#E2E8F0] p-4 flex flex-col justify-between overflow-y-auto tka-scroll"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <Link
                  href={isMurid ? '/lms' : '/cms'}
                  onClick={() => setMobileLeftOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <BrandMark />
                  <span className="font-extrabold text-sm text-[#0F172A]">TKA MOCKUP</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileLeftOpen(false)}
                  aria-label="Tutup menu"
                  className="min-h-[44px] min-w-[44px] rounded-full hover:bg-[#F4F7FB] inline-flex items-center justify-center text-[#475569]"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>

              <nav aria-label="Navigasi seluler" className="space-y-1">
                {primaryNav.map((item) => {
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileLeftOpen(false)}
                      className={`min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-colors ${
                        active
                          ? 'bg-[#EFF6FF] text-[#1D4ED8] font-bold border border-[#BFDBFE]'
                          : 'text-[#475569] font-medium hover:bg-[#F4F7FB]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {item.icon}
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span
                          className={`px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums-mono ${
                            active ? 'bg-[#1D4ED8] text-white' : 'bg-[#EDF2F9] text-[#0F172A]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>

              <div className="pt-3 border-t border-[#E2E8F0] space-y-2">
                <p className="text-xs font-bold text-[#475569] px-1">Ganti Peran Demo Cepat</p>
                <div className="space-y-1.5">
                  {demoUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleDemoSwitch(u.id)}
                      className={`w-full min-h-[44px] text-left px-3 py-2 rounded-xl text-xs border cursor-pointer ${
                        u.id === currentUser.id
                          ? 'bg-[#1D4ED8] text-white border-[#1D4ED8]'
                          : 'bg-[#F8FAFC] text-[#0F172A] border-[#E2E8F0]'
                      }`}
                    >
                      <p className="font-bold truncate">{u.name.replace(/\(.*?\)/g, '').trim()}</p>
                      <p className={u.id === currentUser.id ? 'text-[#DBEAFE]' : 'text-[#475569]'}>
                        {labelRole(u.role)}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-[#E2E8F0] flex gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold bg-[#FFF7ED] text-[#C2410C] border border-[#FED7AA]"
              >
                <IconRefresh className="w-3.5 h-3.5" />
                <span>Reset JSON</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  setMobileLeftOpen(false);
                  router.push('/login');
                }}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold bg-[#F4F7FB] border border-[#CBD5E1] text-[#0F172A]"
              >
                <IconLogout className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Collapsible Left Sidebar (White crisp rail with Royal Blue accents) */}
      <aside
        className={`hidden lg:flex lg:flex-col shrink-0 bg-white border-r border-[#E2E8F0] h-screen py-4 justify-between transition-[width,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          leftCollapsed ? 'w-[78px] px-2.5' : 'w-[258px] px-4'
        }`}
      >
        <div className="space-y-5 overflow-y-auto tka-scroll">
          {/* Brand + Single Clean Collapse Button */}
          <div
            className={`flex items-center pt-0.5 ${
              leftCollapsed ? 'flex-col gap-2.5 justify-center' : 'justify-between px-1 gap-2'
            }`}
          >
            <Link
              href={isMurid ? '/lms' : '/cms'}
              title="TKA Mockup"
              className="flex items-center gap-2.5 min-w-0"
            >
              <BrandMark />
              {!leftCollapsed && (
                <div className="leading-tight min-w-0">
                  <p className="font-extrabold text-[15px] tracking-tight text-[#0F172A] truncate">
                    TKA Mockup
                  </p>
                  <p className="text-[11px] font-semibold text-[#1D4ED8] truncate">
                    {isMurid ? 'Portal LMS Murid' : 'Ruang Kerja CMS'}
                  </p>
                </div>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setLayoutPrefs({ leftCollapsed: !leftCollapsed })}
              title={leftCollapsed ? 'Buka sidebar (Ctrl+B)' : 'Perkecil sidebar (Ctrl+B)'}
              aria-label={leftCollapsed ? 'Buka sidebar navigasi' : 'Perkecil sidebar navigasi'}
              aria-expanded={!leftCollapsed}
              className="tka-btn min-h-[38px] min-w-[38px] rounded-xl hover:bg-[#EFF6FF] inline-flex items-center justify-center text-[#475569] hover:text-[#1D4ED8] cursor-pointer shrink-0"
            >
              <IconPanelLeft className="w-4 h-4" />
            </button>
          </div>

          {/* Primary Navigation */}
          <nav aria-label="Navigasi utama" className="space-y-1.5">
            {primaryNav.map((item) => {
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={leftCollapsed ? item.label : undefined}
                  aria-label={leftCollapsed ? item.label : undefined}
                  className={`min-h-[44px] flex items-center rounded-xl text-[13.5px] transition-all duration-200 relative ${
                    leftCollapsed ? 'justify-center px-0' : 'justify-between px-3.5 py-2.5'
                  } ${
                    active
                      ? 'bg-[#EFF6FF] text-[#1D4ED8] font-bold border border-[#BFDBFE]'
                      : 'text-[#475569] font-semibold hover:bg-[#F4F7FB] hover:text-[#0F172A]'
                  }`}
                >
                  <span className={`flex items-center ${leftCollapsed ? 'justify-center' : 'gap-3 min-w-0'}`}>
                    <span className={active ? 'text-[#1D4ED8]' : 'text-[#64748B]'}>{item.icon}</span>
                    {!leftCollapsed && <span className="truncate">{item.label}</span>}
                  </span>

                  {!leftCollapsed && item.badge !== undefined && (
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums-mono ${
                        active ? 'bg-[#1D4ED8] text-white' : 'bg-[#EDF2F9] text-[#0F172A]'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}

                  {leftCollapsed && item.badge !== undefined && (
                    <span className="absolute top-1 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#1D4ED8] text-white text-[9px] font-bold inline-flex items-center justify-center tabular-nums-mono">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Secondary Collapsible Tool Group */}
          {!leftCollapsed ? (
            <div className="pt-4 border-t border-[#E2E8F0] space-y-1.5">
              <button
                type="button"
                onClick={() => setToolsExpanded((v) => !v)}
                aria-expanded={toolsExpanded}
                className="w-full px-3 py-1.5 flex items-center justify-between text-xs font-bold text-[#475569] hover:text-[#0F172A] cursor-pointer rounded-lg hover:bg-[#F4F7FB] transition-colors"
              >
                <span>{isMurid ? 'Pintasan Diagnostik AI' : 'Aksi Cepat CMS'}</span>
                <svg
                  className={`w-3.5 h-3.5 transition-transform duration-200 ${
                    toolsExpanded ? 'rotate-180' : 'rotate-0'
                  }`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  aria-hidden="true"
                >
                  <path d="M6 9l6 6 6-6" />
                </svg>
              </button>

              <div
                className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${
                  toolsExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                }`}
              >
                <div className="overflow-hidden space-y-1">
                  {toolShortcuts.map((item) => (
                    <Link
                      key={item.label}
                      href={item.href}
                      className="min-h-[40px] flex items-center gap-3 px-3.5 py-2 rounded-xl text-[13px] font-medium text-[#475569] hover:bg-[#FFF7ED] hover:text-[#C2410C] transition-colors"
                    >
                      <span className="text-[#C2410C]">{item.icon}</span>
                      <span className="truncate">{item.label}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="pt-3 border-t border-[#E2E8F0] space-y-1">
              {toolShortcuts.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  title={item.label}
                  aria-label={item.label}
                  className="min-h-[42px] flex items-center justify-center rounded-xl text-[#C2410C] hover:bg-[#FFF7ED] transition-colors"
                >
                  {item.icon}
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Pinned Profile & Demo Switcher Card */}
        <div className="relative pt-3">
          {demoSwitchOpen && (
            <div
              role="menu"
              className={`tka-modal-panel absolute bottom-full mb-2 w-64 bg-white border border-[#E2E8F0] rounded-2xl shadow-[0_14px_36px_rgba(15,23,42,0.14)] p-2.5 z-50 space-y-1.5 ${
                leftCollapsed ? 'left-0' : 'left-0 right-0 w-auto'
              }`}
            >
              <div className="px-2 py-1 border-b border-[#E2E8F0]">
                <p className="text-xs font-bold text-[#0F172A]">Ganti Peran Demo</p>
                <p className="text-[11px] text-[#475569]">Pindah akun presentasi 1 klik</p>
              </div>
              <div className="space-y-1">
                {demoUsers.map((u) => {
                  const isCurrent = u.id === currentUser.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleDemoSwitch(u.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                        isCurrent
                          ? 'bg-[#1D4ED8] text-white'
                          : 'hover:bg-[#EFF6FF] text-[#0F172A]'
                      }`}
                    >
                      <div className="font-bold truncate">{u.name.replace(/\(.*?\)/g, '').trim()}</div>
                      <div className={`text-[11px] ${isCurrent ? 'text-[#DBEAFE]' : 'text-[#475569]'}`}>
                        {labelRole(u.role)}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="pt-1.5 border-t border-[#E2E8F0] flex gap-1.5">
                <button
                  type="button"
                  onClick={handleReset}
                  className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-bold text-[#C2410C] bg-[#FFF7ED] hover:bg-[#FFEDD5] cursor-pointer"
                >
                  <IconRefresh className="w-3.5 h-3.5" />
                  <span>Reset JSON</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    router.push('/login');
                  }}
                  className="min-h-[38px] inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-[#0F172A] bg-[#F4F7FB] hover:bg-[#E2E8F0] cursor-pointer"
                >
                  <IconLogout className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          )}

          {leftCollapsed ? (
            <button
              type="button"
              onClick={() => setDemoSwitchOpen((v) => !v)}
              title={`${currentUser.name} - Klik untuk Ganti Peran Demo`}
              aria-label="Menu akun dan ganti peran demo"
              aria-expanded={demoSwitchOpen}
              className="tka-btn w-full min-h-[48px] rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] flex items-center justify-center cursor-pointer"
            >
              <span className="w-9 h-9 rounded-full bg-[#1D4ED8] text-white font-extrabold text-xs inline-flex items-center justify-center">
                {getInitials(currentUser.name)}
              </span>
            </button>
          ) : (
            <div className="rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] p-3.5 space-y-3">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-full bg-[#1D4ED8] text-white font-extrabold text-xs inline-flex items-center justify-center shrink-0">
                  {getInitials(currentUser.name)}
                </span>
                <div className="min-w-0 leading-tight">
                  <p className="text-xs font-bold text-[#0F172A] truncate">
                    {currentUser.name.replace(/\(.*?\)/g, '').trim()}
                  </p>
                  <p className="text-[11px] text-[#475569] truncate">
                    {labelRole(currentUser.role)}
                    {currentUser.jenjang ? ` | ${labelJenjang(currentUser.jenjang)}` : ''}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDemoSwitchOpen((v) => !v)}
                aria-expanded={demoSwitchOpen}
                className="tka-btn w-full min-h-[40px] rounded-full bg-[#1D4ED8] hover:bg-[#1E40AF] text-white text-xs font-bold px-3 py-2 flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Ganti Peran Demo</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Center Full-Width Independently Scrollable Workspace */}
      <div className="flex-1 min-w-0 lg:h-screen flex flex-col overflow-hidden">
        {/* Clean Non-Redundant Desktop Top Bar */}
        <div className="hidden lg:flex shrink-0 h-14 px-6 xl:px-8 border-b border-[#E2E8F0] bg-white/90 items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0 text-xs">
            <span className="font-semibold text-[#475569]">
              {isMurid ? 'Portal Murid' : 'Ruang CMS'}
            </span>
            <span className="text-[#CBD5E1]">/</span>
            <span className="font-extrabold text-[#0F172A] truncate">{activeNavLabel}</span>
            {currentUser.jenjang && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] font-bold text-[11px]">
                {labelJenjang(currentUser.jenjang)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!hideRightPanel ? (
              <>
                <button
                  type="button"
                  onClick={() => setLayoutPrefs({ rightOpen: !rightOpen })}
                  aria-expanded={rightOpen}
                  className={`tka-btn hidden xl:inline-flex min-h-[36px] items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-bold cursor-pointer ${
                    rightOpen
                      ? 'border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]'
                      : 'border-[#CBD5E1] bg-white text-[#0F172A] hover:border-[#1D4ED8]'
                  }`}
                >
                  <IconPanelRight className="w-4 h-4" />
                  <span>
                    {rightOpen
                      ? `Tutup ${isMurid ? 'Progres' : 'Aktivitas'}`
                      : `Buka ${isMurid ? 'Progres' : 'Aktivitas'}`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setOverlayRightOpen(true)}
                  className="tka-btn xl:hidden inline-flex min-h-[36px] items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-bold text-[#1D4ED8] cursor-pointer"
                >
                  <IconPanelRight className="w-4 h-4" />
                  <span>{isMurid ? 'Progres' : 'Aktivitas'}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setOverlayRightOpen(true)}
                className="tka-btn inline-flex min-h-[36px] items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#CBD5E1] bg-white hover:border-[#1D4ED8] text-xs font-bold text-[#0F172A] cursor-pointer"
              >
                <IconPanelRight className="w-4 h-4 text-[#1D4ED8]" />
                <span>{isMurid ? 'Riwayat Cepat' : 'Aktivitas Cepat'}</span>
              </button>
            )}
          </div>
        </div>

        {resetNotice && (
          <div
            role="status"
            className="tka-enter bg-[#ECFDF5] border-b border-[#A7F3D0] text-[#0F766E] text-xs font-bold px-6 py-2.5 text-center shrink-0"
          >
            Data lokal berhasil dikembalikan ke JSON bawaan.
          </div>
        )}

        <div className="flex-1 min-h-0 lg:overflow-y-auto scroll-smooth tka-scroll">
          <main
            key={pathname}
            className="tka-enter w-full px-4 sm:px-6 lg:px-8 py-6"
          >
            {children}
          </main>
        </div>
      </div>

      {/* Desktop Docked Right Panel (xl+, smoothly collapses to 0 width) */}
      {!hideRightPanel && (
        <aside
          aria-hidden={!showDesktopRight}
          className={`hidden xl:flex shrink-0 h-screen overflow-hidden transition-[width,padding,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            showDesktopRight
              ? 'w-[324px] 2xl:w-[348px] p-4 pl-0 opacity-100'
              : 'w-0 p-0 opacity-0 pointer-events-none'
          }`}
        >
          <div className="tka-panel-float w-[308px] 2xl:w-[332px] h-full p-5 shrink-0">
            {renderRightPanelBody(() => setLayoutPrefs({ rightOpen: false }))}
          </div>
        </aside>
      )}

      {/* Slide-Over Right Panel Drawer */}
      {overlayRightOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setOverlayRightOpen(false)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={isMurid ? 'Panel riwayat ujian' : 'Panel aktivitas siswa'}
            className="tka-drawer-right relative z-10 w-[340px] max-w-[90vw] h-full bg-white border-l border-[#E2E8F0] p-5 shadow-2xl"
          >
            {renderRightPanelBody(() => setOverlayRightOpen(false))}
          </aside>
        </div>
      )}
    </div>
  );
}
