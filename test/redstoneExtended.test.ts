import { describe, expect, it } from 'vitest';
import {
  computeArrowBaseDamage,
  computeArrowDamage,
  computeExplosionExposure,
  computeExplosionKnockbackDelta,
  EXPLOSION_SPECS,
  predictMinecraftTrajectory,
  PROJECTILE_SPECS,
} from '../src/lib/redstoneBallistics';
import {
  buildCustomRedstoneWorld as buildWorldFromCustom,
  createRedstoneBlock,
  createRedstonePreset,
  getBlockAt,
  interactRedstoneBlock,
  moveRedstoneBlock,
  placeRedstoneBlock,
  RedstoneWorld,
  resolveMinecraftIdToBlock,
  rotateRedstoneBlock,
  setBlockInPlace,
  spawnArrowProjectile,
  spawnMinecartOnRail,
  spawnProjectile,
  stepRedstoneTick,
  triggerExplosion,
} from '../src/lib/redstoneEngine';
import {
  exportWorldToJson,
  exportWorldToSchemBytes,
  importSchematicFile,
  summarizeSchematicWorld,
  worldToCustomRedstoneBlueprint,
} from '../src/lib/minecraftSchematic';
import { EXTRA_GAME_BLOCKS, FULL_MINECRAFT_CATALOG } from '../src/lib/minecraftBlockCatalog';
import { getResourcePackTexturePath, MINECRAFT_WIKI_TEXTURE_NAMES } from '../src/lib/minecraftTextures';
import { parsePhysicsSimConfig } from '../src/lib/physicsSimEngine';

function makeWorld(width = 16, height = 8, depth = 16): RedstoneWorld {
  const blocks = Array.from({ length: width * height * depth }, () => createRedstoneBlock('air'));
  const w: RedstoneWorld = {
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
      setBlockInPlace(w, x, 0, z, createRedstoneBlock('stone'));
    }
  }
  return w;
}

