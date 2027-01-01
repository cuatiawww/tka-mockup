/**
 * GC-05 Bank Soal API client (`/api/v1/admin/questions`, `/question-versions`, `/question-imports`)
 * with human-friendly Indonesian labels and seamless fallback when backend is unreachable locally.
 */

import publicSmaBankRaw from '@/data/public-sma-bank.json';

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:8000/api/v1';

const TOKEN_KEY = 'garuda_cerdas_jwt_v1';
const LOCAL_QB_STORAGE_KEY = 'garuda_cerdas_gc05_local_v2';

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

export type QBApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; detail: string; unreachable?: boolean };

async function callQBApi<T>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<QBApiResult<T>> {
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
      const err = (await res.json()) as { detail?: string | Array<{ msg?: string }> };
      if (typeof err.detail === 'string') {
        detail = err.detail;
      } else if (Array.isArray(err.detail) && err.detail[0]?.msg) {
        detail = err.detail[0].msg;
      }
    } catch {
      // ignore non-json error body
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

export type QBStatus =
  | 'DRAFT'
  | 'IN_REVIEW'
  | 'REVISION_REQUIRED'
  | 'APPROVED'
  | 'PUBLISHED'
  | 'SUPERSEDED'
  | 'ARCHIVED';

export type QBQuestionType = 'MCQ_SINGLE' | 'MCQ_MULTI' | 'TRUE_FALSE_GROUP';
export type QBDifficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type QBSourceType = 'ORIGINAL' | 'ADAPTED' | 'LICENSED';

export interface QBMetaLevel {
  id: string;
  code: string;
  name: string;
}

export interface QBMetaGrade {
  id: string;
  level_id: string;
  grade_no: number;
  name: string;
}

export interface QBMetaSubject {
  id: string;
  code: string;
  name: string;
  jenjang: string[];
  category: string;
}

export interface QBMetaCompetency {
  id: string;
  subject_id: string;
  level_id: string;
  code: string;
  name: string;
}

export interface QBMetaTopic {
  id: string;
  competency_id: string;
  code: string;
  name: string;
}

export interface QBMetaResponse {
  levels: QBMetaLevel[];
  grades: QBMetaGrade[];
  subjects: QBMetaSubject[];
  competencies: QBMetaCompetency[];
  topics: QBMetaTopic[];
}

export interface QBOptionDTO {
  id?: string;
  position: number;
  label: string;
  content_html: string;
  content_text?: string;
  image_url?: string | null;
  is_correct: boolean;
}

export interface QBReviewDTO {
  id: string;
  reviewer_id: string;
  reviewer_name: string | null;
  decision: 'APPROVE' | 'REQUEST_CHANGES';
  notes: string | null;
  created_at: string;
}

export interface QBVersionSummaryDTO {
  id: string;
  version_no: number;
  status: QBStatus;
  author_name: string | null;
  updated_at: string;
  published_at: string | null;
}

export interface QBListItemDTO {
  id: string;
  question_code: string;
  latest_version_id: string;
  version_no: number;
  status: QBStatus;
  level_id: string;
  level_code: string;
  level_name: string;
  grade_id: string;
  grade_name: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  competency_id: string;
  competency_name: string;
  topic_id: string | null;
  topic_name: string | null;
  question_type: QBQuestionType;
  difficulty: QBDifficulty;
  estimated_seconds: number;
  stem_text: string;
  stem_preview: string;
  has_image: boolean;
  author_id: string;
  author_name: string | null;
  updated_at: string;
  published_at: string | null;
}

export interface QBListResponse {
  items: QBListItemDTO[];
  total: number;
  page: number;
  page_size: number;
  counts: {
    DRAFT: number;
    IN_REVIEW: number;
    REVISION_REQUIRED: number;
    APPROVED: number;
    PUBLISHED: number;
    ARCHIVED: number;
    ALL: number;
  };
}

export interface QBDetailDTO {
  id: string;
  question_code: string;
  current_published_version_id: string | null;
  version_id: string;
  version_no: number;
  status: QBStatus;
  level_id: string;
  level_code: string;
  level_name: string;
  grade_id: string;
  grade_name: string;
  subject_id: string;
  subject_code: string;
  subject_name: string;
  competency_id: string;
  competency_name: string;
  topic_id: string | null;
  topic_name: string | null;
  question_type: QBQuestionType;
  difficulty: QBDifficulty;
  estimated_seconds: number;
  stimulus_html: string | null;
  stem_html: string;
  stem_text: string;
  stem_image_url: string | null;
  stem_image_alt: string | null;
  explanation_html: string;
  source_type: QBSourceType;
  source_note: string | null;
  tags: string[];
  author_id: string;
  author_name: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  options: QBOptionDTO[];
  reviews: QBReviewDTO[];
  versions?: QBVersionSummaryDTO[];
}

export interface QBUpsertPayload {
  question_code?: string | null;
  level_id: string;
  grade_id: string;
  subject_id: string;
  competency_id: string;
  topic_id?: string | null;
  question_type: QBQuestionType;
  difficulty: QBDifficulty;
  estimated_seconds: number;
  stimulus_html?: string | null;
  stem_html: string;
  stem_image_url?: string | null;
  stem_image_alt?: string | null;
  explanation_html: string;
  source_type: QBSourceType;
  source_note?: string | null;
  tags: string[];
  options: Array<{
    position: number;
    label: string;
    content_html: string;
    image_url?: string | null;
    is_correct: boolean;
  }>;
  submit_for_review?: boolean;
}

export interface QBImportRowInput {
  row_number: number;
  question_code?: string;
  level_code: string;
  grade_no: number;
  subject_code: string;
  competency_code: string;
  topic_code?: string;
  question_type: string;
  difficulty: string;
  estimated_seconds?: number;
  stimulus_html?: string;
  stem_html: string;
  explanation_html: string;
  option_a: string;
  option_b: string;
  option_c?: string;
  option_d?: string;
  option_e?: string;
  correct_labels: string;
  source_type?: string;
  source_note?: string;
  tags?: string;
}

export interface QBImportRowDTO {
  id: string;
  row_number: number;
  status: 'VALID' | 'INVALID' | 'DUPLICATE' | 'APPLIED';
  error_message: string | null;
  raw_payload: Record<string, unknown>;
  created_question_id: string | null;
}

export interface QBImportBatchDTO {
  id: string;
  filename: string;
  status: 'STAGED' | 'VALIDATED' | 'APPLIED' | 'FAILED';
  total_rows: number;
  valid_rows: number;
  invalid_rows: number;
  duplicate_rows: number;
  applied_rows: number;
  created_at: string;
  applied_at: string | null;
  rows?: QBImportRowDTO[];
}

// =========================================================================
// Human-friendly Indonesian Label & Tone Helpers (Zero raw enum leaks!)
// =========================================================================

export function labelQBStatus(status: QBStatus): string {
  switch (status) {
    case 'DRAFT':
      return 'Draft';
    case 'IN_REVIEW':
      return 'Dalam Review';
    case 'REVISION_REQUIRED':
      return 'Perlu Revisi';
    case 'APPROVED':
      return 'Disetujui';
    case 'PUBLISHED':
      return 'Dipublikasikan';
    case 'SUPERSEDED':
      return 'Digantikan';
    case 'ARCHIVED':
      return 'Diarsipkan';
  }
}

export function toneQBStatus(status: QBStatus): string {
  switch (status) {
    case 'DRAFT':
      return 'bg-[#F1F5F9] text-[#475569] border border-[#E2E8F0]';
    case 'IN_REVIEW':
      return 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]';
    case 'REVISION_REQUIRED':
      return 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]';
    case 'APPROVED':
      return 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]';
    case 'PUBLISHED':
      return 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]';
    case 'SUPERSEDED':
      return 'bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0]';
    case 'ARCHIVED':
      return 'bg-[#F1F5F9] text-[#64748B] border border-[#CBD5E1]';
  }
}

