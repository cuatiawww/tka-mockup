import type { Jenjang, UserAccount, UserRole } from '@/types/tka';

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:8000/api/v1';

const TOKEN_KEY = 'garuda_cerdas_jwt_v1';

export interface BackendUserDTO {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  status?: string;
  role: string;
  active: boolean;
  nisn?: string | null;
  jenjang?: string | null;
  kelas?: string | null;
  school_name?: string | null;
  chosen_subject_ids?: string[];
  parent_name?: string | null;
  parent_consent?: boolean;
  is_demo_seed?: boolean;
  created_at: string;
}

export interface AuthActorSummary {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  status: string;
  email_verified_at?: string | null;
  password_changed_at?: string | null;
  last_login_at?: string | null;
}

export interface StudentContextItem {
  id: string;
  full_name: string;
  level_code: string;
  level_name: string;
  grade_name: string;
  school_name?: string | null;
  status: string;
  relationship?: string | null;
  is_sd_managed: boolean;
}

export interface AuthContextDTO {
  actor: AuthActorSummary;
  roles: string[];
  permissions: string[];
  scope: 'FULL' | 'VERIFY_ONLY' | 'CONSENT_ONLY' | 'MFA_PENDING' | string;
  active_role?: string | null;
  active_student?: StudentContextItem | null;
  next_route: string;
  remember_me: boolean;
  mfa_verified: boolean;
  guardian_email?: string | null;
  access_token?: string | null;
  token_type?: string;
  user: BackendUserDTO;
}

export interface AuthContextsListDTO {
  roles: Array<{ id: string; code: string; name: string }>;
  students: StudentContextItem[];
  active_role?: string | null;
  active_student_id?: string | null;
}

export interface ForgotPasswordDTO {
  message: string;
  dev_preview?: {
    reset_token: string;
    reset_url: string;
  } | null;
}

export type ApiResult<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'http_error'; status: number; detail: string }
  | { kind: 'unreachable' };

export function saveAuthToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (!token) window.localStorage.removeItem(TOKEN_KEY);
  else window.localStorage.setItem(TOKEN_KEY, token);
}

