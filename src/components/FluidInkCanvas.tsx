import { useEffect, useRef, useState } from 'react';
import { Droplets, Flame, Sparkles, Trash2, Waves } from 'lucide-react';
import './FluidInkCanvas.css';

type FluidThemeId = 'neon' | 'ink' | 'aurora' | 'gold';
type RgbTuple = readonly [number, number, number];

interface ThemeConfig {
  id: FluidThemeId;
  label: string;
  swatchClass: string;
  bg: RgbTuple;
  subtractive: boolean;
  palette: readonly RgbTuple[];
  badgeDesc: string;
}

const SIM_W = 112;
const SIM_H = 64;
const CELL_COUNT = SIM_W * SIM_H;
const PRESSURE_ITERS = 4;
const MAX_SPEED = 11;

const THEMES: readonly ThemeConfig[] = [
  {
    id: 'neon',
    label: '霓虹光焰 · Neon Plasma',
    swatchClass: 'fluid-swatch-neon',
    bg: [6, 7, 11],
    subtractive: false,
    palette: [
      [1.0, 0.34, 0.16],
      [0.98, 0.64, 0.12],
      [0.18, 0.78, 1.0],
      [1.0, 0.22, 0.38],
      [0.24, 0.92, 0.76],
    ],
    badgeDesc: '暗夜等离子光焰 · 加法荧光散射',
  },
  {
    id: 'ink',
    label: '东方水墨 · Sumi Ink',
    swatchClass: 'fluid-swatch-ink',
    bg: [244, 241, 232],
    subtractive: true,
    // Absorption vectors on warm Xuan paper (#f4f1e8): deep pine-soot sumi ink & cinnabar seal-red
    palette: [
      [0.96, 0.94, 0.89],
      [0.82, 0.80, 0.75],
      [0.14, 0.95, 0.98],
      [0.92, 0.89, 0.82],
      [0.72, 0.66, 0.58],
    ],
    badgeDesc: '宣纸松烟墨韵 · 朱砂比尔-朗伯吸收',
  },
  {
    id: 'aurora',
    label: '极光星雾 · Aurora Mist',
    swatchClass: 'fluid-swatch-aurora',
    bg: [4, 10, 14],
    subtractive: false,
    palette: [
      [0.08, 0.82, 0.74],
      [0.20, 0.74, 0.98],
      [0.12, 0.92, 0.58],
      [0.96, 0.78, 0.36],
      [0.10, 0.56, 0.72],
    ],
    badgeDesc: '冰川青绿极光 · 丝绸卷云星雾',
  },
  {
    id: 'gold',
    label: '熔金流沙 · Molten Gold',
    swatchClass: 'fluid-swatch-gold',
    bg: [8, 7, 5],
    subtractive: false,
    palette: [
      [1.0, 0.68, 0.14],
      [0.98, 0.86, 0.48],
      [0.92, 0.38, 0.08],
      [0.86, 0.56, 0.12],
      [1.0, 0.76, 0.28],
    ],
    badgeDesc: '黑曜石熔金流体 · 琥珀金属流沙',
  },
];

const THEME_MAP: Record<FluidThemeId, ThemeConfig> = {
  neon: THEMES[0],
  ink: THEMES[1],
  aurora: THEMES[2],
  gold: THEMES[3],
};

function setBnd(b: number, field: Float32Array): void {
  const w = SIM_W;
  const h = SIM_H;
  const lastX = w - 1;
  const lastY = h - 1;

  for (let x = 1; x < lastX; x++) {
    field[x] = b === 2 ? -field[w + x] : b === 3 ? 0 : field[w + x];
    field[lastY * w + x] =
      b === 2 ? -field[(lastY - 1) * w + x] : b === 3 ? 0 : field[(lastY - 1) * w + x];
  }

  for (let y = 1; y < lastY; y++) {
    const row = y * w;
    field[row] = b === 1 ? -field[row + 1] : b === 3 ? 0 : field[row + 1];
    field[row + lastX] =
      b === 1 ? -field[row + lastX - 1] : b === 3 ? 0 : field[row + lastX - 1];
  }

  field[0] = 0.5 * (field[1] + field[w]);
  field[lastX] = 0.5 * (field[lastX - 1] + field[w + lastX]);
  field[lastY * w] = 0.5 * (field[lastY * w + 1] + field[(lastY - 1) * w]);
  field[lastY * w + lastX] =
    0.5 * (field[lastY * w + lastX - 1] + field[(lastY - 1) * w + lastX]);
}

