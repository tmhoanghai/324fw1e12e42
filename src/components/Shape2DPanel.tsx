import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Grid3x3,
  Maximize2,
  Minimize2,
  RotateCcw,
  Shapes,
  Tag,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  computeRightAngleMarkerPoints,
  computeShape2DBounds,
  computeShape2DSummary,
  parseShape2DPayload,
  Shape2DBackgroundStyle,
  Shape2DHatchStyle,
  Shape2DLineStyle,
  Shape2DPrimitive,
} from '../lib/shape2dEngine';
import { acquireFullscreenLock, releaseFullscreenLock } from '../lib/appStateUtils';
import { triggerBlobDownload } from '../lib/fileGenerator';
import { getUiExtras } from '../lib/i18nExtended';
import { PIXEL_FONT_FAMILY, useIsPixelTheme } from '../lib/themeUtils';
import type { Language } from '../types';

export interface Shape2DPanelProps {
  config: string;
  theme?: 'dark' | 'light';
  isStreaming?: boolean;
  language?: Language | string;
}

function niceGridStep(span: number): number {
  const rough = Math.max(1e-6, span / 8);
  const pow = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / pow;
  if (norm < 1.5) return pow;
  if (norm < 3.5) return 2 * pow;
  if (norm < 7.5) return 5 * pow;
  return 10 * pow;
}

function formatTickValue(val: number): string {
  if (Math.abs(val) < 1e-9) return '0';
  if (Math.abs(val) >= 1000 || Math.abs(val) < 0.01) {
    return val.toExponential(1);
  }
  return Number(val.toFixed(2)).toString();
}

