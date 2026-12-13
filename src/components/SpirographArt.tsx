import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Download,
  Eye,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';
import './SpirographArt.css';

type SpiroMode = 'hypo' | 'epi';
type PresetId = 'lotus' | 'rose' | 'planetary' | 'golden';
type RGB = readonly [number, number, number];

interface SpiroPreset {
  id: PresetId;
  name: string;
  en: string;
  mode: SpiroMode;
  R: number;
  r: number;
  d: number;
  swatch: string;
  stops: readonly [RGB, RGB, RGB, RGB];
}

const SPIRO_PRESETS: readonly SpiroPreset[] = [
  {
    id: 'lotus',
    name: '莲花对称',
    en: 'Lotus Mandala',
    mode: 'hypo',
    R: 120,
    r: 45,
    d: 72,
    swatch: '#10b981',
    stops: [
      [16, 185, 129],
      [56, 189, 248],
      [245, 158, 11],
      [52, 211, 153],
    ],
  },
  {
    id: 'rose',
    name: '星芒玫瑰',
    en: 'Starburst Rose',
    mode: 'hypo',
    R: 135,
    r: 54,
    d: 96,
    swatch: '#ff5b37',
    stops: [
      [255, 91, 55],
      [245, 158, 11],
      [251, 113, 133],
      [253, 224, 71],
    ],
  },
  {
    id: 'planetary',
    name: '行星轨迹',
    en: 'Planetary Epicycle',
    mode: 'epi',
    R: 88,
    r: 32,
    d: 56,
    swatch: '#38bdf8',
    stops: [
      [56, 189, 248],
      [16, 185, 129],
      [125, 211, 252],
      [245, 158, 11],
    ],
  },
  {
    id: 'golden',
    name: '黄金螺旋',
    en: 'Golden Harmonic',
    mode: 'hypo',
    R: 144,
    r: 89,
    d: 68,
    swatch: '#f59e0b',
    stops: [
      [245, 158, 11],
      [255, 91, 55],
      [252, 211, 77],
      [56, 189, 248],
    ],
  },
];

function gcd(a: number, b: number): number {
  let x = Math.max(1, Math.round(Math.abs(a)));
  let y = Math.max(1, Math.round(Math.abs(b)));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x;
}

function getPreset(id: PresetId): SpiroPreset {
  return SPIRO_PRESETS.find((p) => p.id === id) ?? SPIRO_PRESETS[0];
}

function sampleStops(stops: readonly [RGB, RGB, RGB, RGB], phase: number): RGB {
  const wrapped = ((phase % 1) + 1) % 1;
  const scaled = wrapped * stops.length;
  const idx = Math.floor(scaled) % stops.length;
  const nextIdx = (idx + 1) % stops.length;
  const t = scaled - Math.floor(scaled);
  const smooth = t * t * (3 - 2 * t);
  const a = stops[idx];
  const b = stops[nextIdx];
  return [
    Math.round(a[0] + (b[0] - a[0]) * smooth),
    Math.round(a[1] + (b[1] - a[1]) * smooth),
    Math.round(a[2] + (b[2] - a[2]) * smooth),
  ];
}

function rgbStr(rgb: RGB, alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
}

interface SpiroPoint {
  x: number;
  y: number;
  cx: number;
  cy: number;
  gearAngle: number;
}

function computeSpiroPoint(
  theta: number,
  mode: SpiroMode,
  R: number,
  r: number,
  d: number,
  originX: number,
  originY: number,
  scale: number
): SpiroPoint {
  const safeR = Math.max(1, r);
  if (mode === 'hypo') {
    const diff = R - safeR;
    const ratio = diff / safeR;
    const gcx = diff * Math.cos(theta);
    const gcy = diff * Math.sin(theta);
    const px = gcx + d * Math.cos(ratio * theta);
    const py = gcy - d * Math.sin(ratio * theta);
    return {
      x: originX + px * scale,
      y: originY + py * scale,
      cx: originX + gcx * scale,
      cy: originY + gcy * scale,
      gearAngle: -ratio * theta,
    };
  } else {
    const sum = R + safeR;
    const ratio = sum / safeR;
    const gcx = sum * Math.cos(theta);
    const gcy = sum * Math.sin(theta);
    const px = gcx - d * Math.cos(ratio * theta);
    const py = gcy - d * Math.sin(ratio * theta);
    return {
      x: originX + px * scale,
      y: originY + py * scale,
      cx: originX + gcx * scale,
      cy: originY + gcy * scale,
      gearAngle: ratio * theta + Math.PI,
    };
  }
}

