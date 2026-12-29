import { useMemo, useState } from 'react';
import { Check, Download, Edit3, Save, Sparkles, Trash2 } from 'lucide-react';
import { MarkdownView } from '../components/MarkdownView';
import { useStudy } from '../context/StudyContext';
import {
  CBSE_CLASS_12_ACADEMIC_SESSION,
  CLASS_12_SUBJECT_NAMES,
  getClass12ChaptersForSubject,
} from '../data/class12Chapters';
import { buildTopicKey, getTopicGroupsForChapters } from '../data/class12Topics';
import { apiFetch, exportMarkdownAsPdf } from '../lib/api';
import {
  createInitialChapterSelection,
  toggleAllChapters,
  toggleSingleChapter,
  type ChapterSelectionState,
} from '../utils/chapterSelection';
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
  type StudioLengthValue,
  type TopicSelectionState,
} from '../utils/studioSelection';
import { DifficultySelector } from '../components/DifficultySelector';
import {
  DEFAULT_TEST_DIFFICULTY,
  getDifficultyBadgeClasses,
  getTestDifficultyMeta,
  isStudioTestKind,
  type TestDifficulty,
} from '../utils/testDifficulty';
import type { MaterialKind, StudyMaterialItem } from '../types';

const MATERIAL_KINDS: Array<{ value: MaterialKind; label: string }> = [
  { value: 'short_notes', label: 'Short Notes' },
  { value: 'detailed_notes', label: 'Detailed Notes' },
  { value: 'formula_sheet', label: 'Formula Sheet' },
  { value: 'important_questions', label: 'Important Questions' },
  { value: 'mcq_bank', label: 'MCQ Question Bank' },
  { value: 'flashcards', label: 'Flashcards' },
  { value: 'summary', label: 'Chapter Summary' },
  { value: 'mind_map', label: 'Mind Map' },
  { value: 'revision_sheet', label: 'Revision Sheet' },
  { value: 'practice_test', label: 'Practice Test' },
  { value: 'mock_exam', label: 'Mock Exam Paper' },
  { value: 'study_guide', label: 'PDF Study Guide' },
];

