'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { buildStudentAIProfile, generateAdaptiveExamPackage } from '@/lib/ai-engine';
import {
  apiGetMe,
  apiLogin,
  apiLogout,
  apiLogoutAll,
  apiRegister,
  apiSwitchContext,
  mapBackendUser,
  saveAuthToken,
  type AuthContextDTO,
} from '@/lib/api';
import {
  authenticateUser,
  clearExamDraft,
  createInitialSeedStore,
  deleteClassroom,
  deleteExam,
  deleteQuestion,
  deleteVoucher,
  importQuestionsFromJson,
  loadSessionUserId,
  loadStore,
  registerUser,
  resetStore,
  saveSessionUserId,
  saveStore,
  submitExamAttempt,
  updateUserAccount,
  upsertClassroom,
  upsertExam,
  upsertQuestion,
  upsertSubject,
  upsertVoucher,
  type RegisterPayload,
} from '@/lib/store';
import type {
  AttemptRecord,
  ClassroomRecord,
  ExamPackage,
  Question,
  StudentAIProfile,
  Subject,
  TKAStoreData,
  UserAccount,
  UserAnswer,
  VoucherRecord,
} from '@/types/tka';

interface ClientSnapshot {
  ready: boolean;
  store: TKAStoreData;
  sessionUserId: string | null;
}

const SERVER_SNAPSHOT: ClientSnapshot = {
  ready: false,
  store: createInitialSeedStore(),
  sessionUserId: null,
};

let clientSnapshotCache: ClientSnapshot | null = null;
const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((fn) => fn());
}

function getClientSnapshot(): ClientSnapshot {
  if (!clientSnapshotCache) {
    const loaded = loadStore();
    const savedUid = loadSessionUserId();
    const validUid =
      savedUid && loaded.users.some((u) => u.id === savedUid && u.active) ? savedUid : null;
    clientSnapshotCache = {
      ready: true,
      store: loaded,
      sessionUserId: validUid,
    };
  }
  return clientSnapshotCache;
}

function getServerSnapshot(): ClientSnapshot {
  return SERVER_SNAPSHOT;
}

function subscribe(callback: () => void): () => void {
  listeners.add(callback);
  return () => {
    listeners.delete(callback);
  };
}

function updateClientSnapshot(patch: Partial<ClientSnapshot>) {
  const prev = getClientSnapshot();
  clientSnapshotCache = { ...prev, ...patch };
  emitChange();
}

interface TKAContextValue {
  ready: boolean;
  store: TKAStoreData;
  currentUser: UserAccount | null;
  authContext: AuthContextDTO | null;
  login: (email: string, password: string) => { ok: true; user: UserAccount } | { ok: false; error: string };
  loginWithBackend: (
    email: string,
    password: string,
    rememberMe?: boolean
  ) => Promise<
    | { ok: true; user: UserAccount; source: 'postgres' | 'local'; nextRoute: string; context?: AuthContextDTO }
    | { ok: false; error: string }
  >;
  switchStudentContext: (studentId: string) => Promise<{ ok: true } | { ok: false; error: string }>;
  exitStudentContext: () => Promise<void>;
  loginAsDemoUser: (userId: string) => UserAccount | null;
  register: (
    payload: RegisterPayload
  ) => { ok: true; user: UserAccount } | { ok: false; error: string };
  registerWithBackend: (
    payload: RegisterPayload & { schoolName?: string; parentName?: string; parentConsent?: boolean }
  ) => Promise<{ ok: true; user: UserAccount; source: 'postgres' | 'local' } | { ok: false; error: string }>;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  resetDemoData: () => void;
  saveQuestion: (q: Question) => void;
  removeQuestion: (id: string) => void;
  importQuestions: (jsonText: string) => { ok: true; addedCount: number } | { ok: false; error: string };
  saveExam: (exam: ExamPackage) => void;
  removeExam: (id: string) => void;
  recordAttempt: (params: {
    exam: ExamPackage;
    answers: Record<string, UserAnswer>;
    startedAt: string;
    durationUsedSeconds: number;
  }) => AttemptRecord | null;
  createAdaptivePractice: (targetCount?: number) => ExamPackage | null;
  getStudentProfile: (userId: string) => StudentAIProfile | null;
  patchUser: (
    userId: string,
    patch: Partial<Pick<UserAccount, 'name' | 'role' | 'active' | 'jenjang' | 'kelas' | 'chosenSubjectIds'>>
  ) => void;
  createStaffOrStudent: (
    payload: RegisterPayload
  ) => { ok: true; user: UserAccount } | { ok: false; error: string };
  saveClassroom: (c: ClassroomRecord) => void;
  removeClassroom: (id: string) => void;
  saveSubject: (s: Subject) => void;
  saveVoucher: (v: VoucherRecord) => void;
  removeVoucher: (id: string) => void;
}

