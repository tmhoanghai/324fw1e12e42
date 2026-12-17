import React, { useEffect, useRef } from 'react';

interface RainColumn {
  x: number;
  y: number;
  speed: number;
  fontSize: number;
  rowStep: number;
  tailLength: number;
  depth: 0 | 1 | 2;
  bits: string[];
  brightHead: boolean;
  delayRemaining: number;
}

export const MatrixRain: React.FC<{ active?: boolean; lite?: boolean }> = ({
  active = true,
  lite = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const randomBit = () => (Math.random() < 0.5 ? '0' : '1');

    // Phase 1: Full-width opening binary curtain runs completely past bottom edge first
    const curtainFontSize = lite ? 16 : 14;
    const curtainColStep = curtainFontSize * 0.92;
    const curtainRowStep = curtainFontSize * 1.12;
    const curtainRows = lite ? 16 : 20;
    let curtainY = curtainRowStep;
    const curtainSpeed = lite ? 740 : 900;
    let curtainCols = 1;
    let curtainMatrix: string[][] = [];
    let curtainDone = false;

    // Phase 2: Randomized multi-depth fast Matrix binary streams with subtle glow (bits stay fixed during fall)
    let streams: RainColumn[] = [];

    const speedRangeForDepth = (depth: 0 | 1 | 2): [number, number] => {
      if (depth === 0) return [320, 170];
      if (depth === 1) return [470, 240];
      return [620, 280];
    };

    const randomX = (fontSize: number) => {
      const slot = Math.max(8, fontSize * 0.95);
      const maxSlots = Math.max(1, Math.floor(width / slot));
      return Math.floor(Math.random() * maxSlots) * slot;
    };

    const resetStreamOffscreen = (stream: RainColumn, initial = false) => {
      const tailLength =
        stream.depth === 0
          ? 8 + Math.floor(Math.random() * 14)
          : stream.depth === 1
          ? 10 + Math.floor(Math.random() * 18)
          : 12 + Math.floor(Math.random() * 20);
      const [base, jitter] = speedRangeForDepth(stream.depth);
      const scale = lite ? 0.88 : 1;

      stream.tailLength = tailLength;
      stream.x = randomX(stream.fontSize);
      stream.y = -stream.rowStep * (1 + Math.random() * 4);
      stream.speed = scale * (base + Math.random() * jitter);
      stream.bits = Array.from({ length: tailLength }, randomBit);
      stream.brightHead = stream.depth === 2 || Math.random() < 0.45;
      stream.delayRemaining = initial ? Math.random() * 1.45 : Math.random() * 0.95;
    };

    const createStream = (depth: 0 | 1 | 2): RainColumn => {
      const fontSize =
        depth === 0 ? (lite ? 12 : 11) : depth === 1 ? (lite ? 16 : 14) : lite ? 18 : 17;
      const col: RainColumn = {
        x: randomX(fontSize),
        y: -fontSize,
        speed: 450,
        fontSize,
        rowStep: fontSize * 1.14,
        tailLength: 14,
        depth,
        bits: [],
        brightHead: false,
        delayRemaining: 0,
      };
      resetStreamOffscreen(col, true);
      return col;
    };

    const initGrid = () => {
      curtainCols = Math.max(1, Math.ceil(width / curtainColStep));
      curtainMatrix = Array.from({ length: curtainCols }, () =>
        Array.from({ length: curtainRows }, randomBit)
      );

      const totalCols = Math.max(12, Math.floor(width / 15));
      const nextStreams: RainColumn[] = [];

      const farCount = Math.round(totalCols * (lite ? 0.35 : 0.65));
      const midCount = Math.round(totalCols * (lite ? 0.65 : 0.95));
      const nearCount = lite ? 0 : Math.round(totalCols * 0.35);

      for (let i = 0; i < farCount; i++) nextStreams.push(createStream(0));
      for (let i = 0; i < midCount; i++) nextStreams.push(createStream(1));
      for (let i = 0; i < nearCount; i++) nextStreams.push(createStream(2));

      streams = nextStreams;
    };

    initGrid();

    const handleResize = () => {
      if (!canvas) return;
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      initGrid();
    };
    window.addEventListener('resize', handleResize);

    let prevTime = performance.now();

    const render = (now: number) => {
      animationFrameId = requestAnimationFrame(render);
      if (document.hidden) {
        prevTime = now;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      ctx.clearRect(0, 0, width, height);
      ctx.textBaseline = 'top';

      // Phase 1: Opening binary curtain must finish completely all the way to the bottom first
      if (!curtainDone) {
        curtainY += curtainSpeed * dt;
        ctx.font = `600 ${curtainFontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

        for (let row = 0; row < curtainRows; row++) {
          const y = curtainY - row * curtainRowStep;
          if (y < -curtainRowStep || y > height + curtainRowStep) continue;

          if (row === 0) {
            if (!lite) {
              ctx.shadowColor = 'rgba(34, 255, 102, 0.55)';
              ctx.shadowBlur = 6;
            }
            ctx.fillStyle = 'rgba(187, 247, 208, 0.96)';
          } else {
            if (!lite && row <= 3) {
              ctx.shadowColor = 'rgba(0, 235, 85, 0.32)';
              ctx.shadowBlur = 3;
            } else {
              ctx.shadowBlur = 0;
            }
            const fade = Math.max(0.28, Math.pow(1 - row / curtainRows, 0.85));
            ctx.fillStyle = `rgba(0, 224, 76, ${fade.toFixed(2)})`;
          }

          for (let col = 0; col < curtainCols; col++) {
            ctx.fillText(curtainMatrix[col][row], col * curtainColStep, y);
          }
        }
        ctx.shadowBlur = 0;

        if (curtainY - curtainRows * curtainRowStep > height + curtainRowStep) {
          curtainDone = true;
        }
        return;
      }

      // Phase 2: Randomized fast 0/1 streams with subtle phosphor glow (bits stay unchanged while falling)
      let currentDepth = -1;

      for (let i = 0; i < streams.length; i++) {
        const drop = streams[i];

        if (drop.delayRemaining > 0) {
          drop.delayRemaining -= dt;
          continue;
        }

        drop.y += drop.speed * dt;

        if (currentDepth !== drop.depth) {
          currentDepth = drop.depth;
          ctx.font = `${drop.depth === 2 ? 700 : 600} ${drop.fontSize}px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;
        }

        const maxOpacity = drop.depth === 0 ? 0.36 : drop.depth === 1 ? 0.8 : 0.96;

        for (let t = 0; t < drop.tailLength; t++) {
          const charY = drop.y - t * drop.rowStep;
          if (charY < -drop.rowStep || charY > height + drop.rowStep) continue;

          const progress = t / drop.tailLength;
          const bit = drop.bits[t];

          if (t === 0 && drop.depth > 0) {
            if (!lite) {
              ctx.shadowColor = 'rgba(34, 255, 102, 0.58)';
              ctx.shadowBlur = drop.depth === 2 ? 7 : 5;
            }
            ctx.fillStyle =
              drop.depth === 2
                ? 'rgba(236, 253, 245, 0.98)'
                : drop.brightHead
                ? 'rgba(187, 247, 208, 0.95)'
                : 'rgba(74, 222, 128, 0.92)';
            ctx.fillText(bit, drop.x, charY);
            ctx.shadowBlur = 0;
          } else if (t <= 3 && drop.depth > 0) {
            if (!lite) {
              ctx.shadowColor = 'rgba(16, 235, 95, 0.34)';
              ctx.shadowBlur = 3;
            }
            const nearAlpha = maxOpacity * (t === 1 ? 0.9 : t === 2 ? 0.78 : 0.66);
            ctx.fillStyle = `rgba(34, 255, 102, ${nearAlpha.toFixed(2)})`;
            ctx.fillText(bit, drop.x, charY);
            ctx.shadowBlur = 0;
          } else {
            const decay = Math.pow(1 - progress, 1.55);
            const alpha = Math.max(0.03, decay * maxOpacity);
            if (drop.depth === 0) {
              ctx.fillStyle = `rgba(16, 185, 129, ${alpha.toFixed(2)})`;
            } else if (drop.depth === 2) {
              ctx.fillStyle = `rgba(34, 235, 98, ${alpha.toFixed(2)})`;
            } else {
              ctx.fillStyle = `rgba(0, 218, 72, ${alpha.toFixed(2)})`;
            }
            ctx.fillText(bit, drop.x, charY);
          }
        }

        if (drop.y - drop.tailLength * drop.rowStep > height + drop.rowStep) {
          resetStreamOffscreen(drop, false);
        }
      }
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
    };
  }, [active, lite]);

  if (!active) return null;

  return (
    <div
      className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-[radial-gradient(ellipse_at_center,#03190c_0%,#010904_58%,#000000_100%)]"
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="w-full h-full block opacity-75" />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at center, transparent 42%, rgba(0, 0, 0, 0.58) 100%)',
        }}
      />
    </div>
  );
};

export default MatrixRain;
