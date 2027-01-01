/**
 * GC-08 CBT & Activity Log API client + minimal offline answer queue & event batcher.
 * STRICT INVARIANT: Never stores or renders answer keys or explanations during active exam.
 */

import {
  FALLBACK_PUBLISHED_POOL,
  loadLocalGrants,
  loadLocalPackages,
  PUBLIC_SMA_BANK,
  type PublicSmaBankItem,
} from '@/lib/tryout-packages-api';

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:8000/api/v1';

const TOKEN_KEY = 'garuda_cerdas_jwt_v1';
const OFFLINE_QUEUE_PREFIX = 'gc08_offline_q_v1_';
const LOCAL_ATTEMPT_PREFIX = 'gc08_local_attempt_v1_';
const LOCAL_ADMIN_ATTEMPTS_KEY = 'gc08_local_admin_attempts_v1';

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

export function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const TAB_SESSION_KEY = 'garuda_cbt_tab_session_id_v1';

/** Stable per-browser-tab session UUID so start -> navigate -> resume in the same tab never triggers a false conflict. */
export function getTabClientSessionId(): string {
  if (typeof window === 'undefined') return newUuid();
  try {
    const existing = window.sessionStorage.getItem(TAB_SESSION_KEY);
    if (existing) return existing;
    const created = newUuid();
    window.sessionStorage.setItem(TAB_SESSION_KEY, created);
    return created;
  } catch {
    return newUuid();
  }
}

export type CbtApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; detail: string; unreachable?: boolean };

async function callCbtApi<T>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<CbtApiResult<T>> {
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
      // ignore
    }
    return { ok: false, status: res.status, detail };
  } catch {
    clearTimeout(timer);
    return {
      ok: false,
      status: 0,
      detail: 'Koneksi ke server terputus.',
      unreachable: true,
    };
  }
}

// =========================================================================
// Types
// =========================================================================

export type CbtAttemptState = 'IN_PROGRESS' | 'SUBMITTED' | 'AUTO_SUBMITTED' | 'INVALIDATED';
export type CbtScoringStatus = 'PENDING' | 'COMPLETE' | 'FAILED';

export interface CbtAnswerSpec {
  selected_option_ids?: string[];
  statement_truth?: Record<string, boolean>;
}

export interface CbtQuestionOptionDTO {
  id: string;
  label: string;
  content_html: string;
  image_url?: string | null;
}

export interface CbtAttemptQuestionDTO {
  attempt_question_id: string;
  position: number;
  subject_id: string;
  subject_name: string;
  question_type: 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'TRUE_FALSE_GROUP' | string;
  points: number;
  stimulus_html: string | null;
  stem_html: string;
  image_url: string | null;
  image_alt: string | null;
  options: CbtQuestionOptionDTO[];
  saved_answer: {
    answer_spec: CbtAnswerSpec | null;
    revision_no: number;
    flagged: boolean;
    saved_at: string | null;
  };
}

export interface CbtAttemptDTO {
  attempt_id: string;
  grant_id: string;
  package_version_id: string;
  package_code: string;
  package_title: string;
  level_code: string;
  grade_name: string;
  attempt_no: number;
  state: CbtAttemptState;
  scoring_status: CbtScoringStatus;
  started_at: string;
  deadline_at: string;
  submitted_at: string | null;
  server_now: string;
  remaining_seconds: number;
  client_session_id: string | null;
  session_conflict: boolean;
  answered_count: number;
  total_questions: number;
  submission: {
    submission_id: string;
    final_answers_digest: string;
    answered_count: number;
    total_questions: number;
    submitted_at: string;
    reason: string;
  } | null;
  questions: CbtAttemptQuestionDTO[];
}

export interface CbtAnswerAckDTO {
  ack: boolean;
  duplicate: boolean;
  attempt_question_id: string;
  revision_no: number;
  flagged: boolean;
  saved_at: string;
  server_now: string;
}

