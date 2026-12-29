import type {
  AdaptiveAllocationSummary,
  AdaptiveBucketSummary,
  AttemptEvaluation,
  AttemptRecord,
  CognitiveDiagnostic,
  CognitiveLevel,
  Difficulty,
  ExamPackage,
  FormatDiagnostic,
  MasteryStatus,
  ProgressionDelta,
  Question,
  QuestionEvaluation,
  QuestionFormat,
  StudentAIProfile,
  Subject,
  SubjectDiagnostic,
  SubtopicDiagnostic,
  TKACategory,
  UserAccount,
  UserAnswer,
} from '@/types/tka';

const DIFFICULTY_WEIGHT: Record<Difficulty, number> = {
  mudah: 1.0,
  sedang: 1.25,
  sulit: 1.5,
};

const COGNITIVE_WEIGHT: Record<CognitiveLevel, number> = {
  pemahaman: 1.0,
  aplikasi: 1.15,
  penalaran: 1.3,
};

const DIFFICULTY_ORDER: Record<Difficulty, number> = {
  mudah: 1,
  sedang: 2,
  sulit: 3,
};

export const COGNITIVE_LABELS: Record<CognitiveLevel, string> = {
  pemahaman: 'Pemahaman',
  aplikasi: 'Aplikasi',
  penalaran: 'Penalaran (HOTS)',
};

export const FORMAT_LABELS: Record<QuestionFormat, string> = {
  pg: 'Pilihan Ganda Tunggal',
  pgk_mcma: 'PG Kompleks (Multi-Jawaban)',
  pgk_kategori: 'PG Kompleks (Benar/Salah)',
};

export function classifyTKACategory(scorePct: number): TKACategory {
  if (scorePct >= 85) return 'Istimewa';
  if (scorePct >= 70) return 'Baik';
  if (scorePct >= 55) return 'Memadai';
  return 'Kurang';
}

export function classifyMasteryStatus(masteryIndex: number): MasteryStatus {
  if (masteryIndex < 55) return 'prioritas_remediasi';
  if (masteryIndex < 75) return 'perlu_penguatan';
  return 'dikuasai';
}

export function isAnswerProvided(question: Question, answer?: UserAnswer): boolean {
  if (!answer) return false;
  if (question.format === 'pg') {
    return Boolean(answer.selectedKey);
  }
  if (question.format === 'pgk_mcma') {
    return Array.isArray(answer.selectedKeys) && answer.selectedKeys.length > 0;
  }
  if (question.format === 'pgk_kategori') {
    const map = answer.categoryAnswers ?? {};
    return Object.keys(map).length > 0;
  }
  return false;
}

export function gradeQuestion(question: Question, answer?: UserAnswer): QuestionEvaluation {
  const answered = isAnswerProvided(question, answer);
  let scoreRatio = 0;
  let isFullyCorrect = false;

  if (answered && answer) {
    if (question.format === 'pg') {
      isFullyCorrect = answer.selectedKey === question.correctKey;
      scoreRatio = isFullyCorrect ? 1 : 0;
    } else if (question.format === 'pgk_mcma') {
      const correctSet = new Set(question.correctKeys ?? []);
      const selected = Array.from(new Set(answer.selectedKeys ?? []));
      if (correctSet.size > 0) {
        let hits = 0;
        let wrong = 0;
        for (const key of selected) {
          if (correctSet.has(key)) hits += 1;
          else wrong += 1;
        }
        isFullyCorrect = hits === correctSet.size && wrong === 0;
        const raw = (hits - wrong * 0.5) / correctSet.size;
        scoreRatio = Math.max(0, Math.min(1, Number(raw.toFixed(4))));
      }
    } else if (question.format === 'pgk_kategori') {
      const statements = question.statements ?? [];
      const given = answer.categoryAnswers ?? {};
      if (statements.length > 0) {
        let correctCount = 0;
        for (const st of statements) {
          if (typeof given[st.id] === 'boolean' && given[st.id] === st.isTrue) {
            correctCount += 1;
          }
        }
        isFullyCorrect = correctCount === statements.length;
        scoreRatio = Number((correctCount / statements.length).toFixed(4));
      }
    }
  }

  return {
    questionId: question.id,
    subjectId: question.subjectId,
    topic: question.topic,
    subtopic: question.subtopic,
    format: question.format,
    difficulty: question.difficulty,
    cognitiveLevel: question.cognitiveLevel,
    scoreRatio,
    isFullyCorrect,
    isAnswered: answered,
    timeSpentSeconds: answer?.timeSpentSeconds ?? 0,
  };
}

