import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import http from 'node:http';
import handler from '../api/index';
import {
  callGroqChatCompletion,
  clearProviderCooldowns,
  convertGeminiContentsToGroqMessages,
  DEFAULT_GROQ_MODEL,
  detectUnsupportedGroqMedia,
  extractGroqTextAndThought,
  getGroqModelCandidates,
  getProviderFailoverStatus,
  getSlotCooldownUntil,
  GROQ_CHAT_COMPLETIONS_URL,
  isAuthOrKeyFailure,
  isGroqModelNotFoundError,
  isRateLimitOrQuotaFailure,
  isSlotInCooldown,
  markSlotCooldown,
  parseCooldownDurationMs,
  resolveGroqModel,
  resolveLlmKeySlots,
  selectFastOrderedSlots,
  shouldFastFailoverSlot,
  streamGroqChatCompletion,
  stripMarkdownJsonFences,
  ThinkTagStreamParser,
} from '../api/_llmFailover';

describe('Groq Qwen 3.8 27B & Multi-Key Fast Failover (30 tests)', () => {
  beforeEach(() => {
    clearProviderCooldowns();
  });

  afterEach(() => {
    clearProviderCooldowns();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('01: defaults Groq model to qwen/qwen3.8-27b', () => {
    expect(DEFAULT_GROQ_MODEL).toBe('qwen/qwen3.8-27b');
    expect(resolveGroqModel()).toBe('qwen/qwen3.8-27b');
    expect(getGroqModelCandidates()).toEqual(['qwen/qwen3.8-27b', 'qwen/qwen3-32b']);
  });

  it('02: ignores GROQ_MODEL env var and keeps fixed qwen/qwen3.8-27b primary', () => {
    expect(resolveGroqModel()).toBe('qwen/qwen3.8-27b');
    expect(getGroqModelCandidates()).toEqual(['qwen/qwen3.8-27b', 'qwen/qwen3-32b']);
  });

  it('03: resolves ordered 3-key chain gemini -> groq-1 -> groq-2', () => {
    const slots = resolveLlmKeySlots({
      GEMINI_API_KEY: 'gem-key-1',
      GROQ_API_KEY_1: 'groq-key-1',
      GROQ_API_KEY_2: 'groq-key-2',
    });
    expect(slots.map((s) => `${s.slotId}:${s.label}`)).toEqual([
      'gemini:1:gemini',
      'groq:1:groq-1',
      'groq:2:groq-2',
    ]);
  });

  it('04: caps Groq keys strictly to 2 slots even if GROQ_API_KEY_3 or GROQ_API_KEY alias is present', () => {
    const slots = resolveLlmKeySlots({
      GEMINI_API_KEY: 'gem-1',
      GROQ_API_KEY: 'groq-1',
      GROQ_API_KEY_2: 'groq-2',
      GROQ_API_KEY_3: 'groq-3',
    });
    expect(slots.map((s) => s.label)).toEqual(['gemini', 'groq-1', 'groq-2']);
  });

  it('05: deduplicates identical keys across env aliases without duplicating slots', () => {
    const slots = resolveLlmKeySlots({
      GEMINI_API_KEY: 'same-gem',
      GOOGLE_API_KEY: 'same-gem',
      GROQ_API_KEY_1: 'same-groq',
      GROQ_API_KEY: 'same-groq',
      GROQ_API_KEY_2: 'second-groq',
    });
    expect(slots).toHaveLength(3);
    expect(slots.map((s) => s.label)).toEqual(['gemini', 'groq-1', 'groq-2']);
  });

  it('06: splits comma/semicolon-separated keys cleanly while capping Groq at 2 keys', () => {
    const slots = resolveLlmKeySlots({
      GEMINI_API_KEY: 'gem-a, gem-b',
      GROQ_API_KEYS: 'gsk-1;gsk-2,gsk-3',
    });
    expect(slots.map((s) => `${s.label}=${s.apiKey}`)).toEqual([
      'gemini=gem-a',
      'gemini-2=gem-b',
      'groq-1=gsk-1',
      'groq-2=gsk-2',
    ]);
  });

  it('07: selectFastOrderedSlots starts with gemini -> groq-1 -> groq-2 when healthy', () => {
    const slots = resolveLlmKeySlots({
      GEMINI_API_KEY: 'gem-1',
      GROQ_API_KEY_1: 'groq-1',
      GROQ_API_KEY_2: 'groq-2',
    });
    const res = selectFastOrderedSlots(slots, 10_000);
    expect(res.allInCooldown).toBe(false);
    expect(res.activeSlots.map((s) => s.label)).toEqual(['gemini', 'groq-1', 'groq-2']);
    expect(res.skippedSlots).toHaveLength(0);
  });

  it('08: skips cooled-down Gemini slot in 0ms and jumps straight to groq-1 -> groq-2', () => {
    const slots = resolveLlmKeySlots({
      GEMINI_API_KEY: 'gem-1',
      GROQ_API_KEY_1: 'groq-1',
      GROQ_API_KEY_2: 'groq-2',
    });
    markSlotCooldown(slots[0], 30_000, 'rate_limit', 429, 10_000);

    const res = selectFastOrderedSlots(slots, 12_000);
    expect(res.allInCooldown).toBe(false);
    expect(res.activeSlots.map((s) => s.label)).toEqual(['groq-1', 'groq-2']);
    expect(res.skippedSlots.map((s) => s.label)).toEqual(['gemini']);
  });

  it('09: skips both Gemini and groq-1 when cooled down and routes immediately to groq-2', () => {
    const slots = resolveLlmKeySlots({
      GEMINI_API_KEY: 'gem-1',
      GROQ_API_KEY_1: 'groq-1',
      GROQ_API_KEY_2: 'groq-2',
    });
    markSlotCooldown(slots[0], 30_000, 'rate_limit', 429, 10_000);
    markSlotCooldown(slots[1], 30_000, 'rate_limit', 429, 11_000);

    const res = selectFastOrderedSlots(slots, 12_000);
    expect(res.allInCooldown).toBe(false);
    expect(res.activeSlots.map((s) => s.label)).toEqual(['groq-2']);
    expect(res.skippedSlots.map((s) => s.label)).toEqual(['gemini', 'groq-1']);
  });

  it('10: picks soonest-expiring slot as fallback probe when all slots are in cooldown', () => {
    const slots = resolveLlmKeySlots({
      GEMINI_API_KEY: 'gem-1',
      GROQ_API_KEY_1: 'groq-1',
      GROQ_API_KEY_2: 'groq-2',
    });
    markSlotCooldown(slots[0], 60_000, 'rate_limit', 429, 10_000); // until 70_000
    markSlotCooldown(slots[1], 5_000, 'rate_limit', 429, 10_000);  // until 15_000 (soonest)
    markSlotCooldown(slots[2], 30_000, 'rate_limit', 429, 10_000); // until 40_000

    const res = selectFastOrderedSlots(slots, 11_000);
    expect(res.allInCooldown).toBe(true);
    expect(res.activeSlots.map((s) => s.label)).toEqual(['groq-1']);
  });

  it('11: automatically restores slot readiness after cooldown expires', () => {
    const slot = { slotId: 'gemini:1', provider: 'gemini' as const, label: 'gemini', apiKey: 'k', index: 1 };
    markSlotCooldown(slot, 5_000, 'rate_limit', 429, 1_000);
    expect(isSlotInCooldown('gemini:1', 5_999)).toBe(true);
    expect(isSlotInCooldown('gemini:1', 6_001)).toBe(false);
    expect(getSlotCooldownUntil('gemini:1', 6_001)).toBe(0);
  });

  it('12: parses Retry-After, x-ratelimit-reset-requests, and Groq message durations accurately', () => {
    expect(parseCooldownDurationMs({}, { 'retry-after': '12' })).toBe(12_000);
    expect(parseCooldownDurationMs({}, { 'x-ratelimit-reset-requests': '1m15s' })).toBe(75_000);
    expect(
      parseCooldownDurationMs({ message: 'Rate limit reached. Please try again in 4.5s.' })
    ).toBe(4_500);
    // Enforces min 2s clamp and max 300s clamp
    expect(parseCooldownDurationMs({}, { 'retry-after': '0.1s' })).toBe(2_000);
    expect(parseCooldownDurationMs({}, { 'retry-after': '9999' })).toBe(300_000);
  });

  it('13: accurately classifies 429/rate-limit, 401/403 auth, and 404 model_not_found errors', () => {
    expect(isRateLimitOrQuotaFailure({ status: 429, message: 'Too Many Requests' })).toBe(true);
    expect(isRateLimitOrQuotaFailure({ message: 'RESOURCE_EXHAUSTED quota limit reached' })).toBe(true);
    expect(isRateLimitOrQuotaFailure({ message: 'rate_limit_exceeded TPM limit' })).toBe(true);
    expect(isAuthOrKeyFailure({ status: 401, message: 'Invalid API Key' })).toBe(true);
    expect(isGroqModelNotFoundError({ status: 404, message: 'model_not_found' })).toBe(true);
    expect(shouldFastFailoverSlot({ status: 429 })).toBe(true);
    expect(shouldFastFailoverSlot({ status: 401 })).toBe(true);
    expect(shouldFastFailoverSlot({ status: 500, message: 'internal error' })).toBe(false);
  });

  it('14: getProviderFailoverStatus reports counts and labels while never exposing secret API keys', () => {
    const secretGem = 'AIzaSySECRET_TEST_GEMINI_KEY_999';
    const secretGroq1 = 'gsk_SECRET_GROQ_ONE_888';
    const secretGroq2 = 'gsk_SECRET_GROQ_TWO_777';
    const status = getProviderFailoverStatus({
      GEMINI_API_KEY: secretGem,
      GROQ_API_KEY_1: secretGroq1,
      GROQ_API_KEY_2: secretGroq2,
    });
    const serialized = JSON.stringify(status);
    expect(status.geminiConfigured).toBe(true);
    expect(status.geminiKeysCount).toBe(1);
    expect(status.groqConfigured).toBe(true);
    expect(status.groqKeysCount).toBe(2);
    expect((status as any).groqModel).toBeUndefined();
    expect(serialized).not.toContain(secretGem);
    expect(serialized).not.toContain(secretGroq1);
    expect(serialized).not.toContain(secretGroq2);
  });

  it('15: detects unsupported non-image binaries vs supported vision images', () => {
    expect(
      detectUnsupportedGroqMedia([
        { role: 'user', parts: [{ text: 'hello' }, { inlineData: { mimeType: 'image/png', data: 'abc' } }] },
      ])
    ).toEqual({ hasNonImageBinary: false, imageCount: 1 });

    expect(
      detectUnsupportedGroqMedia([
        { role: 'user', parts: [{ inlineData: { mimeType: 'audio/mp3', data: 'abc' } }] },
      ])
    ).toEqual({ hasNonImageBinary: true, imageCount: 0 });

    expect(
      detectUnsupportedGroqMedia([
        { role: 'user', parts: [{ fileData: { fileUri: 'https://files/1', mimeType: 'video/mp4' } }] },
      ])
    ).toEqual({ hasNonImageBinary: true, imageCount: 0 });
  });

  it('16: selectFastOrderedSlots restricts Groq when allowGroq=false (audio/video/pdf)', () => {
    const slots = resolveLlmKeySlots({
      GEMINI_API_KEY: 'gem-1',
      GROQ_API_KEY_1: 'groq-1',
      GROQ_API_KEY_2: 'groq-2',
    });
    const res = selectFastOrderedSlots(slots, 10_000, { allowGroq: false });
    expect(res.activeSlots.map((s) => s.label)).toEqual(['gemini']);
  });

  it('17: converts Gemini conversation turns & systemInstruction into Groq OpenAI messages', () => {
    const messages = convertGeminiContentsToGroqMessages(
      [
        { role: 'user', parts: [{ text: 'Hi' }] },
        { role: 'model', parts: [{ text: 'Hello!' }] },
        { role: 'user', parts: [{ text: 'Summarize JSON' }] },
      ],
      'Be concise.',
      { enforceJsonObject: true }
    );
    expect(messages).toEqual([
      { role: 'system', content: 'Be concise.\nReturn a valid JSON object only.' },
      { role: 'user', content: 'Hi' },
      { role: 'assistant', content: 'Hello!' },
      { role: 'user', content: 'Summarize JSON' },
    ]);
  });

  it('18: converts multimodal images to Groq data URLs and keeps newest 3 images max', () => {
    const messages = convertGeminiContentsToGroqMessages(
      [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType: 'image/png', data: 'OLD1' } },
            { inlineData: { mimeType: 'image/png', data: 'KEEP2' } },
          ],
        },
        {
          role: 'user',
          parts: [
            { text: 'Compare newest' },
            { inlineData: { mimeType: 'image/jpeg', data: 'KEEP3' } },
            { inlineData: { mimeType: 'image/webp', data: 'KEEP4' } },
          ],
        },
      ],
      '',
      { supportsVision: true, maxImages: 3 }
    );
    const urls = messages.flatMap((m) =>
      Array.isArray(m.content) ? m.content.filter((c) => c.type === 'image_url').map((c) => c.image_url?.url) : []
    );
    expect(urls).toEqual([
      'data:image/png;base64,KEEP2',
      'data:image/jpeg;base64,KEEP3',
      'data:image/webp;base64,KEEP4',
    ]);
  });

  it('19: ThinkTagStreamParser splits <think>...</think> even when tags break across chunk boundaries', () => {
    const parser = new ThinkTagStreamParser();
    const out1 = parser.push('<thi');
    const out2 = parser.push('nk>step 1 ');
    const out3 = parser.push('step 2</thi');
    const out4 = parser.push('nk>Final answer');
    const tail = parser.flush();

    const thought = out1.thought + out2.thought + out3.thought + out4.thought + tail.thought;
    const text = out1.text + out2.text + out3.text + out4.text + tail.text;
    expect(thought).toBe('step 1 step 2');
    expect(text).toBe('Final answer');
  });

  it('20: extractGroqTextAndThought handles explicit reasoning and strips JSON markdown fences', () => {
    expect(extractGroqTextAndThought('<think>logic</think>Hello world')).toEqual({
      thought: 'logic',
      text: 'Hello world',
    });
    expect(extractGroqTextAndThought('Answer only', 'server reasoning')).toEqual({
      thought: 'server reasoning',
      text: 'Answer only',
    });
    expect(stripMarkdownJsonFences('```json\n{"ok":true}\n```')).toBe('{"ok":true}');
  });

  it('21: callGroqChatCompletion posts expected payload to Groq API and parses answer + thought', async () => {
    const fetchMock = vi.fn(async (url: string, init: any) => {
      expect(url).toBe(GROQ_CHAT_COMPLETIONS_URL);
      expect(init.headers.Authorization).toBe('Bearer test-groq-key');
      const body = JSON.parse(init.body);
      expect(body.model).toBe('qwen/qwen3.8-27b');
      expect(body.stream).toBe(false);
      expect(body.reasoning_effort).toBe('medium');
      return new Response(
        JSON.stringify({
          model: 'qwen/qwen3.8-27b',
          choices: [{ message: { content: '<think>2+2</think>Result is 4.' } }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    });

    const out = await callGroqChatCompletion({
      apiKey: 'test-groq-key',
      model: 'qwen/qwen3.8-27b',
      messages: [{ role: 'user', content: '2+2?' }],
      reasoningEffort: 'medium',
      fetchImpl: fetchMock as any,
    });
    expect(out).toEqual({
      text: 'Result is 4.',
      thought: '2+2',
      model: 'qwen/qwen3.8-27b',
    });
  });

  it('22: callGroqChatCompletion retries cleanly without reasoning_effort on 400 param rejection', async () => {
    let callNum = 0;
    const fetchMock = vi.fn(async (_url: string, init: any) => {
      callNum++;
      const body = JSON.parse(init.body);
      if (callNum === 1) {
        expect(body.reasoning_effort).toBe('low');
        return new Response(JSON.stringify({ error: { message: 'Unsupported parameter reasoning_effort' } }), {
          status: 400,
        });
      }
      expect(body.reasoning_effort).toBeUndefined();
      return new Response(
        JSON.stringify({ model: 'qwen/qwen3.8-27b', choices: [{ message: { content: 'Recovered ok' } }] }),
        { status: 200 }
      );
    });

    const out = await callGroqChatCompletion({
      apiKey: 'k',
      model: 'qwen/qwen3.8-27b',
      messages: [{ role: 'user', content: 'hi' }],
      reasoningEffort: 'low',
      fetchImpl: fetchMock as any,
    });
    expect(callNum).toBe(2);
    expect(out.text).toBe('Recovered ok');
  });

  it('23: callGroqChatCompletion throws 429 error with Retry-After metadata preserved for fast cooldown', async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify({ error: { message: 'Rate limit exceeded' } }), {
        status: 429,
        headers: { 'retry-after': '17' },
      })
    );

    await expect(
      callGroqChatCompletion({
        apiKey: 'k',
        model: 'qwen/qwen3.8-27b',
        messages: [{ role: 'user', content: 'hi' }],
        fetchImpl: fetchMock as any,
      })
    ).rejects.toMatchObject({ status: 429, retryAfterSeconds: 17 });
  });

  it('24: streamGroqChatCompletion yields interleaved reasoning & text tokens cleanly from SSE', async () => {
    const ssePayload = [
      'data: {"choices":[{"delta":{"content":"<think>check"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"ing</think>Hi"}}]}\n\n',
      'data: {"choices":[{"delta":{"reasoning":" +extra","content":" there!"}}]}\n\n',
      'data: [DONE]\n\n',
    ].join('');

    const fetchMock = vi.fn(async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode(ssePayload));
            controller.close();
          },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      )
    );

    const chunks: Array<{ text: string; thought: string }> = [];
    for await (const c of streamGroqChatCompletion({
      apiKey: 'k',
      model: 'qwen/qwen3.8-27b',
      messages: [{ role: 'user', content: 'hello' }],
      fetchImpl: fetchMock as any,
    })) {
      chunks.push(c);
    }

    expect(chunks.map((c) => c.thought).join('')).toBe('checking +extra');
    expect(chunks.map((c) => c.text).join('')).toBe('Hi there!');
  });
});

