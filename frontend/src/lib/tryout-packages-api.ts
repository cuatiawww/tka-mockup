/**
 * GC-06 Paket Try Out API client (`/api/v1/admin/tryout-packages`, `/admin/package-versions`, `/admin/pilot-grants`, `/tryout-packages`, `/me/package-grants`)
 * with human-friendly Indonesian labels and seamless offline fallback for local preview.
 */

import publicSmaBankRaw from '@/data/public-sma-bank.json';

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:8000/api/v1';

const TOKEN_KEY = 'garuda_cerdas_jwt_v1';
const LOCAL_PKG_STORAGE_KEY = 'garuda_cerdas_gc06_packages_v2';
const LOCAL_GRANTS_STORAGE_KEY = 'garuda_cerdas_gc06_grants_v2';

export interface PublicSmaBankItem {
  code: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  competency_id: string;
  competency_name: string;
  question_type: string;
  difficulty: string;
  stimulus_html: string | null;
  stem_html: string;
  stem_text: string;
  explanation_html: string;
  source_ref: string;
  options: Array<{ id: string; label: string; content_html: string; is_correct: boolean }>;
}

export const PUBLIC_SMA_BANK: PublicSmaBankItem[] = publicSmaBankRaw as PublicSmaBankItem[];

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

export type PkgApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; detail: string; validation?: PkgValidationReport; unreachable?: boolean };

async function callPkgApi<T>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<PkgApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 10000);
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
    let validation: PkgValidationReport | undefined;
    try {
      const err = (await res.json()) as {
        detail?:
          | string
          | { message?: string; validation?: PkgValidationReport }
          | Array<{ msg?: string }>;
      };
      if (typeof err.detail === 'string') {
        detail = err.detail;
      } else if (Array.isArray(err.detail)) {
        if (err.detail[0]?.msg) detail = err.detail[0].msg;
      } else if (err.detail && typeof err.detail === 'object') {
        detail = err.detail.message || detail;
        validation = err.detail.validation;
      }
    } catch {
      // ignore non-json
    }
    return { ok: false, status: res.status, detail, validation };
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

export type PkgStatus = 'DRAFT' | 'PUBLISHED' | 'SUPERSEDED' | 'ARCHIVED';
export type PkgAccessType = 'PILOT_FREE' | 'PAID' | 'VOUCHER';
export type PkgSelectionMode = 'FIXED' | 'RANDOM_BLUEPRINT';
export type PkgSectionType = 'REQUIRED' | 'ELECTIVE';
export type GrantStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED';
export type GrantSourceType = 'PILOT_ADMIN' | 'VOUCHER' | 'ORDER';

export interface PkgMetaResponse {
  levels: Array<{ id: string; code: string; name: string }>;
  grades: Array<{ id: string; level_id: string; grade_no: number; name: string }>;
  subjects: Array<{
    id: string;
    code: string;
    name: string;
    category: string;
    jenjang: string[];
  }>;
  academic_years: Array<{ id: string; label: string; is_default: boolean }>;
  students: Array<{
    id: string;
    full_name: string;
    email: string | null;
    level_id: string;
    level_code: string;
    grade_name: string;
  }>;
}

export interface PublishedQuestionPoolItem {
  question_id: string;
  version_id: string;
  code: string;
  version_no: number;
  status: string;
  level_id: string;
  level_code: string;
  grade_id: string;
  grade_name: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  competency_id: string;
  competency_name: string;
  question_type: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  stem_html: string;
  stem_text: string;
  explanation_html: string | null;
  options: Array<{
    id: string;
    label: string;
    content_html: string;
    is_correct: boolean;
  }>;
}

export interface PkgSectionItemDTO {
  id?: string;
  question_version_id: string;
  question_id?: string | null;
  code: string;
  version_no: number;
  status: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  question_type: string;
  stem_preview: string;
  position: number;
  points: number;
}

export interface PkgSectionDTO {
  id?: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  section_type: PkgSectionType;
  position: number;
  target_count: number;
  selected_count: number;
  items?: PkgSectionItemDTO[];
}

export interface PkgValidationItemRow {
  item_id: string;
  section_id: string;
  question_id: string | null;
  question_version_id: string;
  code: string;
  version_no: number;
  subject_id: string;
  subject_name: string;
  question_status: string;
  valid: boolean;
  issues: string[];
  stem_preview: string;
  points: number;
}

export interface PkgValidationReport {
  valid: boolean;
  input_hash?: string;
  validation_run_id?: string;
  checked_at?: string;
  total_target: number;
  total_selected: number;
  summary?: {
    selected: number;
    passed: number;
    needs_fix: number;
  };
  checks: Array<{ key: string; label: string; detail?: string; ok: boolean }>;
  errors: string[];
  item_errors: Array<{ question_version_id: string; code: string; message: string }>;
  item_rows?: PkgValidationItemRow[];
}

export interface PkgVersionSummaryDTO {
  version_id: string;
  version_no: number;
  status: PkgStatus;
  price_idr: number;
  updated_at: string;
  published_at: string | null;
}

export interface PkgPublicationLogDTO {
  id: string;
  action: 'VALIDATED' | 'PUBLISHED' | 'SUPERSEDED' | 'ARCHIVED' | 'CLONED';
  note: string | null;
  actor_name: string;
  created_at: string;
}

export interface PkgDetailDTO {
  package_id: string;
  version_id: string;
  code: string;
  slug: string;
  version_no: number;
  revision_no: number;
  status: PkgStatus;
  title: string;
  description: string;
  level_id: string;
  level_code: string;
  level_name: string;
  grade_id: string;
  grade_no: number;
  grade_name: string;
  academic_year_id: string;
  academic_year_label: string;
  access_type: PkgAccessType;
  price_idr: number;
  duration_seconds: number;
  duration_minutes: number;
  max_attempts: number;
  opens_at: string | null;
  closes_at: string | null;
  access_days: number;
  selection_mode: PkgSelectionMode;
  scoring_policy: string;
  release_policy: {
    show_score_immediately?: boolean;
    show_explanation_after_submit?: boolean;
    hide_key_during_exam?: boolean;
  };
  total_target: number;
  total_selected: number;
  grants_count: number;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  sections: PkgSectionDTO[];
  versions?: PkgVersionSummaryDTO[];
  publication_logs?: PkgPublicationLogDTO[];
  validation?: PkgValidationReport;
}

export interface PkgListResponse {
  items: PkgDetailDTO[];
  total: number;
  page: number;
  limit: number;
  summary: {
    total: number;
    draft: number;
    published: number;
    archived: number;
  };
}

