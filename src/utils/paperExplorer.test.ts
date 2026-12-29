import test from 'node:test';
import assert from 'node:assert/strict';
import { CBSE_PAPERS_CATALOG } from '../data/cbsePapersCatalog';
import {
  ALL_SETS_VALUE,
  EXPLORER_SUBJECTS,
  MIN_SUPPORTED_SESSION,
  buildPaperHunterQuery,
  classifyPaperCategory,
  filterStructuredPapers,
  formatSessionLabel,
  getAvailableSessions,
  getAvailableSets,
  getCategoryCounts,
  isSupportedSession,
  resolveCascadingFilter,
  searchStructuredPapers,
} from './paperExplorer';

test('catalog contains only valid, unique, official CBSE URLs', () => {
  assert.ok(CBSE_PAPERS_CATALOG.length >= 150, 'expected substantial verified catalog');
  const seen = new Set<string>();
  for (const item of CBSE_PAPERS_CATALOG) {
    assert.ok(!seen.has(item.url), `duplicate URL found: ${item.url}`);
    seen.add(item.url);

    const parsed = new URL(item.url);
    assert.equal(parsed.protocol, 'https:');
    assert.ok(
      parsed.hostname === 'cbseacademic.nic.in' || parsed.hostname === 'www.cbse.gov.in',
      `unexpected host: ${parsed.hostname}`
    );
    assert.equal(item.isOfficial, true);
    assert.ok(item.sessionYear.length > 0);
    assert.ok(
      item.sessionYear >= MIN_SUPPORTED_SESSION,
      `session older than ${MIN_SUPPORTED_SESSION} found: ${item.sessionYear}`
    );
    assert.ok(item.setLabel.length > 0);
    assert.ok(item.format === 'pdf' || item.format === 'zip');
  }
});

test('sample papers and previous year papers are strictly separated by source and category', () => {
  for (const item of CBSE_PAPERS_CATALOG) {
    if (item.category === 'sample') {
      assert.ok(
        item.url.includes('cbseacademic.nic.in'),
        `sample paper should come from cbseacademic.nic.in: ${item.url}`
      );
      assert.notEqual(item.paperKind, 'PYQ');
    } else {
      assert.ok(
        item.url.includes('cbse.gov.in'),
        `previous year paper should come from cbse.gov.in: ${item.url}`
      );
      assert.notEqual(item.paperKind, 'SQP');
    }
  }
  assert.equal(classifyPaperCategory('Sample Question Paper 2025-26'), 'sample');
  assert.equal(classifyPaperCategory('SQP Marking Scheme'), 'sample');
  assert.equal(classifyPaperCategory('Board Exam 2024 PYQ'), 'previous_year');
  assert.equal(classifyPaperCategory('Supplementary Compartment 2025'), 'previous_year');
});

test('PCM subjects are prioritized alongside English Core and Computer Science', () => {
  assert.deepEqual(
    EXPLORER_SUBJECTS.slice(0, 3).map((s) => s.name),
    ['Physics', 'Chemistry', 'Mathematics']
  );
  assert.ok(EXPLORER_SUBJECTS.some((s) => s.name === 'English Core'));
  assert.ok(EXPLORER_SUBJECTS.some((s) => s.name === 'Computer Science'));
});

test('dynamic sessions and sets reflect only real verified papers for Physics, Chemistry, and Maths', () => {
  for (const subject of ['Physics', 'Chemistry', 'Mathematics']) {
    const sampleSessions = getAvailableSessions(CBSE_PAPERS_CATALOG, subject, 'sample');
    const pyqSessions = getAvailableSessions(CBSE_PAPERS_CATALOG, subject, 'previous_year');
    assert.ok(sampleSessions.length >= 5, `${subject} sample sessions should be populated`);
    assert.ok(pyqSessions.length >= 4, `${subject} PYQ sessions should be populated`);

    // Oldest session must be 2022-23; 2021-22 and older must never appear
    assert.equal(sampleSessions[sampleSessions.length - 1], '2022-23');
    assert.equal(pyqSessions[pyqSessions.length - 1], '2022-23');
    assert.ok(!sampleSessions.includes('2021-22'));
    assert.ok(!pyqSessions.includes('2021-22'));

    // Sessions must be sorted newest first
    assert.equal(sampleSessions[0], [...sampleSessions].sort().reverse()[0]);
    assert.equal(pyqSessions[0], [...pyqSessions].sort().reverse()[0]);

    // Every reported session must have at least one paper
    for (const session of sampleSessions) {
      const sets = getAvailableSets(CBSE_PAPERS_CATALOG, subject, 'sample', session);
      assert.ok(sets.length >= 1);
      const papers = filterStructuredPapers(CBSE_PAPERS_CATALOG, {
        subjectName: subject,
        category: 'sample',
        sessionYear: session,
        setLabel: ALL_SETS_VALUE,
      });
      assert.ok(papers.length >= 1);
    }

    // 2023-24 sample papers include Practice Paper Set 1 and Set 2
    const sets2324 = getAvailableSets(CBSE_PAPERS_CATALOG, subject, 'sample', '2023-24');
    assert.ok(sets2324.includes('Official SQP'));
    assert.ok(sets2324.includes('Practice Paper Set 1'));
    assert.ok(sets2324.includes('Practice Paper Set 2'));
  }

  // English Core & Computer Science also exclude 2021-22 and start at 2022-23
  for (const subject of ['English Core', 'Computer Science']) {
    for (const category of ['sample', 'previous_year'] as const) {
      const sessions = getAvailableSessions(CBSE_PAPERS_CATALOG, subject, category);
      assert.equal(sessions[sessions.length - 1], '2022-23');
      assert.ok(!sessions.includes('2021-22'));
    }
  }

  // 2021-22 and older sessions are rejected by helper even when passed manually
  assert.equal(isSupportedSession('2021-22'), false);
  assert.equal(isSupportedSession('2020-21'), false);
  assert.equal(isSupportedSession('2022-23'), true);
  assert.equal(isSupportedSession('2026-27'), true);
  assert.equal(searchStructuredPapers(CBSE_PAPERS_CATALOG, '2021-22').length, 0);

  // Computer Science 2024-25 PYQ uses direct single PDF for Main Exam
  const csSets = getAvailableSets(CBSE_PAPERS_CATALOG, 'Computer Science', 'previous_year', '2024-25');
  assert.ok(csSets.includes('Main Exam (Single Paper)'));
});

