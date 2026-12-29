import type { GeminiThinkingLevel } from './aiPerformance.ts';

export type TestDifficulty = 'low' | 'medium' | 'high' | 'very_high';

export const DEFAULT_TEST_DIFFICULTY: TestDifficulty = 'medium';

export interface TestDifficultyOption {
  value: TestDifficulty;
  label: string;
  subtitle: string;
  fullLabel: string;
  description: string;
  levelBars: 1 | 2 | 3 | 4;
  thinkingLevel: GeminiThinkingLevel;
  recommendedMarks: string;
  tone: 'sage' | 'forest' | 'ochre' | 'terracotta';
}

export const TEST_DIFFICULTY_OPTIONS: TestDifficultyOption[] = [
  {
    value: 'low',
    label: 'Low',
    subtitle: 'Basic Level',
    fullLabel: 'Low — Basic Level',
    description:
      'Easy NCERT definitions, basic concepts, and direct formula-based questions for initial revision.',
    levelBars: 1,
    thinkingLevel: 'low',
    recommendedMarks: '1 mark per question',
    tone: 'sage',
  },
  {
    value: 'medium',
    label: 'Medium',
    subtitle: 'Standard CBSE Level',
    fullLabel: 'Medium — Standard CBSE Level',
    description:
      'Regular Class 12 CBSE board-level conceptual, numerical, and standard application questions.',
    levelBars: 2,
    thinkingLevel: 'low',
    recommendedMarks: '1 mark per question',
    tone: 'forest',
  },
  {
    value: 'high',
    label: 'High',
    subtitle: 'Challenging Level',
    fullLabel: 'High — Challenging Level',
    description:
      'Difficult CBSE-style multi-step numericals, deeper concepts, and tricky application problems.',
    levelBars: 3,
    thinkingLevel: 'medium',
    recommendedMarks: '1–2 marks per question',
    tone: 'ochre',
  },
  {
    value: 'very_high',
    label: 'Very High',
    subtitle: 'Expert Challenge Level',
    fullLabel: 'Very High — Expert Challenge Level',
    description:
      'Complex multi-concept reasoning and lengthy problems, strictly inside Class 12 CBSE syllabus.',
    levelBars: 4,
    thinkingLevel: 'medium',
    recommendedMarks: '2 marks per question',
    tone: 'terracotta',
  },
];

const LEGACY_DIFFICULTY_MAP: Record<string, TestDifficulty> = {
  low: 'low',
  easy: 'low',
  basic: 'low',
  foundation: 'low',
  medium: 'medium',
  moderate: 'medium',
  standard: 'medium',
  board: 'medium',
  high: 'high',
  hard: 'high',
  challenging: 'high',
  advanced: 'high',
  very_high: 'very_high',
  'very high': 'very_high',
  expert: 'very_high',
};

export function normalizeTestDifficulty(value?: string | null): TestDifficulty {
  if (!value) return DEFAULT_TEST_DIFFICULTY;
  const key = value.trim().toLowerCase();
  return LEGACY_DIFFICULTY_MAP[key] || DEFAULT_TEST_DIFFICULTY;
}

export function getTestDifficultyMeta(value?: string | null): TestDifficultyOption {
  const normalized = normalizeTestDifficulty(value);
  return (
    TEST_DIFFICULTY_OPTIONS.find((opt) => opt.value === normalized) ||
    TEST_DIFFICULTY_OPTIONS[1]
  );
}

/**
 * Study Studio material kinds that generate custom tests/questions and should
 * expose the 4-level difficulty selector. Notes/guides keep fixed board level.
 */
export const STUDIO_TEST_KINDS: ReadonlySet<string> = new Set([
  'mcq_bank',
  'practice_test',
  'mock_exam',
]);

export function isStudioTestKind(kind?: string | null): boolean {
  return Boolean(kind && STUDIO_TEST_KINDS.has(kind));
}

/**
 * Encodes testType + difficulty inside the existing `testType` string field
 * (max 60 chars in Firestore rules) so difficulty persists in test history
 * without altering database schemas or security rules.
 */