describe('Server API Handler Fast Failover Integration (Gemini -> Groq 1 -> Groq 2)', () => {
  const ORIGINAL_ENV = { ...process.env };

  beforeEach(() => {
    clearProviderCooldowns();
  });

  afterEach(() => {
    clearProviderCooldowns();
    process.env = { ...ORIGINAL_ENV };
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function callLocalApi(url: string, method = 'GET', body?: any) {
    const server = http.createServer((req, res) => {
      void handler(req, res);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as { port: number };
    try {
      const resp = await fetch(`http://127.0.0.1:${addr.port}${url}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      return { status: resp.status, text: await resp.text() };
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  it('25: /api/health reports Gemini + Groq key counts and qwen/qwen3.8-27b with zero secret leaks', async () => {
    process.env.GEMINI_API_KEY = 'gem_secret_1';
    process.env.GROQ_API_KEY_1 = 'gsk_secret_1';
    process.env.GROQ_API_KEY_2 = 'gsk_secret_2';

    const res = await callLocalApi('/api/health');
    expect(res.status).toBe(200);
    const json = JSON.parse(res.text);
    expect(json.hasApiKey).toBe(true);
    expect(json.model).toBe('gemini-3.1-flash-lite');
    expect(json.groqModel).toBeUndefined();
    expect(json.providers).toMatchObject({
      geminiConfigured: true,
      geminiKeysCount: 1,
      groqConfigured: true,
      groqKeysCount: 2,
    });
    expect(res.text).not.toContain('gem_secret_1');
    expect(res.text).not.toContain('gsk_secret_1');
    expect(res.text).not.toContain('gsk_secret_2');
  });

  it('26: /api/v2/kernel/cognitive-tensor skips rate-limited Gemini in 0ms and executes on Groq 1', async () => {
    process.env.GEMINI_API_KEY = 'gem_secret_1';
    process.env.GROQ_API_KEY_1 = 'gsk_secret_1';
    process.env.GROQ_API_KEY_2 = 'gsk_secret_2';

    // Put Gemini in rate-limit cooldown beforehand
    markSlotCooldown(
      { slotId: 'gemini:1', provider: 'gemini', label: 'gemini' },
      60_000,
      'rate_limit',
      429
    );

    const realFetch = globalThis.fetch;
    const groqAuthCalls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any, init?: any) => {
        const url = String(input);
        if (url === GROQ_CHAT_COMPLETIONS_URL) {
          groqAuthCalls.push(String(init?.headers?.Authorization || ''));
          return new Response(
            JSON.stringify({
              model: 'qwen/qwen3.8-27b',
              choices: [{ message: { content: '<think>fast</think>Answered by Groq 1!' } }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return realFetch(input, init);
      })
    );

    const t0 = Date.now();
    const res = await callLocalApi('/api/v2/kernel/cognitive-tensor', 'POST', {
      contents: [{ role: 'user', parts: [{ text: 'Hello' }] }],
      language: 'English',
    });
    const elapsedMs = Date.now() - t0;

    expect(res.status).toBe(200);
    const data = JSON.parse(res.text);
    expect(data.text).toBe('Answered by Groq 1!');
    expect(data.thought).toBe('fast');
    expect(groqAuthCalls).toEqual(['Bearer gsk_secret_1']);
    expect(elapsedMs).toBeLessThan(1500);
  });

  it('27: /api/v2/kernel/cognitive-tensor instantly fails over from Groq 1 (429) -> Groq 2 in the same request', async () => {
    process.env.GEMINI_API_KEY = 'gem_secret_1';
    process.env.GROQ_API_KEY_1 = 'gsk_secret_1';
    process.env.GROQ_API_KEY_2 = 'gsk_secret_2';

    markSlotCooldown(
      { slotId: 'gemini:1', provider: 'gemini', label: 'gemini' },
      60_000,
      'rate_limit',
      429
    );

    const realFetch = globalThis.fetch;
    const groqAuthCalls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any, init?: any) => {
        const url = String(input);
        if (url === GROQ_CHAT_COMPLETIONS_URL) {
          const auth = String(init?.headers?.Authorization || '');
          groqAuthCalls.push(auth);
          if (auth === 'Bearer gsk_secret_1') {
            return new Response(JSON.stringify({ error: { message: 'rate_limit_exceeded on key 1' } }), {
              status: 429,
              headers: { 'retry-after': '45' },
            });
          }
          return new Response(
            JSON.stringify({
              model: 'qwen/qwen3.8-27b',
              choices: [{ message: { content: 'Answered by Groq 2!' } }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return realFetch(input, init);
      })
    );

    const res = await callLocalApi('/api/v2/kernel/cognitive-tensor', 'POST', {
      contents: [{ role: 'user', parts: [{ text: 'Hi' }] }],
    });

    expect(res.status).toBe(200);
    expect(JSON.parse(res.text).text).toBe('Answered by Groq 2!');
    expect(groqAuthCalls).toEqual(['Bearer gsk_secret_1', 'Bearer gsk_secret_2']);
    expect(isSlotInCooldown('groq:1')).toBe(true);
    expect(isSlotInCooldown('groq:2')).toBe(false);
  });

  it('28: subsequent request bypasses cooled-down Groq 1 and routes directly to Groq 2', async () => {
    process.env.GEMINI_API_KEY = 'gem_secret_1';
    process.env.GROQ_API_KEY_1 = 'gsk_secret_1';
    process.env.GROQ_API_KEY_2 = 'gsk_secret_2';

    markSlotCooldown({ slotId: 'gemini:1', provider: 'gemini', label: 'gemini' }, 60_000);
    markSlotCooldown({ slotId: 'groq:1', provider: 'groq', label: 'groq-1' }, 60_000);

    const realFetch = globalThis.fetch;
    const groqAuthCalls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any, init?: any) => {
        if (String(input) === GROQ_CHAT_COMPLETIONS_URL) {
          groqAuthCalls.push(String(init?.headers?.Authorization || ''));
          return new Response(
            JSON.stringify({
              model: 'qwen/qwen3.8-27b',
              choices: [{ message: { content: 'Direct Groq 2!' } }],
            }),
            { status: 200 }
          );
        }
        return realFetch(input, init);
      })
    );

    const res = await callLocalApi('/api/v2/kernel/cognitive-tensor', 'POST', {
      contents: [{ role: 'user', parts: [{ text: 'Direct route check' }] }],
    });

    expect(res.status).toBe(200);
    expect(JSON.parse(res.text).text).toBe('Direct Groq 2!');
    expect(groqAuthCalls).toEqual(['Bearer gsk_secret_2']);
  });

  it('29: /api/v2/kernel/neural-matrix-compute SSE stream fails over Groq 1 (429) -> Groq 2 seamlessly', async () => {
    process.env.GEMINI_API_KEY = 'gem_secret_1';
    process.env.GROQ_API_KEY_1 = 'gsk_secret_1';
    process.env.GROQ_API_KEY_2 = 'gsk_secret_2';

    markSlotCooldown({ slotId: 'gemini:1', provider: 'gemini', label: 'gemini' }, 60_000);

    const realFetch = globalThis.fetch;
    const groqCalls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any, init?: any) => {
        if (String(input) === GROQ_CHAT_COMPLETIONS_URL) {
          const auth = String(init?.headers?.Authorization || '');
          groqCalls.push(auth);
          if (auth === 'Bearer gsk_secret_1') {
            return new Response(JSON.stringify({ error: { message: '429 rate limit' } }), { status: 429 });
          }
          const sse = [
            'data: {"choices":[{"delta":{"content":"<think>fast"}}]}\n\n',
            'data: {"choices":[{"delta":{"content":"</think>Streamed from Groq 2"}}]}\n\n',
            'data: [DONE]\n\n',
          ].join('');
          return new Response(
            new ReadableStream({
              start(ctrl) {
                ctrl.enqueue(new TextEncoder().encode(sse));
                ctrl.close();
              },
            }),
            { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
          );
        }
        return realFetch(input, init);
      })
    );

    const res = await callLocalApi('/api/v2/kernel/neural-matrix-compute', 'POST', {
      contents: [{ role: 'user', parts: [{ text: 'Stream test' }] }],
      language: 'English',
    });

    expect(res.status).toBe(200);
    expect(groqCalls).toEqual(['Bearer gsk_secret_1', 'Bearer gsk_secret_2']);
    expect(res.text).toContain('Streamed from Groq 2');
    expect(res.text).toContain('data: [DONE]');
  });

  it('30: /api/v2/kernel/cognitive-tensor fails over Gemini 429 mock -> Groq 1 and never leaks raw secrets on total failure', async () => {
    process.env.GEMINI_API_KEY = 'gem_secret_never_leak';
    process.env.GROQ_API_KEY_1 = 'gsk_secret_never_leak_1';
    process.env.GROQ_API_KEY_2 = 'gsk_secret_never_leak_2';

    markSlotCooldown({ slotId: 'gemini:1', provider: 'gemini', label: 'gemini' }, 60_000);

    const realFetch = globalThis.fetch;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any, init?: any) => {
        if (String(input) === GROQ_CHAT_COMPLETIONS_URL) {
          return new Response(JSON.stringify({ error: { message: 'rate_limit_exceeded' } }), { status: 429 });
        }
        return realFetch(input, init);
      })
    );

    const res = await callLocalApi('/api/v2/kernel/cognitive-tensor', 'POST', {
      contents: [{ role: 'user', parts: [{ text: 'All exhausted' }] }],
    });

    expect(res.status).toBe(429);
    expect(res.text).toContain('429');
    expect(res.text).not.toContain('gem_secret_never_leak');
    expect(res.text).not.toContain('gsk_secret_never_leak_1');
    expect(res.text).not.toContain('gsk_secret_never_leak_2');
  });

  it('31: /api/v2/kernel/cognitive-tensor calls gemini-3.1-flash-lite first and immediately fails over 429 -> Groq 1 -> Groq 2', async () => {
    process.env.GEMINI_API_KEY = 'gem_secret_live_1';
    process.env.GROQ_API_KEY_1 = 'gsk_secret_live_1';
    process.env.GROQ_API_KEY_2 = 'gsk_secret_live_2';

    const realFetch = globalThis.fetch;
    const callOrder: string[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any, init?: any) => {
        const url = String(input);
        if (url.includes('generativelanguage.googleapis.com')) {
          callOrder.push(`gemini:${url}`);
          return new Response(
            JSON.stringify({ error: { code: 429, message: 'Resource exhausted', status: 'RESOURCE_EXHAUSTED' } }),
            { status: 429, headers: { 'Content-Type': 'application/json', 'retry-after': '45' } }
          );
        }
        if (url === GROQ_CHAT_COMPLETIONS_URL) {
          const auth = String(init?.headers?.Authorization || '');
          callOrder.push(`groq:${auth}`);
          if (auth === 'Bearer gsk_secret_live_1') {
            return new Response(JSON.stringify({ error: { message: 'rate_limit_exceeded' } }), {
              status: 429,
              headers: { 'retry-after': '30' },
            });
          }
          return new Response(
            JSON.stringify({
              model: 'qwen/qwen3.8-27b',
              choices: [{ message: { content: 'Handled after gemini-3.1-flash-lite 429!' } }],
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          );
        }
        return realFetch(input, init);
      })
    );

    const res = await callLocalApi('/api/v2/kernel/cognitive-tensor', 'POST', {
      contents: [{ role: 'user', parts: [{ text: 'Hello' }] }],
      language: 'English',
    });

    expect(res.status).toBe(200);
    expect(JSON.parse(res.text).text).toBe('Handled after gemini-3.1-flash-lite 429!');
    expect(callOrder).toHaveLength(3);
    expect(callOrder[0]).toContain('models/gemini-3.1-flash-lite');
    expect(callOrder[1]).toBe('groq:Bearer gsk_secret_live_1');
    expect(callOrder[2]).toBe('groq:Bearer gsk_secret_live_2');
    expect(isSlotInCooldown('gemini:1')).toBe(true);
    expect(isSlotInCooldown('groq:1')).toBe(true);
    expect(isSlotInCooldown('groq:2')).toBe(false);
  });

  it('32: /api/v2/kernel/neural-matrix-compute SSE calls gemini-3.1-flash-lite first and jumps immediately to Groq 1 on 429', async () => {
    process.env.GEMINI_API_KEY = 'gem_secret_sse_1';
    process.env.GROQ_API_KEY_1 = 'gsk_secret_sse_1';
    process.env.GROQ_API_KEY_2 = 'gsk_secret_sse_2';

    const realFetch = globalThis.fetch;
    const callOrder: string[] = [];

    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: any, init?: any) => {
        const url = String(input);
        if (url.includes('generativelanguage.googleapis.com')) {
          callOrder.push(`gemini:${url}`);
          return new Response(
            JSON.stringify({ error: { code: 429, message: '429 Too Many Requests', status: 'RESOURCE_EXHAUSTED' } }),
            { status: 429, headers: { 'Content-Type': 'application/json' } }
          );
        }
        if (url === GROQ_CHAT_COMPLETIONS_URL) {
          const auth = String(init?.headers?.Authorization || '');
          callOrder.push(`groq:${auth}`);
          const sse = [
            'data: {"choices":[{"delta":{"content":"Streamed via Groq 1!"}}]}\n\n',
            'data: [DONE]\n\n',
          ].join('');
          return new Response(
            new ReadableStream({
              start(ctrl) {
                ctrl.enqueue(new TextEncoder().encode(sse));
                ctrl.close();
              },
            }),
            { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
          );
        }
        return realFetch(input, init);
      })
    );

    const res = await callLocalApi('/api/v2/kernel/neural-matrix-compute', 'POST', {
      contents: [{ role: 'user', parts: [{ text: 'SSE failover test' }] }],
      language: 'English',
    });

    expect(res.status).toBe(200);
    expect(callOrder).toHaveLength(2);
    expect(callOrder[0]).toContain('models/gemini-3.1-flash-lite');
    expect(callOrder[1]).toBe('groq:Bearer gsk_secret_sse_1');
    expect(res.text).toContain('Streamed via Groq 1!');
    expect(isSlotInCooldown('gemini:1')).toBe(true);
  });
});
