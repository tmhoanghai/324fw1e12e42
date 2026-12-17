// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import {
  getCompatibleChartDisplayTypes,
  normalizeTabularChartData,
  parseChartJsonSafe,
  parseChartNumericValue,
} from '../src/lib/chartData';
import { buildMedicalContextPrompt, maskMedicalPii } from '../src/lib/medicalEngine';
import { getSystemPrompt } from '../src/lib/neuralBridge';
import { UniversalChartRenderer } from '../src/components/UniversalChartRenderer';
import { AIMode, Language } from '../src/types';

const ROOT = path.resolve(__dirname, '..');

function countFilesRecursive(dir: string): number {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countFilesRecursive(full);
    else if (entry.isFile()) count += 1;
  }
  return count;
}

describe('Chart Rendering Fix & Sparing Text Emoticon Regression Suite (30 tests)', () => {
  const originalOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
  const originalOffsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
  const originalClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  const originalClientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientHeight');

  beforeEach(() => {
    class MockResizeObserver {
      cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
      }
      observe(target: Element) {
        this.cb(
          [
            {
              target,
              contentRect: { width: 640, height: 280, top: 0, left: 0, bottom: 280, right: 640, x: 0, y: 0, toJSON: () => ({}) },
            } as ResizeObserverEntry,
          ],
          this as unknown as ResizeObserver
        );
      }
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', MockResizeObserver);

    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get() {
        return 640;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList?.contains('recharts-legend-wrapper') ? 24 : 280;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get() {
        return 640;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      get(this: HTMLElement) {
        return this.classList?.contains('recharts-legend-wrapper') ? 24 : 280;
      },
    });
    HTMLElement.prototype.getBoundingClientRect = function getBoundingClientRect(this: HTMLElement) {
      const h = this.classList?.contains('recharts-legend-wrapper') ? 24 : 280;
      return { width: 640, height: h, top: 0, left: 0, bottom: h, right: 640, x: 0, y: 0, toJSON: () => ({}) } as DOMRect;
    };
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    if (originalOffsetWidth) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', originalOffsetWidth);
    if (originalOffsetHeight) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', originalOffsetHeight);
    if (originalClientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', originalClientWidth);
    if (originalClientHeight) Object.defineProperty(HTMLElement.prototype, 'clientHeight', originalClientHeight);
  });

  it('01: parseChartNumericValue parses finite integers and decimals cleanly', () => {
    expect(parseChartNumericValue(2000)).toBe(2000);
    expect(parseChartNumericValue(-12.5)).toBe(-12.5);
    expect(parseChartNumericValue('1500.25')).toBe(1500.25);
  });

  it('02: parseChartNumericValue strips thousand separators cleanly', () => {
    expect(parseChartNumericValue('2,000')).toBe(2000);
    expect(parseChartNumericValue('1,250,000')).toBe(1250000);
  });

  it('03: parseChartNumericValue parses clinical unit-suffixed numeric strings (mg, mg/ngày, %)', () => {
    expect(parseChartNumericValue('2000 mg')).toBe(2000);
    expect(parseChartNumericValue('1,000 mg/ngày')).toBe(1000);
    expect(parseChartNumericValue('42.5%')).toBe(42.5);
  });

  it('04: parseChartNumericValue rejects non-numeric labels, dates, and compound drug names', () => {
    expect(parseChartNumericValue('Metformin 500mg')).toBeNull();
    expect(parseChartNumericValue('2026-11-27')).toBeNull();
    expect(parseChartNumericValue('')).toBeNull();
    expect(parseChartNumericValue(NaN)).toBeNull();
  });

  it('05: normalizeTabularChartData converts Chart.js { labels, datasets } into Recharts rows & series', () => {
    const res = normalizeTabularChartData({
      type: 'bar',
      title: 'So sánh Liều Dùng (mg/ngày)',
      labels: ['Metformin', 'Losartan'],
      datasets: [
        { label: 'Liều hiện tại', data: [2000, 100] },
        { label: 'Liều hiệu chỉnh', data: [1000, 50] },
      ],
    });
    expect(res.xKey).toBe('name');
    expect(res.series).toEqual(['Liều hiện tại', 'Liều hiệu chỉnh']);
    expect(res.rows).toEqual([
      { name: 'Metformin', 'Liều hiện tại': 2000, 'Liều hiệu chỉnh': 1000 },
      { name: 'Losartan', 'Liều hiện tại': 100, 'Liều hiệu chỉnh': 50 },
    ]);
  });

  it('06: normalizeTabularChartData converts Highcharts/Apex { categories, series: [{ name, data }] }', () => {
    const res = normalizeTabularChartData({
      type: 'grouped_bar',
      categories: ['Metformin', 'Glimepiride'],
      series: [
        { name: 'Liều kê đơn', data: [2000, 4] },
        { name: 'Trần an toàn', data: [1000, 2] },
      ],
    });
    expect(res.series).toEqual(['Liều kê đơn', 'Trần an toàn']);
    expect(res.rows[0]).toEqual({ name: 'Metformin', 'Liều kê đơn': 2000, 'Trần an toàn': 1000 });
    expect(res.rows[1]).toEqual({ name: 'Glimepiride', 'Liều kê đơn': 4, 'Trần an toàn': 2 });
  });

  it('07: normalizeTabularChartData converts Highcharts object data cells { y } and { value }', () => {
    const res = normalizeTabularChartData({
      type: 'bar',
      categories: ['A', 'B'],
      series: [{ name: 'Score', data: [{ y: 45 }, { value: 90 }] }],
    });
    expect(res.rows).toEqual([
      { name: 'A', Score: 45 },
      { name: 'B', Score: 90 },
    ]);
  });

  it('08: normalizeTabularChartData converts { labels, values } flat numeric payloads', () => {
    const res = normalizeTabularChartData({
      type: 'bar',
      labels: ['Q1', 'Q2', 'Q3'],
      values: [120, 180, 240],
    });
    expect(res.xKey).toBe('name');
    expect(res.series).toEqual(['value']);
    expect(res.rows[2]).toEqual({ name: 'Q3', value: 240 });
  });

  it('09: normalizeTabularChartData converts { labels, data: number[] } primitive array payloads', () => {
    const res = normalizeTabularChartData({
      type: 'pie',
      labels: ['Thận', 'Gan', 'Tim mạch'],
      data: [55, 25, 20],
    });
    expect(res.series).toEqual(['value']);
    expect(res.rows).toHaveLength(3);
    expect(res.rows[0]).toEqual({ name: 'Thận', value: 55 });
  });

  it('10: normalizeTabularChartData converts tuple rows [["Metformin", 2000, 1000]] cleanly', () => {
    const res = normalizeTabularChartData({
      type: 'grouped_bar',
      series: ['Hiện tại', 'Hiệu chỉnh'],
      data: [
        ['Metformin', 2000, 1000],
        ['Ibuprofen', 1200, 0],
      ],
    });
    expect(res.series).toEqual(['Hiện tại', 'Hiệu chỉnh']);
    expect(res.rows[0]).toEqual({ name: 'Metformin', 'Hiện tại': 2000, 'Hiệu chỉnh': 1000 });
  });

  it('11: normalizeTabularChartData auto-detects medical/Vietnamese category keys (thuoc, drug, medication)', () => {
    const res = normalizeTabularChartData({
      type: 'bar',
      data: [
        { thuoc: 'Metformin', 'Liều hiện tại': 2000, 'Liều hiệu chỉnh': 1000 },
        { thuoc: 'Allopurinol', 'Liều hiện tại': 300, 'Liều hiệu chỉnh': 100 },
      ],
    });
    expect(res.xKey).toBe('thuoc');
    expect(res.series).toEqual(['Liều hiện tại', 'Liều hiệu chỉnh']);
  });

  it('12: normalizeTabularChartData coerces unit-suffixed string values inside object rows to numbers', () => {
    const res = normalizeTabularChartData({
      type: 'bar',
      data: [
        { drug: 'Metformin', currentDose: '2,000 mg', safeDose: '1000 mg' },
      ],
    });
    expect(res.xKey).toBe('drug');
    expect(res.series).toEqual(['currentDose', 'safeDose']);
    expect(res.rows[0].currentDose).toBe(2000);
    expect(res.rows[0].safeDose).toBe(1000);
  });

  it('13: normalizeTabularChartData handles object-descriptor series [{ dataKey, label }] with display labels', () => {
    const res = normalizeTabularChartData({
      type: 'grouped_bar',
      series: [
        { dataKey: 'curr', label: 'Liều hiện tại' },
        { dataKey: 'adj', label: 'Liều hiệu chỉnh' },
      ],
      data: [{ name: 'Metformin', curr: 2000, adj: 1000 }],
    });
    expect(res.series).toEqual(['curr', 'adj']);
    expect(res.seriesLabels).toEqual({ curr: 'Liều hiện tại', adj: 'Liều hiệu chỉnh' });
  });

  it('14: normalizeTabularChartData ignores descriptive yAxis that does not exist as a row field', () => {
    const res = normalizeTabularChartData({
      type: 'bar',
      yAxis: 'mg/ngày',
      data: [
        { drug: 'Metformin', prescribed: 2000, safeMax: 1000 },
      ],
    });
    expect(res.series).toEqual(['prescribed', 'safeMax']);
  });

  it('15: normalizeTabularChartData preserves OHLC close series when candlestick rows have no value key', () => {
    const res = normalizeTabularChartData({
      type: 'candlestick',
      data: [{ date: '2026-11-27', open: 100, high: 108, low: 98, close: 105 }],
    });
    expect(res.xKey).toBe('date');
    expect(res.series).toEqual(['close']);
  });

  it('16: normalizeTabularChartData falls back safely to empty rows on null/empty payloads', () => {
    expect(normalizeTabularChartData(null).rows).toEqual([]);
    expect(normalizeTabularChartData({ type: 'bar', data: [] }).rows).toEqual([]);
  });

  it('17: getCompatibleChartDisplayTypes enables combo mode for multi-series Chart.js datasets', () => {
    const types = getCompatibleChartDisplayTypes('bar', {
      type: 'bar',
      labels: ['A', 'B'],
      datasets: [
        { label: 'S1', data: [10, 20] },
        { label: 'S2', data: [30, 40] },
      ],
    });
    expect(types).toContain('combo');
  });

  it('18: UniversalChartRenderer renders actual SVG bars & category ticks for Chart.js { labels, datasets } bar payload', async () => {
    const cfg = JSON.stringify({
      type: 'bar',
      title: 'So sánh Liều Dùng (mg/ngày)',
      labels: ['Metformin', 'Losartan'],
      datasets: [
        { label: 'Liều hiện tại', data: [2000, 100] },
        { label: 'Liều hiệu chỉnh', data: [1000, 50] },
      ],
    });
    const { container } = render(<UniversalChartRenderer config={cfg} theme="dark" language={Language.VIETNAMESE} />);
    expect(screen.getByText('So sánh Liều Dùng (mg/ngày)')).toBeInTheDocument();
    await waitFor(
      () => {
        expect(container.querySelector('.recharts-bar, .recharts-bar-rectangles, .recharts-rectangle')).not.toBeNull();
      },
      { timeout: 1500 }
    );
    expect(container.textContent).toContain('Metformin');
    expect(container.textContent).toContain('Liều hiện tại');
  });

  it('19: UniversalChartRenderer renders actual SVG bars for Highcharts { categories, series } payload', async () => {
    const cfg = JSON.stringify({
      type: 'grouped_bar',
      title: 'So sánh Phác Đồ',
      categories: ['Metformin', 'Allopurinol'],
      series: [
        { name: 'Liều kê', data: [2000, 300] },
        { name: 'Trần eGFR 38', data: [1000, 100] },
      ],
    });
    const { container } = render(<UniversalChartRenderer config={cfg} theme="dark" language={Language.VIETNAMESE} />);
    await waitFor(
      () => {
        expect(container.querySelector('.recharts-bar, .recharts-bar-rectangles, .recharts-rectangle')).not.toBeNull();
      },
      { timeout: 1500 }
    );
    expect(container.textContent).toContain('Metformin');
    expect(container.textContent).toContain('Allopurinol');
  });

  it('20: UniversalChartRenderer renders SVG bars & X ticks when payload uses arbitrary medical keys & unit strings', async () => {
    const cfg = JSON.stringify({
      type: 'bar',
      title: 'Liều Thuốc (mg/ngày)',
      data: [
        { thuoc: 'Metformin', 'Liều hiện tại': '2000 mg', 'Liều hiệu chỉnh': '1,000 mg' },
        { thuoc: 'Losartan', 'Liều hiện tại': '100 mg', 'Liều hiệu chỉnh': '50 mg' },
      ],
    });
    const { container } = render(<UniversalChartRenderer config={cfg} theme="dark" language={Language.VIETNAMESE} />);
    await waitFor(
      () => {
        expect(container.querySelector('.recharts-bar, .recharts-bar-rectangles, .recharts-rectangle')).not.toBeNull();
      },
      { timeout: 1500 }
    );
    expect(container.textContent).toContain('Metformin');
    expect(container.textContent).toContain('Losartan');
  });

  it('21: UniversalChartRenderer renders LineChart SVG curve for { labels, values } payload', () => {
    const cfg = JSON.stringify({
      type: 'line',
      title: 'Xu hướng eGFR',
      labels: ['T1', 'T2', 'T3'],
      values: [62, 48, 38],
    });
    const { container } = render(<UniversalChartRenderer config={cfg} theme="dark" language={Language.VIETNAMESE} />);
    expect(container.querySelector('.recharts-line')).not.toBeNull();
    expect(container.textContent).toContain('T1');
  });

  it('22: UniversalChartRenderer renders PieChart SVG sectors for { labels, values } payload', () => {
    const cfg = JSON.stringify({
      type: 'pie',
      title: 'Phân bổ nguy cơ',
      labels: ['Thận', 'Tim mạch'],
      values: [70, 30],
    });
    const { container } = render(<UniversalChartRenderer config={cfg} theme="dark" language={Language.VIETNAMESE} />);
    expect(container.querySelector('.recharts-pie')).not.toBeNull();
  });

  it('23: UniversalChartRenderer renders friendly notice instead of blank grid when bar data is genuinely empty', () => {
    const cfg = JSON.stringify({ type: 'bar', title: 'Trống', data: [] });
    const { container } = render(<UniversalChartRenderer config={cfg} theme="dark" language={Language.VIETNAMESE} />);
    expect(container.querySelector('.recharts-cartesian-grid')).toBeNull();
  });

  it('24: parseChartJsonSafe cleanly parses medical grouped_bar JSON with labels & datasets', () => {
    const parsed = parseChartJsonSafe(`{
      "type": "bar",
      "title": "So sánh Liều Dùng (mg/ngày)",
      "labels": ["Metformin", "Losartan"],
      "datasets": [{ "label": "Liều hiện tại", "data": [2000, 100] }],
    }`);
    expect(parsed).not.toBeNull();
    expect(parsed!.type).toBe('bar');
    expect(normalizeTabularChartData(parsed).rows).toHaveLength(2);
  });

  it('25: buildMedicalContextPrompt includes explicit Recharts grouped_bar JSON schema for dosage comparisons', () => {
    const masked = maskMedicalPii('Bệnh nhân dùng Metformin 2000mg/ngày, eGFR 38.');
    const ctx = buildMedicalContextPrompt(masked.maskedText, masked, 'clinician');
    expect(ctx).toContain('```recharts');
    expect(ctx).toContain('"type":"grouped_bar"');
    expect(ctx).toContain('"xAxis":"name"');
  });

  it('26: neuralBridge getSystemPrompt includes explicit Recharts bar/line JSON template', () => {
    const prompt = getSystemPrompt(AIMode.DEEP, Language.VIETNAMESE, '', '', false, 2);
    expect(prompt).toContain('"type":"grouped_bar"');
    expect(prompt).toContain('"xAxis":"name"');
  });

  it('27: neuralBridge system prompt encourages sparing classic text emoticons (=)), :)), :D, :))', () => {
    const prompt = getSystemPrompt(AIMode.DEEP, Language.VIETNAMESE, '', '', false, 2);
    expect(prompt).toContain('=))');
    expect(prompt).toContain(':))');
    expect(prompt).toContain(':D');
    expect(prompt).toContain('tiết chế');
  });

  it('28: neuralBridge system prompt still strictly forbids XD, kaomoji, and Gemini sparkle emojis', () => {
    const prompt = getSystemPrompt(AIMode.DEEP, Language.VIETNAMESE, '', '', false, 2);
    expect(prompt).toContain('KHÔNG** dùng icon `XD`');
    expect(prompt).toContain('TUYỆT ĐỐI CẤM** emoji ngôi sao/lấp lánh');
  });

  it('29: api/_app.ts enforces sparing text emoticons (=)), :)), :D, :)) in both streaming & single-shot serverTimeNote', () => {
    const apiSrc = fs.readFileSync(path.resolve(ROOT, 'api/_app.ts'), 'utf8');
    const matches = apiSrc.match(/QUY TẮC EMOJI\]: Trong trò chuyện tự nhiên, có thể điểm xuyết 1–2 text emoticon đơn giản như =\)\), :\)\), :D, =D, :\)/g);
    expect(matches).not.toBeNull();
    expect(matches!.length).toBe(2);
    expect(apiSrc).toContain('dùng ÍT, không lạm dụng');
  });

  it('30: src/ directory strictly preserves exact 98-file compaction budget', () => {
    expect(countFilesRecursive(path.resolve(ROOT, 'src'))).toBe(98);
  });
});
