import { describe, expect, it } from 'vitest';
import {
  buildCustomRedstoneWorld,
  createRedstonePreset,
  FULL_MINECRAFT_CATALOG,
  getBlockAt,
  interactRedstoneBlock,
  isStairsBlock,
  placeRedstoneBlock,
  REDSTONE_PALETTE_ITEMS,
  resolveMinecraftIdToBlock,
  rotateRedstoneBlock,
  spawnMinecartOnRail,
  spawnProjectile,
  stepRedstoneTick,
} from '../src/lib/redstoneEngine';
import {
  buildCircuitDraftFromImagePixels,
  compileFirmwareSketch,
  computePcbLayoutAndEnclosure,
  createCircuitPreset,
  createInitialMcuState,
  MCU_BOARD_SPECS,
  parseCircuitEdaConfig,
  solveCircuitElectrical,
  stepMcuSimulation,
} from '../src/lib/circuitEdaEngine';
import { parsePhysicsSimConfig } from '../src/lib/physicsSimEngine';
import { classifyImplicitVisualIntent, getSystemPrompt } from '../src/lib/neuralBridge';
import { AIMode, Language } from '../src/types';

// ============================================================================
// 1. Redstone 3D Dispenser Interaction & Arrow Firing Tests (8 tests)
// ============================================================================

describe('Redstone Dispenser Interaction & Arrow Firing', () => {
  it('1. Direct interactRedstoneBlock on Dispenser fires a real arrow in facing direction (east)', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 2, 2, 5, 'dispenser', 'e');
    expect(w.arrows.length).toBe(0);

    w = interactRedstoneBlock(w, 2, 2, 5);
    expect(w.arrows.length).toBe(1);
    const arrow = w.arrows[0];
    expect(arrow.kind).toBe('arrow');
    expect(arrow.vx).toBe(3.0);
    expect(Math.hypot(arrow.vx, arrow.vy, arrow.vz) * 20).toBeCloseTo(60, 0);
    expect(arrow.vz).toBeCloseTo(0, 4);
    expect(getBlockAt(w, 2, 2, 5).powered).toBe(true);
  });

  it('2. Direct interactRedstoneBlock works across n, s, w, up, down facings', () => {
    const dirs: Array<{ f: 'n' | 's' | 'w' | 'up' | 'down'; check: (a: any) => boolean }> = [
      { f: 'n', check: (a) => a.vz < -1.0 },
      { f: 's', check: (a) => a.vz > 1.0 },
      { f: 'w', check: (a) => a.vx < -1.0 },
      { f: 'up', check: (a) => a.vy > 1.0 },
      { f: 'down', check: (a) => a.vy < -1.0 },
    ];
    for (const d of dirs) {
      let w = createRedstonePreset('sandbox');
      w = placeRedstoneBlock(w, 5, 3, 5, 'dispenser', d.f);
      w = interactRedstoneBlock(w, 5, 3, 5);
      expect(w.arrows.length).toBe(1);
      expect(d.check(w.arrows[0])).toBe(true);
    }
  });

  it('3. Dispenser brief pulse resets after cooldown ticks so user can click-fire again', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 2, 2, 5, 'dispenser', 'e');
    w = interactRedstoneBlock(w, 2, 2, 5);
    expect(getBlockAt(w, 2, 2, 5).powered).toBe(true);

    for (let i = 0; i < 4; i++) w = stepRedstoneTick(w);
    expect(getBlockAt(w, 2, 2, 5).powered).toBe(false);

    w = interactRedstoneBlock(w, 2, 2, 5);
    expect(w.arrows.length).toBe(2);
  });

  it('4. Redstone lever triggers Dispenser exactly once per rising edge', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 3, 1, 5, 'lever', 'up');
    w = placeRedstoneBlock(w, 4, 1, 5, 'redstone_dust');
    w = placeRedstoneBlock(w, 5, 1, 5, 'dispenser', 'e');

    w = interactRedstoneBlock(w, 3, 1, 5); // turn ON
    w = stepRedstoneTick(w);
    expect(w.arrows.length).toBe(1);

    // Staying ON should NOT fire continuously every tick
    w = stepRedstoneTick(w);
    w = stepRedstoneTick(w);
    expect(w.arrows.length).toBe(1);

    // Toggle OFF then ON fires a second arrow
    w = interactRedstoneBlock(w, 3, 1, 5);
    w = stepRedstoneTick(w);
    w = interactRedstoneBlock(w, 3, 1, 5);
    w = stepRedstoneTick(w);
    expect(w.arrows.length).toBe(2);
  });

  it('5. Dispenser supports quasi-connectivity from powered wire/block above (y+1)', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 5, 1, 5, 'dispenser', 'e');
    w = placeRedstoneBlock(w, 4, 2, 5, 'redstone_block');
    w = placeRedstoneBlock(w, 5, 2, 5, 'redstone_dust');
    w = stepRedstoneTick(w);
    expect(w.arrows.length).toBe(1);
    expect(w.arrows[0].vx).toBeGreaterThan(1.0);
  });

  it('6. Arrow fired from Dispenser strikes a Target block and powers adjacent Redstone Lamp', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 2, 2, 5, 'dispenser', 'e');
    w = placeRedstoneBlock(w, 7, 2, 5, 'target');
    w = placeRedstoneBlock(w, 7, 3, 5, 'redstone_lamp');

    w = interactRedstoneBlock(w, 2, 2, 5);
    for (let i = 0; i < 8; i++) w = stepRedstoneTick(w);

    expect(w.arrows[0]?.stuck).toBe(true);
    expect(getBlockAt(w, 7, 2, 5).powered).toBe(true);
    expect(getBlockAt(w, 7, 3, 5).powered).toBe(true);
  });

  it('7. Arrow fired from Dispenser detonates a TNT Minecart in its path', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 2, 1, 5, 'dispenser', 'e');
    w = placeRedstoneBlock(w, 6, 1, 5, 'rail', 'e');
    w = spawnMinecartOnRail(w, 6, 1, 5, 'tnt_minecart', 1);

    w = interactRedstoneBlock(w, 2, 1, 5);
    for (let i = 0; i < 6; i++) w = stepRedstoneTick(w);

    expect(w.explosions.some((e) => e.sourceType === 'tnt_minecart')).toBe(true);
    expect(w.carts.length).toBe(0);
  });

  it('8. Preset projectile_range button powers Dispenser to fire arrow & custom blueprint supports Dispenser', () => {
    let w = createRedstonePreset('projectile_range');
    const initialArrows = w.arrows.length;
    w = interactRedstoneBlock(w, 0, 2, 5); // press button next to dispenser at (1,2,5)
    w = stepRedstoneTick(w);
    expect(w.arrows.length).toBeGreaterThan(initialArrows);

    let custom = buildCustomRedstoneWorld({
      blocks: [
        { x: 3, y: 2, z: 4, type: 'dispenser', facing: 'south' },
      ],
    });
    custom = interactRedstoneBlock(custom, 3, 2, 4);
    expect(custom.arrows.length).toBe(1);
    expect(custom.arrows[0].vz).toBeGreaterThan(1.0);
  });
});

