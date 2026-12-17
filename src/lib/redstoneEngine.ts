import {
  BLOCK_META_MAP,
  EXTRA_GAME_BLOCKS,
  FULL_MINECRAFT_CATALOG,
  getDisplayBlockName,
  HorizontalFacing,
  MinecraftBlockMeta,
  RedstoneBlockCategory,
  RedstoneBlockType,
  RedstoneFacing,
  resolveMinecraftIdToBlock,
} from './minecraftBlockCatalog';
import {
  computeArrowDamage,
  computeExplosionExposure,
  computeExplosionKnockbackDelta,
  EXPLOSION_SPECS,
  ExplosionSourceType,
  MinecraftProjectileKind,
  predictMinecraftTrajectory,
  PredictedTrajectoryResult,
  PROJECTILE_SPECS,
  Vec3,
} from './redstoneBallistics';

export {
  BLOCK_META_MAP,
  computeArrowDamage,
  EXPLOSION_SPECS,
  EXTRA_GAME_BLOCKS,
  FULL_MINECRAFT_CATALOG,
  getDisplayBlockName,
  predictMinecraftTrajectory,
  PROJECTILE_SPECS,
  resolveMinecraftIdToBlock,
};
export type {
  ExplosionSourceType,
  HorizontalFacing,
  MinecraftBlockMeta,
  MinecraftProjectileKind,
  PredictedTrajectoryResult,
  RedstoneBlockCategory,
  RedstoneBlockType,
  RedstoneFacing,
};

export type MinecartKind =
  | 'minecart'
  | 'tnt_minecart'
  | 'chest_minecart'
  | 'hopper_minecart'
  | 'furnace_minecart';

export type RedstoneSpawnItem =
  | MinecartKind
  | 'bow_arrow'
  | 'wind_charge_player'
  | 'wind_charge_breeze'
  | 'creeper'
  | 'charged_creeper';

export interface DustConnections {
  n: boolean;
  s: boolean;
  e: boolean;
  w: boolean;
}

export interface RedstoneBlock {
  type: RedstoneBlockType;
  facing: RedstoneFacing;
  powered: boolean;
  power: number; // 0..15 wire or output strength
  delay: 1 | 2 | 3 | 4; // Repeater delay in redstone ticks
  mode: 'compare' | 'subtract'; // Comparator mode
  extended: boolean; // Piston extension state
  locked: boolean; // Repeater side-lock state
  open: boolean; // Doors / trapdoors / fence gates
  fluidLevel: number; // 0 = source, 1..7 = flowing
  comparatorFill?: number; // 0..15 container fill strength for Comparator
  notePitch: number; // 0..24
  customMinecraftId?: string;
  customColor?: string;
  timerTicks: number; // Button / Observer / Target pulse countdown
  queue: boolean[]; // Repeater 1-4 tick shift register
  watchedSignature: string; // Observer watched block state hash
  strongPower: number; // Computed strong power on solid blocks (0..15)
  weakPower: number; // Computed weak power on solid blocks (0..15)
  connections: DustConnections;
}

export interface MinecartEntity {
  id: number;
  kind: MinecartKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  primed: boolean;
  fuseTicks: number;
  fallDistance?: number;
  travelDistance?: number;
}

export interface ArrowEntity {
  id: number;
  kind?: MinecraftProjectileKind;
  x: number;
  y: number;
  z: number;
  vx: number; // blocks/game-tick
  vy: number;
  vz: number;
  powerLevel: number; // Enchantment Power 0..5
  crit: boolean;
  stuck: boolean;
  stuckAt?: { x: number; y: number; z: number };
  stuckAge: number;
  inWater: boolean;
  lastExposure: number;
  peakSpeedPerTick: number;
  lastDamageHp: number;
  trail: Array<[number, number, number]>;
}

export interface PrimedTntEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  fuseTicks: number; // 40 redstone ticks = 80 game ticks
  inWater: boolean;
}

export interface ExplosionEvent {
  id: number;
  x: number;
  y: number;
  z: number;
  sourceType: ExplosionSourceType;
  powerP: number;
  radius: number;
  knockbackK: number;
  stackCount: number;
  inWater: boolean;
  blocksBroken: number;
  ageTicks: number;
  arrowsBoosted: number;
  maxResultSpeed: number;
  maxResultDamageHp: number;
}

export type RedstoneDimension = 'overworld' | 'nether' | 'end';

export type RedstonePresetId =
  | 'piston_door'
  | 'clock_lamp'
  | 'logic_gates'
  | 'observer_chain'
  | 'railgun_test'
  | 'water_tnt_rail'
  | 'projectile_range'
  | 'sandbox';

export interface RedstoneWorld {
  width: number;
  height: number;
  depth: number;
  tickCount: number;
  dimension: RedstoneDimension;
  nextEntityId: number;
  tntPrimedAt: Array<{ x: number; y: number; z: number; ageTicks: number }>;
  primedTnts: PrimedTntEntity[];
  carts: MinecartEntity[];
  arrows: ArrowEntity[];
  explosions: ExplosionEvent[];
  blocks: RedstoneBlock[]; // size = width * height * depth
}

export interface RedstoneCatalogItem {
  type: RedstoneBlockType;
  label: string;
  shortLabel: string;
  directional: boolean;
  category: RedstoneBlockCategory;
}

export const REDSTONE_PALETTE_ITEMS: RedstoneCatalogItem[] = [
  { type: 'redstone_dust', label: 'Bụi Redstone (Dây dẫn)', shortLabel: 'Dây', directional: false, category: 'power' },
  { type: 'redstone_torch', label: 'Đuốc Redstone (Cổng NOT)', shortLabel: 'Đuốc', directional: true, category: 'power' },
  { type: 'repeater', label: 'Repeater (Khuếch đại & Trễ 1–4t)', shortLabel: 'Repeater', directional: true, category: 'logic' },
  { type: 'comparator', label: 'Comparator (So sánh / Trừ)', shortLabel: 'Compar', directional: true, category: 'logic' },
  { type: 'lever', label: 'Cần gạt (Công tắc)', shortLabel: 'Cần gạt', directional: true, category: 'power' },
  { type: 'button', label: 'Nút bấm đá (Xung 10 tick)', shortLabel: 'Nút bấm', directional: true, category: 'power' },
  { type: 'redstone_block', label: 'Khối Redstone (Nguồn 15)', shortLabel: 'Khối RS', directional: false, category: 'power' },
  { type: 'redstone_lamp', label: 'Đèn Redstone', shortLabel: 'Đèn', directional: false, category: 'mechanism' },
  { type: 'piston', label: 'Piston thường', shortLabel: 'Piston', directional: true, category: 'mechanism' },
  { type: 'sticky_piston', label: 'Piston dính (Kéo block)', shortLabel: 'P.Dính', directional: true, category: 'mechanism' },
  { type: 'observer', label: 'Observer (Phát hiện đổi trạng thái)', shortLabel: 'Observer', directional: true, category: 'logic' },
  { type: 'rail', label: 'Đường ray thường', shortLabel: 'Ray', directional: true, category: 'rail' },
  { type: 'powered_rail', label: 'Ray Tăng Tốc', shortLabel: 'Ray Điện', directional: true, category: 'rail' },
  { type: 'detector_rail', label: 'Ray Cảm Biến', shortLabel: 'Ray CB', directional: true, category: 'rail' },
  { type: 'activator_rail', label: 'Ray Kích Hoạt', shortLabel: 'Ray KH', directional: true, category: 'rail' },
  { type: 'water', label: 'Nước (Chống nổ phá block)', shortLabel: 'Nước', directional: false, category: 'liquid' },
  { type: 'lava', label: 'Lava (Châm TNT & tạo Đá/Obsidian)', shortLabel: 'Lava', directional: false, category: 'liquid' },
  { type: 'tnt', label: 'TNT (Nổ thật P=4.0)', shortLabel: 'TNT', directional: false, category: 'explosive' },
  { type: 'end_crystal', label: 'End Crystal (Nổ P=6.0)', shortLabel: 'Crystal', directional: false, category: 'explosive' },
  { type: 'target', label: 'Khối Bia Đích', shortLabel: 'Bia Đích', directional: false, category: 'power' },
  { type: 'dispenser', label: 'Máy Bắn (Dispenser)', shortLabel: 'Dispenser', directional: true, category: 'mechanism' },
  { type: 'slime_block', label: 'Khối Slime', shortLabel: 'Slime', directional: false, category: 'building' },
  { type: 'oak_planks', label: 'Gỗ sồi', shortLabel: 'Gỗ sồi', directional: false, category: 'building' },
  { type: 'oak_stairs', label: 'Cầu thang Gỗ sồi (Oak Stairs)', shortLabel: 'Thang Gỗ', directional: true, category: 'building' },
  { type: 'stone', label: 'Đá', shortLabel: 'Đá', directional: false, category: 'building' },
  { type: 'stone_stairs', label: 'Cầu thang Đá (Stone Stairs)', shortLabel: 'Thang Đá', directional: true, category: 'building' },
  { type: 'cobblestone_stairs', label: 'Cầu thang Đá cuội', shortLabel: 'Thang Cuội', directional: true, category: 'building' },
  { type: 'stone_brick_stairs', label: 'Cầu thang Đá gạch', shortLabel: 'Thang GạchĐá', directional: true, category: 'building' },
  { type: 'quartz_stairs', label: 'Cầu thang Thạch anh', shortLabel: 'Thang Quartz', directional: true, category: 'building' },
  { type: 'brick_stairs', label: 'Cầu thang Gạch đỏ', shortLabel: 'Thang Gạch', directional: true, category: 'building' },
  { type: 'glass', label: 'Kính', shortLabel: 'Kính', directional: false, category: 'building' },
  { type: 'obsidian', label: 'Obsidian (Chống nổ)', shortLabel: 'Obsidian', directional: false, category: 'building' },
];

export const REDSTONE_PRESET_LIST: Array<{ id: RedstonePresetId; label: string }> = [
  { id: 'piston_door', label: 'Cửa Piston Dính' },
  { id: 'clock_lamp', label: 'Mạch Xung Clock & Đèn' },
  { id: 'logic_gates', label: 'Cổng Logic NOT/AND/So sánh' },
  { id: 'observer_chain', label: 'Observer & Dây chuyền Slime' },
  { id: 'railgun_test', label: 'Railgun 30× TNT Cart' },
  { id: 'water_tnt_rail', label: 'Nước, Lava & Mạng Rail' },
  { id: 'projectile_range', label: 'Quỹ đạo Vật bắn Minecraft' },
  { id: 'sandbox', label: 'Sân trống Xây tự do' },
];

export function facingToDelta(facing: RedstoneFacing): [number, number, number] {
  switch (facing) {
    case 'n': return [0, 0, -1];
    case 's': return [0, 0, 1];
    case 'e': return [1, 0, 0];
    case 'w': return [-1, 0, 0];
    case 'up': return [0, 1, 0];
    case 'down': return [0, -1, 0];
  }
}

export function oppositeFacing(facing: RedstoneFacing): RedstoneFacing {
  switch (facing) {
    case 'n': return 's';
    case 's': return 'n';
    case 'e': return 'w';
    case 'w': return 'e';
    case 'up': return 'down';
    case 'down': return 'up';
  }
}

export function leftRightFacing(facing: HorizontalFacing): [HorizontalFacing, HorizontalFacing] {
  switch (facing) {
    case 'n': return ['w', 'e'];
    case 's': return ['e', 'w'];
    case 'e': return ['n', 's'];
    case 'w': return ['s', 'n'];
  }
}

export function createRedstoneBlock(
  type: RedstoneBlockType = 'air',
  opts: Partial<Omit<RedstoneBlock, 'type'>> = {}
): RedstoneBlock {
  const isTorch = type === 'redstone_torch';
  const isSourceBlock = type === 'redstone_block';
  return {
    type,
    facing: opts.facing ?? (isTorch ? 'up' : 'n'),
    powered: opts.powered ?? (isTorch || isSourceBlock),
    power: opts.power ?? (isTorch || isSourceBlock ? 15 : 0),
    delay: opts.delay ?? 1,
    mode: opts.mode ?? 'compare',
    extended: opts.extended ?? false,
    locked: opts.locked ?? false,
    open: opts.open ?? false,
    fluidLevel: opts.fluidLevel ?? 0,
    notePitch: opts.notePitch ?? 0,
    customMinecraftId: opts.customMinecraftId,
    customColor: opts.customColor,
    timerTicks: opts.timerTicks ?? 0,
    queue: opts.queue ? [...opts.queue] : [false, false, false, false],
    watchedSignature: opts.watchedSignature ?? '',
    strongPower: opts.strongPower ?? (isSourceBlock ? 15 : 0),
    weakPower: opts.weakPower ?? 0,
    connections: opts.connections ? { ...opts.connections } : { n: false, s: false, e: false, w: false },
  };
}

export function cloneRedstoneBlock(b: RedstoneBlock): RedstoneBlock {
  return {
    ...b,
    queue: [...b.queue],
    connections: { ...b.connections },
  };
}

export function cloneWorldShallow(world: RedstoneWorld): RedstoneWorld {
  return {
    ...world,
    blocks: world.blocks.map(cloneRedstoneBlock),
    tntPrimedAt: world.tntPrimedAt.map((p) => ({ ...p })),
    primedTnts: world.primedTnts.map((t) => ({ ...t })),
    carts: world.carts.map((c) => ({ ...c })),
    arrows: world.arrows.map((a) => ({
      ...a,
      stuckAt: a.stuckAt ? { ...a.stuckAt } : undefined,
      trail: a.trail.map((pt) => [pt[0], pt[1], pt[2]] as [number, number, number]),
    })),
    explosions: world.explosions.map((e) => ({ ...e })),
  };
}

export const REDSTONE_SAFETY_CAPS = {
  MAX_PRIMED_TNT: 48,
  MAX_EXPLOSION_EVENTS: 24,
  MAX_CHAIN_IGNITE_PER_EXPLOSION: 16,
  MAX_FLUID_UPDATES_PER_TICK: 600,
  HEAVY_NON_AIR_THRESHOLD: 450,
  HEAVY_REDSTONE_THRESHOLD: 120,
  HEAVY_ENTITY_THRESHOLD: 40,
} as const;

export interface WorldComplexityStats {
  totalVoxels: number;
  nonAirCount: number;
  redstoneCount: number;
  fluidCount: number;
  entityCount: number;
  isHeavySchematic: boolean;
}

export function analyzeWorldComplexity(world: RedstoneWorld): WorldComplexityStats {
  const totalVoxels = world.blocks.length;
  let nonAirCount = 0;
  let redstoneCount = 0;
  let fluidCount = 0;
  for (let i = 0; i < totalVoxels; i++) {
    const b = world.blocks[i];
    if (b.type === 'air') continue;
    nonAirCount++;
    if (b.type === 'water' || b.type === 'lava') {
      fluidCount++;
    } else {
      const cat = BLOCK_META_MAP[b.type]?.category;
      if (cat === 'power' || cat === 'logic' || cat === 'mechanism' || cat === 'explosive' || cat === 'rail') {
        redstoneCount++;
      }
    }
  }
  const entityCount = world.carts.length + world.primedTnts.length + world.arrows.length;
  const isHeavySchematic =
    nonAirCount >= REDSTONE_SAFETY_CAPS.HEAVY_NON_AIR_THRESHOLD ||
    redstoneCount >= REDSTONE_SAFETY_CAPS.HEAVY_REDSTONE_THRESHOLD ||
    entityCount >= REDSTONE_SAFETY_CAPS.HEAVY_ENTITY_THRESHOLD;
  return {
    totalVoxels,
    nonAirCount,
    redstoneCount,
    fluidCount,
    entityCount,
    isHeavySchematic,
  };
}

