import { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Compass,
  Layers,
  Radar,
  RefreshCw,
} from 'lucide-react';
import './TopoTerrain.css';

type MapStyle = 'radar' | 'kraft';
type SculptMode = 'raise' | 'carve';

interface TerrainSeed {
  ox: number;
  oz: number;
  rot: number;
  freqScale: number;
  ridgeWeight: number;
}

interface HudTelemetry {
  peakMeters: number;
  cursorMeters: number | null;
  cursorCoord: string;
}

const COLS = 44;
const ROWS = 28;
const VERT_COUNT = COLS * ROWS;

const WORLD_W = 2.3;
const WORLD_D = 1.56;
const BASE_DATUM = -0.34;
const CONTOUR_LEVELS = [-0.2, -0.05, 0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1.0, 1.15, 1.3];

function createSeed(index?: number): TerrainSeed {
  const r = index !== undefined ? index * 1.6180339 : Math.random() * 100;
  return {
    ox: Math.sin(r * 2.13 + 0.7) * 38 + 14.3,
    oz: Math.cos(r * 1.71 + 1.4) * 38 - 9.6,
    rot: (r * 0.83) % (Math.PI * 2),
    freqScale: 1.55 + ((Math.sin(r * 3.7) + 1) * 0.22),
    ridgeWeight: 0.54 + ((Math.cos(r * 2.9) + 1) * 0.12),
  };
}

function hash2(ix: number, iz: number): number {
  const h = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return h - Math.floor(h);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;

  // Quintic smoothstep for artifact-free ridges and normals
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);

  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);

  return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
}

function sampleTerrainNoise(
  u: number,
  v: number,
  seed: TerrainSeed,
  time: number
): number {
  const cosR = Math.cos(seed.rot);
  const sinR = Math.sin(seed.rot);
  const rx = (u * cosR - v * sinR) * seed.freqScale;
  const rz = (u * sinR + v * cosR) * seed.freqScale;

  // Gentle organic tectonic drift
  const driftX = time * 0.085;
  const driftZ = time * 0.055;

  let amp = 0.54;
  let freq = 1.0;
  let ridgeSum = 0;
  let smoothSum = 0;
  let norm = 0;

  for (let oct = 0; oct < 4; oct++) {
    const nx = rx * freq + seed.ox + driftX * (1 + oct * 0.28);
    const nz = rz * freq + seed.oz + driftZ * (1 + oct * 0.2);
    const n = valueNoise2D(nx, nz);

    // Folded ridge noise for crisp alpine crests
    const ridge = 1 - Math.abs(n * 2 - 1);
    ridgeSum += ridge * ridge * amp;
    smoothSum += n * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.04;
  }

  const ridgeVal = ridgeSum / norm;
  const smoothVal = smoothSum / norm;
  const blended = ridgeVal * seed.ridgeWeight + smoothVal * (1 - seed.ridgeWeight);

  // Sculpt a subtle central massif bias so peaks frame dramatically inside the slab
  const dist2 = u * u * 0.62 + v * v * 0.72;
  const massif = Math.exp(-dist2 * 1.15) * 0.42;

  return (blended - 0.36) * 1.38 + massif;
}