// ============================================================================
// 2. Digital Twin EDA: Presets, Parsing, SPICE, Firmware, PCB & Image (24 tests)
// ============================================================================

describe('Circuit Digital Twin & EDA Engine', () => {
  it('9. Creates all 4 circuit presets with valid components, wires, and compilable code', () => {
    const presets: Array<'esp32_ultrasonic' | 'arduino_pwm_led' | 'stm32_dht_servo' | 'fault_demo'> = [
      'esp32_ultrasonic',
      'arduino_pwm_led',
      'stm32_dht_servo',
      'fault_demo',
    ];
    for (const pid of presets) {
      const cfg = createCircuitPreset(pid);
      expect(cfg.components.length).toBeGreaterThan(0);
      expect(cfg.wires.length).toBeGreaterThan(0);
      const compiled = compileFirmwareSketch(cfg.code);
      expect(compiled.ok).toBe(true);
    }
  });

  it('10. Defines distinct MCU electrical specs for ESP32 (3.3V), Arduino Uno (5V), and STM32 (3.3V)', () => {
    expect(MCU_BOARD_SPECS.esp32.logicVoltage).toBe(3.3);
    expect(MCU_BOARD_SPECS.arduino_uno.logicVoltage).toBe(5.0);
    expect(MCU_BOARD_SPECS.stm32.logicVoltage).toBe(3.3);
    expect(MCU_BOARD_SPECS.esp32.pins.length).toBeGreaterThanOrEqual(16);
  });

  it('11. Resiliently parses AI JSON circuit config with component/pin aliases & auto-layout', () => {
    const cfg = parseCircuitEdaConfig(
      JSON.stringify({
        board: 'arduino',
        viewMode: 'thermal',
        components: [
          { id: 'u1', type: 'hc-sr04' },
          { id: 'b1', type: 'pushbutton' },
        ],
        wires: [
          { fromCompId: 'mcu', fromPinId: '5V', toCompId: 'u1', toPinId: 'VCC' },
          { fromCompId: 'mcu', fromPinId: 'D2', toCompId: 'b1', toPinId: 'IN' },
        ],
        code: 'void setup() { pinMode(2, INPUT_PULLUP); }\nvoid loop() { delay(100); }',
      })
    );
    expect(cfg.board).toBe('arduino_uno');
    expect(cfg.viewMode).toBe('thermal');
    expect(cfg.components[0].type).toBe('ultrasonic');
    expect(cfg.components[1].type).toBe('button');
    expect(cfg.components[0].x).toBeGreaterThan(300);
  });

  it('12. Computes accurate Ohm-law current & zero faults for LED + 220Ω resistor', () => {
    const cfg = parseCircuitEdaConfig({
      board: 'arduino_uno',
      components: [
        { id: 'r1', type: 'resistor', label: 'R1', x: 400, y: 150, ohms: 220 },
        { id: 'l1', type: 'led', label: 'LED1', x: 520, y: 150 },
      ],
      wires: [
        { id: 'w1', fromCompId: 'mcu', fromPinId: 'D2', toCompId: 'r1', toPinId: '1', color: '#22c55e' },
        { id: 'w2', fromCompId: 'r1', fromPinId: '2', toCompId: 'l1', toPinId: 'A', color: '#22c55e' },
        { id: 'w3', fromCompId: 'l1', fromPinId: 'K', toCompId: 'mcu', toPinId: 'GND1', color: '#64748b' },
      ],
      code: 'void setup() { pinMode(2, OUTPUT); }\nvoid loop() { digitalWrite(2, HIGH); delay(200); }',
    });
    const compiled = compileFirmwareSketch(cfg.code);
    let mcu = createInitialMcuState(compiled);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);

    const snap = solveCircuitElectrical(cfg, mcu);
    expect(snap.faults.length).toBe(0);
    // (5.0V - 2.0V) / 220Ω ≈ 13.6 mA
    expect(snap.componentMetrics.l1.currentMa).toBeCloseTo(13.6, 0);
    expect(snap.componentMetrics.l1.smoking).toBe(false);
  });

  it('13. Detects critical direct 5V-to-GND short circuit and spikes thermal load', () => {
    const cfg = parseCircuitEdaConfig({
      board: 'arduino_uno',
      components: [],
      wires: [{ id: 'w1', fromCompId: 'mcu', fromPinId: '5V', toCompId: 'mcu', toPinId: 'GND1', color: '#ef4444' }],
      code: 'void setup() {}\nvoid loop() { delay(100); }',
    });
    const compiled = compileFirmwareSketch(cfg.code);
    const mcu = createInitialMcuState(compiled);
    const snap = solveCircuitElectrical(cfg, mcu);
    expect(snap.faults.some((f) => f.code === 'short_circuit')).toBe(true);
    expect(snap.maxTempC).toBeGreaterThanOrEqual(100);
  });

  it('14. Detects GPIO output pin conflict when active pin (D4) is shorted to GND', () => {
    const cfg = createCircuitPreset('fault_demo');
    const compiled = compileFirmwareSketch(cfg.code);
    let mcu = createInitialMcuState(compiled);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    const snap = solveCircuitElectrical(cfg, mcu);
    expect(snap.faults.some((f) => f.code === 'pin_conflict' && f.pinId === 'D4')).toBe(true);
  });

  it('15. Detects overvoltage when 5V VIN is tied to a 3.3V ESP32 GPIO pin', () => {
    const cfg = createCircuitPreset('fault_demo');
    const compiled = compileFirmwareSketch(cfg.code);
    const mcu = createInitialMcuState(compiled);
    const snap = solveCircuitElectrical(cfg, mcu);
    expect(snap.faults.some((f) => f.code === 'overvoltage' && f.pinId === 'D13')).toBe(true);
  });

  it('16. Detects LED missing current-limiting resistor and marks smoking=true', () => {
    const cfg = createCircuitPreset('fault_demo');
    const compiled = compileFirmwareSketch(cfg.code);
    let mcu = createInitialMcuState(compiled);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    const snap = solveCircuitElectrical(cfg, mcu);
    expect(snap.faults.some((f) => f.code === 'led_no_resistor')).toBe(true);
    expect(snap.componentMetrics.led1.smoking).toBe(true);
  });

  it('17. Detects floating ground warning on Servo when 5V is connected without GND', () => {
    const cfg = parseCircuitEdaConfig({
      board: 'arduino_uno',
      components: [{ id: 'srv1', type: 'servo', label: 'Servo 1', x: 450, y: 200 }],
      wires: [{ id: 'w1', fromCompId: 'mcu', fromPinId: '5V', toCompId: 'srv1', toPinId: 'VCC', color: '#ef4444' }],
      code: 'void setup() {}\nvoid loop() { delay(100); }',
    });
    const mcu = createInitialMcuState(compileFirmwareSketch(cfg.code));
    const snap = solveCircuitElectrical(cfg, mcu);
    expect(snap.faults.some((f) => f.code === 'floating_ground')).toBe(true);
  });

  it('18. Pressed push-button closes electrical path in SPICE union-find solver', () => {
    const base = {
      board: 'esp32' as const,
      components: [
        { id: 'b1', type: 'button' as const, label: 'BTN', x: 370, y: 150, pressed: false },
        { id: 'r1', type: 'resistor' as const, label: 'R', x: 450, y: 150, ohms: 220 },
        { id: 'l1', type: 'led' as const, label: 'LED', x: 540, y: 150 },
      ],
      wires: [
        { id: 'w1', fromCompId: 'mcu', fromPinId: '3V3', toCompId: 'b1', toPinId: '1', color: '#ef4444' },
        { id: 'w2', fromCompId: 'b1', fromPinId: '2', toCompId: 'r1', toPinId: '1', color: '#22c55e' },
        { id: 'w3', fromCompId: 'r1', fromPinId: '2', toCompId: 'l1', toPinId: 'A', color: '#22c55e' },
        { id: 'w4', fromCompId: 'l1', fromPinId: 'K', toCompId: 'mcu', toPinId: 'GND1', color: '#64748b' },
      ],
      code: 'void setup() {}\nvoid loop() { delay(100); }',
    };
    const mcu = createInitialMcuState(compileFirmwareSketch(base.code));
    const openSnap = solveCircuitElectrical(parseCircuitEdaConfig(base), mcu);
    expect(openSnap.componentMetrics.l1.activeLevel01).toBe(0);

    base.components[0].pressed = true;
    const closedSnap = solveCircuitElectrical(parseCircuitEdaConfig(base), mcu);
    expect(closedSnap.componentMetrics.l1.activeLevel01).toBeGreaterThan(0.3);
  });

  it('19. Compiler catches unmatched braces/parens and warns on missing delay() (Watchdog)', () => {
    const bad = compileFirmwareSketch('void setup() { pinMode(2, OUTPUT); \nvoid loop() { digitalWrite(2, HIGH); }');
    expect(bad.ok).toBe(false);
    expect(bad.errors.some((e) => e.includes('}'))).toBe(true);

    const wdt = compileFirmwareSketch('void setup() {}\nvoid loop() { digitalWrite(2, HIGH); }');
    expect(wdt.ok).toBe(true);
    expect(wdt.hasDelayInLoop).toBe(false);
    expect(wdt.warnings.some((w) => w.includes('Watchdog'))).toBe(true);
  });

  it('20. Executes C++ #define, digitalWrite, delay, and Serial.println across MCU ticks', () => {
    const cfg = parseCircuitEdaConfig({
      board: 'esp32',
      components: [],
      wires: [{ id: 'w1', fromCompId: 'mcu', fromPinId: 'D2', toCompId: 'mcu', toPinId: 'D15', color: '#22c55e' }],
      code: `#define LED 2
void setup() { pinMode(LED, OUTPUT); }
void loop() {
  digitalWrite(LED, HIGH);
  Serial.println("ON");
  delay(100);
  digitalWrite(LED, LOW);
  delay(100);
}`,
    });
    const compiled = compileFirmwareSketch(cfg.code);
    let mcu = createInitialMcuState(compiled);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    expect(mcu.gpioOut[2]).toBe(1);
    expect(mcu.serialLogs.some((l) => l.includes('ON'))).toBe(true);

    // Advance past 100ms delay -> turns LOW
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    expect(mcu.gpioOut[2]).toBe(0);
  });

  it('21. Arduino PWM sketch reacts to virtual potentiometer slider value01', () => {
    const cfg = createCircuitPreset('arduino_pwm_led');
    const compiled = compileFirmwareSketch(cfg.code);
    cfg.components[0].value01 = 0.8; // ~818 ADC -> ~204 PWM (~0.80 duty)
    let mcu = createInitialMcuState(compiled);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    expect(mcu.gpioOut[9]).toBeGreaterThan(0.7);

    cfg.components[0].value01 = 0.1; // ~102 ADC -> ~25 PWM (~0.10 duty)
    mcu = stepMcuSimulation(mcu, compiled, cfg, 250);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    expect(mcu.gpioOut[9]).toBeLessThan(0.25);
  });

  it('22. Ultrasonic pulseIn if/else triggers LED & Buzzer tone when distanceCm < 30', () => {
    const cfg = createCircuitPreset('esp32_ultrasonic');
    const compiled = compileFirmwareSketch(cfg.code);

    cfg.components[0].distanceCm = 55; // far -> clear
    let mcu = createInitialMcuState(compiled);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    expect(mcu.gpioOut[2]).toBe(0);
    expect(mcu.buzzerFreqHz).toBe(0);

    cfg.components[0].distanceCm = 14; // close -> alert!
    mcu = stepMcuSimulation(mcu, compiled, cfg, 300);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    expect(mcu.gpioOut[2]).toBe(1);
    expect(mcu.buzzerFreqHz).toBe(1200);
  });

  it('23. DHT22 readTemperature drives STM32 Servo angle between 30 deg and 120 deg', () => {
    const cfg = createCircuitPreset('stm32_dht_servo');
    const compiled = compileFirmwareSketch(cfg.code);

    cfg.components[0].tempC = 22;
    let mcu = createInitialMcuState(compiled);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    expect(mcu.servoAngleDeg).toBe(30);

    cfg.components[0].tempC = 36;
    mcu = stepMcuSimulation(mcu, compiled, cfg, 400);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    expect(mcu.servoAngleDeg).toBe(120);
  });

  it('24. MicroPython Pin/value/time.sleep/print compiles and runs natively', () => {
    const pyCode = `from machine import Pin
import time
led = Pin(2, Pin.OUT)
while True:
    led.value(1)
    print("PY_HIGH")
    time.sleep(0.2)`;
    const cfg = parseCircuitEdaConfig({
      board: 'esp32',
      components: [{ id: 'l1', type: 'led', label: 'LED', x: 420, y: 150 }],
      wires: [{ id: 'w1', fromCompId: 'mcu', fromPinId: 'D2', toCompId: 'l1', toPinId: 'A', color: '#22c55e' }],
      code: pyCode,
    });
    const compiled = compileFirmwareSketch(cfg.code);
    expect(compiled.ok).toBe(true);
    expect(compiled.language).toBe('micropython');

    let mcu = createInitialMcuState(compiled);
    mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    expect(mcu.gpioOut[2]).toBe(1);
    expect(mcu.serialLogs.some((l) => l.includes('PY_HIGH'))).toBe(true);
  });

  it('25. Records live Logic Analyzer waveform samples for wired GPIO channels', () => {
    const cfg = createCircuitPreset('arduino_pwm_led');
    const compiled = compileFirmwareSketch(cfg.code);
    let mcu = createInitialMcuState(compiled);
    for (let i = 0; i < 6; i++) {
      mcu = stepMcuSimulation(mcu, compiled, cfg, 50);
    }
    expect(mcu.logicChannels.D9).toBeDefined();
    expect(mcu.logicChannels.D9.samples.length).toBe(48);
    expect(Math.max(...mcu.logicChannels.D9.samples)).toBeGreaterThan(0);
  });

  it('26. Generates Top/Bottom PCB X-Ray traces with thicker power traces', () => {
    const cfg = createCircuitPreset('esp32_ultrasonic');
    const { traces } = computePcbLayoutAndEnclosure(cfg);
    expect(traces.length).toBe(cfg.wires.length);
    expect(traces.some((t) => t.layer === 'top')).toBe(true);
    expect(traces.some((t) => t.layer === 'bottom')).toBe(true);
    const pwr = traces.find((t) => t.wireId === 'w1');
    const sig = traces.find((t) => t.wireId === 'w2');
    expect(pwr!.widthMm).toBeGreaterThan(sig!.widthMm);
  });

  it('27. Enclosure Fit detects clear fit vs overlapping component & excessive height', () => {
    const cleanCfg = createCircuitPreset('esp32_ultrasonic');
    expect(computePcbLayoutAndEnclosure(cleanCfg).enclosure.fits).toBe(true);

    const crampedCfg = createCircuitPreset('stm32_dht_servo'); // Servo height 28mm > 26mm boxDepthMm
    const rep = computePcbLayoutAndEnclosure(crampedCfg);
    expect(rep.enclosure.fits).toBe(false);
    expect(rep.enclosure.issues.some((i) => i.includes('vượt nắp'))).toBe(true);
  });

  it('28. Reference Image draft builder extracts colored LED/pot clusters and builds safe circuit', () => {
    const w = 40;
    const h = 30;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      if (i < (w * h) / 2) {
        // Red cluster
        rgba[p] = 230;
        rgba[p + 1] = 20;
        rgba[p + 2] = 20;
      } else {
        // Green cluster
        rgba[p] = 20;
        rgba[p + 1] = 220;
        rgba[p + 2] = 40;
      }
      rgba[p + 3] = 255;
    }
    const drafted = buildCircuitDraftFromImagePixels(w, h, rgba, 'esp32');
    expect(drafted.components.filter((c) => c.type === 'led').length).toBe(2);
    expect(drafted.components.filter((c) => c.type === 'resistor').length).toBe(2);
    const comp = compileFirmwareSketch(drafted.code);
    expect(comp.ok).toBe(true);
    const snap = solveCircuitElectrical(drafted, createInitialMcuState(comp));
    expect(snap.faults.length).toBe(0);
  });

  it('29. parsePhysicsSimConfig routes circuit JSON & board fields cleanly to circuit_eda', () => {
    const sim = parsePhysicsSimConfig(
      JSON.stringify({
        type: 'circuit_eda',
        board: 'stm32',
        components: [{ id: 'l1', type: 'led', x: 400, y: 150 }],
        wires: [{ fromCompId: 'mcu', fromPinId: 'PA8', toCompId: 'l1', toPinId: 'A' }],
        code: 'void setup() {}\nvoid loop() { delay(100); }',
      })
    );
    expect(sim.type).toBe('circuit_eda');
    expect(sim.circuitConfig?.board).toBe('stm32');
    expect(sim.circuitConfig?.components[0].type).toBe('led');
  });

  it('30. parsePhysicsSimConfig auto-detects implicit circuit payload without explicit type', () => {
    const sim = parsePhysicsSimConfig(
      JSON.stringify({
        board: 'arduino_uno',
        components: [{ id: 'b1', type: 'buzzer' }],
        wires: [{ fromCompId: 'mcu', fromPinId: 'D9', toCompId: 'b1', toPinId: 'POS' }],
      })
    );
    expect(sim.type).toBe('circuit_eda');
    expect(sim.circuitConfig?.board).toBe('arduino_uno');
  });

  it('31. classifyImplicitVisualIntent prioritizes circuit_eda even when prompt also asks for C++ code', () => {
    const intent1 = classifyImplicitVisualIntent('Hãy vẽ bảng thiết kế mạch ESP32 với cảm biến siêu âm và viết code C++ trong code box');
    expect(intent1.preferPhysicsSim).toBe(true);
    expect(intent1.suppressVisuals).toBe(false);

    const intent2 = classifyImplicitVisualIntent('Vẽ mạch Arduino nối LED chân D9 từ ảnh đính kèm và code');
    expect(intent2.preferPhysicsSim).toBe(true);
  });

  it('32. getSystemPrompt includes circuit_eda JSON schema instructions when circuit EDA is requested', () => {
    const userPrompt = 'Vẽ mạch ESP32 nối LED D2 kèm code box';
    const intent = classifyImplicitVisualIntent(userPrompt);
    const sys = getSystemPrompt(AIMode.CHAT, Language.VIETNAMESE, '', '', false, 2, {
      userPrompt,
      visualIntent: intent,
    });
    expect(sys).toContain('circuit_eda');
    expect(sys).toContain('```circuit');
  });

  it('33. Stair blocks exist in FULL_MINECRAFT_CATALOG, REDSTONE_PALETTE_ITEMS, and match isStairsBlock', () => {
    const coreStairs = [
      'oak_stairs',
      'stone_stairs',
      'cobblestone_stairs',
      'stone_brick_stairs',
      'quartz_stairs',
      'brick_stairs',
    ] as const;
    for (const st of coreStairs) {
      expect(isStairsBlock(st)).toBe(true);
      expect(FULL_MINECRAFT_CATALOG.some((m) => m.type === st && m.directional)).toBe(true);
      expect(REDSTONE_PALETTE_ITEMS.some((p) => p.type === st)).toBe(true);
    }
    expect(isStairsBlock('oak_planks')).toBe(false);
  });

  it('34. resolveMinecraftIdToBlock maps schematic stair IDs to stepped stair types instead of full cubes', () => {
    expect(resolveMinecraftIdToBlock('minecraft:oak_stairs').type).toBe('oak_stairs');
    expect(resolveMinecraftIdToBlock('minecraft:spruce_stairs')).toMatchObject({
      type: 'oak_stairs',
      customMinecraftId: 'minecraft:spruce_stairs',
    });
    expect(resolveMinecraftIdToBlock('minecraft:deepslate_brick_stairs')).toMatchObject({
      type: 'stone_brick_stairs',
      customMinecraftId: 'minecraft:deepslate_brick_stairs',
    });
    expect(resolveMinecraftIdToBlock('minecraft:cut_copper_stairs')).toMatchObject({
      type: 'stone_brick_stairs',
      customMinecraftId: 'minecraft:cut_copper_stairs',
    });
    expect(resolveMinecraftIdToBlock('minecraft:smooth_quartz_stairs').type).toBe('quartz_stairs');
    expect(resolveMinecraftIdToBlock('minecraft:sandstone_stairs').type).toBe('stone_stairs');
  });

  it('35. rotateRedstoneBlock cycles stair facing through cardinal and upside-down states', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 4, 1, 4, 'oak_stairs', 'n');
    expect(getBlockAt(w, 4, 1, 4).facing).toBe('n');
    w = rotateRedstoneBlock(w, 4, 1, 4);
    expect(getBlockAt(w, 4, 1, 4).facing).toBe('e');
    w = rotateRedstoneBlock(w, 4, 1, 4);
    expect(getBlockAt(w, 4, 1, 4).facing).toBe('s');
    w = rotateRedstoneBlock(w, 4, 1, 4);
    expect(getBlockAt(w, 4, 1, 4).facing).toBe('w');
    w = rotateRedstoneBlock(w, 4, 1, 4);
    expect(getBlockAt(w, 4, 1, 4).facing).toBe('up');
    w = rotateRedstoneBlock(w, 4, 1, 4);
    expect(getBlockAt(w, 4, 1, 4).facing).toBe('down');
  });

  it('36. Stairs do not cut off diagonal Redstone wire climbing beside them (transparent non-conductor)', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 2, 1, 5, 'lever', 'up');
    w = interactRedstoneBlock(w, 2, 1, 5);
    w = placeRedstoneBlock(w, 3, 1, 5, 'redstone_dust');
    w = placeRedstoneBlock(w, 4, 1, 5, 'stone');
    w = placeRedstoneBlock(w, 4, 2, 5, 'redstone_dust');
    // Place stair directly above the lower dust at (3, 2, 5): Java stairs never block step-up dust!
    w = placeRedstoneBlock(w, 3, 2, 5, 'stone_brick_stairs', 'e');
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 2, 5).power).toBeGreaterThan(0);
  });

  it('37. Dispenser arrows collide and stick into placed Stair blocks', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 2, 2, 5, 'dispenser', 'e');
    w = placeRedstoneBlock(w, 6, 2, 5, 'oak_stairs', 'w');
    w = interactRedstoneBlock(w, 2, 2, 5);
    for (let i = 0; i < 6; i++) {
      w = stepRedstoneTick(w);
    }
    expect(w.arrows.length).toBe(1);
    expect(w.arrows[0].stuck).toBe(true);
    expect(w.arrows[0].stuckAt).toEqual({ x: 6, y: 2, z: 5 });
  });

  it('38. Powered Rail activates from floor/wall Lever and straight-line Redstone Dust alongside the rail', () => {
    // 38a: Floor lever on oak_planks next to powered_rail chain
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 2, 1, 5, 'oak_planks');
    w = placeRedstoneBlock(w, 2, 2, 5, 'lever', 'up');
    w = placeRedstoneBlock(w, 3, 1, 5, 'redstone_dust');
    w = placeRedstoneBlock(w, 4, 1, 5, 'redstone_dust');
    w = placeRedstoneBlock(w, 4, 1, 4, 'powered_rail', 'e');
    w = placeRedstoneBlock(w, 5, 1, 4, 'powered_rail', 'e');
    w = interactRedstoneBlock(w, 2, 2, 5);
    w = stepRedstoneTick(w);
    expect(getBlockAt(w, 4, 1, 4).powered).toBe(true);
    expect(getBlockAt(w, 5, 1, 4).powered).toBe(true);

    // 38b: Wall-mounted lever resting on south face of oak_planks powers block & adjacent powered_rail
    let wWall = createRedstonePreset('sandbox');
    wWall = placeRedstoneBlock(wWall, 3, 2, 4, 'oak_planks');
    wWall = placeRedstoneBlock(wWall, 3, 2, 5, 'lever', 's');
    wWall = placeRedstoneBlock(wWall, 4, 2, 4, 'powered_rail', 'e');
    wWall = interactRedstoneBlock(wWall, 3, 2, 5);
    wWall = stepRedstoneTick(wWall);
    expect(getBlockAt(wWall, 3, 2, 4).strongPower).toBe(15);
    expect(getBlockAt(wWall, 4, 2, 4).powered).toBe(true);
  });

  it('39. Powered Rail launches stationary Minecart away from solid stopper block regardless of rail facing', () => {
    // Stopper on west (x=2), powered_rail at (3,1,5), track extending east (x=4..7)
    let wEast = createRedstonePreset('sandbox');
    wEast = placeRedstoneBlock(wEast, 2, 1, 5, 'stone');
    wEast = placeRedstoneBlock(wEast, 3, 1, 5, 'powered_rail', 'w'); // facing points toward stopper, engine must auto-push away!
    wEast = placeRedstoneBlock(wEast, 4, 1, 5, 'rail', 'e');
    wEast = placeRedstoneBlock(wEast, 5, 1, 5, 'rail', 'e');
    wEast = placeRedstoneBlock(wEast, 3, 1, 6, 'lever', 'up');
    wEast = interactRedstoneBlock(wEast, 3, 1, 6);
    wEast = spawnMinecartOnRail(wEast, 3, 1, 5, 'minecart', 1);
    for (let t = 0; t < 6; t++) {
      wEast = stepRedstoneTick(wEast);
    }
    expect(wEast.carts.length).toBe(1);
    expect(wEast.carts[0].x).toBeGreaterThan(3.5);
    expect(wEast.carts[0].vx).toBeGreaterThan(0);

    // Stopper on east (x=7), powered_rail at (6,1,5), track extending west (x=3..5)
    let wWest = createRedstonePreset('sandbox');
    wWest = placeRedstoneBlock(wWest, 7, 1, 5, 'stone');
    wWest = placeRedstoneBlock(wWest, 6, 1, 5, 'powered_rail', 'e');
    wWest = placeRedstoneBlock(wWest, 5, 1, 5, 'rail', 'e');
    wWest = placeRedstoneBlock(wWest, 4, 1, 5, 'rail', 'e');
    wWest = placeRedstoneBlock(wWest, 6, 1, 6, 'lever', 'up');
    wWest = interactRedstoneBlock(wWest, 6, 1, 6);
    wWest = spawnMinecartOnRail(wWest, 6, 1, 5, 'minecart', 1);
    for (let t = 0; t < 6; t++) {
      wWest = stepRedstoneTick(wWest);
    }
    expect(wWest.carts[0].x).toBeLessThan(5.5);
    expect(wWest.carts[0].vx).toBeLessThan(0);
  });

  it('40. Arrows and Tridents never despawn past 200+ stuck ticks while Snowballs still clean up', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 6, 2, 5, 'stone');
    w = spawnProjectile(w, 'arrow', { x: 4, y: 2, z: 5 }, { x: 2.0, y: 0, z: 0 });
    w = spawnProjectile(w, 'trident', { x: 4, y: 2, z: 5 }, { x: 2.0, y: 0, z: 0 });
    w = spawnProjectile(w, 'snowball', { x: 4, y: 2, z: 5 }, { x: 2.0, y: 0, z: 0 });

    for (let t = 0; t < 240; t++) {
      w = stepRedstoneTick(w);
    }
    const kinds = w.arrows.map((a) => a.kind);
    expect(kinds).toContain('arrow');
    expect(kinds).toContain('trident');
    expect(kinds).not.toContain('snowball');
    const stuckArrow = w.arrows.find((a) => a.kind === 'arrow');
    expect(stuckArrow?.stuck).toBe(true);
    expect(stuckArrow?.stuckAge).toBeGreaterThanOrEqual(200);
  });

  it('41. Arrows stack cleanly past 24 (e.g. 40 stacked arrows) and custom blueprints honor projectile count', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 7, 2, 5, 'stone');
    w = spawnProjectile(w, 'arrow', { x: 3, y: 2, z: 5 }, { x: 2.5, y: 0, z: 0 }, { count: 40 });
    expect(w.arrows.length).toBe(40);
    for (let t = 0; t < 20; t++) {
      w = stepRedstoneTick(w);
    }
    expect(w.arrows.length).toBe(40);
    expect(w.arrows.every((a) => a.stuck)).toBe(true);

    const custom = buildCustomRedstoneWorld({
      blocks: [{ x: 8, y: 2, z: 5, type: 'stone' }],
      projectiles: [{ kind: 'arrow', x: 2, y: 2, z: 5, vx: 3.0, vy: 0, vz: 0, count: 32 }],
    });
    expect(custom.arrows.length).toBe(32);
  });

  it('42. Design prompts automatically enable diagram generation in classifyImplicitVisualIntent & getSystemPrompt', () => {
    const sysIntent = classifyImplicitVisualIntent('Hãy thiết kế hệ thống thanh toán ví điện tử an toàn');
    expect(sysIntent.preferChart).toBe(true);
    expect(sysIntent.preferFlowchart).toBe(true);
    expect(sysIntent.suppressVisuals).toBe(false);

    const dbIntent = classifyImplicitVisualIntent('Thiết kế cơ sở dữ liệu quản lý thư viện');
    expect(dbIntent.preferChart).toBe(true);
    expect(dbIntent.preferFlowchart).toBe(true);

    const sysPrompt = getSystemPrompt(AIMode.CHAT, Language.VIETNAMESE, '', '', false, 2, {
      userPrompt: 'Hãy thiết kế hệ thống thanh toán ví điện tử an toàn',
      visualIntent: sysIntent,
    });
    expect(sysPrompt).toContain('flowchart');
    expect(sysPrompt).toContain('KÊU THIẾT KẾ PHẢI VẼ SƠ ĐỒ');

    const circuitDesign = classifyImplicitVisualIntent('Thiết kế mạch điều khiển bơm nước tự động dùng ESP32');
    expect(circuitDesign.preferPhysicsSim).toBe(true);

    const debugPrompt = classifyImplicitVisualIntent('fix lỗi TypeError trong React component');
    expect(debugPrompt.suppressVisuals).toBe(true);
  });

  it('43. Stacked TNT Minecarts wait until traveling > 1 block before exploding on powered rail', () => {
    let w = createRedstonePreset('sandbox');
    w = placeRedstoneBlock(w, 2, 1, 5, 'powered_rail', 'e');
    w = placeRedstoneBlock(w, 3, 1, 5, 'powered_rail', 'e');
    w = placeRedstoneBlock(w, 4, 1, 5, 'rail', 'e');
    w = placeRedstoneBlock(w, 5, 1, 5, 'rail', 'e');
    w = placeRedstoneBlock(w, 2, 1, 6, 'lever', 'up');
    w = interactRedstoneBlock(w, 2, 1, 6);
    w = spawnMinecartOnRail(w, 2, 1, 5, 'tnt_minecart', 5);
    w = stepRedstoneTick(w);
    // Still under 1 block travel on tick 1 -> should not have exploded yet
    expect(w.explosions.length).toBe(0);
    expect(w.carts.length).toBe(5);
    let explodedAfterOneBlock = false;
    for (let t = 0; t < 15; t++) {
      w = stepRedstoneTick(w);
      if (w.explosions.length > 0) explodedAfterOneBlock = true;
    }
    // After moving > 1 block together -> detonates and clears the stack!
    expect(explodedAfterOneBlock).toBe(true);
    expect(w.carts.length).toBe(0);
  });
});

