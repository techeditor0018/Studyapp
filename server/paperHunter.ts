import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { callGeminiInteraction } from './ai.ts';
import {
  computeSha256,
  isGenuinePdfBuffer,
  resolveSafePath,
  sanitizeFilename,
  sanitizeId,
  validateExternalUrl,
} from './security.ts';

export const STORAGE_BASE_DIR = path.resolve(
  process.env.STORAGE_DIR || path.join(process.cwd(), 'data', 'library')
);

const MAX_PDF_BYTES = 25 * 1024 * 1024; // 25 MB limit
const MAX_REDIRECTS = 5;

export interface DiscoveredPaper {
  title: string;
  url: string;
  studentClass: string;
  subjectName: string;
  sessionYear: string;
  paperType: string;
  sourceLabel: string;
  isOfficial: boolean;
  notes: string;
}

export interface StoredFileInfo {
  storageKey: string;
  filename: string;
  sizeBytes: number;
  checksum: string;
  mimeType: string;
  verified: boolean;
  isDuplicate: boolean;
}

function getUserDir(userId: string): string {
  const safeUid = sanitizeId(userId);
  if (!safeUid) throw new Error('Invalid user identifier.');
  const dir = resolveSafePath(STORAGE_BASE_DIR, safeUid);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function getUserChecksumIndex(userId: string): Map<string, { storageKey: string; filename: string; sizeBytes: number }> {
  const userDir = getUserDir(userId);
  const indexPath = resolveSafePath(userDir, '.checksums.json');
  try {
    if (fs.existsSync(indexPath)) {
      const raw = JSON.parse(fs.readFileSync(indexPath, 'utf8')) as Record<
        string,
        { storageKey: string; filename: string; sizeBytes: number }
      >;
      return new Map(Object.entries(raw));
    }
  } catch {
    // ignore corrupt index and rebuild lazily
  }
  return new Map();
}

function saveUserChecksumIndex(
  userId: string,
  index: Map<string, { storageKey: string; filename: string; sizeBytes: number }>
): void {
  const userDir = getUserDir(userId);
  const indexPath = resolveSafePath(userDir, '.checksums.json');
  fs.writeFileSync(indexPath, JSON.stringify(Object.fromEntries(index), null, 2), 'utf8');
}

export async function discoverCbsePapers(query: string): Promise<{
  papers: DiscoveredPaper[];
  summary: string;
  citations: Array<{ url: string; title?: string }>;
}> {
  const prompt = `You are a CBSE question paper research assistant for Classes 9-12 in India.
User request: "${query}"

Search official CBSE websites first (site:cbseacademic.nic.in OR site:cbse.gov.in) for real Sample Question Papers (SQP), Marking Schemes (MS), Previous Year Question Papers (PYQ), Question Banks, and Competency-based questions.
Find direct PDF URLs (.pdf) wherever possible. Only return URLs that actually appeared in your Google Search results. NEVER invent, guess, or fabricate URLs.

After listing the findings clearly, include a JSON array wrapped in \`\`\`json ... \`\`\` with objects containing:
- "title": string
- "url": string (exact URL from search results)
- "studentClass": "9" | "10" | "11" | "12"
- "subjectName": string (e.g., "Physics", "Chemistry", "Mathematics", "English", "Computer Science")
- "sessionYear": string (e.g., "2025-26", "2024-25", "2024", etc.)
- "paperType": string ("SQP" | "Marking Scheme" | "PYQ" | "Competency" | "Question Bank" | "Syllabus")
- "sourceLabel": string (e.g., "CBSE Academic (Official)" or host name)
- "notes": string (short note about the document)

If no direct PDF links are found, return an empty JSON array \`[]\` and clearly explain why.`;

  const result = await callGeminiInteraction({
    model: 'gemini-helium',
    prompt,
    useGoogleSearch: true,
    systemInstruction:
      'Only report real URLs returned by Google Search. Never fabricate PDF links. Prioritize cbseacademic.nic.in and cbse.gov.in.',
  });

  const jsonMatch = result.text.match(/```json\s*([\s\S]*?)```/i);
  let parsed: Array<Record<string, unknown>> = [];
  if (jsonMatch?.[1]) {
    try {
      const candidate = JSON.parse(jsonMatch[1]);
      if (Array.isArray(candidate)) parsed = candidate;
    } catch {
      parsed = [];
    }
  }

  const seenUrls = new Set<string>();
  const papers: DiscoveredPaper[] = [];

  const pushCandidate = (item: {
    title: string;
    url: string;
    studentClass?: string;
    subjectName?: string;
    sessionYear?: string;
    paperType?: string;
    sourceLabel?: string;
    notes?: string;
  }) => {
    const cleanUrl = (item.url || '').trim();
    if (!cleanUrl || seenUrls.has(cleanUrl)) return;
    try {
      const u = new URL(cleanUrl);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return;
      const host = u.hostname.toLowerCase();
      const isOfficial =
        host === 'cbseacademic.nic.in' ||
        host === 'www.cbseacademic.nic.in' ||
        host === 'cbse.gov.in' ||
        host === 'www.cbse.gov.in' ||
        host === 'ncert.nic.in' ||
        host === 'www.ncert.nic.in';

      seenUrls.add(cleanUrl);
      papers.push({
        title: (item.title || path.basename(u.pathname) || 'CBSE Document').slice(0, 220),
        url: cleanUrl,
        studentClass: ['9', '10', '11', '12'].includes(item.studentClass || '') ? item.studentClass! : '12',
        subjectName: (item.subjectName || 'General').slice(0, 60),
        sessionYear: (item.sessionYear || '').slice(0, 20),
        paperType: (item.paperType || 'SQP').slice(0, 40),
        sourceLabel: isOfficial
          ? 'CBSE Official'
          : (item.sourceLabel || host).slice(0, 80),
        isOfficial,
        notes: (item.notes || '').slice(0, 240),
      });
    } catch {
      // ignore invalid URL
    }
  };

  for (const row of parsed) {
    if (typeof row.url === 'string') {
      pushCandidate({
        title: String(row.title || ''),
        url: row.url,
        studentClass: String(row.studentClass || '12'),
        subjectName: String(row.subjectName || 'General'),
        sessionYear: String(row.sessionYear || ''),
        paperType: String(row.paperType || 'SQP'),
        sourceLabel: String(row.sourceLabel || ''),
        notes: String(row.notes || ''),
      });
    }
  }

  // Also include grounded PDF citations that weren't inside the JSON block
  for (const cite of result.sources) {
    if (cite.url.toLowerCase().includes('.pdf')) {
      pushCandidate({
        title: cite.title || path.basename(cite.url),
        url: cite.url,
        notes: 'Found directly in search citations.',
      });
    }
  }

  // Sort official sources first
  papers.sort((a, b) => Number(b.isOfficial) - Number(a.isOfficial));

  const cleanSummary = result.text.replace(/```json[\s\S]*?```/i, '').trim();
  return {
    papers,
    summary: cleanSummary || (papers.length ? `Found ${papers.length} candidate links.` : 'No direct PDF links found for this query.'),
    citations: result.sources,
  };
}

async function fetchWithSafeRedirects(
  initialUrl: string,
  allowExternal: boolean
): Promise<{ buffer: Buffer; finalUrl: string; contentType: string }> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const check = await validateExternalUrl(currentUrl, { requireOfficialHost: !allowExternal });
    if (!check.valid || !check.url) {
      throw new Error(check.reason || 'URL blocked by security policy.');
    }

    const res = await fetch(check.url.toString(), {
      method: 'GET',
      redirect: 'manual',
      headers: {
        'User-Agent': 'Mozilla/5.0 StudyDesk-Academic-Paper-Fetcher/1.0',
        Accept: 'application/pdf,*/*',
      },
      signal: AbortSignal.timeout(25000),
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('Server responded with a redirect without a destination URL.');
      }
      currentUrl = new URL(location, check.url).toString();
      continue;
    }

    if (!res.ok) {
      throw new Error(`Download failed with HTTP ${res.status} (${res.statusText}).`);
    }

    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_PDF_BYTES) {
      throw new Error(`File exceeds the ${MAX_PDF_BYTES / (1024 * 1024)} MB safety limit.`);
    }

    const arrayBuf = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuf);
    if (buffer.length > MAX_PDF_BYTES) {
      throw new Error(`Downloaded file exceeds the ${MAX_PDF_BYTES / (1024 * 1024)} MB safety limit.`);
    }

    return {
      buffer,
      finalUrl: check.url.toString(),
      contentType: res.headers.get('content-type') || 'application/octet-stream',
    };
  }
  throw new Error('Too many redirects while downloading PDF.');
}

