export type RedstoneFacing = 'n' | 's' | 'e' | 'w' | 'up' | 'down';
export type HorizontalFacing = 'n' | 's' | 'e' | 'w';

export type RedstoneBlockCategory =
  | 'power'
  | 'logic'
  | 'mechanism'
  | 'rail'
  | 'liquid'
  | 'explosive'
  | 'building';

export type RedstoneBlockType =
  | 'air'
  | 'grass'
  | 'dirt'
  | 'stone'
  | 'cobblestone'
  | 'deepslate'
  | 'oak_planks'
  | 'oak_log'
  | 'glass'
  | 'sand'
  | 'gravel'
  | 'bedrock'
  | 'obsidian'
  | 'crying_obsidian'
  | 'slime_block'
  | 'honey_block'
  | 'glazed_terracotta'
  | 'redstone_block'
  | 'redstone_dust'
  | 'redstone_torch'
  | 'repeater'
  | 'comparator'
  | 'lever'
  | 'button'
  | 'oak_pressure_plate'
  | 'stone_pressure_plate'
  | 'redstone_lamp'
  | 'copper_bulb'
  | 'piston'
  | 'sticky_piston'
  | 'observer'
  | 'dispenser'
  | 'dropper'
  | 'crafter'
  | 'hopper'
  | 'note_block'
  | 'target'
  | 'daylight_detector'
  | 'sculk_sensor'
  | 'lightning_rod'
  | 'lectern'
  | 'oak_door'
  | 'iron_door'
  | 'oak_trapdoor'
  | 'iron_trapdoor'
  | 'fence_gate'
  | 'rail'
  | 'powered_rail'
  | 'detector_rail'
  | 'activator_rail'
  | 'water'
  | 'lava'
  | 'tnt'
  | 'end_crystal'
  | 'bed'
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
  | 'packed_ice'
  | 'blue_ice'
  | 'white_wool'
  | 'red_wool'
  | 'blue_wool'
  | 'white_concrete'
  | 'red_concrete'
  | 'lime_concrete'
  | 'yellow_concrete'
  | 'black_concrete'
  | 'bricks'
  | 'stone_bricks'
  | 'bookshelf'
  | 'crafting_table'
  | 'furnace'
  | 'chest'
  | 'barrel'
  | 'beacon'
  | 'sea_lantern'
  | 'glowstone'
  | 'hay_block'
  | 'moss_block'
  | 'amethyst_block'
  | 'quartz_block'
  | 'end_stone'
  | 'purpur_block'
  | 'prismarine'
  | 'basalt'
  | 'tuff'
  | 'oak_stairs'
  | 'stone_stairs'
  | 'cobblestone_stairs'
  | 'stone_brick_stairs'
  | 'quartz_stairs'
  | 'brick_stairs'
  | 'custom_block';

export interface MinecraftBlockMeta {
  type: RedstoneBlockType;
  minecraftId: string;
  label: string;
  shortLabel: string;
  category: RedstoneBlockCategory;
  directional: boolean;
  solidConductor: boolean;
  fullBlock: boolean;
  blastResistance: number;
  immovable: boolean;
  nonStick?: boolean; // Glazed terracotta: pushed by piston, never stuck to slime/honey
  transparent?: boolean;
  liquid?: boolean;
  rail?: boolean;
  hexColor: string;
}

