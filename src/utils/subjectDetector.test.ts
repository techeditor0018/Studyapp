import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectQuestionTypeFromText,
  detectSubjectFromText,
  extractResponseTags,
  extractSubjectTagFromResponse,
  formatContextualLoadingMessage,
  getLoadingMessageForSubject,
  resolveActiveProviderId,
} from './subjectDetector';
import type { AiProviderPublic } from '../types';

test('detects Chemistry questions accurately without defaulting to Physics', () => {
  assert.equal(detectSubjectFromText('Balance this reaction: CH3Br + OH- -> CH3OH + Br- and explain SN2 mechanism.'), 'Chemistry');
  assert.equal(detectSubjectFromText('Calculate the molarity of 4g NaOH dissolved in 250 mL solution.'), 'Chemistry');
  assert.equal(detectSubjectFromText('Explain Raoult law for volatile liquid solutions.'), 'Chemistry');
  assert.equal(detectSubjectFromText('Find the pH of a 0.01 M HCl solution.'), 'Chemistry');
});

test('detects Physics numericals and derivations accurately', () => {
  assert.equal(detectSubjectFromText('Derive Gauss law expression for an infinite line charge.'), 'Physics');
  assert.equal(detectSubjectFromText('A 10 µF capacitor is connected across a 220V battery. Find energy stored.'), 'Physics');
  assert.equal(detectSubjectFromText('Calculate the equivalent resistance of this circuit.'), 'Physics');
});

test('detects Mathematics questions accurately', () => {
  assert.equal(detectSubjectFromText('Evaluate ∫ x·e^(x²) dx using substitution.'), 'Mathematics');
  assert.equal(detectSubjectFromText('Find the maximum value of this function.'), 'Mathematics');
  assert.equal(detectSubjectFromText('Find the inverse of a 3x3 matrix using determinant and adjoint.'), 'Mathematics');
  assert.equal(detectSubjectFromText('Prove the trigonometric identity sin^2(x) + cos^2(x) = 1.'), 'Mathematics');
});

test('detects Question Type (doubt, numerical, derivation) automatically', () => {
  assert.equal(detectQuestionTypeFromText('What is the difference between SN1 and SN2 reactions?'), 'doubt');
  assert.equal(detectQuestionTypeFromText('Calculate the equivalent resistance of this circuit.'), 'numerical');
  assert.equal(detectQuestionTypeFromText("Derive the lens maker's formula."), 'derivation');
  assert.equal(detectQuestionTypeFromText('Find the maximum value of this function.'), 'numerical');
  assert.equal(detectQuestionTypeFromText('Please analyze this uploaded image', { hasAttachments: true }), null);
  assert.equal(
    detectQuestionTypeFromText('Explain step 2 again', { hasHistory: true, previousQuestionType: 'derivation' }),
    'derivation'
  );
});

test('detects Biology, English, and Computer Science questions accurately', () => {
  assert.equal(detectSubjectFromText('Explain mitosis and meiosis differences with chromosome numbers.'), 'Biology');
  assert.equal(detectSubjectFromText('Identify the literary device and rhyme scheme in this stanza of the poem.'), 'English');
  assert.equal(detectSubjectFromText('Write a SQL query using primary key and explain binary search in Python.'), 'Computer Science');
});

test('handles mixed, unknown, attachment-only, and follow-up contexts cleanly', () => {
  assert.equal(
    detectSubjectFromText('How does photon energy in photoelectric effect compare with activation energy in an SN2 reaction?'),
    'Mixed'
  );
  assert.equal(detectSubjectFromText('Hello, can you help me study?'), 'Unknown');
  assert.equal(
    detectSubjectFromText('Please solve this attached image', {
      hasAttachments: true,
      previousSubject: 'Physics',
      hasHistory: true,
    }),
    'Unknown'
  );
  assert.equal(
    detectSubjectFromText('Explain step 2 again please', {
      previousSubject: 'Chemistry',
      hasHistory: true,
    }),
    'Chemistry'
  );
  assert.equal(
    detectSubjectFromText('Aldehyde vs ketone using Tollens reagent', {
      previousSubject: 'Physics',
      hasHistory: true,
    }),
    'Chemistry'
  );
});

test('contextual loading messages reflect subject and question type and never default to Physics', () => {
  assert.equal(getLoadingMessageForSubject(null), 'Thinking…');
  assert.equal(getLoadingMessageForSubject('Unknown'), 'Thinking through your question…');
  assert.equal(getLoadingMessageForSubject('Chemistry'), 'Working on your Chemistry question…');
  assert.equal(formatContextualLoadingMessage({ subject: null, questionType: null }), 'Thinking…');
  assert.equal(
    formatContextualLoadingMessage({ subject: 'Physics', questionType: 'derivation' }),
    'Working on your Physics derivation…'
  );
  assert.equal(
    formatContextualLoadingMessage({ subject: 'Physics', questionType: 'numerical' }),
    'Solving your Physics numerical…'
  );
  assert.equal(
    formatContextualLoadingMessage({ subject: 'Unknown', questionType: 'numerical' }),
    'Solving your numerical problem…'
  );
  assert.equal(
    formatContextualLoadingMessage({ subject: 'Unknown', questionType: 'derivation' }),
    'Working on your derivation…'
  );
  assert.equal(
    formatContextualLoadingMessage({ subject: 'Chemistry', questionType: 'doubt' }),
    'Working on your Chemistry question…'
  );
});

test('extractResponseTags strips both SUBJECT and MODE tags cleanly', () => {
  const parsed = extractResponseTags(
    "Here is the derivation.\n\n[[SUBJECT: Physics]]\n[[MODE: derivation]]"
  );
  assert.equal(parsed.cleanText, 'Here is the derivation.');
  assert.equal(parsed.detectedSubject, 'Physics');
  assert.equal(parsed.detectedQuestionType, 'derivation');

  const reversed = extractResponseTags(
    'SN1 vs SN2 comparison.\n[[MODE: doubt]]\n[[SUBJECT: Chemistry]]'
  );
  assert.equal(reversed.cleanText, 'SN1 vs SN2 comparison.');
  assert.equal(reversed.detectedSubject, 'Chemistry');
  assert.equal(reversed.detectedQuestionType, 'doubt');

  const single = extractSubjectTagFromResponse('Answer.\n[[SUBJECT: Mathematics]]');
  assert.equal(single.cleanText, 'Answer.');
  assert.equal(single.detectedSubject, 'Mathematics');
});

test('resolveActiveProviderId defaults to Gemini and honors custom provider selected in Settings', () => {
  const providers: AiProviderPublic[] = [
    {
      id: 'builtin-gemini',
      name: 'Google Gemini (Default)',
      kind: 'gemini',
      model: 'gemini-helium',
      keyPreview: 'Server Configured',
      enabled: true,
      builtIn: true,
      lastStatus: 'connected',
      updatedAt: '',
    },
    {
      id: 'prov_openai',
      name: 'My OpenAI',
      kind: 'openai',
      model: 'gpt-4o-mini',
      keyPreview: 'sk-...1234',
      enabled: true,
      builtIn: false,
      lastStatus: 'connected',
      updatedAt: '',
    },
  ];
  assert.equal(resolveActiveProviderId('builtin-gemini', providers), 'builtin-gemini');
  assert.equal(resolveActiveProviderId('builtin-inferway', providers), 'builtin-gemini');
  assert.equal(resolveActiveProviderId('', providers), 'builtin-gemini');
  assert.equal(resolveActiveProviderId('prov_openai', providers), 'prov_openai');
  assert.equal(resolveActiveProviderId('builtin-gemini', []), 'builtin-gemini');
});