export function labelQBType(t: QBQuestionType): string {
  switch (t) {
    case 'MCQ_SINGLE':
      return 'Pilihan Ganda';
    case 'MCQ_MULTI':
      return 'Pilihan Ganda Kompleks';
    case 'TRUE_FALSE_GROUP':
      return 'Benar / Salah';
  }
}

export function labelQBDifficulty(d: QBDifficulty): string {
  switch (d) {
    case 'EASY':
      return 'Mudah';
    case 'MEDIUM':
      return 'Sedang';
    case 'HARD':
      return 'Sulit';
  }
}

export function toneQBDifficulty(d: QBDifficulty): string {
  switch (d) {
    case 'EASY':
      return 'bg-[#ECFDF5] text-[#047857]';
    case 'MEDIUM':
      return 'bg-[#FFFBEB] text-[#B45309]';
    case 'HARD':
      return 'bg-[#FEF2F2] text-[#B91C1C]';
  }
}

export function labelQBSourceType(s: QBSourceType): string {
  switch (s) {
    case 'ORIGINAL':
      return 'Karya Asli Tim';
    case 'ADAPTED':
      return 'Adaptasi Kisi-Kisi';
    case 'LICENSED':
      return 'Berlisensi Resmi';
  }
}

export function stripHtmlToText(html: string | null | undefined): string {
  if (!html) return '';
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

// =========================================================================
// Backend <-> Frontend Contract Adapters
// =========================================================================

function fromBackendType(raw: string): QBQuestionType {
  if (raw === 'MULTIPLE_CHOICE' || raw === 'MCQ_MULTI') return 'MCQ_MULTI';
  if (raw === 'TRUE_FALSE_GROUP') return 'TRUE_FALSE_GROUP';
  return 'MCQ_SINGLE';
}

function toBackendType(t: QBQuestionType): 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE_GROUP' {
  if (t === 'MCQ_MULTI') return 'MULTIPLE_CHOICE';
  if (t === 'TRUE_FALSE_GROUP') return 'TRUE_FALSE_GROUP';
  return 'SINGLE_CHOICE';
}

function fromBackendSourceType(raw: string): QBSourceType {
  if (raw === 'LICENSED') return 'LICENSED';
  if (raw === 'PUBLIC_DOMAIN' || raw === 'ADAPTED') return 'ADAPTED';
  return 'ORIGINAL';
}

function toBackendSourceType(s: QBSourceType): 'ORIGINAL' | 'LICENSED' | 'PUBLIC_DOMAIN' {
  if (s === 'LICENSED') return 'LICENSED';
  if (s === 'ADAPTED') return 'PUBLIC_DOMAIN';
  return 'ORIGINAL';
}

function adaptBackendDetail(raw: Record<string, unknown>): QBDetailDTO {
  const stemText = String(raw.stem_text || '');
  const rawOptions = Array.isArray(raw.options) ? (raw.options as Array<Record<string, unknown>>) : [];
  const rawReviews = Array.isArray(raw.reviews) ? (raw.reviews as Array<Record<string, unknown>>) : [];
  const rawVersions = Array.isArray(raw.versions)
    ? (raw.versions as Array<Record<string, unknown>>)
    : undefined;

  return {
    id: String(raw.question_id || raw.id || ''),
    question_code: String(raw.code || raw.question_code || ''),
    current_published_version_id: raw.status === 'PUBLISHED' ? String(raw.version_id || '') : null,
    version_id: String(raw.version_id || ''),
    version_no: Number(raw.version_no || 1),
    status: (String(raw.status || 'DRAFT') as QBStatus),
    level_id: String(raw.level_id || ''),
    level_code: String(raw.level_code || ''),
    level_name: String(raw.level_name || ''),
    grade_id: String(raw.grade_id || ''),
    grade_name: String(raw.grade_name || ''),
    subject_id: String(raw.subject_id || ''),
    subject_code: String(raw.subject_code || ''),
    subject_name: String(raw.subject_name || ''),
    competency_id: String(raw.competency_id || ''),
    competency_name: String(raw.competency_name || ''),
    topic_id: raw.topic_id ? String(raw.topic_id) : null,
    topic_name: raw.topic_name ? String(raw.topic_name) : null,
    question_type: fromBackendType(String(raw.question_type || 'SINGLE_CHOICE')),
    difficulty: (String(raw.difficulty || 'MEDIUM') as QBDifficulty),
    estimated_seconds: Number(raw.estimated_seconds || 90),
    stimulus_html: raw.stimulus_html ? String(raw.stimulus_html) : null,
    stem_html: String(raw.stem_html || ''),
    stem_text: stemText,
    stem_image_url: raw.image_url ? String(raw.image_url) : null,
    stem_image_alt: raw.image_alt ? String(raw.image_alt) : null,
    explanation_html: String(raw.explanation_html || ''),
    source_type: fromBackendSourceType(String(raw.source_type || 'ORIGINAL')),
    source_note: raw.source_ref ? String(raw.source_ref) : null,
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    author_id: String(raw.author_id || ''),
    author_name: raw.author_name ? String(raw.author_name) : null,
    submitted_at: raw.submitted_at ? String(raw.submitted_at) : null,
    approved_at: raw.approved_at ? String(raw.approved_at) : null,
    published_at: raw.published_at ? String(raw.published_at) : null,
    created_at: String(raw.created_at || new Date().toISOString()),
    updated_at: String(raw.updated_at || new Date().toISOString()),
    options: rawOptions.map((o) => ({
      id: o.id ? String(o.id) : undefined,
      position: Number(o.position || 1),
      label: String(o.label || ''),
      content_html: String(o.content_html || ''),
      content_text: o.content_text ? String(o.content_text) : undefined,
      image_url: o.image_url ? String(o.image_url) : null,
      is_correct: Boolean(o.is_correct),
    })),
    reviews: rawReviews.map((r) => ({
      id: String(r.id || ''),
      reviewer_id: String(r.reviewer_id || ''),
      reviewer_name: r.reviewer_name ? String(r.reviewer_name) : null,
      decision: (String(r.decision || 'APPROVE') as 'APPROVE' | 'REQUEST_CHANGES'),
      notes: r.note ? String(r.note) : r.notes ? String(r.notes) : null,
      created_at: String(r.created_at || new Date().toISOString()),
    })),
    versions: rawVersions?.map((v) => ({
      id: String(v.version_id || v.id || ''),
      version_no: Number(v.version_no || 1),
      status: (String(v.status || 'DRAFT') as QBStatus),
      author_name: v.author_name ? String(v.author_name) : null,
      updated_at: String(v.updated_at || new Date().toISOString()),
      published_at: v.published_at ? String(v.published_at) : null,
    })),
  };
}

