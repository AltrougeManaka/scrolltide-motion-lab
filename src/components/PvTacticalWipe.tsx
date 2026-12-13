import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Gauge,
  Layers,
  Pause,
  Play,
  RefreshCw,
  Sliders,
  Zap,
} from 'lucide-react';
import './PvTacticalWipe.css';

type TransitionMode =
  | 'blinds'
  | 'grid24'
  | 'blastdoor'
  | 'laser'
  | 'barcode'
  | 'flashcut';

type PaletteId = 'endfield' | 'arknights' | 'nikke';
type EasingId = 'expoOut' | 'quartInOut' | 'snap';

interface PaletteSpec {
  id: PaletteId;
  label: string;
  sub: string;
  accent: string;
  accentDim: string;
  dark: string;
  panel: string;
  light: string;
  hazardDark: string;
}

interface ModeSpec {
  id: TransitionMode;
  label: string;
  tag: string;
  frames: number;
}

const PALETTES: Record<PaletteId, PaletteSpec> = {
  endfield: {
    id: 'endfield',
    label: '工业警示黄黑',
    sub: 'PROTOCOL-01',
    accent: '#facc15',
    accentDim: 'rgba(250, 204, 21, 0.22)',
    dark: '#0c0d10',
    panel: '#181a20',
    light: '#f4f6f8',
    hazardDark: '#121318',
  },
  arknights: {
    id: 'arknights',
    label: '冷调机能灰青',
    sub: 'TACTICAL-02',
    accent: '#38bdf8',
    accentDim: 'rgba(56, 189, 248, 0.22)',
    dark: '#0b1017',
    panel: '#151e2b',
    light: '#e2edf7',
    hazardDark: '#0f1620',
  },
  nikke: {
    id: 'nikke',
    label: '战术绯红深黑',
    sub: 'STRIKE-03',
    accent: '#ff2e4c',
    accentDim: 'rgba(255, 46, 76, 0.22)',
    dark: '#0b090c',
    panel: '#191418',
    light: '#f8fafc',
    hazardDark: '#140c0f',
  },
};

const MODES: readonly ModeSpec[] = [
  { id: 'blinds', label: '工业斜栅格切镜', tag: 'SLAT BLINDS', frames: 24 },
  { id: 'grid24', label: '坐标方阵像素擦除', tag: '24-CELL A1-D6', frames: 28 },
  { id: 'blastdoor', label: '战术气闸双开门', tag: 'BLAST AIRLOCK', frames: 26 },
  { id: 'laser', label: '扫描光刀切割', tag: 'OPTICAL SCAN', frames: 20 },
  { id: 'barcode', label: '条码速度竖条', tag: 'BARCODE STRIP', frames: 22 },
  { id: 'flashcut', label: '反色闪白硬切', tag: '2F BEAT SNAP', frames: 14 },
];

const EASINGS: ReadonlyArray<{ id: EasingId; label: string }> = [
  { id: 'expoOut', label: 'Expo Out' },
  { id: 'quartInOut', label: 'Quart InOut' },
  { id: 'snap', label: 'Snap' },
];

const SCENE_NAMES = [
  'SCENE A · 工业枢纽基地',
  'SCENE B · 猩红作战前线',
  'SCENE C · 轨道天穹观测站',
] as const;

const BARCODE_WEIGHTS = [
  1.1, 0.5, 1.8, 0.7, 1.4, 0.45, 2.0, 0.6, 1.3, 0.8, 1.7, 0.5, 1.2, 1.9,
  0.55, 1.5, 0.65, 1.1, 0.9, 1.6, 0.5, 1.35, 0.75, 1.85,
];

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function applyEasing(t: number, easing: EasingId): number {
  const x = clamp01(t);
  if (easing === 'expoOut') {
    return x >= 1 ? 1 : 1 - Math.pow(2, -10 * x);
  }
  if (easing === 'quartInOut') {
    return x < 0.5 ? 8 * x * x * x * x : 1 - Math.pow(-2 * x + 2, 4) / 2;
  }
  // Snap: aggressive steep S-curve with fast impact midpoint
  if (x < 0.16) return (x / 0.16) * 0.08;
  if (x > 0.84) return 0.92 + ((x - 0.84) / 0.16) * 0.08;
  const mid = (x - 0.16) / 0.68;
  const s = mid < 0.5 ? 16 * mid * mid * mid * mid * mid : 1 - Math.pow(-2 * mid + 2, 5) / 2;
  return 0.08 + s * 0.84;
}

