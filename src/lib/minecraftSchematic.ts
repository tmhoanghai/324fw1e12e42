import {
  BLOCK_META_MAP,
  HorizontalFacing,
  RedstoneBlockType,
  RedstoneFacing,
  resolveMinecraftIdToBlock,
} from './minecraftBlockCatalog';
import {
  cloneRedstoneBlock,
  createRedstoneBlock,
  CustomRedstoneBlockSpec,
  CustomRedstoneBlueprint,
  CustomRedstoneCartSpec,
  evaluateRedstoneNetworkInPlace,
  getBlockAt,
  MinecartKind,
  RedstoneBlock,
  RedstoneDimension,
  RedstoneWorld,
  setBlockInPlace,
} from './redstoneEngine';

// ============================================================================
// Binary Big-Endian NBT Reader / Writer (Java Edition + Sponge .schem v2/v3)
// ============================================================================

const TAG_END = 0;
const TAG_BYTE = 1;
const TAG_SHORT = 2;
const TAG_INT = 3;
const TAG_LONG = 4;
const TAG_FLOAT = 5;
const TAG_DOUBLE = 6;
const TAG_BYTE_ARRAY = 7;
const TAG_STRING = 8;
const TAG_LIST = 9;
const TAG_COMPOUND = 10;
const TAG_INT_ARRAY = 11;
const TAG_LONG_ARRAY = 12;

type NbtValue =
  | number
  | bigint
  | string
  | Int8Array
  | Int32Array
  | BigInt64Array
  | NbtValue[]
  | { [key: string]: NbtTag };

interface NbtTag {
  type: number;
  value: NbtValue;
}

class NbtWriter {
  private buf: number[] = [];

  writeByte(v: number): void {
    this.buf.push(v & 0xff);
  }
  writeShort(v: number): void {
    this.buf.push((v >> 8) & 0xff, v & 0xff);
  }
  writeInt(v: number): void {
    this.buf.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
  }
  writeString(s: string): void {
    const enc = new TextEncoder().encode(s);
    this.writeShort(enc.length);
    for (let i = 0; i < enc.length; i++) this.buf.push(enc[i]);
  }
  writeByteArray(arr: Uint8Array | Int8Array): void {
    this.writeInt(arr.length);
    for (let i = 0; i < arr.length; i++) this.buf.push(arr[i] & 0xff);
  }
  writeIntArray(arr: number[]): void {
    this.writeInt(arr.length);
    for (const v of arr) this.writeInt(v);
  }
  toUint8Array(): Uint8Array {
    return new Uint8Array(this.buf);
  }
}

class NbtReader {
  private view: DataView;
  private bytes: Uint8Array;
  private offset = 0;
  private dec = new TextDecoder('utf-8');

  constructor(data: Uint8Array) {
    this.bytes = data;
    this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  }

  readByte(): number {
    const v = this.view.getInt8(this.offset);
    this.offset += 1;
    return v;
  }
  readUByte(): number {
    const v = this.view.getUint8(this.offset);
    this.offset += 1;
    return v;
  }
  readShort(): number {
    const v = this.view.getInt16(this.offset, false);
    this.offset += 2;
    return v;
  }
  readInt(): number {
    const v = this.view.getInt32(this.offset, false);
    this.offset += 4;
    return v;
  }
  readLong(): bigint {
    const v = this.view.getBigInt64(this.offset, false);
    this.offset += 8;
    return v;
  }
  readFloat(): number {
    const v = this.view.getFloat32(this.offset, false);
    this.offset += 4;
    return v;
  }
  readDouble(): number {
    const v = this.view.getFloat64(this.offset, false);
    this.offset += 8;
    return v;
  }
  readString(): string {
    const len = this.view.getUint16(this.offset, false);
    this.offset += 2;
    const slice = this.bytes.subarray(this.offset, this.offset + len);
    this.offset += len;
    return this.dec.decode(slice);
  }
  readPayload(tagType: number): NbtValue {
    switch (tagType) {
      case TAG_BYTE:
        return this.readByte();
      case TAG_SHORT:
        return this.readShort();
      case TAG_INT:
        return this.readInt();
      case TAG_LONG:
        return this.readLong();
      case TAG_FLOAT:
        return this.readFloat();
      case TAG_DOUBLE:
        return this.readDouble();
      case TAG_BYTE_ARRAY: {
        const len = this.readInt();
        const out = new Int8Array(this.bytes.subarray(this.offset, this.offset + len));
        this.offset += len;
        return out;
      }
      case TAG_STRING:
        return this.readString();
      case TAG_LIST: {
        const elemType = this.readUByte();
        const len = this.readInt();
        const list: NbtValue[] = [];
        for (let i = 0; i < len; i++) {
          list.push(this.readPayload(elemType));
        }
        return list;
      }
      case TAG_COMPOUND: {
        const obj: Record<string, NbtTag> = {};
        while (this.offset < this.bytes.length) {
          const childType = this.readUByte();
          if (childType === TAG_END) break;
          const name = this.readString();
          const val = this.readPayload(childType);
          obj[name] = { type: childType, value: val };
        }
        return obj;
      }
      case TAG_INT_ARRAY: {
        const len = this.readInt();
        const arr = new Int32Array(len);
        for (let i = 0; i < len; i++) arr[i] = this.readInt();
        return arr;
      }
      case TAG_LONG_ARRAY: {
        const len = this.readInt();
        const arr = new BigInt64Array(len);
        for (let i = 0; i < len; i++) arr[i] = this.readLong();
        return arr;
      }
      default:
        throw new Error(`Unsupported NBT tag type: ${tagType}`);
    }
  }

  readRoot(): { name: string; root: Record<string, NbtTag> } {
    const rootType = this.readUByte();
    if (rootType !== TAG_COMPOUND) {
      throw new Error(`Invalid NBT root tag: ${rootType}`);
    }
    const name = this.readString();
    const root = this.readPayload(TAG_COMPOUND) as Record<string, NbtTag>;
    return { name, root };
  }
}

