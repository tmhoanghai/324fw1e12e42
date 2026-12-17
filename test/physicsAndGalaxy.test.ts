import { describe, expect, it } from 'vitest';
import {
  BLACK_HOLE_PRESETS,
  BLACK_HOLE_PRESET_LIST,
  PHYSICS_CATALOG,
  PHYSICS_THEOREMS_100,
  URANIUM_235_CONFIG,
  computeBarMagnetBlockField,
  computeBohrLevelEnergyEv,
  computeBohrTransitionPhoton,
  computeElectricFieldAt,
  computeExpectedRemaining,
  computeEinsteinDeflectionRad,
  computeFaradayInducedEmf,
  computeGravitationalRedshiftFactor,
  computeGravitationalTimeDilation,
  computeGravityGridMesh,
  computeHorseshoeMagnetField,
  computeIscoRadius,
  computeMagneticDipoleField,
  computeOrbitalSpeedC,
  computePaczynskiWiitaPotential,
  computePendulumEnergy,
  computePhotonSphereRadius,
  computePlanetaryMagnetosphereField,
  computeProjectileMaxHeight,
  computeProjectileTheoreticalRange,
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
  extractDallePromptText,
  generateNucleonClusterPositions,
  getTheoremExperimentSpec,
  injectThermalNeutron,
  isDalleToolJsonPayload,
  isPhysicsOrBlackHolePrompt,
  parsePhysicsSimConfig,
  resolveBlackHolePresetId,
  resolvePhysicsSimType,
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
  OrbitalBody,
  stepOrbitalBodies,
  stepParticleAccelerator,
  stepPendulum,
  stepProjectile,
  stepPulley,
  stepRadioactiveDecay,
  stepSpring,
  traceMagneticFieldLine,
  triggerBeamCollision,
  wavelengthNmToRgb,
} from '../src/lib/physicsSimEngine';
import {
  extractDallePromptText as extractDalleHelper,
  isDalleToolJsonPayload as isDalleHelper,
  isPhysicsOrBlackHolePrompt as isPhysicsHelper,
} from '../src/lib/physicsSimHelpers';
import { detectWorkspaceLanguages } from '../src/lib/workspaceLanguageDetect';
import { EARTH_ONLINE_TEXTURE_URLS } from '../src/lib/earthRenderer';
import { classifyImplicitVisualIntent, getSystemPrompt } from '../src/lib/neuralBridge';
import { normalizeChartType } from '../src/lib/chartData';
import { extractFilesFromMarkdown } from '../src/lib/fileGenerator';
import { AIMode, Language } from '../src/types';

describe('Black Hole Observatory & Relativistic Physics Engine (36 tests)', () => {
  it('1. includes all 6 required black hole presets including Interstellar and Phoenix A*', () => {
    const ids = BLACK_HOLE_PRESET_LIST.map((p) => p.id);
    expect(ids).toEqual(['interstellar', 'phoenix_a', 'm87', 'sgr_a', 'ton_618', 'cygnus_x1']);
    expect(BLACK_HOLE_PRESETS.phoenix_a.massSolar).toBeGreaterThan(BLACK_HOLE_PRESETS.interstellar.massSolar);
    expect(BLACK_HOLE_PRESETS.ton_618.massSolar).toBeGreaterThan(BLACK_HOLE_PRESETS.m87.massSolar);
  });

  it('2. resolves preset aliases case-insensitively', () => {
    expect(resolveBlackHolePresetId('Gargantua Interstellar')).toBe('interstellar');
    expect(resolveBlackHolePresetId('Phoenix A')).toBe('phoenix_a');
    expect(resolveBlackHolePresetId('Messier 87*')).toBe('m87');
    expect(resolveBlackHolePresetId('Sagittarius A*')).toBe('sgr_a');
    expect(resolveBlackHolePresetId('TON 618 Quasar')).toBe('ton_618');
    expect(resolveBlackHolePresetId('Cygnus X-1')).toBe('cygnus_x1');
  });

  it('3. every black hole preset defines valid normalized RGB colors and relativistic spin', () => {
    for (const p of BLACK_HOLE_PRESET_LIST) {
      expect(p.spin).toBeGreaterThan(0);
      expect(p.spin).toBeLessThan(1);
      for (const rgb of [p.hotCol, p.midCol, p.coolCol, p.photonCol, p.jetCol]) {
        expect(rgb).toHaveLength(3);
        rgb.forEach((c) => {
          expect(c).toBeGreaterThanOrEqual(0);
          expect(c).toBeLessThanOrEqual(1);
        });
      }
    }
  });

  it('4. computes Schwarzschild radius accurately in km for solar mass inputs', () => {
    expect(computeSchwarzschildRadiusKm(1)).toBeCloseTo(2.95325, 4);
    expect(computeSchwarzschildRadiusKm(BLACK_HOLE_PRESETS.phoenix_a.massSolar)).toBeGreaterThan(2e11);
  });

  it('5. computes photon sphere at 1.5 * Rs', () => {
    expect(computePhotonSphereRadius(2)).toBeCloseTo(3.0, 6);
    expect(computePhotonSphereRadius(10)).toBeCloseTo(15.0, 6);
  });

  it('6. computes Bardeen ISCO = 3 Rs at zero spin and shrinks near Rs for maximal spin', () => {
    expect(computeIscoRadius(1.0, 0)).toBeCloseTo(3.0, 4);
    const gargantuaIsco = computeIscoRadius(1.0, 0.998);
    expect(gargantuaIsco).toBeLessThan(0.8);
    expect(gargantuaIsco).toBeGreaterThan(0.5);
  });

  it('7. computes gravitational time dilation tending to 0 at horizon and 1 far away', () => {
    expect(computeGravitationalTimeDilation(1.0)).toBe(0);
    expect(computeGravitationalTimeDilation(0.8)).toBe(0);
    expect(computeGravitationalTimeDilation(2.0)).toBeCloseTo(Math.SQRT1_2, 5);
    expect(computeGravitationalTimeDilation(10000)).toBeGreaterThan(0.9999);
  });

  it('8. bounds relativistic orbital speed strictly below speed of light c', () => {
    expect(computeOrbitalSpeedC(10)).toBeLessThan(0.3);
    expect(computeOrbitalSpeedC(1.6)).toBeLessThan(1.0);
    expect(computeOrbitalSpeedC(1.01)).toBeLessThanOrEqual(0.999);
  });

  it('9. Paczynski-Wiita potential becomes strongly negative closer to Rs', () => {
    const phiFar = computePaczynskiWiitaPotential(10, 1, 1);
    const phiNear = computePaczynskiWiitaPotential(2, 1, 1);
    expect(phiNear).toBeLessThan(phiFar);
    expect(phiNear).toBe(-1);
  });

  it('10. Einstein deflection angle decreases monotonically with larger impact parameter', () => {
    const closeBend = computeEinsteinDeflectionRad(2.0);
    const farBend = computeEinsteinDeflectionRad(8.0);
    expect(closeBend).toBeGreaterThan(farBend);
    expect(farBend).toBeGreaterThan(0);
  });

  it('11. gravity grid mesh produces (N+1)^2 vertices with deeper center well than outer boundary', () => {
    const n = 12;
    const verts = computeGravityGridMesh(n, 8, 1.0, 0.95);
    expect(verts).toHaveLength((n + 1) * (n + 1));
    const corner = verts[0];
    const center = verts[Math.floor(n / 2) * (n + 1) + Math.floor(n / 2)];
    expect(center.yDepth).toBeLessThan(corner.yDepth);
    expect(center.strain).toBeGreaterThan(corner.strain);
  });

  it('12. companion mass adds local gravitational dimple to spacetime grid', () => {
    const n = 10;
    const base = computeGravityGridMesh(n, 5, 1.0, 0.5, []);
    const withMass = computeGravityGridMesh(n, 5, 1.0, 0.5, [{ x: 3, z: 0, massRatio: 0.4 }]);
    // Vertex near (3, 0): z=0 is row 5, x=3 is ix=8
    const idx = 5 * (n + 1) + 8;
    expect(withMass[idx].yDepth).toBeLessThan(base[idx].yDepth);
  });

  it('13. photon aimed inside critical impact parameter is captured by event horizon', () => {
    let photon = createPhotonParticle(1, 1.1, -6.0);
    for (let i = 0; i < 450 && !photon.captured && !photon.escaped; i++) {
      photon = stepGeodesicParticle(photon, 0.04, 1.0, 0.9, 14);
    }
    expect(photon.captured).toBe(true);
    expect(photon.escaped).toBe(false);
  });

  it('14. grazing photon bends toward black hole (vy < 0) and escapes with unit speed', () => {
    let photon = createPhotonParticle(2, 4.2, -7.0);
    for (let i = 0; i < 500 && !photon.captured && !photon.escaped; i++) {
      photon = stepGeodesicParticle(photon, 0.04, 1.0, 0.85, 14);
    }
    expect(photon.captured).toBe(false);
    expect(photon.vy).toBeLessThan(0);
    expect(Math.hypot(photon.vx, photon.vy)).toBeCloseTo(1, 4);
  });

  it('15. orbiting test star remains bound outside ISCO over multiple steps', () => {
    let star = createOrbitingStarParticle(3, 5.2, 1.0, 1.0);
    for (let i = 0; i < 180; i++) {
      star = stepGeodesicParticle(star, 0.04, 1.0, 0.9, 16);
    }
    expect(star.captured).toBe(false);
    expect(star.escaped).toBe(false);
    expect(star.trail.length).toBeGreaterThan(20);
  });
});

