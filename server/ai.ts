import { GoogleGenAI } from '@google/genai';
import crypto from 'node:crypto';
import {
  isRetryableUpstreamError,
  isUnsupportedStreamError,
} from '../src/utils/aiErrorHandling.ts';
import type { GeminiThinkingLevel } from '../src/utils/aiPerformance.ts';
import { decryptSecret, encryptSecret, maskSecret, validateExternalUrl } from './security.ts';

export const DEFAULT_GEMINI_PROVIDER_ID = 'builtin-gemini';
export const DEFAULT_GEMINI_MODEL = 'gemini-helium';

export function getDefaultGeminiApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() || '';
}

export type ProviderKind = 'gemini' | 'openai' | 'anthropic' | 'custom';

export interface StoredProviderConfig {
  id: string;
  userId: string;
  name: string;
  kind: ProviderKind;
  model: string;
  endpoint?: string;
  encryptedApiKey: string;
  keyPreview: string;
  enabled: boolean;
  lastStatus: 'untested' | 'connected' | 'error';
  lastError?: string;
  updatedAt: string;
}

export interface PublicProviderConfig {
  id: string;
  name: string;
  kind: ProviderKind;
  model: string;
  endpoint?: string;
  keyPreview: string;
  enabled: boolean;
  builtIn: boolean;
  lastStatus: 'connected' | 'untested' | 'error';
  lastError?: string;
  updatedAt: string;
}

// Per-user encrypted provider configs held in server memory (never exposed to browser)
const userProviders = new Map<string, StoredProviderConfig[]>();

// Reuse GoogleGenAI clients per API key hash so HTTP connections & keep-alive pools stay warm
const geminiClientCache = new Map<string, GoogleGenAI>();
const MAX_CLIENT_CACHE = 32;

function getOrCreateGeminiClient(apiKey: string): GoogleGenAI {
  const keyHash = crypto.createHash('sha256').update(apiKey).digest('hex').slice(0, 24);
  const existing = geminiClientCache.get(keyHash);
  if (existing) return existing;

  if (geminiClientCache.size >= MAX_CLIENT_CACHE) {
    const oldest = geminiClientCache.keys().next().value;
    if (oldest) geminiClientCache.delete(oldest);
  }

  const client = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
  geminiClientCache.set(keyHash, client);
  return client;
}

// Bounded, short-TTL cache strictly for non-personal, standalone built-in Gemini concept queries
interface PublicCacheEntry {
  text: string;
  providerName: string;
  providerKind: ProviderKind;
  model: string;
  detectedSubject?: string;
  detectedQuestionType?: 'doubt' | 'numerical' | 'derivation';
  expiresAt: number;
}

const publicConceptCache = new Map<string, PublicCacheEntry>();
const PUBLIC_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_PUBLIC_CACHE = 120;

export function getCachedPublicConcept(key: string | null): PublicCacheEntry | null {
  if (!key) return null;
  const hit = publicConceptCache.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= Date.now()) {
    publicConceptCache.delete(key);
    return null;
  }
  // Refresh insertion order for lightweight LRU behavior
  publicConceptCache.delete(key);
  publicConceptCache.set(key, hit);
  return hit;
}

export function setCachedPublicConcept(
  key: string | null,
  entry: Omit<PublicCacheEntry, 'expiresAt'>
): void {
  if (!key || !entry.text.trim()) return;
  if (publicConceptCache.size >= MAX_PUBLIC_CACHE) {
    const oldest = publicConceptCache.keys().next().value;
    if (oldest) publicConceptCache.delete(oldest);
  }
  publicConceptCache.set(key, {
    ...entry,
    expiresAt: Date.now() + PUBLIC_CACHE_TTL_MS,
  });
}

// Per-user in-flight deduplication for non-streaming requests
const inFlightRequests = new Map<string, Promise<AiCompletionResult>>();

function getDefaultProviderId(userId: string): string {
  if (getDefaultGeminiApiKey()) return DEFAULT_GEMINI_PROVIDER_ID;
  const enabledCustom = (userProviders.get(userId) || []).find((p) => p.enabled);
  return enabledCustom?.id || DEFAULT_GEMINI_PROVIDER_ID;
}

