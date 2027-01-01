/**
 * GC-09 Results & Evaluation API client (`/api/v1/me/results`, `/me/attempts/{id}/result`, `/me/attempts/{id}/result/review`, `/admin/results/*`)
 * Deterministic scoring results, release-policy gated review, behavioral evidence & audited regrade requests.
 */

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:8000/api/v1';

const TOKEN_KEY = 'garuda_cerdas_jwt_v1';
const LOCAL_RESULTS_KEY = 'garuda_cerdas_gc09_results_v1';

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

export type ResultsApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; detail: string; unreachable?: boolean };

async function callResultsApi<T>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<ResultsApiResult<T>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 9000);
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

export type ResultState = 'PENDING' | 'READY' | 'FAILED' | 'SUPERSEDED';
export type QuestionOutcome = 'CORRECT' | 'INCORRECT' | 'UNANSWERED' | 'PARTIAL';

export interface BreakdownItemDTO {
  dimension_id: string;
  label: string;
  meta: Record<string, unknown>;
  question_count: number;
  correct_count: number;
  earned_points: number;
  max_points: number;
  score: number;
  score_rounded: number;
  limited_data: boolean;
}

export interface TopicPriorityDTO {
  rank: number;
  subject_id: string;
  subject_name: string;
  competency_id: string;
  competency_name: string;
  score: number;
  correct_count: number;
  question_count: number;
  limited_data: boolean;
}

export interface ResultVersionDTO {
  result_id: string;
  result_version: number;
  scoring_policy: string;
  state: ResultState;
  score: number | null;
  is_current: boolean;
  scored_at: string | null;
}

export interface RegradeRequestDTO {
  id: string;
  result_id: string;
  proposed_policy: string;
  reason: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  requested_by_name: string;
  approved_by_name?: string | null;
  decision_note?: string | null;
  diff_summary?: {
    old_version?: number;
    new_version?: number;
    old_score?: number;
    new_score?: number;
    score_delta?: number;
    policy?: string;
  } | null;
  new_result_id?: string | null;
  created_at: string;
  decided_at?: string | null;
}

export interface CanonicalResultDTO {
  attempt_id: string;
  attempt_no: number;
  attempt_state: string;
  scoring_status: string;
  package_id: string;
  package_code: string;
  package_title: string;
  package_version_no: number;
  level_code: string;
  grade_name: string;
  release_policy: {
    show_score_immediately?: boolean;
    show_explanation_after_submit?: boolean;
    hide_key_during_exam?: boolean;
  };
  completed_attempts_count: number;
  source_scope: string;
  student_id?: string;
  student_name?: string;
  student_email?: string | null;
  result_id: string | null;
  result_version: number | null;
  scoring_policy: string;
  state: ResultState;
  is_current?: boolean;
  score: number | null;
  score_rounded?: number;
  earned_points: number | null;
  max_points: number | null;
  predicate: string | null;
  predicate_note?: string;
  counts: {
    total: number;
    correct: number;
    incorrect: number;
    unanswered: number;
    partial: number;
  } | null;
  duration_seconds: number | null;
  submitted_at: string | null;
  scored_at: string | null;
  input_digest?: string;
  error_message: string | null;
  subject_breakdowns: BreakdownItemDTO[];
  competency_breakdowns: BreakdownItemDTO[];
  format_breakdowns: BreakdownItemDTO[];
  difficulty_breakdowns: BreakdownItemDTO[];
  topic_priorities: TopicPriorityDTO[];
  evidence_notice: string | null;
  versions?: ResultVersionDTO[];
  regrade_requests?: RegradeRequestDTO[];
}

export interface ReviewItemDTO {
  position: number;
  attempt_question_id: string;
  question_code: string;
  question_version_no: number;
  subject_id: string;
  subject_name: string;
  competency_name: string;
  question_type: string;
  difficulty: string;
  stimulus_html: string | null;
  stem_html: string;
  image_url: string | null;
  image_alt: string | null;
  explanation_html: string;
  outcome: QuestionOutcome;
  earned_points: number;
  max_points: number;
  answer_revision_no: number;
  options: Array<{
    id: string;
    label: string;
    content_html: string;
    is_correct: boolean;
    is_selected: boolean;
    student_truth: boolean | null;
  }>;
}