const AIR_READONLY: RedstoneBlock = Object.freeze({
  type: 'air',
  facing: 'n',
  powered: false,
  power: 0,
  delay: 1,
  mode: 'compare',
  extended: false,
  locked: false,
  open: false,
  fluidLevel: 0,
  notePitch: 0,
  timerTicks: 0,
  queue: Object.freeze([false, false, false, false]) as unknown as boolean[],
  watchedSignature: '',
  strongPower: 0,
  weakPower: 0,
  connections: Object.freeze({ n: false, s: false, e: false, w: false }),
});

function getBlockFast(world: RedstoneWorld, x: number, y: number, z: number): RedstoneBlock {
  if (x < 0 || x >= world.width || y < 0 || y >= world.height || z < 0 || z >= world.depth) {
    return AIR_READONLY;
  }
  return world.blocks[(y * world.depth + z) * world.width + x];
}

export function idx3(world: Pick<RedstoneWorld, 'width' | 'height' | 'depth'>, x: number, y: number, z: number): number {
  return (y * world.depth + z) * world.width + x;
}

export function inBounds(world: Pick<RedstoneWorld, 'width' | 'height' | 'depth'>, x: number, y: number, z: number): boolean {
  return x >= 0 && x < world.width && y >= 0 && y < world.height && z >= 0 && z < world.depth;
}

export function getBlockAt(world: RedstoneWorld, x: number, y: number, z: number): RedstoneBlock {
  if (!inBounds(world, x, y, z)) return createRedstoneBlock('air');
  return world.blocks[idx3(world, x, y, z)];
}

export function setBlockInPlace(
  world: RedstoneWorld,
  x: number,
  y: number,
  z: number,
  block: RedstoneBlock
): void {
  if (!inBounds(world, x, y, z)) return;
  world.blocks[idx3(world, x, y, z)] = block;
}

export function isRailBlock(type: RedstoneBlockType): boolean {
  return type === 'rail' || type === 'powered_rail' || type === 'detector_rail' || type === 'activator_rail';
}

export function isFluidBlock(type: RedstoneBlockType): boolean {
  return type === 'water' || type === 'lava';
}

export function isSolidConductor(type: RedstoneBlockType): boolean {
  return Boolean(BLOCK_META_MAP[type]?.solidConductor);
}

export function isFullBlock(type: RedstoneBlockType): boolean {
  return Boolean(BLOCK_META_MAP[type]?.fullBlock);
}

export function isStairsBlock(type: RedstoneBlockType): boolean {
  return type.endsWith('_stairs');
}

export function isImmovableBlock(block: RedstoneBlock): boolean {
  if (BLOCK_META_MAP[block.type]?.immovable) return true;
  if ((block.type === 'piston' || block.type === 'sticky_piston') && block.extended) return true;
  return false;
}

export function isBlastOpaqueOccluder(block: RedstoneBlock): boolean {
  if (block.type === 'air' || isFluidBlock(block.type) || isRailBlock(block.type)) return false;
  if (BLOCK_META_MAP[block.type]?.transparent) return false;
  return Boolean(BLOCK_META_MAP[block.type]?.fullBlock);
}

const CARDINALS: Array<{ dir: HorizontalFacing; dx: number; dz: number }> = [
  { dir: 'n', dx: 0, dz: -1 },
  { dir: 's', dx: 0, dz: 1 },
  { dir: 'e', dx: 1, dz: 0 },
  { dir: 'w', dx: -1, dz: 0 },
];

const DIRS6: Array<{ dir: RedstoneFacing; dx: number; dy: number; dz: number }> = [
  { dir: 'n', dx: 0, dy: 0, dz: -1 },
  { dir: 's', dx: 0, dy: 0, dz: 1 },
  { dir: 'e', dx: 1, dy: 0, dz: 0 },
  { dir: 'w', dx: -1, dy: 0, dz: 0 },
  { dir: 'up', dx: 0, dy: 1, dz: 0 },
  { dir: 'down', dx: 0, dy: -1, dz: 0 },
];

function computeDustConnectionsForCell(world: RedstoneWorld, x: number, y: number, z: number): DustConnections {
  const conn: DustConnections = { n: false, s: false, e: false, w: false };
  const above = getBlockFast(world, x, y + 1, z);
  const canStepUp = !isSolidConductor(above.type);

  for (const c of CARDINALS) {
    const nx = x + c.dx;
    const nz = z + c.dz;
    const nb = getBlockFast(world, nx, y, nz);

    const connectsDirect =
      nb.type === 'redstone_dust' ||
      nb.type === 'redstone_torch' ||
      nb.type === 'redstone_block' ||
      nb.type === 'lever' ||
      nb.type === 'button' ||
      nb.type === 'target' ||
      nb.type === 'detector_rail' ||
      nb.type === 'powered_rail' ||
      nb.type === 'activator_rail' ||
      nb.type === 'daylight_detector' ||
      nb.type === 'sculk_sensor' ||
      nb.type === 'lightning_rod' ||
      nb.type === 'oak_pressure_plate' ||
      nb.type === 'stone_pressure_plate' ||
      ((nb.type === 'repeater' || nb.type === 'comparator') &&
        (nb.facing === c.dir || oppositeFacing(nb.facing) === c.dir)) ||
      nb.type === 'comparator' ||
      (nb.type === 'observer' && oppositeFacing(nb.facing) === c.dir);

    let connectsStep = false;
    if (canStepUp) {
      const upNb = getBlockFast(world, nx, y + 1, nz);
      if (upNb.type === 'redstone_dust') connectsStep = true;
    }
    if (!isSolidConductor(nb.type)) {
      const downNb = getBlockFast(world, nx, y - 1, nz);
      if (downNb.type === 'redstone_dust') connectsStep = true;
    }

    conn[c.dir] = connectsDirect || connectsStep;
  }
  return conn;
}

function getAttachedHostCoords(x: number, y: number, z: number, facing: RedstoneFacing): [number, number, number] {
  if (facing === 'up') return [x, y - 1, z];
  const [dx, dy, dz] = facingToDelta(oppositeFacing(facing));
  return [x + dx, y + dy, z + dz];
}

function isCartOverCell(world: RedstoneWorld, x: number, y: number, z: number): boolean {
  return world.carts.some(
    (c) => Math.abs(c.x - x) < 0.65 && Math.abs(c.y - y) < 0.85 && Math.abs(c.z - z) < 0.65
  );
}

function getSignalGoingIntoBlock(
  world: RedstoneWorld,
  x: number,
  y: number,
  z: number,
  ignoreDir?: RedstoneFacing,
  dustOnlySide = false
): number {
  let maxSig = 0;

  if (dustOnlySide) {
    for (const c of CARDINALS) {
      if (ignoreDir && c.dir === ignoreDir) continue;
      const nb = getBlockFast(world, x + c.dx, y, z + c.dz);
      if (nb.type === 'redstone_dust') maxSig = Math.max(maxSig, nb.power);
      else if (nb.type === 'redstone_block') maxSig = 15;
      else if (nb.type === 'repeater' && nb.facing === oppositeFacing(c.dir) && nb.powered) maxSig = 15;
      else if (nb.type === 'comparator' && nb.facing === oppositeFacing(c.dir)) {
        maxSig = Math.max(maxSig, nb.power);
      }
    }
    return maxSig;
  }

  for (const d of DIRS6) {
    if (ignoreDir && d.dir === ignoreDir) continue;
    const nx = x + d.dx;
    const ny = y + d.dy;
    const nz = z + d.dz;
    const nb = getBlockFast(world, nx, ny, nz);
    const dirIntoCenter = oppositeFacing(d.dir);

    if (nb.type === 'redstone_block') {
      maxSig = Math.max(maxSig, 15);
    } else if (
      (nb.type === 'lever' ||
        nb.type === 'button' ||
        nb.type === 'oak_pressure_plate' ||
        nb.type === 'stone_pressure_plate' ||
        nb.type === 'detector_rail' ||
        nb.type === 'sculk_sensor' ||
        nb.type === 'lightning_rod' ||
        nb.type === 'daylight_detector') &&
      nb.powered
    ) {
      maxSig = Math.max(maxSig, nb.power || 15);
    } else if (nb.type === 'target' && nb.timerTicks > 0) {
      maxSig = Math.max(maxSig, nb.power || 15);
    } else if (nb.type === 'redstone_torch' && nb.powered) {
      const [hx, hy, hz] = getAttachedHostCoords(nx, ny, nz, nb.facing);
      if (!(hx === x && hy === y && hz === z)) {
        maxSig = Math.max(maxSig, 15);
      }
    } else if (nb.type === 'repeater' && nb.facing === dirIntoCenter && nb.powered) {
      maxSig = Math.max(maxSig, 15);
    } else if (nb.type === 'comparator' && nb.facing === dirIntoCenter && nb.power > 0) {
      maxSig = Math.max(maxSig, nb.power);
    } else if (nb.type === 'observer' && oppositeFacing(nb.facing) === dirIntoCenter && nb.powered) {
      maxSig = Math.max(maxSig, 15);
    } else if (nb.type === 'redstone_dust' && nb.power > 0) {
      if (d.dir === 'up') {
        maxSig = Math.max(maxSig, nb.power);
      } else if (d.dir !== 'down') {
        const c = nb.connections;
        const none = !c.n && !c.s && !c.e && !c.w;
        const pointsInto =
          (dirIntoCenter === 'n' && c.n) ||
          (dirIntoCenter === 's' && c.s) ||
          (dirIntoCenter === 'e' && c.e) ||
          (dirIntoCenter === 'w' && c.w);
        const opp = oppositeFacing(dirIntoCenter) as HorizontalFacing;
        const linearThrough = c[opp] && !pointsInto;
        if (none || pointsInto || !linearThrough) {
          maxSig = Math.max(maxSig, nb.power);
        }
      }
    } else if (isSolidConductor(nb.type)) {
      const blkPow = Math.max(nb.strongPower, nb.weakPower);
      if (blkPow > 0) {
        maxSig = Math.max(maxSig, blkPow);
      }
    }
  }
  return maxSig;
}

/**
 * Fast in-place Redstone network evaluation using single-pass sparse indexing (skips all air & passive solid cells).
 */
