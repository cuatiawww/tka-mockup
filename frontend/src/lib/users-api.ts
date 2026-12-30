/**
 * Typed Admin Account Management CRUD API client (`/api/v1/users`).
 */

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:8000/api/v1';

const TOKEN_KEY = 'garuda_cerdas_jwt_v1';

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${escaped}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export type UsersApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; detail: string; unreachable?: boolean };

async function callUsersApi<T>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<UsersApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 8000);
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (method !== 'GET' && method !== 'HEAD') {
    const csrf = readCookie('gc_csrf');
    if (csrf) headers['X-CSRF-Token'] = csrf;
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      credentials: 'include',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as T;
      return { ok: true, data };
    }
    let detail = `Permintaan gagal (${res.status}).`;
    try {
      const err = (await res.json()) as { detail?: string | Array<{ msg?: string }> };
      if (typeof err.detail === 'string') {
        detail = err.detail;
      } else if (Array.isArray(err.detail) && err.detail[0]?.msg) {
        detail = err.detail[0].msg;
      }
    } catch {
      // ignore non-json
    }
    return { ok: false, status: res.status, detail };
  } catch {
    clearTimeout(timer);
    return {
      ok: false,
      status: 0,
      detail: 'Layanan server sedang tidak dapat dijangkau.',
      unreachable: true,
    };
  }
}

export type AdminUserRole = 'super_admin' | 'guru' | 'orang_tua' | 'murid';

export interface AdminUserDTO {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  role: string;
  active: boolean;
  nisn: string | null;
  jenjang: 'SD' | 'SMP' | 'SMA_SMK' | null;
  kelas: string | null;
  school_name: string | null;
  chosen_subject_ids: string[];
  parent_name: string | null;
  parent_consent: boolean;
  created_at: string;
}

export function labelAdminUserRole(role: string): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'guru':
      return 'Guru / Kontributor';
    case 'orang_tua':
      return 'Orang Tua / Wali';
    case 'murid':
      return 'Siswa';
    default:
      return role;
  }
}

export async function apiAdminListUsers(params?: {
  role?: string;
  query?: string;
  active?: boolean;
}) {
  const sp = new URLSearchParams();
  if (params?.role && params.role !== 'all') sp.set('role', params.role);
  if (params?.query) sp.set('query', params.query);
  if (params?.active !== undefined) sp.set('active', String(params.active));
  const qs = sp.toString();
  return callUsersApi<AdminUserDTO[]>(`/users${qs ? `?${qs}` : ''}`);
}

export async function apiAdminGetUser(userId: string) {
  return callUsersApi<AdminUserDTO>(`/users/${encodeURIComponent(userId)}`);
}

export async function apiAdminCreateUser(payload: {
  name: string;
  email: string;
  phone?: string | null;
  password: string;
  role: AdminUserRole;
  nisn?: string | null;
  jenjang?: 'SD' | 'SMP' | 'SMA_SMK' | null;
  kelas?: string | null;
  school_name?: string | null;
  parent_name?: string | null;
  parent_consent?: boolean;
}) {
  return callUsersApi<AdminUserDTO>('/users', { method: 'POST', body: payload });
}

export async function apiAdminUpdateUser(
  userId: string,
  payload: Partial<{
    name: string;
    email: string;
    phone: string | null;
    role: AdminUserRole;
    active: boolean;
    status: 'ACTIVE' | 'SUSPENDED' | 'PENDING_VERIFICATION';
    nisn: string | null;
    jenjang: 'SD' | 'SMP' | 'SMA_SMK' | null;
    kelas: string | null;
    school_name: string | null;
    parent_name: string | null;
    parent_consent: boolean;
    new_password: string;
  }>
) {
  return callUsersApi<AdminUserDTO>(`/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function apiAdminDeleteUser(userId: string) {
  return callUsersApi<{ mode: 'deleted' | 'deactivated'; message: string }>(
    `/users/${encodeURIComponent(userId)}`,
    { method: 'DELETE' }
  );
}
