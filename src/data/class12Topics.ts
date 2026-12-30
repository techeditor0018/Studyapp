export interface ChapterTopicGroup {
  chapterId: string;
  chapterTitle: string;
  topics: string[];
}

export function buildTopicKey(chapterId: string, topic: string): string {
  return `${chapterId}::${topic}`;
}

export function getTopicsForChapter(chapterTitle: string): string[] {
  return [`Core Concepts of ${chapterTitle}`, `Key Formulas & Derivations`, `Board PYQs & Numericals`];
}

export function getTopicGroupsForChapters(
  chapters: Array<{ id: string; title: string }>
): ChapterTopicGroup[] {
  return chapters.map((ch) => ({
    chapterId: ch.id,
    chapterTitle: ch.title,
    topics: getTopicsForChapter(ch.title),
  }));
}
