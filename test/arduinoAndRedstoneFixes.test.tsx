// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CircuitEdaStudio } from '../src/components/CircuitEdaStudio';
import MarkdownRenderer from '../src/components/MarkdownRenderer';
import {
  analyzeWorldComplexity,
  createRedstoneBlock,
  createRedstonePreset,
  evaluateRedstoneNetwork,
  evaluateRedstoneNetworkInPlace,
  getBlockAt,
  REDSTONE_SAFETY_CAPS,
  RedstoneWorld,
  setBlockInPlace,
  stepRedstoneTick,
  triggerExplosion,
} from '../src/lib/redstoneEngine';
import { importSchematicFile, parseBlockStateString } from '../src/lib/minecraftSchematic';
import {
  countVisibleSurfaceCubes,
  isInteriorOccludedCell,
  isOpaqueBlockForOcclusion,
  isStaticBatchableCube,
  shouldEnableAntiLag,
} from '../src/components/MinecraftRedstone3D';
import {
  CircuitEdaConfig,
  createCircuitPreset,
  createInitialMcuState,
  compileFirmwareSketch,
  solveCircuitElectrical,
  synthesizeCircuitConfigFromFirmware,
} from '../src/lib/circuitEdaEngine';
import { getSystemPrompt } from '../src/lib/neuralBridge';
import { AIMode, Language } from '../src/types';

const ROOT = path.resolve(__dirname, '..');

function countFilesRecursive(dir: string): number {
  let count = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) count += countFilesRecursive(full);
    else if (entry.isFile()) count += 1;
  }
  return count;
}

