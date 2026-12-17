import type { GoogleGenAI } from "@google/genai";

export type LlmProviderKind = 'gemini' | 'groq';

export interface LlmKeySlot {
  slotId: string;
  provider: LlmProviderKind;
  label: string;
  apiKey: string;
  index: number;
}

export interface CooldownEntry {
  slotId: string;
  provider: LlmProviderKind;
  label: string;
  cooldownUntil: number;
  status: number;
  reason: string;
}

export interface GroqMessagePart {
  type: 'text' | 'image_url';
  text?: string;
  image_url?: { url: string };
}

export interface GroqChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | GroqMessagePart[];
}

export const DEFAULT_GROQ_MODEL = 'qwen/qwen3.8-27b';
export const GROQ_FALLBACK_MODELS = [
  'qwen/qwen3.8-27b',
  'qwen/qwen3-32b',
];
export const GROQ_CHAT_COMPLETIONS_URL = 'https://api.groq.com/openai/v1/chat/completions';

const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 60_000;
const INVALID_KEY_COOLDOWN_MS = 300_000;
const MIN_COOLDOWN_MS = 2_000;
const MAX_COOLDOWN_MS = 300_000;

const slotCooldownMap = new Map<string, CooldownEntry>();

function parseKeyList(raw?: string): string[] {
  if (!raw) return [];
  return String(raw)
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function resolveGroqModel(): string {
  return DEFAULT_GROQ_MODEL;
}

export function getGroqModelCandidates(): string[] {
  return [...GROQ_FALLBACK_MODELS];
}

const MAX_GROQ_KEYS = 2;

/**
 * Resolves ordered failover key slots:
 *   Gemini key(s) -> Groq 1 -> Groq 2 (strictly 2 Groq keys max)
 * Deduplicates identical keys while preserving explicit slot order.
 */
export function resolveLlmKeySlots(
  env: Record<string, string | undefined> = process.env
): LlmKeySlot[] {
  const slots: LlmKeySlot[] = [];

  const geminiCandidates = [
    ...parseKeyList(env.GEMINI_API_KEY),
    ...parseKeyList(env.GEMINI_API_KEY_1),
    ...parseKeyList(env.GEMINI_API_KEY_2),
    ...parseKeyList(env.GEMINI_API_KEYS),
    ...parseKeyList(env.GOOGLE_API_KEY),
    ...parseKeyList(env.API_KEY),
  ];
  const seenGemini = new Set<string>();
  for (const key of geminiCandidates) {
    if (seenGemini.has(key)) continue;
    seenGemini.add(key);
    const idx = seenGemini.size;
    slots.push({
      slotId: `gemini:${idx}`,
      provider: 'gemini',
      label: idx === 1 ? 'gemini' : `gemini-${idx}`,
      apiKey: key,
      index: idx,
    });
  }

  const groqCandidates = [
    ...parseKeyList(env.GROQ_API_KEY_1),
    ...parseKeyList(env.GROQ_API_KEY),
    ...parseKeyList(env.GROQ_API_KEY_2),
    ...parseKeyList(env.GROQ_API_KEYS),
  ];
  const seenGroq = new Set<string>();
  for (const key of groqCandidates) {
    if (seenGroq.has(key)) continue;
    if (seenGroq.size >= MAX_GROQ_KEYS) break;
    seenGroq.add(key);
    const idx = seenGroq.size;
    slots.push({
      slotId: `groq:${idx}`,
      provider: 'groq',
      label: `groq-${idx}`,
      apiKey: key,
      index: idx,
    });
  }

  return slots;
}

export function clearProviderCooldowns(): void {
  slotCooldownMap.clear();
}

export function isSlotInCooldown(slotId: string, now = Date.now()): boolean {
  const entry = slotCooldownMap.get(slotId);
  if (!entry) return false;
  if (entry.cooldownUntil <= now) {
    slotCooldownMap.delete(slotId);
    return false;
  }
  return true;
}

export function getSlotCooldownUntil(slotId: string, now = Date.now()): number {
  const entry = slotCooldownMap.get(slotId);
  if (!entry || entry.cooldownUntil <= now) {
    if (entry) slotCooldownMap.delete(slotId);
    return 0;
  }
  return entry.cooldownUntil;
}

export function markSlotCooldown(
  slot: Pick<LlmKeySlot, 'slotId' | 'provider' | 'label'>,
  durationMs = DEFAULT_RATE_LIMIT_COOLDOWN_MS,
  reason = 'rate_limit',
  status = 429,
  now = Date.now()
): CooldownEntry {
  const safeDuration = Math.min(MAX_COOLDOWN_MS, Math.max(MIN_COOLDOWN_MS, Math.round(durationMs)));
  const entry: CooldownEntry = {
    slotId: slot.slotId,
    provider: slot.provider,
    label: slot.label,
    cooldownUntil: now + safeDuration,
    status,
    reason,
  };
  slotCooldownMap.set(slot.slotId, entry);
  return entry;
}

/**
 * Orders slots so ready (non-cooled-down) slots run immediately in priority order
 * (Gemini -> Groq 1 -> Groq 2 -> ...), skipping cooled-down slots with 0ms wait.
 * If all slots are currently in cooldown, returns the soonest-expiring slot as a single fallback probe.
 */
export function selectFastOrderedSlots(
  slots: LlmKeySlot[],
  now = Date.now(),
  options?: { allowGroq?: boolean; allowGemini?: boolean }
): { activeSlots: LlmKeySlot[]; allInCooldown: boolean; skippedSlots: LlmKeySlot[] } {
  const allowGemini = options?.allowGemini !== false;
  const allowGroq = options?.allowGroq !== false;

  const eligible = slots.filter(
    (s) => (s.provider === 'gemini' ? allowGemini : allowGroq)
  );
  if (eligible.length === 0) {
    return { activeSlots: [], allInCooldown: false, skippedSlots: [] };
  }

  const ready: LlmKeySlot[] = [];
  const cooled: Array<{ slot: LlmKeySlot; until: number }> = [];

  for (const slot of eligible) {
    const until = getSlotCooldownUntil(slot.slotId, now);
    if (until > 0) {
      cooled.push({ slot, until });
    } else {
      ready.push(slot);
    }
  }

  if (ready.length > 0) {
    return {
      activeSlots: ready,
      allInCooldown: false,
      skippedSlots: cooled.map((c) => c.slot),
    };
  }

  cooled.sort((a, b) => a.until - b.until);
  return {
    activeSlots: cooled.length > 0 ? [cooled[0].slot] : [],
    allInCooldown: true,
    skippedSlots: cooled.slice(1).map((c) => c.slot),
  };
}

export function getProviderFailoverStatus(
  env: Record<string, string | undefined> = process.env,
  now = Date.now()
) {
  const slots = resolveLlmKeySlots(env);
  const geminiSlots = slots.filter((s) => s.provider === 'gemini');
  const groqSlots = slots.filter((s) => s.provider === 'groq');

  return {
    geminiConfigured: geminiSlots.length > 0,
    geminiKeysCount: geminiSlots.length,
    groqConfigured: groqSlots.length > 0,
    groqKeysCount: groqSlots.length,
    slots: slots.map((s) => {
      const until = getSlotCooldownUntil(s.slotId, now);
      return {
        slotId: s.slotId,
        provider: s.provider,
        label: s.label,
        inCooldown: until > 0,
        cooldownRemainingMs: until > 0 ? until - now : 0,
      };
    }),
  };
}

export function isRateLimitOrQuotaFailure(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    status === 429 ||
    msg.includes('429') ||
    msg.includes('rate_limit_exceeded') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('resource_exhausted') ||
    msg.includes('insufficient_quota') ||
    msg.includes('quota') ||
    msg.includes('tokens per minute') ||
    msg.includes('requests per minute') ||
    msg.includes('tokens per day') ||
    msg.includes('requests per day')
  );
}

