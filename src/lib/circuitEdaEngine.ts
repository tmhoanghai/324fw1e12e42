// ============================================================================
// Digital Twin & EDA Engine: SPICE Electrical Solver, MCU Firmware Emulator,
// Logic Analyzer/Oscilloscope, Thermal Hotspot, PCB X-Ray & Enclosure Fit
// ============================================================================

export type McuBoardType = 'esp32' | 'arduino_uno' | 'stm32';

export type CircuitViewMode = 'schematic' | 'thermal' | 'pcb_xray' | 'enclosure';

export type PinRole =
  | 'vcc3v3'
  | 'vcc5v'
  | 'gnd'
  | 'gpio'
  | 'pwm'
  | 'adc'
  | 'i2c_sda'
  | 'i2c_scl'
  | 'uart_tx'
  | 'uart_rx'
  | 'passive'
  | 'signal';

export type CircuitComponentType =
  | 'led'
  | 'ws2812'
  | 'oled'
  | 'module'
  | 'resistor'
  | 'capacitor'
  | 'button'
  | 'potentiometer'
  | 'buzzer'
  | 'servo'
  | 'ultrasonic'
  | 'dht22'
  | 'mpu6050'
  | 'vcc_5v'
  | 'vcc_3v3'
  | 'gnd_rail';

export interface PinDef {
  id: string;
  label: string;
  /** Offset relative to component origin (x, y) in board units */
  dx: number;
  dy: number;
  role: PinRole;
  maxVoltage: number;
  gpioNum?: number;
}

export interface BoardSpec {
  id: McuBoardType;
  name: string;
  shortName: string;
  logicVoltage: number;
  maxInputVoltage: number;
  width: number;
  height: number;
  usbSide: 'top' | 'left';
  pins: PinDef[];
}

export interface CircuitComponent {
  id: string;
  type: CircuitComponentType;
  label: string;
  x: number;
  y: number;
  rotation?: number;
  /** Electrical / virtual sensor properties */
  color?: string;
  ohms?: number;
  uf?: number;
  pressed?: boolean;
  value01?: number;
  distanceCm?: number;
  tempC?: number;
  humidityPct?: number;
  tiltDeg?: number;
  servoAngleDeg?: number;
  freqHz?: number;
  ledCount?: number;
  customPins?: string[];
}

export interface CircuitWire {
  id: string;
  fromCompId: string;
  fromPinId: string;
  toCompId: string;
  toPinId: string;
  color: string;
  protocolHint?: 'power' | 'gnd' | 'gpio' | 'pwm' | 'i2c' | 'spi' | 'uart';
}

export interface CircuitEdaConfig {
  title?: string;
  board: McuBoardType;
  viewMode?: CircuitViewMode;
  components: CircuitComponent[];
  wires: CircuitWire[];
  code: string;
  sourceImage?: string;
}

export interface CircuitFault {
  id: string;
  severity: 'critical' | 'warning';
  code: 'short_circuit' | 'overvoltage' | 'led_no_resistor' | 'pin_conflict' | 'missing_pullup' | 'floating_ground';
  message: string;
  compId: string;
  pinId?: string;
  x: number;
  y: number;
}

export interface ComponentSimMetrics {
  voltageDropV: number;
  currentMa: number;
  powerMw: number;
  tempC: number;
  activeLevel01: number;
  servoAngleDeg: number;
  smoking: boolean;
}

export interface LogicChannelTrace {
  id: string;
  label: string;
  color: string;
  samples: number[]; // voltage 0..5V
}

export interface CircuitElectricalSnapshot {
  pinVoltages: Record<string, number>;
  pinCurrentMa: Record<string, number>;
  componentMetrics: Record<string, ComponentSimMetrics>;
  faults: CircuitFault[];
  totalCurrentMa: number;
  totalPowerMw: number;
  maxTempC: number;
}

export interface CompiledFirmware {
  ok: boolean;
  language: 'cpp' | 'micropython';
  errors: string[];
  warnings: string[];
  pinModes: Record<number, 'OUTPUT' | 'INPUT' | 'INPUT_PULLUP'>;
  constants: Record<string, number>;
  setupOps: ParsedOp[];
  loopOps: ParsedOp[];
  usesI2c: boolean;
  hasDelayInLoop: boolean;
}

export type ParsedOp =
  | { kind: 'pinMode'; pinExpr: string; mode: 'OUTPUT' | 'INPUT' | 'INPUT_PULLUP' }
  | { kind: 'digitalWrite'; pinExpr: string; valExpr: string }
  | { kind: 'analogWrite'; pinExpr: string; valExpr: string }
  | { kind: 'servoWrite'; angleExpr: string; pinExpr?: string }
  | { kind: 'tone'; pinExpr: string; freqExpr: string }
  | { kind: 'noTone'; pinExpr: string }
  | { kind: 'delay'; msExpr: string }
  | { kind: 'serialPrint'; textExpr: string }
  | { kind: 'assign'; name: string; expr: string }
  | { kind: 'ifBlock'; cond: string; thenOps: ParsedOp[]; elseOps: ParsedOp[] };

export interface McuRuntimeState {
  elapsedMs: number;
  stepCursor: number;
  waitRemainingMs: number;
  setupDone: boolean;
  gpioOut: Record<number, number>; // 0..1 digital/PWM duty
  vars: Record<string, number>;
  servoAngleDeg: number;
  buzzerFreqHz: number;
  serialLogs: string[];
  watchdogWarning: boolean;
  stackDepthEstimate: number;
  logicChannels: Record<string, LogicChannelTrace>;
}

export interface PcbTraceSegment {
  wireId: string;
  layer: 'top' | 'bottom';
  color: string;
  points: Array<{ x: number; y: number }>;
  widthMm: number;
}

export interface EnclosureFitReport {
  fits: boolean;
  boxWidth: number;
  boxHeight: number;
  boxDepthMm: number;
  maxComponentHeightMm: number;
  usbAligned: boolean;
  issues: string[];
}

// ============================================================================
// Board Specifications (MCU Pinouts)
// ============================================================================

export const MCU_BOARD_SPECS: Record<McuBoardType, BoardSpec> = {
  esp32: {
    id: 'esp32',
    name: 'ESP32 DevKit v1 (3.3V Dual-Core Wi-Fi/BLE)',
    shortName: 'ESP32',
    logicVoltage: 3.3,
    maxInputVoltage: 3.6,
    width: 112,
    height: 196,
    usbSide: 'top',
    pins: [
      { id: '3V3', label: '3V3', dx: -52, dy: -64, role: 'vcc3v3', maxVoltage: 3.6 },
      { id: 'GND1', label: 'GND', dx: -52, dy: -44, role: 'gnd', maxVoltage: 0 },
      { id: 'D15', label: 'D15', dx: -52, dy: -24, role: 'gpio', maxVoltage: 3.6, gpioNum: 15 },
      { id: 'D2', label: 'D2', dx: -52, dy: -4, role: 'pwm', maxVoltage: 3.6, gpioNum: 2 },
      { id: 'D4', label: 'D4', dx: -52, dy: 16, role: 'gpio', maxVoltage: 3.6, gpioNum: 4 },
      { id: 'RX2', label: 'RX2', dx: -52, dy: 36, role: 'uart_rx', maxVoltage: 3.6, gpioNum: 16 },
      { id: 'TX2', label: 'TX2', dx: -52, dy: 56, role: 'uart_tx', maxVoltage: 3.6, gpioNum: 17 },
      { id: 'D5', label: 'D5', dx: -52, dy: 76, role: 'pwm', maxVoltage: 3.6, gpioNum: 5 },

      { id: 'VIN', label: 'VIN 5V', dx: 52, dy: -64, role: 'vcc5v', maxVoltage: 5.5 },
      { id: 'GND2', label: 'GND', dx: 52, dy: -44, role: 'gnd', maxVoltage: 0 },
      { id: 'D13', label: 'D13', dx: 52, dy: -24, role: 'gpio', maxVoltage: 3.6, gpioNum: 13 },
      { id: 'D12', label: 'D12', dx: 52, dy: -4, role: 'adc', maxVoltage: 3.6, gpioNum: 12 },
      { id: 'D14', label: 'D14', dx: 52, dy: 16, role: 'pwm', maxVoltage: 3.6, gpioNum: 14 },
      { id: 'D21', label: 'D21 (SDA)', dx: 52, dy: 36, role: 'i2c_sda', maxVoltage: 3.6, gpioNum: 21 },
      { id: 'D22', label: 'D22 (SCL)', dx: 52, dy: 56, role: 'i2c_scl', maxVoltage: 3.6, gpioNum: 22 },
      { id: 'D34', label: 'D34 (ADC)', dx: 52, dy: 76, role: 'adc', maxVoltage: 3.6, gpioNum: 34 },
    ],
  },
  arduino_uno: {
    id: 'arduino_uno',
    name: 'Arduino Uno R3 (ATmega328P · 5V)',
    shortName: 'Arduino Uno',
    logicVoltage: 5.0,
    maxInputVoltage: 5.5,
    width: 148,
    height: 196,
    usbSide: 'top',
    pins: [
      { id: '5V', label: '5V', dx: -68, dy: -64, role: 'vcc5v', maxVoltage: 5.5 },
      { id: '3V3', label: '3.3V', dx: -68, dy: -44, role: 'vcc3v3', maxVoltage: 3.6 },
      { id: 'GND1', label: 'GND', dx: -68, dy: -24, role: 'gnd', maxVoltage: 0 },
      { id: 'A0', label: 'A0', dx: -68, dy: -4, role: 'adc', maxVoltage: 5.5, gpioNum: 14 },
      { id: 'A1', label: 'A1', dx: -68, dy: 16, role: 'adc', maxVoltage: 5.5, gpioNum: 15 },
      { id: 'A4', label: 'A4 (SDA)', dx: -68, dy: 36, role: 'i2c_sda', maxVoltage: 5.5, gpioNum: 18 },
      { id: 'A5', label: 'A5 (SCL)', dx: -68, dy: 56, role: 'i2c_scl', maxVoltage: 5.5, gpioNum: 19 },
      { id: 'GND2', label: 'GND', dx: -68, dy: 76, role: 'gnd', maxVoltage: 0 },

      { id: 'D2', label: 'D2', dx: 68, dy: -64, role: 'gpio', maxVoltage: 5.5, gpioNum: 2 },
      { id: 'D3', label: 'D3~', dx: 68, dy: -44, role: 'pwm', maxVoltage: 5.5, gpioNum: 3 },
      { id: 'D4', label: 'D4', dx: 68, dy: -24, role: 'gpio', maxVoltage: 5.5, gpioNum: 4 },
      { id: 'D5', label: 'D5~', dx: 68, dy: -4, role: 'pwm', maxVoltage: 5.5, gpioNum: 5 },
      { id: 'D6', label: 'D6~', dx: 68, dy: 16, role: 'pwm', maxVoltage: 5.5, gpioNum: 6 },
      { id: 'D9', label: 'D9~', dx: 68, dy: 36, role: 'pwm', maxVoltage: 5.5, gpioNum: 9 },
      { id: 'D10', label: 'D10~', dx: 68, dy: 56, role: 'pwm', maxVoltage: 5.5, gpioNum: 10 },
      { id: 'D13', label: 'D13', dx: 68, dy: 76, role: 'gpio', maxVoltage: 5.5, gpioNum: 13 },
    ],
  },
  stm32: {
    id: 'stm32',
    name: 'STM32F103C8T6 BluePill (ARM Cortex-M3 · 3.3V)',
    shortName: 'STM32',
    logicVoltage: 3.3,
    maxInputVoltage: 3.6,
    width: 104,
    height: 196,
    usbSide: 'top',
    pins: [
      { id: '3V3', label: '3.3V', dx: -48, dy: -64, role: 'vcc3v3', maxVoltage: 3.6 },
      { id: 'GND1', label: 'GND', dx: -48, dy: -44, role: 'gnd', maxVoltage: 0 },
      { id: 'PA0', label: 'PA0 (ADC)', dx: -48, dy: -24, role: 'adc', maxVoltage: 3.6, gpioNum: 0 },
      { id: 'PA1', label: 'PA1', dx: -48, dy: -4, role: 'pwm', maxVoltage: 3.6, gpioNum: 1 },
      { id: 'PA2', label: 'PA2 (TX)', dx: -48, dy: 16, role: 'uart_tx', maxVoltage: 3.6, gpioNum: 2 },
      { id: 'PA3', label: 'PA3 (RX)', dx: 48, dy: 36, role: 'uart_rx', maxVoltage: 3.6, gpioNum: 3 },
      { id: 'PA5', label: 'PA5', dx: -48, dy: 56, role: 'gpio', maxVoltage: 3.6, gpioNum: 5 },
      { id: 'PA8', label: 'PA8 (PWM)', dx: -48, dy: 76, role: 'pwm', maxVoltage: 3.6, gpioNum: 8 },

      { id: '5V', label: '5V', dx: 48, dy: -64, role: 'vcc5v', maxVoltage: 5.5 },
      { id: 'GND2', label: 'GND', dx: 48, dy: -44, role: 'gnd', maxVoltage: 0 },
      { id: 'PB6', label: 'PB6 (SCL)', dx: 48, dy: -24, role: 'i2c_scl', maxVoltage: 3.6, gpioNum: 22 },
      { id: 'PB7', label: 'PB7 (SDA)', dx: 48, dy: -4, role: 'i2c_sda', maxVoltage: 3.6, gpioNum: 23 },
      { id: 'PB0', label: 'PB0', dx: 48, dy: 16, role: 'gpio', maxVoltage: 3.6, gpioNum: 16 },
      { id: 'PB1', label: 'PB1', dx: 48, dy: 36, role: 'pwm', maxVoltage: 3.6, gpioNum: 17 },
      { id: 'PC13', label: 'PC13', dx: 48, dy: 56, role: 'gpio', maxVoltage: 3.6, gpioNum: 13 },
      { id: 'PC14', label: 'PC14', dx: 48, dy: 76, role: 'gpio', maxVoltage: 3.6, gpioNum: 14 },
    ],
  },
};

