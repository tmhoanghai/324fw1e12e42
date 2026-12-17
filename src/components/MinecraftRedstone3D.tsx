import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Download,
  Hammer,
  Hand,
  Move,
  PackageOpen,
  Pickaxe,
  RotateCw,
  Search,
  StepForward,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  analyzeWorldComplexity,
  ArrowEntity,
  BLOCK_META_MAP,
  breakRedstoneBlock,
  buildCustomRedstoneWorld,
  computeArrowDamage,
  createRedstonePreset,
  CustomRedstoneBlueprint,
  EXTRA_GAME_BLOCKS,
  facingToDelta,
  FULL_MINECRAFT_CATALOG,
  getBlockAt,
  getDisplayBlockName,
  inBounds,
  interactRedstoneBlock,
  isFluidBlock,
  isRailBlock,
  isStairsBlock,
  MinecartKind,
  MinecraftProjectileKind,
  moveRedstoneBlock,
  placeRedstoneBlock,
  predictMinecraftTrajectory,
  PredictedTrajectoryResult,
  PROJECTILE_SPECS,
  REDSTONE_PALETTE_ITEMS,
  RedstoneBlock,
  RedstoneBlockCategory,
  RedstoneBlockType,
  RedstoneDimension,
  RedstoneFacing,
  RedstonePresetId,
  RedstoneWorld,
  resolveMinecraftIdToBlock,
  rotateRedstoneBlock,
  spawnMinecartOnRail,
  spawnProjectile,
  stepRedstoneTick,
  triggerExplosion,
  WorldComplexityStats,
} from '../lib/redstoneEngine';
import { createMinecraftTextureSet, MinecraftTextureId, MinecraftTextureSet } from '../lib/minecraftTextures';
import { exportWorldToJson, exportWorldToSchemBytes, importSchematicFile } from '../lib/minecraftSchematic';

export interface MinecraftRedstone3DProps {
  preset: RedstonePresetId;
  customBlueprint?: CustomRedstoneBlueprint;
  paused: boolean;
  resetToken: number;
  tickRateHz?: number;
  isLight?: boolean;
  onReadout?: (text: string) => void;
  onRequestRun?: () => void;
}

type ToolMode = 'smart' | 'place' | 'break';

type ActiveSpawnTool =
  | null
  | { kind: 'cart'; cartKind: MinecartKind; label: string; texId: MinecraftTextureId }
  | { kind: 'projectile'; label: string; texId: MinecraftTextureId }
  | { kind: 'creeper'; charged: boolean; label: string };

interface HeldSelection {
  type: RedstoneBlockType;
  label: string;
  minecraftId: string;
  customMinecraftId?: string;
  customColor?: string;
}

interface RightClickInspectorState {
  screenX: number;
  screenY: number;
  gx: number;
  gy: number;
  gz: number;
}

const FACING_ORDER: RedstoneFacing[] = ['n', 'e', 's', 'w', 'up', 'down'];
const FACING_LABELS: Record<RedstoneFacing, string> = {
  n: 'Bắc (-Z)',
  e: 'Đông (+X)',
  s: 'Nam (+Z)',
  w: 'Tây (-X)',
  up: 'Lên (+Y)',
  down: 'Xuống (-Y)',
};

const DIMENSION_LABELS: Record<RedstoneDimension, string> = {
  overworld: 'Overworld',
  nether: 'Nether',
  end: 'End',
};

const MINECART_ITEMS: Array<{ kind: MinecartKind; label: string; shortLabel: string; texId: MinecraftTextureId }> = [
  { kind: 'tnt_minecart', label: 'Xe mỏ TNT (TNT Minecart)', shortLabel: 'TNT Cart', texId: 'tnt_minecart' },
  { kind: 'minecart', label: 'Xe mỏ thường (Minecart)', shortLabel: 'Minecart', texId: 'minecart' },
  { kind: 'chest_minecart', label: 'Xe mỏ Rương (Chest Cart)', shortLabel: 'ChestCart', texId: 'chest_minecart' },
  { kind: 'hopper_minecart', label: 'Xe mỏ Phễu (Hopper Cart)', shortLabel: 'HopprCart', texId: 'hopper_minecart' },
  { kind: 'furnace_minecart', label: 'Xe mỏ Lò nung (Furnace Cart)', shortLabel: 'FurnCart', texId: 'furnace_minecart' },
];

const PROJECTILE_TEX_MAP: Record<MinecraftProjectileKind, MinecraftTextureId> = {
  arrow: 'arrow',
  trident: 'trident',
  ender_pearl: 'ender_pearl',
  snowball: 'snowball',
  egg: 'snowball',
  wind_charge_player: 'wind_charge',
  wind_charge_breeze: 'wind_charge',
  fireball: 'fire_charge',
};

const INTERACTABLE_TYPES = new Set<RedstoneBlockType>([
  'lever',
  'button',
  'repeater',
  'comparator',
  'tnt',
  'end_crystal',
  'bed',
  'respawn_anchor',
  'oak_door',
  'oak_trapdoor',
  'fence_gate',
  'copper_bulb',
  'note_block',
  'dispenser',
]);

function redstoneDustColor(power: number): number {
  const t = Math.max(0, Math.min(15, power)) / 15;
  const r = Math.round(74 + t * 181);
  const g = Math.round(6 + t * 44);
  const b = Math.round(6 + t * 14);
  return (r << 16) | (g << 8) | b;
}

function yawFromHorizontalFacing(f: RedstoneFacing): number {
  switch (f) {
    case 'n': return 0;
    case 'e': return -Math.PI / 2;
    case 's': return Math.PI;
    case 'w': return Math.PI / 2;
    default: return 0;
  }
}

function orientGroupToFacing(grp: THREE.Object3D, f: RedstoneFacing): void {
  if (f === 'up') {
    grp.rotation.set(Math.PI / 2, 0, 0);
  } else if (f === 'down') {
    grp.rotation.set(-Math.PI / 2, 0, 0);
  } else {
    grp.rotation.set(0, yawFromHorizontalFacing(f), 0);
  }
}

const DYNAMIC_CUBE_TYPES = new Set<RedstoneBlockType>([
  'redstone_lamp',
  'copper_bulb',
  'target',
  'tnt',
]);

const SPECIAL_GEOMETRY_TYPES = new Set<RedstoneBlockType>([
  'piston',
  'sticky_piston',
  'observer',
  'repeater',
  'comparator',
  'redstone_torch',
  'lever',
  'button',
  'oak_pressure_plate',
  'stone_pressure_plate',
  'redstone_dust',
  'rail',
  'powered_rail',
  'detector_rail',
  'activator_rail',
  'water',
  'lava',
  'end_crystal',
  'bed',
  'oak_door',
  'iron_door',
  'oak_trapdoor',
  'iron_trapdoor',
  'fence_gate',
  'hopper',
  'chest',
  'daylight_detector',
  'sculk_sensor',
  'lightning_rod',
  'lectern',
]);

export function isStaticBatchableCube(b: RedstoneBlock): boolean {
  if (b.type === 'air') return false;
  if (SPECIAL_GEOMETRY_TYPES.has(b.type) || DYNAMIC_CUBE_TYPES.has(b.type)) return false;
  if (isStairsBlock(b.type)) return false;
  return true;
}

export function isOpaqueBlockForOcclusion(b: RedstoneBlock): boolean {
  if (b.type === 'air') return false;
  if (SPECIAL_GEOMETRY_TYPES.has(b.type) || DYNAMIC_CUBE_TYPES.has(b.type)) return false;
  if (isStairsBlock(b.type)) return false;
  if (b.type === 'glass' || b.type === 'ice' || b.type === 'slime_block' || b.type === 'honey_block') return false;
  if (/glass|leaves|fence|carpet/.test(b.customMinecraftId || '')) return false;
  const meta = BLOCK_META_MAP[b.type];
  if (meta?.transparent) return false;
  return Boolean(meta?.fullBlock);
}

export function isInteriorOccludedCell(world: RedstoneWorld, x: number, y: number, z: number): boolean {
  if (x <= 0 || x >= world.width - 1 || y <= 0 || y >= world.height - 1 || z <= 0 || z >= world.depth - 1) {
    return false;
  }
  return (
    isOpaqueBlockForOcclusion(getBlockAt(world, x + 1, y, z)) &&
    isOpaqueBlockForOcclusion(getBlockAt(world, x - 1, y, z)) &&
    isOpaqueBlockForOcclusion(getBlockAt(world, x, y + 1, z)) &&
    isOpaqueBlockForOcclusion(getBlockAt(world, x, y - 1, z)) &&
    isOpaqueBlockForOcclusion(getBlockAt(world, x, y, z + 1)) &&
    isOpaqueBlockForOcclusion(getBlockAt(world, x, y, z - 1))
  );
}

export function countVisibleSurfaceCubes(world: RedstoneWorld): {
  totalStaticCubes: number;
  visibleStaticCubes: number;
  culledCount: number;
} {
  let totalStaticCubes = 0;
  let visibleStaticCubes = 0;
  for (let y = 0; y < world.height; y++) {
    for (let z = 0; z < world.depth; z++) {
      for (let x = 0; x < world.width; x++) {
        const b = getBlockAt(world, x, y, z);
        if (!isStaticBatchableCube(b)) continue;
        totalStaticCubes++;
        if (!isInteriorOccludedCell(world, x, y, z)) {
          visibleStaticCubes++;
        }
      }
    }
  }
  return {
    totalStaticCubes,
    visibleStaticCubes,
    culledCount: totalStaticCubes - visibleStaticCubes,
  };
}

export type AntiLagMode = 'auto' | 'on' | 'off';

export function shouldEnableAntiLag(mode: AntiLagMode, complexity: WorldComplexityStats): boolean {
  if (mode === 'on') return true;
  if (mode === 'off') return false;
  return complexity.isHeavySchematic;
}

function getCardinalFaceDelta(hit: THREE.Intersection): [number, number, number] {
  if (!hit.face) return [0, 1, 0];
  const q = new THREE.Quaternion();
  hit.object.getWorldQuaternion(q);
  if ((hit.object as THREE.InstancedMesh).isInstancedMesh && hit.instanceId !== undefined) {
    const im = hit.object as THREE.InstancedMesh;
    const mat4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const instQ = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    im.getMatrixAt(hit.instanceId, mat4);
    mat4.decompose(pos, instQ, scl);
    q.multiply(instQ);
  }
  const nw = hit.face.normal.clone().applyQuaternion(q);
  const ax = Math.abs(nw.x);
  const ay = Math.abs(nw.y);
  const az = Math.abs(nw.z);
  if (ax >= ay && ax >= az) return [nw.x >= 0 ? 1 : -1, 0, 0];
  if (ay >= ax && ay >= az) return [0, nw.y >= 0 ? 1 : -1, 0];
  return [0, 0, nw.z >= 0 ? 1 : -1];
}

function resolvePlacementFacing(
  world: RedstoneWorld,
  nx: number,
  ny: number,
  nz: number,
  dx: number,
  dy: number,
  dz: number,
  type: RedstoneBlockType,
  fallback: RedstoneFacing
): RedstoneFacing {
  if (type === 'lever' || type === 'button') {
    if (dy > 0) return 'up';
    if (dy < 0) return 'down';
    if (dx > 0) return 'e';
    if (dx < 0) return 'w';
    if (dz > 0) return 's';
    if (dz < 0) return 'n';
    return 'up';
  }
  if (type === 'redstone_torch') {
    if (dy !== 0) return 'up';
    if (dx > 0) return 'e';
    if (dx < 0) return 'w';
    if (dz > 0) return 's';
    if (dz < 0) return 'n';
    return 'up';
  }
  if (isStairsBlock(type)) {
    if (dy < 0) return 'up';
    return fallback === 'up' || fallback === 'down' ? 'n' : fallback;
  }
  if (isRailBlock(type)) {
    const isSolid = (cx: number, cy: number, cz: number) => {
      if (!inBounds(world, cx, cy, cz)) return true;
      const b = getBlockAt(world, cx, cy, cz);
      return b.type !== 'air' && !isRailBlock(b.type) && !isFluidBlock(b.type);
    };
    const railW = isRailBlock(getBlockAt(world, nx - 1, ny, nz).type);
    const railE = isRailBlock(getBlockAt(world, nx + 1, ny, nz).type);
    const railN = isRailBlock(getBlockAt(world, nx, ny, nz - 1).type);
    const railS = isRailBlock(getBlockAt(world, nx, ny, nz + 1).type);
    if ((railW || railE) && !(railN || railS)) {
      if (isSolid(nx - 1, ny, nz) && !isSolid(nx + 1, ny, nz)) return 'e';
      if (isSolid(nx + 1, ny, nz) && !isSolid(nx - 1, ny, nz)) return 'w';
      return fallback === 'w' ? 'w' : 'e';
    }
    if ((railN || railS) && !(railW || railE)) {
      if (isSolid(nx, ny, nz - 1) && !isSolid(nx, ny, nz + 1)) return 's';
      if (isSolid(nx, ny, nz + 1) && !isSolid(nx, ny, nz - 1)) return 'n';
      return fallback === 's' ? 's' : 'n';
    }
    // Check solid bumper walls around an isolated rail so cart launches cleanly into open side
    if (isSolid(nx - 1, ny, nz) && !isSolid(nx + 1, ny, nz)) return 'e';
    if (isSolid(nx + 1, ny, nz) && !isSolid(nx - 1, ny, nz)) return 'w';
    if (isSolid(nx, ny, nz - 1) && !isSolid(nx, ny, nz + 1)) return 's';
    if (isSolid(nx, ny, nz + 1) && !isSolid(nx, ny, nz - 1)) return 'n';
    return fallback === 'up' || fallback === 'down' ? 'e' : fallback;
  }
  return fallback;
}

function makeBadgeTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 96;
  c.height = 40;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(4, 4, 88, 32);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 3;
  ctx.strokeRect(4, 4, 88, 32);
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 20px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 48, 21);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildWorldFromProps(preset: RedstonePresetId, customBlueprint?: CustomRedstoneBlueprint): RedstoneWorld {
  if (customBlueprint && Array.isArray(customBlueprint.blocks) && customBlueprint.blocks.length > 0) {
    return buildCustomRedstoneWorld(customBlueprint);
  }
  return createRedstonePreset(preset);
}