function normalizeProviderId(userId: string, providerId?: string): string {
  if (!providerId || providerId === 'builtin-inferway' || providerId === DEFAULT_GEMINI_PROVIDER_ID) {
    return DEFAULT_GEMINI_PROVIDER_ID;
  }
  return providerId;
}

export function listPublicProviders(userId: string): PublicProviderConfig[] {
  const hasGeminiKey = Boolean(getDefaultGeminiApiKey());
  const builtInGemini: PublicProviderConfig = {
    id: DEFAULT_GEMINI_PROVIDER_ID,
    name: 'Google Gemini (Default)',
    kind: 'gemini',
    model: DEFAULT_GEMINI_MODEL,
    keyPreview: hasGeminiKey ? 'Server Configured' : 'Not Configured',
    enabled: hasGeminiKey,
    builtIn: true,
    lastStatus: hasGeminiKey ? 'connected' : 'error',
    lastError: hasGeminiKey ? undefined : 'GEMINI_API_KEY is not set in server secrets.',
    updatedAt: new Date().toISOString(),
  };

  const customList = (userProviders.get(userId) || []).map<PublicProviderConfig>((p) => ({
    id: p.id,
    name: p.name,
    kind: p.kind,
    model: p.model,
    endpoint: p.endpoint,
    keyPreview: p.keyPreview,
    enabled: p.enabled,
    builtIn: false,
    lastStatus: p.lastStatus,
    lastError: p.lastError,
    updatedAt: p.updatedAt,
  }));

  return [builtInGemini, ...customList];
}

export function resolveProviderMeta(
  userId: string,
  providerId?: string
): { id: string; name: string; kind: ProviderKind; model: string } {
  const resolvedId =
    !providerId || providerId === 'builtin-inferway'
      ? getDefaultProviderId(userId)
      : normalizeProviderId(userId, providerId);

  if (resolvedId === DEFAULT_GEMINI_PROVIDER_ID) {
    return {
      id: DEFAULT_GEMINI_PROVIDER_ID,
      name: 'Google Gemini (Default)',
      kind: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
    };
  }
  const stored = getUserStoredProvider(userId, resolvedId);
  if (!stored) {
    return {
      id: resolvedId,
      name: 'Custom Provider',
      kind: 'custom',
      model: 'unknown',
    };
  }
  return {
    id: stored.id,
    name: stored.name,
    kind: stored.kind,
    model: stored.model,
  };
}

export function upsertUserProvider(
  userId: string,
  input: {
    id?: string;
    name: string;
    kind: ProviderKind;
    model: string;
    endpoint?: string;
    apiKey?: string;
    enabled: boolean;
  }
): PublicProviderConfig {
  const existingList = userProviders.get(userId) || [];
  const existing = input.id ? existingList.find((p) => p.id === input.id) : undefined;

  if (!existing && !input.apiKey?.trim()) {
    throw new Error('API key is required when adding a new provider.');
  }

  const encryptedApiKey = input.apiKey?.trim()
    ? encryptSecret(input.apiKey.trim())
    : existing!.encryptedApiKey;

  const keyPreview = input.apiKey?.trim()
    ? maskSecret(input.apiKey.trim())
    : existing!.keyPreview;

  const record: StoredProviderConfig = {
    id: existing?.id || `prov_${crypto.randomBytes(6).toString('hex')}`,
    userId,
    name: input.name.trim(),
    kind: input.kind,
    model: input.model.trim(),
    endpoint: input.endpoint?.trim() || undefined,
    encryptedApiKey,
    keyPreview,
    enabled: input.enabled,
    lastStatus: 'untested',
    updatedAt: new Date().toISOString(),
  };

  const next = existing
    ? existingList.map((p) => (p.id === existing.id ? record : p))
    : [...existingList, record];

  userProviders.set(userId, next);

  return {
    id: record.id,
    name: record.name,
    kind: record.kind,
    model: record.model,
    endpoint: record.endpoint,
    keyPreview: record.keyPreview,
    enabled: record.enabled,
    builtIn: false,
    lastStatus: record.lastStatus,
    updatedAt: record.updatedAt,
  };
}