export function evaluateRedstoneNetworkInPlace(nextWorld: RedstoneWorld): RedstoneWorld {
  const w = nextWorld.width;
  const d = nextWorld.depth;
  const wh = w * d;
  const nextBlocks = nextWorld.blocks;
  const total = nextBlocks.length;

  const dustCoords: number[] = [];
  const sourceCoords: number[] = [];
  const railCoords: number[] = [];
  const consumerCoords: number[] = [];
  const hasCarts = nextWorld.carts.length > 0;

  for (let i = 0; i < total; i++) {
    const b = nextBlocks[i];
    if (b.type === 'air') continue;
    b.strongPower = b.type === 'redstone_block' ? 15 : 0;
    b.weakPower = 0;
    switch (b.type) {
      case 'redstone_dust':
        b.power = 0;
        b.powered = false;
        dustCoords.push(i);
        break;
      case 'daylight_detector':
        b.powered = true;
        b.power = 15;
        break;
      case 'detector_rail': {
        if (hasCarts) {
          const y = Math.floor(i / wh);
          const rem = i - y * wh;
          const z = Math.floor(rem / w);
          const x = rem - z * w;
          const active = isCartOverCell(nextWorld, x, y, z);
          b.powered = active;
          b.power = active ? 15 : 0;
        } else {
          b.powered = false;
          b.power = 0;
        }
        if (b.powered) sourceCoords.push(i);
        break;
      }
      case 'target':
        b.powered = b.timerTicks > 0;
        b.power = b.powered ? b.power || 15 : 0;
        break;
      case 'lever':
      case 'button':
      case 'oak_pressure_plate':
      case 'stone_pressure_plate':
      case 'redstone_torch':
      case 'repeater':
      case 'observer':
        if (b.powered) sourceCoords.push(i);
        break;
      case 'comparator':
        if (b.power > 0) sourceCoords.push(i);
        break;
      case 'powered_rail':
      case 'activator_rail':
        railCoords.push(i);
        break;
      case 'redstone_lamp':
      case 'iron_door':
      case 'iron_trapdoor':
      case 'oak_door':
      case 'oak_trapdoor':
      case 'fence_gate':
        consumerCoords.push(i);
        break;
      default:
        break;
    }
  }

  // Pass 1: Strong power on solid conductive blocks from active sources
  for (let k = 0; k < sourceCoords.length; k++) {
    const i = sourceCoords[k];
    const b = nextBlocks[i];
    const y = Math.floor(i / wh);
    const rem = i - y * wh;
    const z = Math.floor(rem / w);
    const x = rem - z * w;
    if ((b.type === 'lever' || b.type === 'button') && b.powered) {
      const [hx, hy, hz] = getAttachedHostCoords(x, y, z, b.facing);
      const host = getBlockFast(nextWorld, hx, hy, hz);
      if (host !== AIR_READONLY && isSolidConductor(host.type)) host.strongPower = 15;
    } else if (
      (b.type === 'oak_pressure_plate' || b.type === 'stone_pressure_plate' || b.type === 'detector_rail') &&
      b.powered
    ) {
      const below = getBlockFast(nextWorld, x, y - 1, z);
      if (below !== AIR_READONLY && isSolidConductor(below.type)) below.strongPower = 15;
    } else if (b.type === 'redstone_torch' && b.powered) {
      const above = getBlockFast(nextWorld, x, y + 1, z);
      if (above !== AIR_READONLY && isSolidConductor(above.type)) above.strongPower = 15;
    } else if (b.type === 'repeater' && b.powered) {
      const [dx, dy, dz] = facingToDelta(b.facing);
      const front = getBlockFast(nextWorld, x + dx, y + dy, z + dz);
      if (front !== AIR_READONLY && isSolidConductor(front.type)) front.strongPower = 15;
    } else if (b.type === 'comparator' && b.power > 0) {
      const [dx, dy, dz] = facingToDelta(b.facing);
      const front = getBlockFast(nextWorld, x + dx, y + dy, z + dz);
      if (front !== AIR_READONLY && isSolidConductor(front.type)) {
        front.strongPower = Math.max(front.strongPower, b.power);
      }
    } else if (b.type === 'observer' && b.powered) {
      const [dx, dy, dz] = facingToDelta(oppositeFacing(b.facing));
      const back = getBlockFast(nextWorld, x + dx, y + dy, z + dz);
      if (back !== AIR_READONLY && isSolidConductor(back.type)) back.strongPower = 15;
    }
  }

  // Pass 2: Precompute dust connections + seed dust BFS
  const queue: Array<{ x: number; y: number; z: number; power: number }> = [];
  for (let k = 0; k < dustCoords.length; k++) {
    const i = dustCoords[k];
    const b = nextBlocks[i];
    const y = Math.floor(i / wh);
    const rem = i - y * wh;
    const z = Math.floor(rem / w);
    const x = rem - z * w;
    b.connections = computeDustConnectionsForCell(nextWorld, x, y, z);

    let seed = 0;
    for (const dir of DIRS6) {
      const nb = getBlockFast(nextWorld, x + dir.dx, y + dir.dy, z + dir.dz);
      if (nb.type === 'air') continue;
      const intoCenter = oppositeFacing(dir.dir);
      if (nb.type === 'redstone_block') seed = Math.max(seed, 15);
      else if (
        (nb.type === 'lever' ||
          nb.type === 'button' ||
          nb.type === 'detector_rail' ||
          nb.type === 'oak_pressure_plate' ||
          nb.type === 'stone_pressure_plate' ||
          nb.type === 'daylight_detector' ||
          nb.type === 'sculk_sensor' ||
          nb.type === 'lightning_rod') &&
        nb.powered
      ) {
        seed = Math.max(seed, nb.power || 15);
      } else if (nb.type === 'target' && nb.timerTicks > 0) {
        seed = Math.max(seed, nb.power || 15);
      } else if (nb.type === 'redstone_torch' && nb.powered) {
        seed = Math.max(seed, 15);
      } else if (nb.type === 'repeater' && nb.facing === intoCenter && nb.powered) {
        seed = Math.max(seed, 15);
      } else if (nb.type === 'comparator' && nb.facing === intoCenter && nb.power > 0) {
        seed = Math.max(seed, nb.power);
      } else if (nb.type === 'observer' && oppositeFacing(nb.facing) === intoCenter && nb.powered) {
        seed = Math.max(seed, 15);
      } else if (isSolidConductor(nb.type) && nb.strongPower > 0) {
        seed = Math.max(seed, nb.strongPower);
      }
    }
    if (seed > 0) {
      b.power = seed;
      b.powered = true;
      queue.push({ x, y, z, power: seed });
    }
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.power <= 1) continue;
    const nextPow = cur.power - 1;
    const aboveCur = getBlockFast(nextWorld, cur.x, cur.y + 1, cur.z);
    const canClimbUp = !isSolidConductor(aboveCur.type);

    for (const c of CARDINALS) {
      const nx = cur.x + c.dx;
      const nz = cur.z + c.dz;

      const flat = getBlockFast(nextWorld, nx, cur.y, nz);
      if (flat.type === 'redstone_dust' && flat.power < nextPow) {
        flat.power = nextPow;
        flat.powered = true;
        queue.push({ x: nx, y: cur.y, z: nz, power: nextPow });
      }

      if (canClimbUp) {
        const up = getBlockFast(nextWorld, nx, cur.y + 1, nz);
        if (up.type === 'redstone_dust' && up.power < nextPow) {
          up.power = nextPow;
          up.powered = true;
          queue.push({ x: nx, y: cur.y + 1, z: nz, power: nextPow });
        }
      }

      if (!isSolidConductor(flat.type)) {
        const down = getBlockFast(nextWorld, nx, cur.y - 1, nz);
        if (down.type === 'redstone_dust' && down.power < nextPow) {
          down.power = nextPow;
          down.powered = true;
          queue.push({ x: nx, y: cur.y - 1, z: nz, power: nextPow });
        }
      }
    }
  }

  // Pass 3: Weak power on solid opaque blocks
  for (let k = 0; k < dustCoords.length; k++) {
    const i = dustCoords[k];
    const b = nextBlocks[i];
    if (b.power <= 0) continue;
    const y = Math.floor(i / wh);
    const rem = i - y * wh;
    const z = Math.floor(rem / w);
    const x = rem - z * w;

    const below = getBlockFast(nextWorld, x, y - 1, z);
    if (below !== AIR_READONLY && isSolidConductor(below.type)) {
      below.weakPower = Math.max(below.weakPower, b.power);
    }

    const c = b.connections;
    const isDot = !c.n && !c.s && !c.e && !c.w;
    for (const card of CARDINALS) {
      const nb = getBlockFast(nextWorld, x + card.dx, y, z + card.dz);
      if (nb === AIR_READONLY || !isSolidConductor(nb.type)) continue;
      const opp = oppositeFacing(card.dir) as HorizontalFacing;
      const pointsIn = c[card.dir] || (c[opp] && !c.n === !c.s && !c.e === !c.w);
      const orthogonalOnly =
        card.dir === 'n' || card.dir === 's'
          ? !c.n && !c.s && (c.e || c.w)
          : !c.e && !c.w && (c.n || c.s);
      if (isDot || (!orthogonalOnly && (c[card.dir] || c[opp])) || pointsIn) {
        nb.weakPower = Math.max(nb.weakPower, b.power);
      }
    }
  }

  // Pass 4: Update Powered Rail / Activator Rail propagation (up to 8 blocks along connected line)
  const railQueue: Array<{ x: number; y: number; z: number; dist: number }> = [];
  for (let k = 0; k < railCoords.length; k++) {
    const i = railCoords[k];
    const b = nextBlocks[i];
    const y = Math.floor(i / wh);
    const rem = i - y * wh;
    const z = Math.floor(rem / w);
    const x = rem - z * w;
    let directSig = Math.max(b.strongPower, b.weakPower, getSignalGoingIntoBlock(nextWorld, x, y, z));
    if (directSig === 0) {
      for (const dir of DIRS6) {
        const nb = getBlockFast(nextWorld, x + dir.dx, y + dir.dy, z + dir.dz);
        if (nb.type === 'redstone_dust' && nb.power > 0) {
          directSig = Math.max(directSig, nb.power);
        }
      }
    }
    if (directSig > 0) {
      b.powered = true;
      b.power = 15;
      railQueue.push({ x, y, z, dist: 0 });
    } else {
      b.powered = false;
      b.power = 0;
    }
  }
  let railHead = 0;
  while (railHead < railQueue.length) {
    const rq = railQueue[railHead++];
    if (rq.dist >= 8) continue;
    const curType = getBlockFast(nextWorld, rq.x, rq.y, rq.z).type;
    for (const c of CARDINALS) {
      const nb = getBlockFast(nextWorld, rq.x + c.dx, rq.y, rq.z + c.dz);
      if (nb.type === curType && !nb.powered) {
        nb.powered = true;
        nb.power = 15;
        railQueue.push({ x: rq.x + c.dx, y: rq.y, z: rq.z + c.dz, dist: rq.dist + 1 });
      }
    }
  }

  // Pass 5: Update Redstone Lamps, Doors, Trapdoors, Fence Gates
  for (let k = 0; k < consumerCoords.length; k++) {
    const i = consumerCoords[k];
    const b = nextBlocks[i];
    const y = Math.floor(i / wh);
    const rem = i - y * wh;
    const z = Math.floor(rem / w);
    const x = rem - z * w;
    if (b.type === 'redstone_lamp') {
      const sig = Math.max(b.strongPower, b.weakPower, getSignalGoingIntoBlock(nextWorld, x, y, z));
      b.powered = sig > 0;
      b.power = sig;
    } else {
      const sig = Math.max(b.strongPower, b.weakPower, getSignalGoingIntoBlock(nextWorld, x, y, z));
      if (sig > 0) {
        b.powered = true;
        b.open = true;
      } else if (b.powered) {
        b.powered = false;
        b.open = false;
      }
    }
  }

  return nextWorld;
}

/**
 * Recompute instantaneous Redstone power distribution across the entire 3D grid.
 */
export function evaluateRedstoneNetwork(world: RedstoneWorld): RedstoneWorld {
  return evaluateRedstoneNetworkInPlace(cloneWorldShallow(world));
}

function getObserverWatchSignature(world: RedstoneWorld, x: number, y: number, z: number, facing: RedstoneFacing): string {
  const [dx, dy, dz] = facingToDelta(facing);
  const b = getBlockAt(world, x + dx, y + dy, z + dz);
  return `${b.type}:${b.facing}:${b.powered ? 1 : 0}:${b.power}:${b.extended ? 1 : 0}:${b.delay}:${b.mode}:${b.fluidLevel}:${b.open ? 1 : 0}`;
}

function isExtendedPistonHeadAt(world: RedstoneWorld, x: number, y: number, z: number): boolean {
  for (const d of DIRS6) {
    const px = x - d.dx;
    const py = y - d.dy;
    const pz = z - d.dz;
    if (!inBounds(world, px, py, pz)) continue;
    const pb = getBlockAt(world, px, py, pz);
    if ((pb.type === 'piston' || pb.type === 'sticky_piston') && pb.extended && pb.facing === d.dir) {
      return true;
    }
  }
  return false;
}

function collectPistonPushBlocks(
  world: RedstoneWorld,
  startX: number,
  startY: number,
  startZ: number,
  dx: number,
  dy: number,
  dz: number,
  originX?: number,
  originY?: number,
  originZ?: number
): Array<{ x: number; y: number; z: number }> | null {
  if (isExtendedPistonHeadAt(world, startX, startY, startZ)) return null;
  const start = getBlockAt(world, startX, startY, startZ);
  if (start.type === 'air' || isFluidBlock(start.type)) return [];

  const visited = new Set<string>();
  const ordered: Array<{ x: number; y: number; z: number }> = [];
  const bfsQueue: Array<{ x: number; y: number; z: number }> = [{ x: startX, y: startY, z: startZ }];

  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  visited.add(key(startX, startY, startZ));

  while (bfsQueue.length > 0) {
    const cur = bfsQueue.shift()!;
    if (!inBounds(world, cur.x, cur.y, cur.z) || cur.y === 0) return null;
    if (cur.x === originX && cur.y === originY && cur.z === originZ) return null;
    if (isExtendedPistonHeadAt(world, cur.x, cur.y, cur.z)) return null;
    const blk = getBlockAt(world, cur.x, cur.y, cur.z);
    if (blk.type === 'air' || isFluidBlock(blk.type)) continue;
    if (isImmovableBlock(blk)) return null;
    ordered.push(cur);
    if (ordered.length > 12) return null;

    const nx = cur.x + dx;
    const ny = cur.y + dy;
    const nz = cur.z + dz;
    if (!inBounds(world, nx, ny, nz) || ny === 0) return null;
    if (nx === originX && ny === originY && nz === originZ) return null;
    if (isExtendedPistonHeadAt(world, nx, ny, nz)) return null;
    const nb = getBlockAt(world, nx, ny, nz);
    if (nb.type !== 'air' && !isFluidBlock(nb.type) && !visited.has(key(nx, ny, nz))) {
      visited.add(key(nx, ny, nz));
      bfsQueue.push({ x: nx, y: ny, z: nz });
    }

    // Slime block & Honey block pull adjacent non-glazed circuit blocks (slime & honey don't stick to each other!)
    if (blk.type === 'slime_block' || blk.type === 'honey_block') {
      for (const d of DIRS6) {
        const ax = cur.x + d.dx;
        const ay = cur.y + d.dy;
        const az = cur.z + d.dz;
        if (!inBounds(world, ax, ay, az) || ay === 0) continue;
        if (ax === originX && ay === originY && az === originZ) continue;
        const adj = getBlockAt(world, ax, ay, az);
        if (adj.type === 'air' || isFluidBlock(adj.type)) continue;
        if (BLOCK_META_MAP[adj.type]?.nonStick) continue;
        if (
          (blk.type === 'slime_block' && adj.type === 'honey_block') ||
          (blk.type === 'honey_block' && adj.type === 'slime_block')
        ) {
          continue;
        }
        if (!isImmovableBlock(adj) && !visited.has(key(ax, ay, az))) {
          visited.add(key(ax, ay, az));
          bfsQueue.push({ x: ax, y: ay, z: az });
        }
      }
    }
  }

  return ordered;
}

function isPositionSubmergedInFluid(world: RedstoneWorld, x: number, y: number, z: number): boolean {
  const gx = Math.round(x);
  const gy = Math.round(y);
  const gz = Math.round(z);
  if (isFluidBlock(getBlockAt(world, gx, gy, gz).type)) return true;
  // Also check cell centered if between integer grid
  const fx = Math.floor(x + 0.5);
  const fy = Math.floor(y + 0.5);
  const fz = Math.floor(z + 0.5);
  return isFluidBlock(getBlockAt(world, fx, fy, fz).type);
}

/**
 * Trigger a real Java Edition explosion inside `world` (mutable helper on cloned world).
 * - If inside Water or Lava: 0 blocks are destroyed ("tnt ko phá block đc trong nước"), yet Arrow knockback STILL applies!
 * - Otherwise breaks non-immune blocks within blast rays, chains TNT & End Crystals.
 * - Boosts all nearby Arrows via exact formula:
 *     Δv = (1 - d/(2P)) * Exposure * k * û * stackCount
 */
