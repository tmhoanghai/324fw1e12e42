
import React, { useState, useEffect, useRef, Suspense } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

import { lazyWithRetry } from '../lib/lazyWithRetry';
import type { LazySyntaxHighlighterProps } from './LazySyntaxHighlighter';

const PlainCodeFallback: React.FC<LazySyntaxHighlighterProps> = ({ code, customStyle }) => (
  <pre
    className="m-0 bg-transparent text-[0.85rem] leading-[1.45rem] font-mono text-zinc-200 whitespace-pre"
    style={customStyle}
  >
    <code>{code}</code>
  </pre>
);

const LazySyntaxHighlighter = lazyWithRetry(
  () => import('./LazySyntaxHighlighter'),
  PlainCodeFallback
);
const UniversalChartRenderer = lazyWithRetry(() => import('./UniversalChartRenderer').then(m => ({ default: m.UniversalChartRenderer })));
const TradingViewChart = lazyWithRetry(() => import('./TradingViewChart').then(m => ({ default: m.TradingViewChart })));
const SpreadsheetTableBlock = lazyWithRetry(() => import('./SpreadsheetTableBlock').then(m => ({ default: m.SpreadsheetTableBlock })));
const Model3DPanel = lazyWithRetry(() => import('./Model3DPanel').then(m => ({ default: m.Model3DPanel })));
const ThreeDViewer = lazyWithRetry(() => import('./ThreeDViewer').then(m => ({ default: m.ThreeDViewer })));
const Shape2DPanel = lazyWithRetry(() => import('./Shape2DPanel').then(m => ({ default: m.Shape2DPanel })));
const PhysicsSimulationBox = lazyWithRetry(() => import('./PhysicsSimulationBox').then(m => ({ default: m.PhysicsSimulationBox })));
import { FolderTree, Folder, FolderOpen, FileCode2, Copy, Check, Download, ChevronRight, ChevronDown, ChevronUp, Maximize2, Minimize2, Play, Eye, Terminal, X, FolderCheck } from 'lucide-react';
import {
  extractDallePromptText,
  isDalleToolJsonPayload,
  isPhysicsOrBlackHolePrompt,
} from '../lib/physicsSimHelpers';
import { MATH_TOKEN_REGEX, protectMarkdownMath } from '../lib/markdownMath';
import {
  downloadDocx,
  downloadPptx,
  downloadPdf,
  parsePptxContent,
  isDirectoryTreeText,
  triggerBlobDownload,
  resolveImageDisplaySrc,
  stripFileOperationMarkers,
} from '../lib/fileGenerator';
import { ChessProfileWidget } from './ChessProfileWidget';
import { FileBrandIcon } from './FileBrandIcon';
import { TranslationStrings, WorkspaceFile, Language } from '../types';
import { getUiExtras, normalizeAppLanguage } from '../lib/i18nExtended';
import { isLightTheme } from '../lib/themeUtils';
import { isSurgicalPatchBody } from '../lib/filePatcher';
import { synthesizeCircuitConfigFromFirmware } from '../lib/circuitEdaEngine';
type CanvasDrawCommand = import('../lib/graphicsGameRunner').CanvasDrawCommand;

export interface FilePatchBlock {
  path: string;
  rawBody: string;
}

let lastMermaidTheme: string | null = null;
async function ensureMermaid(theme: 'dark' | 'light' | 'default' = 'dark') {
  const { default: mermaid } = await import('mermaid');
  if (lastMermaidTheme !== theme) {
    mermaid.initialize({
      startOnLoad: false,
      theme: theme === 'dark' ? 'dark' : 'default',
      securityLevel: 'loose',
      fontFamily: 'Inter, sans-serif',
    });
    lastMermaidTheme = theme;
  }
  return mermaid;
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

declare global {
  interface Window {
    katex: any;
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
    Babel?: {
      transform: (code: string, opts?: any) => { code?: string };
    };
    __tmBabelPromise?: Promise<any>;
    loadPyodide?: (options?: { indexURL?: string }) => Promise<any>;
    __tmPyodidePromise?: Promise<any>;
  }
}

export const getBabelRuntime = async (): Promise<any> => {
  if (typeof window === 'undefined') return null;
  if (window.Babel && typeof window.Babel.transform === 'function') {
    return window.Babel;
  }
  if (!window.__tmBabelPromise) {
    window.__tmBabelPromise = new Promise<any>((resolve) => {
      const existing = document.querySelector('script[data-tm-babel="true"]') as HTMLScriptElement | null;
      const finish = () => {
        resolve(window.Babel && typeof window.Babel.transform === 'function' ? window.Babel : null);
      };
      if (existing) {
        if (window.Babel) {
          finish();
          return;
        }
        existing.addEventListener('load', finish, { once: true });
        existing.addEventListener('error', () => resolve(null), { once: true });
        setTimeout(finish, 4500);
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://unpkg.com/@babel/standalone@7.26.9/babel.min.js';
      script.async = true;
      script.dataset.tmBabel = 'true';
      script.onload = finish;
      script.onerror = () => resolve(null);
      document.head.appendChild(script);
      setTimeout(finish, 6000);
    }).catch(() => null);
  }
  return window.__tmBabelPromise;
};

export const getPyodideRuntime = async (): Promise<any> => {
  if (!window.loadPyodide) {
    await new Promise<void>((resolve, reject) => {
      const existing = document.querySelector('script[data-tm-pyodide="true"]') as HTMLScriptElement | null;
      if (existing) {
        if (window.loadPyodide) {
          resolve();
          return;
        }
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('Failed to load Pyodide script')));
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/pyodide.js';
      script.async = true;
      script.dataset.tmPyodide = 'true';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load Pyodide runtime from CDN'));
      document.head.appendChild(script);
    });
  }

  if (!window.__tmPyodidePromise) {
    window.__tmPyodidePromise = window.loadPyodide!({
      indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/',
    }).catch((err) => {
      window.__tmPyodidePromise = undefined;
      throw err;
    });
  }

  return window.__tmPyodidePromise;
};

interface MarkdownRendererProps {
  content: string;
  theme?: string;
  language?: Language | string;
  matrixMode?: boolean;
  matrixTrigger?: number;
  t?: TranslationStrings;
  attachedImages?: Record<string, string>;
  workspaceFiles?: WorkspaceFile[];
  isStreaming?: boolean;
  onApplyFile?: (path: string, content: string) => void;
  onApplyPatch?: (patch: FilePatchBlock) => void;
  onOpenSafeWeb?: (url: string) => void;
  onRetryChart?: (brokenConfig: string) => void;
}

const EXT_MAP: Record<string, string> = {
  python: "py", py: "py", typescript: "ts", ts: "ts",
  javascript: "js", js: "js", html: "html", css: "css",
  rust: "rs", go: "go", java: "java", cpp: "cpp", c: "c",
  sh: "sh", bash: "sh", sql: "sql"
};

const autoGenerateFileName = (language: string, code: string): string => {
  const lang = language.toLowerCase();
  const ext = EXT_MAP[lang] || "txt";
  
  const structuralMatch = code.match(/(?:def|function|class|func|int|void)\s+([a-zA-Z_][a-zA-Z0-9_]*)/);
  if (structuralMatch && structuralMatch[1] && !['main', 'int', 'void'].includes(structuralMatch[1])) {
    return `${structuralMatch[1].replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase()}.${ext}`;
  }
  
  if (code.toLowerCase().includes("hello world")) return `hello_world.${ext}`;
  if (lang === 'python' || lang === 'py') return `main.py`;
  if (lang === 'cpp' || lang === 'c') return `main.cpp`;
  return `main.${ext}`;
};

const MathRenderer: React.FC<{ math: string; block?: boolean }> = React.memo(({ math, block }) => {
  const [html, setHtml] = useState<string>('');
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    if (window.katex) {
      try {
        const rendered = window.katex.renderToString(math, { displayMode: !!block, throwOnError: false });
        if (isMounted.current) setHtml(rendered);
      } catch (e) { 
        if (isMounted.current) setHtml(math); 
      }
    }
    return () => { isMounted.current = false; };
  }, [math, block]);

  return (
    <span
      dangerouslySetInnerHTML={{ __html: html || math }}
      className={
        block
          ? 'block w-full my-3 p-4 rounded-xl border border-border-color bg-secondary/20 overflow-x-auto text-center'
          : 'inline-block align-baseline mx-0.5'
      }
    />
  );
});

