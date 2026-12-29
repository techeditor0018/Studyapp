import { getClass12ChaptersForSubject } from '../data/class12Chapters';
import { buildTopicKey, getTopicGroupsForChapters, type ChapterTopicGroup } from '../data/class12Topics';
import { resolveChapterScope, type ChapterSelectionState } from './chapterSelection';
import type { StudentClass } from '../types';

export const FIXED_STUDIO_CLASS: StudentClass = '12';
export const FIXED_STUDIO_LANGUAGE = 'English';
export const FIXED_STUDIO_EXAM_FOCUS = 'CBSE Board';
export const FIXED_STUDIO_DIFFICULTY = 'board' as const;

export type StudioLengthValue = 'concise' | 'standard' | 'comprehensive';

export interface StudioLengthOption {
  value: StudioLengthValue;
  label: string;
  description: string;
}

export const STUDIO_LENGTH_OPTIONS: StudioLengthOption[] = [
  {
    value: 'concise',
    label: 'Quick Revision',
    description: 'Short and concise notes — key concepts, formulas and quick points for last-minute revision.',
  },
  {
    value: 'standard',
    label: 'Standard Notes',
    description: 'Balanced explanations with important definitions, concepts, formulas and examples.',
  },
  {
    value: 'comprehensive',
    label: 'Detailed Notes',
    description: 'Step-by-step concepts, derivations, worked examples and important applications.',
  },
];

export function getStudioLengthLabel(value: string): string {
  return STUDIO_LENGTH_OPTIONS.find((opt) => opt.value === value)?.label || value;
}

export interface TopicSelectionState {
  allTopics: boolean;
  selectedTopicKeys: string[];
}

export function createInitialTopicSelection(): TopicSelectionState {
  return { allTopics: true, selectedTopicKeys: [] };
}

export function toggleAllTopics(current: TopicSelectionState): TopicSelectionState {
  return {
    allTopics: !current.allTopics,
    selectedTopicKeys: [],
  };
}

export function toggleSingleTopic(
  current: TopicSelectionState,
  topicKey: string,
  validTopicKeys: string[]
): TopicSelectionState {
  if (current.allTopics) return current;
  const validSet = new Set(validTopicKeys);
  if (!validSet.has(topicKey)) return current;

  const exists = current.selectedTopicKeys.includes(topicKey);
  return {
    allTopics: false,
    selectedTopicKeys: exists
      ? current.selectedTopicKeys.filter((k) => k !== topicKey)
      : [...current.selectedTopicKeys, topicKey],
  };
}

/**
 * Drops any topic keys belonging to chapters that are no longer selected.
 */
export function pruneTopicsForGroups(
  current: TopicSelectionState,
  groups: ChapterTopicGroup[]
): TopicSelectionState {
  if (current.allTopics) return current;
  const validSet = new Set<string>();
  for (const g of groups) {
    for (const t of g.topics) {
      validSet.add(buildTopicKey(g.chapterId, t));
    }
  }
  const filtered = current.selectedTopicKeys.filter((k) => validSet.has(k));
  if (filtered.length === current.selectedTopicKeys.length) return current;
  return { allTopics: false, selectedTopicKeys: filtered };
}

export interface ResolvedStudioScope {
  allChapters: boolean;
  chapters: string[];
  chapterCount: number;
  totalChapters: number;
  chapterLabel: string;
  allTopics: boolean;
  topicGroups: ChapterTopicGroup[];
  validTopicKeys: string[];
  selectedTopics: string[];
  topicCount: number;
  totalTopics: number;
  titlePrefix: string;
  canGenerate: boolean;
}

/**
 * Resolves Subject -> Chapter(s) -> Topic(s) scope cleanly for Study Studio
 * so AI generation stays strictly inside the chosen Class 12 syllabus scope.
 */
export function resolveStudioScope(
  subject: string,
  chapterState: ChapterSelectionState,
  topicState: TopicSelectionState
): ResolvedStudioScope {
  const subjectChapters = getClass12ChaptersForSubject(subject);
  const chapterScope = resolveChapterScope(subject, chapterState);

  if (chapterState.allChapters) {
    return {
      allChapters: true,
      chapters: chapterScope.chapters,
      chapterCount: chapterScope.count,
      totalChapters: chapterScope.total,
      chapterLabel: 'All Chapters',
      allTopics: true,
      topicGroups: [],
      validTopicKeys: [],
      selectedTopics: [],
      topicCount: 0,
      totalTopics: 0,
      titlePrefix: `${subject} (All Chapters)`,
      canGenerate: chapterScope.count > 0,
    };
  }

  const chosenChapters = subjectChapters.filter((ch) =>
    chapterState.selectedChapterIds.includes(ch.id)
  );
  const topicGroups = getTopicGroupsForChapters(chosenChapters);
  const validTopicKeys: string[] = [];
  const topicLabelByKey = new Map<string, string>();
  for (const g of topicGroups) {
    for (const t of g.topics) {
      const key = buildTopicKey(g.chapterId, t);
      validTopicKeys.push(key);
      topicLabelByKey.set(key, `${t} (${g.chapterTitle})`);
    }
  }

  const totalTopics = validTopicKeys.length;
  const selectedTopics = topicState.allTopics
    ? []
    : topicState.selectedTopicKeys
        .filter((k) => topicLabelByKey.has(k))
        .map((k) => topicLabelByKey.get(k) as string);

  const effectiveAllTopics = topicState.allTopics || totalTopics === 0;
  const topicCount = effectiveAllTopics ? totalTopics : selectedTopics.length;
  const canGenerate = chapterScope.count > 0 && (effectiveAllTopics || selectedTopics.length > 0);

  return {
    allChapters: false,
    chapters: chapterScope.chapters,
    chapterCount: chapterScope.count,
    totalChapters: chapterScope.total,
    chapterLabel: chapterScope.label,
    allTopics: effectiveAllTopics,
    topicGroups,
    validTopicKeys,
    selectedTopics,
    topicCount,
    totalTopics,
    titlePrefix: chapterScope.label,
    canGenerate,
  };
}