function computeScale(w: number, h: number, mode: SpiroMode, R: number, r: number, d: number): number {
  const reach = mode === 'hypo' ? Math.max(R, Math.abs(R - r) + d) : R + r + d;
  const minDim = Math.min(w, h);
  return (minDim * 0.43) / Math.max(20, reach);
}

function drawGearOutline(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  teeth: number,
  rotation: number,
  inward: boolean
): void {
  const toothDepth = Math.max(2.2, Math.min(5.2, radius * 0.055));
  const step = (Math.PI * 2) / teeth;

  ctx.beginPath();
  for (let i = 0; i < teeth; i++) {
    const a0 = rotation + i * step;
    const a1 = a0 + step * 0.22;
    const a2 = a0 + step * 0.48;
    const a3 = a0 + step * 0.72;

    const rBase = radius;
    const rTip = inward ? radius - toothDepth : radius + toothDepth;

    const x0 = cx + Math.cos(a0) * rBase;
    const y0 = cy + Math.sin(a0) * rBase;
    if (i === 0) ctx.moveTo(x0, y0);
    else ctx.lineTo(x0, y0);

    ctx.lineTo(cx + Math.cos(a1) * rTip, cy + Math.sin(a1) * rTip);
    ctx.lineTo(cx + Math.cos(a2) * rTip, cy + Math.sin(a2) * rTip);
    ctx.lineTo(cx + Math.cos(a3) * rBase, cy + Math.sin(a3) * rBase);
  }
  ctx.closePath();
}

function paintTrailBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(cx, cy));
  bg.addColorStop(0, '#0c1018');
  bg.addColorStop(0.6, '#07090e');
  bg.addColorStop(1, '#040508');
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
}