async function gzipCompress(data: Uint8Array): Promise<Uint8Array> {
  if (typeof CompressionStream !== 'undefined') {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    const stream = new Blob([copy]).stream().pipeThrough(new CompressionStream('gzip'));
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }
  return data;
}

async function maybeGunzip(data: Uint8Array): Promise<Uint8Array> {
  if (data.length >= 2 && data[0] === 0x1f && data[1] === 0x8b && typeof DecompressionStream !== 'undefined') {
    const copy = new Uint8Array(data.byteLength);
    copy.set(data);
    const stream = new Blob([copy]).stream().pipeThrough(new DecompressionStream('gzip'));
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }
  return data;
}

function facingToMinecraftFacing(f: RedstoneFacing): string {
  switch (f) {
    case 'n': return 'north';
    case 's': return 'south';
    case 'e': return 'east';
    case 'w': return 'west';
    case 'up': return 'up';
    case 'down': return 'down';
  }
}

function minecraftFacingToRedstone(raw?: string): RedstoneFacing {
  const s = (raw || '').toLowerCase();
  if (s.startsWith('south')) return 's';
  if (s.startsWith('east')) return 'e';
  if (s.startsWith('west')) return 'w';
  if (s === 'up' || s === 'top') return 'up';
  if (s === 'down' || s === 'bottom') return 'down';
  return 'n';
}

function blockToMinecraftStateString(b: RedstoneBlock): string {
  if (b.type === 'custom_block' && b.customMinecraftId) {
    return b.customMinecraftId;
  }
  const baseId = BLOCK_META_MAP[b.type]?.minecraftId || 'minecraft:stone';
  if (b.type === 'air') return 'minecraft:air';

  const props: string[] = [];
  if (b.type === 'repeater') {
    props.push(`facing=${facingToMinecraftFacing(b.facing)}`, `delay=${b.delay}`, `powered=${b.powered}`, `locked=${b.locked}`);
  } else if (b.type === 'comparator') {
    props.push(`facing=${facingToMinecraftFacing(b.facing)}`, `mode=${b.mode}`, `powered=${b.powered}`);
  } else if (b.type === 'piston' || b.type === 'sticky_piston' || b.type === 'observer' || b.type === 'dispenser' || b.type === 'dropper') {
    props.push(`facing=${facingToMinecraftFacing(b.facing)}`);
    if (b.type === 'piston' || b.type === 'sticky_piston') props.push(`extended=${b.extended}`);
  } else if (b.type === 'lever') {
    props.push(`powered=${b.powered}`, `face=${b.facing === 'up' ? 'floor' : 'wall'}`);
  } else if (b.type === 'redstone_dust') {
    props.push(`power=${b.power}`);
  } else if (b.type === 'redstone_lamp' || b.type === 'copper_bulb') {
    props.push(`lit=${b.powered}`);
  } else if (b.type === 'powered_rail' || b.type === 'detector_rail' || b.type === 'activator_rail') {
    const shape = b.facing === 'e' || b.facing === 'w' ? 'east_west' : 'north_south';
    props.push(`shape=${shape}`, `powered=${b.powered}`);
  } else if (b.type === 'rail') {
    const shape = b.facing === 'e' || b.facing === 'w' ? 'east_west' : 'north_south';
    props.push(`shape=${shape}`);
  } else if (b.type === 'water' || b.type === 'lava') {
    props.push(`level=${b.fluidLevel}`);
  }

  return props.length > 0 ? `${baseId}[${props.join(',')}]` : baseId;
}

const BLOCK_STATE_TEMPLATE_CACHE = new Map<string, RedstoneBlock>();
const MAX_BLOCK_STATE_CACHE_SIZE = 2048;

export function parseBlockStateString(stateStr: string): RedstoneBlock {
  const cached = BLOCK_STATE_TEMPLATE_CACHE.get(stateStr);
  if (cached) {
    return cloneRedstoneBlock(cached);
  }

  const bracketIdx = stateStr.indexOf('[');
  const idPart = (bracketIdx >= 0 ? stateStr.slice(0, bracketIdx) : stateStr).trim().toLowerCase();
  const propMap = new Map<string, string>();
  if (bracketIdx >= 0) {
    const endIdx = stateStr.lastIndexOf(']');
    const rawProps = stateStr.slice(bracketIdx + 1, endIdx >= 0 ? endIdx : undefined);
    for (const pair of rawProps.split(',')) {
      const [k, v] = pair.split('=');
      if (k && v) propMap.set(k.trim().toLowerCase(), v.trim().toLowerCase());
    }
  }

  const resolved = resolveMinecraftIdToBlock(idPart);
  let facing: RedstoneFacing = minecraftFacingToRedstone(propMap.get('facing'));
  const shape = propMap.get('shape');
  if (shape && (shape.includes('east') || shape.includes('west'))) {
    facing = 'e';
  }

  const delayRaw = Number(propMap.get('delay'));
  const delay = (delayRaw >= 1 && delayRaw <= 4 ? delayRaw : 1) as 1 | 2 | 3 | 4;
  const mode = propMap.get('mode') === 'subtract' ? 'subtract' : 'compare';
  const powered = propMap.get('powered') === 'true' || propMap.get('lit') === 'true';
  const fluidLevel = Math.max(0, Math.min(7, Number(propMap.get('level') ?? 0) || 0));

  const template = createRedstoneBlock(resolved.type, {
    facing,
    delay,
    mode,
    powered,
    power: powered ? 15 : Number(propMap.get('power') ?? 0) || 0,
    extended: propMap.get('extended') === 'true',
    locked: propMap.get('locked') === 'true',
    open: propMap.get('open') === 'true',
    fluidLevel,
    customMinecraftId: resolved.customMinecraftId,
    customColor: resolved.customColor,
  });

  if (BLOCK_STATE_TEMPLATE_CACHE.size >= MAX_BLOCK_STATE_CACHE_SIZE) {
    BLOCK_STATE_TEMPLATE_CACHE.clear();
  }
  BLOCK_STATE_TEMPLATE_CACHE.set(stateStr, template);
  return cloneRedstoneBlock(template);
}

