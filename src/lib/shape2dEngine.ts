export type Shape2DCoordSystem = 'cartesian' | 'screen';

export type Shape2DBackgroundStyle = 'default' | 'blueprint_paper' | 'blueprint_cyan';

export interface Shape2DTitleBlock {
  figure?: string;
  code?: string;
  scale?: string;
  revision?: string;
  stamp?: string;
  emblem?: string;
}

export type Shape2DPrimitiveType =
  | 'circle'
  | 'ellipse'
  | 'rect'
  | 'square'
  | 'polygon'
  | 'triangle'
  | 'polyline'
  | 'regular_polygon'
  | 'star'
  | 'line'
  | 'segment'
  | 'ray'
  | 'arrow'
  | 'vector'
  | 'arc'
  | 'angle'
  | 'right_angle'
  | 'point'
  | 'path'
  | 'text'
  | 'callout'
  | 'dimension'
  | 'radial_vents';

export type Shape2DHatchStyle = boolean | 'diag' | 'diag_rev' | 'cross' | 'dots';
export type Shape2DLineStyle = 'solid' | 'dashed' | 'centerline' | 'dotted';

export interface Shape2DPrimitive {
  id: string;
  type: Shape2DPrimitiveType;
  label?: string;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  fillOpacity?: number;
  opacity?: number;
  dashed?: boolean;
  lineStyle?: Shape2DLineStyle;
  hatch?: Shape2DHatchStyle;
  // Circle / Ellipse / Arc / Regular polygon / Star / Radial vents center
  cx?: number;
  cy?: number;
  r?: number;
  rx?: number;
  ry?: number;
  outerR?: number;
  innerR?: number;
  tiltRatio?: number;
  radialCount?: number;
  sides?: number;
  starPoints?: number;
  rotation?: number; // degrees
  // Rect / Square
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  cornerRadius?: number;
  // Line / Segment / Ray / Arrow / Vector / Dimension
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  offset?: number;
  arrowStart?: boolean;
  arrowEnd?: boolean;
  // Callout leader line
  tx?: number;
  ty?: number;
  ex?: number;
  ey?: number;
  lx?: number;
  ly?: number;
  marker?: 'dot' | 'arrow' | 'none';
  // Polygon / Triangle / Polyline
  points?: Array<[number, number]>;
  closed?: boolean;
  vertexLabels?: string[];
  showVertexDots?: boolean;
  // Arc & Angle
  startAngle?: number; // degrees
  endAngle?: number; // degrees
  skipStartAngle?: number;
  skipEndAngle?: number;
  vertex?: [number, number];
  p1?: [number, number];
  p2?: [number, number];
  isRightAngle?: boolean;
  // Path & Text
  d?: string;
  text?: string;
  fontSize?: number;
  align?: 'left' | 'center' | 'right';
}

export interface Shape2DBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export interface Shape2DSpec {
  title: string;
  subtitle?: string;
  coordSystem: Shape2DCoordSystem;
  style?: Shape2DBackgroundStyle;
  isBlueprint?: boolean;
  titleBlock?: Shape2DTitleBlock;
  showGrid: boolean;
  showAxes: boolean;
  showLabels: boolean;
  unit?: string;
  background?: string;
  viewBox?: [number, number, number, number];
  shapes: Shape2DPrimitive[];
  rawSvg?: string;
  rawSvgInner?: string;
  rawSvgViewBox?: [number, number, number, number];
}

export interface Shape2DGeometrySummary {
  primitiveCount: number;
  totalArea?: number;
  totalPerimeter?: number;
  primaryMeasureLabel?: string;
}

const DEFAULT_STROKE_PALETTE = [
  '#38bdf8',
  '#34d399',
  '#f59e0b',
  '#a78bfa',
  '#f472b6',
  '#22d3ee',
  '#fb7185',
];

const PRIMITIVE_TYPE_ALIAS: Record<string, Shape2DPrimitiveType> = {
  circle: 'circle',
  hinh_tron: 'circle',
  duong_tron: 'circle',
  ellipse: 'ellipse',
  elip: 'ellipse',
  oval: 'ellipse',
  rect: 'rect',
  rectangle: 'rect',
  hinh_chu_nhat: 'rect',
  square: 'square',
  hinh_vuong: 'square',
  polygon: 'polygon',
  da_giac: 'polygon',
  quad: 'polygon',
  quadrilateral: 'polygon',
  trapezoid: 'polygon',
  parallelogram: 'polygon',
  rhombus: 'polygon',
  hinh_thang: 'polygon',
  hinh_binh_hanh: 'polygon',
  hinh_thoi: 'polygon',
  triangle: 'triangle',
  tam_giac: 'triangle',
  polyline: 'polyline',
  regular_polygon: 'regular_polygon',
  regularpolygon: 'regular_polygon',
  ngon: 'regular_polygon',
  pentagon: 'regular_polygon',
  hexagon: 'regular_polygon',
  heptagon: 'regular_polygon',
  octagon: 'regular_polygon',
  ngu_giac: 'regular_polygon',
  luc_giac: 'regular_polygon',
  bat_giac: 'regular_polygon',
  star: 'star',
  ngoi_sao: 'star',
  line: 'line',
  duong_thang: 'line',
  segment: 'segment',
  doan_thang: 'segment',
  ray: 'ray',
  tia: 'ray',
  arrow: 'arrow',
  mui_ten: 'arrow',
  vector: 'vector',
  arc: 'arc',
  cung_tron: 'arc',
  angle: 'angle',
  goc: 'angle',
  right_angle: 'right_angle',
  rightangle: 'right_angle',
  goc_vuong: 'right_angle',
  point: 'point',
  diem: 'point',
  vertex: 'point',
  dot: 'point',
  path: 'path',
  text: 'text',
  label: 'text',
  chu_thich: 'text',
  callout: 'callout',
  leader: 'callout',
  annotation: 'callout',
  ghi_chu: 'callout',
  dimension: 'dimension',
  dim: 'dimension',
  kich_thuoc: 'dimension',
  radial_vents: 'radial_vents',
  radial_ribs: 'radial_vents',
  louvers: 'radial_vents',
  turbine_blades: 'radial_vents',
};

