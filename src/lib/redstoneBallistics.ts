/**
 * Minecraft Java Edition Explosion, Projectile Trajectory & Arrow Ballistics Physics Module.
 *
 * Exact velocity formula:
 *   Δv = (1 - d / (2P)) * Exposure * k * û
 * Arrow speed -> damage formula:
 *   V = sqrt(vx^2 + vy^2 + vz^2)  [blocks/tick]
 *   Damage = ceil(V * BaseDamage)
 *   BaseDamage = 2.0 (no Power) or 2.0 + 0.5 * (powerLevel + 1)
 */

export type ExplosionSourceType =
  | 'tnt'
  | 'tnt_minecart'
  | 'end_crystal'
  | 'bed'
  | 'respawn_anchor'
  | 'wind_charge_player'
  | 'wind_charge_breeze'
  | 'creeper'
  | 'charged_creeper';

export interface ExplosionSourceSpec {
  id: ExplosionSourceType;
  label: string;
  powerP: number;
  radius: number; // 2 * P
  knockbackK: number;
  maxDeltaV: number;
  destroysBlocks: boolean;
  dealsBlastDamage: boolean;
}

export const EXPLOSION_SPECS: Record<ExplosionSourceType, ExplosionSourceSpec> = {
  tnt: {
    id: 'tnt',
    label: 'TNT',
    powerP: 4.0,
    radius: 8.0,
    knockbackK: 1.0,
    maxDeltaV: 1.0,
    destroysBlocks: true,
    dealsBlastDamage: true,
  },
  tnt_minecart: {
    id: 'tnt_minecart',
    label: 'TNT Minecart',
    powerP: 4.0,
    radius: 8.0,
    knockbackK: 1.0,
    maxDeltaV: 1.0,
    destroysBlocks: true,
    dealsBlastDamage: true,
  },
  end_crystal: {
    id: 'end_crystal',
    label: 'End Crystal',
    powerP: 6.0,
    radius: 12.0,
    knockbackK: 1.0,
    maxDeltaV: 1.0,
    destroysBlocks: true,
    dealsBlastDamage: true,
  },
  bed: {
    id: 'bed',
    label: 'Giường (Nether/End)',
    powerP: 5.0,
    radius: 10.0,
    knockbackK: 1.0,
    maxDeltaV: 1.0,
    destroysBlocks: true,
    dealsBlastDamage: true,
  },
  respawn_anchor: {
    id: 'respawn_anchor',
    label: 'Respawn Anchor',
    powerP: 5.0,
    radius: 10.0,
    knockbackK: 1.0,
    maxDeltaV: 1.0,
    destroysBlocks: true,
    dealsBlastDamage: true,
  },
  wind_charge_player: {
    id: 'wind_charge_player',
    label: 'Wind Charge (Player)',
    powerP: 1.2,
    radius: 2.4,
    knockbackK: 1.22,
    maxDeltaV: 1.22,
    destroysBlocks: false,
    dealsBlastDamage: false,
  },
  wind_charge_breeze: {
    id: 'wind_charge_breeze',
    label: 'Wind Charge (Breeze)',
    powerP: 1.2,
    radius: 2.4,
    knockbackK: 0.6,
    maxDeltaV: 0.6,
    destroysBlocks: false,
    dealsBlastDamage: false,
  },
  creeper: {
    id: 'creeper',
    label: 'Creeper thường',
    powerP: 3.0,
    radius: 6.0,
    knockbackK: 1.0,
    maxDeltaV: 1.0,
    destroysBlocks: true,
    dealsBlastDamage: true,
  },
  charged_creeper: {
    id: 'charged_creeper',
    label: 'Creeper tích điện',
    powerP: 6.0,
    radius: 12.0,
    knockbackK: 1.0,
    maxDeltaV: 1.0,
    destroysBlocks: true,
    dealsBlastDamage: true,
  },
};

export type MinecraftProjectileKind =
  | 'arrow'
  | 'ender_pearl'
  | 'trident'
  | 'snowball'
  | 'egg'
  | 'wind_charge_player'
  | 'wind_charge_breeze'
  | 'fireball';