function toBackendSaveBody(payload: QBUpsertPayload): Record<string, unknown> {
  return {
    level_id: payload.level_id,
    grade_id: payload.grade_id,
    subject_id: payload.subject_id,
    competency_id: payload.competency_id,
    topic_id: payload.topic_id || null,
    question_type: toBackendType(payload.question_type),
    difficulty: payload.difficulty,
    stimulus_html: payload.stimulus_html || null,
    stem_html: payload.stem_html,
    explanation_html: payload.explanation_html,
    points: 1.0,
    image_url: payload.stem_image_url || null,
    image_alt: payload.stem_image_alt || null,
    source_type: toBackendSourceType(payload.source_type),
    source_ref: payload.source_note || null,
    rights_note: payload.source_note || null,
    tags: payload.tags,
    options: payload.options,
    submit_for_review: Boolean(payload.submit_for_review),
  };
}

function adaptBackendBatch(raw: Record<string, unknown>): QBImportBatchDTO {
  const sum = (raw.summary || {}) as Record<string, unknown>;
  const rawRows = Array.isArray(raw.rows) ? (raw.rows as Array<Record<string, unknown>>) : undefined;
  return {
    id: String(raw.id || ''),
    filename: String(raw.filename || 'impor-soal.csv'),
    status: (String(raw.status || 'VALIDATED') as QBImportBatchDTO['status']),
    total_rows: Number(sum.total ?? raw.total_rows ?? 0),
    valid_rows: Number(sum.valid ?? raw.valid_rows ?? 0),
    invalid_rows: Number(sum.invalid ?? raw.invalid_rows ?? 0),
    duplicate_rows: Number(sum.duplicate ?? raw.duplicate_rows ?? 0),
    applied_rows: Number(sum.applied_drafts ?? raw.applied_rows ?? 0),
    created_at: String(raw.created_at || new Date().toISOString()),
    applied_at: raw.status === 'APPLIED' ? String(raw.created_at || new Date().toISOString()) : null,
    rows: rawRows?.map((r) => {
      const errs = Array.isArray(r.errors) ? (r.errors as string[]) : [];
      const rd = (r.raw_data || {}) as Record<string, unknown>;
      const nd = (r.normalized_data || {}) as Record<string, unknown>;
      const isDup = Boolean(nd.is_duplicate_content);
      const status: QBImportRowDTO['status'] = r.question_version_id
        ? 'APPLIED'
        : errs.length > 0
        ? 'INVALID'
        : isDup
        ? 'DUPLICATE'
        : 'VALID';
      return {
        id: String(r.id || ''),
        row_number: Number(r.row_no || 1),
        status,
        error_message:
          errs.length > 0
            ? errs.join('; ')
            : isDup
            ? 'Konten soal mirip dengan soal yang sudah ada di Bank Soal'
            : null,
        raw_payload: {
          ...rd,
          question_code: rd.external_ref || rd.question_code || 'Otomatis',
          stem_html: rd.stem || rd.stem_html || '',
        },
        created_question_id: r.question_version_id ? String(r.question_version_id) : null,
      };
    }),
  };
}

// =========================================================================
// API Calls
// =========================================================================

export async function apiQBGetMeta() {
  return callQBApi<QBMetaResponse>('/admin/question-bank/meta');
}

export async function apiQBListQuestions(params?: {
  status?: string;
  level_id?: string;
  grade_id?: string;
  subject_id?: string;
  competency_id?: string;
  difficulty?: string;
  question_type?: string;
  q?: string;
  page?: number;
  page_size?: number;
}): Promise<QBApiResult<QBListResponse>> {
  const sp = new URLSearchParams();
  if (params?.status && params.status !== 'ALL') sp.set('status', params.status);
  if (params?.level_id && params.level_id !== 'ALL') sp.set('level_id', params.level_id);
  if (params?.grade_id && params.grade_id !== 'ALL') sp.set('grade_id', params.grade_id);
  if (params?.subject_id && params.subject_id !== 'ALL') sp.set('subject_id', params.subject_id);
  if (params?.competency_id && params.competency_id !== 'ALL')
    sp.set('competency_id', params.competency_id);
  if (params?.difficulty && params.difficulty !== 'ALL') sp.set('difficulty', params.difficulty);
  if (params?.question_type && params.question_type !== 'ALL')
    sp.set('question_type', toBackendType(params.question_type as QBQuestionType));
  if (params?.q) sp.set('query', params.q);
  if (params?.page) sp.set('page', String(params.page));
  if (params?.page_size) sp.set('limit', String(params.page_size));
  const qs = sp.toString();
  const res = await callQBApi<Record<string, unknown>>(`/admin/questions${qs ? `?${qs}` : ''}`);
  if (!res.ok) return res;

  const rawItems = Array.isArray(res.data.items)
    ? (res.data.items as Array<Record<string, unknown>>).map((r) => toListItem(adaptBackendDetail(r)))
    : [];
  const summary = (res.data.summary || {}) as Record<string, number>;
  const revCount = rawItems.filter((i) => i.status === 'REVISION_REQUIRED').length;
  return {
    ok: true,
    data: {
      items: rawItems,
      total: Number(res.data.total || 0),
      page: Number(res.data.page || 1),
      page_size: Number(res.data.limit || 15),
      counts: {
        DRAFT: Number(summary.draft || 0),
        IN_REVIEW: Number(summary.in_review || 0),
        REVISION_REQUIRED: revCount,
        APPROVED: Number(summary.approved || 0),
        PUBLISHED: Number(summary.published || 0),
        ARCHIVED: Number(summary.archived || 0),
        ALL: Number(summary.total || 0),
      },
    },
  };
}

export async function apiQBGetQuestion(
  questionId: string,
  versionId?: string
): Promise<QBApiResult<QBDetailDTO>> {
  const qs = versionId ? `?version_id=${encodeURIComponent(versionId)}` : '';
  const res = await callQBApi<Record<string, unknown>>(
    `/admin/questions/${encodeURIComponent(questionId)}${qs}`
  );
  if (!res.ok) return res;
  return { ok: true, data: adaptBackendDetail(res.data) };
}

export async function apiQBCreateQuestion(
  payload: QBUpsertPayload
): Promise<QBApiResult<QBDetailDTO>> {
  const res = await callQBApi<Record<string, unknown>>('/admin/questions', {
    method: 'POST',
    body: toBackendSaveBody(payload),
  });
  if (!res.ok) return res;
  return { ok: true, data: adaptBackendDetail(res.data) };
}

export async function apiQBUpdateVersion(
  versionId: string,
  payload: QBUpsertPayload
): Promise<QBApiResult<QBDetailDTO>> {
  const res = await callQBApi<Record<string, unknown>>(
    `/admin/question-versions/${encodeURIComponent(versionId)}`,
    {
      method: 'PATCH',
      body: toBackendSaveBody(payload),
    }
  );
  if (!res.ok) return res;
  return { ok: true, data: adaptBackendDetail(res.data) };
}

