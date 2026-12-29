/**
 * Normalizes mathematical and chemical expressions across typed student questions,
 * AI responses, OCR text, and PDF excerpts so remark-math + KaTeX (with mhchem)
 * typeset them reliably without altering mathematical meaning or ordinary prose.
 */

const SUPERSCRIPT_MAP: Record<string, string> = {
  '⁰': '0',
  '¹': '1',
  '²': '2',
  '³': '3',
  '⁴': '4',
  '⁵': '5',
  '⁶': '6',
  '⁷': '7',
  '⁸': '8',
  '⁹': '9',
  '⁺': '+',
  '⁻': '-',
  '⁼': '=',
  '⁽': '(',
  '⁾': ')',
  'ⁿ': 'n',
  'ⁱ': 'i',
};

const SUBSCRIPT_MAP: Record<string, string> = {
  '₀': '0',
  '₁': '1',
  '₂': '2',
  '₃': '3',
  '₄': '4',
  '₅': '5',
  '₆': '6',
  '₇': '7',
  '₈': '8',
  '₉': '9',
  '₊': '+',
  '₋': '-',
  '₌': '=',
  '₍': '(',
  '₎': ')',
  'ₐ': 'a',
  'ₑ': 'e',
  'ₒ': 'o',
  'ₓ': 'x',
  'ₙ': 'n',
  'ᵢ': 'i',
  'ₖ': 'k',
  'ₘ': 'm',
  'ₚ': 'p',
  'ₛ': 's',
  'ₜ': 't',
};

const SUPERSCRIPT_RUN = /[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ]+/g;
const SUBSCRIPT_RUN = /[₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₒₓₙᵢₖₘₚₛₜ]+/g;

const GREEK_AND_SYMBOL_LATEX: Array<[RegExp, string]> = [
  [/π/g, '\\pi '],
  [/θ/g, '\\theta '],
  [/α/g, '\\alpha '],
  [/β/g, '\\beta '],
  [/γ/g, '\\gamma '],
  [/δ/g, '\\delta '],
  [/Δ/g, '\\Delta '],
  [/λ/g, '\\lambda '],
  [/μ|µ/g, '\\mu '],
  [/σ/g, '\\sigma '],
  [/ω/g, '\\omega '],
  [/Ω/g, '\\Omega '],
  [/φ|ϕ/g, '\\phi '],
  [/ε/g, '\\varepsilon '],
  [/ρ/g, '\\rho '],
  [/τ/g, '\\tau '],
  [/∞/g, '\\infty '],
  [/±/g, '\\pm '],
  [/≤/g, '\\le '],
  [/≥/g, '\\ge '],
  [/≠/g, '\\neq '],
  [/≈/g, '\\approx '],
  [/×/g, '\\times '],
  [/÷/g, '\\div '],
  [/·/g, '\\cdot '],
  [/⇌|⇄/g, '\\rightleftharpoons '],
  [/→/g, '\\rightarrow '],
  [/←/g, '\\leftarrow '],
  [/∂/g, '\\partial '],
  [/∇/g, '\\nabla '],
  [/∑/g, '\\sum '],
  [/∏/g, '\\prod '],
  [/∈/g, '\\in '],
  [/∉/g, '\\notin '],
  [/⊂/g, '\\subset '],
  [/∪/g, '\\cup '],
  [/∩/g, '\\cap '],
  [/∀/g, '\\forall '],
  [/∃/g, '\\exists '],
  [/⇒/g, '\\Rightarrow '],
  [/⇔/g, '\\Leftrightarrow '],
  [/°/g, '^\\circ'],
];

const LATEX_COMMAND_HINT =
  /\\(?:int|iint|iiint|oint|sum|prod|lim|frac|dfrac|tfrac|sqrt|sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|log|ln|exp|pi|theta|alpha|beta|gamma|delta|Delta|lambda|mu|sigma|omega|Omega|phi|varphi|varepsilon|rho|tau|infty|pm|mp|le|leq|ge|geq|neq|approx|times|div|cdot|partial|nabla|vec|hat|bar|dot|ddot|overline|underline|left|right|begin|end|text|mathrm|mathbf|mathbb|ce|rightarrow|leftarrow|rightleftharpoons|Rightarrow|Leftrightarrow|quad|qquad|forall|exists|in|notin|subset|cup|cap)\b/;

/**
 * Finds the matching opening paren `(` for a closing paren `)` at `closeIdx`.
 */
