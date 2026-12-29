import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import multer from 'multer';
import path from 'node:path';
import { z } from 'zod';
import {
  deleteUserProvider,
  generateAiCompletion,
  getCachedPublicConcept,
  listPublicProviders,
  resolveProviderMeta,
  setCachedPublicConcept,
  streamAiCompletion,
  testProviderConnection,
  upsertUserProvider,
  type MultimodalAttachment,
} from './server/ai.ts';
import { requireAuth } from './server/auth.ts';
import {
  buildZipForFiles,
  deleteUserStoredFile,
  discoverCbsePapers,
  downloadAndVerifyPdf,
  getUserStorageUsage,
  getUserStoredFilePath,
  saveUploadedUserFile,
} from './server/paperHunter.ts';
import { sanitizeFilename } from './server/security.ts';
import {
  ATTACHMENT_CHAT_TIMEOUT_MS,
  DEFAULT_CHAT_TIMEOUT_MS,
  formatAiErrorMessage,
} from './src/utils/aiErrorHandling.ts';
import {
  buildCompactSystemInstruction,
  buildPublicConceptCacheKey,
  compressConversationHistory,
  selectGeminiThinkingLevel,
} from './src/utils/aiPerformance.ts';
import {
  detectQuestionTypeFromText,
  detectSubjectFromText,
  extractResponseTags,
  normalizeSubjectLabel,
} from './src/utils/subjectDetector.ts';
import {
  buildDifficultyPromptBlock,
  getTestDifficultyMeta,
  isStudioTestKind,
  normalizeTestDifficulty,
  sanitizeQuizQuestions,
} from './src/utils/testDifficulty.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);

// Strict CORS only for explicitly configured origins (for Capacitor Android APK talking to hosted backend)
const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

app.use(express.json({ limit: '25mb' }));

const generalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and retry shortly.' },
});

const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'AI rate limit reached (30/min). Please wait a moment.' },
});

app.use('/api', generalLimiter);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
});

const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'audio/mpeg',
  'audio/wav',
  'audio/webm',
  'audio/ogg',
  'audio/mp4',
  'video/mp4',
  'video/webm',
  'text/plain',
]);

// --- Public Health ---
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    inferwayConfigured: Boolean(process.env.INFERWAY_API_KEY?.trim()),
    timestamp: new Date().toISOString(),
  });
});

// --- AI Provider Manager (Protected, Secrets Stay on Server) ---
app.get('/api/providers', requireAuth, (req, res) => {
  res.json({ providers: listPublicProviders(req.user!.uid) });
});

const providerUpsertSchema = z.object({
  id: z.string().max(128).optional(),
  name: z.string().min(1).max(80),
  kind: z.enum(['gemini', 'openai', 'anthropic', 'custom']),
  model: z.string().min(1).max(100),
  endpoint: z.string().max(300).optional(),
  apiKey: z.string().max(300).optional(),
  enabled: z.boolean(),
});

app.post('/api/providers', requireAuth, (req, res) => {
  const parsed = providerUpsertSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid provider payload.' });
    return;
  }
  try {
    const provider = upsertUserProvider(req.user!.uid, parsed.data);
    res.json({ provider, providers: listPublicProviders(req.user!.uid) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to save provider.' });
  }
});

app.delete('/api/providers/:id', requireAuth, (req, res) => {
  const id = String(req.params.id || '');
  if (id === 'builtin-inferway') {
    res.status(400).json({ error: 'The server-configured Inferway provider cannot be deleted here.' });
    return;
  }
  const removed = deleteUserProvider(req.user!.uid, id);
  if (!removed) {
    res.status(404).json({ error: 'Provider configuration not found.' });
    return;
  }
  res.json({ ok: true, providers: listPublicProviders(req.user!.uid) });
});

app.post('/api/providers/:id/test', requireAuth, aiLimiter, async (req, res) => {
  const result = await testProviderConnection(req.user!.uid, String(req.params.id || ''));
  res.status(result.ok ? 200 : 400).json({
    ...result,
    providers: listPublicProviders(req.user!.uid),
  });
});

// --- AI Teacher & Multimodal Doubt Solver ---
const attachmentSchema = z.object({
  type: z.enum(['image', 'document', 'audio', 'video']),
  mimeType: z.string().min(1).max(100),
  base64Data: z.string().min(1).max(28 * 1024 * 1024),
  name: z.string().max(200).optional(),
});

const tutorSchema = z.object({
  prompt: z.string().min(1).max(12000),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().max(8000),
      })
    )
    .max(20)
    .optional(),
  studentClass: z.enum(['9', '10', '11', '12']).optional(),
  subject: z.string().max(80).optional(),
  manualSubject: z.boolean().optional(),
  questionType: z.enum(['auto', 'doubt', 'numerical', 'derivation']).default('auto').optional(),
  manualQuestionType: z.boolean().optional(),
  mode: z
    .enum(['explain', 'step_by_step', 'board_short', 'detailed', 'hint_only', 'practice', 'teach_back'])
    .default('explain')
    .optional(),
  providerId: z.string().max(128).optional(),
  compareMode: z.boolean().optional(),
  secondaryProviderId: z.string().max(128).optional(),
  fallbackEnabled: z.boolean().optional(),
  fallbackProviderId: z.string().max(128).optional(),
  attachments: z.array(attachmentSchema).max(4).optional(),
  memorySummary: z.string().max(1500).optional(),
});

