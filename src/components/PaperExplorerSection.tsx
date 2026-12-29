import React from 'react';
import {
  Atom,
  BookOpen,
  Calculator,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  FileArchive,
  FileText,
  FlaskConical,
  FolderPlus,
  Library,
  Search,
  ShieldCheck,
} from 'lucide-react';
import type { CatalogPaper, PaperCategory } from '../data/cbsePapersCatalog';
import {
  ALL_SETS_VALUE,
  EXPLORER_SUBJECTS,
  PAPER_CATEGORIES,
  formatSessionLabel,
  getAvailableSessions,
  getAvailableSets,
  getCategoryCounts,
  getSubjectCounts,
  type ExplorerFilter,
} from '../utils/paperExplorer';
import { formatBytes, isSafeHttpUrl } from '../utils/studyLogic';
import type { LibraryDocumentItem } from '../types';

interface PaperExplorerSectionProps {
  catalog: CatalogPaper[];
  filter: ExplorerFilter;
  onChangeFilter: (patch: Partial<ExplorerFilter>) => void;
  filteredPapers: CatalogPaper[];
  cloudByUrl: Map<string, LibraryDocumentItem>;
  busyUrl: string | null;
  searching: boolean;
  onSaveToCloud: (paper: CatalogPaper) => void;
  onDownloadFromCloud: (doc: LibraryDocumentItem) => void;
  onFindMoreLive: () => void;
}

function SubjectIcon({ name }: { name: string }) {
  switch (name) {
    case 'Physics':
      return <Atom className="w-4 h-4 shrink-0" />;
    case 'Chemistry':
      return <FlaskConical className="w-4 h-4 shrink-0" />;
    case 'Mathematics':
      return <Calculator className="w-4 h-4 shrink-0" />;
    case 'Computer Science':
      return <Code2 className="w-4 h-4 shrink-0" />;
    default:
      return <BookOpen className="w-4 h-4 shrink-0" />;
  }
}