export function isAuthOrKeyFailure(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    status === 401 ||
    status === 403 ||
    /invalid[_\s]?api[_\s]?key|api[_\s]?key[_\s]?(?:not\s+valid|invalid)|api_key_invalid|incorrect\s+api\s+key|invalid_api_key|authentication|permission_denied|unauthenticated/i.test(
      msg
    )
  );
}

export function isGroqModelNotFoundError(err: any): boolean {
  const status = Number(err?.status || err?.code || 0);
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    status === 404 ||
    (status === 400 && /model_not_found|model.*does\s+not\s+exist|decommissioned/i.test(msg)) ||
    /model_not_found|does\s+not\s+exist|decommissioned/i.test(msg)
  );
}

function parseDurationTokenToMs(raw: string): number {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean) return 0;
  let totalMs = 0;
  let matched = false;
  for (const m of clean.matchAll(/(\d+(?:\.\d+)?)\s*(ms|s|m|h)/g)) {
    matched = true;
    const val = Number(m[1]);
    const unit = m[2];
    if (!Number.isFinite(val)) continue;
    if (unit === 'ms') totalMs += val;
    else if (unit === 's') totalMs += val * 1000;
    else if (unit === 'm') totalMs += val * 60_000;
    else if (unit === 'h') totalMs += val * 3_600_000;
  }
  if (matched && totalMs > 0) {
    return Math.round(totalMs);
  }
  const numeric = Number(clean);
  if (Number.isFinite(numeric) && numeric > 0) {
    return Math.round(numeric * 1000);
  }
  return 0;
}

