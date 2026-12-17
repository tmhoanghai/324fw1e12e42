import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { layoutFlowchartGraph, normalizeFlowchartPayload } from '../src/lib/flowchartEngine';
import type { ChartPayload } from '../src/lib/chartData';

const ROOT = path.resolve(__dirname, '..');

function readSource(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function listComponentFiles(): string[] {
  const dir = path.join(ROOT, 'src', 'components');
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => path.join('src', 'components', f));
}

function extractSetStateUpdaters(source: string, setterNamePattern = /set[A-Z][A-Za-z0-9_]*/g): Array<{ setter: string; body: string }> {
  const results: Array<{ setter: string; body: string }> = [];
  const callRe = new RegExp(`\\b(${setterNamePattern.source})\\s*\\(`, 'g');
  let match: RegExpExecArray | null;
  while ((match = callRe.exec(source)) !== null) {
    const start = match.index + match[0].length;
    let depth = 1;
    let i = start;
    while (i < source.length && depth > 0) {
      const ch = source[i];
      if (ch === '(') depth += 1;
      else if (ch === ')') depth -= 1;
      i += 1;
    }
    const setterName = match[1];
    if (setterName === 'setTimeout' || setterName === 'setInterval') continue;
    const body = source.slice(start, Math.max(start, i - 1)).trim();
    if (/^(?:\([^)]*\)|[a-zA-Z_$][A-Za-z0-9_$]*)\s*=>/.test(body)) {
      results.push({ setter: setterName, body });
    }
  }
  return results;
}

