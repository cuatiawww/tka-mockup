'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { BrandMark } from '@/components/AppShell';
import { GarudaMascot } from '@/components/GarudaMascot';
import { LottieBadge, type LottieAssetName } from '@/components/LottieBadge';
import { IconAlert, IconCheck, IconClock, IconSearch, IconShield } from '@/components/Icons';
import {
  computeAgeYears,
  createChildProfile,
  evaluatePasswordStrength,
  FALLBACK_GRADES,
  FALLBACK_LEVELS,
  fetchRegistrationGrades,
  fetchRegistrationLevels,
  fetchRegistrationSchools,
  formatIndonesianDate,
  isValidEmail,
  MINOR_AGE_THRESHOLD,
  normalizePhonePreview,
  resendGuardianInvite,
  resendVerificationEmail,
  submitRegistration,
  verifyEmailToken,
  type DevPreviewLinks,
  type GradeItem,
  type GuardianRelationship,
  type LevelItem,
  type SchoolItem,
} from '@/lib/registration-api';

type ScreenMode =
  | 'ENTRY'
  | 'STUDENT_STEP_1'
  | 'STUDENT_STEP_2'
  | 'STUDENT_STEP_3'
  | 'GUARDIAN_STEP_1'
  | 'VERIFY_EMAIL'
  | 'GUARDIAN_STEP_2'
  | 'WAITING_CONSENT'
  | 'COMPLETE';

const LEVEL_CARDS: Array<{
  code: 'SD' | 'SMP' | 'SMA';
  title: string;
  subtitle: string;
  asset: string;
  lottie: LottieAssetName;
  delayClass: string;
}> = [
  {
    code: 'SD',
    title: 'SD',
    subtitle: 'Daftar melalui orang tua / wali',
    asset: '/assets/characters/student-sd.svg',
    lottie: 'books',
    delayClass: 'gc-float',
  },
  {
    code: 'SMP',
    title: 'SMP',
    subtitle: 'Daftar sebagai siswa',
    asset: '/assets/characters/student-smp.svg',
    lottie: 'lightbulb',
    delayClass: 'gc-float-delayed',
  },
  {
    code: 'SMA',
    title: 'SMA',
    subtitle: 'Daftar sebagai siswa',
    asset: '/assets/characters/student-sma.svg',
    lottie: 'grad-cap',
    delayClass: 'gc-float-slow',
  },
];

const RELATIONSHIP_OPTIONS: Array<{ value: GuardianRelationship; label: string; hint: string }> = [
  { value: 'FATHER', label: 'Ayah', hint: 'Langsung aktif setelah verifikasi' },
  { value: 'MOTHER', label: 'Ibu', hint: 'Langsung aktif setelah verifikasi' },
  { value: 'LEGAL_GUARDIAN', label: 'Wali Legal', hint: 'Langsung aktif setelah verifikasi' },
  { value: 'OTHER', label: 'Lainnya (perlu tinjauan admin)', hint: 'Status hubungan ditinjau admin pusat' },
];

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

interface SchoolPickerProps {
  levelId: string;
  selectedSchool: SchoolItem | null;
  onSelectSchool: (school: SchoolItem | null) => void;
  useManualRequest: boolean;
  onToggleManualRequest: (v: boolean) => void;
  requestName: string;
  onRequestNameChange: (v: string) => void;
  requestCity: string;
  onRequestCityChange: (v: string) => void;
}

function SchoolSearchPicker({
  levelId,
  selectedSchool,
  onSelectSchool,
  useManualRequest,
  onToggleManualRequest,
  requestName,
  onRequestNameChange,
  requestCity,
  onRequestCityChange,
}: SchoolPickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SchoolItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!levelId || useManualRequest) return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoading(true);
      const res = await fetchRegistrationSchools(levelId, query, 1, 8);
      if (active) {
        setResults(res.items);
        setLoading(false);
      }
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [levelId, query, useManualRequest]);

  return (
    <div className="space-y-2">
      {!useManualRequest ? (
        <div className="relative">
          <div className="relative">
            <IconSearch className="w-4 h-4 text-[#94A3B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={
                selectedSchool
                  ? `${selectedSchool.name}${selectedSchool.npsn ? ` (${selectedSchool.npsn})` : ''}`
                  : query
              }
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                if (selectedSchool) onSelectSchool(null);
                setQuery(e.target.value);
                setOpen(true);
              }}
              placeholder="Cari nama sekolah atau NPSN..."
              className="w-full min-h-[46px] pl-10 pr-10 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C] transition-colors"
            />
            {selectedSchool && (
              <button
                type="button"
                onClick={() => {
                  onSelectSchool(null);
                  setQuery('');
                  setOpen(true);
                }}
                aria-label="Hapus pilihan sekolah"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#64748B] hover:text-[#B91C1C] cursor-pointer"
              >
                ✕
              </button>
            )}
          </div>

          {open && !selectedSchool && (
            <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-[#E2E8F0] bg-white shadow-lg max-h-56 overflow-y-auto">
              {loading ? (
                <p className="px-4 py-3 text-xs text-[#64748B]">Mencari sekolah...</p>
              ) : results.length === 0 ? (
                <div className="px-4 py-3 text-xs text-[#64748B]">
                  Sekolah tidak ditemukan.
                </div>
              ) : (
                results.map((school) => (
                  <button
                    key={school.id}
                    type="button"
                    onClick={() => {
                      onSelectSchool(school);
                      setQuery('');
                      setOpen(false);
                    }}
                    className="w-full text-left px-4 py-2.5 hover:bg-[#FEF2F2] transition-colors border-b border-[#F1F5F9] last:border-b-0 cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-[#0F172A]">{school.name}</p>
                    <p className="text-[11px] text-[#64748B]">
                      {school.npsn ? `NPSN ${school.npsn} • ` : ''}
                      {school.city}, {school.province}
                    </p>
                  </button>
                ))
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onSelectSchool(null);
              onToggleManualRequest(true);
              setOpen(false);
            }}
            className="mt-1.5 inline-flex items-center text-xs font-bold text-[#B91C1C] hover:underline cursor-pointer"
          >
            Sekolah belum terdaftar?
          </button>
        </div>
      ) : (
        <div className="pl-3.5 border-l-2 border-[#B91C1C] space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#B91C1C]">Ajukan sekolah baru</span>
            <button
              type="button"
              onClick={() => {
                onToggleManualRequest(false);
                onRequestNameChange('');
                onRequestCityChange('');
              }}
              className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] underline cursor-pointer"
            >
              Pilih dari daftar
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={requestName}
              onChange={(e) => onRequestNameChange(e.target.value)}
              placeholder="Nama sekolah (wajib)"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
            />
            <input
              type="text"
              value={requestCity}
              onChange={(e) => onRequestCityChange(e.target.value)}
              placeholder="Kota / Kabupaten (opsional)"
              className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
            />
          </div>
          <p className="text-[11px] text-[#64748B]">
            Status pengajuan ditinjau admin pusat dan tidak menghalangi aktivasi akun.
          </p>
        </div>
      )}
    </div>
  );
}

