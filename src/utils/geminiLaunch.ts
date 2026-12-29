export const GEMINI_WEB_URL = 'https://gemini.google.com/app';
export const GEMINI_ANDROID_PACKAGE = 'com.google.android.apps.bard';

export function isAndroidUserAgent(userAgent?: string): boolean {
  if (!userAgent) return false;
  return /android/i.test(userAgent);
}

/**
 * Returns a safe launch href that opens the official Google Gemini app directly
 * on standalone Android (with HTTPS fallback if not installed) and uses the
 * official HTTPS App Link inside iframes/desktop/iOS so Google never blocks it
 * with "refused to connect".
 */
export function getGeminiLaunchHref(userAgent?: string, isEmbedded = false): string {
  if (isAndroidUserAgent(userAgent) && !isEmbedded) {
    const fallback = encodeURIComponent(GEMINI_WEB_URL);
    return `intent://gemini.google.com/app#Intent;scheme=https;package=${GEMINI_ANDROID_PACKAGE};S.browser_fallback_url=${fallback};end`;
  }
  return GEMINI_WEB_URL;
}

/**
 * Selects the best question text to copy when launching Gemini:
 * 1) Current draft in the composer box
 * 2) Latest user message in the active conversation
 */
export function resolveGeminiPromptToCopy(
  draftInput: string,
  messages: Array<{ role: 'user' | 'assistant'; content: string }>
): string {
  const trimmedDraft = draftInput.trim();
  if (trimmedDraft) return trimmedDraft;

  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === 'user' && messages[i].content.trim()) {
      return messages[i].content.trim();
    }
  }
  return '';
}
