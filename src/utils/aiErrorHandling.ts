export const DEFAULT_CHAT_TIMEOUT_MS = 65_000;
export const ATTACHMENT_CHAT_TIMEOUT_MS = 95_000;

export function getErrorStatusCode(err: unknown): number | undefined {
  if (!err || typeof err !== 'object') return undefined;
  const obj = err as { status?: unknown; statusCode?: unknown; cause?: { status?: unknown; statusCode?: unknown } };
  const candidate = obj.status ?? obj.statusCode ?? obj.cause?.status ?? obj.cause?.statusCode;
  return typeof candidate === 'number' ? candidate : undefined;
}

export function extractRawErrorMessage(err: unknown): string {
  if (err && typeof err === 'object') {
    const obj = err as {
      message?: unknown;
      body?: unknown;
      error?: unknown;
    };
    const parts: string[] = [];
    if (typeof obj.message === 'string' && obj.message.trim()) {
      parts.push(obj.message.trim());
    }
    if (typeof obj.body === 'string' && obj.body.trim()) {
      parts.push(obj.body.trim());
    }
    if (obj.error && typeof obj.error === 'object') {
      try {
        parts.push(JSON.stringify(obj.error));
      } catch {
        // ignore unserializable error detail
      }
    }
    if (parts.length > 0) return parts.join(' ');
  }
  if (err instanceof Error) return err.message || '';
  if (typeof err === 'string') return err;
  return '';
}

export function isDailyQuotaError(err: unknown): boolean {
  const msg = extractRawErrorMessage(err).toLowerCase();
  return (
    msg.includes('per day') ||
    msg.includes('daily quota') ||
    msg.includes('quota exceeded') ||
    msg.includes('insufficient_quota') ||
    msg.includes('billing')
  );
}

export function isRateLimitError(err: unknown): boolean {
  const status = getErrorStatusCode(err);
  const msg = extractRawErrorMessage(err).toLowerCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('resource_exhausted')
  );
}

export function isModelUnavailableError(err: unknown): boolean {
  const status = getErrorStatusCode(err);
  const msg = extractRawErrorMessage(err).toLowerCase();
  return (
    status === 404 ||
    msg.includes('model not found') ||
    msg.includes('not supported') ||
    msg.includes('model unavailable') ||
    msg.includes('unknown model')
  );
}

export function isRetryableUpstreamError(err: unknown): boolean {
  if (isDailyQuotaError(err)) return false;
  const status = getErrorStatusCode(err);
  if (status === 400 || status === 401 || status === 403 || status === 404 || status === 429) {
    return false;
  }
  if (status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  const msg = extractRawErrorMessage(err).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('overloaded') ||
    msg.includes('temporarily unavailable') ||
    msg.includes('econnreset') ||
    msg.includes('socket hang up')
  );
}

export function isUnsupportedStreamError(err: unknown): boolean {
  const msg = extractRawErrorMessage(err).toLowerCase();
  return (
    msg.includes('stream') &&
    (msg.includes('not supported') ||
      msg.includes('unsupported') ||
      msg.includes('empty') ||
      msg.includes('event-stream'))
  );
}

export function isTimeoutError(err: unknown): boolean {
  const msg = extractRawErrorMessage(err).toLowerCase();
  return (
    (err instanceof Error && err.name === 'TimeoutError') ||
    msg.includes('timed out') ||
    msg.includes('timeout')
  );
}

function redactPossibleKeys(text: string): string {
  return text
    .replace(/AIza[0-9A-Za-z\-_]{20,}/g, '[redacted-key]')
    .replace(/sk-[0-9A-Za-z\-_]{16,}/g, '[redacted-key]')
    .replace(/Bearer\s+[0-9A-Za-z\-_.]{16,}/gi, 'Bearer [redacted]');
}

/**
 * Converts raw upstream/network/auth errors into clear, actionable messages
 * suitable for display in the AI Teacher chat UI. Never leaks API keys.
 */
export function formatAiErrorMessage(err: unknown): string {
  const status = getErrorStatusCode(err);
  const raw = redactPossibleKeys(extractRawErrorMessage(err)).trim();
  const lower = raw.toLowerCase();

  if (
    (err instanceof Error && err.name === 'AbortError') ||
    lower.includes('request cancelled') ||
    lower.includes('request canceled') ||
    lower.includes('request aborted') ||
    lower.includes('operation was aborted')
  ) {
    return 'Request cancelled.';
  }

  if (isTimeoutError(err)) {
    return 'The AI request timed out before finishing. Please tap Retry.';
  }

  if (
    lower.includes('api key is not configured') ||
    lower.includes('not set in server environment') ||
    lower.includes('missing api key') ||
    lower.includes('no ai provider is configured') ||
    lower.includes('no ai provider api key is configured')
  ) {
    return 'The default Gemini API key is not configured on the server. Check Settings > Secrets or choose another provider in Settings.';
  }

  if (
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('invalid api key') ||
    lower.includes('incorrect api key') ||
    lower.includes('invalid x-api-key')
  ) {
    return 'The configured AI API key is invalid or expired. Check your provider key in Settings or server secrets.';
  }

  if (
    status === 401 ||
    lower.includes('authentication required') ||
    lower.includes('invalid or expired session') ||
    lower.includes('please sign in')
  ) {
    return 'Your sign-in session expired or is missing. Please sign in with Google and retry.';
  }

  if (isDailyQuotaError(err)) {
    return 'Daily AI API quota exceeded for the current model. Please retry after quota resets, switch providers in Settings, or upgrade your API tier.';
  }

  if (isRateLimitError(err)) {
    return 'Too many AI requests right now (rate limit reached). Please wait a few seconds and tap Retry.';
  }

  if (isModelUnavailableError(err)) {
    return 'The selected AI model is currently unavailable. Please choose another model in Settings or retry.';
  }

  if (
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('network error') ||
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset')
  ) {
    return 'Network connection interrupted while reaching the AI server. Check your internet and tap Retry.';
  }

  if (
    lower.includes('empty response') ||
    lower.includes('empty stream') ||
    lower.includes('invalid ai response') ||
    lower.includes('no response received') ||
    lower.includes('stream ended')
  ) {
    return 'The AI returned an empty or incomplete response. Please tap Retry.';
  }

  if (status && status >= 500) {
    return `AI service is temporarily unavailable (HTTP ${status}). Please tap Retry in a moment.`;
  }

  if (lower.includes('not available or disabled')) {
    return 'The selected AI provider is disabled or unavailable. Check your active provider in Settings.';
  }

  if (raw.length > 0 && raw.length <= 220) {
    return raw;
  }

  return 'Unable to reach the AI Teacher right now. Please tap Retry.';
}