export function StudyStudioView() {
  const {
    user,
    profile,
    materials,
    saveMaterial,
    updateMaterial,
    deleteMaterial,
    aiPrefs,
    notify,
    loginWithGoogle,
  } = useStudy();

  const initialSubject = CLASS_12_SUBJECT_NAMES.includes(profile.subjects[0] || '')
    ? (profile.subjects[0] as string)
    : 'Physics';

  const [kind, setKind] = useState<MaterialKind>('short_notes');
  const [subject, setSubject] = useState(initialSubject);
  const [chapterSelection, setChapterSelection] = useState<ChapterSelectionState>(() =>
    createInitialChapterSelection()
  );
  const [topicSelection, setTopicSelection] = useState<TopicSelectionState>(() =>
    createInitialTopicSelection()
  );
  const [length, setLength] = useState<StudioLengthValue>('standard');
  const [testDifficulty, setTestDifficulty] = useState<TestDifficulty>(DEFAULT_TEST_DIFFICULTY);
  const [generating, setGenerating] = useState(false);

  const isTestKind = isStudioTestKind(kind);

  const [activeItem, setActiveItem] = useState<StudyMaterialItem | null>(null);
  const [editing, setEditing] = useState(false);
  const [editContent, setEditContent] = useState('');

  const subjectChapters = useMemo(() => getClass12ChaptersForSubject(subject), [subject]);
  const scope = useMemo(
    () => resolveStudioScope(subject, chapterSelection, topicSelection),
    [subject, chapterSelection, topicSelection]
  );

  const handleSubjectChange = (nextSubject: string) => {
    setSubject(nextSubject);
    // Reset chapter and topic selections cleanly so scopes never mix across subjects
    setChapterSelection(createInitialChapterSelection());
    setTopicSelection(createInitialTopicSelection());
  };

  const handleToggleAllChapters = () => {
    setChapterSelection((prev) => toggleAllChapters(prev));
    setTopicSelection(createInitialTopicSelection());
  };

  const handleToggleChapter = (chapterId: string) => {
    setChapterSelection((prev) => {
      const next = toggleSingleChapter(prev, chapterId, subjectChapters);
      const nextGroups = getTopicGroupsForChapters(
        subjectChapters.filter((c) => next.selectedChapterIds.includes(c.id))
      );
      setTopicSelection((prevTopics) => pruneTopicsForGroups(prevTopics, nextGroups));
      return next;
    });
  };

  const handleGenerate = async () => {
    if (scope.chapterCount === 0) {
      notify(`Select at least one ${subject} chapter or choose All Chapters.`, 'error');
      return;
    }
    if (!scope.allChapters && !scope.allTopics && scope.topicCount === 0) {
      notify('Select at least one topic or choose All Topics.', 'error');
      return;
    }
    if (!user) {
      notify('Sign in with Google to generate study material with AI.', 'error');
      return;
    }
    setGenerating(true);
    try {
      const effectiveDifficulty = isTestKind ? testDifficulty : FIXED_STUDIO_DIFFICULTY;
      const res = await apiFetch<{ text: string; providerName: string; model: string }>('/api/ai/studio', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          studentClass: FIXED_STUDIO_CLASS,
          subject,
          chapter: scope.chapterLabel,
          chapters: scope.chapters,
          allChapters: scope.allChapters,
          topics: scope.selectedTopics,
          allTopics: scope.allTopics,
          difficulty: effectiveDifficulty,
          length,
          language: FIXED_STUDIO_LANGUAGE,
          examType: FIXED_STUDIO_EXAM_FOCUS,
          providerId: aiPrefs.studioModel,
          fallbackEnabled: aiPrefs.fallbackEnabled,
        }),
      });
      const label = MATERIAL_KINDS.find((k) => k.value === kind)?.label || kind;
      const lengthLabel = getStudioLengthLabel(length);
      const titleSuffix =
        !scope.allChapters && !scope.allTopics && scope.selectedTopics.length === 1
          ? ` (${scope.selectedTopics[0].split(' (')[0]})`
          : !scope.allChapters && !scope.allTopics && scope.selectedTopics.length > 1
            ? ` (${scope.selectedTopics.length} topics)`
            : '';
      const saved = await saveMaterial({
        title: `${scope.titlePrefix}${titleSuffix} — ${label}`,
        kind,
        studentClass: FIXED_STUDIO_CLASS,
        subjectName: subject,
        chapterTitle: scope.chapterLabel,
        difficulty: effectiveDifficulty,
        length,
        language: FIXED_STUDIO_LANGUAGE,
        content: res.text,
        provider: res.providerName,
        model: res.model,
      });
      setActiveItem(saved);
      setEditing(false);
      notify(`${lengthLabel} generated and saved to your Study Studio.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Generation failed.', 'error');
    } finally {
      setGenerating(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!activeItem) return;
    await updateMaterial(activeItem.id, { content: editContent });
    setActiveItem({ ...activeItem, content: editContent });
    setEditing(false);
    notify('Changes saved.', 'success');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold desk-text">
            Study Studio
          </h1>
          <p className="text-sm desk-text-secondary mt-1">
            Generate NCERT-aligned Class 12 CBSE notes, formula sheets, flashcards, and practice sets in English — edit inline and export PDFs.
          </p>
        </div>
        {!user && (
          <button
            type="button"
            onClick={() => void loginWithGoogle()}
            className="desk-accent-outline px-4 py-2 text-xs rounded-xl whitespace-nowrap"
          >
            Sign in to generate
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left simplified generator form */}
        <div className="lg:col-span-5 desk-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold desk-text">Create Study Material</h2>
            <span className="desk-badge-accent px-2.5 py-0.5 rounded-full text-[11px] font-semibold whitespace-nowrap">
              Class 12 CBSE · English
            </span>
          </div>

          {/* 1. Material Type */}
          <label className="block">
            <span className="text-xs desk-text-muted">Material Type</span>
            <select
              aria-label="Material Type"
              value={kind}
              onChange={(e) => setKind(e.target.value as MaterialKind)}
              className="desk-input mt-1 w-full text-base sm:text-sm min-h-[42px] px-3 py-2 rounded-xl"
            >
              {MATERIAL_KINDS.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </select>
          </label>

          {/* 2. Subject */}
          <label className="block">
            <span className="text-xs desk-text-muted">Subject</span>
            <select
              aria-label="Subject"
              value={subject}
              onChange={(e) => handleSubjectChange(e.target.value)}
              className="desk-input mt-1 w-full text-base sm:text-sm min-h-[42px] px-3 py-2 rounded-xl"
            >
              {CLASS_12_SUBJECT_NAMES.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </label>

          {/* 3. Chapter Scope (All Chapters or Multi-Select) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs desk-text-muted">
                Chapter Scope ({CBSE_CLASS_12_ACADEMIC_SESSION})
              </span>
              <span className="text-[11px] font-semibold desk-text-accent tabular-nums">
                {chapterSelection.allChapters
                  ? `All ${scope.totalChapters} chapters`
                  : `${scope.chapterCount} of ${scope.totalChapters} selected`}
              </span>
            </div>

            <div className="rounded-xl border border-[var(--border-control)] bg-[var(--surface)] overflow-hidden">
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
                    aria-label="All Chapters"
                    checked={chapterSelection.allChapters}
                    onChange={handleToggleAllChapters}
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

              <div
                className={`max-h-52 overflow-y-auto desk-divider ${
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
                        onChange={() => handleToggleChapter(ch.id)}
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

            {!chapterSelection.allChapters && scope.chapterCount > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5" aria-label="Selected chapters">
                {scope.chapters.map((title) => (
                  <span
                    key={title}
                    className="desk-badge-accent px-2 py-0.5 rounded-full text-[11px] font-medium"
                  >
                    {title}
                  </span>
                ))}
              </div>
            )}

            {!chapterSelection.allChapters && scope.chapterCount === 0 && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Select at least one chapter above, or check All Chapters.
              </p>
            )}
          </div>

          {/* 4. Topic Scope (Subject -> Chapter -> Topics) */}
          {!chapterSelection.allChapters && scope.topicGroups.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs desk-text-muted">Topic Scope</span>
                <span className="text-[11px] font-semibold desk-text-accent tabular-nums">
                  {topicSelection.allTopics
                    ? `All ${scope.totalTopics} topics`
                    : `${scope.topicCount} of ${scope.totalTopics} selected`}
                </span>
              </div>

              <div className="rounded-xl border border-[var(--border-control)] bg-[var(--surface)] overflow-hidden">
                <label
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 cursor-pointer desk-border-b transition-colors ${
                    topicSelection.allTopics
                      ? 'bg-[var(--accent-soft)]'
                      : 'hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <input
                      type="checkbox"
                      aria-label="All Topics"
                      checked={topicSelection.allTopics}
                      onChange={() => setTopicSelection((prev) => toggleAllTopics(prev))}
                      className="desk-checkbox w-4 h-4 rounded shrink-0"
                    />
                    <span className="text-xs font-semibold desk-text">
                      All Topics ({scope.totalTopics})
                    </span>
                  </span>
                  {topicSelection.allTopics && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold desk-text-accent shrink-0">
                      <Check className="w-3 h-3" /> Complete chapter
                    </span>
                  )}
                </label>

                <div
                  className={`max-h-52 overflow-y-auto divide-y divide-[var(--border-soft)] ${
                    topicSelection.allTopics ? 'opacity-55' : ''
                  }`}
                  aria-label="Topics for selected chapters"
                >
                  {scope.topicGroups.map((group) => (
                    <div key={group.chapterId}>
                      <div className="px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide desk-text-muted bg-[var(--surface-subtle)]/70">
                        Ch {group.chapterNumber}. {group.chapterTitle}
                      </div>
                      <div className="desk-divider">
                        {group.topics.map((topicTitle) => {
                          const key = buildTopicKey(group.chapterId, topicTitle);
                          const checked =
                            topicSelection.allTopics ||
                            topicSelection.selectedTopicKeys.includes(key);
                          return (
                            <label
                              key={key}
                              className={`flex items-center gap-2.5 px-3 py-2 text-xs transition-colors ${
                                topicSelection.allTopics
                                  ? 'cursor-not-allowed'
                                  : checked
                                    ? 'bg-[var(--accent-soft)]/70 cursor-pointer'
                                    : 'hover:bg-[var(--surface-subtle)] cursor-pointer'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={topicSelection.allTopics}
                                onChange={() =>
                                  setTopicSelection((prev) =>
                                    toggleSingleTopic(prev, key, scope.validTopicKeys)
                                  )
                                }
                                className="desk-checkbox w-4 h-4 rounded shrink-0"
                              />
                              <span className="min-w-0 flex-1 leading-snug desk-text">
                                {topicTitle}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {!topicSelection.allTopics && scope.topicCount === 0 && (
                <p className="text-[11px] text-amber-700 dark:text-amber-400">
                  Select at least one topic above, or check All Topics.
                </p>
              )}
            </div>
          )}

          {/* 5. Length (Quick Revision / Standard Notes / Detailed Notes) */}
          <fieldset className="space-y-2">
            <legend className="text-xs desk-text-muted mb-1">Material Length</legend>
            <div className="space-y-2">
              {STUDIO_LENGTH_OPTIONS.map((opt) => {
                const selected = length === opt.value;
                return (
                  <label
                    key={opt.value}
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition-colors ${
                      selected
                        ? 'desk-selected'
                        : 'border-[var(--border-control)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="studio-length"
                      value={opt.value}
                      checked={selected}
                      onChange={() => setLength(opt.value)}
                      className="mt-0.5 w-4 h-4 shrink-0"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold desk-text">
                        {opt.label}
                      </span>
                      <span className="block text-[11px] desk-text-secondary leading-snug mt-0.5">
                        {opt.description}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Test-only difficulty selector (shown only for MCQ Bank, Practice Test, Mock Exam Paper) */}
          {isTestKind && (
            <DifficultySelector
              compact
              value={testDifficulty}
              onChange={setTestDifficulty}
              legend="Test Difficulty"
              name="studio-test-difficulty"
            />
          )}

          {/* 6. Generate */}
          <button
            type="button"
            disabled={generating || !scope.canGenerate}
            onClick={() => void handleGenerate()}
            className="btn-primary w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm rounded-xl disabled:opacity-50"
          >
            <Sparkles className="w-4 h-4" />
            {generating ? 'Generating…' : 'Generate & Save Material'}
          </button>
        </div>

        {/* Right preview + saved library */}
        <div className="lg:col-span-7 space-y-5">
          {activeItem ? (
            <div className="desk-card rounded-2xl p-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 desk-border-b mb-4">
                <div>
                  <h2 className="font-display text-lg font-semibold desk-text">
                    {activeItem.title}
                  </h2>
                  <p className="text-xs desk-text-muted mt-0.5 flex flex-wrap items-center gap-2">
                    <span>
                      Class {activeItem.studentClass} · {activeItem.subjectName} · {getStudioLengthLabel(activeItem.length)} · {activeItem.model}
                    </span>
                    {isStudioTestKind(activeItem.kind) && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${getDifficultyBadgeClasses(activeItem.difficulty)}`}
                      >
                        {getTestDifficultyMeta(activeItem.difficulty).label}
                      </span>
                    )}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {editing ? (
                    <button
                      type="button"
                      onClick={() => void handleSaveEdit()}
                      className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-xl"
                    >
                      <Save className="w-3.5 h-3.5" /> Save
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditContent(activeItem.content);
                        setEditing(true);
                      }}
                      className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-xl"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      exportMarkdownAsPdf(
                        activeItem.title,
                        `Class ${activeItem.studentClass} · ${activeItem.subjectName} · ${activeItem.chapterTitle}`,
                        activeItem.content
                      )
                    }
                    className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-xl"
                  >
                    <Download className="w-3.5 h-3.5" /> Export PDF
                  </button>
                </div>
              </div>

              {editing ? (
                <textarea
                  rows={16}
                  value={editContent}
                  onChange={(e) => setEditContent(e.target.value)}
                  className="desk-input w-full font-mono text-base sm:text-xs p-3 rounded-xl"
                />
              ) : (
                <MarkdownView content={activeItem.content} />
              )}
            </div>
          ) : (
            <div className="desk-inset rounded-2xl border-dashed p-10 text-center">
              <p className="text-sm font-medium desk-text">
                Select saved material below or generate a new study guide
              </p>
              <p className="text-xs desk-text-muted mt-1">
                Every generated sheet is saved persistently so you can revise, edit, and export PDFs anytime.
              </p>
            </div>
          )}

          {/* Saved materials list */}
          <div className="desk-card rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 desk-border-b flex items-center justify-between">
              <h3 className="text-sm font-semibold desk-text">Saved Materials ({materials.length})</h3>
            </div>
            {materials.length === 0 ? (
              <div className="p-6 text-xs desk-text-muted text-center">
                No saved notes or guides yet.
              </div>
            ) : (
              <div className="desk-divider">
                {materials.map((item) => (
                  <div
                    key={item.id}
                    className={`px-5 py-3 flex items-center justify-between gap-3 transition-colors ${
                      activeItem?.id === item.id
                        ? 'bg-[var(--accent-soft)]'
                        : 'hover:bg-[var(--surface-subtle)]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveItem(item);
                        setEditing(false);
                      }}
                      className="text-left min-w-0 flex-1"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-medium desk-text truncate">
                          {item.title}
                        </span>
                        {isStudioTestKind(item.kind) && (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap shrink-0 ${getDifficultyBadgeClasses(item.difficulty)}`}
                          >
                            {getTestDifficultyMeta(item.difficulty).label}
                          </span>
                        )}
                      </div>
                      <div className="text-xs desk-text-muted mt-0.5">
                        Class {item.studentClass} · {item.subjectName} · {getStudioLengthLabel(item.length)} · {item.model}
                      </div>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${item.title}`}
                      onClick={() => {
                        if (activeItem?.id === item.id) setActiveItem(null);
                        void deleteMaterial(item.id);
                      }}
                      className="p-1.5 desk-text-muted hover:text-red-600 dark:hover:text-red-400 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
