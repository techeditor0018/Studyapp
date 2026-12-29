import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CBSE_CLASS_12_ACADEMIC_SESSION,
  CLASS_12_SUBJECT_NAMES,
  getClass12ChaptersForSubject,
} from '../data/class12Chapters';
import {
  createInitialChapterSelection,
  getSelectedChapterCount,
  resolveChapterScope,
  toggleAllChapters,
  toggleSingleChapter,
} from './chapterSelection';

test('Class 12 catalog covers official Physics (14), Chemistry (10), and Mathematics (13) chapters separately', () => {
  assert.ok(CBSE_CLASS_12_ACADEMIC_SESSION.length > 0);
  assert.ok(CLASS_12_SUBJECT_NAMES.includes('Physics'));
  assert.ok(CLASS_12_SUBJECT_NAMES.includes('Chemistry'));
  assert.ok(CLASS_12_SUBJECT_NAMES.includes('Mathematics'));
  assert.ok(!CLASS_12_SUBJECT_NAMES.includes('Science'));

  const phy = getClass12ChaptersForSubject('Physics');
  const chem = getClass12ChaptersForSubject('Chemistry');
  const math = getClass12ChaptersForSubject('Mathematics');

  assert.equal(phy.length, 14);
  assert.equal(chem.length, 10);
  assert.equal(math.length, 13);

  // Confirm subject codes never mix
  assert.ok(phy.every((c) => c.subjectCode === '042'));
  assert.ok(chem.every((c) => c.subjectCode === '043'));
  assert.ok(math.every((c) => c.subjectCode === '041'));

  // Confirm zero overlapping chapter titles between PCM subjects
  const phyTitles = new Set(phy.map((c) => c.title.toLowerCase()));
  const chemTitles = new Set(chem.map((c) => c.title.toLowerCase()));
  const mathTitles = new Set(math.map((c) => c.title.toLowerCase()));
  for (const t of phyTitles) {
    assert.ok(!chemTitles.has(t), `Physics/Chemistry overlap: ${t}`);
    assert.ok(!mathTitles.has(t), `Physics/Maths overlap: ${t}`);
  }
  for (const t of chemTitles) {
    assert.ok(!mathTitles.has(t), `Chemistry/Maths overlap: ${t}`);
  }
});

test('Deleted Chemistry chapters are excluded from Class 12 catalog', () => {
  const chemTitles = getClass12ChaptersForSubject('Chemistry').map((c) => c.title.toLowerCase());
  const dropped = ['solid state', 'surface chemistry', 'polymers', 'chemistry in everyday life', 'general principles and processes of isolation of elements', 'the p-block elements'];
  for (const d of dropped) {
    assert.ok(!chemTitles.some((t) => t.includes(d)), `Dropped chapter found: ${d}`);
  }
});

test('All Chapters selects complete subject list and disables individual toggles until deselected', () => {
  const mathChapters = getClass12ChaptersForSubject('Mathematics');
  let state = createInitialChapterSelection();
  assert.equal(state.allChapters, true);

  let scope = resolveChapterScope('Mathematics', state);
  assert.equal(scope.allSelected, true);
  assert.equal(scope.count, 13);
  assert.equal(scope.chapters.length, 13);
  assert.equal(scope.label, 'All Chapters');

  // Individual toggle ignored while All Chapters is active
  state = toggleSingleChapter(state, mathChapters[0].id, mathChapters);
  assert.equal(state.allChapters, true);
  assert.equal(state.selectedChapterIds.length, 0);

  // Deselect All Chapters -> clears selection and allows individual chapter toggles
  state = toggleAllChapters(state);
  assert.equal(state.allChapters, false);
  assert.equal(getSelectedChapterCount(state, mathChapters), 0);

  state = toggleSingleChapter(state, mathChapters[2].id, mathChapters); // Matrices
  state = toggleSingleChapter(state, mathChapters[6].id, mathChapters); // Integrals
  scope = resolveChapterScope('Mathematics', state);
  assert.equal(scope.allSelected, false);
  assert.equal(scope.count, 2);
  assert.deepEqual(scope.chapters, ['Matrices', 'Integrals']);
});

test('Selecting a chapter from another subject is rejected and toggling back to All Chapters clears picks', () => {
  const phyChapters = getClass12ChaptersForSubject('Physics');
  const chemChapters = getClass12ChaptersForSubject('Chemistry');

  let state = toggleAllChapters(createInitialChapterSelection());
  state = toggleSingleChapter(state, chemChapters[0].id, phyChapters); // invalid cross-subject ID
  assert.equal(state.selectedChapterIds.length, 0);

  state = toggleSingleChapter(state, phyChapters[0].id, phyChapters);
  state = toggleSingleChapter(state, phyChapters[1].id, phyChapters);
  assert.equal(getSelectedChapterCount(state, phyChapters), 2);

  // Toggle All Chapters back ON -> resets individual array and covers all 14 Physics chapters
  state = toggleAllChapters(state);
  assert.equal(state.allChapters, true);
  assert.equal(state.selectedChapterIds.length, 0);
  const resolved = resolveChapterScope('Physics', state);
  assert.equal(resolved.count, 14);
  assert.equal(resolved.allSelected, true);
});
