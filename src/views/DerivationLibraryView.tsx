import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileCheck2,
  Layers,
  ListChecks,
  RotateCcw,
  Search,
  Shuffle,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { DerivationDiagram } from '../components/DerivationDiagram';
import { MarkdownView } from '../components/MarkdownView';
import { useStudy } from '../context/StudyContext';
import {
  ALL_DERIVATIONS,
  getDerivationChapters,
} from '../data/derivationsData';
import { apiFetch, exportMarkdownAsPdf } from '../lib/api';
import {
  buildMixedMcqTest,
  computeDerivationAggregateStats,
  computeDerivationRevision,
  getDueDerivationRevisions,
  makeDefaultDerivationProgress,
  scoreDerivationTest,
} from '../utils/derivationLogic';
import type {
  DerivationEntry,
  DerivationMcq,
  DerivationProgressRecord,
  DerivationStatus,
  DerivationSubject,
} from '../types';

const STORAGE_KEY = 'studydesk_derivation_progress_v1';

function loadProgressMap(): Record<string, DerivationProgressRecord> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, DerivationProgressRecord>;
  } catch {
    return {};
  }
}

function saveProgressMap(map: Record<string, DerivationProgressRecord>) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function derivationToMarkdown(d: DerivationEntry): string {
  const lines = [
    `# ${d.title}`,
    `**Subject:** ${d.subject} | **Chapter:** ${d.chapterTitle} (${d.unit}) | **Weightage:** ${d.marksWeightage} marks`,
    '',
    `## Aim`,
    d.aim,
    '',
    `## Given`,
    ...d.givenInfo.map((g) => `- ${g}`),
    '',
    `## Starting Principle`,
    `$$${d.startingPrincipleLatex}$$`,
    d.startingPrincipleNote,
    '',
    `## Step-by-Step Derivation`,
    ...d.steps.flatMap((s) => [
      `### Step ${s.stepNumber}: ${s.title}`,
      `$$${s.equationLatex}$$`,
      s.explanation,
      `*Why:* ${s.whyStep}`,
      '',
    ]),
    `## Final Formula`,
    `$$${d.finalFormulaLatex}$$`,
    `SI Units: ${d.finalFormulaUnits}`,
    '',
    `## Board Exam Scoring Points`,
    ...d.boardExamPoints.map((p) => `- ${p}`),
    '',
    `## Common Mistakes to Avoid`,
    ...d.commonMistakes.map((m) => `- ${m}`),
  ];
  return lines.join('\n');
}

const STATUS_LABELS: Record<DerivationStatus, string> = {
  not_started: 'Not Started',
  learning: 'Learning',
  needs_revision: 'Needs Revision',
  completed: 'Completed',
};