function prepareTutorContext(userId: string, d: z.infer<typeof tutorSchema>) {
  const prepStart = performance.now();
  const hintSubject = normalizeSubjectLabel(d.subject);
  const hasAttachments = Boolean(d.attachments && d.attachments.length > 0);
  const compressedHistory = compressConversationHistory(d.history, 8, 1400);
  const hasHistory = compressedHistory.length > 0;

  const selectedQType =
    d.questionType && d.questionType !== 'auto'
      ? d.questionType
      : detectQuestionTypeFromText(d.prompt, {
          hasAttachments,
          hasHistory,
        });

  const resolvedPrelimSubject =
    d.manualSubject && hintSubject && hintSubject !== 'Unknown'
      ? hintSubject
      : hintSubject && hintSubject !== 'Unknown' && hintSubject !== 'Mixed'
        ? hintSubject
        : detectSubjectFromText(d.prompt, {
            hasAttachments,
            hasHistory,
          });

  const systemInstruction = buildCompactSystemInstruction({
    studentClass: d.studentClass,
    hintSubject: resolvedPrelimSubject,
    manualSubject: d.manualSubject,
    questionType: selectedQType,
    manualQuestionType: d.manualQuestionType,
    memorySummary: d.memorySummary,
  });

  const historyText = compressedHistory
    .map((m) => `${m.role === 'user' ? 'Student' : 'Teacher'}: ${m.content}`)
    .join('\n\n');

  const fullPrompt = historyText
    ? `Recent context:\n${historyText}\n\nQuestion:\n${d.prompt}`
    : d.prompt;

  const providerMeta = resolveProviderMeta(userId, d.providerId);
  const thinkingLevel = selectGeminiThinkingLevel({
    model: providerMeta.model,
    questionType: selectedQType,
    promptLength: d.prompt.length,
    hasAttachments,
    hasHistory,
  });

  const cacheKey = buildPublicConceptCacheKey({
    prompt: d.prompt,
    historyCount: d.history?.length || 0,
    attachmentCount: d.attachments?.length || 0,
    memorySummary: d.memorySummary,
    studentClass: d.studentClass,
    subject: d.manualSubject ? hintSubject || 'auto' : 'auto',
    questionType: d.manualQuestionType ? selectedQType || 'auto' : 'auto',
    providerId: d.providerId,
    model: providerMeta.model,
    compareMode: d.compareMode,
  });

  const backendPrepMs = Math.round(performance.now() - prepStart);
  return {
    hintSubject,
    hasAttachments,
    hasHistory,
    selectedQType,
    resolvedPrelimSubject,
    systemInstruction,
    fullPrompt,
    providerMeta,
    thinkingLevel,
    cacheKey,
    backendPrepMs,
  };
}

function finalizeTutorTags(
  rawText: string,
  d: z.infer<typeof tutorSchema>,
  ctx: ReturnType<typeof prepareTutorContext>
) {
  const parsed = extractResponseTags(rawText);
  const detectedSubject =
    d.manualSubject && ctx.hintSubject && ctx.hintSubject !== 'Unknown'
      ? ctx.hintSubject
      : parsed.detectedSubject && parsed.detectedSubject !== 'Unknown'
        ? parsed.detectedSubject
        : (() => {
            const local = detectSubjectFromText(d.prompt, {
              hasAttachments: ctx.hasAttachments,
              previousSubject: ctx.hintSubject || undefined,
              hasHistory: ctx.hasHistory,
            });
            return local === 'Unknown' ? parsed.detectedSubject || 'Unknown' : local;
          })();

  const detectedQuestionType =
    d.manualQuestionType && ctx.selectedQType
      ? ctx.selectedQType
      : parsed.detectedQuestionType || ctx.selectedQType || 'doubt';

  return {
    cleanText: parsed.cleanText,
    detectedSubject,
    detectedQuestionType,
  };
}

