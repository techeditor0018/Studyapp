import { useEffect, useMemo, useState } from 'react';
import { Check, CheckCircle2, Clock, Flag, Sparkles, XCircle } from 'lucide-react';
import {
  CBSE_CLASS_12_ACADEMIC_SESSION,
  CLASS_12_SUBJECT_NAMES,
  getClass12ChaptersForSubject,
} from '../data/class12Chapters';
import { MarkdownView } from '../components/MarkdownView';
import { useStudy } from '../context/StudyContext';
import { apiFetch } from '../lib/api';
import {
  createInitialChapterSelection,
  resolveChapterScope,
  toggleAllChapters,
  toggleSingleChapter,
  type ChapterSelectionState,
} from '../utils/chapterSelection';
import { DifficultySelector } from '../components/DifficultySelector';
import { parseClampedNumber, sanitizeNumericDraft } from '../utils/numericInput';
import { computeNextRevision, formatDurationClock } from '../utils/studyLogic';
import {
  decodeTestTypeAndDifficulty,
  DEFAULT_TEST_DIFFICULTY,
  encodeTestTypeWithDifficulty,
  getDifficultyBadgeClasses,
  getTestDifficultyMeta,
  type TestDifficulty,
} from '../utils/testDifficulty';
import type { QuizQuestion, StudentClass } from '../types';

const FIXED_CLASS: StudentClass = '12';

