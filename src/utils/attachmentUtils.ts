import type { PendingAttachment } from '../types';

export const MAX_CHAT_ATTACHMENTS = 4;

const IMAGE_EXT_MIME: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  bmp: 'image/bmp',
  heic: 'image/heic',
  heif: 'image/heif',
  avif: 'image/avif',
  svg: 'image/svg+xml',
};

const OTHER_EXT_MIME: Record<string, { type: PendingAttachment['type']; mimeType: string }> = {
  pdf: { type: 'document', mimeType: 'application/pdf' },
  mp3: { type: 'audio', mimeType: 'audio/mpeg' },
  wav: { type: 'audio', mimeType: 'audio/wav' },
  m4a: { type: 'audio', mimeType: 'audio/mp4' },
  ogg: { type: 'audio', mimeType: 'audio/ogg' },
  aac: { type: 'audio', mimeType: 'audio/aac' },
  mp4: { type: 'video', mimeType: 'video/mp4' },
  webm: { type: 'video', mimeType: 'video/webm' },
};

export interface ResolvedAttachmentMeta {
  type: PendingAttachment['type'];
  mimeType: string;
}

/**
 * Resolves attachment category and MIME type cleanly.
 * Falls back to filename extension because Android Photo Picker / WebView
 * occasionally returns an empty `file.type` for gallery photos.
 */
export function resolveAttachmentMeta(fileName: string, rawMimeType: string): ResolvedAttachmentMeta | null {
  const mime = (rawMimeType || '').trim().toLowerCase();
  if (mime.startsWith('image/')) return { type: 'image', mimeType: mime };
  if (mime === 'application/pdf') return { type: 'document', mimeType: mime };
  if (mime.startsWith('audio/')) return { type: 'audio', mimeType: mime };
  if (mime.startsWith('video/')) return { type: 'video', mimeType: mime };

  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx === -1) return null;
  const ext = fileName.slice(dotIdx + 1).toLowerCase();

  if (IMAGE_EXT_MIME[ext]) {
    return { type: 'image', mimeType: IMAGE_EXT_MIME[ext] };
  }
  if (OTHER_EXT_MIME[ext]) {
    return OTHER_EXT_MIME[ext];
  }
  return null;
}

/**
 * Appends newly selected attachments up to the maximum limit and reports
 * how many were skipped if the user selected more than allowed.
 */
export function appendAttachmentsWithLimit<T>(
  existing: T[],
  incoming: T[],
  maxCount = MAX_CHAT_ATTACHMENTS
): { next: T[]; skipped: number } {
  const remaining = Math.max(0, maxCount - existing.length);
  const accepted = incoming.slice(0, remaining);
  return {
    next: [...existing, ...accepted],
    skipped: Math.max(0, incoming.length - accepted.length),
  };
}
