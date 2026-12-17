import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Code2,
  Cpu,
  Flame,
  Hand,
  Image as ImageIcon,
  Layers,
  Move,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  buildCircuitDraftFromImagePixels,
  CIRCUIT_COMPONENT_CATALOG,
  CIRCUIT_PRESET_LIST,
  CircuitComponent,
  CircuitComponentType,
  CircuitEdaConfig,
  CircuitPresetId,
  CircuitViewMode,
  CircuitWire,
  CompiledFirmware,
  compileFirmwareSketch,
  computePcbLayoutAndEnclosure,
  createCircuitPreset,
  createInitialMcuState,
  getComponentPins,
  getPinAbsolutePos,
  MCU_BOARD_SPECS,
  MCU_CENTER_X,
  MCU_CENTER_Y,
  McuBoardType,
  McuRuntimeState,
  solveCircuitElectrical,
  stepMcuSimulation,
} from '../lib/circuitEdaEngine';

export interface CircuitEdaStudioProps {
  initialConfig?: CircuitEdaConfig;
  paused: boolean;
  resetToken: number;
  isLight?: boolean;
  sourceImageDataUrl?: string | null;
  onReadout?: (text: string) => void;
  onRequestRun?: () => void;
}

type BoardToolMode = 'interact' | 'wire' | 'move' | 'delete';

interface PendingWireStart {
  compId: string;
  pinId: string;
  x: number;
  y: number;
}

function thermalColorHex(tempC: number): string {
  if (tempC >= 75) return '#ef4444';
  if (tempC >= 48) return '#f59e0b';
  if (tempC >= 34) return '#22c55e';
  return '#38bdf8';
}

