import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Lightbulb,
  Radar,
  RotateCcw,
  Shuffle,
  Sparkles,
  Sun,
} from 'lucide-react';
import './RayLightLab.css';

type ScenePresetId = 'gallery' | 'pillars' | 'empty';

interface ObstacleSpec {
  id: number;
  /** Normalized center X in [0..1] */
  nx: number;
  /** Normalized center Y in [0..1] */
  ny: number;
  /** Normalized width fraction (or side fraction when square) */
  nw: number;
  /** Normalized height fraction */
  nh: number;
  /** Rotation in radians */
  angle: number;
  /** Keep 1:1 pixel square proportions across aspect ratios */
  square?: boolean;
}

interface PixelObstacle {
  id: number;
  cx: number;
  cy: number;
  hw: number;
  hh: number;
  angle: number;
  cos: number;
  sin: number;
  corners: readonly [
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
    readonly [number, number],
  ];
}

interface SceneGeometry {
  segCount: number;
  segAx: Float64Array;
  segAy: Float64Array;
  segSx: Float64Array;
  segSy: Float64Array;
  vertCount: number;
  vertX: Float64Array;
  vertY: Float64Array;
}

interface RayHit {
  angle: number;
  x: number;
  y: number;
  dist: number;
  isPrimaryVertex: boolean;
}

interface LightSourceConfig {
  id: string;
  x: number;
  y: number;
  rgb: readonly [number, number, number];
  coreRgb: readonly [number, number, number];
  intensity: number;
  radiusScale: number;
  penumbraRadius: number;
  phaseOffset: number;
}

interface PresetDefinition {
  id: ScenePresetId;
  label: string;
  build: () => ObstacleSpec[];
}

const MAX_OBSTACLES = 14;
const RAY_EPS = 0.0001;
const TWO_PI = Math.PI * 2;

let nextObstacleUid = 100;

function createGalleryObstacles(): ObstacleSpec[] {
  return [
    // Flanking upper & lower gallery partitions forming dramatic light portals
    { id: 1, nx: 0.24, ny: 0.28, nw: 0.19, nh: 0.036, angle: 0 },
    { id: 2, nx: 0.76, ny: 0.28, nw: 0.19, nh: 0.036, angle: 0 },
    { id: 3, nx: 0.24, ny: 0.72, nw: 0.19, nh: 0.036, angle: 0 },
    { id: 4, nx: 0.76, ny: 0.72, nw: 0.19, nh: 0.036, angle: 0 },
    // Side corridor baffles
    { id: 5, nx: 0.16, ny: 0.5, nw: 0.024, nh: 0.22, angle: 0 },
    { id: 6, nx: 0.84, ny: 0.5, nw: 0.024, nh: 0.22, angle: 0 },
    // Central foyer staggered monoliths
    { id: 7, nx: 0.39, ny: 0.47, nw: 0.034, nh: 0.16, angle: 0 },
    { id: 8, nx: 0.61, ny: 0.53, nw: 0.034, nh: 0.16, angle: 0 },
    // Top entrance lintel
    { id: 9, nx: 0.5, ny: 0.18, nw: 0.1, nh: 0.03, angle: 0 },
  ];
}

function createPillarObstacles(): ObstacleSpec[] {
  return [
    { id: 21, nx: 0.2, ny: 0.27, nw: 0.072, nh: 0.072, angle: 0, square: true },
    { id: 22, nx: 0.4, ny: 0.27, nw: 0.072, nh: 0.072, angle: 0, square: true },
    { id: 23, nx: 0.6, ny: 0.27, nw: 0.072, nh: 0.072, angle: 0, square: true },
    { id: 24, nx: 0.8, ny: 0.27, nw: 0.072, nh: 0.072, angle: 0, square: true },
    { id: 25, nx: 0.3, ny: 0.5, nw: 0.092, nh: 0.092, angle: Math.PI / 4, square: true },
    { id: 26, nx: 0.7, ny: 0.5, nw: 0.092, nh: 0.092, angle: Math.PI / 4, square: true },
    { id: 27, nx: 0.2, ny: 0.73, nw: 0.072, nh: 0.072, angle: 0, square: true },
    { id: 28, nx: 0.4, ny: 0.73, nw: 0.072, nh: 0.072, angle: 0, square: true },
    { id: 29, nx: 0.6, ny: 0.73, nw: 0.072, nh: 0.072, angle: 0, square: true },
    { id: 30, nx: 0.8, ny: 0.73, nw: 0.072, nh: 0.072, angle: 0, square: true },
  ];
}

function createEmptyObstacles(): ObstacleSpec[] {
  return [];
}

const PRESETS: readonly PresetDefinition[] = [
  { id: 'gallery', label: '建筑回廊 · Gallery', build: createGalleryObstacles },
  { id: 'pillars', label: '柱阵迷宫 · Pillars', build: createPillarObstacles },
  { id: 'empty', label: '极简空厅 · Empty', build: createEmptyObstacles },
];

const PRESET_MAP: Record<ScenePresetId, PresetDefinition> = {
  gallery: PRESETS[0],
  pillars: PRESETS[1],
  empty: PRESETS[2],
};