export function parseCooldownDurationMs(
  err: any,
  headers?: Headers | Record<string, string | undefined> | null
): number {
  const getHeader = (name: string): string => {
    if (!headers) return '';
    if (typeof (headers as Headers).get === 'function') {
      return String((headers as Headers).get(name) || '');
    }
    const rec = headers as Record<string, string | undefined>;
    return String(rec[name] || rec[name.toLowerCase()] || '');
  };

  const retryAfterRaw = getHeader('retry-after');
  if (retryAfterRaw) {
    const ms = parseDurationTokenToMs(retryAfterRaw);
    if (ms > 0) return Math.min(MAX_COOLDOWN_MS, Math.max(MIN_COOLDOWN_MS, ms));
    const dateMs = Date.parse(retryAfterRaw);
    if (Number.isFinite(dateMs) && dateMs > Date.now()) {
      return Math.min(MAX_COOLDOWN_MS, Math.max(MIN_COOLDOWN_MS, dateMs - Date.now()));
    }
  }

  const resetReq = getHeader('x-ratelimit-reset-requests') || getHeader('x-ratelimit-reset-tokens');
  if (resetReq) {
    const ms = parseDurationTokenToMs(resetReq);
    if (ms > 0) return Math.min(MAX_COOLDOWN_MS, Math.max(MIN_COOLDOWN_MS, ms));
  }

  const errRetryAfter = Number(err?.retryAfterSeconds || 0);
  if (Number.isFinite(errRetryAfter) && errRetryAfter > 0) {
    return Math.min(MAX_COOLDOWN_MS, Math.max(MIN_COOLDOWN_MS, Math.round(errRetryAfter * 1000)));
  }

  const msg = String(err?.message || err || '');
  const tryAgainMatch = msg.match(/try\s+again\s+in\s+([0-9.]+(?:\s*(?:ms|s|m|h))+)/i);
  if (tryAgainMatch) {
    const ms = parseDurationTokenToMs(tryAgainMatch[1]);
    if (ms > 0) return Math.min(MAX_COOLDOWN_MS, Math.max(MIN_COOLDOWN_MS, ms));
  }

  if (isAuthOrKeyFailure(err)) {
    return INVALID_KEY_COOLDOWN_MS;
  }
  return DEFAULT_RATE_LIMIT_COOLDOWN_MS;
}

export function detectUnsupportedGroqMedia(rawContents: any): {
  hasNonImageBinary: boolean;
  imageCount: number;
} {
  if (!Array.isArray(rawContents)) {
    return { hasNonImageBinary: false, imageCount: 0 };
  }
  let hasNonImageBinary = false;
  let imageCount = 0;

  for (const turn of rawContents) {
    const parts = Array.isArray(turn?.parts) ? turn.parts : [];
    for (const part of parts) {
      const mime = String(part?.inlineData?.mimeType || part?.fileData?.mimeType || '').toLowerCase();
      if (part?.fileData?.fileUri) {
        hasNonImageBinary = true;
      } else if (part?.inlineData?.data) {
        if (mime.startsWith('image/')) {
          imageCount++;
        } else {
          hasNonImageBinary = true;
        }
      }
    }
  }

  return { hasNonImageBinary, imageCount };
}

