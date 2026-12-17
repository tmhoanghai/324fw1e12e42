import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Theme } from '../src/types';
import {
  applyThemeToDocument,
  getThemeDocumentClasses,
  isLightTheme,
  isTransparentCanvasTheme,
  loadInitialTheme,
  parseStoredTheme,
  THEME_HTML_CLASSES,
  THEME_STORAGE_KEY,
} from '../src/lib/themeUtils';

describe('themeUtils', () => {
  it('parses valid stored themes case-insensitively and falls back to Dark', () => {
    expect(parseStoredTheme(Theme.LIGHT)).toBe(Theme.LIGHT);
    expect(parseStoredTheme('light')).toBe(Theme.LIGHT);
    expect(parseStoredTheme('pixel')).toBe(Theme.PIXEL);
    expect(parseStoredTheme('Matrix')).toBe(Theme.MATRIX);
    expect(parseStoredTheme('Cyberpunk')).toBe(Theme.CYBERPUNK);
    expect(parseStoredTheme('Galaxy')).toBe(Theme.GALAXY);
    expect(parseStoredTheme('unknown-theme')).toBe(Theme.DARK);
    expect(parseStoredTheme(null)).toBe(Theme.DARK);
  });

  it('loads persisted theme from localStorage without overwriting with Dark', () => {
    const prevWindow = (globalThis as any).window;
    const store = new Map<string, string>([[THEME_STORAGE_KEY, Theme.GALAXY]]);
    (globalThis as any).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
      },
    };
    try {
      expect(loadInitialTheme()).toBe(Theme.GALAXY);
      store.set(THEME_STORAGE_KEY, Theme.PIXEL);
      expect(loadInitialTheme()).toBe(Theme.PIXEL);
    } finally {
      (globalThis as any).window = prevWindow;
    }
  });

  it('maps every Theme enum value including Pixel to document classes', () => {
    expect(getThemeDocumentClasses(Theme.DARK)).toEqual(['dark']);
    expect(getThemeDocumentClasses(Theme.LIGHT)).toEqual(['light']);
    expect(getThemeDocumentClasses(Theme.MATRIX)).toEqual(['matrix', 'dark']);
    expect(getThemeDocumentClasses(Theme.CYBERPUNK)).toEqual(['cyberpunk', 'dark']);
    expect(getThemeDocumentClasses(Theme.GALAXY)).toEqual(['galaxy', 'dark']);
    expect(getThemeDocumentClasses(Theme.PIXEL)).toEqual(['pixel-theme', 'dark']);
  });

  it('applies and cleans up all theme classes on documentElement', () => {
    const classes = new Set<string>(['dark', 'matrix', 'pixel-theme']);
    const attrs: Record<string, string> = {};
    const fakeDoc = {
      documentElement: {
        setAttribute: (k: string, v: string) => {
          attrs[k] = v;
        },
        classList: {
          remove: (...names: string[]) => names.forEach((n) => classes.delete(n)),
          add: (...names: string[]) => names.forEach((n) => classes.add(n)),
        },
        style: { colorScheme: '' },
      },
    } as unknown as Document;

    applyThemeToDocument(Theme.PIXEL, fakeDoc);
    expect(attrs['data-theme']).toBe(Theme.PIXEL);
    expect(Array.from(classes).sort()).toEqual(['dark', 'pixel-theme']);
    expect(fakeDoc.documentElement.style.colorScheme).toBe('dark');

    applyThemeToDocument(Theme.LIGHT, fakeDoc);
    expect(attrs['data-theme']).toBe(Theme.LIGHT);
    expect(Array.from(classes)).toEqual(['light']);
    expect(fakeDoc.documentElement.style.colorScheme).toBe('light');

    for (const c of THEME_HTML_CLASSES) {
      expect(typeof c).toBe('string');
    }
  });

  it('normalizes light check and transparent canvas themes', () => {
    expect(isLightTheme(Theme.LIGHT)).toBe(true);
    expect(isLightTheme('light')).toBe(true);
    expect(isLightTheme(Theme.DARK)).toBe(false);

    expect(isTransparentCanvasTheme(Theme.MATRIX)).toBe(true);
    expect(isTransparentCanvasTheme(Theme.CYBERPUNK)).toBe(true);
    expect(isTransparentCanvasTheme(Theme.GALAXY)).toBe(true);
    expect(isTransparentCanvasTheme(Theme.PIXEL)).toBe(true);
    expect(isTransparentCanvasTheme(Theme.DARK)).toBe(false);
    expect(isTransparentCanvasTheme(Theme.LIGHT)).toBe(false);
  });

  it('keeps @import "tailwindcss"; at the top of src/index.css', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    const firstNonEmptyLine = css
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l.length > 0);
    expect(firstNonEmptyLine).toBe('@import "tailwindcss";');
  });
});