function drawScenePlate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sceneIdx: number,
  palette: PaletteSpec
) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  if (sceneIdx === 0) {
    // SCENE A: Industrial Base — Talos-II Sector 04
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#11151d');
    bg.addColorStop(0.55, '#19212d');
    bg.addColorStop(1, '#0d1016');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Architectural blueprint grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    const step = Math.max(32, Math.round(w / 22));
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Diagonal light shaft
    const beam = ctx.createLinearGradient(w * 0.15, 0, w * 0.72, h);
    beam.addColorStop(0, palette.accentDim);
    beam.addColorStop(0.5, 'rgba(255, 255, 255, 0.03)');
    beam.addColorStop(1, 'transparent');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(w * 0.22, 0);
    ctx.lineTo(w * 0.62, 0);
    ctx.lineTo(w * 0.88, h);
    ctx.lineTo(w * 0.44, h);
    ctx.closePath();
    ctx.fill();

    // Brutalist megastructure towers & crane silhouettes
    ctx.fillStyle = '#0a0d12';
    ctx.fillRect(w * 0.06, h * 0.24, w * 0.17, h * 0.76);
    ctx.fillRect(w * 0.25, h * 0.36, w * 0.13, h * 0.64);
    ctx.fillRect(w * 0.68, h * 0.18, w * 0.22, h * 0.82);

    // Glowing structural slits on towers
    ctx.fillStyle = palette.accent;
    ctx.fillRect(w * 0.085, h * 0.31, w * 0.045, 5);
    ctx.fillRect(w * 0.085, h * 0.35, w * 0.09, 3);
    ctx.fillRect(w * 0.71, h * 0.25, w * 0.11, 5);
    ctx.fillRect(w * 0.71, h * 0.29, w * 0.06, 3);

    // Overhead gantry truss
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.22);
    ctx.lineTo(w, h * 0.22);
    ctx.moveTo(0, h * 0.26);
    ctx.lineTo(w, h * 0.26);
    for (let x = 0; x < w; x += 48) {
      ctx.moveTo(x, h * 0.22);
      ctx.lineTo(x + 24, h * 0.26);
      ctx.lineTo(x + 48, h * 0.22);
    }
    ctx.stroke();

    // Radar ring center-right
    ctx.strokeStyle = palette.accent;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(w * 0.52, h * 0.52, Math.min(w, h) * 0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.arc(w * 0.52, h * 0.52, Math.min(w, h) * 0.31, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Industrial caution strip bottom
    ctx.fillStyle = palette.accent;
    ctx.fillRect(w * 0.06, h * 0.84, w * 0.34, 8);
    ctx.fillStyle = '#0a0d12';
    for (let sx = w * 0.06; sx < w * 0.4; sx += 18) {
      ctx.beginPath();
      ctx.moveTo(sx, h * 0.84);
      ctx.lineTo(sx + 8, h * 0.84);
      ctx.lineTo(sx + 2, h * 0.84 + 8);
      ctx.lineTo(sx - 6, h * 0.84 + 8);
      ctx.closePath();
      ctx.fill();
    }

    // Typographic PV Plate
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.font = `800 ${Math.round(h * 0.27)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('01', w * 0.41, h * 0.66);

    ctx.fillStyle = palette.accent;
    ctx.font = `700 ${Math.max(11, Math.round(h * 0.026))}px "JetBrains Mono", monospace`;
    ctx.fillText('BASE-04 // SECTOR ALPHA · INDUSTRIAL UNIT', w * 0.06, h * 0.14);

    ctx.fillStyle = '#f4f6f8';
    ctx.font = `800 ${Math.round(h * 0.088)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('PROTOCOL', w * 0.06, h * 0.72);
    ctx.fillStyle = 'rgba(244, 246, 248, 0.62)';
    ctx.font = `500 ${Math.max(11, Math.round(h * 0.025))}px "JetBrains Mono", monospace`;
    ctx.fillText('N 31°14\'08" · E 121°29\'44" · PROTOCOL ACTIVE', w * 0.06, h * 0.79);
  } else if (sceneIdx === 1) {
    // SCENE B: Crimson Combat Zone — Alert-09
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#2a0912');
    bg.addColorStop(0.5, '#16070c');
    bg.addColorStop(1, '#090507');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Radial combat flare
    const rad = ctx.createRadialGradient(w * 0.64, h * 0.45, 10, w * 0.64, h * 0.45, w * 0.55);
    rad.addColorStop(0, 'rgba(255, 58, 76, 0.46)');
    rad.addColorStop(0.45, 'rgba(255, 42, 68, 0.14)');
    rad.addColorStop(1, 'transparent');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    // Diagonal tactical slashes in background
    ctx.fillStyle = 'rgba(255, 62, 82, 0.12)';
    for (let i = 0; i < 4; i++) {
      const ox = w * (0.42 + i * 0.14);
      ctx.beginPath();
      ctx.moveTo(ox, 0);
      ctx.lineTo(ox + w * 0.055, 0);
      ctx.lineTo(ox - w * 0.12, h);
      ctx.lineTo(ox - w * 0.175, h);
      ctx.closePath();
      ctx.fill();
    }

    // Angular combat mecha wing / monolith silhouette
    ctx.fillStyle = '#09070a';
    ctx.beginPath();
    ctx.moveTo(w * 0.55, h * 0.14);
    ctx.lineTo(w * 0.88, h * 0.34);
    ctx.lineTo(w * 0.76, h * 0.88);
    ctx.lineTo(w * 0.47, h * 0.72);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ff3b57';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Target reticle lock
    const rx = w * 0.66;
    const ry = h * 0.47;
    const rr = Math.min(w, h) * 0.17;
    ctx.strokeStyle = '#ff4d67';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(rx - rr * 1.45, ry);
    ctx.lineTo(rx - rr * 0.6, ry);
    ctx.moveTo(rx + rr * 0.6, ry);
    ctx.lineTo(rx + rr * 1.45, ry);
    ctx.moveTo(rx, ry - rr * 1.45);
    ctx.lineTo(rx, ry - rr * 0.6);
    ctx.moveTo(rx, ry + rr * 0.6);
    ctx.lineTo(rx, ry + rr * 1.45);
    ctx.stroke();

    // Huge ghost numeral
    ctx.fillStyle = 'rgba(255, 74, 98, 0.14)';
    ctx.font = `800 ${Math.round(h * 0.3)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('02', w * 0.06, h * 0.54);

    // Warning header pill
    ctx.fillStyle = '#ff2e4c';
    ctx.fillRect(w * 0.06, h * 0.11, 134, 24);
    ctx.fillStyle = '#090507';
    ctx.font = `700 11px "JetBrains Mono", monospace`;
    ctx.fillText('ALERT-09 // LIVE', w * 0.06 + 10, h * 0.11 + 16);

    ctx.fillStyle = '#fff5f7';
    ctx.font = `800 ${Math.round(h * 0.088)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('VANGUARD', w * 0.06, h * 0.72);
    ctx.fillStyle = 'rgba(255, 198, 206, 0.76)';
    ctx.font = `500 ${Math.max(11, Math.round(h * 0.025))}px "JetBrains Mono", monospace`;
    ctx.fillText('TARGET LOCKED [04] · COUNTER-STRIKE READY', w * 0.06, h * 0.79);
  } else {
    // SCENE C: Orbital Sky Plate — Alt 420km
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#071324');
    bg.addColorStop(0.48, '#0f2b47');
    bg.addColorStop(0.82, '#245d82');
    bg.addColorStop(1, '#7dd3fc');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // High-altitude planetary curvature arc
    ctx.save();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 2.15, h * 1.52, Math.PI * 1.25, Math.PI * 1.75);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Orbital ring
    ctx.translate(w * 0.58, h * 0.42);
    ctx.rotate(-0.24);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.34, h * 0.085, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Orbital elevator tether spire
    const spireX = w * 0.74;
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(spireX, 0);
    ctx.lineTo(spireX, h);
    ctx.stroke();

    // Solar diamond glint
    const gx = w * 0.74;
    const gy = h * 0.34;
    const gRad = ctx.createRadialGradient(gx, gy, 2, gx, gy, 62);
    gRad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    gRad.addColorStop(0.28, 'rgba(125, 211, 252, 0.45)');
    gRad.addColorStop(1, 'transparent');
    ctx.fillStyle = gRad;
    ctx.fillRect(gx - 70, gy - 70, 140, 140);

    // Clean atmospheric cloud bands
    ctx.fillStyle = 'rgba(240, 249, 255, 0.14)';
    ctx.fillRect(0, h * 0.74, w, h * 0.03);
    ctx.fillRect(w * 0.18, h * 0.79, w * 0.65, h * 0.018);

    // Typography
    ctx.fillStyle = 'rgba(224, 242, 254, 0.1)';
    ctx.font = `800 ${Math.round(h * 0.28)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('03', w * 0.06, h * 0.52);

    ctx.fillStyle = '#bae6fd';
    ctx.font = `700 ${Math.max(11, Math.round(h * 0.026))}px "JetBrains Mono", monospace`;
    ctx.fillText('ORBITAL ELEVATOR // ALT 420.6 KM', w * 0.06, h * 0.14);

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(h * 0.088)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('HORIZON', w * 0.06, h * 0.72);
    ctx.fillStyle = 'rgba(224, 242, 254, 0.82)';
    ctx.font = `500 ${Math.max(11, Math.round(h * 0.025))}px "JetBrains Mono", monospace`;
    ctx.fillText('SYNCHRONOUS ORBIT · ATMOSPHERIC CLEAR', w * 0.06, h * 0.79);
  }

  // Subtle corner technical framing ticks
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  const m = 18;
  const t = 12;
  ctx.beginPath();
  ctx.moveTo(m, m + t);
  ctx.lineTo(m, m);
  ctx.lineTo(m + t, m);
  ctx.moveTo(w - m - t, m);
  ctx.lineTo(w - m, m);
  ctx.lineTo(w - m, m + t);
  ctx.moveTo(m, h - m - t);
  ctx.lineTo(m, h - m);
  ctx.lineTo(m + t, h - m);
  ctx.moveTo(w - m - t, h - m);
  ctx.lineTo(w - m, h - m);
  ctx.lineTo(w - m, h - m - t);
  ctx.stroke();

  ctx.restore();
}

function drawHazardBar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accent: string,
  dark: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = accent;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = dark;
  const stripe = 18;
  for (let sx = x - h; sx < x + w + h; sx += stripe * 2) {
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.lineTo(sx + stripe, y);
    ctx.lineTo(sx + stripe - h * 0.6, y + h);
    ctx.lineTo(sx - h * 0.6, y + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function PvTacticalWipe() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [mode, setMode] = useState<TransitionMode>('blinds');
  const [paletteId, setPaletteId] = useState<PaletteId>('endfield');
  const [easing, setEasing] = useState<EasingId>('expoOut');
  const [progress, setProgress] = useState<number>(0.42);
  const [duration, setDuration] = useState<number>(0.85);
  const [autoLoop, setAutoLoop] = useState<boolean>(true);
  const [scenePair, setScenePair] = useState<[number, number]>([0, 1]);
  const [cutCount, setCutCount] = useState<number>(1);

  const inViewRef = useRef<boolean>(true);
  const playingRef = useRef<boolean>(false);
  const autoLoopRef = useRef<boolean>(true);
  const progressRef = useRef<number>(0.42);
  const durationRef = useRef<number>(0.85);
  const modeRef = useRef<TransitionMode>('blinds');
  const paletteRef = useRef<PaletteSpec>(PALETTES.endfield);
  const easingRef = useRef<EasingId>('expoOut');
  const scenePairRef = useRef<[number, number]>([0, 1]);
  const holdTimerRef = useRef<number>(0);

  // Offscreen scene plate cache
  const platesRef = useRef<HTMLCanvasElement[]>([]);
  const plateMetaRef = useRef<{ w: number; h: number; palette: PaletteId }>({
    w: 0,
    h: 0,
    palette: 'endfield',
  });

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    paletteRef.current = PALETTES[paletteId];
  }, [paletteId]);

  useEffect(() => {
    easingRef.current = easing;
  }, [easing]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    autoLoopRef.current = autoLoop;
  }, [autoLoop]);

  const ensurePlates = useCallback((w: number, h: number, pal: PaletteSpec) => {
    const meta = plateMetaRef.current;
    if (meta.w === w && meta.h === h && meta.palette === pal.id && platesRef.current.length === 3) {
      return;
    }
    const list: HTMLCanvasElement[] = [];
    for (let i = 0; i < 3; i++) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const cctx = c.getContext('2d');
      if (cctx) {
        drawScenePlate(cctx, w, h, i, pal);
      }
      list.push(c);
    }
    platesRef.current = list;
    plateMetaRef.current = { w, h, palette: pal.id };
  }, []);

  const renderFrame = useCallback(
    (rawT: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(canvas.width / dpr);
      const h = Math.round(canvas.height / dpr);
      if (w <= 0 || h <= 0) return;

      const pal = paletteRef.current;
      ensurePlates(w, h, pal);
      const [fromIdx, toIdx] = scenePairRef.current;
      const plateA = platesRef.current[fromIdx];
      const plateB = platesRef.current[toIdx];
      if (!plateA || !plateB) return;

      const t = clamp01(rawT);
      const eased = applyEasing(t, easingRef.current);
      const activeMode = modeRef.current;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (activeMode === 'blinds') {
        // 10 angled tactical blinds + caution stripe leading edge
        const showB = eased >= 0.5;
        ctx.drawImage(showB ? plateB : plateA, 0, 0, w, h);

        const slats = 10;
        const diag = Math.hypot(w, h) * 1.18;
        const slatH = diag / slats;

        ctx.save();
        ctx.translate(w * 0.5, h * 0.5);
        ctx.rotate(-0.28);
        ctx.translate(-diag * 0.5, -diag * 0.5);

        for (let i = 0; i < slats; i++) {
          const stagger = (i / (slats - 1)) * 0.24;
          const localT = clamp01((eased - stagger * 0.5) / (1 - 0.12));
          // Cover peaks around 0.5
          const cover = localT < 0.5 ? localT * 2 : (1 - localT) * 2;
          const barH = slatH * Math.min(1.04, cover * 1.16);
          if (barH <= 0.5) continue;

          const y = i * slatH + (slatH - barH) * 0.5;
          ctx.fillStyle = i % 3 === 0 ? pal.panel : pal.dark;
          ctx.fillRect(0, y, diag, barH);

          // Highlight edge on each blind
          ctx.fillStyle = pal.accent;
          ctx.fillRect(0, y, diag, Math.max(2, barH * 0.08));

          // Hazard caution stripe on center slat
          if (i === 4 || i === 5) {
            drawHazardBar(
              ctx,
              diag * 0.1,
              y + barH * 0.32,
              diag * 0.8,
              Math.max(6, barH * 0.28),
              pal.accent,
              pal.hazardDark
            );
          }
        }
        ctx.restore();
      } else if (activeMode === 'grid24') {
        // 6 cols x 4 rows = 24 Swiss staggered flip cells with sector codes A1-D6
        const cols = 6;
        const rows = 4;
        const cw = w / cols;
        const ch = h / rows;
        const rowLetters = ['A', 'B', 'C', 'D'];

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const diagOrder = (r + c) / (cols + rows - 2);
            const cellStart = diagOrder * 0.42;
            const cellDur = 0.58;
            const lt = clamp01((eased - cellStart) / cellDur);

            const x = c * cw;
            const y = r * ch;

            if (lt <= 0) {
              ctx.drawImage(plateA, x, y, cw, ch, x, y, cw, ch);
            } else if (lt >= 1) {
              ctx.drawImage(plateB, x, y, cw, ch, x, y, cw, ch);
            } else {
              // Base reveal underneath flip
              ctx.drawImage(lt > 0.5 ? plateB : plateA, x, y, cw, ch, x, y, cw, ch);

              // Flipping metallic tactical tile
              const angle = lt * Math.PI;
              const scaleX = Math.abs(Math.cos(angle));
              const cx = x + cw * 0.5;

              ctx.save();
              ctx.translate(cx, y);
              ctx.scale(Math.max(0.04, scaleX), 1);

              const isAccentFace = (r + c) % 3 === 0;
              ctx.fillStyle = isAccentFace ? pal.accent : pal.dark;
              ctx.fillRect(-cw * 0.5 + 1, 1, cw - 2, ch - 2);

              ctx.strokeStyle = isAccentFace ? pal.dark : pal.accent;
              ctx.lineWidth = 1.5;
              ctx.strokeRect(-cw * 0.5 + 2, 2, cw - 4, ch - 4);

              // Sector code A1..D6
              ctx.fillStyle = isAccentFace ? pal.dark : pal.light;
              ctx.font = `700 ${Math.max(12, Math.round(ch * 0.22))}px "JetBrains Mono", monospace`;
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillText(`${rowLetters[r]}${c + 1}`, 0, ch * 0.48);

              ctx.fillStyle = isAccentFace ? 'rgba(0,0,0,0.55)' : pal.accent;
              ctx.font = `600 9px "JetBrains Mono", monospace`;
              ctx.fillText(lt < 0.5 ? 'LOCK' : 'SYNC', 0, ch * 0.72);
              ctx.restore();
            }
          }
        }
      } else if (activeMode === 'blastdoor') {
        // Interlocking diagonal heavy blast doors + center lock reticle
        const showB = eased >= 0.5;
        ctx.drawImage(showB ? plateB : plateA, 0, 0, w, h);

        // Close 0 -> 0.44, lock hold 0.44 -> 0.56, open 0.56 -> 1
        let shut = 0;
        let lockSpin = 0;
        if (eased < 0.44) {
          shut = applyEasing(eased / 0.44, 'expoOut');
          lockSpin = shut * Math.PI * 0.5;
        } else if (eased <= 0.56) {
          shut = 1;
          lockSpin = Math.PI * 0.5 + ((eased - 0.44) / 0.12) * Math.PI * 0.5;
        } else {
          shut = 1 - applyEasing((eased - 0.56) / 0.44, 'quartInOut');
          lockSpin = Math.PI + (1 - shut) * Math.PI * 0.35;
        }

        const shift = (1 - shut) * (w * 0.58);
        const notch = Math.min(w, h) * 0.08;

        // Left-top interlocking door
        ctx.save();
        ctx.translate(-shift, -shift * 0.25);
        ctx.beginPath();
        ctx.moveTo(-w * 0.2, -h * 0.2);
        ctx.lineTo(w * 0.58, -h * 0.2);
        ctx.lineTo(w * 0.52, h * 0.38);
        ctx.lineTo(w * 0.52 + notch, h * 0.5);
        ctx.lineTo(w * 0.46, h * 0.62);
        ctx.lineTo(w * 0.42, h * 1.2);
        ctx.lineTo(-w * 0.2, h * 1.2);
        ctx.closePath();
        ctx.fillStyle = pal.dark;
        ctx.fill();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 3;
        ctx.stroke();

        // Door stencil text
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.font = `800 ${Math.round(h * 0.11)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText('AIRLOCK-L', w * 0.07, h * 0.54);
        drawHazardBar(ctx, w * 0.06, h * 0.62, w * 0.26, 14, pal.accent, pal.hazardDark);
        ctx.restore();

        // Right-bottom interlocking door
        ctx.save();
        ctx.translate(shift, shift * 0.25);
        ctx.beginPath();
        ctx.moveTo(w * 0.58, -h * 0.2);
        ctx.lineTo(w * 1.2, -h * 0.2);
        ctx.lineTo(w * 1.2, h * 1.2);
        ctx.lineTo(w * 0.42, h * 1.2);
        ctx.lineTo(w * 0.46, h * 0.62);
        ctx.lineTo(w * 0.52 + notch, h * 0.5);
        ctx.lineTo(w * 0.52, h * 0.38);
        ctx.closePath();
        ctx.fillStyle = pal.panel;
        ctx.fill();
        ctx.strokeStyle = pal.accent;
        ctx.lineWidth = 3;
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.font = `800 ${Math.round(h * 0.11)}px "Plus Jakarta Sans", sans-serif`;
        ctx.fillText('SECTOR-R', w * 0.62, h * 0.54);
        drawHazardBar(ctx, w * 0.62, h * 0.33, w * 0.26, 14, pal.accent, pal.hazardDark);
        ctx.restore();

        // Center lock reticle
        if (shut > 0.15) {
          const cx = w * 0.5;
          const cy = h * 0.5;
          const rad = Math.min(w, h) * 0.14 * shut;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(lockSpin);
          ctx.fillStyle = pal.dark;
          ctx.beginPath();
          ctx.arc(0, 0, rad, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 3;
          ctx.stroke();

          // 4 lock bolts
          for (let k = 0; k < 4; k++) {
            ctx.rotate(Math.PI / 2);
            ctx.fillStyle = pal.accent;
            ctx.fillRect(rad * 0.52, -4, rad * 0.38, 8);
          }

          ctx.fillStyle = pal.light;
          ctx.font = `700 11px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.rotate(-lockSpin);
          ctx.fillText(eased >= 0.44 && eased <= 0.56 ? 'SEALED' : 'SYNC', 0, 0);
          ctx.restore();
        }
      } else if (activeMode === 'laser') {
        // High-speed angled laser scanline with chromatic edge flare
        const skew = w * 0.14;
        const cutX = -skew + eased * (w + skew * 2);

        // Draw Scene A across all
        ctx.drawImage(plateA, 0, 0, w, h);

        // Clip left of scanline for Scene B
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(cutX + skew * 0.5, 0);
        ctx.lineTo(cutX - skew * 0.5, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(plateB, 0, 0, w, h);
        ctx.restore();

        // Chromatic RGB aberration strips near cut edge
        const intensity = Math.sin(eased * Math.PI);
        if (intensity > 0.02) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';

          // Cyan ghost left
          ctx.strokeStyle = `rgba(56, 189, 248, ${0.65 * intensity})`;
          ctx.lineWidth = 10 * intensity;
          ctx.beginPath();
          ctx.moveTo(cutX + skew * 0.5 - 9, 0);
          ctx.lineTo(cutX - skew * 0.5 - 9, h);
          ctx.stroke();

          // Red ghost right
          ctx.strokeStyle = `rgba(255, 59, 87, ${0.65 * intensity})`;
          ctx.lineWidth = 10 * intensity;
          ctx.beginPath();
          ctx.moveTo(cutX + skew * 0.5 + 9, 0);
          ctx.lineTo(cutX - skew * 0.5 + 9, h);
          ctx.stroke();

          // Outer accent bloom
          ctx.strokeStyle = pal.accent;
          ctx.globalAlpha = 0.75 * intensity;
          ctx.lineWidth = 24 * intensity;
          ctx.beginPath();
          ctx.moveTo(cutX + skew * 0.5, 0);
          ctx.lineTo(cutX - skew * 0.5, h);
          ctx.stroke();

          // Core white-hot beam
          ctx.globalAlpha = intensity;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(cutX + skew * 0.5, 0);
          ctx.lineTo(cutX - skew * 0.5, h);
          ctx.stroke();
          ctx.restore();

          // Scan readout ticks along the beam
          ctx.fillStyle = pal.accent;
          ctx.font = `700 10px "JetBrains Mono", monospace`;
          const labelX = Math.max(14, Math.min(w - 110, cutX + 12));
          ctx.fillText(`SCAN // ${Math.round(eased * 100)}%`, labelX, h * 0.22);
        }
      } else if (activeMode === 'barcode') {
        // Staggered vertical barcode wipe
        const totalWeight = BARCODE_WEIGHTS.reduce((a, b) => a + b, 0);
        let curX = 0;

        for (let i = 0; i < BARCODE_WEIGHTS.length; i++) {
          const bw = (BARCODE_WEIGHTS[i] / totalWeight) * w;
          const stagger = ((i * 7) % BARCODE_WEIGHTS.length) / BARCODE_WEIGHTS.length;
          const lt = clamp01((eased - stagger * 0.34) / 0.66);

          // Draw Scene B if past halfway else Scene A
          ctx.drawImage(lt >= 0.5 ? plateB : plateA, curX, 0, bw + 0.6, h, curX, 0, bw + 0.6, h);

          // Vertical speed bar overlay
          if (lt > 0.02 && lt < 0.98) {
            const barH = Math.sin(lt * Math.PI) * h * 1.15;
            const fromTop = i % 2 === 0;
            const barY = fromTop ? (lt - 0.15) * h - barH * 0.35 : h - lt * h - barH * 0.35;
            ctx.fillStyle =
              i % 5 === 0 ? pal.accent : i % 3 === 0 ? pal.light : pal.dark;
            ctx.fillRect(curX, barY, Math.max(1.5, bw - 1), barH);
          }

          curX += bw;
        }
      } else {
        // 2-frame invert / flash beat cut
        if (t < 0.36) {
          ctx.drawImage(plateA, 0, 0, w, h);
        } else if (t < 0.48) {
          // 1st beat frame: harsh inverted high-contrast plate A
          ctx.save();
          ctx.filter = 'invert(1) contrast(1.4)';
          ctx.drawImage(plateA, 0, 0, w, h);
          ctx.restore();

          ctx.strokeStyle = pal.accent;
          ctx.lineWidth = 4;
          ctx.strokeRect(10, 10, w - 20, h - 20);
        } else if (t < 0.62) {
          // 2nd beat frame: blinding flash + graphic beat stamp
          ctx.fillStyle = t < 0.55 ? '#ffffff' : pal.accent;
          ctx.fillRect(0, 0, w, h);

          ctx.fillStyle = '#090a0d';
          ctx.font = `800 ${Math.round(h * 0.14)}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('CUT // 02F', w * 0.5, h * 0.5);
        } else {
          // Punch-in zoom settle onto Scene B
          const settle = clamp01((t - 0.62) / 0.38);
          const zoom = 1 + (1 - applyEasing(settle, 'expoOut')) * 0.075;
          ctx.save();
          ctx.translate(w * 0.5, h * 0.5);
          ctx.scale(zoom, zoom);
          ctx.drawImage(plateB, -w * 0.5, -h * 0.5, w, h);
          ctx.restore();
        }
      }

      ctx.restore();
    },
    [ensurePlates]
  );

  const triggerCut = useCallback(() => {
    setScenePair((prev) => {
      const next: [number, number] = [prev[1], (prev[1] + 1) % 3];
      scenePairRef.current = next;
      return next;
    });
    setCutCount((c) => c + 1);
    progressRef.current = 0;
    setProgress(0);
    playingRef.current = true;
    holdTimerRef.current = 0;
  }, []);

  // Re-render immediately when static props change (scrubbing or switching mode/palette/easing)
  useEffect(() => {
    renderFrame(progressRef.current);
  }, [mode, paletteId, easing, scenePair, renderFrame]);

  // Canvas resize observer & main rAF loop
  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!section || !stage || !canvas) return;

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(320, Math.round(rect.width));
      const ch = Math.max(240, Math.round(rect.height));
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      renderFrame(progressRef.current);
    };

    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    resize();

    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.001 }
    );
    io.observe(section);

    let rafId = 0;
    let lastTime = performance.now();
    playingRef.current = true;

    const tick = (now: number) => {
      const dt = Math.max(0.001, Math.min(0.05, (now - lastTime) / 1000));
      lastTime = now;

      if (inViewRef.current) {
        if (playingRef.current) {
          progressRef.current += dt / Math.max(0.2, durationRef.current);
          if (progressRef.current >= 1) {
            progressRef.current = 1;
            playingRef.current = false;
            holdTimerRef.current = 0;
          }
          setProgress(progressRef.current);
          renderFrame(progressRef.current);
        } else if (autoLoopRef.current) {
          holdTimerRef.current += dt;
          if (holdTimerRef.current >= 0.85) {
            holdTimerRef.current = 0;
            const prev = scenePairRef.current;
            const next: [number, number] = [prev[1], (prev[1] + 1) % 3];
            scenePairRef.current = next;
            setScenePair(next);
            setCutCount((c) => c + 1);
            progressRef.current = 0;
            setProgress(0);
            playingRef.current = true;
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
    };
  }, [renderFrame]);

  const handleScrub = (val: number) => {
    playingRef.current = false;
    setAutoLoop(false);
    autoLoopRef.current = false;
    progressRef.current = val;
    setProgress(val);
    renderFrame(val);
  };

  const activeModeSpec = MODES.find((m) => m.id === mode) ?? MODES[0];
  const activePalette = PALETTES[paletteId];
  const currentFrame = Math.round(progress * activeModeSpec.frames);

  return (
    <section
      ref={sectionRef}
      id="pvtacticalwipe"
      className="section-block pvtac-section"
      style={{ '--pvtac-accent': activePalette.accent } as React.CSSProperties}
    >
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 81 / 90 · 转场与遮罩 · TACTICAL TECH WIPE
            </div>
            <h2 className="specimen-title">
              工业机能网格与战术色块转场{' '}
              <span className="serif-italic">Tactical Tech Wipe</span>
            </h2>
          </div>
          <p className="specimen-desc">
            面向二次元机能风 PV 的 6 套工业级遮罩切镜参考：斜栅格百叶、24 格瑞士坐标方阵、气闸双开门与光刀扫描，支持 0–100% 逐帧拖拽拆解与曲线切换。
          </p>
        </div>

        {/* Mode & Palette Toolbar */}
        <div className="pvtac-toolbar">
          <div className="pvtac-mode-group" role="tablist" aria-label="转场模式选择">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={mode === m.id}
                className={`pvtac-mode-btn ${mode === m.id ? 'active' : ''}`}
                onClick={() => {
                  setMode(m.id);
                  progressRef.current = 0;
                  setProgress(0);
                  playingRef.current = true;
                }}
              >
                <span>{m.label}</span>
                <span className="pvtac-mode-tag mono">{m.tag}</span>
              </button>
            ))}
          </div>

          <div className="pvtac-palette-group">
            {(Object.keys(PALETTES) as PaletteId[]).map((pid) => {
              const p = PALETTES[pid];
              return (
                <button
                  key={pid}
                  type="button"
                  className={`pvtac-palette-btn ${paletteId === pid ? 'active' : ''}`}
                  onClick={() => setPaletteId(pid)}
                >
                  <span
                    className="pvtac-swatch"
                    style={{ backgroundColor: p.accent }}
                  />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Interactive PV Viewport */}
        <div
          ref={stageRef}
          className="pvtac-stage"
          onClick={triggerCut}
          role="button"
          tabIndex={0}
          aria-label="点击画面触发工业战术切镜"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerCut();
            }
          }}
        >
          <canvas ref={canvasRef} className="pvtac-canvas" />

          {/* Top HUD */}
          <div className="pvtac-hud-top">
            <div className="pvtac-chip mono">
              <Layers size={13} />
              <span>
                {SCENE_NAMES[scenePair[0]]} → {SCENE_NAMES[scenePair[1]]}
              </span>
            </div>
            <div className="pvtac-hud-right">
              <span className="pvtac-chip mono">
                <Activity size={13} />
                <span>
                  {String(currentFrame).padStart(2, '0')}F / {activeModeSpec.frames}F
                </span>
              </span>
              <span className="pvtac-chip pvtac-chip-accent mono">
                CUT #{String(cutCount).padStart(2, '0')}
              </span>
            </div>
          </div>

          {/* Bottom click hint */}
          <div className="pvtac-hud-bottom mono">
            <span>点击画面任意位置立即触发切镜 · CLICK STAGE TO FIRE CUT</span>
            <span>{activePalette.sub} · {easing.toUpperCase()}</span>
          </div>
        </div>

        {/* Keyframe Scrub & Timing Console */}
        <div className="pvtac-console">
          <div className="pvtac-actions">
            <button
              type="button"
              className="pvtac-primary-btn tactile-btn"
              onClick={triggerCut}
            >
              <Zap size={15} />
              <span>触发切镜 Cut</span>
            </button>

            <button
              type="button"
              className={`pvtac-toggle-btn tactile-btn ${autoLoop ? 'active' : ''}`}
              onClick={() => setAutoLoop((v) => !v)}
            >
              {autoLoop ? <Pause size={14} /> : <Play size={14} />}
              <span>{autoLoop ? '自动循环中' : '自动循环'}</span>
            </button>

            <button
              type="button"
              className="pvtac-icon-btn tactile-btn"
              onClick={() => {
                progressRef.current = 0;
                setProgress(0);
                playingRef.current = true;
              }}
              title="重播当前切镜"
            >
              <RefreshCw size={14} />
              <span>重播</span>
            </button>
          </div>

          {/* Manual 0-100% Keyframe Scrub */}
          <label className="pvtac-scrub-box">
            <div className="pvtac-scrub-head mono">
              <span className="pvtac-scrub-label">
                <Sliders size={13} />
                关键帧进度拆解 SCRUB
              </span>
              <span className="pvtac-scrub-val">
                {Math.round(progress * 100)}% · EASED{' '}
                {Math.round(applyEasing(progress, easing) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={progress}
              onChange={(e) => handleScrub(parseFloat(e.target.value))}
              className="pvtac-range"
              aria-label="转场进度滑块"
            />
          </label>

          {/* Easing + Duration */}
          <div className="pvtac-meta-controls">
            <div className="pvtac-easing-pills">
              {EASINGS.map((es) => (
                <button
                  key={es.id}
                  type="button"
                  className={`pvtac-ease-btn mono ${easing === es.id ? 'active' : ''}`}
                  onClick={() => setEasing(es.id)}
                >
                  {es.label}
                </button>
              ))}
            </div>

            <label className="pvtac-dur-box mono">
              <Gauge size={13} />
              <span>时长 {duration.toFixed(2)}s</span>
              <input
                type="range"
                min={0.35}
                max={1.6}
                step={0.05}
                value={duration}
                onChange={(e) => setDuration(parseFloat(e.target.value))}
                className="pvtac-range pvtac-range-sm"
                aria-label="转场时长"
              />
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