export async function downloadAndVerifyPdf(
  userId: string,
  params: { url: string; preferredFilename?: string; allowExternal?: boolean }
): Promise<StoredFileInfo & { finalUrl: string }> {
  const { buffer, finalUrl } = await fetchWithSafeRedirects(
    params.url,
    Boolean(params.allowExternal)
  );

  if (!isGenuinePdfBuffer(buffer)) {
    throw new Error(
      'Downloaded content is not a genuine PDF file (missing %PDF- signature). The link may point to an HTML page or require browser verification.'
    );
  }

  const checksum = computeSha256(buffer);
  const index = getUserChecksumIndex(userId);
  const existing = index.get(checksum);
  if (existing) {
    return {
      storageKey: existing.storageKey,
      filename: existing.filename,
      sizeBytes: existing.sizeBytes,
      checksum,
      mimeType: 'application/pdf',
      verified: true,
      isDuplicate: true,
      finalUrl,
    };
  }

  const rawName = params.preferredFilename || path.basename(new URL(finalUrl).pathname) || 'cbse_paper.pdf';
  const safeName = sanitizeFilename(rawName.toLowerCase().endsWith('.pdf') ? rawName : `${rawName}.pdf`);
  const storageKey = `${crypto.randomBytes(8).toString('hex')}.pdf`;
  const userDir = getUserDir(userId);
  const filePath = resolveSafePath(userDir, storageKey);
  fs.writeFileSync(filePath, buffer);

  index.set(checksum, { storageKey, filename: safeName, sizeBytes: buffer.length });
  saveUserChecksumIndex(userId, index);

  return {
    storageKey,
    filename: safeName,
    sizeBytes: buffer.length,
    checksum,
    mimeType: 'application/pdf',
    verified: true,
    isDuplicate: false,
    finalUrl,
  };
}

