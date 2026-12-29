import type { ResolvedQuestionType } from './subjectDetector.ts';

export type GeminiThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

/**
 * Selects the fastest safe thinking_level for Gemini models based on model capability
 * and task complexity. Never returns unsupported levels (e.g. 'minimal' on gemini-4-*).
 */
export function selectGeminiThinkingLevel(params: {
  model: string;
  questionType?: ResolvedQuestionType | null;
  promptLength: number;
  hasAttachments: boolean;
  hasHistory: boolean;
}): GeminiThinkingLevel | undefined {
  const m = (params.model || '').toLowerCase();
  if (!m.startsWith('gemini-')) return undefined;

  const isComplexTask =
    params.questionType === 'numerical' ||
    params.questionType === 'derivation' ||
    params.hasAttachments ||
    params.promptLength > 380;

  if (m === 'gemini-3.5-flash-lite') {
    return isComplexTask ? 'low' : 'minimal';
  }

  if (m === 'gemini-helium') {
    if (isComplexTask) return 'low';
    if (params.questionType === 'doubt' && params.promptLength <= 220 && !params.hasHistory) {
      return 'minimal';
    }
    return 'low';
  }

  // gemini-4-neon, gemini-4-hydrogen, gemini-4-argon, gemini-4-carbon do NOT support 'minimal'
  if (m.startsWith('gemini-4-')) {
    return isComplexTask ? 'medium' : 'low';
  }

  return 'low';
}

/**
 * Trims conversation history to bound input tokens and keep long-conversation TTFT fast,
 * while preserving the most recent turns and question context.
 */
export function compressConversationHistory(
  history: HistoryMessage[] | undefined,
  maxMessages = 8,
  maxCharsPerMessage = 1400
): HistoryMessage[] {
  if (!history || history.length === 0) return [];
  return history.slice(-maxMessages).map((msg, idx, arr) => {
    const isLatestTurn = idx >= arr.length - 2;
    const limit = isLatestTurn ? Math.max(maxCharsPerMessage, 2200) : maxCharsPerMessage;
    const trimmed = msg.content.trim();
    if (trimmed.length <= limit) return { role: msg.role, content: trimmed };
    return {
      role: msg.role,
      content: `${trimmed.slice(0, limit).trimEnd()}\n…[trimmed for speed]`,
    };
  });
}

/**
 * Builds a lean, high-signal system instruction tailored to the detected/selected subject
 * and question type so we send far fewer redundant tokens per request without sacrificing quality.
 */
export function buildCompactSystemInstruction(params: {
  studentClass?: string;
  hintSubject?: string | null;
  manualSubject?: boolean;
  questionType?: ResolvedQuestionType | null;
  manualQuestionType?: boolean;
  memorySummary?: string;
}): string {
  const classLabel = params.studentClass ? `CBSE Class ${params.studentClass} ` : '';
  const hintSubject = params.hintSubject && params.hintSubject !== 'Unknown' && params.hintSubject !== 'Mixed'
    ? params.hintSubject
    : null;

  const subjectLine =
    params.manualSubject && hintSubject
      ? `Subject (manual): ${hintSubject}. Solve within ${hintSubject} unless an attachment clearly contradicts it.`
      : hintSubject
        ? `Likely subject: ${hintSubject} (override if the prompt/attachment belongs to another subject).`
        : 'Auto-detect subject from the prompt, attachments, and context. Never default to Physics.';

  let styleLine: string;
  if (params.questionType === 'numerical') {
    styleLine =
      'Structure: Given (with units) → To Find → Formula → Step-by-step substitution → Final Answer with SI units.';
  } else if (params.questionType === 'derivation') {
    styleLine =
      'Structure: Aim → Starting Principle → Setup/labels → Every algebraic/calculus step clearly explained → Final Derived Formula (units/conditions).';
  } else if (params.questionType === 'doubt') {
    styleLine =
      'Structure: Simple, clear explanation with concise headings, intuition, and a concrete example (use a compact table when comparing two concepts).';
  } else {
    styleLine =
      'Adapt structure to the question: concept (clear headings + example/table), numerical (Given → Formula → Steps → Final Answer with units), or derivation (Aim → Principle → Full Steps → Final Formula).';
  }

  const lines = [
    `You are Smart Owl, an accurate, concise ${classLabel}academic teacher for all school subjects.`,
    subjectLine,
    styleLine,
    'Formatting: Clean Markdown. Wrap inline math in $...$ and display equations in $$...$$ on their own lines (never bare [...]). Use standard KaTeX LaTeX (\\frac, \\int, \\sum, \\sqrt, \\lim, \\vec, matrices) and \\ce{...} for chemistry. Keep math inside tables inline.',
    'Follow explicit student style requests (short board answer, hints only, deep dive, practice). Do not invent citations or guarantee exam appearance.',
    params.memorySummary?.trim() ? `Student context (use softly if relevant): ${params.memorySummary.trim().slice(0, 600)}` : '',
    'End with 1 brief check-in question (unless hints-only).',
    'Last 2 lines MUST be exactly:\n[[SUBJECT: <SubjectName>]]\n[[MODE: <doubt|numerical|derivation>]]',
  ].filter(Boolean);

  return lines.join('\n');
}