export const CircuitEdaStudio: React.FC<CircuitEdaStudioProps> = ({
  initialConfig,
  paused,
  resetToken,
  isLight = false,
  sourceImageDataUrl,
  onReadout,
  onRequestRun,
}) => {
  const [config, setConfig] = useState<CircuitEdaConfig>(
    () => initialConfig ?? createCircuitPreset('esp32_ultrasonic')
  );
  const [compiled, setCompiled] = useState<CompiledFirmware>(() =>
    compileFirmwareSketch((initialConfig ?? createCircuitPreset('esp32_ultrasonic')).code)
  );
  const [mcuState, setMcuState] = useState<McuRuntimeState>(() =>
    createInitialMcuState(compileFirmwareSketch((initialConfig ?? createCircuitPreset('esp32_ultrasonic')).code))
  );

  const [viewMode, setViewMode] = useState<CircuitViewMode>(initialConfig?.viewMode ?? 'schematic');
  const [toolMode, setToolMode] = useState<BoardToolMode>('interact');
  const [newCompType, setNewCompType] = useState<CircuitComponentType>('led');
  const [wireColor, setWireColor] = useState<string>('#38bdf8');
  const [pendingWire, setPendingWire] = useState<PendingWireStart | null>(null);
  const [cursorBoardPt, setCursorBoardPt] = useState<{ x: number; y: number } | null>(null);
  const [dragCompState, setDragCompState] = useState<{
    id: string;
    offX: number;
    offY: number;
  } | null>(null);

  const [boardZoom, setBoardZoom] = useState<number>(1);
  const [boardPan, setBoardPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [panDragState, setPanDragState] = useState<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
    moved: boolean;
  } | null>(null);
  const [codeBoxOpen, setCodeBoxOpen] = useState<boolean>(false);

  const [refImageUrl, setRefImageUrl] = useState<string | null>(sourceImageDataUrl || null);
  const [showRefOverlay, setShowRefOverlay] = useState<boolean>(Boolean(sourceImageDataUrl));
  const [refOpacity, setRefOpacity] = useState<number>(0.34);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const codeTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const imgUploadRef = useRef<HTMLInputElement | null>(null);
  const compiledRef = useRef(compiled);
  compiledRef.current = compiled;
  const configRef = useRef(config);
  configRef.current = config;
  const onReadoutRef = useRef(onReadout);
  onReadoutRef.current = onReadout;

  // Sync when AI pushes new circuit config or parent resets
  useEffect(() => {
    const nextCfg = initialConfig ?? createCircuitPreset('esp32_ultrasonic');
    const nextComp = compileFirmwareSketch(nextCfg.code);
    setConfig(nextCfg);
    setViewMode(nextCfg.viewMode ?? 'schematic');
    setCompiled(nextComp);
    setMcuState(createInitialMcuState(nextComp));
    setPendingWire(null);
    setBoardZoom(1);
    setBoardPan({ x: 0, y: 0 });
  }, [initialConfig, resetToken]);

  useEffect(() => {
    if (sourceImageDataUrl) {
      setRefImageUrl(sourceImageDataUrl);
      setShowRefOverlay(true);
    }
  }, [sourceImageDataUrl]);

  // Step MCU firmware simulation loop
  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setMcuState((prev) => stepMcuSimulation(prev, compiledRef.current, configRef.current, 60));
    }, 60);
    return () => window.clearInterval(timer);
  }, [paused]);

  const electrical = useMemo(() => solveCircuitElectrical(config, mcuState), [config, mcuState]);
  const pcbData = useMemo(() => computePcbLayoutAndEnclosure(config), [config]);
  const boardSpec = MCU_BOARD_SPECS[config.board];

  useEffect(() => {
    if (!onReadoutRef.current) return;
    const faultTxt =
      electrical.faults.length > 0 ? ` · Lỗi: ${electrical.faults.length}` : ' · Mạch ổn định';
    onReadoutRef.current(
      `${boardSpec.shortName} · I=${electrical.totalCurrentMa}mA · P=${electrical.totalPowerMw}mW · Tmax=${electrical.maxTempC}°C${faultTxt}`
    );
  }, [boardSpec.shortName, electrical]);

  const viewBoxSpec = useMemo(() => {
    const vbW = 680 / boardZoom;
    const vbH = 410 / boardZoom;
    const maxPanX = 320;
    const maxPanY = 220;
    const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, boardPan.x));
    const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, boardPan.y));
    const vbX = (680 - vbW) / 2 + clampedPanX;
    const vbY = (410 - vbH) / 2 + clampedPanY;
    return { vbX, vbY, vbW, vbH };
  }, [boardZoom, boardPan]);

  const toSvgCoords = useCallback(
    (clientX: number, clientY: number) => {
      const svg = svgRef.current;
      if (!svg) return { x: 0, y: 0 };
      const rect = svg.getBoundingClientRect();
      const x = viewBoxSpec.vbX + ((clientX - rect.left) / Math.max(1, rect.width)) * viewBoxSpec.vbW;
      const y = viewBoxSpec.vbY + ((clientY - rect.top) / Math.max(1, rect.height)) * viewBoxSpec.vbH;
      return { x: Math.round(x), y: Math.round(y) };
    },
    [viewBoxSpec]
  );

  const handleZoomBy = useCallback((factor: number) => {
    setBoardZoom((prev) => Math.max(0.5, Math.min(4.0, Number((prev * factor).toFixed(2)))));
  }, []);

  const handleResetZoom = useCallback(() => {
    setBoardZoom(1);
    setBoardPan({ x: 0, y: 0 });
  }, []);

  const handleBoardWheel = useCallback((e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    setBoardZoom((prev) => Math.max(0.5, Math.min(4.0, Number((prev * factor).toFixed(2)))));
  }, []);

  const handleToggleChipCodeBox = useCallback(() => {
    setCodeBoxOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => {
          codeTextareaRef.current?.focus();
        }, 20);
      }
      return next;
    });
  }, []);

  const handleCompileAndFlash = useCallback(() => {
    const cRes = compileFirmwareSketch(config.code);
    setCompiled(cRes);
    setMcuState(createInitialMcuState(cRes));
    onRequestRun?.();
  }, [config.code, onRequestRun]);

  const handleAddComponent = useCallback(() => {
    const idx = config.components.length;
    const col = idx % 2;
    const row = Math.floor(idx / 2) % 3;
    const meta = CIRCUIT_COMPONENT_CATALOG.find((m) => m.type === newCompType);
    const id = `${newCompType}_${Date.now().toString(36).slice(-4)}`;
    const nextComp: CircuitComponent = {
      id,
      type: newCompType,
      label: `${meta?.label || newCompType} ${idx + 1}`,
      x: 380 + col * 145,
      y: 95 + row * 95,
      color: newCompType === 'led' ? '#22c55e' : undefined,
      ohms: newCompType === 'resistor' ? 220 : undefined,
      uf: newCompType === 'capacitor' ? 100 : undefined,
      value01: newCompType === 'potentiometer' ? 0.5 : undefined,
      distanceCm: newCompType === 'ultrasonic' ? 40 : undefined,
      tempC: newCompType === 'dht22' ? 27 : undefined,
      humidityPct: newCompType === 'dht22' ? 62 : undefined,
      tiltDeg: newCompType === 'mpu6050' ? 0 : undefined,
      servoAngleDeg: newCompType === 'servo' ? 45 : undefined,
    };
    setConfig((prev) => ({ ...prev, components: [...prev.components, nextComp] }));
  }, [config.components.length, newCompType]);

  const handlePinClick = useCallback(
    (e: React.MouseEvent, compId: string, pinId: string, px: number, py: number) => {
      e.stopPropagation();
      if (toolMode === 'delete') {
        setConfig((prev) => ({
          ...prev,
          wires: prev.wires.filter(
            (w) =>
              !((w.fromCompId === compId && w.fromPinId === pinId) ||
                (w.toCompId === compId && w.toPinId === pinId))
          ),
        }));
        return;
      }
      if (!pendingWire) {
        setToolMode('wire');
        setPendingWire({ compId, pinId, x: px, y: py });
      } else {
        if (pendingWire.compId === compId && pendingWire.pinId === pinId) {
          setPendingWire(null);
          return;
        }
        const newWire: CircuitWire = {
          id: `w_${Date.now().toString(36).slice(-5)}`,
          fromCompId: pendingWire.compId,
          fromPinId: pendingWire.pinId,
          toCompId: compId,
          toPinId: pinId,
          color: wireColor,
          protocolHint:
            pinId.includes('GND') || pendingWire.pinId.includes('GND')
              ? 'gnd'
              : pinId.includes('5V') || pinId.includes('3V') || pinId.includes('VCC')
                ? 'power'
                : 'gpio',
        };
        setConfig((prev) => ({ ...prev, wires: [...prev.wires, newWire] }));
        setPendingWire(null);
      }
    },
    [pendingWire, toolMode, wireColor]
  );

  const handleUploadReferenceImage = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRefImageUrl(reader.result);
        setShowRefOverlay(true);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }, []);

  const handleAutoBuildFromImage = useCallback(() => {
    if (!refImageUrl) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 160;
      c.height = 120;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const imgData = ctx.getImageData(0, 0, c.width, c.height);
      const drafted = buildCircuitDraftFromImagePixels(c.width, c.height, imgData.data, config.board);
      const nextComp = compileFirmwareSketch(drafted.code);
      setConfig(drafted);
      setCompiled(nextComp);
      setMcuState(createInitialMcuState(nextComp));
      onRequestRun?.();
    };
    img.src = refImageUrl;
  }, [config.board, onRequestRun, refImageUrl]);

  const applyPreset = useCallback((pid: CircuitPresetId) => {
    const pCfg = createCircuitPreset(pid);
    const cRes = compileFirmwareSketch(pCfg.code);
    setConfig(pCfg);
    setCompiled(cRes);
    setMcuState(createInitialMcuState(cRes));
    setPendingWire(null);
  }, []);

  const surfaceCls = isLight
    ? 'bg-slate-50 text-slate-900 border-slate-200'
    : 'bg-[#0b1220] text-slate-100 border-slate-800';
  const panelCls = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-[#101827] border-slate-800 text-slate-100';
  const btnCls = (active = false) =>
    `inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium border transition-colors whitespace-nowrap shrink-0 ${
      active
        ? 'bg-sky-600 border-sky-500 text-white'
        : isLight
          ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
          : 'bg-slate-900 border-slate-700 text-slate-200 hover:bg-slate-800'
    }`;

  const sensorPot = config.components.find((c) => c.type === 'potentiometer');
  const sensorUs = config.components.find((c) => c.type === 'ultrasonic');
  const sensorDht = config.components.find((c) => c.type === 'dht22');
  const sensorMpu = config.components.find((c) => c.type === 'mpu6050');
  const logicList = Object.values(mcuState.logicChannels).slice(0, 4);

  return (
    <div className={`w-full h-full flex flex-col overflow-hidden ${surfaceCls}`}>
      {/* Minimalist Top Bar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b ${
          isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#0d1524]'
        }`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={config.board}
            onChange={(e) => {
              const nextBoard = e.target.value as McuBoardType;
              setConfig((prev) => ({ ...prev, board: nextBoard }));
            }}
            className={`px-2 py-1 rounded text-[11px] font-medium border ${
              isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-slate-100'
            }`}
          >
            <option value="esp32">ESP32 DevKit</option>
            <option value="arduino_uno">Arduino Uno</option>
            <option value="stm32">STM32 BluePill</option>
          </select>

          <select
            value=""
            onChange={(e) => {
              if (e.target.value) applyPreset(e.target.value as CircuitPresetId);
            }}
            className={`px-2 py-1 rounded text-[11px] border ${
              isLight ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-900 border-slate-700 text-slate-200'
            }`}
          >
            <option value="">Mẫu mạch nhanh...</option>
            {CIRCUIT_PRESET_LIST.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setViewMode('schematic')} className={btnCls(viewMode === 'schematic')}>
              <Zap size={12} />
              <span>Sơ đồ</span>
            </button>
            <button type="button" onClick={() => setViewMode('thermal')} className={btnCls(viewMode === 'thermal')}>
              <Flame size={12} />
              <span>Nhiệt</span>
            </button>
            <button type="button" onClick={() => setViewMode('pcb_xray')} className={btnCls(viewMode === 'pcb_xray')}>
              <Layers size={12} />
              <span>PCB X-Ray</span>
            </button>
            <button type="button" onClick={() => setViewMode('enclosure')} className={btnCls(viewMode === 'enclosure')}>
              <Box size={12} />
              <span>Vỏ hộp</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => imgUploadRef.current?.click()}
            className={btnCls(showRefOverlay)}
            title="Tải ảnh bo mạch / sơ đồ để vẽ theo hình"
          >
            <ImageIcon size={12} />
            <span>Vẽ theo ảnh</span>
          </button>
          {refImageUrl && (
            <button
              type="button"
              onClick={handleAutoBuildFromImage}
              className="px-2 py-1 rounded text-[11px] font-medium bg-amber-600 hover:bg-amber-500 text-white whitespace-nowrap shrink-0"
            >
              Dựng từ ảnh
            </button>
          )}
          <input
            ref={imgUploadRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleUploadReferenceImage}
          />
          <button
            type="button"
            onClick={handleToggleChipCodeBox}
            className={btnCls(codeBoxOpen)}
            title="Mở / ẩn Code Box của chip"
            aria-expanded={codeBoxOpen}
          >
            <Code2 size={12} />
            <span>Code Box</span>
          </button>
          <button
            type="button"
            onClick={() => setConfig((prev) => ({ ...prev, components: [], wires: [] }))}
            className={btnCls(false)}
            title="Xóa trống bảng thiết kế"
          >
            <RotateCcw size={12} />
            <span>Trống</span>
          </button>
        </div>
      </div>

      {/* Main Workspace: Full Board by Default; Chip Click Opens Chip Code Box */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Design Board Stage */}
        <div
          className={`${
            codeBoxOpen ? 'lg:col-span-7 border-b lg:border-b-0 lg:border-r border-slate-800/60' : 'lg:col-span-12'
          } flex flex-col min-h-0`}
        >
          {/* Board Tooling Strip */}
          <div
            className={`flex flex-wrap items-center justify-between gap-1.5 px-3 py-1 border-b ${
              isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-[#0d1524]'
            }`}
          >
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => { setToolMode('interact'); setPendingWire(null); }} className={btnCls(toolMode === 'interact')}>
                <Hand size={11} />
                <span>Tương tác</span>
              </button>
              <button type="button" onClick={() => setToolMode('wire')} className={btnCls(toolMode === 'wire')}>
                <Zap size={11} />
                <span>Nối dây</span>
              </button>
              <button type="button" onClick={() => { setToolMode('move'); setPendingWire(null); }} className={btnCls(toolMode === 'move')}>
                <Move size={11} />
                <span>Di chuyển</span>
              </button>
              <button type="button" onClick={() => { setToolMode('delete'); setPendingWire(null); }} className={btnCls(toolMode === 'delete')}>
                <Trash2 size={11} />
                <span>Xóa</span>
              </button>
              {toolMode === 'wire' && (
                <input
                  type="color"
                  value={wireColor}
                  onChange={(e) => setWireColor(e.target.value)}
                  className="w-6 h-6 rounded border border-slate-700 bg-transparent cursor-pointer"
                  title="Màu dây dẫn"
                />
              )}
            </div>

            <div className="flex items-center gap-1">
              <select
                value={newCompType}
                onChange={(e) => setNewCompType(e.target.value as CircuitComponentType)}
                className={`px-1.5 py-0.5 rounded text-[11px] border ${
                  isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-900 border-slate-700 text-slate-100'
                }`}
              >
                {CIRCUIT_COMPONENT_CATALOG.map((item) => (
                  <option key={item.type} value={item.type}>
                    {item.label}
                  </option>
                ))}
              </select>
              <button type="button" onClick={handleAddComponent} className={btnCls(false)}>
                <Plus size={11} />
                <span>Thêm</span>
              </button>
              {refImageUrl && (
                <label className="inline-flex items-center gap-1 text-[10px] opacity-80 ml-1">
                  <input
                    type="checkbox"
                    checked={showRefOverlay}
                    onChange={(e) => setShowRefOverlay(e.target.checked)}
                  />
                  <span>Nền ảnh</span>
                  <input
                    type="range"
                    min={0.1}
                    max={0.85}
                    step={0.05}
                    value={refOpacity}
                    onChange={(e) => setRefOpacity(Number(e.target.value))}
                    className="w-12 accent-sky-500"
                  />
                </label>
              )}
              <div className="flex items-center gap-0.5 ml-1 pl-1.5 border-l border-slate-700/50">
                <button
                  type="button"
                  onClick={() => handleZoomBy(0.8)}
                  className={btnCls(false)}
                  title="Thu nhỏ mạch"
                  aria-label="Thu nhỏ mạch"
                >
                  <ZoomOut size={11} />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  className={btnCls(boardZoom !== 1 || boardPan.x !== 0 || boardPan.y !== 0)}
                  title="Đặt lại thu phóng 100%"
                  aria-label="Đặt lại thu phóng"
                >
                  <span className="font-mono tabular-nums text-[10px]">{Math.round(boardZoom * 100)}%</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleZoomBy(1.25)}
                  className={btnCls(false)}
                  title="Phóng to mạch"
                  aria-label="Phóng to mạch"
                >
                  <ZoomIn size={11} />
                </button>
              </div>
            </div>
          </div>

          {/* Interactive SVG Schematic / PCB / Thermal / Enclosure Board */}
          <div
            className="relative flex-1 min-h-[220px] overflow-hidden select-none"
            onWheel={handleBoardWheel}
          >
            <svg
              ref={svgRef}
              viewBox={`${viewBoxSpec.vbX.toFixed(1)} ${viewBoxSpec.vbY.toFixed(1)} ${viewBoxSpec.vbW.toFixed(1)} ${viewBoxSpec.vbH.toFixed(1)}`}
              className={`w-full h-full block ${panDragState ? 'cursor-grabbing' : 'cursor-grab'} ${
                viewMode === 'pcb_xray'
                  ? 'bg-[#071912]'
                  : isLight
                    ? 'bg-[#f8fafc]'
                    : 'bg-[#070b14]'
              }`}
              onPointerDown={(e) => {
                if (toolMode === 'interact' && !dragCompState) {
                  setPanDragState({
                    startX: e.clientX,
                    startY: e.clientY,
                    origPanX: boardPan.x,
                    origPanY: boardPan.y,
                    moved: false,
                  });
                }
              }}
              onPointerMove={(e) => {
                const pt = toSvgCoords(e.clientX, e.clientY);
                if (pendingWire) setCursorBoardPt(pt);
                if (dragCompState) {
                  setConfig((prev) => ({
                    ...prev,
                    components: prev.components.map((c) =>
                      c.id === dragCompState.id
                        ? {
                            ...c,
                            x: Math.max(40, Math.min(635, pt.x - dragCompState.offX)),
                            y: Math.max(40, Math.min(370, pt.y - dragCompState.offY)),
                          }
                        : c
                    ),
                  }));
                } else if (panDragState) {
                  const dxPx = e.clientX - panDragState.startX;
                  const dyPx = e.clientY - panDragState.startY;
                  const moved = panDragState.moved || Math.hypot(dxPx, dyPx) > 3;
                  if (moved) {
                    const rect = svgRef.current?.getBoundingClientRect();
                    const scaleX = viewBoxSpec.vbW / Math.max(1, rect?.width || 680);
                    const scaleY = viewBoxSpec.vbH / Math.max(1, rect?.height || 410);
                    setPanDragState((prev) => (prev ? { ...prev, moved: true } : prev));
                    setBoardPan({
                      x: Math.max(-320, Math.min(320, panDragState.origPanX - dxPx * scaleX)),
                      y: Math.max(-220, Math.min(220, panDragState.origPanY - dyPx * scaleY)),
                    });
                  }
                }
              }}
              onPointerUp={() => {
                setDragCompState(null);
                setPanDragState(null);
              }}
              onPointerLeave={() => {
                setDragCompState(null);
                setPanDragState(null);
              }}
              onClick={() => {
                if (pendingWire) setPendingWire(null);
              }}
            >
              <defs>
                <pattern id="edaGrid" width="20" height="20" patternUnits="userSpaceOnUse">
                  <path
                    d="M 20 0 L 0 0 0 20"
                    fill="none"
                    stroke={viewMode === 'pcb_xray' ? '#0f3d2e' : isLight ? '#e2e8f0' : '#131d31'}
                    strokeWidth="1"
                  />
                </pattern>
              </defs>
              <rect x="-400" y="-300" width="1480" height="1010" fill="url(#edaGrid)" />

              {/* Optional Reference Image Underlay ("Vẽ theo hình cho sẵn") */}
              {showRefOverlay && refImageUrl && (
                <image
                  href={refImageUrl}
                  x="20"
                  y="15"
                  width="640"
                  height="380"
                  preserveAspectRatio="xMidYMid meet"
                  opacity={refOpacity}
                />
              )}

              {/* Enclosure Fit Overlay */}
              {viewMode === 'enclosure' && (
                <g>
                  <rect
                    x={MCU_CENTER_X - boardSpec.width / 2 - 22}
                    y={52}
                    width={Math.max(220, pcbData.enclosure.boxWidth)}
                    height={Math.max(250, pcbData.enclosure.boxHeight)}
                    rx="10"
                    fill="rgba(56, 189, 248, 0.06)"
                    stroke={pcbData.enclosure.fits ? '#22c55e' : '#ef4444'}
                    strokeWidth="2"
                    strokeDasharray="6 4"
                  />
                  <text
                    x={MCU_CENTER_X - boardSpec.width / 2 - 14}
                    y="44"
                    fill={pcbData.enclosure.fits ? '#22c55e' : '#ef4444'}
                    fontSize="11"
                    fontFamily="monospace"
                  >
                    Vỏ hộp: {pcbData.enclosure.boxWidth}×{pcbData.enclosure.boxHeight} · Hmax {pcbData.enclosure.maxComponentHeightMm}mm/{pcbData.enclosure.boxDepthMm}mm ·{' '}
                    {pcbData.enclosure.fits ? 'KHỚP VỎ' : 'CẤN LINH KIỆN'}
                  </text>
                </g>
              )}

              {/* PCB X-Ray Copper Traces */}
              {viewMode === 'pcb_xray' &&
                pcbData.traces.map((tr) => (
                  <polyline
                    key={tr.wireId}
                    fill="none"
                    stroke={tr.color}
                    strokeWidth={tr.widthMm * 5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    opacity={0.78}
                    points={tr.points.map((p) => `${p.x},${p.y}`).join(' ')}
                  />
                ))}

              {/* Schematic / Interactive Wires */}
              {viewMode !== 'pcb_xray' &&
                config.wires.map((w) => {
                  const a = getPinAbsolutePos(w.fromCompId, w.fromPinId, config.board, config.components);
                  const b = getPinAbsolutePos(w.toCompId, w.toPinId, config.board, config.components);
                  if (!a || !b) return null;
                  const midX = (a.x + b.x) / 2;
                  const pathD = `M ${a.x} ${a.y} C ${midX} ${a.y}, ${midX} ${b.y}, ${b.x} ${b.y}`;
                  const vPin = electrical.pinVoltages[`${w.fromCompId}::${w.fromPinId}`] || 0;
                  const activeWave = vPin > 0.5;
                  return (
                    <g
                      key={w.id}
                      className={toolMode === 'delete' ? 'cursor-pointer' : ''}
                      onClick={(e) => {
                        if (toolMode === 'delete') {
                          e.stopPropagation();
                          setConfig((prev) => ({
                            ...prev,
                            wires: prev.wires.filter((item) => item.id !== w.id),
                          }));
                        }
                      }}
                    >
                      <path d={pathD} fill="none" stroke="transparent" strokeWidth="10" />
                      <path
                        d={pathD}
                        fill="none"
                        stroke={w.color}
                        strokeWidth={activeWave ? 2.8 : 2}
                        opacity={0.9}
                      />
                      {activeWave && (
                        <path
                          d={pathD}
                          fill="none"
                          stroke="#ffffff"
                          strokeWidth="1.4"
                          strokeDasharray="4 8"
                          opacity={0.65}
                        />
                      )}
                    </g>
                  );
                })}

              {/* Rubber-band Pending Wire */}
              {pendingWire && cursorBoardPt && (
                <line
                  x1={pendingWire.x}
                  y1={pendingWire.y}
                  x2={cursorBoardPt.x}
                  y2={cursorBoardPt.y}
                  stroke={wireColor}
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
              )}

              {/* Main MCU Board (ESP32 / Arduino Uno / STM32) */}
              <g>
                <g
                  data-testid="mcu-chip-trigger"
                  role="button"
                  tabIndex={0}
                  aria-label="Mở Code Box của chip"
                  aria-expanded={codeBoxOpen}
                  className="cursor-pointer"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggleChipCodeBox();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleChipCodeBox();
                    }
                  }}
                >
                  <title>Click vào chip để mở / ẩn Code Box</title>
                  <rect
                    x={MCU_CENTER_X - boardSpec.width / 2}
                    y={MCU_CENTER_Y - boardSpec.height / 2}
                    width={boardSpec.width}
                    height={boardSpec.height}
                    rx="8"
                    fill={
                      viewMode === 'pcb_xray'
                        ? 'rgba(15, 23, 42, 0.45)'
                        : config.board === 'arduino_uno'
                          ? '#0c4a6e'
                          : config.board === 'stm32'
                            ? '#1e3a8a'
                            : '#18181b'
                    }
                    stroke={
                      viewMode === 'thermal'
                        ? thermalColorHex(electrical.maxTempC)
                        : codeBoxOpen
                          ? '#38bdf8'
                          : '#475569'
                    }
                    strokeWidth={viewMode === 'thermal' ? 3 : codeBoxOpen ? 2.2 : 1.5}
                  />
                  {/* USB Port on top */}
                  <rect
                    x={MCU_CENTER_X - 18}
                    y={MCU_CENTER_Y - boardSpec.height / 2 - 4}
                    width="36"
                    height="16"
                    rx="2"
                    fill="#94a3b8"
                  />
                  {/* MCU Silicon Die */}
                  <rect
                    x={MCU_CENTER_X - 24}
                    y={MCU_CENTER_Y - 26}
                    width="48"
                    height="48"
                    rx="4"
                    fill="#090d16"
                    stroke={codeBoxOpen ? '#38bdf8' : '#334155'}
                    strokeWidth={codeBoxOpen ? 1.8 : 1}
                  />
                  <text
                    x={MCU_CENTER_X}
                    y={MCU_CENTER_Y - 2}
                    textAnchor="middle"
                    fill="#e2e8f0"
                    fontSize="11"
                    fontWeight="600"
                    fontFamily="monospace"
                  >
                    {boardSpec.shortName}
                  </text>
                  <text
                    x={MCU_CENTER_X}
                    y={MCU_CENTER_Y + 13}
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="9"
                    fontFamily="monospace"
                  >
                    {boardSpec.logicVoltage}V Logic
                  </text>
                  <text
                    x={MCU_CENTER_X}
                    y={MCU_CENTER_Y + 34}
                    textAnchor="middle"
                    fill="#38bdf8"
                    fontSize="8"
                    fontFamily="monospace"
                  >
                    {codeBoxOpen ? 'Đang mở Code' : 'Click xem Code'}
                  </text>
                </g>

                {/* Thermal Hotspot Glow on MCU */}
                {viewMode === 'thermal' && (
                  <circle
                    cx={MCU_CENTER_X}
                    cy={MCU_CENTER_Y}
                    r="42"
                    fill={thermalColorHex(electrical.maxTempC)}
                    opacity={0.28}
                  />
                )}

                {/* Board Pins */}
                {boardSpec.pins.map((p) => {
                  const px = MCU_CENTER_X + p.dx;
                  const py = MCU_CENTER_Y + p.dy;
                  const vNow = electrical.pinVoltages[`mcu::${p.id}`] ?? 0;
                  const isHigh = p.gpioNum !== undefined ? (mcuState.gpioOut[p.gpioNum] ?? 0) > 0.2 : vNow > 0.5;
                  const isLeft = p.dx < 0;
                  const pinCol =
                    p.role === 'gnd'
                      ? '#64748b'
                      : p.role === 'vcc5v' || p.role === 'vcc3v3'
                        ? '#ef4444'
                        : isHigh
                          ? '#22c55e'
                          : '#eab308';
                  return (
                    <g
                      key={p.id}
                      className="cursor-pointer"
                      onClick={(e) => handlePinClick(e, 'mcu', p.id, px, py)}
                    >
                      <circle cx={px} cy={py} r="5.5" fill={pinCol} stroke="#0f172a" strokeWidth="1.5" />
                      <text
                        x={isLeft ? px + 9 : px - 9}
                        y={py + 3}
                        textAnchor={isLeft ? 'start' : 'end'}
                        fill="#cbd5e1"
                        fontSize="8.5"
                        fontFamily="monospace"
                      >
                        {p.label}
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* Placed Components */}
              {config.components.map((comp) => {
                const metrics = electrical.componentMetrics[comp.id];
                const pins = getComponentPins(comp);
                const compTemp = metrics?.tempC ?? 25;
                const active = (metrics?.activeLevel01 ?? 0) > 0.05;
                return (
                  <g
                    key={comp.id}
                    className={toolMode === 'delete' ? 'cursor-pointer' : 'cursor-grab'}
                    onPointerDown={(e) => {
                      if (toolMode === 'delete') {
                        e.stopPropagation();
                        setConfig((prev) => ({
                          ...prev,
                          components: prev.components.filter((c) => c.id !== comp.id),
                          wires: prev.wires.filter((w) => w.fromCompId !== comp.id && w.toCompId !== comp.id),
                        }));
                        return;
                      }
                      if (toolMode === 'interact' && comp.type === 'button') {
                        e.stopPropagation();
                        setConfig((prev) => ({
                          ...prev,
                          components: prev.components.map((c) =>
                            c.id === comp.id ? { ...c, pressed: !c.pressed } : c
                          ),
                        }));
                        return;
                      }
                      if (toolMode === 'move' || toolMode === 'interact') {
                        e.stopPropagation();
                        const pt = toSvgCoords(e.clientX, e.clientY);
                        setDragCompState({ id: comp.id, offX: pt.x - comp.x, offY: pt.y - comp.y });
                      }
                    }}
                  >
                    {/* Component Thermal Bubble */}
                    {viewMode === 'thermal' && (
                      <g>
                        <circle
                          cx={comp.x}
                          cy={comp.y}
                          r="32"
                          fill={thermalColorHex(compTemp)}
                          opacity={0.32}
                        />
                        <text
                          x={comp.x}
                          y={comp.y - 28}
                          textAnchor="middle"
                          fill={thermalColorHex(compTemp)}
                          fontSize="9"
                          fontFamily="monospace"
                          fontWeight="600"
                        >
                          {compTemp.toFixed(1)}°C
                        </text>
                      </g>
                    )}

                    {/* Visual Body per Component Type */}
                    {comp.type === 'led' && (
                      <g>
                        {active && (
                          <circle
                            cx={comp.x}
                            cy={comp.y - 6}
                            r={16 + (metrics?.activeLevel01 ?? 0) * 10}
                            fill={comp.color || '#22c55e'}
                            opacity={0.32}
                          />
                        )}
                        <rect
                          x={comp.x - 16}
                          y={comp.y - 20}
                          width="32"
                          height="28"
                          rx="12"
                          fill={active ? comp.color || '#22c55e' : '#334155'}
                          stroke="#94a3b8"
                          strokeWidth="1.5"
                        />
                      </g>
                    )}

                    {comp.type === 'resistor' && (
                      <g>
                        <line x1={comp.x - 32} y1={comp.y} x2={comp.x + 32} y2={comp.y} stroke="#94a3b8" strokeWidth="2.5" />
                        <rect x={comp.x - 20} y={comp.y - 9} width="40" height="18" rx="4" fill="#d6b384" stroke="#78350f" />
                        <rect x={comp.x - 12} y={comp.y - 9} width="4" height="18" fill="#ef4444" />
                        <rect x={comp.x - 2} y={comp.y - 9} width="4" height="18" fill="#ef4444" />
                        <rect x={comp.x + 8} y={comp.y - 9} width="4" height="18" fill="#78350f" />
                      </g>
                    )}

                    {comp.type === 'servo' && (
                      <g>
                        <rect x={comp.x - 30} y={comp.y - 20} width="60" height="38" rx="4" fill="#1d4ed8" stroke="#60a5fa" />
                        <circle cx={comp.x} cy={comp.y - 3} r="10" fill="#e2e8f0" />
                        <line
                          x1={comp.x}
                          y1={comp.y - 3}
                          x2={comp.x + Math.cos(((mcuState.servoAngleDeg - 90) * Math.PI) / 180) * 24}
                          y2={comp.y - 3 + Math.sin(((mcuState.servoAngleDeg - 90) * Math.PI) / 180) * 24}
                          stroke="#f8fafc"
                          strokeWidth="4"
                          strokeLinecap="round"
                        />
                      </g>
                    )}

                    {comp.type === 'button' && (
                      <g>
                        <rect x={comp.x - 20} y={comp.y - 16} width="40" height="32" rx="4" fill="#1e293b" stroke="#64748b" />
                        <circle
                          cx={comp.x}
                          cy={comp.y}
                          r="9"
                          fill={comp.pressed ? '#22c55e' : '#ef4444'}
                          stroke="#e2e8f0"
                        />
                      </g>
                    )}

                    {comp.type === 'ws2812' && (
                      <g data-testid="hardware-ws2812">
                        <rect x={comp.x - 42} y={comp.y - 12} width="84" height="24" rx="4" fill="#111827" stroke="#475569" strokeWidth="1.3" />
                        {[0, 1, 2, 3, 4, 5].map((idx) => {
                          const stripCols = ['#38bdf8', '#60a5fa', '#818cf8', '#a855f7', '#d8b4fe', '#f8fafc'];
                          const col = stripCols[idx];
                          return (
                            <g key={idx}>
                              <rect
                                x={comp.x - 36 + idx * 12.5}
                                y={comp.y - 6}
                                width="9"
                                height="12"
                                rx="2"
                                fill={active ? col : '#334155'}
                                opacity={active ? 0.65 + (metrics?.activeLevel01 ?? 0.5) * 0.35 : 0.85}
                              />
                              {active && (
                                <circle
                                  cx={comp.x - 31.5 + idx * 12.5}
                                  cy={comp.y}
                                  r="6"
                                  fill={col}
                                  opacity={0.28}
                                />
                              )}
                            </g>
                          );
                        })}
                      </g>
                    )}

                    {comp.type === 'oled' && (
                      <g data-testid="hardware-oled">
                        <rect x={comp.x - 40} y={comp.y - 22} width="80" height="44" rx="4" fill="#0f2942" stroke="#38bdf8" strokeWidth="1.3" />
                        <rect x={comp.x - 34} y={comp.y - 16} width="68" height="30" rx="2" fill="#020617" stroke="#1e293b" />
                        {active ? (
                          <g>
                            <polyline
                              fill="none"
                              stroke="#38bdf8"
                              strokeWidth="1.3"
                              points={`${comp.x - 28},${comp.y + 3} ${comp.x - 16},${comp.y - 5} ${comp.x - 4},${comp.y + 1} ${comp.x + 8},${comp.y - 7} ${comp.x + 20},${comp.y - 1} ${comp.x + 28},${comp.y - 4}`}
                            />
                            <text x={comp.x} y={comp.y + 11} textAnchor="middle" fill="#93c5fd" fontSize="6.5" fontFamily="monospace">
                              OLED 128x64
                            </text>
                          </g>
                        ) : (
                          <text x={comp.x} y={comp.y + 2} textAnchor="middle" fill="#475569" fontSize="7" fontFamily="monospace">
                            OLED I2C
                          </text>
                        )}
                      </g>
                    )}

                    {comp.type === 'ultrasonic' && (
                      <g data-testid="hardware-ultrasonic">
                        <rect x={comp.x - 40} y={comp.y - 19} width="80" height="38" rx="4" fill="#0c4a6e" stroke="#38bdf8" strokeWidth="1.3" />
                        <circle cx={comp.x - 18} cy={comp.y - 1} r="11" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
                        <circle cx={comp.x - 18} cy={comp.y - 1} r="5" fill="#0f172a" />
                        <circle cx={comp.x + 18} cy={comp.y - 1} r="11" fill="#cbd5e1" stroke="#334155" strokeWidth="1.5" />
                        <circle cx={comp.x + 18} cy={comp.y - 1} r="5" fill="#0f172a" />
                      </g>
                    )}

                    {comp.type === 'dht22' && (
                      <g data-testid="hardware-dht22">
                        <rect x={comp.x - 28} y={comp.y - 20} width="56" height="40" rx="4" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="1.3" />
                        <rect x={comp.x - 18} y={comp.y - 13} width="36" height="22" rx="2" fill="#cbd5e1" />
                        <line x1={comp.x - 14} y1={comp.y - 6} x2={comp.x + 14} y2={comp.y - 6} stroke="#64748b" strokeWidth="1.2" />
                        <line x1={comp.x - 14} y1={comp.y} x2={comp.x + 14} y2={comp.y} stroke="#64748b" strokeWidth="1.2" />
                        <line x1={comp.x - 14} y1={comp.y + 6} x2={comp.x + 14} y2={comp.y + 6} stroke="#64748b" strokeWidth="1.2" />
                      </g>
                    )}

                    {comp.type === 'potentiometer' && (
                      <g>
                        <rect x={comp.x - 26} y={comp.y - 20} width="52" height="38" rx="4" fill="#1e293b" stroke="#64748b" strokeWidth="1.3" />
                        <circle cx={comp.x} cy={comp.y - 2} r="13" fill="#0f172a" stroke="#94a3b8" strokeWidth="1.5" />
                        <line
                          x1={comp.x}
                          y1={comp.y - 2}
                          x2={comp.x + Math.cos((((comp.value01 ?? 0.5) * 260 - 220) * Math.PI) / 180) * 10}
                          y2={comp.y - 2 + Math.sin((((comp.value01 ?? 0.5) * 260 - 220) * Math.PI) / 180) * 10}
                          stroke="#38bdf8"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                      </g>
                    )}

                    {comp.type === 'buzzer' && (
                      <g>
                        <circle cx={comp.x} cy={comp.y - 1} r="18" fill="#111827" stroke={active ? '#f59e0b' : '#475569'} strokeWidth="1.6" />
                        <circle cx={comp.x} cy={comp.y - 1} r="5" fill={active ? '#f59e0b' : '#334155'} />
                      </g>
                    )}

                    {comp.type === 'module' && (
                      <g data-testid="hardware-module">
                        <rect x={comp.x - 38} y={comp.y - 20} width="76" height="40" rx="5" fill="#0f1f38" stroke={active ? '#38bdf8' : '#475569'} strokeWidth="1.5" />
                        <rect x={comp.x - 14} y={comp.y - 10} width="28" height="18" rx="2" fill="#090d16" stroke="#64748b" />
                        <circle cx={comp.x + 26} cy={comp.y - 10} r="2.8" fill={active ? '#22c55e' : '#475569'} />
                        <text x={comp.x} y={comp.y + 2} textAnchor="middle" fill="#cbd5e1" fontSize="6.5" fontFamily="monospace">
                          MOD
                        </text>
                      </g>
                    )}

                    {comp.type !== 'led' &&
                      comp.type !== 'resistor' &&
                      comp.type !== 'servo' &&
                      comp.type !== 'button' &&
                      comp.type !== 'ws2812' &&
                      comp.type !== 'oled' &&
                      comp.type !== 'ultrasonic' &&
                      comp.type !== 'dht22' &&
                      comp.type !== 'potentiometer' &&
                      comp.type !== 'buzzer' &&
                      comp.type !== 'module' && (
                      <rect
                        x={comp.x - 38}
                        y={comp.y - 20}
                        width="76"
                        height="40"
                        rx="5"
                        fill="#0f172a"
                        stroke={active ? '#38bdf8' : '#475569'}
                        strokeWidth="1.5"
                      />
                    )}

                    <text
                      x={comp.x}
                      y={comp.y - 24}
                      textAnchor="middle"
                      fill={isLight ? '#0f172a' : '#e2e8f0'}
                      fontSize="9.5"
                      fontFamily="monospace"
                    >
                      {comp.label}
                    </text>

                    {/* Component Pins */}
                    {pins.map((p) => {
                      const px = comp.x + p.dx;
                      const py = comp.y + p.dy;
                      return (
                        <g
                          key={p.id}
                          className="cursor-pointer"
                          onClick={(e) => handlePinClick(e, comp.id, p.id, px, py)}
                        >
                          <circle cx={px} cy={py} r="4.8" fill="#fbbf24" stroke="#0f172a" strokeWidth="1.2" />
                          <text
                            x={px}
                            y={py + 13}
                            textAnchor="middle"
                            fill="#94a3b8"
                            fontSize="7.5"
                            fontFamily="monospace"
                          >
                            {p.label}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })}

              {/* Short Circuit / Pinout Fault Smoke Callouts */}
              {electrical.faults.map((flt) => (
                <g key={flt.id}>
                  <circle cx={flt.x} cy={flt.y} r="13" fill="rgba(239, 68, 68, 0.35)" stroke="#ef4444" strokeWidth="1.5" />
                  <circle cx={flt.x - 4} cy={flt.y - 16} r="7" fill="rgba(148, 163, 184, 0.45)" />
                  <circle cx={flt.x + 5} cy={flt.y - 24} r="5" fill="rgba(148, 163, 184, 0.3)" />
                </g>
              ))}
            </svg>
          </div>

          {/* Virtual Sensor Sliders + Live Logic Analyzer Strip */}
          {(sensorUs || sensorDht || sensorPot || sensorMpu || logicList.length > 0) && (
            <div
              className={`px-3 py-1.5 border-t space-y-1.5 ${
                isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#0d1524]'
              }`}
            >
              {(sensorUs || sensorDht || sensorPot || sensorMpu) && (
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  {sensorUs && (
                    <label className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <span>Siêu âm: {sensorUs.distanceCm ?? 40} cm</span>
                      <input
                        type="range"
                        min={2}
                        max={200}
                        value={sensorUs.distanceCm ?? 40}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            components: prev.components.map((c) =>
                              c.id === sensorUs.id ? { ...c, distanceCm: Number(e.target.value) } : c
                            ),
                          }))
                        }
                        className="w-20 accent-sky-500"
                      />
                    </label>
                  )}
                  {sensorDht && (
                    <label className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <span>DHT22: {sensorDht.tempC ?? 27}°C</span>
                      <input
                        type="range"
                        min={0}
                        max={65}
                        value={sensorDht.tempC ?? 27}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            components: prev.components.map((c) =>
                              c.id === sensorDht.id ? { ...c, tempC: Number(e.target.value) } : c
                            ),
                          }))
                        }
                        className="w-20 accent-amber-500"
                      />
                    </label>
                  )}
                  {sensorPot && (
                    <label className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <span>Chiết áp: {Math.round((sensorPot.value01 ?? 0.5) * 100)}%</span>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.02}
                        value={sensorPot.value01 ?? 0.5}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            components: prev.components.map((c) =>
                              c.id === sensorPot.id ? { ...c, value01: Number(e.target.value) } : c
                            ),
                          }))
                        }
                        className="w-20 accent-emerald-500"
                      />
                    </label>
                  )}
                  {sensorMpu && (
                    <label className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                      <span>Góc IMU: {sensorMpu.tiltDeg ?? 0}°</span>
                      <input
                        type="range"
                        min={-90}
                        max={90}
                        value={sensorMpu.tiltDeg ?? 0}
                        onChange={(e) =>
                          setConfig((prev) => ({
                            ...prev,
                            components: prev.components.map((c) =>
                              c.id === sensorMpu.id ? { ...c, tiltDeg: Number(e.target.value) } : c
                            ),
                          }))
                        }
                        className="w-20 accent-sky-500"
                      />
                    </label>
                  )}
                </div>
              )}

              {logicList.length > 0 && (
                <div className="grid grid-cols-2 gap-1.5">
                  {logicList.map((ch) => (
                    <div
                      key={ch.id}
                      className={`flex items-center gap-2 px-2 py-0.5 rounded border text-[10px] font-mono ${
                        isLight ? 'border-slate-200 bg-slate-50' : 'border-slate-800 bg-black/30'
                      }`}
                    >
                      <span className="w-16 truncate" style={{ color: ch.color }}>
                        {ch.label}
                      </span>
                      <svg viewBox="0 0 144 20" className="flex-1 h-4">
                        <polyline
                          fill="none"
                          stroke={ch.color}
                          strokeWidth="1.5"
                          points={ch.samples
                            .map((v, idx) => `${idx * 3},${17 - (v / 5.5) * 14}`)
                            .join(' ')}
                        />
                      </svg>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Code Box + SPICE & Pinout Diagnostics Deck (opens when clicking MCU chip or Code Box button) */}
        {codeBoxOpen && (
          <div data-testid="chip-code-box" className={`lg:col-span-5 flex flex-col min-h-0 ${panelCls}`}>
            <div
              className={`flex items-center justify-between gap-2 px-3 py-1.5 border-b ${
                isLight ? 'border-slate-200' : 'border-slate-800'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold min-w-0">
                <Cpu size={14} className="shrink-0 text-sky-400" />
                <span className="truncate">
                  {boardSpec.shortName} · Code Box ({compiled.language === 'micropython' ? 'MicroPython' : 'C++ / Arduino'})
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleCompileAndFlash}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-medium whitespace-nowrap shrink-0"
                >
                  <Play size={11} />
                  <span>Biên dịch & Nạp</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCodeBoxOpen(false)}
                  aria-label="Đóng Code Box"
                  title="Đóng Code Box"
                  className={btnCls(false)}
                >
                  <X size={12} />
                </button>
              </div>
            </div>

            <textarea
              ref={codeTextareaRef}
              value={config.code}
              onChange={(e) => setConfig((prev) => ({ ...prev, code: e.target.value }))}
              spellCheck={false}
              className={`flex-1 min-h-[150px] w-full p-2.5 font-mono text-[11px] leading-relaxed resize-none focus:outline-none ${
                isLight ? 'bg-slate-50 text-slate-900' : 'bg-[#090e18] text-slate-100'
              }`}
            />

            {/* Diagnostics, Faults & Serial Monitor */}
            <div
              className={`px-3 py-2 border-t space-y-1.5 max-h-[145px] overflow-y-auto text-[11px] ${
                isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-[#0d1524]'
              }`}
            >
              <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[10px] opacity-85">
                <span>Dòng: {electrical.totalCurrentMa} mA</span>
                <span>·</span>
                <span>Công suất: {electrical.totalPowerMw} mW</span>
                <span>·</span>
                <span>Tmax: {electrical.maxTempC}°C</span>
                <span>·</span>
                <span>Stack: {mcuState.stackDepthEstimate} B</span>
              </div>

              {!compiled.ok &&
                compiled.errors.map((err, i) => (
                  <div key={i} className="flex items-center gap-1.5 text-rose-500 font-medium">
                    <AlertTriangle size={12} className="shrink-0" />
                    <span>Lỗi biên dịch: {err}</span>
                  </div>
                ))}

              {compiled.warnings.map((w, i) => (
                <div key={i} className="flex items-center gap-1.5 text-amber-500">
                  <AlertTriangle size={12} className="shrink-0" />
                  <span>{w}</span>
                </div>
              ))}

              {electrical.faults.map((f) => (
                <div
                  key={f.id}
                  className={`flex items-center gap-1.5 font-medium ${
                    f.severity === 'critical' ? 'text-rose-500' : 'text-amber-500'
                  }`}
                >
                  <AlertTriangle size={12} className="shrink-0" />
                  <span>{f.message}</span>
                </div>
              ))}

              {viewMode === 'enclosure' &&
                pcbData.enclosure.issues.map((iss, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 text-amber-500">
                    <AlertTriangle size={12} className="shrink-0" />
                    <span>{iss}</span>
                  </div>
                ))}

              {mcuState.serialLogs.length > 0 && (
                <div
                  className={`p-1.5 rounded border font-mono text-[10px] space-y-0.5 ${
                    isLight ? 'border-slate-200 bg-slate-50 text-slate-700' : 'border-slate-800 bg-black/40 text-emerald-300'
                  }`}
                >
                  {mcuState.serialLogs.slice(-4).map((line, i) => (
                    <div key={i} className="truncate">
                      {line}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
