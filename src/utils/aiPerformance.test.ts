import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCompactSystemInstruction,
  buildPublicConceptCacheKey,
  compressConversationHistory,
  selectGeminiThinkingLevel,
  stripStreamingTags,
  stabilizeStreamingMarkdown,
} from './aiPerformance.ts';

test('selectGeminiThinkingLevel picks low/minimal safely per model capabilities', () => {
  assert.equal(
    selectGeminiThinkingLevel({
      model: 'gemini-helium',
      questionType: 'doubt',
      promptLength: 32,
      hasAttachments: false,
      hasHistory: false,
    }),
    'minimal'
  );

  assert.equal(
    selectGeminiThinkingLevel({
      model: 'gemini-helium',
      questionType: 'numerical',
      promptLength: 140,
      hasAttachments: false,
      hasHistory: false,
    }),
    'low'
  );

  // gemini-4-* does NOT support minimal
  assert.equal(
    selectGeminiThinkingLevel({
      model: 'gemini-4-neon',
      questionType: 'doubt',
      promptLength: 30,
      hasAttachments: false,
      hasHistory: false,
    }),
    'low'
  );

  assert.equal(
    selectGeminiThinkingLevel({
      model: 'gemini-4-carbon',
      questionType: 'derivation',
      promptLength: 120,
      hasAttachments: true,
      hasHistory: true,
    }),
    'medium'
  );

  assert.equal(
    selectGeminiThinkingLevel({
      model: 'gpt-4o-mini',
      questionType: 'doubt',
      promptLength: 40,
      hasAttachments: false,
      hasHistory: false,
    }),
    undefined
  );
});

test('compressConversationHistory trims old long messages while preserving latest turns', () => {
  const longText = 'A'.repeat(2500);
  const history = Array.from({ length: 12 }, (_, i) => ({
    role: (i % 2 === 0 ? 'user' : 'assistant') as 'user' | 'assistant',
    content: longText,
  }));

  const compressed = compressConversationHistory(history, 8, 1200);
  assert.equal(compressed.length, 8);
  assert.ok(compressed[0].content.length < 1300);
  assert.ok(compressed[0].content.includes('[trimmed for speed]'));
  assert.ok(compressed[7].content.length > compressed[0].content.length);
});

test('buildCompactSystemInstruction tailors rules to detected question type and stays concise', () => {
  const sysNum = buildCompactSystemInstruction({
    studentClass: '12',
    hintSubject: 'Physics',
    manualSubject: false,
    questionType: 'numerical',
  });
  assert.ok(sysNum.includes('Given'));
  assert.ok(sysNum.includes('SI units'));
  assert.ok(sysNum.includes('[[SUBJECT: <SubjectName>]]'));
  assert.ok(sysNum.length < 1100);

  const sysAuto = buildCompactSystemInstruction({
    studentClass: '12',
    questionType: null,
  });
  assert.ok(sysAuto.includes('Auto-detect subject'));
  assert.ok(!sysAuto.includes('Likely subject:'));
});

test('stripStreamingTags hides both complete and partial metadata tags mid-stream', () => {
  assert.equal(
    stripStreamingTags('Ohm law states V = IR.\n[[SUBJECT: Physics]]\n[[MODE: doubt]]'),
    'Ohm law states V = IR.'
  );
  assert.equal(
    stripStreamingTags('Ohm law states V = IR.\n[[SUB'),
    'Ohm law states V = IR.'
  );
  assert.equal(
    stripStreamingTags('Ohm law states V = IR.\n[[SUBJECT: Chem'),
    'Ohm law states V = IR.'
  );
  assert.equal(
    stripStreamingTags('Array elements are [1, 2, 3].'),
    'Array elements are [1, 2, 3].'
  );
});

test('stabilizeStreamingMarkdown closes dangling code and display math fences', () => {
  assert.equal(stabilizeStreamingMarkdown('$$\n\\int x\\,dx'), '$$\n\\int x\\,dx\n$$');
  assert.equal(stabilizeStreamingMarkdown('```python\nprint(1)'), '```python\nprint(1)\n```');
  assert.equal(stabilizeStreamingMarkdown('$$x^2$$'), '$$x^2$$');
});

test('buildPublicConceptCacheKey strictly refuses private, stateful, attachment, or custom-provider requests', () => {
  assert.equal(
    buildPublicConceptCacheKey({
      prompt: 'What is Ohm law?',
      historyCount: 2,
      attachmentCount: 0,
    }),
    null
  );
  assert.equal(
    buildPublicConceptCacheKey({
      prompt: 'Explain this circuit',
      historyCount: 0,
      attachmentCount: 1,
    }),
    null
  );
  assert.equal(
    buildPublicConceptCacheKey({
      prompt: 'What is Faraday law?',
      historyCount: 0,
      attachmentCount: 0,
      memorySummary: 'Weak in electrostatics',
    }),
    null
  );
  assert.equal(
    buildPublicConceptCacheKey({
      prompt: 'Check my derivation for Gauss law',
      historyCount: 0,
      attachmentCount: 0,
    }),
    null
  );
  assert.equal(
    buildPublicConceptCacheKey({
      prompt: 'What is Gauss law?',
      historyCount: 0,
      attachmentCount: 0,
      providerId: 'prov_custom123',
    }),
    null
  );

  const key1 = buildPublicConceptCacheKey({
    prompt: '  What is   Gauss law? ',
    historyCount: 0,
    attachmentCount: 0,
    studentClass: '12',
    subject: 'Physics',
    providerId: 'builtin-inferway',
  });
  const key2 = buildPublicConceptCacheKey({
    prompt: 'what is gauss law?',
    historyCount: 0,
    attachmentCount: 0,
    studentClass: '12',
    subject: 'Physics',
    providerId: 'builtin-inferway',
  });
  assert.ok(key1 && key1 === key2);
});
