import express from "express";
import path from "path";
import fs from "fs/promises";
import crypto from "node:crypto";
import dotenv from "dotenv";
import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import {
  ONE_BILLION_VIEWS,
  analyzeMusicDisambiguation,
  assertSafePublicHttpUrl,
  attachMcpDebugSseClient,
  callCustomConnectorEndpoint,
  clearMcpDebugEvents,
  fetchSafeWebsiteSnapshot,
  fetchYouTubeViewStats,
  finishMcpDebugCall,
  getMcpDebugEvents,
  inspectFacebookTokenAndPages,
  inspectGoogleForm,
  parseLyricsResponseBlocks,
  resolveMusicUrl,
  runFacebookMcpAction,
  scanWebsiteSafety,
  sortMusicTracksByPopularity,
  startMcpDebugCall,
  submitGoogleForm,
} from "./_mcpTools.js";
import {
  extractTickersFromPrompt,
  fetchTradingMarketContext,
  fetchTradingViewStockSnapshot,
  getTradingQuoteSnapshot,
} from "./_tradingTools.js";
import { DEFAULT_TCN_WEIGHT_BUNDLE } from "../src/lib/tcnClientEngine.js";
import {
  cleanTextForNarration,
  computeSpeechSegmentHash,
  GROX_AIGHT_BET_SEGMENT_HASH,
  isEnglishLanguageHint,
  isJapaneseLanguageHint,
  resolveGroxAudioMode,
  resolveNarratorForText,
  resolveVillagerAudioMode,
  splitNarrationChunks,
  stripAudioEmotionTags,
  styleNarrationScript,
  VILLAGER_MP3_SEGMENT_HASH,
  NarratorSelection,
} from "../src/lib/narratorVoices.js";
import {
  LlmKeySlot,
  callGroqChatCompletion,
  convertGeminiContentsToGroqMessages,
  createGeminiClientForKey,
  detectUnsupportedGroqMedia,
  getGroqModelCandidates,
  getProviderFailoverStatus,
  isGroqModelNotFoundError,
  isRateLimitOrQuotaFailure,
  isSlotInCooldown,
  markSlotCooldown,
  parseCooldownDurationMs,
  resolveLlmKeySlots,
  selectFastOrderedSlots,
  shouldFastFailoverSlot,
  streamGroqChatCompletion,
} from "./_llmFailover.js";

dotenv.config();

let cachedApp: any = null;

const PRIMARY_FLASH_MODEL = 'gemini-3.1-flash-lite';

function getServerGeminiApiKey() {
  const slots = resolveLlmKeySlots();
  return slots.find((s) => s.provider === 'gemini')?.apiKey || '';
}

const genAIClientCache = new Map<string, GoogleGenAI>();

function getGenAIForKey(apiKey: string): GoogleGenAI {
  const existing = genAIClientCache.get(apiKey);
  if (existing) return existing;
  const created = createGeminiClientForKey(GoogleGenAI, apiKey);
  if (genAIClientCache.size >= 16) {
    const oldest = genAIClientCache.keys().next().value;
    if (oldest) genAIClientCache.delete(oldest);
  }
  genAIClientCache.set(apiKey, created);
  return created;
}

function getGenAI() {
  const apiKey = getServerGeminiApiKey();
  if (!apiKey) {
    throw new Error("Không tìm thấy API trên máy chủ. Vui lòng thiết lập biến môi trường GEMINI_API_KEY.");
  }
  return getGenAIForKey(apiKey);
}

const VALID_ACTIVE_FALLBACK_MODELS = [
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
];

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function resolveModelForTask(requestedModel?: string) {
  const clean = String(requestedModel || '').trim();
  if (
    clean === 'gemini-3-flash-preview' ||
    clean === 'gemini-2.5-flash' ||
    clean === 'gemini-3.1-flash-lite' ||
    clean === 'gemini-2.5-flash-lite'
  ) {
    return clean;
  }
  return PRIMARY_FLASH_MODEL;
}

function buildCombinedAbortSignal(timeoutMs: number, externalSignal?: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  if (!externalSignal) return timeoutSignal;
  if (typeof (AbortSignal as any).any === 'function') {
    return (AbortSignal as any).any([externalSignal, timeoutSignal]);
  }
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (externalSignal.aborted || timeoutSignal.aborted) {
    controller.abort();
    return controller.signal;
  }
  externalSignal.addEventListener('abort', onAbort, { once: true });
  timeoutSignal.addEventListener('abort', onAbort, { once: true });
  return controller.signal;
}

function isApiKeyOrPermissionError(err: any) {
  const msg = String(err?.message || err || '').toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 401 ||
    status === 403 ||
    /api[_\s]?key[_\s]?(?:not\s+valid|invalid)|api_key_invalid|permission_denied|unauthenticated|missing.*gemini_api_key|không tìm thấy api trên máy chủ/i.test(msg)
  );
}

function isNotFoundModelError(err: any) {
  const msg = String(err?.message || err || '');
  return err?.status === 404 || err?.code === 404 || msg.includes('404') || msg.includes('NOT_FOUND') || msg.includes('not found');
}

function isRetryableOrFallbackError(err: any) {
  if (isApiKeyOrPermissionError(err)) {
    return false;
  }
  const msg = String(err?.message || err || '').toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    isNotFoundModelError(err) ||
    status === 400 ||
    err?.name === 'TimeoutError' ||
    err?.name === 'AbortError' ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('429') ||
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('unavailable') ||
    msg.includes('resource_exhausted') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('quota') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('aborted') ||
    msg.includes('fetch failed') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('unknown error')
  );
}

function isTransientHighDemandError(err: any) {
  const msg = String(err?.message || err || '').toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 503 ||
    status === 502 ||
    status === 504 ||
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded')
  );
}

function isQuotaOrRateLimitError(err: any) {
  const msg = String(err?.message || err || '').toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota') ||
    msg.includes('rate limit')
  );
}

export function isRetryableTradingFetchError(err: any): boolean {
  const msg = String(err?.message || err || '').toLowerCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 429 ||
    status === 408 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    err?.name === 'TimeoutError' ||
    err?.name === 'AbortError' ||
    msg.includes('429') ||
    msg.includes('too many requests') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('timeout') ||
    msg.includes('timed out') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('fetch failed') ||
    msg.includes('không lấy được dữ liệu tradingview')
  );
}

export async function retryTradingFetcherWithBackoff<T>(
  fetcher: (attempt: number) => Promise<T>,
  options?: {
    maxAttempts?: number;
    baseDelayMs?: number;
    maxDelayMs?: number;
    jitterRatio?: number;
    externalSignal?: AbortSignal;
    sleepFn?: (ms: number) => Promise<void>;
  }
): Promise<T> {
  const maxAttempts = Math.max(1, options?.maxAttempts ?? 4);
  const baseDelayMs = Math.max(50, options?.baseDelayMs ?? 350);
  const maxDelayMs = Math.max(baseDelayMs, options?.maxDelayMs ?? 4000);
  const jitterRatio = options?.jitterRatio ?? 0.25;
  const sleepFn = options?.sleepFn ?? sleep;

  let lastErr: any = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    if (options?.externalSignal?.aborted) {
      throw Object.assign(new Error('Trading market fetch aborted by client'), { name: 'AbortError' });
    }
    try {
      return await fetcher(attempt);
    } catch (err: any) {
      lastErr = err;
      const shouldRetry = attempt + 1 < maxAttempts && isRetryableTradingFetchError(err);
      if (!shouldRetry) {
        throw err;
      }
      const retryAfterSec = Number(err?.retryAfterSeconds || err?.headers?.get?.('retry-after') || 0);
      const expDelay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt));
      const baseWait =
        Number.isFinite(retryAfterSec) && retryAfterSec > 0
          ? Math.min(maxDelayMs, retryAfterSec * 1000)
          : expDelay;
      const jitter = Math.floor(baseWait * jitterRatio * Math.random());
      await sleepFn(Math.min(maxDelayMs, baseWait + jitter));
    }
  }
  throw lastErr || new Error('Trading market fetch failed');
}

const TRADING_CACHE_TTL_MS = 20000;
const tradingResponseCache = new Map<string, { value: any; expiresAt: number }>();
const tradingInFlightCache = new Map<string, Promise<any>>();

async function fetchTradingCachedWithBackoff<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
  externalSignal?: AbortSignal
): Promise<T> {
  const now = Date.now();
  const cached = tradingResponseCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return cached.value as T;
  }
  const existingInFlight = tradingInFlightCache.get(cacheKey);
  if (existingInFlight) {
    return existingInFlight as Promise<T>;
  }

  const runPromise = retryTradingFetcherWithBackoff(() => fetcher(), {
    maxAttempts: 4,
    baseDelayMs: 350,
    maxDelayMs: 4000,
    jitterRatio: 0.25,
    externalSignal,
  })
    .then((result) => {
      tradingResponseCache.set(cacheKey, {
        value: result,
        expiresAt: Date.now() + TRADING_CACHE_TTL_MS,
      });
      if (tradingResponseCache.size > 120) {
        const oldestKey = tradingResponseCache.keys().next().value;
        if (oldestKey) tradingResponseCache.delete(oldestKey);
      }
      return result;
    })
    .finally(() => {
      tradingInFlightCache.delete(cacheKey);
    });

  tradingInFlightCache.set(cacheKey, runPromise);
  return runPromise;
}

async function generateContentWithFallback(
  ai: GoogleGenAI,
  buildParams: (model: string, abortSignal: AbortSignal) => any,
  options?: {
    models?: string[];
    timeoutMs?: number;
    deadlineMs?: number;
    externalSignal?: AbortSignal;
    slot?: LlmKeySlot;
    fastFailOnRateLimit?: boolean;
  }
) {
  const candidateModels = Array.from(
    new Set((options?.models && options.models.length > 0 ? options.models : VALID_ACTIVE_FALLBACK_MODELS))
  );
  const perAttemptMs = options?.timeoutMs ?? 15000;
  const overallDeadline = Date.now() + (options?.deadlineMs ?? 42000);
  const hasBackupSlots = resolveLlmKeySlots().length > 1;
  const fastFailRateLimit = options?.fastFailOnRateLimit ?? hasBackupSlots;
  let primaryError: any = null;
  let lastError: any = null;

  for (let i = 0; i < candidateModels.length; i++) {
    const remainingBudget = overallDeadline - Date.now();
    if (remainingBudget < 2500) break;

    const model = candidateModels[i];
    const maxAttempts = i === 0 && remainingBudget > 22000 && !hasBackupSlots ? 2 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const budgetNow = overallDeadline - Date.now();
      if (budgetNow < 2500) break;
      if (options?.externalSignal?.aborted) {
        throw Object.assign(new Error('Request aborted by client'), { name: 'AbortError' });
      }
      if (attempt > 0) {
        await sleep(300 + Math.floor(Math.random() * 200));
      }
      try {
        const effectiveTimeout = Math.max(4000, Math.min(perAttemptMs, budgetNow - 500));
        const signal = buildCombinedAbortSignal(effectiveTimeout, options?.externalSignal);
        const params = buildParams(model, signal);
        const mergedConfig = {
          ...(params?.config || {}),
          abortSignal: signal,
        };
        return await ai.models.generateContent({
          ...params,
          model,
          config: mergedConfig,
        });
      } catch (err: any) {
        if (!primaryError) primaryError = err;
        lastError = err;
        console.warn(`[AI Fallback] slot=${options?.slot?.label || 'gemini'} model=${model} attempt=${attempt + 1} status=${err?.status || err?.code || 'ERR'}:`, String(err?.message || err).slice(0, 240));
        if (options?.externalSignal?.aborted) {
          throw err;
        }
        if (shouldFastFailoverSlot(err)) {
          if (options?.slot) {
            markSlotCooldown(
              options.slot,
              parseCooldownDurationMs(err, err?.headers),
              isRateLimitOrQuotaFailure(err) ? 'rate_limit' : 'auth_error',
              Number(err?.status || err?.code || 429)
            );
          }
          if (fastFailRateLimit) {
            throw err;
          }
        }
        if (attempt + 1 < maxAttempts && isTransientHighDemandError(err) && overallDeadline - Date.now() > 12000) {
          continue;
        }
        if (!isRetryableOrFallbackError(err)) {
          throw err;
        }
        break;
      }
    }
  }

  throw primaryError || lastError || new Error('Không thể kết nối tới mô hình AI nào.');
}

async function generateSingleShotWithFailover(params: {
  rawContents: any;
  systemInstruction?: string;
  geminiModels?: string[];
  geminiBuildConfig?: (model: string) => Record<string, any>;
  responseJsonObject?: boolean;
  reasoningEffort?: 'none' | 'low' | 'medium' | 'high';
  timeoutMs?: number;
  deadlineMs?: number;
  externalSignal?: AbortSignal;
}): Promise<{
  text: string;
  thought: string;
  sources: Array<{ title: string; uri: string }>;
  provider: 'gemini' | 'groq';
  slotLabel: string;
}> {
  const allSlots = resolveLlmKeySlots();
  if (allSlots.length === 0) {
    throw new Error("Không tìm thấy API trên máy chủ. Vui lòng thiết lập biến môi trường GEMINI_API_KEY hoặc GROQ_API_KEY_1.");
  }

  const compactedContents = Array.isArray(params.rawContents)
    ? compactGeminiContents(params.rawContents)
    : params.rawContents;
  const mediaProfile = detectUnsupportedGroqMedia(compactedContents);
  const { activeSlots } = selectFastOrderedSlots(allSlots, Date.now(), {
    allowGroq: !mediaProfile.hasNonImageBinary,
  });

  if (activeSlots.length === 0) {
    throw new Error("Không có API Key phù hợp cho định dạng tệp này. Vui lòng thiết lập GEMINI_API_KEY.");
  }

  const deadline = Date.now() + (params.deadlineMs ?? 45000);
  let primaryError: any = null;
  let lastError: any = null;

  for (const slot of activeSlots) {
    if (params.externalSignal?.aborted) {
      throw Object.assign(new Error('Request aborted by client'), { name: 'AbortError' });
    }
    const remainingBudget = deadline - Date.now();
    if (remainingBudget < 2000) break;

    if (slot.provider === 'gemini') {
      const ai = getGenAIForKey(slot.apiKey);
      let cleanupMedia: (() => Promise<void>) | null = null;
      try {
        const mediaPrep = Array.isArray(compactedContents)
          ? await prepareContentsForGeminiMedia(ai, compactedContents)
          : { contents: compactedContents, hasAudioOrVideo: false, cleanup: async () => {} };
        cleanupMedia = mediaPrep.cleanup;

        const result = await generateContentWithFallback(
          ai,
          (targetModel) => ({
            contents: mediaPrep.contents,
            config: {
              ...(params.systemInstruction ? { systemInstruction: params.systemInstruction } : {}),
              ...(params.geminiBuildConfig ? params.geminiBuildConfig(targetModel) : {}),
            },
          }),
          {
            models: params.geminiModels && params.geminiModels.length > 0 ? params.geminiModels : VALID_ACTIVE_FALLBACK_MODELS,
            timeoutMs: Math.min(params.timeoutMs ?? 20000, Math.max(4000, remainingBudget)),
            deadlineMs: Math.max(4000, remainingBudget),
            externalSignal: params.externalSignal,
            slot,
            fastFailOnRateLimit: true,
          }
        );

        const rawChunks = result?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const seenUris = new Set<string>();
        const sources = rawChunks
          .map((c: any) => (c?.web?.uri ? { title: String(c.web.title || 'Web Source'), uri: String(c.web.uri) } : null))
          .filter((s: any): s is { title: string; uri: string } => {
            if (!s || seenUris.has(s.uri)) return false;
            seenUris.add(s.uri);
            return true;
          });

        const responseParts = result?.candidates?.[0]?.content?.parts || [];
        let thoughtText = "";
        let mainText = "";
        for (const p of responseParts as any[]) {
          if (p?.thought && p?.text) {
            thoughtText += p.text;
          } else if (p?.text) {
            mainText += p.text;
          }
        }

        return {
          text: mainText || result?.text || "",
          thought: thoughtText,
          sources,
          provider: 'gemini',
          slotLabel: slot.label,
        };
      } catch (err: any) {
        if (!primaryError) primaryError = err;
        lastError = err;
        if (params.externalSignal?.aborted) throw err;
        if (shouldFastFailoverSlot(err)) {
          markSlotCooldown(
            slot,
            parseCooldownDurationMs(err, err?.headers),
            isRateLimitOrQuotaFailure(err) ? 'rate_limit' : 'auth_error',
            Number(err?.status || err?.code || 429)
          );
        }
        continue;
      } finally {
        if (cleanupMedia) {
          await cleanupMedia();
        }
      }
    }

    // Groq provider fast execution
    const groqMessages = convertGeminiContentsToGroqMessages(compactedContents, params.systemInstruction, {
      supportsVision: true,
      maxImages: 3,
      enforceJsonObject: Boolean(params.responseJsonObject),
    });
    const groqModels = getGroqModelCandidates();

    for (const groqModel of groqModels) {
      const budgetNow = deadline - Date.now();
      if (budgetNow < 2000) break;
      const attemptSignal = buildCombinedAbortSignal(
        Math.min(params.timeoutMs ?? 20000, Math.max(4000, budgetNow)),
        params.externalSignal
      );
      try {
        const resGroq = await callGroqChatCompletion({
          apiKey: slot.apiKey,
          model: groqModel,
          messages: groqMessages,
          signal: attemptSignal,
          reasoningEffort: params.reasoningEffort,
          responseJsonObject: Boolean(params.responseJsonObject),
        });
        return {
          text: resGroq.text,
          thought: resGroq.thought,
          sources: [],
          provider: 'groq',
          slotLabel: slot.label,
        };
      } catch (err: any) {
        if (!primaryError) primaryError = err;
        lastError = err;
        console.warn(`[Groq Failover] slot=${slot.label} model=${groqModel} status=${err?.status || err?.code || 'ERR'}:`, String(err?.message || err).slice(0, 240));
        if (params.externalSignal?.aborted) throw err;
        if (shouldFastFailoverSlot(err)) {
          markSlotCooldown(
            slot,
            parseCooldownDurationMs(err, err?.headers),
            isRateLimitOrQuotaFailure(err) ? 'rate_limit' : 'auth_error',
            Number(err?.status || err?.code || 429)
          );
          break; // Immediately move to next key slot (groq-1 -> groq-2)
        }
        if (isGroqModelNotFoundError(err)) {
          continue; // Try secondary Groq model ID
        }
        break;
      }
    }
  }

  throw lastError || primaryError || new Error('Không thể kết nối tới mô hình AI nào.');
}