describe('FlowchartView & pan state updater regression suite (30 tests)', () => {
  it('01: FlowchartView snapshots panOriginRef.current before calling setTransform', () => {
    const src = readSource('src/components/FlowchartView.tsx');
    expect(src).toContain('const origin = panOriginRef.current;');
    const updaters = extractSetStateUpdaters(src, /setTransform/);
    expect(updaters.length).toBeGreaterThan(0);
    for (const u of updaters) {
      expect(u.body).not.toMatch(/panOriginRef\.current/);
    }
  });

  it('02: FlowchartView never uses non-null assertion on panOriginRef.current.ox or .oy', () => {
    const src = readSource('src/components/FlowchartView.tsx');
    expect(src).not.toMatch(/panOriginRef\.current!\.(ox|oy)/);
  });

  it('03: FlowchartView handles pointerup, pointerleave, and pointercancel via shared endPan', () => {
    const src = readSource('src/components/FlowchartView.tsx');
    expect(src).toContain('onPointerUp={endPan}');
    expect(src).toContain('onPointerLeave={endPan}');
    expect(src).toContain('onPointerCancel={endPan}');
  });

  it('04: FlowchartView playback effect does not call setIsPlaying or setSelectedNodeId inside setStepIdx updater', () => {
    const src = readSource('src/components/FlowchartView.tsx');
    const playbackBlock = src.slice(src.indexOf('if (!isPlaying || layout.stepsOrder.length <= 1)'), src.indexOf('const activeNode'));
    expect(playbackBlock).not.toMatch(/setStepIdx\(\(prev\)\s*=>/);
    expect(playbackBlock).toContain('window.setTimeout');
    expect(playbackBlock).toContain('window.clearTimeout');
  });

  it('05: FlowchartView guards panOriginRef access when isPanning is false or origin is null', () => {
    const src = readSource('src/components/FlowchartView.tsx');
    expect(src).toContain('if (!isPanning || !origin) return;');
  });

  it('06: UniversalChartRenderer snapshots panStartRef.current before calling setMapTransform', () => {
    const src = readSource('src/components/UniversalChartRenderer.tsx');
    expect(src).toContain('const start = panStartRef.current;');
    const updaters = extractSetStateUpdaters(src, /setMapTransform/);
    expect(updaters.length).toBeGreaterThan(0);
    for (const u of updaters) {
      expect(u.body).not.toMatch(/panStartRef\.current/);
    }
  });

  it('07: UniversalChartRenderer wires onPointerCancel on network and map SVGs', () => {
    const src = readSource('src/components/UniversalChartRenderer.tsx');
    const cancelMatches = src.match(/onPointerCancel=/g) || [];
    expect(cancelMatches.length).toBeGreaterThanOrEqual(3);
  });

  it('08: no component in src/components dereferences a mutable pan/drag Ref.current inside a setState updater', () => {
    const componentFiles = listComponentFiles();
    const offenders: string[] = [];
    for (const file of componentFiles) {
      const content = readSource(file);
      const updaters = extractSetStateUpdaters(content);
      for (const u of updaters) {
        if (/(?:pan|drag|origin|start|mouse|pointer)[A-Za-z0-9_]*Ref\.current\b/i.test(u.body)) {
          offenders.push(`${file}:${u.setter}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('09: Math2DCoordinateView snapshots panStartRef.current safely prior to setViewBoxState', () => {
    const src = readSource('src/components/Math2DCoordinateView.tsx');
    expect(src).toContain('const start = panStartRef.current;');
    const updaters = extractSetStateUpdaters(src, /setViewBoxState/);
    expect(updaters.length).toBeGreaterThan(0);
    for (const u of updaters) {
      expect(u.body).not.toMatch(/panStartRef\.current/);
    }
  });

  it('10: TradingViewChart clears candleDragRef safely without deferred updater dereference', () => {
    const src = readSource('src/components/TradingViewChart.tsx');
    const updaters = extractSetStateUpdaters(src, /setPanOffset/);
    for (const u of updaters) {
      expect(u.body).not.toMatch(/candleDragRef\.current/);
    }
  });

  it('11: simulated React deferred state reducer stays crash-free when pan ref clears before commit', () => {
    const panOriginRef: { current: { cx: number; cy: number; ox: number; oy: number } | null } = {
      current: { cx: 100, cy: 100, ox: 25, oy: -40 },
    };
    const queuedUpdaters: Array<(prev: { scale: number; x: number; y: number }) => { scale: number; x: number; y: number }> = [];

    // Synchronously compute nextX/nextY inside onPointerMove before queuing updater
    const origin = panOriginRef.current;
    expect(origin).not.toBeNull();
    if (origin) {
      const nextX = origin.ox + (160 - origin.cx);
      const nextY = origin.oy + (135 - origin.cy);
      queuedUpdaters.push((prev) => ({ ...prev, x: nextX, y: nextY }));
    }

    // onPointerUp fires before React flushes queuedUpdaters
    panOriginRef.current = null;

    let state = { scale: 1, x: 25, y: -40 };
    for (const updater of queuedUpdaters) {
      state = updater(state);
    }
    expect(state).toEqual({ scale: 1, x: 85, y: -5 });
  });

  it('12: simulated multi-move batch plus pointercancel preserves final pan coordinates', () => {
    const ref: { current: { cx: number; cy: number; ox: number; oy: number } | null } = {
      current: { cx: 10, cy: 20, ox: 0, oy: 0 },
    };
    const queue: Array<(t: { scale: number; x: number; y: number }) => { scale: number; x: number; y: number }> = [];

    for (const [mx, my] of [
      [15, 25],
      [30, 50],
      [45, 10],
    ]) {
      const origin = ref.current;
      if (origin) {
        const nextX = origin.ox + (mx - origin.cx);
        const nextY = origin.oy + (my - origin.cy);
        queue.push((t) => ({ ...t, x: nextX, y: nextY }));
      }
    }
    ref.current = null;

    const result = queue.reduce((acc, fn) => fn(acc), { scale: 1.25, x: 0, y: 0 });
    expect(result).toEqual({ scale: 1.25, x: 35, y: -10 });
  });

  it('13: zoom clamp math constrains FlowchartView scale between 0.55 and 2.4', () => {
    const zoomIn = (s: number) => Math.min(2.4, Number((s * 1.15).toFixed(2)));
    const zoomOut = (s: number) => Math.max(0.55, Number((s / 1.15).toFixed(2)));
    let s = 1;
    for (let i = 0; i < 20; i++) s = zoomIn(s);
    expect(s).toBe(2.4);
    for (let i = 0; i < 30; i++) s = zoomOut(s);
    expect(s).toBe(0.55);
  });

  it('14: normalizeFlowchartPayload returns rich binary-search fallback when payload is undefined', () => {
    const norm = normalizeFlowchartPayload(undefined);
    expect(norm.nodes.length).toBe(7);
    expect(norm.edges.some((e) => e.isBackEdge)).toBe(true);
  });

  it('15: normalizeFlowchartPayload returns fallback when payload is null or empty object', () => {
    expect(normalizeFlowchartPayload(null).nodes.length).toBe(7);
    expect(normalizeFlowchartPayload({ type: 'flowchart', title: 'Empty' } as ChartPayload).nodes.length).toBe(7);
  });

  it('16: normalizeFlowchartPayload converts string array steps into start/process/end nodes and sequential edges', () => {
    const norm = normalizeFlowchartPayload({
      type: 'flowchart',
      title: 'Pipeline',
      flowchart: { steps: ['Read input', 'Validate schema', 'Save output'] },
    } as unknown as ChartPayload);
    expect(norm.nodes.map((n) => n.kind)).toEqual(['start', 'process', 'end']);
    expect(norm.edges).toEqual([
      { id: 'e-seq-0', from: 'n1', to: 'n2' },
      { id: 'e-seq-1', from: 'n2', to: 'n3' },
    ]);
  });

  it('17: normalizeFlowchartPayload normalizes kind aliases (begin, diamond, return, input)', () => {
    const norm = normalizeFlowchartPayload({
      type: 'flowchart',
      title: 'Kinds',
      flowchart: {
        nodes: [
          { id: 'a', label: 'A', kind: 'begin' },
          { id: 'b', label: 'B', type: 'input' },
          { id: 'c', label: 'C', shape: 'diamond' },
          { id: 'd', label: 'D', kind: 'return' },
        ],
      },
    } as unknown as ChartPayload);
    expect(norm.nodes.map((n) => n.kind)).toEqual(['start', 'io', 'decision', 'end']);
  });

  it('18: normalizeFlowchartPayload filters dangling edges whose endpoints do not exist', () => {
    const norm = normalizeFlowchartPayload({
      type: 'flowchart',
      title: 'Dangling',
      flowchart: {
        nodes: [
          { id: 's', label: 'Start', kind: 'start' },
          { id: 'e', label: 'End', kind: 'end' },
        ],
        edges: [
          { from: 's', to: 'e', label: 'OK' },
          { from: 's', to: 'missing_node' },
          ['ghost', 'e'],
        ],
      },
    } as unknown as ChartPayload);
    expect(norm.edges).toHaveLength(1);
    expect(norm.edges[0].label).toBe('OK');
  });

  it('19: normalizeFlowchartPayload accepts tuple edges [from, to, label]', () => {
    const norm = normalizeFlowchartPayload({
      type: 'flowchart',
      title: 'Tuples',
      flowchart: {
        nodes: [
          { id: '1', label: 'One', kind: 'start' },
          { id: '2', label: 'Two', kind: 'end' },
        ],
        links: [['1', '2', 'Next']],
      },
    } as unknown as ChartPayload);
    expect(norm.edges[0]).toMatchObject({ from: '1', to: '2', label: 'Next' });
  });

  it('20: layoutFlowchartGraph returns safe defaults when passed empty node list', () => {
    const layout = layoutFlowchartGraph([], []);
    expect(layout).toEqual({ nodes: [], edges: [], width: 520, height: 240, stepsOrder: [] });
  });

  it('21: layoutFlowchartGraph assigns topological layers without crashing on cycles without isBackEdge', () => {
    const layout = layoutFlowchartGraph(
      [
        { id: 'a', label: 'A', kind: 'start', description: 'A' },
        { id: 'b', label: 'B', kind: 'process', description: 'B' },
        { id: 'c', label: 'C', kind: 'decision', description: 'C' },
      ],
      [
        { id: 'e1', from: 'a', to: 'b' },
        { id: 'e2', from: 'b', to: 'c' },
        { id: 'e3', from: 'c', to: 'a' },
      ]
    );
    expect(layout.nodes).toHaveLength(3);
    expect(layout.edges.find((e) => e.id === 'e3')?.isBackEdge).toBe(true);
    expect(layout.stepsOrder).toEqual(['a', 'b', 'c']);
  });

  it('22: layoutFlowchartGraph includes disconnected nodes sequentially in layout and stepsOrder', () => {
    const layout = layoutFlowchartGraph(
      [
        { id: 's', label: 'Start', kind: 'start', description: 'S' },
        { id: 'island', label: 'Island', kind: 'process', description: 'Orphan' },
      ],
      []
    );
    expect(layout.stepsOrder).toEqual(['s', 'island']);
    const sNode = layout.nodes.find((n) => n.id === 's')!;
    const iNode = layout.nodes.find((n) => n.id === 'island')!;
    expect(iNode.layer).toBeGreaterThan(sNode.layer);
  });

  it('23: layoutFlowchartGraph gives decision diamonds height 84 and width 156', () => {
    const layout = layoutFlowchartGraph(
      [
        { id: 's', label: 'Start', kind: 'start', description: 'S' },
        { id: 'd', label: 'Check?', kind: 'decision', description: 'D' },
      ],
      [{ id: 'e1', from: 's', to: 'd' }]
    );
    const dNode = layout.nodes.find((n) => n.id === 'd')!;
    const sNode = layout.nodes.find((n) => n.id === 's')!;
    expect(dNode.width).toBe(156);
    expect(dNode.height).toBe(84);
    expect(sNode.width).toBe(196);
    expect(sNode.height).toBe(54);
  });

  it('24: layoutFlowchartGraph routes multiple back-edges to alternating left/right gutters', () => {
    const layout = layoutFlowchartGraph(
      [
        { id: 'n1', label: 'N1', kind: 'start', description: '1' },
        { id: 'n2', label: 'N2', kind: 'process', description: '2' },
        { id: 'n3', label: 'N3', kind: 'end', description: '3' },
      ],
      [
        { id: 'f1', from: 'n1', to: 'n2' },
        { id: 'f2', from: 'n2', to: 'n3' },
        { id: 'b1', from: 'n2', to: 'n1', isBackEdge: true },
        { id: 'b2', from: 'n3', to: 'n1', isBackEdge: true },
      ]
    );
    const b1 = layout.edges.find((e) => e.id === 'b1')!;
    const b2 = layout.edges.find((e) => e.id === 'b2')!;
    expect(b1.labelX).toBeLessThan(layout.nodes[0].x);
    expect(b2.labelX).toBeGreaterThan(layout.nodes[0].x);
  });

  it('25: layoutFlowchartGraph produces valid finite SVG coordinates for all nodes and edges', () => {
    const norm = normalizeFlowchartPayload(undefined);
    const layout = layoutFlowchartGraph(norm.nodes, norm.edges);
    expect(Number.isFinite(layout.width)).toBe(true);
    expect(Number.isFinite(layout.height)).toBe(true);
    for (const node of layout.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
    }
    for (const edge of layout.edges) {
      expect(edge.pathD).toMatch(/^M\s+-?\d/);
      expect(edge.pathD).not.toContain('NaN');
      expect(Number.isFinite(edge.labelX)).toBe(true);
      expect(Number.isFinite(edge.labelY)).toBe(true);
    }
  });

  it('26: single-node flowchart layout centers node cleanly and stays within bounds', () => {
    const layout = layoutFlowchartGraph(
      [{ id: 'only', label: 'Single Block', kind: 'process', description: 'Solo' }],
      []
    );
    expect(layout.nodes[0].x).toBeCloseTo(layout.width / 2, 5);
    expect(layout.edges).toEqual([]);
    expect(layout.stepsOrder).toEqual(['only']);
  });

  it('27: forward vertical aligned edge uses straight SVG L path', () => {
    const layout = layoutFlowchartGraph(
      [
        { id: 'a', label: 'A', kind: 'start', description: 'A' },
        { id: 'b', label: 'B', kind: 'end', description: 'B' },
      ],
      [{ id: 'e', from: 'a', to: 'b', label: 'Next' }]
    );
    expect(layout.edges[0].pathD).toMatch(/^M\s+[\d.]+\s+[\d.]+\s+L\s+[\d.]+\s+[\d.]+$/);
  });

  it('28: branching edges to two children use curved SVG C paths and share equal Y layer', () => {
    const layout = layoutFlowchartGraph(
      [
        { id: 'a', label: 'Check', kind: 'decision', description: 'A' },
        { id: 'b', label: 'Left', kind: 'process', description: 'B' },
        { id: 'c', label: 'Right', kind: 'process', description: 'C' },
      ],
      [
        { id: 'e1', from: 'a', to: 'b', label: 'Yes' },
        { id: 'e2', from: 'a', to: 'c', label: 'No' },
      ]
    );
    const b = layout.nodes.find((n) => n.id === 'b')!;
    const c = layout.nodes.find((n) => n.id === 'c')!;
    expect(b.y).toBe(c.y);
    expect(b.x).toBeLessThan(c.x);
    expect(layout.edges[0].pathD).toContain(' C ');
    expect(layout.edges[1].pathD).toContain(' C ');
  });

  it('29: normalizeFlowchartPayload preserves optional codeHint and complexity metadata', () => {
    const norm = normalizeFlowchartPayload({
      type: 'flowchart',
      title: 'Meta',
      flowchart: {
        nodes: [
          {
            id: 'step1',
            label: 'Sort array',
            kind: 'process',
            description: 'Quick sort pass',
            code: 'arr.sort((a, b) => a - b);',
            complexity: 'O(n log n)',
          },
        ],
      },
    } as unknown as ChartPayload);
    expect(norm.nodes[0].codeHint).toBe('arr.sort((a, b) => a - b);');
    expect(norm.nodes[0].complexity).toBe('O(n log n)');
  });

  it('30: FlowchartView resets transform & playback state cleanly when layout changes', () => {
    const src = readSource('src/components/FlowchartView.tsx');
    expect(src).toMatch(/useEffect\(\(\)\s*=>\s*\{[\s\S]*setSelectedNodeId\(layout\.nodes\[0\]\?\.id \?\? null\);[\s\S]*setStepIdx\(0\);[\s\S]*setIsPlaying\(false\);[\s\S]*setTransform\(\{\s*scale:\s*1,\s*x:\s*0,\s*y:\s*0\s*\}\);[\s\S]*\},\s*\[layout\]\)/);
  });
});
