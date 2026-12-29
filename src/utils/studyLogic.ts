import type { ChapterItem, FocusSessionItem, StudyTaskItem } from '../types';

export interface SpacedRepetitionResult {
  repetitions: number;
  intervalDays: number;
  nextReviewAt: string;
  lastRevisedAt: string;
}

/**
 * Pure SM-2 inspired spaced repetition scheduler.
 * Quality rating: 1 = forgot, 2 = hard, 3 = good, 4 = easy, 5 = mastered.
 */
export function computeNextRevision(
  current: { repetitions: number; intervalDays: number },
  quality: number,
  nowDate: Date = new Date()
): SpacedRepetitionResult {
  const clampedQ = Math.max(1, Math.min(5, Math.round(quality)));
  let repetitions = current.repetitions || 0;
  let intervalDays = current.intervalDays || 0;

  if (clampedQ < 3) {
    repetitions = 0;
    intervalDays = 1;
  } else {
    repetitions += 1;
    if (repetitions === 1) intervalDays = 1;
    else if (repetitions === 2) intervalDays = 3;
    else if (repetitions === 3) intervalDays = 7;
    else {
      const multiplier = clampedQ === 5 ? 2.4 : clampedQ === 4 ? 2.0 : 1.6;
      intervalDays = Math.min(180, Math.round(Math.max(1, intervalDays) * multiplier));
    }
  }

  const next = new Date(nowDate.getTime());
  next.setDate(next.getDate() + intervalDays);

  return {
    repetitions,
    intervalDays,
    lastRevisedAt: nowDate.toISOString(),
    nextReviewAt: next.toISOString(),
  };
}

/**
 * Detects overdue or low-confidence chapters requiring immediate revision.
 */
export function detectChaptersNeedingRevision(
  chapters: ChapterItem[],
  nowDate: Date = new Date()
): ChapterItem[] {
  const nowMs = nowDate.getTime();
  return chapters
    .filter((ch) => {
      if (ch.status === 'needs_revision') return true;
      if (ch.status === 'completed' && ch.confidence <= 2) return true;
      if (ch.nextReviewAt) {
        const dueMs = Date.parse(ch.nextReviewAt);
        if (!Number.isNaN(dueMs) && dueMs <= nowMs) return true;
      }
      return false;
    })
    .sort((a, b) => a.confidence - b.confidence);
}

/**
 * Auto-reschedules missed incomplete tasks from past dates into upcoming days
 * while respecting the student's daily study hour capacity.
 */
export function rescheduleMissedTasks(
  tasks: StudyTaskItem[],
  todayIsoDate: string,
  dailyHoursCapacity: number
): StudyTaskItem[] {
  const maxMinPerDay = Math.max(60, Math.round(dailyHoursCapacity * 60));
  const usedMinutes = new Map<string, number>();

  for (const t of tasks) {
    if (!t.completed && t.dueDate >= todayIsoDate) {
      usedMinutes.set(t.dueDate, (usedMinutes.get(t.dueDate) || 0) + t.durationMin);
    }
  }

  const addDays = (isoDate: string, offset: number): string => {
    const d = new Date(`${isoDate}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  };

  const priorityRank = { high: 0, medium: 1, low: 2 };
  const missed = tasks
    .filter((t) => !t.completed && t.dueDate && t.dueDate < todayIsoDate)
    .sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

  const reassigned = new Map<string, string>();
  for (const task of missed) {
    let dayOffset = 0;
    while (dayOffset < 30) {
      const candidate = addDays(todayIsoDate, dayOffset);
      const current = usedMinutes.get(candidate) || 0;
      if (current + task.durationMin <= maxMinPerDay || dayOffset === 29) {
        reassigned.set(task.id, candidate);
        usedMinutes.set(candidate, current + task.durationMin);
        break;
      }
      dayOffset += 1;
    }
  }

  return tasks.map((t) => {
    const nextDate = reassigned.get(t.id);
    return nextDate ? { ...t, dueDate: nextDate } : t;
  });
}

/**
 * Calculates consecutive study streak days strictly from real completed sessions.
 */
export function calculateStudyStreak(
  sessions: FocusSessionItem[],
  todayIsoDate: string = new Date().toISOString().slice(0, 10)
): number {
  const days = new Set<string>();
  for (const s of sessions) {
    if (s.completed && s.durationSec >= 60 && s.startedAt) {
      days.add(s.startedAt.slice(0, 10));
    }
  }
  if (days.size === 0) return 0;

  let cursor = new Date(`${todayIsoDate}T00:00:00Z`);
  if (!days.has(cursor.toISOString().slice(0, 10))) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
    if (!days.has(cursor.toISOString().slice(0, 10))) {
      return 0;
    }
  }

  let streak = 0;
  while (days.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export function calculateCompletionPercent(done: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((done / total) * 100)));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatDurationClock(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

export function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function makeSafeDocId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 16) || 'item';
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12);
  return `${cleanPrefix}_${Date.now().toString(36)}_${rand}`;
}
