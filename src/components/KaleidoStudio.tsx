import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Download,
  Pause,
  Play,
  Shuffle,
  Sparkles,
  Trash2,
} from 'lucide-react';
import './KaleidoStudio.css';

type SymmetryFold = 6 | 8 | 12 | 16;
type PaletteId = 'solar' | 'glacier' | 'gilded' | 'cyber';

type RGB = readonly [number, number, number];

interface PaletteConfig {
  id: PaletteId;
  name: string;
  en: string;
  swatch: string;
  ambientRgb: RGB;
  stops: readonly [RGB, RGB, RGB, RGB];
  core: RGB;
}

const FOLDS: readonly SymmetryFold[] = [6, 8, 12, 16];

const PALETTES: readonly PaletteConfig[] = [
  {
    id: 'solar',
    name: '熔岩日蚀',
    en: 'Solar Flare',
    swatch: '#ff5b37',
    ambientRgb: [255, 91, 55],
    stops: [
      [255, 76, 41],
      [255, 134, 42],
      [245, 174, 44],
      [255, 224, 178],
    ],
    core: [255, 246, 228],
  },
  {
    id: 'glacier',
    name: '极光冰晶',
    en: 'Glacier Crystal',
    swatch: '#38bdf8',
    ambientRgb: [56, 189, 248],
    stops: [
      [34, 178, 245],
      [20, 194, 184],
      [16, 185, 129],
      [186, 236, 255],
    ],
    core: [236, 251, 255],
  },
  {
    id: 'gilded',
    name: '黑金浮雕',
    en: 'Gilded Ink',
    swatch: '#d9a441',
    ambientRgb: [217, 164, 65],
    stops: [
      [176, 110, 48],
      [217, 164, 65],
      [242, 211, 144],
      [214, 208, 196],
    ],
    core: [252, 245, 230],
  },
  {
    id: 'cyber',
    name: '棱镜光谱',
    en: 'Prism Spectrum',
    swatch: '#10b981',
    ambientRgb: [16, 185, 129],
    stops: [
      [255, 91, 55],
      [245, 158, 11],
      [16, 185, 129],
      [56, 189, 248],
    ],
    core: [244, 249, 255],
  },
];

function getPalette(id: PaletteId): PaletteConfig {
  return PALETTES.find((p) => p.id === id) ?? PALETTES[0];
}

function rgba(rgb: RGB, alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
}

function samplePalette(palette: PaletteConfig, phase: number): RGB {
  const stops = palette.stops;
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

function paintBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  palette: PaletteConfig
): void {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(cx, cy);

  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR);
  bg.addColorStop(0, '#0d1018');
  bg.addColorStop(0.55, '#07080d');
  bg.addColorStop(1, '#040507');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const aura = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.52);
  aura.addColorStop(0, rgba(palette.ambientRgb, 0.065));
  aura.addColorStop(0.55, rgba(palette.ambientRgb, 0.018));
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

