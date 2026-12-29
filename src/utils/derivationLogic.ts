import type {
  DerivationEntry,
  DerivationMcq,
  DerivationProgressRecord,
  DerivationStatus,
} from '../types';

/**
 * Pure spaced-revision schedule for derivations:
 * Stage 0 -> 1 day later
 * Stage 1 -> 3 days later
 * Stage 2 -> 7 days later
 * Stage 3+ -> 14 days later (if score >= 80%), else reset to 1 day.
 */
export function computeDerivationRevision(
  currentStage: number,
  scorePct: number | null,
  nowDate: Date = new Date()
): {
  revisionStage: number;
  intervalDays: number;
  nextRevisionAt: string;
  status: DerivationStatus;
} {
  let nextStage = Math.max(0, currentStage || 0);
  let intervalDays = 1;
  let status: DerivationStatus = 'learning';

  if (scorePct !== null && scorePct < 60) {
    nextStage = 0;
    intervalDays = 1;
    status = 'needs_revision';
  } else {
    nextStage = Math.min(4, nextStage + 1);
    if (nextStage === 1) intervalDays = 1;
    else if (nextStage === 2) intervalDays = 3;
    else if (nextStage === 3) intervalDays = 7;
    else intervalDays = 14;
    status = nextStage >= 2 || (scorePct !== null && scorePct >= 80) ? 'completed' : 'learning';
  }

  const due = new Date(nowDate.getTime());
  due.setDate(due.getDate() + intervalDays);

  return {
    revisionStage: nextStage,
    intervalDays,
    nextRevisionAt: due.toISOString(),
    status,
  };
}

export interface DerivationTestScoreSummary {
  totalQuestions: number;
  attempted: number;
  unattempted: number;
  correct: number;
  incorrect: number;
  scorePct: number;
  numericalPct: number;
  derivationPct: number;
  formulaPct: number;
  incorrectIds: string[];
  recommendedAction: string;
}

/**
 * Evaluates a completed derivation MCQ test without fabricating missing values.
 */
export function scoreDerivationTest(
  questions: DerivationMcq[],
  answers: Record<string, number | undefined>
): DerivationTestScoreSummary {
  const totalQuestions = questions.length;
  if (totalQuestions === 0) {
    return {
      totalQuestions: 0,
      attempted: 0,
      unattempted: 0,
      correct: 0,
      incorrect: 0,
      scorePct: 0,
      numericalPct: 0,
      derivationPct: 0,
      formulaPct: 0,
      incorrectIds: [],
      recommendedAction: 'Start a test to get a personalized revision recommendation.',
    };
  }

  let attempted = 0;
  let correct = 0;
  let incorrect = 0;
  const incorrectIds: string[] = [];

  const buckets = {
    numerical: { total: 0, right: 0 },
    derivation: { total: 0, right: 0 },
    concept: { total: 0, right: 0 },
  };

  for (const q of questions) {
    const cat = buckets[q.category] ? q.category : 'concept';
    buckets[cat].total += 1;

    const chosen = answers[q.id];
    if (chosen === undefined || chosen === null) {
      continue;
    }
    attempted += 1;
    if (chosen === q.correctIndex) {
      correct += 1;
      buckets[cat].right += 1;
    } else {
      incorrect += 1;
      incorrectIds.push(q.id);
    }
  }

  const pct = (r: number, t: number) => (t > 0 ? Math.round((r / t) * 100) : 0);
  const scorePct = pct(correct, totalQuestions);
  const numericalPct = pct(buckets.numerical.right, buckets.numerical.total);
  const derivationPct = pct(buckets.derivation.right, buckets.derivation.total);
  const formulaPct = pct(buckets.concept.right, buckets.concept.total);

  let recommendedAction = 'Solid grasp! Schedule your next spaced revision.';
  if (scorePct < 50) {
    recommendedAction = 'Repeat the complete derivation from the starting principle.';
  } else if (buckets.numerical.total > 0 && numericalPct < 60) {
    recommendedAction = 'Numerical Practice — revise substitutions, powers of 10, and SI units.';
  } else if (buckets.derivation.total > 0 && derivationPct < 67) {
    recommendedAction = 'Visual Derivation Mode — walk through each step and sign convention.';
  } else if (buckets.concept.total > 0 && formulaPct < 100) {
    recommendedAction = 'Formula Flashcards — review symbols, units, and applicability conditions.';
  }

  return {
    totalQuestions,
    attempted,
    unattempted: totalQuestions - attempted,
    correct,
    incorrect,
    scorePct,
    numericalPct,
    derivationPct,
    formulaPct,
    incorrectIds,
    recommendedAction,
  };
}

