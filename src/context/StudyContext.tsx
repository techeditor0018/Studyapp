import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { apiFetch } from '../lib/api';
import {
  auth,
  db,
  handleFirestoreError,
  isTransientOfflineError,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebase';
import {
  calculateStudyStreak,
  makeSafeDocId,
} from '../utils/studyLogic';
import type {
  AiProviderPublic,
  AiRoutingPreferences,
  ChapterItem,
  DownloadJobItem,
  EvaluationItem,
  FocusMode,
  FocusSessionItem,
  LibraryDocumentItem,
  MistakeEntryItem,
  NavSection,
  StudentClass,
  StudyMaterialItem,
  StudyTaskItem,
  SubjectItem,
  TestAttemptItem,
  UserProfile,
} from '../types';

const DEFAULT_AI_PREFS: AiRoutingPreferences = {
  tutorModel: 'builtin-gemini',
  pdfModel: 'builtin-gemini',
  studioModel: 'builtin-gemini',
  examinerModel: 'builtin-gemini',
  fallbackEnabled: true,
  fallbackModel: 'builtin-gemini',
  compareMode: false,
  compareSecondaryModel: '',
};

function normalizeAiPrefs(raw?: Partial<AiRoutingPreferences>): AiRoutingPreferences {
  const cleanId = (val?: string) =>
    !val || val === 'builtin-inferway' ? 'builtin-gemini' : val;
  return {
    ...DEFAULT_AI_PREFS,
    ...raw,
    tutorModel: cleanId(raw?.tutorModel),
    pdfModel: cleanId(raw?.pdfModel),
    studioModel: cleanId(raw?.studioModel),
    examinerModel: cleanId(raw?.examinerModel),
    fallbackModel: cleanId(raw?.fallbackModel),
    compareSecondaryModel:
      raw?.compareSecondaryModel === 'builtin-inferway'
        ? ''
        : raw?.compareSecondaryModel ?? '',
  };
}

const DEFAULT_PROFILE: UserProfile = {
  ownerId: 'local',
  displayName: 'Student',
  email: 'local@workspace',
  studentClass: '12',
  board: 'CBSE',
  subjects: ['Physics', 'Chemistry', 'Mathematics', 'English Core'],
  goals: 'Score 95%+ in Class 12 CBSE Board Exams',
  dailyHours: 5,
  preferences: 'Simple step-by-step explanations with board keywords and NCERT derivations.',
  weakTopics: [],
  completedChapters: [],
  studyStreak: 0,
};

interface TimerState {
  running: boolean;
  mode: FocusMode;
  subjectName: string;
  targetSec: number;
  elapsedSec: number;
  floatingVisible: boolean;
  startedAtIso: string | null;
}

interface ToastMessage {
  id: string;
  kind: 'info' | 'success' | 'error';
  text: string;
}

interface StudyContextValue {
  user: User | null;
  authReady: boolean;
  isLocalMode: boolean;
  enterLocalMode: () => void;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;

  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;

  profile: UserProfile;
  updateProfile: (patch: Partial<UserProfile>) => Promise<void>;

  subjects: SubjectItem[];
  addSubject: (item: Omit<SubjectItem, 'id' | 'ownerId'>) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;

  chapters: ChapterItem[];
  addChapter: (item: Omit<ChapterItem, 'id' | 'ownerId'>) => Promise<void>;
  updateChapter: (id: string, patch: Partial<ChapterItem>) => Promise<void>;
  deleteChapter: (id: string) => Promise<void>;
  importChaptersBatch: (items: Array<Omit<ChapterItem, 'id' | 'ownerId'>>) => Promise<number>;

  tasks: StudyTaskItem[];
  addTask: (item: Omit<StudyTaskItem, 'id' | 'ownerId'>) => Promise<void>;
  updateTask: (id: string, patch: Partial<StudyTaskItem>) => Promise<void>;
  deleteTask: (id: string) => Promise<void>;

  sessions: FocusSessionItem[];
  recordSession: (item: Omit<FocusSessionItem, 'id' | 'ownerId'>) => Promise<void>;

  materials: StudyMaterialItem[];
  saveMaterial: (item: Omit<StudyMaterialItem, 'id' | 'ownerId'>) => Promise<StudyMaterialItem>;
  updateMaterial: (id: string, patch: Partial<StudyMaterialItem>) => Promise<void>;
  deleteMaterial: (id: string) => Promise<void>;

  documents: LibraryDocumentItem[];
  addDocument: (item: Omit<LibraryDocumentItem, 'id' | 'ownerId'>) => Promise<LibraryDocumentItem>;
  updateDocument: (id: string, patch: Partial<LibraryDocumentItem>) => Promise<void>;
  deleteDocument: (id: string) => Promise<void>;

  downloadJobs: DownloadJobItem[];
  addDownloadJob: (item: Omit<DownloadJobItem, 'id' | 'ownerId'>) => Promise<DownloadJobItem>;
  updateDownloadJob: (id: string, patch: Partial<DownloadJobItem>) => Promise<void>;
  deleteDownloadJob: (id: string) => Promise<void>;

  testAttempts: TestAttemptItem[];
  saveTestAttempt: (item: Omit<TestAttemptItem, 'id' | 'ownerId'>) => Promise<TestAttemptItem>;

  mistakes: MistakeEntryItem[];
  addMistake: (item: Omit<MistakeEntryItem, 'id' | 'ownerId'>) => Promise<void>;
  updateMistake: (id: string, patch: Partial<MistakeEntryItem>) => Promise<void>;
  deleteMistake: (id: string) => Promise<void>;

  evaluations: EvaluationItem[];
  saveEvaluation: (item: Omit<EvaluationItem, 'id' | 'ownerId'>) => Promise<void>;

  providers: AiProviderPublic[];
  refreshProviders: () => Promise<void>;
  setProviders: React.Dispatch<React.SetStateAction<AiProviderPublic[]>>;
  aiPrefs: AiRoutingPreferences;
  updateAiPrefs: (patch: Partial<AiRoutingPreferences>) => Promise<void>;

  storageUsage: { totalBytes: number; fileCount: number };
  refreshStorageUsage: () => Promise<void>;

  timer: TimerState;
  setTimer: React.Dispatch<React.SetStateAction<TimerState>>;

  dataLoading: boolean;
  toasts: ToastMessage[];
  notify: (text: string, kind?: 'info' | 'success' | 'error') => void;
  dismissToast: (id: string) => void;
  clearAllLearningMemory: () => Promise<void>;

  memorySummary: string;
}

const StudyContext = createContext<StudyContextValue | null>(null);

const LOCAL_KEY = 'studydesk_local_state_v1';

interface LocalSnapshot {
  profile: UserProfile;
  subjects: SubjectItem[];
  chapters: ChapterItem[];
  tasks: StudyTaskItem[];
  sessions: FocusSessionItem[];
  materials: StudyMaterialItem[];
  documents: LibraryDocumentItem[];
  downloadJobs: DownloadJobItem[];
  testAttempts: TestAttemptItem[];
  mistakes: MistakeEntryItem[];
  evaluations: EvaluationItem[];
  aiPrefs: AiRoutingPreferences;
}

function loadLocalSnapshot(): Partial<LocalSnapshot> {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    return raw ? (JSON.parse(raw) as Partial<LocalSnapshot>) : {};
  } catch {
    return {};
  }
}