function project(
  vx: Float32Array,
  vy: Float32Array,
  p: Float32Array,
  div: Float32Array
): void {
  const w = SIM_W;
  const h = SIM_H;

  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      div[i] = -0.5 * (vx[i + 1] - vx[i - 1] + (vy[i + w] - vy[i - w]));
      p[i] = 0;
    }
  }
  setBnd(0, div);
  setBnd(0, p);

  for (let iter = 0; iter < PRESSURE_ITERS; iter++) {
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const i = row + x;
        p[i] = (div[i] + p[i - 1] + p[i + 1] + p[i - w] + p[i + w]) * 0.25;
      }
    }
    setBnd(0, p);
  }

  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      vx[i] -= 0.5 * (p[i + 1] - p[i - 1]);
      vy[i] -= 0.5 * (p[i + w] - p[i - w]);
    }
  }
  setBnd(1, vx);
  setBnd(2, vy);
}

function advect(
  b: number,
  dst: Float32Array,
  src: Float32Array,
  u: Float32Array,
  v: Float32Array,
  dtScale: number,
  damping: number
): void {
  const w = SIM_W;
  const h = SIM_H;
  const maxX = w - 1.5;
  const maxY = h - 1.5;

  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      let bx = x - dtScale * u[i];
      let by = y - dtScale * v[i];
      if (bx < 0.5) bx = 0.5;
      else if (bx > maxX) bx = maxX;
      if (by < 0.5) by = 0.5;
      else if (by > maxY) by = maxY;

      const i0 = bx | 0;
      const i1 = i0 + 1;
      const j0 = by | 0;
      const j1 = j0 + 1;
      const s1 = bx - i0;
      const s0 = 1 - s1;
      const t1 = by - j0;
      const t0 = 1 - t1;

      const r0 = j0 * w;
      const r1 = j1 * w;
      const val =
        (s0 * (t0 * src[r0 + i0] + t1 * src[r1 + i0]) +
          s1 * (t0 * src[r0 + i1] + t1 * src[r1 + i1])) *
        damping;

      dst[i] = val > 0.0005 || val < -0.0005 ? val : 0;
    }
  }
  setBnd(b, dst);
}

function applyVorticityConfinement(
  vx: Float32Array,
  vy: Float32Array,
  curl: Float32Array,
  strength: number,
  dtScale: number
): void {
  if (strength <= 0.001) return;
  const w = SIM_W;
  const h = SIM_H;

  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      curl[i] = 0.5 * (vy[i + 1] - vy[i - 1] - (vx[i + w] - vx[i - w]));
    }
  }

  const eps = strength * 0.018 * dtScale;
  for (let y = 2; y < h - 2; y++) {
    const row = y * w;
    for (let x = 2; x < w - 2; x++) {
      const i = row + x;
      const dx = Math.abs(curl[i + 1]) - Math.abs(curl[i - 1]);
      const dy = Math.abs(curl[i + w]) - Math.abs(curl[i - w]);
      const len = Math.hypot(dx, dy) + 1e-5;
      const nx = dx / len;
      const ny = dy / len;
      const c = curl[i];

      let nvx = vx[i] + ny * c * eps;
      let nvy = vy[i] - nx * c * eps;

      if (nvx > MAX_SPEED) nvx = MAX_SPEED;
      else if (nvx < -MAX_SPEED) nvx = -MAX_SPEED;
      if (nvy > MAX_SPEED) nvy = MAX_SPEED;
      else if (nvy < -MAX_SPEED) nvy = -MAX_SPEED;

      vx[i] = nvx;
      vy[i] = nvy;
    }
  }
}

