import {
  getClass12ChaptersForSubject,
  type Class12ChapterItem,
} from '../data/class12Chapters';

export interface ChapterSelectionState {
  allChapters: boolean;
  selectedChapterIds: string[];
}

export const INITIAL_CHAPTER_SELECTION: ChapterSelectionState = {
  allChapters: true,
  selectedChapterIds: [],
};

export function createInitialChapterSelection(): ChapterSelectionState {
  return { allChapters: true, selectedChapterIds: [] };
}

/**
 * Toggles the "All Chapters" option:
 * - Turning it ON clears individual selections so the full subject syllabus applies.
 * - Turning it OFF leaves individual checkboxes empty so the student can pick specific chapters.
 */
export function toggleAllChapters(
  current: ChapterSelectionState
): ChapterSelectionState {
  return {
    allChapters: !current.allChapters,
    selectedChapterIds: [],
  };
}

/**
 * Toggles a single chapter checkbox when "All Chapters" is not active.
 * Rejects chapter IDs that do not belong to the active subject's chapter list.
 */
export function toggleSingleChapter(
  current: ChapterSelectionState,
  chapterId: string,
  subjectChapters: Class12ChapterItem[]
): ChapterSelectionState {
  if (current.allChapters) {
    return current;
  }
  const validIds = new Set(subjectChapters.map((c) => c.id));
  if (!validIds.has(chapterId)) {
    return current;
  }
  const exists = current.selectedChapterIds.includes(chapterId);
  const nextIds = exists
    ? current.selectedChapterIds.filter((id) => id !== chapterId)
    : [...current.selectedChapterIds, chapterId];

  return {
    allChapters: false,
    selectedChapterIds: nextIds,
  };
}

export function getSelectedChapterCount(
  state: ChapterSelectionState,
  subjectChapters: Class12ChapterItem[]
): number {
  if (state.allChapters) return subjectChapters.length;
  const validIds = new Set(subjectChapters.map((c) => c.id));
  return state.selectedChapterIds.filter((id) => validIds.has(id)).length;
}

export interface ResolvedChapterScope {
  allSelected: boolean;
  chapters: string[];
  label: string;
  count: number;
  total: number;
}

/**
 * Resolves the active chapter selection into the exact payload passed to the quiz generator API.
 */
export function resolveChapterScope(
  subject: string,
  state: ChapterSelectionState
): ResolvedChapterScope {
  const subjectChapters = getClass12ChaptersForSubject(subject);
  const total = subjectChapters.length;

  if (state.allChapters) {
    return {
      allSelected: true,
      chapters: subjectChapters.map((c) => c.title),
      label: 'All Chapters',
      count: total,
      total,
    };
  }

  const chosen = subjectChapters.filter((c) =>
    state.selectedChapterIds.includes(c.id)
  );
  const titles = chosen.map((c) => c.title);

  let label = 'No chapter selected';
  if (titles.length === 1) {
    label = titles[0];
  } else if (titles.length > 1) {
    label = titles.length === total
      ? 'All Chapters'
      : `${titles.length} Chapters (${titles.slice(0, 2).join(', ')}${titles.length > 2 ? '…' : ''})`;
  }

  return {
    allSelected: titles.length === total && total > 0,
    chapters: titles,
    label,
    count: titles.length,
    total,
  };
}