const MermaidDiagram: React.FC<{ chart: string; theme: 'dark' | 'light'; appLanguage?: Language | string }> = React.memo(({ chart, theme, appLanguage }) => {
  const uiMd = getUiExtras(appLanguage).markdown;
  const ref = useRef<HTMLDivElement>(null);
  const [svg, setSvg] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isMounted = useRef(true);

  useEffect(() => {
    isMounted.current = true;
    const render = async () => {
      if (ref.current && chart) {
        try {
          const mermaid = await ensureMermaid(theme === 'dark' ? 'dark' : 'default');
          const id = `mermaid-${Math.random().toString(36).substr(2, 9)}`;
          const { svg: renderedSvg } = await mermaid.render(id, chart);
          if (isMounted.current) setSvg(renderedSvg);
        } catch (err) {
          console.error('Mermaid render error:', err);
        }
      }
    };
    render();
    return () => { isMounted.current = false; };
  }, [chart, theme]);

  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  return (
    <div
      className={
        isFullscreen
          ? `fixed inset-0 z-[150] m-0 w-screen h-[100dvh] flex flex-col p-4 sm:p-6 overflow-auto ${
              theme === 'light' ? 'bg-white text-gray-900' : 'bg-zinc-950 text-zinc-100'
            }`
          : 'relative my-8 p-6 bg-secondary/40 rounded-2xl border border-border-color flex justify-center overflow-x-auto'
      }
    >
      <button
        type="button"
        onClick={() => setIsFullscreen((v) => !v)}
        className={`absolute top-2.5 right-2.5 z-10 p-1.5 rounded-lg border transition-colors ${
          isFullscreen
            ? theme === 'light'
              ? 'bg-zinc-900 text-white border-zinc-900'
              : 'bg-white text-zinc-950 border-white'
            : 'border-border-color bg-primary/70 text-text-secondary hover:text-text-primary'
        }`}
        title={isFullscreen ? uiMd.exitFullscreen : uiMd.enterFullscreen}
        aria-label={isFullscreen ? uiMd.exitFullscreen : uiMd.enterFullscreen}
      >
        {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
      </button>
      <div
        ref={ref}
        className={isFullscreen ? 'm-auto w-full flex justify-center items-center [&_svg]:max-w-full [&_svg]:h-auto' : 'flex justify-center'}
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    </div>
  );
});

// UniversalChartRenderer moved to ./UniversalChartRenderer.tsx

interface ParsedTreeItem {
  id: string;
  name: string;
  depth: number;
  isDir: boolean;
}

const parseAsciiTreeLines = (treeText: string): ParsedTreeItem[] => {
  const lines = treeText.split('\n').filter(l => l.trim().length > 0);
  return lines.map((line, idx) => {
    const connectorIdx = line.search(/[├└]──|\|--|`--/);
    let depth = 0;
    let cleanName = line.trim();
    if (connectorIdx !== -1) {
      depth = Math.max(1, Math.round(connectorIdx / 4) + 1);
      cleanName = line.slice(connectorIdx + 3).trim();
    } else {
      const leadingSpaces = line.match(/^(\s*)/)?.[1].length || 0;
      depth = leadingSpaces > 0 ? Math.max(1, Math.round(leadingSpaces / 2)) : 0;
    }
    const nextLine = lines[idx + 1] || '';
    const nextConnectorIdx = nextLine.search(/[├└]──|\|--|`--/);
    const nextDepth = nextConnectorIdx !== -1 ? Math.max(1, Math.round(nextConnectorIdx / 4) + 1) : 0;
    const isDir = cleanName.endsWith('/') || nextDepth > depth || (!cleanName.includes('.') && depth === 0);
    return {
      id: `${idx}-${cleanName}`,
      name: cleanName.replace(/\/$/, ''),
      depth,
      isDir,
    };
  });
};

export const DirectoryTreeBlock: React.FC<{ treeText: string; title?: string; appTheme?: string; t?: TranslationStrings }> = React.memo(({ treeText, title, appTheme, t }) => {
  const [copied, setCopied] = useState(false);
  const [viewMode, setViewMode] = useState<'ascii' | 'interactive'>('ascii');
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const isLight = isLightTheme(appTheme);
  const resolvedTitle = title || t?.treeTitle || 'Directory Tree';

  const items = React.useMemo(() => parseAsciiTreeLines(treeText), [treeText]);
  const lines = React.useMemo(() => treeText.trim().split('\n'), [treeText]);

  const copyTree = () => {
    navigator.clipboard.writeText(treeText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadTree = () => {
    const blob = new Blob([treeText], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(blob, 'directory-tree.txt');
  };

  const toggleCollapse = (id: string) => {
    setCollapsedIds(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const visibleItems = React.useMemo(() => {
    const out: ParsedTreeItem[] = [];
    let hiddenBelowDepth: number | null = null;
    for (const item of items) {
      if (hiddenBelowDepth !== null) {
        if (item.depth > hiddenBelowDepth) continue;
        hiddenBelowDepth = null;
      }
      out.push(item);
      if (item.isDir && collapsedIds[item.id]) {
        hiddenBelowDepth = item.depth;
      }
    }
    return out;
  }, [items, collapsedIds]);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={`my-5 rounded-2xl overflow-hidden border shadow-xl ${
        isLight
          ? 'bg-white border-gray-200'
          : 'bg-secondary border-white/10'
      }`}
    >
      <div className={`flex items-center justify-between px-4 py-3 border-b ${
        isLight ? 'bg-gray-50 border-gray-200' : 'bg-tertiary/60 border-white/10'
      }`}>
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="p-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 shrink-0">
            <FolderTree size={14} />
          </div>
          <span className={`text-xs font-bold truncate ${isLight ? 'text-gray-800' : 'text-text-primary'}`}>
            {resolvedTitle}
          </span>
          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-500">
            TREE
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className={`flex p-0.5 rounded-lg border text-[10px] font-semibold ${
            isLight ? 'bg-gray-100 border-gray-200' : 'bg-black/30 border-white/10'
          }`}>
            <button
              type="button"
              onClick={() => setViewMode('ascii')}
              className={`px-2 py-1 rounded-md transition-colors ${
                viewMode === 'ascii'
                  ? 'bg-blue-600 text-white'
                  : isLight ? 'text-gray-600 hover:text-gray-900' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              ASCII
            </button>
            <button
              type="button"
              onClick={() => setViewMode('interactive')}
              className={`px-2 py-1 rounded-md transition-colors ${
                viewMode === 'interactive'
                  ? 'bg-blue-600 text-white'
                  : isLight ? 'text-gray-600 hover:text-gray-900' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {t?.treeTabFolder || 'Folders'}
            </button>
          </div>

          <button
            type="button"
            onClick={copyTree}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-all ${
              isLight
                ? 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
                : 'bg-white/5 border-white/10 text-text-secondary hover:text-text-primary hover:bg-white/10'
            }`}
            title={t?.copy || 'Copy'}
          >
            {copied ? <Check size={13} className="text-emerald-500" /> : <Copy size={13} />}
            <span className="hidden sm:inline">{copied ? (t?.copiedShort || 'Copied') : (t?.copyShort || 'Copy')}</span>
          </button>

          <button
            type="button"
            onClick={downloadTree}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border bg-blue-500/10 border-blue-500/20 text-blue-500 hover:bg-blue-500/20 text-[11px] font-semibold transition-all"
            title={t?.downloadFileTooltip || 'Download .txt'}
          >
            <Download size={13} />
            <span className="hidden sm:inline">.TXT</span>
          </button>
        </div>
      </div>

      {viewMode === 'ascii' ? (
        <div className={`overflow-x-auto max-h-[420px] p-4 font-mono text-xs leading-6 ${
          isLight ? 'bg-slate-900 text-emerald-300' : 'bg-[#0d0d10] text-emerald-300'
        }`}>
          {lines.map((line, i) => (
            <div key={i} className="flex">
              <span className="w-8 shrink-0 select-none text-right pr-3 text-slate-500 border-r border-slate-800 mr-3">
                {i + 1}
              </span>
              <span className="whitespace-pre">{line}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className={`overflow-auto max-h-[420px] p-4 font-mono text-xs space-y-1 ${
          isLight ? 'bg-white text-gray-800' : 'bg-[#0d0d10] text-zinc-200'
        }`}>
          {visibleItems.map((item) => {
            const isCollapsed = !!collapsedIds[item.id];
            return (
              <div
                key={item.id}
                onClick={() => item.isDir && toggleCollapse(item.id)}
                style={{ paddingLeft: `${item.depth * 18}px` }}
                className={`flex items-center gap-2 py-1 px-2 rounded-lg transition-colors ${
                  item.isDir
                    ? isLight
                      ? 'cursor-pointer hover:bg-gray-100 font-semibold text-gray-900'
                      : 'cursor-pointer hover:bg-white/5 font-semibold text-zinc-100'
                    : isLight ? 'text-gray-600' : 'text-zinc-400'
                }`}
              >
                {item.isDir ? (
                  <>
                    {isCollapsed ? <ChevronRight size={13} className="text-amber-500 shrink-0" /> : <ChevronDown size={13} className="text-amber-500 shrink-0" />}
                    {isCollapsed ? <Folder size={14} className="text-amber-400 shrink-0" /> : <FolderOpen size={14} className="text-amber-400 shrink-0" />}
                  </>
                ) : (
                  <>
                    <span className="w-[13px] shrink-0" />
                    <FileCode2 size={14} className="text-blue-400 shrink-0" />
                  </>
                )}
                <span className="truncate">{item.name}{item.isDir ? '/' : ''}</span>
              </div>
            );
          })}
        </div>
      )}
    </motion.div>
  );
});

const inferLanguage = (code: string): string => {
  const c = code.trim();
  if (/^\s*(def\s+\w+\s*\(|from\s+[\w.]+\s+import\s+|elif\s+|print\s*\()/m.test(c) && !/console\.log/.test(c)) {
    return 'python';
  }
  if (/import\s+React\b/.test(c) || (/className=/.test(c) && /<[A-Za-z]/.test(c))) {
    return /:\s*[A-Z]\w*|\binterface\s+|\btype\s+\w+\s*=/.test(c) ? 'tsx' : 'jsx';
  }
  if (c.startsWith('function ') || c.startsWith('const ') || c.startsWith('let ') || c.includes('console.log')) {
    return /:\s*(?:string|number|boolean|unknown|any|void|Record<|Array<)|\binterface\s+|\btype\s+\w+\s*=/.test(c)
      ? 'typescript'
      : 'javascript';
  }
  if (/^\s*(?:interface|type|enum)\s+\w+/m.test(c)) return 'typescript';
  if (c.startsWith('<!DOCTYPE html>') || c.includes('<html') || /<div[\s>]/i.test(c)) return 'html';
  if (c.startsWith('#include') || c.includes('std::cout')) return 'cpp';
  if (c.startsWith('public class ') || c.includes('System.out.println')) return 'java';
  if (c.startsWith('<?php')) return 'php';
  if (c.startsWith('func ') && c.includes('fmt.')) return 'go';
  if (c.startsWith('SELECT ') || /\bFROM\b[\s\S]*\bWHERE\b/i.test(c)) return 'sql';
  if (c.startsWith('body {') || c.includes('margin:')) return 'css';
  return 'text';
};

const stripSimpleTypeScript = (source: string): string => {
  return source
    .replace(/^\s*import\s+(?:type\s+)?[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '')
    .replace(/^\s*(?:export\s+)?interface\s+[A-Za-z0-9_<>,\s]+\{[\s\S]*?\}\s*$/gm, '')
    .replace(/^\s*(?:export\s+)?type\s+[A-Za-z0-9_<>,\s]+\s*=[^;]+;\s*$/gm, '')
    .replace(/^\s*(?:export\s+)?declare\s+[^;\n]+;?\s*$/gm, '')
    .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
    .replace(/^\s*export\s+default\s+/gm, '')
    .replace(/^\s*export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b)/gm, '')
    .replace(/\b(public|private|protected|readonly|override)\s+/g, '')
    .replace(/\s+implements\s+[A-Za-z0-9_.,<>\s]+(?=\{)/g, ' ')
    .replace(/(\b(?:const|let|var)\s+[A-Za-z_$][A-Za-z0-9_$]*)\s*:\s*[^=;\n]+(?==)/g, '$1 ')
    .replace(/([A-Za-z_$][A-Za-z0-9_$]*\??)\s*:\s*(?:string|number|boolean|any|unknown|void|never|null|undefined|object|Record<[^>\n]+>|Array<[^>\n]+>|[A-Z][A-Za-z0-9_]*(?:\[\])?(?:\s*\|\s*[A-Za-z0-9_<>\[\]"']+)*)(?=\s*[,)=])/g, '$1')
    .replace(/\)\s*:\s*(?:Promise<[^>\n]+>|Record<[^>\n]+>|Array<[^>\n]+>|[A-Za-z_$][A-Za-z0-9_$<>\[\]|&\s]*?)(?=\s*(?:\{|=>))/g, ') ')
    .replace(/\s+(?:as|satisfies)\s+(?:const|[A-Za-z_$][A-Za-z0-9_$<>\[\]|&\s]*)/g, '');
};

const CodeBlock: React.FC<{
  code: string;
  language?: string;
  filename: string;
  hasExplicitFilename?: boolean;
  isPatch?: boolean;
  appTheme?: string;
  appLanguage?: Language | string;
  t?: TranslationStrings;
  attachedImages?: Record<string, string>;
  workspaceFiles?: WorkspaceFile[];
  isStreaming?: boolean;
  onApplyFile?: (path: string, content: string) => void;
  onApplyPatch?: (patch: FilePatchBlock) => void;
}> = React.memo(({ code, language, filename, hasExplicitFilename, isPatch = false, appTheme, appLanguage, t, attachedImages, workspaceFiles = [], isStreaming, onApplyFile, onApplyPatch }) => {
  const uiExtras = getUiExtras(appLanguage);
  const uiMd = uiExtras.markdown;
  const uiWorkspace = uiExtras.workspace;
  const uiCommon = uiExtras.common;
  const [copied, setCopied] = useState(false);
  const [applied, setApplied] = useState(false);
  const [showTargetPicker, setShowTargetPicker] = useState(false);
  const [targetPath, setTargetPath] = useState(filename);
  const [blockSyntaxTheme, setBlockSyntaxTheme] = useState<'dark' | 'light'>(() =>
    isLightTheme(appTheme) ? 'light' : 'dark'
  );
  const [showHighlighting] = useState(true);

  useEffect(() => {
    setBlockSyntaxTheme(isLightTheme(appTheme) ? 'light' : 'dark');
  }, [appTheme]);

  useEffect(() => {
    setTargetPath(filename);
  }, [filename]);

  const resolvedLanguage = language && language !== 'text' ? language : inferLanguage(code);
  const langLower = resolvedLanguage.toLowerCase();

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runOutput, setRunOutput] = useState<string | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [drawCommands, setDrawCommands] = useState<CanvasDrawCommand[]>([]);
  const [canvasCommandsHtml, setCanvasCommandsHtml] = useState<string | null>(null);
  const [pyVisualHtml, setPyVisualHtml] = useState<string | null>(null);
  const [isOutputMinimized, setIsOutputMinimized] = useState(false);
  const [outputTall, setOutputTall] = useState(false);
  const [stdinValue, setStdinValue] = useState<string>('');
  const [showHtmlPreview, setShowHtmlPreview] = useState(false);
  const codeRef = useRef<HTMLDivElement>(null);

  const editableWorkspaceFiles = React.useMemo(
    () => workspaceFiles.filter(f => !f.isBinary && f.path),
    [workspaceFiles]
  );

  const applyToTarget = (pathToApply: string) => {
    const clean = pathToApply.trim().replace(/^\/+/, '') || filename;
    if (isPatch && onApplyPatch) {
      onApplyPatch({ path: clean, rawBody: code });
      setTargetPath(clean);
      setApplied(true);
      setShowTargetPicker(false);
      setTimeout(() => setApplied(false), 2200);
      return;
    }
    if (!onApplyFile) return;
    onApplyFile(clean, code);
    setTargetPath(clean);
    setApplied(true);
    setShowTargetPicker(false);
    setTimeout(() => setApplied(false), 2200);
  };

  const displayTitle = filename || (resolvedLanguage ? `${resolvedLanguage.toUpperCase()}` : 'CODE');
  const displayCode = code;

  const copyCode = () => {
    navigator.clipboard.writeText(displayCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const pptxSpec = React.useMemo(() => {
    if (langLower === 'pptx' || filename.toLowerCase().endsWith('.pptx')) {
      return parsePptxContent(code);
    }
    return null;
  }, [code, langLower, filename]);

const buildInlineReactPreviewDoc = (rawCode: string): string => {
  const lucideBindings: string[] = [];
  const collectSpecifiers = (spec: string) => {
    spec
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((part) => {
        const cleanedPart = part.replace(/^type\s+/, '').trim();
        const asMatch = cleanedPart.match(/^([A-Za-z_$][A-Za-z0-9_$]*)\s+as\s+([A-Za-z_$][A-Za-z0-9_$]*)$/);
        if (asMatch) {
          lucideBindings.push(`${asMatch[1]}: ${asMatch[2]}`);
        } else if (/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(cleanedPart)) {
          lucideBindings.push(cleanedPart);
        }
      });
  };

  for (const m of rawCode.matchAll(/import\s+\{([^}]+)\}\s+from\s+['"]lucide-react['"];?/g)) {
    collectSpecifiers(m[1]);
  }

  const withoutImports = rawCode
    .replace(/import\s+(?:type\s+)?[\s\S]*?from\s+['"][^'"]+['"];?/g, '')
    .replace(/import\s+['"][^'"]+['"];?/g, '')
    .replace(/^\s*export\s+(?=interface\s+|type\s+)/gm, '')
    .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
    .replace(/export\s+default\s+(?=(?:async\s+)?function\b|class\b)/g, 'const __DefaultExport__ = ')
    .replace(/export\s+default\s+/g, 'const __DefaultExport__ = ')
    .replace(/export\s+(const|let|var|function|class|async\s+function)\s+/g, '$1 ');

  const pascalMatches = Array.from(
    withoutImports.matchAll(/(?:function|const|let|var|class)\s+([A-Z][A-Za-z0-9_]*)\b/g)
  ).map((m) => m[1]);
  const fallbackNames = Array.from(new Set(['App', 'Main', 'Page', 'Demo', 'Component', ...pascalMatches])).slice(0, 12);

  const iconDecls = lucideBindings.length > 0 ? `const { ${Array.from(new Set(lucideBindings)).join(', ')} } = LucideShim;\n` : '';
  const safePayload = JSON.stringify(iconDecls + withoutImports).replace(/<\/script>/gi, '<\\/script>');
  const fallbackProbeCode = fallbackNames
    .map((name) => `(typeof ${name} === 'function' ? ${name} : null)`)
    .join(' || ');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script crossorigin src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
  <script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
  <script src="https://unpkg.com/@babel/standalone@7.26.9/babel.min.js"></script>
</head>
<body class="bg-zinc-950 text-zinc-100 p-3 min-h-screen">
  <div id="root"></div>
  <pre id="err" style="display:none;color:#f87171;background:#18181b;border:1px solid rgba(248,113,113,0.3);border-radius:10px;font-size:12px;font-family:monospace;white-space:pre-wrap;padding:12px;margin-top:8px;"></pre>
  <script>
    (function() {
      function showError(msg) {
        var el = document.getElementById('err');
        if (el) {
          el.style.display = 'block';
          el.textContent = String(msg || 'Unknown preview error');
        }
      }
      window.addEventListener('error', function(e) {
        showError(e.message || e.error || 'Runtime error');
      });
      window.addEventListener('unhandledrejection', function(e) {
        showError((e.reason && e.reason.message) || e.reason || 'Unhandled promise rejection');
      });

      if (!window.React || !window.ReactDOM || !window.Babel) {
        showError('React/Babel CDN runtime failed to load. Check network access.');
        return;
      }

      var React = window.React;
      var useState = React.useState,
          useEffect = React.useEffect,
          useMemo = React.useMemo,
          useRef = React.useRef,
          useCallback = React.useCallback,
          useReducer = React.useReducer,
          useContext = React.useContext,
          createContext = React.createContext,
          Fragment = React.Fragment;

      var cn = function() {
        return Array.prototype.slice.call(arguments).flat(Infinity).filter(Boolean).join(' ');
      };
      var clsx = cn;

      var LucideShim = new Proxy({}, {
        get: function(_, prop) {
          if (typeof prop !== 'string') return undefined;
          return function LucideIcon(props) {
            var p = props || {};
            var size = p.size || 16;
            return React.createElement('svg', {
              width: size,
              height: size,
              viewBox: '0 0 24 24',
              fill: 'none',
              stroke: 'currentColor',
              strokeWidth: p.strokeWidth || 2,
              strokeLinecap: 'round',
              strokeLinejoin: 'round',
              className: p.className || '',
              style: p.style,
              'aria-label': prop
            }, React.createElement('circle', { cx: 12, cy: 12, r: 8 }));
          };
        }
      });

      var motion = new Proxy({}, {
        get: function(_, tag) {
          return function MotionTag(props) {
            var next = Object.assign({}, props || {});
            delete next.initial; delete next.animate; delete next.exit;
            delete next.transition; delete next.whileHover; delete next.whileTap;
            delete next.variants; delete next.layout;
            return React.createElement(String(tag), next, next.children);
          };
        }
      });
      var AnimatePresence = function(props) { return props && props.children ? props.children : null; };

      var rawSource = ${safePayload};
      var wrappedSource = rawSource + '\\nwindow.__TM_TARGET_COMP__ = (typeof __DefaultExport__ !== "undefined" ? __DefaultExport__ : (' + ${JSON.stringify(fallbackProbeCode || 'null')} + '));';

      class PreviewBoundary extends React.Component {
        constructor(props) {
          super(props);
          this.state = { err: null };
        }
        static getDerivedStateFromError(err) {
          return { err: err };
        }
        render() {
          if (this.state.err) {
            showError(this.state.err.stack || this.state.err.message || this.state.err);
            return null;
          }
          return this.props.children;
        }
      }

      try {
        var compiled = window.Babel.transform(wrappedSource, {
          filename: 'preview.tsx',
          presets: [['react', { runtime: 'classic' }], 'typescript']
        }).code;
        var runPreview = new Function(
          'React', 'ReactDOM', 'useState', 'useEffect', 'useMemo', 'useRef',
          'useCallback', 'useReducer', 'useContext', 'createContext', 'Fragment',
          'cn', 'clsx', 'motion', 'AnimatePresence', 'LucideShim',
          compiled
        );
        runPreview(
          React, window.ReactDOM, useState, useEffect, useMemo, useRef,
          useCallback, useReducer, useContext, createContext, Fragment,
          cn, clsx, motion, AnimatePresence, LucideShim
        );
        var Target = window.__TM_TARGET_COMP__;
        if (Target && typeof Target === 'function') {
          window.ReactDOM.createRoot(document.getElementById('root')).render(
            React.createElement(PreviewBoundary, null, React.createElement(Target))
          );
        } else {
          showError('No React component found to render (define App or export default Component).');
        }
      } catch (e) {
        showError((e && e.stack) || (e && e.message) || e);
      }
    })();
  </script>
</body>
</html>`;
};

  const fileExtension = (filename.split('.').pop() || '').toLowerCase();
  const isDocDownload = fileExtension === 'docx' || fileExtension === 'pptx' || fileExtension === 'pdf' || langLower === 'pptx';

  const isPython = langLower === 'python' || langLower === 'py' || fileExtension === 'py';
  const isJava = langLower === 'java' || fileExtension === 'java';
  const isCpp =
    langLower === 'cpp' ||
    langLower === 'c++' ||
    langLower === 'cxx' ||
    langLower === 'cc' ||
    langLower === 'c' ||
    fileExtension === 'cpp' ||
    fileExtension === 'cc' ||
    fileExtension === 'c';
  const looksLikeJsxSnippet =
    (langLower === 'typescript' || langLower === 'ts' || langLower === 'javascript' || langLower === 'js') &&
    (/(?:return\s*\(?\s*<[A-Za-z]|=>\s*\(?\s*<[A-Za-z])/.test(code) || (/className=/.test(code) && /<[A-Za-z][^>]*>/.test(code)));
  const isReactPreview =
    !isDocDownload &&
    (langLower === 'tsx' ||
      langLower === 'jsx' ||
      fileExtension === 'tsx' ||
      fileExtension === 'jsx' ||
      looksLikeJsxSnippet);
  const isPythonVisual = !isDocDownload && isPython && /(?:^|\n)\s*(?:import|from)\s+(?:pygame|turtle|matplotlib|pylab|seaborn|tkinter|PIL)\b/m.test(code || '');
  const isJsTs = !isReactPreview && (langLower === 'javascript' || langLower === 'js' || langLower === 'typescript' || langLower === 'ts');
  const isHtmlSvg = !isDocDownload && !isPatch && (langLower === 'html' || langLower === 'htm' || langLower === 'svg');
  const isVisualPreview = isHtmlSvg || isReactPreview || isPythonVisual;
  const isRunnable = !isDocDownload && !isPatch && (isPython || isJava || isCpp || isJsTs || isVisualPreview);
  const needsStdin = (isPython || isJava || isCpp) && /\b(input\s*\(|Scanner\b|cin\s*>>|scanf\s*\(|getline\s*\()/i.test(code);

  const formatRuntimeValue = (val: unknown): string => {
    if (typeof val === 'string') return val;
    if (val === undefined) return 'undefined';
    if (val === null) return 'null';
    try {
      return JSON.stringify(val, null, 2);
    } catch {
      return String(val);
    }
  };

  useEffect(() => {
    if (!showHtmlPreview || !isPythonVisual) {
      setPyVisualHtml(null);
      return;
    }
    let cancelled = false;
    void import('../lib/graphicsGameRunner').then(({ buildPythonVisualRunnerHtml }) => {
      if (cancelled) return;
      setPyVisualHtml(
        buildPythonVisualRunnerHtml(
          [
            {
              path: filename || 'main.py',
              name: (filename || 'main.py').split('/').pop() || 'main.py',
              mimeType: 'text/x-python',
              size: code.length,
              content: code,
              isBinary: false,
            },
            ...workspaceFiles.filter(wf => wf.path !== (filename || 'main.py')),
          ],
          filename || 'main.py',
          stdinValue
        )
      );
    });
    return () => {
      cancelled = true;
    };
  }, [showHtmlPreview, isPythonVisual, code, filename, workspaceFiles, stdinValue]);

  const handleRunCode = async () => {
    if (isVisualPreview) {
      setShowHtmlPreview(prev => !prev);
      setIsOutputMinimized(false);
      setRunError(null);
      setDrawCommands([]);
      setCanvasCommandsHtml(null);
      return;
    }

    setIsRunning(true);
    setRunOutput(null);
    setRunError(null);
    setDrawCommands([]);
    setCanvasCommandsHtml(null);
    setIsOutputMinimized(false);

    try {
      if (isPython) {
        const pyodide = await getPyodideRuntime();
        await pyodide.runPythonAsync(`
import sys, io, os, shutil
if os.path.exists('/workspace'):
    shutil.rmtree('/workspace', ignore_errors=True)
os.makedirs('/workspace', exist_ok=True)
`);
        for (const wf of workspaceFiles) {
          if (wf.isBinary || typeof wf.content !== 'string') continue;
          const cleanPath = `/workspace/${wf.path.replace(/^\/+/, '')}`;
          const dirs = cleanPath.split('/').slice(1, -1);
          let curr = '';
          for (const d of dirs) {
            curr += `/${d}`;
            try { pyodide.FS.mkdir(curr); } catch {}
          }
          pyodide.FS.writeFile(cleanPath, wf.content);
        }
        const entryClean = (filename || '').replace(/^\/+/, '');
        const entryDir = entryClean.includes('/') ? `/workspace/${entryClean.split('/').slice(0, -1).join('/')}` : '/workspace';
        await pyodide.runPythonAsync(`
import sys, io, os
os.chdir(${JSON.stringify(entryDir)} if os.path.isdir(${JSON.stringify(entryDir)}) else '/workspace')
for _p in ['/workspace', ${JSON.stringify(entryDir)}]:
    if _p and _p not in sys.path:
        sys.path.insert(0, _p)
for _root, _dirs, _files in os.walk('/workspace'):
    if _root not in sys.path:
        sys.path.append(_root)
sys.stdout = io.StringIO()
sys.stderr = io.StringIO()
`);
        const { buildPythonStdinPreamble } = await import('../lib/polyglotRunner');
        await pyodide.runPythonAsync(buildPythonStdinPreamble(stdinValue));
        try {
          if (typeof pyodide.loadPackagesFromImports === 'function') {
            await pyodide.loadPackagesFromImports(code);
          }
        } catch {
          // Proceed even if an import is a local/custom module
        }
        const result = await pyodide.runPythonAsync(code);
        const stdout = pyodide.runPython('sys.stdout.getvalue()') as string;
        const stderr = pyodide.runPython('sys.stderr.getvalue()') as string;

        const parts: string[] = [];
        if (stdout && stdout.trimEnd()) parts.push(stdout.trimEnd());
        if (result !== undefined && result !== null && String(result) !== 'None') {
          parts.push(String(result));
        }
        if (stderr && stderr.trimEnd()) {
          setRunError(stderr.trimEnd());
        }
        setRunOutput(parts.length > 0 ? parts.join('\n') : (stderr ? '' : '(Executed successfully — no stdout)'));
      } else if (isJava) {
        const entryName = filename || 'Main.java';
        const virtualFile: WorkspaceFile = {
          path: entryName,
          name: entryName.split('/').pop() || entryName,
          mimeType: 'text/plain',
          size: code.length,
          content: code,
          isBinary: false,
        };
        const merged = [
          ...workspaceFiles.filter(wf => wf.path !== entryName),
          virtualFile,
        ];
        const { runJavaProject } = await import('../lib/polyglotRunner');
        const res = runJavaProject(merged, entryName, stdinValue);
        if (res.drawCommands && res.drawCommands.length > 0) {
          setDrawCommands(res.drawCommands);
          const { buildCanvasCommandsHtml } = await import('../lib/graphicsGameRunner');
          setCanvasCommandsHtml(buildCanvasCommandsHtml(res.drawCommands, displayTitle));
        }
        if (res.stderr) setRunError(res.stderr);
        setRunOutput(res.stdout || (res.stderr ? '' : '(Executed cleanly — no stdout)'));
      } else if (isCpp) {
        const entryName = filename || 'main.cpp';
        const virtualFile: WorkspaceFile = {
          path: entryName,
          name: entryName.split('/').pop() || entryName,
          mimeType: 'text/plain',
          size: code.length,
          content: code,
          isBinary: false,
        };
        const merged = [
          ...workspaceFiles.filter(wf => wf.path !== entryName),
          virtualFile,
        ];
        const { runCppProjectAsync } = await import('../lib/polyglotRunner');
        const res = await runCppProjectAsync(merged, entryName, stdinValue);
        if (res.drawCommands && res.drawCommands.length > 0) {
          setDrawCommands(res.drawCommands);
          const { buildCanvasCommandsHtml } = await import('../lib/graphicsGameRunner');
          setCanvasCommandsHtml(buildCanvasCommandsHtml(res.drawCommands, displayTitle));
        }
        if (res.stderr) setRunError(res.stderr);
        setRunOutput(res.stdout || (res.stderr ? '' : '(Executed cleanly — no stdout)'));
      } else if (isJsTs) {
        const logs: string[] = [];
        const customConsole = {
          log: (...args: unknown[]) => logs.push(args.map(formatRuntimeValue).join(' ')),
          info: (...args: unknown[]) => logs.push(args.map(formatRuntimeValue).join(' ')),
          debug: (...args: unknown[]) => logs.push(args.map(formatRuntimeValue).join(' ')),
          warn: (...args: unknown[]) => logs.push(`[WARN] ${args.map(formatRuntimeValue).join(' ')}`),
          error: (...args: unknown[]) => logs.push(`[ERROR] ${args.map(formatRuntimeValue).join(' ')}`),
          table: (data: unknown) => logs.push(formatRuntimeValue(data)),
          dir: (data: unknown) => logs.push(formatRuntimeValue(data)),
          trace: (...args: unknown[]) => logs.push(`[TRACE] ${args.map(formatRuntimeValue).join(' ')}`),
        };
        let runnableJs = code
          .replace(/^\s*import\s+(?:type\s+)?[\s\S]*?from\s+['"][^'"]+['"];?\s*$/gm, '')
          .replace(/^\s*import\s+['"][^'"]+['"];?\s*$/gm, '')
          .replace(/^\s*export\s+\{[^}]*\};?\s*$/gm, '')
          .replace(/^\s*export\s+default\s+/gm, '')
          .replace(/^\s*export\s+(?=(?:async\s+)?function\b|const\b|let\b|var\b|class\b|interface\b|type\b|enum\b)/gm, '');

        if (langLower === 'typescript' || langLower === 'ts') {
          const babel = await getBabelRuntime();
          if (babel && typeof babel.transform === 'function') {
            try {
              const transformed = babel.transform(runnableJs, {
                filename: filename || 'snippet.ts',
                presets: ['typescript'],
              });
              if (transformed?.code) {
                runnableJs = transformed.code;
              }
            } catch {
              runnableJs = stripSimpleTypeScript(runnableJs);
            }
          } else {
            runnableJs = stripSimpleTypeScript(runnableJs);
          }
        }

        const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (
          ...args: string[]
        ) => (...fnArgs: unknown[]) => Promise<unknown>;
        const fn = new AsyncFunction('console', runnableJs);
        const returned = await fn(customConsole);
        if (returned !== undefined) {
          logs.push(`=> ${formatRuntimeValue(returned)}`);
        }
        setRunOutput(logs.length > 0 ? logs.join('\n') : '(Executed successfully — no console output)');
      }
    } catch (err: any) {
      setRunError(err?.message || String(err));
    } finally {
      setIsRunning(false);
    }
  };

  const downloadFile = async () => {
    if (fileExtension === 'docx') {
      await downloadDocx(filename, code, attachedImages);
    } else if (fileExtension === 'pptx' || langLower === 'pptx') {
      await downloadPptx(filename || 'presentation.pptx', code, attachedImages);
    } else if (fileExtension === 'pdf') {
      await downloadPdf(filename, code);
    } else {
      const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
      triggerBlobDownload(blob, filename);
    }
  };

  const downloadPrefix = t?.downloadShort || 'SAVE';
  const docBrandType: 'pptx' | 'docx' | 'pdf' | null =
    fileExtension === 'pptx' || langLower === 'pptx'
      ? 'pptx'
      : fileExtension === 'docx'
      ? 'docx'
      : fileExtension === 'pdf'
      ? 'pdf'
      : null;

  const isLightBlock = isLightTheme(appTheme);

  if (isDocDownload && docBrandType) {
    const resolvedDocName =
      filename && filename.includes('.')
        ? filename
        : `${filename || 'document'}.${docBrandType}`;

    const docTypeLabel =
      docBrandType === 'pptx'
        ? t?.workspacePptxDoc || 'PowerPoint Presentation (.pptx)'
        : docBrandType === 'docx'
        ? t?.workspaceWordDoc || 'Word Document (.docx)'
        : t?.workspacePdfDoc || 'PDF Document (.pdf)';

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className={`my-4 rounded-2xl border overflow-hidden shadow-md ${
          isLightBlock
            ? 'bg-white border-gray-200'
            : 'bg-secondary/90 border-white/10'
        }`}
      >
        <div className="flex items-center justify-between gap-4 p-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <FileBrandIcon type={docBrandType} size={40} className="shrink-0" />
            <div className="min-w-0">
              <div className={`text-sm font-bold truncate ${isLightBlock ? 'text-gray-900' : 'text-text-primary'}`}>
                {resolvedDocName}
              </div>
              <div className={`text-xs truncate ${isLightBlock ? 'text-gray-500' : 'text-text-secondary'}`}>
                {docTypeLabel}
                {pptxSpec && pptxSpec.slides.length > 0
                  ? ` • ${pptxSpec.slides.length} ${t?.slidesUnit || 'slides'}`
                  : ''}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={downloadFile}
            className="shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs font-bold transition-all shadow-sm"
          >
            <Download size={14} />
            <span>{t?.workspaceDownloadDoc || 'Download File'}</span>
          </button>
        </div>

        {pptxSpec && pptxSpec.slides.length > 0 && (
          <div className={`px-4 pb-4 pt-3 border-t ${isLightBlock ? 'bg-gray-50 border-gray-200' : 'bg-black/25 border-white/10'}`}>
            <div className="flex items-center justify-between mb-2.5">
              <span className={`text-[11px] font-semibold ${isLightBlock ? 'text-gray-600' : 'text-text-secondary'}`}>
                {t?.slidePreview || 'Slide preview'}
              </span>
              {pptxSpec.title && (
                <span className="text-[11px] text-blue-500 font-semibold truncate max-w-[60%]">
                  {pptxSpec.title}
                </span>
              )}
            </div>
            <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
              {pptxSpec.slides.map((slide, sIdx) => {
                const rawSlideImg = slide.image || slide.images?.[0];
                const previewImgSrc = rawSlideImg ? resolveImageDisplaySrc(rawSlideImg, attachedImages) : '';
                return (
                  <div
                    key={sIdx}
                    className="min-w-[220px] max-w-[240px] rounded-xl bg-white text-slate-900 p-3 shadow-sm border border-slate-200 shrink-0 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="text-[10px] font-bold text-orange-600 uppercase mb-1">
                        Slide {sIdx + 1}
                      </div>
                      <div className="text-xs font-bold text-slate-900 line-clamp-2 mb-1.5">
                        {slide.title}
                      </div>
                      <ul className="space-y-0.5 text-[11px] text-slate-600 list-disc pl-4">
                        {(slide.bullets || []).slice(0, 3).map((b, bIdx) => (
                          <li key={bIdx} className="line-clamp-2">{b}</li>
                        ))}
                      </ul>
                    </div>
                    {previewImgSrc && (
                      <img
                        src={previewImgSrc}
                        alt={slide.title}
                        className="w-full h-20 object-cover rounded-lg border border-slate-200"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </motion.div>
    );
  }

  const downloadButtonLabel = downloadPrefix;

  return (
    <div className="my-5 rounded-2xl overflow-hidden border border-border-color bg-secondary shadow-md group">
      {/* IDE Style Header */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-tertiary/60 border-b border-border-color">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 flex-shrink-0">
             <div className="w-2.5 h-2.5 rounded-full bg-red-500/80" />
             <div className="w-2.5 h-2.5 rounded-full bg-yellow-500/80" />
             <div className="w-2.5 h-2.5 rounded-full bg-green-500/80" />
          </div>
          <div className="h-4 w-[1px] bg-border-color mx-1 flex-shrink-0" />
          <div className="flex items-center gap-2 min-w-0">
            <FileBrandIcon type="code" size={18} className="flex-shrink-0" />
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-text-primary font-mono truncate">{displayTitle}</span>
              <span className="px-1.5 py-0.5 rounded-md bg-blue-500/10 border border-blue-500/20 text-[9px] font-bold text-blue-400 uppercase">
                {resolvedLanguage}
              </span>
              {isPatch && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-[9px] font-bold text-amber-400 uppercase">
                  {uiMd.patchBadge}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          {((isPatch && onApplyPatch) || (!isPatch && onApplyFile)) && (
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => {
                  const exactExists = editableWorkspaceFiles.some(f => f.path === filename || f.name === filename);
                  if (hasExplicitFilename || exactExists || editableWorkspaceFiles.length === 0) {
                    applyToTarget(targetPath || filename);
                  } else {
                    setShowTargetPicker(v => !v);
                  }
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 ${
                  editableWorkspaceFiles.length > 0 ? 'rounded-l-xl border-r-0' : 'rounded-xl'
                } border text-[10px] font-bold uppercase transition-colors ${
                  applied
                    ? 'bg-emerald-600 border-emerald-500 text-white'
                    : 'bg-white/5 hover:bg-emerald-500/15 border-white/10 hover:border-emerald-500/40 text-text-secondary hover:text-emerald-400'
                }`}
                title={isPatch ? uiMd.applyPatch : (t?.workspaceApplyCode || uiWorkspace.update)}
              >
                {applied ? <Check size={13} /> : <FolderCheck size={13} />}
                <span className="hidden sm:inline">
                  {applied
                    ? (t?.workspaceApplied || uiWorkspace.savedMsg)
                    : isPatch
                    ? uiMd.applyPatch
                    : (t?.workspaceUpdateFileBtn || t?.workspaceApplyCode || uiWorkspace.update)}
                </span>
              </button>
              {editableWorkspaceFiles.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowTargetPicker(v => !v)}
                  className="px-1.5 py-1.5 rounded-r-xl border border-white/10 bg-white/5 hover:bg-white/10 text-text-secondary hover:text-text-primary transition-colors"
                  title={t?.workspacePickTargetFile || 'File'}
                >
                  <ChevronDown size={13} />
                </button>
              )}
            </div>
          )}

          {isRunnable && (
            <button
              type="button"
              onClick={handleRunCode}
              disabled={isRunning}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-xl transition-all shadow-sm text-[10px] font-bold uppercase"
              title={isVisualPreview ? (t?.previewCode || 'Preview') : (t?.runCode || 'Run')}
            >
              {isRunning ? (
                <div className="w-3 h-3 rounded-full border-2 border-white border-t-transparent animate-spin" />
              ) : isVisualPreview ? (
                <Eye size={13} />
              ) : (
                <Play size={13} />
              )}
              <span className="hidden sm:inline">
                {isRunning
                  ? (t?.runningCode || 'Running...')
                  : isVisualPreview
                  ? (t?.previewCode || 'Preview')
                  : (t?.runCode || 'Run')}
              </span>
            </button>
          )}

          <button 
            onClick={copyCode}
            className="flex items-center gap-1.5 px-2.5 py-1.5 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 transition-all text-text-secondary hover:text-blue-400 text-[10px] font-bold uppercase"
            title={t?.copy || 'Copy'}
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
            <span className="hidden sm:inline">{copied ? (t?.copiedShort || 'Copied') : (t?.copy || 'Copy')}</span>
          </button>

          <button 
            onClick={downloadFile}
            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl transition-all flex items-center gap-1.5 shadow-sm text-[10px] font-bold uppercase"
            title={t?.downloadFileTooltip || 'Download file'}
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            <span className="hidden sm:inline">{downloadButtonLabel}</span>
          </button>
        </div>
      </div>

      {/* Inline target file chooser for updating folder files */}
      {showTargetPicker && (onApplyFile || (isPatch && onApplyPatch)) && (
        <div className="px-4 py-2.5 bg-black/40 border-b border-border-color flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[11px] font-semibold text-text-secondary">
            {t?.workspacePickTargetFile || 'File:'}
          </span>
          {editableWorkspaceFiles.length > 0 && (
            <select
              value={editableWorkspaceFiles.some(f => f.path === targetPath) ? targetPath : '__custom__'}
              onChange={(e) => {
                if (e.target.value !== '__custom__') setTargetPath(e.target.value);
              }}
              className="px-2.5 py-1 rounded-lg bg-secondary border border-white/10 text-xs font-mono text-text-primary outline-none"
            >
              {editableWorkspaceFiles.map(wf => (
                <option key={wf.path} value={wf.path}>
                  {wf.path}
                </option>
              ))}
              <option value="__custom__">+ Custom path...</option>
            </select>
          )}
          <input
            type="text"
            value={targetPath}
            onChange={(e) => setTargetPath(e.target.value)}
            placeholder="src/App.tsx"
            className="flex-1 min-w-[140px] px-2.5 py-1 rounded-lg bg-secondary border border-white/10 text-xs font-mono text-text-primary outline-none"
          />
          <button
            type="button"
            onClick={() => applyToTarget(targetPath)}
            className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
          >
            {isPatch ? uiMd.applyPatch : (t?.workspaceUpdateFileBtn || uiWorkspace.update)}
          </button>
        </div>
      )}
      
      {/* Content Area - lightweight pre while streaming, full highlight once idle */}
      <div 
        className="relative bg-[#111111] overflow-x-auto overflow-y-auto max-h-[500px]"
        style={{ scrollbarWidth: 'auto', msOverflowStyle: 'auto' }}
      >
        <div ref={codeRef} className="p-0 min-w-full">
          {isStreaming ? (
            <pre className="m-0 px-6 py-5 bg-transparent text-[0.85rem] leading-[1.45rem] font-mono text-zinc-200 whitespace-pre">
              <code>{displayCode}</code>
            </pre>
          ) : (
            <Suspense
              fallback={
                <pre className="m-0 px-6 py-5 bg-transparent text-[0.85rem] leading-[1.45rem] font-mono text-zinc-200 whitespace-pre">
                  <code>{displayCode}</code>
                </pre>
              }
            >
              <LazySyntaxHighlighter
                language={showHighlighting ? langLower : 'text'}
                appTheme={blockSyntaxTheme}
                code={displayCode}
                lineNumberStyle={{
                  minWidth: '2.5em',
                  paddingRight: '1em',
                  color: '#555555',
                  userSelect: 'none',
                  borderRight: '1px solid #222222',
                  marginRight: '1em',
                  textAlign: 'right'
                }}
                customStyle={{
                  margin: 0,
                  padding: '1.25rem 1.5rem',
                  background: 'transparent',
                  fontSize: '0.85rem',
                  lineHeight: '1.45rem',
                  fontFamily: 'inherit',
                }}
              />
            </Suspense>
          )}
        </div>
      </div>

      {/* Optional compact stdin input if program reads input()/Scanner/cin/scanf */}
      {needsStdin && (
        <div className="px-4 py-2 border-t border-white/10 bg-black/30 flex items-center gap-2">
          <span className="text-[11px] font-mono text-zinc-400 shrink-0">stdin:</span>
          <input
            type="text"
            value={stdinValue}
            onChange={(e) => setStdinValue(e.target.value)}
            placeholder={uiMd.stdinPh}
            className="flex-1 bg-transparent text-xs font-mono text-zinc-200 placeholder:text-zinc-500 outline-none"
          />
        </div>
      )}

      {/* Live Execution Terminal / Visual & Game Preview Output (Minimizable) */}
      {(runOutput !== null || runError !== null || showHtmlPreview || drawCommands.length > 0) && (
        <div className="border-t border-white/10 bg-[#09090b]">
          <div className="flex items-center justify-between gap-2 px-3.5 py-1.5 bg-black/60 border-b border-white/5">
            <button
              type="button"
              onClick={() => setIsOutputMinimized(v => !v)}
              className="flex items-center gap-2 min-w-0 text-left text-[11px] font-bold uppercase tracking-wider text-emerald-400"
            >
              <Terminal size={13} className="shrink-0" />
              <span className="shrink-0">{t?.outputLabel || 'Output'}</span>
              {isOutputMinimized && (
                <span className="text-[11px] font-mono font-normal normal-case tracking-normal text-zinc-400 truncate max-w-[260px]">
                  · {showHtmlPreview ? displayTitle : (runError || runOutput || '').split('\n')[0]}
                </span>
              )}
            </button>
            <div className="flex items-center gap-1 shrink-0">
              {!isOutputMinimized && !showHtmlPreview && (
                <button
                  type="button"
                  onClick={() => setOutputTall(v => !v)}
                  className="p-1 rounded-md text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                  title={outputTall ? uiMd.shrinkConsole : uiMd.expandConsole}
                >
                  {outputTall ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOutputMinimized(v => !v)}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
                title={isOutputMinimized ? uiMd.expandConsole : uiMd.shrinkConsole}
              >
                {isOutputMinimized ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                <span>{isOutputMinimized ? uiCommon.expand : uiCommon.collapse}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRunOutput(null);
                  setRunError(null);
                  setShowHtmlPreview(false);
                  setDrawCommands([]);
                  setIsOutputMinimized(false);
                }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold text-zinc-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X size={11} />
                <span>{t?.clearOutput || 'Clear'}</span>
              </button>
            </div>
          </div>

          {!isOutputMinimized && (
            <>
              {showHtmlPreview && isVisualPreview ? (
                <div className={isPythonVisual ? 'bg-[#0b0d12]' : 'bg-white p-2'}>
                  <iframe
                    title={displayTitle}
                    sandbox={isPythonVisual ? 'allow-scripts allow-forms' : 'allow-scripts allow-forms allow-modals'}
                    srcDoc={
                      isPythonVisual
                        ? (pyVisualHtml || '<!DOCTYPE html><html><body style="background:#0b0d12;color:#9ca3af;font-family:sans-serif;padding:16px">Loading visual runner...</body></html>')
                        : isReactPreview
                        ? buildInlineReactPreviewDoc(code)
                        : langLower === 'svg'
                        ? `<!DOCTYPE html><html><body style="margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;">${code}</body></html>`
                        : /<!DOCTYPE|<html/i.test(code)
                        ? code
                        : `<!DOCTYPE html><html><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1.0" /><script src="https://cdn.tailwindcss.com"></script></head><body class="p-4 font-sans bg-white text-zinc-900">${code}</body></html>`
                    }
                    className={`w-full border-0 ${isPythonVisual ? 'h-96 bg-[#0b0d12]' : 'h-80 rounded-lg bg-white'}`}
                  />
                </div>
              ) : (
                <div className="divide-y divide-white/5">
                  {drawCommands.length > 0 && canvasCommandsHtml && (
                    <iframe
                      title={`${displayTitle} Canvas`}
                      sandbox="allow-scripts"
                      srcDoc={canvasCommandsHtml}
                      className="w-full h-80 border-0 bg-[#09090b]"
                    />
                  )}
                  {(runOutput || runError) && (
                    <div className={`p-3.5 font-mono text-xs whitespace-pre-wrap break-words ${outputTall ? 'max-h-[420px]' : 'max-h-56'} overflow-y-auto space-y-2`}>
                      {runOutput && (
                        <div className="text-emerald-300 leading-relaxed">{runOutput}</div>
                      )}
                      {runError && (
                        <div className="text-red-400 leading-relaxed">{runError}</div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      <AnimatePresence>
        {isFullscreen && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/90 backdrop-blur-2xl z-[9999] flex flex-col p-4 md:p-8"
          >
            <motion.div 
              initial={{ scale: 0.95, y: 30 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.95, y: 30 }}
              transition={{ type: "spring", damping: 25, stiffness: 350 }}
              className="flex-1 flex flex-col bg-[#1e1e1e] border border-white/10 rounded-[2.5rem] overflow-hidden shadow-[0_0_100px_rgba(0,0,0,0.8)]"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between px-6 py-4 border-b border-white/5 bg-black/30 backdrop-blur-xl">
                <div className="flex items-center gap-3">
                  <div className="w-3 h-3 rounded-full bg-red-500" />
                  <div className="w-3 h-3 rounded-full bg-yellow-500" />
                  <div className="w-3 h-3 rounded-full bg-green-500" />
                  <span className="text-xs font-mono text-text-secondary ml-2 truncate max-w-[200px] md:max-w-md">
                    {displayTitle} — Full Height & Width View
                  </span>
                </div>
                
                <div className="flex items-center gap-2">
                  {/* Theme toggler */}
                  <button 
                    onClick={() => setBlockSyntaxTheme(prev => prev === 'dark' ? 'light' : 'dark')}
                    className={`p-2 rounded-xl border transition-all ${blockSyntaxTheme === 'dark' ? 'bg-white/5 border-white/5 text-text-secondary hover:text-yellow-400' : 'bg-blue-500 border-blue-400 text-white shadow-lg'}`}
                    title="Toggle Syntax Theme"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      {blockSyntaxTheme === 'dark' ? <path d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707m0-11.314l.707.707m11.314 11.314l.707.707M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14z"/> : <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>}
                    </svg>
                  </button>

                  {/* Copy button */}
                  <button 
                    onClick={copyCode}
                    className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl border border-white/5 text-text-secondary hover:text-blue-400 transition-all text-xs font-black uppercase tracking-widest"
                  >
                    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
                    <span>{copied ? (t?.copiedShort || 'COPIED') : (t?.copyShort || 'COPY')}</span>
                  </button>

                  {/* Close button */}
                  <button 
                    onClick={() => setIsFullscreen(false)}
                    className="p-2 bg-red-500/10 hover:bg-red-500/20 text-red-500 rounded-xl border border-red-500/20 transition-all"
                    title="Exit Full View"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Modal Body Container with horizontal + vertical scroll support */}
              <div className="flex-1 overflow-auto p-6 md:p-8">
                <Suspense
                  fallback={
                    <pre className="m-0 bg-transparent text-[0.925rem] leading-[1.65rem] font-mono text-zinc-200 whitespace-pre">
                      <code>{displayCode}</code>
                    </pre>
                  }
                >
                  <LazySyntaxHighlighter
                    language={showHighlighting ? resolvedLanguage.toLowerCase() : 'text'}
                    appTheme={blockSyntaxTheme}
                    code={displayCode}
                    lineNumberStyle={{
                      minWidth: '2.5em',
                      paddingRight: '1em',
                      color: '#666',
                      userSelect: 'none',
                      borderRight: '1px solid #444',
                      marginRight: '1em',
                      textAlign: 'right'
                    }}
                    customStyle={{
                      margin: 0,
                      padding: 0,
                      background: 'transparent',
                      fontSize: '0.925rem',
                      lineHeight: '1.65rem',
                    }}
                  />
                </Suspense>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
});

const REMARK_PLUGINS = [remarkGfm];

const RecursiveMatrix: React.FC<{ children: React.ReactNode; trigger?: number }> = ({ children, trigger }) => {
  const characters = '01';
  const [displayText, setDisplayText] = useState<string | null>(null);

  useEffect(() => {
    if (typeof children !== 'string') return;
    
    let iteration = 0;
    const interval = setInterval(() => {
      setDisplayText(
        children.split('').map((_, index) => {
          if (index < iteration) return children[index];
          return characters[Math.floor(Math.random() * characters.length)];
        }).join('')
      );
      iteration += children.length / 10;
      if (iteration >= children.length) {
        setDisplayText(children);
        clearInterval(interval);
      }
    }, 30);
    return () => clearInterval(interval);
  }, [children, trigger]);

  if (typeof children === 'string') {
    return <span>{displayText || children}</span>;
  }

  return <>{children}</>;
};

const MatrixTextWrapper: React.FC<{ children: React.ReactNode; trigger?: number }> = ({ children, trigger }) => {
  return <RecursiveMatrix children={children} trigger={trigger} />;
};

const InteractiveCheckbox: React.FC<{ initialChecked: boolean }> = ({ initialChecked }) => {
  const [isChecked, setIsChecked] = useState(initialChecked);
  return (
    <label className="inline-flex items-center gap-2 mr-2 cursor-pointer align-middle relative group/check">
      <input 
        type="checkbox" 
        checked={isChecked} 
        onChange={() => setIsChecked(!isChecked)}
        className="appearance-none w-4.5 h-4.5 rounded-lg border-2 border-blue-500/30 checked:bg-blue-500 checked:border-blue-500 transition-all shadow-sm hover:border-blue-500/60"
      />
      {isChecked && (
        <motion.svg 
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="absolute w-3 h-3 text-white pointer-events-none left-[2px]" 
          viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth="4"
        >
          <polyline points="20 6 9 17 4 12"></polyline>
        </motion.svg>
      )}
    </label>
  );
};

const MarkdownTodoItem: React.FC<{ children?: React.ReactNode; checked?: boolean }> = React.memo(({ children, checked: initialChecked }) => {
  const [isChecked, setIsChecked] = useState(!!initialChecked);
  if (initialChecked !== undefined && initialChecked !== null) {
    return (
      <li className="flex items-start gap-2 my-1 list-none group/todo">
        <label className="relative flex items-center mt-1 cursor-pointer">
          <input 
            type="checkbox" 
            checked={isChecked} 
            onChange={() => setIsChecked(!isChecked)}
            className="peer appearance-none w-4.5 h-4.5 rounded-lg border-2 border-blue-500/30 checked:bg-blue-500 checked:border-blue-500 transition-all shadow-sm"
          />
          <svg className="absolute w-3 h-3 text-white opacity-0 peer-checked:opacity-100 transition-opacity pointer-events-none left-0.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="4"><polyline points="20 6 9 17 4 12"></polyline></svg>
        </label>
        <span className={`transition-all duration-300 font-medium ${isChecked ? 'text-text-secondary/40 line-through' : 'text-text-primary'}`}>
          {children}
        </span>
      </li>
    );
  }
  return <li className="mb-2 ml-4 list-disc marker:text-blue-500/50">{children}</li>;
});

function extractYouTubeVideoId(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com' || host === 'youtube-nocookie.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{6,20}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1] && /^[A-Za-z0-9_-]{6,20}$/.test(parts[1])) {
        return parts[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

const MarkdownLink: React.FC<{ href?: string; children?: React.ReactNode; onOpenSafeWeb?: (url: string) => void; appLanguage?: Language | string }> = React.memo(({ href, children, onOpenSafeWeb, appLanguage }) => {
  const uiMd = getUiExtras(appLanguage).markdown;
  const [showTooltip, setShowTooltip] = useState(false);
  const [showYtPlayer, setShowYtPlayer] = useState(false);
  const safeHref = href && /^https?:\/\//i.test(href) ? href : undefined;
  const ytId = extractYouTubeVideoId(safeHref);
  return (
    <span className="relative inline-flex flex-wrap items-center gap-1 group/link">
      <a 
        href={safeHref || href} 
        target="_blank" 
        rel="noreferrer"
        onClick={(e) => {
          if (safeHref && onOpenSafeWeb) {
            e.preventDefault();
            onOpenSafeWeb(safeHref);
          }
        }}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
        className="text-blue-400 hover:text-blue-300 underline underline-offset-4 decoration-blue-500/30 hover:decoration-blue-500 transition-all cursor-pointer"
        title={safeHref && onOpenSafeWeb ? uiMd.openLinkSim : href}
      >
        {children}
      </a>
      {ytId && (
        <button
          type="button"
          onClick={() => setShowYtPlayer((v) => !v)}
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-border-color/60 bg-white/5 hover:bg-white/15 text-[10px] opacity-85 hover:opacity-100 transition-opacity"
          title={showYtPlayer ? uiMd.hide : uiMd.play}
        >
          <Play size={10} />
          <span>{showYtPlayer ? uiMd.hide : uiMd.play}</span>
        </button>
      )}
      {safeHref && onOpenSafeWeb && (
        <button
          type="button"
          onClick={() => onOpenSafeWeb(safeHref)}
          className="px-1.5 py-0.5 rounded border border-border-color/60 bg-white/5 hover:bg-white/15 text-[10px] opacity-80 hover:opacity-100 transition-opacity"
          title={uiMd.openLinkSim}
        >
          {uiMd.simulate}
        </button>
      )}
      {showTooltip && (
        <div className="absolute bottom-full left-0 mb-2 p-2.5 bg-tertiary/95 backdrop-blur-md border border-white/10 rounded-xl shadow-xl z-[100] min-w-[200px] pointer-events-none">
          <div className="flex flex-col gap-0.5">
            <span className="text-[10px] font-semibold text-blue-400">
              {ytId ? uiMd.youtubeHint : safeHref && onOpenSafeWeb ? uiMd.openLinkSim : uiMd.externalLink}
            </span>
            <span className="text-[11px] text-text-primary truncate font-mono">{href}</span>
          </div>
        </div>
      )}
      {ytId && showYtPlayer && (
        <span className="block w-full mt-2 rounded-lg overflow-hidden border border-border-color bg-black aspect-video max-w-lg">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${ytId}?rel=0`}
            title="YouTube video player"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            allowFullScreen
            className="w-full h-full border-0"
          />
        </span>
      )}
    </span>
  );
});

const MarkdownRenderer: React.FC<MarkdownRendererProps> = React.memo(({ content, theme = 'dark', language, matrixMode, matrixTrigger, t, attachedImages, workspaceFiles = [], isStreaming = false, onApplyFile, onApplyPatch, onOpenSafeWeb, onRetryChart }) => {
  const uiExtras = React.useMemo(() => getUiExtras(language), [language]);
  
  const subTheme = isLightTheme(theme) ? 'light' : 'dark';
  
  const parts = React.useMemo(() => {
    if (!content) return [];
    // Split ONLY on triple-backtick code fences so inline $...$ and $$...$$ never shatter GFM tables, lists, or bold spans
    return content.split(/(```[\s\S]*?```)/g);
  }, [content]);

  const isChessRelated = React.useMemo(() => {
    if (!content) return false;
    return content.includes('chess.com/member/tm_kingreal') || content.toLowerCase().includes('tm_kingreal');
  }, [content]);

  const restoreMathNodes = React.useCallback(
    (node: React.ReactNode, tokens: Array<{ math: string; block: boolean }>, keyPrefix = 'm'): React.ReactNode => {
      if (typeof node === 'string') {
        if (!node.includes('\uE000TMMATH')) return node;
        const segments: React.ReactNode[] = [];
        let lastIdx = 0;
        MATH_TOKEN_REGEX.lastIndex = 0;
        let match: RegExpExecArray | null;
        let partCounter = 0;
        while ((match = MATH_TOKEN_REGEX.exec(node)) !== null) {
          if (match.index > lastIdx) {
            segments.push(node.slice(lastIdx, match.index));
          }
          const isBlk = Boolean(match[1]);
          const tokIdx = Number(match[2]);
          const tok = tokens[tokIdx];
          if (tok) {
            segments.push(
              <MathRenderer
                key={`${keyPrefix}-${partCounter++}-${tokIdx}`}
                math={tok.math}
                block={isBlk || tok.block}
              />
            );
          }
          lastIdx = match.index + match[0].length;
        }
        if (lastIdx < node.length) {
          segments.push(node.slice(lastIdx));
        }
        return segments;
      }
      if (Array.isArray(node)) {
        return node.map((child, idx) =>
          restoreMathNodes(child, tokens, `${keyPrefix}-${idx}`)
        );
      }
      if (React.isValidElement<{ children?: React.ReactNode }>(node) && node.props?.children !== undefined) {
        return React.cloneElement(
          node,
          undefined,
          restoreMathNodes(node.props.children, tokens, `${keyPrefix}-c`)
        );
      }
      return node;
    },
    []
  );

  const createMarkdownComponents = React.useCallback(
    (tokens: Array<{ math: string; block: boolean }>) => ({
      p: ({ children }: any) => {
        const processChildren = (child: any): any => {
          if (typeof child === 'string') {
            const textParts = child.split(/(\[[\sxX]\])/);
            if (textParts.length > 1) {
              return textParts.map((textPart, i) => {
                const checkboxMatch = textPart.match(/\[([\sxX])\]/);
                if (checkboxMatch) {
                  const isCheckedInitial = checkboxMatch[1].toLowerCase() === 'x';
                  return <InteractiveCheckbox key={i} initialChecked={isCheckedInitial} />;
                }
                return restoreMathNodes(textPart, tokens, `p-${i}`);
              });
            }
          }
          return restoreMathNodes(child, tokens, 'p');
        };

        return (
          <p className="mb-3 last:mb-0 leading-relaxed">
            {React.Children.map(children, processChildren)}
          </p>
        );
      },
      li: ({ children, checked }: any) => (
        <MarkdownTodoItem checked={checked}>
          {restoreMathNodes(children, tokens, 'li')}
        </MarkdownTodoItem>
      ),
      h1: ({ children }: any) => (
        <h1 className="text-lg font-bold text-text-primary mt-4 mb-2">
          {restoreMathNodes(children, tokens, 'h1')}
        </h1>
      ),
      h2: ({ children }: any) => (
        <h2 className="text-base font-bold text-text-primary mt-3.5 mb-2">
          {restoreMathNodes(children, tokens, 'h2')}
        </h2>
      ),
      h3: ({ children }: any) => (
        <h3 className="text-sm font-bold text-text-primary mt-3 mb-1.5">
          {restoreMathNodes(children, tokens, 'h3')}
        </h3>
      ),
      blockquote: ({ children }: any) => (
        <blockquote className="my-3 pl-3.5 border-l-2 border-border-color text-text-secondary italic">
          {restoreMathNodes(children, tokens, 'bq')}
        </blockquote>
      ),
      table: ({ children }: any) => (
        <div className="my-3 overflow-x-auto rounded-lg border border-border-color">
          <table className="w-full border-collapse text-xs sm:text-sm tabular-nums">
            {children}
          </table>
        </div>
      ),
      thead: ({ children }: any) => (
        <thead className={subTheme === 'dark' ? 'bg-white/5' : 'bg-slate-100/80'}>
          {children}
        </thead>
      ),
      th: ({ children, style }: any) => (
        <th
          style={style}
          className="px-3 py-2 text-left font-semibold text-text-primary border-b border-r last:border-r-0 border-border-color whitespace-nowrap"
        >
          {restoreMathNodes(children, tokens, 'th')}
        </th>
      ),
      td: ({ children, style }: any) => (
        <td
          style={style}
          className="px-3 py-2 text-text-primary border-b border-r last:border-r-0 border-border-color/70 whitespace-nowrap"
        >
          {restoreMathNodes(children, tokens, 'td')}
        </td>
      ),
      a: ({ href, children }: any) => (
        <MarkdownLink href={href} onOpenSafeWeb={onOpenSafeWeb} appLanguage={language}>
          {restoreMathNodes(children, tokens, 'a')}
        </MarkdownLink>
      ),
      strong: ({ children }: any) => {
        const text = typeof children === 'string' ? children : '';
        if (text === 'Bạn' || text === 'User') {
          return <strong className="font-black text-gray-500/80">{uiExtras.common.you}</strong>;
        }
        if (text === 'TheMaster' || text === 'Tôi' || text === 'The Master') {
          return <strong className="font-black text-blue-500 shadow-sm shadow-blue-500/10">TheMaster</strong>;
        }
        return (
          <strong className="font-bold text-text-primary">
            {restoreMathNodes(children, tokens, 'b')}
          </strong>
        );
      },
      em: ({ children }: any) => {
        const restored = restoreMathNodes(children, tokens, 'em');
        if (matrixMode) {
          return <em><MatrixTextWrapper trigger={matrixTrigger}>{restored}</MatrixTextWrapper></em>;
        }
        return <em>{restored}</em>;
      },
      code: ({ children }: any) => (
        <code className="px-1.5 py-0.5 rounded bg-tertiary/60 border border-border-color/50 font-mono text-[0.85em]">
          {children}
        </code>
      ),
      img: ({ src, alt }: any) => {
        const resolved = resolveImageDisplaySrc(src || '', attachedImages);
        if (!resolved) return null;
        return (
          <img
            src={resolved}
            alt={alt || ''}
            className="my-3 max-w-full max-h-96 rounded-2xl border border-white/10 shadow-md object-contain"
          />
        );
      },
    }),
    [matrixMode, matrixTrigger, attachedImages, subTheme, onOpenSafeWeb, restoreMathNodes, language, uiExtras.common.you]
  );

  if (!content) return null;

  const hasExplicitCircuitPart = parts.some(
    (p) =>
      p.startsWith('```') &&
      /^```(?:circuit(?:_eda)?|eda|pcb|wokwi|spice|physics|physics_sim|simulation|sim)\b/i.test(p) &&
      (/(?:circuit_eda|arduino|esp32|stm32|"components"\s*:|"wires"\s*:)/i.test(p) || /^```circuit/i.test(p))
  );
  let autoCircuitAttached = false;

  return (
    <div className="flex flex-col gap-1">
      {parts.map((part, index) => {
        if (!part) return null;

        const partKey = `part-${index}-${part.length}`;

        if (part.startsWith('```')) {
          const firstNewLine = part.indexOf('\n');
          let rawLangLine = '';
          let codeBody = '';
          if (firstNewLine !== -1) {
            rawLangLine = part.substring(3, firstNewLine).trim();
            codeBody = part.substring(firstNewLine + 1, part.length - 3).trim();
          } else {
            rawLangLine = part.substring(3, part.length - 3).trim();
            codeBody = '';
          }

          let rawLang = 'text';
          let rawHeader = '';
          const firstSpace = rawLangLine.indexOf(' ');
          if (firstSpace !== -1) {
            rawLang = rawLangLine.substring(0, firstSpace).trim();
            rawHeader = rawLangLine.substring(firstSpace + 1).trim();
          } else {
            rawLang = rawLangLine;
          }

          const langLower = rawLang.toLowerCase();
          const resolvedLang = rawLang && rawLang !== 'text' ? rawLang : inferLanguage(codeBody);
          
          let metaFilename = '';
          const precedingText = index > 0 ? parts[index - 1] : '';
          const directiveMatches = Array.from(
            precedingText.matchAll(/\b(?:PATCH_FILE|EDIT_FILE|UPDATE_FILE|MODIFY_FILE|CREATE_FILE|WRITE_FILE|FILENAME|FILE|PATH):[ \t]*([^\s\n]+)/gi)
          );
          if (directiveMatches.length > 0) {
            metaFilename = directiveMatches[directiveMatches.length - 1][1];
          }
          const firstCodeLine = codeBody.split('\n')[0] || '';
          const inlinePatchMatch = firstCodeLine.match(
            /^\s*(?:\/\/|#|\/\*|<!--)\s*(?:PATCH_FILE|EDIT_FILE|UPDATE_FILE|MODIFY_FILE):\s*([^\n\r]+)/i
          );
          if (!metaFilename && inlinePatchMatch?.[1]) {
            metaFilename = inlinePatchMatch[1].replace(/(?:\*\/|-->)\s*$/, '').trim();
          }
          const isPatchBlock =
            /(?:PATCH_FILE|EDIT_FILE|UPDATE_FILE|MODIFY_FILE):/i.test(precedingText) ||
            Boolean(inlinePatchMatch) ||
            isSurgicalPatchBody(codeBody);
          
          const resolvedName = metaFilename || rawHeader || autoGenerateFileName(resolvedLang, codeBody);
            
            if (resolvedLang === 'vis_prompt') {
              const cleanedPrompt = extractDallePromptText(codeBody) || codeBody.trim();
              if (isPhysicsOrBlackHolePrompt(cleanedPrompt)) {
                return (
                  <Suspense key={partKey} fallback={null}>
                    <PhysicsSimulationBox config={codeBody} theme={subTheme} language={language} isStreaming={isStreaming} attachedImages={attachedImages} />
                  </Suspense>
                );
              }
              return (
                <div key={partKey} className="my-2 px-3 py-2 rounded-lg border border-border-subtle bg-secondary/40 text-xs text-text-secondary">
                  {cleanedPrompt}
                </div>
              );
            }

            if (resolvedLang === 'mermaid') {
              return <MermaidDiagram key={partKey} chart={codeBody} theme={subTheme} appLanguage={language} />;
            }
            
            if (resolvedLang === 'recharts' || resolvedLang === 'chart' || resolvedLang === 'mathplot' || resolvedLang === 'plot3d' || resolvedLang === 'flowchart' || resolvedLang === 'diagram') {
              return (
                <Suspense key={partKey} fallback={null}>
                  <UniversalChartRenderer config={codeBody} theme={subTheme} language={language} isStreaming={isStreaming} onRetryChart={onRetryChart} />
                </Suspense>
              );
            }

            if (
              ['3dviewer', 'three_viewer', 'glb', 'gltf'].includes(langLower) ||
              ['3dviewer', 'three_viewer', 'glb', 'gltf'].includes(resolvedLang.toLowerCase())
            ) {
              let parsedUrl: string | undefined;
              let parsedObj: string | undefined;
              let parsedName = metaFilename || rawHeader || undefined;
              let parsedFmt: 'obj' | 'glb' | 'gltf' | undefined =
                langLower === 'glb' || langLower === 'gltf' ? langLower : undefined;
              const trimmedBody = codeBody.trim();
              if (/^\{[\s\S]*\}$/.test(trimmedBody)) {
                try {
                  const cfg = JSON.parse(trimmedBody);
                  parsedUrl = cfg.fileUrl || cfg.modelUrl || cfg.url;
                  parsedObj = cfg.objText || cfg.obj;
                  parsedName = cfg.filename || cfg.title || parsedName;
                  if (cfg.format === 'obj' || cfg.format === 'glb' || cfg.format === 'gltf') {
                    parsedFmt = cfg.format;
                  }
                } catch {}
              } else if (/^(?:https?:\/\/|data:|blob:|\/|\.\.?\/)/i.test(trimmedBody)) {
                parsedUrl = trimmedBody.split(/\s+/)[0];
              }
              return (
                <Suspense key={partKey} fallback={null}>
                  <ThreeDViewer
                    fileUrl={parsedUrl}
                    objText={parsedObj}
                    filename={parsedName}
                    format={parsedFmt}
                    theme={subTheme}
                    language={language}
                  />
                </Suspense>
              );
            }

            if (
              (langLower === 'obj' ||
                resolvedLang.toLowerCase() === 'obj' ||
                metaFilename?.toLowerCase().endsWith('.obj') ||
                rawHeader?.toLowerCase().endsWith('.obj')) &&
              (/(?:^|\n)\s*v\s+[-+0-9.]/m.test(codeBody) || /^(?:https?:\/\/|data:|blob:|\/|\.\.?\/)/i.test(codeBody.trim()))
            ) {
              const trimmedObj = codeBody.trim();
              const isUrlOnly = /^(?:https?:\/\/|data:|blob:|\/|\.\.?\/)\S+$/i.test(trimmedObj);
              return (
                <Suspense key={partKey} fallback={null}>
                  <ThreeDViewer
                    fileUrl={isUrlOnly ? trimmedObj : undefined}
                    objText={isUrlOnly ? undefined : codeBody}
                    filename={resolvedName}
                    format="obj"
                    theme={subTheme}
                    language={language}
                  />
                </Suspense>
              );
            }

            if (['model3d', '3dmodel', 'model4d', '4d', 'model5d', '5d', 'design3d'].includes(langLower) || ['model3d', '3dmodel', 'model4d', '4d', 'model5d', '5d', 'design3d'].includes(resolvedLang.toLowerCase())) {
              try {
                const maybeJson = JSON.parse(codeBody.trim());
                const directModelUrl = maybeJson?.fileUrl || maybeJson?.modelUrl || (typeof maybeJson?.url === 'string' && /\.(?:obj|glb|gltf)(?:[?#].*)?$/i.test(maybeJson.url) ? maybeJson.url : undefined);
                if (typeof directModelUrl === 'string' && directModelUrl.trim() && !Array.isArray(maybeJson?.parts) && !maybeJson?.image) {
                  return (
                    <Suspense key={partKey} fallback={null}>
                      <ThreeDViewer
                        fileUrl={directModelUrl.trim()}
                        filename={maybeJson?.filename || maybeJson?.title || metaFilename || rawHeader || undefined}
                        theme={subTheme}
                        language={language}
                      />
                    </Suspense>
                  );
                }
              } catch {}
              return (
                <Suspense key={partKey} fallback={null}>
                  <Model3DPanel config={codeBody} theme={subTheme} language={language} attachedImages={attachedImages} />
                </Suspense>
              );
            }

            if (
              ['shape2d', '2d', 'shape', 'shape_2d', 'geometry2d', 'drawing2d', 'blueprint', 'cad', 'cad2d', 'technical_drawing'].includes(langLower) ||
              ['shape2d', '2d', 'shape', 'shape_2d', 'geometry2d', 'drawing2d', 'blueprint', 'cad', 'cad2d', 'technical_drawing'].includes(resolvedLang.toLowerCase()) ||
              (langLower === 'svg' && !metaFilename && !rawHeader && (!workspaceFiles || workspaceFiles.length === 0) && /<svg[\s>]/i.test(codeBody))
            ) {
              return (
                <Suspense key={partKey} fallback={null}>
                  <Shape2DPanel config={codeBody} theme={subTheme} language={language} isStreaming={isStreaming} />
                </Suspense>
              );
            }

            if (
              resolvedLang === 'tradingview' ||
              resolvedLang === 'tv' ||
              langLower === 'tradingview' ||
              langLower === 'tv'
            ) {
              return (
                <Suspense key={partKey} fallback={null}>
                  <TradingViewChart rawConfig={codeBody} theme={subTheme} language={language} />
                </Suspense>
              );
            }

            if (
              ['spreadsheet', 'sheet', 'table', 'excel', 'calc'].includes(langLower) ||
              (langLower === 'csv' && codeBody.includes('\n') && (codeBody.includes(',') || codeBody.includes('\t')))
            ) {
              return (
                <Suspense key={partKey} fallback={null}>
                  <SpreadsheetTableBlock rawInput={codeBody} theme={subTheme} language={language} editableByDefault={true} />
                </Suspense>
              );
            }

            if (
              ['blackhole', 'black_hole', 'interstellar', 'physics', 'physics_sim', 'simulation', 'sim', 'incline', 'free_fall', 'pulley', 'solar_system', 'ideal_gas', 'electric_field', 'double_slit', 'radioactive', 'magnetic_field', 'magnet', 'electromagnetic_induction', 'nuclear_fission', 'fission', 'nuclear_fusion', 'fusion', 'quantum_tunneling', 'bohr_atom', 'uranium', 'time_dilation', 'newton_laws', 'newton', 'particle_accelerator', 'accelerator', 'lhc', 'cyclotron', 'quantum_theorems', 'theorems', 'redstone', 'redstone_3d', 'circuit', 'circuit_eda', 'eda', 'pcb', 'wokwi', 'spice'].includes(langLower) ||
              ['blackhole', 'black_hole', 'interstellar', 'physics', 'physics_sim', 'simulation', 'sim', 'incline', 'free_fall', 'pulley', 'solar_system', 'ideal_gas', 'electric_field', 'double_slit', 'radioactive', 'magnetic_field', 'magnet', 'electromagnetic_induction', 'nuclear_fission', 'fission', 'nuclear_fusion', 'fusion', 'quantum_tunneling', 'bohr_atom', 'uranium', 'time_dilation', 'newton_laws', 'newton', 'particle_accelerator', 'accelerator', 'lhc', 'cyclotron', 'quantum_theorems', 'theorems', 'redstone', 'redstone_3d', 'circuit', 'circuit_eda', 'eda', 'pcb', 'wokwi', 'spice'].includes(resolvedLang.toLowerCase()) ||
              ((langLower === 'json' || langLower === 'text') &&
                /^\{[\s\S]*\}$/.test(codeBody.trim()) &&
                /"(?:simType|blackHole|blackhole|customRedstone)"\s*:|"(?:board)"\s*:\s*"(?:esp32|arduino|stm32)|"(?:type|category)"\s*:\s*"(?:blackhole|black_hole|solar_system|orbit|incline|free_fall|pulley|pendulum|projectile|collision|ideal_gas|spring|wave|electric_field|double_slit|radioactive|magnetic_field|electromagnetic_induction|nuclear_fission|nuclear_fusion|quantum_tunneling|bohr_atom|time_dilation|newton_laws|particle_accelerator|redstone_3d|circuit_eda)"/i.test(codeBody))
            ) {
              return (
                <Suspense key={partKey} fallback={null}>
                  <PhysicsSimulationBox config={codeBody} theme={subTheme} language={language} isStreaming={isStreaming} attachedImages={attachedImages} />
                </Suspense>
              );
            }

            if (isDalleToolJsonPayload(codeBody)) {
              const extractedPrompt = extractDallePromptText(codeBody) || codeBody;
              if (isPhysicsOrBlackHolePrompt(extractedPrompt)) {
                return (
                  <Suspense key={partKey} fallback={null}>
                    <PhysicsSimulationBox config={codeBody} theme={subTheme} language={language} isStreaming={isStreaming} attachedImages={attachedImages} />
                  </Suspense>
                );
              }
              return (
                <div key={partKey} className="my-2 px-3 py-2 rounded-lg border border-border-subtle bg-secondary/40 text-xs text-text-secondary">
                  {extractedPrompt}
                </div>
              );
            }

            if (
              ['tree', 'dir', 'dirtree', 'filetree', 'ascii-tree'].includes(langLower) ||
              ((!langLower || ['text', 'plaintext', 'bash', 'sh'].includes(langLower)) && isDirectoryTreeText(codeBody))
            ) {
              return <DirectoryTreeBlock key={partKey} treeText={codeBody} title={metaFilename || rawHeader || t?.treeTitle} appTheme={theme} t={t} />;
            }

            const isArduinoSketchBlock =
              !hasExplicitCircuitPart &&
              !autoCircuitAttached &&
              !isPatchBlock &&
              (resolvedName.toLowerCase().endsWith('.ino') ||
                langLower === 'ino' ||
                resolvedLang.toLowerCase() === 'ino' ||
                (/\bvoid\s+setup\s*\(/.test(codeBody) && /\bvoid\s+loop\s*\(/.test(codeBody)));
            const synthesizedCircuit = isArduinoSketchBlock
              ? synthesizeCircuitConfigFromFirmware(codeBody, resolvedName)
              : null;
            if (synthesizedCircuit) {
              autoCircuitAttached = true;
            }

            return (
              <React.Fragment key={partKey}>
                <CodeBlock
                  code={codeBody}
                  language={resolvedLang}
                  filename={resolvedName}
                  hasExplicitFilename={Boolean(metaFilename || rawHeader)}
                  isPatch={isPatchBlock}
                  appTheme={theme}
                  appLanguage={language}
                  t={t}
                  attachedImages={attachedImages}
                  workspaceFiles={workspaceFiles}
                  isStreaming={isStreaming}
                  onApplyFile={onApplyFile}
                  onApplyPatch={onApplyPatch}
                />
                {synthesizedCircuit && (
                  <Suspense fallback={null}>
                    <PhysicsSimulationBox
                      config={JSON.stringify(synthesizedCircuit)}
                      theme={subTheme}
                      language={language}
                      isStreaming={isStreaming}
                      attachedImages={attachedImages}
                    />
                  </Suspense>
                )}
              </React.Fragment>
            );
        }
        
        // Intercept raw leaked tool-call JSON (e.g. {"action": "dalle.text2im", ...}) in prose parts
        if (isDalleToolJsonPayload(part)) {
          const extractedPrompt = extractDallePromptText(part) || part;
          if (isPhysicsOrBlackHolePrompt(extractedPrompt)) {
            return (
              <Suspense key={partKey} fallback={null}>
                <PhysicsSimulationBox config={part} theme={subTheme} language={language} isStreaming={isStreaming} attachedImages={attachedImages} />
              </Suspense>
            );
          }
          return (
            <div key={partKey} className="my-2 px-3 py-2 rounded-lg border border-border-subtle bg-secondary/40 text-xs text-text-secondary">
              {extractedPrompt}
            </div>
          );
        }

        // Use ReactMarkdown with protected inline/block LaTeX tokens
        const displayMsg = stripFileOperationMarkers(
          part.replace(/(?:PATCH_FILE|EDIT_FILE|UPDATE_FILE|MODIFY_FILE|CREATE_FILE|WRITE_FILE|FILENAME):\s*[^\s\n]+/gi, '')
        );
        if (!displayMsg.trim() && (/(?:PATCH_FILE|EDIT_FILE|UPDATE_FILE|MODIFY_FILE|CREATE_FILE|WRITE_FILE|FILENAME|DELETE_FILE|FILE_OP):/i.test(part))) return null;
        const { masked, tokens } = protectMarkdownMath(displayMsg);

        return (
          <div key={partKey} className="markdown-body text-text-primary leading-relaxed">
            <ReactMarkdown 
              remarkPlugins={REMARK_PLUGINS}
              components={createMarkdownComponents(tokens)}
            >
              {masked}
            </ReactMarkdown>
          </div>
        );
      })}
      {isChessRelated && <ChessProfileWidget theme={theme} />}
    </div>
  );
});

export default MarkdownRenderer;