export interface CbtClientEventPayload {
  event_id: string;
  event_type:
    | 'QUESTION_VIEWED'
    | 'QUESTION_LEFT'
    | 'CONNECTION_LOST'
    | 'CONNECTION_RESTORED'
    | 'VISIBILITY_CHANGED';
  attempt_question_id?: string | null;
  client_session_id?: string | null;
  seq: number;
  client_at: string;
  payload?: Record<string, unknown>;
}

export interface CbtSubmitResultDTO {
  attempt_id: string;
  submission_id: string;
  state: CbtAttemptState;
  scoring_status: CbtScoringStatus;
  submitted_at: string;
  answered_count: number;
  total_questions: number;
  final_answers_digest: string;
  server_now: string;
}

export interface AdminCbtAttemptSummaryDTO {
  attempt_id: string;
  student_id: string;
  student_name: string;
  student_email: string | null;
  package_code: string;
  package_title: string;
  package_version_no: number;
  attempt_no: number;
  state: CbtAttemptState;
  scoring_status: CbtScoringStatus;
  started_at: string;
  deadline_at: string;
  submitted_at: string | null;
  answered_count: number;
  total_questions: number;
  events_count: number;
  invalidated_reason: string | null;
}

export interface AdminCbtAttemptDetailDTO {
  attempt_id: string;
  student_name: string;
  student_email: string | null;
  package_code: string;
  package_title: string;
  package_version_no: number;
  attempt_no: number;
  state: CbtAttemptState;
  scoring_status: CbtScoringStatus;
  started_at: string;
  deadline_at: string;
  submitted_at: string | null;
  invalidated_reason: string | null;
  final_answers_digest: string | null;
  questions_summary: Array<{
    position: number;
    subject_name: string;
    revision_count: number;
    flagged: boolean;
    answered: boolean;
    saved_at: string | null;
  }>;
  events: Array<{
    id: string;
    event_type: string;
    question_position: number | null;
    server_received_at: string;
    late: boolean;
    payload: Record<string, unknown>;
  }>;
}

export interface OfflineQueuedAnswer {
  attempt_question_id: string;
  event_id: string;
  revision_no: number;
  answer_spec: CbtAnswerSpec | null;
  flagged: boolean;
  client_at: string;
}

// =========================================================================
// Human-friendly Indonesian Label Helpers (Zero raw enum leaks!)
// =========================================================================

export function isCbtAnswerFilled(spec: CbtAnswerSpec | null | undefined): boolean {
  if (!spec) return false;
  if (Array.isArray(spec.selected_option_ids) && spec.selected_option_ids.length > 0) return true;
  if (spec.statement_truth && Object.keys(spec.statement_truth).length > 0) return true;
  return false;
}

export function labelAttemptState(s: CbtAttemptState): string {
  switch (s) {
    case 'IN_PROGRESS':
      return 'Sedang Dikerjakan';
    case 'SUBMITTED':
      return 'Terkirim';
    case 'AUTO_SUBMITTED':
      return 'Otomatis Terkirim';
    case 'INVALIDATED':
      return 'Dibatalkan Admin';
  }
}

export function toneAttemptState(s: CbtAttemptState): string {
  switch (s) {
    case 'IN_PROGRESS':
      return 'bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]';
    case 'SUBMITTED':
      return 'bg-[#ECFDF5] text-[#047857] border border-[#A7F3D0]';
    case 'AUTO_SUBMITTED':
      return 'bg-[#FFFBEB] text-[#B45309] border border-[#FDE68A]';
    case 'INVALIDATED':
      return 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]';
  }
}

export function labelScoringStatus(s: CbtScoringStatus): string {
  switch (s) {
    case 'PENDING':
      return 'Menunggu Penilaian';
    case 'COMPLETE':
      return 'Selesai Dinilai';
    case 'FAILED':
      return 'Perlu Cek Penilaian';
  }
}

