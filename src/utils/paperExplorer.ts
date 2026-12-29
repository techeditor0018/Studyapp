import type { CatalogPaper, PaperCategory } from '../data/cbsePapersCatalog';

export interface ExplorerSubjectOption {
  name: string;
  shortLabel: string;
  code: string;
  isPCM: boolean;
}

export const EXPLORER_SUBJECTS: ExplorerSubjectOption[] = [
  { name: 'Physics', shortLabel: 'Physics', code: '042', isPCM: true },
  { name: 'Chemistry', shortLabel: 'Chemistry', code: '043', isPCM: true },
  { name: 'Mathematics', shortLabel: 'Mathematics', code: '041', isPCM: true },
  { name: 'English Core', shortLabel: 'English', code: '301', isPCM: false },
  { name: 'Computer Science', shortLabel: 'Computer Sci', code: '083', isPCM: false },
];

export interface PaperCategoryOption {
  id: PaperCategory;
  label: string;
  shortLabel: string;
  description: string;
  sourceHint: string;
}

export const PAPER_CATEGORIES: PaperCategoryOption[] = [
  {
    id: 'sample',
    label: 'Sample Papers',
    shortLabel: 'Sample Papers',
    description: 'Official CBSE Sample Question Papers, Additional Practice Sets & Marking Schemes.',
    sourceHint: 'cbseacademic.nic.in',
  },
  {
    id: 'previous_year',
    label: 'Previous Year Papers',
    shortLabel: 'Previous Year Papers',
    description: 'Actual CBSE Board Exam question papers & marking schemes (Main & Supplementary).',
    sourceHint: 'cbse.gov.in',
  },
];

export const ALL_SETS_VALUE = 'ALL_SETS';
export const MIN_SUPPORTED_SESSION = '2022-23';

export function isSupportedSession(sessionYear: string): boolean {
  const match = /^(\d{4})/.exec((sessionYear || '').trim());
  if (!match) return false;
  return Number(match[1]) >= 2022;
}

export function formatSessionLabel(sessionYear: string): string {
  const clean = (sessionYear || '').trim();
  if (!clean) return 'All Sessions';
  return clean.replace('-', '–');
}

/**
 * Strictly separates official Sample Papers from Previous Year Board Exam papers.
 * Never classifies a sample/SQP/practice paper as a previous year board exam paper.
 */
export function classifyPaperCategory(raw: string): PaperCategory {
  const s = (raw || '').toLowerCase();
  if (
    /\b(sqp|sample|practice|model paper|additional pq|pq)\b/.test(s) &&
    !/\b(board exam|pyq|previous year|compartment|supplementary)\b/.test(s)
  ) {
    return 'sample';
  }
  if (/\b(pyq|previous year|board exam|compartment|comptt|supplementary)\b/.test(s)) {
    return 'previous_year';
  }
  return 'sample';
}

export function getSubjectCounts(catalog: CatalogPaper[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const s of EXPLORER_SUBJECTS) counts[s.name] = 0;
  for (const item of catalog) {
    if (!isSupportedSession(item.sessionYear)) continue;
    counts[item.subjectName] = (counts[item.subjectName] || 0) + 1;
  }
  return counts;
}

export function getCategoryCounts(
  catalog: CatalogPaper[],
  subjectName: string
): Record<PaperCategory, number> {
  const counts: Record<PaperCategory, number> = { sample: 0, previous_year: 0 };
  for (const item of catalog) {
    if (!isSupportedSession(item.sessionYear)) continue;
    if (item.subjectName !== subjectName) continue;
    counts[item.category] += 1;
  }
  return counts;
}

/**
 * Returns ONLY verified sessions from 2022-23 onwards that contain at least one paper
 * for the selected subject and paper category, sorted newest first.
 */