export interface ProjectilePhysicsSpec {
  id: MinecraftProjectileKind;
  label: string;
  gravityPerTick: number; // downward acceleration in blocks/tick^2
  airDrag: number;        // multiplier per game tick
  waterDrag: number;      // multiplier per game tick when inside water
  defaultSpeedPerTick: number;
  baseDamage: number;
  colorHex: string;
}

export const PROJECTILE_SPECS: Record<MinecraftProjectileKind, ProjectilePhysicsSpec> = {
  arrow: {
    id: 'arrow',
    label: 'Mũi tên (Arrow)',
    gravityPerTick: 0.05,
    airDrag: 0.99,
    waterDrag: 0.6,
    defaultSpeedPerTick: 3.0, // Full bow charge = 3.0 blocks/tick
    baseDamage: 2.0,
    colorHex: '#f59e0b',
  },
  trident: {
    id: 'trident',
    label: 'Đinh ba (Trident)',
    gravityPerTick: 0.05,
    airDrag: 0.99,
    waterDrag: 0.99, // Trident slices through water without 0.6x penalty!
    defaultSpeedPerTick: 2.5,
    baseDamage: 8.0,
    colorHex: '#2dd4bf',
  },
  ender_pearl: {
    id: 'ender_pearl',
    label: 'Ngọc Ender (Ender Pearl)',
    gravityPerTick: 0.03,
    airDrag: 0.99,
    waterDrag: 0.8,
    defaultSpeedPerTick: 1.5,
    baseDamage: 0,
    colorHex: '#14b8a6',
  },
  snowball: {
    id: 'snowball',
    label: 'Cầu tuyết (Snowball)',
    gravityPerTick: 0.03,
    airDrag: 0.99,
    waterDrag: 0.8,
    defaultSpeedPerTick: 1.5,
    baseDamage: 0,
    colorHex: '#e2e8f0',
  },
  egg: {
    id: 'egg',
    label: 'Trứng (Egg)',
    gravityPerTick: 0.03,
    airDrag: 0.99,
    waterDrag: 0.8,
    defaultSpeedPerTick: 1.5,
    baseDamage: 0,
    colorHex: '#fde68a',
  },
  wind_charge_player: {
    id: 'wind_charge_player',
    label: 'Wind Charge (Player)',
    gravityPerTick: 0.0,
    airDrag: 1.0,
    waterDrag: 1.0,
    defaultSpeedPerTick: 1.5,
    baseDamage: 0,
    colorHex: '#7dd3fc',
  },
  wind_charge_breeze: {
    id: 'wind_charge_breeze',
    label: 'Wind Charge (Breeze)',
    gravityPerTick: 0.0,
    airDrag: 1.0,
    waterDrag: 1.0,
    defaultSpeedPerTick: 1.4,
    baseDamage: 0,
    colorHex: '#38bdf8',
  },
  fireball: {
    id: 'fireball',
    label: 'Cầu lửa (Fireball)',
    gravityPerTick: 0.0,
    airDrag: 1.0,
    waterDrag: 1.0,
    defaultSpeedPerTick: 1.2,
    baseDamage: 6.0,
    colorHex: '#fb923c',
  },
};

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export function computeArrowBaseDamage(powerLevel: number): number {
  const lvl = Math.max(0, Math.min(5, Math.floor(powerLevel)));
  if (lvl <= 0) return 2.0;
  return 2.0 + 0.5 * (lvl + 1); // Power V => 2.0 + 0.5 * 6 = 5.0
}

export function computeArrowDamage(
  vx: number,
  vy: number,
  vz: number,
  powerLevel = 0,
  crit = false
): {
  speedPerTick: number;
  speedPerSec: number;
  baseDamage: number;
  damageHp: number;
  damageHearts: number;
} {
  const speedPerTick = Math.hypot(vx, vy, vz);
  const speedPerSec = speedPerTick * 20;
  const baseDamage = computeArrowBaseDamage(powerLevel);
  const raw = speedPerTick * baseDamage;
  let damageHp = Math.ceil(raw);
  if (crit && damageHp > 0) {
    damageHp += Math.max(1, Math.floor(damageHp * 0.15));
  }
  return {
    speedPerTick,
    speedPerSec,
    baseDamage,
    damageHp,
    damageHearts: damageHp / 2,
  };
}