export function convertGeminiContentsToGroqMessages(
  rawContents: any,
  systemInstruction?: string,
  options?: { supportsVision?: boolean; maxImages?: number; enforceJsonObject?: boolean }
): GroqChatMessage[] {
  const messages: GroqChatMessage[] = [];
  const supportsVision = options?.supportsVision !== false;
  const maxImages = Math.max(0, options?.maxImages ?? 3);

  let sysText = String(systemInstruction || '').trim();
  if (options?.enforceJsonObject && !/\bjson\b/i.test(sysText)) {
    sysText = `${sysText}\nReturn a valid JSON object only.`.trim();
  }
  if (sysText) {
    messages.push({ role: 'system', content: sysText });
  }

  if (typeof rawContents === 'string') {
    messages.push({ role: 'user', content: rawContents });
    return messages;
  }

  if (!Array.isArray(rawContents)) {
    if (rawContents && Array.isArray(rawContents.parts)) {
      rawContents = [{ role: 'user', parts: rawContents.parts }];
    } else {
      messages.push({ role: 'user', content: String(rawContents || '') });
      return messages;
    }
  }

  // Track total images so we keep only the newest images up to Groq's limit (3 per request)
  let totalImages = 0;
  if (supportsVision && maxImages > 0) {
    for (const turn of rawContents) {
      const parts = Array.isArray(turn?.parts) ? turn.parts : [];
      for (const p of parts) {
        if (p?.inlineData?.data && String(p?.inlineData?.mimeType || '').toLowerCase().startsWith('image/')) {
          totalImages++;
        }
      }
    }
  }
  let skippedOldImages = Math.max(0, totalImages - maxImages);

  for (const turn of rawContents) {
    const role: 'user' | 'assistant' = turn?.role === 'model' || turn?.role === 'assistant' ? 'assistant' : 'user';
    const parts = Array.isArray(turn?.parts) ? turn.parts : [];
    const multiParts: GroqMessagePart[] = [];
    const textChunks: string[] = [];

    for (const p of parts) {
      if (typeof p?.text === 'string' && p.text.length > 0) {
        textChunks.push(p.text);
        multiParts.push({ type: 'text', text: p.text });
      } else if (
        p?.inlineData?.data &&
        String(p?.inlineData?.mimeType || '').toLowerCase().startsWith('image/')
      ) {
        if (!supportsVision || maxImages === 0) continue;
        if (skippedOldImages > 0) {
          skippedOldImages--;
          continue;
        }
        const mime = String(p.inlineData.mimeType).split(';')[0].trim().toLowerCase() || 'image/jpeg';
        multiParts.push({
          type: 'image_url',
          image_url: {
            url: `data:${mime};base64,${p.inlineData.data}`,
          },
        });
      }
    }

    const hasImages = multiParts.some((mp) => mp.type === 'image_url');
    if (hasImages && role === 'user') {
      messages.push({ role: 'user', content: multiParts });
    } else {
      const joined = textChunks.join('\n').trim();
      if (joined) {
        messages.push({ role, content: joined });
      }
    }
  }

  return messages.filter((m) =>
    typeof m.content === 'string' ? m.content.trim().length > 0 : m.content.length > 0
  );
}

/**
 * Splits streaming content containing `<think>...</think>` blocks across arbitrary chunk boundaries
 * into `{ text, thought }` deltas cleanly.
 */
export class ThinkTagStreamParser {
  private inThink = false;
  private carry = '';