export function applyExplosionInPlace(
  world: RedstoneWorld,
  pos: Vec3,
  sourceType: ExplosionSourceType,
  opts: { stackCount?: number; fallbackDir?: Vec3 } = {}
): ExplosionEvent {
  const spec = EXPLOSION_SPECS[sourceType];
  const stackCount = Math.max(1, Math.floor(opts.stackCount ?? 1));
  const inWater = isPositionSubmergedInFluid(world, pos.x, pos.y, pos.z);
  let blocksBroken = 0;

  // 1. Block destruction: TNT/Creeper/etc. break 0 blocks in water, whereas TNT Minecart CAN break solid blocks without ever removing water/lava blocks!
  const allowBlockDestruction = spec.destroysBlocks && (!inWater || sourceType === 'tnt_minecart');
  if (allowBlockDestruction) {
    const rInt = Math.ceil(spec.powerP * 1.4);
    const toBreak: Array<{ x: number; y: number; z: number; igniteTnt: boolean }> = [];
    const cx = Math.round(pos.x);
    const cy = Math.round(pos.y);
    const cz = Math.round(pos.z);

    for (let dy = -rInt; dy <= rInt; dy++) {
      for (let dz = -rInt; dz <= rInt; dz++) {
        for (let dx = -rInt; dx <= rInt; dx++) {
          const bx = cx + dx;
          const by = cy + dy;
          const bz = cz + dz;
          if (!inBounds(world, bx, by, bz) || by === 0) continue; // Keep floor bedrock intact
          const blk = getBlockAt(world, bx, by, bz);
          if (blk.type === 'air' || isFluidBlock(blk.type)) continue; // Never destroy water or lava blocks!
          const dist = Math.hypot(bx - pos.x, by - pos.y, bz - pos.z);
          if (dist > spec.powerP * 1.35) continue;

          // Raymarch blast ray: water shields normal TNT, while TNT Minecart penetrates water to break solid blocks without removing water
          const steps = Math.max(1, Math.ceil(dist * 3));
          let rayIntensity = spec.powerP * (1.15 - (dist / (spec.powerP * 1.6)) * 0.45);
          let shielded = false;
          for (let s = 1; s <= steps; s++) {
            const t = s / steps;
            const rx = Math.round(pos.x + (bx - pos.x) * t);
            const ry = Math.round(pos.y + (by - pos.y) * t);
            const rz = Math.round(pos.z + (bz - pos.z) * t);
            const rb = getBlockAt(world, rx, ry, rz);
            if (isFluidBlock(rb.type)) {
              if (sourceType !== 'tnt_minecart') {
                shielded = true;
                break;
              }
              continue;
            }
            const res = BLOCK_META_MAP[rb.type]?.blastResistance ?? 2;
            if (res >= 100) {
              shielded = true;
              break;
            }
            if (rb.type !== 'air' && (rx !== bx || ry !== by || rz !== bz)) {
              rayIntensity -= (res * 0.28 + 0.3) * 0.35;
              if (rayIntensity <= 0) {
                shielded = true;
                break;
              }
            }
          }

          if (shielded) continue;
          const targetRes = BLOCK_META_MAP[blk.type]?.blastResistance ?? 2;
          if (targetRes < 100 && rayIntensity > targetRes * 0.22) {
            toBreak.push({ x: bx, y: by, z: bz, igniteTnt: blk.type === 'tnt' });
          }
        }
      }
    }

    let chainedInThisBlast = 0;
    for (const item of toBreak) {
      setBlockInPlace(world, item.x, item.y, item.z, createRedstoneBlock('air'));
      blocksBroken++;
      if (
        item.igniteTnt &&
        chainedInThisBlast < REDSTONE_SAFETY_CAPS.MAX_CHAIN_IGNITE_PER_EXPLOSION &&
        world.primedTnts.length < REDSTONE_SAFETY_CAPS.MAX_PRIMED_TNT
      ) {
        chainedInThisBlast++;
        world.primedTnts.push({
          id: world.nextEntityId++,
          x: item.x,
          y: item.y,
          z: item.z,
          vx: (Math.random() - 0.5) * 0.15,
          vy: 0.18,
          vz: (Math.random() - 0.5) * 0.15,
          fuseTicks: 8,
          inWater: false,
        });
      }
    }

    // Unstick arrows whose supporting block was destroyed
    for (const arrow of world.arrows) {
      if (arrow.stuck && arrow.stuckAt) {
        const b = getBlockAt(world, arrow.stuckAt.x, arrow.stuckAt.y, arrow.stuckAt.z);
        if (b.type === 'air') {
          arrow.stuck = false;
          arrow.stuckAt = undefined;
        }
      }
    }
  }

  // 2. Chain ignite nearby TNT Carts
  for (const cart of world.carts) {
    if (cart.kind === 'tnt_minecart' && !cart.primed) {
      const d = Math.hypot(cart.x - pos.x, cart.y - pos.y, cart.z - pos.z);
      if (d <= spec.radius) {
        cart.primed = true;
        cart.fuseTicks = 1;
      }
    }
  }

  // 3. Exact Java Arrow Impulse & Exposure calculation
  let arrowsBoosted = 0;
  let maxResultSpeed = 0;
  let maxResultDamageHp = 0;

  for (const arrow of world.arrows) {
    const dist = Math.hypot(arrow.x - pos.x, arrow.y - pos.y, arrow.z - pos.z);
    if (dist >= spec.radius) continue;

    const exposure = computeExplosionExposure(pos, { x: arrow.x, y: arrow.y, z: arrow.z }, (gx, gy, gz) =>
      isBlastOpaqueOccluder(getBlockAt(world, gx, gy, gz))
    );
    const delta = computeExplosionKnockbackDelta({
      explosionPos: pos,
      targetPos: { x: arrow.x, y: arrow.y, z: arrow.z },
      sourceType,
      exposure,
      stackCount,
      fallbackDir: opts.fallbackDir,
    });

    if (delta.factor > 0 && exposure > 0) {
      arrow.stuck = false;
      arrow.stuckAt = undefined;
      arrow.vx += delta.dx;
      arrow.vy += delta.dy;
      arrow.vz += delta.dz;
      arrow.lastExposure = exposure;

      const stats = computeArrowDamage(arrow.vx, arrow.vy, arrow.vz, arrow.powerLevel, arrow.crit);
      arrow.peakSpeedPerTick = Math.max(arrow.peakSpeedPerTick, stats.speedPerTick);
      arrow.lastDamageHp = stats.damageHp;
      arrowsBoosted++;
      maxResultSpeed = Math.max(maxResultSpeed, stats.speedPerTick);
      maxResultDamageHp = Math.max(maxResultDamageHp, stats.damageHp);
    }
  }

  const event: ExplosionEvent = {
    id: world.nextEntityId++,
    x: pos.x,
    y: pos.y,
    z: pos.z,
    sourceType,
    powerP: spec.powerP,
    radius: spec.radius,
    knockbackK: spec.knockbackK,
    stackCount,
    inWater,
    blocksBroken,
    ageTicks: 0,
    arrowsBoosted,
    maxResultSpeed,
    maxResultDamageHp,
  };
  if (world.explosions.length >= REDSTONE_SAFETY_CAPS.MAX_EXPLOSION_EVENTS) {
    world.explosions.splice(0, world.explosions.length - REDSTONE_SAFETY_CAPS.MAX_EXPLOSION_EVENTS + 1);
  }
  world.explosions.push(event);
  return event;
}

export function triggerExplosion(
  world: RedstoneWorld,
  pos: Vec3,
  sourceType: ExplosionSourceType,
  opts: { stackCount?: number; fallbackDir?: Vec3 } = {}
): { world: RedstoneWorld; event: ExplosionEvent } {
  const copy = cloneWorldShallow(world);
  const event = applyExplosionInPlace(copy, pos, sourceType, opts);
  return { world: evaluateRedstoneNetwork(copy), event };
}

export function spawnMinecartOnRail(
  world: RedstoneWorld,
  x: number,
  y: number,
  z: number,
  kind: MinecartKind = 'minecart',
  count = 1
): RedstoneWorld {
  if (!inBounds(world, x, y, z)) return world;
  const copy = cloneWorldShallow(world);
  const n = Math.max(1, Math.min(64, Math.floor(count)));
  for (let i = 0; i < n; i++) {
    copy.carts.push({
      id: copy.nextEntityId++,
      kind,
      x,
      y,
      z,
      vx: 0,
      vy: 0,
      vz: 0,
      primed: false,
      fuseTicks: 0,
    });
  }
  return evaluateRedstoneNetwork(copy);
}

export function spawnProjectile(
  world: RedstoneWorld,
  kind: MinecraftProjectileKind,
  origin: Vec3,
  velocity: Vec3,
  opts: { powerLevel?: number; crit?: boolean; count?: number } = {}
): RedstoneWorld {
  const copy = cloneWorldShallow(world);
  const spec = PROJECTILE_SPECS[kind];
  const spd = Math.hypot(velocity.x, velocity.y, velocity.z);
  const dmgHp =
    kind === 'arrow'
      ? computeArrowDamage(velocity.x, velocity.y, velocity.z, opts.powerLevel ?? 0, opts.crit ?? false).damageHp
      : kind === 'trident'
        ? Math.ceil(spec.baseDamage + spd)
        : Math.ceil(spec.baseDamage);
  const count = Math.max(1, Math.min(128, Math.floor(opts.count ?? 1)));
  const submerged = isPositionSubmergedInFluid(copy, origin.x, origin.y, origin.z);
  for (let i = 0; i < count; i++) {
    copy.arrows.push({
      id: copy.nextEntityId++,
      kind,
      x: origin.x,
      y: origin.y,
      z: origin.z,
      vx: velocity.x,
      vy: velocity.y,
      vz: velocity.z,
      powerLevel: opts.powerLevel ?? 0,
      crit: Boolean(opts.crit),
      stuck: false,
      stuckAge: 0,
      inWater: submerged,
      lastExposure: 1,
      peakSpeedPerTick: spd,
      lastDamageHp: dmgHp,
      trail: [[origin.x, origin.y, origin.z]],
    });
  }
  return copy;
}

export function spawnArrowProjectile(
  world: RedstoneWorld,
  origin: Vec3,
  velocity: Vec3,
  opts: { powerLevel?: number; crit?: boolean } = {}
): RedstoneWorld {
  return spawnProjectile(world, 'arrow', origin, velocity, {
    powerLevel: opts.powerLevel ?? 5,
    crit: opts.crit ?? false,
  });
}

function computeFedFluidSet(world: RedstoneWorld, fluidType: 'water' | 'lava'): Set<number> {
  const maxSpread = fluidType === 'water' ? 7 : 3;
  const fed = new Set<number>();
  const q: Array<[number, number, number, number]> = [];
  const encode = (x: number, y: number, z: number) => (y * world.depth + z) * world.width + x;

  for (let y = world.height - 1; y >= 1; y--) {
    for (let z = 0; z < world.depth; z++) {
      for (let x = 0; x < world.width; x++) {
        const b = getBlockAt(world, x, y, z);
        if (b.type === fluidType && b.fluidLevel === 0) {
          const k = encode(x, y, z);
          if (!fed.has(k)) {
            fed.add(k);
            q.push([x, y, z, 0]);
          }
        }
      }
    }
  }

  let head = 0;
  while (head < q.length) {
    const [cx, cy, cz, lvl] = q[head++];
    // Vertical flow down
    if (cy > 1) {
      const below = getBlockAt(world, cx, cy - 1, cz);
      if (below.type === fluidType && below.fluidLevel > 0) {
        const bk = encode(cx, cy - 1, cz);
        if (!fed.has(bk)) {
          fed.add(bk);
          q.push([cx, cy - 1, cz, below.fluidLevel]);
        }
      }
    }
    if (lvl < maxSpread) {
      for (const c of CARDINALS) {
        const nx = cx + c.dx;
        const nz = cz + c.dz;
        if (!inBounds(world, nx, cy, nz)) continue;
        const nb = getBlockAt(world, nx, cy, nz);
        if (nb.type === fluidType && nb.fluidLevel > lvl) {
          const nk = encode(nx, cy, nz);
          if (!fed.has(nk)) {
            fed.add(nk);
            q.push([nx, cy, nz, nb.fluidLevel]);
          }
        }
      }
    }
  }
  return fed;
}

function stepFluidsInPlace(world: RedstoneWorld, fluidCoords?: number[]): void {
  const tickWater = world.tickCount % 2 === 0;
  const tickLava = world.tickCount % 5 === 0;
  if (!tickWater && !tickLava) return;

  const w = world.width;
  const wh = w * world.depth;
  const activeIndices: number[] = fluidCoords ?? [];
  if (!fluidCoords) {
    for (let i = 0; i < world.blocks.length; i++) {
      const t = world.blocks[i].type;
      if (t === 'water' || t === 'lava') activeIndices.push(i);
    }
  }
  if (activeIndices.length === 0) return;

  let hasWater = false;
  let hasLava = false;
  for (let k = 0; k < activeIndices.length; k++) {
    const t = world.blocks[activeIndices[k]].type;
    if (t === 'water') hasWater = true;
    else if (t === 'lava') hasLava = true;
  }

  const fedWater = tickWater && hasWater ? computeFedFluidSet(world, 'water') : null;
  const fedLava = tickLava && hasLava ? computeFedFluidSet(world, 'lava') : null;

  const updates: Array<{ x: number; y: number; z: number; block: RedstoneBlock }> = [];
  for (let k = 0; k < activeIndices.length; k++) {
    if (updates.length >= REDSTONE_SAFETY_CAPS.MAX_FLUID_UPDATES_PER_TICK) break;
    const cellKey = activeIndices[k];
    const b = world.blocks[cellKey];
    if (b.type !== 'water' && b.type !== 'lava') continue;
    if (b.type === 'water' && !tickWater) continue;
    if (b.type === 'lava' && !tickLava) continue;

    const y = Math.floor(cellKey / wh);
    if (y < 1) continue;
    const rem = cellKey - y * wh;
    const z = Math.floor(rem / w);
    const x = rem - z * w;

    // Check Water + Lava reaction -> Obsidian or Cobblestone
    for (const d of DIRS6) {
      const nx = x + d.dx;
      const ny = y + d.dy;
      const nz = z + d.dz;
      if (!inBounds(world, nx, ny, nz) || ny === 0) continue;
      const nb = getBlockFast(world, nx, ny, nz);
      if (b.type === 'water' && nb.type === 'lava') {
        updates.push({
          x: nx,
          y: ny,
          z: nz,
          block: createRedstoneBlock(nb.fluidLevel === 0 ? 'obsidian' : 'cobblestone'),
        });
      } else if (b.type === 'lava' && nb.type === 'water' && d.dir === 'down') {
        updates.push({
          x: nx,
          y: ny,
          z: nz,
          block: createRedstoneBlock('stone'),
        });
      }
    }

    const maxSpread = b.type === 'water' ? 7 : 3;
    const fedSet = b.type === 'water' ? fedWater : fedLava;

    // Flowing fluid not connected to an active source dries up cleanly ("bị rút cạn")
    if (b.fluidLevel > 0 && fedSet && !fedSet.has(cellKey)) {
      const nextDry = b.fluidLevel + 3;
      updates.push({
        x,
        y,
        z,
        block:
          nextDry > maxSpread || b.fluidLevel >= maxSpread
            ? createRedstoneBlock('air')
            : createRedstoneBlock(b.type, { fluidLevel: nextDry }),
      });
      continue;
    }

    // Flow straight down first
    if (y > 1) {
      const below = getBlockFast(world, x, y - 1, z);
      if (below.type === 'air' || below.type === 'redstone_dust') {
        updates.push({
          x,
          y: y - 1,
          z,
          block: createRedstoneBlock(b.type, { fluidLevel: 1 }),
        });
        continue;
      } else if (below.type === b.type) {
        continue;
      }
    }

    // Spread horizontally if fluidLevel < maxSpread
    if (b.fluidLevel < maxSpread) {
      const nextLvl = b.fluidLevel + 1;
      for (const c of CARDINALS) {
        const nx = x + c.dx;
        const nz = z + c.dz;
        if (!inBounds(world, nx, y, nz)) continue;
        const nb = getBlockFast(world, nx, y, nz);
        if (nb.type === 'air' || (nb.type === b.type && nb.fluidLevel > nextLvl)) {
          updates.push({
            x: nx,
            y,
            z: nz,
            block: createRedstoneBlock(b.type, { fluidLevel: nextLvl }),
          });
        }
      }
    }
  }

  for (const u of updates) {
    setBlockInPlace(world, u.x, u.y, u.z, u.block);
  }
}