function writeSseEvent(res: express.Response, event: string, data: unknown): void {
  if (res.writableEnded || res.destroyed) return;
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

app.post('/api/ai/tutor/stream', requireAuth, aiLimiter, async (req, res) => {
  const parsed = tutorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid tutor request.' });
    return;
  }

  const d = parsed.data;
  const ctx = prepareTutorContext(req.user!.uid, d);

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const abortController = new AbortController();
  let clientDisconnected = false;
  let timedOut = false;

  // IMPORTANT: Listen to `res` close (NOT `req` close). In Node.js 18+/22+,
  // `req` emits 'close' immediately after express.json() consumes the POST body,
  // which previously aborted every stream and left SSE responses hanging forever.
  res.on('close', () => {
    if (!res.writableEnded) {
      clientDisconnected = true;
      abortController.abort();
    }
  });

  const serverTimeoutMs = ctx.hasAttachments
    ? ATTACHMENT_CHAT_TIMEOUT_MS + 10_000
    : DEFAULT_CHAT_TIMEOUT_MS + 10_000;
  const deadlineTimer = setTimeout(() => {
    if (!res.writableEnded) {
      timedOut = true;
      abortController.abort();
    }
  }, serverTimeoutMs);

  // Periodic SSE comment keeps mobile proxies and tunnels alive during slow PDF/image turns
  const heartbeatTimer = setInterval(() => {
    if (!res.writableEnded && !res.destroyed) {
      res.write(': ping\n\n');
    }
  }, 12_000);

  const cleanupTimers = () => {
    clearTimeout(deadlineTimer);
    clearInterval(heartbeatTimer);
  };

  try {
    // Safe non-personal concept cache hit: emit immediately without upstream call
    const cached = getCachedPublicConcept(ctx.cacheKey);
    if (cached) {
      writeSseEvent(res, 'meta', {
        providerName: cached.providerName,
        model: cached.model,
        prelimSubject: cached.detectedSubject || ctx.resolvedPrelimSubject,
        prelimQuestionType: cached.detectedQuestionType || ctx.selectedQType,
        thinkingLevel: ctx.thinkingLevel,
        backendPrepMs: ctx.backendPrepMs,
        cacheHit: true,
      });
      writeSseEvent(res, 'delta', { text: cached.text });
      writeSseEvent(res, 'done', {
        text: cached.text,
        providerName: cached.providerName,
        model: cached.model,
        detectedSubject: cached.detectedSubject || ctx.resolvedPrelimSubject,
        detectedQuestionType: cached.detectedQuestionType || ctx.selectedQType || 'doubt',
        usedFallback: false,
        metrics: {
          backendPrepMs: ctx.backendPrepMs,
          ttftMs: ctx.backendPrepMs,
          totalMs: ctx.backendPrepMs,
          cacheHit: true,
          thinkingLevel: ctx.thinkingLevel,
        },
      });
      return;
    }

    writeSseEvent(res, 'meta', {
      providerName: ctx.providerMeta.name,
      model: ctx.providerMeta.model,
      prelimSubject: ctx.resolvedPrelimSubject,
      prelimQuestionType: ctx.selectedQType,
      thinkingLevel: ctx.thinkingLevel,
      backendPrepMs: ctx.backendPrepMs,
      cacheHit: false,
    });

    const shouldCompare = Boolean(
      d.compareMode && d.secondaryProviderId && d.secondaryProviderId !== (d.providerId || '')
    );

    // Run primary and secondary concurrently when compareMode is enabled
    const primaryPromise = streamAiCompletion(
      {
        userId: req.user!.uid,
        providerId: d.providerId,
        prompt: ctx.fullPrompt,
        systemInstruction: ctx.systemInstruction,
        attachments: d.attachments as MultimodalAttachment[],
        thinkingLevel: ctx.thinkingLevel,
        fallbackEnabled: d.fallbackEnabled,
        fallbackProviderId: d.fallbackProviderId,
        signal: abortController.signal,
      },
      (chunk) => {
        writeSseEvent(res, 'delta', { text: chunk });
      }
    );

    const secondaryPromise = shouldCompare
      ? streamAiCompletion(
          {
            userId: req.user!.uid,
            providerId: d.secondaryProviderId,
            prompt: ctx.fullPrompt,
            systemInstruction: ctx.systemInstruction,
            attachments: d.attachments as MultimodalAttachment[],
            thinkingLevel: ctx.thinkingLevel,
            signal: abortController.signal,
          },
          (chunk) => {
            writeSseEvent(res, 'secondary_delta', { text: chunk });
          }
        ).then(
          (secRes) => ({
            ok: true as const,
            ...secRes,
            cleanText: extractResponseTags(secRes.text).cleanText,
          }),
          (secErr) => ({
            ok: false as const,
            providerName: 'Secondary Provider',
            model: 'error',
            cleanText: `Secondary provider failed: ${formatAiErrorMessage(secErr)}`,
          })
        )
      : Promise.resolve(null);

    const [rawPrimary, secondaryRes] = await Promise.all([primaryPromise, secondaryPromise]);
    if (clientDisconnected || res.writableEnded || res.destroyed) {
      return;
    }

    if (timedOut) {
      writeSseEvent(res, 'error', {
        error: 'The AI request timed out before finishing. Please tap Retry.',
      });
      return;
    }

    if (!rawPrimary.text || !rawPrimary.text.trim()) {
      writeSseEvent(res, 'error', {
        error: 'The AI returned an empty or incomplete response. Please tap Retry.',
      });
      return;
    }

    const finalTags = finalizeTutorTags(rawPrimary.text, d, ctx);
    setCachedPublicConcept(ctx.cacheKey, {
      text: finalTags.cleanText,
      providerName: rawPrimary.providerName,
      providerKind: rawPrimary.providerKind,
      model: rawPrimary.model,
      detectedSubject: finalTags.detectedSubject,
      detectedQuestionType: finalTags.detectedQuestionType,
    });

    writeSseEvent(res, 'done', {
      text: finalTags.cleanText,
      providerName: rawPrimary.providerName,
      model: rawPrimary.model,
      usedFallback: rawPrimary.usedFallback,
      detectedSubject: finalTags.detectedSubject,
      detectedQuestionType: finalTags.detectedQuestionType,
      secondary: secondaryRes
        ? {
            text: secondaryRes.cleanText,
            providerName: secondaryRes.providerName,
            model: secondaryRes.model,
          }
        : undefined,
      metrics: {
        backendPrepMs: ctx.backendPrepMs,
        ttftMs: rawPrimary.ttftMs,
        totalMs: rawPrimary.totalMs,
        cacheHit: false,
        thinkingLevel: ctx.thinkingLevel,
      },
    });
  } catch (err) {
    if (clientDisconnected || res.writableEnded || res.destroyed) {
      return;
    }
    const errorMessage = timedOut
      ? 'The AI request timed out before finishing. Please tap Retry.'
      : formatAiErrorMessage(err);
    writeSseEvent(res, 'error', { error: errorMessage });
  } finally {
    cleanupTimers();
    if (!res.writableEnded && !res.destroyed) {
      res.end();
    }
  }
});