function generateRandomArchitecture(avoidNx: number, avoidNy: number): ObstacleSpec[] {
  const targetCount = 8 + Math.floor(Math.random() * 4); // 8..11 architectural walls/pillars
  const result: ObstacleSpec[] = [];
  let attempts = 0;

  while (result.length < targetCount && attempts < 140) {
    attempts++;
    const roll = Math.random();
    let nw: number;
    let nh: number;
    let angle = 0;
    let square = false;

    if (roll < 0.36) {
      // Horizontal architectural partition
      nw = 0.1 + Math.random() * 0.12;
      nh = 0.026 + Math.random() * 0.016;
      angle = Math.random() < 0.22 ? (Math.random() - 0.5) * 0.52 : 0;
    } else if (roll < 0.68) {
      // Vertical architectural wall
      nw = 0.02 + Math.random() * 0.016;
      nh = 0.13 + Math.random() * 0.14;
      angle = Math.random() < 0.22 ? (Math.random() - 0.5) * 0.52 : 0;
    } else {
      // Sculptural square column
      const side = 0.068 + Math.random() * 0.036;
      nw = side;
      nh = side;
      square = true;
      angle = Math.random() < 0.35 ? Math.PI / 4 : 0;
    }

    const nx = 0.12 + Math.random() * 0.76;
    const ny = 0.15 + Math.random() * 0.7;

    // Keep immediate clearance around active primary light
    if (Math.hypot(nx - avoidNx, ny - avoidNy) < 0.14) continue;

    // Maintain architectural breathing room between walls
    const radiusA = Math.hypot(nw * 0.5, nh * 0.5) + 0.032;
    let tooClose = false;
    for (let i = 0; i < result.length; i++) {
      const other = result[i];
      const radiusB = Math.hypot(other.nw * 0.5, other.nh * 0.5) + 0.032;
      if (Math.hypot(nx - other.nx, ny - other.ny) < (radiusA + radiusB) * 0.85) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    result.push({
      id: ++nextObstacleUid,
      nx,
      ny,
      nw,
      nh,
      angle,
      square,
    });
  }

  return result;
}

function normalizeAngle(angle: number): number {
  let a = angle;
  while (a <= -Math.PI) a += TWO_PI;
  while (a > Math.PI) a -= TWO_PI;
  return a;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function buildPixelObstacles(specs: readonly ObstacleSpec[], w: number, h: number): PixelObstacle[] {
  const minDim = Math.min(w, h);
  const pad = 4;

  return specs.map((spec) => {
    let pw: number;
    let ph: number;
    if (spec.square) {
      const side = clamp(spec.nw * minDim, 26, 62);
      pw = side;
      ph = side;
    } else {
      pw = clamp(spec.nw * w, 18, w * 0.42);
      ph = clamp(spec.nh * h, 18, h * 0.42);
    }

    const hw = pw * 0.5;
    const hh = ph * 0.5;
    const cos = Math.cos(spec.angle);
    const sin = Math.sin(spec.angle);
    const boundX = Math.abs(hw * cos) + Math.abs(hh * sin) + pad;
    const boundY = Math.abs(hw * sin) + Math.abs(hh * cos) + pad;
    const cx = clamp(spec.nx * w, boundX, Math.max(boundX, w - boundX));
    const cy = clamp(spec.ny * h, boundY, Math.max(boundY, h - boundY));

    const toWorld = (lx: number, ly: number): readonly [number, number] => [
      cx + lx * cos - ly * sin,
      cy + lx * sin + ly * cos,
    ];

    return {
      id: spec.id,
      cx,
      cy,
      hw,
      hh,
      angle: spec.angle,
      cos,
      sin,
      corners: [
        toWorld(-hw, -hh),
        toWorld(hw, -hh),
        toWorld(hw, hh),
        toWorld(-hw, hh),
      ],
    };
  });
}

function pointInObstacle(px: number, py: number, obs: PixelObstacle, padding = 0): boolean {
  const dx = px - obs.cx;
  const dy = py - obs.cy;
  const lx = dx * obs.cos + dy * obs.sin;
  const ly = -dx * obs.sin + dy * obs.cos;
  return Math.abs(lx) <= obs.hw + padding && Math.abs(ly) <= obs.hh + padding;
}

function pushPointOutsideObstacles(
  px: number,
  py: number,
  obstacles: readonly PixelObstacle[],
  w: number,
  h: number,
  clearance = 4
): [number, number] {
  let x = clamp(px, clearance, Math.max(clearance, w - clearance));
  let y = clamp(py, clearance, Math.max(clearance, h - clearance));

  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (let i = 0; i < obstacles.length; i++) {
      const obs = obstacles[i];
      const dx = x - obs.cx;
      const dy = y - obs.cy;
      const lx = dx * obs.cos + dy * obs.sin;
      const ly = -dx * obs.sin + dy * obs.cos;
      const extX = obs.hw + clearance;
      const extY = obs.hh + clearance;

      if (Math.abs(lx) < extX && Math.abs(ly) < extY) {
        const penX = extX - Math.abs(lx);
        const penY = extY - Math.abs(ly);
        let nlx = lx;
        let nly = ly;
        if (penX < penY) {
          nlx = lx >= 0 ? extX : -extX;
        } else {
          nly = ly >= 0 ? extY : -extY;
        }
        x = obs.cx + nlx * obs.cos - nly * obs.sin;
        y = obs.cy + nlx * obs.sin + nly * obs.cos;
        x = clamp(x, clearance, Math.max(clearance, w - clearance));
        y = clamp(y, clearance, Math.max(clearance, h - clearance));
        moved = true;
      }
    }
    if (!moved) break;
  }

  return [x, y];
}

function buildSceneGeometry(
  obstacles: readonly PixelObstacle[],
  w: number,
  h: number
): SceneGeometry {
  const segCount = 4 + obstacles.length * 4;
  const segAx = new Float64Array(segCount);
  const segAy = new Float64Array(segCount);
  const segSx = new Float64Array(segCount);
  const segSy = new Float64Array(segCount);

  // Canvas perimeter segments
  const setSeg = (idx: number, x1: number, y1: number, x2: number, y2: number) => {
    segAx[idx] = x1;
    segAy[idx] = y1;
    segSx[idx] = x2 - x1;
    segSy[idx] = y2 - y1;
  };

  setSeg(0, 0, 0, w, 0);
  setSeg(1, w, 0, w, h);
  setSeg(2, w, h, 0, h);
  setSeg(3, 0, h, 0, 0);

  const rawVerts: Array<[number, number]> = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];

  let sIdx = 4;
  for (let i = 0; i < obstacles.length; i++) {
    const c = obstacles[i].corners;
    for (let k = 0; k < 4; k++) {
      const a = c[k];
      const b = c[(k + 1) & 3];
      setSeg(sIdx++, a[0], a[1], b[0], b[1]);
      rawVerts.push([a[0], a[1]]);
    }
  }

  // Include exact interior intersections between obstacle segments so overlapping pillars never leak light
  for (let i = 4; i < segCount; i++) {
    const ax = segAx[i];
    const ay = segAy[i];
    const sx = segSx[i];
    const sy = segSy[i];
    for (let j = i + 1; j < segCount; j++) {
      const bx = segAx[j];
      const by = segAy[j];
      const rx = segSx[j];
      const ry = segSy[j];
      const denom = sx * ry - sy * rx;
      if (Math.abs(denom) < 1e-8) continue;
      const qx = bx - ax;
      const qy = by - ay;
      const t = (qx * ry - qy * rx) / denom;
      const u = (qx * sy - qy * sx) / denom;
      if (t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999) {
        rawVerts.push([ax + sx * t, ay + sy * t]);
      }
    }
  }

  // Deduplicate near-identical vertices
  const uniqueX: number[] = [];
  const uniqueY: number[] = [];
  for (let i = 0; i < rawVerts.length; i++) {
    const vx = rawVerts[i][0];
    const vy = rawVerts[i][1];
    let duplicate = false;
    for (let j = 0; j < uniqueX.length; j++) {
      if (Math.abs(uniqueX[j] - vx) < 0.45 && Math.abs(uniqueY[j] - vy) < 0.45) {
        duplicate = true;
        break;
      }
    }
    if (!duplicate) {
      uniqueX.push(vx);
      uniqueY.push(vy);
    }
  }

  return {
    segCount,
    segAx,
    segAy,
    segSx,
    segSy,
    vertCount: uniqueX.length,
    vertX: Float64Array.from(uniqueX),
    vertY: Float64Array.from(uniqueY),
  };
}