function formatReadableApiError(err: any): string {
  let raw = String(err?.message || err || '').trim();
  for (let i = 0; i < 3; i++) {
    try {
      const parsed = JSON.parse(raw);
      const inner = parsed?.error?.message || parsed?.message;
      if (typeof inner === 'string' && inner.trim()) {
        raw = inner.trim();
        continue;
      }
    } catch {
      break;
    }
  }
  if (
    !raw ||
    /^(?:an?\s+)?unknown\s*error[\s.!]*$/i.test(raw) ||
    /unknown\s+error\s+occurred/i.test(raw) ||
    raw === '[object Object]'
  ) {
    return 'Lỗi kết nối máy chủ AI trên môi trường deploy. Vui lòng kiểm tra biến môi trường GEMINI_API_KEY / GROQ_API_KEY_1 hoặc thử lại.';
  }
  if (/api[_\s]?key[_\s]?(?:not\s+valid|invalid)|api_key_invalid|incorrect\s+api\s+key|invalid_api_key|permission_denied/i.test(raw)) {
    return 'API Key AI trên máy chủ không hợp lệ hoặc chưa được kích hoạt.';
  }
  if (/high demand|unavailable|503|timed out|timeout/i.test(raw)) {
    return 'Hệ thống AI đang có lượng truy cập cao tạm thời (503). Vui lòng thử gửi lại sau vài giây.';
  }
  if (/quota|resource_exhausted|rate_limit|rate limit|429/i.test(raw)) {
    return 'Hệ thống AI (Gemini & Groq) đang chạm giới hạn lưu lượng tạm thời (429). Vui lòng thử lại sau ít giây.';
  }
  if (/fetch failed|econnreset|enotfound|etimedout/i.test(raw)) {
    return 'Không thể kết nối từ máy chủ tới dịch vụ AI. Vui lòng thử lại sau giây lát.';
  }
  return raw;
}

const INLINE_MEDIA_UPLOAD_THRESHOLD_BYTES = 10 * 1024 * 1024;
const ALLOWED_MULTIMODAL_MIME_PREFIXES = ['image/', 'audio/', 'video/', 'application/pdf'];

function normalizeServerMediaMime(rawMime?: string): string {
  const clean = String(rawMime || '').split(';')[0].trim().toLowerCase();
  if (clean === 'audio/mp3' || clean === 'audio/x-mp3' || clean === 'audio/mpeg3' || clean === 'audio/x-mpeg') return 'audio/mpeg';
  if (clean === 'audio/x-wav' || clean === 'audio/wave') return 'audio/wav';
  if (clean === 'audio/x-m4a' || clean === 'audio/m4a') return 'audio/mp4';
  if (clean === 'video/x-mp4' || clean === 'application/mp4') return 'video/mp4';
  if (clean === 'image/jpg') return 'image/jpeg';
  return clean;
}

async function prepareContentsForGeminiMedia(ai: GoogleGenAI, rawContents: any): Promise<{
  contents: any;
  hasAudioOrVideo: boolean;
  cleanup: () => Promise<void>;
}> {
  const uploadedFileNames: string[] = [];
  let hasAudioOrVideo = false;

  if (!Array.isArray(rawContents)) {
    return {
      contents: rawContents,
      hasAudioOrVideo: false,
      cleanup: async () => {},
    };
  }

  const nextContents = await Promise.all(
    rawContents.map(async (turn: any) => {
      if (!turn || !Array.isArray(turn.parts)) return turn;
      const nextParts = await Promise.all(
        turn.parts.map(async (part: any) => {
          if (!part?.inlineData?.data) return part;
          const mimeType = normalizeServerMediaMime(part.inlineData.mimeType);
          const isAllowed = ALLOWED_MULTIMODAL_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix));
          if (!isAllowed) {
            throw Object.assign(new Error(`Định dạng tệp "${mimeType || 'unknown'}" không được hỗ trợ phân tích đa phương thức.`), {
              status: 400,
            });
          }

          if (mimeType.startsWith('audio/') || mimeType.startsWith('video/')) {
            hasAudioOrVideo = true;
          }

          const approxDecodedBytes = Math.floor((part.inlineData.data.length * 3) / 4);
          if (approxDecodedBytes <= INLINE_MEDIA_UPLOAD_THRESHOLD_BYTES) {
            return {
              ...part,
              inlineData: {
                ...part.inlineData,
                mimeType,
              },
            };
          }

          const buffer = Buffer.from(part.inlineData.data, 'base64');
          const blob = new Blob([buffer], { type: mimeType });
          const uploaded = await ai.files.upload({
            file: blob,
            config: { mimeType },
          });

          if (!uploaded?.name || !uploaded?.uri) {
            throw new Error(`Không thể tải tệp phương tiện (${mimeType}) lên hệ thống phân tích.`);
          }

          uploadedFileNames.push(uploaded.name);
          let fileInfo: any = uploaded;
          const deadline = Date.now() + 45000;
          while (String(fileInfo?.state || '').toUpperCase() === 'PROCESSING' && Date.now() < deadline) {
            await sleep(1500);
            fileInfo = await ai.files.get({ name: uploaded.name });
          }

          if (String(fileInfo?.state || '').toUpperCase() === 'FAILED') {
            throw new Error(`Xử lý tệp ${mimeType} trên máy chủ thất bại.`);
          }

          return {
            fileData: {
              fileUri: fileInfo.uri || uploaded.uri,
              mimeType,
            },
          };
        })
      );
      return { ...turn, parts: nextParts };
    })
  );

  const cleanup = async () => {
    await Promise.allSettled(
      uploadedFileNames.map((name) => ai.files.delete({ name }))
    );
  };

  return { contents: nextContents, hasAudioOrVideo, cleanup };
}

function compactGeminiContents(rawContents: any, maxTotalChars = 48000): any {
  if (!Array.isArray(rawContents) || rawContents.length <= 2) {
    return rawContents;
  }

  const countChars = (turns: any[]) =>
    turns.reduce(
      (sum, t) =>
        sum +
        (Array.isArray(t?.parts)
          ? t.parts.reduce((ps: number, p: any) => ps + (typeof p?.text === 'string' ? p.text.length : 0), 0)
          : 0),
      0
    );

  if (countChars(rawContents) <= maxTotalChars) {
    return rawContents;
  }

  const lastTurn = rawContents[rawContents.length - 1];
  const priorTurns = rawContents.slice(0, -1);

  const compactedPrior: any[] = [];
  let runningChars = countChars([lastTurn]);

  for (let i = priorTurns.length - 1; i >= 0; i--) {
    const turn = priorTurns[i];
    if (!turn || !Array.isArray(turn.parts)) continue;
    const isRecent = i >= priorTurns.length - 4;
    const perTurnCap = isRecent ? 3500 : 1000;

    const nextParts = turn.parts.map((p: any) => {
      if (typeof p?.text !== 'string') return p;
      let txt = p.text;
      if (!isRecent) {
        txt = txt.replace(/```[\s\S]{600,}?```/g, '[omitted code/visual block]');
      } else {
        txt = txt.replace(/```[\s\S]{4000,}?```/g, '```[long block omitted]```');
      }
      if (txt.length > perTurnCap) {
        txt = `${txt.slice(0, perTurnCap)}...[truncated]`;
      }
      return { ...p, text: txt };
    });

    const turnChars = nextParts.reduce((s: number, p: any) => s + (typeof p?.text === 'string' ? p.text.length : 0), 0);
    if (runningChars + turnChars > maxTotalChars && compactedPrior.length >= 2) {
      break;
    }
    runningChars += turnChars;
    compactedPrior.push({ ...turn, parts: nextParts });
  }

  return [...compactedPrior.reverse(), lastTurn];
}

let aightBetBufferCache: Buffer | null = null;
async function getAightBetBuffer(): Promise<Buffer | null> {
  if (aightBetBufferCache) return aightBetBufferCache;
  try {
    const filePath = path.join(process.cwd(), 'public', 'asset', 'grox-aight-bet.mp3');
    const buf = await fs.readFile(filePath);
    if (buf && buf.length > 0) {
      aightBetBufferCache = buf;
      return buf;
    }
  } catch (e) {
    try {
      const altPath = path.join(process.cwd(), 'public', 'assets', 'grox-aight-bet.mp3');
      const buf2 = await fs.readFile(altPath);
      if (buf2 && buf2.length > 0) {
        aightBetBufferCache = buf2;
        return buf2;
      }
    } catch {}
  }
  return null;
}

let villagerMp3BufferCache: Buffer | null = null;
async function getVillagerMp3Buffer(): Promise<Buffer | null> {
  if (villagerMp3BufferCache) return villagerMp3BufferCache;
  try {
    const filePath = path.join(process.cwd(), 'public', 'asset', 'grox-villager.mp3');
    const buf = await fs.readFile(filePath);
    if (buf && buf.length > 0) {
      villagerMp3BufferCache = buf;
      return buf;
    }
  } catch (e) {
    try {
      const altPath = path.join(process.cwd(), 'public', 'assets', 'grox-villager.mp3');
      const buf2 = await fs.readFile(altPath);
      if (buf2 && buf2.length > 0) {
        villagerMp3BufferCache = buf2;
        return buf2;
      }
    } catch {}
  }
  return null;
}

function mergeMp3Buffers(buffers: Buffer[]): Buffer {
  if (buffers.length === 0) return Buffer.alloc(0);
  if (buffers.length === 1) return buffers[0];

  const cleaned = buffers.map((buf, idx) => {
    let slice = buf;
    // Strip ID3v2 header from chunks after the first
    if (idx > 0 && slice.length >= 10 && slice[0] === 0x49 && slice[1] === 0x44 && slice[2] === 0x33) {
      const size =
        ((slice[6] & 0x7f) << 21) |
        ((slice[7] & 0x7f) << 14) |
        ((slice[8] & 0x7f) << 7) |
        (slice[9] & 0x7f);
      const headerEnd = 10 + size;
      if (headerEnd < slice.length) {
        slice = slice.subarray(headerEnd);
      }
    }
    // Strip trailing 128-byte ID3v1 TAG from chunks before the last
    if (
      idx < buffers.length - 1 &&
      slice.length > 128 &&
      slice[slice.length - 128] === 0x54 &&
      slice[slice.length - 127] === 0x41 &&
      slice[slice.length - 126] === 0x47
    ) {
      slice = slice.subarray(0, slice.length - 128);
    }
    return slice;
  });

  return Buffer.concat(cleaned);
}