describe('Classical Physics Integrators (11 tests)', () => {
  it('16. computes analytical projectile range and max height accurately', () => {
    const range = computeProjectileTheoreticalRange(20, 45, 10);
    const height = computeProjectileMaxHeight(20, 30, 10);
    expect(range).toBeCloseTo(40, 3);
    expect(height).toBeCloseTo(5, 3);
  });

  it('17. projectile simulation without drag lands near analytical range', () => {
    const v0 = 20;
    const rad = Math.PI / 4;
    let p = {
      x: 0,
      y: 0,
      vx: v0 * Math.cos(rad),
      vy: v0 * Math.sin(rad),
      t: 0,
      landed: false,
      trail: [{ x: 0, y: 0 }],
    };
    for (let i = 0; i < 400 && !p.landed; i++) {
      p = stepProjectile(p, { gravity: 10, drag: 0, restitution: 0 }, 0.015);
    }
    expect(p.landed).toBe(true);
    expect(p.x).toBeGreaterThan(38.5);
    expect(p.x).toBeLessThan(41.5);
  });

  it('18. air drag reduces projectile horizontal distance compared to vacuum flight', () => {
    const run = (drag: number) => {
      let p = { x: 0, y: 0, vx: 18, vy: 18, t: 0, landed: false, trail: [] as Array<{ x: number; y: number }> };
      for (let i = 0; i < 500 && !p.landed; i++) {
        p = stepProjectile(p, { gravity: 9.81, drag, restitution: 0 }, 0.02);
      }
      return p.x;
    };
    expect(run(0.04)).toBeLessThan(run(0));
  });

  it('19. RK4 single pendulum conserves energy cleanly under zero damping', () => {
    const params = { gravity: 9.81, length: 1.5, mass: 2.0, doublePendulum: false };
    let st = { theta1: 0.9, omega1: 0, theta2: 0, omega2: 0, t: 0, trail: [] as Array<{ x: number; y: number }> };
    const e0 = computePendulumEnergy(st, params);
    for (let i = 0; i < 300; i++) {
      st = stepPendulum(st, { gravity: 9.81, length: 1.5, damping: 0, doublePendulum: false }, 0.015);
    }
    const e1 = computePendulumEnergy(st, params);
    expect(Math.abs(e1 - e0)).toBeLessThan(1e-3);
  });

  it('20. RK4 chaotic double pendulum conserves energy under zero damping', () => {
    const params = { gravity: 9.81, length: 1.4, mass: 1.0, doublePendulum: true };
    let st = { theta1: 1.2, omega1: 0, theta2: 1.7, omega2: 0, t: 0, trail: [] as Array<{ x: number; y: number }> };
    const e0 = computePendulumEnergy(st, params);
    for (let i = 0; i < 200; i++) {
      st = stepPendulum(st, { gravity: 9.81, length: 1.4, damping: 0, doublePendulum: true }, 0.01);
    }
    const e1 = computePendulumEnergy(st, params);
    expect(Math.abs(e1 - e0)).toBeLessThan(0.05);
  });

  it('21. pendulum with positive damping dissipates mechanical energy over time', () => {
    const params = { gravity: 9.81, length: 1.5, mass: 1.0, doublePendulum: false };
    let st = { theta1: 1.0, omega1: 0, theta2: 0, omega2: 0, t: 0, trail: [] as Array<{ x: number; y: number }> };
    const e0 = computePendulumEnergy(st, params);
    for (let i = 0; i < 150; i++) {
      st = stepPendulum(st, { gravity: 9.81, length: 1.5, damping: 0.25, doublePendulum: false }, 0.02);
    }
    expect(computePendulumEnergy(st, params)).toBeLessThan(e0 * 0.8);
  });

  it('22. harmonic spring conserves energy undamped and decays when damped', () => {
    let undamped = { x: 1.2, v: 0, t: 0, history: [] as Array<{ t: number; x: number }> };
    const e0 = computeSpringEnergy(undamped, { mass: 1, stiffness: 16 });
    for (let i = 0; i < 200; i++) {
      undamped = stepSpring(undamped, { mass: 1, stiffness: 16, damping: 0 }, 0.015);
    }
    expect(Math.abs(computeSpringEnergy(undamped, { mass: 1, stiffness: 16 }) - e0)).toBeLessThan(1e-3);

    let damped = { x: 1.2, v: 0, t: 0, history: [] as Array<{ t: number; x: number }> };
    for (let i = 0; i < 200; i++) {
      damped = stepSpring(damped, { mass: 1, stiffness: 16, damping: 0.6 }, 0.015);
    }
    expect(computeSpringEnergy(damped, { mass: 1, stiffness: 16 })).toBeLessThan(e0 * 0.25);
  });

  it('23. elastic 2D collision preserves linear momentum and kinetic energy', () => {
    let bodies = [
      { id: 1, x: 100, y: 150, vx: 120, vy: 0, radius: 20, mass: 2, color: '#fff' },
      { id: 2, x: 150, y: 150, vx: -60, vy: 0, radius: 20, mass: 1, color: '#fff' },
    ];
    const pBefore = bodies.reduce((acc, b) => acc + b.mass * b.vx, 0);
    const keBefore = bodies.reduce((acc, b) => acc + 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy), 0);

    for (let i = 0; i < 40; i++) {
      bodies = stepCollision(bodies, { width: 500, height: 300 }, 1.0, 0.01);
    }
    const pAfter = bodies.reduce((acc, b) => acc + b.mass * b.vx, 0);
    const keAfter = bodies.reduce((acc, b) => acc + 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy), 0);
    expect(pAfter).toBeCloseTo(pBefore, 4);
    expect(keAfter).toBeCloseTo(keBefore, 3);
    expect(bodies[0].vx).toBeLessThan(120);
    expect(bodies[1].vx).toBeGreaterThan(-60);
  });

  it('24. inelastic collision loses kinetic energy when restitution < 1', () => {
    let bodies = [
      { id: 1, x: 120, y: 150, vx: 100, vy: 0, radius: 20, mass: 1, color: '#fff' },
      { id: 2, x: 158, y: 150, vx: -100, vy: 0, radius: 20, mass: 1, color: '#fff' },
    ];
    const ke0 = 0.5 * 100 * 100 * 2;
    bodies = stepCollision(bodies, { width: 500, height: 300 }, 0.5, 0.01);
    const ke1 = bodies.reduce((acc, b) => acc + 0.5 * b.mass * (b.vx * b.vx + b.vy * b.vy), 0);
    expect(ke1).toBeLessThan(ke0 * 0.4);
  });

  it('25. wave interference forms standing nodes at zero phase centers', () => {
    const valAtZero = evaluateWaveField(0, 0.25, { amplitude: 1.0, frequency: 1.0, wavelength: 2.0, twoSource: true });
    const valTraveling = evaluateWaveField(0.5, 0, { amplitude: 1.0, frequency: 1.0, wavelength: 2.0, twoSource: false });
    expect(Math.abs(valAtZero)).toBeCloseTo(1.0, 4);
    expect(valTraveling).toBeCloseTo(1.0, 4);
  });

  it('26. symplectic N-body orbital step keeps circular planet radius stable', () => {
    const r0 = 100;
    const v0 = Math.sqrt((1200 * 25) / r0);
    let bodies: OrbitalBody[] = [
      { id: 0, x: 0, y: 0, vx: 0, vy: 0, mass: 25, radius: 12, color: '#fbbf24', fixed: true, trail: [] },
      { id: 1, x: r0, y: 0, vx: 0, vy: v0, mass: 0.5, radius: 4, color: '#60a5fa', trail: [] },
    ];
    for (let i = 0; i < 120; i++) {
      bodies = stepOrbitalBodies(bodies, 0.015, 1200, 0);
    }
    const rNow = Math.hypot(bodies[1].x, bodies[1].y);
    expect(Math.abs(rNow - r0)).toBeLessThan(2.5);
  });
});

describe('Config Parsing, dalle.text2im Interception & AI Intent Routing (10 tests)', () => {
  it('27. parses valid blackhole JSON with preset and grid viewMode', () => {
    const cfg = parsePhysicsSimConfig('{"type":"blackhole","preset":"phoenix_a","viewMode":"grid","title":"Phoenix A* Well"}');
    expect(cfg.type).toBe('blackhole');
    expect(cfg.preset).toBe('phoenix_a');
    expect(cfg.viewMode).toBe('grid');
    expect(cfg.title).toBe('Phoenix A* Well');
  });

  it('28. parses projectile and pendulum physics configs with clamped parameters', () => {
    const proj = parsePhysicsSimConfig('{"type":"projectile","showGrid":true,"params":{"v0":32,"angleDeg":55}}');
    expect(proj.type).toBe('projectile');
    expect(proj.showGrid).toBe(true);
    expect(proj.params.v0).toBe(32);
    expect(proj.params.angleDeg).toBe(55);

    const pend = parsePhysicsSimConfig('{"type":"pendulum","doublePendulum":true}');
    expect(pend.type).toBe('pendulum');
    expect(pend.doublePendulum).toBe(true);
  });

  it('29. gracefully handles truncated/streaming JSON without crashing', () => {
    const partial = parsePhysicsSimConfig('{"type":"blackhole","preset":"ton_618","viewMo');
    expect(partial.type).toBe('blackhole');
    expect(partial.preset).toBe('ton_618');
  });

  it('30. detects and unpacks leaked dalle.text2im black hole JSON into PhysicsSimulationBox config', () => {
    const leaked = `{ "action": "dalle.text2im", "action_input": "{ \\"prompt\\": \\"A cinematic and scientifically accurate visualization of a supermassive black hole with glowing accretion disk\\", \\"aspect_ratio\\": \\"16:9\\" }" }`;
    expect(isDalleToolJsonPayload(leaked)).toBe(true);
    const prompt = extractDallePromptText(leaked);
    expect(prompt).toContain('supermassive black hole');
    expect(isPhysicsOrBlackHolePrompt(prompt || '')).toBe(true);
    const cfg = parsePhysicsSimConfig(leaked);
    expect(cfg.type).toBe('blackhole');
  });

  it('31. classifies non-physics dalle.text2im prompts as image rather than blackhole', () => {
    const leakedCat = `{ "action": "dalle.text2im", "action_input": "{ \\"prompt\\": \\"A cute orange tabby cat sleeping on a sofa\\" }" }`;
    expect(isDalleToolJsonPayload(leakedCat)).toBe(true);
    const prompt = extractDallePromptText(leakedCat) || '';
    expect(isPhysicsOrBlackHolePrompt(prompt)).toBe(false);
  });

  it('32. classifyImplicitVisualIntent routes Vietnamese black hole & physics simulation prompts to PhysicsSimulationBox', () => {
    expect(classifyImplicitVisualIntent('vẽ hố đen interstellar vào box').reason).toBe('explicit_physics_or_blackhole');
    expect(classifyImplicitVisualIntent('cho xem hố đen phoenix A trên grid trọng lực').preferPhysicsSim).toBe(true);
    expect(classifyImplicitVisualIntent('mô phỏng vật lý ném xiên').preferPhysicsSim).toBe(true);
    expect(classifyImplicitVisualIntent('vẽ mô phỏng con lắc kép hỗn loạn').preferPhysicsSim).toBe(true);
  });

  it('33. classifyImplicitVisualIntent keeps explicit code requests in code mode even for black holes', () => {
    expect(classifyImplicitVisualIntent('viết code html canvas hố đen').reason).toBe('code_or_folder');
    expect(classifyImplicitVisualIntent('cho xin code python mô phỏng con lắc').reason).toBe('code_or_folder');
  });

  it('34. getSystemPrompt forbids dalle.text2im and instructs box output for physics/blackhole prompts', () => {
    const intent = classifyImplicitVisualIntent('vẽ mô phỏng vật lí hố đen phoenix A');
    const prompt = getSystemPrompt(AIMode.FAST, Language.VIETNAMESE, '', '', false, 1, {
      userPrompt: 'vẽ mô phỏng vật lí hố đen phoenix A',
      visualIntent: intent,
    });
    expect(prompt).toContain('dalle.text2im');
    expect(prompt).toContain('```blackhole');
    expect(prompt).toContain('phoenix_a');
  });

  it('35. fileGenerator skips blackhole and physics simulation blocks from downloadable code files', () => {
    const md = [
      '```blackhole\n{"type":"blackhole","preset":"phoenix_a","viewMode":"grid"}\n```',
      '```physics\n{"type":"pendulum","doublePendulum":true}\n```',
    ].join('\n\n');
    expect(extractFilesFromMarkdown(md)).toHaveLength(0);
  });

  it('36. GalaxyBackground source includes staggered star emergence and blue transition without supernova explosion', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const ambientCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/AmbientEffects.tsx'), 'utf-8');
    expect(ambientCode).toContain("const [skyPhase, setSkyPhase] = useState<'black' | 'stars' | 'blue'>('black')");
    expect(ambientCode).toContain('appearDelay');
    expect(ambientCode).toContain('isBlueSkyActive');
  });
});