/**
 * Selects derivations whose spaced revision date is due now or flagged needs_revision.
 */
export function getDueDerivationRevisions(
  entries: DerivationEntry[],
  progressMap: Record<string, DerivationProgressRecord>,
  nowDate: Date = new Date()
): Array<{ entry: DerivationEntry; progress: DerivationProgressRecord }> {
  const nowMs = nowDate.getTime();
  const due: Array<{ entry: DerivationEntry; progress: DerivationProgressRecord }> = [];
  for (const entry of entries) {
    const prog = progressMap[entry.id];
    if (!prog) continue;
    const isFlagged = prog.status === 'needs_revision';
    const isDueTime = Boolean(prog.nextRevisionAt && Date.parse(prog.nextRevisionAt) <= nowMs);
    if (isFlagged || isDueTime) {
      due.push({ entry, progress: prog });
    }
  }
  return due.sort((a, b) => a.progress.lastScorePct - b.progress.lastScorePct);
}

/**
 * Computes real aggregate stats for the Derivation Library dashboard.
 */
export function computeDerivationAggregateStats(
  entries: DerivationEntry[],
  progressMap: Record<string, DerivationProgressRecord>
) {
  const totalAvailable = entries.length;
  let completed = 0;
  let needsRevision = 0;
  let bookmarked = 0;
  let totalTests = 0;
  const scoreSamples: number[] = [];
  const numSamples: number[] = [];
  const formSamples: number[] = [];

  for (const entry of entries) {
    const p = progressMap[entry.id];
    if (!p) continue;
    if (p.status === 'completed') completed += 1;
    if (p.status === 'needs_revision') needsRevision += 1;
    if (p.bookmarked) bookmarked += 1;
    totalTests += p.testsAttempted || 0;
    if (p.testsAttempted > 0) {
      scoreSamples.push(p.lastScorePct);
      numSamples.push(p.numericalAccuracyPct);
      formSamples.push(p.formulaAccuracyPct);
    }
  }

  const avg = (arr: number[]) =>
    arr.length > 0 ? Math.round(arr.reduce((sum, v) => sum + v, 0) / arr.length) : null;

  return {
    totalAvailable,
    completed,
    needsRevision,
    bookmarked,
    testsAttempted: totalTests,
    averageScorePct: avg(scoreSamples),
    numericalAccuracyPct: avg(numSamples),
    formulaAccuracyPct: avg(formSamples),
  };
}

/**
 * Builds a mixed revision / chapter-wise test from starter MCQs across selected derivations.
 */
export function buildMixedMcqTest(
  entries: DerivationEntry[],
  count = 10,
  seed = Date.now()
): DerivationMcq[] {
  const pool = entries.flatMap((e) => e.starterMcqs);
  if (pool.length === 0) return [];
  const copy = [...pool];
  // Deterministic Fisher-Yates shuffle with simple LCG seed
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

export function makeDefaultDerivationProgress(entry: DerivationEntry): DerivationProgressRecord {
  return {
    derivationId: entry.id,
    subject: entry.subject,
    chapterId: entry.chapterId,
    status: 'not_started',
    bookmarked: false,
    revisionStage: 0,
    lastStudiedAt: '',
    nextRevisionAt: '',
    testsAttempted: 0,
    bestScorePct: 0,
    lastScorePct: 0,
    numericalAccuracyPct: 0,
    derivationAccuracyPct: 0,
    formulaAccuracyPct: 0,
    recommendedAction: '',
    knownFlashcards: [],
    revisionFlashcards: [],
    updatedAtIso: new Date().toISOString(),
  };
}
