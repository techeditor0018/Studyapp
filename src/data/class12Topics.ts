/**
 * Accurate CBSE Class 12 (rationalised NCERT) topic lists keyed by chapter ID
 * matching src/data/class12Chapters.ts. Used for second-level topic selection
 * (Subject -> Chapter -> Topics) without manual typing.
 */
export const CLASS_12_CHAPTER_TOPICS: Record<string, string[]> = {
  // --- Physics (042) ---
  'phy-1': [
    'Electric Charges and Properties',
    "Coulomb's Law and Superposition Principle",
    'Electric Field and Field Lines',
    'Electric Dipole and Torque',
    'Electric Flux and Gauss’s Law',
    'Applications of Gauss’s Law (Line, Sheet & Shell)',
  ],
  'phy-2': [
    'Electrostatic Potential and Potential Difference',
    'Potential due to a Point Charge & Dipole',
    'Equipotential Surfaces',
    'Potential Energy of Charge System & Dipole',
    'Conductors, Dielectrics and Polarisation',
    'Parallel Plate Capacitor & Capacitance',
    'Combination of Capacitors & Energy Stored',
  ],
  'phy-3': [
    'Electric Current and Drift Velocity',
    "Ohm's Law, Resistivity & Limitations",
    'Temperature Dependence of Resistance',
    'Internal Resistance, EMF & Cell Combinations',
    "Kirchhoff's Rules (Junction & Loop)",
    'Wheatstone Bridge Condition',
  ],
  'phy-4': [
    'Magnetic Force (Lorentz Force) & Motion in Field',
    'Biot-Savart Law & Circular Current Loop',
    "Ampere's Circuital Law & Solenoid",
    'Force Between Two Parallel Current-Carrying Conductors',
    'Torque on Current Loop & Magnetic Dipole',
    'Moving Coil Galvanometer & Conversion (Ammeter/Voltmeter)',
  ],
  'phy-5': [
    'Bar Magnet & Magnetic Dipole Field',
    'Magnetisation and Magnetic Intensity',
    'Diamagnetic, Paramagnetic and Ferromagnetic Substances',
    'Temperature Effect on Magnetic Properties',
  ],
  'phy-6': [
    'Magnetic Flux and Faraday’s Laws of Induction',
    "Lenz's Law and Conservation of Energy",
    'Motional Electromotive Force',
    'Self-Induction and Self-Inductance',
    'Mutual Induction and AC Generator',
  ],
  'phy-7': [
    'Peak and RMS Value of AC',
    'AC Applied to Resistor, Inductor & Capacitor',
    'Series LCR Circuit and Phasor Diagram',
    'Resonance and Sharpness of Resonance',
    'Power in AC Circuit & Power Factor',
    'Transformer Principle and Losses',
  ],
  'phy-8': [
    'Displacement Current and Ampere-Maxwell Law',
    'Characteristics of Electromagnetic Waves',
    'Electromagnetic Spectrum and Uses',
  ],
  'phy-9': [
    'Reflection by Spherical Mirrors & Mirror Formula',
    'Refraction, Total Internal Reflection & Applications',
    'Refraction at Spherical Surfaces',
    "Lens Maker's Formula and Thin Lens Formula",
    'Combination of Thin Lenses & Power',
    'Refraction Through a Prism',
    'Optical Instruments (Microscope & Telescope)',
  ],
  'phy-10': [
    'Wavefront and Huygens’ Principle',
    'Reflection and Refraction using Huygens’ Principle',
    'Coherent Sources and Interference',
    "Young's Double Slit Experiment (YDSE)",
    'Diffraction at a Single Slit',
  ],
  'phy-11': [
    'Electron Emission & Work Function',
    'Photoelectric Effect Experimental Study',
    "Einstein's Photoelectric Equation",
    'Particle Nature of Light (Photon)',
    'Wave Nature of Matter & de Broglie Wavelength',
  ],
  'phy-12': [
    'Alpha-Particle Scattering & Rutherford Model',
    'Bohr Model of the Hydrogen Atom',
    'Energy Levels and Line Spectra of Hydrogen',
    'de Broglie Explanation of Bohr’s Quantisation',
  ],
  'phy-13': [
    'Atomic Mass, Composition & Size of Nucleus',
    'Mass-Energy Equivalence and Mass Defect',
    'Binding Energy per Nucleon Curve',
    'Nuclear Force Properties',
    'Nuclear Fission and Nuclear Fusion',
  ],
  'phy-14': [
    'Energy Bands in Conductors, Semiconductors & Insulators',
    'Intrinsic and Extrinsic Semiconductors (p-type, n-type)',
    'p-n Junction Formation & Depletion Region',
    'Forward and Reverse Biasing of Diode',
    'Half-Wave and Full-Wave Rectifier',
  ],

  // --- Chemistry (043) ---
  'chem-1': [
    'Types of Solutions & Concentration Terms',
    'Solubility and Henry’s Law',
    "Raoult's Law & Ideal vs Non-Ideal Solutions",
    'Azeotropes',
    'Colligative Properties (RLVP, ΔTb, ΔTf, Osmotic Pressure)',
    "Abnormal Molar Mass & van 't Hoff Factor",
  ],
  'chem-2': [
    'Electrochemical Cells and Electrode Potential',
    'Nernst Equation and Equilibrium Constant',
    'Conductance, Molar Conductivity & Dilution',
    "Kohlrausch's Law and Applications",
    "Faraday's Laws of Electrolysis",
    'Batteries, Fuel Cells and Corrosion',
  ],
  'chem-3': [
    'Rate of Chemical Reaction & Rate Law',
    'Order and Molecularity of a Reaction',
    'Integrated Rate Equations (Zero & First Order)',
    'Half-Life of Zero and First Order Reactions',
    'Arrhenius Equation & Activation Energy',
    'Collision Theory Basics',
  ],
  'chem-4': [
    'Electronic Configuration of d-Block Elements',
    'Periodic Trends (Atomic Size, Oxidation States, Colour)',
    'Magnetic Properties, Alloys & Catalytic Behaviour',
    'K₂Cr₂O₇ and KMnO₄ Preparation & Properties',
    'Lanthanoids and Lanthanoid Contraction',
    'Actinoids and Comparison with Lanthanoids',
  ],
  'chem-5': [
    "Werner's Theory and Coordination Definitions",
    'IUPAC Nomenclature of Coordination Compounds',
    'Isomerism (Structural and Stereoisomerism)',
    'Valence Bond Theory (VBT) & Magnetic Behaviour',
    'Crystal Field Theory (Octahedral & Tetrahedral)',
    'Bonding in Metal Carbonyls & Stability',
  ],
  'chem-6': [
    'Classification, Nomenclature & C–X Bond Nature',
    'Preparation of Haloalkanes & Haloarenes',
    'Nucleophilic Substitution (SN1 vs SN2 Mechanisms)',
    'Optical Activity, Chirality & Racemisation',
    'Elimination Reactions & Saytzeff Rule',
    'Reactions of Haloarenes & Polyhalogen Compounds',
  ],
  'chem-7': [
    'Nomenclature and Preparation of Alcohols & Phenols',
    'Acidic Nature & Chemical Reactions of Alcohols',
    'Dehydration Mechanism of Alcohols',
    'Reactions of Phenols (Kolbe, Reimer-Tiemann, Electrophilic)',
    'Preparation and Reactions of Ethers (Williamson Synthesis)',
  ],
  'chem-8': [
    'Preparation of Aldehydes and Ketones',
    'Nucleophilic Addition Reactions',
    'Oxidation Tests (Tollens & Fehling) and Reduction',
    'Aldol Condensation & Cannizzaro Reaction',
    'Preparation and Acidity of Carboxylic Acids',
    'Chemical Reactions of Carboxylic Acids (HVZ, Decarboxylation)',
  ],
  'chem-9': [
    'Classification, Nomenclature & Structure of Amines',
    'Preparation (Gabriel Phthalimide, Hoffmann Bromamide)',
    'Basic Character of Aliphatic & Aromatic Amines',
    'Distinction Tests (Hinsberg Test & Carbylamine)',
    'Diazonium Salts Preparation & Synthetic Reactions',
  ],
  'chem-10': [
    'Carbohydrates & Structure of Glucose/Fructose',
    'Disaccharides and Polysaccharides Overview',
    'Amino Acids, Peptide Bond & Protein Structure',
    'Denaturation of Proteins and Enzymes',
    'Vitamins Classification and Deficiency Diseases',
    'Nucleic Acids (DNA vs RNA)',
  ],

  // --- Mathematics (041) ---
  'math-1': [
    'Reflexive, Symmetric and Transitive Relations',
    'Equivalence Relations and Equivalence Classes',
    'One-One (Injective) and Onto (Surjective) Functions',
    'Bijective Functions & Composition',
  ],
  'math-2': [
    'Domain, Range and Principal Value Branches',
    'Graphs of Inverse Trigonometric Functions',
    'Elementary Properties and Simplifications',
  ],
  'math-3': [
    'Types of Matrices and Matrix Equality',
    'Addition, Scalar Multiplication & Matrix Multiplication',
    'Transpose, Symmetric & Skew-Symmetric Matrices',
    'Invertible Matrices and Uniqueness of Inverse',
  ],
  'math-4': [
    'Determinants of Order 2×2 and 3×3',
    'Area of a Triangle & Collinearity Using Determinants',
    'Minors, Cofactors and Expansion',
    'Adjoint and Inverse of a Square Matrix',
    'Solving Linear Equations (Matrix Method)',
  ],
  'math-5': [
    'Continuity at a Point and Algebra of Continuous Functions',
    'Differentiability and Chain Rule',
    'Implicit, Inverse Trig & Exponential Derivatives',
    'Logarithmic Differentiation',
    'Parametric Differentiation',
    'Second Order Derivatives',
  ],
  'math-6': [
    'Rate of Change of Quantities',
    'Increasing and Decreasing Functions',
    'Local Maxima, Local Minima & First/Second Derivative Test',
    'Absolute Maximum and Minimum Values',
    'Optimization Word Problems',
  ],
  'math-7': [
    'Integration as Inverse of Differentiation',
    'Integration by Substitution',
    'Integration Using Trigonometric Identities',
    'Special Standard Integrals',
    'Integration by Partial Fractions',
    'Integration by Parts',
    'Definite Integrals & Properties',
  ],
  'math-8': [
    'Area Under Simple Curves (Line, Circle, Parabola, Ellipse)',
    'Area Bounded by a Curve and Coordinate Axes',
    'Area Using Horizontal/Vertical Strips',
  ],
  'math-9': [
    'Order and Degree of Differential Equations',
    'General and Particular Solutions',
    'Variable Separable Method',
    'Homogeneous Differential Equations',
    'Linear Differential Equations (Integrating Factor)',
  ],
  'math-10': [
    'Types of Vectors, Addition & Section Formula',
    'Direction Cosines and Direction Ratios',
    'Scalar (Dot) Product & Projection',
    'Vector (Cross) Product & Area Applications',
  ],
  'math-11': [
    'Direction Cosines and Direction Ratios of a Line',
    'Cartesian & Vector Equations of a Line',
    'Angle Between Two Lines',
    'Shortest Distance Between Skew & Parallel Lines',
  ],
  'math-12': [
    'Formulation of Linear Programming Problems',
    'Feasible Region and Corner Point Method',
    'Bounded and Unbounded Optimization Solutions',
  ],
  'math-13': [
    'Conditional Probability & Multiplication Theorem',
    'Independent Events',
    'Law of Total Probability',
    "Bayes' Theorem",
    'Random Variables and Probability Distributions',
  ],

  // --- English Core (301) ---
  'eng-1': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-2': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-3': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-4': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-5': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-6': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-7': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-8': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-9': ['Stanza Summary', 'Poetic Devices', 'Central Theme & Questions'],
  'eng-10': ['Stanza Summary', 'Poetic Devices', 'Central Theme & Questions'],
  'eng-11': ['Stanza Summary', 'Poetic Devices', 'Central Theme & Questions'],
  'eng-12': ['Stanza Summary', 'Poetic Devices', 'Central Theme & Questions'],
  'eng-13': ['Stanza Summary', 'Poetic Devices', 'Central Theme & Questions'],
  'eng-14': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-15': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-16': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-17': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-18': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],
  'eng-19': ['Summary & Plot', 'Theme & Characters', 'Important Questions'],

  // --- Computer Science (083) ---
  'cs-1': ['User-Defined Functions & Parameters', 'Scope of Variables (LEGB)', 'Return Values & Arguments'],
  'cs-2': ['Types of Errors & Exceptions', 'try-except-else-finally Blocks', 'raise & assert'],
  'cs-3': ['Text File Read/Write Operations', 'Binary Files & pickle Module', 'CSV File Handling'],
  'cs-4': ['Stack Operations (Push, Pop, Peek)', 'List Implementation of Stack', 'Applications'],
  'cs-5': ['Network Types (PAN, LAN, MAN, WAN)', 'Transmission Media', 'Network Topologies & Devices'],
  'cs-6': ['HTTP, FTP, TCP/IP, SMTP & POP3', 'Web Architecture & URLs', 'Network Security Basics'],
  'cs-7': ['Relational Model Concepts', 'Primary, Candidate, Alternate & Foreign Keys', 'Degree & Cardinality'],
  'cs-8': ['DDL & DML Commands', 'SELECT, WHERE, GROUP BY, HAVING, ORDER BY', 'SQL Joins & Aggregate Functions'],
  'cs-9': ['Connecting Python with MySQL', 'Executing Parameterised Queries', 'fetchOne, fetchAll & commit'],
};

export interface ChapterTopicGroup {
  chapterId: string;
  chapterTitle: string;
  chapterNumber: number;
  topics: string[];
}

export function getTopicsForChapter(chapterId: string): string[] {
  return CLASS_12_CHAPTER_TOPICS[chapterId] || [];
}

export function buildTopicKey(chapterId: string, topicTitle: string): string {
  return `${chapterId}::${topicTitle}`;
}

export function getTopicGroupsForChapters(
  chapters: Array<{ id: string; number: number; title: string }>
): ChapterTopicGroup[] {
  return chapters.map((ch) => ({
    chapterId: ch.id,
    chapterNumber: ch.number,
    chapterTitle: ch.title,
    topics: getTopicsForChapter(ch.id),
  }));
}