test('resolveCascadingFilter clears incompatible session and set when subject or type changes', () => {
  const initial = resolveCascadingFilter(CBSE_PAPERS_CATALOG, {
    subjectName: 'Physics',
    category: 'sample',
    sessionYear: '2023-24',
    setLabel: 'Practice Paper Set 2',
  });
  assert.equal(initial.sessionYear, '2023-24');
  assert.equal(initial.setLabel, 'Practice Paper Set 2');

  // Switch to Previous Year — Practice Paper Set 2 does not exist there
  const switchedToPyq = resolveCascadingFilter(
    CBSE_PAPERS_CATALOG,
    { category: 'previous_year' },
    initial
  );
  assert.equal(switchedToPyq.category, 'previous_year');
  assert.equal(switchedToPyq.setLabel, ALL_SETS_VALUE);

  // Switch to Computer Science in 2023-24 sample — Practice Paper Set 2 does not exist for CS
  const switchedToCs = resolveCascadingFilter(
    CBSE_PAPERS_CATALOG,
    { subjectName: 'Computer Science' },
    initial
  );
  assert.equal(switchedToCs.subjectName, 'Computer Science');
  assert.notEqual(switchedToCs.setLabel, 'Practice Paper Set 2');
});

test('searchStructuredPapers handles aliases, codes, sessions, and non-matching queries', () => {
  const phys042 = searchStructuredPapers(CBSE_PAPERS_CATALOG, '042 sqp 2025-26');
  assert.ok(phys042.length >= 1);
  assert.ok(phys042.every((p) => p.subjectName === 'Physics' && p.sessionYear === '2025-26'));

  const mathsPyq = searchStructuredPapers(CBSE_PAPERS_CATALOG, 'maths pyq 2024');
  assert.ok(mathsPyq.length >= 1);
  assert.ok(mathsPyq.every((p) => p.subjectName === 'Mathematics' && p.category === 'previous_year'));

  const chemMs = searchStructuredPapers(CBSE_PAPERS_CATALOG, 'chem marking scheme 2025-26');
  assert.ok(chemMs.length >= 1);
  assert.ok(chemMs.every((p) => p.subjectName === 'Chemistry' && p.paperKind === 'Marking Scheme'));

  const cs = searchStructuredPapers(CBSE_PAPERS_CATALOG, 'cs 2024-25');
  assert.ok(cs.length >= 1);
  assert.ok(cs.every((p) => p.subjectName === 'Computer Science'));

  assert.equal(searchStructuredPapers(CBSE_PAPERS_CATALOG, 'nonexistentxyz999').length, 0);
  assert.equal(searchStructuredPapers(CBSE_PAPERS_CATALOG, '').length, 0);
});

test('helpers format session labels, category counts, and live Paper Hunter query', () => {
  assert.equal(formatSessionLabel('2025-26'), '2025–26');
  const counts = getCategoryCounts(CBSE_PAPERS_CATALOG, 'Physics');
  assert.ok(counts.sample > 0);
  assert.ok(counts.previous_year > 0);

  const q = buildPaperHunterQuery({
    subjectName: 'Chemistry',
    category: 'previous_year',
    sessionYear: '2024-25',
    setLabel: ALL_SETS_VALUE,
  });
  assert.ok(q.includes('Chemistry'));
  assert.ok(q.includes('Previous Year'));
  assert.ok(q.includes('2024-25'));
  assert.ok(q.includes('cbse.gov.in'));
});
