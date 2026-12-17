export interface PatchHunk {
  kind: 'replace' | 'insert_after' | 'insert_before' | 'append' | 'prepend' | 'at_line';
  search?: string;
  replace: string;
  line?: number;
}

export interface ParsedFilePatch {
  path: string;
  language: string;
  rawBody: string;
  hunks: PatchHunk[];
}

export interface TextPageInfo {
  pageNumber: number;
  startLine: number; // 1-indexed
  endLine: number;   // 1-indexed
  preview: string;
}

function cleanPatchPath(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^[*_`"'<]+|[*_`"'<>]+$/g, '')
    .replace(/^(?:a|b)\/(?=.+\.[a-z0-9]+$)/i, '')
    .replace(/^\.\/+/, '')
    .replace(/^\/+/, '')
    .trim();
}

const UNIFIED_HUNK_HEADER_RE = /^@@\s+-\d+(?:,\d+)?\s+\+\d+(?:,\d+)?\s+@@/m;
const INLINE_PATCH_HEADER_RE =
  /^\s*(?:\/\/|#|\/\*|<!--)\s*(?:PATCH_FILE|EDIT_FILE|UPDATE_FILE|MODIFY_FILE):\s*([^\n\r]+)/i;

export function isSurgicalPatchBody(body: string): boolean {
  if (!body) return false;
  if (/<<<<<<<\s*SEARCH[\s\S]*?=======[\s\S]*?>>>>>>>\s*REPLACE/i.test(body)) {
    return true;
  }
  if (/^\s*(?:INSERT_AFTER|INSERT_BEFORE|APPEND|PREPEND|AT_LINE)\s*:/im.test(body)) {
    return true;
  }
  if (UNIFIED_HUNK_HEADER_RE.test(body)) {
    return true;
  }
  return false;
}

const PLACEHOLDER_LINE_PATTERNS: RegExp[] = [
  /^\/\/\s*\.\.\.(?:\s|$)/i,
  /^\/\/\s*(?:existing|unchanged|rest\s+of|remaining|same\s+as|keep\s+existing|previous|giữ\s+nguyên|phần\s+còn\s+lại|như\s+cũ)\b.*(?:\.\.\.|…)?\s*$/i,
  /^#\s*\.\.\.(?:\s|$)/i,
  /^#\s*(?:existing|unchanged|rest\s+of|remaining|same\s+as|keep\s+existing|giữ\s+nguyên|phần\s+còn\s+lại)\b.*(?:\.\.\.|…)?\s*$/i,
  /^\/\*\*?\s*\.\.\.[\s\S]*?\*\/$/i,
  /^\/\*\*?\s*(?:existing|unchanged|rest\s+of|remaining|keep\s+existing|giữ\s+nguyên|phần\s+còn\s+lại)[\s\S]*?\*\/$/i,
  /^\{\/\*\s*\.\.\.[\s\S]*?\*\/\}$/i,
  /^\{\/\*\s*(?:existing|unchanged|rest\s+of|remaining|keep\s+existing|giữ\s+nguyên|phần\s+còn\s+lại)[\s\S]*?\*\/\}$/i,
  /^<!--\s*\.\.\.[\s\S]*?-->$/i,
  /^<!--\s*(?:existing|unchanged|rest\s+of|remaining|keep\s+existing|giữ\s+nguyên|phần\s+còn\s+lại)[\s\S]*?-->$/i,
];

export function isPlaceholderElisionLine(line: string): boolean {
  const trimmed = String(line || '').trim();
  if (!trimmed) return false;
  return PLACEHOLDER_LINE_PATTERNS.some((re) => re.test(trimmed));
}

export function hasTruncatedPlaceholders(code: string): boolean {
  if (!code) return false;
  const lines = code.replace(/\r\n/g, '\n').split('\n');
  let insideFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      insideFence = !insideFence;
      continue;
    }
    if (isPlaceholderElisionLine(line)) return true;
  }
  return false;
}