function drawSymmetryQuad(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  ax: number,
  ay: number,
  ctrlX: number,
  ctrlY: number,
  bx: number,
  by: number,
  folds: SymmetryFold,
  width: number,
  primary: RGB,
  core: RGB,
  alphaScale: number
): void {
  const step = (Math.PI * 2) / folds;

  const traceAll = () => {
    ctx.beginPath();
    for (let k = 0; k < folds; k++) {
      const ang = k * step;
      const c = Math.cos(ang);
      const s = Math.sin(ang);

      // Rotational symmetry branch
      ctx.moveTo(cx + ax * c - ay * s, cy + ax * s + ay * c);
      ctx.quadraticCurveTo(
        cx + ctrlX * c - ctrlY * s,
        cy + ctrlX * s + ctrlY * c,
        cx + bx * c - by * s,
        cy + bx * s + by * c
      );

      // Mirror reflection symmetry branch (y -> -y then rotate)
      ctx.moveTo(cx + ax * c + ay * s, cy + ax * s - ay * c);
      ctx.quadraticCurveTo(
        cx + ctrlX * c + ctrlY * s,
        cy + ctrlX * s - ctrlY * c,
        cx + bx * c + by * s,
        cy + bx * s - by * c
      );
    }
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Pass 1: wide optical bloom
  traceAll();
  ctx.strokeStyle = rgba(primary, Math.min(0.24, 0.085 * alphaScale));
  ctx.lineWidth = width * 3.5;
  ctx.stroke();

  // Pass 2: luminous body
  traceAll();
  ctx.strokeStyle = rgba(primary, Math.min(0.72, 0.34 * alphaScale));
  ctx.lineWidth = width * 1.45;
  ctx.stroke();

  // Pass 3: incandescent filament core
  traceAll();
  ctx.strokeStyle = rgba(core, Math.min(0.95, 0.72 * alphaScale));
  ctx.lineWidth = Math.max(0.55, width * 0.44);
  ctx.stroke();

  ctx.restore();
}

function drawSymmetryBeads(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  px: number,
  py: number,
  folds: SymmetryFold,
  radius: number,
  primary: RGB,
  core: RGB,
  alphaScale: number
): void {
  const step = (Math.PI * 2) / folds;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const drawLayer = (r: number, color: string) => {
    ctx.beginPath();
    for (let k = 0; k < folds; k++) {
      const ang = k * step;
      const c = Math.cos(ang);
      const s = Math.sin(ang);

      const rx = cx + px * c - py * s;
      const ry = cy + px * s + py * c;
      ctx.moveTo(rx + r, ry);
      ctx.arc(rx, ry, r, 0, Math.PI * 2);

      const mx = cx + px * c + py * s;
      const my = cy + px * s - py * c;
      ctx.moveTo(mx + r, my);
      ctx.arc(mx, my, r, 0, Math.PI * 2);
    }
    ctx.fillStyle = color;
    ctx.fill();
  };

  drawLayer(radius * 2.8, rgba(primary, 0.12 * alphaScale));
  drawLayer(radius * 1.35, rgba(primary, 0.42 * alphaScale));
  drawLayer(Math.max(0.7, radius * 0.55), rgba(core, 0.88 * alphaScale));
  ctx.restore();
}

interface SpiroPoint {
  x: number;
  y: number;
}

function computeSpiroPoint(
  t: number,
  baseR: number,
  ratio: number,
  armFactor: number,
  harmonicFreq: number,
  harmonicAmp: number,
  precession: number
): SpiroPoint {
  const r = baseR * ratio;
  const diff = baseR - r;
  const freq = diff / Math.max(8, r);
  const breathe = armFactor * (0.78 + 0.28 * Math.sin(t * 0.17));
  const d = r * breathe;

  const rawX =
    diff * Math.cos(t) +
    d * Math.cos(freq * t) +
    baseR * harmonicAmp * Math.cos(t * harmonicFreq);
  const rawY =
    diff * Math.sin(t) -
    d * Math.sin(freq * t) +
    baseR * harmonicAmp * Math.sin(t * harmonicFreq);

  const cp = Math.cos(precession);
  const sp = Math.sin(precession);
  return {
    x: rawX * cp - rawY * sp,
    y: rawX * sp + rawY * cp,
  };
}

function renderArtworkMandala(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  folds: SymmetryFold,
  palette: PaletteConfig,
  brushWidth: number,
  ratio: number,
  seed: number
): void {
  paintBackdrop(ctx, w, h, palette);
  const cx = w * 0.5;
  const cy = h * 0.5;
  const minDim = Math.min(w, h);
  const baseR = minDim * 0.36;

  // Deterministic pseudo-random helper from seed
  let s = Math.abs(Math.floor(seed * 9973)) + 17;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  // Layer 1: Outer guilloche rosette
  const outerRatio = Math.max(0.18, Math.min(0.78, ratio));
  const outerArm = 0.72 + rand() * 0.42;
  const outerHarm = 2 + Math.floor(rand() * 3);
  const outerSteps = 180;
  let prev = computeSpiroPoint(0, baseR * 0.96, outerRatio, outerArm, outerHarm, 0.08, seed);

  for (let i = 1; i <= outerSteps; i++) {
    const t = i * 0.068;
    const curr = computeSpiroPoint(
      t,
      baseR * 0.96,
      outerRatio,
      outerArm,
      outerHarm,
      0.08,
      seed + i * 0.0018
    );
    const midX = (prev.x + curr.x) * 0.5;
    const midY = (prev.y + curr.y) * 0.5;
    const col = samplePalette(palette, i / outerSteps + seed * 0.13);
    drawSymmetryQuad(
      ctx,
      cx,
      cy,
      prev.x,
      prev.y,
      midX,
      midY,
      curr.x,
      curr.y,
      folds,
      Math.max(1.0, brushWidth * 0.62),
      col,
      palette.core,
      0.72
    );
    prev = curr;
  }

  // Layer 2: Inner architectural star petal weave
  const innerSteps = 110;
  const petalK = 2 + Math.floor(rand() * 3);
  const innerScale = baseR * (0.48 + rand() * 0.16);
  const phaseShift = rand() * Math.PI * 2;
  let iPrevX = Math.cos(phaseShift) * innerScale * 0.62;
  let iPrevY = Math.sin(phaseShift) * innerScale * 0.62;

  for (let i = 1; i <= innerSteps; i++) {
    const u = i / innerSteps;
    const ang = u * Math.PI * 2.2 + phaseShift;
    const rad =
      innerScale * (0.46 + 0.44 * Math.cos(ang * petalK) + 0.14 * Math.sin(ang * (petalK + 2)));
    const nx = Math.cos(ang) * rad;
    const ny = Math.sin(ang) * rad;
    const col = samplePalette(palette, 0.35 + u * 0.85);
    drawSymmetryQuad(
      ctx,
      cx,
      cy,
      iPrevX,
      iPrevY,
      (iPrevX + nx) * 0.5,
      (iPrevY + ny) * 0.5,
      nx,
      ny,
      folds,
      Math.max(1.1, brushWidth * 0.78),
      col,
      palette.core,
      0.86
    );
    iPrevX = nx;
    iPrevY = ny;
  }

  // Layer 3: Crystalline astrolabe beads along radial harmonics
  const beadRings = [0.22, 0.52, 0.79, 0.95];
  for (let b = 0; b < beadRings.length; b++) {
    const r = baseR * beadRings[b];
    const ang = (b % 2 === 0 ? 0 : Math.PI / folds) + rand() * 0.18;
    const px = Math.cos(ang) * r;
    const py = Math.sin(ang) * r;
    const col = samplePalette(palette, b * 0.26 + 0.1);
    drawSymmetryBeads(
      ctx,
      cx,
      cy,
      px,
      py,
      folds,
      Math.max(1.4, brushWidth * (0.72 + (b === 1 ? 0.35 : 0))),
      col,
      palette.core,
      0.92
    );
  }
}

export function KaleidoStudio() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const exportTimerRef = useRef<number | null>(null);

  const [folds, setFolds] = useState<SymmetryFold>(12);
  const [paletteId, setPaletteId] = useState<PaletteId>('solar');
  const [brushWidth, setBrushWidth] = useState<number>(2.2);
  const [spiroRatio, setSpiroRatio] = useState<number>(0.38);
  const [autoSpiro, setAutoSpiro] = useState<boolean>(true);
  const [drawing, setDrawing] = useState<boolean>(false);
  const [exported, setExported] = useState<boolean>(false);
  const [strokeCount, setStrokeCount] = useState<number>(0);

  const stateRef = useRef({
    inView: true,
    folds: 12 as SymmetryFold,
    paletteId: 'solar' as PaletteId,
    brushWidth: 2.2,
    spiroRatio: 0.38,
    autoSpiro: true,
    isPointerDown: false,
    hovering: false,
    cursorX: 0,
    cursorY: 0,
    lastX: 0,
    lastY: 0,
    lastMidX: 0,
    lastMidY: 0,
    colorPhase: 0.12,
    spiroT: 0,
    spiroSeed: 0.65,
    spiroPrev: null as SpiroPoint | null,
    spiroPrevMid: null as SpiroPoint | null,
    cssW: 1,
    cssH: 1,
    dpr: 1,
    initialized: false,
  });

  stateRef.current.folds = folds;
  stateRef.current.paletteId = paletteId;
  stateRef.current.brushWidth = brushWidth;
  stateRef.current.spiroRatio = spiroRatio;
  stateRef.current.autoSpiro = autoSpiro;

  const drawOverlay = useCallback(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;

    const st = stateRef.current;
    const w = st.cssW;
    const h = st.cssH;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.min(w, h) * 0.47;
    const palette = getPalette(st.paletteId);

    ctx.save();
    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Subtle concentric optical astrolabe rings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    for (const frac of [0.32, 0.64, 0.96]) {
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * frac, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Radial symmetry axis lines
    const step = (Math.PI * 2) / st.folds;
    ctx.beginPath();
    for (let k = 0; k < st.folds; k++) {
      const ang = k * step;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(ang) * maxR * 1.04, cy + Math.sin(ang) * maxR * 1.04);
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Precision optical center crosshair
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.strokeStyle = rgba(palette.ambientRgb, 0.55);
    ctx.lineWidth = 1;
    ctx.stroke();

    // Mirrored live optical cursor preview dots
    if (st.hovering) {
      const lx = st.cursorX - cx;
      const ly = st.cursorY - cy;
      const dotR = Math.max(2.2, st.brushWidth * 0.9);
      ctx.beginPath();
      for (let k = 0; k < st.folds; k++) {
        const ang = k * step;
        const c = Math.cos(ang);
        const s = Math.sin(ang);

        const rx = cx + lx * c - ly * s;
        const ry = cy + lx * s + ly * c;
        ctx.moveTo(rx + dotR, ry);
        ctx.arc(rx, ry, dotR, 0, Math.PI * 2);

        const mx = cx + lx * c + ly * s;
        const my = cy + lx * s - ly * c;
        ctx.moveTo(mx + dotR, my);
        ctx.arc(mx, my, dotR, 0, Math.PI * 2);
      }
      ctx.strokeStyle = rgba(palette.core, st.isPointerDown ? 0.72 : 0.42);
      ctx.lineWidth = 1;
      ctx.stroke();

      // Primary pointer reticle ring
      ctx.beginPath();
      ctx.arc(st.cursorX, st.cursorY, dotR + 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(palette.ambientRgb, 0.85);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    ctx.restore();
  }, []);

  // Re-draw guide overlay when folds / palette / brush change
  useEffect(() => {
    drawOverlay();
  }, [folds, paletteId, brushWidth, drawOverlay]);

  // Reset spirograph continuity cleanly when ratio shifts noticeably
  useEffect(() => {
    stateRef.current.spiroPrev = null;
    stateRef.current.spiroPrevMid = null;
  }, [spiroRatio]);

  // Clean up export feedback timer on unmount
  useEffect(() => {
    return () => {
      if (exportTimerRef.current !== null) {
        window.clearTimeout(exportTimerRef.current);
      }
    };
  }, []);

  // Auto-pause animation loop via IntersectionObserver (starts inView: true)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        stateRef.current.inView = entries[0]?.isIntersecting ?? false;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Main HiDPI Canvas setup, resize preservation & Auto Spirograph RAF loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const overlay = overlayRef.current;
    if (!canvas || !overlay) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(1, Math.floor(rect.width));
      const cssH = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.floor(cssW * dpr));
      const targetH = Math.max(1, Math.floor(cssH * dpr));

      const st = stateRef.current;
      const sizeChanged = canvas.width !== targetW || canvas.height !== targetH;

      let snapshot: HTMLCanvasElement | null = null;
      if (sizeChanged && st.initialized && canvas.width > 1 && canvas.height > 1) {
        snapshot = document.createElement('canvas');
        snapshot.width = canvas.width;
        snapshot.height = canvas.height;
        const sctx = snapshot.getContext('2d');
        sctx?.drawImage(canvas, 0, 0);
      }

      if (sizeChanged) {
        canvas.width = targetW;
        canvas.height = targetH;
        overlay.width = targetW;
        overlay.height = targetH;
      }

      st.cssW = cssW;
      st.cssH = cssH;
      st.dpr = dpr;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (!st.initialized) {
        st.initialized = true;
        renderArtworkMandala(
          ctx,
          cssW,
          cssH,
          st.folds,
          getPalette(st.paletteId),
          st.brushWidth,
          st.spiroRatio,
          st.spiroSeed
        );
      } else if (snapshot) {
        paintBackdrop(ctx, cssW, cssH, getPalette(st.paletteId));
        const prevCssW = snapshot.width / dpr;
        const prevCssH = snapshot.height / dpr;
        ctx.drawImage(
          snapshot,
          (cssW - prevCssW) * 0.5,
          (cssH - prevCssH) * 0.5,
          prevCssW,
          prevCssH
        );
      }

      drawOverlay();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastNow = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.04, (now - lastNow) / 1000);
      lastNow = now;
      const st = stateRef.current;

      if (st.inView && st.autoSpiro && !st.isPointerDown && !prefersReducedMotion) {
        const cx = st.cssW * 0.5;
        const cy = st.cssH * 0.5;
        const baseR = Math.min(st.cssW, st.cssH) * 0.37;
        const palette = getPalette(st.paletteId);

        const substeps = 3;
        const stepDt = (dt * 1.45) / substeps;

        for (let i = 0; i < substeps; i++) {
          st.spiroT += stepDt;
          const curr = computeSpiroPoint(
            st.spiroT,
            baseR,
            st.spiroRatio,
            0.94,
            3,
            0.065,
            st.spiroSeed + st.spiroT * 0.032
          );

          if (st.spiroPrev) {
            const mid: SpiroPoint = {
              x: (st.spiroPrev.x + curr.x) * 0.5,
              y: (st.spiroPrev.y + curr.y) * 0.5,
            };
            const start = st.spiroPrevMid ?? st.spiroPrev;
            const segDist = Math.hypot(mid.x - start.x, mid.y - start.y);

            if (segDist > 0.35 && segDist < baseR * 0.6) {
              st.colorPhase += 0.0018;
              const col = samplePalette(palette, st.colorPhase);
              drawSymmetryQuad(
                ctx,
                cx,
                cy,
                start.x,
                start.y,
                st.spiroPrev.x,
                st.spiroPrev.y,
                mid.x,
                mid.y,
                st.folds,
                Math.max(0.85, st.brushWidth * 0.56),
                col,
                palette.core,
                0.42
              );
            }
            st.spiroPrevMid = mid;
          }
          st.spiroPrev = curr;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [drawOverlay]);

  const getLocalCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getLocalCoords(e);
    const st = stateRef.current;
    const cx = st.cssW * 0.5;
    const cy = st.cssH * 0.5;
    const lx = x - cx;
    const ly = y - cy;

    st.isPointerDown = true;
    st.hovering = true;
    st.cursorX = x;
    st.cursorY = y;
    st.lastX = lx;
    st.lastY = ly;
    st.lastMidX = lx;
    st.lastMidY = ly;
    st.spiroPrev = null;
    st.spiroPrevMid = null;
    setDrawing(true);
    setStrokeCount((c) => c + 1);

    // Paint an immediate luminous optical star bead at touch-down
    const palette = getPalette(st.paletteId);
    const col = samplePalette(palette, st.colorPhase);
    drawSymmetryBeads(
      ctx,
      cx,
      cy,
      lx,
      ly,
      st.folds,
      Math.max(1.2, st.brushWidth * 0.68),
      col,
      palette.core,
      0.95
    );

    e.currentTarget.setPointerCapture(e.pointerId);
    drawOverlay();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const { x, y } = getLocalCoords(e);
    const st = stateRef.current;
    st.hovering = true;
    st.cursorX = x;
    st.cursorY = y;

    if (st.isPointerDown) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (ctx) {
        const cx = st.cssW * 0.5;
        const cy = st.cssH * 0.5;
        const lx = x - cx;
        const ly = y - cy;

        const dist = Math.hypot(lx - st.lastX, ly - st.lastY);
        if (dist >= 1.2) {
          const midX = (st.lastX + lx) * 0.5;
          const midY = (st.lastY + ly) * 0.5;

          // Subtle calligraphic velocity taper
          const speedTaper = Math.max(0.68, Math.min(1.22, 1.15 - dist * 0.008));
          const dynamicWidth = Math.max(0.7, st.brushWidth * speedTaper);

          st.colorPhase += Math.min(0.014, dist * 0.00055);
          const palette = getPalette(st.paletteId);
          const col = samplePalette(palette, st.colorPhase);

          drawSymmetryQuad(
            ctx,
            cx,
            cy,
            st.lastMidX,
            st.lastMidY,
            st.lastX,
            st.lastY,
            midX,
            midY,
            st.folds,
            dynamicWidth,
            col,
            palette.core,
            0.96
          );

          st.lastX = lx;
          st.lastY = ly;
          st.lastMidX = midX;
          st.lastMidY = midY;
        }
      }
    }

    drawOverlay();
  };

  const handlePointerUp = () => {
    const st = stateRef.current;
    if (!st.isPointerDown) return;
    st.isPointerDown = false;
    setDrawing(false);
    drawOverlay();
  };

  const handlePointerLeave = () => {
    const st = stateRef.current;
    st.hovering = false;
    drawOverlay();
  };

  const handleGenerateMandala = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const st = stateRef.current;
    const randomRatio = Number((0.2 + Math.random() * 0.56).toFixed(2));
    const nextSeed = Math.random() * 10 + 0.5;

    setSpiroRatio(randomRatio);
    setStrokeCount(0);
    st.spiroRatio = randomRatio;
    st.spiroSeed = nextSeed;
    st.spiroT = 0;
    st.spiroPrev = null;
    st.spiroPrevMid = null;
    st.colorPhase = Math.random();

    renderArtworkMandala(
      ctx,
      st.cssW,
      st.cssH,
      st.folds,
      getPalette(st.paletteId),
      st.brushWidth,
      randomRatio,
      nextSeed
    );
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const st = stateRef.current;
    paintBackdrop(ctx, st.cssW, st.cssH, getPalette(st.paletteId));
    st.spiroPrev = null;
    st.spiroPrevMid = null;
    st.spiroT = 0;
    setStrokeCount(0);
  };

  const handleExportPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const url = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = 'kaleidoscope-art.png';
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setExported(true);
    if (exportTimerRef.current !== null) {
      window.clearTimeout(exportTimerRef.current);
    }
    exportTimerRef.current = window.setTimeout(() => {
      setExported(false);
      exportTimerRef.current = null;
    }, 1800);
  };

  const activePalette = getPalette(paletteId);

  return (
    <section ref={sectionRef} id="kaleido" className="kaleido-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 18 / 光学对称曼陀罗与繁花曲线 · KALEIDOSCOPE &amp; SPIROGRAPH
            </div>
            <h2 className="specimen-title">
              光学万花筒画板 <span className="serif-italic">Kaleidoscope</span>
            </h2>
          </div>
          <p className="specimen-desc">
            在 HiDPI 光学暗房画布上自由拖拽落笔，实时经由多折旋转与轴向镜像反射绽放对称光束；内置参数化繁花齿轮曲线引擎，随时自动织绘几何曼陀罗并导出高清 PNG 壁纸。
          </p>
        </div>

        <div className="kaleido-toolbar">
          <div className="kaleido-toolbar-group">
            <span className="kaleido-group-label">对称折数</span>
            <div className="mode-pills" role="tablist" aria-label="对称折数选择">
              {FOLDS.map((f) => (
                <button
                  key={f}
                  type="button"
                  role="tab"
                  aria-selected={folds === f}
                  className={`mode-pill ${folds === f ? 'active' : ''}`}
                  onClick={() => setFolds(f)}
                >
                  {f} 折
                </button>
              ))}
            </div>
          </div>

          <div className="kaleido-toolbar-group">
            <span className="kaleido-group-label">光学色盘</span>
            <div
              className="mode-pills kaleido-palette-pills"
              role="tablist"
              aria-label="光学色盘选择"
            >
              {PALETTES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={paletteId === p.id}
                  className={`mode-pill kaleido-palette-pill ${paletteId === p.id ? 'active' : ''}`}
                  onClick={() => setPaletteId(p.id)}
                >
                  <span
                    className="kaleido-swatch"
                    style={{ background: p.swatch, color: p.swatch }}
                    aria-hidden="true"
                  />
                  <span>
                    {p.name} · {p.en}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="kaleido-stage-frame">
          <div
            className={`kaleido-stage ${drawing ? 'drawing' : ''}`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onPointerLeave={handlePointerLeave}
          >
            <canvas ref={canvasRef} className="kaleido-canvas" aria-label="光学万花筒与繁花曲线画板" />
            <canvas ref={overlayRef} className="kaleido-overlay" aria-hidden="true" />

            <div className="kaleido-hud-top">
              <span className="kaleido-chip">
                <Compass size={12} color={activePalette.swatch} />
                {folds} 折旋转 + 镜像对称 · {folds * 2} 路光学折射
              </span>
              <span className="kaleido-chip">
                <span
                  className={`kaleido-live-dot ${autoSpiro ? '' : 'paused'}`}
                  aria-hidden="true"
                />
                {drawing
                  ? `手绘光束绘制中 · ${activePalette.name}`
                  : autoSpiro
                    ? `自动繁花织绘中 · 齿比 ${spiroRatio.toFixed(2)}`
                    : `手绘静默模式 · 已落笔 ${strokeCount} 笔`}
              </span>
            </div>
          </div>

          <div className="kaleido-dock">
            <div className="kaleido-sliders">
              <label className="slider-field">
                <span>画笔粗细</span>
                <input
                  type="range"
                  min={0.8}
                  max={8}
                  step={0.2}
                  value={brushWidth}
                  onChange={(e) => setBrushWidth(Number(e.target.value))}
                  aria-label="画笔粗细"
                />
                <span className="kaleido-slider-val">{brushWidth.toFixed(1)}px</span>
              </label>

              <label className="slider-field">
                <span>繁花齿比</span>
                <input
                  type="range"
                  min={0.15}
                  max={0.85}
                  step={0.01}
                  value={spiroRatio}
                  onChange={(e) => setSpiroRatio(Number(e.target.value))}
                  aria-label="繁花齿比"
                />
                <span className="kaleido-slider-val">{spiroRatio.toFixed(2)}</span>
              </label>
            </div>

            <div className="kaleido-actions">
              <button
                type="button"
                className={`dock-icon-btn ${autoSpiro ? 'kaleido-btn-active' : ''}`}
                onClick={() => setAutoSpiro((v) => !v)}
              >
                {autoSpiro ? <Pause size={13} /> : <Play size={13} />}
                {autoSpiro ? '暂停自动繁花' : '开启自动繁花'}
              </button>

              <button
                type="button"
                className="shockwave-btn"
                onClick={handleGenerateMandala}
              >
                <Shuffle size={13} />
                随机画一幅曼陀罗
              </button>

              <button
                type="button"
                className={`dock-icon-btn ${exported ? 'kaleido-btn-exported' : ''}`}
                onClick={handleExportPng}
              >
                {exported ? <Check size={13} /> : <Download size={13} />}
                {exported ? '已导出高清 PNG' : '导出高清 PNG 壁纸'}
              </button>

              <button
                type="button"
                className="dock-icon-btn kaleido-btn-danger"
                onClick={handleClear}
              >
                <Trash2 size={13} />
                清空画布
              </button>
            </div>
          </div>
        </div>

        <div className="kaleido-hint-row">
          <span>
            <Sparkles
              size={11}
              style={{ display: 'inline', verticalAlign: '-1px', marginRight: 6 }}
            />
            INTERACTION: 在暗房画布拖拽落笔自动 2N 重光学镜像折射 · 调节「繁花齿比」实时改变齿轮谐波
          </span>
          <span>HIDPI 2X ADDITIVE OPTICS · HYPOTROCHOID ENGINE · LOSSLESS PNG EXPORT</span>
        </div>
      </div>
    </section>
  );
}
