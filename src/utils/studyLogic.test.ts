import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCompletionPercent,
  calculateStudyStreak,
  computeNextRevision,
  detectChaptersNeedingRevision,
  formatBytes,
  formatDurationClock,
  isSafeHttpUrl,
  rescheduleMissedTasks,
} from './studyLogic';
import type { ChapterItem, FocusSessionItem, StudyTaskItem } from '../types';

test('spaced repetition resets interval on poor recall and grows on strong recall', () => {
  const base = new Date('2026-12-01T10:00:00Z');
  const poor = computeNextRevision({ repetitions: 4, intervalDays: 14 }, 2, base);
  assert.equal(poor.repetitions, 0);
  assert.equal(poor.intervalDays, 1);

  const first = computeNextRevision({ repetitions: 0, intervalDays: 0 }, 4, base);
  assert.equal(first.repetitions, 1);
  assert.equal(first.intervalDays, 1);

  const fourth = computeNextRevision({ repetitions: 3, intervalDays: 7 }, 5, base);
  assert.equal(fourth.repetitions, 4);
  assert.equal(fourth.intervalDays, 17);
});

test('forgetting detector flags overdue and low-confidence chapters', () => {
  const now = new Date('2026-12-10T00:00:00Z');
  const chapters: ChapterItem[] = [
    {
      id: 'c1', ownerId: 'u1', subjectName: 'Physics', title: 'Electrostatics',
      unit: 'I', weightage: 8, status: 'completed', confidence: 5,
      lastRevisedAt: '2026-12-05T00:00:00Z', nextReviewAt: '2026-12-20T00:00:00Z',
      repetitions: 2, intervalDays: 15, topics: [],
    },
    {
      id: 'c2', ownerId: 'u1', subjectName: 'Maths', title: 'Integrals',
      unit: 'III', weightage: 12, status: 'completed', confidence: 2,
      lastRevisedAt: '2026-12-01T00:00:00Z', nextReviewAt: '2026-12-15T00:00:00Z',
      repetitions: 1, intervalDays: 14, topics: [],
    },
    {
      id: 'c3', ownerId: 'u1', subjectName: 'Chemistry', title: 'Electrochemistry',
      unit: 'II', weightage: 9, status: 'in_progress', confidence: 3,
      lastRevisedAt: '2026-12-01T00:00:00Z', nextReviewAt: '2026-12-08T00:00:00Z',
      repetitions: 1, intervalDays: 7, topics: [],
    },
  ];
  const due = detectChaptersNeedingRevision(chapters, now);
  assert.deepEqual(due.map((c) => c.id), ['c2', 'c3']);
});

test('rescheduleMissedTasks moves overdue incomplete tasks respecting daily capacity', () => {
  const tasks: StudyTaskItem[] = [
    {
      id: 't1', ownerId: 'u1', subjectName: 'Physics', chapterTitle: 'Optics',
      title: 'Ray Optics Notes', dueDate: '2026-12-08', durationMin: 60,
      priority: 'high', completed: false, taskType: 'study',
    },
    {
      id: 't2', ownerId: 'u1', subjectName: 'Maths', chapterTitle: 'Vectors',
      title: 'Dot Product Drill', dueDate: '2026-12-09', durationMin: 60,
      priority: 'medium', completed: false, taskType: 'practice',
    },
    {
      id: 't3', ownerId: 'u1', subjectName: 'Chem', chapterTitle: 'Solutions',
      title: 'Done Task', dueDate: '2026-12-05', durationMin: 45,
      priority: 'low', completed: true, taskType: 'study',
    },
  ];
  const updated = rescheduleMissedTasks(tasks, '2026-12-10', 1);
  assert.equal(updated.find((t) => t.id === 't1')?.dueDate, '2026-12-10');
  assert.equal(updated.find((t) => t.id === 't2')?.dueDate, '2026-12-11');
  assert.equal(updated.find((t) => t.id === 't3')?.dueDate, '2026-12-05');
});

test('calculateStudyStreak counts consecutive completed session days accurately', () => {
  const sessions: FocusSessionItem[] = [
    { id: '1', ownerId: 'u1', subjectName: 'Physics', mode: 'pomodoro', durationSec: 1500, completed: true, startedAt: '2026-12-10T09:00:00Z' },
    { id: '2', ownerId: 'u1', subjectName: 'Maths', mode: 'pomodoro', durationSec: 1500, completed: true, startedAt: '2026-12-09T09:00:00Z' },
    { id: '3', ownerId: 'u1', subjectName: 'Chem', mode: 'stopwatch', durationSec: 600, completed: true, startedAt: '2026-12-08T09:00:00Z' },
    { id: '4', ownerId: 'u1', subjectName: 'Chem', mode: 'stopwatch', durationSec: 30, completed: true, startedAt: '2026-12-07T09:00:00Z' },
  ];
  assert.equal(calculateStudyStreak(sessions, '2026-12-10'), 3);
  assert.equal(calculateStudyStreak([], '2026-12-10'), 0);
});

test('formatters and safe URL validation behave cleanly', () => {
  assert.equal(calculateCompletionPercent(3, 4), 75);
  assert.equal(calculateCompletionPercent(0, 0), 0);
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(formatDurationClock(3665), '01:01:05');
  assert.equal(formatDurationClock(125), '02:05');
  assert.equal(isSafeHttpUrl('https://cbseacademic.nic.in/sqp.pdf'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
});