export function encodeTestTypeWithDifficulty(
  testType: string,
  difficulty: TestDifficulty
): string {
  const base = testType.split('|')[0].trim().slice(0, 40) || 'mcq';
  return `${base}|${difficulty}`.slice(0, 60);
}

export function decodeTestTypeAndDifficulty(raw?: string | null): {
  testType: string;
  difficulty?: TestDifficulty;
} {
  if (!raw) return { testType: 'mcq' };
  const [base, diffPart] = raw.split('|');
  const cleanBase = base.trim() || 'mcq';
  if (!diffPart) return { testType: cleanBase };
  const key = diffPart.trim().toLowerCase();
  if (key in LEGACY_DIFFICULTY_MAP) {
    return {
      testType: cleanBase,
      difficulty: LEGACY_DIFFICULTY_MAP[key],
    };
  }
  return { testType: cleanBase };
}

export interface SanitizableQuizQuestion {
  id?: string;
  question?: string;
  topic?: string;
  options?: unknown[];
  correctIndex?: number;
  marks?: number;
  explanation?: string;
}

/**
 * Strips empty/duplicate trailing options occasionally emitted by structured
 * JSON models, clamps `correctIndex` safely, and drops malformed questions.
 */
export function sanitizeQuizQuestions<T extends SanitizableQuizQuestion>(
  rawQuestions: T[]
): Array<{
  id: string;
  question: string;
  topic: string;
  options: string[];
  correctIndex: number;
  marks: number;
  explanation: string;
}> {
  const cleaned: Array<{
    id: string;
    question: string;
    topic: string;
    options: string[];
    correctIndex: number;
    marks: number;
    explanation: string;
  }> = [];

  for (let i = 0; i < rawQuestions.length; i += 1) {
    const q = rawQuestions[i];
    if (!q || typeof q.question !== 'string' || !q.question.trim()) continue;
    const rawOpts = Array.isArray(q.options) ? q.options : [];
    const options = rawOpts
      .map((opt) => (typeof opt === 'string' ? opt.trim() : String(opt ?? '').trim()))
      .filter((opt) => opt.length > 0)
      .slice(0, 4);
    if (options.length < 2) continue;

    const rawIdx = typeof q.correctIndex === 'number' && Number.isFinite(q.correctIndex)
      ? Math.round(q.correctIndex)
      : 0;
    const correctIndex = Math.max(0, Math.min(options.length - 1, rawIdx));
    const marks = typeof q.marks === 'number' && q.marks > 0 && q.marks <= 10
      ? Math.round(q.marks)
      : 1;

    cleaned.push({
      id: typeof q.id === 'string' && q.id.trim() ? q.id.trim() : `q-${i + 1}`,
      question: q.question.trim(),
      topic: typeof q.topic === 'string' && q.topic.trim() ? q.topic.trim() : 'General',
      options,
      correctIndex,
      marks,
      explanation: typeof q.explanation === 'string' ? q.explanation.trim() : '',
    });
  }

  return cleaned;
}

/**
 * Returns theme-harmonious Warm Ivory + Forest Green / Ochre / Terracotta badge
 * classes for displaying a difficulty level without introducing blue hues.
 */
export function getDifficultyBadgeClasses(value?: string | null): string {
  const meta = getTestDifficultyMeta(value);
  switch (meta.tone) {
    case 'sage':
      return 'bg-[#eaf2e6] text-[#3a5a35] border border-[#c8dabf] dark:bg-[#2a3827] dark:text-[#b9dab0] dark:border-[#435c3e]';
    case 'forest':
      return 'bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-soft-border)]';
    case 'ochre':
      return 'bg-[#f8edd5] text-[#7a5015] border border-[#e3c894] dark:bg-[#3a2e1a] dark:text-[#f0c982] dark:border-[#634d28]';
    case 'terracotta':
      return 'bg-[#f6e6e1] text-[#7b3222] border border-[#e0beb4] dark:bg-[#3b221d] dark:text-[#efb5a7] dark:border-[#693a31]';
  }
}

/**
 * Builds a strongly differentiated, syllabus-strict AI prompt rubric so each
 * of the 4 difficulty levels generates genuinely distinct question complexity.
 */
