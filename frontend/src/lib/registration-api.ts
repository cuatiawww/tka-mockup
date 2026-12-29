import { saveAuthToken } from '@/lib/api';

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:8000/api/v1';

const LOCAL_REG_STATE_KEY = 'garuda_cerdas_reg_preview_v1';

export type DataSource = 'postgres' | 'local';
export type RegistrationFlow = 'STUDENT_SELF' | 'GUARDIAN_FIRST';
export type GuardianRelationship = 'FATHER' | 'MOTHER' | 'LEGAL_GUARDIAN' | 'OTHER';

export interface LevelItem {
  id: string;
  code: 'SD' | 'SMP' | 'SMA';
  name: string;
  is_active: boolean;
}

export interface GradeItem {
  id: string;
  level_id: string;
  grade_no: number;
  name: string;
  is_active: boolean;
}

export interface SchoolItem {
  id: string;
  npsn: string | null;
  name: string;
  level_id: string;
  city: string;
  province: string;
  status: string;
}

export interface DevPreviewLinks {
  verify_token?: string | null;
  verify_url?: string | null;
  guardian_invite_token?: string | null;
  guardian_invite_url?: string | null;
  student_profile_id?: string | null;
}

export interface RegistrationSubmitPayload {
  flow: RegistrationFlow;
  email: string;
  password: string;
  phone?: string;
  terms_accepted: boolean;
  policy_version?: string;
  guardian_full_name?: string;
  student_profile?: {
    full_name: string;
    birth_date: string;
    level_id: string;
    grade_id: string;
    school_id?: string | null;
    school_request?: { name: string; city?: string } | null;
    guardian_email?: string | null;
    core_consent_accepted: boolean;
  };
}

export interface RegistrationAcceptedDTO {
  message: string;
  flow: RegistrationFlow;
  requires_email_verification: boolean;
  requires_guardian_consent: boolean;
  dev_preview?: DevPreviewLinks | null;
}

export interface VerifyEmailDTO {
  message: string;
  user_status: string;
  roles: string[];
  student_profile_id?: string | null;
  student_profile_status?: string | null;
  requires_guardian_consent: boolean;
  guardian_email?: string | null;
  access_token: string;
  token_type: string;
}

export interface CreateChildPayload {
  full_name: string;
  birth_date: string;
  level_id: string;
  grade_id: string;
  school_id?: string | null;
  school_request?: { name: string; city?: string } | null;
  relationship: GuardianRelationship;
  core_consent_accepted: boolean;
  policy_version?: string;
}

export interface CreateChildDTO {
  student_profile_id: string;
  student_status: string;
  link_id: string;
  link_status: string;
  school_request_status?: string | null;
  message: string;
}

export interface GuardianLinkConfirmDTO {
  link_id: string;
  link_status: string;
  student_profile_id: string;
  student_status: string;
  message: string;
}

// ---------------------------------------------------------------------------
// Local Master Fallback (identical to backend/app/db/seed.py so preview matches PostgreSQL)
// ---------------------------------------------------------------------------

export const FALLBACK_LEVELS: LevelItem[] = [
  { id: '11111111-1111-4111-8111-111111111101', code: 'SD', name: 'SD / MI', is_active: true },
  { id: '11111111-1111-4111-8111-111111111102', code: 'SMP', name: 'SMP / MTs', is_active: true },
  { id: '11111111-1111-4111-8111-111111111103', code: 'SMA', name: 'SMA / MA / SMK', is_active: true },
];

export const FALLBACK_GRADES: GradeItem[] = [
  ...[1, 2, 3, 4, 5, 6].map((n) => ({
    id: `22222222-2222-4222-8222-22222222210${n}`,
    level_id: FALLBACK_LEVELS[0].id,
    grade_no: n,
    name: `Kelas ${n}`,
    is_active: true,
  })),
  ...[7, 8, 9].map((n) => ({
    id: `22222222-2222-4222-8222-22222222220${n}`,
    level_id: FALLBACK_LEVELS[1].id,
    grade_no: n,
    name: `Kelas ${n}`,
    is_active: true,
  })),
  ...[10, 11, 12].map((n) => ({
    id: `22222222-2222-4222-8222-2222222223${n}`,
    level_id: FALLBACK_LEVELS[2].id,
    grade_no: n,
    name: `Kelas ${n}`,
    is_active: true,
  })),
];