function stepMinecartsAndArrowsInPlace(world: RedstoneWorld): void {
  // 1. Step Minecarts (rail propulsion, gravity/falling, wall crash & entity collision detonation)
  for (const cart of world.carts) {
    const gx = Math.round(cart.x);
    const gz = Math.round(cart.z);
    const gy = Math.round(cart.y);
    const rail = getBlockAt(world, gx, gy, gz);

    if (rail.type === 'lava' && cart.kind === 'tnt_minecart') {
      cart.primed = true;
      cart.fuseTicks = 1;
    }

    if (isRailBlock(rail.type)) {
      cart.vy = 0;
      cart.fallDistance = 0;
      if (rail.type === 'powered_rail') {
        if (rail.powered) {
          const sp = Math.hypot(cart.vx, cart.vz);
          if (sp < 0.03) {
            const isStopper = (cx: number, cy: number, cz: number): boolean => {
              if (!inBounds(world, cx, cy, cz)) return true;
              const nb = getBlockAt(world, cx, cy, cz);
              return (isFullBlock(nb.type) || isStairsBlock(nb.type)) && !isRailBlock(nb.type) && !isFluidBlock(nb.type);
            };
            const hasRailX =
              isRailBlock(getBlockAt(world, gx - 1, gy, gz).type) ||
              isRailBlock(getBlockAt(world, gx + 1, gy, gz).type);
            const hasRailZ =
              isRailBlock(getBlockAt(world, gx, gy, gz - 1).type) ||
              isRailBlock(getBlockAt(world, gx, gy, gz + 1).type);
            let axis: 'x' | 'z' =
              rail.facing === 'e' || rail.facing === 'w'
                ? 'x'
                : rail.facing === 'n' || rail.facing === 's'
                  ? 'z'
                  : hasRailX
                    ? 'x'
                    : 'z';
            if (axis === 'z' && !hasRailZ && hasRailX) axis = 'x';
            if (axis === 'x' && !hasRailX && hasRailZ) axis = 'z';

            if (axis === 'x') {
              const westStop = isStopper(gx - 1, gy, gz);
              const eastStop = isStopper(gx + 1, gy, gz);
              if (westStop && !eastStop) cart.vx = 0.35;
              else if (eastStop && !westStop) cart.vx = -0.35;
              else cart.vx = (rail.facing === 'w' ? -1 : 1) * 0.35;
              cart.vz = 0;
            } else {
              const northStop = isStopper(gx, gy, gz - 1);
              const southStop = isStopper(gx, gy, gz + 1);
              if (northStop && !southStop) cart.vz = 0.35;
              else if (southStop && !northStop) cart.vz = -0.35;
              else cart.vz = (rail.facing === 's' ? 1 : -1) * 0.35;
              cart.vx = 0;
            }
          } else {
            cart.vx = (cart.vx / sp) * Math.min(0.65, sp + 0.14);
            cart.vz = (cart.vz / sp) * Math.min(0.65, sp + 0.14);
          }
        } else {
          cart.vx *= 0.35;
          cart.vz *= 0.35;
        }
      } else if (rail.type === 'activator_rail' && rail.powered) {
        if (cart.kind === 'tnt_minecart') {
          cart.primed = true;
          cart.fuseTicks = Math.min(cart.fuseTicks || 1, 1);
        }
      } else {
        cart.vx *= 0.96;
        cart.vz *= 0.96;
      }

      if (cart.kind === 'furnace_minecart') {
        const sp = Math.hypot(cart.vx, cart.vz);
        if (sp > 0.01) {
          cart.vx = (cart.vx / sp) * Math.max(sp, 0.24);
          cart.vz = (cart.vz / sp) * Math.max(sp, 0.24);
        }
      }
    } else {
      const inWaterNow = rail.type === 'water' || isPositionSubmergedInFluid(world, cart.x, cart.y, cart.z);
      // Minecart glides cleanly into water instead of getting stuck immediately
      const horizDrag = inWaterNow ? 0.90 : 0.72;
      cart.vx *= horizDrag;
      cart.vz *= horizDrag;

      // Check vertical support below cart (airborne cart falls with gravity; water cushions landing shock)
      const supportY = Math.floor(cart.y - 0.05);
      const supportBlk = getBlockAt(world, gx, supportY, gz);
      const supported =
        cart.y <= 1 ||
        isFullBlock(supportBlk.type) ||
        isStairsBlock(supportBlk.type) ||
        isRailBlock(supportBlk.type);

      if (!supported) {
        cart.vy = inWaterNow ? Math.max(-0.2, cart.vy - 0.05) : cart.vy - 0.12;
        const ny = cart.y + cart.vy;
        if (!inWaterNow) {
          cart.fallDistance = (cart.fallDistance ?? 0) + Math.max(0, cart.y - ny);
        } else {
          cart.fallDistance = 0;
        }
        const landFloorY = Math.floor(ny - 0.01);
        const landSupport = getBlockAt(world, gx, landFloorY, gz);
        const landedOnFloor =
          ny <= 1 ||
          isFullBlock(landSupport.type) ||
          isStairsBlock(landSupport.type) ||
          isRailBlock(landSupport.type);

        if (landedOnFloor) {
          cart.y = Math.max(1, Math.ceil(ny - 0.01));
          if (
            !inWaterNow &&
            cart.kind === 'tnt_minecart' &&
            ((cart.fallDistance ?? 0) >= 0.45 || Math.abs(cart.vy) >= 0.18)
          ) {
            cart.primed = true;
            cart.fuseTicks = 1;
          }
          cart.vy = 0;
          cart.fallDistance = 0;
        } else {
          cart.y = ny;
        }
      } else {
        if (
          !inWaterNow &&
          cart.kind === 'tnt_minecart' &&
          ((cart.fallDistance ?? 0) >= 0.45 || cart.vy <= -0.18)
        ) {
          cart.primed = true;
          cart.fuseTicks = 1;
        }
        cart.vy = 0;
        cart.fallDistance = 0;
      }
    }

    const curGy = Math.round(cart.y);
    const prevX = cart.x;
    const prevZ = cart.z;
    const nx = cart.x + cart.vx;
    const nz = cart.z + cart.vz;
    const ngx = Math.round(nx);
    const ngz = Math.round(nz);
    const dest = getBlockAt(world, ngx, curGy, ngz);
    const hitSolidOrEdge =
      !inBounds(world, ngx, curGy, ngz) ||
      ((isFullBlock(dest.type) || isStairsBlock(dest.type)) && !isRailBlock(dest.type) && !isFluidBlock(dest.type));

    if (hitSolidOrEdge) {
      // Moving TNT Minecart crashing into a solid block or boundary explodes immediately!
      if (cart.kind === 'tnt_minecart' && Math.hypot(cart.vx, cart.vz) >= 0.08) {
        cart.primed = true;
        cart.fuseTicks = 1;
      }
      cart.vx = -cart.vx * 0.6;
      cart.vz = -cart.vz * 0.6;
    } else {
      cart.x = nx;
      cart.z = nz;
      cart.travelDistance = (cart.travelDistance ?? 0) + Math.hypot(cart.x - prevX, cart.z - prevZ);
      // Snap gently to rail centerline on single-axis straight rails
      const rDest = getBlockAt(world, Math.round(cart.x), curGy, Math.round(cart.z));
      if (isRailBlock(rDest.type)) {
        if (rDest.facing === 'e' || rDest.facing === 'w') cart.z = cart.z + (Math.round(cart.z) - cart.z) * 0.35;
        else cart.x = cart.x + (Math.round(cart.x) - cart.x) * 0.35;
      }
    }
  }

  // > 2 TNT Minecarts stacked at the same spot & moving explode only after traveling > 1.0 block!
  const tntStackBuckets = new Map<string, MinecartEntity[]>();
  for (const cart of world.carts) {
    if (cart.kind !== 'tnt_minecart') continue;
    const bk = `${Math.round(cart.x)},${Math.round(cart.y)},${Math.round(cart.z)}`;
    const arr = tntStackBuckets.get(bk);
    if (arr) arr.push(cart);
    else tntStackBuckets.set(bk, [cart]);
  }
  for (const stack of tntStackBuckets.values()) {
    if (stack.length > 2) {
      const movedAndMoving = stack.some(
        (c) => Math.hypot(c.vx, c.vz) > 0.01 && (c.travelDistance ?? 0) > 1.0
      );
      if (movedAndMoving) {
        for (const c of stack) {
          c.primed = true;
          c.fuseTicks = 1;
        }
      }
    }
  }

  // Cart-vs-Cart impact collision: moving cart bumping another cart detonates TNT Minecart
  // (Skip premature collision between two TNT Minecarts stacked/moving near spawn before traveling > 1.0 block)
  for (let i = 0; i < world.carts.length; i++) {
    const a = world.carts[i];
    for (let j = i + 1; j < world.carts.length; j++) {
      const b = world.carts[j];
      const dist = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
      if (dist >= 0.78) continue;
      if (
        a.kind === 'tnt_minecart' &&
        b.kind === 'tnt_minecart' &&
        (dist < 0.35 || Math.max(a.travelDistance ?? 0, b.travelDistance ?? 0) <= 1.0)
      ) {
        continue;
      }
      const relSpeed = Math.hypot(a.vx - b.vx, a.vy - b.vy, a.vz - b.vz);
      if (relSpeed >= 0.08) {
        if (a.kind === 'tnt_minecart') {
          a.primed = true;
          a.fuseTicks = 1;
        }
        if (b.kind === 'tnt_minecart') {
          b.primed = true;
          b.fuseTicks = 1;
        }
      }
    }
  }

  // Group primed TNT Minecarts at the same coordinate so N stacked carts stack Δv × N in ONE tick!
  const primedCarts = world.carts.filter((c) => c.kind === 'tnt_minecart' && c.primed && c.fuseTicks <= 1);
  if (primedCarts.length > 0) {
    const groups = new Map<string, { x: number; y: number; z: number; count: number; dir: Vec3 }>();
    const firedIds = new Set<number>();
    for (const pc of primedCarts) {
      firedIds.add(pc.id);
      const gk = `${Math.round(pc.x * 2)},${Math.round(pc.y * 2)},${Math.round(pc.z * 2)}`;
      const cur = groups.get(gk);
      if (cur) cur.count++;
      else {
        groups.set(gk, {
          x: pc.x,
          y: pc.y,
          z: pc.z,
          count: 1,
          dir: { x: 1, y: 0.04, z: 0 },
        });
      }
    }
    world.carts = world.carts.filter((c) => !firedIds.has(c.id));
    for (const g of groups.values()) {
      applyExplosionInPlace(world, { x: g.x, y: g.y, z: g.z }, 'tnt_minecart', {
        stackCount: g.count,
        fallbackDir: g.dir,
      });
    }
  }
  for (const cart of world.carts) {
    if (cart.primed && cart.fuseTicks > 1) cart.fuseTicks -= 1;
  }

  // 2. Step Primed TNT Entities -> Detonate at fuseTicks <= 0
  const explodedTntIds = new Set<number>();
  for (const pt of world.primedTnts) {
    pt.inWater = isPositionSubmergedInFluid(world, pt.x, pt.y, pt.z);
    pt.vy -= 0.08;
    const ny = pt.y + pt.vy;
    const below = getBlockAt(world, Math.round(pt.x), Math.floor(ny), Math.round(pt.z));
    if (ny <= 1 || isFullBlock(below.type) || isStairsBlock(below.type)) {
      pt.vy = 0;
      pt.vx *= 0.7;
      pt.vz *= 0.7;
      pt.y = Math.max(1, Math.ceil(ny));
    } else {
      pt.y = ny;
      pt.x = Math.max(0.5, Math.min(world.width - 1.5, pt.x + pt.vx));
      pt.z = Math.max(0.5, Math.min(world.depth - 1.5, pt.z + pt.vz));
    }
    pt.fuseTicks -= 1;
    if (pt.fuseTicks <= 0) {
      explodedTntIds.add(pt.id);
      applyExplosionInPlace(world, { x: pt.x, y: pt.y, z: pt.z }, 'tnt');
    }
  }
  if (explodedTntIds.size > 0) {
    world.primedTnts = world.primedTnts.filter((p) => !explodedTntIds.has(p.id));
  }

  // 3. Step Projectiles (2 Java Game Ticks per Redstone Tick => exact Java drag & gravity per projectile kind)
  const removeProjIds = new Set<number>();
  for (const arrow of world.arrows) {
    if (arrow.stuck) {
      arrow.stuckAge += 1;
      continue;
    }

    const pKind: MinecraftProjectileKind = arrow.kind ?? 'arrow';
    const pSpec = PROJECTILE_SPECS[pKind];

    for (let gt = 0; gt < 2; gt++) {
      if (arrow.stuck || removeProjIds.has(arrow.id)) break;
      const speed = Math.hypot(arrow.vx, arrow.vy, arrow.vz);
      const substeps = Math.max(1, Math.min(40, Math.ceil(speed * 3)));
      const sx = arrow.vx / substeps;
      const sy = arrow.vy / substeps;
      const sz = arrow.vz / substeps;

      for (let s = 0; s < substeps; s++) {
        const nx = arrow.x + sx;
        const ny = arrow.y + sy;
        const nz = arrow.z + sz;
        const exitingWorldOutward =
          (nx < -0.5 && arrow.vx <= 0) ||
          (nx >= world.width - 0.5 && arrow.vx >= 0) ||
          (nz < -0.5 && arrow.vz <= 0) ||
          (nz >= world.depth - 0.5 && arrow.vz >= 0) ||
          nx < -24 ||
          nx > world.width + 24 ||
          nz < -24 ||
          nz > world.depth + 24;
        if (ny < 0.45 || exitingWorldOutward) {
          arrow.x = Math.max(0, Math.min(world.width - 1, nx));
          arrow.y = Math.max(0.5, ny);
          arrow.z = Math.max(0, Math.min(world.depth - 1, nz));
          arrow.stuck = true;
          arrow.stuckAt = { x: Math.round(arrow.x), y: 0, z: Math.round(arrow.z) };
          if (pKind === 'wind_charge_player' || pKind === 'wind_charge_breeze') {
            removeProjIds.add(arrow.id);
            applyExplosionInPlace(world, { x: arrow.x, y: arrow.y, z: arrow.z }, pKind);
          } else if (pKind === 'fireball') {
            removeProjIds.add(arrow.id);
            applyExplosionInPlace(world, { x: arrow.x, y: arrow.y, z: arrow.z }, 'creeper');
          } else if (pKind === 'ender_pearl' || pKind === 'snowball' || pKind === 'egg') {
            removeProjIds.add(arrow.id);
          }
          break;
        }
        // Projectile hitting a TNT Minecart detonates it immediately!
        if (speed >= 0.15) {
          const hitCart = world.carts.find(
            (c) =>
              c.kind === 'tnt_minecart' &&
              Math.hypot(c.x - nx, c.y - ny, c.z - nz) < 0.58
          );
          if (hitCart) {
            arrow.x = nx;
            arrow.y = ny;
            arrow.z = nz;
            arrow.stuck = true;
            removeProjIds.add(arrow.id);
            const gk = `${Math.round(hitCart.x * 2)},${Math.round(hitCart.y * 2)},${Math.round(hitCart.z * 2)}`;
            const matching = world.carts.filter(
              (c) =>
                c.kind === 'tnt_minecart' &&
                `${Math.round(c.x * 2)},${Math.round(c.y * 2)},${Math.round(c.z * 2)}` === gk
            );
            const matchIds = new Set(matching.map((m) => m.id));
            world.carts = world.carts.filter((c) => !matchIds.has(c.id));
            applyExplosionInPlace(world, { x: hitCart.x, y: hitCart.y, z: hitCart.z }, 'tnt_minecart', {
              stackCount: Math.max(1, matching.length),
            });
            break;
          }
        }
        const gx = Math.round(nx);
        const gy = Math.round(ny);
        const gz = Math.round(nz);
        const hitBlk = getBlockAt(world, gx, gy, gz);
        if (inBounds(world, gx, gy, gz) && (isFullBlock(hitBlk.type) || isStairsBlock(hitBlk.type)) && !isFluidBlock(hitBlk.type)) {
          arrow.x = nx - sx * 0.5;
          arrow.y = ny - sy * 0.5;
          arrow.z = nz - sz * 0.5;
          arrow.stuck = true;
          arrow.stuckAt = { x: gx, y: gy, z: gz };
          if (hitBlk.type === 'target') {
            hitBlk.powered = true;
            hitBlk.power = 15;
            hitBlk.timerTicks = 10;
          } else if (hitBlk.type === 'end_crystal') {
            setBlockInPlace(world, gx, gy, gz, createRedstoneBlock('air'));
            applyExplosionInPlace(world, { x: gx, y: gy, z: gz }, 'end_crystal');
          }
          if (pKind === 'wind_charge_player' || pKind === 'wind_charge_breeze') {
            removeProjIds.add(arrow.id);
            applyExplosionInPlace(world, { x: arrow.x, y: arrow.y, z: arrow.z }, pKind);
          } else if (pKind === 'fireball') {
            removeProjIds.add(arrow.id);
            applyExplosionInPlace(world, { x: arrow.x, y: arrow.y, z: arrow.z }, 'creeper');
          } else if (pKind === 'ender_pearl' || pKind === 'snowball' || pKind === 'egg') {
            // Leave short landing marker if stuck=true? Let ender_pearl linger briefly or remove after 12 ticks
            arrow.stuckAge = 100;
          }
          break;
        }
        arrow.x = nx;
        arrow.y = ny;
        arrow.z = nz;
      }

      if (!arrow.stuck && !removeProjIds.has(arrow.id)) {
        arrow.inWater = isPositionSubmergedInFluid(world, arrow.x, arrow.y, arrow.z);
        const drag = arrow.inWater ? pSpec.waterDrag : pSpec.airDrag;
        arrow.vx *= drag;
        arrow.vy = arrow.vy * drag - pSpec.gravityPerTick;
        arrow.vz *= drag;
        if (pKind === 'arrow') {
          const stats = computeArrowDamage(arrow.vx, arrow.vy, arrow.vz, arrow.powerLevel, arrow.crit);
          arrow.peakSpeedPerTick = Math.max(arrow.peakSpeedPerTick, stats.speedPerTick);
          arrow.lastDamageHp = stats.damageHp;
        } else {
          const spdNow = Math.hypot(arrow.vx, arrow.vy, arrow.vz);
          arrow.peakSpeedPerTick = Math.max(arrow.peakSpeedPerTick, spdNow);
          arrow.lastDamageHp = pKind === 'trident' ? Math.ceil(pSpec.baseDamage + spdNow) : Math.ceil(pSpec.baseDamage);
        }
      }
    }

    arrow.trail.push([arrow.x, arrow.y, arrow.z]);
    if (arrow.trail.length > 80) arrow.trail.shift();
  }

  world.arrows = world.arrows
    .filter((a) => {
      if (removeProjIds.has(a.id)) return false;
      const k = a.kind ?? 'arrow';
      if (k === 'arrow' || k === 'trident') return true;
      return !a.stuck || a.stuckAge < 120;
    })
    .slice(-512);
}

