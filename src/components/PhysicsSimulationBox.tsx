import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Atom,
  BookOpen,
  Grid3x3,
  Image as ImageIcon,
  Maximize2,
  Minimize2,
  Move,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AcceleratorMode,
  AcceleratorState,
  AtomPresetId,
  BLACK_HOLE_PRESETS,
  BLACK_HOLE_PRESET_LIST,
  BlackHolePreset,
  BlackHolePresetId,
  BlackHoleViewMode,
  ChargeSource,
  CollisionBody,
  DEFAULT_PHYSICS_PARAMS,
  FreeFallState,
  FissionState,
  FusionState,
  GasParticle,
  GeodesicParticle,
  GridBodyMode,
  GridVisualStyle,
  InclineState,
  InductionMode,
  MagnetMode,
  MagneticBrakeState,
  NewtonLawMode,
  NewtonLawsState,
  NucleusAtom,
  OrbitalBody,
  PHYSICS_CATALOG,
  PHYSICS_THEOREMS_100,
  PendulumState,
  PhysicsSimParams,
  PhysicsSimType,
  PlanetaryPresetId,
  ProjectileState,
  PulleyMode,
  PulleyState,
  SpringState,
  TestChargeParticle,
  TheoremDomain,
  URANIUM_235_CONFIG,
  computeBarMagnetBlockField,
  computeBohrLevelEnergyEv,
  computeBohrTransitionPhoton,
  computeElectricFieldAt,
  computeExpectedRemaining,
  computeFaradayInducedEmf,
  computeGravitationalRedshiftFactor,
  computeGravityGridMesh,
  computeHorseshoeMagnetField,
  computeIscoRadius,
  computeLorentzGamma,
  computeMagneticDipoleField,
  computePendulumEnergy,
  computePlanetaryMagnetosphereField,
  computeProjectileMaxHeight,
  computePulleyDynamics,
  computeQuantumTunnelingTransmission,
  computeRelativisticSlowdown,
  computeRingMagnetField,
  computeSchwarzschildRadiusKm,
  computeSolenoidField,
  computeSpringEnergy,
  computeStretchedLightWavelengthNm,
  computeTwinBarMagnetsField,
  computeWellDepthAt,
  createAcceleratorState,
  createFissionState,
  createFreeFallState,
  createFusionState,
  createIdealGasParticles,
  createInclineState,
  createMagneticBrakeState,
  createNewtonLawsState,
  createOrbitingStarParticle,
  createPhotonParticle,
  createRadioactiveSample,
  createSolarSystemBodies,
  evaluateDoubleSlitIntensity,
  evaluateQuantumWavepacket,
  evaluateTheoremExperiment,
  evaluateWaveField,
  generateNucleonClusterPositions,
  getTheoremExperimentSpec,
  injectThermalNeutron,
  parsePhysicsSimConfig,
  runAll100TheoremSelfTests,
  stepChargedParticle,
  stepCollision,
  stepFreeFall,
  stepGeodesicParticle,
  stepIdealGas,
  stepIncline,
  stepMagneticBrake,
  stepNewtonLaws,
  stepNuclearFission,
  stepNuclearFusion,
  stepOrbitalBodies,
  stepParticleAccelerator,
  stepPendulum,
  stepProjectile,
  stepPulley,
  stepRadioactiveDecay,
  stepSpring,
  TheoremSelfTestSummary,
  traceMagneticFieldLine,
  triggerBeamCollision,
  wavelengthNmToRgb,
} from '../lib/physicsSimEngine';
import { drawEarthSphere, ensureEarthTextureLoaded } from '../lib/earthRenderer';
import { acquireFullscreenLock, releaseFullscreenLock } from '../lib/appStateUtils';
import { getUiExtras } from '../lib/i18nExtended';
import { PIXEL_FONT_FAMILY, useIsPixelTheme } from '../lib/themeUtils';
import { REDSTONE_PRESET_LIST, RedstonePresetId } from '../lib/redstoneEngine';
import type { Attachment, Language } from '../types';

const LazyMinecraftRedstone3D = React.lazy(() =>
  import('./MinecraftRedstone3D').then((m) => ({ default: m.MinecraftRedstone3D }))
);

const LazyCircuitEdaStudio = React.lazy(() =>
  import('./CircuitEdaStudio').then((m) => ({ default: m.CircuitEdaStudio }))
);

export interface PhysicsSimulationBoxProps {
  config: string;
  theme?: 'dark' | 'light';
  language?: Language | string;
  isStreaming?: boolean;
  attachedImages?: Attachment[] | Record<string, string>;
}

function formatSciKm(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '0 km';
  if (val < 1000) return `${val.toFixed(1)} km`;
  const exp = Math.floor(Math.log10(val));
  const mant = val / Math.pow(10, exp);
  return `${mant.toFixed(2)}×10^${exp} km`;
}

// Minimalist Black Hole SVG Logo replacing generic Activity icon
const BlackHoleLogo: React.FC<{ preset: BlackHolePreset }> = ({ preset }) => {
  const [r, g, b] = preset.midCol.map((v) => Math.round(v * 255));
  const [hr, hg, hb] = preset.hotCol.map((v) => Math.round(v * 255));
  const diskCol = `rgb(${r}, ${g}, ${b})`;
  const ringCol = `rgb(${hr}, ${hg}, ${hb})`;
  return (
    <svg
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      className="shrink-0"
      aria-hidden="true"
    >
      <ellipse
        cx="12"
        cy="12"
        rx="10.2"
        ry="3.1"
        transform="rotate(-14 12 12)"
        stroke={diskCol}
        strokeWidth="1.5"
        opacity="0.88"
      />
      <circle cx="12" cy="12" r="4.6" fill="#000000" stroke={ringCol} strokeWidth="1.4" />
      <path
        d="M2.2 13.6 C6.2 15.3, 17.8 12.7, 21.8 10.4"
        stroke={ringCol}
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.95"
      />
    </svg>
  );
};

// ============================================================================
// 1. WebGL Raymarching Black Hole Viewport (Exact Interstellar Core + 8x Zoom)
// ============================================================================

interface BlackHoleWebGLCanvasProps {
  preset: BlackHolePreset;
  spin: number;
  zoom: number;
  speed: number;
  paused: boolean;
  yaw: number;
  pitch: number;
  onOrbitChange: (yaw: number, pitch: number) => void;
  onZoomDelta: (factor: number) => void;
}