export function loadAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function readCsrfCookie(): string | null {
  if (typeof document === 'undefined') return null;
  const match = document.cookie.match(/(?:^|;\s*)gc_csrf=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function mapBackendUser(dto: BackendUserDTO): UserAccount {
  const allowedRole: UserRole =
    dto.role === 'super_admin' || dto.role === 'guru' ? dto.role : 'murid';
  const jenjang =
    dto.jenjang === 'SD' || dto.jenjang === 'SMP' || dto.jenjang === 'SMA_SMK'
      ? (dto.jenjang as Jenjang)
      : undefined;

  return {
    id: dto.id,
    name: dto.name,
    email: dto.email,
    password: '',
    role: allowedRole,
    active: dto.active,
    nisn: dto.nisn ?? undefined,
    jenjang,
    kelas: dto.kelas ?? undefined,
    chosenSubjectIds: dto.chosen_subject_ids ?? [],
    isDemoSeed: Boolean(dto.is_demo_seed),
    createdAt: dto.created_at,
  };
}

async function fetchApi<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: Record<string, unknown>;
    timeoutMs?: number;
  } = {}
): Promise<ApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 4000);
  try {
    const method = options.method ?? 'GET';
    const headers: Record<string, string> = {};
    if (options.body) headers['Content-Type'] = 'application/json';

    // Attach double-submit CSRF header for all mutating cookie-authenticated requests
    if (method !== 'GET') {
      const csrf = readCsrfCookie();
      if (csrf) headers['X-CSRF-Token'] = csrf;
    }

    const token = loadAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: options.body ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    if (res.status === 204) {
      return { kind: 'ok', data: undefined as T };
    }

    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      const detail =
        typeof payload?.detail === 'string'
          ? payload.detail
          : Array.isArray(payload?.detail) && payload.detail[0]?.msg
            ? String(payload.detail[0].msg)
            : 'Permintaan belum dapat diproses. Silakan coba lagi.';
      return { kind: 'http_error', status: res.status, detail };
    }
    return { kind: 'ok', data: payload as T };
  } catch {
    return { kind: 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

export async function apiLogin(email: string, password: string, rememberMe = false) {
  return fetchApi<AuthContextDTO>('/auth/login', {
    method: 'POST',
    body: { email, password, remember_me: rememberMe },
  });
}

export async function apiGetMe() {
  return fetchApi<AuthContextDTO>('/auth/me', { method: 'GET', timeoutMs: 2500 });
}

export async function apiForgotPassword(email: string) {
  return fetchApi<ForgotPasswordDTO>('/auth/forgot-password', {
    method: 'POST',
    body: { email },
  });
}

export async function apiResetPassword(token: string, password: string, confirmation: string) {
  return fetchApi<void>('/auth/reset-password', {
    method: 'POST',
    body: { token, password, confirmation },
  });
}

export async function apiResendVerificationFromSession(email?: string) {
  return fetchApi<{
    message: string;
    dev_preview?: { verify_token?: string | null; verify_url?: string | null } | null;
  }>('/auth/resend-verification', {
    method: 'POST',
    body: email ? { email } : {},
  });
}

export async function apiGetContexts() {
  return fetchApi<AuthContextsListDTO>('/auth/contexts', { method: 'GET' });
}

export async function apiSwitchContext(payload: {
  role_code?: string;
  student_id?: string;
  clear_student?: boolean;
}) {
  return fetchApi<AuthContextDTO>('/auth/switch-context', {
    method: 'POST',
    body: payload,
  });
}

export async function apiLogout() {
  const res = await fetchApi<void>('/auth/logout', { method: 'POST', timeoutMs: 2500 });
  saveAuthToken(null);
  return res;
}

export async function apiLogoutAll() {
  const res = await fetchApi<void>('/auth/logout-all', { method: 'POST', timeoutMs: 2500 });
  saveAuthToken(null);
  return res;
}

export async function apiRegister(payload: {
  name: string;
  email: string;
  password: string;
  nisn?: string;
  jenjang?: Jenjang;
  kelas?: string;
  school_name?: string;
  chosen_subject_ids?: string[];
  parent_name?: string;
  parent_consent?: boolean;
}) {
  return fetchApi<AuthContextDTO>('/auth/register', {
    method: 'POST',
    body: payload,
  });
}

// ============================================================================
// GC-00 Public Landing & GC-03 Student Dashboard APIs
// ============================================================================

export interface PublicPackageDTO {
  id: string;
  slug: string;
  level_code: 'SD' | 'SMP' | 'SMA';
  level_label: string;
  name: string;
  short_description: string;
  subjects: string[];
  question_count: number;
  duration_minutes: number;
  price_idr: number;
  price_unit: string;
  price_note: string;
  requires_guardian_registration: boolean;
  status: 'PUBLISHED';
}

export interface StudentDashboardDTO {
  state: 'EMPTY' | 'READY' | 'IN_PROGRESS' | 'RESULT_AVAILABLE';
  profile: {
    student_id: string;
    full_name: string;
    level_code: string;
    level_name: string;
    grade_name: string;
    status: string;
    is_guardian_context: boolean;
  };
  eligibility: {
    can_start_tryout: boolean;
    has_active_entitlement: boolean;
    requires_guardian_checkout: boolean;
  };
  next_action: {
    type: 'RESUME_ATTEMPT' | 'START_PACKAGE' | 'BROWSE_PACKAGES';
    label: string;
    route: string;
  };
  active_entitlements: Array<{
    entitlement_id: string;
    package_id: string;
    package_name: string;
    level_code: string;
    expires_at: string;
    remaining_attempts: number;
  }>;
  latest_attempts: Array<{
    attempt_id: string;
    package_id: string;
    package_name: string;
    state: 'IN_PROGRESS' | 'COMPLETED' | 'EXPIRED';
    completed_at?: string | null;
    score?: number | null;
    result_id?: string | null;
  }>;
  stats: {
    completed_tryouts: number;
    active_packages_count: number;
    average_score: number | null;
    score_scale: string;
    progress_series: Array<{
      label: string;
      tested_at: string;
      score: number;
      scale: string;
    }>;
  };
  recommendations: Array<{
    competency: string;
    label: string;
    route: string;
  }>;
  feature_flags: {
    ai_practice_enabled: boolean;
    ability_profile_enabled: boolean;
    voucher_enabled: boolean;
  };
}

export async function apiGetPublicPackages(level?: 'SD' | 'SMP' | 'SMA') {
  const qs = level ? `?level=${encodeURIComponent(level)}` : '';
  return fetchApi<PublicPackageDTO[]>(`/public/packages${qs}`, {
    method: 'GET',
    timeoutMs: 3000,
  });
}

export async function apiRecordFunnelEvent(payload: {
  event_name:
    | 'landing_view'
    | 'level_selected'
    | 'package_viewed'
    | 'package_selected'
    | 'cta_register_clicked'
    | 'cta_packages_clicked';
  level_code?: 'SD' | 'SMP' | 'SMA';
  package_slug?: string;
}) {
  return fetchApi<{ status: string }>('/analytics/events', {
    method: 'POST',
    body: payload,
    timeoutMs: 2000,
  });
}

export async function apiGetStudentDashboard() {
  return fetchApi<StudentDashboardDTO>('/student/dashboard', {
    method: 'GET',
    timeoutMs: 3500,
  });
}