app.post('/api/ai/tutor', requireAuth, aiLimiter, async (req, res) => {
  const parsed = tutorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid tutor request.' });
    return;
  }
  const d = parsed.data;
  const ctx = prepareTutorContext(req.user!.uid, d);

  const cached = getCachedPublicConcept(ctx.cacheKey);
  if (cached) {
    res.json({
      primary: {
        text: cached.text,
        providerName: cached.providerName,
        providerKind: cached.providerKind,
        model: cached.model,
        ttftMs: ctx.backendPrepMs,
        totalMs: ctx.backendPrepMs,
      },
      detectedSubject: cached.detectedSubject || ctx.resolvedPrelimSubject,
      detectedQuestionType: cached.detectedQuestionType || ctx.selectedQType || 'doubt',
      cacheHit: true,
    });
    return;
  }

  const shouldCompare = Boolean(
    d.compareMode && d.secondaryProviderId && d.secondaryProviderId !== (d.providerId || '')
  );

  try {
    const primaryPromise = generateAiCompletion({
      userId: req.user!.uid,
      providerId: d.providerId,
      prompt: ctx.fullPrompt,
      systemInstruction: ctx.systemInstruction,
      attachments: d.attachments as MultimodalAttachment[],
      thinkingLevel: ctx.thinkingLevel,
      fallbackEnabled: d.fallbackEnabled,
      fallbackProviderId: d.fallbackProviderId,
    });

    const secondaryPromise = shouldCompare
      ? generateAiCompletion({
          userId: req.user!.uid,
          providerId: d.secondaryProviderId,
          prompt: ctx.fullPrompt,
          systemInstruction: ctx.systemInstruction,
          attachments: d.attachments as MultimodalAttachment[],
          thinkingLevel: ctx.thinkingLevel,
        }).then(
          (rawSec) => ({
            ...rawSec,
            text: extractResponseTags(rawSec.text).cleanText,
          }),
          (secErr) => ({
            text: `Secondary provider failed: ${secErr instanceof Error ? secErr.message : 'Unknown error'}`,
            providerName: 'Secondary Provider',
            providerKind: 'custom' as const,
            model: 'error',
          })
        )
      : Promise.resolve(undefined);

    const [rawPrimary, secondary] = await Promise.all([primaryPromise, secondaryPromise]);
    const finalTags = finalizeTutorTags(rawPrimary.text, d, ctx);
    if (!finalTags.cleanText.trim()) {
      throw new Error('Empty response received from AI.');
    }
    const primary = { ...rawPrimary, text: finalTags.cleanText };

    setCachedPublicConcept(ctx.cacheKey, {
      text: finalTags.cleanText,
      providerName: rawPrimary.providerName,
      providerKind: rawPrimary.providerKind,
      model: rawPrimary.model,
      detectedSubject: finalTags.detectedSubject,
      detectedQuestionType: finalTags.detectedQuestionType,
    });

    res.json({
      primary,
      secondary,
      detectedSubject: finalTags.detectedSubject,
      detectedQuestionType: finalTags.detectedQuestionType,
      metrics: {
        backendPrepMs: ctx.backendPrepMs,
        ttftMs: rawPrimary.ttftMs,
        totalMs: rawPrimary.totalMs,
        cacheHit: false,
        thinkingLevel: ctx.thinkingLevel,
      },
    });
  } catch (err) {
    res.status(502).json({
      error: formatAiErrorMessage(err),
    });
  }
});

// --- Study Studio Generator ---
const studioSchema = z.object({
  kind: z.enum([
    'short_notes',
    'detailed_notes',
    'formula_sheet',
    'important_questions',
    'mcq_bank',
    'flashcards',
    'summary',
    'mind_map',
    'revision_sheet',
    'practice_test',
    'mock_exam',
    'study_guide',
  ]),
  studentClass: z.enum(['9', '10', '11', '12']).default('12'),
  subject: z.string().min(1).max(80),
  chapter: z.string().min(1).max(200),
  chapters: z.array(z.string().max(180)).max(25).optional(),
  allChapters: z.boolean().optional(),
  topics: z.array(z.string().max(220)).max(80).optional(),
  allTopics: z.boolean().optional(),
  difficulty: z
    .enum(['low', 'medium', 'high', 'very_high', 'foundation', 'board', 'advanced'])
    .default('board'),
  length: z.enum(['concise', 'standard', 'comprehensive']).default('standard'),
  language: z.string().max(40).default('English'),
  examType: z.string().max(60).default('CBSE Board'),
  providerId: z.string().max(128).optional(),
  fallbackEnabled: z.boolean().optional(),
});

