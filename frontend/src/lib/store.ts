import subjectsSeed from '@/data/subjects.json';
import questionsSeed from '@/data/questions.json';
import accountsExamsSeed from '@/data/seed-accounts-exams.json';
import { evaluateAttempt } from '@/lib/ai-engine';
import type {
  ActiveExamDraft,
  AttemptRecord,
  ClassroomRecord,
  ExamPackage,
  Jenjang,
  Question,
  Subject,
  TKAStoreData,
  UserAccount,
  UserAnswer,
  UserRole,
  VoucherRecord,
} from '@/types/tka';

export const STORE_KEY = 'tka_mockup_store_v1';
export const SESSION_KEY = 'tka_mockup_session_v1';
export const DRAFT_KEY_PREFIX = 'tka_mockup_draft_v1_';
export const STORE_VERSION = 2;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getBrowserStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export const DEFAULT_CLASSROOMS: ClassroomRecord[] = [
  {
    id: 'cls-sma-ipa1',
    name: 'XII IPA 1',
    jenjang: 'SMA_SMK',
    schoolName: 'SMA Garuda Nusantara',
    teacherId: 'user-guru-1',
    capacity: 32,
    active: true,
    createdAt: '2026-09-18T08:00:00Z',
  },
  {
    id: 'cls-sma-ips2',
    name: 'XII IPS 2',
    jenjang: 'SMA_SMK',
    schoolName: 'SMA Garuda Nusantara',
    teacherId: 'user-guru-1',
    capacity: 32,
    active: true,
    createdAt: '2026-09-18T08:15:00Z',
  },
  {
    id: 'cls-smp-9a',
    name: 'IX-A',
    jenjang: 'SMP',
    schoolName: 'SMP Garuda Cerdas',
    teacherId: 'user-guru-1',
    capacity: 30,
    active: true,
    createdAt: '2026-09-19T08:00:00Z',
  },
  {
    id: 'cls-sd-6a',
    name: 'VI-A',
    jenjang: 'SD',
    schoolName: 'SD Garuda Cerdas',
    teacherId: 'user-guru-1',
    capacity: 28,
    active: true,
    createdAt: '2026-09-19T08:15:00Z',
  },
];

export const DEFAULT_VOUCHERS: VoucherRecord[] = [
  {
    id: 'vch-pilot-2027',
    code: 'PILOTGARUDA',
    voucherType: 'gratis',
    discountPct: 100,
    maxUses: 500,
    usedCount: 42,
    active: true,
    createdAt: '2026-10-01T08:00:00Z',
  },
  {
    id: 'vch-sekolah-sma',
    code: 'SEKOLAH12K',
    voucherType: 'sekolah',
    jenjang: 'SMA_SMK',
    discountPct: 52,
    maxUses: 200,
    usedCount: 65,
    active: true,
    createdAt: '2026-10-02T08:00:00Z',
  },
  {
    id: 'vch-beasiswa-smp',
    code: 'BEASISWA2027',
    voucherType: 'beasiswa',
    jenjang: 'SMP',
    discountPct: 100,
    maxUses: 100,
    usedCount: 18,
    active: true,
    createdAt: '2026-10-03T08:00:00Z',
  },
];

export function createInitialSeedStore(): TKAStoreData {
  const subjects = subjectsSeed as Subject[];
  const questions = questionsSeed as Question[];
  const users = accountsExamsSeed.users as UserAccount[];
  const exams = accountsExamsSeed.exams as ExamPackage[];

  // Build demo attempt dynamically via evaluateAttempt so metrics are 100% real engine outputs
  const bp = accountsExamsSeed.demoAttemptBlueprint;
  const demoExam = exams.find((e) => e.id === bp.examId);
  const attempts: AttemptRecord[] = [];

  if (demoExam) {
    const qMap = new Map(questions.map((q) => [q.id, q]));
    const examQuestions = demoExam.questionIds
      .map((id) => qMap.get(id))
      .filter((q): q is Question => Boolean(q));
    const answers = bp.answers as unknown as Record<string, UserAnswer>;
    const evaluation = evaluateAttempt(examQuestions, answers);

    attempts.push({
      id: bp.id,
      userId: bp.userId,
      examId: demoExam.id,
      examTitle: demoExam.title,
      jenjang: demoExam.jenjang,
      isAdaptive: false,
      startedAt: bp.startedAt,
      submittedAt: bp.submittedAt,
      durationUsedSeconds: bp.durationUsedSeconds,
      questionIds: demoExam.questionIds,
      answers,
      evaluation,
    });
  }

  return {
    version: STORE_VERSION,
    users: structuredClone(users),
    subjects: structuredClone(subjects),
    questions: structuredClone(questions),
    exams: structuredClone(exams),
    attempts,
    classrooms: structuredClone(DEFAULT_CLASSROOMS),
    vouchers: structuredClone(DEFAULT_VOUCHERS),
  };
}

