export type UserRole = 'super_admin' | 'guru' | 'murid';

export type Jenjang = 'SD' | 'SMP' | 'SMA_SMK';

export type QuestionFormat = 'pg' | 'pgk_mcma' | 'pgk_kategori';

export type Difficulty = 'mudah' | 'sedang' | 'sulit';

export type CognitiveLevel = 'pemahaman' | 'aplikasi' | 'penalaran';

export type TKACategory = 'Istimewa' | 'Baik' | 'Memadai' | 'Kurang';

export type MasteryStatus = 'prioritas_remediasi' | 'perlu_penguatan' | 'dikuasai';

export interface UserAccount {
  id: string;
  name: string;
  email: string;
  password: string;
  role: UserRole;
  active: boolean;
  nisn?: string;
  jenjang?: Jenjang;
  kelas?: string;
  chosenSubjectIds?: string[];
  isDemoSeed?: boolean;
  createdAt: string;
}

export interface SubjectTopic {
  id: string;
  name: string;
  subtopics: string[];
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  jenjang: Jenjang[];
  category: 'wajib' | 'pilihan';
  description: string;
  topics: SubjectTopic[];
}

export interface QuestionOption {
  key: string;
  text: string;
  imageUrl?: string;
}

export interface CategoryStatement {
  id: string;
  text: string;
  isTrue: boolean;
}

export interface Question {
  id: string;
  jenjang: Jenjang;
  subjectId: string;
  topic: string;
  subtopic: string;
  format: QuestionFormat;
  difficulty: Difficulty;
  cognitiveLevel: CognitiveLevel;
  stimulus?: string;
  imageUrl?: string;
  imageCaption?: string;
  stem: string;
  options?: QuestionOption[];
  correctKey?: string;
  correctKeys?: string[];
  statements?: CategoryStatement[];
  explanation: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdaptiveBucketSummary {
  subtopic: string;
  subjectName: string;
  previousMastery: number;
  allocatedCount: number;
  reason: string;
}

export interface AdaptiveAllocationSummary {
  generatedAt: string;
  sourceAttemptId?: string;
  totalQuestions: number;
  remediationSharePct: number;
  buckets: AdaptiveBucketSummary[];
}

export interface ExamPackage {
  id: string;
  title: string;
  description: string;
  jenjang: Jenjang;
  subjectIds: string[];
  durationMinutes: number;
  questionIds: string[];
  status: 'published' | 'draft';
  isAdaptive?: boolean;
  targetUserId?: string;
  adaptiveSummary?: AdaptiveAllocationSummary;
  createdBy: string;
  createdAt: string;
}

export interface UserAnswer {
  questionId: string;
  selectedKey?: string;
  selectedKeys?: string[];
  categoryAnswers?: Record<string, boolean>;
  flagged: boolean;
  timeSpentSeconds: number;
}

export interface QuestionEvaluation {
  questionId: string;
  subjectId: string;
  topic: string;
  subtopic: string;
  format: QuestionFormat;
  difficulty: Difficulty;
  cognitiveLevel: CognitiveLevel;
  scoreRatio: number; // 0..1 (supports partial credit on PGK Kategori / MCMA)
  isFullyCorrect: boolean;
  isAnswered: boolean;
  timeSpentSeconds: number;
}

export interface AttemptEvaluation {
  totalQuestions: number;
  answeredCount: number;
  fullyCorrectCount: number;
  rawScorePct: number; // 0..100
  weightedScorePct: number; // 0..100 considering difficulty & cognitive weight
  tkaCategory: TKACategory;
  questionResults: QuestionEvaluation[];
}

export interface AttemptRecord {
  id: string;
  userId: string;
  examId: string;
  examTitle: string;
  jenjang: Jenjang;
  isAdaptive: boolean;
  startedAt: string;
  submittedAt: string;
  durationUsedSeconds: number;
  questionIds: string[];
  answers: Record<string, UserAnswer>;
  evaluation: AttemptEvaluation;
}

export interface SubtopicDiagnostic {
  subjectId: string;
  subjectName: string;
  topic: string;
  subtopic: string;
  totalQuestions: number;
  accuracyPct: number;
  masteryIndex: number;
  avgTimeSeconds: number;
  status: MasteryStatus;
  recommendedExtraQuestions: number;
}

export interface SubjectDiagnostic {
  subjectId: string;
  subjectName: string;
  category: 'wajib' | 'pilihan';
  totalQuestions: number;
  accuracyPct: number;
  masteryIndex: number;
  tkaCategory: TKACategory;
}

export interface CognitiveDiagnostic {
  level: CognitiveLevel;
  label: string;
  totalQuestions: number;
  accuracyPct: number;
}

export interface FormatDiagnostic {
  format: QuestionFormat;
  label: string;
  totalQuestions: number;
  accuracyPct: number;
}

export interface ProgressionDelta {
  previousAttemptTitle: string;
  latestAttemptTitle: string;
  previousScore: number;
  latestScore: number;
  delta: number;
  improvedSubtopics: { subtopic: string; before: number; after: number }[];
}

export interface StudentAIProfile {
  userId: string;
  generatedAt: string;
  totalAttempts: number;
  totalQuestionsAnswered: number;
  overallScore: number;
  tkaCategory: TKACategory;
  subjectBreakdown: SubjectDiagnostic[];
  subtopicDiagnostics: SubtopicDiagnostic[];
  cognitiveBreakdown: CognitiveDiagnostic[];
  formatBreakdown: FormatDiagnostic[];
  weakestSubtopics: SubtopicDiagnostic[];
  strongestSubtopics: SubtopicDiagnostic[];
  narrativeSummary: string;
  actionPlan: string[];
  progressionDelta?: ProgressionDelta;
}

export interface ActiveExamDraft {
  examId: string;
  userId: string;
  startedAt: string;
  remainingSeconds: number;
  currentIndex: number;
  answers: Record<string, UserAnswer>;
}

export interface ClassroomRecord {
  id: string;
  name: string;
  jenjang: Jenjang;
  schoolName: string;
  teacherId?: string;
  capacity: number;
  active: boolean;
  createdAt: string;
}

export interface VoucherRecord {
  id: string;
  code: string;
  voucherType: 'gratis' | 'sekolah' | 'beasiswa';
  jenjang?: Jenjang;
  discountPct: number;
  maxUses: number;
  usedCount: number;
  active: boolean;
  createdAt: string;
}

export interface TKAStoreData {
  version: number;
  users: UserAccount[];
  subjects: Subject[];
  questions: Question[];
  exams: ExamPackage[];
  attempts: AttemptRecord[];
  classrooms?: ClassroomRecord[];
  vouchers?: VoucherRecord[];
}