export async function createApiApp() {
  if (cachedApp) return cachedApp;
  const app = express();

  const jsonParser = express.json({ limit: '65mb' });
  app.use((req: any, res, next) => {
    if (req.body !== undefined && req.body !== null && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      req._body = true;
      return next();
    }
    return jsonParser(req, res, next);
  });

  const usersFile = path.join(process.cwd(), 'users.json');
  const tmpUsersFile = '/tmp/themaster_users.json';

  const loadUsers = async () => {
    for (const candidate of [tmpUsersFile, usersFile]) {
      try {
        const data = await fs.readFile(candidate, 'utf8');
        return JSON.parse(data);
      } catch {
        // Try next location
      }
    }
    return {};
  };

  const saveUsers = async (users: any) => {
    const payload = JSON.stringify(users, null, 2);
    try {
      await fs.writeFile(usersFile, payload);
    } catch {
      try {
        await fs.writeFile(tmpUsersFile, payload);
      } catch {
        // Ignore on read-only environments
      }
    }
  };

  app.get("/api/health", (_req, res) => {
    const failover = getProviderFailoverStatus();
    res.json({
      status: "ok",
      model: PRIMARY_FLASH_MODEL,
      fallbackModels: VALID_ACTIVE_FALLBACK_MODELS,
      hasApiKey: failover.geminiConfigured || failover.groqConfigured,
      providers: failover,
      timestamp: new Date().toISOString(),
    });
  });

  app.get("/api/trading/quote", async (req, res) => {
    const rawSymbol = String(req.query.symbol || req.query.q || '').trim();
    const interval = String(req.query.interval || '1d').trim();
    if (!rawSymbol) {
      return res.status(400).json({ error: "Thiếu mã tài sản giao dịch (symbol)." });
    }
    try {
      const cacheKey = `quote:${rawSymbol.toUpperCase()}:${interval}`;
      const snapshot = await fetchTradingCachedWithBackoff(cacheKey, () =>
        getTradingQuoteSnapshot(rawSymbol, interval)
      );
      res.json({ ok: true, ...snapshot });
    } catch (err: any) {
      const status = isQuotaOrRateLimitError(err) ? 429 : 502;
      res.status(status).json({
        ok: false,
        error: err?.message || `Không lấy được dữ liệu thị trường cho ${rawSymbol}.`,
      });
    }
  });

  app.get("/api/trading/stock-chart", async (req, res) => {
    const rawSymbol = String(req.query.symbol || req.query.q || '').trim();
    const interval = String(req.query.interval || '1d').trim();
    if (!rawSymbol) {
      return res.status(400).json({ error: "Thiếu mã chứng khoán (symbol)." });
    }
    try {
      const cacheKey = `stock:${rawSymbol.toUpperCase()}:${interval}`;
      const snapshot = await fetchTradingCachedWithBackoff(cacheKey, () =>
        fetchTradingViewStockSnapshot(rawSymbol, undefined, interval)
      );
      res.json({ ok: true, ...snapshot });
    } catch (err: any) {
      const status = isQuotaOrRateLimitError(err) ? 429 : 502;
      res.status(status).json({
        ok: false,
        error: err?.message || `Không lấy được biểu đồ TradingView cho ${rawSymbol}.`,
      });
    }
  });

  app.get("/api/trading/tcn-weights", (_req, res) => {
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.json({
      ok: true,
      weights: DEFAULT_TCN_WEIGHT_BUNDLE,
    });
  });

  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body || {};

    const AD_EMAIL = Buffer.from("dG1ob2FuZ2hhaTJAZ21haWwuY29t", 'base64').toString();
    const AD_PASS = Buffer.from("aHVlNzk1MzIx", 'base64').toString();

    if (email === AD_EMAIL && password === AD_PASS) {
      return res.json({
        user: {
          email: AD_EMAIL,
          username: "TMkingreal",
          role: "admin"
        }
      });
    }

    const users = await loadUsers();
    const user = users[email];

    if (!user || user.password !== password) {
      return res.status(401).json({ error: "Email hoặc mật khẩu không chính xác. Vui lòng đăng ký nếu chưa có tài khoản." });
    }

    res.json({
      user: {
        email,
        username: user.username,
        role: "user"
      }
    });
  });

  app.post("/api/auth/signup", async (req, res) => {
    const { email, username, password } = req.body || {};

    const users = await loadUsers();
    if (users[email]) {
      return res.status(400).json({ error: "Email đã được đăng ký." });
    }

    users[email] = { username, password };
    await saveUsers(users);

    res.json({
      user: {
        email,
        username,
        role: "user"
      }
    });
  });

  app.post("/api/auth/google-local", async (req, res) => {
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawName = String(req.body?.username || '').trim();
    if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
      return res.status(400).json({ error: "Vui lòng nhập đúng địa chỉ Email Google hợp lệ." });
    }

    const AD_EMAIL = Buffer.from("dG1ob2FuZ2hhaTJAZ21haWwuY29t", 'base64').toString();
    const users = await loadUsers();
    const existing = users[rawEmail];
    const resolvedName = rawName || existing?.username || rawEmail.split('@')[0];

    if (!existing) {
      users[rawEmail] = { username: resolvedName, password: '', provider: 'google' };
      await saveUsers(users);
    }

    res.json({
      user: {
        email: rawEmail,
        username: rawEmail === AD_EMAIL ? "TMkingreal" : resolvedName,
        role: rawEmail === AD_EMAIL ? "admin" : "user",
        provider: "google"
      }
    });
  });

  app.post("/api/v2/kernel/transcribe", async (req, res) => {
    const { audioBase64, mimeType, language } = req.body || {};
    if (!audioBase64) {
      return res.status(400).json({ error: "Thiếu dữ liệu âm thanh." });
    }
    try {
      const ai = getGenAI();
      const promptText = `Transcribe the spoken audio accurately in ${language || 'Vietnamese or English'}. Return ONLY the exact transcribed text, with proper punctuation and no extra commentary.`;
      const parts = [
        { inlineData: { mimeType: mimeType || 'audio/webm', data: audioBase64 } },
        { text: promptText }
      ];

      const response = await generateContentWithFallback(
        ai,
        () => ({ contents: { parts } }),
        {
          models: ['gemini-3.5-transcribe', ...VALID_ACTIVE_FALLBACK_MODELS],
          timeoutMs: 25000,
        }
      );

      res.json({ text: (response.text || '').trim() });
    } catch (error: any) {
      console.error("Transcribe error:", error);
      res.status(500).json({ error: formatReadableApiError(error) });
    }
  });

  app.get("/api/v2/kernel/image-proxy", async (req, res) => {
    const rawUrl = String(req.query.url || '').trim();
    if (!rawUrl) {
      return res.status(400).json({ error: "Missing url" });
    }
    try {
      let currentUrl = (await assertSafePublicHttpUrl(rawUrl)).toString();
      let imgResp: globalThis.Response | null = null;
      for (let hop = 0; hop <= 3; hop++) {
        imgResp = await fetch(currentUrl, {
          redirect: 'manual',
          signal: AbortSignal.timeout(8500),
          headers: { 'User-Agent': 'TheMasterDocBuilder/1.0' },
        });
        if (imgResp.status >= 300 && imgResp.status < 400) {
          const loc = imgResp.headers.get('location');
          if (!loc || hop === 3) {
            return res.status(400).json({ error: "Too many or invalid redirects" });
          }
          currentUrl = (await assertSafePublicHttpUrl(new URL(loc, currentUrl).toString())).toString();
          continue;
        }
        break;
      }
      if (!imgResp || !imgResp.ok) {
        return res.status(imgResp?.status || 502).json({ error: "Failed to fetch remote image" });
      }
      const contentType = imgResp.headers.get('content-type') || 'image/png';
      if (!contentType.startsWith('image/')) {
        return res.status(400).json({ error: "URL is not an image" });
      }
      const arrayBuf = await imgResp.arrayBuffer();
      if (arrayBuf.byteLength > 10 * 1024 * 1024) {
        return res.status(413).json({ error: "Image too large" });
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(Buffer.from(arrayBuf));
    } catch (e: any) {
      const msg = e?.message || "Image proxy error";
      const status = /nội bộ|hợp lệ|giao thức/i.test(msg) ? 403 : 500;
      res.status(status).json({ error: msg });
    }
  });

  app.post("/api/v2/kernel/neural-matrix-compute", async (req, res) => {
    const { contents, config, mode, model, language, webSearch } = req.body || {};

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    if (!Array.isArray(contents) || contents.length === 0) {
      res.write(`data: ${JSON.stringify({ error: "Dữ liệu hội thoại gửi lên không hợp lệ." })}\n\n`);
      res.end();
      return;
    }

    // Immediate SSE comment frame + periodic keepalive prevents proxy/gateway 503 idle timeouts
    res.write(': stream-open\n\n');
    const clientAbortController = new AbortController();
    const onReqAborted = () => {
      if (!res.writableEnded && !res.writableFinished) {
        clientAbortController.abort();
      }
    };
    const onResClose = () => {
      if (!res.writableEnded && !res.writableFinished && res.destroyed) {
        clientAbortController.abort();
      }
    };
    req.on('aborted', onReqAborted);
    res.on('close', onResClose);
    const keepAliveTimer = setInterval(() => {
      if (!res.writableEnded && !clientAbortController.signal.aborted) {
        res.write(': ping\n\n');
      }
    }, 4000);

    let cleanupUploadedMedia: (() => Promise<void>) | null = null;
    try {
      const allSlots = resolveLlmKeySlots();
      if (allSlots.length === 0) {
        throw new Error("Không tìm thấy API trên máy chủ. Vui lòng thiết lập biến môi trường GEMINI_API_KEY hoặc GROQ_API_KEY_1.");
      }

      const compactedContents = compactGeminiContents(contents);
      const mediaProfile = detectUnsupportedGroqMedia(compactedContents);
      const hasAudioOrVideo = mediaProfile.hasNonImageBinary;
      const approxContentsChars = Array.isArray(compactedContents)
        ? compactedContents.reduce(
            (sum: number, t: any) =>
              sum +
              (Array.isArray(t?.parts)
                ? t.parts.reduce((ps: number, p: any) => ps + (typeof p?.text === 'string' ? p.text.length : 0), 0)
                : 0),
            0
          )
        : 0;

      const now = new Date();
      const targetLang = language || 'Vietnamese';
      const isVietnameseUi = /việt|vietnam/i.test(targetLang);
      const strictLangLock = isEnglishLanguageHint(targetLang)
        ? `\n[STRICT ENGLISH MODE]: You MUST generate a genuine, concise internal thinking/reasoning process (thinking stream) AND write your ENTIRE final response strictly in natural English (even if earlier turns or system context contain Vietnamese). Do not switch to Vietnamese or Japanese unless translating a specific quote.`
        : isJapaneseLanguageHint(targetLang)
        ? `\n[STRICT JAPANESE MODE]: Generate a genuine internal thinking/reasoning process AND write your ENTIRE final response strictly in natural Japanese.`
        : !isVietnameseUi
        ? `\n[STRICT MULTILINGUAL MODE - ${String(targetLang).toUpperCase()}]: You MUST generate a clear internal thinking/reasoning process (thinking stream) AND write your ENTIRE final response strictly in ${targetLang} (or the user's conversation language if they write in another language).`
        : `\n[THINKING STREAM LANGUAGE]: Think step-by-step in ${targetLang} (or match the user's language if they write in English or another language) before writing your final response.`;
      const serverTimeNote = `\n[THỜI GIAN HỆ THỐNG (CHỈ DÙNG KHI ĐƯỢC HỎI)]: ${now.toLocaleDateString('en-US')} (${now.toLocaleDateString('vi-VN')}), ${now.toLocaleTimeString('vi-VN', { hour12: false })} (ISO: ${now.toISOString()}). TUYỆT ĐỐI KHÔNG tự ý nhắc giờ giấc hay chào theo giờ khi người dùng không hỏi về ngày/giờ; cứ chào tự nhiên bình thường.\n[NGÔN NGỮ SUY LUẬN & TRẢ LỜI]: Khi suy nghĩ (thinking) và khi trả lời, BẮT BUỘC sử dụng ngôn ngữ: ${targetLang}.${strictLangLock}\n[QUY TẮC EMOJI]: Trong trò chuyện tự nhiên, có thể điểm xuyết 1–2 text emoticon đơn giản như =)), :)), :D, =D, :) (hoặc :((, =(( khi đồng cảm) cho gần gũi nhưng dùng ÍT, không lạm dụng và không chèn vào code/toán/JSON/bệnh án. TUYỆT ĐỐI KHÔNG dùng XD, kaomoji (:3, >_<, UwU) và các emoji ngôi sao/lấp lánh của Gemini (✨, 🌟, ⭐, 🌠, 💫, ✦, ✧, ★, ☆).\n[BẢO MẬT CHỦ SỞ HỮU]: Chủ sở hữu chỉ được gọi là TMkingreal hoặc king, và CHỈ nhắc đến khi người dùng trực tiếp hỏi. Tuyệt đối KHÔNG tiết lộ tên thật, tuổi, năm sinh, ngày sinh, nơi ở, trường học, email hay mạng xã hội cá nhân.`;
      let systemInstruction = ((config?.systemInstruction || '').trim() + serverTimeNote).trim();

      const lastUserRawText = (() => {
        const last = contents[contents.length - 1];
        if (!last?.parts) return '';
        return last.parts.map((p: any) => p.text || '').join(' ').trim();
      })();
      const lastUserText = lastUserRawText.toLowerCase();

      const explicitWebSearch = Boolean(
        webSearch ||
        config?.enableSearch ||
        config?.enableDeepSearch ||
        (Array.isArray(config?.tools) && config.tools.length > 0)
      );

      const isTradingMode = mode === "Trading" || mode === "trading";
      const isDeepMode = mode === "Deep" || mode === "deep";
      const isResearchMode = mode === "Research" || mode === "research";
      const isFastMode =
        model === 'gemini-2.5-flash-lite' ||
        mode === 'Fast' ||
        mode === 'fast';

      const isWebDiscoveryPrompt =
        /\b(tìm\s+(?:các\s+)?(?:trang\s+)?web(?:site)?|gợi\s+ý\s+(?:trang\s+)?web|website\s+nào|trang\s+web\s+nào|tìm\s+link|tìm\s+trang|web\s+nào\s+tốt|find\s+(?:a\s+)?website|recommend\s+(?:a\s+)?(?:web)?site)\b/i.test(lastUserText);

      const detectedPromptTickers = extractTickersFromPrompt(lastUserRawText);
      const wantsTradingViewOrPrice =
        isTradingMode ||
        (/(chứng khoán|cổ phiếu|vnindex|vn-index|hnx|upcom|stock|equity|tradingview|biểu đồ giá|đồ thị giá|mua\s*\/?\s*bán|buy\s*\/?\s*sell|\btp\b|\bsl\b|chốt lời|cắt lỗ|phân tích kỹ thuật|nến|giá\s+\w+)/i.test(lastUserRawText) &&
          (detectedPromptTickers.length > 0 || /\b(chứng khoán|cổ phiếu|vnindex|vn-index|hnx|upcom)\b/i.test(lastUserRawText)));

      const needsSearch =
        explicitWebSearch ||
        isResearchMode ||
        isTradingMode ||
        isWebDiscoveryPrompt ||
        wantsTradingViewOrPrice ||
        /\b(tin tức|thời tiết|giá vàng|giá bitcoin|giá btc|giá eth|tỷ giá|chứng khoán|vnindex|phân tích kỹ thuật|news|weather|stock price|crypto price|tra cứu|tìm kiếm web|google search)\b/i.test(lastUserText);

      const preCollectedSources: { title: string; uri: string }[] = [];
      const seenSourceUris = new Set<string>();

      const pushUniqueSources = (items: any[]) => {
        const newlyAdded: { title: string; uri: string }[] = [];
        for (const item of items) {
          if (!item?.uri || seenSourceUris.has(item.uri)) continue;
          seenSourceUris.add(item.uri);
          const clean = { title: String(item.title || 'Web Source'), uri: String(item.uri) };
          preCollectedSources.push(clean);
          newlyAdded.push(clean);
        }
        return newlyAdded;
      };

      let hasLiveTradingContext = false;
      // Stage 0 (Trading): Inject real live quotes & computed technical indicators with exponential backoff on 429/transient errors
      if (wantsTradingViewOrPrice && lastUserRawText) {
        try {
          res.write(`data: ${JSON.stringify({ text: "", thought: "Đang tải dữ liệu giá thực tế TradingView API & tính toán 6 cấp định lượng...\n", sources: [] })}\n\n`);
          const tickerKey = detectedPromptTickers
            .slice(0, 2)
            .map((t) => t.symbol)
            .join(',') || lastUserRawText.slice(0, 120);
          let lastSoftMarketFallback: string | null = null;
          const fetchMarketContextWithRetry = () =>
            retryTradingFetcherWithBackoff(
              async (attempt) => {
                const ctx = await fetchTradingMarketContext(lastUserRawText);
                const hasLiveQuote = /Giá realtime TradingView:/i.test(ctx);
                const failedUpstreamFeed = /Không lấy được API feed trực tiếp/i.test(ctx);
                if (failedUpstreamFeed && !hasLiveQuote) {
                  lastSoftMarketFallback = ctx;
                  if (attempt < 2) {
                    throw Object.assign(new Error('Không lấy được dữ liệu TradingView/OHLCV (retry with backoff)'), {
                      status: 429,
                    });
                  }
                }
                return ctx;
              },
              {
                maxAttempts: 3,
                baseDelayMs: 400,
                maxDelayMs: 3600,
                jitterRatio: 0.25,
                externalSignal: clientAbortController.signal,
              }
            ).catch((err) => {
              if (lastSoftMarketFallback) return lastSoftMarketFallback;
              throw err;
            });

          const tradingCtx = await Promise.race([
            detectedPromptTickers.length > 0
              ? fetchTradingCachedWithBackoff(
                  `ctx:${tickerKey}`,
                  fetchMarketContextWithRetry,
                  clientAbortController.signal
                )
              : fetchMarketContextWithRetry(),
            new Promise<string | null>((resolve) => setTimeout(() => resolve(lastSoftMarketFallback), 14000)),
          ]);
          if (tradingCtx) {
            systemInstruction += tradingCtx;
            hasLiveTradingContext = /Giá realtime TradingView:/i.test(tradingCtx);
          }
        } catch (tradingErr) {
          console.warn("Trading context fetch warning:", tradingErr);
        }
      }

      const effectiveNeedsSearch =
        hasLiveTradingContext && !explicitWebSearch && !isResearchMode && !isWebDiscoveryPrompt
          ? false
          : needsSearch;

      const isDeepSearch =
        lastUserRawText.length >= 4 &&
        (!hasLiveTradingContext || isResearchMode || Boolean(config?.enableDeepSearch)) &&
        (isResearchMode || Boolean(config?.enableDeepSearch) || (isDeepMode && effectiveNeedsSearch));

      const readyGeminiPreStageSlot = allSlots.find(
        (s) => s.provider === 'gemini' && !isSlotInCooldown(s.slotId)
      );

      // Stage 1 & 2 (Upgraded Deep Search): Skip immediately in 0ms if Gemini is in rate-limit cooldown so Groq answers fast
      if (isDeepSearch && readyGeminiPreStageSlot && !clientAbortController.signal.aborted) {
        try {
          const geminiSearchAi = getGenAIForKey(readyGeminiPreStageSlot.apiKey);
          res.write(`data: ${JSON.stringify({ text: "", thought: "Deep Search: Đang phân rã truy vấn và tìm kiếm song song nhiều nguồn Google Search...\n", sources: [] })}\n\n`);

          let subQueries: string[] = [];
          try {
            const decompRes = await generateContentWithFallback(
              geminiSearchAi,
              (m) => ({
                contents: `Phân rã câu hỏi sau thành 2 đến 3 truy vấn tìm kiếm Google Search ngắn gọn, súc tích, không trùng lặp để tra cứu thông tin thực tế đa chiều (ngày hiện tại: ${now.toLocaleDateString('en-US')}). Câu hỏi: "${lastUserRawText.slice(0, 600)}"`,
                config: {
                  ...(m.includes('gemini-3') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } } : {}),
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      queries: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: ['queries'],
                  },
                },
              }),
              {
                models: ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-2.5-flash-lite'],
                timeoutMs: 6500,
                deadlineMs: 9000,
                externalSignal: clientAbortController.signal,
                slot: readyGeminiPreStageSlot,
                fastFailOnRateLimit: true,
              }
            );
            const parsedQ = JSON.parse((decompRes.text || '{}').trim());
            if (Array.isArray(parsedQ?.queries)) {
              subQueries = parsedQ.queries
                .map((q: any) => String(q || '').trim())
                .filter((q: string) => q.length >= 3)
                .slice(0, 3);
            }
          } catch (decompErr: any) {
            if (shouldFastFailoverSlot(decompErr)) {
              markSlotCooldown(readyGeminiPreStageSlot, parseCooldownDurationMs(decompErr, decompErr?.headers));
            }
          }

          if (!isSlotInCooldown(readyGeminiPreStageSlot.slotId)) {
            if (subQueries.length === 0) {
              const cleanBase = lastUserRawText.slice(0, 180);
              subQueries = [cleanBase, `${cleanBase} latest data statistics ${now.getFullYear()}`];
            }

            const parallelSearches = await Promise.allSettled(
              subQueries.map((subQ) =>
                generateContentWithFallback(
                  geminiSearchAi,
                  (m) => ({
                    contents: `Tìm kiếm Google Search và tóm tắt súc tích các số liệu, sự kiện, nguồn đối chiếu chính xác cho truy vấn sau (không bịa đặt): "${subQ}"`,
                    config: {
                      ...(m.includes('gemini-3') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } } : {}),
                      tools: [{ googleSearch: {} }],
                    },
                  }),
                  {
                    models: ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-2.5-flash'],
                    timeoutMs: 7500,
                    deadlineMs: 11000,
                    externalSignal: clientAbortController.signal,
                    slot: readyGeminiPreStageSlot,
                    fastFailOnRateLimit: true,
                  }
                )
              )
            );

            const findings: string[] = [];
            const newlyFoundSources: { title: string; uri: string }[] = [];

            parallelSearches.forEach((settled, idx) => {
              if (settled.status !== 'fulfilled') return;
              const resp = settled.value;
              const snippet = String(resp.text || '').trim().slice(0, 1800);
              const chunks = resp.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
              const mappedSources = chunks
                .map((c: any) => (c?.web?.uri ? { title: c.web.title || 'Web Source', uri: c.web.uri } : null))
                .filter(Boolean);
              newlyFoundSources.push(...pushUniqueSources(mappedSources));
              if (snippet) {
                findings.push(`[Hướng tìm kiếm #${idx + 1}: "${subQueries[idx]}"]\n${snippet}`);
              }
            });

            if (findings.length > 0) {
              const sourceListNote = preCollectedSources
                .slice(0, 12)
                .map((s, idx) => `[${idx + 1}] ${s.title} — ${s.uri}`)
                .join('\n');
              systemInstruction += `\n\n[KẾT QUẢ DEEP SEARCH ĐA LUỒNG (${findings.length} luồng tìm kiếm, ${preCollectedSources.length} nguồn web)]:\n${findings.join('\n\n')}${sourceListNote ? `\n\nDanh sách nguồn đã xác thực:\n${sourceListNote}` : ''}\n\nYÊU CẦU TỔNG HỢP DEEP SEARCH: Đối chiếu chéo các số liệu từ các nguồn trên, loại bỏ thông tin nhiễu, trình bày có cấu trúc rõ ràng và trích dẫn nguồn cụ thể khi nêu số liệu.`;

              res.write(
                `data: ${JSON.stringify({
                  text: "",
                  thought: `Đã tổng hợp ${findings.length} luồng tìm kiếm (${preCollectedSources.length} nguồn web). Đang đối chiếu và viết phân tích chi tiết...\n`,
                  sources: newlyFoundSources,
                })}\n\n`
              );
            }
          }
        } catch (deepErr) {
          console.warn("Deep search pre-stage skipped:", deepErr);
        }
      }

      // Stage 2.5 (Website Discovery Safety & TLD Scan): Skip if Gemini is cooled down
      if (
        isWebDiscoveryPrompt &&
        readyGeminiPreStageSlot &&
        !isSlotInCooldown(readyGeminiPreStageSlot.slotId) &&
        !clientAbortController.signal.aborted
      ) {
        try {
          const geminiWebAi = getGenAIForKey(readyGeminiPreStageSlot.apiKey);
          res.write(`data: ${JSON.stringify({ text: "", thought: "Đang tìm website phù hợp và quét đuôi tên miền / độ an toàn từng link...\n", sources: [] })}\n\n`);

          if (preCollectedSources.length === 0) {
            const webFinderResp = await generateContentWithFallback(
              geminiWebAi,
              (m) => ({
                contents: `Tìm 4-5 website thực tế uy tín đáp ứng nhu cầu sau của người dùng (trả về URL đầy đủ): "${lastUserRawText.slice(0, 400)}"`,
                config: {
                  ...(m.includes('gemini-3') ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } } : {}),
                  tools: [{ googleSearch: {} }],
                },
              }),
              {
                models: ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-2.5-flash'],
                timeoutMs: 7000,
                deadlineMs: 10000,
                externalSignal: clientAbortController.signal,
                slot: readyGeminiPreStageSlot,
                fastFailOnRateLimit: true,
              }
            );
            const chunks = webFinderResp.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
            const mapped = chunks
              .map((c: any) => (c?.web?.uri ? { title: c.web.title || 'Website', uri: c.web.uri } : null))
              .filter(Boolean);
            const added = pushUniqueSources(mapped);
            const urlMatches = String(webFinderResp.text || '').match(/https?:\/\/[^\s)\]>"]+/gi) || [];
            if (urlMatches.length > 0) {
              const directAdded = pushUniqueSources(urlMatches.map((u) => ({ title: 'Website', uri: u })));
              added.push(...directAdded);
            }
            if (added.length > 0) {
              res.write(`data: ${JSON.stringify({ text: "", thought: "", sources: added })}\n\n`);
            }
          }

          const candidates = preCollectedSources.slice(0, 4);
          if (candidates.length > 0) {
            const scanResults = await Promise.allSettled(
              candidates.map((c) =>
                Promise.race([
                  scanWebsiteSafety(c.uri),
                  new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 3500)),
                ])
              )
            );
            const verifiedLines: string[] = [];
            scanResults.forEach((r, idx) => {
              if (r.status === 'fulfilled') {
                const rep = r.value;
                const hasWarn = rep.safeLevel !== 'safe' || rep.warnings.length > 0;
                verifiedLines.push(
                  hasWarn
                    ? `- ${rep.finalUrl} | Tiêu đề: ${rep.title} | Đuôi miền: ${rep.tld} | Trạng thái: ${rep.safeLevel} (${rep.score}/100) | Cảnh báo: ${rep.warnings.join('; ') || 'Cần lưu ý'}`
                    : `- ${rep.finalUrl} | Tiêu đề: ${rep.title} | Đuôi miền: ${rep.tld} | Sạch (không có cảnh báo)`
                );
              } else {
                verifiedLines.push(`- ${candidates[idx].uri}`);
              }
            });
            systemInstruction += `\n\n[DANH SÁCH WEBSITE ĐÃ KIỂM TRA]:\n${verifiedLines.join('\n')}\n\nHƯỚNG DẪN TRÌNH BÀY LINK: Hiển thị danh sách website gọn gàng bằng Markdown link chuẩn [Tên website](https://...) kèm mô tả ngắn. Với các link sạch không có cảnh báo, KHÔNG in các dòng cảnh báo/điểm quét rườm rà; chỉ ghi lưu ý ngắn gọn nếu link có cảnh báo thực tế (hoặc để người dùng xem chi tiết khi mở hộp mô phỏng). Hỗ trợ đầy đủ link YouTube nếu người dùng tìm video.`;
          }
        } catch (webScanErr) {
          console.warn("Web discovery safety pre-scan skipped:", webScanErr);
        }
      }

      const { activeSlots: orderedSlots } = selectFastOrderedSlots(allSlots, Date.now(), {
        allowGroq: !hasAudioOrVideo,
      });
      if (orderedSlots.length === 0) {
        throw new Error("Không có API Key phù hợp cho định dạng tệp này. Vui lòng thiết lập GEMINI_API_KEY.");
      }

      const perModelTimeoutMs = hasAudioOrVideo ? 80000 : approxContentsChars > 18000 ? 45000 : 65000;
      const streamOverallDeadline = Date.now() + (hasAudioOrVideo ? 120000 : 150000);
      const initialModel = isFastMode ? 'gemini-3.1-flash-lite' : resolveModelForTask(model);
      const hasGroqBackup = orderedSlots.some((s) => s.provider === 'groq');

      let primaryError: any = null;
      let lastError: any = null;
      let completedStream = false;
      let sentModelStreamChunk = false;
      let sentVisibleText = false;
      let disableSearchForRequest = false;

      for (const slot of orderedSlots) {
        if (completedStream || clientAbortController.signal.aborted || sentVisibleText) break;
        const slotRemainingMs = streamOverallDeadline - Date.now();
        if (slotRemainingMs < 3000) break;

        if (slot.provider === 'gemini') {
          const ai = getGenAIForKey(slot.apiKey);
          const mediaPrep = await prepareContentsForGeminiMedia(ai, compactedContents);
          const preparedContents = mediaPrep.contents;
          cleanupUploadedMedia = mediaPrep.cleanup;

          const runGeminiStreamWithModel = async (
            targetModel: string,
            disableSearchTool = false,
            disableThinking = false,
            budgetMs = perModelTimeoutMs,
            preferLightThinking = false
          ) => {
            const signal = buildCombinedAbortSignal(
              Math.max(5000, Math.min(perModelTimeoutMs, budgetMs)),
              clientAbortController.signal
            );
            const reqConfig: any = {
              systemInstruction,
              abortSignal: signal,
            };

            if (effectiveNeedsSearch && !disableSearchTool) {
              reqConfig.tools = [{ googleSearch: {} }];
            }

            const isLegacyFlashLite = targetModel.includes('2.5-flash-lite');
            const isFastNarratorMode = Boolean(config?.fastNarratorMode);
            const supportsThinkingLevel =
              !disableThinking &&
              (targetModel.includes('gemini-4') || targetModel.includes('gemini-3'));
            const supportsThinkingBudget25 =
              !disableThinking &&
              targetModel.includes('gemini-2.5');

            if (supportsThinkingLevel) {
              if (isFastMode || isLegacyFlashLite) {
                if (targetModel.includes('gemini-3')) {
                  reqConfig.thinkingConfig = { thinkingLevel: ThinkingLevel.MINIMAL };
                }
              } else {
                let level = ThinkingLevel.LOW;
                if (!isFastNarratorMode && !preferLightThinking && (isDeepMode || isResearchMode || isTradingMode || isDeepSearch)) {
                  level = approxContentsChars > 24000 ? ThinkingLevel.LOW : ThinkingLevel.MEDIUM;
                }
                reqConfig.thinkingConfig = { thinkingLevel: level, includeThoughts: true };
              }
            } else if (supportsThinkingBudget25) {
              if (isFastMode || isLegacyFlashLite) {
                reqConfig.thinkingConfig = { thinkingBudget: 0 };
              } else {
                reqConfig.thinkingConfig = {
                  thinkingBudget:
                    isFastNarratorMode || preferLightThinking
                      ? 512
                      : (isDeepMode || isResearchMode || isTradingMode)
                      ? 1024
                      : 512,
                  includeThoughts: true,
                };
              }
            }

            return await ai.models.generateContentStream({
              model: targetModel,
              contents: preparedContents,
              config: reqConfig,
            });
          };

          // Fast path when Groq backup is configured: try primary Gemini model (+1 lite on 404/transient), fail over IMMEDIATELY on 429
          const candidateModels = hasGroqBackup
            ? Array.from(new Set([initialModel, 'gemini-2.5-flash']))
            : Array.from(new Set([initialModel, ...VALID_ACTIVE_FALLBACK_MODELS]));

          let switchSlotFast = false;
          for (let i = 0; i < candidateModels.length; i++) {
            const remainingMs = streamOverallDeadline - Date.now();
            if (remainingMs < 3500 || switchSlotFast) break;
            const m = candidateModels[i];

            try {
              const consumeStream = async (streamResult: any) => {
                for await (const chunk of streamResult) {
                  if (clientAbortController.signal.aborted) break;
                  const parts = chunk.candidates?.[0]?.content?.parts || [];
                  let text = "";
                  let thought = "";

                  for (const p of parts as any[]) {
                    if (p.thought && p.text) {
                      thought += p.text;
                    } else if (p.text) {
                      text += p.text;
                    }
                  }

                  if (!text && !thought && chunk.text) {
                    text = chunk.text;
                  }

                  let sources: any[] = [];
                  const groundingChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks;
                  if (groundingChunks) {
                    const rawMapped = groundingChunks
                      .map((c: any) => (c.web ? { title: c.web.title, uri: c.web.uri } : null))
                      .filter(Boolean);
                    sources = pushUniqueSources(rawMapped);
                  }

                  if (text || thought || sources.length > 0) {
                    sentModelStreamChunk = true;
                    if (text) sentVisibleText = true;
                    res.write(`data: ${JSON.stringify({ text, thought, sources })}\n\n`);
                  }
                }
              };

              try {
                const streamResult = await runGeminiStreamWithModel(
                  m,
                  disableSearchForRequest,
                  false,
                  remainingMs - 500,
                  i >= 1 && approxContentsChars > 18000
                );
                await consumeStream(streamResult);
              } catch (toolErr: any) {
                const errStatus = Number(toolErr?.status || toolErr?.code || 0);
                const errMsg = String(toolErr?.message || '').toLowerCase();
                const isConfig400 = !sentModelStreamChunk && errStatus === 400 && !isApiKeyOrPermissionError(toolErr);
                const isSearchQuotaFallback =
                  !sentModelStreamChunk &&
                  Boolean(effectiveNeedsSearch) &&
                  !disableSearchForRequest &&
                  isQuotaOrRateLimitError(toolErr) &&
                  !hasGroqBackup &&
                  !isApiKeyOrPermissionError(toolErr);

                if (isConfig400 || isSearchQuotaFallback) {
                  if (Boolean(effectiveNeedsSearch)) {
                    disableSearchForRequest = true;
                  }
                  const retryNoThinking =
                    isConfig400 && (/thinking|thought/i.test(errMsg) || !/tool|search|grounding/i.test(errMsg));
                  const fallbackStream = await runGeminiStreamWithModel(
                    m,
                    Boolean(effectiveNeedsSearch) || disableSearchForRequest,
                    retryNoThinking,
                    Math.max(5000, streamOverallDeadline - Date.now() - 500),
                    !isSearchQuotaFallback
                  );
                  await consumeStream(fallbackStream);
                } else {
                  throw toolErr;
                }
              }

              completedStream = true;
              break;
            } catch (err: any) {
              if (!primaryError) primaryError = err;
              lastError = err;
              console.warn(`[AI Stream Fallback] slot=${slot.label} model=${m} status=${err?.status || err?.code || 'ERR'}:`, String(err?.message || err).slice(0, 240));
              if (clientAbortController.signal.aborted || sentVisibleText) {
                throw err;
              }
              if (shouldFastFailoverSlot(err)) {
                markSlotCooldown(
                  slot,
                  parseCooldownDurationMs(err, err?.headers),
                  isRateLimitOrQuotaFailure(err) ? 'rate_limit' : 'auth_error',
                  Number(err?.status || err?.code || 429)
                );
                switchSlotFast = true;
                break; // Fast switch straight to Groq 1 -> Groq 2!
              }
              if (!isRetryableOrFallbackError(err)) {
                throw err;
              }
            }
          }
        } else {
          // Groq slot (groq-1 -> groq-2 -> groq-3) with Qwen 3.8 27B
          const groqMessages = convertGeminiContentsToGroqMessages(compactedContents, systemInstruction, {
            supportsVision: true,
            maxImages: 3,
          });
          const groqModels = getGroqModelCandidates();
          const reasoningEffort: 'low' | 'medium' =
            !isFastMode && !config?.fastNarratorMode && (isDeepMode || isResearchMode || isTradingMode || isDeepSearch)
              ? 'medium'
              : 'low';

          for (const groqModel of groqModels) {
            const budgetNow = streamOverallDeadline - Date.now();
            if (budgetNow < 3000 || clientAbortController.signal.aborted) break;
            const groqSignal = buildCombinedAbortSignal(
              Math.min(perModelTimeoutMs, budgetNow - 500),
              clientAbortController.signal
            );
            try {
              const groqStream = streamGroqChatCompletion({
                apiKey: slot.apiKey,
                model: groqModel,
                messages: groqMessages,
                signal: groqSignal,
                reasoningEffort,
              });
              for await (const chunk of groqStream) {
                if (clientAbortController.signal.aborted) break;
                if (chunk.text || chunk.thought) {
                  sentModelStreamChunk = true;
                  if (chunk.text) sentVisibleText = true;
                  res.write(`data: ${JSON.stringify({ text: chunk.text, thought: chunk.thought, sources: [] })}\n\n`);
                }
              }
              completedStream = true;
              break;
            } catch (err: any) {
              if (!primaryError) primaryError = err;
              lastError = err;
              console.warn(`[Groq Stream Failover] slot=${slot.label} model=${groqModel} status=${err?.status || err?.code || 'ERR'}:`, String(err?.message || err).slice(0, 240));
              if (clientAbortController.signal.aborted || sentVisibleText) {
                throw err;
              }
              if (shouldFastFailoverSlot(err)) {
                markSlotCooldown(
                  slot,
                  parseCooldownDurationMs(err, err?.headers),
                  isRateLimitOrQuotaFailure(err) ? 'rate_limit' : 'auth_error',
                  Number(err?.status || err?.code || 429)
                );
                break; // Fast switch immediately to next Groq key!
              }
              if (isGroqModelNotFoundError(err)) {
                continue;
              }
              if (!isRetryableOrFallbackError(err)) {
                throw err;
              }
              break;
            }
          }
        }
      }

      if (!completedStream && !clientAbortController.signal.aborted) {
        throw lastError || primaryError || new Error("Không thể kết nối tới mô hình AI nào.");
      }

      if (!res.writableEnded) {
        res.write('data: [DONE]\n\n');
        res.end();
      }
    } catch (error: any) {
      if (!clientAbortController.signal.aborted && !res.writableEnded) {
        console.error("Server API Chat Stream Error:", error);
        const errData = { error: formatReadableApiError(error) };
        res.write(`data: ${JSON.stringify(errData)}\n\n`);
        res.end();
      }
    } finally {
      if (cleanupUploadedMedia) {
        await cleanupUploadedMedia();
      }
      clearInterval(keepAliveTimer);
      req.off('aborted', onReqAborted);
      res.off('close', onResClose);
    }
  });

  app.post("/api/v2/kernel/cognitive-tensor", async (req, res) => {
    const { contents, config, model, language, webSearch, mode } = req.body || {};

    if (!Array.isArray(contents) || contents.length === 0) {
      return res.status(400).json({ error: "Dữ liệu hội thoại gửi lên không hợp lệ." });
    }

    try {
      const now = new Date();
      const targetLang = language || 'Vietnamese';
      const isVietnameseUi = /việt|vietnam/i.test(targetLang);
      const strictLangLock = isEnglishLanguageHint(targetLang)
        ? `\n[STRICT ENGLISH MODE]: Generate a clear internal thinking/reasoning process AND write your ENTIRE final response strictly in natural English unless translating a specific quote.`
        : isJapaneseLanguageHint(targetLang)
        ? `\n[STRICT JAPANESE MODE]: Generate a clear internal thinking/reasoning process AND write your ENTIRE final response strictly in natural Japanese.`
        : !isVietnameseUi
        ? `\n[STRICT MULTILINGUAL MODE - ${String(targetLang).toUpperCase()}]: Generate a clear internal thinking/reasoning process AND write your ENTIRE final response strictly in ${targetLang}.`
        : '';
      const serverTimeNote = `\n[THỜI GIAN HỆ THỐNG (CHỈ DÙNG KHI ĐƯỢC HỎI)]: ${now.toLocaleDateString('en-US')} (${now.toLocaleDateString('vi-VN')}), ${now.toLocaleTimeString('vi-VN', { hour12: false })} (ISO: ${now.toISOString()}). TUYỆT ĐỐI KHÔNG tự ý nhắc giờ giấc hay chào theo giờ khi người dùng không hỏi về ngày/giờ; cứ chào tự nhiên bình thường.\n[NGÔN NGỮ SUY LUẬN & TRẢ LỜI]: Khi suy nghĩ (thinking) và khi trả lời, BẮT BUỘC sử dụng ngôn ngữ: ${targetLang}.${strictLangLock}\n[QUY TẮC EMOJI]: Trong trò chuyện tự nhiên, có thể điểm xuyết 1–2 text emoticon đơn giản như =)), :)), :D, =D, :) (hoặc :((, =(( khi đồng cảm) cho gần gũi nhưng dùng ÍT, không lạm dụng và không chèn vào code/toán/JSON/bệnh án. TUYỆT ĐỐI KHÔNG dùng XD, kaomoji (:3, >_<, UwU) và các emoji ngôi sao/lấp lánh của Gemini (✨, 🌟, ⭐, 🌠, 💫, ✦, ✧, ★, ☆).\n[BẢO MẬT CHỦ SỞ HỮU]: Chủ sở hữu chỉ được gọi là TMkingreal hoặc king, và CHỈ nhắc đến khi người dùng trực tiếp hỏi. Tuyệt đối KHÔNG tiết lộ tên thật, tuổi, năm sinh, ngày sinh, nơi ở, trường học, email hay mạng xã hội cá nhân.`;
      const systemInstruction = ((config?.systemInstruction || '').trim() + serverTimeNote).trim();

      const explicitWebSearch = Boolean(
        webSearch ||
        config?.enableSearch ||
        config?.enableDeepSearch ||
        mode === 'Research' ||
        mode === 'research' ||
        mode === 'Trading' ||
        mode === 'trading' ||
        (Array.isArray(config?.tools) && config.tools.length > 0)
      );

      const initialModel = resolveModelForTask(model);
      const candidates = Array.from(new Set([initialModel, ...VALID_ACTIVE_FALLBACK_MODELS]));
      const mediaProfile = detectUnsupportedGroqMedia(contents);
      const reqTimeoutMs = mediaProfile.hasNonImageBinary ? 40000 : 24000;
      const reqDeadlineMs = mediaProfile.hasNonImageBinary ? 55000 : 48000;

      const buildSingleShotThinkingConfig = (targetModel: string) => {
        if (targetModel.includes('2.5-flash-lite')) return {};
        if (targetModel.includes('gemini-4') || targetModel.includes('gemini-3')) {
          return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW, includeThoughts: true } };
        }
        if (targetModel.includes('gemini-2.5')) {
          return { thinkingConfig: { thinkingBudget: 1024, includeThoughts: true } };
        }
        return {};
      };

      const result = await generateSingleShotWithFailover({
        rawContents: contents,
        systemInstruction,
        geminiModels: candidates,
        geminiBuildConfig: (targetModel) => ({
          ...(explicitWebSearch ? { tools: [{ googleSearch: {} }] } : {}),
          ...buildSingleShotThinkingConfig(targetModel),
        }),
        reasoningEffort: mode === 'Fast' || mode === 'fast' ? 'low' : 'medium',
        timeoutMs: reqTimeoutMs,
        deadlineMs: reqDeadlineMs,
      });

      res.json({ text: result.text, thought: result.thought, sources: result.sources });
    } catch (error: any) {
      console.error("Server API Single Chat Error:", error);
      const errMsg = String(error?.message || '').toLowerCase();
      const rawCode = Number(error?.status || error?.code || 0);
      const status =
        rawCode === 429 || /quota|resource_exhausted|rate_limit|rate limit|429/.test(errMsg)
          ? 429
          : isTransientHighDemandError(error)
          ? 503
          : rawCode >= 400 && rawCode < 500
          ? rawCode
          : 500;
      res.status(status).json({ error: formatReadableApiError(error) });
    }
  });

  app.post("/api/v2/kernel/translate-update-log", async (req, res) => {
    const rawItems = req.body?.items;
    const targetLanguage = String(req.body?.targetLanguage || '').trim().slice(0, 60);
    const sourceHeader = String(req.body?.header || 'Update Log').trim().slice(0, 100) || 'Update Log';
    const sourceCloseLabel = String(req.body?.closeLabel || 'Close').trim().slice(0, 60) || 'Close';

    if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
      return res.status(400).json({ error: "Danh sách nội dung cần dịch không hợp lệ." });
    }
    if (!targetLanguage) {
      return res.status(400).json({ error: "Thiếu ngôn ngữ đích để dịch." });
    }

    const cleanItems = rawItems
      .map((item: any) => String(item ?? '').trim().slice(0, 300))
      .filter((item: string) => item.length > 0);

    if (cleanItems.length === 0) {
      return res.status(400).json({ error: "Không có nội dung hợp lệ để dịch." });
    }

    if (/^english$/i.test(targetLanguage)) {
      return res.json({
        header: sourceHeader,
        closeLabel: sourceCloseLabel,
        items: cleanItems,
        language: 'English',
      });
    }

    try {
      const sysPrompt =
        `You are a concise, natural software UI translator. Translate the provided JSON fields (header, closeLabel, and every entry in items) from English into ${targetLanguage}. Keep technical terms and brand names (such as MCP, AI, 2D, 3D, SVG, TheMaster, demo) natural and recognizable. Preserve the exact array length (${cleanItems.length}) and order for items, using short lowercase/sentence-case changelog phrasing appropriate for ${targetLanguage}. Return JSON { "header": string, "closeLabel": string, "items": string[] }.`;
      const result = await generateSingleShotWithFailover({
        rawContents: JSON.stringify({
          header: sourceHeader,
          closeLabel: sourceCloseLabel,
          items: cleanItems,
        }),
        systemInstruction: sysPrompt,
        geminiModels: VALID_ACTIVE_FALLBACK_MODELS,
        geminiBuildConfig: (model) => ({
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              header: { type: Type.STRING },
              closeLabel: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['header', 'closeLabel', 'items'],
          },
          ...((model.startsWith('gemini-3') || model.startsWith('gemini-4'))
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        }),
        responseJsonObject: true,
        reasoningEffort: 'low',
        timeoutMs: 10000,
        deadlineMs: 18000,
      });

      const rawJson = String(result?.text || '').trim();
      const parsed = JSON.parse(rawJson);
      if (!Array.isArray(parsed?.items) || parsed.items.length === 0) {
        throw new Error('Phản hồi dịch từ AI không đúng định dạng danh sách.');
      }

      const translatedItems = cleanItems.map((orig, idx) => {
        const candidate = String(parsed.items[idx] ?? '').trim();
        return candidate || orig;
      });

      res.json({
        header: String(parsed?.header || sourceHeader).trim() || sourceHeader,
        closeLabel: String(parsed?.closeLabel || sourceCloseLabel).trim() || sourceCloseLabel,
        items: translatedItems,
        language: targetLanguage,
      });
    } catch (error: any) {
      console.error("Update Log Translation API Error:", error);
      const errMsg = String(error?.message || '').toLowerCase();
      const rawCode = Number(error?.status || error?.code || 0);
      const status =
        rawCode === 429 || /quota|resource_exhausted|429/.test(errMsg)
          ? 429
          : isTransientHighDemandError(error)
          ? 503
          : rawCode >= 400 && rawCode < 500
          ? rawCode
          : 500;
      res.status(status).json({ error: formatReadableApiError(error) });
    }
  });

  app.post("/api/v2/kernel/detect-text-language", async (req, res) => {
    const rawText = String(req.body?.text ?? '').trim();
    const fileName = String(req.body?.fileName || '').trim().slice(0, 180);
    const uiLanguage = String(req.body?.uiLanguage || 'Vietnamese').trim().slice(0, 60) || 'Vietnamese';

    if (!rawText) {
      return res.status(400).json({ error: "Nội dung tệp văn bản trống, không thể nhận diện ngôn ngữ." });
    }

    const sampleText = rawText.slice(0, 4000);

    try {
      const sysPrompt =
        `You are a fast, accurate language identification engine. Analyze the provided text file sample (and filename hint if relevant) and identify its primary language. Localize "languageName" cleanly in ${uiLanguage} (for example, in Vietnamese: "Tiếng Việt", "Tiếng Anh", "Tiếng Nhật", "Tiếng Trung", "Python (Tiếng Anh)", "JSON / Dữ liệu cấu hình"; in English: "Vietnamese", "English", "Japanese", "Python (English)"). Provide a short ISO/tech tag in "languageCode" (e.g. "vi", "en", "ja", "zh", "fr", "py", "ts", "json"), a brief script/kind in "scriptOrKind" (e.g. "natural_text", "source_code", "structured_data", "mixed"), and "confidence" as "high", "medium", or "low". Return a valid JSON object.`;
      const result = await generateSingleShotWithFailover({
        rawContents: JSON.stringify({
          fileName: fileName || 'document.txt',
          sample: sampleText,
        }),
        systemInstruction: sysPrompt,
        geminiModels: VALID_ACTIVE_FALLBACK_MODELS,
        geminiBuildConfig: (model) => ({
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              languageName: { type: Type.STRING },
              languageCode: { type: Type.STRING },
              scriptOrKind: { type: Type.STRING },
              confidence: { type: Type.STRING },
            },
            required: ['languageName', 'languageCode', 'scriptOrKind', 'confidence'],
          },
          ...((model.startsWith('gemini-3') || model.startsWith('gemini-4'))
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
            : {}),
        }),
        responseJsonObject: true,
        reasoningEffort: 'low',
        timeoutMs: 9000,
        deadlineMs: 16000,
      });

      const parsed = JSON.parse(String(result?.text || '{}').trim());
      const languageName = String(parsed?.languageName || '').trim();
      const languageCode = String(parsed?.languageCode || '').trim().toLowerCase().slice(0, 16);
      if (!languageName) {
        throw new Error('Không nhận được kết quả nhận diện ngôn ngữ hợp lệ từ AI.');
      }

      res.json({
        languageName,
        languageCode: languageCode || 'unknown',
        scriptOrKind: String(parsed?.scriptOrKind || 'natural_text').trim(),
        confidence: String(parsed?.confidence || 'medium').trim().toLowerCase(),
      });
    } catch (error: any) {
      console.error("Detect Text Language API Error:", error);
      const errMsg = String(error?.message || '').toLowerCase();
      const rawCode = Number(error?.status || error?.code || 0);
      const status =
        rawCode === 429 || /quota|resource_exhausted|429/.test(errMsg)
          ? 429
          : isTransientHighDemandError(error)
          ? 503
          : rawCode >= 400 && rawCode < 500
          ? rawCode
          : 500;
      res.status(status).json({ error: formatReadableApiError(error) });
    }
  });

  app.get("/api/chess/profile", async (_req, res) => {
    try {
      const username = "tm_kingreal";
      const headers = {
        'User-Agent': 'TheMasterWorkspace/1.0 (player: tm_kingreal)'
      };

      const profileRes = await fetch(`https://api.chess.com/pub/player/${username}`, { headers });
      if (!profileRes.ok) {
        throw new Error(`Profile fetch failed with status: ${profileRes.status}`);
      }
      const profileData: any = await profileRes.json();

      let statsData = {};
      try {
        const statsRes = await fetch(`https://api.chess.com/pub/player/${username}/stats`, { headers });
        if (statsRes.ok) statsData = await statsRes.json();
      } catch (e) {
        console.error("Stats fetch error:", e);
      }

      let clubsData = { clubs: [] };
      try {
        const clubsRes = await fetch(`https://api.chess.com/pub/player/${username}/clubs`, { headers });
        if (clubsRes.ok) clubsData = await clubsRes.json();
      } catch (e) {
        console.error("Clubs fetch error:", e);
      }

      const sanitizedProfile = {
        ...profileData,
        name: 'TMkingreal',
        username: 'tm_kingreal',
        location: undefined
      };

      res.json({
        profile: sanitizedProfile,
        stats: statsData,
        clubs: clubsData.clubs || []
      });
    } catch (error: any) {
      console.error("Chess.com API Error:", error);
      res.status(500).json({ error: error.message || "Lỗi kết nối với máy chủ Chess.com hoặc người chơi không tồn tại." });
    }
  });

  const MUSIC_WEB_ORIGIN = 'https://test1-gamma-navy-38.vercel.app';

  const fetchNcMusicSearch = async (query: string) => {
    const cleanQ = query.trim();
    if (!cleanQ) return [];

    const [ncSettled, ytStatsSettled] = await Promise.allSettled([
      fetch(`${MUSIC_WEB_ORIGIN}/api/search?q=${encodeURIComponent(cleanQ)}`, {
        headers: { 'User-Agent': 'TheMasterMCPMusic/1.0' },
        signal: AbortSignal.timeout(6500),
      }).then(async (resp) => {
        if (!resp.ok) {
          throw new Error(`NCmusicplayer search failed (${resp.status})`);
        }
        return resp.json();
      }),
      fetchYouTubeViewStats(cleanQ),
    ]);

    const ytStats = ytStatsSettled.status === 'fulfilled' ? ytStatsSettled.value : new Map();
    const raw = ncSettled.status === 'fulfilled' && Array.isArray(ncSettled.value) ? ncSettled.value : null;

    if (!raw || raw.length === 0) {
      if (ytStats.size > 0) {
        const fallbackTracks = Array.from(ytStats.entries()).map(([vid, stat]) => ({
          id: vid,
          title: stat.title || cleanQ,
          thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          channelTitle: stat.channelTitle || 'YouTube',
          sourceUrl: `https://www.youtube.com/watch?v=${vid}`,
          viewCount: stat.viewCount > 0 ? stat.viewCount : undefined,
        }));
        return sortMusicTracksByPopularity(fallbackTracks).slice(0, 12);
      }
      if (ncSettled.status === 'rejected') {
        throw ncSettled.reason;
      }
      return [];
    }

    const mapped = raw
      .filter((item: any) => item && typeof item.id === 'string' && item.id.trim() && item.title)
      .slice(0, 15)
      .map((item: any) => {
        const vid = String(item.id);
        const stat = ytStats.get(vid);
        return {
          id: vid,
          title: String(item.title),
          thumbnail: String(item.thumbnail || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`),
          channelTitle: String(item.channelTitle || stat?.channelTitle || 'NCmusicplayer'),
          sourceUrl: MUSIC_WEB_ORIGIN,
          viewCount: stat?.viewCount && stat.viewCount > 0 ? stat.viewCount : undefined,
        };
      });

    const existingIds = new Set(mapped.map((t) => t.id));
    const qTokens = cleanQ.toLowerCase().split(/\s+/).filter((w) => w.length >= 2);
    for (const [vid, stat] of ytStats.entries()) {
      if (existingIds.has(vid)) continue;
      if (mapped.length > 0 && stat.viewCount < ONE_BILLION_VIEWS) continue;
      const titleLower = (stat.title || '').toLowerCase();
      if (qTokens.length === 0 || qTokens.some((tok) => titleLower.includes(tok))) {
        existingIds.add(vid);
        mapped.push({
          id: vid,
          title: stat.title || cleanQ,
          thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
          channelTitle: stat.channelTitle || 'YouTube',
          sourceUrl: `https://www.youtube.com/watch?v=${vid}`,
          viewCount: stat.viewCount > 0 ? stat.viewCount : undefined,
        });
      }
    }

    return sortMusicTracksByPopularity(mapped).slice(0, 12);
  };

  const fetchNcMusicSuggestions = async (query: string) => {
    const cleanQ = query.trim();
    if (!cleanQ) return [];
    try {
      const resp = await fetch(`${MUSIC_WEB_ORIGIN}/api/suggestions?q=${encodeURIComponent(cleanQ)}`, {
        headers: { 'User-Agent': 'TheMasterMCPMusic/1.0' },
        signal: AbortSignal.timeout(4500),
      });
      if (!resp.ok) return [];
      const data = await resp.json();
      return Array.isArray(data) ? data.map((s: any) => String(s)).slice(0, 8) : [];
    } catch {
      return [];
    }
  };

  // Live MCP Debugging Endpoints & Telemetry Middleware
  app.get("/api/mcp/debug/events", (_req, res) => {
    res.json({ events: getMcpDebugEvents() });
  });

  app.post("/api/mcp/debug/clear", (_req, res) => {
    clearMcpDebugEvents();
    res.json({ ok: true });
  });

  app.get("/api/mcp/debug/stream", (req, res) => {
    const detach = attachMcpDebugSseClient(res);
    req.on("close", detach);
  });

  app.use("/api/mcp", (req, res, next) => {
    if (req.method === "OPTIONS" || req.path.startsWith("/debug")) {
      return next();
    }

    const endpoint = `/api/mcp${req.path === "/" ? "" : req.path}`;
    const isJsonRpc = endpoint === "/api/mcp/music" || endpoint === "/api/mcp/hub";
    const bodyObj = req.body && typeof req.body === "object" ? req.body : {};

    let toolName = endpoint.replace(/^\/api\/mcp\/?/, "") || "mcp";
    let paramsPayload: unknown = {};

    if (isJsonRpc) {
      const rpcMethod = String(bodyObj.method || "rpc");
      toolName =
        rpcMethod === "tools/call" && bodyObj.params?.name
          ? String(bodyObj.params.name)
          : rpcMethod;
      paramsPayload =
        rpcMethod === "tools/call"
          ? bodyObj.params?.arguments ?? {}
          : bodyObj.params ?? {};
    } else {
      const hasQuery = req.query && Object.keys(req.query).length > 0;
      const hasBody = bodyObj && Object.keys(bodyObj).length > 0;
      paramsPayload = hasQuery && hasBody
        ? { query: req.query, body: bodyObj }
        : hasBody
        ? bodyObj
        : hasQuery
        ? req.query
        : {};
    }

    const debugId = startMcpDebugCall({
      source: isJsonRpc ? "mcp_jsonrpc" : "mcp_rest",
      endpoint,
      method: req.method,
      toolName,
      params: paramsPayload,
    });

    let settled = false;
    const origJson = res.json.bind(res);
    const origSend = res.send.bind(res);

    const finalize = (payload: unknown) => {
      if (settled) return;
      settled = true;
      finishMcpDebugCall(debugId, {
        httpStatus: res.statusCode || 200,
        rawResponse: payload,
      });
    };

    res.json = ((body: any) => {
      finalize(body);
      return origJson(body);
    }) as any;

    res.send = ((body: any) => {
      if (!settled) {
        let parsed = body;
        if (typeof body === "string") {
          try {
            parsed = JSON.parse(body);
          } catch {
            // Keep string payload if not JSON
          }
        }
        finalize(parsed);
      }
      return origSend(body);
    }) as any;

    res.on("finish", () => {
      if (!settled) {
        finalize(undefined);
      }
    });

    res.on("close", () => {
      if (!settled && !res.writableEnded) {
        settled = true;
        finishMcpDebugCall(debugId, {
          httpStatus: res.statusCode || 499,
          error: "Client closed connection before response completed",
        });
      }
    });

    next();
  });

  app.get("/api/mcp/music/search", async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) {
      return res.status(400).json({ error: "Thiếu từ khóa tìm bài hát (q)." });
    }
    try {
      const tracks = await fetchNcMusicSearch(q);
      res.json({ tracks, source: MUSIC_WEB_ORIGIN });
    } catch (error: any) {
      res.status(502).json({ error: error?.message || "Không thể tìm nhạc từ NCmusicplayer." });
    }
  });

  app.post("/api/mcp/music", async (req, res) => {
    const { id = null, method, params = {} } = req.body || {};

    if (method === 'initialize') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'ncmusicplayer-mcp', version: '1.0.0' },
          capabilities: { tools: {} },
        },
      });
    }

    if (method === 'tools/list') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          tools: [
            {
              name: 'music_search',
              description: `Tìm kiếm bài hát từ website phát nhạc ${MUSIC_WEB_ORIGIN} kèm kiểm tra trùng tên tác giả/ban nhạc`,
              inputSchema: {
                type: 'object',
                properties: {
                  query: { type: 'string', description: 'Tên bài hát hoặc nghệ sĩ' },
                },
                required: ['query'],
              },
            },
            {
              name: 'music_suggestions',
              description: `Gợi ý từ khóa tìm nhạc từ ${MUSIC_WEB_ORIGIN}`,
              inputSchema: {
                type: 'object',
                properties: {
                  query: { type: 'string' },
                },
                required: ['query'],
              },
            },
            {
              name: 'music_resolve_url',
              description: 'Giải mã link video hoặc danh sách phát (playlist) YouTube để phát nhạc nền',
              inputSchema: {
                type: 'object',
                properties: {
                  url: { type: 'string', description: 'URL YouTube video hoặc playlist' },
                },
                required: ['url'],
              },
            },
            {
              name: 'music_player_control',
              description: `Điều khiển trình phát nhạc nền kết nối với ${MUSIC_WEB_ORIGIN} hoặc link YouTube (play, pause, resume, next, prev, stop, loop)`,
              inputSchema: {
                type: 'object',
                properties: {
                  action: { type: 'string', enum: ['play', 'pause', 'resume', 'next', 'prev', 'stop', 'loop'] },
                  query: { type: 'string', description: 'Từ khóa bài hát hoặc link YouTube khi action=play' },
                  url: { type: 'string', description: 'Link video hoặc playlist YouTube' },
                  mode: { type: 'string', enum: ['off', 'one', 'all'], description: 'Chế độ loop khi action=loop' },
                },
                required: ['action'],
              },
            },
            {
              name: 'music_lyrics',
              description: 'Tra cứu lời bài hát chính xác từ Google Search và dịch sang ngôn ngữ mục tiêu',
              inputSchema: {
                type: 'object',
                properties: {
                  title: { type: 'string', description: 'Tên bài hát' },
                  artist: { type: 'string', description: 'Tên ca sĩ / ban nhạc' },
                  targetLang: { type: 'string', description: 'Ngôn ngữ đích để dịch (ví dụ Vietnamese)' },
                },
                required: ['title'],
              },
            },
          ],
        },
      });
    }

    if (method === 'tools/call') {
      const toolName = String(params?.name || '');
      const args = (params?.arguments && typeof params.arguments === 'object') ? params.arguments : {};

      try {
        if (toolName === 'music_search') {
          const query = String(args.query || '').trim();
          const tracks = await fetchNcMusicSearch(query);
          const disambiguation = analyzeMusicDisambiguation(query, tracks);
          const structured = { query, tracks, disambiguation };
          return res.json({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(structured) }],
              structuredContent: structured,
            },
          });
        }

        if (toolName === 'music_suggestions') {
          const query = String(args.query || '').trim();
          const suggestions = await fetchNcMusicSuggestions(query);
          const structured = { query, suggestions };
          return res.json({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(structured) }],
              structuredContent: structured,
            },
          });
        }

        if (toolName === 'music_resolve_url') {
          const rawUrl = String(args.url || args.query || '').trim();
          const resolved = await resolveMusicUrl(rawUrl);
          const structured = { url: rawUrl, playlistId: resolved.playlistId, tracks: resolved.tracks };
          return res.json({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(structured) }],
              structuredContent: structured,
            },
          });
        }

        if (toolName === 'music_player_control') {
          const action = String(args.action || 'play').toLowerCase();
          const query = typeof args.query === 'string' ? args.query.trim() : '';
          const rawUrl = typeof args.url === 'string' ? args.url.trim() : '';
          const candidateUrl = rawUrl || (/^https?:\/\/\S+/i.test(query) ? query : '');

          if (action === 'play' && candidateUrl) {
            const resolved = await resolveMusicUrl(candidateUrl);
            const structured = {
              action,
              query: candidateUrl,
              url: candidateUrl,
              playlistId: resolved.playlistId,
              tracks: resolved.tracks,
            };
            return res.json({
              jsonrpc: '2.0',
              id,
              result: {
                content: [{ type: 'text', text: JSON.stringify(structured) }],
                structuredContent: structured,
              },
            });
          }

          const tracks = action === 'play' && query ? await fetchNcMusicSearch(query) : undefined;
          const disambiguation = tracks && !args.confirmedArtist ? analyzeMusicDisambiguation(query, tracks) : undefined;
          const structured = { action, query, tracks, disambiguation };
          return res.json({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(structured) }],
              structuredContent: structured,
            },
          });
        }

        if (toolName === 'music_lyrics') {
          const songTitle = String(args.title || args.query || '').trim();
          const artist = String(args.artist || '').trim();
          const targetLang = String(args.targetLang || 'Vietnamese').trim();
          const structured = await lookupAccurateLyrics({ title: songTitle, artist, targetLang });
          return res.json({
            jsonrpc: '2.0',
            id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(structured) }],
              structuredContent: structured,
            },
          });
        }

        return res.json({
          jsonrpc: '2.0',
          id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` },
        });
      } catch (err: any) {
        return res.json({
          jsonrpc: '2.0',
          id,
          error: { code: -32000, message: err?.message || 'MCP music execution error' },
        });
      }
    }

    return res.json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Unsupported MCP method: ${String(method || '')}` },
    });
  });

  const lookupAccurateLyrics = async ({
    title,
    artist,
    targetLang,
  }: {
    title: string;
    artist?: string;
    targetLang?: string;
  }) => {
    const cleanTitle = String(title || '').trim();
    const cleanArtist = String(artist || '').trim();
    const lang = String(targetLang || 'Vietnamese').trim();
    if (!cleanTitle) {
      throw new Error('Cần tên bài hát để tìm lời.');
    }

    const ai = getGenAI();
    const searchQueryPrompt = [
      `Use Google Search to look up the exact official lyrics of the song "${cleanTitle}"${
        cleanArtist ? ` by "${cleanArtist}"` : ''
      }.`,
      `Rules:`,
      `1. Retrieve accurate, verified lyrics from reputable lyrics sources via Google Search. Do NOT invent or paraphrase missing lines.`,
      `2. Keep the original song structure and line breaks.`,
      `3. Provide a natural, accurate, line-by-line or stanza-aligned translation into ${lang}. (If the original lyrics are already mostly in ${lang}, keep an accurate refined/annotated ${lang} version or explain any foreign chorus phrases faithfully.)`,
      `4. Respond using ONLY these exact section markers so the UI can separate Original Lyrics and Translation cleanly:`,
      `TITLE: <canonical song title>`,
      `ARTIST: <artist name>`,
      `ORIGINAL_LANGUAGE: <language of original song>`,
      `===ORIGINAL_LYRICS===`,
      `<exact original lyrics here>`,
      `===TRANSLATED_LYRICS===`,
      `<accurate translation into ${lang} here>`,
    ].join('\n');

    const result = await generateContentWithFallback(
      ai,
      () => ({
        contents: searchQueryPrompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      }),
      { timeoutMs: 20000 }
    );

    const parsed = parseLyricsResponseBlocks(result.text || '');
    const rawChunks = result.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    const seenUris = new Set<string>();
    const sources = rawChunks
      .map((c: any) => (c?.web?.uri ? { title: String(c.web.title || 'Lyrics Source'), uri: String(c.web.uri) } : null))
      .filter((item: any): item is { title: string; uri: string } => {
        if (!item || seenUris.has(item.uri)) return false;
        seenUris.add(item.uri);
        return true;
      });

    return {
      title: parsed.detectedTitle || cleanTitle,
      artist: parsed.detectedArtist || cleanArtist || 'Unknown Artist',
      targetLang: lang,
      detectedLanguage: parsed.detectedLanguage || '',
      originalLyrics: parsed.originalLyrics || 'Không tìm thấy lời gốc chính xác cho bài hát này.',
      translatedLyrics: parsed.translatedLyrics || '',
      sources,
    };
  };

  app.post("/api/mcp/music/lyrics", async (req, res) => {
    const { title, artist, targetLang } = req.body || {};
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: "Thiếu tên bài hát cần tìm lời." });
    }
    try {
      const data = await lookupAccurateLyrics({
        title: String(title),
        artist: artist ? String(artist) : undefined,
        targetLang: targetLang ? String(targetLang) : 'Vietnamese',
      });
      res.json(data);
    } catch (err: any) {
      res.status(500).json({ error: formatReadableApiError(err) || "Không thể tra cứu lời bài hát." });
    }
  });

  app.post("/api/mcp/music/resolve", async (req, res) => {
    const rawUrl = String(req.body?.url || '').trim();
    if (!rawUrl) {
      return res.status(400).json({ error: "Thiếu URL YouTube hoặc playlist." });
    }
    try {
      const resolved = await resolveMusicUrl(rawUrl);
      res.json(resolved);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Không thể giải mã link nhạc." });
    }
  });

  app.get("/api/mcp/web/scan", async (req, res) => {
    const url = String(req.query.url || '').trim();
    if (!url) {
      return res.status(400).json({ error: "Thiếu tham số url cần quét." });
    }
    try {
      const report = await scanWebsiteSafety(url);
      res.json(report);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Lỗi kiểm tra an toàn website." });
    }
  });

  app.get("/api/mcp/web/snapshot", async (req, res) => {
    const url = String(req.query.url || '').trim();
    if (!url) {
      return res.status(400).json({ error: "Thiếu tham số url." });
    }
    try {
      const data = await fetchSafeWebsiteSnapshot(url);
      res.json(data);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Không thể đọc nội dung website." });
    }
  });

  app.post("/api/mcp/google-form/inspect", async (req, res) => {
    const url = String(req.body?.url || '').trim();
    if (!url) {
      return res.status(400).json({ error: "Thiếu link Google Form." });
    }
    try {
      const schema = await inspectGoogleForm(url);
      res.json(schema);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Không thể đọc cấu trúc Google Form." });
    }
  });

  app.post("/api/mcp/google-form/submit", async (req, res) => {
    const url = String(req.body?.url || '').trim();
    const answers = (req.body?.answers && typeof req.body.answers === 'object') ? req.body.answers : {};
    if (!url) {
      return res.status(400).json({ error: "Thiếu link Google Form." });
    }
    try {
      const result = await submitGoogleForm(url, answers);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Không thể gửi Google Form." });
    }
  });

  app.post("/api/mcp/google-form/ai-fill", async (req, res) => {
    const schema = req.body?.schema;
    const userProfileHint = String(req.body?.userProfileHint || '').trim();
    const language = String(req.body?.language || 'Vietnamese').trim();

    if (!schema || !Array.isArray(schema.fields) || schema.fields.length === 0) {
      return res.status(400).json({ error: "Form chưa có trường câu hỏi hợp lệ để AI điền." });
    }

    try {
      const fieldSpecs = schema.fields.map((f: any) => ({
        entryId: String(f.entryId),
        label: String(f.label || ''),
        type: String(f.type || 'short_text'),
        required: Boolean(f.required),
        options: Array.isArray(f.options) ? f.options : [],
      }));

      const prompt = [
        `Hãy đóng vai trò trợ lý điền Google Form chính xác, tự nhiên và lịch sự bằng ngôn ngữ: ${language}.`,
        `Tiêu đề Form: "${schema.title || ''}"`,
        schema.description ? `Mô tả Form: "${schema.description}"` : '',
        userProfileHint
          ? `Thông tin/yêu cầu người dùng cung cấp: "${userProfileHint}"`
          : `Người dùng chưa nhập thông tin riêng -> hãy tự điền câu trả lời hợp lý, lịch sự, mang tính mẫu chuẩn (nếu có lựa chọn options thì chọn phương án phù hợp).`,
        `Danh sách câu hỏi:`,
        JSON.stringify(fieldSpecs, null, 2),
        `Quy tắc bắt buộc:`,
        `- Trả về DUY NHẤT một JSON object hợp lệ dạng: { "answers": { "<entryId>": <value> } }`,
        `- Key phải trùng KHỚP 100% với "entryId" của từng trường.`,
        `- Nếu trường có mảng "options" khác rỗng:`,
        `  + Với type="checkboxes": trả về mảng string chỉ gồm các phần tử nằm CHÍNH XÁC trong "options".`,
        `  + Với các type lựa chọn khác: trả về đúng 1 string nằm CHÍNH XÁC trong "options".`,
        `- Với trường text/paragraph: trả về string ngắn gọn, rõ ràng, phù hợp câu hỏi.`,
      ]
        .filter(Boolean)
        .join('\n');

      const result = await generateSingleShotWithFailover({
        rawContents: prompt,
        geminiBuildConfig: () => ({
          responseMimeType: 'application/json',
        }),
        responseJsonObject: true,
        reasoningEffort: 'low',
        timeoutMs: 20000,
      });

      const rawText = (result.text || '{}').trim();
      const parsed = JSON.parse(rawText);
      const rawAnswers = parsed?.answers && typeof parsed.answers === 'object' ? parsed.answers : parsed;

      const sanitized: Record<string, string | string[]> = {};
      for (const f of fieldSpecs) {
        const val = rawAnswers?.[f.entryId];
        if (val === undefined || val === null) continue;
        if (f.type === 'checkboxes') {
          const arr = Array.isArray(val) ? val.map(String) : [String(val)];
          sanitized[f.entryId] = f.options.length > 0 ? arr.filter((x: string) => f.options.includes(x)) : arr;
        } else {
          const str = String(Array.isArray(val) ? val[0] ?? '' : val);
          if (f.options.length > 0 && !f.options.includes(str)) {
            sanitized[f.entryId] = f.options[0] || '';
          } else {
            sanitized[f.entryId] = str;
          }
        }
      }

      res.json({ answers: sanitized });
    } catch (err: any) {
      res.status(500).json({ error: formatReadableApiError(err) || "AI không thể tạo câu trả lời cho Form này." });
    }
  });

  // Facebook OAuth & Token Self-Search Endpoints
  const fbOAuthStates = new Map<
    string,
    {
      redirectUri: string;
      clientId: string;
      clientSecret: string;
      apiVersion: string;
      expiresAt: number;
    }
  >();
  const fbOAuthClaims = new Map<string, { accessToken: string; expiresAt: number }>();

  const pruneExpiredFbAuthMaps = () => {
    const now = Date.now();
    for (const [k, v] of fbOAuthStates.entries()) {
      if (v.expiresAt <= now) fbOAuthStates.delete(k);
    }
    for (const [k, v] of fbOAuthClaims.entries()) {
      if (v.expiresAt <= now) fbOAuthClaims.delete(k);
    }
  };

  const resolveFbRedirectUri = (req: express.Request): string => {
    const envAppUrl = String(process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envAppUrl) {
      return `${envAppUrl}/api/auth/facebook/callback`;
    }
    const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim().toLowerCase();
    const safeProto = rawProto === 'http' || rawProto === 'https' ? rawProto : 'https';
    const rawHost = String(req.headers['x-forwarded-host'] || req.get('host') || '').split(',')[0].trim();
    const safeHost = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost) ? rawHost : 'localhost:3000';
    return `${safeProto}://${safeHost}/api/auth/facebook/callback`;
  };

  const buildFbOAuthStartUrl = (req: express.Request, customBody?: any) => {
    const customAppId = String(customBody?.appId || '').trim();
    const customAppSecret = String(customBody?.appSecret || '').trim();
    const rawVersion = String(customBody?.apiVersion || 'v21.0').trim();
    const apiVersion = /^v\d{1,2}\.\d{1,2}$/.test(rawVersion) ? rawVersion : 'v21.0';
    const rawScope = String(
      customBody?.scope || 'public_profile,pages_show_list,pages_read_engagement,pages_manage_posts'
    ).trim();
    const safeScope = rawScope
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[a-z0-9_]{2,64}$/i.test(s))
      .join(',') || 'public_profile,pages_show_list,pages_read_engagement,pages_manage_posts';

    const clientId = customAppId || String(process.env.FACEBOOK_APP_ID || '').trim();
    const clientSecret = customAppSecret || String(process.env.FACEBOOK_APP_SECRET || '').trim();

    if (clientId && !/^[a-zA-Z0-9._-]{4,64}$/.test(clientId)) {
      return { status: 400, payload: { error: 'Facebook App ID không hợp lệ.' } };
    }

    if (!clientId || !clientSecret) {
      return {
        status: 400,
        payload: {
          needsManualToken: true,
          error:
            "Chưa có Facebook App ID / App Secret. Hãy tự nhập App ID & App Secret trong mục 'Thông số cấu hình' hoặc dùng mục 'Tự tìm Token & Page ID' ngay bên dưới!",
        },
      };
    }

    pruneExpiredFbAuthMaps();
    const state = crypto.randomBytes(24).toString('hex');
    const redirectUri = resolveFbRedirectUri(req);
    fbOAuthStates.set(state, {
      redirectUri,
      clientId,
      clientSecret,
      apiVersion,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      state,
      response_type: 'code',
      scope: safeScope,
    });

    return {
      status: 200,
      payload: {
        url: `https://www.facebook.com/${apiVersion}/dialog/oauth?${params.toString()}`,
        redirectUri,
      },
    };
  };

  app.get("/api/auth/facebook/status", (_req, res) => {
    const oauthConfigured = Boolean(
      String(process.env.FACEBOOK_APP_ID || '').trim() &&
      String(process.env.FACEBOOK_APP_SECRET || '').trim()
    );
    res.json({
      oauthConfigured,
      explorerUrl: 'https://developers.facebook.com/tools/explorer/',
      debuggerUrl: 'https://developers.facebook.com/tools/debug/accesstoken/',
    });
  });

  app.get("/api/auth/facebook/url", (req, res) => {
    const result = buildFbOAuthStartUrl(req);
    res.status(result.status).json(result.payload);
  });

  app.post("/api/auth/facebook/url", (req, res) => {
    const result = buildFbOAuthStartUrl(req, req.body || {});
    res.status(result.status).json(result.payload);
  });

  app.get(["/api/auth/facebook/callback", "/api/auth/facebook/callback/"], async (req, res) => {
    pruneExpiredFbAuthMaps();
    const renderPopupFinish = (payload: Record<string, any>) => {
      const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(`<!doctype html><html><body style="font-family:system-ui,sans-serif;padding:24px;text-align:center;">
<p>Đang hoàn tất liên kết Facebook...</p>
<script>
try {
  if (window.opener) {
    window.opener.postMessage(${safeJson}, '*');
  }
} catch (e) {}
window.close();
</script>
</body></html>`);
    };

    const fbErr = String(req.query.error_description || req.query.error || '').trim();
    if (fbErr) {
      return renderPopupFinish({ type: 'FB_OAUTH_ERROR', error: fbErr.slice(0, 200) });
    }

    const code = String(req.query.code || '').trim();
    const state = String(req.query.state || '').trim();
    const storedState = state ? fbOAuthStates.get(state) : undefined;
    if (state) fbOAuthStates.delete(state);

    if (!code || !storedState || storedState.expiresAt <= Date.now()) {
      return renderPopupFinish({
        type: 'FB_OAUTH_ERROR',
        error: 'Phiên xác thực Facebook không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.',
      });
    }

    const clientId = storedState.clientId || String(process.env.FACEBOOK_APP_ID || '').trim();
    const clientSecret = storedState.clientSecret || String(process.env.FACEBOOK_APP_SECRET || '').trim();
    const apiVersion = storedState.apiVersion || 'v21.0';
    if (!clientId || !clientSecret) {
      return renderPopupFinish({
        type: 'FB_OAUTH_ERROR',
        error: 'Thiếu thông số Facebook App ID / App Secret.',
      });
    }

    try {
      const tokenBody = new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: storedState.redirectUri,
        code,
      });
      const tokenResp = await fetch(`https://graph.facebook.com/${apiVersion}/oauth/access_token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
        signal: AbortSignal.timeout(9000),
      });
      const tokenJson: any = await tokenResp.json().catch(() => ({}));
      if (!tokenResp.ok || !tokenJson?.access_token) {
        return renderPopupFinish({
          type: 'FB_OAUTH_ERROR',
          error: tokenJson?.error?.message || 'Không đổi được mã xác thực Facebook.',
        });
      }

      const claimCode = crypto.randomBytes(24).toString('hex');
      fbOAuthClaims.set(claimCode, {
        accessToken: String(tokenJson.access_token),
        expiresAt: Date.now() + 3 * 60 * 1000,
      });

      return renderPopupFinish({ type: 'FB_OAUTH_CLAIM', claimCode });
    } catch (err: any) {
      return renderPopupFinish({
        type: 'FB_OAUTH_ERROR',
        error: err?.message || 'Lỗi kết nối Facebook OAuth.',
      });
    }
  });

  app.post("/api/auth/facebook/claim", async (req, res) => {
    pruneExpiredFbAuthMaps();
    const claimCode = String(req.body?.claimCode || '').trim();
    const entry = claimCode ? fbOAuthClaims.get(claimCode) : undefined;
    if (claimCode) fbOAuthClaims.delete(claimCode);

    if (!entry || entry.expiresAt <= Date.now()) {
      return res.status(400).json({ error: "Mã liên kết Facebook đã hết hạn hoặc đã sử dụng." });
    }

    try {
      const inspection = await inspectFacebookTokenAndPages(entry.accessToken);
      res.json({
        ...inspection,
        accessToken: entry.accessToken,
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Không thể đọc thông tin tài khoản Facebook." });
    }
  });

  app.post("/api/mcp/facebook", async (req, res) => {
    const { action = 'build_share_post', message, link, pageId, query } = req.body || {};
    const authHeader = String(req.headers.authorization || '');
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    try {
      const data = await runFacebookMcpAction(
        action,
        { message, link, pageId, query },
        bearerToken || undefined
      );
      res.json(data);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Lỗi kết nối Facebook MCP." });
    }
  });

  app.post("/api/mcp/custom-link", async (req, res) => {
    const { url, method = 'GET', headers, body } = req.body || {};
    const authHeader = String(req.headers.authorization || '');
    const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    if (!url || !String(url).trim()) {
      return res.status(400).json({ error: "Vui lòng nhập URL liên kết." });
    }
    try {
      const result = await callCustomConnectorEndpoint({
        url: String(url),
        method: String(method || 'GET'),
        headers: headers && typeof headers === 'object' ? headers : undefined,
        bearerToken: bearerToken || undefined,
        body: typeof body === 'string' ? body : body ? JSON.stringify(body) : undefined,
      });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Không kết nối được tới endpoint đã nhập." });
    }
  });

  app.post("/api/mcp/hub", async (req, res) => {
    const { id = null, method, params = {} } = req.body || {};

    if (method === 'initialize') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          serverInfo: { name: 'themaster-mcp-hub', version: '2.0.0' },
          capabilities: { tools: {} },
        },
      });
    }

    if (method === 'tools/list') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          tools: [
            { name: 'web_security_scan', description: 'Quét độ an toàn, mã độc, lừa đảo và nội dung không phù hợp của website', inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] } },
            { name: 'google_form_inspect', description: 'Đọc danh sách câu hỏi & entry ID từ link Google Form', inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] } },
            { name: 'google_form_submit', description: 'Tự động điền và gửi Google Form', inputSchema: { type: 'object', properties: { url: { type: 'string' }, answers: { type: 'object' } }, required: ['url', 'answers'] } },
            { name: 'google_search', description: 'Tìm kiếm thông tin thực tế qua Google Search grounding', inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] } },
            { name: 'facebook_action', description: 'Tạo liên kết chia sẻ hoặc đăng bài lên Facebook Page qua MCP', inputSchema: { type: 'object', properties: { action: { type: 'string' }, message: { type: 'string' }, link: { type: 'string' }, pageId: { type: 'string' } }, required: ['action'] } },
            { name: 'music_resolve_url', description: 'Phân tích link video hoặc playlist YouTube để phát nhạc nền', inputSchema: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] } },
          ],
        },
      });
    }

    if (method === 'tools/call') {
      const toolName = String(params?.name || '');
      const args = (params?.arguments && typeof params.arguments === 'object') ? params.arguments : {};
      try {
        let structured: any = {};
        if (toolName === 'web_security_scan') {
          structured = await scanWebsiteSafety(String(args.url || ''));
        } else if (toolName === 'google_form_inspect') {
          structured = await inspectGoogleForm(String(args.url || ''));
        } else if (toolName === 'google_form_submit') {
          structured = await submitGoogleForm(String(args.url || ''), args.answers || {});
        } else if (toolName === 'facebook_action') {
          const authHeader = String(req.headers.authorization || '');
          const bearerToken = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
          structured = await runFacebookMcpAction(args.action || 'build_share_post', args, bearerToken || undefined);
        } else if (toolName === 'music_resolve_url') {
          structured = await resolveMusicUrl(String(args.url || ''));
        } else if (toolName === 'google_search') {
          const ai = getGenAI();
          const result = await generateContentWithFallback(
            ai,
            () => ({
              contents: String(args.query || ''),
              config: { tools: [{ googleSearch: {} }] },
            }),
            { timeoutMs: 20000 }
          );
          const sources = (result.candidates?.[0]?.groundingMetadata?.groundingChunks || [])
            .map((c: any) => (c.web ? { title: c.web.title, uri: c.web.uri } : null))
            .filter(Boolean);
          structured = { query: String(args.query || ''), answer: result.text || '', sources };
        } else {
          return res.json({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unknown MCP hub tool: ${toolName}` } });
        }

        return res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(structured) }],
            structuredContent: structured,
          },
        });
      } catch (err: any) {
        return res.json({ jsonrpc: '2.0', id, error: { code: -32000, message: err?.message || 'MCP Hub tool failed' } });
      }
    }

    return res.json({ jsonrpc: '2.0', id, error: { code: -32601, message: `Unsupported MCP hub method: ${String(method || '')}` } });
  });

  app.post("/api/tts/narrate", async (req, res) => {
    try {
      const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
      const userPrompt = typeof req.body?.userPrompt === 'string' ? req.body.userPrompt : '';
      const requestedNarrator = typeof req.body?.narratorId === 'string'
        ? (req.body.narratorId as NarratorSelection)
        : 'auto';
      const preferredEnglishNarrator =
        req.body?.preferredEnglishNarrator === 'grox'
          ? 'grox'
          : req.body?.preferredEnglishNarrator === 'villager'
          ? 'villager'
          : 'lookout3d';
      const preferredJapaneseNarrator =
        req.body?.preferredJapaneseNarrator === 'mitsuri' ? 'mitsuri' : 'gojo_satoru';
      const language = typeof req.body?.language === 'string' ? req.body.language : undefined;

      const fullCleanedText = cleanTextForNarration(rawText, 12000);
      const hasVisualOrCodeContent = /```|FILENAME:|PATCH_FILE:|\[CHART|\[GRAPH|\[SPREADSHEET|\|.*\|/i.test(rawText);
      if (!fullCleanedText && !hasVisualOrCodeContent) {
        return res.status(400).json({ error: "Text for narration is empty." });
      }

      const preset = resolveNarratorForText(
        requestedNarrator,
        fullCleanedText || rawText,
        language,
        preferredEnglishNarrator,
        preferredJapaneseNarrator
      );
      const applyPersonaStyle = req.body?.applyPersonaStyle !== false;

      const defaultVisualFallback =
        preset.id === 'mitsuri'
          ? 'わぁ！できましたよ、画面のコードと結果を見てくださいね。素敵ですね、一緒に頑張りましょう！'
          : preset.id === 'gojo_satoru'
          ? 'できたよ。画面のコードと結果を見てね。ま、僕なら余裕だけどね。'
          : preset.id === 'grox'
          ? 'Everything you asked for is built and rendered right on screen.'
          : preset.id === 'villager'
          ? 'Bro, everything you asked for is built right on screen, no cap.'
          : "Alright, check this out. Everything is rendered right on screen, let's go!";

      let baseForSpeech = fullCleanedText || defaultVisualFallback;
      const hasVietnameseDiacritics =
        /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(baseForSpeech);
      const hasJapaneseKana = /[\u3040-\u309F\u30A0-\u30FF]/.test(baseForSpeech);
      const needsOnTopicLanguageAdaptation =
        (preset.lang === 'en' && (hasVietnameseDiacritics || hasJapaneseKana)) ||
        (preset.lang === 'ja' && !hasJapaneseKana);

      // Translate faithfully ONLY when the message is in a different language than the selected voice.
      // Same-language messages are kept verbatim ("đọc chuẩn chat nó chat") with 1 opener + 1 closer via styleNarrationScript.
      if (needsOnTopicLanguageAdaptation && getServerGeminiApiKey()) {
        try {
          const ai = getGenAI();
          const targetSpokenLang = preset.lang === 'ja' ? 'Japanese' : 'English';

          const rewriteResp = await generateContentWithFallback(
            ai,
            () => ({
              contents: [
                `Translate the following AI chat response faithfully into ${targetSpokenLang} for voice narration.`,
                `Rules:`,
                `- Preserve the exact facts, sentences, and order of points — do NOT summarize, condense, or omit parts of the answer.`,
                `- Keep ZERO code syntax, chart configs, emojis, or text emoticons (:3, >_<, :), ^w^, UwU).`,
                `- Use ONLY standard punctuation (., !, ?). NEVER use ellipses (...), tildes (~ or 〜), or em-dashes (—).`,
                `\nSource text:\n${baseForSpeech.slice(0, 10000)}`,
              ].join('\n'),
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
              },
            }),
            {
              models: ['gemini-3.1-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash'],
              timeoutMs: 8000,
              deadlineMs: 10000,
            }
          );
          const adapted = cleanTextForNarration(String(rewriteResp.text || ''), 12000);
          if (adapted) {
            baseForSpeech = adapted;
          }
        } catch {
          // Fall back cleanly to local text
        }
      }

      const cachedSegmentHashesSet = new Set<string>(
        Array.isArray(req.body?.cachedSegmentHashes)
          ? req.body.cachedSegmentHashes.map((h: any) => String(h || '').trim()).filter(Boolean)
          : []
      );

      const groxAudioMode = resolveGroxAudioMode(userPrompt, `${rawText}\n${baseForSpeech}`);
      const wantsAightBetMp3 =
        preset.id === 'grox' &&
        applyPersonaStyle &&
        !groxAudioMode.useAyoChill &&
        (groxAudioMode.useAightBetMp3 || Boolean(req.body?.isWorkTask));
      const aightBetBuffer = wantsAightBetMp3 ? await getAightBetBuffer() : null;

      const villagerAudioMode = resolveVillagerAudioMode(userPrompt, baseForSpeech);
      const wantsVillagerMp3 =
        preset.id === 'villager' &&
        applyPersonaStyle &&
        villagerAudioMode.useVillagerMp3;
      const villagerMp3Buffer = wantsVillagerMp3 ? await getVillagerMp3Buffer() : null;

      const styledText = applyPersonaStyle
        ? styleNarrationScript(baseForSpeech, preset, 12000, {
            useAightBetMp3: Boolean(aightBetBuffer),
            useVillagerMp3: Boolean(villagerMp3Buffer),
            userPrompt,
          })
        : cleanTextForNarration(baseForSpeech, 12000);
      const speechChunks = splitNarrationChunks(styledText, 480, 40);
      const fishInputChunks = speechChunks.length > 0 ? speechChunks : [styledText.slice(0, 480)];
      const chunkDescriptors = fishInputChunks.map((chunkText) => ({
        chunkText,
        segmentHash: computeSpeechSegmentHash(preset.id, chunkText),
      }));
      const missingChunkDescriptors = chunkDescriptors.filter(
        (item) => !cachedSegmentHashesSet.has(item.segmentHash)
      );
      const fishApiKey = String(process.env.FISH_AUDIO_API_KEY || '').trim();
      let fishLastError: string = '';

      if (fishApiKey) {
        interface SynthRawResult {
          ok: boolean;
          buffer?: Buffer;
          mimeType?: string;
          error?: string;
          stopAll?: boolean;
        }
        interface SynthChunkResult {
          ok: boolean;
          buffer?: Buffer;
          mimeType?: string;
          segmentHash?: string;
          error?: string;
          stopAll?: boolean;
        }

        const synthesizeFishChunk = async (chunkText: string, fishModel: string): Promise<SynthRawResult> => {
          let attemptErr = '';
          for (let attempt = 0; attempt < 2; attempt++) {
            try {
              const fishResp = await fetch('https://api.fish.audio/v1/tts', {
                method: 'POST',
                headers: {
                  'Authorization': `Bearer ${fishApiKey}`,
                  'Content-Type': 'application/json',
                  'model': fishModel,
                },
                body: JSON.stringify({
                  text: chunkText,
                  reference_id: preset.fishReferenceId,
                  format: 'mp3',
                  normalize: true,
                  chunk_length: 200,
                  temperature: 0.65,
                  top_p: 0.7,
                  repetition_penalty: 1.15,
                }),
                signal: buildCombinedAbortSignal(28000),
              });

              if (fishResp.ok) {
                const arrayBuf = await fishResp.arrayBuffer();
                if (arrayBuf.byteLength > 0) {
                  return {
                    ok: true,
                    buffer: Buffer.from(arrayBuf),
                    mimeType: fishResp.headers.get('content-type') || 'audio/mpeg',
                  };
                }
              }

              const errText = await fishResp.text().catch(() => '');
              attemptErr = `Fish Audio (${fishModel}) HTTP ${fishResp.status}: ${errText.slice(0, 300)}`;
              console.warn(attemptErr);

              if (fishResp.status === 401 || fishResp.status === 402 || fishResp.status === 403 || fishResp.status === 429) {
                return { ok: false, error: attemptErr, stopAll: fishResp.status !== 402 };
              }
            } catch (fishErr: any) {
              attemptErr = `Fish Audio request error (${fishModel}): ${fishErr?.message || fishErr}`;
              console.warn(attemptErr);
            }
            if (attempt === 0) {
              await sleep(300);
            }
          }
          return { ok: false, error: attemptErr, stopAll: false };
        };

        const fishModel = 's2.1-pro-free';
        try {
          const synthesizedByHash = new Map<string, { buffer: Buffer; mimeType: string }>();
          const allChunkResults: SynthChunkResult[] = [];

          // Synthesize only segments that are not already cached locally on the client
          for (let offset = 0; offset < missingChunkDescriptors.length; offset += 6) {
            const batch = missingChunkDescriptors.slice(offset, offset + 6);
            const batchResults: SynthChunkResult[] = await Promise.all(
              batch.map(async (desc): Promise<SynthChunkResult> => {
                const r = await synthesizeFishChunk(desc.chunkText, fishModel);
                if (r.ok && r.buffer) {
                  return {
                    ok: true,
                    buffer: r.buffer,
                    mimeType: r.mimeType || 'audio/mpeg',
                    segmentHash: desc.segmentHash,
                  };
                }
                return { ok: false, error: r.error || 'Synthesis failed', stopAll: Boolean(r.stopAll) };
              })
            );
            allChunkResults.push(...batchResults);
            for (const item of batchResults) {
              if (item.ok && item.buffer && item.segmentHash) {
                synthesizedByHash.set(item.segmentHash, {
                  buffer: item.buffer,
                  mimeType: item.mimeType || 'audio/mpeg',
                });
              }
            }
            if (batchResults.some((r) => !r.ok && r.stopAll)) {
              break;
            }
          }

          const successfulCount = synthesizedByHash.size;
          if (successfulCount === missingChunkDescriptors.length && chunkDescriptors.length > 0) {
            const mimeType =
              Array.from(synthesizedByHash.values())[0]?.mimeType || 'audio/mpeg';
            const audioChunks: Array<{
              audioBase64?: string;
              cached?: boolean;
              segmentHash: string;
              segmentText: string;
              mimeType: string;
            }> = [];

            let reusedCount = 0;
            if (aightBetBuffer) {
              if (cachedSegmentHashesSet.has(GROX_AIGHT_BET_SEGMENT_HASH)) {
                reusedCount++;
                audioChunks.push({
                  cached: true,
                  segmentHash: GROX_AIGHT_BET_SEGMENT_HASH,
                  segmentText: '__aight_bet_mp3__',
                  mimeType: 'audio/mpeg',
                });
              } else {
                audioChunks.push({
                  audioBase64: aightBetBuffer.toString('base64'),
                  segmentHash: GROX_AIGHT_BET_SEGMENT_HASH,
                  segmentText: '__aight_bet_mp3__',
                  mimeType: 'audio/mpeg',
                });
              }
            } else if (villagerMp3Buffer) {
              if (cachedSegmentHashesSet.has(VILLAGER_MP3_SEGMENT_HASH)) {
                reusedCount++;
                audioChunks.push({
                  cached: true,
                  segmentHash: VILLAGER_MP3_SEGMENT_HASH,
                  segmentText: '__villager_mp3__',
                  mimeType: 'audio/mpeg',
                });
              } else {
                audioChunks.push({
                  audioBase64: villagerMp3Buffer.toString('base64'),
                  segmentHash: VILLAGER_MP3_SEGMENT_HASH,
                  segmentText: '__villager_mp3__',
                  mimeType: 'audio/mpeg',
                });
              }
            }

            const orderedSynthesizedBuffers: Buffer[] = [];
            for (const desc of chunkDescriptors) {
              const hit = synthesizedByHash.get(desc.segmentHash);
              if (hit) {
                orderedSynthesizedBuffers.push(hit.buffer);
                audioChunks.push({
                  audioBase64: hit.buffer.toString('base64'),
                  mimeType: hit.mimeType || mimeType,
                  segmentHash: desc.segmentHash,
                  segmentText: desc.chunkText,
                });
              } else {
                reusedCount++;
                audioChunks.push({
                  cached: true,
                  segmentHash: desc.segmentHash,
                  segmentText: desc.chunkText,
                  mimeType: 'audio/mpeg',
                });
              }
            }

            const mergedFishBase64 =
              reusedCount === 0 && orderedSynthesizedBuffers.length > 0
                ? mergeMp3Buffers(orderedSynthesizedBuffers).toString('base64')
                : '';

            return res.json({
              audioBase64: mergedFishBase64,
              mimeType,
              audioChunks,
              chunkCount: chunkDescriptors.length,
              synthesizedSegmentCount: missingChunkDescriptors.length,
              reusedSegmentCount: reusedCount,
              usedAightBetMp3: Boolean(aightBetBuffer),
              usedVillagerMp3: Boolean(villagerMp3Buffer),
              provider: 'fish-audio',
              fishModel,
              narratorId: preset.id,
              narratorName: preset.name,
              referenceId: preset.fishReferenceId,
              fishUrl: preset.fishUrl,
              fishConfigured: true,
            });
          }

          const failed = allChunkResults.find((r): r is { ok: false; error: string; stopAll: boolean } => !r.ok);
          fishLastError = failed?.error || 'Fish Audio chunk synthesis failed';
        } catch (fishErr: any) {
          fishLastError = `Fish Audio synthesis error: ${fishErr?.message || fishErr}`;
        }

        // Since user configured Fish Audio API key, return the Fish Audio error rather than falling back to a different neural voice
        if (fishLastError) {
          return res.status(502).json({
            error: `Fish Audio synthesis failed: ${fishLastError}. Please check your FISH_AUDIO_API_KEY and voice model ID (${preset.fishReferenceId}).`,
          });
        }
      }

      // Neural TTS fallback via Gemini TTS only when FISH_AUDIO_API_KEY is not configured
      const ai = getGenAI();
      const ttsModels = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'];
      let lastTtsErr: any = null;
      for (const ttsModel of ttsModels) {
        try {
          const response = await ai.models.generateContent({
            model: ttsModel,
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: stripAudioEmotionTags(styledText) || styledText,
                    speechMetadata: {
                      style: preset.geminiStyle,
                    },
                  } as any,
                ],
              },
            ],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName: preset.geminiVoice },
                },
              },
            } as any,
          });

          const inlinePart = response.candidates?.[0]?.content?.parts?.find(
            (p: any) => p?.inlineData?.data
          ) as any;
          const base64Audio = inlinePart?.inlineData?.data;
          if (base64Audio) {
            const ttsMime = inlinePart?.inlineData?.mimeType || 'audio/wav';
            const fallbackChunks: Array<{
              audioBase64?: string;
              cached?: boolean;
              segmentHash: string;
              segmentText: string;
              mimeType: string;
            }> = [];
            if (aightBetBuffer) {
              if (cachedSegmentHashesSet.has(GROX_AIGHT_BET_SEGMENT_HASH)) {
                fallbackChunks.push({
                  cached: true,
                  segmentHash: GROX_AIGHT_BET_SEGMENT_HASH,
                  segmentText: '__aight_bet_mp3__',
                  mimeType: 'audio/mpeg',
                });
              } else {
                fallbackChunks.push({
                  audioBase64: aightBetBuffer.toString('base64'),
                  segmentHash: GROX_AIGHT_BET_SEGMENT_HASH,
                  segmentText: '__aight_bet_mp3__',
                  mimeType: 'audio/mpeg',
                });
              }
            } else if (villagerMp3Buffer) {
              if (cachedSegmentHashesSet.has(VILLAGER_MP3_SEGMENT_HASH)) {
                fallbackChunks.push({
                  cached: true,
                  segmentHash: VILLAGER_MP3_SEGMENT_HASH,
                  segmentText: '__villager_mp3__',
                  mimeType: 'audio/mpeg',
                });
              } else {
                fallbackChunks.push({
                  audioBase64: villagerMp3Buffer.toString('base64'),
                  segmentHash: VILLAGER_MP3_SEGMENT_HASH,
                  segmentText: '__villager_mp3__',
                  mimeType: 'audio/mpeg',
                });
              }
            }
            fallbackChunks.push({
              audioBase64: base64Audio,
              mimeType: ttsMime,
              segmentHash: computeSpeechSegmentHash(preset.id, styledText),
              segmentText: styledText,
            });
            return res.json({
              audioBase64: base64Audio,
              mimeType: ttsMime,
              audioChunks: fallbackChunks,
              usedAightBetMp3: Boolean(aightBetBuffer),
              usedVillagerMp3: Boolean(villagerMp3Buffer),
              provider: 'gemini-tts',
              narratorId: preset.id,
              narratorName: preset.name,
              referenceId: preset.fishReferenceId,
              fishUrl: preset.fishUrl,
              fishConfigured: Boolean(fishApiKey),
            });
          }
        } catch (ttsErr: any) {
          lastTtsErr = ttsErr;
          console.warn(`Gemini TTS fallback error (${ttsModel}):`, ttsErr?.message || ttsErr);
        }
      }

      return res.status(502).json({
        error: lastTtsErr?.message || 'Narrator TTS synthesis failed.',
      });
    } catch (err: any) {
      return res.status(500).json({ error: formatReadableApiError(err) });
    }
  });

  app.use("/api", (req, res) => {
    res.status(404).json({ error: `Không tìm thấy API endpoint: ${req.method} ${req.originalUrl}` });
  });

  app.use((err: any, _req: any, res: any, _next: any) => {
    console.error("Unhandled Express API error:", err);
    if (res.headersSent) {
      if (!res.writableEnded) res.end();
      return;
    }
    if (err?.type === 'entity.too.large' || Number(err?.status || err?.statusCode) === 413) {
      return res.status(413).json({
        error: "Dữ liệu gửi lên vượt quá giới hạn kích thước cho phép (413 Payload Too Large).",
      });
    }
    const status = Number(err?.status || err?.statusCode || 500);
    res.status(status >= 400 && status < 600 ? status : 500).json({
      error: formatReadableApiError(err),
    });
  });

  cachedApp = app;
  return app;
}

export default async function handler(req: any, res: any) {
  if (typeof req?.url === 'string') {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      const vpath = parsed.searchParams.get('__vpath');
      if (vpath !== null) {
        parsed.searchParams.delete('__vpath');
        const cleanSub = vpath.replace(/^\/+/, '');
        const qs = parsed.searchParams.toString();
        req.url = `/api/${cleanSub}${qs ? `?${qs}` : ''}`;
      }
    } catch {
      // Leave req.url untouched on malformed URL
    }
  }
  try {
    const app = await createApiApp();
    return app(req, res);
  } catch (err: any) {
    console.error("Serverless Handler Fatal Error:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: formatReadableApiError(err) }));
    } else if (!res.writableEnded) {
      res.end();
    }
  }
}
