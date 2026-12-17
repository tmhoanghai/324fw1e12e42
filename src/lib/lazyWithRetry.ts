import React from 'react';

const CHUNK_RELOAD_STORAGE_KEY = 'tm_chunk_reload_ts';
const CHUNK_RELOAD_COOLDOWN_MS = 15000;

export function isDynamicImportError(error: unknown): boolean {
  const msg = String((error as any)?.message || error || '').toLowerCase();
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('loading chunk') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('outdated optimize dep') ||
    /cannot read properties of null \(reading ['"]use(?:memo|state|effect|ref|callback|context|reducer|layouteffect)['"]\)/i.test(msg)
  );
}

export function tryAutoReloadOnStaleChunk(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const lastTs = Number(sessionStorage.getItem(CHUNK_RELOAD_STORAGE_KEY) || '0');
    const now = Date.now();
    if (!Number.isFinite(lastTs) || now - lastTs > CHUNK_RELOAD_COOLDOWN_MS) {
      sessionStorage.setItem(CHUNK_RELOAD_STORAGE_KEY, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    // Ignore storage errors
  }
  return false;
}

export function lazyWithRetry<T extends React.ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  fallbackComponent?: T
): React.LazyExoticComponent<T> {
  return React.lazy(async () => {
    const delays = [0, 220, 550];
    let lastError: unknown;
    for (let i = 0; i < delays.length; i++) {
      if (delays[i] > 0) {
        await new Promise((resolve) => setTimeout(resolve, delays[i]));
      }
      try {
        return await loader();
      } catch (err) {
        lastError = err;
        if (!isDynamicImportError(err)) {
          break;
        }
      }
    }
    if (fallbackComponent) {
      return { default: fallbackComponent };
    }
    if (isDynamicImportError(lastError)) {
      tryAutoReloadOnStaleChunk();
    }
    throw lastError;
  });
}