export function evaluateAttempt(
  questions: Question[],
  answers: Record<string, UserAnswer>
): AttemptEvaluation {
  const questionResults = questions.map((q) => gradeQuestion(q, answers[q.id]));
  const totalQuestions = questionResults.length;

  if (totalQuestions === 0) {
    return {
      totalQuestions: 0,
      answeredCount: 0,
      fullyCorrectCount: 0,
      rawScorePct: 0,
      weightedScorePct: 0,
      tkaCategory: 'Kurang',
      questionResults: [],
    };
  }

  let rawSum = 0;
  let weightedEarned = 0;
  let weightedMax = 0;
  let answeredCount = 0;
  let fullyCorrectCount = 0;

  for (const r of questionResults) {
    if (r.isAnswered) answeredCount += 1;
    if (r.isFullyCorrect) fullyCorrectCount += 1;
    rawSum += r.scoreRatio;
    const weight = DIFFICULTY_WEIGHT[r.difficulty] * COGNITIVE_WEIGHT[r.cognitiveLevel];
    weightedEarned += r.scoreRatio * weight;
    weightedMax += weight;
  }

  const rawScorePct = Math.round((rawSum / totalQuestions) * 100);
  const weightedScorePct =
    weightedMax > 0 ? Math.round((weightedEarned / weightedMax) * 100) : rawScorePct;

  return {
    totalQuestions,
    answeredCount,
    fullyCorrectCount,
    rawScorePct,
    weightedScorePct,
    tkaCategory: classifyTKACategory(weightedScorePct),
    questionResults,
  };
}