const BlackHoleWebGLCanvas: React.FC<BlackHoleWebGLCanvasProps> = ({
  preset,
  spin,
  zoom,
  speed,
  paused,
  yaw,
  pitch,
  onOrbitChange,
  onZoomDelta,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const starCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const glCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const liveRef = useRef({ preset, spin, zoom, speed, paused, yaw, pitch });
  liveRef.current = { preset, spin, zoom, speed, paused, yaw, pitch };

  const dragRef = useRef<{ active: boolean; x: number; y: number; yaw0: number; pitch0: number }>({
    active: false,
    x: 0,
    y: 0,
    yaw0: 0,
    pitch0: 0,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onZoomDelta(e.deltaY < 0 ? 1.14 : 1 / 1.14);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onZoomDelta]);

  useEffect(() => {
    const container = containerRef.current;
    const starCanvas = starCanvasRef.current;
    const glCanvas = glCanvasRef.current;
    if (!container || !starCanvas || !glCanvas) return;

    const starCtx = starCanvas.getContext('2d');
    const gl = glCanvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    }) as WebGLRenderingContext | null;

    let glProgram: WebGLProgram | null = null;
    let glBuf: WebGLBuffer | null = null;
    let glVs: WebGLShader | null = null;
    let glFs: WebGLShader | null = null;
    let glReady = false;
    const locs: Record<string, WebGLUniformLocation | null> = {};

    if (gl) {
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
        uniform float uSpin;
        uniform float uZoom;
        uniform float uTilt;
        uniform float uYaw;
        uniform float uPitch;
        uniform float uOuterRs;
        uniform float uJetStrength;
        uniform vec3 uHotCol;
        uniform vec3 uMidCol;
        uniform vec3 uCoolCol;
        uniform vec3 uPhotonCol;
        uniform vec3 uJetCol;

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
          // Support deep zoom from 0.25x (panoramic disk+jets) all the way up to 8.0x (event horizon close-up)
          vec2 uv = ((gl_FragCoord.xy - 0.5 * uRes) / min(uRes.x, uRes.y)) / max(uZoom, 0.2);

          float dist = 9.4;
          float camPitch = clamp(0.15 + uPitch, -0.95, 1.1);
          float camYaw = uYaw;

          vec3 ro = vec3(
            dist * cos(camPitch) * sin(camYaw),
            dist * sin(camPitch) + 0.35,
            dist * cos(camPitch) * cos(camYaw)
          );
          vec3 rd = normalize(lookAt(ro, vec3(0.0)) * vec3(uv, 1.55));

          float c = cos(uTilt), s = sin(uTilt);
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

          float spinBoost = 0.65 + uSpin * 0.75;
          float innerR = rs * mix(1.8, 1.32, uSpin);
          float outerR = rs * uOuterRs;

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

              if (rad > innerR && rad < outerR) {
                float radialMask = smoothstep(innerR, innerR + 0.45, rad) *
                                   (1.0 - smoothstep(outerR * 0.45, outerR, rad));

                float angle = atan(hit.z, hit.x);
                float swirlAngle = angle + (5.2 + 1.8 * uSpin) / max(rad, 0.5) - uTime * spinBoost * (1.2 / (0.25 + rad * 0.15));

                vec2 diskCoord = vec2(rad * 1.6, swirlAngle * 2.5);
                float streak = fbm(diskCoord * vec2(1.4, 3.2) + vec2(-uTime * 0.4, 0.0));
                float fine = fbm(diskCoord * vec2(5.0, 8.0));

                float density = radialMask * (0.35 + 1.15 * streak) * (0.65 + 0.5 * fine);

                vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x));
                float doppler = dot(tangent, -dir) * (0.18 + 0.16 * uSpin);

                float temp = clamp(1.0 - (rad - innerR) / (outerR - innerR) + doppler, 0.0, 1.3);
                vec3 diskCol = mix(uCoolCol, uMidCol, smoothstep(0.0, 0.65, temp));
                diskCol = mix(diskCol, uHotCol, smoothstep(0.65, 1.2, temp));
                diskCol *= (1.1 + doppler * 1.6) * 2.4;

                float alpha = clamp(density * 0.55, 0.0, 0.95);
                accum += transmittance * diskCol * alpha;
                transmittance *= (1.0 - alpha);
              }
            }

            if (uJetStrength > 0.01 && abs(pos.y) > rs * 1.1) {
              float jetAxisR = length(pos.xz);
              float jetCone = 0.22 + abs(pos.y) * 0.11;
              if (jetAxisR < jetCone * 2.2) {
                float coreMask = exp(-pow(jetAxisR / max(jetCone, 0.12), 2.0));
                float heightMask = exp(-abs(pos.y) * 0.17) * smoothstep(rs * 1.1, rs * 2.2, abs(pos.y));
                float jetPulse = 0.72 + 0.28 * fbm(vec2(abs(pos.y) * 1.4 - uTime * 2.6, atan(pos.z, pos.x) * 2.0));
                float jetEmit = coreMask * heightMask * jetPulse * uJetStrength * dt * 0.36;
                accum += transmittance * uJetCol * jetEmit;
                transmittance *= max(0.0, 1.0 - jetEmit * 0.25);
              }
            }

            float photonShell = exp(-pow((r - rs * 1.52) / (rs * 0.14), 2.0));
            float shellEmit = photonShell * dt * 0.42;
            accum += transmittance * uPhotonCol * shellEmit;
            transmittance *= max(0.0, 1.0 - shellEmit * 0.85);

            pos = nextPos;
          }

          float rimGlow = exp(-max(minR - rs * 1.45, 0.0) * 2.2) * 0.22;
          accum += uMidCol * rimGlow;

          accum = accum / (1.0 + accum * 0.65);
          accum = pow(max(accum, 0.0), vec3(1.0 / 2.2));

          float glowLum = clamp(max(max(accum.r, accum.g), accum.b) * 1.35, 0.0, 1.0);
          float finalAlpha = hitHorizon ? 1.0 : clamp(max(1.0 - transmittance, glowLum), 0.0, 1.0);
          vec3 outCol = finalAlpha > 0.001 ? accum / max(finalAlpha, 0.25) : vec3(0.0);

          gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), finalAlpha);
        }
      `;

      const compile = (type: number, src: string) => {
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

      glVs = compile(gl.VERTEX_SHADER, vsSource);
      glFs = compile(gl.FRAGMENT_SHADER, fsSource);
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

            [
              'uRes',
              'uTime',
              'uSpin',
              'uZoom',
              'uTilt',
              'uYaw',
              'uPitch',
              'uOuterRs',
              'uJetStrength',
              'uHotCol',
              'uMidCol',
              'uCoolCol',
              'uPhotonCol',
              'uJetCol',
            ].forEach((name) => {
              locs[name] = gl.getUniformLocation(glProgram!, name);
            });
            glReady = true;
          }
        }
      }
    }

    const bgStars = Array.from({ length: 130 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      size: i % 13 === 0 ? 1.8 : 0.7 + Math.random() * 1.0,
      alpha: 0.25 + Math.random() * 0.7,
      phase: Math.random() * Math.PI * 2,
      color: i % 9 === 0 ? '#bfdbfe' : i % 11 === 0 ? '#fef3c7' : '#ffffff',
    }));

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect.width));
      const h = Math.max(220, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      starCanvas.width = w;
      starCanvas.height = h;
      glCanvas.width = Math.floor(w * dpr);
      glCanvas.height = Math.floor(h * dpr);
      if (glReady && gl) {
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      }
    };
    syncSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    ro?.observe(container);

    let simTime = 0;
    let prevNow = performance.now();
    let rafId = 0;

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.05, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;
      const cur = liveRef.current;
      if (!cur.paused) {
        simTime += dt * cur.speed;
      }

      if (starCtx) {
        const w = starCanvas.width;
        const h = starCanvas.height;
        starCtx.fillStyle = '#03050c';
        starCtx.fillRect(0, 0, w, h);

        const shiftX = (cur.yaw * 70) % w;
        const shiftY = (cur.pitch * 55) % h;
        const cx = w * 0.5;
        const cy = h * 0.5;

        for (let i = 0; i < bgStars.length; i++) {
          const s = bgStars[i];
          let sx = (s.x * w - shiftX + w * 2) % w;
          let sy = (s.y * h - shiftY + h * 2) % h;

          const dx = sx - cx;
          const dy = sy - cy;
          const dist = Math.hypot(dx, dy);
          const einsteinR = Math.min(w, h) * 0.18 * Math.min(3.5, cur.zoom);
          if (dist > 6 && dist < einsteinR * 2.8) {
            const push = (einsteinR * einsteinR) / (dist * 2.2);
            sx += (dx / dist) * Math.min(34, push);
            sy += (dy / dist) * Math.min(34, push);
          }

          const twinkle = 0.72 + 0.28 * Math.sin(now * 0.0018 + s.phase);
          starCtx.beginPath();
          starCtx.arc(sx, sy, s.size, 0, Math.PI * 2);
          starCtx.fillStyle = s.color;
          starCtx.globalAlpha = s.alpha * twinkle;
          starCtx.fill();
        }
        starCtx.globalAlpha = 1;

        if (!glReady) {
          const rCore = Math.min(w, h) * 0.13 * cur.zoom;
          const [mr, mg, mb] = cur.preset.midCol.map((v) => Math.round(v * 255));
          const [hr, hg, hb] = cur.preset.hotCol.map((v) => Math.round(v * 255));
          const g = starCtx.createRadialGradient(cx, cy, rCore * 0.9, cx, cy, rCore * 3.1);
          g.addColorStop(0, `rgba(${hr},${hg},${hb},0.92)`);
          g.addColorStop(0.35, `rgba(${mr},${mg},${mb},0.55)`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          starCtx.fillStyle = g;
          starCtx.beginPath();
          starCtx.arc(cx, cy, rCore * 3.1, 0, Math.PI * 2);
          starCtx.fill();

          starCtx.beginPath();
          starCtx.arc(cx, cy, rCore, 0, Math.PI * 2);
          starCtx.fillStyle = '#000000';
          starCtx.fill();
        }
      }

      if (glReady && gl && glProgram) {
        gl.useProgram(glProgram);
        gl.uniform2f(locs.uRes, glCanvas.width, glCanvas.height);
        gl.uniform1f(locs.uTime, simTime);
        gl.uniform1f(locs.uSpin, cur.spin);
        gl.uniform1f(locs.uZoom, cur.zoom);
        gl.uniform1f(locs.uTilt, cur.preset.tiltRad);
        gl.uniform1f(locs.uYaw, cur.yaw);
        gl.uniform1f(locs.uPitch, cur.pitch);
        gl.uniform1f(locs.uOuterRs, cur.preset.diskOuterRs);
        gl.uniform1f(locs.uJetStrength, cur.preset.jetStrength);
        gl.uniform3fv(locs.uHotCol, cur.preset.hotCol);
        gl.uniform3fv(locs.uMidCol, cur.preset.midCol);
        gl.uniform3fv(locs.uCoolCol, cur.preset.coolCol);
        gl.uniform3fv(locs.uPhotonCol, cur.preset.photonCol);
        gl.uniform3fv(locs.uJetCol, cur.preset.jetCol);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      if (gl) {
        if (glBuf) gl.deleteBuffer(glBuf);
        if (glProgram) gl.deleteProgram(glProgram);
        if (glVs) gl.deleteShader(glVs);
        if (glFs) gl.deleteShader(glFs);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
          active: true,
          x: e.clientX,
          y: e.clientY,
          yaw0: yaw,
          pitch0: pitch,
        };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        onOrbitChange(
          dragRef.current.yaw0 - dx * 0.008,
          Math.min(0.95, Math.max(-0.85, dragRef.current.pitch0 + dy * 0.007))
        );
      }}
      onPointerUp={(e) => {
        dragRef.current.active = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {}
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
      }}
      className="relative w-full h-full min-h-[260px] overflow-hidden cursor-grab active:cursor-grabbing select-none touch-none bg-[#03050c]"
    >
      <canvas ref={starCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <canvas ref={glCanvasRef} className="absolute inset-0 w-full h-full pointer-events-none" />
      <div className="absolute bottom-2 left-3 text-[10px] font-mono text-zinc-400/80 pointer-events-none">
        Kéo xoay camera · Cuộn phóng to tới {zoom.toFixed(1)}× (tối đa 8×)
      </div>
    </div>
  );
};

// ============================================================================
// 2. Spacetime Gravity Grid + Aligned WebGL Black Hole / Earth / Light Stretch
// ============================================================================

interface BlackHoleGravityGridProps {
  preset: BlackHolePreset;
  spin: number;
  zoom: number;
  speed: number;
  paused: boolean;
  yaw: number;
  pitch: number;
  pan: { x: number; y: number };
  gridBodyMode: GridBodyMode;
  gridStyle: GridVisualStyle;
  lightStretch: boolean;
  wellDepth: number;
  gridExtent: number;
  gridOffsetX: number;
  gridOffsetY: number;
  bodyScale: number;
  bodyElevation: number;
  onGridBodyModeChange: (mode: GridBodyMode) => void;
  onGridStyleChange: (style: GridVisualStyle) => void;
  onLightStretchToggle: () => void;
  onGridParamChange: (patch: Partial<PhysicsSimParams>) => void;
  onResetGridNormal: () => void;
  onOrbitChange: (yaw: number, pitch: number) => void;
  onPanChange: (pan: { x: number; y: number }) => void;
  onZoomDelta: (factor: number) => void;
  onResetCamera: () => void;
}

const BlackHoleGravityGridCanvas: React.FC<BlackHoleGravityGridProps> = ({
  preset,
  spin,
  zoom,
  speed,
  paused,
  yaw,
  pitch,
  pan,
  gridBodyMode,
  gridStyle,
  lightStretch,
  wellDepth,
  gridExtent,
  gridOffsetX,
  gridOffsetY,
  bodyScale,
  bodyElevation,
  onGridBodyModeChange,
  onGridStyleChange,
  onLightStretchToggle,
  onGridParamChange,
  onResetGridNormal,
  onOrbitChange,
  onPanChange,
  onZoomDelta,
  onResetCamera,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const gridCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bhGlCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<GeodesicParticle[]>([]);
  const nextIdRef = useRef(10);
  const shotOffsetRef = useRef(0);
  const lastAutoStreamRef = useRef(0);
  const [dragMode, setDragMode] = useState<'rotate' | 'pan'>('rotate');
  const [showGridSettings, setShowGridSettings] = useState(false);

  const seedDefaultParticles = useCallback(() => {
    particlesRef.current = [
      createOrbitingStarParticle(1, 4.2, 1.0, 0.94, '#93c5fd'),
      createOrbitingStarParticle(2, 6.6, 1.0, 1.05, '#c4b5fd'),
      createPhotonParticle(3, 2.35, -10.5, '#67e8f9'),
      createPhotonParticle(4, -3.1, -10.5, '#38bdf8'),
    ];
  }, []);

  useEffect(() => {
    ensureEarthTextureLoaded();
    seedDefaultParticles();
  }, [preset.id, seedDefaultParticles]);

  const liveRef = useRef({
    preset,
    spin,
    zoom,
    speed,
    paused,
    yaw,
    pitch,
    pan,
    gridBodyMode,
    gridStyle,
    lightStretch,
    wellDepth,
    gridExtent,
    gridOffsetX,
    gridOffsetY,
    bodyScale,
    bodyElevation,
  });
  liveRef.current = {
    preset,
    spin,
    zoom,
    speed,
    paused,
    yaw,
    pitch,
    pan,
    gridBodyMode,
    gridStyle,
    lightStretch,
    wellDepth,
    gridExtent,
    gridOffsetX,
    gridOffsetY,
    bodyScale,
    bodyElevation,
  };

  const dragRef = useRef<{
    active: boolean;
    isPan: boolean;
    x: number;
    y: number;
    yaw0: number;
    pitch0: number;
    panX0: number;
    panY0: number;
  }>({
    active: false,
    isPan: false,
    x: 0,
    y: 0,
    yaw0: 0,
    pitch0: 0,
    panX0: 0,
    panY0: 0,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      onZoomDelta(e.deltaY < 0 ? 1.15 : 1 / 1.15);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onZoomDelta]);

  const handleSpawnPhoton = () => {
    const offsets = [2.05, 2.55, 1.78, -2.3, 3.2, -1.85];
    const y0 = offsets[shotOffsetRef.current % offsets.length];
    shotOffsetRef.current += 1;
    const startX = -Math.max(10, gridExtent * 0.85);
    particlesRef.current.push(createPhotonParticle(nextIdRef.current++, y0, startX, '#67e8f9'));
    if (particlesRef.current.length > 28) particlesRef.current.shift();
  };

  const handleSpawnBeam = () => {
    const ys = [-4.2, -2.8, -1.75, 1.75, 2.8, 4.2];
    const startX = -Math.max(10, gridExtent * 0.85);
    ys.forEach((y0) => {
      particlesRef.current.push(createPhotonParticle(nextIdRef.current++, y0, startX, '#38bdf8'));
    });
    if (particlesRef.current.length > 34) {
      particlesRef.current = particlesRef.current.slice(-28);
    }
  };

  const handleSpawnStar = () => {
    const r = 3.2 + Math.random() * 4.2;
    const vFactor = 0.82 + Math.random() * 0.34;
    particlesRef.current.push(createOrbitingStarParticle(nextIdRef.current++, r, 1.0, vFactor, '#67e8f9'));
    if (particlesRef.current.length > 28) particlesRef.current.shift();
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = gridCanvasRef.current;
    const glCanvas = bhGlCanvasRef.current;
    if (!container || !canvas || !glCanvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const gl = glCanvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      powerPreference: 'high-performance',
    }) as WebGLRenderingContext | null;

    let glProgram: WebGLProgram | null = null;
    let glBuf: WebGLBuffer | null = null;
    let glVs: WebGLShader | null = null;
    let glFs: WebGLShader | null = null;
    let glReady = false;
    const locs: Record<string, WebGLUniformLocation | null> = {};

    if (gl) {
      const vsSource = `
        attribute vec2 aPos;
        void main() {
          gl_Position = vec4(aPos, 0.0, 1.0);
        }
      `;
      // Aligned WebGL Black Hole shader whose pitch & yaw match the 3D grid projection plane directly
      const fsSource = `
        precision highp float;

        uniform vec2 uRes;
        uniform vec2 uCenter;
        uniform float uScale;
        uniform float uTime;
        uniform float uSpin;
        uniform float uTilt;
        uniform float uYaw;
        uniform float uPitch;
        uniform float uOuterRs;
        uniform float uJetStrength;
        uniform vec3 uHotCol;
        uniform vec3 uMidCol;
        uniform vec3 uCoolCol;
        uniform vec3 uPhotonCol;
        uniform vec3 uJetCol;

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
          for (int i = 0; i < 4; i++) {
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
          float minRes = min(uRes.x, uRes.y);
          vec2 uv = ((gl_FragCoord.xy - uCenter) / max(minRes, 1.0)) / max(uScale, 0.002);
          if (length(uv) > 2.4) {
            gl_FragColor = vec4(0.0);
            return;
          }

          // Match exact elevation & azimuth of the spacetime grid projection
          float camPitch = clamp(0.72 + uPitch * 0.55, 0.18, 1.25);
          float camYaw = uYaw * 0.6;
          float dist = 9.4;

          vec3 ro = vec3(
            dist * cos(camPitch) * sin(camYaw),
            dist * sin(camPitch),
            dist * cos(camPitch) * cos(camYaw)
          );
          vec3 rd = normalize(lookAt(ro, vec3(0.0)) * vec3(uv, 1.55));

          float c = cos(uTilt), s = sin(uTilt);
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
          float innerR = rs * mix(1.75, 1.32, uSpin);
          float outerR = rs * uOuterRs;

          const int STEPS = 84;
          for (int i = 0; i < STEPS; i++) {
            float r = length(pos);
            minR = min(minR, r);

            if (r < rs * 0.98) {
              transmittance = 0.0;
              hitHorizon = true;
              break;
            }
            if (r > 28.0) break;

            float dt = clamp(r * 0.065, 0.02, 0.48);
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

              if (rad > innerR && rad < outerR) {
                float radialMask = smoothstep(innerR, innerR + 0.45, rad) *
                                   (1.0 - smoothstep(outerR * 0.45, outerR, rad));
                float angle = atan(hit.z, hit.x);
                float swirlAngle = angle + 5.8 / max(rad, 0.5) - uTime * (1.2 / (0.25 + rad * 0.15));
                vec2 diskCoord = vec2(rad * 1.6, swirlAngle * 2.5);
                float streak = fbm(diskCoord * vec2(1.4, 3.2) + vec2(-uTime * 0.4, 0.0));
                float density = radialMask * (0.45 + 1.1 * streak);

                vec3 tangent = normalize(vec3(-hit.z, 0.0, hit.x));
                float doppler = dot(tangent, -dir) * 0.25;
                float temp = clamp(1.0 - (rad - innerR) / (outerR - innerR) + doppler, 0.0, 1.3);
                vec3 diskCol = mix(uCoolCol, uMidCol, smoothstep(0.0, 0.65, temp));
                diskCol = mix(diskCol, uHotCol, smoothstep(0.65, 1.2, temp));
                diskCol *= (1.1 + doppler * 1.6) * 2.3;

                float alpha = clamp(density * 0.55, 0.0, 0.95);
                accum += transmittance * diskCol * alpha;
                transmittance *= (1.0 - alpha);
              }
            }

            if (uJetStrength > 0.01 && abs(pos.y) > rs * 1.1) {
              float jetAxisR = length(pos.xz);
              float jetCone = 0.22 + abs(pos.y) * 0.11;
              if (jetAxisR < jetCone * 2.0) {
                float coreMask = exp(-pow(jetAxisR / max(jetCone, 0.12), 2.0));
                float heightMask = exp(-abs(pos.y) * 0.19) * smoothstep(rs * 1.1, rs * 2.0, abs(pos.y));
                float jetEmit = coreMask * heightMask * uJetStrength * dt * 0.34;
                accum += transmittance * uJetCol * jetEmit;
                transmittance *= max(0.0, 1.0 - jetEmit * 0.25);
              }
            }

            float photonShell = exp(-pow((r - rs * 1.52) / (rs * 0.15), 2.0));
            float shellEmit = photonShell * dt * 0.42;
            accum += transmittance * uPhotonCol * shellEmit;
            transmittance *= max(0.0, 1.0 - shellEmit * 0.85);

            pos = nextPos;
          }

          float rimGlow = exp(-max(minR - rs * 1.45, 0.0) * 2.2) * 0.22;
          accum += uMidCol * rimGlow;

          accum = accum / (1.0 + accum * 0.65);
          accum = pow(max(accum, 0.0), vec3(1.0 / 2.2));

          float glowLum = clamp(max(max(accum.r, accum.g), accum.b) * 1.35, 0.0, 1.0);
          float finalAlpha = hitHorizon ? 1.0 : clamp(max(1.0 - transmittance, glowLum), 0.0, 1.0);
          vec3 outCol = finalAlpha > 0.001 ? accum / max(finalAlpha, 0.25) : vec3(0.0);

          gl_FragColor = vec4(clamp(outCol, 0.0, 1.0), finalAlpha);
        }
      `;

      const compile = (type: number, src: string) => {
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
      glVs = compile(gl.VERTEX_SHADER, vsSource);
      glFs = compile(gl.FRAGMENT_SHADER, fsSource);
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
            [
              'uRes',
              'uCenter',
              'uScale',
              'uTime',
              'uSpin',
              'uTilt',
              'uYaw',
              'uPitch',
              'uOuterRs',
              'uJetStrength',
              'uHotCol',
              'uMidCol',
              'uCoolCol',
              'uPhotonCol',
              'uJetCol',
            ].forEach((n) => {
              locs[n] = gl.getUniformLocation(glProgram!, n);
            });
            glReady = true;
          }
        }
      }
    }

    let glDpr = Math.min(window.devicePixelRatio || 1, 1.25);
    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(260, Math.floor(rect.width));
      const h = Math.max(220, Math.floor(rect.height));
      canvas.width = w;
      canvas.height = h;
      glDpr = Math.min(window.devicePixelRatio || 1, 1.25);
      glCanvas.width = Math.floor(w * glDpr);
      glCanvas.height = Math.floor(h * glDpr);
      if (glReady && gl) {
        gl.viewport(0, 0, glCanvas.width, glCanvas.height);
      }
    };
    syncSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    ro?.observe(container);

    let simTime = 0;
    let prevNow = performance.now();
    let rafId = 0;

    const project = (
      x: number,
      z: number,
      yDepth: number,
      w: number,
      h: number,
      camYaw: number,
      camPitch: number,
      camZoom: number,
      camPan: { x: number; y: number },
      offsetX: number,
      offsetY: number
    ) => {
      const cosY = Math.cos(camYaw);
      const sinY = Math.sin(camYaw);
      const rx = x * cosY - z * sinY;
      const rz = x * sinY + z * cosY;

      const tiltAngle = Math.min(1.57, Math.max(0.01, 0.78 + camPitch));
      const cosP = Math.cos(tiltAngle);
      const sinP = Math.sin(tiltAngle);
      const ry = yDepth * cosP - rz * sinP;
      const depth = yDepth * sinP + rz * cosP;

      const scale = (Math.min(w, h) / 22.0) * camZoom;
      const persp = 32 / Math.max(5, 32 + depth * 0.52);
      return {
        sx: w * 0.5 + camPan.x + offsetX * 18 + rx * scale * persp,
        sy: h * 0.42 + camPan.y + offsetY * 18 - ry * scale * persp,
        persp,
      };
    };

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const dt = Math.min(0.04, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;
      const cur = liveRef.current;

      const escRadius = Math.max(14, cur.gridExtent * 1.15);
      if (!cur.paused) {
        simTime += dt * cur.speed;
        const simDt = dt * cur.speed * 2.6;
        particlesRef.current = particlesRef.current
          .map((p) => stepGeodesicParticle(p, simDt, 1.0, cur.spin, escRadius))
          .filter((p) => p.age < 42);

        // Keep light rays streaming continuously when Light Stretch mode is active
        if (cur.lightStretch && simTime - lastAutoStreamRef.current > 1.35) {
          lastAutoStreamRef.current = simTime;
          const activePhotons = particlesRef.current.filter((p) => p.isPhoton && !p.captured && !p.escaped);
          if (activePhotons.length < 5) {
            const impactYs = [-2.6, 1.9, -1.65, 2.85];
            const y0 = impactYs[shotOffsetRef.current % impactYs.length];
            shotOffsetRef.current += 1;
            particlesRef.current.push(
              createPhotonParticle(nextIdRef.current++, y0, -Math.max(10, cur.gridExtent * 0.85), '#67e8f9')
            );
            if (particlesRef.current.length > 28) particlesRef.current.shift();
          }
        }
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = cur.gridStyle === 'classic' ? '#020408' : '#040810';
      ctx.fillRect(0, 0, w, h);

      const gridN = 28;
      const extent = cur.gridExtent;
      const depthScale = cur.wellDepth;
      const extraMasses = particlesRef.current
        .filter((p) => !p.isPhoton && !p.captured && !p.escaped)
        .slice(0, 4)
        .map((p) => ({ x: p.x, z: p.y, massRatio: 0.08 }));

      const verts = computeGravityGridMesh(gridN, extent, 1.0, cur.spin, extraMasses, depthScale);
      const stride = gridN + 1;
      const [ar, ag, ab] = cur.preset.midCol.map((v) => Math.round(v * 255));
      const isCyan = cur.gridStyle === 'cyan';

      const pAt = (vx: number, vz: number, vy: number) =>
        project(vx, vz, vy, w, h, cur.yaw, cur.pitch, cur.zoom, cur.pan, cur.gridOffsetX, cur.gridOffsetY);

      const drawGridLine = (getVert: (k: number) => (typeof verts)[number]) => {
        for (let k = 0; k < gridN; k++) {
          const v0 = getVert(k);
          const v1 = getVert(k + 1);
          const p0 = pAt(v0.x, v0.z, v0.yDepth);
          const p1 = pAt(v1.x, v1.z, v1.yDepth);
          const strain = 0.5 * (v0.strain + v1.strain);

          ctx.beginPath();
          ctx.moveTo(p0.sx, p0.sy);
          ctx.lineTo(p1.sx, p1.sy);
          if (isCyan) {
            ctx.strokeStyle =
              strain > 0.42
                ? `rgba(45, 212, 191, ${(0.34 + strain * 0.58).toFixed(2)})`
                : `rgba(20, 184, 166, ${(0.22 + strain * 0.48).toFixed(2)})`;
          } else {
            ctx.strokeStyle =
              strain > 0.45
                ? `rgba(248, 250, 252, ${(0.45 + strain * 0.45).toFixed(2)})`
                : `rgba(226, 232, 240, ${(0.24 + strain * 0.42).toFixed(2)})`;
          }
          ctx.lineWidth = strain > 0.55 ? 1.25 : 0.9;
          ctx.stroke();
        }
      };

      for (let iz = 0; iz <= gridN; iz++) {
        drawGridLine((ix) => verts[iz * stride + ix]);
      }
      for (let ix = 0; ix <= gridN; ix++) {
        drawGridLine((iz) => verts[iz * stride + ix]);
      }

      const wellDepthAt = (x: number, z: number) =>
        computeWellDepthAt(x, z, 1.0, cur.spin, depthScale);

      // Concentric gravity-well throat contours (deep funnel ring ribs)
      const drawRingOnWell = (radius: number, stroke: string, dashed = false, lineWidth = 1.1) => {
        const yWell = wellDepthAt(radius, 0);
        ctx.save();
        if (dashed) ctx.setLineDash([4, 4]);
        ctx.beginPath();
        const segs = 64;
        for (let i = 0; i <= segs; i++) {
          const ang = (i / segs) * Math.PI * 2;
          const pt = pAt(Math.cos(ang) * radius, Math.sin(ang) * radius, yWell);
          if (i === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.closePath();
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
        ctx.restore();
      };

      const iscoR = computeIscoRadius(1.0, cur.spin);
      if (isCyan) {
        for (const rRib of [0.75, 1.25, 1.9, 2.8, 4.0]) {
          drawRingOnWell(rRib, 'rgba(45, 212, 191, 0.22)', false, 0.9);
        }
      }
      drawRingOnWell(iscoR, 'rgba(96, 165, 250, 0.42)', true);
      drawRingOnWell(1.5, 'rgba(250, 204, 21, 0.65)', true);
      drawRingOnWell(1.0, isCyan ? 'rgba(45, 212, 191, 0.78)' : `rgba(${ar}, ${ag}, ${ab}, 0.8)`, false, 1.2);

      // Relativistic Light Stretching Wavefronts (sweeping bent & elongated light sheets across deep well)
      if (cur.lightStretch) {
        const waveCount = 3;
        for (let wIdx = 0; wIdx < waveCount; wIdx++) {
          const baseX = -extent * 0.85 + (((simTime * 3.4 + wIdx * ((extent * 1.7) / waveCount)) % (extent * 1.7)));
          const segs = 44;
          for (let k = 0; k < segs; k++) {
            const z0 = -extent * 0.65 + (k / segs) * (extent * 1.3);
            const z1 = -extent * 0.65 + ((k + 1) / segs) * (extent * 1.3);
            const zm = 0.5 * (z0 + z1);
            const r0 = Math.max(0.85, Math.hypot(baseX, z0));
            const r1 = Math.max(0.85, Math.hypot(baseX, z1));
            const rm = 0.5 * (r0 + r1);

            // Gravitational time-dilation lag delays wave center near throat -> stretched optical wavefront!
            const lag0 = -(1.45 * depthScale) / Math.pow(r0 + 0.35, 1.15);
            const lag1 = -(1.45 * depthScale) / Math.pow(r1 + 0.35, 1.15);
            const wx0 = baseX + lag0;
            const wx1 = baseX + lag1;

            const pt0 = pAt(wx0, z0, wellDepthAt(wx0, z0) + 0.08);
            const pt1 = pAt(wx1, z1, wellDepthAt(wx1, z1) + 0.08);

            const nm = computeStretchedLightWavelengthNm(rm, 465, depthScale);
            ctx.beginPath();
            ctx.moveTo(pt0.sx, pt0.sy);
            ctx.lineTo(pt1.sx, pt1.sy);
            ctx.strokeStyle = wavelengthNmToRgb(nm);
            ctx.globalAlpha = 0.72;
            ctx.lineWidth = rm < 3.2 ? 2.2 : 1.4;
            ctx.stroke();
          }
          ctx.globalAlpha = 1;
        }
      }

      // Geodesic photon wavepackets (stretched & redshifted) & orbiting tidal stars
      for (const p of particlesRef.current) {
        if (p.trail.length > 1) {
          if (p.isPhoton && cur.lightStretch) {
            // Render stretched sinusoidal light wavepacket with gravitational redshift along curved grid
            for (let idx = 1; idx < p.trail.length; idx++) {
              const tp0 = p.trail[idx - 1];
              const tp1 = p.trail[idx];
              const rm = Math.max(1.06, Math.hypot(tp1.x, tp1.y));
              const stretch = computeGravitationalRedshiftFactor(rm, depthScale);
              const waveNm = computeStretchedLightWavelengthNm(rm, 460, depthScale);
              const p0 = pAt(tp0.x, tp0.y, wellDepthAt(tp0.x, tp0.y) + 0.06);
              const p1 = pAt(tp1.x, tp1.y, wellDepthAt(tp1.x, tp1.y) + 0.06);

              const dx = p1.sx - p0.sx;
              const dy = p1.sy - p0.sy;
              const segLen = Math.hypot(dx, dy) || 1;
              const nx = -dy / segLen;
              const ny = dx / segLen;
              const osc = Math.sin(idx * (0.85 / Math.min(2.6, stretch)) - simTime * 7.5);
              const amp = Math.min(6.5, 1.5 + (stretch - 1) * 2.2);

              ctx.beginPath();
              ctx.moveTo(p0.sx, p0.sy);
              ctx.lineTo(p1.sx + nx * osc * amp, p1.sy + ny * osc * amp);
              ctx.strokeStyle = wavelengthNmToRgb(waveNm);
              ctx.globalAlpha = p.captured ? 0.45 : 0.9;
              ctx.lineWidth = Math.min(2.8, 1.4 + (stretch - 1) * 0.45);
              ctx.stroke();
            }
            ctx.globalAlpha = 1;
          } else {
            ctx.beginPath();
            p.trail.forEach((tp, idx) => {
              const pt = pAt(tp.x, tp.y, wellDepthAt(tp.x, tp.y));
              if (idx === 0) ctx.moveTo(pt.sx, pt.sy);
              else ctx.lineTo(pt.sx, pt.sy);
            });
            ctx.strokeStyle = p.color;
            ctx.globalAlpha = p.captured ? 0.35 : 0.85;
            ctx.lineWidth = p.isPhoton ? 1.5 : 1.35;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
        }
        if (!p.captured && !p.escaped) {
          const rNow = Math.max(1.06, Math.hypot(p.x, p.y));
          const head = pAt(p.x, p.y, wellDepthAt(p.x, p.y));
          if (!p.isPhoton && cur.lightStretch && rNow < 4.5) {
            // Tidal stretching / spaghettification ellipse pointed toward center well
            const wellCenter = pAt(0, 0, wellDepthAt(0, 0));
            const ang = Math.atan2(wellCenter.sy - head.sy, wellCenter.sx - head.sx);
            const stretchRatio = Math.min(3.2, 1.2 + (4.5 - rNow) * 0.55);
            ctx.save();
            ctx.translate(head.sx, head.sy);
            ctx.rotate(ang);
            ctx.beginPath();
            ctx.ellipse(0, 0, 3.8 * stretchRatio, 3.8 / Math.sqrt(stretchRatio), 0, 0, Math.PI * 2);
            ctx.fillStyle = p.color;
            ctx.fill();
            ctx.restore();
          } else {
            const photonCol =
              p.isPhoton && cur.lightStretch
                ? wavelengthNmToRgb(computeStretchedLightWavelengthNm(rNow, 460, depthScale))
                : p.color;
            ctx.beginPath();
            ctx.arc(head.sx, head.sy, p.isPhoton ? 2.8 : 3.8, 0, Math.PI * 2);
            ctx.fillStyle = photonCol;
            ctx.fill();
          }
        }
      }

      // Compute central body anchor on top of the funnel / grid rim ("nằm trên cái hố chứ ko nằm trong cái hố")
      const throatY = wellDepthAt(0, 0);
      const anchorWorldY = 0.0 + cur.bodyElevation;
      const centerPt = pAt(0, 0, anchorWorldY);
      const throatBottomPt = pAt(0, 0, throatY);

      if (cur.gridBodyMode === 'none') {
        // Hide central celestial body -> clear WebGL overlay completely to expose pure spacetime well + stretched light
        if (glReady && gl) {
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
      } else if (cur.gridBodyMode === 'earth') {
        if (glReady && gl) {
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
        // Real textured rotating Earth nestled cleanly in the spacetime depression (matching reference image 1)
        const earthRadius = Math.max(10, (Math.min(w, h) / 14.5) * cur.bodyScale * cur.zoom * centerPt.persp);
        // Subtle gravity contact shadow inside the funnel throat
        ctx.beginPath();
        ctx.ellipse(
          throatBottomPt.sx,
          throatBottomPt.sy,
          earthRadius * 0.9,
          earthRadius * 0.34,
          0,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fill();
        drawEarthSphere(ctx, centerPt.sx, centerPt.sy, earthRadius, simTime);
      } else {
        // Vertical gravitational tether / projection ring from upper black hole down to funnel throat
        if (Math.abs(centerPt.sy - throatBottomPt.sy) > 6) {
          ctx.save();
          ctx.setLineDash([3, 4]);
          ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, 0.32)`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(centerPt.sx, centerPt.sy);
          ctx.lineTo(throatBottomPt.sx, throatBottomPt.sy);
          ctx.stroke();
          ctx.restore();
        }

        // Render compact WebGL Black Hole aligned in 3D with the Grid orientation
        if (glReady && gl && glProgram) {
          const miniScale = Math.min(3.2, Math.max(0.04, 0.125 * cur.bodyScale * cur.zoom * centerPt.persp));
          gl.useProgram(glProgram);
          gl.uniform2f(locs.uRes, glCanvas.width, glCanvas.height);
          gl.uniform2f(locs.uCenter, centerPt.sx * glDpr, glCanvas.height - centerPt.sy * glDpr);
          gl.uniform1f(locs.uScale, miniScale);
          gl.uniform1f(locs.uTime, simTime);
          gl.uniform1f(locs.uSpin, cur.spin);
          gl.uniform1f(locs.uTilt, 0.0); // Coplanar with the Grid plane so rotating/tilting Grid tilts BH identically
          gl.uniform1f(locs.uYaw, cur.yaw);
          gl.uniform1f(locs.uPitch, cur.pitch);
          gl.uniform1f(locs.uOuterRs, cur.preset.diskOuterRs);
          gl.uniform1f(locs.uJetStrength, cur.preset.jetStrength);
          gl.uniform3fv(locs.uHotCol, cur.preset.hotCol);
          gl.uniform3fv(locs.uMidCol, cur.preset.midCol);
          gl.uniform3fv(locs.uCoolCol, cur.preset.coolCol);
          gl.uniform3fv(locs.uPhotonCol, cur.preset.photonCol);
          gl.uniform3fv(locs.uJetCol, cur.preset.jetCol);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        } else {
          const sphereR = Math.max(6, (Math.min(w, h) / 34) * cur.bodyScale * cur.zoom * centerPt.persp);
          ctx.beginPath();
          ctx.arc(centerPt.sx, centerPt.sy, sphereR, 0, Math.PI * 2);
          ctx.fillStyle = '#000000';
          ctx.fill();
          ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, 0.9)`;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }

      ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
      ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
      const statusText =
        cur.gridBodyMode === 'earth'
          ? `Trái Đất · Độ lún = ${depthScale.toFixed(2)}× · Lưới = ${Math.round(extent * 2)}m · Zoom = ${cur.zoom.toFixed(1)}×`
          : cur.gridBodyMode === 'none'
            ? `Lưới không-thời gian thuần · Độ lún = ${depthScale.toFixed(2)}×${cur.lightStretch ? ' · Kéo giãn ánh sáng ON' : ''} · Zoom = ${cur.zoom.toFixed(1)}×`
            : `Rs = 1.0 · ISCO = ${iscoR.toFixed(2)} Rs · Lún = ${depthScale.toFixed(2)}× · Zoom = ${cur.zoom.toFixed(1)}×`;
      ctx.fillText(statusText, 12, h - 12);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      if (gl) {
        if (glBuf) gl.deleteBuffer(glBuf);
        if (glProgram) gl.deleteProgram(glProgram);
        if (glVs) gl.deleteShader(glVs);
        if (glFs) gl.deleteShader(glFs);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('button, input, label, .grid-settings-panel')) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const shouldPan = dragMode === 'pan' || e.button === 2 || e.button === 1 || e.shiftKey;
        dragRef.current = {
          active: true,
          isPan: shouldPan,
          x: e.clientX,
          y: e.clientY,
          yaw0: yaw,
          pitch0: pitch,
          panX0: pan.x,
          panY0: pan.y,
        };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.x;
        const dy = e.clientY - dragRef.current.y;
        if (dragRef.current.isPan) {
          onPanChange({
            x: Math.min(900, Math.max(-900, dragRef.current.panX0 + dx)),
            y: Math.min(700, Math.max(-700, dragRef.current.panY0 + dy)),
          });
        } else {
          onOrbitChange(
            dragRef.current.yaw0 - dx * 0.008,
            Math.min(1.57, Math.max(-1.57, dragRef.current.pitch0 + dy * 0.007))
          );
        }
      }}
      onPointerUp={(e) => {
        dragRef.current.active = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {}
      }}
      onPointerCancel={() => {
        dragRef.current.active = false;
      }}
      className={`relative w-full h-full min-h-[260px] overflow-hidden select-none touch-none bg-[#040810] ${
        dragMode === 'pan' ? 'cursor-move' : 'cursor-grab active:cursor-grabbing'
      }`}
    >
      <canvas ref={gridCanvasRef} className="absolute inset-0 block w-full h-full pointer-events-none" />
      <canvas ref={bhGlCanvasRef} className="absolute inset-0 block w-full h-full pointer-events-none" />

      {/* Minimalist Top-Left Grid Controls: Rotate/Pan/Body/LightStretch/Settings */}
      <div className="absolute top-2.5 left-2.5 flex flex-wrap items-center gap-1 z-10 max-w-[68%]">
        <button
          type="button"
          onClick={() => setDragMode('rotate')}
          title="Kéo để xoay góc nhìn 3D"
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
            dragMode === 'rotate'
              ? 'border-white/40 bg-white/20 text-white'
              : 'border-white/15 bg-black/60 text-zinc-300 hover:bg-white/10'
          }`}
        >
          <RotateCw size={11} />
          <span>Xoay</span>
        </button>
        <button
          type="button"
          onClick={() => setDragMode('pan')}
          title="Kéo để di chuyển vị trí lưới"
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
            dragMode === 'pan'
              ? 'border-white/40 bg-white/20 text-white'
              : 'border-white/15 bg-black/60 text-zinc-300 hover:bg-white/10'
          }`}
        >
          <Move size={11} />
          <span>Di chuyển</span>
        </button>
        <button
          type="button"
          onClick={onResetCamera}
          title="Đưa về giữa khung"
          className="px-2 py-1 rounded border border-white/15 bg-black/60 hover:bg-white/15 text-zinc-300 text-[11px]"
        >
          Tâm
        </button>

        {/* Central Body Mode Switcher: Hố đen | Trái Đất | Ẩn thiên thể */}
        <div className="inline-flex items-center rounded border border-white/15 bg-black/65 p-0.5">
          {(
            [
              { id: 'blackhole', label: 'Hố đen' },
              { id: 'earth', label: 'Trái Đất' },
              { id: 'none', label: 'Ẩn thiên thể' },
            ] as const
          ).map((bm) => (
            <button
              key={bm.id}
              type="button"
              onClick={() => onGridBodyModeChange(bm.id)}
              className={`px-1.5 py-0.5 rounded text-[11px] transition-colors ${
                gridBodyMode === bm.id
                  ? 'bg-white/20 text-white font-medium'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {bm.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onLightStretchToggle}
          title="Mô phỏng ánh sáng bị kéo giãn và dịch chuyển đỏ hấp dẫn"
          className={`px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
            lightStretch
              ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
              : 'border-white/15 bg-black/60 text-zinc-300 hover:bg-white/10'
          }`}
        >
          Kéo giãn sáng
        </button>

        <button
          type="button"
          onClick={() => setShowGridSettings((v) => !v)}
          title="Điều chỉnh vị trí, độ lún và cỡ lưới"
          className={`inline-flex items-center gap-1 px-2 py-1 rounded border text-[11px] font-medium transition-colors ${
            showGridSettings
              ? 'border-white/40 bg-white/20 text-white'
              : 'border-white/15 bg-black/60 text-zinc-300 hover:bg-white/10'
          }`}
        >
          <SlidersHorizontal size={11} />
          <span>Cài đặt</span>
        </button>
      </div>

      {/* Top-Right Geodesic Spawners */}
      <div className="absolute top-2.5 right-2.5 flex flex-wrap items-center gap-1.5 z-10">
        <button
          type="button"
          onClick={handleSpawnPhoton}
          className="px-2 py-1 rounded border border-cyan-400/35 bg-black/60 hover:bg-cyan-500/20 text-cyan-200 text-[11px] font-medium transition-colors"
        >
          + Photon
        </button>
        <button
          type="button"
          onClick={handleSpawnBeam}
          className="px-2 py-1 rounded border border-white/15 bg-black/60 hover:bg-white/15 text-zinc-200 text-[11px] font-medium transition-colors"
        >
          + Chùm tia
        </button>
        <button
          type="button"
          onClick={handleSpawnStar}
          className="px-2 py-1 rounded border border-sky-400/35 bg-black/60 hover:bg-sky-500/20 text-sky-200 text-[11px] font-medium transition-colors"
        >
          + Vật quỹ đạo
        </button>
        <button
          type="button"
          onClick={seedDefaultParticles}
          title="Đặt lại hạt quỹ đạo"
          className="p-1 rounded border border-white/15 bg-black/60 hover:bg-white/15 text-zinc-300 transition-colors"
        >
          <RotateCcw size={12} />
        </button>
      </div>

      {/* Collapsible Minimalist Grid Geometry & Position Settings Drawer */}
      {showGridSettings && (
        <div className="grid-settings-panel absolute bottom-8 left-2.5 right-2.5 z-20 rounded-lg border border-white/15 bg-black/80 px-3 py-2 text-[11px] text-zinc-300">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <label className="flex items-center gap-1.5">
              <span className="shrink-0">Độ lún ({wellDepth.toFixed(2)}×)</span>
              <input
                type="range"
                min="0.4"
                max="3.0"
                step="0.05"
                value={wellDepth}
                onChange={(e) => onGridParamChange({ wellDepth: Number(e.target.value) })}
                className="w-20 accent-cyan-400"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="shrink-0">Lưới to ({Math.round(gridExtent * 2)}m)</span>
              <input
                type="range"
                min="8"
                max="26"
                step="1"
                value={gridExtent}
                onChange={(e) => onGridParamChange({ gridExtent: Number(e.target.value) })}
                className="w-20 accent-cyan-400"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="shrink-0">Vị trí X ({gridOffsetX.toFixed(1)})</span>
              <input
                type="range"
                min="-10"
                max="10"
                step="0.5"
                value={gridOffsetX}
                onChange={(e) => onGridParamChange({ gridOffsetX: Number(e.target.value) })}
                className="w-16"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="shrink-0">Vị trí Y ({gridOffsetY.toFixed(1)})</span>
              <input
                type="range"
                min="-8"
                max="8"
                step="0.5"
                value={gridOffsetY}
                onChange={(e) => onGridParamChange({ gridOffsetY: Number(e.target.value) })}
                className="w-16"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="shrink-0">Cỡ vật ({bodyScale.toFixed(2)}×)</span>
              <input
                type="range"
                min="0.25"
                max="1.6"
                step="0.05"
                value={bodyScale}
                onChange={(e) => onGridParamChange({ bodyScale: Number(e.target.value) })}
                className="w-16"
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="shrink-0">Độ cao ({bodyElevation.toFixed(2)})</span>
              <input
                type="range"
                min="-1.2"
                max="2.2"
                step="0.05"
                value={bodyElevation}
                onChange={(e) => onGridParamChange({ bodyElevation: Number(e.target.value) })}
                className="w-16"
              />
            </label>

            <div className="inline-flex items-center gap-1 ml-auto">
              <button
                type="button"
                onClick={() => onGridStyleChange(gridStyle === 'cyan' ? 'classic' : 'cyan')}
                className="px-2 py-0.5 rounded border border-white/15 bg-white/10 hover:bg-white/20 text-zinc-200 text-[11px]"
              >
                {gridStyle === 'cyan' ? 'Màu: Lục lam' : 'Màu: Trắng'}
              </button>
              <button
                type="button"
                onClick={onResetGridNormal}
                className="px-2 py-0.5 rounded border border-white/20 bg-white/15 hover:bg-white/25 text-white text-[11px] font-medium"
                title="Đưa thông số lưới về mức bình thường"
              >
                Về bình thường
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 3. Multi-Domain Planetary & Physics 10/11/12/University Simulation Canvas
// ============================================================================

type MagnetVisualMode = 'both' | 'filings' | 'lines';

interface ClassicalPhysicsCanvasProps {
  simType: Exclude<PhysicsSimType, 'blackhole' | 'redstone_3d'>;
  planetaryPreset: PlanetaryPresetId;
  pulleyMode: PulleyMode;
  magnetMode: MagnetMode;
  magnetVisualMode: MagnetVisualMode;
  inductionMode: InductionMode;
  atomPreset: AtomPresetId;
  newtonLaw: NewtonLawMode;
  acceleratorMode: AcceleratorMode;
  bohrLevel: number;
  bohrPrevLevel: number;
  bohrTransitionToken: number;
  fissionFireToken: number;
  acceleratorCollideToken: number;
  activeTheoremId: number;
  theoremParamA: number;
  theoremParamB: number;
  params: PhysicsSimParams;
  showGrid: boolean;
  showForces: boolean;
  doublePendulum: boolean;
  paused: boolean;
  resetToken: number;
  onZoomDelta: (factor: number) => void;
  onReadout: (text: string) => void;
}

const ClassicalPhysicsCanvas: React.FC<ClassicalPhysicsCanvasProps> = ({
  simType,
  planetaryPreset,
  pulleyMode,
  magnetMode,
  magnetVisualMode,
  inductionMode,
  atomPreset,
  newtonLaw,
  acceleratorMode,
  bohrLevel,
  bohrPrevLevel,
  bohrTransitionToken,
  fissionFireToken,
  acceleratorCollideToken,
  activeTheoremId,
  theoremParamA,
  theoremParamB,
  params,
  showGrid,
  showForces,
  doublePendulum,
  paused,
  resetToken,
  onZoomDelta,
  onReadout,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const liveRef = useRef({
    simType,
    planetaryPreset,
    pulleyMode,
    magnetMode,
    magnetVisualMode,
    inductionMode,
    atomPreset,
    newtonLaw,
    acceleratorMode,
    bohrLevel,
    bohrPrevLevel,
    activeTheoremId,
    theoremParamA,
    theoremParamB,
    params,
    showGrid,
    showForces,
    doublePendulum,
    paused,
  });
  liveRef.current = {
    simType,
    planetaryPreset,
    pulleyMode,
    magnetMode,
    magnetVisualMode,
    inductionMode,
    atomPreset,
    newtonLaw,
    acceleratorMode,
    bohrLevel,
    bohrPrevLevel,
    activeTheoremId,
    theoremParamA,
    theoremParamB,
    params,
    showGrid,
    showForces,
    doublePendulum,
    paused,
  };
  const onReadoutRef = useRef(onReadout);
  onReadoutRef.current = onReadout;

  const projRef = useRef<ProjectileState>({ x: 0, y: 0, vx: 15, vy: 15, t: 0, landed: false, trail: [] });
  const inclineRef = useRef<InclineState>(createInclineState({ angleDeg: 32, slopeLength: 9, dropHeight: 4.5, v0: 0 }));
  const freeFallRef = useRef<FreeFallState>(createFreeFallState(35, 0));
  const pulleyRef = useRef<PulleyState>({ disp: 0, v: 0, a: 0, tensionN: 0, t: 0, stopped: false });
  const newtonRef = useRef<NewtonLawsState>(createNewtonLawsState(2, 4));
  const accelRef = useRef<AcceleratorState>(createAcceleratorState('lhc'));
  const pendRef = useRef<PendulumState>({ theta1: 1.15, omega1: 0, theta2: 1.65, omega2: 0, t: 0, trail: [] });
  const springRef = useRef<SpringState>({ x: 1.4, v: 0, t: 0, history: [] });
  const collisionRef = useRef<CollisionBody[]>([]);
  const orbitRef = useRef<OrbitalBody[]>([]);
  const gasRef = useRef<GasParticle[]>([]);
  const chargeSourcesRef = useRef<ChargeSource[]>([]);
  const testChargesRef = useRef<TestChargeParticle[]>([]);
  const slitHitsRef = useRef<Array<{ y: number; alpha: number }>>([]);
  const nucleiRef = useRef<NucleusAtom[]>([]);
  const decayHistoryRef = useRef<Array<{ t: number; count: number }>>([]);
  const magnetProbeRef = useRef<{ x: number; y: number } | null>(null);
  const solarWindRef = useRef<Array<{ x: number; y: number; vx: number }>>([]);
  const brakeRef = useRef<MagneticBrakeState>(createMagneticBrakeState(10));
  const emfHistoryRef = useRef<Array<{ t: number; emf: number }>>([]);
  const fissionRef = useRef<FissionState>(createFissionState(16, 8, 560, 300));
  const fusionRef = useRef<FusionState>(createFusionState(32, 150, 560, 300));
  const quantumParticlesRef = useRef<Array<{ xNorm: number; yOff: number; tunnel: boolean; reflected: boolean }>>([]);
  const nucleonSpriteCacheRef = useRef<Map<string, { canvas: HTMLCanvasElement; halfSize: number }>>(new Map());
  const magnetLinesCacheRef = useRef<{
    key: string;
    curves: Array<Array<{ x: number; y: number }>>;
    openCurves: Array<Array<{ x: number; y: number }>>;
  }>({ key: '', curves: [], openCurves: [] });
  const ironFilingsCacheRef = useRef<{
    key: string;
    canvas: HTMLCanvasElement;
  } | null>(null);
  const bohrPhotonAgeRef = useRef<number>(99);
  const waveTimeRef = useRef(0);
  const simElapsedRef = useRef(0);
  const orbitPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const pendingZoomFocusRef = useRef<{ lx: number; ly: number; w: number; h: number; oldZ: number } | null>(null);
  const orbitDragRef = useRef<{ active: boolean; x: number; y: number; px: number; py: number; moved: boolean }>({
    active: false,
    x: 0,
    y: 0,
    px: 0,
    py: 0,
    moved: false,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const rect = el.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      pendingZoomFocusRef.current = {
        lx: e.clientX - rect.left,
        ly: e.clientY - rect.top,
        w: rect.width || 560,
        h: rect.height || 320,
        oldZ: liveRef.current.params.zoom,
      };
      onZoomDelta(factor);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onZoomDelta]);

  useEffect(() => {
    const pending = pendingZoomFocusRef.current;
    if (!pending) return;
    pendingZoomFocusRef.current = null;
    const oldZ = Math.max(0.25, pending.oldZ);
    const newZ = Math.min(6.0, Math.max(0.25, params.zoom));
    if (Math.abs(newZ - oldZ) < 1e-4) return;
    const ratio = newZ / oldZ;
    const cx = pending.w * 0.5;
    const cy = pending.h * 0.5;
    const dx = pending.lx - cx - orbitPanRef.current.x;
    const dy = pending.ly - cy - orbitPanRef.current.y;
    orbitPanRef.current = {
      x: Math.min(900, Math.max(-900, pending.lx - cx - dx * ratio)),
      y: Math.min(700, Math.max(-700, pending.ly - cy - dy * ratio)),
    };
  }, [params.zoom]);

  const initSimState = useCallback(() => {
    const p = liveRef.current.params;
    const rad = (p.angleDeg * Math.PI) / 180;
    const startH0 = Math.max(0, p.h0);
    projRef.current = {
      x: 0,
      y: startH0,
      vx: p.v0 * Math.cos(rad),
      vy: p.v0 * Math.sin(rad),
      t: 0,
      landed: false,
      trail: [{ x: 0, y: startH0 }],
    };

    inclineRef.current = createInclineState({
      angleDeg: p.angleDeg,
      slopeLength: p.slopeLength,
      dropHeight: p.dropHeight,
      v0: Math.max(0, p.v0),
    });

    freeFallRef.current = createFreeFallState(Math.max(4, p.h0), Math.min(30, Math.max(-45, p.v0)));

    pulleyRef.current = {
      disp: 0,
      v: 0,
      a: 0,
      tensionN: 0,
      t: 0,
      stopped: false,
    };

    newtonRef.current = createNewtonLawsState(liveRef.current.newtonLaw, p.v0 || 5);

    pendRef.current = {
      theta1: 1.25,
      omega1: 0,
      theta2: 1.75,
      omega2: 0,
      t: 0,
      trail: [],
    };

    springRef.current = {
      x: 1.5,
      v: 0,
      t: 0,
      history: [{ t: 0, x: 1.5 }],
    };

    collisionRef.current = [
      { id: 1, x: 160, y: 170, vx: 170, vy: -95, radius: 18, mass: 2.0, color: '#60a5fa' },
      { id: 2, x: 350, y: 150, vx: -135, vy: 110, radius: 14, mass: 1.2, color: '#fbbf24' },
      { id: 3, x: 260, y: 245, vx: 90, vy: 120, radius: 22, mass: 3.0, color: '#34d399' },
      { id: 4, x: 470, y: 180, vx: -110, vy: -80, radius: 15, mass: 1.4, color: '#f472b6' },
    ];

    if (liveRef.current.simType === 'solar_system') {
      orbitRef.current = createSolarSystemBodies(liveRef.current.planetaryPreset);
    } else {
      const planetColors = ['#60a5fa', '#34d399', '#f472b6', '#a78bfa', '#fca5a5', '#fcd34d', '#38bdf8', '#fb923c'];
      const planets: OrbitalBody[] = [
        { id: 0, name: 'Sao trung tâm', x: 0, y: 0, vx: 0, vy: 0, mass: 26, radius: 13, color: '#fbbf24', fixed: true, trail: [] },
      ];
      for (let i = 0; i < p.planetCount; i++) {
        const r = 56 + i * 32;
        const v = Math.sqrt((1200 * 26) / r) * (i % 2 === 0 ? 1 : 0.92);
        const ang = (i * Math.PI * 2) / Math.max(1, p.planetCount);
        planets.push({
          id: i + 1,
          x: Math.cos(ang) * r,
          y: Math.sin(ang) * r,
          vx: -Math.sin(ang) * v,
          vy: Math.cos(ang) * v,
          mass: 0.6 + i * 0.2,
          radius: 4.5 + (i % 3),
          color: planetColors[i % planetColors.length],
          trail: [],
        });
      }
      orbitRef.current = planets;
    }

    gasRef.current = createIdealGasParticles(46, p.temperatureK, { width: 520, height: 320 });

    chargeSourcesRef.current = [
      { id: 1, x: 220, y: 165, q: 1 },
      { id: 2, x: 420, y: 165, q: -1 },
    ];
    testChargesRef.current = [
      { id: 10, x: 70, y: 120, vx: 150, vy: 15, q: 1, trail: [], alive: true },
      { id: 11, x: 70, y: 215, vx: 155, vy: -18, q: -1, trail: [], alive: true },
    ];

    slitHitsRef.current = [];
    nucleiRef.current = createRadioactiveSample(160);
    decayHistoryRef.current = [{ t: 0, count: 160 }];
    magnetProbeRef.current = null;
    solarWindRef.current = Array.from({ length: 28 }, (_, i) => ({
      x: (i * 31) % 560,
      y: 26 + ((i * 47) % 270),
      vx: 115 + (i % 5) * 18,
    }));
    brakeRef.current = createMagneticBrakeState(10);
    emfHistoryRef.current = [];

    const cw = canvasRef.current?.width || 560;
    const ch = canvasRef.current?.height || 300;
    fissionRef.current = createFissionState(16, 8, cw, ch);
    fusionRef.current = createFusionState(32, p.plasmaTempMK, cw, ch);
    accelRef.current = createAcceleratorState(liveRef.current.acceleratorMode);
    const T = computeQuantumTunnelingTransmission(p.quantumEnergyEv, p.barrierEv, p.barrierWidthNm);
    quantumParticlesRef.current = Array.from({ length: 14 }, (_, i) => ({
      xNorm: 0.04 + (i % 7) * 0.04,
      yOff: ((i % 5) - 2) * 10,
      tunnel: i / 14 < T,
      reflected: false,
    }));

    waveTimeRef.current = 0;
    simElapsedRef.current = 0;
    orbitPanRef.current = { x: 0, y: 0 };
  }, []);

  useEffect(() => {
    if (fissionFireToken > 0) {
      const ch = canvasRef.current?.height || 300;
      fissionRef.current = injectThermalNeutron(
        fissionRef.current,
        24,
        ch * (0.22 + Math.random() * 0.56)
      );
    }
  }, [fissionFireToken]);

  useEffect(() => {
    if (acceleratorCollideToken > 0) {
      const cw = canvasRef.current?.width || 560;
      const ch = canvasRef.current?.height || 300;
      const cx = cw * 0.42;
      const cy = ch * 0.5;
      const ringR = Math.min(cw * 0.34, ch * 0.39);
      const st = accelRef.current;
      const linacX0 = 44;
      const linacLen = Math.max(180, cw * 0.68 - 60);
      const ipX =
        st.mode === 'cyclotron'
          ? cx + Math.cos(st.cyclotronAngle) * st.cyclotronRadiusPx
          : st.mode === 'linac'
            ? linacX0 + 0.96 * linacLen
            : cx;
      const ipY =
        st.mode === 'cyclotron'
          ? cy + Math.sin(st.cyclotronAngle) * st.cyclotronRadiusPx
          : st.mode === 'linac'
            ? cy
            : cy - ringR;
      accelRef.current = triggerBeamCollision(st, ipX, ipY, st.energyGeV / 1000);
    }
  }, [acceleratorCollideToken]);

  useEffect(() => {
    if (bohrTransitionToken > 0) {
      bohrPhotonAgeRef.current = 0;
    }
  }, [bohrTransitionToken]);

  useEffect(() => {
    initSimState();
  }, [
    simType,
    planetaryPreset,
    pulleyMode,
    magnetMode,
    inductionMode,
    atomPreset,
    newtonLaw,
    acceleratorMode,
    resetToken,
    doublePendulum,
    params.planetCount,
    params.angleDeg,
    params.v0,
    params.slopeLength,
    params.dropHeight,
    params.h0,
    params.frictionMu,
    params.mass,
    params.mass2,
    initSimState,
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (orbitDragRef.current.moved) return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    const cur = liveRef.current;
    const camZoom = Math.min(6.0, Math.max(0.25, cur.params.zoom));
    const wx = (lx - rect.width * 0.5 - orbitPanRef.current.x) / camZoom + rect.width * 0.5;
    const wy = (ly - rect.height * 0.5 - orbitPanRef.current.y) / camZoom + rect.height * 0.5;

    if (cur.simType === 'orbit' || cur.simType === 'solar_system') {
      const z = Math.max(0.25, cur.params.zoom);
      const dx = (lx - rect.width * 0.5 - orbitPanRef.current.x) / z;
      const dy = (ly - rect.height * 0.5 - orbitPanRef.current.y) / z;
      const r = Math.max(30, Math.hypot(dx, dy));
      const centralMass = orbitRef.current[0]?.mass ?? 35;
      const v = Math.sqrt((1200 * centralMass) / r);
      const nx = dx / r;
      const ny = dy / r;
      orbitRef.current.push({
        id: Date.now() + Math.random(),
        name: 'Sao chổi',
        x: dx,
        y: dy,
        vx: -ny * v * 0.88,
        vy: nx * v * 0.88,
        mass: 0.35,
        radius: 3.8,
        color: '#38bdf8',
        trail: [],
      });
      if (orbitRef.current.length > 14) orbitRef.current.splice(1, 1);
    } else if (cur.simType === 'collision') {
      collisionRef.current.push({
        id: Date.now() + Math.random(),
        x: wx,
        y: wy,
        vx: (Math.random() - 0.5) * 260,
        vy: (Math.random() - 0.5) * 260,
        radius: 14,
        mass: 1.5,
        color: '#38bdf8',
      });
      if (collisionRef.current.length > 12) collisionRef.current.shift();
    } else if (cur.simType === 'projectile') {
      const dx = Math.max(20, wx - 56);
      const dy = Math.max(20, rect.height - 44 - wy);
      const ang = Math.atan2(dy, dx);
      const spd = Math.min(48, Math.max(10, Math.hypot(dx, dy) * 0.14));
      projRef.current = {
        x: 0,
        y: 0,
        vx: spd * Math.cos(ang),
        vy: spd * Math.sin(ang),
        t: 0,
        landed: false,
        trail: [{ x: 0, y: 0 }],
      };
    } else if (cur.simType === 'electric_field') {
      testChargesRef.current.push({
        id: Date.now() + Math.random(),
        x: wx,
        y: wy,
        vx: 145,
        vy: 0,
        q: e.shiftKey ? -1 : 1,
        trail: [],
        alive: true,
      });
      if (testChargesRef.current.length > 12) testChargesRef.current.shift();
    } else if (cur.simType === 'magnetic_field') {
      magnetProbeRef.current = { x: wx, y: wy };
    } else if (cur.simType === 'nuclear_fission') {
      fissionRef.current = injectThermalNeutron(fissionRef.current, Math.max(18, wx), wy);
    } else if (cur.simType === 'quantum_tunneling') {
      const T = computeQuantumTunnelingTransmission(
        cur.params.quantumEnergyEv,
        cur.params.barrierEv,
        cur.params.barrierWidthNm
      );
      quantumParticlesRef.current.push({
        xNorm: 0.04,
        yOff: (Math.random() - 0.5) * 24,
        tunnel: Math.random() < T,
        reflected: false,
      });
      if (quantumParticlesRef.current.length > 26) quantumParticlesRef.current.shift();
    } else if (cur.simType === 'particle_accelerator') {
      const cw = canvasRef.current?.width || rect.width;
      const ch = canvasRef.current?.height || rect.height;
      const cx = cw * 0.42;
      const cy = ch * 0.5;
      const ringR = Math.min(cw * 0.34, ch * 0.39);
      const st = accelRef.current;
      let hitX = wx;
      let hitY = wy;
      if (st.mode === 'lhc') {
        hitX = cx;
        hitY = wy > cy ? cy + ringR : cy - ringR;
      } else if (st.mode === 'linac') {
        hitX = 44 + 0.96 * Math.max(180, cw * 0.68 - 60);
        hitY = cy;
      }
      accelRef.current = triggerBeamCollision(st, hitX, hitY, st.energyGeV / 1000);
    }
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      canvas.width = Math.max(260, Math.floor(rect.width));
      canvas.height = Math.max(220, Math.floor(rect.height));
    };
    ensureEarthTextureLoaded();
    syncSize();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncSize) : null;
    ro?.observe(container);

    let prevNow = performance.now();
    let lastReadoutAt = 0;
    let lastDecaySampleAt = 0;
    let rafId = 0;

    const drawFlatGrid = (w: number, h: number, step = 36) => {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1;
      for (let x = step; x < w; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
    };

    const drawVector = (x: number, y: number, dx: number, dy: number, color: string, label?: string) => {
      const len = Math.hypot(dx, dy);
      if (len < 4) return;
      const ux = dx / len;
      const uy = dy / len;
      const ex = x + dx;
      const ey = y + dy;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      const head = 6;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - ux * head - uy * 3.5, ey - uy * head + ux * 3.5);
      ctx.lineTo(ex - ux * head + uy * 3.5, ey - uy * head - ux * 3.5);
      ctx.closePath();
      ctx.fill();
      if (label) {
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(label, ex + 4, ey - 3);
      }
      ctx.restore();
    };

    const frame = (now: number) => {
      rafId = requestAnimationFrame(frame);
      const dtRaw = Math.min(0.04, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;
      const cur = liveRef.current;
      const dt = dtRaw * cur.params.speed;
      if (!cur.paused) {
        simElapsedRef.current += dt;
      }
      const w = canvas.width;
      const h = canvas.height;

      ctx.fillStyle = '#070b14';
      ctx.fillRect(0, 0, w, h);

      const drawNucleonCluster = (
        cx: number,
        cy: number,
        clusterR: number,
        protons: number,
        neutrons: number,
        nucRadius = 2.6
      ) => {
        const key = `${Math.round(clusterR * 10)}:${protons}:${neutrons}:${Math.round(nucRadius * 10)}`;
        let sprite = nucleonSpriteCacheRef.current.get(key);
        if (!sprite && typeof document !== 'undefined') {
          const halfSize = Math.ceil(clusterR * 1.55 + nucRadius + 3);
          const off = document.createElement('canvas');
          off.width = halfSize * 2;
          off.height = halfSize * 2;
          const octx = off.getContext('2d');
          if (octx) {
            const pts = generateNucleonClusterPositions(protons, neutrons, clusterR);
            const glow = octx.createRadialGradient(halfSize, halfSize, clusterR * 0.2, halfSize, halfSize, clusterR * 1.45);
            glow.addColorStop(0, 'rgba(239, 68, 68, 0.24)');
            glow.addColorStop(1, 'rgba(239, 68, 68, 0)');
            octx.fillStyle = glow;
            octx.beginPath();
            octx.arc(halfSize, halfSize, clusterR * 1.45, 0, Math.PI * 2);
            octx.fill();

            for (const np of pts) {
              const depthShade = 0.72 + (np.z / Math.max(1, clusterR)) * 0.28;
              const sx = halfSize + np.x;
              const sy = halfSize + np.y;
              octx.beginPath();
              octx.arc(sx, sy, nucRadius, 0, Math.PI * 2);
              if (np.isProton) {
                octx.fillStyle = depthShade > 0.78 ? '#ef4444' : '#b91c1c';
              } else {
                octx.fillStyle = depthShade > 0.78 ? '#94a3b8' : '#475569';
              }
              octx.fill();
              if (depthShade > 0.72) {
                octx.beginPath();
                octx.arc(sx - nucRadius * 0.3, sy - nucRadius * 0.3, nucRadius * 0.32, 0, Math.PI * 2);
                octx.fillStyle = np.isProton ? 'rgba(254, 202, 202, 0.7)' : 'rgba(241, 245, 249, 0.6)';
                octx.fill();
              }
            }
            sprite = { canvas: off, halfSize };
            if (nucleonSpriteCacheRef.current.size > 40) {
              nucleonSpriteCacheRef.current.clear();
            }
            nucleonSpriteCacheRef.current.set(key, sprite);
          }
        }
        if (sprite) {
          ctx.drawImage(sprite.canvas, cx - sprite.halfSize, cy - sprite.halfSize);
          return;
        }
        const pts = generateNucleonClusterPositions(protons, neutrons, clusterR);
        for (const np of pts) {
          ctx.beginPath();
          ctx.arc(cx + np.x, cy + np.y, nucRadius, 0, Math.PI * 2);
          ctx.fillStyle = np.isProton ? '#ef4444' : '#94a3b8';
          ctx.fill();
        }
      };

      const usesDirectOrbitTransform = cur.simType === 'solar_system' || cur.simType === 'orbit';
      const camZoom = usesDirectOrbitTransform ? 1 : Math.min(6.0, Math.max(0.25, cur.params.zoom));
      ctx.save();
      if (!usesDirectOrbitTransform) {
        ctx.translate(w * 0.5 + orbitPanRef.current.x, h * 0.5 + orbitPanRef.current.y);
        ctx.scale(camZoom, camZoom);
        ctx.translate(-w * 0.5, -h * 0.5);
      }

      if (cur.simType === 'incline') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) {
          inclineRef.current = stepIncline(
            inclineRef.current,
            {
              angleDeg: cur.params.angleDeg,
              gravity: cur.params.gravity,
              frictionMu: cur.params.frictionMu,
              slopeLength: cur.params.slopeLength,
              dropHeight: cur.params.dropHeight,
              restitution: cur.params.restitution,
              appliedForceN: cur.params.appliedForceN,
              mass: cur.params.mass,
            },
            dt
          );
        }

        const st = inclineRef.current;
        const rad = (Math.max(1, Math.min(85, cur.params.angleDeg)) * Math.PI) / 180;
        const cosA = Math.cos(rad);
        const sinA = Math.sin(rad);
        const L = cur.params.slopeLength;
        const dropH = Math.max(0, cur.params.dropHeight);
        const edgeX = L * cosA;
        const topY = dropH + L * sinA;

        // Compute world extent to keep ramp + post-ramp free-fall cleanly inside frame
        const exitSpeedEst = Math.sqrt(Math.max(0, cur.params.v0 * cur.params.v0 + 2 * Math.max(0, cur.params.gravity * (sinA - cur.params.frictionMu * cosA)) * L));
        const estFallT = dropH > 0 ? (exitSpeedEst * sinA + Math.sqrt((exitSpeedEst * sinA) ** 2 + 2 * cur.params.gravity * dropH)) / cur.params.gravity : 1.2;
        const maxWorldX = Math.max(edgeX + (dropH > 0 ? exitSpeedEst * cosA * estFallT + 2.5 : 5.5), 8);
        const maxWorldY = Math.max(topY + 1.5, 4);

        const marginL = 46;
        const marginR = 28;
        const groundY = h - 34;
        const pxPerM = Math.min((w - marginL - marginR) / maxWorldX, (groundY - 28) / maxWorldY);
        const toScreen = (wx: number, wy: number) => ({
          sx: marginL + wx * pxPerM,
          sy: groundY - wy * pxPerM,
        });

        // Ground line
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(16, groundY);
        ctx.lineTo(w - 16, groundY);
        ctx.stroke();

        // Inclined ramp + optional cliff support block
        const pTop = toScreen(0, topY);
        const pEdge = toScreen(edgeX, dropH);
        const pBaseLeft = toScreen(0, 0);
        const pBaseEdge = toScreen(edgeX, 0);

        ctx.beginPath();
        ctx.moveTo(pTop.sx, pTop.sy);
        ctx.lineTo(pEdge.sx, pEdge.sy);
        ctx.lineTo(pBaseEdge.sx, pBaseEdge.sy);
        ctx.lineTo(pBaseLeft.sx, pBaseLeft.sy);
        ctx.closePath();
        ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Angle arc label α
        if (dropH > 0.2) {
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(pBaseLeft.sx, pEdge.sy);
          ctx.lineTo(pEdge.sx, pEdge.sy);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillText(`α=${Math.round(cur.params.angleDeg)}°`, pEdge.sx - 44, pEdge.sy - 6);
        if (dropH > 0.1) {
          ctx.fillText(`h=${dropH.toFixed(1)}m`, pBaseEdge.sx + 5, (pEdge.sy + groundY) * 0.5);
        }

        // Trajectory trail
        if (st.trail.length > 1) {
          ctx.beginPath();
          st.trail.forEach((pt, idx) => {
            const sp = toScreen(pt.x, pt.y);
            if (idx === 0) ctx.moveTo(sp.sx, sp.sy);
            else ctx.lineTo(sp.sx, sp.sy);
          });
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        // Sliding / falling object
        const objPos = toScreen(st.x, st.y);
        ctx.save();
        ctx.translate(objPos.sx, objPos.sy);
        if (st.phase === 'on_slope') {
          ctx.rotate(rad);
        }
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#fef3c7';
        ctx.lineWidth = 1.3;
        ctx.fillRect(-10, -14, 20, 14);
        ctx.strokeRect(-10, -14, 20, 14);
        ctx.restore();

        // Real-time force vectors & velocity vector
        if (cur.showForces) {
          const cxObj = st.phase === 'on_slope' ? objPos.sx + 7 * sinA : objPos.sx;
          const cyObj = st.phase === 'on_slope' ? objPos.sy - 7 * cosA : objPos.sy - 7;
          // Gravity P = mg (downward)
          drawVector(cxObj, cyObj, 0, 34, '#f87171', 'P');
          if (st.phase === 'on_slope') {
            // Normal N = mg cos(α)
            const nLen = 34 * cosA;
            drawVector(cxObj, cyObj, nLen * sinA, -nLen * cosA, '#34d399', 'N');
            // Friction Fms along upslope
            if (cur.params.frictionMu > 0.005) {
              const fLen = Math.min(34, 34 * cosA * cur.params.frictionMu * 1.6 + 8);
              drawVector(cxObj, cyObj, -fLen * cosA, fLen * sinA, '#c084fc', 'Fms');
            }
          } else if (st.phase === 'on_floor') {
            drawVector(cxObj, cyObj, 0, -34, '#34d399', 'N');
            if (Math.abs(st.vx) > 0.1 && cur.params.frictionMu > 0.005) {
              drawVector(cxObj, cyObj, -18, 0, '#c084fc', 'Fms');
            }
          }
          if (Math.abs(cur.params.appliedForceN) > 0.5 && st.phase === 'on_slope') {
            const fDir = Math.sign(cur.params.appliedForceN);
            const fMagLen = Math.min(42, 12 + Math.abs(cur.params.appliedForceN) * 0.35);
            drawVector(cxObj, cyObj, fDir * fMagLen * cosA, -fDir * fMagLen * sinA, '#facc15', 'F');
          }
          // Velocity vector v
          const spd = Math.hypot(st.vx, st.vy);
          if (spd > 0.1) {
            const vScale = Math.min(44, 12 + spd * 2.1);
            drawVector(cxObj, cyObj, (st.vx / spd) * vScale, (-st.vy / spd) * vScale, '#38bdf8', 'v');
          }
        }

        if (now - lastReadoutAt > 110) {
          lastReadoutAt = now;
          const spd = Math.hypot(st.vx, st.vy);
          const acc = Math.hypot(st.ax, st.ay);
          const phaseLabel =
            st.phase === 'on_slope'
              ? 'Đang trượt dốc'
              : st.phase === 'free_fall'
                ? 'Rơi tự do từ mép dốc'
                : st.phase === 'on_floor'
                  ? 'Trượt mặt ngang'
                  : 'Dừng lại';
          onReadoutRef.current(
            `${phaseLabel} · v = ${spd.toFixed(2)} m/s · a = ${acc.toFixed(2)} m/s² · y = ${st.y.toFixed(2)} m · t = ${st.t.toFixed(2)} s`
          );
        }
      } else if (cur.simType === 'free_fall') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) {
          freeFallRef.current = stepFreeFall(
            freeFallRef.current,
            {
              gravity: cur.params.gravity,
              drag: cur.params.drag,
              restitution: cur.params.restitution,
              appliedForceN: cur.params.appliedForceN,
              mass: cur.params.mass,
            },
            dt
          );
        }
        const st = freeFallRef.current;
        const maxH = Math.max(4, cur.params.h0);
        const topPad = 28;
        const groundY = h - 34;
        const spanPx = groundY - topPad;
        const toY = (meters: number) => groundY - (Math.min(maxH * 1.15, Math.max(0, meters)) / maxH) * spanPx;

        // Vertical height axis
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(46, topPad);
        ctx.lineTo(46, groundY);
        ctx.lineTo(w * 0.56, groundY);
        ctx.stroke();

        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
        for (let k = 0; k <= 4; k++) {
          const hm = (maxH * k) / 4;
          const ry = toY(hm);
          ctx.fillText(`${hm.toFixed(0)}m`, 12, ry + 3);
        }

        // Vacuum ball
        const xVac = cur.params.twoSource ? w * 0.22 : w * 0.3;
        const yVacPx = toY(st.yVac);
        ctx.beginPath();
        ctx.arc(xVac, yVacPx, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();
        ctx.fillStyle = 'rgba(254, 243, 199, 0.9)';
        ctx.fillText('Chân không', xVac - 28, topPad - 8);

        if (cur.showForces && !st.landedVac) {
          drawVector(xVac, yVacPx, 0, 26, '#f87171', `P=${(cur.params.mass * cur.params.gravity).toFixed(0)}N`);
          if (Math.abs(cur.params.appliedForceN) > 0.5) {
            const fLen = Math.min(34, 8 + Math.abs(cur.params.appliedForceN) * 0.35);
            drawVector(xVac - 10, yVacPx, 0, cur.params.appliedForceN > 0 ? fLen : -fLen, '#facc15', 'Fđ');
          }
          if (Math.abs(st.vyVac) > 0.2) {
            drawVector(xVac + 12, yVacPx, 0, Math.min(38, Math.abs(st.vyVac) * 1.2) * (st.vyVac < 0 ? 1 : -1), '#38bdf8', 'v');
          }
        }

        // Air-drag comparison ball
        if (cur.params.twoSource) {
          const xAir = w * 0.4;
          const yAirPx = toY(st.yAir);
          ctx.beginPath();
          ctx.arc(xAir, yAirPx, 9, 0, Math.PI * 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fill();
          ctx.fillStyle = 'rgba(186, 230, 253, 0.9)';
          ctx.fillText('Có lực cản', xAir - 28, topPad - 8);
          if (cur.showForces && !st.landedAir) {
            drawVector(xAir, yAirPx, 0, 26, '#f87171', 'P');
            const fc = Math.min(26, cur.params.drag * Math.abs(st.vyAir) * 1.6);
            if (fc > 3) drawVector(xAir, yAirPx, 0, st.vyAir < 0 ? -fc : fc, '#c084fc', 'Fc');
          }
        }

        // Right-side h(t) chart
        const gx0 = w * 0.6;
        const gw = w - gx0 - 22;
        const gy0 = topPad;
        const gh = groundY - topPad;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.strokeRect(gx0, gy0, gw, gh);
        ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.fillText('Đồ thị h(t)', gx0 + 6, gy0 + 13);

        if (st.history.length > 1) {
          const tSpan = Math.max(2.0, st.history[st.history.length - 1].t);
          ctx.beginPath();
          st.history.forEach((pt, idx) => {
            const px = gx0 + (pt.t / tSpan) * gw;
            const py = gy0 + gh - Math.min(1, pt.yVac / maxH) * gh;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          if (cur.params.twoSource) {
            ctx.beginPath();
            st.history.forEach((pt, idx) => {
              const px = gx0 + (pt.t / tSpan) * gw;
              const py = gy0 + gh - Math.min(1, pt.yAir / maxH) * gh;
              if (idx === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }
        }

        if (now - lastReadoutAt > 110) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `h = ${st.yVac.toFixed(2)} m · v_vac = ${Math.abs(st.vyVac).toFixed(2)} m/s${
              cur.params.twoSource ? ` · v_khí = ${Math.abs(st.vyAir).toFixed(2)} m/s` : ''
            } · t = ${st.t.toFixed(2)} s`
          );
        }
      } else if (cur.simType === 'pulley') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) {
          pulleyRef.current = stepPulley(
            pulleyRef.current,
            {
              mode: cur.pulleyMode,
              m1: cur.params.mass,
              m2: cur.params.mass2,
              angleDeg: cur.params.angleDeg,
              frictionMu: cur.params.frictionMu,
              gravity: cur.params.gravity,
              maxDisp: 3.6,
            },
            dt
          );
        }
        const st = pulleyRef.current;
        const dyn = computePulleyDynamics({
          mode: cur.pulleyMode,
          m1: cur.params.mass,
          m2: cur.params.mass2,
          angleDeg: cur.params.angleDeg,
          frictionMu: cur.params.frictionMu,
          gravity: cur.params.gravity,
          velocity: st.v,
        });

        const groundY = h - 28;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(20, groundY);
        ctx.lineTo(w - 20, groundY);
        ctx.stroke();

        const dispPx = st.disp * 22;

        if (cur.pulleyMode === 'atwood') {
          const px = w * 0.5;
          const py = 54;
          const rWheel = 18;
          ctx.beginPath();
          ctx.moveTo(px, 16);
          ctx.lineTo(px, py);
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 3;
          ctx.stroke();

          const y1 = 155 - dispPx;
          const y2 = 155 + dispPx;
          // Rope
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(px - rWheel, py);
          ctx.lineTo(px - rWheel, y1);
          ctx.moveTo(px + rWheel, py);
          ctx.lineTo(px + rWheel, y2);
          ctx.stroke();

          // Pulley wheel
          ctx.beginPath();
          ctx.arc(px, py, rWheel, 0, Math.PI * 2);
          ctx.fillStyle = '#1e293b';
          ctx.fill();
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Blocks m1, m2
          ctx.fillStyle = '#60a5fa';
          ctx.fillRect(px - rWheel - 16, y1, 32, 26);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(px + rWheel - 16, y2, 32, 26);
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 10px sans-serif';
          ctx.fillText(`${cur.params.mass.toFixed(1)}kg`, px - rWheel - 13, y1 + 16);
          ctx.fillText(`${cur.params.mass2.toFixed(1)}kg`, px + rWheel - 13, y2 + 16);

          if (cur.showForces) {
            drawVector(px - rWheel, y1, 0, -24, '#34d399', 'T');
            drawVector(px - rWheel, y1 + 26, 0, 26, '#f87171', 'P₁');
            drawVector(px + rWheel, y2, 0, -24, '#34d399', 'T');
            drawVector(px + rWheel, y2 + 26, 0, 26, '#f87171', 'P₂');
          }
        } else {
          // Table (angle = 0) or Incline (angle = cur.params.angleDeg)
          const alpha = cur.pulleyMode === 'table' ? 0 : (Math.max(5, Math.min(60, cur.params.angleDeg)) * Math.PI) / 180;
          const cosA = Math.cos(alpha);
          const sinA = Math.sin(alpha);
          const pulleyX = w * 0.64;
          const pulleyY = cur.pulleyMode === 'table' ? h * 0.36 : h * 0.28;
          const rampLenPx = Math.min(w * 0.46, 250);
          const footX = pulleyX - rampLenPx * cosA;
          const footY = pulleyY + rampLenPx * sinA;

          ctx.beginPath();
          ctx.moveTo(footX, groundY);
          ctx.lineTo(footX, footY);
          ctx.lineTo(pulleyX, pulleyY);
          ctx.lineTo(pulleyX, groundY);
          ctx.closePath();
          ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.65)';
          ctx.lineWidth = 1.6;
          ctx.stroke();

          const rWheel = 13;
          const pWheelX = pulleyX + 10;
          const pWheelY = pulleyY - 8;
          const sFromTop = 125 - dispPx;
          const bx1 = pulleyX - sFromTop * cosA;
          const by1 = pulleyY + sFromTop * sinA;
          const by2 = Math.min(groundY - 30, Math.max(pWheelY + 34, pWheelY + 90 + dispPx));

          // Rope
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(bx1 - 6 * sinA, by1 - 6 * cosA);
          ctx.lineTo(pWheelX, pWheelY - rWheel * 0.6);
          ctx.moveTo(pWheelX + rWheel, pWheelY);
          ctx.lineTo(pWheelX + rWheel, by2);
          ctx.stroke();

          // Pulley wheel
          ctx.beginPath();
          ctx.arc(pWheelX, pWheelY, rWheel, 0, Math.PI * 2);
          ctx.fillStyle = '#1e293b';
          ctx.fill();
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 2;
          ctx.stroke();

          // m1 on slope/table
          ctx.save();
          ctx.translate(bx1, by1);
          ctx.rotate(-alpha);
          ctx.fillStyle = '#60a5fa';
          ctx.fillRect(-16, -24, 32, 24);
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 10px sans-serif';
          ctx.fillText(`${cur.params.mass.toFixed(1)}kg`, -14, -8);
          ctx.restore();

          // Hanging m2
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(pWheelX + rWheel - 15, by2, 30, 26);
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 10px sans-serif';
          ctx.fillText(`${cur.params.mass2.toFixed(1)}kg`, pWheelX + rWheel - 13, by2 + 16);

          if (cur.showForces) {
            drawVector(bx1 - 10 * sinA, by1 - 10 * cosA, 24 * cosA, -24 * sinA, '#34d399', 'T');
            drawVector(bx1 - 10 * sinA, by1 - 10 * cosA, 0, 26, '#f87171', 'P₁');
            drawVector(pWheelX + rWheel, by2, 0, -24, '#34d399', 'T');
            drawVector(pWheelX + rWheel, by2 + 26, 0, 26, '#f87171', 'P₂');
          }
        }

        if (now - lastReadoutAt > 110) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `a = ${dyn.a.toFixed(2)} m/s² · Lực căng T = ${dyn.tensionN.toFixed(2)} N · v = ${st.v.toFixed(2)} m/s`
          );
        }
      } else if (cur.simType === 'projectile') {
        if (cur.showGrid) drawFlatGrid(w, h, 38);
        if (!cur.paused) {
          projRef.current = stepProjectile(
            projRef.current,
            { gravity: cur.params.gravity, drag: cur.params.drag, restitution: 0.25 },
            dt
          );
        }
        const st = projRef.current;
        const originX = 56;
        const groundY = h - 42;
        const rad = (cur.params.angleDeg * Math.PI) / 180;
        const vx0 = cur.params.v0 * Math.cos(rad);
        const vy0 = cur.params.v0 * Math.sin(rad);
        const h0 = Math.max(0, cur.params.h0);
        const tFlight = (vy0 + Math.sqrt(Math.max(0, vy0 * vy0 + 2 * cur.params.gravity * h0))) / Math.max(0.1, cur.params.gravity);
        const theoRange = Math.max(18, vx0 * tFlight);
        const theoMaxH = Math.max(8, h0 + computeProjectileMaxHeight(cur.params.v0, cur.params.angleDeg, cur.params.gravity));
        const pxPerMeter = Math.min((w - 110) / (theoRange * 1.15), (h - 90) / (theoMaxH * 1.25));

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(20, groundY);
        ctx.lineTo(w - 20, groundY);
        ctx.stroke();

        // Draw launch platform if h0 > 0
        if (h0 > 0.2) {
          const cliffTopY = groundY - h0 * pxPerMeter;
          ctx.fillStyle = 'rgba(30, 41, 59, 0.72)';
          ctx.fillRect(20, cliffTopY, originX - 20, groundY - cliffTopY);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
          ctx.strokeRect(20, cliffTopY, originX - 20, groundY - cliffTopY);
        }

        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.beginPath();
        for (let i = 0; i <= 48; i++) {
          const tt = (i / 48) * tFlight;
          const mx = vx0 * tt;
          const my = h0 + vy0 * tt - 0.5 * cur.params.gravity * tt * tt;
          const sx = originX + mx * pxPerMeter;
          const sy = groundY - my * pxPerMeter;
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.restore();

        if (st.trail.length > 1) {
          ctx.beginPath();
          st.trail.forEach((pt, idx) => {
            const sx = originX + pt.x * pxPerMeter;
            const sy = groundY - pt.y * pxPerMeter;
            if (idx === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          });
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        const ballX = originX + st.x * pxPerMeter;
        const ballY = groundY - st.y * pxPerMeter;
        ctx.beginPath();
        ctx.arc(ballX, ballY, 6, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.fill();

        if (cur.showForces && !st.landed) {
          drawVector(ballX, ballY, 0, 26, '#f87171', 'P');
          const spd = Math.hypot(st.vx, st.vy);
          if (spd > 0.2) {
            const sc = Math.min(40, 10 + spd * 1.1);
            drawVector(ballX, ballY, (st.vx / spd) * sc, (-st.vy / spd) * sc, '#38bdf8', 'v');
          }
        }

        if (now - lastReadoutAt > 110) {
          lastReadoutAt = now;
          const spd = Math.hypot(st.vx, st.vy);
          onReadoutRef.current(
            `x = ${st.x.toFixed(1)} m · y = ${st.y.toFixed(1)} m · v = ${spd.toFixed(1)} m/s · Tầm bay = ${theoRange.toFixed(1)} m`
          );
        }
      } else if (cur.simType === 'pendulum') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) {
          pendRef.current = stepPendulum(
            pendRef.current,
            { gravity: cur.params.gravity, length: cur.params.length, damping: cur.params.damping * 0.15, doublePendulum: cur.doublePendulum },
            dt
          );
        }
        const st = pendRef.current;
        const pivotX = w * 0.5;
        const pivotY = cur.doublePendulum ? h * 0.34 : h * 0.22;
        const meterPx = Math.min(w, h) * (cur.doublePendulum ? 0.15 : 0.28);
        const L1 = cur.params.length * meterPx;
        const L2 = L1 * 0.85;
        const x1 = pivotX + L1 * Math.sin(st.theta1);
        const y1 = pivotY + L1 * Math.cos(st.theta1);

        if (st.trail.length > 1) {
          ctx.beginPath();
          st.trail.forEach((pt, idx) => {
            const sx = pivotX + pt.x * meterPx;
            const sy = pivotY - pt.y * meterPx;
            if (idx === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          });
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(pivotX, pivotY);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(pivotX, pivotY, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#94a3b8';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(x1, y1, 9, 0, Math.PI * 2);
        ctx.fillStyle = '#60a5fa';
        ctx.fill();

        if (cur.doublePendulum) {
          const x2 = x1 + L2 * Math.sin(st.theta2);
          const y2 = y1 + L2 * Math.cos(st.theta2);
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(x2, y2, 9, 0, Math.PI * 2);
          ctx.fillStyle = '#fbbf24';
          ctx.fill();
        }

        if (now - lastReadoutAt > 110) {
          lastReadoutAt = now;
          const energy = computePendulumEnergy(st, {
            gravity: cur.params.gravity,
            length: cur.params.length,
            mass: cur.params.mass,
            doublePendulum: cur.doublePendulum,
          });
          onReadoutRef.current(
            `θ₁ = ${((st.theta1 * 180) / Math.PI).toFixed(1)}° · ω₁ = ${st.omega1.toFixed(2)} rad/s · Cơ năng E = ${energy.toFixed(2)} J`
          );
        }
      } else if (cur.simType === 'spring') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) {
          springRef.current = stepSpring(
            springRef.current,
            { mass: cur.params.mass, stiffness: cur.params.stiffness, damping: cur.params.damping },
            dt
          );
        }
        const st = springRef.current;
        const eqX = w * 0.5;
        const springY = h * 0.34;
        const scalePx = Math.min(85, w * 0.14);
        const blockX = eqX + st.x * scalePx;

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.5)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(36, springY - 36);
        ctx.lineTo(36, springY + 36);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(36, springY);
        const coils = 14;
        const span = Math.max(40, blockX - 20 - 36);
        for (let i = 1; i < coils; i++) {
          const cx = 36 + (span * i) / coils;
          const cy = springY + (i % 2 === 0 ? -12 : 12);
          ctx.lineTo(cx, cy);
        }
        ctx.lineTo(blockX - 20, springY);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.beginPath();
        ctx.moveTo(eqX, springY - 40);
        ctx.lineTo(eqX, springY + 40);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(blockX - 20, springY - 20, 40, 40);

        const gy = h * 0.72;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.beginPath();
        ctx.moveTo(36, gy);
        ctx.lineTo(w - 36, gy);
        ctx.stroke();

        if (st.history.length > 1) {
          ctx.beginPath();
          st.history.forEach((pt, idx) => {
            const gx = 36 + ((w - 72) * idx) / Math.max(1, st.history.length - 1);
            const posY = gy - pt.x * 26;
            if (idx === 0) ctx.moveTo(gx, posY);
            else ctx.lineTo(gx, posY);
          });
          ctx.strokeStyle = '#fbbf24';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        if (now - lastReadoutAt > 110) {
          lastReadoutAt = now;
          const e = computeSpringEnergy(st, { mass: cur.params.mass, stiffness: cur.params.stiffness });
          const omega = Math.sqrt(cur.params.stiffness / cur.params.mass);
          onReadoutRef.current(
            `x = ${st.x.toFixed(2)} m · v = ${st.v.toFixed(2)} m/s · ω = ${omega.toFixed(2)} rad/s · E = ${e.toFixed(2)} J`
          );
        }
      } else if (cur.simType === 'collision') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) {
          collisionRef.current = stepCollision(collisionRef.current, { width: w, height: h }, cur.params.restitution, dt);
        }
        let totalKe = 0;
        let px = 0;
        let py = 0;
        for (const b of collisionRef.current) {
          totalKe += 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy);
          px += b.mass * b.vx;
          py += b.mass * b.vy;

          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          ctx.fillStyle = b.color;
          ctx.fill();

          ctx.beginPath();
          ctx.moveTo(b.x, b.y);
          ctx.lineTo(b.x + b.vx * 0.22, b.y + b.vy * 0.22);
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        if (now - lastReadoutAt > 120) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `Số vật = ${collisionRef.current.length} · |P| = ${Math.hypot(px, py).toFixed(0)} · Eđ = ${(totalKe / 1000).toFixed(2)} kJ`
          );
        }
      } else if (cur.simType === 'wave') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) waveTimeRef.current += dt;
        const t = waveTimeRef.current;
        const cy = h * 0.5;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.beginPath();
        ctx.moveTo(20, cy);
        ctx.lineTo(w - 20, cy);
        ctx.stroke();

        ctx.beginPath();
        const steps = 160;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const xWorld = (u - 0.5) * 14;
          const yVal = evaluateWaveField(xWorld, t, {
            amplitude: cur.params.amplitude,
            frequency: cur.params.frequency,
            wavelength: 2.6,
            twoSource: cur.params.twoSource,
          });
          const sx = 20 + u * (w - 40);
          const sy = cy - yVal * (h * 0.28);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.4;
        ctx.stroke();

        if (now - lastReadoutAt > 120) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `f = ${cur.params.frequency.toFixed(1)} Hz · Biên độ A = ${cur.params.amplitude.toFixed(2)} m · ${cur.params.twoSource ? 'Giao thoa 2 nguồn' : 'Sóng chạy'}`
          );
        }
      } else if (cur.simType === 'ideal_gas') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        const padX = Math.max(24, w * (1 - cur.params.volumeScale) * 0.42 + 24);
        const bounds = { minX: padX, maxX: w - padX, minY: 24, maxY: h - 24 };
        let gasStats = { pressureMetric: 0, vRms: 0 };
        if (!cur.paused) {
          const res = stepIdealGas(gasRef.current, bounds, cur.params.temperatureK, dt);
          gasRef.current = res.particles;
          gasStats = { pressureMetric: res.pressureMetric, vRms: res.vRms };
        }
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bounds.minX, bounds.minY, bounds.maxX - bounds.minX, bounds.maxY - bounds.minY);

        for (let i = 0; i < gasRef.current.length; i++) {
          const p = gasRef.current[i];
          const spd = Math.hypot(p.vx, p.vy);
          const hotRatio = Math.min(1, spd / 320);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fillStyle =
            i === 0
              ? '#fbbf24'
              : `rgb(${Math.round(80 + hotRatio * 175)}, ${Math.round(180 - hotRatio * 60)}, ${Math.round(255 - hotRatio * 140)})`;
          ctx.fill();
        }

        if (now - lastReadoutAt > 120) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `T = ${Math.round(cur.params.temperatureK)} K · V = ${cur.params.volumeScale.toFixed(2)} V₀ · P ≈ ${gasStats.pressureMetric.toFixed(1)} kPa · v_rms = ${Math.round(gasStats.vRms)} m/s`
          );
        }
      } else if (cur.simType === 'electric_field') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        const sources = chargeSourcesRef.current;
        if (!cur.paused) {
          testChargesRef.current = testChargesRef.current.map((tc) =>
            stepChargedParticle(tc, sources, cur.params.magneticB, dt, { width: w, height: h })
          );
        }

        // Draw electric field vector arrows E(x, y)
        const stepX = 44;
        const stepY = 40;
        for (let gx = 28; gx < w - 20; gx += stepX) {
          for (let gy = 28; gy < h - 20; gy += stepY) {
            const { ex, ey } = computeElectricFieldAt(gx, gy, sources);
            const mag = Math.hypot(ex, ey);
            if (mag < 1) continue;
            const len = Math.min(14, Math.log10(1 + mag) * 5.2);
            const nx = ex / mag;
            const ny = ey / mag;
            ctx.beginPath();
            ctx.moveTo(gx - nx * len * 0.4, gy - ny * len * 0.4);
            ctx.lineTo(gx + nx * len * 0.6, gy + ny * len * 0.6);
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }

        // Source charges
        for (const s of sources) {
          ctx.beginPath();
          ctx.arc(s.x, s.y, 12, 0, Math.PI * 2);
          ctx.fillStyle = s.q > 0 ? '#ef4444' : '#3b82f6';
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(s.q > 0 ? '+' : '−', s.x, s.y + 0.5);
        }
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';

        // Test charges + trails
        for (const tc of testChargesRef.current) {
          if (tc.trail.length > 1) {
            ctx.beginPath();
            tc.trail.forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            });
            ctx.strokeStyle = tc.q > 0 ? '#fbbf24' : '#34d399';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }
          if (tc.alive) {
            ctx.beginPath();
            ctx.arc(tc.x, tc.y, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = tc.q > 0 ? '#fbbf24' : '#34d399';
            ctx.fill();
          }
        }

        if (now - lastReadoutAt > 120) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `Từ trường Bz = ${cur.params.magneticB.toFixed(2)} T · Nhấn khung để bắn hạt +q (Shift+Click: hạt −q)`
          );
        }
      } else if (cur.simType === 'double_slit') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        const rgb = wavelengthNmToRgb(cur.params.wavelengthNm);
        const slitX = w * 0.34;
        const screenX = w * 0.82;
        const cy = h * 0.5;
        const slitGapPx = cur.params.slitSepMm * 28;

        // Incident plane wavefronts left of slits
        const phaseShift = (simElapsedRef.current * 45) % 24;
        ctx.strokeStyle = rgb;
        ctx.globalAlpha = 0.35;
        ctx.lineWidth = 1.4;
        for (let wx = 20 + phaseShift; wx < slitX - 6; wx += 24) {
          ctx.beginPath();
          ctx.moveTo(wx, 28);
          ctx.lineTo(wx, h - 28);
          ctx.stroke();
        }

        // Diffracting circular wavelets from 2 slits
        for (const sy of [cy - slitGapPx * 0.5, cy + slitGapPx * 0.5]) {
          for (let r = (simElapsedRef.current * 55) % 26; r < screenX - slitX; r += 26) {
            ctx.beginPath();
            ctx.arc(slitX, sy, r, -Math.PI * 0.45, Math.PI * 0.45);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;

        // Barrier with two slits
        ctx.fillStyle = '#475569';
        ctx.fillRect(slitX - 3, 20, 6, Math.max(0, cy - slitGapPx * 0.5 - 26));
        ctx.fillRect(slitX - 3, cy - slitGapPx * 0.5 + 6, 6, Math.max(0, slitGapPx - 12));
        ctx.fillRect(slitX - 3, cy + slitGapPx * 0.5 + 6, 6, Math.max(0, h - 20 - (cy + slitGapPx * 0.5 + 6)));

        // Interference intensity strip & curve on detector screen
        ctx.beginPath();
        for (let py = 22; py <= h - 22; py += 2) {
          const yMm = ((py - cy) / (h * 0.42)) * 8.0;
          const intensity = evaluateDoubleSlitIntensity(yMm, cur.params.wavelengthNm, cur.params.slitSepMm);
          ctx.fillStyle = rgb;
          ctx.globalAlpha = intensity * 0.92;
          ctx.fillRect(screenX - 5, py, 10, 2);

          const gx = screenX + 12 + intensity * Math.min(60, w - screenX - 24);
          if (py === 22) ctx.moveTo(gx, py);
          else ctx.lineTo(gx, py);
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = rgb;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Accumulate probabilistic photon hits along interference distribution
        if (!cur.paused && slitHitsRef.current.length < 320) {
          for (let k = 0; k < 2; k++) {
            const candY = (Math.random() - 0.5) * 16;
            const prob = evaluateDoubleSlitIntensity(candY, cur.params.wavelengthNm, cur.params.slitSepMm);
            if (Math.random() < prob) {
              slitHitsRef.current.push({ y: cy + (candY / 8.0) * (h * 0.42), alpha: 0.75 });
            }
          }
        }
        ctx.fillStyle = '#ffffff';
        for (const hit of slitHitsRef.current) {
          ctx.fillRect(screenX - 2 + (Math.random() - 0.5) * 2, hit.y, 1.8, 1.8);
        }

        if (now - lastReadoutAt > 120) {
          lastReadoutAt = now;
          const fringeI = (cur.params.wavelengthNm * 1e-3 * 1.2) / Math.max(0.1, cur.params.slitSepMm);
          onReadoutRef.current(
            `λ = ${Math.round(cur.params.wavelengthNm)} nm · Khe a = ${cur.params.slitSepMm.toFixed(2)} mm · Khoảng vân i = ${fringeI.toFixed(2)} mm`
          );
        }
      } else if (cur.simType === 'radioactive') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) {
          nucleiRef.current = stepRadioactiveDecay(
            nucleiRef.current,
            cur.params.halfLifeSec,
            simElapsedRef.current,
            dt
          );
          if (simElapsedRef.current - lastDecaySampleAt > 0.15) {
            lastDecaySampleAt = simElapsedRef.current;
            const rem = nucleiRef.current.filter((a) => !a.decayed).length;
            decayHistoryRef.current.push({ t: simElapsedRef.current, count: rem });
            if (decayHistoryRef.current.length > 160) decayHistoryRef.current.shift();
          }
        }

        // Left half: 16x10 atomic grid
        const cols = 16;
        const rows = 10;
        const cell = Math.min((w * 0.48) / cols, (h - 48) / rows);
        const startX = 24;
        const startY = (h - rows * cell) * 0.5;
        let remaining = 0;
        nucleiRef.current.forEach((a, idx) => {
          if (!a.decayed) remaining += 1;
          const c = idx % cols;
          const r = Math.floor(idx / cols);
          ctx.beginPath();
          ctx.arc(startX + (c + 0.5) * cell, startY + (r + 0.5) * cell, cell * 0.34, 0, Math.PI * 2);
          ctx.fillStyle = a.decayed ? 'rgba(100, 116, 139, 0.32)' : '#34d399';
          ctx.fill();
        });

        // Right half: N(t) exponential decay graph vs analytical curve
        const gx0 = w * 0.56;
        const gw = w - gx0 - 24;
        const gy0 = 28;
        const gh = h - 56;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.strokeRect(gx0, gy0, gw, gh);

        const maxT = Math.max(cur.params.halfLifeSec * 3.5, simElapsedRef.current + 1);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
        ctx.beginPath();
        for (let i = 0; i <= 40; i++) {
          const tt = (i / 40) * maxT;
          const expN = computeExpectedRemaining(160, tt, cur.params.halfLifeSec);
          const px = gx0 + (tt / maxT) * gw;
          const py = gy0 + gh - (expN / 160) * gh;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.restore();

        if (decayHistoryRef.current.length > 1) {
          ctx.beginPath();
          decayHistoryRef.current.forEach((pt, idx) => {
            const px = gx0 + (pt.t / maxT) * gw;
            const py = gy0 + gh - (pt.count / 160) * gh;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        if (now - lastReadoutAt > 120) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `Còn lại N = ${remaining}/160 · T₁/₂ = ${cur.params.halfLifeSec.toFixed(1)} s · t = ${simElapsedRef.current.toFixed(1)} s`
          );
        }
      } else if (cur.simType === 'magnetic_field') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        const cx = w * 0.5;
        const cy = h * 0.5;

        const drawArrowAtPoint = (px: number, py: number, dx: number, dy: number, color: string) => {
          const len = Math.hypot(dx, dy) || 1;
          const ux = dx / len;
          const uy = dy / len;
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(px + ux * 5.5, py + uy * 5.5);
          ctx.lineTo(px - ux * 4.5 - uy * 3.6, py - uy * 4.5 + ux * 3.6);
          ctx.lineTo(px - ux * 4.5 + uy * 3.6, py - uy * 4.5 - ux * 3.6);
          ctx.closePath();
          ctx.fill();
        };

        const drawArrowOnCurve = (pts: Array<{ x: number; y: number }>, color: string, frac = 0.5) => {
          if (pts.length < 10) return;
          const midIdx = Math.max(1, Math.min(pts.length - 2, Math.floor(pts.length * frac)));
          const p0 = pts[midIdx - 1];
          const p1 = pts[midIdx + 1];
          drawArrowAtPoint(pts[midIdx].x, pts[midIdx].y, p1.x - p0.x, p1.y - p0.y, color);
        };

        const drawCompassNeedle = (px: number, py: number, bx: number, by: number, size = 8, highlight = false) => {
          const mag = Math.hypot(bx, by);
          if (mag < 1e-6) return;
          const ang = Math.atan2(by, bx);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang);
          if (highlight) {
            ctx.beginPath();
            ctx.arc(0, 0, size + 4, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
          // North red half
          ctx.beginPath();
          ctx.moveTo(size, 0);
          ctx.lineTo(0, -size * 0.34);
          ctx.lineTo(0, size * 0.34);
          ctx.closePath();
          ctx.fillStyle = '#ef4444';
          ctx.fill();
          // South light half
          ctx.beginPath();
          ctx.moveTo(-size, 0);
          ctx.lineTo(0, -size * 0.34);
          ctx.lineTo(0, size * 0.34);
          ctx.closePath();
          ctx.fillStyle = '#cbd5e1';
          ctx.fill();
          ctx.restore();
        };

        const traceStoppedFieldLine = (
          startX: number,
          startY: number,
          fn: (x: number, y: number) => { bx: number; by: number },
          stepSize: number,
          maxSteps: number,
          stopPredicate?: (x: number, y: number, stepIdx: number) => boolean
        ): Array<{ x: number; y: number }> => {
          const pts: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];
          let x = startX;
          let y = startY;
          for (let i = 0; i < maxSteps; i++) {
            const k1 = fn(x, y);
            const m1 = Math.hypot(k1.bx, k1.by);
            if (m1 < 1e-6) break;
            const vx1 = k1.bx / m1;
            const vy1 = k1.by / m1;
            const mx = x + vx1 * stepSize * 0.5;
            const my = y + vy1 * stepSize * 0.5;
            const k2 = fn(mx, my);
            const m2 = Math.hypot(k2.bx, k2.by);
            if (m2 < 1e-6) break;
            x += (k2.bx / m2) * stepSize;
            y += (k2.by / m2) * stepSize;
            pts.push({ x, y });
            if (x < -40 || x > w + 40 || y < -40 || y > h + 40) break;
            if (stopPredicate && i > 1 && stopPredicate(x, y, i)) break;
          }
          return pts;
        };

        const renderCachedIronFilings = (
          cacheKey: string,
          fieldFn: (x: number, y: number) => { bx: number; by: number },
          refMag: number,
          isInsideMagnet?: (x: number, y: number) => boolean,
          poleCenters?: Array<{ x: number; y: number }>
        ) => {
          if (cur.magnetVisualMode === 'lines') return;
          if (ironFilingsCacheRef.current?.key !== cacheKey && typeof document !== 'undefined') {
            const off = document.createElement('canvas');
            off.width = Math.max(1, Math.round(w));
            off.height = Math.max(1, Math.round(h));
            const octx = off.getContext('2d');
            if (octx) {
              // Deterministic fast PRNG (Mulberry32) so filings stay crisp & jitter-free
              let seed = 0x9e3779b9;
              const rand = () => {
                seed = (seed + 0x6d2b79f5) >>> 0;
                let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
                t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
                return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
              };

              const anchors = poleCenters && poleCenters.length > 0 ? poleCenters : [{ x: cx, y: cy }];
              const totalFilings = 3200;
              const maxSpan = Math.hypot(w, h) * 0.52;

              for (let i = 0; i < totalFilings; i++) {
                let fx: number;
                let fy: number;
                if (i < 1350) {
                  // Uniform background scatter so far field arcs look complete
                  fx = rand() * w;
                  fy = rand() * h;
                } else {
                  // Dense pole-focused scatter just like real iron filings around magnet ends
                  const anchor = anchors[i % anchors.length];
                  const ang = rand() * Math.PI * 2;
                  const rad = 6 + Math.pow(rand(), 1.65) * maxSpan * 0.72;
                  fx = anchor.x + Math.cos(ang) * rad;
                  fy = anchor.y + Math.sin(ang) * rad;
                  if (fx < 4 || fx > w - 4 || fy < 4 || fy > h - 4) continue;
                }

                const bf = fieldFn(fx, fy);
                const mag = Math.hypot(bf.bx, bf.by);
                if (mag < 1e-4) continue;

                const ux = bf.bx / mag;
                const uy = bf.by / mag;
                const rel = Math.min(1.4, mag / Math.max(1e-3, refMag));
                const inside = isInsideMagnet ? isInsideMagnet(fx, fy) : false;
                const baseAlpha = Math.min(0.92, 0.2 + 0.68 * Math.pow(rel, 0.36));
                const alpha = inside ? baseAlpha * 0.42 : baseAlpha;
                const halfLen = 2.6 + Math.min(3.4, rel * 2.1) + rand() * 2.1;

                octx.beginPath();
                octx.moveTo(fx - ux * halfLen, fy - uy * halfLen);
                octx.lineTo(fx + ux * halfLen, fy + uy * halfLen);
                octx.strokeStyle =
                  i % 5 === 0
                    ? `rgba(148, 163, 184, ${(alpha * 0.85).toFixed(2)})`
                    : `rgba(226, 232, 240, ${alpha.toFixed(2)})`;
                octx.lineWidth = inside ? 0.95 : 1.05 + (i % 3) * 0.2;
                octx.stroke();
              }
            }
            ironFilingsCacheRef.current = { key: cacheKey, canvas: off };
          }
          if (ironFilingsCacheRef.current) {
            ctx.drawImage(ironFilingsCacheRef.current.canvas, 0, 0);
          }
        };

        const drawCachedCurves = (showLineArrows = true) => {
          if (cur.magnetVisualMode === 'filings') return;
          const lineColor = cur.magnetVisualMode === 'both' ? 'rgba(56, 189, 248, 0.54)' : 'rgba(56, 189, 248, 0.78)';
          const openColor = cur.magnetVisualMode === 'both' ? 'rgba(56, 189, 248, 0.48)' : 'rgba(56, 189, 248, 0.72)';
          for (const combined of magnetLinesCacheRef.current.curves) {
            ctx.beginPath();
            combined.forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            });
            ctx.strokeStyle = lineColor;
            ctx.lineWidth = cur.magnetVisualMode === 'both' ? 1.25 : 1.5;
            ctx.stroke();
            if (showLineArrows) drawArrowOnCurve(combined, '#38bdf8', 0.5);
          }
          for (const ray of magnetLinesCacheRef.current.openCurves) {
            ctx.beginPath();
            ray.forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            });
            ctx.strokeStyle = openColor;
            ctx.lineWidth = cur.magnetVisualMode === 'both' ? 1.2 : 1.45;
            ctx.stroke();
            if (showLineArrows) drawArrowOnCurve(ray, '#38bdf8', 0.45);
          }
        };

        if (cur.magnetMode === 'earth') {
          const earthR = Math.min(w, h) * 0.145;
          const tiltRad = -0.2; // ~11.5° geomagnetic dipole tilt
          const strength = Math.max(0.3, Math.abs(cur.params.magneticB));

          // Solar wind particles streaming from left (Sun) deflecting around magnetopause
          if (!cur.paused) {
            solarWindRef.current = solarWindRef.current.map((sw) => {
              let nx = sw.x + sw.vx * dt;
              let ny = sw.y;
              const dx = nx - cx;
              const dy = ny - cy;
              const r = Math.hypot(dx, dy);
              const bowR = earthR * 2.25;
              if (r < bowR && dx < earthR * 0.85) {
                ny += (dy >= 0 ? 1 : -1) * 140 * dt;
              }
              if (nx > w + 12) {
                nx = -12;
                ny = 24 + Math.random() * Math.max(40, h - 48);
              }
              return { ...sw, x: nx, y: ny };
            });
          }

          // Bow shock arc on sunward (left) side
          ctx.save();
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
          ctx.setLineDash([5, 5]);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(cx + earthR * 0.72, cy, earthR * 3.15, Math.PI * 0.62, Math.PI * 1.38);
          ctx.stroke();
          ctx.restore();

          // Solar wind streaks
          for (const sw of solarWindRef.current) {
            ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(sw.x - 12, sw.y);
            ctx.lineTo(sw.x, sw.y);
            ctx.stroke();
          }

          const earthField = (x: number, y: number) =>
            computePlanetaryMagnetosphereField(x, y, cx, cy, tiltRad, strength, 0.28);

          const cacheKey = `earth|${Math.round(w)}|${Math.round(h)}|${strength.toFixed(2)}`;
          if (magnetLinesCacheRef.current.key !== cacheKey) {
            const curves: Array<Array<{ x: number; y: number }>> = [];
            const openCurves: Array<Array<{ x: number; y: number }>> = [];
            const startRadii = [earthR * 1.25, earthR * 1.65, earthR * 2.15, earthR * 2.7, earthR * 3.35];
            for (const side of [-1, 1]) {
              for (const radShell of startRadii) {
                const sx = cx + side * radShell * Math.cos(tiltRad);
                const sy = cy + side * radShell * Math.sin(tiltRad);
                const forward = traceMagneticFieldLine(sx, sy, earthField, 4.2, 220, earthR * 0.78, { x: cx, y: cy });
                const backward = traceMagneticFieldLine(
                  sx,
                  sy,
                  (x, y) => {
                    const f = earthField(x, y);
                    return { bx: -f.bx, by: -f.by };
                  },
                  4.2,
                  220,
                  earthR * 0.78,
                  { x: cx, y: cy }
                );
                const combined = [...backward.reverse(), ...forward.slice(1)];
                if (combined.length > 6) curves.push(combined);
              }
            }
            for (const poleSign of [-1, 1]) {
              for (const angOff of [-0.16, 0.16]) {
                const px = cx - poleSign * Math.sin(tiltRad + angOff) * (earthR * 0.96);
                const py = cy + poleSign * Math.cos(tiltRad + angOff) * (earthR * 0.96);
                const polarFn =
                  poleSign > 0
                    ? earthField
                    : (x: number, y: number) => {
                        const f = earthField(x, y);
                        return { bx: -f.bx, by: -f.by };
                      };
                const ray = traceMagneticFieldLine(px, py, polarFn, 4.2, 55, 6);
                if (ray.length > 4) openCurves.push(poleSign > 0 ? ray : ray.reverse());
              }
            }
            magnetLinesCacheRef.current = { key: cacheKey, curves, openCurves };
          }

          drawCachedCurves(true);

          // Real Earth sphere using NASA/Wikimedia online texture renderer
          drawEarthSphere(ctx, cx, cy, earthR, simElapsedRef.current * 0.65);

          // Glowing polar aurora ovals (green/cyan)
          for (const poleSign of [-1, 1]) {
            const px = cx - poleSign * Math.sin(tiltRad) * (earthR * 0.84);
            const py = cy + poleSign * Math.cos(tiltRad) * (earthR * 0.84);
            const grad = ctx.createRadialGradient(px, py, 1, px, py, earthR * 0.42);
            grad.addColorStop(0, 'rgba(52, 211, 153, 0.65)');
            grad.addColorStop(1, 'rgba(52, 211, 153, 0)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.ellipse(px, py, earthR * 0.36, earthR * 0.14, tiltRad, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.font = '10px sans-serif';
          ctx.fillStyle = 'rgba(253, 224, 71, 0.82)';
          ctx.fillText('Gió Mặt Trời →', 16, 24);
          ctx.fillStyle = 'rgba(103, 232, 249, 0.88)';
          ctx.fillText('Từ quyển Trái Đất · Cực Nam địa lý (Từ Bắc N) → Cực Bắc địa lý (Từ Nam S)', cx - 180, h - 14);

          if (magnetProbeRef.current) {
            const bf = earthField(magnetProbeRef.current.x, magnetProbeRef.current.y);
            drawCompassNeedle(magnetProbeRef.current.x, magnetProbeRef.current.y, bf.bx, bf.by, 12, true);
          }

          if (now - lastReadoutAt > 120) {
            lastReadoutAt = now;
            onReadoutRef.current(
              `Từ trường Trái Đất · Độ nghiêng trục từ ~11.5° · B = ${(strength * 45).toFixed(0)} μT · Nhấn để đặt la bàn`
            );
          }
        } else if (cur.magnetMode === 'solenoid') {
          const coilLen = 190;
          const coilH = 74;
          const bStr = cur.params.magneticB === 0 ? 0.85 : cur.params.magneticB;
          const dir = bStr >= 0 ? 1 : -1;
          const turns = Math.max(4, cur.params.coilTurns);
          const solenoidFn = (x: number, y: number) =>
            computeSolenoidField(x, y, cx, cy, coilLen, coilH, turns, bStr);

          const cacheKey = `solenoid|${Math.round(w)}|${Math.round(h)}|${bStr.toFixed(2)}|${turns}`;
          if (magnetLinesCacheRef.current.key !== cacheKey) {
            const curves: Array<Array<{ x: number; y: number }>> = [];
            const openCurves: Array<Array<{ x: number; y: number }>> = [];
            const boreOffsets = [-24, -14, -6, 6, 14, 24];
            for (const yOff of boreOffsets) {
              const sy = cy + yOff;
              const fwd = traceMagneticFieldLine(cx, sy, solenoidFn, 4.2, 165, 10);
              const bwd = traceMagneticFieldLine(
                cx,
                sy,
                (x, y) => {
                  const f = solenoidFn(x, y);
                  return { bx: -f.bx, by: -f.by };
                },
                4.2,
                165,
                10
              );
              const combined = [...bwd.reverse(), ...fwd.slice(1)];
              if (combined.length > 6) curves.push(combined);
            }
            openCurves.push([
              { x: cx - coilLen * 0.92, y: cy },
              { x: cx + coilLen * 0.92, y: cy },
            ]);
            magnetLinesCacheRef.current = { key: cacheKey, curves, openCurves };
          }

          renderCachedIronFilings(
            cacheKey,
            solenoidFn,
            Math.hypot(solenoidFn(cx, cy).bx, solenoidFn(cx, cy).by) * 0.25,
            (px, py) => Math.abs(px - cx) < coilLen * 0.48 && Math.abs(py - cy) < coilH * 0.44,
            [
              { x: cx - coilLen * 0.5, y: cy },
              { x: cx + coilLen * 0.5, y: cy },
            ]
          );

          drawCachedCurves(false);
          if (cur.magnetVisualMode !== 'filings') {
            for (const combined of magnetLinesCacheRef.current.curves) {
              drawArrowOnCurve(combined, '#38bdf8', 0.5);
              drawArrowOnCurve(combined, '#38bdf8', 0.16);
              drawArrowOnCurve(combined, '#38bdf8', 0.84);
            }
            drawArrowAtPoint(cx + dir * 24, cy, dir, 0, '#38bdf8');
          }

          // Copper coil loops + right-hand grip current markers
          for (let i = 0; i < turns; i++) {
            const lx = cx - coilLen * 0.5 + (i / Math.max(1, turns - 1)) * coilLen;
            ctx.beginPath();
            ctx.ellipse(lx, cy, 8, coilH * 0.5, 0, 0, Math.PI * 2);
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2.6;
            ctx.stroke();

            ctx.fillStyle = '#fde68a';
            ctx.font = 'bold 10px monospace';
            ctx.fillText(dir > 0 ? '⊙' : '⊗', lx - 4, cy - coilH * 0.5 - 7);
            ctx.fillText(dir > 0 ? '⊗' : '⊙', lx - 4, cy + coilH * 0.5 + 14);
          }

          ctx.font = 'bold 12px sans-serif';
          ctx.fillStyle = dir > 0 ? '#ef4444' : '#3b82f6';
          ctx.fillText(dir > 0 ? 'N' : 'S', cx + coilLen * 0.56, cy + 4);
          ctx.fillStyle = dir > 0 ? '#3b82f6' : '#ef4444';
          ctx.fillText(dir > 0 ? 'S' : 'N', cx - coilLen * 0.56 - 10, cy + 4);

          if (magnetProbeRef.current) {
            const bf = solenoidFn(magnetProbeRef.current.x, magnetProbeRef.current.y);
            drawCompassNeedle(magnetProbeRef.current.x, magnetProbeRef.current.y, bf.bx, bf.by, 12, true);
          }

          if (now - lastReadoutAt > 120) {
            lastReadoutAt = now;
            onReadoutRef.current(
              `Ống dây Solenoid (${turns} vòng) · B = ${bStr.toFixed(2)} T · Biot-Savart đường sức kín (Ra N → Vào S)`
            );
          }
        } else if (cur.magnetMode === 'horseshoe') {
          // Horseshoe (U-Shaped) Magnet: Left tip = N (red), Right tip = S (blue)
          const bStr = cur.params.magneticB === 0 ? 0.85 : cur.params.magneticB;
          const dir = bStr >= 0 ? 1 : -1;
          const halfGap = 46;
          const armLen = 64;
          const wHalf = 13;
          const rMid = halfGap + wHalf;
          const yTop = cy - armLen * 0.82;
          const yArc = cy + armLen * 0.14;
          const horseshoeFn = (x: number, y: number) =>
            computeHorseshoeMagnetField(x, y, cx, cy, bStr, halfGap, armLen);

          const isInsideU = (px: number, py: number, pad = 1) => {
            if (py >= yTop + pad && py <= yArc) {
              if (Math.abs(px - (cx - rMid)) < wHalf - pad) return true;
              if (Math.abs(px - (cx + rMid)) < wHalf - pad) return true;
            }
            if (py > yArc) {
              const dist = Math.hypot(px - cx, py - yArc);
              if (dist >= halfGap + pad && dist <= rMid + wHalf - pad) return true;
            }
            return false;
          };

          const cacheKey = `horseshoe|${Math.round(w)}|${Math.round(h)}|${bStr.toFixed(2)}`;
          if (magnetLinesCacheRef.current.key !== cacheKey) {
            const curves: Array<Array<{ x: number; y: number }>> = [];
            const openCurves: Array<Array<{ x: number; y: number }>> = [];

            // Uniform parallel lines across the top air gap + arching upper fringe loops
            const gapSeedsY = [yTop - 52, yTop - 32, yTop - 16, yTop + 6, yTop + 18, yTop + 30, yTop + 42, yTop + 54];
            for (const sy of gapSeedsY) {
              const fwd = traceStoppedFieldLine(cx, sy, horseshoeFn, 3.8, 180, (px, py) => isInsideU(px, py, 1));
              const bwd = traceStoppedFieldLine(
                cx,
                sy,
                (x, y) => {
                  const f = horseshoeFn(x, y);
                  return { bx: -f.bx, by: -f.by };
                },
                3.8,
                180,
                (px, py) => isInsideU(px, py, 1)
              );
              const combined = [...bwd.reverse(), ...fwd.slice(1)];
              if (combined.length > 4) curves.push(combined);
            }

            // Outer flank dipole arches looping around outside the arms/yoke
            for (const xOff of [-(rMid + wHalf + 22), rMid + wHalf + 22, -(rMid + wHalf + 48), rMid + wHalf + 48]) {
              const sx = cx + xOff;
              const sy = cy - 6;
              const fwd = traceStoppedFieldLine(sx, sy, horseshoeFn, 4.0, 210, (px, py) => isInsideU(px, py, 1));
              const bwd = traceStoppedFieldLine(
                sx,
                sy,
                (x, y) => {
                  const f = horseshoeFn(x, y);
                  return { bx: -f.bx, by: -f.by };
                },
                4.0,
                210,
                (px, py) => isInsideU(px, py, 1)
              );
              const combined = [...bwd.reverse(), ...fwd.slice(1)];
              if (combined.length > 6) curves.push(combined);
            }

            // Polar end starburst rays at top caps
            for (const xOff of [-5, 0, 5]) {
              const leftRay = traceStoppedFieldLine(
                cx - rMid + xOff,
                yTop - 2,
                dir > 0
                  ? horseshoeFn
                  : (x, y) => {
                      const f = horseshoeFn(x, y);
                      return { bx: -f.bx, by: -f.by };
                    },
                4.0,
                48
              );
              if (leftRay.length > 4) openCurves.push(dir > 0 ? leftRay : leftRay.reverse());
              const rightRay = traceStoppedFieldLine(
                cx + rMid + xOff,
                yTop - 2,
                dir > 0
                  ? (x, y) => {
                      const f = horseshoeFn(x, y);
                      return { bx: -f.bx, by: -f.by };
                    }
                  : horseshoeFn,
                4.0,
                48
              );
              if (rightRay.length > 4) openCurves.push(dir > 0 ? rightRay.reverse() : rightRay);
            }

            magnetLinesCacheRef.current = { key: cacheKey, curves, openCurves };
          }

          renderCachedIronFilings(
            cacheKey,
            horseshoeFn,
            Math.hypot(horseshoeFn(cx, yTop + 20).bx, horseshoeFn(cx, yTop + 20).by) * 0.45,
            (px, py) => isInsideU(px, py, 0),
            [
              { x: cx - rMid, y: yTop + 4 },
              { x: cx + rMid, y: yTop + 4 },
            ]
          );
          drawCachedCurves(true);

          if (cur.magnetVisualMode === 'lines') {
            for (let gx = 46; gx < w - 30; gx += 68) {
              for (let gy = 40; gy < h - 30; gy += 56) {
                if (isInsideU(gx, gy, -10)) continue;
                const bf = horseshoeFn(gx, gy);
                drawCompassNeedle(gx, gy, bf.bx, bf.by, 7.5, false);
              }
            }
          }

          // Draw Horseshoe U-Magnet body (Red N half / Blue S half)
          const halfThick = wHalf;
          ctx.save();
          // Left prong + left half of U yoke (Red if bStr >= 0)
          ctx.strokeStyle = dir > 0 ? '#dc2626' : '#2563eb';
          ctx.lineWidth = halfThick * 2;
          ctx.lineCap = 'butt';
          ctx.beginPath();
          ctx.moveTo(cx - rMid, yTop);
          ctx.lineTo(cx - rMid, yArc);
          ctx.arc(cx, yArc, rMid, Math.PI, Math.PI * 0.5, true);
          ctx.stroke();

          // Right prong + right half of U yoke (Blue if bStr >= 0)
          ctx.strokeStyle = dir > 0 ? '#2563eb' : '#dc2626';
          ctx.beginPath();
          ctx.moveTo(cx + rMid, yTop);
          ctx.lineTo(cx + rMid, yArc);
          ctx.arc(cx, yArc, rMid, 0, Math.PI * 0.5, false);
          ctx.stroke();

          // Clean outline along outer & inner U-arc
          ctx.lineWidth = 1.4;
          ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
          ctx.beginPath();
          ctx.moveTo(cx - rMid - halfThick, yTop);
          ctx.lineTo(cx - rMid - halfThick, yArc);
          ctx.arc(cx, yArc, rMid + halfThick, Math.PI, 0, true);
          ctx.lineTo(cx + rMid + halfThick, yTop);
          ctx.lineTo(cx + rMid - halfThick, yTop);
          ctx.lineTo(cx + rMid - halfThick, yArc);
          ctx.arc(cx, yArc, rMid - halfThick, 0, Math.PI, false);
          ctx.lineTo(cx - rMid + halfThick, yTop);
          ctx.closePath();
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 13px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(dir > 0 ? 'N' : 'S', cx - rMid, yTop + 15);
          ctx.fillText(dir > 0 ? 'S' : 'N', cx + rMid, yTop + 15);
          ctx.restore();
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';

          if (magnetProbeRef.current) {
            const bf = horseshoeFn(magnetProbeRef.current.x, magnetProbeRef.current.y);
            drawCompassNeedle(magnetProbeRef.current.x, magnetProbeRef.current.y, bf.bx, bf.by, 12, true);
          }

          if (now - lastReadoutAt > 120) {
            lastReadoutAt = now;
            onReadoutRef.current(
              `Nam châm chữ U · B = ${bStr.toFixed(2)} T · Từ trường đều song song trong khe hở (N → S)`
            );
          }
        } else if (cur.magnetMode === 'attract' || cur.magnetMode === 'repel') {
          // Twin Bar Magnets: Attract (N <-> S) or Repel (N <-> N)
          const twinKind = cur.magnetMode;
          const bStr = cur.params.magneticB === 0 ? 0.85 : cur.params.magneticB;
          const dir = bStr >= 0 ? 1 : -1;
          const poleGapPx = Math.round(Math.max(30, Math.min(140, cur.params.slitSepMm * 80)));
          const halfLen = 52;
          const halfH = 14;
          const centerOffset = halfLen + poleGapPx * 0.5;
          const leftCx = cx - centerOffset;
          const rightCx = cx + centerOffset;
          const twinFn = (x: number, y: number) =>
            computeTwinBarMagnetsField(x, y, cx, cy, poleGapPx, twinKind, bStr, halfLen, halfH);

          const isInsideTwins = (px: number, py: number, pad = 1) =>
            (Math.abs(px - leftCx) < halfLen - pad && Math.abs(py - cy) < halfH - pad) ||
            (Math.abs(px - rightCx) < halfLen - pad && Math.abs(py - cy) < halfH - pad);

          const cacheKey = `${twinKind}|${Math.round(w)}|${Math.round(h)}|${poleGapPx}|${bStr.toFixed(2)}`;
          if (magnetLinesCacheRef.current.key !== cacheKey) {
            const curves: Array<Array<{ x: number; y: number }>> = [];
            const openCurves: Array<Array<{ x: number; y: number }>> = [];

            if (twinKind === 'attract') {
              // Strong bridging field lines connecting facing poles N1 -> S2 across center gap
              for (const yOff of [-28, -20, -13, -7, -2, 2, 7, 13, 20, 28]) {
                const fwd = traceStoppedFieldLine(cx, cy + yOff, twinFn, 3.8, 175, (px, py) => isInsideTwins(px, py, 1));
                const bwd = traceStoppedFieldLine(
                  cx,
                  cy + yOff,
                  (x, y) => {
                    const f = twinFn(x, y);
                    return { bx: -f.bx, by: -f.by };
                  },
                  3.8,
                  175,
                  (px, py) => isInsideTwins(px, py, 1)
                );
                const combined = [...bwd.reverse(), ...fwd.slice(1)];
                if (combined.length > 4) curves.push(combined);
              }
              // Dipole loops over each individual bar magnet
              for (const barX of [leftCx, rightCx]) {
                for (const side of [-1, 1]) {
                  for (const rPerp of [28, 46, 72]) {
                    const fwd = traceStoppedFieldLine(barX, cy + side * rPerp, twinFn, 4.0, 210, (px, py) => isInsideTwins(px, py, 1));
                    const bwd = traceStoppedFieldLine(
                      barX,
                      cy + side * rPerp,
                      (x, y) => {
                        const f = twinFn(x, y);
                        return { bx: -f.bx, by: -f.by };
                      },
                      4.0,
                      210,
                      (px, py) => isInsideTwins(px, py, 1)
                    );
                    const combined = [...bwd.reverse(), ...fwd.slice(1)];
                    if (combined.length > 6) curves.push(combined);
                  }
                }
              }
            } else {
              // Repel (N <-> N): lines exit BOTH facing poles, hit neutral wall at x=cx, bend up/down & return to own S pole!
              const facingOutLeft = dir > 0 ? twinFn : (x: number, y: number) => {
                const f = twinFn(x, y);
                return { bx: -f.bx, by: -f.by };
              };
              for (const side of [-1, 1]) {
                for (const yMag of [2, 6, 10, 13]) {
                  const lRay = traceStoppedFieldLine(
                    leftCx + halfLen + 2,
                    cy + side * yMag,
                    facingOutLeft,
                    3.8,
                    220,
                    (px, py) => isInsideTwins(px, py, 1)
                  );
                  if (lRay.length > 4) curves.push(dir > 0 ? lRay : lRay.reverse());

                  const rRay = traceStoppedFieldLine(
                    rightCx - halfLen - 2,
                    cy + side * yMag,
                    facingOutLeft,
                    3.8,
                    220,
                    (px, py) => isInsideTwins(px, py, 1)
                  );
                  if (rRay.length > 4) curves.push(dir > 0 ? rRay : rRay.reverse());
                }
                // Side loops around each magnet back to its outer pole
                for (const rPerp of [30, 52, 82]) {
                  for (const barX of [leftCx, rightCx]) {
                    const fwd = traceStoppedFieldLine(barX, cy + side * rPerp, twinFn, 4.0, 210, (px, py) => isInsideTwins(px, py, 1));
                    const bwd = traceStoppedFieldLine(
                      barX,
                      cy + side * rPerp,
                      (x, y) => {
                        const f = twinFn(x, y);
                        return { bx: -f.bx, by: -f.by };
                      },
                      4.0,
                      210,
                      (px, py) => isInsideTwins(px, py, 1)
                    );
                    const combined = [...bwd.reverse(), ...fwd.slice(1)];
                    if (combined.length > 6) curves.push(combined);
                  }
                }
              }
            }

            // Outer end polar rays at extreme left & right ends
            for (const fOff of [-5, 0, 5]) {
              const leftEndFn = (x: number, y: number) => {
                const f = twinFn(x, y);
                return dir > 0 ? { bx: -f.bx, by: -f.by } : f;
              };
              const rightEndFn = (x: number, y: number) => {
                const f = twinFn(x, y);
                if (twinKind === 'attract') return dir > 0 ? f : { bx: -f.bx, by: -f.by };
                return dir > 0 ? { bx: -f.bx, by: -f.by } : f;
              };
              const lOut = traceStoppedFieldLine(leftCx - halfLen - 2, cy + fOff, leftEndFn, 4.0, 50);
              if (lOut.length > 4) openCurves.push(dir > 0 ? lOut.reverse() : lOut);
              const rOut = traceStoppedFieldLine(rightCx + halfLen + 2, cy + fOff, rightEndFn, 4.0, 50);
              if (rOut.length > 4) {
                const forwardOut = twinKind === 'attract' ? dir > 0 : dir < 0;
                openCurves.push(forwardOut ? rOut : rOut.reverse());
              }
            }

            magnetLinesCacheRef.current = { key: cacheKey, curves, openCurves };
          }

          renderCachedIronFilings(
            cacheKey,
            twinFn,
            Math.hypot(twinFn(cx, cy - 28).bx, twinFn(cx, cy - 28).by) * 0.45,
            (px, py) => isInsideTwins(px, py, 0),
            [
              { x: leftCx - halfLen, y: cy },
              { x: leftCx + halfLen, y: cy },
              { x: rightCx - halfLen, y: cy },
              { x: rightCx + halfLen, y: cy },
            ]
          );
          drawCachedCurves(true);

          if (twinKind === 'repel') {
            // Subtle neutral X point B=0 marker right in the symmetry center
            ctx.save();
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = 'rgba(253, 224, 71, 0.9)';
            ctx.font = '10px monospace';
            ctx.fillText('B = 0', cx - 14, cy - 10);
            ctx.restore();
          }

          // Draw the 2 rectangular bars cleanly
          const drawSingleBarBody = (bx: number, flipped: boolean) => {
            const leftIsRed = flipped ? dir > 0 : dir < 0;
            ctx.fillStyle = leftIsRed ? '#dc2626' : '#2563eb';
            ctx.fillRect(bx - halfLen, cy - halfH, halfLen, halfH * 2);
            ctx.fillStyle = leftIsRed ? '#2563eb' : '#dc2626';
            ctx.fillRect(bx, cy - halfH, halfLen, halfH * 2);
            ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
            ctx.lineWidth = 1.4;
            ctx.strokeRect(bx - halfLen, cy - halfH, halfLen * 2, halfH * 2);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 12px sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(leftIsRed ? 'N' : 'S', bx - halfLen * 0.5, cy + 1);
            ctx.fillText(leftIsRed ? 'S' : 'N', bx + halfLen * 0.5, cy + 1);
          };
          drawSingleBarBody(leftCx, false);
          drawSingleBarBody(rightCx, twinKind === 'repel');
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';

          if (magnetProbeRef.current) {
            const bf = twinFn(magnetProbeRef.current.x, magnetProbeRef.current.y);
            drawCompassNeedle(magnetProbeRef.current.x, magnetProbeRef.current.y, bf.bx, bf.by, 12, true);
          }

          if (now - lastReadoutAt > 120) {
            lastReadoutAt = now;
            onReadoutRef.current(
              twinKind === 'attract'
                ? `2 Nam châm hút nhau (N ↔ S) · Khoảng cách = ${poleGapPx} px · B = ${bStr.toFixed(2)} T`
                : `2 Nam châm đẩy nhau (N ↔ N) · Điểm trung hòa B = 0 ở tâm · Khoảng cách = ${poleGapPx} px`
            );
          }
        } else if (cur.magnetMode === 'ring') {
          // Ring (Annular) Magnet rotated by angleDeg
          const angleRad = (cur.params.angleDeg * Math.PI) / 180;
          const bStr = cur.params.magneticB === 0 ? 0.85 : cur.params.magneticB;
          const dir = bStr >= 0 ? 1 : -1;
          const outerR = 54;
          const innerR = 24;
          const cosA = Math.cos(angleRad);
          const sinA = Math.sin(angleRad);
          const ringFn = (x: number, y: number) =>
            computeRingMagnetField(x, y, cx, cy, angleRad, bStr, outerR, innerR);

          const isInsideRing = (px: number, py: number, pad = 1) => {
            const r = Math.hypot(px - cx, py - cy);
            return r >= innerR + pad && r <= outerR - pad;
          };

          const cacheKey = `ring|${Math.round(w)}|${Math.round(h)}|${Math.round(cur.params.angleDeg)}|${bStr.toFixed(2)}`;
          if (magnetLinesCacheRef.current.key !== cacheKey) {
            const curves: Array<Array<{ x: number; y: number }>> = [];
            const openCurves: Array<Array<{ x: number; y: number }>> = [];
            const perpX = -sinA;
            const perpY = cosA;

            // Lines crossing central circular bore + wrapping outside outer rim
            for (const rOff of [-14, -7, 0, 7, 14, -68, 68, -86, 86, -110, 110, -142, 142]) {
              const sx = cx + perpX * rOff;
              const sy = cy + perpY * rOff;
              const fwd = traceStoppedFieldLine(sx, sy, ringFn, 3.8, 220, (px, py) => isInsideRing(px, py, 1));
              const bwd = traceStoppedFieldLine(
                sx,
                sy,
                (x, y) => {
                  const f = ringFn(x, y);
                  return { bx: -f.bx, by: -f.by };
                },
                3.8,
                220,
                (px, py) => isInsideRing(px, py, 1)
              );
              const combined = [...bwd.reverse(), ...fwd.slice(1)];
              if (combined.length > 4) curves.push(combined);
            }

            for (const aOff of [-0.18, 0, 0.18]) {
              const angN = angleRad + (dir > 0 ? 0 : Math.PI) + aOff;
              const nRay = traceStoppedFieldLine(cx + Math.cos(angN) * (outerR + 2), cy + Math.sin(angN) * (outerR + 2), ringFn, 4.0, 52);
              if (nRay.length > 4) openCurves.push(nRay);
              const angS = angleRad + (dir > 0 ? Math.PI : 0) + aOff;
              const sRay = traceStoppedFieldLine(
                cx + Math.cos(angS) * (outerR + 2),
                cy + Math.sin(angS) * (outerR + 2),
                (x, y) => {
                  const f = ringFn(x, y);
                  return { bx: -f.bx, by: -f.by };
                },
                4.0,
                52
              );
              if (sRay.length > 4) openCurves.push(sRay.reverse());
            }

            magnetLinesCacheRef.current = { key: cacheKey, curves, openCurves };
          }

          renderCachedIronFilings(
            cacheKey,
            ringFn,
            Math.hypot(ringFn(cx + outerR + 18, cy).bx, ringFn(cx + outerR + 18, cy).by) * 0.48,
            (px, py) => isInsideRing(px, py, 0),
            [
              { x: cx + cosA * outerR, y: cy + sinA * outerR },
              { x: cx - cosA * outerR, y: cy - sinA * outerR },
            ]
          );
          drawCachedCurves(true);

          // Draw Annular Ring Magnet (Red N semicircle / Blue S semicircle)
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(angleRad);
          // S half (-PI/2 .. +PI/2 shifted by PI)
          ctx.beginPath();
          ctx.arc(0, 0, outerR, Math.PI * 0.5, Math.PI * 1.5, false);
          ctx.arc(0, 0, innerR, Math.PI * 1.5, Math.PI * 0.5, true);
          ctx.closePath();
          ctx.fillStyle = dir > 0 ? '#2563eb' : '#dc2626';
          ctx.fill();

          // N half (-PI/2 .. +PI/2)
          ctx.beginPath();
          ctx.arc(0, 0, outerR, -Math.PI * 0.5, Math.PI * 0.5, false);
          ctx.arc(0, 0, innerR, Math.PI * 0.5, -Math.PI * 0.5, true);
          ctx.closePath();
          ctx.fillStyle = dir > 0 ? '#dc2626' : '#2563eb';
          ctx.fill();

          ctx.strokeStyle = 'rgba(248, 250, 252, 0.72)';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, outerR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(0, 0, innerR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(dir > 0 ? 'S' : 'N', -(outerR + innerR) * 0.5, 1);
          ctx.fillText(dir > 0 ? 'N' : 'S', (outerR + innerR) * 0.5, 1);
          ctx.restore();
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';

          if (magnetProbeRef.current) {
            const bf = ringFn(magnetProbeRef.current.x, magnetProbeRef.current.y);
            drawCompassNeedle(magnetProbeRef.current.x, magnetProbeRef.current.y, bf.bx, bf.by, 12, true);
          }

          if (now - lastReadoutAt > 120) {
            lastReadoutAt = now;
            onReadoutRef.current(
              `Nam châm tròn (Vòng xuyến) · Góc = ${Math.round(cur.params.angleDeg)}° · B = ${bStr.toFixed(2)} T`
            );
          }
        } else {
          // Bar Magnet N-S: Exact surface-current block field + realistic iron filings + closed loops & polar rays
          const angleRad = (cur.params.angleDeg * Math.PI) / 180;
          const bStr = cur.params.magneticB === 0 ? 0.85 : cur.params.magneticB;
          const magnetW = 128;
          const magnetH = 30;
          const halfLen = magnetW * 0.5;
          const halfH = magnetH * 0.5;
          const fieldFn = (x: number, y: number) =>
            computeBarMagnetBlockField(x, y, cx, cy, angleRad, bStr, halfLen, halfH);

          const cosA = Math.cos(angleRad);
          const sinA = Math.sin(angleRad);
          const signB = bStr >= 0 ? 1 : -1;
          const perpX = -sinA;
          const perpY = cosA;

          const isInsideBar = (px: number, py: number, pad = 1) => {
            const dx = px - cx;
            const dy = py - cy;
            const lx = dx * cosA + dy * sinA;
            const ly = -dx * sinA + dy * cosA;
            return Math.abs(lx) < halfLen - pad && Math.abs(ly) < halfH - pad;
          };

          const cacheKey = `bar|${Math.round(w)}|${Math.round(h)}|${Math.round(cur.params.angleDeg)}|${bStr.toFixed(2)}`;
          if (magnetLinesCacheRef.current.key !== cacheKey) {
            const curves: Array<Array<{ x: number; y: number }>> = [];
            const openCurves: Array<Array<{ x: number; y: number }>> = [];

            // Closed symmetric shells traced forward (+B -> S face) & backward (-B -> N face) stopping right on the pole surface!
            const perpRadii = [25, 39, 57, 80, 108, 144, 188];
            for (const side of [-1, 1]) {
              for (const rPerp of perpRadii) {
                const sx = cx + perpX * side * rPerp;
                const sy = cy + perpY * side * rPerp;
                const fwd = traceStoppedFieldLine(sx, sy, fieldFn, 3.8, 240, (px, py) => isInsideBar(px, py, 1));
                const bwd = traceStoppedFieldLine(
                  sx,
                  sy,
                  (x, y) => {
                    const f = fieldFn(x, y);
                    return { bx: -f.bx, by: -f.by };
                  },
                  3.8,
                  240,
                  (px, py) => isInsideBar(px, py, 1)
                );
                const combined = [...bwd.reverse(), ...fwd.slice(1)];
                if (combined.length > 6) curves.push(combined);
              }
            }

            // Symmetric near-axial polar starburst rays fanning cleanly off N & entering S
            for (const fOff of [-9, -4, 0, 4, 9]) {
              const nStartX = cx + signB * cosA * (halfLen + 1.5) + perpX * fOff;
              const nStartY = cy + signB * sinA * (halfLen + 1.5) + perpY * fOff;
              const nRay = traceStoppedFieldLine(nStartX, nStartY, fieldFn, 4.0, 58);
              if (nRay.length > 4) openCurves.push(nRay);

              const sStartX = cx - signB * cosA * (halfLen + 1.5) + perpX * fOff;
              const sStartY = cy - signB * sinA * (halfLen + 1.5) + perpY * fOff;
              const sRayBwd = traceStoppedFieldLine(
                sStartX,
                sStartY,
                (x, y) => {
                  const f = fieldFn(x, y);
                  return { bx: -f.bx, by: -f.by };
                },
                4.0,
                58
              );
              if (sRayBwd.length > 4) openCurves.push(sRayBwd.reverse());
            }

            magnetLinesCacheRef.current = { key: cacheKey, curves, openCurves };
          }

          renderCachedIronFilings(
            cacheKey,
            fieldFn,
            Math.hypot(fieldFn(cx + cosA * (halfLen + 12), cy + sinA * (halfLen + 12)).bx, fieldFn(cx + cosA * (halfLen + 12), cy + sinA * (halfLen + 12)).by) * 0.42,
            (px, py) => isInsideBar(px, py, 0),
            [
              { x: cx - cosA * halfLen, y: cy - sinA * halfLen },
              { x: cx + cosA * halfLen, y: cy + sinA * halfLen },
            ]
          );

          drawCachedCurves(true);

          if (cur.magnetVisualMode === 'lines') {
            for (let gx = 46; gx < w - 30; gx += 68) {
              for (let gy = 40; gy < h - 30; gy += 56) {
                if (isInsideBar(gx, gy, -16)) continue;
                const bf = fieldFn(gx, gy);
                drawCompassNeedle(gx, gy, bf.bx, bf.by, 7.5, false);
              }
            }
          }

          // Bar magnet body + subtle internal S -> N closed return lines
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(angleRad);
          ctx.fillStyle = bStr >= 0 ? '#2563eb' : '#dc2626';
          ctx.fillRect(-halfLen, -halfH, halfLen, magnetH);
          ctx.fillStyle = bStr >= 0 ? '#dc2626' : '#2563eb';
          ctx.fillRect(0, -halfH, halfLen, magnetH);
          ctx.save();
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.32)';
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1;
          for (const iy of [-8, 0, 8]) {
            ctx.beginPath();
            ctx.moveTo(-halfLen + 6, iy);
            ctx.lineTo(halfLen - 6, iy);
            ctx.stroke();
          }
          ctx.restore();
          ctx.strokeStyle = 'rgba(248, 250, 252, 0.78)';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(-halfLen, -halfH, magnetW, magnetH);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 13px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(bStr >= 0 ? 'S' : 'N', -halfLen * 0.5, 1);
          ctx.fillText(bStr >= 0 ? 'N' : 'S', halfLen * 0.5, 1);
          ctx.restore();
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';

          if (magnetProbeRef.current) {
            const bf = fieldFn(magnetProbeRef.current.x, magnetProbeRef.current.y);
            drawCompassNeedle(magnetProbeRef.current.x, magnetProbeRef.current.y, bf.bx, bf.by, 12, true);
          }

          if (now - lastReadoutAt > 120) {
            lastReadoutAt = now;
            onReadoutRef.current(
              `Nam châm thẳng N–S · Góc = ${Math.round(cur.params.angleDeg)}° · B = ${bStr.toFixed(2)} T · Mạt sắt & Đường sức (Ra N → Vào S)`
            );
          }
        }
      } else if (cur.simType === 'electromagnetic_induction') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (cur.inductionMode === 'faraday') {
          const cx = w * 0.45;
          const cy = h * 0.52;
          const oscT = simElapsedRef.current * 2.2;
          const magRelX = Math.sin(oscT) * 115;
          const magVelX = 115 * 2.2 * Math.cos(oscT);
          const magX = cx + magRelX;
          const { fluxWb, emfVolts } = computeFaradayInducedEmf(
            cur.params.coilTurns,
            cur.params.magneticB,
            magVelX,
            magRelX,
            64
          );

          if (!cur.paused) {
            emfHistoryRef.current.push({ t: simElapsedRef.current, emf: emfVolts });
            if (emfHistoryRef.current.length > 140) emfHistoryRef.current.shift();
          }

          // Coil turns
          const turns = Math.max(3, cur.params.coilTurns);
          for (let i = 0; i < turns; i++) {
            const tx = cx - 38 + (i / Math.max(1, turns - 1)) * 76;
            ctx.beginPath();
            ctx.ellipse(tx, cy, 8, 42, 0, 0, Math.PI * 2);
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 2.4;
            ctx.stroke();
          }

          // Moving bar magnet
          ctx.fillStyle = '#2563eb';
          ctx.fillRect(magX - 42, cy - 13, 42, 26);
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(magX, cy - 13, 42, 26);
          ctx.strokeStyle = '#e2e8f0';
          ctx.strokeRect(magX - 42, cy - 13, 84, 26);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.fillText('S', magX - 24, cy + 4);
          ctx.fillText('N', magX + 18, cy + 4);

          // Galvanometer & Bulb on right
          const gX = w * 0.82;
          const gY = h * 0.34;
          const needleAng = -Math.PI * 0.5 + Math.max(-1.0, Math.min(1.0, emfVolts * 0.08));
          ctx.beginPath();
          ctx.arc(gX, gY, 30, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(gX, gY);
          ctx.lineTo(gX + Math.cos(needleAng) * 24, gY + Math.sin(needleAng) * 24);
          ctx.strokeStyle = '#f87171';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.fillStyle = '#cbd5e1';
          ctx.font = '10px monospace';
          ctx.fillText('G', gX - 4, gY + 18);

          // Bulb glow proportional to |emf|
          const glow = Math.min(1, Math.abs(emfVolts) / 14);
          const bulbY = h * 0.68;
          if (glow > 0.05) {
            const bg = ctx.createRadialGradient(gX, bulbY, 2, gX, bulbY, 28);
            bg.addColorStop(0, `rgba(253, 224, 71, ${(glow * 0.85).toFixed(2)})`);
            bg.addColorStop(1, 'rgba(253, 224, 71, 0)');
            ctx.fillStyle = bg;
            ctx.beginPath();
            ctx.arc(gX, bulbY, 28, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(gX, bulbY, 10, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(250, 204, 21, ${(0.2 + glow * 0.8).toFixed(2)})`;
          ctx.fill();

          if (now - lastReadoutAt > 120) {
            lastReadoutAt = now;
            onReadoutRef.current(
              `Φ = ${(fluxWb * 1000).toFixed(1)} mWb · Suất điện động ε = ${emfVolts.toFixed(2)} V · N = ${turns} vòng`
            );
          }
        } else {
          // Eddy-Current Magnetic Braking (Làm chậm vật rơi)
          if (!cur.paused) {
            brakeRef.current = stepMagneticBrake(
              brakeRef.current,
              { gravity: cur.params.gravity, magneticB: cur.params.magneticB, mass: cur.params.mass },
              dt
            );
          }
          const st = brakeRef.current;
          const topY = 28;
          const groundY = h - 32;
          const spanPx = groundY - topY;
          const toY = (meters: number) => groundY - (Math.max(0, Math.min(10, meters)) / 10) * spanPx;

          const xFree = w * 0.22;
          const xBrake = w * 0.44;
          const zoneTop = toY(7.8);
          const zoneBot = toY(1.5);

          // Magnetic braking field zone on right drop column
          ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
          ctx.fillRect(xBrake - 42, zoneTop, 84, zoneBot - zoneTop);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.48)';
          ctx.strokeRect(xBrake - 42, zoneTop, 84, zoneBot - zoneTop);
          ctx.fillStyle = 'rgba(125, 211, 252, 0.72)';
          ctx.font = '10px monospace';
          for (let my = zoneTop + 16; my < zoneBot - 8; my += 24) {
            ctx.fillText('⊗ B ⊗', xBrake - 18, my);
          }

          ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
          ctx.beginPath();
          ctx.moveTo(24, groundY);
          ctx.lineTo(w * 0.62, groundY);
          ctx.stroke();

          // Left block: Free Fall
          const yFreePx = toY(st.yFree);
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(xFree - 14, yFreePx - 20, 28, 20);
          ctx.fillStyle = 'rgba(254, 243, 199, 0.85)';
          ctx.font = '10px sans-serif';
          ctx.fillText('Rơi tự do', xFree - 24, topY - 8);

          // Right block: Conductive block slowed by Eddy currents
          const yBrakePx = toY(st.yBrake);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(xBrake - 14, yBrakePx - 20, 28, 20);
          ctx.fillStyle = 'rgba(186, 230, 253, 0.9)';
          ctx.fillText('Phanh từ (Chậm)', xBrake - 38, topY - 8);

          // Eddy swirl inside conductive block when braking
          if (st.eddyForceN > 0.2 && !st.landedBrake) {
            ctx.strokeStyle = '#fde047';
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(xBrake, yBrakePx - 10, 7, 0.3, Math.PI * 1.75);
            ctx.stroke();
            if (cur.showForces) {
              drawVector(xBrake, yBrakePx - 20, 0, -Math.min(42, 12 + st.eddyForceN * 0.9), '#34d399', 'F_từ');
              drawVector(xBrake, yBrakePx, 0, 26, '#f87171', 'P');
            }
          }

          // Right-side v(t) comparison graph
          const gx0 = w * 0.64;
          const gw = w - gx0 - 20;
          const gy0 = topY;
          const gh = groundY - topY;
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
          ctx.strokeRect(gx0, gy0, gw, gh);
          ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
          ctx.fillText('Tốc độ rơi v(t)', gx0 + 6, gy0 + 13);

          if (st.history.length > 1) {
            const tSpan = Math.max(2.0, st.history[st.history.length - 1].t);
            const vMax = 16;
            const drawVLine = (getV: (pt: (typeof st.history)[number]) => number, col: string) => {
              ctx.beginPath();
              st.history.forEach((pt, idx) => {
                const px = gx0 + (pt.t / tSpan) * gw;
                const py = gy0 + gh - Math.min(1, getV(pt) / vMax) * gh;
                if (idx === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              });
              ctx.strokeStyle = col;
              ctx.lineWidth = 1.8;
              ctx.stroke();
            };
            drawVLine((pt) => pt.vFree, '#fbbf24');
            drawVLine((pt) => pt.vBrake, '#38bdf8');
          }

          if (now - lastReadoutAt > 110) {
            lastReadoutAt = now;
            onReadoutRef.current(
              `v_tự do = ${Math.abs(st.vyFree).toFixed(2)} m/s · v_phanh từ = ${Math.abs(st.vyBrake).toFixed(2)} m/s · F_cản từ = ${st.eddyForceN.toFixed(1)} N`
            );
          }
        }
      } else if (cur.simType === 'nuclear_fission') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) {
          fissionRef.current = stepNuclearFission(
            fissionRef.current,
            { controlRods: cur.params.controlRods, width: w, height: h },
            dt
          );
        }
        const st = fissionRef.current;

        // Draw control rods descending from top between fuel columns
        const rodBottomY = 20 + cur.params.controlRods * (h - 40);
        const rodXs = [0.28, 0.5, 0.72, 0.88].map((f) => 80 + f * (w - 130));
        for (const rx of rodXs) {
          ctx.fillStyle = '#475569';
          ctx.fillRect(rx - 3.5, 8, 7, Math.max(8, rodBottomY - 8));
          ctx.strokeStyle = '#94a3b8';
          ctx.strokeRect(rx - 3.5, 8, 7, Math.max(8, rodBottomY - 8));
        }

        // Draw all nuclei & recursive daughter fragments via cached nucleon cluster sprites (no U-235 text label)
        for (const nuc of st.nuclei) {
          const nucDotR = nuc.generation === 0 ? 1.75 : nuc.generation === 1 ? 1.5 : 1.3;
          drawNucleonCluster(nuc.x, nuc.y, nuc.radius ?? 10.5, nuc.protons ?? 92, nuc.neutrons ?? 143, nucDotR);
        }

        // Neutrons
        for (const n of st.neutrons) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, 2.9, 0, Math.PI * 2);
          ctx.fillStyle = '#f8fafc';
          ctx.fill();
        }

        // Energy flashes (+200 / +85 / +35 MeV)
        for (const fl of st.flashes) {
          const alpha = Math.max(0, 1 - fl.age / 0.75);
          ctx.beginPath();
          ctx.arc(fl.x, fl.y, 10 + fl.age * 32, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(250, 204, 21, ${alpha.toFixed(2)})`;
          ctx.lineWidth = 1.8;
          ctx.stroke();
          ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(2)})`;
          ctx.font = 'bold 9px monospace';
          ctx.fillText(fl.label, fl.x - 20, fl.y - 10 - fl.age * 12);
        }

        // Live energy release HUD overlay top-left
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.lineWidth = 1.2;
        ctx.fillRect(16, 16, 210, 52);
        ctx.strokeRect(16, 16, 210, 52);

        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 11px monospace';
        ctx.fillText('PHẢN ỨNG PHÂN HẠCH DÂY CHUYỀN', 24, 32);
        ctx.fillStyle = '#38bdf8';
        ctx.font = '10px monospace';
        ctx.fillText(`Năng lượng tỏa ra: E = ${st.energyMeV.toLocaleString()} MeV`, 24, 48);
        ctx.fillStyle = '#cbd5e1';
        ctx.font = '9.5px monospace';
        ctx.fillText(`Số lần phân hạch: ${st.fissionCount} · Hạt nhân: ${st.nuclei.length}`, 24, 62);

        if (now - lastReadoutAt > 120) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `Phân hạch = ${st.fissionCount} lần · Hạt nhân Uranium = ${st.nuclei.length} · Nơtron = ${st.neutrons.length} · E = ${st.energyMeV.toLocaleString()} MeV · Thanh ĐK = ${Math.round(cur.params.controlRods * 100)}%`
          );
        }
      } else if (cur.simType === 'nuclear_fusion') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) {
          fusionRef.current = stepNuclearFusion(
            fusionRef.current,
            { plasmaTempMK: cur.params.plasmaTempMK, width: w, height: h },
            dt
          );
        }
        const st = fusionRef.current;

        // Tokamak magnetic confinement plasma glow
        const tempNorm = Math.min(1, cur.params.plasmaTempMK / 280);
        const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, w * 0.45);
        bgGrad.addColorStop(0, `rgba(168, 85, 247, ${(0.08 + tempNorm * 0.22).toFixed(2)})`);
        bgGrad.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(20, 18, w - 40, h - 36);

        ctx.strokeStyle = `rgba(192, 132, 252, ${(0.35 + tempNorm * 0.45).toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(20, 18, w - 40, h - 36);

        for (const ion of st.ions) {
          ctx.beginPath();
          ctx.arc(ion.x, ion.y, ion.kind === 'T' ? 6.5 : 5.5, 0, Math.PI * 2);
          ctx.fillStyle = ion.kind === 'D' ? '#38bdf8' : '#f472b6';
          ctx.fill();
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 8px monospace';
          ctx.fillText(ion.kind, ion.x - 3, ion.y + 3);
        }

        for (const fl of st.flashes) {
          const alpha = Math.max(0, 1 - fl.age / 0.85);
          ctx.beginPath();
          ctx.arc(fl.x, fl.y, 10 + fl.age * 42, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(52, 211, 153, ${alpha.toFixed(2)})`;
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.fillStyle = `rgba(167, 243, 208, ${alpha.toFixed(2)})`;
          ctx.font = 'bold 10px monospace';
          ctx.fillText('⁴He + n (+17.6 MeV)', fl.x - 42, fl.y - 12 - fl.age * 16);
        }

        if (now - lastReadoutAt > 120) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `T_plasma = ${Math.round(cur.params.plasmaTempMK)} MK · Phản ứng D+T = ${st.fusionCount} · E = ${st.energyMeV.toFixed(1)} MeV · Xác suất xuyên rào = ${(st.tunnelProb * 100).toFixed(1)}%`
          );
        }
      } else if (cur.simType === 'quantum_tunneling') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        const padX = 28;
        const chartW = w - padX * 2;
        const baseY = h * 0.72;
        const maxEv = 13;
        const evToY = (ev: number) => baseY - (ev / maxEv) * (h * 0.52);

        const T = computeQuantumTunnelingTransmission(
          cur.params.quantumEnergyEv,
          cur.params.barrierEv,
          cur.params.barrierWidthNm
        );
        const R = 1 - T;

        // Potential barrier V0
        const bHalf = Math.min(0.14, cur.params.barrierWidthNm * 0.1);
        const bx0 = padX + (0.52 - bHalf) * chartW;
        const bw = bHalf * 2 * chartW;
        const byTop = evToY(cur.params.barrierEv);
        ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
        ctx.fillRect(bx0, byTop, bw, baseY - byTop);
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.8)';
        ctx.lineWidth = 1.8;
        ctx.strokeRect(bx0, byTop, bw, baseY - byTop);

        // Energy line E
        const eY = evToY(cur.params.quantumEnergyEv);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.7)';
        ctx.beginPath();
        ctx.moveTo(padX, eY);
        ctx.lineTo(w - padX, eY);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = 'rgba(253, 224, 71, 0.9)';
        ctx.font = '10px monospace';
        ctx.fillText(`E = ${cur.params.quantumEnergyEv.toFixed(1)} eV`, padX + 4, eY - 5);
        ctx.fillStyle = 'rgba(253, 164, 175, 0.95)';
        ctx.fillText(`V₀ = ${cur.params.barrierEv.toFixed(1)} eV`, bx0 + 4, byTop - 6);

        // Evaluate & draw probability density |psi|^2 and Re(psi)
        const steps = 180;
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const res = evaluateQuantumWavepacket(
            u,
            simElapsedRef.current,
            cur.params.quantumEnergyEv,
            cur.params.barrierEv,
            cur.params.barrierWidthNm
          );
          const px = padX + u * chartW;
          const py = baseY - res.probDensity * (h * 0.42);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const u = i / steps;
          const res = evaluateQuantumWavepacket(
            u,
            simElapsedRef.current,
            cur.params.quantumEnergyEv,
            cur.params.barrierEv,
            cur.params.barrierWidthNm
          );
          const px = padX + u * chartW;
          const py = eY - res.psiReal * 24;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.85)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Animated quantum particles either tunneling through or reflecting off barrier
        if (!cur.paused) {
          const speedNorm = (0.18 + cur.params.quantumEnergyEv * 0.025) * dt;
          quantumParticlesRef.current = quantumParticlesRef.current.map((qp) => {
            let nx = qp.xNorm + (qp.reflected ? -speedNorm : speedNorm);
            let reflected = qp.reflected;
            if (!reflected && nx >= 0.52 - bHalf && !qp.tunnel) {
              reflected = true;
            }
            if (nx > 0.98 || nx < 0.02) {
              nx = 0.03;
              reflected = false;
              return { ...qp, xNorm: nx, reflected, tunnel: Math.random() < T };
            }
            return { ...qp, xNorm: nx, reflected };
          });
        }
        for (const qp of quantumParticlesRef.current) {
          const px = padX + qp.xNorm * chartW;
          const py = h * 0.85 + qp.yOff;
          ctx.beginPath();
          ctx.arc(px, py, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = qp.tunnel ? '#34d399' : qp.reflected ? '#f472b6' : '#38bdf8';
          ctx.fill();
        }

        if (now - lastReadoutAt > 120) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `Truyền qua T = ${(T * 100).toFixed(1)}% · Phản xạ R = ${(R * 100).toFixed(1)}% · E = ${cur.params.quantumEnergyEv.toFixed(1)} eV / V₀ = ${cur.params.barrierEv.toFixed(1)} eV`
          );
        }
      } else if (cur.simType === 'bohr_atom') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (cur.atomPreset === 'uranium') {
          // Accurate Uranium-235 (Z=92, N=143, 7 shells [2,8,18,32,21,9,2])
          const cx = w * 0.36;
          const cy = h * 0.51;
          const maxOrbitR = Math.min(w * 0.31, h * 0.44);
          const minOrbitR = Math.max(26, maxOrbitR * 0.24);
          const shells = URANIUM_235_CONFIG.shells;
          const shellColors = ['#38bdf8', '#22d3ee', '#34d399', '#a3e635', '#fbbf24', '#fb923c', '#f472b6'];

          // 7 electron shells K..Q with all 92 orbiting electrons
          shells.forEach((count, sIdx) => {
            const r = minOrbitR + ((maxOrbitR - minOrbitR) * sIdx) / (shells.length - 1);
            const col = shellColors[sIdx % shellColors.length];
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
            ctx.lineWidth = 1;
            ctx.stroke();

            const dir = sIdx % 2 === 0 ? 1 : -1;
            const angularSpd = dir * (1.8 / (1 + sIdx * 0.45));
            const basePhase = sIdx * 0.55 + simElapsedRef.current * angularSpd;

            for (let eIdx = 0; eIdx < count; eIdx++) {
              const th = basePhase + (eIdx * Math.PI * 2) / count;
              const ex = cx + r * Math.cos(th);
              const ey = cy + r * Math.sin(th);
              ctx.beginPath();
              ctx.arc(ex, ey, sIdx >= 4 ? 2.4 : 2.1, 0, Math.PI * 2);
              ctx.fillStyle = col;
              ctx.fill();
            }

            ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
            ctx.font = '9px monospace';
            ctx.fillText(URANIUM_235_CONFIG.shellLabels[sIdx], cx + r - 3, cy - 3);
          });

          // Packed 92 protons + 143 neutrons Uranium-235 nucleus
          drawNucleonCluster(cx, cy, Math.max(13, minOrbitR * 0.55), 92, 143, 2.05);

          // Right-side nuclear + 7-shell breakdown table
          const gx0 = w * 0.68;
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 12px monospace';
          ctx.fillText('²³⁵₉₂U · Uranium-235', gx0, 32);

          ctx.font = '10px monospace';
          ctx.fillStyle = '#fca5a5';
          ctx.fillText(`● ${URANIUM_235_CONFIG.protons} Proton (+)`, gx0, 52);
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(`● ${URANIUM_235_CONFIG.neutrons} Nơtron (n⁰)`, gx0, 68);
          ctx.fillStyle = '#38bdf8';
          ctx.fillText(`● ${URANIUM_235_CONFIG.electrons} Electron (7 lớp)`, gx0, 84);

          ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
          ctx.fillText('Cấu hình lớp e⁻:', gx0, 108);
          shells.forEach((count, sIdx) => {
            const col = shellColors[sIdx % shellColors.length];
            ctx.fillStyle = col;
            ctx.fillText(
              `Lớp ${URANIUM_235_CONFIG.shellLabels[sIdx]} (n=${sIdx + 1}): ${count} e⁻`,
              gx0 + 4,
              126 + sIdx * 16
            );
          });
          ctx.fillStyle = '#94a3b8';
          ctx.fillText('[Rn] 5f³ 6d¹ 7s²', gx0, 126 + shells.length * 16 + 8);

          if (now - lastReadoutAt > 120) {
            lastReadoutAt = now;
            onReadoutRef.current(
              `Uranium-235 (²³⁵₉₂U) · 92p⁺ + 143n⁰ (A=235) · 7 lớp: 2-8-18-32-21-9-2 (92e⁻) · Cuộn chuột để zoom, kéo để di chuyển`
            );
          }
        } else {
          const cx = w * 0.34;
          const cy = h * 0.52;
          const maxOrbitR = Math.min(w * 0.28, h * 0.42);
          const nActive = Math.max(1, Math.min(5, cur.bohrLevel));

          if (!cur.paused) {
            bohrPhotonAgeRef.current += dt;
          }

          // Orbit shells n = 1..5
          for (let n = 1; n <= 5; n++) {
            const r = maxOrbitR * (n / 5);
            const isCur = n === nActive;
            ctx.beginPath();
            ctx.arc(cx, cy, r, 0, Math.PI * 2);
            ctx.strokeStyle = isCur ? 'rgba(56, 189, 248, 0.85)' : 'rgba(148, 163, 184, 0.26)';
            ctx.lineWidth = isCur ? 1.8 : 1;
            ctx.stroke();

            // Standing de Broglie matter wave around active orbit (n wavelengths!)
            if (isCur) {
              ctx.beginPath();
              const segs = 120;
              for (let i = 0; i <= segs; i++) {
                const th = (i / segs) * Math.PI * 2;
                const dr = 5 * Math.sin(n * th - simElapsedRef.current * 5);
                const px = cx + (r + dr) * Math.cos(th);
                const py = cy + (r + dr) * Math.sin(th);
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.closePath();
              ctx.strokeStyle = 'rgba(167, 139, 250, 0.72)';
              ctx.lineWidth = 1.4;
              ctx.stroke();
            }
          }

          // Nucleus (+e)
          ctx.beginPath();
          ctx.arc(cx, cy, 8, 0, Math.PI * 2);
          ctx.fillStyle = '#ef4444';
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 9px monospace';
          ctx.fillText('+', cx - 3, cy + 3);

          // Orbiting electron
          const rCur = maxOrbitR * (nActive / 5);
          const angE = simElapsedRef.current * (3.6 / nActive);
          const ex = cx + rCur * Math.cos(angE);
          const ey = cy + rCur * Math.sin(angE);
          ctx.beginPath();
          ctx.arc(ex, ey, 5, 0, Math.PI * 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fill();

          // Transition photon animation
          const trans = computeBohrTransitionPhoton(cur.bohrPrevLevel, nActive);
          if (bohrPhotonAgeRef.current < 1.6 && cur.bohrPrevLevel !== nActive) {
            const pCol =
              trans.wavelengthNm >= 380 && trans.wavelengthNm <= 750
                ? wavelengthNmToRgb(trans.wavelengthNm)
                : '#c084fc';
            const prog = bohrPhotonAgeRef.current / 1.6;
            const px = cx + rCur * (1 + prog * 1.4);
            ctx.beginPath();
            for (let k = 0; k <= 24; k++) {
              const wx = px - 24 + k;
              const wy = cy - 20 + Math.sin(k * 0.65 - simElapsedRef.current * 14) * 5;
              if (k === 0) ctx.moveTo(wx, wy);
              else ctx.lineTo(wx, wy);
            }
            ctx.strokeStyle = pCol;
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          // Right side: Energy Level Diagram E_n = -13.6 / n^2 eV
          const gx0 = w * 0.65;
          const gw = w - gx0 - 24;
          const topY = 28;
          const botY = h - 28;
          const eToY = (ev: number) => topY + ((0 - ev) / 14.2) * (botY - topY);

          for (let n = 1; n <= 5; n++) {
            const ev = computeBohrLevelEnergyEv(n);
            const ly = eToY(ev);
            ctx.beginPath();
            ctx.moveTo(gx0, ly);
            ctx.lineTo(gx0 + gw, ly);
            ctx.strokeStyle = n === nActive ? '#38bdf8' : 'rgba(148, 163, 184, 0.45)';
            ctx.lineWidth = n === nActive ? 2.2 : 1.2;
            ctx.stroke();
            ctx.fillStyle = n === nActive ? '#bae6fd' : '#94a3b8';
            ctx.font = '10px monospace';
            ctx.fillText(`n=${n} (${ev.toFixed(2)}eV)`, gx0 + 4, ly - 3);
          }

          if (now - lastReadoutAt > 120) {
            lastReadoutAt = now;
            const eNow = computeBohrLevelEnergyEv(nActive);
            onReadoutRef.current(
              `Hydro Bohr · n = ${nActive} · E = ${eNow.toFixed(2)} eV${
                cur.bohrPrevLevel !== nActive
                  ? ` · Chuyển ${cur.bohrPrevLevel}→${nActive}: ${trans.emission ? 'Phát' : 'Hấp thụ'} λ = ${Math.round(trans.wavelengthNm)} nm (${trans.seriesName})`
                  : ''
              }`
            );
          }
        }
      } else if (cur.simType === 'time_dilation') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        const beta = cur.params.velocityBeta;
        const rel = computeRelativisticSlowdown(simElapsedRef.current, beta);
        const gamma = rel.gamma;

        const mirrorDistPx = h * 0.25;
        const halfM = mirrorDistPx * 0.5;
        const cPx = 110; // vertical photon speed at beta = 0
        const periodStat = (2 * mirrorDistPx) / cPx;

        // Top: Stationary Light Clock (Earth Frame)
        const statX = w * 0.16;
        const statY = h * 0.26;
        const phaseStat = (simElapsedRef.current % periodStat) / periodStat;
        const yStatPhoton =
          phaseStat < 0.5
            ? statY - halfM + (phaseStat * 2) * mirrorDistPx
            : statY + halfM - ((phaseStat - 0.5) * 2) * mirrorDistPx;

        ctx.fillStyle = '#64748b';
        ctx.fillRect(statX - 24, statY - halfM - 4, 48, 4);
        ctx.fillRect(statX - 24, statY + halfM, 48, 4);
        ctx.beginPath();
        ctx.arc(statX, yStatPhoton, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#fde047';
        ctx.fill();
        ctx.fillStyle = '#e2e8f0';
        ctx.font = '11px monospace';
        ctx.fillText(`Đứng yên (Trái Đất): t = ${simElapsedRef.current.toFixed(2)} s`, statX + 36, statY + 4);

        // Bottom: Moving Spacecraft Light Clock (contracted by 1/gamma, clock slowed by 1/gamma!)
        const shipY = h * 0.68;
        const trackSpan = Math.max(180, w - 120);
        const shipX = 60 + ((simElapsedRef.current * beta * 90) % trackSpan);
        const contractedW = Math.max(12, 48 * rel.contractedLengthRatio);

        const periodShip = periodStat * gamma;
        const phaseShip = (simElapsedRef.current % periodShip) / periodShip;
        const yShipPhoton =
          phaseShip < 0.5
            ? shipY - halfM + (phaseShip * 2) * mirrorDistPx
            : shipY + halfM - ((phaseShip - 0.5) * 2) * mirrorDistPx;

        // Diagonal photon path trail
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        const zigStep = (periodShip * 0.5) * beta * 90;
        ctx.moveTo(Math.max(40, shipX - zigStep), shipY - halfM);
        ctx.lineTo(shipX, yShipPhoton);
        ctx.stroke();

        // Contracted spacecraft mirrors
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(shipX - contractedW * 0.5, shipY - halfM - 4, contractedW, 4);
        ctx.fillRect(shipX - contractedW * 0.5, shipY + halfM, contractedW, 4);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
        ctx.strokeRect(shipX - contractedW * 0.5, shipY - halfM, contractedW, mirrorDistPx);

        ctx.beginPath();
        ctx.arc(shipX, yShipPhoton, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#fde047';
        ctx.fill();

        ctx.fillStyle = '#7dd3fc';
        ctx.fillText(
          `Tàu vũ trụ (v = ${beta.toFixed(2)}c): τ = ${rel.properTimeSec.toFixed(2)} s (chậm ${gamma.toFixed(2)}×)`,
          56,
          shipY + halfM + 24
        );

        if (now - lastReadoutAt > 120) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `v = ${beta.toFixed(2)}c · Lorentz γ = ${gamma.toFixed(2)} · Đồng hồ tàu chậm ${(100 / gamma).toFixed(0)}% · Co chiều dài L = ${(100 / gamma).toFixed(0)}% L₀`
          );
        }
      } else if (cur.simType === 'newton_laws') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) {
          newtonRef.current = stepNewtonLaws(
            newtonRef.current,
            {
              law: cur.newtonLaw,
              mass: cur.params.mass,
              mass2: cur.params.mass2,
              appliedForceN: cur.params.appliedForceN,
              frictionMu: cur.params.frictionMu,
              gravity: cur.params.gravity,
            },
            dt
          );
        }
        const st = newtonRef.current;
        const margin = 38;
        const trackY = h * 0.62;
        const worldSpan = 28;
        const xToPx = (wx: number) => margin + ((wx + 14) / worldSpan) * (w - margin * 2);

        // Track surface
        ctx.strokeStyle = cur.params.frictionMu < 0.01 ? '#38bdf8' : 'rgba(148, 163, 184, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(margin - 12, trackY);
        ctx.lineTo(w - margin + 12, trackY);
        ctx.stroke();

        // Ruler ticks along track
        ctx.font = '9px monospace';
        ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
        for (let xm = -12; xm <= 12; xm += 4) {
          const tx = xToPx(xm);
          ctx.beginPath();
          ctx.moveTo(tx, trackY);
          ctx.lineTo(tx, trackY + 5);
          ctx.stroke();
          ctx.fillText(`${xm}m`, tx - 7, trackY + 15);
        }

        if (cur.newtonLaw === 1 || cur.newtonLaw === 2) {
          const bx = xToPx(st.x);
          const boxW = Math.min(54, 24 + cur.params.mass * 3.2);
          const boxH = Math.min(40, 20 + cur.params.mass * 2.2);

          ctx.fillStyle = cur.newtonLaw === 1 ? '#38bdf8' : '#f59e0b';
          ctx.strokeStyle = '#f8fafc';
          ctx.lineWidth = 1.4;
          ctx.fillRect(bx - boxW * 0.5, trackY - boxH, boxW, boxH);
          ctx.strokeRect(bx - boxW * 0.5, trackY - boxH, boxW, boxH);

          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 10px monospace';
          ctx.fillText(`${cur.params.mass.toFixed(1)}kg`, bx - 15, trackY - boxH * 0.42);

          const cyObj = trackY - boxH * 0.5;
          if (cur.showForces) {
            drawVector(bx, cyObj, 0, 28, '#f87171', 'P');
            drawVector(bx, cyObj, 0, -28, '#34d399', 'N');
            if (cur.newtonLaw === 2 && Math.abs(cur.params.appliedForceN) > 0.2) {
              const fLen = Math.min(72, 16 + Math.abs(cur.params.appliedForceN) * 0.9) * Math.sign(cur.params.appliedForceN);
              drawVector(bx, cyObj - 8, fLen, 0, '#facc15', `F=${cur.params.appliedForceN.toFixed(0)}N`);
            }
            if (Math.abs(st.fFrictionN) > 0.2) {
              const msLen = Math.min(52, 12 + Math.abs(st.fFrictionN) * 0.8) * Math.sign(st.fFrictionN);
              drawVector(bx, trackY - 5, msLen, 0, '#c084fc', 'Fms');
            }
            if (Math.abs(st.vx) > 0.1) {
              const vLen = Math.min(64, 12 + Math.abs(st.vx) * 2.2) * Math.sign(st.vx);
              drawVector(bx, cyObj - boxH * 0.7 - 6, vLen, 0, '#38bdf8', `v=${st.vx.toFixed(1)}`);
            }
          }

          // Top-left law formula + live v(t) plot
          ctx.fillStyle = '#e2e8f0';
          ctx.font = 'bold 11px monospace';
          ctx.fillText(
            cur.newtonLaw === 1
              ? 'Định luật I (Quán tính): ΣF = 0 ⇒ v = const'
              : `Định luật II: a = F_net / m = ${st.fNetN.toFixed(1)} / ${cur.params.mass.toFixed(1)} = ${st.ax.toFixed(2)} m/s²`,
            24,
            28
          );

          // Live v(t) curve top-right
          const gx0 = w * 0.62;
          const gw = w - gx0 - 24;
          const gy0 = 20;
          const gh = Math.max(48, trackY - 70);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
          ctx.strokeRect(gx0, gy0, gw, gh);
          if (st.history.length > 1) {
            ctx.beginPath();
            st.history.forEach((pt, idx) => {
              const px = gx0 + (idx / Math.max(1, st.history.length - 1)) * gw;
              const py = gy0 + gh * 0.5 - Math.max(-1, Math.min(1, pt.v / 28)) * (gh * 0.42);
              if (idx === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            });
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }
          ctx.fillStyle = '#94a3b8';
          ctx.font = '9px monospace';
          ctx.fillText('Đồ thị v(t)', gx0 + 5, gy0 + 12);

          if (now - lastReadoutAt > 110) {
            lastReadoutAt = now;
            onReadoutRef.current(
              cur.newtonLaw === 1
                ? `Quán tính: v = ${st.vx.toFixed(2)} m/s · a = ${st.ax.toFixed(2)} m/s² · Fms = ${st.fFrictionN.toFixed(1)} N (${cur.params.frictionMu < 0.01 ? 'Không ma sát' : `μ=${cur.params.frictionMu.toFixed(2)}`})`
                : `F_đẩy = ${cur.params.appliedForceN.toFixed(1)} N · F_hợp = ${st.fNetN.toFixed(1)} N · m = ${cur.params.mass.toFixed(1)} kg · a = ${st.ax.toFixed(2)} m/s² · v = ${st.vx.toFixed(2)} m/s`
            );
          }
        } else {
          // Law 3: Two carts pushing against each other with F12 = -F21
          const x1Px = xToPx(st.x1);
          const x2Px = xToPx(st.x2);
          const w1 = Math.min(52, 24 + cur.params.mass * 3);
          const h1 = Math.min(38, 20 + cur.params.mass * 2);
          const w2 = Math.min(52, 24 + cur.params.mass2 * 3);
          const h2 = Math.min(38, 20 + cur.params.mass2 * 2);

          // Spring / thrust link while action force active
          ctx.strokeStyle = st.actionForceN > 0.1 ? '#facc15' : 'rgba(148,163,184,0.28)';
          ctx.lineWidth = st.actionForceN > 0.1 ? 2.2 : 1;
          ctx.beginPath();
          ctx.moveTo(x1Px + w1 * 0.5, trackY - h1 * 0.5);
          ctx.lineTo(x2Px - w2 * 0.5, trackY - h2 * 0.5);
          ctx.stroke();

          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(x1Px - w1 * 0.5, trackY - h1, w1, h1);
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 9px monospace';
          ctx.fillText(`m₁=${cur.params.mass.toFixed(1)}`, x1Px - 16, trackY - h1 * 0.42);

          ctx.fillStyle = '#fb923c';
          ctx.fillRect(x2Px - w2 * 0.5, trackY - h2, w2, h2);
          ctx.fillStyle = '#0f172a';
          ctx.fillText(`m₂=${cur.params.mass2.toFixed(1)}`, x2Px - 16, trackY - h2 * 0.42);

          if (cur.showForces) {
            if (st.actionForceN > 0.2) {
              const fLen = Math.min(64, 18 + st.actionForceN * 0.7);
              drawVector(x1Px, trackY - h1 - 10, -fLen, 0, '#f472b6', `F₂₁=${st.actionForceN.toFixed(0)}N`);
              drawVector(x2Px, trackY - h2 - 10, fLen, 0, '#facc15', `F₁₂=${st.actionForceN.toFixed(0)}N`);
            }
            if (Math.abs(st.v1) > 0.1) {
              drawVector(x1Px, trackY - h1 * 0.5, -Math.min(54, 10 + Math.abs(st.v1) * 2), 0, '#7dd3fc', `v₁=${st.v1.toFixed(1)}`);
            }
            if (Math.abs(st.v2) > 0.1) {
              drawVector(x2Px, trackY - h2 * 0.5, Math.min(54, 10 + Math.abs(st.v2) * 2), 0, '#fdba74', `v₂=${st.v2.toFixed(1)}`);
            }
          }

          ctx.fillStyle = '#e2e8f0';
          ctx.font = 'bold 11px monospace';
          ctx.fillText('Định luật III (Tác dụng – Phản lực): F₁₂ = −F₂₁ · m₁v₁ + m₂v₂ = 0', 24, 28);

          if (now - lastReadoutAt > 110) {
            lastReadoutAt = now;
            const pSum = cur.params.mass * st.v1 + cur.params.mass2 * st.v2;
            onReadoutRef.current(
              `|F₁₂| = |F₂₁| = ${st.actionForceN.toFixed(1)} N · a₁ = ${st.a1.toFixed(2)} m/s² · a₂ = ${st.a2.toFixed(2)} m/s² · Tổng động lượng p = ${pSum.toFixed(2)}`
            );
          }
        }
      } else if (cur.simType === 'particle_accelerator') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        if (!cur.paused) {
          accelRef.current = stepParticleAccelerator(
            accelRef.current,
            {
              mode: cur.acceleratorMode,
              magneticB: cur.params.magneticB,
              rfVoltageMV: cur.params.rfVoltageMV,
              width: w,
              height: h,
              autoCollide: true,
            },
            dt
          );
        }
        const st = accelRef.current;
        const cx = w * 0.42;
        const cy = h * 0.5;
        const ringR = Math.min(w * 0.34, h * 0.39);

        const drawDetectorTracksAndFlashes = () => {
          for (const tr of st.tracks) {
            if (tr.trail.length > 1) {
              ctx.beginPath();
              tr.trail.forEach((pt, idx) => {
                if (idx === 0) ctx.moveTo(pt.x, pt.y);
                else ctx.lineTo(pt.x, pt.y);
              });
              ctx.strokeStyle = tr.color;
              ctx.globalAlpha = Math.max(0.15, 1 - tr.age / 1.35);
              ctx.lineWidth = tr.charge === 0 ? 1.4 : 1.7;
              if (tr.charge === 0) ctx.setLineDash([3, 3]);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.globalAlpha = 1;
            }
          }
          for (const fl of st.flashes) {
            const alpha = Math.max(0, 1 - fl.age / 1.15);
            ctx.beginPath();
            ctx.arc(fl.x, fl.y, 8 + fl.age * 26, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(250, 204, 21, ${alpha.toFixed(2)})`;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.fillStyle = `rgba(254, 240, 138, ${alpha.toFixed(2)})`;
            ctx.font = 'bold 10px monospace';
            ctx.fillText(fl.label, Math.min(w * 0.52, fl.x + 14), Math.max(16, fl.y - 8));
          }
        };

        if (st.mode === 'cyclotron') {
          // Cyclotron Dees + alternating RF gap E-field + discrete spiral trajectory
          const gapHalf = 7;
          const rfPol = Math.cos(st.cyclotronAngle);
          const gapSign = rfPol >= 0 ? 1 : -1;

          // Left & Right Dees
          ctx.fillStyle = gapSign > 0 ? 'rgba(56, 189, 248, 0.14)' : 'rgba(56, 189, 248, 0.08)';
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx - gapHalf, cy, ringR, Math.PI * 0.5, Math.PI * 1.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = gapSign < 0 ? 'rgba(244, 114, 182, 0.14)' : 'rgba(244, 114, 182, 0.08)';
          ctx.strokeStyle = 'rgba(244, 114, 182, 0.78)';
          ctx.beginPath();
          ctx.arc(cx + gapHalf, cy, ringR, -Math.PI * 0.5, Math.PI * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Magnetic field B symbols (into page)
          ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
          ctx.font = '10px monospace';
          for (let gx = -2; gx <= 2; gx++) {
            for (let gy = -1; gy <= 1; gy++) {
              ctx.fillText('⊗', cx + gx * (ringR * 0.36) - 4, cy + gy * (ringR * 0.38) + 4);
            }
          }

          // Alternating E-field polarity across central RF gap
          const gapGlow = 0.14 + 0.16 * Math.abs(rfPol);
          ctx.fillStyle = gapSign > 0 ? `rgba(250, 204, 21, ${gapGlow.toFixed(2)})` : `rgba(56, 189, 248, ${gapGlow.toFixed(2)})`;
          ctx.fillRect(cx - gapHalf + 1, cy - ringR, gapHalf * 2 - 2, ringR * 2);
          ctx.fillStyle = 'rgba(226, 232, 240, 0.8)';
          ctx.font = 'bold 9px monospace';
          ctx.fillText(gapSign > 0 ? '+ → −' : '− ← +', cx - 15, cy - ringR - 6);

          // Tangential extraction deflector channel + ⁹Be/Au target foil on outer rim
          const extX = cx + ringR * 0.94;
          const extY = cy;
          ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(extX - 6, extY - 14);
          ctx.lineTo(extX + 18, extY - 22);
          ctx.stroke();
          ctx.fillStyle = '#34d399';
          ctx.fillRect(extX + 14, extY - 12, 6, 24);
          ctx.font = '9px monospace';
          ctx.fillText('⁹Be Target', extX + 23, extY + 3);

          // Real discrete-kick trajectory from cyclotronTrail (fallback if fresh state)
          if (st.cyclotronTrail.length > 1) {
            ctx.beginPath();
            st.cyclotronTrail.forEach((pt, idx) => {
              if (idx === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            });
            ctx.strokeStyle = 'rgba(250, 204, 21, 0.8)';
            ctx.lineWidth = 1.6;
            ctx.stroke();
          }

          const px = cx + Math.cos(st.cyclotronAngle) * st.cyclotronRadiusPx;
          const py = cy + Math.sin(st.cyclotronAngle) * st.cyclotronRadiusPx;
          ctx.beginPath();
          ctx.arc(px, py, 5.2, 0, Math.PI * 2);
          ctx.fillStyle = '#facc15';
          ctx.fill();

          drawDetectorTracksAndFlashes();
        } else if (st.mode === 'linac') {
          // Linear Drift-Tube Accelerator (LINAC): Ion source -> 6 Alvarez drift tubes -> ¹⁸⁴W target
          const linacX0 = 44;
          const linacLen = Math.max(180, w * 0.68 - 60);
          const tubeSpans: Array<[number, number]> = [
            [0.06, 0.14],
            [0.18, 0.27],
            [0.31, 0.41],
            [0.45, 0.56],
            [0.60, 0.72],
            [0.76, 0.88],
          ];
          const gaps = [0.16, 0.29, 0.43, 0.58, 0.74, 0.90];
          const rfCos = Math.cos(st.rfPhase);

          // Beam vacuum pipe centerline
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(linacX0, cy);
          ctx.lineTo(linacX0 + linacLen * 0.96, cy);
          ctx.stroke();

          // Ion source H⁺
          ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.fillRect(linacX0 - 16, cy - 16, 22, 32);
          ctx.strokeRect(linacX0 - 16, cy - 16, 22, 32);
          ctx.fillStyle = '#bae6fd';
          ctx.font = 'bold 9px monospace';
          ctx.fillText('H⁺', linacX0 - 11, cy + 3);

          // 6 Drift tubes with alternating RF polarity
          tubeSpans.forEach(([u0, u1], idx) => {
            const xA = linacX0 + u0 * linacLen;
            const tW = (u1 - u0) * linacLen;
            const pol = idx % 2 === 0 ? rfCos : -rfCos;
            ctx.fillStyle = pol >= 0 ? 'rgba(56, 189, 248, 0.18)' : 'rgba(244, 114, 182, 0.18)';
            ctx.strokeStyle = pol >= 0 ? 'rgba(56, 189, 248, 0.85)' : 'rgba(244, 114, 182, 0.85)';
            ctx.lineWidth = 1.6;
            ctx.fillRect(xA, cy - 15, tW, 30);
            ctx.strokeRect(xA, cy - 15, tW, 30);
            ctx.fillStyle = 'rgba(226, 232, 240, 0.75)';
            ctx.font = '8px monospace';
            ctx.fillText(pol >= 0 ? '+' : '−', xA + tW * 0.5 - 3, cy - 19);
          });

          // Pulsing RF electric gaps
          gaps.forEach((gPos, idx) => {
            const gx = linacX0 + gPos * linacLen;
            const pol = idx % 2 === 0 ? rfCos : -rfCos;
            ctx.fillStyle = `rgba(250, 204, 21, ${(0.14 + Math.abs(pol) * 0.36).toFixed(2)})`;
            ctx.fillRect(gx - 3, cy - 12, 6, 24);
          });

          // Tungsten ¹⁸⁴W target block
          const tgtX = linacX0 + 0.96 * linacLen;
          ctx.fillStyle = 'rgba(52, 211, 153, 0.35)';
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 2;
          ctx.fillRect(tgtX, cy - 24, 10, 48);
          ctx.strokeRect(tgtX, cy - 24, 10, 48);
          ctx.fillStyle = '#a7f3d0';
          ctx.font = '9px monospace';
          ctx.fillText('¹⁸⁴W Target', tgtX - 24, cy + 36);

          // Proton bunches traveling left -> right
          for (const b of st.linacBunches) {
            const bx = linacX0 + b.xNorm * linacLen;
            const tail = 10 + (b.energyGeV / 2) * 18;
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(Math.max(linacX0, bx - tail), cy);
            ctx.lineTo(bx, cy);
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(bx, cy, 4.6, 0, Math.PI * 2);
            ctx.fillStyle = '#38bdf8';
            ctx.fill();
          }

          drawDetectorTracksAndFlashes();
        } else {
          // LHC Synchrotron Collider Ring + SPS Booster + Multi-layer ATLAS (IP1) & CMS (IP5) Detectors
          const spsR = Math.max(18, ringR * 0.27);
          const spsX = cx - ringR - spsR - 14;
          const spsY = cy + ringR * 0.32;
          if (spsX - spsR > 10) {
            ctx.beginPath();
            ctx.arc(spsX, spsY, spsR, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
            ctx.lineWidth = 3;
            ctx.stroke();
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(spsX + spsR, spsY);
            ctx.lineTo(cx - ringR, cy);
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
            ctx.font = '8px monospace';
            ctx.fillText('SPS', spsX - 8, spsY + 3);
          }

          // Main 27 km vacuum ring
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.30)';
          ctx.lineWidth = 9;
          ctx.stroke();

          // 16 alternating NbTi superconducting dipoles + focusing quadrupoles
          for (let m = 0; m < 16; m++) {
            const a0 = (m / 16) * Math.PI * 2 + 0.05;
            const a1 = a0 + 0.25;
            ctx.beginPath();
            ctx.arc(cx, cy, ringR, a0, a1);
            ctx.strokeStyle = m % 2 === 0 ? 'rgba(56, 189, 248, 0.65)' : 'rgba(99, 102, 241, 0.62)';
            ctx.lineWidth = 4.5;
            ctx.stroke();
          }

          // 400 MHz RF cavity module (left side)
          const rfPulse = 0.55 + 0.45 * Math.abs(Math.cos(st.rfPhase));
          ctx.fillStyle = `rgba(250, 204, 21, ${rfPulse.toFixed(2)})`;
          ctx.fillRect(cx - ringR - 6, cy - 11, 12, 22);
          ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
          ctx.font = '8px monospace';
          ctx.fillText('RF', cx - ringR - 5, cy - 15);

          // Multi-layer ATLAS (IP1 top) & CMS (IP5 bottom) detector cross-sections (Tracker -> ECAL -> HCAL -> Muon)
          const drawDetectorStation = (dx: number, dy: number, label: string, active: boolean) => {
            const layers = [
              { w: 34, h: 24, col: active ? 'rgba(52, 211, 153, 0.85)' : 'rgba(52, 211, 153, 0.55)' },
              { w: 24, h: 16, col: 'rgba(56, 189, 248, 0.7)' },
              { w: 14, h: 9, col: 'rgba(250, 204, 21, 0.85)' },
            ];
            for (const ly of layers) {
              ctx.strokeStyle = ly.col;
              ctx.lineWidth = 1.4;
              ctx.strokeRect(dx - ly.w * 0.5, dy - ly.h * 0.5, ly.w, ly.h);
            }
            ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
            ctx.font = 'bold 9px monospace';
            ctx.fillText(label, dx + 21, dy + 3);
          };
          const hasIp1Flash = st.flashes.some((f) => f.y < cy);
          const hasIp5Flash = st.flashes.some((f) => f.y >= cy);
          drawDetectorStation(cx, cy - ringR, 'ATLAS', hasIp1Flash);
          drawDetectorStation(cx, cy + ringR, 'CMS', hasIp5Flash);

          // 4 counter-rotating Beam 1 (blue) & Beam 2 (amber) bunches with wake arcs
          for (let k = 0; k < 4; k++) {
            const offset = (k * Math.PI) / 2;
            const a1 = st.beam1Angle + offset;
            const a2 = st.beam2Angle - offset;
            const isLead = k === 0;

            ctx.beginPath();
            ctx.arc(cx, cy, ringR, a1 - 0.18, a1);
            ctx.strokeStyle = isLead ? 'rgba(56, 189, 248, 0.8)' : 'rgba(56, 189, 248, 0.35)';
            ctx.lineWidth = isLead ? 3 : 2;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(cx + Math.cos(a1) * ringR, cy + Math.sin(a1) * ringR, isLead ? 4.8 : 3.2, 0, Math.PI * 2);
            ctx.fillStyle = '#38bdf8';
            ctx.fill();

            ctx.beginPath();
            ctx.arc(cx, cy, ringR, a2, a2 + 0.18);
            ctx.strokeStyle = isLead ? 'rgba(245, 158, 11, 0.8)' : 'rgba(245, 158, 11, 0.35)';
            ctx.lineWidth = isLead ? 3 : 2;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(cx + Math.cos(a2) * ringR, cy + Math.sin(a2) * ringR, isLead ? 4.8 : 3.2, 0, Math.PI * 2);
            ctx.fillStyle = '#f59e0b';
            ctx.fill();
          }

          drawDetectorTracksAndFlashes();
        }

        // Right-side minimalist relativistic telemetry column
        const gx0 = w * 0.72;
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 11px monospace';
        ctx.fillText(
          st.mode === 'cyclotron'
            ? 'CYCLOTRON DEES'
            : st.mode === 'linac'
              ? 'LINAC DRIFT-TUBE'
              : 'LHC COLLIDER',
          gx0,
          30
        );
        ctx.font = '10px monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.fillText(
          st.mode === 'lhc'
            ? `E_chùm = ${(st.energyGeV / 1000).toFixed(2)} TeV`
            : `E = ${(st.energyGeV * 1000).toFixed(1)} MeV`,
          gx0,
          50
        );
        ctx.fillStyle = '#facc15';
        ctx.fillText(`Lorentz γ = ${st.gamma.toFixed(1)}`, gx0, 68);
        ctx.fillStyle = '#34d399';
        ctx.fillText(`β = v/c = ${st.beta.toFixed(5)}`, gx0, 86);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(
          st.mode === 'lhc'
            ? `B_NbTi = ${st.bNbtiTesla.toFixed(2)} T`
            : `B = ${Math.abs(cur.params.magneticB).toFixed(2)} T`,
          gx0,
          104
        );
        ctx.fillText(`RF = ${Math.round(cur.params.rfVoltageMV)} MV`, gx0, 122);
        ctx.fillText(
          st.mode === 'cyclotron'
            ? `f/f₀ = ${(1 / st.gamma).toFixed(3)}`
            : st.mode === 'lhc'
              ? `ΔE_sync = ${(st.syncLossMeVPerTurn * 1000).toFixed(1)} keV`
              : `Ống trôi = 6 khoang`,
          gx0,
          140
        );
        ctx.fillStyle = '#fde047';
        ctx.fillText(`Va chạm = ${st.collisionCount}`, gx0, 158);
        ctx.fillStyle = '#a7f3d0';
        ctx.fillText(st.lastEventLabel, gx0, 176);

        if (now - lastReadoutAt > 110) {
          lastReadoutAt = now;
          onReadoutRef.current(
            st.mode === 'cyclotron'
              ? `Cyclotron · E = ${(st.energyGeV * 1000).toFixed(1)} MeV · β = ${st.beta.toFixed(4)}c · B = ${Math.abs(cur.params.magneticB).toFixed(2)} T · ${st.lastEventLabel}`
              : st.mode === 'linac'
                ? `LINAC · E_max = ${(st.energyGeV * 1000).toFixed(0)} MeV · γ = ${st.gamma.toFixed(2)} · β = ${st.beta.toFixed(4)}c · Va chạm = ${st.collisionCount}`
                : `LHC · E_chùm = ${(st.energyGeV / 1000).toFixed(2)} TeV (√s = ${((st.energyGeV * 2) / 1000).toFixed(2)} TeV) · B_NbTi = ${st.bNbtiTesla.toFixed(2)} T · ${st.lastEventLabel}`
          );
        }
      } else if (cur.simType === 'theorem_lab') {
        if (cur.showGrid) drawFlatGrid(w, h, 36);
        const tAnim = simElapsedRef.current;
        const spec = getTheoremExperimentSpec(cur.activeTheoremId);
        const ev = evaluateTheoremExperiment(
          cur.activeTheoremId,
          cur.theoremParamA,
          cur.theoremParamB,
          tAnim
        );

        // Minimalist Scientific Header inside Canvas
        ctx.fillStyle = '#e2e8f0';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`#${spec.theorem.id} · ${spec.theorem.name}`, 18, 24);
        ctx.fillStyle = '#7dd3fc';
        ctx.font = '11px monospace';
        ctx.fillText(spec.theorem.formula, 18, 42);

        // Quantitative PASS/FAIL badge
        const badgeText = ev.passed ? 'PASS · ĐỊNH LÍ ĐÚNG' : 'FAIL · NGOÀI MIỀN';
        ctx.fillStyle = ev.passed ? 'rgba(16, 185, 129, 0.18)' : 'rgba(239, 68, 68, 0.2)';
        ctx.fillRect(w - 165, 12, 148, 22);
        ctx.strokeStyle = ev.passed ? '#10b981' : '#ef4444';
        ctx.lineWidth = 1;
        ctx.strokeRect(w - 165, 12, 148, 22);
        ctx.fillStyle = ev.passed ? '#6ee7b7' : '#fca5a5';
        ctx.font = 'bold 10px monospace';
        ctx.fillText(badgeText, w - 154, 27);

        // Plot Area (left 62% of canvas)
        const plotX = 24;
        const plotY = 58;
        const plotW = Math.max(180, w * 0.62 - 24);
        const plotH = Math.max(120, h - 106);

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
        ctx.lineWidth = 1;
        ctx.strokeRect(plotX, plotY, plotW, plotH);

        // Subtle baseline axis inside plot
        ctx.beginPath();
        ctx.moveTo(plotX, plotY + plotH * 0.5);
        ctx.lineTo(plotX + plotW, plotY + plotH * 0.5);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
        ctx.stroke();

        // Tunneling barrier & live particle beam
        if (ev.visualKind === 'tunneling_band') {
          const bx0 = plotX + plotW * 0.42;
          const bw = plotW * 0.16;
          ctx.fillStyle = 'rgba(244, 63, 94, 0.22)';
          ctx.fillRect(bx0, plotY + 6, bw, plotH - 12);
          ctx.strokeStyle = 'rgba(251, 113, 133, 0.65)';
          ctx.strokeRect(bx0, plotY + 6, bw, plotH - 12);

          const transRatio = Math.max(0.05, Math.min(0.95, ev.curveA[Math.min(ev.curveA.length - 1, Math.floor(ev.curveA.length * 0.72))] ?? 0.35));
          for (let p = 0; p < 10; p++) {
            const ph = (tAnim * 0.45 + p / 10) % 1;
            const transmit = ((p * 7) % 10) / 10 < transRatio;
            let pxPos: number;
            if (ph < 0.42) {
              pxPos = plotX + ph * plotW;
            } else if (transmit) {
              pxPos = plotX + ph * plotW;
            } else {
              pxPos = bx0 - (ph - 0.42) * plotW;
            }
            if (pxPos >= plotX + 4 && pxPos <= plotX + plotW - 4) {
              const pyPos = plotY + plotH * (0.34 + 0.32 * Math.sin(p * 1.9 + tAnim * 2));
              ctx.beginPath();
              ctx.arc(pxPos, pyPos, transmit ? 3.2 : 2.6, 0, Math.PI * 2);
              ctx.fillStyle = transmit ? '#34d399' : '#fb7185';
              ctx.fill();
            }
          }
        }

        // Secondary curve (envelope / bound / potential / classical reference)
        if (ev.curveB.length > 1) {
          ctx.beginPath();
          ev.curveB.forEach((v, idx) => {
            const px = plotX + (idx / (ev.curveB.length - 1)) * plotW;
            const py = plotY + plotH - Math.max(0.02, Math.min(0.98, v)) * (plotH - 12) - 6;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // Primary curve + soft shaded area beneath curveA
        if (ev.curveA.length > 1) {
          ctx.beginPath();
          ev.curveA.forEach((v, idx) => {
            const px = plotX + (idx / (ev.curveA.length - 1)) * plotW;
            const py = plotY + plotH - Math.max(0.02, Math.min(0.98, v)) * (plotH - 12) - 6;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.2;
          ctx.stroke();

          // Soft fill gradient under primary curve
          ctx.lineTo(plotX + plotW, plotY + plotH - 6);
          ctx.lineTo(plotX, plotY + plotH - 6);
          ctx.closePath();
          ctx.fillStyle = 'rgba(56, 189, 248, 0.11)';
          ctx.fill();

          // Animated tracer particles riding along curveA
          const tracerCount = ev.visualKind === 'mechanics_thermo' ? 14 : 6;
          for (let k = 0; k < tracerCount; k++) {
            const u = (tAnim * 0.22 + k / tracerCount) % 1;
            const idxF = u * (ev.curveA.length - 1);
            const i0 = Math.floor(idxF);
            const i1 = Math.min(ev.curveA.length - 1, i0 + 1);
            const frac = idxF - i0;
            const val = ev.curveA[i0] * (1 - frac) + ev.curveA[i1] * frac;
            const tx = plotX + u * plotW;
            const ty =
              ev.visualKind === 'mechanics_thermo'
                ? plotY + plotH * (0.2 + 0.6 * ((Math.sin(tAnim * 1.9 + k * 2.1) + 1) * 0.5))
                : plotY + plotH - Math.max(0.02, Math.min(0.98, val)) * (plotH - 12) - 6;
            ctx.beginPath();
            ctx.arc(tx, ty, 3.0, 0, Math.PI * 2);
            ctx.fillStyle = k % 2 === 0 ? '#7dd3fc' : '#facc15';
            ctx.fill();
          }
        }

        // Right-side Live Physical Stage (orbital / black hole / Bloch / KAM torus / nucleus / EM oscillator)
        const dialCx = w * 0.81;
        const dialCy = plotY + plotH * 0.46;
        const dialR = Math.min(w * 0.12, plotH * 0.36);

        ctx.beginPath();
        ctx.arc(dialCx, dialCy, dialR, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = 1.1;
        ctx.stroke();

        if (ev.visualKind === 'blackhole_thermo') {
          // Accretion particles & Hawking radiation pair escaping horizon
          for (let rRing = 1; rRing <= 3; rRing++) {
            const rOrb = dialR * (0.56 + rRing * 0.14);
            const aOrb = tAnim * (2.6 - rRing * 0.45) + rRing * 2.1;
            ctx.beginPath();
            ctx.ellipse(dialCx, dialCy, rOrb, rOrb * 0.42, 0.2, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(249, 115, 22, 0.45)';
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(
              dialCx + Math.cos(aOrb) * rOrb,
              dialCy + Math.sin(aOrb) * rOrb * 0.42,
              2.6,
              0,
              Math.PI * 2
            );
            ctx.fillStyle = '#fdba74';
            ctx.fill();
          }
          const hawkR = dialR * (0.48 + ((tAnim * 0.4) % 0.52));
          ctx.beginPath();
          ctx.arc(dialCx + Math.cos(ev.phaseAngleRad) * hawkR, dialCy + Math.sin(ev.phaseAngleRad) * hawkR, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fill();

          ctx.beginPath();
          ctx.arc(dialCx, dialCy, dialR * 0.42, 0, Math.PI * 2);
          ctx.fillStyle = '#020617';
          ctx.fill();
          ctx.strokeStyle = '#f97316';
          ctx.lineWidth = 2.0;
          ctx.stroke();
        } else if (ev.visualKind === 'kepler_gw') {
          // Elliptical Kepler orbit + expanding GW strain rings
          const gwPhase = (tAnim * 0.6) % 1;
          ctx.beginPath();
          ctx.arc(dialCx, dialCy, dialR * (0.25 + gwPhase * 0.75), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - gwPhase) * 0.5})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.beginPath();
          ctx.ellipse(dialCx, dialCy, dialR * 0.86, dialR * 0.58, 0.25, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(dialCx - dialR * 0.16, dialCy, 5.5, 0, Math.PI * 2);
          ctx.fillStyle = '#facc15';
          ctx.fill();

          const orbAng = tAnim * 1.8;
          const px = dialCx + Math.cos(orbAng) * dialR * 0.86;
          const py = dialCy + Math.sin(orbAng) * dialR * 0.58;
          ctx.beginPath();
          ctx.arc(px, py, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = '#38bdf8';
          ctx.fill();
        } else if (ev.visualKind === 'phase_space_chaos') {
          ctx.beginPath();
          for (let i = 0; i <= 48; i++) {
            const ang = (i / 48) * Math.PI * 2;
            const r = dialR * (0.65 + 0.2 * Math.cos(3 * ang + tAnim));
            const px = dialCx + Math.cos(ang) * r;
            const py = dialCy + Math.sin(ang) * r;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 1.8;
          ctx.stroke();
          for (let j = 0; j < 6; j++) {
            const ang = tAnim * 1.4 + (j * Math.PI) / 3;
            const r = dialR * (0.65 + 0.2 * Math.cos(3 * ang + tAnim));
            ctx.beginPath();
            ctx.arc(dialCx + Math.cos(ang) * r, dialCy + Math.sin(ang) * r, 2.5, 0, Math.PI * 2);
            ctx.fillStyle = '#6ee7b7';
            ctx.fill();
          }
        } else if (ev.visualKind === 'bell_chsh' || ev.visualKind === 'hilbert_nogo' || ev.visualKind === 'adiabatic_berry' || ev.visualKind === 'quantum_zeno') {
          // Bloch sphere equatorial projection + entangled twin photons pulsing outward
          ctx.beginPath();
          ctx.ellipse(dialCx, dialCy, dialR * 0.88, dialR * 0.34, 0, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
          const pulse = (tAnim * 0.7) % 1;
          const dist = dialR * 0.86 * pulse;
          ctx.beginPath();
          ctx.arc(dialCx - dist, dialCy, 3.0, 0, Math.PI * 2);
          ctx.arc(dialCx + dist, dialCy, 3.0, 0, Math.PI * 2);
          ctx.fillStyle = '#facc15';
          ctx.fill();
        } else if (ev.visualKind === 'nuclear_binding' || ev.visualKind === 'qcd_scattering' || ev.visualKind === 'symmetry_gauge') {
          // 3-quark / nucleon harmonic confinement triad
          const colors = ['#ef4444', '#22c55e', '#38bdf8'];
          const pts: Array<{ x: number; y: number }> = [];
          for (let q = 0; q < 3; q++) {
            const qa = tAnim * 2.1 + (q * Math.PI * 2) / 3;
            const qr = dialR * (0.42 + 0.08 * Math.sin(tAnim * 3 + q));
            pts.push({ x: dialCx + Math.cos(qa) * qr, y: dialCy + Math.sin(qa) * qr });
          }
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          ctx.lineTo(pts[1].x, pts[1].y);
          ctx.lineTo(pts[2].x, pts[2].y);
          ctx.closePath();
          ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          pts.forEach((pt, idx) => {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 4.2, 0, Math.PI * 2);
            ctx.fillStyle = colors[idx];
            ctx.fill();
          });
        }

        // Animated phase/state vector tip on dial
        const animAngle = ev.phaseAngleRad + Math.sin(tAnim * 1.4) * 0.14;
        const vx = dialCx + Math.cos(animAngle) * dialR * 0.88;
        const vy = dialCy + Math.sin(animAngle) * dialR * 0.88;
        ctx.beginPath();
        ctx.moveTo(dialCx, dialCy);
        ctx.lineTo(vx, vy);
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 2.0;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(vx, vy, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#7dd3fc';
        ctx.fill();

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '10px monospace';
        ctx.fillText(ev.assertionSummary, Math.max(plotX + plotW + 14, dialCx - dialR - 10), dialCy + dialR + 22);
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(ev.metricText, 18, h - 16);

        if (now - lastReadoutAt > 110) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `#${spec.theorem.id} [${ev.passed ? 'PASS' : 'FAIL'}] · ${ev.metricText}`
          );
        }
      } else {
        // Solar System / N-body Orbit + Optional Deformed Spacetime Grid + Zoom/Pan
        if (!cur.paused) {
          orbitRef.current = stepOrbitalBodies(orbitRef.current, dt, 1200, 10);
        }
        const z = Math.max(0.25, cur.params.zoom);
        const cx = w * 0.5 + orbitPanRef.current.x;
        const cy = h * 0.5 + orbitPanRef.current.y;

        if (cur.showGrid) {
          const gridN = 18;
          const scale = (Math.min(w, h) / 21) * z;
          const extra = orbitRef.current.slice(1, 7).map((b) => ({
            x: b.x / 18,
            z: b.y / 18,
            massRatio: Math.min(0.4, b.mass * 0.14),
          }));
          const verts = computeGravityGridMesh(gridN, 10, 0.75, 0.5, extra);
          const stride = gridN + 1;
          for (let iz = 0; iz <= gridN; iz++) {
            for (let ix = 0; ix < gridN; ix++) {
              const v0 = verts[iz * stride + ix];
              const v1 = verts[iz * stride + ix + 1];
              ctx.beginPath();
              ctx.moveTo(cx + v0.x * scale, cy + v0.z * scale - v0.yDepth * 9 * z);
              ctx.lineTo(cx + v1.x * scale, cy + v1.z * scale - v1.yDepth * 9 * z);
              ctx.strokeStyle = `rgba(148, 163, 184, ${(0.12 + v0.strain * 0.35).toFixed(2)})`;
              ctx.lineWidth = 0.9;
              ctx.stroke();
            }
          }
          for (let ix = 0; ix <= gridN; ix++) {
            for (let iz = 0; iz < gridN; iz++) {
              const v0 = verts[iz * stride + ix];
              const v1 = verts[(iz + 1) * stride + ix];
              ctx.beginPath();
              ctx.moveTo(cx + v0.x * scale, cy + v0.z * scale - v0.yDepth * 9 * z);
              ctx.lineTo(cx + v1.x * scale, cy + v1.z * scale - v1.yDepth * 9 * z);
              ctx.strokeStyle = `rgba(148, 163, 184, ${(0.12 + v0.strain * 0.35).toFixed(2)})`;
              ctx.lineWidth = 0.9;
              ctx.stroke();
            }
          }
        }

        for (const b of orbitRef.current) {
          if (b.trail.length > 1) {
            ctx.beginPath();
            b.trail.forEach((tp, idx) => {
              const sx = cx + tp.x * z;
              const sy = cy + tp.y * z;
              if (idx === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            });
            ctx.strokeStyle = b.color;
            ctx.globalAlpha = 0.5;
            ctx.lineWidth = 1.25;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          const sx = cx + b.x * z;
          const sy = cy + b.y * z;
          const sr = Math.max(2, b.radius * Math.min(2.2, Math.sqrt(z)));
          if (b.name === 'Trái Đất') {
            drawEarthSphere(ctx, sx, sy, Math.max(6, sr * 1.15), simElapsedRef.current * 2.5);
          } else {
            ctx.beginPath();
            ctx.arc(sx, sy, sr, 0, Math.PI * 2);
            ctx.fillStyle = b.color;
            ctx.fill();
          }

          if (b.ring) {
            ctx.beginPath();
            ctx.ellipse(sx, sy, sr * 1.9, sr * 0.55, -0.25, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(254, 240, 138, 0.72)';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
          if (b.name && cur.simType === 'solar_system') {
            ctx.font = '10px sans-serif';
            ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
            ctx.fillText(b.name, sx + sr + 4, sy + 3);
          }
        }

        if (now - lastReadoutAt > 120) {
          lastReadoutAt = now;
          onReadoutRef.current(
            `Thiên thể = ${orbitRef.current.length} · Zoom = ${z.toFixed(1)}× · Nhấn khung để thả thêm thiên thể (kéo giữ chuột phải để di chuyển)`
          );
        }
      }

      ctx.restore();
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button === 0 || e.button === 1 || e.button === 2) {
          e.currentTarget.setPointerCapture(e.pointerId);
          orbitDragRef.current = {
            active: true,
            x: e.clientX,
            y: e.clientY,
            px: orbitPanRef.current.x,
            py: orbitPanRef.current.y,
            moved: false,
          };
        }
      }}
      onPointerMove={(e) => {
        if (!orbitDragRef.current.active) return;
        const dx = e.clientX - orbitDragRef.current.x;
        const dy = e.clientY - orbitDragRef.current.y;
        if (Math.hypot(dx, dy) > 4) orbitDragRef.current.moved = true;
        if (orbitDragRef.current.moved) {
          orbitPanRef.current = {
            x: orbitDragRef.current.px + dx,
            y: orbitDragRef.current.py + dy,
          };
        }
      }}
      onPointerUp={() => {
        orbitDragRef.current.active = false;
        setTimeout(() => {
          orbitDragRef.current.moved = false;
        }, 40);
      }}
      onClick={handleCanvasClick}
      className="relative w-full h-full min-h-[280px] overflow-hidden cursor-grab active:cursor-grabbing select-none bg-[#070b14]"
    >
      <canvas ref={canvasRef} className="block w-full h-full pointer-events-none" />
    </div>
  );
};

// ============================================================================
// 4. Minimalist Outer Simulation Box Component
// ============================================================================

export const PhysicsSimulationBox: React.FC<PhysicsSimulationBoxProps> = ({
  config,
  theme = 'dark',
  language,
  isStreaming = false,
  attachedImages,
}) => {
  const isPixelTheme = useIsPixelTheme();
  const isLight = theme === 'light' && !isPixelTheme;
  const parsed = useMemo(() => parsePhysicsSimConfig(config), [config]);

  const [simType, setSimType] = useState<PhysicsSimType>(parsed.type);
  const [presetId, setPresetId] = useState<BlackHolePresetId>(parsed.preset);
  const [planetaryPreset, setPlanetaryPreset] = useState<PlanetaryPresetId>(parsed.planetaryPreset);
  const [pulleyMode, setPulleyMode] = useState<PulleyMode>(parsed.pulleyMode);
  const [magnetMode, setMagnetMode] = useState<MagnetMode>(parsed.magnetMode);
  const [magnetVisualMode, setMagnetVisualMode] = useState<MagnetVisualMode>('both');
  const [inductionMode, setInductionMode] = useState<InductionMode>(parsed.inductionMode);
  const [atomPreset, setAtomPreset] = useState<AtomPresetId>(parsed.atomPreset);
  const [newtonLaw, setNewtonLaw] = useState<NewtonLawMode>(parsed.newtonLaw);
  const [acceleratorMode, setAcceleratorMode] = useState<AcceleratorMode>(parsed.acceleratorMode);
  const [redstonePreset, setRedstonePreset] = useState<RedstonePresetId>(parsed.redstonePreset);
  const [customRedstoneBlueprint, setCustomRedstoneBlueprint] = useState(parsed.customRedstone);
  const [redstoneTickHz, setRedstoneTickHz] = useState<number>(10);
  const [showTheorems, setShowTheorems] = useState<boolean>(parsed.showTheorems);
  const [theoremDomain, setTheoremDomain] = useState<'Tất cả' | TheoremDomain>('Tất cả');
  const [theoremQuery, setTheoremQuery] = useState<string>('');
  const [activeTheoremId, setActiveTheoremId] = useState<number>(1);
  const initialTheoremSpec = useMemo(() => getTheoremExperimentSpec(1), []);
  const [theoremParamA, setTheoremParamA] = useState<number>(initialTheoremSpec.paramADefault);
  const [theoremParamB, setTheoremParamB] = useState<number>(initialTheoremSpec.paramBDefault);
  const [theoremBatchReport, setTheoremBatchReport] = useState<TheoremSelfTestSummary | null>(null);
  const [bohrLevel, setBohrLevel] = useState<number>(3);
  const [bohrPrevLevel, setBohrPrevLevel] = useState<number>(3);
  const [bohrTransitionToken, setBohrTransitionToken] = useState<number>(0);
  const [fissionFireToken, setFissionFireToken] = useState<number>(0);
  const [acceleratorCollideToken, setAcceleratorCollideToken] = useState<number>(0);
  const [viewMode, setViewMode] = useState<BlackHoleViewMode>(parsed.viewMode);
  const [gridBodyMode, setGridBodyMode] = useState<GridBodyMode>(parsed.gridBodyMode);
  const [gridStyle, setGridStyle] = useState<GridVisualStyle>(parsed.gridStyle);
  const [lightStretch, setLightStretch] = useState<boolean>(parsed.lightStretch);
  const [showGrid, setShowGrid] = useState<boolean>(parsed.showGrid);
  const [showForces, setShowForces] = useState<boolean>(true);
  const [showSourceImage, setShowSourceImage] = useState<boolean>(false);
  const [doublePendulum, setDoublePendulum] = useState<boolean>(parsed.doublePendulum);
  const [params, setParams] = useState<PhysicsSimParams>(parsed.params);
  const [paused, setPaused] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [resetToken, setResetToken] = useState(0);
  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [readout, setReadout] = useState('');

  useEffect(() => {
    setSimType(parsed.type);
    setPresetId(parsed.preset);
    setPlanetaryPreset(parsed.planetaryPreset);
    setPulleyMode(parsed.pulleyMode);
    setMagnetMode(parsed.magnetMode);
    setInductionMode(parsed.inductionMode);
    setAtomPreset(parsed.atomPreset);
    setNewtonLaw(parsed.newtonLaw);
    setAcceleratorMode(parsed.acceleratorMode);
    setRedstonePreset(parsed.redstonePreset);
    setCustomRedstoneBlueprint(parsed.customRedstone);
    setShowTheorems(parsed.showTheorems);
    setViewMode(parsed.viewMode);
    setGridBodyMode(parsed.gridBodyMode);
    setGridStyle(parsed.gridStyle);
    setLightStretch(parsed.lightStretch);
    setShowGrid(parsed.showGrid);
    setDoublePendulum(parsed.doublePendulum);
    setParams(parsed.params);
    setYaw(0);
    setPitch(0);
    setPan({ x: 0, y: 0 });
  }, [
    parsed.type,
    parsed.preset,
    parsed.planetaryPreset,
    parsed.pulleyMode,
    parsed.magnetMode,
    parsed.inductionMode,
    parsed.atomPreset,
    parsed.newtonLaw,
    parsed.acceleratorMode,
    parsed.redstonePreset,
    parsed.customRedstone,
    parsed.showTheorems,
    parsed.viewMode,
    parsed.gridBodyMode,
    parsed.gridStyle,
    parsed.lightStretch,
    parsed.title,
  ]);

  const resolvedSourceImgDataUrl = useMemo(() => {
    if (!attachedImages) return null;
    if (Array.isArray(attachedImages)) {
      if (attachedImages.length === 0) return null;
      if (parsed.sourceImage && parsed.sourceImage.startsWith('attach://')) {
        const id = parsed.sourceImage.slice('attach://'.length);
        const match = attachedImages.find((a) => a.id === id);
        if (match?.data) return `data:${match.mimeType || 'image/png'};base64,${match.data}`;
      }
      const firstImg = attachedImages.find((a) => a.type === 'image' && a.data);
      return firstImg ? `data:${firstImg.mimeType || 'image/png'};base64,${firstImg.data}` : null;
    }
    const entries = Object.entries(attachedImages);
    if (entries.length === 0) return null;
    if (parsed.sourceImage && parsed.sourceImage.startsWith('attach://')) {
      const id = parsed.sourceImage.slice('attach://'.length);
      if (attachedImages[id]) return attachedImages[id];
    }
    return entries[0][1] || null;
  }, [attachedImages, parsed.sourceImage]);

  useEffect(() => {
    if (!isFullscreen) return;
    const lockToken = acquireFullscreenLock();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      releaseFullscreenLock(lockToken);
    };
  }, [isFullscreen]);

  const activePreset = BLACK_HOLE_PRESETS[presetId];
  const rsKm = computeSchwarzschildRadiusKm(activePreset.massSolar);
  const iscoRs = computeIscoRadius(1.0, params.spin);

  const handleSelectPreset = (nextId: BlackHolePresetId) => {
    setPresetId(nextId);
    setParams((prev) => ({
      ...prev,
      spin: BLACK_HOLE_PRESETS[nextId].spin,
    }));
  };

  // Nút Reset cài đặt ở dưới thanh công cụ tăng giảm: đưa toàn bộ thông số về mặc định ban đầu
  const handleResetSettings = () => {
    setYaw(0);
    setPitch(0);
    setPan({ x: 0, y: 0 });
    setGridBodyMode(parsed.gridBodyMode);
    setGridStyle(parsed.gridStyle);
    setLightStretch(parsed.lightStretch);
    setAtomPreset(parsed.atomPreset);
    setNewtonLaw(parsed.newtonLaw);
    setAcceleratorMode(parsed.acceleratorMode);
    setRedstonePreset(parsed.redstonePreset);
    setCustomRedstoneBlueprint(parsed.customRedstone);
    setRedstoneTickHz(10);
    setParams({
      ...parsed.params,
      spin: simType === 'blackhole' ? BLACK_HOLE_PRESETS[presetId].spin : parsed.params.spin,
      zoom: 1.0,
      speed: 1.0,
    });
    setResetToken((n) => n + 1);
  };

  // Nút Reset cạnh nút Tắt/Mở trên đầu: làm lại mô phỏng từ đầu (t=0) nhưng giữ nguyên thông số đã chỉnh
  const handleRestartFromBeginning = () => {
    setYaw(0);
    setPitch(0);
    setPan({ x: 0, y: 0 });
    setPaused(false);
    setResetToken((n) => n + 1);
  };

  const handleRunTest = () => {
    handleRestartFromBeginning();
  };

  const handleResetGridNormal = useCallback(() => {
    setYaw(0);
    setPitch(0);
    setPan({ x: 0, y: 0 });
    setGridStyle('classic');
    setLightStretch(false);
    setParams((prev) => ({
      ...prev,
      zoom: 1.0,
      wellDepth: 1.0,
      gridExtent: 12.0,
      gridOffsetX: 0,
      gridOffsetY: 0,
      bodyScale: DEFAULT_PHYSICS_PARAMS.bodyScale,
      bodyElevation: 0.35,
    }));
  }, []);

  const handleResetCamera = useCallback(() => {
    setYaw(0);
    setPitch(0);
    setPan({ x: 0, y: 0 });
    setParams((prev) => ({
      ...prev,
      gridOffsetX: 0,
      gridOffsetY: 0,
    }));
  }, []);

  const handleZoomFactor = useCallback((factor: number) => {
    setParams((prev) => ({
      ...prev,
      zoom: Number(Math.min(8.0, Math.max(0.25, prev.zoom * factor)).toFixed(2)),
    }));
  }, []);

  const catalogItem = PHYSICS_CATALOG.find((item) => item.id === simType);
  const displayTitle =
    simType === 'blackhole'
      ? activePreset.name
      : simType === parsed.type
        ? parsed.title
        : catalogItem?.label || parsed.title;

  const groupedCatalog = useMemo(() => {
    const groups = new Map<string, typeof PHYSICS_CATALOG>();
    for (const item of PHYSICS_CATALOG) {
      const list = groups.get(item.level) || [];
      list.push(item);
      groups.set(item.level, list);
    }
    return Array.from(groups.entries());
  }, []);

  const filteredTheorems = useMemo(() => {
    const q = theoremQuery.trim().toLowerCase();
    return PHYSICS_THEOREMS_100.filter((th) => {
      if (theoremDomain !== 'Tất cả' && th.domain !== theoremDomain) return false;
      if (!q) return true;
      return (
        th.name.toLowerCase().includes(q) ||
        th.formula.toLowerCase().includes(q) ||
        th.summary.toLowerCase().includes(q) ||
        String(th.id) === q
      );
    });
  }, [theoremDomain, theoremQuery]);

  const launchTheoremExperiment = useCallback((rawId: number) => {
    const cleanId = ((Math.round(rawId) - 1 + 100) % 100) + 1;
    const spec = getTheoremExperimentSpec(cleanId);
    setActiveTheoremId(cleanId);
    setTheoremParamA(spec.paramADefault);
    setTheoremParamB(spec.paramBDefault);
    setSimType('theorem_lab');
    setShowTheorems(false);
    setPaused(false);
    setResetToken((n) => n + 1);
  }, []);

  const containerCls = isFullscreen
    ? `fixed inset-0 z-[12000] flex flex-col ${
        isPixelTheme
          ? 'bg-[#0f0f1b] text-[#f4f4f5]'
          : isLight
            ? 'bg-white text-slate-900'
            : 'bg-[#0b0e16] text-zinc-100'
      }`
    : `my-3 overflow-hidden border transition-colors ${
        isPixelTheme
          ? 'rounded-none border-2 border-[#4ade80]/70 bg-[#0f0f1b] text-[#f4f4f5]'
          : isLight
            ? 'rounded-xl border-slate-200 bg-white text-slate-900 shadow-sm'
            : 'rounded-xl border-white/10 bg-[#0b0e16] text-zinc-100'
      }`;

  const headerBorderCls = isPixelTheme
    ? 'border-b-2 border-[#4ade80]/40 bg-[#151526]'
    : isLight
      ? 'border-b border-slate-200 bg-slate-50/80'
      : 'border-b border-white/10 bg-white/[0.02]';

  const tabBtnCls = (active: boolean) =>
    isPixelTheme
      ? `px-2 py-1 text-[11px] font-medium border transition-colors ${
          active
            ? 'border-[#facc15] bg-[#facc15] text-[#0f0f1b] font-bold'
            : 'border-white/15 bg-[#1a1a2e] text-zinc-300 hover:border-[#4ade80]'
        }`
      : `px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
          active
            ? isLight
              ? 'bg-slate-900 text-white'
              : 'bg-white/15 text-white'
            : isLight
              ? 'text-slate-600 hover:bg-slate-200/70'
              : 'text-zinc-400 hover:bg-white/10 hover:text-zinc-200'
        }`;

  const iconBtnCls = isPixelTheme
    ? 'p-1.5 border border-[#4ade80]/60 bg-[#1a1a2e] text-[#4ade80] hover:border-[#facc15]'
    : isLight
      ? 'p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-600'
      : 'p-1.5 rounded-md border border-white/10 bg-black/25 hover:bg-white/10 text-zinc-300';

  const supportsZoom = simType !== 'redstone_3d' && simType !== 'circuit_eda';

  const boxContent = (
    <div
      className={containerCls}
      style={isPixelTheme ? { fontFamily: PIXEL_FONT_FAMILY } : undefined}
    >
      {/* Minimalist Top Bar */}
      <div className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 ${headerBorderCls}`}>
        <div className="flex items-center gap-2 min-w-0">
          {simType === 'blackhole' ? (
            <BlackHoleLogo preset={activePreset} />
          ) : (
            <Atom size={15} className={isLight ? 'text-slate-500 shrink-0' : 'text-zinc-400 shrink-0'} />
          )}
          <span className="text-xs sm:text-sm font-semibold truncate">{displayTitle}</span>
          {isStreaming && <span className="text-[10px] opacity-60 animate-pulse">...</span>}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Minimalist Subject / Curriculum Switcher */}
          <select
            aria-label="Chọn mô phỏng vật lý"
            value={simType}
            onChange={(e) => {
              const next = e.target.value as PhysicsSimType;
              setSimType(next);
              setResetToken((n) => n + 1);
            }}
            className={`px-2 py-1 text-[11px] border outline-none transition-colors max-w-[165px] sm:max-w-[205px] ${
              isPixelTheme
                ? 'rounded-none border-[#4ade80]/60 bg-[#1a1a2e] text-zinc-100'
                : isLight
                  ? 'rounded-md border-slate-200 bg-white text-slate-700'
                  : 'rounded-md border-white/10 bg-black/40 text-zinc-200'
            }`}
          >
            {groupedCatalog.map(([level, items]) => (
              <optgroup key={level} label={level} className={isLight ? 'bg-white text-slate-900' : 'bg-[#0b0e16] text-zinc-100'}>
                {items.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>

          {simType === 'blackhole' ? (
            <div
              className={`flex items-center gap-0.5 p-0.5 ${
                isPixelTheme
                  ? 'border border-white/15 bg-black/30'
                  : isLight
                    ? 'rounded-lg bg-slate-200/70'
                    : 'rounded-lg bg-black/40 border border-white/10'
              }`}
            >
              <button type="button" onClick={() => setViewMode('visual')} className={tabBtnCls(viewMode === 'visual')}>
                Visual
              </button>
              <button type="button" onClick={() => setViewMode('grid')} className={tabBtnCls(viewMode === 'grid')}>
                Grid
              </button>
              <button type="button" onClick={() => setViewMode('split')} className={tabBtnCls(viewMode === 'split')}>
                Split
              </button>
            </div>
          ) : simType === 'redstone_3d' || simType === 'circuit_eda' ? null : (
            <>
              <button
                type="button"
                onClick={() => setShowGrid((g) => !g)}
                className={tabBtnCls(showGrid)}
                title="Bật/tắt lưới tọa độ & trọng lực"
              >
                <span className="inline-flex items-center gap-1">
                  <Grid3x3 size={12} />
                  <span>Grid</span>
                </span>
              </button>
              {(simType === 'incline' ||
                simType === 'free_fall' ||
                simType === 'pulley' ||
                simType === 'projectile' ||
                simType === 'electromagnetic_induction' ||
                simType === 'newton_laws') && (
                <button
                  type="button"
                  onClick={() => setShowForces((f) => !f)}
                  className={tabBtnCls(showForces)}
                  title="Hiện/ẩn vector lực & vận tốc"
                >
                  Vector lực
                </button>
              )}
              {simType === 'free_fall' && (
                <button
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, twoSource: !p.twoSource }))}
                  className={tabBtnCls(params.twoSource)}
                >
                  So sánh cản KK
                </button>
              )}
              {simType === 'pendulum' && (
                <button
                  type="button"
                  onClick={() => setDoublePendulum((v) => !v)}
                  className={tabBtnCls(doublePendulum)}
                >
                  Con lắc đôi
                </button>
              )}
              {simType === 'wave' && (
                <button
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, twoSource: !p.twoSource }))}
                  className={tabBtnCls(params.twoSource)}
                >
                  Giao thoa 2 nguồn
                </button>
              )}
              {simType === 'nuclear_fission' && (
                <button
                  type="button"
                  onClick={() => {
                    setPaused(false);
                    setFissionFireToken((n) => n + 1);
                  }}
                  className={tabBtnCls(false)}
                >
                  + Bắn Nơtron
                </button>
              )}
              {simType === 'particle_accelerator' && (
                <button
                  type="button"
                  onClick={() => {
                    setPaused(false);
                    setAcceleratorCollideToken((n) => n + 1);
                  }}
                  className={tabBtnCls(false)}
                >
                  + Va chạm hạt
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={() => setShowTheorems((v) => !v)}
            className={tabBtnCls(showTheorems)}
            title="Tra cứu 100 định lí Lượng tử & Vật lý hiện đại"
          >
            <span className="inline-flex items-center gap-1">
              <BookOpen size={12} />
              <span>100 Định lí</span>
            </span>
          </button>
          {resolvedSourceImgDataUrl && (
            <button
              type="button"
              onClick={() => setShowSourceImage((v) => !v)}
              className={tabBtnCls(showSourceImage)}
              title="Xem ảnh bài toán gốc"
            >
              <span className="inline-flex items-center gap-1">
                <ImageIcon size={12} />
                <span>Ảnh đề</span>
              </span>
            </button>
          )}

          {supportsZoom && (
            <>
              <button
                type="button"
                onClick={() => handleZoomFactor(1 / 1.25)}
                className={iconBtnCls}
                title="Thu nhỏ"
              >
                <ZoomOut size={13} />
              </button>
              <button
                type="button"
                onClick={() => handleZoomFactor(1.25)}
                className={iconBtnCls}
                title="Phóng to"
              >
                <ZoomIn size={13} />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            className={tabBtnCls(!paused)}
            title={paused ? 'Chạy tiếp mô phỏng' : 'Dừng mô phỏng'}
          >
            <span className="inline-flex items-center gap-1">
              {paused ? <Play size={12} /> : <Pause size={12} />}
              <span>{paused ? 'Chạy' : 'Dừng'}</span>
            </span>
          </button>

          <button
            type="button"
            onClick={handleRunTest}
            className={tabBtnCls(false)}
            title="Chạy lại bài test mô phỏng từ đầu"
          >
            Chạy test
          </button>

          <button
            type="button"
            onClick={handleRestartFromBeginning}
            className={iconBtnCls}
            title="Làm lại từ đầu (giữ thông số)"
            aria-label="Làm lại từ đầu"
          >
            <RotateCcw size={13} />
          </button>

          <button
            type="button"
            onClick={() => setIsFullscreen((f) => !f)}
            className={`inline-flex items-center gap-1 px-2 py-1 border text-[11px] font-medium transition-colors ${
              isPixelTheme
                ? isFullscreen
                  ? 'border-[#facc15] bg-[#facc15] text-[#0f0f1b] font-bold'
                  : 'border-[#4ade80]/70 bg-[#1a1a2e] text-[#4ade80]'
                : isFullscreen
                  ? 'rounded-md border-blue-500 bg-blue-600 text-white'
                  : isLight
                    ? 'rounded-md border-slate-200 bg-white hover:bg-slate-100 text-slate-600'
                    : 'rounded-md border-white/10 bg-black/25 hover:bg-white/10 text-zinc-300'
            }`}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            {isFullscreen && <span>{getUiExtras(language).common.exitFullscreen}</span>}
          </button>
        </div>
      </div>

      {/* Black Hole Preset Strip */}
      {simType === 'blackhole' && (
        <div
          className={`flex items-center gap-1 overflow-x-auto px-3 py-1.5 border-b ${
            isLight ? 'border-slate-200 bg-slate-50/40' : 'border-white/10 bg-black/20'
          }`}
        >
          {BLACK_HOLE_PRESET_LIST.map((bh) => {
            const active = bh.id === presetId;
            return (
              <button
                key={bh.id}
                type="button"
                onClick={() => handleSelectPreset(bh.id)}
                className={`shrink-0 px-2.5 py-1 text-[11px] transition-colors ${
                  isPixelTheme ? 'rounded-none border' : 'rounded-md'
                } ${
                  active
                    ? isLight
                      ? 'bg-slate-900 text-white font-medium'
                      : 'bg-white/15 text-white font-medium border border-white/20'
                    : isLight
                      ? 'text-slate-600 hover:bg-slate-200/70'
                      : 'text-zinc-400 hover:bg-white/10 hover:text-zinc-200 border border-transparent'
                }`}
              >
                {bh.shortName}
              </button>
            );
          })}
        </div>
      )}

      {/* Planetary Preset Strip */}
      {simType === 'solar_system' && (
        <div
          className={`flex items-center gap-1 overflow-x-auto px-3 py-1.5 border-b ${
            isLight ? 'border-slate-200 bg-slate-50/40' : 'border-white/10 bg-black/20'
          }`}
        >
          {(
            [
              { id: 'solar', label: 'Hệ Mặt Trời' },
              { id: 'earth_moon', label: 'Trái Đất – Mặt Trăng' },
              { id: 'binary', label: 'Hệ Sao Đôi' },
            ] as const
          ).map((sys) => (
            <button
              key={sys.id}
              type="button"
              onClick={() => {
                setPlanetaryPreset(sys.id);
                setResetToken((n) => n + 1);
              }}
              className={tabBtnCls(planetaryPreset === sys.id)}
            >
              {sys.label}
            </button>
          ))}
        </div>
      )}

      {/* Pulley Mode Strip */}
      {simType === 'pulley' && (
        <div
          className={`flex items-center gap-1 overflow-x-auto px-3 py-1.5 border-b ${
            isLight ? 'border-slate-200 bg-slate-50/40' : 'border-white/10 bg-black/20'
          }`}
        >
          {(
            [
              { id: 'incline', label: 'Mặt phẳng nghiêng' },
              { id: 'table', label: 'Mặt ngang' },
              { id: 'atwood', label: 'Máy Atwood' },
            ] as const
          ).map((pm) => (
            <button
              key={pm.id}
              type="button"
              onClick={() => {
                setPulleyMode(pm.id);
                setResetToken((n) => n + 1);
              }}
              className={tabBtnCls(pulleyMode === pm.id)}
            >
              {pm.label}
            </button>
          ))}
        </div>
      )}

      {/* Magnetic Field Mode Strip */}
      {simType === 'magnetic_field' && (
        <div
          className={`flex flex-wrap items-center justify-between gap-1.5 px-3 py-1.5 border-b ${
            isLight ? 'border-slate-200 bg-slate-50/40' : 'border-white/10 bg-black/20'
          }`}
        >
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                { id: 'bar', label: 'Nam châm thẳng' },
                { id: 'horseshoe', label: 'Chữ U' },
                { id: 'attract', label: '2 Cực hút (N↔S)' },
                { id: 'repel', label: '2 Cực đẩy (N↔N)' },
                { id: 'ring', label: 'Nam châm tròn' },
                { id: 'solenoid', label: 'Ống dây' },
                { id: 'earth', label: 'Trái Đất' },
              ] as const
            ).map((mm) => (
              <button
                key={mm.id}
                type="button"
                onClick={() => {
                  setMagnetMode(mm.id);
                  setResetToken((n) => n + 1);
                }}
                className={tabBtnCls(magnetMode === mm.id)}
              >
                {mm.label}
              </button>
            ))}
          </div>
          {magnetMode !== 'earth' && (
            <div className="flex items-center gap-1 shrink-0">
              {(
                [
                  { id: 'both', label: 'Mạt sắt + Đường sức' },
                  { id: 'filings', label: 'Chỉ Mạt sắt' },
                  { id: 'lines', label: 'Chỉ Đường sức' },
                ] as const
              ).map((vm) => (
                <button
                  key={vm.id}
                  type="button"
                  onClick={() => setMagnetVisualMode(vm.id)}
                  className={tabBtnCls(magnetVisualMode === vm.id)}
                >
                  {vm.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Electromagnetic Induction Mode Strip */}
      {simType === 'electromagnetic_induction' && (
        <div
          className={`flex items-center gap-1 overflow-x-auto px-3 py-1.5 border-b ${
            isLight ? 'border-slate-200 bg-slate-50/40' : 'border-white/10 bg-black/20'
          }`}
        >
          {(
            [
              { id: 'brake', label: 'Phanh từ (Làm chậm vật rơi)' },
              { id: 'faraday', label: 'Cảm ứng Faraday & Đèn' },
            ] as const
          ).map((im) => (
            <button
              key={im.id}
              type="button"
              onClick={() => {
                setInductionMode(im.id);
                setResetToken((n) => n + 1);
              }}
              className={tabBtnCls(inductionMode === im.id)}
            >
              {im.label}
            </button>
          ))}
        </div>
      )}

      {/* Newton's 3 Laws Mode Strip */}
      {simType === 'newton_laws' && (
        <div
          className={`flex items-center gap-1 overflow-x-auto px-3 py-1.5 border-b ${
            isLight ? 'border-slate-200 bg-slate-50/40' : 'border-white/10 bg-black/20'
          }`}
        >
          {(
            [
              { id: 1, label: 'Định luật I (Quán tính)' },
              { id: 2, label: 'Định luật II (F = m·a)' },
              { id: 3, label: 'Định luật III (F₁₂ = −F₂₁)' },
            ] as const
          ).map((nl) => (
            <button
              key={nl.id}
              type="button"
              onClick={() => {
                setNewtonLaw(nl.id);
                setResetToken((n) => n + 1);
              }}
              className={tabBtnCls(newtonLaw === nl.id)}
            >
              {nl.label}
            </button>
          ))}
        </div>
      )}

      {/* Bohr Atom / Uranium-235 Mode & Level Strip */}
      {simType === 'bohr_atom' && (
        <div
          className={`flex items-center gap-1 overflow-x-auto px-3 py-1.5 border-b ${
            isLight ? 'border-slate-200 bg-slate-50/40' : 'border-white/10 bg-black/20'
          }`}
        >
          <button
            type="button"
            onClick={() => setAtomPreset('uranium')}
            className={tabBtnCls(atomPreset === 'uranium')}
          >
            Uranium U-235 (Z=92)
          </button>
          <button
            type="button"
            onClick={() => setAtomPreset('hydrogen')}
            className={tabBtnCls(atomPreset === 'hydrogen')}
          >
            Hydro Bohr (n=1..5)
          </button>
          {atomPreset === 'hydrogen' &&
            [1, 2, 3, 4, 5].map((nLvl) => (
              <button
                key={nLvl}
                type="button"
                onClick={() => {
                  if (nLvl !== bohrLevel) {
                    setBohrPrevLevel(bohrLevel);
                    setBohrLevel(nLvl);
                    setBohrTransitionToken((t) => t + 1);
                  }
                }}
                className={tabBtnCls(bohrLevel === nLvl)}
              >
                n = {nLvl}
              </button>
            ))}
        </div>
      )}

      {/* Particle Accelerator Mode Strip */}
      {simType === 'particle_accelerator' && (
        <div
          className={`flex items-center gap-1 overflow-x-auto px-3 py-1.5 border-b ${
            isLight ? 'border-slate-200 bg-slate-50/40' : 'border-white/10 bg-black/20'
          }`}
        >
          {(
            [
              { id: 'lhc', label: 'LHC Collider (13.6 TeV)' },
              { id: 'cyclotron', label: 'Cyclotron Dees (Xoắn ốc)' },
              { id: 'linac', label: 'LINAC (Gia tốc thẳng)' },
            ] as const
          ).map((am) => (
            <button
              key={am.id}
              type="button"
              onClick={() => {
                setAcceleratorMode(am.id);
                setResetToken((n) => n + 1);
              }}
              className={tabBtnCls(acceleratorMode === am.id)}
            >
              {am.label}
            </button>
          ))}
        </div>
      )}

      {/* Theorem Lab Header Strip */}
      {simType === 'theorem_lab' && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b text-[11px] ${
            isLight ? 'border-slate-200 bg-slate-50/40' : 'border-white/10 bg-black/20'
          }`}
        >
          {(() => {
            const spec = getTheoremExperimentSpec(activeTheoremId);
            const ev = evaluateTheoremExperiment(activeTheoremId, theoremParamA, theoremParamB, 0.8);
            return (
              <>
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setShowTheorems(true)}
                    className={tabBtnCls(false)}
                  >
                    100 Định lí
                  </button>
                  <button
                    type="button"
                    onClick={() => launchTheoremExperiment(activeTheoremId - 1)}
                    className={tabBtnCls(false)}
                    title="Định lí trước"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    onClick={() => launchTheoremExperiment(activeTheoremId + 1)}
                    className={tabBtnCls(false)}
                    title="Định lí tiếp theo"
                  >
                    ›
                  </button>
                  <span className="font-semibold truncate">
                    #{spec.theorem.id} · {spec.theorem.name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
                      ev.passed
                        ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                        : 'border-rose-500/40 bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {ev.passed ? 'TEST PASS' : 'TEST FAIL'}
                  </span>
                  {spec.theorem.simType && (
                    <button
                      type="button"
                      onClick={() => {
                        setSimType(spec.theorem.simType!);
                        if (spec.theorem.simType === 'bohr_atom') setAtomPreset('hydrogen');
                        if (spec.theorem.simType === 'newton_laws') {
                          setNewtonLaw(spec.theorem.id === 89 ? 1 : spec.theorem.id === 91 ? 3 : 2);
                        }
                        setPaused(false);
                        setResetToken((n) => n + 1);
                      }}
                      className={tabBtnCls(false)}
                    >
                      Mô hình 3D/2D
                    </button>
                  )}
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* Redstone 3D Preset Strip */}
      {simType === 'redstone_3d' && (
        <div
          className={`flex items-center gap-1 overflow-x-auto px-3 py-1.5 border-b ${
            isLight ? 'border-slate-200 bg-slate-50/40' : 'border-white/10 bg-black/20'
          }`}
        >
          {REDSTONE_PRESET_LIST.map((rp) => (
            <button
              key={rp.id}
              type="button"
              onClick={() => {
                setCustomRedstoneBlueprint(undefined);
                setRedstonePreset(rp.id);
                setPaused(false);
                setResetToken((n) => n + 1);
              }}
              className={tabBtnCls(!customRedstoneBlueprint && redstonePreset === rp.id)}
            >
              {rp.label}
            </button>
          ))}
        </div>
      )}

      {/* Simulation Viewport */}
      <div
        className={`relative w-full ${
          isFullscreen
            ? 'flex-1 min-h-[360px]'
            : simType === 'circuit_eda'
              ? 'h-[430px] sm:h-[480px]'
              : 'h-[320px] sm:h-[380px]'
        }`}
      >
        {simType === 'blackhole' ? (
          viewMode === 'split' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 w-full h-full divide-y md:divide-y-0 md:divide-x divide-white/10">
              <BlackHoleWebGLCanvas
                preset={activePreset}
                spin={params.spin}
                zoom={params.zoom}
                speed={params.speed}
                paused={paused}
                yaw={yaw}
                pitch={pitch}
                onOrbitChange={(y, p) => {
                  setYaw(y);
                  setPitch(p);
                }}
                onZoomDelta={handleZoomFactor}
              />
              <BlackHoleGravityGridCanvas
                preset={activePreset}
                spin={params.spin}
                zoom={params.zoom}
                speed={params.speed}
                paused={paused}
                yaw={yaw}
                pitch={pitch}
                pan={pan}
                gridBodyMode={gridBodyMode}
                gridStyle={gridStyle}
                lightStretch={lightStretch}
                wellDepth={params.wellDepth}
                gridExtent={params.gridExtent}
                gridOffsetX={params.gridOffsetX}
                gridOffsetY={params.gridOffsetY}
                bodyScale={params.bodyScale}
                bodyElevation={params.bodyElevation}
                onGridBodyModeChange={(m) => {
                  setGridBodyMode(m);
                  if (m === 'earth') {
                    setGridStyle('classic');
                    setParams((prev) => ({ ...prev, wellDepth: 0.95, bodyElevation: -0.35 }));
                  } else if (m === 'none') {
                    setGridStyle('cyan');
                    setLightStretch(true);
                    setParams((prev) => ({ ...prev, wellDepth: 1.85 }));
                  } else {
                    setParams((prev) => ({ ...prev, wellDepth: 1.65, bodyElevation: 0.75 }));
                  }
                }}
                onGridStyleChange={setGridStyle}
                onLightStretchToggle={() => setLightStretch((v) => !v)}
                onGridParamChange={(patch) => setParams((prev) => ({ ...prev, ...patch }))}
                onResetGridNormal={handleResetGridNormal}
                onOrbitChange={(y, p) => {
                  setYaw(y);
                  setPitch(p);
                }}
                onPanChange={setPan}
                onZoomDelta={handleZoomFactor}
                onResetCamera={handleResetCamera}
              />
            </div>
          ) : viewMode === 'grid' ? (
            <BlackHoleGravityGridCanvas
              preset={activePreset}
              spin={params.spin}
              zoom={params.zoom}
              speed={params.speed}
              paused={paused}
              yaw={yaw}
              pitch={pitch}
              pan={pan}
              gridBodyMode={gridBodyMode}
              gridStyle={gridStyle}
              lightStretch={lightStretch}
              wellDepth={params.wellDepth}
              gridExtent={params.gridExtent}
              gridOffsetX={params.gridOffsetX}
              gridOffsetY={params.gridOffsetY}
              bodyScale={params.bodyScale}
              bodyElevation={params.bodyElevation}
              onGridBodyModeChange={(m) => {
                setGridBodyMode(m);
                if (m === 'earth') {
                  setGridStyle('classic');
                  setParams((prev) => ({ ...prev, wellDepth: 0.95, bodyElevation: -0.35 }));
                } else if (m === 'none') {
                  setGridStyle('cyan');
                  setLightStretch(true);
                  setParams((prev) => ({ ...prev, wellDepth: 1.85 }));
                } else {
                  setParams((prev) => ({ ...prev, wellDepth: 1.65, bodyElevation: 0.75 }));
                }
              }}
              onGridStyleChange={setGridStyle}
              onLightStretchToggle={() => setLightStretch((v) => !v)}
              onGridParamChange={(patch) => setParams((prev) => ({ ...prev, ...patch }))}
              onResetGridNormal={handleResetGridNormal}
              onOrbitChange={(y, p) => {
                setYaw(y);
                setPitch(p);
              }}
              onPanChange={setPan}
              onZoomDelta={handleZoomFactor}
              onResetCamera={handleResetCamera}
            />
          ) : (
            <BlackHoleWebGLCanvas
              preset={activePreset}
              spin={params.spin}
              zoom={params.zoom}
              speed={params.speed}
              paused={paused}
              yaw={yaw}
              pitch={pitch}
              onOrbitChange={(y, p) => {
                setYaw(y);
                setPitch(p);
              }}
              onZoomDelta={handleZoomFactor}
            />
          )
        ) : simType === 'redstone_3d' ? (
          <React.Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center text-xs opacity-70">
                Đang tải thế giới Redstone 3D...
              </div>
            }
          >
            <LazyMinecraftRedstone3D
              preset={redstonePreset}
              customBlueprint={customRedstoneBlueprint}
              paused={paused}
              resetToken={resetToken}
              tickRateHz={redstoneTickHz}
              isLight={isLight}
              onReadout={setReadout}
              onRequestRun={() => setPaused(false)}
            />
          </React.Suspense>
        ) : simType === 'circuit_eda' ? (
          <React.Suspense
            fallback={
              <div className="w-full h-full flex items-center justify-center text-xs opacity-70">
                Đang tải Bảng thiết kế mạch & Trình biên dịch...
              </div>
            }
          >
            <LazyCircuitEdaStudio
              initialConfig={parsed.circuitConfig}
              paused={paused}
              resetToken={resetToken}
              isLight={isLight}
              sourceImageDataUrl={resolvedSourceImgDataUrl}
              onReadout={setReadout}
              onRequestRun={() => setPaused(false)}
            />
          </React.Suspense>
        ) : (
          <ClassicalPhysicsCanvas
            simType={simType}
            planetaryPreset={planetaryPreset}
            pulleyMode={pulleyMode}
            magnetMode={magnetMode}
            magnetVisualMode={magnetVisualMode}
            inductionMode={inductionMode}
            atomPreset={atomPreset}
            newtonLaw={newtonLaw}
            acceleratorMode={acceleratorMode}
            bohrLevel={bohrLevel}
            bohrPrevLevel={bohrPrevLevel}
            bohrTransitionToken={bohrTransitionToken}
            fissionFireToken={fissionFireToken}
            acceleratorCollideToken={acceleratorCollideToken}
            activeTheoremId={activeTheoremId}
            theoremParamA={theoremParamA}
            theoremParamB={theoremParamB}
            params={params}
            showGrid={showGrid}
            showForces={showForces}
            doublePendulum={doublePendulum}
            paused={paused}
            resetToken={resetToken}
            onZoomDelta={handleZoomFactor}
            onReadout={setReadout}
          />
        )}

        {showTheorems && (
          <div
            className={`absolute inset-0 z-30 flex flex-col ${
              isLight ? 'bg-white/95 text-slate-900' : 'bg-[#070b14]/95 text-zinc-100'
            }`}
          >
            <div
              className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b ${
                isLight ? 'border-slate-200' : 'border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center gap-1">
                {(['Tất cả', 'Lượng tử', 'Hạt & Hạt nhân', 'Tương đối & Hố đen', 'Điện từ & Quang', 'Cơ & Nhiệt'] as const).map(
                  (dom) => (
                    <button
                      key={dom}
                      type="button"
                      onClick={() => setTheoremDomain(dom)}
                      className={tabBtnCls(theoremDomain === dom)}
                    >
                      {dom === 'Tất cả' ? `Tất cả (${PHYSICS_THEOREMS_100.length})` : dom}
                    </button>
                  )
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTheoremBatchReport(runAll100TheoremSelfTests())}
                  className={tabBtnCls(Boolean(theoremBatchReport))}
                >
                  {theoremBatchReport
                    ? `Test 100: ${theoremBatchReport.passed}/${theoremBatchReport.total} PASS`
                    : 'Test tất cả 100'}
                </button>
                <input
                  type="text"
                  value={theoremQuery}
                  onChange={(e) => setTheoremQuery(e.target.value)}
                  placeholder="Tìm định lí, công thức..."
                  className={`px-2 py-1 text-[11px] border outline-none w-36 sm:w-44 ${
                    isLight
                      ? 'rounded border-slate-300 bg-white text-slate-800'
                      : 'rounded border-white/15 bg-black/50 text-zinc-200'
                  }`}
                />
                <button type="button" onClick={() => setShowTheorems(false)} className={tabBtnCls(false)}>
                  Đóng
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5">
              {filteredTheorems.map((th) => {
                const batchEntry = theoremBatchReport?.results.find((r) => r.id === th.id);
                const isSelected = activeTheoremId === th.id && simType === 'theorem_lab';
                return (
                  <div
                    key={th.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => launchTheoremExperiment(th.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        launchTheoremExperiment(th.id);
                      }
                    }}
                    className={`flex items-start justify-between gap-2 px-2.5 py-1.5 border text-[11px] cursor-pointer transition-colors ${
                      isLight
                        ? `rounded ${isSelected ? 'border-sky-500 bg-sky-50' : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100'}`
                        : `rounded ${isSelected ? 'border-sky-400/60 bg-sky-500/10' : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'}`
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-mono opacity-60">#{th.id}</span>
                        <span className="font-semibold">{th.name}</span>
                        <span className={isLight ? 'font-mono text-sky-700' : 'font-mono text-sky-300'}>
                          {th.formula}
                        </span>
                        {batchEntry && (
                          <span
                            className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                              batchEntry.passed
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'bg-rose-500/15 text-rose-400'
                            }`}
                          >
                            {batchEntry.passed ? 'PASS' : 'FAIL'}
                          </span>
                        )}
                      </div>
                      <p className="opacity-75 text-[10.5px] leading-snug mt-0.5">
                        {batchEntry ? batchEntry.metricText : th.summary}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        launchTheoremExperiment(th.id);
                      }}
                      className={`shrink-0 ${tabBtnCls(isSelected)}`}
                    >
                      Chạy & Test
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {showSourceImage && resolvedSourceImgDataUrl && (
          <div className="absolute top-2.5 right-2.5 z-20 max-w-[180px] rounded-lg border border-white/20 bg-black/85 p-1.5 shadow-lg">
            <img
              src={resolvedSourceImgDataUrl}
              alt="Ảnh bài toán"
              className="w-full max-h-[130px] object-contain rounded"
            />
          </div>
        )}
      </div>

      {/* Minimalist Parameter Controls */}
      <div
        className={`flex flex-wrap items-center gap-x-5 gap-y-2 px-3.5 py-2 border-t text-[11px] ${
          isLight
            ? 'border-slate-200 bg-slate-50/70 text-slate-600'
            : 'border-white/10 bg-white/[0.02] text-zinc-400'
        }`}
      >
        {simType === 'blackhole' && (
          <>
            <label className="flex items-center gap-2">
              <span className="shrink-0">Spin a/M ({params.spin.toFixed(2)})</span>
              <input
                type="range"
                min="0"
                max="0.998"
                step="0.01"
                value={params.spin}
                onChange={(e) => setParams((p) => ({ ...p, spin: Number(e.target.value) }))}
                className="w-20 accent-amber-400"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="shrink-0">Zoom ({params.zoom.toFixed(2)}×)</span>
              <input
                type="range"
                min="0.25"
                max="8.0"
                step="0.05"
                value={params.zoom}
                onChange={(e) => setParams((p) => ({ ...p, zoom: Number(e.target.value) }))}
                className="w-24 accent-sky-400"
              />
            </label>
            <label className="flex items-center gap-2">
              <span className="shrink-0">Tốc độ ({params.speed.toFixed(1)}×)</span>
              <input
                type="range"
                min="0.2"
                max="2.5"
                step="0.1"
                value={params.speed}
                onChange={(e) => setParams((p) => ({ ...p, speed: Number(e.target.value) }))}
                className="w-20 accent-zinc-400"
              />
            </label>
          </>
        )}

        {(simType === 'solar_system' || simType === 'orbit') && (
          <>
            <label className="flex items-center gap-2">
              <span>Zoom ({params.zoom.toFixed(2)}×)</span>
              <input
                type="range"
                min="0.25"
                max="6.0"
                step="0.05"
                value={params.zoom}
                onChange={(e) => setParams((p) => ({ ...p, zoom: Number(e.target.value) }))}
                className="w-24"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Tốc độ ({params.speed.toFixed(1)}×)</span>
              <input
                type="range"
                min="0.2"
                max="3.0"
                step="0.1"
                value={params.speed}
                onChange={(e) => setParams((p) => ({ ...p, speed: Number(e.target.value) }))}
                className="w-24"
              />
            </label>
          </>
        )}

        {simType === 'incline' && (
          <>
            <label className="flex items-center gap-2">
              <span>Góc α ({Math.round(params.angleDeg)}°)</span>
              <input
                type="range"
                min="5"
                max="70"
                step="1"
                value={params.angleDeg}
                onChange={(e) => setParams((p) => ({ ...p, angleDeg: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Ma sát μ ({params.frictionMu.toFixed(2)})</span>
              <input
                type="range"
                min="0"
                max="0.7"
                step="0.02"
                value={params.frictionMu}
                onChange={(e) => setParams((p) => ({ ...p, frictionMu: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Độ cao rơi h ({params.dropHeight.toFixed(1)} m)</span>
              <input
                type="range"
                min="0"
                max="15"
                step="0.5"
                value={params.dropHeight}
                onChange={(e) => setParams((p) => ({ ...p, dropHeight: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>g ({params.gravity.toFixed(1)} m/s²)</span>
              <input
                type="range"
                min="1.6"
                max="60"
                step="0.5"
                value={params.gravity}
                onChange={(e) => setParams((p) => ({ ...p, gravity: Number(e.target.value) }))}
                className="w-16"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Lực F ({params.appliedForceN.toFixed(0)} N)</span>
              <input
                type="range"
                min="-20"
                max="80"
                step="1"
                value={params.appliedForceN}
                onChange={(e) => setParams((p) => ({ ...p, appliedForceN: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>m ({params.mass.toFixed(1)} kg)</span>
              <input
                type="range"
                min="0.5"
                max="10"
                step="0.5"
                value={params.mass}
                onChange={(e) => setParams((p) => ({ ...p, mass: Number(e.target.value) }))}
                className="w-16"
              />
            </label>
          </>
        )}

        {simType === 'free_fall' && (
          <>
            <label className="flex items-center gap-2">
              <span>Độ cao h₀ ({Math.round(params.h0)} m)</span>
              <input
                type="range"
                min="5"
                max="100"
                step="1"
                value={params.h0}
                onChange={(e) => setParams((p) => ({ ...p, h0: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Gia tốc rơi g ({params.gravity.toFixed(1)} m/s²)</span>
              <input
                type="range"
                min="1.6"
                max="60"
                step="0.5"
                value={params.gravity}
                onChange={(e) => setParams((p) => ({ ...p, gravity: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Lực đẩy rơi F ({params.appliedForceN.toFixed(0)} N)</span>
              <input
                type="range"
                min="0"
                max="80"
                step="1"
                value={params.appliedForceN}
                onChange={(e) => setParams((p) => ({ ...p, appliedForceN: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Vận tốc đầu v₀ ({params.v0.toFixed(0)} m/s)</span>
              <input
                type="range"
                min="-30"
                max="25"
                step="1"
                value={params.v0}
                onChange={(e) => setParams((p) => ({ ...p, v0: Number(e.target.value) }))}
                className="w-16"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>m ({params.mass.toFixed(1)} kg)</span>
              <input
                type="range"
                min="0.5"
                max="10"
                step="0.5"
                value={params.mass}
                onChange={(e) => setParams((p) => ({ ...p, mass: Number(e.target.value) }))}
                className="w-14"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Cản KK ({params.drag.toFixed(2)})</span>
              <input
                type="range"
                min="0.01"
                max="0.15"
                step="0.01"
                value={params.drag}
                onChange={(e) => setParams((p) => ({ ...p, drag: Number(e.target.value) }))}
                className="w-16"
              />
            </label>
          </>
        )}

        {simType === 'pulley' && (
          <>
            <label className="flex items-center gap-2">
              <span>m₁ ({params.mass.toFixed(1)} kg)</span>
              <input
                type="range"
                min="0.5"
                max="12"
                step="0.5"
                value={params.mass}
                onChange={(e) => setParams((p) => ({ ...p, mass: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>m₂ ({params.mass2.toFixed(1)} kg)</span>
              <input
                type="range"
                min="0.5"
                max="12"
                step="0.5"
                value={params.mass2}
                onChange={(e) => setParams((p) => ({ ...p, mass2: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            {pulleyMode !== 'atwood' && (
              <label className="flex items-center gap-2">
                <span>μ ({params.frictionMu.toFixed(2)})</span>
                <input
                  type="range"
                  min="0"
                  max="0.6"
                  step="0.02"
                  value={params.frictionMu}
                  onChange={(e) => setParams((p) => ({ ...p, frictionMu: Number(e.target.value) }))}
                  className="w-16"
                />
              </label>
            )}
            {pulleyMode === 'incline' && (
              <label className="flex items-center gap-2">
                <span>α ({Math.round(params.angleDeg)}°)</span>
                <input
                  type="range"
                  min="10"
                  max="60"
                  step="1"
                  value={params.angleDeg}
                  onChange={(e) => setParams((p) => ({ ...p, angleDeg: Number(e.target.value) }))}
                  className="w-16"
                />
              </label>
            )}
          </>
        )}

        {simType === 'projectile' && (
          <>
            <label className="flex items-center gap-2">
              <span>v₀ ({params.v0} m/s)</span>
              <input
                type="range"
                min="4"
                max="45"
                step="1"
                value={params.v0}
                onChange={(e) => setParams((p) => ({ ...p, v0: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Góc ({params.angleDeg}°)</span>
              <input
                type="range"
                min="0"
                max="85"
                step="1"
                value={params.angleDeg}
                onChange={(e) => setParams((p) => ({ ...p, angleDeg: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>h₀ ({Math.round(params.h0)} m)</span>
              <input
                type="range"
                min="0"
                max="60"
                step="1"
                value={params.h0}
                onChange={(e) => setParams((p) => ({ ...p, h0: Number(e.target.value) }))}
                className="w-16"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>g ({params.gravity.toFixed(1)})</span>
              <input
                type="range"
                min="1.6"
                max="25"
                step="0.2"
                value={params.gravity}
                onChange={(e) => setParams((p) => ({ ...p, gravity: Number(e.target.value) }))}
                className="w-16"
              />
            </label>
          </>
        )}

        {simType === 'pendulum' && (
          <>
            <label className="flex items-center gap-2">
              <span>L ({params.length.toFixed(1)} m)</span>
              <input
                type="range"
                min="0.6"
                max="2.6"
                step="0.1"
                value={params.length}
                onChange={(e) => setParams((p) => ({ ...p, length: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>g ({params.gravity.toFixed(1)})</span>
              <input
                type="range"
                min="1.6"
                max="24"
                step="0.2"
                value={params.gravity}
                onChange={(e) => setParams((p) => ({ ...p, gravity: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
          </>
        )}

        {simType === 'spring' && (
          <>
            <label className="flex items-center gap-2">
              <span>k ({params.stiffness} N/m)</span>
              <input
                type="range"
                min="4"
                max="50"
                step="1"
                value={params.stiffness}
                onChange={(e) => setParams((p) => ({ ...p, stiffness: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Cản ({params.damping.toFixed(2)})</span>
              <input
                type="range"
                min="0"
                max="1.0"
                step="0.02"
                value={params.damping}
                onChange={(e) => setParams((p) => ({ ...p, damping: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
          </>
        )}

        {simType === 'collision' && (
          <label className="flex items-center gap-2">
            <span>Đàn hồi e ({params.restitution.toFixed(2)})</span>
            <input
              type="range"
              min="0.2"
              max="1.0"
              step="0.02"
              value={params.restitution}
              onChange={(e) => setParams((p) => ({ ...p, restitution: Number(e.target.value) }))}
              className="w-24"
            />
          </label>
        )}

        {simType === 'wave' && (
          <>
            <label className="flex items-center gap-2">
              <span>f ({params.frequency.toFixed(1)} Hz)</span>
              <input
                type="range"
                min="0.4"
                max="4.5"
                step="0.1"
                value={params.frequency}
                onChange={(e) => setParams((p) => ({ ...p, frequency: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Biên độ ({params.amplitude.toFixed(1)})</span>
              <input
                type="range"
                min="0.3"
                max="1.6"
                step="0.1"
                value={params.amplitude}
                onChange={(e) => setParams((p) => ({ ...p, amplitude: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
          </>
        )}

        {simType === 'ideal_gas' && (
          <>
            <label className="flex items-center gap-2">
              <span>Nhiệt độ ({Math.round(params.temperatureK)} K)</span>
              <input
                type="range"
                min="100"
                max="1000"
                step="10"
                value={params.temperatureK}
                onChange={(e) => setParams((p) => ({ ...p, temperatureK: Number(e.target.value) }))}
                className="w-24"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Thể tích ({params.volumeScale.toFixed(2)} V₀)</span>
              <input
                type="range"
                min="0.55"
                max="1.15"
                step="0.05"
                value={params.volumeScale}
                onChange={(e) => setParams((p) => ({ ...p, volumeScale: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
          </>
        )}

        {simType === 'electric_field' && (
          <label className="flex items-center gap-2">
            <span>Từ trường Bz ({params.magneticB.toFixed(2)} T)</span>
            <input
              type="range"
              min="-1.8"
              max="1.8"
              step="0.05"
              value={params.magneticB}
              onChange={(e) => setParams((p) => ({ ...p, magneticB: Number(e.target.value) }))}
              className="w-28"
            />
          </label>
        )}

        {simType === 'double_slit' && (
          <>
            <label className="flex items-center gap-2">
              <span>Bước sóng ({Math.round(params.wavelengthNm)} nm)</span>
              <input
                type="range"
                min="380"
                max="750"
                step="5"
                value={params.wavelengthNm}
                onChange={(e) => setParams((p) => ({ ...p, wavelengthNm: Number(e.target.value) }))}
                className="w-24"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Khe a ({params.slitSepMm.toFixed(2)} mm)</span>
              <input
                type="range"
                min="0.3"
                max="1.8"
                step="0.05"
                value={params.slitSepMm}
                onChange={(e) => setParams((p) => ({ ...p, slitSepMm: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
          </>
        )}

        {simType === 'radioactive' && (
          <label className="flex items-center gap-2">
            <span>Chu kỳ bán rã T₁/₂ ({params.halfLifeSec.toFixed(1)} s)</span>
            <input
              type="range"
              min="1.0"
              max="10.0"
              step="0.5"
              value={params.halfLifeSec}
              onChange={(e) => setParams((p) => ({ ...p, halfLifeSec: Number(e.target.value) }))}
              className="w-28"
            />
          </label>
        )}

        {simType === 'magnetic_field' && (
          <>
            <label className="flex items-center gap-2">
              <span>Từ trường B ({params.magneticB.toFixed(2)} T)</span>
              <input
                type="range"
                min="-2.0"
                max="2.0"
                step="0.05"
                value={params.magneticB}
                onChange={(e) => setParams((p) => ({ ...p, magneticB: Number(e.target.value) }))}
                className="w-24"
              />
            </label>
            {(magnetMode === 'bar' || magnetMode === 'ring') && (
              <label className="flex items-center gap-2">
                <span>Xoay nam châm ({Math.round(params.angleDeg)}°)</span>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="5"
                  value={params.angleDeg}
                  onChange={(e) => setParams((p) => ({ ...p, angleDeg: Number(e.target.value) }))}
                  className="w-24"
                />
              </label>
            )}
            {(magnetMode === 'attract' || magnetMode === 'repel') && (
              <label className="flex items-center gap-2">
                <span>Khoảng cách 2 cực ({Math.round(params.slitSepMm * 80)} px)</span>
                <input
                  type="range"
                  min="0.4"
                  max="1.7"
                  step="0.05"
                  value={params.slitSepMm}
                  onChange={(e) => setParams((p) => ({ ...p, slitSepMm: Number(e.target.value) }))}
                  className="w-24"
                />
              </label>
            )}
            {magnetMode === 'solenoid' && (
              <label className="flex items-center gap-2">
                <span>Số vòng ({params.coilTurns})</span>
                <input
                  type="range"
                  min="4"
                  max="14"
                  step="1"
                  value={params.coilTurns}
                  onChange={(e) => setParams((p) => ({ ...p, coilTurns: Number(e.target.value) }))}
                  className="w-20"
                />
              </label>
            )}
          </>
        )}

        {simType === 'electromagnetic_induction' && (
          <>
            <label className="flex items-center gap-2">
              <span>Từ trường B ({params.magneticB.toFixed(2)} T)</span>
              <input
                type="range"
                min="0.1"
                max="2.2"
                step="0.05"
                value={Math.abs(params.magneticB)}
                onChange={(e) => setParams((p) => ({ ...p, magneticB: Number(e.target.value) }))}
                className="w-24"
              />
            </label>
            {inductionMode === 'faraday' ? (
              <label className="flex items-center gap-2">
                <span>Số vòng N ({params.coilTurns})</span>
                <input
                  type="range"
                  min="2"
                  max="14"
                  step="1"
                  value={params.coilTurns}
                  onChange={(e) => setParams((p) => ({ ...p, coilTurns: Number(e.target.value) }))}
                  className="w-20"
                />
              </label>
            ) : (
              <label className="flex items-center gap-2">
                <span>Khối lượng m ({params.mass.toFixed(1)} kg)</span>
                <input
                  type="range"
                  min="0.4"
                  max="6.0"
                  step="0.2"
                  value={params.mass}
                  onChange={(e) => setParams((p) => ({ ...p, mass: Number(e.target.value) }))}
                  className="w-20"
                />
              </label>
            )}
          </>
        )}

        {simType === 'nuclear_fission' && (
          <label className="flex items-center gap-2">
            <span>Thanh điều khiển ({Math.round(params.controlRods * 100)}%)</span>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={params.controlRods}
              onChange={(e) => setParams((p) => ({ ...p, controlRods: Number(e.target.value) }))}
              className="w-28"
            />
          </label>
        )}

        {simType === 'nuclear_fusion' && (
          <label className="flex items-center gap-2">
            <span>Nhiệt độ Plasma ({Math.round(params.plasmaTempMK)} MK)</span>
            <input
              type="range"
              min="20"
              max="300"
              step="10"
              value={params.plasmaTempMK}
              onChange={(e) => setParams((p) => ({ ...p, plasmaTempMK: Number(e.target.value) }))}
              className="w-28"
            />
          </label>
        )}

        {simType === 'quantum_tunneling' && (
          <>
            <label className="flex items-center gap-2">
              <span>Năng lượng E ({params.quantumEnergyEv.toFixed(1)} eV)</span>
              <input
                type="range"
                min="1.0"
                max="12.0"
                step="0.2"
                value={params.quantumEnergyEv}
                onChange={(e) => setParams((p) => ({ ...p, quantumEnergyEv: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Rào thế V₀ ({params.barrierEv.toFixed(1)} eV)</span>
              <input
                type="range"
                min="2.0"
                max="12.0"
                step="0.2"
                value={params.barrierEv}
                onChange={(e) => setParams((p) => ({ ...p, barrierEv: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Bề dày ({params.barrierWidthNm.toFixed(2)} nm)</span>
              <input
                type="range"
                min="0.15"
                max="1.0"
                step="0.05"
                value={params.barrierWidthNm}
                onChange={(e) => setParams((p) => ({ ...p, barrierWidthNm: Number(e.target.value) }))}
                className="w-16"
              />
            </label>
          </>
        )}

        {simType === 'time_dilation' && (
          <label className="flex items-center gap-2">
            <span>Vận tốc v ({params.velocityBeta.toFixed(2)}c)</span>
            <input
              type="range"
              min="0"
              max="0.98"
              step="0.02"
              value={params.velocityBeta}
              onChange={(e) => setParams((p) => ({ ...p, velocityBeta: Number(e.target.value) }))}
              className="w-28"
            />
          </label>
        )}

        {simType === 'newton_laws' && (
          <>
            {newtonLaw !== 1 && (
              <label className="flex items-center gap-2">
                <span>Lực F ({params.appliedForceN.toFixed(0)} N)</span>
                <input
                  type="range"
                  min={newtonLaw === 3 ? '4' : '-60'}
                  max="60"
                  step="2"
                  value={newtonLaw === 3 ? Math.max(4, Math.abs(params.appliedForceN)) : params.appliedForceN}
                  onChange={(e) => setParams((p) => ({ ...p, appliedForceN: Number(e.target.value) }))}
                  className="w-24"
                />
              </label>
            )}
            <label className="flex items-center gap-2">
              <span>m₁ ({params.mass.toFixed(1)} kg)</span>
              <input
                type="range"
                min="0.5"
                max="12"
                step="0.5"
                value={params.mass}
                onChange={(e) => setParams((p) => ({ ...p, mass: Number(e.target.value) }))}
                className="w-20"
              />
            </label>
            {newtonLaw === 3 && (
              <label className="flex items-center gap-2">
                <span>m₂ ({params.mass2.toFixed(1)} kg)</span>
                <input
                  type="range"
                  min="0.5"
                  max="12"
                  step="0.5"
                  value={params.mass2}
                  onChange={(e) => setParams((p) => ({ ...p, mass2: Number(e.target.value) }))}
                  className="w-20"
                />
              </label>
            )}
            {newtonLaw !== 3 && (
              <label className="flex items-center gap-2">
                <span>Ma sát μ ({params.frictionMu.toFixed(2)})</span>
                <input
                  type="range"
                  min="0"
                  max="0.6"
                  step="0.02"
                  value={params.frictionMu}
                  onChange={(e) => setParams((p) => ({ ...p, frictionMu: Number(e.target.value) }))}
                  className="w-20"
                />
              </label>
            )}
          </>
        )}

        {simType === 'particle_accelerator' && (
          <>
            <label className="flex items-center gap-2">
              <span>Từ trường B ({Math.abs(params.magneticB).toFixed(2)} T)</span>
              <input
                type="range"
                min="0.2"
                max="2.5"
                step="0.05"
                value={Math.abs(params.magneticB)}
                onChange={(e) => setParams((p) => ({ ...p, magneticB: Number(e.target.value) }))}
                className="w-24"
              />
            </label>
            <label className="flex items-center gap-2">
              <span>Điện áp RF ({Math.round(params.rfVoltageMV)} MV)</span>
              <input
                type="range"
                min="10"
                max="200"
                step="5"
                value={params.rfVoltageMV}
                onChange={(e) => setParams((p) => ({ ...p, rfVoltageMV: Number(e.target.value) }))}
                className="w-24"
              />
            </label>
          </>
        )}

        {simType === 'theorem_lab' && (() => {
          const spec = getTheoremExperimentSpec(activeTheoremId);
          return (
            <>
              <label className="flex items-center gap-2">
                <span>
                  {spec.paramALabel} ({theoremParamA.toFixed(spec.paramAStep < 1 ? 2 : 0)}
                  {spec.paramAUnit ? ` ${spec.paramAUnit}` : ''})
                </span>
                <input
                  type="range"
                  min={spec.paramAMin}
                  max={spec.paramAMax}
                  step={spec.paramAStep}
                  value={theoremParamA}
                  onChange={(e) => setTheoremParamA(Number(e.target.value))}
                  className="w-24"
                />
              </label>
              <label className="flex items-center gap-2">
                <span>
                  {spec.paramBLabel} ({theoremParamB.toFixed(spec.paramBStep < 1 ? 2 : 0)}
                  {spec.paramBUnit ? ` ${spec.paramBUnit}` : ''})
                </span>
                <input
                  type="range"
                  min={spec.paramBMin}
                  max={spec.paramBMax}
                  step={spec.paramBStep}
                  value={theoremParamB}
                  onChange={(e) => setTheoremParamB(Number(e.target.value))}
                  className="w-24"
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  const res = evaluateTheoremExperiment(activeTheoremId, theoremParamA, theoremParamB, 1.0);
                  setReadout(`#${spec.theorem.id} [${res.passed ? 'PASS' : 'FAIL'}] · ${res.metricText}`);
                }}
                className={tabBtnCls(false)}
              >
                Chạy Test Định lí
              </button>
            </>
          );
        })()}

        {simType === 'redstone_3d' && (
          <label className="flex items-center gap-2">
            <span>Nhịp Redstone ({redstoneTickHz} tick/s)</span>
            <input
              type="range"
              min="1"
              max="20"
              step="1"
              value={redstoneTickHz}
              onChange={(e) => setRedstoneTickHz(Number(e.target.value))}
              className="w-28"
            />
          </label>
        )}

        {/* Universal Zoom, Speed / Slow-Motion & Reset Settings Controls inside Bottom Toolbar */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 ml-auto">
          {simType !== 'blackhole' && simType !== 'solar_system' && simType !== 'orbit' && simType !== 'redstone_3d' && simType !== 'circuit_eda' && (
            <>
              <label className="flex items-center gap-1.5">
                <span>Zoom ({params.zoom.toFixed(2)}×)</span>
                <input
                  type="range"
                  min="0.25"
                  max="6.0"
                  step="0.05"
                  value={params.zoom}
                  onChange={(e) => setParams((p) => ({ ...p, zoom: Number(e.target.value) }))}
                  className="w-16"
                />
              </label>
              <label className="flex items-center gap-1.5">
                <span>Tốc độ ({params.speed.toFixed(2)}×)</span>
                <input
                  type="range"
                  min="0.1"
                  max="3.0"
                  step="0.05"
                  value={params.speed}
                  onChange={(e) => setParams((p) => ({ ...p, speed: Number(e.target.value) }))}
                  className="w-16"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  setParams((p) => ({ ...p, speed: Math.abs(p.speed - 0.25) < 0.05 ? 1.0 : 0.25 }))
                }
                className={tabBtnCls(Math.abs(params.speed - 0.25) < 0.05)}
                title="Chế độ quay chậm (Slow-Motion 0.25×)"
              >
                0.25× Chậm
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleResetSettings}
            className={tabBtnCls(false)}
            title="Khôi phục toàn bộ thông số & cài đặt về mặc định"
          >
            Reset cài đặt
          </button>
        </div>
      </div>

      {/* Minimalist Physics Readout Line */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-1.5 border-t text-[11px] font-mono tabular-nums ${
          isLight
            ? 'border-slate-200 bg-slate-50 text-slate-600'
            : 'border-white/10 bg-black/30 text-zinc-400'
        }`}
      >
        {simType === 'blackhole' ? (
          <>
            <span>
              M = {activePreset.massLabel} · Rs = {formatSciKm(rsKm)} · ISCO = {iscoRs.toFixed(2)} Rs
            </span>
            <span>T ≈ {activePreset.temperatureK.toLocaleString()} K</span>
          </>
        ) : (
          <span>{readout || displayTitle}</span>
        )}
      </div>
    </div>
  );

  return isFullscreen && typeof document !== 'undefined'
    ? createPortal(boxContent, document.body)
    : boxContent;
};

export default PhysicsSimulationBox;
