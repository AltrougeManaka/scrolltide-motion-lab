import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Compass,
  Globe,
  Navigation,
  Pause,
  Play,
  Radio,
  Zap,
} from 'lucide-react';
import './OrbitalGlobe.css';

type GlobeStyleId = 'obsidian' | 'daylight';

interface TechHub {
  id: string;
  zh: string;
  en: string;
  code: string;
  lat: number;
  lon: number;
  quickFocus: boolean;
  /** Unit sphere Cartesian coordinates */
  x: number;
  y: number;
  z: number;
}

interface GlobeDot {
  x: number;
  y: number;
  z: number;
  isLand: boolean;
  /** Slight deterministic shimmer/brightness variation for crisp cartographic texture */
  shade: number;
}

interface FlightArc {
  id: string;
  fromIndex: number;
  toIndex: number;
  /** Pre-sampled 3D elevated great-circle points along the arc */
  points: ReadonlyArray<readonly [number, number, number]>;
  /** Great-circle angular span in radians */
  angularSpan: number;
  /** Accent color role */
  accent: 'cyan' | 'vermilion' | 'amber';
  /** Base continuous packet phase offset */
  phase: number;
  /** Base continuous cruise speed (progress / sec) */
  speed: number;
}

interface SyncBurstPacket {
  arcIndex: number;
  progress: number;
  speed: number;
  reverse: boolean;
}

interface ScreenHubHit {
  index: number;
  x: number;
  y: number;
  z: number;
}

interface StarPoint {
  nx: number;
  ny: number;
  r: number;
  alpha: number;
  phase: number;
}

const DEG2RAD = Math.PI / 180;
const TWO_PI = Math.PI * 2;
const CAM_DIST = 3.2;
const SILHOUETTE_SCALE = CAM_DIST / Math.sqrt(CAM_DIST * CAM_DIST - 1);
const DOT_COUNT = 1360;
const ARC_SEGMENTS = 36;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function wrapAngle(angle: number): number {
  let a = angle;
  while (a <= -Math.PI) a += TWO_PI;
  while (a > Math.PI) a -= TWO_PI;
  return a;
}

function latLonToVec3(latDeg: number, lonDeg: number): readonly [number, number, number] {
  const phi = latDeg * DEG2RAD;
  const lam = lonDeg * DEG2RAD;
  const cosPhi = Math.cos(phi);
  return [cosPhi * Math.sin(lam), Math.sin(phi), cosPhi * Math.cos(lam)];
}

/**
 * Lightweight high-recognition procedural continent polygons in [lon, lat] degrees.
 * Evaluated once at initialization against the Fibonacci sphere dots so land silhouettes
 * read unmistakably as planet Earth from every orbital angle.
 */
const CONTINENT_POLYGONS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  // North America + Central America
  [
    [-166, 65], [-160, 71], [-138, 70], [-116, 69], [-96, 69], [-82, 64],
    [-76, 61], [-64, 59], [-55, 52], [-61, 45], [-70, 42], [-75, 36],
    [-81, 30], [-81, 25], [-84, 29], [-90, 29], [-97, 26], [-96, 19],
    [-87, 21], [-83, 14], [-78, 8], [-82, 8], [-88, 13], [-95, 16],
    [-105, 19], [-110, 24], [-114, 31], [-121, 35], [-125, 42], [-126, 49],
    [-136, 57], [-148, 61], [-162, 56], [-166, 61],
  ],
  // Greenland
  [
    [-53, 60], [-42, 60], [-33, 68], [-20, 74], [-22, 82], [-44, 83],
    [-60, 81], [-70, 76], [-56, 70],
  ],
  // South America
  [
    [-79, 9], [-71, 12], [-61, 10], [-51, 2], [-41, -3], [-35, -7],
    [-38, -14], [-41, -22], [-49, -28], [-54, -35], [-63, -41], [-67, -51],
    [-70, -55], [-75, -50], [-73, -38], [-71, -20], [-81, -5], [-79, 2],
  ],
  // Europe (Western + Central + Eastern)
  [
    [-9, 37], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54],
    [14, 55], [22, 56], [28, 60], [42, 66], [59, 68], [60, 52],
    [44, 46], [36, 45], [29, 41], [24, 37], [18, 40], [15, 38],
    [11, 44], [5, 43], [0, 39], [-5, 36],
  ],
  // Scandinavia
  [
    [5, 59], [11, 58], [18, 60], [21, 64], [28, 70], [18, 70],
    [10, 64],
  ],
  // Great Britain & Ireland
  [
    [-6, 50], [2, 51], [1, 55], [-3, 59], [-7, 57], [-10, 52],
  ],
  // Africa
  [
    [-17, 15], [-13, 28], [-6, 36], [10, 37], [12, 33], [22, 33],
    [33, 31], [38, 22], [43, 12], [51, 11], [45, 2], [40, -10],
    [35, -24], [28, -33], [18, -35], [14, -22], [11, -7], [9, 4],
    [1, 6], [-8, 5], [-16, 10],
  ],
  // Madagascar
  [
    [44, -25], [47, -25], [50, -14], [47, -13], [44, -19],
  ],
  // Arabian Peninsula
  [
    [35, 30], [43, 31], [50, 29], [56, 25], [60, 22], [53, 16],
    [44, 13], [40, 20],
  ],
  // Mainland Asia (Siberia, Central Asia, China, India, Indochina, Korea)
  [
    [40, 41], [48, 47], [59, 53], [60, 68], [74, 72], [104, 77],
    [136, 73], [168, 69], [176, 65], [163, 59], [156, 51], [142, 54],
    [136, 44], [129, 35], [126, 38], [122, 40], [122, 31], [120, 23],
    [109, 20], [109, 12], [103, 2], [99, 7], [97, 16], [91, 22],
    [85, 20], [80, 11], [77, 8], [73, 19], [67, 24], [58, 25],
    [49, 30], [42, 37],
  ],
  // Japan Archipelago
  [
    [130, 31], [136, 33], [141, 36], [145, 43], [141, 45], [137, 38],
    [131, 34],
  ],
  // Maritime SE Asia (Sumatra / Java / Borneo)
  [
    [95, 5], [105, -6], [118, -8], [119, 4], [115, 7], [109, 2],
    [103, -2],
  ],
  // New Guinea
  [
    [132, -2], [142, -3], [150, -9], [143, -9], [136, -5],
  ],
  // Australia
  [
    [114, -22], [122, -17], [130, -12], [137, -12], [142, -11], [146, -18],
    [153, -26], [151, -36], [144, -39], [136, -35], [128, -32], [116, -35],
    [113, -27],
  ],
  // New Zealand
  [
    [167, -46], [173, -43], [178, -37], [174, -35], [171, -41],
  ],
];

function pointInPolygon(
  lon: number,
  lat: number,
  poly: ReadonlyArray<readonly [number, number]>
): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersects =
      yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}

function isLandCoordinate(latDeg: number, lonDeg: number): boolean {
  // Subtle polar ice cap dots at Antarctica edge (-72..-84)
  if (latDeg < -71) {
    const wave = Math.sin(lonDeg * 0.08) * 3.5 + Math.cos(lonDeg * 0.14) * 2.5;
    return latDeg < -73 + wave;
  }
  for (let i = 0; i < CONTINENT_POLYGONS.length; i++) {
    if (pointInPolygon(lonDeg, latDeg, CONTINENT_POLYGONS[i])) {
      return true;
    }
  }
  return false;
}

function buildFibonacciGlobeDots(count: number): readonly GlobeDot[] {
  const dots: GlobeDot[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;

    const latDeg = Math.asin(clamp(y, -1, 1)) / DEG2RAD;
    const lonDeg = Math.atan2(x, z) / DEG2RAD;
    const isLand = isLandCoordinate(latDeg, lonDeg);
    // Deterministic crisp shade variation per dot
    const hash = Math.sin(i * 12.9898 + latDeg * 0.7) * 43758.5453;
    const shade = 0.78 + (hash - Math.floor(hash)) * 0.32;

    dots.push({ x, y, z, isLand, shade });
  }

  return dots;
}