function findLastMatchedAnchorEnd(
  origLines: string[],
  segLines: string[],
  minOrigIdx: number
): number {
  const nonEmptySeg = segLines
    .map((text, idx) => ({ text, idx }))
    .filter((x) => x.text.trim().length > 0);
  if (nonEmptySeg.length === 0) return -1;

  const minEnd = Math.max(1, nonEmptySeg.length - 4);
  for (let windowSize = Math.min(3, nonEmptySeg.length); windowSize >= 1; windowSize--) {
    for (let end = nonEmptySeg.length; end >= Math.max(windowSize, minEnd); end--) {
      const slice = nonEmptySeg.slice(end - windowSize, end).map((x) => x.text.trim());
      if (windowSize === 1 && slice[0].length < 3) continue;
      for (let i = minOrigIdx; i <= origLines.length - windowSize; i++) {
        let matched = true;
        let origCursor = i;
        for (let k = 0; k < slice.length; k++) {
          while (origCursor < origLines.length && origLines[origCursor].trim() === '') {
            origCursor++;
          }
          if (origCursor >= origLines.length || origLines[origCursor].trim() !== slice[k]) {
            matched = false;
            break;
          }
          origCursor++;
        }
        if (matched) {
          return origCursor - 1;
        }
      }
    }
  }
  return -1;
}