export function getAvailableSessions(
  catalog: CatalogPaper[],
  subjectName: string,
  category: PaperCategory
): string[] {
  const seen = new Set<string>();
  for (const item of catalog) {
    if (
      item.subjectName === subjectName &&
      item.category === category &&
      isSupportedSession(item.sessionYear)
    ) {
      seen.add(item.sessionYear);
    }
  }
  return Array.from(seen).sort((a, b) => b.localeCompare(a));
}

const SET_PRIORITY: Record<string, number> = {
  'Official SQP': 1,
  'Practice Paper Set 1': 2,
  'Practice Paper Set 2': 3,
  'Term 1': 4,
  'Term 2': 5,
  'Practice Paper (Term 2)': 6,
  'Main Exam (Single Paper)': 1,
  'Main Exam (All Sets)': 2,
  'Supplementary (All Sets)': 3,
};

/**
 * Returns ONLY verified available sets for the selected subject, category, and session.
 */
export function getAvailableSets(
  catalog: CatalogPaper[],
  subjectName: string,
  category: PaperCategory,
  sessionYear: string
): string[] {
  if (!sessionYear) return [];
  const seen = new Set<string>();
  for (const item of catalog) {
    if (
      item.subjectName === subjectName &&
      item.category === category &&
      item.sessionYear === sessionYear &&
      item.setLabel
    ) {
      seen.add(item.setLabel);
    }
  }
  return Array.from(seen).sort((a, b) => {
    const pA = SET_PRIORITY[a] ?? 50;
    const pB = SET_PRIORITY[b] ?? 50;
    if (pA !== pB) return pA - pB;
    return a.localeCompare(b);
  });
}

export interface ExplorerFilter {
  subjectName: string;
  category: PaperCategory;
  sessionYear: string;
  setLabel: string;
}

export function resolveCascadingFilter(
  catalog: CatalogPaper[],
  next: Partial<ExplorerFilter>,
  prev?: ExplorerFilter
): ExplorerFilter {
  const subjectName = next.subjectName ?? prev?.subjectName ?? EXPLORER_SUBJECTS[0].name;
  const category = next.category ?? prev?.category ?? 'sample';
  const sessions = getAvailableSessions(catalog, subjectName, category);
  const candidateSession = next.sessionYear !== undefined ? next.sessionYear : prev?.sessionYear;
  const sessionYear =
    candidateSession && sessions.includes(candidateSession)
      ? candidateSession
      : (sessions[0] || '');

  const sets = getAvailableSets(catalog, subjectName, category, sessionYear);
  const candidateSet = next.setLabel !== undefined ? next.setLabel : prev?.setLabel;
  let setLabel = ALL_SETS_VALUE;
  if (candidateSet === ALL_SETS_VALUE) {
    setLabel = ALL_SETS_VALUE;
  } else if (candidateSet && sets.includes(candidateSet)) {
    setLabel = candidateSet;
  } else if (sets.length === 1) {
    setLabel = sets[0];
  } else {
    setLabel = ALL_SETS_VALUE;
  }

  return { subjectName, category, sessionYear, setLabel };
}