const STUDIO_LENGTH_DIRECTIVES: Record<'concise' | 'standard' | 'comprehensive', string> = {
  concise:
    'Quick Revision (approx. 300–550 words): Keep it tight and scannable. Include ONLY essential concepts, key formulas, crisp definitions, and must-remember bullet points suitable for last-minute revision. Skip lengthy prose and extra examples.',
  standard:
    'Standard Notes (approx. 900–1,400 words): Balanced explanations with clear definitions, core concepts, key formulas, CBSE keywords, and 2–3 representative worked examples or board-style questions.',
  comprehensive:
    'Detailed Notes (approx. 1,800–2,800 words): Comprehensive, thorough chapter coverage with step-by-step concept explanations, complete NCERT-style derivations or reaction mechanisms where relevant, multiple worked examples, important applications, common mistakes to avoid, and a brief end-of-chapter recap.',
};

app.post('/api/ai/studio', requireAuth, aiLimiter, async (req, res) => {
  const parsed = studioSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid studio request.' });
    return;
  }
  const d = parsed.data;
  const effectiveClass = d.studentClass || '12';
  const chapterScopeText = d.allChapters
    ? `Complete applicable CBSE Class ${effectiveClass} ${d.subject} syllabus (${d.chapters?.length ? d.chapters.join(', ') : d.chapter})`
    : d.chapters?.length
      ? d.chapters.join(', ')
      : d.chapter;
  const topicScopeText =
    !d.allChapters && !d.allTopics && d.topics && d.topics.length > 0
      ? `Restrict content STRICTLY to these selected topics only: ${d.topics.join('; ')}. Do NOT include unrelated chapters or unselected topics.`
      : 'Cover all applicable NCERT topics within the selected chapter scope only.';

  const normalizedStudioDiff = normalizeTestDifficulty(d.difficulty);
  const studioDiffMeta = getTestDifficultyMeta(normalizedStudioDiff);
  const useDetailedDiffRubric =
    isStudioTestKind(d.kind) ||
    ['low', 'medium', 'high', 'very_high'].includes(d.difficulty);
  const difficultyBlock = useDetailedDiffRubric
    ? buildDifficultyPromptBlock(normalizedStudioDiff, d.subject, effectiveClass)
    : `Difficulty: ${d.difficulty} (strictly Class ${effectiveClass} CBSE NCERT & Board Exam level — do NOT include JEE Advanced-only or deleted syllabus topics).`;

  const prompt = `Create ${d.kind.replace(/_/g, ' ')} for ${d.examType}, Class ${effectiveClass}, Subject: ${d.subject}.
Chapter Scope: ${chapterScopeText}.
Topic Scope: ${topicScopeText}
${difficultyBlock}
Language: Clear, simple, student-friendly ${d.language}, preserving accurate scientific terminology, mathematical notation, and official CBSE terminology.
Target Length & Depth: ${STUDIO_LENGTH_DIRECTIVES[d.length]}

Requirements:
- Use clean, structured Markdown with clear headings, bullet points, and tables where helpful.
- Format all mathematical expressions using standard LaTeX delimiters: \\( ... \\) for inline math and $$ ... $$ for standalone display equations.
- For formula_sheet: include formula, symbol definitions, SI units, and typical CBSE usage note.
- For flashcards: format each card clearly as **Q:** ... followed by **A:** ... separated by horizontal rules (---).
- For mind_map: produce a clean indented ASCII/Markdown hierarchy tree showing central concept → branches → sub-topics → key equations.
- For mcq_bank / practice_test / mock_exam: follow CBSE patterns (MCQs, Assertion-Reason, Case-Based where appropriate), strictly match the requested difficulty level above, and include an Answer Key at the bottom.
- Never claim guaranteed exam questions.`;

  try {
    const result = await generateAiCompletion({
      userId: req.user!.uid,
      providerId: d.providerId,
      prompt,
      systemInstruction:
        'You are an experienced CBSE Class 12 curriculum author producing publication-grade study material in clear English, strictly aligned with the rationalised NCERT/CBSE Board syllabus. Honor the requested depth, length, and difficulty level exactly.',
      thinkingLevel: useDetailedDiffRubric ? studioDiffMeta.thinkingLevel : 'low',
      fallbackEnabled: d.fallbackEnabled,
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Material generation failed.' });
  }
});

// --- AI Board Examiner ---
const examinerSchema = z.object({
  question: z.string().min(3).max(4000),
  studentAnswer: z.string().min(1).max(8000),
  markingScheme: z.string().max(4000).optional(),
  maxMarks: z.number().min(1).max(20).default(5),
  studentClass: z.enum(['9', '10', '11', '12']).default('12'),
  subject: z.string().max(80).default('Physics'),
  providerId: z.string().max(128).optional(),
  attachments: z.array(attachmentSchema).max(2).optional(),
});

app.post('/api/ai/examiner', requireAuth, aiLimiter, async (req, res) => {
  const parsed = examinerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid examiner request.' });
    return;
  }
  const d = parsed.data;
  const schema = {
    type: 'object',
    properties: {
      estimatedMarks: { type: 'number' },
      maxMarks: { type: 'number' },
      breakdown: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            criterion: { type: 'string' },
            awarded: { type: 'number' },
            outOf: { type: 'number' },
            comment: { type: 'string' },
          },
          required: ['criterion', 'awarded', 'outOf', 'comment'],
        },
      },
      missingKeywords: { type: 'array', items: { type: 'string' } },
      conceptualMistakes: { type: 'array', items: { type: 'string' } },
      improvements: { type: 'string' },
      idealAnswer: { type: 'string' },
    },
    required: [
      'estimatedMarks',
      'maxMarks',
      'breakdown',
      'missingKeywords',
      'conceptualMistakes',
      'improvements',
      'idealAnswer',
    ],
  };

  const prompt = `Evaluate this CBSE Class ${d.studentClass} ${d.subject} board-exam answer.
Maximum marks: ${d.maxMarks}
Question: ${d.question}
${d.markingScheme ? `Official/Reference Marking Scheme:\n${d.markingScheme}\n` : ''}
Student Answer:
${d.studentAnswer}

Award strict, fair estimated marks (never exceeding ${d.maxMarks}), provide a step-wise marking breakdown, list missing CBSE keywords, conceptual mistakes, actionable improvements, and an ideal board-exam-style answer.`;

  try {
    const result = await generateAiCompletion({
      userId: req.user!.uid,
      providerId: d.providerId,
      prompt,
      systemInstruction:
        'You are a strict, fair CBSE Board Answer Examiner. Return valid JSON matching the schema. Emphasize estimated marks only.',
      attachments: d.attachments as MultimodalAttachment[],
      jsonSchema: schema,
      thinkingLevel: 'low',
    });
    const parsedJson = JSON.parse(result.text.replace(/^```json\s*/i, '').replace(/```$/, '').trim());
    res.json({ evaluation: parsedJson, providerName: result.providerName, model: result.model });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Answer evaluation failed.' });
  }
});