export function ExamSimulatorView() {
  const {
    user,
    profile,
    mistakes,
    addMistake,
    saveTestAttempt,
    testAttempts,
    notify,
    loginWithGoogle,
  } = useStudy();

  const initialSubject = CLASS_12_SUBJECT_NAMES.includes(profile.subjects[0] || '')
    ? (profile.subjects[0] as string)
    : 'Physics';
  const [subject, setSubject] = useState(initialSubject);
  const [chapterSelection, setChapterSelection] = useState<ChapterSelectionState>(() =>
    createInitialChapterSelection()
  );
  const [testType, setTestType] = useState<'mcq' | 'chapter' | 'case_based' | 'full_syllabus' | 'mistake_drill'>('mcq');
  const [difficulty, setDifficulty] = useState<TestDifficulty>(DEFAULT_TEST_DIFFICULTY);
  const [activeDifficulty, setActiveDifficulty] = useState<TestDifficulty>(DEFAULT_TEST_DIFFICULTY);
  const [questionCountInput, setQuestionCountInput] = useState('5');
  const [durationMinInput, setDurationMinInput] = useState('15');
  const QUESTION_BOUNDS = { min: 3, max: 20, fallback: 5 };
  const DURATION_BOUNDS = { min: 5, max: 180, fallback: 15 };

  const subjectChapters = useMemo(() => getClass12ChaptersForSubject(subject), [subject]);
  const chapterScope = useMemo(
    () => resolveChapterScope(subject, chapterSelection),
    [subject, chapterSelection]
  );

  const handleSubjectChange = (nextSubject: string) => {
    setSubject(nextSubject);
    // Reset to All Chapters cleanly so chapters never mix across subjects
    setChapterSelection(createInitialChapterSelection());
  };

  const [loading, setLoading] = useState(false);
  const [quizTitle, setQuizTitle] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<Record<string, boolean>>({});
  const [timeLeftSec, setTimeLeftSec] = useState(0);
  const [phase, setPhase] = useState<'setup' | 'running' | 'result'>('setup');

  useEffect(() => {
    if (phase !== 'running') return;
    const handle = window.setInterval(() => {
      setTimeLeftSec((prev) => {
        if (prev <= 1) {
          void submitExam();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const startGeneratedExam = async () => {
    if (!user) {
      notify('Sign in with Google to generate custom CBSE mock tests.', 'error');
      return;
    }
    if (testType !== 'mistake_drill' && chapterScope.count === 0) {
      notify(`Select at least one ${subject} chapter or choose All Chapters.`, 'error');
      return;
    }
    setLoading(true);
    try {
      const mistakesContext =
        testType === 'mistake_drill' && mistakes.length > 0
          ? mistakes.slice(0, 8).map((m) => `${m.topic}: ${m.question}`).join('\n')
          : undefined;

      const questionCount = parseClampedNumber(questionCountInput, QUESTION_BOUNDS);
      const durationMin = parseClampedNumber(durationMinInput, DURATION_BOUNDS);
      setQuestionCountInput(String(questionCount));
      setDurationMinInput(String(durationMin));

      const res = await apiFetch<{
        quiz: { title: string; questions: QuizQuestion[] };
      }>('/api/ai/generate-quiz', {
        method: 'POST',
        body: JSON.stringify({
          studentClass: FIXED_CLASS,
          subject,
          chapter: chapterScope.label,
          chapters: chapterScope.chapters,
          allChapters: chapterScope.allSelected,
          testType,
          difficulty,
          questionCount,
          mistakesContext,
        }),
      });
      if (!res.quiz?.questions?.length) {
        throw new Error('Could not generate valid quiz questions.');
      }
      setActiveDifficulty(difficulty);
      setQuizTitle(res.quiz.title || `${subject} Mock Test`);
      setQuestions(res.quiz.questions);
      setAnswers({});
      setFlagged({});
      setCurrentIdx(0);
      setTimeLeftSec(durationMin * 60);
      setPhase('running');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Quiz generation failed.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const submitExam = async () => {
    let score = 0;
    let maxScore = 0;
    let correctCount = 0;
    const weakSet = new Set<string>();

    for (const q of questions) {
      const marks = q.marks || 1;
      maxScore += marks;
      const chosen = answers[q.id];
      if (chosen === q.correctIndex) {
        score += marks;
        correctCount += 1;
      } else {
        weakSet.add(q.topic);
        const rev = computeNextRevision({ repetitions: 0, intervalDays: 0 }, 1);
        void addMistake({
          question: q.question,
          studentAnswer: chosen !== undefined ? q.options[chosen] || 'Skipped' : 'Unanswered',
          correctAnswer: q.options[q.correctIndex] || '',
          explanation: q.explanation,
          topic: q.topic,
          chapterTitle: chapterScope.label,
          subjectName: subject,
          category: 'conceptual',
          revisedCount: 0,
          lastRevisedAt: rev.lastRevisedAt,
          nextReviewAt: rev.nextReviewAt,
        });
      }
    }

    const durationMin = parseClampedNumber(durationMinInput, DURATION_BOUNDS);
    await saveTestAttempt({
      title: quizTitle || `${subject} Test`,
      subjectName: subject,
      studentClass: FIXED_CLASS,
      testType: encodeTestTypeWithDifficulty(testType, activeDifficulty),
      durationSec: durationMin * 60,
      timeSpentSec: Math.max(0, durationMin * 60 - timeLeftSec),
      score,
      maxScore: Math.max(1, maxScore),
      totalQuestions: questions.length,
      correctCount,
      weakTopics: Array.from(weakSet),
      status: 'completed',
    });

    setPhase('result');
    notify('Exam submitted. Incorrect items added to Mistake Notebook.', 'success');
  };

  if (phase === 'running' && questions[currentIdx]) {
    const q = questions[currentIdx];
    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="desk-card rounded-2xl px-5 py-3.5 flex items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-base font-semibold desk-text">{quizTitle}</h1>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${getDifficultyBadgeClasses(activeDifficulty)}`}
              >
                {getTestDifficultyMeta(activeDifficulty).label}
              </span>
            </div>
            <p className="text-xs desk-text-muted tabular-nums">
              Question {currentIdx + 1} of {questions.length} · {q.topic}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1.5 font-mono tabular-nums text-sm font-semibold text-amber-700 dark:text-amber-400">
              <Clock className="w-4 h-4" />
              {formatDurationClock(timeLeftSec)}
            </div>
            <button
              type="button"
              onClick={() => void submitExam()}
              className="btn-primary px-4 py-1.5 text-xs rounded-xl"
            >
              Submit Test
            </button>
          </div>
        </div>

        <div className="grid md:grid-cols-12 gap-5">
          <div className="md:col-span-9 desk-card rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <MarkdownView
                  content={q.question}
                  className="text-sm sm:text-base font-medium leading-relaxed"
                />
              </div>
              <span className="desk-badge-ochre px-2.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0 whitespace-nowrap">
                {q.marks || 1} {(q.marks || 1) === 1 ? 'Mark' : 'Marks'}
              </span>
            </div>

            <div className="space-y-2.5">
              {q.options.map((opt, idx) => {
                const selected = answers[q.id] === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                    className={`w-full text-left p-3.5 rounded-xl border text-sm transition-colors flex items-start gap-2.5 ${
                      selected
                        ? 'desk-selected'
                        : 'border-[var(--border-control)] desk-text hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <span className="font-mono text-xs pt-0.5 opacity-70 shrink-0">
                      {String.fromCharCode(65 + idx)}.
                    </span>
                    <span className="min-w-0 flex-1">
                      <MarkdownView inline content={opt} />
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 desk-border-t">
              <button
                type="button"
                onClick={() => setFlagged((prev) => ({ ...prev, [q.id]: !prev[q.id] }))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg border ${
                  flagged[q.id]
                    ? 'border-amber-500 bg-amber-500/10 text-amber-700 dark:text-amber-400 font-medium'
                    : 'btn-secondary'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                {flagged[q.id] ? 'Marked for Review' : 'Mark for Review'}
              </button>

              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={currentIdx === 0}
                  onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                  className="btn-secondary px-4 py-1.5 text-xs rounded-lg disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={currentIdx >= questions.length - 1}
                  onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                  className="btn-primary px-4 py-1.5 text-xs rounded-lg disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </div>

          <div className="md:col-span-3 desk-card rounded-2xl p-4">
            <h2 className="text-xs font-semibold mb-3 desk-text">Question Map</h2>
            <div className="grid grid-cols-5 gap-1.5">
              {questions.map((item, idx) => {
                const isAns = answers[item.id] !== undefined;
                const isFlag = flagged[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-8 rounded-lg text-xs font-mono tabular-nums border transition-colors ${
                      idx === currentIdx
                        ? 'border-[var(--accent)] ring-1 ring-[var(--accent)] bg-[var(--accent-soft)] desk-text-accent font-semibold'
                        : isFlag
                          ? 'border-amber-500 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : isAns
                            ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'border-[var(--border-control)] desk-text-secondary hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'result') {
    const correct = questions.filter((q) => answers[q.id] === q.correctIndex).length;
    const pct = Math.round((correct / Math.max(1, questions.length)) * 100);
    return (
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="desk-card rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs desk-text-muted">Test Complete · Weak topics saved to Mistake Notebook</p>
            <div className="flex flex-wrap items-center gap-2.5 mt-1">
              <h1 className="font-display text-2xl font-semibold desk-text">{quizTitle}</h1>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap ${getDifficultyBadgeClasses(activeDifficulty)}`}
              >
                {getTestDifficultyMeta(activeDifficulty).fullLabel}
              </span>
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono tabular-nums text-3xl font-semibold desk-text-accent">{pct}%</div>
            <div className="text-xs desk-text-muted tabular-nums">{correct} of {questions.length} correct</div>
          </div>
        </div>

        <div className="space-y-3">
          {questions.map((q, idx) => {
            const chosen = answers[q.id];
            const isCorrect = chosen === q.correctIndex;
            return (
              <div key={q.id} className="desk-card rounded-2xl p-5 space-y-2">
                <div className="flex items-start gap-2.5">
                  {isCorrect ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 mt-0.5 shrink-0" />
                  )}
                  <div className="text-sm font-medium desk-text min-w-0 flex-1">
                    <span className="font-mono mr-1.5">Q{idx + 1}.</span>
                    <MarkdownView inline content={q.question} />
                  </div>
                </div>
                <div className="pl-6 text-xs space-y-1.5 desk-text-secondary">
                  <div>
                    Your answer:{' '}
                    <span className={isCorrect ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-red-700 dark:text-red-400 font-medium'}>
                      {chosen !== undefined ? (
                        <MarkdownView inline content={q.options[chosen]} className="!text-inherit" />
                      ) : (
                        'Skipped'
                      )}
                    </span>
                  </div>
                  <div>
                    Correct answer:{' '}
                    <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                      <MarkdownView inline content={q.options[q.correctIndex]} className="!text-inherit" />
                    </span>
                  </div>
                  <div className="pt-1">
                    <MarkdownView content={q.explanation} className="text-xs desk-text-secondary" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setPhase('setup')}
          className="btn-primary px-5 py-2.5 text-sm rounded-xl"
        >
          Configure Another Test
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold desk-text">
          Exam Simulator
        </h1>
        <p className="text-sm desk-text-secondary mt-1">
          Configure timed CBSE mock exams. Wrong answers automatically route into your Mistake Notebook for spaced revision.
        </p>
      </div>

      {!user && (
        <div className="desk-notice-warn rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <span>Sign in with Google to generate fresh CBSE mock tests with AI.</span>
          <button
            type="button"
            onClick={() => void loginWithGoogle()}
            className="btn-primary px-3 py-1.5 rounded-lg text-xs whitespace-nowrap"
          >
            Sign in
          </button>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 desk-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold desk-text">Mock Test Builder</h2>
            <span className="desk-badge-accent px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap">
              Class 12 CBSE
            </span>
          </div>

          <label className="block">
            <span className="text-xs desk-text-muted">Subject</span>
            <select
              aria-label="Subject"
              value={subject}
              onChange={(e) => handleSubjectChange(e.target.value)}
              className="desk-input mt-1 w-full text-base sm:text-sm min-h-[42px] px-3 py-2.5 rounded-xl"
            >
              {CLASS_12_SUBJECT_NAMES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>

          {/* Compact Class 12 Chapter Multi-Select */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs desk-text-muted">
                Chapter Scope ({CBSE_CLASS_12_ACADEMIC_SESSION})
              </span>
              <span className="text-[11px] font-semibold desk-text-accent tabular-nums">
                {chapterSelection.allChapters
                  ? `All ${chapterScope.total} chapters`
                  : `${chapterScope.count} of ${chapterScope.total} selected`}
              </span>
            </div>

            <div className="rounded-xl border border-[var(--border-control)] bg-[var(--surface)] overflow-hidden">
              {/* All Chapters Option */}
              <label
                className={`flex items-center justify-between gap-3 px-3 py-2.5 cursor-pointer desk-border-b transition-colors ${
                  chapterSelection.allChapters
                    ? 'bg-[var(--accent-soft)]'
                    : 'hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={chapterSelection.allChapters}
                    onChange={() => setChapterSelection((prev) => toggleAllChapters(prev))}
                    className="desk-checkbox w-4 h-4 rounded shrink-0"
                  />
                  <span className="text-xs font-semibold desk-text">
                    All Chapters ({subjectChapters.length})
                  </span>
                </span>
                {chapterSelection.allChapters && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold desk-text-accent shrink-0">
                    <Check className="w-3 h-3" /> Full syllabus
                  </span>
                )}
              </label>

              {/* Individual Chapter List */}
              <div
                className={`max-h-56 overflow-y-auto desk-divider ${
                  chapterSelection.allChapters ? 'opacity-55' : ''
                }`}
                aria-label={`${subject} chapters`}
              >
                {subjectChapters.map((ch) => {
                  const checked =
                    chapterSelection.allChapters ||
                    chapterSelection.selectedChapterIds.includes(ch.id);
                  return (
                    <label
                      key={ch.id}
                      className={`flex items-start gap-2.5 px-3 py-2.5 text-xs transition-colors ${
                        chapterSelection.allChapters
                          ? 'cursor-not-allowed'
                          : checked
                            ? 'bg-[var(--accent-soft)]/70 cursor-pointer'
                            : 'hover:bg-[var(--surface-subtle)] cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={chapterSelection.allChapters}
                        onChange={() =>
                          setChapterSelection((prev) =>
                            toggleSingleChapter(prev, ch.id, subjectChapters)
                          )
                        }
                        className="desk-checkbox w-4 h-4 mt-0.5 rounded shrink-0"
                      />
                      <span className="min-w-0 flex-1 leading-snug">
                        <span className="block font-medium desk-text">
                          <span className="font-mono text-[11px] desk-text-muted mr-1.5">
                            {ch.number}.
                          </span>
                          {ch.title}
                        </span>
                        <span className="block text-[10px] desk-text-muted mt-0.5 truncate">
                          {ch.unit}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {!chapterSelection.allChapters && chapterScope.count === 0 && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Select at least one chapter above, or check All Chapters.
              </p>
            )}
          </div>

          <label className="block">
            <span className="text-xs desk-text-muted">Test Type</span>
            <select
              aria-label="Test Type"
              value={testType}
              onChange={(e) => setTestType(e.target.value as typeof testType)}
              className="desk-input mt-1 w-full text-base sm:text-sm min-h-[42px] px-3 py-2.5 rounded-xl"
            >
              <option value="mcq">MCQ Drill</option>
              <option value="chapter">Chapter-Wise Test</option>
              <option value="case_based">Case-Based Competency Test</option>
              <option value="full_syllabus">Full Syllabus Practice</option>
              <option value="mistake_drill">Mistake Notebook Revision Drill ({mistakes.length})</option>
            </select>
          </label>

          <DifficultySelector
            value={difficulty}
            onChange={setDifficulty}
            legend="Difficulty Level"
            name="mock-test-difficulty"
          />

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs desk-text-muted">Questions (3–20)</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                enterKeyHint="next"
                autoComplete="off"
                aria-label="Questions"
                value={questionCountInput}
                onChange={(e) => setQuestionCountInput(sanitizeNumericDraft(e.target.value))}
                onBlur={() =>
                  setQuestionCountInput(String(parseClampedNumber(questionCountInput, QUESTION_BOUNDS)))
                }
                placeholder="5"
                className="desk-input mt-1 w-full text-base sm:text-sm min-h-[42px] px-3 py-2 rounded-xl tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs desk-text-muted">Duration (min)</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                enterKeyHint="done"
                autoComplete="off"
                aria-label="Duration (min)"
                value={durationMinInput}
                onChange={(e) => setDurationMinInput(sanitizeNumericDraft(e.target.value))}
                onBlur={() =>
                  setDurationMinInput(String(parseClampedNumber(durationMinInput, DURATION_BOUNDS)))
                }
                placeholder="15"
                className="desk-input mt-1 w-full text-base sm:text-sm min-h-[42px] px-3 py-2 rounded-xl tabular-nums"
              />
            </label>
          </div>

          <button
            type="button"
            disabled={loading || (testType !== 'mistake_drill' && chapterScope.count === 0)}
            onClick={() => void startGeneratedExam()}
            className="btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm rounded-xl disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {loading ? 'Preparing Exam…' : 'Start Timed Exam'}
          </button>
        </div>

        <div className="lg:col-span-7 desk-card rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 desk-border-b">
            <h2 className="text-sm font-semibold desk-text">Past Test Attempts ({testAttempts.length})</h2>
          </div>
          {testAttempts.length === 0 ? (
            <div className="p-8 text-center text-xs desk-text-muted">
              No mock test attempts recorded yet. Start a timed exam to begin tracking accuracy.
            </div>
          ) : (
            <div className="desk-divider">
              {testAttempts.map((a) => {
                const { difficulty: attemptDiff } = decodeTestTypeAndDifficulty(a.testType);
                return (
                  <div key={a.id} className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-sm desk-text">{a.title}</span>
                        {attemptDiff && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${getDifficultyBadgeClasses(attemptDiff)}`}
                          >
                            {getTestDifficultyMeta(attemptDiff).label}
                          </span>
                        )}
                      </div>
                      <div className="desk-text-muted mt-0.5 tabular-nums">
                        Class {a.studentClass} · {a.subjectName} · {a.correctCount}/{a.totalQuestions} right
                        {a.weakTopics.length > 0 ? ` · Review: ${a.weakTopics.slice(0, 3).join(', ')}` : ''}
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-sm font-semibold shrink-0 desk-text-accent">
                      {Math.round((a.score / Math.max(1, a.maxScore)) * 100)}%
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
