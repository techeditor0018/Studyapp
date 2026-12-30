export interface DerivationStep {
  title: string;
  equation: string;
  explanation: string;
}

export interface DerivationMcq {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface DerivationItem {
  id: string;
  chapter: string;
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  marks: number;
  diagramKey?: string;
  given: string[];
  statement: string;
  steps: DerivationStep[];
  finalFormula: string;
  commonMistakes: string[];
  pyqTips: string[];
  practiceMcqs: DerivationMcq[];
}

export const ALL_DERIVATIONS: DerivationItem[] = [
  {
    id: 'gauss-infinite-wire',
    chapter: 'Electric Charges and Fields',
    title: 'Electric Field Due to an Infinitely Long Straight Charged Wire',
    difficulty: 'easy',
    marks: 3,
    given: ['Linear charge density λ', 'Perpendicular distance r'],
    statement: 'Using Gauss’s Law, derive the expression for electric field at distance r from an infinitely long straight uniformly charged wire.',
    steps: [
      { title: 'Choose Gaussian Surface', equation: 'Cylinder of radius r and length L', explanation: 'Coaxial with the wire.' },
      { title: 'Apply Gauss’s Law', equation: 'E · 2πrL = λL / ε₀', explanation: 'Flux through flat caps is zero.' },
    ],
    finalFormula: 'E = λ / (2πε₀r)',
    commonMistakes: ['Forgetting to state why flux through end caps is zero.'],
    pyqTips: ['Draw a neat labelled cylindrical Gaussian surface.'],
    practiceMcqs: [
      {
        question: 'Electric field due to an infinitely long wire varies with distance r as:',
        options: ['1/r', '1/r²', 'r', 'Constant'],
        correctIndex: 0,
        explanation: 'E = λ / (2πε₀r), so E ∝ 1/r.',
      },
    ],
  },
];

export function getDerivationChapters(): string[] {
  return Array.from(new Set(ALL_DERIVATIONS.map((d) => d.chapter)));
}
