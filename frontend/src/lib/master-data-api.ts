/**
 * GC-04 Master Data typed API client with graceful offline fallback helpers.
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

export type MasterApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; detail: string; unreachable?: boolean };

async function callMasterApi<T>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<MasterApiResult<T>> {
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
    try {
      const err = (await res.json()) as { detail?: string };
      if (typeof err.detail === 'string') detail = err.detail;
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

export interface MasterSchoolDTO {
  id: string;
  npsn: string | null;
  name: string;
  level_id: string;
  level_code: string;
  level_name: string;
  city: string;
  province: string;
  form_code: string | null;
  ownership: 'NEGERI' | 'SWASTA' | null;
  address: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  source_code: string | null;
  source_name: string;
  last_synced_at: string | null;
  updated_at: string;
}

export interface MasterSchoolListDTO {
  items: MasterSchoolDTO[];
  total: number;
  page: number;
  limit: number;
  provinces: string[];
  cities: string[];
}

export interface ExternalSchoolPreviewItem {
  raw: Record<string, unknown>;
  normalized: {
    npsn: string | null;
    name: string;
    form_code: string | null;
    level_code: string | null;
    ownership: string | null;
    province: string;
    city: string;
    district: string | null;
    address: string | null;
    external_id: string | null;
  };
  errors: string[];
  already_in_local_db: boolean;
}

export interface ExternalPreviewResponse {
  source: { id: string; code: string; name: string; base_url: string };
  count: number;
  items: ExternalSchoolPreviewItem[];
}

export interface MasterDataSourceDTO {
  id: string;
  code: string;
  name: string;
  base_url: string | null;
  license_note: string | null;
  enabled: boolean;
  updated_at: string;
}

export interface SchoolImportBatchSummaryDTO {
  id: string;
  source_code: string;
  source_name: string;
  checksum: string;
  status: 'STAGED' | 'VALIDATED' | 'APPROVED' | 'APPLIED' | 'FAILED' | 'ROLLED_BACK';
  summary: Record<string, unknown>;
  created_at: string;
  approved_at: string | null;
  applied_at: string | null;
}

export interface SchoolImportBatchDetailDTO extends SchoolImportBatchSummaryDTO {
  rows: Array<{
    id: string;
    row_no: number;
    action: 'NEW' | 'UPDATE' | 'SKIP' | 'CONFLICT' | 'INVALID';
    normalized_data: Record<string, unknown>;
    errors: string[];
    before_data: Record<string, unknown> | null;
    after_data: Record<string, unknown> | null;
  }>;
}

export interface MasterLevelDTO {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  school_count: number;
  grades: Array<{ id: string; grade_no: number; name: string; is_active: boolean }>;
}

export interface MasterSubjectDTO {
  id: string;
  code: string;
  name: string;
  jenjang: string[];
  category: 'wajib' | 'pilihan';
  description: string;
  is_active: boolean;
  grades: Array<{ grade_id: string; grade_no: number; grade_name: string; level_code: string }>;
}

export interface MasterAcademicYearDTO {
  id: string;
  label: string;
  starts_on: string;
  ends_on: string;
  is_default: boolean;
  is_active: boolean;
}

export interface MasterSchoolRequestDTO {
  id: string;
  student_id: string;
  student_name: string;
  name: string;
  city: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  school_id: string | null;
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export async function apiPublicListSchools(params: {
  query?: string;
  level_code?: string;
  province?: string;
  city?: string;
  page?: number;
  limit?: number;
}) {
  const sp = new URLSearchParams();
  if (params.query) sp.set('query', params.query);
  if (params.level_code) sp.set('level_code', params.level_code);
  if (params.province) sp.set('province', params.province);
  if (params.city) sp.set('city', params.city);
  sp.set('page', String(params.page ?? 1));
  sp.set('limit', String(Math.min(params.limit ?? 20, 20)));
  return callMasterApi<MasterSchoolListDTO>(`/master/schools?${sp.toString()}`);
}

export async function apiAdminBulkSyncSchools(payload: {
  levels?: Array<'SD' | 'SMP' | 'SMA' | 'SMK'>;
  pages_per_level?: number;
  per_page?: number;
  start_page?: number;
}) {
  return callMasterApi<{
    fetched_total: number;
    applied_new: number;
    applied_update: number;
    total_schools_in_db: number;
    errors: string[];
  }>('/admin/master/schools/bulk-sync', {
    method: 'POST',
    body: payload,
    timeoutMs: 60000,
  });
}

export async function apiAdminListSchools(params: {
  query?: string;
  level_code?: string;
  province?: string;
  city?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  const sp = new URLSearchParams();
  if (params.query) sp.set('query', params.query);
  if (params.level_code) sp.set('level_code', params.level_code);
  if (params.province) sp.set('province', params.province);
  if (params.city) sp.set('city', params.city);
  if (params.status) sp.set('status', params.status);
  sp.set('page', String(params.page ?? 1));
  sp.set('limit', String(params.limit ?? 10));
  return callMasterApi<MasterSchoolListDTO>(`/admin/master/schools?${sp.toString()}`);
}

export async function apiAdminCreateSchool(payload: {
  npsn?: string | null;
  name: string;
  level_code: 'SD' | 'SMP' | 'SMA';
  city: string;
  province: string;
  form_code?: string | null;
  ownership?: 'NEGERI' | 'SWASTA' | null;
  address?: string | null;
}) {
  return callMasterApi<MasterSchoolDTO>('/admin/master/schools', {
    method: 'POST',
    body: payload,
  });
}

export async function apiAdminUpdateSchool(
  id: string,
  payload: Partial<{
    npsn: string | null;
    name: string;
    level_code: 'SD' | 'SMP' | 'SMA';
    city: string;
    province: string;
    form_code: string | null;
    ownership: 'NEGERI' | 'SWASTA' | null;
    address: string | null;
    status: 'ACTIVE' | 'INACTIVE';
  }>
) {
  return callMasterApi<MasterSchoolDTO>(`/admin/master/schools/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function apiAdminExternalPreview(params: {
  mode: 'search' | 'npsn' | 'level';
  query?: string;
  npsn?: string;
  level_form?: 'SD' | 'SMP' | 'SMA' | 'SMK';
  page?: number;
  per_page?: number;
}) {
  const sp = new URLSearchParams({ mode: params.mode });
  if (params.query) sp.set('query', params.query);
  if (params.npsn) sp.set('npsn', params.npsn);
  if (params.level_form) sp.set('level_form', params.level_form);
  sp.set('page', String(params.page ?? 1));
  sp.set('per_page', String(params.per_page ?? 15));
  return callMasterApi<ExternalPreviewResponse>(
    `/admin/master/schools/external-preview?${sp.toString()}`,
    { timeoutMs: 12000 }
  );
}

export async function apiAdminListSources() {
  return callMasterApi<MasterDataSourceDTO[]>('/admin/master/sources');
}

export async function apiAdminUpdateSource(
  id: string,
  payload: Partial<{ name: string; base_url: string; license_note: string; enabled: boolean }>
) {
  return callMasterApi<MasterDataSourceDTO>(`/admin/master/sources/${id}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function apiAdminListImportBatches() {
  return callMasterApi<SchoolImportBatchSummaryDTO[]>('/admin/school-imports');
}

export async function apiAdminGetImportBatch(batchId: string) {
  return callMasterApi<SchoolImportBatchDetailDTO>(`/admin/school-imports/${batchId}`);
}

export async function apiAdminCreateImportBatch(payload: {
  source_code?: string;
  mode: 'external_api' | 'manual_rows';
  external_mode?: 'search' | 'npsn' | 'level';
  query?: string;
  npsn?: string;
  level_form?: 'SD' | 'SMP' | 'SMA' | 'SMK';
  page?: number;
  per_page?: number;
  rows?: Record<string, unknown>[];
  auto_approve_and_apply?: boolean;
}) {
  return callMasterApi<{
    id: string;
    status: string;
    idempotent_reused: boolean;
    summary: Record<string, unknown>;
  }>('/admin/school-imports', { method: 'POST', body: payload, timeoutMs: 15000 });
}

export async function apiAdminApproveBatch(batchId: string) {
  return callMasterApi<{ id: string; status: string }>(
    `/admin/school-imports/${batchId}/approve`,
    { method: 'POST' }
  );
}

export async function apiAdminApplyBatch(batchId: string) {
  return callMasterApi<{ id: string; status: string; summary: Record<string, unknown> }>(
    `/admin/school-imports/${batchId}/apply`,
    { method: 'POST' }
  );
}

export async function apiAdminRollbackBatch(batchId: string) {
  return callMasterApi<{ id: string; status: string; summary: Record<string, unknown> }>(
    `/admin/school-imports/${batchId}/rollback`,
    { method: 'POST' }
  );
}

export async function apiAdminListSchoolRequests(statusFilter?: string) {
  const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
  return callMasterApi<MasterSchoolRequestDTO[]>(`/admin/school-requests${qs}`);
}

export async function apiAdminReviewSchoolRequest(
  reqId: string,
  payload: {
    decision: 'APPROVE' | 'REJECT';
    review_note?: string;
    existing_school_id?: string;
    create_school?: {
      npsn?: string | null;
      name: string;
      level_code: 'SD' | 'SMP' | 'SMA';
      city: string;
      province: string;
      ownership?: 'NEGERI' | 'SWASTA' | null;
    };
  }
) {
  return callMasterApi<{ id: string; status: string; school_id: string | null }>(
    `/admin/school-requests/${reqId}/review`,
    { method: 'POST', body: payload }
  );
}

export async function apiAdminListLevels() {
  return callMasterApi<MasterLevelDTO[]>('/admin/master/levels');
}

export async function apiAdminToggleGrade(gradeId: string, is_active: boolean) {
  return callMasterApi<{ id: string; name: string; is_active: boolean }>(
    `/admin/master/grades/${gradeId}`,
    { method: 'PATCH', body: { is_active } }
  );
}

export async function apiAdminListSubjects() {
  return callMasterApi<MasterSubjectDTO[]>('/admin/master/subjects');
}

export async function apiAdminCreateSubject(payload: {
  code: string;
  name: string;
  jenjang: string[];
  category: 'wajib' | 'pilihan';
  description: string;
}) {
  return callMasterApi<MasterSubjectDTO>('/admin/master/subjects', {
    method: 'POST',
    body: payload,
  });
}

export async function apiAdminUpdateSubject(
  subjectId: string,
  payload: Partial<{
    name: string;
    category: 'wajib' | 'pilihan';
    description: string;
    is_active: boolean;
  }>
) {
  return callMasterApi<MasterSubjectDTO>(`/admin/master/subjects/${subjectId}`, {
    method: 'PATCH',
    body: payload,
  });
}

export async function apiAdminListAcademicYears() {
  return callMasterApi<MasterAcademicYearDTO[]>('/admin/master/academic-years');
}

export async function apiAdminCreateAcademicYear(payload: {
  label: string;
  starts_on: string;
  ends_on: string;
  is_default: boolean;
}) {
  return callMasterApi<MasterAcademicYearDTO>('/admin/master/academic-years', {
    method: 'POST',
    body: payload,
  });
}

export async function apiAdminUpdateAcademicYear(
  yearId: string,
  payload: Partial<{
    starts_on: string;
    ends_on: string;
    is_default: boolean;
    is_active: boolean;
  }>
) {
  return callMasterApi<MasterAcademicYearDTO>(`/admin/master/academic-years/${yearId}`, {
    method: 'PATCH',
    body: payload,
  });
}
