import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, RotateCcw, Sparkles, Trash2, Upload } from 'lucide-react';
import { MarkdownView } from '../components/MarkdownView';
import { CLASS_12_PCM_SYLLABUS } from '../data/cbseSyllabus';
import { useStudy } from '../context/StudyContext';
import { apiFetch, fileToBase64 } from '../lib/api';
import {
  calculateCompletionPercent,
  computeNextRevision,
  detectChaptersNeedingRevision,
} from '../utils/studyLogic';
import {
  decodeTestTypeAndDifficulty,
  getTestDifficultyMeta,
} from '../utils/testDifficulty';
import type { ChapterStatus, MistakeCategory, StudentClass } from '../types';

export function ProgressView() {
  const {
    user,
    profile,
    theme,
    chapters,
    addChapter,
    updateChapter,
    deleteChapter,
    importChaptersBatch,
    sessions,
    testAttempts,
    mistakes,
    addMistake,
    updateMistake,
    deleteMistake,
    setActiveNav,
    notify,
    loginWithGoogle,
  } = useStudy();

  const [tab, setTab] = useState<'analytics' | 'syllabus' | 'mistakes' | 'concept_lab'>('analytics');

  // Keep void reference to preserve hook destructuring compatibility if needed
  void addChapter;

  // Syllabus Scanner state
  const [scanText, setScanText] = useState('');
  const [scanSubject, setScanSubject] = useState(profile.subjects[0] || 'Physics');
  const [scanClass, setScanClass] = useState<StudentClass>(profile.studentClass);
  const [scanFile, setScanFile] = useState<{ name: string; mimeType: string; base64Data: string } | null>(null);
  const [scanning, setScanning] = useState(false);

  // Mistake form
  const [mQuestion, setMQuestion] = useState('');
  const [mStudentAns, setMStudentAns] = useState('');
  const [mCorrectAns, setMCorrectAns] = useState('');
  const [mTopic, setMTopic] = useState('');
  const [mSubject, setMSubject] = useState(profile.subjects[0] || 'Physics');
  const [mCategory, setMCategory] = useState<MistakeCategory>('conceptual');

  // Concept Lab interactive physics parameters
  const [incidentAngleDeg, setIncidentAngleDeg] = useState(42);
  const [refractiveIndex, setRefractiveIndex] = useState(1.52);
  const [freqScale, setFreqScale] = useState(1);

  // Theme-aware chart & physics diagram palette (Forest Green + warm Ochre)
  const isDark = theme === 'dark';
  const primaryStroke = isDark ? '#4E8B6B' : '#2E5A44';
  const ochreStroke = isDark ? '#D8A657' : '#C88F3B';
  const axisColor = isDark ? '#989C95' : '#6D746F';
  const tooltipStyle = {
    background: '#232624',
    border: '1px solid #313732',
    borderRadius: 10,
    color: '#F8F5EF',
    fontSize: 12,
  };

  // Derived real analytics
  const completedChapters = chapters.filter((c) => c.status === 'completed').length;
  const syllabusPct = calculateCompletionPercent(completedChapters, chapters.length);
  const forgettingAlerts = detectChaptersNeedingRevision(chapters);

  const studyTrend = useMemo(() => {
    const byDay = new Map<string, number>();
    for (const s of sessions) {
      if (!s.completed) continue;
      const day = s.startedAt.slice(0, 10);
      byDay.set(day, (byDay.get(day) || 0) + s.durationSec / 60);
    }
    return Array.from(byDay.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-10)
      .map(([date, minutes]) => ({ date: date.slice(5), minutes: Math.round(minutes) }));
  }, [sessions]);

  const testChart = testAttempts
    .slice(0, 8)
    .reverse()
    .map((t, i) => {
      const { difficulty } = decodeTestTypeAndDifficulty(t.testType);
      return {
        name: difficulty ? `#${i + 1} (${getTestDifficultyMeta(difficulty).label})` : `#${i + 1}`,
        accuracy: Math.round((t.score / Math.max(1, t.maxScore)) * 100),
        title: t.title,
      };
    });

  // Physics: Snell's law refraction & sine wave plot
  const sinR = Math.sin((incidentAngleDeg * Math.PI) / 180) / refractiveIndex;
  const tirOccurs = Math.abs(sinR) > 1;
  const refractedDeg = tirOccurs ? null : (Math.asin(sinR) * 180) / Math.PI;
  const waveData = useMemo(
    () =>
      Array.from({ length: 40 }, (_, i) => {
        const x = i * 0.25;
        return {
          x: x.toFixed(1),
          y: Number(Math.sin(x * freqScale).toFixed(3)),
          dy: Number((freqScale * Math.cos(x * freqScale)).toFixed(3)),
        };
      }),
    [freqScale]
  );

  const handleScanSyllabus = async () => {
    if (!user) {
      notify('Sign in with Google to extract chapters from a syllabus PDF/image.', 'error');
      return;
    }
    if (!scanText.trim() && !scanFile) {
      notify('Upload a syllabus PDF/image or paste syllabus text first.', 'error');
      return;
    }
    setScanning(true);
    try {
      const res = await apiFetch<{
        chapters: Array<{ title: string; unit: string; weightage: number; topics: string[] }>;
      }>('/api/ai/syllabus-scan', {
        method: 'POST',
        body: JSON.stringify({
          studentClass: scanClass,
          subject: scanSubject,
          rawText: scanText.trim(),
          attachments: scanFile
            ? [{
                type: scanFile.mimeType === 'application/pdf' ? 'document' : 'image',
                mimeType: scanFile.mimeType,
                base64Data: scanFile.base64Data,
                name: scanFile.name,
              }]
            : undefined,
        }),
      });
      const added = await importChaptersBatch(
        (res.chapters || []).map((ch) => ({
          subjectName: scanSubject,
          title: ch.title,
          unit: ch.unit || '',
          weightage: Number(ch.weightage) || 0,
          status: 'not_started',
          confidence: 0,
          lastRevisedAt: '',
          nextReviewAt: '',
          repetitions: 0,
          intervalDays: 0,
          topics: ch.topics || [],
        }))
      );
      setScanText('');
      setScanFile(null);
      notify(`Extracted and added ${added} chapter(s) to your checklist.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Syllabus scan failed.', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleMarkRevised = async (id: string, quality: number, reps: number, intervalDays: number) => {
    const next = computeNextRevision({ repetitions: reps, intervalDays }, quality);
    await updateChapter(id, {
      ...next,
      confidence: quality,
      status: quality >= 4 ? 'completed' : 'needs_revision',
    });
    notify(`Next revision scheduled in ${next.intervalDays} day(s).`, 'success');
  };

  const handleAddMistake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mQuestion.trim()) return;
    const rev = computeNextRevision({ repetitions: 0, intervalDays: 0 }, 1);
    await addMistake({
      question: mQuestion.trim(),
      studentAnswer: mStudentAns.trim(),
      correctAnswer: mCorrectAns.trim(),
      explanation: '',
      topic: mTopic.trim() || 'General',
      chapterTitle: '',
      subjectName: mSubject,
      category: mCategory,
      revisedCount: 0,
      lastRevisedAt: rev.lastRevisedAt,
      nextReviewAt: rev.nextReviewAt,
    });
    setMQuestion('');
    setMStudentAns('');
    setMCorrectAns('');
    setMTopic('');
    notify('Saved to Mistake Notebook.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold desk-text">
            Progress, Syllabus & Concept Lab
          </h1>
          <p className="text-sm desk-text-secondary mt-1">
            Real analytics from your own logged activity, spaced-repetition revision alerts, Mistake Notebook, and interactive visual labs.
          </p>
        </div>

        <div className="desk-tab-bar inline-flex flex-wrap p-1 rounded-xl shrink-0">
          {[
            { id: 'analytics' as const, label: 'Progress' },
            { id: 'syllabus' as const, label: 'Syllabus & Scanner' },
            { id: 'mistakes' as const, label: `Mistakes (${mistakes.length})` },
            { id: 'concept_lab' as const, label: 'Concept Lab' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs rounded-lg whitespace-nowrap transition-colors ${
                tab === item.id ? 'desk-tab-active' : 'desk-tab'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'analytics' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="desk-card rounded-2xl p-5">
              <div className="text-xs desk-text-muted">Total Study Hours</div>
              <div className="font-mono tabular-nums text-2xl font-semibold mt-1.5 desk-text">
                {(sessions.reduce((a, s) => a + (s.completed ? s.durationSec : 0), 0) / 3600).toFixed(1)}h
              </div>
            </div>
            <div className="desk-card rounded-2xl p-5">
              <div className="text-xs desk-text-muted">Chapters Completed</div>
              <div className="font-mono tabular-nums text-2xl font-semibold mt-1.5 desk-text">
                {completedChapters}/{chapters.length} ({syllabusPct}%)
              </div>
            </div>
            <div className="desk-card rounded-2xl p-5">
              <div className="text-xs desk-text-muted">Revision Due</div>
              <div className="font-mono tabular-nums text-2xl font-semibold mt-1.5 desk-text-ochre">
                {forgettingAlerts.length}
              </div>
            </div>
            <div className="desk-card rounded-2xl p-5">
              <div className="text-xs desk-text-muted">Tests Completed</div>
              <div className="font-mono tabular-nums text-2xl font-semibold mt-1.5 desk-text">
                {testAttempts.length}
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            <div className="desk-card rounded-2xl p-5">
              <h2 className="text-sm font-semibold mb-4 desk-text">Daily Study Trend (Minutes)</h2>
              {studyTrend.length === 0 ? (
                <div className="h-52 flex items-center justify-center text-xs desk-text-muted">
                  Log sessions in Focus Center to visualize your real trend.
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={studyTrend}>
                      <XAxis dataKey="date" stroke={axisColor} fontSize={12} />
                      <YAxis stroke={axisColor} fontSize={12} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Area
                        type="monotone"
                        dataKey="minutes"
                        stroke={primaryStroke}
                        fill={primaryStroke}
                        fillOpacity={0.18}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className="desk-card rounded-2xl p-5">
              <h2 className="text-sm font-semibold mb-4 desk-text">Exam Accuracy History (%)</h2>
              {testChart.length === 0 ? (
                <div className="h-52 flex items-center justify-center text-xs desk-text-muted">
                  Complete a mock exam in Exam Simulator to track score trends.
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={testChart}>
                      <XAxis dataKey="name" stroke={axisColor} fontSize={12} />
                      <YAxis domain={[0, 100]} stroke={axisColor} fontSize={12} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="accuracy" fill={ochreStroke} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          {/* Forgetting Detector / Weakness Hunter */}
          <div className="desk-card rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold flex items-center gap-2 desk-text">
                <RotateCcw className="w-4 h-4 desk-text-ochre" />
                Forgetting Detector & Weakness Hunter
              </h2>
              <button
                type="button"
                onClick={() => setActiveNav('exam_simulator')}
                className="text-xs desk-accent-link"
              >
                Launch Mistake Drill
              </button>
            </div>
            {forgettingAlerts.length === 0 ? (
              <p className="text-xs desk-text-muted">No overdue chapters right now. Confidence ratings and review dates populate this queue automatically.</p>
            ) : (
              <div className="desk-divider">
                {forgettingAlerts.map((ch) => (
                  <div key={ch.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-medium desk-text">{ch.title}</div>
                      <div className="desk-text-muted mt-0.5">{ch.subjectName} · Confidence {ch.confidence}/5 · Interval {ch.intervalDays}d</div>
                    </div>
                    <div className="flex gap-1.5">
                      {[
                        { label: 'Hard (1d)', q: 2 },
                        { label: 'Good', q: 3 },
                        { label: 'Mastered', q: 5 },
                      ].map((btn) => (
                        <button
                          key={btn.label}
                          type="button"
                          onClick={() => void handleMarkRevised(ch.id, btn.q, ch.repetitions, ch.intervalDays)}
                          className="btn-secondary px-2.5 py-1 rounded-lg text-xs"
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'syllabus' && (
        <div className="space-y-5">
          {/* Syllabus Scanner */}
          <div className="desk-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold desk-text">Syllabus Scanner</h2>
                <p className="text-xs desk-text-muted mt-0.5">Upload a PDF/image syllabus or paste text to extract a structured checklist.</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  const count = await importChaptersBatch(
                    CLASS_12_PCM_SYLLABUS.map((c) => ({
                      ...c,
                      status: 'not_started',
                      confidence: 0,
                      lastRevisedAt: '',
                      nextReviewAt: '',
                      repetitions: 0,
                      intervalDays: 0,
                    }))
                  );
                  notify(`Imported ${count} Class 12 PCM chapters.`, 'success');
                }}
                className="desk-accent-outline px-3.5 py-1.5 text-xs rounded-xl"
              >
                Import Class 12 PCM Template
              </button>
            </div>

            {!user && (
              <div className="desk-notice-warn rounded-xl px-3.5 py-2.5 text-xs flex items-center justify-between gap-2">
                <span>Sign in with Google to use AI PDF/image syllabus extraction.</span>
                <button type="button" onClick={() => void loginWithGoogle()} className="underline font-semibold">Sign in</button>
              </div>
            )}

            <div className="grid sm:grid-cols-3 gap-3">
              <select
                value={scanClass}
                onChange={(e) => setScanClass(e.target.value as StudentClass)}
                className="desk-input text-xs px-3 py-2 rounded-lg"
              >
                {(['9', '10', '11', '12'] as StudentClass[]).map((c) => <option key={c} value={c}>Class {c}</option>)}
              </select>
              <input
                type="text"
                value={scanSubject}
                onChange={(e) => setScanSubject(e.target.value)}
                placeholder="Subject"
                className="desk-input text-xs px-3 py-2 rounded-lg"
              />
              <label className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {scanFile ? scanFile.name : 'Attach PDF / Image'}
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    setScanFile({ name: f.name, mimeType: f.type, base64Data: await fileToBase64(f) });
                  }}
                />
              </label>
            </div>

            <textarea
              rows={3}
              value={scanText}
              onChange={(e) => setScanText(e.target.value)}
              placeholder="Or paste raw CBSE syllabus text here…"
              className="desk-input w-full text-xs p-3 rounded-lg"
            />

            <button
              type="button"
              disabled={scanning}
              onClick={() => void handleScanSyllabus()}
              className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-xl disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {scanning ? 'Extracting chapters…' : 'Extract Syllabus Checklist'}
            </button>
          </div>

          {/* Checklist table */}
          <div className="desk-card rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 desk-border-b flex items-center justify-between">
              <h3 className="text-sm font-semibold desk-text">Syllabus Checklist ({completedChapters}/{chapters.length} · {syllabusPct}%)</h3>
            </div>
            {chapters.length === 0 ? (
              <div className="p-8 text-center text-xs desk-text-muted">
                No chapters added yet. Import the Class 12 PCM template or scan your syllabus PDF above.
              </div>
            ) : (
              <div className="desk-divider max-h-[500px] overflow-y-auto">
                {chapters.map((ch) => (
                  <div key={ch.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-sm desk-text truncate">{ch.title}</div>
                      <div className="desk-text-muted mt-0.5 tabular-nums">
                        {ch.subjectName} {ch.unit ? `· ${ch.unit}` : ''} {ch.weightage > 0 ? `· ${ch.weightage} marks` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        aria-label={`Status for ${ch.title}`}
                        value={ch.status}
                        onChange={(e) => void updateChapter(ch.id, { status: e.target.value as ChapterStatus })}
                        className="desk-input px-2 py-1 rounded-lg text-xs"
                      >
                        <option value="not_started">Not Started</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                        <option value="needs_revision">Needs Revision</option>
                      </select>
                      <button
                        type="button"
                        aria-label={`Mark ${ch.title} revised`}
                        onClick={() => void handleMarkRevised(ch.id, 4, ch.repetitions, ch.intervalDays)}
                        className="btn-secondary px-2 py-1 rounded-lg text-xs"
                      >
                        Revised
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${ch.title}`}
                        onClick={() => void deleteChapter(ch.id)}
                        className="p-1 desk-text-muted hover:text-red-600 dark:hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'mistakes' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={(e) => void handleAddMistake(e)}
            className="lg:col-span-4 desk-card rounded-2xl p-5 space-y-3"
          >
            <h2 className="text-sm font-semibold desk-text">Log Mistake Manually</h2>
            <textarea
              required
              rows={2}
              placeholder="Original question"
              value={mQuestion}
              onChange={(e) => setMQuestion(e.target.value)}
              className="desk-input w-full text-xs p-2.5 rounded-lg"
            />
            <input
              type="text"
              placeholder="Your answer"
              value={mStudentAns}
              onChange={(e) => setMStudentAns(e.target.value)}
              className="desk-input w-full text-xs px-2.5 py-2 rounded-lg"
            />
            <input
              type="text"
              placeholder="Correct answer"
              value={mCorrectAns}
              onChange={(e) => setMCorrectAns(e.target.value)}
              className="desk-input w-full text-xs px-2.5 py-2 rounded-lg"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Topic"
                value={mTopic}
                onChange={(e) => setMTopic(e.target.value)}
                className="desk-input text-xs px-2.5 py-2 rounded-lg"
              />
              <select
                value={mSubject}
                onChange={(e) => setMSubject(e.target.value)}
                className="desk-input text-xs px-2 py-2 rounded-lg"
              >
                {['Physics', 'Chemistry', 'Mathematics', 'English Core', 'Computer Science'].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <select
              value={mCategory}
              onChange={(e) => setMCategory(e.target.value as MistakeCategory)}
              className="desk-input w-full text-xs px-2.5 py-2 rounded-lg"
            >
              <option value="conceptual">Conceptual Gap</option>
              <option value="calculation">Calculation Error</option>
              <option value="formula">Formula Recall</option>
              <option value="keyword">Missing Keyword</option>
              <option value="silly">Silly Mistake</option>
              <option value="time_pressure">Time Pressure</option>
            </select>
            <button
              type="submit"
              className="btn-primary w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs rounded-xl"
            >
              <Plus className="w-3.5 h-3.5" /> Save Mistake
            </button>
          </form>

          <div className="lg:col-span-8 desk-card rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 desk-border-b">
              <h2 className="text-sm font-semibold desk-text">Mistake Notebook ({mistakes.length})</h2>
            </div>
            {mistakes.length === 0 ? (
              <div className="p-8 text-center text-xs desk-text-muted">
                Mistakes from Exam Simulator or manual entries appear here for spaced revision.
              </div>
            ) : (
              <div className="desk-divider">
                {mistakes.map((m) => (
                  <div key={m.id} className="p-5 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-3">
                      <div className="font-medium text-sm desk-text min-w-0 flex-1">
                        <MarkdownView content={m.question} className="text-sm font-medium" />
                      </div>
                      <button
                        type="button"
                        aria-label="Delete mistake"
                        onClick={() => void deleteMistake(m.id)}
                        className="desk-text-muted hover:text-red-600 dark:hover:text-red-400 shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="desk-text-muted">
                      {m.subjectName} · {m.topic} · {m.category.replace(/_/g, ' ')} · Revised {m.revisedCount}×
                    </div>
                    {m.studentAnswer && (
                      <div className="desk-text-secondary">
                        Your answer:{' '}
                        <span className="text-red-600 dark:text-red-400">
                          <MarkdownView inline content={m.studentAnswer} className="!text-inherit" />
                        </span>
                      </div>
                    )}
                    {m.correctAnswer && (
                      <div className="desk-text-secondary">
                        Correct:{' '}
                        <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                          <MarkdownView inline content={m.correctAnswer} className="!text-inherit" />
                        </span>
                      </div>
                    )}
                    {m.explanation && (
                      <div className="desk-text-secondary">
                        <MarkdownView content={m.explanation} className="text-xs desk-text-secondary" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const rev = computeNextRevision({ repetitions: m.revisedCount, intervalDays: 3 }, 4);
                        void updateMistake(m.id, {
                          revisedCount: m.revisedCount + 1,
                          lastRevisedAt: rev.lastRevisedAt,
                          nextReviewAt: rev.nextReviewAt,
                        });
                        notify(`Marked revised (next review in ${rev.intervalDays}d).`, 'success');
                      }}
                      className="btn-secondary mt-1 px-2.5 py-1 rounded-lg text-xs"
                    >
                      Mark Revised
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'concept_lab' && (
        <div className="space-y-6">
          {/* Flat Warm Ivory banner matching Dashboard aesthetic */}
          <div className="desk-banner-surface rounded-2xl p-6">
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase tracking-wide desk-text-accent mb-1">
                Interactive PCM Demonstrations
              </p>
              <h2 className="font-display text-2xl font-semibold desk-text">Concept Lab</h2>
              <p className="text-xs desk-text-secondary mt-1 leading-relaxed">
                Adjust physical parameters in real time to observe Snell’s Law refraction, total internal reflection, and calculus derivative curves.
              </p>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            {/* Snell's Law Interactive Sandbox */}
            <div className="desk-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold desk-text">Physics · Snell’s Law Refraction (n₁ sin i = n₂ sin r)</h3>
                <span className={`font-mono text-xs tabular-nums font-semibold ${tirOccurs ? 'text-red-600 dark:text-red-400' : 'desk-text-accent'}`}>
                  {tirOccurs ? 'TIR' : `r = ${refractedDeg!.toFixed(1)}°`}
                </span>
              </div>

              <svg
                viewBox="0 0 320 200"
                className="w-full h-52 rounded-xl border border-[var(--border-soft)]"
                style={{ background: isDark ? '#161917' : '#F1ECE3' }}
              >
                {/* Denser medium */}
                <rect
                  x="0"
                  y="100"
                  width="320"
                  height="100"
                  fill={isDark ? '#232A25' : '#E5E0D5'}
                />
                {/* Interface & Normal */}
                <line
                  x1="0"
                  y1="100"
                  x2="320"
                  y2="100"
                  stroke={isDark ? '#4A524C' : '#9B9486'}
                  strokeWidth="1.2"
                />
                <line
                  x1="160"
                  y1="10"
                  x2="160"
                  y2="190"
                  stroke={isDark ? '#6D746F' : '#8A8376'}
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
                {/* Incident (Forest Green) & Refracted (warm Ochre; red on TIR) */}
                {(() => {
                  const radI = (incidentAngleDeg * Math.PI) / 180;
                  const ix = 160 - Math.sin(radI) * 85;
                  const iy = 100 - Math.cos(radI) * 85;
                  const radR = refractedDeg !== null ? (refractedDeg * Math.PI) / 180 : radI;
                  const rx = 160 + Math.sin(radR) * 85;
                  const ry = tirOccurs ? 100 - Math.cos(radR) * 85 : 100 + Math.cos(radR) * 85;
                  return (
                    <>
                      <line x1={ix} y1={iy} x2="160" y2="100" stroke={primaryStroke} strokeWidth="2.5" />
                      <line
                        x1="160"
                        y1="100"
                        x2={rx}
                        y2={ry}
                        stroke={tirOccurs ? '#DC2626' : ochreStroke}
                        strokeWidth="2.5"
                      />
                      <circle cx="160" cy="100" r="3.5" fill={isDark ? '#EFECE6' : '#232624'} />
                    </>
                  );
                })()}
                <text x="12" y="24" fill={isDark ? '#C9C6BE' : '#4B524D'} fontSize="11" fontFamily="monospace">
                  Air (n₁ = 1.00)
                </text>
                <text x="12" y="184" fill={isDark ? '#D7EBDF' : '#1F4432'} fontSize="11" fontFamily="monospace">
                  Glass / Medium (n₂ = {refractiveIndex.toFixed(2)})
                </text>
              </svg>

              <div className="space-y-3 text-xs">
                <label className="block">
                  <div className="flex justify-between mb-1 desk-text-secondary">
                    <span>Angle of Incidence (i)</span>
                    <span className="font-mono tabular-nums desk-text">{incidentAngleDeg}°</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={85}
                    value={incidentAngleDeg}
                    onChange={(e) => setIncidentAngleDeg(Number(e.target.value))}
                    className="desk-slider w-full"
                  />
                </label>

                <label className="block">
                  <div className="flex justify-between mb-1 desk-text-secondary">
                    <span>Refractive Index (n₂)</span>
                    <span className="font-mono tabular-nums desk-text">{refractiveIndex.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={1.0}
                    max={2.4}
                    step={0.02}
                    value={refractiveIndex}
                    onChange={(e) => setRefractiveIndex(Number(e.target.value))}
                    className="desk-slider-ochre w-full"
                  />
                </label>
              </div>
            </div>

            {/* Calculus Function & Derivative Plot */}
            <div className="desk-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold desk-text">Maths · f(x) = sin(kx) & f'(x) = k·cos(kx)</h3>
                <span className="font-mono text-xs tabular-nums font-semibold desk-text-ochre">k = {freqScale.toFixed(1)}</span>
              </div>

              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={waveData}>
                    <XAxis dataKey="x" stroke={axisColor} fontSize={11} />
                    <YAxis stroke={axisColor} fontSize={11} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Line type="monotone" dataKey="y" stroke={primaryStroke} dot={false} strokeWidth={2} name="sin(kx)" />
                    <Line type="monotone" dataKey="dy" stroke={ochreStroke} dot={false} strokeWidth={2} name="k·cos(kx)" />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <label className="block text-xs">
                <div className="flex justify-between mb-1 desk-text-secondary">
                  <span>Frequency Constant (k)</span>
                  <span className="font-mono tabular-nums desk-text">{freqScale.toFixed(1)} rad/unit</span>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={3.0}
                  step={0.1}
                  value={freqScale}
                  onChange={(e) => setFreqScale(Number(e.target.value))}
                  className="desk-slider-ochre w-full"
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
