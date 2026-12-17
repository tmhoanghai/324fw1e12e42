import * as THREE from 'three';
import type { RedstoneBlockType } from './minecraftBlockCatalog';

/**
 * Authentic 16x16 Minecraft Resource Pack texture catalog matching vanilla
 * `assets/minecraft/textures/block/*.png` & `assets/minecraft/textures/item/*.png`
 * (compatible with resourcepackcreator.com/browse-v2 & Minecraft Java 1.21+).
 */
export type MinecraftTextureId =
  | 'stone'
  | 'cobblestone'
  | 'deepslate'
  | 'bedrock'
  | 'oak_planks'
  | 'oak_log_side'
  | 'oak_log_top'
  | 'grass_top'
  | 'grass_side'
  | 'dirt'
  | 'sand'
  | 'gravel'
  | 'glass'
  | 'obsidian'
  | 'crying_obsidian'
  | 'slime_block'
  | 'honey_block'
  | 'glazed_terracotta'
  | 'redstone_block'
  | 'redstone_lamp_off'
  | 'redstone_lamp_on'
  | 'copper_bulb_off'
  | 'copper_bulb_on'
  | 'piston_top_normal'
  | 'piston_top_sticky'
  | 'piston_side'
  | 'piston_bottom'
  | 'piston_inner'
  | 'observer_front'
  | 'observer_side'
  | 'observer_top'
  | 'observer_back_off'
  | 'observer_back_on'
  | 'repeater_off'
  | 'repeater_on'
  | 'comparator_off'
  | 'comparator_on'
  | 'redstone_torch_on'
  | 'redstone_torch_off'
  | 'redstone_dust_icon'
  | 'tnt_side'
  | 'tnt_top'
  | 'tnt_bottom'
  | 'rail'
  | 'powered_rail_off'
  | 'powered_rail_on'
  | 'detector_rail_off'
  | 'detector_rail_on'
  | 'activator_rail_off'
  | 'activator_rail_on'
  | 'water_still'
  | 'lava_still'
  | 'dispenser_front'
  | 'dropper_front'
  | 'crafter_front'
  | 'hopper_top'
  | 'note_block'
  | 'target_top'
  | 'target_side'
  | 'daylight_detector'
  | 'sculk_sensor'
  | 'oak_door'
  | 'iron_door'
  | 'oak_trapdoor'
  | 'iron_trapdoor'
  | 'end_crystal'
  | 'bed_top'
  | 'respawn_anchor'
  | 'iron_block'
  | 'gold_block'
  | 'diamond_block'
  | 'emerald_block'
  | 'copper_block'
  | 'netherite_block'
  | 'netherrack'
  | 'soul_sand'
  | 'magma_block'
  | 'ice'
  | 'bricks'
  | 'stone_bricks'
  | 'bookshelf'
  | 'crafting_table_top'
  | 'furnace_front'
  | 'chest_front'
  | 'sea_lantern'
  | 'glowstone'
  | 'quartz_block'
  | 'end_stone'
  | 'purpur_block'
  | 'amethyst_block'
  | 'moss_block'
  | 'prismarine'
  | 'white_wool'
  | 'red_wool'
  | 'blue_wool'
  | 'minecart'
  | 'tnt_minecart'
  | 'chest_minecart'
  | 'hopper_minecart'
  | 'furnace_minecart'
  | 'arrow'
  | 'ender_pearl'
  | 'wind_charge'
  | 'trident'
  | 'snowball'
  | 'fire_charge';

