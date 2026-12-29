import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  ExternalLink,
  FolderArchive,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { MarkdownView } from '../components/MarkdownView';
import { PaperExplorerSection, PaperResultCard } from '../components/PaperExplorerSection';
import { CBSE_PAPERS_CATALOG, type CatalogPaper } from '../data/cbsePapersCatalog';
import { useStudy } from '../context/StudyContext';
import { apiFetch, downloadAuthenticatedBlob } from '../lib/api';
import {
  buildPaperHunterQuery,
  filterStructuredPapers,
  resolveCascadingFilter,
  searchStructuredPapers,
  type ExplorerFilter,
} from '../utils/paperExplorer';
import { formatBytes, isSafeHttpUrl } from '../utils/studyLogic';
import type { DiscoveredPaperItem, DownloadJobItem, LibraryDocumentItem } from '../types';

export function PaperHunterView() {
  const {
    user,
    documents,
    addDocument,
    updateDocument,
    downloadJobs,
    addDownloadJob,
    updateDownloadJob,
    deleteDownloadJob,
    storageUsage,
    refreshStorageUsage,
    notify,
    loginWithGoogle,
  } = useStudy();

  const [queryText, setQueryText] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<DiscoveredPaperItem[]>([]);
  const [summary, setSummary] = useState('');
  const [allowExternal, setAllowExternal] = useState(false);
  const [selectedDocs, setSelectedDocs] = useState<string[]>([]);
  const [directUrl, setDirectUrl] = useState('');
  const [busyUrl, setBusyUrl] = useState<string | null>(null);

  const cloudPapers = useMemo(
    () => documents.filter((d) => d.sourceType === 'paper_hunter'),
    [documents]
  );
  const failedJobs = downloadJobs.filter((j) => j.status === 'failed');

  const cloudByUrl = useMemo(() => {
    const map = new Map<string, LibraryDocumentItem>();
    for (const doc of cloudPapers) {
      if (doc.sourceUrl) map.set(doc.sourceUrl, doc);
    }
    return map;
  }, [cloudPapers]);

  const [explorerFilter, setExplorerFilter] = useState<ExplorerFilter>(() =>
    resolveCascadingFilter(CBSE_PAPERS_CATALOG, {
      subjectName: 'Physics',
      category: 'sample',
    })
  );

  const handleChangeFilter = (patch: Partial<ExplorerFilter>) => {
    setExplorerFilter((prev) => resolveCascadingFilter(CBSE_PAPERS_CATALOG, patch, prev));
  };

  const filteredCatalogPapers = useMemo(
    () => filterStructuredPapers(CBSE_PAPERS_CATALOG, explorerFilter),
    [explorerFilter]
  );

  const instantMatches = useMemo(
    () => searchStructuredPapers(CBSE_PAPERS_CATALOG, queryText),
    [queryText]
  );

  const runLiveSearch = async (rawQuery: string) => {
    const q = rawQuery.trim();
    if (!q) return;
    if (!user) {
      notify('Sign in with Google to run live CBSE searches and save verified PDFs to your cloud library.', 'error');
      return;
    }
    setSearching(true);
    setResults([]);
    setSummary('');
    try {
      const res = await apiFetch<{
        papers: DiscoveredPaperItem[];
        summary: string;
      }>('/api/paper-hunter/search', {
        method: 'POST',
        body: JSON.stringify({ query: q }),
      });
      setResults(res.papers || []);
      setSummary(res.summary || '');
      notify(
        res.papers.length
          ? `Found ${res.papers.length} candidate CBSE links from live search.`
          : 'Search completed with no direct PDF links found.',
        res.papers.length ? 'success' : 'info'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Paper search failed.', 'error');
    } finally {
      setSearching(false);
    }
  };

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    await runLiveSearch(queryText);
  };

  const handleFindMoreLive = () => {
    const scoped = buildPaperHunterQuery(explorerFilter);
    setQueryText(scoped);
    void runLiveSearch(scoped);
  };

  const downloadPaperToCloud = async (item: {
    title: string;
    url: string;
    studentClass: string;
    subjectName: string;
    sessionYear: string;
    paperType: string;
    sourceLabel: string;
    isOfficial: boolean;
  }, existingJob?: DownloadJobItem) => {
    if (!user) {
      notify('Sign in with Google first.', 'error');
      return;
    }
    if (!isSafeHttpUrl(item.url)) {
      notify('Invalid URL scheme.', 'error');
      return;
    }

    setBusyUrl(item.url);
    const job =
      existingJob ||
      (await addDownloadJob({
        query: queryText || 'Direct URL',
        title: item.title,
        url: item.url,
        sourceLabel: item.sourceLabel,
        status: 'downloading',
        error: '',
        checksum: '',
        docId: '',
        studentClass: item.studentClass,
        subjectName: item.subjectName,
        sessionYear: item.sessionYear,
        paperType: item.paperType,
      }));

    if (existingJob) {
      await updateDownloadJob(existingJob.id, { status: 'downloading', error: '' });
    }

    try {
      const res = await apiFetch<{
        file: {
          storageKey: string;
          filename: string;
          sizeBytes: number;
          checksum: string;
          mimeType: string;
          verified: boolean;
          isDuplicate: boolean;
          finalUrl: string;
        };
      }>('/api/paper-hunter/download', {
        method: 'POST',
        body: JSON.stringify({
          url: item.url,
          title: item.title,
          allowExternal: !item.isOfficial && allowExternal,
        }),
      });

      await refreshStorageUsage();

      if (res.file.isDuplicate) {
        await updateDownloadJob(job.id, {
          status: 'duplicate',
          checksum: res.file.checksum,
          error: 'Identical PDF already exists in your cloud library (SHA-256 match).',
        });
        notify('Duplicate detected — identical file is already saved in your library.', 'info');
        return;
      }

      const docRecord = await addDocument({
        title: item.title,
        filename: res.file.filename,
        fileType: 'pdf',
        sourceType: 'paper_hunter',
        studentClass: item.studentClass,
        subjectName: item.subjectName,
        sessionYear: item.sessionYear,
        paperType: item.paperType,
        sourceUrl: res.file.finalUrl,
        sourceLabel: item.sourceLabel,
        checksum: res.file.checksum,
        sizeBytes: res.file.sizeBytes,
        storageKey: res.file.storageKey,
        folder: `Class ${item.studentClass}/${item.subjectName}/${item.paperType}`,
        verified: res.file.verified,
        downloadedToDevice: false,
        mimeType: res.file.mimeType,
      });

      await updateDownloadJob(job.id, {
        status: 'completed',
        checksum: res.file.checksum,
        docId: docRecord.id,
        error: '',
      });
      notify(`Verified & saved "${res.file.filename}" (${formatBytes(res.file.sizeBytes)}) to cloud library.`, 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Download failed.';
      await updateDownloadJob(job.id, { status: 'failed', error: msg });
      notify(msg, 'error');
    } finally {
      setBusyUrl(null);
    }
  };

  const handleBulkZipDownload = async () => {
    const chosen = cloudPapers.filter((d) => selectedDocs.includes(d.id));
    if (chosen.length === 0) {
      notify('Select at least one verified PDF first.', 'error');
      return;
    }
    try {
      await downloadAuthenticatedBlob('/api/library/download-zip', 'cbse_papers.zip', {
        method: 'POST',
        body: JSON.stringify({
          files: chosen.map((c) => ({ storageKey: c.storageKey, filename: c.filename })),
          zipName: 'cbse_papers.zip',
        }),
      });
      for (const c of chosen) {
        void updateDocument(c.id, { downloadedToDevice: true });
      }
      notify(`Exported ${chosen.length} paper(s) as ZIP to your device.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'ZIP download failed.', 'error');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedDocs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSaveCatalogPaper = (paper: CatalogPaper) => {
    void downloadPaperToCloud({
      title: paper.title,
      url: paper.url,
      studentClass: paper.studentClass,
      subjectName: paper.subjectName,
      sessionYear: paper.sessionYear,
      paperType: paper.category === 'sample' ? (paper.paperKind === 'Marking Scheme' ? 'SQP Marking Scheme' : 'SQP') : (paper.paperKind === 'Marking Scheme' ? 'PYQ Marking Scheme' : 'PYQ'),
      sourceLabel: paper.sourceLabel,
      isOfficial: paper.isOfficial,
    });
  };

  const handleDownloadCloudDoc = (docItem: LibraryDocumentItem) => {
    void (async () => {
      try {
        await downloadAuthenticatedBlob(
          `/api/library/file/${encodeURIComponent(docItem.storageKey)}?filename=${encodeURIComponent(docItem.filename)}&download=1`,
          docItem.filename
        );
        await updateDocument(docItem.id, { downloadedToDevice: true });
        notify(`Downloaded "${docItem.filename}" to device.`, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Download failed.', 'error');
      }
    })();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs desk-text-muted mb-1">
            Official sources prioritized: cbseacademic.nic.in · cbse.gov.in · SHA-256 deduplicated
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold desk-text">
            CBSE Paper Hunter
          </h1>
          <p className="text-sm desk-text-secondary mt-1">
            Discover real CBSE SQPs, PYQs, and marking schemes. Files are only marked downloaded after backend PDF signature verification.
          </p>
        </div>

        <div className="desk-card rounded-xl px-4 py-2.5 text-xs tabular-nums shrink-0">
          <div className="desk-text-muted">Private Library Storage</div>
          <div className="font-mono font-semibold desk-text mt-0.5">
            {formatBytes(storageUsage.totalBytes)} · {storageUsage.fileCount} file(s)
          </div>
        </div>
      </div>

      {!user && (
        <div className="desk-notice-warn rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <span>Sign in with Google to run live CBSE searches, verify PDF downloads, and export ZIP bundles.</span>
          <button
            type="button"
            onClick={() => void loginWithGoogle()}
            className="btn-primary px-3 py-1.5 rounded-lg whitespace-nowrap"
          >
            Sign in
          </button>
        </div>
      )}

      {/* Search command bar */}
      <div className="desk-card rounded-2xl p-4 sm:p-5 space-y-3">
        <form onSubmit={(e) => void handleSearch(e)} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 desk-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              aria-label="Search CBSE papers, subjects, sessions, sets, or paper codes"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search subject, PYQ, session, or code"
              className="desk-input w-full pl-9 pr-9 py-2.5 text-sm rounded-xl"
            />
            {queryText && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => setQueryText('')}
                className="p-1 rounded-md desk-text-muted hover:desk-text absolute right-2 top-1/2 -translate-y-1/2"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={searching || !queryText.trim()}
            className="btn-primary px-5 py-2.5 text-sm rounded-xl disabled:opacity-50 whitespace-nowrap"
          >
            {searching ? 'Searching CBSE…' : 'Search Papers'}
          </button>
        </form>

        <details className="group pt-1">
          <summary className="inline-flex items-center gap-1.5 text-xs font-medium desk-text-muted hover:desk-text cursor-pointer select-none list-none">
            <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
            Direct PDF URL &amp; source options
          </summary>

          <div className="mt-3 pt-3 desk-border-t space-y-3">
            <label className="inline-flex items-center gap-2 text-xs desk-text-muted cursor-pointer">
              <input
                type="checkbox"
                checked={allowExternal}
                onChange={(e) => setAllowExternal(e.target.checked)}
                className="desk-checkbox rounded"
              />
              Allow non-CBSE educational hosts (clearly labeled)
            </label>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                aria-label="Direct official CBSE PDF URL"
                value={directUrl}
                onChange={(e) => setDirectUrl(e.target.value)}
                placeholder="Paste a direct https://cbseacademic.nic.in/.../*.pdf link to verify & save"
                className="desk-input flex-1 px-3 py-2 text-xs rounded-xl"
              />
              <button
                type="button"
                disabled={!directUrl.trim() || busyUrl === directUrl}
                onClick={() => {
                  const url = directUrl.trim();
                  if (!isSafeHttpUrl(url)) {
                    notify('Enter a valid http(s) URL.', 'error');
                    return;
                  }
                  const host = new URL(url).hostname.toLowerCase();
                  const isOfficial = host.includes('cbseacademic.nic.in') || host.includes('cbse.gov.in');
                  void downloadPaperToCloud({
                    title: url.split('/').pop() || 'Direct CBSE PDF',
                    url,
                    studentClass: '12',
                    subjectName: 'General',
                    sessionYear: '',
                    paperType: 'SQP',
                    sourceLabel: isOfficial ? 'CBSE Official' : host,
                    isOfficial,
                  });
                  setDirectUrl('');
                }}
                className="btn-secondary px-4 py-2 text-xs rounded-xl disabled:opacity-45 whitespace-nowrap"
              >
                Verify &amp; Save URL
              </button>
            </div>
          </div>
        </details>
      </div>

      {/* Instant structured catalog matches when user types in search */}
      {queryText.trim().length > 0 && (
        <section aria-label="Matching verified papers" className="desk-card rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 desk-border-b flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold desk-text tabular-nums">
                Verified Catalog Matches ({instantMatches.length})
              </h2>
              <p className="text-xs desk-text-muted mt-0.5">
                Instant matches for &ldquo;{queryText.trim()}&rdquo;. Press Search Papers to also query live CBSE sites.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setQueryText('')}
              className="btn-secondary px-3 py-1.5 text-xs rounded-xl"
            >
              Clear search
            </button>
          </div>

          {instantMatches.length === 0 ? (
            <div className="p-6 text-center text-xs desk-text-muted">
              No matches in the verified catalog for &ldquo;{queryText.trim()}&rdquo;. Click <strong className="desk-text">Search Papers</strong> above to search live official CBSE portals.
            </div>
          ) : (
            <div className="desk-divider">
              {instantMatches.slice(0, 20).map((paper) => (
                <PaperResultCard
                  key={paper.id}
                  paper={paper}
                  savedDoc={cloudByUrl.get(paper.url)}
                  busyUrl={busyUrl}
                  onSaveToCloud={handleSaveCatalogPaper}
                  onDownloadFromCloud={handleDownloadCloudDoc}
                />
              ))}
              {instantMatches.length > 20 && (
                <div className="px-5 py-2.5 text-xs desk-text-muted text-center">
                  Showing top 20 of {instantMatches.length} matches. Add a subject, year, or paper code to narrow further.
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Structured CBSE Paper Explorer */}
      <PaperExplorerSection
        catalog={CBSE_PAPERS_CATALOG}
        filter={explorerFilter}
        onChangeFilter={handleChangeFilter}
        filteredPapers={filteredCatalogPapers}
        cloudByUrl={cloudByUrl}
        busyUrl={busyUrl}
        searching={searching}
        onSaveToCloud={handleSaveCatalogPaper}
        onDownloadFromCloud={handleDownloadCloudDoc}
        onFindMoreLive={handleFindMoreLive}
      />

      {/* Discovery results */}
      {(summary || results.length > 0) && (
        <div className="desk-card rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-semibold desk-text">Live Paper Hunter Results ({results.length})</h2>
          {summary && <MarkdownView content={summary} className="text-xs opacity-90" />}
          {results.length > 0 && (
            <div className="desk-divider">
              {results.map((r) => (
                <div key={r.url} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium desk-text break-words">
                      {r.title}
                    </div>
                    <div className="text-xs desk-text-muted mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className={r.isOfficial ? 'desk-text-accent font-medium inline-flex items-center gap-1' : 'desk-text-ochre font-medium inline-flex items-center gap-1'}>
                        {r.isOfficial ? <ShieldCheck className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                        {r.sourceLabel}
                      </span>
                      <span>· Class {r.studentClass}</span>
                      <span>· {r.subjectName}</span>
                      {r.sessionYear && <span>· {r.sessionYear}</span>}
                      <span>· {r.paperType}</span>
                    </div>
                    <a
                      href={r.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="desk-accent-link text-[11px] inline-flex items-center gap-1 mt-1 break-all"
                    >
                      {r.url} <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>

                  <button
                    type="button"
                    disabled={busyUrl === r.url || (!r.isOfficial && !allowExternal)}
                    onClick={() => void downloadPaperToCloud(r)}
                    className="btn-primary inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs rounded-xl disabled:opacity-45 whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {busyUrl === r.url ? 'Verifying…' : 'Save to Cloud'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Dual Storage separation: Cloud Library vs Device Export */}
      <div className="desk-card rounded-2xl overflow-hidden">
        <div className="px-5 py-4 desk-border-b flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold desk-text">
              Cloud Library ({cloudPapers.length} verified PDFs)
            </h2>
            <p className="text-xs desk-text-muted mt-0.5">
              Saved privately on server storage. Select items to download individually or as a ZIP to your device.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {cloudPapers.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setSelectedDocs(
                    selectedDocs.length === cloudPapers.length ? [] : cloudPapers.map((p) => p.id)
                  )
                }
                className="btn-secondary px-3 py-1.5 text-xs rounded-xl"
              >
                {selectedDocs.length === cloudPapers.length ? 'Clear selection' : 'Select all'}
              </button>
            )}
            <button
              type="button"
              disabled={selectedDocs.length === 0}
              onClick={() => void handleBulkZipDownload()}
              className="btn-primary inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs rounded-xl disabled:opacity-45"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              Download ZIP ({selectedDocs.length})
            </button>
          </div>
        </div>

        {cloudPapers.length === 0 ? (
          <div className="p-8 text-center text-xs desk-text-muted">
            No verified CBSE PDFs downloaded yet. Run a search above to find real official papers.
          </div>
        ) : (
          <div className="desk-divider">
            {cloudPapers.map((docItem) => (
              <div key={docItem.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedDocs.includes(docItem.id)}
                    onChange={() => toggleSelect(docItem.id)}
                    className="desk-checkbox mt-1 rounded"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-medium desk-text truncate">
                      {docItem.title}
                    </div>
                    <div className="text-xs desk-text-muted mt-0.5 tabular-nums">
                      {docItem.folder} · {formatBytes(docItem.sizeBytes)} · SHA-256 {docItem.checksum.slice(0, 10)}… ·{' '}
                      <span className="text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> Cloud verified
                      </span>
                      {docItem.downloadedToDevice ? ' · Saved to device' : ''}
                    </div>
                  </div>
                </label>

                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadAuthenticatedBlob(
                        `/api/library/file/${encodeURIComponent(docItem.storageKey)}?filename=${encodeURIComponent(docItem.filename)}&download=1`,
                        docItem.filename
                      );
                      await updateDocument(docItem.id, { downloadedToDevice: true });
                      notify(`Downloaded "${docItem.filename}" to device.`, 'success');
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Download failed.', 'error');
                    }
                  }}
                  className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-xl whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save to device
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Download History & Failed Retries */}
      <div className="desk-card rounded-2xl overflow-hidden">
        <div className="px-5 py-3.5 desk-border-b flex items-center justify-between">
          <h2 className="text-sm font-semibold desk-text">
            Download History ({downloadJobs.length}) {failedJobs.length > 0 ? `· ${failedJobs.length} failed` : ''}
          </h2>
        </div>

        {downloadJobs.length === 0 ? (
          <div className="p-6 text-center text-xs desk-text-muted">
            No download jobs recorded yet.
          </div>
        ) : (
          <div className="desk-divider">
            {downloadJobs.slice(0, 20).map((job) => (
              <div key={job.id} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-medium desk-text truncate">{job.title}</div>
                  <div className="desk-text-muted mt-0.5 break-words">
                    Status: <span className={job.status === 'completed' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : job.status === 'failed' ? 'text-red-700 dark:text-red-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>{job.status}</span>
                    {' · '}{job.sourceLabel}
                    {job.error ? ` · ${job.error}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {job.status === 'failed' && (
                    <button
                      type="button"
                      onClick={() =>
                        void downloadPaperToCloud(
                          {
                            title: job.title,
                            url: job.url,
                            studentClass: job.studentClass,
                            subjectName: job.subjectName,
                            sessionYear: job.sessionYear,
                            paperType: job.paperType,
                            sourceLabel: job.sourceLabel,
                            isOfficial: job.sourceLabel.toLowerCase().includes('cbse official'),
                          },
                          job
                        )
                      }
                      className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1 rounded-lg"
                    >
                      <RefreshCw className="w-3 h-3" /> Retry
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove history item ${job.title}`}
                    onClick={() => void deleteDownloadJob(job.id)}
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
  );
}