export async function apiQBSubmitVersion(versionId: string): Promise<QBApiResult<QBDetailDTO>> {
  const res = await callQBApi<Record<string, unknown>>(
    `/admin/question-versions/${encodeURIComponent(versionId)}/submit`,
    { method: 'POST' }
  );
  if (!res.ok) return res;
  return { ok: true, data: adaptBackendDetail(res.data) };
}

export async function apiQBReviewVersion(
  versionId: string,
  decision: 'APPROVE' | 'REQUEST_CHANGES',
  notes?: string
): Promise<QBApiResult<QBDetailDTO>> {
  const res = await callQBApi<Record<string, unknown>>(
    `/admin/question-versions/${encodeURIComponent(versionId)}/review`,
    { method: 'POST', body: { decision, note: notes ?? null } }
  );
  if (!res.ok) return res;
  return { ok: true, data: adaptBackendDetail(res.data) };
}

export async function apiQBPublishVersion(versionId: string): Promise<QBApiResult<QBDetailDTO>> {
  const res = await callQBApi<Record<string, unknown>>(
    `/admin/question-versions/${encodeURIComponent(versionId)}/publish`,
    { method: 'POST' }
  );
  if (!res.ok) return res;
  return { ok: true, data: adaptBackendDetail(res.data) };
}

export async function apiQBArchiveVersion(
  versionId: string,
  reason = 'Diarsipkan oleh admin Bank Soal'
): Promise<QBApiResult<QBDetailDTO>> {
  const res = await callQBApi<Record<string, unknown>>(
    `/admin/question-versions/${encodeURIComponent(versionId)}/archive`,
    { method: 'POST', body: { reason } }
  );
  if (!res.ok) return res;
  return { ok: true, data: adaptBackendDetail(res.data) };
}

export async function apiQBCreateNewVersion(questionId: string): Promise<QBApiResult<QBDetailDTO>> {
  const res = await callQBApi<Record<string, unknown>>(
    `/admin/questions/${encodeURIComponent(questionId)}/new-version`,
    { method: 'POST' }
  );
  if (!res.ok) return res;
  return { ok: true, data: adaptBackendDetail(res.data) };
}

export async function apiQBListImportBatches(): Promise<QBApiResult<QBImportBatchDTO[]>> {
  const res = await callQBApi<Array<Record<string, unknown>>>('/admin/question-imports');
  if (!res.ok) return res;
  return { ok: true, data: res.data.map(adaptBackendBatch) };
}

export async function apiQBCreateImportBatch(
  filename: string,
  rows: QBImportRowInput[]
): Promise<QBApiResult<QBImportBatchDTO>> {
  const backendRows = rows.map((r) => ({
    external_ref: r.question_code || `ROW-${r.row_number}`,
    level_code: r.level_code,
    grade_no: r.grade_no,
    subject_code: r.subject_code,
    competency_code: r.competency_code,
    difficulty: r.difficulty || 'MEDIUM',
    type:
      r.question_type === 'MCQ_MULTI' || r.question_type === 'MULTIPLE_CHOICE'
        ? 'MULTIPLE_CHOICE'
        : 'SINGLE_CHOICE',
    stem: r.stem_html,
    option_a: r.option_a,
    option_b: r.option_b,
    option_c: r.option_c || '',
    option_d: r.option_d || '',
    option_e: r.option_e || '',
    correct_options: r.correct_labels,
    points: 1,
    explanation: r.explanation_html,
    source_type: r.source_type || 'ORIGINAL',
    source_ref: r.source_note || '',
    tags: r.tags || '',
  }));
  const res = await callQBApi<Record<string, unknown>>('/admin/question-imports', {
    method: 'POST',
    body: { filename, rows: backendRows },
    timeoutMs: 25000,
  });
  if (!res.ok) return res;
  return { ok: true, data: adaptBackendBatch(res.data) };
}

export async function apiQBGetImportBatch(batchId: string): Promise<QBApiResult<QBImportBatchDTO>> {
  const res = await callQBApi<Record<string, unknown>>(
    `/admin/question-imports/${encodeURIComponent(batchId)}`
  );
  if (!res.ok) return res;
  return { ok: true, data: adaptBackendBatch(res.data) };
}

export async function apiQBApplyImportBatch(
  batchId: string
): Promise<QBApiResult<QBImportBatchDTO>> {
  const res = await callQBApi<Record<string, unknown>>(
    `/admin/question-imports/${encodeURIComponent(batchId)}/apply`,
    { method: 'POST', timeoutMs: 25000 }
  );
  if (!res.ok) return res;
  return { ok: true, data: adaptBackendBatch(res.data) };
}

export function getQBTemplateDownloadUrl(): string {
  return `${API_BASE}/admin/question-imports/template`;
}

// =========================================================================
// Client-side CSV Template & Fallback Data (when local dev backend is off)
// =========================================================================

export const FALLBACK_QB_CSV_TEMPLATE = `\uFEFFquestion_code,level_code,grade_no,subject_code,competency_code,topic_code,question_type,difficulty,estimated_seconds,stimulus_html,stem_html,explanation_html,option_a,option_b,option_c,option_d,option_e,correct_labels,source_type,source_note,tags
Q-MTK-101,SMP,8,MTK-SMP,MTK-SMP-ALJ,MTK-SMP-ALJ-01,MCQ_SINGLE,MEDIUM,90,"<p>Diketahui persamaan linear satu variabel.</p>","<p>Jika <strong>3x + 5 = 20</strong>, maka nilai <strong>x</strong> adalah ...</p>","<p>3x = 20 - 5 = 15, sehingga x = 5.</p>","3","4","5","6","","C",ORIGINAL,"Tim Penyusun Matematika Garuda Cerdas","aljabar;persamaan-linear"
Q-BIN-102,SD,6,BIN-SD,BIN-SD-LIT,BIN-SD-LIT-01,MCQ_SINGLE,EASY,75,"<p>Hutan bakau di pesisir pantai membantu mencegah abrasi dan menjadi habitat ikan kecil.</p>","<p>Gagasan utama paragraf tersebut adalah ...</p>","<p>Paragraf menjelaskan peran ekologis hutan bakau di pesisir pantai.</p>","Cara menanam pohon bakau","Manfaat hutan bakau di pesisir","Jenis ikan di laut dalam","Penyebab ombak besar","","B",ORIGINAL,"Tim Literasi SD Garuda Cerdas","literasi;gagasan-pokok"
`;