export function getComponentPins(comp: CircuitComponent): PinDef[] {
  switch (comp.type) {
    case 'led':
      return [
        { id: 'A', label: 'Anode (+)', dx: -26, dy: 14, role: 'passive', maxVoltage: 5.5 },
        { id: 'K', label: 'Cathode (-)', dx: 26, dy: 14, role: 'gnd', maxVoltage: 5.5 },
      ];
    case 'resistor':
      return [
        { id: '1', label: 'P1', dx: -32, dy: 0, role: 'passive', maxVoltage: 24 },
        { id: '2', label: 'P2', dx: 32, dy: 0, role: 'passive', maxVoltage: 24 },
      ];
    case 'capacitor':
      return [
        { id: 'POS', label: '+', dx: -24, dy: 16, role: 'passive', maxVoltage: 16 },
        { id: 'NEG', label: '-', dx: 24, dy: 16, role: 'gnd', maxVoltage: 16 },
      ];
    case 'button':
      return [
        { id: '1', label: 'IN', dx: -26, dy: 0, role: 'passive', maxVoltage: 5.5 },
        { id: '2', label: 'OUT', dx: 26, dy: 0, role: 'passive', maxVoltage: 5.5 },
      ];
    case 'potentiometer':
      return [
        { id: 'VCC', label: 'VCC', dx: -24, dy: 24, role: 'vcc5v', maxVoltage: 5.5 },
        { id: 'SIG', label: 'SIG', dx: 0, dy: 24, role: 'adc', maxVoltage: 5.5 },
        { id: 'GND', label: 'GND', dx: 24, dy: 24, role: 'gnd', maxVoltage: 0 },
      ];
    case 'buzzer':
      return [
        { id: 'POS', label: '+', dx: -22, dy: 20, role: 'pwm', maxVoltage: 5.5 },
        { id: 'NEG', label: '-', dx: 22, dy: 20, role: 'gnd', maxVoltage: 0 },
      ];
    case 'servo':
      return [
        { id: 'SIG', label: 'PWM', dx: -24, dy: 24, role: 'pwm', maxVoltage: 5.5 },
        { id: 'VCC', label: '5V', dx: 0, dy: 24, role: 'vcc5v', maxVoltage: 6 },
        { id: 'GND', label: 'GND', dx: 24, dy: 24, role: 'gnd', maxVoltage: 0 },
      ];
    case 'ultrasonic':
      return [
        { id: 'VCC', label: 'VCC', dx: -30, dy: 24, role: 'vcc5v', maxVoltage: 5.5 },
        { id: 'TRIG', label: 'TRIG', dx: -10, dy: 24, role: 'gpio', maxVoltage: 5.5 },
        { id: 'ECHO', label: 'ECHO', dx: 10, dy: 24, role: 'gpio', maxVoltage: 5.5 },
        { id: 'GND', label: 'GND', dx: 30, dy: 24, role: 'gnd', maxVoltage: 0 },
      ];
    case 'dht22':
      return [
        { id: 'VCC', label: 'VCC', dx: -22, dy: 24, role: 'vcc5v', maxVoltage: 5.5 },
        { id: 'DATA', label: 'DATA', dx: 0, dy: 24, role: 'gpio', maxVoltage: 5.5 },
        { id: 'GND', label: 'GND', dx: 22, dy: 24, role: 'gnd', maxVoltage: 0 },
      ];
    case 'mpu6050':
      return [
        { id: 'VCC', label: 'VCC', dx: -30, dy: 24, role: 'vcc3v3', maxVoltage: 5.5 },
        { id: 'GND', label: 'GND', dx: -10, dy: 24, role: 'gnd', maxVoltage: 0 },
        { id: 'SCL', label: 'SCL', dx: 10, dy: 24, role: 'i2c_scl', maxVoltage: 5.5 },
        { id: 'SDA', label: 'SDA', dx: 30, dy: 24, role: 'i2c_sda', maxVoltage: 5.5 },
      ];
    case 'ws2812':
      return [
        { id: 'VCC', label: '5V', dx: -28, dy: 20, role: 'vcc5v', maxVoltage: 5.5 },
        { id: 'DIN', label: 'DIN', dx: 0, dy: 20, role: 'pwm', maxVoltage: 5.5 },
        { id: 'GND', label: 'GND', dx: 28, dy: 20, role: 'gnd', maxVoltage: 0 },
      ];
    case 'oled':
      return [
        { id: 'VCC', label: 'VCC', dx: -30, dy: 26, role: 'vcc5v', maxVoltage: 5.5 },
        { id: 'GND', label: 'GND', dx: -10, dy: 26, role: 'gnd', maxVoltage: 0 },
        { id: 'SCL', label: 'SCL', dx: 10, dy: 26, role: 'i2c_scl', maxVoltage: 5.5 },
        { id: 'SDA', label: 'SDA', dx: 30, dy: 26, role: 'i2c_sda', maxVoltage: 5.5 },
      ];
    case 'module': {
      const custom = Array.isArray(comp.customPins) && comp.customPins.length > 0
        ? comp.customPins.slice(0, 4)
        : ['VCC', 'SIG', 'GND'];
      const span = custom.length <= 1 ? 0 : (custom.length - 1) * 22;
      return custom.map((rawName, idx) => {
        const up = String(rawName || `P${idx + 1}`).trim().toUpperCase();
        const dx = custom.length <= 1 ? 0 : Math.round(-span / 2 + idx * 22);
        const role: PinRole = /^GND/.test(up)
          ? 'gnd'
          : /5V|VCC|VIN/.test(up)
            ? 'vcc5v'
            : /3V|3\.3/.test(up)
              ? 'vcc3v3'
              : /SCL/.test(up)
                ? 'i2c_scl'
                : /SDA/.test(up)
                  ? 'i2c_sda'
                  : 'signal';
        return {
          id: up,
          label: String(rawName).trim().slice(0, 6),
          dx,
          dy: 24,
          role,
          maxVoltage: 5.5,
        };
      });
    }
    case 'vcc_5v':
      return [{ id: 'OUT', label: '5V', dx: 0, dy: 16, role: 'vcc5v', maxVoltage: 5.5 }];
    case 'vcc_3v3':
      return [{ id: 'OUT', label: '3.3V', dx: 0, dy: 16, role: 'vcc3v3', maxVoltage: 3.6 }];
    case 'gnd_rail':
      return [{ id: 'GND', label: 'GND', dx: 0, dy: -16, role: 'gnd', maxVoltage: 0 }];
  }
}

export const CIRCUIT_COMPONENT_CATALOG: Array<{
  type: CircuitComponentType;
  label: string;
  heightMm: number;
}> = [
  { type: 'led', label: 'Đèn LED', heightMm: 8 },
  { type: 'ws2812', label: 'Dải LED WS2812B', heightMm: 5 },
  { type: 'oled', label: 'Màn hình OLED I2C', heightMm: 10 },
  { type: 'module', label: 'Module / Cảm biến', heightMm: 14 },
  { type: 'resistor', label: 'Điện trở (220Ω)', heightMm: 4 },
  { type: 'capacitor', label: 'Tụ điện (100µF)', heightMm: 11 },
  { type: 'button', label: 'Nút nhấn', heightMm: 7 },
  { type: 'potentiometer', label: 'Chiết áp', heightMm: 16 },
  { type: 'buzzer', label: 'Còi Buzzer', heightMm: 12 },
  { type: 'servo', label: 'Động cơ Servo', heightMm: 28 },
  { type: 'ultrasonic', label: 'Siêu âm HC-SR04', heightMm: 18 },
  { type: 'dht22', label: 'Cảm biến DHT22', heightMm: 15 },
  { type: 'mpu6050', label: 'Gia tốc MPU6050', heightMm: 6 },
];

export const MCU_CENTER_X = 190;
export const MCU_CENTER_Y = 200;

export function getPinAbsolutePos(
  compId: string,
  pinId: string,
  board: McuBoardType,
  components: CircuitComponent[]
): { x: number; y: number; pin?: PinDef } | null {
  if (compId === 'mcu') {
    const spec = MCU_BOARD_SPECS[board];
    const p = resolveBoardPin(board, pinId);
    if (!p) return null;
    return { x: MCU_CENTER_X + p.dx, y: MCU_CENTER_Y + p.dy, pin: p };
  }
  const comp = components.find((c) => c.id === compId);
  if (!comp) return null;
  const pins = getComponentPins(comp);
  const p = resolveCompPin(comp, pinId, pins);
  if (!p) return null;
  return { x: comp.x + p.dx, y: comp.y + p.dy, pin: p };
}

function resolveBoardPin(board: McuBoardType, rawPinId: string): PinDef | undefined {
  const spec = MCU_BOARD_SPECS[board];
  const norm = String(rawPinId || '').trim().toUpperCase();
  const exact = spec.pins.find((p) => p.id.toUpperCase() === norm || p.label.toUpperCase() === norm);
  if (exact) return exact;
  const gpioMatch = norm.match(/(?:GPIO|PIN|D|PA|PB|PC)?\s*(\d+)/);
  if (gpioMatch) {
    const num = Number(gpioMatch[1]);
    const byGpio = spec.pins.find((p) => p.gpioNum === num);
    if (byGpio) return byGpio;
  }
  if (/^GND/.test(norm)) return spec.pins.find((p) => p.role === 'gnd');
  if (/3\.?3|3V3|VCC/.test(norm)) return spec.pins.find((p) => p.role === 'vcc3v3') || spec.pins[0];
  if (/5V|VIN/.test(norm)) return spec.pins.find((p) => p.role === 'vcc5v') || spec.pins[0];
  if (/SDA/.test(norm)) return spec.pins.find((p) => p.role === 'i2c_sda');
  if (/SCL/.test(norm)) return spec.pins.find((p) => p.role === 'i2c_scl');
  return undefined;
}

function resolveCompPin(comp: CircuitComponent, rawPinId: string, pins: PinDef[]): PinDef | undefined {
  const norm = String(rawPinId || '').trim().toUpperCase();
  const exact = pins.find((p) => p.id.toUpperCase() === norm || p.label.toUpperCase() === norm);
  if (exact) return exact;
  if (comp.type === 'led') {
    if (norm === '+' || norm === 'ANODE' || norm === 'POS' || norm === 'IN' || norm === '1') return pins[0];
    if (norm === '-' || norm === 'CATHODE' || norm === 'NEG' || norm === 'GND' || norm === '2') return pins[1];
  }
  if (comp.type === 'resistor' || comp.type === 'button') {
    if (norm === 'A' || norm === 'LEFT' || norm === 'IN' || norm === 'P1') return pins[0];
    if (norm === 'B' || norm === 'RIGHT' || norm === 'OUT' || norm === 'P2') return pins[1];
  }
  if (comp.type === 'ws2812') {
    if (norm === '5V' || norm === 'VCC' || norm === '+') return pins[0];
    if (norm === 'DIN' || norm === 'DI' || norm === 'DATA' || norm === 'SIG' || norm === 'PWM' || norm === 'IN') return pins[1];
    if (norm === 'GND' || norm === '-') return pins[2];
  }
  if (comp.type === 'oled') {
    if (norm === 'VCC' || norm === '5V' || norm === '3V3') return pins[0];
    if (norm === 'GND' || norm === '-') return pins[1];
    if (norm === 'SCL' || norm === 'SCK' || norm === 'CLK') return pins[2];
    if (norm === 'SDA' || norm === 'DATA' || norm === 'DI') return pins[3];
  }
  if (norm === 'VCC' || norm === '5V' || norm === '3V3' || norm === '+') {
    return pins.find((p) => p.role === 'vcc5v' || p.role === 'vcc3v3' || p.id === 'POS');
  }
  if (norm === 'GND' || norm === '-') return pins.find((p) => p.role === 'gnd' || p.id === 'NEG');
  if (comp.type === 'module') {
    return pins.find((p) => p.role === 'signal' || p.role === 'gpio' || p.id === 'SIG' || p.id === 'OUT') || pins[1] || pins[0];
  }
  return pins[0];
}