export function labelCbtEventType(t: string): string {
  switch (t) {
    case 'ATTEMPT_STARTED':
      return 'Sesi Dimulai';
    case 'QUESTION_VIEWED':
      return 'Membuka Soal';
    case 'QUESTION_LEFT':
      return 'Berpindah Soal';
    case 'ANSWER_SAVED':
      return 'Jawaban Disimpan';
    case 'FLAG_CHANGED':
      return 'Tanda Ragu-ragu Diubah';
    case 'CONNECTION_LOST':
      return 'Koneksi Terputus';
    case 'CONNECTION_RESTORED':
      return 'Koneksi Pulih';
    case 'VISIBILITY_CHANGED':
      return 'Perubahan Fokus Layar';
    case 'ATTEMPT_RESUMED':
      return 'Melanjutkan Sesi';
    case 'ATTEMPT_SUBMITTED':
      return 'Jawaban Dikirim';
    case 'ATTEMPT_AUTO_SUBMITTED':
      return 'Otomatis Dikirim (Batas Waktu)';
    case 'ATTEMPT_INVALIDATED':
      return 'Sesi Dibatalkan Admin';
    default:
      return t;
  }
}

export function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

// =========================================================================
// Offline Queue Persistence (Minimal per-attempt storage, cleared on ACK)
// =========================================================================

export function loadOfflineQueue(attemptId: string): Record<string, OfflineQueuedAnswer> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${OFFLINE_QUEUE_PREFIX}${attemptId}`);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, OfflineQueuedAnswer>;
  } catch {
    return {};
  }
}

export function saveOfflineQueue(
  attemptId: string,
  queue: Record<string, OfflineQueuedAnswer>
): void {
  if (typeof window === 'undefined') return;
  try {
    if (Object.keys(queue).length === 0) {
      window.localStorage.removeItem(`${OFFLINE_QUEUE_PREFIX}${attemptId}`);
    } else {
      window.localStorage.setItem(`${OFFLINE_QUEUE_PREFIX}${attemptId}`, JSON.stringify(queue));
    }
  } catch {
    // ignore quota error
  }
}

export function clearAttemptOfflineCache(attemptId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${OFFLINE_QUEUE_PREFIX}${attemptId}`);
  } catch {
    // ignore
  }
}

// =========================================================================
// API Calls
// =========================================================================

export async function apiCbtStartAttempt(payload: {
  grant_id: string;
  idempotency_key: string;
  client_session_id?: string;
}) {
  return callCbtApi<CbtAttemptDTO>('/attempts', { method: 'POST', body: payload });
}

export async function apiCbtGetAttempt(attemptId: string) {
  return callCbtApi<CbtAttemptDTO>(`/attempts/${encodeURIComponent(attemptId)}`);
}

export async function apiCbtSaveAnswer(
  attemptId: string,
  attemptQuestionId: string,
  payload: {
    event_id: string;
    revision_no: number;
    answer_spec: CbtAnswerSpec | null;
    flagged: boolean;
    client_session_id?: string | null;
    client_at?: string;
  }
) {
  return callCbtApi<CbtAnswerAckDTO>(
    `/attempts/${encodeURIComponent(attemptId)}/answers/${encodeURIComponent(attemptQuestionId)}`,
    { method: 'PUT', body: payload }
  );
}

export async function apiCbtBatchEvents(attemptId: string, events: CbtClientEventPayload[]) {
  return callCbtApi<{
    accepted: number;
    duplicates: number;
    rejected: number;
    late: boolean;
    server_now: string;
  }>(`/attempts/${encodeURIComponent(attemptId)}/events/batch`, {
    method: 'POST',
    body: { events: events.slice(0, 50) },
  });
}

export async function apiCbtResumeAttempt(
  attemptId: string,
  clientSessionId: string,
  forceTakeover = false
) {
  return callCbtApi<CbtAttemptDTO>(`/attempts/${encodeURIComponent(attemptId)}/resume`, {
    method: 'POST',
    body: { client_session_id: clientSessionId, force_takeover: forceTakeover },
  });
}

export async function apiCbtSubmitAttempt(attemptId: string, idempotencyKey: string) {
  return callCbtApi<CbtSubmitResultDTO>(`/attempts/${encodeURIComponent(attemptId)}/submit`, {
    method: 'POST',
    body: { idempotency_key: idempotencyKey },
  });
}

