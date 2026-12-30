import { jsPDF } from 'jspdf';
import { auth } from './firebase';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') || '';

export function isNativeCapacitorApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}

function assertApiBaseConfigured(): void {
  if (isNativeCapacitorApp() && !API_BASE) {
    throw new Error(
      'Backend server URL is not configured in this APK build. Set the VITE_API_BASE_URL secret in GitHub Actions and rebuild the APK.'
    );
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  const user = auth.currentUser;
  if (user) {
    const token = await user.getIdToken();
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  assertApiBaseConfigured();
  const authHeaders = await getAuthHeaders();
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...authHeaders,
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const err = (await response.json()) as { error?: string };
      if (err.error) message = err.error;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}

export async function downloadAuthenticatedBlob(
  path: string,
  filename: string,
  options: RequestInit = {}
): Promise<void> {
  assertApiBaseConfigured();
  const authHeaders = await getAuthHeaders();
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...authHeaders,
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    let message = `Download failed (${response.status})`;
    try {
      const err = (await response.json()) as { error?: string };
      if (err.error) message = err.error;
    } catch {
      // ignore
    }
    throw new Error(message);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function getAuthenticatedFileObjectUrl(storageKey: string, filename: string): Promise<string> {
  assertApiBaseConfigured();
  const authHeaders = await getAuthHeaders();
  const response = await fetch(
    `${API_BASE}/api/library/file/${encodeURIComponent(storageKey)}?filename=${encodeURIComponent(filename)}`,
    { headers: authHeaders }
  );
  if (!response.ok) {
    throw new Error(`Could not load preview (${response.status}).`);
  }
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export function exportMarkdownAsPdf(title: string, subtitle: string, markdownContent: string): void {
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 44;
  const maxLineWidth = pageWidth - margin * 2;
  let y = 52;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(17);
  pdf.setTextColor(35, 38, 36);
  const titleLines = pdf.splitTextToSize(title, maxLineWidth) as string[];
  pdf.text(titleLines, margin, y);
  y += titleLines.length * 20 + 4;

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  pdf.setTextColor(109, 116, 111);
  pdf.text(subtitle, margin, y);
  y += 18;

  pdf.setDrawColor(46, 90, 68);
  pdf.setLineWidth(1.2);
  pdf.line(margin, y, pageWidth - margin, y);
  pdf.setDrawColor(228, 222, 212);
  pdf.setLineWidth(0.5);
  y += 18;

  const plainLines = markdownContent
    .replace(/\r/g, '')
    .split('\n')
    .map((line) => line.replace(/^#{1,4}\s+/, '').replace(/\*\*/g, '').replace(/`/g, ''));

  pdf.setFontSize(10.5);
  pdf.setTextColor(75, 82, 77);

  for (const rawLine of plainLines) {
    if (!rawLine.trim()) {
      y += 8;
      continue;
    }
    const wrapped = pdf.splitTextToSize(rawLine, maxLineWidth) as string[];
    for (const w of wrapped) {
      if (y > pageHeight - 48) {
        pdf.addPage();
        y = 48;
      }
      pdf.text(w, margin, y);
      y += 15;
    }
  }

  const safeFile = title.replace(/[^a-zA-Z0-9_\- ]+/g, '').trim().replace(/\s+/g, '_') || 'study_guide';
  pdf.save(`${safeFile}.pdf`);
}

export interface SseEvent {
  event: string;
  data: unknown;
}

export async function apiStreamSse(
  path: string,
  options: {
    body: unknown;
    signal?: AbortSignal;
    timeoutMs?: number;
    onEvent: (ev: SseEvent) => void;
  }
): Promise<void> {
  const timeoutMs = options.timeoutMs ?? 65_000;
  const internalController = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => internalController.abort();
  if (options.signal) {
    if (options.signal.aborted) {
      throw new Error('Request cancelled.');
    }
    options.signal.addEventListener('abort', onCallerAbort, { once: true });
  }

  let idleTimer: ReturnType<typeof setTimeout> | null = null;
  const resetIdleTimer = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(() => {
      timedOut = true;
      internalController.abort();
    }, timeoutMs);
  };
  resetIdleTimer();

  const clearTimersAndListeners = () => {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (options.signal) {
      options.signal.removeEventListener('abort', onCallerAbort);
    }
  };

  try {
    assertApiBaseConfigured();
    const authHeaders = await getAuthHeaders();
    const response = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        ...authHeaders,
      },
      body: JSON.stringify(options.body),
      signal: internalController.signal,
    });

    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try {
        const err = (await response.json()) as { error?: string };
        if (err.error) message = err.error;
      } catch {
        // keep default message
      }
      const httpErr = new Error(message) as Error & { status?: number };
      httpErr.status = response.status;
      throw httpErr;
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (!contentType.includes('text/event-stream')) {
      throw new Error('Streaming event-stream response was not returned by server.');
    }

    if (!response.body) {
      throw new Error('Streaming response body is empty.');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    const dispatchBlock = (rawBlock: string) => {
      const lines = rawBlock.split(/\r?\n/);
      let eventName = 'message';
      const dataLines: string[] = [];
      for (const line of lines) {
        if (!line || line.startsWith(':')) continue;
        if (line.startsWith('event:')) {
          eventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          dataLines.push(line.slice(5).trim());
        }
      }
      if (!dataLines.length) return;
      const joined = dataLines.join('\n');
      try {
        options.onEvent({ event: eventName, data: JSON.parse(joined) });
      } catch {
        options.onEvent({ event: eventName, data: joined });
      }
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        resetIdleTimer();
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
        let sepIdx = buffer.indexOf('\n\n');
        while (sepIdx !== -1) {
          const block = buffer.slice(0, sepIdx).trim();
          buffer = buffer.slice(sepIdx + 2);
          if (block) dispatchBlock(block);
          sepIdx = buffer.indexOf('\n\n');
        }
      }
      const trailing = buffer.trim();
      if (trailing) dispatchBlock(trailing);
    } catch (readErr) {
      try {
        await reader.cancel();
      } catch {
        // ignore cancel error
      }
      throw readErr;
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // ignore
      }
    }
  } catch (err) {
    if (timedOut) {
      const timeoutErr = new Error('The AI request timed out before finishing. Please tap Retry.');
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimersAndListeners();
  }
}

export async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Failed to read file: ${file.name}`));
    reader.readAsDataURL(file);
  });
}

/**
 * Resizes and compresses oversized camera/gallery images before base64 upload
 * (max 2048px edge, JPEG 0.88) to preserve crisp handwritten equations and
 * diagrams while keeping mobile uploads fast. Leaves small images untouched.
 */
export async function optimizeImageForAi(
  file: File,
  maxDimension = 2048,
  quality = 0.88
): Promise<{ base64Data: string; mimeType: string; sizeBytes: number }> {
  // Skip compression for already-compact images or animated GIFs
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size <= 350 * 1024) {
    const base64Data = await fileToBase64(file);
    return { base64Data, mimeType: file.type, sizeBytes: file.size };
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image for optimization.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const targetW = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
    const targetH = Math.max(1, Math.round((img.naturalHeight || 1) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const base64Data = await fileToBase64(file);
      return { base64Data, mimeType: file.type, sizeBytes: file.size };
    }

    // Fill white background before JPEG encoding so transparent diagrams stay legible
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const outMime = 'image/jpeg';
    const dataUrl = canvas.toDataURL(outMime, quality);
    const commaIdx = dataUrl.indexOf(',');
    const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
    const approxBytes = Math.round((base64Data.length * 3) / 4);

    if (approxBytes >= file.size * 0.95) {
      const origBase64 = await fileToBase64(file);
      return { base64Data: origBase64, mimeType: file.type, sizeBytes: file.size };
    }

    return { base64Data, mimeType: outMime, sizeBytes: approxBytes };
  } catch {
    const base64Data = await fileToBase64(file);
    return { base64Data, mimeType: file.type, sizeBytes: file.size };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