function castSingleRay(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  geom: SceneGeometry
): number {
  let minT = Infinity;
  const { segCount, segAx, segAy, segSx, segSy } = geom;

  for (let i = 0; i < segCount; i++) {
    const sx = segSx[i];
    const sy = segSy[i];
    const denom = dx * sy - dy * sx;
    if (denom > -1e-10 && denom < 1e-10) continue;

    const qx = segAx[i] - ox;
    const qy = segAy[i] - oy;
    const t = (qx * sy - qy * sx) / denom;
    if (t < 0 || t >= minT) continue;

    const u = (qx * dy - qy * dx) / denom;
    if (u >= -1e-7 && u <= 1 + 1e-7) {
      minT = t;
    }
  }

  return minT;
}

function computeVisibilityPolygon(
  ox: number,
  oy: number,
  geom: SceneGeometry
): RayHit[] {
  const { vertCount, vertX, vertY } = geom;
  const hits: RayHit[] = new Array(vertCount * 3);
  let count = 0;

  for (let i = 0; i < vertCount; i++) {
    const baseAngle = Math.atan2(vertY[i] - oy, vertX[i] - ox);

    for (let k = -1; k <= 1; k++) {
      const a = normalizeAngle(baseAngle + k * RAY_EPS);
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      const dist = castSingleRay(ox, oy, dx, dy, geom);
      if (Number.isFinite(dist)) {
        hits[count++] = {
          angle: a,
          x: ox + dx * dist,
          y: oy + dy * dist,
          dist,
          isPrimaryVertex: k === 0,
        };
      }
    }
  }

  hits.length = count;
  hits.sort((a, b) => a.angle - b.angle);
  return hits;
}