export const FALLBACK_QB_META: QBMetaResponse = {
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
    { id: 'matematika-sd', code: 'MTK-SD', name: 'Matematika SD', jenjang: ['SD'], category: 'wajib' },
    { id: 'bahasa-indonesia-sd', code: 'BIN-SD', name: 'Bahasa Indonesia SD', jenjang: ['SD'], category: 'wajib' },
    { id: 'matematika-smp', code: 'MTK-SMP', name: 'Matematika SMP', jenjang: ['SMP'], category: 'wajib' },
    { id: 'bahasa-indonesia-smp', code: 'BIN-SMP', name: 'Bahasa Indonesia SMP', jenjang: ['SMP'], category: 'wajib' },
    { id: 'matematika-wajib', code: 'MTK-SMA', name: 'Matematika Wajib', jenjang: ['SMA_SMK'], category: 'wajib' },
    { id: 'bahasa-indonesia', code: 'BIN-SMA', name: 'Bahasa Indonesia', jenjang: ['SMA_SMK'], category: 'wajib' },
    { id: 'bahasa-inggris', code: 'BIG-SMA', name: 'Bahasa Inggris', jenjang: ['SMA_SMK'], category: 'wajib' },
    { id: 'fisika', code: 'FIS-SMA', name: 'Fisika', jenjang: ['SMA_SMK'], category: 'pilihan' },
    { id: 'ekonomi', code: 'EKO-SMA', name: 'Ekonomi', jenjang: ['SMA_SMK'], category: 'pilihan' },
    { id: 'biologi', code: 'BIO-SMA', name: 'Biologi', jenjang: ['SMA_SMK'], category: 'pilihan' },
  ],
  competencies: [
    { id: 'comp-mtk-sd-bil', subject_id: 'matematika-sd', level_id: 'lv-sd', code: 'MTK-SD-BIL', name: 'Bilangan & Operasi Hitung' },
    { id: 'comp-mtk-sd-geo', subject_id: 'matematika-sd', level_id: 'lv-sd', code: 'MTK-SD-GEO', name: 'Geometri & Pengukuran' },
    { id: 'comp-bin-sd-lit', subject_id: 'bahasa-indonesia-sd', level_id: 'lv-sd', code: 'BIN-SD-LIT', name: 'Pemahaman Teks Informasi' },
    { id: 'comp-mtk-smp-alj', subject_id: 'matematika-smp', level_id: 'lv-smp', code: 'MTK-SMP-ALJ', name: 'Aljabar' },
    { id: 'comp-mtk-smp-geo', subject_id: 'matematika-smp', level_id: 'lv-smp', code: 'MTK-SMP-GEO', name: 'Geometri & Teorema Pythagoras' },
    { id: 'comp-bin-smp-lit', subject_id: 'bahasa-indonesia-smp', level_id: 'lv-smp', code: 'BIN-SMP-LIT', name: 'Literasi Teks & Penalaran' },
    { id: 'comp-mtk-sma-alj', subject_id: 'matematika-wajib', level_id: 'lv-sma', code: 'MTK-SMA-ALJ', name: 'Aljabar & Fungsi' },
    { id: 'comp-bin-sma-lit', subject_id: 'bahasa-indonesia', level_id: 'lv-sma', code: 'BIN-SMA-LIT', name: 'Literasi Membaca Akademik' },
    { id: 'comp-big-sma-rdg', subject_id: 'bahasa-inggris', level_id: 'lv-sma', code: 'BIG-SMA-RDG', name: 'Reading Comprehension' },
    { id: 'comp-fis-sma-mek', subject_id: 'fisika', level_id: 'lv-sma', code: 'FIS-SMA-MEK', name: 'Mekanika & Kinematika' },
    { id: 'comp-eko-sma-mik', subject_id: 'ekonomi', level_id: 'lv-sma', code: 'EKO-SMA-MIK', name: 'Ekonomi Mikro & Pasar' },
    { id: 'comp-bio-sma-sel', subject_id: 'biologi', level_id: 'lv-sma', code: 'BIO-SMA-SEL', name: 'Biologi Sel & Genetika' },
  ],
  topics: [
    { id: 'top-mtk-sd-bil-1', competency_id: 'comp-mtk-sd-bil', code: 'MTK-SD-BIL-01', name: 'Pecahan & Desimal' },
    { id: 'top-bin-sd-lit-1', competency_id: 'comp-bin-sd-lit', code: 'BIN-SD-LIT-01', name: 'Gagasan Pokok & Kalimat Utama' },
    { id: 'top-mtk-smp-alj-1', competency_id: 'comp-mtk-smp-alj', code: 'MTK-SMP-ALJ-01', name: 'Persamaan Linear Satu & Dua Variabel' },
    { id: 'top-mtk-smp-geo-1', competency_id: 'comp-mtk-smp-geo', code: 'MTK-SMP-GEO-01', name: 'Teorema Pythagoras' },
    { id: 'top-mtk-sma-alj-1', competency_id: 'comp-mtk-sma-alj', code: 'MTK-SMA-ALJ-01', name: 'Sistem Persamaan & Pertidaksamaan' },
    { id: 'top-big-sma-rdg-1', competency_id: 'comp-big-sma-rdg', code: 'BIG-SMA-RDG-01', name: 'Main Idea & Inference' },
    { id: 'top-fis-sma-mek-1', competency_id: 'comp-fis-sma-mek', code: 'FIS-SMA-MEK-01', name: 'Gerak Lurus & Parabola' },
    { id: 'top-eko-sma-mik-1', competency_id: 'comp-eko-sma-mik', code: 'EKO-SMA-MIK-01', name: 'Permintaan, Penawaran & Elastisitas' },
  ],
};

