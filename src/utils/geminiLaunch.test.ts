import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_ANDROID_PACKAGE,
  GEMINI_WEB_URL,
  getGeminiLaunchHref,
  isAndroidUserAgent,
  resolveGeminiPromptToCopy,
} from './geminiLaunch';

test('returns Android intent URL targeting the official Gemini app on standalone Android', () => {
  const androidUa = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36';
  assert.equal(isAndroidUserAgent(androidUa), true);
  const href = getGeminiLaunchHref(androidUa, false);
  assert.ok(href.startsWith('intent://gemini.google.com/app#Intent;'));
  assert.ok(href.includes(`package=${GEMINI_ANDROID_PACKAGE}`));
  assert.ok(href.includes(`S.browser_fallback_url=${encodeURIComponent(GEMINI_WEB_URL)}`));
});

test('returns official HTTPS App Link when Android is inside an embedded iframe', () => {
  const androidUa = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/126.0.0.0 Mobile Safari/537.36';
  assert.equal(getGeminiLaunchHref(androidUa, true), GEMINI_WEB_URL);
});

test('returns official HTTPS Gemini URL on desktop and iOS user agents', () => {
  assert.equal(isAndroidUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), false);
  assert.equal(getGeminiLaunchHref('Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)'), GEMINI_WEB_URL);
  assert.equal(getGeminiLaunchHref('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'), GEMINI_WEB_URL);
  assert.equal(getGeminiLaunchHref(undefined), GEMINI_WEB_URL);
});

test('picks current composer draft first, then latest user message, otherwise empty string', () => {
  const history = [
    { role: 'user' as const, content: 'State Gauss law' },
    { role: 'assistant' as const, content: 'Total flux equals q/e0.' },
    { role: 'user' as const, content: 'Derive field due to infinite wire' },
    { role: 'assistant' as const, content: 'Using cylindrical Gaussian surface...' },
  ];
  assert.equal(resolveGeminiPromptToCopy('  Explain Raoult law  ', history), 'Explain Raoult law');
  assert.equal(resolveGeminiPromptToCopy('   ', history), 'Derive field due to infinite wire');
  assert.equal(resolveGeminiPromptToCopy('', []), '');
});
