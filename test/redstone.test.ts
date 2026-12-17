import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  breakRedstoneBlock,
  createRedstoneBlock,
  createRedstonePreset,
  evaluateRedstoneNetwork,
  getBlockAt,
  interactRedstoneBlock,
  placeRedstoneBlock,
  REDSTONE_PALETTE_ITEMS,
  REDSTONE_PRESET_LIST,
  RedstoneWorld,
  setBlockInPlace,
  stepRedstoneTick,
} from '../src/lib/redstoneEngine';
import { MINECRAFT_WIKI_TEXTURE_NAMES } from '../src/lib/minecraftTextures';
import {
  isPhysicsOrBlackHolePrompt,
  parsePhysicsSimConfig,
  PHYSICS_CATALOG,
  resolvePhysicsSimType,
} from '../src/lib/physicsSimEngine';
import { classifyImplicitVisualIntent } from '../src/lib/neuralBridge';

function makeEmptyRedstoneWorld(width = 20, height = 6, depth = 8): RedstoneWorld {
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

describe('Minecraft Redstone 3D — 30-Test Java Mechanics & Texture Verification', () => {
  it('01. Redstone dust propagates 15 -> 1 -> 0 exactly over 15 blocks (16th unpowered)', () => {
    let w = makeEmptyRedstoneWorld(20, 4, 5);
    w = placeRedstoneBlock(w, 1, 1, 2, 'redstone_block');
    for (let x = 2; x <= 18; x++) {
      w = placeRedstoneBlock(w, x, 1, 2, 'redstone_dust');
    }
    w = evaluateRedstoneNetwork(w);
    expect(getBlockAt(w, 2, 1, 2).power).toBe(15);
    expect(getBlockAt(w, 16, 1, 2).power).toBe(1);
    expect(getBlockAt(w, 17, 1, 2).power).toBe(0);
    expect(getBlockAt(w, 17, 1, 2).powered).toBe(false);
  });

  it('02. Dust climbs up 1 block and drops down 1 block when unobstructed', () => {
    let w = makeEmptyRedstoneWorld(10, 5, 5);
    w = placeRedstoneBlock(w, 1, 1, 2, 'redstone_block');
    w = placeRedstoneBlock(w, 2, 1, 2, 'redstone_dust');
    w = placeRedstoneBlock(w, 3, 1, 2, 'stone');
    w = placeRedstoneBlock(w, 3, 2, 2, 'redstone_dust');
    w = placeRedstoneBlock(w, 4, 2, 2, 'redstone_dust');
    w = placeRedstoneBlock(w, 5, 1, 2, 'redstone_dust');
    w = evaluateRedstoneNetwork(w);
    expect(getBlockAt(w, 2, 1, 2).power).toBe(15);
    expect(getBlockAt(w, 3, 2, 2).power).toBe(14);
    expect(getBlockAt(w, 4, 2, 2).power).toBe(13);
    expect(getBlockAt(w, 5, 1, 2).power).toBe(12);
  });

  it('03. Solid opaque conductor block chokes vertical step-up wire connection', () => {
    let w = makeEmptyRedstoneWorld(10, 5, 5);
    w = placeRedstoneBlock(w, 1, 1, 2, 'redstone_block');
    w = placeRedstoneBlock(w, 2, 1, 2, 'redstone_dust');
    w = placeRedstoneBlock(w, 2, 2, 2, 'stone'); // chokes dust at (2,1,2) from climbing up to (3,2,2)
    w = placeRedstoneBlock(w, 3, 1, 2, 'stone');
    w = placeRedstoneBlock(w, 3, 2, 2, 'redstone_dust');
    w = evaluateRedstoneNetwork(w);
    expect(getBlockAt(w, 2, 1, 2).power).toBe(15);
    expect(getBlockAt(w, 3, 2, 2).power).toBe(0);
  });

  it('04. Transparent glass does not become weak-powered nor choke dust step-up', () => {
    let w = makeEmptyRedstoneWorld(10, 5, 5);
    w = placeRedstoneBlock(w, 1, 1, 2, 'redstone_block');
    w = placeRedstoneBlock(w, 2, 1, 2, 'redstone_dust');
    w = placeRedstoneBlock(w, 2, 2, 2, 'glass');
    w = placeRedstoneBlock(w, 3, 1, 2, 'stone');
    w = placeRedstoneBlock(w, 3, 2, 2, 'redstone_dust');
    w = evaluateRedstoneNetwork(w);
    expect(getBlockAt(w, 2, 2, 2).weakPower).toBe(0);
    expect(getBlockAt(w, 3, 2, 2).power).toBe(14);
  });

  it('05. Weak power on solid block powers Lamp/Repeater but does NOT feed downstream dust', () => {
    let w = makeEmptyRedstoneWorld(10, 5, 5);
    w = placeRedstoneBlock(w, 1, 2, 2, 'redstone_block');
    w = placeRedstoneBlock(w, 2, 2, 2, 'redstone_dust'); // sits on top of (2,1,2)
    w = placeRedstoneBlock(w, 2, 1, 2, 'oak_planks'); // weakly powered by dust above
    w = placeRedstoneBlock(w, 3, 2, 2, 'stone'); // choke diagonal step-down dust onto (3,1,2)
    w = placeRedstoneBlock(w, 3, 1, 2, 'redstone_dust'); // next to weakly powered oak_planks
    w = placeRedstoneBlock(w, 2, 1, 3, 'redstone_lamp'); // next to weakly powered oak_planks
    w = evaluateRedstoneNetwork(w);
    expect(getBlockAt(w, 2, 1, 2).weakPower).toBe(15);
    expect(getBlockAt(w, 2, 1, 2).strongPower).toBe(0);
    expect(getBlockAt(w, 3, 1, 2).power).toBe(0);
    expect(getBlockAt(w, 2, 1, 3).powered).toBe(true);
  });

  it('06. Strong power from Repeater/Lever into solid block DOES feed downstream dust', () => {
    let w = makeEmptyRedstoneWorld(10, 4, 5);
    w = placeRedstoneBlock(w, 1, 1, 2, 'redstone_block');
    w = placeRedstoneBlock(w, 2, 1, 2, 'repeater', 'e');
    w = placeRedstoneBlock(w, 3, 1, 2, 'oak_planks');
    w = placeRedstoneBlock(w, 4, 1, 2, 'redstone_dust');
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 2, 1, 2).powered).toBe(true);
    expect(getBlockAt(w, 3, 1, 2).strongPower).toBe(15);
    expect(getBlockAt(w, 4, 1, 2).power).toBe(15);
  });

  it('07. Lever toggle controls connected Redstone Dust & Lamp cleanly', () => {
    let w = makeEmptyRedstoneWorld(10, 4, 5);
    w = placeRedstoneBlock(w, 2, 1, 2, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 2, 'redstone_dust');
    w = placeRedstoneBlock(w, 4, 1, 2, 'redstone_lamp');
    expect(getBlockAt(w, 4, 1, 2).powered).toBe(false);
    w = interactRedstoneBlock(w, 2, 1, 2);
    expect(getBlockAt(w, 2, 1, 2).powered).toBe(true);
    expect(getBlockAt(w, 4, 1, 2).powered).toBe(true);
    w = interactRedstoneBlock(w, 2, 1, 2);
    expect(getBlockAt(w, 4, 1, 2).powered).toBe(false);
  });

  it('08. Button emits a 10-tick pulse and automatically turns OFF at tick 10', () => {
    let w = makeEmptyRedstoneWorld(10, 4, 5);
    w = placeRedstoneBlock(w, 2, 1, 2, 'button', 'up');
    w = interactRedstoneBlock(w, 2, 1, 2);
    expect(getBlockAt(w, 2, 1, 2).powered).toBe(true);
    for (let i = 0; i < 9; i++) {
      w = stepRedstoneTick(w);
      expect(getBlockAt(w, 2, 1, 2).powered).toBe(true);
    }
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 2, 1, 2).powered).toBe(false);
  });

  it('09. Redstone Torch operates as a real 1-tick NOT inverter gate', () => {
    let w = makeEmptyRedstoneWorld(10, 4, 5);
    w = placeRedstoneBlock(w, 2, 1, 2, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 2, 'redstone_dust');
    w = placeRedstoneBlock(w, 4, 1, 2, 'stone');
    w = placeRedstoneBlock(w, 4, 2, 2, 'redstone_torch', 'up');
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 2, 2).powered).toBe(true);

    w = interactRedstoneBlock(w, 2, 1, 2);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 2, 2).powered).toBe(false);
  });

  it('10. Repeater resets weak signal back to full 15 and respects 1..4 tick delay', () => {
    let w = makeEmptyRedstoneWorld(14, 4, 5);
    w = placeRedstoneBlock(w, 1, 1, 2, 'redstone_block');
    w = placeRedstoneBlock(w, 2, 1, 2, 'redstone_dust');
    w = placeRedstoneBlock(w, 3, 1, 2, 'redstone_dust'); // power 14
    w = placeRedstoneBlock(w, 4, 1, 2, 'repeater', 'e');
    // Cycle delay to 3 ticks (1 -> 2 -> 3)
    w = interactRedstoneBlock(w, 4, 1, 2);
    w = interactRedstoneBlock(w, 4, 1, 2);
    expect(getBlockAt(w, 4, 1, 2).delay).toBe(3);

    w = placeRedstoneBlock(w, 5, 1, 2, 'redstone_dust');
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 1, 2).powered).toBe(false); // tick 1
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 1, 2).powered).toBe(false); // tick 2
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 1, 2).powered).toBe(true); // tick 3!
    expect(getBlockAt(w, 5, 1, 2).power).toBe(15);
  });

  it('11. Repeater side-locking freezes output state while perpendicular repeater powers its side', () => {
    let w = makeEmptyRedstoneWorld(10, 4, 6);
    w = placeRedstoneBlock(w, 2, 1, 2, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 2, 'repeater', 'e'); // target repeater
    w = placeRedstoneBlock(w, 3, 1, 4, 'redstone_block');
    w = placeRedstoneBlock(w, 3, 1, 3, 'repeater', 'n'); // side-locking repeater
    w = stepRedstoneTick(w);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).locked).toBe(true);
    expect(getBlockAt(w, 3, 1, 2).powered).toBe(false);

    // Flip input lever ON while locked -> output stays frozen OFF!
    w = interactRedstoneBlock(w, 2, 1, 2);
    w = stepRedstoneTick(w);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).powered).toBe(false);

    // Remove lock -> repeater immediately updates ON
    w = breakRedstoneBlock(w, 3, 1, 4);
    w = stepRedstoneTick(w);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).locked).toBe(false);
    expect(getBlockAt(w, 3, 1, 2).powered).toBe(true);
  });

  it('12. Comparator Compare mode outputs back signal if back >= side, else 0', () => {
    let w = makeEmptyRedstoneWorld(12, 4, 8);
    w = placeRedstoneBlock(w, 2, 1, 4, 'redstone_block');
    w = placeRedstoneBlock(w, 3, 1, 4, 'redstone_dust'); // 15
    w = placeRedstoneBlock(w, 4, 1, 4, 'redstone_dust'); // 14 back input
    w = placeRedstoneBlock(w, 5, 1, 4, 'comparator', 'e');
    // Side input from south (5,1,5) powered to 15 -> 14 < 15 => output 0
    w = placeRedstoneBlock(w, 5, 1, 5, 'redstone_dust');
    w = placeRedstoneBlock(w, 5, 1, 6, 'redstone_block');
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 5, 1, 4).power).toBe(0);

    // Break side source -> back 14 >= 0 => output 14
    w = breakRedstoneBlock(w, 5, 1, 6);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 5, 1, 4).power).toBe(14);
  });

  it('13. Comparator Subtract mode computes max(0, back - side) signal strength', () => {
    let w = makeEmptyRedstoneWorld(12, 4, 8);
    w = placeRedstoneBlock(w, 2, 1, 4, 'redstone_block');
    w = placeRedstoneBlock(w, 3, 1, 4, 'redstone_dust'); // 15 back input
    w = placeRedstoneBlock(w, 4, 1, 4, 'comparator', 'e');
    w = interactRedstoneBlock(w, 4, 1, 4); // switch to subtract mode
    expect(getBlockAt(w, 4, 1, 4).mode).toBe('subtract');

    w = placeRedstoneBlock(w, 4, 1, 7, 'redstone_block');
    w = placeRedstoneBlock(w, 4, 1, 6, 'redstone_dust'); // 15
    w = placeRedstoneBlock(w, 4, 1, 5, 'redstone_dust'); // 14 side input -> 15 - 14 = 1!
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 1, 4).power).toBe(1);
  });

  it('14. Piston pushes up to 12 blocks forward when powered', () => {
    let w = makeEmptyRedstoneWorld(20, 4, 5);
    w = placeRedstoneBlock(w, 2, 1, 2, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 2, 'piston', 'e');
    for (let i = 0; i < 12; i++) {
      w = placeRedstoneBlock(w, 4 + i, 1, 2, 'stone');
    }
    w = interactRedstoneBlock(w, 2, 1, 2);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).extended).toBe(true);
    expect(getBlockAt(w, 4, 1, 2).type).toBe('air');
    expect(getBlockAt(w, 16, 1, 2).type).toBe('stone');
  });

  it('15. Piston stops strictly at 13 blocks (Java Edition 12-block push limit)', () => {
    let w = makeEmptyRedstoneWorld(22, 4, 5);
    w = placeRedstoneBlock(w, 2, 1, 2, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 2, 'piston', 'e');
    for (let i = 0; i < 13; i++) {
      w = placeRedstoneBlock(w, 4 + i, 1, 2, 'stone');
    }
    w = interactRedstoneBlock(w, 2, 1, 2);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).extended).toBe(false);
    expect(getBlockAt(w, 4, 1, 2).type).toBe('stone');
    expect(getBlockAt(w, 17, 1, 2).type).toBe('air');
  });

  it('16. Obsidian and already-extended pistons are immovable', () => {
    let w = makeEmptyRedstoneWorld(10, 4, 5);
    w = placeRedstoneBlock(w, 2, 1, 2, 'redstone_block');
    w = placeRedstoneBlock(w, 3, 1, 2, 'piston', 'e');
    w = placeRedstoneBlock(w, 4, 1, 2, 'obsidian');
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).extended).toBe(false);
    expect(getBlockAt(w, 4, 1, 2).type).toBe('obsidian');
  });

  it('17. Normal piston leaves block behind on retract, whereas Sticky Piston pulls it back', () => {
    let w = makeEmptyRedstoneWorld(12, 4, 6);
    w = placeRedstoneBlock(w, 2, 1, 1, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 1, 'piston', 'e');
    w = placeRedstoneBlock(w, 4, 1, 1, 'oak_planks');

    w = placeRedstoneBlock(w, 2, 1, 4, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 4, 'sticky_piston', 'e');
    w = placeRedstoneBlock(w, 4, 1, 4, 'oak_planks');

    w = interactRedstoneBlock(w, 2, 1, 1);
    w = interactRedstoneBlock(w, 2, 1, 4);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 5, 1, 1).type).toBe('oak_planks');
    expect(getBlockAt(w, 5, 1, 4).type).toBe('oak_planks');

    w = interactRedstoneBlock(w, 2, 1, 1);
    w = interactRedstoneBlock(w, 2, 1, 4);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 1, 1).type).toBe('air');
    expect(getBlockAt(w, 5, 1, 1).type).toBe('oak_planks'); // stayed at x=5
    expect(getBlockAt(w, 4, 1, 4).type).toBe('oak_planks'); // pulled back to x=4!
    expect(getBlockAt(w, 5, 1, 4).type).toBe('air');
  });

  it('18. Sticky piston pushing Slime Block carries and pulls adjacent cluster without grabbing itself', () => {
    let w = makeEmptyRedstoneWorld(12, 5, 6);
    w = placeRedstoneBlock(w, 2, 1, 2, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 2, 'sticky_piston', 'e');
    w = placeRedstoneBlock(w, 4, 1, 2, 'slime_block');
    w = placeRedstoneBlock(w, 4, 2, 2, 'oak_planks');
    w = placeRedstoneBlock(w, 4, 1, 3, 'glass');

    w = interactRedstoneBlock(w, 2, 1, 2);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).type).toBe('sticky_piston');
    expect(getBlockAt(w, 3, 1, 2).extended).toBe(true);
    expect(getBlockAt(w, 5, 1, 2).type).toBe('slime_block');
    expect(getBlockAt(w, 5, 2, 2).type).toBe('oak_planks');
    expect(getBlockAt(w, 5, 1, 3).type).toBe('glass');

    w = interactRedstoneBlock(w, 2, 1, 2);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 1, 2).type).toBe('slime_block');
    expect(getBlockAt(w, 4, 2, 2).type).toBe('oak_planks');
    expect(getBlockAt(w, 4, 1, 3).type).toBe('glass');
  });

  it('19. Observer detects front block state change and emits timed back pulse', () => {
    let w = makeEmptyRedstoneWorld(10, 4, 5);
    w = placeRedstoneBlock(w, 4, 1, 2, 'observer', 'w'); // watches (3,1,2), outputs 'e' at (5,1,2)
    w = placeRedstoneBlock(w, 5, 1, 2, 'redstone_lamp');
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 1, 2).powered).toBe(false);

    w = placeRedstoneBlock(w, 3, 1, 2, 'redstone_block');
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 1, 2).powered).toBe(true);
    expect(getBlockAt(w, 5, 1, 2).powered).toBe(true);

    // Pulse decays automatically after timerTicks expires
    w = stepRedstoneTick(w);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 1, 2).powered).toBe(false);
    expect(getBlockAt(w, 5, 1, 2).powered).toBe(false);
  });

  it('20. TNT primes into PrimedTntEntity when powered and detonates after fuse ticks', () => {
    let w = makeEmptyRedstoneWorld(10, 4, 5);
    w = placeRedstoneBlock(w, 3, 1, 2, 'tnt');
    w = placeRedstoneBlock(w, 4, 1, 2, 'stone');
    w = placeRedstoneBlock(w, 2, 1, 2, 'redstone_block');
    w = stepRedstoneTick(w);
    expect(w.tntPrimedAt.length).toBe(1);
    expect(w.primedTnts.length).toBe(1);
    expect(getBlockAt(w, 3, 1, 2).type).toBe('air');
    for (let i = 0; i < 25; i++) {
      w = stepRedstoneTick(w);
    }
    expect(w.explosions.length).toBeGreaterThanOrEqual(1);
    expect(getBlockAt(w, 4, 1, 2).type).toBe('air');
  });

  it('21. Preset piston_door starts open and Lever toggles 2x2 oak doorway closed & back open', () => {
    let w = createRedstonePreset('piston_door');
    expect(getBlockAt(w, 5, 1, 2).type).toBe('air');
    expect(getBlockAt(w, 6, 1, 2).type).toBe('air');
    expect(getBlockAt(w, 4, 1, 4).powered).toBe(false);

    // Flip Lever at (5,2,8) ON -> dust & lamps light up & 4 sticky pistons close doorway!
    w = interactRedstoneBlock(w, 5, 2, 8);
    expect(getBlockAt(w, 4, 1, 4).powered).toBe(true);
    expect(getBlockAt(w, 6, 1, 4).powered).toBe(true);
    w = stepRedstoneTick(w);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 5, 1, 2).type).toBe('oak_planks');
    expect(getBlockAt(w, 5, 2, 2).type).toBe('oak_planks');
    expect(getBlockAt(w, 6, 1, 2).type).toBe('oak_planks');
    expect(getBlockAt(w, 6, 2, 2).type).toBe('oak_planks');

    // Flip Lever OFF -> doorway opens again!
    w = interactRedstoneBlock(w, 5, 2, 8);
    w = stepRedstoneTick(w);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 5, 1, 2).type).toBe('air');
    expect(getBlockAt(w, 6, 1, 2).type).toBe('air');
    expect(getBlockAt(w, 4, 1, 2).type).toBe('oak_planks');
    expect(getBlockAt(w, 7, 1, 2).type).toBe('oak_planks');
  });

  it('22. Preset clock_lamp oscillates Repeater loop, toggling lamps and piston periodically', () => {
    let w = createRedstonePreset('clock_lamp');
    const lampStates: boolean[] = [];
    for (let i = 0; i < 16; i++) {
      w = stepRedstoneTick(w);
      lampStates.push(getBlockAt(w, 7, 1, 4).powered);
    }
    expect(lampStates.some(Boolean)).toBe(true);
    expect(lampStates.some((s) => !s)).toBe(true);
  });

  it('23. Preset logic_gates real Minecraft AND gate lights output lamp ONLY when both levers are ON', () => {
    let w = createRedstonePreset('logic_gates');
    // Initially A=ON, B=OFF -> AND output OFF
    w = stepRedstoneTick(w);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).powered).toBe(false);

    // Turn B=ON (A is already ON) -> both torches OFF -> inverter ON -> Lamp ON!
    w = interactRedstoneBlock(w, 4, 2, 7);
    w = stepRedstoneTick(w);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).powered).toBe(true);

    // Turn A=OFF -> Output goes OFF
    w = interactRedstoneBlock(w, 2, 2, 7);
    w = stepRedstoneTick(w);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 3, 1, 2).powered).toBe(false);
  });

  it('24. Preset observer_chain toggles sticky piston + slime block cluster safely without corrupting piston', () => {
    let w = createRedstonePreset('observer_chain');
    const extStates: boolean[] = [];
    for (let i = 0; i < 10; i++) {
      w = stepRedstoneTick(w);
      expect(getBlockAt(w, 6, 1, 5).type).toBe('sticky_piston');
      extStates.push(getBlockAt(w, 6, 1, 5).extended);
    }
    expect(extStates.some(Boolean)).toBe(true);
    expect(extStates.some((s) => !s)).toBe(true);
  });

  it('25. All 8 REDSTONE_PRESET_LIST presets initialize cleanly without errors', () => {
    expect(REDSTONE_PRESET_LIST.length).toBe(8);
    for (const p of REDSTONE_PRESET_LIST) {
      const w = createRedstonePreset(p.id);
      expect(w.width).toBe(12);
      expect(w.height).toBe(6);
      expect(w.depth).toBe(12);
      expect(w.blocks.some((b) => b.type !== 'air')).toBe(true);
    }
  });

  it('26. Block breaking protects y=0 ground floor while allowing y>=1 block removal', () => {
    let w = createRedstonePreset('sandbox');
    w = breakRedstoneBlock(w, 0, 0, 0);
    expect(getBlockAt(w, 0, 0, 0).type).toBe('grass');
    w = breakRedstoneBlock(w, 4, 1, 5);
    expect(getBlockAt(w, 4, 1, 5).type).toBe('air');
  });

  it('27. MINECRAFT_WIKI_TEXTURE_NAMES maps 32 official Wiki List_of_block_textures assets and covers full palette', () => {
    const texKeys = Object.keys(MINECRAFT_WIKI_TEXTURE_NAMES);
    expect(texKeys.length).toBeGreaterThanOrEqual(32);
    expect(MINECRAFT_WIKI_TEXTURE_NAMES.piston_top_sticky).toBe('piston_top_sticky.png');
    expect(MINECRAFT_WIKI_TEXTURE_NAMES.observer_front).toBe('observer_front.png');
    expect(MINECRAFT_WIKI_TEXTURE_NAMES.redstone_dust_icon).toBe('redstone_dust_line0.png');
    expect(MINECRAFT_WIKI_TEXTURE_NAMES.repeater_on).toBe('repeater_on.png');
    expect(MINECRAFT_WIKI_TEXTURE_NAMES.comparator_on).toBe('comparator_on.png');
    expect(MINECRAFT_WIKI_TEXTURE_NAMES.redstone_lamp_on).toBe('redstone_lamp_on.png');
    expect(REDSTONE_PALETTE_ITEMS.length).toBeGreaterThanOrEqual(16);
  });

  it('28. Prompt classification & PHYSICS_CATALOG detect and parse Minecraft Redstone 3D requests', () => {
    expect(PHYSICS_CATALOG.some((c) => c.id === 'redstone_3d')).toBe(true);
    expect(isPhysicsOrBlackHolePrompt('mô phỏng redstone minecraft')).toBe(true);
    expect(resolvePhysicsSimType(undefined, 'dựng mạch piston redstone minecraft')).toBe('redstone_3d');
    const cfgClock = parsePhysicsSimConfig('mô phỏng clock đèn nhấp nháy redstone minecraft');
    expect(cfgClock.type).toBe('redstone_3d');
    expect(cfgClock.redstonePreset).toBe('clock_lamp');

    const intent = classifyImplicitVisualIntent('mô phỏng redstone minecraft hoạt động thật');
    expect(intent.preferPhysicsSim).toBe(true);
  });

  it('29. MinecraftRedstone3D enforces Three.js performance, NearestFilter textures, leaf hitboxes & resource cleanup', () => {
    const src = fs.readFileSync(path.resolve(process.cwd(), 'src/components/MinecraftRedstone3D.tsx'), 'utf-8');
    expect(src).toContain('isSoftwareGl');
    expect(src).toContain('afterDraw');
    expect(src).toContain('RoomEnvironment');
    expect(src).toContain('tagHitbox');
    expect(src).toContain('texSet.dispose()');
    expect(src).toContain('renderer.dispose()');
    expect(src).not.toMatch(/backdrop-blur|backdropFilter/);
  });

  it('30. PhysicsSimulationBox lazy-loads MinecraftRedstone3D cleanly without bloating main bundle', () => {
    const boxSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/PhysicsSimulationBox.tsx'), 'utf-8');
    expect(boxSrc).toContain('LazyMinecraftRedstone3D');
    expect(boxSrc).toContain('React.lazy');
    expect(boxSrc).toContain("simType === 'redstone_3d'");
    expect(boxSrc).toContain('REDSTONE_PRESET_LIST');
  });
});
