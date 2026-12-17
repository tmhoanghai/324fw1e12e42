export interface CachedAudioChunk {
  bytes: Uint8Array;
  mimeType: string;
  segmentHash?: string;
  segmentText?: string;
}

export interface CachedNarrationEntry {
  contentKey: string;
  messageKey?: string;
  chunks: CachedAudioChunk[];
  savedAt: number;
  decodedBuffers?: AudioBuffer[];
  decodedCtx?: AudioContext | null;
}

export interface CachedSpeechSegment {
  segmentHash: string;
  narratorId: string;
  segmentText: string;
  bytes: Uint8Array;
  mimeType: string;
  savedAt: number;
  decodedBuffer?: AudioBuffer | null;
  decodedCtx?: AudioContext | null;
}

export interface NarrationCacheKeySet {
  contentKey: string;
  messageKey?: string;
}

const MAX_MEMORY_CACHE_ENTRIES = 40;
const MAX_IDB_CACHE_ENTRIES = 25;
const MAX_SEGMENT_MEMORY_ENTRIES = 160;
const MAX_SEGMENT_IDB_ENTRIES = 200;
const IDB_NAME = 'themaster_narrator_audio_cache_v1';
const IDB_VERSION = 2;
const IDB_STORE = 'clips';
const IDB_SEGMENT_STORE = 'segments';

const memoryAudioCache = new Map<string, CachedNarrationEntry>();
const messageKeyToContentKey = new Map<string, string>();
const memorySegmentCache = new Map<string, CachedSpeechSegment>();
const idbKnownSegmentHashes = new Map<string, string>(); // segmentHash -> narratorId
let idbIndexWarmed = false;
let idbWarmPromise: Promise<void> | null = null;

