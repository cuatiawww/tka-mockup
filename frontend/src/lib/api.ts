import type { Jenjang, UserAccount, UserRole } from '@/types/tka';

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:8000/api/v1';

const TOKEN_KEY = 'garuda_cerdas_jwt_v1';

export interface BackendUserDTO {
  id: string;
  name: string;
  email: string;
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

export interface BackendAuthResponse {
  access_token: string;
  token_type: string;
  user: BackendUserDTO;
}

export function saveAuthToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  if (!token) window.localStorage.removeItem(TOKEN_KEY);
  else window.localStorage.setItem(TOKEN_KEY, token);
}

export function loadAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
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

async function postJson<T>(
  path: string,
  body: Record<string, unknown>,
  timeoutMs = 2500
): Promise<
  | { kind: 'ok'; data: T }
  | { kind: 'http_error'; status: number; detail: string }
  | { kind: 'unreachable' }
> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        kind: 'http_error',
        status: res.status,
        detail: typeof payload?.detail === 'string' ? payload.detail : 'Permintaan gagal diproses.',
      };
    }
    return { kind: 'ok', data: payload as T };
  } catch {
    return { kind: 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

export async function apiLogin(email: string, password: string) {
  return postJson<BackendAuthResponse>('/auth/login', { email, password });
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
  return postJson<BackendAuthResponse>('/auth/register', payload);
}