function toFiniteNumber(val: unknown): number | undefined {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function toPoint2D(val: unknown): [number, number] | undefined {
  if (Array.isArray(val) && val.length >= 2) {
    const x = toFiniteNumber(val[0]);
    const y = toFiniteNumber(val[1]);
    if (x !== undefined && y !== undefined) return [x, y];
  }
  if (val && typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    const x = toFiniteNumber(obj.x ?? obj[0]);
    const y = toFiniteNumber(obj.y ?? obj[1]);
    if (x !== undefined && y !== undefined) return [x, y];
  }
  return undefined;
}

function toPointArray(val: unknown): Array<[number, number]> | undefined {
  if (!Array.isArray(val)) return undefined;
  const pts: Array<[number, number]> = [];
  for (const item of val) {
    const pt = toPoint2D(item);
    if (pt) pts.push(pt);
  }
  return pts.length > 0 ? pts : undefined;
}

function normalizePrimitiveType(rawType: unknown, rawObj: Record<string, unknown>): Shape2DPrimitiveType {
  const key = String(rawType || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_');

  if (key && PRIMITIVE_TYPE_ALIAS[key]) {
    return PRIMITIVE_TYPE_ALIAS[key];
  }
  if (rawObj.tx !== undefined && rawObj.lx !== undefined) return 'callout';
  if (rawObj.radialCount !== undefined || rawObj.tiltRatio !== undefined) return 'radial_vents';
  if (typeof rawObj.d === 'string' && rawObj.d.trim()) return 'path';
  if (Array.isArray(rawObj.points)) {
    return rawObj.points.length === 3 ? 'triangle' : 'polygon';
  }
  if (rawObj.rx !== undefined && rawObj.ry !== undefined) return 'ellipse';
  if (rawObj.r !== undefined || rawObj.radius !== undefined) return 'circle';
  if (rawObj.x1 !== undefined && rawObj.x2 !== undefined) return 'segment';
  if (rawObj.width !== undefined || rawObj.height !== undefined || rawObj.size !== undefined) return 'rect';
  if (typeof rawObj.text === 'string') return 'text';
  return 'point';
}

export function computeRegularPolygonPoints(
  cx: number,
  cy: number,
  r: number,
  sides: number,
  rotationDeg = 90
): Array<[number, number]> {
  const n = Math.max(3, Math.min(64, Math.round(sides || 6)));
  const radius = Math.max(0.05, Math.abs(r || 2));
  const baseRad = (rotationDeg * Math.PI) / 180;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < n; i++) {
    const theta = baseRad + (i * 2 * Math.PI) / n;
    pts.push([
      Number((cx + radius * Math.cos(theta)).toFixed(4)),
      Number((cy + radius * Math.sin(theta)).toFixed(4)),
    ]);
  }
  return pts;
}

export function computeStarPoints(
  cx: number,
  cy: number,
  outerR: number,
  innerR: number,
  numTips = 5,
  rotationDeg = 90
): Array<[number, number]> {
  const tips = Math.max(3, Math.min(32, Math.round(numTips || 5)));
  const rOut = Math.max(0.1, Math.abs(outerR || 3));
  const rIn = Math.max(0.05, Math.min(rOut * 0.95, Math.abs(innerR || rOut * 0.42)));
  const baseRad = (rotationDeg * Math.PI) / 180;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < tips * 2; i++) {
    const radius = i % 2 === 0 ? rOut : rIn;
    const theta = baseRad + (i * Math.PI) / tips;
    pts.push([
      Number((cx + radius * Math.cos(theta)).toFixed(4)),
      Number((cy + radius * Math.sin(theta)).toFixed(4)),
    ]);
  }
  return pts;
}

export function computePolygonAreaAndPerimeter(points: Array<[number, number]>): {
  area: number;
  perimeter: number;
} {
  if (!points || points.length < 2) return { area: 0, perimeter: 0 };
  let perimeter = 0;
  let signedArea2 = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    perimeter += Math.hypot(x2 - x1, y2 - y1);
    signedArea2 += x1 * y2 - x2 * y1;
  }
  return {
    area: Math.abs(signedArea2) / 2,
    perimeter,
  };
}

export function computeRightAngleMarkerPoints(
  vertex: [number, number],
  p1: [number, number],
  p2: [number, number],
  markerSize = 0.45
): [[number, number], [number, number], [number, number]] | null {
  const vx1 = p1[0] - vertex[0];
  const vy1 = p1[1] - vertex[1];
  const vx2 = p2[0] - vertex[0];
  const vy2 = p2[1] - vertex[1];
  const len1 = Math.hypot(vx1, vy1);
  const len2 = Math.hypot(vx2, vy2);
  if (len1 < 1e-6 || len2 < 1e-6) return null;

  const size = Math.min(markerSize, len1 * 0.35, len2 * 0.35);
  const u1x = (vx1 / len1) * size;
  const u1y = (vy1 / len1) * size;
  const u2x = (vx2 / len2) * size;
  const u2y = (vy2 / len2) * size;

  const a: [number, number] = [vertex[0] + u1x, vertex[1] + u1y];
  const b: [number, number] = [vertex[0] + u1x + u2x, vertex[1] + u1y + u2y];
  const c: [number, number] = [vertex[0] + u2x, vertex[1] + u2y];
  return [a, b, c];
}