export const MINECRAFT_WIKI_TEXTURE_NAMES: Record<MinecraftTextureId, string> = {
  stone: 'stone.png',
  cobblestone: 'cobblestone.png',
  deepslate: 'deepslate.png',
  bedrock: 'bedrock.png',
  oak_planks: 'oak_planks.png',
  oak_log_side: 'oak_log.png',
  oak_log_top: 'oak_log_top.png',
  grass_top: 'grass_block_top.png',
  grass_side: 'grass_block_side.png',
  dirt: 'dirt.png',
  sand: 'sand.png',
  gravel: 'gravel.png',
  glass: 'glass.png',
  obsidian: 'obsidian.png',
  crying_obsidian: 'crying_obsidian.png',
  slime_block: 'slime_block.png',
  honey_block: 'honey_block_side.png',
  glazed_terracotta: 'magenta_glazed_terracotta.png',
  redstone_block: 'redstone_block.png',
  redstone_lamp_off: 'redstone_lamp.png',
  redstone_lamp_on: 'redstone_lamp_on.png',
  copper_bulb_off: 'copper_bulb.png',
  copper_bulb_on: 'copper_bulb_lit.png',
  piston_top_normal: 'piston_top.png',
  piston_top_sticky: 'piston_top_sticky.png',
  piston_side: 'piston_side.png',
  piston_bottom: 'piston_bottom.png',
  piston_inner: 'piston_inner.png',
  observer_front: 'observer_front.png',
  observer_side: 'observer_side.png',
  observer_top: 'observer_top.png',
  observer_back_off: 'observer_back.png',
  observer_back_on: 'observer_back_on.png',
  repeater_off: 'repeater.png',
  repeater_on: 'repeater_on.png',
  comparator_off: 'comparator.png',
  comparator_on: 'comparator_on.png',
  redstone_torch_on: 'redstone_torch.png',
  redstone_torch_off: 'redstone_torch_off.png',
  redstone_dust_icon: 'redstone_dust_line0.png',
  tnt_side: 'tnt_side.png',
  tnt_top: 'tnt_top.png',
  tnt_bottom: 'tnt_bottom.png',
  rail: 'rail.png',
  powered_rail_off: 'powered_rail.png',
  powered_rail_on: 'powered_rail_on.png',
  detector_rail_off: 'detector_rail.png',
  detector_rail_on: 'detector_rail_on.png',
  activator_rail_off: 'activator_rail.png',
  activator_rail_on: 'activator_rail_on.png',
  water_still: 'water_still.png',
  lava_still: 'lava_still.png',
  dispenser_front: 'dispenser_front.png',
  dropper_front: 'dropper_front.png',
  crafter_front: 'crafter_north.png',
  hopper_top: 'hopper_top.png',
  note_block: 'note_block.png',
  target_top: 'target_top.png',
  target_side: 'target_side.png',
  daylight_detector: 'daylight_detector_top.png',
  sculk_sensor: 'sculk_sensor_top.png',
  oak_door: 'oak_door_top.png',
  iron_door: 'iron_door_top.png',
  oak_trapdoor: 'oak_trapdoor.png',
  iron_trapdoor: 'iron_trapdoor.png',
  end_crystal: 'end_crystal.png',
  bed_top: 'red_wool.png',
  respawn_anchor: 'respawn_anchor_top.png',
  iron_block: 'iron_block.png',
  gold_block: 'gold_block.png',
  diamond_block: 'diamond_block.png',
  emerald_block: 'emerald_block.png',
  copper_block: 'copper_block.png',
  netherite_block: 'netherite_block.png',
  netherrack: 'netherrack.png',
  soul_sand: 'soul_sand.png',
  magma_block: 'magma.png',
  ice: 'ice.png',
  bricks: 'bricks.png',
  stone_bricks: 'stone_bricks.png',
  bookshelf: 'bookshelf.png',
  crafting_table_top: 'crafting_table_top.png',
  furnace_front: 'furnace_front.png',
  chest_front: 'chest_front.png',
  sea_lantern: 'sea_lantern.png',
  glowstone: 'glowstone.png',
  quartz_block: 'quartz_block_side.png',
  end_stone: 'end_stone.png',
  purpur_block: 'purpur_block.png',
  amethyst_block: 'amethyst_block.png',
  moss_block: 'moss_block.png',
  prismarine: 'prismarine.png',
  white_wool: 'white_wool.png',
  red_wool: 'red_wool.png',
  blue_wool: 'blue_wool.png',
  minecart: 'minecart.png',
  tnt_minecart: 'tnt_minecart.png',
  chest_minecart: 'chest_minecart.png',
  hopper_minecart: 'hopper_minecart.png',
  furnace_minecart: 'furnace_minecart.png',
  arrow: 'arrow.png',
  ender_pearl: 'ender_pearl.png',
  wind_charge: 'wind_charge.png',
  trident: 'trident.png',
  snowball: 'snowball.png',
  fire_charge: 'fire_charge.png',
};

const ITEM_TEXTURE_IDS = new Set<MinecraftTextureId>([
  'minecart',
  'tnt_minecart',
  'chest_minecart',
  'hopper_minecart',
  'furnace_minecart',
  'arrow',
  'ender_pearl',
  'wind_charge',
  'trident',
  'snowball',
  'fire_charge',
  'end_crystal',
]);

/**
 * Exact vanilla Resource Pack relative path (`assets/minecraft/textures/block/...` or `item/...`)
 * matching https://resourcepackcreator.com/browse-v2 and official Java Edition 1.21+ packs.
 */
export function getResourcePackTexturePath(id: MinecraftTextureId): string {
  const file = MINECRAFT_WIKI_TEXTURE_NAMES[id];
  const folder = ITEM_TEXTURE_IDS.has(id) ? 'item' : 'block';
  return `assets/minecraft/textures/${folder}/${file}`;
}

function hash2(x: number, y: number, seed: number): number {
  let n = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

function makePixelCanvas(draw: (px: (x: number, y: number, color: string) => void) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 16;
  c.height = 16;
  const ctx = c.getContext('2d')!;
  const px = (x: number, y: number, color: string) => {
    if (x < 0 || x >= 16 || y < 0 || y >= 16) return;
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  };
  draw(px);
  return c;
}

function fillNoisePalette(px: (x: number, y: number, c: string) => void, pal: string[], seed: number, block2x = false) {
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const hx = block2x ? Math.floor(x / 2) : x;
      const h = hash2(hx, y, seed);
      px(x, y, pal[Math.min(pal.length - 1, Math.floor(h * pal.length))]);
    }
  }
}