export const FALLBACK_SCHOOLS: SchoolItem[] = [
  // SD
  { id: '33333333-3333-4333-8333-333333330101', npsn: '20100101', name: 'SDN Menteng 01 Jakarta', level_id: FALLBACK_LEVELS[0].id, city: 'Jakarta Pusat', province: 'DKI Jakarta', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330102', npsn: '20100102', name: 'SDN Gondangdia 05 Pagi', level_id: FALLBACK_LEVELS[0].id, city: 'Jakarta Pusat', province: 'DKI Jakarta', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330103', npsn: '20201101', name: 'SDN 032 Tilil Bandung', level_id: FALLBACK_LEVELS[0].id, city: 'Kota Bandung', province: 'Jawa Barat', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330104', npsn: '20532101', name: 'SDN Ketabang 1 Surabaya', level_id: FALLBACK_LEVELS[0].id, city: 'Kota Surabaya', province: 'Jawa Timur', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330105', npsn: '20403101', name: 'SDN Ungaran 1 Yogyakarta', level_id: FALLBACK_LEVELS[0].id, city: 'Kota Yogyakarta', province: 'DI Yogyakarta', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330106', npsn: '20328101', name: 'SDN Pendrikan Kidul Semarang', level_id: FALLBACK_LEVELS[0].id, city: 'Kota Semarang', province: 'Jawa Tengah', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330107', npsn: '10210101', name: 'SD Garuda Nusantara', level_id: FALLBACK_LEVELS[0].id, city: 'Kota Medan', province: 'Sumatera Utara', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330108', npsn: '50103101', name: 'SDN 4 Sanur Denpasar', level_id: FALLBACK_LEVELS[0].id, city: 'Kota Denpasar', province: 'Bali', status: 'ACTIVE' },
  // SMP
  { id: '33333333-3333-4333-8333-333333330201', npsn: '20100201', name: 'SMPN 1 Jakarta', level_id: FALLBACK_LEVELS[1].id, city: 'Jakarta Pusat', province: 'DKI Jakarta', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330202', npsn: '20100202', name: 'SMPN 115 Jakarta', level_id: FALLBACK_LEVELS[1].id, city: 'Jakarta Selatan', province: 'DKI Jakarta', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330203', npsn: '20219201', name: 'SMPN 2 Bandung', level_id: FALLBACK_LEVELS[1].id, city: 'Kota Bandung', province: 'Jawa Barat', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330204', npsn: '20532201', name: 'SMPN 1 Surabaya', level_id: FALLBACK_LEVELS[1].id, city: 'Kota Surabaya', province: 'Jawa Timur', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330205', npsn: '20403201', name: 'SMPN 5 Yogyakarta', level_id: FALLBACK_LEVELS[1].id, city: 'Kota Yogyakarta', province: 'DI Yogyakarta', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330206', npsn: '20328201', name: 'SMPN 2 Semarang', level_id: FALLBACK_LEVELS[1].id, city: 'Kota Semarang', province: 'Jawa Tengah', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330207', npsn: '10210201', name: 'SMP Garuda Nusantara', level_id: FALLBACK_LEVELS[1].id, city: 'Kota Tangerang Selatan', province: 'Banten', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330208', npsn: '40312201', name: 'SMPN 6 Makassar', level_id: FALLBACK_LEVELS[1].id, city: 'Kota Makassar', province: 'Sulawesi Selatan', status: 'ACTIVE' },
  // SMA
  { id: '33333333-3333-4333-8333-333333330301', npsn: '20100301', name: 'SMAN 8 Jakarta', level_id: FALLBACK_LEVELS[2].id, city: 'Jakarta Selatan', province: 'DKI Jakarta', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330302', npsn: '20100302', name: 'SMAN 70 Jakarta', level_id: FALLBACK_LEVELS[2].id, city: 'Jakarta Selatan', province: 'DKI Jakarta', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330303', npsn: '20219301', name: 'SMAN 3 Bandung', level_id: FALLBACK_LEVELS[2].id, city: 'Kota Bandung', province: 'Jawa Barat', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330304', npsn: '20532301', name: 'SMAN 5 Surabaya', level_id: FALLBACK_LEVELS[2].id, city: 'Kota Surabaya', province: 'Jawa Timur', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330305', npsn: '20403301', name: 'SMAN 3 Yogyakarta', level_id: FALLBACK_LEVELS[2].id, city: 'Kota Yogyakarta', province: 'DI Yogyakarta', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330306', npsn: '20328301', name: 'SMAN 1 Semarang', level_id: FALLBACK_LEVELS[2].id, city: 'Kota Semarang', province: 'Jawa Tengah', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330307', npsn: '20613301', name: 'SMA Garuda Nusantara', level_id: FALLBACK_LEVELS[2].id, city: 'Kota Tangerang Selatan', province: 'Banten', status: 'ACTIVE' },
  { id: '33333333-3333-4333-8333-333333330308', npsn: '20219302', name: 'SMKN 4 Bandung', level_id: FALLBACK_LEVELS[2].id, city: 'Kota Bandung', province: 'Jawa Barat', status: 'ACTIVE' },
];

// ---------------------------------------------------------------------------
// Validation Helpers (FTS v0.2 Pages 3-5)
// ---------------------------------------------------------------------------

export const MINOR_AGE_THRESHOLD = 18;

const COMMON_PASSWORDS = new Set([
  '123456789012',
  'password1234',
  'qwertyuiop12',
  'garudacerdas',
  'garudacerdas1',
  'indonesia123',
  'admin1234567',
  'rahasia12345',
  '111111111111',
  '000000000000',
]);

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function evaluatePasswordStrength(password: string): {
  lengthOk: boolean;
  notCommon: boolean;
  hasMix: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  valid: boolean;
} {
  const lengthOk = password.length >= 12;
  const lowered = password.trim().toLowerCase();
  const notCommon = password.length > 0 && !COMMON_PASSWORDS.has(lowered) && new Set(lowered).size > 3;
  const classes =
    (/[a-z]/.test(password) ? 1 : 0) +
    (/[A-Z]/.test(password) ? 1 : 0) +
    (/\d/.test(password) ? 1 : 0) +
    (/[^a-zA-Z0-9]/.test(password) ? 1 : 0);
  const hasMix = classes >= 2;

  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (password.length >= 6) score = 1;
  if (lengthOk && notCommon) score = 2;
  if (lengthOk && notCommon && classes >= 2) score = 3;
  if (password.length >= 14 && notCommon && classes >= 3) score = 4;

  const label =
    score === 0
      ? 'Belum diisi'
      : score === 1
        ? 'Terlalu pendek (min. 12 karakter)'
        : score === 2
          ? 'Cukup kuat'
          : score === 3
            ? 'Kuat'
            : 'Sangat kuat';

  return { lengthOk, notCommon, hasMix, score, label, valid: lengthOk && notCommon };
}

export function computeAgeYears(birthDateStr: string): number | null {
  if (!birthDateStr) return null;
  const parts = birthDateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts;
  const dob = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (dob > today) return -1;
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() - (m - 1);
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1;
  }
  return age;
}

export function normalizePhonePreview(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;
  if (cleaned.startsWith('00')) return `+${cleaned.slice(2)}`;
  if (cleaned.startsWith('0')) return `+62${cleaned.slice(1)}`;
  if (cleaned.startsWith('62')) return `+${cleaned}`;
  if (cleaned.startsWith('+')) return cleaned;
  return `+62${cleaned}`;
}

export function formatIndonesianDate(birthDateStr: string): string {
  if (!birthDateStr) return '—';
  const d = new Date(`${birthDateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return birthDateStr;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

// ---------------------------------------------------------------------------
// Local Preview Persistence (so /register/verify & /register/guardian-invite work offline too)
// ---------------------------------------------------------------------------

interface LocalPreviewRecord {
  verifyToken: string;
  inviteToken?: string;
  flow: RegistrationFlow;
  email: string;
  fullName: string;
  studentName?: string;
  guardianEmail?: string;
  requiresGuardianConsent: boolean;
  verified: boolean;
  guardianApproved: boolean;
  createdAt: string;
}

function readLocalPreviewRecords(): LocalPreviewRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_REG_STATE_KEY);
    return raw ? (JSON.parse(raw) as LocalPreviewRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalPreviewRecords(records: LocalPreviewRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_REG_STATE_KEY, JSON.stringify(records.slice(-20)));
  } catch {
    // ignore quota errors
  }
}

// ---------------------------------------------------------------------------
// HTTP Helpers with fast timeout & clean fallback
// ---------------------------------------------------------------------------

async function requestJson<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST';
    body?: Record<string, unknown>;
    token?: string | null;
    timeoutMs?: number;
  } = {}
): Promise<
  | { kind: 'ok'; data: T }
  | { kind: 'http_error'; status: number; detail: string }
  | { kind: 'unreachable' }
> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 2500);
  try {
    const headers: Record<string, string> = {};
    if (options.body) headers['Content-Type'] = 'application/json';
    if (options.token) headers.Authorization = `Bearer ${options.token}`;

    const res = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail =
        typeof payload?.detail === 'string'
          ? payload.detail
          : Array.isArray(payload?.detail) && payload.detail[0]?.msg
            ? String(payload.detail[0].msg)
            : 'Pendaftaran belum dapat diproses. Coba lagi atau hubungi bantuan.';
      return { kind: 'http_error', status: res.status, detail };
    }
    return { kind: 'ok', data: payload as T };
  } catch {
    return { kind: 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

// ---------------------------------------------------------------------------
// Public API Functions
// ---------------------------------------------------------------------------

export async function fetchRegistrationLevels(): Promise<{
  source: DataSource;
  items: LevelItem[];
}> {
  const res = await requestJson<LevelItem[]>('/registration/levels');
  if (res.kind === 'ok' && res.data.length > 0) {
    return { source: 'postgres', items: res.data };
  }
  return { source: 'local', items: FALLBACK_LEVELS };
}

export async function fetchRegistrationGrades(levelId: string): Promise<{
  source: DataSource;
  items: GradeItem[];
}> {
  const res = await requestJson<GradeItem[]>(
    `/registration/grades?level_id=${encodeURIComponent(levelId)}`
  );
  if (res.kind === 'ok' && res.data.length > 0) {
    return { source: 'postgres', items: res.data };
  }
  return {
    source: 'local',
    items: FALLBACK_GRADES.filter((g) => g.level_id === levelId),
  };
}

export async function fetchRegistrationSchools(
  levelId: string,
  query: string,
  page = 1,
  perPage = 8
): Promise<{
  source: DataSource;
  items: SchoolItem[];
  total: number;
}> {
  const qs = new URLSearchParams({
    level_id: levelId,
    page: String(page),
    per_page: String(perPage),
  });
  if (query.trim()) qs.set('q', query.trim());

  const res = await requestJson<{ items: SchoolItem[]; total: number }>(
    `/registration/schools?${qs.toString()}`
  );
  if (res.kind === 'ok') {
    return { source: 'postgres', items: res.data.items, total: res.data.total };
  }

  const q = query.trim().toLowerCase();
  const filtered = FALLBACK_SCHOOLS.filter((s) => {
    if (s.level_id !== levelId) return false;
    if (!q) return true;
    return (
      s.name.toLowerCase().includes(q) ||
      (s.npsn && s.npsn.includes(q)) ||
      s.city.toLowerCase().includes(q)
    );
  });
  const start = (page - 1) * perPage;
  return {
    source: 'local',
    items: filtered.slice(start, start + perPage),
    total: filtered.length,
  };
}

export async function submitRegistration(payload: RegistrationSubmitPayload): Promise<
  | { ok: true; source: DataSource; data: RegistrationAcceptedDTO }
  | { ok: false; error: string }
> {
  const res = await requestJson<RegistrationAcceptedDTO>('/auth/register', {
    method: 'POST',
    body: payload as unknown as Record<string, unknown>,
    timeoutMs: 4000,
  });

  if (res.kind === 'ok') {
    return { ok: true, source: 'postgres', data: res.data };
  }
  if (res.kind === 'http_error') {
    return { ok: false, error: res.detail };
  }

  // Graceful local preview simulation when PostgreSQL backend is not running locally
  const verifyToken = `local-verify-${Math.random().toString(36).slice(2, 12)}`;
  const age = payload.student_profile ? computeAgeYears(payload.student_profile.birth_date) : null;
  const requiresGuardianConsent =
    payload.flow === 'STUDENT_SELF' && age !== null && age < MINOR_AGE_THRESHOLD;
  const inviteToken = requiresGuardianConsent
    ? `local-invite-${Math.random().toString(36).slice(2, 12)}`
    : undefined;

  const records = readLocalPreviewRecords();
  records.push({
    verifyToken,
    inviteToken,
    flow: payload.flow,
    email: payload.email.trim().toLowerCase(),
    fullName:
      payload.flow === 'GUARDIAN_FIRST'
        ? payload.guardian_full_name || 'Orang Tua'
        : payload.student_profile?.full_name || 'Siswa',
    studentName: payload.student_profile?.full_name,
    guardianEmail: payload.student_profile?.guardian_email?.trim().toLowerCase(),
    requiresGuardianConsent,
    verified: false,
    guardianApproved: false,
    createdAt: new Date().toISOString(),
  });
  writeLocalPreviewRecords(records);

  return {
    ok: true,
    source: 'local',
    data: {
      message:
        'Jika alamat email dapat digunakan, kami akan mengirim petunjuk berikutnya. Cek kotak masuk.',
      flow: payload.flow,
      requires_email_verification: true,
      requires_guardian_consent: requiresGuardianConsent,
      dev_preview: {
        verify_token: verifyToken,
        verify_url: `/register/verify?token=${verifyToken}`,
        guardian_invite_token: inviteToken ?? null,
        guardian_invite_url: inviteToken ? `/register/guardian-invite?token=${inviteToken}` : null,
        student_profile_id:
          payload.flow === 'STUDENT_SELF' ? `local-student-${Date.now().toString(36)}` : null,
      },
    },
  };
}

export async function verifyEmailToken(token: string): Promise<
  | { ok: true; source: DataSource; data: VerifyEmailDTO }
  | { ok: false; error: string }
> {
  const res = await requestJson<VerifyEmailDTO>('/auth/verify', {
    method: 'POST',
    body: { token },
    timeoutMs: 4000,
  });

  if (res.kind === 'ok') {
    saveAuthToken(res.data.access_token);
    return { ok: true, source: 'postgres', data: res.data };
  }
  if (res.kind === 'http_error') {
    return { ok: false, error: res.detail };
  }

  // Local preview verification fallback
  const records = readLocalPreviewRecords();
  const idx = records.findIndex((r) => r.verifyToken === token);
  if (idx === -1) {
    return { ok: false, error: 'Tautan sudah tidak berlaku. Kirim tautan baru.' };
  }
  const rec = records[idx];
  if (rec.verified) {
    return { ok: false, error: 'Tautan sudah tidak berlaku. Kirim tautan baru.' };
  }
  records[idx] = { ...rec, verified: true };
  writeLocalPreviewRecords(records);

  return {
    ok: true,
    source: 'local',
    data: {
      message: rec.requiresGuardianConsent
        ? 'Email berhasil diverifikasi. Menunggu persetujuan orang tua sebelum profil siswa aktif.'
        : 'Email berhasil diverifikasi. Akun Anda sudah aktif.',
      user_status: 'ACTIVE',
      roles: rec.flow === 'GUARDIAN_FIRST' ? ['GUARDIAN'] : ['STUDENT'],
      student_profile_id: rec.flow === 'STUDENT_SELF' ? `local-student-${idx}` : null,
      student_profile_status:
        rec.flow === 'STUDENT_SELF'
          ? rec.requiresGuardianConsent
            ? 'PENDING_CONSENT'
            : 'ACTIVE'
          : null,
      requires_guardian_consent: rec.requiresGuardianConsent,
      guardian_email: rec.guardianEmail ?? null,
      access_token: `local-jwt-${rec.verifyToken}`,
      token_type: 'bearer',
    },
  };
}

export async function resendVerificationEmail(email: string): Promise<{
  ok: boolean;
  source: DataSource;
  message: string;
  dev_preview?: DevPreviewLinks | null;
}> {
  const res = await requestJson<{ message: string; dev_preview?: DevPreviewLinks | null }>(
    '/auth/resend-verification',
    {
      method: 'POST',
      body: { email: email.trim().toLowerCase() },
      timeoutMs: 3000,
    }
  );
  if (res.kind === 'ok') {
    return {
      ok: true,
      source: 'postgres',
      message: res.data.message,
      dev_preview: res.data.dev_preview,
    };
  }
  const newToken = `local-verify-${Math.random().toString(36).slice(2, 12)}`;
  const records = readLocalPreviewRecords();
  const idx = records.findIndex((r) => r.email === email.trim().toLowerCase() && !r.verified);
  if (idx !== -1) {
    records[idx] = { ...records[idx], verifyToken: newToken };
    writeLocalPreviewRecords(records);
  }
  return {
    ok: true,
    source: 'local',
    message:
      'Jika alamat email dapat digunakan, kami akan mengirim petunjuk berikutnya. Cek kotak masuk.',
    dev_preview: { verify_token: newToken, verify_url: `/register/verify?token=${newToken}` },
  };
}

export async function createChildProfile(
  payload: CreateChildPayload,
  authToken: string | null
): Promise<
  | { ok: true; source: DataSource; data: CreateChildDTO }
  | { ok: false; error: string }
> {
  const res = await requestJson<CreateChildDTO>('/students', {
    method: 'POST',
    body: payload as unknown as Record<string, unknown>,
    token: authToken,
    timeoutMs: 4000,
  });

  if (res.kind === 'ok') {
    return { ok: true, source: 'postgres', data: res.data };
  }
  if (res.kind === 'http_error') {
    return { ok: false, error: res.detail };
  }

  const needsReview = payload.relationship === 'OTHER';
  return {
    ok: true,
    source: 'local',
    data: {
      student_profile_id: `local-child-${Date.now().toString(36)}`,
      student_status: needsReview ? 'PENDING_CONSENT' : 'ACTIVE',
      link_id: `local-link-${Date.now().toString(36)}`,
      link_status: needsReview ? 'PENDING_REVIEW' : 'ACTIVE',
      school_request_status: payload.school_request ? 'PENDING' : null,
      message: needsReview
        ? 'Profil anak tersimpan dan hubungan wali sedang menunggu tinjauan admin.'
        : 'Profil anak berhasil dibuat dan langsung aktif!',
    },
  };
}

export async function resendGuardianInvite(
  studentProfileId: string,
  guardianEmail: string,
  authToken: string | null
): Promise<{
  ok: boolean;
  source: DataSource;
  message: string;
  dev_preview?: DevPreviewLinks | null;
}> {
  const res = await requestJson<{ message: string; dev_preview?: DevPreviewLinks | null }>(
    `/students/${encodeURIComponent(studentProfileId)}/guardian-invites`,
    {
      method: 'POST',
      body: { guardian_email: guardianEmail.trim().toLowerCase() },
      token: authToken,
      timeoutMs: 3000,
    }
  );
  if (res.kind === 'ok') {
    return {
      ok: true,
      source: 'postgres',
      message: res.data.message,
      dev_preview: res.data.dev_preview,
    };
  }
  const newInviteToken = `local-invite-${Math.random().toString(36).slice(2, 12)}`;
  const records = readLocalPreviewRecords();
  const idx = records.findIndex(
    (r) => r.guardianEmail === guardianEmail.trim().toLowerCase() && !r.guardianApproved
  );
  if (idx !== -1) {
    records[idx] = { ...records[idx], inviteToken: newInviteToken };
    writeLocalPreviewRecords(records);
  }
  return {
    ok: true,
    source: 'local',
    message: 'Undangan persetujuan wali telah dikirim ulang ke email orang tua/wali.',
    dev_preview: {
      guardian_invite_token: newInviteToken,
      guardian_invite_url: `/register/guardian-invite?token=${newInviteToken}`,
    },
  };
}

export async function confirmGuardianLink(
  payload: {
    invitation_token: string;
    relationship: GuardianRelationship;
    core_consent_accepted: boolean;
  },
  authToken: string | null
): Promise<
  | { ok: true; source: DataSource; data: GuardianLinkConfirmDTO }
  | { ok: false; error: string }
> {
  const res = await requestJson<GuardianLinkConfirmDTO>('/guardians/link', {
    method: 'POST',
    body: payload,
    token: authToken,
    timeoutMs: 4000,
  });

  if (res.kind === 'ok') {
    return { ok: true, source: 'postgres', data: res.data };
  }
  if (res.kind === 'http_error') {
    return { ok: false, error: res.detail };
  }

  const records = readLocalPreviewRecords();
  const idx = records.findIndex((r) => r.inviteToken === payload.invitation_token);
  if (idx !== -1) {
    if (records[idx].guardianApproved) {
      return { ok: false, error: 'Tautan sudah tidak berlaku. Kirim tautan baru.' };
    }
    records[idx] = { ...records[idx], guardianApproved: true };
    writeLocalPreviewRecords(records);
  }

  const needsReview = payload.relationship === 'OTHER';
  return {
    ok: true,
    source: 'local',
    data: {
      link_id: `local-link-${Date.now().toString(36)}`,
      link_status: needsReview ? 'PENDING_REVIEW' : 'ACTIVE',
      student_profile_id: `local-student-${Date.now().toString(36)}`,
      student_status: needsReview ? 'PENDING_CONSENT' : 'ACTIVE',
      message: needsReview
        ? 'Persetujuan dicatat dan hubungan wali sedang menunggu tinjauan admin.'
        : 'Persetujuan berhasil dikonfirmasi. Profil siswa kini aktif!',
    },
  };
}

export function getLocalInvitePreview(token: string): {
  studentName: string;
  studentEmail: string;
  guardianEmail: string;
} | null {
  const rec = readLocalPreviewRecords().find((r) => r.inviteToken === token);
  if (!rec) return null;
  return {
    studentName: rec.studentName || rec.fullName,
    studentEmail: rec.email,
    guardianEmail: rec.guardianEmail || 'wali@example.com',
  };
}
