export const CBSE_CLASS_12_ACADEMIC_SESSION = '2025–26';

export interface Class12ChapterItem {
  id: string;
  number: number;
  title: string;
  unit: string;
  subjectCode: string;
}

export interface Class12SubjectCatalog {
  name: string;
  code: string;
  chapters: Class12ChapterItem[];
}

/**
 * Maintainable CBSE Class 12 chapter catalog based on the rationalised NCERT curriculum.
 * Update CBSE_CLASS_12_ACADEMIC_SESSION and chapter entries here for future academic sessions.
 * Dropped/deleted chapters (e.g. Solid State, Surface Chemistry, Polymers, Metallurgy,
 * Chemistry in Everyday Life) are intentionally excluded.
 */
export const CLASS_12_CHAPTER_CATALOG: Class12SubjectCatalog[] = [
  {
    name: 'Physics',
    code: '042',
    chapters: [
      { id: 'phy-1', number: 1, title: 'Electric Charges and Fields', unit: 'Unit I: Electrostatics', subjectCode: '042' },
      { id: 'phy-2', number: 2, title: 'Electrostatic Potential and Capacitance', unit: 'Unit I: Electrostatics', subjectCode: '042' },
      { id: 'phy-3', number: 3, title: 'Current Electricity', unit: 'Unit II: Current Electricity', subjectCode: '042' },
      { id: 'phy-4', number: 4, title: 'Moving Charges and Magnetism', unit: 'Unit III: Magnetic Effects of Current and Magnetism', subjectCode: '042' },
      { id: 'phy-5', number: 5, title: 'Magnetism and Matter', unit: 'Unit III: Magnetic Effects of Current and Magnetism', subjectCode: '042' },
      { id: 'phy-6', number: 6, title: 'Electromagnetic Induction', unit: 'Unit IV: Electromagnetic Induction and Alternating Currents', subjectCode: '042' },
      { id: 'phy-7', number: 7, title: 'Alternating Current', unit: 'Unit IV: Electromagnetic Induction and Alternating Currents', subjectCode: '042' },
      { id: 'phy-8', number: 8, title: 'Electromagnetic Waves', unit: 'Unit V: Electromagnetic Waves', subjectCode: '042' },
      { id: 'phy-9', number: 9, title: 'Ray Optics and Optical Instruments', unit: 'Unit VI: Optics', subjectCode: '042' },
      { id: 'phy-10', number: 10, title: 'Wave Optics', unit: 'Unit VI: Optics', subjectCode: '042' },
      { id: 'phy-11', number: 11, title: 'Dual Nature of Radiation and Matter', unit: 'Unit VII: Dual Nature of Radiation and Matter', subjectCode: '042' },
      { id: 'phy-12', number: 12, title: 'Atoms', unit: 'Unit VIII: Atoms and Nuclei', subjectCode: '042' },
      { id: 'phy-13', number: 13, title: 'Nuclei', unit: 'Unit VIII: Atoms and Nuclei', subjectCode: '042' },
      { id: 'phy-14', number: 14, title: 'Semiconductor Electronics: Materials, Devices and Simple Circuits', unit: 'Unit IX: Electronic Devices', subjectCode: '042' },
    ],
  },
  {
    name: 'Chemistry',
    code: '043',
    chapters: [
      { id: 'chem-1', number: 1, title: 'Solutions', unit: 'Physical Chemistry', subjectCode: '043' },
      { id: 'chem-2', number: 2, title: 'Electrochemistry', unit: 'Physical Chemistry', subjectCode: '043' },
      { id: 'chem-3', number: 3, title: 'Chemical Kinetics', unit: 'Physical Chemistry', subjectCode: '043' },
      { id: 'chem-4', number: 4, title: 'The d- and f-Block Elements', unit: 'Inorganic Chemistry', subjectCode: '043' },
      { id: 'chem-5', number: 5, title: 'Coordination Compounds', unit: 'Inorganic Chemistry', subjectCode: '043' },
      { id: 'chem-6', number: 6, title: 'Haloalkanes and Haloarenes', unit: 'Organic Chemistry', subjectCode: '043' },
      { id: 'chem-7', number: 7, title: 'Alcohols, Phenols and Ethers', unit: 'Organic Chemistry', subjectCode: '043' },
      { id: 'chem-8', number: 8, title: 'Aldehydes, Ketones and Carboxylic Acids', unit: 'Organic Chemistry', subjectCode: '043' },
      { id: 'chem-9', number: 9, title: 'Amines', unit: 'Organic Chemistry', subjectCode: '043' },
      { id: 'chem-10', number: 10, title: 'Biomolecules', unit: 'Organic Chemistry', subjectCode: '043' },
    ],
  },
  {
    name: 'Mathematics',
    code: '041',
    chapters: [
      { id: 'math-1', number: 1, title: 'Relations and Functions', unit: 'Unit I: Relations and Functions', subjectCode: '041' },
      { id: 'math-2', number: 2, title: 'Inverse Trigonometric Functions', unit: 'Unit I: Relations and Functions', subjectCode: '041' },
      { id: 'math-3', number: 3, title: 'Matrices', unit: 'Unit II: Algebra', subjectCode: '041' },
      { id: 'math-4', number: 4, title: 'Determinants', unit: 'Unit II: Algebra', subjectCode: '041' },
      { id: 'math-5', number: 5, title: 'Continuity and Differentiability', unit: 'Unit III: Calculus', subjectCode: '041' },
      { id: 'math-6', number: 6, title: 'Application of Derivatives', unit: 'Unit III: Calculus', subjectCode: '041' },
      { id: 'math-7', number: 7, title: 'Integrals', unit: 'Unit III: Calculus', subjectCode: '041' },
      { id: 'math-8', number: 8, title: 'Application of Integrals', unit: 'Unit III: Calculus', subjectCode: '041' },
      { id: 'math-9', number: 9, title: 'Differential Equations', unit: 'Unit III: Calculus', subjectCode: '041' },
      { id: 'math-10', number: 10, title: 'Vector Algebra', unit: 'Unit IV: Vectors and Three-Dimensional Geometry', subjectCode: '041' },
      { id: 'math-11', number: 11, title: 'Three-Dimensional Geometry', unit: 'Unit IV: Vectors and Three-Dimensional Geometry', subjectCode: '041' },
      { id: 'math-12', number: 12, title: 'Linear Programming', unit: 'Unit V: Linear Programming', subjectCode: '041' },
      { id: 'math-13', number: 13, title: 'Probability', unit: 'Unit VI: Probability', subjectCode: '041' },
    ],
  },
  {
    name: 'English Core',
    code: '301',
    chapters: [
      { id: 'eng-1', number: 1, title: 'The Last Lesson', unit: 'Flamingo — Prose', subjectCode: '301' },
      { id: 'eng-2', number: 2, title: 'Lost Spring', unit: 'Flamingo — Prose', subjectCode: '301' },
      { id: 'eng-3', number: 3, title: 'Deep Water', unit: 'Flamingo — Prose', subjectCode: '301' },
      { id: 'eng-4', number: 4, title: 'The Rattrap', unit: 'Flamingo — Prose', subjectCode: '301' },
      { id: 'eng-5', number: 5, title: 'Indigo', unit: 'Flamingo — Prose', subjectCode: '301' },
      { id: 'eng-6', number: 6, title: 'Poets and Pancakes', unit: 'Flamingo — Prose', subjectCode: '301' },
      { id: 'eng-7', number: 7, title: 'The Interview', unit: 'Flamingo — Prose', subjectCode: '301' },
      { id: 'eng-8', number: 8, title: 'Going Places', unit: 'Flamingo — Prose', subjectCode: '301' },
      { id: 'eng-9', number: 9, title: 'My Mother at Sixty-Six', unit: 'Flamingo — Poetry', subjectCode: '301' },
      { id: 'eng-10', number: 10, title: 'Keeping Quiet', unit: 'Flamingo — Poetry', subjectCode: '301' },
      { id: 'eng-11', number: 11, title: 'A Thing of Beauty', unit: 'Flamingo — Poetry', subjectCode: '301' },
      { id: 'eng-12', number: 12, title: 'A Roadside Stand', unit: 'Flamingo — Poetry', subjectCode: '301' },
      { id: 'eng-13', number: 13, title: 'Aunt Jennifer’s Tigers', unit: 'Flamingo — Poetry', subjectCode: '301' },
      { id: 'eng-14', number: 14, title: 'The Third Level', unit: 'Vistas', subjectCode: '301' },
      { id: 'eng-15', number: 15, title: 'The Tiger King', unit: 'Vistas', subjectCode: '301' },
      { id: 'eng-16', number: 16, title: 'Journey to the End of the Earth', unit: 'Vistas', subjectCode: '301' },
      { id: 'eng-17', number: 17, title: 'The Enemy', unit: 'Vistas', subjectCode: '301' },
      { id: 'eng-18', number: 18, title: 'On the Face of It', unit: 'Vistas', subjectCode: '301' },
      { id: 'eng-19', number: 19, title: 'Memories of Childhood', unit: 'Vistas', subjectCode: '301' },
    ],
  },
  {
    name: 'Computer Science',
    code: '083',
    chapters: [
      { id: 'cs-1', number: 1, title: 'Functions in Python', unit: 'Unit I: Computational Thinking and Programming – 2', subjectCode: '083' },
      { id: 'cs-2', number: 2, title: 'Exception Handling', unit: 'Unit I: Computational Thinking and Programming – 2', subjectCode: '083' },
      { id: 'cs-3', number: 3, title: 'File Handling (Text, Binary & CSV)', unit: 'Unit I: Computational Thinking and Programming – 2', subjectCode: '083' },
      { id: 'cs-4', number: 4, title: 'Data Structures: Stack', unit: 'Unit I: Computational Thinking and Programming – 2', subjectCode: '083' },
      { id: 'cs-5', number: 5, title: 'Computer Networks & Topologies', unit: 'Unit II: Computer Networks', subjectCode: '083' },
      { id: 'cs-6', number: 6, title: 'Network Protocols & Web Services', unit: 'Unit II: Computer Networks', subjectCode: '083' },
      { id: 'cs-7', number: 7, title: 'Database Concepts & Keys', unit: 'Unit III: Database Management', subjectCode: '083' },
      { id: 'cs-8', number: 8, title: 'Structured Query Language (SQL)', unit: 'Unit III: Database Management', subjectCode: '083' },
      { id: 'cs-9', number: 9, title: 'Interface Python with SQL', unit: 'Unit III: Database Management', subjectCode: '083' },
    ],
  },
];

export const CLASS_12_SUBJECT_NAMES = CLASS_12_CHAPTER_CATALOG.map((s) => s.name);

export function getClass12ChaptersForSubject(subjectName: string): Class12ChapterItem[] {
  const normalized = subjectName.trim().toLowerCase();
  const match = CLASS_12_CHAPTER_CATALOG.find(
    (s) => s.name.toLowerCase() === normalized
  );
  return match ? match.chapters : [];
}