export interface ResultReviewResponse {
  result_id: string;
  result_version: number;
  attempt_id: string;
  scoring_policy: string;
  items: ReviewItemDTO[];
}

export interface ResultActivitySummaryDTO {
  result_id: string;
  metrics_version: string;
  summary: {
    total_events?: number;
    answer_revisions?: number;
    flag_changes?: number;
    question_revisits?: number;
    focus_switches?: number;
    offline_interruptions?: number;
    estimated_avg_seconds_per_question?: number;
    answered_count?: number;
    unanswered_count?: number;
  };
  quality_flags: {
    event_log_incomplete?: boolean;
    missing_navigation_events?: boolean;
    late_events_count?: number;
    auto_submitted?: boolean;
    score_reliability?: string;
  };
  created_at: string;
}

// =========================================================================
// API Functions
// =========================================================================

export async function apiMeListResults(page = 1, limit = 20) {
  return callResultsApi<{
    items: CanonicalResultDTO[];
    total: number;
    page: number;
    limit: number;
  }>(`/me/results?page=${page}&limit=${limit}`);
}

export async function apiMeGetAttemptResult(attemptId: string) {
  return callResultsApi<CanonicalResultDTO>(
    `/me/attempts/${encodeURIComponent(attemptId)}/result`
  );
}

export async function apiMeGetAttemptReview(attemptId: string) {
  return callResultsApi<ResultReviewResponse>(
    `/me/attempts/${encodeURIComponent(attemptId)}/result/review`
  );
}

export async function apiAdminListResults(params?: {
  student_id?: string;
  state?: string;
  query?: string;
}) {
  const sp = new URLSearchParams();
  if (params?.student_id) sp.set('student_id', params.student_id);
  if (params?.state && params.state !== 'ALL') sp.set('state', params.state);
  if (params?.query) sp.set('query', params.query);
  const qs = sp.toString();
  return callResultsApi<CanonicalResultDTO[]>(`/admin/results${qs ? `?${qs}` : ''}`);
}

export async function apiAdminGetResultDetail(resultId: string) {
  return callResultsApi<CanonicalResultDTO>(`/admin/results/${encodeURIComponent(resultId)}`);
}

export async function apiAdminGetResultActivitySummary(resultId: string) {
  return callResultsApi<ResultActivitySummaryDTO>(
    `/admin/results/${encodeURIComponent(resultId)}/activity-summary`
  );
}

export async function apiAdminRescoreAttempt(attemptId: string) {
  return callResultsApi<CanonicalResultDTO>(
    `/admin/attempts/${encodeURIComponent(attemptId)}/rescore`,
    { method: 'POST' }
  );
}

export async function apiAdminCreateRegradeRequest(
  resultId: string,
  payload: { proposed_policy: string; reason: string }
) {
  return callResultsApi<RegradeRequestDTO>(
    `/admin/results/${encodeURIComponent(resultId)}/regrade-requests`,
    { method: 'POST', body: payload }
  );
}

export async function apiAdminApproveRegrade(requestId: string, note?: string) {
  return callResultsApi<{
    regrade_request_id: string;
    status: string;
    diff_summary: Record<string, unknown>;
    result: CanonicalResultDTO;
  }>(`/admin/regrade-requests/${encodeURIComponent(requestId)}/approve`, {
    method: 'POST',
    body: { note: note ?? null },
  });
}

export async function apiAdminRejectRegrade(requestId: string, note?: string) {
  return callResultsApi<{
    regrade_request_id: string;
    status: string;
    decision_note: string;
  }>(`/admin/regrade-requests/${encodeURIComponent(requestId)}/reject`, {
    method: 'POST',
    body: { note: note ?? null },
  });
}

// =========================================================================
// Indonesian Formatting Helpers (Zero raw enums!)
// =========================================================================

export function labelResultState(state: ResultState): string {
  switch (state) {
    case 'READY':
      return 'Selesai Dinilai';
    case 'PENDING':
      return 'Menunggu Penilaian';
    case 'FAILED':
      return 'Penilaian Gagal';
    case 'SUPERSEDED':
      return 'Digantikan Versi Baru';
  }
}