function findMatchingOpeningChar(text: string, closeIdx: number, openChar: string, closeChar: string): number {
  let depth = 0;
  for (let i = closeIdx; i >= 0; i--) {
    const ch = text[i];
    if (i > 0 && text[i - 1] === '\\') continue;
    if (ch === closeChar) depth += 1;
    else if (ch === openChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Strips one pair of outer parentheses only if they strictly wrap the entire expression.
 */
function stripOuterParens(expr: string): string {
  const s = expr.trim();
  if (!s.startsWith('(') || !s.endsWith(')')) return s;
  const closeIdx = findMatchingClosingChar(s, 0, '(', ')');
  if (closeIdx === s.length - 1) {
    return s.slice(1, -1).trim();
  }
  return s;
}

/**
 * Reads one operand immediately to the LEFT of a `/` operator inside an already
 * identified math fragment (e.g., `(x - 1)`, `2x`, `\sqrt{\sin x}`, `\sin 3x`).
 */
function readLeftOperand(text: string, slashIdx: number): { start: number; raw: string; wrapped: boolean } | null {
  let end = slashIdx - 1;
  while (end >= 0 && text[end] === ' ') end -= 1;
  if (end < 0) return null;

  if (text[end] === ')') {
    const openIdx = findMatchingOpeningChar(text, end, '(', ')');
    if (openIdx === -1) return null;
    // Include leading trig/sqrt/log function if directly attached: e.g. \sin(x)
    let start = openIdx;
    const prefix = text.slice(0, openIdx);
    const fnMatch = prefix.match(/(\\(?:sqrt|sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|sinh|cosh|tanh|log|ln)\s*(?:\^\{[^}]+\}|\^[a-zA-Z0-9]+)?)$/);
    if (fnMatch) {
      start = openIdx - fnMatch[1].length;
    }
    return { start, raw: text.slice(start, end + 1), wrapped: !fnMatch };
  }

  // Handle LaTeX command with braced argument like \sqrt{\sin x} or (x+1)^{3}
  if (text[end] === '}') {
    const openBrace = findMatchingOpeningChar(text, end, '{', '}');
    if (openBrace === -1) return null;
    let start = openBrace;
    // Include base before `^{...}` / `_{...}` or `\sqrt{...}`
    if (openBrace > 0 && (text[openBrace - 1] === '^' || text[openBrace - 1] === '_')) {
      const leftBase = readLeftOperand(text, openBrace - 1);
      if (leftBase) start = leftBase.start;
      else start = openBrace - 1;
    } else {
      const prefix = text.slice(0, openBrace);
      const cmdMatch = prefix.match(/(\\[a-zA-Z]+)$/);
      if (cmdMatch) start = openBrace - cmdMatch[1].length;
    }
    return { start, raw: text.slice(start, end + 1), wrapped: false };
  }

  // Simple token or trig term like `2x`, `\pi`, `1`, `\sin 3x`, `d^{2}y`
  let start = end;
  while (start >= 0 && /[a-zA-Z0-9\\^_{}.]/.test(text[start])) start -= 1;
  start += 1;
  // Also absorb one leading trig/log command separated by space: e.g. `\sin 3x`
  const before = text.slice(0, start);
  const trigBefore = before.match(/(\\(?:sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|log|ln)\s+)$/);
  if (trigBefore) start -= trigBefore[1].length;

  const raw = text.slice(start, end + 1).trim();
  if (!raw || /^(?:d|e)$/.test(raw) && text[slashIdx + 1] === 'd') return null;
  if (!raw) return null;
  return { start, raw, wrapped: false };
}

/**
 * Reads one operand immediately to the RIGHT of a `/` operator inside an already
 * identified math fragment (e.g., `(x + 1)^{3}`, `\sqrt{1 - x^{2}}`, `x`, `2`).
 */
function readRightOperand(text: string, slashIdx: number): { end: number; raw: string; wrapped: boolean } | null {
  let start = slashIdx + 1;
  while (start < text.length && text[start] === ' ') start += 1;
  if (start >= text.length) return null;

  if (text[start] === '(') {
    const closeIdx = findMatchingClosingChar(text, start, '(', ')');
    if (closeIdx === -1) return null;
    let end = closeIdx + 1;
    // Include trailing exponent like `^{3}` or `^2` attached to `)`
    const after = text.slice(end);
    const expMatch = after.match(/^(\^(?:\{[^}]+\}|[a-zA-Z0-9+-]+))/);
    if (expMatch) end += expMatch[1].length;
    return { end, raw: text.slice(start, end), wrapped: !expMatch };
  }

  // Handle \sqrt{...} or \sin(...) or \frac{...}{...}
  const rest = text.slice(start);
  const cmdBrace = rest.match(/^(\\(?:sqrt|sin|cos|tan|cot|sec|csc|arcsin|arccos|arctan|log|ln))\s*/);
  if (cmdBrace) {
    let idx = start + cmdBrace[0].length;
    if (text[idx] === '^' && text[idx + 1] === '{') {
      const expClose = findMatchingClosingChar(text, idx + 1, '{', '}');
      if (expClose !== -1) idx = expClose + 1;
    }
    if (text[idx] === '{') {
      const c = findMatchingClosingChar(text, idx, '{', '}');
      if (c !== -1) return { end: c + 1, raw: text.slice(start, c + 1), wrapped: false };
    }
    if (text[idx] === '(') {
      const c = findMatchingClosingChar(text, idx, '(', ')');
      if (c !== -1) return { end: c + 1, raw: text.slice(start, c + 1), wrapped: false };
    }
    const arg = rest.slice(cmdBrace[0].length).match(/^([a-zA-Z0-9\\]+(?:\^\{[^}]+\}|\^[a-zA-Z0-9]+)?)/);
    if (arg) {
      const end = start + cmdBrace[0].length + arg[1].length;
      return { end, raw: text.slice(start, end), wrapped: false };
    }
  }

  // Simple token like `x`, `2`, `\pi`, `x^{2}`
  let end = start;
  while (end < text.length) {
    const ch = text[end];
    if (ch === '{') {
      const closeB = findMatchingClosingChar(text, end, '{', '}');
      if (closeB === -1) break;
      end = closeB + 1;
      continue;
    }
    if (/[a-zA-Z0-9\\^_.]/.test(ch)) {
      end += 1;
      continue;
    }
    break;
  }
  const raw = text.slice(start, end).trim();
  if (!raw) return null;
  return { end, raw, wrapped: false };
}

/**
 * Converts balanced/complex slash fractions inside an already-identified math fragment
 * into `\frac{...}{...}` without altering mathematical grouping or meaning.
 */
