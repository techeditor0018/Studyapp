export type StudentClass = '9' | '10' | '11' | '12';

export type NavSection =
  | 'dashboard'
  | 'tutor'
  | 'derivations'
  | 'studio'
  | 'paper_hunter'
  | 'exam_intelligence'
  | 'planner'
  | 'focus'
  | 'exam_simulator'
  | 'library'
  | 'progress'
  | 'settings';

export type TutorMode =
  | 'explain'
  | 'step_by_step'
  | 'board_short'
  | 'detailed'
  | 'hint_only'
  | 'practice'
  | 'teach_back';

export type MaterialKind =
  | 'short_notes'
  | 'detailed_notes'
  | 'formula_sheet'
  | 'important_questions'
  | 'mcq_bank'
  | 'flashcards'
  | 'summary'
  | 'mind_map'
  | 'revision_sheet'
  | 'practice_test'
  | 'mock_exam'
  | 'study_guide';

export type ChapterStatus = 'not_started' | 'in_progress' | 'completed' | 'needs_revision';
export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskType = 'study' | 'revision' | 'practice' | 'exam' | 'break';
export type FocusMode = 'pomodoro' | 'countdown' | 'stopwatch' | 'custom';
export type MistakeCategory =
  | 'conceptual'
  | 'calculation'
  | 'formula'
  | 'keyword'
  | 'silly'
  | 'time_pressure';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  email: string;
  studentClass: StudentClass;
  board: string;
  subjects: string[];
  goals: string;
  dailyHours: number;
  preferences: string;
  weakTopics: string[];
  completedChapters: string[];
  studyStreak: number;
}

export interface SubjectItem {
  id: string;
  ownerId: string;
  name: string;
  code: string;
  examDate: string;
  targetHours: number;
  color: string;
}

export interface ChapterItem {
  id: string;
  ownerId: string;
  subjectName: string;
  title: string;
  unit: string;
  weightage: number;
  status: ChapterStatus;
  confidence: number;
  lastRevisedAt: string;
  nextReviewAt: string;
  repetitions: number;
  intervalDays: number;
  topics: string[];
}

export interface StudyTaskItem {
  id: string;
  ownerId: string;
  subjectName: string;
  chapterTitle: string;
  title: string;
  dueDate: string;
  durationMin: number;
  priority: TaskPriority;
  completed: boolean;
  taskType: TaskType;
}

export interface FocusSessionItem {
  id: string;
  ownerId: string;
  subjectName: string;
  mode: FocusMode;
  durationSec: number;
  completed: boolean;
  startedAt: string;
}

export interface StudyMaterialItem {
  id: string;
  ownerId: string;
  title: string;
  kind: MaterialKind;
  studentClass: StudentClass;
  subjectName: string;
  chapterTitle: string;
  difficulty: string;
  length: string;
  language: string;
  content: string;
  provider: string;
  model: string;
  updatedAtIso?: string;
}

export interface ConversationItem {
  id: string;
  ownerId: string;
  title: string;
  subjectName: string;
  studentClass: StudentClass;
  mode: TutorMode;
  provider: string;
  model: string;
}

export interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  provider: string;
  model: string;
  attachmentMeta: string;
  secondaryContent?: string;
  secondaryLabel?: string;
  usedFallback?: boolean;
  detectedSubject?: string;
  detectedQuestionType?: 'doubt' | 'numerical' | 'derivation';
  timestamp: string;
}

export interface LibraryDocumentItem {
  id: string;
  ownerId: string;
  title: string;
  filename: string;
  fileType: string;
  sourceType: 'upload' | 'paper_hunter' | 'generated';
  studentClass: string;
  subjectName: string;
  sessionYear: string;
  paperType: string;
  sourceUrl: string;
  sourceLabel: string;
  checksum: string;
  sizeBytes: number;
  storageKey: string;
  folder: string;
  verified: boolean;
  downloadedToDevice: boolean;
  mimeType: string;
}

export interface DownloadJobItem {
  id: string;
  ownerId: string;
  query: string;
  title: string;
  url: string;
  sourceLabel: string;
  status: 'queued' | 'downloading' | 'completed' | 'failed' | 'duplicate';
  error: string;
  checksum: string;
  docId: string;
  studentClass: string;
  subjectName: string;
  sessionYear: string;
  paperType: string;
}

export interface TestAttemptItem {
  id: string;
  ownerId: string;
  title: string;
  subjectName: string;
  studentClass: StudentClass;
  testType: string;
  durationSec: number;
  timeSpentSec: number;
  score: number;
  maxScore: number;
  totalQuestions: number;
  correctCount: number;
  weakTopics: string[];
  status: 'in_progress' | 'completed';
  dateIso?: string;
}

export interface MistakeEntryItem {
  id: string;
  ownerId: string;
  question: string;
  studentAnswer: string;
  correctAnswer: string;
  explanation: string;
  topic: string;
  chapterTitle: string;
  subjectName: string;
  category: MistakeCategory;
  revisedCount: number;
  lastRevisedAt: string;
  nextReviewAt: string;
}

export interface EvaluationBreakdownItem {
  criterion: string;
  awarded: number;
  outOf: number;
  comment: string;
}