  push(chunkText: string, explicitReasoning = ''): { text: string; thought: string } {
    let textOut = '';
    let thoughtOut = explicitReasoning || '';
    if (!chunkText) {
      return { text: textOut, thought: thoughtOut };
    }

    let buf = this.carry + chunkText;
    this.carry = '';

    while (buf.length > 0) {
      if (!this.inThink) {
        const openIdx = buf.indexOf('<think>');
        if (openIdx !== -1) {
          textOut += buf.slice(0, openIdx);
          buf = buf.slice(openIdx + 7);
          this.inThink = true;
          continue;
        }
        const partialIdx = this.findTrailingPartialTag(buf, '<think>');
        if (partialIdx !== -1) {
          textOut += buf.slice(0, partialIdx);
          this.carry = buf.slice(partialIdx);
          buf = '';
        } else {
          textOut += buf;
          buf = '';
        }
      } else {
        const closeIdx = buf.indexOf('</think>');
        if (closeIdx !== -1) {
          thoughtOut += buf.slice(0, closeIdx);
          buf = buf.slice(closeIdx + 8);
          this.inThink = false;
          continue;
        }
        const partialIdx = this.findTrailingPartialTag(buf, '</think>');
        if (partialIdx !== -1) {
          thoughtOut += buf.slice(0, partialIdx);
          this.carry = buf.slice(partialIdx);
          buf = '';
        } else {
          thoughtOut += buf;
          buf = '';
        }
      }
    }

    return { text: textOut, thought: thoughtOut };
  }

  flush(): { text: string; thought: string } {
    if (!this.carry) return { text: '', thought: '' };
    const rem = this.carry;
    this.carry = '';
    return this.inThink ? { text: '', thought: rem } : { text: rem, thought: '' };
  }

  private findTrailingPartialTag(text: string, tag: string): number {
    const maxLen = Math.min(tag.length - 1, text.length);
    for (let len = maxLen; len >= 1; len--) {
      if (text.endsWith(tag.slice(0, len))) {
        return text.length - len;
      }
    }
    return -1;
  }
}

export function extractGroqTextAndThought(rawContent: string, explicitReasoning = ''): {
  text: string;
  thought: string;
} {
  const parser = new ThinkTagStreamParser();
  const main = parser.push(rawContent, explicitReasoning);
  const tail = parser.flush();
  return {
    text: (main.text + tail.text).trim(),
    thought: (main.thought + tail.thought).trim(),
  };
}

export function stripMarkdownJsonFences(raw: string): string {
  const trimmed = String(raw || '').trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenceMatch) return fenceMatch[1].trim();
  return trimmed;
}

export interface GroqRequestOptions {
  apiKey: string;
  model: string;
  messages: GroqChatMessage[];
  stream: boolean;
  signal?: AbortSignal;
  reasoningEffort?: 'none' | 'low' | 'medium' | 'high';
  responseJsonObject?: boolean;
  temperature?: number;
  maxTokens?: number;
  fetchImpl?: typeof fetch;
}

function createProviderHttpError(
  status: number,
  message: string,
  headers?: Headers
): Error & { status: number; code: number; retryAfterSeconds?: number; headers?: Headers } {
  const err = new Error(message) as Error & {
    status: number;
    code: number;
    retryAfterSeconds?: number;
    headers?: Headers;
  };
  err.status = status;
  err.code = status;
  err.headers = headers;
  const retryHeader = headers?.get?.('retry-after');
  if (retryHeader) {
    const parsed = Number(retryHeader);
    if (Number.isFinite(parsed) && parsed > 0) {
      err.retryAfterSeconds = parsed;
    }
  }
  return err;
}