export function buildStudentAIProfile(
  userId: string,
  allAttempts: AttemptRecord[],
  subjects: Subject[]
): StudentAIProfile | null {
  const userAttempts = allAttempts
    .filter((a) => a.userId === userId)
    .sort((a, b) => new Date(a.submittedAt).getTime() - new Date(b.submittedAt).getTime());

  if (userAttempts.length === 0) {
    return null;
  }

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  // Aggregate subtopics with recency weight (latest attempt counts 1.4x so improvement after adaptive drill reflects clearly)
  interface SubtopicAcc {
    subjectId: string;
    subjectName: string;
    topic: string;
    subtopic: string;
    totalQuestions: number;
    rawScoreSum: number;
    weightedEarned: number;
    weightedMax: number;
    timeSum: number;
  }

  const subtopicMap = new Map<string, SubtopicAcc>();
  const subjectAccMap = new Map<
    string,
    { total: number; rawSum: number; weightedEarned: number; weightedMax: number }
  >();
  const cogAcc: Record<CognitiveLevel, { total: number; rawSum: number }> = {
    pemahaman: { total: 0, rawSum: 0 },
    aplikasi: { total: 0, rawSum: 0 },
    penalaran: { total: 0, rawSum: 0 },
  };
  const fmtAcc: Record<QuestionFormat, { total: number; rawSum: number }> = {
    pg: { total: 0, rawSum: 0 },
    pgk_mcma: { total: 0, rawSum: 0 },
    pgk_kategori: { total: 0, rawSum: 0 },
  };

  let overallWeightedEarned = 0;
  let overallWeightedMax = 0;
  let totalQuestionsAnswered = 0;

  userAttempts.forEach((attempt, idx) => {
    const recencyFactor = idx === userAttempts.length - 1 && userAttempts.length > 1 ? 1.4 : 1.0;

    for (const res of attempt.evaluation.questionResults) {
      totalQuestionsAnswered += 1;
      const itemWeight =
        DIFFICULTY_WEIGHT[res.difficulty] * COGNITIVE_WEIGHT[res.cognitiveLevel] * recencyFactor;

      overallWeightedEarned += res.scoreRatio * itemWeight;
      overallWeightedMax += itemWeight;

      const subKey = `${res.subjectId}::${res.subtopic}`;
      const subj = subjectMap.get(res.subjectId);
      const existingSub = subtopicMap.get(subKey) ?? {
        subjectId: res.subjectId,
        subjectName: subj?.name ?? res.subjectId,
        topic: res.topic,
        subtopic: res.subtopic,
        totalQuestions: 0,
        rawScoreSum: 0,
        weightedEarned: 0,
        weightedMax: 0,
        timeSum: 0,
      };
      existingSub.totalQuestions += 1;
      existingSub.rawScoreSum += res.scoreRatio;
      existingSub.weightedEarned += res.scoreRatio * itemWeight;
      existingSub.weightedMax += itemWeight;
      existingSub.timeSum += res.timeSpentSeconds;
      subtopicMap.set(subKey, existingSub);

      const existingSubject = subjectAccMap.get(res.subjectId) ?? {
        total: 0,
        rawSum: 0,
        weightedEarned: 0,
        weightedMax: 0,
      };
      existingSubject.total += 1;
      existingSubject.rawSum += res.scoreRatio;
      existingSubject.weightedEarned += res.scoreRatio * itemWeight;
      existingSubject.weightedMax += itemWeight;
      subjectAccMap.set(res.subjectId, existingSubject);

      cogAcc[res.cognitiveLevel].total += 1;
      cogAcc[res.cognitiveLevel].rawSum += res.scoreRatio;

      fmtAcc[res.format].total += 1;
      fmtAcc[res.format].rawSum += res.scoreRatio;
    }
  });

  const subtopicDiagnostics: SubtopicDiagnostic[] = Array.from(subtopicMap.values())
    .map((acc) => {
      const accuracyPct = Math.round((acc.rawScoreSum / acc.totalQuestions) * 100);
      const masteryIndex =
        acc.weightedMax > 0 ? Math.round((acc.weightedEarned / acc.weightedMax) * 100) : accuracyPct;
      const status = classifyMasteryStatus(masteryIndex);
      const recommendedExtraQuestions =
        status === 'prioritas_remediasi' ? 3 : status === 'perlu_penguatan' ? 2 : 0;

      return {
        subjectId: acc.subjectId,
        subjectName: acc.subjectName,
        topic: acc.topic,
        subtopic: acc.subtopic,
        totalQuestions: acc.totalQuestions,
        accuracyPct,
        masteryIndex,
        avgTimeSeconds: Math.round(acc.timeSum / acc.totalQuestions),
        status,
        recommendedExtraQuestions,
      };
    })
    .sort((a, b) => a.masteryIndex - b.masteryIndex || a.accuracyPct - b.accuracyPct);

  const subjectBreakdown: SubjectDiagnostic[] = Array.from(subjectAccMap.entries())
    .map(([subjectId, acc]) => {
      const subj = subjectMap.get(subjectId);
      const accuracyPct = Math.round((acc.rawSum / acc.total) * 100);
      const masteryIndex =
        acc.weightedMax > 0 ? Math.round((acc.weightedEarned / acc.weightedMax) * 100) : accuracyPct;
      return {
        subjectId,
        subjectName: subj?.name ?? subjectId,
        category: subj?.category ?? 'wajib',
        totalQuestions: acc.total,
        accuracyPct,
        masteryIndex,
        tkaCategory: classifyTKACategory(masteryIndex),
      };
    })
    .sort((a, b) => a.masteryIndex - b.masteryIndex);

  const cognitiveBreakdown: CognitiveDiagnostic[] = (
    ['pemahaman', 'aplikasi', 'penalaran'] as CognitiveLevel[]
  ).map((level) => ({
    level,
    label: COGNITIVE_LABELS[level],
    totalQuestions: cogAcc[level].total,
    accuracyPct:
      cogAcc[level].total > 0 ? Math.round((cogAcc[level].rawSum / cogAcc[level].total) * 100) : 0,
  }));

  const formatBreakdown: FormatDiagnostic[] = (
    ['pg', 'pgk_mcma', 'pgk_kategori'] as QuestionFormat[]
  )
    .filter((f) => fmtAcc[f].total > 0)
    .map((format) => ({
      format,
      label: FORMAT_LABELS[format],
      totalQuestions: fmtAcc[format].total,
      accuracyPct: Math.round((fmtAcc[format].rawSum / fmtAcc[format].total) * 100),
    }));

  const overallScore =
    overallWeightedMax > 0 ? Math.round((overallWeightedEarned / overallWeightedMax) * 100) : 0;
  const tkaCategory = classifyTKACategory(overallScore);

  const weakestSubtopics = subtopicDiagnostics.filter((s) => s.status !== 'dikuasai').slice(0, 4);
  const strongestSubtopics = [...subtopicDiagnostics]
    .filter((s) => s.status === 'dikuasai')
    .sort((a, b) => b.masteryIndex - a.masteryIndex)
    .slice(0, 3);

  // Progression comparison if >= 2 attempts
  let progressionDelta: ProgressionDelta | undefined;
  if (userAttempts.length >= 2) {
    const prev = userAttempts[userAttempts.length - 2];
    const latest = userAttempts[userAttempts.length - 1];

    const subScore = (attempt: AttemptRecord) => {
      const m = new Map<string, { sum: number; count: number }>();
      for (const r of attempt.evaluation.questionResults) {
        const cur = m.get(r.subtopic) ?? { sum: 0, count: 0 };
        cur.sum += r.scoreRatio;
        cur.count += 1;
        m.set(r.subtopic, cur);
      }
      return m;
    };

    const prevSubs = subScore(prev);
    const latestSubs = subScore(latest);
    const improvedSubtopics: { subtopic: string; before: number; after: number }[] = [];

    for (const [sub, latestVal] of latestSubs.entries()) {
      const prevVal = prevSubs.get(sub);
      if (prevVal) {
        const before = Math.round((prevVal.sum / prevVal.count) * 100);
        const after = Math.round((latestVal.sum / latestVal.count) * 100);
        if (after > before) {
          improvedSubtopics.push({ subtopic: sub, before, after });
        }
      }
    }

    progressionDelta = {
      previousAttemptTitle: prev.examTitle,
      latestAttemptTitle: latest.examTitle,
      previousScore: prev.evaluation.weightedScorePct,
      latestScore: latest.evaluation.weightedScorePct,
      delta: latest.evaluation.weightedScorePct - prev.evaluation.weightedScorePct,
      improvedSubtopics,
    };
  }

  // Generate concrete, non-buzzword Indonesian narrative summary and action plan
  const weakNames = weakestSubtopics.slice(0, 3).map((w) => `${w.subtopic} (${w.masteryIndex}%)`);
  const strongNames = strongestSubtopics.slice(0, 2).map((s) => `${s.subtopic} (${s.masteryIndex}%)`);

  const weakestCog = [...cognitiveBreakdown]
    .filter((c) => c.totalQuestions > 0)
    .sort((a, b) => a.accuracyPct - b.accuracyPct)[0];

  let narrativeSummary = '';
  if (weakNames.length > 0) {
    narrativeSummary = `Dari ${userAttempts.length} sesi asesmen (${totalQuestionsAnswered} butir soal), capaian saat ini berada pada kategori ${tkaCategory} (${overallScore}/100). Sistem memetakan celah penguasaan paling tinggi pada subtopik ${weakNames.join(', ')}.`;
  } else {
    narrativeSummary = `Dari ${userAttempts.length} sesi asesmen (${totalQuestionsAnswered} butir soal), seluruh subtopik yang diujikan sudah berada di kategori Dikuasai dengan skor ${overallScore}/100 (${tkaCategory}).`;
  }

  if (weakestCog && weakestCog.accuracyPct < 70) {
    narrativeSummary += ` Pada dimensi kognitif, soal level ${weakestCog.label} mencatat akurasi terendah (${weakestCog.accuracyPct}%), sehingga latihan lanjutan perlu memfokuskan langkah analisis konsep sebelum berpindah ke soal bertingkat tinggi.`;
  }

  if (strongNames.length > 0) {
    narrativeSummary += ` Kekuatan utama terlihat konsisten di ${strongNames.join(' dan ')}.`;
  }

  const actionPlan: string[] = [];
  if (weakestSubtopics.length > 0) {
    const primary = weakestSubtopics[0];
    actionPlan.push(
      `Kerjakan minimal ${Math.max(3, primary.recommendedExtraQuestions)} soal latihan adaptif pada subtopik ${primary.subtopic} (${primary.subjectName}) dimulai dari tingkat mudah hingga sedang.`
    );
  }
  if (weakestSubtopics.length > 1) {
    const secondary = weakestSubtopics[1];
    actionPlan.push(
      `Ulas pembahasan kesalahan sebelumnya di ${secondary.subtopic} lalu uji ulang dengan soal baru untuk memastikan konsep sudah tertanam.`
    );
  }
  const pgkFormat = formatBreakdown.find(
    (f) => (f.format === 'pgk_kategori' || f.format === 'pgk_mcma') && f.accuracyPct < 75
  );
  if (pgkFormat) {
    actionPlan.push(
      `Latih ketelitian verifikasi tiap pernyataan pada format ${pgkFormat.label} (akurasi saat ini ${pgkFormat.accuracyPct}%).`
    );
  }
  if (actionPlan.length === 0) {
    actionPlan.push(
      'Pertahankan ketuntasan dengan mengerjakan paket soal tingkat Sulit atau mencoba simulasi Mata Pelajaran Pilihan.'
    );
  }

  const latestSubmittedAt = userAttempts[userAttempts.length - 1]?.submittedAt ?? '';

  return {
    userId,
    generatedAt: latestSubmittedAt,
    totalAttempts: userAttempts.length,
    totalQuestionsAnswered,
    overallScore,
    tkaCategory,
    subjectBreakdown,
    subtopicDiagnostics,
    cognitiveBreakdown,
    formatBreakdown,
    weakestSubtopics,
    strongestSubtopics,
    narrativeSummary,
    actionPlan,
    progressionDelta,
  };
}

