import type { AiProviderPublic } from '../types';

export type DetectedSubject =
  | 'Physics'
  | 'Chemistry'
  | 'Mathematics'
  | 'Biology'
  | 'English'
  | 'Computer Science'
  | 'Economics'
  | 'History'
  | 'Geography'
  | 'Accountancy'
  | 'Business Studies'
  | 'Political Science'
  | 'Mixed'
  | 'Unknown';

export type SubjectSelection =
  | 'auto'
  | 'Physics'
  | 'Chemistry'
  | 'Mathematics'
  | 'Biology'
  | 'English'
  | 'Computer Science'
  | 'Economics'
  | 'History'
  | 'Geography'
  | 'Accountancy'
  | 'Business Studies'
  | 'Political Science';

export type QuestionTypeSelection = 'auto' | 'doubt' | 'numerical' | 'derivation';
export type ResolvedQuestionType = 'doubt' | 'numerical' | 'derivation';

export const SUBJECT_MENU_OPTIONS: Array<{ value: SubjectSelection; label: string }> = [
  { value: 'auto', label: 'Auto Detect' },
  { value: 'Physics', label: 'Physics' },
  { value: 'Chemistry', label: 'Chemistry' },
  { value: 'Mathematics', label: 'Mathematics' },
  { value: 'Biology', label: 'Biology' },
  { value: 'English', label: 'English' },
  { value: 'Computer Science', label: 'Computer Science' },
  { value: 'Economics', label: 'Economics' },
  { value: 'Accountancy', label: 'Accountancy' },
  { value: 'Business Studies', label: 'Business Studies' },
  { value: 'History', label: 'History' },
  { value: 'Geography', label: 'Geography' },
  { value: 'Political Science', label: 'Political Science' },
];

export const QUESTION_TYPE_OPTIONS: Array<{ value: QuestionTypeSelection; label: string; shortLabel: string }> = [
  { value: 'auto', label: 'Auto Detect', shortLabel: 'Auto Detect' },
  { value: 'doubt', label: 'Doubt / Concept Explanation', shortLabel: 'Doubt' },
  { value: 'numerical', label: 'Numerical Problem', shortLabel: 'Numerical' },
  { value: 'derivation', label: 'Derivation', shortLabel: 'Derivation' },
];

interface SubjectRule {
  subject: Exclude<DetectedSubject, 'Mixed' | 'Unknown'>;
  strong: RegExp[];
  normal: RegExp[];
}