async function sendGroqHttpRequest(opts: GroqRequestOptions, omitReasoningEffort = false): Promise<Response> {
  const fetchFn = opts.fetchImpl ?? fetch;
  const body: Record<string, any> = {
    model: opts.model,
    messages: opts.messages,
    stream: opts.stream,
    temperature: opts.temperature ?? (opts.responseJsonObject ? 0.2 : 0.6),
    max_completion_tokens: opts.maxTokens ?? 4096,
  };

  if (opts.responseJsonObject) {
    body.response_format = { type: 'json_object' };
  }
  if (!omitReasoningEffort && opts.reasoningEffort && opts.model.includes('qwen')) {
    body.reasoning_effort = opts.reasoningEffort;
  }

  const resp = await fetchFn(GROQ_CHAT_COMPLETIONS_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${opts.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: opts.signal,
  });

  if (!resp.ok) {
    const rawErr = await resp.text().catch(() => '');
    let parsedMsg = rawErr;
    try {
      const jsonErr = JSON.parse(rawErr);
      parsedMsg = jsonErr?.error?.message || rawErr;
    } catch {
      // keep raw text
    }

    // Retry once without reasoning_effort if model/tier rejects that optional field (HTTP 400)
    if (
      resp.status === 400 &&
      !omitReasoningEffort &&
      body.reasoning_effort !== undefined &&
      /reasoning_effort/i.test(parsedMsg)
    ) {
      return sendGroqHttpRequest(opts, true);
    }

    throw createProviderHttpError(
      resp.status,
      `Groq HTTP ${resp.status}: ${String(parsedMsg || resp.statusText).slice(0, 360)}`,
      resp.headers
    );
  }

  return resp;
}

export async function callGroqChatCompletion(
  opts: Omit<GroqRequestOptions, 'stream'>
): Promise<{ text: string; thought: string; model: string }> {
  const resp = await sendGroqHttpRequest({ ...opts, stream: false });
  const data: any = await resp.json().catch(() => ({}));
  const msg = data?.choices?.[0]?.message || {};
  const rawContent = String(msg?.content || '');
  const rawReasoning = String(msg?.reasoning || msg?.reasoning_content || '');
  const extracted = extractGroqTextAndThought(rawContent, rawReasoning);
  return {
    text: opts.responseJsonObject ? stripMarkdownJsonFences(extracted.text) : extracted.text,
    thought: extracted.thought,
    model: String(data?.model || opts.model),
  };
}

export async function* streamGroqChatCompletion(
  opts: Omit<GroqRequestOptions, 'stream'>
): AsyncGenerator<{ text: string; thought: string }> {
  const resp = await sendGroqHttpRequest({ ...opts, stream: true });
  const reader = resp.body?.getReader?.();
  if (!reader) {
    const data: any = await resp.json().catch(() => ({}));
    const msg = data?.choices?.[0]?.message || {};
    const extracted = extractGroqTextAndThought(
      String(msg?.content || ''),
      String(msg?.reasoning || msg?.reasoning_content || '')
    );
    if (extracted.text || extracted.thought) {
      yield extracted;
    }
    return;
  }

  const decoder = new TextDecoder();
  const thinkParser = new ThinkTagStreamParser();
  let buffer = '';

  const processLine = (line: string): { text: string; thought: string } | null => {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) return null;
    const payload = trimmed.slice(5).trim();
    if (!payload || payload === '[DONE]') return null;

    let parsed: any;
    try {
      parsed = JSON.parse(payload);
    } catch {
      return null;
    }

    if (parsed?.error) {
      const msg = String(parsed.error?.message || parsed.error || 'Groq stream error');
      const code = Number(parsed.error?.status || parsed.error?.code || 500);
      throw createProviderHttpError(code, `Groq Stream Error: ${msg}`);
    }

    const delta = parsed?.choices?.[0]?.delta || {};
    const explicitReasoning = String(delta?.reasoning || delta?.reasoning_content || '');
    const contentPiece = typeof delta?.content === 'string' ? delta.content : '';
    if (!explicitReasoning && !contentPiece) return null;

    const out = thinkParser.push(contentPiece, explicitReasoning);
    if (!out.text && !out.thought) return null;
    return out;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || '';
      for (const line of lines) {
        const chunk = processLine(line);
        if (chunk) yield chunk;
      }
    }

    buffer += decoder.decode();
    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        const chunk = processLine(line);
        if (chunk) yield chunk;
      }
    }

    const tail = thinkParser.flush();
    if (tail.text || tail.thought) {
      yield tail;
    }
  } finally {
    reader.releaseLock();
  }
}

export function createGeminiClientForKey(
  Ctor: typeof GoogleGenAI,
  apiKey: string
): GoogleGenAI {
  return new Ctor({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function shouldFastFailoverSlot(err: any): boolean {
  return isRateLimitOrQuotaFailure(err) || isAuthOrKeyFailure(err);
}
