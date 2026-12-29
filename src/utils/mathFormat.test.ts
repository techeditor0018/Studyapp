import test from 'node:test';
import assert from 'node:assert/strict';
import {
  convertChemToLatex,
  convertUnicodeFragmentToLatex,
  normalizeMathMarkdown,
} from './mathFormat';

test('exact regression example: mid-sentence definite integral stays inline with \\displaystyle', () => {
  const input =
    'What is the value of the definite integral ∫ from -π/4 to π/4 of (x³ + x·cos(x) + tan⁵(x) + 2) dx?';
  const out = normalizeMathMarkdown(input);
  assert.match(out, /\$\\displaystyle \\int_\{-\\frac\{\\pi\}\{4\}\}\^\{\\frac\{\\pi\}\{4\}\}/);
  assert.match(out, /x\^\{3\}/);
  assert.match(out, /\\cos\(x\)/);
  assert.match(out, /\\tan\^\{5\}\(x\)/);
  assert.match(out, /\\,dx\$\?$/);
  assert.doesNotMatch(out, /∫ from/);
});

test('standalone natural-language definite integral formats as centered display math', () => {
  const input = '∫ from -π/4 to π/4 of (x³ + x·cos(x) + tan⁵(x) + 2) dx';
  const out = normalizeMathMarkdown(input);
  assert.match(out, /\$\$\n\\int_\{-\\frac\{\\pi\}\{4\}\}\^\{\\frac\{\\pi\}\{4\}\}/);
});

test('bare bracketed LaTeX example converts cleanly to display math', () => {
  const input = '[\\int_{-\\pi/4}^{\\pi/4}(x^3+x\\cos x+\\tan^5x+2),dx]';
  const out = normalizeMathMarkdown(input);
  assert.match(out, /\$\$\n\\int_\{-\\pi\/4\}\^\{\\pi\/4\}\(x\^3\+x\\cos x\+\\tan\^5x\+2\)\\,dx\n\$\$/);
});

test('standard LaTeX \\[...\\] and \\(...\\) convert cleanly to $$...$$ and $...$', () => {
  const input = 'Given \\(E = mc^2\\), derive:\\[\\int_0^\\pi \\sin x\\,dx = 2\\]';
  const out = normalizeMathMarkdown(input);
  assert.match(out, /\$E = mc\^2\$/);
  assert.match(out, /\$\$\n\\int_0\^\\pi \\sin x\\,dx = 2\n\$\$/);
});

test('matrices and determinants keep the full equation line inside ONE display block', () => {
  const det = 'Find the determinant:\n\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix} = ad - bc';
  const detOut = normalizeMathMarkdown(det);
  assert.equal(
    detOut,
    'Find the determinant:\n\n$$\n\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix} = ad - bc\n$$\n\n'
  );

  const mat =
    '\\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix} \\begin{bmatrix} x \\\\ y \\end{bmatrix} = \\begin{bmatrix} 5 \\\\ 11 \\end{bmatrix}';
  const matOut = normalizeMathMarkdown(mat);
  assert.equal(
    matOut.trim(),
    '$$\n\\begin{bmatrix} 1 & 2 \\\\ 3 & 4 \\end{bmatrix} \\begin{bmatrix} x \\\\ y \\end{bmatrix} = \\begin{bmatrix} 5 \\\\ 11 \\end{bmatrix}\n$$'
  );
  assert.equal((matOut.match(/\$\$/g) ?? []).length, 2);
});

test('indefinite integrals, square roots, and derivatives convert cleanly', () => {
  assert.match(normalizeMathMarkdown('Evaluate ∫ (x³ + 2x) dx'), /\\int \(x\^\{3\} \+ 2x\)\\,dx/);
  assert.match(normalizeMathMarkdown('Find √(x² + 1) and √2'), /\$\\sqrt\{x\^\{2\} \+ 1\}\$/);
  assert.match(normalizeMathMarkdown('Compute d/dx(sin x)'), /\\frac\{d\}\{dx\}/);
  assert.match(normalizeMathMarkdown('Solve d²y/dx² + y = 0'), /\\frac\{d\^2 y\}\{dx\^2\}/);
});