/**
 * Generates a personalized adaptive practice ExamPackage that concentrates 65%-75%
 * of questions on the student's weakest subtopics, prioritizing unseen questions
 * ordered from Mudah -> Sedang -> Sulit.
 */
export function generateAdaptiveExamPackage(
  user: UserAccount,
  profile: StudentAIProfile,
  allQuestions: Question[],
  subjects: Subject[],
  previousAttempts: AttemptRecord[],
  targetCount = 8,
  deterministicTimestamp?: string
): ExamPackage {
  const jenjang = user.jenjang ?? 'SMA_SMK';
  const eligibleQuestions = allQuestions.filter((q) => q.jenjang === jenjang);
  const pool = eligibleQuestions.length > 0 ? eligibleQuestions : allQuestions;

  const seenQuestionIds = new Set<string>();
  for (const att of previousAttempts) {
    if (att.userId === user.id) {
      for (const qId of att.questionIds) {
        seenQuestionIds.add(qId);
      }
    }
  }

  const pickQuestionsForSubtopic = (
    subtopic: string,
    subjectId: string,
    limit: number,
    alreadyPicked: Set<string>
  ): Question[] => {
    const matching = pool.filter(
      (q) => q.subtopic === subtopic && q.subjectId === subjectId && !alreadyPicked.has(q.id)
    );
    // Prioritize unseen questions first, then sort from mudah -> sedang -> sulit to rebuild mastery
    matching.sort((a, b) => {
      const aSeen = seenQuestionIds.has(a.id) ? 1 : 0;
      const bSeen = seenQuestionIds.has(b.id) ? 1 : 0;
      if (aSeen !== bSeen) return aSeen - bSeen;
      return DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty];
    });
    return matching.slice(0, limit);
  };

  const pickedIds = new Set<string>();
  const pickedQuestions: Question[] = [];
  const buckets: AdaptiveBucketSummary[] = [];

  const remediationSubs = profile.subtopicDiagnostics.filter(
    (s) => s.status === 'prioritas_remediasi'
  );
  const strengthenSubs = profile.subtopicDiagnostics.filter((s) => s.status === 'perlu_penguatan');
  const masteredSubs = profile.subtopicDiagnostics.filter((s) => s.status === 'dikuasai');

  // Target: ~70% to remediation subtopics (or weak subtopics)
  const remediationQuota =
    remediationSubs.length > 0 ? Math.max(1, Math.round(targetCount * 0.7)) : 0;

  let remediationPicked = 0;

  if (remediationSubs.length > 0) {
    const perSubBase = Math.max(2, Math.ceil(remediationQuota / remediationSubs.length));
    for (const sub of remediationSubs) {
      if (pickedQuestions.length >= targetCount) break;
      const remainingRemediationSlots = Math.max(
        1,
        Math.min(perSubBase, targetCount - pickedQuestions.length)
      );
      const chosen = pickQuestionsForSubtopic(
        sub.subtopic,
        sub.subjectId,
        remainingRemediationSlots,
        pickedIds
      );
      if (chosen.length > 0) {
        chosen.forEach((q) => {
          pickedIds.add(q.id);
          pickedQuestions.push(q);
        });
        remediationPicked += chosen.length;
        buckets.push({
          subtopic: sub.subtopic,
          subjectName: sub.subjectName,
          previousMastery: sub.masteryIndex,
          allocatedCount: chosen.length,
          reason: `Prioritas remediasi (penguasaan ${sub.masteryIndex}%): diberi porsi soal terbanyak dari tingkat mudah ke sulit.`,
        });
      }
    }
  }

  // Tier 2: Perlu Penguatan subtopics
  for (const sub of strengthenSubs) {
    if (pickedQuestions.length >= targetCount) break;
    const chosen = pickQuestionsForSubtopic(
      sub.subtopic,
      sub.subjectId,
      Math.min(2, targetCount - pickedQuestions.length),
      pickedIds
    );
    if (chosen.length > 0) {
      chosen.forEach((q) => {
        pickedIds.add(q.id);
        pickedQuestions.push(q);
      });
      if (remediationSubs.length === 0) {
        remediationPicked += chosen.length;
      }
      buckets.push({
        subtopic: sub.subtopic,
        subjectName: sub.subjectName,
        previousMastery: sub.masteryIndex,
        allocatedCount: chosen.length,
        reason: `Perlu penguatan (penguasaan ${sub.masteryIndex}%): ditambah soal latihan terarah.`,
      });
    }
  }

  // Tier 3: Retention / remaining slots from mastered or other subjects in same jenjang
  if (pickedQuestions.length < targetCount) {
    for (const sub of masteredSubs) {
      if (pickedQuestions.length >= targetCount) break;
      const chosen = pickQuestionsForSubtopic(sub.subtopic, sub.subjectId, 1, pickedIds);
      if (chosen.length > 0) {
        chosen.forEach((q) => {
          pickedIds.add(q.id);
          pickedQuestions.push(q);
        });
        buckets.push({
          subtopic: sub.subtopic,
          subjectName: sub.subjectName,
          previousMastery: sub.masteryIndex,
          allocatedCount: chosen.length,
          reason: `Retensi penguasaan (${sub.masteryIndex}%): menjaga konsistensi materi yang sudah kuat.`,
        });
      }
    }
  }

  // Fallback fill if bank soal for weak subtopics had fewer questions than targetCount
  if (pickedQuestions.length < targetCount) {
    const remainingPool = pool
      .filter((q) => !pickedIds.has(q.id))
      .sort((a, b) => {
        const aSeen = seenQuestionIds.has(a.id) ? 1 : 0;
        const bSeen = seenQuestionIds.has(b.id) ? 1 : 0;
        return aSeen - bSeen;
      });
    for (const q of remainingPool) {
      if (pickedQuestions.length >= targetCount) break;
      pickedIds.add(q.id);
      pickedQuestions.push(q);
    }
  }

  const subjectIds = Array.from(new Set(pickedQuestions.map((q) => q.subjectId)));
  const subjectMap = new Map(subjects.map((s) => [s.id, s.name]));
  const focusTopics = buckets
    .slice(0, 2)
    .map((b) => b.subtopic)
    .join(' & ');

  const remediationSharePct =
    pickedQuestions.length > 0 ? Math.round((remediationPicked / pickedQuestions.length) * 100) : 0;

  const stamp = deterministicTimestamp ?? new Date().toISOString();
  const adaptiveSummary: AdaptiveAllocationSummary = {
    generatedAt: stamp,
    totalQuestions: pickedQuestions.length,
    remediationSharePct,
    buckets,
  };

  const nowId = deterministicTimestamp
    ? `exam-adaptive-preview-${user.id}`
    : `exam-adaptive-${Date.now().toString(36)}`;
  const subjectNamesText = subjectIds.map((id) => subjectMap.get(id) ?? id).join(', ');

  return {
    id: nowId,
    title: focusTopics
      ? `Latihan Adaptif: Fokus ${focusTopics}`
      : `Latihan Adaptif TKA (${subjectNamesText})`,
    description: `Paket latihan personal yang disusun otomatis dari profil kelemahan belajar (${remediationSharePct}% soal difokuskan pada subtopik dengan penguasaan terendah).`,
    jenjang,
    subjectIds,
    durationMinutes: Math.max(10, pickedQuestions.length * 2),
    questionIds: pickedQuestions.map((q) => q.id),
    status: 'published',
    isAdaptive: true,
    targetUserId: user.id,
    adaptiveSummary,
    createdBy: 'ai-adaptive-engine',
    createdAt: stamp,
  };
}
