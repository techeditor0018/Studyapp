import type { StudentClass } from '../types';

export interface SyllabusTemplateChapter {
  subjectName: string;
  title: string;
  unit: string;
  weightage: number;
  topics: string[];
}

export const CBSE_DEFAULT_SUBJECTS: Record<StudentClass, Array<{ name: string; code: string; color: string }>> = {
  '12': [
    { name: 'Physics', code: '042', color: '#2E5A44' },
    { name: 'Chemistry', code: '043', color: '#4E8B6B' },
    { name: 'Mathematics', code: '041', color: '#C88F3B' },
    { name: 'English Core', code: '301', color: '#6D746F' },
    { name: 'Computer Science', code: '083', color: '#8A8376' },
  ],
  '11': [
    { name: 'Physics', code: '042', color: '#2E5A44' },
    { name: 'Chemistry', code: '043', color: '#4E8B6B' },
    { name: 'Mathematics', code: '041', color: '#C88F3B' },
    { name: 'English Core', code: '301', color: '#6D746F' },
  ],
  '10': [
    { name: 'Mathematics', code: '041', color: '#C88F3B' },
    { name: 'Science', code: '086', color: '#2E5A44' },
    { name: 'Social Science', code: '087', color: '#4E8B6B' },
    { name: 'English', code: '184', color: '#6D746F' },
  ],
  '9': [
    { name: 'Mathematics', code: '041', color: '#C88F3B' },
    { name: 'Science', code: '086', color: '#2E5A44' },
    { name: 'Social Science', code: '087', color: '#4E8B6B' },
    { name: 'English', code: '184', color: '#6D746F' },
  ],
};

