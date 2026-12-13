import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Gauge,
  Orbit,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import './FourierDraw.css';

type PresetId = 'star' | 'whale' | 'mobius' | 'ecg';
type ActiveSourceId = PresetId | 'custom' | 'empty';

interface Point2D {
  x: number;
  y: number;
}

interface FourierTerm {
  freq: number;
  re: number;
  im: number;
  amp: number;
  phase: number;
}

interface FourierModel {
  dc: Point2D;
  terms: FourierTerm[];
  rawPoints: Point2D[];
  totalEnergy: number;
}

interface PresetSpec {
  id: PresetId;
  label: string;
  en: string;
  build: () => Point2D[];
}

const TWO_PI = Math.PI * 2;
const SAMPLE_COUNT = 160;
const MIN_HARMONICS = 3;
const MAX_HARMONICS = 56;
const TRAIL_SAMPLES = 280;

/**
 * Closed Catmull-Rom spline interpolation for smooth organic presets.
 */
function sampleClosedCatmullRom(waypoints: readonly Point2D[], samplesPerSeg = 10): Point2D[] {
  const n = waypoints.length;
  if (n < 3) return [...waypoints];
  const out: Point2D[] = [];

  for (let i = 0; i < n; i++) {
    const p0 = waypoints[(i - 1 + n) % n];
    const p1 = waypoints[i];
    const p2 = waypoints[(i + 1) % n];
    const p3 = waypoints[(i + 2) % n];

    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;

      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, y });
    }
  }
  return out;
}

/**
 * Uniformly resample any closed polygon by arc length into exactly `targetCount` points.
 */
function resampleClosedPath(pts: readonly Point2D[], targetCount: number): Point2D[] {
  const n = pts.length;
  if (n === 0) return [];
  if (n === 1) return Array.from({ length: targetCount }, () => ({ ...pts[0] }));

  const cumLen = new Float64Array(n + 1);
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    total += Math.hypot(b.x - a.x, b.y - a.y);
    cumLen[i + 1] = total;
  }

  if (total < 1e-6) {
    return Array.from({ length: targetCount }, () => ({ ...pts[0] }));
  }

  const resampled: Point2D[] = new Array(targetCount);
  let seg = 0;
  for (let k = 0; k < targetCount; k++) {
    const targetDist = (k / targetCount) * total;
    while (seg < n - 1 && cumLen[seg + 1] < targetDist) {
      seg++;
    }
    const segStart = cumLen[seg];
    const segEnd = cumLen[seg + 1];
    const span = Math.max(1e-8, segEnd - segStart);
    const u = (targetDist - segStart) / span;
    const a = pts[seg];
    const b = pts[(seg + 1) % n];
    resampled[k] = {
      x: a.x + (b.x - a.x) * u,
      y: a.y + (b.y - a.y) * u,
    };
  }
  return resampled;
}

/**
 * Exact Complex Discrete Fourier Transform using signed frequencies k in [-N/2, N/2).
 * Signed frequencies ensure smooth band-limited trigonometric interpolation between samples.
 */
function computeComplexDFT(closedPath: readonly Point2D[]): FourierModel {
  const samples = resampleClosedPath(closedPath, SAMPLE_COUNT);
  const N = samples.length;
  if (N === 0) {
    return { dc: { x: 0, y: 0 }, terms: [], rawPoints: [], totalEnergy: 1 };
  }

  let dcRe = 0;
  let dcIm = 0;
  for (let n = 0; n < N; n++) {
    dcRe += samples[n].x;
    dcIm += samples[n].y;
  }
  dcRe /= N;
  dcIm /= N;

  const halfLow = -Math.floor(N / 2);
  const halfHigh = Math.ceil(N / 2) - 1;
  const terms: FourierTerm[] = [];
  let totalEnergy = 0;

  for (let k = halfLow; k <= halfHigh; k++) {
    if (k === 0) continue;
    let re = 0;
    let im = 0;
    const baseAngle = (-TWO_PI * k) / N;

    for (let n = 0; n < N; n++) {
      const phi = baseAngle * n;
      const c = Math.cos(phi);
      const s = Math.sin(phi);
      const px = samples[n].x - dcRe;
      const py = samples[n].y - dcIm;
      // (px + i*py) * (c + i*s)
      re += px * c - py * s;
      im += px * s + py * c;
    }

    re /= N;
    im /= N;
    const amp = Math.hypot(re, im);
    const phase = Math.atan2(im, re);
    totalEnergy += amp * amp;
    terms.push({ freq: k, re, im, amp, phase });
  }

  // Sort rotating epicycles by amplitude descending so low harmonic counts preserve dominant structure
  terms.sort((a, b) => b.amp - a.amp);

  return {
    dc: { x: dcRe, y: dcIm },
    terms,
    rawPoints: samples,
    totalEnergy: Math.max(1e-8, totalEnergy),
  };
}