const LEGACY_DYE_ORDER = [
  'white', 'orange', 'magenta', 'light_blue',
  'yellow', 'lime', 'pink', 'gray',
  'light_gray', 'cyan', 'purple', 'blue',
  'brown', 'green', 'red', 'black',
] as const;

// Legacy MCEdit numeric block IDs -> modern IDs
const LEGACY_BLOCK_ID_TABLE: Record<number, string> = {
  0: 'minecraft:air',
  1: 'minecraft:stone',
  2: 'minecraft:grass_block',
  3: 'minecraft:dirt',
  4: 'minecraft:cobblestone',
  5: 'minecraft:oak_planks',
  7: 'minecraft:bedrock',
  8: 'minecraft:water',
  9: 'minecraft:water',
  10: 'minecraft:lava',
  11: 'minecraft:lava',
  12: 'minecraft:sand',
  13: 'minecraft:gravel',
  14: 'minecraft:gold_ore',
  15: 'minecraft:iron_ore',
  16: 'minecraft:coal_ore',
  17: 'minecraft:oak_log',
  18: 'minecraft:oak_leaves',
  19: 'minecraft:sponge',
  20: 'minecraft:glass',
  21: 'minecraft:lapis_ore',
  22: 'minecraft:lapis_block',
  23: 'minecraft:dispenser',
  24: 'minecraft:sandstone',
  25: 'minecraft:note_block',
  26: 'minecraft:red_bed',
  27: 'minecraft:powered_rail',
  28: 'minecraft:detector_rail',
  29: 'minecraft:sticky_piston',
  33: 'minecraft:piston',
  35: 'minecraft:white_wool',
  41: 'minecraft:gold_block',
  42: 'minecraft:iron_block',
  43: 'minecraft:smooth_stone',
  44: 'minecraft:smooth_stone_slab',
  45: 'minecraft:bricks',
  46: 'minecraft:tnt',
  47: 'minecraft:bookshelf',
  48: 'minecraft:cobblestone',
  49: 'minecraft:obsidian',
  50: 'minecraft:torch',
  53: 'minecraft:oak_stairs',
  54: 'minecraft:chest',
  55: 'minecraft:redstone_wire',
  56: 'minecraft:diamond_ore',
  57: 'minecraft:diamond_block',
  58: 'minecraft:crafting_table',
  61: 'minecraft:furnace',
  62: 'minecraft:furnace',
  64: 'minecraft:oak_door',
  66: 'minecraft:rail',
  67: 'minecraft:cobblestone_stairs',
  69: 'minecraft:lever',
  70: 'minecraft:stone_pressure_plate',
  71: 'minecraft:iron_door',
  72: 'minecraft:oak_pressure_plate',
  73: 'minecraft:redstone_ore',
  74: 'minecraft:redstone_ore',
  75: 'minecraft:redstone_torch',
  76: 'minecraft:redstone_torch',
  77: 'minecraft:stone_button',
  79: 'minecraft:ice',
  80: 'minecraft:snow_block',
  82: 'minecraft:clay',
  84: 'minecraft:jukebox',
  86: 'minecraft:pumpkin',
  87: 'minecraft:netherrack',
  88: 'minecraft:soul_sand',
  89: 'minecraft:glowstone',
  93: 'minecraft:repeater',
  94: 'minecraft:repeater',
  95: 'minecraft:white_stained_glass',
  96: 'minecraft:oak_trapdoor',
  98: 'minecraft:stone_bricks',
  103: 'minecraft:melon',
  107: 'minecraft:oak_fence_gate',
  112: 'minecraft:nether_bricks',
  118: 'minecraft:cauldron',
  120: 'minecraft:end_portal_frame',
  121: 'minecraft:end_stone',
  123: 'minecraft:redstone_lamp',
  124: 'minecraft:redstone_lamp',
  129: 'minecraft:emerald_ore',
  133: 'minecraft:emerald_block',
  138: 'minecraft:beacon',
  143: 'minecraft:oak_button',
  145: 'minecraft:anvil',
  146: 'minecraft:trapped_chest',
  147: 'minecraft:stone_pressure_plate',
  148: 'minecraft:stone_pressure_plate',
  149: 'minecraft:comparator',
  150: 'minecraft:comparator',
  151: 'minecraft:daylight_detector',
  152: 'minecraft:redstone_block',
  153: 'minecraft:nether_quartz_ore',
  154: 'minecraft:hopper',
  155: 'minecraft:quartz_block',
  157: 'minecraft:activator_rail',
  158: 'minecraft:dropper',
  159: 'minecraft:white_terracotta',
  160: 'minecraft:white_stained_glass',
  165: 'minecraft:slime_block',
  166: 'minecraft:barrier',
  167: 'minecraft:iron_trapdoor',
  168: 'minecraft:prismarine',
  169: 'minecraft:sea_lantern',
  170: 'minecraft:hay_block',
  171: 'minecraft:white_carpet',
  172: 'minecraft:terracotta',
  173: 'minecraft:coal_block',
  174: 'minecraft:packed_ice',
  179: 'minecraft:red_sandstone',
  201: 'minecraft:purpur_block',
  206: 'minecraft:end_stone_bricks',
  213: 'minecraft:magma_block',
  215: 'minecraft:red_nether_bricks',
  216: 'minecraft:bone_block',
  218: 'minecraft:observer',
  235: 'minecraft:white_glazed_terracotta',
  251: 'minecraft:white_concrete',
  252: 'minecraft:white_concrete_powder',
};