export function PaperResultCard({
  paper,
  savedDoc,
  busyUrl,
  onSaveToCloud,
  onDownloadFromCloud,
}: {
  paper: CatalogPaper;
  savedDoc?: LibraryDocumentItem;
  busyUrl: string | null;
  onSaveToCloud: (paper: CatalogPaper) => void;
  onDownloadFromCloud: (doc: LibraryDocumentItem) => void;
}) {
  const safeUrl = isSafeHttpUrl(paper.url) ? paper.url : '#';
  const isBusy = busyUrl === paper.url;
  const isPdf = paper.format === 'pdf';
  const isSample = paper.category === 'sample';

  return (
    <div className="py-4 px-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold ${
              isSample ? 'desk-badge-accent' : 'desk-badge-ochre'
            }`}
          >
            {isSample ? 'Sample Paper' : 'Previous Year Paper'}
          </span>
          <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium desk-inset">
            {paper.paperKind}
          </span>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium desk-badge-accent">
            <ShieldCheck className="w-3 h-3 shrink-0" />
            Official CBSE
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium desk-text-muted tabular-nums">
            {isPdf ? <FileText className="w-3 h-3 shrink-0" /> : <FileArchive className="w-3 h-3 shrink-0" />}
            {isPdf ? 'PDF' : 'ZIP Bundle'}
            {paper.sizeBytes > 0 ? ` · ${formatBytes(paper.sizeBytes)}` : ''}
          </span>
        </div>

        <h3 className="text-sm font-semibold desk-text leading-snug break-words">
          {paper.title}
        </h3>

        <div className="text-xs desk-text-secondary flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
          <span className="font-medium desk-text">{paper.subjectName}</span>
          <span className="desk-text-muted">Code {paper.paperCode}</span>
          <span aria-hidden="true" className="desk-text-muted">·</span>
          <span>Session {formatSessionLabel(paper.sessionYear)}</span>
          {paper.examYear && (
            <>
              <span aria-hidden="true" className="desk-text-muted">·</span>
              <span>{paper.examYear} Board</span>
            </>
          )}
          <span aria-hidden="true" className="desk-text-muted">·</span>
          <span>{paper.setLabel}</span>
          <span aria-hidden="true" className="desk-text-muted">·</span>
          <span className="desk-text-muted">{paper.sourceName}</span>
        </div>

        {!isPdf && (
          <p className="text-[11px] desk-text-muted">
            {paper.paperKind === 'Marking Scheme'
              ? 'Official CBSE multi-set archive containing all regional PDF marking schemes for this session.'
              : 'Official CBSE multi-set archive containing all regional PDF question papers for this session.'}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        {isPdf ? (
          <>
            <a
              href={safeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-xl whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              View PDF
            </a>

            {savedDoc ? (
              <button
                type="button"
                onClick={() => onDownloadFromCloud(savedDoc)}
                className="btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs rounded-xl whitespace-nowrap"
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                Saved · Download
              </button>
            ) : (
              <>
                <a
                  href={safeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download
                  className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-xl whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" />
                  Download
                </a>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => onSaveToCloud(paper)}
                  className="btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs rounded-xl disabled:opacity-50 whitespace-nowrap"
                >
                  <FolderPlus className="w-3.5 h-3.5 shrink-0" />
                  {isBusy ? 'Saving…' : 'Save to Library'}
                </button>
              </>
            )}
          </>
        ) : (
          <a
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs rounded-xl whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Download ZIP
          </a>
        )}
      </div>
    </div>
  );
}

export function PaperExplorerSection({
  catalog,
  filter,
  onChangeFilter,
  filteredPapers,
  cloudByUrl,
  busyUrl,
  searching,
  onSaveToCloud,
  onDownloadFromCloud,
  onFindMoreLive,
}: PaperExplorerSectionProps) {
  const subjectCounts = getSubjectCounts(catalog);
  const categoryCounts = getCategoryCounts(catalog, filter.subjectName);
  const sessions = getAvailableSessions(catalog, filter.subjectName, filter.category);
  const sets = getAvailableSets(catalog, filter.subjectName, filter.category, filter.sessionYear);
  const activeCategoryMeta = PAPER_CATEGORIES.find((c) => c.id === filter.category);

  const selectCategory = (category: PaperCategory) => {
    onChangeFilter({ category });
  };

  return (
    <section aria-labelledby="select-paper-heading" className="desk-card rounded-2xl overflow-hidden">
      <div className="px-4 sm:px-5 pt-5 pb-4 desk-border-b flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider desk-text-accent">
            Class 12 CBSE Explorer
          </p>
          <h2 id="select-paper-heading" className="font-display text-lg sm:text-xl font-semibold desk-text mt-0.5">
            Select Paper
          </h2>
          <p className="text-xs desk-text-muted mt-0.5">
            Browse verified official documents step by step — sample papers and board exam papers are kept strictly separate.
          </p>
        </div>
        <span className="text-[11px] font-medium desk-badge-accent px-2.5 py-1 rounded-lg tabular-nums">
          {catalog.length} verified CBSE files
        </span>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {/* STEP 1 — Subject */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-md text-[11px] font-semibold desk-badge-accent tabular-nums">
              1
            </span>
            <span className="text-xs font-semibold uppercase tracking-wide desk-text">
              Select Subject
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Select Subject"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2"
          >
            {EXPLORER_SUBJECTS.map((subject) => {
              const selected = filter.subjectName === subject.name;
              const count = subjectCounts[subject.name] || 0;
              return (
                <button
                  key={subject.name}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => onChangeFilter({ subjectName: subject.name })}
                  className={`text-left rounded-xl px-3 py-2.5 border flex items-start gap-2.5 min-w-0 ${
                    selected
                      ? 'desk-selected shadow-sm'
                      : 'desk-input hover:border-[var(--accent-soft-border)]'
                  }`}
                >
                  <span
                    className={`mt-0.5 ${
                      selected ? 'desk-text-accent' : 'desk-text-muted'
                    }`}
                  >
                    <SubjectIcon name={subject.name} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs sm:text-[13px] font-semibold desk-text leading-tight truncate">
                      {subject.name}
                    </span>
                    <span className="block text-[11px] desk-text-muted mt-0.5 tabular-nums">
                      Code {subject.code} · {count}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 2 — Paper Type */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center justify-center w-5 h-5 rounded-md text-[11px] font-semibold desk-badge-accent tabular-nums">
              2
            </span>
            <span className="text-xs font-semibold uppercase tracking-wide desk-text">
              Select Paper Type
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label="Select Paper Type"
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
          >
            {PAPER_CATEGORIES.map((cat) => {
              const selected = filter.category === cat.id;
              const count = categoryCounts[cat.id] || 0;
              const isSample = cat.id === 'sample';
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => selectCategory(cat.id)}
                  className={`text-left rounded-xl p-3.5 border transition-colors ${
                    selected
                      ? isSample
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--ochre)] bg-[var(--ochre-soft)]'
                      : 'desk-input hover:border-[var(--ink-muted)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-sm font-semibold desk-text">
                      {isSample ? (
                        <FileText
                          className={`w-4 h-4 shrink-0 ${
                            selected ? 'desk-text-accent' : 'desk-text-muted'
                          }`}
                        />
                      ) : (
                        <Library
                          className={`w-4 h-4 shrink-0 ${
                            selected ? 'desk-text-ochre' : 'desk-text-muted'
                          }`}
                        />
                      )}
                      {cat.label}
                    </span>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md tabular-nums ${
                        selected
                          ? isSample
                            ? 'bg-[var(--surface)]/85 desk-text-accent border border-[var(--accent-soft-border)]'
                            : 'bg-[var(--surface)]/85 desk-text-ochre border border-[rgba(200,143,59,0.45)]'
                          : isSample
                            ? 'desk-badge-accent'
                            : 'desk-badge-ochre'
                      }`}
                    >
                      {count} files
                    </span>
                  </div>
                  <p className="text-xs desk-text-secondary mt-1.5 leading-relaxed">
                    {cat.description}
                  </p>
                  <p className="text-[11px] desk-text-muted mt-1 font-mono">
                    Source: {cat.sourceHint}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* STEP 3 & STEP 4 — Session & Set Dropdowns */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <label htmlFor="paper-session-select" className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md text-[11px] font-semibold desk-badge-accent tabular-nums">
                3
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide desk-text">
                Select Academic Session
              </span>
            </label>
            <select
              id="paper-session-select"
              value={filter.sessionYear}
              onChange={(e) => onChangeFilter({ sessionYear: e.target.value })}
              disabled={sessions.length === 0}
              className="desk-input w-full rounded-xl px-3 py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {sessions.length === 0 ? (
                <option value="">No verified sessions available</option>
              ) : (
                sessions.map((session) => {
                  const cnt = catalog.filter(
                    (p) =>
                      p.subjectName === filter.subjectName &&
                      p.category === filter.category &&
                      p.sessionYear === session
                  ).length;
                  return (
                    <option key={session} value={session}>
                      {formatSessionLabel(session)} ({cnt} {cnt === 1 ? 'file' : 'files'})
                    </option>
                  );
                })
              )}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="paper-set-select" className="flex items-center gap-2">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md text-[11px] font-semibold desk-badge-accent tabular-nums">
                4
              </span>
              <span className="text-xs font-semibold uppercase tracking-wide desk-text">
                Select Set
              </span>
            </label>
            <select
              id="paper-set-select"
              value={filter.setLabel}
              onChange={(e) => onChangeFilter({ setLabel: e.target.value })}
              disabled={sets.length === 0}
              className="desk-input w-full rounded-xl px-3 py-2.5 text-sm font-medium disabled:opacity-50"
            >
              {sets.length === 0 ? (
                <option value={ALL_SETS_VALUE}>No verified sets available</option>
              ) : (
                <>
                  {sets.length > 1 && (
                    <option value={ALL_SETS_VALUE}>All Sets ({sets.length} available)</option>
                  )}
                  {sets.map((setOption) => (
                    <option key={setOption} value={setOption}>
                      {setOption}
                    </option>
                  ))}
                </>
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="px-4 sm:px-5 py-3 desk-border-t desk-border-b bg-[var(--surface-subtle)] flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs desk-text-secondary tabular-nums">
          Showing{' '}
          <span className="font-semibold desk-text">{filteredPapers.length}</span>{' '}
          verified {activeCategoryMeta?.shortLabel.toLowerCase()} for{' '}
          <span className="font-semibold desk-text">{filter.subjectName}</span>
          {filter.sessionYear ? ` · ${formatSessionLabel(filter.sessionYear)}` : ''}
          {filter.setLabel && filter.setLabel !== ALL_SETS_VALUE ? ` · ${filter.setLabel}` : ' · All Sets'}
        </div>

        <button
          type="button"
          disabled={searching}
          onClick={onFindMoreLive}
          className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-xl disabled:opacity-50"
        >
          <Search className="w-3.5 h-3.5 shrink-0" />
          {searching ? 'Searching CBSE…' : 'Search More Live'}
        </button>
      </div>

      {/* Results List */}
      {filteredPapers.length === 0 ? (
        <div className="p-8 text-center space-y-3">
          <p className="text-sm font-medium desk-text">
            No verified official CBSE files match this exact selection yet.
          </p>
          <p className="text-xs desk-text-muted max-w-md mx-auto">
            Choose another available session/set above, or search live CBSE portals with Paper Hunter.
          </p>
          <button
            type="button"
            onClick={onFindMoreLive}
            disabled={searching}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-xl disabled:opacity-50"
          >
            <Search className="w-3.5 h-3.5 shrink-0" />
            Search CBSE Live
          </button>
        </div>
      ) : (
        <div className="desk-divider">
          {filteredPapers.map((paper) => (
            <PaperResultCard
              key={paper.id}
              paper={paper}
              savedDoc={cloudByUrl.get(paper.url)}
              busyUrl={busyUrl}
              onSaveToCloud={onSaveToCloud}
              onDownloadFromCloud={onDownloadFromCloud}
            />
          ))}
        </div>
      )}
    </section>
  );
}
