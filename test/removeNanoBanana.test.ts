import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import express from 'express';
import { AIMode, Language } from '../src/types';
import { getUiExtras } from '../src/lib/i18nExtended';
import { getSystemPrompt, classifyImplicitVisualIntent } from '../src/lib/neuralBridge';
import { extractFilesFromMarkdown, extractFileOperationsFromMarkdown } from '../src/lib/fileGenerator';
import { parsePhysicsSimConfig } from '../src/lib/physicsSimEngine';
import handler from '../api/index';

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.resolve(ROOT, relPath), 'utf8');
}

async function callApi(url: string, method: 'GET' | 'POST' = 'GET', body?: any) {
  const server = http.createServer((req, res) => {
    if (method === 'POST' && body !== undefined) {
      (req as any).body = body;
    }
    handler(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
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

describe('Complete Nano Banana & Legacy Image-Gen Removal (30 tests)', () => {
  beforeEach(() => {
    // Ensure express import isn't tree-shaken away in environments
    expect(typeof express).toBe('function');
  });

  it('01: src/components/ImageGenerator.tsx does not exist', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'src/components/ImageGenerator.tsx'))).toBe(false);
  });

  it('02: api/_app.ts contains no /api/generate-image route', () => {
    const code = readRepoFile('api/_app.ts');
    expect(code).not.toContain('/api/generate-image');
    expect(code).not.toMatch(/nano[\s_-]*banana/i);
  });

  it('03: POST /api/generate-image returns 404', async () => {
    const res = await callApi('/api/generate-image', 'POST', { prompt: 'draw cat' });
    expect(res.status).toBe(404);
  });

  it('04: POST /api/index?__vpath=generate-image returns 404', async () => {
    const res = await callApi('/api/index?__vpath=generate-image', 'POST', { prompt: 'draw cat' });
    expect(res.status).toBe(404);
  });

  it('05: src/components/MarkdownRenderer.tsx contains no nano_banana or Nano Banana', () => {
    const code = readRepoFile('src/components/MarkdownRenderer.tsx');
    expect(code).not.toMatch(/nano[\s_-]*banana/i);
    expect(code).not.toContain('ImageGenerator');
  });

  it('06: src/lib/fileGenerator.ts contains no nano_banana', () => {
    const code = readRepoFile('src/lib/fileGenerator.ts');
    expect(code).not.toMatch(/nano[\s_-]*banana/i);
  });

  it('07: src/lib/neuralBridge.ts contains no nano_banana or Nano Banana', () => {
    const code = readRepoFile('src/lib/neuralBridge.ts');
    expect(code).not.toMatch(/nano[\s_-]*banana/i);
  });

  it('08: src/masterBrainService.ts contains no nano_banana or Nano Banana', () => {
    const code = readRepoFile('src/masterBrainService.ts');
    expect(code).not.toMatch(/nano[\s_-]*banana/i);
  });

  it('09: src/lib/i18nTypes.ts has no imageGen key', () => {
    const code = readRepoFile('src/lib/i18nTypes.ts');
    expect(code).not.toContain('imageGen');
  });

  it('10: src/lib/i18nLocalesEnVi.ts has no imageGen key', () => {
    const code = readRepoFile('src/lib/i18nLocalesEnVi.ts');
    expect(code).not.toContain('imageGen');
  });

  it('11: src/lib/i18nLocalesAsia.ts has no imageGen key', () => {
    const code = readRepoFile('src/lib/i18nLocalesAsia.ts');
    expect(code).not.toContain('imageGen');
  });

  it('12: src/lib/i18nLocalesEuro.ts has no imageGen key', () => {
    const code = readRepoFile('src/lib/i18nLocalesEuro.ts');
    expect(code).not.toContain('imageGen');
  });

  it('13: getUiExtras(ENGLISH) omits imageGen', () => {
    const pack = getUiExtras(Language.ENGLISH) as any;
    expect(pack.imageGen).toBeUndefined();
  });

  it('14: getUiExtras(VIETNAMESE) omits imageGen', () => {
    const pack = getUiExtras(Language.VIETNAMESE) as any;
    expect(pack.imageGen).toBeUndefined();
  });

  it('15: getUiExtras(JAPANESE) omits imageGen', () => {
    const pack = getUiExtras(Language.JAPANESE) as any;
    expect(pack.imageGen).toBeUndefined();
  });

  it('16: getUiExtras(CHINESE) omits imageGen', () => {
    const pack = getUiExtras(Language.CHINESE) as any;
    expect(pack.imageGen).toBeUndefined();
  });

  it('17: getUiExtras(SPANISH/FRENCH/GERMAN) omits imageGen', () => {
    for (const lang of [Language.SPANISH, Language.FRENCH, Language.GERMAN]) {
      const pack = getUiExtras(lang) as any;
      expect(pack.imageGen).toBeUndefined();
    }
  });

  it('18: no file in src/ mentions nano_banana or Nano Banana', () => {
    const srcFiles: string[] = [];
    const walk = (dir: string) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(ent.name)) srcFiles.push(full);
      }
    };
    walk(path.resolve(ROOT, 'src'));
    for (const f of srcFiles) {
      const txt = fs.readFileSync(f, 'utf8');
      expect(txt, `${f} should not mention Nano Banana`).not.toMatch(/nano[\s_-]*banana/i);
    }
  });

  it('19: no file in api/ mentions nano_banana, Nano Banana, or gemini image-gen models', () => {
    const apiFiles = fs.readdirSync(path.resolve(ROOT, 'api')).filter((f) => /\.(ts|js)$/.test(f));
    for (const f of apiFiles) {
      const txt = fs.readFileSync(path.join(ROOT, 'api', f), 'utf8');
      expect(txt).not.toMatch(/nano[\s_-]*banana/i);
      expect(txt).not.toContain('flash-lite-image');
      expect(txt).not.toContain('pro-image');
    }
  });

  it('20: metadata.json and index.html contain no Nano Banana references', () => {
    expect(readRepoFile('metadata.json')).not.toMatch(/nano[\s_-]*banana/i);
    expect(readRepoFile('index.html')).not.toMatch(/nano[\s_-]*banana/i);
  });

  it('21: getSystemPrompt in CHAT mode does not mention Nano Banana and keeps core identity', () => {
    const prompt = getSystemPrompt(AIMode.CHAT, Language.VIETNAMESE, '', '', false, 1, {
      userPrompt: 'xin chào',
    });
    expect(prompt).not.toMatch(/nano[\s_-]*banana/i);
    expect(prompt).toContain('TheMaster');
  });

  it('22: getSystemPrompt in ENGLISH mode omits Nano Banana and preserves strict rules', () => {
    const prompt = getSystemPrompt(AIMode.CHAT, Language.ENGLISH, '', '', false, 1, {
      userPrompt: 'draw a flowchart',
      visualIntent: classifyImplicitVisualIntent('draw a flowchart'),
    });
    expect(prompt).not.toMatch(/nano[\s_-]*banana/i);
    expect(prompt).toContain('dalle.text2im');
  });

  it('23: getSystemPrompt for physics simulation omits Nano Banana and keeps blackhole/physics boxes', () => {
    const prompt = getSystemPrompt(AIMode.FAST, Language.VIETNAMESE, '', '', false, 1, {
      userPrompt: 'vẽ mô phỏng hố đen interstellar',
      visualIntent: classifyImplicitVisualIntent('vẽ mô phỏng hố đen interstellar'),
    });
    expect(prompt).not.toMatch(/nano[\s_-]*banana/i);
    expect(prompt).toContain('blackhole');
  });

  it('24: getSystemPrompt for 3D models omits Nano Banana and keeps model3d directives', () => {
    const prompt = getSystemPrompt(AIMode.CREATIVE, Language.VIETNAMESE, '', '', false, 1, {
      userPrompt: 'vẽ mô hình 3d tesseract',
      visualIntent: classifyImplicitVisualIntent('vẽ mô hình 3d tesseract'),
    });
    expect(prompt).not.toMatch(/nano[\s_-]*banana/i);
    expect(prompt).toContain('model3d');
  });

  it('25: extractFilesFromMarkdown still ignores vis_prompt, mermaid, recharts, and physics blocks', () => {
    const md = [
      '```vis_prompt\n{"prompt":"ignored"}\n```',
      '```recharts\n{"type":"bar","data":[]}\n```',
      '```physics\n{"type":"pendulum"}\n```',
      '```ts\n// FILENAME: src/demo.ts\nexport const ok = true;\n```',
    ].join('\n\n');
    const files = extractFilesFromMarkdown(md);
    expect(files).toHaveLength(1);
    expect(files[0].filename).toBe('src/demo.ts');
  });

  it('26: extractFileOperationsFromMarkdown still works cleanly for code blocks without nano_banana', () => {
    const md = '```ts\n// FILENAME: src/hello.ts\nexport const a = 1;\n```';
    const ops = extractFileOperationsFromMarkdown(md, []);
    expect(ops).toEqual([{ path: 'src/hello.ts', action: 'create', status: 'done' }]);
  });

  it('27: parsePhysicsSimConfig still handles blackhole dalle.text2im leak interception cleanly', () => {
    const cfg = parsePhysicsSimConfig('{"action":"dalle.text2im","action_input":"{\\"prompt\\":\\"supermassive black hole\\"}"}');
    expect(cfg.type).toBe('blackhole');
  });

  it('28: UpdateLogModal contains no Nano Banana entry', () => {
    const code = readRepoFile('src/components/UpdateLogModal.tsx');
    expect(code).not.toMatch(/nano[\s_-]*banana/i);
  });

  it('29: /api/health still succeeds and reports gemini-3.1-flash-lite after route cleanup', async () => {
    const res = await callApi('/api/health');
    expect(res.status).toBe(200);
    const json = JSON.parse(res.text);
    expect(json.status).toBe('ok');
    expect(json.model).toBe('gemini-3.1-flash-lite');
  });

  it('30: no AIMode enum value relates to image generation or Nano Banana', () => {
    const modes = Object.values(AIMode);
    expect(modes).not.toContain('ImageGen');
    expect(modes).not.toContain('NanoBanana');
    expect(modes.some((m) => /image|banana|nano/i.test(m))).toBe(false);
  });
});
