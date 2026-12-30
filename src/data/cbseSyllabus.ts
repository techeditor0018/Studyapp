export interface SyllabusChapter {
  name: string;
  subject: 'Physics' | 'Chemistry' | 'Mathematics';
  classLevel: '12';
  priority: 'high' | 'medium' | 'low';
  weightage: number;
}

export const CLASS_12_PCM_SYLLABUS: SyllabusChapter[] = [
  // Physics
  { name: 'Electric Charges and Fields', subject: 'Physics', classLevel: '12', priority: 'high', weightage: 8 },
  { name: 'Electrostatic Potential and Capacitance', subject: 'Physics', classLevel: '12', priority: 'high', weightage: 8 },
  { name: 'Current Electricity', subject: 'Physics', classLevel: '12', priority: 'high', weightage: 7 },
  { name: 'Moving Charges and Magnetism', subject: 'Physics', classLevel: '12', priority: 'high', weightage: 8 },
  { name: 'Magnetism and Matter', subject: 'Physics', classLevel: '12', priority: 'low', weightage: 4 },
  { name: 'Electromagnetic Induction', subject: 'Physics', classLevel: '12', priority: 'medium', weightage: 6 },
  { name: 'Alternating Current', subject: 'Physics', classLevel: '12', priority: 'high', weightage: 7 },
  { name: 'Electromagnetic Waves', subject: 'Physics', classLevel: '12', priority: 'low', weightage: 3 },
  { name: 'Ray Optics and Optical Instruments', subject: 'Physics', classLevel: '12', priority: 'high', weightage: 10 },
  { name: 'Wave Optics', subject: 'Physics', classLevel: '12', priority: 'high', weightage: 8 },
  { name: 'Dual Nature of Radiation and Matter', subject: 'Physics', classLevel: '12', priority: 'medium', weightage: 5 },
  { name: 'Atoms', subject: 'Physics', classLevel: '12', priority: 'medium', weightage: 4 },
  { name: 'Nuclei', subject: 'Physics', classLevel: '12', priority: 'medium', weightage: 4 },
  { name: 'Semiconductor Electronics', subject: 'Physics', classLevel: '12', priority: 'high', weightage: 7 },

  // Chemistry
  { name: 'Solutions', subject: 'Chemistry', classLevel: '12', priority: 'high', weightage: 7 },
  { name: 'Electrochemistry', subject: 'Chemistry', classLevel: '12', priority: 'high', weightage: 9 },
  { name: 'Chemical Kinetics', subject: 'Chemistry', classLevel: '12', priority: 'high', weightage: 7 },
  { name: 'd and f Block Elements', subject: 'Chemistry', classLevel: '12', priority: 'medium', weightage: 7 },
  { name: 'Coordination Compounds', subject: 'Chemistry', classLevel: '12', priority: 'high', weightage: 7 },
  { name: 'Haloalkanes and Haloarenes', subject: 'Chemistry', classLevel: '12', priority: 'medium', weightage: 6 },
  { name: 'Alcohols, Phenols and Ethers', subject: 'Chemistry', classLevel: '12', priority: 'high', weightage: 6 },
  { name: 'Aldehydes, Ketones and Carboxylic Acids', subject: 'Chemistry', classLevel: '12', priority: 'high', weightage: 8 },
  { name: 'Amines', subject: 'Chemistry', classLevel: '12', priority: 'medium', weightage: 6 },
  { name: 'Biomolecules', subject: 'Chemistry', classLevel: '12', priority: 'medium', weightage: 7 },

  // Mathematics
  { name: 'Relations and Functions', subject: 'Mathematics', classLevel: '12', priority: 'medium', weightage: 5 },
  { name: 'Inverse Trigonometric Functions', subject: 'Mathematics', classLevel: '12', priority: 'medium', weightage: 3 },
  { name: 'Matrices', subject: 'Mathematics', classLevel: '12', priority: 'high', weightage: 6 },
  { name: 'Determinants', subject: 'Mathematics', classLevel: '12', priority: 'high', weightage: 6 },
  { name: 'Continuity and Differentiability', subject: 'Mathematics', classLevel: '12', priority: 'high', weightage: 8 },
  { name: 'Application of Derivatives', subject: 'Mathematics', classLevel: '12', priority: 'high', weightage: 7 },
  { name: 'Integrals', subject: 'Mathematics', classLevel: '12', priority: 'high', weightage: 10 },
  { name: 'Application of Integrals', subject: 'Mathematics', classLevel: '12', priority: 'medium', weightage: 4 },
  { name: 'Differential Equations', subject: 'Mathematics', classLevel: '12', priority: 'high', weightage: 6 },
  { name: 'Vector Algebra', subject: 'Mathematics', classLevel: '12', priority: 'high', weightage: 7 },
  { name: 'Three Dimensional Geometry', subject: 'Mathematics', classLevel: '12', priority: 'high', weightage: 7 },
  { name: 'Linear Programming', subject: 'Mathematics', classLevel: '12', priority: 'low', weightage: 5 },
  { name: 'Probability', subject: 'Mathematics', classLevel: '12', priority: 'high', weightage: 8 },
];