export function loadStore(storage?: StorageLike | null): TKAStoreData {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) {
    return createInitialSeedStore();
  }
  try {
    const raw = target.getItem(STORE_KEY);
    if (!raw) {
      const seed = createInitialSeedStore();
      target.setItem(STORE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as TKAStoreData;
    if (!parsed || parsed.version !== STORE_VERSION || !Array.isArray(parsed.questions)) {
      const seed = createInitialSeedStore();
      target.setItem(STORE_KEY, JSON.stringify(seed));
      return seed;
    }
    return {
      ...parsed,
      classrooms: Array.isArray(parsed.classrooms)
        ? parsed.classrooms
        : structuredClone(DEFAULT_CLASSROOMS),
      vouchers: Array.isArray(parsed.vouchers)
        ? parsed.vouchers
        : structuredClone(DEFAULT_VOUCHERS),
    };
  } catch {
    const seed = createInitialSeedStore();
    return seed;
  }
}

export function saveStore(data: TKAStoreData, storage?: StorageLike | null): void {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) return;
  target.setItem(STORE_KEY, JSON.stringify(data));
}

export function resetStore(storage?: StorageLike | null): TKAStoreData {
  const target = storage === undefined ? getBrowserStorage() : storage;
  const seed = createInitialSeedStore();
  if (target) {
    target.setItem(STORE_KEY, JSON.stringify(seed));
  }
  return seed;
}

export function loadSessionUserId(storage?: StorageLike | null): string | null {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) return null;
  return target.getItem(SESSION_KEY);
}

export function saveSessionUserId(userId: string | null, storage?: StorageLike | null): void {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) return;
  if (!userId) target.removeItem(SESSION_KEY);
  else target.setItem(SESSION_KEY, userId);
}

export function authenticateUser(
  store: TKAStoreData,
  email: string,
  password: string
): { ok: true; user: UserAccount } | { ok: false; error: string } {
  const normalized = email.trim().toLowerCase();
  const user = store.users.find((u) => u.email.toLowerCase() === normalized);
  if (!user) {
    return { ok: false, error: 'Email belum terdaftar di sistem.' };
  }
  if (!user.active) {
    return { ok: false, error: 'Akun ini sedang dinonaktifkan oleh Super Admin.' };
  }
  if (user.password !== password) {
    return { ok: false, error: 'Kata sandi tidak sesuai.' };
  }
  return { ok: true, user };
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  role?: UserRole;
  nisn?: string;
  jenjang?: Jenjang;
  kelas?: string;
  chosenSubjectIds?: string[];
}