const SUBJECT_RULES: SubjectRule[] = [
  {
    subject: 'Chemistry',
    strong: [
      /\bsn1\b|\bsn2\b|\be1\b|\be2\b/i,
      /\b(molarity|molality|normality|stoichiometr|enthalpy|entropy|gibbs|arrhenius|raoult|nernst|faraday.?s law of electrolysis)\b/i,
      /\b(aldehyde|ketone|carboxylic|alkane|alkene|alkyne|aromatic|benzene|haloalkane|haloarene|alcohols?|phenols?|ethers?|amines?|biomolecules?|polymers?|esterification|saponification|hydrolysis|electrophil|nucleophil|carbocation|isomerism|hybridiz|hybridis|valenc|covalent|ionic bond|coordination compound|ligand|crystal field|iupac)\b/i,
      /\b(titration|molar mass|avogadro|le chatelier|electrode potential|galvanic cell|daniell cell|colligative|osmotic pressure|henry.?s law|rate constant|activation energy|first[- ]order reaction|zero[- ]order reaction|kinetics)\b/i,
      /\b(periodic table|electronegativity|ionization energy|electron affinity|atomic orbital|quantum number|oxidation state|reducing agent|oxidizing agent|redox|buffer solution|solubility product|ksp|ph value|ph of|acid[- ]base|equilibrium constant|kc\b|kp\b)\b/i,
      /\b(chemical reaction|chemical equation|balanced equation|reaction mechanism|precipitate|reagent|catalyst|synthesis|organic chemistry|inorganic chemistry|physical chemistry|chemistry)\b/i,
      /\b(H2SO4|HCl|HNO3|NaOH|KOH|KMnO4|K2Cr2O7|NaCl|CaCO3|CH3|C2H5|C6H6|NH3|H2O2|CO2|SO2|NO2|Fe2O3|CuSO4|AgNO3|MgO|CH4|C2H4|O2|N2|Cl2|Br2)\b/,
    ],
    normal: [
      /\b(acid|base|salt|alkali|mole|moles|solution|solvent|solute|atom|molecule|element|compound|mixture|ion|cation|anion|oxide|carbonate|nitrate|sulfate|sulphate|chloride|bromide|metal|non[- ]metal|alloy|polymer|gas law|ideal gas|boyle|charles|dalton|electron configuration|bond|orbital|reaction|oxidise|oxidize|reduce|combustion|fermentation|electrolysis|electrolyte)\b/i,
      /→|⇌|⇄/,
    ],
  },
  {
    subject: 'Physics',
    strong: [
      /\b(gauss(?:'?s)? (?:law|theorem)|coulomb(?:'?s)? law|biot[- ]savart|ampere(?:'?s)? (?:law|circuital)|kirchhoff|wheatstone|ohms?(?:'?s)? law|faraday(?:'?s)? law|lenz(?:'?s)? law|maxwell(?:'?s)? equation|snell(?:'?s)? law|huygens|young(?:'?s)? double slit|ydse|photoelectric|de broglie|bohr model|planck(?:'?s)? constant|heisenberg)\b/i,
      /\b(electrostatics?|electric field|electric dipole|electric flux|magnetic field|magnetic flux|electromagnetic induction|inductance|capacitance|capacitor|resistor|equivalent resistance|resistivity|drift velocity|lorentz force|solenoid|lcr circuit|impedance|resonance frequency|alternating current|transformer|rectifier|semiconductor|p[- ]n junction|diode|transistor|zener)\b/i,
      /\b(kinematics|projectile|newton(?:'?s)? law|centripetal|centrifugal|torque|angular momentum|moment of inertia|gravitation|escape velocity|orbital velocity|kepler|hooke(?:'?s)? law|young(?:'?s)? modulus|bernoulli|archimedes|pascal(?:'?s)? law|surface tension|viscosity|doppler|simple harmonic|shm|pendulum)\b/i,
      /\b(ray optics|wave optics|lens maker|refractive index|total internal reflection|diffraction|interference|polarization|prism|concave mirror|convex mirror|convex lens|concave lens|focal length|magnification|telescope|microscope)\b/i,
      /\b(work[- ]energy theorem|kinetic energy|potential energy|conservation of momentum|thermodynamic|carnot|blackbody|nuclear fission|nuclear fusion|binding energy|half[- ]life|radioactiv|physics)\b/i,
    ],
    normal: [
      /\b(velocity|acceleration|displacement|force|momentum|impulse|friction|gravity|weight|mass|density|pressure|buoyancy|power|watt|joule|newton|volt|voltage|current|ampere|resistance|ohm|frequency|wavelength|amplitude|photon|refraction|reflection|mirror|lens|circuit|battery|emf|vector|scalar|tesla|weber|farad|henry|speed of light|m\/s|m\/s\^?2|km\/h|kg\b|rad\/s)\b/i,
    ],
  },
  {
    subject: 'Mathematics',
    strong: [
      /\b(calculus|differentiate|differentiation|derivative|antiderivative|integrate|integration|integral|definite integral|indefinite integral|differential equation|partial derivative|chain rule|product rule|quotient rule|l.?hopital|taylor series|maclaurin)\b/i,
      /\b(matrix|matrices|determinant|eigenvalue|eigenvector|transpose|inverse matrix|cramer.?s rule|linear programming|lpp)\b/i,
      /\b(trigonometry|trigonometric|identity|sin\^?2|cos\^?2|tan\^?2|arcsin|arccos|arctan|inverse trig)\b/i,
      /\b(maximum value|minimum value|maxima|minima|local maximum|local minimum|quadratic formula|polynomial|binomial theorem|arithmetic progression|geometric progression|ap\b|gp\b|permutation|combination|bayes.? theorem|random variable|standard deviation|variance|normal distribution|binomial distribution|conic section|parabola|hyperbola|ellipse|circle equation|straight line|3d geometry|direction cosine|cross product|dot product|complex number|argand|logarithm|mathematics|maths?)\b/i,
      /∫|∑|∏|√|∂|∇|\bdy\/dx\b|\bdx\b|\blim\s*[_(]?[a-z]\s*(->|→)/i,
    ],
    normal: [
      /\b(solve for|find x|evaluate|simplify|factorize|factorise|prove that|equation|inequality|domain|range|function|limit|continuity|differentiability|slope|tangent|normal|area under|volume of|triangle|angle|theorem|pythagoras|radius|diameter|circumference|chord|probability|mean|median|mode|ratio|proportion|percentage|fraction|algebra|geometry|coordinate|sequence|series|set|subset|relation|vector|sin|cos|tan|cot|sec|cosec|log|ln)\b/i,
      /\^|\b\d*x\^?\d\b/,
    ],
  },
  {
    subject: 'Biology',
    strong: [
      /\b(photosynthesis|cellular respiration|glycolysis|krebs cycle|mitosis|meiosis|transcription|translation|replication|operon|lac operon|dna|rna|mrna|trna|chromosome|genetics|mendel|allele|genotype|phenotype|punnett|mutation|hardy[- ]weinberg|evolution|darwin|biotechnology|pcr|plasmid|restriction enzyme|recombinant)\b/i,
      /\b(cell division|mitochondria|chloroplast|ribosome|golgi|endoplasmic reticulum|nucleus|membrane|osmosis|xylem|phloem|transpiration|stomata|neuron|synapse|hormone|endocrine|pituitary|insulin|nephron|kidney|heart|circulation|hemoglobin|alveoli|digestion|enzyme|antibody|antigen|immunity|vaccine|ecosystem|food chain|biodiversity|ecology|pollination|fertilization|embryo|biology)\b/i,
    ],
    normal: [
      /\b(cell|tissue|organ|organism|species|genus|plant|animal|bacteria|virus|fungus|protein|carbohydrate|lipid|vitamin|gene|blood|brain|lung|liver|muscle|bone|reproduction|flower|seed|leaf|root|stem|habitat|disease|infection)\b/i,
    ],
  },
  {
    subject: 'English',
    strong: [
      /\b(essay|letter writing|formal letter|informal letter|notice writing|article writing|report writing|speech writing|debate writing|advertisement|invitation|comprehension|unseen passage|precis|paraphrase|summary of poem|literary device|metaphor|simile|alliteration|personification|oxymoron|hyperbole|irony|onomatopoeia|stanza|rhyme scheme|poet|narrator|protagonist|antagonist|grammar|active voice|passive voice|direct speech|indirect speech|reported speech|tense|preposition|conjunction|clause|english)\b/i,
    ],
    normal: [
      /\b(poem|poetry|story|novel|chapter summary|character sketch|theme|tone|vocabulary|synonym|antonym|idiom|phrase|sentence|verb|noun|adjective|adverb|punctuation|essay on|write a letter|rewrite)\b/i,
    ],
  },
  {
    subject: 'Computer Science',
    strong: [
      /\b(python|javascript|typescript|java\b|c\+\+|sql\b|mysql|database|dbms|normalization|primary key|foreign key|boolean algebra|logic gate|truth table|k[- ]map|karnaugh|algorithm|time complexity|big[- ]o|binary search|bubble sort|quick sort|merge sort|stack|queue|linked list|binary tree|recursion|data structure|oop|object[- ]oriented|polymorphism|inheritance|encapsulation|tcp\/ip|http|https|dns|ipv4|ipv6|osi model|firewall|cybersecurity|computer science)\b/i,
    ],
    normal: [
      /\b(code|program|function|loop|array|list|dictionary|tuple|string|variable|compiler|interpreter|syntax|debug|error|query|select|insert|update|delete|network|protocol|server|client|html|css|json|api|bit|byte|binary|hexadecimal)\b/i,
    ],
  },
  {
    subject: 'Economics',
    strong: [
      /\b(gdp|gnp|nnp|national income|aggregate demand|aggregate supply|multiplier|monetary policy|fiscal policy|repo rate|crr|slr|inflation|deflation|balance of payments|exchange rate|elasticity of demand|elasticity of supply|marginal utility|marginal cost|indifference curve|consumer equilibrium|producer equilibrium|monopoly|oligopoly|perfect competition|microeconomics|macroeconomics|economics)\b/i,
    ],
    normal: [
      /\b(demand|supply|market|price|cost|revenue|profit|budget|tax|subsidy|bank|central bank|rbi|currency|trade|export|import|investment|consumption|saving)\b/i,
    ],
  },
  {
    subject: 'Accountancy',
    strong: [
      /\b(balance sheet|journal entry|ledger|trial balance|debit|credit|depreciation|goodwill|partnership|reconstitution|cash flow statement|financial ratio|debt[- ]equity|current ratio|share capital|debenture|dividend|profit and loss|accountancy|accounting)\b/i,
    ],
    normal: [
      /\b(asset|liability|equity|capital|revenue|expense|audit|invoice|voucher|bank reconciliation)\b/i,
    ],
  },
  {
    subject: 'Business Studies',
    strong: [
      /\b(fayol|taylor|scientific management|principles of management|planning|organising|organizing|staffing|directing|controlling|marketing mix|4p|branding|packaging|financial management|sebi|stock exchange|consumer protection|business environment|business studies)\b/i,
    ],
    normal: [
      /\b(management|leadership|motivation|communication|delegation|decentralisation|entrepreneur|company|shareholder)\b/i,
    ],
  },
  {
    subject: 'History',
    strong: [
      /\b(harappa|indus valley|maurya|gupta|mughal|british raj|east india company|1857|revolt of 1857|quit india|non[- ]cooperation|civil disobedience|french revolution|russian revolution|world war|industrial revolution|renaissance|cold war|medieval|ancient history|modern history|historiography|history)\b/i,
    ],
    normal: [
      /\b(empire|dynasty|king|emperor|treaty|colony|colonial|nationalism|independence|revolution|century|era|archaeolog)\b/i,
    ],
  },
  {
    subject: 'Geography',
    strong: [
      /\b(plate tectonics|earthquake|volcano|erosion|weathering|monsoon|climate|biome|latitude|longitude|topograph|watershed|river basin|alluvial|black soil|population density|migration|urbanisation|urbanization|hdi|mineral|resource|agriculture|crop|geography)\b/i,
    ],
    normal: [
      /\b(continent|ocean|mountain|plateau|plain|delta|forest|rainfall|humidity|wind|soil|map|region|transport)\b/i,
    ],
  },
  {
    subject: 'Political Science',
    strong: [
      /\b(constitution|fundamental rights|directive principles|parliament|lok sabha|rajya sabha|judiciary|supreme court|federalism|secularism|sovereignty|democracy|electoral|united nations|nato|non[- ]aligned|foreign policy|political party|coalition|political science)\b/i,
    ],
    normal: [
      /\b(government|election|vote|citizen|rights|law|policy|minister|president|prime minister|state|assembly)\b/i,
    ],
  },
];

const FOLLOW_UP_PATTERN =
  /^\s*(why|how|explain|simplify|repeat|continue|more|next|elaborate|clarify|what about|can you|could you|please|give (me )?(an|another) example|show (me )?(the )?steps?|step \d+|that step|this step|above|previous|didn.?t understand|not clear|again|in short|board format|shorter|longer|easier|translate|hint|check my|is that right|correct me)\b/i;

const GENERIC_ATTACHMENT_PROMPT =
  /^(please\s+)?(analy[sz]e|solve|explain|check|read|help( me)? with|what is (in )?)(this|these|the)?\s*(attached|uploaded|image|photo|picture|pdf|document|file|audio|voice|recording|video|question)?[s.?!]*$/i;

const DERIVATION_PATTERNS: RegExp[] = [
  /\b(derive|derivation|derive the|derive an)\b/i,
  /\b(obtain (an|the) expression|find (an|the) expression|establish the relation|deduce the relation|deduce the formula|prove the formula|lens maker.?s formula)\b/i,
  /\b(show that .{3,} =|prove that .{3,} =)\b/i,
];

const NUMERICAL_PATTERNS: RegExp[] = [
  /\b(calculate|compute|evaluate|find the (value|maximum value|minimum value|equivalent resistance|magnitude|speed|velocity|acceleration|force|energy|work|power|current|voltage|resistance|capacitance|ph|molarity|molality|mass|volume|area|distance|time|height|range|focal length|emf|rate constant|half[- ]life|probability|mean|variance|determinant|inverse|sum|limit|derivative|integral))\b/i,
  /\b(how much|how many (moles|grams|litres|liters|seconds|meters|metres|joules|volts|amps|ohms|newtons))\b/i,
  /\b\d+(\.\d+)?\s*(µf|uf|pf|nf|farad|mω|kω|ω|ohm|v\b|volt|a\b|amp|ma\b|n\b|newton|j\b|kj|w\b|kw|kg\b|g\b|mg\b|m\/s|km\/h|cm\b|mm\b|ml\b|l\b|mol|m\b|k\b|hz|khz|mhz|°c|atm|pa\b|kpa|bar)\b/i,
  /∫\s*[^\s]/,
];

const DOUBT_PATTERNS: RegExp[] = [
  /\b(what is|what are|define|meaning of|difference between|distinguish between|compare|contrast|why does|why is|why are|how does|explain|describe|state and explain|mechanism of|advantages of|disadvantages of|properties of|uses of|applications of|concept of|summarize|summarise)\b/i,
];

export function detectSubjectFromText(
  text: string,
  options?: {
    hasAttachments?: boolean;
    previousSubject?: string;
    hasHistory?: boolean;
  }
): DetectedSubject {
  const cleaned = text.trim();
  const prev = normalizeSubjectLabel(options?.previousSubject);

  if (!cleaned || (options?.hasAttachments && GENERIC_ATTACHMENT_PROMPT.test(cleaned))) {
    return 'Unknown';
  }

  const scores = new Map<Exclude<DetectedSubject, 'Mixed' | 'Unknown'>, number>();

  for (const rule of SUBJECT_RULES) {
    let score = 0;
    for (const rx of rule.strong) {
      if (rx.test(cleaned)) score += 3;
    }
    for (const rx of rule.normal) {
      if (rx.test(cleaned)) score += 1;
    }
    if (score > 0) {
      scores.set(rule.subject, score);
    }
  }

  const ranked = Array.from(scores.entries()).sort((a, b) => b[1] - a[1]);

  if (ranked.length === 0) {
    if (options?.hasHistory && prev && prev !== 'Unknown' && prev !== 'Mixed' && !options?.hasAttachments) {
      if (FOLLOW_UP_PATTERN.test(cleaned) || cleaned.split(/\s+/).length <= 10) {
        return prev;
      }
    }
    return 'Unknown';
  }

  const [topSubject, topScore] = ranked[0];
  const second = ranked[1];

  if (topScore < 2 && options?.hasHistory && prev && prev !== 'Unknown' && prev !== 'Mixed' && FOLLOW_UP_PATTERN.test(cleaned)) {
    return prev;
  }

  if (second && second[1] >= 3 && topScore >= 3 && second[1] >= topScore * 0.5) {
    return 'Mixed';
  }

  if (topScore < 2) {
    return 'Unknown';
  }

  return topSubject;
}

export function detectQuestionTypeFromText(
  text: string,
  options?: {
    hasAttachments?: boolean;
    previousQuestionType?: ResolvedQuestionType | null;
    hasHistory?: boolean;
  }
): ResolvedQuestionType | null {
  const cleaned = text.trim();
  if (!cleaned || (options?.hasAttachments && GENERIC_ATTACHMENT_PROMPT.test(cleaned))) {
    return null;
  }

  // Explicit follow-up phrase referring back to a prior step/turn preserves prior mode
  if (
    options?.hasHistory &&
    options?.previousQuestionType &&
    /\b(step \d+|that step|this step|above|previous|again|repeat|simplify|didn.?t understand|not clear)\b/i.test(cleaned) &&
    cleaned.split(/\s+/).length <= 12
  ) {
    return options.previousQuestionType;
  }

  for (const rx of DERIVATION_PATTERNS) {
    if (rx.test(cleaned)) return 'derivation';
  }

  let numericalScore = 0;
  for (const rx of NUMERICAL_PATTERNS) {
    if (rx.test(cleaned)) numericalScore += 2;
  }
  let doubtScore = 0;
  for (const rx of DOUBT_PATTERNS) {
    if (rx.test(cleaned)) doubtScore += 2;
  }

  if (numericalScore > doubtScore && numericalScore >= 2) return 'numerical';
  if (doubtScore >= 2) return 'doubt';

  // Follow-up phrase inside an existing conversation carries over previous mode
  if (options?.hasHistory && options?.previousQuestionType && FOLLOW_UP_PATTERN.test(cleaned)) {
    return options.previousQuestionType;
  }

  return null;
}

export function normalizeSubjectLabel(raw?: string | null): DetectedSubject | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (!v || v === 'auto' || v === 'general' || v === 'unknown' || v === 'none' || v === 'n/a') return 'Unknown';
  if (v === 'mixed' || v === 'multiple' || v === 'interdisciplinary') return 'Mixed';
  if (v.includes('phys')) return 'Physics';
  if (v.includes('chem')) return 'Chemistry';
  if (v.includes('math') || v.includes('calculus') || v.includes('algebra')) return 'Mathematics';
  if (v.includes('bio')) return 'Biology';
  if (v.includes('eng')) return 'English';
  if (v.includes('comp') || v.includes('python') || v.includes('sql')) return 'Computer Science';
  if (v.includes('econ')) return 'Economics';
  if (v.includes('hist')) return 'History';
  if (v.includes('geo')) return 'Geography';
  if (v.includes('account')) return 'Accountancy';
  if (v.includes('business')) return 'Business Studies';
  if (v.includes('polit') || v.includes('civic')) return 'Political Science';
  return null;
}