export function sanitizeRawSvg(rawSvg: string): {
  sanitizedSvg: string;
  innerContent: string;
  viewBox: [number, number, number, number];
} | null {
  const trimmed = String(rawSvg || '').trim();
  const svgMatch = trimmed.match(/<svg\b([^>]*)>([\s\S]*?)<\/svg>/i);
  if (!svgMatch) return null;

  const attrs = svgMatch[1] || '';
  let inner = svgMatch[2] || '';

  // Strip dangerous script/foreignObject/event handlers/javascript hrefs
  inner = inner
    .replace(/<script\b[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject\b[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(?:href|xlink:href)\s*=\s*(?:"\s*javascript:[^"]*"|'\s*javascript:[^']*')/gi, '');

  let vb: [number, number, number, number] = [0, 0, 400, 300];
  const vbMatch = attrs.match(/viewBox\s*=\s*["']([^"']+)["']/i);
  if (vbMatch) {
    const nums = vbMatch[1]
      .trim()
      .split(/[\s,]+/)
      .map(Number)
      .filter((n) => Number.isFinite(n));
    if (nums.length === 4 && nums[2] > 0 && nums[3] > 0) {
      vb = [nums[0], nums[1], nums[2], nums[3]];
    }
  } else {
    const wMatch = attrs.match(/\bwidth\s*=\s*["']?(\d+(?:\.\d+)?)/i);
    const hMatch = attrs.match(/\bheight\s*=\s*["']?(\d+(?:\.\d+)?)/i);
    const w = wMatch ? Number(wMatch[1]) : 400;
    const h = hMatch ? Number(hMatch[1]) : 300;
    if (w > 0 && h > 0) vb = [0, 0, w, h];
  }

  return {
    sanitizedSvg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}">${inner}</svg>`,
    innerContent: inner,
    viewBox: vb,
  };
}

function repairShapeJsonText(raw: string): string {
  let s = String(raw || '').trim();
  s = s.replace(/^```(?:shape2d|2d|geometry2d|drawing2d|shape|blueprint|cad|cad2d|technical_drawing|json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  s = s.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
  s = s.replace(/,\s*([}\]])/g, '$1');
  s = s.replace(/\bTrue\b/g, 'true').replace(/\bFalse\b/g, 'false').replace(/\bNone\b/g, 'null');
  return s;
}

function normalizePrimitive(raw: Record<string, unknown>, idx: number, defaultInk?: string): Shape2DPrimitive {
  const type = normalizePrimitiveType(raw.type ?? raw.kind ?? raw.shape, raw);
  const stroke = typeof raw.stroke === 'string' && raw.stroke.trim()
    ? raw.stroke.trim()
    : typeof raw.color === 'string' && raw.color.trim()
      ? raw.color.trim()
      : defaultInk || DEFAULT_STROKE_PALETTE[idx % DEFAULT_STROKE_PALETTE.length];

  const isLineLike =
    type === 'line' ||
    type === 'segment' ||
    type === 'ray' ||
    type === 'arrow' ||
    type === 'vector' ||
    type === 'polyline' ||
    type === 'arc' ||
    type === 'angle' ||
    type === 'right_angle' ||
    type === 'callout' ||
    type === 'dimension' ||
    type === 'radial_vents';
  const fill = typeof raw.fill === 'string' && raw.fill.trim()
    ? raw.fill.trim()
    : isLineLike
      ? 'none'
      : type === 'point' || type === 'text'
        ? stroke
        : defaultInk
          ? 'none'
          : stroke;

  const fillOpacity = toFiniteNumber(raw.fillOpacity) ?? (raw.fill && raw.fill !== 'none' ? 0.2 : defaultInk ? 0 : 0.14);
  const strokeWidth = toFiniteNumber(raw.strokeWidth ?? raw.lineWidth) ?? (defaultInk ? 1.25 : 2);

  const centerPt = toPoint2D(raw.center ?? raw.at ?? raw.pos ?? raw.position);
  const fromPt = toPoint2D(raw.from ?? raw.start ?? raw.a);
  const toPt = toPoint2D(raw.to ?? raw.end ?? raw.b);
  const vertexPt = toPoint2D(raw.vertex ?? raw.corner);
  const p1Pt = toPoint2D(raw.p1 ?? raw.arm1);
  const p2Pt = toPoint2D(raw.p2 ?? raw.arm2);

  let cx = toFiniteNumber(raw.cx ?? raw.centerX) ?? centerPt?.[0];
  let cy = toFiniteNumber(raw.cy ?? raw.centerY) ?? centerPt?.[1];
  let x = toFiniteNumber(raw.x) ?? centerPt?.[0];
  let y = toFiniteNumber(raw.y) ?? centerPt?.[1];

  const diameter = toFiniteNumber(raw.diameter);
  const r = toFiniteNumber(raw.r ?? raw.radius) ?? (diameter !== undefined ? diameter / 2 : undefined);
  const sizeVal = toFiniteNumber(raw.size ?? raw.side ?? raw.sideLength);
  let width = toFiniteNumber(raw.width ?? raw.w) ?? sizeVal;
  let height = toFiniteNumber(raw.height ?? raw.h) ?? (type === 'square' ? width : sizeVal);

  if ((type === 'rect' || type === 'square') && cx !== undefined && cy !== undefined && x === undefined && y === undefined) {
    const w = width ?? 4;
    const h = height ?? (type === 'square' ? w : 3);
    x = cx - w / 2;
    y = cy - h / 2;
    width = w;
    height = h;
  }

  let points = toPointArray(raw.points ?? raw.vertices);
  let sides = toFiniteNumber(raw.sides ?? raw.n);
  const rawNameKey = String(raw.type ?? raw.kind ?? raw.shape ?? '').toLowerCase();
  if (!sides) {
    if (rawNameKey.includes('pentagon') || rawNameKey.includes('ngu_giac')) sides = 5;
    else if (rawNameKey.includes('hexagon') || rawNameKey.includes('luc_giac')) sides = 6;
    else if (rawNameKey.includes('heptagon')) sides = 7;
    else if (rawNameKey.includes('octagon') || rawNameKey.includes('bat_giac')) sides = 8;
  }

  const rotation = toFiniteNumber(raw.rotation ?? raw.angleDeg) ?? (type === 'star' || type === 'regular_polygon' ? 90 : 0);

  if (type === 'regular_polygon' && (!points || points.length < 3)) {
    const polyCx = cx ?? x ?? 0;
    const polyCy = cy ?? y ?? 0;
    const nSides = sides ?? 6;
    const polyR = r ?? (sizeVal ? sizeVal / (2 * Math.sin(Math.PI / Math.max(3, nSides))) : 3);
    points = computeRegularPolygonPoints(polyCx, polyCy, polyR, nSides, rotation);
    cx = polyCx;
    cy = polyCy;
  } else if (type === 'star' && (!points || points.length < 6)) {
    const starCx = cx ?? x ?? 0;
    const starCy = cy ?? y ?? 0;
    const outerR = toFiniteNumber(raw.outerR) ?? r ?? 3;
    const innerR = toFiniteNumber(raw.innerR) ?? outerR * 0.42;
    const tips = toFiniteNumber(raw.starPoints ?? raw.tips ?? raw.pointsCount) ?? 5;
    points = computeStarPoints(starCx, starCy, outerR, innerR, tips, rotation);
    cx = starCx;
    cy = starCy;
  }

  const vertexLabels = Array.isArray(raw.vertexLabels)
    ? raw.vertexLabels.map((v) => String(v))
    : typeof raw.vertexLabels === 'string'
      ? raw.vertexLabels.split(/[\s,]+/).filter(Boolean)
      : undefined;

  const targetPt = toPoint2D(raw.target ?? raw.anchor);
  const elbowPt = toPoint2D(raw.elbow);
  const labelPt = toPoint2D(raw.labelPos ?? raw.end ?? raw.to);

  const rawHatch = raw.hatch;
  const hatch: Shape2DHatchStyle | undefined =
    rawHatch === 'diag' || rawHatch === 'diag_rev' || rawHatch === 'cross' || rawHatch === 'dots'
      ? rawHatch
      : rawHatch === true
        ? 'diag'
        : undefined;

  const rawLineStyle = String(raw.lineStyle || '').toLowerCase();
  const lineStyle: Shape2DLineStyle | undefined =
    rawLineStyle === 'centerline' || rawLineStyle === 'dashed' || rawLineStyle === 'dotted'
      ? rawLineStyle
      : raw.dashed || raw.style === 'dashed'
        ? 'dashed'
        : undefined;

  return {
    id: typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : `shape-${idx + 1}`,
    type,
    label: typeof raw.label === 'string' ? raw.label : typeof raw.name === 'string' ? raw.name : undefined,
    fill,
    stroke,
    strokeWidth,
    fillOpacity,
    opacity: toFiniteNumber(raw.opacity) ?? 1,
    dashed: Boolean(raw.dashed || raw.style === 'dashed' || lineStyle === 'dashed'),
    lineStyle,
    hatch,
    cx,
    cy,
    r,
    rx: toFiniteNumber(raw.rx),
    ry: toFiniteNumber(raw.ry),
    outerR: toFiniteNumber(raw.outerR),
    innerR: toFiniteNumber(raw.innerR),
    tiltRatio: toFiniteNumber(raw.tiltRatio ?? raw.tilt),
    radialCount: toFiniteNumber(raw.radialCount ?? raw.count),
    sides,
    starPoints: toFiniteNumber(raw.starPoints ?? raw.tips),
    rotation,
    x,
    y,
    width,
    height,
    cornerRadius: toFiniteNumber(raw.cornerRadius ?? (type === 'rect' ? raw.rx : undefined)),
    x1: toFiniteNumber(raw.x1) ?? fromPt?.[0],
    y1: toFiniteNumber(raw.y1) ?? fromPt?.[1],
    x2: toFiniteNumber(raw.x2) ?? toPt?.[0],
    y2: toFiniteNumber(raw.y2) ?? toPt?.[1],
    offset: toFiniteNumber(raw.offset),
    arrowStart: Boolean(raw.arrowStart),
    arrowEnd: Boolean(raw.arrowEnd ?? (type === 'arrow' || type === 'vector' || type === 'ray')),
    tx: toFiniteNumber(raw.tx) ?? targetPt?.[0],
    ty: toFiniteNumber(raw.ty) ?? targetPt?.[1],
    ex: toFiniteNumber(raw.ex) ?? elbowPt?.[0],
    ey: toFiniteNumber(raw.ey) ?? elbowPt?.[1],
    lx: toFiniteNumber(raw.lx) ?? labelPt?.[0],
    ly: toFiniteNumber(raw.ly) ?? labelPt?.[1],
    marker: raw.marker === 'arrow' || raw.marker === 'none' || raw.marker === 'dot' ? raw.marker : 'dot',
    points,
    closed: raw.closed !== undefined ? Boolean(raw.closed) : type !== 'polyline',
    vertexLabels,
    showVertexDots: raw.showVertexDots !== undefined ? Boolean(raw.showVertexDots) : Boolean(vertexLabels?.length),
    startAngle: toFiniteNumber(raw.startAngle) ?? 0,
    endAngle: toFiniteNumber(raw.endAngle) ?? 90,
    skipStartAngle: toFiniteNumber(raw.skipStartAngle),
    skipEndAngle: toFiniteNumber(raw.skipEndAngle),
    vertex: vertexPt,
    p1: p1Pt,
    p2: p2Pt,
    isRightAngle: Boolean(raw.isRightAngle ?? (type === 'right_angle')),
    d: typeof raw.d === 'string' ? raw.d : undefined,
    text: typeof raw.text === 'string' ? raw.text : typeof raw.content === 'string' ? raw.content : undefined,
    fontSize: toFiniteNumber(raw.fontSize),
    align: raw.align === 'left' || raw.align === 'right' || raw.align === 'center' ? raw.align : 'center',
  };
}

export type BlueprintPresetId = 'radial_aircraft_cutaway';

export function createBlueprintPreset(
  presetId: BlueprintPresetId = 'radial_aircraft_cutaway',
  overrides?: { title?: string; style?: Shape2DBackgroundStyle }
): Shape2DSpec {
  const style: Shape2DBackgroundStyle = overrides?.style || 'blueprint_paper';
  const ink = style === 'blueprint_cyan' ? '#e0f2fe' : '#18181b';
  const dimInk = style === 'blueprint_cyan' ? '#7dd3fc' : '#475569';
  const paperFill = style === 'blueprint_cyan' ? '#0b2545' : '#fcfbf7';
  const shapes: Shape2DPrimitive[] = [];

  if (presetId === 'radial_aircraft_cutaway') {
    const cx = 600;
    const cy = 365;
    const tilt = 0.445;

    // Subtle CAD centerline crosshair
    shapes.push(
      { id: 'axis-h', type: 'line', x1: 155, y1: cy, x2: 1045, y2: cy, stroke: dimInk, strokeWidth: 0.75, opacity: 0.35, lineStyle: 'centerline' },
      { id: 'axis-v', type: 'line', x1: cx, y1: 130, x2: cx, y2: 590, stroke: dimInk, strokeWidth: 0.75, opacity: 0.35, lineStyle: 'centerline' }
    );

    // Lower hull bevel thickness rim & outer disc boundary
    shapes.push(
      { id: 'hull-lower-skirt', type: 'ellipse', cx, cy: cy + 12, rx: 388, ry: 388 * tilt, stroke: ink, strokeWidth: 1.5, fill: paperFill, fillOpacity: 0.92 },
      { id: 'hull-outer-rim', type: 'ellipse', cx, cy, rx: 388, ry: 388 * tilt, stroke: ink, strokeWidth: 1.8, fill: paperFill, fillOpacity: 0.98 },
      { id: 'hull-outer-seam', type: 'ellipse', cx, cy, rx: 374, ry: 374 * tilt, stroke: ink, strokeWidth: 0.85 },
      { id: 'hull-shutter-inner', type: 'ellipse', cx, cy, rx: 342, ry: 342 * tilt, stroke: ink, strokeWidth: 1.0 },
      { id: 'hull-mid-ring', type: 'ellipse', cx, cy, rx: 288, ry: 288 * tilt, stroke: ink, strokeWidth: 0.85, lineStyle: 'dashed', opacity: 0.7 },
      { id: 'hull-plenum-outer', type: 'ellipse', cx, cy, rx: 242, ry: 242 * tilt, stroke: ink, strokeWidth: 1.1 }
    );

    // 44 Perimeter flight-control louvers/shutters around outer disc ring (skipping cutaway wing & lower ducts)
    shapes.push({
      id: 'perimeter-shutters',
      type: 'radial_vents',
      cx,
      cy,
      innerR: 347,
      outerR: 370,
      tiltRatio: tilt,
      radialCount: 44,
      skipStartAngle: 2,
      skipEndAngle: 22,
      stroke: ink,
      strokeWidth: 0.9,
      hatch: 'diag',
    });

    // Front-left lower cutaway deck (exposed airflow ribs & baffled bay)
    const ribAnglesDeg = [118, 125, 132, 139, 146, 153, 160];
    shapes.push({
      id: 'cutaway-bay-deck',
      type: 'polygon',
      points: [
        [295, 422],
        [445, 488],
        [525, 442],
        [478, 392],
        [330, 384],
      ],
      stroke: ink,
      strokeWidth: 1.35,
      fill: paperFill,
      fillOpacity: 1,
    });
    shapes.push({
      id: 'cutaway-lip-hatch',
      type: 'polygon',
      points: [
        [242, 412],
        [278, 434],
        [435, 388],
        [418, 376],
      ],
      stroke: ink,
      strokeWidth: 1.2,
      fill: ink,
      fillOpacity: 0.08,
      hatch: 'diag',
    });

    ribAnglesDeg.forEach((deg, idx) => {
      const rad = (deg * Math.PI) / 180;
      const x1 = cx + 112 * Math.cos(rad);
      const y1 = cy + 112 * tilt * Math.sin(rad);
      const x2 = cx + 332 * Math.cos(rad);
      const y2 = cy + 332 * tilt * Math.sin(rad);
      shapes.push({
        id: `rib-${idx}`,
        type: 'polygon',
        points: [
          [x1, y1],
          [x2, y2],
          [x2 + 6, y2 + 9],
          [x1 + 5, y1 + 8],
        ],
        stroke: ink,
        strokeWidth: 1.0,
        fill: paperFill,
        fillOpacity: 0.96,
        hatch: idx % 2 === 0 ? 'diag' : undefined,
      });
    });

    // Hovering intake cowling & upper fairing ring
    shapes.push(
      { id: 'intake-outer-lip', type: 'ellipse', cx, cy: cy - 16, rx: 184, ry: 184 * tilt, stroke: ink, strokeWidth: 1.4, fill: paperFill, fillOpacity: 0.98 },
      { id: 'intake-screen-ring', type: 'ellipse', cx, cy: cy - 18, rx: 146, ry: 146 * tilt, stroke: ink, strokeWidth: 1.1 },
      {
        id: 'intake-hover-vanes',
        type: 'radial_vents',
        cx,
        cy: cy - 18,
        innerR: 112,
        outerR: 144,
        tiltRatio: tilt,
        radialCount: 36,
        skipStartAngle: 12,
        skipEndAngle: 88,
        stroke: ink,
        strokeWidth: 0.8,
      }
    );

    // Coaxial Lower & Upper Compressor + Turbine Drums (Center Cutaway)
    shapes.push(
      { id: 'lower-turbine-base', type: 'ellipse', cx, cy: cy + 14, rx: 94, ry: 38, stroke: ink, strokeWidth: 1.45, fill: paperFill, fillOpacity: 0.98 },
      { id: 'lower-turbine-band', type: 'ellipse', cx, cy: cy + 3, rx: 94, ry: 38, stroke: ink, strokeWidth: 1.25, fill: paperFill, fillOpacity: 0.96 },
      { id: 'turbine-blades-lower', type: 'radial_vents', cx, cy: cy + 6, innerR: 74, outerR: 93, tiltRatio: 0.405, radialCount: 28, stroke: ink, strokeWidth: 0.85 },
      { id: 'upper-comp-base', type: 'ellipse', cx, cy: cy - 14, rx: 92, ry: 37, stroke: ink, strokeWidth: 1.35, fill: paperFill, fillOpacity: 0.98 },
      { id: 'upper-comp-top', type: 'ellipse', cx, cy: cy - 26, rx: 88, ry: 35, stroke: ink, strokeWidth: 1.3, fill: paperFill, fillOpacity: 0.98 },
      { id: 'comp-blades-upper', type: 'radial_vents', cx, cy: cy - 23, innerR: 60, outerR: 87, tiltRatio: 0.4, radialCount: 26, stroke: ink, strokeWidth: 0.85 }
    );

    // Internal structural trusses under the dome
    [-46, -24, 0, 24, 46].forEach((dx, i) => {
      shapes.push({
        id: `truss-${i}`,
        type: 'line',
        x1: cx + dx,
        y1: cy - 52,
        x2: cx + dx * 1.45,
        y2: cy - 22,
        stroke: ink,
        strokeWidth: 1.15,
      });
    });

    // Right-Side Wing Cutaway Spar & Lightening Holes
    shapes.push(
      {
        id: 'wing-cutaway-housing',
        type: 'polygon',
        points: [
          [cx + 84, cy - 28],
          [cx + 158, cy - 20],
          [cx + 158, cy + 28],
          [cx + 86, cy + 22],
        ],
        stroke: ink,
        strokeWidth: 1.35,
        fill: paperFill,
        fillOpacity: 1,
        hatch: 'diag_rev',
      },
      {
        id: 'wing-spar-beam',
        type: 'polygon',
        points: [
          [cx + 96, cy - 10],
          [cx + 356, cy + 48],
          [cx + 352, cy + 68],
          [cx + 96, cy + 14],
        ],
        stroke: ink,
        strokeWidth: 1.45,
        fill: paperFill,
        fillOpacity: 1,
      },
      {
        id: 'wing-fuel-tank-bay',
        type: 'polygon',
        points: [
          [cx + 98, cy + 16],
          [cx + 218, cy + 42],
          [cx + 212, cy + 56],
          [cx + 95, cy + 32],
        ],
        stroke: ink,
        strokeWidth: 1.1,
        fill: ink,
        fillOpacity: 0.06,
        hatch: 'diag',
      }
    );

    // Circular wing rib lightening holes
    [
      { x: cx + 246, y: cy + 33, r: 9.5 },
      { x: cx + 272, y: cy + 39, r: 8.2 },
      { x: cx + 296, y: cy + 45, r: 6.8 },
      { x: cx + 318, y: cy + 50, r: 5.4 },
      { x: cx + 337, y: cy + 55, r: 4.1 },
    ].forEach((hole, idx) => {
      shapes.push({
        id: `wing-hole-${idx}`,
        type: 'ellipse',
        cx: hole.x,
        cy: hole.y,
        rx: hole.r * 0.72,
        ry: hole.r,
        stroke: ink,
        strokeWidth: 1.1,
        fill: paperFill,
        fillOpacity: 1,
      });
    });

    // Central Slotted Pilot Cockpit Dome + Canopy Portholes
    shapes.push(
      { id: 'cockpit-collar', type: 'ellipse', cx, cy: cy - 52, rx: 64, ry: 25, stroke: ink, strokeWidth: 1.45, fill: paperFill, fillOpacity: 1 },
      { id: 'cockpit-dome', type: 'path', d: `M ${cx - 56} ${cy - 54} C ${cx - 56} ${cy - 118}, ${cx + 56} ${cy - 118}, ${cx + 56} ${cy - 54} Z`, stroke: ink, strokeWidth: 1.6, fill: paperFill, fillOpacity: 1 },
      { id: 'cockpit-seam-l', type: 'path', d: `M ${cx - 18} ${cy - 102} C ${cx - 32} ${cy - 86}, ${cx - 36} ${cy - 68}, ${cx - 34} ${cy - 50}`, stroke: ink, strokeWidth: 0.9, fill: 'none' },
      { id: 'cockpit-seam-r', type: 'path', d: `M ${cx + 18} ${cy - 102} C ${cx + 32} ${cy - 86}, ${cx + 36} ${cy - 68}, ${cx + 34} ${cy - 50}`, stroke: ink, strokeWidth: 0.9, fill: 'none' },
      { id: 'canopy-port-1', type: 'ellipse', cx: cx - 34, cy: cy - 72, rx: 7.5, ry: 9.5, stroke: ink, strokeWidth: 1.15, fill: paperFill, fillOpacity: 1 },
      { id: 'canopy-port-2', type: 'ellipse', cx: cx - 12, cy: cy - 78, rx: 8.5, ry: 10.5, stroke: ink, strokeWidth: 1.2, fill: paperFill, fillOpacity: 1 },
      { id: 'canopy-port-3', type: 'ellipse', cx: cx + 14, cy: cy - 78, rx: 8.5, ry: 10.5, stroke: ink, strokeWidth: 1.2, fill: paperFill, fillOpacity: 1 },
      { id: 'canopy-port-4', type: 'ellipse', cx: cx + 36, cy: cy - 72, rx: 7.5, ry: 9.5, stroke: ink, strokeWidth: 1.15, fill: paperFill, fillOpacity: 1 }
    );

    // Overall Blueprint Dimension Line
    shapes.push({
      id: 'dim-diameter',
      type: 'dimension',
      x1: cx - 388,
      y1: 585,
      x2: cx + 388,
      y2: 585,
      offset: 0,
      label: 'Ø 12.20 m (40 FT) RADIAL DISC SPAN',
      stroke: dimInk,
      strokeWidth: 0.95,
    });

    // 14 Precision Leader Callouts (balanced across top, left, right, bottom)
    const callouts: Array<{ id: string; tx: number; ty: number; lx: number; ly: number; text: string; align: 'left' | 'center' | 'right' }> = [
      { id: 'co-shutters', tx: 332, ty: 266, lx: 195, ly: 122, text: 'FLIGHT CONTROL SHUTTERS', align: 'center' },
      { id: 'co-boom', tx: 528, ty: 325, lx: 345, ly: 112, text: 'TAIL BOOM STRUCTURE', align: 'center' },
      { id: 'co-cockpit', tx: 598, ty: 264, lx: 495, ly: 104, text: 'PILOT COCKPIT', align: 'center' },
      { id: 'co-screen', tx: 655, ty: 282, lx: 695, ly: 104, text: 'AIR INTAKE SCREEN (HOVERING)', align: 'center' },
      { id: 'co-upper-comp', tx: 678, ty: 336, lx: 855, ly: 122, text: 'UPPER COMPRESSOR', align: 'center' },
      { id: 'co-access', tx: 752, ty: 318, lx: 965, ly: 162, text: 'ENGINE ACCESS PANEL', align: 'left' },
      { id: 'co-upper-intake', tx: 745, ty: 355, lx: 995, ly: 235, text: 'UPPER INTAKE', align: 'left' },
      { id: 'co-diffuser', tx: 236, ty: 328, lx: 95, ly: 215, text: 'TIP JET DIFFUSER', align: 'left' },
      { id: 'co-ducts', tx: 345, ty: 446, lx: 255, ly: 625, text: 'INTERNAL AIRFLOW DUCTS', align: 'center' },
      { id: 'co-lower-comp', tx: 592, ty: 382, lx: 525, ly: 638, text: 'LOWER COMPRESSOR', align: 'center' },
      { id: 'co-turbine', tx: 632, ty: 378, lx: 705, ly: 638, text: 'TURBINE STAGE', align: 'center' },
      { id: 'co-lower-intake', tx: 688, ty: 388, lx: 825, ly: 622, text: 'LOWER INTAKE', align: 'center' },
      { id: 'co-fuel', tx: 745, ty: 405, lx: 915, ly: 595, text: 'INTEGRAL FUEL TANKS', align: 'left' },
      { id: 'co-inner-wing', tx: 815, ty: 398, lx: 965, ly: 538, text: 'INNER WING SPAR', align: 'left' },
      { id: 'co-outer-wing', tx: 942, ty: 424, lx: 1005, ly: 482, text: 'OUTER WING', align: 'left' },
    ];

    for (const co of callouts) {
      shapes.push({
        id: co.id,
        type: 'callout',
        tx: co.tx,
        ty: co.ty,
        lx: co.lx,
        ly: co.ly,
        label: co.text,
        align: co.align,
        marker: 'dot',
        stroke: ink,
        strokeWidth: 0.95,
        fontSize: 9.5,
      });
    }
  }

  return {
    title: overrides?.title || 'FIG. 2 CUTAWAY OF AIRCRAFT STRUCTURE',
    subtitle: 'PROJECT 1794 · TECHNICAL BLUEPRINT',
    coordSystem: 'screen',
    style,
    isBlueprint: true,
    titleBlock: {
      figure: 'FIG. 2 CUTAWAY OF AIRCRAFT STRUCTURE',
      code: 'PROJECT 1794',
      scale: 'SCALE 1:24',
      revision: 'REV A · SHEET 1 OF 1',
      stamp: 'DECLASSIFIED',
    },
    showGrid: false,
    showAxes: false,
    showLabels: true,
    background: paperFill,
    viewBox: [0, 0, 1200, 740],
    shapes,
  };
}

export function parseShape2DPayload(raw: string): Shape2DSpec | null {
  const input = String(raw || '').trim();
  if (!input) return null;

  // Direct SVG string fallback
  if (/<svg[\s>]/i.test(input) && !input.startsWith('{')) {
    const svgInfo = sanitizeRawSvg(input);
    if (!svgInfo) return null;
    return {
      title: '2D Drawing (SVG)',
      coordSystem: 'screen',
      showGrid: false,
      showAxes: false,
      showLabels: true,
      shapes: [],
      rawSvg: svgInfo.sanitizedSvg,
      rawSvgInner: svgInfo.innerContent,
      rawSvgViewBox: svgInfo.viewBox,
      viewBox: svgInfo.viewBox,
    };
  }

  let parsed: any = null;
  const cleaned = repairShapeJsonText(input);
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch {
        return null;
      }
    } else {
      return null;
    }
  }

  if (!parsed || typeof parsed !== 'object') return null;

  const rawStyleStr = String(parsed.style || parsed.theme || parsed.sheetStyle || '').toLowerCase();
  const parsedStyle: Shape2DBackgroundStyle | undefined =
    rawStyleStr === 'blueprint_paper' || rawStyleStr === 'paper' || rawStyleStr === 'drafting'
      ? 'blueprint_paper'
      : rawStyleStr === 'blueprint_cyan' || rawStyleStr === 'blueprint' || rawStyleStr === 'cyan'
        ? 'blueprint_cyan'
        : rawStyleStr === 'default'
          ? 'default'
          : undefined;

  const parsedPreset = String(parsed.preset || parsed.blueprintPreset || '').toLowerCase();
  if (
    parsedPreset === 'radial_aircraft_cutaway' ||
    parsedPreset === 'project_1794' ||
    parsedPreset === 'aircraft_cutaway'
  ) {
    return createBlueprintPreset('radial_aircraft_cutaway', {
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : undefined,
      style: parsedStyle || 'blueprint_paper',
    });
  }

  const parsedTitleBlock: Shape2DTitleBlock | undefined =
    parsed.titleBlock && typeof parsed.titleBlock === 'object'
      ? {
          figure: typeof parsed.titleBlock.figure === 'string' ? parsed.titleBlock.figure : undefined,
          code: typeof parsed.titleBlock.code === 'string' ? parsed.titleBlock.code : undefined,
          scale: typeof parsed.titleBlock.scale === 'string' ? parsed.titleBlock.scale : undefined,
          revision: typeof parsed.titleBlock.revision === 'string' ? parsed.titleBlock.revision : undefined,
          stamp: typeof parsed.titleBlock.stamp === 'string' ? parsed.titleBlock.stamp : undefined,
        }
      : undefined;

  const isBlueprint = Boolean(
    parsedStyle === 'blueprint_paper' ||
      parsedStyle === 'blueprint_cyan' ||
      parsedTitleBlock ||
      parsed.type === 'blueprint' ||
      parsed.isBlueprint
  );

  if (typeof parsed.svg === 'string' && /<svg[\s>]/i.test(parsed.svg)) {
    const svgInfo = sanitizeRawSvg(parsed.svg);
    if (svgInfo) {
      return {
        title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : '2D Drawing (SVG)',
        subtitle: typeof parsed.subtitle === 'string' ? parsed.subtitle.trim() : undefined,
        coordSystem: 'screen',
        style: parsedStyle || (isBlueprint ? 'blueprint_paper' : undefined),
        isBlueprint,
        titleBlock: parsedTitleBlock,
        showGrid: Boolean(parsed.showGrid),
        showAxes: Boolean(parsed.showAxes),
        showLabels: parsed.showLabels !== false,
        unit: typeof parsed.unit === 'string' ? parsed.unit : undefined,
        background:
          typeof parsed.background === 'string'
            ? parsed.background
            : parsedStyle === 'blueprint_paper'
              ? '#fcfbf7'
              : parsedStyle === 'blueprint_cyan'
                ? '#08203e'
                : undefined,
        shapes: [],
        rawSvg: svgInfo.sanitizedSvg,
        rawSvgInner: svgInfo.innerContent,
        rawSvgViewBox: svgInfo.viewBox,
        viewBox: svgInfo.viewBox,
      };
    }
  }

  const defaultInk =
    parsedStyle === 'blueprint_paper'
      ? '#18181b'
      : parsedStyle === 'blueprint_cyan'
        ? '#e0f2fe'
        : undefined;

  const rawList = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.shapes)
      ? parsed.shapes
      : Array.isArray(parsed.elements)
        ? parsed.elements
        : Array.isArray(parsed.primitives)
          ? parsed.primitives
          : Array.isArray(parsed.items)
            ? parsed.items
            : Array.isArray(parsed.objects)
              ? parsed.objects
              : Array.isArray(parsed.parts)
                ? parsed.parts
                : [];

  const shapes: Shape2DPrimitive[] = rawList
    .filter((item: unknown): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => normalizePrimitive(item, idx, defaultInk));

  if (shapes.length === 0) return null;

  const coordSystem: Shape2DCoordSystem =
    parsed.coordSystem === 'screen' || parsed.coordinateSystem === 'screen' || isBlueprint
      ? 'screen'
      : 'cartesian';

  let explicitViewBox: [number, number, number, number] | undefined;
  if (Array.isArray(parsed.viewBox) && parsed.viewBox.length === 4) {
    const nums = parsed.viewBox.map(Number);
    if (nums.every(Number.isFinite) && nums[2] > 0 && nums[3] > 0) {
      explicitViewBox = [nums[0], nums[1], nums[2], nums[3]];
    }
  }

  return {
    title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : isBlueprint ? 'Technical Blueprint' : '2D Geometry',
    subtitle: typeof parsed.subtitle === 'string' && parsed.subtitle.trim() ? parsed.subtitle.trim() : undefined,
    coordSystem,
    style: parsedStyle,
    isBlueprint,
    titleBlock: parsedTitleBlock,
    showGrid: parsed.showGrid !== undefined ? Boolean(parsed.showGrid) : coordSystem === 'cartesian' && !isBlueprint,
    showAxes: parsed.showAxes !== undefined ? Boolean(parsed.showAxes) : coordSystem === 'cartesian' && !isBlueprint,
    showLabels: parsed.showLabels !== undefined ? Boolean(parsed.showLabels) : true,
    unit: typeof parsed.unit === 'string' && parsed.unit.trim() ? parsed.unit.trim() : undefined,
    background:
      typeof parsed.background === 'string'
        ? parsed.background
        : parsedStyle === 'blueprint_paper'
          ? '#fcfbf7'
          : parsedStyle === 'blueprint_cyan'
            ? '#08203e'
            : undefined,
    viewBox: explicitViewBox,
    shapes,
  };
}

function parseSvgPathNumbers(d: string): Array<[number, number]> {
  const pts: Array<[number, number]> = [];
  const nums = (d.match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter(Number.isFinite);
  for (let i = 0; i + 1 < nums.length; i += 2) {
    pts.push([nums[i], nums[i + 1]]);
  }
  return pts;
}

export function computeShape2DBounds(spec: Shape2DSpec): Shape2DBounds {
  if (spec.rawSvgViewBox) {
    const [vx, vy, vw, vh] = spec.rawSvgViewBox;
    return { minX: vx, minY: vy, maxX: vx + vw, maxY: vy + vh, width: vw, height: vh };
  }
  if (spec.viewBox) {
    const [vx, vy, vw, vh] = spec.viewBox;
    return { minX: vx, minY: vy, maxX: vx + vw, maxY: vy + vh, width: vw, height: vh };
  }

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const expand = (x: number, y: number) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (const s of spec.shapes) {
    switch (s.type) {
      case 'circle': {
        const cx = s.cx ?? s.x ?? 0;
        const cy = s.cy ?? s.y ?? 0;
        const r = Math.abs(s.r ?? 2);
        expand(cx - r, cy - r);
        expand(cx + r, cy + r);
        break;
      }
      case 'ellipse': {
        const cx = s.cx ?? s.x ?? 0;
        const cy = s.cy ?? s.y ?? 0;
        const rx = Math.abs(s.rx ?? s.r ?? 3);
        const ry = Math.abs(s.ry ?? s.r ?? 2);
        expand(cx - rx, cy - ry);
        expand(cx + rx, cy + ry);
        break;
      }
      case 'rect':
      case 'square': {
        const x = s.x ?? 0;
        const y = s.y ?? 0;
        const w = Math.abs(s.width ?? 4);
        const h = Math.abs(s.height ?? (s.type === 'square' ? w : 3));
        expand(x, y);
        expand(x + w, y + h);
        break;
      }
      case 'polygon':
      case 'triangle':
      case 'polyline':
      case 'regular_polygon':
      case 'star': {
        for (const pt of s.points || []) {
          expand(pt[0], pt[1]);
        }
        break;
      }
      case 'line':
      case 'segment':
      case 'ray':
      case 'arrow':
      case 'vector': {
        expand(s.x1 ?? 0, s.y1 ?? 0);
        expand(s.x2 ?? 3, s.y2 ?? 2);
        break;
      }
      case 'arc': {
        const cx = s.cx ?? s.x ?? 0;
        const cy = s.cy ?? s.y ?? 0;
        const r = Math.abs(s.r ?? 2);
        expand(cx - r, cy - r);
        expand(cx + r, cy + r);
        break;
      }
      case 'angle':
      case 'right_angle': {
        if (s.vertex) expand(s.vertex[0], s.vertex[1]);
        if (s.p1) expand(s.p1[0], s.p1[1]);
        if (s.p2) expand(s.p2[0], s.p2[1]);
        if (s.cx !== undefined && s.cy !== undefined) {
          const r = Math.abs(s.r ?? 1);
          expand(s.cx - r, s.cy - r);
          expand(s.cx + r, s.cy + r);
        }
        break;
      }
      case 'point':
      case 'text': {
        expand(s.x ?? s.cx ?? 0, s.y ?? s.cy ?? 0);
        break;
      }
      case 'callout': {
        if (s.tx !== undefined && s.ty !== undefined) expand(s.tx, s.ty);
        if (s.ex !== undefined && s.ey !== undefined) expand(s.ex, s.ey);
        if (s.lx !== undefined && s.ly !== undefined) expand(s.lx, s.ly);
        break;
      }
      case 'dimension': {
        expand(s.x1 ?? 0, s.y1 ?? 0);
        expand(s.x2 ?? 4, s.y2 ?? 0);
        break;
      }
      case 'radial_vents': {
        const cx = s.cx ?? 0;
        const cy = s.cy ?? 0;
        const r = Math.abs(s.outerR ?? s.r ?? 5);
        const tr = Math.abs(s.tiltRatio ?? 1);
        expand(cx - r, cy - r * tr);
        expand(cx + r, cy + r * tr);
        break;
      }
      case 'path': {
        if (s.d) {
          for (const [px, py] of parseSvgPathNumbers(s.d)) {
            expand(px, py);
          }
        }
        break;
      }
    }
  }

  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { minX: -5, minY: -4, maxX: 5, maxY: 4, width: 10, height: 8 };
  }

  const rawW = Math.max(1, maxX - minX);
  const rawH = Math.max(1, maxY - minY);
  const padX = Math.max(0.8, rawW * 0.16);
  const padY = Math.max(0.8, rawH * 0.16);

  const bx0 = minX - padX;
  const by0 = minY - padY;
  const bx1 = maxX + padX;
  const by1 = maxY + padY;

  return {
    minX: bx0,
    minY: by0,
    maxX: bx1,
    maxY: by1,
    width: bx1 - bx0,
    height: by1 - by0,
  };
}

export function computeShape2DSummary(spec: Shape2DSpec): Shape2DGeometrySummary {
  if (spec.isBlueprint) {
    return {
      primitiveCount: spec.shapes.length,
    };
  }
  const closedShapes = spec.shapes.filter((s) =>
    ['circle', 'ellipse', 'rect', 'square', 'polygon', 'triangle', 'regular_polygon', 'star'].includes(s.type)
  );

  let totalArea = 0;
  let totalPerimeter = 0;
  let hasMeasurements = false;

  for (const s of closedShapes) {
    if (s.type === 'circle') {
      const r = Math.abs(s.r ?? 2);
      totalArea += Math.PI * r * r;
      totalPerimeter += 2 * Math.PI * r;
      hasMeasurements = true;
    } else if (s.type === 'ellipse') {
      const rx = Math.abs(s.rx ?? s.r ?? 3);
      const ry = Math.abs(s.ry ?? s.r ?? 2);
      totalArea += Math.PI * rx * ry;
      // Ramanujan approximation
      const h = ((rx - ry) * (rx - ry)) / ((rx + ry) * (rx + ry));
      totalPerimeter += Math.PI * (rx + ry) * (1 + (3 * h) / (10 + Math.sqrt(4 - 3 * h)));
      hasMeasurements = true;
    } else if (s.type === 'rect' || s.type === 'square') {
      const w = Math.abs(s.width ?? 4);
      const h = Math.abs(s.height ?? (s.type === 'square' ? w : 3));
      totalArea += w * h;
      totalPerimeter += 2 * (w + h);
      hasMeasurements = true;
    } else if (s.points && s.points.length >= 3 && s.closed !== false) {
      const metrics = computePolygonAreaAndPerimeter(s.points);
      totalArea += metrics.area;
      totalPerimeter += metrics.perimeter;
      hasMeasurements = true;
    }
  }

  return {
    primitiveCount: spec.shapes.length,
    totalArea: hasMeasurements ? Number(totalArea.toFixed(2)) : undefined,
    totalPerimeter: hasMeasurements ? Number(totalPerimeter.toFixed(2)) : undefined,
  };
}