export function registerUser(
  store: TKAStoreData,
  payload: RegisterPayload
): { ok: true; user: UserAccount; nextStore: TKAStoreData } | { ok: false; error: string } {
  const name = payload.name.trim();
  const email = payload.email.trim().toLowerCase();
  if (name.length < 2) {
    return { ok: false, error: 'Nama lengkap minimal 2 karakter.' };
  }
  if (!email.includes('@') || !email.includes('.')) {
    return { ok: false, error: 'Format email tidak valid.' };
  }
  if (payload.password.length < 6) {
    return { ok: false, error: 'Kata sandi minimal 6 karakter.' };
  }
  if (store.users.some((u) => u.email.toLowerCase() === email)) {
    return { ok: false, error: 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.' };
  }

  const newUser: UserAccount = {
    id: `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    email,
    password: payload.password,
    role: payload.role ?? 'murid',
    active: true,
    nisn: payload.nisn?.trim() || undefined,
    jenjang: payload.role && payload.role !== 'murid' ? undefined : payload.jenjang ?? 'SMA_SMK',
    kelas: payload.kelas?.trim() || undefined,
    chosenSubjectIds: payload.chosenSubjectIds ?? [],
    createdAt: new Date().toISOString(),
  };

  return {
    ok: true,
    user: newUser,
    nextStore: {
      ...store,
      users: [newUser, ...store.users],
    },
  };
}

export function upsertQuestion(store: TKAStoreData, question: Question): TKAStoreData {
  const exists = store.questions.some((q) => q.id === question.id);
  const questions = exists
    ? store.questions.map((q) => (q.id === question.id ? question : q))
    : [question, ...store.questions];
  return { ...store, questions };
}

export function deleteQuestion(store: TKAStoreData, questionId: string): TKAStoreData {
  return {
    ...store,
    questions: store.questions.filter((q) => q.id !== questionId),
    exams: store.exams.map((exam) => ({
      ...exam,
      questionIds: exam.questionIds.filter((id) => id !== questionId),
    })),
  };
}

export function importQuestionsFromJson(
  store: TKAStoreData,
  jsonText: string,
  createdBy: string
): { ok: true; addedCount: number; nextStore: TKAStoreData } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(jsonText);
    const items = Array.isArray(parsed) ? parsed : [parsed];
    if (items.length === 0) {
      return { ok: false, error: 'File JSON tidak berisi data soal.' };
    }

    const now = new Date().toISOString();
    const validQuestions: Question[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (!item || typeof item.stem !== 'string' || typeof item.subjectId !== 'string') {
        return {
          ok: false,
          error: `Baris soal ke-${i + 1} tidak valid: wajib memiliki field "subjectId" dan "stem".`,
        };
      }
      const q: Question = {
        id:
          typeof item.id === 'string' && item.id.trim()
            ? item.id.trim()
            : `q-imp-${Date.now().toString(36)}-${i}`,
        jenjang: item.jenjang ?? 'SMA_SMK',
        subjectId: item.subjectId,
        topic: item.topic || 'Umum',
        subtopic: item.subtopic || 'Umum',
        format: item.format ?? 'pg',
        difficulty: item.difficulty ?? 'sedang',
        cognitiveLevel: item.cognitiveLevel ?? 'aplikasi',
        stimulus: item.stimulus,
        imageUrl: typeof item.imageUrl === 'string' && item.imageUrl.trim() ? item.imageUrl.trim() : undefined,
        imageCaption: typeof item.imageCaption === 'string' && item.imageCaption.trim() ? item.imageCaption.trim() : undefined,
        stem: item.stem,
        options: item.options,
        correctKey: item.correctKey,
        correctKeys: item.correctKeys,
        statements: item.statements,
        explanation: item.explanation || 'Pembahasan belum diisi.',
        createdBy: item.createdBy || createdBy,
        createdAt: item.createdAt || now,
        updatedAt: now,
      };
      validQuestions.push(q);
    }

    const existingIds = new Set(store.questions.map((q) => q.id));
    const merged = [...store.questions];
    let addedCount = 0;
    for (const q of validQuestions) {
      if (existingIds.has(q.id)) {
        const idx = merged.findIndex((item) => item.id === q.id);
        merged[idx] = q;
      } else {
        merged.unshift(q);
        addedCount += 1;
      }
    }

    return {
      ok: true,
      addedCount: addedCount || validQuestions.length,
      nextStore: { ...store, questions: merged },
    };
  } catch {
    return { ok: false, error: 'Format JSON tidak valid. Pastikan sintaks kurung dan tanda kutip benar.' };
  }
}

export function upsertExam(store: TKAStoreData, exam: ExamPackage): TKAStoreData {
  const exists = store.exams.some((e) => e.id === exam.id);
  const exams = exists
    ? store.exams.map((e) => (e.id === exam.id ? exam : e))
    : [exam, ...store.exams];
  return { ...store, exams };
}

export function deleteExam(store: TKAStoreData, examId: string): TKAStoreData {
  return {
    ...store,
    exams: store.exams.filter((e) => e.id !== examId),
  };
}

export function submitExamAttempt(
  store: TKAStoreData,
  params: {
    userId: string;
    exam: ExamPackage;
    answers: Record<string, UserAnswer>;
    startedAt: string;
    durationUsedSeconds: number;
  }
): { attempt: AttemptRecord; nextStore: TKAStoreData } {
  const qMap = new Map(store.questions.map((q) => [q.id, q]));
  const examQuestions = params.exam.questionIds
    .map((id) => qMap.get(id))
    .filter((q): q is Question => Boolean(q));

  const evaluation = evaluateAttempt(examQuestions, params.answers);

  const attempt: AttemptRecord = {
    id: `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    userId: params.userId,
    examId: params.exam.id,
    examTitle: params.exam.title,
    jenjang: params.exam.jenjang,
    isAdaptive: Boolean(params.exam.isAdaptive),
    startedAt: params.startedAt,
    submittedAt: new Date().toISOString(),
    durationUsedSeconds: params.durationUsedSeconds,
    questionIds: examQuestions.map((q) => q.id),
    answers: params.answers,
    evaluation,
  };

  return {
    attempt,
    nextStore: {
      ...store,
      attempts: [attempt, ...store.attempts],
    },
  };
}

export function updateUserAccount(
  store: TKAStoreData,
  userId: string,
  patch: Partial<Pick<UserAccount, 'name' | 'role' | 'active' | 'jenjang' | 'kelas' | 'chosenSubjectIds'>>
): TKAStoreData {
  return {
    ...store,
    users: store.users.map((u) => (u.id === userId ? { ...u, ...patch } : u)),
  };
}

export function upsertClassroom(store: TKAStoreData, classroom: ClassroomRecord): TKAStoreData {
  const list = store.classrooms ?? [];
  const exists = list.some((c) => c.id === classroom.id);
  const classrooms = exists
    ? list.map((c) => (c.id === classroom.id ? classroom : c))
    : [classroom, ...list];
  return { ...store, classrooms };
}

export function deleteClassroom(store: TKAStoreData, classroomId: string): TKAStoreData {
  return {
    ...store,
    classrooms: (store.classrooms ?? []).filter((c) => c.id !== classroomId),
  };
}

export function upsertSubject(store: TKAStoreData, subject: Subject): TKAStoreData {
  const exists = store.subjects.some((s) => s.id === subject.id);
  const subjects = exists
    ? store.subjects.map((s) => (s.id === subject.id ? subject : s))
    : [...store.subjects, subject];
  return { ...store, subjects };
}

export function upsertVoucher(store: TKAStoreData, voucher: VoucherRecord): TKAStoreData {
  const list = store.vouchers ?? [];
  const exists = list.some((v) => v.id === voucher.id);
  const vouchers = exists
    ? list.map((v) => (v.id === voucher.id ? voucher : v))
    : [voucher, ...list];
  return { ...store, vouchers };
}

export function deleteVoucher(store: TKAStoreData, voucherId: string): TKAStoreData {
  return {
    ...store,
    vouchers: (store.vouchers ?? []).filter((v) => v.id !== voucherId),
  };
}

export function saveExamDraft(draft: ActiveExamDraft, storage?: StorageLike | null): void {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) return;
  target.setItem(`${DRAFT_KEY_PREFIX}${draft.userId}_${draft.examId}`, JSON.stringify(draft));
}

export function loadExamDraft(
  userId: string,
  examId: string,
  storage?: StorageLike | null
): ActiveExamDraft | null {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) return null;
  try {
    const raw = target.getItem(`${DRAFT_KEY_PREFIX}${userId}_${examId}`);
    return raw ? (JSON.parse(raw) as ActiveExamDraft) : null;
  } catch {
    return null;
  }
}

export function clearExamDraft(
  userId: string,
  examId: string,
  storage?: StorageLike | null
): void {
  const target = storage === undefined ? getBrowserStorage() : storage;
  if (!target) return;
  target.removeItem(`${DRAFT_KEY_PREFIX}${userId}_${examId}`);
}