export function normalizeQuestionTypeLabel(raw?: string | null): ResolvedQuestionType | null {
  if (!raw) return null;
  const v = raw.trim().toLowerCase();
  if (v.includes('deriv') || v.includes('proof')) return 'derivation';
  if (v.includes('numer') || v.includes('calc') || v.includes('problem')) return 'numerical';
  if (v.includes('doubt') || v.includes('concept') || v.includes('explain') || v.includes('theory')) return 'doubt';
  return null;
}

export function getLoadingMessageForSubject(subject: DetectedSubject | null): string {
  if (subject === null) {
    return 'Thinking…';
  }
  if (subject === 'Unknown' || subject === 'Mixed') {
    return 'Thinking through your question…';
  }
  return `Working on your ${subject} question…`;
}

export function formatContextualLoadingMessage(params: {
  subject: DetectedSubject | null;
  questionType: ResolvedQuestionType | null;
}): string {
  const { subject, questionType } = params;
  if (subject === null && questionType === null) {
    return 'Thinking…';
  }

  const hasKnownSubject = subject !== null && subject !== 'Unknown' && subject !== 'Mixed';

  if (questionType === 'derivation') {
    return hasKnownSubject
      ? `Working on your ${subject} derivation…`
      : 'Working on your derivation…';
  }
  if (questionType === 'numerical') {
    return hasKnownSubject
      ? `Solving your ${subject} numerical…`
      : 'Solving your numerical problem…';
  }
  if (hasKnownSubject) {
    return `Working on your ${subject} question…`;
  }
  return 'Thinking through your question…';
}