/**
 * Strips complete or partial trailing [[SUBJECT: ...]] / [[MODE: ...]] metadata tags
 * while streaming so internal control tags never flicker inside the chat UI.
 */
export function stripStreamingTags(raw: string): string {
  if (!raw) return '';
  let text = raw
    .replace(/\n?\[\[SUBJECT:\s*[^\]]*\]\]/gi, '')
    .replace(/\n?\[\[MODE:\s*[^\]]*\]\]/gi, '');

  // Hide an incomplete trailing tag while the last tokens are still arriving (e.g. "\n[[SUB" or "\n[")
  const partialIdx = text.lastIndexOf('[[');
  if (partialIdx !== -1 && text.length - partialIdx < 48) {
    const tail = text.slice(partialIdx);
    if (!tail.includes(']]') && /^\[\[(?:[A-Z]*|[A-Z]+:\s*[^\]]*)$/i.test(tail)) {
      text = text.slice(0, partialIdx);
    }
  } else if (text.endsWith('[')) {
    const prev = text.slice(-2);
    if (prev === '\n[' || prev === ' [') {
      text = text.slice(0, -1);
    }
  }

  return text.trimEnd();
}

/**
 * Safely closes dangling math/code delimiters during live token-by-token streaming
 * so KaTeX and Markdown never flash unparsed raw blocks or syntax errors mid-stream.
 */
export function stabilizeStreamingMarkdown(raw: string): string {
  if (!raw) return '';
  let text = raw;

  // Close an unclosed fenced code block temporarily while streaming
  const fenceMatches = text.match(/```/g);
  if (fenceMatches && fenceMatches.length % 2 === 1) {
    text += '\n```';
  }

  // Close an unclosed display math $$ block temporarily while streaming
  const displayMatches = text.match(/\$\$/g);
  if (displayMatches && displayMatches.length % 2 === 1) {
    text += '\n$$';
  }

  return text;
}

/**
 * Generates a cache key ONLY for standalone, strictly non-personal CBSE concept queries.
 * Returns null whenever history, attachments, memorySummary, or compare mode exist so
 * one student's private context is never cached or shared with another user.
 */
export function buildPublicConceptCacheKey(params: {
  prompt: string;
  historyCount: number;
  attachmentCount: number;
  memorySummary?: string;
  studentClass?: string;
  subject?: string;
  questionType?: string;
  providerId?: string;
  model?: string;
  compareMode?: boolean;
}): string | null {
  if (
    params.historyCount > 0 ||
    params.attachmentCount > 0 ||
    Boolean(params.memorySummary?.trim()) ||
    params.compareMode
  ) {
    return null;
  }

  const normalizedPrompt = params.prompt.trim().toLowerCase().replace(/\s+/g, ' ');
  if (normalizedPrompt.length < 8 || normalizedPrompt.length > 260) {
    return null;
  }

  // Avoid caching personal or first-person requests ("my answer", "check my", "i got", "remind me")
  if (/\b(my|mine|me|i got|i solved|i wrote|check this|grade this|my score|my name)\b/i.test(normalizedPrompt)) {
    return null;
  }

  const providerKey = params.providerId || '';
  // Never cache custom or user-keyed provider responses globally
  if (!providerKey || providerKey !== 'builtin-inferway') {
    return null;
  }

  return [
    'pubv1',
    params.studentClass || '12',
    (params.subject || 'auto').toLowerCase(),
    (params.questionType || 'auto').toLowerCase(),
    (params.model || 'gemini-helium').toLowerCase(),
    normalizedPrompt,
  ].join('|');
}