/**
 * Advance simulation by 1 Minecraft Redstone tick (= 2 game ticks = 0.1s).
 * Single-clone architecture + sparse component scanning for lag-free heavy schematics.
 */
export function stepRedstoneTick(world: RedstoneWorld): RedstoneWorld {
  const next = cloneWorldShallow(world);
  evaluateRedstoneNetworkInPlace(next);
  next.tickCount = world.tickCount + 1;

  next.tntPrimedAt = next.tntPrimedAt
    .map((p) => ({ ...p, ageTicks: p.ageTicks + 1 }))
    .filter((p) => p.ageTicks < 18);

  next.explosions = next.explosions
    .map((e) => ({ ...e, ageTicks: e.ageTicks + 1 }))
    .filter((e) => e.ageTicks < 12);

  const w = next.width;
  const wh = w * next.depth;
  const blocks = next.blocks;
  const total = blocks.length;

  const logicCoords: number[] = [];
  const pistonTasks: Array<{ idx: number; x: number; y: number; z: number; shouldPower: boolean }> = [];
  const observerCoords: number[] = [];
  const fluidCoords: number[] = [];

  for (let i = 0; i < total; i++) {
    const b = blocks[i];
    switch (b.type) {
      case 'button':
      case 'target':
      case 'redstone_torch':
      case 'repeater':
      case 'comparator':
      case 'copper_bulb':
      case 'dispenser':
      case 'tnt':
        logicCoords.push(i);
        break;
      case 'piston':
      case 'sticky_piston': {
        const y = Math.floor(i / wh);
        const rem = i - y * wh;
        const z = Math.floor(rem / w);
        const x = rem - z * w;
        const shouldPower =
          getSignalGoingIntoBlock(next, x, y, z, b.facing) > 0 ||
          getSignalGoingIntoBlock(next, x, y + 1, z, 'down') > 0;
        pistonTasks.push({ idx: i, x, y, z, shouldPower });
        break;
      }
      case 'observer':
        observerCoords.push(i);
        break;
      case 'water':
      case 'lava':
        fluidCoords.push(i);
        break;
      default:
        break;
    }
  }

  // Compute Step-1 state updates purely from pre-mutation `next` snapshot before mutating any block
  const applyUpdates: Array<() => void> = [];
  for (let k = 0; k < logicCoords.length; k++) {
    const i = logicCoords[k];
    const bPrev = blocks[i];
    const y = Math.floor(i / wh);
    const rem = i - y * wh;
    const z = Math.floor(rem / w);
    const x = rem - z * w;

    if ((bPrev.type === 'button' || bPrev.type === 'target') && bPrev.powered) {
      const nextTimer = bPrev.timerTicks <= 1 ? 0 : bPrev.timerTicks - 1;
      const off = bPrev.timerTicks <= 1;
      applyUpdates.push(() => {
        bPrev.timerTicks = nextTimer;
        if (off) {
          bPrev.powered = false;
          bPrev.power = 0;
        }
      });
    } else if (bPrev.type === 'redstone_torch') {
      const [hx, hy, hz] = getAttachedHostCoords(x, y, z, bPrev.facing);
      const host = getBlockFast(next, hx, hy, hz);
      const hostPowered = Math.max(host.strongPower, host.weakPower) > 0;
      const nextOn = !hostPowered;
      applyUpdates.push(() => {
        bPrev.powered = nextOn;
        bPrev.power = nextOn ? 15 : 0;
      });
    } else if (bPrev.type === 'repeater') {
      const facingH = (bPrev.facing === 'up' || bPrev.facing === 'down' ? 'n' : bPrev.facing) as HorizontalFacing;
      const [leftD, rightD] = leftRightFacing(facingH);
      const [ldx, , ldz] = facingToDelta(leftD);
      const [rdx, , rdz] = facingToDelta(rightD);
      const leftBlk = getBlockFast(next, x + ldx, y, z + ldz);
      const rightBlk = getBlockFast(next, x + rdx, y, z + rdz);
      const lockedByLeft =
        (leftBlk.type === 'repeater' || leftBlk.type === 'comparator') &&
        leftBlk.facing === oppositeFacing(leftD) &&
        (leftBlk.powered || leftBlk.power > 0);
      const lockedByRight =
        (rightBlk.type === 'repeater' || rightBlk.type === 'comparator') &&
        rightBlk.facing === oppositeFacing(rightD) &&
        (rightBlk.powered || rightBlk.power > 0);
      const nextLocked = lockedByLeft || lockedByRight;

      let backActive = false;
      let newQ: boolean[] | null = null;
      let nextPow = bPrev.powered;
      if (!nextLocked) {
        const [bdx, , bdz] = facingToDelta(oppositeFacing(facingH));
        const backBlock = getBlockFast(next, x + bdx, y, z + bdz);
        if (backBlock.type === 'redstone_dust') backActive = backBlock.power > 0;
        else if (backBlock.type === 'redstone_block') backActive = true;
        else if (
          (backBlock.type === 'lever' ||
            backBlock.type === 'button' ||
            backBlock.type === 'redstone_torch' ||
            backBlock.type === 'detector_rail') &&
          backBlock.powered
        ) {
          backActive = true;
        } else if (backBlock.type === 'repeater' && backBlock.facing === facingH && backBlock.powered) {
          backActive = true;
        } else if (backBlock.type === 'comparator' && backBlock.facing === facingH && backBlock.power > 0) {
          backActive = true;
        } else if (backBlock.type === 'observer' && oppositeFacing(backBlock.facing) === facingH && backBlock.powered) {
          backActive = true;
        } else if (isSolidConductor(backBlock.type)) {
          backActive = Math.max(backBlock.strongPower, backBlock.weakPower) > 0;
        }

        const q = [...bPrev.queue];
        while (q.length < 4) q.push(false);
        newQ = [backActive, q[0], q[1], q[2]];
        nextPow = bPrev.delay === 1 ? backActive : newQ[bPrev.delay - 1];
      }

      applyUpdates.push(() => {
        bPrev.locked = nextLocked;
        if (newQ) {
          bPrev.powered = nextPow;
          bPrev.queue = newQ;
          bPrev.power = nextPow ? 15 : 0;
        }
      });
    } else if (bPrev.type === 'comparator') {
      const facingH = (bPrev.facing === 'up' || bPrev.facing === 'down' ? 'n' : bPrev.facing) as HorizontalFacing;
      const [bdx, , bdz] = facingToDelta(oppositeFacing(facingH));
      const backBlk = getBlockFast(next, x + bdx, y, z + bdz);
      let backSig = 0;
      if (backBlk.type === 'redstone_dust') backSig = backBlk.power;
      else if (backBlk.type === 'redstone_block') backSig = 15;
      else if (
        (backBlk.type === 'lever' ||
          backBlk.type === 'button' ||
          backBlk.type === 'redstone_torch' ||
          backBlk.type === 'detector_rail' ||
          backBlk.type === 'lectern') &&
        backBlk.powered
      ) {
        backSig = backBlk.power || 15;
      } else if (typeof backBlk.comparatorFill === 'number' && backBlk.comparatorFill > 0) {
        backSig = backBlk.comparatorFill;
      } else if (backBlk.type === 'chest' || backBlk.type === 'barrel' || backBlk.type === 'hopper') {
        backSig = 7;
      } else if (backBlk.type === 'repeater' && backBlk.facing === facingH && backBlk.powered) backSig = 15;
      else if (backBlk.type === 'comparator' && backBlk.facing === facingH) backSig = backBlk.power;
      else if (isSolidConductor(backBlk.type)) backSig = Math.max(backBlk.strongPower, backBlk.weakPower);

      const [leftD, rightD] = leftRightFacing(facingH);
      const [ldx, , ldz] = facingToDelta(leftD);
      const [rdx, , rdz] = facingToDelta(rightD);
      const readSide = (sx: number, sz: number, dirToComp: HorizontalFacing) => {
        const sb = getBlockFast(next, sx, y, sz);
        if (sb.type === 'redstone_dust') return sb.power;
        if (sb.type === 'redstone_block') return 15;
        if (sb.type === 'repeater' && sb.facing === dirToComp && sb.powered) return 15;
        if (sb.type === 'comparator' && sb.facing === dirToComp) return sb.power;
        return 0;
      };
      const sideMax = Math.max(
        readSide(x + ldx, z + ldz, oppositeFacing(leftD) as HorizontalFacing),
        readSide(x + rdx, z + rdz, oppositeFacing(rightD) as HorizontalFacing)
      );

      const out =
        bPrev.mode === 'subtract'
          ? Math.max(0, backSig - sideMax)
          : backSig >= sideMax
            ? backSig
            : 0;
      applyUpdates.push(() => {
        bPrev.power = out;
        bPrev.powered = out > 0;
      });
    } else if (bPrev.type === 'copper_bulb') {
      const sig = Math.max(bPrev.strongPower, bPrev.weakPower, getSignalGoingIntoBlock(next, x, y, z));
      const wasIn = bPrev.locked;
      const nowIn = sig > 0;
      const toggled = !wasIn && nowIn;
      const nextLit = toggled ? !bPrev.powered : bPrev.powered;
      applyUpdates.push(() => {
        bPrev.locked = nowIn;
        if (toggled) {
          bPrev.powered = nextLit;
          bPrev.power = nextLit ? 15 : 0;
        }
      });
    } else if (bPrev.type === 'dispenser') {
      const sig = Math.max(
        bPrev.strongPower,
        bPrev.weakPower,
        getSignalGoingIntoBlock(next, x, y, z),
        getSignalGoingIntoBlock(next, x, y + 1, z, 'down')
      );
      if (sig > 0 && !bPrev.powered) {
        applyUpdates.push(() => {
          bPrev.powered = true;
          bPrev.power = 15;
          bPrev.timerTicks = 0;
          const [dx, dy, dz] = facingToDelta(bPrev.facing);
          const speed = PROJECTILE_SPECS.arrow.defaultSpeedPerTick;
          const vx = dx * speed;
          const vy = dy * speed + (dy === 0 ? 0.08 : 0);
          const vz = dz * speed;
          const spd = Math.hypot(vx, vy, vz);
          next.arrows.push({
            id: next.nextEntityId++,
            kind: 'arrow',
            x: x + dx * 0.72,
            y: y + dy * 0.72,
            z: z + dz * 0.72,
            vx,
            vy,
            vz,
            powerLevel: 0,
            crit: false,
            stuck: false,
            stuckAge: 0,
            inWater: false,
            lastExposure: 1,
            peakSpeedPerTick: spd,
            lastDamageHp: computeArrowDamage(vx, vy, vz, 0, false).damageHp,
            trail: [[x + dx * 0.72, y + dy * 0.72, z + dz * 0.72]],
          });
        });
      } else if (sig === 0 && bPrev.powered) {
        const nextTimer = bPrev.timerTicks > 1 ? bPrev.timerTicks - 1 : 0;
        const turnOff = bPrev.timerTicks <= 1;
        applyUpdates.push(() => {
          bPrev.timerTicks = nextTimer;
          if (turnOff) {
            bPrev.powered = false;
            bPrev.power = 0;
          }
        });
      }
    } else if (bPrev.type === 'tnt') {
      const nearLava = DIRS6.some((d) => getBlockFast(next, x + d.dx, y + d.dy, z + d.dz).type === 'lava');
      const sig = Math.max(bPrev.strongPower, bPrev.weakPower, getSignalGoingIntoBlock(next, x, y, z));
      if (sig > 0 || nearLava) {
        const inWater = DIRS6.some((d) => getBlockFast(next, x + d.dx, y + d.dy, z + d.dz).type === 'water');
        applyUpdates.push(() => {
          if (!next.tntPrimedAt.some((p) => p.x === x && p.y === y && p.z === z)) {
            next.tntPrimedAt.push({ x, y, z, ageTicks: 0 });
          }
          setBlockInPlace(next, x, y, z, createRedstoneBlock('air'));
          if (next.primedTnts.length < REDSTONE_SAFETY_CAPS.MAX_PRIMED_TNT) {
            next.primedTnts.push({
              id: next.nextEntityId++,
              x,
              y,
              z,
              vx: 0,
              vy: 0.14,
              vz: 0,
              fuseTicks: 24,
              inWater,
            });
          }
        });
      }
    }
  }

  for (let k = 0; k < applyUpdates.length; k++) {
    applyUpdates[k]();
  }

  // 2. Pistons & Sticky Pistons
  for (let k = 0; k < pistonTasks.length; k++) {
    const task = pistonTasks[k];
    const { x, y, z, shouldPower } = task;
    const piston = blocks[task.idx];
    if (piston.type !== 'piston' && piston.type !== 'sticky_piston') continue;

    const [dx, dy, dz] = facingToDelta(piston.facing);
    if (shouldPower && !piston.extended) {
      const chain = collectPistonPushBlocks(next, x + dx, y + dy, z + dz, dx, dy, dz, x, y, z);
      if (chain !== null) {
        chain.sort((a, b) => (b.x - a.x) * dx + (b.y - a.y) * dy + (b.z - a.z) * dz);
        const canMoveAll = chain.every((c) => {
          const tx = c.x + dx;
          const ty = c.y + dy;
          const tz = c.z + dz;
          if (!inBounds(next, tx, ty, tz)) return false;
          if (tx === x && ty === y && tz === z) return false;
          if (isExtendedPistonHeadAt(next, tx, ty, tz)) return false;
          const dst = getBlockFast(next, tx, ty, tz);
          return (
            dst.type === 'air' ||
            isFluidBlock(dst.type) ||
            chain.some((m) => m.x === tx && m.y === ty && m.z === tz)
          );
        });
        if (canMoveAll) {
          for (const cell of chain) {
            const moving = getBlockFast(next, cell.x, cell.y, cell.z);
            setBlockInPlace(next, cell.x + dx, cell.y + dy, cell.z + dz, moving);
            setBlockInPlace(next, cell.x, cell.y, cell.z, createRedstoneBlock('air'));
          }
          piston.extended = true;
          piston.powered = true;
          piston.power = 15;
        }
      }
    } else if (!shouldPower && piston.extended) {
      piston.extended = false;
      piston.powered = false;
      piston.power = 0;
      if (piston.type === 'sticky_piston') {
        const pullX = x + dx * 2;
        const pullY = y + dy * 2;
        const pullZ = z + dz * 2;
        const gapX = x + dx;
        const gapY = y + dy;
        const gapZ = z + dz;
        const gapBlk = getBlockFast(next, gapX, gapY, gapZ);
        if (inBounds(next, pullX, pullY, pullZ) && (gapBlk.type === 'air' || isFluidBlock(gapBlk.type))) {
          const target = getBlockFast(next, pullX, pullY, pullZ);
          if (target.type !== 'air' && !isFluidBlock(target.type) && !isImmovableBlock(target)) {
            if (target.type === 'slime_block' || target.type === 'honey_block') {
              const pullCluster = collectPistonPushBlocks(next, pullX, pullY, pullZ, -dx, -dy, -dz, x, y, z);
              if (pullCluster && pullCluster.length <= 12) {
                pullCluster.sort((a, b) => (b.x - a.x) * -dx + (b.y - a.y) * -dy + (b.z - a.z) * -dz);
                const safePull = pullCluster.every((c) => {
                  const tx = c.x - dx;
                  const ty = c.y - dy;
                  const tz = c.z - dz;
                  if (!inBounds(next, tx, ty, tz)) return false;
                  if (tx === x && ty === y && tz === z) return false;
                  const dst = getBlockFast(next, tx, ty, tz);
                  return (
                    dst.type === 'air' ||
                    isFluidBlock(dst.type) ||
                    pullCluster.some((m) => m.x === tx && m.y === ty && m.z === tz)
                  );
                });
                if (safePull) {
                  for (const cell of pullCluster) {
                    const moving = getBlockFast(next, cell.x, cell.y, cell.z);
                    setBlockInPlace(next, cell.x - dx, cell.y - dy, cell.z - dz, moving);
                    setBlockInPlace(next, cell.x, cell.y, cell.z, createRedstoneBlock('air'));
                  }
                }
              }
            } else {
              setBlockInPlace(next, gapX, gapY, gapZ, target);
              setBlockInPlace(next, pullX, pullY, pullZ, createRedstoneBlock('air'));
            }
          }
        }
      }
    }
  }

  // 3. Step Liquids, Carts, Primed TNT, Explosions & Arrows
  stepFluidsInPlace(next, fluidCoords);
  stepMinecartsAndArrowsInPlace(next);

  // 4. Re-evaluate network & update Observers (sparse loop)
  evaluateRedstoneNetworkInPlace(next);
  for (let k = 0; k < observerCoords.length; k++) {
    const i = observerCoords[k];
    const obs = blocks[i];
    if (obs.type !== 'observer') continue;
    const y = Math.floor(i / wh);
    const rem = i - y * wh;
    const z = Math.floor(rem / w);
    const x = rem - z * w;
    const sigNow = getObserverWatchSignature(next, x, y, z, obs.facing);
    if (obs.watchedSignature && obs.watchedSignature !== sigNow) {
      obs.timerTicks = 2;
      obs.powered = true;
      obs.power = 15;
    } else if (obs.timerTicks > 0) {
      obs.timerTicks -= 1;
      obs.powered = obs.timerTicks > 0;
      obs.power = obs.powered ? 15 : 0;
    } else {
      obs.powered = false;
      obs.power = 0;
    }
    obs.watchedSignature = sigNow;
  }

  return observerCoords.length > 0 ? evaluateRedstoneNetworkInPlace(next) : next;
}