function fnv1aDualHex(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

export function buildNarrationCacheKeys(params: {
  narratorId: string;
  text: string;
  userPrompt?: string;
  isWorkTask?: boolean;
  messageId?: string;
}): NarrationCacheKeySet {
  const normNarrator = String(params.narratorId || 'lookout3d').trim().toLowerCase();
  const normText = String(params.text || '').replace(/\s+/g, ' ').trim();
  const normPrompt = String(params.userPrompt || '').replace(/\s+/g, ' ').trim();
  const workFlag = params.isWorkTask ? '1' : '0';
  const textHash = fnv1aDualHex(normText);
  const promptHash = fnv1aDualHex(normPrompt);
  const contentKey = `v1:${normNarrator}:${workFlag}:${textHash}:${promptHash}`;
  const msgId = String(params.messageId || '').trim();
  const messageKey = msgId && !msgId.startsWith('__')
    ? `msg:${msgId}:${normNarrator}:${textHash}`
    : undefined;
  return { contentKey, messageKey };
}

function touchMemoryEntry(entry: CachedNarrationEntry) {
  memoryAudioCache.delete(entry.contentKey);
  memoryAudioCache.set(entry.contentKey, entry);
  if (entry.messageKey) {
    messageKeyToContentKey.delete(entry.messageKey);
    messageKeyToContentKey.set(entry.messageKey, entry.contentKey);
  }
  while (memoryAudioCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryAudioCache.keys().next().value;
    if (!oldestKey) break;
    const evicted = memoryAudioCache.get(oldestKey);
    memoryAudioCache.delete(oldestKey);
    if (evicted?.messageKey) {
      messageKeyToContentKey.delete(evicted.messageKey);
    }
  }
}

function touchSegmentEntry(seg: CachedSpeechSegment) {
  memorySegmentCache.delete(seg.segmentHash);
  memorySegmentCache.set(seg.segmentHash, seg);
  idbKnownSegmentHashes.set(seg.segmentHash, seg.narratorId);
  while (memorySegmentCache.size > MAX_SEGMENT_MEMORY_ENTRIES) {
    const oldestKey = memorySegmentCache.keys().next().value;
    if (!oldestKey) break;
    memorySegmentCache.delete(oldestKey);
  }
}

function openAudioCacheDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE, { keyPath: 'contentKey' });
        }
        if (!db.objectStoreNames.contains(IDB_SEGMENT_STORE)) {
          db.createObjectStore(IDB_SEGMENT_STORE, { keyPath: 'segmentHash' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readFromIdb(keys: NarrationCacheKeySet): Promise<CachedNarrationEntry | null> {
  const db = await openAudioCacheDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const parseRecord = (record: any): CachedNarrationEntry | null => {
        if (!record || !Array.isArray(record.chunks) || record.chunks.length === 0) {
          return null;
        }
        const chunks: CachedAudioChunk[] = record.chunks
          .map((c: any) => ({
            bytes: c?.bytes instanceof Uint8Array ? c.bytes : new Uint8Array(c?.bytes || []),
            mimeType: typeof c?.mimeType === 'string' && c.mimeType ? c.mimeType : 'audio/mpeg',
            segmentHash: typeof c?.segmentHash === 'string' ? c.segmentHash : undefined,
            segmentText: typeof c?.segmentText === 'string' ? c.segmentText : undefined,
          }))
          .filter((c: CachedAudioChunk) => c.bytes.byteLength > 0);
        if (chunks.length === 0) return null;
        return {
          contentKey: String(record.contentKey),
          messageKey: typeof record.messageKey === 'string' ? record.messageKey : undefined,
          chunks,
          savedAt: typeof record.savedAt === 'number' ? record.savedAt : Date.now(),
        };
      };

      const req = store.get(keys.contentKey);
      req.onsuccess = () => {
        const direct = parseRecord(req.result);
        if (direct) {
          resolve(direct);
          return;
        }
        if (!keys.messageKey) {
          resolve(null);
          return;
        }
        const allReq = store.getAll();
        allReq.onsuccess = () => {
          const all = Array.isArray(allReq.result) ? allReq.result : [];
          const match = all.find((r: any) => r?.messageKey === keys.messageKey);
          resolve(parseRecord(match));
        };
        allReq.onerror = () => resolve(null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function writeToIdb(entry: CachedNarrationEntry): Promise<void> {
  const db = await openAudioCacheDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put({
        contentKey: entry.contentKey,
        messageKey: entry.messageKey,
        chunks: entry.chunks.map((c) => ({
          bytes: new Uint8Array(c.bytes),
          mimeType: c.mimeType,
          ...(c.segmentHash ? { segmentHash: c.segmentHash } : {}),
          ...(c.segmentText ? { segmentText: c.segmentText } : {}),
        })),
        savedAt: entry.savedAt,
      });

      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const all = Array.isArray(getAllReq.result) ? getAllReq.result : [];
        if (all.length > MAX_IDB_CACHE_ENTRIES) {
          all.sort((a: any, b: any) => (Number(a?.savedAt) || 0) - (Number(b?.savedAt) || 0));
          const excess = all.length - MAX_IDB_CACHE_ENTRIES;
          for (let i = 0; i < excess; i++) {
            if (all[i]?.contentKey && all[i].contentKey !== entry.contentKey) {
              store.delete(all[i].contentKey);
            }
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function writeSegmentsToIdb(segments: CachedSpeechSegment[]): Promise<void> {
  if (segments.length === 0) return;
  const db = await openAudioCacheDb();
  if (!db || !db.objectStoreNames.contains(IDB_SEGMENT_STORE)) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_SEGMENT_STORE, 'readwrite');
      const store = tx.objectStore(IDB_SEGMENT_STORE);
      const writtenKeys = new Set<string>();
      for (const seg of segments) {
        if (!seg.segmentHash || seg.bytes.byteLength === 0) continue;
        writtenKeys.add(seg.segmentHash);
        store.put({
          segmentHash: seg.segmentHash,
          narratorId: seg.narratorId,
          segmentText: seg.segmentText,
          bytes: new Uint8Array(seg.bytes),
          mimeType: seg.mimeType || 'audio/mpeg',
          savedAt: seg.savedAt,
        });
      }

      const getAllReq = store.getAll();
      getAllReq.onsuccess = () => {
        const all = Array.isArray(getAllReq.result) ? getAllReq.result : [];
        if (all.length > MAX_SEGMENT_IDB_ENTRIES) {
          all.sort((a: any, b: any) => (Number(a?.savedAt) || 0) - (Number(b?.savedAt) || 0));
          const excess = all.length - MAX_SEGMENT_IDB_ENTRIES;
          for (let i = 0; i < excess; i++) {
            const key = all[i]?.segmentHash;
            if (key && !writtenKeys.has(key)) {
              store.delete(key);
              idbKnownSegmentHashes.delete(key);
            }
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

function parseSegmentRecord(rec: any): CachedSpeechSegment | null {
  if (!rec || !rec.segmentHash) return null;
  const bytes = rec.bytes instanceof Uint8Array ? rec.bytes : new Uint8Array(rec.bytes || []);
  if (bytes.byteLength === 0) return null;
  return {
    segmentHash: String(rec.segmentHash),
    narratorId: String(rec.narratorId || 'lookout3d').toLowerCase(),
    segmentText: String(rec.segmentText || ''),
    bytes,
    mimeType: typeof rec.mimeType === 'string' && rec.mimeType ? rec.mimeType : 'audio/mpeg',
    savedAt: typeof rec.savedAt === 'number' ? rec.savedAt : Date.now(),
  };
}

export async function warmSegmentIndexFromIdb(): Promise<void> {
  if (idbIndexWarmed) return;
  if (idbWarmPromise) return idbWarmPromise;
  idbWarmPromise = (async () => {
    const db = await openAudioCacheDb();
    if (!db || !db.objectStoreNames.contains(IDB_SEGMENT_STORE)) {
      idbIndexWarmed = true;
      return;
    }
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(IDB_SEGMENT_STORE, 'readonly');
        const store = tx.objectStore(IDB_SEGMENT_STORE);
        const req = store.getAll();
        req.onsuccess = () => {
          const all = Array.isArray(req.result) ? req.result : [];
          for (const rec of all) {
            const parsed = parseSegmentRecord(rec);
            if (parsed) {
              touchSegmentEntry(parsed);
            }
          }
          idbIndexWarmed = true;
          resolve();
        };
        req.onerror = () => {
          idbIndexWarmed = true;
          resolve();
        };
      } catch {
        idbIndexWarmed = true;
        resolve();
      }
    });
  })();
  return idbWarmPromise;
}

export function getCachedSpeechSegmentSync(segmentHash: string): CachedSpeechSegment | null {
  if (!segmentHash) return null;
  const hit = memorySegmentCache.get(segmentHash);
  if (hit && hit.bytes.byteLength > 0) {
    touchSegmentEntry(hit);
    return hit;
  }
  return null;
}

export async function getCachedSpeechSegments(
  segmentHashes: string[]
): Promise<Map<string, CachedSpeechSegment>> {
  const result = new Map<string, CachedSpeechSegment>();
  const missing: string[] = [];

  for (const hash of segmentHashes) {
    if (!hash) continue;
    const mem = getCachedSpeechSegmentSync(hash);
    if (mem) {
      result.set(hash, mem);
    } else {
      missing.push(hash);
    }
  }

  if (missing.length === 0) return result;

  const db = await openAudioCacheDb();
  if (!db || !db.objectStoreNames.contains(IDB_SEGMENT_STORE)) return result;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_SEGMENT_STORE, 'readonly');
      const store = tx.objectStore(IDB_SEGMENT_STORE);
      let pending = missing.length;
      const doneOne = () => {
        pending--;
        if (pending <= 0) resolve();
      };
      for (const hash of missing) {
        const req = store.get(hash);
        req.onsuccess = () => {
          const parsed = parseSegmentRecord(req.result);
          if (parsed) {
            touchSegmentEntry(parsed);
            result.set(hash, parsed);
          }
          doneOne();
        };
        req.onerror = doneOne;
      }
    } catch {
      resolve();
    }
  });

  return result;
}

export function setCachedSpeechSegments(
  segments: Array<{
    segmentHash: string;
    narratorId: string;
    segmentText: string;
    bytes: Uint8Array;
    mimeType?: string;
    decodedBuffer?: AudioBuffer | null;
    decodedCtx?: AudioContext | null;
  }>
): CachedSpeechSegment[] {
  const saved: CachedSpeechSegment[] = [];
  const now = Date.now();
  for (const item of segments) {
    if (!item.segmentHash || !(item.bytes instanceof Uint8Array) || item.bytes.byteLength === 0) continue;
    const existing = memorySegmentCache.get(item.segmentHash);
    const entry: CachedSpeechSegment = {
      segmentHash: item.segmentHash,
      narratorId: String(item.narratorId || 'lookout3d').toLowerCase(),
      segmentText: String(item.segmentText || ''),
      bytes: item.bytes,
      mimeType: item.mimeType || 'audio/mpeg',
      savedAt: now,
      decodedBuffer: item.decodedBuffer ?? existing?.decodedBuffer ?? null,
      decodedCtx: item.decodedCtx ?? existing?.decodedCtx ?? null,
    };
    touchSegmentEntry(entry);
    saved.push(entry);
  }
  if (saved.length > 0) {
    void writeSegmentsToIdb(saved);
  }
  return saved;
}

export function updateCachedSegmentDecodedBuffer(
  segmentHash: string,
  decodedBuffer: AudioBuffer,
  decodedCtx: AudioContext | null
): void {
  if (!segmentHash) return;
  const entry = memorySegmentCache.get(segmentHash);
  if (!entry) return;
  entry.decodedBuffer = decodedBuffer;
  entry.decodedCtx = decodedCtx;
  touchSegmentEntry(entry);
}

export function listCachedSegmentHashes(narratorId?: string): string[] {
  const normNarrator = narratorId ? String(narratorId).trim().toLowerCase() : '';
  const hashes = new Set<string>();
  for (const [hash, seg] of memorySegmentCache.entries()) {
    if (!normNarrator || seg.narratorId === normNarrator || hash === 'seg:grox:asset_aight_bet_mp3') {
      hashes.add(hash);
    }
  }
  for (const [hash, owner] of idbKnownSegmentHashes.entries()) {
    if (!normNarrator || owner === normNarrator || hash === 'seg:grox:asset_aight_bet_mp3') {
      hashes.add(hash);
    }
  }
  return Array.from(hashes);
}

export function getCachedNarrationAudioSync(keys: NarrationCacheKeySet): CachedNarrationEntry | null {
  const direct = memoryAudioCache.get(keys.contentKey);
  if (direct && direct.chunks.length > 0) {
    touchMemoryEntry(direct);
    return direct;
  }
  if (keys.messageKey) {
    const mappedKey = messageKeyToContentKey.get(keys.messageKey);
    if (mappedKey) {
      const byMsg = memoryAudioCache.get(mappedKey);
      if (byMsg && byMsg.chunks.length > 0) {
        touchMemoryEntry(byMsg);
        return byMsg;
      }
    }
  }
  return null;
}

export async function getCachedNarrationAudio(keys: NarrationCacheKeySet): Promise<CachedNarrationEntry | null> {
  const memHit = getCachedNarrationAudioSync(keys);
  if (memHit) return memHit;

  const idbHit = await readFromIdb(keys);
  if (idbHit && idbHit.chunks.length > 0) {
    touchMemoryEntry(idbHit);
    return idbHit;
  }
  return null;
}

export function setCachedNarrationAudio(
  keys: NarrationCacheKeySet,
  chunks: CachedAudioChunk[],
  decodedBuffers?: AudioBuffer[],
  decodedCtx?: AudioContext | null
): CachedNarrationEntry | null {
  if (!Array.isArray(chunks) || chunks.length === 0) return null;
  const entry: CachedNarrationEntry = {
    contentKey: keys.contentKey,
    messageKey: keys.messageKey,
    chunks,
    savedAt: Date.now(),
    decodedBuffers,
    decodedCtx: decodedCtx || null,
  };
  touchMemoryEntry(entry);
  void writeToIdb(entry);
  return entry;
}

export function updateCachedDecodedBuffers(
  keys: NarrationCacheKeySet,
  decodedBuffers: AudioBuffer[],
  decodedCtx: AudioContext | null
): void {
  const entry = getCachedNarrationAudioSync(keys);
  if (!entry) return;
  entry.decodedBuffers = decodedBuffers;
  entry.decodedCtx = decodedCtx;
  touchMemoryEntry(entry);
}

export function clearNarrationAudioCache(): void {
  memoryAudioCache.clear();
  messageKeyToContentKey.clear();
  memorySegmentCache.clear();
  idbKnownSegmentHashes.clear();
  idbIndexWarmed = false;
  idbWarmPromise = null;
}
