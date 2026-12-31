/**
 * GC-05-06 Integration API client (`/api/v1/admin/integration/*`)
 * Single canonical source-of-truth summary, subject code aliases, non-destructive dry-run audit & validation runs.
 */

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:8000/api/v1';

const TOKEN_KEY = 'garuda_cerdas_jwt_v1';
const LOCAL_ALIASES_KEY = 'garuda_cerdas_gc_int_aliases_v1';
const LOCAL_VAL_RUNS_KEY = 'garuda_cerdas_gc_int_val_runs_v1';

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

export type IntApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; detail: string; unreachable?: boolean };

async function callIntApi<T>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<IntApiResult<T>> {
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
    if (res.status === 204) {
      return { ok: true, data: undefined as unknown as T };
    }
    if (res.ok) {
      const data = (await res.json()) as T;
      return { ok: true, data };
    }
    let detail = `Permintaan gagal (${res.status}).`;
    try {
      const err = (await res.json()) as { detail?: string };
      if (typeof err.detail === 'string') detail = err.detail;
    } catch {
      // ignore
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

// =========================================================================
// Types
// =========================================================================

export interface IntegrationSubjectCount {
  subject_id: string;
  subject_code: string;
  subject_name: string;
  jenjang: string;
  total: number;
  published: number;
  pg: number;
  mcma: number;
  kategori: number;
}

export interface IntegrationReconciliationRow {
  key: string;
  metric: string;
  canonical_count: number;
  canonical_detail: string;
  legacy_count: number;
  status: 'SYNCED' | 'NEEDS_AUDIT';
}

export interface IntegrationSummaryDTO {
  generated_at: string;
  bank_soal: {
    total: number;
    published: number;
    draft: number;
    in_review: number;
    approved: number;
    archived: number;
    by_type: {
      SINGLE_CHOICE: number;
      MULTIPLE_CHOICE: number;
      TRUE_FALSE_GROUP: number;
    };
    by_subject: IntegrationSubjectCount[];
  };
  tryout_packages: {
    total: number;
    published: number;
    draft: number;
    archived: number;
    superseded: number;
  };
  grants: {
    total: number;
    active: number;
    expired: number;
    revoked: number;
  };
  cbt_attempts: {
    total: number;
    in_progress: number;
    submitted: number;
    expired: number;
    invalidated: number;
  };
  accounts: {
    total_users: number;
    super_admins: number;
    teachers: number;
    students: number;
    guardians: number;
  };
  legacy_audit: {
    legacy_questions_count: number;
    legacy_packages_count: number;
    legacy_attempts_count: number;
    mapped_verified: number;
    mapped_pending: number;
    mapped_conflict: number;
    aliases_count: number;
    validation_runs_count: number;
  };
  reconciliation_rows: IntegrationReconciliationRow[];
}

export interface SubjectAliasDTO {
  id: string;
  source_namespace: string;
  legacy_code: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  created_at: string;
}

export interface LegacyMappingDTO {
  id: string;
  source_namespace: string;
  legacy_id: string;
  question_id: string | null;
  question_code: string | null;
  question_version_id: string | null;
  status: 'PENDING' | 'VERIFIED' | 'CONFLICT';
  conflict_reason: string | null;
  raw_source: Record<string, unknown>;
  updated_at: string;
}

export interface DryRunReportDTO {
  checked_at: string;
  mutated_canonical: boolean;
  counts: {
    scanned: number;
    verified: number;
    pending: number;
    conflict: number;
  };
  items: Array<{
    legacy_id: string;
    jenjang: string;
    subject_id: string;
    resolved_subject_id: string | null;
    status: 'PENDING' | 'VERIFIED' | 'CONFLICT';
    conflict_reason: string | null;
    matched_question_version_id: string | null;
    stem_preview: string;
  }>;
}

export interface ValidationRunDTO {
  id: string;
  package_id: string;
  package_code: string;
  package_title: string;
  package_version_id: string;
  version_no: number;
  input_hash: string;
  status: 'PASS' | 'FAIL';
  checked_at: string;
  actor_name: string;
  issues: {
    summary?: { selected: number; passed: number; needs_fix: number };
    errors?: string[];
    item_errors?: Array<{ code: string; message: string }>;
  };
}

// =========================================================================
// API Functions
// =========================================================================

export async function apiIntegrationSummary() {
  return callIntApi<IntegrationSummaryDTO>('/admin/integration/summary');
}

export async function apiIntegrationListAliases() {
  return callIntApi<SubjectAliasDTO[]>('/admin/integration/subject-aliases');
}

export async function apiIntegrationCreateAlias(payload: {
  source_namespace: string;
  legacy_code: string;
  subject_id: string;
}) {
  return callIntApi<SubjectAliasDTO>('/admin/integration/subject-aliases', {
    method: 'POST',
    body: payload,
  });
}

export async function apiIntegrationDeleteAlias(aliasId: string) {
  return callIntApi<void>(
    `/admin/integration/subject-aliases/${encodeURIComponent(aliasId)}`,
    { method: 'DELETE' }
  );
}

export async function apiIntegrationListLegacyMappings(status?: string) {
  const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
  return callIntApi<LegacyMappingDTO[]>(`/admin/integration/legacy-mappings${qs}`);
}

export async function apiIntegrationRunDryRun() {
  return callIntApi<DryRunReportDTO>('/admin/integration/dry-run', { method: 'POST' });
}

export async function apiIntegrationListValidationRuns(packageVersionId?: string) {
  const qs = packageVersionId
    ? `?package_version_id=${encodeURIComponent(packageVersionId)}`
    : '';
  return callIntApi<ValidationRunDTO[]>(`/admin/integration/validation-runs${qs}`);
}

// =========================================================================
// Offline Fallback (Canonical Dataset)
// =========================================================================

export const FALLBACK_INTEGRATION_SUMMARY: IntegrationSummaryDTO = {
  generated_at: '2026-12-30T14:00:00Z',
  bank_soal: {
    total: 18,
    published: 16,
    draft: 1,
    in_review: 1,
    approved: 0,
    archived: 0,
    by_type: {
      SINGLE_CHOICE: 13,
      MULTIPLE_CHOICE: 3,
      TRUE_FALSE_GROUP: 2,
    },
    by_subject: [
      {
        subject_id: 'matematika-wajib',
        subject_code: 'MTK-SMA',
        subject_name: 'Matematika Wajib',
        jenjang: 'SMA',
        total: 6,
        published: 5,
        pg: 4,
        mcma: 1,
        kategori: 1,
      },
      {
        subject_id: 'bahasa-indonesia',
        subject_code: 'BIN-SMA',
        subject_name: 'Bahasa Indonesia',
        jenjang: 'SMA',
        total: 5,
        published: 5,
        pg: 4,
        mcma: 1,
        kategori: 0,
      },
      {
        subject_id: 'bahasa-inggris',
        subject_code: 'BIG-SMA',
        subject_name: 'Bahasa Inggris',
        jenjang: 'SMA',
        total: 4,
        published: 4,
        pg: 3,
        mcma: 1,
        kategori: 0,
      },
      {
        subject_id: 'matematika-smp',
        subject_code: 'MTK-SMP',
        subject_name: 'Matematika SMP',
        jenjang: 'SMP',
        total: 2,
        published: 1,
        pg: 1,
        mcma: 0,
        kategori: 1,
      },
      {
        subject_id: 'matematika-sd',
        subject_code: 'MTK-SD',
        subject_name: 'Matematika SD',
        jenjang: 'SD',
        total: 1,
        published: 1,
        pg: 1,
        mcma: 0,
        kategori: 0,
      },
    ],
  },
  tryout_packages: {
    total: 2,
    published: 1,
    draft: 1,
    archived: 0,
    superseded: 0,
  },
  grants: {
    total: 1,
    active: 1,
    expired: 0,
    revoked: 0,
  },
  cbt_attempts: {
    total: 1,
    in_progress: 0,
    submitted: 1,
    expired: 0,
    invalidated: 0,
  },
  accounts: {
    total_users: 6,
    super_admins: 1,
    teachers: 1,
    students: 3,
    guardians: 1,
  },
  legacy_audit: {
    legacy_questions_count: 0,
    legacy_packages_count: 0,
    legacy_attempts_count: 0,
    mapped_verified: 0,
    mapped_pending: 0,
    mapped_conflict: 0,
    aliases_count: 7,
    validation_runs_count: 2,
  },
  reconciliation_rows: [
    {
      key: 'bank_soal',
      metric: 'Bank Soal Aktif',
      canonical_count: 18,
      canonical_detail: '16 Terbit • 1 Draft • 1 Review',
      legacy_count: 0,
      status: 'SYNCED',
    },
    {
      key: 'paket_tryout',
      metric: 'Paket Try Out',
      canonical_count: 2,
      canonical_detail: '1 Terbit • 1 Draft',
      legacy_count: 0,
      status: 'SYNCED',
    },
    {
      key: 'sesi_cbt',
      metric: 'Sesi Ujian Aktual',
      canonical_count: 1,
      canonical_detail: '1 Selesai • 0 Berlangsung',
      legacy_count: 0,
      status: 'SYNCED',
    },
  ],
};

const INITIAL_FALLBACK_ALIASES: SubjectAliasDTO[] = [
  {
    id: 'al-1',
    source_namespace: 'IMPORT_CSV',
    legacy_code: 'MTK-W',
    subject_id: 'matematika-wajib',
    subject_code: 'MTK-SMA',
    subject_name: 'Matematika Wajib',
    created_at: '2026-12-30T08:00:00Z',
  },
  {
    id: 'al-2',
    source_namespace: 'IMPORT_CSV',
    legacy_code: 'MAT-SMA',
    subject_id: 'matematika-wajib',
    subject_code: 'MTK-SMA',
    subject_name: 'Matematika Wajib',
    created_at: '2026-12-30T08:00:00Z',
  },
  {
    id: 'al-3',
    source_namespace: 'IMPORT_CSV',
    legacy_code: 'BIN-W',
    subject_id: 'bahasa-indonesia',
    subject_code: 'BIN-SMA',
    subject_name: 'Bahasa Indonesia',
    created_at: '2026-12-30T08:00:00Z',
  },
  {
    id: 'al-4',
    source_namespace: 'IMPORT_CSV',
    legacy_code: 'ING-SMA',
    subject_id: 'bahasa-inggris',
    subject_code: 'BIG-SMA',
    subject_name: 'Bahasa Inggris',
    created_at: '2026-12-30T08:00:00Z',
  },
  {
    id: 'al-5',
    source_namespace: 'IMPORT_CSV',
    legacy_code: 'BIG-W',
    subject_id: 'bahasa-inggris',
    subject_code: 'BIG-SMA',
    subject_name: 'Bahasa Inggris',
    created_at: '2026-12-30T08:00:00Z',
  },
  {
    id: 'al-6',
    source_namespace: 'IMPORT_CSV',
    legacy_code: 'MAT-SMP',
    subject_id: 'matematika-smp',
    subject_code: 'MTK-SMP',
    subject_name: 'Matematika SMP',
    created_at: '2026-12-30T08:00:00Z',
  },
  {
    id: 'al-7',
    source_namespace: 'IMPORT_CSV',
    legacy_code: 'MAT-SD',
    subject_id: 'matematika-sd',
    subject_code: 'MTK-SD',
    subject_name: 'Matematika SD',
    created_at: '2026-12-30T08:00:00Z',
  },
];

const INITIAL_FALLBACK_VALIDATION_RUNS: ValidationRunDTO[] = [
  {
    id: 'vr-1',
    package_id: 'pkg-local-pilot-sma',
    package_code: 'PKG-SMA-PILOT-01',
    package_title: 'Pilot SMA Diagnostik',
    package_version_id: 'pkgv-local-pilot-sma-1',
    version_no: 1,
    input_hash: '7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069',
    status: 'PASS',
    checked_at: '2026-12-30T09:55:00Z',
    actor_name: 'Nadia Kusuma',
    issues: {
      summary: { selected: 10, passed: 10, needs_fix: 0 },
      errors: [],
      item_errors: [],
    },
  },
  {
    id: 'vr-2',
    package_id: 'pkg-local-full-sma',
    package_code: 'PKG-SMA-FULL-01',
    package_title: 'Try Out TKA SMA Lengkap (3 Wajib + 2 Pilihan)',
    package_version_id: 'pkgv-local-full-sma-1',
    version_no: 1,
    input_hash: 'a21c90ef34ab8912de45bc78901234567890abcdef1234567890abcdef123456',
    status: 'FAIL',
    checked_at: '2026-12-30T11:05:00Z',
    actor_name: 'Nadia Kusuma',
    issues: {
      summary: { selected: 0, passed: 0, needs_fix: 0 },
      errors: ['Jumlah soal terpilih belum memenuhi target blueprint (0/14 soal).'],
      item_errors: [],
    },
  },
];

export function loadLocalAliases(): SubjectAliasDTO[] {
  if (typeof window === 'undefined') return INITIAL_FALLBACK_ALIASES;
  try {
    const raw = window.localStorage.getItem(LOCAL_ALIASES_KEY);
    if (!raw) return INITIAL_FALLBACK_ALIASES;
    const parsed = JSON.parse(raw) as SubjectAliasDTO[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_FALLBACK_ALIASES;
  } catch {
    return INITIAL_FALLBACK_ALIASES;
  }
}

export function saveLocalAliases(items: SubjectAliasDTO[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_ALIASES_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadLocalValidationRuns(): ValidationRunDTO[] {
  if (typeof window === 'undefined') return INITIAL_FALLBACK_VALIDATION_RUNS;
  try {
    const raw = window.localStorage.getItem(LOCAL_VAL_RUNS_KEY);
    if (!raw) return INITIAL_FALLBACK_VALIDATION_RUNS;
    const parsed = JSON.parse(raw) as ValidationRunDTO[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_FALLBACK_VALIDATION_RUNS;
  } catch {
    return INITIAL_FALLBACK_VALIDATION_RUNS;
  }
}

export function saveLocalValidationRuns(items: ValidationRunDTO[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_VAL_RUNS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function labelQuestionPublishStatus(status: string): string {
  switch (status) {
    case 'PUBLISHED':
      return 'Telah terbit';
    case 'APPROVED':
      return 'Disetujui (Belum terbit)';
    case 'IN_REVIEW':
      return 'Menunggu tinjauan';
    case 'DRAFT':
      return 'Versi belum terbit';
    case 'REVISION_REQUIRED':
      return 'Perlu revisi';
    case 'ARCHIVED':
      return 'Diarsipkan';
    case 'SUPERSEDED':
      return 'Digantikan versi baru';
    default:
      return 'Versi belum terbit';
  }
}