export function toneResultState(state: ResultState): string {
  switch (state) {
    case 'READY':
      return 'bg-[#ECFDF5] text-[#047857]';
    case 'PENDING':
      return 'bg-[#EFF6FF] text-[#1D4ED8]';
    case 'FAILED':
      return 'bg-[#FEF2F2] text-[#B91C1C]';
    case 'SUPERSEDED':
      return 'bg-[#F1F5F9] text-[#64748B]';
  }
}

export function labelOutcome(outcome: QuestionOutcome): string {
  switch (outcome) {
    case 'CORRECT':
      return 'Benar';
    case 'INCORRECT':
      return 'Salah';
    case 'UNANSWERED':
      return 'Kosong';
    case 'PARTIAL':
      return 'Sebagian';
  }
}

export function toneOutcome(outcome: QuestionOutcome): string {
  switch (outcome) {
    case 'CORRECT':
      return 'bg-[#ECFDF5] text-[#047857]';
    case 'INCORRECT':
      return 'bg-[#FEF2F2] text-[#B91C1C]';
    case 'UNANSWERED':
      return 'bg-[#F1F5F9] text-[#475569]';
    case 'PARTIAL':
      return 'bg-[#FFFBEB] text-[#B45309]';
  }
}

export function formatDurationMMSS(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds < 0) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatScoreDecimal(val: number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  return Number.isInteger(val)
    ? String(val)
    : val.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// =========================================================================
// Canonical Fallback Dataset (Alya Pratama Pilot SMA Diagnostik — 6/10 = 60/100)
// =========================================================================

export const FALLBACK_PILOT_RESULT: CanonicalResultDTO = {
  attempt_id: 'att-pilot-sma-01',
  attempt_no: 1,
  attempt_state: 'SUBMITTED',
  scoring_status: 'COMPLETE',
  package_id: 'pkg-local-pilot-sma',
  package_code: 'PKG-SMA-PILOT-01',
  package_title: 'Try Out Diagnostik SMA',
  package_version_no: 1,
  level_code: 'SMA',
  grade_name: 'Kelas 12',
  release_policy: {
    show_score_immediately: true,
    show_explanation_after_submit: true,
    hide_key_during_exam: true,
  },
  completed_attempts_count: 1,
  source_scope: 'CANONICAL_CBT',
  student_id: 'stu-alya-sma',
  student_name: 'Alya Pratama',
  student_email: 'siswa@garudacerdas.id',
  result_id: 'res-pilot-sma-01-v1',
  result_version: 1,
  scoring_policy: 'EXACT_MATCH_V1',
  state: 'READY',
  is_current: true,
  score: 60,
  score_rounded: 60,
  earned_points: 60,
  max_points: 100,
  predicate: 'Memadai',
  predicate_note: 'Predikat internal Garuda Cerdas; bukan nilai resmi TKA pemerintah.',
  counts: {
    total: 10,
    correct: 6,
    incorrect: 4,
    unanswered: 0,
    partial: 0,
  },
  duration_seconds: 1120,
  submitted_at: '2026-12-30T10:18:40Z',
  scored_at: '2026-12-30T10:18:42Z',
  input_digest: 'd9f3a0b2c4e18f76a9b2c1d0e8f76543210abcdef0123456789abcdef0123456',
  error_message: null,
  subject_breakdowns: [
    {
      dimension_id: 'matematika-wajib',
      label: 'Matematika Wajib',
      meta: { subject_id: 'matematika-wajib' },
      question_count: 4,
      correct_count: 2,
      earned_points: 20,
      max_points: 40,
      score: 50,
      score_rounded: 50,
      limited_data: false,
    },
    {
      dimension_id: 'bahasa-indonesia',
      label: 'Bahasa Indonesia',
      meta: { subject_id: 'bahasa-indonesia' },
      question_count: 3,
      correct_count: 2,
      earned_points: 20,
      max_points: 30,
      score: 66.67,
      score_rounded: 67,
      limited_data: false,
    },
    {
      dimension_id: 'bahasa-inggris',
      label: 'Bahasa Inggris',
      meta: { subject_id: 'bahasa-inggris' },
      question_count: 3,
      correct_count: 2,
      earned_points: 20,
      max_points: 30,
      score: 66.67,
      score_rounded: 67,
      limited_data: false,
    },
  ],
  competency_breakdowns: [
    {
      dimension_id: 'comp-mtk-persamaan',
      label: 'Persamaan Linear',
      meta: { subject_id: 'matematika-wajib', subject_name: 'Matematika Wajib' },
      question_count: 2,
      correct_count: 1,
      earned_points: 10,
      max_points: 20,
      score: 50,
      score_rounded: 50,
      limited_data: true,
    },
    {
      dimension_id: 'comp-mtk-statistika',
      label: 'Statistika & Peluang',
      meta: { subject_id: 'matematika-wajib', subject_name: 'Matematika Wajib' },
      question_count: 2,
      correct_count: 1,
      earned_points: 10,
      max_points: 20,
      score: 50,
      score_rounded: 50,
      limited_data: true,
    },
    {
      dimension_id: 'comp-bin-gagasan',
      label: 'Menentukan Gagasan Utama',
      meta: { subject_id: 'bahasa-indonesia', subject_name: 'Bahasa Indonesia' },
      question_count: 3,
      correct_count: 2,
      earned_points: 20,
      max_points: 30,
      score: 66.67,
      score_rounded: 67,
      limited_data: false,
    },
    {
      dimension_id: 'comp-big-reading',
      label: 'Reading — Informasi Tersurat',
      meta: { subject_id: 'bahasa-inggris', subject_name: 'Bahasa Inggris' },
      question_count: 3,
      correct_count: 2,
      earned_points: 20,
      max_points: 30,
      score: 66.67,
      score_rounded: 67,
      limited_data: false,
    },
  ],
  format_breakdowns: [
    {
      dimension_id: 'SINGLE_CHOICE',
      label: 'Pilihan Ganda Tunggal',
      meta: {},
      question_count: 8,
      correct_count: 5,
      earned_points: 50,
      max_points: 80,
      score: 62.5,
      score_rounded: 63,
      limited_data: false,
    },
    {
      dimension_id: 'MULTIPLE_CHOICE',
      label: 'Pilihan Ganda Kompleks',
      meta: {},
      question_count: 2,
      correct_count: 1,
      earned_points: 10,
      max_points: 20,
      score: 50,
      score_rounded: 50,
      limited_data: true,
    },
  ],
  difficulty_breakdowns: [
    {
      dimension_id: 'EASY',
      label: 'Mudah',
      meta: {},
      question_count: 3,
      correct_count: 3,
      earned_points: 30,
      max_points: 30,
      score: 100,
      score_rounded: 100,
      limited_data: false,
    },
    {
      dimension_id: 'MEDIUM',
      label: 'Sedang',
      meta: {},
      question_count: 5,
      correct_count: 3,
      earned_points: 30,
      max_points: 50,
      score: 60,
      score_rounded: 60,
      limited_data: false,
    },
    {
      dimension_id: 'HARD',
      label: 'Sulit',
      meta: {},
      question_count: 2,
      correct_count: 0,
      earned_points: 0,
      max_points: 20,
      score: 0,
      score_rounded: 0,
      limited_data: true,
    },
  ],
  topic_priorities: [
    {
      rank: 1,
      subject_id: 'matematika-wajib',
      subject_name: 'Matematika Wajib',
      competency_id: 'comp-mtk-persamaan',
      competency_name: 'Persamaan Linear',
      score: 50,
      correct_count: 1,
      question_count: 2,
      limited_data: true,
    },
    {
      rank: 2,
      subject_id: 'bahasa-indonesia',
      subject_name: 'Bahasa Indonesia',
      competency_id: 'comp-bin-gagasan',
      competency_name: 'Menentukan Gagasan Utama',
      score: 66.67,
      correct_count: 2,
      question_count: 3,
      limited_data: false,
    },
    {
      rank: 3,
      subject_id: 'bahasa-inggris',
      subject_name: 'Bahasa Inggris',
      competency_id: 'comp-big-reading',
      competency_name: 'Reading — Informasi Tersurat',
      score: 66.67,
      correct_count: 2,
      question_count: 3,
      limited_data: false,
    },
  ],
  evidence_notice: 'Data terbatas: 1 sesi; belum cukup untuk rekomendasi jurusan.',
  versions: [
    {
      result_id: 'res-pilot-sma-01-v1',
      result_version: 1,
      scoring_policy: 'EXACT_MATCH_V1',
      state: 'READY',
      score: 60,
      is_current: true,
      scored_at: '2026-12-30T10:18:42Z',
    },
  ],
  regrade_requests: [],
};

export const FALLBACK_PILOT_REVIEW: ResultReviewResponse = {
  result_id: 'res-pilot-sma-01-v1',
  result_version: 1,
  attempt_id: 'att-pilot-sma-01',
  scoring_policy: 'EXACT_MATCH_V1',
  items: [
    {
      position: 1,
      attempt_question_id: 'aq-1',
      question_code: 'MAT-SMA-001',
      question_version_no: 1,
      subject_id: 'matematika-wajib',
      subject_name: 'Matematika Wajib',
      competency_name: 'Persamaan Linear',
      question_type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      stimulus_html: null,
      stem_html: '<p>Jika 2x + 3y = 13 dan x − y = 4, berapakah nilai 3x + y?</p>',
      image_url: null,
      image_alt: null,
      explanation_html:
        '<p>Substitusikan x = y + 4 ke persamaan pertama: 2(y + 4) + 3y = 13 sehingga 5y = 5 dan y = 1. Maka x = 5, dan 3x + y = 15 + 1 = <strong>16</strong>.</p>',
      outcome: 'CORRECT',
      earned_points: 10,
      max_points: 10,
      answer_revision_no: 1,
      options: [
        { id: 'o1a', label: 'A', content_html: '<p>14</p>', is_correct: false, is_selected: false, student_truth: null },
        { id: 'o1b', label: 'B', content_html: '<p>16</p>', is_correct: true, is_selected: true, student_truth: null },
        { id: 'o1c', label: 'C', content_html: '<p>18</p>', is_correct: false, is_selected: false, student_truth: null },
        { id: 'o1d', label: 'D', content_html: '<p>20</p>', is_correct: false, is_selected: false, student_truth: null },
      ],
    },
    {
      position: 2,
      attempt_question_id: 'aq-2',
      question_code: 'MAT-SMA-002',
      question_version_no: 1,
      subject_id: 'matematika-wajib',
      subject_name: 'Matematika Wajib',
      competency_name: 'Persamaan Linear',
      question_type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      stimulus_html: null,
      stem_html: '<p>Jumlah dua bilangan adalah 24 dan selisihnya 6. Hasil kali kedua bilangan tersebut adalah...</p>',
      image_url: null,
      image_alt: null,
      explanation_html:
        '<p>Misalkan a + b = 24 dan a − b = 6. Jumlahkan kedua persamaan: 2a = 30 sehingga a = 15 dan b = 9. Hasil kalinya 15 × 9 = <strong>135</strong>.</p>',
      outcome: 'INCORRECT',
      earned_points: 0,
      max_points: 10,
      answer_revision_no: 2,
      options: [
        { id: 'o2a', label: 'A', content_html: '<p>128</p>', is_correct: false, is_selected: true, student_truth: null },
        { id: 'o2b', label: 'B', content_html: '<p>135</p>', is_correct: true, is_selected: false, student_truth: null },
        { id: 'o2c', label: 'C', content_html: '<p>140</p>', is_correct: false, is_selected: false, student_truth: null },
        { id: 'o2d', label: 'D', content_html: '<p>144</p>', is_correct: false, is_selected: false, student_truth: null },
      ],
    },
    {
      position: 3,
      attempt_question_id: 'aq-3',
      question_code: 'BIN-SMA-001',
      question_version_no: 1,
      subject_id: 'bahasa-indonesia',
      subject_name: 'Bahasa Indonesia',
      competency_name: 'Menentukan Gagasan Utama',
      question_type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      stimulus_html: null,
      stem_html: '<p>Gagasan utama paragraf deduktif tentang transisi energi surya di sekolah terdapat pada...</p>',
      image_url: null,
      image_alt: null,
      explanation_html:
        '<p>Paragraf deduktif meletakkan ide pokok di kalimat pertama yang bersifat umum, lalu dijelaskan oleh kalimat-kalimat penjelas berikutnya.</p>',
      outcome: 'CORRECT',
      earned_points: 10,
      max_points: 10,
      answer_revision_no: 1,
      options: [
        { id: 'o3a', label: 'A', content_html: '<p>Kalimat pertama paragraf</p>', is_correct: true, is_selected: true, student_truth: null },
        { id: 'o3b', label: 'B', content_html: '<p>Kalimat penjelas di tengah</p>', is_correct: false, is_selected: false, student_truth: null },
        { id: 'o3c', label: 'C', content_html: '<p>Kalimat contoh terakhir</p>', is_correct: false, is_selected: false, student_truth: null },
      ],
    },
    {
      position: 4,
      attempt_question_id: 'aq-4',
      question_code: 'ING-SMA-001',
      question_version_no: 1,
      subject_id: 'bahasa-inggris',
      subject_name: 'Bahasa Inggris',
      competency_name: 'Reading — Informasi Tersurat',
      question_type: 'SINGLE_CHOICE',
      difficulty: 'MEDIUM',
      stimulus_html: null,
      stem_html: '<p>Based on the passage, why do coastal villages restore mangrove forests?</p>',
      image_url: null,
      image_alt: null,
      explanation_html:
        '<p>Teks secara tersurat menyebutkan bahwa hutan mangrove berfungsi sebagai pelindung alami desa pesisir dari abrasi dan banjir rob.</p>',
      outcome: 'CORRECT',
      earned_points: 10,
      max_points: 10,
      answer_revision_no: 1,
      options: [
        { id: 'o4a', label: 'A', content_html: '<p>To protect coastal areas naturally from tidal floods</p>', is_correct: true, is_selected: true, student_truth: null },
        { id: 'o4b', label: 'B', content_html: '<p>To expand industrial shipping ports</p>', is_correct: false, is_selected: false, student_truth: null },
        { id: 'o4c', label: 'C', content_html: '<p>To replace freshwater agriculture</p>', is_correct: false, is_selected: false, student_truth: null },
      ],
    },
  ],
};

export const FALLBACK_ACTIVITY_SUMMARY: ResultActivitySummaryDTO = {
  result_id: 'res-pilot-sma-01-v1',
  metrics_version: 'BEHAVIOR_V1',
  summary: {
    total_events: 22,
    answer_revisions: 11,
    flag_changes: 2,
    question_revisits: 3,
    focus_switches: 0,
    offline_interruptions: 0,
    estimated_avg_seconds_per_question: 112,
    answered_count: 10,
    unanswered_count: 0,
  },
  quality_flags: {
    event_log_incomplete: false,
    missing_navigation_events: false,
    late_events_count: 0,
    auto_submitted: false,
    score_reliability: 'VERIFIED_FROM_ANSWERS',
  },
  created_at: '2026-12-30T10:18:42Z',
};

const LOCAL_REVIEWS_PREFIX = 'garuda_cerdas_gc09_review_v1_';

export function loadLocalCanonicalResults(): CanonicalResultDTO[] {
  if (typeof window === 'undefined') return [FALLBACK_PILOT_RESULT];
  try {
    const raw = window.localStorage.getItem(LOCAL_RESULTS_KEY);
    if (!raw) return [FALLBACK_PILOT_RESULT];
    const parsed = JSON.parse(raw) as CanonicalResultDTO[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [FALLBACK_PILOT_RESULT];
  } catch {
    return [FALLBACK_PILOT_RESULT];
  }
}

export function saveLocalCanonicalResults(items: CanonicalResultDTO[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_RESULTS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function loadLocalCanonicalReview(attemptId: string): ResultReviewResponse | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${LOCAL_REVIEWS_PREFIX}${attemptId}`);
    if (!raw) return null;
    return JSON.parse(raw) as ResultReviewResponse;
  } catch {
    return null;
  }
}

export function saveLocalCanonicalReview(attemptId: string, review: ResultReviewResponse): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_REVIEWS_PREFIX}${attemptId}`, JSON.stringify(review));
  } catch {
    // ignore
  }
}