function convertBalancedSlashFractions(expr: string): string {
  let s = expr;
  for (let pass = 0; pass < 6; pass++) {
    // Prefer converting the deepest parenthesized `/` first so complex fractions resolve inside-out
    let bestSlash = -1;
    let bestDepth = -1;
    let depth = 0;
    let braceDepth = 0;
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (ch === '\\') { i += 1; continue; }
      if (ch === '{') braceDepth += 1;
      else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
      else if (ch === '(') depth += 1;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (ch === '/' && braceDepth === 0) {
        if (depth > bestDepth) {
          bestDepth = depth;
          bestSlash = i;
        }
      }
    }
    if (bestSlash === -1) break;

    const left = readLeftOperand(s, bestSlash);
    const right = readRightOperand(s, bestSlash);
    if (!left || !right) break;

    const num = left.wrapped ? stripOuterParens(left.raw) : left.raw.trim();
    const den = right.wrapped ? stripOuterParens(right.raw) : right.raw.trim();
    if (!num || !den) break;

    const frac = `\\frac{${num}}{${den}}`;
    s = `${s.slice(0, left.start)}${frac}${s.slice(right.end)}`;
  }

  // Upgrade simple parentheses directly enclosing a \frac to scalable \left(...\right)
  let out = '';
  let i = 0;
  while (i < s.length) {
    if (s[i] === '(' && s.slice(Math.max(0, i - 5), i) !== '\\left') {
      const closeIdx = findMatchingClosingChar(s, i, '(', ')');
      if (closeIdx !== -1) {
        const inner = s.slice(i + 1, closeIdx);
        if (inner.includes('\\frac{') && !inner.includes('\\left(')) {
          out += `\\left(${inner.trim()}\\right)`;
          i = closeIdx + 1;
          continue;
        }
      }
    }
    out += s[i];
    i += 1;
  }
  return out;
}

/**
 * Converts Unicode superscripts, subscripts, combining vectors/hats, Greek letters,
 * operators, balanced slash fractions, and bare function names inside an
 * already-identified math fragment into clean KaTeX LaTeX.
 */
export function convertUnicodeFragmentToLatex(fragment: string): string {
  let s = fragment.trim();

  // Combining vector arrows (a⃗ -> \vec{a}) and unit-vector hats (î -> \hat{i}, î -> \hat{i})
  s = s.replace(/([a-zA-Z])\u20D7/g, '\\vec{$1}');
  s = s.replace(/([a-zA-Z])\u0302/g, '\\hat{$1}');
  s = s.replace(/î/g, '\\hat{i}').replace(/ĵ/g, '\\hat{j}').replace(/k̂/g, '\\hat{k}');

  // Superscripts & subscripts first
  s = s.replace(SUPERSCRIPT_RUN, (run) => {
    const mapped = Array.from(run)
      .map((ch) => SUPERSCRIPT_MAP[ch] ?? ch)
      .join('');
    return `^{${mapped}}`;
  });

  s = s.replace(SUBSCRIPT_RUN, (run) => {
    const mapped = Array.from(run)
      .map((ch) => SUBSCRIPT_MAP[ch] ?? ch)
      .join('');
    return `_{${mapped}}`;
  });

  // Replace sqrt(...) and sqrt<token> inside math fragment (supports nested parens cleanly)
  for (let pass = 0; pass < 3; pass++) {
    const next = s.replace(/√\s*\(([^()]+)\)/g, '\\sqrt{$1}');
    if (next === s) break;
    s = next;
  }
  s = s.replace(/√\s*([a-zA-Z0-9\\]+(?:\^\{[^}]+\}|\^[a-zA-Z0-9]+)?)/g, '\\sqrt{$1}');

  // Replace Greek & math symbols
  for (const [rx, replacement] of GREEK_AND_SYMBOL_LATEX) {
    s = s.replace(rx, replacement);
  }

  // Handle known trig/log functions not already prefixed with backslash
  s = s.replace(
    /(?<![\\a-zA-Z])(arcsin|arccos|arctan|cosec|sinh|cosh|tanh|sin|cos|tan|cot|sec|csc|log|ln)(?![a-zA-Z])/g,
    (_, fn: string) => (fn === 'cosec' ? '\\csc' : `\\${fn}`)
  );

  // Clean spacing around LaTeX commands before variables or commas
  s = s.replace(/\\(pi|theta|alpha|beta|gamma|delta|Delta|lambda|mu|sigma|omega|Omega|phi|varepsilon|rho|tau|infty|cdot|times)\s+([,.;:)\]])/g, '\\$1$2');
  s = s.replace(/([a-zA-Z0-9)}])\s*,\s*d([a-zA-Z])\b/g, '$1\\,d$2');
  s = s.replace(/([a-zA-Z0-9)}])\s+d([a-zA-Z])\b/g, '$1\\,d$2');
  s = s.replace(/\\cdot\s*([a-zA-Z0-9\\])/g, '\\cdot $1');

  // Fix e^(...) -> e^{...} and single-token e^-x / x^-2 -> e^{-x} / x^{-2}
  s = s.replace(/\^(\(([^()]+)\))/g, '^{$2}');
  s = s.replace(/\^(-[a-zA-Z0-9]+)(?![a-zA-Z0-9{])/g, '^{$1}');

  // Convert balanced/complex slash fractions like ((x - 1) / (x + 1)^{3}) -> \left(\frac{x - 1}{(x + 1)^{3}}\right)
  s = convertBalancedSlashFractions(s);

  // Clean extra spaces & tidy differential spacing right before dx
  s = s.replace(/\\right\)\s*d([a-zA-Z])\b/g, '\\right)\\,d$1');
  s = s.replace(/\s{2,}/g, ' ').trim();

  return s;
}

function isTableLine(fullText: string, offset: number): boolean {
  const lineStart = fullText.lastIndexOf('\n', offset - 1) + 1;
  const lineEndIdx = fullText.indexOf('\n', offset);
  const line = fullText.slice(lineStart, lineEndIdx === -1 ? undefined : lineEndIdx).trimStart();
  return line.startsWith('|');
}

function isStandaloneLine(fullText: string, start: number, end: number): boolean {
  const lineStart = fullText.lastIndexOf('\n', start - 1) + 1;
  const lineEndIdx = fullText.indexOf('\n', end);
  const lineEnd = lineEndIdx === -1 ? fullText.length : lineEndIdx;
  const before = fullText.slice(lineStart, start).trim();
  const after = fullText.slice(end, lineEnd).trim();
  return before.length === 0 && after.length === 0;
}

const IMPERATIVE_PROMPT_PREFIX = /^(?:evaluate|compute|integrate|find|solve|simplify|differentiate|verify|prove|show\s+that|calculate|determine)(?:\s*\(\s*\d+\s*marks?\s*\))?\s*:?$/i;

