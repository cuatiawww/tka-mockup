'use client';

import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTKA } from '@/components/TKAProvider';
import {
  IconBook,
  IconChart,
  IconChat,
  IconChevronDown,
  IconClipboard,
  IconClose,
  IconGradCap,
  IconHome,
  IconLayers,
  IconLogout,
  IconMenu,
  IconPanelLeft,
  IconPanelRight,
  IconPlus,
  IconSparkles,
  IconTarget,
  IconUser,
  IconUsers,
} from '@/components/Icons';
import { BrandLogo, BrandMark, getStudentCharacterAsset } from '@/components/BrandLogo';
export { BrandLogo, BrandMark };
import {
  formatDateTimeID,
  getInitials,
  labelJenjang,
  labelRole,
  tkaCategoryTone,
} from '@/lib/formatters';
import { apiAdminListMentoring, loadLocalMentoring } from '@/lib/payments-api';
import { apiQBListQuestions } from '@/lib/question-bank-api';
import { useStudentMentoring } from '@/lib/use-student-mentoring';
import { StudentNotificationBell } from '@/components/StudentNotificationBell';
import type { UserRole } from '@/types/tka';

interface SubNavItem {
  href: string;
  label: string;
}

interface NavItem {
  href: string;
  label: string;
  shortLabel?: string;
  icon: React.ReactNode;
  badge?: number;
  badgeTone?: 'alert';
  children?: SubNavItem[];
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

// BrandMark & BrandLogo are exported from @/components/BrandLogo

export function AppShell({ allowedRoles, children }: AppShellProps) {
  const {
    ready,
    currentUser,
    authContext,
    store,
    logout,
    logoutAll,
    exitStudentContext,
    getStudentProfile,
  } = useTKA();
  const pathname = usePathname();
  const router = useRouter();

  const { leftCollapsed } = useSyncExternalStore(subscribePrefs, getClientPrefs, getServerPrefs);

  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [panelQuery, setPanelQuery] = useState('');
  const [pendingMentoringCount, setPendingMentoringCount] = useState(0);
  const [pendingReviewQuestionsCount, setPendingReviewQuestionsCount] = useState(0);
  const studentMentoring = useStudentMentoring(ready && currentUser?.role === 'murid');
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    'Master Data': true,
    'Bank Soal': true,
    'Usulan Soal': true,
    'Paket Try Out': true,
  });

  const toggleMenuGroup = (label: string) => {
    setOpenGroups((prev) => ({ ...prev, [label]: !prev[label] }));
  };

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

  useEffect(() => {
    if (!currentUser || currentUser.role === 'murid') return;
    let active = true;
    const refreshPending = async () => {
      const res = await apiAdminListMentoring();
      if (!active) return;
      if (res.ok) {
        setPendingMentoringCount(res.data.filter((m) => m.status === 'PENDING').length);
      } else if (res.unreachable) {
        setPendingMentoringCount(loadLocalMentoring().filter((m) => m.status === 'PENDING').length);
      }
      if (currentUser.role === 'super_admin') {
        const qbRes = await apiQBListQuestions({ page: 1, page_size: 1 });
        if (active && qbRes.ok) {
          setPendingReviewQuestionsCount(qbRes.data.counts.IN_REVIEW ?? 0);
        }
      }
    };
    void refreshPending();
    const onUpdated = () => void refreshPending();
    if (typeof window !== 'undefined') {
      window.addEventListener('gc-mentoring-updated', onUpdated);
      window.addEventListener('gc-qb-updated', onUpdated);
    }
    return () => {
      active = false;
      if (typeof window !== 'undefined') {
        window.removeEventListener('gc-mentoring-updated', onUpdated);
        window.removeEventListener('gc-qb-updated', onUpdated);
      }
    };
  }, [currentUser, pathname]);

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
  const cleanName = currentUser.name.replace(/\(.*?\)/g, '').trim();

  const handleLogout = async () => {
    await logout();
    setAccountMenuOpen(false);
    setMobileLeftOpen(false);
    router.push('/login');
  };

  const handleLogoutAll = async () => {
    await logoutAll();
    setAccountMenuOpen(false);
    setMobileLeftOpen(false);
    router.push('/login');
  };

  const handleBackToGuardian = async () => {
    await exitStudentContext();
    router.push('/guardian/dashboard');
  };

  const isGuardianChildSession = Boolean(
    authContext?.roles.includes('GUARDIAN') && authContext?.active_student
  );

  const isNavActive = (href: string, exact = false) => {
    const cleanHref = href.split('?')[0];
    if (exact || cleanHref === '/cms' || cleanHref === '/lms') {
      return pathname === cleanHref;
    }
    return pathname.startsWith(cleanHref);
  };

  // =========================================================================
  // 1. STUDENT SHELL (GC-03: 6-Menu Bright Learning Sidebar + Accessible Mobile Drawer)
  // Visually distinct from Admin's Dark Executive Sidebar
  // =========================================================================
  if (isMurid) {
    const studentNav: NavItem[] = [
      {
        href: '/lms',
        label: 'Beranda',
        shortLabel: 'Beranda',
        icon: <IconHome className="w-4 h-4" />,
      },
      {
        href: '/lms/paket',
        label: 'Try Out',
        shortLabel: 'Try Out',
        icon: <IconClipboard className="w-4 h-4" />,
        badge: publishedCount,
      },
      {
        href: '/lms/riwayat',
        label: 'Riwayat & Hasil',
        shortLabel: 'Riwayat',
        icon: <IconChart className="w-4 h-4" />,
        badge: myAttemptsCount || undefined,
      },
      {
        href: '/lms/transaksi',
        label: 'Transaksi',
        shortLabel: 'Transaksi',
        icon: <IconLayers className="w-4 h-4" />,
      },
      {
        href: '/lms/latihan-ai',
        label: 'Latihan AI',
        shortLabel: 'Latihan AI',
        icon: <IconSparkles className="w-4 h-4" />,
      },
      {
        href: '/lms/profil-ai',
        label: 'Target & Karier',
        shortLabel: 'Target',
        icon: <IconGradCap className="w-4 h-4" />,
      },
      {
        href: '/lms/akun',
        label: 'Akun',
        shortLabel: 'Akun',
        icon: <IconUser className="w-4 h-4" />,
      },
      {
        href: '/lms/bimbingan',
        label: 'Bimbingan',
        shortLabel: 'Bimbingan',
        icon: <IconChat className="w-4 h-4" />,
        badge: studentMentoring.unreadCount > 0 ? studentMentoring.unreadCount : undefined,
        badgeTone: 'alert',
      },
    ];
    // Keep "Akun" as the last menu item; Bimbingan sits right after Target & Karier.
    const akunItem = studentNav.splice(6, 1)[0];
    studentNav.push(akunItem);

    const mobileTabs = [studentNav[0], studentNav[1], studentNav[2], studentNav[5]];
    const studentCharacter = getStudentCharacterAsset(currentUser.jenjang);

    return (
      <div className="min-h-screen lg:h-screen lg:overflow-hidden w-full flex flex-col lg:flex-row bg-[#FFF9F9] text-[#0F172A]">
        {/* Mobile & Tablet Clean Topbar (< lg) */}
        <header className="lg:hidden sticky top-0 z-30 w-full bg-white/95 backdrop-blur-md border-b border-[#F1E4E4]">
          <div className="px-4 h-16 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileLeftOpen(true)}
                aria-label="Buka menu navigasi siswa"
                aria-expanded={mobileLeftOpen}
                className="min-h-[42px] min-w-[42px] rounded-xl bg-[#FFF5F5] hover:bg-[#FEE2E2] inline-flex items-center justify-center text-[#B91C1C] cursor-pointer shrink-0"
              >
                <IconMenu className="w-5 h-5" />
              </button>
              <Link href="/lms" className="flex items-center min-w-0">
                <BrandLogo size="sm" />
              </Link>
            </div>

            <div className="flex items-center gap-2 shrink-0 relative">
              <StudentNotificationBell
                items={studentMentoring.items}
                unreadCount={studentMentoring.unreadCount}
                onMarkAllSeen={() => void studentMentoring.markAllSeen()}
              />
              {studentProfile && (
                <Link
                  href="/lms/profil-ai"
                  className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-[11px] font-extrabold text-[#B45309] tabular-nums-mono"
                >
                  Skor {studentProfile.overallScore}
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
                    className="tka-modal-panel absolute right-0 top-full mt-2 w-60 bg-white border border-[#E2E8F0] rounded-2xl shadow-xl p-3 z-50 space-y-2.5"
                  >
                    <div className="px-2 py-1 border-b border-[#F1F5F9]">
                      <p className="text-xs font-extrabold text-[#0F172A] truncate">{cleanName}</p>
                      <p className="text-[11px] text-[#64748B] truncate">{currentUser.email}</p>
                    </div>
                    <Link
                      href="/lms/akun"
                      onClick={() => setAccountMenuOpen(false)}
                      className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#0F172A] bg-[#F8FAFC] hover:bg-[#F1F5F9]"
                    >
                      <IconUser className="w-3.5 h-3.5" />
                      <span>Pengaturan Akun</span>
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] cursor-pointer"
                    >
                      <IconLogout className="w-3.5 h-3.5" />
                      <span>Keluar</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        {/* Mobile Accessible Student Slide-Over Menu (< lg) */}
        {mobileLeftOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div
              className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/50"
              onClick={() => setMobileLeftOpen(false)}
              aria-hidden="true"
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label="Menu navigasi siswa"
              className="tka-drawer-left relative z-10 w-[280px] max-w-[85vw] h-full bg-white text-[#0F172A] p-4 flex flex-col justify-between overflow-y-auto tka-scroll shadow-2xl"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <Link href="/lms" onClick={() => setMobileLeftOpen(false)}>
                    <BrandLogo size="sm" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMobileLeftOpen(false)}
                    aria-label="Tutup menu navigasi"
                    className="min-h-[40px] min-w-[40px] rounded-xl hover:bg-[#F8FAFC] inline-flex items-center justify-center text-[#64748B]"
                  >
                    <IconClose className="w-5 h-5" />
                  </button>
                </div>

                <nav aria-label="Navigasi siswa mobile" className="space-y-1.5">
                  {studentNav.map((item) => {
                    const active = isNavActive(item.href);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMobileLeftOpen(false)}
                        className={`min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-colors ${active
                          ? 'bg-[#B91C1C] text-white font-bold shadow-xs'
                          : 'text-[#334155] font-semibold hover:bg-[#FEF2F2] hover:text-[#B91C1C]'
                          }`}
                      >
                        <span className="flex items-center gap-3">
                          {item.icon}
                          <span>{item.label}</span>
                        </span>
                        {item.badge !== undefined && (
                          <span
                            className={`px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums-mono ${active ? 'bg-white/20 text-white' : item.badgeTone === 'alert' ? 'bg-[#B91C1C] text-white' : 'bg-[#F1F5F9] text-[#0F172A]'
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

              <div className="pt-4 mt-4 border-t border-[#F1F5F9] space-y-2">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] cursor-pointer"
                >
                  <IconLogout className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Desktop Bright Friendly Student Sidebar (lg+) */}
        <aside
          className={`hidden lg:flex lg:flex-col shrink-0 bg-white border-r border-[#F1E4E4] h-screen py-5 justify-between transition-[width,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${leftCollapsed ? 'w-[78px] px-2.5' : 'w-[256px] px-4'
            }`}
        >
          <div className="space-y-6 overflow-y-auto tka-scroll">
            {/* Brand + Collapse Toggle */}
            <div
              className={`flex items-center ${leftCollapsed ? 'flex-col gap-2.5 justify-center' : 'justify-between px-1 gap-2'
                }`}
            >
              <Link href="/lms" title="GARUDACERDAS" className="flex items-center min-w-0">
                <BrandLogo size="sm" showWordmark={!leftCollapsed} />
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

            {/* Student Sidebar Navigation (GC-03 6-item hierarchy) */}
            <nav aria-label="Navigasi siswa" className="space-y-1.5">
              {studentNav.map((item) => {
                const active = isNavActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={leftCollapsed ? item.label : undefined}
                    aria-label={leftCollapsed ? item.label : undefined}
                    aria-current={active ? 'page' : undefined}
                    className={`min-h-[44px] flex items-center rounded-xl text-[13.5px] transition-all relative ${leftCollapsed ? 'justify-center px-0' : 'justify-between px-3.5 py-2.5'
                      } ${active
                        ? 'bg-[#B91C1C] text-white font-bold shadow-[0_6px_16px_rgba(185,28,28,0.22)]'
                        : 'text-[#334155] font-semibold hover:bg-[#FFF5F5] hover:text-[#B91C1C]'
                      }`}
                  >
                    <span className={`flex items-center ${leftCollapsed ? 'justify-center' : 'gap-3 min-w-0'}`}>
                      {item.icon}
                      {!leftCollapsed && <span className="truncate">{item.label}</span>}
                      {leftCollapsed && item.badgeTone === 'alert' && item.badge !== undefined && (
                        <span className="absolute top-1.5 right-2 w-2.5 h-2.5 rounded-full bg-[#B91C1C] ring-2 ring-white" aria-hidden="true" />
                      )}
                    </span>
                    {!leftCollapsed && item.badge !== undefined && (
                      <span
                        className={`px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums-mono ${active ? 'bg-white/20 text-white' : item.badgeTone === 'alert' ? 'bg-[#B91C1C] text-white' : 'bg-[#F1F5F9] text-[#0F172A]'
                          }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>

            {/* Compact Student Character Pill (Expanded) */}
            {!leftCollapsed && (
              <div className="rounded-2xl bg-[#FFF6F6] border border-[#FDE2E2] p-3 flex items-center gap-2.5">
                <div className="w-11 h-11 rounded-xl bg-white border border-[#FECACA]/70 flex items-center justify-center shrink-0 overflow-hidden p-0.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={studentCharacter}
                    alt="Karakter siswa"
                    className="w-10 h-10 object-contain"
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
            )}
          </div>

          {/* Bottom Student Account Menu */}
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
                  className="tka-modal-panel absolute bottom-full left-0 mb-2 w-60 bg-white border border-[#E2E8F0] rounded-2xl shadow-2xl p-3 z-50 space-y-2.5"
                >
                  <div className="px-2 py-1 border-b border-[#F1F5F9]">
                    <p className="text-xs font-extrabold text-[#0F172A] truncate">{cleanName}</p>
                    <p className="text-[11px] text-[#64748B] truncate">{currentUser.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] cursor-pointer"
                  >
                    <IconLogout className="w-3.5 h-3.5" />
                    <span>Keluar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogoutAll}
                    className="w-full py-1 text-[11px] font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                  >
                    Keluar dari semua perangkat
                  </button>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => setAccountMenuOpen((v) => !v)}
              aria-expanded={accountMenuOpen}
              aria-label="Menu akun siswa"
              className={`w-full rounded-2xl bg-[#F8FAFC] hover:bg-[#FEF2F2] border border-[#E2E8F0] hover:border-[#FECACA] p-2.5 flex items-center transition-colors cursor-pointer ${leftCollapsed ? 'justify-center' : 'gap-2.5 text-left'
                }`}
            >
              <span className="w-8 h-8 rounded-full bg-[#B91C1C] text-white font-extrabold text-xs inline-flex items-center justify-center shrink-0">
                {getInitials(cleanName)}
              </span>
              {!leftCollapsed && (
                <div className="min-w-0 leading-tight">
                  <p className="text-xs font-extrabold text-[#0F172A] truncate">{cleanName}</p>
                  <p className="text-[11px] text-[#64748B] truncate">{currentUser.email}</p>
                </div>
              )}
            </button>
          </div>
        </aside>

        {/* Main Student Content Area */}
        <div className="flex-1 min-w-0 lg:h-screen flex flex-col overflow-hidden">
          {isGuardianChildSession && authContext?.active_student && (
            <div className="shrink-0 bg-[#FFF5F5] border-b border-[#FECACA] px-4 sm:px-8 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="font-semibold text-[#0F172A]">
                Sedang mendampingi belajar:{' '}
                <strong className="text-[#B91C1C]">
                  {authContext.active_student.full_name} ({authContext.active_student.level_code} •{' '}
                  {authContext.active_student.grade_name})
                </strong>
              </p>
              <button
                type="button"
                onClick={handleBackToGuardian}
                className="font-extrabold text-[#B91C1C] hover:underline cursor-pointer"
              >
                ← Kembali ke dashboard orang tua
              </button>
            </div>
          )}
          {/* Desktop slim topbar: page title + notifications (lg+) */}
          <div className="hidden lg:flex shrink-0 h-16 items-center justify-between gap-4 px-9 xl:px-10 bg-white/80 backdrop-blur-md border-b border-[#F1E4E4]">
            <p className="text-sm font-extrabold text-[#0F172A] truncate">
              {studentNav.find((n) => isNavActive(n.href))?.label ?? 'Ruang Belajar'}
            </p>
            <div className="flex items-center gap-2.5 shrink-0">
              {studentProfile && (
                <Link
                  href="/lms/profil-ai"
                  className="inline-flex items-center px-3 py-1.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A] text-xs font-extrabold text-[#B45309] tabular-nums-mono"
                >
                  Skor {studentProfile.overallScore}
                </Link>
              )}
              <StudentNotificationBell
                items={studentMentoring.items}
                unreadCount={studentMentoring.unreadCount}
                onMarkAllSeen={() => void studentMentoring.markAllSeen()}
              />
            </div>
          </div>
          <div className="flex-1 min-h-0 lg:overflow-y-auto scroll-smooth tka-scroll">
            <main
              key={pathname}
              className="tka-enter w-full px-4 sm:px-6 lg:px-9 xl:px-10 py-5 sm:py-7 pb-28 lg:pb-10"
            >
              {children}
            </main>
          </div>
        </div>

        {/* Mobile & Tablet Sticky Bottom Tab Bar (< lg) */}
        <nav
          aria-label="Navigasi bawah siswa"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#F1E4E4] px-2 py-1.5"
        >
          <div className="grid grid-cols-4 gap-1 max-w-md mx-auto">
            {mobileTabs.map((item) => {
              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition-colors ${active ? 'bg-[#FEF2F2] text-[#B91C1C]' : 'text-[#64748B] hover:text-[#0F172A]'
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
  // 2. ADMIN & GURU MANAGEMENT SHELL (Dark Executive Sidebar + Master Data Submenu)
  // =========================================================================
  const isSuperAdmin = currentUser.role === 'super_admin';

  const masterSubNav: SubNavItem[] = [
    { href: '/cms/master/sekolah', label: 'Sekolah' },
    { href: '/cms/master/jenjang', label: 'Jenjang & Kelas' },
    { href: '/cms/master/mata-pelajaran', label: 'Mata Pelajaran' },
    { href: '/cms/master/tahun-ajaran', label: 'Tahun Ajaran' },
    { href: '/cms/master/sumber-data', label: 'Sumber Data & Impor' },
    ...(isSuperAdmin ? [{ href: '/cms/kelas', label: 'Kelas & Voucher' }] : []),
  ];

  const bankSoalSubNav: SubNavItem[] = isSuperAdmin
    ? [
        { href: '/cms/bank-soal', label: 'Daftar Soal' },
        { href: '/cms/bank-soal/tambah', label: 'Tambah Soal' },
        { href: '/cms/bank-soal/impor', label: 'Impor Soal' },
      ]
    : [
        { href: '/cms/bank-soal', label: 'Usulan Soal Saya' },
        { href: '/cms/bank-soal/tambah', label: 'Input Soal Baru' },
      ];

  const paketTryOutSubNav: SubNavItem[] = [
    { href: '/cms/paket-ujian', label: 'Daftar Paket' },
    { href: '/cms/paket-ujian/editor', label: 'Buat Paket' },
    { href: '/cms/paket-ujian/validasi', label: 'Validasi & Publikasi' },
    { href: '/cms/paket-ujian/akses', label: 'Hak Akses Peserta' },
    { href: '/cms/paket-ujian/aktivitas', label: 'Log Aktivitas CBT' },
    { href: '/cms/paket-ujian/hasil', label: 'Hasil & Evaluasi' },
  ];

  const isSubNavActive = (href: string) => {
    if (href === '/cms/bank-soal') {
      return (
        pathname === '/cms/bank-soal' ||
        pathname.startsWith('/cms/bank-soal/soal') ||
        (pathname.startsWith('/cms/bank-soal/') &&
          !pathname.startsWith('/cms/bank-soal/tambah') &&
          !pathname.startsWith('/cms/bank-soal/impor'))
      );
    }
    if (href === '/cms/paket-ujian') {
      return (
        pathname === '/cms/paket-ujian' ||
        (pathname.startsWith('/cms/paket-ujian/') &&
          !pathname.startsWith('/cms/paket-ujian/editor') &&
          !pathname.startsWith('/cms/paket-ujian/validasi') &&
          !pathname.startsWith('/cms/paket-ujian/akses') &&
          !pathname.startsWith('/cms/paket-ujian/aktivitas') &&
          !pathname.startsWith('/cms/paket-ujian/hasil'))
      );
    }
    return isNavActive(href);
  };

  const isGroupActive = (item: NavItem) => {
    if (!item.children) return isNavActive(item.href);
    return item.children.some((sub) => isSubNavActive(sub.href));
  };

  const adminNav: NavItem[] = isSuperAdmin
    ? [
        { href: '/cms', label: 'Ringkasan', icon: <IconChart className="w-4 h-4" /> },
        {
          href: '/cms/master/sekolah',
          label: 'Master Data',
          icon: <IconLayers className="w-4 h-4" />,
          children: masterSubNav,
        },
        {
          href: '/cms/bank-soal',
          label: 'Bank Soal',
          icon: <IconBook className="w-4 h-4" />,
          badge: pendingReviewQuestionsCount > 0 ? pendingReviewQuestionsCount : undefined,
          children: bankSoalSubNav,
        },
        {
          href: '/cms/paket-ujian',
          label: 'Paket Try Out',
          icon: <IconClipboard className="w-4 h-4" />,
          children: paketTryOutSubNav,
        },
        {
          href: '/cms/pembayaran',
          label: 'Pembayaran & Voucher',
          icon: <IconLayers className="w-4 h-4" />,
        },
        {
          href: '/cms/integrasi',
          label: 'Audit Integrasi',
          icon: <IconSparkles className="w-4 h-4" />,
        },
        { href: '/cms/siswa', label: 'Analitik Siswa', icon: <IconTarget className="w-4 h-4" /> },
        {
          href: '/cms/bimbingan',
          label: 'Konsultasi & Bimbingan',
          icon: <IconChat className="w-4 h-4" />,
          badge: pendingMentoringCount > 0 ? pendingMentoringCount : undefined,
        },
        {
          href: '/cms/honor',
          label: 'Honor & Ulasan',
          icon: <IconSparkles className="w-4 h-4" />,
        },
        {
          href: '/cms/pengguna',
          label: 'Akun & Guru',
          icon: <IconUsers className="w-4 h-4" />,
          badge: store.users.length,
        },
      ]
    : [
        { href: '/cms', label: 'Ringkasan', icon: <IconChart className="w-4 h-4" /> },
        { href: '/cms/siswa', label: 'Analitik Siswa', icon: <IconTarget className="w-4 h-4" /> },
        {
          href: '/cms/bimbingan',
          label: 'Konsultasi & Bimbingan',
          icon: <IconChat className="w-4 h-4" />,
          badge: pendingMentoringCount > 0 ? pendingMentoringCount : undefined,
        },
        {
          href: '/cms/bank-soal',
          label: 'Usulan Soal',
          icon: <IconBook className="w-4 h-4" />,
          children: bankSoalSubNav,
        },
        {
          href: '/cms/honor',
          label: 'Honor & Ulasan',
          icon: <IconSparkles className="w-4 h-4" />,
        },
        {
          href: '/cms/panduan',
          label: 'Panduan',
          icon: <IconBook className="w-4 h-4" />,
        },
      ];

  const activeNavLabel = (() => {
    const matchedMaster = masterSubNav.find((s) => isSubNavActive(s.href));
    if (matchedMaster) return `Master Data / ${matchedMaster.label}`;
    const matchedBank = bankSoalSubNav.find((s) => isSubNavActive(s.href));
    if (matchedBank) return `Bank Soal / ${matchedBank.label}`;
    const matchedPkg = paketTryOutSubNav.find((s) => isSubNavActive(s.href));
    if (matchedPkg) return `Paket Try Out / ${matchedPkg.label}`;
    return adminNav.find((n) => !n.children && isNavActive(n.href))?.label ?? 'Manajemen CMS';
  })();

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
          <Link href="/cms" className="flex items-center min-w-0">
            <BrandLogo size="sm" theme="dark" subtitle={activeNavLabel} />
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
                  className="flex items-center min-w-0"
                >
                  <BrandLogo size="sm" theme="dark" subtitle="Panel Manajemen" />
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
                  if (item.children && item.children.length > 0) {
                    const expanded = Boolean(openGroups[item.label]);
                    const groupActive = isGroupActive(item);
                    return (
                      <div key={item.label} className="space-y-1">
                        <button
                          type="button"
                          onClick={() => toggleMenuGroup(item.label)}
                          aria-expanded={expanded}
                          className={`w-full min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-colors cursor-pointer ${groupActive
                            ? 'bg-[#B91C1C] text-white font-bold'
                            : 'text-slate-300 font-medium hover:bg-white/10 hover:text-white'
                            }`}
                        >
                          <span className="flex items-center gap-2.5">
                            {item.icon}
                            <span>{item.label}</span>
                          </span>
                          <IconChevronDown
                            className={`w-4 h-4 transition-transform duration-200 ${expanded ? 'rotate-180' : ''
                              }`}
                          />
                        </button>
                        {expanded && (
                          <div className="ml-4 pl-3 border-l border-white/15 space-y-1 py-0.5">
                            {item.children.map((sub) => {
                              const subActive = isSubNavActive(sub.href);
                              return (
                                <Link
                                  key={sub.href}
                                  href={sub.href}
                                  onClick={() => setMobileLeftOpen(false)}
                                  className={`min-h-[40px] flex items-center px-3 py-2 rounded-lg text-xs transition-colors ${subActive
                                    ? 'bg-white/15 text-white font-extrabold'
                                    : 'text-slate-300 font-medium hover:bg-white/10 hover:text-white'
                                    }`}
                                >
                                  {sub.label}
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }
                  const active = isNavActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileLeftOpen(false)}
                      className={`min-h-[44px] flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-colors ${active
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
                          className={`px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums-mono ${active ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-200'
                            }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>

              <div className="pt-3 border-t border-white/10">
                <p className="text-xs font-bold text-white truncate">{cleanName}</p>
                <p className="text-[11px] text-slate-400 truncate">{currentUser.email}</p>
              </div>
            </div>

            <div className="pt-4 mt-4 border-t border-white/10">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/10 text-white hover:bg-white/15 cursor-pointer"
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
        className={`hidden lg:flex lg:flex-col shrink-0 bg-[#0F172A] text-white h-screen py-4 justify-between transition-[width,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${leftCollapsed ? 'w-[76px] px-2.5' : 'w-[248px] px-3.5'
          }`}
      >
        <div className="space-y-5 overflow-y-auto tka-scroll">
          <div
            className={`flex items-center ${leftCollapsed ? 'flex-col gap-2.5 justify-center' : 'justify-between px-1 gap-2'
              }`}
          >
            <Link href="/cms" title="GARUDACERDAS CMS" className="flex items-center min-w-0">
              <BrandLogo
                size="sm"
                theme="dark"
                showWordmark={!leftCollapsed}
                subtitle="Panel Manajemen"
              />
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
              if (item.children && item.children.length > 0) {
                const expanded = Boolean(openGroups[item.label]);
                const groupActive = isGroupActive(item);
                if (leftCollapsed) {
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      title={item.label}
                      aria-label={item.label}
                      className={`min-h-[42px] flex items-center justify-center rounded-xl transition-all ${groupActive
                        ? 'bg-[#B91C1C] text-white font-bold shadow-xs'
                        : 'text-slate-300 font-semibold hover:bg-white/10 hover:text-white'
                        }`}
                    >
                      {item.icon}
                    </Link>
                  );
                }

                return (
                  <div key={item.label} className="space-y-1">
                    <button
                      type="button"
                      onClick={() => toggleMenuGroup(item.label)}
                      aria-expanded={expanded}
                      className={`w-full min-h-[42px] flex items-center justify-between px-3 py-2 rounded-xl text-[13px] transition-all cursor-pointer ${groupActive
                        ? 'bg-[#B91C1C] text-white font-bold shadow-xs'
                        : 'text-slate-300 font-semibold hover:bg-white/10 hover:text-white'
                        }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        {item.icon}
                        <span className="truncate">{item.label}</span>
                      </span>
                      <span className="flex items-center gap-1.5 shrink-0">
                        {item.badge !== undefined && (
                          <span
                            className={`px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums-mono ${
                              groupActive ? 'bg-white/20 text-white' : 'bg-[#D97706] text-white'
                            }`}
                          >
                            {item.badge}
                          </span>
                        )}
                        <IconChevronDown
                          className={`w-4 h-4 shrink-0 transition-transform duration-200 ${expanded ? 'rotate-180' : ''
                            }`}
                        />
                      </span>
                    </button>

                    {expanded && (
                      <div className="ml-3.5 pl-3 border-l border-white/15 space-y-0.5 py-0.5">
                        {item.children.map((sub) => {
                          const subActive = isSubNavActive(sub.href);
                          return (
                            <Link
                              key={sub.href}
                              href={sub.href}
                              aria-current={subActive ? 'page' : undefined}
                              className={`min-h-[36px] flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] transition-colors ${subActive
                                ? 'bg-white/15 text-white font-extrabold'
                                : 'text-slate-300 font-medium hover:bg-white/10 hover:text-white'
                                }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full shrink-0 ${subActive ? 'bg-[#FCA5A5]' : 'bg-slate-500'
                                  }`}
                                aria-hidden="true"
                              />
                              <span className="truncate">{sub.label}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }

              const active = isNavActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  title={leftCollapsed ? item.label : undefined}
                  aria-label={leftCollapsed ? item.label : undefined}
                  className={`min-h-[42px] flex items-center rounded-xl text-[13px] transition-all relative ${leftCollapsed ? 'justify-center px-0' : 'justify-between px-3 py-2'
                    } ${active
                      ? 'bg-[#B91C1C] text-white font-bold shadow-xs'
                      : 'text-slate-300 font-semibold hover:bg-white/10 hover:text-white'
                    }`}
                >
                  <span className={`flex items-center ${leftCollapsed ? 'justify-center' : 'gap-2.5 min-w-0'}`}>
                    {item.icon}
                    {!leftCollapsed && <span className="truncate">{item.label}</span>}
                    {leftCollapsed && item.badgeTone === 'alert' && item.badge !== undefined && (
                      <span className="absolute top-1.5 right-2 w-2.5 h-2.5 rounded-full bg-[#B91C1C] ring-2 ring-white" aria-hidden="true" />
                    )}
                  </span>
                  {!leftCollapsed && item.badge !== undefined && (
                    <span
                      className={`px-2 py-0.5 text-[11px] font-bold rounded-full tabular-nums-mono ${active ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-300'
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
                href="/cms/bank-soal/tambah"
                className="tka-btn w-full min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold px-3 py-2 inline-flex items-center justify-center gap-2"
              >
                <IconPlus className="w-4 h-4 text-[#FDE68A]" />
                <span>Input Soal Baru</span>
              </Link>
            </div>
          )}
        </div>

        {/* Bottom Account Menu */}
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
                className="tka-modal-panel absolute bottom-full left-0 mb-2 w-60 bg-white text-[#0F172A] border border-[#E2E8F0] rounded-2xl shadow-2xl p-3 z-50 space-y-2.5"
              >
                <div className="px-2 py-1 border-b border-[#F1F5F9]">
                  <p className="text-xs font-extrabold text-[#0F172A] truncate">{cleanName}</p>
                  <p className="text-[11px] text-[#64748B] truncate">{currentUser.email}</p>
                  <p className="text-[11px] font-bold text-[#B91C1C] mt-0.5">{labelRole(currentUser.role)}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] cursor-pointer"
                >
                  <IconLogout className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </>
          )}

          <button
            type="button"
            onClick={() => setAccountMenuOpen((v) => !v)}
            aria-expanded={accountMenuOpen}
            className={`w-full rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 p-2.5 flex items-center transition-colors cursor-pointer ${leftCollapsed ? 'justify-center' : 'gap-2.5 text-left'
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

          <div className="flex items-center gap-2.5">
            {isSuperAdmin && pendingReviewQuestionsCount > 0 && (
              <Link
                href="/cms/bank-soal?status=IN_REVIEW"
                className="min-h-[38px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FFFBEB] hover:bg-[#FEF3C7] border border-[#FDE68A] text-xs font-extrabold text-[#B45309] transition-colors"
              >
                <span className="w-2 h-2 rounded-full bg-[#D97706] animate-pulse" aria-hidden="true" />
                <span>{pendingReviewQuestionsCount} Usulan Soal Review</span>
              </Link>
            )}
            {pendingMentoringCount > 0 && (
              <Link
                href="/cms/bimbingan"
                className="inline-flex min-h-[36px] items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] text-xs font-extrabold text-[#B91C1C]"
              >
                <span className="w-2 h-2 rounded-full bg-[#B91C1C] animate-pulse" />
                <span>{pendingMentoringCount} Permintaan Konsultasi</span>
              </Link>
            )}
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
        </div>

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