export const FULL_MINECRAFT_CATALOG: MinecraftBlockMeta[] = [
  // Power & Redstone
  { type: 'redstone_dust', minecraftId: 'minecraft:redstone_wire', label: 'Bụi Redstone (Dây dẫn)', shortLabel: 'Dây', category: 'power', directional: false, solidConductor: false, fullBlock: false, blastResistance: 0, immovable: false, transparent: true, hexColor: '#dc1b0c' },
  { type: 'redstone_torch', minecraftId: 'minecraft:redstone_torch', label: 'Đuốc Redstone (Cổng NOT)', shortLabel: 'Đuốc', category: 'power', directional: true, solidConductor: false, fullBlock: false, blastResistance: 0, immovable: false, transparent: true, hexColor: '#ff3314' },
  { type: 'repeater', minecraftId: 'minecraft:repeater', label: 'Repeater (Khuếch đại & Trễ 1–4t)', shortLabel: 'Repeater', category: 'logic', directional: true, solidConductor: false, fullBlock: false, blastResistance: 0, immovable: false, transparent: true, hexColor: '#9b9b9b' },
  { type: 'comparator', minecraftId: 'minecraft:comparator', label: 'Comparator (So sánh / Trừ)', shortLabel: 'Compar', category: 'logic', directional: true, solidConductor: false, fullBlock: false, blastResistance: 0, immovable: false, transparent: true, hexColor: '#8d8d8d' },
  { type: 'lever', minecraftId: 'minecraft:lever', label: 'Cần gạt (Công tắc)', shortLabel: 'Cần gạt', category: 'power', directional: true, solidConductor: false, fullBlock: false, blastResistance: 0.5, immovable: false, transparent: true, hexColor: '#7a5c3a' },
  { type: 'button', minecraftId: 'minecraft:stone_button', label: 'Nút bấm đá (Xung 10 tick)', shortLabel: 'Nút bấm', category: 'power', directional: true, solidConductor: false, fullBlock: false, blastResistance: 0.5, immovable: false, transparent: true, hexColor: '#8f8f8f' },
  { type: 'oak_pressure_plate', minecraftId: 'minecraft:oak_pressure_plate', label: 'Bàn đạp gỗ', shortLabel: 'Đạp Gỗ', category: 'power', directional: false, solidConductor: false, fullBlock: false, blastResistance: 0.5, immovable: false, transparent: true, hexColor: '#b38c52' },
  { type: 'stone_pressure_plate', minecraftId: 'minecraft:stone_pressure_plate', label: 'Bàn đạp đá', shortLabel: 'Đạp Đá', category: 'power', directional: false, solidConductor: false, fullBlock: false, blastResistance: 0.5, immovable: false, transparent: true, hexColor: '#878787' },
  { type: 'redstone_block', minecraftId: 'minecraft:redstone_block', label: 'Khối Redstone (Nguồn 15)', shortLabel: 'Khối RS', category: 'power', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#ba1609' },
  { type: 'target', minecraftId: 'minecraft:target', label: 'Khối Bia Đích (Phát xung khi tên trúng)', shortLabel: 'Bia Đích', category: 'power', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.5, immovable: false, hexColor: '#e2d7c2' },
  { type: 'daylight_detector', minecraftId: 'minecraft:daylight_detector', label: 'Cảm biến ánh sáng', shortLabel: 'Daylight', category: 'power', directional: false, solidConductor: false, fullBlock: false, blastResistance: 0.2, immovable: false, transparent: true, hexColor: '#b8a989' },
  { type: 'sculk_sensor', minecraftId: 'minecraft:sculk_sensor', label: 'Sculk Sensor (Cảm biến rung)', shortLabel: 'Sculk', category: 'logic', directional: false, solidConductor: false, fullBlock: false, blastResistance: 1.5, immovable: false, transparent: true, hexColor: '#0c3e48' },
  { type: 'lightning_rod', minecraftId: 'minecraft:lightning_rod', label: 'Cột thu lôi (Đồng)', shortLabel: 'Thu lôi', category: 'power', directional: true, solidConductor: false, fullBlock: false, blastResistance: 6, immovable: false, transparent: true, hexColor: '#c87049' },
  { type: 'lectern', minecraftId: 'minecraft:lectern', label: 'Bục đọc sách (Phát tín hiệu)', shortLabel: 'Lectern', category: 'power', directional: true, solidConductor: false, fullBlock: false, blastResistance: 2.5, immovable: false, transparent: true, hexColor: '#9c7742' },

  // Mechanisms
  { type: 'redstone_lamp', minecraftId: 'minecraft:redstone_lamp', label: 'Đèn Redstone', shortLabel: 'Đèn', category: 'mechanism', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.3, immovable: false, hexColor: '#6d4b2b' },
  { type: 'copper_bulb', minecraftId: 'minecraft:copper_bulb', label: 'Đèn Đồng (T-FlipFlop 1 khối)', shortLabel: 'Đèn Đồng', category: 'mechanism', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#b46a44' },
  { type: 'piston', minecraftId: 'minecraft:piston', label: 'Piston thường', shortLabel: 'Piston', category: 'mechanism', directional: true, solidConductor: false, fullBlock: true, blastResistance: 1.5, immovable: false, hexColor: '#9b7b48' },
  { type: 'sticky_piston', minecraftId: 'minecraft:sticky_piston', label: 'Piston dính (Kéo block)', shortLabel: 'P.Dính', category: 'mechanism', directional: true, solidConductor: false, fullBlock: true, blastResistance: 1.5, immovable: false, hexColor: '#76b355' },
  { type: 'observer', minecraftId: 'minecraft:observer', label: 'Observer (Phát hiện đổi trạng thái)', shortLabel: 'Observer', category: 'logic', directional: true, solidConductor: false, fullBlock: true, blastResistance: 3, immovable: false, hexColor: '#626262' },
  { type: 'dispenser', minecraftId: 'minecraft:dispenser', label: 'Máy phân phát (Bắn Arrow/TNT)', shortLabel: 'Dispenser', category: 'mechanism', directional: true, solidConductor: true, fullBlock: true, blastResistance: 3.5, immovable: true, hexColor: '#757575' },
  { type: 'dropper', minecraftId: 'minecraft:dropper', label: 'Máy nhả vật phẩm', shortLabel: 'Dropper', category: 'mechanism', directional: true, solidConductor: true, fullBlock: true, blastResistance: 3.5, immovable: true, hexColor: '#7b7b7b' },
  { type: 'hopper', minecraftId: 'minecraft:hopper', label: 'Phễu Hopper', shortLabel: 'Hopper', category: 'mechanism', directional: true, solidConductor: false, fullBlock: false, blastResistance: 4.8, immovable: true, transparent: true, hexColor: '#4c4c52' },
  { type: 'note_block', minecraftId: 'minecraft:note_block', label: 'Khối Nhạc (Note Block)', shortLabel: 'Nhạc', category: 'mechanism', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.8, immovable: false, hexColor: '#6b422a' },
  { type: 'oak_door', minecraftId: 'minecraft:oak_door', label: 'Cửa Gỗ sồi', shortLabel: 'Cửa Gỗ', category: 'mechanism', directional: true, solidConductor: false, fullBlock: false, blastResistance: 3, immovable: true, transparent: true, hexColor: '#9e7a48' },
  { type: 'iron_door', minecraftId: 'minecraft:iron_door', label: 'Cửa Sắt (Mở bằng Redstone)', shortLabel: 'Cửa Sắt', category: 'mechanism', directional: true, solidConductor: false, fullBlock: false, blastResistance: 5, immovable: true, transparent: true, hexColor: '#c9cfd4' },
  { type: 'oak_trapdoor', minecraftId: 'minecraft:oak_trapdoor', label: 'Cửa sập Gỗ', shortLabel: 'Sập Gỗ', category: 'mechanism', directional: true, solidConductor: false, fullBlock: false, blastResistance: 3, immovable: false, transparent: true, hexColor: '#9a7744' },
  { type: 'iron_trapdoor', minecraftId: 'minecraft:iron_trapdoor', label: 'Cửa sập Sắt', shortLabel: 'Sập Sắt', category: 'mechanism', directional: true, solidConductor: false, fullBlock: false, blastResistance: 5, immovable: false, transparent: true, hexColor: '#d0d5da' },
  { type: 'fence_gate', minecraftId: 'minecraft:oak_fence_gate', label: 'Cổng hàng rào', shortLabel: 'Cổng rào', category: 'mechanism', directional: true, solidConductor: false, fullBlock: false, blastResistance: 3, immovable: false, transparent: true, hexColor: '#a7824d' },

  // Rails
  { type: 'rail', minecraftId: 'minecraft:rail', label: 'Đường ray thường', shortLabel: 'Ray', category: 'rail', directional: true, solidConductor: false, fullBlock: false, blastResistance: 0.7, immovable: false, transparent: true, rail: true, hexColor: '#8d714a' },
  { type: 'powered_rail', minecraftId: 'minecraft:powered_rail', label: 'Ray Tăng Tốc (Powered Rail)', shortLabel: 'Ray Điện', category: 'rail', directional: true, solidConductor: false, fullBlock: false, blastResistance: 0.7, immovable: false, transparent: true, rail: true, hexColor: '#d4a635' },
  { type: 'detector_rail', minecraftId: 'minecraft:detector_rail', label: 'Ray Cảm Biến (Detector Rail)', shortLabel: 'Ray CB', category: 'rail', directional: true, solidConductor: false, fullBlock: false, blastResistance: 0.7, immovable: false, transparent: true, rail: true, hexColor: '#aa3737' },
  { type: 'activator_rail', minecraftId: 'minecraft:activator_rail', label: 'Ray Kích Hoạt (Activator Rail)', shortLabel: 'Ray KH', category: 'rail', directional: true, solidConductor: false, fullBlock: false, blastResistance: 0.7, immovable: false, transparent: true, rail: true, hexColor: '#944334' },

  // Liquids
  { type: 'water', minecraftId: 'minecraft:water', label: 'Nước (Chống nổ TNT phá block)', shortLabel: 'Nước', category: 'liquid', directional: false, solidConductor: false, fullBlock: false, blastResistance: 100, immovable: false, transparent: true, liquid: true, hexColor: '#3074eb' },
  { type: 'lava', minecraftId: 'minecraft:lava', label: 'Dung nham Lava (Chống nổ + Châm TNT)', shortLabel: 'Lava', category: 'liquid', directional: false, solidConductor: false, fullBlock: false, blastResistance: 100, immovable: false, transparent: true, liquid: true, hexColor: '#e65b10' },

  // Explosives
  { type: 'tnt', minecraftId: 'minecraft:tnt', label: 'TNT (Nổ P=4.0, k=1.0)', shortLabel: 'TNT', category: 'explosive', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0, immovable: false, hexColor: '#d02d1c' },
  { type: 'end_crystal', minecraftId: 'minecraft:end_crystal', label: 'End Crystal (Nổ P=6.0, bán kính 12)', shortLabel: 'Crystal', category: 'explosive', directional: false, solidConductor: false, fullBlock: false, blastResistance: 0, immovable: true, transparent: true, hexColor: '#e55ce8' },
  { type: 'bed', minecraftId: 'minecraft:red_bed', label: 'Giường (Nổ P=5.0 ở Nether/End)', shortLabel: 'Giường', category: 'explosive', directional: true, solidConductor: false, fullBlock: false, blastResistance: 0.2, immovable: true, transparent: true, hexColor: '#b32824' },
  { type: 'respawn_anchor', minecraftId: 'minecraft:respawn_anchor', label: 'Respawn Anchor (Nổ P=5.0 Overworld/End)', shortLabel: 'Anchor', category: 'explosive', directional: false, solidConductor: true, fullBlock: true, blastResistance: 1200, immovable: true, hexColor: '#48227a' },

  // Special Redstone Movement Blocks
  { type: 'slime_block', minecraftId: 'minecraft:slime_block', label: 'Khối Slime (Dính chùm ≤12)', shortLabel: 'Slime', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0, immovable: false, transparent: true, hexColor: '#76c459' },
  { type: 'honey_block', minecraftId: 'minecraft:honey_block', label: 'Khối Mật Ong (Không dính Slime)', shortLabel: 'Mật Ong', category: 'building', directional: false, solidConductor: false, fullBlock: true, blastResistance: 0, immovable: false, transparent: true, hexColor: '#e8a431' },
  { type: 'glazed_terracotta', minecraftId: 'minecraft:magenta_glazed_terracotta', label: 'Gạch Men (Không dính Slime/Mật)', shortLabel: 'Gạch Men', category: 'building', directional: true, solidConductor: true, fullBlock: true, blastResistance: 1.4, immovable: false, nonStick: true, hexColor: '#b553a7' },
  { type: 'obsidian', minecraftId: 'minecraft:obsidian', label: 'Obsidian (Chống nổ 1200 & Không đẩy)', shortLabel: 'Obsidian', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 1200, immovable: true, hexColor: '#191326' },
  { type: 'crying_obsidian', minecraftId: 'minecraft:crying_obsidian', label: 'Obsidian Khóc (Chống nổ 1200)', shortLabel: 'Obs.Khóc', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 1200, immovable: true, hexColor: '#3b1670' },
  { type: 'bedrock', minecraftId: 'minecraft:bedrock', label: 'Đá nền Bedrock (Bất hoại)', shortLabel: 'Bedrock', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 3600000, immovable: true, hexColor: '#4e4e4e' },

  // General Building & All-Game Blocks
  { type: 'oak_planks', minecraftId: 'minecraft:oak_planks', label: 'Gỗ sồi (Dẫn điện)', shortLabel: 'Gỗ sồi', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 3, immovable: false, hexColor: '#a9854f' },
  { type: 'stone', minecraftId: 'minecraft:stone', label: 'Đá (Dẫn điện)', shortLabel: 'Đá', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#7d7d7d' },
  { type: 'cobblestone', minecraftId: 'minecraft:cobblestone', label: 'Đá cuội Cobblestone', shortLabel: 'Đá cuội', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#6f6f6f' },
  { type: 'deepslate', minecraftId: 'minecraft:deepslate', label: 'Đá sâu Deepslate', shortLabel: 'Deepslate', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#49494f' },
  { type: 'grass', minecraftId: 'minecraft:grass_block', label: 'Khối Cỏ', shortLabel: 'Cỏ', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.6, immovable: false, hexColor: '#639a3f' },
  { type: 'dirt', minecraftId: 'minecraft:dirt', label: 'Đất', shortLabel: 'Đất', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.5, immovable: false, hexColor: '#866043' },
  { type: 'oak_log', minecraftId: 'minecraft:oak_log', label: 'Thân cây sồi', shortLabel: 'Gỗ tròn', category: 'building', directional: true, solidConductor: true, fullBlock: true, blastResistance: 2, immovable: false, hexColor: '#6d5533' },
  { type: 'glass', minecraftId: 'minecraft:glass', label: 'Kính (Trong suốt / Không dẫn điện)', shortLabel: 'Kính', category: 'building', directional: false, solidConductor: false, fullBlock: true, blastResistance: 0.3, immovable: false, transparent: true, hexColor: '#b7dce6' },
  { type: 'sand', minecraftId: 'minecraft:sand', label: 'Cát', shortLabel: 'Cát', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.5, immovable: false, hexColor: '#d9cf9f' },
  { type: 'gravel', minecraftId: 'minecraft:gravel', label: 'Sỏi', shortLabel: 'Sỏi', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.6, immovable: false, hexColor: '#807b79' },
  { type: 'iron_block', minecraftId: 'minecraft:iron_block', label: 'Khối Sắt', shortLabel: 'Sắt', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#d9d9d9' },
  { type: 'gold_block', minecraftId: 'minecraft:gold_block', label: 'Khối Vàng', shortLabel: 'Vàng', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#f3d03e' },
  { type: 'diamond_block', minecraftId: 'minecraft:diamond_block', label: 'Khối Kim Cương', shortLabel: 'KimCương', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#56ded8' },
  { type: 'emerald_block', minecraftId: 'minecraft:emerald_block', label: 'Khối Ngọc Lục Bảo', shortLabel: 'Lục Bảo', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#37c966' },
  { type: 'copper_block', minecraftId: 'minecraft:copper_block', label: 'Khối Đồng', shortLabel: 'Đồng', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#c06d4d' },
  { type: 'netherite_block', minecraftId: 'minecraft:netherite_block', label: 'Khối Netherite (Chống nổ 1200)', shortLabel: 'Netherite', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 1200, immovable: false, hexColor: '#443f44' },
  { type: 'netherrack', minecraftId: 'minecraft:netherrack', label: 'Đá Địa Ngục Netherrack', shortLabel: 'Netherrack', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.4, immovable: false, hexColor: '#692d2d' },
  { type: 'soul_sand', minecraftId: 'minecraft:soul_sand', label: 'Cát Linh Hồn', shortLabel: 'SoulSand', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.5, immovable: false, hexColor: '#534034' },
  { type: 'magma_block', minecraftId: 'minecraft:magma_block', label: 'Khối Magma', shortLabel: 'Magma', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.5, immovable: false, hexColor: '#8d3e18' },
  { type: 'ice', minecraftId: 'minecraft:ice', label: 'Băng (Trơn)', shortLabel: 'Băng', category: 'building', directional: false, solidConductor: false, fullBlock: true, blastResistance: 0.5, immovable: false, transparent: true, hexColor: '#91b8f7' },
  { type: 'packed_ice', minecraftId: 'minecraft:packed_ice', label: 'Băng nén', shortLabel: 'Băng Nén', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.5, immovable: false, hexColor: '#8cb3ef' },
  { type: 'blue_ice', minecraftId: 'minecraft:blue_ice', label: 'Băng xanh (Siêu trơn)', shortLabel: 'Băng Xanh', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 2.8, immovable: false, hexColor: '#73a6f7' },
  { type: 'white_wool', minecraftId: 'minecraft:white_wool', label: 'Len Trắng', shortLabel: 'Len Trắng', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.8, immovable: false, hexColor: '#e8e8e8' },
  { type: 'red_wool', minecraftId: 'minecraft:red_wool', label: 'Len Đỏ', shortLabel: 'Len Đỏ', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.8, immovable: false, hexColor: '#9e2822' },
  { type: 'blue_wool', minecraftId: 'minecraft:blue_wool', label: 'Len Xanh dương', shortLabel: 'Len Xanh', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.8, immovable: false, hexColor: '#343898' },
  { type: 'white_concrete', minecraftId: 'minecraft:white_concrete', label: 'Bê tông Trắng', shortLabel: 'BT Trắng', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 1.8, immovable: false, hexColor: '#cfd5d6' },
  { type: 'red_concrete', minecraftId: 'minecraft:red_concrete', label: 'Bê tông Đỏ', shortLabel: 'BT Đỏ', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 1.8, immovable: false, hexColor: '#8e2121' },
  { type: 'lime_concrete', minecraftId: 'minecraft:lime_concrete', label: 'Bê tông Xanh lá', shortLabel: 'BT Lá', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 1.8, immovable: false, hexColor: '#5ea919' },
  { type: 'yellow_concrete', minecraftId: 'minecraft:yellow_concrete', label: 'Bê tông Vàng', shortLabel: 'BT Vàng', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 1.8, immovable: false, hexColor: '#f1af15' },
  { type: 'black_concrete', minecraftId: 'minecraft:black_concrete', label: 'Bê tông Đen', shortLabel: 'BT Đen', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 1.8, immovable: false, hexColor: '#14151a' },
  { type: 'bricks', minecraftId: 'minecraft:bricks', label: 'Gạch đỏ', shortLabel: 'Gạch', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#924838' },
  { type: 'stone_bricks', minecraftId: 'minecraft:stone_bricks', label: 'Đá gạch Stone Bricks', shortLabel: 'Đá Gạch', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#7a7a7a' },
  { type: 'bookshelf', minecraftId: 'minecraft:bookshelf', label: 'Kệ sách', shortLabel: 'Kệ sách', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 1.5, immovable: false, hexColor: '#8a623a' },
  { type: 'crafting_table', minecraftId: 'minecraft:crafting_table', label: 'Bàn chế tạo', shortLabel: 'Chế tạo', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 2.5, immovable: false, hexColor: '#986942' },
  { type: 'furnace', minecraftId: 'minecraft:furnace', label: 'Lò nung', shortLabel: 'Lò nung', category: 'building', directional: true, solidConductor: true, fullBlock: true, blastResistance: 3.5, immovable: true, hexColor: '#6f6f6f' },
  { type: 'chest', minecraftId: 'minecraft:chest', label: 'Rương đồ (Tín hiệu Comparator)', shortLabel: 'Rương', category: 'building', directional: true, solidConductor: false, fullBlock: false, blastResistance: 2.5, immovable: true, transparent: true, hexColor: '#a27332' },
  { type: 'barrel', minecraftId: 'minecraft:barrel', label: 'Thùng gỗ Barrel', shortLabel: 'Thùng', category: 'building', directional: true, solidConductor: true, fullBlock: true, blastResistance: 2.5, immovable: false, hexColor: '#85643a' },
  { type: 'beacon', minecraftId: 'minecraft:beacon', label: 'Đèn hiệu Beacon', shortLabel: 'Beacon', category: 'building', directional: false, solidConductor: false, fullBlock: true, blastResistance: 3, immovable: false, transparent: true, hexColor: '#79d6cf' },
  { type: 'sea_lantern', minecraftId: 'minecraft:sea_lantern', label: 'Đèn biển Sea Lantern', shortLabel: 'SeaLantern', category: 'building', directional: false, solidConductor: false, fullBlock: true, blastResistance: 0.3, immovable: false, transparent: true, hexColor: '#a4d3c9' },
  { type: 'glowstone', minecraftId: 'minecraft:glowstone', label: 'Đá phát sáng Glowstone', shortLabel: 'Glowstone', category: 'building', directional: false, solidConductor: false, fullBlock: true, blastResistance: 0.3, immovable: false, transparent: true, hexColor: '#e2bd6a' },
  { type: 'hay_block', minecraftId: 'minecraft:hay_block', label: 'Kiện rơm', shortLabel: 'Rơm', category: 'building', directional: true, solidConductor: true, fullBlock: true, blastResistance: 0.5, immovable: false, hexColor: '#b99725' },
  { type: 'moss_block', minecraftId: 'minecraft:moss_block', label: 'Khối Rêu', shortLabel: 'Rêu', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.1, immovable: false, hexColor: '#567330' },
  { type: 'amethyst_block', minecraftId: 'minecraft:amethyst_block', label: 'Khối Thạch anh tím', shortLabel: 'Thạch anh', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 1.5, immovable: false, hexColor: '#8e63ba' },
  { type: 'quartz_block', minecraftId: 'minecraft:quartz_block', label: 'Khối Thạch anh Quartz', shortLabel: 'Quartz', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 0.8, immovable: false, hexColor: '#ebe6de' },
  { type: 'end_stone', minecraftId: 'minecraft:end_stone', label: 'Đá End', shortLabel: 'End Stone', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 9, immovable: false, hexColor: '#dee0a3' },
  { type: 'purpur_block', minecraftId: 'minecraft:purpur_block', label: 'Khối Purpur', shortLabel: 'Purpur', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#a87ca8' },
  { type: 'prismarine', minecraftId: 'minecraft:prismarine', label: 'Đá Prismarine', shortLabel: 'Prismarine', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#5fa096' },
  { type: 'basalt', minecraftId: 'minecraft:basalt', label: 'Đá Bazan Basalt', shortLabel: 'Basalt', category: 'building', directional: true, solidConductor: true, fullBlock: true, blastResistance: 4.2, immovable: false, hexColor: '#515157' },
  { type: 'tuff', minecraftId: 'minecraft:tuff', label: 'Đá Tuff', shortLabel: 'Tuff', category: 'building', directional: false, solidConductor: true, fullBlock: true, blastResistance: 6, immovable: false, hexColor: '#6d6f67' },
  { type: 'crafter', minecraftId: 'minecraft:crafter', label: 'Máy Chế Tạo Tự Động (Crafter)', shortLabel: 'Crafter', category: 'mechanism', directional: true, solidConductor: true, fullBlock: true, blastResistance: 1.5, immovable: false, hexColor: '#8e7c71' },
  { type: 'oak_stairs', minecraftId: 'minecraft:oak_stairs', label: 'Cầu thang Gỗ sồi (Oak Stairs)', shortLabel: 'Thang Gỗ', category: 'building', directional: true, solidConductor: false, fullBlock: false, blastResistance: 3, immovable: false, transparent: true, hexColor: '#a9854f' },
  { type: 'stone_stairs', minecraftId: 'minecraft:stone_stairs', label: 'Cầu thang Đá (Stone Stairs)', shortLabel: 'Thang Đá', category: 'building', directional: true, solidConductor: false, fullBlock: false, blastResistance: 6, immovable: false, transparent: true, hexColor: '#7d7d7d' },
  { type: 'cobblestone_stairs', minecraftId: 'minecraft:cobblestone_stairs', label: 'Cầu thang Đá cuội (Cobble Stairs)', shortLabel: 'Thang Cuội', category: 'building', directional: true, solidConductor: false, fullBlock: false, blastResistance: 6, immovable: false, transparent: true, hexColor: '#6f6f6f' },
  { type: 'stone_brick_stairs', minecraftId: 'minecraft:stone_brick_stairs', label: 'Cầu thang Đá gạch (Stone Brick Stairs)', shortLabel: 'Thang Đ.Gạch', category: 'building', directional: true, solidConductor: false, fullBlock: false, blastResistance: 6, immovable: false, transparent: true, hexColor: '#7a7a7a' },
  { type: 'quartz_stairs', minecraftId: 'minecraft:quartz_stairs', label: 'Cầu thang Thạch anh (Quartz Stairs)', shortLabel: 'Thang Quartz', category: 'building', directional: true, solidConductor: false, fullBlock: false, blastResistance: 0.8, immovable: false, transparent: true, hexColor: '#ebe6de' },
  { type: 'brick_stairs', minecraftId: 'minecraft:brick_stairs', label: 'Cầu thang Gạch đỏ (Brick Stairs)', shortLabel: 'Thang Gạch', category: 'building', directional: true, solidConductor: false, fullBlock: false, blastResistance: 6, immovable: false, transparent: true, hexColor: '#924838' },
];

export const BLOCK_META_MAP: Record<RedstoneBlockType, MinecraftBlockMeta> = FULL_MINECRAFT_CATALOG.reduce(
  (acc, item) => {
    acc[item.type] = item;
    return acc;
  },
  {
    air: {
      type: 'air',
      minecraftId: 'minecraft:air',
      label: 'Không khí',
      shortLabel: 'Air',
      category: 'building',
      directional: false,
      solidConductor: false,
      fullBlock: false,
      blastResistance: 0,
      immovable: false,
      transparent: true,
      hexColor: '#000000',
    },
    custom_block: {
      type: 'custom_block',
      minecraftId: 'minecraft:stone',
      label: 'Khối Minecraft mở rộng',
      shortLabel: 'Block',
      category: 'building',
      directional: false,
      solidConductor: true,
      fullBlock: true,
      blastResistance: 2,
      immovable: false,
      hexColor: '#88919c',
    },
  } as Record<RedstoneBlockType, MinecraftBlockMeta>
);

const MINECRAFT_ID_ALIAS_MAP = new Map<string, RedstoneBlockType>();
for (const meta of FULL_MINECRAFT_CATALOG) {
  MINECRAFT_ID_ALIAS_MAP.set(meta.minecraftId, meta.type);
  MINECRAFT_ID_ALIAS_MAP.set(meta.minecraftId.replace('minecraft:', ''), meta.type);
}
MINECRAFT_ID_ALIAS_MAP.set('minecraft:air', 'air');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:cave_air', 'air');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:void_air', 'air');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:structure_void', 'air');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:redstone_wall_torch', 'redstone_torch');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:smooth_stone', 'stone');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:tinted_glass', 'glass');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:flowing_water', 'water');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:flowing_lava', 'lava');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:polished_deepslate', 'deepslate');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:cobbled_deepslate', 'deepslate');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:trapped_chest', 'chest');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:calibrated_sculk_sensor', 'sculk_sensor');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:waxed_copper_bulb', 'copper_bulb');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:exposed_copper_bulb', 'copper_bulb');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:weathered_copper_bulb', 'copper_bulb');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:oxidized_copper_bulb', 'copper_bulb');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:waxed_exposed_copper_bulb', 'copper_bulb');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:waxed_weathered_copper_bulb', 'copper_bulb');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:waxed_oxidized_copper_bulb', 'copper_bulb');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:waxed_copper_block', 'copper_block');
MINECRAFT_ID_ALIAS_MAP.set('minecraft:redstone_lamp_on', 'redstone_lamp');

const MINECRAFT_DYE_HEX: Record<string, { label: string; hex: string }> = {
  white: { label: 'Trắng', hex: '#e9ecec' },
  orange: { label: 'Cam', hex: '#f07613' },
  magenta: { label: 'Hồng cánh sen', hex: '#bd44b3' },
  light_blue: { label: 'Xanh da trời', hex: '#3aafd9' },
  yellow: { label: 'Vàng', hex: '#f8c627' },
  lime: { label: 'Xanh lá mạ', hex: '#70b919' },
  pink: { label: 'Hồng', hex: '#ed8dac' },
  gray: { label: 'Xám đậm', hex: '#3e4447' },
  light_gray: { label: 'Xám nhạt', hex: '#8e8e86' },
  cyan: { label: 'Xanh lơ', hex: '#158991' },
  purple: { label: 'Tím', hex: '#792aac' },
  blue: { label: 'Xanh dương', hex: '#35399d' },
  brown: { label: 'Nâu', hex: '#724728' },
  green: { label: 'Xanh lục', hex: '#546d1b' },
  red: { label: 'Đỏ', hex: '#a12722' },
  black: { label: 'Đen', hex: '#141519' },
};

const WOOD_TYPE_HEX: Record<string, { label: string; hex: string }> = {
  oak: { label: 'Sồi', hex: '#a9854f' },
  spruce: { label: 'Vân sam', hex: '#725330' },
  birch: { label: 'Bạch dương', hex: '#c6b67d' },
  jungle: { label: 'Gỗ rừng', hex: '#a27351' },
  acacia: { label: 'Gỗ keo', hex: '#aa5c31' },
  dark_oak: { label: 'Sồi sẫm', hex: '#432c16' },
  mangrove: { label: 'Đước', hex: '#763631' },
  cherry: { label: 'Anh đào', hex: '#e2b2c0' },
  bamboo: { label: 'Tre', hex: '#c3ad52' },
  crimson: { label: 'Crimson', hex: '#673147' },
  warped: { label: 'Warped', hex: '#2b6863' },
  pale_oak: { label: 'Sồi trắng', hex: '#d7cfd1' },
};

/**
 * Extra vanilla Minecraft block IDs (1.20 / 1.21 full game coverage for schematic & All-Blocks search)
 */
export interface ExtraGameBlockEntry {
  minecraftId: string;
  label: string;
  fallbackType: RedstoneBlockType;
  hexColor: string;
}

const DYED_FAMILY_ENTRIES: ExtraGameBlockEntry[] = [
  ...Object.entries(MINECRAFT_DYE_HEX).flatMap(([dye, info]) => [
    {
      minecraftId: `minecraft:${dye}_concrete`,
      label: `Bê tông ${info.label} (${dye}_concrete)`,
      fallbackType: 'white_concrete' as RedstoneBlockType,
      hexColor: info.hex,
    },
    {
      minecraftId: `minecraft:${dye}_wool`,
      label: `Len ${info.label} (${dye}_wool)`,
      fallbackType: 'white_wool' as RedstoneBlockType,
      hexColor: info.hex,
    },
    {
      minecraftId: `minecraft:${dye}_terracotta`,
      label: `Đất nung ${info.label} (${dye}_terracotta)`,
      fallbackType: 'stone' as RedstoneBlockType,
      hexColor: info.hex,
    },
    {
      minecraftId: `minecraft:${dye}_stained_glass`,
      label: `Kính màu ${info.label} (${dye}_stained_glass)`,
      fallbackType: 'glass' as RedstoneBlockType,
      hexColor: info.hex,
    },
  ]),
];

export const EXTRA_GAME_BLOCKS: ExtraGameBlockEntry[] = [
  { minecraftId: 'minecraft:spruce_planks', label: 'Gỗ vân sam (Spruce Planks)', fallbackType: 'oak_planks', hexColor: '#725330' },
  { minecraftId: 'minecraft:birch_planks', label: 'Gỗ bạch dương (Birch Planks)', fallbackType: 'oak_planks', hexColor: '#c6b67d' },
  { minecraftId: 'minecraft:jungle_planks', label: 'Gỗ rừng (Jungle Planks)', fallbackType: 'oak_planks', hexColor: '#a27351' },
  { minecraftId: 'minecraft:acacia_planks', label: 'Gỗ keo (Acacia Planks)', fallbackType: 'oak_planks', hexColor: '#aa5c31' },
  { minecraftId: 'minecraft:dark_oak_planks', label: 'Gỗ sồi sẫm (Dark Oak)', fallbackType: 'oak_planks', hexColor: '#432c16' },
  { minecraftId: 'minecraft:mangrove_planks', label: 'Gỗ đước (Mangrove)', fallbackType: 'oak_planks', hexColor: '#763631' },
  { minecraftId: 'minecraft:crimson_planks', label: 'Gỗ đỏ Crimson', fallbackType: 'red_concrete', hexColor: '#673147' },
  { minecraftId: 'minecraft:warped_planks', label: 'Gỗ lam Warped', fallbackType: 'prismarine', hexColor: '#2b6863' },
  { minecraftId: 'minecraft:bamboo_planks', label: 'Ván tre (Bamboo)', fallbackType: 'oak_planks', hexColor: '#c3ad52' },
  { minecraftId: 'minecraft:cherry_planks', label: 'Gỗ anh đào (Cherry)', fallbackType: 'oak_planks', hexColor: '#e2b2c0' },
  { minecraftId: 'minecraft:pale_oak_planks', label: 'Gỗ sồi trắng (Pale Oak)', fallbackType: 'oak_planks', hexColor: '#d7cfd1' },
  { minecraftId: 'minecraft:smooth_stone', label: 'Đá mịn (Smooth Stone)', fallbackType: 'stone', hexColor: '#9f9f9f' },
  { minecraftId: 'minecraft:smooth_stone_slab', label: 'Phiến đá mịn (Smooth Stone Slab)', fallbackType: 'stone', hexColor: '#a5a5a5' },
  { minecraftId: 'minecraft:granite', label: 'Đá hoa cương (Granite)', fallbackType: 'bricks', hexColor: '#986655' },
  { minecraftId: 'minecraft:polished_granite', label: 'Granite đánh bóng', fallbackType: 'bricks', hexColor: '#9f6c5c' },
  { minecraftId: 'minecraft:diorite', label: 'Đá Diorite', fallbackType: 'quartz_block', hexColor: '#c0c0c2' },
  { minecraftId: 'minecraft:polished_diorite', label: 'Diorite đánh bóng', fallbackType: 'quartz_block', hexColor: '#cacace' },
  { minecraftId: 'minecraft:andesite', label: 'Đá Andesite', fallbackType: 'stone', hexColor: '#868788' },
  { minecraftId: 'minecraft:polished_andesite', label: 'Andesite đánh bóng', fallbackType: 'stone', hexColor: '#8b8d8e' },
  { minecraftId: 'minecraft:cobbled_deepslate', label: 'Đá sâu cuội', fallbackType: 'deepslate', hexColor: '#4c4c51' },
  { minecraftId: 'minecraft:polished_deepslate', label: 'Deepslate đánh bóng', fallbackType: 'deepslate', hexColor: '#434349' },
  { minecraftId: 'minecraft:deepslate_bricks', label: 'Gạch đá sâu', fallbackType: 'deepslate', hexColor: '#47474d' },
  { minecraftId: 'minecraft:reinforced_deepslate', label: 'Deepslate gia cường', fallbackType: 'obsidian', hexColor: '#363b3d' },
  { minecraftId: 'minecraft:blackstone', label: 'Đá đen Blackstone', fallbackType: 'deepslate', hexColor: '#2a242c' },
  { minecraftId: 'minecraft:polished_blackstone', label: 'Blackstone đánh bóng', fallbackType: 'deepslate', hexColor: '#342e38' },
  { minecraftId: 'minecraft:gilded_blackstone', label: 'Blackstone dát vàng', fallbackType: 'deepslate', hexColor: '#4d3a27' },
  { minecraftId: 'minecraft:calcite', label: 'Đá Canxit (Calcite)', fallbackType: 'quartz_block', hexColor: '#dfe0dc' },
  { minecraftId: 'minecraft:mud_bricks', label: 'Gạch bùn (Mud Bricks)', fallbackType: 'bricks', hexColor: '#89664d' },
  { minecraftId: 'minecraft:nether_bricks', label: 'Gạch Nether', fallbackType: 'netherrack', hexColor: '#2c1519' },
  { minecraftId: 'minecraft:red_nether_bricks', label: 'Gạch Nether đỏ', fallbackType: 'netherrack', hexColor: '#450709' },
  { minecraftId: 'minecraft:exposed_copper', label: 'Đồng phơi màu', fallbackType: 'copper_block', hexColor: '#a17e67' },
  { minecraftId: 'minecraft:weathered_copper', label: 'Đồng phong hóa', fallbackType: 'copper_block', hexColor: '#6c9c6e' },
  { minecraftId: 'minecraft:oxidized_copper', label: 'Đồng oxy hóa', fallbackType: 'prismarine', hexColor: '#52a384' },
  { minecraftId: 'minecraft:cut_copper', label: 'Đồng cắt', fallbackType: 'copper_block', hexColor: '#bf6b4f' },
  { minecraftId: 'minecraft:copper_grate', label: 'Lưới đồng (Copper Grate)', fallbackType: 'copper_block', hexColor: '#be6a4e' },
  { minecraftId: 'minecraft:heavy_core', label: 'Lõi Nặng (Heavy Core)', fallbackType: 'deepslate', hexColor: '#4f5561' },
  { minecraftId: 'minecraft:trial_spawner', label: 'Lồng Triệu hồi Thử thách', fallbackType: 'copper_block', hexColor: '#485d66' },
  { minecraftId: 'minecraft:vault', label: 'Kho Báu Vault', fallbackType: 'copper_block', hexColor: '#3d5159' },
  { minecraftId: 'minecraft:coal_ore', label: 'Quặng Than', fallbackType: 'stone', hexColor: '#565656' },
  { minecraftId: 'minecraft:iron_ore', label: 'Quặng Sắt', fallbackType: 'stone', hexColor: '#92857b' },
  { minecraftId: 'minecraft:gold_ore', label: 'Quặng Vàng', fallbackType: 'stone', hexColor: '#a6985e' },
  { minecraftId: 'minecraft:redstone_ore', label: 'Quặng Redstone', fallbackType: 'stone', hexColor: '#8c5353' },
  { minecraftId: 'minecraft:lapis_ore', label: 'Quặng Lưu ly', fallbackType: 'stone', hexColor: '#526595' },
  { minecraftId: 'minecraft:diamond_ore', label: 'Quặng Kim cương', fallbackType: 'stone', hexColor: '#679ca0' },
  { minecraftId: 'minecraft:emerald_ore', label: 'Quặng Ngọc lục bảo', fallbackType: 'stone', hexColor: '#579c6b' },
  { minecraftId: 'minecraft:ancient_debris', label: 'Mảnh Vỡ Cổ Đại', fallbackType: 'obsidian', hexColor: '#5e433a' },
  { minecraftId: 'minecraft:lapis_block', label: 'Khối Lưu ly (Lapis)', fallbackType: 'blue_wool', hexColor: '#25438e' },
  { minecraftId: 'minecraft:coal_block', label: 'Khối Than', fallbackType: 'black_concrete', hexColor: '#171717' },
  { minecraftId: 'minecraft:dried_kelp_block', label: 'Khối Tảo khô', fallbackType: 'moss_block', hexColor: '#364427' },
  { minecraftId: 'minecraft:bone_block', label: 'Khối Xương', fallbackType: 'quartz_block', hexColor: '#e2dfc9' },
  { minecraftId: 'minecraft:sponge', label: 'Bọt biển (Hút nước)', fallbackType: 'yellow_concrete', hexColor: '#c3c04b' },
  { minecraftId: 'minecraft:wet_sponge', label: 'Bọt biển ướt', fallbackType: 'yellow_concrete', hexColor: '#9e9c3b' },
  { minecraftId: 'minecraft:pumpkin', label: 'Bí ngô', fallbackType: 'yellow_concrete', hexColor: '#c8771b' },
  { minecraftId: 'minecraft:melon', label: 'Dưa hấu', fallbackType: 'lime_concrete', hexColor: '#759d29' },
  { minecraftId: 'minecraft:shroomlight', label: 'Đèn Nấm (Shroomlight)', fallbackType: 'glowstone', hexColor: '#f0944a' },
  { minecraftId: 'minecraft:ochre_froglight', label: 'Đèn Ếch Vàng', fallbackType: 'glowstone', hexColor: '#f4e0b1' },
  { minecraftId: 'minecraft:verdant_froglight', label: 'Đèn Ếch Xanh', fallbackType: 'sea_lantern', hexColor: '#b3ebd1' },
  { minecraftId: 'minecraft:pearlescent_froglight', label: 'Đèn Ếch Tím', fallbackType: 'glowstone', hexColor: '#ebd4f2' },
  { minecraftId: 'minecraft:tinted_glass', label: 'Kính tối màu (Cản sáng)', fallbackType: 'glass', hexColor: '#2c2633' },
  { minecraftId: 'minecraft:scaffolding', label: 'Giàn giáo (Scaffolding)', fallbackType: 'oak_planks', hexColor: '#c2a666' },
  { minecraftId: 'minecraft:enchanting_table', label: 'Bàn Phù phép', fallbackType: 'obsidian', hexColor: '#59293e' },
  { minecraftId: 'minecraft:ender_chest', label: 'Rương Ender', fallbackType: 'obsidian', hexColor: '#213330' },
  { minecraftId: 'minecraft:anvil', label: 'Cái Đe (Anvil)', fallbackType: 'iron_block', hexColor: '#48484c' },
  { minecraftId: 'minecraft:end_portal_frame', label: 'Khung Cổng End', fallbackType: 'obsidian', hexColor: '#567761' },
  { minecraftId: 'minecraft:oak_leaves', label: 'Lá cây sồi', fallbackType: 'moss_block', hexColor: '#4a7a2d' },
  { minecraftId: 'minecraft:sandstone', label: 'Đá sa thạch (Sandstone)', fallbackType: 'sand', hexColor: '#d9cf9b' },
  { minecraftId: 'minecraft:red_sandstone', label: 'Đá sa thạch đỏ', fallbackType: 'bricks', hexColor: '#a65622' },
  { minecraftId: 'minecraft:polished_basalt', label: 'Bazan đánh bóng', fallbackType: 'basalt', hexColor: '#606066' },
  { minecraftId: 'minecraft:sculk', label: 'Khối Sculk', fallbackType: 'deepslate', hexColor: '#0c262d' },
  { minecraftId: 'minecraft:sculk_catalyst', label: 'Xúc tác Sculk', fallbackType: 'deepslate', hexColor: '#12363f' },
  { minecraftId: 'minecraft:calibrated_sculk_sensor', label: 'Sculk Cảm Biến Tần Số', fallbackType: 'sculk_sensor', hexColor: '#416380' },
  { minecraftId: 'minecraft:terracotta', label: 'Đất nung nguyên bản', fallbackType: 'bricks', hexColor: '#985d43' },
  { minecraftId: 'minecraft:snow_block', label: 'Khối Tuyết', fallbackType: 'white_concrete', hexColor: '#f1f6f6' },
  { minecraftId: 'minecraft:clay', label: 'Đất sét', fallbackType: 'stone', hexColor: '#9ea4b0' },
  { minecraftId: 'minecraft:dark_prismarine', label: 'Prismarine sẫm', fallbackType: 'prismarine', hexColor: '#335b4b' },
  { minecraftId: 'minecraft:prismarine_bricks', label: 'Gạch Prismarine', fallbackType: 'prismarine', hexColor: '#63ab9c' },
  { minecraftId: 'minecraft:smooth_quartz', label: 'Thạch anh mịn', fallbackType: 'quartz_block', hexColor: '#ede8e0' },
  { minecraftId: 'minecraft:end_stone_bricks', label: 'Gạch Đá End', fallbackType: 'end_stone', hexColor: '#dae0a0' },
  { minecraftId: 'minecraft:jukebox', label: 'Máy phát đĩa (Jukebox)', fallbackType: 'note_block', hexColor: '#6b422a' },
  { minecraftId: 'minecraft:composter', label: 'Thùng ủ phân (Composter)', fallbackType: 'oak_planks', hexColor: '#7a522a' },
  { minecraftId: 'minecraft:cauldron', label: 'Vạc (Cauldron)', fallbackType: 'iron_block', hexColor: '#434347' },
  { minecraftId: 'minecraft:spruce_stairs', label: 'Cầu thang Gỗ vân sam (Spruce Stairs)', fallbackType: 'oak_stairs', hexColor: '#725330' },
  { minecraftId: 'minecraft:birch_stairs', label: 'Cầu thang Bạch dương (Birch Stairs)', fallbackType: 'oak_stairs', hexColor: '#c6b67d' },
  { minecraftId: 'minecraft:dark_oak_stairs', label: 'Cầu thang Sồi sẫm (Dark Oak Stairs)', fallbackType: 'oak_stairs', hexColor: '#432c16' },
  { minecraftId: 'minecraft:cherry_stairs', label: 'Cầu thang Anh đào (Cherry Stairs)', fallbackType: 'oak_stairs', hexColor: '#e2b2c0' },
  { minecraftId: 'minecraft:bamboo_stairs', label: 'Cầu thang Tre (Bamboo Stairs)', fallbackType: 'oak_stairs', hexColor: '#c3ad52' },
  { minecraftId: 'minecraft:deepslate_brick_stairs', label: 'Cầu thang Gạch Deepslate', fallbackType: 'stone_brick_stairs', hexColor: '#47474d' },
  { minecraftId: 'minecraft:blackstone_stairs', label: 'Cầu thang Blackstone', fallbackType: 'stone_stairs', hexColor: '#2a242c' },
  { minecraftId: 'minecraft:cut_copper_stairs', label: 'Cầu thang Đồng cắt (Copper Stairs)', fallbackType: 'stone_brick_stairs', hexColor: '#bf6b4f' },
  { minecraftId: 'minecraft:sandstone_stairs', label: 'Cầu thang Sa thạch (Sandstone Stairs)', fallbackType: 'stone_stairs', hexColor: '#d9cf9b' },
  { minecraftId: 'minecraft:prismarine_stairs', label: 'Cầu thang Prismarine', fallbackType: 'stone_stairs', hexColor: '#5fa096' },
  { minecraftId: 'minecraft:nether_brick_stairs', label: 'Cầu thang Gạch Nether', fallbackType: 'stone_brick_stairs', hexColor: '#2c1519' },
  { minecraftId: 'minecraft:purpur_stairs', label: 'Cầu thang Purpur', fallbackType: 'stone_brick_stairs', hexColor: '#a87ca8' },
  { minecraftId: 'minecraft:smooth_quartz_stairs', label: 'Cầu thang Thạch anh mịn', fallbackType: 'quartz_stairs', hexColor: '#ede8e0' },
  ...DYED_FAMILY_ENTRIES.filter(
    (entry) =>
      entry.minecraftId !== 'minecraft:white_concrete' &&
      entry.minecraftId !== 'minecraft:red_concrete' &&
      entry.minecraftId !== 'minecraft:lime_concrete' &&
      entry.minecraftId !== 'minecraft:yellow_concrete' &&
      entry.minecraftId !== 'minecraft:black_concrete' &&
      entry.minecraftId !== 'minecraft:white_wool' &&
      entry.minecraftId !== 'minecraft:red_wool' &&
      entry.minecraftId !== 'minecraft:blue_wool'
  ),
];

function extractDyePrefix(shortId: string): { dye: string; hex: string } | null {
  for (const dye of Object.keys(MINECRAFT_DYE_HEX)) {
    if (shortId.startsWith(`${dye}_`)) {
      return { dye, hex: MINECRAFT_DYE_HEX[dye].hex };
    }
  }
  return null;
}

function extractWoodPrefix(shortId: string): { wood: string; hex: string } | null {
  const clean = shortId.replace(/^stripped_/, '');
  for (const wood of Object.keys(WOOD_TYPE_HEX)) {
    if (clean.startsWith(`${wood}_`)) {
      return { wood, hex: WOOD_TYPE_HEX[wood].hex };
    }
  }
  return null;
}

export function resolveMinecraftIdToBlock(rawId: string): {
  type: RedstoneBlockType;
  customMinecraftId?: string;
  customColor?: string;
} {
  const clean = String(rawId || 'minecraft:air').split('[')[0].trim().toLowerCase();
  const normalized = clean.includes(':') ? clean : `minecraft:${clean}`;
  const exact = MINECRAFT_ID_ALIAS_MAP.get(normalized);
  if (exact) return { type: exact };

  const shortId = normalized.includes(':') ? normalized.split(':')[1] : normalized;

  const extra = EXTRA_GAME_BLOCKS.find((e) => e.minecraftId === normalized);
  if (extra) {
    const useBaseType =
      extra.fallbackType === 'glass' ||
      extra.fallbackType === 'oak_planks' ||
      extra.fallbackType === 'sculk_sensor' ||
      extra.fallbackType.endsWith('_stairs');
    return {
      type: useBaseType ? extra.fallbackType : 'custom_block',
      customMinecraftId: extra.minecraftId,
      customColor: extra.hexColor,
    };
  }

  // Air / non-blocking void
  if (/(^|:|_)(air|structure_void)$/.test(normalized)) return { type: 'air' };
  if (/water|bubble_column/.test(shortId)) return { type: 'water' };
  if (/lava/.test(shortId)) return { type: 'lava' };

  // Rails & Redstone family
  if (/powered_rail/.test(shortId)) return { type: 'powered_rail' };
  if (/detector_rail/.test(shortId)) return { type: 'detector_rail' };
  if (/activator_rail/.test(shortId)) return { type: 'activator_rail' };
  if (/rail/.test(shortId)) return { type: 'rail' };
  if (/sticky_piston/.test(shortId)) return { type: 'sticky_piston' };
  if (/^piston$|piston_head|moving_piston/.test(shortId)) return { type: 'piston' };
  if (/redstone_wall_torch|redstone_torch/.test(shortId)) return { type: 'redstone_torch' };
  if (/redstone_wire/.test(shortId)) return { type: 'redstone_dust' };
  if (/repeater/.test(shortId)) return { type: 'repeater' };
  if (/comparator/.test(shortId)) return { type: 'comparator' };
  if (/observer/.test(shortId)) return { type: 'observer' };
  if (/copper_bulb/.test(shortId)) return { type: 'copper_bulb' };
  if (/redstone_lamp/.test(shortId)) return { type: 'redstone_lamp' };
  if (/dispenser/.test(shortId)) return { type: 'dispenser' };
  if (/dropper/.test(shortId)) return { type: 'dropper' };
  if (/crafter/.test(shortId)) return { type: 'crafter' };
  if (/hopper/.test(shortId)) return { type: 'hopper' };
  if (/sculk_sensor/.test(shortId)) return { type: 'sculk_sensor' };
  if (/daylight_detector/.test(shortId)) return { type: 'daylight_detector' };
  if (/lightning_rod/.test(shortId)) return { type: 'lightning_rod' };
  if (/lectern/.test(shortId)) return { type: 'lectern' };
  if (/slime_block/.test(shortId)) return { type: 'slime_block' };
  if (/honey_block/.test(shortId)) return { type: 'honey_block' };
  if (/glazed_terracotta/.test(shortId)) {
    const dyeInfo = extractDyePrefix(shortId);
    return { type: 'glazed_terracotta', customMinecraftId: normalized, customColor: dyeInfo?.hex };
  }

  // Interactive mechanisms across wood/copper/iron variants
  if (/button/.test(shortId)) return { type: 'button', customMinecraftId: normalized };
  if (/pressure_plate/.test(shortId)) {
    return {
      type: /oak|spruce|birch|jungle|acacia|mangrove|cherry|bamboo|crimson|warped|pale_oak/.test(shortId)
        ? 'oak_pressure_plate'
        : 'stone_pressure_plate',
      customMinecraftId: normalized,
    };
  }
  if (/trapdoor/.test(shortId)) {
    return {
      type: /iron|copper/.test(shortId) ? 'iron_trapdoor' : 'oak_trapdoor',
      customMinecraftId: normalized,
    };
  }
  if (/door/.test(shortId)) {
    return {
      type: /iron|copper/.test(shortId) ? 'iron_door' : 'oak_door',
      customMinecraftId: normalized,
    };
  }
  if (/fence_gate/.test(shortId)) return { type: 'fence_gate', customMinecraftId: normalized };
  if (/_bed$/.test(shortId)) return { type: 'bed', customMinecraftId: normalized };

  // Stairs (all wood, stone, brick, quartz, copper, prismarine, sandstone variants)
  if (/stairs/.test(shortId)) {
    const woodStair = extractWoodPrefix(shortId);
    if (woodStair) {
      return { type: 'oak_stairs', customMinecraftId: normalized, customColor: woodStair.hex };
    }
    if (/quartz/.test(shortId)) {
      return { type: 'quartz_stairs', customMinecraftId: normalized };
    }
    if (/stone_brick|mud_brick|deepslate_brick|prismarine_brick|end_stone_brick|nether_brick|polish/.test(shortId)) {
      const col = /deepslate/.test(shortId)
        ? '#47474d'
        : /nether/.test(shortId)
          ? '#2c1519'
          : /end_stone/.test(shortId)
            ? '#dae0a0'
            : /prismarine/.test(shortId)
              ? '#63ab9c'
              : /mud/.test(shortId)
                ? '#89664d'
                : undefined;
      return { type: 'stone_brick_stairs', customMinecraftId: normalized, ...(col ? { customColor: col } : {}) };
    }
    if (/brick/.test(shortId)) {
      return { type: 'brick_stairs', customMinecraftId: normalized };
    }
    if (/cobble/.test(shortId)) {
      return {
        type: 'cobblestone_stairs',
        customMinecraftId: normalized,
        ...(/deepslate/.test(shortId) ? { customColor: '#4c4c51' } : {}),
      };
    }
    const col = /oxidized_copper/.test(shortId)
      ? '#52a384'
      : /weathered_copper/.test(shortId)
        ? '#6c9c6e'
        : /exposed_copper/.test(shortId)
          ? '#a17e67'
          : /copper/.test(shortId)
            ? '#bf6b4f'
            : /blackstone/.test(shortId)
              ? '#2a242c'
              : /deepslate/.test(shortId)
                ? '#47474d'
                : /red_sandstone/.test(shortId)
                  ? '#a65622'
                  : /sandstone/.test(shortId)
                    ? '#d9cf9b'
                    : /prismarine/.test(shortId)
                      ? '#5fa096'
                      : /purpur/.test(shortId)
                        ? '#a87ca8'
                        : /granite/.test(shortId)
                          ? '#986655'
                          : /diorite/.test(shortId)
                            ? '#c0c0c2'
                            : undefined;
    return { type: 'stone_stairs', customMinecraftId: normalized, ...(col ? { customColor: col } : {}) };
  }

  // Dyed blocks (all 16 colors: concrete, wool, terracotta, stained_glass, carpet, shulker_box, candle, banner)
  const dyeInfo = extractDyePrefix(shortId);
  if (dyeInfo) {
    if (/stained_glass/.test(shortId)) {
      return { type: 'glass', customMinecraftId: normalized, customColor: dyeInfo.hex };
    }
    if (/wool|carpet/.test(shortId)) {
      if (dyeInfo.dye === 'white') return { type: 'white_wool' };
      if (dyeInfo.dye === 'red') return { type: 'red_wool' };
      if (dyeInfo.dye === 'blue') return { type: 'blue_wool' };
      return { type: 'custom_block', customMinecraftId: normalized, customColor: dyeInfo.hex };
    }
    if (/concrete|terracotta|shulker_box|candle|banner/.test(shortId)) {
      if (shortId === 'white_concrete') return { type: 'white_concrete' };
      if (shortId === 'red_concrete') return { type: 'red_concrete' };
      if (shortId === 'lime_concrete') return { type: 'lime_concrete' };
      if (shortId === 'yellow_concrete') return { type: 'yellow_concrete' };
      if (shortId === 'black_concrete') return { type: 'black_concrete' };
      return { type: 'custom_block', customMinecraftId: normalized, customColor: dyeInfo.hex };
    }
  }

  // Wood family (all 12 wood types: planks, log, wood, stairs, slab, fence, leaves, sign)
  const woodInfo = extractWoodPrefix(shortId);
  if (woodInfo) {
    if (/leaves/.test(shortId)) {
      return {
        type: 'custom_block',
        customMinecraftId: normalized,
        customColor: woodInfo.wood === 'cherry' ? '#eba6c5' : woodInfo.wood === 'azalea' ? '#587c35' : '#4a7a2d',
      };
    }
    if (/log|stem|hyphae/.test(shortId)) {
      return { type: 'oak_log', customMinecraftId: normalized, customColor: woodInfo.hex };
    }
    return {
      type: 'oak_planks',
      customMinecraftId: normalized,
      customColor: woodInfo.hex,
    };
  }

  // Remaining stone / copper / nether / end / mineral variants
  if (/barrier/.test(shortId)) return { type: 'glass', customMinecraftId: normalized };
  if (/oxidized_copper/.test(shortId)) return { type: 'custom_block', customMinecraftId: normalized, customColor: '#52a384' };
  if (/weathered_copper/.test(shortId)) return { type: 'custom_block', customMinecraftId: normalized, customColor: '#6c9c6e' };
  if (/exposed_copper/.test(shortId)) return { type: 'custom_block', customMinecraftId: normalized, customColor: '#a17e67' };
  if (/copper/.test(shortId)) return { type: 'copper_block', customMinecraftId: normalized };
  if (/deepslate|blackstone|sculk/.test(shortId)) return { type: 'custom_block', customMinecraftId: normalized, customColor: '#3c3c44' };
  if (/quartz/.test(shortId)) return { type: 'quartz_block', customMinecraftId: normalized };
  if (/prismarine/.test(shortId)) return { type: 'prismarine', customMinecraftId: normalized };
  if (/purpur/.test(shortId)) return { type: 'purpur_block', customMinecraftId: normalized };
  if (/end_stone/.test(shortId)) return { type: 'end_stone', customMinecraftId: normalized };
  if (/nether_brick|netherrack/.test(shortId)) return { type: 'netherrack', customMinecraftId: normalized };
  if (/sandstone/.test(shortId)) return { type: 'custom_block', customMinecraftId: normalized, customColor: /red/.test(shortId) ? '#a65622' : '#d9cf9b' };
  if (/tuff/.test(shortId)) return { type: 'tuff', customMinecraftId: normalized };
  if (/basalt/.test(shortId)) return { type: 'basalt', customMinecraftId: normalized };
  if (/stone|andesite|diorite|granite|cobble/.test(shortId)) {
    const col = /granite/.test(shortId) ? '#986655' : /diorite/.test(shortId) ? '#c2c2c6' : '#7f8082';
    return { type: 'custom_block', customMinecraftId: normalized, customColor: col };
  }
  if (/grass|moss|azalea|leaf|leaves|fern/.test(shortId)) {
    return { type: 'custom_block', customMinecraftId: normalized, customColor: '#568033' };
  }
  if (/torch|lantern|campfire|glow|froglight|sea_lantern|shroomlight/.test(shortId)) {
    return { type: 'custom_block', customMinecraftId: normalized, customColor: '#f2c15a' };
  }

  // Hash deterministic hex color for any custom/modded block
  let h = 0;
  for (let i = 0; i < normalized.length; i++) h = (h * 31 + normalized.charCodeAt(i)) | 0;
  const r = 80 + ((h >>> 16) & 0x7f);
  const g = 80 + ((h >>> 8) & 0x7f);
  const b = 80 + (h & 0x7f);
  const customColor = `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
  return { type: 'custom_block', customMinecraftId: normalized, customColor };
}

export function getDisplayBlockName(type: RedstoneBlockType, customMinecraftId?: string): string {
  if (type === 'custom_block' && customMinecraftId) {
    const extra = EXTRA_GAME_BLOCKS.find((e) => e.minecraftId === customMinecraftId);
    if (extra) return extra.label;
    return customMinecraftId.replace('minecraft:', '');
  }
  return BLOCK_META_MAP[type]?.label || type;
}