export function createMinecraftPixelCanvas(id: MinecraftTextureId): HTMLCanvasElement {
  switch (id) {
    case 'stone':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#6b6b6b', '#747474', '#7e7e7e', '#868686', '#919191'], 11, true));

    case 'cobblestone':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const seam = y % 5 === 0 || x % 6 === (Math.floor(y / 5) % 2 === 0 ? 0 : 3);
            const h = hash2(x, y, 27);
            px(x, y, seam ? '#555555' : h > 0.68 ? '#9b9b9b' : h > 0.32 ? '#7c7c7c' : '#696969');
          }
        }
      });

    case 'deepslate':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#38383f', '#42424a', '#4d4d56', '#56565f'], 211, true));

    case 'bedrock':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#1d1d1d', '#3b3b3b', '#575757', '#757575', '#2a2a2a'], 221));

    case 'oak_planks':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          const band = y % 4;
          const row = Math.floor(y / 4);
          const jointX = row % 2 === 0 ? 7 : 13;
          for (let x = 0; x < 16; x++) {
            if (band === 3 || x === jointX) px(x, y, '#6d4e27');
            else if (band === 0) px(x, y, hash2(x, y, 5) > 0.72 ? '#cfa96c' : '#c29d62');
            else px(x, y, hash2(x, y, 9) > 0.55 ? '#b18b53' : '#9c7742');
          }
        }
      });

    case 'oak_log_side':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            px(x, y, x % 3 === 0 ? '#554127' : hash2(x, y, 13) > 0.5 ? '#6d5434' : '#7b5f3c');
          }
        }
      });

    case 'oak_log_top':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
            if (d > 6.6) px(x, y, '#5b4428');
            else if (d > 4.6) px(x, y, '#b8945d');
            else if (d > 2.6) px(x, y, '#9b7745');
            else px(x, y, '#c4a068');
          }
        }
      });

    case 'dirt':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#7a5539', '#8a6142', '#6a4930', '#946b4b'], 41));

    case 'sand':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#dfd4a2', '#d7ca94', '#e8deb0', '#cbbd85'], 44));

    case 'gravel':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#7b7674', '#8f8a88', '#686462', '#a19b99'], 49));

    case 'grass_top':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#6bb147', '#79c255', '#5da03b', '#87ce62'], 53));

    case 'grass_side':
      return makePixelCanvas((px) => {
        const dirtPal = ['#7a5539', '#8a6142', '#6a4930'];
        const grassPal = ['#6bb147', '#79c255', '#5da03b'];
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const edgeDepth = 2 + Math.floor(hash2(x, 0, 17) * 3);
            if (y < edgeDepth) px(x, y, grassPal[Math.floor(hash2(x, y, 19) * grassPal.length)]);
            else px(x, y, dirtPal[Math.floor(hash2(x, y, 23) * dirtPal.length)]);
          }
        }
      });

    case 'glass':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const border = x === 0 || x === 15 || y === 0 || y === 15;
            const glint = (x === 3 && y === 3) || (x === 4 && y === 2) || (x === 2 && y === 4) || (x === 11 && y === 12);
            if (border) px(x, y, '#bfeaf0');
            else if (glint) px(x, y, '#ffffff');
            else px(x, y, 'rgba(185, 235, 245, 0.22)');
          }
        }
      });

    case 'obsidian':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#0e0918', '#181029', '#2b1b47', '#442b6e'], 67, true));

    case 'crying_obsidian':
      return makePixelCanvas((px) => {
        fillNoisePalette(px, ['#181029', '#2b1b47', '#0e0918'], 69, true);
        for (let i = 0; i < 18; i++) {
          px(Math.floor(hash2(i, 1, 71) * 16), Math.floor(hash2(i, 2, 71) * 16), i % 3 === 0 ? '#d866ff' : '#8d22e6');
        }
      });

    case 'slime_block':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const innerCore = x >= 3 && x <= 12 && y >= 3 && y <= 12;
            const rim = x === 0 || x === 15 || y === 0 || y === 15;
            if (rim) px(x, y, '#62b34c');
            else if (innerCore) px(x, y, hash2(x, y, 81) > 0.7 ? '#8de06f' : '#70c457');
            else px(x, y, '#9ae67e');
          }
        }
      });

    case 'honey_block':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const rim = x === 0 || x === 15 || y === 0 || y === 15;
            const core = x >= 3 && x <= 12 && y >= 3 && y <= 12;
            if (rim) px(x, y, '#cf7d15');
            else if (core) px(x, y, hash2(x, y, 88) > 0.65 ? '#f5b335' : '#e08d1e');
            else px(x, y, '#ffd262');
          }
        }
      });

    case 'glazed_terracotta':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const d = Math.abs(x - y);
            if (d <= 1) px(x, y, '#e678dc');
            else if ((x + y) % 5 === 0) px(x, y, '#63c6d9');
            else px(x, y, (x ^ y) & 2 ? '#9c3691' : '#7d2a75');
          }
        }
      });

    case 'redstone_block':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#7a0d05', '#a61408', '#cc1e0c', '#eb2e14', '#ff5938'], 93, true));

    case 'redstone_lamp_off':
    case 'redstone_lamp_on': {
      const lit = id === 'redstone_lamp_on';
      return makePixelCanvas((px) => {
        const frame = lit ? '#6e4520' : '#4a2d18';
        const diag = lit ? '#8e5a28' : '#5b371e';
        const coreA = lit ? '#ffe685' : '#7d4a26';
        const coreB = lit ? '#ffc045' : '#683b1d';
        const hot = lit ? '#fff8cc' : '#8c552c';
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const edge = x === 0 || x === 15 || y === 0 || y === 15;
            const innerRim = x === 1 || x === 14 || y === 1 || y === 14;
            const cross = Math.abs(x - y) <= 1 || Math.abs(x + y - 15) <= 1;
            const center = x >= 5 && x <= 10 && y >= 5 && y <= 10;
            if (edge) px(x, y, frame);
            else if (center) px(x, y, (x + y) % 2 === 0 ? hot : coreA);
            else if (cross || innerRim) px(x, y, diag);
            else px(x, y, (x + y) % 2 === 0 ? coreA : coreB);
          }
        }
      });
    }

    case 'copper_bulb_off':
    case 'copper_bulb_on': {
      const lit = id === 'copper_bulb_on';
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const border = x <= 1 || x >= 14 || y <= 1 || y >= 14;
            const core = x >= 5 && x <= 10 && y >= 5 && y <= 10;
            if (border) px(x, y, '#8e4d32');
            else if (core) px(x, y, lit ? '#ffde7d' : '#4d2b1d');
            else px(x, y, (x + y) % 2 === 0 ? '#c46c47' : '#ab5938');
          }
        }
      });
    }

    case 'piston_top_normal':
    case 'piston_top_sticky': {
      const sticky = id === 'piston_top_sticky';
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const edge = x === 0 || x === 15 || y === 0 || y === 15;
            const pin = (x <= 2 || x >= 13) && (y <= 2 || y >= 13) && !edge;
            if (edge) px(x, y, '#735329');
            else if (pin) px(x, y, '#8f949a');
            else px(x, y, y % 4 === 0 ? '#a17c47' : '#be985e');
            if (sticky && x >= 2 && x <= 13 && y >= 2 && y <= 13 && (hash2(Math.floor(x / 2), Math.floor(y / 2), 107) > 0.25 || (x >= 4 && x <= 11 && y >= 4 && y <= 11))) {
              px(x, y, hash2(x, y, 109) > 0.65 ? '#9ae87c' : '#6bc252');
            }
          }
        }
      });
    }

    case 'piston_side':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            if (y < 4) px(x, y, y === 3 ? '#715128' : '#b89259');
            else if (y === 4 || y === 5) px(x, y, x % 4 === 1 ? '#a4abb2' : '#4a4e54');
            else px(x, y, y % 5 === 0 || x % 6 === 2 ? '#555555' : hash2(x, y, 31) > 0.55 ? '#888888' : '#6e6e6e');
          }
        }
      });

    case 'piston_bottom':
    case 'piston_inner':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            if (id === 'piston_inner' && x >= 4 && x <= 11 && y >= 4 && y <= 11) px(x, y, '#383838');
            else px(x, y, hash2(x, y, 47) > 0.6 ? '#858585' : '#6a6a6a');
          }
        }
      });

    case 'observer_front':
      return makePixelCanvas((px) => {
        fillNoisePalette(px, ['#4d4d4d', '#616161'], 131);
        for (let x = 3; x <= 6; x++) { px(x, 4, '#242424'); px(x, 5, x <= 4 ? '#151515' : '#d7d7d7'); }
        for (let x = 9; x <= 12; x++) { px(x, 4, '#242424'); px(x, 5, x >= 11 ? '#151515' : '#d7d7d7'); }
        for (let x = 5; x <= 10; x++) { px(x, 10, '#222222'); px(x, 11, '#191919'); }
        px(4, 12, '#191919'); px(11, 12, '#191919');
      });

    case 'observer_top':
      return makePixelCanvas((px) => {
        fillNoisePalette(px, ['#626262', '#767676'], 141);
        for (let y = 3; y <= 12; y++) { px(7, y, '#323232'); px(8, y, '#323232'); }
        for (let d = 1; d <= 3; d++) { px(7 - d, 3 + d, '#323232'); px(8 + d, 3 + d, '#323232'); }
      });

    case 'observer_side':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) px(x, y, y === 7 || y === 8 ? '#454545' : hash2(x, y, 151) > 0.6 ? '#6c6c6c' : '#575757');
        }
      });

    case 'observer_back_off':
    case 'observer_back_on': {
      const lit = id === 'observer_back_on';
      return makePixelCanvas((px) => {
        fillNoisePalette(px, ['#525252', '#696969'], 161);
        for (let y = 5; y <= 10; y++) {
          for (let x = 5; x <= 10; x++) {
            px(x, y, x >= 6 && x <= 9 && y >= 6 && y <= 9 ? (lit ? '#ff3a1f' : '#5a100c') : '#2a2a2a');
          }
        }
      });
    }

    case 'repeater_off':
    case 'repeater_on':
    case 'comparator_off':
    case 'comparator_on': {
      const lit = id === 'repeater_on' || id === 'comparator_on';
      const isComp = id.startsWith('comparator');
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const border = x === 0 || x === 15 || y === 0 || y === 15;
            px(x, y, border ? '#787878' : hash2(x, y, 173) > 0.65 ? '#ababab' : '#969696');
          }
        }
        for (let y = 3; y <= 13; y++) { px(7, y, lit ? '#ff2a12' : '#5c140e'); px(8, y, lit ? '#ff2a12' : '#5c140e'); }
        px(6, 5, '#595959'); px(9, 5, '#595959'); px(5, 6, '#595959'); px(10, 6, '#595959');
        if (isComp) {
          px(4, 11, lit ? '#ff4422' : '#5c140e');
          px(11, 11, lit ? '#ff4422' : '#5c140e');
          px(7, 2, lit ? '#ffaa44' : '#5c140e');
        }
      });
    }

    case 'redstone_torch_on':
    case 'redstone_torch_off': {
      const lit = id === 'redstone_torch_on';
      return makePixelCanvas((px) => {
        for (let y = 6; y <= 14; y++) { px(7, y, '#6b4c2d'); px(8, y, '#583d23'); }
        for (let y = 2; y <= 6; y++) {
          for (let x = 6; x <= 9; x++) {
            const hot = lit && x >= 7 && x <= 8 && y >= 3 && y <= 5;
            px(x, y, hot ? '#ffdf6b' : lit ? '#ff2a15' : '#4f120d');
          }
        }
      });
    }

    case 'redstone_dust_icon':
      return makePixelCanvas((px) => {
        const pts: Array<[number, number, string]> = [
          [7, 4, '#ff2a14'], [8, 4, '#dc1b0c'],
          [6, 6, '#ff4524'], [7, 6, '#ff200d'], [8, 6, '#e61c0b'], [9, 6, '#b81005'],
          [4, 8, '#dc1b0c'], [5, 8, '#ff3a1f'], [7, 8, '#ff6a45'], [8, 8, '#ff2a14'], [10, 8, '#dc1b0c'], [11, 8, '#9e0d04'],
          [5, 10, '#b81005'], [7, 10, '#ff2a14'], [9, 10, '#ff4524'], [10, 10, '#dc1b0c'],
          [6, 12, '#9e0d04'], [8, 12, '#dc1b0c'],
        ];
        pts.forEach(([x, y, c]) => px(x, y, c));
      });

    case 'tnt_side':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          const isBand = y >= 5 && y <= 10;
          for (let x = 0; x < 16; x++) {
            if (isBand) px(x, y, y === 5 || y === 10 ? '#d2d2d2' : '#f2f2f2');
            else px(x, y, x % 4 === 0 ? '#b12214' : hash2(x, y, 181) > 0.5 ? '#db3422' : '#c62819');
          }
        }
        const black = '#1b1b1b';
        px(2, 6, black); px(3, 6, black); px(4, 6, black); px(3, 7, black); px(3, 8, black); px(3, 9, black);
        for (let y = 6; y <= 9; y++) { px(6, y, black); px(9, y, black); }
        px(7, 7, black); px(8, 8, black);
        px(11, 6, black); px(12, 6, black); px(13, 6, black); px(12, 7, black); px(12, 8, black); px(12, 9, black);
      });

    case 'tnt_top':
    case 'tnt_bottom':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            if (id === 'tnt_top' && x >= 6 && x <= 9 && y >= 6 && y <= 9) px(x, y, '#303030');
            else px(x, y, x % 4 === 0 ? '#a92012' : '#d2301e');
          }
        }
      });

    case 'rail':
    case 'powered_rail_off':
    case 'powered_rail_on':
    case 'detector_rail_off':
    case 'detector_rail_on':
    case 'activator_rail_off':
    case 'activator_rail_on': {
      const isPowered = id.startsWith('powered_rail');
      const isDetector = id.startsWith('detector_rail');
      const isActivator = id.startsWith('activator_rail');
      const on = id.endsWith('_on');
      return makePixelCanvas((px) => {
        for (let y = 1; y < 16; y += 4) {
          for (let x = 2; x <= 13; x++) {
            px(x, y, '#7d5b34');
            px(x, y + 1, '#634625');
          }
        }
        const railCol = isPowered ? '#e0b43a' : '#b8c0c8';
        for (let y = 0; y < 16; y++) {
          px(3, y, railCol); px(4, y, '#7e868f');
          px(11, y, railCol); px(12, y, '#7e868f');
          if (isPowered || isActivator) {
            px(7, y, on ? '#ff2b1a' : '#54120e');
            px(8, y, on ? '#ff6a33' : '#54120e');
          }
        }
        if (isDetector) {
          for (let y = 5; y <= 10; y++) {
            for (let x = 5; x <= 10; x++) {
              px(x, y, x >= 7 && x <= 8 && y >= 7 && y <= 8 ? (on ? '#ff2b1a' : '#631a15') : '#5d5d5d');
            }
          }
        }
      });
    }

    case 'water_still':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#2d6ce0', '#387df0', '#245dc9', '#4f91f7'], 301, true));

    case 'lava_still':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#d6460b', '#f26b16', '#fca521', '#ab2906', '#ffda59'], 309, true));

    case 'dispenser_front':
    case 'dropper_front':
    case 'crafter_front':
    case 'furnace_front':
      return makePixelCanvas((px) => {
        fillNoisePalette(px, ['#666666', '#797979', '#8a8a8a'], 321);
        const isDrop = id === 'dropper_front';
        const isFurnace = id === 'furnace_front';
        const isCrafter = id === 'crafter_front';
        if (isFurnace) {
          for (let y = 9; y <= 14; y++) for (let x = 4; x <= 11; x++) px(x, y, y === 13 ? '#f59220' : '#262626');
        } else {
          for (let y = 5; y <= 10; y++) {
            for (let x = 5; x <= 10; x++) {
              if (isDrop && y === 10 && x >= 7 && x <= 8) px(x, y, '#1b1b1b');
              else if (x >= 6 && x <= 9 && y >= 6 && y <= 9) px(x, y, isCrafter ? '#a34424' : '#181818');
              else px(x, y, '#3e3e3e');
            }
          }
        }
      });

    case 'hopper_top':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            px(x, y, x >= 2 && x <= 13 && y >= 2 && y <= 13 ? '#27272c' : '#585860');
          }
        }
      });

    case 'note_block':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            px(x, y, x === 0 || x === 15 || y === 0 || y === 15 ? '#4a2b17' : hash2(x, y, 333) > 0.5 ? '#75482b' : '#633c22');
          }
        }
        px(7, 5, '#e8e8e8'); px(8, 5, '#e8e8e8');
        for (let y = 6; y <= 10; y++) px(7, y, '#e8e8e8');
        px(6, 10, '#e8e8e8');
      });

    case 'target_top':
    case 'target_side':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const r = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
            if (r < 1.8) px(x, y, '#d62727');
            else if (r < 3.6) px(x, y, '#f4ede2');
            else if (r < 5.6) px(x, y, '#d62727');
            else px(x, y, '#e5dccb');
          }
        }
      });

    case 'daylight_detector':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            px(x, y, x <= 1 || x >= 14 || y <= 1 || y >= 14 ? '#6e583b' : (x + y) % 2 === 0 ? '#b7c7d9' : '#96acc7');
          }
        }
      });

    case 'sculk_sensor':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#072a33', '#0e4552', '#1393a3', '#23d5d5'], 347));

    case 'oak_door':
    case 'iron_door':
    case 'oak_trapdoor':
    case 'iron_trapdoor': {
      const iron = id.startsWith('iron');
      return makePixelCanvas((px) => {
        const a = iron ? '#dce1e6' : '#a8834d';
        const b = iron ? '#aeb5bd' : '#856436';
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const frame = x <= 2 || x >= 13 || y <= 2 || y >= 13;
            const hole = x >= 4 && x <= 11 && y >= 4 && y <= 11 && ((x >= 5 && x <= 7 && y >= 5 && y <= 7) || (x >= 9 && x <= 10 && y >= 9 && y <= 10));
            px(x, y, hole ? 'rgba(0,0,0,0.18)' : frame ? a : b);
          }
        }
      });
    }

    case 'end_crystal':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
            if (d <= 3.2) px(x, y, '#ff94ff');
            else if (d <= 5.8) px(x, y, '#d438eb');
            else if (d <= 7.2) px(x, y, '#f4ecff');
          }
        }
      });

    case 'bed_top':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            px(x, y, y < 5 ? '#f5f5f5' : (x + y) % 3 === 0 ? '#a82222' : '#c92e2e');
          }
        }
      });

    case 'respawn_anchor':
      return makePixelCanvas((px) => {
        fillNoisePalette(px, ['#1d1130', '#311a52'], 361);
        for (let y = 3; y <= 12; y++) for (let x = 3; x <= 12; x++) px(x, y, (x + y) % 2 === 0 ? '#8c3bf5' : '#bf6bff');
      });

    case 'iron_block':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, x === 0 || x === 15 || y === 0 || y === 15 ? '#a8a8a8' : '#dfdfdf');
      });
    case 'gold_block':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, x === 0 || x === 15 || y === 0 || y === 15 ? '#d49d1b' : '#fae04b');
      });
    case 'diamond_block':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, x === 0 || x === 15 || y === 0 || y === 15 ? '#3ab8b1' : '#65ece4');
      });
    case 'emerald_block':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, x === 0 || x === 15 || y === 0 || y === 15 ? '#1b9e45' : '#40db6f');
      });
    case 'copper_block':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, x === 0 || x === 15 || y === 0 || y === 15 ? '#9c5234' : '#c9714d');
      });
    case 'netherite_block':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#383338', '#453e45', '#524b52'], 388));
    case 'netherrack':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#592222', '#6e2a2a', '#823434', '#4d1b1b'], 391));
    case 'soul_sand':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#47372d', '#574337', '#664f42'], 397));
    case 'magma_block':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#521d12', '#9e3811', '#e86817', '#ffaa24'], 401));
    case 'ice':
      return makePixelCanvas((px) => fillNoisePalette(px, ['rgba(145,190,255,0.78)', 'rgba(170,210,255,0.82)', 'rgba(210,235,255,0.88)'], 409));
    case 'bricks':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const mortar = y % 4 === 0 || x % 8 === (Math.floor(y / 4) % 2 === 0 ? 0 : 4);
            px(x, y, mortar ? '#b8b0a4' : hash2(x, y, 419) > 0.5 ? '#9e4d3b' : '#8a3e2e');
          }
        }
      });
    case 'stone_bricks':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const seam = y % 8 === 0 || x % 8 === (y < 8 ? 0 : 4);
            px(x, y, seam ? '#545454' : hash2(x, y, 421) > 0.5 ? '#828282' : '#737373');
          }
        }
      });
    case 'bookshelf':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            if (y < 2 || y >= 14 || y === 7 || y === 8) px(x, y, '#9e7844');
            else px(x, y, ['#c93b2b', '#336dc9', '#3ca84d', '#d6b23a'][Math.floor(x / 3) % 4]);
          }
        }
      });
    case 'crafting_table_top':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            px(x, y, x % 4 === 0 || y % 4 === 0 ? '#4d3319' : '#9c6e3e');
          }
        }
      });
    case 'chest_front':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const rim = x === 0 || x === 15 || y === 0 || y === 15 || y === 5;
            const latch = x >= 6 && x <= 9 && y >= 4 && y <= 7;
            px(x, y, latch ? '#d4d4d4' : rim ? '#3a2711' : '#a87834');
          }
        }
      });
    case 'sea_lantern':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#9ecbc3', '#bfe8df', '#e3f9f5'], 441));
    case 'glowstone':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#8f692b', '#c99844', '#f2cf72', '#ffeaa3'], 449));
    case 'quartz_block':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#e8e3da', '#efeae2', '#ddd7ce'], 457));
    case 'end_stone':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#d5d89e', '#e2e4b0', '#c7ca8d'], 461, true));
    case 'purpur_block':
      return makePixelCanvas((px) => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) px(x, y, x % 8 === 0 || y % 8 === 0 ? '#855885' : '#a87ca8');
      });
    case 'amethyst_block':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#6e469e', '#8e63ba', '#b689e6'], 467));
    case 'moss_block':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#476325', '#5a7d31', '#6e943e'], 479));
    case 'prismarine':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#498279', '#5fa096', '#79baae'], 487));
    case 'white_wool':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#e6e6e6', '#ededed', '#dcdcdc'], 491));
    case 'red_wool':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#8f231e', '#a62c26', '#bd3730'], 499));
    case 'blue_wool':
      return makePixelCanvas((px) => fillNoisePalette(px, ['#2d3085', '#363b9e', '#4348b5'], 503));

    case 'minecart':
    case 'tnt_minecart':
    case 'chest_minecart':
    case 'hopper_minecart':
    case 'furnace_minecart':
      return makePixelCanvas((px) => {
        const hasTnt = id === 'tnt_minecart';
        const hasChest = id === 'chest_minecart';
        const hasHopper = id === 'hopper_minecart';
        const hasFurnace = id === 'furnace_minecart';
        // Iron cart hull (y=8..13, x=2..13)
        for (let y = 8; y <= 13; y++) {
          for (let x = 2; x <= 13; x++) {
            const rim = x === 2 || x === 13 || y === 13;
            px(x, y, rim ? '#3a3d42' : (x + y) % 2 === 0 ? '#6f747d' : '#585c63');
          }
        }
        // Payload sitting inside cart (y=3..7)
        if (hasTnt) {
          for (let y = 3; y <= 7; y++) {
            for (let x = 4; x <= 11; x++) {
              px(x, y, y === 5 ? '#f2f2f2' : x % 2 === 0 ? '#cf2a1b' : '#b32014');
            }
          }
        } else if (hasChest) {
          for (let y = 3; y <= 7; y++) for (let x = 4; x <= 11; x++) px(x, y, y === 5 && x >= 7 && x <= 8 ? '#d6d6d6' : '#a87834');
        } else if (hasHopper) {
          for (let y = 3; y <= 7; y++) for (let x = 4; x <= 11; x++) px(x, y, '#47474f');
        } else if (hasFurnace) {
          for (let y = 3; y <= 7; y++) for (let x = 4; x <= 11; x++) px(x, y, y === 6 && x >= 6 && x <= 9 ? '#f59220' : '#6c6c6c');
        }
      });

    case 'arrow':
      return makePixelCanvas((px) => {
        for (let i = 3; i <= 12; i++) px(i, 15 - i, '#7d5b34');
        px(12, 2, '#b8c0c8'); px(13, 2, '#dce2e8'); px(13, 3, '#b8c0c8'); px(11, 3, '#8e969e');
        px(3, 12, '#f0f0f0'); px(2, 12, '#f0f0f0'); px(3, 13, '#f0f0f0');
      });

    case 'ender_pearl':
      return makePixelCanvas((px) => {
        for (let y = 3; y <= 12; y++) {
          for (let x = 3; x <= 12; x++) {
            const d = Math.hypot(x - 7.5, y - 7.5);
            if (d <= 2.3) px(x, y, '#8ef5e1');
            else if (d <= 4.3) px(x, y, '#178778');
            else if (d <= 5.2) px(x, y, '#0a3b34');
          }
        }
      });

    case 'wind_charge':
      return makePixelCanvas((px) => {
        for (let y = 3; y <= 12; y++) {
          for (let x = 3; x <= 12; x++) {
            const d = Math.hypot(x - 7.5, y - 7.5);
            if (d <= 2.8) px(x, y, '#effaff');
            else if (d <= 5.0) px(x, y, '#9be0f7');
          }
        }
      });

    case 'trident':
      return makePixelCanvas((px) => {
        for (let i = 3; i <= 12; i++) px(i, 15 - i, '#46b5a7');
        px(11, 2, '#d8f5f0'); px(13, 4, '#d8f5f0'); px(13, 2, '#ffffff');
      });

    case 'snowball':
      return makePixelCanvas((px) => {
        for (let y = 3; y <= 12; y++) {
          for (let x = 3; x <= 12; x++) {
            const d = Math.hypot(x - 7.5, y - 7.5);
            if (d <= 3.6) px(x, y, '#ffffff');
            else if (d <= 4.8) px(x, y, '#b8d4e8');
          }
        }
      });

    case 'fire_charge':
      return makePixelCanvas((px) => {
        for (let y = 3; y <= 12; y++) {
          for (let x = 3; x <= 12; x++) {
            const d = Math.hypot(x - 7.5, y - 7.5);
            if (d <= 2.4) px(x, y, '#ffe478');
            else if (d <= 4.2) px(x, y, '#f56a18');
            else if (d <= 5.2) px(x, y, '#73180c');
          }
        }
      });
  }
}