export function StudyProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isLocalMode, setIsLocalMode] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' || localStorage.getItem('studydesk_local_mode') === '1';
  });

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('studydesk_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [subjects, setSubjects] = useState<SubjectItem[]>([]);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [tasks, setTasks] = useState<StudyTaskItem[]>([]);
  const [sessions, setSessions] = useState<FocusSessionItem[]>([]);
  const [materials, setMaterials] = useState<StudyMaterialItem[]>([]);
  const [documents, setDocuments] = useState<LibraryDocumentItem[]>([]);
  const [downloadJobs, setDownloadJobs] = useState<DownloadJobItem[]>([]);
  const [testAttempts, setTestAttempts] = useState<TestAttemptItem[]>([]);
  const [mistakes, setMistakes] = useState<MistakeEntryItem[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [providers, setProviders] = useState<AiProviderPublic[]>([]);
  const [aiPrefs, setAiPrefs] = useState<AiRoutingPreferences>(DEFAULT_AI_PREFS);
  const [storageUsage, setStorageUsage] = useState({ totalBytes: 0, fileCount: 0 });
  const [dataLoading, setDataLoading] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [timer, setTimer] = useState<TimerState>({
    running: false,
    mode: 'pomodoro',
    subjectName: 'Physics',
    targetSec: 25 * 60,
    elapsedSec: 0,
    floatingVisible: false,
    startedAtIso: null,
  });

  const notify = useCallback((text: string, kind: 'info' | 'success' | 'error' = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, kind, text }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Theme sync
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#161917' : '#F8F5EF');
    }
    localStorage.setItem('studydesk_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  // Persist local mode snapshot when not signed in
  useEffect(() => {
    if (!user && isLocalMode) {
      const snap: LocalSnapshot = {
        profile,
        subjects,
        chapters,
        tasks,
        sessions,
        materials,
        documents,
        downloadJobs,
        testAttempts,
        mistakes,
        evaluations,
        aiPrefs,
      };
      try {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(snap));
      } catch {
        // ignore quota errors
      }
    }
  }, [
    user, isLocalMode, profile, subjects, chapters, tasks, sessions,
    materials, documents, downloadJobs, testAttempts, mistakes, evaluations, aiPrefs,
  ]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (u) {
        setIsLocalMode(false);
        localStorage.removeItem('studydesk_local_mode');
      }
    });
    return unsub;
  }, []);

  const refreshProviders = useCallback(async () => {
    if (!user) return;
    try {
      const data = await apiFetch<{ providers: AiProviderPublic[] }>('/api/providers');
      setProviders(data.providers);
    } catch (err) {
      console.error('Failed to fetch providers:', err);
    }
  }, [user]);

  const refreshStorageUsage = useCallback(async () => {
    if (!user) {
      setStorageUsage({ totalBytes: 0, fileCount: 0 });
      return;
    }
    try {
      const data = await apiFetch<{ totalBytes: number; fileCount: number }>('/api/library/usage');
      setStorageUsage(data);
    } catch {
      // ignore
    }
  }, [user]);

  // Load workspace data when signed in or entering local mode
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      if (isLocalMode) {
        const snap = loadLocalSnapshot();
        setProfile(snap.profile || DEFAULT_PROFILE);
        setSubjects(snap.subjects || []);
        setChapters(snap.chapters || []);
        setTasks(snap.tasks || []);
        setSessions(snap.sessions || []);
        setMaterials(snap.materials || []);
        setDocuments(snap.documents || []);
        setDownloadJobs(snap.downloadJobs || []);
        setTestAttempts(snap.testAttempts || []);
        setMistakes(snap.mistakes || []);
        setEvaluations(snap.evaluations || []);
        setAiPrefs(normalizeAiPrefs(snap.aiPrefs));
      }
      return;
    }

    const uid = user.uid;
    let cancelled = false;

    const loadAll = async () => {
      setDataLoading(true);
      try {
        // Profile
        const profilePath = `users/${uid}/profile`;
        const profileRef = doc(db, profilePath, 'info');
        let profileSnap;
        try {
          profileSnap = await getDoc(profileRef);
        } catch (e) {
          if (isTransientOfflineError(e)) {
            if (!cancelled) {
              setProfile({
                ...DEFAULT_PROFILE,
                ownerId: uid,
                displayName: (user.displayName || 'Student').slice(0, 120),
                email: (user.email || '').slice(0, 254),
              });
              notify('Cloud database is temporarily unreachable. Working smoothly with server features and retrying automatically.', 'info');
            }
            await Promise.all([refreshProviders(), refreshStorageUsage()]);
            return;
          }
          handleFirestoreError(e, OperationType.GET, `${profilePath}/info`);
        }

        if (profileSnap.exists()) {
          const d = profileSnap.data() as UserProfile;
          if (!cancelled) setProfile({ ...DEFAULT_PROFILE, ...d });
        } else {
          const fresh: UserProfile = {
            ...DEFAULT_PROFILE,
            ownerId: uid,
            displayName: (user.displayName || 'Student').slice(0, 120),
            email: (user.email || '').slice(0, 254),
          };
          await setDoc(profileRef, {
            ...fresh,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }).catch((e) => {
            if (isTransientOfflineError(e)) return;
            handleFirestoreError(e, OperationType.CREATE, `${profilePath}/info`);
          });
          if (!cancelled) setProfile(fresh);
        }

        const fetchCol = async <T,>(colName: string, cap = 100): Promise<T[]> => {
          const path = `users/${uid}/${colName}`;
          const q = query(collection(db, path), where('ownerId', '==', uid), limit(cap));
          const snap = await getDocs(q).catch((e) => {
            if (isTransientOfflineError(e)) return null;
            handleFirestoreError(e, OperationType.LIST, path);
          });
          return snap ? snap.docs.map((d) => ({ ...(d.data() as T), id: d.id })) : [];
        };

        const [
          subjList, chapList, taskList, sessList, matList,
          docList, jobList, testList, mistList, evalList,
        ] = await Promise.all([
          fetchCol<SubjectItem>('subjects', 30),
          fetchCol<ChapterItem>('chapters', 120),
          fetchCol<StudyTaskItem>('tasks', 150),
          fetchCol<FocusSessionItem>('sessions', 120),
          fetchCol<StudyMaterialItem>('materials', 80),
          fetchCol<LibraryDocumentItem>('documents', 120),
          fetchCol<DownloadJobItem>('downloadJobs', 80),
          fetchCol<TestAttemptItem>('testAttempts', 80),
          fetchCol<MistakeEntryItem>('mistakes', 120),
          fetchCol<EvaluationItem>('evaluations', 60),
        ]);

        if (!cancelled) {
          setSubjects(subjList);
          setChapters(chapList);
          setTasks(taskList);
          setSessions(sessList);
          setMaterials(matList);
          setDocuments(docList);
          setDownloadJobs(jobList);
          setTestAttempts(testList);
          setMistakes(mistList);
          setEvaluations(evalList);
        }

        // Non-secret AI routing prefs
        const aiCfgRef = doc(db, `users/${uid}/aiSettings`, 'config');
        const aiCfgSnap = await getDoc(aiCfgRef).catch(() => null);
        if (aiCfgSnap?.exists() && !cancelled) {
          setAiPrefs(normalizeAiPrefs(aiCfgSnap.data() as Partial<AiRoutingPreferences>));
        }

        await Promise.all([refreshProviders(), refreshStorageUsage()]);
      } catch (err) {
        if (!cancelled) {
          notify(
            isTransientOfflineError(err)
              ? 'Cloud database is temporarily unreachable. Will retry when connected.'
              : err instanceof Error
                ? 'Some synced data could not load. Check your connection or sign in again.'
                : 'Sync error.',
            'error'
          );
        }
      } finally {
        if (!cancelled) setDataLoading(false);
      }
    };

    void loadAll();
    const handleOnline = () => {
      if (!cancelled) void loadAll();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnline);
    };
  }, [authReady, user, isLocalMode, notify, refreshProviders, refreshStorageUsage]);

  const enterLocalMode = useCallback(() => {
    setIsLocalMode(true);
    localStorage.setItem('studydesk_local_mode', '1');
  }, []);

  const loginWithGoogle = useCallback(async () => {
    try {
      await signInWithGoogle();
      notify('Signed in with Google. Cloud sync enabled.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Google sign-in failed.', 'error');
    }
  }, [notify]);

  const logout = useCallback(async () => {
    if (user) {
      await signOutUser();
    }
    setIsLocalMode(false);
    localStorage.removeItem('studydesk_local_mode');
    setSubjects([]);
    setChapters([]);
    setTasks([]);
    setSessions([]);
    setMaterials([]);
    setDocuments([]);
    setDownloadJobs([]);
    setTestAttempts([]);
    setMistakes([]);
    setEvaluations([]);
    setProfile(DEFAULT_PROFILE);
  }, [user]);

  // --- CRUD Operations ---
  const updateProfile = useCallback(async (patch: Partial<UserProfile>) => {
    const next: UserProfile = {
      ...profile,
      ...patch,
      subjects: (patch.subjects ?? profile.subjects).slice(0, 10),
      weakTopics: (patch.weakTopics ?? profile.weakTopics).slice(0, 30),
      completedChapters: (patch.completedChapters ?? profile.completedChapters).slice(0, 120),
    };
    setProfile(next);
    if (!user) return;
    const path = `users/${user.uid}/profile/info`;
    await updateDoc(doc(db, path), {
      displayName: next.displayName.slice(0, 120),
      studentClass: next.studentClass,
      board: next.board.slice(0, 40),
      subjects: next.subjects,
      goals: next.goals.slice(0, 500),
      dailyHours: Math.max(0, Math.min(24, Number(next.dailyHours) || 0)),
      preferences: next.preferences.slice(0, 500),
      weakTopics: next.weakTopics,
      completedChapters: next.completedChapters,
      studyStreak: next.studyStreak,
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, path));
  }, [profile, user]);

  const addSubject = useCallback(async (item: Omit<SubjectItem, 'id' | 'ownerId'>) => {
    const id = makeSafeDocId('subj');
    const ownerId = user?.uid || 'local';
    const record: SubjectItem = { ...item, id, ownerId };
    setSubjects((prev) => [...prev, record]);
    if (!user) return;
    const path = `users/${user.uid}/subjects/${id}`;
    await setDoc(doc(db, path), {
      ownerId,
      name: item.name.slice(0, 80),
      code: item.code.slice(0, 20),
      examDate: item.examDate.slice(0, 32),
      targetHours: Math.max(0, Math.min(2000, item.targetHours)),
      color: item.color.slice(0, 24),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));
  }, [user]);

  const deleteSubject = useCallback(async (id: string) => {
    setSubjects((prev) => prev.filter((s) => s.id !== id));
    if (!user) return;
    const path = `users/${user.uid}/subjects/${id}`;
    await deleteDoc(doc(db, path)).catch((e) => handleFirestoreError(e, OperationType.DELETE, path));
  }, [user]);

  const addChapter = useCallback(async (item: Omit<ChapterItem, 'id' | 'ownerId'>) => {
    const id = makeSafeDocId('chap');
    const ownerId = user?.uid || 'local';
    const record: ChapterItem = { ...item, id, ownerId };
    setChapters((prev) => [...prev, record]);
    if (!user) return;
    const path = `users/${user.uid}/chapters/${id}`;
    await setDoc(doc(db, path), {
      ownerId,
      subjectName: item.subjectName.slice(0, 80),
      title: item.title.slice(0, 160),
      unit: item.unit.slice(0, 100),
      weightage: Math.max(0, Math.min(100, item.weightage)),
      status: item.status,
      confidence: Math.max(0, Math.min(5, item.confidence)),
      lastRevisedAt: item.lastRevisedAt.slice(0, 40),
      nextReviewAt: item.nextReviewAt.slice(0, 40),
      repetitions: Math.max(0, Math.min(1000, item.repetitions)),
      intervalDays: Math.max(0, Math.min(3650, item.intervalDays)),
      topics: item.topics.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));
  }, [user]);

  const importChaptersBatch = useCallback(async (items: Array<Omit<ChapterItem, 'id' | 'ownerId'>>) => {
    const existingKeys = new Set(chapters.map((c) => `${c.subjectName.toLowerCase()}::${c.title.toLowerCase()}`));
    const fresh = items.filter((i) => !existingKeys.has(`${i.subjectName.toLowerCase()}::${i.title.toLowerCase()}`));
    for (const item of fresh) {
      await addChapter(item);
    }
    return fresh.length;
  }, [chapters, addChapter]);

  const updateChapter = useCallback(async (id: string, patch: Partial<ChapterItem>) => {
    setChapters((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    if (!user) return;
    const path = `users/${user.uid}/chapters/${id}`;
    await updateDoc(doc(db, path), {
      ...patch,
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, path));
  }, [user]);

  const deleteChapter = useCallback(async (id: string) => {
    setChapters((prev) => prev.filter((c) => c.id !== id));
    if (!user) return;
    const path = `users/${user.uid}/chapters/${id}`;
    await deleteDoc(doc(db, path)).catch((e) => handleFirestoreError(e, OperationType.DELETE, path));
  }, [user]);

  const addTask = useCallback(async (item: Omit<StudyTaskItem, 'id' | 'ownerId'>) => {
    const id = makeSafeDocId('task');
    const ownerId = user?.uid || 'local';
    const record: StudyTaskItem = { ...item, id, ownerId };
    setTasks((prev) => [record, ...prev]);
    if (!user) return;
    const path = `users/${user.uid}/tasks/${id}`;
    await setDoc(doc(db, path), {
      ownerId,
      subjectName: item.subjectName.slice(0, 80),
      chapterTitle: item.chapterTitle.slice(0, 160),
      title: item.title.slice(0, 200),
      dueDate: item.dueDate.slice(0, 32),
      durationMin: Math.max(1, Math.min(600, item.durationMin)),
      priority: item.priority,
      completed: item.completed,
      taskType: item.taskType,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));
  }, [user]);

  const updateTask = useCallback(async (id: string, patch: Partial<StudyTaskItem>) => {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    if (!user) return;
    const path = `users/${user.uid}/tasks/${id}`;
    await updateDoc(doc(db, path), {
      ...patch,
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, path));
  }, [user]);

  const deleteTask = useCallback(async (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    if (!user) return;
    const path = `users/${user.uid}/tasks/${id}`;
    await deleteDoc(doc(db, path)).catch((e) => handleFirestoreError(e, OperationType.DELETE, path));
  }, [user]);

  const recordSession = useCallback(async (item: Omit<FocusSessionItem, 'id' | 'ownerId'>) => {
    const id = makeSafeDocId('sess');
    const ownerId = user?.uid || 'local';
    const record: FocusSessionItem = { ...item, id, ownerId };
    const nextSessions = [record, ...sessions];
    setSessions(nextSessions);
    const nextStreak = calculateStudyStreak(nextSessions);
    setProfile((p) => ({ ...p, studyStreak: nextStreak }));

    if (!user) return;
    const path = `users/${user.uid}/sessions/${id}`;
    await setDoc(doc(db, path), {
      ownerId,
      subjectName: item.subjectName.slice(0, 80),
      mode: item.mode,
      durationSec: Math.max(1, Math.min(86400, Math.round(item.durationSec))),
      completed: item.completed,
      startedAt: item.startedAt.slice(0, 40),
      createdAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));

    void updateDoc(doc(db, `users/${user.uid}/profile/info`), {
      studyStreak: nextStreak,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  }, [user, sessions]);

  const saveMaterial = useCallback(async (item: Omit<StudyMaterialItem, 'id' | 'ownerId'>) => {
    const id = makeSafeDocId('mat');
    const ownerId = user?.uid || 'local';
    const record: StudyMaterialItem = {
      ...item,
      id,
      ownerId,
      updatedAtIso: new Date().toISOString(),
    };
    setMaterials((prev) => [record, ...prev]);
    if (user) {
      const path = `users/${user.uid}/materials/${id}`;
      await setDoc(doc(db, path), {
        ownerId,
        title: item.title.slice(0, 200),
        kind: item.kind,
        studentClass: item.studentClass,
        subjectName: item.subjectName.slice(0, 80),
        chapterTitle: item.chapterTitle.slice(0, 160),
        difficulty: item.difficulty.slice(0, 32),
        length: item.length.slice(0, 32),
        language: item.language.slice(0, 40),
        content: item.content.slice(0, 100000),
        provider: item.provider.slice(0, 60),
        model: item.model.slice(0, 80),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));
    }
    return record;
  }, [user]);

  const updateMaterial = useCallback(async (id: string, patch: Partial<StudyMaterialItem>) => {
    setMaterials((prev) =>
      prev.map((m) => (m.id === id ? { ...m, ...patch, updatedAtIso: new Date().toISOString() } : m))
    );
    if (!user) return;
    const path = `users/${user.uid}/materials/${id}`;
    await updateDoc(doc(db, path), {
      ...(patch.title !== undefined ? { title: patch.title.slice(0, 200) } : {}),
      ...(patch.content !== undefined ? { content: patch.content.slice(0, 100000) } : {}),
      ...(patch.difficulty !== undefined ? { difficulty: patch.difficulty.slice(0, 32) } : {}),
      ...(patch.length !== undefined ? { length: patch.length.slice(0, 32) } : {}),
      ...(patch.language !== undefined ? { language: patch.language.slice(0, 40) } : {}),
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, path));
  }, [user]);

  const deleteMaterial = useCallback(async (id: string) => {
    setMaterials((prev) => prev.filter((m) => m.id !== id));
    if (!user) return;
    const path = `users/${user.uid}/materials/${id}`;
    await deleteDoc(doc(db, path)).catch((e) => handleFirestoreError(e, OperationType.DELETE, path));
  }, [user]);

  const addDocument = useCallback(async (item: Omit<LibraryDocumentItem, 'id' | 'ownerId'>) => {
    const id = makeSafeDocId('doc');
    const ownerId = user?.uid || 'local';
    const record: LibraryDocumentItem = { ...item, id, ownerId };
    setDocuments((prev) => [record, ...prev]);
    if (user) {
      const path = `users/${user.uid}/documents/${id}`;
      await setDoc(doc(db, path), {
        ownerId,
        title: item.title.slice(0, 240),
        filename: item.filename.slice(0, 240),
        fileType: item.fileType.slice(0, 40),
        sourceType: item.sourceType,
        studentClass: item.studentClass.slice(0, 10),
        subjectName: item.subjectName.slice(0, 80),
        sessionYear: item.sessionYear.slice(0, 20),
        paperType: item.paperType.slice(0, 60),
        sourceUrl: item.sourceUrl.slice(0, 1000),
        sourceLabel: item.sourceLabel.slice(0, 120),
        checksum: item.checksum.slice(0, 128),
        sizeBytes: Math.max(0, Math.min(524288000, item.sizeBytes)),
        storageKey: item.storageKey.slice(0, 200),
        folder: item.folder.slice(0, 120),
        verified: item.verified,
        downloadedToDevice: item.downloadedToDevice,
        mimeType: item.mimeType.slice(0, 120),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));
    }
    return record;
  }, [user]);

  const updateDocument = useCallback(async (id: string, patch: Partial<LibraryDocumentItem>) => {
    setDocuments((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
    if (!user) return;
    const path = `users/${user.uid}/documents/${id}`;
    await updateDoc(doc(db, path), {
      ...(patch.title !== undefined ? { title: patch.title.slice(0, 240) } : {}),
      ...(patch.folder !== undefined ? { folder: patch.folder.slice(0, 120) } : {}),
      ...(patch.downloadedToDevice !== undefined ? { downloadedToDevice: patch.downloadedToDevice } : {}),
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, path));
  }, [user]);

  const deleteDocument = useCallback(async (id: string) => {
    const target = documents.find((d) => d.id === id);
    setDocuments((prev) => prev.filter((d) => d.id !== id));
    if (user) {
      if (target?.storageKey) {
        void apiFetch(
          `/api/library/file/${encodeURIComponent(target.storageKey)}?checksum=${encodeURIComponent(target.checksum || '')}`,
          { method: 'DELETE' }
        ).then(() => refreshStorageUsage()).catch(() => undefined);
      }
      const path = `users/${user.uid}/documents/${id}`;
      await deleteDoc(doc(db, path)).catch((e) => handleFirestoreError(e, OperationType.DELETE, path));
    }
  }, [documents, user, refreshStorageUsage]);

  const addDownloadJob = useCallback(async (item: Omit<DownloadJobItem, 'id' | 'ownerId'>) => {
    const id = makeSafeDocId('job');
    const ownerId = user?.uid || 'local';
    const record: DownloadJobItem = { ...item, id, ownerId };
    setDownloadJobs((prev) => [record, ...prev]);
    if (user) {
      const path = `users/${user.uid}/downloadJobs/${id}`;
      await setDoc(doc(db, path), {
        ownerId,
        query: item.query.slice(0, 300),
        title: item.title.slice(0, 240),
        url: item.url.slice(0, 1000),
        sourceLabel: item.sourceLabel.slice(0, 120),
        status: item.status,
        error: item.error.slice(0, 500),
        checksum: item.checksum.slice(0, 128),
        docId: item.docId.slice(0, 128),
        studentClass: item.studentClass.slice(0, 10),
        subjectName: item.subjectName.slice(0, 80),
        sessionYear: item.sessionYear.slice(0, 20),
        paperType: item.paperType.slice(0, 60),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));
    }
    return record;
  }, [user]);

  const updateDownloadJob = useCallback(async (id: string, patch: Partial<DownloadJobItem>) => {
    setDownloadJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...patch } : j)));
    if (!user) return;
    const path = `users/${user.uid}/downloadJobs/${id}`;
    await updateDoc(doc(db, path), {
      ...(patch.status !== undefined ? { status: patch.status } : {}),
      ...(patch.error !== undefined ? { error: patch.error.slice(0, 500) } : {}),
      ...(patch.checksum !== undefined ? { checksum: patch.checksum.slice(0, 128) } : {}),
      ...(patch.docId !== undefined ? { docId: patch.docId.slice(0, 128) } : {}),
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, path));
  }, [user]);

  const deleteDownloadJob = useCallback(async (id: string) => {
    setDownloadJobs((prev) => prev.filter((j) => j.id !== id));
    if (!user) return;
    const path = `users/${user.uid}/downloadJobs/${id}`;
    await deleteDoc(doc(db, path)).catch((e) => handleFirestoreError(e, OperationType.DELETE, path));
  }, [user]);

  const saveTestAttempt = useCallback(async (item: Omit<TestAttemptItem, 'id' | 'ownerId'>) => {
    const id = makeSafeDocId('test');
    const ownerId = user?.uid || 'local';
    const record: TestAttemptItem = { ...item, id, ownerId, dateIso: new Date().toISOString() };
    setTestAttempts((prev) => [record, ...prev]);
    if (user) {
      const path = `users/${user.uid}/testAttempts/${id}`;
      await setDoc(doc(db, path), {
        ownerId,
        title: item.title.slice(0, 200),
        subjectName: item.subjectName.slice(0, 80),
        studentClass: item.studentClass,
        testType: item.testType.slice(0, 60),
        durationSec: Math.max(60, Math.min(18000, item.durationSec)),
        timeSpentSec: Math.max(0, Math.min(18000, item.timeSpentSec)),
        score: Math.max(0, Math.min(500, item.score)),
        maxScore: Math.max(1, Math.min(500, item.maxScore)),
        totalQuestions: Math.max(1, Math.min(200, item.totalQuestions)),
        correctCount: Math.max(0, Math.min(200, item.correctCount)),
        weakTopics: item.weakTopics.slice(0, 40),
        status: item.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));
    }
    return record;
  }, [user]);

  const addMistake = useCallback(async (item: Omit<MistakeEntryItem, 'id' | 'ownerId'>) => {
    const id = makeSafeDocId('mist');
    const ownerId = user?.uid || 'local';
    const record: MistakeEntryItem = { ...item, id, ownerId };
    setMistakes((prev) => [record, ...prev]);
    if (!user) return;
    const path = `users/${user.uid}/mistakes/${id}`;
    await setDoc(doc(db, path), {
      ownerId,
      question: item.question.slice(0, 4000),
      studentAnswer: item.studentAnswer.slice(0, 4000),
      correctAnswer: item.correctAnswer.slice(0, 4000),
      explanation: item.explanation.slice(0, 8000),
      topic: item.topic.slice(0, 120),
      chapterTitle: item.chapterTitle.slice(0, 160),
      subjectName: item.subjectName.slice(0, 80),
      category: item.category,
      revisedCount: item.revisedCount,
      lastRevisedAt: item.lastRevisedAt.slice(0, 40),
      nextReviewAt: item.nextReviewAt.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));
  }, [user]);

  const updateMistake = useCallback(async (id: string, patch: Partial<MistakeEntryItem>) => {
    setMistakes((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
    if (!user) return;
    const path = `users/${user.uid}/mistakes/${id}`;
    await updateDoc(doc(db, path), {
      ...(patch.explanation !== undefined ? { explanation: patch.explanation.slice(0, 8000) } : {}),
      ...(patch.category !== undefined ? { category: patch.category } : {}),
      ...(patch.revisedCount !== undefined ? { revisedCount: patch.revisedCount } : {}),
      ...(patch.lastRevisedAt !== undefined ? { lastRevisedAt: patch.lastRevisedAt.slice(0, 40) } : {}),
      ...(patch.nextReviewAt !== undefined ? { nextReviewAt: patch.nextReviewAt.slice(0, 40) } : {}),
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.UPDATE, path));
  }, [user]);

  const deleteMistake = useCallback(async (id: string) => {
    setMistakes((prev) => prev.filter((m) => m.id !== id));
    if (!user) return;
    const path = `users/${user.uid}/mistakes/${id}`;
    await deleteDoc(doc(db, path)).catch((e) => handleFirestoreError(e, OperationType.DELETE, path));
  }, [user]);

  const saveEvaluation = useCallback(async (item: Omit<EvaluationItem, 'id' | 'ownerId'>) => {
    const id = makeSafeDocId('eval');
    const ownerId = user?.uid || 'local';
    const record: EvaluationItem = { ...item, id, ownerId };
    setEvaluations((prev) => [record, ...prev]);
    if (!user) return;
    const path = `users/${user.uid}/evaluations/${id}`;
    await setDoc(doc(db, path), {
      ownerId,
      question: item.question.slice(0, 4000),
      studentAnswer: item.studentAnswer.slice(0, 8000),
      estimatedMarks: Math.max(0, Math.min(100, item.estimatedMarks)),
      maxMarks: Math.max(1, Math.min(100, item.maxMarks)),
      missingKeywords: item.missingKeywords.slice(0, 30),
      conceptualMistakes: item.conceptualMistakes.slice(0, 30),
      improvements: item.improvements.slice(0, 6000),
      idealAnswer: item.idealAnswer.slice(0, 8000),
      provider: item.provider.slice(0, 60),
      model: item.model.slice(0, 80),
      createdAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.CREATE, path));
  }, [user]);

  const updateAiPrefs = useCallback(async (patch: Partial<AiRoutingPreferences>) => {
    const next = { ...aiPrefs, ...patch };
    setAiPrefs(next);
    if (!user) return;
    const path = `users/${user.uid}/aiSettings/config`;
    await setDoc(doc(db, path), {
      ownerId: user.uid,
      tutorModel: next.tutorModel.slice(0, 80),
      pdfModel: next.pdfModel.slice(0, 80),
      studioModel: next.studioModel.slice(0, 80),
      examinerModel: next.examinerModel.slice(0, 80),
      fallbackEnabled: Boolean(next.fallbackEnabled),
      fallbackModel: next.fallbackModel.slice(0, 80),
      compareMode: Boolean(next.compareMode),
      compareSecondaryModel: next.compareSecondaryModel.slice(0, 80),
      updatedAt: serverTimestamp(),
    }).catch((e) => handleFirestoreError(e, OperationType.WRITE, path));
  }, [aiPrefs, user]);

  const clearAllLearningMemory = useCallback(async () => {
    await updateProfile({
      goals: '',
      preferences: '',
      weakTopics: [],
      completedChapters: [],
      studyStreak: 0,
    });
    notify('Saved learning memory cleared.', 'success');
  }, [updateProfile, notify]);

  const memorySummary = `Class ${profile.studentClass} ${profile.board}. Subjects: ${profile.subjects.join(', ')}. Goal: ${profile.goals}. Preferences: ${profile.preferences}. Recorded weak topics: ${profile.weakTopics.length ? profile.weakTopics.join(', ') : 'none yet'}. Chapters marked completed: ${chapters.filter((c) => c.status === 'completed').length}/${chapters.length}.`;

  // Global Focus Timer Ticker
  useEffect(() => {
    if (!timer.running) return;
    const handle = window.setInterval(() => {
      setTimer((prev) => {
        if (!prev.running) return prev;
        const nextElapsed = prev.elapsedSec + 1;
        if (prev.mode !== 'stopwatch' && nextElapsed >= prev.targetSec) {
          void recordSession({
            subjectName: prev.subjectName,
            mode: prev.mode,
            durationSec: prev.targetSec,
            completed: true,
            startedAt: prev.startedAtIso || new Date().toISOString(),
          });
          notify(`Focus session completed (${prev.subjectName}). Logged to history.`, 'success');
          return {
            ...prev,
            running: false,
            elapsedSec: prev.targetSec,
            startedAtIso: null,
          };
        }
        return { ...prev, elapsedSec: nextElapsed };
      });
    }, 1000);
    return () => window.clearInterval(handle);
  }, [timer.running, recordSession, notify]);

  const value: StudyContextValue = {
    user,
    authReady,
    isLocalMode,
    enterLocalMode,
    loginWithGoogle,
    logout,
    activeNav,
    setActiveNav,
    theme,
    toggleTheme,
    profile,
    updateProfile,
    subjects,
    addSubject,
    deleteSubject,
    chapters,
    addChapter,
    updateChapter,
    deleteChapter,
    importChaptersBatch,
    tasks,
    addTask,
    updateTask,
    deleteTask,
    sessions,
    recordSession,
    materials,
    saveMaterial,
    updateMaterial,
    deleteMaterial,
    documents,
    addDocument,
    updateDocument,
    deleteDocument,
    downloadJobs,
    addDownloadJob,
    updateDownloadJob,
    deleteDownloadJob,
    testAttempts,
    saveTestAttempt,
    mistakes,
    addMistake,
    updateMistake,
    deleteMistake,
    evaluations,
    saveEvaluation,
    providers,
    refreshProviders,
    setProviders,
    aiPrefs,
    updateAiPrefs,
    storageUsage,
    refreshStorageUsage,
    timer,
    setTimer,
    dataLoading,
    toasts,
    notify,
    dismissToast,
    clearAllLearningMemory,
    memorySummary,
  };

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>;
}

export function useStudy() {
  const ctx = useContext(StudyContext);
  if (!ctx) throw new Error('useStudy must be used inside StudyProvider');
  return ctx;
}

export const CLASS_OPTIONS: StudentClass[] = ['9', '10', '11', '12'];
