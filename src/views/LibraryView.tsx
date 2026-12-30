import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  Eye,
  FileText,
  FolderArchive,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useStudy } from '../context/StudyContext';
import {
  apiFetch,
  downloadAuthenticatedBlob,
  getAuthenticatedFileObjectUrl,
} from '../lib/api';
import { formatBytes } from '../utils/studyLogic';
import type { LibraryDocumentItem } from '../types';

export function LibraryView() {
  const {
    user,
    documents,
    addDocument,
    updateDocument,
    deleteDocument,
    storageUsage,
    refreshStorageUsage,
    notify,
    loginWithGoogle,
  } = useStudy();

  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'upload' | 'paper_hunter'>('all');
  const [selected, setSelected] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<{ item: LibraryDocumentItem; url: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return documents.filter((d) => {
      if (sourceFilter !== 'all' && d.sourceType !== sourceFilter) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        d.subjectName.toLowerCase().includes(q) ||
        d.folder.toLowerCase().includes(q) ||
        d.paperType.toLowerCase().includes(q)
      );
    });
  }, [documents, search, sourceFilter]);

  const handleUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!user) {
      notify('Sign in with Google to upload files to your private library.', 'error');
      return;
    }
    setUploading(true);
    for (const file of Array.from(files)) {
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await apiFetch<{
          file: {
            storageKey: string;
            filename: string;
            sizeBytes: number;
            checksum: string;
            mimeType: string;
            verified: boolean;
            isDuplicate: boolean;
          };
        }>('/api/library/upload', {
          method: 'POST',
          body: formData,
        });

        if (res.file.isDuplicate) {
          notify(`"${file.name}" is already in your library (identical SHA-256).`, 'info');
          continue;
        }

        await addDocument({
          title: file.name.replace(/\.[^.]+$/, ''),
          filename: res.file.filename,
          fileType: res.file.mimeType.includes('pdf') ? 'pdf' : res.file.mimeType.split('/')[0] || 'file',
          sourceType: 'upload',
          studentClass: '12',
          subjectName: 'General',
          sessionYear: '',
          paperType: 'Uploaded File',
          sourceUrl: '',
          sourceLabel: 'User Upload',
          checksum: res.file.checksum,
          sizeBytes: res.file.sizeBytes,
          storageKey: res.file.storageKey,
          folder: 'Uploads',
          verified: res.file.verified,
          downloadedToDevice: false,
          mimeType: res.file.mimeType,
        });
        notify(`Uploaded "${file.name}".`, 'success');
      } catch (err) {
        notify(err instanceof Error ? err.message : `Upload failed for ${file.name}.`, 'error');
      }
    }
    await refreshStorageUsage();
    setUploading(false);
  };

  const openPreview = async (item: LibraryDocumentItem) => {
    try {
      const url = await getAuthenticatedFileObjectUrl(item.storageKey, item.filename);
      setPreviewDoc({ item, url });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Preview unavailable.', 'error');
    }
  };

  const closePreview = () => {
    if (previewDoc?.url) URL.revokeObjectURL(previewDoc.url);
    setPreviewDoc(null);
  };

  const handleBulkZip = async () => {
    const items = filtered.filter((d) => selected.includes(d.id));
    if (items.length === 0) return;
    try {
      await downloadAuthenticatedBlob('/api/library/download-zip', 'studydesk_library.zip', {
        method: 'POST',
        body: JSON.stringify({
          files: items.map((i) => ({ storageKey: i.storageKey, filename: i.filename })),
          zipName: 'studydesk_library.zip',
        }),
      });
      notify(`Exported ${items.length} file(s) as ZIP.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'ZIP export failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold desk-text">
            Personal Study Library
          </h1>
          <p className="text-sm desk-text-secondary mt-1 tabular-nums">
            {documents.length} items · {formatBytes(storageUsage.totalBytes)} used on private server storage
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,image/*,video/mp4,video/webm,audio/*,.txt"
            className="hidden"
            onChange={(e) => {
              void handleUpload(e.target.files);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-xl disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            {uploading ? 'Uploading…' : 'Upload Files'}
          </button>
          <button
            type="button"
            disabled={selected.length === 0}
            onClick={() => void handleBulkZip()}
            className="btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-xl disabled:opacity-45"
          >
            <FolderArchive className="w-3.5 h-3.5" />
            Export ZIP ({selected.length})
          </button>
        </div>
      </div>

      {!user && (
        <div className="desk-notice-warn rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs">
          <span>Sign in with Google to upload, preview, and download private library files.</span>
          <button
            type="button"
            onClick={() => void loginWithGoogle()}
            className="btn-primary px-3 py-1.5 rounded-lg text-xs whitespace-nowrap"
          >
            Sign in
          </button>
        </div>
      )}

      {/* Search & filter bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 desk-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, subject, folder, or paper type…"
            className="desk-input w-full pl-9 pr-3 py-2 text-sm rounded-xl"
          />
        </div>
        <div className="desk-tab-bar inline-flex p-1 rounded-xl shrink-0">
          {[
            { id: 'all' as const, label: 'All' },
            { id: 'paper_hunter' as const, label: 'CBSE Papers' },
            { id: 'upload' as const, label: 'Uploads' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setSourceFilter(f.id)}
              className={`px-3 py-1 text-xs rounded-lg transition-colors ${
                sourceFilter === f.id ? 'desk-tab-active' : 'desk-tab'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* File table */}
      <div className="desk-card rounded-2xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-xs desk-text-muted">
            No files in your library yet. Upload notes/PDFs or download verified papers in Paper Hunter.
          </div>
        ) : (
          <div className="desk-divider">
            {filtered.map((item) => (
              <div key={item.id} className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="flex items-start gap-3 min-w-0 flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selected.includes(item.id)}
                    onChange={() =>
                      setSelected((prev) =>
                        prev.includes(item.id) ? prev.filter((x) => x !== item.id) : [...prev, item.id]
                      )
                    }
                    className="desk-checkbox mt-1 rounded"
                  />
                  <FileText className="w-4 h-4 desk-text-accent mt-1 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-sm font-medium desk-text truncate">
                      {item.title}
                    </div>
                    <div className="text-xs desk-text-muted mt-0.5 tabular-nums">
                      {item.folder} · {formatBytes(item.sizeBytes)} · {item.sourceLabel}
                    </div>
                  </div>
                </label>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Preview ${item.title}`}
                    onClick={() => void openPreview(item)}
                    className="btn-secondary p-2 rounded-lg"
                  >
                    <Eye className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Download ${item.title}`}
                    onClick={async () => {
                      try {
                        await downloadAuthenticatedBlob(
                          `/api/library/file/${encodeURIComponent(item.storageKey)}?filename=${encodeURIComponent(item.filename)}&download=1`,
                          item.filename
                        );
                        await updateDocument(item.id, { downloadedToDevice: true });
                      } catch (err) {
                        notify(err instanceof Error ? err.message : 'Download failed.', 'error');
                      }
                    }}
                    className="btn-secondary p-2 rounded-lg"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => void deleteDocument(item.id)}
                    className="btn-secondary p-2 rounded-lg desk-text-muted hover:text-red-600 dark:hover:text-red-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Preview Modal */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="desk-card rounded-2xl w-full max-w-4xl h-[82vh] flex flex-col overflow-hidden">
            <div className="px-5 py-3 desk-border-b flex items-center justify-between gap-3">
              <div className="truncate font-medium text-sm desk-text">{previewDoc.item.title}</div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await downloadAuthenticatedBlob(
                        `/api/library/file/${encodeURIComponent(previewDoc.item.storageKey)}?filename=${encodeURIComponent(previewDoc.item.filename)}&download=1`,
                        previewDoc.item.filename
                      );
                      await updateDocument(previewDoc.item.id, { downloadedToDevice: true });
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Download failed.', 'error');
                    }
                  }}
                  className="btn-primary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  aria-label="Close preview"
                  onClick={closePreview}
                  className="btn-secondary p-1.5 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 bg-[var(--surface-subtle)] overflow-auto flex flex-col items-center justify-center">
              {previewDoc.item.mimeType.startsWith('image/') ? (
                <img src={previewDoc.url} alt={previewDoc.item.title} className="max-w-full max-h-full object-contain" />
              ) : previewDoc.item.mimeType === 'application/pdf' ? (
                <div className="w-full h-full flex flex-col">
                  <div className="px-4 py-2 text-[11px] desk-text-secondary bg-[var(--surface-card)] desk-border-b flex flex-wrap items-center justify-between gap-2">
                    <span>If this PDF appears blank inside the Android app, tap Download to open it in your phone&apos;s PDF viewer.</span>
                  </div>
                  <iframe src={previewDoc.url} title={previewDoc.item.title} className="w-full flex-1 border-none" />
                </div>
              ) : (
                <div className="p-8 text-center text-sm desk-text-muted">
                  Inline preview is unavailable for {previewDoc.item.mimeType}. Use Download to open on your device.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