export interface MinecraftTextureSet {
  textures: Record<MinecraftTextureId, THREE.CanvasTexture>;
  iconUrls: Partial<Record<RedstoneBlockType, string>>;
  itemIconUrls: Partial<Record<MinecraftTextureId, string>>;
  dispose: () => void;
}

const MCASSET_BASE = 'https://assets.mcasset.cloud/1.21.4/';

export function createMinecraftTextureSet(maxAnisotropy = 4, hydrateRemoteVanilla = true): MinecraftTextureSet {
  const ids = Object.keys(MINECRAFT_WIKI_TEXTURE_NAMES) as MinecraftTextureId[];
  const textures = {} as Record<MinecraftTextureId, THREE.CanvasTexture>;
  const canvases = {} as Record<MinecraftTextureId, HTMLCanvasElement>;

  for (const id of ids) {
    const c = createMinecraftPixelCanvas(id);
    canvases[id] = c;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.anisotropy = Math.max(1, Math.min(4, maxAnisotropy));
    tex.needsUpdate = true;
    textures[id] = tex;

    // Non-blocking vanilla PNG hydration from Resource Pack layout (`assets/minecraft/textures/...`)
    if (hydrateRemoteVanilla && typeof Image !== 'undefined') {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const ctx = c.getContext('2d');
        if (!ctx) return;
        ctx.clearRect(0, 0, 16, 16);
        // Crop top 16x16 frame so animated strips (water_still/lava_still) stay crisp
        const srcW = Math.min(16, img.naturalWidth || 16);
        const srcH = Math.min(16, img.naturalHeight || 16);
        ctx.drawImage(img, 0, 0, srcW, srcH, 0, 0, 16, 16);
        tex.needsUpdate = true;
      };
      img.onerror = () => {
        // Silent fallback keeps procedural pixel-art canvas intact
      };
      img.src = `${MCASSET_BASE}${getResourcePackTexturePath(id)}`;
    }
  }

  const iconIdForBlock: Partial<Record<RedstoneBlockType, MinecraftTextureId>> = {
    redstone_dust: 'redstone_dust_icon',
    redstone_torch: 'redstone_torch_on',
    repeater: 'repeater_on',
    comparator: 'comparator_on',
    lever: 'cobblestone',
    button: 'stone',
    oak_pressure_plate: 'oak_planks',
    stone_pressure_plate: 'stone',
    redstone_block: 'redstone_block',
    target: 'target_top',
    daylight_detector: 'daylight_detector',
    sculk_sensor: 'sculk_sensor',
    lightning_rod: 'copper_block',
    lectern: 'bookshelf',
    redstone_lamp: 'redstone_lamp_on',
    copper_bulb: 'copper_bulb_on',
    piston: 'piston_top_normal',
    sticky_piston: 'piston_top_sticky',
    observer: 'observer_front',
    dispenser: 'dispenser_front',
    dropper: 'dropper_front',
    crafter: 'crafter_front',
    hopper: 'hopper_top',
    note_block: 'note_block',
    oak_door: 'oak_door',
    iron_door: 'iron_door',
    oak_trapdoor: 'oak_trapdoor',
    iron_trapdoor: 'iron_trapdoor',
    fence_gate: 'oak_planks',
    rail: 'rail',
    powered_rail: 'powered_rail_on',
    detector_rail: 'detector_rail_on',
    activator_rail: 'activator_rail_on',
    water: 'water_still',
    lava: 'lava_still',
    tnt: 'tnt_side',
    end_crystal: 'end_crystal',
    bed: 'bed_top',
    respawn_anchor: 'respawn_anchor',
    slime_block: 'slime_block',
    honey_block: 'honey_block',
    glazed_terracotta: 'glazed_terracotta',
    obsidian: 'obsidian',
    crying_obsidian: 'crying_obsidian',
    bedrock: 'bedrock',
    oak_planks: 'oak_planks',
    oak_log: 'oak_log_side',
    stone: 'stone',
    cobblestone: 'cobblestone',
    deepslate: 'deepslate',
    grass: 'grass_side',
    dirt: 'dirt',
    sand: 'sand',
    gravel: 'gravel',
    glass: 'glass',
    iron_block: 'iron_block',
    gold_block: 'gold_block',
    diamond_block: 'diamond_block',
    emerald_block: 'emerald_block',
    copper_block: 'copper_block',
    netherite_block: 'netherite_block',
    netherrack: 'netherrack',
    soul_sand: 'soul_sand',
    magma_block: 'magma_block',
    ice: 'ice',
    packed_ice: 'ice',
    blue_ice: 'ice',
    white_wool: 'white_wool',
    red_wool: 'red_wool',
    blue_wool: 'blue_wool',
    bricks: 'bricks',
    stone_bricks: 'stone_bricks',
    bookshelf: 'bookshelf',
    crafting_table: 'crafting_table_top',
    furnace: 'furnace_front',
    chest: 'chest_front',
    barrel: 'oak_planks',
    beacon: 'diamond_block',
    sea_lantern: 'sea_lantern',
    glowstone: 'glowstone',
    quartz_block: 'quartz_block',
    end_stone: 'end_stone',
    purpur_block: 'purpur_block',
    amethyst_block: 'amethyst_block',
    moss_block: 'moss_block',
    prismarine: 'prismarine',
  };

  const iconUrls: Partial<Record<RedstoneBlockType, string>> = {};
  (Object.keys(iconIdForBlock) as RedstoneBlockType[]).forEach((blkType) => {
    const tid = iconIdForBlock[blkType]!;
    if (canvases[tid]) {
      iconUrls[blkType] = canvases[tid].toDataURL('image/png');
    }
  });

  const makeStairIconUrl = (baseId: MinecraftTextureId): string | undefined => {
    const base = canvases[baseId];
    if (!base) return undefined;
    const sc = document.createElement('canvas');
    sc.width = 16;
    sc.height = 16;
    const ctx = sc.getContext('2d');
    if (!ctx) return undefined;
    ctx.drawImage(base, 0, 0);
    // Carve top-left quadrant out to form a classic stepped Minecraft stair silhouette
    ctx.clearRect(0, 0, 8, 8);
    // Subtle step highlight & shadow along the stair riser/tread
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, 8, 8, 1);
    ctx.fillRect(8, 0, 8, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.34)';
    ctx.fillRect(8, 1, 1, 8);
    ctx.fillRect(0, 15, 16, 1);
    return sc.toDataURL('image/png');
  };

  const stairBaseMap: Array<[RedstoneBlockType, MinecraftTextureId]> = [
    ['oak_stairs', 'oak_planks'],
    ['stone_stairs', 'stone'],
    ['cobblestone_stairs', 'cobblestone'],
    ['stone_brick_stairs', 'stone_bricks'],
    ['quartz_stairs', 'quartz_block'],
    ['brick_stairs', 'bricks'],
  ];
  for (const [stairType, baseTex] of stairBaseMap) {
    const url = makeStairIconUrl(baseTex);
    if (url) iconUrls[stairType] = url;
  }

  const itemIconUrls: Partial<Record<MinecraftTextureId, string>> = {};
  for (const id of ids) {
    itemIconUrls[id] = canvases[id].toDataURL('image/png');
  }

  return {
    textures,
    iconUrls,
    itemIconUrls,
    dispose: () => {
      for (const id of ids) {
        textures[id]?.dispose();
      }
    },
  };
}