const RAW_HUBS: ReadonlyArray<{
  id: string;
  zh: string;
  en: string;
  code: string;
  lat: number;
  lon: number;
  quickFocus: boolean;
}> = [
  { id: 'shanghai', zh: '上海', en: 'Shanghai', code: 'SHA', lat: 31.23, lon: 121.47, quickFocus: true },
  { id: 'tokyo', zh: '东京', en: 'Tokyo', code: 'TYO', lat: 35.68, lon: 139.69, quickFocus: true },
  { id: 'sanfrancisco', zh: '旧金山', en: 'San Francisco', code: 'SFO', lat: 37.77, lon: -122.42, quickFocus: true },
  { id: 'london', zh: '伦敦', en: 'London', code: 'LON', lat: 51.51, lon: -0.13, quickFocus: true },
  { id: 'newyork', zh: '纽约', en: 'New York', code: 'NYC', lat: 40.71, lon: -74.01, quickFocus: true },
  { id: 'singapore', zh: '新加坡', en: 'Singapore', code: 'SIN', lat: 1.35, lon: 103.82, quickFocus: true },
  { id: 'zurich', zh: '苏黎世', en: 'Zurich', code: 'ZRH', lat: 47.37, lon: 8.54, quickFocus: false },
  { id: 'sydney', zh: '悉尼', en: 'Sydney', code: 'SYD', lat: -33.87, lon: 151.21, quickFocus: false },
];

const TECH_HUBS: readonly TechHub[] = RAW_HUBS.map((hub) => {
  const [x, y, z] = latLonToVec3(hub.lat, hub.lon);
  return { ...hub, x, y, z };
});

const QUICK_FOCUS_HUBS = TECH_HUBS.filter((h) => h.quickFocus);

const HUB_INDEX_BY_ID: Record<string, number> = Object.fromEntries(
  TECH_HUBS.map((hub, idx) => [hub.id, idx])
);

const ROUTE_SPECS: ReadonlyArray<{
  from: string;
  to: string;
  accent: 'cyan' | 'vermilion' | 'amber';
  speed: number;
}> = [
  { from: 'shanghai', to: 'tokyo', accent: 'cyan', speed: 0.36 },
  { from: 'shanghai', to: 'singapore', accent: 'vermilion', speed: 0.31 },
  { from: 'shanghai', to: 'sanfrancisco', accent: 'cyan', speed: 0.21 },
  { from: 'shanghai', to: 'zurich', accent: 'amber', speed: 0.22 },
  { from: 'tokyo', to: 'sanfrancisco', accent: 'vermilion', speed: 0.24 },
  { from: 'tokyo', to: 'sydney', accent: 'cyan', speed: 0.26 },
  { from: 'singapore', to: 'sydney', accent: 'amber', speed: 0.29 },
  { from: 'singapore', to: 'london', accent: 'cyan', speed: 0.2 },
  { from: 'sanfrancisco', to: 'newyork', accent: 'vermilion', speed: 0.34 },
  { from: 'newyork', to: 'london', accent: 'cyan', speed: 0.3 },
  { from: 'london', to: 'zurich', accent: 'amber', speed: 0.42 },
  { from: 'zurich', to: 'singapore', accent: 'vermilion', speed: 0.22 },
  { from: 'newyork', to: 'zurich', accent: 'amber', speed: 0.27 },
  { from: 'shanghai', to: 'sydney', accent: 'cyan', speed: 0.25 },
];

function buildFlightArcs(): readonly FlightArc[] {
  return ROUTE_SPECS.map((spec, idx) => {
    const fromIndex = HUB_INDEX_BY_ID[spec.from];
    const toIndex = HUB_INDEX_BY_ID[spec.to];
    const a = TECH_HUBS[fromIndex];
    const b = TECH_HUBS[toIndex];

    const dot = clamp(a.x * b.x + a.y * b.y + a.z * b.z, -0.9999, 0.9999);
    const omega = Math.acos(dot);
    const sinOmega = Math.sin(omega);
    const maxLift = 0.08 + 0.27 * Math.pow(omega / Math.PI, 0.85);

    const points: Array<readonly [number, number, number]> = [];
    for (let s = 0; s <= ARC_SEGMENTS; s++) {
      const t = s / ARC_SEGMENTS;
      let sx: number;
      let sy: number;
      let sz: number;
      if (sinOmega < 1e-4) {
        sx = a.x;
        sy = a.y;
        sz = a.z;
      } else {
        const wA = Math.sin((1 - t) * omega) / sinOmega;
        const wB = Math.sin(t * omega) / sinOmega;
        sx = wA * a.x + wB * b.x;
        sy = wA * a.y + wB * b.y;
        sz = wA * a.z + wB * b.z;
      }
      const r = 1 + maxLift * Math.sin(Math.PI * t);
      points.push([sx * r, sy * r, sz * r]);
    }

    return {
      id: `${spec.from}-${spec.to}`,
      fromIndex,
      toIndex,
      points,
      angularSpan: omega,
      accent: spec.accent,
      phase: (idx * 0.237) % 1,
      speed: spec.speed,
    };
  });
}

function buildStars(count: number): readonly StarPoint[] {
  const stars: StarPoint[] = [];
  for (let i = 0; i < count; i++) {
    const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
    const s3 = Math.sin(i * 419.2 + 73.1) * 43758.5453;
    stars.push({
      nx: s1 - Math.floor(s1),
      ny: s2 - Math.floor(s2),
      r: 0.55 + (s3 - Math.floor(s3)) * 1.05,
      alpha: 0.14 + (s3 - Math.floor(s3)) * 0.34,
      phase: i * 0.73,
    });
  }
  return stars;
}

const GLOBE_DOTS = buildFibonacciGlobeDots(DOT_COUNT);
const LAND_DOT_COUNT = GLOBE_DOTS.filter((d) => d.isLand).length;
const FLIGHT_ARCS = buildFlightArcs();
const STARFIELD = buildStars(88);

function formatLatLon(lat: number, lon: number): string {
  const latStr = `${Math.abs(lat).toFixed(1)}°${lat >= 0 ? 'N' : 'S'}`;
  const lonStr = `${Math.abs(lon).toFixed(1)}°${lon >= 0 ? 'E' : 'W'}`;
  return `${latStr} · ${lonStr}`;
}