function extractDeclarationKey(line: string): string | null {
  const t = line.trim();
  if (!t) return null;
  let m = t.match(/^(?:export\s+(?:default\s+)?)?(?:async\s+)?function\*?\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(/);
  if (m) return `fn:${m[1]}`;
  m = t.match(/^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*(?::|=)/);
  if (m) return `var:${m[1]}`;
  m = t.match(/^(?:export\s+(?:default\s+)?)?(?:class|interface|type|enum)\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/);
  if (m) return `type:${m[1]}`;
  m = t.match(/^(?:async\s+)?def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(/);
  if (m) return `pydef:${m[1]}`;
  return null;
}

function findFirstMatchedAnchorStart(
  origLines: string[],
  segLines: string[],
  minOrigIdx: number
): number {
  const nonEmptySeg = segLines
    .map((text, idx) => ({ text, idx }))
    .filter((x) => x.text.trim().length > 0);
  if (nonEmptySeg.length === 0) return -1;

  const maxStart = Math.min(4, Math.max(0, nonEmptySeg.length - 1));
  for (let windowSize = Math.min(3, nonEmptySeg.length); windowSize >= 1; windowSize--) {
    for (let start = 0; start <= Math.min(maxStart, nonEmptySeg.length - windowSize); start++) {
      const slice = nonEmptySeg.slice(start, start + windowSize).map((x) => x.text.trim());
      if (windowSize === 1 && slice[0].length < 3) continue;
      for (let i = minOrigIdx; i <= origLines.length - windowSize; i++) {
        if (origLines[i].trim() !== slice[0]) continue;
        let matched = true;
        let origCursor = i + 1;
        for (let k = 1; k < slice.length; k++) {
          while (origCursor < origLines.length && origLines[origCursor].trim() === '') {
            origCursor++;
          }
          if (origCursor >= origLines.length || origLines[origCursor].trim() !== slice[k]) {
            matched = false;
            break;
          }
          origCursor++;
        }
        if (matched) {
          return i;
        }
      }
    }
  }

  // Fallback: match edited declaration by its top-level symbol signature (e.g. `export function foo(...)`)
  for (let start = 0; start <= maxStart; start++) {
    const declKey = extractDeclarationKey(nonEmptySeg[start].text);
    if (!declKey) continue;
    for (let i = minOrigIdx; i < origLines.length; i++) {
      if (extractDeclarationKey(origLines[i]) === declKey) {
        return i;
      }
    }
  }

  return -1;
}

export function mergeCodeWithPlaceholders(
  originalContent: string,
  draftWithPlaceholders: string
): { mergedContent: string; replacedSegments: number; unresolvedPlaceholders: number } {
  if (!originalContent || !draftWithPlaceholders) {
    return { mergedContent: draftWithPlaceholders, replacedSegments: 0, unresolvedPlaceholders: 0 };
  }

  const lineEnding = originalContent.includes('\r\n') ? '\r\n' : '\n';
  const origLines = originalContent.replace(/\r\n/g, '\n').split('\n');
  const draftLines = draftWithPlaceholders.replace(/\r\n/g, '\n').split('\n');

  const segments: string[][] = [[]];
  for (const line of draftLines) {
    if (isPlaceholderElisionLine(line)) {
      segments.push([]);
    } else {
      segments[segments.length - 1].push(line);
    }
  }

  const placeholderCount = segments.length - 1;
  if (placeholderCount <= 0) {
    return { mergedContent: draftWithPlaceholders, replacedSegments: 0, unresolvedPlaceholders: 0 };
  }

  const outLines: string[] = [];
  let origCursor = 0;
  let replacedSegments = 0;
  let unresolvedPlaceholders = 0;

  for (let sIdx = 0; sIdx < segments.length; sIdx++) {
    const seg = segments[sIdx];
    const hasNextPlaceholder = sIdx < segments.length - 1;

    if (seg.length > 0) {
      outLines.push(...seg);
    }

    if (!hasNextPlaceholder) break;

    const nextSeg = segments[sIdx + 1];
    const hasBeforeContent = seg.some((l) => l.trim().length > 0);
    const hasAfterContent = nextSeg.some((l) => l.trim().length > 0);

    let gapStart = origCursor;
    if (hasBeforeContent) {
      const matchedEnd = findLastMatchedAnchorEnd(origLines, seg, origCursor);
      if (matchedEnd !== -1) {
        gapStart = matchedEnd + 1;
      } else if (sIdx > 0) {
        unresolvedPlaceholders++;
        continue;
      }
    }

    let gapEnd = origLines.length;
    if (hasAfterContent) {
      const matchedNextStart = findFirstMatchedAnchorStart(origLines, nextSeg, gapStart);
      if (matchedNextStart !== -1) {
        gapEnd = matchedNextStart;
      } else {
        unresolvedPlaceholders++;
        continue;
      }
    }

    if (gapEnd > gapStart) {
      outLines.push(...origLines.slice(gapStart, gapEnd));
      origCursor = gapEnd;
      replacedSegments++;
    } else if (gapEnd === gapStart) {
      origCursor = gapEnd;
      replacedSegments++;
    } else {
      unresolvedPlaceholders++;
    }
  }

  if (replacedSegments === 0) {
    return {
      mergedContent: draftWithPlaceholders,
      replacedSegments: 0,
      unresolvedPlaceholders: placeholderCount,
    };
  }

  const joined = outLines.join('\n');
  return {
    mergedContent: lineEnding === '\r\n' ? joined.replace(/\n/g, '\r\n') : joined,
    replacedSegments,
    unresolvedPlaceholders,
  };
}

function parseUnifiedHunkBlock(lines: string[], startIdx: number): { hunk: PatchHunk | null; nextIdx: number } {
  const headerMatch = lines[startIdx].match(/^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@/);
  if (!headerMatch) return { hunk: null, nextIdx: startIdx + 1 };

  const oldStart = Math.max(0, parseInt(headerMatch[1], 10) || 0);
  const searchLines: string[] = [];
  const replaceLines: string[] = [];
  let hasMinus = false;
  let hasPlus = false;
  let idx = startIdx + 1;

  while (idx < lines.length) {
    const line = lines[idx];
    if (
      /^@@\s+-\d+(?:,\d+)?\s+\+\d+(?:,\d+)?\s+@@/.test(line) ||
      /^diff --git\s+/.test(line) ||
      (/^---\s+/.test(line) && idx + 1 < lines.length && /^\+\+\+\s+/.test(lines[idx + 1]))
    ) {
      break;
    }
    if (line.startsWith('\\ No newline at end of file')) {
      idx++;
      continue;
    }
    if (line.startsWith('-')) {
      hasMinus = true;
      searchLines.push(line.slice(1));
    } else if (line.startsWith('+')) {
      hasPlus = true;
      replaceLines.push(line.slice(1));
    } else if (line.startsWith(' ')) {
      const ctx = line.slice(1);
      searchLines.push(ctx);
      replaceLines.push(ctx);
    } else if (line === '') {
      searchLines.push('');
      replaceLines.push('');
    } else {
      break;
    }
    idx++;
  }

  if (!hasMinus && !hasPlus) {
    return { hunk: null, nextIdx: idx };
  }

  if (searchLines.length === 0) {
    return {
      hunk:
        oldStart <= 1
          ? { kind: 'prepend', replace: replaceLines.join('\n') }
          : { kind: 'at_line', line: Math.max(0, oldStart - 1), replace: replaceLines.join('\n') },
      nextIdx: idx,
    };
  }

  return {
    hunk: {
      kind: 'replace',
      search: searchLines.join('\n'),
      replace: replaceLines.join('\n'),
      line: oldStart > 0 ? oldStart : undefined,
    },
    nextIdx: idx,
  };
}

export function parseUnifiedDiffSections(
  rawBody: string
): Array<{ path: string; isNewFile: boolean; hunks: PatchHunk[] }> {
  const normalized = rawBody.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const sections: Array<{ path: string; isNewFile: boolean; hunks: PatchHunk[] }> = [];

  let currentPath = '';
  let currentIsNewFile = false;
  let currentHunks: PatchHunk[] = [];

  const flushSection = () => {
    if (currentHunks.length > 0) {
      sections.push({
        path: currentPath,
        isNewFile: currentIsNewFile,
        hunks: currentHunks,
      });
    }
    currentHunks = [];
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^diff --git\s+a\/(\S+)\s+b\/(\S+)/.test(line)) {
      flushSection();
      const gm = line.match(/^diff --git\s+a\/(\S+)\s+b\/(\S+)/);
      currentPath = cleanPatchPath(gm?.[2] || gm?.[1] || '');
      currentIsNewFile = false;
      i++;
      continue;
    }
    if (/^---\s+/.test(line) && i + 1 < lines.length && /^\+\+\+\s+/.test(lines[i + 1])) {
      flushSection();
      const oldRaw = line.replace(/^---\s+/, '').trim();
      const newRaw = lines[i + 1].replace(/^\+\+\+\s+/, '').trim();
      currentIsNewFile = oldRaw === '/dev/null';
      const chosen = newRaw !== '/dev/null' ? newRaw : oldRaw;
      currentPath = cleanPatchPath(chosen.replace(/\t.*$/, ''));
      i += 2;
      continue;
    }
    if (/^@@\s+-\d+(?:,\d+)?\s+\+\d+(?:,\d+)?\s+@@/.test(line)) {
      const { hunk, nextIdx } = parseUnifiedHunkBlock(lines, i);
      if (hunk) currentHunks.push(hunk);
      i = nextIdx;
      continue;
    }
    i++;
  }

  flushSection();
  return sections;
}

export function parsePatchHunks(rawBody: string): PatchHunk[] {
  const normalized = rawBody.replace(/\r\n/g, '\n');
  const orderedMatches: Array<{ index: number; hunk: PatchHunk }> = [];

  // 1) Standard SEARCH / REPLACE blocks (mask matched regions so directives aren't double-parsed inside payloads)
  const srRegex = /<<<<<<<\s*SEARCH\s*\n([\s\S]*?)\n=======\s*\n([\s\S]*?)\n>>>>>>>\s*REPLACE/gi;
  let m: RegExpExecArray | null;
  let maskedForOthers = normalized;
  const spansToBlank: Array<{ start: number; end: number }> = [];

  while ((m = srRegex.exec(normalized)) !== null) {
    orderedMatches.push({
      index: m.index,
      hunk: {
        kind: 'replace',
        search: m[1],
        replace: m[2],
      },
    });
    spansToBlank.push({ start: m.index, end: m.index + m[0].length });
  }

  if (spansToBlank.length > 0) {
    let rebuilt = '';
    let cursor = 0;
    for (const sp of spansToBlank) {
      rebuilt += normalized.slice(cursor, sp.start);
      rebuilt += '\n'.repeat((normalized.slice(sp.start, sp.end).match(/\n/g) || []).length);
      cursor = sp.end;
    }
    rebuilt += normalized.slice(cursor);
    maskedForOthers = rebuilt;
  }

  // 2) Standard Unified Diff hunks (@@ -old,len +new,len @@)
  if (UNIFIED_HUNK_HEADER_RE.test(maskedForOthers)) {
    const sections = parseUnifiedDiffSections(maskedForOthers);
    let syntheticIdx = 0;
    for (const sec of sections) {
      for (const h of sec.hunks) {
        const firstHeaderIdx = maskedForOthers.indexOf('@@', syntheticIdx);
        orderedMatches.push({
          index: firstHeaderIdx !== -1 ? firstHeaderIdx : syntheticIdx,
          hunk: h,
        });
        syntheticIdx = (firstHeaderIdx !== -1 ? firstHeaderIdx : syntheticIdx) + 2;
      }
    }
  }

  // 3) Directive-based surgical edits: INSERT_AFTER / INSERT_BEFORE / APPEND / PREPEND / AT_LINE
  const directiveRegex =
    /(?:^|\n)(INSERT_AFTER|INSERT_BEFORE|APPEND|PREPEND|AT_LINE)\s*:\s*([^\n]*)\n([\s\S]*?)(?=\n(?:INSERT_AFTER|INSERT_BEFORE|APPEND|PREPEND|AT_LINE)\s*:|$)/gi;
  let dm: RegExpExecArray | null;
  while ((dm = directiveRegex.exec(maskedForOthers)) !== null) {
    const tag = dm[1].toUpperCase();
    const arg = dm[2].trim();
    let payload = dm[3];
    const fenced = payload.match(/^\s*<<<(?:CONTENT)?\s*\n([\s\S]*?)\n(?:CONTENT)?>>>\s*$/);
    if (fenced) payload = fenced[1];

    if (tag === 'INSERT_AFTER') {
      orderedMatches.push({ index: dm.index, hunk: { kind: 'insert_after', search: arg, replace: payload } });
    } else if (tag === 'INSERT_BEFORE') {
      orderedMatches.push({ index: dm.index, hunk: { kind: 'insert_before', search: arg, replace: payload } });
    } else if (tag === 'APPEND') {
      orderedMatches.push({
        index: dm.index,
        hunk: { kind: 'append', replace: arg ? `${arg}\n${payload}` : payload },
      });
    } else if (tag === 'PREPEND') {
      orderedMatches.push({
        index: dm.index,
        hunk: { kind: 'prepend', replace: arg ? `${arg}\n${payload}` : payload },
      });
    } else if (tag === 'AT_LINE') {
      const lineNum = Math.max(1, parseInt(arg, 10) || 1);
      orderedMatches.push({ index: dm.index, hunk: { kind: 'at_line', line: lineNum, replace: payload } });
    }
  }

  orderedMatches.sort((a, b) => a.index - b.index);
  return orderedMatches.map((entry) => entry.hunk);
}

function normalizeCollapsedLine(line: string): string {
  return line.trim().replace(/\s+/g, ' ');
}

function getLeadingWhitespace(line: string): string {
  const m = line.match(/^([ \t]*)/);
  return m ? m[1] : '';
}

function adjustReplacementIndent(
  matchedOrigLines: string[],
  searchLines: string[],
  replaceLines: string[]
): string[] {
  const firstOrig = matchedOrigLines.find((l) => l.trim().length > 0);
  const firstSearch = searchLines.find((l) => l.trim().length > 0);
  if (!firstOrig || !firstSearch) return replaceLines;

  const origIndent = getLeadingWhitespace(firstOrig);
  const searchIndent = getLeadingWhitespace(firstSearch);
  if (origIndent.length <= searchIndent.length || !origIndent.startsWith(searchIndent)) {
    return replaceLines;
  }
  const extraIndent = origIndent.slice(searchIndent.length);
  const firstReplace = replaceLines.find((l) => l.trim().length > 0);
  if (firstReplace && getLeadingWhitespace(firstReplace).startsWith(origIndent)) {
    return replaceLines;
  }
  return replaceLines.map((l) => (l.trim().length === 0 ? l : `${extraIndent}${l}`));
}

function findFuzzyLineRange(
  lines: string[],
  searchLines: string[]
): { startIdx: number; endIdx: number } | null {
  if (searchLines.length === 0) return null;

  // 1) Trimmed line-by-line match
  const trimmedSearch = searchLines.map((l) => l.trim());
  for (let i = 0; i <= lines.length - searchLines.length; i++) {
    let ok = true;
    for (let j = 0; j < searchLines.length; j++) {
      if (lines[i + j].trim() !== trimmedSearch[j]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      return { startIdx: i, endIdx: i + searchLines.length };
    }
  }

  // 2) Edge-blank-trimmed + collapsed internal whitespace fallback
  const compactSearch = [...searchLines];
  while (compactSearch.length > 0 && compactSearch[0].trim() === '') compactSearch.shift();
  while (compactSearch.length > 0 && compactSearch[compactSearch.length - 1].trim() === '') compactSearch.pop();
  if (compactSearch.length === 0) return null;

  const normalizedSearch = compactSearch.map(normalizeCollapsedLine);
  for (let i = 0; i <= lines.length - normalizedSearch.length; i++) {
    if (normalizeCollapsedLine(lines[i]) !== normalizedSearch[0]) continue;
    let ok = true;
    for (let j = 1; j < normalizedSearch.length; j++) {
      if (normalizeCollapsedLine(lines[i + j]) !== normalizedSearch[j]) {
        ok = false;
        break;
      }
    }
    if (ok) {
      return { startIdx: i, endIdx: i + normalizedSearch.length };
    }
  }

  return null;
}

export function applySurgicalPatch(
  originalContent: string,
  patchBodyOrHunks: string | PatchHunk[]
): { nextContent: string; appliedHunks: number; failedHunks: number } {
  const hunks = typeof patchBodyOrHunks === 'string' ? parsePatchHunks(patchBodyOrHunks) : patchBodyOrHunks;
  if (hunks.length === 0) {
    return { nextContent: originalContent, appliedHunks: 0, failedHunks: 0 };
  }

  const lineEnding = originalContent.includes('\r\n') ? '\r\n' : '\n';
  let text = originalContent.replace(/\r\n/g, '\n');
  let applied = 0;
  let failed = 0;

  for (const hunk of hunks) {
    if (hunk.kind === 'replace') {
      const search = (hunk.search ?? '').replace(/\r\n/g, '\n');
      const replace = (hunk.replace ?? '').replace(/\r\n/g, '\n');
      if (!search) {
        text = replace + (text ? '\n' + text : '');
        applied++;
        continue;
      }
      const exactIdx = text.indexOf(search);
      if (exactIdx !== -1) {
        text = text.slice(0, exactIdx) + replace + text.slice(exactIdx + search.length);
        applied++;
        continue;
      }
      // Trimmed / whitespace-tolerant line-by-line fallback
      const lines = text.split('\n');
      const sLines = search.split('\n');
      const range = findFuzzyLineRange(lines, sLines);
      if (range) {
        const matchedSlice = lines.slice(range.startIdx, range.endIdx);
        const rawRLines = replace !== '' ? replace.split('\n') : [];
        const rLines = adjustReplacementIndent(matchedSlice, sLines, rawRLines);
        lines.splice(range.startIdx, range.endIdx - range.startIdx, ...rLines);
        text = lines.join('\n');
        applied++;
      } else {
        failed++;
      }
    } else if (hunk.kind === 'insert_after') {
      const anchor = (hunk.search ?? '').replace(/\r\n/g, '\n');
      const insert = (hunk.replace ?? '').replace(/\r\n/g, '\n');
      const idx = anchor ? text.indexOf(anchor) : -1;
      if (idx !== -1) {
        const endPos = idx + anchor.length;
        text = text.slice(0, endPos) + '\n' + insert + text.slice(endPos);
        applied++;
      } else {
        const lines = text.split('\n');
        const range = findFuzzyLineRange(lines, anchor.split('\n'));
        if (range) {
          lines.splice(range.endIdx, 0, ...insert.split('\n'));
          text = lines.join('\n');
          applied++;
        } else {
          failed++;
        }
      }
    } else if (hunk.kind === 'insert_before') {
      const anchor = (hunk.search ?? '').replace(/\r\n/g, '\n');
      const insert = (hunk.replace ?? '').replace(/\r\n/g, '\n');
      const idx = anchor ? text.indexOf(anchor) : -1;
      if (idx !== -1) {
        text = text.slice(0, idx) + insert + '\n' + text.slice(idx);
        applied++;
      } else {
        const lines = text.split('\n');
        const range = findFuzzyLineRange(lines, anchor.split('\n'));
        if (range) {
          lines.splice(range.startIdx, 0, ...insert.split('\n'));
          text = lines.join('\n');
          applied++;
        } else {
          failed++;
        }
      }
    } else if (hunk.kind === 'append') {
      const add = (hunk.replace ?? '').replace(/\r\n/g, '\n');
      text = text.endsWith('\n') || !text ? text + add : text + '\n' + add;
      applied++;
    } else if (hunk.kind === 'prepend') {
      const add = (hunk.replace ?? '').replace(/\r\n/g, '\n');
      text = add + (text ? '\n' + text : '');
      applied++;
    } else if (hunk.kind === 'at_line') {
      const lines = text.split('\n');
      const targetIdx = Math.max(0, Math.min(lines.length, hunk.line ?? lines.length));
      const addLines = (hunk.replace ?? '').replace(/\r\n/g, '\n').split('\n');
      lines.splice(targetIdx, 0, ...addLines);
      text = lines.join('\n');
      applied++;
    }
  }

  return {
    nextContent: lineEnding === '\r\n' ? text.replace(/\n/g, '\r\n') : text,
    appliedHunks: applied,
    failedHunks: failed,
  };
}

export function extractFilePatchesFromMarkdown(markdown: string): ParsedFilePatch[] {
  if (!markdown) return [];
  const parts = markdown.split(/(```[\s\S]*?```)/g);
  const patches: ParsedFilePatch[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part.startsWith('```') || !part.endsWith('```')) continue;

    const firstNewLine = part.indexOf('\n');
    const langLine = firstNewLine !== -1 ? part.slice(3, firstNewLine).trim() : part.slice(3, -3).trim();
    let body = firstNewLine !== -1 ? part.slice(firstNewLine + 1, -3).trim() : '';
    if (!body) continue;

    const [rawLang = 'diff', ...rest] = langLine.split(/\s+/);
    const langLower = rawLang.toLowerCase();
    const rawRest = rest.join(' ').trim();
    const attrMatch = rawRest.match(/(?:file|path|title)=["']?([^"'\s]+)["']?/i);
    const headerPath = cleanPatchPath(attrMatch ? attrMatch[1] : rawRest);

    const prevText = i > 0 ? parts[i - 1] : '';
    const prevTail = prevText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(-6)
      .join('\n');
    const patchDirectiveMatches = [
      ...prevTail.matchAll(/\b(?:PATCH_FILE|EDIT_FILE|UPDATE_FILE|MODIFY_FILE|FILENAME|FILE|PATH):[ \t]*([^\n\r]+)/gi),
    ];
    let hasExplicitPatchTag = /(?:PATCH_FILE|EDIT_FILE|UPDATE_FILE|MODIFY_FILE):/i.test(prevTail);

    let inlineDirectivePath = '';
    const firstLine = body.split('\n')[0] || '';
    const inlineMatch = firstLine.match(INLINE_PATCH_HEADER_RE);
    if (inlineMatch?.[1]) {
      inlineDirectivePath = cleanPatchPath(inlineMatch[1].replace(/(?:\*\/|-->)\s*$/, ''));
      hasExplicitPatchTag = true;
      body = body.split('\n').slice(1).join('\n').trim();
    }

    const surgicalBody = isSurgicalPatchBody(body);
    if (!hasExplicitPatchTag && !surgicalBody) continue;

    // Multi-file or single-file unified diff with +++ b/path headers
    if (UNIFIED_HUNK_HEADER_RE.test(body)) {
      const diffSections = parseUnifiedDiffSections(body);
      const multiPaths = diffSections.filter((s) => Boolean(s.path));
      if (multiPaths.length > 0) {
        for (const sec of multiPaths) {
          patches.push({
            path: sec.path,
            language: langLower,
            rawBody: body,
            hunks: sec.hunks,
          });
        }
        continue;
      }
    }

    const hunks = parsePatchHunks(body);
    if (hunks.length === 0) continue;

    const directivePath =
      inlineDirectivePath ||
      (patchDirectiveMatches.length > 0
        ? cleanPatchPath(patchDirectiveMatches[patchDirectiveMatches.length - 1][1])
        : '');
    const resolvedPath = directivePath || (headerPath && /[./]/.test(headerPath) ? headerPath : '');
    if (!resolvedPath) continue;

    patches.push({
      path: resolvedPath,
      language: langLower,
      rawBody: body,
      hunks,
    });
  }

  return patches;
}

export function inspectTextPages(
  content: string,
  charsPerPage = 1800,
  maxLinesPerPage = 45
): TextPageInfo[] {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  if (lines.length === 0) {
    return [{ pageNumber: 1, startLine: 1, endLine: 1, preview: '' }];
  }

  const pageBreakRe = /^(?:\f|---\s*page(?:\s*break)?\s*---|<!--\s*page(?:\s*break|\s+\d+)\s*-->|<div[^>]*page-break[^>]*>)/i;
  const hasExplicitBreaks = lines.some((l) => pageBreakRe.test(l.trim()));

  const pages: TextPageInfo[] = [];
  let startLine = 1;
  let charAcc = 0;

  for (let i = 0; i < lines.length; i++) {
    const lineText = lines[i];
    const lineNum = i + 1;
    charAcc += lineText.length + 1;

    const explicitBreak = hasExplicitBreaks && pageBreakRe.test(lineText.trim());
    const heuristicBreak =
      !hasExplicitBreaks &&
      i < lines.length - 1 &&
      (lineNum - startLine + 1 >= maxLinesPerPage || charAcc >= charsPerPage);

    if (explicitBreak || heuristicBreak || i === lines.length - 1) {
      const endLine = explicitBreak && lineNum > startLine ? lineNum - 1 : lineNum;
      const slice = lines.slice(startLine - 1, endLine);
      const preview = slice.find((l) => l.trim())?.trim().slice(0, 80) || `Line ${startLine}`;
      pages.push({
        pageNumber: pages.length + 1,
        startLine,
        endLine,
        preview,
      });
      startLine = lineNum + 1;
      charAcc = 0;
    }
  }

  return pages.length > 0 ? pages : [{ pageNumber: 1, startLine: 1, endLine: lines.length, preview: '' }];
}

export interface TextInsertionOptions {
  targetPage?: number;
  targetLine?: number;
  position: 'start' | 'end' | 'after_line';
  text?: string;
  image?: {
    name: string;
    dataUrl: string;
  };
}

function formatImageInsertion(filename: string, img: { name: string; dataUrl: string }): string {
  const ext = (filename.split('.').pop() || '').toLowerCase();
  const safeAlt = img.name.replace(/["\]<>]/g, '').trim() || 'image';
  if (ext === 'html' || ext === 'htm') {
    return `<figure style="margin:12px 0;"><img src="${img.dataUrl}" alt="${safeAlt}" style="max-width:100%;height:auto;border-radius:6px;" /></figure>`;
  }
  if (ext === 'svg') {
    return `<image href="${img.dataUrl}" width="320" height="220" />`;
  }
  return `![${safeAlt}](${img.dataUrl})`;
}

export function insertIntoTextAtTarget(
  content: string,
  filename: string,
  options: TextInsertionOptions
): string {
  const lineEnding = content.includes('\r\n') ? '\r\n' : '\n';
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');

  const blocksToInsert: string[] = [];
  if (options.text && options.text.trim()) {
    blocksToInsert.push(options.text.replace(/\r\n/g, '\n'));
  }
  if (options.image?.dataUrl) {
    blocksToInsert.push(formatImageInsertion(filename, options.image));
  }
  if (blocksToInsert.length === 0) return content;

  const insertLines = blocksToInsert.join('\n').split('\n');

  let insertIndex = lines.length;
  if (options.position === 'after_line' && options.targetLine !== undefined) {
    insertIndex = Math.max(0, Math.min(lines.length, Math.floor(options.targetLine)));
  } else {
    const pages = inspectTextPages(content);
    const pageIdx = Math.max(0, Math.min(pages.length - 1, (options.targetPage ?? 1) - 1));
    const page = pages[pageIdx];
    insertIndex = options.position === 'start' ? Math.max(0, page.startLine - 1) : page.endLine;
  }

  lines.splice(insertIndex, 0, ...insertLines);
  const joined = lines.join('\n');
  return lineEnding === '\r\n' ? joined.replace(/\n/g, '\r\n') : joined;
}