export const CLASS_12_PCM_SYLLABUS: SyllabusTemplateChapter[] = [
  // Physics (042)
  { subjectName: 'Physics', title: 'Electric Charges and Fields', unit: 'Unit I: Electrostatics', weightage: 8, topics: ["Coulomb's Law", 'Electric Field & Dipole', "Gauss's Theorem"] },
  { subjectName: 'Physics', title: 'Electrostatic Potential and Capacitance', unit: 'Unit I: Electrostatics', weightage: 8, topics: ['Equipotential Surfaces', 'Parallel Plate Capacitor', 'Energy Stored'] },
  { subjectName: 'Physics', title: 'Current Electricity', unit: 'Unit II: Current Electricity', weightage: 7, topics: ['Drift Velocity', "Kirchhoff's Laws", 'Wheatstone Bridge'] },
  { subjectName: 'Physics', title: 'Moving Charges and Magnetism', unit: 'Unit III: Magnetic Effects', weightage: 8, topics: ['Biot-Savart Law', "Ampere's Circuital Law", 'Moving Coil Galvanometer'] },
  { subjectName: 'Physics', title: 'Electromagnetic Induction', unit: 'Unit IV: EMI & AC', weightage: 6, topics: ["Faraday's Laws", "Lenz's Law", 'Self & Mutual Induction'] },
  { subjectName: 'Physics', title: 'Alternating Current', unit: 'Unit IV: EMI & AC', weightage: 6, topics: ['LCR Series Circuit', 'Resonance', 'Transformers'] },
  { subjectName: 'Physics', title: 'Ray Optics and Optical Instruments', unit: 'Unit VI: Optics', weightage: 10, topics: ["Lens Maker's Formula", 'Prism Refraction', 'Microscope & Telescope'] },
  { subjectName: 'Physics', title: 'Wave Optics', unit: 'Unit VI: Optics', weightage: 8, topics: ["Huygens' Principle", 'Young Double Slit', 'Single Slit Diffraction'] },
  { subjectName: 'Physics', title: 'Dual Nature of Radiation and Matter', unit: 'Unit VII: Dual Nature', weightage: 4, topics: ['Photoelectric Effect', 'Einstein Equation', 'de Broglie Wavelength'] },
  { subjectName: 'Physics', title: 'Semiconductor Electronics', unit: 'Unit IX: Electronic Devices', weightage: 7, topics: ['p-n Junction Diode', 'Half & Full Wave Rectifier', 'Zener Concept'] },

  // Chemistry (043)
  { subjectName: 'Chemistry', title: 'Solutions', unit: 'Physical Chemistry', weightage: 7, topics: ["Raoult's Law", 'Colligative Properties', "van 't Hoff Factor"] },
  { subjectName: 'Chemistry', title: 'Electrochemistry', unit: 'Physical Chemistry', weightage: 9, topics: ['Nernst Equation', 'Kohlrausch Law', "Faraday's Electrolysis"] },
  { subjectName: 'Chemistry', title: 'Chemical Kinetics', unit: 'Physical Chemistry', weightage: 7, topics: ['Rate Law', 'First Order Integrated Equation', 'Arrhenius Equation'] },
  { subjectName: 'Chemistry', title: 'd and f Block Elements', unit: 'Inorganic Chemistry', weightage: 7, topics: ['Transition Metal Trends', 'Lanthanoid Contraction', 'KMnO4 & K2Cr2O7'] },
  { subjectName: 'Chemistry', title: 'Coordination Compounds', unit: 'Inorganic Chemistry', weightage: 7, topics: ['IUPAC Nomenclature', 'Valence Bond Theory', 'Crystal Field Theory'] },
  { subjectName: 'Chemistry', title: 'Haloalkanes and Haloarenes', unit: 'Organic Chemistry', weightage: 6, topics: ['SN1 vs SN2', 'Aryl Halide Reactivity', 'Elimination Reactions'] },
  { subjectName: 'Chemistry', title: 'Alcohols, Phenols and Ethers', unit: 'Organic Chemistry', weightage: 6, topics: ['Dehydration Mechanism', 'Kolbe & Reimer-Tiemann', 'Williamson Synthesis'] },
  { subjectName: 'Chemistry', title: 'Aldehydes, Ketones and Carboxylic Acids', unit: 'Organic Chemistry', weightage: 8, topics: ['Aldol Condensation', 'Cannizzaro Reaction', 'HVZ Reaction'] },
  { subjectName: 'Chemistry', title: 'Amines', unit: 'Organic Chemistry', weightage: 6, topics: ['Gabriel Phthalimide', 'Hinsberg Test', 'Diazonium Salts'] },
  { subjectName: 'Chemistry', title: 'Biomolecules', unit: 'Organic Chemistry', weightage: 7, topics: ['Glucose Structure', 'Protein Denaturation', 'DNA vs RNA'] },

  // Mathematics (041)
  { subjectName: 'Mathematics', title: 'Relations and Functions', unit: 'Unit I', weightage: 4, topics: ['Equivalence Relations', 'One-One & Onto Functions'] },
  { subjectName: 'Mathematics', title: 'Matrices and Determinants', unit: 'Unit II: Algebra', weightage: 10, topics: ['Adjoint & Inverse', 'System of Linear Equations', 'Properties'] },
  { subjectName: 'Mathematics', title: 'Continuity and Differentiability', unit: 'Unit III: Calculus', weightage: 9, topics: ['Chain Rule', 'Logarithmic Differentiation', 'Second Order Derivatives'] },
  { subjectName: 'Mathematics', title: 'Applications of Derivatives', unit: 'Unit III: Calculus', weightage: 7, topics: ['Increasing/Decreasing', 'Maxima and Minima', 'Rate of Change'] },
  { subjectName: 'Mathematics', title: 'Integrals', unit: 'Unit III: Calculus', weightage: 10, topics: ['Substitution & By Parts', 'Partial Fractions', 'Definite Integral Properties'] },
  { subjectName: 'Mathematics', title: 'Differential Equations', unit: 'Unit III: Calculus', weightage: 5, topics: ['Variable Separable', 'Homogeneous DE', 'Linear DE'] },
  { subjectName: 'Mathematics', title: 'Vector Algebra & 3D Geometry', unit: 'Unit IV', weightage: 14, topics: ['Dot & Cross Product', 'Direction Cosines', 'Shortest Distance Between Lines'] },
  { subjectName: 'Mathematics', title: 'Probability', unit: 'Unit VI', weightage: 8, topics: ['Conditional Probability', "Bayes' Theorem", 'Random Variables'] },
];

export const GENERATED_MEDIA = {
  authDesk: '/src/assets/images/auth_study_desk_1798525733876.jpg',
  conceptPrism: '/src/assets/images/concept_lab_physics_1798525734028.jpg',
  paperArchive: '/src/assets/images/paper_hunter_archive_1798525734846.jpg',
  studioNotes: '/src/assets/images/study_studio_notes_1798525736029.jpg',
} as const;