export function saveUploadedUserFile(
  userId: string,
  file: { originalname: string; mimetype: string; buffer: Buffer }
): StoredFileInfo {
  const checksum = computeSha256(file.buffer);
  const index = getUserChecksumIndex(userId);
  const existing = index.get(checksum);
  if (existing) {
    return {
      storageKey: existing.storageKey,
      filename: existing.filename,
      sizeBytes: existing.sizeBytes,
      checksum,
      mimeType: file.mimetype,
      verified: true,
      isDuplicate: true,
    };
  }

  const safeName = sanitizeFilename(file.originalname, 'upload.bin');
  const ext = path.extname(safeName).toLowerCase().replace(/[^a-z0-9.]/g, '').slice(0, 10) || '.bin';
  const isPdf = file.mimetype === 'application/pdf' || ext === '.pdf';
  const verified = isPdf ? isGenuinePdfBuffer(file.buffer) : true;
  if (isPdf && !verified) {
    throw new Error('Uploaded PDF does not contain a valid %PDF- header.');
  }

  const storageKey = `${crypto.randomBytes(8).toString('hex')}${ext}`;
  const userDir = getUserDir(userId);
  const filePath = resolveSafePath(userDir, storageKey);
  fs.writeFileSync(filePath, file.buffer);

  index.set(checksum, { storageKey, filename: safeName, sizeBytes: file.buffer.length });
  saveUserChecksumIndex(userId, index);

  return {
    storageKey,
    filename: safeName,
    sizeBytes: file.buffer.length,
    checksum,
    mimeType: file.mimetype,
    verified,
    isDuplicate: false,
  };
}

export function getUserStoredFilePath(userId: string, storageKey: string): string {
  if (!/^[a-zA-Z0-9_\-]+\.[a-zA-Z0-9]{1,10}$/.test(storageKey)) {
    throw new Error('Invalid storage key.');
  }
  const userDir = getUserDir(userId);
  const filePath = resolveSafePath(userDir, storageKey);
  if (!fs.existsSync(filePath)) {
    throw new Error('File not found in server library storage.');
  }
  return filePath;
}

export function deleteUserStoredFile(userId: string, storageKey: string, checksum?: string): boolean {
  try {
    const filePath = getUserStoredFilePath(userId, storageKey);
    fs.unlinkSync(filePath);
    if (checksum) {
      const index = getUserChecksumIndex(userId);
      if (index.get(checksum)?.storageKey === storageKey) {
        index.delete(checksum);
        saveUserChecksumIndex(userId, index);
      }
    }
    return true;
  } catch {
    return false;
  }
}

export function getUserStorageUsage(userId: string): { totalBytes: number; fileCount: number } {
  const userDir = getUserDir(userId);
  let totalBytes = 0;
  let fileCount = 0;
  for (const entry of fs.readdirSync(userDir)) {
    if (entry.startsWith('.')) continue;
    try {
      const stat = fs.statSync(resolveSafePath(userDir, entry));
      if (stat.isFile()) {
        totalBytes += stat.size;
        fileCount++;
      }
    } catch {
      // ignore
    }
  }
  return { totalBytes, fileCount };
}

export async function buildZipForFiles(
  userId: string,
  items: Array<{ storageKey: string; filename: string }>
): Promise<Buffer> {
  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  for (const item of items.slice(0, 50)) {
    try {
      const filePath = getUserStoredFilePath(userId, item.storageKey);
      const data = fs.readFileSync(filePath);
      let safeName = sanitizeFilename(item.filename, item.storageKey);
      const count = usedNames.get(safeName) || 0;
      if (count > 0) {
        const ext = path.extname(safeName);
        const stem = path.basename(safeName, ext);
        safeName = `${stem}_${count}${ext}`;
      }
      usedNames.set(item.filename, count + 1);
      zip.file(safeName, data);
    } catch {
      // skip missing files cleanly
    }
  }

  if (Object.keys(zip.files).length === 0) {
    throw new Error('No available files found in library storage to package.');
  }

  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