export function deleteUserProvider(userId: string, providerId: string): boolean {
  const existingList = userProviders.get(userId) || [];
  const filtered = existingList.filter((p) => p.id !== providerId);
  if (filtered.length === existingList.length) return false;
  userProviders.set(userId, filtered);
  return true;
}

export function getUserStoredProvider(userId: string, providerId: string): StoredProviderConfig | undefined {
  return (userProviders.get(userId) || []).find((p) => p.id === providerId);
}

export function setProviderTestStatus(
  userId: string,
  providerId: string,
  status: 'connected' | 'error',
  lastError?: string
): void {
  const list = userProviders.get(userId) || [];
  const updated = list.map((p) =>
    p.id === providerId ? { ...p, lastStatus: status, lastError, updatedAt: new Date().toISOString() } : p
  );
  userProviders.set(userId, updated);
}

export interface MultimodalAttachment {
  type: 'image' | 'document' | 'audio' | 'video';
  mimeType: string;
  base64Data: string;
  name?: string;
}

export interface AiCompletionRequest {
  userId: string;
  providerId?: string;
  model?: string;
  prompt: string;
  systemInstruction?: string;
  attachments?: MultimodalAttachment[];
  jsonSchema?: Record<string, unknown>;
  thinkingLevel?: GeminiThinkingLevel;
  fallbackEnabled?: boolean;
  fallbackProviderId?: string;
  signal?: AbortSignal;
}

export interface AiCompletionResult {
  text: string;
  providerName: string;
  providerKind: ProviderKind;
  model: string;
  usedFallback?: boolean;
  sources?: Array<{ url: string; title?: string }>;
  ttftMs?: number;
  totalMs?: number;
}

async function runWithRetry<T>(fn: () => Promise<T>, maxRetries = 1, signal?: AbortSignal): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (signal?.aborted) {
      throw new Error('Request cancelled.');
    }
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (signal?.aborted) throw err;
      // Never retry daily quota 429s or invalid key/auth/model-not-found errors
      if (!isRetryableUpstreamError(err) || attempt === maxRetries) break;
      await new Promise((r) => setTimeout(r, 450 * Math.pow(2, attempt)));
    }
  }
  throw lastErr;
}

function buildGeminiInput(prompt: string, attachments?: MultimodalAttachment[]) {
  if (!attachments || attachments.length === 0) return prompt;
  return [
    ...attachments.map((att) => ({
      type: att.type,
      mime_type: att.mimeType,
      data: att.base64Data,
    })),
    { type: 'text' as const, text: prompt },
  ];
}

export async function callGeminiInteraction(params: {
  apiKey?: string;
  model?: string;
  prompt: string;
  systemInstruction?: string;
  attachments?: MultimodalAttachment[];
  jsonSchema?: Record<string, unknown>;
  thinkingLevel?: GeminiThinkingLevel;
  useGoogleSearch?: boolean;
  signal?: AbortSignal;
}): Promise<{ text: string; model: string; sources: Array<{ url: string; title?: string }> }> {
  const apiKey = params.apiKey?.trim() || getDefaultGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Check Settings > Secrets.');
  }

  const client = getOrCreateGeminiClient(apiKey);
  const model = params.model || 'gemini-helium';
  const input = buildGeminiInput(params.prompt, params.attachments);

  const runSingleModel = async (targetModel: string) => {
    const requestBody: Parameters<typeof client.interactions.create>[0] & { stream: false } = {
      model: targetModel,
      input,
      store: false,
      stream: false,
      ...(params.systemInstruction ? { system_instruction: params.systemInstruction } : {}),
      ...(params.thinkingLevel && targetModel === 'gemini-helium'
        ? { generation_config: { thinking_level: params.thinkingLevel } }
        : {}),
      ...(params.useGoogleSearch ? { tools: [{ type: 'google_search' as const }] } : {}),
      ...(params.jsonSchema
        ? {
            response_format: {
              type: 'text' as const,
              mime_type: 'application/json' as const,
              schema: params.jsonSchema,
            },
          }
        : {}),
    };
    return runWithRetry(
      () => client.interactions.create(requestBody, { signal: params.signal, maxRetries: 0 }),
      1,
      params.signal
    );
  };

  const activeModel = model;
  const interaction = await runSingleModel(activeModel);

  const sources: Array<{ url: string; title?: string }> = [];
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of step.content ?? []) {
        if (block.type === 'text') {
          for (const ann of block.annotations ?? []) {
            if (ann.type === 'url_citation' && ann.url) {
              sources.push({ url: ann.url, title: ann.title });
            }
          }
        }
      }
    }
  }

  const text = (interaction.output_text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty response. Please refine your prompt and retry.');
  }

  return { text, model: activeModel, sources };
}

