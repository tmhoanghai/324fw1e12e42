import { describe, expect, it } from 'vitest';
import {
  computeShape2DBounds,
  computeShape2DSummary,
  createBlueprintPreset,
  parseShape2DPayload,
  sanitizeRawSvg,
} from '../src/lib/shape2dEngine';
import { normalizeChartType } from '../src/lib/chartData';
import { extractFileOperationsFromMarkdown, extractFilesFromMarkdown } from '../src/lib/fileGenerator';
import { classifyImplicitVisualIntent, getSystemPrompt } from '../src/lib/neuralBridge';
import { isDynamicImportError } from '../src/lib/lazyWithRetry';
import { AIMode, Language } from '../src/types';

describe('Technical CAD Blueprint Engine, Design Board Routing & Runtime Safety', () => {
  it('1. createBlueprintPreset radial_aircraft_cutaway builds crisp paper CAD sheet', () => {
    const spec = createBlueprintPreset('radial_aircraft_cutaway');
    expect(spec.isBlueprint).toBe(true);
    expect(spec.style).toBe('blueprint_paper');
    expect(spec.coordSystem).toBe('screen');
    expect(spec.background).toBe('#fcfbf7');
    expect(spec.viewBox).toEqual([0, 0, 1200, 740]);
    expect(spec.titleBlock?.code).toBe('PROJECT 1794');
    expect(spec.titleBlock?.stamp).toBe('DECLASSIFIED');
    expect(spec.shapes.length).toBeGreaterThanOrEqual(40);
  });

  it('2. createBlueprintPreset supports blueprint_cyan variant', () => {
    const spec = createBlueprintPreset('radial_aircraft_cutaway', {
      title: 'CUSTOM DISC CUTAWAY',
      style: 'blueprint_cyan',
    });
    expect(spec.title).toBe('CUSTOM DISC CUTAWAY');
    expect(spec.style).toBe('blueprint_cyan');
    expect(spec.background).toBe('#0b2545');
  });

  it('3. createBlueprintPreset includes radial_vents perimeter shutters and wing spar holes', () => {
    const spec = createBlueprintPreset('radial_aircraft_cutaway');
    const vents = spec.shapes.filter((s) => s.type === 'radial_vents');
    const wingHoles = spec.shapes.filter((s) => s.id.startsWith('wing-hole-'));
    expect(vents.length).toBeGreaterThanOrEqual(3);
    expect(vents[0].radialCount).toBe(44);
    expect(wingHoles.length).toBe(5);
  });

  it('4. createBlueprintPreset includes balanced callout annotations and overall diameter dimension', () => {
    const spec = createBlueprintPreset('radial_aircraft_cutaway');
    const callouts = spec.shapes.filter((s) => s.type === 'callout');
    const dims = spec.shapes.filter((s) => s.type === 'dimension');
    expect(callouts.length).toBe(15);
    expect(dims.length).toBe(1);
    expect(dims[0].label).toContain('40 FT');
  });

  it('5. parseShape2DPayload parses preset project_1794 and radial_aircraft_cutaway', () => {
    const p1 = parseShape2DPayload('```blueprint\n{"preset":"radial_aircraft_cutaway","style":"blueprint_paper"}\n```');
    const p2 = parseShape2DPayload('```cad\n{"preset":"project_1794","style":"blueprint_cyan"}\n```');
    expect(p1?.isBlueprint).toBe(true);
    expect(p1?.shapes.length).toBeGreaterThan(30);
    expect(p2?.style).toBe('blueprint_cyan');
  });

  it('6. parseShape2DPayload strips blueprint, cad, cad2d, and technical_drawing code fences', () => {
    for (const lang of ['blueprint', 'cad', 'cad2d', 'technical_drawing']) {
      const parsed = parseShape2DPayload(
        `\`\`\`${lang}\n{"title":"CAD Test","shapes":[{"type":"rect","x":0,"y":0,"width":20,"height":10}]}\n\`\`\``
      );
      expect(parsed?.title).toBe('CAD Test');
      expect(parsed?.shapes.length).toBe(1);
    }
  });

  it('7. parseShape2DPayload normalizes style aliases and titleBlock metadata', () => {
    const paper = parseShape2DPayload(
      '{"title":"Section A","style":"paper","titleBlock":{"figure":"FIG 1","code":"CAD-01","scale":"1:10","revision":"REV B","stamp":"APPROVED"},"shapes":[{"type":"circle","cx":10,"cy":10,"r":5}]}'
    );
    expect(paper?.style).toBe('blueprint_paper');
    expect(paper?.isBlueprint).toBe(true);
    expect(paper?.coordSystem).toBe('screen');
    expect(paper?.showGrid).toBe(false);
    expect(paper?.titleBlock?.code).toBe('CAD-01');

    const cyan = parseShape2DPayload('{"style":"cyan","shapes":[{"type":"circle","cx":0,"cy":0,"r":3}]}');
    expect(cyan?.style).toBe('blueprint_cyan');
    expect(cyan?.background).toBe('#08203e');
  });

  it('8. parseShape2DPayload normalizes callout leader points with object aliases', () => {
    const spec = parseShape2DPayload(
      JSON.stringify({
        style: 'blueprint_paper',
        shapes: [
          { type: 'leader', target: [120, 200], elbow: [180, 140], labelPos: [240, 140], label: 'INTAKE DUCT', marker: 'arrow' },
          { type: 'ghi_chu', tx: 50, ty: 60, lx: 100, ly: 30, text: 'SPAR' },
        ],
      })
    );
    expect(spec?.shapes[0].type).toBe('callout');
    expect(spec?.shapes[0].tx).toBe(120);
    expect(spec?.shapes[0].ex).toBe(180);
    expect(spec?.shapes[0].lx).toBe(240);
    expect(spec?.shapes[0].marker).toBe('arrow');
    expect(spec?.shapes[1].type).toBe('callout');
  });

  it('9. parseShape2DPayload normalizes dimension and kich_thuoc primitives', () => {
    const spec = parseShape2DPayload(
      JSON.stringify({
        shapes: [
          { type: 'dimension', x1: 10, y1: 20, x2: 110, y2: 20, offset: 15, label: '100 mm' },
          { type: 'kich_thuoc', from: [0, 0], to: [0, 50], label: '50 mm' },
        ],
      })
    );
    expect(spec?.shapes[0].type).toBe('dimension');
    expect(spec?.shapes[0].offset).toBe(15);
    expect(spec?.shapes[1].type).toBe('dimension');
    expect(spec?.shapes[1].y2).toBe(50);
  });

  it('10. parseShape2DPayload normalizes radial_vents and blade aliases', () => {
    const spec = parseShape2DPayload(
      JSON.stringify({
        shapes: [
          { type: 'turbine_blades', cx: 300, cy: 200, innerR: 40, outerR: 80, radialCount: 24, tiltRatio: 0.4, skipStartAngle: 0, skipEndAngle: 30 },
        ],
      })
    );
    expect(spec?.shapes[0].type).toBe('radial_vents');
    expect(spec?.shapes[0].radialCount).toBe(24);
    expect(spec?.shapes[0].skipEndAngle).toBe(30);
  });

  it('11. parseShape2DPayload normalizes hatch styles and line styles', () => {
    const spec = parseShape2DPayload(
      JSON.stringify({
        shapes: [
          { type: 'rect', x: 0, y: 0, width: 10, height: 10, hatch: true },
          { type: 'polygon', points: [[0, 0], [10, 0], [5, 10]], hatch: 'cross' },
          { type: 'line', x1: 0, y1: 5, x2: 20, y2: 5, lineStyle: 'centerline' },
          { type: 'segment', x1: 0, y1: 0, x2: 5, y2: 5, lineStyle: 'dotted' },
        ],
      })
    );
    expect(spec?.shapes[0].hatch).toBe('diag');
    expect(spec?.shapes[1].hatch).toBe('cross');
    expect(spec?.shapes[2].lineStyle).toBe('centerline');
    expect(spec?.shapes[3].lineStyle).toBe('dotted');
  });

  it('12. parseShape2DPayload supports blueprint line/shape default ink and unfilled defaults', () => {
    const spec = parseShape2DPayload(
      JSON.stringify({
        style: 'blueprint_paper',
        shapes: [{ type: 'circle', cx: 50, cy: 50, r: 25 }],
      })
    );
    expect(spec?.shapes[0].stroke).toBe('#18181b');
    expect(spec?.shapes[0].fill).toBe('none');
  });

  it('13. computeShape2DBounds expands for callouts, dimensions, and radial_vents', () => {
    const spec = parseShape2DPayload(
      JSON.stringify({
        shapes: [
          { type: 'radial_vents', cx: 100, cy: 100, outerR: 50, tiltRatio: 0.5, radialCount: 16 },
          { type: 'callout', tx: 100, ty: 100, lx: 280, ly: 20, label: 'TOP' },
          { type: 'dimension', x1: 40, y1: 180, x2: 160, y2: 180, label: '120' },
        ],
      })
    );
    const b = computeShape2DBounds(spec!);
    expect(b.minX).toBeLessThan(40);
    expect(b.maxX).toBeGreaterThan(280);
    expect(b.minY).toBeLessThan(20);
    expect(b.maxY).toBeGreaterThan(180);
  });

  it('14. computeShape2DBounds honors explicit viewBox on blueprint specs', () => {
    const spec = parseShape2DPayload(
      JSON.stringify({
        style: 'blueprint_paper',
        viewBox: [0, 0, 1200, 740],
        shapes: [{ type: 'circle', cx: 600, cy: 370, r: 100 }],
      })
    );
    const b = computeShape2DBounds(spec!);
    expect(b).toEqual({ minX: 0, minY: 0, maxX: 1200, maxY: 740, width: 1200, height: 740 });
  });

  it('15. computeShape2DSummary omits stacked area/perimeter metrics for CAD blueprints', () => {
    const blueprint = createBlueprintPreset('radial_aircraft_cutaway');
    const summary = computeShape2DSummary(blueprint);
    expect(summary.primitiveCount).toBe(blueprint.shapes.length);
    expect(summary.totalArea).toBeUndefined();
    expect(summary.totalPerimeter).toBeUndefined();
  });

  it('16. sanitizeRawSvg strips XSS payloads from technical SVG drawings', () => {
    const res = sanitizeRawSvg(
      '<svg viewBox="0 0 200 100"><script>alert(1)</script><circle cx="50" cy="50" r="20" onload="evil()"/></svg>'
    );
    expect(res).not.toBeNull();
    expect(res?.innerContent).not.toContain('<script');
    expect(res?.innerContent).not.toContain('onload');
    expect(res?.viewBox).toEqual([0, 0, 200, 100]);
  });

  it('17. normalizeChartType maps blueprint, cad, cad2d, technical_drawing to shape_2d', () => {
    expect(normalizeChartType('blueprint')).toBe('shape_2d');
    expect(normalizeChartType('cad')).toBe('shape_2d');
    expect(normalizeChartType('cad2d')).toBe('shape_2d');
    expect(normalizeChartType('technical_drawing')).toBe('shape_2d');
    expect(normalizeChartType('ban_ve_ky_thuat')).toBe('shape_2d');
  });

  it('18. extractFilesFromMarkdown ignores blueprint, cad, cad2d, technical_drawing visual blocks', () => {
    const md = [
      '```blueprint',
      '{"preset":"radial_aircraft_cutaway","style":"blueprint_paper"}',
      '```',
      '```cad',
      '{"shapes":[{"type":"circle","cx":0,"cy":0,"r":5}]}',
      '```',
    ].join('\n');
    expect(extractFilesFromMarkdown(md)).toEqual([]);
    expect(extractFileOperationsFromMarkdown(md, [])).toEqual([]);
  });

  it('19. classifyImplicitVisualIntent routes "bảng thiết kế đi như này , vẽ đẹp tí" to CAD blueprint 2D', () => {
    const intent = classifyImplicitVisualIntent('bảng thiết kế đi như này , vẽ đẹp tí');
    expect(intent.reason).toBe('explicit_or_implicit_2d_shape');
    expect(intent.preferShape2D).toBe(true);
    expect(intent.preferPhysicsSim).toBeFalsy();
  });

  it('20. classifyImplicitVisualIntent routes cutaway / Project 1794 prompts to CAD blueprint 2D', () => {
    expect(classifyImplicitVisualIntent('vẽ bản vẽ kỹ thuật cutaway Project 1794').reason).toBe(
      'explicit_or_implicit_2d_shape'
    );
    expect(classifyImplicitVisualIntent('draw a technical CAD blueprint of rotor turbine').preferShape2D).toBe(true);
  });

  it('21. classifyImplicitVisualIntent keeps electronic "bảng thiết kế mạch ESP32" on circuit_eda', () => {
    const intent = classifyImplicitVisualIntent('vẽ bảng thiết kế mạch ESP32 và code box');
    expect(intent.reason).toBe('explicit_physics_or_blackhole');
    expect(intent.preferPhysicsSim).toBe(true);
  });

  it('22. classifyImplicitVisualIntent keeps software/system design prompts on flowchart diagrams', () => {
    const intent = classifyImplicitVisualIntent('thiết kế hệ thống microservices thanh toán');
    expect(intent.preferChart).toBe(true);
    expect(intent.preferFlowchart).toBe(true);
  });

  it('23. getSystemPrompt includes blueprint/CAD guidance without physics hijacking for mechanical design boards', () => {
    const userPrompt = 'bảng thiết kế đi như này , vẽ đẹp tí';
    const visualIntent = classifyImplicitVisualIntent(userPrompt);
    const prompt = getSystemPrompt(AIMode.CHAT, Language.VIETNAMESE, '', '', false, 1, {
      userPrompt,
      visualIntent,
    });
    expect(prompt).toContain('radial_aircraft_cutaway');
    expect(prompt).toContain('radial_vents');
    expect(prompt).not.toContain('HỘP MÔ PHỎNG VẬT LÝ');
  });

  it('24. isDynamicImportError detects stale chunk fetch and Vite optimize dep errors', () => {
    expect(isDynamicImportError(new Error('Failed to fetch dynamically imported module'))).toBe(true);
    expect(isDynamicImportError(new Error('504 (Outdated Optimize Dep)'))).toBe(true);
    expect(isDynamicImportError(new Error('Loading chunk 42 failed'))).toBe(true);
  });

  it('25. isDynamicImportError detects dual-React null dispatcher hook errors (useMemo, useState, useEffect)', () => {
    expect(isDynamicImportError(new TypeError("Cannot read properties of null (reading 'useMemo')"))).toBe(true);
    expect(isDynamicImportError(new TypeError("Cannot read properties of null (reading 'useState')"))).toBe(true);
    expect(isDynamicImportError(new TypeError("Cannot read properties of null (reading 'useEffect')"))).toBe(true);
    expect(isDynamicImportError(new TypeError("Cannot read properties of null (reading 'useCallback')"))).toBe(true);
  });

  it('26. isDynamicImportError does not misclassify unrelated runtime errors', () => {
    expect(isDynamicImportError(new Error('Network timeout while calling API'))).toBe(false);
    expect(isDynamicImportError(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false);
  });

  it('27. parseShape2DPayload safely infers callout and radial_vents even when type is omitted', () => {
    const spec = parseShape2DPayload(
      JSON.stringify({
        shapes: [
          { tx: 10, ty: 20, lx: 80, ly: 5, label: 'INFERRED CALLOUT' },
          { cx: 50, cy: 50, radialCount: 12, tiltRatio: 0.5, innerR: 20, outerR: 40 },
        ],
      })
    );
    expect(spec?.shapes[0].type).toBe('callout');
    expect(spec?.shapes[1].type).toBe('radial_vents');
  });

  it('28. parseShape2DPayload ignores trailing commas and Python booleans in CAD JSON', () => {
    const spec = parseShape2DPayload(
      `\`\`\`blueprint
      {
        "title": "Plate 9",
        "isBlueprint": True,
        "shapes": [
          {"type": "rect", "x": 0, "y": 0, "width": 50, "height": 20, "hatch": "diag",},
        ],
      }
      \`\`\``
    );
    expect(spec?.isBlueprint).toBe(true);
    expect(spec?.shapes[0].hatch).toBe('diag');
  });

  it('29. parseShape2DPayload returns null cleanly for empty or malformed non-SVG payloads', () => {
    expect(parseShape2DPayload('')).toBeNull();
    expect(parseShape2DPayload('not json at all')).toBeNull();
    expect(parseShape2DPayload('{"shapes":[]}')).toBeNull();
  });

  it('30. radial_aircraft_cutaway geometry keeps all coordinates within its declared viewBox', () => {
    const spec = createBlueprintPreset('radial_aircraft_cutaway');
    const [vx, vy, vw, vh] = spec.viewBox!;
    const bounds = computeShape2DBounds(spec);
    expect(bounds.minX).toBe(vx);
    expect(bounds.minY).toBe(vy);
    expect(bounds.width).toBe(vw);
    expect(bounds.height).toBe(vh);
    for (const s of spec.shapes) {
      if (s.type === 'callout') {
        expect(s.lx!).toBeGreaterThanOrEqual(vx);
        expect(s.lx!).toBeLessThanOrEqual(vx + vw);
        expect(s.ly!).toBeGreaterThanOrEqual(vy);
        expect(s.ly!).toBeLessThanOrEqual(vy + vh);
      }
    }
  });
});
