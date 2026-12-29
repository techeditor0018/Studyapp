import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDifficultyPromptBlock,
  decodeTestTypeAndDifficulty,
  DEFAULT_TEST_DIFFICULTY,
  encodeTestTypeWithDifficulty,
  getDifficultyBadgeClasses,
  getTestDifficultyMeta,
  isStudioTestKind,
  normalizeTestDifficulty,
  sanitizeQuizQuestions,
  TEST_DIFFICULTY_OPTIONS,
} from './testDifficulty.ts';

test('Exposes exactly four ordered difficulty levels from Low to Very High', () => {
  assert.deepEqual(
    TEST_DIFFICULTY_OPTIONS.map((o) => o.value),
    ['low', 'medium', 'high', 'very_high']
  );
  assert.deepEqual(
    TEST_DIFFICULTY_OPTIONS.map((o) => o.label),
    ['Low', 'Medium', 'High', 'Very High']
  );
  assert.deepEqual(
    TEST_DIFFICULTY_OPTIONS.map((o) => o.subtitle),
    [
      'Basic Level',
      'Standard CBSE Level',
      'Challenging Level',
      'Expert Challenge Level',
    ]
  );
  assert.deepEqual(
    TEST_DIFFICULTY_OPTIONS.map((o) => o.levelBars),
    [1, 2, 3, 4]
  );
  assert.equal(DEFAULT_TEST_DIFFICULTY, 'medium');
});

test('Normalizes current and legacy difficulty labels safely', () => {
  assert.equal(normalizeTestDifficulty('low'), 'low');
  assert.equal(normalizeTestDifficulty('foundation'), 'low');
  assert.equal(normalizeTestDifficulty('medium'), 'medium');
  assert.equal(normalizeTestDifficulty('board'), 'medium');
  assert.equal(normalizeTestDifficulty('high'), 'high');
  assert.equal(normalizeTestDifficulty('advanced'), 'high');
  assert.equal(normalizeTestDifficulty('very_high'), 'very_high');
  assert.equal(normalizeTestDifficulty('Very High'), 'very_high');
  assert.equal(normalizeTestDifficulty('expert'), 'very_high');
  assert.equal(normalizeTestDifficulty(undefined), 'medium');
  assert.equal(normalizeTestDifficulty('unknown_value'), 'medium');
});

test('Each difficulty level produces a distinct prompt rubric with CBSE syllabus bounds', () => {
  const blocks = TEST_DIFFICULTY_OPTIONS.map((opt) =>
    buildDifficultyPromptBlock(opt.value, 'Physics', '12')
  );
  const unique = new Set(blocks);
  assert.equal(unique.size, 4, 'All 4 prompt rubrics must be meaningfully distinct');

  assert.match(blocks[0], /LOW — BASIC LEVEL/);
  assert.match(blocks[0], /one-step|1 simple step/i);

  assert.match(blocks[1], /MEDIUM — STANDARD CBSE LEVEL/);
  assert.match(blocks[1], /2-step/i);

  assert.match(blocks[2], /HIGH — CHALLENGING LEVEL/);
  assert.match(blocks[2], /3–4 logical steps/i);
  assert.match(blocks[2], /NO deleted topics/i);

  assert.match(blocks[3], /VERY HIGH — EXPERT CHALLENGE LEVEL/);
  assert.match(blocks[3], /4\+ careful steps/i);
  assert.match(blocks[3], /DO NOT introduce JEE Advanced-only/i);
});

test('Thinking level scales appropriately with question difficulty while avoiding timeouts', () => {
  assert.equal(getTestDifficultyMeta('low').thinkingLevel, 'low');
  assert.equal(getTestDifficultyMeta('medium').thinkingLevel, 'low');
  assert.equal(getTestDifficultyMeta('high').thinkingLevel, 'medium');
  assert.equal(getTestDifficultyMeta('very_high').thinkingLevel, 'medium');
});

test('sanitizeQuizQuestions removes empty trailing options and clamps indices safely', () => {
  const cleaned = sanitizeQuizQuestions([
    {
      id: 'q1',
      question: 'Evaluate \\( \\int 2x\\,dx \\)',
      topic: 'Integrals',
      options: ['x^2 + C', '2x^2 + C', 'x + C', '2 + C', ''],
      correctIndex: 0,
      marks: 2,
      explanation: 'Power rule.',
    },
    {
      id: 'bad',
      question: '   ',
      topic: 'Integrals',
      options: ['A', 'B', 'C', 'D'],
      correctIndex: 0,
      marks: 1,
      explanation: '',
    },
    {
      id: 'q2',
      question: 'Valid clamped question',
      topic: 'Integrals',
      options: ['A', 'B', 'C', 'D', 'extra'],
      correctIndex: 9,
      marks: 0,
      explanation: 'Test clamp.',
    },
  ]);

  assert.equal(cleaned.length, 2);
  assert.deepEqual(cleaned[0].options, ['x^2 + C', '2x^2 + C', 'x + C', '2 + C']);
  assert.equal(cleaned[0].marks, 2);
  assert.equal(cleaned[1].options.length, 4);
  assert.equal(cleaned[1].correctIndex, 3);
  assert.equal(cleaned[1].marks, 1);
});

test('Encodes and decodes testType + difficulty within Firestore 60-char rule', () => {
  const encoded = encodeTestTypeWithDifficulty('case_based', 'very_high');
  assert.ok(encoded.length <= 60);
  assert.deepEqual(decodeTestTypeAndDifficulty(encoded), {
    testType: 'case_based',
    difficulty: 'very_high',
  });
  assert.deepEqual(decodeTestTypeAndDifficulty('mcq'), {
    testType: 'mcq',
  });
});

test('Study Studio test kinds exclude non-test material types', () => {
  assert.equal(isStudioTestKind('mcq_bank'), true);
  assert.equal(isStudioTestKind('practice_test'), true);
  assert.equal(isStudioTestKind('mock_exam'), true);
  assert.equal(isStudioTestKind('short_notes'), false);
  assert.equal(isStudioTestKind('detailed_notes'), false);
  assert.equal(isStudioTestKind('formula_sheet'), false);
  assert.equal(isStudioTestKind('flashcards'), false);
});

test('Difficulty badge classes avoid blue hues', () => {
  for (const opt of TEST_DIFFICULTY_OPTIONS) {
    const cls = getDifficultyBadgeClasses(opt.value);
    assert.ok(!/blue-|sky-|indigo-|cyan-/.test(cls), `Unexpected blue class in ${opt.value}: ${cls}`);
  }
});