function createEmptyWorld(width: number, height: number, depth: number): RedstoneWorld {
  const total = width * height * depth;
  const blocks = new Array(total);
  for (let i = 0; i < total; i++) {
    blocks[i] = createRedstoneBlock('air');
  }
  return {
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
}

describe('Arduino Zoom/Chip/Hardware & Redstone 3D Anti-Lag Suite (32 tests)', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  // =========================================================================
  // PART A: Arduino / Circuit EDA Zoom, Click-Chip Code Box & Auto Hardware
  // =========================================================================

  it('1: CircuitEdaStudio starts at 100% zoom with chip Code Box collapsed', () => {
    const cfg = createCircuitPreset('arduino_oled_ws2812');
    render(<CircuitEdaStudio initialConfig={cfg} paused={true} resetToken={0} />);

    expect(screen.getByRole('button', { name: 'Đặt lại thu phóng' })).toHaveTextContent('100%');
    expect(screen.queryByTestId('chip-code-box')).not.toBeInTheDocument();
    expect(screen.getByTestId('mcu-chip-trigger')).toHaveAttribute('aria-expanded', 'false');
  });

  it('2: Zoom In / Zoom Out buttons scale schematic between 50% and 400%', () => {
    const cfg = createCircuitPreset('arduino_oled_ws2812');
    render(<CircuitEdaStudio initialConfig={cfg} paused={true} resetToken={0} />);

    const zoomIn = screen.getByRole('button', { name: 'Phóng to mạch' });
    const zoomOut = screen.getByRole('button', { name: 'Thu nhỏ mạch' });
    const readout = screen.getByRole('button', { name: 'Đặt lại thu phóng' });

    fireEvent.click(zoomIn);
    expect(readout).toHaveTextContent('125%');

    for (let i = 0; i < 10; i++) fireEvent.click(zoomIn);
    expect(readout).toHaveTextContent('400%');

    for (let i = 0; i < 16; i++) fireEvent.click(zoomOut);
    expect(readout).toHaveTextContent('50%');
  });

  it('3: Clicking zoom percentage button resets zoom back to 100% and updates SVG viewBox', () => {
    const cfg = createCircuitPreset('arduino_oled_ws2812');
    const { container } = render(<CircuitEdaStudio initialConfig={cfg} paused={true} resetToken={0} />);

    const zoomIn = screen.getByRole('button', { name: 'Phóng to mạch' });
    const resetBtn = screen.getByRole('button', { name: 'Đặt lại thu phóng' });

    fireEvent.click(zoomIn);
    fireEvent.click(zoomIn);
    expect(resetBtn).not.toHaveTextContent('100%');

    fireEvent.click(resetBtn);
    expect(resetBtn).toHaveTextContent('100%');
    const boardSvg = container.querySelector('svg[viewBox*="410.0"]');
    expect(boardSvg?.getAttribute('viewBox')).toBe('0.0 0.0 680.0 410.0');
  });

  it('4: Mouse wheel zoom on board adjusts zoom factor smoothly', () => {
    const cfg = createCircuitPreset('arduino_oled_ws2812');
    const { container } = render(<CircuitEdaStudio initialConfig={cfg} paused={true} resetToken={0} />);
    const readout = screen.getByRole('button', { name: 'Đặt lại thu phóng' });
    const stage = container.querySelector('svg[viewBox*="410.0"]')?.parentElement;
    expect(stage).toBeTruthy();

    fireEvent.wheel(stage!, { deltaY: -120 });
    expect(readout).toHaveTextContent('115%');

    fireEvent.wheel(stage!, { deltaY: 120 });
    expect(readout).toHaveTextContent('100%');
  });

  it('5: Clicking MCU chip opens Chip Code Box with sketch firmware and close button hides it', () => {
    const cfg = createCircuitPreset('arduino_oled_ws2812');
    render(<CircuitEdaStudio initialConfig={cfg} paused={true} resetToken={0} />);

    const chip = screen.getByTestId('mcu-chip-trigger');
    fireEvent.click(chip);

    const codeBox = screen.getByTestId('chip-code-box');
    expect(codeBox).toBeInTheDocument();
    expect(chip).toHaveAttribute('aria-expanded', 'true');
    const textarea = codeBox.querySelector('textarea');
    expect(textarea?.value).toContain('void setup');

    fireEvent.click(screen.getByRole('button', { name: 'Đóng Code Box' }));
    expect(screen.queryByTestId('chip-code-box')).not.toBeInTheDocument();
  });

  it('6: Pressing Enter or Space on focused MCU chip toggles Chip Code Box', () => {
    const cfg = createCircuitPreset('esp32_ultrasonic');
    render(<CircuitEdaStudio initialConfig={cfg} paused={true} resetToken={0} />);

    const chip = screen.getByTestId('mcu-chip-trigger');
    fireEvent.keyDown(chip, { key: 'Enter' });
    expect(screen.getByTestId('chip-code-box')).toBeInTheDocument();

    fireEvent.keyDown(chip, { key: ' ' });
    expect(screen.queryByTestId('chip-code-box')).not.toBeInTheDocument();
  });

  it('7: Editing code inside Chip Code Box and compiling triggers onRequestRun', () => {
    const cfg = createCircuitPreset('arduino_oled_ws2812');
    const onRequestRun = vi.fn();
    render(<CircuitEdaStudio initialConfig={cfg} paused={true} resetToken={0} onRequestRun={onRequestRun} />);

    fireEvent.click(screen.getByTestId('mcu-chip-trigger'));
    const textarea = screen.getByTestId('chip-code-box').querySelector('textarea')!;
    fireEvent.change(textarea, {
      target: {
        value: 'void setup() { pinMode(13, OUTPUT); }\nvoid loop() { digitalWrite(13, HIGH); delay(200); }',
      },
    });
    fireEvent.click(screen.getByRole('button', { name: /Biên dịch & Nạp/i }));
    expect(onRequestRun).toHaveBeenCalledTimes(1);
  });

  it('8: CircuitEdaStudio draws distinct SVG hardware elements for oled, ws2812, ultrasonic, dht22, and module', () => {
    const hwCfg: CircuitEdaConfig = {
      title: 'Hardware Graphics Check',
      board: 'arduino_uno',
      components: [
        { id: 'c_oled', type: 'oled', label: 'OLED 128x64', x: 420, y: 80 },
        { id: 'c_ws', type: 'ws2812', label: 'WS2812B', x: 555, y: 80, ledCount: 6 },
        { id: 'c_us', type: 'ultrasonic', label: 'HC-SR04', x: 420, y: 185, distanceCm: 15 },
        { id: 'c_dht', type: 'dht22', label: 'DHT22', x: 555, y: 185, tempC: 26, humidityPct: 60 },
        { id: 'c_mod', type: 'module', label: 'PWM Coil', x: 420, y: 290, customPins: ['5V', 'PWM', 'GND'] },
      ],
      wires: [],
      code: 'void setup(){} void loop(){}',
    };
    render(<CircuitEdaStudio initialConfig={hwCfg} paused={true} resetToken={0} />);

    expect(screen.getByTestId('hardware-oled')).toBeInTheDocument();
    expect(screen.getByTestId('hardware-ws2812')).toBeInTheDocument();
    expect(screen.getByTestId('hardware-ultrasonic')).toBeInTheDocument();
    expect(screen.getByTestId('hardware-dht22')).toBeInTheDocument();
    expect(screen.getByTestId('hardware-module')).toBeInTheDocument();
  });

  it('9: solveCircuitElectrical computes valid power metrics when oled, ws2812, and PWM module are wired', () => {
    const code = `
      #include <Wire.h>
      #include <Adafruit_SSD1306.h>
      #include <Adafruit_NeoPixel.h>
      #define LED_PIN 6
      #define PWM_COIL 5
      void setup() { Wire.begin(); pinMode(5, OUTPUT); }
      void loop() { analogWrite(5, 180); delay(50); }
    `;
    const cfg = synthesizeCircuitConfigFromFirmware(code, 'InfinityGojo.ino')!;
    expect(cfg).not.toBeNull();
    const compiled = compileFirmwareSketch(cfg.code);
    const mcu = createInitialMcuState(compiled);
    mcu.gpioOut[5] = 0.7;
    const snap = solveCircuitElectrical(cfg, mcu);

    expect(snap.totalCurrentMa).toBeGreaterThan(20);
    expect(snap.totalPowerMw).toBeGreaterThan(50);
    expect(snap.componentMetrics['oled_auto'].currentMa).toBe(22);
    expect(snap.componentMetrics['pwm_mod_auto'].currentMa).toBe(35);
  });

  it('10: synthesizeCircuitConfigFromFirmware extracts OLED, WS2812B, and PWM coil from InfinityGojo .ino sketch', () => {
    const ino = `
      #include <Wire.h>
      #include <Adafruit_SSD1306.h>
      #include <FastLED.h>
      #define LED_PIN 6
      #define COIL_PIN 5
      void setup() {
        Wire.begin();
        pinMode(COIL_PIN, OUTPUT);
      }
      void loop() {
        analogWrite(COIL_PIN, 220);
        delay(20);
      }
    `;
    const cfg = synthesizeCircuitConfigFromFirmware(ino, 'InfinityGojo.ino');
    expect(cfg).not.toBeNull();
    expect(cfg!.board).toBe('arduino_uno');
    const types = cfg!.components.map((c) => c.type);
    expect(types).toContain('oled');
    expect(types).toContain('ws2812');
    expect(types).toContain('module');
    expect(cfg!.wires.some((w) => w.fromPinId === 'D5' || w.toPinId === 'PWM')).toBe(true);
    expect(cfg!.wires.some((w) => w.fromPinId === 'D6')).toBe(true);
  });

  it('11: synthesizeCircuitConfigFromFirmware extracts HC-SR04 TRIG and ECHO pin defines', () => {
    const ino = `
      #define TRIG_PIN 9
      #define ECHO_PIN 10
      void setup() { pinMode(TRIG_PIN, OUTPUT); pinMode(ECHO_PIN, INPUT); }
      void loop() { long d = pulseIn(ECHO_PIN, HIGH); delay(60); }
    `;
    const cfg = synthesizeCircuitConfigFromFirmware(ino, 'Radar.ino');
    expect(cfg).not.toBeNull();
    expect(cfg!.components.some((c) => c.type === 'ultrasonic')).toBe(true);
    expect(cfg!.wires.some((w) => w.fromPinId === 'D9' && w.toPinId === 'TRIG')).toBe(true);
    expect(cfg!.wires.some((w) => w.fromPinId === 'D10' && w.toPinId === 'ECHO')).toBe(true);
  });

  it('12: synthesizeCircuitConfigFromFirmware builds dht22, buzzer, and servo hardware', () => {
    const ino = `
      #include <DHT.h>
      #include <Servo.h>
      #define DHT_PIN 4
      #define BUZZER_PIN 3
      Servo gateServo;
      void setup() { gateServo.attach(9); }
      void loop() {
        float t = dht.readTemperature();
        tone(BUZZER_PIN, 1000);
        delay(100);
      }
    `;
    const cfg = synthesizeCircuitConfigFromFirmware(ino, 'SmartDoor.ino')!;
    const types = cfg.components.map((c) => c.type);
    expect(types).toContain('dht22');
    expect(types).toContain('buzzer');
    expect(types).toContain('servo');
  });

  it('13: synthesizeCircuitConfigFromFirmware detects ESP32 & STM32 boards and ignores non-MCU code', () => {
    const espCode = '#include <WiFi.h>\nvoid setup(){ pinMode(2, OUTPUT); }\nvoid loop(){ digitalWrite(2, HIGH); }';
    const stmCode = '// STM32 BluePill PA0\nvoid setup(){ pinMode(PA0, OUTPUT); }\nvoid loop(){ delay(100); }';
    const jsCode = 'export function add(a: number, b: number) { return a + b; }';

    expect(synthesizeCircuitConfigFromFirmware(espCode)?.board).toBe('esp32');
    expect(synthesizeCircuitConfigFromFirmware(stmCode)?.board).toBe('stm32');
    expect(synthesizeCircuitConfigFromFirmware(jsCode)).toBeNull();
  });

  it('14: synthesizeCircuitConfigFromFirmware falls back to LED + Resistor on minimal blink sketch', () => {
    const blink = 'void setup() { pinMode(13, OUTPUT); }\nvoid loop() { digitalWrite(13, HIGH); delay(500); }';
    const cfg = synthesizeCircuitConfigFromFirmware(blink, 'Blink.ino')!;
    expect(cfg.components.map((c) => c.type)).toEqual(['resistor', 'led']);
    expect(cfg.wires.length).toBe(3);
  });

  it('15: MarkdownRenderer renders synthesized interactive hardware + clickable MCU chip for .ino sketch without circuit fence', async () => {
    const md = [
      'Mạch đo khoảng cách cảnh báo OLED:',
      '',
      '```cpp InfinityGojo.ino',
      '#include <Wire.h>',
      '#include <Adafruit_SSD1306.h>',
      '#include <FastLED.h>',
      '#define LED_PIN 6',
      'void setup() { Wire.begin(); pinMode(5, OUTPUT); }',
      'void loop() { analogWrite(5, 160); delay(50); }',
      '```',
    ].join('\n');

    render(<MarkdownRenderer content={md} theme="dark" language="vi" />);

    const chip = await waitFor(() => screen.getByTestId('mcu-chip-trigger'), { timeout: 6000 });
    expect(chip).toBeInTheDocument();
    expect(screen.getByTestId('hardware-oled')).toBeInTheDocument();
    expect(screen.getByTestId('hardware-ws2812')).toBeInTheDocument();
    expect(screen.getByTestId('hardware-module')).toBeInTheDocument();

    fireEvent.click(chip);
    expect(screen.getByTestId('chip-code-box')).toBeInTheDocument();
  });

  it('16: MarkdownRenderer does not duplicate CircuitEdaStudio when an explicit circuit block is already present', async () => {
    const explicit = createCircuitPreset('arduino_oled_ws2812');
    const md = [
      '```circuit',
      JSON.stringify(explicit),
      '```',
      '',
      '```ino sketch.ino',
      'void setup() { pinMode(13, OUTPUT); }',
      'void loop() { digitalWrite(13, HIGH); delay(200); }',
      '```',
    ].join('\n');

    render(<MarkdownRenderer content={md} theme="dark" language="vi" />);

    await waitFor(() => expect(screen.getAllByTestId('mcu-chip-trigger')).toHaveLength(1), { timeout: 6000 });
  });

  // =========================================================================
  // PART B: Redstone 3D Anti-Lag & Heavy Schematic Protections
  // =========================================================================

  it('17: analyzeWorldComplexity marks light preset as non-heavy and computes accurate counts', () => {
    const light = createRedstonePreset('piston_door');
    const stats = analyzeWorldComplexity(light);

    expect(stats.totalVoxels).toBe(light.width * light.height * light.depth);
    expect(stats.nonAirCount).toBeGreaterThan(0);
    expect(stats.redstoneCount).toBeGreaterThan(0);
    expect(stats.isHeavySchematic).toBe(false);
  });

  it('18: analyzeWorldComplexity classifies dense schematic (>=450 non-air or >=120 redstone) as heavy', () => {
    const heavy = createEmptyWorld(24, 16, 24);
    for (let y = 0; y < 5; y++) {
      for (let z = 0; z < 10; z++) {
        for (let x = 0; x < 10; x++) {
          setBlockInPlace(heavy, x, y, z, createRedstoneBlock('stone'));
        }
      }
    }
    const stats = analyzeWorldComplexity(heavy);
    expect(stats.nonAirCount).toBe(500);
    expect(stats.isHeavySchematic).toBe(true);

    const redstoneHeavy = createEmptyWorld(20, 6, 20);
    for (let x = 0; x < 15; x++) {
      for (let z = 0; z < 9; z++) {
        setBlockInPlace(redstoneHeavy, x, 1, z, createRedstoneBlock('redstone_dust'));
      }
    }
    expect(analyzeWorldComplexity(redstoneHeavy).isHeavySchematic).toBe(true);
  });

  it('19: shouldEnableAntiLag resolves auto/on/off policies deterministically', () => {
    const lightStats = analyzeWorldComplexity(createRedstonePreset('piston_door'));
    const heavyStats = { ...lightStats, nonAirCount: 3000, isHeavySchematic: true };

    expect(shouldEnableAntiLag('auto', lightStats)).toBe(false);
    expect(shouldEnableAntiLag('auto', heavyStats)).toBe(true);
    expect(shouldEnableAntiLag('on', lightStats)).toBe(true);
    expect(shouldEnableAntiLag('off', heavyStats)).toBe(false);
  });

  it('20: isOpaqueBlockForOcclusion marks solid blocks opaque and excludes glass, slime, and dynamic parts', () => {
    expect(isOpaqueBlockForOcclusion(createRedstoneBlock('stone'))).toBe(true);
    expect(isOpaqueBlockForOcclusion(createRedstoneBlock('obsidian'))).toBe(true);
    expect(isOpaqueBlockForOcclusion(createRedstoneBlock('oak_planks'))).toBe(true);

    expect(isOpaqueBlockForOcclusion(createRedstoneBlock('air'))).toBe(false);
    expect(isOpaqueBlockForOcclusion(createRedstoneBlock('glass'))).toBe(false);
    expect(isOpaqueBlockForOcclusion(createRedstoneBlock('slime_block'))).toBe(false);
    expect(isOpaqueBlockForOcclusion(createRedstoneBlock('tnt'))).toBe(false);
    expect(isOpaqueBlockForOcclusion(createRedstoneBlock('redstone_lamp'))).toBe(false);
    expect(isOpaqueBlockForOcclusion(createRedstoneBlock('piston'))).toBe(false);
  });

  it('21: Surface occlusion culling removes 512 completely buried interior cubes from a 10x10x10 solid cube', () => {
    const w = createEmptyWorld(12, 12, 12);
    for (let y = 1; y <= 10; y++) {
      for (let z = 1; z <= 10; z++) {
        for (let x = 1; x <= 10; x++) {
          setBlockInPlace(w, x, y, z, createRedstoneBlock('stone'));
        }
      }
    }
    const counts = countVisibleSurfaceCubes(w);
    expect(counts.totalStaticCubes).toBe(1000);
    expect(counts.culledCount).toBe(512);
    expect(counts.visibleStaticCubes).toBe(488);
    expect(isInteriorOccludedCell(w, 5, 5, 5)).toBe(true);
    expect(isInteriorOccludedCell(w, 1, 5, 5)).toBe(false);
  });

  it('22: Transparent block (glass) inside solid mass keeps all 6 touching stone cubes unculled', () => {
    const w = createEmptyWorld(5, 5, 5);
    for (let y = 0; y < 5; y++) {
      for (let z = 0; z < 5; z++) {
        for (let x = 0; x < 5; x++) {
          setBlockInPlace(w, x, y, z, createRedstoneBlock('stone'));
        }
      }
    }
    // 5x5x5 has 3x3x3 = 27 interior blocks culled -> 98 visible
    expect(countVisibleSurfaceCubes(w).visibleStaticCubes).toBe(98);

    // Replace center (2,2,2) with glass: glass does not occlude its 6 stone neighbors (+6 visible = 104)
    setBlockInPlace(w, 2, 2, 2, createRedstoneBlock('glass'));
    expect(isInteriorOccludedCell(w, 2, 2, 1)).toBe(false);
    expect(isInteriorOccludedCell(w, 1, 2, 2)).toBe(false);
    expect(isInteriorOccludedCell(w, 2, 3, 2)).toBe(false);
    expect(countVisibleSurfaceCubes(w).visibleStaticCubes).toBe(104);
  });

  it('23: isStaticBatchableCube routes static terrain to InstancedMesh and keeps interactive parts dynamic', () => {
    expect(isStaticBatchableCube(createRedstoneBlock('stone'))).toBe(true);
    expect(isStaticBatchableCube(createRedstoneBlock('obsidian'))).toBe(true);
    expect(isStaticBatchableCube(createRedstoneBlock('custom_block', { customMinecraftId: 'minecraft:deepslate' }))).toBe(true);

    expect(isStaticBatchableCube(createRedstoneBlock('air'))).toBe(false);
    expect(isStaticBatchableCube(createRedstoneBlock('redstone_lamp'))).toBe(false);
    expect(isStaticBatchableCube(createRedstoneBlock('tnt'))).toBe(false);
    expect(isStaticBatchableCube(createRedstoneBlock('piston'))).toBe(false);
    expect(isStaticBatchableCube(createRedstoneBlock('repeater'))).toBe(false);
    expect(isStaticBatchableCube(createRedstoneBlock('oak_stairs'))).toBe(false);
  });

  it('24: Heavy 48x24x48 (55k+ voxels) schematic with active redstone steps 10 ticks quickly and stays pure', () => {
    const heavy = createEmptyWorld(48, 24, 48);
    // Floor slab 40x40 = 1600 stone blocks + active redstone dust line & lamp
    for (let z = 4; z < 44; z++) {
      for (let x = 4; x < 44; x++) {
        setBlockInPlace(heavy, x, 0, z, createRedstoneBlock('stone'));
      }
    }
    setBlockInPlace(heavy, 4, 1, 4, createRedstoneBlock('redstone_block'));
    for (let x = 5; x < 18; x++) {
      setBlockInPlace(heavy, x, 1, 4, createRedstoneBlock('redstone_dust'));
    }
    setBlockInPlace(heavy, 18, 1, 4, createRedstoneBlock('redstone_lamp'));

    const beforeTickCount = heavy.tickCount;
    const t0 = performance.now();
    let cur = heavy;
    for (let i = 0; i < 10; i++) {
      cur = stepRedstoneTick(cur);
    }
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(1200);
    expect(heavy.tickCount).toBe(beforeTickCount);
    expect(cur.tickCount).toBe(10);
    expect(getBlockAt(cur, 18, 1, 4).powered).toBe(true);
  });

  it('25: evaluateRedstoneNetworkInPlace produces identical state to evaluateRedstoneNetwork', () => {
    const w = createRedstonePreset('logic_gates');
    const pureResult = evaluateRedstoneNetwork(w);
    const inPlaceResult = evaluateRedstoneNetworkInPlace(evaluateRedstoneNetwork(w));

    expect(inPlaceResult.blocks.map((b) => [b.type, b.powered, b.power, b.weakPower])).toEqual(
      pureResult.blocks.map((b) => [b.type, b.powered, b.power, b.weakPower])
    );
  });

  it('26: Runaway fluid flood is bounded by MAX_FLUID_UPDATES_PER_TICK without stalling', () => {
    const w = createEmptyWorld(32, 16, 32);
    for (let z = 0; z < 32; z++) {
      for (let x = 0; x < 32; x++) {
        setBlockInPlace(w, x, 0, z, createRedstoneBlock('stone'));
        if (x % 2 === 0 && z % 2 === 0) {
          setBlockInPlace(w, x, 8, z, createRedstoneBlock('water', { fluidLevel: 0 }));
        }
      }
    }
    const next = stepRedstoneTick(w);
    const stats = analyzeWorldComplexity(next);
    expect(stats.fluidCount).toBeGreaterThan(200);
    expect(stats.fluidCount).toBeLessThanOrEqual(256 + REDSTONE_SAFETY_CAPS.MAX_FLUID_UPDATES_PER_TICK);
  });

  it('27: Massive TNT chain lag-machine respects MAX_PRIMED_TNT (48) and MAX_EXPLOSION_EVENTS (24)', () => {
    const w = createEmptyWorld(16, 8, 16);
    for (let z = 1; z < 13; z++) {
      for (let x = 1; x < 13; x++) {
        setBlockInPlace(w, x, 1, z, createRedstoneBlock('tnt'));
      }
    }
    // Packed 144 TNT blocks — trigger explosion at center
    let next = triggerExplosion(w, { x: 6, y: 1, z: 6 }, 'tnt').world;
    expect(next.primedTnts.length).toBeLessThanOrEqual(REDSTONE_SAFETY_CAPS.MAX_PRIMED_TNT);
    expect(next.explosions.length).toBeLessThanOrEqual(REDSTONE_SAFETY_CAPS.MAX_EXPLOSION_EVENTS);

    for (let i = 0; i < 6; i++) {
      next = triggerExplosion(next, { x: 6 + (i % 4), y: 1, z: 6 }, 'tnt').world;
    }
    expect(next.primedTnts.length).toBeLessThanOrEqual(REDSTONE_SAFETY_CAPS.MAX_PRIMED_TNT);
    expect(next.explosions.length).toBeLessThanOrEqual(REDSTONE_SAFETY_CAPS.MAX_EXPLOSION_EVENTS);
  });

  it('28: parseBlockStateString template cache clones cleanly so block instances never alias state', () => {
    const a = parseBlockStateString('minecraft:repeater[facing=east,delay=3,powered=true]');
    const b = parseBlockStateString('minecraft:repeater[facing=east,delay=3,powered=true]');

    expect(a.type).toBe('repeater');
    expect(a.facing).toBe('e');
    expect(a.delay).toBe(3);
    expect(a.powered).toBe(true);

    a.power = 7;
    a.queue[0] = false;
    expect(b.power).not.toBe(7);
  });

  it('29: Heavy JSON schematic up to 48x32x48 with 3,000 blocks imports rapidly via importSchematicFile', async () => {
    const blocks: Array<{ x: number; y: number; z: number; id: string }> = [];
    for (let i = 0; i < 3000; i++) {
      blocks.push({
        x: i % 40,
        y: Math.floor(i / 1600),
        z: Math.floor((i % 1600) / 40),
        id: i % 25 === 0 ? 'minecraft:redstone_block' : 'minecraft:stone',
      });
    }
    const payload = JSON.stringify({
      width: 40,
      height: 12,
      depth: 40,
      blocks,
    });
    const t0 = performance.now();
    const world = await importSchematicFile(payload, 'heavy_lag_test.json');
    const elapsedMs = performance.now() - t0;

    expect(world.width).toBe(40);
    expect(world.depth).toBe(40);
    expect(elapsedMs).toBeLessThan(1000);
    expect(analyzeWorldComplexity(world).isHeavySchematic).toBe(true);
  });

  it('30: MinecraftRedstone3D uses InstancedMesh, occlusion culling, pooled mats/geos, antiLagMode, and zero backdrop-blur', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/components/MinecraftRedstone3D.tsx'), 'utf8');
    expect(src).toContain('THREE.InstancedMesh');
    expect(src).toContain('instancedCoordsMap');
    expect(src).toContain('lastStaticSig');
    expect(src).toContain('isInteriorOccludedCell');
    expect(src).toContain('dustPowerMats');
    expect(src).toContain('fluidGeos');
    expect(src).toContain('explosionUnitSphereGeo');
    expect(src).toContain('antiLagMode');
    expect(src).not.toMatch(/backdrop-blur|backdropFilter/);
  });

  it('31: neuralBridge system prompt includes Circuit EDA rules without leftover nano banana branding', () => {
    const prompt = getSystemPrompt(AIMode.CHAT, Language.VIETNAMESE, '', '', false, 2, {
      userPrompt: 'làm mạch arduino uno với oled và cảm biến siêu âm',
    });
    expect(prompt).toContain('circuit');
    expect(prompt).not.toMatch(/nano\s*banana/i);
  });

  it('32: src/ directory preserves exact 98-file invariant and zero banned XD/sparkle artifacts', () => {
    expect(countFilesRecursive(path.join(ROOT, 'src'))).toBe(98);
    const circuitSrc = fs.readFileSync(path.join(ROOT, 'src/components/CircuitEdaStudio.tsx'), 'utf8');
    const redstoneSrc = fs.readFileSync(path.join(ROOT, 'src/lib/redstoneEngine.ts'), 'utf8');
    expect(circuitSrc).not.toMatch(/✨|🌟|⭐|\bXD\b/);
    expect(redstoneSrc).not.toMatch(/✨|🌟|⭐|\bXD\b/);
  });
});