/**
 * Interactive Left-Click action in 3D viewport:
 * - Lever toggles ON/OFF
 * - Button presses for 10 ticks
 * - Repeater cycles 1 -> 2 -> 3 -> 4 ticks
 * - Comparator toggles Compare <-> Subtract
 * - Doors / Trapdoors / Fence Gates toggle open/close
 * - End Crystal detonates P=6.0
 * - Bed in Nether/End & Respawn Anchor in Overworld/End detonate P=5.0
 * - TNT ignites fuse directly
 * - Note Block increments pitch
 */
export function interactRedstoneBlock(world: RedstoneWorld, x: number, y: number, z: number): RedstoneWorld {
  if (!inBounds(world, x, y, z)) return world;
  const copy = cloneWorldShallow(world);
  const b = getBlockAt(copy, x, y, z);

  if (b.type === 'lever') {
    b.powered = !b.powered;
    b.power = b.powered ? 15 : 0;
  } else if (b.type === 'button') {
    b.powered = true;
    b.power = 15;
    b.timerTicks = 10;
  } else if (b.type === 'repeater') {
    b.delay = ((b.delay % 4) + 1) as 1 | 2 | 3 | 4;
  } else if (b.type === 'comparator') {
    b.mode = b.mode === 'compare' ? 'subtract' : 'compare';
  } else if (b.type === 'oak_door' || b.type === 'oak_trapdoor' || b.type === 'fence_gate') {
    b.open = !b.open;
  } else if (b.type === 'note_block') {
    b.notePitch = (b.notePitch + 1) % 25;
  } else if (b.type === 'end_crystal') {
    setBlockInPlace(copy, x, y, z, createRedstoneBlock('air'));
    applyExplosionInPlace(copy, { x, y, z }, 'end_crystal');
  } else if (b.type === 'bed') {
    if (copy.dimension !== 'overworld') {
      setBlockInPlace(copy, x, y, z, createRedstoneBlock('air'));
      applyExplosionInPlace(copy, { x, y, z }, 'bed');
    }
  } else if (b.type === 'respawn_anchor') {
    if (copy.dimension !== 'nether') {
      setBlockInPlace(copy, x, y, z, createRedstoneBlock('air'));
      applyExplosionInPlace(copy, { x, y, z }, 'respawn_anchor');
    }
  } else if (b.type === 'tnt') {
    const inWater = DIRS6.some((d) => getBlockAt(copy, x + d.dx, y + d.dy, z + d.dz).type === 'water');
    setBlockInPlace(copy, x, y, z, createRedstoneBlock('air'));
    copy.primedTnts.push({
      id: copy.nextEntityId++,
      x,
      y,
      z,
      vx: 0,
      vy: 0.14,
      vz: 0,
      fuseTicks: 24,
      inWater,
    });
  } else if (b.type === 'copper_bulb') {
    b.powered = !b.powered;
    b.power = b.powered ? 15 : 0;
  } else if (b.type === 'dispenser') {
    const [dx, dy, dz] = facingToDelta(b.facing);
    const speed = PROJECTILE_SPECS.arrow.defaultSpeedPerTick;
    const vx = dx * speed;
    const vy = dy * speed + (dy === 0 ? 0.08 : 0);
    const vz = dz * speed;
    const spd = Math.hypot(vx, vy, vz);
    b.powered = true;
    b.power = 15;
    b.timerTicks = 3;
    copy.arrows.push({
      id: copy.nextEntityId++,
      kind: 'arrow',
      x: x + dx * 0.72,
      y: y + dy * 0.72,
      z: z + dz * 0.72,
      vx,
      vy,
      vz,
      powerLevel: 0,
      crit: false,
      stuck: false,
      stuckAge: 0,
      inWater: isPositionSubmergedInFluid(copy, x + dx * 0.72, y + dy * 0.72, z + dz * 0.72),
      lastExposure: 1,
      peakSpeedPerTick: spd,
      lastDamageHp: computeArrowDamage(vx, vy, vz, 0, false).damageHp,
      trail: [[x + dx * 0.72, y + dy * 0.72, z + dz * 0.72]],
    });
  }

  return evaluateRedstoneNetwork(copy);
}

export function rotateRedstoneBlock(
  world: RedstoneWorld,
  x: number,
  y: number,
  z: number,
  nextFacing?: RedstoneFacing
): RedstoneWorld {
  if (!inBounds(world, x, y, z)) return world;
  const copy = cloneWorldShallow(world);
  const b = getBlockAt(copy, x, y, z);
  const order: RedstoneFacing[] = ['n', 'e', 's', 'w', 'up', 'down'];
  if (nextFacing) {
    b.facing = nextFacing;
  } else {
    const idx = order.indexOf(b.facing);
    b.facing = order[(idx + 1) % order.length];
  }
  if (b.type === 'observer') {
    b.watchedSignature = getObserverWatchSignature(copy, x, y, z, b.facing);
  }
  return evaluateRedstoneNetwork(copy);
}

export function moveRedstoneBlock(
  world: RedstoneWorld,
  sx: number,
  sy: number,
  sz: number,
  tx: number,
  ty: number,
  tz: number
): RedstoneWorld {
  if (!inBounds(world, sx, sy, sz) || !inBounds(world, tx, ty, tz) || sy === 0 || ty === 0) return world;
  if (sx === tx && sy === ty && sz === tz) return world;
  const copy = cloneWorldShallow(world);
  const src = getBlockAt(copy, sx, sy, sz);
  if (src.type === 'air') return world;
  setBlockInPlace(copy, tx, ty, tz, src);
  setBlockInPlace(copy, sx, sy, sz, createRedstoneBlock('air'));
  return evaluateRedstoneNetwork(copy);
}

export function placeRedstoneBlock(
  world: RedstoneWorld,
  x: number,
  y: number,
  z: number,
  type: RedstoneBlockType,
  facing: RedstoneFacing = 'n',
  extra?: { customMinecraftId?: string; customColor?: string; fluidLevel?: number }
): RedstoneWorld {
  if (!inBounds(world, x, y, z)) return world;
  const copy = cloneWorldShallow(world);
  const blk = createRedstoneBlock(type, {
    facing,
    customMinecraftId: extra?.customMinecraftId,
    customColor: extra?.customColor,
    fluidLevel: extra?.fluidLevel ?? 0,
  });
  if (type === 'observer') {
    blk.watchedSignature = getObserverWatchSignature(copy, x, y, z, facing);
  }
  setBlockInPlace(copy, x, y, z, blk);
  // Sponge drains water in a 2-block radius immediately
  if (extra?.customMinecraftId === 'minecraft:sponge') {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const wx = x + dx;
          const wy = y + dy;
          const wz = z + dz;
          if (!inBounds(copy, wx, wy, wz) || wy === 0) continue;
          if (getBlockAt(copy, wx, wy, wz).type === 'water') {
            setBlockInPlace(copy, wx, wy, wz, createRedstoneBlock('air'));
          }
        }
      }
    }
  }
  return evaluateRedstoneNetwork(copy);
}

export function breakRedstoneBlock(world: RedstoneWorld, x: number, y: number, z: number): RedstoneWorld {
  if (!inBounds(world, x, y, z) || y === 0) return world;
  const copy = cloneWorldShallow(world);
  setBlockInPlace(copy, x, y, z, createRedstoneBlock('air'));
  return evaluateRedstoneNetwork(copy);
}

/**
 * Create pre-built working 3D Minecraft Redstone circuits ready to interact & test immediately.
 */