// --- Syllabus Scanner (PDF / Image) ---
const syllabusScanSchema = z.object({
  studentClass: z.enum(['9', '10', '11', '12']).default('12'),
  subject: z.string().min(1).max(80),
  rawText: z.string().max(15000).optional(),
  attachments: z.array(attachmentSchema).max(2).optional(),
  providerId: z.string().max(128).optional(),
});

app.post('/api/ai/syllabus-scan', requireAuth, aiLimiter, async (req, res) => {
  const parsed = syllabusScanSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid syllabus scan request.' });
    return;
  }
  const d = parsed.data;
  if (!d.rawText?.trim() && (!d.attachments || d.attachments.length === 0)) {
    res.status(400).json({ error: 'Upload a syllabus PDF/image or paste syllabus text first.' });
    return;
  }

  const schema = {
    type: 'object',
    properties: {
      chapters: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            unit: { type: 'string' },
            weightage: { type: 'number' },
            topics: { type: 'array', items: { type: 'string' } },
          },
          required: ['title', 'unit', 'weightage', 'topics'],
        },
      },
    },
    required: ['chapters'],
  };

  try {
    const result = await generateAiCompletion({
      userId: req.user!.uid,
      providerId: d.providerId,
      prompt: `Extract a clean structured CBSE Class ${d.studentClass} ${d.subject} syllabus checklist from the provided document/text. Estimate marks weightage only if explicitly listed (else 0).\n\n${d.rawText || ''}`,
      attachments: d.attachments as MultimodalAttachment[],
      jsonSchema: schema,
      thinkingLevel: 'low',
      systemInstruction: 'Extract accurate chapter titles, units, listed marks weightage, and subtopics. Return JSON only.',
    });
    const parsedJson = JSON.parse(result.text.replace(/^```json\s*/i, '').replace(/```$/, '').trim());
    res.json({ chapters: parsedJson.chapters || [], providerName: result.providerName, model: result.model });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Syllabus extraction failed.' });
  }
});

// --- Exam Intelligence (Analyze Real Uploaded/Downloaded Documents) ---
const analyzeSchema = z.object({
  documentKeys: z.array(z.string().max(200)).min(1).max(6),
  focusQuery: z.string().max(600).optional(),
  studentClass: z.enum(['9', '10', '11', '12']).default('12'),
  subject: z.string().max(80).default('Physics'),
  providerId: z.string().max(128).optional(),
});

