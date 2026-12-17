import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { BlackHolePhase } from '../types';

// --- MatrixRain ---
export const MatrixRain: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;

    const fontSize = 14;
    const columns = Math.floor(width / fontSize);
    const drops: number[] = new Array(columns).fill(1);
    const chars = '01';

    const draw = () => {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.05)';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#0F0';
      ctx.font = `${fontSize}px monospace`;

      for (let i = 0; i < drops.length; i++) {
        const text = chars.charAt(Math.floor(Math.random() * chars.length));
        ctx.fillText(text, i * fontSize, drops[i] * fontSize);
        if (drops[i] * fontSize > height && Math.random() > 0.975) {
          drops[i] = 0;
        }
        drops[i]++;
      }
    };

    let lastFrameTime = 0;
    const animate = (time: number) => {
      if (!document.hidden && time - lastFrameTime > 33) {
        draw();
        lastFrameTime = time;
      }
      animationFrameId = requestAnimationFrame(animate);
    };

    let animationFrameId = requestAnimationFrame(animate);

    const handleResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
    };

    window.addEventListener('resize', handleResize);
    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return <canvas ref={canvasRef} className="fixed inset-0 pointer-events-none z-0 opacity-40" />;
};

// --- GalaxyBackground ---
interface GalaxyBackgroundProps {
  scrollOffset?: number;
  isWarping?: boolean;
  isBlackHoleActive?: boolean;
  isShrinking?: boolean;
  isExploding?: boolean;
  accretionIntensity?: number;
  supernovaTrigger?: number;
  blackHoleAnchor?: { x: number; y: number } | null;
  blackHolePhase?: BlackHolePhase;
  onAllStarsConsumed?: () => void;
  isThinking?: boolean;
  isAssistantResponding?: boolean;
  lite?: boolean;
}

interface ShootingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
}

interface TrailDustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface ConstellationDef {
  name: string;
  points: [number, number][];
  edges: [number, number][];
  accentIndex?: number;
}

const SKY_CONSTELLATIONS: ConstellationDef[] = [
  {
    // Ursa Major (Big Dipper)
    name: 'Ursa Major',
    points: [
      [7, 15], [12, 13.5], [16.5, 16], [20.5, 19],
      [25.5, 17.5], [26.5, 23], [21.5, 24],
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]],
    accentIndex: 3,
  },
  {
    // Cassiopeia
    name: 'Cassiopeia',
    points: [[39, 9], [43, 14.5], [47.5, 10], [52, 15], [56, 9.5]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
    accentIndex: 2,
  },
  {
    // Orion
    name: 'Orion',
    points: [
      [73, 13], [81, 14.5], // shoulders
      [75, 22.5], [77.5, 22], [80, 21.5], // belt
      [73.5, 31], [82.5, 30], // feet
    ],
    edges: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]],
    accentIndex: 0,
  },
  {
    // Cygnus (Northern Cross)
    name: 'Cygnus',
    points: [[32, 33], [36, 38.5], [40, 44], [44, 49.5], [30.5, 42.5], [42, 35]],
    edges: [[0, 1], [1, 2], [2, 3], [4, 1], [1, 5]],
    accentIndex: 1,
  },
  {
    // Lyra
    name: 'Lyra',
    points: [[11, 49], [14.5, 52.5], [13.5, 58.5], [9.5, 57.5], [10.5, 52]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1], [4, 0]],
    accentIndex: 0,
  },
  {
    // Scorpius
    name: 'Scorpius',
    points: [
      [66, 54], [70, 56.5], [74, 60.5], [75.5, 67],
      [73.5, 73.5], [77, 77], [80.5, 74],
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6]],
    accentIndex: 1,
  },
  {
    // Pegasus Square
    name: 'Pegasus',
    points: [[47, 67], [55, 65], [57, 74], [49, 76]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 0]],
    accentIndex: 1,
  },
];

const STAR_TINTS = ['#ffffff', '#ffffff', '#dbeafe', '#e0e7ff', '#f3e8ff', '#fef3c7'];

