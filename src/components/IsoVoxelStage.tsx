import { useCallback, useEffect, useRef, useState } from 'react';
import { Box, Hammer, Layers, Shuffle, Sun, Trash2, Waves } from 'lucide-react';
import './IsoVoxelStage.css';

type VoxelStyle = 'cyber' | 'bauhaus' | 'temple';
type EditTool = 'build' | 'demolish';

interface VoxelCell {
  targetH: number;
  currentH: number;
  velH: number;
  colorIdx: number;
  windowSeed: number;
}

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface PaletteSpec {
  label: string;
  backdropTop: string;
  backdropBottom: string;
  gridLine: string;
  baseTile: RGB;
  deckSide: RGB;
  shadowColor: string;
  shadowAlpha: number;
  blocks: RGB[];
  accentColors: string[];
  windowGlow: string[];
  sunTint: RGB;
  ambient: number;
  diffuse: number;
  isLight: boolean;
}

const GRID_SIZE = 10;
const MAX_HEIGHT = 7;
const BASE_SLAB = 0.24;

const PALETTES: Record<VoxelStyle, PaletteSpec> = {
  cyber: {
    label: '赛博霓虹城 · Cyber City',
    backdropTop: '#0e131e',
    backdropBottom: '#06070a',
    gridLine: 'rgba(148, 163, 184, 0.08)',
    baseTile: { r: 24, g: 30, b: 42 },
    deckSide: { r: 15, g: 19, b: 28 },
    shadowColor: '0, 0, 0',
    shadowAlpha: 0.42,
    blocks: [
      { r: 30, g: 37, b: 52 },
      { r: 38, g: 47, b: 64 },
      { r: 24, g: 31, b: 45 },
      { r: 46, g: 56, b: 76 },
    ],
    accentColors: ['#ff5b37', '#38bdf8', '#f59e0b', '#22d3ee'],
    windowGlow: ['rgba(56, 189, 248, 0.85)', 'rgba(255, 91, 55, 0.9)', 'rgba(251, 191, 36, 0.82)'],
    sunTint: { r: 255, g: 214, b: 190 },
    ambient: 0.38,
    diffuse: 0.78,
    isLight: false,
  },
  bauhaus: {
    label: '包豪斯积木 · Bauhaus Light',
    backdropTop: '#f4efe6',
    backdropBottom: '#e7e0d2',
    gridLine: 'rgba(28, 31, 38, 0.075)',
    baseTile: { r: 230, g: 224, b: 211 },
    deckSide: { r: 196, g: 188, b: 173 },
    shadowColor: '34, 29, 22',
    shadowAlpha: 0.2,
    blocks: [
      { r: 230, g: 69, b: 34 }, // Vermilion
      { r: 34, g: 87, b: 191 }, // Cobalt
      { r: 226, g: 168, b: 42 }, // Ochre
      { r: 42, g: 46, b: 56 }, // Charcoal
      { r: 244, g: 240, b: 232 }, // Architectural Plaster
    ],
    accentColors: ['#e64522', '#2257bf', '#e2a82a', '#23262e'],
    windowGlow: ['rgba(255, 250, 240, 0.75)', 'rgba(28, 31, 38, 0.28)'],
    sunTint: { r: 255, g: 247, b: 232 },
    ambient: 0.56,
    diffuse: 0.56,
    isLight: true,
  },
  temple: {
    label: '日落神庙 · Desert Temple',
    backdropTop: '#2c1914',
    backdropBottom: '#130b08',
    gridLine: 'rgba(245, 158, 11, 0.09)',
    baseTile: { r: 84, g: 52, b: 40 },
    deckSide: { r: 54, g: 33, b: 26 },
    shadowColor: '14, 6, 4',
    shadowAlpha: 0.45,
    blocks: [
      { r: 186, g: 94, b: 62 }, // Terracotta
      { r: 214, g: 146, b: 92 }, // Sandstone
      { r: 152, g: 76, b: 54 }, // Baked Clay
      { r: 228, g: 176, b: 112 }, // Golden Stone
    ],
    accentColors: ['#f59e0b', '#fb923c', '#fde047', '#ff5b37'],
    windowGlow: ['rgba(251, 191, 36, 0.9)', 'rgba(255, 115, 55, 0.85)'],
    sunTint: { r: 255, g: 205, b: 138 },
    ambient: 0.4,
    diffuse: 0.76,
    isLight: false,
  },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function shadeColor(base: RGB, factor: number, tint: RGB, tintMix = 0.16): string {
  const r = clamp(Math.round(base.r * factor * (1 - tintMix) + tint.r * factor * tintMix), 0, 255);
  const g = clamp(Math.round(base.g * factor * (1 - tintMix) + tint.g * factor * tintMix), 0, 255);
  const b = clamp(Math.round(base.b * factor * (1 - tintMix) + tint.b * factor * tintMix), 0, 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function pointInPoly(px: number, py: number, pts: readonly [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-7) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function buildSkylineGrid(preset: VoxelStyle): VoxelCell[][] {
  const grid: VoxelCell[][] = [];
  for (let gx = 0; gx < GRID_SIZE; gx++) {
    const row: VoxelCell[] = [];
    for (let gy = 0; gy < GRID_SIZE; gy++) {
      const dx = gx - 4.5;
      const dy = gy - 4.5;
      const dist = Math.hypot(dx, dy);
      let h = 0;

      if (preset === 'temple') {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        if (ring < 1.2) h = 6;
        else if (ring < 2.2) h = 4;
        else if (ring < 3.3) h = 2;
        else if ((gx === 0 || gx === 9) && (gy === 0 || gy === 9)) h = 3;
        else if (gx === 4 || gx === 5 || gy === 4 || gy === 5) h = 1;
        else h = Math.random() < 0.25 ? 1 : 0;
      } else if (preset === 'bauhaus') {
        const cluster =
          (gx >= 1 && gx <= 3 && gy >= 1 && gy <= 3) ||
          (gx >= 5 && gx <= 8 && gy >= 2 && gy <= 5) ||
          (gx >= 2 && gx <= 6 && gy >= 6 && gy <= 8);
        if (gx === 6 && gy === 3) h = 6;
        else if (gx === 2 && gy === 2) h = 5;
        else if (cluster) h = Math.max(1, Math.min(5, Math.round(4.2 - dist * 0.48 + (Math.random() - 0.35) * 2)));
        else h = Math.random() < 0.22 ? 1 : 0;
      } else {
        // Cyber skyline: dramatic central towers + stepped plazas
        const radial = Math.max(0, 5.4 - dist * 0.92);
        const ridge = Math.sin(gx * 0.85) * Math.cos(gy * 0.75) * 1.3;
        const raw = Math.round(radial + ridge + (Math.random() - 0.45) * 1.6);
        h = clamp(raw, 0, MAX_HEIGHT);
        if (gx === 4 && gy === 4) h = 6;
        if (gx === 5 && gy === 3) h = 5;
      }

      row.push({
        targetH: h,
        currentH: 0,
        velH: 0,
        colorIdx: (gx * 3 + gy * 5 + Math.floor(Math.random() * 4)) % 12,
        windowSeed: Math.floor(Math.random() * 1000),
      });
    }
    grid.push(row);
  }
  return grid;
}

function randomizeGrid(grid: VoxelCell[][]): void {
  const cx = 3 + Math.random() * 4;
  const cy = 3 + Math.random() * 4;
  const phase = Math.random() * Math.PI * 2;
  for (let gx = 0; gx < GRID_SIZE; gx++) {
    for (let gy = 0; gy < GRID_SIZE; gy++) {
      const dist = Math.hypot(gx - cx, gy - cy);
      const wave = Math.sin(gx * 0.7 + phase) + Math.cos(gy * 0.7 - phase);
      const h = clamp(Math.round(4.6 - dist * 0.65 + wave * 1.15 + (Math.random() - 0.45) * 1.8), 0, MAX_HEIGHT);
      const cell = grid[gx][gy];
      cell.targetH = h;
      cell.colorIdx = Math.floor(Math.random() * 12);
      cell.windowSeed = Math.floor(Math.random() * 1000);
    }
  }
}

export function IsoVoxelStage() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [stylePreset, setStylePreset] = useState<VoxelStyle>('cyber');
  const [editTool, setEditTool] = useState<EditTool>('build');
  const [waveMode, setWaveMode] = useState<boolean>(false);
  const [sunAngle, setSunAngle] = useState<number>(38);
  const [totalBlocks, setTotalBlocks] = useState<number>(0);
  const [hoverInfo, setHoverInfo] = useState<{ gx: number; gy: number; h: number } | null>(null);

  const gridRef = useRef<VoxelCell[][]>(buildSkylineGrid('cyber'));

  const stateRef = useRef({
    inView: true,
    stylePreset: 'cyber' as VoxelStyle,
    editTool: 'build' as EditTool,
    waveMode: false,
    sunAngle: 38,
    hover: null as { gx: number; gy: number } | null,
    mouseX: 0,
    mouseY: 0,
    pointerInside: false,
    isDragging: false,
    dragButton: 0,
    lastDraggedKey: '',
    // Layout cache updated on resize/frame for exact hit testing
    originX: 400,
    originY: 160,
    tileW: 34,
    tileH: 17,
    unitZ: 24,
  });

  stateRef.current.stylePreset = stylePreset;
  stateRef.current.editTool = editTool;
  stateRef.current.waveMode = waveMode;
  stateRef.current.sunAngle = sunAngle;

  const recountBlocks = useCallback(() => {
    let sum = 0;
    const grid = gridRef.current;
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        sum += grid[gx][gy].targetH;
      }
    }
    setTotalBlocks(sum);
  }, []);

  useEffect(() => {
    recountBlocks();
  }, [recountBlocks]);

  // Auto-pause rendering when section is offscreen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        stateRef.current.inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Project isometric (gx, gy, gz) -> screen (sx, sy)
  const isoToScreen = (gx: number, gy: number, gz: number): [number, number] => {
    const s = stateRef.current;
    const sx = s.originX + (gx - gy) * s.tileW;
    const sy = s.originY + (gx + gy) * s.tileH - gz * s.unitZ;
    return [sx, sy];
  };

  // Front-to-back exact column silhouette hit-test
  const hitTestCell = (mx: number, my: number): { gx: number; gy: number } | null => {
    const grid = gridRef.current;
    const s = stateRef.current;

    for (let sum = (GRID_SIZE - 1) * 2; sum >= 0; sum--) {
      const gxStart = Math.max(0, sum - (GRID_SIZE - 1));
      const gxEnd = Math.min(GRID_SIZE - 1, sum);
      for (let gx = gxStart; gx <= gxEnd; gx++) {
        const gy = sum - gx;
        const cell = grid[gx][gy];
        const h = Math.max(BASE_SLAB, BASE_SLAB + cell.currentH);

        const topN = isoToScreen(gx, gy, h);
        const topE = isoToScreen(gx + 1, gy, h);
        const topS = isoToScreen(gx + 1, gy + 1, h);
        const topW = isoToScreen(gx, gy + 1, h);

        const botE = isoToScreen(gx + 1, gy, 0);
        const botS = isoToScreen(gx + 1, gy + 1, 0);
        const botW = isoToScreen(gx, gy + 1, 0);

        if (
          pointInPoly(mx, my, [topN, topE, topS, topW]) ||
          pointInPoly(mx, my, [topW, topS, botS, botW]) ||
          pointInPoly(mx, my, [topS, topE, botE, botS])
        ) {
          return { gx, gy };
        }
      }
    }

    // Fallback ground-plane inverse projection
    const dx = mx - s.originX;
    const dy = my - s.originY;
    const gx = Math.floor((dx / s.tileW + dy / s.tileH) * 0.5);
    const gy = Math.floor((dy / s.tileH - dx / s.tileW) * 0.5);
    if (gx >= 0 && gx < GRID_SIZE && gy >= 0 && gy < GRID_SIZE) {
      return { gx, gy };
    }
    return null;
  };

  const modifyCell = (gx: number, gy: number, delta: number) => {
    const cell = gridRef.current[gx]?.[gy];
    if (!cell) return;
    const nextH = clamp(cell.targetH + delta, 0, MAX_HEIGHT);
    if (nextH === cell.targetH) return;
    cell.targetH = nextH;
    cell.velH += delta > 0 ? 5.2 : -3.6;
    if (delta > 0 && cell.targetH === 1) {
      cell.colorIdx = Math.floor(Math.random() * 12);
    }
    recountBlocks();
    setHoverInfo({ gx, gy, h: cell.targetH });
  };

  const handleSelectStyle = (nextStyle: VoxelStyle) => {
    setStylePreset(nextStyle);
    const fresh = buildSkylineGrid(nextStyle);
    const cur = gridRef.current;
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        cur[gx][gy].targetH = fresh[gx][gy].targetH;
        cur[gx][gy].colorIdx = fresh[gx][gy].colorIdx;
        cur[gx][gy].windowSeed = fresh[gx][gy].windowSeed;
        cur[gx][gy].velH += 2.2;
      }
    }
    recountBlocks();
  };

  const handleRandomize = () => {
    randomizeGrid(gridRef.current);
    recountBlocks();
  };

  const handleClear = () => {
    const grid = gridRef.current;
    for (let gx = 0; gx < GRID_SIZE; gx++) {
      for (let gy = 0; gy < GRID_SIZE; gy++) {
        grid[gx][gy].targetH = 0;
        grid[gx][gy].velH -= 2.5;
      }
    }
    recountBlocks();
    if (stateRef.current.hover) {
      setHoverInfo({ gx: stateRef.current.hover.gx, gy: stateRef.current.hover.gy, h: 0 });
    }
  };

  // Main HiDPI 60fps Isometric Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 960;
    let h = 540;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let lastTime = performance.now();

    const render = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.004, (now - lastTime) * 0.001));
      lastTime = now;

      const s = stateRef.current;
      if (s.inView) {
        const pal = PALETTES[s.stylePreset];
        const grid = gridRef.current;
        const t = now * 0.001;

        // Compute responsive isometric projection scale
        const fitScale = Math.min(w / (GRID_SIZE * 2.42), h / (GRID_SIZE * 1.48 + 4.4));
        s.tileW = clamp(fitScale, 16, 40);
        s.tileH = s.tileW * 0.5;
        s.unitZ = s.tileW * 0.7;
        s.originX = w * 0.5;
        s.originY = h * 0.5 - GRID_SIZE * s.tileH * 0.52 + s.unitZ * 1.25;

        // 1. Background gradient + crisp architectural drafting grid
        const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
        bgGrad.addColorStop(0, pal.backdropTop);
        bgGrad.addColorStop(1, pal.backdropBottom);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        ctx.strokeStyle = pal.gridLine;
        ctx.lineWidth = 1;
        const step = 36;
        ctx.beginPath();
        for (let x = (w * 0.5) % step; x < w; x += step) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
        }
        for (let y = (h * 0.5) % step; y < h; y += step) {
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
        }
        ctx.stroke();

        // 2. Real 3-face Lambertian sun direction vector
        const rad = (s.sunAngle * Math.PI) / 180;
        const elev = (38 * Math.PI) / 180;
        const lx = Math.cos(elev) * Math.cos(rad);
        const ly = Math.cos(elev) * Math.sin(rad);
        const lz = Math.sin(elev);

        // Outward face normals: Top (0,0,1), Left (+Y -> 0,1,0), Right (+X -> 1,0,0)
        const dTop = pal.ambient + pal.diffuse * Math.max(0, lz);
        const dLeft = pal.ambient + pal.diffuse * Math.max(0, ly);
        const dRight = pal.ambient + pal.diffuse * Math.max(0, lx);

        // Subtle atmospheric sun glow in the sky aligned with sun azimuth
        const sunOrbX = w * 0.5 + (lx - ly) * w * 0.36;
        const sunOrbY = h * 0.24 + (lx + ly) * h * 0.14;
        const sunGlow = ctx.createRadialGradient(sunOrbX, sunOrbY, 8, sunOrbX, sunOrbY, Math.max(w, h) * 0.45);
        sunGlow.addColorStop(
          0,
          pal.isLight
            ? 'rgba(255, 224, 150, 0.26)'
            : s.stylePreset === 'temple'
              ? 'rgba(245, 158, 11, 0.22)'
              : 'rgba(255, 91, 55, 0.14)'
        );
        sunGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = sunGlow;
        ctx.fillRect(0, 0, w, h);

        // 3. Spring-damper height interpolation + Wave Breathing offset
        const displayH: number[][] = Array.from({ length: GRID_SIZE }, () => new Array<number>(GRID_SIZE).fill(0));
        const stiffness = 185;
        const damping = 15.5;

        for (let gx = 0; gx < GRID_SIZE; gx++) {
          for (let gy = 0; gy < GRID_SIZE; gy++) {
            const cell = grid[gx][gy];
            const acc = (cell.targetH - cell.currentH) * stiffness - cell.velH * damping;
            cell.velH += acc * dt;
            cell.currentH += cell.velH * dt;
            if (Math.abs(cell.targetH - cell.currentH) < 0.002 && Math.abs(cell.velH) < 0.002) {
              cell.currentH = cell.targetH;
              cell.velH = 0;
            }

            let waveLift = 0;
            if (s.waveMode) {
              const ambientWave = (Math.sin(gx * 0.55 + t * 2.8) + Math.cos(gy * 0.55 + t * 2.3)) * 0.28 + 0.28;
              waveLift += ambientWave;
              if (s.hover) {
                const dist = Math.hypot(gx - s.hover.gx, gy - s.hover.gy);
                const pianoKey = Math.exp(-(dist * dist) / 4.2) * (1.55 + Math.sin(t * 6.5 - dist * 1.4) * 0.22);
                waveLift += pianoKey;
              }
            }
            displayH[gx][gy] = Math.max(0, cell.currentH + waveLift);
          }
        }

        // 4. Floating island foundation ambient drop shadow + solid stone pedestal
        const pN = isoToScreen(0, 0, -0.42);
        const pE = isoToScreen(GRID_SIZE, 0, -0.42);
        const pS = isoToScreen(GRID_SIZE, GRID_SIZE, -0.42);
        const pW = isoToScreen(0, GRID_SIZE, -0.42);

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(pN[0], pN[1] + 22);
        ctx.lineTo(pE[0], pE[1] + 22);
        ctx.lineTo(pS[0], pS[1] + 28);
        ctx.lineTo(pW[0], pW[1] + 22);
        ctx.closePath();
        ctx.fillStyle = `rgba(${pal.shadowColor}, ${pal.isLight ? 0.16 : 0.55})`;
        ctx.filter = 'blur(14px)';
        ctx.fill();
        ctx.restore();

        // Pedestal thickness walls
        const dTopE = isoToScreen(GRID_SIZE, 0, 0);
        const dTopS = isoToScreen(GRID_SIZE, GRID_SIZE, 0);
        const dTopW = isoToScreen(0, GRID_SIZE, 0);

        ctx.beginPath();
        ctx.moveTo(dTopW[0], dTopW[1]);
        ctx.lineTo(dTopS[0], dTopS[1]);
        ctx.lineTo(pS[0], pS[1]);
        ctx.lineTo(pW[0], pW[1]);
        ctx.closePath();
        ctx.fillStyle = shadeColor(pal.deckSide, Math.max(0.28, dLeft * 0.82), pal.sunTint, 0.1);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(dTopS[0], dTopS[1]);
        ctx.lineTo(dTopE[0], dTopE[1]);
        ctx.lineTo(pE[0], pE[1]);
        ctx.lineTo(pS[0], pS[1]);
        ctx.closePath();
        ctx.fillStyle = shadeColor(pal.deckSide, Math.max(0.28, dRight * 0.82), pal.sunTint, 0.1);
        ctx.fill();

        // 5. Cast ground shadows projected onto the base deck from the live sun angle
        const shadowScale = 0.72;
        const shDx = clamp((-lx / (lz + 0.15)) * shadowScale, -1.6, 1.6);
        const shDy = clamp((-ly / (lz + 0.15)) * shadowScale, -1.6, 1.6);

        ctx.save();
        // Clip cast shadows softly to slightly beyond island bounds
        const clipPad = 1.6;
        const cN = isoToScreen(-clipPad, -clipPad, BASE_SLAB);
        const cE = isoToScreen(GRID_SIZE + clipPad, -clipPad, BASE_SLAB);
        const cS = isoToScreen(GRID_SIZE + clipPad, GRID_SIZE + clipPad, BASE_SLAB);
        const cW = isoToScreen(-clipPad, GRID_SIZE + clipPad, BASE_SLAB);
        ctx.beginPath();
        ctx.moveTo(cN[0], cN[1]);
        ctx.lineTo(cE[0], cE[1]);
        ctx.lineTo(cS[0], cS[1]);
        ctx.lineTo(cW[0], cW[1]);
        ctx.closePath();
        ctx.clip();

        ctx.fillStyle = `rgba(${pal.shadowColor}, ${pal.shadowAlpha * 0.55})`;
        for (let gx = 0; gx < GRID_SIZE; gx++) {
          for (let gy = 0; gy < GRID_SIZE; gy++) {
            const elevH = displayH[gx][gy];
            if (elevH < 0.08) continue;
            const ox = shDx * elevH * 0.52;
            const oy = shDy * elevH * 0.52;

            // Project shadow footprint polygon from cell corners to offset corners
            const q0 = isoToScreen(gx, gy, BASE_SLAB);
            const q1 = isoToScreen(gx + 1, gy, BASE_SLAB);
            const q2 = isoToScreen(gx + 1, gy + 1, BASE_SLAB);
            const q3 = isoToScreen(gx, gy + 1, BASE_SLAB);

            const s0 = isoToScreen(gx + ox, gy + oy, BASE_SLAB);
            const s1 = isoToScreen(gx + 1 + ox, gy + oy, BASE_SLAB);
            const s2 = isoToScreen(gx + 1 + ox, gy + 1 + oy, BASE_SLAB);
            const s3 = isoToScreen(gx + ox, gy + 1 + oy, BASE_SLAB);

            // Draw cast parallelogram shadow hull
            ctx.beginPath();
            ctx.moveTo(q0[0], q0[1]);
            ctx.lineTo(q1[0], q1[1]);
            ctx.lineTo(q2[0], q2[1]);
            ctx.lineTo(q3[0], q3[1]);
            ctx.closePath();
            ctx.fill();

            ctx.beginPath();
            ctx.moveTo(s0[0], s0[1]);
            ctx.lineTo(s1[0], s1[1]);
            ctx.lineTo(s2[0], s2[1]);
            ctx.lineTo(s3[0], s3[1]);
            ctx.closePath();
            ctx.fill();

            // Connect mid-span for tall columns
            const m0 = isoToScreen(gx + ox * 0.5, gy + oy * 0.5, BASE_SLAB);
            const m1 = isoToScreen(gx + 1 + ox * 0.5, gy + oy * 0.5, BASE_SLAB);
            const m2 = isoToScreen(gx + 1 + ox * 0.5, gy + 1 + oy * 0.5, BASE_SLAB);
            const m3 = isoToScreen(gx + ox * 0.5, gy + 1 + oy * 0.5, BASE_SLAB);
            ctx.beginPath();
            ctx.moveTo(m0[0], m0[1]);
            ctx.lineTo(m1[0], m1[1]);
            ctx.lineTo(m2[0], m2[1]);
            ctx.lineTo(m3[0], m3[1]);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();

        // 6. Painter's Algorithm Back-to-Front Voxel Column Rendering
        for (let sum = 0; sum <= (GRID_SIZE - 1) * 2; sum++) {
          const gxStart = Math.max(0, sum - (GRID_SIZE - 1));
          const gxEnd = Math.min(GRID_SIZE - 1, sum);

          for (let gx = gxStart; gx <= gxEnd; gx++) {
            const gy = sum - gx;
            const cell = grid[gx][gy];
            const blockH = displayH[gx][gy];
            const totalZ = BASE_SLAB + blockH;
            const isElevated = blockH > 0.06;
            const isHovered = s.hover !== null && s.hover.gx === gx && s.hover.gy === gy;

            // Directional neighbor occlusion check (casts subtle shadow from sun-facing neighbor)
            const sunNX = Math.round(gx + (lx > 0.22 ? 1 : lx < -0.22 ? -1 : 0));
            const sunNY = Math.round(gy + (ly > 0.22 ? 1 : ly < -0.22 ? -1 : 0));
            const neighborH =
              sunNX >= 0 && sunNX < GRID_SIZE && sunNY >= 0 && sunNY < GRID_SIZE ? displayH[sunNX][sunNY] : 0;
            const occ = neighborH > blockH + 0.6 ? 0.84 : 1.0;

            const baseRgb = isElevated ? pal.blocks[cell.colorIdx % pal.blocks.length] : pal.baseTile;
            const accentHex = pal.accentColors[cell.colorIdx % pal.accentColors.length];

            const topN = isoToScreen(gx, gy, totalZ);
            const topE = isoToScreen(gx + 1, gy, totalZ);
            const topS = isoToScreen(gx + 1, gy + 1, totalZ);
            const topW = isoToScreen(gx, gy + 1, totalZ);

            const botE = isoToScreen(gx + 1, gy, 0);
            const botS = isoToScreen(gx + 1, gy + 1, 0);
            const botW = isoToScreen(gx, gy + 1, 0);

            // Left Face (+Y normal)
            ctx.beginPath();
            ctx.moveTo(topW[0], topW[1]);
            ctx.lineTo(topS[0], topS[1]);
            ctx.lineTo(botS[0], botS[1]);
            ctx.lineTo(botW[0], botW[1]);
            ctx.closePath();
            ctx.fillStyle = shadeColor(baseRgb, dLeft * occ, pal.sunTint, 0.16);
            ctx.fill();

            // Right Face (+X normal)
            ctx.beginPath();
            ctx.moveTo(topS[0], topS[1]);
            ctx.lineTo(topE[0], topE[1]);
            ctx.lineTo(botE[0], botE[1]);
            ctx.lineTo(botS[0], botS[1]);
            ctx.closePath();
            ctx.fillStyle = shadeColor(baseRgb, dRight * occ, pal.sunTint, 0.16);
            ctx.fill();

            // Top Face (+Z normal)
            ctx.beginPath();
            ctx.moveTo(topN[0], topN[1]);
            ctx.lineTo(topE[0], topE[1]);
            ctx.lineTo(topS[0], topS[1]);
            ctx.lineTo(topW[0], topW[1]);
            ctx.closePath();
            ctx.fillStyle = shadeColor(baseRgb, dTop * occ, pal.sunTint, 0.22);
            ctx.fill();

            // Subtle crisp architectural bevel seams
            ctx.strokeStyle = pal.isLight ? 'rgba(24, 27, 34, 0.14)' : 'rgba(255, 255, 255, 0.08)';
            ctx.lineWidth = 0.75;
            ctx.stroke();

            // Floor-level story grooves & glowing architectural windows on elevated towers
            if (isElevated && blockH >= 0.75) {
              const floors = Math.floor(blockH);
              for (let f = 0; f < floors; f++) {
                const zMid = BASE_SLAB + f + 0.52;
                const winH = 0.22;

                if (s.stylePreset === 'cyber') {
                  // Left-face neon window ribbon
                  const litL = (cell.windowSeed + f * 17 + gx * 3) % 5 !== 0;
                  if (litL) {
                    const wl0 = isoToScreen(gx + 0.18, gy + 1, zMid + winH);
                    const wl1 = isoToScreen(gx + 0.82, gy + 1, zMid + winH);
                    const wl2 = isoToScreen(gx + 0.82, gy + 1, zMid - winH);
                    const wl3 = isoToScreen(gx + 0.18, gy + 1, zMid - winH);
                    ctx.beginPath();
                    ctx.moveTo(wl0[0], wl0[1]);
                    ctx.lineTo(wl1[0], wl1[1]);
                    ctx.lineTo(wl2[0], wl2[1]);
                    ctx.lineTo(wl3[0], wl3[1]);
                    ctx.closePath();
                    ctx.fillStyle = pal.windowGlow[(cell.windowSeed + f) % pal.windowGlow.length];
                    ctx.fill();
                  }

                  // Right-face segmented windows
                  const litR = (cell.windowSeed + f * 23 + gy * 7) % 4 !== 0;
                  if (litR) {
                    const wr0 = isoToScreen(gx + 1, gy + 0.2, zMid + winH);
                    const wr1 = isoToScreen(gx + 1, gy + 0.8, zMid + winH);
                    const wr2 = isoToScreen(gx + 1, gy + 0.8, zMid - winH);
                    const wr3 = isoToScreen(gx + 1, gy + 0.2, zMid - winH);
                    ctx.beginPath();
                    ctx.moveTo(wr0[0], wr0[1]);
                    ctx.lineTo(wr1[0], wr1[1]);
                    ctx.lineTo(wr2[0], wr2[1]);
                    ctx.lineTo(wr3[0], wr3[1]);
                    ctx.closePath();
                    ctx.fillStyle = pal.windowGlow[(cell.windowSeed + f + 1) % pal.windowGlow.length];
                    ctx.fill();
                  }
                } else if (s.stylePreset === 'temple') {
                  // Warm recessed torch alcoves / sandstone trim lines
                  const zLine = BASE_SLAB + f + 0.96;
                  const a0 = isoToScreen(gx, gy + 1, zLine);
                  const a1 = isoToScreen(gx + 1, gy + 1, zLine);
                  const a2 = isoToScreen(gx + 1, gy, zLine);
                  ctx.beginPath();
                  ctx.moveTo(a0[0], a0[1]);
                  ctx.lineTo(a1[0], a1[1]);
                  ctx.lineTo(a2[0], a2[1]);
                  ctx.strokeStyle = 'rgba(255, 224, 150, 0.22)';
                  ctx.lineWidth = 0.9;
                  ctx.stroke();

                  if ((cell.windowSeed + f) % 3 === 0) {
                    const glowPt = isoToScreen(gx + 0.5, gy + 1, zMid);
                    ctx.beginPath();
                    ctx.arc(glowPt[0], glowPt[1], Math.max(1.8, s.tileW * 0.08), 0, Math.PI * 2);
                    ctx.fillStyle = 'rgba(251, 191, 36, 0.88)';
                    ctx.fill();
                  }
                } else if (s.stylePreset === 'bauhaus') {
                  // Crisp horizontal architectural story reveals
                  const zLine = BASE_SLAB + f + 0.98;
                  const b0 = isoToScreen(gx, gy + 1, zLine);
                  const b1 = isoToScreen(gx + 1, gy + 1, zLine);
                  const b2 = isoToScreen(gx + 1, gy, zLine);
                  ctx.beginPath();
                  ctx.moveTo(b0[0], b0[1]);
                  ctx.lineTo(b1[0], b1[1]);
                  ctx.lineTo(b2[0], b2[1]);
                  ctx.strokeStyle = 'rgba(255, 252, 245, 0.28)';
                  ctx.lineWidth = 0.85;
                  ctx.stroke();
                }
              }

              // Glowing / accented rooftop cap on medium-to-tall towers
              if (blockH >= 1.7) {
                const inset = 0.22;
                const rN = isoToScreen(gx + inset, gy + inset, totalZ + 0.02);
                const rE = isoToScreen(gx + 1 - inset, gy + inset, totalZ + 0.02);
                const rS = isoToScreen(gx + 1 - inset, gy + 1 - inset, totalZ + 0.02);
                const rW = isoToScreen(gx + inset, gy + 1 - inset, totalZ + 0.02);

                ctx.beginPath();
                ctx.moveTo(rN[0], rN[1]);
                ctx.lineTo(rE[0], rE[1]);
                ctx.lineTo(rS[0], rS[1]);
                ctx.lineTo(rW[0], rW[1]);
                ctx.closePath();

                if (s.stylePreset === 'cyber') {
                  const pulse = 0.65 + 0.35 * Math.sin(t * 3.2 + cell.windowSeed);
                  ctx.save();
                  ctx.fillStyle = accentHex;
                  ctx.globalAlpha = 0.25 + pulse * 0.55;
                  ctx.shadowColor = accentHex;
                  ctx.shadowBlur = 12;
                  ctx.fill();
                  ctx.restore();
                  ctx.strokeStyle = accentHex;
                  ctx.lineWidth = 1.2;
                  ctx.stroke();
                } else if (s.stylePreset === 'temple') {
                  const ember = 0.72 + 0.28 * Math.sin(t * 4.0 + cell.windowSeed);
                  ctx.save();
                  ctx.fillStyle = '#fbbf24';
                  ctx.globalAlpha = 0.35 + ember * 0.45;
                  ctx.shadowColor = '#f59e0b';
                  ctx.shadowBlur = 10;
                  ctx.fill();
                  ctx.restore();
                } else {
                  // Bauhaus crisp geometric skylight inset
                  ctx.fillStyle = 'rgba(255, 250, 240, 0.36)';
                  ctx.fill();
                  ctx.strokeStyle = 'rgba(24, 27, 34, 0.22)';
                  ctx.lineWidth = 0.9;
                  ctx.stroke();
                }
              }
            }

            // Clean hover highlight wireframe + build preview ghost outline
            if (isHovered) {
              const hlColor =
                s.editTool === 'demolish' ? '#f59e0b' : pal.isLight ? '#e64522' : '#ff5b37';

              ctx.save();
              ctx.beginPath();
              ctx.moveTo(topN[0], topN[1]);
              ctx.lineTo(topE[0], topE[1]);
              ctx.lineTo(topS[0], topS[1]);
              ctx.lineTo(topW[0], topW[1]);
              ctx.closePath();
              ctx.fillStyle = s.editTool === 'demolish' ? 'rgba(245, 158, 11, 0.22)' : 'rgba(255, 91, 55, 0.22)';
              ctx.fill();
              ctx.strokeStyle = hlColor;
              ctx.lineWidth = 2;
              ctx.stroke();

              // Ghost cap showing next +1 height when in build mode
              if (s.editTool === 'build' && cell.targetH < MAX_HEIGHT) {
                const gZ = totalZ + 1;
                const gN = isoToScreen(gx, gy, gZ);
                const gE = isoToScreen(gx + 1, gy, gZ);
                const gS = isoToScreen(gx + 1, gy + 1, gZ);
                const gW = isoToScreen(gx, gy + 1, gZ);

                ctx.setLineDash([4, 4]);
                ctx.beginPath();
                ctx.moveTo(gN[0], gN[1]);
                ctx.lineTo(gE[0], gE[1]);
                ctx.lineTo(gS[0], gS[1]);
                ctx.lineTo(gW[0], gW[1]);
                ctx.closePath();
                ctx.strokeStyle = hlColor;
                ctx.globalAlpha = 0.72;
                ctx.lineWidth = 1.25;
                ctx.stroke();
              }
              ctx.restore();
            }
          }
        }

        // 7. Mini Sun Azimuth Compass Indicator (top-right inside canvas)
        const compR = 24;
        const compX = w - 42;
        const compY = 74;
        ctx.save();
        ctx.beginPath();
        ctx.arc(compX, compY, compR, 0, Math.PI * 2);
        ctx.fillStyle = pal.isLight ? 'rgba(250, 247, 240, 0.85)' : 'rgba(10, 12, 18, 0.72)';
        ctx.fill();
        ctx.strokeStyle = pal.isLight ? 'rgba(24, 27, 34, 0.18)' : 'rgba(255, 255, 255, 0.16)';
        ctx.lineWidth = 1;
        ctx.stroke();

        const sxDir = (lx - ly) * 0.72;
        const syDir = (lx + ly) * 0.5;
        const norm = Math.hypot(sxDir, syDir) || 1;
        const dotX = compX + (sxDir / norm) * (compR - 5);
        const dotY = compY + (syDir / norm) * (compR - 5);

        ctx.beginPath();
        ctx.moveTo(compX, compY);
        ctx.lineTo(dotX, dotY);
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(dotX, dotY, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = '#fbbf24';
        ctx.shadowColor = '#f59e0b';
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const s = stateRef.current;
    s.mouseX = mx;
    s.mouseY = my;
    s.pointerInside = true;

    const hit = hitTestCell(mx, my);
    s.hover = hit;

    if (hit) {
      const cell = gridRef.current[hit.gx][hit.gy];
      setHoverInfo((prev) =>
        prev && prev.gx === hit.gx && prev.gy === hit.gy && prev.h === cell.targetH
          ? prev
          : { gx: hit.gx, gy: hit.gy, h: cell.targetH }
      );

      if (s.isDragging) {
        const key = `${hit.gx},${hit.gy}`;
        if (key !== s.lastDraggedKey) {
          s.lastDraggedKey = key;
          const delta = s.dragButton === 2 || s.editTool === 'demolish' ? -1 : 1;
          modifyCell(hit.gx, hit.gy, delta);
        }
      }
    } else {
      setHoverInfo((prev) => (prev === null ? prev : null));
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const hit = hitTestCell(mx, my);
    const s = stateRef.current;
    s.isDragging = true;
    s.dragButton = e.button;

    if (hit) {
      s.hover = hit;
      s.lastDraggedKey = `${hit.gx},${hit.gy}`;
      const delta = e.button === 2 || s.editTool === 'demolish' ? -1 : 1;
      modifyCell(hit.gx, hit.gy, delta);
    }
  };

  const handlePointerUp = () => {
    stateRef.current.isDragging = false;
    stateRef.current.lastDraggedKey = '';
  };

  const handlePointerLeave = () => {
    stateRef.current.pointerInside = false;
    stateRef.current.isDragging = false;
    stateRef.current.lastDraggedKey = '';
    stateRef.current.hover = null;
    setHoverInfo(null);
  };

  return (
    <section ref={sectionRef} id="voxel" className="voxel-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 16 / 等距 3D 体素与动态光照 · ISOMETRIC VOXEL BUILDER</div>
            <h2 className="specimen-title">
              等距体素光影积木台 <span className="serif-italic">Isometric Voxel</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯 HiDPI 2D Canvas 构建的 10×10 等距 3D 体素微缩岛屿：采用真实三面 Lambertian 法线光照与实时地面投影，搭配弹簧阻尼高度插值与波浪呼吸律动，左键堆叠、右键随时拆除。
          </p>
        </div>

        <div className="voxel-toolbar">
          <div className="mode-pills" role="tablist" aria-label="建筑风格预设">
            {(Object.keys(PALETTES) as VoxelStyle[]).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={stylePreset === key}
                className={`mode-pill ${stylePreset === key ? 'active' : ''}`}
                onClick={() => handleSelectStyle(key)}
              >
                {PALETTES[key].label}
              </button>
            ))}
          </div>

          <div className="voxel-controls-group">
            <button
              type="button"
              className={`dock-icon-btn ${editTool === 'build' ? 'active' : ''}`}
              onClick={() => setEditTool('build')}
            >
              <Box size={13} />
              堆叠模式
            </button>

            <button
              type="button"
              className={`dock-icon-btn ${editTool === 'demolish' ? 'active' : ''}`}
              onClick={() => setEditTool('demolish')}
            >
              <Hammer size={13} />
              拆除模式
            </button>

            <button
              type="button"
              className={`dock-icon-btn ${waveMode ? 'wave-active' : ''}`}
              onClick={() => setWaveMode((w) => !w)}
            >
              <Waves size={13} />
              {waveMode ? '波浪呼吸：开' : '波浪呼吸：关'}
            </button>

            <label className="slider-field voxel-sun-slider">
              <Sun size={13} color="#f59e0b" />
              <span>太阳光照角度</span>
              <input
                type="range"
                min={0}
                max={360}
                step={1}
                value={sunAngle}
                onChange={(e) => setSunAngle(Number(e.target.value))}
                aria-label="太阳光照角度"
              />
              <span className="voxel-sun-readout">{sunAngle}°</span>
            </label>

            <button type="button" className="shockwave-btn" onClick={handleRandomize}>
              <Shuffle size={12} />
              随机生成地形
            </button>

            <button type="button" className="dock-icon-btn" onClick={handleClear}>
              <Trash2 size={13} />
              清空地基
            </button>
          </div>
        </div>

        <div
          className={`voxel-stage theme-${stylePreset}`}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          onContextMenu={(e) => e.preventDefault()}
        >
          <canvas ref={canvasRef} className="voxel-canvas" aria-hidden="true" />

          <div className="voxel-hud-top">
            <span className="voxel-chip">
              <span className={`voxel-chip-dot ${editTool === 'demolish' ? 'demolish' : ''}`} />
              {editTool === 'build' ? '堆叠方块模式 · 左键 +1 / 右键 -1' : '拆除方块模式 · 左键或右键 -1'}
            </span>

            <span className="voxel-chip">
              <Layers size={12} />
              已建体素：{totalBlocks} 块 · SUN {sunAngle}°
            </span>
          </div>

          <div className="voxel-hud-bottom">
            <span className="voxel-chip">
              {hoverInfo
                ? `目标坐标 (${hoverInfo.gx}, ${hoverInfo.gy}) · 当前高度 ${hoverInfo.h}/${MAX_HEIGHT}`
                : '悬停任意网格并点击或拖拽以建造 / 拆除体素'}
            </span>
            <span className="voxel-chip">
              {waveMode ? 'WAVE PIANO RIPPLE · ON' : 'LAMBERTIAN 3-FACE SHADING · 10×10 GRID'}
            </span>
          </div>
        </div>

        <div className="voxel-hint-row">
          <span>支持按住鼠标连续刷涂建造；右键点击任意立柱可随时快捷拆除一层。</span>
          <span>拖动「太阳光照角度」可实时观测三面法线明暗与投影角度变化。</span>
        </div>
      </div>
    </section>
  );
}