function clamp(val: number, min: number, max: number): number {
  return val < min ? min : val > max ? max : val;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRGB(
  c1: readonly [number, number, number],
  c2: readonly [number, number, number],
  t: number
): [number, number, number] {
  const k = clamp(t, 0, 1);
  return [
    c1[0] + (c2[0] - c1[0]) * k,
    c1[1] + (c2[1] - c1[1]) * k,
    c1[2] + (c2[2] - c1[2]) * k,
  ];
}

// Hypsometric color ramps for Dark Radar & Swiss Cartography
function getRadarSurfaceColor(hNorm: number, shade: number, radarGlow: number): string {
  const low: [number, number, number] = [9, 18, 30];
  const mid: [number, number, number] = [14, 46, 66];
  const ridge: [number, number, number] = [36, 98, 122];
  const peak: [number, number, number] = [184, 68, 48];

  let base: [number, number, number];
  if (hNorm < 0.38) {
    base = lerpRGB(low, mid, hNorm / 0.38);
  } else if (hNorm < 0.74) {
    base = lerpRGB(mid, ridge, (hNorm - 0.38) / 0.36);
  } else {
    base = lerpRGB(ridge, peak, (hNorm - 0.74) / 0.26);
  }

  const light = 0.62 + shade * 0.62;
  const r = clamp(Math.round(base[0] * light + radarGlow * 48), 0, 255);
  const g = clamp(Math.round(base[1] * light + radarGlow * 132), 0, 255);
  const b = clamp(Math.round(base[2] * light + radarGlow * 168), 0, 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function getKraftSurfaceColor(hNorm: number, shade: number, radarGlow: number): string {
  const valley: [number, number, number] = [228, 221, 204];
  const slope: [number, number, number] = [237, 231, 216];
  const upland: [number, number, number] = [243, 238, 226];
  const summit: [number, number, number] = [251, 248, 241];

  let base: [number, number, number];
  if (hNorm < 0.35) {
    base = lerpRGB(valley, slope, hNorm / 0.35);
  } else if (hNorm < 0.72) {
    base = lerpRGB(slope, upland, (hNorm - 0.35) / 0.37);
  } else {
    base = lerpRGB(upland, summit, (hNorm - 0.72) / 0.28);
  }

  // Swiss northwest directional relief shading
  const relief = 0.85 + (shade - 0.5) * 0.28;
  const r = clamp(Math.round(base[0] * relief + radarGlow * 14), 0, 255);
  const g = clamp(Math.round(base[1] * relief - radarGlow * 16), 0, 255);
  const b = clamp(Math.round(base[2] * relief - radarGlow * 24), 0, 255);
  return `rgb(${r}, ${g}, ${b})`;
}

function getContourColor(
  levelIndex: number,
  style: MapStyle,
  radarGlow: number
): { stroke: string; width: number } {
  const isIndexLine = levelIndex % 3 === 0;
  const t = levelIndex / Math.max(1, CONTOUR_LEVELS.length - 1);

  if (style === 'radar') {
    if (radarGlow > 0.2) {
      const alpha = clamp(0.55 + radarGlow * 0.45, 0, 1);
      return {
        stroke: t > 0.72
          ? `rgba(255, 168, 128, ${alpha.toFixed(3)})`
          : `rgba(186, 238, 255, ${alpha.toFixed(3)})`,
        width: isIndexLine ? 1.8 : 1.15,
      };
    }
    if (t > 0.76) {
      return {
        stroke: isIndexLine ? 'rgba(255, 108, 72, 0.94)' : 'rgba(255, 138, 92, 0.68)',
        width: isIndexLine ? 1.55 : 0.95,
      };
    }
    if (t > 0.52) {
      return {
        stroke: isIndexLine ? 'rgba(245, 178, 66, 0.84)' : 'rgba(104, 214, 255, 0.58)',
        width: isIndexLine ? 1.4 : 0.9,
      };
    }
    return {
      stroke: isIndexLine ? 'rgba(56, 189, 248, 0.86)' : 'rgba(56, 189, 248, 0.44)',
      width: isIndexLine ? 1.35 : 0.82,
    };
  }

  // Swiss Cartography — crisp dark sepia minor lines & vermilion/espresso index contours
  if (radarGlow > 0.25) {
    return {
      stroke: `rgba(201, 64, 36, ${(0.62 + radarGlow * 0.36).toFixed(3)})`,
      width: isIndexLine ? 1.7 : 1.05,
    };
  }
  if (isIndexLine) {
    return {
      stroke: t > 0.62 ? 'rgba(196, 58, 32, 0.88)' : 'rgba(46, 36, 27, 0.78)',
      width: 1.45,
    };
  }
  return {
    stroke: 'rgba(72, 59, 45, 0.46)',
    width: 0.85,
  };
}

export function TopoTerrain() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [mapStyle, setMapStyle] = useState<MapStyle>('radar');
  const [sculptMode, setSculptMode] = useState<SculptMode>('raise');
  const [radarEnabled, setRadarEnabled] = useState<boolean>(true);
  const [relief, setRelief] = useState<number>(1.0);
  const [pitchDeg, setPitchDeg] = useState<number>(40);
  const [isSculpting, setIsSculpting] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<HudTelemetry>({
    peakMeters: 2480,
    cursorMeters: null,
    cursorCoord: 'STANDBY',
  });

  const simRef = useRef({
    inView: true,
    mapStyle: 'radar' as MapStyle,
    sculptMode: 'raise' as SculptMode,
    radarEnabled: true,
    relief: 1.0,
    pitchDeg: 40,
    width: 960,
    height: 540,
    time: 0,
    radarRadius: 0.25,

    // Seed morphing for smooth mountain regeneration
    seedCurrent: createSeed(1),
    seedPrev: createSeed(1),
    morphProgress: 1,

    // Persistent user-sculpted elevation offset field (44 x 28)
    sculptField: new Float32Array(VERT_COUNT),
    sculptSnapshot: new Float32Array(VERT_COUNT),

    // Reusable per-frame geometry buffers (zero GC allocation in rAF)
    heights: new Float32Array(VERT_COUNT),
    projX: new Float32Array(VERT_COUNT),
    projY: new Float32Array(VERT_COUNT),
    shades: new Float32Array(VERT_COUNT),

    // Cursor state on terrain plane
    pointerInside: false,
    pointerDown: false,
    pointerPxX: 0,
    pointerPxY: 0,
    hoverWX: 0,
    hoverWZ: 0,
    hoverStrength: 0,
    hoverOnTerrain: false,
    lastHudSync: 0,
  });

  simRef.current.mapStyle = mapStyle;
  simRef.current.sculptMode = sculptMode;
  simRef.current.radarEnabled = radarEnabled;
  simRef.current.relief = relief;
  simRef.current.pitchDeg = pitchDeg;

  const handleReseed = () => {
    const sim = simRef.current;
    sim.seedPrev = sim.seedCurrent;
    sim.seedCurrent = createSeed();
    sim.sculptSnapshot.set(sim.sculptField);
    sim.sculptField.fill(0);
    sim.morphProgress = 0;
  };

  // Auto-pause via IntersectionObserver
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        simRef.current.inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Main HiDPI 3D Topographic Contour Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = simRef.current;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sim.width = w;
      sim.height = h;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Pre-allocated contour crossing scratch buffer (up to 4 intersections per quad)
    const segX = new Float32Array(4);
    const segY = new Float32Array(4);

    let rafId = 0;
    let lastNow = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;

      if (sim.inView) {
        const w = sim.width;
        const h = sim.height;
        const style = sim.mapStyle;
        sim.time += dt;

        if (sim.morphProgress < 1) {
          sim.morphProgress = Math.min(1, sim.morphProgress + dt * 1.75);
        }
        const morphEase =
          1 - Math.pow(1 - sim.morphProgress, 3);

        // Advance sweeping radar ring
        const maxRadarR = Math.hypot(WORLD_W * 0.56, WORLD_D * 0.56) * 1.18;
        if (sim.radarEnabled) {
          sim.radarRadius += dt * 0.62;
          if (sim.radarRadius > maxRadarR) {
            sim.radarRadius = 0.04;
          }
        }

        // Camera projection parameters
        const pitchRad = (sim.pitchDeg * Math.PI) / 180;
        const sinP = Math.sin(pitchRad);
        const cosP = Math.cos(pitchRad);
        const camDist = 3.25;
        const focal = Math.min(w * 0.86, h * 1.48);
        const cx = w * 0.5;
        const cy = h * 0.555;

        const projectPoint = (wx: number, wy: number, wz: number): [number, number] => {
          const camZ = -wy * sinP + wz * cosP + camDist;
          const camY = -wy * cosP - wz * sinP;
          const scale = focal / Math.max(0.4, camZ);
          return [cx + wx * scale, cy + camY * scale];
        };

        // Ray-plane intersection for cursor on y = 0 datum plane
        let targetOnTerrain = false;
        if (sim.pointerInside) {
          const nx = (sim.pointerPxX - cx) / focal;
          const ny = (sim.pointerPxY - cy) / focal;
          const denom = ny * cosP + sinP;
          if (denom > 0.1) {
            const hitZ = (-ny * camDist) / denom;
            const hitCamZ = hitZ * cosP + camDist;
            const hitX = nx * hitCamZ;
            const marginX = WORLD_W * 0.56;
            const marginZ = WORLD_D * 0.56;
            if (Math.abs(hitX) <= marginX && Math.abs(hitZ) <= marginZ) {
              const clampedX = clamp(hitX, -WORLD_W * 0.5, WORLD_W * 0.5);
              const clampedZ = clamp(hitZ, -WORLD_D * 0.5, WORLD_D * 0.5);
              const follow = Math.min(1, dt * 22);
              sim.hoverWX = sim.hoverOnTerrain ? lerp(sim.hoverWX, clampedX, follow) : clampedX;
              sim.hoverWZ = sim.hoverOnTerrain ? lerp(sim.hoverWZ, clampedZ, follow) : clampedZ;
              targetOnTerrain = true;
            }
          }
        }
        sim.hoverOnTerrain = targetOnTerrain;
        const desiredStrength = targetOnTerrain ? 1 : 0;
        sim.hoverStrength += (desiredStrength - sim.hoverStrength) * Math.min(1, dt * 11);

        // Apply persistent sculpting while pointer is dragged/pressed
        const sculptDir = sim.sculptMode === 'raise' ? 1 : -1;
        const brushRadius = 0.34;
        const invBrush2 = 1 / (2 * brushRadius * brushRadius);

        if (sim.pointerDown && targetOnTerrain) {
          const rate = dt * 1.15 * sculptDir;
          for (let r = 0; r < ROWS; r++) {
            const v = (r / (ROWS - 1)) * 2 - 1;
            const wz = v * (WORLD_D * 0.5);
            const dz = wz - sim.hoverWZ;
            const dz2 = dz * dz;
            if (dz2 > brushRadius * brushRadius * 9) continue;
            const rowOff = r * COLS;
            for (let c = 0; c < COLS; c++) {
              const u = (c / (COLS - 1)) * 2 - 1;
              const wx = u * (WORLD_W * 0.5);
              const dx = wx - sim.hoverWX;
              const d2 = dx * dx + dz2;
              if (d2 < brushRadius * brushRadius * 9) {
                const influence = Math.exp(-d2 * invBrush2);
                const idx = rowOff + c;
                sim.sculptField[idx] = clamp(sim.sculptField[idx] + influence * rate, -1.15, 1.35);
              }
            }
          }
        }

        // 1. Evaluate 44 x 28 elevation field + project every vertex
        const heights = sim.heights;
        const projX = sim.projX;
        const projY = sim.projY;
        const shades = sim.shades;
        const amp = 0.56 * sim.relief;
        const hoverAmp = (sim.pointerDown ? 0.32 : 0.44) * sim.hoverStrength * sculptDir;
        const hoverSigma2 = 2 * 0.29 * 0.29;

        let maxH = -Infinity;

        for (let r = 0; r < ROWS; r++) {
          const v = (r / (ROWS - 1)) * 2 - 1;
          const wz = v * (WORLD_D * 0.5);
          const rowOff = r * COLS;

          for (let c = 0; c < COLS; c++) {
            const u = (c / (COLS - 1)) * 2 - 1;
            const wx = u * (WORLD_W * 0.5);
            const idx = rowOff + c;

            let nVal = sampleTerrainNoise(u, v, sim.seedCurrent, sim.time);
            if (sim.morphProgress < 1) {
              const prevVal = sampleTerrainNoise(u, v, sim.seedPrev, sim.time);
              nVal = lerp(prevVal, nVal, morphEase);
            }

            let sculptVal = sim.sculptField[idx];
            if (sim.morphProgress < 1) {
              sculptVal = lerp(sim.sculptSnapshot[idx], sculptVal, morphEase);
            }

            // Live Gaussian peak/valley directly under cursor
            let hoverOffset = 0;
            if (sim.hoverStrength > 0.005) {
              const dx = wx - sim.hoverWX;
              const dz = wz - sim.hoverWZ;
              const d2 = dx * dx + dz * dz;
              if (d2 < 1.1) {
                hoverOffset = Math.exp(-d2 / hoverSigma2) * hoverAmp;
              }
            }

            const wy = clamp(nVal * amp + sculptVal * 0.55 + hoverOffset, BASE_DATUM + 0.04, 1.48);
            heights[idx] = wy;
            if (wy > maxH) maxH = wy;

            const camZ = -wy * sinP + wz * cosP + camDist;
            const camY = -wy * cosP - wz * sinP;
            const scale = focal / Math.max(0.4, camZ);
            projX[idx] = cx + wx * scale;
            projY[idx] = cy + camY * scale;
          }
        }

        // Compute directional hillshading normals across the grid
        const stepX = WORLD_W / (COLS - 1);
        const stepZ = WORLD_D / (ROWS - 1);
        // Northwest high-angle cartographic light vector (normalized)
        const lx = -0.56;
        const ly = 0.72;
        const lz = 0.41;

        for (let r = 0; r < ROWS; r++) {
          const rPrev = r > 0 ? r - 1 : r;
          const rNext = r < ROWS - 1 ? r + 1 : r;
          const rowOff = r * COLS;
          for (let c = 0; c < COLS; c++) {
            const cPrev = c > 0 ? c - 1 : c;
            const cNext = c < COLS - 1 ? c + 1 : c;
            const dhdx = (heights[rowOff + cNext] - heights[rowOff + cPrev]) / (stepX * (cNext - cPrev));
            const dhdz = (heights[rNext * COLS + c] - heights[rPrev * COLS + c]) / (stepZ * (rNext - rPrev));
            // Surface normal (-dhdx, 1, -dhdz)
            const invLen = 1 / Math.hypot(dhdx, 1, dhdz);
            const dot = (-dhdx * lx + 1 * ly - dhdz * lz) * invLen;
            shades[rowOff + c] = clamp(dot * 0.5 + 0.5, 0, 1);
          }
        }

        // 2. Backdrop & Cartographic Frame
        if (style === 'radar') {
          const bg = ctx.createRadialGradient(cx, cy * 0.92, 16, cx, cy, Math.max(w, h) * 0.78);
          bg.addColorStop(0, '#0c1624');
          bg.addColorStop(0.56, '#070b13');
          bg.addColorStop(1, '#04060a');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);

          // Subtle background tactical coordinates grid
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.045)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          const gridStep = 48;
          for (let x = gridStep; x < w; x += gridStep) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
          }
          for (let y = gridStep; y < h; y += gridStep) {
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
          }
          ctx.stroke();
        } else {
          const bg = ctx.createRadialGradient(cx, cy * 0.95, 24, cx, cy, Math.max(w, h) * 0.8);
          bg.addColorStop(0, '#f5f1e6');
          bg.addColorStop(0.65, '#f1ece0');
          bg.addColorStop(1, '#e5ddcb');
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);

          // Classic Swiss cartographic hairline graticule
          ctx.strokeStyle = 'rgba(72, 58, 42, 0.065)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          const gridStep = 56;
          for (let x = gridStep; x < w; x += gridStep) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
          }
          for (let y = gridStep; y < h; y += gridStep) {
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
          }
          ctx.stroke();

          // Subtle Swiss neatline border
          ctx.strokeStyle = 'rgba(66, 54, 40, 0.16)';
          ctx.lineWidth = 1;
          ctx.strokeRect(10, 10, w - 20, h - 20);
        }

        // 3. Draw 3D Terrain Slab Back-to-Front (ROWS-2 down to 0 so wz goes +far to -near)
        const radarBandWidth = 0.14;
        const radarR = sim.radarRadius;
        const radarOn = sim.radarEnabled;

        for (let r = ROWS - 2; r >= 0; r--) {
          const vMid = ((r + 0.5) / (ROWS - 1)) * 2 - 1;
          const wzMid = vMid * (WORLD_D * 0.5);
          const rowA = (r + 1) * COLS; // farther row
          const rowB = r * COLS;       // nearer row

          for (let c = 0; c < COLS - 1; c++) {
            const i0 = rowA + c;     // far-left
            const i1 = rowA + c + 1; // far-right
            const i2 = rowB + c + 1; // near-right
            const i3 = rowB + c;     // near-left

            const h0 = heights[i0];
            const h1 = heights[i1];
            const h2 = heights[i2];
            const h3 = heights[i3];

            const avgH = (h0 + h1 + h2 + h3) * 0.25;
            const avgShade = (shades[i0] + shades[i1] + shades[i2] + shades[i3]) * 0.25;
            const hNorm = clamp((avgH + 0.24) / 1.18, 0, 1);

            // Compute radar scan ring proximity for this quad
            let radarGlow = 0;
            if (radarOn) {
              const uMid = ((c + 0.5) / (COLS - 1)) * 2 - 1;
              const wxMid = uMid * (WORLD_W * 0.5);
              const distCenter = Math.hypot(wxMid, wzMid);
              const delta = radarR - distCenter;
              if (delta >= -0.045 && delta <= radarBandWidth) {
                if (delta < 0) {
                  radarGlow = 1 + delta / 0.045;
                } else {
                  radarGlow = Math.pow(1 - delta / radarBandWidth, 1.85);
                }
              }
            }

            // Highlight quad slightly under hover brush
            let brushGlow = 0;
            if (sim.hoverStrength > 0.05) {
              const uMid = ((c + 0.5) / (COLS - 1)) * 2 - 1;
              const wxMid = uMid * (WORLD_W * 0.5);
              const dBrush = Math.hypot(wxMid - sim.hoverWX, wzMid - sim.hoverWZ);
              if (dBrush < 0.38) {
                brushGlow = (1 - dBrush / 0.38) * sim.hoverStrength;
              }
            }

            const x0 = projX[i0];
            const y0 = projY[i0];
            const x1 = projX[i1];
            const y1 = projY[i1];
            const x2 = projX[i2];
            const y2 = projY[i2];
            const x3 = projX[i3];
            const y3 = projY[i3];

            // Filled elevation quad
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.lineTo(x3, y3);
            ctx.closePath();

            ctx.fillStyle =
              style === 'radar'
                ? getRadarSurfaceColor(hNorm, avgShade, radarGlow + brushGlow * 0.35)
                : getKraftSurfaceColor(hNorm, avgShade, radarGlow * 0.55 + brushGlow * 0.28);
            ctx.fill();

            // Architectural wireframe mesh overlay
            if (style === 'radar') {
              const meshAlpha = 0.14 + hNorm * 0.12 + radarGlow * 0.32 + brushGlow * 0.22;
              ctx.strokeStyle =
                sim.sculptMode === 'carve' && brushGlow > 0.35
                  ? `rgba(255, 118, 86, ${clamp(meshAlpha, 0, 0.72).toFixed(3)})`
                  : `rgba(88, 196, 245, ${clamp(meshAlpha, 0, 0.72).toFixed(3)})`;
              ctx.lineWidth = radarGlow > 0.35 ? 0.95 : 0.55;
              ctx.stroke();
            } else {
              // Subtle relief grid only on major lines or under radar sweep for ultra-clean Swiss look
              if (r % 4 === 0 || c % 4 === 0 || radarGlow > 0.25) {
                ctx.strokeStyle =
                  radarGlow > 0.25
                    ? `rgba(201, 64, 36, ${(0.12 + radarGlow * 0.22).toFixed(3)})`
                    : 'rgba(66, 52, 38, 0.11)';
                ctx.lineWidth = 0.55;
                ctx.stroke();
              } else {
                // Tiny hairline stroke in matching fill color eliminates subpixel canvas seams
                ctx.strokeStyle = ctx.fillStyle;
                ctx.lineWidth = 0.5;
                ctx.stroke();
              }
            }

            // Marching Squares iso-elevation contour segments on this quad
            const minH = Math.min(h0, h1, h2, h3);
            const maxQuadH = Math.max(h0, h1, h2, h3);

            for (let li = 0; li < CONTOUR_LEVELS.length; li++) {
              const level = CONTOUR_LEVELS[li];
              if (level <= minH || level >= maxQuadH) continue;

              let count = 0;
              // Edge 0: i0 -> i1
              if ((h0 < level && h1 >= level) || (h1 < level && h0 >= level)) {
                const t = (level - h0) / (h1 - h0);
                segX[count] = x0 + (x1 - x0) * t;
                segY[count] = y0 + (y1 - y0) * t;
                count++;
              }
              // Edge 1: i1 -> i2
              if ((h1 < level && h2 >= level) || (h2 < level && h1 >= level)) {
                const t = (level - h1) / (h2 - h1);
                segX[count] = x1 + (x2 - x1) * t;
                segY[count] = y1 + (y2 - y1) * t;
                count++;
              }
              // Edge 2: i2 -> i3
              if ((h2 < level && h3 >= level) || (h3 < level && h2 >= level)) {
                const t = (level - h2) / (h3 - h2);
                segX[count] = x2 + (x3 - x2) * t;
                segY[count] = y2 + (y3 - y2) * t;
                count++;
              }
              // Edge 3: i3 -> i0
              if ((h3 < level && h0 >= level) || (h0 < level && h3 >= level)) {
                const t = (level - h3) / (h0 - h3);
                segX[count] = x3 + (x0 - x3) * t;
                segY[count] = y3 + (y0 - y3) * t;
                count++;
              }

              if (count >= 2) {
                const contourStyle = getContourColor(li, style, radarGlow);
                ctx.strokeStyle = contourStyle.stroke;
                ctx.lineWidth = contourStyle.width;
                ctx.beginPath();
                ctx.moveTo(segX[0], segY[0]);
                ctx.lineTo(segX[1], segY[1]);
                if (count === 4) {
                  ctx.moveTo(segX[2], segY[2]);
                  ctx.lineTo(segX[3], segY[3]);
                }
                ctx.stroke();
              }
            }
          }
        }

        // 4. Sculptural Front Cutaway Plinth Skirt (r = 0 front face)
        ctx.beginPath();
        for (let c = 0; c < COLS; c++) {
          const sx = projX[c];
          const sy = projY[c];
          if (c === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        const [brX, brY] = projectPoint(WORLD_W * 0.5, BASE_DATUM, -WORLD_D * 0.5);
        const [blX, blY] = projectPoint(-WORLD_W * 0.5, BASE_DATUM, -WORLD_D * 0.5);
        ctx.lineTo(brX, brY);
        ctx.lineTo(blX, blY);
        ctx.closePath();

        if (style === 'radar') {
          const skirtGrad = ctx.createLinearGradient(0, cy, 0, Math.max(brY, blY) + 12);
          skirtGrad.addColorStop(0, 'rgba(13, 32, 48, 0.88)');
          skirtGrad.addColorStop(1, 'rgba(5, 9, 15, 0.94)');
          ctx.fillStyle = skirtGrad;
          ctx.fill();
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          const skirtGrad = ctx.createLinearGradient(0, cy, 0, Math.max(brY, blY) + 12);
          skirtGrad.addColorStop(0, '#d8ceb9');
          skirtGrad.addColorStop(1, '#c6b9a0');
          ctx.fillStyle = skirtGrad;
          ctx.fill();
          ctx.strokeStyle = 'rgba(60, 48, 36, 0.42)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Precision datum ticks along front cutaway baseline
        ctx.beginPath();
        for (let c = 0; c < COLS; c += 4) {
          const u = (c / (COLS - 1)) * 2 - 1;
          const wx = u * (WORLD_W * 0.5);
          const [tx0, ty0] = projectPoint(wx, BASE_DATUM, -WORLD_D * 0.5);
          const [tx1, ty1] = projectPoint(wx, BASE_DATUM + 0.045, -WORLD_D * 0.5);
          ctx.moveTo(tx0, ty0);
          ctx.lineTo(tx1, ty1);
        }
        ctx.strokeStyle =
          style === 'radar' ? 'rgba(56, 189, 248, 0.35)' : 'rgba(60, 48, 36, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 5. Terrain-Hugging 3D Radar Scan Ring Overlay
        if (radarOn) {
          const segments = 96;
          ctx.save();
          ctx.beginPath();
          let started = false;
          for (let s = 0; s <= segments; s++) {
            const ang = (s / segments) * Math.PI * 2;
            const rx = Math.cos(ang) * radarR;
            const rz = Math.sin(ang) * radarR;

            if (Math.abs(rx) > WORLD_W * 0.5 || Math.abs(rz) > WORLD_D * 0.5) {
              started = false;
              continue;
            }

            // Bilinearly sample terrain height at (rx, rz)
            const fc = ((rx / (WORLD_W * 0.5) + 1) * 0.5) * (COLS - 1);
            const fr = ((rz / (WORLD_D * 0.5) + 1) * 0.5) * (ROWS - 1);
            const c0 = clamp(Math.floor(fc), 0, COLS - 2);
            const r0 = clamp(Math.floor(fr), 0, ROWS - 2);
            const tc = clamp(fc - c0, 0, 1);
            const tr = clamp(fr - r0, 0, 1);
            const hA = lerp(heights[r0 * COLS + c0], heights[r0 * COLS + c0 + 1], tc);
            const hB = lerp(heights[(r0 + 1) * COLS + c0], heights[(r0 + 1) * COLS + c0 + 1], tc);
            const wy = lerp(hA, hB, tr) + 0.012;

            const [px, py] = projectPoint(rx, wy, rz);
            if (!started) {
              ctx.moveTo(px, py);
              started = true;
            } else {
              ctx.lineTo(px, py);
            }
          }

          const ringFade = clamp(1 - radarR / maxRadarR, 0.12, 1);
          if (style === 'radar') {
            ctx.strokeStyle = `rgba(125, 226, 255, ${(ringFade * 0.92).toFixed(3)})`;
            ctx.lineWidth = 2.0;
            ctx.shadowColor = 'rgba(56, 189, 248, 0.85)';
            ctx.shadowBlur = 12;
          } else {
            ctx.strokeStyle = `rgba(201, 64, 36, ${(ringFade * 0.82).toFixed(3)})`;
            ctx.lineWidth = 1.7;
            ctx.setLineDash([6, 4]);
          }
          ctx.stroke();
          ctx.restore();
        }

        // 6. Interactive 3D Sculpting Cursor Beacon (glowing peak / carving valley reticle)
        let cursorElevationMeters: number | null = null;
        if (sim.hoverStrength > 0.04) {
          const fc = clamp(((sim.hoverWX / (WORLD_W * 0.5) + 1) * 0.5) * (COLS - 1), 0, COLS - 1.001);
          const fr = clamp(((sim.hoverWZ / (WORLD_D * 0.5) + 1) * 0.5) * (ROWS - 1), 0, ROWS - 1.001);
          const c0 = Math.floor(fc);
          const r0 = Math.floor(fr);
          const tc = fc - c0;
          const tr = fr - r0;
          const hA = lerp(heights[r0 * COLS + c0], heights[r0 * COLS + c0 + 1], tc);
          const hB = lerp(heights[(r0 + 1) * COLS + c0], heights[(r0 + 1) * COLS + c0 + 1], tc);
          const surfaceY = lerp(hA, hB, tr);
          cursorElevationMeters = Math.round((surfaceY + 0.36) * 2150);

          const [tipX, tipY] = projectPoint(sim.hoverWX, surfaceY, sim.hoverWZ);
          const [baseX, baseY] = projectPoint(sim.hoverWX, BASE_DATUM, sim.hoverWZ);
          const isRaise = sim.sculptMode === 'raise';

          ctx.save();
          ctx.globalAlpha = clamp(sim.hoverStrength, 0, 1);

          // Vertical elevation probe line
          ctx.strokeStyle =
            style === 'radar'
              ? isRaise
                ? 'rgba(125, 211, 252, 0.55)'
                : 'rgba(255, 118, 86, 0.6)'
              : isRaise
                ? 'rgba(33, 89, 72, 0.45)'
                : 'rgba(201, 64, 36, 0.55)';
          ctx.lineWidth = 1;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          ctx.moveTo(baseX, baseY);
          ctx.lineTo(tipX, tipY);
          ctx.stroke();
          ctx.setLineDash([]);

          // Terrain-hugging brush footprint ring
          const ringSteps = 32;
          const footprintR = 0.24;
          ctx.beginPath();
          for (let k = 0; k <= ringSteps; k++) {
            const a = (k / ringSteps) * Math.PI * 2;
            const bx = clamp(sim.hoverWX + Math.cos(a) * footprintR, -WORLD_W * 0.5, WORLD_W * 0.5);
            const bz = clamp(sim.hoverWZ + Math.sin(a) * footprintR, -WORLD_D * 0.5, WORLD_D * 0.5);
            const bfc = clamp(((bx / (WORLD_W * 0.5) + 1) * 0.5) * (COLS - 1), 0, COLS - 1.001);
            const bfr = clamp(((bz / (WORLD_D * 0.5) + 1) * 0.5) * (ROWS - 1), 0, ROWS - 1.001);
            const bc = Math.floor(bfc);
            const br = Math.floor(bfr);
            const by = heights[br * COLS + bc] + 0.015;
            const [px, py] = projectPoint(bx, by, bz);
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle =
            style === 'radar'
              ? isRaise
                ? 'rgba(56, 189, 248, 0.85)'
                : 'rgba(255, 91, 55, 0.88)'
              : isRaise
                ? 'rgba(33, 89, 72, 0.78)'
                : 'rgba(201, 64, 36, 0.82)';
          ctx.lineWidth = sim.pointerDown ? 1.8 : 1.25;
          ctx.stroke();

          // Glowing summit / valley center beacon
          const glowR = sim.pointerDown ? 26 : 18;
          const halo = ctx.createRadialGradient(tipX, tipY, 1, tipX, tipY, glowR);
          if (style === 'radar') {
            halo.addColorStop(0, isRaise ? 'rgba(186, 238, 255, 0.92)' : 'rgba(255, 162, 134, 0.92)');
            halo.addColorStop(0.45, isRaise ? 'rgba(56, 189, 248, 0.34)' : 'rgba(255, 91, 55, 0.34)');
            halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
          } else {
            halo.addColorStop(0, isRaise ? 'rgba(33, 89, 72, 0.65)' : 'rgba(201, 64, 36, 0.65)');
            halo.addColorStop(1, 'rgba(241, 236, 224, 0)');
          }
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(tipX, tipY, glowR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle =
            style === 'radar'
              ? '#ffffff'
              : isRaise
                ? '#1b493b'
                : '#b83218';
          ctx.beginPath();
          ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
        }

        // 7. Throttled Telemetry Sync (~12fps)
        if (now - sim.lastHudSync > 85) {
          sim.lastHudSync = now;
          const peakMeters = Math.round((maxH + 0.36) * 2150);
          let cursorCoord = 'STANDBY';
          if (sim.hoverOnTerrain) {
            const lat = (46.52 + sim.hoverWZ * 0.24).toFixed(2);
            const lon = (7.98 + sim.hoverWX * 0.28).toFixed(2);
            cursorCoord = `${lat}°N ${lon}°E`;
          }
          setTelemetry({
            peakMeters,
            cursorMeters: cursorElevationMeters,
            cursorCoord,
          });
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Global release guard so pointerDown never sticks
  useEffect(() => {
    const release = () => {
      if (simRef.current.pointerDown) {
        simRef.current.pointerDown = false;
        setIsSculpting(false);
      }
    };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('pointerup', release);
      window.removeEventListener('pointercancel', release);
      window.removeEventListener('blur', release);
    };
  }, []);

  const updatePointerCoords = (clientX: number, clientY: number, rect: DOMRect) => {
    const sim = simRef.current;
    sim.pointerPxX = clientX - rect.left;
    sim.pointerPxY = clientY - rect.top;
    sim.pointerInside = true;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updatePointerCoords(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    simRef.current.pointerDown = true;
    setIsSculpting(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    updatePointerCoords(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
  };

  const handlePointerUp = () => {
    simRef.current.pointerDown = false;
    setIsSculpting(false);
  };

  const handlePointerLeave = () => {
    simRef.current.pointerInside = false;
    simRef.current.pointerDown = false;
    setIsSculpting(false);
  };

  return (
    <section ref={sectionRef} id="topo" className="topo-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 25 / 3D 地形测绘与等高线雷达 · TOPOGRAPHIC CONTOUR TERRAIN
            </div>
            <h2 className="specimen-title">
              3D 地形等高线扫描仪 <span className="serif-italic">Topo Terrain</span>
            </h2>
          </div>
          <p className="specimen-desc">
            44×28 三维透视高程网格与实时 Marching Squares 等高线测绘：在画布上悬停即可即时隆起山峰或下压峡谷，按住拖拽还可永久雕塑山脉并随雷达扫描波跃动。
          </p>
        </div>

        <div className="topo-toolbar">
          <div className="topo-pills-group">
            <div className="mode-pills" role="tablist" aria-label="测绘地图风格">
              <button
                type="button"
                role="tab"
                aria-selected={mapStyle === 'radar'}
                className={`mode-pill topo-style-pill ${mapStyle === 'radar' ? 'active' : ''}`}
                onClick={() => setMapStyle('radar')}
              >
                <span className="topo-swatch topo-swatch-radar" aria-hidden="true" />
                深空雷达 · Dark Radar
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mapStyle === 'kraft'}
                className={`mode-pill topo-style-pill ${mapStyle === 'kraft' ? 'active' : ''}`}
                onClick={() => setMapStyle('kraft')}
              >
                <span className="topo-swatch topo-swatch-kraft" aria-hidden="true" />
                瑞士测绘纸 · Swiss Cartography
              </button>
            </div>

            <div className="mode-pills" role="tablist" aria-label="地形塑形模式">
              <button
                type="button"
                role="tab"
                aria-selected={sculptMode === 'raise'}
                className={`mode-pill topo-sculpt-pill ${sculptMode === 'raise' ? 'active' : ''}`}
                onClick={() => setSculptMode('raise')}
              >
                <ArrowUp size={12} />
                隆起山峰
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sculptMode === 'carve'}
                className={`mode-pill topo-sculpt-pill ${sculptMode === 'carve' ? 'active' : ''}`}
                onClick={() => setSculptMode('carve')}
              >
                <ArrowDown size={12} />
                下压峡谷
              </button>
            </div>
          </div>

          <div className="topo-controls-group">
            <button
              type="button"
              className={`dock-icon-btn topo-radar-btn ${radarEnabled ? 'is-on' : ''}`}
              onClick={() => setRadarEnabled((v) => !v)}
              aria-pressed={radarEnabled}
            >
              <span className="topo-radar-dot" aria-hidden="true" />
              <Radar size={13} />
              {radarEnabled ? '雷达扫描波：开' : '雷达扫描波：关'}
            </button>

            <label className="slider-field topo-slider-box">
              <span>地形起伏度</span>
              <input
                type="range"
                min={0.4}
                max={1.8}
                step={0.05}
                value={relief}
                onChange={(e) => setRelief(Number(e.target.value))}
                aria-label="地形起伏度"
              />
              <span className="topo-slider-val">{relief.toFixed(2)}x</span>
            </label>

            <label className="slider-field topo-slider-box">
              <span>俯仰视角</span>
              <input
                type="range"
                min={24}
                max={64}
                step={1}
                value={pitchDeg}
                onChange={(e) => setPitchDeg(Number(e.target.value))}
                aria-label="俯仰视角"
              />
              <span className="topo-slider-val">{pitchDeg}°</span>
            </label>

            <button
              type="button"
              className="dock-icon-btn topo-reseed-btn"
              onClick={handleReseed}
            >
              <RefreshCw size={13} />
              重塑随机山脉
            </button>
          </div>
        </div>

        <div
          className={`topo-stage style-${mapStyle} ${isSculpting ? 'is-sculpting' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
        >
          <canvas ref={canvasRef} className="topo-canvas" aria-hidden="true" />

          <div className="topo-hud-top">
            <span className="topo-chip">
              <span className={`topo-chip-dot mode-${sculptMode}`} />
              {sculptMode === 'raise'
                ? '笔刷模式：隆起山峰 · 悬停抬升 / 按住拖拽塑形'
                : '笔刷模式：下压峡谷 · 悬停下陷 / 按住拖拽雕刻'}
            </span>

            <div className="topo-telemetry-group">
              <div className="topo-readout">
                <span className="topo-readout-label">PEAK ELEV</span>
                <span className="topo-readout-val accent-warm">
                  {telemetry.peakMeters.toLocaleString()}m
                </span>
              </div>

              <div className="topo-readout">
                <span className="topo-readout-label">PROBE</span>
                <span className="topo-readout-val accent-cyan">
                  {telemetry.cursorMeters !== null ? `${telemetry.cursorMeters.toLocaleString()}m` : '---'}
                </span>
              </div>

              <div className="topo-readout">
                <span className="topo-readout-label">COORD</span>
                <span className="topo-readout-val">{telemetry.cursorCoord}</span>
              </div>
            </div>
          </div>

          <div className="topo-hud-bottom">
            <span className="topo-chip">
              <Layers size={12} />
              {COLS}×{ROWS} 3D ELEVATION MESH · {CONTOUR_LEVELS.length} CONTOUR BANDS
            </span>
            <span className="topo-chip">
              <Compass size={12} />
              PITCH {pitchDeg}° · {radarEnabled ? 'RADAR SWEEP ACTIVE' : 'RADAR STANDBY'}
            </span>
          </div>
        </div>

        <div className="topo-hint-row">
          <span>玩法提示：切换「瑞士测绘纸」可体验经典阿尔卑斯等高线地图与西北坡光影浮雕；按住拖动可塑出连续山脊或盆地。</span>
          <span>点击「重塑随机山脉」将以平滑插值过渡生成全新分形地貌。</span>
        </div>
      </div>
    </section>
  );
}