async function streamGeminiInteraction(params: {
  apiKey?: string;
  model?: string;
  prompt: string;
  systemInstruction?: string;
  attachments?: MultimodalAttachment[];
  thinkingLevel?: GeminiThinkingLevel;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; model: string; ttftMs: number; totalMs: number; usedFallback?: boolean }> {
  const apiKey = params.apiKey?.trim() || getDefaultGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Check Settings > Secrets.');
  }

  const t0 = performance.now();
  const client = getOrCreateGeminiClient(apiKey);
  const primaryModel = params.model || 'gemini-helium';
  const input = buildGeminiInput(params.prompt, params.attachments);

  const runStreamModel = async (targetModel: string) => {
    const requestBody: Parameters<typeof client.interactions.create>[0] & { stream: true } = {
      model: targetModel,
      input,
      store: false,
      stream: true,
      ...(params.systemInstruction ? { system_instruction: params.systemInstruction } : {}),
      ...(params.thinkingLevel && targetModel === 'gemini-helium'
        ? { generation_config: { thinking_level: params.thinkingLevel } }
        : {}),
    };

    const stream = await client.interactions.create(requestBody, {
      signal: params.signal,
      maxRetries: 0,
    });
    let fullText = '';
    let ttftMs = 0;

    for await (const event of stream) {
      if (params.signal?.aborted) {
        break;
      }
      if (event.event_type === 'step.delta' && event.delta.type === 'text' && event.delta.text) {
        if (!ttftMs) ttftMs = Math.round(performance.now() - t0);
        fullText += event.delta.text;
        params.onDelta(event.delta.text);
      }
    }

    const totalMs = Math.round(performance.now() - t0);
    if (params.signal?.aborted) {
      const abortErr = new Error('Request cancelled.');
      abortErr.name = 'AbortError';
      throw abortErr;
    }
    if (!fullText.trim()) {
      throw new Error('Gemini returned an empty response. Please refine your prompt and retry.');
    }

    return { text: fullText, model: targetModel, ttftMs: ttftMs || totalMs, totalMs };
  };

  let emittedAny = false;
  const origOnDelta = params.onDelta;
  const trackedDelta = (chunk: string) => {
    if (chunk) emittedAny = true;
    origOnDelta(chunk);
  };
  params.onDelta = trackedDelta;
  return runStreamModel(primaryModel);
}

async function consumeSseLines(
  body: ReadableStream<Uint8Array>,
  signal: AbortSignal | undefined,
  onData: (data: string) => void
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      if (signal?.aborted) break;
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        onData(payload);
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // ignore cancel errors
    }
  }
}