export const Shape2DPanel: React.FC<Shape2DPanelProps> = ({
  config,
  theme = 'dark',
  isStreaming = false,
  language,
}) => {
  const s2d = getUiExtras(language).shape2d;
  const isPixelTheme = useIsPixelTheme();
  const spec = useMemo(() => parseShape2DPayload(config), [config]);
  const isLight = theme === 'light' && !isPixelTheme;

  const stageRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 720,
    height: 400,
  });
  const [zoom, setZoom] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [showGrid, setShowGrid] = useState<boolean>(spec?.showGrid ?? true);
  const [showLabels, setShowLabels] = useState<boolean>(spec?.showLabels ?? true);
  const [sheetStyle, setSheetStyle] = useState<Shape2DBackgroundStyle>(
    spec?.style ?? (spec?.isBlueprint ? 'blueprint_paper' : 'default')
  );
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [cursorWorld, setCursorWorld] = useState<{ x: number; y: number } | null>(null);
  const [hoveredShapeId, setHoveredShapeId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const dragStateRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
  }>({ active: false, startX: 0, startY: 0, originPanX: 0, originPanY: 0 });

  useEffect(() => {
    if (!spec) return;
    setShowGrid(spec.showGrid);
    setShowLabels(spec.showLabels);
    setSheetStyle(spec.style ?? (spec.isBlueprint ? 'blueprint_paper' : 'default'));
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
  }, [spec?.title, spec?.coordSystem, spec?.style, spec?.isBlueprint, spec?.shapes.length]);

  useEffect(() => {
    if (!isFullscreen) return;
    const lockToken = acquireFullscreenLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      releaseFullscreenLock(lockToken);
    };
  }, [isFullscreen]);

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && rect.height > 40) {
        setViewport({
          width: Math.round(rect.width),
          height: Math.round(rect.height),
        });
      }
    };
    updateSize();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isFullscreen, spec]);

  const bounds = useMemo(
    () =>
      spec
        ? computeShape2DBounds(spec)
        : { minX: -5, minY: -4, maxX: 5, maxY: 4, width: 10, height: 8 },
    [spec]
  );

  const summary = useMemo(() => (spec ? computeShape2DSummary(spec) : null), [spec]);

  const baseScale = useMemo(() => {
    const padRatioW = 0.86;
    const padRatioH = 0.84;
    const sx = (viewport.width * padRatioW) / Math.max(1e-4, bounds.width);
    const sy = (viewport.height * padRatioH) / Math.max(1e-4, bounds.height);
    return Math.max(1e-4, Math.min(sx, sy));
  }, [viewport.width, viewport.height, bounds.width, bounds.height]);

  const scale = baseScale * zoom;
  const centerWorldX = (bounds.minX + bounds.maxX) / 2;
  const centerWorldY = (bounds.minY + bounds.maxY) / 2;
  const isCartesian = (spec?.coordSystem ?? 'cartesian') === 'cartesian';

  const toSvgX = useCallback(
    (wx: number) => viewport.width / 2 + panOffset.x + (wx - centerWorldX) * scale,
    [viewport.width, panOffset.x, centerWorldX, scale]
  );

  const toSvgY = useCallback(
    (wy: number) =>
      isCartesian
        ? viewport.height / 2 + panOffset.y - (wy - centerWorldY) * scale
        : viewport.height / 2 + panOffset.y + (wy - centerWorldY) * scale,
    [isCartesian, viewport.height, panOffset.y, centerWorldY, scale]
  );

  const toWorldX = useCallback(
    (sx: number) => centerWorldX + (sx - viewport.width / 2 - panOffset.x) / scale,
    [centerWorldX, viewport.width, panOffset.x, scale]
  );

  const toWorldY = useCallback(
    (sy: number) =>
      isCartesian
        ? centerWorldY - (sy - viewport.height / 2 - panOffset.y) / scale
        : centerWorldY + (sy - viewport.height / 2 - panOffset.y) / scale,
    [isCartesian, centerWorldY, viewport.height, panOffset.y, scale]
  );

  // Non-passive wheel zoom centered on cursor
  useEffect(() => {
    const el = stageRef.current;
    if (!el || !spec) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const rect = el.getBoundingClientRect();
      const cursorSx = e.clientX - rect.left;
      const cursorSy = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;

      setZoom((prevZoom) => {
        const nextZoom = Math.min(25, Math.max(0.15, prevZoom * factor));
        const ratio = nextZoom / prevZoom;
        if (Math.abs(ratio - 1) < 1e-5) return prevZoom;

        setPanOffset((prevPan) => {
          const dx = cursorSx - (viewport.width / 2 + prevPan.x);
          const dy = cursorSy - (viewport.height / 2 + prevPan.y);
          return {
            x: prevPan.x - dx * (ratio - 1),
            y: prevPan.y - dy * (ratio - 1),
          };
        });
        return nextZoom;
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [spec, viewport.width, viewport.height]);

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
  }, []);

  const handleZoomStep = useCallback((factor: number) => {
    setZoom((z) => Math.min(25, Math.max(0.15, Number((z * factor).toFixed(4)))));
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originPanX: panOffset.x,
      originPanY: panOffset.y,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (rect) {
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      setCursorWorld({
        x: Number(toWorldX(sx).toFixed(2)),
        y: Number(toWorldY(sy).toFixed(2)),
      });
    }

    if (!dragStateRef.current.active) return;
    const dx = e.clientX - dragStateRef.current.startX;
    const dy = e.clientY - dragStateRef.current.startY;
    setPanOffset({
      x: dragStateRef.current.originPanX + dx,
      y: dragStateRef.current.originPanY + dy,
    });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current.active) {
      dragStateRef.current.active = false;
      setIsDragging(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleDownloadSvg = () => {
    if (!spec) return;
    if (spec.rawSvg) {
      const blob = new Blob([spec.rawSvg], { type: 'image/svg+xml;charset=utf-8' });
      triggerBlobDownload(blob, `${spec.title.replace(/\s+/g, '_').toLowerCase() || 'shape_2d'}.svg`);
      return;
    }
    const svgEl = svgRef.current;
    if (!svgEl) return;
    const clone = svgEl.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const serialized = `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(clone)}`;
    const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
    triggerBlobDownload(blob, `${spec.title.replace(/\s+/g, '_').toLowerCase() || 'shape_2d'}.svg`);
  };

  // Grid & axes computation
  const gridLines = useMemo(() => {
    if (!showGrid) return { xTicks: [] as number[], yTicks: [] as number[] };
    const visMinX = toWorldX(0);
    const visMaxX = toWorldX(viewport.width);
    const visY0 = toWorldY(0);
    const visY1 = toWorldY(viewport.height);
    const visMinY = Math.min(visY0, visY1);
    const visMaxY = Math.max(visY0, visY1);

    const span = Math.max(visMaxX - visMinX, visMaxY - visMinY);
    const step = niceGridStep(span);

    const xTicks: number[] = [];
    const startX = Math.ceil(visMinX / step) * step;
    for (let x = startX; x <= visMaxX && xTicks.length < 40; x += step) {
      xTicks.push(Number(x.toFixed(6)));
    }

    const yTicks: number[] = [];
    const startY = Math.ceil(visMinY / step) * step;
    for (let y = startY; y <= visMaxY && yTicks.length < 40; y += step) {
      yTicks.push(Number(y.toFixed(6)));
    }

    return { xTicks, yTicks };
  }, [showGrid, viewport.width, viewport.height, toWorldX, toWorldY]);

  const activeBlueprintStyle: Shape2DBackgroundStyle | null = spec?.isBlueprint
    ? sheetStyle
    : spec?.style && spec.style !== 'default'
    ? spec.style
    : null;

  const isBlueprintPaper = activeBlueprintStyle === 'blueprint_paper';
  const isBlueprintCyan = activeBlueprintStyle === 'blueprint_cyan';

  const gridLineColor = isPixelTheme
    ? 'rgba(74, 222, 128, 0.14)'
    : isBlueprintPaper
    ? 'rgba(30, 41, 59, 0.08)'
    : isBlueprintCyan
    ? 'rgba(125, 211, 252, 0.14)'
    : isLight
    ? 'rgba(15, 23, 42, 0.08)'
    : 'rgba(255, 255, 255, 0.07)';
  const axisLineColor = isPixelTheme
    ? '#4ade80'
    : isBlueprintPaper
    ? 'rgba(24, 24, 27, 0.42)'
    : isBlueprintCyan
    ? 'rgba(125, 211, 252, 0.45)'
    : isLight
    ? 'rgba(15, 23, 42, 0.34)'
    : 'rgba(255, 255, 255, 0.28)';
  const tickTextColor = isPixelTheme
    ? '#86efac'
    : isBlueprintPaper
    ? '#475569'
    : isBlueprintCyan
    ? '#7dd3fc'
    : isLight
    ? '#64748b'
    : '#94a3b8';
  const labelTextColor = isPixelTheme
    ? '#4ade80'
    : isBlueprintPaper
    ? '#18181b'
    : isBlueprintCyan
    ? '#e0f2fe'
    : isLight
    ? '#0f172a'
    : '#f1f5f9';
  const stageBgColor = isPixelTheme
    ? '#0f0f1b'
    : isBlueprintPaper
    ? '#fcfbf7'
    : isBlueprintCyan
    ? '#08203e'
    : activeBlueprintStyle === 'default' && spec?.isBlueprint
    ? '#0b0f17'
    : spec?.background || (isLight ? '#fcfcfd' : '#0b0f17');

  const blueprintInkColor = isBlueprintPaper
    ? '#18181b'
    : isBlueprintCyan
    ? '#e0f2fe'
    : spec?.isBlueprint
    ? '#e2e8f0'
    : labelTextColor;
  const blueprintMutedInk = isBlueprintPaper
    ? '#475569'
    : isBlueprintCyan
    ? '#7dd3fc'
    : '#94a3b8';
  const blueprintAccentColor = isBlueprintPaper
    ? '#b91c1c'
    : isBlueprintCyan
    ? '#38bdf8'
    : '#38bdf8';

  const adaptBlueprintColor = useCallback(
    (rawColor: string | undefined, fallback: string): string => {
      if (!rawColor || rawColor === 'none') return rawColor || fallback;
      if (!spec?.isBlueprint) return rawColor;
      const lower = rawColor.trim().toLowerCase();
      if (lower === '#fcfbf7' || lower === '#0b2545' || lower === '#08203e') {
        return stageBgColor;
      }
      if (lower === '#18181b' || lower === '#000000' || lower === '#e0f2fe' || lower === '#e2e8f0') {
        return blueprintInkColor;
      }
      if (lower === '#475569' || lower === '#7dd3fc' || lower === '#94a3b8') {
        return blueprintMutedInk;
      }
      return rawColor;
    },
    [spec?.isBlueprint, stageBgColor, blueprintInkColor, blueprintMutedInk]
  );

  const resolveDashArray = (s: Shape2DPrimitive): string | undefined => {
    const ls: Shape2DLineStyle | undefined = s.lineStyle ?? (s.dashed ? 'dashed' : undefined);
    if (ls === 'centerline') return '14 4 3 4';
    if (ls === 'dotted') return '2 4';
    if (ls === 'dashed' || s.dashed) return '6 4';
    return undefined;
  };

  const getHatchPatternId = (hatch: Shape2DHatchStyle | undefined, color: string): string | null => {
    if (!hatch) return null;
    const kind = hatch === true ? 'diag' : hatch;
    const safeColor = color.replace(/[^a-zA-Z0-9]/g, '');
    return `s2d-hatch-${kind}-${safeColor || 'ink'}`;
  };

  const hatchDefinitions = useMemo(() => {
    const map = new Map<string, { id: string; kind: 'diag' | 'diag_rev' | 'cross' | 'dots'; color: string }>();
    for (const s of spec?.shapes || []) {
      if (!s.hatch) continue;
      const kind = s.hatch === true ? 'diag' : s.hatch;
      const color = adaptBlueprintColor(s.stroke, blueprintInkColor);
      const id = getHatchPatternId(kind, color);
      if (id && !map.has(id)) {
        map.set(id, { id, kind, color });
      }
    }
    return Array.from(map.values());
  }, [spec?.shapes, adaptBlueprintColor, blueprintInkColor]);

  if (!spec) {
    if (isStreaming) {
      return (
        <div
          className={`my-3 rounded-xl border px-4 py-6 text-xs ${
            isLight
              ? 'border-slate-200 bg-slate-50 text-slate-600'
              : 'border-white/10 bg-zinc-900/50 text-zinc-400'
          }`}
        >
          {s2d.rendering}
        </div>
      );
    }
    return null;
  }

  const hoveredShape = hoveredShapeId
    ? spec.shapes.find((s) => s.id === hoveredShapeId) || null
    : null;

  const renderPrimitive = (s: Shape2DPrimitive) => {
    const isHovered = hoveredShapeId === s.id;
    const stroke = adaptBlueprintColor(s.stroke, spec.isBlueprint ? blueprintInkColor : '#38bdf8');
    const strokeW = (s.strokeWidth ?? (spec.isBlueprint ? 1.2 : 2)) + (isHovered ? 1 : 0);
    const dash = resolveDashArray(s);
    const rawFill = s.fill ? adaptBlueprintColor(s.fill, 'none') : 'none';
    const fill = rawFill;
    const fillOpacity = fill === 'none' ? 0 : (s.fillOpacity ?? (spec.isBlueprint ? 0.96 : 0.14));
    const opacity = s.opacity ?? 1;
    const hatchId = getHatchPatternId(s.hatch, stroke);

    const commonEvents = {
      onMouseEnter: () => setHoveredShapeId(s.id),
      onMouseLeave: () => setHoveredShapeId((prev) => (prev === s.id ? null : prev)),
    };

    const renderCenterLabel = (wx: number, wy: number) => {
      if (!showLabels || !s.label) return null;
      return (
        <text
          x={toSvgX(wx)}
          y={toSvgY(wy)}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={s.fontSize ?? 12}
          fontWeight={600}
          fill={labelTextColor}
          className="pointer-events-none select-none"
          style={{ paintOrder: 'stroke', stroke: stageBgColor, strokeWidth: 3.5, strokeLinejoin: 'round' }}
        >
          {s.label}
        </text>
      );
    };

    const drawArrowHead = (tipX: number, tipY: number, dirAngle: number, color: string, headLen = 10) => {
      const p1x = tipX - headLen * Math.cos(dirAngle - Math.PI / 7);
      const p1y = tipY - headLen * Math.sin(dirAngle - Math.PI / 7);
      const p2x = tipX - headLen * Math.cos(dirAngle + Math.PI / 7);
      const p2y = tipY - headLen * Math.sin(dirAngle + Math.PI / 7);
      return <polygon points={`${tipX},${tipY} ${p1x},${p1y} ${p2x},${p2y}`} fill={color} />;
    };

    switch (s.type) {
      case 'circle': {
        const cx = s.cx ?? s.x ?? 0;
        const cy = s.cy ?? s.y ?? 0;
        const rPx = Math.abs(s.r ?? 2) * scale;
        return (
          <g key={s.id} opacity={opacity} {...commonEvents}>
            <circle
              cx={toSvgX(cx)}
              cy={toSvgY(cy)}
              r={rPx}
              fill={fill}
              fillOpacity={fillOpacity}
              stroke={hatchId ? 'none' : stroke}
              strokeWidth={strokeW}
              strokeDasharray={dash}
            />
            {hatchId && (
              <circle
                cx={toSvgX(cx)}
                cy={toSvgY(cy)}
                r={rPx}
                fill={`url(#${hatchId})`}
                fillOpacity={0.42}
                stroke={stroke}
                strokeWidth={strokeW}
                strokeDasharray={dash}
              />
            )}
            {renderCenterLabel(cx, cy)}
          </g>
        );
      }

      case 'ellipse': {
        const cx = s.cx ?? s.x ?? 0;
        const cy = s.cy ?? s.y ?? 0;
        const rxPx = Math.abs(s.rx ?? s.r ?? 3) * scale;
        const ryPx = Math.abs(s.ry ?? s.r ?? 2) * scale;
        const sx = toSvgX(cx);
        const sy = toSvgY(cy);
        const rot = s.rotation ? `rotate(${isCartesian ? -s.rotation : s.rotation} ${sx} ${sy})` : undefined;
        return (
          <g key={s.id} opacity={opacity} {...commonEvents}>
            <ellipse
              cx={sx}
              cy={sy}
              rx={rxPx}
              ry={ryPx}
              transform={rot}
              fill={fill}
              fillOpacity={fillOpacity}
              stroke={hatchId ? 'none' : stroke}
              strokeWidth={strokeW}
              strokeDasharray={dash}
            />
            {hatchId && (
              <ellipse
                cx={sx}
                cy={sy}
                rx={rxPx}
                ry={ryPx}
                transform={rot}
                fill={`url(#${hatchId})`}
                fillOpacity={0.42}
                stroke={stroke}
                strokeWidth={strokeW}
                strokeDasharray={dash}
              />
            )}
            {renderCenterLabel(cx, cy)}
          </g>
        );
      }

      case 'rect':
      case 'square': {
        const wx = s.x ?? 0;
        const wy = s.y ?? 0;
        const w = Math.abs(s.width ?? 4);
        const h = Math.abs(s.height ?? (s.type === 'square' ? w : 3));
        const x1Px = toSvgX(wx);
        const x2Px = toSvgX(wx + w);
        const y1Px = toSvgY(wy);
        const y2Px = toSvgY(wy + h);
        const rectX = Math.min(x1Px, x2Px);
        const rectY = Math.min(y1Px, y2Px);
        const rectW = Math.abs(x2Px - x1Px);
        const rectH = Math.abs(y2Px - y1Px);
        const rxPx = (s.cornerRadius ?? 0) * scale;
        const cxSvg = rectX + rectW / 2;
        const cySvg = rectY + rectH / 2;
        const rot = s.rotation ? `rotate(${isCartesian ? -s.rotation : s.rotation} ${cxSvg} ${cySvg})` : undefined;
        return (
          <g key={s.id} opacity={opacity} {...commonEvents}>
            <rect
              x={rectX}
              y={rectY}
              width={rectW}
              height={rectH}
              rx={rxPx}
              ry={rxPx}
              transform={rot}
              fill={fill}
              fillOpacity={fillOpacity}
              stroke={hatchId ? 'none' : stroke}
              strokeWidth={strokeW}
              strokeDasharray={dash}
            />
            {hatchId && (
              <rect
                x={rectX}
                y={rectY}
                width={rectW}
                height={rectH}
                rx={rxPx}
                ry={rxPx}
                transform={rot}
                fill={`url(#${hatchId})`}
                fillOpacity={0.42}
                stroke={stroke}
                strokeWidth={strokeW}
                strokeDasharray={dash}
              />
            )}
            {renderCenterLabel(wx + w / 2, wy + h / 2)}
          </g>
        );
      }

      case 'polygon':
      case 'triangle':
      case 'polyline':
      case 'regular_polygon':
      case 'star': {
        const pts = s.points || [];
        if (pts.length < 2) return null;
        const svgPts = pts.map(([px, py]) => `${toSvgX(px).toFixed(2)},${toSvgY(py).toFixed(2)}`).join(' ');
        const centroidX = pts.reduce((acc, p) => acc + p[0], 0) / pts.length;
        const centroidY = pts.reduce((acc, p) => acc + p[1], 0) / pts.length;

        return (
          <g key={s.id} opacity={opacity} {...commonEvents}>
            {s.closed === false || s.type === 'polyline' ? (
              <polyline
                points={svgPts}
                fill="none"
                stroke={stroke}
                strokeWidth={strokeW}
                strokeDasharray={dash}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            ) : (
              <>
                <polygon
                  points={svgPts}
                  fill={fill}
                  fillOpacity={fillOpacity}
                  stroke={hatchId ? 'none' : stroke}
                  strokeWidth={strokeW}
                  strokeDasharray={dash}
                  strokeLinejoin="round"
                />
                {hatchId && (
                  <polygon
                    points={svgPts}
                    fill={`url(#${hatchId})`}
                    fillOpacity={0.42}
                    stroke={stroke}
                    strokeWidth={strokeW}
                    strokeDasharray={dash}
                    strokeLinejoin="round"
                  />
                )}
              </>
            )}
            {(s.showVertexDots || s.vertexLabels?.length) &&
              pts.map(([px, py], i) => {
                const vx = toSvgX(px);
                const vy = toSvgY(py);
                const vLabel = s.vertexLabels?.[i];
                const dx = px - centroidX;
                const dy = py - centroidY;
                const dLen = Math.hypot(dx, dy) || 1;
                const ox = (dx / dLen) * 14;
                const oy = (isCartesian ? -(dy / dLen) : dy / dLen) * 14;
                return (
                  <g key={`${s.id}-v-${i}`}>
                    <circle cx={vx} cy={vy} r={3.5} fill={stroke} />
                    {showLabels && vLabel && (
                      <text
                        x={vx + ox}
                        y={vy + oy}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={12}
                        fontWeight={600}
                        fill={labelTextColor}
                        className="pointer-events-none select-none"
                        style={{ paintOrder: 'stroke', stroke: stageBgColor, strokeWidth: 3 }}
                      >
                        {vLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            {renderCenterLabel(centroidX, centroidY)}
          </g>
        );
      }

      case 'line':
      case 'segment':
      case 'ray':
      case 'arrow':
      case 'vector': {
        const x1 = s.x1 ?? 0;
        const y1 = s.y1 ?? 0;
        const x2 = s.x2 ?? 3;
        const y2 = s.y2 ?? 2;
        const sx1 = toSvgX(x1);
        const sy1 = toSvgY(y1);
        const sx2 = toSvgX(x2);
        const sy2 = toSvgY(y2);
        const midX = (x1 + x2) / 2;
        const midY = (y1 + y2) / 2;
        const angle = Math.atan2(sy2 - sy1, sx2 - sx1);

        return (
          <g key={s.id} opacity={opacity} {...commonEvents}>
            <line
              x1={sx1}
              y1={sy1}
              x2={sx2}
              y2={sy2}
              stroke={stroke}
              strokeWidth={strokeW}
              strokeDasharray={dash}
              strokeLinecap="round"
            />
            {s.arrowEnd && drawArrowHead(sx2, sy2, angle, stroke)}
            {s.arrowStart && drawArrowHead(sx1, sy1, angle + Math.PI, stroke)}
            {showLabels && s.label && (
              <text
                x={toSvgX(midX)}
                y={toSvgY(midY) - 10}
                textAnchor="middle"
                fontSize={11.5}
                fontWeight={600}
                fill={labelTextColor}
                className="pointer-events-none select-none"
                style={{ paintOrder: 'stroke', stroke: stageBgColor, strokeWidth: 3 }}
              >
                {s.label}
              </text>
            )}
          </g>
        );
      }

      case 'callout': {
        if (!showLabels) return null;
        const tx = s.tx ?? s.x1 ?? 0;
        const ty = s.ty ?? s.y1 ?? 0;
        const lx = s.lx ?? s.x2 ?? tx + 40;
        const ly = s.ly ?? s.y2 ?? ty - 30;
        const stx = toSvgX(tx);
        const sty = toSvgY(ty);
        const slx = toSvgX(lx);
        const sly = toSvgY(ly);
        const hasExplicitElbow = s.ex !== undefined && s.ey !== undefined;
        const shoulderOffset = slx >= stx ? 14 : -14;
        const elbowX = hasExplicitElbow ? toSvgX(s.ex!) : slx - shoulderOffset;
        const elbowY = hasExplicitElbow ? toSvgY(s.ey!) : sly;
        const textAnchor =
          s.align === 'left'
            ? 'start'
            : s.align === 'right'
            ? 'end'
            : Math.abs(slx - stx) < 18
            ? 'middle'
            : slx >= stx
            ? 'start'
            : 'end';
        const labelX = textAnchor === 'start' ? slx + 5 : textAnchor === 'end' ? slx - 5 : slx;
        const leaderAngle = Math.atan2(sty - elbowY, stx - elbowX);
        const calloutText = s.label || s.text || '';

        return (
          <g key={s.id} opacity={opacity} {...commonEvents}>
            <polyline
              points={`${stx.toFixed(1)},${sty.toFixed(1)} ${elbowX.toFixed(1)},${elbowY.toFixed(1)} ${slx.toFixed(1)},${sly.toFixed(1)}`}
              fill="none"
              stroke={stroke}
              strokeWidth={Math.max(0.85, strokeW * 0.88)}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {s.marker !== 'none' &&
              (s.marker === 'arrow' ? (
                drawArrowHead(stx, sty, leaderAngle, stroke, 7.5)
              ) : (
                <circle
                  cx={stx}
                  cy={sty}
                  r={isHovered ? 3.2 : 2.3}
                  fill={stroke}
                  stroke={stageBgColor}
                  strokeWidth={0.8}
                />
              ))}
            {calloutText && (
              <text
                x={labelX}
                y={sly + (sly < sty - 28 ? -4 : sly > sty + 28 ? 8 : 3)}
                textAnchor={textAnchor}
                fontSize={Math.max(9.5, (s.fontSize ?? 10) * Math.min(1.15, Math.max(0.85, scale)))}
                fontWeight={600}
                letterSpacing={0.4}
                fill={labelTextColor}
                className="pointer-events-none select-none font-mono"
                style={{ paintOrder: 'stroke', stroke: stageBgColor, strokeWidth: 3.8, strokeLinejoin: 'round' }}
              >
                {calloutText}
              </text>
            )}
          </g>
        );
      }

      case 'dimension': {
        const x1 = s.x1 ?? 0;
        const y1 = s.y1 ?? 0;
        const x2 = s.x2 ?? 100;
        const y2 = s.y2 ?? 0;
        const off = s.offset ?? 0;
        const sx1 = toSvgX(x1);
        const sy1 = toSvgY(y1);
        const sx2 = toSvgX(x2);
        const sy2 = toSvgY(y2);
        const dx = sx2 - sx1;
        const dy = sy2 - sy1;
        const segLen = Math.hypot(dx, dy) || 1;
        const nx = -dy / segLen;
        const ny = dx / segLen;
        const offPx = off * scale;
        const dx1 = sx1 + nx * offPx;
        const dy1 = sy1 + ny * offPx;
        const dx2 = sx2 + nx * offPx;
        const dy2 = sy2 + ny * offPx;
        const midX = (dx1 + dx2) / 2;
        const midY = (dy1 + dy2) / 2;
        const angle = Math.atan2(dy2 - dy1, dx2 - dx1);

        return (
          <g key={s.id} opacity={opacity} {...commonEvents}>
            {Math.abs(offPx) > 2 && (
              <>
                <line x1={sx1} y1={sy1} x2={dx1 + nx * 4} y2={dy1 + ny * 4} stroke={stroke} strokeWidth={0.75} opacity={0.75} />
                <line x1={sx2} y1={sy2} x2={dx2 + nx * 4} y2={dy2 + ny * 4} stroke={stroke} strokeWidth={0.75} opacity={0.75} />
              </>
            )}
            <line
              x1={sx1}
              y1={sy1 - 7}
              x2={sx1}
              y2={sy1 + 7}
              stroke={stroke}
              strokeWidth={0.9}
              opacity={0.75}
            />
            <line
              x1={sx2}
              y1={sy2 - 7}
              x2={sx2}
              y2={sy2 + 7}
              stroke={stroke}
              strokeWidth={0.9}
              opacity={0.75}
            />
            <line
              x1={dx1}
              y1={dy1}
              x2={dx2}
              y2={dy2}
              stroke={stroke}
              strokeWidth={Math.max(0.85, strokeW * 0.85)}
              strokeDasharray={dash}
            />
            {drawArrowHead(dx1, dy1, angle + Math.PI, stroke, 7)}
            {drawArrowHead(dx2, dy2, angle, stroke, 7)}
            {showLabels && s.label && (
              <text
                x={midX}
                y={midY + 3.5}
                textAnchor="middle"
                fontSize={10}
                fontWeight={600}
                letterSpacing={0.5}
                fill={stroke}
                className="pointer-events-none select-none font-mono"
                style={{ paintOrder: 'stroke', stroke: stageBgColor, strokeWidth: 5, strokeLinejoin: 'round' }}
              >
                {s.label}
              </text>
            )}
          </g>
        );
      }

      case 'radial_vents': {
        const cx = s.cx ?? 0;
        const cy = s.cy ?? 0;
        const rIn = Math.abs(s.innerR ?? 60);
        const rOut = Math.abs(s.outerR ?? s.r ?? 100);
        const tilt = Math.max(0.1, Math.min(2, Math.abs(s.tiltRatio ?? 0.45)));
        const count = Math.max(4, Math.min(96, Math.round(s.radialCount ?? 32)));
        const stepDeg = 360 / count;
        const halfWedgeDeg = stepDeg * 0.34;
        const skipA = s.skipStartAngle;
        const skipB = s.skipEndAngle;

        const isAngleSkipped = (deg: number) => {
          if (skipA === undefined || skipB === undefined) return false;
          const norm = ((deg % 360) + 360) % 360;
          const a = ((skipA % 360) + 360) % 360;
          const b = ((skipB % 360) + 360) % 360;
          return a <= b ? norm >= a && norm <= b : norm >= a || norm <= b;
        };

        const louvers: React.ReactNode[] = [];
        for (let i = 0; i < count; i++) {
          const deg = i * stepDeg;
          if (isAngleSkipped(deg)) continue;
          const a0 = ((deg - halfWedgeDeg) * Math.PI) / 180;
          const a1 = ((deg + halfWedgeDeg) * Math.PI) / 180;
          const am = (deg * Math.PI) / 180;

          const p1x = toSvgX(cx + rIn * Math.cos(a0));
          const p1y = toSvgY(cy + rIn * tilt * Math.sin(a0));
          const p2x = toSvgX(cx + rOut * Math.cos(a0));
          const p2y = toSvgY(cy + rOut * tilt * Math.sin(a0));
          const p3x = toSvgX(cx + rOut * Math.cos(a1));
          const p3y = toSvgY(cy + rOut * tilt * Math.sin(a1));
          const p4x = toSvgX(cx + rIn * Math.cos(a1));
          const p4y = toSvgY(cy + rIn * tilt * Math.sin(a1));

          const rMid = (rIn + rOut) * 0.5;
          const vx1 = toSvgX(cx + (rIn + (rOut - rIn) * 0.22) * Math.cos(a0 * 0.35 + am * 0.65));
          const vy1 = toSvgY(cy + (rIn + (rOut - rIn) * 0.22) * tilt * Math.sin(a0 * 0.35 + am * 0.65));
          const vx2 = toSvgX(cx + rMid * Math.cos(a1 * 0.35 + am * 0.65));
          const vy2 = toSvgY(cy + rMid * tilt * Math.sin(a1 * 0.35 + am * 0.65));

          louvers.push(
            <g key={`${s.id}-l-${i}`}>
              <polygon
                points={`${p1x.toFixed(1)},${p1y.toFixed(1)} ${p2x.toFixed(1)},${p2y.toFixed(1)} ${p3x.toFixed(1)},${p3y.toFixed(1)} ${p4x.toFixed(1)},${p4y.toFixed(1)}`}
                fill={hatchId ? `url(#${hatchId})` : 'none'}
                fillOpacity={hatchId ? 0.36 : 0}
                stroke={stroke}
                strokeWidth={Math.max(0.65, strokeW * 0.85)}
                strokeLinejoin="round"
              />
              <line
                x1={vx1.toFixed(1)}
                y1={vy1.toFixed(1)}
                x2={vx2.toFixed(1)}
                y2={vy2.toFixed(1)}
                stroke={stroke}
                strokeWidth={Math.max(0.55, strokeW * 0.68)}
                opacity={0.75}
              />
            </g>
          );
        }

        return (
          <g key={s.id} opacity={opacity} {...commonEvents}>
            {louvers}
          </g>
        );
      }

      case 'arc': {
        const cx = s.cx ?? s.x ?? 0;
        const cy = s.cy ?? s.y ?? 0;
        const r = Math.abs(s.r ?? 2);
        const a0 = ((s.startAngle ?? 0) * Math.PI) / 180;
        const a1 = ((s.endAngle ?? 90) * Math.PI) / 180;
        const xStart = cx + r * Math.cos(a0);
        const yStart = cy + r * Math.sin(a0);
        const xEnd = cx + r * Math.cos(a1);
        const yEnd = cy + r * Math.sin(a1);
        const deltaDeg = (((s.endAngle ?? 90) - (s.startAngle ?? 0)) % 360 + 360) % 360;
        const largeArc = deltaDeg > 180 ? 1 : 0;
        const sweep = isCartesian ? 0 : 1;
        const rPx = r * scale;
        const d = `M ${toSvgX(xStart)} ${toSvgY(yStart)} A ${rPx} ${rPx} 0 ${largeArc} ${sweep} ${toSvgX(xEnd)} ${toSvgY(yEnd)}`;
        return (
          <g key={s.id} opacity={opacity} {...commonEvents}>
            <path d={d} fill="none" stroke={stroke} strokeWidth={strokeW} strokeDasharray={dash} strokeLinecap="round" />
            {renderCenterLabel(cx, cy)}
          </g>
        );
      }

      case 'angle':
      case 'right_angle': {
        if (s.isRightAngle && s.vertex && s.p1 && s.p2) {
          const pts = computeRightAngleMarkerPoints(s.vertex, s.p1, s.p2, s.r ?? 0.5);
          if (!pts) return null;
          const d = `M ${toSvgX(pts[0][0])} ${toSvgY(pts[0][1])} L ${toSvgX(pts[1][0])} ${toSvgY(pts[1][1])} L ${toSvgX(pts[2][0])} ${toSvgY(pts[2][1])}`;
          return (
            <g key={s.id} opacity={opacity} {...commonEvents}>
              <path d={d} fill="none" stroke={stroke} strokeWidth={Math.max(1.5, strokeW * 0.85)} />
              {showLabels && s.label && (
                <text
                  x={toSvgX(pts[1][0])}
                  y={toSvgY(pts[1][1]) - 8}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={600}
                  fill={labelTextColor}
                >
                  {s.label}
                </text>
              )}
            </g>
          );
        }

        if (s.vertex && s.p1 && s.p2) {
          const [vx, vy] = s.vertex;
          const a1 = Math.atan2(s.p1[1] - vy, s.p1[0] - vx);
          const a2 = Math.atan2(s.p2[1] - vy, s.p2[0] - vx);
          const rad = s.r ?? 0.65;
          let diff = a2 - a1;
          while (diff <= -Math.PI) diff += Math.PI * 2;
          while (diff > Math.PI) diff -= Math.PI * 2;
          const sweep = isCartesian ? (diff >= 0 ? 0 : 1) : diff >= 0 ? 1 : 0;
          const sx1 = toSvgX(vx + rad * Math.cos(a1));
          const sy1 = toSvgY(vy + rad * Math.sin(a1));
          const sx2 = toSvgX(vx + rad * Math.cos(a2));
          const sy2 = toSvgY(vy + rad * Math.sin(a2));
          const rPx = rad * scale;
          const d = `M ${sx1} ${sy1} A ${rPx} ${rPx} 0 0 ${sweep} ${sx2} ${sy2}`;
          const midA = a1 + diff / 2;
          return (
            <g key={s.id} opacity={opacity} {...commonEvents}>
              <path d={d} fill="none" stroke={stroke} strokeWidth={Math.max(1.5, strokeW * 0.85)} />
              {showLabels && s.label && (
                <text
                  x={toSvgX(vx + (rad + 0.35) * Math.cos(midA))}
                  y={toSvgY(vy + (rad + 0.35) * Math.sin(midA))}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={11}
                  fontWeight={600}
                  fill={labelTextColor}
                >
                  {s.label}
                </text>
              )}
            </g>
          );
        }
        return null;
      }

      case 'point': {
        const px = s.x ?? s.cx ?? 0;
        const py = s.y ?? s.cy ?? 0;
        const sx = toSvgX(px);
        const sy = toSvgY(py);
        const dotR = s.r && s.r < 12 ? Math.max(3.5, s.r) : 4.5;
        return (
          <g key={s.id} opacity={opacity} {...commonEvents}>
            <circle cx={sx} cy={sy} r={dotR} fill={stroke} stroke={stageBgColor} strokeWidth={1.5} />
            {showLabels && s.label && (
              <text
                x={sx + 8}
                y={sy - 8}
                fontSize={12}
                fontWeight={600}
                fill={labelTextColor}
                className="pointer-events-none select-none"
                style={{ paintOrder: 'stroke', stroke: stageBgColor, strokeWidth: 3 }}
              >
                {s.label}
              </text>
            )}
          </g>
        );
      }

      case 'text': {
        const px = s.x ?? s.cx ?? 0;
        const py = s.y ?? s.cy ?? 0;
        const anchor = s.align === 'left' ? 'start' : s.align === 'right' ? 'end' : 'middle';
        return (
          <text
            key={s.id}
            x={toSvgX(px)}
            y={toSvgY(py)}
            textAnchor={anchor}
            dominantBaseline="central"
            fontSize={s.fontSize ?? 13}
            fontWeight={600}
            fill={stroke}
            className="select-none"
            {...commonEvents}
          >
            {s.text || s.label || ''}
          </text>
        );
      }

      case 'path': {
        if (!s.d) return null;
        return (
          <g
            key={s.id}
            opacity={opacity}
            transform={`translate(${toSvgX(0)}, ${toSvgY(0)}) scale(${scale}, ${isCartesian ? -scale : scale})`}
            {...commonEvents}
          >
            <path
              d={s.d}
              fill={fill}
              fillOpacity={fillOpacity}
              stroke={hatchId ? 'none' : stroke}
              strokeWidth={strokeW}
              strokeDasharray={dash}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {hatchId && (
              <path
                d={s.d}
                fill={`url(#${hatchId})`}
                fillOpacity={0.42}
                stroke={stroke}
                strokeWidth={strokeW}
                strokeDasharray={dash}
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            )}
          </g>
        );
      }

      default:
        return null;
    }
  };

  const originX = toSvgX(0);
  const originY = toSvgY(0);

  const panelNode = (
    <div
      className={
        isFullscreen
          ? `fixed inset-0 z-[9999] flex flex-col ${
              isPixelTheme
                ? 'bg-[#0f0f1b] text-[#4ade80]'
                : isLight
                ? 'bg-white text-slate-900'
                : 'bg-[#090d14] text-zinc-100'
            }`
          : `my-3.5 ${
              isPixelTheme
                ? 'rounded-none border-2 border-[#4ade80] bg-[#0f0f1b] text-[#4ade80] shadow-[6px_6px_0_#000]'
                : isLight
                ? 'rounded-xl border border-slate-200 bg-white text-slate-900'
                : 'rounded-xl border border-white/10 bg-[#0d111a] text-zinc-100'
            } overflow-hidden`
      }
    >
      {/* Minimalist Top Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b ${
          isPixelTheme
            ? 'border-[#4ade80]/50 bg-[#141426]'
            : isLight
            ? 'border-slate-200 bg-slate-50/70'
            : 'border-white/10 bg-white/[0.02]'
        }`}
      >
        <div className="min-w-0 flex items-center gap-2.5">
          <Shapes size={16} className={isLight ? 'text-sky-600 shrink-0' : 'text-sky-400 shrink-0'} />
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-semibold truncate">{spec.title}</div>
            <div className={`text-[11px] truncate ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
              {spec.rawSvg ? 'SVG 2D' : `${summary?.primitiveCount ?? 0} ${s2d.objects}`}
              {summary?.totalArea !== undefined && ` · ${s2d.areaApprox} ${summary.totalArea}`}
              {summary?.totalPerimeter !== undefined && ` · ${s2d.perimeterApprox} ${summary.totalPerimeter}`}
              {spec.unit && ` (${spec.unit})`}
              {spec.subtitle && ` · ${spec.subtitle}`}
            </div>
          </div>
        </div>

        {/* Clean Toolbar Controls */}
        <div className="flex items-center gap-1 flex-wrap">
          <div
            className={`flex items-center rounded-lg border ${
              isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-black/25'
            }`}
          >
            <button
              type="button"
              onClick={() => handleZoomStep(1 / 1.25)}
              title={s2d.zoomOutTooltip}
              className={`p-1.5 transition-colors ${isLight ? 'hover:bg-slate-100 text-slate-600' : 'hover:bg-white/10 text-zinc-300'}`}
            >
              <ZoomOut size={13} />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              title={s2d.reset100Tooltip}
              className={`px-2 py-1 text-[11px] font-mono tabular-nums transition-colors ${
                isLight ? 'hover:bg-slate-100 text-slate-700' : 'hover:bg-white/10 text-zinc-200'
              }`}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(1.25)}
              title={s2d.zoomInTooltip}
              className={`p-1.5 transition-colors ${isLight ? 'hover:bg-slate-100 text-slate-600' : 'hover:bg-white/10 text-zinc-300'}`}
            >
              <ZoomIn size={13} />
            </button>
          </div>

          <button
            type="button"
            onClick={handleResetView}
            title={s2d.fitViewTooltip}
            className={`p-1.5 rounded-lg border transition-colors ${
              isLight
                ? 'border-slate-200 bg-white hover:bg-slate-100 text-slate-600'
                : 'border-white/10 bg-black/25 hover:bg-white/10 text-zinc-300'
            }`}
          >
            <RotateCcw size={13} />
          </button>

          {!spec.rawSvg && (
            <>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                title={s2d.gridTooltip}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                  showGrid
                    ? isLight
                      ? 'border-sky-500/40 bg-sky-50 text-sky-700'
                      : 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                    : isLight
                      ? 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100'
                      : 'border-white/10 bg-black/25 text-zinc-400 hover:bg-white/10'
                }`}
              >
                <Grid3x3 size={12} />
                <span className="hidden sm:inline">{s2d.grid}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowLabels((v) => !v)}
                title={s2d.labelsTooltip}
                className={`flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-medium transition-colors ${
                  showLabels
                    ? isLight
                      ? 'border-sky-500/40 bg-sky-50 text-sky-700'
                      : 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                    : isLight
                      ? 'border-slate-200 bg-white text-slate-500 hover:bg-slate-100'
                      : 'border-white/10 bg-black/25 text-zinc-400 hover:bg-white/10'
                }`}
              >
                <Tag size={12} />
                <span className="hidden sm:inline">{s2d.labels}</span>
              </button>
            </>
          )}

          {spec.isBlueprint && !spec.rawSvg && (
            <div
              className={`flex items-center rounded-lg border text-[11px] font-medium overflow-hidden ${
                isLight ? 'border-slate-200 bg-white' : 'border-white/10 bg-black/25'
              }`}
            >
              {(
                [
                  { id: 'blueprint_paper' as const, label: 'Giấy vẽ' },
                  { id: 'blueprint_cyan' as const, label: 'Blueprint' },
                  { id: 'default' as const, label: 'Tối' },
                ]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSheetStyle(opt.id)}
                  className={`px-2 py-1 transition-colors ${
                    sheetStyle === opt.id
                      ? 'bg-sky-500/20 text-sky-400 font-semibold'
                      : isLight
                      ? 'text-slate-600 hover:bg-slate-100'
                      : 'text-zinc-400 hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleDownloadSvg}
            title={s2d.downloadSvgTooltip}
            className={`p-1.5 rounded-lg border transition-colors ${
              isLight
                ? 'border-slate-200 bg-white hover:bg-slate-100 text-slate-600'
                : 'border-white/10 bg-black/25 hover:bg-white/10 text-zinc-300'
            }`}
          >
            <Download size={13} />
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((v) => !v)}
            title={isFullscreen ? s2d.exitFullscreenTooltip : s2d.fullscreenTooltip}
            className={`inline-flex items-center gap-1 px-2 py-1 border transition-colors text-[11px] font-medium ${
              isPixelTheme
                ? isFullscreen
                  ? 'rounded-none border-2 border-[#facc15] bg-[#facc15] text-[#0f0f1b] font-bold'
                  : 'rounded-none border-2 border-[#4ade80]/70 bg-[#1e1e2e] text-[#4ade80] hover:border-[#facc15]'
                : isFullscreen
                ? 'rounded-lg border-blue-500 bg-blue-600 text-white'
                : isLight
                ? 'rounded-lg border-slate-200 bg-white hover:bg-slate-100 text-slate-600'
                : 'rounded-lg border-white/10 bg-black/25 hover:bg-white/10 text-zinc-300'
            }`}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            {isFullscreen && <span>{getUiExtras(language).common.exitFullscreen}</span>}
          </button>
        </div>
      </div>

      {/* Interactive 2D Canvas Viewport */}
      <div
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => setCursorWorld(null)}
        onDoubleClick={handleResetView}
        style={{ background: stageBgColor }}
        className={`relative w-full overflow-hidden select-none touch-none ${
          isFullscreen
            ? 'flex-1 min-h-[360px]'
            : spec.isBlueprint
            ? 'h-[420px] sm:h-[490px]'
            : 'h-[360px] sm:h-[400px]'
        } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        <svg
          ref={svgRef}
          width={viewport.width}
          height={viewport.height}
          viewBox={`0 0 ${viewport.width} ${viewport.height}`}
          shapeRendering={isPixelTheme ? 'crispEdges' : undefined}
          style={isPixelTheme ? { fontFamily: PIXEL_FONT_FAMILY } : undefined}
          className={`block w-full h-full ${isPixelTheme ? 'pixel-crisp-svg' : ''}`}
        >
          <defs>
            {hatchDefinitions.map((h) => {
              if (h.kind === 'dots') {
                return (
                  <pattern key={h.id} id={h.id} width="7" height="7" patternUnits="userSpaceOnUse">
                    <circle cx="3.5" cy="3.5" r="1" fill={h.color} opacity="0.65" />
                  </pattern>
                );
              }
              if (h.kind === 'cross') {
                return (
                  <pattern key={h.id} id={h.id} width="8" height="8" patternUnits="userSpaceOnUse">
                    <path d="M 0 0 L 8 8 M 8 0 L 0 8" stroke={h.color} strokeWidth="0.8" />
                  </pattern>
                );
              }
              const angle = h.kind === 'diag_rev' ? -45 : 45;
              return (
                <pattern
                  key={h.id}
                  id={h.id}
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform={`rotate(${angle})`}
                >
                  <line x1="0" y1="0" x2="0" y2="6" stroke={h.color} strokeWidth="0.95" />
                </pattern>
              );
            })}
          </defs>

          <rect x={0} y={0} width={viewport.width} height={viewport.height} fill={stageBgColor} />

          {/* Grid */}
          {showGrid && !spec.rawSvg && (
            <g className="pointer-events-none">
              {gridLines.xTicks.map((tx) => {
                const x = toSvgX(tx);
                return (
                  <line
                    key={`gx-${tx}`}
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={viewport.height}
                    stroke={gridLineColor}
                    strokeWidth={1}
                  />
                );
              })}
              {gridLines.yTicks.map((ty) => {
                const y = toSvgY(ty);
                return (
                  <line
                    key={`gy-${ty}`}
                    x1={0}
                    y1={y}
                    x2={viewport.width}
                    y2={y}
                    stroke={gridLineColor}
                    strokeWidth={1}
                  />
                );
              })}
            </g>
          )}

          {/* Coordinate Axes */}
          {spec.showAxes && !spec.rawSvg && (
            <g className="pointer-events-none">
              <line x1={0} y1={originY} x2={viewport.width} y2={originY} stroke={axisLineColor} strokeWidth={1.25} />
              <line x1={originX} y1={0} x2={originX} y2={viewport.height} stroke={axisLineColor} strokeWidth={1.25} />
              {showGrid &&
                gridLines.xTicks
                  .filter((tx) => Math.abs(tx) > 1e-6)
                  .map((tx) => {
                    const sx = toSvgX(tx);
                    const labelY = Math.min(viewport.height - 14, Math.max(12, originY + 13));
                    return (
                      <text
                        key={`tx-${tx}`}
                        x={sx}
                        y={labelY}
                        textAnchor="middle"
                        fontSize={10}
                        fill={tickTextColor}
                      >
                        {formatTickValue(tx)}
                      </text>
                    );
                  })}
              {showGrid &&
                gridLines.yTicks
                  .filter((ty) => Math.abs(ty) > 1e-6)
                  .map((ty) => {
                    const sy = toSvgY(ty);
                    const labelX = Math.min(viewport.width - 20, Math.max(24, originX - 8));
                    return (
                      <text
                        key={`ty-${ty}`}
                        x={labelX}
                        y={sy + 3}
                        textAnchor="end"
                        fontSize={10}
                        fill={tickTextColor}
                      >
                        {formatTickValue(ty)}
                      </text>
                    );
                  })}
            </g>
          )}

          {/* Rendered 2D Geometry or Raw SVG */}
          {spec.rawSvgInner && spec.rawSvgViewBox ? (
            <g
              transform={`translate(${toSvgX(spec.rawSvgViewBox[0])}, ${toSvgY(spec.rawSvgViewBox[1])}) scale(${scale}) translate(${-spec.rawSvgViewBox[0]}, ${-spec.rawSvgViewBox[1]})`}
              dangerouslySetInnerHTML={{ __html: spec.rawSvgInner }}
            />
          ) : (
            <g>{spec.shapes.map(renderPrimitive)}</g>
          )}

          {/* Technical Drafting Sheet Frame & Archival Title Block */}
          {(spec.isBlueprint || spec.titleBlock) && viewport.width > 240 && viewport.height > 180 && (
            <g className="pointer-events-none select-none">
              <rect
                x={8}
                y={8}
                width={viewport.width - 16}
                height={viewport.height - 16}
                fill="none"
                stroke={blueprintMutedInk}
                strokeWidth={0.9}
                opacity={0.45}
              />
              <rect
                x={12}
                y={12}
                width={viewport.width - 24}
                height={viewport.height - 24}
                fill="none"
                stroke={blueprintInkColor}
                strokeWidth={0.5}
                opacity={0.3}
              />
              {/* Top Header Rule + Project Code */}
              <line
                x1={16}
                y1={34}
                x2={viewport.width - 16}
                y2={34}
                stroke={blueprintAccentColor}
                strokeWidth={1.15}
                opacity={0.8}
              />
              {spec.titleBlock?.code && (
                <text
                  x={viewport.width - 24}
                  y={26}
                  textAnchor="end"
                  fontSize={11}
                  fontWeight={700}
                  letterSpacing={1.4}
                  fill={blueprintAccentColor}
                  className="font-mono"
                >
                  {spec.titleBlock.code}
                </text>
              )}
              <text
                x={22}
                y={26}
                textAnchor="start"
                fontSize={9.5}
                fontWeight={600}
                letterSpacing={1.1}
                fill={blueprintMutedInk}
                className="font-mono"
              >
                {spec.titleBlock?.figure || spec.title}
              </text>

              {/* Bottom Archival Caption & Scale */}
              <text
                x={viewport.width / 2}
                y={viewport.height - 18}
                textAnchor="middle"
                fontSize={10}
                fontWeight={700}
                letterSpacing={1}
                fill={blueprintInkColor}
                className="font-mono"
                style={{ paintOrder: 'stroke', stroke: stageBgColor, strokeWidth: 4 }}
              >
                {spec.titleBlock?.figure || spec.title}
                {spec.titleBlock?.scale ? ` · ${spec.titleBlock.scale}` : ''}
                {spec.titleBlock?.revision ? ` · ${spec.titleBlock.revision}` : ''}
              </text>

              {/* DECLASSIFIED / Archival Stamp Box */}
              {spec.titleBlock?.stamp && (
                <g transform={`translate(${viewport.width - 134}, ${viewport.height - 54}) rotate(-2.5)`}>
                  <rect
                    x={0}
                    y={0}
                    width={112}
                    height={34}
                    fill={stageBgColor}
                    fillOpacity={0.9}
                    stroke={blueprintInkColor}
                    strokeWidth={1.1}
                    strokeDasharray="4 2"
                    opacity={0.75}
                  />
                  <text
                    x={56}
                    y={14}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={700}
                    letterSpacing={1.3}
                    fill={blueprintInkColor}
                    className="font-mono"
                  >
                    {spec.titleBlock.stamp}
                  </text>
                  <text
                    x={56}
                    y={26}
                    textAnchor="middle"
                    fontSize={7.5}
                    fill={blueprintMutedInk}
                    className="font-mono"
                  >
                    CAD TECHNICAL PLATE
                  </text>
                </g>
              )}
            </g>
          )}
        </svg>
      </div>

      {/* Minimalist Status Footer */}
      <div
        className={`flex items-center justify-between gap-3 px-3.5 py-1.5 border-t text-[11px] font-mono tabular-nums ${
          isLight
            ? 'border-slate-200 bg-slate-50/70 text-slate-500'
            : 'border-white/10 bg-white/[0.02] text-zinc-400'
        }`}
      >
        <div className="truncate">
          {hoveredShape
            ? `${hoveredShape.label || hoveredShape.type}`
            : s2d.footerHint}
        </div>
        <div className="shrink-0">
          {cursorWorld ? `x: ${cursorWorld.x}, y: ${cursorWorld.y}` : isCartesian ? s2d.coordOxy : '2D'}
        </div>
      </div>
    </div>
  );

  return isFullscreen && typeof document !== 'undefined'
    ? createPortal(panelNode, document.body)
    : panelNode;
};

export default Shape2DPanel;