// ============================================================================
// Presets (ESP32, Arduino Uno, STM32, Fault Demo)
// ============================================================================

export type CircuitPresetId =
  | 'esp32_ultrasonic'
  | 'arduino_pwm_led'
  | 'arduino_oled_ws2812'
  | 'stm32_dht_servo'
  | 'fault_demo';

export const CIRCUIT_PRESET_LIST: Array<{ id: CircuitPresetId; label: string }> = [
  { id: 'esp32_ultrasonic', label: 'ESP32 + Siêu âm + LED' },
  { id: 'arduino_pwm_led', label: 'Arduino + Chiết áp PWM' },
  { id: 'arduino_oled_ws2812', label: 'Arduino + OLED + LED WS2812B' },
  { id: 'stm32_dht_servo', label: 'STM32 + DHT22 + Servo' },
  { id: 'fault_demo', label: 'Test Lỗi Đấu Ngắn Mạch' },
];

export function createCircuitPreset(preset: CircuitPresetId): CircuitEdaConfig {
  if (preset === 'arduino_oled_ws2812') {
    return {
      title: 'Arduino Uno — OLED I2C + Dải LED WS2812B + PWM D5',
      board: 'arduino_uno',
      components: [
        { id: 'oled1', type: 'oled', label: 'OLED SSD1306', x: 435, y: 105 },
        { id: 'ws1', type: 'ws2812', label: 'Dải LED WS2812B', x: 545, y: 215, ledCount: 6 },
        { id: 'us1', type: 'ultrasonic', label: 'Cảm biến HC-SR04', x: 425, y: 315, distanceCm: 18 },
        { id: 'mod1', type: 'module', label: 'Cuộn từ PWM D5', x: 560, y: 315, customPins: ['5V', 'PWM', 'GND'] },
      ],
      wires: [
        { id: 'w1', fromCompId: 'mcu', fromPinId: '5V', toCompId: 'oled1', toPinId: 'VCC', color: '#ef4444', protocolHint: 'power' },
        { id: 'w2', fromCompId: 'mcu', fromPinId: 'GND1', toCompId: 'oled1', toPinId: 'GND', color: '#64748b', protocolHint: 'gnd' },
        { id: 'w3', fromCompId: 'mcu', fromPinId: 'A5', toCompId: 'oled1', toPinId: 'SCL', color: '#a855f7', protocolHint: 'i2c' },
        { id: 'w4', fromCompId: 'mcu', fromPinId: 'A4', toCompId: 'oled1', toPinId: 'SDA', color: '#38bdf8', protocolHint: 'i2c' },
        { id: 'w5', fromCompId: 'mcu', fromPinId: '5V', toCompId: 'ws1', toPinId: '5V', color: '#ef4444', protocolHint: 'power' },
        { id: 'w6', fromCompId: 'mcu', fromPinId: 'D6', toCompId: 'ws1', toPinId: 'DIN', color: '#8b5cf6', protocolHint: 'pwm' },
        { id: 'w7', fromCompId: 'mcu', fromPinId: 'GND2', toCompId: 'ws1', toPinId: 'GND', color: '#64748b', protocolHint: 'gnd' },
        { id: 'w8', fromCompId: 'mcu', fromPinId: '5V', toCompId: 'us1', toPinId: 'VCC', color: '#ef4444', protocolHint: 'power' },
        { id: 'w9', fromCompId: 'mcu', fromPinId: 'D9', toCompId: 'us1', toPinId: 'TRIG', color: '#22c55e', protocolHint: 'gpio' },
        { id: 'w10', fromCompId: 'mcu', fromPinId: 'D10', toCompId: 'us1', toPinId: 'ECHO', color: '#eab308', protocolHint: 'gpio' },
        { id: 'w11', fromCompId: 'mcu', fromPinId: 'GND2', toCompId: 'us1', toPinId: 'GND', color: '#64748b', protocolHint: 'gnd' },
        { id: 'w12', fromCompId: 'mcu', fromPinId: 'D5', toCompId: 'mod1', toPinId: 'PWM', color: '#38bdf8', protocolHint: 'pwm' },
        { id: 'w13', fromCompId: 'mcu', fromPinId: 'GND2', toCompId: 'mod1', toPinId: 'GND', color: '#64748b', protocolHint: 'gnd' },
      ],
      code: `#include <Wire.h>
#include <Adafruit_SSD1306.h>
#include <Adafruit_NeoPixel.h>

const int PWM_COIL_PIN = 5;  // Chân D5 PWM
const int WS2812_PIN = 6;    // Chân D6 NeoPixel
const int TRIG_PIN = 9;
const int ECHO_PIN = 10;

void setup() {
  pinMode(PWM_COIL_PIN, OUTPUT);
  pinMode(WS2812_PIN, OUTPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  Wire.begin();
  Serial.begin(115200);
}

void loop() {
  int dist = pulseIn(ECHO_PIN, HIGH);
  if (dist < 25) {
    analogWrite(PWM_COIL_PIN, 230);
    analogWrite(WS2812_PIN, 220);
    Serial.println("Zeno Lock: PWM High");
  } else {
    analogWrite(PWM_COIL_PIN, 90);
    analogWrite(WS2812_PIN, 110);
    Serial.println("Idle Field: Blue-Violet");
  }
  delay(250);
}`,
    };
  }
  if (preset === 'arduino_pwm_led') {
    return {
      title: 'Arduino Uno — Điều chỉnh độ sáng LED PWM bằng Chiết áp',
      board: 'arduino_uno',
      components: [
        { id: 'pot1', type: 'potentiometer', label: 'Chiết áp A0', x: 430, y: 120, value01: 0.65 },
        { id: 'r1', type: 'resistor', label: 'R1 220Ω', x: 430, y: 225, ohms: 220 },
        { id: 'led1', type: 'led', label: 'LED D9', x: 540, y: 225, color: '#22c55e' },
      ],
      wires: [
        { id: 'w1', fromCompId: 'mcu', fromPinId: '5V', toCompId: 'pot1', toPinId: 'VCC', color: '#ef4444', protocolHint: 'power' },
        { id: 'w2', fromCompId: 'mcu', fromPinId: 'A0', toCompId: 'pot1', toPinId: 'SIG', color: '#f59e0b', protocolHint: 'gpio' },
        { id: 'w3', fromCompId: 'mcu', fromPinId: 'GND1', toCompId: 'pot1', toPinId: 'GND', color: '#64748b', protocolHint: 'gnd' },
        { id: 'w4', fromCompId: 'mcu', fromPinId: 'D9', toCompId: 'r1', toPinId: '1', color: '#38bdf8', protocolHint: 'pwm' },
        { id: 'w5', fromCompId: 'r1', fromPinId: '2', toCompId: 'led1', toPinId: 'A', color: '#38bdf8', protocolHint: 'pwm' },
        { id: 'w6', fromCompId: 'led1', fromPinId: 'K', toCompId: 'mcu', toPinId: 'GND2', color: '#64748b', protocolHint: 'gnd' },
      ],
      code: `const int POT_PIN = 14; // A0
const int LED_PIN = 9;  // PWM D9

void setup() {
  pinMode(LED_PIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  int val = analogRead(POT_PIN);
  int pwm = val / 4;
  analogWrite(LED_PIN, pwm);
  Serial.println("PWM duty updated");
  delay(200);
}`,
    };
  }

  if (preset === 'stm32_dht_servo') {
    return {
      title: 'STM32 BluePill — DHT22 & Điều khiển Servo',
      board: 'stm32',
      components: [
        { id: 'dht1', type: 'dht22', label: 'DHT22', x: 430, y: 115, tempC: 29, humidityPct: 68 },
        { id: 'srv1', type: 'servo', label: 'Servo PA8', x: 450, y: 265, servoAngleDeg: 45 },
        { id: 'r1', type: 'resistor', label: 'R 4.7kΩ', x: 350, y: 155, ohms: 4700 },
      ],
      wires: [
        { id: 'w1', fromCompId: 'mcu', fromPinId: '3V3', toCompId: 'dht1', toPinId: 'VCC', color: '#ef4444', protocolHint: 'power' },
        { id: 'w2', fromCompId: 'mcu', fromPinId: 'PB0', toCompId: 'dht1', toPinId: 'DATA', color: '#34d399', protocolHint: 'gpio' },
        { id: 'w3', fromCompId: 'mcu', fromPinId: 'GND2', toCompId: 'dht1', toPinId: 'GND', color: '#64748b', protocolHint: 'gnd' },
        { id: 'w4', fromCompId: 'mcu', fromPinId: 'PA8', toCompId: 'srv1', toPinId: 'SIG', color: '#38bdf8', protocolHint: 'pwm' },
        { id: 'w5', fromCompId: 'mcu', fromPinId: '5V', toCompId: 'srv1', toPinId: 'VCC', color: '#ef4444', protocolHint: 'power' },
        { id: 'w6', fromCompId: 'mcu', fromPinId: 'GND1', toCompId: 'srv1', toPinId: 'GND', color: '#64748b', protocolHint: 'gnd' },
      ],
      code: `#include <Servo.h>
Servo gateServo;
const int DHT_PIN = 16; // PB0

void setup() {
  gateServo.attach(8);
  Serial.begin(115200);
}

void loop() {
  float t = dht.readTemperature();
  if (t > 28) {
    gateServo.write(120);
    Serial.println("High temp -> Open vent 120 deg");
  } else {
    gateServo.write(30);
    Serial.println("Normal temp -> 30 deg");
  }
  delay(350);
}`,
    };
  }

  if (preset === 'fault_demo') {
    return {
      title: 'Kiểm tra Lỗi Đấu Dây & Quá Nhiệt SPICE',
      board: 'esp32',
      components: [
        { id: 'led1', type: 'led', label: 'LED (Thiếu R)', x: 420, y: 145, color: '#ef4444' },
        { id: 'srv1', type: 'servo', label: 'Servo 5V', x: 460, y: 265, servoAngleDeg: 0 },
      ],
      wires: [
        // Fault 1: D4 tied straight to GND!
        { id: 'w1', fromCompId: 'mcu', fromPinId: 'D4', toCompId: 'mcu', toPinId: 'GND1', color: '#ef4444', protocolHint: 'gnd' },
        // Fault 2: LED directly across D2 & GND with no resistor!
        { id: 'w2', fromCompId: 'mcu', fromPinId: 'D2', toCompId: 'led1', toPinId: 'A', color: '#f97316', protocolHint: 'gpio' },
        { id: 'w3', fromCompId: 'led1', fromPinId: 'K', toCompId: 'mcu', toPinId: 'GND2', color: '#64748b', protocolHint: 'gnd' },
        // Fault 3: 5V tied straight to 3.3V GPIO D13!
        { id: 'w4', fromCompId: 'mcu', fromPinId: 'VIN', toCompId: 'mcu', toPinId: 'D13', color: '#eab308', protocolHint: 'power' },
      ],
      code: `void setup() {
  pinMode(2, OUTPUT);
  pinMode(4, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  digitalWrite(2, HIGH);
  digitalWrite(4, HIGH);
  Serial.println("Testing fault detection");
  delay(300);
}`,
    };
  }

  // Default: esp32_ultrasonic
  return {
    title: 'ESP32 Digital Twin — Cảm biến Siêu âm HC-SR04 & LED cảnh báo',
    board: 'esp32',
    components: [
      { id: 'us1', type: 'ultrasonic', label: 'HC-SR04', x: 445, y: 120, distanceCm: 42 },
      { id: 'r1', type: 'resistor', label: 'R 220Ω', x: 405, y: 245, ohms: 220 },
      { id: 'led1', type: 'led', label: 'LED GPIO2', x: 525, y: 245, color: '#38bdf8' },
      { id: 'buz1', type: 'buzzer', label: 'Buzzer', x: 450, y: 335, freqHz: 0 },
    ],
    wires: [
      { id: 'w1', fromCompId: 'mcu', fromPinId: 'VIN', toCompId: 'us1', toPinId: 'VCC', color: '#ef4444', protocolHint: 'power' },
      { id: 'w2', fromCompId: 'mcu', fromPinId: 'D5', toCompId: 'us1', toPinId: 'TRIG', color: '#38bdf8', protocolHint: 'gpio' },
      { id: 'w3', fromCompId: 'mcu', fromPinId: 'D14', toCompId: 'us1', toPinId: 'ECHO', color: '#a855f7', protocolHint: 'gpio' },
      { id: 'w4', fromCompId: 'mcu', fromPinId: 'GND2', toCompId: 'us1', toPinId: 'GND', color: '#64748b', protocolHint: 'gnd' },
      { id: 'w5', fromCompId: 'mcu', fromPinId: 'D2', toCompId: 'r1', toPinId: '1', color: '#22c55e', protocolHint: 'pwm' },
      { id: 'w6', fromCompId: 'r1', fromPinId: '2', toCompId: 'led1', toPinId: 'A', color: '#22c55e', protocolHint: 'pwm' },
      { id: 'w7', fromCompId: 'led1', fromPinId: 'K', toCompId: 'mcu', toPinId: 'GND1', color: '#64748b', protocolHint: 'gnd' },
      { id: 'w8', fromCompId: 'mcu', fromPinId: 'D13', toCompId: 'buz1', toPinId: 'POS', color: '#f59e0b', protocolHint: 'pwm' },
      { id: 'w9', fromCompId: 'buz1', fromPinId: 'NEG', toCompId: 'mcu', toPinId: 'GND2', color: '#64748b', protocolHint: 'gnd' },
    ],
    code: `const int LED_PIN = 2;
const int TRIG_PIN = 5;
const int ECHO_PIN = 14;
const int BUZ_PIN = 13;

void setup() {
  pinMode(LED_PIN, OUTPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);
  pinMode(BUZ_PIN, OUTPUT);
  Serial.begin(115200);
}

void loop() {
  int dist = pulseIn(ECHO_PIN, HIGH);
  if (dist < 30) {
    digitalWrite(LED_PIN, HIGH);
    tone(BUZ_PIN, 1200);
    Serial.println("ALERT: Object < 30cm!");
  } else {
    digitalWrite(LED_PIN, LOW);
    noTone(BUZ_PIN);
    Serial.println("Clear distance");
  }
  delay(250);
}`,
  };
}