export function FluidInkCanvas() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [theme, setTheme] = useState<FluidThemeId>('neon');
  const [dissipation, setDissipation] = useState(0.7);
  const [vorticity, setVorticity] = useState(22);
  const [brushSize, setBrushSize] = useState(3.6);
  const [autoEmitter, setAutoEmitter] = useState(true);
  const [pressing, setPressing] = useState(false);

  const stateRef = useRef({
    inView: true,
    theme: 'neon' as FluidThemeId,
    dissipation: 0.7,
    vorticity: 22,
    brushSize: 3.6,
    autoEmitter: true,
    pressing: false,
    hasPointer: false,
    lastGridX: 0,
    lastGridY: 0,
    colorCursor: 0,
  });

  stateRef.current.theme = theme;
  stateRef.current.dissipation = dissipation;
  stateRef.current.vorticity = vorticity;
  stateRef.current.brushSize = brushSize;
  stateRef.current.autoEmitter = autoEmitter;

  const actionsRef = useRef({
    splatLine: (_x0: number, _y0: number, _x1: number, _y1: number, _boost: number) => {},
    splatRadial: (_gx: number, _gy: number, _strength: number) => {},
    triggerFiveBursts: () => {},
    clearAll: () => {},
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const section = sectionRef.current;
    if (!canvas || !section) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const offCanvas = document.createElement('canvas');
    offCanvas.width = SIM_W;
    offCanvas.height = SIM_H;
    const offCtx = offCanvas.getContext('2d');
    if (!offCtx) return;

    const imgData = offCtx.createImageData(SIM_W, SIM_H);
    const pixels = imgData.data;

    // Precompute subtle tactile Xuan paper grain for Sumi Ink theme
    const paperGrain = new Float32Array(CELL_COUNT);
    for (let i = 0; i < CELL_COUNT; i++) {
      const x = i % SIM_W;
      const y = (i / SIM_W) | 0;
      const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      paperGrain[i] = (hash - Math.floor(hash) - 0.5) * 7.0;
    }

    // Double-buffered simulation fields
    let vx = new Float32Array(CELL_COUNT);
    let vy = new Float32Array(CELL_COUNT);
    let vx0 = new Float32Array(CELL_COUNT);
    let vy0 = new Float32Array(CELL_COUNT);

    let r = new Float32Array(CELL_COUNT);
    let g = new Float32Array(CELL_COUNT);
    let b = new Float32Array(CELL_COUNT);
    let r0 = new Float32Array(CELL_COUNT);
    let g0 = new Float32Array(CELL_COUNT);
    let b0 = new Float32Array(CELL_COUNT);

    const curl = new Float32Array(CELL_COUNT);
    const div = new Float32Array(CELL_COUNT);
    const p = new Float32Array(CELL_COUNT);

    const pickThemeColor = (phaseShift = 0): RgbTuple => {
      const cfg = THEME_MAP[stateRef.current.theme];
      const pal = cfg.palette;
      const raw = (stateRef.current.colorCursor + phaseShift) % pal.length;
      const idxA = Math.floor(raw + pal.length) % pal.length;
      const idxB = (idxA + 1) % pal.length;
      const frac = raw - Math.floor(raw);
      const ca = pal[idxA];
      const cb = pal[idxB];
      return [
        ca[0] + (cb[0] - ca[0]) * frac,
        ca[1] + (cb[1] - ca[1]) * frac,
        ca[2] + (cb[2] - ca[2]) * frac,
      ];
    };

    const addSplat = (
      gx: number,
      gy: number,
      fx: number,
      fy: number,
      col: RgbTuple,
      radius: number,
      dyeGain: number
    ) => {
      const rad = Math.max(1.2, radius);
      const rSq = rad * rad;
      const minX = Math.max(1, Math.floor(gx - rad * 2.1));
      const maxX = Math.min(SIM_W - 2, Math.ceil(gx + rad * 2.1));
      const minY = Math.max(1, Math.floor(gy - rad * 2.1));
      const maxY = Math.min(SIM_H - 2, Math.ceil(gy + rad * 2.1));

      for (let y = minY; y <= maxY; y++) {
        const dy = y - gy;
        const dy2 = dy * dy;
        const row = y * SIM_W;
        for (let x = minX; x <= maxX; x++) {
          const dx = x - gx;
          const dist2 = dx * dx + dy2;
          if (dist2 > rSq * 4.2) continue;
          const falloff = Math.exp(-dist2 / rSq);
          const i = row + x;

          let nvx = vx[i] + fx * falloff;
          let nvy = vy[i] + fy * falloff;
          if (nvx > MAX_SPEED) nvx = MAX_SPEED;
          else if (nvx < -MAX_SPEED) nvx = -MAX_SPEED;
          if (nvy > MAX_SPEED) nvy = MAX_SPEED;
          else if (nvy < -MAX_SPEED) nvy = -MAX_SPEED;

          vx[i] = nvx;
          vy[i] = nvy;
          r[i] = Math.min(5.0, r[i] + col[0] * dyeGain * falloff);
          g[i] = Math.min(5.0, g[i] + col[1] * dyeGain * falloff);
          b[i] = Math.min(5.0, b[i] + col[2] * dyeGain * falloff);
        }
      }
    };

    const splatRadial = (gx: number, gy: number, strength = 1.0) => {
      const petals = 7;
      const baseAngle = Math.random() * Math.PI * 2;
      const radius = stateRef.current.brushSize * 1.15;
      for (let k = 0; k < petals; k++) {
        const angle = baseAngle + (k / petals) * Math.PI * 2;
        const swirl = angle + 0.35;
        const speed = (2.8 + Math.random() * 1.6) * strength;
        const ox = gx + Math.cos(angle) * 2.0;
        const oy = gy + Math.sin(angle) * 2.0;
        const col = pickThemeColor(k * 0.72);
        addSplat(
          ox,
          oy,
          Math.cos(swirl) * speed,
          Math.sin(swirl) * speed,
          col,
          radius,
          1.25 * strength
        );
      }
      stateRef.current.colorCursor += 1.3;
    };

    const triggerFiveBursts = () => {
      const anchors: readonly [number, number][] = [
        [SIM_W * 0.22, SIM_H * 0.34],
        [SIM_W * 0.78, SIM_H * 0.32],
        [SIM_W * 0.5, SIM_H * 0.52],
        [SIM_W * 0.3, SIM_H * 0.7],
        [SIM_W * 0.72, SIM_H * 0.68],
      ];
      anchors.forEach(([ax, ay], idx) => {
        const jx = ax + (Math.random() - 0.5) * 10;
        const jy = ay + (Math.random() - 0.5) * 8;
        stateRef.current.colorCursor += 0.95 + idx * 0.4;
        splatRadial(jx, jy, 1.15);
      });
    };

    const splatLine = (x0: number, y0: number, x1: number, y1: number, boost: number) => {
      const dx = x1 - x0;
      const dy = y1 - y0;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.min(18, Math.ceil(dist * 0.85)));
      const col = pickThemeColor(0);
      const forceScale = Math.min(5.2, (0.48 + dist * 0.28) * boost);
      const invDist = dist > 0.001 ? 1 / dist : 0;
      const fx = dx * invDist * forceScale;
      const fy = dy * invDist * forceScale;
      const radius = stateRef.current.brushSize * (boost > 1.2 ? 1.12 : 0.9);
      const dyeGain = (0.42 + Math.min(0.85, dist * 0.14)) * boost;

      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        addSplat(x0 + dx * t, y0 + dy * t, fx, fy, col, radius, dyeGain / Math.sqrt(steps));
      }
      stateRef.current.colorCursor += 0.045 * boost;
    };

    const clearAll = () => {
      vx.fill(0);
      vy.fill(0);
      vx0.fill(0);
      vy0.fill(0);
      r.fill(0);
      g.fill(0);
      b.fill(0);
      r0.fill(0);
      g0.fill(0);
      b0.fill(0);
    };

    actionsRef.current = {
      splatLine,
      splatRadial,
      triggerFiveBursts,
      clearAll,
    };

    // Resize canvas cleanly to device pixel ratio
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const targetW = Math.max(1, Math.floor(rect.width * dpr));
      const targetH = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Seed an immediate graceful opening swirl so the canvas is alive on frame 1
    splatRadial(SIM_W * 0.34, SIM_H * 0.48, 1.05);
    splatRadial(SIM_W * 0.66, SIM_H * 0.52, 1.05);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let simTime = 0;
    let lastNow = performance.now();
    let rafId = 0;

    const renderFrame = () => {
      const cfg = THEME_MAP[stateRef.current.theme];
      const [bgR, bgG, bgB] = cfg.bg;

      if (cfg.subtractive) {
        // Beer-Lambert subtractive ink absorption on warm Xuan rice paper
        for (let i = 0; i < CELL_COUNT; i++) {
          const grain = paperGrain[i];
          const pR = bgR + grain;
          const pG = bgG + grain * 0.95;
          const pB = bgB + grain * 0.85;
          const tr = Math.exp(-r[i] * 1.55);
          const tg = Math.exp(-g[i] * 1.55);
          const tb = Math.exp(-b[i] * 1.55);

          const pIdx = i * 4;
          pixels[pIdx] = pR * tr;
          pixels[pIdx + 1] = pG * tg;
          pixels[pIdx + 2] = pB * tb;
          pixels[pIdx + 3] = 255;
        }
      } else {
        // Soft exponential HDR tone-mapping with subtle incandescent core lift
        for (let i = 0; i < CELL_COUNT; i++) {
          const cr = r[i];
          const cg = g[i];
          const cb = b[i];
          const energy = (cr + cg + cb) * 0.3333;
          const core = Math.max(0, energy - 1.35) * 0.14;

          const outR = 1 - Math.exp(-(cr + core) * 1.38);
          const outG = 1 - Math.exp(-(cg + core) * 1.38);
          const outB = 1 - Math.exp(-(cb + core) * 1.38);

          const pIdx = i * 4;
          pixels[pIdx] = bgR + (255 - bgR) * outR;
          pixels[pIdx + 1] = bgG + (255 - bgG) * outG;
          pixels[pIdx + 2] = bgB + (255 - bgB) * outB;
          pixels[pIdx + 3] = 255;
        }
      }

      offCtx.putImageData(imgData, 0, 0);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(offCanvas, 0, 0, canvas.width, canvas.height);
    };

    const step = (now: number) => {
      if (!stateRef.current.inView) {
        rafId = 0;
        return;
      }

      const rawDt = Math.min(0.033, Math.max(0.004, (now - lastNow) / 1000));
      lastNow = now;
      const dtScale = rawDt * 60 * (reducedMotion ? 0.45 : 1);
      simTime += rawDt * (reducedMotion ? 0.45 : 1);

      const st = stateRef.current;

      // Gentle orbiting dual vortex emitters keep the fluid alive continuously
      if (st.autoEmitter) {
        const t1 = simTime * 0.62;
        const e1x = SIM_W * (0.32 + 0.14 * Math.cos(t1));
        const e1y = SIM_H * (0.5 + 0.24 * Math.sin(t1 * 1.35));
        const a1 = t1 * 1.45 + 0.9;
        const c1 = pickThemeColor(simTime * 0.28);
        addSplat(
          e1x,
          e1y,
          Math.cos(a1) * 1.45,
          Math.sin(a1) * 1.45,
          c1,
          Math.max(2.4, st.brushSize * 0.82),
          0.34
        );

        const t2 = simTime * 0.54 + Math.PI;
        const e2x = SIM_W * (0.68 + 0.14 * Math.cos(t2));
        const e2y = SIM_H * (0.5 + 0.24 * Math.sin(t2 * 1.25));
        const a2 = -t2 * 1.35 + 2.2;
        const c2 = pickThemeColor(simTime * 0.28 + 2.1);
        addSplat(
          e2x,
          e2y,
          Math.cos(a2) * 1.45,
          Math.sin(a2) * 1.45,
          c2,
          Math.max(2.4, st.brushSize * 0.82),
          0.34
        );
      }

      // 1. Curl vorticity confinement
      applyVorticityConfinement(vx, vy, curl, st.vorticity, dtScale);

      // 2. Semi-Lagrangian velocity self-advection + gentle damping
      advect(1, vx0, vx, vx, vy, dtScale, 0.988);
      advect(2, vy0, vy, vx, vy, dtScale, 0.988);
      let tmp = vx;
      vx = vx0;
      vx0 = tmp;
      tmp = vy;
      vy = vy0;
      vy0 = tmp;

      // 3. Incompressibility projection (4 Gauss-Seidel passes)
      project(vx, vy, p, div);

      // 4. Semi-Lagrangian RGB dye advection + configurable dissipation
      const dyeDecay = Math.pow(Math.max(0.92, 1 - st.dissipation * 0.0145), dtScale);
      advect(3, r0, r, vx, vy, dtScale, dyeDecay);
      advect(3, g0, g, vx, vy, dtScale, dyeDecay);
      advect(3, b0, b, vx, vy, dtScale, dyeDecay);
      tmp = r;
      r = r0;
      r0 = tmp;
      tmp = g;
      g = g0;
      g0 = tmp;
      tmp = b;
      b = b0;
      b0 = tmp;

      // 5. Render smooth upscaled display canvas
      renderFrame();

      rafId = requestAnimationFrame(step);
    };

    const startLoop = () => {
      if (rafId !== 0) return;
      lastNow = performance.now();
      rafId = requestAnimationFrame(step);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    // Pause simulation completely when scrolled offscreen; inView initializes true
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? false;
        stateRef.current.inView = visible;
        if (visible) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.02 }
    );
    io.observe(section);

    startLoop();

    return () => {
      stopLoop();
      io.disconnect();
      ro.disconnect();
    };
  }, []);

  const toGridCoords = (e: React.PointerEvent<HTMLDivElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    const gx = Math.max(1, Math.min(SIM_W - 2, nx * SIM_W));
    const gy = Math.max(1, Math.min(SIM_H - 2, ny * SIM_H));
    return [gx, gy];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const [gx, gy] = toGridCoords(e);
    stateRef.current.pressing = true;
    stateRef.current.hasPointer = true;
    stateRef.current.lastGridX = gx;
    stateRef.current.lastGridY = gy;
    setPressing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    actionsRef.current.splatRadial(gx, gy, 0.85);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const [gx, gy] = toGridCoords(e);
    const st = stateRef.current;
    if (!st.hasPointer) {
      st.hasPointer = true;
      st.lastGridX = gx;
      st.lastGridY = gy;
      return;
    }
    const boost = st.pressing ? 1.55 : 0.92;
    actionsRef.current.splatLine(st.lastGridX, st.lastGridY, gx, gy, boost);
    st.lastGridX = gx;
    st.lastGridY = gy;
  };

  const handlePointerUp = () => {
    stateRef.current.pressing = false;
    setPressing(false);
  };

  const handlePointerLeave = () => {
    stateRef.current.hasPointer = false;
    stateRef.current.pressing = false;
    setPressing(false);
  };

  const handleThemeSelect = (nextTheme: FluidThemeId) => {
    const prevSubtractive = THEME_MAP[stateRef.current.theme].subtractive;
    const nextSubtractive = THEME_MAP[nextTheme].subtractive;
    setTheme(nextTheme);
    stateRef.current.theme = nextTheme;
    if (prevSubtractive !== nextSubtractive) {
      actionsRef.current.clearAll();
      actionsRef.current.splatRadial(SIM_W * 0.36, SIM_H * 0.48, 1.05);
      actionsRef.current.splatRadial(SIM_W * 0.64, SIM_H * 0.52, 1.05);
    } else {
      actionsRef.current.splatRadial(SIM_W * 0.5, SIM_H * 0.5, 0.95);
    }
  };

  const activeTheme = THEME_MAP[theme];

  return (
    <section ref={sectionRef} id="fluid" className="fluid-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 13 / 实时流体烟雾与东方水墨 · INTERACTIVE FLUID SIMULATION
            </div>
            <h2 className="specimen-title">
              流体烟雾与水墨画板 <span className="serif-italic">Fluid Ink</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯 CPU 二维欧拉网格实时求解 Navier-Stokes 稳定流体方程（零 WebGL 上下文）：结合半拉格朗日平流、压力散度投影与旋度涡量约束，轻滑笔尖即可挥洒霓虹光焰或宣纸水墨漩涡。
          </p>
        </div>

        <div className="fluid-toolbar">
          <div className="mode-pills fluid-theme-pills" role="tablist" aria-label="流体视觉主题">
            {THEMES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={item.id === theme}
                className={`mode-pill fluid-theme-pill ${item.id === theme ? 'active' : ''}`}
                onClick={() => handleThemeSelect(item.id)}
              >
                <span className={`fluid-swatch ${item.swatchClass}`} aria-hidden="true" />
                {item.label}
              </button>
            ))}
          </div>

          <div className="fluid-action-group">
            <button
              type="button"
              className={`dock-icon-btn ${autoEmitter ? 'active' : ''}`}
              aria-pressed={autoEmitter}
              onClick={() => setAutoEmitter((prev) => !prev)}
            >
              <span className={`fluid-emitter-dot ${autoEmitter ? 'on' : ''}`} aria-hidden="true" />
              <Droplets size={13} />
              {autoEmitter ? '自动喷泉：开' : '自动喷泉：关'}
            </button>

            <button
              type="button"
              className="shockwave-btn"
              onClick={() => actionsRef.current.triggerFiveBursts()}
            >
              <Sparkles size={13} />
              随机泼墨爆发
            </button>

            <button
              type="button"
              className="dock-icon-btn"
              onClick={() => actionsRef.current.clearAll()}
            >
              <Trash2 size={13} />
              清空画布
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          className={`fluid-stage theme-${theme} ${pressing ? 'pressing' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
        >
          <canvas ref={canvasRef} className="fluid-canvas" aria-hidden="true" />

          <div className="fluid-hud-top">
            <span className="fluid-chip">
              <Waves size={12} color={theme === 'ink' ? '#c42c1c' : '#ff5b37'} />
              {SIM_W}×{SIM_H} 欧拉网格 · {PRESSURE_ITERS} 次压力投影 · 零 WEBGL
            </span>
            <span className="fluid-chip">
              <Flame size={12} color={theme === 'ink' ? '#c42c1c' : '#f59e0b'} />
              {pressing ? '强力笔触涡流注入中…' : activeTheme.badgeDesc}
            </span>
          </div>

          <div className="fluid-ink-seal" aria-hidden="true">
            墨
          </div>
        </div>

        <div className="fluid-controls-bar">
          <div className="fluid-sliders">
            <label className="slider-field">
              <span>消散速度</span>
              <input
                type="range"
                min={0.2}
                max={2.4}
                step={0.1}
                value={dissipation}
                onChange={(e) => setDissipation(Number(e.target.value))}
                aria-label="消散速度"
              />
              <span className="fluid-slider-val">{dissipation.toFixed(1)}</span>
            </label>

            <label className="slider-field">
              <span>漩涡强度</span>
              <input
                type="range"
                min={0}
                max={40}
                step={1}
                value={vorticity}
                onChange={(e) => setVorticity(Number(e.target.value))}
                aria-label="漩涡强度"
              />
              <span className="fluid-slider-val">{vorticity}</span>
            </label>

            <label className="slider-field">
              <span>笔刷半径</span>
              <input
                type="range"
                min={1.5}
                max={7.5}
                step={0.5}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                aria-label="笔刷半径"
              />
              <span className="fluid-slider-val">{brushSize.toFixed(1)}</span>
            </label>
          </div>

          <div className="fluid-meta">
            <span>VORTICITY CONFINEMENT</span>
            <span>·</span>
            <span>SEMI-LAGRANGIAN ADVECTION</span>
          </div>
        </div>

        <div className="fluid-hint-row">
          <span>INTERACTION: 悬停轻扫即生烟雾尾迹 · 按住拖拽挥洒浓墨漩涡 · 点击任意处绽放涟漪</span>
          <span>OFFSCREEN 2D UPSCALING · AUTO-PAUSE WHEN OFFSCREEN</span>
        </div>
      </div>
    </section>
  );
}