const INITIAL_FALLBACK_QUESTIONS: QBDetailDTO[] = [
  {
    id: 'qb-local-001',
    question_code: 'Q-MTK-001',
    current_published_version_id: 'qbv-local-001',
    version_id: 'qbv-local-001',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-smp',
    level_code: 'SMP',
    level_name: 'SMP / MTs',
    grade_id: 'gr-smp-8',
    grade_name: 'Kelas 8',
    subject_id: 'matematika-smp',
    subject_code: 'MTK-SMP',
    subject_name: 'Matematika SMP',
    competency_id: 'comp-mtk-smp-alj',
    competency_name: 'Aljabar',
    topic_id: 'top-mtk-smp-alj-1',
    topic_name: 'Persamaan Linear Satu & Dua Variabel',
    question_type: 'MCQ_SINGLE',
    difficulty: 'MEDIUM',
    estimated_seconds: 90,
    stimulus_html: null,
    stem_html: '<p>Jika <strong>3x + 5 = 20</strong>, maka nilai <strong>x</strong> adalah ...</p>',
    stem_text: 'Jika 3x + 5 = 20, maka nilai x adalah ...',
    stem_image_url: null,
    stem_image_alt: null,
    explanation_html:
      '<p>Kurangkan kedua ruas dengan 5 sehingga diperoleh 3x = 15, lalu bagi dengan 3 sehingga <strong>x = 5</strong>.</p>',
    source_type: 'ORIGINAL',
    source_note: 'Tim Penyusun Matematika Garuda Cerdas',
    tags: ['aljabar', 'persamaan-linear'],
    author_id: 'user-guru-1',
    author_name: 'Hendra Wijaya',
    submitted_at: '2026-12-28T09:00:00Z',
    approved_at: '2026-12-28T10:15:00Z',
    published_at: '2026-12-28T10:30:00Z',
    created_at: '2026-12-28T08:40:00Z',
    updated_at: '2026-12-28T10:30:00Z',
    options: [
      { id: 'opt-1a', position: 1, label: 'A', content_html: '<p>3</p>', content_text: '3', is_correct: false },
      { id: 'opt-1b', position: 2, label: 'B', content_html: '<p>4</p>', content_text: '4', is_correct: false },
      { id: 'opt-1c', position: 3, label: 'C', content_html: '<p>5</p>', content_text: '5', is_correct: true },
      { id: 'opt-1d', position: 4, label: 'D', content_html: '<p>6</p>', content_text: '6', is_correct: false },
    ],
    reviews: [
      {
        id: 'rev-1',
        reviewer_id: 'user-admin-1',
        reviewer_name: 'Nadia Kusuma',
        decision: 'APPROVE',
        notes: 'Soal memenuhi standar numerasi dan kejelasan bahasa.',
        created_at: '2026-12-28T10:15:00Z',
      },
    ],
    versions: [
      {
        id: 'qbv-local-001',
        version_no: 1,
        status: 'PUBLISHED',
        author_name: 'Hendra Wijaya',
        updated_at: '2026-12-28T10:30:00Z',
        published_at: '2026-12-28T10:30:00Z',
      },
    ],
  },
  {
    id: 'qb-local-002',
    question_code: 'Q-MTK-002',
    current_published_version_id: null,
    version_id: 'qbv-local-002',
    version_no: 1,
    status: 'IN_REVIEW',
    level_id: 'lv-sma',
    level_code: 'SMA',
    level_name: 'SMA / MA / SMK',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'matematika-wajib',
    subject_code: 'MTK-SMA',
    subject_name: 'Matematika Wajib',
    competency_id: 'comp-mtk-sma-alj',
    competency_name: 'Aljabar & Fungsi',
    topic_id: 'top-mtk-sma-alj-1',
    topic_name: 'Sistem Persamaan & Pertidaksamaan',
    question_type: 'MCQ_SINGLE',
    difficulty: 'MEDIUM',
    estimated_seconds: 120,
    stimulus_html:
      '<p>Sebuah koperasi sekolah menjual 2 buku tulis dan 3 pensil seharga Rp19.000, sedangkan 4 buku tulis dan 1 pensil dijual seharga Rp23.000.</p>',
    stem_html:
      '<p>Berapakah harga <strong>1 buku tulis dan 1 pensil</strong> di koperasi tersebut?</p>',
    stem_text: 'Berapakah harga 1 buku tulis dan 1 pensil di koperasi tersebut?',
    stem_image_url: null,
    stem_image_alt: null,
    explanation_html:
      '<p>Dari 2b + 3p = 19.000 dan 4b + p = 23.000 diperoleh b = 5.000 dan p = 3.000. Total b + p = <strong>Rp8.000</strong>.</p>',
    source_type: 'ORIGINAL',
    source_note: 'Tim Penyusun Matematika SMA Garuda Cerdas',
    tags: ['spldv', 'numerasi'],
    author_id: 'user-guru-1',
    author_name: 'Hendra Wijaya',
    submitted_at: '2026-12-29T07:10:00Z',
    approved_at: null,
    published_at: null,
    created_at: '2026-12-29T07:00:00Z',
    updated_at: '2026-12-29T07:10:00Z',
    options: [
      { id: 'opt-2a', position: 1, label: 'A', content_html: '<p>Rp7.000</p>', content_text: 'Rp7.000', is_correct: false },
      { id: 'opt-2b', position: 2, label: 'B', content_html: '<p>Rp8.000</p>', content_text: 'Rp8.000', is_correct: true },
      { id: 'opt-2c', position: 3, label: 'C', content_html: '<p>Rp8.500</p>', content_text: 'Rp8.500', is_correct: false },
      { id: 'opt-2d', position: 4, label: 'D', content_html: '<p>Rp9.000</p>', content_text: 'Rp9.000', is_correct: false },
      { id: 'opt-2e', position: 5, label: 'E', content_html: '<p>Rp10.000</p>', content_text: 'Rp10.000', is_correct: false },
    ],
    reviews: [],
    versions: [
      {
        id: 'qbv-local-002',
        version_no: 1,
        status: 'IN_REVIEW',
        author_name: 'Hendra Wijaya',
        updated_at: '2026-12-29T07:10:00Z',
        published_at: null,
      },
    ],
  },
  {
    id: 'qb-local-003',
    question_code: 'Q-BIN-003',
    current_published_version_id: null,
    version_id: 'qbv-local-003',
    version_no: 1,
    status: 'DRAFT',
    level_id: 'lv-sd',
    level_code: 'SD',
    level_name: 'SD / MI',
    grade_id: 'gr-sd-6',
    grade_name: 'Kelas 6',
    subject_id: 'bahasa-indonesia-sd',
    subject_code: 'BIN-SD',
    subject_name: 'Bahasa Indonesia SD',
    competency_id: 'comp-bin-sd-lit',
    competency_name: 'Pemahaman Teks Informasi',
    topic_id: 'top-bin-sd-lit-1',
    topic_name: 'Gagasan Pokok & Kalimat Utama',
    question_type: 'MCQ_SINGLE',
    difficulty: 'EASY',
    estimated_seconds: 75,
    stimulus_html:
      '<p>Hutan bakau di pesisir pantai memiliki akar yang kuat untuk menahan abrasi gelombang laut. Selain itu, hutan bakau menjadi tempat hidup ikan kecil dan kepiting.</p>',
    stem_html: '<p>Gagasan pokok paragraf tersebut adalah ...</p>',
    stem_text: 'Gagasan pokok paragraf tersebut adalah ...',
    stem_image_url: null,
    stem_image_alt: null,
    explanation_html:
      '<p>Kalimat pertama dan kedua sama-sama menjelaskan manfaat ekologis hutan bakau di wilayah pesisir pantai.</p>',
    source_type: 'ORIGINAL',
    source_note: 'Tim Literasi SD Garuda Cerdas',
    tags: ['literasi', 'gagasan-pokok'],
    author_id: 'user-guru-1',
    author_name: 'Hendra Wijaya',
    submitted_at: null,
    approved_at: null,
    published_at: null,
    created_at: '2026-12-29T08:00:00Z',
    updated_at: '2026-12-29T08:00:00Z',
    options: [
      { id: 'opt-3a', position: 1, label: 'A', content_html: '<p>Cara menanam pohon bakau di pesisir</p>', content_text: 'Cara menanam pohon bakau di pesisir', is_correct: false },
      { id: 'opt-3b', position: 2, label: 'B', content_html: '<p>Manfaat hutan bakau bagi lingkungan pesisir</p>', content_text: 'Manfaat hutan bakau bagi lingkungan pesisir', is_correct: true },
      { id: 'opt-3c', position: 3, label: 'C', content_html: '<p>Jenis ikan yang hidup di laut dalam</p>', content_text: 'Jenis ikan yang hidup di laut dalam', is_correct: false },
      { id: 'opt-3d', position: 4, label: 'D', content_html: '<p>Penyebab gelombang laut menjadi tinggi</p>', content_text: 'Penyebab gelombang laut menjadi tinggi', is_correct: false },
    ],
    reviews: [],
    versions: [
      {
        id: 'qbv-local-003',
        version_no: 1,
        status: 'DRAFT',
        author_name: 'Hendra Wijaya',
        updated_at: '2026-12-29T08:00:00Z',
        published_at: null,
      },
    ],
  },
  {
    id: 'qb-local-004',
    question_code: 'Q-FIS-004',
    current_published_version_id: null,
    version_id: 'qbv-local-004',
    version_no: 1,
    status: 'APPROVED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    level_name: 'SMA / MA / SMK',
    grade_id: 'gr-sma-11',
    grade_name: 'Kelas 11',
    subject_id: 'fisika',
    subject_code: 'FIS-SMA',
    subject_name: 'Fisika',
    competency_id: 'comp-fis-sma-mek',
    competency_name: 'Mekanika & Kinematika',
    topic_id: 'top-fis-sma-mek-1',
    topic_name: 'Gerak Lurus & Parabola',
    question_type: 'MCQ_MULTI',
    difficulty: 'HARD',
    estimated_seconds: 150,
    stimulus_html:
      '<p>Sebuah mobil bergerak dari keadaan diam dengan percepatan tetap 2 m/s<sup>2</sup> selama 5 detik pada lintasan lurus.</p>',
    stem_html:
      '<p>Manakah pernyataan berikut yang <strong>benar</strong> terkait gerak mobil tersebut?</p>',
    stem_text: 'Manakah pernyataan berikut yang benar terkait gerak mobil tersebut?',
    stem_image_url: null,
    stem_image_alt: null,
    explanation_html:
      '<p>Kecepatan akhir v = v<sub>0</sub> + a·t = 10 m/s. Jarak tempuh s = ½·a·t<sup>2</sup> = 25 m.</p>',
    source_type: 'ADAPTED',
    source_note: 'Adaptasi Kisi-Kisi TKA Fisika 2026',
    tags: ['glbb', 'kinematika'],
    author_id: 'user-guru-1',
    author_name: 'Hendra Wijaya',
    submitted_at: '2026-12-29T06:00:00Z',
    approved_at: '2026-12-29T06:45:00Z',
    published_at: null,
    created_at: '2026-12-29T05:30:00Z',
    updated_at: '2026-12-29T06:45:00Z',
    options: [
      { id: 'opt-4a', position: 1, label: 'A', content_html: '<p>Kecepatan mobil pada detik ke-5 adalah 10 m/s</p>', content_text: 'Kecepatan mobil pada detik ke-5 adalah 10 m/s', is_correct: true },
      { id: 'opt-4b', position: 2, label: 'B', content_html: '<p>Jarak yang ditempuh selama 5 detik adalah 25 m</p>', content_text: 'Jarak yang ditempuh selama 5 detik adalah 25 m', is_correct: true },
      { id: 'opt-4c', position: 3, label: 'C', content_html: '<p>Mobil bergerak dengan kecepatan konstan</p>', content_text: 'Mobil bergerak dengan kecepatan konstan', is_correct: false },
      { id: 'opt-4d', position: 4, label: 'D', content_html: '<p>Jarak yang ditempuh selama 5 detik adalah 50 m</p>', content_text: 'Jarak yang ditempuh selama 5 detik adalah 50 m', is_correct: false },
    ],
    reviews: [
      {
        id: 'rev-4',
        reviewer_id: 'user-admin-1',
        reviewer_name: 'Nadia Kusuma',
        decision: 'APPROVE',
        notes: 'Pembahasan sudah akurat, siap dipublikasikan.',
        created_at: '2026-12-29T06:45:00Z',
      },
    ],
    versions: [
      {
        id: 'qbv-local-004',
        version_no: 1,
        status: 'APPROVED',
        author_name: 'Hendra Wijaya',
        updated_at: '2026-12-29T06:45:00Z',
        published_at: null,
      },
    ],
  },
  {
    id: 'qb-local-005',
    question_code: 'Q-EKO-006',
    current_published_version_id: 'qbv-local-005',
    version_id: 'qbv-local-005',
    version_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    level_name: 'SMA / MA / SMK',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: 'ekonomi',
    subject_code: 'EKO-SMA',
    subject_name: 'Ekonomi',
    competency_id: 'comp-eko-sma-mik',
    competency_name: 'Ekonomi Mikro & Pasar',
    topic_id: 'top-eko-sma-mik-1',
    topic_name: 'Permintaan, Penawaran & Elastisitas',
    question_type: 'TRUE_FALSE_GROUP',
    difficulty: 'MEDIUM',
    estimated_seconds: 110,
    stimulus_html:
      '<p>Ketika harga kopi bubuk naik 10%, jumlah kopi yang diminta turun 20%, sementara permintaan terhadap teh celup meningkat.</p>',
    stem_html:
      '<p>Tentukan apakah setiap pernyataan berikut <strong>Benar</strong> atau <strong>Salah</strong> berdasarkan data di atas.</p>',
    stem_text: 'Tentukan apakah setiap pernyataan berikut Benar atau Salah berdasarkan data di atas.',
    stem_image_url: null,
    stem_image_alt: null,
    explanation_html:
      '<p>Elastisitas permintaan kopi = 20%/10% = 2 (&gt; 1, elastis). Kenaikan permintaan teh menunjukkan keduanya barang substitusi.</p>',
    source_type: 'ORIGINAL',
    source_note: 'Tim Ekonomi Garuda Cerdas',
    tags: ['elastisitas', 'benar-salah'],
    author_id: 'user-guru-1',
    author_name: 'Hendra Wijaya',
    submitted_at: '2026-12-27T09:00:00Z',
    approved_at: '2026-12-27T10:00:00Z',
    published_at: '2026-12-27T11:00:00Z',
    created_at: '2026-12-27T08:00:00Z',
    updated_at: '2026-12-27T11:00:00Z',
    options: [
      { id: 'opt-5a', position: 1, label: '1', content_html: '<p>Permintaan kopi bersifat elastis karena koefisien elastisitas lebih dari 1.</p>', content_text: 'Permintaan kopi bersifat elastis karena koefisien elastisitas lebih dari 1.', is_correct: true },
      { id: 'opt-5b', position: 2, label: '2', content_html: '<p>Kopi dan teh merupakan barang substitusi bagi konsumen tersebut.</p>', content_text: 'Kopi dan teh merupakan barang substitusi bagi konsumen tersebut.', is_correct: true },
      { id: 'opt-5c', position: 3, label: '3', content_html: '<p>Kenaikan harga kopi selalu meningkatkan total penerimaan penjual secara proporsional.</p>', content_text: 'Kenaikan harga kopi selalu meningkatkan total penerimaan penjual secara proporsional.', is_correct: false },
    ],
    reviews: [],
    versions: [
      {
        id: 'qbv-local-005',
        version_no: 1,
        status: 'PUBLISHED',
        author_name: 'Hendra Wijaya',
        updated_at: '2026-12-27T11:00:00Z',
        published_at: '2026-12-27T11:00:00Z',
      },
    ],
  },
  {
    id: 'qb-local-006',
    question_code: 'Q-MTK-008',
    current_published_version_id: null,
    version_id: 'qbv-local-006',
    version_no: 1,
    status: 'REVISION_REQUIRED',
    level_id: 'lv-smp',
    level_code: 'SMP',
    level_name: 'SMP / MTs',
    grade_id: 'gr-smp-9',
    grade_name: 'Kelas 9',
    subject_id: 'matematika-smp',
    subject_code: 'MTK-SMP',
    subject_name: 'Matematika SMP',
    competency_id: 'comp-mtk-smp-geo',
    competency_name: 'Geometri & Teorema Pythagoras',
    topic_id: 'top-mtk-smp-geo-1',
    topic_name: 'Teorema Pythagoras',
    question_type: 'MCQ_SINGLE',
    difficulty: 'MEDIUM',
    estimated_seconds: 90,
    stimulus_html: null,
    stem_html:
      '<p>Sebuah segitiga siku-siku memiliki panjang sisi penyiku 6 cm dan 8 cm. Panjang sisi miring segitiga tersebut adalah ...</p>',
    stem_text:
      'Sebuah segitiga siku-siku memiliki panjang sisi penyiku 6 cm dan 8 cm. Panjang sisi miring segitiga tersebut adalah ...',
    stem_image_url: null,
    stem_image_alt: null,
    explanation_html:
      '<p>Dengan teorema Pythagoras: c = √(6<sup>2</sup> + 8<sup>2</sup>) = √(36 + 64) = <strong>10 cm</strong>.</p>',
    source_type: 'ORIGINAL',
    source_note: 'Tim Geometri SMP Garuda Cerdas',
    tags: ['pythagoras', 'segitiga'],
    author_id: 'user-guru-1',
    author_name: 'Hendra Wijaya',
    submitted_at: '2026-12-29T04:00:00Z',
    approved_at: null,
    published_at: null,
    created_at: '2026-12-29T03:45:00Z',
    updated_at: '2026-12-29T05:10:00Z',
    options: [
      { id: 'opt-6a', position: 1, label: 'A', content_html: '<p>9 cm</p>', content_text: '9 cm', is_correct: false },
      { id: 'opt-6b', position: 2, label: 'B', content_html: '<p>10 cm</p>', content_text: '10 cm', is_correct: true },
      { id: 'opt-6c', position: 3, label: 'C', content_html: '<p>12 cm</p>', content_text: '12 cm', is_correct: false },
      { id: 'opt-6d', position: 4, label: 'D', content_html: '<p>14 cm</p>', content_text: '14 cm', is_correct: false },
    ],
    reviews: [
      {
        id: 'rev-6',
        reviewer_id: 'user-admin-1',
        reviewer_name: 'Nadia Kusuma',
        decision: 'REQUEST_CHANGES',
        notes: 'Mohon tambahkan ilustrasi segitiga siku-siku dengan keterangan sisi agar lebih mudah dipahami siswa.',
        created_at: '2026-12-29T05:10:00Z',
      },
    ],
    versions: [
      {
        id: 'qbv-local-006',
        version_no: 1,
        status: 'REVISION_REQUIRED',
        author_name: 'Hendra Wijaya',
        updated_at: '2026-12-29T05:10:00Z',
        published_at: null,
      },
    ],
  },
];

