import { describe, expect, it } from 'vitest';
import {
  buildStudentAIProfile,
  classifyTKACategory,
  evaluateAttempt,
  generateAdaptiveExamPackage,
  gradeQuestion,
} from '@/lib/ai-engine';
import { createInitialSeedStore, submitExamAttempt } from '@/lib/store';
import type { Question, UserAnswer } from '@/types/tka';

describe('AI Diagnostic & Adaptive Engine', () => {
  it('grades Pilihan Ganda Tunggal (pg), PGK Multi-Jawaban (pgk_mcma), and PGK Kategori accurately', () => {
    const store = createInitialSeedStore();
    const pgQ = store.questions.find((q) => q.format === 'pg') as Question;
    const mcmaQ = store.questions.find((q) => q.format === 'pgk_mcma') as Question;
    const katQ = store.questions.find((q) => q.format === 'pgk_kategori') as Question;

    // PG exact match
    const pgRight = gradeQuestion(pgQ, {
      questionId: pgQ.id,
      selectedKey: pgQ.correctKey,
      flagged: false,
      timeSpentSeconds: 45,
    });
    expect(pgRight.scoreRatio).toBe(1);
    expect(pgRight.isFullyCorrect).toBe(true);

    const pgWrong = gradeQuestion(pgQ, {
      questionId: pgQ.id,
      selectedKey: pgQ.correctKey === 'A' ? 'B' : 'A',
      flagged: false,
      timeSpentSeconds: 30,
    });
    expect(pgWrong.scoreRatio).toBe(0);
    expect(pgWrong.isFullyCorrect).toBe(false);

    // PGK MCMA partial vs full
    const mcmaPartial = gradeQuestion(mcmaQ, {
      questionId: mcmaQ.id,
      selectedKeys: [mcmaQ.correctKeys![0]],
      flagged: false,
      timeSpentSeconds: 90,
    });
    expect(mcmaPartial.scoreRatio).toBeGreaterThan(0);
    expect(mcmaPartial.scoreRatio).toBeLessThan(1);
    expect(mcmaPartial.isFullyCorrect).toBe(false);

    const mcmaFull = gradeQuestion(mcmaQ, {
      questionId: mcmaQ.id,
      selectedKeys: mcmaQ.correctKeys,
      flagged: false,
      timeSpentSeconds: 90,
    });
    expect(mcmaFull.scoreRatio).toBe(1);
    expect(mcmaFull.isFullyCorrect).toBe(true);

    // PGK Kategori partial match (2 out of 3 statements right)
    const katMap: Record<string, boolean> = {};
    katQ.statements!.forEach((st, idx) => {
      katMap[st.id] = idx === 0 ? !st.isTrue : st.isTrue;
    });
    const katPartial = gradeQuestion(katQ, {
      questionId: katQ.id,
      categoryAnswers: katMap,
      flagged: false,
      timeSpentSeconds: 80,
    });
    expect(katPartial.scoreRatio).toBeCloseTo(2 / 3, 2);
    expect(katPartial.isFullyCorrect).toBe(false);
  });

  it('classifies Kemendikdasmen TKA categories properly', () => {
    expect(classifyTKACategory(90)).toBe('Istimewa');
    expect(classifyTKACategory(75)).toBe('Baik');
    expect(classifyTKACategory(60)).toBe('Memadai');
    expect(classifyTKACategory(40)).toBe('Kurang');
  });

  it('profiles demo student weaknesses and ranks weakest subtopics first', () => {
    const store = createInitialSeedStore();
    const profile = buildStudentAIProfile('user-siswa-1', store.attempts, store.subjects);
    expect(profile).not.toBeNull();
    expect(profile!.totalAttempts).toBe(1);
    expect(profile!.weakestSubtopics.length).toBeGreaterThan(0);

    // Weakest subtopics should include Trigonometri Terapan, Kaidah Pencacahan & Peluang, Inference & Author Tone
    const weakNames = profile!.weakestSubtopics.map((w) => w.subtopic);
    expect(weakNames).toContain('Trigonometri Terapan');
    expect(weakNames).toContain('Kaidah Pencacahan & Peluang');
    // Sorted ascending by masteryIndex
    for (let i = 1; i < profile!.subtopicDiagnostics.length; i += 1) {
      expect(profile!.subtopicDiagnostics[i].masteryIndex).toBeGreaterThanOrEqual(
        profile!.subtopicDiagnostics[i - 1].masteryIndex
      );
    }
    // No em dash in generated copy (R-02)
    expect(profile!.narrativeSummary).not.toContain('—');
  });

  it('generates adaptive exam allocating >= 60% questions to weak subtopics and tracks improvement after drill', () => {
    const store = createInitialSeedStore();
    const student = store.users.find((u) => u.id === 'user-siswa-1')!;
    const profileBefore = buildStudentAIProfile(student.id, store.attempts, store.subjects)!;

    const adaptiveExam = generateAdaptiveExamPackage(
      student,
      profileBefore,
      store.questions,
      store.subjects,
      store.attempts,
      8
    );

    expect(adaptiveExam.isAdaptive).toBe(true);
    expect(adaptiveExam.targetUserId).toBe(student.id);
    expect(adaptiveExam.questionIds.length).toBe(8);
    expect(adaptiveExam.adaptiveSummary).toBeDefined();
    expect(adaptiveExam.adaptiveSummary!.remediationSharePct).toBeGreaterThanOrEqual(60);

    // Simulate student completing the adaptive exam with all correct answers
    const qMap = new Map(store.questions.map((q) => [q.id, q]));
    const perfectAnswers: Record<string, UserAnswer> = {};
    for (const qId of adaptiveExam.questionIds) {
      const q = qMap.get(qId)!;
      if (q.format === 'pg') {
        perfectAnswers[qId] = { questionId: qId, selectedKey: q.correctKey, flagged: false, timeSpentSeconds: 50 };
      } else if (q.format === 'pgk_mcma') {
        perfectAnswers[qId] = { questionId: qId, selectedKeys: q.correctKeys, flagged: false, timeSpentSeconds: 70 };
      } else {
        const map: Record<string, boolean> = {};
        q.statements!.forEach((st) => {
          map[st.id] = st.isTrue;
        });
        perfectAnswers[qId] = { questionId: qId, categoryAnswers: map, flagged: false, timeSpentSeconds: 65 };
      }
    }

    const evalAdaptive = evaluateAttempt(
      adaptiveExam.questionIds.map((id) => qMap.get(id)!),
      perfectAnswers
    );
    expect(evalAdaptive.weightedScorePct).toBe(100);

    const { nextStore } = submitExamAttempt(store, {
      userId: student.id,
      exam: adaptiveExam,
      answers: perfectAnswers,
      startedAt: new Date(Date.now() - 300_000).toISOString(),
      durationUsedSeconds: 300,
    });

    const profileAfter = buildStudentAIProfile(student.id, nextStore.attempts, nextStore.subjects)!;
    expect(profileAfter.totalAttempts).toBe(2);
    expect(profileAfter.overallScore).toBeGreaterThan(profileBefore.overallScore);
    expect(profileAfter.progressionDelta).toBeDefined();
    expect(profileAfter.progressionDelta!.delta).toBeGreaterThan(0);
  });
});