export function resolveActiveProviderId(
  preferredId: string | undefined,
  providers: AiProviderPublic[]
): string {
  if (preferredId && preferredId !== 'builtin-inferway') {
    const match = providers.find((p) => p.id === preferredId && p.enabled);
    if (match) return match.id;
  }
  const builtInGemini = providers.find((p) => p.id === 'builtin-gemini' && p.enabled);
  if (builtInGemini) return builtInGemini.id;
  const firstEnabled = providers.find((p) => p.enabled);
  if (firstEnabled) return firstEnabled.id;
  return 'builtin-gemini';
}

/**
 * Strips trailing [[SUBJECT: ...]] and [[MODE: ...]] metadata tags returned by
 * the backend AI so internal markers never appear in the chat prose.
 */
export function extractResponseTags(rawText: string): {
  cleanText: string;
  detectedSubject: DetectedSubject | null;
  detectedQuestionType: ResolvedQuestionType | null;
} {
  let text = rawText.trim();
  let detectedSubject: DetectedSubject | null = null;
  let detectedQuestionType: ResolvedQuestionType | null = null;

  // Iteratively strip trailing metadata tags in any order
  const trailingTagRegex = /\s*\[\[(SUBJECT|MODE):\s*([^\]]+)\]\]\s*$/i;
  for (let i = 0; i < 4; i++) {
    const match = text.match(trailingTagRegex);
    if (!match) break;
    const key = match[1].toUpperCase();
    const val = match[2];
    if (key === 'SUBJECT' && !detectedSubject) {
      detectedSubject = normalizeSubjectLabel(val);
    } else if (key === 'MODE' && !detectedQuestionType) {
      detectedQuestionType = normalizeQuestionTypeLabel(val);
    }
    text = text.replace(trailingTagRegex, '').trim();
  }

  return { cleanText: text, detectedSubject, detectedQuestionType };
}

export function extractSubjectTagFromResponse(rawText: string): {
  cleanText: string;
  detectedSubject: DetectedSubject | null;
} {
  const res = extractResponseTags(rawText);
  return { cleanText: res.cleanText, detectedSubject: res.detectedSubject };
}