app.post('/api/ai/exam-intelligence', requireAuth, aiLimiter, async (req, res) => {
  const parsed = analyzeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Select at least 1 document from your library.' });
    return;
  }
  const d = parsed.data;
  const attachments: MultimodalAttachment[] = [];
  for (const key of d.documentKeys) {
    try {
      const fp = getUserStoredFilePath(req.user!.uid, key);
      const buf = fs.readFileSync(fp);
      if (buf.length <= 12 * 1024 * 1024) {
        const lower = key.toLowerCase();
        const mimeType = lower.endsWith('.pdf')
          ? 'application/pdf'
          : lower.endsWith('.png')
            ? 'image/png'
            : 'image/jpeg';
        attachments.push({
          type: mimeType === 'application/pdf' ? 'document' : 'image',
          mimeType,
          base64Data: buf.toString('base64'),
          name: key,
        });
      }
    } catch {
      // skip missing
    }
  }

  if (attachments.length === 0) {
    res.status(400).json({ error: 'Selected files could not be read from private server storage (or exceed 12 MB each).' });
    return;
  }

  const prompt = `Analyze these ${attachments.length} CBSE Class ${d.studentClass} ${d.subject} question paper(s).
${d.focusQuery ? `Specific focus: ${d.focusQuery}\n` : ''}
Provide a structured Markdown report with these exact sections:
1. **Observed Historical Patterns** (STRICTLY from the attached paper(s): chapter-wise question count, marks distribution, MCQ / assertion-reason / case-based / competency-based split, repeated question themes and derivations actually present).
2. **Chapter Frequency Summary Table** (columns: Chapter, Question Count, Total Marks Observed, Key Question Types).
3. **AI-Suggested High-Priority Practice Topics** (clearly labeled as AI-generated study recommendations — NOT predictions or guarantees).
4. **Revision Action Plan** (concise prioritized checklist).

Never guarantee any question will appear in an upcoming examination.`;

  try {
    const result = await generateAiCompletion({
      userId: req.user!.uid,
      providerId: d.providerId,
      prompt,
      attachments,
      systemInstruction:
        'You are a careful CBSE exam analyst. Always clearly separate observed facts from the uploaded documents from AI-generated study suggestions.',
    });
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Exam intelligence analysis failed.' });
  }
});

// --- Exam Simulator Quiz Generator ---
const quizSchema = z.object({
  studentClass: z.enum(['9', '10', '11', '12']).default('12'),
  subject: z.string().min(1).max(80),
  chapter: z.string().max(400).default('All Chapters'),
  chapters: z.array(z.string().min(1).max(160)).max(30).optional(),
  allChapters: z.boolean().optional(),
  testType: z.enum(['mcq', 'chapter', 'case_based', 'full_syllabus', 'mistake_drill']).default('mcq'),
  difficulty: z
    .enum(['low', 'medium', 'high', 'very_high', 'foundation', 'board', 'advanced'])
    .default('medium'),
  questionCount: z.number().int().min(3).max(20).default(5),
  mistakesContext: z.string().max(4000).optional(),
  providerId: z.string().max(128).optional(),
});

app.post('/api/ai/generate-quiz', requireAuth, aiLimiter, async (req, res) => {
  const parsed = quizSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid quiz parameters.' });
    return;
  }
  const d = parsed.data;
  const effectiveDifficulty = normalizeTestDifficulty(d.difficulty);
  const diffMeta = getTestDifficultyMeta(effectiveDifficulty);
  const difficultyBlock = buildDifficultyPromptBlock(
    effectiveDifficulty,
    d.subject,
    d.studentClass
  );
  const schema = {
    type: 'object',
    properties: {
      title: { type: 'string' },
      questions: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            question: { type: 'string' },
            topic: { type: 'string' },
            options: { type: 'array', items: { type: 'string' }, minItems: 4, maxItems: 4 },
            correctIndex: { type: 'number' },
            marks: { type: 'number' },
            explanation: { type: 'string' },
          },
          required: ['id', 'question', 'topic', 'options', 'correctIndex', 'marks', 'explanation'],
        },
      },
    },
    required: ['title', 'questions'],
  };

  const selectedList = (d.chapters || []).map((c) => c.trim()).filter(Boolean);
  const scopeInstruction =
    !d.allChapters && selectedList.length > 0
      ? `Generate questions STRICTLY AND ONLY from the following selected CBSE Class ${d.studentClass} ${d.subject} chapter(s): ${selectedList.join('; ')}. Do NOT include questions from any other chapter or deleted syllabus topics. Tag each question's "topic" field with the exact chapter name it belongs to.`
      : `Generate questions across the complete current rationalised CBSE Class ${d.studentClass} ${d.subject} syllabus (${d.chapter}). Exclude officially deleted chapters and topics.`;

  const prompt = `Generate exactly ${d.questionCount} original CBSE Class ${d.studentClass} ${d.subject} multiple-choice questions (${d.testType.replace(/_/g, ' ')}).
${scopeInstruction}
${difficultyBlock}
${d.mistakesContext ? `Focus specifically on reinforcing these past mistake areas:\n${d.mistakesContext}\n` : ''}
Each question must have 4 clear distinct options (array of 4 strings), 0-based correctIndex (0-3), marks (${diffMeta.recommendedMarks}), topic tag, and a concise step-by-step explanation verifying the final option.
Format ALL mathematical and chemical expressions using standard LaTeX: \\( ... \\) for inline expressions/options and \\[ ... \\] for standalone display equations (e.g., integrals, limits, matrices, fractions). Separate question prompts cleanly from display equations.`;

  try {
    const result = await generateAiCompletion({
      userId: req.user!.uid,
      providerId: d.providerId,
      prompt,
      jsonSchema: schema,
      thinkingLevel: diffMeta.thinkingLevel,
      systemInstruction: `Generate accurate, unambiguous Class ${d.studentClass} CBSE MCQ questions calibrated EXACTLY to "${diffMeta.fullLabel}". Verify every calculation step and stay strictly inside the rationalised CBSE syllabus (no JEE Advanced-only or deleted topics). Return JSON only.`,
    });
    const parsedJson = JSON.parse(result.text.replace(/^```json\s*/i, '').replace(/```$/, '').trim());
    const sanitizedQuestions = sanitizeQuizQuestions(
      Array.isArray(parsedJson?.questions) ? parsedJson.questions : []
    );
    if (sanitizedQuestions.length === 0) {
      throw new Error('Could not generate valid MCQ questions. Please retry.');
    }
    res.json({
      quiz: {
        title:
          typeof parsedJson?.title === 'string' && parsedJson.title.trim()
            ? parsedJson.title.trim()
            : `${d.subject} Mock Test`,
        questions: sanitizedQuestions,
      },
      difficulty: effectiveDifficulty,
      providerName: result.providerName,
      model: result.model,
    });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'Quiz generation failed.' });
  }
});