test('chemistry \\ce{...} compiles to native KaTeX syntax without raw \\ce macros', () => {
  assert.equal(
    convertChemToLatex('CH3Br + OH- -> CH3OH + Br-'),
    '\\mathrm{CH_3Br} + \\mathrm{OH}^{-} \\rightarrow \\mathrm{CH_3OH} + \\mathrm{Br}^{-}'
  );
  assert.equal(
    convertChemToLatex('2H2(g) + O2(g) -> 2H2O(l)'),
    '2\\mathrm{H_2}\\,\\text{(g)} + \\mathrm{O_2}\\,\\text{(g)} \\rightarrow 2\\mathrm{H_2O}\\,\\text{(l)}'
  );
  assert.equal(
    convertChemToLatex('N2(g) + 3H2(g) <=> 2NH3(g)'),
    '\\mathrm{N_2}\\,\\text{(g)} + 3\\mathrm{H_2}\\,\\text{(g)} \\rightleftharpoons 2\\mathrm{NH_3}\\,\\text{(g)}'
  );
  assert.equal(
    convertChemToLatex('Fe^{3+} + 3OH- -> Fe(OH)3(s)'),
    '\\mathrm{Fe}^{3+} + 3\\mathrm{OH}^{-} \\rightarrow \\mathrm{Fe(OH)_3}\\,\\text{(s)}'
  );
  assert.equal(
    convertChemToLatex('A ->[heat] B'),
    '\\mathrm{A} \\xrightarrow{\\text{heat}} \\mathrm{B}'
  );

  const inline = 'Reaction: $\\ce{CH3Br + OH- -> CH3OH + Br-}$';
  const inlineOut = normalizeMathMarkdown(inline);
  assert.doesNotMatch(inlineOut, /\\ce\{/);
  assert.equal(
    inlineOut,
    'Reaction: $\\mathrm{CH_3Br} + \\mathrm{OH}^{-} \\rightarrow \\mathrm{CH_3OH} + \\mathrm{Br}^{-}$'
  );

  const bare = 'Balanced: \\ce{2H2 + O2 -> 2H2O}';
  const bareOut = normalizeMathMarkdown(bare);
  assert.equal(bareOut, 'Balanced: $2\\mathrm{H_2} + \\mathrm{O_2} \\rightarrow 2\\mathrm{H_2O}$');
});

test('preserves code blocks, links, currency, and ordinary prose', () => {
  const code = 'Run `int(x)` and:\n```python\narr = [1, 2, 3]\n```';
  assert.equal(normalizeMathMarkdown(code), code);

  const link = 'See [NCERT Notes](https://ncert.nic.in) and note (2 marks) costs $5 and $10.';
  assert.equal(normalizeMathMarkdown(link), link);
});

test('keeps Markdown table rows intact by using inline math inside tables', () => {
  const table =
    '| Formula | Value |\n| --- | --- |\n| \\(x^2\\) | \\[\\frac{1}{2}\\] |\n| Chem | $\\ce{CH3Br + OH- -> CH3OH + Br-}$ |';
  const out = normalizeMathMarkdown(table);
  assert.equal(
    out,
    '| Formula | Value |\n| --- | --- |\n| $x^2$ | $\\frac{1}{2}$ |\n| Chem | $\\mathrm{CH_3Br} + \\mathrm{OH}^{-} \\rightarrow \\mathrm{CH_3OH} + \\mathrm{Br}^{-}$ |'
  );
});

test('convertUnicodeFragmentToLatex preserves Greek symbols, operators, and trig functions', () => {
  assert.equal(convertUnicodeFragmentToLatex('sin²θ + cos²θ = 1'), '\\sin^{2}\\theta + \\cos^{2}\\theta = 1');
  assert.equal(convertUnicodeFragmentToLatex('a ≤ b ≥ c'), 'a \\le b \\ge c');
});

test('user exact example: Evaluate integral with nested fraction promotes to display math cleanly', () => {
  const input = 'Evaluate ∫ e^x ((x - 1) / (x + 1)³) dx.';
  const out = normalizeMathMarkdown(input);
  assert.match(out, /^Evaluate\s+\n\n\$\$\n\\int e\^x \\left\(\\frac\{x - 1\}\{\(x \+ 1\)\^\{3\}\}\\right\)\\,dx\n\$\$/);
  assert.doesNotMatch(out, /∫/);
  assert.doesNotMatch(out, /\n\./);
});

test('Class 12 math forms: complex fractions, limits, summations, inverse trig, and vectors', () => {
  const defFrac = normalizeMathMarkdown('Evaluate ∫ from 0 to π/2 of (√(sin x) / (√(sin x) + √(cos x))) dx.');
  assert.match(defFrac, /\\int_\{0\}\^\{\\frac\{\\pi\}\{2\}\}/);
  assert.match(defFrac, /\\frac\{\\sqrt\{\\sin x\}\}\{\\sqrt\{\\sin x\} \+ \\sqrt\{\\cos x\}\}/);

  const invTrig = normalizeMathMarkdown('Find dy/dx if y = sin⁻¹(2x / (1 + x²)).');
  assert.match(invTrig, /\$\\frac\{dy\}\{dx\}\$/);
  assert.match(invTrig, /\$y = \\sin\^\{-1\}\\left\(\\frac\{2x\}\{1 \+ x\^\{2\}\}\\right\)\$/);

  const vec = normalizeMathMarkdown('Find the angle between vectors a⃗ = 2î + ĵ - k̂ and b⃗ = î - ĵ + 2k̂.');
  assert.equal(
    vec,
    'Find the angle between vectors $\\vec{a} = 2\\hat{i} + \\hat{j} - \\hat{k}$ and $\\vec{b} = \\hat{i} - \\hat{j} + 2\\hat{k}$.'
  );

  const lim = normalizeMathMarkdown('Find lim x→0 (sin 3x / x).');
  assert.match(lim, /\\lim_\{x\\rightarrow 0\} \\left\(\\frac\{\\sin 3x\}\{x\}\\right\)/);

  const sum = normalizeMathMarkdown('Evaluate ∑ from k=1 to n of k².');
  assert.match(sum, /\$\$\n\\sum_\{k=1\}\^\{n\} k\^\{2\}\n\$\$/);
});