function resolveLegacyBlockIdWithMeta(legacyId: number, legacyMeta: number): string {
  const dye = LEGACY_DYE_ORDER[legacyMeta & 0x0f] || 'white';
  if (legacyId === 35) return `minecraft:${dye}_wool`;
  if (legacyId === 95) return `minecraft:${dye}_stained_glass`;
  if (legacyId === 159) return `minecraft:${dye}_terracotta`;
  if (legacyId === 160) return `minecraft:${dye}_stained_glass_pane`;
  if (legacyId === 171) return `minecraft:${dye}_carpet`;
  if (legacyId === 251) return `minecraft:${dye}_concrete`;
  if (legacyId === 252) return `minecraft:${dye}_concrete_powder`;
  if (legacyId >= 235 && legacyId <= 250) {
    return `minecraft:${LEGACY_DYE_ORDER[legacyId - 235] || 'magenta'}_glazed_terracotta`;
  }
  if (legacyId === 19 && legacyMeta === 1) return 'minecraft:wet_sponge';
  return LEGACY_BLOCK_ID_TABLE[legacyId] || `minecraft:legacy_${legacyId}`;
}

function paletteCompoundToStateString(entry: Record<string, NbtTag>): string {
  const name = String(entry.Name?.value ?? 'minecraft:air');
  const propsTag = entry.Properties;
  if (!propsTag || propsTag.type !== TAG_COMPOUND) return name;
  const propsObj = propsTag.value as Record<string, NbtTag>;
  const pairs: string[] = [];
  for (const [k, v] of Object.entries(propsObj)) {
    pairs.push(`${k}=${String(v.value ?? '')}`);
  }
  return pairs.length > 0 ? `${name}[${pairs.join(',')}]` : name;
}

function spawnEntityTagIntoWorld(
  world: RedstoneWorld,
  ent: Record<string, NbtTag>,
  offsetX = 0,
  offsetY = 0,
  offsetZ = 0
): void {
  const rawId = String(ent.Id?.value ?? ent.id?.value ?? '').toLowerCase();
  if (!rawId) return;
  const posTag = ent.Pos ?? ent.pos;
  if (!posTag || posTag.type !== TAG_LIST || !Array.isArray(posTag.value) || posTag.value.length < 3) return;
  const px = Number(posTag.value[0]) - offsetX;
  const py = Number(posTag.value[1]) - offsetY;
  const pz = Number(posTag.value[2]) - offsetZ;
  if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) return;
  const gx = Math.max(0, Math.min(world.width - 1, Math.round(px)));
  const gy = Math.max(1, Math.min(world.height - 1, Math.round(py)));
  const gz = Math.max(0, Math.min(world.depth - 1, Math.round(pz)));

  let cartKind: MinecartKind | null = null;
  if (/tnt_minecart|minecarttnt/.test(rawId)) cartKind = 'tnt_minecart';
  else if (/chest_minecart|minecartchest/.test(rawId)) cartKind = 'chest_minecart';
  else if (/hopper_minecart|minecarthopper/.test(rawId)) cartKind = 'hopper_minecart';
  else if (/furnace_minecart|minecartfurnace/.test(rawId)) cartKind = 'furnace_minecart';
  else if (/minecart/.test(rawId)) cartKind = 'minecart';

  if (cartKind) {
    world.carts.push({
      id: world.nextEntityId++,
      kind: cartKind,
      x: Math.max(0.5, Math.min(world.width - 1.5, px)),
      y: Math.max(1, Math.min(world.height - 1, py)),
      z: Math.max(0.5, Math.min(world.depth - 1.5, pz)),
      vx: 0,
      vy: 0,
      vz: 0,
      primed: false,
      fuseTicks: 0,
      travelDistance: 0,
    });
  } else if (/end_crystal|endercrystal/.test(rawId)) {
    setBlockInPlace(world, gx, gy, gz, createRedstoneBlock('end_crystal'));
  } else if (/primedtnt|minecraft:tnt$/.test(rawId)) {
    world.primedTnts.push({
      id: world.nextEntityId++,
      x: px,
      y: Math.max(1, py),
      z: pz,
      vx: 0,
      vy: 0,
      vz: 0,
      fuseTicks: Math.max(1, Number(ent.Fuse?.value ?? 40) || 40),
      inWater: false,
    });
  }
}

/**
 * Encode `RedstoneWorld` into an authentic Sponge Schematic v2 (`.schem`) GZip NBT file!
 * Compatible with WorldEdit, Litematica import, Axiom, FAWE, and Minecraft Java servers.
 */
export async function exportWorldToSchemBytes(world: RedstoneWorld): Promise<Uint8Array> {
  const paletteMap = new Map<string, number>();
  const varIntBytes: number[] = [];

  const getPaletteId = (stateStr: string): number => {
    const existing = paletteMap.get(stateStr);
    if (existing !== undefined) return existing;
    const id = paletteMap.size;
    paletteMap.set(stateStr, id);
    return id;
  };

  // Sponge index order: (y * Length + z) * Width + x
  for (let y = 0; y < world.height; y++) {
    for (let z = 0; z < world.depth; z++) {
      for (let x = 0; x < world.width; x++) {
        const blk = getBlockAt(world, x, y, z);
        let pid = getPaletteId(blockToMinecraftStateString(blk));
        // Encode Unsigned VarInt
        while ((pid & ~0x7f) !== 0) {
          varIntBytes.push((pid & 0x7f) | 0x80);
          pid >>>= 7;
        }
        varIntBytes.push(pid & 0x7f);
      }
    }
  }

  const w = new NbtWriter();
  // Root TAG_Compound "Schematic"
  w.writeByte(TAG_COMPOUND);
  w.writeString('Schematic');

  w.writeByte(TAG_INT);
  w.writeString('Version');
  w.writeInt(2);

  w.writeByte(TAG_INT);
  w.writeString('DataVersion');
  w.writeInt(3700); // Minecraft Java 1.20.4+

  w.writeByte(TAG_SHORT);
  w.writeString('Width');
  w.writeShort(world.width);

  w.writeByte(TAG_SHORT);
  w.writeString('Height');
  w.writeShort(world.height);

  w.writeByte(TAG_SHORT);
  w.writeString('Length');
  w.writeShort(world.depth);

  w.writeByte(TAG_INT);
  w.writeString('PaletteMax');
  w.writeInt(paletteMap.size);

  w.writeByte(TAG_COMPOUND);
  w.writeString('Palette');
  for (const [stateStr, pid] of paletteMap.entries()) {
    w.writeByte(TAG_INT);
    w.writeString(stateStr);
    w.writeInt(pid);
  }
  w.writeByte(TAG_END);

  w.writeByte(TAG_BYTE_ARRAY);
  w.writeString('BlockData');
  w.writeByteArray(new Uint8Array(varIntBytes));

  w.writeByte(TAG_INT_ARRAY);
  w.writeString('Offset');
  w.writeIntArray([0, 0, 0]);

  w.writeByte(TAG_END);
  return gzipCompress(w.toUint8Array());
}