export async function apiCbtGetStatus(attemptId: string) {
  return callCbtApi<{
    attempt_id: string;
    state: CbtAttemptState;
    scoring_status: CbtScoringStatus;
    started_at: string;
    deadline_at: string;
    submitted_at: string | null;
    answered_count: number;
    total_questions: number;
    final_answers_digest: string | null;
    server_now: string;
  }>(`/attempts/${encodeURIComponent(attemptId)}/status`);
}

export async function apiAdminListCbtAttempts(params?: { state?: string; query?: string }) {
  const sp = new URLSearchParams();
  if (params?.state && params.state !== 'ALL') sp.set('state', params.state);
  if (params?.query) sp.set('query', params.query);
  const qs = sp.toString();
  return callCbtApi<AdminCbtAttemptSummaryDTO[]>(`/admin/cbt-attempts${qs ? `?${qs}` : ''}`);
}

export async function apiAdminGetCbtAttempt(attemptId: string) {
  return callCbtApi<AdminCbtAttemptDetailDTO>(
    `/admin/cbt-attempts/${encodeURIComponent(attemptId)}`
  );
}

export async function apiAdminInvalidateCbtAttempt(attemptId: string, reason: string) {
  return callCbtApi<{ attempt_id: string; state: CbtAttemptState; reason: string }>(
    `/admin/cbt-attempts/${encodeURIComponent(attemptId)}/invalidate`,
    { method: 'POST', body: { reason } }
  );
}

// =========================================================================
// Local Fallback Attempt Builder (STRICTLY zero keys/explanations — CBT-010)
// Matches the actual grant & package (25 MTK, 20 B.Indo, 20 B.Inggris, 65 Lengkap, or 10 Pilot)
// =========================================================================

export function lookupPublicBankQuestionByAqId(aqId: string): PublicSmaBankItem | null {
  const m = aqId.match(/^aq-pub-([A-Z0-9-]+)$/i);
  if (!m) return null;
  const code = m[1];
  return PUBLIC_SMA_BANK.find((q) => q.code === code) ?? null;
}