export function filterStructuredPapers(
  catalog: CatalogPaper[],
  filter: ExplorerFilter
): CatalogPaper[] {
  const filtered = catalog.filter((item) => {
    if (!isSupportedSession(item.sessionYear)) return false;
    if (item.subjectName !== filter.subjectName) return false;
    if (item.category !== filter.category) return false;
    if (filter.sessionYear && item.sessionYear !== filter.sessionYear) return false;
    if (filter.setLabel && filter.setLabel !== ALL_SETS_VALUE && item.setLabel !== filter.setLabel) {
      return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (a.sessionYear !== b.sessionYear) return b.sessionYear.localeCompare(a.sessionYear);
    const pA = SET_PRIORITY[a.setLabel] ?? 50;
    const pB = SET_PRIORITY[b.setLabel] ?? 50;
    if (pA !== pB) return pA - pB;
    const kindOrder = (k: CatalogPaper['paperKind']) => (k === 'Marking Scheme' ? 1 : 0);
    return kindOrder(a.paperKind) - kindOrder(b.paperKind);
  });
}

const QUERY_ALIASES: Record<string, string[]> = {
  maths: ['mathematics'],
  math: ['mathematics'],
  cs: ['computer', 'science', '083'],
  comp: ['computer'],
  eng: ['english'],
  phy: ['physics', '042'],
  chem: ['chemistry', '043'],
  pyq: ['previous', 'year', 'board'],
  sqp: ['sample'],
  ms: ['marking', 'scheme'],
  comptt: ['supplementary'],
  compartment: ['supplementary'],
  supp: ['supplementary'],
};

export function searchStructuredPapers(
  catalog: CatalogPaper[],
  rawQuery: string
): CatalogPaper[] {
  const trimmed = (rawQuery || '').trim().toLowerCase();
  if (!trimmed) return [];

  const tokens = trimmed
    .split(/[\s,/]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && t !== 'class' && t !== '12' && t !== 'cbse' && t !== 'xii');

  if (tokens.length === 0) {
    return catalog.filter((p) => isSupportedSession(p.sessionYear)).slice(0, 20);
  }

  const scored: Array<{ paper: CatalogPaper; score: number }> = [];
  for (const paper of catalog) {
    if (!isSupportedSession(paper.sessionYear)) continue;
    const haystack = [
      paper.title,
      paper.subjectName,
      paper.paperCode,
      paper.category === 'sample' ? 'sample paper sqp' : 'previous year paper pyq board exam',
      paper.paperKind,
      paper.sessionYear,
      paper.sessionYear.replace('-', ' '),
      paper.examYear || '',
      paper.setLabel,
      paper.sourceName,
      paper.format,
    ]
      .join(' ')
      .toLowerCase();

    let matchesAll = true;
    let score = 0;

    const words = haystack.split(/[^a-z0-9-]+/).filter(Boolean);
    const hasWordMatch = (candidate: string) =>
      words.some((w) => w === candidate || w.startsWith(candidate));

    for (const token of tokens) {
      const isShort = token.length <= 4;
      const expansions = [token, ...(QUERY_ALIASES[token] || [])];
      const matchedExact = isShort
        ? hasWordMatch(token) || haystack.includes(token) && /^\d+$/.test(token)
        : haystack.includes(token);
      const matchedAlias = expansions.some((e) =>
        e.length <= 4 ? hasWordMatch(e) : haystack.includes(e)
      );
      if (!matchedAlias) {
        matchesAll = false;
        break;
      }
      score += matchedExact ? 3 : 2;
      if (paper.subjectName.toLowerCase().includes(token) || (QUERY_ALIASES[token] || []).some((e) => paper.subjectName.toLowerCase().includes(e))) {
        score += 2;
      }
      if (paper.sessionYear.includes(token) || (paper.examYear && paper.examYear.includes(token))) {
        score += 2;
      }
      if (paper.paperCode === token) score += 4;
    }

    if (matchesAll) {
      if (paper.paperKind !== 'Marking Scheme') score += 1;
      scored.push({ paper, score });
    }
  }

  return scored
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.paper.sessionYear !== b.paper.sessionYear) {
        return b.paper.sessionYear.localeCompare(a.paper.sessionYear);
      }
      return a.paper.title.localeCompare(b.paper.title);
    })
    .map((s) => s.paper);
}

export function buildPaperHunterQuery(filter: ExplorerFilter): string {
  const categoryLabel =
    filter.category === 'sample'
      ? 'Sample Question Paper and Marking Scheme'
      : 'Previous Year Board Exam Question Paper and Marking Scheme';
  const sessionPart = filter.sessionYear ? ` ${filter.sessionYear}` : '';
  const setPart =
    filter.setLabel && filter.setLabel !== ALL_SETS_VALUE ? ` ${filter.setLabel}` : '';
  return `Class 12 ${filter.subjectName} ${categoryLabel}${sessionPart}${setPart} site:cbseacademic.nic.in OR site:cbse.gov.in`;
}