/**
 * Predict full Minecraft Java Edition projectile trajectory tick-by-tick (1 game tick = 0.05s).
 */
export interface PredictedTrajectoryResult {
  points: Vec3[];
  impactPos: Vec3 | null;
  flightTicks: number;
  flightSeconds: number;
  maxHeight: number;
  horizontalRange: number;
  impactSpeedPerTick: number;
  impactDamageHp: number;
}

export function predictMinecraftTrajectory(params: {
  origin: Vec3;
  velocity: Vec3;
  kind?: MinecraftProjectileKind;
  powerLevel?: number;
  crit?: boolean;
  maxTicks?: number;
  isSolidAt?: (gx: number, gy: number, gz: number) => boolean;
  isWaterAt?: (gx: number, gy: number, gz: number) => boolean;
}): PredictedTrajectoryResult {
  const kind = params.kind ?? 'arrow';
  const spec = PROJECTILE_SPECS[kind];
  const maxTicks = Math.max(10, Math.min(300, params.maxTicks ?? 120));

  let x = params.origin.x;
  let y = params.origin.y;
  let z = params.origin.z;
  let vx = params.velocity.x;
  let vy = params.velocity.y;
  let vz = params.velocity.z;

  const points: Vec3[] = [{ x, y, z }];
  let maxHeight = y;
  let impactPos: Vec3 | null = null;
  let flightTicks = 0;

  for (let t = 1; t <= maxTicks; t++) {
    const speed = Math.hypot(vx, vy, vz);
    const substeps = Math.max(1, Math.min(16, Math.ceil(speed * 3)));
    const sx = vx / substeps;
    const sy = vy / substeps;
    const sz = vz / substeps;
    let hit = false;

    for (let s = 0; s < substeps; s++) {
      const nx = x + sx;
      const ny = y + sy;
      const nz = z + sz;
      const gx = Math.round(nx);
      const gy = Math.round(ny);
      const gz = Math.round(nz);

      if (ny <= 0.45 || (params.isSolidAt && params.isSolidAt(gx, gy, gz))) {
        impactPos = { x: nx, y: Math.max(0.5, ny), z: nz };
        points.push(impactPos);
        hit = true;
        break;
      }
      x = nx;
      y = ny;
      z = nz;
      if (y > maxHeight) maxHeight = y;
    }

    flightTicks = t;
    if (hit) break;

    points.push({ x, y, z });
    const inWater = params.isWaterAt ? params.isWaterAt(Math.round(x), Math.round(y), Math.round(z)) : false;
    const drag = inWater ? spec.waterDrag : spec.airDrag;
    vx *= drag;
    vy = vy * drag - spec.gravityPerTick;
    vz *= drag;

    if (Math.hypot(vx, vy, vz) < 1e-4 && spec.gravityPerTick === 0) break;
  }

  const lastPt = impactPos || points[points.length - 1];
  const horizontalRange = Math.hypot(lastPt.x - params.origin.x, lastPt.z - params.origin.z);
  const impactSpeedPerTick = Math.hypot(vx, vy, vz);
  const impactDamageHp =
    kind === 'arrow'
      ? computeArrowDamage(vx, vy, vz, params.powerLevel ?? 0, Boolean(params.crit)).damageHp
      : kind === 'trident'
        ? Math.ceil(spec.baseDamage + impactSpeedPerTick)
        : Math.ceil(spec.baseDamage);

  return {
    points,
    impactPos,
    flightTicks,
    flightSeconds: flightTicks / 20,
    maxHeight,
    horizontalRange,
    impactSpeedPerTick,
    impactDamageHp,
  };
}