export function createOrLoadLocalAttempt(attemptId: string): CbtAttemptDTO {
  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${LOCAL_ATTEMPT_PREFIX}${attemptId}`);
      if (raw) {
        const parsed = JSON.parse(raw) as CbtAttemptDTO;
        const nowMs = Date.now();
        const dlMs = new Date(parsed.deadline_at).getTime();
        return {
          ...parsed,
          server_now: new Date(nowMs).toISOString(),
          remaining_seconds:
            parsed.state === 'IN_PROGRESS' ? Math.max(0, Math.floor((dlMs - nowMs) / 1000)) : 0,
        };
      }
    } catch {
      // ignore
    }
  }

  const grantId = attemptId.replace(/^att-local-/, '');
  const matchedGrant = loadLocalGrants().find((g) => g.id === grantId) ?? null;
  const allPackages = loadLocalPackages();
  const matchedPkg =
    (matchedGrant
      ? allPackages.find(
          (p) => p.package_id === matchedGrant.package_id || p.code === matchedGrant.package_code
        )
      : null) ?? allPackages[0];

  const pkgCode = matchedGrant?.package_code || matchedPkg?.code || 'PKG-SMA-PILOT-01';
  const pkgTitle = matchedGrant?.package_title || matchedPkg?.title || 'Pilot SMA Diagnostik';
  const durationMinutes =
    matchedGrant?.package_duration_minutes || matchedPkg?.duration_minutes || 25;

  // Build exact question list matching package sections from PUBLIC_SMA_BANK
  const selectedPublic: PublicSmaBankItem[] = [];
  if (matchedPkg && matchedPkg.sections && matchedPkg.sections.length > 0) {
    for (const sec of matchedPkg.sections) {
      const pool = PUBLIC_SMA_BANK.filter((q) => q.subject_id === sec.subject_id);
      selectedPublic.push(...pool.slice(0, sec.target_count));
    }
  }

  const now = new Date();
  const deadline = new Date(now.getTime() + durationMinutes * 60 * 1000);

  const questions: CbtAttemptQuestionDTO[] =
    selectedPublic.length > 0
      ? selectedPublic.map((q, idx) => ({
          attempt_question_id: `aq-pub-${q.code}`,
          position: idx + 1,
          subject_id: q.subject_id,
          subject_name: q.subject_name,
          question_type: q.question_type,
          points: 10,
          stimulus_html: q.stimulus_html,
          stem_html: q.stem_html,
          image_url: null,
          image_alt: null,
          // Strictly strip is_correct & explanation_html during active exam (CBT-010)
          options: q.options.map((o) => ({
            id: `${q.code}-${o.id}`,
            label: o.label,
            content_html: o.content_html,
          })),
          saved_answer: {
            answer_spec: null,
            revision_no: 0,
            flagged: false,
            saved_at: null,
          },
        }))
      : FALLBACK_PUBLISHED_POOL.map((q, idx) => ({
          attempt_question_id: `aq-local-${idx + 1}`,
          position: idx + 1,
          subject_id: q.subject_id,
          subject_name: q.subject_name,
          question_type: q.question_type,
          points: 10,
          stimulus_html: null,
          stem_html: q.stem_html,
          image_url: null,
          image_alt: null,
          options: q.options.map((o) => ({
            id: `${q.version_id}-${o.id}`,
            label: o.label,
            content_html: o.content_html,
          })),
          saved_answer: {
            answer_spec: null,
            revision_no: 0,
            flagged: false,
            saved_at: null,
          },
        }));

  const attempt: CbtAttemptDTO = {
    attempt_id: attemptId,
    grant_id: matchedGrant?.id || 'grant-local-1',
    package_version_id: matchedGrant?.package_version_id || matchedPkg?.version_id || 'pkgv-local-pilot-sma-1',
    package_code: pkgCode,
    package_title: pkgTitle,
    level_code: matchedGrant?.package_level_code || 'SMA',
    grade_name: 'Kelas 12',
    attempt_no: (matchedGrant?.used_attempts ?? 0) + 1,
    state: 'IN_PROGRESS',
    scoring_status: 'PENDING',
    started_at: now.toISOString(),
    deadline_at: deadline.toISOString(),
    submitted_at: null,
    server_now: now.toISOString(),
    remaining_seconds: durationMinutes * 60,
    client_session_id: getTabClientSessionId(),
    session_conflict: false,
    answered_count: 0,
    total_questions: questions.length,
    submission: null,
    questions,
  };

  saveLocalAttempt(attempt);
  return attempt;
}

export function saveLocalAttempt(attempt: CbtAttemptDTO): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_ATTEMPT_PREFIX}${attempt.attempt_id}`, JSON.stringify(attempt));
    const existingRaw = window.localStorage.getItem(LOCAL_ADMIN_ATTEMPTS_KEY);
    const list: AdminCbtAttemptSummaryDTO[] = existingRaw
      ? (JSON.parse(existingRaw) as AdminCbtAttemptSummaryDTO[])
      : [];
    const summary: AdminCbtAttemptSummaryDTO = {
      attempt_id: attempt.attempt_id,
      student_id: 'stu-alya-sma',
      student_name: 'Alya Pratama',
      student_email: 'siswa@garudacerdas.id',
      package_code: attempt.package_code,
      package_title: attempt.package_title,
      package_version_no: 1,
      attempt_no: attempt.attempt_no,
      state: attempt.state,
      scoring_status: attempt.scoring_status,
      started_at: attempt.started_at,
      deadline_at: attempt.deadline_at,
      submitted_at: attempt.submitted_at,
      answered_count: attempt.questions.filter((q) => isCbtAnswerFilled(q.saved_answer.answer_spec)).length,
      total_questions: attempt.questions.length,
      events_count: attempt.questions.reduce((acc, q) => acc + q.saved_answer.revision_no, 1),
      invalidated_reason: null,
    };
    const next = [summary, ...list.filter((x) => x.attempt_id !== attempt.attempt_id)];
    window.localStorage.setItem(LOCAL_ADMIN_ATTEMPTS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function loadLocalAdminAttempts(): AdminCbtAttemptSummaryDTO[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_ADMIN_ATTEMPTS_KEY);
    return raw ? (JSON.parse(raw) as AdminCbtAttemptSummaryDTO[]) : [];
  } catch {
    return [];
  }
}