export const GalaxyBackground: React.FC<GalaxyBackgroundProps> = ({
  isWarping = false,
  isBlackHoleActive = false,
  isShrinking = false,
  isExploding = false,
  supernovaTrigger = 0,
  blackHoleAnchor = null,
  blackHolePhase = 'idle',
  onAllStarsConsumed,
  isThinking = false,
  lite = false,
}) => {
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [mouseVelocity, setMouseVelocity] = useState(0);
  const lastMousePos = useRef({ x: 0, y: 0 });
  const [activeConstellations, setActiveConstellations] = useState<string[]>([]);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const blackHoleWebglCanvasRef = useRef<HTMLCanvasElement>(null);
  const blackHoleCanvasRef = useRef<HTMLCanvasElement>(null);
  const particlesRef = useRef<TrailDustParticle[]>([]);
  const shootingParticlesRef = useRef<ShootingParticle[]>([]);
  const constellationIdxRef = useRef(0);
  const anchorRef = useRef<{ x: number; y: number } | null>(blackHoleAnchor);
  anchorRef.current = blackHoleAnchor;
  const phaseRef = useRef<BlackHolePhase>(blackHolePhase);
  phaseRef.current = blackHolePhase;
  const isShrinkingRef = useRef<boolean>(isShrinking);
  isShrinkingRef.current = isShrinking;
  const isExplodingRef = useRef<boolean>(isExploding);
  isExplodingRef.current = isExploding;
  const blackHoleSessionActive = isBlackHoleActive || isShrinking || isExploding;
  const suppressSkyRef = useRef<boolean>(blackHoleSessionActive);
  suppressSkyRef.current = blackHoleSessionActive;
  const onAllStarsConsumedRef = useRef(onAllStarsConsumed);
  onAllStarsConsumedRef.current = onAllStarsConsumed;

  // Staged sky reveal: starts pitch dark ('black') -> stars sprout slowly ('stars') -> cosmic blue fades in ('blue')
  const [skyPhase, setSkyPhase] = useState<'black' | 'stars' | 'blue'>('black');
  const prevBlackHoleSessionRef = useRef<boolean>(blackHoleSessionActive);

  useEffect(() => {
    if (blackHoleSessionActive) {
      prevBlackHoleSessionRef.current = true;
      setSkyPhase('black');
      return;
    }

    const wasActive = prevBlackHoleSessionRef.current;
    prevBlackHoleSessionRef.current = false;

    setSkyPhase('black');
    const starDelayMs = wasActive ? 220 : 120;
    const blueDelayMs = wasActive ? 2800 : 2400;

    const starTimer = setTimeout(() => {
      setSkyPhase('stars');
    }, starDelayMs);

    const blueTimer = setTimeout(() => {
      setSkyPhase('blue');
    }, blueDelayMs);

    return () => {
      clearTimeout(starTimer);
      clearTimeout(blueTimer);
    };
  }, [blackHoleSessionActive]);

  const stars = useMemo(() => {
    const count = lite ? 120 : 240;
    return [...Array(count)].map((_, i) => {
      const normalizedIdx = ((i * 73) % count) / count;
      const appearDelay = Number((0.15 + normalizedIdx * 4.2 + Math.random() * 0.45).toFixed(2));
      const appearDuration = Number((1.65 + Math.random() * 1.1).toFixed(2));
      return {
        id: i,
        left: Math.random() * 100,
        top: Math.random() * 100,
        size: i % 11 === 0 ? Math.random() * 1.6 + 2.0 : Math.random() * 1.9 + 0.8,
        duration: Math.random() * 3.2 + 1.6,
        delay: Math.random() * 5,
        appearDelay,
        appearDuration,
        depth: Math.random() * 0.5 + 0.1,
        brightness: i % 7 === 0 ? 0.95 : Math.random() * 0.65 + 0.25,
        color: STAR_TINTS[i % STAR_TINTS.length],
      };
    });
  }, [lite]);

  const isBlueSkyRef = useRef<boolean>(false);
  isBlueSkyRef.current = !blackHoleSessionActive && skyPhase === 'blue';

  // Occasional constellations: fade in briefly every once in a while, then fade out
  useEffect(() => {
    let hideTimeout: ReturnType<typeof setTimeout> | undefined;
    let nextTimeout: ReturnType<typeof setTimeout> | undefined;
    let cancelled = false;

    const triggerConstellationAppearance = () => {
      if (cancelled) return;
      if (!document.hidden && isBlueSkyRef.current) {
        const idxA = constellationIdxRef.current % SKY_CONSTELLATIONS.length;
        constellationIdxRef.current += 1;
        const pickTwo = Math.random() > 0.55;
        const picked = pickTwo
          ? [
              SKY_CONSTELLATIONS[idxA].name,
              SKY_CONSTELLATIONS[(idxA + 3) % SKY_CONSTELLATIONS.length].name,
            ]
          : [SKY_CONSTELLATIONS[idxA].name];

        setActiveConstellations(picked);
        hideTimeout = setTimeout(() => {
          if (!cancelled) setActiveConstellations([]);
        }, 6200);
      }

      const waitMs = 12500 + Math.random() * 6500;
      nextTimeout = setTimeout(triggerConstellationAppearance, waitMs);
    };

    const initialTimer = setTimeout(triggerConstellationAppearance, 4200);

    return () => {
      cancelled = true;
      clearTimeout(initialTimer);
      if (hideTimeout) clearTimeout(hideTimeout);
      if (nextTimeout) clearTimeout(nextTimeout);
    };
  }, []);

  // Occasional shooting star particles crossing all the way from one edge of the map to the opposite edge
  useEffect(() => {
    const spawnCrossMapParticle = () => {
      if (!isBlueSkyRef.current) return;
      const canvas = canvasRef.current;
      const w = canvas?.width || window.innerWidth || 1280;
      const h = canvas?.height || window.innerHeight || 720;

      const leftToRight = Math.random() < 0.5;
      const topEntry = Math.random() < 0.35;

      let startX: number;
      let startY: number;
      let endX: number;
      let endY: number;

      if (leftToRight) {
        startX = topEntry ? w * (0.05 + Math.random() * 0.3) : -12;
        startY = topEntry ? -12 : h * (0.06 + Math.random() * 0.42);
        endX = w + 24;
        endY = Math.min(h + 24, startY + h * (0.28 + Math.random() * 0.42));
      } else {
        startX = topEntry ? w * (0.65 + Math.random() * 0.3) : w + 12;
        startY = topEntry ? -12 : h * (0.06 + Math.random() * 0.42);
        endX = -24;
        endY = Math.min(h + 24, startY + h * (0.28 + Math.random() * 0.42));
      }

      const dx = endX - startX;
      const dy = endY - startY;
      const dist = Math.hypot(dx, dy) || 1;
      const speed = Math.max(w, h) * (0.45 + Math.random() * 0.22); // crosses full map in ~1.5-2.2s

      shootingParticlesRef.current.push({
        x: startX,
        y: startY,
        vx: (dx / dist) * speed,
        vy: (dy / dist) * speed,
        size: lite ? 2.2 : 2.6,
        color: Math.random() > 0.35 ? '#e0f2fe' : '#f5d0fe',
      });
    };

    const initialTimer = setTimeout(spawnCrossMapParticle, 1200);
    const intervalMs = isThinking ? 2200 : lite ? 5200 : 3800;
    const starInterval = setInterval(() => {
      if (document.hidden) return;
      if (Math.random() < (isThinking ? 0.85 : 0.65)) {
        spawnCrossMapParticle();
      }
    }, intervalMs);

    return () => {
      clearTimeout(initialTimer);
      clearInterval(starInterval);
    };
  }, [isThinking, lite]);

  useEffect(() => {
    let lastTime = Date.now();
    let prevFrameTime = performance.now();
    let animationFrameId: number;
    let mouseRafId: number | null = null;
    let latestMouse = { x: 0, y: 0, velocity: 0 };
    let mouseTimeout: ReturnType<typeof setTimeout> | undefined;

    const handleMouseMove = (e: MouseEvent) => {
      if (lite) return;
      const now = Date.now();
      const dt = now - lastTime;
      const dx = e.clientX - lastMousePos.current.x;
      const dy = e.clientY - lastMousePos.current.y;
      const velocity = dt > 0 ? Math.sqrt(dx * dx + dy * dy) / dt : 0;

      if (Math.random() > 0.4) {
        particlesRef.current.push({
          x: e.clientX,
          y: e.clientY,
          vx: (Math.random() - 0.5) * 40,
          vy: (Math.random() - 0.5) * 40,
          life: 0.75,
          maxLife: 0.75,
          size: Math.random() * 1.8 + 0.9,
          color: Math.random() > 0.5 ? '#a855f7' : '#06b6d4',
        });
      }

      latestMouse = { x: e.clientX, y: e.clientY, velocity };
      lastMousePos.current = { x: e.clientX, y: e.clientY };
      lastTime = now;

      if (mouseRafId === null) {
        mouseRafId = requestAnimationFrame(() => {
          mouseRafId = null;
          setMousePos({ x: latestMouse.x, y: latestMouse.y });
          setMouseVelocity(latestMouse.velocity);
        });
      }

      if (mouseTimeout) clearTimeout(mouseTimeout);
      mouseTimeout = setTimeout(() => {
        setMouseVelocity(0);
      }, 100);
    };

    const renderCanvas = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - prevFrameTime) / 1000));
      prevFrameTime = now;

      const canvas = canvasRef.current;
      if (canvas && !document.hidden) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, canvas.width, canvas.height);

          if (suppressSkyRef.current) {
            shootingParticlesRef.current = [];
            particlesRef.current = [];
            animationFrameId = requestAnimationFrame(renderCanvas);
            return;
          }

          // Update & draw shooting star moving particles + micro-particle wake
          for (let i = shootingParticlesRef.current.length - 1; i >= 0; i--) {
            const s = shootingParticlesRef.current[i];
            s.x += s.vx * dt;
            s.y += s.vy * dt;

            // Emit subtle fading wake particles behind the moving particle
            particlesRef.current.push({
              x: s.x + (Math.random() - 0.5) * 2.5,
              y: s.y + (Math.random() - 0.5) * 2.5,
              vx: -s.vx * 0.04 + (Math.random() - 0.5) * 14,
              vy: -s.vy * 0.04 + (Math.random() - 0.5) * 14,
              life: 0.34,
              maxLife: 0.34,
              size: 1.0 + Math.random() * 1.1,
              color: s.color,
            });

            // Soft outer halo particle
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size * 2.6, 0, Math.PI * 2);
            ctx.fillStyle = s.color;
            ctx.globalAlpha = 0.25;
            ctx.fill();

            // Crisp bright moving particle core
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.globalAlpha = 1;
            ctx.fill();

            // Remove only after passing completely beyond the opposite edge of the map
            if (
              s.x < -40 ||
              s.x > canvas.width + 40 ||
              s.y < -40 ||
              s.y > canvas.height + 40
            ) {
              shootingParticlesRef.current.splice(i, 1);
            }
          }

          // Update & draw dust / wake particles
          for (let i = particlesRef.current.length - 1; i >= 0; i--) {
            const p = particlesRef.current[i];
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.life -= dt;

            if (p.life <= 0) {
              particlesRef.current.splice(i, 1);
            } else {
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
              ctx.fillStyle = p.color;
              ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
              ctx.fill();
            }
          }
          ctx.globalAlpha = 1;
        }
      }
      animationFrameId = requestAnimationFrame(renderCanvas);
    };

    const handleResize = () => {
      if (canvasRef.current) {
        canvasRef.current.width = window.innerWidth;
        canvasRef.current.height = window.innerHeight;
      }
    };

    if (!lite) {
      window.addEventListener('mousemove', handleMouseMove, { passive: true });
    }
    window.addEventListener('resize', handleResize, { passive: true });
    handleResize();
    animationFrameId = requestAnimationFrame(renderCanvas);

    return () => {
      if (!lite) {
        window.removeEventListener('mousemove', handleMouseMove);
      }
      window.removeEventListener('resize', handleResize);
      if (mouseTimeout) clearTimeout(mouseTimeout);
      if (mouseRafId !== null) cancelAnimationFrame(mouseRafId);
      cancelAnimationFrame(animationFrameId);
    };
  }, [lite]);

  const nearbyStars = useMemo(() => {
    if (lite || mouseVelocity > 0.8 || typeof window === 'undefined') return [];
    const innerWidth = window.innerWidth;
    const innerHeight = window.innerHeight;

    return stars
      .map(s => {
        const x = (s.left / 100) * innerWidth;
        const y = (s.top / 100) * innerHeight;
        const dx = x - mousePos.x;
        const dy = y - mousePos.y;
        const distSq = dx * dx + dy * dy;
        return { ...s, distSq, x, y };
      })
      .filter(s => s.distSq < 22500)
      .sort((a, b) => a.distSq - b.distSq)
      .slice(0, 6);
  }, [lite, mousePos.x, mousePos.y, mouseVelocity, stars]);

  const [isSupernova, setIsSupernova] = useState(false);

  useEffect(() => {
    if (supernovaTrigger > 0) {
      setIsSupernova(true);
      const id = setTimeout(() => setIsSupernova(false), 2400);
      return () => clearTimeout(id);
    }
  }, [supernovaTrigger]);

  // Interstellar Black Hole: WebGL 3D raymarched Gargantua (spawns tiny -> devours 100% stars -> collapses to 0 -> warm supernova)
  useEffect(() => {
    if (!blackHoleSessionActive) return;
    const canvas = blackHoleCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const webglCanvas = blackHoleWebglCanvasRef.current;
    const gl = webglCanvas
      ? (webglCanvas.getContext('webgl', {
          alpha: true,
          premultipliedAlpha: false,
          antialias: false,
          powerPreference: 'high-performance',
        }) as WebGLRenderingContext | null)
      : null;

    let glProgram: WebGLProgram | null = null;
    let glBuf: WebGLBuffer | null = null;
    let glVs: WebGLShader | null = null;
    let glFs: WebGLShader | null = null;
    let uResLoc: WebGLUniformLocation | null = null;
    let uTimeLoc: WebGLUniformLocation | null = null;
    let uCenterLoc: WebGLUniformLocation | null = null;
    let uScaleLoc: WebGLUniformLocation | null = null;
    let uFadeLoc: WebGLUniformLocation | null = null;
    let glReady = false;

    if (gl && webglCanvas) {
      const vsSource = `
        attribute vec2 aPos;
        void main() {
          gl_Position = vec4(aPos, 0.0, 1.0);
        }
      `;
      const fsSource = `
        precision highp float;

        uniform vec2 uRes;
        uniform float uTime;
        uniform vec2 uCenter;
        uniform float uScale;
        uniform float uFade;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 5; i++) {
            v += a * noise(p);
            p = rot * p * 2.03;
            a *= 0.5;
          }
          return v;
        }

        mat3 lookAt(vec3 ro, vec3 ta) {
          vec3 ww = normalize(ta - ro);
          vec3 uu = normalize(cross(ww, vec3(0.0, 1.0, 0.0)));
          vec3 vv = normalize(cross(uu, ww));
          return mat3(uu, vv, ww);
        }

        void main() {
          if (uFade <= 0.002) {
            gl_FragColor = vec4(0.0);
            return;
          }

          float minRes = min(uRes.x, uRes.y);
          vec2 uv = ((gl_FragCoord.xy - uCenter) / max(minRes, 1.0)) / max(uScale, 0.0001);

          vec3 ro = vec3(0.0, 1.35, 9.4);
          vec3 rd = normalize(lookAt(ro, vec3(0.0)) * vec3(uv, 1.55));

          float tilt = -0.18;
          float c = cos(tilt), s = sin(tilt);
          mat2 rotTilt = mat2(c, -s, s, c);
          ro.xy = rotTilt * ro.xy;
          rd.xy = rotTilt * rd.xy;

          float rs = 1.0;
          vec3 pos = ro;
          vec3 dir = rd;

          vec3 accum = vec3(0.0);
          float transmittance = 1.0;
          float minR = 1e9;
          bool hitHorizon = false;

          const int STEPS = 110;
          for (int i = 0; i < STEPS; i++) {
            float r = length(pos);
            minR = min(minR, r);

            if (r < rs * 0.98) {
              transmittance = 0.0;
              hitHorizon = true;
              break;
            }
            if (r > 35.0) break;

            float dt = clamp(r * 0.055, 0.015, 0.45);

            vec3 toCenter = -pos / r;
            float bend = (1.5 * rs * rs) / max(r * r * r, 0.001);
            dir = normalize(dir + toCenter * bend * dt);

            vec3 nextPos = pos + dir * dt;

            float posY0 = pos.y;
            float posY1 = nextPos.y;
            if (posY0 * posY1 <= 0.0 && abs(posY1 - posY0) > 1e-6) {
              float t = abs(posY0) / abs(posY1 - posY0);
              vec3 hit = mix(pos, nextPos, t);
              float rad = length(hit.xz);

              float innerR = rs * 1.45;
              float outerR = rs * 8.5;

              if (rad > innerR && rad < outerR) {
                float radialMask = smoothstep(innerR, innerR + 0.45, rad) *
                                   (1.0 - smoothstep(outerR * 0.45, outerR, rad));

                float angle = atan(hit.z, hit.x);
                float swirlAngle = angle + 6.5 / max(rad, 0.5) - uTime * (1.2 / (0.25 + rad * 0.15));

                vec2 diskCoord = vec2(rad * 1.6, swirlAngle * 2.5);
                float streak = fbm(diskCoord * vec2(1.4, 3.2) + vec2(-uTime * 0.4, 0.0));
                float fine = fbm(diskCoord * vec2(5.0, 8.0));

                float density = radialMask * (0.35 + 1.15 * streak) * (0.65 + 0.5 * fine);

                vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x));
                float doppler = dot(tangent, -dir) * 0.25;

                float temp = clamp(1.0 - (rad - innerR) / (outerR - innerR) + doppler, 0.0, 1.3);
                vec3 hotCol = vec3(1.0, 0.95, 0.85);
                vec3 midCol = vec3(1.0, 0.58, 0.22);
                vec3 coolCol = vec3(0.65, 0.18, 0.05);

                vec3 diskCol = mix(coolCol, midCol, smoothstep(0.0, 0.65, temp));
                diskCol = mix(diskCol, hotCol, smoothstep(0.65, 1.2, temp));
                diskCol *= (1.1 + doppler * 1.6) * 2.4;

                float alpha = clamp(density * 0.55, 0.0, 0.95);
                accum += transmittance * diskCol * alpha;
                transmittance *= (1.0 - alpha);
              }
            }

            float photonShell = exp(-pow((r - rs * 1.52) / (rs * 0.14), 2.0));
            float shellEmit = photonShell * dt * 0.42;
            accum += transmittance * vec3(1.0, 0.78, 0.52) * shellEmit;
            transmittance *= max(0.0, 1.0 - shellEmit * 0.85);

            pos = nextPos;
          }

          float rimGlow = exp(-max(minR - rs * 1.45, 0.0) * 2.2) * 0.22;
          accum += vec3(1.0, 0.65, 0.3) * rimGlow;

          accum = accum / (1.0 + accum * 0.65);
          accum = pow(max(accum, 0.0), vec3(1.0 / 2.2));

          float glowLum = clamp(max(max(accum.r, accum.g), accum.b) * 1.35, 0.0, 1.0);
          float finalAlpha = hitHorizon ? 1.0 : clamp(max(1.0 - transmittance, glowLum), 0.0, 1.0);

          vec3 outCol = finalAlpha > 0.001 ? accum / max(finalAlpha, 0.25) : vec3(0.0);

          gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), finalAlpha * uFade);
        }
      `;

      const compileShader = (type: number, src: string) => {
        const s = gl.createShader(type);
        if (!s) return null;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          gl.deleteShader(s);
          return null;
        }
        return s;
      };

      glVs = compileShader(gl.VERTEX_SHADER, vsSource);
      glFs = compileShader(gl.FRAGMENT_SHADER, fsSource);
      if (glVs && glFs) {
        glProgram = gl.createProgram();
        if (glProgram) {
          gl.attachShader(glProgram, glVs);
          gl.attachShader(glProgram, glFs);
          gl.linkProgram(glProgram);
          if (gl.getProgramParameter(glProgram, gl.LINK_STATUS)) {
            gl.useProgram(glProgram);
            glBuf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, glBuf);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
              gl.STATIC_DRAW
            );
            const aPos = gl.getAttribLocation(glProgram, 'aPos');
            gl.enableVertexAttribArray(aPos);
            gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
            uResLoc = gl.getUniformLocation(glProgram, 'uRes');
            uTimeLoc = gl.getUniformLocation(glProgram, 'uTime');
            uCenterLoc = gl.getUniformLocation(glProgram, 'uCenter');
            uScaleLoc = gl.getUniformLocation(glProgram, 'uScale');
            uFadeLoc = gl.getUniformLocation(glProgram, 'uFade');
            glReady = true;
          }
        }
      }
    }

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);
    let glDpr = Math.min(window.devicePixelRatio || 1, lite ? 0.85 : 1.25);

    const syncSizes = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      if (webglCanvas && glReady && gl) {
        glDpr = Math.min(window.devicePixelRatio || 1, lite ? 0.85 : 1.25);
        webglCanvas.width = Math.max(1, Math.floor(width * glDpr));
        webglCanvas.height = Math.max(1, Math.floor(height * glDpr));
        gl.viewport(0, 0, webglCanvas.width, webglCanvas.height);
      }
    };
    syncSizes();
    window.addEventListener('resize', syncSizes);

    interface SkyStarNode {
      x: number;
      y: number;
      prevX: number;
      prevY: number;
      vx: number;
      vy: number;
      size: number;
      alpha: number;
      color: string;
      eaten: boolean;
    }

    interface BurstParticle {
      x: number;
      y: number;
      vx: number;
      vy: number;
      life: number;
      maxLife: number;
      size: number;
      color: string;
    }

    const cxInit = anchorRef.current?.x ?? width / 2;
    const cyInit = anchorRef.current?.y ?? height / 2;
    const warmStarColors = ['#ffffff', '#fffbeb', '#fef3c7', '#fde68a', '#ffffff'];

    // Real sky stars mapped onto canvas for seamless suction into singularity
    const skyStars: SkyStarNode[] = stars.map((s) => {
      const sx = (s.left / 100) * width;
      const sy = (s.top / 100) * height;
      return {
        x: sx,
        y: sy,
        prevX: sx,
        prevY: sy,
        vx: 0,
        vy: 0,
        size: Math.max(1, s.size * 0.72),
        alpha: s.brightness,
        color: s.color === '#dbeafe' || s.color === '#e0e7ff' ? '#ffffff' : s.color,
        eaten: false,
      };
    });

    // Natural cluster near the spawn point so initial 30px suction immediately catches stars
    for (let i = 0; i < 18; i++) {
      const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.35;
      const dist = 14 + Math.random() * 74;
      const sx = cxInit + Math.cos(ang) * dist;
      const sy = cyInit + Math.sin(ang) * dist;
      skyStars.push({
        x: sx,
        y: sy,
        prevX: sx,
        prevY: sy,
        vx: 0,
        vy: 0,
        size: 1.0 + Math.random() * 1.4,
        alpha: 0.75 + Math.random() * 0.25,
        color: warmStarColors[i % warmStarColors.length],
        eaten: false,
      });
    }

    // Pure white/gold/amber/orange explosion streaks — strictly zero blue/cyan/green
    const burstColors = ['#ffffff', '#fffbeb', '#fef08a', '#fde047', '#fdba74', '#fb923c', '#f97316'];
    const burstCount = lite ? 120 : 220;
    const burstParticles: BurstParticle[] = Array.from({ length: burstCount }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 280 + Math.random() * 1080;
      const maxLife = 0.45 + Math.random() * 0.55;
      return {
        x: cxInit,
        y: cyInit,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: maxLife,
        maxLife,
        size: 1.6 + Math.random() * 2.8,
        color: burstColors[Math.floor(Math.random() * burstColors.length)],
      };
    });

    let eatenStarsCount = 0;
    let allStarsSignaled = false;
    let pullRadius = 30; // Starts at 30px, grows +20px per 5 stars eaten
    let smoothCoreR = 2.0; // Starts tiny ("ban đầu kh có gì, nhỏ")
    let shrinkStartTime: number | null = null;
    let shrinkBaseCoreR = 0;
    let explodeStartTime: number | null = null;
    const startTime = performance.now();
    let prevTime = startTime;
    let rafId = 0;

    // Draw tight rotating plasma swirl arcs hugging close around the black hole (NO dot particles)
    const drawAccretionPlaneHalf = (
      isFront: boolean,
      coreR: number,
      spinAngle: number,
      haloIntensity: number
    ) => {
      ctx.save();
      ctx.beginPath();
      if (isFront) {
        ctx.rect(-coreR * 3.0, 0, coreR * 6.0, coreR * 3.0);
      } else {
        ctx.rect(-coreR * 3.0, -coreR * 3.0, coreR * 6.0, coreR * 3.0);
      }
      ctx.clip();

      // Tight warm accretion disk glow hugging close to the event horizon
      const outerR = coreR * 2.12;
      const diskGrad = ctx.createRadialGradient(0, 0, coreR * 1.0, 0, 0, outerR);
      diskGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * haloIntensity).toFixed(2)})`);
      diskGrad.addColorStop(0.28, `rgba(254, 240, 138, ${(0.82 * haloIntensity).toFixed(2)})`);
      diskGrad.addColorStop(0.62, `rgba(251, 146, 60, ${(0.48 * haloIntensity).toFixed(2)})`);
      diskGrad.addColorStop(0.88, `rgba(234, 88, 12, ${(0.14 * haloIntensity).toFixed(2)})`);
      diskGrad.addColorStop(1, 'rgba(234, 88, 12, 0)');
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.fillStyle = diskGrad;
      ctx.fill();

      // Asymmetric rotating plasma hotspot lobe so spin direction is unmistakable
      ctx.save();
      ctx.rotate(spinAngle * 1.15);
      const lobeGrad = ctx.createRadialGradient(coreR * 1.32, 0, coreR * 0.08, coreR * 1.32, 0, coreR * 0.88);
      lobeGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * haloIntensity).toFixed(2)})`);
      lobeGrad.addColorStop(0.42, `rgba(254, 240, 138, ${(0.62 * haloIntensity).toFixed(2)})`);
      lobeGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.beginPath();
      ctx.arc(coreR * 1.32, 0, coreR * 0.88, 0, Math.PI * 2);
      ctx.fillStyle = lobeGrad;
      ctx.fill();
      ctx.restore();

      // Differential-speed rotating swirling plasma filaments attached close to the disk
      const bands = [
        { r: coreR * 1.12, w: coreR * 0.16, span: 1.55, speed: 1.65, offset: 0.0, c: `rgba(255, 255, 255, ${(0.96 * haloIntensity).toFixed(2)})` },
        { r: coreR * 1.24, w: coreR * 0.18, span: 1.35, speed: 1.45, offset: 2.3, c: `rgba(255, 251, 235, ${(0.9 * haloIntensity).toFixed(2)})` },
        { r: coreR * 1.4, w: coreR * 0.22, span: 1.65, speed: 1.2, offset: 1.1, c: `rgba(254, 240, 138, ${(0.84 * haloIntensity).toFixed(2)})` },
        { r: coreR * 1.58, w: coreR * 0.22, span: 1.45, speed: 1.0, offset: 3.9, c: `rgba(251, 191, 36, ${(0.7 * haloIntensity).toFixed(2)})` },
        { r: coreR * 1.76, w: coreR * 0.2, span: 1.3, speed: 0.84, offset: 5.0, c: `rgba(249, 115, 22, ${(0.54 * haloIntensity).toFixed(2)})` },
        { r: coreR * 1.94, w: coreR * 0.16, span: 1.15, speed: 0.72, offset: 2.0, c: `rgba(234, 88, 12, ${(0.38 * haloIntensity).toFixed(2)})` },
      ];
      for (const b of bands) {
        const rot = spinAngle * b.speed + b.offset;
        ctx.beginPath();
        ctx.arc(0, 0, b.r, rot, rot + b.span);
        ctx.strokeStyle = b.c;
        ctx.lineWidth = Math.max(1.4, b.w);
        ctx.lineCap = 'round';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, b.r * 0.96, rot + Math.PI * 1.04, rot + Math.PI * 1.04 + b.span * 0.68);
        ctx.strokeStyle = b.c;
        ctx.lineWidth = Math.max(1.1, b.w * 0.78);
        ctx.lineCap = 'round';
        ctx.stroke();
      }

      ctx.restore();
    };

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      const elapsed = (now - startTime) / 1000;
      const cx = anchorRef.current?.x ?? width / 2;
      const cy = anchorRef.current?.y ?? height / 2;
      ctx.clearRect(0, 0, width, height);

      if (isExplodingRef.current) {
        if (glReady && gl && webglCanvas) {
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        if (explodeStartTime === null) {
          explodeStartTime = now;
        }
        const explodeElapsed = (now - explodeStartTime) / 1000;
        const p = Math.min(1, explodeElapsed / 0.85);

        // Blinding white-gold-orange explosion flash (strictly zero blue/green burst particles)
        if (p < 0.56) {
          const flashAlpha = Math.pow(1 - p / 0.56, 1.45);
          const flashGrad = ctx.createRadialGradient(
            cx,
            cy,
            0,
            cx,
            cy,
            Math.max(width, height) * (0.28 + p * 0.98)
          );
          flashGrad.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
          flashGrad.addColorStop(0.28, `rgba(254, 240, 138, ${(flashAlpha * 0.88).toFixed(2)})`);
          flashGrad.addColorStop(0.65, `rgba(249, 115, 22, ${(flashAlpha * 0.42).toFixed(2)})`);
          flashGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = flashGrad;
          ctx.fillRect(0, 0, width, height);
        }

        // Expanding warm shockwave rings (no blue/cyan)
        const ringR = p * Math.hypot(width, height) * 0.82;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255, 251, 235, ${Math.max(0, 1 - p).toFixed(2)})`;
        ctx.lineWidth = Math.max(1.5, 16 * (1 - p));
        ctx.stroke();

        if (p > 0.08) {
          const innerR = (p - 0.08) * Math.hypot(width, height) * 0.64;
          ctx.beginPath();
          ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(251, 146, 60, ${Math.max(0, 0.85 - p).toFixed(2)})`;
          ctx.lineWidth = Math.max(1, 8 * (1 - p));
          ctx.stroke();
        }

        // Warm supernova particles bursting outward
        for (let i = 0; i < burstParticles.length; i++) {
          const bp = burstParticles[i];
          if (bp.life <= 0) continue;
          const prevX = bp.x;
          const prevY = bp.y;
          bp.x += bp.vx * dt;
          bp.y += bp.vy * dt;
          bp.vx *= Math.pow(0.96, dt * 60);
          bp.vy *= Math.pow(0.96, dt * 60);
          bp.life -= dt;

          const alpha = Math.max(0, bp.life / bp.maxLife);
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(bp.x, bp.y);
          ctx.strokeStyle = bp.color;
          ctx.globalAlpha = alpha;
          ctx.lineWidth = bp.size;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        return;
      }

      // Compute pullRadius strictly: starts at 30px, adds 20px each time 5 stars are eaten
      pullRadius = 30 + Math.floor(eatenStarsCount / 5) * 20;
      const minDim = Math.min(width, height);
      const maxCoreR = 20.0;
      const suckBoost = phaseRef.current === 'suck-content' ? 3.0 : 0;
      const targetCoreR = Math.min(
        maxCoreR,
        3.0 + Math.min(17.0, eatenStarsCount * 0.25) + suckBoost
      );
      smoothCoreR += (targetCoreR - smoothCoreR) * Math.min(1, dt * 1.8); // Slower smooth growth

      let coreR = smoothCoreR;
      let spinAngle = elapsed * 1.8; // Slower spin
      let shrinkOpacity = 1;

      // Shrink & collapse phase: black hole and close event horizon shrink smoothly from grown size to 0 and disappear (no supernova)
      if (isShrinkingRef.current) {
        if (shrinkStartTime === null) {
          shrinkStartTime = now;
          shrinkBaseCoreR = Math.max(12, smoothCoreR);
        }
        const sp = Math.min(1, (now - shrinkStartTime) / 480);
        const shrinkCurve = Math.pow(Math.max(0, 1 - sp), 1.45);
        coreR = shrinkBaseCoreR * shrinkCurve;
        spinAngle += sp * 9.0;
        shrinkOpacity = Math.max(0, 1 - Math.pow(sp, 2.0));
        if (coreR <= 0.35 || sp >= 1) {
          // Clean empty blue cosmic background without supernova
          ctx.clearRect(0, 0, width, height);
          if (glReady && gl) {
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
          }
          return;
        }
      }

      const growthRatio = Math.min(1, coreR / maxCoreR);
      ctx.globalAlpha = shrinkOpacity;

      // 1. Tight spacetime warping around the black hole (2D fallback only when WebGL shader is unavailable)
      const warpOuterR = coreR * 2.35;
      if (!glReady) {
        const spaceWarpGrad = ctx.createRadialGradient(cx, cy, coreR * 0.85, cx, cy, warpOuterR);
        spaceWarpGrad.addColorStop(0, 'rgba(0, 0, 0, 0.9)');
        spaceWarpGrad.addColorStop(0.4, 'rgba(7, 5, 16, 0.42)');
        spaceWarpGrad.addColorStop(0.76, 'rgba(251, 146, 60, 0.08)');
        spaceWarpGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = spaceWarpGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, warpOuterR, 0, Math.PI * 2);
        ctx.fill();

        // Warped gravitational lensing ripples tightly curving around the singularity
        for (let w = 0; w < 2; w++) {
          const wavePhase = (elapsed * 0.9 + w * 0.5) % 1;
          const baseR = coreR * 1.12 + (warpOuterR * 0.88 - coreR * 1.12) * wavePhase;
          const waveAlpha = (1 - wavePhase) * (0.28 + growthRatio * 0.14) * shrinkOpacity;
          ctx.beginPath();
          const segs = 48;
          for (let sIdx = 0; sIdx <= segs; sIdx++) {
            const ang = (sIdx / segs) * Math.PI * 2;
            const bend =
              Math.sin(ang * 2 - elapsed * 3.2 + w) * Math.min(10, coreR * 0.12) +
              Math.cos(ang * 3 + elapsed * 2.1) * Math.min(6, coreR * 0.06);
            const rr = baseR + bend;
            const px = cx + Math.cos(ang) * rr;
            const py = cy + Math.sin(ang) * rr;
            if (sIdx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle = `rgba(255, 244, 214, ${waveAlpha.toFixed(3)})`;
          ctx.lineWidth = 1.15;
          ctx.stroke();
        }
      }

      // 2. Update & consume 100% of real sky stars completely (zero stars remaining)
      if (!isShrinkingRef.current) {
        const completionRatio = skyStars.length > 0 ? eatenStarsCount / skyStars.length : 1;
        for (let i = 0; i < skyStars.length; i++) {
          const st = skyStars[i];
          if (st.eaten) continue;

          const dx = cx - st.x;
          const dy = cy - st.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const nx = dx / dist;
          const ny = dy / dist;
          const tx = -ny;
          const ty = nx;

          st.prevX = st.x;
          st.prevY = st.y;

          if (dist <= pullRadius) {
            const pullAccel = 220 + (1 - dist / Math.max(1, pullRadius)) * 450 + growthRatio * 200;
            const swirlFactor = dist > coreR * 2.0 ? 0.28 : 0.08;
            st.vx = st.vx * 0.9 + (nx + tx * swirlFactor) * pullAccel * dt * 3.5;
            st.vy = st.vy * 0.9 + (ny + ty * swirlFactor) * pullAccel * dt * 3.5;
            const minPullSpeed = 70 + growthRatio * 120;
            const curSpeed = Math.hypot(st.vx, st.vy);
            if (curSpeed < minPullSpeed) {
              st.vx = (nx + tx * 0.15) * minPullSpeed;
              st.vy = (ny + ty * 0.15) * minPullSpeed;
            }
          } else {
            const warpReach = Math.max(pullRadius * 4.8, 340);
            const distFactor = Math.max(0.24, Math.min(1, warpReach / dist));
            const driftSpeed = (35 + elapsed * 28) * Math.pow(distFactor, 0.72);
            const curveAmt = 0.35 * distFactor;
            st.vx = (nx + tx * curveAmt) * driftSpeed;
            st.vy = (ny + ty * curveAmt) * driftSpeed;
          }

          st.x += st.vx * dt;
          st.y += st.vy * dt;

          // Swallowed cleanly if within core or overshot across core during high speed step
          const distAfter = Math.hypot(cx - st.x, cy - st.y);
          const swallowR = Math.max(coreR * 0.96, 8);
          if (distAfter <= swallowR || dist < Math.hypot(st.vx * dt, st.vy * dt)) {
            st.eaten = true;
            eatenStarsCount += 1;
            continue;
          }

          const speed = Math.hypot(st.vx, st.vy);
          if (speed > 85 && dist <= pullRadius * 1.3) {
            ctx.beginPath();
            ctx.moveTo(st.prevX, st.prevY);
            ctx.lineTo(st.x, st.y);
            ctx.strokeStyle = st.color;
            ctx.globalAlpha = Math.min(1, st.alpha + 0.18);
            ctx.lineWidth = st.size;
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(st.x, st.y, st.size, 0, Math.PI * 2);
            ctx.fillStyle = st.color;
            ctx.globalAlpha = st.alpha;
            ctx.fill();
          }
        }
        ctx.globalAlpha = shrinkOpacity;

        if (!allStarsSignaled && eatenStarsCount >= skyStars.length) {
          allStarsSignaled = true;
          onAllStarsConsumedRef.current?.();
        }
      }

      // 3. Render WebGL Interstellar Raymarched Black Hole (with 2D fallback if WebGL is unavailable)
      const haloIntensity = Math.min(1.15, 0.34 + growthRatio * 0.95);
      const tilt = -0.14;

      if (glReady && gl && webglCanvas) {
        const shaderScale = Math.min(1.08, Math.max(0.025, (coreR / Math.max(1, minDim)) * 5.2));
        const shaderFade = Math.min(1, Math.max(0, shrinkOpacity * Math.min(1, (coreR - 0.5) / 8)));
        gl.useProgram(glProgram);
        gl.uniform2f(uResLoc, webglCanvas.width, webglCanvas.height);
        gl.uniform1f(uTimeLoc, elapsed);
        gl.uniform2f(uCenterLoc, cx * glDpr, webglCanvas.height - cy * glDpr);
        gl.uniform1f(uScaleLoc, shaderScale);
        gl.uniform1f(uFadeLoc, shaderFade);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        ctx.globalAlpha = 1;
        return;
      }

      if (coreR > 2.2) {
        // Fallback 2D warm bloom hugging close around the black hole
        const coronaGrad = ctx.createRadialGradient(cx, cy, coreR * 0.92, cx, cy, coreR * 2.25);
        coronaGrad.addColorStop(0, `rgba(255, 250, 240, ${(0.85 * haloIntensity).toFixed(2)})`);
        coronaGrad.addColorStop(0.32, `rgba(253, 224, 71, ${(0.48 * haloIntensity).toFixed(2)})`);
        coronaGrad.addColorStop(0.65, `rgba(251, 146, 60, ${(0.18 * haloIntensity).toFixed(2)})`);
        coronaGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = coronaGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, coreR * 2.25, 0, Math.PI * 2);
        ctx.fill();

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);

        // Back half of tight rotating accretion disk
        ctx.save();
        ctx.scale(1, 0.24);
        ctx.shadowColor = 'rgba(251, 146, 60, 0.85)';
        ctx.shadowBlur = Math.min(20, coreR * 0.35);
        drawAccretionPlaneHalf(false, coreR, spinAngle, haloIntensity);
        ctx.restore();

        // Tight upper gravitational-lensing photon arch close to event horizon
        const upperHalo = ctx.createRadialGradient(0, -coreR * 0.04, coreR * 0.98, 0, -coreR * 0.04, coreR * 1.28);
        upperHalo.addColorStop(0, `rgba(255, 255, 255, ${(0.98 * haloIntensity).toFixed(2)})`);
        upperHalo.addColorStop(0.38, `rgba(253, 224, 71, ${(0.72 * haloIntensity).toFixed(2)})`);
        upperHalo.addColorStop(0.76, `rgba(249, 115, 22, ${(0.25 * haloIntensity).toFixed(2)})`);
        upperHalo.addColorStop(1, 'rgba(234, 88, 12, 0)');
        ctx.beginPath();
        ctx.ellipse(0, 0, coreR * 1.22, coreR * 1.26, 0, Math.PI, Math.PI * 2);
        ctx.fillStyle = upperHalo;
        ctx.fill();

        // Tight lower bent light arch under black sphere
        const lowerHalo = ctx.createRadialGradient(0, coreR * 0.04, coreR * 0.98, 0, coreR * 0.04, coreR * 1.2);
        lowerHalo.addColorStop(0, `rgba(255, 247, 237, ${(0.92 * haloIntensity).toFixed(2)})`);
        lowerHalo.addColorStop(0.45, `rgba(251, 146, 60, ${(0.48 * haloIntensity).toFixed(2)})`);
        lowerHalo.addColorStop(1, 'rgba(234, 88, 12, 0)');
        ctx.beginPath();
        ctx.ellipse(0, 0, coreR * 1.16, coreR * 1.16, 0, 0, Math.PI);
        ctx.fillStyle = lowerHalo;
        ctx.fill();

        // Close glowing Event Horizon equatorial line
        const horizonSpan = coreR * 1.72;
        const horizonLineGrad = ctx.createLinearGradient(-horizonSpan, 0, horizonSpan, 0);
        horizonLineGrad.addColorStop(0, 'rgba(251, 146, 60, 0)');
        horizonLineGrad.addColorStop(0.2, `rgba(253, 224, 71, ${(0.74 * haloIntensity).toFixed(2)})`);
        horizonLineGrad.addColorStop(0.5, `rgba(255, 255, 255, ${(0.98 * haloIntensity).toFixed(2)})`);
        horizonLineGrad.addColorStop(0.8, `rgba(253, 224, 71, ${(0.74 * haloIntensity).toFixed(2)})`);
        horizonLineGrad.addColorStop(1, 'rgba(251, 146, 60, 0)');
        ctx.beginPath();
        ctx.moveTo(-horizonSpan, 0);
        ctx.lineTo(horizonSpan, 0);
        ctx.strokeStyle = horizonLineGrad;
        ctx.lineWidth = Math.max(1.1, coreR * 0.048);
        ctx.stroke();

        ctx.restore();
      }

      // 4. Pitch-Black Event Horizon Core (2D fallback)
      ctx.beginPath();
      ctx.arc(cx, cy, coreR, 0, Math.PI * 2);
      ctx.fillStyle = '#000000';
      ctx.fill();

      // 5. Tight Luminous Event Horizon Photon Ring (2D fallback)
      ctx.save();
      ctx.shadowColor = 'rgba(253, 224, 71, 0.92)';
      ctx.shadowBlur = Math.min(14, coreR * 0.3 + 3);
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.2, coreR * 1.03), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255, 251, 235, ${(0.7 + growthRatio * 0.3).toFixed(2)})`;
      ctx.lineWidth = Math.max(1.0, coreR * 0.055);
      ctx.stroke();
      ctx.restore();

      // 6. Front rotating accretion disk belt sweeping across the black sphere (2D fallback)
      if (coreR > 3.2) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(tilt);
        ctx.scale(1, 0.24);
        ctx.shadowColor = 'rgba(251, 146, 60, 0.9)';
        ctx.shadowBlur = Math.min(18, coreR * 0.35);
        drawAccretionPlaneHalf(true, coreR, spinAngle, haloIntensity);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      window.removeEventListener('resize', syncSizes);
      cancelAnimationFrame(rafId);
      if (gl) {
        if (glBuf) gl.deleteBuffer(glBuf);
        if (glProgram) gl.deleteProgram(glProgram);
        if (glVs) gl.deleteShader(glVs);
        if (glFs) gl.deleteShader(glFs);
      }
    };
  }, [blackHoleSessionActive, lite, stars]);

  const nebulaColors = isThinking
    ? 'radial-gradient(circle at 20% 30%, rgba(239, 68, 68, 0.22) 0%, transparent 60%), radial-gradient(circle at 80% 70%, rgba(245, 158, 11, 0.22) 0%, transparent 60%)'
    : 'radial-gradient(circle at 20% 30%, rgba(37, 99, 235, 0.32) 0%, transparent 62%), radial-gradient(circle at 80% 70%, rgba(59, 130, 246, 0.26) 0%, transparent 62%), radial-gradient(circle at 50% 45%, rgba(14, 165, 233, 0.14) 0%, transparent 68%)';

  const isStarsRevealing = !blackHoleSessionActive && (skyPhase === 'stars' || skyPhase === 'blue');
  const isBlueSkyActive = !blackHoleSessionActive && skyPhase === 'blue';

  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden"
      style={{ backgroundColor: '#020308' }}
    >
      {/* Cosmic deep blue gradient fades in gently AFTER stars start emerging and brightening */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: 'radial-gradient(ellipse at bottom, #16274b 0%, #081024 56%, #030611 100%)',
          opacity: isBlueSkyActive ? 1 : 0,
          transition: blackHoleSessionActive ? 'opacity 0.6s ease-out' : 'opacity 3.6s ease-in-out',
          zIndex: 0,
        }}
      />
      <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none z-10" />
      <div
        className={`nebula ${isThinking ? 'animate-nebula-pulse' : ''}`}
        style={{
          background: nebulaColors,
          opacity: isBlueSkyActive ? 1 : 0,
          transition: 'background 1s ease-in-out, opacity 3.8s ease-in-out',
          zIndex: 0,
        }}
      />
      <div
        className={`absolute inset-0 transition-opacity duration-[2200ms] ease-out pointer-events-none ${isSupernova ? 'opacity-100' : 'opacity-0'}`}
        style={{
          background: 'radial-gradient(circle at center, rgba(254, 240, 138, 0.22) 0%, rgba(249, 115, 22, 0.08) 42%, transparent 80%)',
          zIndex: 5,
        }}
      />

      {/* Occasional Sky Constellations (hidden during dark star-birth and black hole sessions) */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="fixed inset-0 w-full h-full pointer-events-none z-0"
        aria-hidden="true"
        style={{
          opacity: isBlueSkyActive ? 1 : 0,
          transition: blackHoleSessionActive ? 'none' : 'opacity 2.2s ease-in',
        }}
      >
        {SKY_CONSTELLATIONS.map((c) => {
          const isVisible = activeConstellations.includes(c.name);
          return (
            <g
              key={c.name}
              style={{
                opacity: isVisible ? 0.92 : 0,
                transition: 'opacity 2.2s ease-in-out',
              }}
            >
              {c.edges.map(([a, b], idx) => {
                const p1 = c.points[a];
                const p2 = c.points[b];
                return (
                  <line
                    key={`${c.name}-e-${idx}`}
                    x1={p1[0]}
                    y1={p1[1]}
                    x2={p2[0]}
                    y2={p2[1]}
                    stroke="rgba(165, 180, 252, 0.38)"
                    strokeWidth="0.12"
                    strokeLinecap="round"
                  />
                );
              })}
              {c.points.map(([px, py], idx) => {
                const isAnchor = idx === c.accentIndex;
                return (
                  <g key={`${c.name}-p-${idx}`}>
                    <circle
                      cx={px}
                      cy={py}
                      r={isAnchor ? 0.58 : 0.38}
                      fill="rgba(196, 181, 253, 0.28)"
                    />
                    <circle
                      cx={px}
                      cy={py}
                      r={isAnchor ? 0.25 : 0.18}
                      fill={isAnchor ? '#e0e7ff' : '#ffffff'}
                    />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>

      {/* Star field wrapper hides instantaneously when black hole session begins and regrows stars slowly one-by-one */}
      <div
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          opacity: blackHoleSessionActive ? 0 : 1,
          visibility: blackHoleSessionActive ? 'hidden' : 'visible',
          transition: blackHoleSessionActive ? 'none' : 'opacity 0.6s ease-out',
        }}
      >
        {stars.map((star) => {
          const parallaxTransform =
            isWarping || lite
              ? 'translate3d(0, 0, 0)'
              : `translate3d(${(mousePos.x - window.innerWidth / 2) * star.depth * 0.08}px, ${(mousePos.y - window.innerHeight / 2) * star.depth * 0.08}px, 0)`;
          return (
            <div
              key={star.id}
              className="absolute pointer-events-none"
              style={{
                left: `${star.left}%`,
                top: `${star.top}%`,
                opacity: isStarsRevealing ? 1 : 0,
                transform: isStarsRevealing ? `${parallaxTransform} scale(1)` : 'translate3d(0, 0, 0) scale(0.12)',
                transition: isStarsRevealing
                  ? `opacity ${star.appearDuration}s ease-out ${star.appearDelay}s, transform ${star.appearDuration}s cubic-bezier(0.22, 1, 0.36, 1) ${star.appearDelay}s`
                  : 'none',
              }}
            >
              <div
                className={`star ${isWarping ? 'star-warp' : ''}`}
                style={{
                  width: star.size,
                  height: star.size,
                  opacity: star.brightness,
                  background: star.color,
                  ['--duration' as string]: `${star.duration}s`,
                  animationName: isWarping ? 'warp-animation' : isBlueSkyActive ? 'twinkle' : 'none',
                  animationDelay: `${star.delay}s`,
                }}
              />
            </div>
          );
        })}
        {nearbyStars.length > 1 && nearbyStars.map((s1, i) => {
          const s2 = nearbyStars[i + 1];
          if (!s2) return null;
          const dx = s2.x - s1.x;
          const dy = s2.y - s1.y;
          const angle = Math.atan2(dy, dx) * (180 / Math.PI);
          return (
            <div
              key={`line-${i}`}
              className="constellation-line"
              style={{
                left: s1.x,
                top: s1.y,
                width: Math.sqrt(dx * dx + dy * dy),
                transform: `rotate(${angle}deg)`,
                opacity: (1 - Math.sqrt(s1.distSq) / 150) * 0.4,
              }}
            />
          );
        })}
      </div>
      {typeof document !== 'undefined' &&
        blackHoleSessionActive &&
        createPortal(
          <>
            <canvas
              ref={blackHoleWebglCanvasRef}
              className="fixed inset-0 w-full h-full pointer-events-none z-[94]"
              aria-hidden="true"
            />
            <canvas
              ref={blackHoleCanvasRef}
              className="fixed inset-0 w-full h-full pointer-events-none z-[95]"
              aria-hidden="true"
            />
          </>,
          document.body
        )}
      <style>{`
        @keyframes shake {
          0% { transform: translate(1px, 1px) rotate(0deg); }
          10% { transform: translate(-1px, -2px) rotate(-1deg); }
          20% { transform: translate(-3px, 0px) rotate(1deg); }
          30% { transform: translate(3px, 2px) rotate(0deg); }
          40% { transform: translate(1px, -1px) rotate(1deg); }
          50% { transform: translate(-1px, 2px) rotate(-1deg); }
          60% { transform: translate(-3px, 1px) rotate(0deg); }
          70% { transform: translate(3px, 1px) rotate(-1deg); }
          80% { transform: translate(-1px, -1px) rotate(1deg); }
          90% { transform: translate(1px, 2px) rotate(0deg); }
          100% { transform: translate(1px, -2px) rotate(-1deg); }
        }
        @keyframes super-shake {
          0% { transform: translate(0,0) rotate(0deg); }
          25% { transform: translate(-10px, -10px) rotate(-5deg); }
          50% { transform: translate(10px, 10px) rotate(5deg); }
          75% { transform: translate(-10px, 10px) rotate(-5deg); }
          100% { transform: translate(0,0) rotate(0deg); }
        }
        .shake { animation: shake 0.5s; }
        .super-shake { animation: super-shake 0.2s infinite; }
        .white-flash { animation: flash 0.2s ease-out; }
        @keyframes flash { 0% { opacity: 1; } 100% { opacity: 0; } }
        .gravitational-lensing { filter: blur(2px) contrast(1.2); }
        .warp-effect { transform: scale(0.95) skew(2deg, 2deg); }
      `}</style>
    </div>
  );
};

// --- NuclearFallout ---
export type NukeStage = 'idle' | 'countdown' | 'missile' | 'flash' | 'explosion' | 'emp-blackout' | 'aftermath';

interface NuclearFalloutProps {
  stage: NukeStage;
  onComplete?: () => void;
  center?: { x: number; y: number };
}

interface PixelPuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  targetRadius: number;
  kind: 'fireball' | 'cap' | 'torus' | 'stem' | 'surge' | 'ember';
  heat: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
  swirlSign: number;
}

interface PixelTrail {
  x: number;
  y: number;
  size: number;
  life: number;
}

const PIXEL_SIZE = 8;
const snap = (v: number, step = PIXEL_SIZE) => Math.floor(v / step) * step;

const samplePixelColor = (heat: number): string => {
  const h = Math.max(0, Math.min(1, heat));
  if (h > 0.84) return '#ffffff';
  if (h > 0.68) return '#fef08a';
  if (h > 0.50) return '#fb923c';
  if (h > 0.34) return '#ef4444';
  if (h > 0.20) return '#991b1b';
  if (h > 0.10) return '#57534e';
  return '#292524';
};

function drawPixelDisc(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
  ditherRatio = 1
) {
  const rBlocks = Math.max(1, Math.round(radius / PIXEL_SIZE));
  const sx = snap(cx);
  const sy = snap(cy);
  ctx.fillStyle = color;

  for (let dy = -rBlocks; dy <= rBlocks; dy++) {
    for (let dx = -rBlocks; dx <= rBlocks; dx++) {
      if (dx * dx + dy * dy <= rBlocks * rBlocks + 0.35) {
        if (ditherRatio < 1 && (Math.abs(dx + dy) % 2 === 1 && ditherRatio < 0.65)) {
          continue;
        }
        ctx.fillRect(sx + dx * PIXEL_SIZE, sy + dy * PIXEL_SIZE, PIXEL_SIZE, PIXEL_SIZE);
      }
    }
  }
}

function drawPixelRing(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string
) {
  if (radius < PIXEL_SIZE) return;
  const sx = snap(cx);
  const sy = snap(cy);
  const steps = Math.max(24, Math.min(140, Math.floor((2 * Math.PI * radius) / PIXEL_SIZE)));
  ctx.fillStyle = color;
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const px = snap(sx + Math.cos(a) * radius);
    const py = snap(sy + Math.sin(a) * radius);
    ctx.fillRect(px, py, PIXEL_SIZE, PIXEL_SIZE);
  }
}

export const NuclearFallout: React.FC<NuclearFalloutProps> = ({ stage, center }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const particlesRef = useRef<PixelPuff[]>([]);
  const trailRef = useRef<PixelTrail[]>([]);
  const rafRef = useRef<number | undefined>(undefined);
  const stageStartRef = useRef<number>(0);
  const explosionStartRef = useRef<number>(0);

  const [viewport, setViewport] = useState({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  });

  useEffect(() => {
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const getAudioCtx = (): AudioContext | null => {
    try {
      const Ctx = window.AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return null;
      if (!audioCtxRef.current) audioCtxRef.current = new Ctx();
      if (audioCtxRef.current.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return audioCtxRef.current;
    } catch {
      return null;
    }
  };

  const playIncomingSfx = () => {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.72);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.06, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.004, now + 0.75);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.78);
  };

  const playThermalCrackSfx = () => {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1200, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.18);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);
  };

  const playDetonationSfx = () => {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const dur = 2.2;
    const sampleLen = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, sampleLen, ctx.sampleRate);
    const out = buf.getChannelData(0);
    let hold = 0;
    const holdSamples = 14;
    for (let i = 0; i < sampleLen; i++) {
      if (i % holdSamples === 0) hold = Math.round((Math.random() * 2 - 1) * 4) / 4;
      out[i] = hold * Math.exp(-i / (ctx.sampleRate * 0.75)) * 0.65;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(950, now);
    lp.frequency.exponentialRampToValueAtTime(140, now + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.45, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(lp);
    lp.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  };

  const groundX = snap(center?.x ?? viewport.width / 2);
  const groundY = snap(Math.min(viewport.height - 24, Math.max(viewport.height * 0.45, center?.y ?? viewport.height * 0.85)));

  const spawnDetonation = () => {
    const items: PixelPuff[] = [];
    for (let i = 0; i < 8; i++) {
      items.push({
        x: groundX + (Math.random() - 0.5) * 8,
        y: groundY - 12,
        vx: (Math.random() - 0.5) * 0.3,
        vy: -1.6 - Math.random() * 1.0,
        radius: 10,
        targetRadius: 16 + Math.random() * 6,
        kind: 'fireball',
        heat: 1.0,
        life: 0,
        maxLife: 0.7 + Math.random() * 0.35,
        gravity: -0.025,
        drag: 0.95,
        swirlSign: 1,
      });
    }
    for (let i = 0; i < 64; i++) {
      const angle = -Math.PI * (0.05 + Math.random() * 0.9);
      const speed = 3.5 + Math.random() * 11;
      items.push({
        x: groundX + (Math.random() - 0.5) * 24,
        y: groundY - 8,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: PIXEL_SIZE,
        targetRadius: PIXEL_SIZE,
        kind: 'ember',
        heat: 0.9,
        life: 0,
        maxLife: 1.4 + Math.random() * 1.4,
        gravity: 0.2,
        drag: 0.97,
        swirlSign: 1,
      });
    }
    particlesRef.current = items;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (stage === 'idle') {
      particlesRef.current = [];
      trailRef.current = [];
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    canvas.width = viewport.width;
    canvas.height = viewport.height;
    ctx.imageSmoothingEnabled = false;
    stageStartRef.current = performance.now();

    if (stage === 'missile') {
      trailRef.current = [];
      playIncomingSfx();
    } else if (stage === 'flash') {
      playThermalCrackSfx();
    } else if (stage === 'explosion') {
      explosionStartRef.current = performance.now();
      spawnDetonation();
      playDetonationSfx();
    }

    let prevTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.008, (now - prevTime) / 1000));
      prevTime = now;
      const stageElapsed = (now - stageStartRef.current) / 1000;
      const blastElapsed = explosionStartRef.current > 0 ? (now - explosionStartRef.current) / 1000 : 0;

      ctx.clearRect(0, 0, viewport.width, viewport.height);
      ctx.imageSmoothingEnabled = false;

      if (stage === 'missile') {
        const dur = 0.85;
        const p = Math.min(1, stageElapsed / dur);
        const eased = p * p;
        const startX = snap(Math.min(viewport.width - 64, groundX + viewport.width * 0.24));
        const startY = -32;
        const mx = snap(startX + (groundX - startX) * eased, 4);
        const my = snap(startY + (groundY - startY) * eased, 4);

        if (Math.floor(stageElapsed * 10) % 2 === 0) {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(groundX - 24, groundY - 4, 16, 4);
          ctx.fillRect(groundX + 8, groundY - 4, 16, 4);
          ctx.fillRect(groundX - 4, groundY - 24, 4, 16);
          ctx.fillRect(groundX - 4, groundY + 8, 4, 16);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(groundX - 4, groundY - 4, 4, 4);
        }

        trailRef.current.push({ x: snap(mx), y: snap(my), size: PIXEL_SIZE, life: 1 });
        for (const dot of trailRef.current) {
          dot.life -= dt * 1.45;
          if (dot.life <= 0) continue;
          ctx.fillStyle = dot.life > 0.65 ? '#fef08a' : dot.life > 0.35 ? '#fb923c' : '#78716c';
          ctx.fillRect(dot.x - PIXEL_SIZE / 2, dot.y - PIXEL_SIZE / 2, PIXEL_SIZE, PIXEL_SIZE);
        }

        const angle = Math.atan2(groundY - startY, groundX - startX);
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(angle - Math.PI / 2);
        const U = 4;
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-3 * U, -5 * U, 2 * U, 2 * U);
        ctx.fillRect(U, -5 * U, 2 * U, 2 * U);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-2 * U, -4 * U, 4 * U, 5 * U);
        ctx.fillStyle = '#475569';
        ctx.fillRect(-2 * U, -4 * U, U, 5 * U);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-2 * U, 0, 4 * U, U);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-2 * U, U, 4 * U, U);
        ctx.fillRect(-U, 2 * U, 2 * U, U);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 3 * U, U, U);
        const flameH = Math.floor(stageElapsed * 24) % 2 === 0 ? 3 * U : 4 * U;
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(-U, -5 * U - flameH, 2 * U, flameH);
        ctx.fillStyle = '#fef08a';
        ctx.fillRect(-U, -5 * U - Math.floor(flameH / 2), 2 * U, Math.floor(flameH / 2));
        ctx.restore();
      }

      if (stage === 'explosion' || stage === 'emp-blackout' || stage === 'aftermath') {
        const isAftermath = stage === 'aftermath';
        const fadeStep = isAftermath ? Math.max(0, 1 - stageElapsed / 1.8) : 1;
        const riseMax = Math.min(viewport.height * 0.56, 400);
        const riseProgress = 1 - Math.pow(1 - Math.min(1, blastElapsed / 1.5), 2);
        const capCenterY = snap(groundY - 36 - riseProgress * riseMax);

        if (!isAftermath && blastElapsed < 1.9) {
          for (let i = 0; i < 2; i++) {
            const hRatio = Math.random();
            const taper = 1 - 0.38 * Math.sin(hRatio * Math.PI);
            particlesRef.current.push({
              x: groundX,
              y: groundY - hRatio * (groundY - capCenterY),
              vx: 0,
              vy: -1.8 - Math.random() * 1.4,
              radius: 5 * taper,
              targetRadius: 8 * taper,
              kind: 'stem',
              heat: Math.max(0.14, 0.85 - blastElapsed * 0.28 + hRatio * 0.14),
              life: 0,
              maxLife: 1.5 + Math.random() * 0.7,
              gravity: -0.01,
              drag: 0.96,
              swirlSign: 1,
            });
          }

          const capWidth = 38 + riseProgress * 114;
          const capHeight = 18 + riseProgress * 42;
          for (let i = 0; i < 4; i++) {
            const theta = Math.random() * Math.PI * 2;
            const px = groundX + Math.cos(theta) * capWidth * (0.32 + Math.random() * 0.68);
            const domeFlatten = Math.sin(theta) > 0 ? 0.16 : 0.88;
            const py = capCenterY + Math.sin(theta) * capHeight * domeFlatten;
            const isRim = Math.abs(Math.cos(theta)) > 0.65;
            particlesRef.current.push({
              x: px,
              y: py,
              vx: Math.cos(theta) * (isRim ? 0.9 : 0.4),
              vy: -0.45 + Math.sin(theta) * 0.25,
              radius: 10,
              targetRadius: 24 + Math.random() * 14,
              kind: isRim ? 'torus' : 'cap',
              heat: Math.max(0.1, 0.9 - blastElapsed * 0.34 - (isRim ? 0.1 : 0)),
              life: 0,
              maxLife: 1.8 + Math.random() * 0.9,
              gravity: -0.008,
              drag: 0.97,
              swirlSign: Math.cos(theta) >= 0 ? 1 : -1,
            });
          }
        }

        const nextParticles: PixelPuff[] = [];
        for (const pt of particlesRef.current) {
          pt.life += dt;
          if (pt.life >= pt.maxLife) continue;
          const progress = pt.life / pt.maxLife;
          if (pt.kind === 'torus') {
            pt.vx += pt.swirlSign * 0.03;
            pt.vy += progress > 0.45 ? 0.025 : -0.02;
          }
          pt.vx *= Math.pow(pt.drag, dt * 60);
          pt.vy *= Math.pow(pt.drag, dt * 60);
          pt.vy += pt.gravity * dt * 60;
          pt.x += pt.vx * dt * 60;
          pt.y += pt.vy * dt * 60;

          if (pt.kind === 'ember' && pt.y > groundY && pt.vy > 0) {
            pt.y = groundY;
            pt.vy *= -0.35;
            pt.vx *= 0.72;
          }

          pt.radius += (pt.targetRadius - pt.radius) * Math.min(1, dt * 3.5);
          pt.heat = Math.max(0, pt.heat - dt * (pt.kind === 'fireball' ? 0.45 : pt.kind === 'ember' ? 0.38 : 0.28));
          nextParticles.push(pt);
        }
        particlesRef.current = nextParticles;

        for (const pt of nextParticles) {
          if (pt.kind === 'ember') continue;
          const lifeFrac = pt.life / pt.maxLife;
          const dither = Math.min(1, (1 - lifeFrac * 0.55) * fadeStep);
          if (dither <= 0.05) continue;
          drawPixelDisc(ctx, pt.x, pt.y, pt.radius, samplePixelColor(pt.heat), dither);
        }

        for (const pt of nextParticles) {
          if (pt.kind !== 'ember') continue;
          ctx.fillStyle = samplePixelColor(pt.heat);
          ctx.fillRect(snap(pt.x), snap(pt.y), PIXEL_SIZE, PIXEL_SIZE);
        }

        if (blastElapsed < 1.1) {
          const sp = blastElapsed / 1.1;
          const shockR = sp * Math.max(viewport.width, viewport.height) * 0.78;
          drawPixelRing(ctx, groundX, groundY - 8, shockR, sp < 0.35 ? '#ffffff' : '#fef08a');
        }
      }

      rafRef.current = requestAnimationFrame(frame);
    };

    rafRef.current = requestAnimationFrame(frame);
    return () => {
      if (rafRef.current !== undefined) cancelAnimationFrame(rafRef.current);
    };
  }, [stage, viewport, groundX, groundY]);

  return (
    <div
      className={`fixed inset-0 z-[9999] pointer-events-none overflow-hidden transition-opacity duration-300 ${
        stage === 'idle' ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <AnimatePresence>
        {stage === 'flash' && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 0.3, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.32, times: [0, 0.15, 0.35, 0.55, 1] }}
            className="absolute inset-0 bg-[#fef9c3] z-[10002]"
          />
        )}
      </AnimatePresence>

      <motion.div
        animate={
          stage === 'explosion'
            ? {
                x: [0, -8, 8, -8, 8, -4, 4, 0],
                y: [0, 8, -8, 4, -4, 4, -4, 0],
              }
            : { x: 0, y: 0 }
        }
        transition={{ duration: 0.65, ease: 'linear' }}
        className="w-full h-full"
      >
        <canvas ref={canvasRef} className="w-full h-full block pixel-canvas" />
      </motion.div>
    </div>
  );
};