// ============================================================================
// AI JSON Config Parser (Resilient to AI Variations & Reference Images)
// ============================================================================

const COMP_TYPE_ALIASES: Record<string, CircuitComponentType> = {
  led: 'led',
  diode_led: 'led',
  ws2812: 'ws2812',
  ws2812b: 'ws2812',
  neopixel: 'ws2812',
  led_strip: 'ws2812',
  rgb_strip: 'ws2812',
  rgb_led: 'ws2812',
  led_rgb: 'ws2812',
  oled: 'oled',
  ssd1306: 'oled',
  oled_i2c: 'oled',
  display: 'oled',
  screen: 'oled',
  lcd: 'oled',
  lcd1602: 'oled',
  module: 'module',
  sensor: 'module',
  hall: 'module',
  hall_sensor: 'module',
  magnetic: 'module',
  ir: 'module',
  ir_sensor: 'module',
  ldr: 'module',
  relay: 'module',
  motor: 'module',
  dc_motor: 'module',
  coil: 'module',
  magnet: 'module',
  driver: 'module',
  l298n: 'module',
  resistor: 'resistor',
  res: 'resistor',
  r: 'resistor',
  capacitor: 'capacitor',
  cap: 'capacitor',
  button: 'button',
  pushbutton: 'button',
  switch: 'button',
  potentiometer: 'potentiometer',
  pot: 'potentiometer',
  buzzer: 'buzzer',
  piezo: 'buzzer',
  servo: 'servo',
  sg90: 'servo',
  ultrasonic: 'ultrasonic',
  hcsr04: 'ultrasonic',
  hc_sr04: 'ultrasonic',
  'hc-sr04': 'ultrasonic',
  dht22: 'dht22',
  dht11: 'dht22',
  dht: 'dht22',
  mpu6050: 'mpu6050',
  imu: 'mpu6050',
  vcc_5v: 'vcc_5v',
  '5v': 'vcc_5v',
  vcc_3v3: 'vcc_3v3',
  '3v3': 'vcc_3v3',
  gnd_rail: 'gnd_rail',
  gnd: 'gnd_rail',
};

export function parseCircuitEdaConfig(rawInput: string | Record<string, any>): CircuitEdaConfig {
  let obj: any = null;
  if (typeof rawInput === 'string') {
    const s = rawInput.trim();
    try {
      obj = JSON.parse(s);
    } catch {
      const a = s.indexOf('{');
      const b = s.lastIndexOf('}');
      if (a !== -1 && b > a) {
        try {
          obj = JSON.parse(s.slice(a, b + 1));
        } catch {}
      }
    }
  } else if (rawInput && typeof rawInput === 'object') {
    obj = rawInput;
  }

  if (!obj || (!Array.isArray(obj.components) && !obj.board && !obj.code)) {
    return createCircuitPreset('esp32_ultrasonic');
  }

  const rawBoard = String(obj.board || obj.mcu || 'esp32').toLowerCase();
  const board: McuBoardType = rawBoard.includes('arduino') || rawBoard.includes('uno')
    ? 'arduino_uno'
    : rawBoard.includes('stm32') || rawBoard.includes('bluepill')
      ? 'stm32'
      : 'esp32';

  const rawComps: any[] = Array.isArray(obj.components) ? obj.components : [];
  const components: CircuitComponent[] = [];
  rawComps.forEach((rc, idx) => {
    const rawType = String(rc?.type || 'led').trim();
    const rawLower = rawType.toLowerCase();
    const key = rawLower.replace(/[\s-]+/g, '_');
    const cType = COMP_TYPE_ALIASES[rawLower] || COMP_TYPE_ALIASES[key] || (key ? 'module' : 'led');
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const defaultX = 390 + col * 145;
    const defaultY = 95 + row * 95;
    components.push({
      id: String(rc?.id || `c${idx + 1}`),
      type: cType,
      label: String(rc?.label || `${rawType.toUpperCase()} ${idx + 1}`),
      x: typeof rc?.x === 'number' && Number.isFinite(rc.x) ? Math.max(40, Math.min(620, rc.x)) : defaultX,
      y: typeof rc?.y === 'number' && Number.isFinite(rc.y) ? Math.max(40, Math.min(365, rc.y)) : defaultY,
      color: typeof rc?.color === 'string' ? rc.color : undefined,
      ohms: typeof rc?.ohms === 'number' ? rc.ohms : cType === 'resistor' ? 220 : undefined,
      uf: typeof rc?.uf === 'number' ? rc.uf : cType === 'capacitor' ? 100 : undefined,
      pressed: Boolean(rc?.pressed),
      value01: typeof rc?.value01 === 'number' ? rc.value01 : cType === 'potentiometer' ? 0.5 : undefined,
      distanceCm: typeof rc?.distanceCm === 'number' ? rc.distanceCm : cType === 'ultrasonic' ? 40 : undefined,
      tempC: typeof rc?.tempC === 'number' ? rc.tempC : cType === 'dht22' ? 27 : undefined,
      humidityPct: typeof rc?.humidityPct === 'number' ? rc.humidityPct : cType === 'dht22' ? 62 : undefined,
      tiltDeg: typeof rc?.tiltDeg === 'number' ? rc.tiltDeg : cType === 'mpu6050' ? 0 : undefined,
      servoAngleDeg: typeof rc?.servoAngleDeg === 'number' ? rc.servoAngleDeg : cType === 'servo' ? 45 : undefined,
      ledCount: typeof rc?.ledCount === 'number' ? rc.ledCount : cType === 'ws2812' ? 6 : undefined,
      customPins: Array.isArray(rc?.pins)
        ? rc.pins.map((p: any) => String(p))
        : Array.isArray(rc?.customPins)
          ? rc.customPins.map((p: any) => String(p))
          : undefined,
    });
  });

  const rawWires: any[] = Array.isArray(obj.wires) ? obj.wires : [];
  const wires: CircuitWire[] = [];
  rawWires.forEach((rw, idx) => {
    const fc = String(rw?.fromCompId ?? rw?.from?.compId ?? rw?.fromComp ?? 'mcu');
    const fp = String(rw?.fromPinId ?? rw?.from?.pinId ?? rw?.fromPin ?? '');
    const tc = String(rw?.toCompId ?? rw?.to?.compId ?? rw?.toComp ?? 'mcu');
    const tp = String(rw?.toPinId ?? rw?.to?.pinId ?? rw?.toPin ?? '');
    if (!fp || !tp) return;
    wires.push({
      id: String(rw?.id || `w${idx + 1}`),
      fromCompId: fc,
      fromPinId: fp,
      toCompId: tc,
      toPinId: tp,
      color: typeof rw?.color === 'string' ? rw.color : '#38bdf8',
      protocolHint: rw?.protocolHint,
    });
  });

  const fallbackPreset =
    board === 'arduino_uno'
      ? createCircuitPreset('arduino_pwm_led')
      : board === 'stm32'
        ? createCircuitPreset('stm32_dht_servo')
        : createCircuitPreset('esp32_ultrasonic');

  return {
    title: typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : `Mạch ${MCU_BOARD_SPECS[board].shortName}`,
    board,
    viewMode:
      obj.viewMode === 'thermal' || obj.viewMode === 'pcb_xray' || obj.viewMode === 'enclosure'
        ? obj.viewMode
        : 'schematic',
    components,
    wires,
    code: typeof obj.code === 'string' && obj.code.trim() ? obj.code : fallbackPreset.code,
    sourceImage: typeof obj.sourceImage === 'string' ? obj.sourceImage : undefined,
  };
}

/**
 * Automatically synthesizes a visual MCU + hardware CircuitEdaConfig when the AI outputs
 * Arduino/ESP32/STM32 `.ino` / firmware code without an explicit ```circuit JSON block.
 */