function evaluateEpicyclePoint(
  model: FourierModel,
  harmonicCount: number,
  theta: number
): Point2D {
  let x = model.dc.x;
  let y = model.dc.y;
  const limit = Math.min(harmonicCount, model.terms.length);
  for (let i = 0; i < limit; i++) {
    const term = model.terms[i];
    const angle = term.freq * theta + term.phase;
    x += term.amp * Math.cos(angle);
    y += term.amp * Math.sin(angle);
  }
  return { x, y };
}

function buildStarPreset(): Point2D[] {
  const vertices: Point2D[] = [];
  const spikes = 5;
  const outerR = 0.94;
  const innerR = 0.39;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = -Math.PI * 0.5 + (i * Math.PI) / spikes;
    vertices.push({
      x: Math.cos(angle) * r,
      y: Math.sin(angle) * r,
    });
  }
  return resampleClosedPath(vertices, SAMPLE_COUNT);
}

function buildWhalePreset(): Point2D[] {
  const waypoints: Point2D[] = [
    { x: -0.92, y: 0.04 },
    { x: -0.84, y: -0.15 },
    { x: -0.64, y: -0.28 },
    { x: -0.34, y: -0.34 },
    { x: -0.02, y: -0.32 },
    { x: 0.24, y: -0.24 },
    { x: 0.35, y: -0.36 }, // dorsal fin peak
    { x: 0.43, y: -0.20 },
    { x: 0.60, y: -0.12 },
    { x: 0.74, y: -0.06 },
    { x: 0.88, y: -0.26 },
    { x: 0.98, y: -0.36 }, // upper fluke tip
    { x: 0.90, y: -0.10 },
    { x: 0.84, y: 0.01 }, // fluke center notch
    { x: 0.96, y: 0.26 }, // lower fluke tip
    { x: 0.82, y: 0.20 },
    { x: 0.70, y: 0.05 },
    { x: 0.52, y: 0.11 },
    { x: 0.28, y: 0.18 },
    { x: 0.06, y: 0.23 },
    { x: 0.14, y: 0.46 }, // pectoral fin tip
    { x: -0.08, y: 0.40 },
    { x: -0.20, y: 0.24 },
    { x: -0.48, y: 0.26 },
    { x: -0.74, y: 0.22 },
    { x: -0.88, y: 0.14 },
  ];
  return sampleClosedCatmullRom(waypoints, 8);
}

function buildMobiusPreset(): Point2D[] {
  // Continuous 2-lap twisted Möbius infinity ribbon
  const pts: Point2D[] = [];
  const count = 200;
  for (let i = 0; i < count; i++) {
    const u = (i / count) * TWO_PI;
    const phi = 2 * u;
    const bx = 0.92 * Math.sin(phi);
    const by = 0.48 * Math.sin(2 * phi);
    const tx = 0.92 * Math.cos(phi);
    const ty = 0.96 * Math.cos(2 * phi);
    const tLen = Math.max(1e-5, Math.hypot(tx, ty));
    const nx = -ty / tLen;
    const ny = tx / tLen;
    const twist = 0.14 * Math.cos(u);
    pts.push({
      x: bx + nx * twist,
      y: by + ny * twist,
    });
  }
  return pts;
}

function buildEcgPreset(): Point2D[] {
  // Crisp P-QRS-T heartbeat waveform closed via a sleek lower oscilloscope return loop
  const vertices: Point2D[] = [
    { x: -0.94, y: 0.04 },
    { x: -0.66, y: 0.04 },
    { x: -0.56, y: -0.10 }, // P wave
    { x: -0.44, y: 0.04 },
    { x: -0.26, y: 0.04 },
    { x: -0.18, y: 0.22 }, // Q dip
    { x: -0.06, y: -0.74 }, // R spike
    { x: 0.06, y: 0.40 }, // S dip
    { x: 0.16, y: 0.04 },
    { x: 0.34, y: 0.04 },
    { x: 0.48, y: -0.18 }, // T wave
    { x: 0.64, y: 0.04 },
    { x: 0.94, y: 0.04 },
    // Rounded oscilloscope return trace
    { x: 0.98, y: 0.24 },
    { x: 0.86, y: 0.46 },
    { x: 0.44, y: 0.52 },
    { x: 0.0, y: 0.54 },
    { x: -0.44, y: 0.52 },
    { x: -0.86, y: 0.46 },
    { x: -0.98, y: 0.24 },
  ];
  return resampleClosedPath(vertices, SAMPLE_COUNT);
}

