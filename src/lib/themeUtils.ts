import { useEffect, useState } from 'react';
import { Theme } from '../types';

export const THEME_STORAGE_KEY = 'tm_theme';
export const PIXEL_FONT_FAMILY = "'Pixelify Sans', 'VT323', ui-monospace, monospace";

export const THEME_HTML_CLASSES = [
  'dark',
  'light',
  'matrix',
  'cyberpunk',
  'galaxy',
  'pixel-theme',
] as const;

export function parseStoredTheme(raw: string | null | undefined): Theme {
  if (!raw) return Theme.DARK;
  const trimmed = raw.trim();
  const values = Object.values(Theme);
  if (values.includes(trimmed as Theme)) {
    return trimmed as Theme;
  }
  const lower = trimmed.toLowerCase();
  const matched = values.find((t) => t.toLowerCase() === lower);
  return matched || Theme.DARK;
}

export function loadInitialTheme(): Theme {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return Theme.DARK;
    }
    return parseStoredTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return Theme.DARK;
  }
}

export function getThemeDocumentClasses(theme: Theme): string[] {
  switch (theme) {
    case Theme.LIGHT:
      return ['light'];
    case Theme.MATRIX:
      return ['matrix', 'dark'];
    case Theme.CYBERPUNK:
      return ['cyberpunk', 'dark'];
    case Theme.GALAXY:
      return ['galaxy', 'dark'];
    case Theme.PIXEL:
      return ['pixel-theme', 'dark'];
    case Theme.DARK:
    default:
      return ['dark'];
  }
}

export function isLightTheme(theme: Theme | string | undefined): boolean {
  const lower = String(theme || '').trim().toLowerCase();
  return lower === 'light' || lower === 'nature';
}

export function isTransparentCanvasTheme(theme: Theme): boolean {
  return (
    theme === Theme.MATRIX ||
    theme === Theme.CYBERPUNK ||
    theme === Theme.GALAXY ||
    theme === Theme.PIXEL
  );
}

export function isPixelThemeActive(doc?: Document): boolean {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : undefined);
  if (!targetDoc) return false;
  const root = targetDoc.documentElement;
  return root.classList.contains('pixel-theme') || root.getAttribute('data-theme') === Theme.PIXEL;
}

export function useIsPixelTheme(): boolean {
  const [isPixel, setIsPixel] = useState<boolean>(() => isPixelThemeActive());

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const sync = () => setIsPixel(isPixelThemeActive(document));
    sync();

    if (typeof MutationObserver === 'undefined') return;
    const obs = new MutationObserver(sync);
    obs.observe(root, { attributes: true, attributeFilter: ['class', 'data-theme'] });
    return () => obs.disconnect();
  }, []);

  return isPixel;
}

export function applyThemeToDocument(theme: Theme, doc: Document = document): void {
  const root = doc.documentElement;
  root.setAttribute('data-theme', theme);
  root.classList.remove(...THEME_HTML_CLASSES);
  root.classList.add(...getThemeDocumentClasses(theme));
  root.style.colorScheme = isLightTheme(theme) ? 'light' : 'dark';
}
