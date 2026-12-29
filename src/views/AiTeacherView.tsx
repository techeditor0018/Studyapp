import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Camera,
  Check,
  Copy,
  ExternalLink,
  FileText,
  History,
  ImagePlus,
  MessageSquarePlus,
  Mic,
  MicOff,
  PanelLeftClose,
  PanelLeftOpen,
  Paperclip,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { AiTeacherOptionsMenu } from '../components/AiTeacherOptionsMenu';
import { MarkdownView } from '../components/MarkdownView';
import { SmartOwlAvatar, SmartOwlHero } from '../components/SmartOwl';
import { UserAvatar } from '../components/UserAvatar';
import { useStudy } from '../context/StudyContext';
import { apiFetch, apiStreamSse, fileToBase64, optimizeImageForAi } from '../lib/api';
import {
  ATTACHMENT_CHAT_TIMEOUT_MS,
  DEFAULT_CHAT_TIMEOUT_MS,
  formatAiErrorMessage,
  isUnsupportedStreamError,
} from '../utils/aiErrorHandling';
import { stripStreamingTags } from '../utils/aiPerformance';
import {
  getGeminiLaunchHref,
  resolveGeminiPromptToCopy,
} from '../utils/geminiLaunch';
import {
  appendAttachmentsWithLimit,
  MAX_CHAT_ATTACHMENTS,
  resolveAttachmentMeta,
} from '../utils/attachmentUtils';
import { formatBytes } from '../utils/studyLogic';
import {
  detectQuestionTypeFromText,
  detectSubjectFromText,
  formatContextualLoadingMessage,
  normalizeQuestionTypeLabel,
  normalizeSubjectLabel,
  QUESTION_TYPE_OPTIONS,
  resolveActiveProviderId,
  type DetectedSubject,
  type QuestionTypeSelection,
  type ResolvedQuestionType,
  type SubjectSelection,
} from '../utils/subjectDetector';
import type { ChatMessageItem, PendingAttachment, StudentClass, TutorMode } from '../types';

const CHAT_HISTORY_KEY = 'studydesk_chat_history_v1';
const MAX_UPLOAD_MB = 15;

interface SavedConversation {
  id: string;
  title: string;
  subject: string;
  studentClass: StudentClass;
  mode: TutorMode;
  updatedAt: string;
  messages: ChatMessageItem[];
}

interface FailedRequestSnapshot {
  convId: string;
  userMsgId: string;
  prompt: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  attachments: PendingAttachment[];
  previousSubject?: string;
  previousQuestionType?: ResolvedQuestionType | null;
  subjectChoice: SubjectSelection;
  questionTypeChoice: QuestionTypeSelection;
  error: string;
}

