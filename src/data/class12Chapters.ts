export interface Class12ChapterItem {
  id: string;
  subject: string;
  title: string;
  unit?: string;
}

export const CBSE_CLASS_12_ACADEMIC_SESSION = '2025-26';

export const CLASS_12_SUBJECT_NAMES = ['Physics', 'Chemistry', 'Mathematics'] as const;

const CHAPTERS_BY_SUBJECT: Record<string, string[]> = {
  Physics: [
    'Electric Charges and Fields',
    'Electrostatic Potential and Capacitance',
    'Current Electricity',
    'Moving Charges and Magnetism',
    'Magnetism and Matter',
    'Electromagnetic Induction',
    'Alternating Current',
    'Electromagnetic Waves',
    'Ray Optics and Optical Instruments',
    'Wave Optics',
    'Dual Nature of Radiation and Matter',
    'Atoms',
    'Nuclei',
    'Semiconductor Electronics',
  ],
  Chemistry: [
    'Solutions',
    'Electrochemistry',
    'Chemical Kinetics',
    'd and f Block Elements',
    'Coordination Compounds',
    'Haloalkanes and Haloarenes',
    'Alcohols, Phenols and Ethers',
    'Aldehydes, Ketones and Carboxylic Acids',
    'Amines',
    'Biomolecules',
  ],
  Mathematics: [
    'Relations and Functions',
    'Inverse Trigonometric Functions',
    'Matrices',
    'Determinants',
    'Continuity and Differentiability',
    'Application of Derivatives',
    'Integrals',
    'Application of Integrals',
    'Differential Equations',
    'Vector Algebra',
    'Three Dimensional Geometry',
    'Linear Programming',
    'Probability',
  ],
};

export function getClass12ChaptersForSubject(subject: string): Class12ChapterItem[] {
  const list = CHAPTERS_BY_SUBJECT[subject] || CHAPTERS_BY_SUBJECT.Physics;
  return list.map((title, idx) => ({
    id: `${subject.toLowerCase()}-ch-${idx + 1}`,
    subject,
    title,
    unit: `Chapter ${idx + 1}`,
  }));
}
