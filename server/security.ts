import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import path from 'node:path';

export const OFFICIAL_CBSE_HOSTS = new Set([
  'cbseacademic.nic.in',
  'www.cbseacademic.nic.in',
  'cbse.gov.in',
  'www.cbse.gov.in',
  'cbseresults.nic.in',
  'ncert.nic.in',
  'www.ncert.nic.in',
]);

export function sanitizeFilename(name: string, fallback = 'document.pdf'): string {
  const base = path.basename(name || fallback);
  const cleaned = base
    .replace(/[^a-zA-Z0-9._\- ]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._]+/, '')
    .slice(0, 120);
  return cleaned || fallback;
}

export function sanitizeId(id: string): string {
  return String(id || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
}

export function resolveSafePath(baseDir: string, ...segments: string[]): string {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, ...segments);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Invalid file path');
  }
  return resolvedTarget;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map((p) => Number(p));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (version === 6) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80:')) return true;
    if (normalized.startsWith('::ffff:')) {
      return isPrivateOrReservedIp(normalized.slice(7));
    }
    return false;
  }
  return true;
}

export interface UrlValidationResult {
  valid: boolean;
  isOfficial: boolean;
  url?: URL;
  reason?: string;
}

export async function validateExternalUrl(
  rawUrl: string,
  options: { requireOfficialHost?: boolean } = {}
): Promise<UrlValidationResult> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, isOfficial: false, reason: 'Invalid URL syntax.' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { valid: false, isOfficial: false, reason: 'Only HTTP/HTTPS URLs are allowed.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return { valid: false, isOfficial: false, reason: 'Local or internal hosts are blocked.' };
  }

  const isOfficial = OFFICIAL_CBSE_HOSTS.has(host);
  if (options.requireOfficialHost && !isOfficial) {
    return {
      valid: false,
      isOfficial: false,
      reason: `Host "${host}" is not on the official CBSE allowlist.`,
    };
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      return { valid: false, isOfficial, reason: 'Private or reserved IP addresses are blocked.' };
    }
    return { valid: true, isOfficial, url: parsed };
  }

  try {
    const records = await dns.lookup(host, { all: true });
    if (!records.length) {
      return { valid: false, isOfficial, reason: 'Could not resolve hostname.' };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return { valid: false, isOfficial, reason: 'URL resolves to a restricted network address.' };
      }
    }
  } catch {
    return { valid: false, isOfficial, reason: 'DNS resolution failed for this URL.' };
  }

  return { valid: true, isOfficial, url: parsed };
}

export function isGenuinePdfBuffer(buffer: Buffer): boolean {
  if (!buffer || buffer.length < 16) return false;
  const headerSlice = buffer.subarray(0, 1024).toString('ascii');
  return headerSlice.includes('%PDF-');
}

export function computeSha256(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

export function maskSecret(value: string): string {
  if (!value || value.length < 8) return '••••••••';
  return `${value.slice(0, 4)}••••${value.slice(-4)}`;
}

// Server-side encryption key for optional BYO external provider keys (in memory if env unset)
const rawEnvSecret = process.env.PROVIDER_ENCRYPTION_SECRET?.trim();
const ENCRYPTION_KEY = rawEnvSecret
  ? crypto.createHash('sha256').update(rawEnvSecret).digest()
  : crypto.randomBytes(32);

export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', ENCRYPTION_KEY, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(':');
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('Invalid encrypted secret format.');
  }
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    ENCRYPTION_KEY,
    Buffer.from(ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}