export async function apiQBSyncPublicBank(fetchLive = true) {
  return callQBApi<{
    ok: boolean;
    message: string;
    created_questions: number;
    created_packages: number;
    by_subject: Record<string, number>;
  }>(`/admin/questions/sync-public?fetch_live=${fetchLive ? 'true' : 'false'}`, {
    method: 'POST',
    timeoutMs: 30000,
  });
}

function buildPublicFallbackQuestions(): QBDetailDTO[] {
  const raw = publicSmaBankRaw as Array<{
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
  }>;
  return raw.map((q, idx) => ({
    id: `qb-pub-${idx + 1}`,
    question_code: q.code,
    version_id: `qbv-pub-${idx + 1}`,
    current_published_version_id: `qbv-pub-${idx + 1}`,
    version_no: 1,
    revision_no: 1,
    status: 'PUBLISHED',
    level_id: 'lv-sma',
    level_code: 'SMA',
    level_name: 'SMA / MA / SMK',
    grade_id: 'gr-sma-12',
    grade_name: 'Kelas 12',
    subject_id: q.subject_id,
    subject_code: q.subject_code,
    subject_name: q.subject_name,
    competency_id: q.competency_id,
    competency_name: q.competency_name,
    topic_id: null,
    topic_name: null,
    question_type: 'MCQ_SINGLE',
    difficulty:
      q.difficulty === 'EASY' || q.difficulty === 'HARD' ? q.difficulty : 'MEDIUM',
    estimated_seconds: 120,
    points: 10,
    source_type: q.source_ref.includes('Garuda') ? 'ORIGINAL' : 'ADAPTED',
    source_note: q.source_ref,
    stimulus_html: q.stimulus_html,
    stem_html: q.stem_html,
    stem_text: q.stem_text,
    stem_image_url: null,
    stem_image_alt: null,
    explanation_html: q.explanation_html,
    tags: ['SMA', 'TKA', q.subject_id],
    options: q.options.map((o, oi) => ({
      id: `${q.code}-${o.id}`,
      label: o.label,
      content_html: o.content_html,
      position: oi + 1,
      is_correct: o.is_correct,
    })),
    author_id: 'user-admin-1',
    author_name: 'Tim Kurikulum Garuda Cerdas',
    created_at: '2027-01-01T08:00:00Z',
    updated_at: '2027-01-01T08:00:00Z',
    submitted_at: '2027-01-01T08:00:00Z',
    approved_at: '2027-01-01T08:00:00Z',
    published_at: '2027-01-01T08:00:00Z',
    reviews: [],
    versions: [
      {
        id: `qbv-pub-${idx + 1}`,
        version_no: 1,
        status: 'PUBLISHED',
        author_name: 'Tim Kurikulum Garuda Cerdas',
        updated_at: '2027-01-01T08:00:00Z',
        published_at: '2027-01-01T08:00:00Z',
      },
    ],
  }));
}

