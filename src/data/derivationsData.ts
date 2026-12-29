import { CHEMISTRY_DERIVATIONS } from './chemistryDerivations';
import { PHYSICS_DERIVATIONS_PART1 } from './physicsDerivationsPart1';
import { PHYSICS_DERIVATIONS_PART2 } from './physicsDerivationsPart2';
import type { DerivationEntry, DerivationSubject } from '../types';

export const ALL_DERIVATIONS: DerivationEntry[] = [
  ...PHYSICS_DERIVATIONS_PART1,
  ...PHYSICS_DERIVATIONS_PART2,
  ...CHEMISTRY_DERIVATIONS,
];

export interface DerivationChapterSummary {
  chapterId: string;
  subject: DerivationSubject;
  chapterTitle: string;
  unit: string;
  derivations: DerivationEntry[];
  excludedNote?: string;
}

const EXCLUDED_SYLLABUS_NOTES: Record<string, string> = {
  'phy-ch3': 'Rationalised CBSE note: Meter Bridge and Potentiometer are excluded from recent CBSE Class 12 board exams.',
  'phy-ch4': 'Rationalised CBSE note: Cyclotron and Toroid derivations are excluded from recent CBSE Class 12 board exams.',
  'chem-ch1': 'Note: Check latest annual CBSE curriculum PDF for any topic updates before final board exams.',
};

export function getDerivationChapters(subject?: DerivationSubject): DerivationChapterSummary[] {
  const map = new Map<string, DerivationChapterSummary>();
  for (const d of ALL_DERIVATIONS) {
    if (subject && d.subject !== subject) continue;
    const existing = map.get(d.chapterId);
    if (existing) {
      existing.derivations.push(d);
    } else {
      map.set(d.chapterId, {
        chapterId: d.chapterId,
        subject: d.subject,
        chapterTitle: d.chapterTitle,
        unit: d.unit,
        derivations: [d],
        excludedNote: EXCLUDED_SYLLABUS_NOTES[d.chapterId],
      });
    }
  }
  return Array.from(map.values());
}

export function getDerivationById(id: string): DerivationEntry | undefined {
  return ALL_DERIVATIONS.find((d) => d.id === id);
}