function isImperativeQuestionPrompt(fullText: string, start: number, end: number): boolean {
  const lineStart = fullText.lastIndexOf('\n', start - 1) + 1;
  const lineEndIdx = fullText.indexOf('\n', end);
  const lineEnd = lineEndIdx === -1 ? fullText.length : lineEndIdx;
  const before = fullText.slice(lineStart, start).trim();
  const after = fullText.slice(end, lineEnd).trim();
  // Only promote to display block when before is a concise prompt verb and after is only optional punctuation
  return IMPERATIVE_PROMPT_PREFIX.test(before) && /^[.,;?]*$/.test(after);
}

function formatMathDelimiter(expr: string, preferDisplay: boolean, insideTable: boolean): string {
  const cleaned = expr.trim();
  if (!cleaned) return '';
  if (insideTable || !preferDisplay) {
    return `$${cleaned.replace(/\s*\n\s*/g, ' ')}$`;
  }
  return `\n\n$$\n${cleaned}\n$$\n\n`;
}

function normalizeIntegralBound(raw: string): string {
  const converted = convertUnicodeFragmentToLatex(raw.trim());
  // Convert simple fraction like -\pi/4 -> -\frac{\pi}{4}
  const fracMatch = converted.match(/^(-?)\s*([a-zA-Z0-9\\]+(?:\s+)?)\s*\/\s*([a-zA-Z0-9\\]+)$/);
  if (fracMatch) {
    return `${fracMatch[1]}\\frac{${fracMatch[2].trim()}}{${fracMatch[3].trim()}}`;
  }
  return converted;
}

function hasLikelyMathInsideBrackets(inner: string): boolean {
  const trimmed = inner.trim();
  if (!trimmed || trimmed.length < 2) return false;
  if (/^[\sxX*!+-]$/.test(trimmed)) return false;
  if (LATEX_COMMAND_HINT.test(trimmed)) return true;
  // Also catch simple raw math inside brackets like [x^2 + 2x = 0] or [\int ...]
  if (/\\/.test(trimmed) && /[_^{}]/.test(trimmed)) return true;
  return false;
}

function findMatchingClosingChar(text: string, openIdx: number, openChar: string, closeChar: string): number {
  let depth = 0;
  for (let i = openIdx; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') {
      i += 1; // skip escaped char
      continue;
    }
    if (ch === openChar) depth += 1;
    else if (ch === closeChar) {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Converts bracketed raw math blocks like `[\int_{-\pi/4}^{\pi/4}...]` (where a
 * model or user omitted the leading backslash from `\[...\]`) while leaving
 * Markdown links `[label](url)` and normal prose brackets untouched.
 */
function convertBareBracketLatex(text: string): string {
  let result = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '[' && text[i - 1] !== '\\' && text[i - 1] !== '!') {
      const closeIdx = findMatchingClosingChar(text, i, '[', ']');
      if (closeIdx !== -1 && text[closeIdx + 1] !== '(' && text[closeIdx + 1] !== ':') {
        const inner = text.slice(i + 1, closeIdx);
        if (hasLikelyMathInsideBrackets(inner)) {
          const table = isTableLine(text, i);
          const fixedInner = inner.replace(/,\s*(d[a-zA-Z])\s*$/, '\\,$1');
          result += formatMathDelimiter(fixedInner, !table, table);
          i = closeIdx + 1;
          continue;
        }
      }
    }
    result += text[i];
    i += 1;
  }
  return result;
}

/**
 * Converts parenthesized inline LaTeX like `(\frac{a}{b})` or `(\theta = 30^\circ)`
 * ONLY when an explicit LaTeX backslash command is present inside.
 */
function convertBareParenLatex(text: string): string {
  let result = '';
  let i = 0;
  while (i < text.length) {
    if (text[i] === '(' && text[i - 1] !== '\\' && text[i - 1] !== ']') {
      const closeIdx = findMatchingClosingChar(text, i, '(', ')');
      if (closeIdx !== -1) {
        const inner = text.slice(i + 1, closeIdx);
        if (LATEX_COMMAND_HINT.test(inner) && inner.length <= 220 && !/\n\n/.test(inner)) {
          result += `$${inner.trim()}$`;
          i = closeIdx + 1;
          continue;
        }
      }
    }
    result += text[i];
    i += 1;
  }
  return result;
}

const EXPLICIT_ENV_NAMES =
  'equation\\*?|align\\*?|aligned|gather\\*?|gathered|pmatrix|bmatrix|vmatrix|Vmatrix|Bmatrix|matrix|cases|array|split';

const PROSE_STOP_WORDS =
  /\b(?:where|when|which|with|since|for|and|or|is|are|was|were|be|the|this|that|here|then|thus|so|hence|gives|yields|means|note|if|as|in|of|to|on|by|from|find|solve|compute|evaluate|given|derive|show|prove|let|value|values|determinant|matrix|equation|using|step|answer)\b/i;

