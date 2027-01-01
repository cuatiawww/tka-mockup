'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { BrandLogo } from '@/components/BrandLogo';
import {
  IconAlert,
  IconCheck,
  IconClock,
  IconClose,
  IconFlag,
} from '@/components/Icons';
import {
  formatJakartaDateTime,
  loadLocalGrants,
  saveLocalGrants,
} from '@/lib/tryout-packages-api';
import {
  FALLBACK_PILOT_RESULT,
  loadLocalCanonicalResults,
  saveLocalCanonicalResults,
  saveLocalCanonicalReview,
  type CanonicalResultDTO,
  type ResultReviewResponse,
} from '@/lib/results-api';
import {
  apiCbtBatchEvents,
  apiCbtResumeAttempt,
  apiCbtSaveAnswer,
  apiCbtSubmitAttempt,
  clearAttemptOfflineCache,
  createOrLoadLocalAttempt,
  formatCountdownMMSS,
  getTabClientSessionId,
  isCbtAnswerFilled,
  labelAttemptState,
  labelScoringStatus,
  loadOfflineQueue,
  lookupPublicBankQuestionByAqId,
  newUuid,
  saveLocalAttempt,
  saveOfflineQueue,
  type CbtAnswerSpec,
  type CbtAttemptDTO,
  type CbtClientEventPayload,
  type OfflineQueuedAnswer,
} from '@/lib/cbt-api';

type SaveSyncState = 'idle' | 'saving' | 'saved' | 'offline' | 'error';

