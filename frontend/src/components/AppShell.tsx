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
  shortLabel?: string;
  icon: React.ReactNode;
  badge?: number;
}

interface AppShellProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
  hideRightPanel?: boolean;
}

interface AdminPrefs {
  leftCollapsed: boolean;
}

const PREFS_KEY = 'garuda_admin_prefs_v1';
const DEFAULT_PREFS: AdminPrefs = { leftCollapsed: false };
let prefsCache: AdminPrefs | null = null;
const prefListeners = new Set<() => void>();

function getServerPrefs(): AdminPrefs {
  return DEFAULT_PREFS;
}

function getClientPrefs(): AdminPrefs {
  if (!prefsCache) {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem(PREFS_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AdminPrefs>;
        prefsCache = { leftCollapsed: Boolean(parsed.leftCollapsed) };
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

function setAdminPrefs(patch: Partial<AdminPrefs>) {
  const next = { ...getClientPrefs(), ...patch };
  prefsCache = next;
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore storage quota issues
  }
  prefListeners.forEach((fn) => fn());
}

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const dim = size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
  return (
    <span
      className={`${dim} rounded-xl bg-[#B91C1C] text-white inline-flex items-center justify-center shrink-0 shadow-[0_4px_12px_rgba(185,28,28,0.28)]`}
      aria-hidden="true"
    >
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none">
        <path d="M5 7L12 4L19 7L12 10L5 7Z" fill="#FDE68A" />
        <path
          d="M7.5 11.2C7.5 9.8 9.4 9 12 9C14.8 9 17 10.6 17 13.4C17 16.4 14.8 18.8 11.6 19.6L9.4 16.8L11.5 16C12.8 15.5 13.4 14.5 13.2 13.4C12.9 12.2 11.4 12 10 12.4L7.5 11.2Z"
          fill="currentColor"
        />
        <path d="M7.5 11.2L5.5 12.6L7.8 13.6" fill="#F59E0B" />
      </svg>
    </span>
  );
}

export function AppShell({ allowedRoles, children }: AppShellProps) {
  const { ready, currentUser, store, loginAsDemoUser, logout, resetDemoData, getStudentProfile } =
    useTKA();
  const pathname = usePathname();
  const router = useRouter();

  const { leftCollapsed } = useSyncExternalStore(subscribePrefs, getClientPrefs, getServerPrefs);

  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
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
        setActivityOpen(false);
        setAccountMenuOpen(false);
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b' && currentUser?.role !== 'murid') {
        e.preventDefault();
        setAdminPrefs({ leftCollapsed: !getClientPrefs().leftCollapsed });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentUser?.role]);

  const userNameMap = useMemo(
    () => new Map(store.users.map((u) => [u.id, u.name])),
    [store.users]
  );

  const studentProfile = useMemo(() => {
    if (!currentUser || currentUser.role !== 'murid') return null;
    return getStudentProfile(currentUser.id);
  }, [currentUser, getStudentProfile]);

  const recentAttempts = useMemo(() => {
    if (!currentUser) return [];
    const sorted = [...store.attempts].sort(
      (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
    );
    const q = panelQuery.trim().toLowerCase();
    if (!q) return sorted.slice(0, 10);
    return sorted
      .filter((a) => {
        const stuName = (userNameMap.get(a.userId) ?? '').toLowerCase();
        return a.examTitle.toLowerCase().includes(q) || stuName.includes(q);
      })
      .slice(0, 10);
  }, [currentUser, panelQuery, store.attempts, userNameMap]);

  if (!ready || !currentUser || !allowedRoles.includes(currentUser.role)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4">
        <div className="tka-card px-6 py-4 text-sm text-[#475569]">
          Memuat ruang belajar Garuda Cerdas...
        </div>
      </div>
    );
  }

  const isMurid = currentUser.role === 'murid';
  const myAttemptsCount = store.attempts.filter((a) => a.userId === currentUser.id).length;
  const publishedCount = store.exams.filter((e) => e.status === 'published' && !e.isAdaptive).length;
  const demoUsers = store.users.filter((u) => u.isDemoSeed && u.active);
  const cleanName = currentUser.name.replace(/\(.*?\)/g, '').trim();

  const handleDemoSwitch = (userId: string) => {
    const nextUser = loginAsDemoUser(userId);
    setAccountMenuOpen(false);
    setMobileLeftOpen(false);
    if (nextUser) {
      router.push(nextUser.role === 'murid' ? '/lms' : '/cms');
    }
  };

  const handleReset = () => {
    resetDemoData();
    setResetNotice(true);
    setAccountMenuOpen(false);
    setMobileLeftOpen(false);
    setTimeout(() => setResetNotice(false), 3000);
  };

  const handleLogout = () => {
    logout();
    setAccountMenuOpen(false);
    setMobileLeftOpen(false);
    router.push('/login');
  };

  const isNavActive = (href: string) => {
    const cleanHref = href.split('?')[0];
    if (cleanHref === '/cms' || cleanHref === '/lms') {
      return pathname === cleanHref;
    }
    return pathname.startsWith(cleanHref);
  };

  // =========================================================================
  // 1. STUDENT SHELL (Bright Friendly Learning Sidebar on Desktop + Bottom Nav on Mobile)
  // Visually distinct from Admin's Dark Executive Sidebar, zero right-panel clutter
  // =========================================================================
  if (isMurid) {
    const studentNav: NavItem[] = [
      {
        href: '/lms',
        label: 'Try Out',
        shortLabel: 'Try Out',
        icon: <IconClipboard className="w-4 h-4" />,
        badge: publishedCount,
      },
      {
        href: '/lms/profil-ai',
        label: 'Profil AI',
        shortLabel: 'Profil AI',
        icon: <IconTarget className="w-4 h-4" />,
      },
      {
        href: '/lms/riwayat',
        label: 'Riwayat',
        shortLabel: 'Riwayat',
        icon: <IconChart className="w-4 h-4" />,
        badge: myAttemptsCount || undefined,
      },
    ];

    const studentCharacter =
      currentUser.jenjang === 'SD'
        ? '/assets/characters/student-sd.svg'
        : currentUser.jenjang === 'SMP'
        ? '/assets/characters/student-smp.svg'
        : '/assets/characters/student-sma.svg';

    return (
      <div className="min-h-screen lg:h-screen lg:overflow-hidden w-full flex flex-col lg:flex-row bg-[#F8FAFC] text-[#0F172A]">
        {/* Mobile & Tablet Clean Topbar (< lg) */}
        <header className="lg:hidden sticky top-0 z-30 w-full bg-white/95 backdrop-blur-md border-b border-[#E2E8F0]">
          <div className="px-4 h-16 flex items-center justify-between gap-3">
            <Link href="/lms" className="flex items-center gap-2.5 min-w-0">
              <BrandMark size="sm" />
              <div className="leading-tight min-w-0">
                <p className="font-extrabold text-sm tracking-tight text-[#0F172A] truncate">
                  GARUDACERDAS
                </p>
                <p className="text-[11px] font-bold text-[#B91C1C] truncate">
                  {labelJenjang(currentUser.jenjang)}
                  {currentUser.kelas ? ` • ${currentUser.kelas}` : ''}
                </p>
              </div>
            </Link>

            <div className="flex items-center gap-2 shrink-0 relative">
              {studentProfile && (
                <Link
                  href="/lms/profil-ai"
                  className="inline-flex items-center px-2.5 py-1 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[11px] font-extrabold text-[#B45309] tabular-nums-mono"
                >
                  AI {studentProfile.overallScore}
                </Link>
              )}

              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                aria-expanded={accountMenuOpen}
                aria-label="Menu akun siswa"
                className="min-h-[40px] min-w-[40px] rounded-full bg-[#B91C1C] text-white font-extrabold text-xs inline-flex items-center justify-center cursor-pointer"
              >
                {getInitials(cleanName)}
              </button>

              {accountMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setAccountMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="menu"
                    className="tka-modal-panel absolute right-0 top-full mt-2 w-64 bg-white border border-[#E2E8F0] rounded-2xl shadow-xl p-2.5 z-50 space-y-2"
                  >
                    <div className="px-2.5 py-1.5 border-b border-[#F1F5F9]">
                      <p className="text-xs font-extrabold text-[#0F172A] truncate">{cleanName}</p>
                      <p className="text-[11px] text-[#64748B] truncate">{currentUser.email}</p>
                    </div>
                    <div className="space-y-1">
                      <p className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]">
                        Ganti Peran Demo
                      </p>
                      {demoUsers.map((u) => {
                        const isCur = u.id === currentUser.id;
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => handleDemoSwitch(u.id)}
                            className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                              isCur ? 'bg-[#B91C1C] text-white' : 'hover:bg-[#FEF2F2] text-[#0F172A]'
                            }`}
                          >
                            <div className="font-bold truncate">
                              {u.name.replace(/\(.*?\)/g, '').trim()}
                            </div>
                            <div className={`text-[11px] ${isCur ? 'text-[#FEE2E2]' : 'text-[#64748B]'}`}>
                              {labelRole(u.role)}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="pt-2 border-t border-[#F1F5F9] flex gap-1.5">
                      <button
                        type="button"
                        onClick={handleReset}
                        className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-bold text-[#B45309] bg-[#FFFBEB] cursor-pointer"
                      >
                        <IconRefresh className="w-3.5 h-3.5" />
                        <span>Reset</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl text-[11px] font-bold text-[#0F172A] bg-[#F1F5F9] cursor-pointer"
                      >
                        <IconLogout className="w-3.5 h-3.5" />
                        <span>Keluar</span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Desktop Bright Friendly Student Sidebar (lg+) */}
        <aside
          className={`hidden lg:flex lg:flex-col shrink-0 bg-white border-r border-[#E2E8F0] h-screen py-4 justify-between transition-[width,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            leftCollapsed ? 'w-[78px] px-2.5' : 'w-[252px] px-4'
          }`}
        >
          <div className="space-y-5 overflow-y-auto tka-scroll">
            {/* Brand + Collapse Toggle */}
            <div
              className={`flex items-center ${
                leftCollapsed ? 'flex-col gap-2.5 justify-center' : 'justify-between px-1 gap-2'
              }`}
            >
              <Link href="/lms" title="GARUDACERDAS Siswa" className="flex items-center gap-2.5 min-w-0">
                <BrandMark size="sm" />
                {!leftCollapsed && (
                  <div className="leading-tight min-w-0">
                    <p className="font-extrabold text-sm tracking-tight text-[#0F172A] truncate">
                      GARUDACERDAS
                    </p>
                    <p className="text-[11px] font-bold text-[#B91C1C] truncate">
                      Ruang Belajar Siswa
                    </p>
                  </div>
                )}
              </Link>

              <button
                type="button"
                onClick={() => setAdminPrefs({ leftCollapsed: !leftCollapsed })}
                title={leftCollapsed ? 'Buka sidebar' : 'Perkecil sidebar'}
                aria-label="Toggle sidebar siswa"
                aria-expanded={!leftCollapsed}
                className="min-h-[36px] min-w-[36px] rounded-xl hover:bg-[#FEF2F2] inline-flex items-center justify-center text-[#64748B] hover:text-[#B91C1C] cursor-pointer shrink-0"
              >
                <IconPanelLeft className="w-4 h-4" />
              </button>
            </div>

            {/* Friendly Student Mini Character & AI Score Card (Expanded) */}
            {!leftCollapsed && (
              <div className="rounded-2xl tka-ambient-banner border border-[#FECACA] p-3.5 space-y-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-11 h-11 rounded-xl bg-white border border-[#FECACA] flex items-center justify-center shrink-0 overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={studentCharacter}
                      alt="Karakter siswa"
                      className="w-9 h-10 object-contain"
                    />
                  </div>
                  <div className="min-w-0 leading-tight">
                    <p className="text-xs font-extrabold text-[#0F172A] truncate">
                      {cleanName.split(' ')[0]}
                    </p>
                    <p className="text-[11px] font-semibold text-[#B91C1C] truncate">
                      {labelJenjang(currentUser.jenjang)}
                      {currentUser.kelas ? ` • ${currentUser.kelas}` : ''}
                    </p>
                  </div>
                </div>

                {studentProfile ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-[#475569]">Skor AI</span>
                      <span className="text-[#B91C1C] tabular-nums-mono">
                        {studentProfile.overallScore}/100
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-white overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#B91C1C]"
                        style={{ width: `${Math.max(8, studentProfile.overallScore)}%` }}
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-[11px] text-[#64748B]">Yuk mulai try out pertamamu!</p>
                )}
              </div>
            )}

            {/* Student Sidebar Navigation */}
            <nav aria-label="Navigasi siswa" className="space-y-1.5">
              {studentNav.map((item) => {
                const active = isNavActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={leftCollapsed ? item.label : undefined}
                    aria-label={leftCollapsed ? item.label : undefined}
                    className={`min-h-[44px] flex items-center rounded-2xl text-[13.5px] transition-all relative ${
                      leftCollapsed ? 'justify-center px-0' : 'justify-between px-3.5 py-2.5'
                    } ${
                      active
                        ? 'bg-[#FEF2F2] text-[#B91C1C] font-extrabold border border-[#FECACA]'
                        : 'text-[#475569] font-semibold hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                    }`}
                  >
                    <span className={`flex items-center ${leftCollapsed ? 'justify-center' : 'gap-3 min-w-0'}`}>
                      {item.icon}
                      {!leftCollapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!leftCollapsed && item.badge !== undefined && (
                      <span
                        className={`px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums-mono ${
                          active ? 'bg-[#B91C1C] text-white' : 'bg-[#F1F5F9] text-[#0F172A]'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Bottom Student Account & Role Switcher */}
          <div className="relative pt-3 border-t border-[#F1F5F9]">
            {accountMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setAccountMenuOpen(false)}
                  aria-hidden="true"
                />
                <div
                  role="menu"
                  className="tka-modal-panel absolute bottom-full left-0 mb-2 w-60 bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl p-2.5 z-50 space-y-1.5"
                >
                  <p className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]">
                    Ganti Peran Demo
                  </p>
                  {demoUsers.map((u) => {
                    const isCur = u.id === currentUser.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => handleDemoSwitch(u.id)}
                        className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                          isCur ? 'bg-[#B91C1C] text-white' : 'hover:bg-[#FEF2F2] text-[#0F172A]'
                        }`}
                      >
                        <div className="font-bold truncate">
                          {u.name.replace(/\(.*?\)/g, '').trim()}
                        </div>
                        <div className={`text-[11px] ${isCur ? 'text-[#FEE2E2]' : 'text-[#64748B]'}`}>
                          {labelRole(u.role)}
                        </div>
                      </button>
                    );
                  })}
                  <div className="pt-1.5 border-t border-[#F1F5F9] flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleReset}
                      className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-xl text-[11px] font-bold text-[#B45309] bg-[#FFFBEB] hover:bg-[#FEF3C7] cursor-pointer"
                    >
                      <IconRefresh className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-xl text-[11px] font-bold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] cursor-pointer"
                    >
                      <IconLogout className="w-3.5 h-3.5" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => setAccountMenuOpen((v) => !v)}
              aria-expanded={accountMenuOpen}
              aria-label="Menu akun siswa"
              className={`w-full rounded-2xl bg-[#F8FAFC] hover:bg-[#FEF2F2] border border-[#E2E8F0] hover:border-[#FECACA] p-2.5 flex items-center transition-colors cursor-pointer ${
                leftCollapsed ? 'justify-center' : 'gap-2.5 text-left'
              }`}
            >
              <span className="w-8 h-8 rounded-full bg-[#B91C1C] text-white font-extrabold text-xs inline-flex items-center justify-center shrink-0">
                {getInitials(cleanName)}
              </span>
              {!leftCollapsed && (
                <div className="min-w-0 leading-tight">
                  <p className="text-xs font-extrabold text-[#0F172A] truncate">{cleanName}</p>
                  <p className="text-[11px] text-[#64748B] truncate">Ganti Peran / Keluar</p>
                </div>
              )}
            </button>
          </div>
        </aside>

        {/* Main Student Content Area */}
        <div className="flex-1 min-w-0 lg:h-screen flex flex-col overflow-hidden">
          {resetNotice && (
            <div
              role="status"
              className="tka-enter bg-[#ECFDF5] border-b border-[#A7F3D0] text-[#0F766E] text-xs font-bold px-4 py-2 text-center shrink-0"
            >
              Data demo berhasil direset.
            </div>
          )}

          <div className="flex-1 min-h-0 lg:overflow-y-auto scroll-smooth tka-scroll">
            <main
              key={pathname}
              className="tka-enter w-full px-4 sm:px-6 lg:px-9 xl:px-10 py-5 sm:py-7 pb-24 lg:pb-10"
            >
              {children}
            </main>
          </div>
        </div>

        {/* Mobile & Tablet Sticky Bottom Tab Bar (< lg) */}
        <nav
          aria-label="Navigasi bawah siswa"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E2E8F0] px-2 py-1.5"
        >
          <div className="grid grid-cols-3 gap-1 max-w-md mx-auto">
            {studentNav.map((item) => {
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors ${
                    active ? 'bg-[#FEF2F2] text-[#B91C1C]' : 'text-[#64748B] hover:text-[#0F172A]'
                  }`}
                >
                  {item.icon}
                  <span>{item.shortLabel ?? item.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    );
  }

  // =========================================================================
  // 2. ADMIN & GURU MANAGEMENT SHELL (Dark Executive Sidebar + Full-Width Canvas)
  // =========================================================================
  const adminNav: NavItem[] = [
    { href: '/cms', label: 'Ringkasan', icon: <IconChart className="w-4 h-4" /> },
    {
      href: '/cms/bank-soal',
      label: 'Bank Soal',
      icon: <IconBook className="w-4 h-4" />,
      badge: store.questions.length,
    },
    {
      href: '/cms/paket-ujian',
      label: 'Paket Ujian',
      icon: <IconClipboard className="w-4 h-4" />,
      badge: publishedCount,
    },
    { href: '/cms/siswa', label: 'Analitik Siswa', icon: <IconTarget className="w-4 h-4" /> },
    ...(currentUser.role === 'super_admin'
      ? [
          {
            href: '/cms/pengguna',
            label: 'Akun & Guru',
            icon: <IconUsers className="w-4 h-4" />,
            badge: store.users.length,
          },
          {
            href: '/cms/kelas',
            label: 'Kelas & Master',
            icon: <IconClipboard className="w-4 h-4" />,
            badge: store.classrooms?.length ?? 0,
          },
        ]
      : []),
    {
      href: '/cms/panduan',
      label: 'Panduan CMS',
      icon: <IconBook className="w-4 h-4" />,
    },
  ];

  const activeNavLabel =
    adminNav.find((n) => isNavActive(n.href))?.label ?? 'Manajemen CMS';

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden w-full flex flex-col lg:flex-row bg-[#F1F5F9] text-[#0F172A]">
      {/* Mobile / Tablet Admin Topbar (< lg) */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#0F172A] text-white border-b border-white/10 px-4 h-16 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileLeftOpen(true)}
            aria-label="Buka menu manajemen"
            className="min-h-[42px] min-w-[42px] rounded-xl bg-white/10 hover:bg-white/15 inline-flex items-center justify-center text-white cursor-pointer shrink-0"
          >
            <IconMenu className="w-5 h-5" />
          </button>
          <Link href="/cms" className="flex items-center gap-2 min-w-0">
            <BrandMark size="sm" />
            <div className="leading-tight min-w-0">
              <span className="font-extrabold text-sm tracking-tight text-white block truncate">
                GARUDACERDAS
              </span>
              <span className="text-[10px] font-semibold text-slate-300 block truncate">
                {activeNavLabel}
              </span>
            </div>
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setActivityOpen(true)}
          aria-label="Buka aktivitas siswa"
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 text-xs font-bold text-white cursor-pointer shrink-0"
        >
          <IconPanelRight className="w-4 h-4 text-[#FCA5A5]" />
          <span className="hidden sm:inline">Aktivitas</span>
          <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-[#B91C1C] text-white tabular-nums-mono">
            {recentAttempts.length}
          </span>
        </button>
      </header>

      {/* Mobile / Tablet Admin Slide-Over Drawer */}
      {mobileLeftOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/60"
            onClick={() => setMobileLeftOpen(false)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Menu manajemen CMS"
            className="tka-drawer-left relative z-10 w-[280px] max-w-[85vw] h-full bg-[#0F172A] text-white p-4 flex flex-col justify-between overflow-y-auto tka-scroll"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <Link
                  href="/cms"
                  onClick={() => setMobileLeftOpen(false)}
                  className="flex items-center gap-2.5"
                >
                  <BrandMark size="sm" />
                  <div>
                    <p className="font-extrabold text-sm text-white">GARUDACERDAS</p>
                    <p className="text-[10px] font-semibold text-slate-400">Panel Manajemen</p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileLeftOpen(false)}
                  aria-label="Tutup menu"
                  className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-white/10 inline-flex items-center justify-center text-slate-300"
                >
                  <IconClose className="w-5 h-5" />
                </button>
              </div>

              <nav aria-label="Navigasi CMS mobile" className="space-y-1">
                {adminNav.map((item) => {
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileLeftOpen(false)}
                      className={`min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-colors ${
                        active
                          ? 'bg-[#B91C1C] text-white font-bold'
                          : 'text-slate-300 font-medium hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        {item.icon}
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span
                          className={`px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums-mono ${
                            active ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-200'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>

              <div className="pt-3 border-t border-white/10 space-y-2">
                <p className="text-[11px] font-bold text-slate-400 px-1">Ganti Peran Demo</p>
                <div className="space-y-1.5">
                  {demoUsers.map((u) => (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleDemoSwitch(u.id)}
                      className={`w-full min-h-[42px] text-left px-3 py-2 rounded-xl text-xs border cursor-pointer ${
                        u.id === currentUser.id
                          ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                          : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                      }`}
                    >
                      <p className="font-bold truncate">{u.name.replace(/\(.*?\)/g, '').trim()}</p>
                      <p className="text-[11px] text-slate-300">{labelRole(u.role)}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-white/10 flex gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/10 text-amber-300 hover:bg-white/15"
              >
                <IconRefresh className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/10 text-white hover:bg-white/15"
              >
                <IconLogout className="w-3.5 h-3.5" />
                <span>Keluar</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Desktop Executive Dark Sidebar (lg+) */}
      <aside
        className={`hidden lg:flex lg:flex-col shrink-0 bg-[#0F172A] text-white h-screen py-4 justify-between transition-[width,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          leftCollapsed ? 'w-[76px] px-2.5' : 'w-[248px] px-3.5'
        }`}
      >
        <div className="space-y-5 overflow-y-auto tka-scroll">
          <div
            className={`flex items-center ${
              leftCollapsed ? 'flex-col gap-2.5 justify-center' : 'justify-between px-1 gap-2'
            }`}
          >
            <Link href="/cms" title="GARUDACERDAS CMS" className="flex items-center gap-2.5 min-w-0">
              <BrandMark size="sm" />
              {!leftCollapsed && (
                <div className="leading-tight min-w-0">
                  <p className="font-extrabold text-sm tracking-tight text-white truncate">
                    GARUDACERDAS
                  </p>
                  <p className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider truncate">
                    Panel Manajemen
                  </p>
                </div>
              )}
            </Link>

            <button
              type="button"
              onClick={() => setAdminPrefs({ leftCollapsed: !leftCollapsed })}
              title={leftCollapsed ? 'Buka sidebar (Ctrl+B)' : 'Perkecil sidebar (Ctrl+B)'}
              aria-label="Toggle sidebar manajemen"
              aria-expanded={!leftCollapsed}
              className="min-h-[36px] min-w-[36px] rounded-xl hover:bg-white/10 inline-flex items-center justify-center text-slate-400 hover:text-white cursor-pointer shrink-0"
            >
              <IconPanelLeft className="w-4 h-4" />
            </button>
          </div>

          <nav aria-label="Navigasi manajemen" className="space-y-1">
            {adminNav.map((item) => {
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={leftCollapsed ? item.label : undefined}
                  aria-label={leftCollapsed ? item.label : undefined}
                  className={`min-h-[42px] flex items-center rounded-xl text-[13px] transition-all relative ${
                    leftCollapsed ? 'justify-center px-0' : 'justify-between px-3 py-2'
                  } ${
                    active
                      ? 'bg-[#B91C1C] text-white font-bold shadow-xs'
                      : 'text-slate-300 font-semibold hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <span className={`flex items-center ${leftCollapsed ? 'justify-center' : 'gap-2.5 min-w-0'}`}>
                    {item.icon}
                    {!leftCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!leftCollapsed && item.badge !== undefined && (
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums-mono ${
                        active ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-300'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          {!leftCollapsed && (
            <div className="pt-4 border-t border-white/10">
              <Link
                href="/cms/bank-soal?new=1"
                className="tka-btn w-full min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold px-3 py-2 inline-flex items-center justify-center gap-2"
              >
                <IconPlus className="w-4 h-4 text-[#FDE68A]" />
                <span>Input Soal Baru</span>
              </Link>
            </div>
          )}
        </div>

        {/* Bottom Profile & Demo Switcher */}
        <div className="relative pt-3 border-t border-white/10">
          {accountMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-40"
                onClick={() => setAccountMenuOpen(false)}
                aria-hidden="true"
              />
              <div
                role="menu"
                className="tka-modal-panel absolute bottom-full left-0 mb-2 w-60 bg-white text-[#0F172A] border border-[#E2E8F0] rounded-2xl shadow-2xl p-2.5 z-50 space-y-1.5"
              >
                <p className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#64748B]">
                  Ganti Peran Demo
                </p>
                {demoUsers.map((u) => {
                  const isCur = u.id === currentUser.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => handleDemoSwitch(u.id)}
                      className={`w-full text-left px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                        isCur ? 'bg-[#B91C1C] text-white' : 'hover:bg-[#FEF2F2] text-[#0F172A]'
                      }`}
                    >
                      <div className="font-bold truncate">{u.name.replace(/\(.*?\)/g, '').trim()}</div>
                      <div className={`text-[11px] ${isCur ? 'text-[#FEE2E2]' : 'text-[#64748B]'}`}>
                        {labelRole(u.role)}
                      </div>
                    </button>
                  );
                })}
                <div className="pt-1.5 border-t border-[#F1F5F9] flex gap-1.5">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-xl text-[11px] font-bold text-[#B45309] bg-[#FFFBEB] hover:bg-[#FEF3C7] cursor-pointer"
                  >
                    <IconRefresh className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex-1 min-h-[36px] inline-flex items-center justify-center gap-1 px-2 py-1 rounded-xl text-[11px] font-bold text-[#0F172A] bg-[#F1F5F9] hover:bg-[#E2E8F0] cursor-pointer"
                  >
                    <IconLogout className="w-3.5 h-3.5" />
                    <span>Keluar</span>
                  </button>
                </div>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={() => setAccountMenuOpen((v) => !v)}
            aria-expanded={accountMenuOpen}
            className={`w-full rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 p-2.5 flex items-center transition-colors cursor-pointer ${
              leftCollapsed ? 'justify-center' : 'gap-2.5 text-left'
            }`}
          >
            <span className="w-8 h-8 rounded-full bg-[#B91C1C] text-white font-extrabold text-xs inline-flex items-center justify-center shrink-0">
              {getInitials(cleanName)}
            </span>
            {!leftCollapsed && (
              <div className="min-w-0 leading-tight">
                <p className="text-xs font-bold text-white truncate">{cleanName}</p>
                <p className="text-[11px] text-slate-400 truncate">{labelRole(currentUser.role)}</p>
              </div>
            )}
          </button>
        </div>
      </aside>

      {/* Main Full-Width Management Workspace (No cramped permanent right panel!) */}
      <div className="flex-1 min-w-0 lg:h-screen flex flex-col overflow-hidden">
        <div className="hidden lg:flex shrink-0 h-14 px-6 xl:px-8 border-b border-[#E2E8F0] bg-white items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-xs min-w-0">
            <span className="font-semibold text-[#64748B]">Manajemen</span>
            <span className="text-[#CBD5E1]">/</span>
            <span className="font-extrabold text-[#0F172A] truncate">{activeNavLabel}</span>
          </div>

          <button
            type="button"
            onClick={() => setActivityOpen(true)}
            className="tka-btn inline-flex min-h-[36px] items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#B91C1C] text-xs font-bold text-[#0F172A] cursor-pointer"
          >
            <IconPanelRight className="w-4 h-4 text-[#B91C1C]" />
            <span>Aktivitas Siswa</span>
            <span className="px-1.5 py-0.5 text-[10px] rounded-full bg-[#B91C1C] text-white tabular-nums-mono">
              {recentAttempts.length}
            </span>
          </button>
        </div>

        {resetNotice && (
          <div
            role="status"
            className="tka-enter bg-[#ECFDF5] border-b border-[#A7F3D0] text-[#0F766E] text-xs font-bold px-6 py-2 text-center shrink-0"
          >
            Data demo berhasil direset.
          </div>
        )}

        <div className="flex-1 min-h-0 lg:overflow-y-auto scroll-smooth tka-scroll">
          <main
            key={pathname}
            className="tka-enter w-full px-4 sm:px-6 lg:px-9 xl:px-10 py-6"
          >
            {children}
          </main>
        </div>
      </div>

      {/* Optional Slide-Over Student Activity Drawer */}
      {activityOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/45"
            onClick={() => setActivityOpen(false)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Aktivitas siswa terbaru"
            className="tka-drawer-right relative z-10 w-[340px] max-w-[92vw] h-full bg-white border-l border-[#E2E8F0] p-5 shadow-2xl flex flex-col gap-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-[#0F172A]">Aktivitas Siswa</h2>
                <span className="px-2 py-0.5 text-[11px] font-bold rounded-full bg-[#FEF2F2] text-[#B91C1C] tabular-nums-mono">
                  {recentAttempts.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActivityOpen(false)}
                aria-label="Tutup panel aktivitas"
                className="min-h-[38px] min-w-[38px] rounded-full hover:bg-[#F1F5F9] inline-flex items-center justify-center text-[#64748B] cursor-pointer"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>

            <input
              type="search"
              value={panelQuery}
              onChange={(e) => setPanelQuery(e.target.value)}
              placeholder="Cari nama siswa atau paket..."
              className="w-full min-h-[40px] px-3.5 py-2 text-xs rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] focus:border-[#B91C1C] focus:bg-white"
            />

            <div className="flex-1 overflow-y-auto tka-scroll space-y-2.5 pr-1">
              {recentAttempts.length === 0 ? (
                <p className="text-xs text-[#64748B] py-4 text-center">Belum ada aktivitas siswa.</p>
              ) : (
                recentAttempts.map((att) => (
                  <Link
                    key={att.id}
                    href="/cms/siswa"
                    onClick={() => setActivityOpen(false)}
                    className="block rounded-2xl border border-[#E2E8F0] hover:border-[#FCA5A5] bg-[#F8FAFC] hover:bg-[#FEF2F2]/40 p-3.5 transition-all space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-bold text-[#0F172A] leading-snug line-clamp-2">
                        {att.examTitle}
                      </p>
                      <span className="text-xs font-extrabold tabular-nums-mono text-[#B91C1C] shrink-0">
                        {att.evaluation.weightedScorePct}
                      </span>
                    </div>
                    <p className="text-[11px] font-semibold text-[#475569] truncate">
                      {userNameMap.get(att.userId) ?? att.userId}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold ${tkaCategoryTone(
                          att.evaluation.tkaCategory
                        )}`}
                      >
                        {att.evaluation.tkaCategory}
                      </span>
                      <span className="text-[10px] text-[#64748B] tabular-nums-mono">
                        {formatDateTimeID(att.submittedAt)}
                      </span>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