const TKAContext = createContext<TKAContextValue | null>(null);

export function TKAProvider({ children }: { children: React.ReactNode }) {
  const snapshot = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);
  const { ready, store, sessionUserId } = snapshot;
  const [authContext, setAuthContext] = useState<AuthContextDTO | null>(null);

  const syncContextToLocalStore = useCallback((ctx: AuthContextDTO) => {
    const mapped = mapBackendUser(ctx.user);
    if (ctx.active_student) {
      mapped.name = ctx.active_student.full_name;
      mapped.jenjang =
        ctx.active_student.level_code === 'SD'
          ? 'SD'
          : ctx.active_student.level_code === 'SMP'
            ? 'SMP'
            : 'SMA_SMK';
      mapped.kelas = ctx.active_student.grade_name;
    }
    const prev = getClientSnapshot().store;
    const exists = prev.users.some((u) => u.id === mapped.id);
    const nextUsers = exists
      ? prev.users.map((u) => (u.id === mapped.id ? mapped : u))
      : [mapped, ...prev.users];
    const nextStore: TKAStoreData = { ...prev, users: nextUsers };
    saveStore(nextStore);
    saveSessionUserId(mapped.id);
    updateClientSnapshot({ store: nextStore, sessionUserId: mapped.id });
    setAuthContext(ctx);
    return mapped;
  }, []);

  useEffect(() => {
    let active = true;
    apiGetMe().then((res) => {
      if (!active) return;
      if (res.kind === 'ok') {
        syncContextToLocalStore(res.data);
      } else if (res.kind === 'http_error' && res.status === 401) {
        // Real backend is online and rejected stale/expired session -> clear local ghost session
        saveAuthToken(null);
        saveSessionUserId(null);
        updateClientSnapshot({ sessionUserId: null });
        setAuthContext(null);
      }
    });
    return () => {
      active = false;
    };
  }, [syncContextToLocalStore]);

  const commitStore = useCallback((next: TKAStoreData) => {
    saveStore(next);
    updateClientSnapshot({ store: next });
  }, []);

  const currentUser = useMemo(() => {
    if (!sessionUserId) return null;
    return store.users.find((u) => u.id === sessionUserId && u.active) ?? null;
  }, [sessionUserId, store.users]);

  const login = useCallback(
    (email: string, password: string) => {
      const res = authenticateUser(store, email, password);
      if (!res.ok) return res;
      saveSessionUserId(res.user.id);
      updateClientSnapshot({ sessionUserId: res.user.id });
      return res;
    },
    [store]
  );

  const loginWithBackend = useCallback(
    async (email: string, password: string, rememberMe = false) => {
      const remote = await apiLogin(email, password, rememberMe);
      if (remote.kind === 'ok') {
        if (remote.data.access_token) {
          saveAuthToken(remote.data.access_token);
        }
        const mapped = syncContextToLocalStore(remote.data);
        return {
          ok: true as const,
          user: mapped,
          source: 'postgres' as const,
          nextRoute: remote.data.next_route,
          context: remote.data,
        };
      }
      if (remote.kind === 'http_error') {
        return { ok: false as const, error: remote.detail };
      }
      // Backend offline -> graceful fallback to local store
      const localRes = login(email, password);
      if (!localRes.ok) return localRes;
      return {
        ok: true as const,
        user: localRes.user,
        source: 'local' as const,
        nextRoute: localRes.user.role === 'murid' ? '/lms' : '/cms',
      };
    },
    [login, syncContextToLocalStore]
  );

  const switchStudentContext = useCallback(
    async (studentId: string) => {
      const res = await apiSwitchContext({ student_id: studentId });
      if (res.kind === 'ok') {
        syncContextToLocalStore(res.data);
        return { ok: true as const };
      }
      if (res.kind === 'http_error') {
        return { ok: false as const, error: res.detail };
      }
      return { ok: false as const, error: 'Tidak dapat terhubung ke server.' };
    },
    [syncContextToLocalStore]
  );

  const exitStudentContext = useCallback(async () => {
    const res = await apiSwitchContext({ clear_student: true });
    if (res.kind === 'ok') {
      syncContextToLocalStore(res.data);
    }
  }, [syncContextToLocalStore]);

  const loginAsDemoUser = useCallback(
    (userId: string) => {
      const found = store.users.find((u) => u.id === userId && u.active) ?? null;
      if (!found) return null;
      saveSessionUserId(found.id);
      updateClientSnapshot({ sessionUserId: found.id });
      return found;
    },
    [store.users]
  );

  const register = useCallback(
    (payload: RegisterPayload) => {
      const res = registerUser(store, payload);
      if (!res.ok) return res;
      saveStore(res.nextStore);
      saveSessionUserId(res.user.id);
      updateClientSnapshot({ store: res.nextStore, sessionUserId: res.user.id });
      return { ok: true as const, user: res.user };
    },
    [store]
  );

  const registerWithBackend = useCallback(
    async (
      payload: RegisterPayload & { schoolName?: string; parentName?: string; parentConsent?: boolean }
    ) => {
      const remote = await apiRegister({
        name: payload.name,
        email: payload.email,
        password: payload.password,
        nisn: payload.nisn,
        jenjang: payload.jenjang,
        kelas: payload.kelas,
        school_name: payload.schoolName,
        chosen_subject_ids: payload.chosenSubjectIds,
        parent_name: payload.parentName,
        parent_consent: payload.parentConsent,
      });

      if (remote.kind === 'ok') {
        if (remote.data.access_token) {
          saveAuthToken(remote.data.access_token);
        }
        const mapped = syncContextToLocalStore(remote.data);
        return { ok: true as const, user: mapped, source: 'postgres' as const };
      }
      if (remote.kind === 'http_error') {
        return { ok: false as const, error: remote.detail };
      }
      // Backend offline -> graceful fallback to local demo store
      const localRes = register(payload);
      if (!localRes.ok) return localRes;
      return { ok: true as const, user: localRes.user, source: 'local' as const };
    },
    [register, store]
  );

  const createStaffOrStudent = useCallback(
    (payload: RegisterPayload) => {
      const res = registerUser(store, payload);
      if (!res.ok) return res;
      commitStore(res.nextStore);
      return { ok: true as const, user: res.user };
    },
    [commitStore, store]
  );

  const logout = useCallback(async () => {
    await apiLogout();
    saveSessionUserId(null);
    setAuthContext(null);
    updateClientSnapshot({ sessionUserId: null });
  }, []);

  const logoutAll = useCallback(async () => {
    await apiLogoutAll();
    saveSessionUserId(null);
    setAuthContext(null);
    updateClientSnapshot({ sessionUserId: null });
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = resetStore();
    const nextUid =
      sessionUserId && fresh.users.some((u) => u.id === sessionUserId) ? sessionUserId : null;
    if (!nextUid) {
      saveSessionUserId(null);
    }
    updateClientSnapshot({ store: fresh, sessionUserId: nextUid });
  }, [sessionUserId]);

  const saveQuestion = useCallback(
    (q: Question) => {
      commitStore(upsertQuestion(store, q));
    },
    [commitStore, store]
  );

  const removeQuestion = useCallback(
    (id: string) => {
      commitStore(deleteQuestion(store, id));
    },
    [commitStore, store]
  );

  const importQuestions = useCallback(
    (jsonText: string) => {
      const res = importQuestionsFromJson(store, jsonText, currentUser?.id ?? 'user-guru-1');
      if (!res.ok) return res;
      commitStore(res.nextStore);
      return { ok: true as const, addedCount: res.addedCount };
    },
    [commitStore, currentUser?.id, store]
  );

  const saveExam = useCallback(
    (exam: ExamPackage) => {
      commitStore(upsertExam(store, exam));
    },
    [commitStore, store]
  );

  const removeExam = useCallback(
    (id: string) => {
      commitStore(deleteExam(store, id));
    },
    [commitStore, store]
  );

  const recordAttempt = useCallback(
    (params: {
      exam: ExamPackage;
      answers: Record<string, UserAnswer>;
      startedAt: string;
      durationUsedSeconds: number;
    }) => {
      if (!currentUser) return null;
      const { attempt, nextStore } = submitExamAttempt(store, {
        userId: currentUser.id,
        ...params,
      });
      commitStore(nextStore);
      clearExamDraft(currentUser.id, params.exam.id);
      return attempt;
    },
    [commitStore, currentUser, store]
  );

  const getStudentProfile = useCallback(
    (userId: string) => {
      return buildStudentAIProfile(userId, store.attempts, store.subjects);
    },
    [store.attempts, store.subjects]
  );

  const createAdaptivePractice = useCallback(
    (targetCount = 8) => {
      if (!currentUser) return null;
      const profile = buildStudentAIProfile(currentUser.id, store.attempts, store.subjects);
      if (!profile) return null;
      const adaptiveExam = generateAdaptiveExamPackage(
        currentUser,
        profile,
        store.questions,
        store.subjects,
        store.attempts,
        targetCount
      );
      commitStore(upsertExam(store, adaptiveExam));
      return adaptiveExam;
    },
    [commitStore, currentUser, store]
  );

  const patchUser = useCallback(
    (
      userId: string,
      patch: Partial<Pick<UserAccount, 'name' | 'role' | 'active' | 'jenjang' | 'kelas' | 'chosenSubjectIds'>>
    ) => {
      commitStore(updateUserAccount(store, userId, patch));
    },
    [commitStore, store]
  );

  const saveClassroom = useCallback(
    (c: ClassroomRecord) => {
      commitStore(upsertClassroom(store, c));
    },
    [commitStore, store]
  );

  const removeClassroom = useCallback(
    (id: string) => {
      commitStore(deleteClassroom(store, id));
    },
    [commitStore, store]
  );

  const saveSubject = useCallback(
    (s: Subject) => {
      commitStore(upsertSubject(store, s));
    },
    [commitStore, store]
  );

  const saveVoucher = useCallback(
    (v: VoucherRecord) => {
      commitStore(upsertVoucher(store, v));
    },
    [commitStore, store]
  );

  const removeVoucher = useCallback(
    (id: string) => {
      commitStore(deleteVoucher(store, id));
    },
    [commitStore, store]
  );

  const value: TKAContextValue = {
    ready,
    store,
    currentUser,
    authContext,
    login,
    loginWithBackend,
    switchStudentContext,
    exitStudentContext,
    loginAsDemoUser,
    register,
    registerWithBackend,
    logout,
    logoutAll,
    resetDemoData,
    saveQuestion,
    removeQuestion,
    importQuestions,
    saveExam,
    removeExam,
    recordAttempt,
    createAdaptivePractice,
    getStudentProfile,
    patchUser,
    createStaffOrStudent,
    saveClassroom,
    removeClassroom,
    saveSubject,
    saveVoucher,
    removeVoucher,
  };

  return <TKAContext.Provider value={value}>{children}</TKAContext.Provider>;
}

export function useTKA(): TKAContextValue {
  const ctx = useContext(TKAContext);
  if (!ctx) {
    throw new Error('useTKA harus dipanggil di dalam TKAProvider.');
  }
  return ctx;
}