export function exportWorldToJson(world: RedstoneWorld): string {
  const entries: Array<{
    x: number;
    y: number;
    z: number;
    id: string;
    facing?: RedstoneFacing;
    delay?: 1 | 2 | 3 | 4;
    mode?: 'compare' | 'subtract';
    powered?: boolean;
    fluidLevel?: number;
  }> = [];

  for (let y = 0; y < world.height; y++) {
    for (let z = 0; z < world.depth; z++) {
      for (let x = 0; x < world.width; x++) {
        const b = getBlockAt(world, x, y, z);
        if (b.type === 'air') continue;
        entries.push({
          x,
          y,
          z,
          id: blockToMinecraftStateString(b),
          facing: b.facing,
          delay: b.delay,
          mode: b.mode,
          powered: b.powered,
          fluidLevel: b.fluidLevel,
        });
      }
    }
  }

  return JSON.stringify(
    {
      format: 'minecraft-redstone-3d',
      version: 2,
      dimension: world.dimension,
      width: world.width,
      height: world.height,
      depth: world.depth,
      blocks: entries,
      carts: world.carts.map((c) => ({ kind: c.kind, x: c.x, y: c.y, z: c.z })),
    },
    null,
    2
  );
}

/**
 * Decode binary Sponge `.schem` (v2/v3), Legacy MCEdit `.schematic`, or JSON schematic into a playable `RedstoneWorld`.
 */