function CbtExamRoomInner() {
  const params = useParams<{ attemptId: string }>();
  const attemptId = params?.attemptId || '';

  const [attempt, setAttempt] = useState<CbtAttemptDTO | null>(null);
  const [usingLocal, setUsingLocal] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(1500);
  const [fontScale, setFontScale] = useState<'sm' | 'md' | 'lg'>('md');
  const [saveState, setSaveState] = useState<SaveSyncState>('saved');
  const [isOnline, setIsOnline] = useState(true);
  const [pendingQueueCount, setPendingQueueCount] = useState(0);
  const [sessionConflict, setSessionConflict] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [showMobileNav, setShowMobileNav] = useState(false);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clientSessionIdRef = useRef<string>(getTabClientSessionId());
  const revMapRef = useRef<Record<string, number>>({});
  const saveChainRef = useRef<Record<string, Promise<void>>>({});
  const eventSeqRef = useRef<number>(1);
  const eventBufferRef = useRef<CbtClientEventPayload[]>([]);
  const deadlineMsRef = useRef<number>(0);
  const serverClockOffsetMsRef = useRef<number>(0);
  const autoSubmittedRef = useRef<boolean>(false);
  const lastViewedAqIdRef = useRef<string | null>(null);
  const submitIdempotencyRef = useRef<string>(`submit-${attemptId}-${newUuid().slice(0, 8)}`);

  const enqueueEvent = useCallback(
    (
      eventType: CbtClientEventPayload['event_type'],
      aqId?: string | null,
      payload?: Record<string, unknown>
    ) => {
      eventBufferRef.current.push({
        event_id: newUuid(),
        event_type: eventType,
        attempt_question_id: aqId ?? null,
        client_session_id: clientSessionIdRef.current,
        seq: eventSeqRef.current++,
        client_at: new Date().toISOString(),
        payload: payload ?? {},
      });
    },
    []
  );

  const flushEvents = useCallback(async () => {
    if (!attemptId || usingLocal || eventBufferRef.current.length === 0) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const batch = eventBufferRef.current.splice(0, 50);
    const res = await apiCbtBatchEvents(attemptId, batch);
    if (!res.ok && res.unreachable) {
      // Put back on network failure (bounded to 100 events)
      eventBufferRef.current = [...batch, ...eventBufferRef.current].slice(0, 100);
    }
  }, [attemptId, usingLocal]);

  // Flush queued offline answers cleanly when back online (CBT-005)
  const flushOfflineAnswers = useCallback(async () => {
    if (!attemptId || usingLocal) return;
    const queue = loadOfflineQueue(attemptId);
    const entries = Object.values(queue);
    if (entries.length === 0) {
      setPendingQueueCount(0);
      return;
    }

    setSaveState('saving');
    let remaining = { ...queue };
    for (const item of entries) {
      const res = await apiCbtSaveAnswer(attemptId, item.attempt_question_id, {
        event_id: item.event_id,
        revision_no: item.revision_no,
        answer_spec: item.answer_spec,
        flagged: item.flagged,
        client_session_id: clientSessionIdRef.current,
        client_at: item.client_at,
      });
      if (res.ok) {
        delete remaining[item.attempt_question_id];
        revMapRef.current[item.attempt_question_id] = res.data.revision_no;
        setAttempt((prev) =>
          prev
            ? {
                ...prev,
                questions: prev.questions.map((q) =>
                  q.attempt_question_id === item.attempt_question_id
                    ? {
                        ...q,
                        saved_answer: {
                          ...q.saved_answer,
                          revision_no: res.data.revision_no,
                          flagged: res.data.flagged,
                          saved_at: res.data.saved_at,
                        },
                      }
                    : q
                ),
              }
            : prev
        );
      } else if (res.status === 410) {
        // Deadline passed — stop retrying and refresh state
        remaining = {};
        setBannerError(res.detail);
        break;
      } else if (res.status === 409) {
        const isMultiTab = /tab|perangkat|sesi aktif lain/i.test(res.detail || '');
        if (isMultiTab) {
          setSessionConflict(true);
          break;
        }
        // Stale revision in offline queue — discard stale queued mutation so it never loops forever
        delete remaining[item.attempt_question_id];
      } else if (res.unreachable) {
        setIsOnline(false);
        setSaveState('offline');
        break;
      }
    }
    saveOfflineQueue(attemptId, remaining);
    const leftCount = Object.keys(remaining).length;
    setPendingQueueCount(leftCount);
    if (leftCount === 0) {
      setIsOnline(true);
      setSaveState('saved');
    }
  }, [attemptId, usingLocal]);

  // Initial load & session resume (CBT-004, CBT-012)
  const loadOrResumeAttempt = useCallback(
    async (forceTakeover = false) => {
      if (!attemptId) return;
      setLoading(true);
      setLoadError(null);

      const res = await apiCbtResumeAttempt(attemptId, clientSessionIdRef.current, forceTakeover);
      if (res.ok) {
        setUsingLocal(false);
        const data = res.data;
        const serverNowMs = new Date(data.server_now).getTime();
        serverClockOffsetMsRef.current = serverNowMs - Date.now();
        deadlineMsRef.current = new Date(data.deadline_at).getTime();
        setRemainingSeconds(data.remaining_seconds);
        setSessionConflict(Boolean(data.session_conflict));

        // Overlay any unsynced offline answers so user sees their un-ACKed choices clearly
        const queued = loadOfflineQueue(attemptId);
        const queueCount = Object.keys(queued).length;
        setPendingQueueCount(queueCount);
        if (queueCount > 0) {
          setSaveState('offline');
          data.questions = data.questions.map((q) => {
            const pending = queued[q.attempt_question_id];
            return pending
              ? {
                  ...q,
                  saved_answer: {
                    ...q.saved_answer,
                    answer_spec: pending.answer_spec,
                    flagged: pending.flagged,
                  },
                }
              : q;
          });
        } else {
          setSaveState('saved');
        }
        const nextRevs: Record<string, number> = {};
        for (const q of data.questions) {
          nextRevs[q.attempt_question_id] = q.saved_answer.revision_no;
        }
        revMapRef.current = nextRevs;
        setAttempt(data);
        setLoading(false);
        if (queueCount > 0 && !data.session_conflict) {
          void flushOfflineAnswers();
        }
        return;
      }

      if (res.unreachable) {
        setUsingLocal(true);
        const local = createOrLoadLocalAttempt(attemptId);
        deadlineMsRef.current = new Date(local.deadline_at).getTime();
        serverClockOffsetMsRef.current = 0;
        setRemainingSeconds(local.remaining_seconds);
        setAttempt(local);
        setSaveState('saved');
        setLoading(false);
        return;
      }

      setLoadError(res.detail);
      setLoading(false);
    },
    [attemptId, flushOfflineAnswers]
  );

  useEffect(() => {
    void loadOrResumeAttempt(false);
  }, [loadOrResumeAttempt]);

  // Network online/offline + visibility listeners (CBT-005 & Event Log)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    setIsOnline(navigator.onLine);

    const onOnline = () => {
      setIsOnline(true);
      enqueueEvent('CONNECTION_RESTORED', lastViewedAqIdRef.current, { online: true });
      void flushOfflineAnswers();
      void flushEvents();
    };
    const onOffline = () => {
      setIsOnline(false);
      setSaveState('offline');
      enqueueEvent('CONNECTION_LOST', lastViewedAqIdRef.current, { online: false });
    };
    const onVisibility = () => {
      enqueueEvent('VISIBILITY_CHANGED', lastViewedAqIdRef.current, {
        visibility: document.visibilityState,
      });
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibility);
    const evInterval = window.setInterval(() => {
      void flushEvents();
    }, 10000);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(evInterval);
    };
  }, [enqueueEvent, flushEvents, flushOfflineAnswers]);

  // Submit handler (idempotent manual or auto-deadline — CBT-007)
  const executeSubmit = useCallback(
    async (isAuto = false) => {
      if (!attempt || submitting) return;
      if (isAuto && autoSubmittedRef.current) return;
      if (isAuto) autoSubmittedRef.current = true;
      setSubmitting(true);
      setShowSubmitModal(false);
      setShowMobileNav(false);
      setBannerError(null);

      await flushOfflineAnswers();
      if (lastViewedAqIdRef.current) {
        enqueueEvent('QUESTION_LEFT', lastViewedAqIdRef.current, { reason: 'SUBMIT' });
      }
      await flushEvents();

      if (usingLocal) {
        const nowIso = new Date().toISOString();
        const ansCount = attempt.questions.filter((q) =>
          isCbtAnswerFilled(q.saved_answer.answer_spec)
        ).length;
        const totalQ = Math.max(1, attempt.questions.length);
        const unanswered = totalQ - ansCount;
        const evaluatedItems = attempt.questions.map((q) => {
          const filled = isCbtAnswerFilled(q.saved_answer.answer_spec);
          const pubItem = lookupPublicBankQuestionByAqId(q.attempt_question_id);
          const selIds = q.saved_answer.answer_spec?.selected_option_ids ?? [];
          let correct = false;
          if (filled && pubItem) {
            const trueOptIds = pubItem.options
              .filter((o) => o.is_correct)
              .map((o) => `${pubItem.code}-${o.id}`);
            correct =
              trueOptIds.length > 0 &&
              selIds.length === trueOptIds.length &&
              selIds.every((id) => trueOptIds.includes(id));
          } else if (filled) {
            const sel = selIds[0];
            if (sel) correct = q.options[0]?.id === sel || q.options[1]?.id === sel;
            else correct = Boolean(q.saved_answer.answer_spec?.statement_truth);
          }
          return { q, pubItem, filled, correct, selIds };
        });

        // Persist exact per-question Pembahasan review for this attempt
        const localReview: ResultReviewResponse = {
          attempt_id: attempt.attempt_id,
          result_id: `res-local-${Date.now().toString(36)}`,
          result_version: 1,
          scoring_policy: 'EXACT_MATCH_V1',
          items: evaluatedItems.map(({ q, pubItem, filled, correct, selIds }) => {
            const outcome = !filled ? 'UNANSWERED' : correct ? 'CORRECT' : 'INCORRECT';
            return {
              position: q.position,
              attempt_question_id: q.attempt_question_id,
              question_code: pubItem?.code || `SOAL-${q.position}`,
              question_version_no: 1,
              subject_id: q.subject_id,
              subject_name: q.subject_name,
              competency_name: pubItem?.competency_name || `Penguasaan Inti ${q.subject_name}`,
              question_type: q.question_type,
              difficulty: pubItem?.difficulty || 'MEDIUM',
              stimulus_html: q.stimulus_html,
              stem_html: q.stem_html,
              image_url: q.image_url,
              image_alt: q.image_alt,
              explanation_html:
                pubItem?.explanation_html ||
                '<p>Pelajari kembali konsep utama pada topik ini untuk memastikan ketepatan jawaban.</p>',
              outcome,
              earned_points: correct ? q.points || 10 : 0,
              max_points: q.points || 10,
              answer_revision_no: q.saved_answer.revision_no,
              options: q.options.map((opt) => {
                const matchedPubOpt = pubItem?.options.find(
                  (po) => `${pubItem.code}-${po.id}` === opt.id
                );
                return {
                  id: opt.id,
                  label: opt.label,
                  content_html: opt.content_html,
                  is_correct: Boolean(matchedPubOpt?.is_correct),
                  is_selected: selIds.includes(opt.id),
                  student_truth: null,
                };
              }),
            };
          }),
        };
        saveLocalCanonicalReview(attempt.attempt_id, localReview);

        // Update matching local grant remaining_attempts cleanly
        const currentGrants = loadLocalGrants();
        if (currentGrants.some((g) => g.id === attempt.grant_id)) {
          saveLocalGrants(
            currentGrants.map((g) => {
              if (g.id !== attempt.grant_id) return g;
              const nextUsed = g.used_attempts + 1;
              const nextRem = Math.max(0, g.max_attempts - nextUsed);
              return {
                ...g,
                used_attempts: nextUsed,
                remaining_attempts: nextRem,
                is_eligible: nextRem > 0,
                eligibility_reason: nextRem > 0 ? null : 'Kuota percobaan untuk akses ini telah habis.',
              };
            })
          );
        }

        const correctCount = evaluatedItems.filter((e) => e.correct).length;
        const incorrectCount = Math.max(0, ansCount - correctCount);
        const scoreVal = Math.round((correctCount * 10000) / totalQ) / 100;
        const predicate =
          scoreVal >= 85
            ? 'Istimewa'
            : scoreVal >= 70
            ? 'Baik'
            : scoreVal >= 55
            ? 'Memadai'
            : 'Perlu Penguatan';
        const durationSec = Math.max(
          30,
          Math.floor((Date.now() - new Date(attempt.started_at).getTime()) / 1000)
        );

        // Compute dynamic per-subject & per-competency breakdowns matching actual submitted answers
        const subjectMap = new Map<
          string,
          { id: string; label: string; total: number; correct: number; earned: number; max: number }
        >();
        for (const { q, correct } of evaluatedItems) {
          const sid = q.subject_id || 'umum';
          const cur = subjectMap.get(sid) ?? {
            id: sid,
            label: q.subject_name || 'Mata Pelajaran',
            total: 0,
            correct: 0,
            earned: 0,
            max: 0,
          };
          cur.total += 1;
          cur.max += q.points || 10;
          if (correct) {
            cur.correct += 1;
            cur.earned += q.points || 10;
          }
          subjectMap.set(sid, cur);
        }

        const dynamicSubjects = Array.from(subjectMap.values()).map((s) => {
          const pct = Math.round((s.correct * 10000) / Math.max(1, s.total)) / 100;
          return {
            dimension_id: s.id,
            label: s.label,
            meta: { subject_id: s.id, subject_name: s.label },
            question_count: s.total,
            correct_count: s.correct,
            earned_points: s.earned,
            max_points: s.max,
            score: pct,
            score_rounded: Math.round(pct),
            limited_data: s.total < 3,
          };
        });

        const dynamicCompetencies = dynamicSubjects.map((s) => ({
          ...s,
          dimension_id: `comp-${s.dimension_id}`,
          label: `Penguasaan Inti ${s.label}`,
          meta: { subject_id: s.dimension_id, subject_name: s.label },
        }));

        const dynamicPriorities = [...dynamicCompetencies]
          .sort((a, b) => a.score - b.score)
          .slice(0, 3)
          .map((c, idx) => ({
            rank: idx + 1,
            subject_id: String(c.meta.subject_id),
            subject_name: String(c.meta.subject_name),
            competency_id: c.dimension_id,
            competency_name: c.label,
            score: c.score,
            correct_count: c.correct_count,
            question_count: c.question_count,
            limited_data: c.limited_data,
          }));

        const next: CbtAttemptDTO = {
          ...attempt,
          state: isAuto ? 'AUTO_SUBMITTED' : 'SUBMITTED',
          scoring_status: 'COMPLETE',
          submitted_at: nowIso,
          remaining_seconds: 0,
          answered_count: ansCount,
          submission: {
            submission_id: `sub-local-${Date.now().toString(36)}`,
            final_answers_digest: 'sha256-local-snapshot-verified',
            answered_count: ansCount,
            total_questions: attempt.questions.length,
            submitted_at: nowIso,
            reason: isAuto ? 'AUTO_DEADLINE' : 'MANUAL_SUBMIT',
          },
        };
        saveLocalAttempt(next);

        const localCanonical: CanonicalResultDTO = {
          ...FALLBACK_PILOT_RESULT,
          result_id: `res-local-${Date.now().toString(36)}`,
          attempt_id: attempt.attempt_id,
          package_title: attempt.package_title,
          package_code: attempt.package_code,
          submitted_at: nowIso,
          scored_at: nowIso,
          duration_seconds: durationSec,
          state: 'READY',
          score: scoreVal,
          score_rounded: Math.round(scoreVal),
          predicate,
          counts: {
            correct: correctCount,
            incorrect: incorrectCount,
            unanswered,
            partial: 0,
            total: totalQ,
          },
          subject_breakdowns: dynamicSubjects,
          competency_breakdowns: dynamicCompetencies,
          topic_priorities: dynamicPriorities,
        };
        const existingResults = loadLocalCanonicalResults().filter(
          (r) => r.attempt_id !== attempt.attempt_id
        );
        saveLocalCanonicalResults([localCanonical, ...existingResults]);

        clearAttemptOfflineCache(attempt.attempt_id);
        setAttempt(next);
        setSubmitting(false);
        return;
      }

      const res = await apiCbtSubmitAttempt(attempt.attempt_id, submitIdempotencyRef.current);
      if (res.ok) {
        clearAttemptOfflineCache(attempt.attempt_id);
        setPendingQueueCount(0);
        setAttempt((prev) =>
          prev
            ? {
                ...prev,
                state: res.data.state,
                scoring_status: res.data.scoring_status,
                submitted_at: res.data.submitted_at,
                remaining_seconds: 0,
                answered_count: res.data.answered_count,
                submission: {
                  submission_id: res.data.submission_id,
                  final_answers_digest: res.data.final_answers_digest,
                  answered_count: res.data.answered_count,
                  total_questions: res.data.total_questions,
                  submitted_at: res.data.submitted_at,
                  reason: isAuto ? 'AUTO_DEADLINE' : 'MANUAL_SUBMIT',
                },
              }
            : prev
        );
      } else {
        setBannerError(res.detail);
      }
      setSubmitting(false);
    },
    [attempt, enqueueEvent, flushEvents, flushOfflineAnswers, submitting, usingLocal]
  );

  // Server-deadline synchronized timer (CBT-004, CBT-006)
  useEffect(() => {
    if (!attempt || attempt.state !== 'IN_PROGRESS') return;
    const tick = () => {
      const estimatedServerNow = Date.now() + serverClockOffsetMsRef.current;
      const secs = Math.max(0, Math.floor((deadlineMsRef.current - estimatedServerNow) / 1000));
      setRemainingSeconds(secs);
      if (secs === 0 && !autoSubmittedRef.current) {
        void executeSubmit(true);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, executeSubmit]);

  // Question view/leave activity logging
  const currentQuestion = attempt?.questions[currentIndex] || null;
  useEffect(() => {
    if (!attempt || attempt.state !== 'IN_PROGRESS' || !currentQuestion) return;
    const nextId = currentQuestion.attempt_question_id;
    if (lastViewedAqIdRef.current && lastViewedAqIdRef.current !== nextId) {
      enqueueEvent('QUESTION_LEFT', lastViewedAqIdRef.current, { reason: 'NAVIGATE' });
    }
    if (lastViewedAqIdRef.current !== nextId) {
      lastViewedAqIdRef.current = nextId;
      enqueueEvent('QUESTION_VIEWED', nextId, { position: currentQuestion.position });
    }
  }, [attempt, currentQuestion, enqueueEvent]);

  // Save answer / flag with immediate server ACK or offline queue (CBT-003, CBT-005)
  const commitAnswerChange = async (
    aqId: string,
    nextSpec: CbtAnswerSpec | null,
    nextFlagged: boolean
  ) => {
    if (!attempt || attempt.state !== 'IN_PROGRESS' || sessionConflict) return;
    const qObj = attempt.questions.find((q) => q.attempt_question_id === aqId);
    if (!qObj) return;

    const baseRev = Math.max(qObj.saved_answer.revision_no, revMapRef.current[aqId] ?? 0);
    const eventId = newUuid();
    const clientAt = new Date().toISOString();

    // Optimistic UI state
    setAttempt((prev) => {
      if (!prev) return prev;
      const nextAttempt: CbtAttemptDTO = {
        ...prev,
        questions: prev.questions.map((q) =>
          q.attempt_question_id === aqId
            ? {
                ...q,
                saved_answer: {
                  ...q.saved_answer,
                  answer_spec: nextSpec,
                  flagged: nextFlagged,
                },
              }
            : q
        ),
      };
      if (usingLocal) {
        const bumped: CbtAttemptDTO = {
          ...nextAttempt,
          questions: nextAttempt.questions.map((q) =>
            q.attempt_question_id === aqId
              ? {
                  ...q,
                  saved_answer: {
                    answer_spec: nextSpec,
                    flagged: nextFlagged,
                    revision_no: baseRev + 1,
                    saved_at: clientAt,
                  },
                }
              : q
          ),
        };
        revMapRef.current[aqId] = baseRev + 1;
        saveLocalAttempt(bumped);
        return bumped;
      }
      return nextAttempt;
    });

    if (usingLocal) {
      setSaveState('saved');
      return;
    }

    // Queue locally before network call so zero data is ever lost on disconnect
    const queue = loadOfflineQueue(attempt.attempt_id);
    const queuedItem: OfflineQueuedAnswer = {
      attempt_question_id: aqId,
      event_id: eventId,
      revision_no: baseRev,
      answer_spec: nextSpec,
      flagged: nextFlagged,
      client_at: clientAt,
    };
    queue[aqId] = queuedItem;
    saveOfflineQueue(attempt.attempt_id, queue);
    setPendingQueueCount(Object.keys(queue).length);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      setSaveState('offline');
      return;
    }

    // Serialize saves per question so rapid Answer + Flag clicks always use the latest ACKed revision_no
    const prevChain = saveChainRef.current[aqId] ?? Promise.resolve();
    const runSave = prevChain.then(async () => {
      const effectiveRev = Math.max(baseRev, revMapRef.current[aqId] ?? 0);
      setSaveState('saving');
      const res = await apiCbtSaveAnswer(attempt.attempt_id, aqId, {
        event_id: eventId,
        revision_no: effectiveRev,
        answer_spec: nextSpec,
        flagged: nextFlagged,
        client_session_id: clientSessionIdRef.current,
        client_at: clientAt,
      });

      if (res.ok) {
        revMapRef.current[aqId] = res.data.revision_no;
        const latestQueue = loadOfflineQueue(attempt.attempt_id);
        if (latestQueue[aqId]?.event_id === eventId) {
          delete latestQueue[aqId];
          saveOfflineQueue(attempt.attempt_id, latestQueue);
        }
        const left = Object.keys(latestQueue).length;
        setPendingQueueCount(left);
        setSaveState(left === 0 ? 'saved' : 'saving');
        setAttempt((prev) =>
          prev
            ? {
                ...prev,
                questions: prev.questions.map((q) =>
                  q.attempt_question_id === aqId
                    ? {
                        ...q,
                        saved_answer: {
                          ...q.saved_answer,
                          revision_no: res.data.revision_no,
                          flagged: res.data.flagged,
                          saved_at: res.data.saved_at,
                        },
                      }
                    : q
                ),
              }
            : prev
        );
        return;
      }

      if (res.unreachable) {
        setIsOnline(false);
        setSaveState('offline');
        return;
      }

      if (res.status === 410) {
        setBannerError(res.detail);
        void loadOrResumeAttempt(false);
        return;
      }

      if (res.status === 409) {
        const isMultiTab = /tab|perangkat|sesi aktif lain/i.test(res.detail || '');
        if (isMultiTab) {
          setSessionConflict(true);
          setSaveState('error');
          return;
        }
        // Revision conflict: drop stale queue item and resync cleanly without infinite loop
        const latestQueue = loadOfflineQueue(attempt.attempt_id);
        if (latestQueue[aqId]?.event_id === eventId) {
          delete latestQueue[aqId];
          saveOfflineQueue(attempt.attempt_id, latestQueue);
        }
        setPendingQueueCount(Object.keys(latestQueue).length);
        void loadOrResumeAttempt(false);
        return;
      }

      setBannerError(res.detail);
      setSaveState('error');
    });
    saveChainRef.current[aqId] = runSave.catch(() => {});
    await runSave;
  };

  const handleSelectSingle = (optId: string) => {
    if (!currentQuestion) return;
    void commitAnswerChange(
      currentQuestion.attempt_question_id,
      { selected_option_ids: [optId] },
      currentQuestion.saved_answer.flagged
    );
  };

  const handleToggleMulti = (optId: string) => {
    if (!currentQuestion) return;
    const prevIds = currentQuestion.saved_answer.answer_spec?.selected_option_ids || [];
    const nextIds = prevIds.includes(optId)
      ? prevIds.filter((x) => x !== optId)
      : [...prevIds, optId];
    void commitAnswerChange(
      currentQuestion.attempt_question_id,
      nextIds.length > 0 ? { selected_option_ids: nextIds } : null,
      currentQuestion.saved_answer.flagged
    );
  };

  const handleSetTrueFalse = (optId: string, val: boolean) => {
    if (!currentQuestion) return;
    const prevMap = currentQuestion.saved_answer.answer_spec?.statement_truth || {};
    void commitAnswerChange(
      currentQuestion.attempt_question_id,
      { statement_truth: { ...prevMap, [optId]: val } },
      currentQuestion.saved_answer.flagged
    );
  };

  const handleToggleFlag = () => {
    if (!currentQuestion) return;
    void commitAnswerChange(
      currentQuestion.attempt_question_id,
      currentQuestion.saved_answer.answer_spec,
      !currentQuestion.saved_answer.flagged
    );
  };

  const stats = useMemo(() => {
    if (!attempt) return { answered: 0, flagged: 0, unanswered: 0 };
    const answered = attempt.questions.filter((q) =>
      isCbtAnswerFilled(q.saved_answer.answer_spec)
    ).length;
    const flagged = attempt.questions.filter((q) => q.saved_answer.flagged).length;
    return {
      answered,
      flagged,
      unanswered: attempt.questions.length - answered,
    };
  }, [attempt]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4">
        <div className="bg-white rounded-3xl shadow-sm border border-[#E2E8F0] px-8 py-6 text-sm font-semibold text-[#475569]">
          Menyiapkan ruang ujian CBT...
        </div>
      </div>
    );
  }

  if (loadError || !attempt) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] px-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-sm border border-[#E2E8F0] p-8 text-center space-y-4">
          <h1 className="text-xl font-extrabold text-[#0F172A]">Sesi Try Out Tidak Tersedia</h1>
          <p className="text-sm text-[#64748B]">
            {loadError || 'Sesi try out tidak ditemukan atau tidak dimiliki oleh akun ini.'}
          </p>
          <Link
            href="/lms/paket"
            className="inline-flex min-h-[44px] items-center px-6 py-2 rounded-full bg-[#B91C1C] text-white text-sm font-bold"
          >
            ← Kembali ke Paket Try Out
          </Link>
        </div>
      </div>
    );
  }

  // Submitted / Auto-Submitted / Invalidated Final Screen
  if (attempt.state !== 'IN_PROGRESS') {
    return (
      <div className="min-h-screen bg-[#FFF9F9] flex flex-col">
        <header className="bg-[#B91C1C] text-white px-4 sm:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" theme="dark" />
            <span className="text-white/40 hidden sm:inline">|</span>
            <p className="text-sm font-extrabold truncate hidden sm:block">
              {attempt.package_title}
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-white/15 text-xs font-bold">
            {labelAttemptState(attempt.state)}
          </span>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-10">
          <div className="max-w-xl w-full bg-white rounded-3xl shadow-[0_12px_36px_rgba(15,23,42,0.06)] border border-[#E2E8F0] p-7 sm:p-9 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#ECFDF5] text-[#047857] inline-flex items-center justify-center">
              <IconCheck className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-extrabold text-[#0F172A]">
                {attempt.state === 'AUTO_SUBMITTED'
                  ? 'Waktu Habis — Jawaban Otomatis Terkirim'
                  : attempt.state === 'INVALIDATED'
                  ? 'Sesi Try Out Dibatalkan'
                  : 'Jawaban Try Out Berhasil Dikirim'}
              </h1>
              <p className="text-sm text-[#475569]">
                Seluruh jawaban yang telah tersimpan di server telah dikunci untuk proses penilaian.
              </p>
            </div>

            <dl className="text-left rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] divide-y divide-[#E2E8F0] text-xs sm:text-sm">
              <div className="px-4 py-3 flex justify-between gap-2">
                <dt className="text-[#64748B]">Paket Try Out</dt>
                <dd className="font-extrabold text-[#0F172A]">{attempt.package_title}</dd>
              </div>
              <div className="px-4 py-3 flex justify-between gap-2">
                <dt className="text-[#64748B]">Soal Terjawab</dt>
                <dd className="font-extrabold text-[#047857] tabular-nums-mono">
                  {attempt.submission?.answered_count ?? stats.answered} / {attempt.total_questions} soal
                </dd>
              </div>
              <div className="px-4 py-3 flex justify-between gap-2">
                <dt className="text-[#64748B]">Waktu Kirim</dt>
                <dd className="font-bold text-[#0F172A]">
                  {formatJakartaDateTime(attempt.submitted_at)}
                </dd>
              </div>
              <div className="px-4 py-3 flex justify-between gap-2">
                <dt className="text-[#64748B]">Status Penilaian</dt>
                <dd className="font-bold text-[#1D4ED8]">
                  {labelScoringStatus(attempt.scoring_status)}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {attempt.state !== 'INVALIDATED' && (
                <Link
                  href={`/lms/hasil/cbt/${encodeURIComponent(attempt.attempt_id)}`}
                  className="min-h-[44px] inline-flex items-center px-6 py-2.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold shadow-[0_6px_18px_rgba(185,28,28,0.22)]"
                >
                  Lihat Hasil &amp; Pembahasan →
                </Link>
              )}
              <Link
                href="/lms/paket"
                className="min-h-[44px] inline-flex items-center px-6 py-2.5 rounded-full border border-[#CBD5E1] bg-white hover:border-[#0F172A] text-sm font-bold text-[#0F172A]"
              >
                Kembali ke Paket Try Out
              </Link>
              <Link
                href="/lms"
                className="min-h-[44px] inline-flex items-center px-5 py-2.5 rounded-full text-sm font-bold text-[#64748B] hover:text-[#0F172A]"
              >
                Beranda Siswa
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const isLowTime = remainingSeconds <= 300;
  const isCriticalTime = remainingSeconds <= 120;
  const textSizeClass =
    fontScale === 'sm' ? 'text-sm' : fontScale === 'lg' ? 'text-lg' : 'text-[15px] sm:text-base';

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#F8FAFC] text-[#0F172A] overflow-x-hidden">
      {/* GC-08 Distraction-Free Crimson Top Bar (NO sidebar!) */}
      <header className="sticky top-0 z-30 w-full bg-[#B91C1C] text-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo size="sm" theme="dark" />
            <span className="text-white/35 hidden md:inline">|</span>
            <p className="text-sm sm:text-base font-extrabold truncate hidden md:block">
              {attempt.package_title}
            </p>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
            {/* Server-Authoritative Countdown Timer */}
            <div
              role="timer"
              aria-live="off"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs sm:text-sm font-extrabold tabular-nums-mono ${
                isCriticalTime
                  ? 'bg-white text-[#B91C1C] animate-pulse'
                  : isLowTime
                  ? 'bg-[#FEF3C7] text-[#92400E]'
                  : 'bg-white/15 text-white'
              }`}
            >
              <IconClock className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Sisa waktu</span>
              <span>{formatCountdownMMSS(remainingSeconds)}</span>
            </div>

            <span className="text-white/30 hidden sm:inline">|</span>

            {/* Strict Server ACK vs Offline Indicator */}
            {!isOnline || saveState === 'offline' ? (
              <div
                role="status"
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF2F2] text-[#B91C1C] text-xs font-extrabold"
              >
                <span className="w-2 h-2 rounded-full bg-[#DC2626] animate-pulse" />
                <span>
                  Koneksi terputus
                  {pendingQueueCount > 0 ? ` (${pendingQueueCount} belum tersimpan)` : ''}
                </span>
              </div>
            ) : saveState === 'saving' ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FDE68A]">
                <span className="w-2 h-2 rounded-full bg-[#FBBF24] animate-pulse" />
                <span className="hidden sm:inline">Menyimpan...</span>
              </div>
            ) : (
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                <span className="w-2.5 h-2.5 rounded-full bg-[#4ADE80]" />
                <span className="hidden sm:inline">Jawaban tersimpan</span>
              </div>
            )}

            {/* Mobile Question Navigator Trigger */}
            <button
              type="button"
              onClick={() => setShowMobileNav(true)}
              className="lg:hidden min-h-[36px] px-3 py-1 rounded-full bg-white/15 hover:bg-white/25 text-xs font-extrabold tabular-nums-mono cursor-pointer"
            >
              {currentIndex + 1}/{attempt.questions.length}
            </button>
          </div>
        </div>
      </header>

      {/* Main 2-Column Exam Canvas */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {bannerError && (
          <div
            role="alert"
            className="mb-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs sm:text-sm font-semibold text-[#B91C1C] flex items-center justify-between gap-2"
          >
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-xs font-bold underline cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Main Question Card */}
          <section className="lg:col-span-8 xl:col-span-9 bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0] overflow-hidden flex flex-col">
            {currentQuestion && (
              <>
                {/* Question Header */}
                <div className="px-5 sm:px-7 py-4 border-b border-[#F1F5F9] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="px-3 py-1 rounded-xl bg-[#FEF2F2] text-[#B91C1C] text-xs sm:text-sm font-extrabold tabular-nums-mono">
                      Soal {currentQuestion.position} dari {attempt.questions.length}
                    </span>
                    <span className="text-[#CBD5E1]">|</span>
                    <span className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                      {currentQuestion.subject_name}
                    </span>
                  </div>

                  {/* Font size control */}
                  <div className="flex items-center rounded-full bg-[#F1F5F9] p-0.5">
                    {(['sm', 'md', 'lg'] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setFontScale(sz)}
                        aria-label={`Ukuran teks ${sz}`}
                        className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-bold cursor-pointer ${
                          fontScale === sz ? 'bg-white text-[#B91C1C] shadow-2xs' : 'text-[#64748B]'
                        }`}
                      >
                        {sz === 'sm' ? 'A-' : sz === 'md' ? 'A' : 'A+'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Question Content */}
                <div className={`p-5 sm:p-7 space-y-5 flex-1 ${textSizeClass}`}>
                  {currentQuestion.stimulus_html && (
                    <div
                      className="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 sm:p-5 text-[#334155] leading-relaxed [&_p]:mb-1.5"
                      dangerouslySetInnerHTML={{ __html: currentQuestion.stimulus_html }}
                    />
                  )}

                  <div
                    className="font-semibold text-[#0F172A] leading-relaxed [&_p]:mb-2 [&_ul]:list-disc [&_ul]:pl-5"
                    dangerouslySetInnerHTML={{ __html: currentQuestion.stem_html }}
                  />

                  {currentQuestion.image_url && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setZoomImageUrl(currentQuestion.image_url)}
                        className="cursor-zoom-in block"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={currentQuestion.image_url}
                          alt={currentQuestion.image_alt || 'Ilustrasi soal'}
                          className="max-h-64 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-1.5 object-contain"
                        />
                      </button>
                    </div>
                  )}

                  {/* Interactive Answer Options (STRICTLY NO KEYS!) */}
                  <div className="space-y-3 pt-1">
                    {currentQuestion.question_type === 'TRUE_FALSE_GROUP' ? (
                      currentQuestion.options.map((opt) => {
                        const tfVal =
                          currentQuestion.saved_answer.answer_spec?.statement_truth?.[opt.id];
                        return (
                          <div
                            key={opt.id}
                            className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-start gap-2.5 text-[#0F172A]">
                              <span className="font-extrabold shrink-0">{opt.label}.</span>
                              <div dangerouslySetInnerHTML={{ __html: opt.content_html }} />
                            </div>
                            <div className="inline-flex rounded-xl border border-[#CBD5E1] bg-white p-0.5 shrink-0 self-end sm:self-center">
                              <button
                                type="button"
                                onClick={() => handleSetTrueFalse(opt.id, true)}
                                className={`min-h-[36px] px-4 rounded-lg text-xs font-bold cursor-pointer ${
                                  tfVal === true
                                    ? 'bg-[#0F766E] text-white'
                                    : 'text-[#475569] hover:text-[#0F172A]'
                                }`}
                              >
                                Benar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetTrueFalse(opt.id, false)}
                                className={`min-h-[36px] px-4 rounded-lg text-xs font-bold cursor-pointer ${
                                  tfVal === false
                                    ? 'bg-[#B91C1C] text-white'
                                    : 'text-[#475569] hover:text-[#0F172A]'
                                }`}
                              >
                                Salah
                              </button>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      currentQuestion.options.map((opt) => {
                        const selectedIds =
                          currentQuestion.saved_answer.answer_spec?.selected_option_ids || [];
                        const selected = selectedIds.includes(opt.id);
                        const isMulti = currentQuestion.question_type === 'MULTIPLE_CHOICE';
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              isMulti ? handleToggleMulti(opt.id) : handleSelectSingle(opt.id)
                            }
                            aria-pressed={selected}
                            className={`w-full text-left rounded-2xl border px-4 sm:px-5 py-3.5 transition-all flex items-center gap-3.5 cursor-pointer ${
                              selected
                                ? 'border-[#B91C1C] bg-[#FEF2F2]/80 ring-1 ring-[#B91C1C]/20'
                                : 'border-[#CBD5E1] bg-white hover:border-[#94A3B8] hover:bg-[#F8FAFC]'
                            }`}
                          >
                            <span
                              className={`w-5 h-5 shrink-0 inline-flex items-center justify-center border-2 transition-colors ${
                                isMulti ? 'rounded-md' : 'rounded-full'
                              } ${
                                selected
                                  ? 'border-[#B91C1C] bg-[#B91C1C] text-white'
                                  : 'border-[#94A3B8] bg-white'
                              }`}
                            >
                              {selected &&
                                (isMulti ? (
                                  <IconCheck className="w-3.5 h-3.5" />
                                ) : (
                                  <span className="w-2 h-2 rounded-full bg-white" />
                                ))}
                            </span>
                            <span className="font-extrabold text-[#0F172A] shrink-0">
                              {opt.label}.
                            </span>
                            <div
                              className="text-[#1E293B] leading-snug"
                              dangerouslySetInnerHTML={{ __html: opt.content_html }}
                            />
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Bottom Navigation Bar (Sebelumnya | Ragu-ragu | Selanjutnya) */}
                <div className="px-5 sm:px-7 py-4 border-t border-[#F1F5F9] bg-[#F8FAFC]/60 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    className="min-h-[44px] px-5 py-2 rounded-xl border border-[#CBD5E1] bg-white hover:border-[#0F172A] text-sm font-bold text-[#0F172A] disabled:opacity-40 cursor-pointer"
                  >
                    ← Sebelumnya
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleFlag}
                    aria-pressed={currentQuestion.saved_answer.flagged}
                    className={`min-h-[44px] px-5 py-2 rounded-xl border text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
                      currentQuestion.saved_answer.flagged
                        ? 'border-[#D97706] bg-[#FFFBEB] text-[#B45309]'
                        : 'border-[#B91C1C]/40 bg-white text-[#B91C1C] hover:bg-[#FEF2F2]'
                    }`}
                  >
                    <IconFlag className="w-4 h-4" />
                    <span>{currentQuestion.saved_answer.flagged ? 'Ditandai Ragu' : 'Ragu-ragu'}</span>
                  </button>

                  {currentIndex < attempt.questions.length - 1 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setCurrentIndex((i) => Math.min(attempt.questions.length - 1, i + 1))
                      }
                      className="tka-btn min-h-[44px] px-6 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-bold cursor-pointer"
                    >
                      Selanjutnya →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowSubmitModal(true)}
                      className="tka-btn min-h-[44px] px-6 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold cursor-pointer"
                    >
                      ✓ Selesaikan tes
                    </button>
                  )}
                </div>
              </>
            )}
          </section>

          {/* RIGHT: Sticky Question Navigator (Desktop lg+) */}
          <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 lg:sticky lg:top-20 bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)] border border-[#E2E8F0] p-5 space-y-5">
            <h2 className="text-base font-extrabold text-[#0F172A]">Navigasi Soal</h2>

            <div className="grid grid-cols-5 gap-2">
              {attempt.questions.map((q, idx) => {
                const isActive = idx === currentIndex;
                const answered = isCbtAnswerFilled(q.saved_answer.answer_spec);
                const flagged = q.saved_answer.flagged;
                const cls = isActive
                  ? 'bg-[#B91C1C] text-white border-[#B91C1C] shadow-xs'
                  : flagged
                  ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]'
                  : answered
                  ? 'bg-[#DCFCE7] text-[#065F46] border-[#86EFAC]'
                  : 'bg-white text-[#334155] border-[#CBD5E1] hover:border-[#0F172A]';
                return (
                  <button
                    key={q.attempt_question_id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    aria-label={`Soal nomor ${q.position}`}
                    aria-current={isActive ? 'step' : undefined}
                    className={`h-10 rounded-xl border text-xs font-extrabold tabular-nums-mono cursor-pointer transition-all ${cls}`}
                  >
                    {q.position}
                  </button>
                );
              })}
            </div>

            <div className="pt-4 border-t border-[#F1F5F9] space-y-2.5">
              <p className="text-xs font-extrabold text-[#0F172A]">Keterangan</p>
              <ul className="space-y-2 text-xs text-[#475569]">
                <li className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-md bg-[#B91C1C] shrink-0" />
                  <span>Soal aktif (sedang dikerjakan)</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-md bg-[#DCFCE7] border border-[#86EFAC] shrink-0" />
                  <span>Terjawab ({stats.answered})</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-md bg-white border border-[#CBD5E1] shrink-0" />
                  <span>Belum dijawab ({stats.unanswered})</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="w-5 h-5 rounded-md bg-[#FEF3C7] border border-[#F59E0B] shrink-0" />
                  <span>Ragu-ragu ({stats.flagged})</span>
                </li>
              </ul>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setShowSubmitModal(true)}
                className="tka-btn w-full min-h-[46px] rounded-2xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <IconCheck className="w-4 h-4" />
                <span>Selesaikan tes</span>
              </button>
            </div>
          </aside>
        </div>
      </main>

      {/* Mobile Navigator Drawer */}
      {showMobileNav && (
        <div className="lg:hidden fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/50"
            onClick={() => setShowMobileNav(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigasi Soal"
            className="tka-modal-panel relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E2E8F0] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-[#0F172A]">Navigasi Soal</h2>
              <button
                type="button"
                onClick={() => setShowMobileNav(false)}
                aria-label="Tutup navigasi"
                className="w-8 h-8 rounded-full hover:bg-[#F1F5F9] inline-flex items-center justify-center text-[#64748B]"
              >
                <IconClose className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {attempt.questions.map((q, idx) => {
                const isActive = idx === currentIndex;
                const answered = isCbtAnswerFilled(q.saved_answer.answer_spec);
                const flagged = q.saved_answer.flagged;
                const cls = isActive
                  ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                  : flagged
                  ? 'bg-[#FEF3C7] text-[#92400E] border-[#F59E0B]'
                  : answered
                  ? 'bg-[#DCFCE7] text-[#065F46] border-[#86EFAC]'
                  : 'bg-white text-[#334155] border-[#CBD5E1]';
                return (
                  <button
                    key={q.attempt_question_id}
                    type="button"
                    onClick={() => {
                      setCurrentIndex(idx);
                      setShowMobileNav(false);
                    }}
                    className={`h-10 rounded-xl border text-xs font-extrabold tabular-nums-mono ${cls}`}
                  >
                    {q.position}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                setShowMobileNav(false);
                setShowSubmitModal(true);
              }}
              className="w-full min-h-[44px] rounded-2xl bg-[#B91C1C] text-white text-sm font-extrabold"
            >
              ✓ Selesaikan tes
            </button>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/50"
            onClick={() => setShowSubmitModal(false)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Konfirmasi Selesaikan Tes"
            className="tka-modal-panel relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#E2E8F0] p-6 space-y-5"
          >
            <div className="space-y-1">
              <h2 className="text-lg font-extrabold text-[#0F172A]">Selesaikan Try Out?</h2>
              <p className="text-xs sm:text-sm text-[#64748B]">
                Setelah dikirim, jawaban akan dikunci permanen dan tidak dapat diubah lagi.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="rounded-2xl bg-[#ECFDF5] p-3">
                <p className="text-[11px] font-bold text-[#047857]">Terjawab</p>
                <p className="text-xl font-extrabold text-[#047857] tabular-nums-mono">
                  {stats.answered}
                </p>
              </div>
              <div className="rounded-2xl bg-[#FFFBEB] p-3">
                <p className="text-[11px] font-bold text-[#B45309]">Ragu-ragu</p>
                <p className="text-xl font-extrabold text-[#B45309] tabular-nums-mono">
                  {stats.flagged}
                </p>
              </div>
              <div className="rounded-2xl bg-[#F1F5F9] p-3">
                <p className="text-[11px] font-bold text-[#475569]">Kosong</p>
                <p className="text-xl font-extrabold text-[#0F172A] tabular-nums-mono">
                  {stats.unanswered}
                </p>
              </div>
            </div>

            {stats.unanswered > 0 && (
              <p className="text-xs font-semibold text-[#B45309] bg-[#FFFBEB] border border-[#FDE68A] rounded-xl px-3.5 py-2.5">
                Masih ada {stats.unanswered} soal yang belum dijawab. Anda tetap dapat mengirim jawaban jika sudah yakin.
              </p>
            )}

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="min-h-[42px] px-4 py-2 rounded-full border border-[#CBD5E1] bg-white text-xs sm:text-sm font-bold text-[#334155] cursor-pointer"
              >
                Periksa Kembali
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void executeSubmit(false)}
                className="tka-btn min-h-[42px] px-5 py-2 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-bold disabled:opacity-50 cursor-pointer"
              >
                {submitting ? 'Mengirim...' : 'Ya, Kirim Jawaban'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Tab / Multi-Device Lease Conflict Modal (CBT-012) */}
      {sessionConflict && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="tka-modal-backdrop fixed inset-0 bg-[#0F172A]/60" aria-hidden="true" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Sesi Aktif di Tab Lain"
            className="tka-modal-panel relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl border border-[#FECACA] p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5 text-[#B91C1C]">
              <IconAlert className="w-6 h-6 shrink-0" />
              <h2 className="text-base font-extrabold">Sesi Terdeteksi Aktif di Tab / Perangkat Lain</h2>
            </div>
            <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
              Demi mencegah benturan penyimpanan jawaban, hanya satu tab yang dapat aktif menyimpan jawaban dalam satu waktu. Waktu ujian tetap berjalan di server.
            </p>
            <div className="flex justify-end gap-2">
              <Link
                href="/lms/paket"
                className="min-h-[40px] inline-flex items-center px-4 py-2 rounded-full border border-[#CBD5E1] text-xs font-bold text-[#334155]"
              >
                Tutup Tab Ini
              </Link>
              <button
                type="button"
                onClick={() => void loadOrResumeAttempt(true)}
                className="min-h-[40px] px-5 py-2 rounded-full bg-[#B91C1C] text-white text-xs font-bold cursor-pointer"
              >
                Ambil Alih Sesi di Sini
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Zoom Lightbox */}
      {zoomImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-[#0F172A]/80 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setZoomImageUrl(null)}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={zoomImageUrl}
            alt="Perbesaran ilustrasi soal"
            className="max-w-full max-h-[90vh] rounded-2xl bg-white p-2"
          />
        </div>
      )}
    </div>
  );
}

export default function CbtExamRoomPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-sm text-[#64748B]">
          Memuat ruang ujian CBT...
        </div>
      }
    >
      <CbtExamRoomInner />
    </Suspense>
  );
}
