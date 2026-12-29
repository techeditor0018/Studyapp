import OpenAI from 'openai';

export const INFERWAY_BASE_URL = 'https://api.inferway.ai/v1';
export const INFERWAY_DEFAULT_MODEL = 'inferway/qwen3.8-27b-uncensored';

export function getInferwayApiKey(): string {
  return process.env.INFERWAY_API_KEY?.trim() || '';
}

export function createInferwayClient(apiKey?: string): OpenAI {
  const resolvedKey = (apiKey ?? getInferwayApiKey()).trim();
  if (!resolvedKey) {
    throw new Error('INFERWAY_API_KEY is not set in the server environment (.env).');
  }
  return new OpenAI({
    apiKey: resolvedKey,
    baseURL: INFERWAY_BASE_URL,
  });
}

export async function generateInferwayCompletion(params: {
  prompt: string;
  systemInstruction?: string;
  model?: string;
  signal?: AbortSignal;
}): Promise<{ text: string; model: string; totalMs: number }> {
  const t0 = performance.now();
  const client = createInferwayClient();
  const model = params.model || INFERWAY_DEFAULT_MODEL;

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
  if (params.systemInstruction) {
    messages.push({ role: 'system', content: params.systemInstruction });
  }
  messages.push({ role: 'user', content: params.prompt });

  const completion = await client.chat.completions.create(
    {
      model,
      messages,
      stream: false,
    },
    { signal: params.signal }
  );

  const text = (completion.choices[0]?.message?.content || '').trim();
  if (!text) {
    throw new Error('Inferway returned an empty response. Please retry.');
  }

  return {
    text,
    model: completion.model || model,
    totalMs: Math.round(performance.now() - t0),
  };
}

export async function streamInferwayCompletion(params: {
  prompt: string;
  systemInstruction?: string;
  model?: string;
  signal?: AbortSignal;
  onDelta: (chunk: string) => void;
}): Promise<{ text: string; model: string; ttftMs: number; totalMs: number }> {
  const t0 = performance.now();
  const client = createInferwayClient();
  const model = params.model || INFERWAY_DEFAULT_MODEL;

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [];
  if (params.systemInstruction) {
    messages.push({ role: 'system', content: params.systemInstruction });
  }
  messages.push({ role: 'user', content: params.prompt });

  const stream = await client.chat.completions.create(
    {
      model,
      messages,
      stream: true,
    },
    { signal: params.signal }
  );

  let fullText = '';
  let resolvedModel = model;
  let ttftMs = 0;

  for await (const chunk of stream) {
    if (params.signal?.aborted) break;
    if (chunk.model) resolvedModel = chunk.model;
    const token = chunk.choices[0]?.delta?.content ?? '';
    if (token) {
      if (!ttftMs) ttftMs = Math.round(performance.now() - t0);
      fullText += token;
      params.onDelta(token);
    }
  }

  const totalMs = Math.round(performance.now() - t0);
  if (params.signal?.aborted) {
    const abortErr = new Error('Request cancelled.');
    abortErr.name = 'AbortError';
    throw abortErr;
  }
  if (!fullText.trim()) {
    throw new Error('Inferway returned an empty stream response. Please retry.');
  }

  return {
    text: fullText,
    model: resolvedModel,
    ttftMs: ttftMs || totalMs,
    totalMs,
  };
}
