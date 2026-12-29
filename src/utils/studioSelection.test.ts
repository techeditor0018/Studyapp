import test from 'node:test';
import assert from 'node:assert/strict';
import { getClass12ChaptersForSubject } from '../data/class12Chapters';
import { buildTopicKey, getTopicsForChapter } from '../data/class12Topics';
import { createInitialChapterSelection, toggleAllChapters, toggleSingleChapter } from './chapterSelection';
import {
  createInitialTopicSelection,
  FIXED_STUDIO_CLASS,
  FIXED_STUDIO_DIFFICULTY,
  FIXED_STUDIO_EXAM_FOCUS,
  FIXED_STUDIO_LANGUAGE,
  getStudioLengthLabel,
  pruneTopicsForGroups,
  resolveStudioScope,
  STUDIO_LENGTH_OPTIONS,
  toggleAllTopics,
  toggleSingleTopic,
} from './studioSelection';

test('Study Studio fixed defaults match Class 12 English CBSE Board requirements', () => {
  assert.equal(FIXED_STUDIO_CLASS, '12');
  assert.equal(FIXED_STUDIO_LANGUAGE, 'English');
  assert.equal(FIXED_STUDIO_EXAM_FOCUS, 'CBSE Board');
  assert.equal(FIXED_STUDIO_DIFFICULTY, 'board');
  assert.deepEqual(
    STUDIO_LENGTH_OPTIONS.map((o) => o.label),
    ['Quick Revision', 'Standard Notes', 'Detailed Notes']
  );
  assert.equal(getStudioLengthLabel('concise'), 'Quick Revision');
  assert.equal(getStudioLengthLabel('standard'), 'Standard Notes');
  assert.equal(getStudioLengthLabel('comprehensive'), 'Detailed Notes');
});

test('Every Class 12 Physics, Chemistry, and Mathematics chapter has accurate topic lists', () => {
  for (const subject of ['Physics', 'Chemistry', 'Mathematics']) {
    const chapters = getClass12ChaptersForSubject(subject);
    assert.ok(chapters.length >= 10, `${subject} should have chapters`);
    for (const ch of chapters) {
      const topics = getTopicsForChapter(ch.id);
      assert.ok(topics.length >= 3, `${subject} chapter ${ch.title} missing topics`);
    }
  }
});

test('resolveStudioScope handles All Chapters and specific multi-chapter + topic selection cleanly', () => {
  const mathChapters = getClass12ChaptersForSubject('Mathematics');

  // Default All Chapters
  const fullScope = resolveStudioScope(
    'Mathematics',
    createInitialChapterSelection(),
    createInitialTopicSelection()
  );
  assert.equal(fullScope.allChapters, true);
  assert.equal(fullScope.chapterCount, 13);
  assert.equal(fullScope.allTopics, true);
  assert.equal(fullScope.canGenerate, true);

  // Specific chapter (Integrals) with specific topic
  let chState = toggleAllChapters(createInitialChapterSelection());
  chState = toggleSingleChapter(chState, 'math-7', mathChapters); // Integrals
  chState = toggleSingleChapter(chState, 'math-3', mathChapters); // Matrices

  let topicState = toggleAllTopics(createInitialTopicSelection());
  let scope = resolveStudioScope('Mathematics', chState, topicState);
  assert.equal(scope.chapterCount, 2);
  assert.equal(scope.allTopics, false);
  assert.equal(scope.canGenerate, false);

  // Cross-chapter invalid topic key (from Physics) is rejected
  topicState = toggleSingleTopic(topicState, buildTopicKey('phy-1', "Coulomb's Law and Superposition Principle"), scope.validTopicKeys);
  assert.equal(topicState.selectedTopicKeys.length, 0);

  // Valid topic keys from selected chapters accepted
  const integralsTopicKey = buildTopicKey('math-7', 'Integration by Parts');
  const matricesTopicKey = buildTopicKey('math-3', 'Invertible Matrices and Uniqueness of Inverse');
  topicState = toggleSingleTopic(topicState, integralsTopicKey, scope.validTopicKeys);
  topicState = toggleSingleTopic(topicState, matricesTopicKey, scope.validTopicKeys);

  scope = resolveStudioScope('Mathematics', chState, topicState);
  assert.equal(scope.canGenerate, true);
  assert.equal(scope.topicCount, 2);
  assert.ok(scope.selectedTopics.some((t) => t.includes('Integration by Parts')));

  // Unchecking Matrices prunes its selected topic automatically
  chState = toggleSingleChapter(chState, 'math-3', mathChapters);
  const prunedScope = resolveStudioScope('Mathematics', chState, topicState);
  const prunedTopics = pruneTopicsForGroups(topicState, prunedScope.topicGroups);
  assert.deepEqual(prunedTopics.selectedTopicKeys, [integralsTopicKey]);
});
