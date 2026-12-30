export type PaperCategory = 'pyq' | 'sample_paper' | 'marking_scheme' | 'compartment' | 'other';

export interface CatalogPaper {
  id: string;
  title: string;
  subject: string;
  session: string;
  year: number;
  category: PaperCategory;
  setLabel?: string;
  url: string;
  solutionUrl?: string;
}

const QP_PAGE = 'https://www.cbse.gov.in/cbsenew/question-paper.html';
const MS_PAGE = 'https://www.cbse.gov.in/cbsenew/marking-scheme.html';

const SUBJECTS = [
  'Physics',
  'Chemistry',
  'Mathematics',
  'English',
  'Information Technology',
  'Hindustani Music Vocal',
] as const;

const YEARS = [2026, 2025, 2024, 2023, 2022] as const;

export const CBSE_PAPERS_CATALOG: CatalogPaper[] = YEARS.flatMap((year) => {
  const session = `${year - 1}-${String(year).slice(2)}`;
  return SUBJECTS.flatMap((subject) => {
    const slug = subject.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return [
      {
        id: `${slug}-${year}-main-qp`,
        title: `CBSE Class 12 ${subject} ${year} Main Board Question Papers`,
        subject,
        session,
        year,
        category: 'pyq' as PaperCategory,
        setLabel: 'All Sets',
        url: QP_PAGE,
        solutionUrl: MS_PAGE,
      },
      {
        id: `${slug}-${year}-comp-qp`,
        title: `CBSE Class 12 ${subject} ${year} Compartment Question Papers`,
        subject,
        session,
        year,
        category: 'compartment' as PaperCategory,
        setLabel: 'All Sets',
        url: QP_PAGE,
        solutionUrl: MS_PAGE,
      },
      {
        id: `${slug}-${year}-main-ms`,
        title: `CBSE Class 12 ${subject} ${year} Main Board Marking Schemes`,
        subject,
        session,
        year,
        category: 'marking_scheme' as PaperCategory,
        setLabel: 'All Sets',
        url: MS_PAGE,
      },
    ];
  });
});