export function SpirographArt() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const trailCanvasRef = useRef<HTMLCanvasElement>(null);
  const mechCanvasRef = useRef<HTMLCanvasElement>(null);

  const [presetId, setPresetId] = useState<PresetId>('lotus');
  const [mode, setMode] = useState<SpiroMode>('hypo');
  const [outerR, setOuterR] = useState(120);
  const [innerR, setInnerR] = useState(45);
  const [penD, setPenD] = useState(72);
  const [drawSpeed, setDrawSpeed] = useState(1.25);
  const [showGears, setShowGears] = useState(true);
  const [paused, setPaused] = useState(false);
  const [exported, setExported] = useState(false);
  const [progressPct, setProgressPct] = useState(0);

  const inViewRef = useRef(true);
  const sizeRef = useRef({ w: 800, h: 520, dpr: 1 });
  const simRef = useRef({
    theta: 0,
    completed: false,
    lastPt: null as SpiroPoint | null,
    resetToken: 0,
    completeRequest: false,
  });

  const activePreset = getPreset(presetId);
  const divisor = gcd(outerR, innerR);
  const fullRevolutions = Math.max(1, Math.round(innerR / divisor));
  const fullTheta = Math.PI * 2 * fullRevolutions;

  const configRef = useRef({
    mode,
    R: outerR,
    r: innerR,
    d: penD,
    speed: drawSpeed,
    showGears,
    paused,
    stops: activePreset.stops,
    fullTheta,
  });

  configRef.current = {
    mode,
    R: outerR,
    r: innerR,
    d: penD,
    speed: drawSpeed,
    showGears,
    paused,
    stops: activePreset.stops,
    fullTheta,
  };

  // Pause RAF when offscreen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.04 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const drawSegment = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      a: SpiroPoint,
      b: SpiroPoint,
      phase: number,
      stops: readonly [RGB, RGB, RGB, RGB]
    ) => {
      const col = sampleStops(stops, phase);

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.globalCompositeOperation = 'lighter';

      // Soft luminous outer bloom
      ctx.strokeStyle = rgbStr(col, 0.22);
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Crisp vivid core filament
      ctx.strokeStyle = rgbStr(col, 0.88);
      ctx.lineWidth = 1.45;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.restore();
    },
    []
  );

  const renderMechanismOverlay = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      w: number,
      h: number,
      pt: SpiroPoint,
      cfg: typeof configRef.current
    ) => {
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const scale = computeScale(w, h, cfg.mode, cfg.R, cfg.r, cfg.d);
      const col = sampleStops(cfg.stops, simRef.current.theta / (Math.PI * 4));

      if (cfg.showGears) {
        ctx.save();

        // Subtle architectural drafting reticle
        const outerPx = cfg.R * scale;
        const innerPx = cfg.r * scale;

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - outerPx - 28, cy);
        ctx.lineTo(cx + outerPx + 28, cy);
        ctx.moveTo(cx, cy - outerPx - 28);
        ctx.lineTo(cx, cy + outerPx + 28);
        ctx.stroke();

        // Outer fixed gear ring
        const outerTeeth = Math.max(24, Math.min(84, Math.round(cfg.R * 0.45)));
        ctx.strokeStyle = 'rgba(203, 213, 225, 0.24)';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
        ctx.lineWidth = 1.1;
        drawGearOutline(ctx, cx, cy, outerPx, outerTeeth, 0, cfg.mode === 'hypo');
        ctx.fill();
        ctx.stroke();

        // Outer housing bezel
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.arc(cx, cy, outerPx + (cfg.mode === 'hypo' ? 9 : -9), 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        // Rolling inner/epicycle gear
        const innerTeeth = Math.max(12, Math.min(54, Math.round(cfg.r * 0.45)));
        ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
        ctx.strokeStyle = rgbStr(col, 0.46);
        ctx.lineWidth = 1.2;
        drawGearOutline(ctx, pt.cx, pt.cy, innerPx, innerTeeth, pt.gearAngle, false);
        ctx.fill();
        ctx.stroke();

        // Inner gear spokes
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1;
        for (let s = 0; s < 4; s++) {
          const a = pt.gearAngle + (s * Math.PI) / 2;
          ctx.beginPath();
          ctx.moveTo(pt.cx + Math.cos(a) * Math.min(6, innerPx * 0.22), pt.cy + Math.sin(a) * Math.min(6, innerPx * 0.22));
          ctx.lineTo(pt.cx + Math.cos(a) * (innerPx - 4), pt.cy + Math.sin(a) * (innerPx - 4));
          ctx.stroke();
        }

        // Rolling gear center axle
        ctx.fillStyle = 'rgba(244, 245, 247, 0.85)';
        ctx.beginPath();
        ctx.arc(pt.cx, pt.cy, 3.2, 0, Math.PI * 2);
        ctx.fill();

        // Mechanical pen arm from rolling gear center to stylus
        ctx.strokeStyle = 'rgba(244, 245, 247, 0.62)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(pt.cx, pt.cy);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();

        // Contact point indicator between gears
        const contactAngle = simRef.current.theta;
        const contactX = cx + Math.cos(contactAngle) * outerPx;
        const contactY = cy + Math.sin(contactAngle) * outerPx;
        ctx.fillStyle = rgbStr(col, 0.9);
        ctx.beginPath();
        ctx.arc(contactX, contactY, 2.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // Glowing stylus tip
      ctx.save();
      const glow = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, 16);
      glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      glow.addColorStop(0.28, rgbStr(col, 0.85));
      glow.addColorStop(1, rgbStr(col, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    },
    []
  );

  const rebuildCanvas = useCallback(
    (targetTheta: number) => {
      const trailCanvas = trailCanvasRef.current;
      const mechCanvas = mechCanvasRef.current;
      if (!trailCanvas || !mechCanvas) return;

      const tCtx = trailCanvas.getContext('2d');
      const mCtx = mechCanvas.getContext('2d');
      if (!tCtx || !mCtx) return;

      const { w, h } = sizeRef.current;
      const cfg = configRef.current;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const scale = computeScale(w, h, cfg.mode, cfg.R, cfg.r, cfg.d);

      paintTrailBackdrop(tCtx, w, h);

      let prev = computeSpiroPoint(0, cfg.mode, cfg.R, cfg.r, cfg.d, cx, cy, scale);
      const step = 0.024;
      const clampedTarget = Math.min(targetTheta, cfg.fullTheta);
      let theta = 0;

      while (theta < clampedTarget) {
        const nextTheta = Math.min(clampedTarget, theta + step);
        const nextPt = computeSpiroPoint(nextTheta, cfg.mode, cfg.R, cfg.r, cfg.d, cx, cy, scale);
        drawSegment(tCtx, prev, nextPt, nextTheta / (Math.PI * 4), cfg.stops);
        prev = nextPt;
        theta = nextTheta;
      }

      simRef.current.theta = theta;
      simRef.current.lastPt = prev;
      simRef.current.completed = theta >= cfg.fullTheta - 1e-4;
      setProgressPct(Math.min(100, Math.round((theta / Math.max(0.01, cfg.fullTheta)) * 100)));
      renderMechanismOverlay(mCtx, w, h, prev, cfg);
    },
    [drawSegment, renderMechanismOverlay]
  );

  // Clear and restart whenever mathematical parameters change
  useEffect(() => {
    const preseedTheta = Math.min(fullTheta * 0.34, Math.PI * 8);
    rebuildCanvas(preseedTheta);
  }, [mode, outerR, innerR, penD, presetId, fullTheta, rebuildCanvas]);

  // Resize observer & main animation loop
  useEffect(() => {
    const stage = stageRef.current;
    const trailCanvas = trailCanvasRef.current;
    const mechCanvas = mechCanvasRef.current;
    if (!stage || !trailCanvas || !mechCanvas) return;

    const tCtx = trailCanvas.getContext('2d');
    const mCtx = mechCanvas.getContext('2d');
    if (!tCtx || !mCtx) return;

    const handleResize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      sizeRef.current = { w, h, dpr };
      trailCanvas.width = Math.floor(w * dpr);
      trailCanvas.height = Math.floor(h * dpr);
      mechCanvas.width = Math.floor(w * dpr);
      mechCanvas.height = Math.floor(h * dpr);

      tCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      mCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const resumeTheta =
        simRef.current.theta > 0.05
          ? simRef.current.theta
          : Math.min(configRef.current.fullTheta * 0.34, Math.PI * 8);
      rebuildCanvas(resumeTheta);
    };

    handleResize();
    const ro = new ResizeObserver(handleResize);
    ro.observe(stage);

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastNow = performance.now();
    let hudTimer = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;

      if (inViewRef.current) {
        const cfg = configRef.current;
        const { w, h } = sizeRef.current;
        const cx = w * 0.5;
        const cy = h * 0.5;
        const scale = computeScale(w, h, cfg.mode, cfg.R, cfg.r, cfg.d);

        // Instant complete request
        if (simRef.current.completeRequest) {
          simRef.current.completeRequest = false;
          let prev =
            simRef.current.lastPt ??
            computeSpiroPoint(simRef.current.theta, cfg.mode, cfg.R, cfg.r, cfg.d, cx, cy, scale);
          const step = 0.022;
          let theta = simRef.current.theta;

          while (theta < cfg.fullTheta) {
            const nextTheta = Math.min(cfg.fullTheta, theta + step);
            const nextPt = computeSpiroPoint(nextTheta, cfg.mode, cfg.R, cfg.r, cfg.d, cx, cy, scale);
            drawSegment(tCtx, prev, nextPt, nextTheta / (Math.PI * 4), cfg.stops);
            prev = nextPt;
            theta = nextTheta;
          }

          simRef.current.theta = cfg.fullTheta;
          simRef.current.lastPt = prev;
          simRef.current.completed = true;
          setProgressPct(100);
          renderMechanismOverlay(mCtx, w, h, prev, cfg);
        } else if (!cfg.paused && !prefersReduced && !simRef.current.completed) {
          const angularDelta = dt * cfg.speed * 2.65;
          const subSteps = Math.max(4, Math.ceil(angularDelta / 0.022));
          const stepDelta = angularDelta / subSteps;

          let prev =
            simRef.current.lastPt ??
            computeSpiroPoint(simRef.current.theta, cfg.mode, cfg.R, cfg.r, cfg.d, cx, cy, scale);

          for (let i = 0; i < subSteps; i++) {
            if (simRef.current.theta >= cfg.fullTheta) {
              simRef.current.completed = true;
              break;
            }
            const nextTheta = Math.min(cfg.fullTheta, simRef.current.theta + stepDelta);
            const nextPt = computeSpiroPoint(nextTheta, cfg.mode, cfg.R, cfg.r, cfg.d, cx, cy, scale);
            drawSegment(tCtx, prev, nextPt, nextTheta / (Math.PI * 4), cfg.stops);
            prev = nextPt;
            simRef.current.theta = nextTheta;
          }

          simRef.current.lastPt = prev;
          renderMechanismOverlay(mCtx, w, h, prev, cfg);

          hudTimer += dt;
          if (hudTimer > 0.1 || simRef.current.completed) {
            hudTimer = 0;
            const pct = Math.min(100, Math.round((simRef.current.theta / Math.max(0.01, cfg.fullTheta)) * 100));
            setProgressPct(pct);
          }
        } else if (simRef.current.lastPt) {
          // Keep overlay synced when showGears toggles while paused/completed
          renderMechanismOverlay(mCtx, w, h, simRef.current.lastPt, cfg);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [drawSegment, rebuildCanvas, renderMechanismOverlay]);

  const applyPreset = useCallback((preset: SpiroPreset) => {
    setPresetId(preset.id);
    setMode(preset.mode);
    setOuterR(preset.R);
    setInnerR(preset.r);
    setPenD(preset.d);
    setPaused(false);
  }, []);

  const handleCompleteCycle = useCallback(() => {
    if (simRef.current.completed) {
      rebuildCanvas(0);
    }
    simRef.current.completeRequest = true;
  }, [rebuildCanvas]);

  const handleClearRedraw = useCallback(() => {
    setPaused(false);
    rebuildCanvas(0);
  }, [rebuildCanvas]);

  const handleExportPng = useCallback(() => {
    const trailCanvas = trailCanvasRef.current;
    if (!trailCanvas) return;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = trailCanvas.width;
    exportCanvas.height = trailCanvas.height;
    const ctx = exportCanvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(trailCanvas, 0, 0);

    // Subtle museum metadata stamp in bottom-right corner
    const dpr = sizeRef.current.dpr;
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.font = '500 11px monospace';
    ctx.fillStyle = 'rgba(244, 245, 247, 0.42)';
    ctx.textAlign = 'right';
    ctx.fillText(
      `HARMONIC SPIROGRAPH · ${mode === 'hypo' ? 'HYPO' : 'EPI'} R${outerR}:r${innerR}:d${penD}`,
      sizeRef.current.w - 18,
      sizeRef.current.h - 14
    );
    ctx.restore();

    const url = exportCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `spirograph-${mode}-R${outerR}-r${innerR}-d${penD}.png`;
    a.click();

    setExported(true);
    window.setTimeout(() => setExported(false), 1800);
  }, [innerR, mode, outerR, penD]);

  return (
    <section ref={sectionRef} id="spirograph" className="section-block spiro-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 68 / 76 · 生成艺术 · HARMONIC SPIROGRAPH
            </div>
            <h2 className="specimen-title">
              精密齿轮繁花规几何画板 <span className="serif-italic">Harmonic Spirograph</span>
            </h2>
          </div>
          <p className="specimen-desc">
            双层 HiDPI 精密数学画板：底层持久累积内/外摆线高光轨迹，顶层实时同步渲染半透明啮合齿轮、滚轮连杆与发光笔尖。
          </p>
        </div>

        {/* Presets & Mode Bar */}
        <div className="spiro-toolbar">
          <div className="spiro-toolbar-group">
            <span className="spiro-group-label">经典图谱 · PRESETS</span>
            <div className="spiro-pills">
              {SPIRO_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`spiro-pill ${presetId === p.id ? 'active' : ''}`}
                  onClick={() => applyPreset(p)}
                >
                  <span className="spiro-swatch" style={{ background: p.swatch, color: p.swatch }} />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="spiro-toolbar-group">
            <div className="spiro-pills">
              <button
                type="button"
                className={`spiro-pill ${mode === 'hypo' ? 'active' : ''}`}
                onClick={() => setMode('hypo')}
              >
                <span>内切 · Hypo</span>
              </button>
              <button
                type="button"
                className={`spiro-pill ${mode === 'epi' ? 'active' : ''}`}
                onClick={() => setMode('epi')}
              >
                <span>外切 · Epi</span>
              </button>
            </div>

            <button
              type="button"
              className={`spiro-action-btn ${showGears ? 'active' : ''}`}
              onClick={() => setShowGears((v) => !v)}
            >
              <Eye size={14} />
              <span>显示齿轮机械结构</span>
            </button>
          </div>
        </div>

        {/* Main Canvas Stage */}
        <div
          className="spiro-stage-frame"
          style={{ ['--spiro-accent' as string]: activePreset.swatch }}
        >
          <div ref={stageRef} className="spiro-stage">
            <canvas ref={trailCanvasRef} className="spiro-canvas" />
            <canvas ref={mechCanvasRef} className="spiro-canvas spiro-overlay" />

            <div className="spiro-hud-top">
              <div className="spiro-chip">
                <span className={`spiro-live-dot ${paused || progressPct >= 100 ? 'paused' : ''}`} />
                <span>
                  {mode === 'hypo' ? '内摆线 HYPOTROCHOID' : '外摆线 EPITROCHOID'}
                </span>
              </div>

              <div className="spiro-hud-right">
                <div className="spiro-chip">
                  <Compass size={12} />
                  <span>
                    R:{outerR} · r:{innerR} · d:{penD}
                  </span>
                </div>
                <div className="spiro-chip">
                  <Sparkles size={12} />
                  <span>
                    闭合周期 {fullRevolutions} 圈 · {progressPct}%
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Sliders & Action Dock */}
          <div className="spiro-dock">
            <div className="spiro-sliders">
              <label className="spiro-slider-field">
                <span className="spiro-slider-label">外齿轮 R</span>
                <input
                  type="range"
                  min={48}
                  max={160}
                  step={1}
                  value={outerR}
                  onChange={(e) => setOuterR(Number(e.target.value))}
                  className="spiro-range"
                />
                <span className="spiro-slider-val mono">{outerR}</span>
              </label>

              <label className="spiro-slider-field">
                <span className="spiro-slider-label">内齿轮 r</span>
                <input
                  type="range"
                  min={14}
                  max={112}
                  step={1}
                  value={innerR}
                  onChange={(e) => setInnerR(Number(e.target.value))}
                  className="spiro-range"
                />
                <span className="spiro-slider-val mono">{innerR}</span>
              </label>

              <label className="spiro-slider-field">
                <span className="spiro-slider-label">笔孔偏移 d</span>
                <input
                  type="range"
                  min={10}
                  max={130}
                  step={1}
                  value={penD}
                  onChange={(e) => setPenD(Number(e.target.value))}
                  className="spiro-range"
                />
                <span className="spiro-slider-val mono">{penD}</span>
              </label>

              <label className="spiro-slider-field">
                <span className="spiro-slider-label">绘制速度</span>
                <input
                  type="range"
                  min={0.3}
                  max={3.5}
                  step={0.05}
                  value={drawSpeed}
                  onChange={(e) => setDrawSpeed(Number(e.target.value))}
                  className="spiro-range"
                />
                <span className="spiro-slider-val mono">{drawSpeed.toFixed(2)}×</span>
              </label>
            </div>

            <div className="spiro-actions">
              <button
                type="button"
                className={`spiro-action-btn ${!paused && progressPct < 100 ? 'active' : ''}`}
                onClick={() => {
                  if (progressPct >= 100) {
                    handleClearRedraw();
                  } else {
                    setPaused((p) => !p);
                  }
                }}
              >
                {paused || progressPct >= 100 ? <Play size={14} /> : <Pause size={14} />}
                <span>{progressPct >= 100 ? '重新绘制' : paused ? '继续绘制' : '暂停'}</span>
              </button>

              <button
                type="button"
                className="spiro-action-btn spiro-complete-btn"
                onClick={handleCompleteCycle}
              >
                <Zap size={14} />
                <span>极速补全一圈</span>
              </button>

              <button type="button" className="spiro-action-btn" onClick={handleClearRedraw}>
                <RotateCcw size={14} />
                <span>清空重绘</span>
              </button>

              <button
                type="button"
                className={`spiro-action-btn ${exported ? 'spiro-exported' : ''}`}
                onClick={handleExportPng}
              >
                <Download size={14} />
                <span>{exported ? '已导出 PNG' : '导出高清 PNG'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