export function synthesizeCircuitConfigFromFirmware(
  code: string,
  titleHint?: string
): CircuitEdaConfig | null {
  const src = String(code || '').trim();
  if (!src || src.length < 24) return null;

  const looksLikeMcuFirmware =
    /\bvoid\s+setup\s*\(|\bvoid\s+loop\s*\(/i.test(src) ||
    /#include\s*<(?:Arduino|Wire|Servo|Adafruit_SSD1306|Adafruit_NeoPixel|FastLED|DHT|MPU6050|LiquidCrystal)/i.test(src) ||
    /\b(?:pinMode|digitalWrite|analogWrite|analogRead)\s*\(/i.test(src);
  if (!looksLikeMcuFirmware) return null;

  const combined = `${titleHint || ''}\n${src}`;
  const board: McuBoardType =
    /\bSTM32|BluePill|PA0|PB0|PC13\b/i.test(combined)
      ? 'stm32'
      : /\bESP32|WiFi\.h|D21|D22|D34\b/i.test(combined) && !/\bArduino|Uno\b/i.test(combined)
        ? 'esp32'
        : 'arduino_uno';

  const spec = MCU_BOARD_SPECS[board];
  const powerPin = spec.pins.find((p) => p.role === 'vcc5v')?.id || spec.pins[0].id;
  const gndPin1 = spec.pins.find((p) => p.id === 'GND1')?.id || 'GND1';
  const gndPin2 = spec.pins.find((p) => p.id === 'GND2')?.id || gndPin1;
  const sdaPin = spec.pins.find((p) => p.role === 'i2c_sda')?.id || 'A4';
  const sclPin = spec.pins.find((p) => p.role === 'i2c_scl')?.id || 'A5';

  // Extract `#define NAME <pin>` or `const int NAME = <pin>`
  const pinMatches: Array<{ name: string; pinNum: number }> = [];
  const defRegex = /#define\s+([A-Za-z_]\w*)\s+(?:D)?(\d+)\b/g;
  let m: RegExpExecArray | null;
  while ((m = defRegex.exec(src)) !== null) {
    pinMatches.push({ name: m[1].toUpperCase(), pinNum: Number(m[2]) });
  }
  const constRegex = /(?:const\s+)?(?:int|uint8_t|byte)\s+([A-Za-z_]\w*)\s*=\s*(?:D)?(\d+)\b/g;
  while ((m = constRegex.exec(src)) !== null) {
    pinMatches.push({ name: m[1].toUpperCase(), pinNum: Number(m[2]) });
  }
  const findPinByHint = (regex: RegExp, fallbackPinId: string): string => {
    const found = pinMatches.find((p) => regex.test(p.name));
    if (found) {
      const matched = spec.pins.find((sp) => sp.gpioNum === found.pinNum || sp.id === `D${found.pinNum}`);
      if (matched) return matched.id;
    }
    return fallbackPinId;
  };

  const components: CircuitComponent[] = [];
  const wires: CircuitWire[] = [];
  let wireSeq = 1;
  const addWire = (fromCompId: string, fromPinId: string, toCompId: string, toPinId: string, color: string, protocolHint?: CircuitWire['protocolHint']) => {
    wires.push({ id: `sw_${wireSeq++}`, fromCompId, fromPinId, toCompId, toPinId, color, protocolHint });
  };
  const slotPos = (idx: number) => ({
    x: 420 + (idx % 2) * 145,
    y: 95 + Math.floor(idx / 2) * 105,
  });

  if (/SSD1306|OLED|U8g2|Wire\.begin|LiquidCrystal/i.test(combined)) {
    const pos = slotPos(components.length);
    components.push({ id: 'oled_auto', type: 'oled', label: /LiquidCrystal/i.test(combined) ? 'LCD I2C' : 'OLED I2C', x: pos.x, y: pos.y });
    addWire('mcu', powerPin, 'oled_auto', 'VCC', '#ef4444', 'power');
    addWire('mcu', gndPin1, 'oled_auto', 'GND', '#64748b', 'gnd');
    addWire('mcu', sclPin, 'oled_auto', 'SCL', '#a855f7', 'i2c');
    addWire('mcu', sdaPin, 'oled_auto', 'SDA', '#38bdf8', 'i2c');
  }

  if (/WS2812|NeoPixel|FastLED|LED_STRIP|RGB/i.test(combined)) {
    const pos = slotPos(components.length);
    const dataPin = findPinByHint(/LED|NEO|PIXEL|STRIP|WS2812/i, board === 'arduino_uno' ? 'D6' : 'D4');
    components.push({ id: 'ws_auto', type: 'ws2812', label: 'Dải LED WS2812B', x: pos.x, y: pos.y, ledCount: 6 });
    addWire('mcu', powerPin, 'ws_auto', '5V', '#ef4444', 'power');
    addWire('mcu', dataPin, 'ws_auto', 'DIN', '#8b5cf6', 'pwm');
    addWire('mcu', gndPin2, 'ws_auto', 'GND', '#64748b', 'gnd');
  }

  if (/HC-?SR04|TRIG|ECHO|pulseIn|ultrasonic|siêu âm/i.test(combined)) {
    const pos = slotPos(components.length);
    const trigPin = findPinByHint(/TRIG/i, board === 'arduino_uno' ? 'D9' : 'D5');
    const echoPin = findPinByHint(/ECHO/i, board === 'arduino_uno' ? 'D10' : 'D14');
    components.push({ id: 'us_auto', type: 'ultrasonic', label: 'Cảm biến HC-SR04', x: pos.x, y: pos.y, distanceCm: 28 });
    addWire('mcu', powerPin, 'us_auto', 'VCC', '#ef4444', 'power');
    addWire('mcu', trigPin, 'us_auto', 'TRIG', '#22c55e', 'gpio');
    addWire('mcu', echoPin, 'us_auto', 'ECHO', '#eab308', 'gpio');
    addWire('mcu', gndPin2, 'us_auto', 'GND', '#64748b', 'gnd');
  }

  if (/DHT|readTemperature|readHumidity/i.test(combined)) {
    const pos = slotPos(components.length);
    const dhtPin = findPinByHint(/DHT/i, board === 'stm32' ? 'PB0' : 'D4');
    components.push({ id: 'dht_auto', type: 'dht22', label: 'Cảm biến DHT22', x: pos.x, y: pos.y, tempC: 27, humidityPct: 62 });
    addWire('mcu', powerPin, 'dht_auto', 'VCC', '#ef4444', 'power');
    addWire('mcu', dhtPin, 'dht_auto', 'DATA', '#34d399', 'gpio');
    addWire('mcu', gndPin2, 'dht_auto', 'GND', '#64748b', 'gnd');
  }

  if (/MPU6050/i.test(combined)) {
    const pos = slotPos(components.length);
    components.push({ id: 'mpu_auto', type: 'mpu6050', label: 'IMU MPU6050', x: pos.x, y: pos.y, tiltDeg: 0 });
    addWire('mcu', powerPin, 'mpu_auto', 'VCC', '#ef4444', 'power');
    addWire('mcu', gndPin1, 'mpu_auto', 'GND', '#64748b', 'gnd');
    addWire('mcu', sclPin, 'mpu_auto', 'SCL', '#a855f7', 'i2c');
    addWire('mcu', sdaPin, 'mpu_auto', 'SDA', '#38bdf8', 'i2c');
  }

  if (/Servo\b|\.attach\(/i.test(combined)) {
    const pos = slotPos(components.length);
    const srvPin = findPinByHint(/SERVO|GATE|MOTOR/i, board === 'stm32' ? 'PA8' : 'D9');
    components.push({ id: 'srv_auto', type: 'servo', label: 'Servo SG90', x: pos.x, y: pos.y, servoAngleDeg: 45 });
    addWire('mcu', srvPin, 'srv_auto', 'SIG', '#38bdf8', 'pwm');
    addWire('mcu', powerPin, 'srv_auto', 'VCC', '#ef4444', 'power');
    addWire('mcu', gndPin2, 'srv_auto', 'GND', '#64748b', 'gnd');
  }

  if (/\btone\(|BUZZER/i.test(combined)) {
    const pos = slotPos(components.length);
    const buzPin = findPinByHint(/BUZ|SPK|PIEZO/i, board === 'arduino_uno' ? 'D3' : 'D13');
    components.push({ id: 'buz_auto', type: 'buzzer', label: 'Còi Buzzer', x: pos.x, y: pos.y, freqHz: 0 });
    addWire('mcu', buzPin, 'buz_auto', 'POS', '#f59e0b', 'pwm');
    addWire('mcu', gndPin2, 'buz_auto', 'GND', '#64748b', 'gnd');
  }

  // Dedicated PWM coil / driver / analogWrite channel (like pin D5 PWM in user screenshot)
  const analogWriteMatch = src.match(/analogWrite\s*\(\s*([^,]+),/);
  const explicitPwmD5 = /\bPWM_?\w*|COIL|MAGNET|CHÂN\s*D5|\bD5\b/i.test(combined);
  if (analogWriteMatch || explicitPwmD5) {
    const pos = slotPos(components.length);
    const pwmPin = analogWriteMatch
      ? findPinByHint(new RegExp(analogWriteMatch[1].trim().replace(/[^A-Za-z0-9_]/g, ''), 'i'), board === 'arduino_uno' ? 'D5' : 'D5')
      : findPinByHint(/PWM|COIL|MAG/i, board === 'arduino_uno' ? 'D5' : 'D5');
    components.push({
      id: 'pwm_mod_auto',
      type: 'module',
      label: /COIL|TỪ|MAG/i.test(combined) ? `Cuộn từ PWM (${pwmPin})` : `Tải PWM (${pwmPin})`,
      x: pos.x,
      y: pos.y,
      customPins: ['5V', 'PWM', 'GND'],
    });
    addWire('mcu', powerPin, 'pwm_mod_auto', '5V', '#ef4444', 'power');
    addWire('mcu', pwmPin, 'pwm_mod_auto', 'PWM', '#38bdf8', 'pwm');
    addWire('mcu', gndPin2, 'pwm_mod_auto', 'GND', '#64748b', 'gnd');
  }

  if (components.length === 0) {
    // Generic LED + 220Ω resistor hardware preview so every Arduino sketch still displays the chip + wiring
    const ledPin = findPinByHint(/LED/i, board === 'arduino_uno' ? 'D13' : 'D2');
    components.push({ id: 'r_auto', type: 'resistor', label: 'R1 220Ω', x: 400, y: 175, ohms: 220 });
    components.push({ id: 'led_auto', type: 'led', label: `LED ${ledPin}`, x: 525, y: 175, color: '#22c55e' });
    addWire('mcu', ledPin, 'r_auto', '1', '#22c55e', 'gpio');
    addWire('r_auto', '2', 'led_auto', 'A', '#22c55e', 'gpio');
    addWire('led_auto', 'K', 'mcu', gndPin1, '#64748b', 'gnd');
  }

  return {
    title: titleHint ? `Phần cứng ${titleHint} (${spec.shortName})` : `Mô phỏng Phần cứng ${spec.shortName}`,
    board,
    viewMode: 'schematic',
    components,
    wires,
    code: src,
  };
}

// ============================================================================
// Firmware Compiler & Behavioral MCU Emulator (C++ / Arduino & MicroPython)
// ============================================================================

export function compileFirmwareSketch(code: string): CompiledFirmware {
  const raw = String(code || '');
  const isPython = /\bdef\s+\w+|from\s+machine\s+import|import\s+machine|time\.sleep\(|Pin\(/i.test(raw) && !/\bvoid\s+loop\s*\(/i.test(raw);
  const errors: string[] = [];
  const warnings: string[] = [];
  const constants: Record<string, number> = {
    HIGH: 1,
    LOW: 0,
    LED_BUILTIN: 2,
    A0: 14,
    A1: 15,
    A4: 18,
    A5: 19,
    PB0: 16,
    PA0: 0,
    PA8: 8,
    D2: 2,
    D3: 3,
    D4: 4,
    D5: 5,
    D9: 9,
    D13: 13,
    D14: 14,
    D15: 15,
    D21: 21,
    D22: 22,
  };

  // Bracket balance check
  let braceDepth = 0;
  let parenDepth = 0;
  for (const ch of raw) {
    if (ch === '{') braceDepth++;
    if (ch === '}') braceDepth--;
    if (ch === '(') parenDepth++;
    if (ch === ')') parenDepth--;
    if (braceDepth < 0) errors.push('Dư dấu đóng ngoặc nhọn }');
    if (parenDepth < 0) errors.push('Dư dấu đóng ngoặc tròn )');
  }
  if (braceDepth > 0) errors.push('Thiếu dấu đóng ngoặc nhọn }');
  if (parenDepth > 0) errors.push('Thiếu dấu đóng ngoặc tròn )');

  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const clean = line.replace(/\/\/.*$/, '').replace(/#.*$/, '').trim();
    const defMatch = line.match(/^\s*#define\s+([A-Za-z_]\w*)\s+(\d+(?:\.\d+)?)/);
    if (defMatch) {
      constants[defMatch[1]] = Number(defMatch[2]);
    }
    const constMatch = clean.match(/^(?:const\s+)?(?:int|float|double|uint8_t)\s+([A-Za-z_]\w*)\s*=\s*(-?\d+(?:\.\d+)?)\s*;?$/);
    if (constMatch) {
      constants[constMatch[1]] = Number(constMatch[2]);
    }
    if (isPython) {
      const pyPinAssign = line.match(/^\s*([A-Za-z_]\w*)\s*=\s*(?:Pin|PWM)\s*\(\s*(\d+)/);
      if (pyPinAssign) constants[pyPinAssign[1]] = Number(pyPinAssign[2]);
    }
  }

  const pinModes: Record<number, 'OUTPUT' | 'INPUT' | 'INPUT_PULLUP'> = {};

  const parseBlockOps = (blockLines: string[]): ParsedOp[] => {
    const ops: ParsedOp[] = [];
    for (let i = 0; i < blockLines.length; i++) {
      const line = blockLines[i].replace(/\/\/.*$/, '').trim();
      if (!line) continue;

      if (isPython) {
        const pm = line.match(/^([A-Za-z_]\w*)\s*=\s*Pin\s*\(\s*(\d+)\s*,\s*Pin\.(OUT|IN)/);
        if (pm) {
          const pinNum = Number(pm[2]);
          constants[pm[1]] = pinNum;
          const mode = pm[3] === 'OUT' ? 'OUTPUT' : 'INPUT';
          pinModes[pinNum] = mode;
          ops.push({ kind: 'pinMode', pinExpr: String(pinNum), mode });
          continue;
        }
        const pv = line.match(/^([A-Za-z_]\w*)\.value\s*\(\s*(.+?)\s*\)/);
        if (pv) {
          ops.push({ kind: 'digitalWrite', pinExpr: pv[1], valExpr: pv[2] });
          continue;
        }
        const sl = line.match(/^time\.sleep(?:_ms)?\s*\(\s*(.+?)\s*\)/);
        if (sl) {
          const isSec = !line.includes('_ms');
          ops.push({ kind: 'delay', msExpr: isSec ? `(${sl[1]})*1000` : sl[1] });
          continue;
        }
        const pr = line.match(/^print\s*\(\s*(.+)\s*\)$/);
        if (pr) {
          ops.push({ kind: 'serialPrint', textExpr: pr[1] });
          continue;
        }
      }

      const ifStart = line.match(/^if\s*\((.+)\)\s*\{?$/);
      if (ifStart) {
        const thenLines: string[] = [];
        const elseLines: string[] = [];
        let depth = line.includes('{') ? 1 : 0;
        let inElse = false;
        let j = i + 1;
        for (; j < blockLines.length; j++) {
          const l2 = blockLines[j].replace(/\/\/.*$/, '').trim();
          if (l2.includes('{')) depth += (l2.match(/\{/g) || []).length;
          if (l2.includes('}')) depth -= (l2.match(/\}/g) || []).length;
          if (/^else\b/.test(l2) || /^\}\s*else\s*\{?$/.test(l2)) {
            inElse = true;
            if (/^\}\s*else\s*\{$/.test(l2)) depth = 1;
            continue;
          }
          if (depth <= 0) break;
          if (inElse) elseLines.push(l2);
          else thenLines.push(l2);
        }
        i = j;
        ops.push({
          kind: 'ifBlock',
          cond: ifStart[1],
          thenOps: parseBlockOps(thenLines),
          elseOps: parseBlockOps(elseLines),
        });
        continue;
      }

      const pm = line.match(/pinMode\s*\(\s*([^,]+)\s*,\s*(OUTPUT|INPUT_PULLUP|INPUT)\s*\)/);
      if (pm) {
        const pinNum = evalNumericExpr(pm[1], constants, {});
        if (Number.isFinite(pinNum)) pinModes[Math.round(pinNum)] = pm[2] as any;
        ops.push({ kind: 'pinMode', pinExpr: pm[1].trim(), mode: pm[2] as any });
        continue;
      }
      const dw = line.match(/digitalWrite\s*\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/);
      if (dw) {
        ops.push({ kind: 'digitalWrite', pinExpr: dw[1].trim(), valExpr: dw[2].trim() });
        continue;
      }
      const aw = line.match(/analogWrite\s*\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/);
      if (aw) {
        ops.push({ kind: 'analogWrite', pinExpr: aw[1].trim(), valExpr: aw[2].trim() });
        continue;
      }
      const sw = line.match(/\.write\s*\(\s*([^)]+)\s*\)/);
      if (sw) {
        ops.push({ kind: 'servoWrite', angleExpr: sw[1].trim() });
        continue;
      }
      const tn = line.match(/tone\s*\(\s*([^,]+)\s*,\s*([^,)]+)/);
      if (tn) {
        ops.push({ kind: 'tone', pinExpr: tn[1].trim(), freqExpr: tn[2].trim() });
        continue;
      }
      const ntn = line.match(/noTone\s*\(\s*([^)]+)\s*\)/);
      if (ntn) {
        ops.push({ kind: 'noTone', pinExpr: ntn[1].trim() });
        continue;
      }
      const dl = line.match(/delay\s*\(\s*([^)]+)\s*\)/);
      if (dl) {
        ops.push({ kind: 'delay', msExpr: dl[1].trim() });
        continue;
      }
      const sp = line.match(/Serial\.println?\s*\(\s*(.+)\s*\)\s*;?$/);
      if (sp) {
        ops.push({ kind: 'serialPrint', textExpr: sp[1].trim() });
        continue;
      }
      const asg = line.match(/^(?:(?:int|float|double|long)\s+)?([A-Za-z_]\w*)\s*=\s*(.+?)\s*;?$/);
      if (asg && !line.startsWith('const ')) {
        ops.push({ kind: 'assign', name: asg[1], expr: asg[2] });
      }
    }
    return ops;
  };

  let setupOps: ParsedOp[] = [];
  let loopOps: ParsedOp[] = [];

  if (isPython) {
    const whileIdx = lines.findIndex((l) => /^\s*while\s+True\s*:/.test(l));
    if (whileIdx >= 0) {
      setupOps = parseBlockOps(lines.slice(0, whileIdx));
      loopOps = parseBlockOps(lines.slice(whileIdx + 1));
    } else {
      loopOps = parseBlockOps(lines);
    }
  } else {
    const extractFnBody = (fnName: string): string[] => {
      const idx = raw.search(new RegExp(`void\\s+${fnName}\\s*\\(`));
      if (idx === -1) return [];
      const openIdx = raw.indexOf('{', idx);
      if (openIdx === -1) return [];
      let depth = 0;
      let endIdx = raw.length;
      for (let k = openIdx; k < raw.length; k++) {
        if (raw[k] === '{') depth++;
        else if (raw[k] === '}') {
          depth--;
          if (depth === 0) {
            endIdx = k;
            break;
          }
        }
      }
      return raw.slice(openIdx + 1, endIdx).split(/\r?\n/);
    };
    setupOps = parseBlockOps(extractFnBody('setup'));
    loopOps = parseBlockOps(extractFnBody('loop'));
    if (loopOps.length === 0 && setupOps.length === 0) {
      loopOps = parseBlockOps(lines);
    }
  }

  const flattenCheck = (ops: ParsedOp[]): boolean =>
    ops.some((o) => o.kind === 'delay' || (o.kind === 'ifBlock' && (flattenCheck(o.thenOps) || flattenCheck(o.elseOps))));
  const hasDelayInLoop = flattenCheck(loopOps);
  if (loopOps.length > 0 && !hasDelayInLoop) {
    warnings.push('Cảnh báo Watchdog: loop() không có delay(), vi điều khiển có thể treo WDT.');
  }

  const usesI2c = /Wire\.begin|MPU6050|Adafruit_SSD1306/i.test(raw);
  return {
    ok: errors.length === 0,
    language: isPython ? 'micropython' : 'cpp',
    errors,
    warnings,
    pinModes,
    constants,
    setupOps,
    loopOps,
    usesI2c,
    hasDelayInLoop,
  };
}

function evalNumericExpr(
  expr: string,
  constants: Record<string, number>,
  vars: Record<string, number>,
  sensors?: {
    analogByGpio?: Record<number, number>;
    digitalByGpio?: Record<number, number>;
    ultrasonicCm: number;
    tempC: number;
    humidityPct: number;
    tiltDeg: number;
  }
): number {
  const s = String(expr || '').trim();
  if (!s) return 0;
  if (s === 'HIGH' || s === 'true') return 1;
  if (s === 'LOW' || s === 'false') return 0;
  if (/pulseIn\s*\(/i.test(s)) return sensors?.ultrasonicCm ?? 40;
  if (/readTemperature/i.test(s)) return sensors?.tempC ?? 27;
  if (/readHumidity/i.test(s)) return sensors?.humidityPct ?? 60;
  if (/analogRead\s*\(\s*([^)]+)\s*\)/i.test(s)) {
    const m = s.match(/analogRead\s*\(\s*([^)]+)\s*\)/i);
    const pin = m ? Math.round(evalNumericExpr(m[1], constants, vars)) : 14;
    return sensors?.analogByGpio?.[pin] ?? 512;
  }
  if (/digitalRead\s*\(\s*([^)]+)\s*\)/i.test(s)) {
    const m = s.match(/digitalRead\s*\(\s*([^)]+)\s*\)/i);
    const pin = m ? Math.round(evalNumericExpr(m[1], constants, vars)) : 2;
    return sensors?.digitalByGpio?.[pin] ?? 0;
  }

  let replaced = s;
  for (const [k, v] of Object.entries(vars)) {
    replaced = replaced.replace(new RegExp(`\\b${k}\\b`, 'g'), String(v));
  }
  for (const [k, v] of Object.entries(constants)) {
    replaced = replaced.replace(new RegExp(`\\b${k}\\b`, 'g'), String(v));
  }
  if (/^[0-9+\-*/().\s]+$/.test(replaced)) {
    try {
      const val = Function(`"use strict";return (${replaced});`)();
      if (typeof val === 'number' && Number.isFinite(val)) return val;
    } catch {}
  }
  const n = Number(replaced);
  return Number.isFinite(n) ? n : 0;
}

function evalCondExpr(
  cond: string,
  constants: Record<string, number>,
  vars: Record<string, number>,
  sensors: any
): boolean {
  const m = cond.match(/^(.+?)\s*(==|!=|<=|>=|<|>)\s*(.+)$/);
  if (!m) return evalNumericExpr(cond, constants, vars, sensors) !== 0;
  const a = evalNumericExpr(m[1], constants, vars, sensors);
  const b = evalNumericExpr(m[3], constants, vars, sensors);
  switch (m[2]) {
    case '==': return a === b;
    case '!=': return a !== b;
    case '<=': return a <= b;
    case '>=': return a >= b;
    case '<': return a < b;
    case '>': return a > b;
    default: return false;
  }
}

export function createInitialMcuState(compiled: CompiledFirmware): McuRuntimeState {
  const logicChannels: Record<string, LogicChannelTrace> = {};
  return {
    elapsedMs: 0,
    stepCursor: 0,
    waitRemainingMs: 0,
    setupDone: false,
    gpioOut: {},
    vars: {},
    servoAngleDeg: 45,
    buzzerFreqHz: 0,
    serialLogs: [],
    watchdogWarning: !compiled.hasDelayInLoop && compiled.loopOps.length > 0,
    stackDepthEstimate: 4,
    logicChannels,
  };
}

export function stepMcuSimulation(
  state: McuRuntimeState,
  compiled: CompiledFirmware,
  config: CircuitEdaConfig,
  dtMs = 50
): McuRuntimeState {
  if (!compiled.ok) return state;
  const next: McuRuntimeState = {
    ...state,
    elapsedMs: state.elapsedMs + dtMs,
    gpioOut: { ...state.gpioOut },
    vars: { ...state.vars },
    serialLogs: [...state.serialLogs],
    logicChannels: { ...state.logicChannels },
  };

  // Build sensor context from virtual components on board
  const us = config.components.find((c) => c.type === 'ultrasonic');
  const dht = config.components.find((c) => c.type === 'dht22');
  const mpu = config.components.find((c) => c.type === 'mpu6050');
  const pot = config.components.find((c) => c.type === 'potentiometer');
  const btn = config.components.find((c) => c.type === 'button');
  const spec = MCU_BOARD_SPECS[config.board];
  const analogByGpio: Record<number, number> = {};
  const digitalByGpio: Record<number, number> = {};

  for (const w of config.wires) {
    if (w.fromCompId === 'mcu' || w.toCompId === 'mcu') {
      const mcuPin = resolveBoardPin(config.board, w.fromCompId === 'mcu' ? w.fromPinId : w.toPinId);
      const compId = w.fromCompId === 'mcu' ? w.toCompId : w.fromCompId;
      if (mcuPin?.gpioNum !== undefined) {
        if (pot && compId === pot.id) {
          analogByGpio[mcuPin.gpioNum] = Math.round((pot.value01 ?? 0.5) * 1023);
        }
        if (btn && compId === btn.id) {
          digitalByGpio[mcuPin.gpioNum] = btn.pressed ? 1 : 0;
        }
      }
    }
  }
  // Fallback analog binding so slider always works seamlessly
  for (const p of spec.pins) {
    if (p.role === 'adc' && p.gpioNum !== undefined && analogByGpio[p.gpioNum] === undefined && pot) {
      analogByGpio[p.gpioNum] = Math.round((pot.value01 ?? 0.5) * 1023);
    }
  }

  const sensors = {
    analogByGpio,
    digitalByGpio,
    ultrasonicCm: us?.distanceCm ?? 40,
    tempC: dht?.tempC ?? 27,
    humidityPct: dht?.humidityPct ?? 62,
    tiltDeg: mpu?.tiltDeg ?? 0,
  };

  const execList = (ops: ParsedOp[]): boolean => {
    for (const op of ops) {
      if (op.kind === 'digitalWrite') {
        const pin = Math.round(evalNumericExpr(op.pinExpr, compiled.constants, next.vars, sensors));
        const val = evalNumericExpr(op.valExpr, compiled.constants, next.vars, sensors);
        next.gpioOut[pin] = val > 0 ? 1 : 0;
      } else if (op.kind === 'analogWrite') {
        const pin = Math.round(evalNumericExpr(op.pinExpr, compiled.constants, next.vars, sensors));
        const val = evalNumericExpr(op.valExpr, compiled.constants, next.vars, sensors);
        next.gpioOut[pin] = Math.max(0, Math.min(1, val / 255));
      } else if (op.kind === 'servoWrite') {
        const ang = evalNumericExpr(op.angleExpr, compiled.constants, next.vars, sensors);
        next.servoAngleDeg = Math.max(0, Math.min(180, ang));
      } else if (op.kind === 'tone') {
        const pin = Math.round(evalNumericExpr(op.pinExpr, compiled.constants, next.vars, sensors));
        const freq = evalNumericExpr(op.freqExpr, compiled.constants, next.vars, sensors);
        next.buzzerFreqHz = Math.max(0, freq);
        next.gpioOut[pin] = 0.5;
      } else if (op.kind === 'noTone') {
        const pin = Math.round(evalNumericExpr(op.pinExpr, compiled.constants, next.vars, sensors));
        next.buzzerFreqHz = 0;
        next.gpioOut[pin] = 0;
      } else if (op.kind === 'assign') {
        next.vars[op.name] = evalNumericExpr(op.expr, compiled.constants, next.vars, sensors);
      } else if (op.kind === 'serialPrint') {
        const clean = op.textExpr.replace(/^["']|["']$/g, '');
        if (next.serialLogs[next.serialLogs.length - 1] !== clean || next.serialLogs.length === 0) {
          next.serialLogs.push(`[${(next.elapsedMs / 1000).toFixed(2)}s] ${clean}`);
          if (next.serialLogs.length > 24) next.serialLogs.shift();
        }
      } else if (op.kind === 'ifBlock') {
        if (evalCondExpr(op.cond, compiled.constants, next.vars, sensors)) {
          execList(op.thenOps);
        } else {
          execList(op.elseOps);
        }
      }
    }
    return true;
  };

  if (!next.setupDone) {
    execList(compiled.setupOps);
    next.setupDone = true;
  }

  if (next.waitRemainingMs > 0) {
    next.waitRemainingMs = Math.max(0, next.waitRemainingMs - dtMs);
  }
  if (next.waitRemainingMs <= 0 && compiled.loopOps.length > 0) {
    // Advance loop step-by-step up to next delay()
    const ops = compiled.loopOps;
    let safety = 0;
    let executedThisStep = false;
    while (safety < ops.length + 2) {
      safety++;
      if (next.stepCursor >= ops.length) {
        next.stepCursor = 0;
        if (executedThisStep) break;
      }
      const op = ops[next.stepCursor++];
      executedThisStep = true;
      if (op.kind === 'delay') {
        const ms = Math.max(50, evalNumericExpr(op.msExpr, compiled.constants, next.vars, sensors));
        next.waitRemainingMs = Math.min(2000, ms);
        break;
      } else {
        execList([op]);
      }
    }
  }

  // Record Logic Analyzer / Oscilloscope channels for active GPIO wires
  for (const p of spec.pins) {
    if (p.gpioNum === undefined) continue;
    const wired = config.wires.some(
      (w) =>
        (w.fromCompId === 'mcu' && resolveBoardPin(config.board, w.fromPinId)?.id === p.id) ||
        (w.toCompId === 'mcu' && resolveBoardPin(config.board, w.toPinId)?.id === p.id)
    );
    if (!wired) continue;
    const duty = next.gpioOut[p.gpioNum] ?? 0;
    const isPwm = duty > 0 && duty < 1;
    const phase = ((next.elapsedMs / 50) % 4) / 4;
    const sampleV = isPwm
      ? phase < duty
        ? spec.logicVoltage
        : 0
      : duty >= 0.5
        ? spec.logicVoltage
        : 0;
    const prevTrace = next.logicChannels[p.id] || {
      id: p.id,
      label: p.label,
      color: p.role === 'pwm' ? '#38bdf8' : p.role.startsWith('i2c') ? '#a855f7' : '#22c55e',
      samples: new Array(48).fill(0),
    };
    next.logicChannels[p.id] = {
      ...prevTrace,
      samples: [...prevTrace.samples.slice(1), Number(sampleV.toFixed(2))],
    };
  }

  return next;
}

// ============================================================================
// SPICE Electrical Network & Pinout/Short-Circuit Diagnostics
// ============================================================================

export function solveCircuitElectrical(
  config: CircuitEdaConfig,
  mcu: McuRuntimeState
): CircuitElectricalSnapshot {
  const spec = MCU_BOARD_SPECS[config.board];
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    if (!parent.has(x)) parent.set(x, x);
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    let c = x;
    while (c !== r) {
      const p = parent.get(c)!;
      parent.set(c, r);
      c = p;
    }
    return r;
  };
  const unite = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };

  const nodeKey = (compId: string, pinId: string) => `${compId}::${pinId}`;

  for (const w of config.wires) {
    const fc =
      w.fromCompId === 'mcu'
        ? resolveBoardPin(config.board, w.fromPinId)?.id || w.fromPinId
        : (() => {
            const comp = config.components.find((c) => c.id === w.fromCompId);
            return comp ? resolveCompPin(comp, w.fromPinId, getComponentPins(comp))?.id || w.fromPinId : w.fromPinId;
          })();
    const tc =
      w.toCompId === 'mcu'
        ? resolveBoardPin(config.board, w.toPinId)?.id || w.toPinId
        : (() => {
            const comp = config.components.find((c) => c.id === w.toCompId);
            return comp ? resolveCompPin(comp, w.toPinId, getComponentPins(comp))?.id || w.toPinId : w.toPinId;
          })();
    unite(nodeKey(w.fromCompId, fc), nodeKey(w.toCompId, tc));
  }

  // Closed buttons unite their two terminals
  for (const c of config.components) {
    if (c.type === 'button' && c.pressed) {
      unite(nodeKey(c.id, '1'), nodeKey(c.id, '2'));
    }
  }

  // Collect root net properties: driven voltage, GND flag, active output GPIO
  interface NetInfo {
    hasGnd: boolean;
    has5v: boolean;
    has3v3: boolean;
    drivenV: number | null;
    drivenPins: Array<{ compId: string; pinId: string; label: string; x: number; y: number }>;
    gndPins: Array<{ compId: string; pinId: string; x: number; y: number }>;
  }
  const nets = new Map<string, NetInfo>();
  const getNet = (k: string): NetInfo => {
    const root = find(k);
    let n = nets.get(root);
    if (!n) {
      n = { hasGnd: false, has5v: false, has3v3: false, drivenV: null, drivenPins: [], gndPins: [] };
      nets.set(root, n);
    }
    return n;
  };

  for (const p of spec.pins) {
    const nk = nodeKey('mcu', p.id);
    const net = getNet(nk);
    const pos = { compId: 'mcu', pinId: p.id, label: p.label, x: MCU_CENTER_X + p.dx, y: MCU_CENTER_Y + p.dy };
    if (p.role === 'gnd') {
      net.hasGnd = true;
      net.gndPins.push(pos);
    } else if (p.role === 'vcc5v') {
      net.has5v = true;
      net.drivenV = Math.max(net.drivenV ?? 0, 5.0);
      net.drivenPins.push(pos);
    } else if (p.role === 'vcc3v3') {
      net.has3v3 = true;
      net.drivenV = Math.max(net.drivenV ?? 0, 3.3);
      net.drivenPins.push(pos);
    } else if (p.gpioNum !== undefined) {
      const duty = mcu.gpioOut[p.gpioNum];
      if (duty !== undefined) {
        const vOut = duty * spec.logicVoltage;
        net.drivenV = Math.max(net.drivenV ?? 0, vOut);
        net.drivenPins.push(pos);
      }
    }
  }

  for (const c of config.components) {
    if (c.type === 'vcc_5v') {
      const n = getNet(nodeKey(c.id, 'OUT'));
      n.has5v = true;
      n.drivenV = Math.max(n.drivenV ?? 0, 5.0);
      n.drivenPins.push({ compId: c.id, pinId: 'OUT', label: '5V', x: c.x, y: c.y + 16 });
    } else if (c.type === 'vcc_3v3') {
      const n = getNet(nodeKey(c.id, 'OUT'));
      n.has3v3 = true;
      n.drivenV = Math.max(n.drivenV ?? 0, 3.3);
      n.drivenPins.push({ compId: c.id, pinId: 'OUT', label: '3.3V', x: c.x, y: c.y + 16 });
    } else if (c.type === 'gnd_rail') {
      const n = getNet(nodeKey(c.id, 'GND'));
      n.hasGnd = true;
      n.gndPins.push({ compId: c.id, pinId: 'GND', x: c.x, y: c.y - 16 });
    }
  }

  const faults: CircuitFault[] = [];
  const pinVoltages: Record<string, number> = {};
  const pinCurrentMa: Record<string, number> = {};
  const componentMetrics: Record<string, ComponentSimMetrics> = {};

  // Check Net-Level Shorts & Overvoltage
  for (const [, net] of nets.entries()) {
    if (net.hasGnd && (net.has5v || net.has3v3)) {
      const loc = net.drivenPins[0] || net.gndPins[0];
      faults.push({
        id: `short_${loc.compId}_${loc.pinId}`,
        severity: 'critical',
        code: 'short_circuit',
        message: `Ngắn mạch trực tiếp: Nguồn (${net.has5v ? '5V' : '3.3V'}) chạm vào GND!`,
        compId: loc.compId,
        pinId: loc.pinId,
        x: loc.x,
        y: loc.y,
      });
    } else if (net.hasGnd && net.drivenPins.length > 0) {
      for (const dp of net.drivenPins) {
        faults.push({
          id: `pin_gnd_${dp.compId}_${dp.pinId}`,
          severity: 'critical',
          code: 'pin_conflict',
          message: `Chân ${dp.label} đang nối trực tiếp vào GND (Ngắn mạch chân xuất tín hiệu)!`,
          compId: dp.compId,
          pinId: dp.pinId,
          x: dp.x,
          y: dp.y,
        });
      }
    }

    if (net.has5v && spec.maxInputVoltage < 4.5) {
      // Check if any 3.3V GPIO pin is inside this 5V net
      for (const p of spec.pins) {
        if (p.role !== 'vcc5v' && p.role !== 'gnd' && find(nodeKey('mcu', p.id)) === find(nodeKey(net.drivenPins[0]?.compId || 'mcu', net.drivenPins[0]?.pinId || p.id))) {
          faults.push({
            id: `ov_${p.id}`,
            severity: 'critical',
            code: 'overvoltage',
            message: `Quá áp: Đưa nguồn 5V vào chân ${p.label} (tối đa ${p.maxVoltage}V)!`,
            compId: 'mcu',
            pinId: p.id,
            x: MCU_CENTER_X + p.dx,
            y: MCU_CENTER_Y + p.dy,
          });
        }
      }
    }
  }

  // Propagate through passive resistors into secondary LED/component nets (2-hop SPICE branch solver)
  const effectiveNetV = (compId: string, pinId: string): { v: number; seriesOhms: number; gndOk: boolean } => {
    const net = getNet(nodeKey(compId, pinId));
    if (net.hasGnd) return { v: 0, seriesOhms: 0, gndOk: true };
    if (net.drivenV !== null) return { v: net.drivenV, seriesOhms: 0, gndOk: false };
    // Check 1 resistor hop
    for (const r of config.components) {
      if (r.type !== 'resistor') continue;
      const r1 = find(nodeKey(r.id, '1'));
      const r2 = find(nodeKey(r.id, '2'));
      const cur = find(nodeKey(compId, pinId));
      const otherRoot = cur === r1 ? r2 : cur === r2 ? r1 : null;
      if (otherRoot) {
        const oNet = nets.get(otherRoot);
        if (oNet?.hasGnd) return { v: 0, seriesOhms: r.ohms ?? 220, gndOk: true };
        if (oNet && oNet.drivenV !== null) {
          return { v: oNet.drivenV, seriesOhms: r.ohms ?? 220, gndOk: false };
        }
      }
    }
    return { v: 0, seriesOhms: 0, gndOk: false };
  };

  let totalCurrentMa = 0;
  let totalPowerMw = 0;
  let maxTempC = 25;

  for (const p of spec.pins) {
    const nk = nodeKey('mcu', p.id);
    const net = getNet(nk);
    const v = net.hasGnd ? 0 : net.drivenV ?? 0;
    pinVoltages[nk] = Number(v.toFixed(2));
  }

  for (const c of config.components) {
    let voltageDropV = 0;
    let currentMa = 0;
    let powerMw = 0;
    let activeLevel01 = 0;
    let smoking = false;

    if (c.type === 'led') {
      const a = effectiveNetV(c.id, 'A');
      const k = effectiveNetV(c.id, 'K');
      const dv = Math.max(0, a.v - k.v);
      const rTotal = a.seriesOhms + k.seriesOhms;
      const vf = 2.0;
      if (dv > vf && (k.gndOk || k.v < a.v)) {
        const effR = Math.max(12, rTotal); // internal LED ESR ~12Ω if no resistor
        currentMa = ((dv - vf) / effR) * 1000;
        voltageDropV = dv;
        powerMw = (dv - vf) * currentMa;
        activeLevel01 = Math.min(1, currentMa / 15);
        if (rTotal < 50 && dv >= 2.8) {
          smoking = true;
          faults.push({
            id: `led_no_res_${c.id}`,
            severity: 'warning',
            code: 'led_no_resistor',
            message: `${c.label} thiếu điện trở hạn dòng (dòng ${currentMa.toFixed(0)}mA quá ngưỡng 25mA)!`,
            compId: c.id,
            pinId: 'A',
            x: c.x - 26,
            y: c.y + 14,
          });
        }
      }
    } else if (c.type === 'resistor') {
      const n1 = getNet(nodeKey(c.id, '1'));
      const n2 = getNet(nodeKey(c.id, '2'));
      const v1 = n1.hasGnd ? 0 : n1.drivenV ?? 0;
      const v2 = n2.hasGnd ? 0 : n2.drivenV ?? 0;
      voltageDropV = Math.abs(v1 - v2);
      const rVal = Math.max(1, c.ohms ?? 220);
      currentMa = (voltageDropV / rVal) * 1000;
      powerMw = voltageDropV * currentMa;
    } else if (c.type === 'buzzer') {
      const pos = effectiveNetV(c.id, 'POS');
      const neg = effectiveNetV(c.id, 'NEG');
      if (pos.v > 1.5 && neg.gndOk) {
        voltageDropV = pos.v;
        currentMa = 18;
        powerMw = voltageDropV * currentMa;
        activeLevel01 = mcu.buzzerFreqHz > 0 ? 1 : 0.4;
      }
    } else if (c.type === 'servo') {
      const vcc = getNet(nodeKey(c.id, 'VCC'));
      const gnd = getNet(nodeKey(c.id, 'GND'));
      if ((vcc.has5v || vcc.has3v3) && gnd.hasGnd) {
        voltageDropV = vcc.has5v ? 5.0 : 3.3;
        currentMa = 120;
        powerMw = voltageDropV * currentMa;
        activeLevel01 = 1;
      } else if ((vcc.has5v || vcc.has3v3) && !gnd.hasGnd) {
        faults.push({
          id: `fg_${c.id}`,
          severity: 'warning',
          code: 'floating_ground',
          message: `${c.label} đã cấp nguồn nhưng thiếu dây nối GND!`,
          compId: c.id,
          pinId: 'GND',
          x: c.x + 24,
          y: c.y + 24,
        });
      }
    } else if (c.type === 'ultrasonic' || c.type === 'dht22' || c.type === 'mpu6050' || c.type === 'oled' || c.type === 'ws2812' || c.type === 'module') {
      const vcc = getNet(nodeKey(c.id, 'VCC'));
      const sigNet =
        c.type === 'ws2812'
          ? getNet(nodeKey(c.id, 'DIN'))
          : c.type === 'module'
            ? getNet(nodeKey(c.id, getComponentPins(c).find((p) => p.role !== 'vcc5v' && p.role !== 'vcc3v3' && p.role !== 'gnd')?.id || 'SIG'))
            : null;
      const gnd = getNet(nodeKey(c.id, 'GND'));
      if (vcc.has5v || vcc.has3v3 || (sigNet && sigNet.drivenV !== null)) {
        if (gnd.hasGnd || c.type === 'module') {
          voltageDropV = vcc.has5v ? 5.0 : vcc.has3v3 ? 3.3 : sigNet?.drivenV ?? 0;
          currentMa =
            c.type === 'ws2812'
              ? Math.max(12, Math.round((sigNet?.drivenV ?? 2.5) * 18))
              : c.type === 'oled'
                ? 22
                : c.type === 'module'
                  ? 35
                  : c.type === 'ultrasonic'
                    ? 15
                    : 3.5;
          powerMw = voltageDropV * currentMa;
          activeLevel01 =
            sigNet && sigNet.drivenV !== null
              ? Math.max(0.25, Math.min(1, sigNet.drivenV / Math.max(3.3, spec.logicVoltage)))
              : 1;
        }
      }
    }

    const tempC = 25 + powerMw * 0.11;
    if (tempC > maxTempC) maxTempC = tempC;
    totalCurrentMa += currentMa;
    totalPowerMw += powerMw;

    componentMetrics[c.id] = {
      voltageDropV: Number(voltageDropV.toFixed(2)),
      currentMa: Number(currentMa.toFixed(1)),
      powerMw: Number(powerMw.toFixed(1)),
      tempC: Number(tempC.toFixed(1)),
      activeLevel01,
      servoAngleDeg: c.type === 'servo' ? mcu.servoAngleDeg : c.servoAngleDeg ?? 0,
      smoking: smoking || tempC >= 75,
    };
  }

  // Short circuit boosts thermal load on MCU regulator
  if (faults.some((f) => f.code === 'short_circuit')) {
    totalCurrentMa += 850;
    totalPowerMw += 4250;
    maxTempC = Math.max(maxTempC, 108);
  }

  return {
    pinVoltages,
    pinCurrentMa,
    componentMetrics,
    faults,
    totalCurrentMa: Number(totalCurrentMa.toFixed(1)),
    totalPowerMw: Number(totalPowerMw.toFixed(1)),
    maxTempC: Number(maxTempC.toFixed(1)),
  };
}

// ============================================================================
// PCB Auto-Routing & Enclosure Fit Evaluation
// ============================================================================

export function computePcbLayoutAndEnclosure(config: CircuitEdaConfig): {
  traces: PcbTraceSegment[];
  enclosure: EnclosureFitReport;
} {
  const traces: PcbTraceSegment[] = [];
  config.wires.forEach((w, idx) => {
    const a = getPinAbsolutePos(w.fromCompId, w.fromPinId, config.board, config.components);
    const b = getPinAbsolutePos(w.toCompId, w.toPinId, config.board, config.components);
    if (!a || !b) return;
    const laneOffset = ((idx % 5) - 2) * 5;
    const midX = (a.x + b.x) / 2 + laneOffset;
    traces.push({
      wireId: w.id,
      layer: idx % 2 === 0 ? 'top' : 'bottom',
      color: idx % 2 === 0 ? '#ef4444' : '#38bdf8',
      points: [
        { x: a.x, y: a.y },
        { x: midX, y: a.y },
        { x: midX, y: b.y },
        { x: b.x, y: b.y },
      ],
      widthMm: w.protocolHint === 'power' || w.protocolHint === 'gnd' ? 0.8 : 0.35,
    });
  });

  const spec = MCU_BOARD_SPECS[config.board];
  let maxX = MCU_CENTER_X + spec.width / 2 + 24;
  let maxY = MCU_CENTER_Y + spec.height / 2 + 24;
  let minX = MCU_CENTER_X - spec.width / 2 - 24;
  let minY = MCU_CENTER_Y - spec.height / 2 - 24;
  let maxHeightMm = 14;
  const issues: string[] = [];

  for (const c of config.components) {
    minX = Math.min(minX, c.x - 45);
    maxX = Math.max(maxX, c.x + 45);
    minY = Math.min(minY, c.y - 36);
    maxY = Math.max(maxY, c.y + 36);
    const meta = CIRCUIT_COMPONENT_CATALOG.find((m) => m.type === c.type);
    const h = meta?.heightMm ?? 10;
    if (h > maxHeightMm) maxHeightMm = h;
    if (Math.abs(c.x - MCU_CENTER_X) < spec.width / 2 + 12 && Math.abs(c.y - MCU_CENTER_Y) < spec.height / 2 + 12) {
      issues.push(`Cấn linh kiện: ${c.label} đè lên viền bo mạch chính.`);
    }
  }

  const boxDepthMm = 26;
  if (maxHeightMm > boxDepthMm) {
    issues.push(`Cấn nắp vỏ hộp: chiều cao linh kiện (${maxHeightMm}mm) vượt nắp (${boxDepthMm}mm).`);
  }

  return {
    traces,
    enclosure: {
      fits: issues.length === 0,
      boxWidth: Math.round(maxX - minX),
      boxHeight: Math.round(maxY - minY),
      boxDepthMm,
      maxComponentHeightMm: maxHeightMm,
      usbAligned: true,
      issues,
    },
  };
}

// ============================================================================
// Reference Image Color/Blob Circuit Auto-Draft ("Vẽ theo hình cho sẵn")
// ============================================================================

export function buildCircuitDraftFromImagePixels(
  width: number,
  height: number,
  rgba: Uint8ClampedArray,
  preferredBoard: McuBoardType = 'esp32'
): CircuitEdaConfig {
  // Scan quadrants on the right side of the uploaded schematic/breadboard photo for bright LED/wire/sensor hues
  let redScore = 0;
  let greenScore = 0;
  let blueScore = 0;
  let yellowScore = 0;

  const step = Math.max(1, Math.floor((width * height) / 4000));
  for (let idx = 0; idx < width * height; idx += step) {
    const p = idx * 4;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    if (r > 170 && g < 95 && b < 95) redScore++;
    else if (g > 165 && r < 110 && b < 130) greenScore++;
    else if (b > 165 && r < 110 && g > 90) blueScore++;
    else if (r > 175 && g > 155 && b < 90) yellowScore++;
  }

  const components: CircuitComponent[] = [];
  const wires: CircuitWire[] = [];
  const spec = MCU_BOARD_SPECS[preferredBoard];
  const gpioPins = spec.pins.filter((p) => p.role === 'gpio' || p.role === 'pwm');
  const gndPin = spec.pins.find((p) => p.role === 'gnd')?.id || 'GND1';
  const vccPin = spec.pins.find((p) => p.role === 'vcc3v3' || p.role === 'vcc5v')?.id || spec.pins[0].id;

  const addLedBranch = (idx: number, colHex: string, name: string) => {
    const gPin = gpioPins[idx % gpioPins.length]?.id || 'D2';
    const rId = `r_img_${idx + 1}`;
    const lId = `led_img_${idx + 1}`;
    const yPos = 95 + idx * 88;
    components.push({ id: rId, type: 'resistor', label: `R${idx + 1} 220Ω`, x: 400, y: yPos, ohms: 220 });
    components.push({ id: lId, type: 'led', label: name, x: 520, y: yPos, color: colHex });
    wires.push(
      { id: `wi_${idx}_1`, fromCompId: 'mcu', fromPinId: gPin, toCompId: rId, toPinId: '1', color: colHex, protocolHint: 'gpio' },
      { id: `wi_${idx}_2`, fromCompId: rId, fromPinId: '2', toCompId: lId, toPinId: 'A', color: colHex, protocolHint: 'gpio' },
      { id: `wi_${idx}_3`, fromCompId: lId, fromPinId: 'K', toCompId: 'mcu', toPinId: gndPin, color: '#64748b', protocolHint: 'gnd' }
    );
    return gpioPins[idx % gpioPins.length]?.gpioNum ?? 2;
  };

  const activeGpios: number[] = [];
  if (redScore > 12) activeGpios.push(addLedBranch(activeGpios.length, '#ef4444', 'LED Đỏ'));
  if (greenScore > 12) activeGpios.push(addLedBranch(activeGpios.length, '#22c55e', 'LED Xanh lá'));
  if (blueScore > 12) activeGpios.push(addLedBranch(activeGpios.length, '#38bdf8', 'LED Xanh dương'));
  if (yellowScore > 12) {
    components.push({ id: 'pot_img', type: 'potentiometer', label: 'Chiết áp / Cảm biến', x: 455, y: 95 + activeGpios.length * 88, value01: 0.6 });
    wires.push(
      { id: 'wp_1', fromCompId: 'mcu', fromPinId: vccPin, toCompId: 'pot_img', toPinId: 'VCC', color: '#ef4444', protocolHint: 'power' },
      { id: 'wp_2', fromCompId: 'mcu', fromPinId: gndPin, toCompId: 'pot_img', toPinId: 'GND', color: '#64748b', protocolHint: 'gnd' }
    );
  }
  if (components.length === 0) {
    activeGpios.push(addLedBranch(0, '#38bdf8', 'LED 1'));
  }

  const setupLines = activeGpios.map((g) => `  pinMode(${g}, OUTPUT);`).join('\n');
  const onLines = activeGpios.map((g) => `  digitalWrite(${g}, HIGH);`).join('\n');
  const offLines = activeGpios.map((g) => `  digitalWrite(${g}, LOW);`).join('\n');

  return {
    title: 'Mạch dựng tự động từ ảnh mẫu',
    board: preferredBoard,
    components,
    wires,
    code: `void setup() {\n${setupLines}\n  Serial.begin(115200);\n}\n\nvoid loop() {\n${onLines}\n  Serial.println("Active from reference image");\n  delay(400);\n${offLines}\n  delay(400);\n}`,
  };
}
