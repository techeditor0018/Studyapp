import { useState } from 'react';
import { Award, FileSearch, Upload } from 'lucide-react';
import { MarkdownView } from '../components/MarkdownView';
import { useStudy } from '../context/StudyContext';
import { apiFetch, fileToBase64 } from '../lib/api';
import { parseClampedNumber, sanitizeNumericDraft } from '../utils/numericInput';
import { formatBytes } from '../utils/studyLogic';
import type { EvaluationBreakdownItem, StudentClass } from '../types';

export function ExamIntelligenceView() {
  const {
    user,
    profile,
    documents,
    evaluations,
    saveEvaluation,
    aiPrefs,
    notify,
    loginWithGoogle,
  } = useStudy();

  const [tab, setTab] = useState<'intelligence' | 'examiner'>('intelligence');

  // Exam Intelligence state
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [focusQuery, setFocusQuery] = useState('');
  const [subject, setSubject] = useState(profile.subjects[0] || 'Physics');
  const [studentClass, setStudentClass] = useState<StudentClass>(profile.studentClass);
  const [analyzing, setAnalyzing] = useState(false);
  const [report, setReport] = useState('');
  const [reportMeta, setReportMeta] = useState('');

  // Board Examiner state
  const [question, setQuestion] = useState('');
  const [studentAnswer, setStudentAnswer] = useState('');
  const [markingScheme, setMarkingScheme] = useState('');
  const [maxMarksInput, setMaxMarksInput] = useState('5');
  const MAX_MARKS_BOUNDS = { min: 1, max: 20, fallback: 5 };
  const [answerFile, setAnswerFile] = useState<{ name: string; mimeType: string; base64Data: string } | null>(null);
  const [evaluating, setEvaluating] = useState(false);
  const [latestEval, setLatestEval] = useState<{
    estimatedMarks: number;
    maxMarks: number;
    breakdown: EvaluationBreakdownItem[];
    missingKeywords: string[];
    conceptualMistakes: string[];
    improvements: string;
    idealAnswer: string;
    providerName: string;
    model: string;
  } | null>(null);

  const analyzableDocs = documents.filter(
    (d) => d.mimeType === 'application/pdf' || d.mimeType.startsWith('image/')
  );

  const toggleDoc = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : prev.length < 6 ? [...prev, key] : prev
    );
  };

  const handleAnalyze = async () => {
    if (!user) {
      notify('Sign in with Google to run Exam Intelligence.', 'error');
      return;
    }
    if (selectedKeys.length === 0) {
      notify('Select 1 to 6 PDF/image documents from your library.', 'error');
      return;
    }
    setAnalyzing(true);
    setReport('');
    try {
      const res = await apiFetch<{ text: string; providerName: string; model: string }>(
        '/api/ai/exam-intelligence',
        {
          method: 'POST',
          body: JSON.stringify({
            documentKeys: selectedKeys,
            focusQuery: focusQuery.trim(),
            studentClass,
            subject,
            providerId: aiPrefs.pdfModel,
          }),
        }
      );
      setReport(res.text);
      setReportMeta(`${res.providerName} · ${res.model} · ${selectedKeys.length} document(s)`);
      notify('Document analysis complete.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Analysis failed.', 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleEvaluate = async () => {
    if (!user) {
      notify('Sign in with Google to evaluate answers.', 'error');
      return;
    }
    if (!question.trim() || (!studentAnswer.trim() && !answerFile)) {
      notify('Enter the question and either type or attach your answer.', 'error');
      return;
    }
    setEvaluating(true);
    try {
      const maxMarks = parseClampedNumber(maxMarksInput, MAX_MARKS_BOUNDS);
      setMaxMarksInput(String(maxMarks));
      const res = await apiFetch<{
        evaluation: {
          estimatedMarks: number;
          maxMarks: number;
          breakdown: EvaluationBreakdownItem[];
          missingKeywords: string[];
          conceptualMistakes: string[];
          improvements: string;
          idealAnswer: string;
        };
        providerName: string;
        model: string;
      }>('/api/ai/examiner', {
        method: 'POST',
        body: JSON.stringify({
          question: question.trim(),
          studentAnswer: studentAnswer.trim() || 'See attached image/PDF answer sheet.',
          markingScheme: markingScheme.trim(),
          maxMarks,
          studentClass,
          subject,
          providerId: aiPrefs.examinerModel,
          attachments: answerFile
            ? [{
                type: answerFile.mimeType === 'application/pdf' ? 'document' : 'image',
                mimeType: answerFile.mimeType,
                base64Data: answerFile.base64Data,
                name: answerFile.name,
              }]
            : undefined,
        }),
      });
      setLatestEval({ ...res.evaluation, providerName: res.providerName, model: res.model });
      await saveEvaluation({
        question: question.trim(),
        studentAnswer: studentAnswer.trim() || answerFile?.name || '',
        estimatedMarks: res.evaluation.estimatedMarks,
        maxMarks: res.evaluation.maxMarks,
        breakdown: res.evaluation.breakdown,
        missingKeywords: res.evaluation.missingKeywords || [],
        conceptualMistakes: res.evaluation.conceptualMistakes || [],
        improvements: res.evaluation.improvements || '',
        idealAnswer: res.evaluation.idealAnswer || '',
        provider: res.providerName,
        model: res.model,
      });
      notify('Answer evaluated and logged to history.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Evaluation failed.', 'error');
    } finally {
      setEvaluating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold desk-text">
            Exam Intelligence & Board Examiner
          </h1>
          <p className="text-sm desk-text-secondary mt-1">
            Analyze real uploaded or downloaded question papers, or evaluate answers against CBSE marking criteria.
          </p>
        </div>

        <div className="desk-tab-bar inline-flex p-1 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setTab('intelligence')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-lg transition-colors whitespace-nowrap ${
              tab === 'intelligence' ? 'desk-tab-active' : 'desk-tab'
            }`}
          >
            <FileSearch className="w-3.5 h-3.5" />
            Paper Analysis
          </button>
          <button
            type="button"
            onClick={() => setTab('examiner')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-lg transition-colors whitespace-nowrap ${
              tab === 'examiner' ? 'desk-tab-active' : 'desk-tab'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            Board Examiner
          </button>
        </div>
      </div>

      {!user && (
        <div className="desk-notice-warn rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <span>Sign in with Google to analyze your library PDFs or grade answers with AI.</span>
          <button
            type="button"
            onClick={() => void loginWithGoogle()}
            className="btn-primary px-3 py-1.5 rounded-lg text-xs whitespace-nowrap"
          >
            Sign in
          </button>
        </div>
      )}

      {tab === 'intelligence' ? (
        <div className="space-y-5">
          <div className="desk-card rounded-2xl p-5 space-y-4">
            <div className="grid sm:grid-cols-3 gap-3">
              <label className="block">
                <span className="text-xs desk-text-muted">Class</span>
                <select
                  value={studentClass}
                  onChange={(e) => setStudentClass(e.target.value as StudentClass)}
                  className="desk-input mt-1 w-full text-base sm:text-sm min-h-[42px] px-3 py-2 rounded-lg"
                >
                  {(['9', '10', '11', '12'] as StudentClass[]).map((c) => (
                    <option key={c} value={c}>Class {c}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs desk-text-muted">Subject</span>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="desk-input mt-1 w-full text-base sm:text-sm min-h-[42px] px-3 py-2 rounded-lg"
                />
              </label>
              <label className="block">
                <span className="text-xs desk-text-muted">Focus Query (optional)</span>
                <input
                  type="text"
                  value={focusQuery}
                  onChange={(e) => setFocusQuery(e.target.value)}
                  placeholder="e.g., Find repeated derivations"
                  className="desk-input mt-1 w-full text-base sm:text-sm min-h-[42px] px-3 py-2 rounded-lg"
                />
              </label>
            </div>

            <div>
              <div className="text-xs desk-text-muted mb-2">
                Select up to 6 PDFs or paper images from your Library ({selectedKeys.length} selected)
              </div>
              {analyzableDocs.length === 0 ? (
                <div className="p-6 text-center text-xs desk-text-muted border border-dashed border-[var(--border-control)] rounded-xl">
                  No PDFs or images found in your library. Upload question papers in My Library or download verified CBSE papers in Paper Hunter.
                </div>
              ) : (
                <div className="grid sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto">
                  {analyzableDocs.map((d) => (
                    <label
                      key={d.id}
                      className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer text-xs transition-colors ${
                        selectedKeys.includes(d.storageKey)
                          ? 'desk-selected'
                          : 'border-[var(--border-soft)] hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedKeys.includes(d.storageKey)}
                        onChange={() => toggleDoc(d.storageKey)}
                        className="desk-checkbox mt-0.5 rounded"
                      />
                      <div className="min-w-0">
                        <div className="font-medium truncate desk-text">{d.title}</div>
                        <div className="desk-text-muted mt-0.5 tabular-nums">
                          {d.subjectName} · {d.paperType} · {formatBytes(d.sizeBytes)}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={analyzing || selectedKeys.length === 0}
              onClick={() => void handleAnalyze()}
              className="btn-primary px-5 py-2.5 text-sm rounded-xl disabled:opacity-45"
            >
              {analyzing ? 'Analyzing real paper content…' : 'Run Exam Intelligence Report'}
            </button>
          </div>

          {report && (
            <div className="desk-card rounded-2xl p-6">
              <div className="text-xs desk-text-muted mb-3 pb-3 desk-border-b">
                {reportMeta} · Historical observations are separated from AI recommendations (not exam guarantees).
              </div>
              <MarkdownView content={report} />
            </div>
          )}
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 desk-card rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold desk-text">Submit Answer for Evaluation</h2>
              <span className="text-xs desk-text-muted">AI estimate · Not official CBSE marks</span>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="col-span-2 block">
                <span className="text-xs desk-text-muted">Subject</span>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="desk-input mt-1 w-full text-base sm:text-sm min-h-[42px] px-3 py-2 rounded-lg"
                />
              </label>
              <label className="block">
                <span className="text-xs desk-text-muted">Max Marks</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  enterKeyHint="next"
                  autoComplete="off"
                  aria-label="Max Marks"
                  value={maxMarksInput}
                  onChange={(e) => setMaxMarksInput(sanitizeNumericDraft(e.target.value))}
                  onBlur={() =>
                    setMaxMarksInput(String(parseClampedNumber(maxMarksInput, MAX_MARKS_BOUNDS)))
                  }
                  placeholder="5"
                  className="desk-input mt-1 w-full text-base sm:text-sm min-h-[42px] px-3 py-2 rounded-lg tabular-nums"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-xs desk-text-muted">Question</span>
              <textarea
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Paste the CBSE question here…"
                className="desk-input mt-1 w-full text-base sm:text-sm px-3 py-2 rounded-lg"
              />
            </label>

            <label className="block">
              <span className="text-xs desk-text-muted">Marking Scheme (optional)</span>
              <textarea
                rows={2}
                value={markingScheme}
                onChange={(e) => setMarkingScheme(e.target.value)}
                placeholder="Paste key rubric points if available…"
                className="desk-input mt-1 w-full text-base sm:text-sm px-3 py-2 rounded-lg"
              />
            </label>

            <label className="block">
              <span className="text-xs desk-text-muted">Your Answer (text or attach photo/PDF)</span>
              <textarea
                rows={5}
                value={studentAnswer}
                onChange={(e) => setStudentAnswer(e.target.value)}
                placeholder="Write your board-exam answer…"
                className="desk-input mt-1 w-full text-base sm:text-sm px-3 py-2 rounded-lg"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {answerFile ? answerFile.name : 'Attach handwritten image/PDF'}
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const base64Data = await fileToBase64(file);
                    setAnswerFile({ name: file.name, mimeType: file.type, base64Data });
                  }}
                />
              </label>

              <button
                type="button"
                disabled={evaluating}
                onClick={() => void handleEvaluate()}
                className="btn-primary px-5 py-2 text-sm rounded-xl disabled:opacity-45"
              >
                {evaluating ? 'Evaluating…' : 'Evaluate Answer'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            {latestEval ? (
              <div className="desk-card rounded-2xl p-5 space-y-4">
                <div className="flex items-end justify-between desk-border-b pb-3">
                  <div>
                    <div className="text-xs desk-text-muted">Estimated Score (AI Evaluation — Not Official)</div>
                    <div className="font-mono tabular-nums text-3xl font-semibold desk-text mt-0.5">
                      {latestEval.estimatedMarks} / {latestEval.maxMarks}
                    </div>
                  </div>
                  <div className="text-xs desk-text-muted text-right">
                    {latestEval.providerName} · {latestEval.model}
                  </div>
                </div>

                {latestEval.breakdown?.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold desk-text-secondary">Marking Breakdown</h3>
                    {latestEval.breakdown.map((b, i) => (
                      <div key={i} className="text-xs flex items-start justify-between gap-3 py-1.5 desk-border-b">
                        <div className="min-w-0 flex-1">
                          <div className="font-medium desk-text">
                            <MarkdownView inline content={b.criterion} />
                          </div>
                          <div className="desk-text-muted mt-0.5">
                            <MarkdownView inline content={b.comment} className="!text-inherit" />
                          </div>
                        </div>
                        <span className="font-mono tabular-nums font-medium shrink-0 desk-text">{b.awarded}/{b.outOf}</span>
                      </div>
                    ))}
                  </div>
                )}

                {latestEval.missingKeywords?.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-amber-700 dark:text-amber-400 mb-1">Missing Keywords</h3>
                    <p className="text-xs desk-text-secondary">
                      {latestEval.missingKeywords.join(' · ')}
                    </p>
                  </div>
                )}

                {latestEval.conceptualMistakes?.length > 0 && (
                  <div>
                    <h3 className="text-xs font-semibold text-red-700 dark:text-red-400 mb-1">Conceptual Mistakes</h3>
                    <ul className="text-xs list-disc ml-4 space-y-0.5 desk-text-secondary">
                      {latestEval.conceptualMistakes.map((m, i) => (
                        <li key={i}>
                          <MarkdownView inline content={m} className="!text-inherit" />
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div>
                  <h3 className="text-xs font-semibold desk-text-secondary mb-1">How to Improve</h3>
                  <div className="text-xs desk-text-secondary leading-relaxed">
                    <MarkdownView content={latestEval.improvements} className="text-xs desk-text-secondary" />
                  </div>
                </div>

                <div className="pt-3 desk-border-t">
                  <h3 className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 mb-1.5">Ideal Board-Style Answer</h3>
                  <MarkdownView content={latestEval.idealAnswer} />
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--border-control)] p-8 text-center text-xs desk-text-muted">
                Evaluated answers will display a step-wise estimated marking breakdown, missing CBSE keywords, and an ideal answer here.
              </div>
            )}

            {evaluations.length > 0 && (
              <div className="desk-card rounded-2xl p-4 space-y-2">
                <h3 className="text-xs font-semibold desk-text">Recent Evaluations ({evaluations.length})</h3>
                <div className="desk-divider">
                  {evaluations.slice(0, 5).map((ev) => (
                    <div key={ev.id} className="py-2 text-xs flex items-center justify-between gap-3">
                      <span className="truncate desk-text-secondary min-w-0 flex-1">
                        <MarkdownView inline content={ev.question} className="!text-inherit" />
                      </span>
                      <span className="font-mono tabular-nums font-medium shrink-0 desk-text">
                        {ev.estimatedMarks}/{ev.maxMarks} (est.)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