export function OrbitalGlobe() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [styleId, setStyleId] = useState<GlobeStyleId>('obsidian');
  const [autoRotate, setAutoRotate] = useState(true);
  const [showArcs, setShowArcs] = useState(true);
  const [focusedCityId, setFocusedCityId] = useState<string>('shanghai');
  const [pulseCount, setPulseCount] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [hoveringHub, setHoveringHub] = useState(false);

  const initialHub = TECH_HUBS[0];
  const stateRef = useRef({
    inView: true,
    styleId: 'obsidian' as GlobeStyleId,
    autoRotate: true,
    showArcs: true,
    focusedHubIndex: 0,
    hoveredHubIndex: -1,
    width: 960,
    height: 560,
    dpr: 1,
    // Orbital angles (radians): yaw brings target longitude to +Z; pitch tilts latitude
    yaw: -initialHub.lon * DEG2RAD,
    pitch: clamp(initialHub.lat * DEG2RAD, -1.08, 1.08),
    velYaw: 0,
    velPitch: 0,
    // Smooth city focus transition state
    focusActive: false,
    targetYaw: -initialHub.lon * DEG2RAD,
    targetPitch: clamp(initialHub.lat * DEG2RAD, -1.08, 1.08),
    focusDwellTimer: 0,
    // Pointer drag tracking
    pointerDown: false,
    pointerId: -1,
    lastPointerX: 0,
    lastPointerY: 0,
    downPointerX: 0,
    downPointerY: 0,
    dragDistance: 0,
    // Time & effects
    simTime: 0,
    globalPulseFlash: 0,
    focusRippleFlash: 0,
    syncPackets: [] as SyncBurstPacket[],
    // Hit test cache for clickable 3D hub beacons
    screenHubHits: [] as ScreenHubHit[],
  });

  stateRef.current.styleId = styleId;
  stateRef.current.autoRotate = autoRotate;
  stateRef.current.showArcs = showArcs;

  const focusHubByIndex = (hubIndex: number) => {
    const hub = TECH_HUBS[hubIndex];
    if (!hub) return;
    const st = stateRef.current;
    st.focusedHubIndex = hubIndex;
    st.targetYaw = -hub.lon * DEG2RAD;
    st.targetPitch = clamp(hub.lat * DEG2RAD, -1.08, 1.08);
    st.focusActive = true;
    st.focusDwellTimer = 2.6;
    st.velYaw = 0;
    st.velPitch = 0;
    st.focusRippleFlash = 1.0;
    setFocusedCityId(hub.id);
  };

  const triggerGlobalPulse = () => {
    const st = stateRef.current;
    if (!st.showArcs) {
      st.showArcs = true;
      setShowArcs(true);
    }
    st.globalPulseFlash = 1.0;
    const bursts: SyncBurstPacket[] = [];
    for (let i = 0; i < FLIGHT_ARCS.length; i++) {
      const arc = FLIGHT_ARCS[i];
      bursts.push({
        arcIndex: i,
        progress: 0,
        speed: 0.72 + (i % 4) * 0.07,
        reverse: false,
      });
      // Echo return wave on focused city routes for rich bidirectional radar telemetry
      if (arc.fromIndex === st.focusedHubIndex || arc.toIndex === st.focusedHubIndex) {
        bursts.push({
          arcIndex: i,
          progress: 0,
          speed: 0.64,
          reverse: true,
        });
      }
    }
    st.syncPackets = [...st.syncPackets.slice(-28), ...bursts];
    setPulseCount((prev) => prev + 1);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const section = sectionRef.current;
    if (!canvas || !section) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(260, Math.round(rect.width));
      const cssH = Math.max(260, Math.round(rect.height));
      const targetW = Math.floor(cssW * dpr);
      const targetH = Math.floor(cssH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const st = stateRef.current;
      st.width = cssW;
      st.height = cssH;
      st.dpr = dpr;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastNow = performance.now();
    let rafId = 0;

    const renderFrame = (dt: number) => {
      const st = stateRef.current;
      const w = st.width;
      const h = st.height;
      const isDay = st.styleId === 'daylight';
      const motionScale = reducedMotion ? 0.35 : 1;

      st.simTime += dt * motionScale;
      const t = st.simTime;

      // Decay flash envelopes
      if (st.globalPulseFlash > 0) {
        st.globalPulseFlash = Math.max(0, st.globalPulseFlash - dt * 0.85);
      }
      if (st.focusRippleFlash > 0) {
        st.focusRippleFlash = Math.max(0, st.focusRippleFlash - dt * 1.15);
      }

      // Advance synchronized pulse burst packets
      if (st.syncPackets.length > 0) {
        for (let i = st.syncPackets.length - 1; i >= 0; i--) {
          st.syncPackets[i].progress += dt * st.syncPackets[i].speed * motionScale;
          if (st.syncPackets[i].progress >= 1.08) {
            st.syncPackets.splice(i, 1);
          }
        }
      }

      // Update globe rotation: smooth city SLERP focus > drag inertia > gentle auto-rotation
      if (!st.pointerDown) {
        if (st.focusActive) {
          const dYaw = wrapAngle(st.targetYaw - st.yaw);
          const dPitch = st.targetPitch - st.pitch;
          const ease = 1 - Math.exp(-6.2 * dt);
          st.yaw = wrapAngle(st.yaw + dYaw * ease);
          st.pitch = clamp(st.pitch + dPitch * ease, -1.12, 1.12);
          if (Math.abs(dYaw) < 0.0025 && Math.abs(dPitch) < 0.0025) {
            st.yaw = st.targetYaw;
            st.pitch = st.targetPitch;
            st.focusActive = false;
          }
        } else {
          // Exponential inertia damping
          if (Math.abs(st.velYaw) > 0.0004 || Math.abs(st.velPitch) > 0.0004) {
            st.yaw = wrapAngle(st.yaw + st.velYaw * dt);
            st.pitch = clamp(st.pitch + st.velPitch * dt, -1.12, 1.12);
            const damp = Math.exp(-3.4 * dt);
            st.velYaw *= damp;
            st.velPitch *= damp;
          } else {
            st.velYaw = 0;
            st.velPitch = 0;
          }

          if (st.focusDwellTimer > 0) {
            st.focusDwellTimer = Math.max(0, st.focusDwellTimer - dt);
          } else if (st.autoRotate) {
            // Subtle eastward orbital spin + gentle pitch return toward ~18°N
            st.yaw = wrapAngle(st.yaw + 0.145 * dt * motionScale);
          }
        }
      }

      const cosY = Math.cos(st.yaw);
      const sinY = Math.sin(st.yaw);
      const cosP = Math.cos(st.pitch);
      const sinP = Math.sin(st.pitch);

      const cx = w * 0.5;
      const cy = h * 0.51;
      const radius = Math.min(w, h) * 0.375;
      const rSil = radius * SILHOUETTE_SCALE;

      // Project a 3D unit-or-elevated world point to 2D canvas + rotated depth
      const project = (
        px: number,
        py: number,
        pz: number
      ): readonly [number, number, number, number] => {
        const x1 = px * cosY + pz * sinY;
        const z1 = -px * sinY + pz * cosY;
        const y2 = py * cosP - z1 * sinP;
        const z2 = py * sinP + z1 * cosP;
        const persp = CAM_DIST / (CAM_DIST - z2);
        return [cx + x1 * radius * persp, cy - y2 * radius * persp, z2, persp];
      };

      // Reset transform & paint stage backdrop
      ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';

      if (isDay) {
        const bgGrad = ctx.createRadialGradient(
          cx,
          cy * 0.88,
          radius * 0.15,
          cx,
          cy,
          Math.max(w, h) * 0.78
        );
        bgGrad.addColorStop(0, '#f7faf9');
        bgGrad.addColorStop(0.55, '#ebf2f0');
        bgGrad.addColorStop(1, '#dce7e4');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Subtle architectural drafting compass circles in Daylight Atlas
        ctx.save();
        ctx.strokeStyle = 'rgba(16, 54, 66, 0.065)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, rSil * 1.18, 0, TWO_PI);
        ctx.stroke();
        ctx.setLineDash([3, 7]);
        ctx.beginPath();
        ctx.arc(cx, cy, rSil * 1.32, 0, TWO_PI);
        ctx.stroke();
        ctx.restore();
      } else {
        const bgGrad = ctx.createRadialGradient(
          cx,
          cy * 0.9,
          radius * 0.15,
          cx,
          cy,
          Math.max(w, h) * 0.78
        );
        bgGrad.addColorStop(0, '#0c1526');
        bgGrad.addColorStop(0.52, '#070b14');
        bgGrad.addColorStop(1, '#04060a');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Distant restrained deep-space stars
        for (let i = 0; i < STARFIELD.length; i++) {
          const s = STARFIELD[i];
          const twinkle = 0.65 + 0.35 * Math.sin(t * 1.3 + s.phase);
          ctx.fillStyle = `rgba(214, 232, 255, ${(s.alpha * twinkle).toFixed(3)})`;
          ctx.fillRect(s.nx * w, s.ny * h, s.r, s.r);
        }

        // Subtle outer telemetry radar ring with degree ticks
        ctx.save();
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, rSil * 1.19, 0, TWO_PI);
        ctx.stroke();

        const tickR1 = rSil * 1.17;
        const tickR2 = rSil * 1.21;
        ctx.beginPath();
        for (let deg = 0; deg < 360; deg += 15) {
          const a = deg * DEG2RAD;
          const ca = Math.cos(a);
          const sa = Math.sin(a);
          ctx.moveTo(cx + ca * tickR1, cy + sa * tickR1);
          ctx.lineTo(cx + ca * tickR2, cy + sa * tickR2);
        }
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.14)';
        ctx.stroke();
        ctx.restore();
      }

      // 1. Outer Atmospheric Halo / Soft Contact Shadow
      const pulseBoost = st.globalPulseFlash * 0.22;
      if (isDay) {
        // Soft porcelain studio shadow under the globe
        const shadowGrad = ctx.createRadialGradient(
          cx,
          cy + rSil * 0.94,
          rSil * 0.1,
          cx,
          cy + rSil * 0.94,
          rSil * 0.95
        );
        shadowGrad.addColorStop(0, 'rgba(14, 48, 58, 0.16)');
        shadowGrad.addColorStop(0.55, 'rgba(14, 48, 58, 0.06)');
        shadowGrad.addColorStop(1, 'rgba(14, 48, 58, 0)');
        ctx.save();
        ctx.scale(1, 0.24);
        ctx.fillStyle = shadowGrad;
        ctx.beginPath();
        ctx.arc(cx, (cy + rSil * 1.06) / 0.24, rSil * 0.95, 0, TWO_PI);
        ctx.fill();
        ctx.restore();

        const outerAtmo = ctx.createRadialGradient(cx, cy, rSil * 0.94, cx, cy, rSil * 1.18);
        outerAtmo.addColorStop(0, `rgba(14, 116, 144, ${(0.12 + pulseBoost * 0.4).toFixed(3)})`);
        outerAtmo.addColorStop(0.45, `rgba(56, 189, 248, ${(0.05 + pulseBoost * 0.2).toFixed(3)})`);
        outerAtmo.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = outerAtmo;
        ctx.beginPath();
        ctx.arc(cx, cy, rSil * 1.18, 0, TWO_PI);
        ctx.fill();
      } else {
        const outerAtmo = ctx.createRadialGradient(cx, cy, rSil * 0.92, cx, cy, rSil * 1.24);
        outerAtmo.addColorStop(0, `rgba(56, 189, 248, ${(0.22 + pulseBoost).toFixed(3)})`);
        outerAtmo.addColorStop(0.42, `rgba(56, 189, 248, ${(0.075 + pulseBoost * 0.45).toFixed(3)})`);
        outerAtmo.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = outerAtmo;
        ctx.beginPath();
        ctx.arc(cx, cy, rSil * 1.24, 0, TWO_PI);
        ctx.fill();
      }

      // 2. Globe Sphere Body with Directional Shading
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, rSil, 0, TWO_PI);
      ctx.clip();

      if (isDay) {
        const sphereGrad = ctx.createRadialGradient(
          cx - rSil * 0.34,
          cy - rSil * 0.34,
          rSil * 0.08,
          cx,
          cy,
          rSil * 1.05
        );
        sphereGrad.addColorStop(0, '#ffffff');
        sphereGrad.addColorStop(0.48, '#edf4f2');
        sphereGrad.addColorStop(0.82, '#d5e4e1');
        sphereGrad.addColorStop(1, '#b8cfd0');
        ctx.fillStyle = sphereGrad;
        ctx.fillRect(cx - rSil, cy - rSil, rSil * 2, rSil * 2);
      } else {
        const sphereGrad = ctx.createRadialGradient(
          cx - rSil * 0.34,
          cy - rSil * 0.32,
          rSil * 0.08,
          cx,
          cy,
          rSil * 1.08
        );
        sphereGrad.addColorStop(0, '#132036');
        sphereGrad.addColorStop(0.45, '#0b1220');
        sphereGrad.addColorStop(0.82, '#060a12');
        sphereGrad.addColorStop(1, '#04060b');
        ctx.fillStyle = sphereGrad;
        ctx.fillRect(cx - rSil, cy - rSil, rSil * 2, rSil * 2);
      }

      // 3. Subtle Latitude & Longitude Meridian Rings (front hemisphere)
      const drawGraticuleCurve = (
        steps: number,
        pointAt: (s: number) => readonly [number, number, number],
        strokeStyle: string,
        lineWidth: number
      ) => {
        ctx.beginPath();
        let penDown = false;
        for (let s = 0; s <= steps; s++) {
          const [px, py, pz] = pointAt(s);
          const [sx, sy, z2] = project(px, py, pz);
          if (z2 > -0.02) {
            if (!penDown) {
              ctx.moveTo(sx, sy);
              penDown = true;
            } else {
              ctx.lineTo(sx, sy);
            }
          } else {
            penDown = false;
          }
        }
        ctx.strokeStyle = strokeStyle;
        ctx.lineWidth = lineWidth;
        ctx.stroke();
      };

      const gratWeak = isDay ? 'rgba(15, 74, 88, 0.085)' : 'rgba(125, 211, 252, 0.075)';
      const gratAccent = isDay ? 'rgba(15, 74, 88, 0.17)' : 'rgba(125, 211, 252, 0.16)';

      // Latitude parallels (-60, -30, 0, +30, +60)
      const parallels = [-60, -30, 0, 30, 60];
      for (let i = 0; i < parallels.length; i++) {
        const lat = parallels[i];
        const phi = lat * DEG2RAD;
        const cPhi = Math.cos(phi);
        const sPhi = Math.sin(phi);
        drawGraticuleCurve(
          72,
          (s) => {
            const lam = (s / 72) * TWO_PI - Math.PI;
            return [cPhi * Math.sin(lam), sPhi, cPhi * Math.cos(lam)];
          },
          lat === 0 ? gratAccent : gratWeak,
          lat === 0 ? 1.05 : 0.75
        );
      }

      // Longitude meridians every 30°
      for (let lon = -150; lon <= 180; lon += 30) {
        const lam = lon * DEG2RAD;
        const sLam = Math.sin(lam);
        const cLam = Math.cos(lam);
        drawGraticuleCurve(
          48,
          (s) => {
            const phi = -Math.PI * 0.5 + (s / 48) * Math.PI;
            const cPhi = Math.cos(phi);
            return [cPhi * sLam, Math.sin(phi), cPhi * cLam];
          },
          lon === 0 ? gratAccent : gratWeak,
          lon === 0 ? 1.0 : 0.7
        );
      }

      // 4. Fibonacci Dot-Matrix Earth (Ocean + Continent Mask)
      // Back-side faint ghost dots for subtle 3D glass-sphere depth, then bright front-facing dots
      const lightX = -0.45;
      const lightY = 0.5;
      const lightZ = 0.74;

      for (let pass = 0; pass < 2; pass++) {
        const frontPass = pass === 1;
        for (let i = 0; i < GLOBE_DOTS.length; i++) {
          const d = GLOBE_DOTS[i];
          const x1 = d.x * cosY + d.z * sinY;
          const z1 = -d.x * sinY + d.z * cosY;
          const y2 = d.y * cosP - z1 * sinP;
          const z2 = d.y * sinP + z1 * cosP;

          if (frontPass ? z2 < 0 : z2 >= 0) continue;

          // Back-side only renders ultra-subtle land silhouette for translucent globe feel
          if (!frontPass && !d.isLand) continue;

          const persp = CAM_DIST / (CAM_DIST - z2);
          const sx = cx + x1 * radius * persp;
          const sy = cy - y2 * radius * persp;

          if (!frontPass) {
            const backAlpha = (0.045 + (z2 + 1) * 0.05) * (isDay ? 0.65 : 1);
            ctx.fillStyle = isDay
              ? `rgba(18, 72, 86, ${backAlpha.toFixed(3)})`
              : `rgba(56, 189, 248, ${backAlpha.toFixed(3)})`;
            const dotR = 1.05 * persp;
            ctx.beginPath();
            ctx.arc(sx, sy, dotR, 0, TWO_PI);
            ctx.fill();
            continue;
          }

          // Front hemisphere dot with horizon foreshortening & directional illumination
          const facing = clamp(z2, 0, 1);
          const ndotl = clamp(x1 * lightX + y2 * lightY + z2 * lightZ, 0, 1);

          if (d.isLand) {
            const dotR = (1.35 + facing * 1.15) * (radius / 215);
            const alpha = clamp(0.24 + facing * 0.76, 0.2, 1) * d.shade;
            if (isDay) {
              // Deep porcelain ink-teal land dots
              const rCol = Math.round(14 + (1 - ndotl) * 14);
              const gCol = Math.round(74 + ndotl * 34);
              const bCol = Math.round(92 + ndotl * 36);
              ctx.fillStyle = `rgba(${rCol}, ${gCol}, ${bCol}, ${clamp(alpha, 0.2, 0.94).toFixed(3)})`;
            } else {
              // Bright titanium-white & glacial cyan land dots (Stripe / GitHub aesthetic)
              const boost = st.globalPulseFlash * 0.25;
              const rCol = Math.round(135 + ndotl * 105 + boost * 40);
              const gCol = Math.round(212 + ndotl * 38 + boost * 20);
              const bCol = 255;
              ctx.fillStyle = `rgba(${Math.min(255, rCol)}, ${Math.min(255, gCol)}, ${bCol}, ${clamp(alpha, 0.25, 0.98).toFixed(3)})`;
            }
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(1.0, dotR), 0, TWO_PI);
            ctx.fill();
          } else {
            // Subtle ocean dot-matrix
            const dotR = (0.72 + facing * 0.42) * (radius / 215);
            const alpha = (0.07 + facing * 0.16) * (isDay ? 0.95 : 1);
            ctx.fillStyle = isDay
              ? `rgba(110, 140, 148, ${alpha.toFixed(3)})`
              : `rgba(71, 95, 126, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(0.65, dotR), 0, TWO_PI);
            ctx.fill();
          }
        }
      }

      // 5. Inner Atmospheric Fresnel Rim Glow
      const fresnel = ctx.createRadialGradient(cx, cy, rSil * 0.74, cx, cy, rSil);
      if (isDay) {
        fresnel.addColorStop(0, 'rgba(14, 116, 144, 0)');
        fresnel.addColorStop(0.76, 'rgba(14, 116, 144, 0.04)');
        fresnel.addColorStop(0.95, `rgba(14, 116, 144, ${(0.18 + pulseBoost * 0.35).toFixed(3)})`);
        fresnel.addColorStop(1, `rgba(255, 255, 255, ${(0.55 + pulseBoost * 0.2).toFixed(3)})`);
      } else {
        fresnel.addColorStop(0, 'rgba(56, 189, 248, 0)');
        fresnel.addColorStop(0.7, 'rgba(56, 189, 248, 0.045)');
        fresnel.addColorStop(0.92, `rgba(56, 189, 248, ${(0.22 + pulseBoost * 0.7).toFixed(3)})`);
        fresnel.addColorStop(1, `rgba(186, 230, 253, ${(0.52 + pulseBoost * 0.45).toFixed(3)})`);
      }
      ctx.fillStyle = fresnel;
      ctx.fillRect(cx - rSil, cy - rSil, rSil * 2, rSil * 2);

      ctx.restore(); // End globe clip

      // Crisp Fresnel Rim Stroke
      ctx.beginPath();
      ctx.arc(cx, cy, rSil, 0, TWO_PI);
      ctx.strokeStyle = isDay
        ? `rgba(14, 96, 116, ${(0.28 + pulseBoost * 0.3).toFixed(3)})`
        : `rgba(125, 211, 252, ${(0.36 + pulseBoost * 0.5).toFixed(3)})`;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // 6. 3D Great-Circle Flight Arcs & Traveling Light Packets
      const isPointVisibleOverGlobe = (sx: number, sy: number, z2: number): boolean => {
        if (z2 >= 0.0) return true;
        const distFromCenter = Math.hypot(sx - cx, sy - cy);
        return distFromCenter > rSil * 0.99;
      };

      if (st.showArcs) {
        const projectedArcs: Array<Array<readonly [number, number, number, boolean]>> = [];

        for (let aIdx = 0; aIdx < FLIGHT_ARCS.length; aIdx++) {
          const arc = FLIGHT_ARCS[aIdx];
          const isFocusedRoute =
            arc.fromIndex === st.focusedHubIndex || arc.toIndex === st.focusedHubIndex;
          const projPts: Array<readonly [number, number, number, boolean]> = new Array(
            arc.points.length
          );

          for (let s = 0; s < arc.points.length; s++) {
            const p = arc.points[s];
            const [sx, sy, z2] = project(p[0], p[1], p[2]);
            projPts[s] = [sx, sy, z2, isPointVisibleOverGlobe(sx, sy, z2)];
          }
          projectedArcs.push(projPts);

          // Draw visible great-circle arc segments
          let baseRgb: readonly [number, number, number];
          if (isDay) {
            baseRgb =
              arc.accent === 'vermilion'
                ? [229, 72, 38]
                : arc.accent === 'amber'
                  ? [217, 119, 6]
                  : [2, 132, 199];
          } else {
            baseRgb =
              arc.accent === 'vermilion'
                ? [255, 91, 55]
                : arc.accent === 'amber'
                  ? [245, 158, 11]
                  : [56, 189, 248];
          }

          const routeAlpha =
            (isFocusedRoute ? 0.56 : 0.26) + st.globalPulseFlash * (isFocusedRoute ? 0.25 : 0.18);

          ctx.save();
          ctx.beginPath();
          let drawing = false;
          for (let s = 0; s < projPts.length; s++) {
            const [sx, sy, , vis] = projPts[s];
            if (vis) {
              if (!drawing) {
                ctx.moveTo(sx, sy);
                drawing = true;
              } else {
                ctx.lineTo(sx, sy);
              }
            } else {
              drawing = false;
            }
          }
          ctx.strokeStyle = `rgba(${baseRgb[0]}, ${baseRgb[1]}, ${baseRgb[2]}, ${clamp(routeAlpha, 0.12, 0.92).toFixed(3)})`;
          ctx.lineWidth = isFocusedRoute ? 1.65 : 1.05;
          ctx.stroke();

          // Continuous glowing traveling light packet along each arc
          const drawPacket = (
            progress: number,
            reverse: boolean,
            rgb: readonly [number, number, number],
            tailFrac: number,
            headRadius: number,
            intensity: number
          ) => {
            const u = reverse ? 1 - progress : progress;
            if (u < 0 || u > 1) return;

            const idxFloat = u * ARC_SEGMENTS;
            const i0 = Math.min(ARC_SEGMENTS - 1, Math.floor(idxFloat));
            const frac = idxFloat - i0;
            const p0 = projPts[i0];
            const p1 = projPts[i0 + 1];
            const hx = p0[0] + (p1[0] - p0[0]) * frac;
            const hy = p0[1] + (p1[1] - p0[1]) * frac;
            const hz = p0[2] + (p1[2] - p0[2]) * frac;
            if (!isPointVisibleOverGlobe(hx, hy, hz)) return;

            // Draw tapered luminous tail
            const tailSteps = 8;
            for (let k = 0; k < tailSteps; k++) {
              const fA = k / tailSteps;
              const fB = (k + 1) / tailSteps;
              const uA = clamp(u + (reverse ? 1 : -1) * fA * tailFrac, 0, 1);
              const uB = clamp(u + (reverse ? 1 : -1) * fB * tailFrac, 0, 1);

              const aF = uA * ARC_SEGMENTS;
              const aI = Math.min(ARC_SEGMENTS - 1, Math.floor(aF));
              const aT = aF - aI;
              const ax = projPts[aI][0] + (projPts[aI + 1][0] - projPts[aI][0]) * aT;
              const ay = projPts[aI][1] + (projPts[aI + 1][1] - projPts[aI][1]) * aT;
              const az = projPts[aI][2] + (projPts[aI + 1][2] - projPts[aI][2]) * aT;

              const bF = uB * ARC_SEGMENTS;
              const bI = Math.min(ARC_SEGMENTS - 1, Math.floor(bF));
              const bT = bF - bI;
              const bx = projPts[bI][0] + (projPts[bI + 1][0] - projPts[bI][0]) * bT;
              const by = projPts[bI][1] + (projPts[bI + 1][1] - projPts[bI][1]) * bT;

              if (!isPointVisibleOverGlobe(ax, ay, az)) continue;

              const segAlpha = (1 - fA) * 0.82 * intensity;
              ctx.beginPath();
              ctx.moveTo(ax, ay);
              ctx.lineTo(bx, by);
              ctx.strokeStyle = `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${segAlpha.toFixed(3)})`;
              ctx.lineWidth = headRadius * (1.25 - fA * 0.75);
              ctx.lineCap = 'round';
              ctx.stroke();
            }

            // Glowing packet halo + hot core
            const halo = ctx.createRadialGradient(hx, hy, 0.5, hx, hy, headRadius * 4.2);
            halo.addColorStop(0, `rgba(255, 255, 255, ${(0.95 * intensity).toFixed(3)})`);
            halo.addColorStop(
              0.35,
              `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${(0.72 * intensity).toFixed(3)})`
            );
            halo.addColorStop(1, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, 0)`);
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(hx, hy, headRadius * 4.2, 0, TWO_PI);
            ctx.fill();

            ctx.fillStyle = isDay ? '#ffffff' : '#f8fdff';
            ctx.beginPath();
            ctx.arc(hx, hy, headRadius * 0.85, 0, TWO_PI);
            ctx.fill();
          };

          const cruiseProg = (t * arc.speed + arc.phase) % 1;
          drawPacket(
            cruiseProg,
            false,
            baseRgb,
            isFocusedRoute ? 0.19 : 0.14,
            isFocusedRoute ? 2.5 : 1.9,
            isFocusedRoute ? 1.0 : 0.76
          );
          ctx.restore();
        }

        // High-energy Synchronized Global Pulse Packets
        if (st.syncPackets.length > 0) {
          ctx.save();
          if (!isDay) {
            ctx.globalCompositeOperation = 'lighter';
          }
          for (let i = 0; i < st.syncPackets.length; i++) {
            const pkt = st.syncPackets[i];
            const projPts = projectedArcs[pkt.arcIndex];
            if (!projPts) continue;
            const u = pkt.reverse ? 1 - pkt.progress : pkt.progress;
            if (u < 0 || u > 1) continue;

            const idxFloat = u * ARC_SEGMENTS;
            const i0 = Math.min(ARC_SEGMENTS - 1, Math.floor(idxFloat));
            const frac = idxFloat - i0;
            const p0 = projPts[i0];
            const p1 = projPts[i0 + 1];
            const hx = p0[0] + (p1[0] - p0[0]) * frac;
            const hy = p0[1] + (p1[1] - p0[1]) * frac;
            const hz = p0[2] + (p1[2] - p0[2]) * frac;
            if (!isPointVisibleOverGlobe(hx, hy, hz)) continue;

            const pulseRgb: readonly [number, number, number] = isDay
              ? [229, 72, 38]
              : pkt.reverse
                ? [255, 118, 72]
                : [125, 232, 255];

            // Brilliant comet tail
            const tailSteps = 10;
            for (let k = 0; k < tailSteps; k++) {
              const fA = k / tailSteps;
              const fB = (k + 1) / tailSteps;
              const uA = clamp(u + (pkt.reverse ? 1 : -1) * fA * 0.26, 0, 1);
              const uB = clamp(u + (pkt.reverse ? 1 : -1) * fB * 0.26, 0, 1);

              const aF = uA * ARC_SEGMENTS;
              const aI = Math.min(ARC_SEGMENTS - 1, Math.floor(aF));
              const aT = aF - aI;
              const ax = projPts[aI][0] + (projPts[aI + 1][0] - projPts[aI][0]) * aT;
              const ay = projPts[aI][1] + (projPts[aI + 1][1] - projPts[aI][1]) * aT;
              const az = projPts[aI][2] + (projPts[aI + 1][2] - projPts[aI][2]) * aT;

              const bF = uB * ARC_SEGMENTS;
              const bI = Math.min(ARC_SEGMENTS - 1, Math.floor(bF));
              const bT = bF - bI;
              const bx = projPts[bI][0] + (projPts[bI + 1][0] - projPts[bI][0]) * bT;
              const by = projPts[bI][1] + (projPts[bI + 1][1] - projPts[bI][1]) * bT;

              if (!isPointVisibleOverGlobe(ax, ay, az)) continue;

              ctx.beginPath();
              ctx.moveTo(ax, ay);
              ctx.lineTo(bx, by);
              ctx.strokeStyle = `rgba(${pulseRgb[0]}, ${pulseRgb[1]}, ${pulseRgb[2]}, ${((1 - fA) * 0.92).toFixed(3)})`;
              ctx.lineWidth = 3.8 * (1 - fA * 0.65);
              ctx.lineCap = 'round';
              ctx.stroke();
            }

            const flare = ctx.createRadialGradient(hx, hy, 1, hx, hy, 16);
            flare.addColorStop(0, 'rgba(255, 255, 255, 1)');
            flare.addColorStop(0.32, `rgba(${pulseRgb[0]}, ${pulseRgb[1]}, ${pulseRgb[2]}, 0.85)`);
            flare.addColorStop(1, `rgba(${pulseRgb[0]}, ${pulseRgb[1]}, ${pulseRgb[2]}, 0)`);
            ctx.fillStyle = flare;
            ctx.beginPath();
            ctx.arc(hx, hy, 16, 0, TWO_PI);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      // 7. 8 Global Tech Hub Beacons, Concentric Ripples & Bilingual Labels
      const hitList: ScreenHubHit[] = [];
      const hubRenderQueue: Array<{
        index: number;
        hub: TechHub;
        sx: number;
        sy: number;
        z2: number;
      }> = [];

      for (let i = 0; i < TECH_HUBS.length; i++) {
        const hub = TECH_HUBS[i];
        const [sx, sy, z2] = project(hub.x, hub.y, hub.z);
        hubRenderQueue.push({ index: i, hub, sx, sy, z2 });
        if (z2 > -0.04) {
          hitList.push({ index: i, x: sx, y: sy, z: z2 });
        }
      }
      st.screenHubHits = hitList;

      // Painter's sort far-to-near so foreground beacons and labels stay razor-sharp
      hubRenderQueue.sort((a, b) => a.z2 - b.z2);

      // Keep track of drawn label bounding boxes to gently dodge overlaps when cities cluster
      const placedLabels: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];

      for (let q = 0; q < hubRenderQueue.length; q++) {
        const { index, hub, sx, sy, z2 } = hubRenderQueue[q];
        if (z2 < -0.04) continue;

        const visibility = clamp((z2 + 0.04) / 0.26, 0, 1);
        const isFocused = index === st.focusedHubIndex;
        const isHovered = index === st.hoveredHubIndex;

        const beaconRgb: readonly [number, number, number] = isFocused
          ? isDay
            ? [229, 72, 38]
            : [255, 91, 55]
          : isHovered
            ? [245, 158, 11]
            : isDay
              ? [14, 116, 144]
              : [56, 189, 248];

        // Pulsing concentric ripples on front-facing hubs
        const rippleCount = isFocused ? 2 : 1;
        for (let rIdx = 0; rIdx < rippleCount; rIdx++) {
          const phase = (t * (isFocused ? 0.85 : 0.58) + index * 0.19 + rIdx * 0.5) % 1;
          const maxRipple = isFocused ? 26 : 18;
          const rCur = 4 + phase * maxRipple;
          const rAlpha = (1 - phase) * (isFocused ? 0.72 : 0.45) * visibility;
          ctx.beginPath();
          ctx.arc(sx, sy, rCur, 0, TWO_PI);
          ctx.strokeStyle = `rgba(${beaconRgb[0]}, ${beaconRgb[1]}, ${beaconRgb[2]}, ${rAlpha.toFixed(3)})`;
          ctx.lineWidth = isFocused ? 1.45 : 1.05;
          ctx.stroke();
        }

        // Global sync pulse shockwave ring at every visible hub
        if (st.globalPulseFlash > 0.01) {
          const waveP = 1 - st.globalPulseFlash;
          const waveR = 6 + waveP * 38;
          ctx.beginPath();
          ctx.arc(sx, sy, waveR, 0, TWO_PI);
          ctx.strokeStyle = `rgba(${beaconRgb[0]}, ${beaconRgb[1]}, ${beaconRgb[2]}, ${(st.globalPulseFlash * 0.75 * visibility).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // Focus target reticle
        if (isFocused) {
          const retR = 9.5 + st.focusRippleFlash * 8;
          ctx.beginPath();
          ctx.arc(sx, sy, retR, 0, TWO_PI);
          ctx.strokeStyle = `rgba(${beaconRgb[0]}, ${beaconRgb[1]}, ${beaconRgb[2]}, ${(0.55 * visibility).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.stroke();
        }

        // Beacon radial bloom + core dot
        const coreR = isFocused ? 4.4 : isHovered ? 3.8 : 3.0;
        const glow = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, coreR * 3.4);
        glow.addColorStop(
          0,
          `rgba(${beaconRgb[0]}, ${beaconRgb[1]}, ${beaconRgb[2]}, ${(0.85 * visibility).toFixed(3)})`
        );
        glow.addColorStop(1, `rgba(${beaconRgb[0]}, ${beaconRgb[1]}, ${beaconRgb[2]}, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(sx, sy, coreR * 3.4, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = `rgba(${beaconRgb[0]}, ${beaconRgb[1]}, ${beaconRgb[2]}, ${visibility.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, coreR, 0, TWO_PI);
        ctx.fill();

        ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * visibility).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, coreR * 0.44, 0, TWO_PI);
        ctx.fill();

        // Bilingual Pill Label (Chinese + English)
        if (visibility > 0.22) {
          const labelAlpha = clamp((visibility - 0.18) / 0.45, 0, 1);
          const zhText = hub.zh;
          const enText = hub.en;

          ctx.save();
          ctx.font = isFocused
            ? '600 11.5px "Plus Jakarta Sans", -apple-system, sans-serif'
            : '500 10.5px "Plus Jakarta Sans", -apple-system, sans-serif';
          const zhW = ctx.measureText(zhText).width;
          ctx.font = '500 9.5px "JetBrains Mono", ui-monospace, monospace';
          const enW = ctx.measureText(enText).width;

          const padX = 8;
          const gap = 5;
          const boxW = padX * 2 + zhW + gap + enW;
          const boxH = isFocused ? 23 : 20;

          // Position right of hub unless near right edge; nudge vertically on overlap
          const placeLeft = sx > cx + rSil * 0.45;
          const lx = placeLeft ? sx - boxW - 10 : sx + 10;
          let ly = sy - boxH * 0.5;

          for (let p = 0; p < placedLabels.length; p++) {
            const b = placedLabels[p];
            if (lx < b.x2 + 4 && lx + boxW > b.x1 - 4 && ly < b.y2 + 3 && ly + boxH > b.y1 - 3) {
              ly = sy >= (b.y1 + b.y2) * 0.5 ? b.y2 + 4 : b.y1 - boxH - 4;
            }
          }
          placedLabels.push({ x1: lx, y1: ly, x2: lx + boxW, y2: ly + boxH });

          ctx.globalAlpha = labelAlpha;

          // Subtle leader tick from beacon to pill
          ctx.beginPath();
          ctx.moveTo(sx + (placeLeft ? -coreR - 1 : coreR + 1), sy);
          ctx.lineTo(placeLeft ? lx + boxW : lx, ly + boxH * 0.5);
          ctx.strokeStyle = `rgba(${beaconRgb[0]}, ${beaconRgb[1]}, ${beaconRgb[2]}, 0.5)`;
          ctx.lineWidth = 1;
          ctx.stroke();

          // Rounded pill backdrop
          const rad = boxH * 0.5;
          ctx.beginPath();
          ctx.moveTo(lx + rad, ly);
          ctx.lineTo(lx + boxW - rad, ly);
          ctx.arcTo(lx + boxW, ly, lx + boxW, ly + rad, rad);
          ctx.arcTo(lx + boxW, ly + boxH, lx + boxW - rad, ly + boxH, rad);
          ctx.lineTo(lx + rad, ly + boxH);
          ctx.arcTo(lx, ly + boxH, lx, ly + boxH - rad, rad);
          ctx.arcTo(lx, ly, lx + rad, ly, rad);
          ctx.closePath();

          if (isDay) {
            ctx.fillStyle = isFocused
              ? 'rgba(255, 255, 255, 0.94)'
              : 'rgba(247, 251, 250, 0.86)';
            ctx.strokeStyle = isFocused
              ? 'rgba(229, 72, 38, 0.65)'
              : isHovered
                ? 'rgba(217, 119, 6, 0.55)'
                : 'rgba(15, 68, 82, 0.2)';
          } else {
            ctx.fillStyle = isFocused
              ? 'rgba(12, 18, 30, 0.9)'
              : 'rgba(8, 12, 22, 0.78)';
            ctx.strokeStyle = isFocused
              ? 'rgba(255, 91, 55, 0.68)'
              : isHovered
                ? 'rgba(245, 158, 11, 0.6)'
                : 'rgba(125, 211, 252, 0.24)';
          }
          ctx.lineWidth = 1;
          ctx.fill();
          ctx.stroke();

          // Bilingual text inside pill
          const midY = ly + boxH * 0.5 + 0.5;
          ctx.textBaseline = 'middle';
          ctx.font = isFocused
            ? '600 11.5px "Plus Jakarta Sans", -apple-system, sans-serif'
            : '500 10.5px "Plus Jakarta Sans", -apple-system, sans-serif';
          ctx.fillStyle = isDay ? '#0e2831' : '#f4f7fb';
          ctx.fillText(zhText, lx + padX, midY);

          ctx.font = '500 9.5px "JetBrains Mono", ui-monospace, monospace';
          ctx.fillStyle = isFocused
            ? isDay
              ? '#d43f20'
              : '#ff8a70'
            : isDay
              ? '#4b6c77'
              : '#8fb4cc';
          ctx.fillText(enText, lx + padX + zhW + gap, midY + 0.3);

          ctx.restore();
        }
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      const st = stateRef.current;
      if (!st.inView) return;

      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      renderFrame(dt);
      rafId = requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!rafId) {
        lastNow = performance.now();
        rafId = requestAnimationFrame(tick);
      }
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.some((e) => e.isIntersecting);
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

  const findHoveredHub = (localX: number, localY: number): number => {
    const hits = stateRef.current.screenHubHits;
    let bestIndex = -1;
    let bestDist = 24;
    for (let i = 0; i < hits.length; i++) {
      const dist = Math.hypot(localX - hits[i].x, localY - hits[i].y);
      if (dist < bestDist) {
        bestDist = dist;
        bestIndex = hits[i].index;
      }
    }
    return bestIndex;
  };

  const getLocalCoords = (e: React.PointerEvent<HTMLDivElement>): readonly [number, number] => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return [0, 0];
    return [e.clientX - rect.left, e.clientY - rect.top];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const [lx, ly] = getLocalCoords(e);
    const st = stateRef.current;
    st.pointerDown = true;
    st.pointerId = e.pointerId;
    st.lastPointerX = lx;
    st.lastPointerY = ly;
    st.downPointerX = lx;
    st.downPointerY = ly;
    st.dragDistance = 0;
    st.focusActive = false;
    st.velYaw = 0;
    st.velPitch = 0;
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const [lx, ly] = getLocalCoords(e);
    const st = stateRef.current;

    if (st.pointerDown && e.pointerId === st.pointerId) {
      const dx = lx - st.lastPointerX;
      const dy = ly - st.lastPointerY;
      st.lastPointerX = lx;
      st.lastPointerY = ly;
      st.dragDistance += Math.hypot(dx, dy);

      const scale = 1 / Math.max(140, Math.min(st.width, st.height) * 0.42);
      const dYaw = dx * scale * 1.45;
      const dPitch = dy * scale * 1.35;

      st.yaw = wrapAngle(st.yaw + dYaw);
      st.pitch = clamp(st.pitch + dPitch, -1.12, 1.12);

      // Exponentially smoothed angular velocity for buttery release inertia
      st.velYaw = st.velYaw * 0.45 + dYaw * 48 * 0.55;
      st.velPitch = st.velPitch * 0.45 + dPitch * 42 * 0.55;
      return;
    }

    const hitIdx = findHoveredHub(lx, ly);
    if (hitIdx !== st.hoveredHubIndex) {
      st.hoveredHubIndex = hitIdx;
      setHoveringHub(hitIdx !== -1);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (!st.pointerDown || e.pointerId !== st.pointerId) return;

    const [lx, ly] = getLocalCoords(e);
    const totalDrag = st.dragDistance;

    st.pointerDown = false;
    st.pointerId = -1;
    setDragging(false);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    // Short click on any visible hub beacon smoothly centers that city
    if (totalDrag < 7) {
      const hitIdx = findHoveredHub(lx, ly);
      if (hitIdx !== -1) {
        focusHubByIndex(hitIdx);
      }
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    st.pointerDown = false;
    st.pointerId = -1;
    setDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore
    }
  };

  const handlePointerLeave = () => {
    const st = stateRef.current;
    if (!st.pointerDown) {
      st.hoveredHubIndex = -1;
      setHoveringHub(false);
    }
  };

  const focusedHub = TECH_HUBS.find((h) => h.id === focusedCityId) ?? TECH_HUBS[0];
  const connectedRouteCount = FLIGHT_ARCS.filter(
    (arc) =>
      arc.fromIndex === HUB_INDEX_BY_ID[focusedHub.id] ||
      arc.toIndex === HUB_INDEX_BY_ID[focusedHub.id]
  ).length;

  return (
    <section ref={sectionRef} id="globe" className="globe-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 30 / 压轴 3D 点阵地球与大圆航线 · 3D ORBITAL GLOBE
            </div>
            <h2 className="specimen-title">
              3D 全球航线点阵地球仪 <span className="serif-italic">Orbital Globe</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯 HiDPI Canvas 2D 零 WebGL 上下文打造：1,360 枚斐波那契球面点阵叠加六大洲轮廓掩码、菲涅耳大气辉光与 8 大全球科技枢纽大圆航线光弧，支持 3D 惯性拖拽与任意城市平滑对焦。
          </p>
        </div>

        <div className="globe-toolbar">
          <div className="mode-pills globe-style-pills" role="tablist" aria-label="地球仪视觉主题">
            <button
              type="button"
              role="tab"
              aria-selected={styleId === 'obsidian'}
              className={`mode-pill globe-style-pill ${styleId === 'obsidian' ? 'active' : ''}`}
              onClick={() => setStyleId('obsidian')}
            >
              <span className="globe-swatch globe-swatch-obsidian" aria-hidden="true" />
              深空星航 · Obsidian Orbit
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={styleId === 'daylight'}
              className={`mode-pill globe-style-pill ${styleId === 'daylight' ? 'active' : ''}`}
              onClick={() => setStyleId('daylight')}
            >
              <span className="globe-swatch globe-swatch-daylight" aria-hidden="true" />
              极昼青瓷 · Daylight Atlas
            </button>
          </div>

          <div className="globe-toolbar-actions">
            <button
              type="button"
              className={`dock-icon-btn ${autoRotate ? 'active-cyan' : ''}`}
              aria-pressed={autoRotate}
              onClick={() => setAutoRotate((prev) => !prev)}
            >
              <span className={`globe-status-dot ${autoRotate ? 'cyan' : ''}`} aria-hidden="true" />
              {autoRotate ? <Pause size={13} /> : <Play size={13} />}
              {autoRotate ? '自动自转：开' : '自动自转：关'}
            </button>

            <button
              type="button"
              className={`dock-icon-btn ${showArcs ? 'active-vermilion' : ''}`}
              aria-pressed={showArcs}
              onClick={() => setShowArcs((prev) => !prev)}
            >
              <span
                className={`globe-status-dot ${showArcs ? 'vermilion' : ''}`}
                aria-hidden="true"
              />
              <Radio size={13} />
              {showArcs ? '全球光弧：开' : '全球光弧：关'}
            </button>

            <button
              type="button"
              className="shockwave-btn"
              onClick={triggerGlobalPulse}
            >
              <Zap size={13} />
              发射全球同步脉冲
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          className={`globe-stage style-${styleId} ${dragging ? 'dragging' : ''} ${
            hoveringHub ? 'hovering-hub' : ''
          }`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onPointerLeave={handlePointerLeave}
        >
          <canvas ref={canvasRef} className="globe-canvas" aria-hidden="true" />

          <div className="globe-hud-top">
            <span className="globe-chip">
              <Globe size={12} color={styleId === 'daylight' ? '#0e7490' : '#38bdf8'} />
              <span>{DOT_COUNT.toLocaleString()} 斐波那契点阵</span>
              <span className="globe-chip-sep">·</span>
              <span>{LAND_DOT_COUNT} 陆地光点</span>
              <span className="globe-chip-sep">·</span>
              <span>{FLIGHT_ARCS.length} 条大圆航线</span>
            </span>

            <span className="globe-chip">
              <span className="globe-status-dot emerald" aria-hidden="true" />
              <span>8 全球科技枢纽在线</span>
              {pulseCount > 0 && (
                <>
                  <span className="globe-chip-sep">·</span>
                  <span>同步脉冲 #{pulseCount}</span>
                </>
              )}
            </span>
          </div>

          <div className="globe-hud-bottom">
            <div className="globe-focus-card">
              <span className="globe-status-dot vermilion" aria-hidden="true" />
              <span className="globe-focus-name">{focusedHub.zh}</span>
              <span className="globe-focus-en">{focusedHub.en}</span>
              <span className="globe-chip-sep">|</span>
              <span>{formatLatLon(focusedHub.lat, focusedHub.lon)}</span>
              <span className="globe-chip-sep">·</span>
              <span>{connectedRouteCount} 条直连光弧</span>
            </div>

            <span className="globe-chip">
              <Compass size={12} color={styleId === 'daylight' ? '#d43f20' : '#ff5b37'} />
              <span>ZERO-WEBGL 2D CANVAS · SLERP ARCS</span>
            </span>
          </div>
        </div>

        <div className="globe-controls-bar">
          <div className="globe-city-group" role="group" aria-label="全球枢纽快速对焦">
            <span className="globe-city-label">
              <Navigation size={12} />
              <span>快速对焦</span>
            </span>
            {QUICK_FOCUS_HUBS.map((hub) => {
              const isActive = hub.id === focusedCityId;
              return (
                <button
                  key={hub.id}
                  type="button"
                  className={`globe-city-btn ${isActive ? 'active' : ''}`}
                  aria-pressed={isActive}
                  onClick={() => focusHubByIndex(HUB_INDEX_BY_ID[hub.id])}
                >
                  <span>{hub.zh}</span>
                  <span className="globe-city-code">{hub.code}</span>
                </button>
              );
            })}
          </div>

          <div className="globe-meta-readout">
            <Activity size={12} color="#38bdf8" />
            <span>球面点击支持全部 8 大枢纽（含苏黎世 · 悉尼）</span>
          </div>
        </div>

        <div className="globe-hint-row">
          <span>
            INTERACTION: 拖拽地球仪体验 3D 惯性旋转 · 直接点击球面 8 大城市信标或下方按钮平滑对焦 · 点击脉冲按钮触发全网同步光包
          </span>
          <span>FIBONACCI SPHERE · FRESNEL ATMOSPHERE · GREAT-CIRCLE SLERP · AUTO-PAUSE</span>
        </div>
      </div>
    </section>
  );
}
