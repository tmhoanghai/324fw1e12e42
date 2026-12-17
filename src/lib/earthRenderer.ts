// Real Online Earth Photo Loader + 3D Spherical Shading & Atmosphere Renderer
// Loads NASA / Wikimedia / Three.js public-domain Earth imagery with automatic
// procedural Blue Marble fallback so Earth renders cleanly offline or behind strict CSP/CORS.

export const EARTH_ONLINE_TEXTURE_URLS = [
  'https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/planets/earth_atmos_2048.jpg',
  'https://upload.wikimedia.org/wikipedia/commons/thumb/c/cb/The_Blue_Marble_%28remastered%29.jpg/640px-The_Blue_Marble_%28remastered%29.jpg',
];

type EarthSource =
  | { kind: 'equirect'; img: HTMLImageElement }
  | { kind: 'globe'; img: HTMLImageElement }
  | { kind: 'fallback'; canvas: HTMLCanvasElement };

let cachedSource: EarthSource | null = null;
let loadStarted = false;

function createFallbackEarthCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  // Deep ocean gradient
  const ocean = ctx.createLinearGradient(0, 0, 0, h);
  ocean.addColorStop(0, '#0f3c75');
  ocean.addColorStop(0.5, '#0b4f8c');
  ocean.addColorStop(1, '#0d3b6e');
  ctx.fillStyle = ocean;
  ctx.fillRect(0, 0, w, h);

  // Stylized realistic continental landmasses (equirectangular layout)
  const drawPoly = (pts: Array<[number, number]>, color: string) => {
    ctx.beginPath();
    pts.forEach(([x, y], idx) => {
      if (idx === 0) ctx.moveTo(x * w, y * h);
      else ctx.lineTo(x * w, y * h);
    });
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };

  // North & South America
  drawPoly(
    [
      [0.14, 0.18], [0.27, 0.16], [0.30, 0.28], [0.25, 0.37],
      [0.22, 0.44], [0.19, 0.42], [0.15, 0.30],
    ],
    '#2f6d3b'
  );
  drawPoly(
    [
      [0.25, 0.48], [0.33, 0.54], [0.35, 0.65], [0.30, 0.80],
      [0.26, 0.84], [0.24, 0.66], [0.22, 0.53],
    ],
    '#347841'
  );
  // Europe + Africa
  drawPoly(
    [
      [0.45, 0.18], [0.56, 0.17], [0.58, 0.31], [0.47, 0.34], [0.44, 0.27],
    ],
    '#3b7644'
  );
  drawPoly(
    [
      [0.46, 0.37], [0.58, 0.38], [0.62, 0.49], [0.57, 0.67],
      [0.52, 0.74], [0.48, 0.60], [0.44, 0.47],
    ],
    '#8c824c'
  );
  // Asia + Australia
  drawPoly(
    [
      [0.58, 0.17], [0.82, 0.19], [0.87, 0.33], [0.78, 0.46],
      [0.68, 0.44], [0.60, 0.35],
    ],
    '#3a7445'
  );
  drawPoly(
    [
      [0.78, 0.61], [0.87, 0.61], [0.88, 0.72], [0.79, 0.73],
    ],
    '#9a6f44'
  );

  // Polar ice caps
  ctx.fillStyle = 'rgba(241, 245, 249, 0.9)';
  ctx.fillRect(0, 0, w, 14);
  ctx.fillRect(0, h - 16, w, 16);

  // Cloud swirls
  ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
  for (let i = 0; i < 28; i++) {
    const cx = ((i * 83) % w);
    const cy = 26 + ((i * 47) % (h - 52));
    ctx.beginPath();
    ctx.ellipse(cx, cy, 24 + (i % 4) * 10, 5 + (i % 3) * 2, (i % 5) * 0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  return c;
}

export function ensureEarthTextureLoaded(): EarthSource | null {
  if (typeof window === 'undefined') return null;
  if (cachedSource && cachedSource.kind !== 'fallback') return cachedSource;
  if (loadStarted) return cachedSource;
  loadStarted = true;

  const fallbackCanvas = createFallbackEarthCanvas();
  if (fallbackCanvas) {
    cachedSource = { kind: 'fallback', canvas: fallbackCanvas };
  }

  const tryUrl = (idx: number) => {
    if (idx >= EARTH_ONLINE_TEXTURE_URLS.length) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.referrerPolicy = 'no-referrer';
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        const isEquirect = img.naturalWidth > img.naturalHeight * 1.4;
        cachedSource = { kind: isEquirect ? 'equirect' : 'globe', img };
      }
    };
    img.onerror = () => {
      tryUrl(idx + 1);
    };
    img.src = EARTH_ONLINE_TEXTURE_URLS[idx];
  };

  tryUrl(0);
  return cachedSource;
}

export function drawEarthSphere(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  radius: number,
  rotationPhase = 0
): void {
  const r = Math.max(4, radius);
  const src = ensureEarthTextureLoaded();

  ctx.save();
  // Atmospheric Rayleigh halo
  const halo = ctx.createRadialGradient(sx, sy, r * 0.85, sx, sy, r * 1.38);
  halo.addColorStop(0, 'rgba(56, 189, 248, 0.36)');
  halo.addColorStop(0.65, 'rgba(59, 130, 246, 0.14)');
  halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.beginPath();
  ctx.arc(sx, sy, r * 1.38, 0, Math.PI * 2);
  ctx.fillStyle = halo;
  ctx.fill();

  // Clip spherical disc
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = '#0c3a66';
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);

  if (src) {
    const spin = ((rotationPhase * 0.08) % 1 + 1) % 1;
    if (src.kind === 'equirect') {
      const mapW = r * 4;
      const mapH = r * 2;
      const offsetX = sx - r - spin * mapW * 0.5;
      ctx.drawImage(src.img, offsetX, sy - r, mapW, mapH);
      ctx.drawImage(src.img, offsetX + mapW, sy - r, mapW, mapH);
    } else if (src.kind === 'globe') {
      ctx.drawImage(src.img, sx - r * 1.06, sy - r * 1.06, r * 2.12, r * 2.12);
    } else {
      const mapW = r * 4;
      const mapH = r * 2;
      const offsetX = sx - r - spin * mapW * 0.5;
      ctx.drawImage(src.canvas, offsetX, sy - r, mapW, mapH);
      ctx.drawImage(src.canvas, offsetX + mapW, sy - r, mapW, mapH);
    }
  }

  // Spherical 3D lighting + day/night terminator
  const shade = ctx.createRadialGradient(
    sx - r * 0.36,
    sy - r * 0.34,
    r * 0.12,
    sx + r * 0.15,
    sy + r * 0.18,
    r * 1.18
  );
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
  shade.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(0.84, 'rgba(2, 6, 23, 0.56)');
  shade.addColorStop(1, 'rgba(2, 6, 23, 0.88)');
  ctx.fillStyle = shade;
  ctx.fillRect(sx - r, sy - r, r * 2, r * 2);

  // Subtle limb blue rim inside sphere
  ctx.beginPath();
  ctx.arc(sx, sy, r - 0.5, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.42)';
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.stroke();

  ctx.restore();
}
