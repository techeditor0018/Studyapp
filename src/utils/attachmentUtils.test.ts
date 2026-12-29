import test from 'node:test';
import assert from 'node:assert/strict';
import { appendAttachmentsWithLimit, resolveAttachmentMeta } from './attachmentUtils';

test('resolveAttachmentMeta handles standard browser MIME types', () => {
  assert.deepEqual(resolveAttachmentMeta('photo.jpg', 'image/jpeg'), {
    type: 'image',
    mimeType: 'image/jpeg',
  });
  assert.deepEqual(resolveAttachmentMeta('sheet.pdf', 'application/pdf'), {
    type: 'document',
    mimeType: 'application/pdf',
  });
  assert.deepEqual(resolveAttachmentMeta('voice.webm', 'audio/webm'), {
    type: 'audio',
    mimeType: 'audio/webm',
  });
  assert.deepEqual(resolveAttachmentMeta('clip.mp4', 'video/mp4'), {
    type: 'video',
    mimeType: 'video/mp4',
  });
});

test('resolveAttachmentMeta infers image MIME types when Android returns empty type', () => {
  assert.deepEqual(resolveAttachmentMeta('IMG_20261229.JPG', ''), {
    type: 'image',
    mimeType: 'image/jpeg',
  });
  assert.deepEqual(resolveAttachmentMeta('diagram.png', ''), {
    type: 'image',
    mimeType: 'image/png',
  });
  assert.deepEqual(resolveAttachmentMeta('notes.heic', ''), {
    type: 'image',
    mimeType: 'image/heic',
  });
  assert.deepEqual(resolveAttachmentMeta('page.webp', '  '), {
    type: 'image',
    mimeType: 'image/webp',
  });
});

test('resolveAttachmentMeta rejects unsupported formats', () => {
  assert.equal(resolveAttachmentMeta('archive.zip', 'application/zip'), null);
  assert.equal(resolveAttachmentMeta('unknownfile', ''), null);
});

test('appendAttachmentsWithLimit enforces max 4 attachments and counts skipped items', () => {
  const res1 = appendAttachmentsWithLimit(['a', 'b'], ['c', 'd', 'e']);
  assert.deepEqual(res1.next, ['a', 'b', 'c', 'd']);
  assert.equal(res1.skipped, 1);

  const res2 = appendAttachmentsWithLimit(['a', 'b', 'c', 'd'], ['e']);
  assert.deepEqual(res2.next, ['a', 'b', 'c', 'd']);
  assert.equal(res2.skipped, 1);
});
