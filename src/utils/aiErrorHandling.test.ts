import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAiErrorMessage,
  isDailyQuotaError,
  isModelUnavailableError,
  isRateLimitError,
  isRetryableUpstreamError,
  isTimeoutError,
  isUnsupportedStreamError,
} from './aiErrorHandling';

test('classifies daily quota errors and avoids retrying them', () => {
  const err = new Error(
    '429 Rate limit exceeded for model gemini-helium (limit: 20 requests per day on Free Tier).'
  );
  assert.equal(isDailyQuotaError(err), true);
  assert.equal(isRateLimitError(err), true);
  assert.equal(isRetryableUpstreamError(err), false);
  assert.match(formatAiErrorMessage(err), /quota exceeded/i);
});

test('maps missing and invalid API key errors without leaking key values', () => {
  assert.match(
    formatAiErrorMessage(new Error('No AI provider API key is configured.')),
    /default gemini api key is not configured/i
  );
  const leaked = new Error('API_KEY_INVALID: bad key AIzaSyD1234567890abcdefghij');
  const msg = formatAiErrorMessage(leaked);
  assert.match(msg, /invalid or expired/i);
  assert.ok(!msg.includes('AIzaSyD'));
});

test('maps auth, rate limit, model unavailable, network, timeout, and empty stream errors cleanly', () => {
  assert.match(
    formatAiErrorMessage(Object.assign(new Error('Unauthorized'), { status: 401 })),
    /sign-in session/i
  );
  assert.match(
    formatAiErrorMessage(Object.assign(new Error('Too many requests'), { status: 429 })),
    /rate limit/i
  );
  assert.equal(
    isModelUnavailableError(Object.assign(new Error('Model not found'), { status: 404 })),
    true
  );
  assert.match(
    formatAiErrorMessage(new Error('Failed to fetch')),
    /network connection interrupted/i
  );
  assert.equal(isTimeoutError(new Error('Request timed out after 65s')), true);
  assert.match(formatAiErrorMessage(new Error('Request timed out')), /timed out/i);
  assert.match(
    formatAiErrorMessage(new Error('AI stream ended before completing.')),
    /empty or incomplete/i
  );
  assert.equal(isUnsupportedStreamError(new Error('Streaming response body is empty.')), true);
  assert.equal(isRetryableUpstreamError(Object.assign(new Error('Service unavailable'), { status: 503 })), true);
  assert.equal(isRetryableUpstreamError(Object.assign(new Error('Bad key'), { status: 401 })), false);
});

test('extracts @google/genai SDK error body and maps AbortError cleanly', () => {
  const sdkInvalidKeyErr = Object.assign(
    new Error('400 API error occurred: {"httpMeta":{"response":{},"request":{}}}'),
    {
      status: 400,
      body: JSON.stringify([
        { error: { code: 400, message: 'API key not valid.', details: [{ reason: 'API_KEY_INVALID' }] } },
      ]),
    }
  );
  assert.match(formatAiErrorMessage(sdkInvalidKeyErr), /invalid or expired/i);
  assert.match(
    formatAiErrorMessage(new Error('Request aborted by client: AbortError: This operation was aborted')),
    /cancelled/i
  );
});