export function RegistrationWizard() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [levels, setLevels] = useState<LevelItem[]>(FALLBACK_LEVELS);
  const [grades, setGrades] = useState<GradeItem[]>(FALLBACK_GRADES);

  const [screen, setScreen] = useState<ScreenMode>('ENTRY');
  const [selectedLevelCode, setSelectedLevelCode] = useState<'SD' | 'SMP' | 'SMA' | null>(() => {
    const param = searchParams.get('jenjang');
    if (param === 'SD') return 'SD';
    if (param === 'SMP') return 'SMP';
    if (param === 'SMA' || param === 'SMA_SMK') return 'SMA';
    return null;
  });

  // Account credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [showTermsBox, setShowTermsBox] = useState(false);

  // Guardian Step 1
  const [guardianFullName, setGuardianFullName] = useState('');
  const [guardianAuthToken, setGuardianAuthToken] = useState<string | null>(null);

  // Student Profile
  const [studentFullName, setStudentFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [selectedSchool, setSelectedSchool] = useState<SchoolItem | null>(null);
  const [useManualSchool, setUseManualSchool] = useState(false);
  const [schoolReqName, setSchoolReqName] = useState('');
  const [schoolReqCity, setSchoolReqCity] = useState('');
  const [guardianEmail, setGuardianEmail] = useState('');
  const [coreConsentAccepted, setCoreConsentAccepted] = useState(false);

  // Guardian Step 2
  const [childLevelCode, setChildLevelCode] = useState<'SD' | 'SMP' | 'SMA'>('SD');
  const [relationship, setRelationship] = useState<GuardianRelationship>('MOTHER');
  const [addedChildren, setAddedChildren] = useState<
    Array<{ id: string; name: string; level: string; grade: string; status: string; linkStatus: string }>
  >([]);

  // Flow & Feedback
  const [activeFlow, setActiveFlow] = useState<'STUDENT_SELF' | 'GUARDIAN_FIRST'>('STUDENT_SELF');
  const [devPreview, setDevPreview] = useState<DevPreviewLinks | null>(null);
  const [verifiedStudentId, setVerifiedStudentId] = useState<string | null>(null);
  const [studentAuthToken, setStudentAuthToken] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    let active = true;
    fetchRegistrationLevels().then((res) => {
      if (!active) return;
      setLevels(res.items);
    });
    return () => {
      active = false;
    };
  }, []);

  const activeLevelObj = useMemo(() => {
    const code = screen === 'GUARDIAN_STEP_2' ? childLevelCode : selectedLevelCode;
    return levels.find((l) => l.code === code) || null;
  }, [levels, screen, childLevelCode, selectedLevelCode]);

  useEffect(() => {
    if (!activeLevelObj) return;
    let active = true;
    fetchRegistrationGrades(activeLevelObj.id).then((res) => {
      if (!active) return;
      setGrades(res.items);
      setGradeId((prev) => (res.items.some((g) => g.id === prev) ? prev : res.items[0]?.id || ''));
    });
    return () => {
      active = false;
    };
  }, [activeLevelObj]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const pwStrength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const computedAge = useMemo(() => computeAgeYears(birthDate), [birthDate]);
  const isMinor = computedAge !== null && computedAge >= 0 && computedAge < MINOR_AGE_THRESHOLD;
  const isAdult = computedAge !== null && computedAge >= MINOR_AGE_THRESHOLD;
  const todayIso = useMemo(() => new Date().toISOString().split('T')[0], []);
  const selectedGradeObj = useMemo(() => grades.find((g) => g.id === gradeId) || null, [grades, gradeId]);

  const clearFeedback = () => {
    setError(null);
    setNotice(null);
  };

  // --- Handlers ---

  const handleEntryContinue = () => {
    clearFeedback();
    if (!selectedLevelCode) return;
    if (selectedLevelCode === 'SD') {
      setActiveFlow('GUARDIAN_FIRST');
      setChildLevelCode('SD');
      setScreen('GUARDIAN_STEP_1');
    } else {
      setActiveFlow('STUDENT_SELF');
      setScreen('STUDENT_STEP_1');
    }
  };

  const handleStudentStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (!isValidEmail(email)) {
      setError('Masukkan alamat email yang valid.');
      return;
    }
    if (!pwStrength.valid) {
      setError('Password minimal 12 karakter dan tidak boleh menggunakan kata sandi umum.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi password belum sama dengan password.');
      return;
    }
    if (!termsAccepted) {
      setError('Centang persetujuan Syarat Layanan untuk melanjutkan.');
      return;
    }
    setScreen('STUDENT_STEP_2');
  };

  const handleStudentStep2Next = (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (studentFullName.trim().length < 2) {
      setError('Nama lengkap wajib diisi (minimal 2 karakter).');
      return;
    }
    if (!birthDate || computedAge === null || computedAge < 0) {
      setError('Masukkan tanggal lahir yang valid (tidak boleh di masa depan).');
      return;
    }
    if (!activeLevelObj || !selectedGradeObj || selectedGradeObj.level_id !== activeLevelObj.id) {
      setError('Pilih kelas yang sesuai dengan jenjang.');
      return;
    }
    if (!selectedSchool && (!useManualSchool || schoolReqName.trim().length < 2)) {
      setError('Pilih sekolah dari daftar atau ajukan nama sekolah baru.');
      return;
    }
    if (isMinor) {
      if (!isValidEmail(guardianEmail)) {
        setError('Masukkan alamat email orang tua/wali yang valid.');
        return;
      }
      if (guardianEmail.trim().toLowerCase() === email.trim().toLowerCase()) {
        setError('Gunakan alamat email orang tua atau wali yang berbeda.');
        return;
      }
    } else if (!coreConsentAccepted) {
      setError('Centang persetujuan pemrosesan data inti untuk melanjutkan.');
      return;
    }

    setScreen('STUDENT_STEP_3');
  };

  const handleFinalStudentSubmit = async () => {
    clearFeedback();
    if (!activeLevelObj || !selectedGradeObj) return;

    setSubmitting(true);
    try {
      const res = await submitRegistration({
        flow: 'STUDENT_SELF',
        email: email.trim().toLowerCase(),
        password,
        phone: normalizePhonePreview(phone) || undefined,
        terms_accepted: termsAccepted,
        student_profile: {
          full_name: studentFullName.trim(),
          birth_date: birthDate,
          level_id: activeLevelObj.id,
          grade_id: selectedGradeObj.id,
          school_id: selectedSchool ? selectedSchool.id : null,
          school_request:
            !selectedSchool && useManualSchool
              ? { name: schoolReqName.trim(), city: schoolReqCity.trim() || undefined }
              : null,
          guardian_email: isMinor ? guardianEmail.trim().toLowerCase() : null,
          core_consent_accepted: isAdult ? coreConsentAccepted : false,
        },
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setDevPreview(res.data.dev_preview ?? null);
      setNotice(res.data.message);
      setResendCooldown(30);
      setScreen('VERIFY_EMAIL');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuardianStep1Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (guardianFullName.trim().length < 2) {
      setError('Nama lengkap orang tua/wali wajib diisi (minimal 2 karakter).');
      return;
    }
    if (!isValidEmail(email)) {
      setError('Masukkan alamat email yang valid.');
      return;
    }
    if (!pwStrength.valid) {
      setError('Password minimal 12 karakter dan tidak boleh menggunakan kata sandi umum.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Konfirmasi password belum sama dengan password.');
      return;
    }
    if (!termsAccepted) {
      setError('Centang persetujuan Syarat Layanan untuk membuat akun wali.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitRegistration({
        flow: 'GUARDIAN_FIRST',
        email: email.trim().toLowerCase(),
        password,
        phone: normalizePhonePreview(phone) || undefined,
        terms_accepted: termsAccepted,
        guardian_full_name: guardianFullName.trim(),
      });

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setDevPreview(res.data.dev_preview ?? null);
      setNotice(res.data.message);
      setResendCooldown(30);
      setScreen('VERIFY_EMAIL');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSimulatedVerifyNow = async () => {
    clearFeedback();
    if (!devPreview?.verify_token) return;

    setSubmitting(true);
    try {
      const res = await verifyEmailToken(devPreview.verify_token);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      if (activeFlow === 'GUARDIAN_FIRST' || res.data.roles.includes('GUARDIAN')) {
        setGuardianAuthToken(res.data.access_token);
        setNotice('Email orang tua/wali terverifikasi! Lanjutkan dengan menambahkan profil anak.');
        setScreen('GUARDIAN_STEP_2');
      } else if (res.data.requires_guardian_consent) {
        setStudentAuthToken(res.data.access_token);
        setVerifiedStudentId(res.data.student_profile_id ?? devPreview.student_profile_id ?? null);
        setNotice(res.data.message);
        setScreen('WAITING_CONSENT');
      } else {
        setNotice(res.data.message);
        setScreen('COMPLETE');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerify = async () => {
    if (resendCooldown > 0) return;
    clearFeedback();
    const res = await resendVerificationEmail(email);
    if (res.dev_preview?.verify_token) {
      setDevPreview((prev) => ({ ...prev, ...res.dev_preview }));
    }
    setNotice('Tautan verifikasi baru telah dikirim. Tautan lama otomatis dinonaktifkan.');
    setResendCooldown(30);
  };

  const handleResendInvite = async () => {
    if (resendCooldown > 0) return;
    clearFeedback();
    const res = await resendGuardianInvite(
      verifiedStudentId || devPreview?.student_profile_id || 'local-student',
      guardianEmail,
      studentAuthToken
    );
    if (res.dev_preview?.guardian_invite_token) {
      setDevPreview((prev) => ({ ...prev, ...res.dev_preview }));
    }
    setNotice(res.message);
    setResendCooldown(30);
  };

  const handleAddChildSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (studentFullName.trim().length < 2) {
      setError('Nama lengkap anak wajib diisi (minimal 2 karakter).');
      return;
    }
    if (!birthDate || computedAge === null || computedAge < 0) {
      setError('Masukkan tanggal lahir anak yang valid.');
      return;
    }
    if (!activeLevelObj || !selectedGradeObj || selectedGradeObj.level_id !== activeLevelObj.id) {
      setError('Pilih kelas yang sesuai dengan jenjang.');
      return;
    }
    if (!selectedSchool && (!useManualSchool || schoolReqName.trim().length < 2)) {
      setError('Pilih sekolah anak dari daftar atau ajukan nama sekolah.');
      return;
    }
    if (!coreConsentAccepted) {
      setError('Centang persetujuan pemrosesan data anak untuk menyimpan profil.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createChildProfile(
        {
          full_name: studentFullName.trim(),
          birth_date: birthDate,
          level_id: activeLevelObj.id,
          grade_id: selectedGradeObj.id,
          school_id: selectedSchool ? selectedSchool.id : null,
          school_request:
            !selectedSchool && useManualSchool
              ? { name: schoolReqName.trim(), city: schoolReqCity.trim() || undefined }
              : null,
          relationship,
          core_consent_accepted: coreConsentAccepted,
        },
        guardianAuthToken
      );

      if (!res.ok) {
        setError(res.error);
        return;
      }

      setAddedChildren((prev) => [
        ...prev,
        {
          id: res.data.student_profile_id,
          name: studentFullName.trim(),
          level: activeLevelObj.name,
          grade: selectedGradeObj.name,
          status: res.data.student_status,
          linkStatus: res.data.link_status,
        },
      ]);
      setStudentFullName('');
      setBirthDate('');
      setSelectedSchool(null);
      setUseManualSchool(false);
      setSchoolReqName('');
      setSchoolReqCity('');
      setCoreConsentAccepted(false);
      setNotice(res.data.message);
      setScreen('COMPLETE');
    } finally {
      setSubmitting(false);
    }
  };

  // --- Clean Stepper UI ---

  const renderStepper = (steps: Array<{ n: number; label: string }>, activeStep: number) => (
    <nav aria-label="Tahap pendaftaran" className="flex flex-wrap items-center justify-center gap-y-2 gap-x-2 sm:gap-x-4 mb-8">
      {steps.map((item, idx) => {
        const done = item.n < activeStep;
        const active = item.n === activeStep;
        return (
          <React.Fragment key={item.n}>
            <div className="flex items-center gap-2">
              <span
                className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold transition-colors ${
                  done
                    ? 'bg-[#0F766E] text-white'
                    : active
                      ? 'bg-[#B91C1C] text-white ring-4 ring-[#FEE2E2]'
                      : 'bg-white border border-[#CBD5E1] text-[#64748B]'
                }`}
              >
                {done ? <IconCheck className="w-3.5 h-3.5" /> : item.n}
              </span>
              <span
                className={`text-xs sm:text-sm font-bold whitespace-nowrap ${
                  active ? 'text-[#B91C1C]' : done ? 'text-[#0F766E]' : 'text-[#64748B]'
                }`}
              >
                {item.label}
              </span>
            </div>
            {idx < steps.length - 1 && (
              <div
                className={`hidden sm:block w-12 h-0.5 rounded-full ${
                  done ? 'bg-[#0F766E]' : 'bg-[#E2E8F0]'
                }`}
              />
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen w-full flex flex-col bg-gradient-to-b from-[#FFF6F6] via-[#FFFBFB] to-white text-[#0F172A] overflow-x-hidden">
      {/* Clean Responsive Top Bar — never overflows or clips */}
      <header className="w-full bg-white/95 backdrop-blur border-b border-[#F1E4E4] sticky top-0 z-40">
        <div className="w-full max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 shrink-0">
            <BrandMark />
            <span className="font-extrabold text-[15px] tracking-tight text-[#0F172A]">
              GARUDACERDAS
            </span>
          </Link>

          <div className="flex items-center gap-4 sm:gap-6 shrink-0">
            <Link
              href="/tentang"
              className="hidden sm:inline-flex text-xs sm:text-sm font-semibold text-[#475569] hover:text-[#B91C1C] whitespace-nowrap"
            >
              Tentang Sistem
            </Link>
            <div className="text-xs sm:text-sm text-[#64748B] flex items-center gap-1.5 whitespace-nowrap">
              <span className="hidden sm:inline">Sudah punya akun?</span>
              <Link
                href="/login"
                className="font-extrabold text-[#B91C1C] hover:underline"
              >
                Masuk
              </Link>
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-8 py-8 sm:py-12 flex flex-col justify-center">
        {/* Global Alerts */}
        {error && (
          <div
            role="alert"
            className="mb-6 w-full max-w-3xl mx-auto flex items-start gap-2.5 rounded-2xl bg-[#FEF2F2] text-[#B91C1C] px-4 py-3 text-sm font-medium"
          >
            <IconAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {notice && !error && screen !== 'VERIFY_EMAIL' && screen !== 'WAITING_CONSENT' && (
          <div className="mb-6 w-full max-w-3xl mx-auto flex items-start gap-2.5 rounded-2xl bg-[#ECFDF5] text-[#0F766E] px-4 py-3 text-sm font-medium">
            <IconCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {/* ============================================================
            SCREEN 14.1 — ENTRY POINT PEMILIHAN JENJANG
           ============================================================ */}
        {screen === 'ENTRY' && (
          <section className="w-full max-w-4xl mx-auto">
            <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-6 mb-10">
              <div className="text-center sm:text-left space-y-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                  <LottieBadge name="sparkles" className="w-5 h-5" />
                  <span>Mulai Perjalanan Try Out TKA</span>
                </div>
                <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0F172A]">
                  Daftar Garuda Cerdas
                </h1>
                <p className="text-sm sm:text-base text-[#475569]">
                  Pilih jenjang pendidikanmu untuk melanjutkan pendaftaran.
                </p>
              </div>
              <div className="shrink-0">
                <GarudaMascot size="md" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
              {LEVEL_CARDS.map((card) => {
                const isSelected = selectedLevelCode === card.code;
                return (
                  <button
                    key={card.code}
                    type="button"
                    onClick={() => {
                      clearFeedback();
                      setSelectedLevelCode(card.code);
                    }}
                    className={`group relative rounded-3xl px-6 py-7 text-center transition-all duration-200 cursor-pointer border-2 ${
                      isSelected
                        ? 'bg-white border-[#B91C1C] shadow-lg shadow-[#B91C1C]/10 -translate-y-1'
                        : 'bg-white/95 border-[#ECE4E4] hover:border-[#FCA5A5] hover:shadow-md hover:-translate-y-0.5'
                    }`}
                  >
                    <span
                      className={`absolute top-4 right-4 w-7 h-7 rounded-full flex items-center justify-center transition-all ${
                        isSelected
                          ? 'bg-[#B91C1C] text-white scale-100'
                          : 'bg-[#F1F5F9] text-transparent scale-90 group-hover:bg-[#FEE2E2]'
                      }`}
                    >
                      <IconCheck className="w-4 h-4" />
                    </span>

                    <div className="absolute top-4 left-4">
                      <LottieBadge name={card.lottie} className="w-7 h-7" />
                    </div>

                    <div className="flex justify-center pt-3 pb-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={card.asset}
                        alt={`Karakter siswa ${card.title}`}
                        className={`w-24 h-28 object-contain ${card.delayClass} group-hover:scale-105 transition-transform`}
                      />
                    </div>

                    <h2 className="text-2xl font-extrabold text-[#0F172A] mt-2">{card.title}</h2>
                    <p className="text-sm font-medium text-[#64748B] mt-1">{card.subtitle}</p>
                  </button>
                );
              })}
            </div>

            <div className="mt-9 flex flex-col items-center gap-3">
              <button
                type="button"
                disabled={!selectedLevelCode}
                onClick={handleEntryContinue}
                className="tka-btn min-h-[50px] w-full sm:w-72 px-8 py-3 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-45 disabled:cursor-not-allowed text-white font-extrabold text-sm shadow-md shadow-[#B91C1C]/20 cursor-pointer"
              >
                Lanjutkan
              </button>
              <Link href="/" className="text-sm font-bold text-[#64748B] hover:text-[#0F172A]">
                Kembali
              </Link>
              <p className="pt-2 text-xs text-[#64748B] text-center">
                Menerima undangan orang tua/wali SMP/SMA?{' '}
                <Link
                  href="/register/guardian-invite"
                  className="font-bold text-[#B91C1C] hover:underline"
                >
                  Buka konfirmasi undangan
                </Link>
              </p>
            </div>
          </section>
        )}

        {/* ============================================================
            SCREEN 14.2 — LANGKAH 1 DARI 3: BUAT AKUN SISWA (SMP/SMA)
           ============================================================ */}
        {screen === 'STUDENT_STEP_1' && (
          <section className="w-full max-w-5xl mx-auto">
            {renderStepper(
              [
                { n: 1, label: 'Akun' },
                { n: 2, label: 'Profil Akademik' },
                { n: 3, label: 'Konfirmasi' },
              ],
              1
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Left Form Surface — clean, single card, no nested boxes */}
              <div className="lg:col-span-7 bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-6 sm:p-8">
                <div className="mb-6">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C] mb-1">
                    Jenjang {selectedLevelCode} • Langkah 1 dari 3
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                    Buat akun siswa
                  </h1>
                </div>

                <form onSubmit={handleStudentStep1Next} className="space-y-4" noValidate>
                  <div>
                    <label htmlFor="s1-email" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Email <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="s1-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="siswa@example.com"
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    />
                  </div>

                  <div>
                    <label htmlFor="s1-pw" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Password <span className="text-[#B91C1C]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="s1-pw"
                        type={showPw ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimal 12 karakter"
                        className="w-full min-h-[46px] pl-4 pr-11 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((v) => !v)}
                        aria-label="Tampilkan atau sembunyikan password"
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        <EyeIcon visible={showPw} />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center gap-3">
                      <div className="flex-1 grid grid-cols-4 gap-1.5">
                        {[1, 2, 3, 4].map((seg) => (
                          <div
                            key={seg}
                            className={`h-1.5 rounded-full transition-colors ${
                              pwStrength.score >= seg
                                ? pwStrength.score >= 3
                                  ? 'bg-[#0F766E]'
                                  : pwStrength.score === 2
                                    ? 'bg-[#D97706]'
                                    : 'bg-[#DC2626]'
                                : 'bg-[#E2E8F0]'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[11px] font-bold text-[#64748B] shrink-0">
                        {pwStrength.label}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="s1-cpw" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Konfirmasi Password <span className="text-[#B91C1C]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="s1-cpw"
                        type={showConfirmPw ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Ulangi password"
                        className="w-full min-h-[46px] pl-4 pr-11 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPw((v) => !v)}
                        aria-label="Tampilkan atau sembunyikan konfirmasi password"
                        className="absolute right-3.5 top-1/2 -translate-y-1/2 text-[#64748B] hover:text-[#0F172A] cursor-pointer"
                      >
                        <EyeIcon visible={showConfirmPw} />
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="s1-phone" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Nomor HP <span className="font-normal text-[#94A3B8]">(opsional)</span>
                    </label>
                    <input
                      id="s1-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="081234567890"
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    />
                    {phone.trim() && (
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        Nomor tersimpan: <span className="font-bold text-[#0F172A]">{normalizePhonePreview(phone)}</span>
                      </p>
                    )}
                  </div>

                  <div className="pt-1 space-y-2">
                    <label className="flex items-start gap-2.5 text-sm text-[#334155] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={termsAccepted}
                        onChange={(e) => setTermsAccepted(e.target.checked)}
                        className="w-4 h-4 mt-0.5 accent-[#B91C1C] shrink-0"
                      />
                      <span>
                        Saya menyetujui{' '}
                        <button
                          type="button"
                          onClick={() => setShowTermsBox((v) => !v)}
                          className="font-bold text-[#B91C1C] underline cursor-pointer"
                        >
                          Syarat Layanan
                        </button>{' '}
                        Garuda Cerdas
                      </span>
                    </label>
                    {showTermsBox && (
                      <p className="text-xs text-[#64748B] pl-6 leading-relaxed">
                        Data digunakan khusus untuk layanan try out TKA, verifikasi akun, dan perlindungan data siswa. Persetujuan analisis profil belajar bersifat terpisah saat fitur digunakan.
                      </p>
                    )}
                  </div>

                  <div className="pt-4 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        setScreen('ENTRY');
                      }}
                      className="min-h-[46px] px-5 py-2.5 rounded-full text-sm font-bold text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                    >
                      ← Kembali
                    </button>
                    <button
                      type="submit"
                      className="tka-btn min-h-[46px] px-8 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold cursor-pointer shadow-sm"
                    >
                      Lanjutkan
                    </button>
                  </div>
                </form>
              </div>

              {/* Right Companion — OPEN ON CANVAS, ZERO CARD BORDERS (matches PDF Page 14) */}
              <aside className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-left space-y-5 px-2">
                <div className="relative self-center">
                  <GarudaMascot size="lg" />
                  <div className="absolute -bottom-1 -right-2">
                    <LottieBadge name="books" className="w-11 h-11" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-2xl font-extrabold text-[#0F172A] leading-snug">
                    Siap memulai perjalanan belajar?
                  </h2>
                  <p className="text-sm text-[#64748B] leading-relaxed">
                    Tidak perlu NIK, NISN, atau foto KTP saat mendaftar. Data akun dan kata sandi Anda terlindungi dengan enkripsi keamanan tingkat tinggi.
                  </p>
                </div>
                <ul className="space-y-2 text-xs text-[#475569] text-left">
                  <li className={`flex items-center gap-2 ${pwStrength.lengthOk ? 'text-[#0F766E] font-bold' : ''}`}>
                    <span className="w-4 text-center">{pwStrength.lengthOk ? '✓' : '•'}</span>
                    Minimal 12 karakter
                  </li>
                  <li className={`flex items-center gap-2 ${pwStrength.notCommon ? 'text-[#0F766E] font-bold' : ''}`}>
                    <span className="w-4 text-center">{pwStrength.notCommon ? '✓' : '•'}</span>
                    Bukan kata sandi umum
                  </li>
                  <li
                    className={`flex items-center gap-2 ${
                      confirmPassword && password === confirmPassword ? 'text-[#0F766E] font-bold' : ''
                    }`}
                  >
                    <span className="w-4 text-center">
                      {confirmPassword && password === confirmPassword ? '✓' : '•'}
                    </span>
                    Konfirmasi password sesuai
                  </li>
                </ul>
              </aside>
            </div>
          </section>
        )}

        {/* ============================================================
            SCREEN 14.3 — LANGKAH 2 DARI 3: PROFIL AKADEMIK SISWA
           ============================================================ */}
        {screen === 'STUDENT_STEP_2' && (
          <section className="w-full max-w-4xl mx-auto">
            {renderStepper(
              [
                { n: 1, label: 'Akun' },
                { n: 2, label: 'Profil Akademik' },
                { n: 3, label: 'Konfirmasi' },
              ],
              2
            )}

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C] mb-1">
                  Langkah 2 dari 3
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                  Lengkapi profil akademik
                </h1>
              </div>
              <div className="hidden sm:flex items-center gap-1 shrink-0">
                <LottieBadge name="direct-hit" className="w-8 h-8" />
                <GarudaMascot size="sm" />
              </div>
            </div>

            <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-6 sm:p-8">
              <form onSubmit={handleStudentStep2Next} className="space-y-5" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label htmlFor="s2-name" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Nama Lengkap <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="s2-name"
                      type="text"
                      value={studentFullName}
                      onChange={(e) => setStudentFullName(e.target.value)}
                      placeholder="Contoh: Nara Pratama"
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    />
                  </div>

                  <div>
                    <label htmlFor="s2-dob" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Tanggal Lahir <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="s2-dob"
                      type="date"
                      max={todayIso}
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    />
                    {computedAge !== null && computedAge >= 0 && (
                      <p className="mt-1.5 text-xs text-[#64748B]">
                        Usia: <strong className="text-[#0F172A]">{computedAge} tahun</strong> —{' '}
                        {isMinor ? 'memerlukan persetujuan orang tua/wali' : 'dapat menyetujui mandiri'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label htmlFor="s2-level" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Jenjang <span className="text-[#B91C1C]">*</span>
                    </label>
                    <select
                      id="s2-level"
                      value={selectedLevelCode || 'SMP'}
                      onChange={(e) => {
                        setSelectedLevelCode(e.target.value as 'SMP' | 'SMA');
                        setSelectedSchool(null);
                      }}
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    >
                      <option value="SMP">SMP / MTs</option>
                      <option value="SMA">SMA / MA / SMK</option>
                    </select>
                  </div>

                  <div>
                    <label htmlFor="s2-grade" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Kelas <span className="text-[#B91C1C]">*</span>
                    </label>
                    <select
                      id="s2-grade"
                      value={gradeId}
                      onChange={(e) => setGradeId(e.target.value)}
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    >
                      {grades.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-start">
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1.5">
                      Sekolah <span className="text-[#B91C1C]">*</span>
                    </label>
                    <SchoolSearchPicker
                      levelId={activeLevelObj?.id || ''}
                      selectedSchool={selectedSchool}
                      onSelectSchool={setSelectedSchool}
                      useManualRequest={useManualSchool}
                      onToggleManualRequest={setUseManualSchool}
                      requestName={schoolReqName}
                      onRequestNameChange={setSchoolReqName}
                      requestCity={schoolReqCity}
                      onRequestCityChange={setSchoolReqCity}
                    />
                  </div>

                  <div>
                    {isAdult ? (
                      <div className="pt-1 space-y-2">
                        <p className="text-xs font-bold text-[#0F766E]">
                          Persetujuan Data Belajar Mandiri (Usia ≥ {MINOR_AGE_THRESHOLD} Thn)
                        </p>
                        <label className="flex items-start gap-2.5 text-sm text-[#334155] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={coreConsentAccepted}
                            onChange={(e) => setCoreConsentAccepted(e.target.checked)}
                            className="w-4 h-4 mt-1 accent-[#0F766E] shrink-0"
                          />
                          <span>
                            Saya menyetujui pemrosesan data belajar untuk pelaksanaan try out TKA dan laporan hasil.
                          </span>
                        </label>
                      </div>
                    ) : (
                      <div>
                        <label htmlFor="s2-guardian-email" className="block text-xs font-bold text-[#334155] mb-1.5">
                          Email Orang Tua / Wali <span className="text-[#B91C1C]">*</span>
                        </label>
                        <input
                          id="s2-guardian-email"
                          type="email"
                          value={guardianEmail}
                          onChange={(e) => setGuardianEmail(e.target.value)}
                          placeholder="wali@example.com"
                          className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                        />
                        <p className="mt-1.5 text-xs text-[#64748B] flex items-center gap-1.5">
                          <IconClock className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                          <span>Persetujuan orang tua diperlukan sebelum profil aktif.</span>
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-between gap-3 border-t border-[#F1F5F9]">
                  <button
                    type="button"
                    onClick={() => {
                      clearFeedback();
                      setScreen('STUDENT_STEP_1');
                    }}
                    className="min-h-[46px] px-5 py-2.5 rounded-full text-sm font-bold text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                  >
                    ← Kembali
                  </button>
                  <button
                    type="submit"
                    className="tka-btn min-h-[46px] px-8 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold cursor-pointer shadow-sm"
                  >
                    Lanjutkan
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}

        {/* ============================================================
            SCREEN 14.4 — LANGKAH 3 DARI 3: PERIKSA DATA PENDAFTARAN
           ============================================================ */}
        {screen === 'STUDENT_STEP_3' && (
          <section className="w-full max-w-3xl mx-auto">
            {renderStepper(
              [
                { n: 1, label: 'Akun' },
                { n: 2, label: 'Profil Akademik' },
                { n: 3, label: 'Konfirmasi' },
              ],
              3
            )}

            <div className="text-center mb-7 space-y-1">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                Periksa data pendaftaran
              </h1>
              <p className="text-sm text-[#64748B]">
                Pastikan data sudah benar sebelum mendaftar.
              </p>
            </div>

            <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-6 sm:p-8 divide-y divide-[#F1F5F9]">
              <div className="pb-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-extrabold text-[#0F172A]">Informasi Akun</h2>
                  <button
                    type="button"
                    onClick={() => {
                      clearFeedback();
                      setScreen('STUDENT_STEP_1');
                    }}
                    className="text-xs font-extrabold text-[#B91C1C] hover:underline cursor-pointer"
                  >
                    Ubah ✎
                  </button>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-y-2.5 text-sm">
                  <dt className="text-[#64748B]">Email</dt>
                  <dd className="sm:col-span-2 font-bold text-[#0F172A]">{email.trim().toLowerCase()}</dd>
                  <dt className="text-[#64748B]">Nomor HP</dt>
                  <dd className="sm:col-span-2 font-bold text-[#0F172A]">
                    {phone.trim() ? normalizePhonePreview(phone) : '—'}
                  </dd>
                </dl>
              </div>

              <div className="py-6">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-sm font-extrabold text-[#0F172A]">Profil Akademik</h2>
                  <button
                    type="button"
                    onClick={() => {
                      clearFeedback();
                      setScreen('STUDENT_STEP_2');
                    }}
                    className="text-xs font-extrabold text-[#B91C1C] hover:underline cursor-pointer"
                  >
                    Ubah ✎
                  </button>
                </div>
                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-y-2.5 text-sm">
                  <dt className="text-[#64748B]">Nama Lengkap</dt>
                  <dd className="sm:col-span-2 font-bold text-[#0F172A]">{studentFullName.trim()}</dd>
                  <dt className="text-[#64748B]">Tanggal Lahir</dt>
                  <dd className="sm:col-span-2 font-bold text-[#0F172A]">
                    {formatIndonesianDate(birthDate)} {computedAge !== null ? `(${computedAge} tahun)` : ''}
                  </dd>
                  <dt className="text-[#64748B]">Jenjang &amp; Kelas</dt>
                  <dd className="sm:col-span-2 font-bold text-[#0F172A]">
                    {activeLevelObj?.name} • {selectedGradeObj?.name}
                  </dd>
                  <dt className="text-[#64748B]">Sekolah</dt>
                  <dd className="sm:col-span-2 font-bold text-[#0F172A]">
                    {selectedSchool
                      ? `${selectedSchool.name} (${selectedSchool.city})`
                      : `${schoolReqName.trim()}${schoolReqCity ? `, ${schoolReqCity.trim()}` : ''} (Pengajuan Baru)`}
                  </dd>
                  <dt className="text-[#64748B]">Persetujuan</dt>
                  <dd className="sm:col-span-2 font-bold text-[#0F172A]">
                    {isMinor ? (
                      <span>
                        Undangan ke <span className="text-[#B91C1C]">{guardianEmail.trim().toLowerCase()}</span>
                      </span>
                    ) : (
                      <span className="text-[#0F766E]">Persetujuan Data Mandiri</span>
                    )}
                  </dd>
                </dl>
              </div>

              <div className="pt-6 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    clearFeedback();
                    setScreen('STUDENT_STEP_2');
                  }}
                  className="min-h-[46px] px-5 py-2.5 rounded-full text-sm font-bold text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                >
                  ← Kembali
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleFinalStudentSubmit}
                  className="tka-btn min-h-[48px] px-9 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-sm font-extrabold cursor-pointer shadow-md shadow-[#B91C1C]/20"
                >
                  {submitting ? 'Memproses...' : 'Daftar'}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ============================================================
            SCREEN 14.5 TAHAP 1 — BUAT AKUN ORANG TUA (ALUR SD)
           ============================================================ */}
        {screen === 'GUARDIAN_STEP_1' && (
          <section className="w-full max-w-5xl mx-auto">
            {renderStepper(
              [
                { n: 1, label: 'Tahap 1: Akun Orang Tua' },
                { n: 2, label: 'Verifikasi Email' },
                { n: 3, label: 'Tahap 2: Profil Anak' },
              ],
              1
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
              {/* Left Form Surface — clean, unboxed checkbox, crisp rhythm */}
              <div className="lg:col-span-7 bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-6 sm:p-8">
                <div className="mb-6">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C] mb-1">
                    Pendaftaran SD • Langkah 1 dari 2
                  </p>
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                    Buat akun orang tua
                  </h1>
                  <p className="text-xs sm:text-sm text-[#64748B] mt-1">
                    Untuk siswa SD, akun dibuat oleh orang tua/wali terlebih dahulu tanpa email anak.
                  </p>
                </div>

                <form onSubmit={handleGuardianStep1Submit} className="space-y-4" noValidate>
                  <div>
                    <label htmlFor="g1-name" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Nama Lengkap Orang Tua / Wali <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="g1-name"
                      type="text"
                      value={guardianFullName}
                      onChange={(e) => setGuardianFullName(e.target.value)}
                      placeholder="Masukkan nama lengkap Anda"
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    />
                  </div>

                  <div>
                    <label htmlFor="g1-email" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Email Orang Tua / Wali <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="g1-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="wali@example.com"
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="g1-pw" className="block text-xs font-bold text-[#334155] mb-1.5">
                        Password <span className="text-[#B91C1C]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="g1-pw"
                          type={showPw ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Min. 12 karakter"
                          className="w-full min-h-[46px] pl-4 pr-10 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPw((v) => !v)}
                          aria-label="Tampilkan password"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                        >
                          <EyeIcon visible={showPw} />
                        </button>
                      </div>
                    </div>
                    <div>
                      <label htmlFor="g1-cpw" className="block text-xs font-bold text-[#334155] mb-1.5">
                        Konfirmasi Password <span className="text-[#B91C1C]">*</span>
                      </label>
                      <div className="relative">
                        <input
                          id="g1-cpw"
                          type={showConfirmPw ? 'text' : 'password'}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Ulangi password"
                          className="w-full min-h-[46px] pl-4 pr-10 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowConfirmPw((v) => !v)}
                          aria-label="Tampilkan konfirmasi password"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-[#64748B] cursor-pointer"
                        >
                          <EyeIcon visible={showConfirmPw} />
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 grid grid-cols-4 gap-1.5">
                      {[1, 2, 3, 4].map((seg) => (
                        <div
                          key={seg}
                          className={`h-1.5 rounded-full transition-colors ${
                            pwStrength.score >= seg
                              ? pwStrength.score >= 3
                                ? 'bg-[#0F766E]'
                                : pwStrength.score === 2
                                  ? 'bg-[#D97706]'
                                  : 'bg-[#DC2626]'
                              : 'bg-[#E2E8F0]'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] font-bold text-[#64748B] shrink-0">
                      {pwStrength.label}
                    </span>
                  </div>

                  <div>
                    <label htmlFor="g1-phone" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Nomor HP <span className="font-normal text-[#94A3B8]">(opsional)</span>
                    </label>
                    <input
                      id="g1-phone"
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="081234567890"
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    />
                  </div>

                  <label className="flex items-start gap-2.5 pt-1 text-sm text-[#334155] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={termsAccepted}
                      onChange={(e) => setTermsAccepted(e.target.checked)}
                      className="w-4 h-4 mt-1 accent-[#B91C1C] shrink-0"
                    />
                    <span>
                      Saya menyetujui <strong className="text-[#B91C1C]">Syarat Layanan</strong> akun orang tua/wali Garuda Cerdas.
                    </span>
                  </label>

                  <div className="pt-4 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        clearFeedback();
                        setScreen('ENTRY');
                      }}
                      className="min-h-[46px] px-5 py-2.5 rounded-full text-sm font-bold text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] cursor-pointer"
                    >
                      ← Kembali
                    </button>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="tka-btn min-h-[46px] px-8 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-sm font-extrabold cursor-pointer shadow-sm"
                    >
                      {submitting ? 'Mendaftarkan...' : 'Daftar Akun Wali'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Right Companion — OPEN ON CANVAS, ZERO CARD BORDERS OR NESTED BOXES */}
              <aside className="lg:col-span-5 flex flex-col items-center lg:items-start text-center lg:text-left space-y-6 px-2">
                <div className="flex items-end justify-center gap-4 self-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/assets/characters/student-sd.svg"
                    alt="Siswa SD Garuda Cerdas"
                    className="w-24 h-28 object-contain gc-float"
                  />
                  <GarudaMascot size="md" showBadge={false} />
                </div>

                <div className="space-y-2">
                  <h2 className="text-2xl font-extrabold text-[#0F172A] leading-snug">
                    Dua tahap berurutan &amp; aman untuk anak SD
                  </h2>
                  <p className="text-sm text-[#64748B] leading-relaxed">
                    Satu akun orang tua dapat menautkan beberapa profil anak sekaligus tanpa perlu membuat email khusus untuk anak.
                  </p>
                </div>

                <ol className="space-y-3.5 text-sm text-[#475569] text-left">
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#FEE2E2] text-[#B91C1C] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      <strong className="text-[#0F172A]">Buat &amp; verifikasi akun wali</strong> untuk memegang kendali penuh atas akses belajar anak.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-full bg-[#FEE2E2] text-[#B91C1C] text-xs font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      <strong className="text-[#0F172A]">Tambahkan profil anak</strong> dan pilih kelas serta sekolah setelah email terverifikasi.
                    </span>
                  </li>
                </ol>
              </aside>
            </div>
          </section>
        )}

        {/* ============================================================
            SCREEN 14.6A — VERIFIKASI EMAIL ANDA
           ============================================================ */}
        {screen === 'VERIFY_EMAIL' && (
          <section className="w-full max-w-lg mx-auto">
            {activeFlow === 'GUARDIAN_FIRST' &&
              renderStepper(
                [
                  { n: 1, label: 'Tahap 1: Akun Orang Tua' },
                  { n: 2, label: 'Verifikasi Email' },
                  { n: 3, label: 'Tahap 2: Profil Anak' },
                ],
                2
              )}

            <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-8 text-center space-y-5">
              <div className="flex justify-center items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={
                    selectedLevelCode === 'SD'
                      ? '/assets/characters/student-sd.svg'
                      : selectedLevelCode === 'SMP'
                        ? '/assets/characters/student-smp.svg'
                        : '/assets/characters/student-sma.svg'
                  }
                  alt="Ilustrasi verifikasi email"
                  className="w-24 h-28 object-contain gc-float"
                />
                <LottieBadge name="sparkles" className="w-11 h-11" />
              </div>

              <div className="space-y-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#B91C1C]">
                  Verifikasi Akun • Berlaku 30 Menit
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                  Verifikasi email Anda
                </h1>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  {notice ||
                    'Jika alamat email dapat digunakan, kami akan mengirim petunjuk berikutnya. Cek kotak masuk.'}
                </p>
              </div>

              <p className="text-sm font-extrabold text-[#0F172A] py-2 px-5 rounded-full bg-[#F8FAFC] inline-block">
                {email.trim().toLowerCase()}
              </p>

              <div className="flex flex-col gap-3 pt-2">
                {devPreview?.verify_token && (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleSimulatedVerifyNow}
                    className="tka-btn min-h-[48px] w-full px-6 py-3 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white font-extrabold text-sm cursor-pointer shadow-sm"
                  >
                    {submitting
                      ? 'Memverifikasi...'
                      : activeFlow === 'GUARDIAN_FIRST'
                        ? 'Lanjutkan Verifikasi Email → Tambah Profil Anak'
                        : 'Lanjutkan Verifikasi Email →'}
                  </button>
                )}

                <button
                  type="button"
                  disabled={resendCooldown > 0}
                  onClick={handleResendVerify}
                  className="min-h-[46px] w-full px-6 py-2.5 rounded-full border-2 border-[#B91C1C] text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-50 font-extrabold text-sm cursor-pointer"
                >
                  {resendCooldown > 0
                    ? `Kirim ulang email (${resendCooldown} dtk)`
                    : 'Kirim ulang email'}
                </button>

                <Link
                  href="/login"
                  className="min-h-[46px] w-full inline-flex items-center justify-center px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white font-extrabold text-sm"
                >
                  Kembali ke halaman masuk
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* ============================================================
            SCREEN 14.5 TAHAP 2 — TAMBAH PROFIL ANAK (SETELAH VERIFIKASI)
           ============================================================ */}
        {screen === 'GUARDIAN_STEP_2' && (
          <section className="w-full max-w-4xl mx-auto">
            {renderStepper(
              [
                { n: 1, label: 'Tahap 1: Akun Orang Tua' },
                { n: 2, label: 'Verifikasi Email' },
                { n: 3, label: 'Tahap 2: Profil Anak' },
              ],
              3
            )}

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F766E] mb-1">
                  <IconCheck className="w-3.5 h-3.5" /> Akun Wali Terverifikasi • {email.trim().toLowerCase()}
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                  Tambah profil anak
                </h1>
              </div>
              <div className="hidden sm:block shrink-0">
                <GarudaMascot size="sm" />
              </div>
            </div>

            {addedChildren.length > 0 && (
              <div className="mb-5 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-[#64748B]">Anak tertaut:</span>
                {addedChildren.map((ch) => (
                  <span
                    key={ch.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#ECFDF5] font-bold text-[#0F766E]"
                  >
                    <IconCheck className="w-3.5 h-3.5" /> {ch.name} ({ch.grade})
                  </span>
                ))}
              </div>
            )}

            <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-6 sm:p-8">
              <form onSubmit={handleAddChildSubmit} className="space-y-5" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label htmlFor="g2-name" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Nama Lengkap Anak <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="g2-name"
                      type="text"
                      value={studentFullName}
                      onChange={(e) => setStudentFullName(e.target.value)}
                      placeholder="Masukkan nama lengkap anak"
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    />
                  </div>
                  <div>
                    <label htmlFor="g2-dob" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Tanggal Lahir Anak <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="g2-dob"
                      type="date"
                      max={todayIso}
                      value={birthDate}
                      onChange={(e) => setBirthDate(e.target.value)}
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label htmlFor="g2-level" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Jenjang <span className="text-[#B91C1C]">*</span>
                    </label>
                    <select
                      id="g2-level"
                      value={childLevelCode}
                      onChange={(e) => {
                        setChildLevelCode(e.target.value as 'SD' | 'SMP' | 'SMA');
                        setSelectedSchool(null);
                      }}
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    >
                      <option value="SD">SD / MI</option>
                      <option value="SMP">SMP / MTs</option>
                      <option value="SMA">SMA / MA / SMK</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="g2-grade" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Kelas <span className="text-[#B91C1C]">*</span>
                    </label>
                    <select
                      id="g2-grade"
                      value={gradeId}
                      onChange={(e) => setGradeId(e.target.value)}
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    >
                      {grades.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-start">
                  <div>
                    <label className="block text-xs font-bold text-[#334155] mb-1.5">
                      Sekolah Anak <span className="text-[#B91C1C]">*</span>
                    </label>
                    <SchoolSearchPicker
                      levelId={activeLevelObj?.id || ''}
                      selectedSchool={selectedSchool}
                      onSelectSchool={setSelectedSchool}
                      useManualRequest={useManualSchool}
                      onToggleManualRequest={setUseManualSchool}
                      requestName={schoolReqName}
                      onRequestNameChange={setSchoolReqName}
                      requestCity={schoolReqCity}
                      onRequestCityChange={setSchoolReqCity}
                    />
                  </div>

                  <div>
                    <label htmlFor="g2-rel" className="block text-xs font-bold text-[#334155] mb-1.5">
                      Hubungan dengan Anak <span className="text-[#B91C1C]">*</span>
                    </label>
                    <select
                      id="g2-rel"
                      value={relationship}
                      onChange={(e) => setRelationship(e.target.value as GuardianRelationship)}
                      className="w-full min-h-[46px] px-4 py-2.5 text-sm rounded-xl border border-[#CBD5E1] bg-white focus:border-[#B91C1C]"
                    >
                      {RELATIONSHIP_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1.5 text-xs text-[#64748B]">
                      {RELATIONSHIP_OPTIONS.find((o) => o.value === relationship)?.hint}
                    </p>
                  </div>
                </div>

                <label className="flex items-start gap-2.5 pt-1 text-sm text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={coreConsentAccepted}
                    onChange={(e) => setCoreConsentAccepted(e.target.checked)}
                    className="w-4 h-4 mt-1 accent-[#B91C1C] shrink-0"
                  />
                  <span>
                    Saya menyetujui <strong>pemrosesan data pendidikan anak</strong> di platform Garuda Cerdas. Persetujuan analisis profil belajar bersifat terpisah saat fitur digunakan.
                  </span>
                </label>

                <div className="pt-4 flex justify-end border-t border-[#F1F5F9]">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="tka-btn min-h-[48px] px-9 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-60 text-white text-sm font-extrabold cursor-pointer shadow-md shadow-[#B91C1C]/20"
                  >
                    {submitting ? 'Menyimpan...' : 'Simpan Profil Anak'}
                  </button>
                </div>
              </form>
            </div>
          </section>
        )}

        {/* ============================================================
            SCREEN 14.6B — MENUNGGU PERSETUJUAN ORANG TUA
           ============================================================ */}
        {screen === 'WAITING_CONSENT' && (
          <section className="w-full max-w-lg mx-auto">
            <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-8 text-center space-y-5">
              <div className="flex justify-center items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/assets/characters/student-smp.svg"
                  alt="Menunggu persetujuan orang tua"
                  className="w-24 h-28 object-contain gc-float-delayed"
                />
                <LottieBadge name="lightbulb" className="w-11 h-11" />
              </div>

              <div className="space-y-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#B45309]">
                  <IconClock className="w-3.5 h-3.5" /> Menunggu Persetujuan Orang Tua
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                  Menunggu persetujuan orang tua
                </h1>
                <p className="text-sm text-[#64748B] leading-relaxed">
                  Email siswa sudah terverifikasi. Orang tua atau wali perlu menyetujui pendaftaran sebelum profil siswa aktif.
                </p>
              </div>

              <p className="text-sm font-extrabold text-[#0F172A] py-2 px-5 rounded-full bg-[#F8FAFC] inline-block">
                {guardianEmail.trim().toLowerCase()}
              </p>

              <div className="flex flex-col gap-3 pt-2">
                {devPreview?.guardian_invite_token && (
                  <Link
                    href={`/register/guardian-invite?token=${encodeURIComponent(devPreview.guardian_invite_token)}`}
                    className="tka-btn min-h-[48px] w-full inline-flex items-center justify-center px-6 py-3 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white font-extrabold text-sm shadow-sm"
                  >
                    Buka Konfirmasi Orang Tua →
                  </Link>
                )}

                <button
                  type="button"
                  disabled={resendCooldown > 0}
                  onClick={handleResendInvite}
                  className="min-h-[46px] w-full px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] disabled:opacity-50 text-white font-extrabold text-sm cursor-pointer"
                >
                  {resendCooldown > 0
                    ? `Kirim ulang undangan (${resendCooldown} dtk)`
                    : 'Kirim ulang undangan'}
                </button>

                <Link
                  href="/login"
                  className="text-xs font-bold text-[#64748B] hover:text-[#0F172A] pt-1"
                >
                  Kembali ke halaman masuk
                </Link>
              </div>
            </div>
          </section>
        )}

        {/* ============================================================
            COMPLETE — PROFIL AKTIF
           ============================================================ */}
        {screen === 'COMPLETE' && (
          <section className="w-full max-w-lg mx-auto">
            <div className="bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] p-8 text-center space-y-5">
              <div className="flex justify-center items-center gap-3">
                <LottieBadge name="trophy" className="w-16 h-16" />
                <GarudaMascot size="sm" />
              </div>

              <div className="space-y-2">
                <p className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0F766E]">
                  <IconCheck className="w-3.5 h-3.5" /> Registrasi Selesai
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0F172A]">
                  Akun &amp; Profil Siap Digunakan!
                </h1>
                <p className="text-sm text-[#64748B]">
                  {notice || 'Profil siswa telah aktif dengan persetujuan yang tercatat aman.'}
                </p>
              </div>

              {addedChildren.length > 0 && (
                <div className="divide-y divide-[#F1F5F9] text-left pt-2">
                  {addedChildren.map((ch) => (
                    <div key={ch.id} className="py-2.5 flex items-center justify-between gap-2 text-sm">
                      <div>
                        <p className="font-bold text-[#0F172A]">{ch.name}</p>
                        <p className="text-xs text-[#64748B]">
                          {ch.level} • {ch.grade}
                        </p>
                      </div>
                      <span
                        className={`text-xs font-bold ${
                          ch.status === 'ACTIVE' ? 'text-[#0F766E]' : 'text-[#B45309]'
                        }`}
                      >
                        {ch.status === 'ACTIVE' ? 'Aktif' : 'Menunggu Tinjauan'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-3">
                {activeFlow === 'GUARDIAN_FIRST' && (
                  <button
                    type="button"
                    onClick={() => {
                      clearFeedback();
                      setScreen('GUARDIAN_STEP_2');
                    }}
                    className="min-h-[46px] flex-1 px-5 py-2.5 rounded-full border-2 border-[#B91C1C] text-[#B91C1C] hover:bg-[#FEF2F2] font-extrabold text-sm cursor-pointer"
                  >
                    + Tambah Anak Lainnya
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => router.push('/lms')}
                  className="tka-btn min-h-[46px] flex-1 px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white font-extrabold text-sm cursor-pointer"
                >
                  Masuk ke Dashboard →
                </button>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Clean product footer — zero internal/debug system jargon */}
      <footer className="w-full py-5 px-5 text-center text-xs text-[#94A3B8] flex items-center justify-center gap-2">
        <IconShield className="w-3.5 h-3.5 text-[#94A3B8]" />
        <span>© 2026 Garuda Cerdas • Platform Try Out TKA Indonesia</span>
      </footer>
    </div>
  );
}