export function buildDifficultyPromptBlock(
  difficulty: TestDifficulty,
  subject: string,
  studentClass: string
): string {
  switch (difficulty) {
    case 'low':
      return `DIFFICULTY LEVEL: LOW — BASIC LEVEL (Class ${studentClass} CBSE ${subject})
Question Complexity Requirements:
- Cognitive level: Recall, recognition, and direct one-step substitution.
- Focus on foundational NCERT definitions, SI units, standard laws, direct properties, and single-formula numericals with clean numbers.
- Every numerical must be solvable in 1 simple step using the exact textbook formula.
- Avoid multi-step algebraic manipulation, hidden conditions, edge cases, or tricky wording.
- Distractors should be clearly distinct textbook misconceptions (not subtle calculation traps).
- Marks guideline: 1 mark per question.
- Negative rule: Do NOT generate tricky board-level or multi-concept problems.`;

    case 'medium':
      return `DIFFICULTY LEVEL: MEDIUM — STANDARD CBSE LEVEL (Class ${studentClass} CBSE ${subject})
Question Complexity Requirements:
- Cognitive level: Understanding and standard CBSE board application.
- Match the typical difficulty of official CBSE Class ${studentClass} Board Exam / Sample Question Paper questions.
- Include standard NCERT conceptual reasoning, 2-step numerical problems, graph/relation interpretation, or straightforward application of theorems/laws.
- Distractors should reflect realistic student mistakes (sign error, missed unit conversion, wrong factor of 2).
- Marks guideline: 1 mark per question (or standard CBSE pattern marks for subjective papers).
- Negative rule: Neither trivial one-line recall nor unusually lengthy multi-concept problems.`;

    case 'high':
      return `DIFFICULTY LEVEL: HIGH — CHALLENGING LEVEL (Class ${studentClass} CBSE ${subject})
Question Complexity Requirements:
- Cognitive level: Analysis, multi-step problem solving, and deeper conceptual synthesis (strictly Class ${studentClass} CBSE syllabus).
- Write demanding CBSE competency-based / HOTS-style questions requiring 3–4 logical steps or careful interpretation of conditions, ratios, boundary cases, or parameter changes.
- Combine two closely related ideas from the selected chapter(s) where natural; avoid plain formula plugging.
- Include realistic, close distractors that require completing the full derivation/calculation correctly.
- Marks guideline: 1–2 marks per question (prefer 2 marks for heavier numericals/case reasoning).
- Syllabus boundary: Remain 100% within the rationalised NCERT/CBSE Class ${studentClass} syllabus — NO deleted topics and NO JEE Advanced-only shortcuts/theorems.`;

    case 'very_high':
      return `DIFFICULTY LEVEL: VERY HIGH — EXPERT CHALLENGE LEVEL (Class ${studentClass} CBSE ${subject} — STRICTLY IN SYLLABUS)
Question Complexity Requirements:
- Cognitive level: Deep analytical reasoning, multi-concept synthesis, and unfamiliar syllabus-grounded problem solving.
- Craft genuinely rigorous, lengthy, non-routine questions requiring 4+ careful steps, algebraic/symbolic manipulation, limiting/case analysis, error/sign checks, or linking multiple core NCERT theorems from the selected chapter scope.
- Frame unfamiliar real-world, experimental, graphical, or mathematical contexts whose solution STILL relies exclusively on official Class ${studentClass} CBSE NCERT principles.
- Distractors must be mathematically/scientifically plausible results of subtle conceptual oversights (never obviously wrong filler choices).
- Marks guideline: 2 marks per MCQ (higher complexity & time demand), and verify every single intermediate step and final answer carefully so the solution is 100% accurate and unambiguous.
- CRITICAL SYLLABUS GUARDRAIL: Even at Very High difficulty, DO NOT introduce JEE Advanced-only concepts, college-level mathematics/physics, out-of-syllabus derivations, or officially deleted CBSE Class ${studentClass} chapters/topics. Maximum rigor MUST come from depth of reasoning inside the applicable CBSE syllabus.`;
  }
}