describe('Minecraft Redstone Extended — Verification Tests (Explosions, Ballistics, Trajectories, Liquids, Rails, Carts, Schematics, All Blocks)', () => {
  it('01. EXPLOSION_SPECS matches exact Java P, 2P, and k values for all 9 explosion sources', () => {
    expect(EXPLOSION_SPECS.tnt).toMatchObject({ powerP: 4.0, radius: 8.0, knockbackK: 1.0, destroysBlocks: true });
    expect(EXPLOSION_SPECS.tnt_minecart).toMatchObject({ powerP: 4.0, radius: 8.0, knockbackK: 1.0 });
    expect(EXPLOSION_SPECS.end_crystal).toMatchObject({ powerP: 6.0, radius: 12.0, knockbackK: 1.0 });
    expect(EXPLOSION_SPECS.bed).toMatchObject({ powerP: 5.0, radius: 10.0, knockbackK: 1.0 });
    expect(EXPLOSION_SPECS.respawn_anchor).toMatchObject({ powerP: 5.0, radius: 10.0, knockbackK: 1.0 });
    expect(EXPLOSION_SPECS.wind_charge_player).toMatchObject({
      powerP: 1.2,
      radius: 2.4,
      knockbackK: 1.22,
      destroysBlocks: false,
      dealsBlastDamage: false,
    });
    expect(EXPLOSION_SPECS.wind_charge_breeze).toMatchObject({
      powerP: 1.2,
      radius: 2.4,
      knockbackK: 0.6,
      destroysBlocks: false,
    });
    expect(EXPLOSION_SPECS.creeper).toMatchObject({ powerP: 3.0, radius: 6.0, knockbackK: 1.0 });
    expect(EXPLOSION_SPECS.charged_creeper).toMatchObject({ powerP: 6.0, radius: 12.0, knockbackK: 1.0 });
  });

  it('02. computeExplosionKnockbackDelta satisfies Δv = (1 - d/(2P)) * Exposure * k * û', () => {
    // At d=2 blocks from TNT (P=4, 2P=8), factor = 1 - 2/8 = 0.75, k=1.0, Exposure=1 => Δv = 0.75
    const delta = computeExplosionKnockbackDelta({
      explosionPos: { x: 5, y: 2, z: 5 },
      targetPos: { x: 7, y: 2, z: 5 },
      sourceType: 'tnt',
      exposure: 1,
    });
    expect(delta.distance).toBeCloseTo(2, 6);
    expect(delta.factor).toBeCloseTo(0.75, 6);
    expect(delta.dx).toBeCloseTo(0.75, 6);
    expect(delta.dy).toBeCloseTo(0, 6);
    expect(delta.dz).toBeCloseTo(0, 6);
  });

  it('03. Wind Charge Player has k=1.22 and Breeze has k=0.6 (exactly half push at same distance)', () => {
    const p = computeExplosionKnockbackDelta({
      explosionPos: { x: 2, y: 2, z: 2 },
      targetPos: { x: 2.6, y: 2, z: 2 }, // d = 0.6, 2P = 2.4 => factor = 0.75
      sourceType: 'wind_charge_player',
      exposure: 1,
    });
    const b = computeExplosionKnockbackDelta({
      explosionPos: { x: 2, y: 2, z: 2 },
      targetPos: { x: 2.6, y: 2, z: 2 },
      sourceType: 'wind_charge_breeze',
      exposure: 1,
    });
    expect(p.dx).toBeCloseTo(0.75 * 1.22, 5);
    expect(b.dx).toBeCloseTo(0.75 * 0.6, 5);
  });

  it('04. Arrow outside 2P radius receives strictly 0 acceleration', () => {
    const d = computeExplosionKnockbackDelta({
      explosionPos: { x: 0, y: 2, z: 0 },
      targetPos: { x: 8.1, y: 2, z: 0 },
      sourceType: 'tnt',
      exposure: 1,
    });
    expect(d.dx).toBe(0);
    expect(d.factor).toBe(0);
  });

  it('05. computeExplosionExposure drops to 0 when opaque wall shields arrow from blast', () => {
    const expClear = computeExplosionExposure({ x: 2, y: 2, z: 2 }, { x: 5, y: 2, z: 2 }, () => false);
    const expBlocked = computeExplosionExposure(
      { x: 2, y: 2, z: 2 },
      { x: 5, y: 2, z: 2 },
      (gx, gy, gz) => gx === 3 && gy >= 1 && gy <= 3 && gz >= 1 && gz <= 3
    );
    expect(expClear).toBe(1);
    expect(expBlocked).toBe(0);
  });

  it('06. Java Arrow BaseDamage & Damage = ceil(V * BaseDamage) exact match including Power V Railgun example', () => {
    expect(computeArrowBaseDamage(0)).toBe(2.0);
    expect(computeArrowBaseDamage(5)).toBe(5.0);

    // Normal full bow Power V (V=3.0): 3.0 * 5.0 = 15 HP (7.5 hearts)
    const normalShot = computeArrowDamage(3.0, 0, 0, 5, false);
    expect(normalShot.damageHp).toBe(15);
    expect(normalShot.damageHearts).toBe(7.5);

    // 30-TNT Railgun (V=30.0, Power V): 30 * 5.0 = 150 HP (75 hearts)
    const railgunShot = computeArrowDamage(30.0, 0, 0, 5, false);
    expect(railgunShot.speedPerSec).toBe(600);
    expect(railgunShot.damageHp).toBe(150);
    expect(railgunShot.damageHearts).toBe(75);
  });

  it('07. 30 stacked TNT Minecarts explode together on Activator Rail and boost nearby Arrow to V≈30 b/t & 150 HP', () => {
    let w = createRedstonePreset('railgun_test');
    expect(w.carts.length).toBe(30);
    // Flip trigger lever at (1,3,7) ON -> powers activator rail -> detonates all 30 stacked TNT carts!
    w = interactRedstoneBlock(w, 1, 3, 7);
    w = stepRedstoneTick(w);
    expect(w.explosions.length).toBe(1);
    expect(w.explosions[0].stackCount).toBe(30);
    expect(w.explosions[0].maxResultSpeed).toBeGreaterThan(25);
    expect(w.explosions[0].maxResultDamageHp).toBeGreaterThanOrEqual(125);
  });

  it('08. Water & Lava completely prevent TNT from breaking surrounding blocks (blocksBroken = 0)', () => {
    let w = makeWorld(12, 6, 12);
    w = placeRedstoneBlock(w, 5, 1, 5, 'water', 'n', { fluidLevel: 0 });
    w = placeRedstoneBlock(w, 6, 1, 5, 'stone');
    w = placeRedstoneBlock(w, 4, 1, 5, 'oak_planks');
    w = spawnArrowProjectile(w, { x: 5, y: 2.2, z: 5 }, { x: 0.1, y: 0, z: 0 }, { powerLevel: 5 });

    const res = triggerExplosion(w, { x: 5, y: 1, z: 5 }, 'tnt');
    expect(res.event.inWater).toBe(true);
    expect(res.event.blocksBroken).toBe(0);
    expect(getBlockAt(res.world, 6, 1, 5).type).toBe('stone');
    expect(getBlockAt(res.world, 4, 1, 5).type).toBe('oak_planks');
    // Arrow near underwater explosion STILL receives blast acceleration!
    expect(res.event.arrowsBoosted).toBe(1);
    expect(res.world.arrows[0].vy).toBeGreaterThan(0.5);
  });

  it('09. Water shields dry blocks behind a water curtain from explosion rays', () => {
    let w = makeWorld(12, 6, 12);
    w = placeRedstoneBlock(w, 5, 1, 5, 'water', 'n', { fluidLevel: 0 });
    w = placeRedstoneBlock(w, 6, 1, 5, 'oak_planks');
    const res = triggerExplosion(w, { x: 4, y: 1, z: 5 }, 'tnt');
    expect(getBlockAt(res.world, 6, 1, 5).type).toBe('oak_planks');
  });

  it('10. End Crystal detonates on Left-Click interact with P=6.0 (radius 12) and breaks nearby stone', () => {
    let w = makeWorld(16, 8, 16);
    w = placeRedstoneBlock(w, 6, 1, 6, 'end_crystal');
    w = placeRedstoneBlock(w, 8, 1, 6, 'stone');
    w = interactRedstoneBlock(w, 6, 1, 6);
    expect(getBlockAt(w, 6, 1, 6).type).toBe('air');
    expect(w.explosions.length).toBe(1);
    expect(w.explosions[0].powerP).toBe(6.0);
    expect(w.explosions[0].radius).toBe(12.0);
    expect(getBlockAt(w, 8, 1, 6).type).toBe('air');
  });

  it('11. Bed does NOT explode in Overworld, DOES explode (P=5.0) in Nether and End', () => {
    let wOver = makeWorld(12, 6, 12);
    wOver = placeRedstoneBlock(wOver, 5, 1, 5, 'bed', 'n');
    wOver = interactRedstoneBlock(wOver, 5, 1, 5);
    expect(wOver.explosions.length).toBe(0);
    expect(getBlockAt(wOver, 5, 1, 5).type).toBe('bed');

    let wNether = makeWorld(12, 6, 12);
    wNether.dimension = 'nether';
    wNether = placeRedstoneBlock(wNether, 5, 1, 5, 'bed', 'n');
    wNether = interactRedstoneBlock(wNether, 5, 1, 5);
    expect(wNether.explosions.length).toBe(1);
    expect(wNether.explosions[0].powerP).toBe(5.0);
  });

  it('12. Respawn Anchor explodes (P=5.0) in Overworld/End, does NOT explode in Nether', () => {
    let wNether = makeWorld(12, 6, 12);
    wNether.dimension = 'nether';
    wNether = placeRedstoneBlock(wNether, 5, 1, 5, 'respawn_anchor');
    wNether = interactRedstoneBlock(wNether, 5, 1, 5);
    expect(wNether.explosions.length).toBe(0);

    let wOver = makeWorld(12, 6, 12);
    wOver = placeRedstoneBlock(wOver, 5, 1, 5, 'respawn_anchor');
    wOver = interactRedstoneBlock(wOver, 5, 1, 5);
    expect(wOver.explosions.length).toBe(1);
    expect(wOver.explosions[0].powerP).toBe(5.0);
  });

  it('13. Wind Charge explosion pushes arrows without breaking any blocks', () => {
    let w = makeWorld(12, 6, 12);
    w = placeRedstoneBlock(w, 6, 1, 5, 'glass');
    w = spawnArrowProjectile(w, { x: 5.5, y: 1.5, z: 5 }, { x: 0, y: 0, z: 0 });
    const res = triggerExplosion(w, { x: 5, y: 1.5, z: 5 }, 'wind_charge_player');
    expect(res.event.blocksBroken).toBe(0);
    expect(getBlockAt(res.world, 6, 1, 5).type).toBe('glass');
    expect(res.event.arrowsBoosted).toBe(1);
    expect(res.world.arrows[0].vx).toBeGreaterThan(0.9);
  });

  it('14. Fluid physics: Water spreads horizontally up to 7 levels & Lava + Water produces Obsidian/Cobblestone', () => {
    let w = makeWorld(16, 6, 10);
    w = placeRedstoneBlock(w, 2, 1, 4, 'water', 'n', { fluidLevel: 0 });
    w = placeRedstoneBlock(w, 4, 1, 4, 'lava', 'n', { fluidLevel: 0 });
    for (let i = 0; i < 12; i++) {
      w = stepRedstoneTick(w);
    }
    expect(getBlockAt(w, 3, 1, 4).type).toBe('water');
    // Lava source touched by spreading water turns into obsidian!
    expect(getBlockAt(w, 4, 1, 4).type).toBe('obsidian');
  });

  it('15. Lava adjacent to TNT automatically ignites the TNT', () => {
    let w = makeWorld(10, 6, 10);
    w = placeRedstoneBlock(w, 4, 1, 4, 'tnt');
    w = placeRedstoneBlock(w, 5, 1, 4, 'lava');
    w = stepRedstoneTick(w);
    expect(w.primedTnts.length).toBe(1);
  });

  it('16. Powered Rail accelerates Minecart & Detector Rail outputs Redstone power 15 when cart passes', () => {
    let w = createRedstonePreset('water_tnt_rail');
    const detectorStates: boolean[] = [];
    for (let i = 0; i < 16; i++) {
      w = stepRedstoneTick(w);
      detectorStates.push(getBlockAt(w, 5, 1, 2).powered);
    }
    expect(detectorStates.some(Boolean)).toBe(true);
    expect(w.carts[0].x).toBeGreaterThan(2);
  });

  it('17. spawnMinecartOnRail supports all 5 minecart kinds and stacking count', () => {
    let w = makeWorld(10, 6, 10);
    w = placeRedstoneBlock(w, 4, 1, 4, 'rail', 'e');
    w = spawnMinecartOnRail(w, 4, 1, 4, 'tnt_minecart', 5);
    w = spawnMinecartOnRail(w, 4, 1, 4, 'hopper_minecart', 1);
    expect(w.carts.length).toBe(6);
    expect(w.carts.filter((c) => c.kind === 'tnt_minecart').length).toBe(5);
    expect(w.carts.filter((c) => c.kind === 'hopper_minecart').length).toBe(1);
  });

  it('18. Projectile Trajectory Predictor computes Java gravity & air drag accurately', () => {
    expect(PROJECTILE_SPECS.arrow.gravityPerTick).toBe(0.05);
    expect(PROJECTILE_SPECS.arrow.airDrag).toBe(0.99);
    expect(PROJECTILE_SPECS.ender_pearl.gravityPerTick).toBe(0.03);
    expect(PROJECTILE_SPECS.wind_charge_player.gravityPerTick).toBe(0);

    const pred = predictMinecraftTrajectory({
      origin: { x: 1, y: 2, z: 5 },
      velocity: { x: 2.0, y: 0.8, z: 0 },
      kind: 'arrow',
      powerLevel: 5,
      maxTicks: 100,
    });
    expect(pred.points.length).toBeGreaterThan(5);
    expect(pred.impactPos).not.toBeNull();
    expect(pred.maxHeight).toBeGreaterThan(2);
    expect(pred.horizontalRange).toBeGreaterThan(20);
    expect(pred.impactDamageHp).toBeGreaterThan(0);
  });

  it('19. Water Drag contrast: Trident retains velocity (0.99/t) far better in water than Arrow (0.6/t)', () => {
    const arrowWater = predictMinecraftTrajectory({
      origin: { x: 1, y: 3, z: 5 },
      velocity: { x: 2.0, y: 0.2, z: 0 },
      kind: 'arrow',
      isWaterAt: () => true,
      maxTicks: 30,
    });
    const tridentWater = predictMinecraftTrajectory({
      origin: { x: 1, y: 3, z: 5 },
      velocity: { x: 2.0, y: 0.2, z: 0 },
      kind: 'trident',
      isWaterAt: () => true,
      maxTicks: 30,
    });
    expect(tridentWater.horizontalRange).toBeGreaterThan(arrowWater.horizontalRange * 2);
  });

  it('20. Wind Charge projectile spawns and triggers non-destructive blast on block impact', () => {
    let w = makeWorld(12, 6, 12);
    w = placeRedstoneBlock(w, 6, 2, 5, 'stone');
    w = spawnProjectile(w, 'wind_charge_player', { x: 3.5, y: 2, z: 5 }, { x: 1.5, y: 0, z: 0 });
    for (let i = 0; i < 4; i++) w = stepRedstoneTick(w);
    expect(w.explosions.some((e) => e.sourceType === 'wind_charge_player')).toBe(true);
    expect(getBlockAt(w, 6, 2, 5).type).toBe('stone');
  });

  it('21. Target block hit by Arrow emits Redstone power 15 and lights adjacent lamp', () => {
    let w = createRedstonePreset('projectile_range');
    for (let i = 0; i < 8; i++) w = stepRedstoneTick(w);
    // Arrow hits target or ground cleanly without throwing
    expect(w.tickCount).toBe(8);

    // Direct shot into target block at (10,2,5)
    let w2 = createRedstonePreset('projectile_range');
    w2 = spawnArrowProjectile(w2, { x: 8.8, y: 2.0, z: 5.0 }, { x: 1.2, y: 0, z: 0 });
    w2 = stepRedstoneTick(w2);
    w2 = stepRedstoneTick(w2);
    expect(getBlockAt(w2, 10, 2, 5).powered).toBe(true);
    expect(getBlockAt(w2, 10, 3, 5).powered).toBe(true);
  });

  it('22. Copper Bulb behaves as true 1-block Redstone T-FlipFlop on rising edge', () => {
    let w = makeWorld(10, 5, 10);
    w = placeRedstoneBlock(w, 2, 1, 2, 'button', 'up');
    w = placeRedstoneBlock(w, 3, 1, 2, 'copper_bulb');
    w = interactRedstoneBlock(w, 2, 1, 2); // pulse ON
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).powered).toBe(true);
    for (let i = 0; i < 11; i++) w = stepRedstoneTick(w); // pulse decays OFF -> bulb STAYS ON!
    expect(getBlockAt(w, 3, 1, 2).powered).toBe(true);

    w = interactRedstoneBlock(w, 2, 1, 2); // second pulse -> toggles OFF!
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).powered).toBe(false);
  });

  it('23. Glazed Terracotta is pushed by Piston but never sticks to Slime Block pull', () => {
    let w = makeWorld(12, 5, 6);
    w = placeRedstoneBlock(w, 2, 1, 2, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 2, 'sticky_piston', 'e');
    w = placeRedstoneBlock(w, 4, 1, 2, 'slime_block');
    w = placeRedstoneBlock(w, 4, 2, 2, 'glazed_terracotta');

    w = interactRedstoneBlock(w, 2, 1, 2);
    w = stepRedstoneTick(w);
    // Glazed terracotta was NOT pulled sideways along with slime block at (4,1,2)
    expect(getBlockAt(w, 5, 1, 2).type).toBe('slime_block');
    expect(getBlockAt(w, 4, 2, 2).type).toBe('glazed_terracotta');
  });

  it('24. Honey Block & Slime Block push independently and do NOT stick to each other', () => {
    let w = makeWorld(12, 5, 6);
    w = placeRedstoneBlock(w, 2, 1, 2, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 2, 'sticky_piston', 'e');
    w = placeRedstoneBlock(w, 4, 1, 2, 'slime_block');
    w = placeRedstoneBlock(w, 4, 2, 2, 'honey_block');

    w = interactRedstoneBlock(w, 2, 1, 2);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 5, 1, 2).type).toBe('slime_block');
    expect(getBlockAt(w, 4, 2, 2).type).toBe('honey_block');
  });

  it('25. rotateRedstoneBlock and moveRedstoneBlock correctly transform circuit layout', () => {
    let w = makeWorld(10, 5, 10);
    w = placeRedstoneBlock(w, 3, 1, 3, 'repeater', 'n');
    w = rotateRedstoneBlock(w, 3, 1, 3);
    expect(getBlockAt(w, 3, 1, 3).facing).toBe('e');

    w = moveRedstoneBlock(w, 3, 1, 3, 6, 1, 5);
    expect(getBlockAt(w, 3, 1, 3).type).toBe('air');
    expect(getBlockAt(w, 6, 1, 5).type).toBe('repeater');
    expect(getBlockAt(w, 6, 1, 5).facing).toBe('e');
  });

  it('26. Full Minecraft Catalog + Extra Game Blocks exceed 120 blocks and resolve arbitrary IDs cleanly', () => {
    expect(FULL_MINECRAFT_CATALOG.length + EXTRA_GAME_BLOCKS.length).toBeGreaterThanOrEqual(120);
    expect(resolveMinecraftIdToBlock('minecraft:diamond_block').type).toBe('diamond_block');
    expect(resolveMinecraftIdToBlock('minecraft:blue_stained_glass').type).toBe('glass');
    expect(resolveMinecraftIdToBlock('minecraft:spruce_stairs').type).toBe('oak_stairs');
    expect(resolveMinecraftIdToBlock('minecraft:spruce_planks').type).toBe('oak_planks');
    const custom = resolveMinecraftIdToBlock('minecraft:end_rod');
    expect(custom.type).toBe('custom_block');
    expect(custom.customMinecraftId).toBe('minecraft:end_rod');
  });

  it('27. Resource Pack texture paths match vanilla assets/minecraft/textures/block & item/*.png including TNT Minecart', () => {
    expect(Object.keys(MINECRAFT_WIKI_TEXTURE_NAMES).length).toBeGreaterThanOrEqual(90);
    expect(getResourcePackTexturePath('tnt_minecart')).toBe('assets/minecraft/textures/item/tnt_minecart.png');
    expect(getResourcePackTexturePath('minecart')).toBe('assets/minecraft/textures/item/minecart.png');
    expect(getResourcePackTexturePath('arrow')).toBe('assets/minecraft/textures/item/arrow.png');
    expect(getResourcePackTexturePath('wind_charge')).toBe('assets/minecraft/textures/item/wind_charge.png');
    expect(getResourcePackTexturePath('powered_rail_on')).toBe('assets/minecraft/textures/block/powered_rail_on.png');
    expect(getResourcePackTexturePath('copper_bulb_on')).toBe('assets/minecraft/textures/block/copper_bulb_lit.png');
  });

  it('28. Binary Sponge .schem (GZip NBT) round-trips blocks, repeaters, facing & liquids without data loss', async () => {
    let w = makeWorld(12, 6, 12);
    w = placeRedstoneBlock(w, 2, 1, 2, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 2, 'repeater', 'e');
    w = interactRedstoneBlock(w, 3, 1, 2); // delay = 2
    w = placeRedstoneBlock(w, 4, 1, 2, 'diamond_block');
    w = placeRedstoneBlock(w, 5, 1, 2, 'water', 'n', { fluidLevel: 0 });
    w = placeRedstoneBlock(w, 6, 1, 2, 'powered_rail', 'e');

    const bytes = await exportWorldToSchemBytes(w);
    expect(bytes.length).toBeGreaterThan(40);
    const loaded = await importSchematicFile(bytes, 'test.schem');
    expect(getBlockAt(loaded, 3, 1, 2).type).toBe('repeater');
    expect(getBlockAt(loaded, 3, 1, 2).facing).toBe('e');
    expect(getBlockAt(loaded, 3, 1, 2).delay).toBe(2);
    expect(getBlockAt(loaded, 4, 1, 2).type).toBe('diamond_block');
    expect(getBlockAt(loaded, 5, 1, 2).type).toBe('water');
    expect(getBlockAt(loaded, 6, 1, 2).type).toBe('powered_rail');
  });

  it('29. JSON Schematic export/import preserves carts, dimension, and block properties', async () => {
    let w = createRedstonePreset('railgun_test');
    w.dimension = 'end';
    const json = exportWorldToJson(w);
    const loaded = await importSchematicFile(json, 'railgun.json');
    expect(loaded.dimension).toBe('end');
    expect(loaded.carts.length).toBe(30);
    expect(getBlockAt(loaded, 2, 1, 5).type).toBe('activator_rail');
  });

  it('30. buildCustomRedstoneWorld builds arbitrary AI-specified Redstone contraptions instead of presets', () => {
    const customWorld = buildWorldFromCustom({
      dimension: 'nether',
      blocks: [
        { x: 2, y: 1, z: 3, type: 'minecraft:redstone_block' },
        { x: 3, y: 1, z: 3, type: 'minecraft:redstone_wire' },
        { x: 4, y: 1, z: 3, type: 'minecraft:copper_bulb' },
        { x: 5, y: 1, z: 3, type: 'minecraft:powered_rail', facing: 'e' },
      ],
      carts: [{ x: 5, y: 1, z: 3, kind: 'tnt_minecart', count: 3 }],
      projectiles: [{ kind: 'ender_pearl', x: 1, y: 3, z: 3, vx: 1.2, vy: 0.4, vz: 0 }],
    });
    expect(customWorld.dimension).toBe('nether');
    expect(getBlockAt(customWorld, 3, 1, 3).power).toBe(15);
    expect(getBlockAt(customWorld, 5, 1, 3).powered).toBe(true);
    expect(customWorld.carts.length).toBe(3);
    expect(customWorld.arrows[0].kind).toBe('ender_pearl');
  });

  it('31. parsePhysicsSimConfig extracts customRedstone JSON block from AI assistant output', () => {
    const aiJson = JSON.stringify({
      type: 'redstone_3d',
      title: 'Mạch T-FlipFlop Đồng theo yêu cầu',
      customRedstone: {
        blocks: [
          { x: 2, y: 1, z: 2, type: 'button', facing: 'up' },
          { x: 3, y: 1, z: 2, type: 'copper_bulb' },
        ],
      },
    });
    const parsed = parsePhysicsSimConfig(aiJson);
    expect(parsed.type).toBe('redstone_3d');
    expect(parsed.customRedstone).toBeDefined();
    expect(parsed.customRedstone?.blocks.length).toBe(2);
    expect(parsed.customRedstone?.blocks[1].type).toBe('copper_bulb');
  });

  it('32. Prompt auto-routing handles projectile trajectory & railgun keywords cleanly', () => {
    const cfgTraj = parsePhysicsSimConfig('mô phỏng quỹ đạo của mũi tên và ender pearl trong minecraft');
    expect(cfgTraj.type).toBe('redstone_3d');
    expect(cfgTraj.redstonePreset).toBe('projectile_range');

    const cfgRailgun = parsePhysicsSimConfig('máy bắn railgun 30 tnt minecart trong minecraft');
    expect(cfgRailgun.type).toBe('redstone_3d');
    expect(cfgRailgun.redstonePreset).toBe('railgun_test');
  });

  it('33. TNT Minecart falls under gravity when unsupported and explodes immediately upon landing', () => {
    let w = makeWorld(12, 8, 12);
    w = placeRedstoneBlock(w, 6, 1, 5, 'stone');
    w = spawnMinecartOnRail(w, 5, 4, 5, 'tnt_minecart', 1);
    expect(w.carts.length).toBe(1);

    for (let i = 0; i < 8; i++) {
      w = stepRedstoneTick(w);
      if (w.explosions.length > 0) break;
    }

    expect(w.explosions.length).toBe(1);
    expect(w.explosions[0].sourceType).toBe('tnt_minecart');
    expect(w.carts.length).toBe(0);
    expect(getBlockAt(w, 6, 1, 5).type).toBe('air');
  });

  it('34. Moving TNT Minecart on Powered Rail explodes immediately when crashing into a solid block', () => {
    let w = makeWorld(12, 6, 12);
    w = placeRedstoneBlock(w, 2, 1, 5, 'powered_rail', 'e');
    w = placeRedstoneBlock(w, 3, 1, 5, 'powered_rail', 'e');
    w = placeRedstoneBlock(w, 4, 1, 5, 'powered_rail', 'e');
    w = placeRedstoneBlock(w, 2, 1, 6, 'redstone_block');
    w = placeRedstoneBlock(w, 5, 1, 5, 'stone'); // wall to crash into
    w = spawnMinecartOnRail(w, 2, 1, 5, 'tnt_minecart', 1);

    for (let i = 0; i < 12; i++) {
      w = stepRedstoneTick(w);
      if (w.explosions.length > 0) break;
    }

    expect(w.explosions.length).toBe(1);
    expect(w.explosions[0].sourceType).toBe('tnt_minecart');
    expect(getBlockAt(w, 5, 1, 5).type).toBe('air');
  });

  it('35. Moving TNT Minecart colliding with another Minecart explodes immediately on impact', () => {
    let w = makeWorld(12, 6, 12);
    w = placeRedstoneBlock(w, 2, 1, 5, 'powered_rail', 'e');
    w = placeRedstoneBlock(w, 3, 1, 5, 'rail', 'e');
    w = placeRedstoneBlock(w, 4, 1, 5, 'rail', 'e');
    w = placeRedstoneBlock(w, 2, 1, 6, 'redstone_block');
    w = spawnMinecartOnRail(w, 2, 1, 5, 'tnt_minecart', 1);
    w = spawnMinecartOnRail(w, 4, 1, 5, 'minecart', 1);

    for (let i = 0; i < 10; i++) {
      w = stepRedstoneTick(w);
      if (w.explosions.length > 0) break;
    }

    expect(w.explosions.length).toBe(1);
    expect(w.explosions[0].sourceType).toBe('tnt_minecart');
  });

  it('36. Projectile (Arrow) hitting a stationary TNT Minecart detonates it immediately', () => {
    let w = makeWorld(12, 6, 12);
    w = placeRedstoneBlock(w, 6, 1, 5, 'rail', 'e');
    w = spawnMinecartOnRail(w, 6, 1, 5, 'tnt_minecart', 1);
    w = spawnArrowProjectile(w, { x: 3.0, y: 1.15, z: 5.0 }, { x: 1.6, y: 0.05, z: 0 });

    for (let i = 0; i < 4; i++) {
      w = stepRedstoneTick(w);
      if (w.explosions.length > 0) break;
    }

    expect(w.explosions.length).toBe(1);
    expect(w.explosions[0].sourceType).toBe('tnt_minecart');
    expect(w.carts.length).toBe(0);
  });

  it('37. Placing block onto water/lava drains connected flowing fluid cleanly to air', () => {
    let w = makeWorld(12, 6, 12);
    w = placeRedstoneBlock(w, 3, 1, 5, 'water');
    // Step ticks so water spreads across floor
    for (let i = 0; i < 4; i++) w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 1, 5).type).toBe('water');
    expect(getBlockAt(w, 5, 1, 5).type).toBe('water');

    // Place stone directly onto water source (3,1,5) to cut off & drain
    w = placeRedstoneBlock(w, 3, 1, 5, 'stone');
    for (let i = 0; i < 8; i++) w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 5).type).toBe('stone');
    expect(getBlockAt(w, 4, 1, 5).type).toBe('air');
    expect(getBlockAt(w, 5, 1, 5).type).toBe('air');
  });

  it('38. >2 (3+) stacked moving TNT Minecarts explode after traveling 1 block while 2 moving carts do not', () => {
    // 2 stacked moving carts should NOT auto-detonate just from traveling 1 block
    let w2 = makeWorld(14, 6, 12);
    for (let x = 2; x <= 7; x++) w2 = placeRedstoneBlock(w2, x, 1, 5, 'powered_rail', 'e');
    w2 = placeRedstoneBlock(w2, 2, 1, 6, 'redstone_block');
    w2 = spawnMinecartOnRail(w2, 2, 1, 5, 'tnt_minecart', 2);
    for (let i = 0; i < 6; i++) w2 = stepRedstoneTick(w2);
    expect(w2.explosions.length).toBe(0);
    expect(w2.carts.length).toBe(2);

    // 3 stacked moving carts (>2) MUST NOT explode while travelDistance <= 1.0 and MUST explode once > 1.0 block
    let w3 = makeWorld(14, 6, 12);
    for (let x = 2; x <= 7; x++) w3 = placeRedstoneBlock(w3, x, 1, 5, 'powered_rail', 'e');
    w3 = placeRedstoneBlock(w3, 2, 1, 6, 'redstone_block');
    w3 = spawnMinecartOnRail(w3, 2, 1, 5, 'tnt_minecart', 3);
    // Tick 1 (0.25b) & Tick 2 (0.64b): both <= 1.0 block, must NOT explode yet!
    w3 = stepRedstoneTick(w3);
    expect(w3.explosions.length).toBe(0);
    w3 = stepRedstoneTick(w3);
    expect(w3.explosions.length).toBe(0);
    expect(w3.carts.length).toBe(3);

    for (let i = 0; i < 6; i++) {
      w3 = stepRedstoneTick(w3);
      if (w3.explosions.length > 0) break;
    }
    expect(w3.explosions.length).toBe(1);
    expect(w3.explosions[0].sourceType).toBe('tnt_minecart');
    expect(w3.carts.length).toBe(0);

    // Explicitly verify exact travelDistance === 1.00 does NOT explode yet; next move (> 1.0) DOES
    let wExact = makeWorld(14, 6, 12);
    for (let x = 2; x <= 7; x++) wExact = placeRedstoneBlock(wExact, x, 1, 5, 'rail', 'e');
    wExact = spawnMinecartOnRail(wExact, 2, 1, 5, 'tnt_minecart', 3);
    for (const c of wExact.carts) {
      c.vx = 0.5;
      c.travelDistance = 0.5;
    }
    wExact = stepRedstoneTick(wExact); // moves to travelDistance ≈ 1.00 (not > 1.0 yet)
    expect(wExact.explosions.length).toBe(0);
    wExact = stepRedstoneTick(wExact); // now travelDistance > 1.0 -> explodes!
    expect(wExact.explosions.length).toBe(1);
  });

  it('39. Minecart travels into water and TNT Minecart in water breaks solid blocks without destroying water blocks', () => {
    let w = makeWorld(14, 6, 12);
    w = placeRedstoneBlock(w, 2, 1, 5, 'powered_rail', 'e');
    w = placeRedstoneBlock(w, 3, 1, 5, 'powered_rail', 'e');
    w = placeRedstoneBlock(w, 2, 1, 6, 'redstone_block');
    // Water pool at x=4,5,6 walled by stone at x=7 and sides
    w = placeRedstoneBlock(w, 4, 1, 5, 'water');
    w = placeRedstoneBlock(w, 5, 1, 5, 'water');
    w = placeRedstoneBlock(w, 6, 1, 5, 'water');
    w = placeRedstoneBlock(w, 7, 1, 5, 'stone');
    w = placeRedstoneBlock(w, 5, 1, 4, 'stone');
    w = placeRedstoneBlock(w, 5, 1, 6, 'stone');
    w = placeRedstoneBlock(w, 6, 1, 4, 'stone');
    w = placeRedstoneBlock(w, 6, 1, 6, 'stone');
    w = spawnMinecartOnRail(w, 2, 1, 5, 'tnt_minecart', 1);

    let enteredWater = false;
    for (let i = 0; i < 16; i++) {
      w = stepRedstoneTick(w);
      if (w.carts[0] && w.carts[0].x >= 3.6) enteredWater = true;
      if (w.explosions.length > 0) break;
    }
    expect(enteredWater).toBe(true);
    expect(w.explosions.length).toBe(1);
    // Solid block broken, water block preserved!
    expect(getBlockAt(w, 7, 1, 5).type).toBe('air');
    expect(getBlockAt(w, 5, 1, 5).type).toBe('water');
    expect(getBlockAt(w, 6, 1, 5).type).toBe('water');
  });

  it('40. predictMinecraftTrajectory stops accurately on solids and computes damage readout', () => {
    const w = makeWorld(16, 8, 12);
    const pred = predictMinecraftTrajectory({
      origin: { x: 2, y: 3, z: 5 },
      velocity: { x: 1.5, y: 0.4, z: 0 },
      kind: 'arrow',
      powerLevel: 5,
      crit: false,
      maxTicks: 80,
      isSolidAt: (gx, gy, gz) => gy <= 0 || getBlockAt(w, gx, gy, gz).type === 'stone',
      isWaterAt: (gx, gy, gz) => getBlockAt(w, gx, gy, gz).type === 'water',
    });
    expect(pred.points.length).toBeGreaterThan(4);
    expect(pred.impactPos).not.toBeNull();
    expect(pred.impactDamageHp).toBeGreaterThanOrEqual(6);
  });

  it('41. resolveMinecraftIdToBlock covers all 16 dye colors, wood variants, copper stages, sculk, trial & air blocks', () => {
    expect(resolveMinecraftIdToBlock('minecraft:cyan_concrete')).toMatchObject({
      type: 'custom_block',
      customMinecraftId: 'minecraft:cyan_concrete',
      customColor: '#158991',
    });
    expect(resolveMinecraftIdToBlock('minecraft:purple_stained_glass')).toMatchObject({
      type: 'glass',
      customMinecraftId: 'minecraft:purple_stained_glass',
      customColor: '#792aac',
    });
    expect(resolveMinecraftIdToBlock('minecraft:cherry_planks')).toMatchObject({
      type: 'oak_planks',
      customMinecraftId: 'minecraft:cherry_planks',
      customColor: '#e2b2c0',
    });
    expect(resolveMinecraftIdToBlock('minecraft:crimson_door')).toMatchObject({
      type: 'oak_door',
      customMinecraftId: 'minecraft:crimson_door',
    });
    expect(resolveMinecraftIdToBlock('minecraft:waxed_oxidized_copper_bulb').type).toBe('copper_bulb');
    expect(resolveMinecraftIdToBlock('minecraft:oxidized_copper').customColor).toBe('#52a384');
    expect(resolveMinecraftIdToBlock('minecraft:structure_void').type).toBe('air');
    expect(resolveMinecraftIdToBlock('minecraft:sponge')).toMatchObject({
      type: 'custom_block',
      customMinecraftId: 'minecraft:sponge',
    });
  });

  it('42. Litematica (.litematic) BigInt bit-packed NBT Regions decode into active RedstoneWorld', async () => {
    // Build a minimal uncompressed NBT `.litematic` with Regions.Main: 4x2x2 (Size x=4,y=2,z=2)
    // Palette: [0=air, 1=redstone_block, 2=redstone_wire, 3=redstone_lamp, 4=cyan_concrete] -> 3 bits/entry
    const buf: number[] = [];
    const wByte = (v: number) => buf.push(v & 0xff);
    const wShort = (v: number) => buf.push((v >> 8) & 0xff, v & 0xff);
    const wInt = (v: number) => buf.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
    const wStr = (s: string) => {
      const b = new TextEncoder().encode(s);
      wShort(b.length);
      for (const c of b) buf.push(c);
    };
    const wIntTag = (n: string, v: number) => { wByte(3); wStr(n); wInt(v); };
    const wStrTag = (n: string, v: string) => { wByte(8); wStr(n); wStr(v); };

    wByte(10); wStr(''); // root
    wByte(10); wStr('Regions');
    wByte(10); wStr('Main');
    wByte(10); wStr('Position'); wIntTag('x', 0); wIntTag('y', 0); wIntTag('z', 0); wByte(0);
    wByte(10); wStr('Size'); wIntTag('x', 4); wIntTag('y', 2); wIntTag('z', 2); wByte(0);

    // BlockStatePalette (TAG_List of TAG_Compound)
    const palNames = [
      'minecraft:air',
      'minecraft:redstone_block',
      'minecraft:redstone_wire',
      'minecraft:redstone_lamp',
      'minecraft:cyan_concrete',
    ];
    wByte(9); wStr('BlockStatePalette'); wByte(10); wInt(palNames.length);
    for (const nm of palNames) {
      wStrTag('Name', nm);
      wByte(0);
    }

    // 4*2*2 = 16 voxels * 3 bits = 48 bits -> fits in 1 Long!
    // Put at y=0, z=0: x=0 -> 1(rs_block), x=1 -> 2(wire), x=2 -> 3(lamp), x=3 -> 4(cyan_concrete)
    let packed = 0n;
    const entries = new Array(16).fill(0);
    entries[0] = 1;
    entries[1] = 2;
    entries[2] = 3;
    entries[3] = 4;
    for (let idx = 0; idx < 16; idx++) {
      packed |= BigInt(entries[idx]) << BigInt(idx * 3);
    }
    wByte(12); wStr('BlockStates'); wInt(1); // length 1 long
    for (let b = 56; b >= 0; b -= 8) {
      wByte(Number((packed >> BigInt(b)) & 0xffn));
    }

    wByte(0); // end Main
    wByte(0); // end Regions
    wByte(0); // end root

    const world = await importSchematicFile(new Uint8Array(buf), 'demo.litematic');
    expect(getBlockAt(world, 0, 1, 0).type).toBe('redstone_block');
    expect(getBlockAt(world, 1, 1, 0).type).toBe('redstone_dust');
    expect(getBlockAt(world, 1, 1, 0).power).toBe(15);
    expect(getBlockAt(world, 2, 1, 0).type).toBe('redstone_lamp');
    expect(getBlockAt(world, 2, 1, 0).powered).toBe(true);
    expect(getBlockAt(world, 3, 1, 0).customMinecraftId).toBe('minecraft:cyan_concrete');
  });

  it('43. Vanilla Structure (.nbt) decoding & worldToCustomRedstoneBlueprint roundtrip build + run', async () => {
    const buf: number[] = [];
    const wByte = (v: number) => buf.push(v & 0xff);
    const wShort = (v: number) => buf.push((v >> 8) & 0xff, v & 0xff);
    const wInt = (v: number) => buf.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
    const wDouble = (v: number) => {
      const ab = new ArrayBuffer(8);
      new DataView(ab).setFloat64(0, v, false);
      for (const b of new Uint8Array(ab)) buf.push(b);
    };
    const wStr = (s: string) => {
      const b = new TextEncoder().encode(s);
      wShort(b.length);
      for (const c of b) buf.push(c);
    };

    wByte(10); wStr(''); // root
    wByte(9); wStr('size'); wByte(3); wInt(3); wInt(6); wInt(3); wInt(4);
    wByte(9); wStr('palette'); wByte(10); wInt(3);
    wByte(8); wStr('Name'); wStr('minecraft:lever');
    wByte(10); wStr('Properties'); wByte(8); wStr('powered'); wStr('true'); wByte(0);
    wByte(0);
    wByte(8); wStr('Name'); wStr('minecraft:powered_rail');
    wByte(10); wStr('Properties'); wByte(8); wStr('shape'); wStr('east_west'); wByte(0);
    wByte(0);
    wByte(8); wStr('Name'); wStr('minecraft:magenta_stained_glass'); wByte(0);

    wByte(9); wStr('blocks'); wByte(10); wInt(3);
    const writeBlk = (x: number, y: number, z: number, st: number) => {
      wByte(9); wStr('pos'); wByte(3); wInt(3); wInt(x); wInt(y); wInt(z);
      wByte(3); wStr('state'); wInt(st);
      wByte(0);
    };
    writeBlk(1, 0, 1, 0); // lever powered
    writeBlk(2, 0, 1, 1); // powered_rail
    writeBlk(3, 0, 1, 2); // magenta_stained_glass

    // Entity: tnt_minecart at (2.0, 0.0, 1.0) -> maps to y=1 in world
    wByte(9); wStr('entities'); wByte(10); wInt(1);
    wByte(9); wStr('pos'); wByte(6); wInt(3); wDouble(2.0); wDouble(0.0); wDouble(1.0);
    wByte(10); wStr('nbt'); wByte(8); wStr('id'); wStr('minecraft:tnt_minecart'); wByte(0);
    wByte(0);
    wByte(0);

    const world = await importSchematicFile(new Uint8Array(buf), 'rail_test.nbt');
    expect(getBlockAt(world, 1, 1, 1).type).toBe('lever');
    expect(getBlockAt(world, 1, 1, 1).powered).toBe(true);
    expect(getBlockAt(world, 2, 1, 1).type).toBe('powered_rail');
    expect(getBlockAt(world, 2, 1, 1).powered).toBe(true);
    expect(getBlockAt(world, 3, 1, 1).type).toBe('glass');
    expect(getBlockAt(world, 3, 1, 1).customMinecraftId).toBe('minecraft:magenta_stained_glass');
    expect(world.carts.length).toBe(1);
    expect(world.carts[0].kind).toBe('tnt_minecart');

    const stats = summarizeSchematicWorld(world);
    expect(stats.uniqueTypes).toBeGreaterThanOrEqual(4);
    expect(stats.cartCount).toBe(1);

    const bp = worldToCustomRedstoneBlueprint(world);
    const rebuilt = buildWorldFromCustom(bp);
    expect(getBlockAt(rebuilt, 2, 1, 1).powered).toBe(true);
    expect(rebuilt.carts.length).toBe(1);
    // Run simulation tick -> powered rail accelerates the tnt_minecart
    const afterTick = stepRedstoneTick(rebuilt);
    expect(Math.hypot(afterTick.carts[0].vx, afterTick.carts[0].vz)).toBeGreaterThan(0);
  });

  it('44. Legacy MCEdit (.schematic) decodes colored wool metadata, repeater facing/delay, and runs ticks', async () => {
    const buf: number[] = [];
    const wByte = (v: number) => buf.push(v & 0xff);
    const wShort = (v: number) => buf.push((v >> 8) & 0xff, v & 0xff);
    const wInt = (v: number) => buf.push((v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff);
    const wStr = (s: string) => {
      const b = new TextEncoder().encode(s);
      wShort(b.length);
      for (const c of b) buf.push(c);
    };
    const wByteArr = (n: string, arr: number[]) => {
      wByte(7); wStr(n); wInt(arr.length);
      for (const v of arr) wByte(v);
    };

    // 4x2x1 schematic: y=0 stone, y=1: [redstone_block(152), repeater(93, east dir=3 + delay 3=8 -> meta=11), red_wool(35:14), blue_wool(35:11)]
    wByte(10); wStr('Schematic');
    wByte(2); wStr('Width'); wShort(4);
    wByte(2); wStr('Height'); wShort(2);
    wByte(2); wStr('Length'); wShort(1);
    wByteArr('Blocks', [1, 1, 1, 1, 152, 93, 35, 35]);
    wByteArr('Data', [0, 0, 0, 0, 0, 11, 14, 11]);
    wByte(0);

    const world = await importSchematicFile(new Uint8Array(buf), 'legacy.schematic');
    expect(getBlockAt(world, 0, 1, 0).type).toBe('redstone_block');
    expect(getBlockAt(world, 1, 1, 0).type).toBe('repeater');
    expect(getBlockAt(world, 1, 1, 0).facing).toBe('e');
    expect(getBlockAt(world, 1, 1, 0).delay).toBe(3);
    expect(getBlockAt(world, 2, 1, 0).type).toBe('red_wool');
    expect(getBlockAt(world, 3, 1, 0).type).toBe('blue_wool');

    let sim = world;
    for (let i = 0; i < 4; i++) sim = stepRedstoneTick(sim);
    expect(getBlockAt(sim, 1, 1, 0).powered).toBe(true);
  });

  it('45. Arrow fired from exterior camera position flies cleanly into world and hits target block', () => {
    let w = makeWorld(12, 8, 12);
    w = placeRedstoneBlock(w, 5, 2, 5, 'target');
    // Camera-like origin outside 12x8x12 bounds at (13.5, 9.5, 13.5) aimed directly at (5, 2, 5)
    const dx = 5 - 13.5;
    const dy = 2 - 9.5;
    const dz = 5 - 13.5;
    const len = Math.hypot(dx, dy, dz);
    const speed = 2.6;
    w = spawnArrowProjectile(
      w,
      { x: 13.5, y: 9.5, z: 13.5 },
      { x: (dx / len) * speed, y: (dy / len) * speed, z: (dz / len) * speed },
      { powerLevel: 5, crit: false }
    );

    for (let i = 0; i < 12; i++) {
      w = stepRedstoneTick(w);
      if (getBlockAt(w, 5, 2, 5).powered) break;
    }

    expect(w.arrows[0].trail.length).toBeGreaterThan(2);
    expect(getBlockAt(w, 5, 2, 5).powered).toBe(true);
    expect(w.arrows[0].stuckAt).toEqual({ x: 5, y: 2, z: 5 });
  });
});