// --- Paper Hunter: Discovery + Real Backend PDF Verification + Storage ---
const discoverSchema = z.object({
  query: z.string().min(3).max(300),
});

app.post('/api/paper-hunter/search', requireAuth, aiLimiter, async (req, res) => {
  const parsed = discoverSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a valid search command.' });
    return;
  }
  try {
    const result = await discoverCbsePapers(parsed.data.query);
    res.json(result);
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : 'CBSE paper search failed.' });
  }
});

const fetchPdfSchema = z.object({
  url: z.string().url().max(1000),
  title: z.string().max(240).optional(),
  allowExternal: z.boolean().optional(),
});

app.post('/api/paper-hunter/download', requireAuth, aiLimiter, async (req, res) => {
  const parsed = fetchPdfSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid download URL.' });
    return;
  }
  try {
    const stored = await downloadAndVerifyPdf(req.user!.uid, {
      url: parsed.data.url,
      preferredFilename: parsed.data.title,
      allowExternal: parsed.data.allowExternal,
    });
    res.json({ file: stored, storage: getUserStorageUsage(req.user!.uid) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'PDF download verification failed.' });
  }
});

// --- Personal Library File Upload, Download, Delete, Bulk ZIP, Storage Usage ---
app.get('/api/library/usage', requireAuth, (req, res) => {
  res.json(getUserStorageUsage(req.user!.uid));
});

app.post('/api/library/upload', requireAuth, upload.single('file'), (req, res) => {
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'No file attached.' });
    return;
  }
  if (!ALLOWED_UPLOAD_MIMES.has(file.mimetype)) {
    res.status(400).json({ error: `Unsupported file type: ${file.mimetype}` });
    return;
  }
  try {
    const saved = saveUploadedUserFile(req.user!.uid, {
      originalname: file.originalname,
      mimetype: file.mimetype,
      buffer: file.buffer,
    });
    res.json({ file: saved, storage: getUserStorageUsage(req.user!.uid) });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'File upload failed.' });
  }
});

app.get('/api/library/file/:storageKey', requireAuth, (req, res) => {
  try {
    const storageKey = String(req.params.storageKey || '');
    const filePath = getUserStoredFilePath(req.user!.uid, storageKey);
    const downloadName = sanitizeFilename(String(req.query.filename || storageKey));
    const isDownload = req.query.download === '1';
    if (isDownload) {
      res.setHeader('Content-Disposition', `attachment; filename="${downloadName}"`);
    } else {
      res.setHeader('Content-Disposition', `inline; filename="${downloadName}"`);
    }
    res.sendFile(filePath);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'File not found.' });
  }
});

app.delete('/api/library/file/:storageKey', requireAuth, (req, res) => {
  const storageKey = String(req.params.storageKey || '');
  const checksum = typeof req.query.checksum === 'string' ? req.query.checksum : undefined;
  const deleted = deleteUserStoredFile(req.user!.uid, storageKey, checksum);
  res.json({ deleted, storage: getUserStorageUsage(req.user!.uid) });
});

const zipSchema = z.object({
  files: z
    .array(
      z.object({
        storageKey: z.string().max(200),
        filename: z.string().max(240),
      })
    )
    .min(1)
    .max(50),
  zipName: z.string().max(120).optional(),
});

app.post('/api/library/download-zip', requireAuth, async (req, res) => {
  const parsed = zipSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Select at least one file.' });
    return;
  }
  try {
    const zipBuffer = await buildZipForFiles(req.user!.uid, parsed.data.files);
    const name = sanitizeFilename(parsed.data.zipName || 'cbse_study_papers.zip', 'cbse_study_papers.zip');
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${name.endsWith('.zip') ? name : `${name}.zip`}"`);
    res.send(zipBuffer);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'ZIP export failed.' });
  }
});

// --- Frontend Serving (Vite Dev Middleware or Static Production Build) ---
async function startServer() {
  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StudyDesk server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server failed to start:', err);
  process.exit(1);
});