/**
 * Raymarch from `origin` to target bounding sample points using an occlusion predicate.
 * Returns Exposure ∈ [0, 1] matching Minecraft Java Entity.getSeenPercent().
 */
export function computeExplosionExposure(
  origin: Vec3,
  target: Vec3,
  isOpaqueOccluder: (gx: number, gy: number, gz: number) => boolean
): number {
  const sampleOffsets: Vec3[] = [
    { x: 0, y: 0, z: 0 },
    { x: -0.22, y: -0.22, z: -0.22 },
    { x: 0.22, y: -0.22, z: -0.22 },
    { x: -0.22, y: 0.22, z: -0.22 },
    { x: 0.22, y: 0.22, z: 0.22 },
    { x: -0.22, y: -0.22, z: 0.22 },
    { x: 0.22, y: 0.22, z: -0.22 },
    { x: 0, y: 0.22, z: 0 },
  ];

  let clearCount = 0;
  for (const off of sampleOffsets) {
    const tx = target.x + off.x;
    const ty = target.y + off.y;
    const tz = target.z + off.z;
    const dx = tx - origin.x;
    const dy = ty - origin.y;
    const dz = tz - origin.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist < 1e-4) {
      clearCount++;
      continue;
    }

    const steps = Math.max(2, Math.ceil(dist * 4));
    let blocked = false;
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = Math.round(origin.x + dx * t);
      const sy = Math.round(origin.y + dy * t);
      const sz = Math.round(origin.z + dz * t);
      if (
        sx === Math.round(origin.x) &&
        sy === Math.round(origin.y) &&
        sz === Math.round(origin.z)
      ) {
        continue;
      }
      if (isOpaqueOccluder(sx, sy, sz)) {
        blocked = true;
        break;
      }
    }
    if (!blocked) clearCount++;
  }

  return clearCount / sampleOffsets.length;
}

/**
 * Exact Java Edition Explosion Knockback vector Δv added to an Arrow (or entity):
 * Δv = (1 - d / (2P)) * Exposure * k * û * count
 */
export function computeExplosionKnockbackDelta(params: {
  explosionPos: Vec3;
  targetPos: Vec3;
  sourceType: ExplosionSourceType;
  exposure?: number;
  stackCount?: number;
  fallbackDir?: Vec3;
}): {
  dx: number;
  dy: number;
  dz: number;
  distance: number;
  factor: number;
  radius: number;
  exposure: number;
  knockbackK: number;
} {
  const spec = EXPLOSION_SPECS[params.sourceType];
  const radius = spec.radius; // 2 * P
  const exposure = Math.max(0, Math.min(1, params.exposure ?? 1));
  const stackCount = Math.max(1, Math.floor(params.stackCount ?? 1));

  const rx = params.targetPos.x - params.explosionPos.x;
  const ry = params.targetPos.y - params.explosionPos.y;
  const rz = params.targetPos.z - params.explosionPos.z;
  const distance = Math.hypot(rx, ry, rz);

  if (distance >= radius) {
    return {
      dx: 0,
      dy: 0,
      dz: 0,
      distance,
      factor: 0,
      radius,
      exposure,
      knockbackK: spec.knockbackK,
    };
  }

  let ux = 1;
  let uy = 0;
  let uz = 0;
  if (distance > 1e-6) {
    ux = rx / distance;
    uy = ry / distance;
    uz = rz / distance;
  } else if (params.fallbackDir) {
    const fl = Math.hypot(params.fallbackDir.x, params.fallbackDir.y, params.fallbackDir.z) || 1;
    ux = params.fallbackDir.x / fl;
    uy = params.fallbackDir.y / fl;
    uz = params.fallbackDir.z / fl;
  }

  const impact = Math.max(0, 1 - distance / radius);
  const mag = impact * exposure * spec.knockbackK * stackCount;
  return {
    dx: ux * mag,
    dy: uy * mag,
    dz: uz * mag,
    distance,
    factor: impact,
    radius,
    exposure,
    knockbackK: spec.knockbackK,
  };
}
