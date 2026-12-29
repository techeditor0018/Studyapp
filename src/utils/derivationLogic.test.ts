import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeDerivationRevision,
  computeDerivationAggregateStats,
  scoreDerivationTest,
} from './derivationLogic.ts';
import type { DerivationEntry, DerivationMcq, DerivationProgressRecord } from '../types.ts';

test('computeDerivationRevision follows 1d -> 3d -> 7d schedule and resets on poor score', () => {
  const base = new Date('2026-01-10T10:00:00.000Z');
  const r1 = computeDerivationRevision(0, 80, base);
  assert.equal(r1.revisionStage, 1);
  assert.equal(r1.intervalDays, 1);

  const r2 = computeDerivationRevision(1, 85, base);
  assert.equal(r2.revisionStage, 2);
  assert.equal(r2.intervalDays, 3);
  assert.equal(r2.status, 'completed');

  const r3 = computeDerivationRevision(2, 90, base);
  assert.equal(r3.revisionStage, 3);
  assert.equal(r3.intervalDays, 7);

  const poor = computeDerivationRevision(2, 40, base);
  assert.equal(poor.revisionStage, 0);
  assert.equal(poor.intervalDays, 1);
  assert.equal(poor.status, 'needs_revision');
});

test('scoreDerivationTest calculates category accuracies and recommends action', () => {
  const questions: DerivationMcq[] = [
    { id: 'n1', category: 'numerical', difficulty: 'Medium', question: 'q1', options: ['a', 'b', 'c', 'd'], correctIndex: 0, explanation: 'e', derivationId: 'd1', derivationTitle: 'D' },
    { id: 'n2', category: 'numerical', difficulty: 'Medium', question: 'q2', options: ['a', 'b', 'c', 'd'], correctIndex: 1, explanation: 'e', derivationId: 'd1', derivationTitle: 'D' },
    { id: 'v1', category: 'derivation', difficulty: 'Medium', question: 'q3', options: ['a', 'b', 'c', 'd'], correctIndex: 2, explanation: 'e', derivationId: 'd1', derivationTitle: 'D' },
    { id: 'f1', category: 'concept', difficulty: 'Easy', question: 'q4', options: ['a', 'b', 'c', 'd'], correctIndex: 3, explanation: 'e', derivationId: 'd1', derivationTitle: 'D' },
  ];

  const res = scoreDerivationTest(questions, { n1: 2, n2: 0, v1: 2, f1: 3 });
  assert.equal(res.correct, 2);
  assert.equal(res.incorrect, 2);
  assert.equal(res.numericalPct, 0);
  assert.equal(res.derivationPct, 100);
  assert.equal(res.formulaPct, 100);
  assert.equal(res.scorePct, 50);
  assert.match(res.recommendedAction, /Numerical/i);
  assert.deepEqual(res.incorrectIds, ['n1', 'n2']);
});

test('computeDerivationAggregateStats returns null averages when no tests exist', () => {
  const fakeEntries = [{ id: 'd1' }, { id: 'd2' }] as DerivationEntry[];
  const prog: Record<string, DerivationProgressRecord> = {
    d1: {
      derivationId: 'd1',
      subject: 'Physics',
      chapterId: 'c1',
      status: 'completed',
      bookmarked: true,
      revisionStage: 2,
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
    },
  };
  const stats = computeDerivationAggregateStats(fakeEntries, prog);
  assert.equal(stats.totalAvailable, 2);
  assert.equal(stats.completed, 1);
  assert.equal(stats.bookmarked, 1);
  assert.equal(stats.averageScorePct, null);
});