export function createRedstonePreset(preset: RedstonePresetId = 'piston_door'): RedstoneWorld {
  const width = 12;
  const height = 6;
  const depth = 12;
  const blocks: RedstoneBlock[] = Array.from({ length: width * height * depth }, () => createRedstoneBlock('air'));
  const world: RedstoneWorld = {
    width,
    height,
    depth,
    tickCount: 0,
    dimension: 'overworld',
    nextEntityId: 1,
    tntPrimedAt: [],
    primedTnts: [],
    carts: [],
    arrows: [],
    explosions: [],
    blocks,
  };

  for (let z = 0; z < depth; z++) {
    for (let x = 0; x < width; x++) {
      const floorType: RedstoneBlockType =
        x === 0 || x === width - 1 || z === 0 || z === depth - 1 ? 'grass' : 'stone';
      setBlockInPlace(world, x, 0, z, createRedstoneBlock(floorType));
    }
  }

  const put = (x: number, y: number, z: number, type: RedstoneBlockType, opts: Partial<Omit<RedstoneBlock, 'type'>> = {}) => {
    setBlockInPlace(world, x, y, z, createRedstoneBlock(type, opts));
  };

  if (preset === 'piston_door') {
    put(4, 1, 2, 'oak_planks');
    put(4, 2, 2, 'oak_planks');
    put(7, 1, 2, 'oak_planks');
    put(7, 2, 2, 'oak_planks');
    put(4, 3, 2, 'oak_planks');
    put(5, 3, 2, 'oak_planks');
    put(6, 3, 2, 'oak_planks');
    put(7, 3, 2, 'oak_planks');

    put(3, 1, 2, 'sticky_piston', { facing: 'e', extended: false });
    put(3, 2, 2, 'sticky_piston', { facing: 'e', extended: false });
    put(8, 1, 2, 'sticky_piston', { facing: 'w', extended: false });
    put(8, 2, 2, 'sticky_piston', { facing: 'w', extended: false });

    put(2, 1, 2, 'oak_planks');
    put(2, 2, 2, 'redstone_dust');
    put(9, 1, 2, 'oak_planks');
    put(9, 2, 2, 'redstone_dust');

    put(5, 1, 8, 'stone');
    put(5, 2, 8, 'lever', { facing: 'up', powered: false, power: 0 });
    put(5, 1, 7, 'redstone_dust');
    put(5, 1, 6, 'redstone_dust');
    put(5, 1, 5, 'redstone_dust');
    put(4, 1, 4, 'redstone_lamp');
    put(6, 1, 4, 'redstone_lamp');

    put(4, 1, 5, 'redstone_dust');
    put(3, 1, 5, 'repeater', { facing: 'w', delay: 1 });
    put(2, 1, 5, 'redstone_dust');
    put(2, 1, 4, 'redstone_dust');
    put(2, 1, 3, 'redstone_dust');

    put(6, 1, 5, 'redstone_dust');
    put(7, 1, 5, 'repeater', { facing: 'e', delay: 1 });
    put(8, 1, 5, 'redstone_dust');
    put(9, 1, 5, 'redstone_dust');
    put(9, 1, 4, 'redstone_dust');
    put(9, 1, 3, 'redstone_dust');
  } else if (preset === 'clock_lamp') {
    put(3, 1, 4, 'repeater', { facing: 'e', delay: 2, powered: true, power: 15 });
    put(4, 1, 4, 'repeater', { facing: 'e', delay: 2 });
    put(5, 1, 4, 'redstone_dust');
    put(5, 1, 5, 'repeater', { facing: 's', delay: 2 });
    put(5, 1, 6, 'redstone_dust');
    put(4, 1, 6, 'repeater', { facing: 'w', delay: 2 });
    put(3, 1, 6, 'repeater', { facing: 'w', delay: 2 });
    put(2, 1, 6, 'redstone_dust');
    put(2, 1, 5, 'repeater', { facing: 'n', delay: 2 });
    put(2, 1, 4, 'redstone_dust');

    put(6, 1, 4, 'redstone_dust');
    put(7, 1, 4, 'redstone_lamp');
    put(7, 2, 4, 'redstone_lamp');
    put(8, 1, 4, 'redstone_dust');
    put(9, 1, 4, 'piston', { facing: 'up' });
    put(9, 2, 4, 'oak_planks');

    put(6, 1, 6, 'redstone_dust');
    put(7, 1, 6, 'redstone_lamp');
    put(8, 1, 6, 'redstone_dust');
    put(9, 1, 6, 'copper_bulb');
  } else if (preset === 'logic_gates') {
    put(2, 1, 7, 'stone');
    put(2, 2, 7, 'lever', { facing: 'up', powered: true, power: 15 });
    put(2, 1, 6, 'redstone_dust');
    put(2, 1, 5, 'oak_planks');
    put(2, 2, 5, 'redstone_torch', { facing: 'up', powered: false, power: 0 });

    put(4, 1, 7, 'stone');
    put(4, 2, 7, 'lever', { facing: 'up', powered: false, power: 0 });
    put(4, 1, 6, 'redstone_dust');
    put(4, 1, 5, 'oak_planks');
    put(4, 2, 5, 'redstone_torch', { facing: 'up', powered: true, power: 15 });

    put(3, 1, 5, 'oak_planks');
    put(3, 2, 5, 'redstone_dust');
    put(3, 1, 4, 'redstone_torch', { facing: 'n', powered: false, power: 0 });
    put(3, 1, 3, 'redstone_dust');
    put(3, 1, 2, 'redstone_lamp');

    put(8, 1, 7, 'redstone_block');
    put(8, 1, 6, 'redstone_dust');
    put(8, 1, 5, 'comparator', { facing: 'n', mode: 'subtract', power: 15, powered: true });
    put(8, 1, 4, 'redstone_dust');
    put(8, 1, 3, 'redstone_lamp');
    put(9, 1, 5, 'redstone_dust');
    put(10, 1, 5, 'lever', { facing: 'up', powered: false, power: 0 });
  } else if (preset === 'observer_chain') {
    put(3, 1, 5, 'observer', { facing: 'e', timerTicks: 1, powered: true, power: 15 });
    put(4, 1, 5, 'observer', { facing: 'w' });
    put(5, 1, 5, 'redstone_dust');
    put(6, 1, 5, 'sticky_piston', { facing: 'e' });
    put(7, 1, 5, 'slime_block');
    put(7, 2, 5, 'redstone_lamp');
    put(7, 1, 6, 'oak_planks');
    put(2, 1, 5, 'redstone_dust');
    put(1, 1, 5, 'redstone_lamp');
  } else if (preset === 'railgun_test') {
    // 30-stacked TNT Minecart Java Railgun chamber (Obsidian + Water shield + Activator Rail + Aimed Arrow + Target)
    for (let z = 4; z <= 6; z++) {
      for (let x = 1; x <= 3; x++) {
        if (x === 2 && z === 5) continue;
        put(x, 1, z, 'obsidian');
      }
    }
    put(2, 1, 5, 'activator_rail', { facing: 'e' });
    // Trigger Lever + wire
    put(1, 2, 7, 'stone');
    put(1, 3, 7, 'lever', { facing: 'up', powered: false, power: 0 });
    put(1, 1, 6, 'redstone_dust'); // climbs step or adjacent
    put(2, 1, 6, 'obsidian');
    put(2, 2, 6, 'redstone_dust');
    put(2, 2, 7, 'redstone_dust');
    put(1, 1, 7, 'redstone_dust');

    // Target wall & Target block at x = 10
    put(10, 1, 5, 'netherite_block');
    put(10, 2, 5, 'target');
    put(10, 3, 5, 'redstone_lamp');

    // Stack 30 TNT Minecarts at (2, 1, 5) + 1 stationary Arrow directly in front at (2.35, 1.5, 5)
    for (let i = 0; i < 30; i++) {
      world.carts.push({
        id: world.nextEntityId++,
        kind: 'tnt_minecart',
        x: 2,
        y: 1,
        z: 5,
        vx: 0,
        vy: 0,
        vz: 0,
        primed: false,
        fuseTicks: 0,
      });
    }
    world.arrows.push({
      id: world.nextEntityId++,
      x: 2.35,
      y: 1.5,
      z: 5,
      vx: 0.01,
      vy: 0,
      vz: 0,
      powerLevel: 5,
      crit: false,
      stuck: false,
      stuckAge: 0,
      inWater: false,
      lastExposure: 1,
      peakSpeedPerTick: 0.01,
      lastDamageHp: 1,
      trail: [[2.35, 1.5, 5]],
    });
  } else if (preset === 'water_tnt_rail') {
    // Showcase: Water prevents TNT block destruction + Water/Lava generator + Powered & Detector Rail Loop
    // Top rail track along z=2
    for (let x = 2; x <= 9; x++) {
      const rType: RedstoneBlockType =
        x === 3 || x === 7 ? 'powered_rail' : x === 5 ? 'detector_rail' : 'rail';
      put(x, 1, 2, rType, { facing: 'e' });
    }
    put(3, 1, 3, 'redstone_block');
    put(7, 1, 3, 'redstone_block');
    put(5, 1, 3, 'redstone_lamp');

    // Active Minecart running along the rail
    world.carts.push({
      id: world.nextEntityId++,
      kind: 'chest_minecart',
      x: 2,
      y: 1,
      z: 2,
      vx: 0.35,
      vy: 0,
      vz: 0,
      primed: false,
      fuseTicks: 0,
    });

    // Water-submerged TNT chamber (z=5..7, x=2..4)
    put(1, 1, 6, 'obsidian');
    put(5, 1, 6, 'obsidian');
    put(2, 1, 5, 'glass');
    put(3, 1, 5, 'glass');
    put(4, 1, 5, 'glass');
    put(2, 1, 7, 'stone');
    put(3, 1, 7, 'stone');
    put(4, 1, 7, 'stone');
    put(2, 1, 6, 'water', { fluidLevel: 0 });
    put(3, 1, 6, 'tnt');
    put(4, 1, 6, 'water', { fluidLevel: 0 });
    put(3, 2, 7, 'button', { facing: 'n', powered: false, power: 0 });

    // Water + Lava Cobble/Obsidian Generator (z=8..9, x=7..10)
    put(7, 1, 9, 'water', { fluidLevel: 0 });
    put(10, 1, 9, 'lava', { fluidLevel: 0 });
  } else if (preset === 'projectile_range') {
    // Projectile Trajectory Testing Range: elevated firing platform, water pool, wall, and Redstone Target blocks
    put(1, 1, 5, 'stone_bricks');
    put(1, 2, 5, 'dispenser', { facing: 'e' });
    put(0, 2, 5, 'button', { facing: 'w', powered: false, power: 0 });

    // Water hazard in middle (x=4..6) to demonstrate 0.6x arrow water drag vs 0.99x trident
    for (let x = 4; x <= 6; x++) {
      put(x, 1, 4, 'glass');
      put(x, 1, 6, 'glass');
      put(x, 1, 5, 'water', { fluidLevel: 0 });
    }

    // Target pillar at x=10, z=5
    put(10, 1, 5, 'stone_bricks');
    put(10, 2, 5, 'target');
    put(10, 3, 5, 'redstone_lamp');
    put(10, 1, 3, 'target');
    put(10, 2, 3, 'redstone_lamp');
    put(10, 1, 7, 'target');
    put(10, 2, 7, 'redstone_lamp');

    // Demo parabolic arrow launched at standard ~60 blocks/s (3.0 blocks/tick)
    world.arrows.push({
      id: world.nextEntityId++,
      kind: 'arrow',
      x: 1.5,
      y: 2.5,
      z: 5,
      vx: 2.95,
      vy: 0.55,
      vz: 0,
      powerLevel: 3,
      crit: false,
      stuck: false,
      stuckAge: 0,
      inWater: false,
      lastExposure: 1,
      peakSpeedPerTick: 3.0,
      lastDamageHp: 11,
      trail: [[1.5, 2.5, 5]],
    });
  } else {
    put(3, 1, 5, 'lever', { facing: 'up', powered: false, power: 0 });
    put(4, 1, 5, 'redstone_dust');
    put(5, 1, 5, 'repeater', { facing: 'e', delay: 2 });
    put(6, 1, 5, 'redstone_dust');
    put(7, 1, 5, 'sticky_piston', { facing: 'e' });
    put(8, 1, 5, 'oak_planks');
    put(6, 1, 6, 'redstone_dust');
    put(7, 1, 6, 'redstone_lamp');
  }

  for (let y = 0; y < world.height; y++) {
    for (let z = 0; z < world.depth; z++) {
      for (let x = 0; x < world.width; x++) {
        const b = getBlockAt(world, x, y, z);
        if (b.type === 'observer') {
          b.watchedSignature = getObserverWatchSignature(world, x, y, z, b.facing);
        }
      }
    }
  }

  return evaluateRedstoneNetwork(world);
}

// ============================================================================
// Arbitrary AI-Generated Custom Redstone Blueprint Builder ("ko để mẫu")
// ============================================================================

export interface CustomRedstoneBlockSpec {
  x: number;
  y: number;
  z: number;
  type: string;
  facing?: RedstoneFacing | 'north' | 'south' | 'east' | 'west' | 'u' | 'd';
  delay?: 1 | 2 | 3 | 4;
  mode?: 'compare' | 'subtract';
  powered?: boolean;
  extended?: boolean;
  locked?: boolean;
  open?: boolean;
  fluidLevel?: number;
  comparatorFill?: number;
  customMinecraftId?: string;
  customColor?: string;
}

export interface CustomRedstoneCartSpec {
  x: number;
  y: number;
  z: number;
  kind?: MinecartKind;
  count?: number;
}

export interface CustomRedstoneProjectileSpec {
  kind?: MinecraftProjectileKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  powerLevel?: number;
  crit?: boolean;
  count?: number;
}

export interface CustomRedstoneBlueprint {
  width?: number;
  height?: number;
  depth?: number;
  dimension?: RedstoneDimension;
  floor?: RedstoneBlockType;
  skipFloorFill?: boolean;
  blocks: CustomRedstoneBlockSpec[];
  carts?: CustomRedstoneCartSpec[];
  projectiles?: CustomRedstoneProjectileSpec[];
}

export function buildCustomRedstoneWorld(blueprint: CustomRedstoneBlueprint): RedstoneWorld {
  const safeBlocks = Array.isArray(blueprint.blocks) ? blueprint.blocks : [];
  let maxX = 11;
  let maxY = 5;
  let maxZ = 11;
  for (const b of safeBlocks) {
    if (Number.isFinite(b.x)) maxX = Math.max(maxX, Math.round(b.x) + 1);
    if (Number.isFinite(b.y)) maxY = Math.max(maxY, Math.round(b.y) + 1);
    if (Number.isFinite(b.z)) maxZ = Math.max(maxZ, Math.round(b.z) + 1);
  }

  const width = Math.max(12, Math.min(48, Number(blueprint.width) || maxX + 1));
  const height = Math.max(6, Math.min(32, Number(blueprint.height) || maxY + 1));
  const depth = Math.max(12, Math.min(48, Number(blueprint.depth) || maxZ + 1));
  const dimension: RedstoneDimension =
    blueprint.dimension === 'nether' || blueprint.dimension === 'end' ? blueprint.dimension : 'overworld';

  const world: RedstoneWorld = {
    width,
    height,
    depth,
    tickCount: 0,
    dimension,
    nextEntityId: 1,
    tntPrimedAt: [],
    primedTnts: [],
    carts: [],
    arrows: [],
    explosions: [],
    blocks: Array.from({ length: width * height * depth }, () => createRedstoneBlock('air')),
  };

  if (!blueprint.skipFloorFill) {
    const baseFloor: RedstoneBlockType = blueprint.floor || (dimension === 'nether' ? 'netherrack' : dimension === 'end' ? 'end_stone' : 'stone');
    for (let z = 0; z < depth; z++) {
      for (let x = 0; x < width; x++) {
        const fType: RedstoneBlockType =
          baseFloor === 'stone' && (x === 0 || x === width - 1 || z === 0 || z === depth - 1) ? 'grass' : baseFloor;
        setBlockInPlace(world, x, 0, z, createRedstoneBlock(fType));
      }
    }
  }

  for (const spec of safeBlocks) {
    const x = Math.round(Number(spec.x));
    const y = Math.round(Number(spec.y));
    const z = Math.round(Number(spec.z));
    if (!inBounds(world, x, y, z)) continue;
    const resolved = resolveMinecraftIdToBlock(String(spec.customMinecraftId || spec.type || 'stone'));
    const rawFacing = String(spec.facing || '').toLowerCase();
    const facing: RedstoneFacing =
      rawFacing === 's' || rawFacing === 'south' ? 's' :
      rawFacing === 'e' || rawFacing === 'east' ? 'e' :
      rawFacing === 'w' || rawFacing === 'west' ? 'w' :
      rawFacing === 'up' || rawFacing === 'u' ? 'up' :
      rawFacing === 'down' || rawFacing === 'd' ? 'down' :
      resolved.type === 'redstone_torch' ? 'up' : 'n';

    const delay = (spec.delay && spec.delay >= 1 && spec.delay <= 4 ? spec.delay : 1) as 1 | 2 | 3 | 4;
    const mode = spec.mode === 'subtract' ? 'subtract' : 'compare';
    const blk = createRedstoneBlock(resolved.type, {
      facing,
      delay,
      mode,
      powered: typeof spec.powered === 'boolean' ? spec.powered : undefined,
      power: spec.powered ? 15 : undefined,
      extended: typeof spec.extended === 'boolean' ? spec.extended : undefined,
      locked: typeof spec.locked === 'boolean' ? spec.locked : undefined,
      open: typeof spec.open === 'boolean' ? spec.open : undefined,
      fluidLevel: typeof spec.fluidLevel === 'number' ? spec.fluidLevel : 0,
      comparatorFill: typeof spec.comparatorFill === 'number' ? spec.comparatorFill : undefined,
      customMinecraftId: spec.customMinecraftId || resolved.customMinecraftId,
      customColor: spec.customColor || resolved.customColor,
    });
    setBlockInPlace(world, x, y, z, blk);
  }

  if (Array.isArray(blueprint.carts)) {
    for (const c of blueprint.carts) {
      const count = Math.max(1, Math.min(64, Math.floor(Number(c.count) || 1)));
      const kind: MinecartKind = c.kind || 'minecart';
      for (let i = 0; i < count; i++) {
        world.carts.push({
          id: world.nextEntityId++,
          kind,
          x: Number(c.x) || 1,
          y: Number(c.y) || 1,
          z: Number(c.z) || 1,
          vx: 0,
          vy: 0,
          vz: 0,
          primed: false,
          fuseTicks: 0,
        });
      }
    }
  }

  if (Array.isArray(blueprint.projectiles)) {
    for (const p of blueprint.projectiles) {
      const kind: MinecraftProjectileKind = p.kind || 'arrow';
      const vx = Number(p.vx) || 0;
      const vy = Number(p.vy) || 0;
      const vz = Number(p.vz) || 0;
      const spd = Math.hypot(vx, vy, vz);
      const dmg = kind === 'arrow' ? computeArrowDamage(vx, vy, vz, p.powerLevel ?? 0, Boolean(p.crit)).damageHp : Math.ceil(PROJECTILE_SPECS[kind].baseDamage);
      const px = Number(p.x) || 1;
      const py = Number(p.y) || 2;
      const pz = Number(p.z) || 5;
      const submerged = isPositionSubmergedInFluid(world, px, py, pz);
      const count = Math.max(1, Math.min(128, Math.floor(Number(p.count) || 1)));
      for (let i = 0; i < count; i++) {
        world.arrows.push({
          id: world.nextEntityId++,
          kind,
          x: px,
          y: py,
          z: pz,
          vx,
          vy,
          vz,
          powerLevel: p.powerLevel ?? 0,
          crit: Boolean(p.crit),
          stuck: false,
          stuckAge: 0,
          inWater: submerged,
          lastExposure: 1,
          peakSpeedPerTick: spd,
          lastDamageHp: dmg,
          trail: [[px, py, pz]],
        });
      }
    }
  }

  for (let y = 0; y < world.height; y++) {
    for (let z = 0; z < world.depth; z++) {
      for (let x = 0; x < world.width; x++) {
        const b = getBlockAt(world, x, y, z);
        if (b.type === 'observer') {
          b.watchedSignature = getObserverWatchSignature(world, x, y, z, b.facing);
        }
      }
    }
  }

  return evaluateRedstoneNetwork(world);
}