describe('Planetary Systems, Physics 10-12 Curriculum & Image-Guided Sim (16 tests)', () => {
  it('37. resolvePhysicsSimType prioritizes explicit type and never hijacks incline/free-fall titles with "quỹ đạo" into orbit', () => {
    expect(resolvePhysicsSimType('incline', 'Mô phỏng trượt dốc và rơi tự do (quỹ đạo)')).toBe('incline');
    expect(resolvePhysicsSimType(undefined, 'Mô phỏng trượt dốc và rơi tự do để quan sát quỹ đạo')).toBe('incline');
    expect(resolvePhysicsSimType('free_fall', 'Rơi tự do và quỹ đạo rơi')).toBe('free_fall');
    expect(resolvePhysicsSimType('pulley', 'Hệ ròng rọc m1 m2')).toBe('pulley');
  });

  it('38. parses incline sliding + post-ramp free fall config with context-aware defaults', () => {
    const cfg = parsePhysicsSimConfig('{"type":"incline","title":"Trượt dốc rơi tự do","sourceImage":"attach://img_1","params":{"angleDeg":30,"frictionMu":0.15,"slopeLength":8,"dropHeight":5}}');
    expect(cfg.type).toBe('incline');
    expect(cfg.params.v0).toBe(0);
    expect(cfg.params.angleDeg).toBe(30);
    expect(cfg.params.frictionMu).toBeCloseTo(0.15, 4);
    expect(cfg.params.dropHeight).toBe(5);
    expect(cfg.sourceImage).toBe('attach://img_1');
  });

  it('39. stepIncline follows Newtonian slope acceleration and transitions smoothly to free_fall after ramp edge', () => {
    let st = createInclineState({ angleDeg: 30, slopeLength: 6, dropHeight: 5, v0: 0 });
    expect(st.phase).toBe('on_slope');
    for (let i = 0; i < 120 && st.phase === 'on_slope'; i++) {
      st = stepIncline(st, { angleDeg: 30, gravity: 10, frictionMu: 0, slopeLength: 6, dropHeight: 5, restitution: 0 }, 0.02);
    }
    expect(st.phase).toBe('free_fall');
    for (let i = 0; i < 200 && st.phase === 'free_fall'; i++) {
      st = stepIncline(st, { angleDeg: 30, gravity: 10, frictionMu: 0, slopeLength: 6, dropHeight: 5, restitution: 0 }, 0.02);
    }
    expect(st.y).toBe(0);
    expect(st.x).toBeGreaterThan(6 * Math.cos(Math.PI / 6));
  });

  it('40. stepIncline stays stopped when static friction >= tan(alpha)', () => {
    let st = createInclineState({ angleDeg: 20, slopeLength: 8, dropHeight: 0, v0: 0 });
    // tan(20°) ≈ 0.364 < mu = 0.5
    st = stepIncline(st, { angleDeg: 20, gravity: 9.81, frictionMu: 0.5, slopeLength: 8, dropHeight: 0 }, 0.02);
    expect(st.phase).toBe('stopped');
    expect(st.vs).toBe(0);
  });

  it('41. stepFreeFall matches analytical vacuum drop and air-drag sphere lags behind vacuum', () => {
    let st = createFreeFallState(45, 0);
    for (let i = 0; i < 100; i++) {
      st = stepFreeFall(st, { gravity: 10, drag: 0.08, restitution: 0 }, 0.02);
    }
    // t = 2.0s -> yVac = 45 - 0.5*10*4 = 25m
    expect(st.t).toBeCloseTo(2.0, 4);
    expect(st.yVac).toBeCloseTo(25, 1);
    expect(st.yAir).toBeGreaterThan(st.yVac);
  });

  it('42. computePulleyDynamics and stepPulley solve exact Atwood acceleration and tension', () => {
    const dyn = computePulleyDynamics({ mode: 'atwood', m1: 2, m2: 6, angleDeg: 30, frictionMu: 0, gravity: 10 });
    expect(dyn.a).toBeCloseTo(5.0, 4);
    expect(dyn.tensionN).toBeCloseTo(30.0, 4);

    let pst = { disp: 0, v: 0, a: 0, tensionN: 0, t: 0, stopped: false };
    pst = stepPulley(pst, { mode: 'atwood', m1: 2, m2: 6, angleDeg: 30, frictionMu: 0, gravity: 10 }, 0.02);
    expect(pst.disp).toBeGreaterThan(0);
    expect(pst.v).toBeGreaterThan(0);
  });

  it('43. supports deep zoom bounds from 0.25x up to 8.0x and initial height h0 clamping', () => {
    const zoomed = parsePhysicsSimConfig('{"type":"blackhole","params":{"zoom":8.0}}');
    expect(zoomed.params.zoom).toBe(8.0);
    const overZoom = parsePhysicsSimConfig('{"type":"blackhole","params":{"zoom":99}}');
    expect(overZoom.params.zoom).toBe(8.0);
    const underZoom = parsePhysicsSimConfig('{"type":"blackhole","params":{"zoom":0.05}}');
    expect(underZoom.params.zoom).toBe(0.25);
    const cliffProj = parsePhysicsSimConfig('{"type":"projectile","params":{"v0":15,"angleDeg":0,"h0":45}}');
    expect(cliffProj.type).toBe('projectile');
    expect(cliffProj.params.angleDeg).toBe(0);
    expect(cliffProj.params.h0).toBe(45);
  });

  it('44. creates planetary presets (solar, earth_moon, binary) with valid initial orbital speeds', () => {
    const solar = createSolarSystemBodies('solar');
    expect(solar.length).toBe(7);
    expect(solar[0].name).toBe('Mặt Trời');
    const earthMoon = createSolarSystemBodies('earth_moon');
    expect(earthMoon.length).toBe(3);
    const binary = createSolarSystemBodies('binary');
    expect(binary.length).toBe(3);
    expect(Math.hypot(binary[0].vy, binary[1].vy)).toBeGreaterThan(0);
  });

  it('45. ideal gas step scales RMS velocity and pressure with temperature', () => {
    const cold = createIdealGasParticles(30, 200, { width: 400, height: 300 });
    const hot = createIdealGasParticles(30, 800, { width: 400, height: 300 });
    const resCold = stepIdealGas(cold, { minX: 10, maxX: 390, minY: 10, maxY: 290 }, 200, 0.016);
    const resHot = stepIdealGas(hot, { minX: 10, maxX: 390, minY: 10, maxY: 290 }, 800, 0.016);
    expect(resHot.vRms).toBeGreaterThan(resCold.vRms * 1.5);
    expect(resHot.pressureMetric).toBeGreaterThan(resCold.pressureMetric * 2.5);
  });

  it('46. electric field and Lorentz force deflect +q and -q charges oppositely', () => {
    const sources = [{ id: 1, x: 200, y: 150, q: 1 }];
    const fieldRight = computeElectricFieldAt(260, 150, sources);
    expect(fieldRight.ex).toBeGreaterThan(0);

    const pPos = stepChargedParticle(
      { id: 1, x: 50, y: 150, vx: 120, vy: 0, q: 1, trail: [], alive: true },
      [],
      1.5,
      0.02,
      { width: 400, height: 300 }
    );
    const pNeg = stepChargedParticle(
      { id: 2, x: 50, y: 150, vx: 120, vy: 0, q: -1, trail: [], alive: true },
      [],
      1.5,
      0.02,
      { width: 400, height: 300 }
    );
    expect(pPos.vy).toBeLessThan(0);
    expect(pNeg.vy).toBeGreaterThan(0);
  });

  it('47. double-slit intensity peaks at central maximum and converts visible spectrum wavelengths', () => {
    expect(evaluateDoubleSlitIntensity(0, 550, 0.8)).toBeCloseTo(1.0, 4);
    expect(evaluateDoubleSlitIntensity(0.4, 550, 0.8)).toBeLessThan(0.9);
    expect(wavelengthNmToRgb(400)).toMatch(/^rgb\(/);
    expect(wavelengthNmToRgb(650)).toBe('rgb(255, 0, 0)');
  });

  it('48. radioactive decay follows exponential half-life law N0 * 2^(-t / T1/2)', () => {
    expect(computeExpectedRemaining(160, 4, 4)).toBeCloseTo(80, 4);
    expect(computeExpectedRemaining(160, 8, 4)).toBeCloseTo(40, 4);
    const sample = createRadioactiveSample(160);
    const after = stepRadioactiveDecay(sample, 1.0, 2.0, 2.0);
    const remaining = after.filter((a) => !a.decayed).length;
    expect(remaining).toBeLessThan(160);
  });

  it('49. routes sliding, free-fall, pulley, planetary, Physics 10-12 & image-to-physics prompts to PhysicsSimulationBox', () => {
    expect(classifyImplicitVisualIntent('mô phỏng trượt, rơi tự do').reason).toBe('explicit_physics_or_blackhole');
    expect(classifyImplicitVisualIntent('mô phỏng vật lý theo người dùng đưa ảnh và đúng vật lý vào').reason).toBe(
      'explicit_physics_or_blackhole'
    );
    expect(classifyImplicitVisualIntent('mô phỏng hệ mặt trời và các hành tinh').reason).toBe('explicit_physics_or_blackhole');
    expect(classifyImplicitVisualIntent('mô phỏng bài toán ròng rọc vật lý 10').reason).toBe('explicit_physics_or_blackhole');
    expect(classifyImplicitVisualIntent('mô phỏng giao thoa khe Y-âng vật lý 12').reason).toBe('explicit_physics_or_blackhole');
  });

  it('50. getSystemPrompt includes incline, free_fall, pulley, and image parameter extraction guidance', () => {
    const intent = classifyImplicitVisualIntent('mô phỏng trượt mặt phẳng nghiêng theo ảnh này');
    const prompt = getSystemPrompt(AIMode.FAST, Language.VIETNAMESE, '', '', false, 1, {
      userPrompt: 'mô phỏng trượt mặt phẳng nghiêng theo ảnh này',
      hasAttachments: true,
      visualIntent: intent,
    });
    expect(prompt).toContain('"incline"');
    expect(prompt).toContain('"free_fall"');
    expect(prompt).toContain('"pulley"');
    expect(prompt).toContain('sourceImage');
  });

  it('51. fileGenerator skips all physics simulation fence names including incline, free_fall, and pulley', () => {
    const md = [
      '```incline\n{"type":"incline","params":{"angleDeg":30}}\n```',
      '```free_fall\n{"type":"free_fall","params":{"h0":40}}\n```',
      '```pulley\n{"type":"pulley","pulleyMode":"atwood"}\n```',
    ].join('\n\n');
    expect(extractFilesFromMarkdown(md)).toHaveLength(0);
  });

  it('52. PhysicsSimulationBox includes BlackHoleLogo, vector toggle, sourceImage preview & 8x zoom controls', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const boxCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PhysicsSimulationBox.tsx'), 'utf-8');
    expect(boxCode).toContain('BlackHoleLogo');
    expect(boxCode).toContain('Vector lực');
    expect(boxCode).toContain('Ảnh đề');
    expect(boxCode).toContain('max="8.0"');
  });

  it('53. computeWellDepthAt & computeGravityGridMesh sink deeper with larger wellDepth scale', () => {
    const normalDepth = computeWellDepthAt(0, 0, 1.0, 0.9, 1.0);
    const deepDepth = computeWellDepthAt(0, 0, 1.0, 0.9, 2.2);
    expect(deepDepth).toBeLessThan(normalDepth * 1.8);

    const mesh = computeGravityGridMesh(8, 16, 1.0, 0.9, [], 2.0);
    expect(mesh).toHaveLength(81);
    const corner = mesh[0];
    const center = mesh[4 * 9 + 4];
    expect(center.yDepth).toBeLessThan(corner.yDepth);
  });

  it('54. gravitational redshift factor and stretched wavelength increase sharply near event horizon', () => {
    const farStretch = computeGravitationalRedshiftFactor(12, 1.5);
    const nearStretch = computeGravitationalRedshiftFactor(1.25, 1.5);
    expect(nearStretch).toBeGreaterThan(farStretch * 2);

    const farNm = computeStretchedLightWavelengthNm(12, 465, 1.5);
    const nearNm = computeStretchedLightWavelengthNm(1.2, 465, 1.5);
    expect(nearNm).toBeGreaterThan(farNm);
    expect(nearNm).toBeGreaterThanOrEqual(620);
  });

  it('55. parses Earth-on-grid and no-body light-stretch grid prompts into exact configs', () => {
    const earthGrid = parsePhysicsSimConfig('mô phỏng Trái Đất bẻ cong lưới không thời gian');
    expect(earthGrid.type).toBe('blackhole');
    expect(earthGrid.viewMode).toBe('grid');
    expect(earthGrid.gridBodyMode).toBe('earth');
    expect(earthGrid.gridStyle).toBe('classic');

    const pureStretch = parsePhysicsSimConfig('lưới không thời gian ẩn thiên thể mô phỏng ánh sáng bị kéo giãn');
    expect(pureStretch.type).toBe('blackhole');
    expect(pureStretch.viewMode).toBe('grid');
    expect(pureStretch.gridBodyMode).toBe('none');
    expect(pureStretch.lightStretch).toBe(true);
  });

  it('56. parses custom grid extent, depth, position offsets, and body scale/elevation bounds', () => {
    const cfg = parsePhysicsSimConfig(
      '{"type":"blackhole","viewMode":"grid","params":{"wellDepth":2.4,"gridExtent":22,"gridOffsetX":-3.5,"gridOffsetY":2.5,"bodyScale":0.45,"bodyElevation":1.2}}'
    );
    expect(cfg.params.wellDepth).toBe(2.4);
    expect(cfg.params.gridExtent).toBe(22);
    expect(cfg.params.gridOffsetX).toBe(-3.5);
    expect(cfg.params.gridOffsetY).toBe(2.5);
    expect(cfg.params.bodyScale).toBe(0.45);
    expect(cfg.params.bodyElevation).toBe(1.2);
  });

  it('57. earthRenderer defines real online NASA/Three.js/Wikimedia Earth texture URLs', () => {
    expect(EARTH_ONLINE_TEXTURE_URLS.length).toBeGreaterThanOrEqual(2);
    expect(EARTH_ONLINE_TEXTURE_URLS.some((u) => u.startsWith('https://'))).toBe(true);
  });

  it('58. PhysicsSimulationBox exposes Grid body modes, Light Stretch toggle, Grid Position sliders, and Reset to Normal', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const boxCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PhysicsSimulationBox.tsx'), 'utf-8');
    expect(boxCode).toContain('Ẩn thiên thể');
    expect(boxCode).toContain('Kéo giãn sáng');
    expect(boxCode).toContain('Về bình thường');
    expect(boxCode).toContain('Vị trí X');
    expect(boxCode).toContain('Độ lún');
    expect(boxCode).toContain('drawEarthSphere');
  });

  it('59. bar magnet and planetary magnetosphere dipole fields produce valid traceable field lines', () => {
    const fNearN = computeMagneticDipoleField(300 + 65, 160, 300, 160, 0, 1.0, 50);
    expect(fNearN.bx).toBeGreaterThan(0);

    const earthB = computePlanetaryMagnetosphereField(300, 160 - 60, 300, 160, -0.2, 1.0, 0.28);
    expect(Math.hypot(earthB.bx, earthB.by)).toBeGreaterThan(0);

    const line = traceMagneticFieldLine(
      345,
      152,
      (x, y) => computeMagneticDipoleField(x, y, 300, 160, 0, 1.0, 50),
      5,
      90,
      14,
      { x: 250, y: 160 }
    );
    expect(line.length).toBeGreaterThan(8);
  });

  it('60. eddy-current magnetic brake visibly slows falling magnet compared to free fall', () => {
    let st = createMagneticBrakeState(12);
    for (let i = 0; i < 60; i++) {
      st = stepMagneticBrake(st, { gravity: 9.81, magneticB: 1.5, mass: 1.0 }, 0.02);
    }
    expect(st.yFree).toBeLessThan(st.yBrake);
    expect(Math.abs(st.vyBrake)).toBeLessThan(Math.abs(st.vyFree));
    expect(st.eddyForceN).toBeGreaterThan(0);
  });

  it('61. Faraday electromagnetic induction generates non-zero EMF proportional to coil turns and velocity', () => {
    const emfSmall = computeFaradayInducedEmf(5, 1.0, 12, -18).emfVolts;
    const emfLarge = computeFaradayInducedEmf(10, 1.0, 24, -18).emfVolts;
    expect(Math.abs(emfLarge)).toBeGreaterThan(Math.abs(emfSmall));
    expect(computeFaradayInducedEmf(10, 1.0, 0, -18).emfVolts).toBeCloseTo(0, 6);
  });

  it('62. nuclear fission U-235 chain reaction splits nuclei and releases ~200 MeV energy per fission', () => {
    let st = createFissionState(4, 3, 560, 300);
    const target = st.nuclei[0];
    st = injectThermalNeutron(st, target.x - 10, target.y);
    for (let i = 0; i < 40; i++) {
      st = stepNuclearFission(st, { controlRods: 0.0, width: 560, height: 300, deterministicSplitCount: 3 }, 0.016);
    }
    expect(st.fissionCount).toBeGreaterThanOrEqual(1);
    expect(st.energyMeV).toBeGreaterThanOrEqual(200);
  });

  it('63. nuclear fusion probability & reaction yield grow with plasma temperature (D-T tokamak)', () => {
    let cold = createFusionState(24, 20, 520, 300);
    let hot = createFusionState(24, 240, 520, 300);
    cold = stepNuclearFusion(cold, { plasmaTempMK: 20, width: 520, height: 300 }, 0.02);
    hot = stepNuclearFusion(hot, { plasmaTempMK: 240, width: 520, height: 300 }, 0.02);
    expect(hot.tunnelProb).toBeGreaterThan(cold.tunnelProb * 3);
  });

  it('64. quantum tunneling transmission T decreases with thicker/higher barriers and wavepacket stays normalized', () => {
    const tThin = computeQuantumTunnelingTransmission(4.0, 7.0, 0.2);
    const tThick = computeQuantumTunnelingTransmission(4.0, 7.0, 0.9);
    expect(tThin).toBeGreaterThan(tThick);
    expect(tThin).toBeGreaterThan(0);
    expect(tThin).toBeLessThan(1);

    const wp = evaluateQuantumWavepacket(0.25, 1.2, 4.0, 7.0, 0.4);
    expect(Number.isFinite(wp.probDensity)).toBe(true);
    expect(wp.probDensity).toBeGreaterThanOrEqual(0);
  });

  it('65. Bohr atom computes exact -13.6/n^2 eV levels and Balmer H-alpha transition (3->2 ~ 656 nm)', () => {
    expect(computeBohrLevelEnergyEv(1)).toBeCloseTo(-13.6, 2);
    expect(computeBohrLevelEnergyEv(2)).toBeCloseTo(-3.4, 2);
    const hAlpha = computeBohrTransitionPhoton(3, 2);
    expect(hAlpha.emission).toBe(true);
    expect(hAlpha.wavelengthNm).toBeCloseTo(656, 0);
    expect(hAlpha.seriesName).toContain('Balmer');
  });

  it('66. Uranium-235 configuration has exact 92 protons, 143 neutrons, and 7 shells [2,8,18,32,21,9,2]', () => {
    expect(URANIUM_235_CONFIG.protons).toBe(92);
    expect(URANIUM_235_CONFIG.neutrons).toBe(143);
    expect(URANIUM_235_CONFIG.massNumber).toBe(235);
    expect(URANIUM_235_CONFIG.shells).toEqual([2, 8, 18, 32, 21, 9, 2]);
    expect(URANIUM_235_CONFIG.shells.reduce((a, b) => a + b, 0)).toBe(92);

    const nucleons = generateNucleonClusterPositions(92, 143, 18);
    expect(nucleons.length).toBeGreaterThanOrEqual(84);
    expect(nucleons.some((n) => n.isProton)).toBe(true);
    expect(nucleons.some((n) => !n.isProton)).toBe(true);
  });

  it('67. special relativity time dilation & length contraction follow exact Lorentz gamma factor', () => {
    const rel = computeRelativisticSlowdown(10, 0.8);
    expect(rel.gamma).toBeCloseTo(1 / 0.6, 4);
    expect(rel.properTimeSec).toBeCloseTo(6.0, 4);
    expect(rel.contractedLengthRatio).toBeCloseTo(0.6, 4);
  });

  it('68. Newton Law I maintains constant velocity when frictionMu = 0 (inertia)', () => {
    let st = createNewtonLawsState(1, 6);
    const vInit = st.vx;
    for (let i = 0; i < 40; i++) {
      st = stepNewtonLaws(st, { law: 1, mass: 2, mass2: 4, appliedForceN: 0, frictionMu: 0, gravity: 9.81 }, 0.02);
    }
    expect(st.ax).toBe(0);
    expect(st.vx).toBeCloseTo(vInit, 5);
  });

  it('69. Newton Law II computes exact F_net = m * a acceleration with friction', () => {
    let st = createNewtonLawsState(2, 0);
    st = stepNewtonLaws(st, { law: 2, mass: 4, mass2: 4, appliedForceN: 20, frictionMu: 0, gravity: 10 }, 0.02);
    expect(st.fNetN).toBeCloseTo(20, 4);
    expect(st.ax).toBeCloseTo(5.0, 4);
    expect(st.vx).toBeCloseTo(5.0 * 0.02, 4);
  });

  it('70. Newton Law III satisfies equal & opposite action-reaction F12 = -F21 and momentum conservation', () => {
    let st = createNewtonLawsState(3, 0);
    for (let i = 0; i < 25; i++) {
      st = stepNewtonLaws(st, { law: 3, mass: 2, mass2: 6, appliedForceN: 24, frictionMu: 0, gravity: 9.81 }, 0.02);
    }
    expect(st.actionForceN).toBeGreaterThan(0);
    expect(Math.abs(2 * st.a1 + 6 * st.a2)).toBeCloseTo(0, 4);
    expect(2 * st.v1 + 6 * st.v2).toBeCloseTo(0, 4);
  });

  it('71. stepFreeFall boosts downward acceleration when appliedForceN > 0 pushes downward', () => {
    let plain = createFreeFallState(50, 0);
    let boosted = createFreeFallState(50, 0);
    for (let i = 0; i < 25; i++) {
      plain = stepFreeFall(plain, { gravity: 9.81, drag: 0.01, appliedForceN: 0, mass: 2 }, 0.02);
      boosted = stepFreeFall(boosted, { gravity: 9.81, drag: 0.01, appliedForceN: 30, mass: 2 }, 0.02);
    }
    expect(boosted.yVac).toBeLessThan(plain.yVac);
    expect(Math.abs(boosted.vyVac)).toBeGreaterThan(Math.abs(plain.vyVac));
  });

  it('72. stepIncline external push force appliedForceN accelerates sliding along ramp', () => {
    let normal = createInclineState({ angleDeg: 25, slopeLength: 10, dropHeight: 0, v0: 0 });
    let pushed = createInclineState({ angleDeg: 25, slopeLength: 10, dropHeight: 0, v0: 0 });
    for (let i = 0; i < 20; i++) {
      normal = stepIncline(normal, { angleDeg: 25, gravity: 9.81, frictionMu: 0.1, slopeLength: 10, dropHeight: 0, appliedForceN: 0, mass: 2 }, 0.02);
      pushed = stepIncline(pushed, { angleDeg: 25, gravity: 9.81, frictionMu: 0.1, slopeLength: 10, dropHeight: 0, appliedForceN: 20, mass: 2 }, 0.02);
    }
    expect(pushed.s).toBeGreaterThan(normal.s);
  });

  it('73. resolves magnet (including typo năm trâm), uranium atom, Newton laws & boosted free-fall prompts', () => {
    expect(resolvePhysicsSimType('vẽ năm trâm và đường sức từ')).toBe('magnetic_field');
    expect(resolvePhysicsSimType('mô phỏng từ trường trái đất thật')).toBe('magnetic_field');
    expect(resolvePhysicsSimType('làm chậm vật rơi bằng phanh từ')).toBe('electromagnetic_induction');
    expect(resolvePhysicsSimType('mô phỏng phân hạch hạt nhân U-235')).toBe('nuclear_fission');
    expect(resolvePhysicsSimType('mô phỏng nguyên tử uranium')).toBe('bohr_atom');
    expect(resolvePhysicsSimType('mô phỏng 3 định luật newton lực và gia tốc')).toBe('newton_laws');
    expect(resolvePhysicsSimType('tăng tốc rơi và lực đẩy khi rơi tự do')).toBe('free_fall');

    const uCfg = parsePhysicsSimConfig('vẽ nguyên tử uranium U-235');
    expect(uCfg.type).toBe('bohr_atom');
    expect(uCfg.atomPreset).toBe('uranium');

    const earthMag = parsePhysicsSimConfig('hiện từ trường hành tinh trái đất thật');
    expect(earthMag.type).toBe('magnetic_field');
    expect(earthMag.magnetMode).toBe('earth');
  });

  it('74. neuralBridge classifies magnet, fission, uranium, quantum & Newton laws prompts to physics UI without code', () => {
    expect(classifyImplicitVisualIntent('vẽ năm trâm ra và đường sức từ').reason).toBe('explicit_physics_or_blackhole');
    expect(classifyImplicitVisualIntent('vẽ nguyên tử uranium đúng vào').reason).toBe('explicit_physics_or_blackhole');
    expect(classifyImplicitVisualIntent('mô phỏng các định luật newton và lực').reason).toBe('explicit_physics_or_blackhole');
    expect(classifyImplicitVisualIntent('mô phỏng phân hạch hạt nhân và nhiệt hạch').reason).toBe('explicit_physics_or_blackhole');
  });

  it('75. fileGenerator skips new physics fence names (magnetic_field, uranium, newton_laws, fission, fusion)', () => {
    const md = [
      '```magnetic_field\n{"type":"magnetic_field","magnetMode":"earth"}\n```',
      '```uranium\n{"type":"bohr_atom","atomPreset":"uranium"}\n```',
      '```newton_laws\n{"type":"newton_laws","newtonLaw":2}\n```',
      '```nuclear_fission\n{"type":"nuclear_fission"}\n```',
    ].join('\n\n');
    expect(extractFilesFromMarkdown(md)).toHaveLength(0);
  });

  it('76. PhysicsSimulationBox contains mouse wheel zoom, Uranium U-235, Newton laws, Chạy test, top Làm lại từ đầu & bottom Reset cài đặt', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const boxCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PhysicsSimulationBox.tsx'), 'utf-8');
    expect(boxCode).toContain('Chạy test');
    expect(boxCode).toContain('0.25× Chậm');
    expect(boxCode).toContain('Reset cài đặt');
    expect(boxCode).toContain('Làm lại từ đầu');
    expect(boxCode).toContain('Uranium U-235');
    expect(boxCode).toContain('Định luật I (Quán tính)');
    expect(boxCode).toContain('addEventListener(\'wheel\'');
    expect(PHYSICS_CATALOG.some((c) => c.id === 'newton_laws')).toBe(true);
  });

  it('77. createFissionState spawns 72 dense Uranium nuclei (12x6) with generation=0 and 92p/143n', () => {
    const st = createFissionState();
    expect(st.initialCount).toBe(72);
    expect(st.nuclei.length).toBe(72);
    expect(st.nuclei.every((n) => n.generation === 0 && n.protons === 92 && n.neutrons === 143)).toBe(true);
    expect(st.neutrons.length).toBeGreaterThanOrEqual(2);
  });

  it('78. recursive nuclear fission splits daughter fragments again (gen 0 -> gen 1 -> gen 2 -> gen 3)', () => {
    let st = createFissionState(3, 2, 400, 260);
    const parent = st.nuclei[0];
    // Strike generation 0 nucleus directly
    st = {
      ...st,
      neutrons: [{ id: 9001, x: parent.x - 1, y: parent.y, vx: 120, vy: 0, alive: true }],
    };
    st = stepNuclearFission(st, { controlRods: 0, width: 400, height: 260, deterministicSplitCount: 0 }, 0.01);
    expect(st.fissionCount).toBe(1);
    const gen1List = st.nuclei.filter((n) => n.generation === 1);
    expect(gen1List.length).toBe(2);
    expect(gen1List.every((d) => d.cooldown > 0)).toBe(true);

    // Wait out cooldown so gen-1 fragment becomes splittable again
    for (let i = 0; i < 15; i++) {
      st = stepNuclearFission(st, { controlRods: 0, width: 400, height: 260 }, 0.02);
    }
    const targetGen1 = st.nuclei.find((n) => n.generation === 1)!;
    expect(targetGen1.cooldown).toBe(0);

    st = {
      ...st,
      neutrons: [{ id: 9002, x: targetGen1.x - 1, y: targetGen1.y, vx: 120, vy: 0, alive: true }],
    };
    st = stepNuclearFission(st, { controlRods: 0, width: 400, height: 260, deterministicSplitCount: 0 }, 0.01);
    expect(st.fissionCount).toBe(2);
    const gen2List = st.nuclei.filter((n) => n.generation === 2);
    expect(gen2List.length).toBe(2);
    expect(gen2List[0].protons).toBeLessThan(targetGen1.protons);
    expect(st.energyMeV).toBeGreaterThanOrEqual(285);
  });

  it('79. nuclear fission caps active nuclei and neutrons so performance stays bounded without lag', () => {
    let st = createFissionState(12, 14, 600, 320); // > 148 cap check
    st = {
      ...st,
      nuclei: st.nuclei.slice(0, 148),
      neutrons: Array.from({ length: 90 }, (_, i) => ({
        id: 8000 + i,
        x: 50 + (i % 10) * 40,
        y: 50 + Math.floor(i / 10) * 20,
        vx: 150,
        vy: 30,
        alive: true,
      })),
    };
    st = stepNuclearFission(st, { controlRods: 0, width: 600, height: 320 }, 0.02);
    expect(st.neutrons.length).toBeLessThanOrEqual(68);
    expect(st.nuclei.length).toBeLessThanOrEqual(150);
  });

  it('80. LHC particle accelerator accelerates counter-rotating beams and computes Lorentz gamma & beta', () => {
    let st = createAcceleratorState('lhc');
    const e0 = st.energyGeV;
    for (let i = 0; i < 40; i++) {
      st = stepParticleAccelerator(
        st,
        { mode: 'lhc', magneticB: 2.0, rfVoltageMV: 140, width: 560, height: 320, autoCollide: false },
        0.025
      );
    }
    expect(st.energyGeV).toBeGreaterThan(e0);
    expect(st.gamma).toBeGreaterThan(400);
    expect(st.beta).toBeGreaterThan(0.999);
    expect(st.beta).toBeLessThan(1.0);
  });

  it('81. Cyclotron Dees mode spirals particle radius outward with RF acceleration and B-field', () => {
    let st = createAcceleratorState('cyclotron');
    const r0 = st.cyclotronRadiusPx;
    const e0 = st.energyGeV;
    for (let i = 0; i < 90; i++) {
      st = stepParticleAccelerator(
        st,
        { mode: 'cyclotron', magneticB: 1.4, rfVoltageMV: 120, width: 560, height: 320 },
        0.025
      );
    }
    expect(st.cyclotronAngle).toBeGreaterThan(Math.PI * 2);
    expect(st.energyGeV).toBeGreaterThan(e0);
    expect(st.cyclotronRadiusPx).toBeGreaterThan(r0);
  });

  it('82. triggerBeamCollision produces curved secondary detector tracks under B-field', () => {
    let st = createAcceleratorState('lhc');
    st = triggerBeamCollision(st, 235, 65, 6.8);
    expect(st.collisionCount).toBe(1);
    expect(st.tracks.length).toBe(14);
    expect(st.flashes[0].label).toContain('TeV');
    const prevVx = st.tracks[0].vx;
    st = stepParticleAccelerator(
      st,
      { mode: 'lhc', magneticB: 1.8, rfVoltageMV: 80, width: 560, height: 320, autoCollide: false },
      0.025
    );
    expect(st.tracks[0].trail.length).toBe(2);
    if (st.tracks[0].charge !== 0) {
      expect(st.tracks[0].vx).not.toBeCloseTo(prevVx, 5);
    }
  });

  it('83. PHYSICS_THEOREMS_100 contains exactly 100 distinct quantum & modern physics theorems with formulas', () => {
    expect(PHYSICS_THEOREMS_100.length).toBe(100);
    const ids = PHYSICS_THEOREMS_100.map((t) => t.id);
    expect(new Set(ids).size).toBe(100);
    expect(ids[0]).toBe(1);
    expect(ids[99]).toBe(100);

    const domains = new Set(PHYSICS_THEOREMS_100.map((t) => t.domain));
    expect(domains.has('Lượng tử')).toBe(true);
    expect(domains.has('Hạt & Hạt nhân')).toBe(true);
    expect(domains.has('Tương đối & Hố đen')).toBe(true);
    expect(domains.has('Điện từ & Quang')).toBe(true);
    expect(domains.has('Cơ & Nhiệt')).toBe(true);

    const validSims = new Set(['blackhole', ...PHYSICS_CATALOG.map((c) => c.id)]);
    for (const th of PHYSICS_THEOREMS_100) {
      expect(th.name.trim().length).toBeGreaterThan(3);
      expect(th.formula.trim().length).toBeGreaterThan(2);
      expect(th.summary.trim().length).toBeGreaterThan(8);
      if (th.simType) expect(validSims.has(th.simType)).toBe(true);
    }
  });

  it('84. resolves particle accelerator (LHC & Cyclotron) and 100 theorems prompts accurately', () => {
    expect(resolvePhysicsSimType('mô phỏng máy gia tốc hạt LHC CERN')).toBe('particle_accelerator');
    expect(resolvePhysicsSimType('mô phỏng cyclotron gia tốc hạt')).toBe('particle_accelerator');
    expect(isPhysicsOrBlackHolePrompt('mô phỏng gia tốc hạt và 100 định lí lượng tử')).toBe(true);

    const cyc = parsePhysicsSimConfig('mô phỏng máy gia tốc cyclotron');
    expect(cyc.type).toBe('particle_accelerator');
    expect(cyc.acceleratorMode).toBe('cyclotron');

    const thCfg = parsePhysicsSimConfig('xem 100 định lí mới về lượng tử và vật lí');
    expect(thCfg.showTheorems).toBe(true);
  });

  it('85. neuralBridge & fileGenerator handle particle_accelerator and theorems fences cleanly', () => {
    expect(classifyImplicitVisualIntent('mô phỏng gia tốc hạt LHC').reason).toBe('explicit_physics_or_blackhole');
    expect(classifyImplicitVisualIntent('cho xem 100 định lí mới về lượng tử vật lí').reason).toBe('explicit_physics_or_blackhole');

    const md = [
      '```particle_accelerator\n{"type":"particle_accelerator","acceleratorMode":"lhc"}\n```',
      '```cyclotron\n{"type":"particle_accelerator","acceleratorMode":"cyclotron"}\n```',
      '```quantum_theorems\n{"type":"quantum_tunneling","showTheorems":true}\n```',
    ].join('\n\n');
    expect(extractFilesFromMarkdown(md)).toHaveLength(0);

    const sysPrompt = getSystemPrompt(AIMode.FAST, Language.VIETNAMESE, '', '', false, 1, {
      userPrompt: 'mô phỏng gia tốc hạt',
      visualIntent: classifyImplicitVisualIntent('mô phỏng gia tốc hạt'),
    });
    expect(sysPrompt).toContain('particle_accelerator');
  });

  it('86. PhysicsSimulationBox implements nucleon sprite caching, removes U-235 canvas text, and renders accelerator + 100 Định lí UI', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const boxCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PhysicsSimulationBox.tsx'), 'utf-8');
    expect(boxCode).toContain('nucleonSpriteCacheRef');
    expect(boxCode).not.toContain("fillText('U-235'");
    expect(boxCode).toContain("cur.simType === 'particle_accelerator'");
    expect(boxCode).toContain('+ Va chạm hạt');
    expect(boxCode).toContain('100 Định lí');
    expect(boxCode).toContain('LHC Collider (13.6 TeV)');
    expect(boxCode).toContain('Cyclotron Dees (Xoắn ốc)');
    expect(PHYSICS_CATALOG.some((c) => c.id === 'particle_accelerator')).toBe(true);
  });

  it('87. Nano Banana AI (ImageGenerator, nano_banana, /api/generate-image, imageGen) is completely removed', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    expect(fs.existsSync(path.resolve(process.cwd(), 'src/components/ImageGenerator.tsx'))).toBe(false);
    const mdRenderer = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MarkdownRenderer.tsx'), 'utf-8');
    const apiApp = fs.readFileSync(path.resolve(process.cwd(), 'api/_app.ts'), 'utf-8');
    expect(mdRenderer).not.toContain('ImageGenerator');
    expect(mdRenderer).not.toContain('Nano Banana');
    expect(mdRenderer).not.toContain('nano_banana');
    expect(apiApp).not.toContain('/api/generate-image');
    const sysPrompt = getSystemPrompt(AIMode.FAST, Language.VIETNAMESE, '', '', false, 1, {
      userPrompt: 'vẽ biểu đồ hoạt động của CPU',
      visualIntent: classifyImplicitVisualIntent('vẽ biểu đồ hoạt động của CPU'),
    });
    expect(sysPrompt).not.toMatch(/nano[\s_-]*banana/i);
    expect(sysPrompt).toContain('dalle.text2im');
  });

  it('88. operational/activity diagram requests classify to preferChart & preferFlowchart and never get hijacked by 3D/plain QA', () => {
    const prompts = [
      'vẽ biểu đồ hoạt động của CPU',
      'vẽ cái biểu đồ hoạt động của động cơ 4 kỳ',
      'vẽ sơ đồ hoạt động của hệ thống thanh toán',
      'biểu đồ hoạt động của lò phản ứng hạt nhân',
      'vẽ quy trình hoạt động của quang hợp',
    ];
    for (const p of prompts) {
      const intent = classifyImplicitVisualIntent(p);
      expect(intent.preferChart).toBe(true);
      expect(intent.preferFlowchart).toBe(true);
      expect(intent.preferModel3D).toBe(false);
      expect(intent.suppressVisuals).toBe(false);
    }
  });

  it('89. chartData normalizes activity/workflow/bieu_do_hoat_dong types to flowchart and fileGenerator skips flowchart/diagram fences', () => {
    expect(normalizeChartType('activity')).toBe('flowchart');
    expect(normalizeChartType('activity_diagram')).toBe('flowchart');
    expect(normalizeChartType('workflow')).toBe('flowchart');
    expect(normalizeChartType('bieu_do_hoat_dong')).toBe('flowchart');
    expect(normalizeChartType('co_che_hoat_dong')).toBe('flowchart');

    const md = [
      '```flowchart\n{"type":"flowchart","nodes":[{"id":"a","label":"Start"}]}\n```',
      '```diagram\n{"type":"activity","nodes":[{"id":"b","label":"Run"}]}\n```',
    ].join('\n\n');
    expect(extractFilesFromMarkdown(md)).toHaveLength(0);
  });
});

