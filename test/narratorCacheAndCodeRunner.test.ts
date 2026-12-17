import { describe, expect, it, beforeEach } from 'vitest';
import {
  buildNarrationCacheKeys,
  clearNarrationAudioCache,
  getCachedNarrationAudio,
  getCachedNarrationAudioSync,
  getCachedSpeechSegmentSync,
  getCachedSpeechSegments,
  listCachedSegmentHashes,
  setCachedNarrationAudio,
  setCachedSpeechSegments,
  updateCachedDecodedBuffers,
} from '../src/lib/narratorAudioCache';
import { buildWorkspaceProject } from '../src/lib/workspaceBuilder';
import {
  isRetryableTradingFetchError,
  retryTradingFetcherWithBackoff,
} from '../api/_app';
import { getSystemPrompt } from '../src/lib/neuralBridge';
import { isDynamicImportError } from '../src/lib/lazyWithRetry';
import { AIMode, Language } from '../src/types';

describe('narratorAudioCache', () => {
  beforeEach(() => {
    clearNarrationAudioCache();
  });

  it('builds distinct keys across narrators and work task flags', () => {
    const groxWork = buildNarrationCacheKeys({
      narratorId: 'grox',
      text: 'Done building the chart.',
      userPrompt: 've bieu do giup minh',
      isWorkTask: true,
      messageId: 'msg-1',
    });
    const groxChill = buildNarrationCacheKeys({
      narratorId: 'grox',
      text: 'Done building the chart.',
      userPrompt: 've bieu do giup minh',
      isWorkTask: false,
      messageId: 'msg-1',
    });
    const lookout = buildNarrationCacheKeys({
      narratorId: 'lookout3d',
      text: 'Done building the chart.',
      userPrompt: 've bieu do giup minh',
      isWorkTask: true,
      messageId: 'msg-1',
    });

    expect(groxWork.contentKey).not.toBe(groxChill.contentKey);
    expect(groxWork.contentKey).not.toBe(lookout.contentKey);
  });

  it('hits synchronously by exact key and by messageKey fallback without calling API again', async () => {
    const initialKeys = buildNarrationCacheKeys({
      narratorId: 'grox',
      text: 'Hello there, finished!',
      userPrompt: 'lam giup minh bai nay',
      isWorkTask: true,
      messageId: 'msg-42',
    });
    const sampleBytes = new Uint8Array([1, 2, 3, 4]);
    setCachedNarrationAudio(initialKeys, [{ bytes: sampleBytes, mimeType: 'audio/mpeg' }]);

    const syncExact = getCachedNarrationAudioSync(initialKeys);
    expect(syncExact?.chunks).toHaveLength(1);
    expect(Array.from(syncExact?.chunks[0].bytes || [])).toEqual([1, 2, 3, 4]);

    const replayKeysWithoutPrompt = buildNarrationCacheKeys({
      narratorId: 'grox',
      text: 'Hello there, finished!',
      userPrompt: '',
      isWorkTask: false,
      messageId: 'msg-42',
    });
    const syncFallback = getCachedNarrationAudioSync(replayKeysWithoutPrompt);
    expect(syncFallback?.chunks).toHaveLength(1);

    const asyncFallback = await getCachedNarrationAudio(replayKeysWithoutPrompt);
    expect(asyncFallback?.chunks).toHaveLength(1);
  });

  it('evicts oldest entries beyond 40 cached clips', () => {
    for (let i = 0; i < 45; i++) {
      const k = buildNarrationCacheKeys({
        narratorId: 'grox',
        text: `Clip number ${i}`,
        messageId: `m-${i}`,
      });
      setCachedNarrationAudio(k, [{ bytes: new Uint8Array([i + 1]), mimeType: 'audio/mpeg' }]);
    }

    const evicted = getCachedNarrationAudioSync(
      buildNarrationCacheKeys({ narratorId: 'grox', text: 'Clip number 0', messageId: 'm-0' })
    );
    const retained = getCachedNarrationAudioSync(
      buildNarrationCacheKeys({ narratorId: 'grox', text: 'Clip number 44', messageId: 'm-44' })
    );
    expect(evicted).toBeNull();
    expect(retained?.chunks[0].bytes[0]).toBe(45);
  });

  it('stores and reuses granular speech segments across re-triggers and tracks decoded buffers', async () => {
    setCachedSpeechSegments([
      {
        segmentHash: 'seg:grox:asset_aight_bet_mp3',
        narratorId: 'grox',
        segmentText: '__aight_bet_mp3__',
        bytes: new Uint8Array([9, 8, 7]),
        mimeType: 'audio/mpeg',
      },
      {
        segmentHash: 'seg:grox:chunk1',
        narratorId: 'grox',
        segmentText: "[playful]let's [playful] go!!",
        bytes: new Uint8Array([5, 6, 7]),
        mimeType: 'audio/mpeg',
      },
      {
        segmentHash: 'seg:lookout3d:chunk2',
        narratorId: 'lookout3d',
        segmentText: "Everything is solid, let's go!",
        bytes: new Uint8Array([1, 2]),
        mimeType: 'audio/mpeg',
      },
    ]);

    const groxHashes = listCachedSegmentHashes('grox');
    expect(groxHashes).toContain('seg:grox:asset_aight_bet_mp3');
    expect(groxHashes).toContain('seg:grox:chunk1');
    expect(groxHashes).not.toContain('seg:lookout3d:chunk2');

    const segSync = getCachedSpeechSegmentSync('seg:grox:chunk1');
    expect(Array.from(segSync?.bytes || [])).toEqual([5, 6, 7]);

    const fetchedMap = await getCachedSpeechSegments([
      'seg:grox:asset_aight_bet_mp3',
      'seg:grox:chunk1',
      'seg:missing:hash',
    ]);
    expect(fetchedMap.size).toBe(2);

    const k = buildNarrationCacheKeys({ narratorId: 'grox', text: 'Test clip', messageId: 'm-seg' });
    setCachedNarrationAudio(k, [{ bytes: new Uint8Array([1, 2]), mimeType: 'audio/mpeg' }]);
    const mockBuffer = { duration: 1.5 } as unknown as AudioBuffer;
    updateCachedDecodedBuffers(k, [mockBuffer], null);
    expect(getCachedNarrationAudioSync(k)?.decodedBuffers).toHaveLength(1);
  });
});