async function callOpenAiCompatible(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  prompt: string;
  systemInstruction?: string;
  attachments?: MultimodalAttachment[];
  jsonMode?: boolean;
  signal?: AbortSignal;
}): Promise<string> {
  const urlCheck = await validateExternalUrl(params.endpoint, { requireOfficialHost: false });
  if (!urlCheck.valid || !urlCheck.url) {
    throw new Error(`Invalid provider endpoint: ${urlCheck.reason}`);
  }

  const content: Array<Record<string, unknown>> = [{ type: 'text', text: params.prompt }];
  for (const att of params.attachments || []) {
    if (att.type === 'image') {
      content.push({
        type: 'image_url',
        image_url: { url: `data:${att.mimeType};base64,${att.base64Data}` },
      });
    }
  }

  const messages: Array<Record<string, unknown>> = [];
  if (params.systemInstruction) {
    messages.push({ role: 'system', content: params.systemInstruction });
  }
  messages.push({ role: 'user', content: content.length === 1 ? params.prompt : content });

  const body: Record<string, unknown> = {
    model: params.model,
    messages,
  };
  if (params.jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const timeoutSignal = AbortSignal.timeout(45000);
  const res = await fetch(urlCheck.url.toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: params.signal ? AbortSignal.any([params.signal, timeoutSignal]) : timeoutSignal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Provider HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const text = data.choices?.[0]?.message?.content?.trim();
  if (!text) {
    throw new Error('Provider returned an empty message.');
  }
  return text;
}

async function streamOpenAiCompatible(params: {
  endpoint: string;
  apiKey: string;
  model: string;
  prompt: string;
  systemInstruction?: string;
  attachments?: MultimodalAttachment[];
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; ttftMs: number; totalMs: number }> {
  const t0 = performance.now();
  const urlCheck = await validateExternalUrl(params.endpoint, { requireOfficialHost: false });
  if (!urlCheck.valid || !urlCheck.url) {
    throw new Error(`Invalid provider endpoint: ${urlCheck.reason}`);
  }

  const content: Array<Record<string, unknown>> = [{ type: 'text', text: params.prompt }];
  for (const att of params.attachments || []) {
    if (att.type === 'image') {
      content.push({
        type: 'image_url',
        image_url: { url: `data:${att.mimeType};base64,${att.base64Data}` },
      });
    }
  }

  const messages: Array<Record<string, unknown>> = [];
  if (params.systemInstruction) {
    messages.push({ role: 'system', content: params.systemInstruction });
  }
  messages.push({ role: 'user', content: content.length === 1 ? params.prompt : content });

  const timeoutSignal = AbortSignal.timeout(60000);
  const res = await fetch(urlCheck.url.toString(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${params.apiKey}`,
    },
    body: JSON.stringify({
      model: params.model,
      messages,
      stream: true,
    }),
    signal: params.signal ? AbortSignal.any([params.signal, timeoutSignal]) : timeoutSignal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Provider HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !res.body) {
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim() || '';
    if (!text) throw new Error('Provider returned an empty message.');
    const elapsed = Math.round(performance.now() - t0);
    params.onDelta(text);
    return { text, ttftMs: elapsed, totalMs: elapsed };
  }

  let fullText = '';
  let ttftMs = 0;

  await consumeSseLines(res.body, params.signal, (payload) => {
    try {
      const parsed = JSON.parse(payload) as {
        choices?: Array<{ delta?: { content?: string } }>;
      };
      const delta = parsed.choices?.[0]?.delta?.content;
      if (delta) {
        if (!ttftMs) ttftMs = Math.round(performance.now() - t0);
        fullText += delta;
        params.onDelta(delta);
      }
    } catch {
      // ignore malformed SSE keep-alive lines
    }
  });

  const totalMs = Math.round(performance.now() - t0);
  if (!fullText.trim() && !params.signal?.aborted) {
    throw new Error('Provider returned an empty stream.');
  }
  return { text: fullText, ttftMs: ttftMs || totalMs, totalMs };
}

async function callAnthropic(params: {
  apiKey: string;
  model: string;
  prompt: string;
  systemInstruction?: string;
  attachments?: MultimodalAttachment[];
  signal?: AbortSignal;
}): Promise<string> {
  const content: Array<Record<string, unknown>> = [];
  for (const att of params.attachments || []) {
    if (att.type === 'image') {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: att.mimeType,
          data: att.base64Data,
        },
      });
    } else if (att.type === 'document' && att.mimeType === 'application/pdf') {
      content.push({
        type: 'document',
        source: {
          type: 'base64',
          media_type: 'application/pdf',
          data: att.base64Data,
        },
      });
    }
  }
  content.push({ type: 'text', text: params.prompt });

  const timeoutSignal = AbortSignal.timeout(45000);
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: params.model,
      max_tokens: 4096,
      ...(params.systemInstruction ? { system: params.systemInstruction } : {}),
      messages: [{ role: 'user', content }],
    }),
    signal: params.signal ? AbortSignal.any([params.signal, timeoutSignal]) : timeoutSignal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Anthropic HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }

  const data = (await res.json()) as {
    content?: Array<{ type: string; text?: string }>;
  };
  const text = (data.content || [])
    .filter((c) => c.type === 'text' && c.text)
    .map((c) => c.text)
    .join('\n')
    .trim();
  if (!text) {
    throw new Error('Anthropic returned an empty response.');
  }
  return text;
}

async function streamAnthropic(params: {
  apiKey: string;
  model: string;
  prompt: string;
  systemInstruction?: string;
  attachments?: MultimodalAttachment[];
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; ttftMs: number; totalMs: number }> {
  const t0 = performance.now();
  const content: Array<Record<string, unknown>> = [];
  for (const att of params.attachments || []) {
    if (att.type === 'image') {
      content.push({
        type: 'image',
        source: {
          type: 'base64',
          media_type: att.mimeType,
          data: att.base64Data,
        },
      });
    } else if (att.type === 'document' && att.mimeType === 'application/pdf') {
      content.push({
        type: 'document',
        source: {
          type: 'base64',
          media_type: 'application/pdf',
          data: att.base64Data,
        },
      });
    }
  }
  content.push({ type: 'text', text: params.prompt });

  const timeoutSignal = AbortSignal.timeout(60000);
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': params.apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: params.model,
      max_tokens: 4096,
      stream: true,
      ...(params.systemInstruction ? { system: params.systemInstruction } : {}),
      messages: [{ role: 'user', content }],
    }),
    signal: params.signal ? AbortSignal.any([params.signal, timeoutSignal]) : timeoutSignal,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Anthropic HTTP ${res.status}: ${errText.slice(0, 240)}`);
  }

  if (!res.body) {
    throw new Error('Anthropic stream body was empty.');
  }

  let fullText = '';
  let ttftMs = 0;

  await consumeSseLines(res.body, params.signal, (payload) => {
    try {
      const parsed = JSON.parse(payload) as {
        type?: string;
        delta?: { type?: string; text?: string };
      };
      if (parsed.type === 'content_block_delta' && parsed.delta?.type === 'text_delta' && parsed.delta.text) {
        if (!ttftMs) ttftMs = Math.round(performance.now() - t0);
        fullText += parsed.delta.text;
        params.onDelta(parsed.delta.text);
      }
    } catch {
      // ignore non-JSON keep-alives
    }
  });

  const totalMs = Math.round(performance.now() - t0);
  if (!fullText.trim() && !params.signal?.aborted) {
    throw new Error('Anthropic returned an empty response.');
  }
  return { text: fullText, ttftMs: ttftMs || totalMs, totalMs };
}

async function executeSingleProvider(
  req: AiCompletionRequest,
  providerId: string
): Promise<AiCompletionResult> {
  const t0 = performance.now();
  if (!providerId || providerId === 'builtin-inferway' || providerId === DEFAULT_GEMINI_PROVIDER_ID) {
    const result = await callGeminiInteraction({
      apiKey: getDefaultGeminiApiKey(),
      model: req.model || DEFAULT_GEMINI_MODEL,
      prompt: req.prompt,
      systemInstruction: req.systemInstruction,
      attachments: req.attachments,
      jsonSchema: req.jsonSchema,
      thinkingLevel: req.thinkingLevel,
      signal: req.signal,
    });
    const elapsed = Math.round(performance.now() - t0);
    return {
      text: result.text,
      providerName: 'Google Gemini (Default)',
      providerKind: 'gemini',
      model: result.model,
      sources: result.sources,
      ttftMs: elapsed,
      totalMs: elapsed,
    };
  }

  const stored = getUserStoredProvider(req.userId, providerId);
  if (!stored || !stored.enabled) {
    throw new Error('Selected AI provider is not available or disabled.');
  }

  const apiKey = decryptSecret(stored.encryptedApiKey);

  if (stored.kind === 'gemini') {
    const result = await callGeminiInteraction({
      apiKey,
      model: stored.model || 'gemini-helium',
      prompt: req.prompt,
      systemInstruction: req.systemInstruction,
      attachments: req.attachments,
      jsonSchema: req.jsonSchema,
      thinkingLevel: req.thinkingLevel,
      signal: req.signal,
    });
    const elapsed = Math.round(performance.now() - t0);
    return {
      text: result.text,
      providerName: stored.name,
      providerKind: 'gemini',
      model: result.model,
      sources: result.sources,
      ttftMs: elapsed,
      totalMs: elapsed,
    };
  }

  if (stored.kind === 'anthropic') {
    const text = await callAnthropic({
      apiKey,
      model: stored.model || 'claude-3-7-sonnet-latest',
      prompt: req.prompt,
      systemInstruction: req.systemInstruction,
      attachments: req.attachments,
      signal: req.signal,
    });
    const elapsed = Math.round(performance.now() - t0);
    return {
      text,
      providerName: stored.name,
      providerKind: 'anthropic',
      model: stored.model,
      ttftMs: elapsed,
      totalMs: elapsed,
    };
  }

  const endpoint =
    stored.kind === 'openai'
      ? stored.endpoint || 'https://api.openai.com/v1/chat/completions'
      : stored.endpoint || '';
  if (!endpoint) {
    throw new Error('Custom provider endpoint URL is missing.');
  }

  const text = await callOpenAiCompatible({
    endpoint,
    apiKey,
    model: stored.model || 'gpt-4o-mini',
    prompt: req.prompt,
    systemInstruction: req.systemInstruction,
    attachments: req.attachments,
    jsonMode: Boolean(req.jsonSchema),
    signal: req.signal,
  });

  const elapsed = Math.round(performance.now() - t0);
  return {
    text,
    providerName: stored.name,
    providerKind: stored.kind,
    model: stored.model,
    ttftMs: elapsed,
    totalMs: elapsed,
  };
}

async function streamSingleProvider(
  req: AiCompletionRequest,
  providerId: string,
  onDelta: (chunk: string) => void
): Promise<AiCompletionResult> {
  if (!providerId || providerId === 'builtin-inferway' || providerId === DEFAULT_GEMINI_PROVIDER_ID) {
    const result = await streamGeminiInteraction({
      apiKey: getDefaultGeminiApiKey(),
      model: req.model || DEFAULT_GEMINI_MODEL,
      prompt: req.prompt,
      systemInstruction: req.systemInstruction,
      attachments: req.attachments,
      thinkingLevel: req.thinkingLevel,
      signal: req.signal,
      onDelta,
    });
    return {
      text: result.text,
      providerName: 'Google Gemini (Default)',
      providerKind: 'gemini',
      model: result.model,
      ttftMs: result.ttftMs,
      totalMs: result.totalMs,
    };
  }

  const stored = getUserStoredProvider(req.userId, providerId);
  if (!stored || !stored.enabled) {
    throw new Error('Selected AI provider is not available or disabled.');
  }

  const apiKey = decryptSecret(stored.encryptedApiKey);

  if (stored.kind === 'gemini') {
    const result = await streamGeminiInteraction({
      apiKey,
      model: stored.model || 'gemini-helium',
      prompt: req.prompt,
      systemInstruction: req.systemInstruction,
      attachments: req.attachments,
      thinkingLevel: req.thinkingLevel,
      signal: req.signal,
      onDelta,
    });
    return {
      text: result.text,
      providerName: stored.name,
      providerKind: 'gemini',
      model: result.model,
      ttftMs: result.ttftMs,
      totalMs: result.totalMs,
    };
  }

  if (stored.kind === 'anthropic') {
    const result = await streamAnthropic({
      apiKey,
      model: stored.model || 'claude-3-7-sonnet-latest',
      prompt: req.prompt,
      systemInstruction: req.systemInstruction,
      attachments: req.attachments,
      signal: req.signal,
      onDelta,
    });
    return {
      text: result.text,
      providerName: stored.name,
      providerKind: 'anthropic',
      model: stored.model,
      ttftMs: result.ttftMs,
      totalMs: result.totalMs,
    };
  }

  const endpoint =
    stored.kind === 'openai'
      ? stored.endpoint || 'https://api.openai.com/v1/chat/completions'
      : stored.endpoint || '';
  if (!endpoint) {
    throw new Error('Custom provider endpoint URL is missing.');
  }

  const result = await streamOpenAiCompatible({
    endpoint,
    apiKey,
    model: stored.model || 'gpt-4o-mini',
    prompt: req.prompt,
    systemInstruction: req.systemInstruction,
    attachments: req.attachments,
    signal: req.signal,
    onDelta,
  });

  return {
    text: result.text,
    providerName: stored.name,
    providerKind: stored.kind,
    model: stored.model,
    ttftMs: result.ttftMs,
    totalMs: result.totalMs,
  };
}

export async function generateAiCompletion(req: AiCompletionRequest): Promise<AiCompletionResult> {
  const primaryId =
    !req.providerId || req.providerId === 'builtin-inferway'
      ? getDefaultProviderId(req.userId)
      : req.providerId;
  const dedupKey = `${req.userId}|${primaryId}|${req.model || ''}|${crypto.createHash('sha1').update(`${req.systemInstruction || ''}|${req.prompt}|${req.attachments?.length || 0}`).digest('hex').slice(0, 16)}`;

  const existing = inFlightRequests.get(dedupKey);
  if (existing && !req.attachments?.length && !req.signal) {
    return existing;
  }

  const run = async (): Promise<AiCompletionResult> => {
    try {
      return await executeSingleProvider(req, primaryId);
    } catch (primaryErr) {
      if (req.fallbackEnabled && !req.signal?.aborted) {
        const candidateFallback =
          req.fallbackProviderId &&
          req.fallbackProviderId !== 'builtin-inferway' &&
          req.fallbackProviderId !== primaryId
            ? req.fallbackProviderId
            : primaryId !== DEFAULT_GEMINI_PROVIDER_ID && getDefaultGeminiApiKey()
              ? DEFAULT_GEMINI_PROVIDER_ID
              : '';
        if (candidateFallback) {
          const res = await executeSingleProvider({ ...req, model: undefined }, candidateFallback);
          return { ...res, usedFallback: true };
        }
      }
      throw primaryErr;
    } finally {
      inFlightRequests.delete(dedupKey);
    }
  };

  const promise = run();
  if (!req.attachments?.length && !req.signal) {
    inFlightRequests.set(dedupKey, promise);
  }
  return promise;
}

export async function streamAiCompletion(
  req: AiCompletionRequest,
  onDelta: (chunk: string) => void
): Promise<AiCompletionResult> {
  const primaryId =
    !req.providerId || req.providerId === 'builtin-inferway'
      ? getDefaultProviderId(req.userId)
      : req.providerId;
  let emittedAny = false;
  const wrappedDelta = (chunk: string) => {
    if (chunk) emittedAny = true;
    onDelta(chunk);
  };

  try {
    return await streamSingleProvider(req, primaryId, wrappedDelta);
  } catch (primaryErr) {
    // If streaming isn't supported before emitting any tokens, fall back to non-streaming cleanly
    if (!emittedAny && !req.signal?.aborted && isUnsupportedStreamError(primaryErr)) {
      const nonStreamRes = await executeSingleProvider(req, primaryId);
      wrappedDelta(nonStreamRes.text);
      return nonStreamRes;
    }
    // Only fall back transparently to another provider if no tokens were emitted and caller didn't abort
    if (!emittedAny && req.fallbackEnabled && !req.signal?.aborted) {
      const candidateFallback =
        req.fallbackProviderId &&
        req.fallbackProviderId !== 'builtin-inferway' &&
        req.fallbackProviderId !== primaryId
          ? req.fallbackProviderId
          : primaryId !== DEFAULT_GEMINI_PROVIDER_ID && getDefaultGeminiApiKey()
            ? DEFAULT_GEMINI_PROVIDER_ID
            : '';
      if (candidateFallback) {
        const res = await streamSingleProvider(
          { ...req, model: undefined },
          candidateFallback,
          wrappedDelta
        );
        return { ...res, usedFallback: true };
      }
    }
    throw primaryErr;
  }
}

export async function testProviderConnection(
  userId: string,
  providerId: string
): Promise<{ ok: boolean; message: string; model?: string }> {
  try {
    const result = await executeSingleProvider(
      {
        userId,
        providerId,
        prompt: 'Reply with exactly the word: OK',
        systemInstruction: 'Return only OK.',
        thinkingLevel: 'minimal',
      },
      providerId
    );
    if (providerId !== DEFAULT_GEMINI_PROVIDER_ID) {
      setProviderTestStatus(userId, providerId, 'connected');
    }
    return {
      ok: true,
      message: `Connected successfully (${result.model}).`,
      model: result.model,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Connection test failed.';
    if (providerId !== DEFAULT_GEMINI_PROVIDER_ID) {
      setProviderTestStatus(userId, providerId, 'error', msg);
    }
    return { ok: false, message: msg };
  }
}