describe('100 Real Testable Theorems, Corrected Magnetic Fields & Bundle Speed (30 tests)', () => {
  it('90. runAll100TheoremSelfTests executes every single theorem #1..#100 and passes 100/100', () => {
    const report = runAll100TheoremSelfTests();
    expect(report.total).toBe(100);
    expect(report.failedIds).toEqual([]);
    expect(report.passed).toBe(100);
    expect(report.results).toHaveLength(100);
  });

  it('91. getTheoremExperimentSpec returns valid bounds and finite defaults for all 100 theorems', () => {
    for (let id = 1; id <= 100; id++) {
      const spec = getTheoremExperimentSpec(id);
      expect(spec.theorem.id).toBe(id);
      expect(spec.paramAMin).toBeLessThan(spec.paramAMax);
      expect(spec.paramBMin).toBeLessThan(spec.paramBMax);
      expect(spec.paramADefault).toBeGreaterThanOrEqual(spec.paramAMin);
      expect(spec.paramADefault).toBeLessThanOrEqual(spec.paramAMax);
      expect(spec.paramBDefault).toBeGreaterThanOrEqual(spec.paramBMin);
      expect(spec.paramBDefault).toBeLessThanOrEqual(spec.paramBMax);
    }
  });

  it('92. Bell CHSH (#13) violates classical bound |S| > 2 at optimal 22.5° and approaches 2√2 ≈ 2.828', () => {
    const ev = evaluateTheoremExperiment(13, 22.5, 1.0, 0);
    expect(ev.passed).toBe(true);
    expect(ev.scalarA).toBeGreaterThan(2.8);
    expect(ev.scalarA).toBeLessThanOrEqual(2 * Math.SQRT2 + 1e-6);
    expect(ev.metricText).toContain('Vi phạm Bell');
  });

  it('93. Bell CHSH (#13) stays within classical limit |S| ≤ 2 when entanglement visibility drops to 0.5', () => {
    const ev = evaluateTheoremExperiment(13, 22.5, 0.5, 0);
    expect(ev.passed).toBe(true);
    expect(ev.scalarA).toBeLessThanOrEqual(2.0);
    expect(ev.metricText).toContain('Trong giới hạn cổ điển');
  });

  it('94. Heisenberg Uncertainty (#3, #4, #16) enforces Δx·Δp ≥ 0.5 ℏ across all Δx and α', () => {
    for (const dx of [0.2, 0.8, 2.5]) {
      for (const alpha of [1.0, 1.5, 2.5]) {
        const ev = evaluateTheoremExperiment(3, dx, alpha, 0);
        expect(ev.passed).toBe(true);
        expect(ev.scalarA).toBeGreaterThanOrEqual(0.5 - 1e-9);
      }
    }
  });

  it('95. Quantum Zeno Effect (#21) freezes state decay as measurement count N increases from 1 to 60', () => {
    const lowN = evaluateTheoremExperiment(21, 1, 1.8, 0);
    const highN = evaluateTheoremExperiment(21, 60, 1.8, 0);
    expect(lowN.passed).toBe(true);
    expect(highN.passed).toBe(true);
    expect(highN.scalarA).toBeGreaterThan(lowN.scalarA);
    expect(highN.scalarA).toBeGreaterThan(0.95);
  });

  it('96. No-Cloning & No-Deleting (#11, #12, #14, #15, #30) strictly bound universal cloning fidelity < 1', () => {
    for (const id of [11, 12, 14, 15, 30]) {
      const ev = evaluateTheoremExperiment(id, 45, 30, 0.5);
      expect(ev.passed).toBe(true);
      expect(ev.scalarA).toBeLessThan(1.0);
    }
  });

  it('97. Aharonov-Bohm (#29) computes Δφ_AB = π rad at Φ = 0.5 Φ₀ and destructive interference contrast = 0', () => {
    const ev = evaluateTheoremExperiment(29, 0.5, 0.2, 0);
    expect(ev.passed).toBe(true);
    expect(ev.scalarA).toBeCloseTo(Math.PI, 4);
    expect(ev.metricText).toContain('Δφ_AB = 1.00π');
  });

  it('98. Berry Geometric Phase (#20) computes γ = −π(1 − cos θ) correctly for θ = 90°', () => {
    const ev = evaluateTheoremExperiment(20, 90, 0.1, 0);
    expect(ev.passed).toBe(true);
    expect(ev.scalarA).toBeCloseTo(-Math.PI, 4);
  });

  it('99. Quantum Tunneling (#22, #26, #44) strictly conserves probability T + R = 1', () => {
    for (const E of [2.0, 5.0, 9.0]) {
      const ev = evaluateTheoremExperiment(22, E, 7.5, 0.4);
      expect(ev.passed).toBe(true);
      expect(ev.scalarA + ev.scalarB).toBeCloseTo(1.0, 8);
    }
  });

  it('100. TDSE Wavepacket (#1, #8, #10, #25, #48) produces smooth 64-sample normalized curves', () => {
    for (const id of [1, 8, 10, 25, 48]) {
      const ev = evaluateTheoremExperiment(id, 1.2, 3.2, 1.0);
      expect(ev.passed).toBe(true);
      expect(ev.curveA).toHaveLength(64);
      expect(ev.curveB).toHaveLength(64);
      expect(ev.curveA.every((v) => Number.isFinite(v))).toBe(true);
    }
  });

  it('101. Stationary Schrödinger & Eigenstates (#2, #9, #17, #18, #27, #33) scale E_n ∝ n²', () => {
    const n1 = evaluateTheoremExperiment(2, 1, 1.4, 0);
    const n3 = evaluateTheoremExperiment(2, 3, 1.4, 0);
    expect(n1.passed).toBe(true);
    expect(n3.passed).toBe(true);
    expect(n3.scalarA / n1.scalarA).toBeCloseTo(9.0, 4);
  });

  it('102. Compton Scattering (#54) produces Δλ = λ_C (2.426 pm) at θ = 90° and 2λ_C at θ = 180°', () => {
    const ev90 = evaluateTheoremExperiment(54, 90, 1.0, 0);
    const ev180 = evaluateTheoremExperiment(54, 180, 1.0, 0);
    expect(ev90.scalarA).toBeCloseTo(2.426, 3);
    expect(ev180.scalarA).toBeCloseTo(4.852, 3);
  });

  it('103. Photoelectric Effect (#7) accurately distinguishes below-threshold vs above-threshold hν', () => {
    const below = evaluateTheoremExperiment(7, 1.5, 2.2, 0);
    const above = evaluateTheoremExperiment(7, 4.0, 2.2, 0);
    expect(below.scalarA).toBeLessThan(0);
    expect(below.metricText).toContain('Không bật electron');
    expect(above.scalarA).toBeCloseTo(1.8, 4);
    expect(above.metricText).toContain('Quang điện xảy ra');
  });

  it('104. QCD Asymptotic Freedom (#36, #37) verifies α_s decreases as energy Q increases from 5 to 180 GeV', () => {
    const lowQ = evaluateTheoremExperiment(36, 5, 0.8, 0);
    const highQ = evaluateTheoremExperiment(36, 180, 0.8, 0);
    expect(lowQ.passed).toBe(true);
    expect(highQ.passed).toBe(true);
    expect(highQ.scalarA).toBeLessThan(lowQ.scalarA);
  });

  it('105. Higgs Mechanism (#34, #35) yields nonzero VEV when μ² > 0 and symmetric v = 0 when μ² ≤ 0', () => {
    const unbroken = evaluateTheoremExperiment(35, -1.0, 0.6, 0);
    const broken = evaluateTheoremExperiment(35, 1.5, 0.6, 0);
    expect(unbroken.scalarA).toBe(0);
    expect(broken.scalarA).toBeCloseTo(Math.sqrt(1.5 / 0.6), 4);
  });

  it('106. Bethe-Weizsäcker Liquid Drop (#43, #47) peaks around Fe-56 (~8.7-8.8 MeV/nucleon)', () => {
    const fe56 = evaluateTheoremExperiment(43, 56, 1.0, 0);
    const u238 = evaluateTheoremExperiment(43, 238, 1.0, 0);
    expect(fe56.passed).toBe(true);
    expect(fe56.scalarA).toBeGreaterThan(8.5);
    expect(fe56.scalarA).toBeGreaterThan(u238.scalarA);
  });

  it('107. Lawson Fusion Criterion (#45, #46) increases triple product n·T·τ_E linearly with plasma T', () => {
    const t50 = evaluateTheoremExperiment(45, 50, 1.0, 0);
    const t150 = evaluateTheoremExperiment(45, 150, 1.0, 0);
    expect(t150.scalarA).toBeGreaterThan(t50.scalarA * 2.5);
    expect(t150.scalarA).toBeGreaterThanOrEqual(3.0);
  });

  it('108. Relativistic Energy-Momentum (#57, #58, #59, #71) preserves √(E² − p²c²) = m₀ across β ∈ [0, 0.96]', () => {
    for (const beta of [0, 0.5, 0.85, 0.96]) {
      const ev = evaluateTheoremExperiment(57, beta, 2.5, 0);
      expect(ev.passed).toBe(true);
      expect(ev.scalarB).toBeCloseTo(2.5, 4);
    }
  });

  it('109. Black Hole Hawking Radiation (#62, #63, #65) satisfies T_H ∝ 1/M and R_s ∝ M', () => {
    const m5 = evaluateTheoremExperiment(62, 5, 0.5, 0);
    const m20 = evaluateTheoremExperiment(62, 20, 0.5, 0);
    expect(m20.scalarA / m5.scalarA).toBeCloseTo(4.0, 4);
    expect(m5.scalarB / m20.scalarB).toBeCloseTo(4.0, 4);
  });

  it('110. Kepler III (#72) enforces T²·M / a³ = 1.000000 for arbitrary orbits', () => {
    const ev = evaluateTheoremExperiment(72, 2.5, 1.8, 0);
    expect(ev.passed).toBe(true);
    expect(ev.scalarB).toBeCloseTo(1.0, 6);
  });

  it('111. Cherenkov Radiation (#53) emits cone cos θ = 1/(nβ) only when n·β > 1', () => {
    const below = evaluateTheoremExperiment(53, 0.6, 1.3, 0); // 0.78 < 1
    const above = evaluateTheoremExperiment(53, 0.9, 1.5, 0); // 1.35 > 1
    expect(below.metricText).toContain('Dưới ngưỡng');
    expect(above.metricText).toContain('Phát Cherenkov');
    expect(above.scalarB).toBeGreaterThan(35);
    expect(above.scalarB).toBeLessThan(50);
  });

  it('112. Liouville Phase-Space & KAM (#93, #94, #95) conserve det(J_phase) = 1.0', () => {
    const ev = evaluateTheoremExperiment(94, 0.4, 1.5, 0.5);
    expect(ev.passed).toBe(true);
    expect(ev.scalarA).toBeCloseTo(1.0, 9);
  });

  it('113. Second Law & Entropy (#97, #98, #99, #100) verify ΔS = ln(V₂/V₁) ≥ 0', () => {
    const ev = evaluateTheoremExperiment(98, 300, Math.E, 0);
    expect(ev.passed).toBe(true);
    expect(ev.scalarA).toBeCloseTo(1.0, 4);
  });

  it('114. Bar Magnet field lines seeded symmetrically on perpendicular bisector close onto both N and S poles', () => {
    const cx = 300;
    const cy = 200;
    const poleHalf = 52;
    const nCenter = { x: cx + poleHalf, y: cy };
    const sCenter = { x: cx - poleHalf, y: cy };
    const fieldFn = (x: number, y: number) => computeMagneticDipoleField(x, y, cx, cy, 0, 1.0, poleHalf);

    // Top & bottom symmetric equatorial shells at ±44px must close near S and N poles
    const topFwd = traceMagneticFieldLine(cx, cy - 44, fieldFn, 4.2, 230, 14, sCenter);
    const topBwd = traceMagneticFieldLine(cx, cy - 44, (x, y) => {
      const f = fieldFn(x, y);
      return { bx: -f.bx, by: -f.by };
    }, 4.2, 230, 14, nCenter);
    const botFwd = traceMagneticFieldLine(cx, cy + 44, fieldFn, 4.2, 230, 14, sCenter);

    expect(Math.hypot(topFwd[topFwd.length - 1].x - sCenter.x, topFwd[topFwd.length - 1].y - sCenter.y)).toBeLessThan(18);
    expect(Math.hypot(topBwd[topBwd.length - 1].x - nCenter.x, topBwd[topBwd.length - 1].y - nCenter.y)).toBeLessThan(18);
    expect(topFwd.length).toBe(botFwd.length);
  });

  it('115. Planetary Magnetosphere field is smooth across x = cx (no lx=0 kink) and closes cleanly at Earth poles', () => {
    const cx = 300;
    const cy = 200;
    const earthR = 52;
    const leftEps = computePlanetaryMagnetosphereField(cx - 0.05, cy - 90, cx, cy, 0, 1.0, 0.28);
    const rightEps = computePlanetaryMagnetosphereField(cx + 0.05, cy - 90, cx, cy, 0, 1.0, 0.28);
    // Smooth continuity across subsolar/nightside boundary
    expect(Math.abs(leftEps.bx - rightEps.bx)).toBeLessThan(0.5);
    expect(Math.abs(leftEps.by - rightEps.by)).toBeLessThan(0.5);

    const earthFn = (x: number, y: number) => computePlanetaryMagnetosphereField(x, y, cx, cy, -0.2, 1.0, 0.28);
    const outerShellFwd = traceMagneticFieldLine(cx + earthR * 3.2, cy, earthFn, 4.2, 220, earthR * 0.78, { x: cx, y: cy });
    const endPt = outerShellFwd[outerShellFwd.length - 1];
    expect(Math.hypot(endPt.x - cx, endPt.y - cy)).toBeLessThan(earthR * 0.85);
  });

  it('116. Finite Solenoid Biot-Savart field points right inside bore, reverses outside, and flips on negative B', () => {
    const cx = 300;
    const cy = 200;
    const inside = computeSolenoidField(cx, cy, cx, cy, 190, 74, 8, 1.0);
    const above = computeSolenoidField(cx, cy - 64, cx, cy, 190, 74, 8, 1.0);
    const reversed = computeSolenoidField(cx, cy, cx, cy, 190, 74, 8, -1.0);

    expect(inside.bx).toBeGreaterThan(0);
    expect(Math.abs(inside.by)).toBeLessThan(1e-6);
    expect(above.bx).toBeLessThan(0); // opposite return flux outside solenoid
    expect(reversed.bx).toBeLessThan(0);
    expect(reversed.bx).toBeCloseTo(-inside.bx, 6);
  });

  it('117. resolvePhysicsSimType and parsePhysicsSimConfig support theorem_lab mode', () => {
    expect(resolvePhysicsSimType('theorem_lab')).toBe('theorem_lab');
    const cfg = parsePhysicsSimConfig('{"type":"theorem_lab","title":"Bell CHSH"}');
    expect(cfg.type).toBe('theorem_lab');
    expect(PHYSICS_CATALOG.some((c) => c.id === 'theorem_lab')).toBe(true);
  });

  it('118. physicsSimHelpers & workspaceLanguageDetect lightweight modules match engine outputs cleanly', () => {
    expect(isPhysicsHelper('mô phỏng hố đen Gargantua')).toBe(true);
    expect(isPhysicsHelper('hello world')).toBe(false);
    expect(isDalleHelper('{"action":"dalle.text2im","action_input":"test"}')).toBe(true);
    expect(extractDalleHelper('{"action":"dalle.text2im","action_input":{"prompt":"black hole"}}')).toBe('black hole');
    const langs = detectWorkspaceLanguages([
      { name: 'main.py', path: 'main.py', content: 'print(1)', mimeType: 'text/x-python', size: 8 },
    ]);
    expect(langs).toContain('Python');
  });

  it('119. App.tsx, MarkdownRenderer.tsx & PhysicsSimulationBox.tsx enforce lazy splitting, polyline caching & 100-theorems test UI', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const appCode = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf-8');
    const mdCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MarkdownRenderer.tsx'), 'utf-8');
    const boxCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PhysicsSimulationBox.tsx'), 'utf-8');

    // Bundle load optimizations: App & MarkdownRenderer don't statically pull heavy modules
    expect(appCode).not.toContain("from './lib/workspaceBuilder'");
    expect(appCode).not.toContain("from './lib/documentPatcher'");
    expect(appCode).not.toContain("from './lib/chartData'");
    expect(mdCode).not.toContain("from '../lib/physicsSimEngine'");
    expect(mdCode).not.toContain("from '../lib/polyglotRunner'");
    expect(mdCode).not.toContain("from '../lib/graphicsGameRunner'");

    // Magnetic polyline cache + 100-theorem runner UI & live animation
    expect(boxCode).toContain('magnetLinesCacheRef');
    expect(boxCode).toContain("cur.simType === 'theorem_lab'");
    expect(boxCode).toContain('Test tất cả 100');
    expect(boxCode).toContain('Chạy Test Định lí');
    expect(boxCode).toContain('launchTheoremExperiment');
    expect(boxCode).toContain('cursor-pointer transition-colors');
    expect(boxCode).toContain('tracerCount');
  });

  it('120. computeBarMagnetBlockField enforces internal S->N flux, exterior N->S return & symmetry', () => {
    const cx = 300;
    const cy = 200;
    const inside = computeBarMagnetBlockField(cx, cy, cx, cy, 0, 1.0, 64, 15);
    const above = computeBarMagnetBlockField(cx, cy - 35, cx, cy, 0, 1.0, 64, 15);
    const below = computeBarMagnetBlockField(cx, cy + 35, cx, cy, 0, 1.0, 64, 15);
    const poleN = computeBarMagnetBlockField(cx + 80, cy, cx, cy, 0, 1.0, 64, 15);

    expect(inside.bx).toBeGreaterThan(0);
    expect(Math.abs(inside.by)).toBeLessThan(1e-6);
    expect(above.bx).toBeLessThan(0);
    expect(below.bx).toBeCloseTo(above.bx, 6);
    expect(poleN.bx).toBeGreaterThan(0);
  });

  it('121. computeHorseshoeMagnetField produces horizontal N->S air gap field & U-leg return flux', () => {
    const cx = 300;
    const cy = 200;
    const gapMid = computeHorseshoeMagnetField(cx, cy - 22, cx, cy, 1.0, 46, 64);
    const leftLeg = computeHorseshoeMagnetField(cx - 59, cy - 12, cx, cy, 1.0, 46, 64);
    const rightLeg = computeHorseshoeMagnetField(cx + 59, cy - 12, cx, cy, 1.0, 46, 64);

    expect(gapMid.bx).toBeGreaterThan(0); // N (left) -> S (right) across gap
    expect(leftLeg.by).toBeLessThan(0); // upward inside left N prong
    expect(rightLeg.by).toBeGreaterThan(0); // downward inside right S prong
  });

  it('122. computeTwinBarMagnetsField creates strong bridging flux for attract and B=0 saddle for repel', () => {
    const cx = 300;
    const cy = 200;
    const attractCenter = computeTwinBarMagnetsField(cx, cy, cx, cy, 64, 'attract', 1.0);
    const repelCenter = computeTwinBarMagnetsField(cx, cy, cx, cy, 64, 'repel', 1.0);
    const repelAbove = computeTwinBarMagnetsField(cx, cy - 26, cx, cy, 64, 'repel', 1.0);
    const repelBelow = computeTwinBarMagnetsField(cx, cy + 26, cx, cy, 64, 'repel', 1.0);

    expect(attractCenter.bx).toBeGreaterThan(10);
    expect(Math.hypot(repelCenter.bx, repelCenter.by)).toBeLessThan(1e-6);
    expect(repelAbove.by).toBeLessThan(0);
    expect(repelBelow.by).toBeCloseTo(-repelAbove.by, 5);
  });

  it('123. computeRingMagnetField keeps clean center bore flux and exterior dipole return arches', () => {
    const cx = 300;
    const cy = 200;
    const bore = computeRingMagnetField(cx, cy, cx, cy, 0, 1.0, 54, 24);
    const aboveOuter = computeRingMagnetField(cx, cy - 75, cx, cy, 0, 1.0, 54, 24);
    const belowOuter = computeRingMagnetField(cx, cy + 75, cx, cy, 0, 1.0, 54, 24);

    expect(Math.abs(bore.bx)).toBeGreaterThan(1);
    expect(Math.abs(bore.by)).toBeLessThan(1e-6);
    expect(aboveOuter.bx).toBeLessThan(0);
    expect(belowOuter.bx).toBeCloseTo(aboveOuter.bx, 6);
  });

  it('124. parsePhysicsSimConfig detects horseshoe, attract, repel, ring, solenoid & earth magnetModes', () => {
    expect(parsePhysicsSimConfig('từ trường nam châm chữ U').magnetMode).toBe('horseshoe');
    expect(parsePhysicsSimConfig('2 nam châm hút nhau').magnetMode).toBe('attract');
    expect(parsePhysicsSimConfig('2 nam châm đẩy nhau cùng cực').magnetMode).toBe('repel');
    expect(parsePhysicsSimConfig('nam châm tròn vòng xuyến').magnetMode).toBe('ring');
    expect(parsePhysicsSimConfig('từ trường ống dây solenoid').magnetMode).toBe('solenoid');
    expect(parsePhysicsSimConfig('từ quyển trái đất').magnetMode).toBe('earth');
  });

  it('125. PhysicsSimulationBox wires offscreen iron-filings cache and 7 magnet modes cleanly', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const boxCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PhysicsSimulationBox.tsx'), 'utf-8');
    expect(boxCode).toContain('ironFilingsCacheRef');
    expect(boxCode).toContain('renderCachedIronFilings');
    expect(boxCode).toContain('Mạt sắt + Đường sức');
    expect(boxCode).toContain('Chỉ Mạt sắt');
    expect(boxCode).toContain('Chỉ Đường sức');
    expect(boxCode).toContain("magnetMode === 'horseshoe'");
    expect(boxCode).toContain("magnetMode === 'ring'");
  });

  it('126. LHC accelerator computes NbTi dipole field, synchrotron loss & cycles Higgs/top event topologies', () => {
    let st = createAcceleratorState('lhc');
    for (let i = 0; i < 60; i++) {
      st = stepParticleAccelerator(
        st,
        { mode: 'lhc', magneticB: 2.0, rfVoltageMV: 160, width: 560, height: 320, autoCollide: false },
        0.025
      );
    }
    expect(st.bNbtiTesla).toBeCloseTo(8.33, 2);
    expect(st.syncLossMeVPerTurn).toBeGreaterThan(0);

    st = triggerBeamCollision(st, 235, 65, st.energyGeV / 1000);
    expect(st.lastEventLabel).toBe('H → γγ (125.1 GeV)');
    st = triggerBeamCollision(st, 235, 255, st.energyGeV / 1000);
    expect(st.lastEventLabel).toBe('H → ZZ* → 4μ');
    st = triggerBeamCollision(st, 235, 65, st.energyGeV / 1000);
    expect(st.lastEventLabel).toBe('t t̄ → Multi-jet');
  });

  it('127. Cyclotron records real discrete-kick trajectory into cyclotronTrail and triggers extraction burst at rim', () => {
    let st = createAcceleratorState('cyclotron');
    let sawExtraction = false;
    for (let i = 0; i < 420; i++) {
      const prevCollisions = st.collisionCount;
      st = stepParticleAccelerator(
        st,
        { mode: 'cyclotron', magneticB: 0.9, rfVoltageMV: 180, width: 560, height: 320, autoCollide: true },
        0.025
      );
      if (st.collisionCount > prevCollisions) {
        sawExtraction = true;
        break;
      }
    }
    expect(sawExtraction).toBe(true);
    expect(st.tracks.length).toBe(14);
    st = stepParticleAccelerator(
      st,
      { mode: 'cyclotron', magneticB: 0.9, rfVoltageMV: 180, width: 560, height: 320 },
      0.025
    );
    expect(st.cyclotronTrail.length).toBeGreaterThan(0);
  });

  it('128. LINAC drift-tube accelerator detects linac prompts, accelerates bunches across RF gaps, and hits W target', () => {
    const cfg = parsePhysicsSimConfig('mô phỏng gia tốc thẳng LINAC ống trôi');
    expect(cfg.type).toBe('particle_accelerator');
    expect(cfg.acceleratorMode).toBe('linac');

    let st = createAcceleratorState('linac');
    const eInit = st.linacBunches[0].energyGeV;
    let sawHit = false;
    for (let i = 0; i < 120; i++) {
      const prevHits = st.collisionCount;
      st = stepParticleAccelerator(
        st,
        { mode: 'linac', magneticB: 1.2, rfVoltageMV: 150, width: 560, height: 320, autoCollide: true },
        0.025
      );
      if (st.collisionCount > prevHits) {
        sawHit = true;
        break;
      }
    }
    expect(sawHit).toBe(true);
    expect(st.energyGeV).toBeGreaterThan(eInit);
    expect(st.lastEventLabel).toContain('W Target');
  });

  it('129. PhysicsSimulationBox renders 3-mode accelerator strip (LHC, Cyclotron, LINAC), ATLAS/CMS & cyclotronTrail', async () => {
    const fs = await import('node:fs');
    const path = await import('node:path');
    const boxCode = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PhysicsSimulationBox.tsx'), 'utf-8');
    expect(boxCode).toContain('LINAC (Gia tốc thẳng)');
    expect(boxCode).toContain('ATLAS');
    expect(boxCode).toContain('CMS');
    expect(boxCode).toContain('cyclotronTrail');
    expect(boxCode).toContain('linacBunches');
  });
});