export interface PkgSavePayload {
  code?: string | null;
  slug?: string | null;
  title: string;
  description?: string | null;
  level_id: string;
  grade_id: string;
  academic_year_id: string;
  access_type: PkgAccessType;
  price_idr: number;
  duration_seconds: number;
  max_attempts: number;
  opens_at?: string | null;
  closes_at?: string | null;
  access_days: number;
  selection_mode: PkgSelectionMode;
  scoring_policy: string;
  release_policy: {
    show_score_immediately: boolean;
    show_explanation_after_submit: boolean;
    hide_key_during_exam: boolean;
  };
  sections: Array<{
    subject_id: string;
    section_type: PkgSectionType;
    position: number;
    target_count: number;
    items: Array<{
      question_version_id: string;
      position: number;
      points: number;
    }>;
  }>;
  revision_no?: number;
}

export interface StudentGrantDTO {
  id: string;
  student_id: string;
  student_name: string;
  student_email: string | null;
  student_level_code: string;
  student_grade_name: string;
  package_id: string;
  package_code: string;
  package_version_id: string;
  package_version_no: number;
  package_title: string;
  package_level_code: string;
  package_duration_minutes: number;
  source_type: GrantSourceType;
  source_ref: string;
  status: GrantStatus;
  granted_at: string;
  expires_at: string;
  max_attempts: number;
  used_attempts: number;
  remaining_attempts: number;
  price_snapshot_idr: number;
  note: string | null;
  revoked_reason: string | null;
  is_eligible: boolean;
  eligibility_reason: string | null;
  already_existed?: boolean;
}

// =========================================================================
// Human-friendly Indonesian Label & Formatters (Zero raw enum leaks!)
// =========================================================================

export function labelPkgStatus(s: PkgStatus): string {
  switch (s) {
    case 'DRAFT':
      return 'Draft';
    case 'PUBLISHED':
      return 'Dipublikasikan';
    case 'SUPERSEDED':
      return 'Digantikan';
    case 'ARCHIVED':
      return 'Diarsipkan';
  }
}

export function tonePkgStatus(s: PkgStatus): string {
  switch (s) {
    case 'DRAFT':
      return 'bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]';
    case 'PUBLISHED':
      return 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]';
    case 'SUPERSEDED':
      return 'bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]';
    case 'ARCHIVED':
      return 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]';
  }
}

export function labelAccessType(a: PkgAccessType): string {
  switch (a) {
    case 'PILOT_FREE':
      return 'Gratis Pilot';
    case 'PAID':
      return 'Berbayar';
    case 'VOUCHER':
      return 'Voucher';
  }
}

export function toneAccessType(a: PkgAccessType): string {
  switch (a) {
    case 'PILOT_FREE':
      return 'bg-[#FEF2F2] text-[#B91C1C]';
    case 'PAID':
      return 'bg-[#EFF6FF] text-[#1D4ED8]';
    case 'VOUCHER':
      return 'bg-[#FFFBEB] text-[#B45309]';
  }
}

export function labelGrantStatus(s: GrantStatus): string {
  switch (s) {
    case 'ACTIVE':
      return 'Aktif';
    case 'EXPIRED':
      return 'Kedaluwarsa';
    case 'REVOKED':
      return 'Dicabut';
  }
}

export function toneGrantStatus(s: GrantStatus): string {
  switch (s) {
    case 'ACTIVE':
      return 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]';
    case 'EXPIRED':
      return 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]';
    case 'REVOKED':
      return 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]';
  }
}

export function labelGrantSource(s: GrantSourceType): string {
  switch (s) {
    case 'PILOT_ADMIN':
      return 'Pemberian Admin';
    case 'VOUCHER':
      return 'Voucher';
    case 'ORDER':
      return 'Pembelian';
  }
}

export function labelPubAction(a: PkgPublicationLogDTO['action']): string {
  switch (a) {
    case 'VALIDATED':
      return 'Validasi';
    case 'PUBLISHED':
      return 'Dipublikasikan';
    case 'SUPERSEDED':
      return 'Digantikan';
    case 'ARCHIVED':
      return 'Diarsipkan';
    case 'CLONED':
      return 'Versi Baru';
  }
}

export function formatRupiah(amount: number): string {
  if (!amount || amount <= 0) return 'Gratis';
  return `Rp${amount.toLocaleString('id-ID')}`;
}

export function formatJakartaDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso)) + ' WIB';
  } catch {
    return iso;
  }
}

// =========================================================================
// API Functions
// =========================================================================

export async function apiPkgGetMeta() {
  return callPkgApi<PkgMetaResponse>('/admin/tryout-packages/meta');
}

export async function apiPkgList(params?: {
  level_id?: string;
  grade_id?: string;
  status?: string;
  access_type?: string;
  query?: string;
  page?: number;
  limit?: number;
}) {
  const sp = new URLSearchParams();
  if (params?.level_id && params.level_id !== 'ALL') sp.set('level_id', params.level_id);
  if (params?.grade_id && params.grade_id !== 'ALL') sp.set('grade_id', params.grade_id);
  if (params?.status && params.status !== 'ALL') sp.set('status', params.status);
  if (params?.access_type && params.access_type !== 'ALL') sp.set('access_type', params.access_type);
  if (params?.query) sp.set('query', params.query);
  if (params?.page) sp.set('page', String(params.page));
  if (params?.limit) sp.set('limit', String(params.limit));
  const qs = sp.toString();
  return callPkgApi<PkgListResponse>(`/admin/tryout-packages${qs ? `?${qs}` : ''}`);
}

export async function apiPkgGet(packageId: string, versionId?: string) {
  const qs = versionId ? `?version_id=${encodeURIComponent(versionId)}` : '';
  return callPkgApi<PkgDetailDTO>(`/admin/tryout-packages/${encodeURIComponent(packageId)}${qs}`);
}

export async function apiPkgCreate(payload: PkgSavePayload) {
  return callPkgApi<PkgDetailDTO>('/admin/tryout-packages', { method: 'POST', body: payload });
}

