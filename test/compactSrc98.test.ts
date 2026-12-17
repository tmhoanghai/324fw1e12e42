import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import * as AmbientEffects from '../src/components/AmbientEffects';
import * as SidebarItems from '../src/components/SidebarItems';
import * as WorkspaceOps from '../src/lib/workspaceOps';

const ROOT = process.cwd();

function listFilesRecursive(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFilesRecursive(full));
    } else if (entry.isFile()) {
      out.push(full);
    }
  }
  return out;
}

describe('Compact src/ Folder to Exactly 98 Files While Preserving All Functionality (30 tests)', () => {
  const srcFiles = listFilesRecursive(path.resolve(ROOT, 'src'));

  it('01: src/ contains strictly 98 files', () => {
    expect(srcFiles).toHaveLength(98);
  });

  it('02: src/components/GalaxyBackground.tsx re-export stub was removed', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'src/components/GalaxyBackground.tsx'))).toBe(false);
  });

  it('03: src/components/NuclearFallout.tsx re-export stub was removed', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'src/components/NuclearFallout.tsx'))).toBe(false);
  });

  it('04: src/components/FolderItem.tsx unused stub was removed', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'src/components/FolderItem.tsx'))).toBe(false);
  });

  it('05: src/components/SortableChatItem.tsx unused stub was removed', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'src/components/SortableChatItem.tsx'))).toBe(false);
  });

  it('06: src/components/RadioactiveBackground.tsx unused stub was removed', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'src/components/RadioactiveBackground.tsx'))).toBe(false);
  });

  it('07: src/lib/linkedAccountsStorage.ts stub was compacted into App.tsx', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'src/lib/linkedAccountsStorage.ts'))).toBe(false);
  });

  it('08: src/lib/workspaceRuntimeVerifier.ts re-export stub was removed', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'src/lib/workspaceRuntimeVerifier.ts'))).toBe(false);
  });

  it('09: src/lib/fullscreenBus.ts stub was compacted into App.tsx', () => {
    expect(fs.existsSync(path.resolve(ROOT, 'src/lib/fullscreenBus.ts'))).toBe(false);
  });

  it('10: AmbientEffects exports GalaxyBackground directly', () => {
    expect(typeof AmbientEffects.GalaxyBackground).toBe('function');
  });

  it('11: AmbientEffects exports NuclearFallout directly', () => {
    expect(typeof AmbientEffects.NuclearFallout).toBe('function');
  });

  it('12: SidebarItems exports FolderItem and SortableChatItem directly', () => {
    expect(typeof SidebarItems.FolderItem).toBe('function');
    expect(typeof SidebarItems.SortableChatItem).toBe('function');
  });

  it('13: workspaceOps exports verifyWorkspaceExecution directly', () => {
    expect(typeof WorkspaceOps.verifyWorkspaceExecution).toBe('function');
  });

  it('14: workspaceOps preserves applyWorkspaceFileChanges, inferWorkspaceMimeType, mergeOperationsForChat, revertWorkspaceFileOperation', () => {
    expect(typeof WorkspaceOps.applyWorkspaceFileChanges).toBe('function');
    expect(typeof WorkspaceOps.inferWorkspaceMimeType).toBe('function');
    expect(typeof WorkspaceOps.mergeOperationsForChat).toBe('function');
    expect(typeof WorkspaceOps.revertWorkspaceFileOperation).toBe('function');
  });

  it('15: App.tsx imports GalaxyBackground and NuclearFallout from ./components/AmbientEffects', () => {
    const appCode = fs.readFileSync(path.resolve(ROOT, 'src/App.tsx'), 'utf8');
    expect(appCode).toContain("import type { NukeStage } from './components/AmbientEffects'");
    expect(appCode).toContain("import('./components/AmbientEffects').then(m => ({ default: m.NuclearFallout }))");
    expect(appCode).toContain("import('./components/AmbientEffects').then(m => ({ default: m.GalaxyBackground }))");
  });

  it('16: App.tsx imports verifyWorkspaceExecution directly from ./lib/workspaceOps', () => {
    const appCode = fs.readFileSync(path.resolve(ROOT, 'src/App.tsx'), 'utf8');
    expect(appCode).not.toContain('workspaceRuntimeVerifier');
    expect(appCode).toContain("import('./lib/workspaceOps')");
  });

  it('17: App.tsx inlines Google link helper stubs cleanly without linkedAccountsStorage import', () => {
    const appCode = fs.readFileSync(path.resolve(ROOT, 'src/App.tsx'), 'utf8');
    expect(appCode).not.toContain('linkedAccountsStorage');
    expect(appCode).toContain('function loadLocalGoogleLink(');
    expect(appCode).toContain('function saveLocalGoogleLink(');
    expect(appCode).toContain('function clearLocalGoogleLink(');
  });

  it('18: App.tsx inlines subscribeFullscreenLock helper without fullscreenBus import', () => {
    const appCode = fs.readFileSync(path.resolve(ROOT, 'src/App.tsx'), 'utf8');
    expect(appCode).not.toContain('fullscreenBus');
    expect(appCode).toContain('function subscribeFullscreenLock(');
  });

  it('19: no file in src/ imports any deleted stub module path', () => {
    const forbidden = [
      './components/GalaxyBackground',
      './components/NuclearFallout',
      './components/FolderItem',
      './components/SortableChatItem',
      './components/RadioactiveBackground',
      './lib/linkedAccountsStorage',
      './lib/workspaceRuntimeVerifier',
      './lib/fullscreenBus',
    ];
    for (const file of srcFiles) {
      const txt = fs.readFileSync(file, 'utf8');
      for (const bad of forbidden) {
        expect(txt, `${file} must not reference ${bad}`).not.toContain(bad);
      }
    }
  });

  it('20: no file in api/ references any deleted src stub path', () => {
    const apiFiles = listFilesRecursive(path.resolve(ROOT, 'api'));
    for (const file of apiFiles) {
      const txt = fs.readFileSync(file, 'utf8');
      expect(txt).not.toContain('workspaceRuntimeVerifier');
      expect(txt).not.toContain('linkedAccountsStorage');
      expect(txt).not.toContain('fullscreenBus');
    }
  });

  it('21: core entry files src/main.tsx, src/App.tsx, src/types.ts, src/constants.tsx, src/masterBrainService.ts, src/index.css all exist', () => {
    for (const rel of [
      'src/main.tsx',
      'src/App.tsx',
      'src/types.ts',
      'src/constants.tsx',
      'src/masterBrainService.ts',
      'src/index.css',
    ]) {
      expect(fs.existsSync(path.resolve(ROOT, rel))).toBe(true);
    }
  });

  it('22: core UI components remain intact in src/components', () => {
    for (const name of [
      'AmbientEffects.tsx',
      'Sidebar.tsx',
      'SidebarItems.tsx',
      'MessageList.tsx',
      'MarkdownRenderer.tsx',
      'ChatInput.tsx',
      'WorkspaceRunnerModal.tsx',
      'PhysicsSimulationBox.tsx',
      'MedicalWorkspaceModal.tsx',
      'UpdateLogModal.tsx',
    ]) {
      expect(fs.existsSync(path.resolve(ROOT, 'src/components', name))).toBe(true);
    }
  });

  it('23: core engines remain intact in src/lib', () => {
    for (const name of [
      'neuralBridge.ts',
      'workspaceOps.ts',
      'workspaceBuilder.ts',
      'fileGenerator.ts',
      'filePatcher.ts',
      'medicalEngine.ts',
      'narratorVoices.ts',
      'physicsSimEngine.ts',
      'tcnClientEngine.ts',
      'tradingView.ts',
    ]) {
      expect(fs.existsSync(path.resolve(ROOT, 'src/lib', name))).toBe(true);
    }
  });

  it('24: verifyWorkspaceExecution detects syntax/missing entry issues cleanly after compaction', async () => {
    const res = await WorkspaceOps.verifyWorkspaceExecution([], 'empty-proj');
    expect(res.ok).toBe(false);
    expect(res.errors.length).toBeGreaterThan(0);
  });

  it('25: verifyWorkspaceExecution succeeds on valid minimal React/TS workspace', async () => {
    const res = await WorkspaceOps.verifyWorkspaceExecution(
      [
        {
          path: 'package.json',
          name: 'package.json',
          mimeType: 'application/json',
          size: 40,
          content: '{"name":"demo","scripts":{"dev":"vite"}}',
          isBinary: false,
        },
        {
          path: 'index.html',
          name: 'index.html',
          mimeType: 'text/html',
          size: 80,
          content: '<!doctype html><html><body><div id="root"></div><script type="module" src="/src/main.tsx"></script></body></html>',
          isBinary: false,
        },
        {
          path: 'src/main.tsx',
          name: 'main.tsx',
          mimeType: 'text/typescript',
          size: 40,
          content: 'export const x = 1;',
          isBinary: false,
        },
      ],
      'valid-proj'
    );
    expect(res.ok).toBe(true);
  });

  it('26: Sidebar.tsx still imports FolderItem and SortableChatItem from ./SidebarItems', () => {
    const code = fs.readFileSync(path.resolve(ROOT, 'src/components/Sidebar.tsx'), 'utf8');
    expect(code).toContain('import { FolderItem, SortableChatItem } from "./SidebarItems"');
  });

  it('27: every file in src/ has a valid extension (.ts, .tsx, .css)', () => {
    for (const file of srcFiles) {
      expect(file).toMatch(/\.(ts|tsx|css)$/);
    }
  });

  it('28: src/ contains zero empty (0-byte) files', () => {
    for (const file of srcFiles) {
      const stat = fs.statSync(file);
      expect(stat.size, `${file} should not be empty`).toBeGreaterThan(0);
    }
  });

  it('29: src/components/AmbientEffects.tsx has valid non-empty source code for both GalaxyBackground and NuclearFallout', () => {
    const code = fs.readFileSync(path.resolve(ROOT, 'src/components/AmbientEffects.tsx'), 'utf8');
    expect(code).toContain('export const GalaxyBackground');
    expect(code).toContain('export const NuclearFallout');
    expect(code).toContain('export type NukeStage');
  });

  it('30: src/ file count breakdown sums to exact 98 (root + components + lib)', () => {
    const rootCount = srcFiles.filter((f) => path.dirname(f) === path.resolve(ROOT, 'src')).length;
    const compCount = srcFiles.filter((f) => path.dirname(f) === path.resolve(ROOT, 'src/components')).length;
    const libCount = srcFiles.filter((f) => path.dirname(f) === path.resolve(ROOT, 'src/lib')).length;
    expect(rootCount + compCount + libCount).toBe(98);
    expect(srcFiles.length).toBe(98);
  });
});