describe('workspaceBuilder standalone JS/TS console fallback', () => {
  it('includes console capture and terminal output fallback for non-React TypeScript files', () => {
    const built = buildWorkspaceProject(
      [
        {
          path: 'main.ts',
          name: 'main.ts',
          mimeType: 'text/typescript',
          size: 64,
          content: 'const total: number = 21 * 2;\nconsole.log("Result:", total);',
          isBinary: false,
        },
      ],
      'ts-console-test'
    );

    expect(built.mode).toBe('web');
    expect(built.framework).toBe('TypeScript Web');
    expect(built.html).toContain('window.__TM_CONSOLE_LOGS__');
    expect(built.html).toContain('!IS_REACT_PROJECT && rootEl && rootEl.children.length === 0');
    expect(built.html).toContain('Output · ');
  });
});

describe('trading market fetcher exponential backoff', () => {
  it('detects retryable 429/transient errors and retries with exponential delays', async () => {
    expect(isRetryableTradingFetchError(Object.assign(new Error('HTTP 429'), { status: 429 }))).toBe(true);
    expect(isRetryableTradingFetchError(new Error('Không lấy được dữ liệu TradingView/OHLCV'))).toBe(true);
    expect(isRetryableTradingFetchError(Object.assign(new Error('Bad Request'), { status: 400 }))).toBe(false);

    const waits: number[] = [];
    let attempts = 0;
    const result = await retryTradingFetcherWithBackoff(
      async () => {
        attempts++;
        if (attempts < 4) {
          throw Object.assign(new Error('Too Many Requests 429'), { status: 429 });
        }
        return 'ok-quote';
      },
      {
        maxAttempts: 4,
        baseDelayMs: 350,
        maxDelayMs: 4000,
        jitterRatio: 0,
        sleepFn: async (ms) => {
          waits.push(ms);
        },
      }
    );

    expect(result).toBe('ok-quote');
    expect(attempts).toBe(4);
    expect(waits).toEqual([350, 700, 1400]);
  });

  it('fails fast on non-retryable 400 error without sleeping', async () => {
    const waits: number[] = [];
    let attempts = 0;
    await expect(
      retryTradingFetcherWithBackoff(
        async () => {
          attempts++;
          throw Object.assign(new Error('Invalid ticker symbol'), { status: 400 });
        },
        {
          maxAttempts: 4,
          sleepFn: async (ms) => {
            waits.push(ms);
          },
        }
      )
    ).rejects.toThrow('Invalid ticker symbol');
    expect(attempts).toBe(1);
    expect(waits).toEqual([]);
  });
});

describe('fast prompt compaction and resilient dynamic imports', () => {
  it('compacts getSystemPrompt for plain Q&A while retaining relevant schemas on demand', () => {
    const fullPrompt = getSystemPrompt(AIMode.CHAT, Language.ENGLISH, '', '', false, 1);
    const leanQaPrompt = getSystemPrompt(AIMode.CHAT, Language.ENGLISH, '', '', false, 1, {
      userPrompt: 'What is HTTP 404?',
      hasWorkspace: false,
      hasAttachments: false,
    });
    expect(fullPrompt.length).toBeGreaterThan(7000);
    expect(fullPrompt.length).toBeGreaterThan(leanQaPrompt.length * 2);
    expect(leanQaPrompt.length).toBeLessThan(3500);
    expect(leanQaPrompt).not.toContain('model3d');
    expect(leanQaPrompt).not.toContain('ddos_map');

    const model3dPrompt = getSystemPrompt(AIMode.CHAT, Language.ENGLISH, '', '', false, 1, {
      userPrompt: 'Vẽ mô hình 3D tesseract',
      hasWorkspace: false,
      hasAttachments: false,
    });
    expect(model3dPrompt).toContain('model3d');
  });

  it('detects dynamic module fetch errors accurately', () => {
    expect(
      isDynamicImportError(
        new Error('Failed to fetch dynamically imported module: https://example.com/src/components/LazySyntaxHighlighter.tsx')
      )
    ).toBe(true);
    expect(isDynamicImportError(new Error('Invalid JSON input'))).toBe(false);
  });
});