export async function apiPkgUpdateVersion(versionId: string, payload: PkgSavePayload) {
  return callPkgApi<PkgDetailDTO>(`/admin/package-versions/${encodeURIComponent(versionId)}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function apiPkgValidateVersion(versionId: string) {
  return callPkgApi<PkgValidationReport>(
    `/admin/package-versions/${encodeURIComponent(versionId)}/validate`,
    { method: 'POST' }
  );
}

export async function apiPkgPublishVersion(
  versionId: string,
  revisionNo?: number,
  note?: string,
  expectedInputHash?: string
) {
  return callPkgApi<PkgDetailDTO>(
    `/admin/package-versions/${encodeURIComponent(versionId)}/publish`,
    {
      method: 'POST',
      body: {
        revision_no: revisionNo ?? null,
        expected_input_hash: expectedInputHash ?? null,
        note: note ?? null,
      },
    }
  );
}

export async function apiPkgRemoveDraftItem(versionId: string, itemId: string) {
  return callPkgApi<PkgDetailDTO>(
    `/admin/package-versions/${encodeURIComponent(versionId)}/items/${encodeURIComponent(itemId)}`,
    { method: 'DELETE' }
  );
}

export async function apiPkgArchiveVersion(versionId: string, note: string) {
  return callPkgApi<PkgDetailDTO>(
    `/admin/package-versions/${encodeURIComponent(versionId)}/archive`,
    { method: 'POST', body: { note } }
  );
}

export async function apiPkgCloneNewVersion(packageId: string) {
  return callPkgApi<PkgDetailDTO>(
    `/admin/tryout-packages/${encodeURIComponent(packageId)}/new-version`,
    { method: 'POST' }
  );
}

export async function apiPkgListPublishedQuestions(params?: {
  level_id?: string;
  grade_id?: string;
  subject_id?: string;
  difficulty?: string;
  query?: string;
  page?: number;
  limit?: number;
}) {
  const sp = new URLSearchParams();
  if (params?.level_id && params.level_id !== 'ALL') sp.set('level_id', params.level_id);
  if (params?.grade_id && params.grade_id !== 'ALL') sp.set('grade_id', params.grade_id);
  if (params?.subject_id && params.subject_id !== 'ALL') sp.set('subject_id', params.subject_id);
  if (params?.difficulty && params.difficulty !== 'ALL') sp.set('difficulty', params.difficulty);
  if (params?.query) sp.set('query', params.query);
  if (params?.page) sp.set('page', String(params.page));
  if (params?.limit) sp.set('limit', String(params.limit));
  const qs = sp.toString();
  return callPkgApi<{
    items: PublishedQuestionPoolItem[];
    total: number;
    page: number;
    limit: number;
  }>(`/admin/published-question-versions${qs ? `?${qs}` : ''}`);
}

export async function apiPkgListGrants(params?: {
  status?: string;
  package_version_id?: string;
  query?: string;
}) {
  const sp = new URLSearchParams();
  if (params?.status && params.status !== 'ALL') sp.set('status', params.status);
  if (params?.package_version_id) sp.set('package_version_id', params.package_version_id);
  if (params?.query) sp.set('query', params.query);
  const qs = sp.toString();
  return callPkgApi<StudentGrantDTO[]>(`/admin/pilot-grants${qs ? `?${qs}` : ''}`);
}

export async function apiPkgCreateGrant(payload: {
  student_id: string;
  package_version_id: string;
  source_type: 'PILOT_ADMIN' | 'VOUCHER';
  source_ref: string;
  access_days?: number;
  max_attempts?: number;
  note?: string;
}) {
  return callPkgApi<StudentGrantDTO>('/admin/pilot-grants', { method: 'POST', body: payload });
}

export async function apiPkgRevokeGrant(grantId: string, reason: string) {
  return callPkgApi<StudentGrantDTO>(
    `/admin/pilot-grants/${encodeURIComponent(grantId)}/revoke`,
    { method: 'POST', body: { reason } }
  );
}

export async function apiPublicListPackages(levelCode?: string) {
  const qs = levelCode ? `?level_code=${encodeURIComponent(levelCode)}` : '';
  return callPkgApi<PkgDetailDTO[]>(`/tryout-packages${qs}`);
}

export async function apiMePackageGrants() {
  return callPkgApi<StudentGrantDTO[]>('/me/package-grants');
}

// =========================================================================
// Client Fallback Dataset (for local dev preview without Python backend)
// =========================================================================

export const FALLBACK_PKG_META: PkgMetaResponse = {
  levels: [
    { id: 'lv-sd', code: 'SD', name: 'SD / MI' },
    { id: 'lv-smp', code: 'SMP', name: 'SMP / MTs' },
    { id: 'lv-sma', code: 'SMA', name: 'SMA / MA / SMK' },
  ],
  grades: [
    { id: 'gr-sd-4', level_id: 'lv-sd', grade_no: 4, name: 'Kelas 4' },
    { id: 'gr-sd-5', level_id: 'lv-sd', grade_no: 5, name: 'Kelas 5' },
    { id: 'gr-sd-6', level_id: 'lv-sd', grade_no: 6, name: 'Kelas 6' },
    { id: 'gr-smp-7', level_id: 'lv-smp', grade_no: 7, name: 'Kelas 7' },
    { id: 'gr-smp-8', level_id: 'lv-smp', grade_no: 8, name: 'Kelas 8' },
    { id: 'gr-smp-9', level_id: 'lv-smp', grade_no: 9, name: 'Kelas 9' },
    { id: 'gr-sma-10', level_id: 'lv-sma', grade_no: 10, name: 'Kelas 10' },
    { id: 'gr-sma-11', level_id: 'lv-sma', grade_no: 11, name: 'Kelas 11' },
    { id: 'gr-sma-12', level_id: 'lv-sma', grade_no: 12, name: 'Kelas 12' },
  ],
  subjects: [
    { id: 'matematika-sd', code: 'MTK-SD', name: 'Matematika SD', category: 'wajib', jenjang: ['SD'] },
    { id: 'bahasa-indonesia-sd', code: 'BIN-SD', name: 'Bahasa Indonesia SD', category: 'wajib', jenjang: ['SD'] },
    { id: 'matematika-smp', code: 'MTK-SMP', name: 'Matematika SMP', category: 'wajib', jenjang: ['SMP'] },
    { id: 'bahasa-indonesia-smp', code: 'BIN-SMP', name: 'Bahasa Indonesia SMP', category: 'wajib', jenjang: ['SMP'] },
    { id: 'matematika-wajib', code: 'MTK-SMA', name: 'Matematika Wajib', category: 'wajib', jenjang: ['SMA_SMK'] },
    { id: 'bahasa-indonesia', code: 'BIN-SMA', name: 'Bahasa Indonesia', category: 'wajib', jenjang: ['SMA_SMK'] },
    { id: 'bahasa-inggris', code: 'BIG-SMA', name: 'Bahasa Inggris', category: 'wajib', jenjang: ['SMA_SMK'] },
    { id: 'fisika', code: 'FIS-SMA', name: 'Fisika', category: 'pilihan', jenjang: ['SMA_SMK'] },
    { id: 'ekonomi', code: 'EKO-SMA', name: 'Ekonomi', category: 'pilihan', jenjang: ['SMA_SMK'] },
    { id: 'biologi', code: 'BIO-SMA', name: 'Biologi', category: 'pilihan', jenjang: ['SMA_SMK'] },
  ],
  academic_years: [
    { id: 'ay-2026', label: '2026/2027', is_default: true },
    { id: 'ay-2025', label: '2025/2026', is_default: false },
  ],
  students: [
    {
      id: 'stu-alya-sma',
      full_name: 'Alya Pratama',
      email: 'siswa@garudacerdas.id',
      level_id: 'lv-sma',
      level_code: 'SMA',
      grade_name: 'Kelas 12',
    },
    {
      id: 'stu-nara-sd',
      full_name: 'Nara Pratama',
      email: null,
      level_id: 'lv-sd',
      level_code: 'SD',
      grade_name: 'Kelas 5',
    },
  ],
};

export const FALLBACK_PUBLISHED_POOL: PublishedQuestionPoolItem[] = [
  {
    question_id: 'q-mat-1',
    version_id: 'qv-mat-1',
    code: 'MAT-SMA-001',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'matematika-wajib',
    subject_code: 'MTK-SMA',
    subject_name: 'Matematika Wajib',
    competency_id: 'comp-mtk-sma-alj',
    competency_name: 'Aljabar & Fungsi',
    question_type: 'SINGLE_CHOICE',
    difficulty: 'MEDIUM',
    stem_html: '<p>Di sebuah toko alat tulis, harga 3 buku dan 2 pulpen Rp31.000, sedangkan 2 buku dan 5 pulpen Rp39.000. Harga 1 buku dan 1 pulpen adalah ...</p>',
    stem_text: 'Di sebuah toko alat tulis, harga 3 buku dan 2 pulpen Rp31.000, sedangkan 2 buku dan 5 pulpen Rp39.000. Harga 1 buku dan 1 pulpen adalah ...',
    explanation_html: '<p>Diperoleh b = 7.000 dan p = 5.000, maka b + p = Rp12.000.</p>',
    options: [
      { id: 'o1', label: 'A', content_html: '<p>Rp10.000</p>', is_correct: false },
      { id: 'o2', label: 'B', content_html: '<p>Rp11.000</p>', is_correct: false },
      { id: 'o3', label: 'C', content_html: '<p>Rp12.000</p>', is_correct: true },
      { id: 'o4', label: 'D', content_html: '<p>Rp13.000</p>', is_correct: false },
    ],
  },
  {
    question_id: 'q-mat-2',
    version_id: 'qv-mat-2',
    code: 'MAT-SMA-002',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'matematika-wajib',
    subject_code: 'MTK-SMA',
    subject_name: 'Matematika Wajib',
    competency_id: 'comp-mtk-sma-alj',
    competency_name: 'Aljabar & Fungsi',
    question_type: 'SINGLE_CHOICE',
    difficulty: 'EASY',
    stem_html: '<p>Nilai minimum fungsi kuadrat f(x) = x<sup>2</sup> − 6x + 14 adalah ...</p>',
    stem_text: 'Nilai minimum fungsi kuadrat f(x) = x² − 6x + 14 adalah ...',
    explanation_html: '<p>Sumbu simetri x = 3 sehingga f(3) = 5.</p>',
    options: [
      { id: 'o1', label: 'A', content_html: '<p>3</p>', is_correct: false },
      { id: 'o2', label: 'B', content_html: '<p>5</p>', is_correct: true },
      { id: 'o3', label: 'C', content_html: '<p>8</p>', is_correct: false },
      { id: 'o4', label: 'D', content_html: '<p>11</p>', is_correct: false },
    ],
  },
  {
    question_id: 'q-mat-3',
    version_id: 'qv-mat-3',
    code: 'MAT-SMA-003',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'matematika-wajib',
    subject_code: 'MTK-SMA',
    subject_name: 'Matematika Wajib',
    competency_id: 'comp-mtk-sma-sta',
    competency_name: 'Statistika & Probabilitas',
    question_type: 'SINGLE_CHOICE',
    difficulty: 'HARD',
    stem_html: '<p>Rata-rata nilai 15 siswa adalah 78. Setelah 1 siswa baru bergabung, rata-rata menjadi 79. Nilai siswa baru tersebut adalah ...</p>',
    stem_text: 'Rata-rata nilai 15 siswa adalah 78. Setelah 1 siswa baru bergabung, rata-rata menjadi 79. Nilai siswa baru tersebut adalah ...',
    explanation_html: '<p>Total baru 16×79 = 1.264, dikurangi 15×78 = 1.170, hasilnya 94.</p>',
    options: [
      { id: 'o1', label: 'A', content_html: '<p>88</p>', is_correct: false },
      { id: 'o2', label: 'B', content_html: '<p>90</p>', is_correct: false },
      { id: 'o3', label: 'C', content_html: '<p>92</p>', is_correct: false },
      { id: 'o4', label: 'D', content_html: '<p>94</p>', is_correct: true },
    ],
  },
  {
    question_id: 'q-mat-4',
    version_id: 'qv-mat-4',
    code: 'MAT-SMA-004',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'matematika-wajib',
    subject_code: 'MTK-SMA',
    subject_name: 'Matematika Wajib',
    competency_id: 'comp-mtk-sma-sta',
    competency_name: 'Statistika & Probabilitas',
    question_type: 'SINGLE_CHOICE',
    difficulty: 'MEDIUM',
    stem_html: '<p>Dalam kotak terdapat 4 bola merah dan 6 bola biru. Peluang terambil 1 bola merah secara acak adalah ...</p>',
    stem_text: 'Dalam kotak terdapat 4 bola merah dan 6 bola biru. Peluang terambil 1 bola merah secara acak adalah ...',
    explanation_html: '<p>P = 4/10 = 2/5.</p>',
    options: [
      { id: 'o1', label: 'A', content_html: '<p>1/5</p>', is_correct: false },
      { id: 'o2', label: 'B', content_html: '<p>2/5</p>', is_correct: true },
      { id: 'o3', label: 'C', content_html: '<p>1/2</p>', is_correct: false },
      { id: 'o4', label: 'D', content_html: '<p>3/5</p>', is_correct: false },
    ],
  },
  {
    question_id: 'q-bin-1',
    version_id: 'qv-bin-1',
    code: 'BIN-SMA-001',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'bahasa-indonesia',
    subject_code: 'BIN-SMA',
    subject_name: 'Bahasa Indonesia',
    competency_id: 'comp-bin-sma-lit',
    competency_name: 'Literasi Membaca Akademik',
    question_type: 'SINGLE_CHOICE',
    difficulty: 'EASY',
    stem_html: '<p>Simpulan yang paling tepat berdasarkan paragraf mengenai manfaat transportasi publik listrik adalah ...</p>',
    stem_text: 'Simpulan yang paling tepat berdasarkan paragraf mengenai manfaat transportasi publik listrik adalah ...',
    explanation_html: '<p>Transportasi listrik menekan emisi karbon dan kebisingan kota.</p>',
    options: [
      { id: 'o1', label: 'A', content_html: '<p>Bebas biaya perawatan</p>', is_correct: false },
      { id: 'o2', label: 'B', content_html: '<p>Membawa manfaat lingkungan dan kenyamanan kota</p>', is_correct: true },
      { id: 'o3', label: 'C', content_html: '<p>Menghilangkan seluruh kendaraan pribadi</p>', is_correct: false },
    ],
  },
  {
    question_id: 'q-bin-2',
    version_id: 'qv-bin-2',
    code: 'BIN-SMA-002',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'bahasa-indonesia',
    subject_code: 'BIN-SMA',
    subject_name: 'Bahasa Indonesia',
    competency_id: 'comp-bin-sma-lit',
    competency_name: 'Literasi Membaca Akademik',
    question_type: 'SINGLE_CHOICE',
    difficulty: 'MEDIUM',
    stem_html: '<p>Manakah kalimat berikut yang paling efektif sesuai kaidah Bahasa Indonesia baku?</p>',
    stem_text: 'Manakah kalimat berikut yang paling efektif sesuai kaidah Bahasa Indonesia baku?',
    explanation_html: '<p>Kalimat "Hadirin dimohon segera memasuki aula" ringkas dan tidak pleonastis.</p>',
    options: [
      { id: 'o1', label: 'A', content_html: '<p>Para hadirin sekalian dimohon masuk aula.</p>', is_correct: false },
      { id: 'o2', label: 'B', content_html: '<p>Hadirin dimohon segera memasuki aula.</p>', is_correct: true },
      { id: 'o3', label: 'C', content_html: '<p>Kepada semua hadirin agar supaya masuk aula.</p>', is_correct: false },
    ],
  },
  {
    question_id: 'q-bin-3',
    version_id: 'qv-bin-3',
    code: 'BIN-SMA-003',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'bahasa-indonesia',
    subject_code: 'BIN-SMA',
    subject_name: 'Bahasa Indonesia',
    competency_id: 'comp-bin-sma-lit',
    competency_name: 'Literasi Membaca Akademik',
    question_type: 'SINGLE_CHOICE',
    difficulty: 'HARD',
    stem_html: '<p>Pesan tersirat yang disampaikan penulis tentang literasi digital adalah ...</p>',
    stem_text: 'Pesan tersirat yang disampaikan penulis tentang literasi digital adalah ...',
    explanation_html: '<p>Pembaca perlu membiasakan verifikasi sumber informasi di era digital.</p>',
    options: [
      { id: 'o1', label: 'A', content_html: '<p>Akses digital sebaiknya dibatasi total</p>', is_correct: false },
      { id: 'o2', label: 'B', content_html: '<p>Pembaca perlu membiasakan verifikasi sumber</p>', is_correct: true },
      { id: 'o3', label: 'C', content_html: '<p>Semua berita digital tidak akurat</p>', is_correct: false },
    ],
  },
  {
    question_id: 'q-ing-1',
    version_id: 'qv-ing-1',
    code: 'ING-SMA-001',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'bahasa-inggris',
    subject_code: 'BIG-SMA',
    subject_name: 'Bahasa Inggris',
    competency_id: 'comp-big-sma-rdg',
    competency_name: 'Reading Comprehension',
    question_type: 'SINGLE_CHOICE',
    difficulty: 'EASY',
    stem_html: '<p>According to the passage, why are regular short study breaks beneficial?</p>',
    stem_text: 'According to the passage, why are regular short study breaks beneficial?',
    explanation_html: '<p>Short breaks help consolidate concepts and sustain focus.</p>',
    options: [
      { id: 'o1', label: 'A', content_html: '<p>They eliminate review notes</p>', is_correct: false },
      { id: 'o2', label: 'B', content_html: '<p>They help consolidate concepts and sustain focus</p>', is_correct: true },
      { id: 'o3', label: 'C', content_html: '<p>They shorten the school calendar</p>', is_correct: false },
    ],
  },
  {
    question_id: 'q-ing-2',
    version_id: 'qv-ing-2',
    code: 'ING-SMA-002',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'bahasa-inggris',
    subject_code: 'BIG-SMA',
    subject_name: 'Bahasa Inggris',
    competency_id: 'comp-big-sma-rdg',
    competency_name: 'Reading Comprehension',
    question_type: 'SINGLE_CHOICE',
    difficulty: 'MEDIUM',
    stem_html: '<p>The word <em>equitable</em> in the sentence is closest in meaning to ...</p>',
    stem_text: 'The word equitable in the sentence is closest in meaning to ...',
    explanation_html: '<p>Equitable means fair and inclusive for everyone.</p>',
    options: [
      { id: 'o1', label: 'A', content_html: '<p>Expensive</p>', is_correct: false },
      { id: 'o2', label: 'B', content_html: '<p>Temporary</p>', is_correct: false },
      { id: 'o3', label: 'C', content_html: '<p>Fair and inclusive</p>', is_correct: true },
    ],
  },
  {
    question_id: 'q-ing-3',
    version_id: 'qv-ing-3',
    code: 'ING-SMA-003',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'bahasa-inggris',
    subject_code: 'BIG-SMA',
    subject_name: 'Bahasa Inggris',
    competency_id: 'comp-big-sma-rdg',
    competency_name: 'Reading Comprehension',
    question_type: 'SINGLE_CHOICE',
    difficulty: 'MEDIUM',
    stem_html: '<p>What can be inferred about mangrove restoration along coastal villages?</p>',
    stem_text: 'What can be inferred about mangrove restoration along coastal villages?',
    explanation_html: '<p>Mangroves act as an effective natural barrier against tidal floods.</p>',
    options: [
      { id: 'o1', label: 'A', content_html: '<p>Mangroves act as an effective natural barrier against tidal floods</p>', is_correct: true },
      { id: 'o2', label: 'B', content_html: '<p>Tidal flooding increased afterwards</p>', is_correct: false },
      { id: 'o3', label: 'C', content_html: '<p>Villages relocated permanently</p>', is_correct: false },
    ],
  },
];

const INITIAL_FALLBACK_PACKAGES: PkgDetailDTO[] = [
  {
    package_id: 'pkg-local-pilot-sma',
    version_id: 'pkgv-local-pilot-sma-1',
    code: 'PKG-SMA-PILOT-01',
    slug: 'pilot-sma-diagnostik',
    version_no: 1,
    revision_no: 1,
    status: 'PUBLISHED',
    title: 'Pilot SMA Diagnostik',
    description:
      'Paket evaluasi instrumen dan alur pelaksanaan try out SMA Kelas 12 mencakup 3 mata pelajaran wajib.',
    level_id: 'lv-sma',
    level_code: 'SMA',
    level_name: 'SMA / MA / SMK',
    grade_id: 'gr-sma-12',
    grade_no: 12,
    grade_name: 'Kelas 12',
    academic_year_id: 'ay-2026',
    academic_year_label: '2026/2027',
    access_type: 'PILOT_FREE',
    price_idr: 0,
    duration_seconds: 1500,
    duration_minutes: 25,
    max_attempts: 1,
    opens_at: '2026-12-29T00:00:00Z',
    closes_at: '2027-03-31T16:59:00Z',
    access_days: 30,
    selection_mode: 'FIXED',
    scoring_policy: 'EXACT_MATCH_V1',
    release_policy: {
      show_score_immediately: true,
      show_explanation_after_submit: true,
      hide_key_during_exam: true,
    },
    total_target: 10,
    total_selected: 10,
    grants_count: 1,
    published_at: '2026-12-30T10:00:00Z',
    created_at: '2026-12-30T09:00:00Z',
    updated_at: '2026-12-30T10:00:00Z',
    sections: [
      {
        id: 'sec-1',
        subject_id: 'matematika-wajib',
        subject_code: 'MTK-SMA',
        subject_name: 'Matematika Wajib',
        section_type: 'REQUIRED',
        position: 1,
        target_count: 4,
        selected_count: 4,
        items: FALLBACK_PUBLISHED_POOL.slice(0, 4).map((q, idx) => ({
          id: `it-m-${idx + 1}`,
          question_version_id: q.version_id,
          question_id: q.question_id,
          code: q.code,
          version_no: q.version_no,
          status: q.status,
          difficulty: q.difficulty,
          question_type: q.question_type,
          stem_preview: q.stem_text,
          position: idx + 1,
          points: 10,
        })),
      },
      {
        id: 'sec-2',
        subject_id: 'bahasa-indonesia',
        subject_code: 'BIN-SMA',
        subject_name: 'Bahasa Indonesia',
        section_type: 'REQUIRED',
        position: 2,
        target_count: 3,
        selected_count: 3,
        items: FALLBACK_PUBLISHED_POOL.slice(4, 7).map((q, idx) => ({
          id: `it-b-${idx + 1}`,
          question_version_id: q.version_id,
          question_id: q.question_id,
          code: q.code,
          version_no: q.version_no,
          status: q.status,
          difficulty: q.difficulty,
          question_type: q.question_type,
          stem_preview: q.stem_text,
          position: idx + 1,
          points: 10,
        })),
      },
      {
        id: 'sec-3',
        subject_id: 'bahasa-inggris',
        subject_code: 'BIG-SMA',
        subject_name: 'Bahasa Inggris',
        section_type: 'REQUIRED',
        position: 3,
        target_count: 3,
        selected_count: 3,
        items: FALLBACK_PUBLISHED_POOL.slice(7, 10).map((q, idx) => ({
          id: `it-e-${idx + 1}`,
          question_version_id: q.version_id,
          question_id: q.question_id,
          code: q.code,
          version_no: q.version_no,
          status: q.status,
          difficulty: q.difficulty,
          question_type: q.question_type,
          stem_preview: q.stem_text,
          position: idx + 1,
          points: 10,
        })),
      },
    ],
    versions: [
      {
        version_id: 'pkgv-local-pilot-sma-1',
        version_no: 1,
        status: 'PUBLISHED',
        price_idr: 0,
        updated_at: '2026-12-30T10:00:00Z',
        published_at: '2026-12-30T10:00:00Z',
      },
    ],
    publication_logs: [
      {
        id: 'log-1',
        action: 'PUBLISHED',
        note: 'Publikasi awal paket Pilot SMA Diagnostik (10 soal, 25 menit).',
        actor_name: 'Nadia Kusuma',
        created_at: '2026-12-30T10:00:00Z',
      },
    ],
  },
  {
    package_id: 'pkg-local-mtk-25',
    version_id: 'pkgv-local-mtk-25-1',
    code: 'PKG-SMA-MTK-25',
    slug: 'tryout-tka-sma-matematika-wajib-25',
    version_no: 1,
    revision_no: 1,
    status: 'PUBLISHED',
    title: 'Try Out TKA SMA — Matematika Wajib (25 Soal)',
    description:
      'Simulasi resmi Matematika Wajib TKA SMA (25 soal • 75 menit) mencakup Aljabar, Kuadrat, Barisan, Statistika, Peluang, Fungsi, Trigonometri, dan Kalkulus Dasar.',
    level_id: 'lv-sma',
    level_code: 'SMA',
    level_name: 'SMA / MA / SMK',
    grade_id: 'gr-sma-12',
    grade_no: 12,
    grade_name: 'Kelas 12',
    academic_year_id: 'ay-2026',
    academic_year_label: '2026/2027',
    access_type: 'PAID',
    price_idr: 25000,
    duration_seconds: 4500,
    duration_minutes: 75,
    max_attempts: 2,
    opens_at: '2026-12-29T00:00:00Z',
    closes_at: '2027-12-31T16:59:00Z',
    access_days: 30,
    selection_mode: 'FIXED',
    scoring_policy: 'EXACT_MATCH_V1',
    release_policy: {
      show_score_immediately: true,
      show_explanation_after_submit: true,
      hide_key_during_exam: true,
    },
    total_target: 25,
    total_selected: 25,
    grants_count: 0,
    published_at: '2027-01-01T08:00:00Z',
    created_at: '2027-01-01T08:00:00Z',
    updated_at: '2027-01-01T08:00:00Z',
    sections: [
      { id: 'mtk25-1', subject_id: 'matematika-wajib', subject_code: 'MTK-SMA', subject_name: 'Matematika Wajib', section_type: 'REQUIRED', position: 1, target_count: 25, selected_count: 25 },
    ],
    versions: [
      { version_id: 'pkgv-local-mtk-25-1', version_no: 1, status: 'PUBLISHED', price_idr: 25000, updated_at: '2027-01-01T08:00:00Z', published_at: '2027-01-01T08:00:00Z' },
    ],
    publication_logs: [],
  },
  {
    package_id: 'pkg-local-bin-20',
    version_id: 'pkgv-local-bin-20-1',
    code: 'PKG-SMA-BIN-20',
    slug: 'tryout-tka-sma-bahasa-indonesia-20',
    version_no: 1,
    revision_no: 1,
    status: 'PUBLISHED',
    title: 'Try Out TKA SMA — Bahasa Indonesia Wajib (20 Soal)',
    description:
      'Simulasi Bahasa Indonesia Wajib TKA SMA (20 soal • 75 menit) menguji pemahaman bacaan, gagasan utama, kebahasaan, dan penalaran teks berbasis korpus IndoMMLU SMA.',
    level_id: 'lv-sma',
    level_code: 'SMA',
    level_name: 'SMA / MA / SMK',
    grade_id: 'gr-sma-12',
    grade_no: 12,
    grade_name: 'Kelas 12',
    academic_year_id: 'ay-2026',
    academic_year_label: '2026/2027',
    access_type: 'PAID',
    price_idr: 25000,
    duration_seconds: 4500,
    duration_minutes: 75,
    max_attempts: 2,
    opens_at: '2026-12-29T00:00:00Z',
    closes_at: '2027-12-31T16:59:00Z',
    access_days: 30,
    selection_mode: 'FIXED',
    scoring_policy: 'EXACT_MATCH_V1',
    release_policy: {
      show_score_immediately: true,
      show_explanation_after_submit: true,
      hide_key_during_exam: true,
    },
    total_target: 20,
    total_selected: 20,
    grants_count: 0,
    published_at: '2027-01-01T08:00:00Z',
    created_at: '2027-01-01T08:00:00Z',
    updated_at: '2027-01-01T08:00:00Z',
    sections: [
      { id: 'bin20-1', subject_id: 'bahasa-indonesia', subject_code: 'BIN-SMA', subject_name: 'Bahasa Indonesia', section_type: 'REQUIRED', position: 1, target_count: 20, selected_count: 20 },
    ],
    versions: [
      { version_id: 'pkgv-local-bin-20-1', version_no: 1, status: 'PUBLISHED', price_idr: 25000, updated_at: '2027-01-01T08:00:00Z', published_at: '2027-01-01T08:00:00Z' },
    ],
    publication_logs: [],
  },
  {
    package_id: 'pkg-local-big-20',
    version_id: 'pkgv-local-big-20-1',
    code: 'PKG-SMA-BIG-20',
    slug: 'tryout-tka-sma-bahasa-inggris-20',
    version_no: 1,
    revision_no: 1,
    status: 'PUBLISHED',
    title: 'Try Out TKA SMA — Bahasa Inggris Wajib (20 Soal)',
    description:
      'Simulasi Bahasa Inggris Wajib TKA SMA (20 soal • 75 menit) dengan wacana Reading Comprehension & Inference setara SMA berbasis korpus RACE High School.',
    level_id: 'lv-sma',
    level_code: 'SMA',
    level_name: 'SMA / MA / SMK',
    grade_id: 'gr-sma-12',
    grade_no: 12,
    grade_name: 'Kelas 12',
    academic_year_id: 'ay-2026',
    academic_year_label: '2026/2027',
    access_type: 'PAID',
    price_idr: 25000,
    duration_seconds: 4500,
    duration_minutes: 75,
    max_attempts: 2,
    opens_at: '2026-12-29T00:00:00Z',
    closes_at: '2027-12-31T16:59:00Z',
    access_days: 30,
    selection_mode: 'FIXED',
    scoring_policy: 'EXACT_MATCH_V1',
    release_policy: {
      show_score_immediately: true,
      show_explanation_after_submit: true,
      hide_key_during_exam: true,
    },
    total_target: 20,
    total_selected: 20,
    grants_count: 0,
    published_at: '2027-01-01T08:00:00Z',
    created_at: '2027-01-01T08:00:00Z',
    updated_at: '2027-01-01T08:00:00Z',
    sections: [
      { id: 'big20-1', subject_id: 'bahasa-inggris', subject_code: 'BIG-SMA', subject_name: 'Bahasa Inggris', section_type: 'REQUIRED', position: 1, target_count: 20, selected_count: 20 },
    ],
    versions: [
      { version_id: 'pkgv-local-big-20-1', version_no: 1, status: 'PUBLISHED', price_idr: 25000, updated_at: '2027-01-01T08:00:00Z', published_at: '2027-01-01T08:00:00Z' },
    ],
    publication_logs: [],
  },
  {
    package_id: 'pkg-local-full-65',
    version_id: 'pkgv-local-full-65-1',
    code: 'PKG-SMA-FULL-65',
    slug: 'tryout-tka-sma-lengkap-65-soal',
    version_no: 1,
    revision_no: 1,
    status: 'PUBLISHED',
    title: 'Try Out TKA SMA Lengkap — 3 Mapel Wajib (65 Soal)',
    description:
      'Paket lengkap gabungan 3 mata pelajaran wajib TKA SMA (25 Matematika + 20 Bahasa Indonesia + 20 Bahasa Inggris) dengan analisis kompetensi menyeluruh.',
    level_id: 'lv-sma',
    level_code: 'SMA',
    level_name: 'SMA / MA / SMK',
    grade_id: 'gr-sma-12',
    grade_no: 12,
    grade_name: 'Kelas 12',
    academic_year_id: 'ay-2026',
    academic_year_label: '2026/2027',
    access_type: 'PAID',
    price_idr: 45000,
    duration_seconds: 9000,
    duration_minutes: 150,
    max_attempts: 2,
    opens_at: '2026-12-29T00:00:00Z',
    closes_at: '2027-12-31T16:59:00Z',
    access_days: 30,
    selection_mode: 'FIXED',
    scoring_policy: 'EXACT_MATCH_V1',
    release_policy: {
      show_score_immediately: true,
      show_explanation_after_submit: true,
      hide_key_during_exam: true,
    },
    total_target: 65,
    total_selected: 65,
    grants_count: 0,
    published_at: '2027-01-01T08:00:00Z',
    created_at: '2027-01-01T08:00:00Z',
    updated_at: '2027-01-01T08:00:00Z',
    sections: [
      { id: 'f65-1', subject_id: 'matematika-wajib', subject_code: 'MTK-SMA', subject_name: 'Matematika Wajib', section_type: 'REQUIRED', position: 1, target_count: 25, selected_count: 25 },
      { id: 'f65-2', subject_id: 'bahasa-indonesia', subject_code: 'BIN-SMA', subject_name: 'Bahasa Indonesia', section_type: 'REQUIRED', position: 2, target_count: 20, selected_count: 20 },
      { id: 'f65-3', subject_id: 'bahasa-inggris', subject_code: 'BIG-SMA', subject_name: 'Bahasa Inggris', section_type: 'REQUIRED', position: 3, target_count: 20, selected_count: 20 },
    ],
    versions: [
      { version_id: 'pkgv-local-full-65-1', version_no: 1, status: 'PUBLISHED', price_idr: 45000, updated_at: '2027-01-01T08:00:00Z', published_at: '2027-01-01T08:00:00Z' },
    ],
    publication_logs: [],
  },
  {
    package_id: 'pkg-local-prem-sma',
    version_id: 'pkgv-local-prem-sma-1',
    code: 'PKG-SMA-PREM-01',
    slug: 'paket-tryout-diagnostik-sma-berbayar',
    version_no: 1,
    revision_no: 1,
    status: 'PUBLISHED',
    title: 'Paket Try Out Diagnostik SMA',
    description:
      'Simulasi lengkap TKA Wajib SMA Kelas 12 (Matematika Wajib, Bahasa Indonesia, Bahasa Inggris) dengan penilaian deterministik dan pembahasan lengkap.',
    level_id: 'lv-sma',
    level_code: 'SMA',
    level_name: 'SMA / MA / SMK',
    grade_id: 'gr-sma-12',
    grade_no: 12,
    grade_name: 'Kelas 12',
    academic_year_id: 'ay-2026',
    academic_year_label: '2026/2027',
    access_type: 'PAID',
    price_idr: 25000,
    duration_seconds: 1500,
    duration_minutes: 25,
    max_attempts: 1,
    opens_at: '2026-12-29T00:00:00Z',
    closes_at: '2027-06-30T16:59:00Z',
    access_days: 30,
    selection_mode: 'FIXED',
    scoring_policy: 'EXACT_MATCH_V1',
    release_policy: {
      show_score_immediately: true,
      show_explanation_after_submit: true,
      hide_key_during_exam: true,
    },
    total_target: 10,
    total_selected: 10,
    grants_count: 0,
    published_at: '2026-12-31T08:00:00Z',
    created_at: '2026-12-31T08:00:00Z',
    updated_at: '2026-12-31T08:00:00Z',
    sections: [
      { id: 'p-1', subject_id: 'matematika-wajib', subject_code: 'MTK-SMA', subject_name: 'Matematika Wajib', section_type: 'REQUIRED', position: 1, target_count: 4, selected_count: 4 },
      { id: 'p-2', subject_id: 'bahasa-indonesia', subject_code: 'BIN-SMA', subject_name: 'Bahasa Indonesia', section_type: 'REQUIRED', position: 2, target_count: 3, selected_count: 3 },
      { id: 'p-3', subject_id: 'bahasa-inggris', subject_code: 'BIG-SMA', subject_name: 'Bahasa Inggris', section_type: 'REQUIRED', position: 3, target_count: 3, selected_count: 3 },
    ],
    versions: [
      {
        version_id: 'pkgv-local-prem-sma-1',
        version_no: 1,
        status: 'PUBLISHED',
        price_idr: 25000,
        updated_at: '2026-12-31T08:00:00Z',
        published_at: '2026-12-31T08:00:00Z',
      },
    ],
    publication_logs: [],
  },
  {
    package_id: 'pkg-local-full-sma',
    version_id: 'pkgv-local-full-sma-1',
    code: 'PKG-SMA-FULL-01',
    slug: 'tryout-tka-sma-lengkap',
    version_no: 1,
    revision_no: 1,
    status: 'DRAFT',
    title: 'Try Out TKA SMA Lengkap (3 Wajib + 2 Pilihan)',
    description:
      'Rancangan paket lengkap mencakup 3 mata pelajaran wajib dan 2 mata pelajaran pilihan untuk kelas 12.',
    level_id: 'lv-sma',
    level_code: 'SMA',
    level_name: 'SMA / MA / SMK',
    grade_id: 'gr-sma-12',
    grade_no: 12,
    grade_name: 'Kelas 12',
    academic_year_id: 'ay-2026',
    academic_year_label: '2026/2027',
    access_type: 'PAID',
    price_idr: 25000,
    duration_seconds: 3600,
    duration_minutes: 60,
    max_attempts: 2,
    opens_at: null,
    closes_at: null,
    access_days: 30,
    selection_mode: 'FIXED',
    scoring_policy: 'EXACT_MATCH_V1',
    release_policy: {
      show_score_immediately: true,
      show_explanation_after_submit: true,
      hide_key_during_exam: true,
    },
    total_target: 14,
    total_selected: 0,
    grants_count: 0,
    published_at: null,
    created_at: '2026-12-30T11:00:00Z',
    updated_at: '2026-12-30T11:00:00Z',
    sections: [
      { id: 'f-1', subject_id: 'matematika-wajib', subject_code: 'MTK-SMA', subject_name: 'Matematika Wajib', section_type: 'REQUIRED', position: 1, target_count: 4, selected_count: 0, items: [] },
      { id: 'f-2', subject_id: 'bahasa-indonesia', subject_code: 'BIN-SMA', subject_name: 'Bahasa Indonesia', section_type: 'REQUIRED', position: 2, target_count: 3, selected_count: 0, items: [] },
      { id: 'f-3', subject_id: 'bahasa-inggris', subject_code: 'BIG-SMA', subject_name: 'Bahasa Inggris', section_type: 'REQUIRED', position: 3, target_count: 3, selected_count: 0, items: [] },
      { id: 'f-4', subject_id: 'fisika', subject_code: 'FIS-SMA', subject_name: 'Fisika', section_type: 'ELECTIVE', position: 4, target_count: 2, selected_count: 0, items: [] },
      { id: 'f-5', subject_id: 'ekonomi', subject_code: 'EKO-SMA', subject_name: 'Ekonomi', section_type: 'ELECTIVE', position: 5, target_count: 2, selected_count: 0, items: [] },
    ],
    versions: [
      {
        version_id: 'pkgv-local-full-sma-1',
        version_no: 1,
        status: 'DRAFT',
        price_idr: 25000,
        updated_at: '2026-12-30T11:00:00Z',
        published_at: null,
      },
    ],
    publication_logs: [],
  },
];

const INITIAL_FALLBACK_GRANTS: StudentGrantDTO[] = [
  {
    id: 'grant-local-1',
    student_id: 'stu-alya-sma',
    student_name: 'Alya Pratama',
    student_email: 'siswa@garudacerdas.id',
    student_level_code: 'SMA',
    student_grade_name: 'Kelas 12',
    package_id: 'pkg-local-pilot-sma',
    package_code: 'PKG-SMA-PILOT-01',
    package_version_id: 'pkgv-local-pilot-sma-1',
    package_version_no: 1,
    package_title: 'Pilot SMA Diagnostik',
    package_level_code: 'SMA',
    package_duration_minutes: 25,
    source_type: 'PILOT_ADMIN',
    source_ref: 'PILOT-SMA-2026',
    status: 'ACTIVE',
    granted_at: '2026-12-30T10:15:00Z',
    expires_at: '2027-01-29T10:15:00Z',
    max_attempts: 1,
    used_attempts: 0,
    remaining_attempts: 1,
    price_snapshot_idr: 0,
    note: 'Akses gratis peserta pilot SMA Kelas 12.',
    revoked_reason: null,
    is_eligible: true,
    eligibility_reason: null,
  },
];

export function loadLocalPackages(): PkgDetailDTO[] {
  if (typeof window === 'undefined') return INITIAL_FALLBACK_PACKAGES;
  try {
    const raw = window.localStorage.getItem(LOCAL_PKG_STORAGE_KEY);
    if (!raw) return INITIAL_FALLBACK_PACKAGES;
    const parsed = JSON.parse(raw) as PkgDetailDTO[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_FALLBACK_PACKAGES;
  } catch {
    return INITIAL_FALLBACK_PACKAGES;
  }
}

export function saveLocalPackages(items: PkgDetailDTO[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_PKG_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadLocalGrants(): StudentGrantDTO[] {
  if (typeof window === 'undefined') return INITIAL_FALLBACK_GRANTS;
  try {
    const raw = window.localStorage.getItem(LOCAL_GRANTS_STORAGE_KEY);
    if (!raw) return INITIAL_FALLBACK_GRANTS;
    const parsed = JSON.parse(raw) as StudentGrantDTO[];
    return Array.isArray(parsed) ? parsed : INITIAL_FALLBACK_GRANTS;
  } catch {
    return INITIAL_FALLBACK_GRANTS;
  }
}

export function saveLocalGrants(items: StudentGrantDTO[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_GRANTS_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}
