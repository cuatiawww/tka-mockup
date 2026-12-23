import { describe, expect, it } from 'vitest';
import {
  authenticateUser,
  clearExamDraft,
  importQuestionsFromJson,
  loadExamDraft,
  loadStore,
  registerUser,
  resetStore,
  saveExamDraft,
  saveStore,
  submitExamAttempt,
  upsertExam,
  upsertQuestion,
  type StorageLike,
} from '@/lib/store';
import type { ExamPackage, Question } from '@/types/tka';

function createMemoryStorage(): StorageLike {
  const data = new Map<string, string>();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
}

describe('JSON + localStorage Store End-to-End Flows', () => {
  it('hydrates seed data, persists updates, and resets cleanly', () => {
    const storage = createMemoryStorage();
    const initial = loadStore(storage);
    expect(initial.questions.length).toBeGreaterThanOrEqual(25);
    expect(initial.exams.length).toBeGreaterThanOrEqual(4);
    expect(initial.users.some((u) => u.role === 'super_admin')).toBe(true);
    expect(initial.users.some((u) => u.role === 'guru')).toBe(true);
    expect(initial.users.some((u) => u.role === 'murid')).toBe(true);

    const reg = registerUser(initial, {
      name: 'Rafi Akbar',
      email: 'rafi@sekolah.id',
      password: 'password123',
      jenjang: 'SMA_SMK',
      kelas: 'XII IPA 3',
      chosenSubjectIds: ['fisika'],
    });
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;

    saveStore(reg.nextStore, storage);
    const reloaded = loadStore(storage);
    expect(reloaded.users.some((u) => u.email === 'rafi@sekolah.id')).toBe(true);

    // Duplicate email rejected
    const dup = registerUser(reloaded, {
      name: 'Rafi Duplicate',
      email: 'rafi@sekolah.id',
      password: 'password123',
    });
    expect(dup.ok).toBe(false);

    // Authenticate works
    const authOk = authenticateUser(reloaded, 'rafi@sekolah.id', 'password123');
    expect(authOk.ok).toBe(true);

    const authBad = authenticateUser(reloaded, 'rafi@sekolah.id', 'wrongpass');
    expect(authBad.ok).toBe(false);

    // Reset restores seed
    const afterReset = resetStore(storage);
    expect(afterReset.users.some((u) => u.email === 'rafi@sekolah.id')).toBe(false);
  });

  it('connects CMS authoring (Bank Soal + JSON Import + Paket Ujian) straight to LMS submission', () => {
    const storage = createMemoryStorage();
    let store = loadStore(storage);

    // 1. Guru adds a custom question
    const customQ: Question = {
      id: 'q-custom-1',
      jenjang: 'SMA_SMK',
      subjectId: 'matematika-wajib',
      topic: 'Aljabar dan Fungsi',
      subtopic: 'Sistem Persamaan Linear',
      format: 'pg',
      difficulty: 'mudah',
      cognitiveLevel: 'pemahaman',
      stem: 'Jika 2x + 4 = 12, maka nilai x adalah...',
      options: [
        { key: 'A', text: '3' },
        { key: 'B', text: '4' },
        { key: 'C', text: '5' },
        { key: 'D', text: '6' },
      ],
      correctKey: 'B',
      explanation: '2x = 8 sehingga x = 4.',
      createdBy: 'user-guru-1',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    store = upsertQuestion(store, customQ);

    // 2. Guru imports 1 extra question via JSON
    const imp = importQuestionsFromJson(
      store,
      JSON.stringify([
        {
          id: 'q-json-imp-1',
          jenjang: 'SMA_SMK',
          subjectId: 'bahasa-indonesia',
          topic: 'Pemahaman Teks Informasi',
          subtopic: 'Gagasan Utama & Ringkasan',
          format: 'pg',
          stem: 'Kalimat baku manakah yang tepat?',
          options: [
            { key: 'A', text: 'Siswa mengikuti ujian tepat waktu.' },
            { key: 'B', text: 'Para siswa-siswa mengikuti ujian.' },
          ],
          correctKey: 'A',
          explanation: 'Pilihan A efektif dan bebas pleonasme.',
        },
      ]),
      'user-guru-1'
    );
    expect(imp.ok).toBe(true);
    if (!imp.ok) return;
    store = imp.nextStore;

    // 3. Guru publishes a new exam containing both questions
    const customExam: ExamPackage = {
      id: 'exam-custom-demo',
      title: 'Tryout Khusus Stakeholder',
      description: 'Uji alur CMS ke LMS.',
      jenjang: 'SMA_SMK',
      subjectIds: ['matematika-wajib', 'bahasa-indonesia'],
      durationMinutes: 10,
      questionIds: ['q-custom-1', 'q-json-imp-1'],
      status: 'published',
      createdBy: 'user-guru-1',
      createdAt: new Date().toISOString(),
    };
    store = upsertExam(store, customExam);

    // 4. Student saves a draft, reloads it, and submits
    saveExamDraft(
      {
        examId: customExam.id,
        userId: 'user-siswa-2',
        startedAt: new Date().toISOString(),
        remainingSeconds: 500,
        currentIndex: 1,
        answers: {
          'q-custom-1': { questionId: 'q-custom-1', selectedKey: 'B', flagged: false, timeSpentSeconds: 20 },
        },
      },
      storage
    );
    const draft = loadExamDraft('user-siswa-2', customExam.id, storage);
    expect(draft?.currentIndex).toBe(1);

    const { attempt, nextStore } = submitExamAttempt(store, {
      userId: 'user-siswa-2',
      exam: customExam,
      startedAt: new Date(Date.now() - 60_000).toISOString(),
      durationUsedSeconds: 60,
      answers: {
        'q-custom-1': { questionId: 'q-custom-1', selectedKey: 'B', flagged: false, timeSpentSeconds: 25 },
        'q-json-imp-1': { questionId: 'q-json-imp-1', selectedKey: 'B', flagged: false, timeSpentSeconds: 35 },
      },
    });
    clearExamDraft('user-siswa-2', customExam.id, storage);
    expect(loadExamDraft('user-siswa-2', customExam.id, storage)).toBeNull();
    expect(attempt.evaluation.fullyCorrectCount).toBe(1);
    expect(attempt.evaluation.totalQuestions).toBe(2);
    expect(nextStore.attempts[0].id).toBe(attempt.id);
  });

  it('persists image-based questions and image-only answer options across JSON save/import', () => {
    const storage = createMemoryStorage();
    let store = loadStore(storage);

    // Seed already includes image question & image-option question
    const trigQ = store.questions.find((q) => q.id === 'q-mtk-trig-1');
    const graphOptQ = store.questions.find((q) => q.id === 'q-mtk-fk-img');
    expect(trigQ?.imageUrl).toBe('/images/tka/segitiga-trig.svg');
    expect(graphOptQ?.options?.every((o) => Boolean(o.imageUrl))).toBe(true);

    // Import a new image-only option question via JSON
    const imp = importQuestionsFromJson(
      store,
      JSON.stringify([
        {
          id: 'q-img-upload-test',
          jenjang: 'SMA_SMK',
          subjectId: 'matematika-wajib',
          topic: 'Geometri dan Pengukuran',
          subtopic: 'Trigonometri Terapan',
          format: 'pg',
          imageUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB',
          imageCaption: 'Diagram uji coba',
          stem: 'Pilih gambar yang sesuai dengan persamaan.',
          options: [
            { key: 'A', text: '', imageUrl: 'data:image/png;base64,AAA' },
            { key: 'B', text: '', imageUrl: 'data:image/png;base64,BBB' },
          ],
          correctKey: 'A',
          explanation: 'Opsi A menampilkan kurva yang benar.',
        },
      ]),
      'user-guru-1'
    );
    expect(imp.ok).toBe(true);
    if (!imp.ok) return;

    store = imp.nextStore;
    saveStore(store, storage);

    const reloaded = loadStore(storage);
    const savedImgQ = reloaded.questions.find((q) => q.id === 'q-img-upload-test');
    expect(savedImgQ?.imageUrl).toContain('data:image/png');
    expect(savedImgQ?.imageCaption).toBe('Diagram uji coba');
    expect(savedImgQ?.options?.[0].imageUrl).toBe('data:image/png;base64,AAA');
  });
});