const PRESETS: readonly PresetSpec[] = [
  { id: 'star', label: '星芒五角星', en: 'Starburst', build: buildStarPreset },
  { id: 'whale', label: '蓝鲸轮廓', en: 'Blue Whale', build: buildWhalePreset },
  { id: 'mobius', label: '无限莫比乌斯', en: 'Möbius Loop', build: buildMobiusPreset },
  { id: 'ecg', label: '脉冲心电图', en: 'Pulse ECG', build: buildEcgPreset },
];

function getPreset(id: PresetId): PresetSpec {
  return PRESETS.find((p) => p.id === id) ?? PRESETS[0];
}

export function FourierDraw() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [activeSource, setActiveSource] = useState<ActiveSourceId>('star');
  const [harmonics, setHarmonics] = useState<number>(36);
  const [speed, setSpeed] = useState<number>(1.0);
  const [paused, setPaused] = useState<boolean>(false);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [energyPct, setEnergyPct] = useState<number>(99.6);

  const initialModelRef = useRef<FourierModel | null>(null);
  if (initialModelRef.current === null) {
    initialModelRef.current = computeComplexDFT(buildStarPreset());
  }

  const stateRef = useRef({
    inView: true,
    harmonics: 36,
    speed: 1.0,
    paused: false,
    activeSource: 'star' as ActiveSourceId,
    model: initialModelRef.current as FourierModel | null,
    phase: 0,
    completedLap: false,
    isDrawing: false,
    draftPixels: [] as Point2D[],
    width: 960,
    height: 520,
    dpr: 1,
    // Precomputed preview curve of current harmonic truncation
    approxCurve: [] as Point2D[],
    approxHarmonicsKey: -1,
    approxModelRef: null as FourierModel | null,
  });

  stateRef.current.harmonics = harmonics;
  stateRef.current.speed = speed;
  stateRef.current.paused = paused;
  stateRef.current.activeSource = activeSource;

  const updateEnergyTelemetry = useCallback((model: FourierModel | null, count: number) => {
    if (!model || model.terms.length === 0) {
      setEnergyPct(0);
      return;
    }
    let captured = 0;
    const limit = Math.min(count, model.terms.length);
    for (let i = 0; i < limit; i++) {
      const a = model.terms[i].amp;
      captured += a * a;
    }
    const pct = Math.min(100, (captured / model.totalEnergy) * 100);
    setEnergyPct(Math.round(pct * 10) / 10);
  }, []);

  useEffect(() => {
    updateEnergyTelemetry(stateRef.current.model, harmonics);
  }, [harmonics, activeSource, updateEnergyTelemetry]);

  const loadPreset = useCallback(
    (id: PresetId) => {
      const st = stateRef.current;
      const pts = getPreset(id).build();
      const model = computeComplexDFT(pts);
      st.model = model;
      st.phase = 0;
      st.completedLap = false;
      st.isDrawing = false;
      st.draftPixels = [];
      st.approxHarmonicsKey = -1;
      setIsDrawing(false);
      setPaused(false);
      setActiveSource(id);
      updateEnergyTelemetry(model, st.harmonics);
    },
    [updateEnergyTelemetry]
  );

  const handleClearCanvas = useCallback(() => {
    const st = stateRef.current;
    st.model = null;
    st.phase = 0;
    st.completedLap = false;
    st.isDrawing = false;
    st.draftPixels = [];
    st.approxCurve = [];
    st.approxHarmonicsKey = -1;
    setIsDrawing(false);
    setPaused(false);
    setActiveSource('empty');
    setEnergyPct(0);
  }, []);

  // Auto-pause via IntersectionObserver (starts inView: true)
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

  // Main HiDPI Canvas & Epicycles Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(280, Math.round(rect.width));
      const cssH = Math.max(260, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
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

    const ensureApproxCurve = () => {
      const st = stateRef.current;
      const model = st.model;
      if (!model) {
        st.approxCurve = [];
        return;
      }
      if (st.approxModelRef === model && st.approxHarmonicsKey === st.harmonics) {
        return;
      }
      const curve: Point2D[] = new Array(TRAIL_SAMPLES);
      for (let i = 0; i < TRAIL_SAMPLES; i++) {
        const theta = (i / TRAIL_SAMPLES) * TWO_PI;
        curve[i] = evaluateEpicyclePoint(model, st.harmonics, theta);
      }
      st.approxCurve = curve;
      st.approxHarmonicsKey = st.harmonics;
      st.approxModelRef = model;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const st = stateRef.current;

      if (st.inView) {
        const w = st.width;
        const h = st.height;
        const cx = w * 0.5;
        const cy = h * 0.5;
        const scale = Math.min(w, h) * 0.41;

        if (!st.paused && !st.isDrawing && st.model) {
          const baseAngularSpeed = reducedMotion ? 0.28 : 0.72; // rad/s -> ~8.7s per cycle at 1.0x
          st.phase += dt * baseAngularSpeed * st.speed;
          if (st.phase >= TWO_PI) {
            st.phase %= TWO_PI;
            st.completedLap = true;
          }
        }

        // 1. Clear obsidian drafting stage
        ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#06080c';
        ctx.fillRect(0, 0, w, h);

        // Subtle architectural grid & complex plane axes (Re / Im)
        const gridStep = 48;
        ctx.beginPath();
        for (let gx = cx % gridStep; gx < w; gx += gridStep) {
          ctx.moveTo(Math.round(gx) + 0.5, 0);
          ctx.lineTo(Math.round(gx) + 0.5, h);
        }
        for (let gy = cy % gridStep; gy < h; gy += gridStep) {
          ctx.moveTo(0, Math.round(gy) + 0.5);
          ctx.lineTo(w, Math.round(gy) + 0.5);
        }
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.026)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Complex plane primary axes + subtle concentric polar rings
        ctx.beginPath();
        ctx.moveTo(0, Math.round(cy) + 0.5);
        ctx.lineTo(w, Math.round(cy) + 0.5);
        ctx.moveTo(Math.round(cx) + 0.5, 0);
        ctx.lineTo(Math.round(cx) + 0.5, h);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.065)';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, scale * 0.55, 0, TWO_PI);
        ctx.arc(cx, cy, scale * 1.0, 0, TWO_PI);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
        ctx.stroke();

        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(152, 160, 174, 0.45)';
        ctx.fillText('Re(z)', w - 42, cy - 8);
        ctx.fillText('Im(z)', cx + 8, 56);

        // 2. If user is actively freehand drawing on canvas
        if (st.isDrawing) {
          const pts = st.draftPixels;
          if (pts.length >= 2) {
            // Dashed closure line preview back to start anchor
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
            ctx.lineTo(pts[0].x, pts[0].y);
            ctx.strokeStyle = 'rgba(255, 168, 120, 0.35)';
            ctx.lineWidth = 1.25;
            ctx.setLineDash([5, 5]);
            ctx.stroke();
            ctx.setLineDash([]);

            // Multi-pass luminous freehand ink stroke
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            const traceDraft = () => {
              ctx.beginPath();
              ctx.moveTo(pts[0].x, pts[0].y);
              for (let i = 1; i < pts.length; i++) {
                ctx.lineTo(pts[i].x, pts[i].y);
              }
            };
            ctx.globalCompositeOperation = 'lighter';
            traceDraft();
            ctx.strokeStyle = 'rgba(255, 91, 55, 0.24)';
            ctx.lineWidth = 9;
            ctx.stroke();

            traceDraft();
            ctx.strokeStyle = 'rgba(255, 136, 74, 0.85)';
            ctx.lineWidth = 2.6;
            ctx.stroke();

            traceDraft();
            ctx.strokeStyle = 'rgba(255, 244, 224, 0.95)';
            ctx.lineWidth = 1.1;
            ctx.stroke();

            // Start anchor pulse ring
            ctx.beginPath();
            ctx.arc(pts[0].x, pts[0].y, 6, 0, TWO_PI);
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();
          }
        } else if (st.model) {
          ensureApproxCurve();
          const model = st.model;
          const approx = st.approxCurve;

          // 2a. Faint original target contour blueprint (for visual fidelity comparison)
          if (model.rawPoints.length > 2) {
            ctx.save();
            ctx.beginPath();
            for (let i = 0; i < model.rawPoints.length; i++) {
              const rx = cx + model.rawPoints[i].x * scale;
              const ry = cy + model.rawPoints[i].y * scale;
              if (i === 0) ctx.moveTo(rx, ry);
              else ctx.lineTo(rx, ry);
            }
            ctx.closePath();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 4]);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();
          }

          // 2b. Full current-harmonic approximated ghost contour (reacts live when slider moves!)
          if (approx.length > 2) {
            ctx.save();
            ctx.beginPath();
            for (let i = 0; i < approx.length; i++) {
              const ax = cx + approx[i].x * scale;
              const ay = cy + approx[i].y * scale;
              if (i === 0) ctx.moveTo(ax, ay);
              else ctx.lineTo(ax, ay);
            }
            ctx.closePath();
            ctx.strokeStyle = st.completedLap
              ? 'rgba(255, 118, 68, 0.24)'
              : 'rgba(56, 189, 248, 0.16)';
            ctx.lineWidth = 1.35;
            ctx.stroke();
            ctx.restore();
          }

          // 2c. Draw rotating epicycle circles & vector arms
          const limit = Math.min(st.harmonics, model.terms.length);
          let curX = cx + model.dc.x * scale;
          let curY = cy + model.dc.y * scale;

          ctx.save();
          // Anchor pivot at DC centroid
          ctx.beginPath();
          ctx.arc(curX, curY, 3, 0, TWO_PI);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.8)';
          ctx.fill();

          for (let i = 0; i < limit; i++) {
            const term = model.terms[i];
            const radius = term.amp * scale;
            const angle = term.freq * st.phase + term.phase;
            const nextX = curX + Math.cos(angle) * radius;
            const nextY = curY + Math.sin(angle) * radius;

            const weight = 1 - i / Math.max(1, limit);
            if (radius >= 0.9) {
              // Epicycle orbit ring
              ctx.beginPath();
              ctx.arc(curX, curY, radius, 0, TWO_PI);
              ctx.strokeStyle =
                i < 4
                  ? `rgba(56, 189, 248, ${(0.28 + weight * 0.22).toFixed(3)})`
                  : `rgba(148, 197, 255, ${(0.08 + weight * 0.16).toFixed(3)})`;
              ctx.lineWidth = i < 3 ? 1.25 : 0.9;
              ctx.stroke();
            }

            // Radius arm vector
            ctx.beginPath();
            ctx.moveTo(curX, curY);
            ctx.lineTo(nextX, nextY);
            ctx.strokeStyle =
              i < 5
                ? `rgba(244, 245, 247, ${(0.46 + weight * 0.34).toFixed(3)})`
                : `rgba(245, 185, 110, ${(0.18 + weight * 0.34).toFixed(3)})`;
            ctx.lineWidth = i < 3 ? 1.45 : 0.95;
            ctx.stroke();

            // Joint bead for major circles
            if (radius >= 4.5) {
              ctx.beginPath();
              ctx.arc(nextX, nextY, i < 3 ? 2.1 : 1.4, 0, TWO_PI);
              ctx.fillStyle = 'rgba(224, 242, 254, 0.78)';
              ctx.fill();
            }

            curX = nextX;
            curY = nextY;
          }
          ctx.restore();

          // 2d. Glowing active traced curve up to current phase (with smooth tail)
          const tipX = curX;
          const tipY = curY;

          if (approx.length > 2) {
            const headFloat = (st.phase / TWO_PI) * approx.length;
            const headIdx = Math.floor(headFloat) % approx.length;
            const trailCount = st.completedLap
              ? Math.floor(approx.length * 0.92)
              : Math.max(2, headIdx + 1);

            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            const buildTrailPath = () => {
              ctx.beginPath();
              for (let k = 0; k < trailCount; k++) {
                const idx = (headIdx - trailCount + 1 + k + approx.length * 2) % approx.length;
                const px = cx + approx[idx].x * scale;
                const py = cy + approx[idx].y * scale;
                if (k === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.lineTo(tipX, tipY);
            };

            // Pass 1: wide warm optical bloom
            buildTrailPath();
            ctx.strokeStyle = 'rgba(255, 91, 55, 0.24)';
            ctx.lineWidth = 8.5;
            ctx.stroke();

            // Pass 2: luminous vermilion-amber ribbon
            buildTrailPath();
            ctx.strokeStyle = 'rgba(255, 126, 62, 0.84)';
            ctx.lineWidth = 2.6;
            ctx.stroke();

            // Pass 3: incandescent white-gold filament core
            buildTrailPath();
            ctx.strokeStyle = 'rgba(255, 242, 220, 0.94)';
            ctx.lineWidth = 1.05;
            ctx.stroke();

            // Blazing stylus tip glow
            const tipGlow = ctx.createRadialGradient(tipX, tipY, 0.5, tipX, tipY, 22);
            tipGlow.addColorStop(0, 'rgba(255, 248, 232, 0.98)');
            tipGlow.addColorStop(0.28, 'rgba(255, 114, 64, 0.65)');
            tipGlow.addColorStop(1, 'rgba(255, 91, 55, 0)');
            ctx.fillStyle = tipGlow;
            ctx.beginPath();
            ctx.arc(tipX, tipY, 22, 0, TWO_PI);
            ctx.fill();

            ctx.beginPath();
            ctx.arc(tipX, tipY, 3.2, 0, TWO_PI);
            ctx.fillStyle = '#fff9f0';
            ctx.fill();
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const getLocalCoords = (e: React.PointerEvent<HTMLDivElement>): Point2D => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const pt = getLocalCoords(e);
    const st = stateRef.current;
    st.isDrawing = true;
    st.draftPixels = [pt];
    setIsDrawing(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (!st.isDrawing) return;
    const pt = getLocalCoords(e);
    const last = st.draftPixels[st.draftPixels.length - 1];
    if (!last || Math.hypot(pt.x - last.x, pt.y - last.y) >= 3.5) {
      st.draftPixels.push(pt);
    }
  };

  const finalizeFreehandDrawing = () => {
    const st = stateRef.current;
    if (!st.isDrawing) return;
    st.isDrawing = false;
    setIsDrawing(false);

    const pts = st.draftPixels;
    if (pts.length < 6) {
      st.draftPixels = [];
      return;
    }

    let totalLen = 0;
    for (let i = 1; i < pts.length; i++) {
      totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    }
    if (totalLen < 28) {
      st.draftPixels = [];
      return;
    }

    const cx = st.width * 0.5;
    const cy = st.height * 0.5;
    const scale = Math.max(40, Math.min(st.width, st.height) * 0.41);

    // Convert freehand screen coordinates into normalized complex-plane coordinates
    const normalized: Point2D[] = pts.map((p) => ({
      x: (p.x - cx) / scale,
      y: (p.y - cy) / scale,
    }));

    const model = computeComplexDFT(normalized);
    st.model = model;
    st.phase = 0;
    st.completedLap = false;
    st.draftPixels = [];
    st.approxHarmonicsKey = -1;
    setPaused(false);
    setActiveSource('custom');
    updateEnergyTelemetry(model, st.harmonics);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    finalizeFreehandDrawing();
  };

  const handlePointerCancel = () => {
    const st = stateRef.current;
    st.isDrawing = false;
    st.draftPixels = [];
    setIsDrawing(false);
  };

  const sourceLabel =
    activeSource === 'custom'
      ? '自定义手绘 · Custom DFT'
      : activeSource === 'empty'
        ? '等待手绘轨迹 · Canvas Ready'
        : `${getPreset(activeSource).label} · ${getPreset(activeSource).en}`;

  return (
    <section ref={sectionRef} id="fourier" className="fourier-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 32 / 离散傅里叶变换与本轮轨迹 · FOURIER EPICYCLES
            </div>
            <h2 className="specimen-title">
              傅里叶本轮绘画机 <span className="serif-italic">Fourier Epicycles</span>
            </h2>
          </div>
          <p className="specimen-desc">
            对任意闭合二维路径执行真实复数离散傅里叶变换（DFT），将复杂轮廓分解为按振幅降序叠加的旋转本轮圆链；在画布上任意拖动画出你的专属图形，松手即刻由发光本轮精确复现，并可实时调节谐波圆数量观察几何简化。
          </p>
        </div>

        <div className="fourier-toolbar">
          <div className="mode-pills fourier-preset-pills" role="tablist" aria-label="傅里叶轮廓预设">
            {PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={activeSource === item.id}
                className={`mode-pill fourier-preset-pill ${activeSource === item.id ? 'active' : ''}`}
                onClick={() => loadPreset(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="fourier-toolbar-actions">
            <button
              type="button"
              className={`dock-icon-btn ${paused ? 'paused' : 'active'}`}
              aria-pressed={paused}
              disabled={activeSource === 'empty'}
              onClick={() => setPaused((prev) => !prev)}
            >
              {paused ? <Play size={13} /> : <Pause size={13} />}
              {paused ? '继续' : '暂停'}
            </button>

            <button
              type="button"
              className="shockwave-btn"
              onClick={() => {
                const st = stateRef.current;
                st.phase = 0;
                st.completedLap = false;
                setPaused(false);
              }}
              disabled={activeSource === 'empty'}
            >
              <RotateCcw size={13} />
              重绘一轮
            </button>

            <button
              type="button"
              className="dock-icon-btn"
              onClick={handleClearCanvas}
            >
              <Trash2 size={13} />
              清空重画
            </button>
          </div>
        </div>

        <div
          className={`fourier-stage ${isDrawing ? 'drawing' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
        >
          <canvas ref={canvasRef} className="fourier-canvas" aria-hidden="true" />

          <div className="fourier-hud-top">
            <span className="fourier-chip">
              <span
                className={`fourier-live-dot ${isDrawing ? 'drawing' : paused ? 'paused' : ''}`}
                aria-hidden="true"
              />
              <span>{isDrawing ? '手绘采样中 · DRAWING' : sourceLabel}</span>
              <span className="fourier-chip-sep">·</span>
              <span>K = {harmonics} 谐波圆</span>
            </span>

            <span className="fourier-chip">
              <Orbit size={12} color="#38bdf8" />
              <span>N = {SAMPLE_COUNT} 复数采样</span>
              <span className="fourier-chip-sep">·</span>
              <span>能量还原 {energyPct.toFixed(1)}%</span>
            </span>
          </div>

          {activeSource === 'empty' && !isDrawing && (
            <div className="fourier-empty-prompt">
              <div className="fourier-empty-title">
                <Pencil size={15} color="#ff5b37" />
                <span>画布已清空 · 按住直接拖拽绘制任意闭合图形</span>
              </div>
              <div className="fourier-empty-sub">
                松开指针后自动闭合路径并运行复数 DFT 分解，或点击上方预设切换图案
              </div>
            </div>
          )}

          {activeSource !== 'empty' && (
            <div className={`fourier-draw-badge ${isDrawing ? 'active' : ''}`}>
              <Pencil size={11} color={isDrawing ? '#ff5b37' : '#38bdf8'} />
              <span>
                {isDrawing
                  ? '松开即刻执行复数 DFT 变换并启动本轮绘制...'
                  : '在画布上任意按住拖拽，手绘自定义轮廓并实时转换为本轮动画'}
              </span>
            </div>
          )}
        </div>

        <div className="fourier-controls-bar">
          <div className="fourier-sliders">
            <label className="slider-field">
              <Orbit size={13} />
              <span>保留谐波圆数量</span>
              <input
                type="range"
                min={MIN_HARMONICS}
                max={MAX_HARMONICS}
                step={1}
                value={harmonics}
                onChange={(e) => setHarmonics(Number(e.target.value))}
                aria-label="保留谐波圆数量"
              />
              <span className="fourier-slider-val">{harmonics} 圆</span>
            </label>

            <label className="slider-field">
              <Gauge size={13} />
              <span>绘制速度</span>
              <input
                type="range"
                min={0.2}
                max={2.4}
                step={0.1}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                aria-label="绘制速度"
              />
              <span className="fourier-slider-val">{speed.toFixed(1)}×</span>
            </label>
          </div>

          <div className="fourier-control-buttons">
            <span className="fourier-chip">
              <span>{paused ? '已暂停' : '实时复数合成'}</span>
              <span className="fourier-chip-sep">·</span>
              <span>X_k = (1/N) Σ z_n e^(-i2πkn/N)</span>
            </span>
          </div>
        </div>

        <div className="fourier-hint-row">
          <span>
            INTERACTION: 画布直接按住拖拽手绘任意形状 · 拖动「保留谐波圆数量」(3–56) 实时观察低频几何简化与高频锐角细节 · 点击「清空重画」进入自由草稿模式
          </span>
          <span>SIGNED-FREQUENCY COMPLEX DFT · ARC-LENGTH RESAMPLING · AUTO-PAUSE</span>
        </div>
      </div>
    </section>
  );
}
