import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  applySurgicalPatch,
  extractFilePatchesFromMarkdown,
  hasTruncatedPlaceholders,
  isSurgicalPatchBody,
  mergeCodeWithPlaceholders,
  parsePatchHunks,
  parseUnifiedDiffSections,
} from '../src/lib/filePatcher';
import {
  extractFileOperationsFromMarkdown,
  extractFilesFromMarkdown,
} from '../src/lib/fileGenerator';
import {
  applyWorkspaceFileChanges,
  inferWorkspaceMimeType,
  resolveSafeEditContent,
  revertWorkspaceFileOperation,
} from '../src/lib/workspaceOps';
import { getUiExtras } from '../src/lib/i18nExtended';
import { NARRATOR_VOICES } from '../src/lib/narratorVoices';
import { Language, WorkspaceFile } from '../src/types';

const ROOT = path.resolve(__dirname, '..');

function mkFile(filePath: string, content: string): WorkspaceFile {
  return {
    path: filePath,
    name: filePath.split('/').pop() || filePath,
    mimeType: inferWorkspaceMimeType(filePath),
    size: content.length,
    content,
    isBinary: false,
  };
}

describe('AI File Creation & Surgical Editing Upgrade (30 tests)', () => {
  it('01: detects unified diff @@ headers via isSurgicalPatchBody', () => {
    const body = ['--- a/src/math.ts', '+++ b/src/math.ts', '@@ -1,3 +1,3 @@', ' const x = 1;', '-const y = 2;', '+const y = 20;'].join('\n');
    expect(isSurgicalPatchBody(body)).toBe(true);
  });

  it('02: parses and applies single-file unified diff cleanly', () => {
    const orig = ['export function greet(name: string) {', '  const prefix = "Hello";', '  return `${prefix} ${name}`;', '}'].join('\n');
    const diff = [
      '```diff',
      '--- a/src/greet.ts',
      '+++ b/src/greet.ts',
      '@@ -1,4 +1,4 @@',
      ' export function greet(name: string) {',
      '-  const prefix = "Hello";',
      '+  const prefix = "Xin chào";',
      '   return `${prefix} ${name}`;',
      ' }',
      '```',
    ].join('\n');
    const patches = extractFilePatchesFromMarkdown(diff);
    expect(patches).toHaveLength(1);
    expect(patches[0].path).toBe('src/greet.ts');
    const applied = applySurgicalPatch(orig, patches[0].hunks);
    expect(applied.appliedHunks).toBe(1);
    expect(applied.nextContent).toContain('"Xin chào"');
    expect(applied.nextContent).toContain('return `${prefix} ${name}`;');
  });

  it('03: extracts multi-file unified diff with diff --git headers without PATCH_FILE tags', () => {
    const md = [
      '```diff',
      'diff --git a/src/a.ts b/src/a.ts',
      '--- a/src/a.ts',
      '+++ b/src/a.ts',
      '@@ -1,2 +1,2 @@',
      '-export const a = 1;',
      '+export const a = 10;',
      ' export const keepA = true;',
      'diff --git a/src/b.ts b/src/b.ts',
      '--- a/src/b.ts',
      '+++ b/src/b.ts',
      '@@ -1,2 +1,2 @@',
      '-export const b = 2;',
      '+export const b = 20;',
      ' export const keepB = true;',
      '```',
    ].join('\n');
    const patches = extractFilePatchesFromMarkdown(md);
    expect(patches).toHaveLength(2);
    expect(patches.map((p) => p.path)).toEqual(['src/a.ts', 'src/b.ts']);
  });

  it('04: parses --- /dev/null unified diff as new-file creation inside workspaceOps', () => {
    const diffMd = [
      '```diff',
      '--- /dev/null',
      '+++ b/src/utils/date.ts',
      '@@ -0,0 +1,2 @@',
      '+export function today() {',
      '+  return new Date().toISOString().slice(0, 10);',
      '+}',
      '```',
    ].join('\n');
    const patches = extractFilePatchesFromMarkdown(diffMd);
    expect(patches).toHaveLength(1);
    const res = applyWorkspaceFileChanges([], [], [], patches);
    expect(res.updatedPaths).toEqual(['src/utils/date.ts']);
    expect(res.nextFiles[0].content).toContain('export function today()');
    expect(res.operations[0]).toMatchObject({ path: 'src/utils/date.ts', action: 'create' });
  });

  it('05: ignores "\\ No newline at end of file" markers inside unified diffs', () => {
    const diff = [
      '--- a/a.txt',
      '+++ b/a.txt',
      '@@ -1,2 +1,2 @@',
      ' alpha',
      '-beta',
      '+gamma',
      '\\ No newline at end of file',
    ].join('\n');
    const sections = parseUnifiedDiffSections(diff);
    expect(sections).toHaveLength(1);
    const res = applySurgicalPatch('alpha\nbeta', sections[0].hunks);
    expect(res.nextContent).toBe('alpha\ngamma');
  });

  it('06: handles pure insertion unified diff hunk with oldStart > 1', () => {
    const orig = ['line 1', 'line 2', 'line 3'].join('\n');
    const diff = ['@@ -2,0 +2,1 @@', '+inserted line'].join('\n');
    const res = applySurgicalPatch(orig, diff);
    expect(res.appliedHunks).toBe(1);
    expect(res.nextContent).toContain('inserted line');
  });

  it('07: parses combined SEARCH/REPLACE and INSERT_AFTER/APPEND directives in the same block', () => {
    const body = [
      '<<<<<<< SEARCH',
      'const port = 3000;',
      '=======',
      'const port = 8080;',
      '>>>>>>> REPLACE',
      'APPEND:',
      'export { port };',
    ].join('\n');
    const hunks = parsePatchHunks(body);
    expect(hunks).toHaveLength(2);
    expect(hunks[0].kind).toBe('replace');
    expect(hunks[1].kind).toBe('append');
    const res = applySurgicalPatch('const port = 3000;', hunks);
    expect(res.nextContent).toBe('const port = 8080;\nexport { port };');
  });

  it('08: supports inline // PATCH_FILE: path/file.ts first-line directive inside fenced block', () => {
    const md = [
      '```ts',
      '// PATCH_FILE: src/config.ts',
      '<<<<<<< SEARCH',
      'export const DEBUG = false;',
      '=======',
      'export const DEBUG = true;',
      '>>>>>>> REPLACE',
      '```',
    ].join('\n');
    expect(extractFilesFromMarkdown(md)).toHaveLength(0);
    const patches = extractFilePatchesFromMarkdown(md);
    expect(patches).toHaveLength(1);
    expect(patches[0].path).toBe('src/config.ts');
  });

  it('09: supports # EDIT_FILE: script.py inline directive for Python patches', () => {
    const md = [
      '```py',
      '# EDIT_FILE: scripts/run.py',
      'INSERT_AFTER: import sys',
      'import os',
      '```',
    ].join('\n');
    expect(extractFilesFromMarkdown(md)).toHaveLength(0);
    const patches = extractFilePatchesFromMarkdown(md);
    expect(patches).toHaveLength(1);
    expect(patches[0].path).toBe('scripts/run.py');
    const res = applySurgicalPatch('import sys\nprint(1)', patches[0].hunks);
    expect(res.nextContent).toBe('import sys\nimport os\nprint(1)');
  });

  it('10: excludes EDIT_FILE and UPDATE_FILE blocks from full-file extractFilesFromMarkdown', () => {
    const md = [
      'EDIT_FILE: src/App.tsx',
      '```tsx',
      'INSERT_BEFORE: return null;',
      'const ready = true;',
      '```',
      'UPDATE_FILE: src/styles.css',
      '```css',
      'APPEND:',
      '.card { padding: 8px; }',
      '```',
    ].join('\n');
    expect(extractFilesFromMarkdown(md)).toHaveLength(0);
    expect(extractFilePatchesFromMarkdown(md)).toHaveLength(2);
  });

  it('11: applies indentation-tolerant fuzzy matching and preserves outer indentation', () => {
    const orig = ['function calc() {', '    const base = 10;', '    return base * 2;', '}'].join('\n');
    const patch = ['<<<<<<< SEARCH', 'const base = 10;', 'return base * 2;', '=======', 'const base = 25;', 'return base * 3;', '>>>>>>> REPLACE'].join('\n');
    const res = applySurgicalPatch(orig, patch);
    expect(res.appliedHunks).toBe(1);
    expect(res.nextContent).toBe(['function calc() {', '    const base = 25;', '    return base * 3;', '}'].join('\n'));
  });

  it('12: applies whitespace-collapsed fuzzy matching when internal spacing differs', () => {
    const orig = ['const   items  =  [ 1, 2, 3 ];', 'console.log(items);'].join('\n');
    const patch = ['<<<<<<< SEARCH', 'const items = [ 1, 2, 3 ];', '=======', 'const items = [1, 2, 3, 4];', '>>>>>>> REPLACE'].join('\n');
    const res = applySurgicalPatch(orig, patch);
    expect(res.appliedHunks).toBe(1);
    expect(res.nextContent).toContain('[1, 2, 3, 4]');
  });

  it('13: preserves CRLF line endings when patching Windows-formatted files', () => {
    const orig = 'const a = 1;\r\nconst b = 2;';
    const res = applySurgicalPatch(orig, '<<<<<<< SEARCH\nconst b = 2;\n=======\nconst b = 9;\n>>>>>>> REPLACE');
    expect(res.nextContent).toBe('const a = 1;\r\nconst b = 9;');
  });

  it('14: counts unmatched SEARCH blocks as failedHunks without corrupting original content', () => {
    const orig = 'export const intact = true;';
    const res = applySurgicalPatch(orig, '<<<<<<< SEARCH\nnonExistent();\n=======\nchanged();\n>>>>>>> REPLACE');
    expect(res.appliedHunks).toBe(0);
    expect(res.failedHunks).toBe(1);
    expect(res.nextContent).toBe(orig);
  });

  it('15: detects AI omission placeholders accurately without false positives on JS spread syntax', () => {
    expect(hasTruncatedPlaceholders('import A from "a";\n// ... existing code ...\nexport const z = 1;')).toBe(true);
    expect(hasTruncatedPlaceholders('<div>\n  {/* ... existing JSX ... */}\n  <Btn />\n</div>')).toBe(true);
    expect(hasTruncatedPlaceholders('# ... rest of file ...\nprint("done")')).toBe(true);
    expect(hasTruncatedPlaceholders('/* ... unchanged ... */')).toBe(true);

    const validSpread = [
      'export function Button({ className, ...props }: any) {',
      '  const merged = { ...props, role: "button" };',
      '  return <button {...merged}>Loading...</button>;',
      '}',
    ].join('\n');
    expect(hasTruncatedPlaceholders(validSpread)).toBe(false);
  });

  it('16: mergeCodeWithPlaceholders restores untouched middle code seamlessly', () => {
    const original = [
      'import React from "react";',
      'import { a } from "./a";',
      'export function helperOne() { return 1; }',
      'export function helperTwo() { return 2; }',
      'export function helperThree() { return 3; }',
    ].join('\n');
    const draft = [
      'import React from "react";',
      'import { a } from "./a";',
      'import { newMod } from "./newMod";',
      '// ... existing code ...',
      'export function helperThree() { return 300; }',
    ].join('\n');
    const merged = mergeCodeWithPlaceholders(original, draft);
    expect(merged.replacedSegments).toBe(1);
    expect(merged.unresolvedPlaceholders).toBe(0);
    expect(merged.mergedContent).toContain('import { newMod } from "./newMod";');
    expect(merged.mergedContent).toContain('export function helperOne() { return 1; }');
    expect(merged.mergedContent).toContain('export function helperTwo() { return 2; }');
    expect(merged.mergedContent).toContain('export function helperThree() { return 300; }');
  });

  it('17: mergeCodeWithPlaceholders preserves leading imports before a top placeholder', () => {
    const original = [
      'import { one } from "./1";',
      'import { two } from "./2";',
      'export function main() {',
      '  return one() + two();',
      '}',
    ].join('\n');
    const draft = [
      '// ... existing imports ...',
      'export function main() {',
      '  return one() + two() + 10;',
      '}',
    ].join('\n');
    const merged = mergeCodeWithPlaceholders(original, draft);
    expect(merged.replacedSegments).toBe(1);
    expect(merged.mergedContent).toContain('import { one } from "./1";');
    expect(merged.mergedContent).toContain('import { two } from "./2";');
    expect(merged.mergedContent).toContain('return one() + two() + 10;');
  });

  it('18: mergeCodeWithPlaceholders preserves trailing code after a bottom placeholder', () => {
    const original = [
      'const VERSION = 1;',
      'export function alpha() { return "a"; }',
      'export function beta() { return "b"; }',
    ].join('\n');
    const draft = [
      'const VERSION = 2;',
      'export function alpha() { return "a"; }',
      '// ... rest of code ...',
    ].join('\n');
    const merged = mergeCodeWithPlaceholders(original, draft);
    expect(merged.replacedSegments).toBe(1);
    expect(merged.mergedContent).toContain('const VERSION = 2;');
    expect(merged.mergedContent).toContain('export function beta() { return "b"; }');
  });

  it('19: resolveSafeEditContent blocks destructive small skeleton from wiping large file without anchors', () => {
    const longOriginal = Array.from({ length: 30 }, (_, i) => `export const line${i} = ${i};`).join('\n');
    const badSkeleton = ['// ... existing code ...', 'export const brandNewUnanchored = 999;'].join('\n');
    const res = resolveSafeEditContent(longOriginal, badSkeleton);
    expect(res.blockedDestructiveSkeleton).toBe(true);
    expect(res.content).toBe(longOriginal);
  });

  it('20: applyWorkspaceFileChanges auto-merges placeholder draft into existing file instead of wiping it', () => {
    const existing = mkFile(
      'src/store.ts',
      ['export const a = 1;', 'export const b = 2;', 'export const c = 3;', 'export const d = 4;'].join('\n')
    );
    const draft = ['export const a = 10;', '// ... existing code ...', 'export const d = 4;'].join('\n');
    const changeSet = applyWorkspaceFileChanges([existing], [{ path: 'src/store.ts', content: draft }]);
    expect(changeSet.nextFiles[0].content).toContain('export const b = 2;');
    expect(changeSet.nextFiles[0].content).toContain('export const c = 3;');
    expect(changeSet.nextFiles[0].content).toContain('export const a = 10;');
  });

  it('21: extractFilesFromMarkdown recognizes markdown headings, bold paths, and blank-line hints', () => {
    const md = [
      '### 1. Tạo file `src/components/Badge.tsx`:',
      '',
      '```tsx',
      'export const Badge = () => <span>OK</span>;',
      '```',
      '',
      '**src/utils/format.ts**',
      '```ts',
      'export const trim = (s: string) => s.trim();',
      '```',
    ].join('\n');
    const files = extractFilesFromMarkdown(md);
    expect(files).toHaveLength(2);
    expect(files[0]).toMatchObject({ filename: 'src/components/Badge.tsx', hasExplicitFilename: true });
    expect(files[1]).toMatchObject({ filename: 'src/utils/format.ts', hasExplicitFilename: true });
  });

  it('22: extractFilesFromMarkdown supports CREATE_FILE and WRITE_FILE directives and Dockerfile/Makefile', () => {
    const md = [
      'CREATE_FILE: Dockerfile',
      '```dockerfile',
      'FROM node:20-alpine',
      '```',
      'WRITE_FILE: src/server.ts',
      '```ts',
      'console.log("up");',
      '```',
    ].join('\n');
    const files = extractFilesFromMarkdown(md);
    expect(files.map((f) => f.filename)).toEqual(['Dockerfile', 'src/server.ts']);
  });

  it('23: extractFileOperationsFromMarkdown detects streaming tail for inline PATCH_FILE and unified diffs', () => {
    const streamingInline = '```ts\n// PATCH_FILE: src/App.tsx\n<<<<<<< SEARCH\nconst x = 1;';
    expect(extractFileOperationsFromMarkdown(streamingInline, ['src/App.tsx'], true)).toEqual([
      { path: 'src/App.tsx', action: 'edit', status: 'running' },
    ]);

    const streamingDiff = '```diff\n--- a/src/utils.ts\n+++ b/src/utils.ts\n@@ -1,2 +1,2 @@\n-const a = 1;';
    expect(extractFileOperationsFromMarkdown(streamingDiff, ['src/utils.ts'], true)).toEqual([
      { path: 'src/utils.ts', action: 'edit', status: 'running' },
    ]);
  });

  it('24: inferWorkspaceMimeType returns accurate MIME types for common source/config files', () => {
    expect(inferWorkspaceMimeType('src/App.tsx')).toBe('text/typescript-jsx');
    expect(inferWorkspaceMimeType('styles/main.css')).toBe('text/css');
    expect(inferWorkspaceMimeType('package.json')).toBe('application/json');
    expect(inferWorkspaceMimeType('scripts/train.py')).toBe('text/x-python');
  });

  it('25: revertWorkspaceFileOperation undoes a "create" operation by removing the created file', () => {
    const initial = [mkFile('src/index.ts', 'console.log(1);')];
    const cs = applyWorkspaceFileChanges(initial, [{ path: 'src/newHelper.ts', content: 'export const x = 1;' }]);
    expect(cs.nextFiles).toHaveLength(2);
    const rev = revertWorkspaceFileOperation(cs.nextFiles, cs.operations[0]);
    expect(rev.reverted).toBe(true);
    expect(rev.nextFiles.map((f) => f.path)).toEqual(['src/index.ts']);
  });

  it('26: revertWorkspaceFileOperation undoes an "edit" operation by restoring exact oldContent', () => {
    const initial = [mkFile('src/App.tsx', 'export default function App() { return "old"; }')];
    const cs = applyWorkspaceFileChanges(initial, [
      { path: 'src/App.tsx', content: 'export default function App() { return "new"; }' },
    ]);
    expect(cs.nextFiles[0].content).toContain('"new"');
    const rev = revertWorkspaceFileOperation(cs.nextFiles, cs.operations[0]);
    expect(rev.reverted).toBe(true);
    expect(rev.nextFiles[0].content).toBe('export default function App() { return "old"; }');
  });

  it('27: revertWorkspaceFileOperation undoes a "delete" operation and skips already-reverted ops', () => {
    const initial = [mkFile('src/legacy.ts', 'export const legacy = 42;')];
    const cs = applyWorkspaceFileChanges(initial, [], ['src/legacy.ts']);
    expect(cs.nextFiles).toHaveLength(0);
    const rev1 = revertWorkspaceFileOperation(cs.nextFiles, cs.operations[0]);
    expect(rev1.reverted).toBe(true);
    expect(rev1.nextFiles[0].content).toBe('export const legacy = 42;');

    const rev2 = revertWorkspaceFileOperation(rev1.nextFiles, { ...cs.operations[0], reverted: true });
    expect(rev2.reverted).toBe(false);
  });

  it('28: App.tsx auto-materializes explicit files, syncs attachments, and wires handleRevertFileOperation', () => {
    const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.tsx'), 'utf8');
    expect(appSrc).toContain('revertWorkspaceFileOperation');
    expect(appSrc).toContain('handleRevertFileOperation');
    expect(appSrc).toContain('onRevertFileOperation={handleRevertFileOperation}');
    expect(appSrc).toContain('patchableFiles.some(b => Boolean(b.hasExplicitFilename))');
    expect(appSrc).toContain('latestAttachmentByName');
  });

  it('29: FileOperationBox renders minimalist Undo button & all 7 locales provide undo/reverted strings', () => {
    const boxSrc = fs.readFileSync(path.join(ROOT, 'src/components/FileOperationBox.tsx'), 'utf8');
    expect(boxSrc).toContain('onRevertOperation');
    expect(boxSrc).toContain('RotateCcw');
    expect(boxSrc).toContain('ui.undo');
    expect(boxSrc).toContain('ui.reverted');

    for (const lang of Object.values(Language)) {
      const fileOps = getUiExtras(lang).fileOps;
      expect(fileOps.undo.length).toBeGreaterThan(0);
      expect(fileOps.reverted.length).toBeGreaterThan(0);
    }
  });

  it('30: updates Mitsuri avatar URL to the exact Pinterest image requested by user', () => {
    expect(NARRATOR_VOICES.mitsuri.avatarUrl).toBe(
      'https://i.pinimg.com/474x/9c/1c/eb/9c1ceb2891d4719f188184b2a40e9c88.jpg'
    );
  });
});