function drawLightPolygon(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  hits: readonly RayHit[],
  radius: number,
  rgb: readonly [number, number, number],
  coreRgb: readonly [number, number, number],
  alphaWeight: number
): void {
  if (hits.length < 3) return;
  const [r, g, b] = rgb;
  const [cr, cg, cb] = coreRgb;

  const grad = ctx.createRadialGradient(ox, oy, 2, ox, oy, radius);
  grad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, ${(0.72 * alphaWeight).toFixed(4)})`);
  grad.addColorStop(0.14, `rgba(${r}, ${g}, ${b}, ${(0.5 * alphaWeight).toFixed(4)})`);
  grad.addColorStop(0.42, `rgba(${r}, ${g}, ${b}, ${(0.2 * alphaWeight).toFixed(4)})`);
  grad.addColorStop(0.75, `rgba(${r}, ${g}, ${b}, ${(0.055 * alphaWeight).toFixed(4)})`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

  ctx.beginPath();
  ctx.moveTo(hits[0].x, hits[0].y);
  for (let i = 1; i < hits.length; i++) {
    ctx.lineTo(hits[i].x, hits[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();
}

export function RayLightLab() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [preset, setPreset] = useState<ScenePresetId>('gallery');
  const [softShadows, setSoftShadows] = useState(true);
  const [multiLights, setMultiLights] = useState(true);
  const [showRays, setShowRays] = useState(false);
  const [lightRadius, setLightRadius] = useState(490);
  const [obstacleCount, setObstacleCount] = useState(9);
  const [rayCount, setRayCount] = useState(120);
  const [dragging, setDragging] = useState(false);
  const [hoveringObstacle, setHoveringObstacle] = useState(false);

  const stateRef = useRef({
    inView: true,
    softShadows: true,
    multiLights: true,
    showRays: false,
    lightRadius: 490,
    width: 960,
    height: 540,
    dpr: 1,
    obstacles: createGalleryObstacles(),
    pixelObstacles: [] as PixelObstacle[],
    geometry: null as SceneGeometry | null,
    // Primary vermilion light smooth state
    lightX: 480,
    lightY: 270,
    targetX: 480,
    targetY: 270,
    hasPointer: false,
    pointerX: 480,
    pointerY: 270,
    pointerDown: false,
    downX: 0,
    downY: 0,
    movedSinceDown: false,
    hoveredObstacleId: null as number | null,
    simTime: 0,
    pillarVariantCursor: 0,
  });

  stateRef.current.softShadows = softShadows;
  stateRef.current.multiLights = multiLights;
  stateRef.current.showRays = showRays;
  stateRef.current.lightRadius = lightRadius;

  const presetRef = useRef<ScenePresetId>(preset);
  presetRef.current = preset;

  const actionsRef = useRef({
    rebuildGeometry: () => {},
    applyPreset: (_id: ScenePresetId) => {},
    randomizeWalls: () => {},
    resetScene: () => {},
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const section = sectionRef.current;
    if (!canvas || !section) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rebuildGeometry = () => {
      const st = stateRef.current;
      const pxObs = buildPixelObstacles(st.obstacles, st.width, st.height);
      const geom = buildSceneGeometry(pxObs, st.width, st.height);
      st.pixelObstacles = pxObs;
      st.geometry = geom;
      setObstacleCount(st.obstacles.length);
      setRayCount(geom.vertCount * 3);
    };

    const applyPreset = (id: ScenePresetId) => {
      const st = stateRef.current;
      st.obstacles = PRESET_MAP[id].build();
      st.hoveredObstacleId = null;
      setHoveringObstacle(false);
      rebuildGeometry();
    };

    const randomizeWalls = () => {
      const st = stateRef.current;
      const avoidNx = clamp(st.lightX / Math.max(1, st.width), 0.15, 0.85);
      const avoidNy = clamp(st.lightY / Math.max(1, st.height), 0.15, 0.85);
      st.obstacles = generateRandomArchitecture(avoidNx, avoidNy);
      st.hoveredObstacleId = null;
      setHoveringObstacle(false);
      rebuildGeometry();
    };

    const resetScene = () => {
      const st = stateRef.current;
      st.lightX = st.width * 0.5;
      st.lightY = st.height * 0.5;
      st.targetX = st.width * 0.5;
      st.targetY = st.height * 0.5;
      st.hasPointer = false;
      st.hoveredObstacleId = null;
      setHoveringObstacle(false);
      st.obstacles = PRESET_MAP[presetRef.current].build();
      rebuildGeometry();
    };

    actionsRef.current = {
      rebuildGeometry,
      applyPreset,
      randomizeWalls,
      resetScene,
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(240, Math.round(rect.width));
      const cssH = Math.max(240, Math.round(rect.height));
      const targetW = Math.floor(cssW * dpr);
      const targetH = Math.floor(cssH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const st = stateRef.current;
      const prevW = st.width;
      const prevH = st.height;
      st.width = cssW;
      st.height = cssH;
      st.dpr = dpr;

      if (prevW > 0 && prevH > 0) {
        st.lightX = (st.lightX / prevW) * cssW;
        st.lightY = (st.lightY / prevH) * cssH;
        st.targetX = (st.targetX / prevW) * cssW;
        st.targetY = (st.targetY / prevH) * cssH;
      } else {
        st.lightX = cssW * 0.5;
        st.lightY = cssH * 0.5;
        st.targetX = cssW * 0.5;
        st.targetY = cssH * 0.5;
      }

      rebuildGeometry();
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastNow = performance.now();
    let rafId = 0;

    const renderFrame = (dt: number) => {
      const st = stateRef.current;
      const geom = st.geometry;
      if (!geom) return;

      const w = st.width;
      const h = st.height;
      const motionScale = reducedMotion ? 0.35 : 1;
      st.simTime += dt * motionScale;
      const t = st.simTime;

      // Primary warm-vermilion light target: smooth cursor follow or autonomous gentle figure-eight sweep
      if (!st.hasPointer) {
        st.targetX = w * (0.5 + 0.22 * Math.sin(t * 0.52));
        st.targetY = h * (0.5 + 0.16 * Math.sin(t * 1.04));
      }

      const followRate = st.pointerDown ? 24 : 13;
      const lerpAlpha = 1 - Math.exp(-followRate * dt);
      st.lightX += (st.targetX - st.lightX) * lerpAlpha;
      st.lightY += (st.targetY - st.lightY) * lerpAlpha;

      const [primaryX, primaryY] = pushPointOutsideObstacles(
        st.lightX,
        st.lightY,
        st.pixelObstacles,
        w,
        h,
        5
      );
      st.lightX = primaryX;
      st.lightY = primaryY;

      // Build active light list
      const lights: LightSourceConfig[] = [
        {
          id: 'vermilion',
          x: primaryX,
          y: primaryY,
          rgb: [255, 91, 55],
          coreRgb: [255, 232, 206],
          intensity: 1.0,
          radiusScale: 1.0,
          penumbraRadius: 8.5,
          phaseOffset: t * 0.35,
        },
      ];

      if (st.multiLights) {
        const cyanRawX = w * (0.5 + 0.34 * Math.cos(t * 0.44 + 0.6));
        const cyanRawY = h * (0.5 + 0.28 * Math.sin(t * 0.68 + 0.6));
        const [cyanX, cyanY] = pushPointOutsideObstacles(
          cyanRawX,
          cyanRawY,
          st.pixelObstacles,
          w,
          h,
          5
        );
        lights.push({
          id: 'cyan',
          x: cyanX,
          y: cyanY,
          rgb: [56, 189, 248],
          coreRgb: [212, 244, 255],
          intensity: 0.78,
          radiusScale: 0.86,
          penumbraRadius: 7.5,
          phaseOffset: t * 0.42 + 1.4,
        });

        const amberRawX = w * (0.5 + 0.33 * Math.cos(-t * 0.38 + 3.4));
        const amberRawY = h * (0.5 + 0.27 * Math.sin(t * 0.56 + 2.2));
        const [amberX, amberY] = pushPointOutsideObstacles(
          amberRawX,
          amberRawY,
          st.pixelObstacles,
          w,
          h,
          5
        );
        lights.push({
          id: 'amber',
          x: amberX,
          y: amberY,
          rgb: [245, 165, 36],
          coreRgb: [255, 242, 204],
          intensity: 0.74,
          radiusScale: 0.82,
          penumbraRadius: 7.5,
          phaseOffset: -t * 0.36 + 2.8,
        });
      }

      // 1. Reset transform & clear architectural dark obsidian floor
      ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#06080c';
      ctx.fillRect(0, 0, w, h);

      // Subtle dark architectural drafting grid on floor
      const gridStep = 48;
      ctx.beginPath();
      for (let gx = gridStep; gx < w; gx += gridStep) {
        ctx.moveTo(gx + 0.5, 0);
        ctx.lineTo(gx + 0.5, h);
      }
      for (let gy = gridStep; gy < h; gy += gridStep) {
        ctx.moveTo(0, gy + 0.5);
        ctx.lineTo(w, gy + 0.5);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.026)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Tiny architectural '+' registration crosshairs at alternate grid intersections
      ctx.beginPath();
      for (let gx = gridStep; gx < w; gx += gridStep * 2) {
        for (let gy = gridStep; gy < h; gy += gridStep * 2) {
          ctx.moveTo(gx - 3, gy + 0.5);
          ctx.lineTo(gx + 4, gy + 0.5);
          ctx.moveTo(gx + 0.5, gy - 3);
          ctx.lineTo(gx + 0.5, gy + 4);
        }
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.065)';
      ctx.stroke();

      // 2. Additive 2D Visibility Polygon Lighting Pass ('lighter')
      let primaryCenterHits: RayHit[] | null = null;
      const subLightPoints: Array<{ x: number; y: number; rgb: readonly [number, number, number] }> = [];

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let li = 0; li < lights.length; li++) {
        const light = lights[li];
        const radius = st.lightRadius * light.radiusScale;

        if (st.softShadows) {
          // 3 jittered offset sub-lights per lamp for smooth volumetric penumbra
          const subWeight = light.intensity * 0.375;
          for (let s = 0; s < 3; s++) {
            const subAngle = light.phaseOffset + (s * TWO_PI) / 3;
            const radialJitter =
              light.penumbraRadius * (0.92 + 0.08 * Math.sin(t * 2.1 + s * 2.3 + li));
            const rawSx = light.x + Math.cos(subAngle) * radialJitter;
            const rawSy = light.y + Math.sin(subAngle) * radialJitter;
            const [sx, sy] = pushPointOutsideObstacles(
              rawSx,
              rawSy,
              st.pixelObstacles,
              w,
              h,
              2.5
            );
            subLightPoints.push({ x: sx, y: sy, rgb: light.rgb });
            const hits = computeVisibilityPolygon(sx, sy, geom);
            drawLightPolygon(ctx, sx, sy, hits, radius, light.rgb, light.coreRgb, subWeight);
          }
          // Compute exact center raycast when ray visualization is active for primary lamp
          if (li === 0 && st.showRays) {
            primaryCenterHits = computeVisibilityPolygon(light.x, light.y, geom);
          }
        } else {
          const hits = computeVisibilityPolygon(light.x, light.y, geom);
          if (li === 0) primaryCenterHits = hits;
          drawLightPolygon(ctx, light.x, light.y, hits, radius, light.rgb, light.coreRgb, light.intensity);
        }
      }

      ctx.restore();

      // 3. Optional Laser Raycast Sightline Visualization
      if (st.showRays && primaryCenterHits && primaryCenterHits.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Thin sightlines from primary lamp to every raycast hit
        ctx.beginPath();
        for (let i = 0; i < primaryCenterHits.length; i++) {
          const hit = primaryCenterHits[i];
          ctx.moveTo(primaryX, primaryY);
          ctx.lineTo(hit.x, hit.y);
        }
        ctx.strokeStyle = 'rgba(255, 132, 96, 0.2)';
        ctx.lineWidth = 0.75;
        ctx.stroke();

        // Highlight primary vertex sightlines slightly brighter
        ctx.beginPath();
        for (let i = 0; i < primaryCenterHits.length; i++) {
          const hit = primaryCenterHits[i];
          if (!hit.isPrimaryVertex) continue;
          ctx.moveTo(primaryX, primaryY);
          ctx.lineTo(hit.x, hit.y);
        }
        ctx.strokeStyle = 'rgba(255, 194, 156, 0.42)';
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Crisp visibility polygon perimeter trace
        ctx.beginPath();
        ctx.moveTo(primaryCenterHits[0].x, primaryCenterHits[0].y);
        for (let i = 1; i < primaryCenterHits.length; i++) {
          ctx.lineTo(primaryCenterHits[i].x, primaryCenterHits[i].y);
        }
        ctx.closePath();
        ctx.strokeStyle = 'rgba(255, 118, 76, 0.42)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Vertex & wall intersection nodes
        ctx.fillStyle = 'rgba(255, 224, 198, 0.82)';
        for (let i = 0; i < primaryCenterHits.length; i++) {
          const hit = primaryCenterHits[i];
          ctx.beginPath();
          ctx.arc(hit.x, hit.y, hit.isPrimaryVertex ? 2.1 : 1.35, 0, TWO_PI);
          ctx.fill();
        }

        ctx.restore();
      }

      // 4. Solid Architectural Pillars & Walls + Dynamic Colored Rim Specular Highlights
      for (let i = 0; i < st.pixelObstacles.length; i++) {
        const obs = st.pixelObstacles[i];
        const c = obs.corners;
        const isHovered = st.hoveredObstacleId === obs.id;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(c[0][0], c[0][1]);
        ctx.lineTo(c[1][0], c[1][1]);
        ctx.lineTo(c[2][0], c[2][1]);
        ctx.lineTo(c[3][0], c[3][1]);
        ctx.closePath();

        // Deep matte architectural concrete monolith fill
        const fillGrad = ctx.createLinearGradient(c[0][0], c[0][1], c[2][0], c[2][1]);
        fillGrad.addColorStop(0, isHovered ? '#1d181a' : '#141821');
        fillGrad.addColorStop(1, isHovered ? '#120f12' : '#0b0d12');
        ctx.fillStyle = fillGrad;
        ctx.fill();

        // Subtle base structural border
        ctx.strokeStyle = isHovered
          ? 'rgba(255, 91, 55, 0.72)'
          : 'rgba(255, 255, 255, 0.14)';
        ctx.lineWidth = isHovered ? 1.5 : 1;
        ctx.stroke();

        // Subtle beveled inner roof detail
        ctx.translate(obs.cx, obs.cy);
        ctx.rotate(obs.angle);
        const insetW = Math.max(0, obs.hw - 5);
        const insetH = Math.max(0, obs.hh - 5);
        if (insetW > 3 && insetH > 3) {
          ctx.strokeStyle = isHovered
            ? 'rgba(255, 91, 55, 0.28)'
            : 'rgba(255, 255, 255, 0.045)';
          ctx.lineWidth = 1;
          ctx.strokeRect(-insetW, -insetH, insetW * 2, insetH * 2);
        }

        // Hover removal cue (crisp center 'x')
        if (isHovered) {
          const mark = 4.5;
          ctx.beginPath();
          ctx.moveTo(-mark, -mark);
          ctx.lineTo(mark, mark);
          ctx.moveTo(mark, -mark);
          ctx.lineTo(-mark, mark);
          ctx.strokeStyle = 'rgba(255, 128, 96, 0.9)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.restore();

        // Dynamic lit rim specular glow along faces turned toward active lights
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        for (let k = 0; k < 4; k++) {
          const pA = c[k];
          const pB = c[(k + 1) & 3];
          const ex = pB[0] - pA[0];
          const ey = pB[1] - pA[1];
          const eLen = Math.hypot(ex, ey) || 1;
          // Outward unit normal for CW corners in canvas space (+y down)
          const nx = ey / eLen;
          const ny = -ex / eLen;
          const mx = (pA[0] + pB[0]) * 0.5;
          const my = (pA[1] + pB[1]) * 0.5;

          for (let li = 0; li < lights.length; li++) {
            const light = lights[li];
            const toLx = light.x - mx;
            const toLy = light.y - my;
            const dist = Math.hypot(toLx, toLy) || 1;
            const maxR = st.lightRadius * light.radiusScale * 1.02;
            if (dist >= maxR) continue;
            const ndotl = (toLx * nx + toLy * ny) / dist;
            if (ndotl <= 0.04) continue;
            // Verify direct line-of-sight from light to this wall face midpoint so shadowed walls stay dark
            const targetMx = mx + nx * 1.5;
            const targetMy = my + ny * 1.5;
            const rayDx = targetMx - light.x;
            const rayDy = targetMy - light.y;
            const rayLen = Math.hypot(rayDx, rayDy) || 1;
            const hitDist = castSingleRay(light.x, light.y, rayDx / rayLen, rayDy / rayLen, geom);
            if (hitDist < rayLen - 2.5) continue;

            const atten = Math.pow(1 - dist / maxR, 1.35);
            const rimAlpha = Math.min(0.85, ndotl * atten * light.intensity * 0.95);
            if (rimAlpha < 0.03) continue;

            const [r, g, b] = light.rgb;
            ctx.beginPath();
            ctx.moveTo(pA[0], pA[1]);
            ctx.lineTo(pB[0], pB[1]);
            ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${rimAlpha.toFixed(3)})`;
            ctx.lineWidth = 1.8;
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // 5. Render Physical Light Source Emitters & Soft-Shadow Sub-Sample Indicators
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (st.softShadows) {
        for (let i = 0; i < subLightPoints.length; i++) {
          const sp = subLightPoints[i];
          const [r, g, b] = sp.rgb;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 1.7, 0, TWO_PI);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, 0.52)`;
          ctx.fill();
        }
      }

      for (let li = 0; li < lights.length; li++) {
        const light = lights[li];
        const [r, g, b] = light.rgb;
        const [cr, cg, cb] = light.coreRgb;
        const haloR = li === 0 ? 34 : 26;

        const halo = ctx.createRadialGradient(light.x, light.y, 0, light.x, light.y, haloR);
        halo.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.95)`);
        halo.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, 0.55)`);
        halo.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(light.x, light.y, haloR, 0, TWO_PI);
        ctx.fill();

        // Crisp filament nucleus
        ctx.beginPath();
        ctx.arc(light.x, light.y, li === 0 ? 4.2 : 3.2, 0, TWO_PI);
        ctx.fillStyle = `rgb(${cr}, ${cg}, ${cb})`;
        ctx.fill();

        // Penumbra ring outline when soft shadows are enabled
        if (st.softShadows) {
          ctx.beginPath();
          ctx.arc(light.x, light.y, light.penumbraRadius, 0, TWO_PI);
          ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, 0.28)`;
          ctx.lineWidth = 0.85;
          ctx.stroke();
        }
      }

      ctx.restore();

      // Subtle architectural placement ghost reticle when hovering empty space
      if (st.hasPointer && st.hoveredObstacleId === null && !st.pointerDown) {
        const canPlace = st.obstacles.length < MAX_OBSTACLES;
        ctx.save();
        ctx.translate(st.pointerX, st.pointerY);
        const s = 10;
        ctx.strokeStyle = canPlace
          ? 'rgba(244, 245, 247, 0.24)'
          : 'rgba(245, 158, 11, 0.35)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-s, -s + 4);
        ctx.lineTo(-s, -s);
        ctx.lineTo(-s + 4, -s);
        ctx.moveTo(s - 4, -s);
        ctx.lineTo(s, -s);
        ctx.lineTo(s, -s + 4);
        ctx.moveTo(s, s - 4);
        ctx.lineTo(s, s);
        ctx.lineTo(s - 4, s);
        ctx.moveTo(-s + 4, s);
        ctx.lineTo(-s, s);
        ctx.lineTo(-s, s - 4);
        ctx.stroke();
        ctx.restore();
      }
    };

    const step = (now: number) => {
      if (!stateRef.current.inView) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.004, (now - lastNow) / 1000));
      lastNow = now;
      renderFrame(dt);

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

    // Auto-pause offscreen via IntersectionObserver (inView initializes true)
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

  const getLocalCoords = (e: React.PointerEvent<HTMLDivElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    return [
      clamp(e.clientX - rect.left, 0, rect.width),
      clamp(e.clientY - rect.top, 0, rect.height),
    ];
  };

  const findObstacleAt = (px: number, py: number): PixelObstacle | null => {
    const list = stateRef.current.pixelObstacles;
    for (let i = list.length - 1; i >= 0; i--) {
      if (pointInObstacle(px, py, list[i], 3)) {
        return list[i];
      }
    }
    return null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const [px, py] = getLocalCoords(e);
    const st = stateRef.current;
    st.hasPointer = true;
    st.pointerX = px;
    st.pointerY = py;
    st.targetX = px;
    st.targetY = py;
    st.pointerDown = true;
    st.downX = px;
    st.downY = py;
    st.movedSinceDown = false;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const [px, py] = getLocalCoords(e);
    const st = stateRef.current;
    st.hasPointer = true;
    st.pointerX = px;
    st.pointerY = py;
    st.targetX = px;
    st.targetY = py;

    if (st.pointerDown && Math.hypot(px - st.downX, py - st.downY) > 6) {
      st.movedSinceDown = true;
    }

    const hit = findObstacleAt(px, py);
    const nextHoverId = hit ? hit.id : null;
    if (st.hoveredObstacleId !== nextHoverId) {
      st.hoveredObstacleId = nextHoverId;
      setHoveringObstacle(nextHoverId !== null);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const [px, py] = getLocalCoords(e);
    const st = stateRef.current;
    const wasClick = st.pointerDown && !st.movedSinceDown;
    st.pointerDown = false;
    setDragging(false);

    if (!wasClick) return;

    const hit = findObstacleAt(px, py);
    if (hit) {
      // Clicking an existing obstacle removes it
      st.obstacles = st.obstacles.filter((item) => item.id !== hit.id);
      st.hoveredObstacleId = null;
      setHoveringObstacle(false);
      actionsRef.current.rebuildGeometry();
      return;
    }

    // Clicking empty area places a new rectangular architectural pillar (up to 14 obstacles)
    if (st.obstacles.length >= MAX_OBSTACLES) return;

    const variants: readonly { w: number; h: number; square?: boolean }[] = [
      { w: 46, h: 46, square: true },
      { w: 72, h: 26 },
      { w: 26, h: 72 },
      { w: 54, h: 36 },
    ];
    const variant = variants[st.pillarVariantCursor % variants.length];
    st.pillarVariantCursor += 1;

    const minDim = Math.min(st.width, st.height);
    const newObstacle: ObstacleSpec = {
      id: ++nextObstacleUid,
      nx: clamp(px / Math.max(1, st.width), 0.06, 0.94),
      ny: clamp(py / Math.max(1, st.height), 0.08, 0.92),
      nw: variant.square ? variant.w / Math.max(1, minDim) : variant.w / Math.max(1, st.width),
      nh: variant.square ? variant.h / Math.max(1, minDim) : variant.h / Math.max(1, st.height),
      angle: 0,
      square: variant.square,
    };

    st.obstacles = [...st.obstacles, newObstacle];
    actionsRef.current.rebuildGeometry();
  };

  const handlePointerCancel = () => {
    stateRef.current.pointerDown = false;
    setDragging(false);
  };

  const handlePointerLeave = () => {
    const st = stateRef.current;
    st.hasPointer = false;
    st.pointerDown = false;
    st.hoveredObstacleId = null;
    setDragging(false);
    setHoveringObstacle(false);
  };

  const handleSelectPreset = (id: ScenePresetId) => {
    setPreset(id);
    presetRef.current = id;
    actionsRef.current.applyPreset(id);
  };

  return (
    <section ref={sectionRef} id="raylight" className="raylight-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 19 / 2D 可见性多边形光线追踪 · 2D RAYCAST LIGHTING
            </div>
            <h2 className="specimen-title">
              实时光线追踪与阴影台 <span className="serif-italic">2D Raycast</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯 Canvas 2D 实时可见性多边形（Visibility Polygon）引擎：向所有障碍物顶点及边界角点发射 ±0.0001 弧度微偏射线，按极角排序构建精确光锥，并通过加法光学混合与三点软阴影采样实时投射建筑体积阴影。
          </p>
        </div>

        <div className="raylight-toolbar">
          <div className="mode-pills raylight-preset-pills" role="tablist" aria-label="建筑场景预设">
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={item.id === preset}
                className={`mode-pill raylight-preset-pill ${item.id === preset ? 'active' : ''}`}
                onClick={() => handleSelectPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="raylight-actions">
            <button
              type="button"
              className="shockwave-btn"
              onClick={() => actionsRef.current.randomizeWalls()}
            >
              <Shuffle size={13} />
              随机生成建筑墙
            </button>

            <button
              type="button"
              className="dock-icon-btn"
              onClick={() => actionsRef.current.resetScene()}
            >
              <RotateCcw size={13} />
              重置场景
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          className={`raylight-stage ${dragging ? 'dragging' : ''} ${
            hoveringObstacle ? 'hovering-obstacle' : ''
          }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onPointerLeave={handlePointerLeave}
        >
          <canvas ref={canvasRef} className="raylight-canvas" aria-hidden="true" />

          <div className="raylight-hud-top">
            <span className="raylight-chip">
              <Sun size={12} color="#ff5b37" />
              <span>
                {obstacleCount}/{MAX_OBSTACLES} 建筑柱体
              </span>
              <span className="raylight-chip-sep">·</span>
              <span>{rayCount} 条追踪射线</span>
              <span className="raylight-chip-sep">·</span>
              <span>{softShadows ? '3× 软阴影采样' : '1× 锐利硬阴影'}</span>
            </span>

            <span className="raylight-chip">
              <span className="raylight-spectrum" aria-hidden="true">
                <span className="raylight-dot vermilion" />
                {multiLights && <span className="raylight-dot cyan" />}
                {multiLights && <span className="raylight-dot amber" />}
              </span>
              <span>
                {multiLights ? '朱砂暖阳 + 冰川青 · 琥珀金' : '单源朱砂暖阳'}
              </span>
            </span>
          </div>

          {obstacleCount === 0 && (
            <div className="raylight-empty-banner">
              极简空厅已就绪 · 点击画布任意空地实时放置建筑柱体，构筑专属阴影迷宫
            </div>
          )}
        </div>

        <div className="raylight-controls-bar">
          <div className="raylight-toggles">
            <button
              type="button"
              className={`dock-icon-btn ${softShadows ? 'active' : ''}`}
              aria-pressed={softShadows}
              onClick={() => setSoftShadows((prev) => !prev)}
            >
              <span
                className={`raylight-dot ${softShadows ? 'vermilion' : ''}`}
                aria-hidden="true"
              />
              <Sparkles size={13} />
              {softShadows ? '软阴影笔影：开' : '软阴影笔影：关'}
            </button>

            <button
              type="button"
              className={`dock-icon-btn ${multiLights ? 'active-cyan' : ''}`}
              aria-pressed={multiLights}
              onClick={() => setMultiLights((prev) => !prev)}
            >
              <span
                className={`raylight-dot ${multiLights ? 'cyan' : ''}`}
                aria-hidden="true"
              />
              <Lightbulb size={13} />
              {multiLights ? '多色辅光：开' : '多色辅光：关'}
            </button>

            <button
              type="button"
              className={`dock-icon-btn ${showRays ? 'active-amber' : ''}`}
              aria-pressed={showRays}
              onClick={() => setShowRays((prev) => !prev)}
            >
              <span
                className={`raylight-dot ${showRays ? 'amber' : ''}`}
                aria-hidden="true"
              />
              <Radar size={13} />
              {showRays ? '射线可视化：开' : '射线可视化：关'}
            </button>
          </div>

          <div className="raylight-slider-group">
            <label className="slider-field">
              <Compass size={13} />
              <span>光照范围</span>
              <input
                type="range"
                min={240}
                max={760}
                step={10}
                value={lightRadius}
                onChange={(e) => setLightRadius(Number(e.target.value))}
                aria-label="光照范围"
              />
              <span className="raylight-slider-val">{lightRadius}px</span>
            </label>
          </div>
        </div>

        <div className="raylight-hint-row">
          <span>
            INTERACTION: 移动光标引导朱砂主光源 · 按住拖拽精调光位 · 点击空地放置建筑柱（上限 14 组）/ 点击柱体移除
          </span>
          <span>±0.0001 EPSILON VISIBILITY POLYGON · LIGHTER ADDITIVE BLEND · AUTO-PAUSE</span>
        </div>
      </div>
    </section>
  );
}