export function loadLocalQBStore(): QBDetailDTO[] {
  const defaultPool = [...INITIAL_FALLBACK_QUESTIONS, ...buildPublicFallbackQuestions()];
  if (typeof window === 'undefined') return defaultPool;
  try {
    const raw = window.localStorage.getItem(LOCAL_QB_STORAGE_KEY);
    if (!raw) return defaultPool;
    const parsed = JSON.parse(raw) as QBDetailDTO[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : defaultPool;
  } catch {
    return defaultPool;
  }
}

export function saveLocalQBStore(items: QBDetailDTO[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_QB_STORAGE_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

export function toListItem(d: QBDetailDTO): QBListItemDTO {
  return {
    id: d.id,
    question_code: d.question_code,
    latest_version_id: d.version_id,
    version_no: d.version_no,
    status: d.status,
    level_id: d.level_id,
    level_code: d.level_code,
    level_name: d.level_name,
    grade_id: d.grade_id,
    grade_name: d.grade_name,
    subject_id: d.subject_id,
    subject_code: d.subject_code,
    subject_name: d.subject_name,
    competency_id: d.competency_id,
    competency_name: d.competency_name,
    topic_id: d.topic_id,
    topic_name: d.topic_name,
    question_type: d.question_type,
    difficulty: d.difficulty,
    estimated_seconds: d.estimated_seconds,
    stem_text: d.stem_text,
    stem_preview: d.stem_text.length > 140 ? `${d.stem_text.slice(0, 137)}...` : d.stem_text,
    has_image: Boolean(d.stem_image_url),
    author_id: d.author_id,
    author_name: d.author_name,
    updated_at: d.updated_at,
    published_at: d.published_at,
  };
}