export async function importSchematicFile(
  input: Uint8Array | ArrayBuffer | string,
  _fileName?: string
): Promise<RedstoneWorld> {
  if (typeof input === 'string') {
    const parsed = JSON.parse(input);
    const width = Math.max(8, Math.min(48, Number(parsed.width) || 12));
    const height = Math.max(6, Math.min(32, Number(parsed.height) || 6));
    const depth = Math.max(8, Math.min(48, Number(parsed.depth) || 12));
    const dimension: RedstoneDimension =
      parsed.dimension === 'nether' || parsed.dimension === 'end' ? parsed.dimension : 'overworld';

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

    if (Array.isArray(parsed.blocks)) {
      for (const item of parsed.blocks) {
        const x = Math.round(Number(item.x));
        const y = Math.round(Number(item.y));
        const z = Math.round(Number(item.z));
        if (x < 0 || x >= width || y < 0 || y >= height || z < 0 || z >= depth) continue;
        const blk = parseBlockStateString(String(item.id || item.type || 'minecraft:stone'));
        if (item.facing) blk.facing = item.facing;
        if (item.delay) blk.delay = item.delay;
        if (item.mode) blk.mode = item.mode;
        if (typeof item.powered === 'boolean') {
          blk.powered = item.powered;
          if (blk.powered && blk.power === 0) blk.power = 15;
        }
        if (typeof item.fluidLevel === 'number') blk.fluidLevel = item.fluidLevel;
        setBlockInPlace(world, x, y, z, blk);
      }
    }
    if (Array.isArray(parsed.carts)) {
      for (const c of parsed.carts) {
        world.carts.push({
          id: world.nextEntityId++,
          kind: (c.kind as MinecartKind) || 'minecart',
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
    return evaluateRedstoneNetworkInPlace(world);
  }

  const rawBytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  // Check if plain UTF-8 JSON text
  if (rawBytes[0] === 0x7b) {
    return importSchematicFile(new TextDecoder('utf-8').decode(rawBytes));
  }

  const nbtBytes = await maybeGunzip(rawBytes);
  const { root } = new NbtReader(nbtBytes).readRoot();

  // Case A: Litematica `.litematic` (Regions compound with bit-packed BlockStates TAG_LONG_ARRAY)
  if (root.Regions?.type === TAG_COMPOUND) {
    const regionsObj = root.Regions.value as Record<string, NbtTag>;
    const regionEntries = Object.values(regionsObj).filter((t) => t.type === TAG_COMPOUND);
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;

    for (const regTag of regionEntries) {
      const reg = regTag.value as Record<string, NbtTag>;
      const posC = (reg.Position?.value as Record<string, NbtTag>) || {};
      const sizeC = (reg.Size?.value as Record<string, NbtTag>) || {};
      const px = Number(posC.x?.value ?? 0);
      const py = Number(posC.y?.value ?? 0);
      const pz = Number(posC.z?.value ?? 0);
      const sx = Number(sizeC.x?.value ?? 1);
      const sy = Number(sizeC.y?.value ?? 1);
      const sz = Number(sizeC.z?.value ?? 1);
      const x0 = sx >= 0 ? px : px + sx + 1;
      const x1 = sx >= 0 ? px + sx - 1 : px;
      const y0 = sy >= 0 ? py : py + sy + 1;
      const y1 = sy >= 0 ? py + sy - 1 : py;
      const z0 = sz >= 0 ? pz : pz + sz + 1;
      const z1 = sz >= 0 ? pz + sz - 1 : pz;
      minX = Math.min(minX, x0);
      minY = Math.min(minY, y0);
      minZ = Math.min(minZ, z0);
      maxX = Math.max(maxX, x1);
      maxY = Math.max(maxY, y1);
      maxZ = Math.max(maxZ, z1);
    }

    if (!Number.isFinite(minX)) {
      minX = 0; minY = 0; minZ = 0; maxX = 11; maxY = 5; maxZ = 11;
    }
    const spanX = Math.max(1, maxX - minX + 1);
    const spanY = Math.max(1, maxY - minY + 1);
    const spanZ = Math.max(1, maxZ - minZ + 1);
    const width = Math.min(48, Math.max(12, spanX));
    const height = Math.min(32, Math.max(6, spanY + 1));
    const depth = Math.min(48, Math.max(12, spanZ));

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
      blocks: Array.from({ length: width * height * depth }, () => createRedstoneBlock('air')),
    };
    for (let z = 0; z < depth; z++) {
      for (let x = 0; x < width; x++) {
        setBlockInPlace(world, x, 0, z, createRedstoneBlock('stone'));
      }
    }

    for (const regTag of regionEntries) {
      const reg = regTag.value as Record<string, NbtTag>;
      const posC = (reg.Position?.value as Record<string, NbtTag>) || {};
      const sizeC = (reg.Size?.value as Record<string, NbtTag>) || {};
      const px = Number(posC.x?.value ?? 0);
      const py = Number(posC.y?.value ?? 0);
      const pz = Number(posC.z?.value ?? 0);
      const sx = Number(sizeC.x?.value ?? 1);
      const sy = Number(sizeC.y?.value ?? 1);
      const sz = Number(sizeC.z?.value ?? 1);
      const absX = Math.max(1, Math.abs(sx));
      const absY = Math.max(1, Math.abs(sy));
      const absZ = Math.max(1, Math.abs(sz));
      const originX = sx >= 0 ? px : px + sx + 1;
      const originY = sy >= 0 ? py : py + sy + 1;
      const originZ = sz >= 0 ? pz : pz + sz + 1;

      const paletteRaw = reg.BlockStatePalette?.value;
      const statesRaw = reg.BlockStates?.value;
      if (Array.isArray(paletteRaw) && statesRaw instanceof BigInt64Array) {
        const paletteStates = paletteRaw.map((entry) =>
          paletteCompoundToStateString(entry as Record<string, NbtTag>)
        );
        const bitsPerEntry = Math.max(2, Math.ceil(Math.log2(Math.max(2, paletteStates.length))));
        const bitsBig = BigInt(bitsPerEntry);
        const mask = (1n << bitsBig) - 1n;
        const total = absX * absY * absZ;

        for (let idx = 0; idx < total; idx++) {
          const bitIdx = BigInt(idx) * bitsBig;
          const longIdx = Number(bitIdx >> 6n);
          const bitOffset = Number(bitIdx & 63n);
          const low = BigInt.asUintN(64, statesRaw[longIdx] ?? 0n);
          let val = low >> BigInt(bitOffset);
          if (bitOffset + bitsPerEntry > 64 && longIdx + 1 < statesRaw.length) {
            const high = BigInt.asUintN(64, statesRaw[longIdx + 1]);
            val |= high << BigInt(64 - bitOffset);
          }
          const pid = Number(val & mask);
          const stateStr = paletteStates[pid] || 'minecraft:air';
          if (stateStr.startsWith('minecraft:air') || stateStr.startsWith('minecraft:cave_air')) continue;

          const lx = idx % absX;
          const lz = Math.floor(idx / absX) % absZ;
          const ly = Math.floor(idx / (absX * absZ));
          const wx = originX + lx - minX;
          const wy = originY + ly - minY + 1;
          const wz = originZ + lz - minZ;
          if (wx >= 0 && wx < width && wy >= 1 && wy < height && wz >= 0 && wz < depth) {
            setBlockInPlace(world, wx, wy, wz, parseBlockStateString(stateStr));
          }
        }
      }

      if (reg.Entities?.type === TAG_LIST && Array.isArray(reg.Entities.value)) {
        for (const e of reg.Entities.value) {
          if (e && typeof e === 'object') {
            spawnEntityTagIntoWorld(world, e as Record<string, NbtTag>, minX, minY - 1, minZ);
          }
        }
      }
    }
    return evaluateRedstoneNetworkInPlace(world);
  }

  // Case B: Vanilla Minecraft Structure `.nbt` (size + palette + blocks)
  if (
    root.size?.type === TAG_LIST &&
    Array.isArray(root.size.value) &&
    root.palette?.type === TAG_LIST &&
    Array.isArray(root.palette.value) &&
    root.blocks?.type === TAG_LIST &&
    Array.isArray(root.blocks.value)
  ) {
    const srcW = Math.max(1, Number(root.size.value[0] ?? 12));
    const srcH = Math.max(1, Number(root.size.value[1] ?? 6));
    const srcL = Math.max(1, Number(root.size.value[2] ?? 12));
    const width = Math.min(48, Math.max(12, srcW));
    const height = Math.min(32, Math.max(6, srcH + 1));
    const depth = Math.min(48, Math.max(12, srcL));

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
      blocks: Array.from({ length: width * height * depth }, () => createRedstoneBlock('air')),
    };
    for (let z = 0; z < depth; z++) {
      for (let x = 0; x < width; x++) {
        setBlockInPlace(world, x, 0, z, createRedstoneBlock('stone'));
      }
    }

    const paletteStates = root.palette.value.map((entry) =>
      paletteCompoundToStateString(entry as Record<string, NbtTag>)
    );
    for (const blkEntry of root.blocks.value) {
      const comp = blkEntry as Record<string, NbtTag>;
      const posArr = comp.pos?.value;
      const statePid = Number(comp.state?.value ?? 0);
      if (!Array.isArray(posArr) || posArr.length < 3) continue;
      const x = Math.round(Number(posArr[0]));
      const y = Math.round(Number(posArr[1])) + 1;
      const z = Math.round(Number(posArr[2]));
      const stateStr = paletteStates[statePid] || 'minecraft:air';
      if (x >= 0 && x < width && y >= 1 && y < height && z >= 0 && z < depth) {
        if (!stateStr.startsWith('minecraft:air') && !stateStr.startsWith('minecraft:cave_air')) {
          const blk = parseBlockStateString(stateStr);
          const nbtItems = (comp.nbt?.value as Record<string, NbtTag> | undefined)?.Items;
          if (nbtItems?.type === TAG_LIST && Array.isArray(nbtItems.value) && nbtItems.value.length > 0) {
            blk.comparatorFill = Math.min(15, Math.max(1, nbtItems.value.length));
          }
          setBlockInPlace(world, x, y, z, blk);
        }
      }
    }
    if (root.entities?.type === TAG_LIST && Array.isArray(root.entities.value)) {
      for (const entWrap of root.entities.value) {
        const comp = entWrap as Record<string, NbtTag>;
        const entNbt = (comp.nbt?.value as Record<string, NbtTag> | undefined) || comp;
        if (!entNbt.Pos && comp.pos) entNbt.Pos = comp.pos;
        spawnEntityTagIntoWorld(world, entNbt, 0, -1, 0);
      }
    }
    return evaluateRedstoneNetworkInPlace(world);
  }

  const srcW = Math.max(1, Number(root.Width?.value ?? 12));
  const srcH = Math.max(1, Number(root.Height?.value ?? 6));
  const srcL = Math.max(1, Number(root.Length?.value ?? 12));
  const width = Math.min(48, Math.max(12, srcW));
  const height = Math.min(32, Math.max(6, srcH));
  const depth = Math.min(48, Math.max(12, srcL));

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
    blocks: Array.from({ length: width * height * depth }, () => createRedstoneBlock('air')),
  };

  // Fill y=0 base if imported structure sits at y=0 air gaps
  for (let z = 0; z < depth; z++) {
    for (let x = 0; x < width; x++) {
      setBlockInPlace(world, x, 0, z, createRedstoneBlock('stone'));
    }
  }

  // Case 1: Sponge Schematic v2 (Palette + BlockData) or v3 (Blocks: { Palette, Data })
  const blocksCompound =
    (root.Blocks?.type === TAG_COMPOUND ? (root.Blocks.value as Record<string, NbtTag>) : null) || root;
  const paletteTag = blocksCompound.Palette;
  const dataTag = blocksCompound.BlockData || blocksCompound.Data;

  if (paletteTag?.type === TAG_COMPOUND && dataTag?.type === TAG_BYTE_ARRAY) {
    const paletteDict = paletteTag.value as Record<string, NbtTag>;
    const idToState = new Map<number, string>();
    for (const [stateStr, tag] of Object.entries(paletteDict)) {
      idToState.set(Number(tag.value), stateStr);
    }

    const signed = dataTag.value as Int8Array;
    const raw = new Uint8Array(signed.buffer, signed.byteOffset, signed.byteLength);
    let i = 0;
    let blockIndex = 0;
    const maxBlocks = srcW * srcH * srcL;

    while (i < raw.length && blockIndex < maxBlocks) {
      let val = 0;
      let shift = 0;
      while (i < raw.length) {
        const b = raw[i++];
        val |= (b & 0x7f) << shift;
        if ((b & 0x80) === 0) break;
        shift += 7;
      }

      const x = blockIndex % srcW;
      const z = Math.floor(blockIndex / srcW) % srcL;
      const y = Math.floor(blockIndex / (srcW * srcL));
      blockIndex++;

      if (x < width && y < height && z < depth) {
        const stateStr = idToState.get(val) || 'minecraft:air';
        if (!stateStr.startsWith('minecraft:air') && !stateStr.startsWith('minecraft:cave_air') && !stateStr.startsWith('minecraft:void_air')) {
          setBlockInPlace(world, x, y, z, parseBlockStateString(stateStr));
        } else if (y > 0) {
          setBlockInPlace(world, x, y, z, createRedstoneBlock('air'));
        }
      }
    }

    // Parse BlockEntities (container Items -> comparatorFill) & Entities (Minecarts/Crystals/TNT)
    const beList = (blocksCompound.BlockEntities?.value || root.TileEntities?.value) as NbtValue[] | undefined;
    if (Array.isArray(beList)) {
      for (const beRaw of beList) {
        const be = beRaw as Record<string, NbtTag>;
        const pos = be.Pos?.value;
        const itemsTag = be.Items;
        if (pos instanceof Int32Array && pos.length >= 3 && itemsTag?.type === TAG_LIST && Array.isArray(itemsTag.value)) {
          const bx = pos[0];
          const by = pos[1];
          const bz = pos[2];
          if (bx >= 0 && bx < width && by >= 0 && by < height && bz >= 0 && bz < depth && itemsTag.value.length > 0) {
            getBlockAt(world, bx, by, bz).comparatorFill = Math.min(15, Math.max(1, itemsTag.value.length));
          }
        }
      }
    }
    const entList = (root.Entities?.value || blocksCompound.Entities?.value) as NbtValue[] | undefined;
    if (Array.isArray(entList)) {
      const offArr = root.Offset?.value instanceof Int32Array ? root.Offset.value : null;
      const ox = offArr ? offArr[0] : 0;
      const oy = offArr ? offArr[1] : 0;
      const oz = offArr ? offArr[2] : 0;
      for (const e of entList) {
        if (e && typeof e === 'object') spawnEntityTagIntoWorld(world, e as Record<string, NbtTag>, ox, oy, oz);
      }
    }

    return evaluateRedstoneNetworkInPlace(world);
  }

  // Case 2: Legacy MCEdit `.schematic` (Blocks byte array + Data byte array + optional AddBlocks)
  if (root.Blocks?.type === TAG_BYTE_ARRAY) {
    const blocksArr = root.Blocks.value as Int8Array;
    const dataArr = root.Data?.type === TAG_BYTE_ARRAY ? (root.Data.value as Int8Array) : null;
    const addArr = root.AddBlocks?.type === TAG_BYTE_ARRAY ? (root.AddBlocks.value as Int8Array) : null;
    for (let idx = 0; idx < blocksArr.length; idx++) {
      let legacyId = blocksArr[idx] & 0xff;
      if (addArr) {
        const addByte = addArr[idx >> 1] ?? 0;
        const nibble = (idx & 1) === 0 ? addByte & 0x0f : (addByte >> 4) & 0x0f;
        legacyId |= nibble << 8;
      }
      const legacyMeta = dataArr ? dataArr[idx] & 0x0f : 0;
      const x = idx % srcW;
      const z = Math.floor(idx / srcW) % srcL;
      const y = Math.floor(idx / (srcW * srcL));
      if (x >= width || y >= height || z >= depth) continue;
      if (legacyId === 0) {
        if (y > 0) setBlockInPlace(world, x, y, z, createRedstoneBlock('air'));
        continue;
      }
      const mcId = resolveLegacyBlockIdWithMeta(legacyId, legacyMeta);
      const blk = parseBlockStateString(mcId);
      // Map common legacy facing bits for pistons/repeaters/observers/dispensers
      if (blk.type === 'repeater' || blk.type === 'comparator') {
        const dirs: HorizontalFacing[] = ['s', 'w', 'n', 'e'];
        blk.facing = dirs[legacyMeta & 0x3];
        if (blk.type === 'repeater') {
          blk.delay = (((legacyMeta >> 2) & 0x3) + 1) as 1 | 2 | 3 | 4;
          if (legacyId === 94) {
            blk.powered = true;
            blk.power = 15;
          }
        } else if (legacyId === 150 || (legacyMeta & 0x4) !== 0) {
          blk.mode = 'subtract';
        }
      } else if (blk.type === 'piston' || blk.type === 'sticky_piston' || blk.type === 'observer' || blk.type === 'dispenser' || blk.type === 'dropper') {
        const pDirs: RedstoneFacing[] = ['down', 'up', 'n', 's', 'w', 'e'];
        blk.facing = pDirs[legacyMeta & 0x7] || 'n';
      } else if (blk.type === 'powered_rail' || blk.type === 'detector_rail' || blk.type === 'activator_rail' || blk.type === 'rail') {
        const shape = legacyMeta & 0x7;
        blk.facing = shape === 1 || shape === 2 || shape === 3 ? 'e' : 'n';
        if ((legacyMeta & 0x8) !== 0) blk.powered = true;
      }
      setBlockInPlace(world, x, y, z, blk);
    }

    if (root.Entities?.type === TAG_LIST && Array.isArray(root.Entities.value)) {
      for (const e of root.Entities.value) {
        if (e && typeof e === 'object') spawnEntityTagIntoWorld(world, e as Record<string, NbtTag>, 0, 0, 0);
      }
    }
  }

  return evaluateRedstoneNetworkInPlace(world);
}

export function isSchematicFileName(fileName: string): boolean {
  return /\.(schem|schematic|litematic|nbt|mcstructure)$/i.test(fileName.trim());
}

export function worldToCustomRedstoneBlueprint(world: RedstoneWorld): CustomRedstoneBlueprint {
  const blocks: CustomRedstoneBlockSpec[] = [];
  for (let y = 0; y < world.height; y++) {
    for (let z = 0; z < world.depth; z++) {
      for (let x = 0; x < world.width; x++) {
        const b = getBlockAt(world, x, y, z);
        if (b.type === 'air') continue;
        blocks.push({
          x,
          y,
          z,
          type: b.customMinecraftId || BLOCK_META_MAP[b.type]?.minecraftId || b.type,
          facing: b.facing,
          delay: b.delay,
          mode: b.mode,
          powered: b.powered,
          extended: b.extended,
          locked: b.locked,
          open: b.open,
          fluidLevel: b.fluidLevel,
          comparatorFill: b.comparatorFill,
          customMinecraftId: b.customMinecraftId,
          customColor: b.customColor,
        });
      }
    }
  }
  const carts: CustomRedstoneCartSpec[] = world.carts.map((c) => ({
    x: c.x,
    y: c.y,
    z: c.z,
    kind: c.kind,
    count: 1,
  }));
  return {
    width: world.width,
    height: world.height,
    depth: world.depth,
    dimension: world.dimension,
    skipFloorFill: true,
    blocks,
    carts: carts.length > 0 ? carts : undefined,
  };
}

export function summarizeSchematicWorld(world: RedstoneWorld): {
  blockCount: number;
  uniqueTypes: number;
  redstoneCount: number;
  railCount: number;
  cartCount: number;
} {
  let blockCount = 0;
  let redstoneCount = 0;
  let railCount = 0;
  const typeSet = new Set<string>();
  for (let y = 0; y < world.height; y++) {
    for (let z = 0; z < world.depth; z++) {
      for (let x = 0; x < world.width; x++) {
        const b = getBlockAt(world, x, y, z);
        if (b.type === 'air') continue;
        if (y > 0) blockCount++;
        typeSet.add(b.customMinecraftId || b.type);
        const cat = BLOCK_META_MAP[b.type]?.category;
        if (cat === 'power' || cat === 'logic' || cat === 'mechanism' || cat === 'explosive') {
          redstoneCount++;
        } else if (cat === 'rail') {
          railCount++;
        }
      }
    }
  }
  return {
    blockCount: blockCount > 0 ? blockCount : world.width * world.depth,
    uniqueTypes: typeSet.size,
    redstoneCount,
    railCount,
    cartCount: world.carts.length,
  };
}
