/**
 * GC-10 Adaptive Remediation Practice, AI Career & Study Planner (Section 7),
 * and Canonical Guru/Admin Student Analytics API client.
 */

import { loadLocalCanonicalResults } from '@/lib/results-api';

const API_BASE =
  (typeof process !== 'undefined' && process.env.NEXT_PUBLIC_API_URL) ||
  'http://localhost:8000/api/v1';

const TOKEN_KEY = 'garuda_cerdas_jwt_v1';
const LOCAL_PROFILE_KEY = 'garuda_cerdas_gc10_planner_profile_v1';
const LOCAL_SESSIONS_KEY = 'garuda_cerdas_gc10_remediation_sessions_v1';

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

export type StudyPlannerApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; detail: string; unreachable?: boolean };

async function callStudyPlannerApi<T>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<StudyPlannerApiResult<T>> {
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

export interface StudyProgramDTO {
  id: string;
  code: string;
  name: string;
  field: string;
  description: string;
  typical_activities: string[];
  related_subjects: string[];
  interest_tags: string[];
  source_url: string;
  source_updated_at: string | null;
  verified: boolean;
}

export interface RecommendedProgramDTO {
  program_id: string;
  code: string;
  name: string;
  field: string;
  description: string;
  typical_activities: string[];
  related_subjects: string[];
  match_reasons: string[];
  limitation_note: string;
  source_url: string;
  source_updated_at: string | null;
}

export interface StudentGoalDTO {
  exploration_mode: 'UNDECIDED' | 'TARGETED';
  target_program_id: string | null;
  target_program_label: string | null;
  target_institution_name: string | null;
  target_year: number | null;
  target_score: number | null;
  weekly_study_hours: number;
  updated_at: string | null;
}

export interface InterestProfileDTO {
  interest_tags: string[];
  learning_style: string;
  version: number;
}

export interface CompetencyGapDTO {
  competency_id: string;
  competency_name: string;
  subject_id: string;
  subject_name: string;
  score: number;
  correct_count: number;
  question_count: number;
  limited_data: boolean;
}

export interface StudyStrategyNoteDTO {
  category: string;
  title: string;
  observation: string;
  action: string;
}

export interface LearningPlanItemDTO {
  step: number;
  subject_name: string;
  competency_name: string;
  current_score: number;
  task: string;
  reason: string;
}

export interface RemediationOptionDTO {
  label: string;
  text: string;
}

export interface RemediationQuestionDTO {
  id: string;
  position: number;
  subject_id: string;
  subject_name: string;
  competency_name: string;
  variation_tag: string;
  stimulus: string | null;
  stem: string;
  options: RemediationOptionDTO[];
  correct_label?: string;
  explanation?: string;
  student_answer?: string | null;
  is_correct?: boolean;
}

export interface RemediationSessionDTO {
  id: string;
  source_attempt_id: string | null;
  title: string;
  target_competencies: CompetencyGapDTO[];
  total_questions: number;
  correct_count: number;
  score: number | null;
  status: 'IN_PROGRESS' | 'COMPLETED';
  created_at: string;
  completed_at: string | null;
  questions: RemediationQuestionDTO[];
}

export interface TargetEvaluationInsightDTO {
  strongest_subject: {
    subject_id: string;
    subject_name: string;
    score: number;
  } | null;
  weakest_subject: {
    subject_id: string;
    subject_name: string;
    score: number;
  } | null;
  below_target: boolean;
  score_gap: number | null;
  headline: string;
  target_path_summary: string;
  strength_based_alternatives: Array<{
    program_id: string;
    name: string;
    field: string;
    strength_badge: string;
    why_it_fits: string;
    source_url: string;
  }>;
  non_exclusion_note: string;
}

export interface StudyPlannerDashboardDTO {
  interest_tag_options: string[];
  goal: StudentGoalDTO;
  interest_profile: InterestProfileDTO;
  evidence_summary: {
    attempts_count: number;
    total_questions_seen: number;
    latest_attempt_id: string | null;
    latest_score: number | null;
    latest_predicate: string | null;
    limited_evidence: boolean;
    disclaimer: string;
  };
  competency_gaps: CompetencyGapDTO[];
  study_strategy_notes: StudyStrategyNoteDTO[];
  learning_plan: LearningPlanItemDTO[];
  programs_catalog: StudyProgramDTO[];
  recommended_programs: RecommendedProgramDTO[];
  target_evaluation_insight?: TargetEvaluationInsightDTO;
  remediation_sessions: RemediationSessionDTO[];
}

export interface StudyPlannerProfilePayload {
  exploration_mode: 'UNDECIDED' | 'TARGETED';
  target_program_id?: string | null;
  target_program_label?: string | null;
  target_institution_name?: string | null;
  target_year?: number | null;
  target_score?: number | null;
  weekly_study_hours: number;
  interest_tags: string[];
  learning_style?: string;
}

export interface AdminStudentAnalyticsDTO {
  student_id: string;
  full_name: string;
  email: string | null;
  level_code: string;
  grade_name: string;
  attempts_count: number;
  latest_attempt_id: string | null;
  latest_result_id: string | null;
  latest_score: number | null;
  latest_predicate: string | null;
  weakest_competency: CompetencyGapDTO | null;
  subject_scores: Record<string, number>;
  competency_gaps: CompetencyGapDTO[];
  remediation_total: number;
  remediation_completed: number;
  latest_remediation_score: number | null;
  target_program_label: string;
  mentoring_requests_count: number;
  study_strategy_notes: StudyStrategyNoteDTO[];
}

// =========================================================================
// API Calls
// =========================================================================

export function apiMeGetStudyPlanner() {
  return callStudyPlannerApi<StudyPlannerDashboardDTO>('/me/study-planner');
}

export function apiMeUpdateStudyPlannerProfile(payload: StudyPlannerProfilePayload) {
  return callStudyPlannerApi<StudyPlannerDashboardDTO>('/me/study-planner/profile', {
    method: 'PUT',
    body: payload,
  });
}

export type RemediationSubjectFocus = 'ALL' | 'MTK' | 'BIN' | 'BIG' | 'PILIHAN';

export function apiMeCreateRemediationSession(payload: {
  source_attempt_id?: string | null;
  question_count?: number;
  subject_focus?: RemediationSubjectFocus;
}) {
  return callStudyPlannerApi<RemediationSessionDTO>('/me/remediation-sessions', {
    method: 'POST',
    body: payload,
  });
}

export function apiMeListRemediationSessions() {
  return callStudyPlannerApi<RemediationSessionDTO[]>('/me/remediation-sessions');
}

export function apiMeSubmitRemediationSession(sessionId: string, answers: Record<string, string>) {
  return callStudyPlannerApi<RemediationSessionDTO>(
    `/me/remediation-sessions/${encodeURIComponent(sessionId)}/submit`,
    {
      method: 'POST',
      body: { answers },
    }
  );
}

export function apiAdminListStudentsAnalytics(query?: string) {
  const qs = query && query.trim() ? `?query=${encodeURIComponent(query.trim())}` : '';
  return callStudyPlannerApi<AdminStudentAnalyticsDTO[]>(`/admin/students/analytics${qs}`);
}

// =========================================================================
// Client-side Isomorphic Math Generator & Parallel TKA Pool (Offline Mirror)
// =========================================================================

export const INDONESIAN_CAMPUS_OPTIONS: string[] = [
  'Universitas Indonesia (UI)',
  'Institut Teknologi Bandung (ITB)',
  'Universitas Gadjah Mada (UGM)',
  'Institut Teknologi Sepuluh Nopember (ITS)',
  'IPB University',
  'Universitas Airlangga (Unair)',
  'Universitas Padjadjaran (Unpad)',
  'Universitas Diponegoro (Undip)',
  'Universitas Brawijaya (UB)',
  'Universitas Sebelas Maret (UNS)',
  'Universitas Hasanuddin (Unhas)',
  'Telkom University',
  'BINUS University',
  'Universitas Muhammadiyah Yogyakarta (UMY)',
];

export const INTEREST_TAG_OPTIONS: string[] = [
  'Pemrograman & Teknologi',
  'Analisis Data & Matematika',
  'Ekonomi & Bisnis',
  'Kesehatan & Kedokteran',
  'Teknik & Rekayasa',
  'Komunikasi & Bahasa',
  'Desain & Arsitektur',
  'Hukum & Kebijakan Publik',
];

export const CURATED_STUDY_PROGRAMS: StudyProgramDTO[] = [
  {
    id: 'prog-if',
    code: 'PRODI-IF',
    name: 'Informatika / Ilmu Komputer',
    field: 'Komputasi & Teknologi',
    description:
      'Mempelajari perancangan perangkat lunak, algoritma, kecerdasan buatan, keamanan siber, dan rekayasa sistem digital.',
    typical_activities: [
      'Merancang dan menulis kode aplikasi serta sistem web',
      'Memecahkan persoalan logika, struktur data, dan algoritma',
      'Berkolaborasi membangun produk digital berbasis data',
    ],
    related_subjects: ['Matematika Wajib', 'Bahasa Inggris'],
    interest_tags: ['Pemrograman & Teknologi', 'Analisis Data & Matematika'],
    source_url: 'https://pddikti.kemdiktisaintek.go.id/',
    source_updated_at: '2026-12-31T00:00:00Z',
    verified: true,
  },
  {
    id: 'prog-si',
    code: 'PRODI-SI',
    name: 'Sistem Informasi',
    field: 'Teknologi & Manajemen',
    description:
      'Menghubungkan kebutuhan organisasi dengan solusi teknologi informasi, analisis proses bisnis, dan pengelolaan data perusahaan.',
    typical_activities: [
      'Menganalisis alur kerja bisnis dan merancang kebutuhan sistem',
      'Mengelola basis data serta dasbor analitik organisasi',
      'Menjadi jembatan antara tim teknis dan pengambil keputusan',
    ],
    related_subjects: ['Matematika Wajib', 'Bahasa Indonesia', 'Bahasa Inggris'],
    interest_tags: ['Pemrograman & Teknologi', 'Ekonomi & Bisnis', 'Analisis Data & Matematika'],
    source_url: 'https://pddikti.kemdiktisaintek.go.id/',
    source_updated_at: '2026-12-31T00:00:00Z',
    verified: true,
  },
  {
    id: 'prog-sd',
    code: 'PRODI-SD',
    name: 'Statistika & Sains Data',
    field: 'Matematika & Data',
    description:
      'Berfokus pada pemodelan statistik, analisis peluang, pengolahan data berskala besar, dan pengambilan keputusan berbasis bukti.',
    typical_activities: [
      'Mengolah kumpulan data nyata menggunakan model statistik',
      'Menyajikan visualisasi temuan secara komunikatif',
      'Merancang eksperimen dan pengujian hipotesis',
    ],
    related_subjects: ['Matematika Wajib', 'Bahasa Inggris'],
    interest_tags: ['Analisis Data & Matematika', 'Pemrograman & Teknologi', 'Ekonomi & Bisnis'],
    source_url: 'https://pddikti.kemdiktisaintek.go.id/',
    source_updated_at: '2026-12-31T00:00:00Z',
    verified: true,
  },
  {
    id: 'prog-ti',
    code: 'PRODI-TI',
    name: 'Teknik Industri',
    field: 'Teknik & Rekayasa',
    description:
      'Merancang, mengoptimalkan, dan mengelola sistem terpadu yang melibatkan manusia, proses produksi, rantai pasok, dan mutu.',
    typical_activities: [
      'Menghitung efisiensi proses operasional dan rantai pasok',
      'Memecahkan masalah optimasi dengan pendekatan kuantitatif',
      'Merancang sistem kerja yang aman dan produktif',
    ],
    related_subjects: ['Matematika Wajib', 'Bahasa Indonesia'],
    interest_tags: ['Teknik & Rekayasa', 'Ekonomi & Bisnis', 'Analisis Data & Matematika'],
    source_url: 'https://pddikti.kemdiktisaintek.go.id/',
    source_updated_at: '2026-12-31T00:00:00Z',
    verified: true,
  },
  {
    id: 'prog-kd',
    code: 'PRODI-KD',
    name: 'Pendidikan Dokter / Ilmu Kesehatan',
    field: 'Kesehatan & Kedokteran',
    description:
      'Mempelajari ilmu biomedis, diagnosis klinis, pencegahan penyakit, dan komunikasi layanan kesehatan yang berpusat pada pasien.',
    typical_activities: [
      'Mempelajari anatomi, fisiologi, dan dasar klinis kesehatan',
      'Menganalisis kasus kesehatan berbasis literatur ilmiah',
      'Berkomunikasi empatik bersama pasien dan tim medis',
    ],
    related_subjects: ['Bahasa Indonesia', 'Bahasa Inggris', 'Matematika Wajib'],
    interest_tags: ['Kesehatan & Kedokteran', 'Analisis Data & Matematika'],
    source_url: 'https://pddikti.kemdiktisaintek.go.id/',
    source_updated_at: '2026-12-31T00:00:00Z',
    verified: true,
  },
  {
    id: 'prog-mb',
    code: 'PRODI-MB',
    name: 'Manajemen & Bisnis',
    field: 'Ekonomi & Bisnis',
    description:
      'Mempelajari strategi usaha, keuangan, pemasaran, pengelolaan sumber daya manusia, dan kewirausahaan.',
    typical_activities: [
      'Menyusun rencana bisnis dan analisis pasar',
      'Membaca laporan keuangan serta indikator kinerja usaha',
      'Mempresentasikan strategi pemasaran dan kolaborasi tim',
    ],
    related_subjects: ['Bahasa Indonesia', 'Bahasa Inggris', 'Matematika Wajib'],
    interest_tags: ['Ekonomi & Bisnis', 'Komunikasi & Bahasa'],
    source_url: 'https://pddikti.kemdiktisaintek.go.id/',
    source_updated_at: '2026-12-31T00:00:00Z',
    verified: true,
  },
  {
    id: 'prog-ik',
    code: 'PRODI-IK',
    name: 'Ilmu Komunikasi',
    field: 'Sosial & Humaniora',
    description:
      'Mempelajari strategi komunikasi publik, media digital, jurnalisme, kehumasan, dan analisis pesan lintas budaya.',
    typical_activities: [
      'Menyusun narasi, kampanye publik, dan konten media',
      'Menganalisis efektivitas pesan di berbagai kanal komunikasi',
      'Melakukan riset audiens dan presentasi publik',
    ],
    related_subjects: ['Bahasa Indonesia', 'Bahasa Inggris'],
    interest_tags: ['Komunikasi & Bahasa', 'Desain & Arsitektur', 'Ekonomi & Bisnis'],
    source_url: 'https://pddikti.kemdiktisaintek.go.id/',
    source_updated_at: '2026-12-31T00:00:00Z',
    verified: true,
  },
  {
    id: 'prog-ar',
    code: 'PRODI-AR',
    name: 'Arsitektur',
    field: 'Desain & Rekayasa',
    description:
      'Menggabungkan seni perancangan ruang, struktur bangunan, keberlanjutan lingkungan, dan kebutuhan manusia.',
    typical_activities: [
      'Merancang denah dan konsep ruang fungsional serta estetis',
      'Menghitung proporsi, skala, dan pencahayaan bangunan',
      'Membuat maket dan presentasi visual rancangan',
    ],
    related_subjects: ['Matematika Wajib', 'Bahasa Indonesia'],
    interest_tags: ['Desain & Arsitektur', 'Teknik & Rekayasa'],
    source_url: 'https://pddikti.kemdiktisaintek.go.id/',
    source_updated_at: '2026-12-31T00:00:00Z',
    verified: true,
  },
];

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildOptionsFromNumbers(
  correctVal: number,
  distractors: number[],
  unit = ''
): { options: RemediationOptionDTO[]; correct_label: string } {
  const seen = new Set<number>([correctVal]);
  const pool: number[] = [];
  for (const d of distractors) {
    if (!seen.has(d)) {
      seen.add(d);
      pool.push(d);
    }
    if (pool.length === 3) break;
  }
  let step = 2;
  while (pool.length < 3) {
    const cand = correctVal + step;
    if (!seen.has(cand)) {
      seen.add(cand);
      pool.push(cand);
    }
    step += 3;
  }
  const items = shuffle([
    { text: unit ? `${correctVal} ${unit}` : `${correctVal}`, isCorrect: true },
    ...pool.map((v) => ({ text: unit ? `${v} ${unit}` : `${v}`, isCorrect: false })),
  ]);
  const labels = ['A', 'B', 'C', 'D'];
  let correctLabel = 'A';
  const options: RemediationOptionDTO[] = items.map((it, idx) => {
    if (it.isCorrect) correctLabel = labels[idx];
    return { label: labels[idx], text: it.text };
  });
  return { options, correct_label: correctLabel };
}

function genLocalSpldv(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  const x = randInt(4, 9) * 1000;
  const y = randInt(2, 6) * 1000;
  const a1 = randInt(2, 4);
  const b1 = randInt(1, 3);
  const a2 = randInt(1, 3);
  const b2 = b1 + randInt(1, 2);
  const t1 = a1 * x + b1 * y;
  const t2 = a2 * x + b2 * y;
  const qA = randInt(1, 2);
  const qB = randInt(1, 3);
  const ans = qA * x + qB * y;
  const fmt = (n: number) => `Rp${n.toLocaleString('id-ID')}`;
  const raw = shuffle([
    { v: ans, ok: true },
    { v: ans + 2000, ok: false },
    { v: Math.max(1000, ans - 2000), ok: false },
    { v: ans + 4000, ok: false },
  ]);
  const labels = ['A', 'B', 'C', 'D'];
  let correctLabel = 'A';
  const options = raw.map((r, i) => {
    if (r.ok) correctLabel = labels[i];
    return { label: labels[i], text: fmt(r.v) };
  });
  return {
    subject_id: 'MTK-WAJIB',
    subject_name: 'Matematika Wajib',
    competency_name: 'Aljabar & Sistem Persamaan Linear',
    variation_tag: 'Variasi Angka Baru • Pola SPLDV',
    stimulus: `Koperasi sekolah menjual paket alat tulis untuk siswa SMA. Paket 1 berisi ${a1} buku catatan dan ${b1} pulpen seharga ${fmt(t1)}. Paket 2 berisi ${a2} buku catatan dan ${b2} pulpen seharga ${fmt(t2)}.`,
    stem: `Jika seorang siswa membeli ${qA} buku catatan dan ${qB} pulpen secara terpisah dengan harga satuan yang sama, berapa total yang harus dibayar?`,
    options,
    correct_label: correctLabel,
    explanation: `Misalkan harga 1 buku = x dan 1 pulpen = y. Dari ${a1}x + ${b1}y = ${t1} dan ${a2}x + ${b2}y = ${t2}, diperoleh x = ${fmt(x)} dan y = ${fmt(y)}. Maka ${qA}x + ${qB}y = ${fmt(ans)}.`,
  };
}

function genLocalQuadratic(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  const r1 = randInt(2, 6);
  const r2 = randInt(r1 + 1, 9);
  const b = -(r1 + r2);
  const c = r1 * r2;
  const askSum = Math.random() > 0.5;
  const ans = askSum ? r1 + r2 : r1 * r2;
  const built = buildOptionsFromNumbers(ans, [ans + 2, ans - 2, r1 + r2 + 3, Math.abs(r2 - r1)]);
  return {
    subject_id: 'MTK-WAJIB',
    subject_name: 'Matematika Wajib',
    competency_name: 'Persamaan & Fungsi Kuadrat',
    variation_tag: 'Variasi Angka Baru • Pola Akar Kuadrat',
    stimulus: `Diketahui persamaan kuadrat x² - ${Math.abs(b)}x + ${c} = 0 memiliki akar-akar real x₁ dan x₂.`,
    stem: askSum
      ? 'Berapakah nilai dari x₁ + x₂?'
      : 'Berapakah nilai hasil kali kedua akar (x₁ · x₂)?',
    options: built.options,
    correct_label: built.correct_label,
    explanation: `Persamaan x² - ${Math.abs(b)}x + ${c} = 0 dapat difaktorkan menjadi (x - ${r1})(x - ${r2}) = 0, sehingga x₁ = ${r1} dan x₂ = ${r2}. Dengan rumus Vieta, ${askSum ? `x₁ + x₂ = ${r1 + r2}` : `x₁ · x₂ = ${r1 * r2}`}.`,
  };
}

function genLocalArithmetic(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  const u1 = randInt(12, 24);
  const d = randInt(3, 6);
  const n = randInt(6, 9);
  const un = u1 + (n - 1) * d;
  const built = buildOptionsFromNumbers(un, [un - d, un + d, u1 + n * d], 'kursi');
  return {
    subject_id: 'MTK-WAJIB',
    subject_name: 'Matematika Wajib',
    competency_name: 'Barisan & Deret Aritmetika',
    variation_tag: 'Variasi Angka Baru • Pola Barisan Aritmetika',
    stimulus: `Di aula sekolah, baris pertama tersusun ${u1} kursi. Setiap baris di belakangnya selalu bertambah ${d} kursi lebih banyak dari baris sebelumnya.`,
    stem: `Berapakah banyak kursi pada baris ke-${n}?`,
    options: built.options,
    correct_label: built.correct_label,
    explanation: `Gunakan rumus suku ke-n: Un = a + (n - 1)b = ${u1} + (${n} - 1) × ${d} = ${u1} + ${(n - 1) * d} = ${un} kursi.`,
  };
}

function genLocalStats(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  const n = randInt(3, 5);
  const oldAvg = randInt(70, 78);
  const maxDelta = Math.max(1, Math.floor((100 - oldAvg) / (n + 1)));
  const newAvg = oldAvg + randInt(1, Math.min(3, maxDelta));
  const needed = newAvg * (n + 1) - oldAvg * n;
  const built = buildOptionsFromNumbers(needed, [needed - 4, needed - 2, Math.min(100, needed + 3), newAvg + 4]);
  return {
    subject_id: 'MTK-WAJIB',
    subject_name: 'Matematika Wajib',
    competency_name: 'Statistika & Pengolahan Data',
    variation_tag: 'Variasi Angka Baru • Pola Rata-Rata Gabungan',
    stimulus: `Rata-rata nilai ${n} ulangan harian Matematika seorang siswa adalah ${oldAvg}. Ia akan mengikuti 1 kali ulangan tambahan.`,
    stem: `Agar rata-rata keseluruhan menjadi ${newAvg}, berapakah nilai minimal yang harus diperoleh pada ulangan tambahan tersebut?`,
    options: built.options,
    correct_label: built.correct_label,
    explanation: `Total nilai saat ini = ${n} × ${oldAvg} = ${n * oldAvg}. Total target untuk ${n + 1} ulangan = ${n + 1} × ${newAvg} = ${(n + 1) * newAvg}. Nilai yang dibutuhkan = ${(n + 1) * newAvg} - ${n * oldAvg} = ${needed}.`,
  };
}

function buildTextOptions(
  correctText: string,
  distractors: string[]
): { options: RemediationOptionDTO[]; correct_label: string } {
  const items = shuffle([
    { text: correctText, ok: true },
    ...distractors.slice(0, 3).map((d) => ({ text: d, ok: false })),
  ]);
  const labels = ['A', 'B', 'C', 'D'];
  let correctLabel = 'A';
  const options: RemediationOptionDTO[] = items.map((it, idx) => {
    if (it.ok) correctLabel = labels[idx];
    return { label: labels[idx], text: it.text };
  });
  return { options, correct_label: correctLabel };
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function genLocalBinMainIdea(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  const months = pick(['empat bulan', 'enam bulan', 'satu semester', 'satu tahun']);
  const pct = pick([32, 38, 42, 45, 50]);
  const scenarios = [
    {
      stimulus: `Penerapan lubang biopori di halaman sekolah selama ${months} terakhir tidak hanya mengurangi volume sampah organik kantin hingga ${pct}%, tetapi juga mempercepat daya resap air hujan sehingga genangan di lapangan berkurang drastis.`,
      correct:
        'Penerapan lubang biopori di sekolah memberi manfaat ganda bagi pengurangan sampah organik dan daya resap air hujan.',
      distractors: [
        `Volume sampah organik di kantin sekolah selalu naik sebesar ${pct}% setiap musim hujan.`,
        `Semua lapangan sekolah di Indonesia memerlukan ${months} untuk bebas dari genangan.`,
        'Kompos dari lubang biopori menjadi satu-satunya sumber dana kebun sekolah.',
      ],
      explain:
        'Kalimat inti memaparkan dua manfaat utama lubang biopori (mengurangi sampah organik dan meningkatkan resapan air), sehingga pilihan ini paling utuh merangkum gagasan utama.',
    },
    {
      stimulus: `Survei literasi di ${pick([25, 35, 40, 50])} perpustakaan daerah mencatat kunjungan pelajar naik ${pct}% setelah pengelola menghadirkan ruang diskusi kelompok dan katalog buku digital lokal. Menariknya, peminjaman buku cetak fiksi tetap stabil sepanjang ${months} pengamatan.`,
      correct:
        'Penataan ruang kolaboratif dan layanan digital meningkatkan kunjungan pelajar tanpa mematikan minat baca buku cetak.',
      distractors: [
        'Koleksi buku digital menggantikan sepenuhnya minat pelajar terhadap buku cetak fiksi.',
        `Pelajar hanya berkunjung ke perpustakaan daerah selama ${months} menjelang ujian.`,
        'Perpustakaan daerah sebaiknya menghentikan pengadaan seluruh buku cetak fiksi.',
      ],
      explain: `Bukti teks menunjukkan kenaikan kunjungan ${pct}% berkat ruang diskusi dan katalog digital, sementara peminjaman buku cetak tetap stabil.`,
    },
    {
      stimulus: `Program armada bus listrik di koridor pendidikan mampu menekan emisi partikel halus hingga ${pct}% sekaligus menurunkan kebisingan jalan. Namun, perluasan penggunaannya dalam ${months} ke depan tetap memerlukan penambahan titik pengisian daya dan integrasi tarif antarmoda.`,
      correct:
        'Bus listrik memberi manfaat lingkungan nyata, tetapi percepatan adopsinya memerlukan infrastruktur pengisian daya dan integrasi tarif.',
      distractors: [
        'Kebisingan di kawasan sekolah hanya dapat diatasi dengan melarang seluruh kendaraan pribadi.',
        `Tarif antarmoda turun ${pct}% sejak seluruh armada bus listrik beroperasi penuh.`,
        'Infrastruktur pengisian daya tidak berpengaruh terhadap minat masyarakat memakai bus listrik.',
      ],
      explain:
        'Paragraf memaparkan manfaat lingkungan bus listrik sekaligus menegaskan syarat percepatan adopsinya pada kalimat kedua.',
    },
  ];
  const sc = pick(scenarios);
  const built = buildTextOptions(sc.correct, sc.distractors);
  return {
    subject_id: 'BIN-WAJIB',
    subject_name: 'Bahasa Indonesia',
    competency_name: 'Menentukan Gagasan Utama',
    variation_tag: 'Variasi Bacaan & Data • Pola Gagasan Utama',
    stimulus: sc.stimulus,
    stem: 'Gagasan utama paragraf tersebut adalah ...',
    options: built.options,
    correct_label: built.correct_label,
    explanation: sc.explain,
  };
}

function genLocalBinCohesion(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  const mins = pick([25, 30, 35]);
  const scenarios = [
    {
      stimulus: `Sesi belajar singkat namun rutin ${mins} menit setiap sore terbukti memperkuat daya ingat jangka panjang. Namun, banyak siswa tetap memilih sistem kebut semalam menjelang ujian karena merasa materi selesai lebih cepat.`,
      stem: "Hubungan antarkalimat yang ditandai kata 'Namun' pada teks tersebut adalah ...",
      correct:
        'Pertentangan antara kebiasaan belajar efektif dan praktik yang masih sering dipilih siswa.',
      distractors: [
        'Sebab akibat bahwa belajar rutin menyebabkan kelelahan menjelang ujian.',
        'Perincian langkah menyusun jadwal belajar semalam suntuk.',
        'Perbandingan waktu antara pelajaran matematika dan literasi.',
      ],
      explain:
        "Konjungsi antarkalimat 'Namun' menandai hubungan pertentangan antara metode belajar rutin yang efektif dan sistem kebut semalam.",
    },
    {
      stimulus:
        'Sebagian siswa kerap langsung membaca pilihan jawaban tanpa mencermati kata kunci pada stimulus bacaan. Oleh karena itu, mereka sering terjebak pada opsi pengecoh yang hanya memuat sebagian informasi teks.',
      stem: 'Hubungan antara kalimat pertama dan kalimat kedua pada paragraf tersebut adalah ...',
      correct:
        'Sebab akibat atas kurang cermatnya membaca kata kunci terhadap kekeliruan memilih jawaban.',
      distractors: [
        'Pertentangan antara membaca stimulus dan membaca pilihan jawaban.',
        'Penambahan contoh jenis soal pilihan ganda kompleks.',
        'Urutan kronologis pengerjaan soal dari nomor awal hingga akhir.',
      ],
      explain:
        "Konjungsi 'Oleh karena itu' menandai hubungan sebab (kurang cermat membaca kata kunci) dan akibat (terjebak opsi pengecoh).",
    },
    {
      stimulus: `Ringkasan visual berbentuk peta konsep memudahkan siswa memahami keterkaitan antartopik dalam waktu ${mins} menit. Sementara itu, latihan soal bertahap lebih berperan menguji ketelitian saat menerapkan rumus pada kasus nyata.`,
      stem: "Fungsi konjungsi 'Sementara itu' pada paragraf tersebut adalah menyatakan ...",
      correct:
        'Perbandingan peran yang saling melengkapi antara peta konsep dan latihan soal bertahap.',
      distractors: [
        'Syarat mutlak bahwa peta konsep harus dibuat sebelum mengikuti ujian sekolah.',
        'Pertentangan tajam bahwa latihan soal membuat peta konsep tidak berguna.',
        'Akibat langsung dari kebiasaan mencatat materi terlalu singkat.',
      ],
      explain:
        "'Sementara itu' digunakan untuk membandingkan dua metode belajar yang memiliki fokus peran berbeda.",
    },
  ];
  const sc = pick(scenarios);
  const built = buildTextOptions(sc.correct, sc.distractors);
  return {
    subject_id: 'BIN-WAJIB',
    subject_name: 'Bahasa Indonesia',
    competency_name: 'Koherensi & Hubungan Antarkalimat',
    variation_tag: 'Variasi Konteks & Konjungsi • Pola Koherensi Teks',
    stimulus: sc.stimulus,
    stem: sc.stem,
    options: built.options,
    correct_label: built.correct_label,
    explanation: sc.explain,
  };
}

function genLocalBinEffective(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  const cases = [
    {
      wrong:
        'Para siswa-siswa kelas XII diimbau agar supaya mengumpulkan berkas pendaftaran tepat waktu.',
      correct: 'Siswa kelas XII diimbau agar mengumpulkan berkas pendaftaran tepat waktu.',
      distractors: [
        'Para siswa-siswa kelas XII diimbau agar mengumpulkan berkas pendaftaran tepat waktu.',
        'Siswa kelas XII diimbau agar supaya mengumpulkan berkas pendaftaran tepat waktu.',
        'Para seluruh siswa kelas XII diimbau supaya untuk mengumpulkan berkas tepat waktu.',
      ],
      explain:
        "Bentuk 'para siswa-siswa' dan 'agar supaya' merupakan pleonasme. Kalimat efektif cukup menggunakan 'Siswa kelas XII ... agar ...'.",
    },
    {
      wrong:
        'Tim peneliti sekolah melakukan analisa terhadap resiko penggunaan gawai secara berlebihan di malam hari.',
      correct:
        'Tim peneliti sekolah melakukan analisis terhadap risiko penggunaan gawai secara berlebihan pada malam hari.',
      distractors: [
        'Tim peneliti sekolah melakukan analisa terhadap risiko penggunaan gawai secara berlebihan di malam hari.',
        'Tim peneliti sekolah melakukan analisis terhadap resiko penggunaan gawai secara berlebihan di malam hari.',
        'Tim peneliti sekolah menganalisa resiko penggunaan gawai secara berlebihan di malam hari.',
      ],
      explain:
        "Sesuai KBBI/EYD V, bentuk baku adalah 'analisis' (bukan analisa) dan 'risiko' (bukan resiko), serta preposisi waktu 'pada malam hari'.",
    },
    {
      wrong:
        'Dalam rapat komite membahas tentang jadwal simulasi try out tingkat provinsi secara mendetail.',
      correct:
        'Rapat komite membahas jadwal simulasi try out tingkat provinsi secara terperinci.',
      distractors: [
        'Di dalam rapat komite membahas tentang jadwal simulasi try out tingkat provinsi.',
        'Dalam rapat komite membicarakan mengenai jadwal simulasi try out secara mendetail.',
        'Rapat komite membahas tentang mengenai jadwal simulasi try out tingkat provinsi.',
      ],
      explain:
        "Bentuk 'Dalam ... membahas ...' menghilangkan subjek kalimat, dan kata kerja transitif 'membahas' langsung diikuti objek tanpa 'tentang'.",
    },
  ];
  const c = pick(cases);
  const built = buildTextOptions(c.correct, c.distractors);
  return {
    subject_id: 'BIN-WAJIB',
    subject_name: 'Bahasa Indonesia',
    competency_name: 'Kalimat Efektif & Kebakuan EYD',
    variation_tag: 'Variasi Kalimat & Kata Baku • Pola Kalimat Efektif',
    stimulus: `Perhatikan kalimat tidak efektif berikut: "${c.wrong}"`,
    stem: 'Perbaikan kalimat tersebut agar menjadi kalimat efektif dan baku adalah ...',
    options: built.options,
    correct_label: built.correct_label,
    explanation: c.explain,
  };
}

function genLocalBigInference(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  const mins = pick([15, 20, 25]);
  const schools = pick(['eight', 'twelve', 'fifteen']);
  const scenarios = [
    {
      stimulus: `Several high schools have introduced peer-tutoring corners in their libraries after class. Students who struggle with specific topics discuss practice problems with trained senior tutors in ${mins}-minute sessions, which simultaneously helps the tutors reinforce their own conceptual understanding.`,
      stem: 'What can be inferred from the passage about the peer-tutoring program?',
      correct: 'Both the struggling students and the senior tutors gain academic benefits.',
      distractors: [
        'The program completely replaces regular classroom instruction.',
        `Only senior students are allowed to enter the school library for ${mins} minutes.`,
        'Senior tutors are discouraged from reviewing basic concepts.',
      ],
      explain:
        'Teks menjelaskan siswa yang kesulitan mendapat pendampingan sekaligus tutor senior memperkuat pemahaman konsepnya sendiri, menunjukkan manfaat timbal balik.',
    },
    {
      stimulus: `Community rainwater harvesting tanks installed across ${schools} highland schools have cut monthly municipal water expenses by nearly half. Students also join weekly filter checks, turning the sustainability project into a hands-on environmental science lesson.`,
      stem: 'According to the passage, what additional educational value does the rainwater system provide?',
      correct:
        'Students gain practical environmental science experience by joining weekly filter checks.',
      distractors: [
        'Schools no longer teach classroom biology or chemistry.',
        'Monthly electricity costs are completely eliminated by the water tanks.',
        `Only ${schools} students may use the school water supply.`,
      ],
      explain:
        'Kalimat kedua menyatakan secara langsung bahwa partisipasi siswa memeriksa filter tiap pekan mengubah proyek ini menjadi praktik sains lingkungan.',
    },
    {
      stimulus: `While short ${mins}-second revision videos help learners recall formulas quickly before quizzes, researchers caution that relying exclusively on bite-sized clips weakens the deep reading stamina needed for long analytical texts.`,
      stem: "What is the researchers' main point regarding short revision videos?",
      correct:
        'Short clips work best as a quick supplement rather than a full replacement for sustained reading.',
      distractors: [
        'Short revision videos have zero usefulness for memorizing formulas.',
        'Analytical passages should always be under 60 seconds long.',
        'Quizzes no longer evaluate reading stamina or reasoning.',
      ],
      explain:
        'Peneliti mengakui manfaat ulasan singkat namun memperingatkan risiko ketergantungan penuh (relying exclusively), sehingga ideal sebagai pelengkap.',
    },
  ];
  const sc = pick(scenarios);
  const built = buildTextOptions(sc.correct, sc.distractors);
  return {
    subject_id: 'BIG-WAJIB',
    subject_name: 'Bahasa Inggris',
    competency_name: 'Reading Comprehension & Inference',
    variation_tag: 'Variasi Teks & Konteks • Reading Inference',
    stimulus: sc.stimulus,
    stem: sc.stem,
    options: built.options,
    correct_label: built.correct_label,
    explanation: sc.explain,
  };
}

function genLocalBigVocab(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  const mins = pick([20, 25, 30]);
  const items = [
    {
      word: 'mitigate',
      stimulus: `By dividing study sessions into focused ${mins}-minute blocks with brief breaks, learners can mitigate mental fatigue during exam week.`,
      correct: 'Reduce',
      distractors: ['Worsen', 'Ignore', 'Postpone'],
      explain:
        "Dalam konteks jeda belajar terstruktur, 'mitigate mental fatigue' berarti mengurangi atau meredakan kelelahan mental (reduce).",
    },
    {
      word: 'foster',
      stimulus:
        'Open classroom discussions on real-world case studies help teachers foster critical thinking and respectful listening among teenagers.',
      correct: 'Encourage and develop',
      distractors: ['Prohibit strictly', 'Replace suddenly', 'Measure inaccurately'],
      explain:
        "'Foster critical thinking' bermakna menumbuhkan dan mengembangkan kemampuan berpikir kritis (encourage and develop).",
    },
    {
      word: 'feasible',
      stimulus:
        'Before building the solar-powered charging bench, the robotics club checked whether the budget and materials were feasible within one semester.',
      correct: 'Practical and achievable',
      distractors: ['Impossible to finish', 'Unnecessarily expensive', 'Completely outdated'],
      explain:
        "Kata 'feasible' berarti layak dilaksanakan dan realistis dicapai sesuai sumber daya yang tersedia.",
    },
    {
      word: 'resilient',
      stimulus:
        'Coastal villages that restore mangrove belts become more resilient when facing seasonal high tides and strong winds.',
      correct: 'Able to recover and withstand pressure',
      distractors: ['Easily damaged by minor change', 'Unwilling to adapt', 'Isolated from nearby towns'],
      explain:
        "'Resilient' bermakna tangguh serta mampu bertahan dan pulih cepat dari tekanan lingkungan.",
    },
  ];
  const it = pick(items);
  const built = buildTextOptions(it.correct, it.distractors);
  return {
    subject_id: 'BIG-WAJIB',
    subject_name: 'Bahasa Inggris',
    competency_name: 'Vocabulary in Context',
    variation_tag: 'Variasi Kalimat & Kosakata • Contextual Meaning',
    stimulus: it.stimulus,
    stem: `The word '${it.word}' in the sentence is closest in meaning to ...`,
    options: built.options,
    correct_label: built.correct_label,
    explanation: it.explain,
  };
}

function genLocalBigGrammar(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  const cases = [
    {
      stimulus:
        '_____ the heavy rain flooded the main road, the debate team arrived at the auditorium on time.',
      stem: 'Choose the most appropriate connector to complete the sentence:',
      correct: 'Although',
      distractors: ['Because', 'Therefore', 'Despite'],
      explain:
        "Diikuti klausa lengkap (subjek + predikat) dengan makna pertentangan, sehingga penghubung yang tepat adalah 'Although' (bukan 'Despite' yang diikuti frasa nomina).",
    },
    {
      stimulus:
        '_____ the tight deadline, the student committee delivered an engaging science exhibition.',
      stem: 'Choose the most appropriate preposition to complete the sentence:',
      correct: 'Despite',
      distractors: ['Although', 'Whereas', 'However'],
      explain:
        "'The tight deadline' adalah frasa nomina (noun phrase), bukan klausa lengkap; penghubung pertentangan yang tepat adalah 'Despite'.",
    },
    {
      stimulus:
        'The school laboratory failed to calibrate the sensors on Monday; _____, the physics measurements had to be repeated on Wednesday.',
      stem: 'Which transition word best connects the cause and result?',
      correct: 'consequently',
      distractors: ['nevertheless', 'meanwhile', 'otherwise'],
      explain:
        "Bagian kedua adalah akibat langsung dari kegagalan kalibrasi sensor, sehingga transisi sebab-akibat yang tepat adalah 'consequently'.",
    },
    {
      stimulus:
        'You will not receive automatic feedback on the practice set _____ you click the final submit button.',
      stem: 'Choose the most accurate conjunction to complete the conditional sentence:',
      correct: 'unless',
      distractors: ['since', 'during', 'moreover'],
      explain:
        "'Unless' bermakna 'kecuali jika' (if not), tepat untuk menyatakan syarat agar umpan balik otomatis muncul.",
    },
  ];
  const c = pick(cases);
  const built = buildTextOptions(c.correct, c.distractors);
  return {
    subject_id: 'BIG-WAJIB',
    subject_name: 'Bahasa Inggris',
    competency_name: 'Grammar & Discourse Connectors',
    variation_tag: 'Variasi Struktur Kalimat • Cohesion & Grammar',
    stimulus: c.stimulus,
    stem: c.stem,
    options: built.options,
    correct_label: built.correct_label,
    explanation: c.explain,
  };
}

function genLocalFisika(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  if (Math.random() > 0.5) {
    const m = randInt(2, 8) * 2;
    const v = randInt(3, 9);
    const ek = (m / 2) * v * v;
    const built = buildOptionsFromNumbers(ek, [m * v, m * v * v, ek + m * 2, Math.max(4, ek - v * 2)], 'J');
    return {
      subject_id: 'FISIKA',
      subject_name: 'Fisika (Pilihan)',
      competency_name: 'Usaha & Energi Kinetik',
      variation_tag: 'Variasi Data & Angka • Pola Energi Kinetik',
      stimulus: `Sebuah troli praktikum bermassa ${m} kg bergerak lurus pada lintasan datar dengan kelajuan tetap ${v} m/s.`,
      stem: 'Berapakah besar energi kinetik troli tersebut?',
      options: built.options,
      correct_label: built.correct_label,
      explanation: `Gunakan rumus Ek = 1/2 × m × v² = 1/2 × ${m} × ${v}² = ${m / 2} × ${v * v} = ${ek} J.`,
    };
  }
  const m = randInt(3, 12);
  const a = randInt(2, 6);
  const f = m * a;
  const built = buildOptionsFromNumbers(f, [m + a, f + m, Math.max(2, f - a), f * 2], 'N');
  return {
    subject_id: 'FISIKA',
    subject_name: 'Fisika (Pilihan)',
    competency_name: 'Dinamika & Hukum II Newton',
    variation_tag: 'Variasi Data & Angka • Pola Hukum II Newton',
    stimulus: `Sebuah balok bermassa ${m} kg berada di atas lantai licin dan ditarik gaya mendatar sehingga mengalami percepatan ${a} m/s².`,
    stem: 'Berapakah besar resultan gaya yang bekerja pada balok tersebut?',
    options: built.options,
    correct_label: built.correct_label,
    explanation: `Berdasarkan Hukum II Newton, ΣF = m × a = ${m} kg × ${a} m/s² = ${f} N.`,
  };
}

function genLocalEkonomi(): Omit<RemediationQuestionDTO, 'id' | 'position'> {
  const price = pick([15000, 20000, 25000, 30000]);
  const varCost = price - pick([5000, 6000, 8000, 10000]);
  const qty = pick([40, 50, 60, 80]);
  let fixedCost = pick([100000, 120000, 150000]);
  let profit = (price - varCost) * qty - fixedCost;
  if (profit <= 0) {
    fixedCost = 80000;
    profit = (price - varCost) * qty - fixedCost;
  }
  const fmt = (n: number) => `Rp${n.toLocaleString('id-ID')}`;
  const built = buildTextOptions(fmt(profit), [
    fmt(price * qty),
    fmt(profit + fixedCost),
    fmt(Math.max(10000, profit - 40000)),
  ]);
  return {
    subject_id: 'EKONOMI',
    subject_name: 'Ekonomi (Pilihan)',
    competency_name: 'Biaya Produksi & Laba Usaha',
    variation_tag: 'Variasi Data & Skenario • Pola Laba Bersih',
    stimulus: `Unit kewirausahaan siswa menjual ${qty} paket minuman sehat dengan harga ${fmt(price)}/paket. Biaya bahan baku (biaya variabel) sebesar ${fmt(varCost)}/paket dan biaya sewa stan (biaya tetap) sebesar ${fmt(fixedCost)}.`,
    stem: 'Berapakah laba bersih yang diperoleh unit usaha siswa tersebut?',
    options: built.options,
    correct_label: built.correct_label,
    explanation: `TR = ${qty} × ${fmt(price)} = ${fmt(price * qty)}. TC = ${fmt(fixedCost)} + (${qty} × ${fmt(varCost)}) = ${fmt(fixedCost + varCost * qty)}. Laba bersih = TR − TC = ${fmt(profit)}.`,
  };
}

export function generateLocalRemediationSession(
  gaps: CompetencyGapDTO[],
  sourceAttemptId?: string | null,
  count = 6,
  subjectFocus: RemediationSubjectFocus = 'ALL'
): RemediationSessionDTO {
  const mathGens = shuffle([genLocalSpldv, genLocalQuadratic, genLocalArithmetic, genLocalStats]);
  const binGens = shuffle([genLocalBinMainIdea, genLocalBinCohesion, genLocalBinEffective]);
  const bigGens = shuffle([genLocalBigInference, genLocalBigVocab, genLocalBigGrammar]);
  const elecGens = shuffle([genLocalFisika, genLocalEkonomi]);

  const poolOrder: Array<() => Omit<RemediationQuestionDTO, 'id' | 'position'>> =
    subjectFocus === 'MTK'
      ? [...mathGens, ...mathGens]
      : subjectFocus === 'BIN'
      ? [...binGens, ...binGens]
      : subjectFocus === 'BIG'
      ? [...bigGens, ...bigGens]
      : subjectFocus === 'PILIHAN'
      ? [...elecGens, ...elecGens, ...elecGens]
      : [
          mathGens[0],
          binGens[0],
          bigGens[0],
          mathGens[1],
          binGens[1],
          bigGens[1],
        ];

  const questions: RemediationQuestionDTO[] = [];
  const seen = new Set<string>();
  let idx = 0;
  let guard = 0;
  while (questions.length < count && guard < count * 8) {
    guard += 1;
    const gen = poolOrder[idx % poolOrder.length];
    idx += 1;
    const built = gen();
    const sig = `${built.stimulus || ''}||${built.stem}`;
    if (seen.has(sig) && guard < count * 4) continue;
    seen.add(sig);
    questions.push({
      ...built,
      id: `rem-q-${Date.now()}-${questions.length + 1}`,
      position: questions.length + 1,
    });
  }

  const focusNames = Array.from(new Set(questions.map((q) => q.competency_name))).slice(0, 3);
  const labelPrefix =
    subjectFocus === 'MTK'
      ? 'Latihan Variasi Matematika'
      : subjectFocus === 'BIN'
      ? 'Latihan Variasi Bahasa Indonesia'
      : subjectFocus === 'BIG'
      ? 'Latihan Variasi Bahasa Inggris'
      : subjectFocus === 'PILIHAN'
      ? 'Latihan Variasi Mapel Pilihan'
      : 'Latihan Penguatan';
  const sess: RemediationSessionDTO = {
    id: `rem-local-${Date.now()}`,
    source_attempt_id: sourceAttemptId ?? null,
    title: `${labelPrefix}: ${focusNames.join(', ')}`,
    target_competencies: gaps.slice(0, 5),
    total_questions: questions.length,
    correct_count: 0,
    score: null,
    status: 'IN_PROGRESS',
    created_at: new Date().toISOString(),
    completed_at: null,
    questions,
  };

  const existing = loadLocalRemediationSessions();
  saveLocalRemediationSessions([sess, ...existing].slice(0, 20));
  return sess;
}

export function loadLocalRemediationSessions(): RemediationSessionDTO[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RemediationSessionDTO[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalRemediationSessions(items: RemediationSessionDTO[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export function submitLocalRemediationSession(
  sessionId: string,
  answers: Record<string, string>
): RemediationSessionDTO | null {
  const list = loadLocalRemediationSessions();
  const idx = list.findIndex((s) => s.id === sessionId);
  if (idx === -1) return null;
  const target = list[idx];
  let correct = 0;
  const gradedQuestions = target.questions.map((q) => {
    const chosen = (answers[q.id] || '').trim().toUpperCase();
    const isCorrect = Boolean(chosen && q.correct_label && chosen === q.correct_label.toUpperCase());
    if (isCorrect) correct += 1;
    return {
      ...q,
      student_answer: chosen || null,
      is_correct: isCorrect,
    };
  });
  const score = Math.round((correct * 10000) / Math.max(1, gradedQuestions.length)) / 100;
  const updated: RemediationSessionDTO = {
    ...target,
    correct_count: correct,
    score,
    status: 'COMPLETED',
    completed_at: new Date().toISOString(),
    questions: gradedQuestions,
  };
  list[idx] = updated;
  saveLocalRemediationSessions(list);
  return updated;
}

export function rankProgramsLocally(
  interestTags: string[],
  attemptsCount: number,
  totalQuestions: number
): RecommendedProgramDTO[] {
  const tagSet = new Set(interestTags.map((t) => t.toLowerCase()));
  const limited = attemptsCount < 3 || totalQuestions < 30;
  const scored = CURATED_STUDY_PROGRAMS.map((p) => {
    const overlap = p.interest_tags.filter((t) => tagSet.has(t.toLowerCase()));
    const reasons: string[] = [];
    if (overlap.length > 0) {
      reasons.push(`Selaras dengan minat yang kamu pilih: ${overlap.join(', ')}.`);
    } else {
      reasons.push(`Bidang ${p.field} dapat menjadi opsi eksplorasi awal lintas minat.`);
    }
    if (p.related_subjects.length > 0) {
      reasons.push(`Terhubung erat dengan penguatan ${p.related_subjects.join(', ')}.`);
    }
    return {
      score: overlap.length * 10 + (p.related_subjects.includes('Matematika Wajib') ? 2 : 1),
      dto: {
        program_id: p.id,
        code: p.code,
        name: p.name,
        field: p.field,
        description: p.description,
        typical_activities: p.typical_activities,
        related_subjects: p.related_subjects,
        match_reasons: reasons,
        limitation_note: limited
          ? `Bukti akademik masih terbatas (${attemptsCount} try out, ${totalQuestions} soal). Gunakan sebagai bahan eksplorasi awal, bukan keputusan akhir.`
          : 'Rekomendasi bersifat eksploratif berdasarkan minat dan riwayat latihanmu, bukan prediksi kelulusan.',
        source_url: p.source_url,
        source_updated_at: p.source_updated_at,
      },
    };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 4).map((s) => s.dto);
}

export function loadLocalStudyPlannerDashboard(): StudyPlannerDashboardDTO {
  let savedGoal: StudentGoalDTO = {
    exploration_mode: 'UNDECIDED',
    target_program_id: null,
    target_program_label: null,
    target_institution_name: null,
    target_year: 2027,
    target_score: 80,
    weekly_study_hours: 4,
    updated_at: null,
  };
  let savedInterest: InterestProfileDTO = {
    interest_tags: ['Pemrograman & Teknologi', 'Analisis Data & Matematika'],
    learning_style: 'LATIHAN_BERTAHAP',
    version: 1,
  };

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(LOCAL_PROFILE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { goal?: StudentGoalDTO; interest?: InterestProfileDTO };
        if (parsed.goal) savedGoal = parsed.goal;
        if (parsed.interest) savedInterest = parsed.interest;
      }
    } catch {
      // ignore
    }
  }

  const defaultGaps: CompetencyGapDTO[] = [
    {
      competency_id: 'comp-mtk-spldv',
      competency_name: 'Aljabar & Sistem Persamaan Linear',
      subject_id: 'MTK-WAJIB',
      subject_name: 'Matematika Wajib',
      score: 50,
      correct_count: 1,
      question_count: 2,
      limited_data: true,
    },
    {
      competency_id: 'comp-bin-ide',
      competency_name: 'Pemahaman Bacaan & Ide Pokok',
      subject_id: 'BIN-WAJIB',
      subject_name: 'Bahasa Indonesia',
      score: 66.67,
      correct_count: 2,
      question_count: 3,
      limited_data: false,
    },
    {
      competency_id: 'comp-big-infer',
      competency_name: 'Reading Comprehension & Inference',
      subject_id: 'BIG-WAJIB',
      subject_name: 'Bahasa Inggris',
      score: 75,
      correct_count: 3,
      question_count: 4,
      limited_data: false,
    },
  ];

  const canonicalHistory = loadLocalCanonicalResults().filter(
    (r) => r.state === 'READY' && r.score !== null
  );
  const latestRes = canonicalHistory[0] ?? null;
  const attemptsCount = Math.max(1, canonicalHistory.length);
  const totalQuestionsSeen = canonicalHistory.reduce(
    (acc, r) => acc + (r.counts?.total ?? 10),
    0
  );
  const dynamicGaps: CompetencyGapDTO[] =
    latestRes && latestRes.competency_breakdowns.length > 0
      ? [...latestRes.competency_breakdowns]
          .sort((a, b) => a.score - b.score)
          .map((c) => ({
            competency_id: c.dimension_id,
            competency_name: c.label,
            subject_id: String(c.meta?.subject_id ?? ''),
            subject_name: String(c.meta?.subject_name ?? c.label),
            score: c.score,
            correct_count: c.correct_count,
            question_count: c.question_count,
            limited_data: c.limited_data,
          }))
      : defaultGaps;

  const subjectScoreList = (latestRes?.subject_breakdowns ?? []).map((s) => ({
    subject_id: s.dimension_id,
    subject_name: s.label,
    score: s.score,
  }));
  const sortedSubjs = [...subjectScoreList].sort((a, b) => b.score - a.score);
  const strongestSubj = sortedSubjs[0] ?? {
    subject_id: 'bahasa-inggris',
    subject_name: 'Bahasa Inggris',
    score: 75,
  };
  const weakestSubj = sortedSubjs[sortedSubjs.length - 1] ?? {
    subject_id: 'matematika-wajib',
    subject_name: 'Matematika Wajib',
    score: 50,
  };
  const latestScoreVal = latestRes?.score ?? 60;
  const targetScoreVal = savedGoal.target_score ?? 80;
  const scoreGapVal = Math.round((targetScoreVal - latestScoreVal) * 10) / 10;
  const targetDisp =
    savedGoal.exploration_mode === 'TARGETED' && savedGoal.target_program_label
      ? savedGoal.target_institution_name
        ? `${savedGoal.target_program_label} — ${savedGoal.target_institution_name}`
        : savedGoal.target_program_label
      : 'Eksplorasi Jurusan';

  const strengthAlternatives = CURATED_STUDY_PROGRAMS.filter(
    (p) =>
      p.id !== savedGoal.target_program_id &&
      p.related_subjects.some(
        (rs) => rs.toLowerCase() === strongestSubj.subject_name.toLowerCase()
      )
  )
    .slice(0, 3)
    .map((p) => ({
      program_id: p.id,
      name: p.name,
      field: p.field,
      strength_badge: `Selaras kekuatan ${strongestSubj.subject_name} (${Math.round(strongestSubj.score)}%)`,
      why_it_fits: `Program studi ${p.name} banyak bertumpu pada ${strongestSubj.subject_name}, yang saat ini menjadi capaian terkuatmu pada hasil try out.`,
      source_url: p.source_url,
    }));

  const targetEvaluationInsight: TargetEvaluationInsightDTO = {
    strongest_subject: strongestSubj,
    weakest_subject: weakestSubj,
    below_target: scoreGapVal > 0,
    score_gap: scoreGapVal,
    headline:
      savedGoal.exploration_mode === 'TARGETED' && savedGoal.target_program_label && scoreGapVal > 0
        ? `Skor try out terakhirmu (${Math.round(latestScoreVal * 10) / 10}/100) masih terpaut +${scoreGapVal} poin dari target pribadi (${targetScoreVal}/100) untuk ${targetDisp}. Kekuatan terbesarmu saat ini ada di ${strongestSubj.subject_name} (${Math.round(strongestSubj.score)}%), sedangkan area penguatan utama ada di ${weakestSubj.subject_name} (${Math.round(weakestSubj.score)}%).`
        : `Kekuatan utamamu saat ini menonjol di ${strongestSubj.subject_name} (${Math.round(strongestSubj.score)}%). Capaian terakhirmu (${Math.round(latestScoreVal * 10) / 10}/100) dapat menjadi pijakan untuk mengejar ${targetDisp}.`,
    target_path_summary: `Target ${targetDisp} tetap sepenuhnya terbuka untuk diperjuangkan. Fokuskan latihan variasi soal pada ${weakestSubj.subject_name} tiap minggu lalu uji ulang pada try out berikutnya.`,
    strength_based_alternatives: strengthAlternatives,
    non_exclusion_note:
      'Rekomendasi alternatif ini membantu memperluas pilihan berdasarkan kekuatan terkuatmu saat ini — bukan berarti target utamamu tertutup. Keputusan akhir sepenuhnya milikmu.',
  };

  const sessions = loadLocalRemediationSessions();
  return {
    interest_tag_options: INTEREST_TAG_OPTIONS,
    goal: savedGoal,
    interest_profile: savedInterest,
    evidence_summary: {
      attempts_count: attemptsCount,
      total_questions_seen: totalQuestionsSeen,
      latest_attempt_id: latestRes?.attempt_id ?? 'att-pilot-sma-01',
      latest_score: latestRes?.score ?? 60,
      latest_predicate: latestRes?.predicate ?? 'Memadai',
      limited_evidence: attemptsCount < 3 || totalQuestionsSeen < 30,
      disclaimer:
        'Rekomendasi ini membantu eksplorasi belajar dan bukan diagnosis psikologis ataupun prediksi kelulusan perguruan tinggi. Pilihan tetap sepenuhnya milik siswa.',
    },
    competency_gaps: dynamicGaps,
    study_strategy_notes: [
      {
        category: 'Konsistensi & Ketelitian',
        title: 'Perkuat latihan soal bertipe konsep setara dengan variasi angka & konteks baru',
        observation:
          `Berdasarkan ${attemptsCount} sesi try out (${totalQuestionsSeen} butir soal), masih ada ruang penguatan pada topik prioritas teratas.`,
        action:
          'Kerjakan 1 sesi latihan variasi baru pada topik prioritas agar pola penyelesaian benar-benar dikuasai, bukan sekadar menghafal angka atau teks.',
      },
      {
        category: 'Manajemen Waktu',
        title: 'Jaga tempo pengerjaan dan sisakan waktu untuk meninjau ulang',
        observation:
          'Alokasi waktu yang terukur membantu menjaga fokus dari soal awal hingga akhir sesi CBT.',
        action:
          'Tandai soal yang membutuhkan hitungan panjang dengan fitur Ragu-ragu lalu kembali meninjaunya di 5 menit terakhir.',
      },
    ],
    learning_plan: dynamicGaps.slice(0, 3).map((g, idx) => ({
      step: idx + 1,
      subject_name: g.subject_name,
      competency_name: g.competency_name,
      current_score: g.score,
      task: `Kerjakan 1 sesi latihan variasi baru pada topik ${g.competency_name} minggu ini.`,
      reason: `Capaian saat ini ${Math.round(g.score)}% (${g.correct_count}/${g.question_count} soal).`,
    })),
    programs_catalog: CURATED_STUDY_PROGRAMS,
    recommended_programs: rankProgramsLocally(
      savedInterest.interest_tags,
      attemptsCount,
      totalQuestionsSeen
    ),
    target_evaluation_insight: targetEvaluationInsight,
    remediation_sessions: sessions,
  };
}

export function saveLocalStudyPlannerProfile(
  payload: StudyPlannerProfilePayload
): StudyPlannerDashboardDTO {
  const prog = CURATED_STUDY_PROGRAMS.find((p) => p.id === payload.target_program_id) ?? null;
  const goal: StudentGoalDTO = {
    exploration_mode: payload.exploration_mode,
    target_program_id: prog?.id ?? null,
    target_program_label:
      payload.exploration_mode === 'TARGETED'
        ? prog?.name ?? payload.target_program_label ?? null
        : null,
    target_institution_name:
      payload.exploration_mode === 'TARGETED' ? payload.target_institution_name ?? null : null,
    target_year: payload.target_year ?? 2027,
    target_score: payload.target_score ?? 80,
    weekly_study_hours: payload.weekly_study_hours,
    updated_at: new Date().toISOString(),
  };
  const interest: InterestProfileDTO = {
    interest_tags: payload.interest_tags.slice(0, 6),
    learning_style: payload.learning_style ?? 'LATIHAN_BERTAHAP',
    version: 2,
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify({ goal, interest }));
    } catch {
      // ignore
    }
  }
  return loadLocalStudyPlannerDashboard();
}

export function loadLocalAdminStudentAnalytics(): AdminStudentAnalyticsDTO[] {
  const dash = loadLocalStudyPlannerDashboard();
  const completed = dash.remediation_sessions.filter((s) => s.status === 'COMPLETED');
  return [
    {
      student_id: 'stu-alya-sma',
      full_name: 'Alya Pratama',
      email: 'siswa@garudacerdas.id',
      level_code: 'SMA',
      grade_name: 'Kelas 12',
      attempts_count: dash.evidence_summary.attempts_count,
      latest_attempt_id: dash.evidence_summary.latest_attempt_id,
      latest_result_id: 'res-pilot-sma-01',
      latest_score: dash.evidence_summary.latest_score,
      latest_predicate: dash.evidence_summary.latest_predicate,
      weakest_competency: dash.competency_gaps[0] ?? null,
      subject_scores: { 'MTK-WAJIB': 50, 'BIN-WAJIB': 66.67, 'BIG-WAJIB': 75 },
      competency_gaps: dash.competency_gaps,
      remediation_total: dash.remediation_sessions.length,
      remediation_completed: completed.length,
      latest_remediation_score: completed[0]?.score ?? null,
      target_program_label: dash.goal.target_program_label || 'Eksplorasi',
      mentoring_requests_count: 0,
      study_strategy_notes: dash.study_strategy_notes,
    },
    {
      student_id: 'stu-dimas-sma',
      full_name: 'Dimas Saputra',
      email: 'dimas.sma@garudacerdas.id',
      level_code: 'SMA',
      grade_name: 'Kelas 12',
      attempts_count: 1,
      latest_attempt_id: 'att-pilot-sma-01',
      latest_result_id: 'res-pilot-sma-02',
      latest_score: 76.5,
      latest_predicate: 'Baik',
      weakest_competency: {
        competency_id: 'comp-mtk-stat',
        competency_name: 'Statistika & Pengolahan Data',
        subject_id: 'MTK-WAJIB',
        subject_name: 'Matematika Wajib',
        score: 60,
        correct_count: 3,
        question_count: 5,
        limited_data: false,
      },
      subject_scores: { 'MTK-WAJIB': 70, 'BIN-WAJIB': 80, 'BIG-WAJIB': 80 },
      competency_gaps: [
        {
          competency_id: 'comp-mtk-stat',
          competency_name: 'Statistika & Pengolahan Data',
          subject_id: 'MTK-WAJIB',
          subject_name: 'Matematika Wajib',
          score: 60,
          correct_count: 3,
          question_count: 5,
          limited_data: false,
        },
      ],
      remediation_total: 2,
      remediation_completed: 2,
      latest_remediation_score: 83.33,
      target_program_label: 'Informatika / Ilmu Komputer',
      mentoring_requests_count: 1,
      study_strategy_notes: dash.study_strategy_notes,
    },
  ];
}