function isMathConnector(gap: string): boolean {
  const cleaned = gap.replace(/\\(?:cdot|times|pm|mp|to|rightarrow|Rightarrow|quad|qquad|det|adj|tr|left|right|,|;)/g, '');
  if (!cleaned.trim()) return true;
  if (PROSE_STOP_WORDS.test(cleaned)) return false;
  return /^[0-9a-zA-Z\s=+\-*/.,()[\]|^_{}\\:'<>]+$/.test(cleaned) && !/[a-zA-Z]{4,}/.test(cleaned);
}

function convertChemSpeciesToLatex(speciesRaw: string): string {
  let species = speciesRaw.trim();
  if (!species) return '';

  // Precipitate / gas symbols
  let trailingMarker = '';
  if (/\s+v$/.test(species)) {
    trailingMarker = ' \\downarrow';
    species = species.replace(/\s+v$/, '').trim();
  } else if (/\s+\^$/.test(species)) {
    trailingMarker = ' \\uparrow';
    species = species.replace(/\s+\^$/, '').trim();
  }

  // Trailing physical state: (s), (l), (g), (aq)
  let stateLatex = '';
  const stateMatch = species.match(/\s*\((s|l|g|aq)\)$/i);
  if (stateMatch) {
    stateLatex = `\\,\\text{(${stateMatch[1].toLowerCase()})}`;
    species = species.slice(0, stateMatch.index).trim();
  }

  // Hydrate parts joined by "." or "·" (e.g. CuSO4.5H2O)
  const parts = species.split(/(?<=[A-Za-z0-9)}])[.·](?=[A-Za-z0-9(])/);
  const convertedParts = parts.map((partRaw) => {
    let part = partRaw.trim();
    if (!part) return '';

    // Leading stoichiometric coefficient (e.g. "2" in "2H2O" or "1/2" in "1/2O2")
    let coeffLatex = '';
    const fracCoeff = part.match(/^(\d+)\/(\d+)(?=[A-Za-z(])/);
    if (fracCoeff) {
      coeffLatex = `\\frac{${fracCoeff[1]}}{${fracCoeff[2]}}`;
      part = part.slice(fracCoeff[0].length);
    } else {
      const intCoeff = part.match(/^(\d+)(?=[A-Za-z(])/);
      if (intCoeff) {
        coeffLatex = intCoeff[1];
        part = part.slice(intCoeff[0].length);
      }
    }

    // Ionic charge at end of species
    let chargeLatex = '';
    const bracedCharge = part.match(/\^\{([+-]?\d*[+-]?)\}$/);
    const caretCharge = !bracedCharge ? part.match(/\^(\d*[+-]|[+-]\d*)$/) : null;
    if (bracedCharge) {
      chargeLatex = `^{${bracedCharge[1]}}`;
      part = part.slice(0, bracedCharge.index);
    } else if (caretCharge) {
      chargeLatex = `^{${caretCharge[1]}}`;
      part = part.slice(0, caretCharge.index);
    } else {
      // Unbraced ion charge like OH-, Br-, H+, e-, Fe2+, Cu2+, Fe3+, Al3+, NH4+, CH3COO-
      const elemNumCharge = part.match(/^([A-Z][a-z]?)([2-4][+-])$/);
      const simpleCharge = !elemNumCharge ? part.match(/^([A-Za-z0-9()_]+)([+-])$/) : null;
      if (elemNumCharge) {
        part = elemNumCharge[1];
        chargeLatex = `^{${elemNumCharge[2]}}`;
      } else if (simpleCharge) {
        part = simpleCharge[1];
        chargeLatex = `^{${simpleCharge[2]}}`;
      }
    }

    // Convert element/group-trailing digits to subscripts (CH3Br -> CH_3Br, Fe(OH)3 -> Fe(OH)_3)
    const subscripted = part.replace(/(?<=[A-Za-z)])(\d+)/g, '_$1');

    const body = subscripted ? `\\mathrm{${subscripted}}` : '';
    return `${coeffLatex}${body}${chargeLatex}`;
  });

  return `${convertedParts.filter(Boolean).join(' \\cdot ')}${stateLatex}${trailingMarker}`;
}

/**
 * Converts mhchem `\ce{...}` body into native KaTeX `\mathrm{...}` syntax so
 * chemistry equations render cleanly across all bundlers and KaTeX builds.
 */
export function convertChemToLatex(raw: string): string {
  let s = raw
    .trim()
    .replace(/⇌|⇄/g, '<=>')
    .replace(/→/g, '->')
    .replace(/←/g, '<-')
    .replace(/−/g, '-')
    .replace(/\u2013|\u2014/g, '-');

  // Tokenize arrows (with optional [above] and [below] conditions) and standalone + / , / ; / =
  const arrowOrOp =
    /(<=>|<-->|<->|-->|->|<-)(?:\[([^\]]*)\])?(?:\[([^\]]*)\])?|(?<=\s)\+(?=\s)|(?<=\s)=(?=\s)|,\s+|;\s+/g;

  const out: string[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = arrowOrOp.exec(s)) !== null) {
    const chunk = s.slice(lastIndex, match.index).trim();
    if (chunk) {
      out.push(convertChemSpeciesToLatex(chunk));
    }

    const token = match[0];
    const arrow = match[1];
    const above = match[2]?.trim();
    const below = match[3]?.trim();

    if (arrow) {
      const aboveTex = above ? `\\text{${above}}` : '';
      const belowTex = below ? `[\\text{${below}}]` : '';
      if (arrow === '<=>' || arrow === '<-->' || arrow === '<->') {
        out.push(above ? `\\xrightleftharpoons${belowTex}{${aboveTex}}` : '\\rightleftharpoons');
      } else if (arrow === '<-') {
        out.push('\\leftarrow');
      } else if (arrow === '-->') {
        out.push(above ? `\\xrightarrow${belowTex}{${aboveTex}}` : '\\longrightarrow');
      } else {
        out.push(above ? `\\xrightarrow${belowTex}{${aboveTex}}` : '\\rightarrow');
      }
    } else if (token === '+') {
      out.push('+');
    } else if (token === '=') {
      out.push('=');
    } else if (token.startsWith(',')) {
      out.push(',');
    } else if (token.startsWith(';')) {
      out.push(';');
    }

    lastIndex = match.index + token.length;
  }

  const tail = s.slice(lastIndex).trim();
  if (tail) {
    out.push(convertChemSpeciesToLatex(tail));
  }

  return out
    .join(' ')
    .replace(/\s+([,;])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Replaces every `\ce{...}` macro in the given string with native KaTeX syntax.
 * When `wrapBare` is true, bare `\ce{...}` outside math delimiters gets wrapped in `$...$`.
 */
function replaceChemMacros(input: string, wrapBare: boolean): string {
  let result = '';
  let i = 0;

  while (i < input.length) {
    if (
      input.startsWith('\\ce{', i) &&
      input[i - 1] !== '\\'
    ) {
      const openBrace = i + 3;
      const closeBrace = findMatchingClosingChar(input, openBrace, '{', '}');
      if (closeBrace !== -1) {
        const body = input.slice(openBrace + 1, closeBrace);
        const converted = convertChemToLatex(body);
        result += wrapBare ? `$${converted}$` : converted;
        i = closeBrace + 1;
        continue;
      }
    }
    result += input[i];
    i += 1;
  }

  return result;
}

function findMatchingEnvEnd(text: string, startIdx: number, envName: string): number {
  const escaped = envName.replace(/\*/g, '\\*');
  const endTag = `\\end{${envName}}`;
  const tokenRx = new RegExp(`\\\\(begin|end)\\{${escaped}\\}`, 'g');
  tokenRx.lastIndex = startIdx;
  let depth = 0;
  let match: RegExpExecArray | null;
  while ((match = tokenRx.exec(text)) !== null) {
    if (match[1] === 'begin') depth += 1;
    else {
      depth -= 1;
      if (depth === 0) return match.index + endTag.length;
    }
  }
  return -1;
}

/**
 * Wraps bare `\begin{...}...\end{...}` environments while keeping the entire
 * surrounding equation line (e.g. `A = [matrix] [vector] = [rhs]` or
 * `\begin{vmatrix} a & b \\ c & d \end{vmatrix} = ad - bc`) inside ONE block.
 */
function wrapBareLatexEnvironments(text: string, stash: (value: string) => string): string {
  const beginRx = new RegExp(`\\\\begin\\{(${EXPLICIT_ENV_NAMES})\\}`, 'g');
  let result = '';
  let cursor = 0;

  while (cursor < text.length) {
    beginRx.lastIndex = cursor;
    const match = beginRx.exec(text);
    if (!match) {
      result += text.slice(cursor);
      break;
    }

    const envStart = match.index;
    const envName = match[1];
    const envEnd = findMatchingEnvEnd(text, envStart, envName);
    if (envEnd === -1) {
      result += text.slice(cursor, envStart + match[0].length);
      cursor = envStart + match[0].length;
      continue;
    }

    const table = isTableLine(text, envStart);
    if (table) {
      result += text.slice(cursor, envStart);
      result += stash(formatMathDelimiter(text.slice(envStart, envEnd), false, true));
      cursor = envEnd;
      continue;
    }

    // Expand left within the start line only if it's a pure math LHS like "A =" or "|A| ="
    const lineStart = Math.max(cursor, text.lastIndexOf('\n', envStart - 1) + 1);
    const rawPrefix = text.slice(lineStart, envStart);
    let blockStart = envStart;
    if (
      rawPrefix.trim().length > 0 &&
      !/\uE000|\uE001/.test(rawPrefix) &&
      /[=+\-*·×(]$|\\\s*$|\\(?:rightarrow|Rightarrow|approx|cdot|times)\s*$/.test(rawPrefix.trim()) &&
      !PROSE_STOP_WORDS.test(rawPrefix) &&
      !/:/.test(rawPrefix)
    ) {
      blockStart = lineStart + (rawPrefix.length - rawPrefix.trimStart().length);
    }

    // Expand right across consecutive `\begin{...}` blocks on the same equation line
    let blockEnd = envEnd;
    while (true) {
      const nextLineBreak = text.indexOf('\n', blockEnd);
      const restOfLine = text.slice(blockEnd, nextLineBreak === -1 ? text.length : nextLineBreak);
      const nextEnvMatch = restOfLine.match(new RegExp(`^([^\\n]*?)\\\\begin\\{(${EXPLICIT_ENV_NAMES})\\}`));
      if (nextEnvMatch && isMathConnector(nextEnvMatch[1])) {
        const nextEnvStart = blockEnd + nextEnvMatch[1].length;
        const nextEnvEnd = findMatchingEnvEnd(text, nextEnvStart, nextEnvMatch[2]);
        if (nextEnvEnd !== -1) {
          blockEnd = nextEnvEnd;
          continue;
        }
      }
      break;
    }

    // Absorb trailing pure math tail like "= ad - bc" or "= 0" on the final line
    const finalLineBreak = text.indexOf('\n', blockEnd);
    const tailLimit = finalLineBreak === -1 ? text.length : finalLineBreak;
    const rawTail = text.slice(blockEnd, tailLimit);
    if (rawTail.trim().length > 0 && !/\uE000|\uE001/.test(rawTail)) {
      // Trim trailing sentence punctuation so "." stays cleanly outside display math if desired
      const tailBody = rawTail.replace(/[.,;]+$/, '');
      if (
        /^\s*(?:=|≈|≠|≤|≥|\+|-|\*|\/|\\cdot|\\times|\\pm|\\Rightarrow|\\rightarrow|\\implies|\\le|\\ge|\\neq|\\approx)/.test(
          tailBody
        ) &&
        !PROSE_STOP_WORDS.test(tailBody) &&
        isMathConnector(tailBody)
      ) {
        blockEnd += tailBody.length;
      }
    }

    result += text.slice(cursor, blockStart);
    result += stash(formatMathDelimiter(text.slice(blockStart, blockEnd), true, false));
    cursor = blockEnd;
  }

  return result;
}

/**
 * Main normalizer invoked right before ReactMarkdown + remark-math + rehype-katex.
 */
export function normalizeMathMarkdown(raw: string): string {
  if (!raw) return '';

  const store: string[] = [];
  const stash = (value: string): string => {
    const token = `\uE000MATHTOK${store.length}\uE001`;
    store.push(value);
    return token;
  };

  let text = raw.replace(/\r\n/g, '\n');

  // 1. Protect fenced code blocks and inline code spans
  text = text.replace(/```[\s\S]*?```/g, (m) => stash(m));
  text = text.replace(/`[^`\n]+`/g, (m) => stash(m));

  // 2. Protect existing display math $$...$$ (ensure clean newlines outside tables + native \ce)
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (m, inner: string, offset: number) => {
    const table = isTableLine(text, offset);
    const cleaned = replaceChemMacros(inner, false);
    return stash(formatMathDelimiter(cleaned, !table, table));
  });

  // 3. Convert standard LaTeX display \[ ... \] -> $$ ... $$
  text = text.replace(/\\\[([\s\S]*?)\\\]/g, (m, inner: string, offset: number) => {
    const table = isTableLine(text, offset);
    const cleaned = replaceChemMacros(inner, false);
    return stash(formatMathDelimiter(cleaned, !table, table));
  });

  // 4. Convert standard LaTeX inline \( ... \) -> $ ... $
  text = text.replace(/\\\(([\s\S]*?)\\\)/g, (m, inner: string) => {
    const cleaned = replaceChemMacros(inner.trim(), false);
    if (!cleaned) return '';
    return stash(`$${cleaned}$`);
  });

  // 5. Protect existing inline $...$ (avoid matching currency like "$5 and $10") + convert \ce
  text = text.replace(/(?<!\\)\$(?!\s)((?:\\\$|[^\n$])+?)(?<!\s)\$/g, (m, inner: string) => {
    // Skip obvious currency pairs like "$5 and $"
    if (/^\d+(?:,\d{3})*(?:\.\d+)?\s+(?:and|or|to|per|is|was|for)\b/i.test(inner)) {
      return m;
    }
    const converted = replaceChemMacros(inner, false);
    return stash(`$${converted}$`);
  });

  // 5b. Convert bare \ce{...} outside math delimiters
  text = replaceChemMacros(text, true);
  text = text.replace(/(?<!\\)\$(?!\s)((?:\\\$|[^\n$])+?)(?<!\s)\$/g, (m) => stash(m));

  // 6. Wrap bare LaTeX environments while keeping full equation lines together
  text = wrapBareLatexEnvironments(text, stash);

  // 7. Convert bare bracketed LaTeX like `[\int_{-\pi/4}^{\pi/4}...]`
  text = convertBareBracketLatex(text);
  // Protect newly created $$...$$ blocks from step 7
  text = text.replace(/\$\$([\s\S]*?)\$\$/g, (m) => stash(m));

  // 8. Convert parenthesized inline LaTeX only when explicit LaTeX commands exist
  text = convertBareParenLatex(text);
  text = text.replace(/(?<!\\)\$(?!\s)((?:\\\$|[^\n$])+?)(?<!\s)\$/g, (m) => stash(m));

  // 9. Convert natural-language definite integrals:
  //    e.g. "∫ from -π/4 to π/4 of (x³ + x·cos(x) + tan⁵(x) + 2) dx"
  //    Standalone line or concise imperative prompt -> centered display block;
  //    embedded in a sentence -> inline \displaystyle so limits stay stacked above/below ∫.
  text = text.replace(
    /∫\s*(?:from\s+)?([^\s]+)\s+to\s+([^\s]+)\s+(?:of\s+)?([\s\S]+?\bd[a-zA-Z]\b)/gi,
    (m, lower: string, upper: string, body: string, offset: number) => {
      const table = isTableLine(text, offset);
      if (/\n\n/.test(body)) return m;
      const lowerTex = normalizeIntegralBound(lower);
      const upperTex = normalizeIntegralBound(upper);
      const bodyTex = convertUnicodeFragmentToLatex(body);
      const preferDisplay =
        !table &&
        (isStandaloneLine(text, offset, offset + m.length) ||
          isImperativeQuestionPrompt(text, offset, offset + m.length));
      const tex =
        !table && !preferDisplay
          ? `\\displaystyle \\int_{${lowerTex}}^{${upperTex}} ${bodyTex}`
          : `\\int_{${lowerTex}}^{${upperTex}} ${bodyTex}`;
      return stash(formatMathDelimiter(tex, preferDisplay, table));
    }
  );

  // 10. Convert natural indefinite integrals: e.g. "Evaluate ∫ e^x ((x - 1) / (x + 1)³) dx."
  text = text.replace(
    /∫\s*([^\n?.!]{1,180}?\bd[a-zA-Z]\b)/g,
    (m, body: string, offset: number) => {
      const table = isTableLine(text, offset);
      const bodyTex = convertUnicodeFragmentToLatex(body);
      const preferDisplay =
        !table &&
        (isStandaloneLine(text, offset, offset + m.length) ||
          isImperativeQuestionPrompt(text, offset, offset + m.length));
      return stash(formatMathDelimiter(`\\int ${bodyTex}`, preferDisplay, table));
    }
  );

  // 10b. Convert natural-language limits: e.g. "lim x→0 (sin 3x / x)" or "lim_(x→0) ..."
  text = text.replace(
    /\blim(?:_\(([^)\n]+)\)|\s+([a-zA-Z]\s*(?:→|->)\s*[^\s,;(]+))\s*(\([^()\n]+\)|\((?:[^()]|\([^()]*\))+\)|[^\n.,;?]+)/g,
    (m, braced: string, plain: string, body: string, offset: number) => {
      const table = isTableLine(text, offset);
      const boundRaw = (braced || plain || '').trim();
      const boundTex = convertUnicodeFragmentToLatex(boundRaw.replace('->', '→'));
      const bodyTex = convertUnicodeFragmentToLatex(body.trim());
      const preferDisplay =
        !table &&
        (isStandaloneLine(text, offset, offset + m.length) ||
          isImperativeQuestionPrompt(text, offset, offset + m.length));
      const tex =
        !table && !preferDisplay
          ? `\\displaystyle \\lim_{${boundTex}} ${bodyTex}`
          : `\\lim_{${boundTex}} ${bodyTex}`;
      return stash(formatMathDelimiter(tex, preferDisplay, table));
    }
  );

  // 10c. Convert natural-language summations: e.g. "∑ from k=1 to n of k²" or "∑ (k=1 to n) k²"
  text = text.replace(
    /∑\s*(?:from\s+|\(\s*)?([a-zA-Z]\s*=\s*[^\s)]+)\s+to\s+([^\s)]+)\s*(?:\)|of)?\s*([^\n.,;?]+)/gi,
    (m, lower: string, upper: string, body: string, offset: number) => {
      const table = isTableLine(text, offset);
      const tex = `\\sum_{${convertUnicodeFragmentToLatex(lower)}}^{${convertUnicodeFragmentToLatex(upper)}} ${convertUnicodeFragmentToLatex(body)}`;
      const preferDisplay =
        !table &&
        (isStandaloneLine(text, offset, offset + m.length) ||
          isImperativeQuestionPrompt(text, offset, offset + m.length));
      return stash(formatMathDelimiter(tex, preferDisplay, table));
    }
  );

  // 10d. Convert inline vector definitions like "a⃗ = 2î + ĵ - k̂" (stop cleanly before prose words like "and")
  text = text.replace(
    /([a-zA-Z]\u20D7)\s*=\s*((?:(?!\b(?:and|or|with|where|when|if|is|are|to|from|then|find|show|prove)\b)[^\n.,;?])+?(?:[ijk]\u0302|[îĵ]|k̂)(?:(?!\b(?:and|or|with|where|when|if|is|are|to|from|then|find|show|prove)\b)[^\n.,;?])*)/gi,
    (_, lhs: string, rhs: string) => {
      const trail = rhs.match(/\s+$/)?.[0] ?? '';
      return `${stash(`$${convertUnicodeFragmentToLatex(lhs)} = ${convertUnicodeFragmentToLatex(rhs.trim())}$`)}${trail}`;
    }
  );
  // Standalone Unicode vector tokens like "a⃗", "2î + ĵ - k̂"
  text = text.replace(/[a-zA-Z]\u20D7/g, (tok) => stash(`$${convertUnicodeFragmentToLatex(tok)}$`));
  text = text.replace(/(?:\d*\s*[ijk]\u0302|\d*\s*[îĵ]|\d*\s*k̂)(?:\s*[+\-]\s*\d*\s*(?:[ijk]\u0302|[îĵ]|k̂))+/g, (tok) =>
    stash(`$${convertUnicodeFragmentToLatex(tok)}$`)
  );

  // 11. Convert standalone Unicode square roots like √(x² + 1) or √2
  text = text.replace(/√\s*\(([^()\n]+)\)/g, (_, inner: string) =>
    stash(`$${convertUnicodeFragmentToLatex(`√(${inner})`)}$`)
  );
  text = text.replace(/√\s*([a-zA-Z0-9]+(?:[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱ]+)?)/g, (_, term: string) =>
    stash(`$${convertUnicodeFragmentToLatex(`√${term}`)}$`)
  );

  // 12. Convert clear derivative expressions like d/dx(sin x), dy/dx, d²y/dx², ∂f/∂x
  text = text.replace(/\bd\/d([a-zA-Z])\s*\(([^()\n]{1,60})\)/g, (_, v: string, inner: string) =>
    stash(`$\\frac{d}{d${v}}\\left(${convertUnicodeFragmentToLatex(inner)}\\right)$`)
  );
  text = text.replace(/\bd²([a-zA-Z])\/d([a-zA-Z])²(?![a-zA-Z0-9])/g, (_, y: string, x: string) =>
    stash(`$\\frac{d^2 ${y}}{d${x}^2}$`)
  );
  text = text.replace(/\bd([a-zA-Z])\/d([a-zA-Z])(?![a-zA-Z0-9])/g, (_, y: string, x: string) =>
    stash(`$\\frac{d${y}}{d${x}}$`)
  );
  text = text.replace(/∂([a-zA-Z])\/∂([a-zA-Z])(?![a-zA-Z0-9])/g, (_, f: string, x: string) =>
    stash(`$\\frac{\\partial ${f}}{\\partial ${x}}$`)
  );

  // 12b. Convert explicit function/variable equations with clear math cues:
  //      e.g. "y = sin⁻¹(2x / (1 + x²))" (keeps balanced parentheses intact)
  text = text.replace(
    /\b([a-zA-Z](?:\([a-zA-Z]\))?)\s*=\s*((?:arcsin|arccos|arctan|sin|cos|tan|cot|sec|csc|log|ln|e\^|√|\d)[a-zA-Z0-9_.\^⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱ]*(?:\((?:[^()\n]|\([^()\n]*\))*\))?(?:\s*[+\-*/^]\s*(?:\((?:[^()\n]|\([^()\n]*\))*\)|[^\s,;?]+))*)/g,
    (m, lhs: string, rhs: string) => {
      if (!/[⁻¹²³⁴⁵⁶⁷⁸⁹⁰√^/]/.test(rhs)) return m;
      const rhsClean = rhs.replace(/\.+$/, '');
      const trail = rhs.endsWith('.') ? '.' : '';
      return `${stash(`$${lhs} = ${convertUnicodeFragmentToLatex(rhsClean)}$`)}${trail}`;
    }
  );

  // 12c. Convert remaining single variable/expression tokens with Unicode superscripts like A², x³
  text = text.replace(/\b([a-zA-Z])([⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿⁱ]+)/g, (_, base: string, sup: string) =>
    stash(`$${convertUnicodeFragmentToLatex(`${base}${sup}`)}$`)
  );

  // 13. Restore placeholders iteratively (nested stash safe)
  for (let pass = 0; pass < 3; pass++) {
    const next = text.replace(/\uE000MATHTOK(\d+)\uE001/g, (_, idx: string) => store[Number(idx)] ?? '');
    if (next === text) break;
    text = next;
  }

  // Collapse excessive blank lines generated around display equations and keep punctuation tidy
  text = text.replace(/(\$\$)\s*\n+([.,;])(?=\s|$)/g, '$1');
  text = text.replace(/\n{3,}/g, '\n\n');

  return text;
}