export function DerivationLibraryView() {
  const { user, theme, notify, loginWithGoogle } = useStudy();
  const isDark = theme === 'dark';

  const [progressMap, setProgressMap] = useState<Record<string, DerivationProgressRecord>>(() =>
    typeof window !== 'undefined' ? loadProgressMap() : {}
  );

  // Top-level navigation state
  const [sectionTab, setSectionTab] = useState<'library' | 'revision' | 'mixed_test'>('library');
  const [subjectFilter, setSubjectFilter] = useState<'All' | DerivationSubject>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'bookmarked' | DerivationStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Detail viewer tab
  const [detailTab, setDetailTab] = useState<'derivation' | 'visual' | 'flashcards' | 'mcq' | 'checker'>('derivation');
  const [visualStepIdx, setVisualStepIdx] = useState(0);

  // Flashcards state
  const [flashIdx, setFlashIdx] = useState(0);
  const [flashFlipped, setFlashFlipped] = useState(false);
  const [flashShuffled, setFlashShuffled] = useState<string[] | null>(null);

  // Per-derivation MCQ state
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});
  const [mcqSubmitted, setMcqSubmitted] = useState(false);

  // Board Answer Checker state
  const [selfChecks, setSelfChecks] = useState<Record<number, boolean>>({});
  const [draftAnswer, setDraftAnswer] = useState('');
  const [checkingAi, setCheckingAi] = useState(false);
  const [aiCheckFeedback, setAiCheckFeedback] = useState<{
    estimatedMarks: number;
    maxMarks: number;
    missingKeywords: string[];
    improvements: string;
    idealAnswer: string;
  } | null>(null);

  // Mixed MCQ drill state
  const [mixedQuestions, setMixedQuestions] = useState<DerivationMcq[]>([]);
  const [mixedAnswers, setMixedAnswers] = useState<Record<string, number>>({});
  const [mixedSubmitted, setMixedSubmitted] = useState(false);

  useEffect(() => {
    saveProgressMap(progressMap);
  }, [progressMap]);

  const stats = useMemo(
    () => computeDerivationAggregateStats(ALL_DERIVATIONS, progressMap),
    [progressMap]
  );

  const dueRevisions = useMemo(
    () => getDueDerivationRevisions(ALL_DERIVATIONS, progressMap),
    [progressMap]
  );

  const selectedEntry = useMemo(
    () => (selectedId ? ALL_DERIVATIONS.find((d) => d.id === selectedId) || null : null),
    [selectedId]
  );

  const updateProgress = (
    entry: DerivationEntry,
    patch: Partial<DerivationProgressRecord>
  ) => {
    setProgressMap((prev) => {
      const existing = prev[entry.id] || makeDefaultDerivationProgress(entry);
      return {
        ...prev,
        [entry.id]: {
          ...existing,
          ...patch,
          updatedAtIso: new Date().toISOString(),
        },
      };
    });
  };

  const toggleBookmark = (entry: DerivationEntry) => {
    const existing = progressMap[entry.id];
    const nextVal = !existing?.bookmarked;
    updateProgress(entry, { bookmarked: nextVal });
    notify(nextVal ? 'Added to bookmarked derivations.' : 'Removed bookmark.', 'info');
  };

  const openDerivation = (entry: DerivationEntry, tab: typeof detailTab = 'derivation') => {
    setSelectedId(entry.id);
    setDetailTab(tab);
    setVisualStepIdx(0);
    setFlashIdx(0);
    setFlashFlipped(false);
    setFlashShuffled(null);
    setMcqAnswers({});
    setMcqSubmitted(false);
    setSelfChecks({});
    setDraftAnswer('');
    setAiCheckFeedback(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const filteredChapters = useMemo(() => {
    const chapters = getDerivationChapters(subjectFilter === 'All' ? undefined : subjectFilter);
    const q = search.trim().toLowerCase();

    return chapters
      .map((ch) => ({
        ...ch,
        derivations: ch.derivations.filter((d) => {
          const prog = progressMap[d.id];
          const status = prog?.status || 'not_started';
          if (statusFilter === 'bookmarked' && !prog?.bookmarked) return false;
          if (statusFilter !== 'all' && statusFilter !== 'bookmarked' && status !== statusFilter) {
            return false;
          }
          if (!q) return true;
          return (
            d.title.toLowerCase().includes(q) ||
            d.chapterTitle.toLowerCase().includes(q) ||
            d.unit.toLowerCase().includes(q) ||
            d.aim.toLowerCase().includes(q) ||
            d.finalFormulaLatex.toLowerCase().includes(q)
          );
        }),
      }))
      .filter((ch) => ch.derivations.length > 0);
  }, [subjectFilter, statusFilter, search, progressMap]);

  const startMixedDrill = () => {
    const pool = ALL_DERIVATIONS.filter((d) =>
      subjectFilter === 'All' ? true : d.subject === subjectFilter
    );
    const qs = buildMixedMcqTest(pool, 10, Date.now());
    setMixedQuestions(qs);
    setMixedAnswers({});
    setMixedSubmitted(false);
    setSectionTab('mixed_test');
  };

  const handleScheduleRevision = (entry: DerivationEntry, scorePct: number | null) => {
    const existing = progressMap[entry.id] || makeDefaultDerivationProgress(entry);
    const rev = computeDerivationRevision(existing.revisionStage, scorePct);
    updateProgress(entry, {
      revisionStage: rev.revisionStage,
      nextRevisionAt: rev.nextRevisionAt,
      lastStudiedAt: new Date().toISOString(),
      status: rev.status,
    });
    notify(`Next revision scheduled in ${rev.intervalDays} day(s).`, 'success');
  };

  const handleExportMd = (entry: DerivationEntry) => {
    const md = derivationToMarkdown(entry);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${entry.id}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    notify('Downloaded derivation as Markdown.', 'success');
  };

  const handleAiCheck = async (entry: DerivationEntry) => {
    if (!user) {
      notify('Sign in with Google to use AI Board Answer Evaluation.', 'error');
      return;
    }
    if (!draftAnswer.trim()) {
      notify('Write your derivation attempt before checking.', 'error');
      return;
    }
    setCheckingAi(true);
    try {
      const res = await apiFetch<{
        evaluation: {
          estimatedMarks: number;
          maxMarks: number;
          missingKeywords: string[];
          improvements: string;
          idealAnswer: string;
        };
      }>('/api/ai/examiner', {
        method: 'POST',
        body: JSON.stringify({
          question: `${entry.title}. ${entry.aim}`,
          studentAnswer: draftAnswer.trim(),
          markingScheme: entry.boardExamPoints.join('\n'),
          maxMarks: entry.marksWeightage,
          studentClass: '12',
          subject: entry.subject,
        }),
      });
      setAiCheckFeedback(res.evaluation);
      notify('Derivation answer evaluated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Evaluation failed.', 'error');
    } finally {
      setCheckingAi(false);
    }
  };

  // --- COMPLETE DERIVATION VIEWER ---
  if (selectedEntry) {
    const prog = progressMap[selectedEntry.id] || makeDefaultDerivationProgress(selectedEntry);
    const orderedCards = flashShuffled
      ? flashShuffled
          .map((fid) => selectedEntry.flashcards.find((c) => c.id === fid))
          .filter((c): c is NonNullable<typeof c> => Boolean(c))
      : selectedEntry.flashcards;
    const activeCard = orderedCards[flashIdx] || orderedCards[0];
    const visualStep = selectedEntry.steps[visualStepIdx] || selectedEntry.steps[0];
    const mcqSummary = mcqSubmitted
      ? scoreDerivationTest(selectedEntry.starterMcqs, mcqAnswers)
      : null;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setSelectedId(null)}
            className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Derivations
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Derivation status"
              value={prog.status}
              onChange={(e) => {
                const st = e.target.value as DerivationStatus;
                updateProgress(selectedEntry, {
                  status: st,
                  lastStudiedAt: new Date().toISOString(),
                });
              }}
              className="desk-input px-2.5 py-1.5 rounded-xl text-xs"
            >
              {Object.entries(STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>{label}</option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => toggleBookmark(selectedEntry)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs border ${
                prog.bookmarked ? 'desk-selected font-semibold' : 'btn-secondary'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${prog.bookmarked ? 'fill-current' : ''}`} />
              {prog.bookmarked ? 'Saved' : 'Bookmark'}
            </button>

            <button
              type="button"
              onClick={() => handleExportMd(selectedEntry)}
              className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs"
            >
              <Download className="w-3.5 h-3.5" /> .md
            </button>

            <button
              type="button"
              onClick={() =>
                exportMarkdownAsPdf(
                  selectedEntry.title,
                  `CBSE Class 12 ${selectedEntry.subject} · ${selectedEntry.chapterTitle} · ${selectedEntry.marksWeightage} Marks`,
                  derivationToMarkdown(selectedEntry)
                )
              }
              className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs"
            >
              <Download className="w-3.5 h-3.5" /> Export PDF
            </button>
          </div>
        </div>

        {/* Title Header */}
        <div className="desk-banner-surface rounded-2xl p-6 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="desk-badge-accent px-2.5 py-0.5 rounded-full font-semibold">
              {selectedEntry.subject}
            </span>
            <span className="desk-badge-ochre px-2.5 py-0.5 rounded-full font-semibold tabular-nums">
              {selectedEntry.marksWeightage} Marks
            </span>
            <span className="desk-text-muted">
              {selectedEntry.unit} · {selectedEntry.chapterTitle}
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold desk-text">
            {selectedEntry.title}
          </h1>
          <p className="text-xs desk-text-secondary leading-relaxed">{selectedEntry.syllabusNote}</p>
        </div>

        {/* Viewer Mode Tabs */}
        <div className="desk-tab-bar inline-flex flex-wrap p-1 rounded-xl">
          {[
            { id: 'derivation' as const, label: 'Complete Derivation' },
            { id: 'visual' as const, label: 'Visual Mode' },
            { id: 'flashcards' as const, label: `Flashcards (${selectedEntry.flashcards.length})` },
            { id: 'mcq' as const, label: `MCQ Test (${selectedEntry.starterMcqs.length})` },
            { id: 'checker' as const, label: 'Board Answer Check' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setDetailTab(t.id)}
              className={`px-3.5 py-1.5 text-xs rounded-lg whitespace-nowrap transition-colors ${
                detailTab === t.id ? 'desk-tab-active' : 'desk-tab'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab: Complete Derivation */}
        {detailTab === 'derivation' && (
          <div className="space-y-5">
            <div className="grid md:grid-cols-2 gap-4">
              <div className="desk-card rounded-2xl p-5 space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide desk-text-accent">Aim & Required Result</h2>
                <p className="text-sm desk-text leading-relaxed">{selectedEntry.aim}</p>
                <p className="text-xs desk-text-secondary pt-1">{selectedEntry.requiredResult}</p>
              </div>
              <div className="desk-card rounded-2xl p-5 space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wide desk-text-ochre">Given Information</h2>
                <ul className="text-xs desk-text-secondary space-y-1.5 list-disc ml-4">
                  {selectedEntry.givenInfo.map((g, i) => (
                    <li key={i}>{g}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="desk-card rounded-2xl p-5 space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide desk-text-accent">Starting Principle</h2>
              <MarkdownView content={`$$${selectedEntry.startingPrincipleLatex}$$`} />
              <p className="text-xs desk-text-secondary">{selectedEntry.startingPrincipleNote}</p>
            </div>

            <div className="space-y-3">
              <h2 className="font-display text-lg font-semibold desk-text">Step-by-Step Proof</h2>
              {selectedEntry.steps.map((s) => (
                <div
                  key={s.stepNumber}
                  className={`desk-card rounded-2xl p-5 space-y-2.5 ${
                    s.keyTakeaway ? 'border-[var(--accent-soft-border)]' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold desk-text">
                      <span className="font-mono desk-text-accent mr-2">Step {s.stepNumber}.</span>
                      {s.title}
                    </h3>
                    {s.keyTakeaway && (
                      <span className="desk-badge-accent text-[10px] font-semibold px-2 py-0.5 rounded-full">
                        Key Result
                      </span>
                    )}
                  </div>
                  <MarkdownView content={`$$${s.equationLatex}$$`} />
                  <p className="text-xs desk-text-secondary leading-relaxed">{s.explanation}</p>
                  <p className="text-xs desk-text-muted italic">Why this step: {s.whyStep}</p>
                </div>
              ))}
            </div>

            <div className="desk-banner-surface rounded-2xl p-6 space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-wide desk-text-accent">Final Formula</h2>
              <MarkdownView content={`$$${selectedEntry.finalFormulaLatex}$$`} />
              <div className="text-xs desk-text-secondary font-mono">
                SI Units: {selectedEntry.finalFormulaUnits}
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="desk-card rounded-2xl p-5 space-y-2">
                <h2 className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">Board Exam Scoring Points</h2>
                <ul className="text-xs desk-text-secondary space-y-1.5 list-disc ml-4">
                  {selectedEntry.boardExamPoints.map((p, i) => <li key={i}>{p}</li>)}
                </ul>
              </div>
              <div className="desk-card rounded-2xl p-5 space-y-2">
                <h2 className="text-sm font-semibold text-amber-700 dark:text-amber-400">Common Mistakes to Avoid</h2>
                <ul className="text-xs desk-text-secondary space-y-1.5 list-disc ml-4">
                  {selectedEntry.commonMistakes.map((m, i) => <li key={i}>{m}</li>)}
                </ul>
              </div>
            </div>
          </div>
        )}

        {/* Tab: Visual Derivation Mode */}
        {detailTab === 'visual' && visualStep && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 desk-card rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-semibold desk-text">Schematic Diagram</h2>
              <DerivationDiagram
                diagramId={selectedEntry.diagramId}
                activeHighlight={visualStep.diagramHighlightKey}
                isDark={isDark}
                caption={selectedEntry.diagramCaption}
              />
              {selectedEntry.diagramLegend.length > 0 && (
                <div className="pt-2 desk-border-t space-y-1">
                  <div className="text-xs font-semibold desk-text-muted">Diagram Legend</div>
                  <ul className="text-xs desk-text-secondary space-y-1 list-disc ml-4">
                    {selectedEntry.diagramLegend.map((item, i) => <li key={i}>{item}</li>)}
                  </ul>
                </div>
              )}
            </div>

            <div className="lg:col-span-6 desk-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold desk-text-accent font-mono tabular-nums">
                  STEP {visualStep.stepNumber} OF {selectedEntry.steps.length}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous step"
                    disabled={visualStepIdx === 0}
                    onClick={() => setVisualStepIdx((i) => Math.max(0, i - 1))}
                    className="btn-secondary p-1.5 rounded-lg disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next step"
                    disabled={visualStepIdx >= selectedEntry.steps.length - 1}
                    onClick={() => setVisualStepIdx((i) => Math.min(selectedEntry.steps.length - 1, i + 1))}
                    className="btn-primary p-1.5 rounded-lg disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <input
                type="range"
                aria-label="Derivation step scrubber"
                min={0}
                max={Math.max(0, selectedEntry.steps.length - 1)}
                value={visualStepIdx}
                onChange={(e) => setVisualStepIdx(Number(e.target.value))}
                className="desk-slider w-full"
              />

              <div className="space-y-2.5">
                <h3 className="font-display text-lg font-semibold desk-text">{visualStep.title}</h3>
                <MarkdownView content={`$$${visualStep.equationLatex}$$`} />
                <p className="text-sm desk-text-secondary leading-relaxed">{visualStep.explanation}</p>
                <div className="desk-inset rounded-xl p-3 text-xs desk-text-secondary">
                  <span className="font-semibold desk-text">Reasoning: </span>
                  {visualStep.whyStep}
                </div>
              </div>

              <div className="pt-3 desk-border-t flex flex-wrap gap-1.5">
                {selectedEntry.steps.map((s, idx) => (
                  <button
                    key={s.stepNumber}
                    type="button"
                    onClick={() => setVisualStepIdx(idx)}
                    className={`w-8 h-8 rounded-lg font-mono text-xs border transition-colors ${
                      idx === visualStepIdx ? 'desk-selected font-semibold' : 'btn-secondary'
                    }`}
                  >
                    {s.stepNumber}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tab: Formula Flashcards */}
        {detailTab === 'flashcards' && activeCard && (
          <div className="max-w-2xl mx-auto space-y-4">
            <div className="flex items-center justify-between text-xs desk-text-muted">
              <span className="tabular-nums font-mono">
                Card {flashIdx + 1} of {orderedCards.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  const ids = orderedCards.map((c) => c.id);
                  for (let i = ids.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [ids[i], ids[j]] = [ids[j], ids[i]];
                  }
                  setFlashShuffled(ids);
                  setFlashIdx(0);
                  setFlashFlipped(false);
                }}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs"
              >
                <Shuffle className="w-3.5 h-3.5" /> Shuffle
              </button>
            </div>

            <button
              type="button"
              onClick={() => setFlashFlipped((v) => !v)}
              className="desk-card w-full min-h-[240px] rounded-2xl p-8 flex flex-col items-center justify-center text-center space-y-4 cursor-pointer"
            >
              <span className="text-[11px] uppercase tracking-wider font-semibold desk-text-accent">
                {flashFlipped ? 'Formula Details · Click to flip' : `${activeCard.label} · Click to reveal`}
              </span>
              {!flashFlipped ? (
                <div className="w-full">
                  <MarkdownView content={`$$${activeCard.formulaLatex}$$`} />
                </div>
              ) : (
                <div className="space-y-2 text-xs desk-text-secondary max-w-md">
                  <p><strong className="desk-text">Symbols:</strong> <MarkdownView inline content={activeCard.symbols} className="!text-inherit" /></p>
                  <p><strong className="desk-text">Units:</strong> <MarkdownView inline content={activeCard.units} className="!text-inherit" /></p>
                  <p><strong className="desk-text">Condition:</strong> <MarkdownView inline content={activeCard.conditions} className="!text-inherit" /></p>
                  <p className="pt-1 desk-text"><MarkdownView inline content={activeCard.shortExplanation} className="!text-inherit" /></p>
                </div>
              )}
            </button>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={flashIdx === 0}
                  onClick={() => { setFlashIdx((i) => Math.max(0, i - 1)); setFlashFlipped(false); }}
                  className="btn-secondary px-3 py-1.5 rounded-xl text-xs disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={flashIdx >= orderedCards.length - 1}
                  onClick={() => { setFlashIdx((i) => Math.min(orderedCards.length - 1, i + 1)); setFlashFlipped(false); }}
                  className="btn-secondary px-3 py-1.5 rounded-xl text-xs disabled:opacity-40"
                >
                  Next
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = new Set(prog.revisionFlashcards);
                    next.add(activeCard.id);
                    updateProgress(selectedEntry, {
                      revisionFlashcards: Array.from(next),
                      status: 'needs_revision',
                    });
                    notify('Card flagged for revision.', 'info');
                  }}
                  className="desk-accent-outline px-3 py-1.5 rounded-xl text-xs"
                >
                  Review Again
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = new Set(prog.knownFlashcards);
                    next.add(activeCard.id);
                    updateProgress(selectedEntry, { knownFlashcards: Array.from(next) });
                    notify('Marked formula as known.', 'success');
                  }}
                  className="btn-primary px-3 py-1.5 rounded-xl text-xs"
                >
                  Got It
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Tab: MCQ Test */}
        {detailTab === 'mcq' && (
          <div className="space-y-4">
            {mcqSummary && (
              <div className="desk-banner-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs desk-text-muted">Test Result · Spaced revision updated</div>
                  <div className="font-display text-xl font-semibold desk-text mt-0.5">
                    {mcqSummary.correct} / {mcqSummary.totalQuestions} Correct ({mcqSummary.scorePct}%)
                  </div>
                  <div className="text-xs desk-text-secondary mt-1">{mcqSummary.recommendedAction}</div>
                </div>
                <button
                  type="button"
                  onClick={() => { setMcqAnswers({}); setMcqSubmitted(false); }}
                  className="btn-secondary px-4 py-2 rounded-xl text-xs"
                >
                  Retake Test
                </button>
              </div>
            )}

            {selectedEntry.starterMcqs.map((q, idx) => {
              const chosen = mcqAnswers[q.id];
              const isCorrect = mcqSubmitted && chosen === q.correctIndex;
              return (
                <div key={q.id} className="desk-card rounded-2xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-sm font-medium desk-text min-w-0 flex-1">
                      <span className="font-mono desk-text-accent mr-2">Q{idx + 1}.</span>
                      <MarkdownView inline content={q.question} />
                    </div>
                    <span className="desk-badge-ochre text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0">
                      {q.difficulty}
                    </span>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {q.options.map((opt, optIdx) => {
                      const picked = chosen === optIdx;
                      const showRight = mcqSubmitted && optIdx === q.correctIndex;
                      const showWrong = mcqSubmitted && picked && optIdx !== q.correctIndex;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={mcqSubmitted}
                          onClick={() => setMcqAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                          className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors flex items-start gap-2 ${
                            showRight
                              ? 'border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 font-medium'
                              : showWrong
                                ? 'border-red-500 bg-red-500/12 text-red-800 dark:text-red-300 font-medium'
                                : picked
                                  ? 'desk-selected font-medium'
                                  : 'border-[var(--border-control)] desk-text hover:bg-[var(--surface-subtle)]'
                          }`}
                        >
                          <span className="font-mono opacity-70 shrink-0">{String.fromCharCode(65 + optIdx)}.</span>
                          <span className="min-w-0 flex-1">
                            <MarkdownView inline content={opt} className="!text-inherit" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {mcqSubmitted && (
                    <div className="pt-2 desk-border-t flex items-start gap-2 text-xs desk-text-secondary">
                      {isCorrect ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                      )}
                      <span className="min-w-0 flex-1">
                        <MarkdownView inline content={q.explanation} className="!text-inherit" />
                      </span>
                    </div>
                  )}
                </div>
              );
            })}

            {!mcqSubmitted && selectedEntry.starterMcqs.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  const summary = scoreDerivationTest(selectedEntry.starterMcqs, mcqAnswers);
                  const rev = computeDerivationRevision(prog.revisionStage, summary.scorePct);
                  updateProgress(selectedEntry, {
                    testsAttempted: (prog.testsAttempted || 0) + 1,
                    lastScorePct: summary.scorePct,
                    bestScorePct: Math.max(prog.bestScorePct || 0, summary.scorePct),
                    numericalAccuracyPct: summary.numericalPct,
                    derivationAccuracyPct: summary.derivationPct,
                    formulaAccuracyPct: summary.formulaPct,
                    recommendedAction: summary.recommendedAction,
                    revisionStage: rev.revisionStage,
                    nextRevisionAt: rev.nextRevisionAt,
                    lastStudiedAt: new Date().toISOString(),
                    status: rev.status,
                  });
                  setMcqSubmitted(true);
                  notify(`Score: ${summary.scorePct}%. Next revision in ${rev.intervalDays}d.`, 'success');
                }}
                className="btn-primary px-5 py-2.5 rounded-xl text-sm"
              >
                Submit MCQ Test
              </button>
            )}
          </div>
        )}

        {/* Tab: Board Answer Checker */}
        {detailTab === 'checker' && (
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-6 desk-card rounded-2xl p-5 space-y-4">
              <h2 className="text-sm font-semibold desk-text">CBSE Self-Check Checklist</h2>
              <div className="space-y-2.5">
                {selectedEntry.boardExamPoints.map((pt, i) => (
                  <label key={i} className="flex items-start gap-2.5 text-xs desk-text-secondary cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(selfChecks[i])}
                      onChange={(e) => setSelfChecks((prev) => ({ ...prev, [i]: e.target.checked }))}
                      className="desk-checkbox mt-0.5 rounded"
                    />
                    <span>{pt}</span>
                  </label>
                ))}
              </div>
              <div className="desk-inset rounded-xl p-3 text-xs desk-text-secondary flex items-center justify-between">
                <span>Checklist completed</span>
                <span className="font-mono font-semibold desk-text-accent tabular-nums">
                  {Object.values(selfChecks).filter(Boolean).length} / {selectedEntry.boardExamPoints.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => handleScheduleRevision(selectedEntry, 85)}
                className="btn-secondary w-full py-2 rounded-xl text-xs"
              >
                Mark Derivation Mastered & Schedule Revision
              </button>
            </div>

            <div className="lg:col-span-6 desk-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold desk-text">Practice Answer & AI Check</h2>
                <span className="text-[11px] desk-text-muted">Optional AI estimate</span>
              </div>
              <textarea
                rows={6}
                value={draftAnswer}
                onChange={(e) => setDraftAnswer(e.target.value)}
                placeholder="Write the derivation steps, assumptions, final formula, and units from memory…"
                className="desk-input w-full text-base sm:text-sm p-3 rounded-xl"
              />
              {!user ? (
                <div className="desk-notice-warn rounded-xl px-3 py-2 text-xs flex items-center justify-between gap-2">
                  <span>Sign in with Google for AI grading feedback.</span>
                  <button type="button" onClick={() => void loginWithGoogle()} className="underline font-semibold">
                    Sign in
                  </button>
                </div>
              ) : null}
              <button
                type="button"
                disabled={checkingAi}
                onClick={() => void handleAiCheck(selectedEntry)}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs disabled:opacity-50"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {checkingAi ? 'Checking answer…' : 'Check with AI Examiner'}
              </button>

              {aiCheckFeedback && (
                <div className="pt-3 desk-border-t space-y-2.5 text-xs">
                  <div className="font-mono font-semibold text-base desk-text-accent">
                    Estimated: {aiCheckFeedback.estimatedMarks} / {aiCheckFeedback.maxMarks}
                  </div>
                  {aiCheckFeedback.missingKeywords?.length > 0 && (
                    <p className="text-amber-700 dark:text-amber-400">
                      Missing: {aiCheckFeedback.missingKeywords.join(' · ')}
                    </p>
                  )}
                  <p className="desk-text-secondary">{aiCheckFeedback.improvements}</p>
                  <div className="pt-2 desk-border-t">
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400 mb-1">Ideal Answer</div>
                    <MarkdownView content={aiCheckFeedback.idealAnswer} />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // --- LIBRARY LIST / REVISION / MIXED DRILL ---
  const mixedSummary = mixedSubmitted ? scoreDerivationTest(mixedQuestions, mixedAnswers) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold desk-text">
            CBSE Class 12 Derivation Library
          </h1>
          <p className="text-sm desk-text-secondary mt-1">
            Structured Physics & Chemistry proofs with step-by-step math, schematic visual mode, flashcards, MCQ practice, and spaced revision.
          </p>
        </div>

        <div className="desk-tab-bar inline-flex flex-wrap p-1 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setSectionTab('library')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg ${
              sectionTab === 'library' ? 'desk-tab-active' : 'desk-tab'
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> Library
          </button>
          <button
            type="button"
            onClick={() => setSectionTab('revision')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg ${
              sectionTab === 'revision' ? 'desk-tab-active' : 'desk-tab'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" /> Revision ({dueRevisions.length})
          </button>
          <button
            type="button"
            onClick={startMixedDrill}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg ${
              sectionTab === 'mixed_test' ? 'desk-tab-active' : 'desk-tab'
            }`}
          >
            <ListChecks className="w-3.5 h-3.5" /> Mixed MCQ
          </button>
        </div>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="desk-card rounded-2xl p-4">
          <div className="text-xs desk-text-muted">Total Derivations</div>
          <div className="font-mono tabular-nums text-2xl font-semibold mt-1 desk-text">
            {stats.totalAvailable}
          </div>
        </div>
        <div className="desk-card rounded-2xl p-4">
          <div className="text-xs desk-text-muted">Completed</div>
          <div className="font-mono tabular-nums text-2xl font-semibold mt-1 desk-text-accent">
            {stats.completed}
          </div>
        </div>
        <div className="desk-card rounded-2xl p-4">
          <div className="text-xs desk-text-muted">Due for Revision</div>
          <div className="font-mono tabular-nums text-2xl font-semibold mt-1 desk-text-ochre">
            {dueRevisions.length}
          </div>
        </div>
        <div className="desk-card rounded-2xl p-4">
          <div className="text-xs desk-text-muted">Bookmarked</div>
          <div className="font-mono tabular-nums text-2xl font-semibold mt-1 desk-text">
            {stats.bookmarked}
          </div>
        </div>
      </div>

      {sectionTab === 'library' && (
        <div className="space-y-5">
          {/* Subject + Search + Status Filter */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="desk-tab-bar inline-flex p-1 rounded-xl shrink-0">
              {(['All', 'Physics', 'Chemistry'] as const).map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSubjectFilter(sub)}
                  className={`px-3.5 py-1.5 text-xs rounded-lg ${
                    subjectFilter === sub ? 'desk-tab-active' : 'desk-tab'
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>
            <div className="relative flex-1">
              <Search className="w-4 h-4 desk-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search derivations, chapters, or formulas…"
                className="desk-input w-full pl-9 pr-3 py-2 min-h-[42px] text-base sm:text-xs rounded-xl"
              />
            </div>
            <select
              aria-label="Filter derivations by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="desk-input px-3 py-2 text-xs rounded-xl shrink-0"
            >
              <option value="all">All Status</option>
              <option value="bookmarked">Bookmarked</option>
              <option value="not_started">Not Started</option>
              <option value="learning">Learning</option>
              <option value="needs_revision">Needs Revision</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          {filteredChapters.length === 0 ? (
            <div className="desk-card rounded-2xl p-10 text-center text-xs desk-text-muted">
              No derivations match your current search or filters.
            </div>
          ) : (
            <div className="space-y-5">
              {filteredChapters.map((ch) => (
                <section key={ch.chapterId} className="desk-card rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 desk-border-b flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide desk-text-accent">
                        {ch.subject} · {ch.unit}
                      </div>
                      <h2 className="font-display text-lg font-semibold desk-text mt-0.5">
                        {ch.chapterTitle}
                      </h2>
                    </div>
                    <span className="text-xs desk-text-muted tabular-nums">
                      {ch.derivations.length} derivation{ch.derivations.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {ch.excludedNote && (
                    <div className="px-5 py-2.5 text-xs desk-notice-warn border-x-0 border-t-0 rounded-none">
                      {ch.excludedNote}
                    </div>
                  )}

                  <div className="desk-divider">
                    {ch.derivations.map((d) => {
                      const prog = progressMap[d.id];
                      const status = prog?.status || 'not_started';
                      return (
                        <div
                          key={d.id}
                          className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[var(--surface-subtle)]/50 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => openDerivation(d, 'derivation')}
                            className="text-left min-w-0 flex-1 space-y-1"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold desk-text">{d.title}</span>
                              <span className="desk-badge-ochre text-[10px] font-semibold px-2 py-0.5 rounded-full tabular-nums">
                                {d.marksWeightage}M
                              </span>
                              {d.syllabusTag === 'included' ? (
                                <span className="desk-badge-accent text-[10px] font-semibold px-2 py-0.5 rounded-full">
                                  CBSE Included
                                </span>
                              ) : d.syllabusTag === 'excluded_note' ? (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                  Excluded Note
                                </span>
                              ) : null}
                            </div>
                            <p className="text-xs desk-text-muted line-clamp-1">{d.aim}</p>
                            <div className="text-[11px] desk-text-muted tabular-nums flex flex-wrap gap-3 pt-0.5">
                              <span>{d.steps.length} steps</span>
                              <span>{d.flashcards.length} flashcards</span>
                              <span>{d.starterMcqs.length} MCQs</span>
                              <span className={status === 'completed' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : status === 'needs_revision' ? 'text-amber-700 dark:text-amber-400 font-medium' : ''}>
                                {STATUS_LABELS[status]}
                              </span>
                            </div>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              aria-label={`Bookmark ${d.title}`}
                              onClick={() => toggleBookmark(d)}
                              className={`p-2 rounded-xl border ${
                                prog?.bookmarked ? 'desk-selected' : 'btn-secondary'
                              }`}
                            >
                              <Bookmark className={`w-3.5 h-3.5 ${prog?.bookmarked ? 'fill-current' : ''}`} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openDerivation(d, 'visual')}
                              className="btn-secondary px-3 py-1.5 rounded-xl text-xs"
                            >
                              Visual
                            </button>
                            <button
                              type="button"
                              onClick={() => openDerivation(d, 'derivation')}
                              className="btn-primary px-3.5 py-1.5 rounded-xl text-xs"
                            >
                              Open
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {sectionTab === 'revision' && (
        <div className="desk-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 desk-border-b flex items-center justify-between">
            <h2 className="text-sm font-semibold desk-text flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 desk-text-accent" />
              Smart Revision Queue ({dueRevisions.length})
            </h2>
          </div>
          {dueRevisions.length === 0 ? (
            <div className="p-10 text-center text-xs desk-text-muted">
              No derivations are due for revision right now. Take an MCQ test or flag a derivation to schedule spaced revisions.
            </div>
          ) : (
            <div className="desk-divider">
              {dueRevisions.map(({ entry, progress }) => (
                <div key={entry.id} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => openDerivation(entry, 'derivation')}
                    className="text-left min-w-0"
                  >
                    <div className="text-sm font-semibold desk-text">{entry.title}</div>
                    <div className="desk-text-muted mt-0.5 tabular-nums">
                      {entry.subject} · {entry.chapterTitle} · Stage {progress.revisionStage}
                      {progress.testsAttempted > 0 ? ` · Last score ${progress.lastScorePct}%` : ''}
                    </div>
                  </button>
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleScheduleRevision(entry, 40)}
                      className="btn-secondary px-2.5 py-1.5 rounded-lg text-xs"
                    >
                      Hard (1d)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScheduleRevision(entry, 70)}
                      className="btn-secondary px-2.5 py-1.5 rounded-lg text-xs"
                    >
                      Good
                    </button>
                    <button
                      type="button"
                      onClick={() => handleScheduleRevision(entry, 95)}
                      className="btn-primary px-2.5 py-1.5 rounded-lg text-xs"
                    >
                      Mastered
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {sectionTab === 'mixed_test' && (
        <div className="space-y-4">
          <div className="desk-banner-surface rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold desk-text">
                Mixed {subjectFilter === 'All' ? 'Physics & Chemistry' : subjectFilter} MCQ Drill
              </h2>
              <p className="text-xs desk-text-secondary mt-0.5">
                {mixedSummary
                  ? `Score: ${mixedSummary.correct}/${mixedSummary.totalQuestions} (${mixedSummary.scorePct}%) · ${mixedSummary.recommendedAction}`
                  : `${mixedQuestions.length} exam-focused questions drawn across derivations.`}
              </p>
            </div>
            <button
              type="button"
              onClick={startMixedDrill}
              className="btn-secondary px-3.5 py-2 rounded-xl text-xs"
            >
              New Random Set
            </button>
          </div>

          {mixedQuestions.map((q, idx) => {
            const chosen = mixedAnswers[q.id];
            const isCorrect = mixedSubmitted && chosen === q.correctIndex;
            return (
              <div key={q.id} className="desk-card rounded-2xl p-5 space-y-3">
                <div className="text-sm font-medium desk-text min-w-0">
                  <span className="font-mono desk-text-accent mr-2">Q{idx + 1}.</span>
                  <MarkdownView inline content={q.question} />
                </div>
                <div className="text-[11px] desk-text-muted">{q.derivationTitle} · {q.difficulty}</div>
                <div className="grid sm:grid-cols-2 gap-2">
                  {q.options.map((opt, optIdx) => {
                    const picked = chosen === optIdx;
                    const showRight = mixedSubmitted && optIdx === q.correctIndex;
                    const showWrong = mixedSubmitted && picked && optIdx !== q.correctIndex;
                    return (
                      <button
                        key={optIdx}
                        type="button"
                        disabled={mixedSubmitted}
                        onClick={() => setMixedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                        className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition-colors flex items-start gap-2 ${
                          showRight
                            ? 'border-emerald-500 bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 font-medium'
                            : showWrong
                              ? 'border-red-500 bg-red-500/12 text-red-800 dark:text-red-300 font-medium'
                              : picked
                                ? 'desk-selected font-medium'
                                : 'border-[var(--border-control)] desk-text hover:bg-[var(--surface-subtle)]'
                        }`}
                      >
                        <span className="font-mono opacity-70 shrink-0">{String.fromCharCode(65 + optIdx)}.</span>
                        <span className="min-w-0 flex-1">
                          <MarkdownView inline content={opt} className="!text-inherit" />
                        </span>
                      </button>
                    );
                  })}
                </div>
                {mixedSubmitted && (
                  <div className="pt-2 desk-border-t flex items-start gap-2 text-xs desk-text-secondary">
                    {isCorrect ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                    )}
                    <span className="min-w-0 flex-1">
                      <MarkdownView inline content={q.explanation} className="!text-inherit" />
                    </span>
                  </div>
                )}
              </div>
            );
          })}

          {!mixedSubmitted && mixedQuestions.length > 0 && (
            <button
              type="button"
              onClick={() => setMixedSubmitted(true)}
              className="btn-primary px-5 py-2.5 rounded-xl text-sm"
            >
              Grade Mixed Drill
            </button>
          )}
        </div>
      )}
    </div>
  );
}