export interface EvaluationItem {
  id: string;
  ownerId: string;
  question: string;
  studentAnswer: string;
  estimatedMarks: number;
  maxMarks: number;
  breakdown?: EvaluationBreakdownItem[];
  missingKeywords: string[];
  conceptualMistakes: string[];
  improvements: string;
  idealAnswer: string;
  provider: string;
  model: string;
}

export interface AiProviderPublic {
  id: string;
  name: string;
  kind: 'gemini' | 'openai' | 'anthropic' | 'custom';
  model: string;
  endpoint?: string;
  keyPreview: string;
  enabled: boolean;
  builtIn: boolean;
  lastStatus: 'connected' | 'untested' | 'error';
  lastError?: string;
  updatedAt: string;
}

export interface AiRoutingPreferences {
  tutorModel: string;
  pdfModel: string;
  studioModel: string;
  examinerModel: string;
  fallbackEnabled: boolean;
  fallbackModel: string;
  compareMode: boolean;
  compareSecondaryModel: string;
}

export interface DiscoveredPaperItem {
  title: string;
  url: string;
  studentClass: string;
  subjectName: string;
  sessionYear: string;
  paperType: string;
  sourceLabel: string;
  isOfficial: boolean;
  notes: string;
}

export interface QuizQuestion {
  id: string;
  question: string;
  topic: string;
  options: string[];
  correctIndex: number;
  marks: number;
  explanation: string;
  difficulty?: string;
}

export interface PendingAttachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  type: 'image' | 'document' | 'audio' | 'video';
  base64Data: string;
  previewUrl?: string;
}

// --- Derivation Library Types ---
export type DerivationSubject = 'Physics' | 'Chemistry';
export type DerivationStatus = 'not_started' | 'learning' | 'needs_revision' | 'completed';
export type DerivationDifficulty = 'Easy' | 'Medium' | 'Hard';
export type DerivationMcqCategory = 'numerical' | 'derivation' | 'concept';
export type SyllabusTag = 'included' | 'additional' | 'excluded_note';

export type DerivationDiagramId =
  | 'dipole_axial'
  | 'gauss_wire'
  | 'capacitor_parallel'
  | 'drift_velocity'
  | 'wheatstone_bridge'
  | 'biot_savart_loop'
  | 'solenoid_ampere'
  | 'lcr_resonance'
  | 'lens_maker'
  | 'prism_refraction'
  | 'ydse_optics'
  | 'photoelectric_effect'
  | 'nernst_cell'
  | 'first_order_kinetics'
  | 'arrhenius_plot'
  | 'raoult_law'
  | 'sn2_mechanism';

export interface DerivationStep {
  stepNumber: number;
  title: string;
  equationLatex: string;
  explanation: string;
  whyStep: string;
  diagramHighlightKey: string;
  keyTakeaway?: boolean;
}

export interface DerivationFlashcard {
  id: string;
  formulaLatex: string;
  label: string;
  symbols: string;
  units: string;
  conditions: string;
  shortExplanation: string;
}

export interface DerivationMcq {
  id: string;
  category: DerivationMcqCategory;
  difficulty: DerivationDifficulty;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  calculationSteps?: string;
  relatedStepNumber?: number;
  derivationId: string;
  derivationTitle: string;
}

export interface DerivationEntry {
  id: string;
  subject: DerivationSubject;
  chapterId: string;
  chapterTitle: string;
  unit: string;
  title: string;
  marksWeightage: number;
  syllabusTag: SyllabusTag;
  syllabusNote: string;
  verifiedReference: boolean;
  diagramId: DerivationDiagramId;
  diagramCaption: string;
  diagramLegend: string[];
  aim: string;
  givenInfo: string[];
  requiredResult: string;
  startingPrincipleLatex: string;
  startingPrincipleNote: string;
  steps: DerivationStep[];
  finalFormulaLatex: string;
  finalFormulaUnits: string;
  boardExamPoints: string[];
  commonMistakes: string[];
  applications: string[];
  flashcards: DerivationFlashcard[];
  starterMcqs: DerivationMcq[];
}

export interface DerivationProgressRecord {
  derivationId: string;
  subject: DerivationSubject;
  chapterId: string;
  status: DerivationStatus;
  bookmarked: boolean;
  revisionStage: number; // 0 = none, 1 = +1d, 2 = +3d, 3 = +7d
  lastStudiedAt: string;
  nextRevisionAt: string;
  testsAttempted: number;
  bestScorePct: number;
  lastScorePct: number;
  numericalAccuracyPct: number;
  derivationAccuracyPct: number;
  formulaAccuracyPct: number;
  recommendedAction: string;
  knownFlashcards: string[];
  revisionFlashcards: string[];
  cachedDiagramExplain?: string;
  updatedAtIso?: string;
}

export interface DerivationCheckResult {
  readable: boolean;
  unreadableReason?: string;
  estimatedMarks: number;
  maxMarks: number;
  correctPoints: string[];
  incorrectPoints: string[];
  exactIncorrectStep: string;
  missingSteps: string[];
  signAndUnitNotes: string[];
  diagramFeedback: string;
  improvements: string;
  breakdown: EvaluationBreakdownItem[];
  providerName?: string;
  model?: string;
}