function loadConversations(): SavedConversation[] {
  try {
    const raw = localStorage.getItem(CHAT_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedConversation[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

interface ChatMessageRowProps {
  msg: ChatMessageItem;
  userName: string;
  userPhotoUrl?: string | null;
  copiedId: string | null;
  loading: boolean;
  isStreaming: boolean;
  onCopy: (id: string, text: string) => void;
  onRegenerate: (id: string) => void;
}

const ChatMessageRow = memo(function ChatMessageRow({
  msg,
  userName,
  userPhotoUrl,
  copiedId,
  loading,
  isStreaming,
  onCopy,
  onRegenerate,
}: ChatMessageRowProps) {
  if (msg.role === 'user') {
    return (
      <div className="flex justify-end items-end gap-2">
        <div className="min-w-0 max-w-[82%] sm:max-w-xl rounded-2xl rounded-br-md bg-[#E5EFE8] dark:bg-[#2A3B31] border border-[#CEE0D3] dark:border-[#3C5446] text-[#1D3528] dark:text-[#E5F2EA] px-3.5 py-2.5 text-sm leading-relaxed overflow-x-auto">
          <MarkdownView variant="user" content={msg.content} />
          {msg.attachmentMeta && (
            <div className="text-[11px] text-[#355A46] dark:text-[#A9CBB6] mt-1.5 flex items-center gap-1.5">
              <Paperclip className="w-3 h-3 shrink-0" />
              <span className="truncate">{msg.attachmentMeta}</span>
            </div>
          )}
        </div>
        <UserAvatar
          name={userName}
          photoUrl={userPhotoUrl}
          className="w-6 h-6 mb-0.5"
          textClassName="text-[10px]"
        />
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className={`w-full min-w-0 ${msg.secondaryContent ? 'grid lg:grid-cols-2 gap-5' : 'space-y-1.5'}`}>
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2 text-xs text-[#6D746F] dark:text-[#989C95]">
            <SmartOwlAvatar className="w-6 h-6" />
            <span className="font-semibold text-[#232624] dark:text-[#EFECE6]">Smart Owl</span>
            {msg.detectedSubject && msg.detectedSubject !== 'Unknown' && (
              <span className="truncate">· {msg.detectedSubject}</span>
            )}
            {msg.usedFallback && <span>· Fallback</span>}
            <span className="tabular-nums ml-auto shrink-0">{msg.timestamp}</span>
          </div>
          <div className="pl-0 sm:pl-7 min-w-0">
            <MarkdownView content={msg.content} streaming={isStreaming} />
            {isStreaming && (
              <span
                aria-hidden="true"
                className="inline-block w-1.5 h-4 ml-0.5 align-middle rounded-sm bg-[#2E5A44] dark:bg-[#7EB396] animate-pulse"
              />
            )}
            {!isStreaming && (
              <div className="flex items-center gap-1 mt-1.5">
                <button
                  type="button"
                  onClick={() => onCopy(msg.id, msg.content)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-[#6D746F] hover:text-[#232624] dark:hover:text-white hover:bg-[#F1ECE3] dark:hover:bg-[#2A2F2B]"
                >
                  {copiedId === msg.id ? <Check className="w-3 h-3 text-[#2E5A44]" /> : <Copy className="w-3 h-3" />}
                  {copiedId === msg.id ? 'Copied' : 'Copy'}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => onRegenerate(msg.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] text-[#6D746F] hover:text-[#232624] dark:hover:text-white hover:bg-[#F1ECE3] dark:hover:bg-[#2A2F2B] disabled:opacity-40"
                >
                  <RefreshCw className="w-3 h-3" />
                  Regenerate
                </button>
              </div>
            )}
          </div>
        </div>

        {msg.secondaryContent && (
          <div className="min-w-0 border-t lg:border-t-0 lg:border-l border-[#E4DED4] dark:border-[#313732] pt-3 lg:pt-0 lg:pl-5 space-y-1.5">
            <div className="text-xs font-medium text-[#6D746F] dark:text-[#989C95]">
              Comparison · {msg.secondaryLabel}
            </div>
            <MarkdownView content={msg.secondaryContent} streaming={isStreaming} />
          </div>
        )}
      </div>
    </div>
  );
});

export function AiTeacherView() {
  const {
    user,
    profile,
    providers,
    aiPrefs,
    memorySummary,
    notify,
    loginWithGoogle,
  } = useStudy();

  const [conversations, setConversations] = useState<SavedConversation[]>(() => loadConversations());
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [mobileHistoryOpen, setMobileHistoryOpen] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  // Optional manual selections inside the Options menu (default: Auto Detect)
  // Automatically reset on New Chat or switching conversations so old selections never leak.
  const [selectedSubject, setSelectedSubject] = useState<SubjectSelection>('auto');
  const [selectedQuestionType, setSelectedQuestionType] = useState<QuestionTypeSelection>('auto');
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [optionsMenuOpen, setOptionsMenuOpen] = useState(false);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const attachmentsRef = useRef<PendingAttachment[]>(attachments);
  useEffect(() => {
    attachmentsRef.current = attachments;
  }, [attachments]);
  const [loading, setLoading] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState<string>('Thinking…');
  const [errorMsg, setErrorMsg] = useState('');
  const [failedReq, setFailedReq] = useState<FailedRequestSnapshot | null>(null);
  const [recording, setRecording] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const feedEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const rafRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const userStoppedRef = useRef(false);
  const requestIdRef = useRef(0);
  const fileCacheRef = useRef<Map<string, { base64Data: string; mimeType: string; sizeBytes: number }>>(new Map());
  const regenerateRef = useRef<(id: string) => void>(() => {});
  const handleRegenerateStable = useCallback((id: string) => {
    regenerateRef.current(id);
  }, []);

  const activeConv = conversations.find((c) => c.id === activeConvId) || null;
  const messages = activeConv?.messages || [];

  // Resolve configured AI provider and student class silently from Settings / Profile
  const activeProviderId = resolveActiveProviderId(aiPrefs.tutorModel, providers);
  const studentClass = profile.studentClass;

  const activeSubjectNormalized = activeConv?.subject
    ? normalizeSubjectLabel(activeConv.subject)
    : null;
  const activeSubjectDisplay =
    activeSubjectNormalized && activeSubjectNormalized !== 'Unknown'
      ? activeSubjectNormalized
      : '';

  const hasManualSelection = selectedSubject !== 'auto' || selectedQuestionType !== 'auto';
  const selectedQTypeLabel =
    QUESTION_TYPE_OPTIONS.find((o) => o.value === selectedQuestionType)?.shortLabel || '';

  // Defer localStorage serialization while streaming tokens so low-RAM Android devices stay smooth
  useEffect(() => {
    if (streamingMsgId) return;
    try {
      localStorage.setItem(CHAT_HISTORY_KEY, JSON.stringify(conversations.slice(0, 40)));
    } catch {
      // ignore storage quota errors gracefully
    }
  }, [conversations, streamingMsgId]);

  useEffect(() => {
    if (!loading) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages.length, loading, failedReq]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const scrollToBottomIfNear = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    if (distanceFromBottom < 180) {
      el.scrollTop = el.scrollHeight;
    }
  };

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 132)}px`;
  }, [input]);

  const stopGeneration = () => {
    userStoppedRef.current = true;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    abortRef.current?.abort();
    abortRef.current = null;
    inFlightRef.current = false;
    setStreamingMsgId(null);
    setLoading(false);
  };

  const resetManualSelections = () => {
    setSelectedSubject('auto');
    setSelectedQuestionType('auto');
  };

  const startNewChat = () => {
    stopGeneration();
    setActiveConvId(null);
    setInput('');
    setAttachments([]);
    setErrorMsg('');
    setFailedReq(null);
    setLoadingMessage('Thinking…');
    resetManualSelections();
    setMobileHistoryOpen(false);
    setPlusMenuOpen(false);
    setOptionsMenuOpen(false);
  };

  const selectConversation = (conv: SavedConversation) => {
    setActiveConvId(conv.id);
    setErrorMsg('');
    setFailedReq(null);
    resetManualSelections();
    setMobileHistoryOpen(false);
    setPlusMenuOpen(false);
    setOptionsMenuOpen(false);
  };

  const deleteConversation = (id: string) => {
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConvId === id) {
      setActiveConvId(null);
      setFailedReq(null);
      resetManualSelections();
    }
  };

  const isEmbeddedFrame = (() => {
    try {
      return typeof window !== 'undefined' && window.self !== window.top;
    } catch {
      return true;
    }
  })();
  const geminiLaunchHref = getGeminiLaunchHref(
    typeof navigator !== 'undefined' ? navigator.userAgent : undefined,
    isEmbeddedFrame
  );

  const handleOpenInGemini = useCallback(
    (explicitPrompt?: string) => {
      const promptToCopy =
        typeof explicitPrompt === 'string' && explicitPrompt.trim()
          ? explicitPrompt.trim()
          : resolveGeminiPromptToCopy(input, messages);
      if (!promptToCopy) return;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(promptToCopy).then(
          () => notify('Question copied — paste it in Gemini.', 'info'),
          () => {
            // Do not block opening Gemini if clipboard permission is unavailable
          }
        );
      }
    },
    [input, messages, notify]
  );

  const handleCopy = useCallback(
    async (id: string, text: string) => {
      try {
        await navigator.clipboard.writeText(text);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 1600);
      } catch {
        notify('Could not copy to clipboard.', 'error');
      }
    },
    [notify]
  );

  const handleFilesSelected = async (files: FileList | null) => {
    // User cancelled picker or closed dialog without choosing anything
    if (!files || files.length === 0) return;
    setErrorMsg('');
    const next: PendingAttachment[] = [];

    for (const file of Array.from(files)) {
      if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
        setErrorMsg(`"${file.name}" exceeds the ${MAX_UPLOAD_MB} MB upload limit.`);
        continue;
      }

      const resolved = resolveAttachmentMeta(file.name, file.type);
      if (!resolved) {
        setErrorMsg(
          `Unsupported format for "${file.name}". Select images, PDFs, audio, or MP4/WebM video under ${MAX_UPLOAD_MB} MB.`
        );
        continue;
      }
      const { type, mimeType } = resolved;

      try {
        const cacheKey = `${file.name}:${file.size}:${file.lastModified}`;
        let processed = fileCacheRef.current.get(cacheKey);
        if (!processed) {
          if (type === 'image') {
            const normalizedFile =
              file.type === mimeType ? file : new File([file], file.name, { type: mimeType, lastModified: file.lastModified });
            processed = await optimizeImageForAi(normalizedFile);
          } else {
            const base64Data = await fileToBase64(file);
            processed = { base64Data, mimeType, sizeBytes: file.size };
          }
          // Keep cache bounded
          if (fileCacheRef.current.size > 16) {
            const oldest = fileCacheRef.current.keys().next().value;
            if (oldest) fileCacheRef.current.delete(oldest);
          }
          fileCacheRef.current.set(cacheKey, processed);
        }

        const previewUrl = type === 'image' ? URL.createObjectURL(file) : undefined;
        next.push({
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: processed.mimeType,
          sizeBytes: processed.sizeBytes,
          type,
          base64Data: processed.base64Data,
          previewUrl,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to read selected file.');
      }
    }

    if (next.length) {
      const merged = appendAttachmentsWithLimit(attachmentsRef.current, next, MAX_CHAT_ATTACHMENTS);
      if (merged.skipped > 0) {
        const skippedItems = next.slice(next.length - merged.skipped);
        for (const extra of skippedItems) {
          if (extra.previewUrl) URL.revokeObjectURL(extra.previewUrl);
        }
        notify(`You can attach up to ${MAX_CHAT_ATTACHMENTS} items per question. ${merged.skipped} extra file(s) skipped.`, 'info');
      }
      attachmentsRef.current = merged.next;
      setAttachments(merged.next);
    }
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  };

  const toggleVoiceRecording = async () => {
    if (recording) {
      mediaRecorderRef.current?.stop();
      setRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const file = new File([blob], `voice_question_${Date.now()}.webm`, { type: blob.type });
        const base64Data = await fileToBase64(file);
        setAttachments((prev) => [
          ...prev,
          {
            id: `voice_${Date.now()}`,
            name: file.name,
            mimeType: file.type,
            sizeBytes: file.size,
            type: 'audio',
            base64Data,
          },
        ]);
        notify('Voice recording attached. Add text or tap Send.', 'success');
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setErrorMsg('Microphone permission denied. Allow microphone access to record voice questions.');
    }
  };

  const executeTutorRequest = async (params: {
    convId: string;
    userMsgId: string;
    prompt: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    currentAttachments: PendingAttachment[];
    previousSubject?: string;
    previousQuestionType?: ResolvedQuestionType | null;
    subjectChoice: SubjectSelection;
    questionTypeChoice: QuestionTypeSelection;
    replaceAssistantMsgId?: string;
  }) => {
    const {
      convId,
      userMsgId,
      prompt,
      history,
      currentAttachments,
      previousSubject,
      previousQuestionType,
      subjectChoice,
      questionTypeChoice,
      replaceAssistantMsgId,
    } = params;

    const reqId = ++requestIdRef.current;
    inFlightRef.current = true;
    userStoppedRef.current = false;

    setLoading(true);
    setErrorMsg('');
    setFailedReq(null);
    setLoadingMessage('Thinking…');

    const isManualSubject = subjectChoice !== 'auto';
    const isManualQType = questionTypeChoice !== 'auto';

    const prelimSubject: DetectedSubject = isManualSubject
      ? subjectChoice
      : detectSubjectFromText(prompt, {
          hasAttachments: currentAttachments.length > 0,
          previousSubject,
          hasHistory: history.length > 0,
        });

    const prelimQuestionType: ResolvedQuestionType | null = isManualQType
      ? questionTypeChoice
      : detectQuestionTypeFromText(prompt, {
          hasAttachments: currentAttachments.length > 0,
          previousQuestionType,
          hasHistory: history.length > 0,
        });

    setLoadingMessage(
      formatContextualLoadingMessage({
        subject: prelimSubject,
        questionType: prelimQuestionType,
      })
    );

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const timeoutMs =
      currentAttachments.length > 0 ? ATTACHMENT_CHAT_TIMEOUT_MS : DEFAULT_CHAT_TIMEOUT_MS;

    const requestBody = {
      prompt,
      history,
      studentClass,
      ...(prelimSubject !== 'Unknown' && prelimSubject !== 'Mixed'
        ? { subject: prelimSubject }
        : {}),
      manualSubject: isManualSubject,
      questionType: isManualQType ? questionTypeChoice : prelimQuestionType || 'auto',
      manualQuestionType: isManualQType,
      providerId: activeProviderId,
      compareMode: aiPrefs.compareMode,
      secondaryProviderId: aiPrefs.compareSecondaryModel,
      fallbackEnabled: aiPrefs.fallbackEnabled,
      fallbackProviderId: aiPrefs.fallbackModel,
      memorySummary,
      attachments: currentAttachments.map((a) => ({
        type: a.type,
        mimeType: a.mimeType,
        base64Data: a.base64Data,
        name: a.name,
      })),
    };

    const assistantMsgId = replaceAssistantMsgId || `a_${Date.now()}`;
    let rawPrimaryAccum = '';
    let rawSecondaryAccum = '';
    let receivedFirstToken = false;
    let receivedDone = false;
    let streamProviderName = 'Smart Owl';
    let streamModel = 'auto';
    let streamSecondaryLabel = '';

    const upsertFinalAssistantMessage = (payload: {
      text: string;
      providerName?: string;
      model?: string;
      usedFallback?: boolean;
      detectedSubject?: string;
      detectedQuestionType?: string;
      secondary?: { text?: string; providerName?: string; model?: string };
    }) => {
      const resolvedSubject = normalizeSubjectLabel(payload.detectedSubject);
      const finalSubject = isManualSubject
        ? subjectChoice
        : resolvedSubject && resolvedSubject !== 'Unknown'
          ? resolvedSubject
          : prelimSubject !== 'Unknown'
            ? prelimSubject
            : '';

      const finalQType = isManualQType
        ? questionTypeChoice
        : normalizeQuestionTypeLabel(payload.detectedQuestionType) ||
          prelimQuestionType ||
          undefined;

      const secObj = payload.secondary;
      if (secObj?.providerName) {
        streamSecondaryLabel = `${secObj.providerName} · ${secObj.model || ''}`;
      }

      const finalContent = payload.text.trim()
        ? payload.text
        : stripStreamingTags(rawPrimaryAccum);

      const assistantMsg: ChatMessageItem = {
        id: assistantMsgId,
        role: 'assistant',
        content: finalContent,
        provider: payload.providerName || streamProviderName,
        model: payload.model || streamModel,
        usedFallback: Boolean(payload.usedFallback),
        secondaryContent: secObj?.text,
        secondaryLabel: secObj ? `${secObj.providerName || 'Secondary'} · ${secObj.model || ''}` : undefined,
        attachmentMeta: '',
        detectedSubject: finalSubject || undefined,
        detectedQuestionType: finalQType,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const exists = c.messages.some((m) => m.id === assistantMsgId);
          const nextMessages = exists
            ? c.messages.map((m) => (m.id === assistantMsgId ? assistantMsg : m))
            : [...c.messages, assistantMsg];
          return {
            ...c,
            subject: finalSubject || c.subject,
            updatedAt: new Date().toISOString(),
            messages: nextMessages,
          };
        })
      );
    };

    const flushStreamingBubble = () => {
      rafRef.current = null;
      const visibleText = stripStreamingTags(rawPrimaryAccum);
      const visibleSec = rawSecondaryAccum ? stripStreamingTags(rawSecondaryAccum) : undefined;

      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const exists = c.messages.some((m) => m.id === assistantMsgId);
          const draftMsg: ChatMessageItem = {
            id: assistantMsgId,
            role: 'assistant',
            content: visibleText,
            provider: streamProviderName,
            model: streamModel,
            secondaryContent: visibleSec,
            secondaryLabel: streamSecondaryLabel || undefined,
            attachmentMeta: '',
            detectedSubject: prelimSubject !== 'Unknown' && prelimSubject !== 'Mixed' ? prelimSubject : undefined,
            detectedQuestionType: prelimQuestionType || undefined,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          };
          const nextMessages = exists
            ? c.messages.map((m) => (m.id === assistantMsgId ? draftMsg : m))
            : [...c.messages, draftMsg];
          return {
            ...c,
            updatedAt: new Date().toISOString(),
            messages: nextMessages,
          };
        })
      );
      scrollToBottomIfNear();
    };

    const scheduleFlush = () => {
      if (rafRef.current === null) {
        rafRef.current = requestAnimationFrame(flushStreamingBubble);
      }
    };

    try {
      await apiStreamSse('/api/ai/tutor/stream', {
        signal: controller.signal,
        timeoutMs,
        body: requestBody,
        onEvent: ({ event, data }) => {
          if (controller.signal.aborted || userStoppedRef.current || reqId !== requestIdRef.current) {
            return;
          }
          const payload = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;

          if (event === 'meta') {
            if (typeof payload.providerName === 'string') streamProviderName = payload.providerName;
            if (typeof payload.model === 'string') streamModel = payload.model;
            return;
          }

          if (event === 'delta' && typeof payload.text === 'string' && payload.text) {
            if (!receivedFirstToken) {
              receivedFirstToken = true;
              setStreamingMsgId(assistantMsgId);
            }
            rawPrimaryAccum += payload.text;
            scheduleFlush();
            return;
          }

          if (event === 'secondary_delta' && typeof payload.text === 'string' && payload.text) {
            if (!receivedFirstToken) {
              receivedFirstToken = true;
              setStreamingMsgId(assistantMsgId);
            }
            rawSecondaryAccum += payload.text;
            scheduleFlush();
            return;
          }

          if (event === 'error') {
            throw new Error(typeof payload.error === 'string' ? payload.error : 'AI stream failed.');
          }

          if (event === 'done') {
            receivedDone = true;
            if (rafRef.current !== null) {
              cancelAnimationFrame(rafRef.current);
              rafRef.current = null;
            }
            upsertFinalAssistantMessage({
              text: typeof payload.text === 'string' ? payload.text : '',
              providerName: typeof payload.providerName === 'string' ? payload.providerName : undefined,
              model: typeof payload.model === 'string' ? payload.model : undefined,
              usedFallback: Boolean(payload.usedFallback),
              detectedSubject: typeof payload.detectedSubject === 'string' ? payload.detectedSubject : undefined,
              detectedQuestionType:
                typeof payload.detectedQuestionType === 'string' ? payload.detectedQuestionType : undefined,
              secondary: payload.secondary as
                | { text?: string; providerName?: string; model?: string }
                | undefined,
            });
          }
        },
      });

      if (!receivedDone && !userStoppedRef.current && reqId === requestIdRef.current) {
        throw new Error('AI stream ended before completing.');
      }
    } catch (err) {
      if (userStoppedRef.current || reqId !== requestIdRef.current) {
        // User pressed Stop or a newer request superseded this one
        return;
      }

      // Automatic non-streaming fallback if streaming is unsupported or proxy stripped SSE
      if (!receivedFirstToken && isUnsupportedStreamError(err)) {
        try {
          const fallbackTimer = setTimeout(() => {
            controller.abort(new DOMException('Request timed out.', 'TimeoutError'));
          }, timeoutMs);
          let data: {
            primary?: { text?: string; providerName?: string; model?: string; usedFallback?: boolean };
            secondary?: { text?: string; providerName?: string; model?: string };
            detectedSubject?: string;
            detectedQuestionType?: string;
          };
          try {
            data = await apiFetch('/api/ai/tutor', {
              method: 'POST',
              signal: controller.signal,
              body: JSON.stringify(requestBody),
            });
          } finally {
            clearTimeout(fallbackTimer);
          }

          if (userStoppedRef.current || reqId !== requestIdRef.current) return;

          const primaryText = data?.primary?.text?.trim() || '';
          if (!primaryText) {
            throw new Error('Empty response received from AI.');
          }
          upsertFinalAssistantMessage({
            text: primaryText,
            providerName: data.primary?.providerName,
            model: data.primary?.model,
            usedFallback: data.primary?.usedFallback,
            detectedSubject: data.detectedSubject,
            detectedQuestionType: data.detectedQuestionType,
            secondary: data.secondary,
          });
          return;
        } catch (fallbackErr) {
          if (userStoppedRef.current || reqId !== requestIdRef.current) return;
          const fallbackMsg = formatAiErrorMessage(fallbackErr);
          setFailedReq({
            convId,
            userMsgId,
            prompt,
            history,
            attachments: currentAttachments,
            previousSubject,
            previousQuestionType,
            subjectChoice,
            questionTypeChoice,
            error: fallbackMsg,
          });
          setErrorMsg(fallbackMsg);
          return;
        }
      }

      const msg = formatAiErrorMessage(err);
      setFailedReq({
        convId,
        userMsgId,
        prompt,
        history,
        attachments: currentAttachments,
        previousSubject,
        previousQuestionType,
        subjectChoice,
        questionTypeChoice,
        error: msg,
      });
      setErrorMsg(msg);
    } finally {
      if (reqId === requestIdRef.current) {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
        inFlightRef.current = false;
        setStreamingMsgId(null);
        setLoading(false);
      }
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (loading || inFlightRef.current) return;
    const text = input.trim();
    if (!text && attachments.length === 0) return;

    if (!user) {
      setErrorMsg('Please sign in with Google to send questions to the AI Teacher.');
      return;
    }

    const promptText = text || 'Please analyze the attached file(s) and explain clearly.';
    const convId = activeConvId || `conv_${Date.now()}`;
    const existingHistory = messages.slice(-8).map((m) => ({ role: m.role, content: m.content }));
    const previousSubject = activeConv?.subject || undefined;
    const previousQuestionType =
      [...messages].reverse().find((m) => m.detectedQuestionType)?.detectedQuestionType || null;
    const currentAttachments = [...attachments];
    const subjectChoice = selectedSubject;
    const questionTypeChoice = selectedQuestionType;

    const prelimSubject =
      subjectChoice !== 'auto'
        ? subjectChoice
        : detectSubjectFromText(promptText, {
            hasAttachments: currentAttachments.length > 0,
            previousSubject,
            hasHistory: existingHistory.length > 0,
          });
    const initialConvSubject =
      prelimSubject !== 'Unknown' && prelimSubject !== 'Mixed' ? prelimSubject : '';

    const userMsg: ChatMessageItem = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: promptText,
      provider: 'You',
      model: 'auto',
      attachmentMeta: currentAttachments.map((a) => `${a.name} (${formatBytes(a.sizeBytes)})`).join(', '),
      detectedSubject: initialConvSubject || undefined,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setConversations((prev) => {
      const found = prev.find((c) => c.id === convId);
      if (found) {
        return [
          {
            ...found,
            subject: initialConvSubject || found.subject,
            studentClass,
            updatedAt: new Date().toISOString(),
            messages: [...found.messages, userMsg],
          },
          ...prev.filter((c) => c.id !== convId),
        ];
      }
      return [
        {
          id: convId,
          title: promptText.slice(0, 52),
          subject: initialConvSubject,
          studentClass,
          mode: 'explain',
          updatedAt: new Date().toISOString(),
          messages: [userMsg],
        },
        ...prev,
      ];
    });

    setActiveConvId(convId);
    setInput('');
    setAttachments([]);
    setPlusMenuOpen(false);
    setOptionsMenuOpen(false);

    await executeTutorRequest({
      convId,
      userMsgId: userMsg.id,
      prompt: promptText,
      history: existingHistory,
      currentAttachments,
      previousSubject,
      previousQuestionType,
      subjectChoice,
      questionTypeChoice,
    });
  };

  const handleRegenerate = async (assistantMsgId: string) => {
    if (loading || inFlightRef.current || !activeConv) return;
    if (!user) {
      setErrorMsg('Please sign in with Google to regenerate responses.');
      return;
    }

    const idx = activeConv.messages.findIndex((m) => m.id === assistantMsgId);
    if (idx <= 0) return;

    let userIdx = idx - 1;
    while (userIdx >= 0 && activeConv.messages[userIdx].role !== 'user') {
      userIdx -= 1;
    }
    if (userIdx < 0) return;

    const targetUserMsg = activeConv.messages[userIdx];
    const historyBefore = activeConv.messages
      .slice(0, userIdx)
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    const prevTurn = activeConv.messages.slice(0, userIdx).reverse();

    await executeTutorRequest({
      convId: activeConv.id,
      userMsgId: targetUserMsg.id,
      prompt: targetUserMsg.content,
      history: historyBefore,
      currentAttachments: [],
      previousSubject: prevTurn.find((m) => m.detectedSubject)?.detectedSubject,
      previousQuestionType: prevTurn.find((m) => m.detectedQuestionType)?.detectedQuestionType || null,
      subjectChoice: selectedSubject,
      questionTypeChoice: selectedQuestionType,
      replaceAssistantMsgId: assistantMsgId,
    });
  };
  regenerateRef.current = (id: string) => {
    void handleRegenerate(id);
  };

  const handleRetryFailed = async () => {
    if (loading || inFlightRef.current || !failedReq) return;
    await executeTutorRequest({
      convId: failedReq.convId,
      userMsgId: failedReq.userMsgId,
      prompt: failedReq.prompt,
      history: failedReq.history,
      currentAttachments: failedReq.attachments,
      previousSubject: failedReq.previousSubject,
      previousQuestionType: failedReq.previousQuestionType,
      subjectChoice: failedReq.subjectChoice,
      questionTypeChoice: failedReq.questionTypeChoice,
    });
  };

  const filteredConvs = conversations.filter((c) => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return true;
    return c.title.toLowerCase().includes(q) || (c.subject || '').toLowerCase().includes(q);
  });

  const historySidebarBody = (
    <div className="flex flex-col h-full">
      <div className="p-3 space-y-2 border-b border-[#E4DED4] dark:border-[#313732]">
        <button
          type="button"
          onClick={startNewChat}
          className="btn-primary w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" />
          New chat
        </button>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#6D746F] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={historySearch}
            onChange={(e) => setHistorySearch(e.target.value)}
            placeholder="Search chats…"
            aria-label="Search chats"
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-[#E4DED4] dark:border-[#313732] bg-[#FFFEFA] dark:bg-[#1F2320]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        <div className="px-2 py-1 text-[11px] font-medium text-[#6D746F] dark:text-[#989C95]">
          History ({filteredConvs.length})
        </div>
        {filteredConvs.length === 0 ? (
          <div className="px-2 py-6 text-center text-xs text-[#6D746F] dark:text-[#989C95]">
            No saved chats yet.
          </div>
        ) : (
          filteredConvs.map((c) => {
            const active = c.id === activeConvId;
            const normSubj = normalizeSubjectLabel(c.subject);
            const subLabel = normSubj && normSubj !== 'Unknown' ? normSubj : '';
            return (
              <div
                key={c.id}
                className={`group flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs ${
                  active
                    ? 'bg-[#E5EFE8] dark:bg-[#2A3B31] text-[#1F4432] dark:text-[#D7EBDF] font-semibold'
                    : 'text-[#4B524D] dark:text-[#C9C6BE] hover:bg-[#EAE4D9] dark:hover:bg-[#262B27]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectConversation(c)}
                  className="flex-1 min-w-0 text-left"
                >
                  <div className="truncate">{c.title}</div>
                  {subLabel && (
                    <div className="text-[10px] text-[#6D746F] dark:text-[#989C95] font-normal truncate mt-0.5">
                      {subLabel}
                    </div>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={`Delete chat ${c.title}`}
                  onClick={() => deleteConversation(c.id)}
                  className="p-1 rounded-md opacity-60 hover:opacity-100 hover:text-red-600 shrink-0"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="h-[calc(100dvh-9.35rem)] sm:h-[calc(100dvh-9.6rem)] lg:h-[calc(100dvh-4.9rem)] flex sm:rounded-2xl overflow-hidden sm:border border-[#E4DED4] dark:border-[#313732] bg-[#FFFEFA] dark:bg-[#1F2320] sm:shadow-xs">
      {/* Desktop collapsible History Sidebar */}
      {historyOpen && (
        <aside className="hidden md:flex md:flex-col w-60 shrink-0 border-r border-[#E4DED4] dark:border-[#313732] bg-[#F5F1E9] dark:bg-[#1A1E1B]">
          {historySidebarBody}
        </aside>
      )}

      {/* Mobile History Drawer */}
      {mobileHistoryOpen && (
        <div
          className="drawer-backdrop md:hidden fixed inset-0 z-50 bg-black/45 flex"
          onClick={() => setMobileHistoryOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] h-full bg-[#F5F1E9] dark:bg-[#1A1E1B] border-r border-[#E4DED4] dark:border-[#313732] shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E4DED4] dark:border-[#313732]">
              <span className="font-display text-sm font-semibold">Chat History</span>
              <button
                type="button"
                aria-label="Close chat history"
                onClick={() => setMobileHistoryOpen(false)}
                className="btn-secondary p-1.5 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{historySidebarBody}</div>
          </div>
        </div>
      )}

      {/* Main Conversational Stage — minimal, distraction-free */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-hidden bg-[#FFFEFA] dark:bg-[#1F2320]">
        {/* Minimal identity strip only */}
        <div className="h-11 px-3 sm:px-4 border-b border-[#E4DED4]/70 dark:border-[#313732]/70 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setHistoryOpen((v) => !v)}
              aria-label="Toggle chat history sidebar"
              className="hidden md:inline-flex p-1.5 rounded-lg text-[#4B524D] dark:text-[#C9C6BE] hover:bg-[#F1ECE3] dark:hover:bg-[#282D29]"
            >
              {historyOpen ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileHistoryOpen(true)}
              aria-label="Open chat history"
              className="md:hidden p-1.5 rounded-lg text-[#4B524D] dark:text-[#C9C6BE] hover:bg-[#F1ECE3] dark:hover:bg-[#282D29]"
            >
              <History className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <SmartOwlAvatar className="w-7 h-7" eager />
              <span className="text-sm font-semibold text-[#232624] dark:text-[#EFECE6] whitespace-nowrap">
                Smart Owl
              </span>
              {activeSubjectDisplay && (
                <span className="text-xs text-[#6D746F] dark:text-[#989C95] truncate">
                  · {activeSubjectDisplay}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href={geminiLaunchHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => handleOpenInGemini()}
              aria-label="Open in Gemini app"
              title="Copy current question and open Gemini app"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-[#CEE0D3] dark:border-[#3C5446] bg-[#E5EFE8] dark:bg-[#2A3B31] text-[#1F4432] dark:text-[#D7EBDF] text-xs font-medium hover:bg-[#D8E7DC] dark:hover:bg-[#32463A] whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Open in Gemini</span>
              <span className="sm:hidden">Gemini</span>
            </a>

            <button
              type="button"
              onClick={startNewChat}
              aria-label="Start new chat"
              className="p-1.5 rounded-lg text-[#4B524D] dark:text-[#C9C6BE] hover:bg-[#F1ECE3] dark:hover:bg-[#282D29] shrink-0"
            >
              <MessageSquarePlus className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Continuous Scrollable Conversation Area */}
        <div
          ref={scrollContainerRef}
          className="flex-1 overflow-y-auto overflow-x-hidden px-3.5 sm:px-7 py-5 scroll-pb-4"
        >
          <div className="max-w-3xl mx-auto space-y-5">
            {messages.length === 0 ? (
              <div className="min-h-[42vh] flex flex-col items-center justify-center text-center px-4">
                <div className="mb-4">
                  <SmartOwlHero className="w-36 h-36 sm:w-44 sm:h-44 shadow-xs" eager />
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-semibold text-[#232624] dark:text-[#EFECE6] mb-1.5">
                  How can I help you today?
                </h1>
                <p className="text-xs sm:text-sm text-[#6D746F] dark:text-[#989C95] max-w-sm leading-relaxed">
                  Ask a question, upload an image or document, or explore any topic.
                </p>
              </div>
            ) : (
              messages.map((msg) => (
                <ChatMessageRow
                  key={msg.id}
                  msg={msg}
                  userName={profile.displayName}
                  userPhotoUrl={user?.photoURL}
                  copiedId={copiedId}
                  loading={loading}
                  isStreaming={streamingMsgId === msg.id}
                  onCopy={handleCopy}
                  onRegenerate={handleRegenerateStable}
                />
              ))
            )}

            {loading && !streamingMsgId && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2.5 text-sm text-[#6D746F] dark:text-[#989C95] py-1"
              >
                <SmartOwlAvatar className="w-7 h-7" thinking />
                <span>{loadingMessage}</span>
              </div>
            )}

            {failedReq && !loading && (
              <div
                role="alert"
                className="rounded-xl border border-[#E8B4B4] dark:border-[#6B3333] bg-[#FDF2F2] dark:bg-[#2B1919] px-3.5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#8F2424] dark:text-[#F8C6C6]"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <SmartOwlAvatar className="w-6 h-6 shrink-0" alt="Smart Owl encountered an error" />
                  <span className="break-words pt-0.5">{failedReq.error}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={geminiLaunchHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => handleOpenInGemini(failedReq.prompt)}
                    aria-label="Ask this question in Gemini app"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E8B4B4] dark:border-[#6B3333] bg-[#FFFEFA] dark:bg-[#1F2320] text-[#8F2424] dark:text-[#F8C6C6] font-semibold hover:opacity-90 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    Gemini
                  </a>
                  <button
                    type="button"
                    onClick={() => void handleRetryFailed()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#8F2424] text-white font-semibold hover:bg-[#731C1C] shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Retry
                  </button>
                </div>
              </div>
            )}

            <div ref={feedEndRef} />
          </div>
        </div>

        {/* Sticky Minimal Bottom Input Area */}
        <div className="px-3 sm:px-6 pb-2.5 pt-1.5 shrink-0 bg-[#FFFEFA] dark:bg-[#1F2320]">
          <div className="max-w-3xl mx-auto space-y-2">
            {!user && (
              <div className="rounded-xl border border-[#E6D6B3] dark:border-[#493E2A] bg-[#F7EEDB] dark:bg-[#2C281E] px-3.5 py-2 flex items-center justify-between gap-3 text-xs text-[#6B4712] dark:text-[#E8C587]">
                <span className="leading-snug">Sign in with Google to ask questions and analyze uploaded files.</span>
                <button
                  type="button"
                  onClick={() => void loginWithGoogle()}
                  className="btn-primary px-3 py-1 rounded-lg text-xs whitespace-nowrap shrink-0"
                >
                  Sign in
                </button>
              </div>
            )}

            {errorMsg && !failedReq && (
              <div
                role="alert"
                className="text-xs text-[#8F2424] dark:text-[#F8C6C6] bg-[#FDF2F2] dark:bg-[#2B1919] border border-[#E8B4B4] dark:border-[#6B3333] rounded-xl px-3.5 py-2 flex items-center justify-between gap-2"
              >
                <span className="break-words">{errorMsg}</span>
                <button
                  type="button"
                  aria-label="Dismiss error"
                  onClick={() => setErrorMsg('')}
                  className="p-0.5 shrink-0 opacity-75 hover:opacity-100"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2" aria-label="Selected attachments">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="flex items-center gap-2 rounded-xl border border-[#E4DED4] dark:border-[#313732] bg-[#F8F5EF] dark:bg-[#262B27] p-1.5 pr-2 text-xs"
                  >
                    {att.previewUrl ? (
                      <img src={att.previewUrl} alt={att.name} className="w-10 h-10 rounded-lg object-cover shrink-0 border border-[#E4DED4] dark:border-[#313732]" />
                    ) : (
                      <div className="w-10 h-10 rounded-lg bg-[#E5EFE8] dark:bg-[#2A3B31] flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4 text-[#2E5A44] dark:text-[#7EB396]" />
                      </div>
                    )}
                    <div className="max-w-[130px] sm:max-w-[160px] min-w-0">
                      <div className="truncate font-medium">{att.name}</div>
                      <div className="text-[10px] text-[#6D746F] tabular-nums">
                        {att.type} · {formatBytes(att.sizeBytes)}
                      </div>
                    </div>
                    <button
                      type="button"
                      aria-label={`Remove ${att.name}`}
                      onClick={() => removeAttachment(att.id)}
                      className="text-[#6D746F] hover:text-red-600 p-1.5 -mr-0.5 rounded-lg"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Subtle removable indicators ONLY when manual selections are active */}
            {hasManualSelection && (
              <div className="flex flex-wrap items-center gap-1.5 px-1" aria-label="Active manual filters">
                {selectedSubject !== 'auto' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#E5EFE8] dark:bg-[#2A3B31] text-[#1F4432] dark:text-[#D7EBDF] border border-[#CEE0D3] dark:border-[#3C5446]">
                    {selectedSubject}
                    <button
                      type="button"
                      aria-label={`Clear ${selectedSubject} subject selection`}
                      onClick={() => setSelectedSubject('auto')}
                      className="hover:opacity-70 p-0.5 -mr-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                {selectedQuestionType !== 'auto' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#F7EEDB] dark:bg-[#2C281E] text-[#6B4712] dark:text-[#E8C587] border border-[#E6D6B3] dark:border-[#493E2A]">
                    {selectedQTypeLabel}
                    <button
                      type="button"
                      aria-label={`Clear ${selectedQTypeLabel} question type selection`}
                      onClick={() => setSelectedQuestionType('auto')}
                      className="hover:opacity-70 p-0.5 -mr-1"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
              </div>
            )}

            <div className="relative">
              {/* Plus (+) Attachment Popover */}
              {plusMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setPlusMenuOpen(false)} />
                  <div
                    role="menu"
                    aria-label="Add attachment or options"
                    className="toast-enter absolute bottom-full left-0 mb-2 z-50 w-56 rounded-2xl desk-card p-1.5 space-y-0.5 shadow-xl"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        // Trigger synchronously inside the tap gesture so Android opens the Photo Picker directly
                        imageInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-left text-[#232624] dark:text-[#EFECE6] hover:bg-[#F1ECE3] dark:hover:bg-[#282D29]"
                    >
                      <ImagePlus className="w-4 h-4 text-[#2E5A44] dark:text-[#7EB396]" />
                      Image
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        cameraInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-left text-[#232624] dark:text-[#EFECE6] hover:bg-[#F1ECE3] dark:hover:bg-[#282D29]"
                    >
                      <Camera className="w-4 h-4 text-[#2E5A44] dark:text-[#7EB396]" />
                      Take photo with camera
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        fileInputRef.current?.click();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-left text-[#232624] dark:text-[#EFECE6] hover:bg-[#F1ECE3] dark:hover:bg-[#282D29]"
                    >
                      <Paperclip className="w-4 h-4 text-[#2E5A44] dark:text-[#7EB396]" />
                      PDF or file
                    </button>
                    <div className="my-1 border-t border-[#E4DED4] dark:border-[#313732]" />
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setPlusMenuOpen(false);
                        setOptionsMenuOpen(true);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium text-left text-[#232624] dark:text-[#EFECE6] hover:bg-[#F1ECE3] dark:hover:bg-[#282D29]"
                    >
                      <span className="flex items-center gap-2.5">
                        <SlidersHorizontal className="w-4 h-4 text-[#2E5A44] dark:text-[#7EB396]" />
                        Subject & question type
                      </span>
                      {hasManualSelection && (
                        <span className="w-2 h-2 rounded-full bg-[#2E5A44] dark:bg-[#7EB396]" />
                      )}
                    </button>
                  </div>
                </>
              )}

              {/* Compact Options Menu (Subject + Question Type ONLY) */}
              <AiTeacherOptionsMenu
                open={optionsMenuOpen}
                onClose={() => setOptionsMenuOpen(false)}
                selectedSubject={selectedSubject}
                onSelectSubject={setSelectedSubject}
                selectedQuestionType={selectedQuestionType}
                onSelectQuestionType={setSelectedQuestionType}
                onResetAuto={resetManualSelections}
              />

              {/* Dedicated image-only picker (opens Android Photo Picker directly without mixing PDF/audio/video) */}
              <input
                ref={imageInputRef}
                type="file"
                multiple
                accept="image/*"
                tabIndex={-1}
                aria-hidden="true"
                data-testid="ai-teacher-image-input"
                className="sr-only"
                onClick={(e) => {
                  e.currentTarget.value = '';
                }}
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.currentTarget.value = '';
                }}
              />
              {/* Hidden PDF / audio / video file & camera inputs */}
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="application/pdf,audio/*,video/mp4,video/webm"
                tabIndex={-1}
                aria-hidden="true"
                data-testid="ai-teacher-file-input"
                className="sr-only"
                onClick={(e) => {
                  e.currentTarget.value = '';
                }}
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.currentTarget.value = '';
                }}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                tabIndex={-1}
                aria-hidden="true"
                data-testid="ai-teacher-camera-input"
                className="sr-only"
                onClick={(e) => {
                  e.currentTarget.value = '';
                }}
                onChange={(e) => {
                  void handleFilesSelected(e.target.files);
                  e.currentTarget.value = '';
                }}
              />

              {/* Minimal ChatGPT-style Composer */}
              <form
                onSubmit={(e) => void handleSend(e)}
                className="rounded-3xl border border-[#CFC7B9] dark:border-[#4A524C] bg-[#FFFEFA] dark:bg-[#191C19] shadow-[0_2px_12px_rgba(35,38,36,0.06)] px-2 py-1.5 flex items-end gap-1.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setOptionsMenuOpen(false);
                    setPlusMenuOpen((v) => !v);
                  }}
                  aria-label="Open attachment menu"
                  aria-expanded={plusMenuOpen}
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full text-[#4B524D] dark:text-[#C9C6BE] hover:bg-[#F1ECE3] dark:hover:bg-[#282D29] shrink-0"
                >
                  <Plus className="w-5 h-5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPlusMenuOpen(false);
                    setOptionsMenuOpen((v) => !v);
                  }}
                  aria-label="Open subject and question type options"
                  aria-expanded={optionsMenuOpen}
                  className={`relative inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0 ${
                    hasManualSelection
                      ? 'bg-[#E5EFE8] dark:bg-[#2A3B31] text-[#2E5A44] dark:text-[#7EB396]'
                      : 'text-[#4B524D] dark:text-[#C9C6BE] hover:bg-[#F1ECE3] dark:hover:bg-[#282D29]'
                  }`}
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  {hasManualSelection && (
                    <span className="w-2 h-2 rounded-full bg-[#2E5A44] dark:bg-[#7EB396] absolute top-1.5 right-1.5" />
                  )}
                </button>

                <textarea
                  ref={textareaRef}
                  rows={1}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder="Ask any question…"
                  aria-label="Message AI Teacher"
                  className="flex-1 min-w-0 resize-none bg-transparent text-sm text-[#232624] dark:text-[#EFECE6] placeholder:text-[#8A8F89] px-1.5 py-2 max-h-32 overflow-y-auto focus:outline-none leading-5"
                />

                <button
                  type="button"
                  onClick={() => void toggleVoiceRecording()}
                  aria-label={recording ? 'Stop voice recording' : 'Record voice question'}
                  className={`inline-flex items-center justify-center w-9 h-9 rounded-full shrink-0 ${
                    recording
                      ? 'bg-red-600 text-white'
                      : 'text-[#4B524D] dark:text-[#C9C6BE] hover:bg-[#F1ECE3] dark:hover:bg-[#282D29]'
                  }`}
                >
                  {recording ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </button>

                {loading ? (
                  <button
                    type="button"
                    onClick={stopGeneration}
                    aria-label="Stop generating"
                    className="w-9 h-9 rounded-full bg-[#232624] dark:bg-[#EFECE6] text-[#FFFEFA] dark:text-[#191C19] flex items-center justify-center hover:opacity-90 shrink-0"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={!input.trim() && attachments.length === 0}
                    aria-label="Send message"
                    className="btn-primary w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-40 shrink-0"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