export const MinecraftRedstone3D: React.FC<MinecraftRedstone3DProps> = ({
  preset,
  customBlueprint,
  paused,
  resetToken,
  tickRateHz = 10,
  isLight = false,
  onReadout,
  onRequestRun,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const worldRef = useRef<RedstoneWorld>(buildWorldFromProps(preset, customBlueprint));
  const pausedRef = useRef<boolean>(paused);
  pausedRef.current = paused;
  const tickRateRef = useRef<number>(tickRateHz);
  tickRateRef.current = tickRateHz;
  const onReadoutRef = useRef(onReadout);
  onReadoutRef.current = onReadout;

  const [heldSelection, setHeldSelection] = useState<HeldSelection>({
    type: 'redstone_dust',
    label: BLOCK_META_MAP.redstone_dust.label,
    minecraftId: BLOCK_META_MAP.redstone_dust.minecraftId,
  });
  const [placeFacing, setPlaceFacing] = useState<RedstoneFacing>('n');
  const [toolMode, setToolMode] = useState<ToolMode>('smart');
  const [activeSpawnTool, setActiveSpawnTool] = useState<ActiveSpawnTool>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [allBlocksOpen, setAllBlocksOpen] = useState(false);
  const [blockSearch, setBlockSearch] = useState('');
  const [blockCategoryFilter, setBlockCategoryFilter] = useState<'all' | RedstoneBlockCategory | 'cart' | 'projectile'>('all');

  // Projectile Trajectory Lab controls (shown cleanly when projectile mode or toggle enabled)
  const [projectileKind, setProjectileKind] = useState<MinecraftProjectileKind>('arrow');
  const [launchSpeed, setLaunchSpeed] = useState<number>(3.0);
  const [launchPitchDeg, setLaunchPitchDeg] = useState<number>(2);
  const [arrowPowerEnchant, setArrowPowerEnchant] = useState<number>(5);
  const [arrowCrit, setArrowCrit] = useState<boolean>(false);
  const [projectileCount, setProjectileCount] = useState<number>(1);
  const [trajectorySummary, setTrajectorySummary] = useState<PredictedTrajectoryResult | null>(null);

  const [dimensionUi, setDimensionUi] = useState<RedstoneDimension>(worldRef.current.dimension);
  const [antiLagMode, setAntiLagMode] = useState<AntiLagMode>('auto');
  const [antiLagActiveUi, setAntiLagActiveUi] = useState<boolean>(() =>
    analyzeWorldComplexity(worldRef.current).isHeavySchematic
  );
  const [iconUrls, setIconUrls] = useState<Partial<Record<RedstoneBlockType, string>>>({});
  const [itemIconUrls, setItemIconUrls] = useState<Partial<Record<MinecraftTextureId, string>>>({});
  const [hoverInfo, setHoverInfo] = useState<string>(
    'WASD di chuyển · Chuột trái tương tác · Chuột phải xem & chỉnh block'
  );
  const [tickCountUi, setTickCountUi] = useState(0);

  // Right-click Floating Block Inspector Popover (strictly hidden unless right-clicked)
  const [rightClickInspector, setRightClickInspector] = useState<RightClickInspectorState | null>(null);
  const [pendingMove, setPendingMove] = useState<{ x: number; y: number; z: number; label: string } | null>(null);

  const heldSelectionRef = useRef(heldSelection);
  heldSelectionRef.current = heldSelection;
  const placeFacingRef = useRef(placeFacing);
  placeFacingRef.current = placeFacing;
  const toolModeRef = useRef(toolMode);
  toolModeRef.current = toolMode;
  const activeSpawnToolRef = useRef(activeSpawnTool);
  activeSpawnToolRef.current = activeSpawnTool;
  const pendingMoveRef = useRef(pendingMove);
  pendingMoveRef.current = pendingMove;

  const projectileStateRef = useRef({
    kind: projectileKind,
    speed: launchSpeed,
    pitchDeg: launchPitchDeg,
    powerLevel: arrowPowerEnchant,
    crit: arrowCrit,
    count: projectileCount,
  });
  projectileStateRef.current = {
    kind: projectileKind,
    speed: launchSpeed,
    pitchDeg: launchPitchDeg,
    powerLevel: arrowPowerEnchant,
    crit: arrowCrit,
    count: projectileCount,
  };

  const rebuildSceneTriggerRef = useRef<() => void>(() => {});
  const rebuildTrajectoryTriggerRef = useRef<() => void>(() => {});
  const fireProjectileTriggerRef = useRef<() => void>(() => {});
  const cameraFitTriggerRef = useRef<() => void>(() => {});
  const onRequestRunRef = useRef(onRequestRun);
  onRequestRunRef.current = onRequestRun;
  const antiLagModeRef = useRef<AntiLagMode>(antiLagMode);
  antiLagModeRef.current = antiLagMode;
  const antiLagActiveRef = useRef<boolean>(antiLagActiveUi);
  const [isDraggingSchem, setIsDraggingSchem] = useState(false);
  const pistonAnimRef = useRef<Map<string, number>>(new Map());
  const leverAnimRef = useRef<Map<string, number>>(new Map());
  const prevArrowPosRef = useRef<Map<number, { x: number; y: number; z: number }>>(new Map());
  const forceNextTickRef = useRef<boolean>(false);
  const pressedKeysRef = useRef<Set<string>>(new Set());

  const handleManualStep = useCallback(() => {
    worldRef.current = stepRedstoneTick(worldRef.current);
    setTickCountUi(worldRef.current.tickCount);
    rebuildSceneTriggerRef.current();
  }, []);

  const cycleFacing = useCallback(() => {
    setPlaceFacing((prev) => {
      const idx = FACING_ORDER.indexOf(prev);
      return FACING_ORDER[(idx + 1) % FACING_ORDER.length];
    });
  }, []);

  const selectBlockType = useCallback((sel: HeldSelection) => {
    setHeldSelection(sel);
    setActiveSpawnTool(null);
    if (toolModeRef.current === 'break') setToolMode('smart');
  }, []);

  // Reset world when preset, customBlueprint, or resetToken changes
  useEffect(() => {
    worldRef.current = buildWorldFromProps(preset, customBlueprint);
    pistonAnimRef.current.clear();
    leverAnimRef.current.clear();
    prevArrowPosRef.current.clear();
    setDimensionUi(worldRef.current.dimension);
    setTickCountUi(worldRef.current.tickCount);
    setRightClickInspector(null);
    setPendingMove(null);
    if (preset === 'projectile_range') {
      setActiveSpawnTool({ kind: 'projectile', label: PROJECTILE_SPECS.arrow.label, texId: 'arrow' });
      setProjectileKind('arrow');
      setLaunchSpeed(PROJECTILE_SPECS.arrow.defaultSpeedPerTick);
      setLaunchPitchDeg(2);
    } else if (preset === 'railgun_test') {
      setActiveSpawnTool(null);
    }
    rebuildSceneTriggerRef.current();
    rebuildTrajectoryTriggerRef.current();
    if (worldRef.current.width > 16 || worldRef.current.depth > 16 || worldRef.current.height > 10) {
      cameraFitTriggerRef.current();
    }
  }, [preset, customBlueprint, resetToken]);

  // Trigger trajectory preview refresh when projectile sliders change
  useEffect(() => {
    rebuildTrajectoryTriggerRef.current();
  }, [projectileKind, launchSpeed, launchPitchDeg, arrowPowerEnchant, arrowCrit, activeSpawnTool]);

  // WASD + Space/Shift camera flight + R rotate
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (k === 'r') {
        cycleFacing();
        return;
      }
      if (k === 'f') {
        fireProjectileTriggerRef.current();
        return;
      }
      if (k === 'escape') {
        setRightClickInspector(null);
        setPendingMove(null);
        setAllBlocksOpen(false);
        return;
      }
      if (k === 'w' || k === 'a' || k === 's' || k === 'd' || k === ' ' || k === 'shift') {
        if (k === ' ') e.preventDefault();
        pressedKeysRef.current.add(k);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeysRef.current.delete(e.key.toLowerCase());
    };
    const onBlur = () => pressedKeysRef.current.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [cycleFacing]);

  // Download Sponge .schem (with JSON fallback via Alt-click)
  const handleExportSchematic = useCallback(async (asJson = false) => {
    const w = worldRef.current;
    if (asJson) {
      const jsonStr = exportWorldToJson(w);
      const blob = new Blob([jsonStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `redstone_${preset}_${Date.now()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const bytes = await exportWorldToSchemBytes(w);
    const ab = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(ab).set(bytes);
    const blob = new Blob([ab], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `redstone_${preset}.schem`;
    a.click();
    URL.revokeObjectURL(url);
  }, [preset]);

  const importSchematicFromFile = useCallback(async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const loaded = await importSchematicFile(new Uint8Array(buf), file.name);
      worldRef.current = loaded;
      pistonAnimRef.current.clear();
      leverAnimRef.current.clear();
      setDimensionUi(loaded.dimension);
      setTickCountUi(loaded.tickCount);
      setRightClickInspector(null);
      setPendingMove(null);
      setHoverInfo(`Đã dựng Schematic: ${file.name} (${loaded.width}×${loaded.height}×${loaded.depth}) — Đang chạy`);
      rebuildSceneTriggerRef.current();
      rebuildTrajectoryTriggerRef.current();
      cameraFitTriggerRef.current();
      onRequestRunRef.current?.();
    } catch (err) {
      setHoverInfo(`Lỗi đọc file Schematic: ${(err as Error).message}`);
    }
  }, []);

  const handleImportSchematicFile = useCallback(
    async (ev: React.ChangeEvent<HTMLInputElement>) => {
      const file = ev.target.files?.[0];
      ev.target.value = '';
      if (!file) return;
      await importSchematicFromFile(file);
    },
    [importSchematicFromFile]
  );

  // Three.js WebGL scene setup (mounts once, reactive rebuild on world change)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL guard per Three.js skill
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param) || '');
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const w0 = Math.max(300, container.clientWidth);
    const h0 = Math.max(240, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w0, h0);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const skyColor = new THREE.Color(isLight ? '#cadcf0' : '#0f172a');
    scene.background = skyColor;
    scene.fog = new THREE.Fog(skyColor, 34, 96);

    // RoomEnvironment reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(46, w0 / h0, 0.1, 180);
    const initW = worldRef.current.width;
    const initH = worldRef.current.height;
    const initD = worldRef.current.depth;
    const initSpan = Math.max(initW, initD, 12);
    camera.position.set(
      initW > 16 || initD > 16 ? initW * 0.5 + initSpan * 0.62 : 12.2,
      initH > 10 ? Math.max(9, initH * 0.95) : 8.8,
      initW > 16 || initD > 16 ? initD * 0.5 + initSpan * 0.72 : 13.6
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(initW * 0.5 - 0.5, Math.min(3.5, initH * 0.25), initD * 0.5 - 0.5);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.5;
    controls.maxDistance = 68;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.update();

    cameraFitTriggerRef.current = () => {
      const cw = worldRef.current;
      const cx = cw.width * 0.5 - 0.5;
      const cz = cw.depth * 0.5 - 0.5;
      const span = Math.max(cw.width, cw.depth, 12);
      controls.target.set(cx, Math.min(4.0, cw.height * 0.28), cz);
      camera.position.set(cx + span * 0.65, Math.max(8.5, cw.height * 0.92), cz + span * 0.75);
      controls.update();
    };

    // 3-point outdoor light rig
    const hemi = new THREE.HemisphereLight(0xcbe5ff, 0x3b4d2b, 0.92);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 1.65);
    keyLight.position.set(14, 22, 12);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -24;
      keyLight.shadow.camera.right = 24;
      keyLight.shadow.camera.top = 24;
      keyLight.shadow.camera.bottom = -24;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7cc4ff, 0.45);
    rimLight.position.set(-10, 8, -10);
    scene.add(rimLight);

    const groundGeo = new THREE.PlaneGeometry(140, 140);
    const groundMat = new THREE.MeshStandardMaterial({
      color: isLight ? 0xb4c8dd : 0x0b1220,
      roughness: 0.95,
      metalness: 0.02,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.set(12, -0.52, 12);
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const texSet: MinecraftTextureSet = createMinecraftTextureSet(
      renderer.capabilities.getMaxAnisotropy()
    );
    setIconUrls(texSet.iconUrls);
    setItemIconUrls(texSet.itemIconUrls);

    // Shared geometries (hoisted for zero leaks)
    const unitBoxGeo = new THREE.BoxGeometry(1, 1, 1);
    const pistonBodyGeo = new THREE.BoxGeometry(1, 1, 0.75);
    const pistonHeadGeo = new THREE.BoxGeometry(1, 1, 0.25);
    const pistonShaftGeo = new THREE.BoxGeometry(0.25, 0.25, 0.92);
    const slabGeo = new THREE.BoxGeometry(1, 0.125, 1);
    const railGeo = new THREE.BoxGeometry(0.96, 0.07, 0.96);
    const plateGeo = new THREE.BoxGeometry(0.86, 0.07, 0.86);
    const halfBoxGeo = new THREE.BoxGeometry(1, 0.5, 1);
    const stairBottomGeo = new THREE.BoxGeometry(1, 0.5, 1);
    const stairStepGeo = new THREE.BoxGeometry(1, 0.5, 0.5);
    const doorGeo = new THREE.BoxGeometry(0.96, 1.0, 0.18);
    const trapdoorGeo = new THREE.BoxGeometry(0.98, 0.16, 0.98);
    const gateGeo = new THREE.BoxGeometry(0.96, 0.75, 0.18);
    const hopperTopGeo = new THREE.BoxGeometry(0.94, 0.45, 0.94);
    const hopperMidGeo = new THREE.BoxGeometry(0.55, 0.4, 0.55);
    const chestGeo = new THREE.BoxGeometry(0.86, 0.86, 0.86);
    const rodGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.92, 8);
    const torchStickGeo = new THREE.BoxGeometry(0.125, 0.52, 0.125);
    const torchHeadGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const leverBaseGeo = new THREE.BoxGeometry(0.38, 0.18, 0.5);
    const leverHandleGeo = new THREE.BoxGeometry(0.12, 0.52, 0.12);
    const buttonGeo = new THREE.BoxGeometry(0.38, 0.14, 0.24);
    const dustCenterGeo = new THREE.BoxGeometry(0.30, 0.03, 0.30);
    const dustArmNSGeo = new THREE.BoxGeometry(0.18, 0.03, 0.38);
    const dustArmEWGeo = new THREE.BoxGeometry(0.38, 0.03, 0.18);
    const lockBarGeo = new THREE.BoxGeometry(0.86, 0.12, 0.14);
    const cartHullGeo = new THREE.BoxGeometry(0.78, 0.4, 0.88);
    const cartPayloadGeo = new THREE.BoxGeometry(0.58, 0.46, 0.58);
    const arrowShaftGeo = new THREE.BoxGeometry(0.08, 0.08, 0.75);
    const arrowTipGeo = new THREE.ConeGeometry(0.1, 0.22, 6);
    const arrowFletchGeo = new THREE.BoxGeometry(0.24, 0.02, 0.22);
    const arrowStreakGeo = new THREE.ConeGeometry(0.085, 0.75, 6);
    const projSphereGeo = new THREE.SphereGeometry(0.2, 12, 10);
    const crystalOctaGeo = new THREE.OctahedronGeometry(0.42, 0);
    const impactRingGeo = new THREE.RingGeometry(0.22, 0.42, 20);
    const trajBeadGeo = new THREE.SphereGeometry(0.065, 8, 6);
    const impactDotGeo = new THREE.SphereGeometry(0.11, 10, 8);
    const explosionUnitSphereGeo = new THREE.SphereGeometry(1, 14, 10);
    const fluidGeos: THREE.BoxGeometry[] = Array.from(
      { length: 8 },
      (_, lvl) => new THREE.BoxGeometry(0.995, Math.max(0.22, 1.0 - lvl * 0.11), 0.995)
    );
    const dustPowerMats: THREE.MeshStandardMaterial[] = Array.from({ length: 16 }, (_, p) => {
      const dCol = redstoneDustColor(p);
      return new THREE.MeshStandardMaterial({
        color: dCol,
        emissive: dCol,
        emissiveIntensity: p > 0 ? 0.35 + (p / 15) * 0.85 : 0.02,
        roughness: 0.48,
      });
    });
    const invisibleHitMat = new THREE.MeshBasicMaterial({ visible: false });

    const stdMat = (map: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}) =>
      new THREE.MeshStandardMaterial({
        map,
        roughness: 0.84,
        metalness: 0.04,
        ...extra,
      });

    const mats: Record<string, THREE.Material | THREE.Material[]> = {
      stone: stdMat(texSet.textures.stone),
      cobblestone: stdMat(texSet.textures.cobblestone),
      deepslate: stdMat(texSet.textures.deepslate),
      bedrock: stdMat(texSet.textures.bedrock, { roughness: 0.95 }),
      oak_planks: stdMat(texSet.textures.oak_planks),
      oak_log: [
        stdMat(texSet.textures.oak_log_side),
        stdMat(texSet.textures.oak_log_side),
        stdMat(texSet.textures.oak_log_top),
        stdMat(texSet.textures.oak_log_top),
        stdMat(texSet.textures.oak_log_side),
        stdMat(texSet.textures.oak_log_side),
      ],
      dirt: stdMat(texSet.textures.dirt),
      sand: stdMat(texSet.textures.sand),
      gravel: stdMat(texSet.textures.gravel),
      obsidian: stdMat(texSet.textures.obsidian, { roughness: 0.55, metalness: 0.15 }),
      crying_obsidian: stdMat(texSet.textures.crying_obsidian, {
        emissive: new THREE.Color(0x7e22ce),
        emissiveIntensity: 0.32,
      }),
      redstone_block: stdMat(texSet.textures.redstone_block, {
        emissive: new THREE.Color(0x881105),
        emissiveIntensity: 0.45,
        roughness: 0.45,
      }),
      redstone_lamp_off: stdMat(texSet.textures.redstone_lamp_off),
      redstone_lamp_on: stdMat(texSet.textures.redstone_lamp_on, {
        emissive: new THREE.Color(0xffaa33),
        emissiveIntensity: 0.72,
      }),
      copper_bulb_off: stdMat(texSet.textures.copper_bulb_off, { roughness: 0.4, metalness: 0.5 }),
      copper_bulb_on: stdMat(texSet.textures.copper_bulb_on, {
        emissive: new THREE.Color(0xffcf55),
        emissiveIntensity: 0.75,
        roughness: 0.4,
        metalness: 0.4,
      }),
      slime_block: stdMat(texSet.textures.slime_block, {
        transparent: true,
        opacity: 0.84,
        roughness: 0.32,
      }),
      honey_block: stdMat(texSet.textures.honey_block, {
        transparent: true,
        opacity: 0.85,
        roughness: 0.28,
      }),
      glazed_terracotta: stdMat(texSet.textures.glazed_terracotta, { roughness: 0.35 }),
      glass: stdMat(texSet.textures.glass, {
        transparent: true,
        opacity: 0.46,
        roughness: 0.18,
      }),
      grass: [
        stdMat(texSet.textures.grass_side),
        stdMat(texSet.textures.grass_side),
        stdMat(texSet.textures.grass_top),
        stdMat(texSet.textures.dirt),
        stdMat(texSet.textures.grass_side),
        stdMat(texSet.textures.grass_side),
      ],
      tnt: [
        stdMat(texSet.textures.tnt_side),
        stdMat(texSet.textures.tnt_side),
        stdMat(texSet.textures.tnt_top),
        stdMat(texSet.textures.tnt_bottom),
        stdMat(texSet.textures.tnt_side),
        stdMat(texSet.textures.tnt_side),
      ],
      tntPrimed: stdMat(texSet.textures.tnt_side, {
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.8,
      }),
      target: [
        stdMat(texSet.textures.target_side),
        stdMat(texSet.textures.target_side),
        stdMat(texSet.textures.target_top),
        stdMat(texSet.textures.target_top),
        stdMat(texSet.textures.target_side),
        stdMat(texSet.textures.target_side),
      ],
      targetLit: stdMat(texSet.textures.target_side, {
        emissive: new THREE.Color(0xdc2626),
        emissiveIntensity: 0.5,
      }),
      dispenser: [
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.dispenser_front),
      ],
      dropper: [
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.dropper_front),
      ],
      crafter: [
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.crafting_table_top),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.crafter_front),
      ],
      furnace: [
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.stone),
        stdMat(texSet.textures.stone),
        stdMat(texSet.textures.cobblestone),
        stdMat(texSet.textures.furnace_front),
      ],
      note_block: stdMat(texSet.textures.note_block),
      pistonSide: stdMat(texSet.textures.piston_side),
      pistonBottom: stdMat(texSet.textures.piston_bottom),
      pistonInner: stdMat(texSet.textures.piston_inner),
      pistonTopNormal: stdMat(texSet.textures.piston_top_normal),
      pistonTopSticky: stdMat(texSet.textures.piston_top_sticky),
      shaftWood: new THREE.MeshStandardMaterial({ color: 0xb69054, roughness: 0.78 }),
      observerFront: stdMat(texSet.textures.observer_front),
      observerSide: stdMat(texSet.textures.observer_side),
      observerTop: stdMat(texSet.textures.observer_top),
      observerBackOff: stdMat(texSet.textures.observer_back_off),
      observerBackOn: stdMat(texSet.textures.observer_back_on, {
        emissive: new THREE.Color(0xff2200),
        emissiveIntensity: 0.9,
      }),
      repeaterOff: stdMat(texSet.textures.repeater_off),
      repeaterOn: stdMat(texSet.textures.repeater_on),
      comparatorOff: stdMat(texSet.textures.comparator_off),
      comparatorOn: stdMat(texSet.textures.comparator_on),
      torchHeadOn: new THREE.MeshStandardMaterial({
        color: 0xff3b1f,
        emissive: 0xff3300,
        emissiveIntensity: 1.2,
        roughness: 0.35,
      }),
      torchHeadOff: new THREE.MeshStandardMaterial({ color: 0x4b120c, roughness: 0.8 }),
      ironLock: new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.55, metalness: 0.4 }),
      rail: stdMat(texSet.textures.rail, { transparent: true }),
      powered_rail_off: stdMat(texSet.textures.powered_rail_off, { transparent: true }),
      powered_rail_on: stdMat(texSet.textures.powered_rail_on, {
        emissive: new THREE.Color(0xff4400),
        emissiveIntensity: 0.35,
      }),
      detector_rail_off: stdMat(texSet.textures.detector_rail_off),
      detector_rail_on: stdMat(texSet.textures.detector_rail_on, {
        emissive: new THREE.Color(0xff2200),
        emissiveIntensity: 0.45,
      }),
      activator_rail_off: stdMat(texSet.textures.activator_rail_off),
      activator_rail_on: stdMat(texSet.textures.activator_rail_on, {
        emissive: new THREE.Color(0xff3300),
        emissiveIntensity: 0.45,
      }),
      water: stdMat(texSet.textures.water_still, {
        transparent: true,
        opacity: 0.72,
        roughness: 0.15,
      }),
      lava: stdMat(texSet.textures.lava_still, {
        emissive: new THREE.Color(0xf97316),
        emissiveIntensity: 0.85,
        roughness: 0.35,
      }),
      end_crystal_gem: new THREE.MeshStandardMaterial({
        color: 0xf472ff,
        emissive: 0xd946ef,
        emissiveIntensity: 0.75,
        transparent: true,
        opacity: 0.88,
        roughness: 0.15,
        metalness: 0.3,
      }),
      bed: stdMat(texSet.textures.bed_top),
      respawn_anchor: stdMat(texSet.textures.respawn_anchor, {
        emissive: new THREE.Color(0x9333ea),
        emissiveIntensity: 0.45,
      }),
      oak_door: stdMat(texSet.textures.oak_door),
      iron_door: stdMat(texSet.textures.iron_door, { metalness: 0.45, roughness: 0.4 }),
      oak_trapdoor: stdMat(texSet.textures.oak_trapdoor),
      iron_trapdoor: stdMat(texSet.textures.iron_trapdoor, { metalness: 0.45, roughness: 0.4 }),
      chest: stdMat(texSet.textures.chest_front),
      hopper: stdMat(texSet.textures.hopper_top, { metalness: 0.35, roughness: 0.5 }),
      daylight_detector: stdMat(texSet.textures.daylight_detector),
      sculk_sensor: stdMat(texSet.textures.sculk_sensor, {
        emissive: new THREE.Color(0x06b6d4),
        emissiveIntensity: 0.35,
      }),
      iron_block: stdMat(texSet.textures.iron_block, { metalness: 0.5, roughness: 0.35 }),
      gold_block: stdMat(texSet.textures.gold_block, { metalness: 0.65, roughness: 0.3 }),
      diamond_block: stdMat(texSet.textures.diamond_block, { metalness: 0.25, roughness: 0.22 }),
      emerald_block: stdMat(texSet.textures.emerald_block, { roughness: 0.25 }),
      copper_block: stdMat(texSet.textures.copper_block, { metalness: 0.55, roughness: 0.38 }),
      netherite_block: stdMat(texSet.textures.netherite_block, { metalness: 0.6, roughness: 0.42 }),
      netherrack: stdMat(texSet.textures.netherrack),
      soul_sand: stdMat(texSet.textures.soul_sand),
      magma_block: stdMat(texSet.textures.magma_block, {
        emissive: new THREE.Color(0xea580c),
        emissiveIntensity: 0.45,
      }),
      ice: stdMat(texSet.textures.ice, { transparent: true, opacity: 0.82, roughness: 0.12 }),
      packed_ice: stdMat(texSet.textures.ice, { roughness: 0.18 }),
      blue_ice: stdMat(texSet.textures.ice, { emissive: new THREE.Color(0x3b82f6), emissiveIntensity: 0.15 }),
      white_wool: stdMat(texSet.textures.white_wool, { roughness: 0.95 }),
      red_wool: stdMat(texSet.textures.red_wool, { roughness: 0.95 }),
      blue_wool: stdMat(texSet.textures.blue_wool, { roughness: 0.95 }),
      bricks: stdMat(texSet.textures.bricks),
      stone_bricks: stdMat(texSet.textures.stone_bricks),
      bookshelf: stdMat(texSet.textures.bookshelf),
      crafting_table: stdMat(texSet.textures.crafting_table_top),
      barrel: stdMat(texSet.textures.oak_planks),
      beacon: stdMat(texSet.textures.diamond_block, {
        emissive: new THREE.Color(0x67e8f9),
        emissiveIntensity: 0.55,
      }),
      sea_lantern: stdMat(texSet.textures.sea_lantern, {
        emissive: new THREE.Color(0x99f6e4),
        emissiveIntensity: 0.5,
      }),
      glowstone: stdMat(texSet.textures.glowstone, {
        emissive: new THREE.Color(0xfbbf24),
        emissiveIntensity: 0.65,
      }),
      hay_block: stdMat(texSet.textures.oak_planks),
      moss_block: stdMat(texSet.textures.moss_block),
      amethyst_block: stdMat(texSet.textures.amethyst_block, { roughness: 0.3 }),
      quartz_block: stdMat(texSet.textures.quartz_block),
      end_stone: stdMat(texSet.textures.end_stone),
      purpur_block: stdMat(texSet.textures.purpur_block),
      prismarine: stdMat(texSet.textures.prismarine),
      basalt: stdMat(texSet.textures.deepslate),
      tuff: stdMat(texSet.textures.stone),
      cartHull: new THREE.MeshStandardMaterial({ color: 0x525866, metalness: 0.55, roughness: 0.42 }),
      arrowShaft: new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.7 }),
      arrowTip: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.6, roughness: 0.3 }),
    };

    const worldRoot = new THREE.Group();
    scene.add(worldRoot);
    const staticRoot = new THREE.Group();
    const dynamicRoot = new THREE.Group();
    worldRoot.add(staticRoot, dynamicRoot);

    const trajectoryRoot = new THREE.Group();
    scene.add(trajectoryRoot);

    const hoverWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1.02, 1.02, 1.02)),
      new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.78 })
    );
    hoverWire.visible = false;
    scene.add(hoverWire);

    let staticRaycastTargets: THREE.Object3D[] = [];
    let dynamicRaycastTargets: THREE.Object3D[] = [];
    let raycastTargets: THREE.Object3D[] = [];
    let instancedCoordsMap = new WeakMap<THREE.Object3D, Array<{ gx: number; gy: number; gz: number }>>();
    let lastStaticSig = -1;
    let lastStaticShadowState: boolean | null = null;
    const dynamicPistons: Array<{ key: string; headGrp: THREE.Group; targetExt: number }> = [];
    const dynamicLevers: Array<{ key: string; handlePivot: THREE.Group; targetOn: boolean }> = [];
    const rotatingCrystals: THREE.Object3D[] = [];
    const dynamicProjectiles: Array<{
      id: number;
      obj: THREE.Object3D;
      startX: number;
      startY: number;
      startZ: number;
      endX: number;
      endY: number;
      endZ: number;
      stuck: boolean;
      spinMesh?: THREE.Object3D;
      streakMesh?: THREE.Mesh;
    }> = [];
    const persistentMaterials: THREE.Material[] = [];
    const dynamicMaterials: THREE.Material[] = [];
    const dynamicGeometries: THREE.BufferGeometry[] = [];
    const dynamicTextures: THREE.Texture[] = [];
    const trajMaterials: THREE.Material[] = [];
    const trajGeometries: THREE.BufferGeometry[] = [];

    let hoveredWorldPt: THREE.Vector3 | null = null;

    const dynamicColorMatCache = new Map<string, THREE.MeshStandardMaterial>();
    const getDynamicColorMat = (hex: string, customMcId?: string): THREE.MeshStandardMaterial => {
      const idLow = (customMcId || '').toLowerCase();
      const isGlass = /glass/.test(idLow);
      const isWool = /wool|carpet/.test(idLow);
      const isWood = /plank|wood|log|fence|bamboo|cherry|spruce|birch|oak|acacia|mangrove|crimson|warped|pale_oak/.test(idLow);
      const isDarkStone = /deepslate|blackstone|sculk|basalt/.test(idLow);
      const isLeaves = /leaves|moss|azalea/.test(idLow);
      const isEmissive = /glow|froglight|lantern|shroomlight|sea_lantern/.test(idLow);
      const familyKey = isGlass
        ? 'glass'
        : isWool
          ? 'wool'
          : isWood
            ? 'wood'
            : isDarkStone
              ? 'dark'
              : isLeaves
                ? 'leaves'
                : isEmissive
                  ? 'glow'
                  : 'stone';
      const cacheKey = `${hex}|${familyKey}`;
      const cached = dynamicColorMatCache.get(cacheKey);
      if (cached) return cached;

      const baseTex =
        familyKey === 'glass'
          ? texSet.textures.glass
          : familyKey === 'wool'
            ? texSet.textures.white_wool
            : familyKey === 'wood'
              ? texSet.textures.oak_planks
              : familyKey === 'dark'
                ? texSet.textures.deepslate
                : familyKey === 'leaves'
                  ? texSet.textures.moss_block
                  : familyKey === 'glow'
                    ? texSet.textures.glowstone
                    : texSet.textures.stone;
      const m = new THREE.MeshStandardMaterial({
        map: baseTex,
        color: new THREE.Color(hex),
        transparent: isGlass,
        opacity: isGlass ? 0.56 : 1,
        emissive: isEmissive ? new THREE.Color(hex) : undefined,
        emissiveIntensity: isEmissive ? 0.45 : 0,
        roughness: isGlass ? 0.2 : 0.82,
        metalness: 0.06,
      });
      dynamicColorMatCache.set(cacheKey, m);
      persistentMaterials.push(m);
      return m;
    };

    const buildCurveTubeGeo = (
      rawPts: THREE.Vector3[],
      radius = 0.032,
      radialSegments = 6
    ): THREE.TubeGeometry | null => {
      const clean: THREE.Vector3[] = [];
      for (const p of rawPts) {
        if (clean.length === 0 || p.distanceToSquared(clean[clean.length - 1]) > 1e-4) {
          clean.push(p);
        }
      }
      if (clean.length < 2) return null;
      const curve = new THREE.CatmullRomCurve3(clean);
      const tubularSegments = Math.min(96, Math.max(8, clean.length * 2));
      return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
    };

    const computeCurrentLaunchVector = (): { origin: THREE.Vector3; velocity: THREE.Vector3 } => {
      const ps = projectileStateRef.current;
      const forward = new THREE.Vector3();
      camera.getWorldDirection(forward);
      const origin = camera.position.clone().addScaledVector(forward, 1.6);
      origin.y = Math.max(1.2, origin.y - 0.35);

      let dir: THREE.Vector3;
      if (hoveredWorldPt) {
        dir = hoveredWorldPt.clone().sub(origin);
        if (dir.lengthSq() < 0.05) dir.copy(forward);
        else dir.normalize();
      } else {
        dir = forward.clone().normalize();
      }
      // Preserve true 3D aim pitch toward hovered target (or camera forward), plus subtle user pitch offset
      const horiz = Math.hypot(dir.x, dir.z) || 1e-4;
      const basePitch = Math.asin(THREE.MathUtils.clamp(dir.y, -0.96, 0.96));
      const aimPitch = THREE.MathUtils.clamp(
        basePitch + THREE.MathUtils.degToRad(ps.pitchDeg),
        THREE.MathUtils.degToRad(-80),
        THREE.MathUtils.degToRad(82)
      );
      const cosP = Math.cos(aimPitch);
      const vxDir = (dir.x / horiz) * cosP;
      const vzDir = (dir.z / horiz) * cosP;
      const vyDir = Math.sin(aimPitch);
      const fullDir = new THREE.Vector3(vxDir, vyDir, vzDir).normalize();

      return {
        origin,
        velocity: fullDir.multiplyScalar(ps.speed),
      };
    };

    const rebuildTrajectoryOverlay = () => {
      while (trajectoryRoot.children.length > 0) {
        trajectoryRoot.remove(trajectoryRoot.children[trajectoryRoot.children.length - 1]);
      }
      for (const m of trajMaterials) m.dispose();
      for (const g of trajGeometries) g.dispose();
      trajMaterials.length = 0;
      trajGeometries.length = 0;

      const isProjectileToolActive = activeSpawnToolRef.current?.kind === 'projectile';
      if (!isProjectileToolActive) {
        setTrajectorySummary(null);
        return;
      }

      const w = worldRef.current;
      const ps = projectileStateRef.current;
      const { origin, velocity } = computeCurrentLaunchVector();
      const pred = predictMinecraftTrajectory({
        origin: { x: origin.x, y: origin.y, z: origin.z },
        velocity: { x: velocity.x, y: velocity.y, z: velocity.z },
        kind: ps.kind,
        powerLevel: ps.powerLevel,
        crit: ps.crit,
        maxTicks: 140,
        isSolidAt: (gx, gy, gz) => {
          if (!inBounds(w, gx, gy, gz)) return false;
          const b = getBlockAt(w, gx, gy, gz);
          return b.type !== 'air' && !isFluidBlock(b.type) && !isRailBlock(b.type);
        },
        isWaterAt: (gx, gy, gz) => getBlockAt(w, gx, gy, gz).type === 'water',
      });
      setTrajectorySummary(pred);

      if (pred.points.length >= 2) {
        const pts = pred.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
        const trajColor = new THREE.Color(PROJECTILE_SPECS[ps.kind].colorHex);
        const tubeGeo = buildCurveTubeGeo(pts, 0.034, 6);
        if (tubeGeo) {
          const tubeMat = new THREE.MeshBasicMaterial({
            color: trajColor,
            transparent: true,
            opacity: 0.9,
          });
          trajGeometries.push(tubeGeo);
          trajMaterials.push(tubeMat);
          trajectoryRoot.add(new THREE.Mesh(tubeGeo, tubeMat));
        } else {
          const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
          const lineMat = new THREE.LineBasicMaterial({
            color: trajColor,
            transparent: true,
            opacity: 0.92,
          });
          trajGeometries.push(lineGeo);
          trajMaterials.push(lineMat);
          trajectoryRoot.add(new THREE.Line(lineGeo, lineMat));
        }

        const beadMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.95,
        });
        trajMaterials.push(beadMat);
        for (let idx = 2; idx < pts.length; idx += 3) {
          const bead = new THREE.Mesh(trajBeadGeo, beadMat);
          bead.position.copy(pts[idx]);
          trajectoryRoot.add(bead);
        }
      }

      if (pred.impactPos) {
        const trajColor = new THREE.Color(PROJECTILE_SPECS[ps.kind].colorHex);
        const ringMat = new THREE.MeshBasicMaterial({
          color: trajColor,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        });
        const dotMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.95,
        });
        trajMaterials.push(ringMat, dotMat);
        const ring = new THREE.Mesh(impactRingGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(pred.impactPos.x, pred.impactPos.y + 0.04, pred.impactPos.z);
        const dot = new THREE.Mesh(impactDotGeo, dotMat);
        dot.position.set(pred.impactPos.x, pred.impactPos.y + 0.06, pred.impactPos.z);
        trajectoryRoot.add(ring, dot);
      }
    };

    rebuildTrajectoryTriggerRef.current = rebuildTrajectoryOverlay;

    fireProjectileTriggerRef.current = () => {
      const ps = projectileStateRef.current;
      const { origin, velocity } = computeCurrentLaunchVector();
      worldRef.current = spawnProjectile(
        worldRef.current,
        ps.kind,
        { x: origin.x, y: origin.y, z: origin.z },
        { x: velocity.x, y: velocity.y, z: velocity.z },
        { powerLevel: ps.powerLevel, crit: ps.crit, count: ps.count }
      );
      forceNextTickRef.current = true;
      rebuildMeshes();
      onRequestRunRef.current?.();
    };

    const syncAdaptiveRendererProfile = (useAntiLag: boolean) => {
      const targetPR = isSoftwareGl || useAntiLag ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      if (renderer.getPixelRatio() !== targetPR) {
        renderer.setPixelRatio(targetPR);
      }
      const allowShadows = !isSoftwareGl && !useAntiLag;
      if (renderer.shadowMap.enabled !== allowShadows) {
        renderer.shadowMap.enabled = allowShadows;
        renderer.shadowMap.needsUpdate = true;
      }
      keyLight.castShadow = allowShadows;
    };

    const instDummy = new THREE.Object3D();

    const rebuildMeshes = () => {
      while (dynamicRoot.children.length > 0) {
        dynamicRoot.remove(dynamicRoot.children[dynamicRoot.children.length - 1]);
      }
      for (const dm of dynamicMaterials) dm.dispose();
      for (const dg of dynamicGeometries) dg.dispose();
      for (const dt of dynamicTextures) dt.dispose();
      dynamicMaterials.length = 0;
      dynamicGeometries.length = 0;
      dynamicTextures.length = 0;
      dynamicRaycastTargets = [];
      dynamicPistons.length = 0;
      dynamicLevers.length = 0;
      rotatingCrystals.length = 0;
      dynamicProjectiles.length = 0;

      const w = worldRef.current;
      const complexity = analyzeWorldComplexity(w);
      const useAntiLag = shouldEnableAntiLag(antiLagModeRef.current, complexity);
      if (antiLagActiveRef.current !== useAntiLag) {
        antiLagActiveRef.current = useAntiLag;
        setAntiLagActiveUi(useAntiLag);
      }
      syncAdaptiveRendererProfile(useAntiLag);

      let litLamps = 0;
      let poweredDust = 0;
      let extendedPistons = 0;

      // Single pass over world blocks: compute static FNV-1a signature + render dynamic/special blocks immediately
      let staticSig = 2166136261;
      const hashStr = (s: string) => {
        for (let k = 0; k < s.length; k++) {
          staticSig = Math.imul(staticSig ^ s.charCodeAt(k), 16777619);
        }
      };

      const total = w.blocks.length;
      const ww = w.width;
      const wd = w.depth;
      const wh = ww * wd;

      for (let i = 0; i < total; i++) {
        const b = w.blocks[i];
        if (b.type === 'air') continue;

        const y = Math.floor(i / wh);
        const rem = i - y * wh;
        const z = Math.floor(rem / ww);
        const x = rem - z * ww;

        if (isStaticBatchableCube(b)) {
          staticSig = Math.imul(staticSig ^ i, 16777619);
          hashStr(b.type);
          if (b.facing !== 'n') hashStr(b.facing);
          if (b.customColor) hashStr(b.customColor);
          if (b.customMinecraftId) hashStr(b.customMinecraftId);
          continue;
        }

        if ((b.type === 'redstone_lamp' || b.type === 'copper_bulb') && b.powered) litLamps++;
        if (b.type === 'redstone_dust' && b.power > 0) poweredDust++;
        if ((b.type === 'piston' || b.type === 'sticky_piston') && b.extended) extendedPistons++;

        const grp = new THREE.Group();
        grp.position.set(x, y, z);
        grp.userData = { gx: x, gy: y, gz: z };

        const tagHitbox = (obj: THREE.Object3D) => {
          obj.userData = { gx: x, gy: y, gz: z };
          obj.traverse((child) => {
            child.userData = { gx: x, gy: y, gz: z };
            if ((child as THREE.Mesh).isMesh) {
              dynamicRaycastTargets.push(child);
            }
          });
        };

            if (b.type === 'piston' || b.type === 'sticky_piston') {
              const oriGrp = new THREE.Group();
              const bodyMats = [
                mats.pistonSide as THREE.Material,
                mats.pistonSide as THREE.Material,
                mats.pistonSide as THREE.Material,
                mats.pistonSide as THREE.Material,
                mats.pistonBottom as THREE.Material,
                mats.pistonInner as THREE.Material,
              ];
              const body = new THREE.Mesh(pistonBodyGeo, bodyMats);
              body.position.set(0, 0, 0.125);
              body.castShadow = true;
              body.receiveShadow = true;
              oriGrp.add(body);
              tagHitbox(body);

              const headGrp = new THREE.Group();
              const frontPlateMat = (b.type === 'sticky_piston' ? mats.pistonTopSticky : mats.pistonTopNormal) as THREE.Material;
              const headMats = [
                mats.shaftWood as THREE.Material,
                mats.shaftWood as THREE.Material,
                mats.shaftWood as THREE.Material,
                mats.shaftWood as THREE.Material,
                mats.pistonTopNormal as THREE.Material,
                frontPlateMat,
              ];
              const head = new THREE.Mesh(pistonHeadGeo, headMats);
              head.position.set(0, 0, -0.375);
              head.castShadow = true;
              const shaft = new THREE.Mesh(pistonShaftGeo, mats.shaftWood);
              shaft.position.set(0, 0, 0.08);
              headGrp.add(head, shaft);

              const key = `${x},${y},${z}`;
              const curAnim = pistonAnimRef.current.get(key) ?? (b.extended ? 1 : 0);
              headGrp.position.z = -curAnim;
              oriGrp.add(headGrp);
              tagHitbox(head);

              orientGroupToFacing(oriGrp, b.facing);
              grp.add(oriGrp);
              dynamicPistons.push({ key, headGrp, targetExt: b.extended ? 1 : 0 });
            } else if (b.type === 'observer') {
              const obsMats = [
                mats.observerSide as THREE.Material,
                mats.observerSide as THREE.Material,
                mats.observerTop as THREE.Material,
                mats.observerTop as THREE.Material,
                (b.powered ? mats.observerBackOn : mats.observerBackOff) as THREE.Material,
                mats.observerFront as THREE.Material,
              ];
              const m = new THREE.Mesh(unitBoxGeo, obsMats);
              m.castShadow = true;
              m.receiveShadow = true;
              orientGroupToFacing(m, b.facing);
              grp.add(m);
              tagHitbox(m);
            } else if (b.type === 'repeater') {
              const baseMat = (b.powered ? mats.repeaterOn : mats.repeaterOff) as THREE.Material;
              const ori = new THREE.Group();
              const slab = new THREE.Mesh(slabGeo, [
                mats.stone as THREE.Material,
                mats.stone as THREE.Material,
                baseMat,
                mats.stone as THREE.Material,
                mats.stone as THREE.Material,
                mats.stone as THREE.Material,
              ]);
              slab.position.y = -0.4375;
              slab.receiveShadow = true;
              ori.add(slab);

              const tMat = (b.powered ? mats.torchHeadOn : mats.torchHeadOff) as THREE.Material;
              const tFront = new THREE.Mesh(torchHeadGeo, tMat);
              tFront.position.set(0, -0.28, -0.26);
              const tBack = new THREE.Mesh(torchHeadGeo, tMat);
              tBack.position.set(0, -0.28, -0.05 + (b.delay - 1) * 0.12);
              ori.add(tFront, tBack);

              if (b.locked) {
                const lockBar = new THREE.Mesh(lockBarGeo, mats.ironLock);
                lockBar.position.set(0, -0.31, tBack.position.z);
                ori.add(lockBar);
              }
              orientGroupToFacing(ori, b.facing === 'up' || b.facing === 'down' ? 'n' : b.facing);
              grp.add(ori);
              tagHitbox(slab);
            } else if (b.type === 'comparator') {
              const baseMat = (b.power > 0 ? mats.comparatorOn : mats.comparatorOff) as THREE.Material;
              const ori = new THREE.Group();
              const slab = new THREE.Mesh(slabGeo, [
                mats.stone as THREE.Material,
                mats.stone as THREE.Material,
                baseMat,
                mats.stone as THREE.Material,
                mats.stone as THREE.Material,
                mats.stone as THREE.Material,
              ]);
              slab.position.y = -0.4375;
              slab.receiveShadow = true;
              ori.add(slab);

              const tRearMat = (b.power > 0 ? mats.torchHeadOn : mats.torchHeadOff) as THREE.Material;
              const tL = new THREE.Mesh(torchHeadGeo, tRearMat);
              tL.position.set(-0.24, -0.28, 0.24);
              const tR = new THREE.Mesh(torchHeadGeo, tRearMat);
              tR.position.set(0.24, -0.28, 0.24);
              const tSub = new THREE.Mesh(
                torchHeadGeo,
                (b.mode === 'subtract' ? mats.torchHeadOn : mats.torchHeadOff) as THREE.Material
              );
              tSub.position.set(0, b.mode === 'subtract' ? -0.24 : -0.32, -0.28);
              ori.add(tL, tR, tSub);

              orientGroupToFacing(ori, b.facing === 'up' || b.facing === 'down' ? 'n' : b.facing);
              grp.add(ori);
              tagHitbox(slab);
            } else if (b.type === 'redstone_torch') {
              const torchGrp = new THREE.Group();
              const stick = new THREE.Mesh(torchStickGeo, mats.shaftWood);
              stick.position.y = -0.22;
              const head = new THREE.Mesh(torchHeadGeo, b.powered ? mats.torchHeadOn : mats.torchHeadOff);
              head.position.y = 0.08;
              torchGrp.add(stick, head);

              if (b.facing !== 'up' && b.facing !== 'down') {
                const yawGrp = new THREE.Group();
                yawGrp.rotation.y = yawFromHorizontalFacing(b.facing);
                torchGrp.position.set(0, 0.08, 0.34);
                torchGrp.rotation.x = -0.45;
                yawGrp.add(torchGrp);
                grp.add(yawGrp);
                tagHitbox(yawGrp);
              } else {
                grp.add(torchGrp);
                tagHitbox(torchGrp);
              }
            } else if (b.type === 'lever') {
              const ori = new THREE.Group();
              const base = new THREE.Mesh(leverBaseGeo, mats.cobblestone);
              base.position.y = -0.41;
              const pivot = new THREE.Group();
              pivot.position.set(0, -0.35, 0);
              const handle = new THREE.Mesh(leverHandleGeo, mats.shaftWood);
              handle.position.y = 0.24;
              pivot.add(handle);

              const key = `${x},${y},${z}`;
              const curAng = leverAnimRef.current.get(key) ?? (b.powered ? 0.65 : -0.65);
              pivot.rotation.x = curAng;
              ori.add(base, pivot);

              if (b.facing === 'down') {
                ori.rotation.x = Math.PI;
                grp.add(ori);
              } else if (b.facing !== 'up') {
                const yawGrp = new THREE.Group();
                yawGrp.rotation.y = yawFromHorizontalFacing(b.facing);
                ori.rotation.x = -Math.PI / 2;
                yawGrp.add(ori);
                grp.add(yawGrp);
              } else {
                grp.add(ori);
              }
              tagHitbox(base);
              tagHitbox(handle);
              dynamicLevers.push({ key, handlePivot: pivot, targetOn: b.powered });
            } else if (b.type === 'button') {
              const btn = new THREE.Mesh(buttonGeo, mats.stone);
              btn.position.y = b.powered ? -0.46 : -0.43;
              if (b.facing === 'down') {
                btn.position.y = b.powered ? 0.46 : 0.43;
                grp.add(btn);
              } else if (b.facing !== 'up') {
                const ori = new THREE.Group();
                ori.add(btn);
                const yawGrp = new THREE.Group();
                yawGrp.rotation.y = yawFromHorizontalFacing(b.facing);
                ori.rotation.x = -Math.PI / 2;
                yawGrp.add(ori);
                grp.add(yawGrp);
              } else {
                grp.add(btn);
              }
              tagHitbox(btn);
            } else if (b.type === 'oak_pressure_plate' || b.type === 'stone_pressure_plate') {
              const pm = b.type === 'oak_pressure_plate' ? mats.oak_planks : mats.stone;
              const plate = new THREE.Mesh(plateGeo, pm);
              plate.position.y = b.powered ? -0.475 : -0.455;
              grp.add(plate);
              tagHitbox(plate);
            } else if (b.type === 'redstone_dust') {
              const pIdx = Math.max(0, Math.min(15, Math.round(b.power)));
              const dMat = dustPowerMats[pIdx];

              const center = new THREE.Mesh(dustCenterGeo, dMat);
              center.position.y = -0.485;
              grp.add(center);

              const c = b.connections;
              if (c.n) {
                const armN = new THREE.Mesh(dustArmNSGeo, dMat);
                armN.position.set(0, -0.485, -0.31);
                grp.add(armN);
              }
              if (c.s) {
                const armS = new THREE.Mesh(dustArmNSGeo, dMat);
                armS.position.set(0, -0.485, 0.31);
                grp.add(armS);
              }
              if (c.e) {
                const armE = new THREE.Mesh(dustArmEWGeo, dMat);
                armE.position.set(0.31, -0.485, 0);
                grp.add(armE);
              }
              if (c.w) {
                const armW = new THREE.Mesh(dustArmEWGeo, dMat);
                armW.position.set(-0.31, -0.485, 0);
                grp.add(armW);
              }
              const hit = new THREE.Mesh(slabGeo, invisibleHitMat);
              hit.position.y = -0.44;
              grp.add(hit);
              tagHitbox(hit);
            } else if (isRailBlock(b.type)) {
              const rMat =
                b.type === 'powered_rail'
                  ? b.powered
                    ? mats.powered_rail_on
                    : mats.powered_rail_off
                  : b.type === 'detector_rail'
                    ? b.powered
                      ? mats.detector_rail_on
                      : mats.detector_rail_off
                    : b.type === 'activator_rail'
                      ? b.powered
                        ? mats.activator_rail_on
                        : mats.activator_rail_off
                      : mats.rail;
              const m = new THREE.Mesh(railGeo, rMat);
              m.position.y = -0.46;
              m.rotation.y = b.facing === 'e' || b.facing === 'w' ? Math.PI / 2 : 0;
              m.receiveShadow = !useAntiLag;
              grp.add(m);
              tagHitbox(m);
            } else if (isFluidBlock(b.type)) {
              const lvl = Math.max(0, Math.min(b.type === 'water' ? 7 : 3, b.fluidLevel));
              const hFrac = Math.max(0.22, 1.0 - lvl * 0.11);
              const fg = fluidGeos[lvl];
              const m = new THREE.Mesh(fg, b.type === 'water' ? mats.water : mats.lava);
              m.position.y = -0.5 + hFrac * 0.5;
              grp.add(m);
              tagHitbox(m);
            } else if (b.type === 'end_crystal') {
              const base = new THREE.Mesh(slabGeo, mats.obsidian);
              base.position.y = -0.43;
              const gem = new THREE.Mesh(crystalOctaGeo, mats.end_crystal_gem);
              gem.position.y = 0.15;
              grp.add(base, gem);
              rotatingCrystals.push(gem);
              tagHitbox(base);
              tagHitbox(gem);
            } else if (b.type === 'bed') {
              const m = new THREE.Mesh(halfBoxGeo, mats.bed);
              m.position.y = -0.25;
              orientGroupToFacing(m, b.facing);
              grp.add(m);
              tagHitbox(m);
            } else if (b.type === 'oak_door' || b.type === 'iron_door') {
              const dm = b.type === 'iron_door' ? mats.iron_door : mats.oak_door;
              const pivot = new THREE.Group();
              const panel = new THREE.Mesh(doorGeo, dm);
              pivot.add(panel);
              const yaw = yawFromHorizontalFacing(b.facing) + (b.open ? Math.PI / 2 : 0);
              pivot.rotation.y = yaw;
              grp.add(pivot);
              tagHitbox(panel);
            } else if (b.type === 'oak_trapdoor' || b.type === 'iron_trapdoor') {
              const tm = b.type === 'iron_trapdoor' ? mats.iron_trapdoor : mats.oak_trapdoor;
              const panel = new THREE.Mesh(trapdoorGeo, tm);
              if (b.open) {
                panel.rotation.x = Math.PI / 2;
                panel.position.set(0, 0, -0.41);
              } else {
                panel.position.y = -0.42;
              }
              const ori = new THREE.Group();
              ori.add(panel);
              orientGroupToFacing(ori, b.facing);
              grp.add(ori);
              tagHitbox(panel);
            } else if (b.type === 'fence_gate') {
              const panel = new THREE.Mesh(gateGeo, mats.oak_planks);
              const yaw = yawFromHorizontalFacing(b.facing) + (b.open ? Math.PI / 2 : 0);
              panel.rotation.y = yaw;
              grp.add(panel);
              tagHitbox(panel);
            } else if (b.type === 'hopper') {
              const top = new THREE.Mesh(hopperTopGeo, mats.hopper);
              top.position.y = 0.25;
              const mid = new THREE.Mesh(hopperMidGeo, mats.hopper);
              mid.position.y = -0.15;
              grp.add(top, mid);
              tagHitbox(top);
              tagHitbox(mid);
            } else if (b.type === 'chest') {
              const m = new THREE.Mesh(chestGeo, mats.chest);
              m.position.y = -0.06;
              orientGroupToFacing(m, b.facing);
              grp.add(m);
              tagHitbox(m);
            } else if (b.type === 'daylight_detector' || b.type === 'sculk_sensor') {
              const m = new THREE.Mesh(halfBoxGeo, b.type === 'daylight_detector' ? mats.daylight_detector : mats.sculk_sensor);
              m.position.y = -0.25;
              grp.add(m);
              tagHitbox(m);
            } else if (b.type === 'lightning_rod') {
              const m = new THREE.Mesh(rodGeo, mats.copper_block);
              grp.add(m);
              tagHitbox(m);
            } else if (b.type === 'lectern') {
              const m = new THREE.Mesh(chestGeo, mats.oak_planks);
              m.position.y = -0.05;
              grp.add(m);
              tagHitbox(m);
            } else if (isStairsBlock(b.type)) {
              const stairMat: THREE.Material = b.customColor
                ? getDynamicColorMat(b.customColor, b.customMinecraftId || b.type)
                : ((b.type === 'oak_stairs'
                    ? mats.oak_planks
                    : b.type === 'cobblestone_stairs'
                      ? mats.cobblestone
                      : b.type === 'stone_brick_stairs'
                        ? mats.stone_bricks
                        : b.type === 'quartz_stairs'
                          ? mats.quartz_block
                          : b.type === 'brick_stairs'
                            ? mats.bricks
                            : mats.stone) as THREE.Material);
              const ori = new THREE.Group();
              const upsideDown = b.facing === 'up' || b.facing === 'down';
              const bottom = new THREE.Mesh(stairBottomGeo, stairMat);
              bottom.position.y = upsideDown ? 0.25 : -0.25;
              bottom.castShadow = true;
              bottom.receiveShadow = true;
              const step = new THREE.Mesh(stairStepGeo, stairMat);
              step.position.set(0, upsideDown ? -0.25 : 0.25, b.facing === 'down' ? 0.25 : -0.25);
              step.castShadow = true;
              step.receiveShadow = true;
              ori.add(bottom, step);
              if (!upsideDown) {
                orientGroupToFacing(ori, b.facing);
              }
              grp.add(ori);
              tagHitbox(bottom);
              tagHitbox(step);
            } else {
              // Dynamic stateful cubes (redstone_lamp, copper_bulb, target, tnt)
              let mat: THREE.Material | THREE.Material[] | undefined;
              if (b.type === 'redstone_lamp') mat = b.powered ? mats.redstone_lamp_on : mats.redstone_lamp_off;
              else if (b.type === 'copper_bulb') mat = b.powered ? mats.copper_bulb_on : mats.copper_bulb_off;
              else if (b.type === 'target') mat = b.powered ? mats.targetLit : mats.target;
              else if (b.type === 'tnt') {
                mat = w.tntPrimedAt.some((p) => p.x === x && p.y === y && p.z === z && p.ageTicks % 2 === 0)
                  ? mats.tntPrimed
                  : mats.tnt;
              } else {
                mat = mats[b.type] || getDynamicColorMat(BLOCK_META_MAP[b.type]?.hexColor || '#7d7d7d', b.customMinecraftId || b.type);
              }

              const m = new THREE.Mesh(unitBoxGeo, mat);
              m.castShadow = !useAntiLag && b.type !== 'glass' && b.type !== 'ice' && !/glass/.test(b.customMinecraftId || '');
              m.receiveShadow = !useAntiLag;
              if (BLOCK_META_MAP[b.type]?.directional) {
                orientGroupToFacing(m, b.facing);
              }
              grp.add(m);
              tagHitbox(m);
            }

            dynamicRoot.add(grp);
      }

      // Rebuild cached static InstancedMesh batches ONLY when static topology signature or shadow state changes!
      if (staticSig !== lastStaticSig || lastStaticShadowState !== useAntiLag) {
        lastStaticSig = staticSig;
        lastStaticShadowState = useAntiLag;
        while (staticRoot.children.length > 0) {
          const child = staticRoot.children[staticRoot.children.length - 1];
          staticRoot.remove(child);
          if ((child as THREE.InstancedMesh).isInstancedMesh) {
            (child as THREE.InstancedMesh).dispose();
          }
        }
        staticRaycastTargets = [];
        instancedCoordsMap = new WeakMap();

        const buckets = new Map<
          string,
          {
            mat: THREE.Material | THREE.Material[];
            castShadow: boolean;
            items: Array<{ x: number; y: number; z: number; facing: RedstoneFacing; directional: boolean }>;
          }
        >();

        for (let i = 0; i < total; i++) {
          const b = w.blocks[i];
          if (!isStaticBatchableCube(b)) continue;
          const y = Math.floor(i / wh);
          const rem = i - y * wh;
          const z = Math.floor(rem / ww);
          const x = rem - z * ww;
          if (isInteriorOccludedCell(w, x, y, z)) continue;

          let matKey: string;
          let mat: THREE.Material | THREE.Material[];
          if (b.type === 'custom_block' || b.customColor) {
            const hex = b.customColor || BLOCK_META_MAP[b.type]?.hexColor || '#88919c';
            const mcId = b.customMinecraftId || '';
            mat = getDynamicColorMat(hex, mcId);
            matKey = `dyn:${hex}:${mcId}`;
          } else if (
            b.type === 'white_concrete' ||
            b.type === 'red_concrete' ||
            b.type === 'lime_concrete' ||
            b.type === 'yellow_concrete' ||
            b.type === 'black_concrete'
          ) {
            const hex = BLOCK_META_MAP[b.type].hexColor;
            const mcId = b.customMinecraftId || b.type;
            mat = getDynamicColorMat(hex, mcId);
            matKey = `dyn:${hex}:${mcId}`;
          } else if (mats[b.type]) {
            mat = mats[b.type];
            matKey = `mat:${b.type}`;
          } else {
            const hex = BLOCK_META_MAP[b.type]?.hexColor || '#7d7d7d';
            const mcId = b.customMinecraftId || b.type;
            mat = getDynamicColorMat(hex, mcId);
            matKey = `dyn:${hex}:${mcId}`;
          }

          const castShadow =
            !useAntiLag && b.type !== 'glass' && b.type !== 'ice' && !/glass/.test(b.customMinecraftId || '');
          const directional = Boolean(BLOCK_META_MAP[b.type]?.directional);
          const bKey = `${matKey}|${castShadow ? 1 : 0}`;
          let bucket = buckets.get(bKey);
          if (!bucket) {
            bucket = { mat, castShadow, items: [] };
            buckets.set(bKey, bucket);
          }
          bucket.items.push({ x, y, z, facing: b.facing, directional });
        }

        for (const bucket of buckets.values()) {
          const count = bucket.items.length;
          if (count === 0) continue;
          const im = new THREE.InstancedMesh(unitBoxGeo, bucket.mat, count);
          im.castShadow = bucket.castShadow;
          im.receiveShadow = !useAntiLag;
          const coords: Array<{ gx: number; gy: number; gz: number }> = new Array(count);
          for (let idx = 0; idx < count; idx++) {
            const it = bucket.items[idx];
            instDummy.position.set(it.x, it.y, it.z);
            if (it.directional) {
              orientGroupToFacing(instDummy, it.facing);
            } else {
              instDummy.rotation.set(0, 0, 0);
            }
            instDummy.scale.set(1, 1, 1);
            instDummy.updateMatrix();
            im.setMatrixAt(idx, instDummy.matrix);
            coords[idx] = { gx: it.x, gy: it.y, gz: it.z };
          }
          im.instanceMatrix.needsUpdate = true;
          im.computeBoundingSphere();
          instancedCoordsMap.set(im, coords);
          staticRoot.add(im);
          staticRaycastTargets.push(im);
        }
      }
      raycastTargets = [...staticRaycastTargets, ...dynamicRaycastTargets];

      // Render Minecarts (grouped per grid cell so 30x stacked TNT Carts display cleanly with badge)
      const cartGroups = new Map<
        string,
        { x: number; y: number; z: number; yaw: number; kind: MinecartKind; count: number; primed: boolean }
      >();
      for (const c of w.carts) {
        const key = `${Math.round(c.x * 2)},${Math.round(c.y * 2)},${Math.round(c.z * 2)},${c.kind}`;
        const existing = cartGroups.get(key);
        if (existing) {
          existing.count++;
          if (c.primed) existing.primed = true;
        } else {
          const underRail = getBlockAt(w, Math.round(c.x), Math.round(c.y), Math.round(c.z));
          let yaw = 0;
          if (Math.hypot(c.vx, c.vz) > 0.02) {
            yaw = Math.abs(c.vx) >= Math.abs(c.vz) ? Math.PI / 2 : 0;
          } else if (isRailBlock(underRail.type)) {
            yaw = underRail.facing === 'e' || underRail.facing === 'w' ? Math.PI / 2 : 0;
          }
          cartGroups.set(key, { x: c.x, y: c.y, z: c.z, yaw, kind: c.kind, count: 1, primed: c.primed });
        }
      }
      for (const cg of cartGroups.values()) {
        const cartGrp = new THREE.Group();
        cartGrp.position.set(cg.x, cg.y - 0.14, cg.z);
        cartGrp.rotation.y = cg.yaw;
        const hull = new THREE.Mesh(cartHullGeo, mats.cartHull);
        hull.castShadow = true;
        cartGrp.add(hull);
        if (cg.kind !== 'minecart') {
          const pMat =
            cg.kind === 'tnt_minecart'
              ? cg.primed
                ? mats.tntPrimed
                : mats.tnt
              : cg.kind === 'chest_minecart'
                ? mats.chest
                : cg.kind === 'hopper_minecart'
                  ? mats.hopper
                  : mats.furnace;
          const payload = new THREE.Mesh(cartPayloadGeo, pMat);
          payload.position.y = 0.24;
          cartGrp.add(payload);
        }
        if (cg.count > 1) {
          const bTex = makeBadgeTexture(`${cg.count}×`);
          dynamicTextures.push(bTex);
          const sMat = new THREE.SpriteMaterial({ map: bTex, depthTest: false });
          dynamicMaterials.push(sMat);
          const sprite = new THREE.Sprite(sMat);
          sprite.position.set(0, 0.85, 0);
          sprite.scale.set(0.95, 0.4, 1);
          cartGrp.add(sprite);
        }
        dynamicRoot.add(cartGrp);
      }

      // Render Primed Falling TNT entities
      for (const pt of w.primedTnts) {
        const flash = pt.fuseTicks % 4 < 2;
        const m = new THREE.Mesh(unitBoxGeo, flash ? mats.tntPrimed : mats.tnt);
        m.position.set(pt.x, pt.y, pt.z);
        dynamicRoot.add(m);
      }

      // Render Active Projectiles & Flight Trails (grouped per spatial cluster so stacked arrows render once with N× badge)
      const projectileClusters = new Map<string, { lead: ArrowEntity; count: number }>();
      for (const a of w.arrows) {
        const pKind: MinecraftProjectileKind = a.kind ?? 'arrow';
        const ck = `${Math.round(a.x * 4)},${Math.round(a.y * 4)},${Math.round(a.z * 4)},${pKind},${a.stuck ? 1 : 0}`;
        const existing = projectileClusters.get(ck);
        if (existing) {
          existing.count++;
        } else {
          projectileClusters.set(ck, { lead: a, count: 1 });
        }
      }

      for (const cluster of projectileClusters.values()) {
        const a = cluster.lead;
        const clusterCount = cluster.count;
        const pKind: MinecraftProjectileKind = a.kind ?? 'arrow';
        const spec = PROJECTILE_SPECS[pKind];
        const prev = prevArrowPosRef.current.get(a.id);
        const startX = prev ? prev.x : a.x;
        const startY = prev ? prev.y : a.y;
        const startZ = prev ? prev.z : a.z;
        const spdNow = Math.hypot(a.vx, a.vy, a.vz);

        const attachStackBadge = (host: THREE.Object3D, yOffset: number) => {
          if (clusterCount <= 1) return;
          const bTex = makeBadgeTexture(`${clusterCount}×`);
          dynamicTextures.push(bTex);
          const sMat = new THREE.SpriteMaterial({ map: bTex, depthTest: false });
          dynamicMaterials.push(sMat);
          const sprite = new THREE.Sprite(sMat);
          sprite.position.set(0, yOffset, 0);
          sprite.scale.set(0.85, 0.36, 1);
          host.add(sprite);
        };

        if (pKind === 'arrow' || pKind === 'trident') {
          const aGrp = new THREE.Group();
          aGrp.position.set(startX, startY, startZ);
          const spinGrp = new THREE.Group();
          const shaft = new THREE.Mesh(arrowShaftGeo, pKind === 'trident' ? mats.diamond_block : mats.arrowShaft);
          const tip = new THREE.Mesh(arrowTipGeo, mats.arrowTip);
          tip.rotation.x = Math.PI / 2;
          tip.position.z = 0.44;
          spinGrp.add(shaft, tip);

          if (pKind === 'arrow') {
            const fletchMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, side: THREE.DoubleSide });
            dynamicMaterials.push(fletchMat);
            const finA = new THREE.Mesh(arrowFletchGeo, fletchMat);
            finA.position.z = -0.28;
            const finB = new THREE.Mesh(arrowFletchGeo, fletchMat);
            finB.position.z = -0.28;
            finB.rotation.z = Math.PI / 2;
            spinGrp.add(finA, finB);
          }

          let streakMesh: THREE.Mesh | undefined;
          if (!a.stuck && spdNow > 0.8) {
            const stMat = new THREE.MeshBasicMaterial({
              color: new THREE.Color(spec.colorHex),
              transparent: true,
              opacity: 0.42,
            });
            dynamicMaterials.push(stMat);
            streakMesh = new THREE.Mesh(arrowStreakGeo, stMat);
            streakMesh.rotation.x = -Math.PI / 2;
            streakMesh.position.z = -0.68;
            aGrp.add(streakMesh);
          }

          aGrp.add(spinGrp);
          const dir = new THREE.Vector3(a.vx, a.vy, a.vz);
          if (dir.lengthSq() > 1e-6) {
            aGrp.lookAt(startX + dir.x, startY + dir.y, startZ + dir.z);
          }
          attachStackBadge(aGrp, 0.52);
          dynamicRoot.add(aGrp);
          dynamicProjectiles.push({
            id: a.id,
            obj: aGrp,
            startX,
            startY,
            startZ,
            endX: a.x,
            endY: a.y,
            endZ: a.z,
            stuck: a.stuck,
            spinMesh: spinGrp,
            streakMesh,
          });
        } else {
          const pMat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(spec.colorHex),
            emissive: new THREE.Color(spec.colorHex),
            emissiveIntensity: 0.75,
            roughness: 0.25,
          });
          dynamicMaterials.push(pMat);
          const sp = new THREE.Mesh(projSphereGeo, pMat);
          sp.position.set(startX, startY, startZ);
          attachStackBadge(sp, 0.48);
          dynamicRoot.add(sp);
          dynamicProjectiles.push({
            id: a.id,
            obj: sp,
            startX,
            startY,
            startZ,
            endX: a.x,
            endY: a.y,
            endZ: a.z,
            stuck: a.stuck,
          });
        }

        if (a.trail.length >= 2) {
          const tPts = a.trail.map(([tx, ty, tz]) => new THREE.Vector3(tx, ty, tz));
          const pastTube = !useAntiLag ? buildCurveTubeGeo(tPts, 0.028, 6) : null;
          if (pastTube) {
            const tMat = new THREE.MeshBasicMaterial({
              color: new THREE.Color(spec.colorHex),
              transparent: true,
              opacity: 0.88,
            });
            dynamicGeometries.push(pastTube);
            dynamicMaterials.push(tMat);
            dynamicRoot.add(new THREE.Mesh(pastTube, tMat));
          } else {
            const tGeo = new THREE.BufferGeometry().setFromPoints(tPts);
            const tMat = new THREE.LineBasicMaterial({
              color: new THREE.Color(spec.colorHex),
              transparent: true,
              opacity: 0.85,
            });
            dynamicGeometries.push(tGeo);
            dynamicMaterials.push(tMat);
            dynamicRoot.add(new THREE.Line(tGeo, tMat));
          }
        }

        // Predicted future trajectory arc + tick beads + landing marker for active flying projectiles
        if (!a.stuck && !useAntiLag && projectileClusters.size <= 8) {
          const futurePred = predictMinecraftTrajectory({
            origin: { x: a.x, y: a.y, z: a.z },
            velocity: { x: a.vx, y: a.vy, z: a.vz },
            kind: pKind,
            powerLevel: a.powerLevel,
            crit: a.crit,
            maxTicks: 90,
            isSolidAt: (gx, gy, gz) => {
              if (!inBounds(w, gx, gy, gz)) return false;
              const b = getBlockAt(w, gx, gy, gz);
              return b.type !== 'air' && !isFluidBlock(b.type) && !isRailBlock(b.type);
            },
            isWaterAt: (gx, gy, gz) => getBlockAt(w, gx, gy, gz).type === 'water',
          });
          if (futurePred.points.length >= 2) {
            const fPts = futurePred.points.map((p) => new THREE.Vector3(p.x, p.y, p.z));
            const futureTube = buildCurveTubeGeo(fPts, 0.024, 5);
            if (futureTube) {
              const fMat = new THREE.MeshBasicMaterial({
                color: new THREE.Color(spec.colorHex),
                transparent: true,
                opacity: 0.48,
              });
              dynamicGeometries.push(futureTube);
              dynamicMaterials.push(fMat);
              dynamicRoot.add(new THREE.Mesh(futureTube, fMat));
            }
            const fBeadMat = new THREE.MeshBasicMaterial({
              color: 0xffffff,
              transparent: true,
              opacity: 0.85,
            });
            dynamicMaterials.push(fBeadMat);
            for (let idx = 2; idx < fPts.length; idx += 3) {
              const bead = new THREE.Mesh(trajBeadGeo, fBeadMat);
              bead.position.copy(fPts[idx]);
              dynamicRoot.add(bead);
            }
          }
          if (futurePred.impactPos) {
            const iRingMat = new THREE.MeshBasicMaterial({
              color: new THREE.Color(spec.colorHex),
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.85,
            });
            const iDotMat = new THREE.MeshBasicMaterial({
              color: 0xffffff,
              transparent: true,
              opacity: 0.9,
            });
            dynamicMaterials.push(iRingMat, iDotMat);
            const iRing = new THREE.Mesh(impactRingGeo, iRingMat);
            iRing.rotation.x = -Math.PI / 2;
            iRing.position.set(futurePred.impactPos.x, futurePred.impactPos.y + 0.04, futurePred.impactPos.z);
            const iDot = new THREE.Mesh(impactDotGeo, iDotMat);
            iDot.position.set(futurePred.impactPos.x, futurePred.impactPos.y + 0.06, futurePred.impactPos.z);
            dynamicRoot.add(iRing, iDot);
          }
        }
      }

      // Render Explosion Shockwave Spheres using pooled unit sphere geometry
      for (const exp of w.explosions) {
        const progress = Math.min(1, (exp.ageTicks + 1) / 12);
        const r = Math.max(0.5, exp.radius * 0.45 * (0.25 + progress * 0.75));
        const eMat = new THREE.MeshBasicMaterial({
          color: exp.sourceType.startsWith('wind_charge') ? 0x7dd3fc : exp.inWater ? 0x60a5fa : 0xf97316,
          transparent: true,
          opacity: Math.max(0.05, 0.52 * (1 - progress)),
          wireframe: true,
        });
        dynamicMaterials.push(eMat);
        const sphere = new THREE.Mesh(explosionUnitSphereGeo, eMat);
        sphere.scale.setScalar(r);
        sphere.position.set(exp.x, exp.y, exp.z);
        dynamicRoot.add(sphere);
      }

      if (onReadoutRef.current) {
        const lastArrow = w.arrows[w.arrows.length - 1];
        const lastSpeed = lastArrow ? Math.hypot(lastArrow.vx, lastArrow.vy, lastArrow.vz) : 0;
        const arrowInfo = lastArrow
          ? ` · Vật bắn: V=${lastSpeed.toFixed(2)} b/t (${Math.round(lastSpeed * 20)} b/s · ${lastArrow.lastDamageHp} HP)`
          : '';
        onReadoutRef.current(
          `Redstone 3D · Tick ${w.tickCount} · Dây: ${poweredDust} · Đèn: ${litLamps} · Piston: ${extendedPistons} · Xe mỏ: ${w.carts.length}${arrowInfo}`
        );
      }
    };

    rebuildSceneTriggerRef.current = rebuildMeshes;
    rebuildMeshes();
    rebuildTrajectoryOverlay();

    // Pointer raycasting: Left-click interact/shoot/spawn/place, Right-click floating inspector
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;
    let lastHoverAt = 0;

    const resolveHitCell = (hit: THREE.Intersection | null): { gx: number; gy: number; gz: number } | null => {
      if (!hit) return null;
      const instCoords = instancedCoordsMap.get(hit.object);
      if (instCoords && hit.instanceId !== undefined) {
        return instCoords[hit.instanceId] ?? null;
      }
      if (hit.object.userData.gx !== undefined) {
        return hit.object.userData as { gx: number; gy: number; gz: number };
      }
      return null;
    };

    const getHitFromEvent = (ev: PointerEvent | MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(raycastTargets, false);
      return hits[0] ?? null;
    };

    const onPointerDown = (ev: PointerEvent) => {
      downX = ev.clientX;
      downY = ev.clientY;
    };

    const onPointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverAt < 45) return;
      lastHoverAt = now;
      const hit = getHitFromEvent(ev);
      const cell = resolveHitCell(hit);
      if (!hit || !cell) {
        hoverWire.visible = false;
        hoveredWorldPt = null;
        if (activeSpawnToolRef.current?.kind === 'projectile') rebuildTrajectoryOverlay();
        return;
      }
      hoveredWorldPt = hit.point.clone();
      const { gx, gy, gz } = cell;
      hoverWire.visible = true;
      hoverWire.position.set(gx, gy, gz);
      const blk = getBlockAt(worldRef.current, gx, gy, gz);
      const dispName = getDisplayBlockName(blk.type, blk.customMinecraftId);
      const pInfo =
        blk.type === 'redstone_dust'
          ? `Tín hiệu ${blk.power}/15`
          : blk.type === 'repeater'
            ? `Trễ ${blk.delay} tick${blk.locked ? ' (Khóa)' : ''}`
            : blk.type === 'comparator'
              ? `${blk.mode === 'subtract' ? 'Trừ' : 'So sánh'} · Out ${blk.power}`
              : isFluidBlock(blk.type)
                ? `Mực ${blk.fluidLevel}`
                : isRailBlock(blk.type)
                  ? `Xe mỏ: ${worldRef.current.carts.filter((c) => Math.round(c.x) === gx && Math.round(c.y) === gy && Math.round(c.z) === gz).length}`
                  : `Mạnh ${blk.strongPower} / Yếu ${blk.weakPower}`;
      setHoverInfo(`${dispName} (${gx},${gy},${gz}) · ${pInfo}`);
      if (activeSpawnToolRef.current?.kind === 'projectile') rebuildTrajectoryOverlay();
    };

    const onPointerUp = (ev: PointerEvent) => {
      const moved = Math.hypot(ev.clientX - downX, ev.clientY - downY);
      if (moved > 5) return;

      // Left-click projectile firing works even when aiming into open sky
      if (ev.button === 0 && activeSpawnToolRef.current?.kind === 'projectile') {
        setRightClickInspector(null);
        fireProjectileTriggerRef.current();
        return;
      }

      const hit = getHitFromEvent(ev);
      const cell = resolveHitCell(hit);
      if (!hit || !cell) {
        if (ev.button === 2 || ev.button === 0) setRightClickInspector(null);
        return;
      }

      const { gx, gy, gz } = cell;
      const blk = getBlockAt(worldRef.current, gx, gy, gz);

      // RIGHT-CLICK -> Open minimalist floating Block Inspector Popover ONLY
      if (ev.button === 2) {
        const rect = container.getBoundingClientRect();
        const sx = Math.max(8, Math.min(rect.width - 235, ev.clientX - rect.left));
        const sy = Math.max(8, Math.min(rect.height - 220, ev.clientY - rect.top));
        setRightClickInspector({ screenX: sx, screenY: sy, gx, gy, gz });
        return;
      }

      if (ev.button !== 0) return;
      setRightClickInspector(null);

      // Show clicked block in held readout if not actively placing or interact
      const clickedName = getDisplayBlockName(blk.type, blk.customMinecraftId);
      setHoverInfo(`Đã chọn/chạm: ${clickedName} (${gx},${gy},${gz})`);

      // 1. Pending Move operation
      if (pendingMoveRef.current) {
        const src = pendingMoveRef.current;
        if (hit.face) {
          const [dx, dy, dz] = getCardinalFaceDelta(hit);
          const nx = gx + dx;
          const ny = gy + dy;
          const nz = gz + dz;
          if (inBounds(worldRef.current, nx, ny, nz) && getBlockAt(worldRef.current, nx, ny, nz).type === 'air') {
            worldRef.current = moveRedstoneBlock(worldRef.current, src.x, src.y, src.z, nx, ny, nz);
            setPendingMove(null);
            rebuildMeshes();
            return;
          }
        }
        setPendingMove(null);
        return;
      }

      // 2. Active Spawn Tool (Minecarts / Creeper)
      const spawnTool = activeSpawnToolRef.current;
      if (spawnTool) {
        if (spawnTool.kind === 'cart') {
          if (isRailBlock(blk.type)) {
            worldRef.current = spawnMinecartOnRail(worldRef.current, gx, gy, gz, spawnTool.cartKind, 1);
            rebuildMeshes();
            return;
          }
          if (hit.face) {
            const [dx, dy, dz] = getCardinalFaceDelta(hit);
            const nx = gx + dx;
            const ny = gy + dy;
            const nz = gz + dz;
            if (inBounds(worldRef.current, nx, ny, nz)) {
              worldRef.current = spawnMinecartOnRail(worldRef.current, nx, ny, nz, spawnTool.cartKind, 1);
              rebuildMeshes();
              return;
            }
          }
        } else if (spawnTool.kind === 'creeper') {
          const res = triggerExplosion(
            worldRef.current,
            { x: gx, y: gy + 0.5, z: gz },
            spawnTool.charged ? 'charged_creeper' : 'creeper'
          );
          worldRef.current = res.world;
          rebuildMeshes();
          return;
        }
      }

      // 3. Break tool
      if (toolModeRef.current === 'break') {
        if (gy >= 1) {
          worldRef.current = breakRedstoneBlock(worldRef.current, gx, gy, gz);
          rebuildMeshes();
        }
        return;
      }

      // 4. Smart Left-Click Interact
      if (toolModeRef.current === 'smart' && INTERACTABLE_TYPES.has(blk.type)) {
        worldRef.current = interactRedstoneBlock(worldRef.current, gx, gy, gz);
        if (blk.type === 'dispenser') forceNextTickRef.current = true;
        rebuildMeshes();
        if (blk.type === 'dispenser' || blk.type === 'button' || blk.type === 'lever' || blk.type === 'tnt') {
          onRequestRunRef.current?.();
        }
        return;
      }

      // 5. Place held block: clicking directly on water/lava with a non-fluid block replaces/drains that fluid cell directly
      const sel = heldSelectionRef.current;
      if (isFluidBlock(blk.type) && !isFluidBlock(sel.type)) {
        if (inBounds(worldRef.current, gx, gy, gz)) {
          const facing = resolvePlacementFacing(
            worldRef.current,
            gx,
            gy,
            gz,
            0,
            1,
            0,
            sel.type,
            placeFacingRef.current
          );
          worldRef.current = placeRedstoneBlock(
            worldRef.current,
            gx,
            gy,
            gz,
            sel.type,
            facing,
            {
              customMinecraftId: sel.customMinecraftId,
              customColor: sel.customColor,
            }
          );
          rebuildMeshes();
        }
        return;
      }

      // Otherwise place held block onto hit face normal (supports top resting & side wall attachment)
      if (hit.face) {
        const [dx, dy, dz] = getCardinalFaceDelta(hit);
        const nx = gx + dx;
        const ny = gy + dy;
        const nz = gz + dz;
        if (inBounds(worldRef.current, nx, ny, nz)) {
          const dst = getBlockAt(worldRef.current, nx, ny, nz);
          if (dst.type === 'air' || isFluidBlock(dst.type)) {
            const facing = resolvePlacementFacing(
              worldRef.current,
              nx,
              ny,
              nz,
              dx,
              dy,
              dz,
              sel.type,
              placeFacingRef.current
            );
            worldRef.current = placeRedstoneBlock(
              worldRef.current,
              nx,
              ny,
              nz,
              sel.type,
              facing,
              {
                customMinecraftId: sel.customMinecraftId,
                customColor: sel.customColor,
              }
            );
            rebuildMeshes();
          }
        }
      }
    };

    const onContextMenu = (ev: MouseEvent) => ev.preventDefault();

    let lastTrajCamAt = 0;
    const onControlsChange = () => {
      if (activeSpawnToolRef.current?.kind !== 'projectile') return;
      const now = performance.now();
      if (now - lastTrajCamAt < 35) return;
      lastTrajCamAt = now;
      rebuildTrajectoryOverlay();
    };

    controls.addEventListener('change', onControlsChange);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);

    const onResize = () => {
      const rw = Math.max(300, container.clientWidth);
      const rh = Math.max(240, container.clientHeight);
      camera.aspect = rw / rh;
      camera.updateProjectionMatrix();
      renderer.setSize(rw, rh);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let tickAcc = 0;
    const camFwd = new THREE.Vector3();
    const camRight = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    let adaptiveCooldownUntil = 0;
    let lastTickUiAt = 0;

    const animate = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // WASD + Space/Shift camera flight
      const keys = pressedKeysRef.current;
      if (keys.size > 0) {
        const moveSpeed = 9.5 * dt;
        camera.getWorldDirection(camFwd);
        camFwd.y = 0;
        if (camFwd.lengthSq() > 1e-5) camFwd.normalize();
        else camFwd.set(0, 0, -1);
        camRight.crossVectors(camFwd, worldUp).normalize();

        const delta = new THREE.Vector3();
        if (keys.has('w')) delta.addScaledVector(camFwd, moveSpeed);
        if (keys.has('s')) delta.addScaledVector(camFwd, -moveSpeed);
        if (keys.has('d')) delta.addScaledVector(camRight, moveSpeed);
        if (keys.has('a')) delta.addScaledVector(camRight, -moveSpeed);
        if (keys.has(' ')) delta.y += moveSpeed;
        if (keys.has('shift')) delta.y -= moveSpeed;

        if (camera.position.y + delta.y < 1.0) {
          delta.y = Math.max(0, 1.0 - camera.position.y);
        }
        camera.position.add(delta);
        controls.target.add(delta);
        if (activeSpawnToolRef.current?.kind === 'projectile' && now - lastTrajCamAt >= 35) {
          lastTrajCamAt = now;
          rebuildTrajectoryOverlay();
        }
      }

      const tickInterval = 1 / Math.max(1, tickRateRef.current);
      if (!pausedRef.current) {
        if (forceNextTickRef.current) {
          tickAcc = Math.max(tickAcc, tickInterval);
          adaptiveCooldownUntil = 0;
          forceNextTickRef.current = false;
        }
        tickAcc += dt;
        if (antiLagActiveRef.current) {
          // Cap accumulator & steps/frame when anti-lag is active to prevent spiral-of-death freezes
          tickAcc = Math.min(tickAcc, tickInterval * 1.5);
        }
        let stepped = false;
        let guard = 0;
        const maxStepsPerFrame = antiLagActiveRef.current ? 1 : 3;
        while (tickAcc >= tickInterval && guard < maxStepsPerFrame && now >= adaptiveCooldownUntil) {
          tickAcc -= tickInterval;
          prevArrowPosRef.current.clear();
          for (const a of worldRef.current.arrows) {
            prevArrowPosRef.current.set(a.id, { x: a.x, y: a.y, z: a.z });
          }
          const tStep0 = performance.now();
          worldRef.current = stepRedstoneTick(worldRef.current);
          const stepMs = performance.now() - tStep0;
          if (antiLagActiveRef.current && stepMs > 12) {
            adaptiveCooldownUntil = performance.now() + Math.min(220, stepMs * 2.5);
          }
          stepped = true;
          guard++;
        }
        if (stepped) {
          if (!antiLagActiveRef.current || now - lastTickUiAt >= 100) {
            lastTickUiAt = now;
            setTickCountUi(worldRef.current.tickCount);
          }
          rebuildMeshes();
        }
      }

      const projAlpha = pausedRef.current ? 1 : THREE.MathUtils.clamp(tickAcc / tickInterval, 0, 1);
      for (const proj of dynamicProjectiles) {
        proj.obj.position.set(
          THREE.MathUtils.lerp(proj.startX, proj.endX, projAlpha),
          THREE.MathUtils.lerp(proj.startY, proj.endY, projAlpha),
          THREE.MathUtils.lerp(proj.startZ, proj.endZ, projAlpha)
        );
        if (!proj.stuck && proj.spinMesh) {
          proj.spinMesh.rotation.z += dt * 18;
        }
        if (proj.streakMesh && proj.streakMesh.material instanceof THREE.MeshBasicMaterial) {
          proj.streakMesh.material.opacity = proj.stuck ? 0 : 0.28 + 0.22 * Math.sin(now * 0.03);
        }
      }

      for (const p of dynamicPistons) {
        const cur = pistonAnimRef.current.get(p.key) ?? p.targetExt;
        const nextV = THREE.MathUtils.damp(cur, p.targetExt, 20, dt);
        pistonAnimRef.current.set(p.key, nextV);
        p.headGrp.position.z = -nextV;
      }
      for (const lv of dynamicLevers) {
        const tgt = lv.targetOn ? 0.65 : -0.65;
        const cur = leverAnimRef.current.get(lv.key) ?? tgt;
        const nextV = THREE.MathUtils.damp(cur, tgt, 22, dt);
        leverAnimRef.current.set(lv.key, nextV);
        lv.handlePivot.rotation.x = nextV;
      }
      for (const gem of rotatingCrystals) {
        gem.rotation.y += dt * 1.8;
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(animate);
      else frameId = requestAnimationFrame(animate);
    };

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(animate);
    } else {
      frameId = requestAnimationFrame(animate);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      controls.removeEventListener('change', onControlsChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      for (const pm of persistentMaterials) pm.dispose();
      for (const dm of dynamicMaterials) dm.dispose();
      for (const dg of dynamicGeometries) dg.dispose();
      for (const dt of dynamicTextures) dt.dispose();
      for (const tm of trajMaterials) tm.dispose();
      for (const tg of trajGeometries) tg.dispose();
      while (staticRoot.children.length > 0) {
        const ch = staticRoot.children[staticRoot.children.length - 1];
        staticRoot.remove(ch);
        if ((ch as THREE.InstancedMesh).isInstancedMesh) {
          (ch as THREE.InstancedMesh).dispose();
        }
      }
      dustPowerMats.forEach((m) => m.dispose());
      invisibleHitMat.dispose();
      fluidGeos.forEach((g) => g.dispose());
      explosionUnitSphereGeo.dispose();
      Object.values(mats).forEach((m) => {
        if (Array.isArray(m)) m.forEach((mm) => mm.dispose());
        else m.dispose();
      });
      unitBoxGeo.dispose();
      pistonBodyGeo.dispose();
      pistonHeadGeo.dispose();
      pistonShaftGeo.dispose();
      slabGeo.dispose();
      railGeo.dispose();
      plateGeo.dispose();
      halfBoxGeo.dispose();
      stairBottomGeo.dispose();
      stairStepGeo.dispose();
      doorGeo.dispose();
      trapdoorGeo.dispose();
      gateGeo.dispose();
      hopperTopGeo.dispose();
      hopperMidGeo.dispose();
      chestGeo.dispose();
      rodGeo.dispose();
      torchStickGeo.dispose();
      torchHeadGeo.dispose();
      leverBaseGeo.dispose();
      leverHandleGeo.dispose();
      buttonGeo.dispose();
      dustCenterGeo.dispose();
      dustArmNSGeo.dispose();
      dustArmEWGeo.dispose();
      lockBarGeo.dispose();
      cartHullGeo.dispose();
      cartPayloadGeo.dispose();
      arrowShaftGeo.dispose();
      arrowTipGeo.dispose();
      arrowFletchGeo.dispose();
      arrowStreakGeo.dispose();
      projSphereGeo.dispose();
      crystalOctaGeo.dispose();
      impactRingGeo.dispose();
      trajBeadGeo.dispose();
      impactDotGeo.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      hoverWire.geometry.dispose();
      (hoverWire.material as THREE.Material).dispose();
      envTarget.dispose();
      texSet.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [isLight]);

  const hotbarItems = useMemo(() => REDSTONE_PALETTE_ITEMS.slice(0, 14), []);

  const inspectedBlock: RedstoneBlock | null = useMemo(() => {
    if (!rightClickInspector) return null;
    return getBlockAt(worldRef.current, rightClickInspector.gx, rightClickInspector.gy, rightClickInspector.gz);
  }, [rightClickInspector, tickCountUi]);

  const inspectedCartCount = useMemo(() => {
    if (!rightClickInspector) return 0;
    return worldRef.current.carts.filter(
      (c) =>
        Math.round(c.x) === rightClickInspector.gx &&
        Math.round(c.y) === rightClickInspector.gy &&
        Math.round(c.z) === rightClickInspector.gz
    ).length;
  }, [rightClickInspector, tickCountUi]);

  const filteredCatalogBlocks = useMemo(() => {
    const q = blockSearch.trim().toLowerCase();
    const nativeList = FULL_MINECRAFT_CATALOG.filter((m) => {
      if (blockCategoryFilter !== 'all' && blockCategoryFilter !== 'cart' && blockCategoryFilter !== 'projectile') {
        if (m.category !== blockCategoryFilter) return false;
      }
      if (blockCategoryFilter === 'cart' || blockCategoryFilter === 'projectile') return false;
      if (!q) return true;
      return m.label.toLowerCase().includes(q) || m.minecraftId.toLowerCase().includes(q) || m.type.includes(q);
    });
    const extraList =
      blockCategoryFilter === 'all' || blockCategoryFilter === 'building'
        ? EXTRA_GAME_BLOCKS.filter(
            (e) => !q || e.label.toLowerCase().includes(q) || e.minecraftId.toLowerCase().includes(q)
          )
        : [];
    return { nativeList, extraList };
  }, [blockSearch, blockCategoryFilter]);

  const cycleDimension = useCallback(() => {
    const order: RedstoneDimension[] = ['overworld', 'nether', 'end'];
    const cur = worldRef.current.dimension;
    const nextDim = order[(order.indexOf(cur) + 1) % order.length];
    worldRef.current.dimension = nextDim;
    setDimensionUi(nextDim);
  }, []);

  const heldIconUrl = activeSpawnTool
    ? itemIconUrls[
        activeSpawnTool.kind === 'cart'
          ? activeSpawnTool.texId
          : activeSpawnTool.kind === 'projectile'
            ? activeSpawnTool.texId
            : 'tnt_side'
      ]
    : iconUrls[heldSelection.type];

  const heldLabel = activeSpawnTool ? activeSpawnTool.label : heldSelection.label;

  return (
    <div
      className={`relative w-full h-full select-none overflow-hidden ${isDraggingSchem ? 'ring-2 ring-emerald-400' : ''}`}
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
          setIsDraggingSchem(true);
        }
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDraggingSchem(false);
      }}
      onDrop={(e) => {
        const files = e.dataTransfer?.files;
        if (files && files.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          setIsDraggingSchem(false);
          void importSchematicFromFile(files[0]);
        }
      }}
    >
      <div ref={mountRef} className="w-full h-full" />

      {/* Minimalist Top Bar: Held Block + Hover Status + Tick + Dimension + Schematic */}
      <div
        className={`pointer-events-none absolute top-2 left-2.5 right-2.5 flex items-center justify-between gap-2 text-[11px] font-mono ${
          isLight ? 'text-slate-900' : 'text-slate-100'
        }`}
      >
        <div
          className="pointer-events-auto flex items-center gap-2 px-2 py-1 rounded border border-white/15 truncate max-w-[66%]"
          style={{ backgroundColor: isLight ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.88)' }}
        >
          {heldIconUrl && (
            <img
              src={heldIconUrl}
              alt={heldLabel}
              className="w-4 h-4 shrink-0 border border-black/40"
              style={{ imageRendering: 'pixelated' }}
            />
          )}
          <span className="font-semibold shrink-0">{heldLabel}</span>
          <span className="opacity-45">·</span>
          <span className="truncate opacity-85">{pendingMove ? `Chọn ô mới cho ${pendingMove.label}` : hoverInfo}</span>
        </div>

        <div
          className="pointer-events-auto flex items-center gap-1.5 px-2 py-1 rounded border border-white/15 tabular-nums shrink-0"
          style={{ backgroundColor: isLight ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.88)' }}
        >
          <span>T:{tickCountUi}</span>
          <button
            type="button"
            onClick={() => {
              const nextMode: AntiLagMode =
                antiLagMode === 'auto' ? 'on' : antiLagMode === 'on' ? 'off' : 'auto';
              setAntiLagMode(nextMode);
              antiLagModeRef.current = nextMode;
              rebuildSceneTriggerRef.current();
            }}
            className={`px-1.5 py-0.5 rounded border text-[10px] ${
              antiLagActiveUi
                ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                : 'border-white/15 hover:bg-white/10 opacity-85'
            }`}
            title="Chế độ Chống Lag cho schematic lớn (Auto / Bật / Tắt)"
          >
            {antiLagMode === 'auto'
              ? antiLagActiveUi
                ? 'Chống lag'
                : 'Auto'
              : antiLagMode === 'on'
                ? 'Chống lag: Bật'
                : 'Chống lag: Tắt'}
          </button>
          <button
            type="button"
            onClick={cycleDimension}
            className="px-1.5 py-0.5 rounded border border-white/15 hover:bg-white/10 text-[10px]"
            title="Chuyển chiều không gian (Giường nổ ở Nether/End, Respawn Anchor nổ ở Overworld/End)"
          >
            {DIMENSION_LABELS[dimensionUi]}
          </button>
          <button
            type="button"
            onClick={(e) => handleExportSchematic(e.altKey)}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-white/15 hover:bg-white/10 text-[10px]"
            title="Tải xuống .schem (Alt+Click để tải JSON)"
          >
            <Download size={11} />
            <span>.schem</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-white/15 hover:bg-white/10 text-[10px]"
            title="Nhập file .schem / .schematic / .litematic / .nbt / .json"
          >
            <Upload size={11} />
            <span>Mở</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".schem,.schematic,.litematic,.nbt,.mcstructure,.json"
            className="hidden"
            onChange={handleImportSchematicFile}
          />
        </div>
      </div>

      {/* Right-Click Floating Block Inspector Popover (hidden unless right-clicked) */}
      {rightClickInspector && inspectedBlock && inspectedBlock.type !== 'air' && (
        <div
          className="absolute z-30 w-56 rounded-lg border border-white/20 p-2.5 text-[11px] text-slate-100 shadow-xl"
          style={{
            left: rightClickInspector.screenX,
            top: rightClickInspector.screenY,
            backgroundColor: 'rgba(15, 23, 42, 0.96)',
          }}
          onContextMenu={(e) => e.preventDefault()}
        >
          <div className="flex items-start justify-between gap-2 pb-1.5 border-b border-white/10">
            <div className="min-w-0">
              <div className="font-semibold text-xs truncate">
                {getDisplayBlockName(inspectedBlock.type, inspectedBlock.customMinecraftId)}
              </div>
              <div className="text-[10px] text-slate-400 font-mono truncate">
                {inspectedBlock.customMinecraftId || BLOCK_META_MAP[inspectedBlock.type]?.minecraftId}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setRightClickInspector(null)}
              className="p-0.5 rounded hover:bg-white/10 text-slate-400"
            >
              <X size={13} />
            </button>
          </div>

          <div className="py-1.5 space-y-0.5 text-[10px] text-slate-300 font-mono">
            <div>
              Vị trí: ({rightClickInspector.gx}, {rightClickInspector.gy}, {rightClickInspector.gz}) · Hướng:{' '}
              {FACING_LABELS[inspectedBlock.facing]}
            </div>
            <div>
              Tín hiệu: Mạnh {inspectedBlock.strongPower} / Yếu {inspectedBlock.weakPower} / Dây {inspectedBlock.power}
            </div>
            {isRailBlock(inspectedBlock.type) && <div>Xe mỏ trên ray: {inspectedCartCount}</div>}
          </div>

          <div className="grid grid-cols-2 gap-1 pt-1">
            <button
              type="button"
              onClick={() => {
                worldRef.current = rotateRedstoneBlock(
                  worldRef.current,
                  rightClickInspector.gx,
                  rightClickInspector.gy,
                  rightClickInspector.gz
                );
                rebuildSceneTriggerRef.current();
                setTickCountUi((t) => t);
              }}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded border border-white/15 bg-white/5 hover:bg-white/15"
            >
              <RotateCw size={11} />
              <span>Xoay hướng</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingMove({
                  x: rightClickInspector.gx,
                  y: rightClickInspector.gy,
                  z: rightClickInspector.gz,
                  label: getDisplayBlockName(inspectedBlock.type, inspectedBlock.customMinecraftId),
                });
                setRightClickInspector(null);
              }}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded border border-white/15 bg-white/5 hover:bg-white/15"
            >
              <Move size={11} />
              <span>Di chuyển</span>
            </button>
            <button
              type="button"
              onClick={() => {
                selectBlockType({
                  type: inspectedBlock.type,
                  label: getDisplayBlockName(inspectedBlock.type, inspectedBlock.customMinecraftId),
                  minecraftId:
                    inspectedBlock.customMinecraftId || BLOCK_META_MAP[inspectedBlock.type]?.minecraftId || 'minecraft:stone',
                  customMinecraftId: inspectedBlock.customMinecraftId,
                  customColor: inspectedBlock.customColor,
                });
                setRightClickInspector(null);
              }}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200"
            >
              <span>Chọn khối</span>
            </button>
            <button
              type="button"
              disabled={rightClickInspector.gy === 0}
              onClick={() => {
                worldRef.current = breakRedstoneBlock(
                  worldRef.current,
                  rightClickInspector.gx,
                  rightClickInspector.gy,
                  rightClickInspector.gz
                );
                setRightClickInspector(null);
                rebuildSceneTriggerRef.current();
              }}
              className="inline-flex items-center justify-center gap-1 px-2 py-1 rounded border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 disabled:opacity-40"
            >
              <Trash2 size={11} />
              <span>Xóa</span>
            </button>
          </div>

          {inspectedBlock.type === 'dispenser' && (
            <div className="pt-1.5 mt-1.5 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  worldRef.current = interactRedstoneBlock(
                    worldRef.current,
                    rightClickInspector.gx,
                    rightClickInspector.gy,
                    rightClickInspector.gz
                  );
                  forceNextTickRef.current = true;
                  rebuildSceneTriggerRef.current();
                  onRequestRunRef.current?.();
                  setRightClickInspector(null);
                }}
                className="w-full px-2 py-1 rounded border border-sky-400/40 bg-sky-500/20 hover:bg-sky-500/30 text-[10px] text-sky-200 font-medium"
              >
                Bắn Arrow từ Dispenser
              </button>
            </div>
          )}

          {isRailBlock(inspectedBlock.type) && (
            <div className="grid grid-cols-2 gap-1 pt-1.5 mt-1.5 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  worldRef.current = spawnMinecartOnRail(
                    worldRef.current,
                    rightClickInspector.gx,
                    rightClickInspector.gy,
                    rightClickInspector.gz,
                    'tnt_minecart',
                    1
                  );
                  rebuildSceneTriggerRef.current();
                  setRightClickInspector(null);
                }}
                className="px-1.5 py-1 rounded border border-white/15 bg-white/5 hover:bg-white/15 text-[10px]"
              >
                +1 TNT Cart
              </button>
              <button
                type="button"
                onClick={() => {
                  worldRef.current = spawnMinecartOnRail(
                    worldRef.current,
                    rightClickInspector.gx,
                    rightClickInspector.gy,
                    rightClickInspector.gz,
                    'tnt_minecart',
                    30
                  );
                  rebuildSceneTriggerRef.current();
                  setRightClickInspector(null);
                }}
                className="px-1.5 py-1 rounded border border-rose-400/40 bg-rose-500/15 hover:bg-rose-500/25 text-[10px] text-rose-200"
              >
                +30 TNT Cart
              </button>
            </div>
          )}
        </div>
      )}

      {/* Minimalist Bottom Hotbar + Conditional Projectile Trajectory Controls */}
      <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 flex flex-col items-center max-w-[97%] z-10">
        {activeSpawnTool?.kind === 'projectile' && !dockCollapsed && (
          <div
            className="pointer-events-auto mb-1 px-2.5 py-1.5 rounded-lg border border-sky-400/35 text-[10px] text-slate-100 flex flex-wrap items-center gap-2 shadow"
            style={{ backgroundColor: 'rgba(15,23,42,0.94)' }}
          >
            <select
              value={projectileKind}
              onChange={(e) => {
                const k = e.target.value as MinecraftProjectileKind;
                setProjectileKind(k);
                setLaunchSpeed(PROJECTILE_SPECS[k].defaultSpeedPerTick);
                setActiveSpawnTool({
                  kind: 'projectile',
                  label: PROJECTILE_SPECS[k].label,
                  texId: PROJECTILE_TEX_MAP[k],
                });
              }}
              className="px-1.5 py-0.5 rounded bg-black/40 border border-white/15 text-slate-100"
            >
              {(Object.keys(PROJECTILE_SPECS) as MinecraftProjectileKind[]).map((k) => (
                <option key={k} value={k}>
                  {PROJECTILE_SPECS[k].label}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-1">
              <span>V₀ {launchSpeed.toFixed(1)} b/t ({Math.round(launchSpeed * 20)} b/s)</span>
              <input
                type="range"
                min={0.4}
                max={4.0}
                step={0.1}
                value={launchSpeed}
                onChange={(e) => setLaunchSpeed(Number(e.target.value))}
                className="w-16 accent-sky-400"
              />
            </label>

            <label className="inline-flex items-center gap-1">
              <span>Góc {launchPitchDeg}°</span>
              <input
                type="range"
                min={-30}
                max={75}
                step={2}
                value={launchPitchDeg}
                onChange={(e) => setLaunchPitchDeg(Number(e.target.value))}
                className="w-16 accent-sky-400"
              />
            </label>

            {projectileKind === 'arrow' && (
              <>
                <select
                  value={arrowPowerEnchant}
                  onChange={(e) => setArrowPowerEnchant(Number(e.target.value))}
                  className="px-1 py-0.5 rounded bg-black/40 border border-white/15"
                >
                  {[0, 1, 2, 3, 4, 5].map((lv) => (
                    <option key={lv} value={lv}>
                      {lv === 0 ? 'Không Power' : `Power ${lv}`}
                    </option>
                  ))}
                </select>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={arrowCrit}
                    onChange={(e) => setArrowCrit(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span>Crit</span>
                </label>
              </>
            )}

            {trajectorySummary && (
              <span className="font-mono text-sky-300">
                Tầm: {trajectorySummary.horizontalRange.toFixed(1)}b · Đỉnh: {trajectorySummary.maxHeight.toFixed(1)}b ·{' '}
                {trajectorySummary.flightTicks}t ({trajectorySummary.flightSeconds.toFixed(2)}s) ·{' '}
                {trajectorySummary.impactDamageHp} HP
              </span>
            )}

            <select
              value={projectileCount}
              onChange={(e) => setProjectileCount(Number(e.target.value))}
              title="Số lượng bắn mỗi phát (Stack)"
              className="px-1 py-0.5 rounded bg-black/40 border border-white/15 text-slate-100"
            >
              {[1, 8, 16, 32, 64].map((cnt) => (
                <option key={cnt} value={cnt}>
                  ×{cnt}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => fireProjectileTriggerRef.current()}
              className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 text-white font-medium"
            >
              Bắn (Click trái)
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto inline-flex items-center gap-1 px-2.5 py-0.5 mb-0.5 rounded-t border border-b-0 border-white/15 text-[10px] font-medium text-zinc-200"
          style={{ backgroundColor: 'rgba(15,23,42,0.90)' }}
        >
          {dockCollapsed ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          <span>{dockCollapsed ? 'Mở thanh công cụ' : 'Thu gọn'}</span>
        </button>

        {!dockCollapsed && (
          <div
            className="pointer-events-auto flex flex-col gap-1 px-2 py-1.5 rounded-lg border border-white/15 shadow-lg max-w-full"
            style={{ backgroundColor: 'rgba(15,23,42,0.93)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-zinc-200">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setToolMode('smart');
                    setActiveSpawnTool(null);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                    toolMode === 'smart' && !activeSpawnTool
                      ? 'bg-emerald-600/80 border-emerald-400 text-white font-medium'
                      : 'bg-black/30 border-white/10 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  <Hand size={11} />
                  <span>Tương tác + Đặt</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setToolMode('place');
                    setActiveSpawnTool(null);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                    toolMode === 'place' && !activeSpawnTool
                      ? 'bg-amber-600/80 border-amber-400 text-white font-medium'
                      : 'bg-black/30 border-white/10 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  <Hammer size={11} />
                  <span>Đặt</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setToolMode('break');
                    setActiveSpawnTool(null);
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                    toolMode === 'break'
                      ? 'bg-rose-600/80 border-rose-400 text-white font-medium'
                      : 'bg-black/30 border-white/10 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  <Pickaxe size={11} />
                  <span>Xóa</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveSpawnTool({
                      kind: 'projectile',
                      label: PROJECTILE_SPECS[projectileKind].label,
                      texId: PROJECTILE_TEX_MAP[projectileKind],
                    });
                  }}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border ${
                    activeSpawnTool?.kind === 'projectile'
                      ? 'bg-sky-600/85 border-sky-400 text-white font-medium'
                      : 'bg-black/30 border-white/10 text-zinc-300 hover:bg-white/10'
                  }`}
                >
                  <Crosshair size={11} />
                  <span>Bắn / Quỹ đạo</span>
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={cycleFacing}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-white/15 bg-black/30 hover:bg-white/10"
                  title="Xoay hướng đặt (phím R)"
                >
                  <RotateCw size={11} />
                  <span>{FACING_LABELS[placeFacing]}</span>
                </button>
                <button
                  type="button"
                  onClick={handleManualStep}
                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-white/15 bg-black/30 hover:bg-white/10"
                >
                  <StepForward size={11} />
                  <span>+1t</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAllBlocksOpen(true)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-amber-400/50 bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-medium"
                >
                  <PackageOpen size={11} />
                  <span>+ Kho Block</span>
                </button>
              </div>
            </div>

            {/* Compact Hotbar Strip (Blocks + TNT Minecart) */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {hotbarItems.map((item) => {
                const active = !activeSpawnTool && heldSelection.type === item.type && toolMode !== 'break';
                const iconUrl = iconUrls[item.type];
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() =>
                      selectBlockType({
                        type: item.type,
                        label: item.label,
                        minecraftId: BLOCK_META_MAP[item.type]?.minecraftId || `minecraft:${item.type}`,
                      })
                    }
                    title={item.label}
                    className={`shrink-0 flex flex-col items-center gap-0.5 px-1.5 py-1 rounded border ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-white'
                        : 'border-white/10 bg-black/30 text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    {iconUrl ? (
                      <img
                        src={iconUrl}
                        alt={item.shortLabel}
                        className="w-5 h-5 border border-black/50"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    ) : (
                      <span className="w-5 h-5 bg-zinc-700 inline-block" />
                    )}
                    <span className="text-[9px] leading-none whitespace-nowrap">{item.shortLabel}</span>
                  </button>
                );
              })}

              {/* Quick TNT Minecart & TNT & Water & Lava & Stairs slots */}
              {(['water', 'lava', 'tnt', 'end_crystal', 'oak_stairs'] as RedstoneBlockType[]).map((bt) => {
                const meta = BLOCK_META_MAP[bt];
                const active = !activeSpawnTool && heldSelection.type === bt && toolMode !== 'break';
                return (
                  <button
                    key={bt}
                    type="button"
                    onClick={() =>
                      selectBlockType({
                        type: bt,
                        label: meta.label,
                        minecraftId: meta.minecraftId,
                      })
                    }
                    title={meta.label}
                    className={`shrink-0 flex flex-col items-center gap-0.5 px-1.5 py-1 rounded border ${
                      active
                        ? 'border-amber-400 bg-amber-500/20 text-white'
                        : 'border-white/10 bg-black/30 text-zinc-300 hover:bg-white/10'
                    }`}
                  >
                    {iconUrls[bt] ? (
                      <img
                        src={iconUrls[bt]}
                        alt={meta.shortLabel}
                        className="w-5 h-5 border border-black/50"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    ) : (
                      <span className="w-5 h-5 bg-zinc-700 inline-block" />
                    )}
                    <span className="text-[9px] leading-none whitespace-nowrap">{meta.shortLabel}</span>
                  </button>
                );
              })}

              {/* Quick Arrow Shoot Slot */}
              <button
                type="button"
                onClick={() => {
                  setProjectileKind('arrow');
                  setLaunchSpeed(PROJECTILE_SPECS.arrow.defaultSpeedPerTick);
                  setActiveSpawnTool({
                    kind: 'projectile',
                    label: PROJECTILE_SPECS.arrow.label,
                    texId: 'arrow',
                  });
                }}
                title="Mũi tên (Arrow - Click trái hoặc phím F để bắn)"
                className={`shrink-0 flex flex-col items-center gap-0.5 px-1.5 py-1 rounded border ${
                  activeSpawnTool?.kind === 'projectile' && projectileKind === 'arrow'
                    ? 'border-sky-400 bg-sky-500/25 text-white'
                    : 'border-white/10 bg-black/30 text-zinc-300 hover:bg-white/10'
                }`}
              >
                {itemIconUrls.arrow ? (
                  <img
                    src={itemIconUrls.arrow}
                    alt="Arrow"
                    className="w-5 h-5 border border-black/50"
                    style={{ imageRendering: 'pixelated' }}
                  />
                ) : (
                  <span className="w-5 h-5 bg-sky-700 inline-block" />
                )}
                <span className="text-[9px] leading-none whitespace-nowrap">Arrow</span>
              </button>

              {/* TNT Minecart Quick Slot */}
              <button
                type="button"
                onClick={() =>
                  setActiveSpawnTool({
                    kind: 'cart',
                    cartKind: 'tnt_minecart',
                    label: 'Xe mỏ TNT (TNT Minecart)',
                    texId: 'tnt_minecart',
                  })
                }
                title="Xe mỏ TNT (Click ray để đặt)"
                className={`shrink-0 flex flex-col items-center gap-0.5 px-1.5 py-1 rounded border ${
                  activeSpawnTool?.kind === 'cart' && activeSpawnTool.cartKind === 'tnt_minecart'
                    ? 'border-amber-400 bg-amber-500/20 text-white'
                    : 'border-white/10 bg-black/30 text-zinc-300 hover:bg-white/10'
                }`}
              >
                {itemIconUrls.tnt_minecart ? (
                  <img
                    src={itemIconUrls.tnt_minecart}
                    alt="TNT Cart"
                    className="w-5 h-5 border border-black/50"
                    style={{ imageRendering: 'pixelated' }}
                  />
                ) : (
                  <span className="w-5 h-5 bg-rose-800 inline-block" />
                )}
                <span className="text-[9px] leading-none whitespace-nowrap">TNT Cart</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* All-Blocks Searchable Modal (+ Kho Block) */}
      {allBlocksOpen && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center p-3"
          style={{ backgroundColor: 'rgba(2, 6, 23, 0.72)' }}
          onClick={() => setAllBlocksOpen(false)}
        >
          <div
            className="w-full max-w-xl max-h-[85%] flex flex-col rounded-lg border border-white/20 p-3 text-slate-100 shadow-2xl"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.98)' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
              <div className="font-semibold text-xs">
                Kho Block & Vật phẩm Minecraft ({FULL_MINECRAFT_CATALOG.length + EXTRA_GAME_BLOCKS.length}+ khối)
              </div>
              <button
                type="button"
                onClick={() => setAllBlocksOpen(false)}
                className="p-1 rounded hover:bg-white/10 text-slate-300"
              >
                <X size={14} />
              </button>
            </div>

            <div className="flex items-center gap-2 py-2">
              <div className="relative flex-1">
                <Search size={13} className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={blockSearch}
                  onChange={(e) => setBlockSearch(e.target.value)}
                  placeholder="Tìm block hoặc nhập ID (vd: minecraft:diamond_block, sponge...)"
                  className="w-full pl-7 pr-2 py-1 rounded border border-white/15 bg-black/40 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>
              {blockSearch.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    const resolved = resolveMinecraftIdToBlock(blockSearch.trim());
                    selectBlockType({
                      type: resolved.type,
                      label: getDisplayBlockName(resolved.type, resolved.customMinecraftId),
                      minecraftId: resolved.customMinecraftId || BLOCK_META_MAP[resolved.type]?.minecraftId || blockSearch.trim(),
                      customMinecraftId: resolved.customMinecraftId,
                      customColor: resolved.customColor,
                    });
                    setAllBlocksOpen(false);
                  }}
                  className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-500 text-xs font-medium shrink-0"
                >
                  Dùng ID này
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1 pb-2 text-[10px]">
              {(
                [
                  ['all', 'Tất cả'],
                  ['power', 'Nguồn & Dây'],
                  ['logic', 'Logic'],
                  ['mechanism', 'Cơ cấu'],
                  ['rail', 'Ray'],
                  ['cart', 'Xe mỏ (Carts)'],
                  ['projectile', 'Vật bắn & Nổ'],
                  ['liquid', 'Chất lỏng'],
                  ['building', 'Xây dựng'],
                ] as const
              ).map(([cat, lbl]) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBlockCategoryFilter(cat)}
                  className={`px-2 py-0.5 rounded border ${
                    blockCategoryFilter === cat
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                      : 'bg-black/30 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto grid grid-cols-3 sm:grid-cols-4 gap-1.5 pr-1 text-[10px]">
              {/* Carts section */}
              {(blockCategoryFilter === 'all' || blockCategoryFilter === 'cart') &&
                MINECART_ITEMS.filter(
                  (mc) => !blockSearch.trim() || mc.label.toLowerCase().includes(blockSearch.trim().toLowerCase())
                ).map((mc) => (
                  <button
                    key={mc.kind}
                    type="button"
                    onClick={() => {
                      setActiveSpawnTool({ kind: 'cart', cartKind: mc.kind, label: mc.label, texId: mc.texId });
                      setAllBlocksOpen(false);
                    }}
                    className="flex items-center gap-1.5 p-1.5 rounded border border-white/10 bg-black/30 hover:bg-white/10 text-left"
                  >
                    {itemIconUrls[mc.texId] && (
                      <img
                        src={itemIconUrls[mc.texId]}
                        alt={mc.shortLabel}
                        className="w-5 h-5 shrink-0"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    )}
                    <span className="truncate">{mc.label}</span>
                  </button>
                ))}

              {/* Projectiles & Creepers section */}
              {(blockCategoryFilter === 'all' || blockCategoryFilter === 'projectile') && (
                <>
                  {(Object.keys(PROJECTILE_SPECS) as MinecraftProjectileKind[]).map((pk) => {
                    const spec = PROJECTILE_SPECS[pk];
                    const q = blockSearch.trim().toLowerCase();
                    const matchesBowAlias = pk === 'arrow' && (q === 'bow' || q.includes('cung'));
                    if (q && !matchesBowAlias && !spec.label.toLowerCase().includes(q) && !pk.toLowerCase().includes(q)) {
                      return null;
                    }
                    const tId = PROJECTILE_TEX_MAP[pk];
                    return (
                      <button
                        key={pk}
                        type="button"
                        onClick={() => {
                          setProjectileKind(pk);
                          setLaunchSpeed(spec.defaultSpeedPerTick);
                          setActiveSpawnTool({ kind: 'projectile', label: spec.label, texId: tId });
                          setAllBlocksOpen(false);
                        }}
                        className="flex items-center gap-1.5 p-1.5 rounded border border-sky-400/25 bg-sky-950/30 hover:bg-sky-900/40 text-left"
                      >
                        {itemIconUrls[tId] && (
                          <img
                            src={itemIconUrls[tId]}
                            alt={spec.label}
                            className="w-5 h-5 shrink-0"
                            style={{ imageRendering: 'pixelated' }}
                          />
                        )}
                        <span className="truncate">{spec.label}</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSpawnTool({ kind: 'creeper', charged: false, label: 'Creeper thường (Nổ P=3.0)' });
                      setAllBlocksOpen(false);
                    }}
                    className="flex items-center gap-1.5 p-1.5 rounded border border-emerald-400/30 bg-emerald-950/30 hover:bg-emerald-900/40 text-left"
                  >
                    <span className="w-5 h-5 shrink-0 bg-emerald-600 rounded-sm inline-block" />
                    <span className="truncate">Creeper thường (P=3.0)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSpawnTool({ kind: 'creeper', charged: true, label: 'Creeper tích điện (Nổ P=6.0)' });
                      setAllBlocksOpen(false);
                    }}
                    className="flex items-center gap-1.5 p-1.5 rounded border border-cyan-400/35 bg-cyan-950/30 hover:bg-cyan-900/40 text-left"
                  >
                    <span className="w-5 h-5 shrink-0 bg-cyan-500 rounded-sm inline-block" />
                    <span className="truncate">Creeper tích điện (P=6.0)</span>
                  </button>
                </>
              )}

              {/* Native Blocks */}
              {filteredCatalogBlocks.nativeList.map((m) => (
                <button
                  key={m.type}
                  type="button"
                  onClick={() => {
                    selectBlockType({ type: m.type, label: m.label, minecraftId: m.minecraftId });
                    setAllBlocksOpen(false);
                  }}
                  className="flex items-center gap-1.5 p-1.5 rounded border border-white/10 bg-black/30 hover:bg-white/10 text-left"
                >
                  {iconUrls[m.type] ? (
                    <img
                      src={iconUrls[m.type]}
                      alt={m.shortLabel}
                      className="w-5 h-5 shrink-0 border border-black/40"
                      style={{ imageRendering: 'pixelated' }}
                    />
                  ) : (
                    <span
                      className="w-5 h-5 shrink-0 border border-black/40 inline-block"
                      style={{ backgroundColor: m.hexColor }}
                    />
                  )}
                  <span className="truncate">{m.label}</span>
                </button>
              ))}

              {/* Extra Game Blocks */}
              {filteredCatalogBlocks.extraList.map((e) => (
                <button
                  key={e.minecraftId}
                  type="button"
                  onClick={() => {
                    selectBlockType({
                      type: e.fallbackType.endsWith('_stairs') ? e.fallbackType : 'custom_block',
                      label: e.label,
                      minecraftId: e.minecraftId,
                      customMinecraftId: e.minecraftId,
                      customColor: e.hexColor,
                    });
                    setAllBlocksOpen(false);
                  }}
                  className="flex items-center gap-1.5 p-1.5 rounded border border-white/10 bg-black/30 hover:bg-white/10 text-left"
                >
                  <span
                    className="w-5 h-5 shrink-0 border border-black/40 inline-block"
                    style={{ backgroundColor: e.hexColor }}
                  />
                  <span className="truncate">{e.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
