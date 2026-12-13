import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Compass,
  Flame,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Zap,
} from 'lucide-react';
import './PvSlashFlashCut.css';

type SlashMode = 'iaido' | 'shatter' | 'starburst' | 'inksplatter';
type ElementTint = 'firefly' | 'lightning' | 'frost';

interface TintSpec {
  id: ElementTint;
  label: string;
  core: string;
  mid: string;
  glow: string;
  rgb: readonly [number, number, number];
}

interface ShardPoly {
  points: ReadonlyArray<readonly [number, number]>;
  cx: number;
  cy: number;
  vx: number;
  vy: number;
  rotSpeed: number;
  tiltSpeed: number;
  delay: number;
  glint: number;
}

interface InkDrop {
  angle: number;
  dist: number;
  radius: number;
  delay: number;
  stretch: number;
}

const TINTS: Record<ElementTint, TintSpec> = {
  firefly: {
    id: 'firefly',
    label: '炽阳金焰',
    core: '#fffbeb',
    mid: '#fbbf24',
    glow: '#ff5b2e',
    rgb: [251, 191, 36],
  },
  lightning: {
    id: 'lightning',
    label: '雷光苍蓝',
    core: '#f0f9ff',
    mid: '#38bdf8',
    glow: '#2563eb',
    rgb: [56, 189, 248],
  },
  frost: {
    id: 'frost',
    label: '寒冰翠白',
    core: '#ffffff',
    mid: '#5eead4',
    glow: '#10b981',
    rgb: [94, 234, 212],
  },
};

const SLASH_MODES: ReadonlyArray<{ id: SlashMode; label: string; tag: string }> = [
  { id: 'iaido', label: '居合刀光一闪', tag: 'IAIDO SPLIT' },
  { id: 'shatter', label: '空间碎镜崩裂', tag: 'SHATTER 3D' },
  { id: 'starburst', label: '星轨聚能冲镜', tag: 'STAR WARP' },
  { id: 'inksplatter', label: '水墨泼洒溶解', tag: 'INK MATTE' },
];

const SCENE_LABELS = [
  'SCENE A · 绯月天守',
  'SCENE B · 星轨跃迁域',
  'SCENE C · 极域冰原',
] as const;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutExpo(x: number): number {
  const t = clamp01(x);
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeInOutCubic(x: number): number {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function seeded(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// Build radial + ring polygonal glass shards covering [0, 1] x [0, 1]
function generateShards(originX: number, originY: number): ShardPoly[] {
  const shards: ShardPoly[] = [];
  const sectors = 11;
  const rings = [0, 0.22, 0.48, 0.85, 1.38];

  const ringAngles: number[][] = [];
  for (let r = 0; r < rings.length; r++) {
    const arr: number[] = [];
    for (let s = 0; s < sectors; s++) {
      const base = (s / sectors) * Math.PI * 2;
      const jitter = r === 0 ? 0 : (seeded(r * 31 + s * 17) - 0.5) * 0.22;
      arr.push(base + jitter);
    }
    ringAngles.push(arr);
  }

  for (let r = 0; r < rings.length - 1; r++) {
    for (let s = 0; s < sectors; s++) {
      const ns = (s + 1) % sectors;
      const a0 = ringAngles[r][s];
      const a1 = ringAngles[r][ns];
      const a2 = ringAngles[r + 1][ns];
      const a3 = ringAngles[r + 1][s];

      const radIn = rings[r];
      const radOut = rings[r + 1] * (0.9 + seeded(r * 19 + s * 29) * 0.24);

      const pts: Array<readonly [number, number]> =
        r === 0
          ? [
              [originX, originY],
              [originX + Math.cos(a2) * radOut, originY + Math.sin(a2) * radOut],
              [originX + Math.cos(a3) * radOut, originY + Math.sin(a3) * radOut],
            ]
          : [
              [originX + Math.cos(a0) * radIn, originY + Math.sin(a0) * radIn],
              [originX + Math.cos(a1) * radIn, originY + Math.sin(a1) * radIn],
              [originX + Math.cos(a2) * radOut, originY + Math.sin(a2) * radOut],
              [originX + Math.cos(a3) * radOut, originY + Math.sin(a3) * radOut],
            ];

      let cx = 0;
      let cy = 0;
      for (const p of pts) {
        cx += p[0];
        cy += p[1];
      }
      cx /= pts.length;
      cy /= pts.length;

      const dx = cx - originX;
      const dy = cy - originY;
      const len = Math.hypot(dx, dy) || 0.01;
      const speed = 0.55 + seeded(r * 41 + s * 13) * 0.85;

      shards.push({
        points: pts,
        cx,
        cy,
        vx: (dx / len) * speed,
        vy: (dy / len) * speed - 0.14,
        rotSpeed: (seeded(r * 73 + s * 7) - 0.5) * 4.4,
        tiltSpeed: 0.7 + seeded(r * 59 + s * 11) * 1.4,
        delay: r * 0.055 + seeded(r * 23 + s * 37) * 0.08,
        glint: seeded(r * 11 + s * 43),
      });
    }
  }
  return shards;
}

const INK_DROPS: readonly InkDrop[] = Array.from({ length: 34 }, (_, i) => ({
  angle: (i / 34) * Math.PI * 2 + (seeded(i * 13) - 0.5) * 0.35,
  dist: 0.08 + seeded(i * 29 + 5) * 0.62,
  radius: 0.06 + seeded(i * 47 + 2) * 0.19,
  delay: seeded(i * 19 + 9) * 0.28,
  stretch: 1 + seeded(i * 61) * 1.35,
}));

function drawActionPlate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sceneIdx: number
) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  if (sceneIdx === 0) {
    // SCENE A: Crimson Sanctum
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0c0814');
    bg.addColorStop(0.58, '#230d1d');
    bg.addColorStop(1, '#09070d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Giant crimson moon
    const mx = w * 0.66;
    const my = h * 0.38;
    const mr = Math.min(w, h) * 0.27;
    const moonGlow = ctx.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 1.9);
    moonGlow.addColorStop(0, 'rgba(255, 76, 94, 0.55)');
    moonGlow.addColorStop(0.55, 'rgba(220, 38, 72, 0.16)');
    moonGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#ff4b5c';
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();

    // Moon mist band
    ctx.fillStyle = 'rgba(24, 10, 22, 0.52)';
    ctx.fillRect(mx - mr * 1.3, my + mr * 0.22, mr * 2.6, mr * 0.18);

    // Silhouetted Torii gate & distant roof ridge
    ctx.fillStyle = '#08060c';
    ctx.fillRect(w * 0.48, h * 0.46, w * 0.36, h * 0.04);
    ctx.fillRect(w * 0.52, h * 0.53, w * 0.28, h * 0.028);
    ctx.fillRect(w * 0.55, h * 0.48, w * 0.028, h * 0.52);
    ctx.fillRect(w * 0.74, h * 0.48, w * 0.028, h * 0.52);

    // Foreground ground slope
    ctx.beginPath();
    ctx.moveTo(0, h * 0.82);
    ctx.lineTo(w * 0.42, h * 0.74);
    ctx.lineTo(w, h * 0.86);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Floating ember petals
    ctx.fillStyle = 'rgba(255, 168, 140, 0.75)';
    for (let i = 0; i < 24; i++) {
      const px = seeded(i * 17 + 3) * w;
      const py = seeded(i * 31 + 7) * h;
      const pr = 1.5 + seeded(i * 11) * 3;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(seeded(i * 5) * Math.PI);
      ctx.fillRect(-pr, -pr * 0.45, pr * 2, pr * 0.9);
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(255, 120, 134, 0.85)';
    ctx.font = `700 11px "JetBrains Mono", monospace`;
    ctx.fillText('ACT 01 // CRIMSON SANCTUM', w * 0.06, h * 0.15);
    ctx.fillStyle = '#fff3f5';
    ctx.font = `800 ${Math.round(h * 0.105)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('居合・夜樱', w * 0.06, h * 0.68);
    ctx.fillStyle = 'rgba(255, 224, 230, 0.62)';
    ctx.font = `500 12px "JetBrains Mono", monospace`;
    ctx.fillText('BLADE STANCE READY · DRAW ANGLE CUSTOM', w * 0.06, h * 0.76);
  } else if (sceneIdx === 1) {
    // SCENE B: Astral Express — Starfield & Gold Orbital Rings
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#071126');
    bg.addColorStop(0.55, '#0f2547');
    bg.addColorStop(1, '#1d1c2e');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Luminous star nebula glow
    const neb = ctx.createRadialGradient(w * 0.35, h * 0.42, 10, w * 0.35, h * 0.42, w * 0.56);
    neb.addColorStop(0, 'rgba(251, 191, 36, 0.36)');
    neb.addColorStop(0.45, 'rgba(56, 189, 248, 0.22)');
    neb.addColorStop(1, 'transparent');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, w, h);

    // Crisp starfield
    for (let i = 0; i < 64; i++) {
      const sx = seeded(i * 23 + 1) * w;
      const sy = seeded(i * 41 + 9) * h;
      const sr = 0.8 + seeded(i * 19) * 2;
      ctx.fillStyle = i % 5 === 0 ? '#fde68a' : 'rgba(224, 242, 254, 0.8)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Intersecting golden astrolabe rings
    ctx.save();
    ctx.translate(w * 0.65, h * 0.48);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.28, h * 0.13, -0.32, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.2, h * 0.24, 0.55, 0, Math.PI * 2);
    ctx.stroke();

    // Star 4-point diamond core
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(0, -34);
    ctx.lineTo(8, -8);
    ctx.lineTo(34, 0);
    ctx.lineTo(8, 8);
    ctx.lineTo(0, 34);
    ctx.lineTo(-8, 8);
    ctx.lineTo(-34, 0);
    ctx.lineTo(-8, -8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = '#fde68a';
    ctx.font = `700 11px "JetBrains Mono", monospace`;
    ctx.fillText('ACT 02 // ASTRAL RAIL JUMP', w * 0.06, h * 0.15);
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(h * 0.105)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('星轨・破晓', w * 0.06, h * 0.68);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
    ctx.font = `500 12px "JetBrains Mono", monospace`;
    ctx.fillText('WARP VECTOR LOCKED · LUMINOUS CONVERGENCE', w * 0.06, h * 0.76);
  } else {
    // SCENE C: Glacial Domain — Aurora & Crystalline Peaks
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#041418');
    bg.addColorStop(0.5, '#0b2d34');
    bg.addColorStop(1, '#123e45');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Aurora curtains
    const aur = ctx.createLinearGradient(w * 0.15, h * 0.08, w * 0.85, h * 0.55);
    aur.addColorStop(0, 'rgba(52, 211, 153, 0.34)');
    aur.addColorStop(0.5, 'rgba(94, 234, 212, 0.16)');
    aur.addColorStop(1, 'transparent');
    ctx.fillStyle = aur;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.12);
    ctx.quadraticCurveTo(w * 0.45, h * 0.02, w, h * 0.28);
    ctx.lineTo(w, h * 0.58);
    ctx.quadraticCurveTo(w * 0.5, h * 0.36, 0, h * 0.52);
    ctx.closePath();
    ctx.fill();

    // Faceted glacier mountain peaks
    ctx.fillStyle = '#071b20';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w * 0.24, h * 0.5);
    ctx.lineTo(w * 0.44, h * 0.78);
    ctx.lineTo(w * 0.68, h * 0.34);
    ctx.lineTo(w * 0.86, h * 0.64);
    ctx.lineTo(w, h * 0.46);
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();

    // Ice facet highlight
    ctx.fillStyle = 'rgba(167, 243, 208, 0.22)';
    ctx.beginPath();
    ctx.moveTo(w * 0.68, h * 0.34);
    ctx.lineTo(w * 0.78, h * 0.72);
    ctx.lineTo(w * 0.64, h * 0.78);
    ctx.closePath();
    ctx.fill();

    // Ice crystal compass
    ctx.save();
    ctx.translate(w * 0.72, h * 0.36);
    ctx.strokeStyle = 'rgba(167, 243, 208, 0.65)';
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 6; k++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -48);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = '#6ee7b7';
    ctx.font = `700 11px "JetBrains Mono", monospace`;
    ctx.fillText('ACT 03 // GLACIAL DOMAIN', w * 0.06, h * 0.15);
    ctx.fillStyle = '#ecfdf5';
    ctx.font = `800 ${Math.round(h * 0.105)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('霜华・绝境', w * 0.06, h * 0.68);
    ctx.fillStyle = 'rgba(167, 243, 208, 0.72)';
    ctx.font = `500 12px "JetBrains Mono", monospace`;
    ctx.fillText('ABSOLUTE ZERO · CRYSTALLINE FRACTURE', w * 0.06, h * 0.76);
  }

  ctx.restore();
}

export function PvSlashFlashCut() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [mode, setMode] = useState<SlashMode>('iaido');
  const [tint, setTint] = useState<ElementTint>('firefly');
  const [progress, setProgress] = useState<number>(0.44);
  const [duration, setDuration] = useState<number>(0.95);
  const [autoLoop, setAutoLoop] = useState<boolean>(true);
  const [slashAngleDeg, setSlashAngleDeg] = useState<number>(-22);
  const [scenePair, setScenePair] = useState<[number, number]>([0, 1]);

  const inViewRef = useRef<boolean>(true);
  const playingRef = useRef<boolean>(false);
  const autoLoopRef = useRef<boolean>(true);
  const progressRef = useRef<number>(0.44);
  const durationRef = useRef<number>(0.95);
  const modeRef = useRef<SlashMode>('iaido');
  const tintRef = useRef<TintSpec>(TINTS.firefly);
  const scenePairRef = useRef<[number, number]>([0, 1]);
  const slashAngleRef = useRef<number>((-22 * Math.PI) / 180);
  const slashOriginRef = useRef<{ x: number; y: number }>({ x: 0.5, y: 0.5 });
  const holdTimerRef = useRef<number>(0);

  // Drag-to-slash live gesture state
  const dragRef = useRef<{
    active: boolean;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  }>({ active: false, x0: 0, y0: 0, x1: 0, y1: 0 });

  // Offscreen caches
  const platesRef = useRef<HTMLCanvasElement[]>([]);
  const maskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const plateSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });
  const shardsRef = useRef<ShardPoly[]>(generateShards(0.5, 0.5));

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    tintRef.current = TINTS[tint];
  }, [tint]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    autoLoopRef.current = autoLoop;
  }, [autoLoop]);

  const ensureBuffers = useCallback((w: number, h: number) => {
    if (plateSizeRef.current.w === w && plateSizeRef.current.h === h && platesRef.current.length === 3) {
      return;
    }
    const list: HTMLCanvasElement[] = [];
    for (let i = 0; i < 3; i++) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const cctx = c.getContext('2d');
      if (cctx) drawActionPlate(cctx, w, h, i);
      list.push(c);
    }
    platesRef.current = list;

    const mc = document.createElement('canvas');
    mc.width = w;
    mc.height = h;
    maskCanvasRef.current = mc;
    plateSizeRef.current = { w, h };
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

      ensureBuffers(w, h);
      const [fromIdx, toIdx] = scenePairRef.current;
      const plateA = platesRef.current[fromIdx];
      const plateB = platesRef.current[toIdx];
      if (!plateA || !plateB) return;

      const t = clamp01(rawT);
      const activeMode = modeRef.current;
      const fx = tintRef.current;
      const angle = slashAngleRef.current;
      const ox = slashOriginRef.current.x * w;
      const oy = slashOriginRef.current.y * h;
      const diag = Math.hypot(w, h) * 1.3;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (activeMode === 'iaido') {
        // Phase 1 (0..0.18): Dark tension beat
        // Phase 2 (0.18..0.34): Blinding diagonal blade slash
        // Phase 3 (0.34..1.0): Scene A splits cleanly along exact cut angle revealing Scene B
        ctx.drawImage(plateB, 0, 0, w, h);

        const splitT = t <= 0.32 ? 0 : easeOutExpo((t - 0.32) / 0.68);
        const slideAlong = splitT * diag * 0.44;
        const slideApart = splitT * Math.min(w, h) * 0.24;

        const ux = Math.cos(angle);
        const uy = Math.sin(angle);
        const nx = -uy;
        const ny = ux;

        // Top-left half of Scene A
        if (splitT < 0.995) {
          ctx.save();
          ctx.globalAlpha = 1 - Math.max(0, (splitT - 0.65) / 0.35);
          ctx.translate(ux * slideAlong + nx * slideApart, uy * slideAlong + ny * slideApart);
          ctx.beginPath();
          ctx.moveTo(ox - ux * diag, oy - uy * diag);
          ctx.lineTo(ox + ux * diag, oy + uy * diag);
          ctx.lineTo(ox + ux * diag + nx * diag, oy + uy * diag + ny * diag);
          ctx.lineTo(ox - ux * diag + nx * diag, oy - uy * diag + ny * diag);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(plateA, 0, 0, w, h);
          ctx.restore();

          // Bottom-right half of Scene A
          ctx.save();
          ctx.globalAlpha = 1 - Math.max(0, (splitT - 0.65) / 0.35);
          ctx.translate(-ux * slideAlong - nx * slideApart, -uy * slideAlong - ny * slideApart);
          ctx.beginPath();
          ctx.moveTo(ox - ux * diag, oy - uy * diag);
          ctx.lineTo(ox + ux * diag, oy + uy * diag);
          ctx.lineTo(ox + ux * diag - nx * diag, oy + uy * diag - ny * diag);
          ctx.lineTo(ox - ux * diag - nx * diag, oy - uy * diag - ny * diag);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(plateA, 0, 0, w, h);
          ctx.restore();
        }

        // Tension dark beat (0..0.22)
        if (t < 0.24) {
          const darkAlpha = Math.sin((t / 0.24) * Math.PI) * 0.62;
          ctx.fillStyle = `rgba(4, 5, 10, ${darkAlpha})`;
          ctx.fillRect(0, 0, w, h);
        }

        // Blinding slash arc & elemental sparks (0.14..0.52)
        if (t >= 0.14 && t <= 0.56) {
          const slashLife = clamp01((t - 0.14) / 0.42);
          const flash = Math.sin(Math.pow(slashLife, 0.55) * Math.PI);
          const sweep = easeOutExpo(Math.min(1, slashLife * 2.1));

          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.translate(ox, oy);
          ctx.rotate(angle);

          const halfLen = diag * 0.62 * sweep;
          const beamW = (18 + 38 * flash) * (1 - slashLife * 0.65);

          // Outer elemental aura
          const grad = ctx.createLinearGradient(0, -beamW, 0, beamW);
          grad.addColorStop(0, 'transparent');
          grad.addColorStop(0.32, fx.glow);
          grad.addColorStop(0.5, fx.core);
          grad.addColorStop(0.68, fx.mid);
          grad.addColorStop(1, 'transparent');

          ctx.globalAlpha = flash;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(-halfLen, 0);
          ctx.quadraticCurveTo(0, -beamW, halfLen, 0);
          ctx.quadraticCurveTo(0, beamW, -halfLen, 0);
          ctx.closePath();
          ctx.fill();

          // White-hot razor core
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(-halfLen, 0);
          ctx.quadraticCurveTo(0, -beamW * 0.22, halfLen, 0);
          ctx.quadraticCurveTo(0, beamW * 0.22, -halfLen, 0);
          ctx.closePath();
          ctx.fill();

          // Impact anime 4-point star flare
          const starR = Math.min(w, h) * 0.22 * flash;
          ctx.fillStyle = fx.core;
          ctx.beginPath();
          ctx.moveTo(0, -starR);
          ctx.lineTo(starR * 0.08, -starR * 0.08);
          ctx.lineTo(starR * 1.4, 0);
          ctx.lineTo(starR * 0.08, starR * 0.08);
          ctx.lineTo(0, starR);
          ctx.lineTo(-starR * 0.08, starR * 0.08);
          ctx.lineTo(-starR * 1.4, 0);
          ctx.lineTo(-starR * 0.08, -starR * 0.08);
          ctx.closePath();
          ctx.fill();

          // Directional sparks flying off blade
          for (let i = 0; i < 18; i++) {
            const spX = (seeded(i * 19) - 0.5) * halfLen * 1.4;
            const spSide = i % 2 === 0 ? 1 : -1;
            const spY = spSide * (10 + slashLife * (60 + seeded(i * 37) * 110));
            const spLen = 8 + seeded(i * 13) * 18;
            ctx.strokeStyle = i % 3 === 0 ? fx.core : fx.mid;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(spX, spY);
            ctx.lineTo(spX + spLen, spY + spSide * spLen * 0.4);
            ctx.stroke();
          }

          ctx.restore();
        }
      } else if (activeMode === 'shatter') {
        // Procedural shattered polygonal glass shards tumbling in 3D perspective
        ctx.drawImage(plateB, 0, 0, w, h);

        const crackPhase = clamp01(t / 0.24);
        const shatterPhase = t <= 0.2 ? 0 : clamp01((t - 0.2) / 0.8);

        const shards = shardsRef.current;
        for (let i = 0; i < shards.length; i++) {
          const sh = shards[i];
          const lt = clamp01((shatterPhase - sh.delay) / (1 - sh.delay));
          if (lt >= 0.99) continue;

          const easeMove = lt * lt * (1.2 + 0.3 * lt);
          const tx = sh.vx * easeMove * w * 0.72;
          const ty = sh.vy * easeMove * h * 0.72 + easeMove * easeMove * h * 0.42;
          const rot = sh.rotSpeed * easeMove;
          const tiltScale = Math.cos(sh.tiltSpeed * easeMove * Math.PI * 0.85);
          const px = sh.cx * w;
          const py = sh.cy * h;

          ctx.save();
          ctx.globalAlpha = 1 - Math.max(0, (lt - 0.55) / 0.45);
          ctx.translate(px + tx, py + ty);
          ctx.rotate(rot);
          ctx.scale(1, Math.max(0.14, Math.abs(tiltScale)));
          ctx.translate(-px, -py);

          ctx.beginPath();
          sh.points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt[0] * w, pt[1] * h);
            else ctx.lineTo(pt[0] * w, pt[1] * h);
          });
          ctx.closePath();

          ctx.save();
          ctx.clip();
          ctx.drawImage(plateA, 0, 0, w, h);

          // Specular glass tilt reflection sheen
          if (lt > 0.02) {
            const sheen = Math.abs(Math.sin(lt * Math.PI * 2 + sh.glint * 5)) * 0.36;
            ctx.fillStyle = `rgba(${fx.rgb[0]}, ${fx.rgb[1]}, ${fx.rgb[2]}, ${sheen})`;
            ctx.fill();
          }
          ctx.restore();

          // Luminous fracture edges
          if (crackPhase > 0.05) {
            ctx.strokeStyle =
              lt < 0.2
                ? `rgba(255, 255, 255, ${0.85 * crackPhase})`
                : `rgba(${fx.rgb[0]}, ${fx.rgb[1]}, ${fx.rgb[2]}, 0.78)`;
            ctx.lineWidth = lt < 0.2 ? 1.8 : 1.3;
            ctx.stroke();
          }

          ctx.restore();
        }

        // Brief impact flash at crack completion
        if (t > 0.16 && t < 0.34) {
          const fl = Math.sin(((t - 0.16) / 0.18) * Math.PI);
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const impact = ctx.createRadialGradient(ox, oy, 2, ox, oy, Math.min(w, h) * 0.52);
          impact.addColorStop(0, `rgba(255,255,255,${fl * 0.85})`);
          impact.addColorStop(0.4, `rgba(${fx.rgb[0]},${fx.rgb[1]},${fx.rgb[2]},${fl * 0.45})`);
          impact.addColorStop(1, 'transparent');
          ctx.fillStyle = impact;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }
      } else if (activeMode === 'starburst') {
        // Radial speed lines + lens flare imploding into blinding flash cut
        const mid = 0.5;
        if (t < mid) {
          const pull = easeInOutCubic(t / mid);
          const zoom = 1 + pull * 0.28;
          ctx.save();
          ctx.translate(ox, oy);
          ctx.scale(zoom, zoom);
          ctx.drawImage(plateA, -ox, -oy, w, h);
          ctx.restore();
        } else {
          const push = easeOutExpo((t - mid) / (1 - mid));
          const zoom = 1.18 - push * 0.18;
          ctx.save();
          ctx.translate(ox, oy);
          ctx.scale(zoom, zoom);
          ctx.drawImage(plateB, -ox, -oy, w, h);
          ctx.restore();
        }

        // Radial anime speed lines
        const energy = Math.sin(t * Math.PI);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(ox, oy);

        const lineCount = 54;
        for (let i = 0; i < lineCount; i++) {
          const a = (i / lineCount) * Math.PI * 2 + angle * 0.25;
          const rStart = (0.14 + seeded(i * 17) * 0.28) * diag * (1 - energy * 0.52);
          const rEnd = diag * 0.8;
          ctx.strokeStyle =
            i % 3 === 0
              ? `rgba(255, 255, 255, ${energy * 0.85})`
              : `rgba(${fx.rgb[0]}, ${fx.rgb[1]}, ${fx.rgb[2]}, ${energy * 0.65})`;
          ctx.lineWidth = 1 + seeded(i * 29) * 3 * energy;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * rStart, Math.sin(a) * rStart);
          ctx.lineTo(Math.cos(a) * rEnd, Math.sin(a) * rEnd);
          ctx.stroke();
        }

        // Shockwave ring on reveal side
        if (t >= mid) {
          const ringT = easeOutExpo((t - mid) / (1 - mid));
          ctx.strokeStyle = fx.mid;
          ctx.globalAlpha = (1 - ringT) * 0.9;
          ctx.lineWidth = 10 * (1 - ringT) + 1;
          ctx.beginPath();
          ctx.arc(0, 0, ringT * diag * 0.65, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Anamorphic flare & flash peak
        const flashPeak = Math.max(0, 1 - Math.abs(t - mid) / 0.18);
        if (flashPeak > 0) {
          const rad = ctx.createRadialGradient(0, 0, 2, 0, 0, diag * 0.55);
          rad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(1, flashPeak * 1.15)})`);
          rad.addColorStop(0.35, `rgba(${fx.rgb[0]}, ${fx.rgb[1]}, ${fx.rgb[2]}, ${flashPeak * 0.78})`);
          rad.addColorStop(1, 'transparent');
          ctx.fillStyle = rad;
          ctx.fillRect(-w, -h, w * 2, h * 2);

          // Horizontal anamorphic streak
          ctx.fillStyle = `rgba(255, 255, 255, ${flashPeak * 0.9})`;
          ctx.fillRect(-w, -3 * flashPeak, w * 2, 6 * flashPeak);
        }

        ctx.restore();
      } else {
        // Organic ink-bleed expanding matte mask with splatter droplets
        ctx.drawImage(plateA, 0, 0, w, h);

        const mc = maskCanvasRef.current;
        if (mc) {
          const mctx = mc.getContext('2d');
          if (mctx) {
            mctx.clearRect(0, 0, w, h);
            mctx.save();
            mctx.drawImage(plateB, 0, 0, w, h);
            mctx.globalCompositeOperation = 'destination-in';

            const spread = easeInOutCubic(t);
            const maxR = diag * 0.78;
            mctx.fillStyle = '#000000';

            // Central organic ink bloom
            mctx.beginPath();
            mctx.arc(ox, oy, Math.max(0.1, spread * maxR * 0.64), 0, Math.PI * 2);
            mctx.fill();

            // Multi-lobe splatter droplets oriented along slash angle
            for (let i = 0; i < INK_DROPS.length; i++) {
              const d = INK_DROPS[i];
              const lt = clamp01((spread - d.delay) / (1 - d.delay));
              if (lt <= 0) continue;
              const dropA = d.angle + angle;
              const dist = d.dist * maxR * easeOutExpo(lt);
              const rx = d.radius * maxR * 0.78 * lt;
              const dx = ox + Math.cos(dropA) * dist;
              const dy = oy + Math.sin(dropA) * dist;

              mctx.save();
              mctx.translate(dx, dy);
              mctx.rotate(dropA);
              mctx.beginPath();
              mctx.ellipse(0, 0, rx * d.stretch, rx, 0, 0, Math.PI * 2);
              mctx.fill();
              mctx.restore();
            }

            mctx.restore();
            ctx.drawImage(mc, 0, 0, w, h);

            // Elemental rim droplets & brush edge accents
            const rimAlpha = Math.sin(t * Math.PI) * 0.85;
            if (rimAlpha > 0.02) {
              ctx.save();
              ctx.globalCompositeOperation = 'lighter';
              for (let i = 0; i < 16; i++) {
                const d = INK_DROPS[i];
                const lt = clamp01((spread - d.delay) / (1 - d.delay));
                if (lt <= 0.05 || lt >= 0.96) continue;
                const dropA = d.angle + angle;
                const dist = d.dist * maxR * easeOutExpo(lt) * 1.05;
                const dx = ox + Math.cos(dropA) * dist;
                const dy = oy + Math.sin(dropA) * dist;
                ctx.fillStyle = `rgba(${fx.rgb[0]}, ${fx.rgb[1]}, ${fx.rgb[2]}, ${rimAlpha * 0.65})`;
                ctx.beginPath();
                ctx.arc(dx, dy, 3 + (1 - lt) * 6, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }
          }
        }
      }

      // Live custom slash vector preview while user drags across stage
      if (dragRef.current.active) {
        const { x0, y0, x1, y1 } = dragRef.current;
        const dragDist = Math.hypot(x1 - x0, y1 - y0);
        if (dragDist > 8) {
          ctx.save();
          ctx.strokeStyle = fx.core;
          ctx.lineWidth = 2.5;
          ctx.setLineDash([8, 6]);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = fx.mid;
          ctx.beginPath();
          ctx.arc(x0, y0, 5, 0, Math.PI * 2);
          ctx.arc(x1, y1, 5, 0, Math.PI * 2);
          ctx.fill();

          const deg = Math.round((Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI);
          ctx.fillStyle = '#090b10';
          ctx.fillRect((x0 + x1) * 0.5 - 46, (y0 + y1) * 0.5 - 26, 92, 22);
          ctx.strokeStyle = fx.mid;
          ctx.lineWidth = 1;
          ctx.strokeRect((x0 + x1) * 0.5 - 46, (y0 + y1) * 0.5 - 26, 92, 22);
          ctx.fillStyle = fx.core;
          ctx.font = `700 11px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.fillText(`SLASH ${deg}°`, (x0 + x1) * 0.5, (y0 + y1) * 0.5 - 11);
          ctx.restore();
        }
      }

      ctx.restore();
    },
    [ensureBuffers]
  );

  const fireCut = useCallback(
    (customAngleRad?: number, origin?: { x: number; y: number }) => {
      if (typeof customAngleRad === 'number') {
        slashAngleRef.current = customAngleRad;
        setSlashAngleDeg(Math.round((customAngleRad * 180) / Math.PI));
      }
      if (origin) {
        slashOriginRef.current = origin;
        shardsRef.current = generateShards(origin.x, origin.y);
      }
      setScenePair((prev) => {
        const next: [number, number] = [prev[1], (prev[1] + 1) % 3];
        scenePairRef.current = next;
        return next;
      });
      progressRef.current = 0;
      setProgress(0);
      playingRef.current = true;
      holdTimerRef.current = 0;
    },
    []
  );

  useEffect(() => {
    renderFrame(progressRef.current);
  }, [mode, tint, scenePair, renderFrame]);

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!section || !stage || !canvas) return;

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(Math.max(320, rect.width) * dpr);
      canvas.height = Math.round(Math.max(240, rect.height) * dpr);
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
        if (dragRef.current.active) {
          renderFrame(progressRef.current);
        } else if (playingRef.current) {
          progressRef.current += dt / Math.max(0.25, durationRef.current);
          if (progressRef.current >= 1) {
            progressRef.current = 1;
            playingRef.current = false;
            holdTimerRef.current = 0;
          }
          setProgress(progressRef.current);
          renderFrame(progressRef.current);
        } else if (autoLoopRef.current) {
          holdTimerRef.current += dt;
          if (holdTimerRef.current >= 0.95) {
            holdTimerRef.current = 0;
            const prev = scenePairRef.current;
            const next: [number, number] = [prev[1], (prev[1] + 1) % 3];
            scenePairRef.current = next;
            setScenePair(next);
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

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { active: true, x0: x, y0: y, x1: x, y1: y };
    renderFrame(progressRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    dragRef.current.x1 = e.clientX - rect.left;
    dragRef.current.y1 = e.clientY - rect.top;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const { x0, y0, x1, y1 } = dragRef.current;
    dragRef.current.active = false;
    const dist = Math.hypot(x1 - x0, y1 - y0);

    if (dist >= 18) {
      const ang = Math.atan2(y1 - y0, x1 - x0);
      const midX = clamp01(((x0 + x1) * 0.5) / Math.max(1, rect.width));
      const midY = clamp01(((y0 + y1) * 0.5) / Math.max(1, rect.height));
      fireCut(ang, { x: midX, y: midY });
    } else {
      fireCut();
    }
  };

  const handleScrub = (val: number) => {
    playingRef.current = false;
    setAutoLoop(false);
    autoLoopRef.current = false;
    progressRef.current = val;
    setProgress(val);
    renderFrame(val);
  };

  const activeTint = TINTS[tint];

  return (
    <section
      ref={sectionRef}
      id="pvslashcut"
      className="section-block pvslash-section"
      style={{ '--pvslash-accent': activeTint.mid } as React.CSSProperties}
    >
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 82 / 90 · 转场与遮罩 · SLASH &amp; SHATTER CUT
            </div>
            <h2 className="specimen-title">
              二次元刀光斩切与空间碎屏转场{' '}
              <span className="serif-italic">Slash &amp; Shatter</span>
            </h2>
          </div>
          <p className="specimen-desc">
            专为动作向游戏 PV 打造的 Canvas 2D 高张力切镜参考：在画面上直接按住划动，即可按自定义斩击角度劈开分镜，支持 3D 碎镜、星轨冲镜与水墨泼洒溶解。
          </p>
        </div>

        {/* Mode & Elemental Tint Bar */}
        <div className="pvslash-toolbar">
          <div className="pvslash-mode-group" role="tablist" aria-label="动作转场模式">
            {SLASH_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={mode === m.id}
                className={`pvslash-mode-btn ${mode === m.id ? 'active' : ''}`}
                onClick={() => {
                  setMode(m.id);
                  progressRef.current = 0;
                  setProgress(0);
                  playingRef.current = true;
                }}
              >
                <span>{m.label}</span>
                <span className="pvslash-mode-tag mono">{m.tag}</span>
              </button>
            ))}
          </div>

          <div className="pvslash-tint-group">
            {(Object.keys(TINTS) as ElementTint[]).map((tid) => {
              const tSpec = TINTS[tid];
              return (
                <button
                  key={tid}
                  type="button"
                  className={`pvslash-tint-btn ${tint === tid ? 'active' : ''}`}
                  onClick={() => setTint(tid)}
                >
                  <span
                    className="pvslash-tint-dot"
                    style={{
                      background: `linear-gradient(135deg, ${tSpec.core}, ${tSpec.mid}, ${tSpec.glow})`,
                    }}
                  />
                  <span>{tSpec.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Drag-to-Slash Stage */}
        <div
          ref={stageRef}
          className="pvslash-stage"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            dragRef.current.active = false;
          }}
        >
          <canvas ref={canvasRef} className="pvslash-canvas" />

          <div className="pvslash-hud-top">
            <span className="pvslash-chip mono">
              <Sparkles size={13} />
              <span>
                {SCENE_LABELS[scenePair[0]]} → {SCENE_LABELS[scenePair[1]]}
              </span>
            </span>

            <div className="pvslash-hud-right">
              <span className="pvslash-chip mono">
                <Compass size={13} />
                <span>斩切角 {slashAngleDeg}°</span>
              </span>
              <span className="pvslash-chip pvslash-chip-fx mono">
                <Flame size={13} />
                <span>{activeTint.label}</span>
              </span>
            </div>
          </div>

          <div className="pvslash-hud-bottom mono">
            <span>在画面上拖拽划出自定义斩击角度 · DRAG TO DRAW CUSTOM SLASH ANGLE</span>
            <span>{Math.round(progress * 100)}%</span>
          </div>
        </div>

        {/* Scrub & Timing Controls */}
        <div className="pvslash-console">
          <div className="pvslash-actions">
            <button
              type="button"
              className="pvslash-primary-btn tactile-btn"
              onClick={() => fireCut()}
            >
              <Zap size={15} />
              <span>斩切转场 Cut</span>
            </button>

            <button
              type="button"
              className={`pvslash-toggle-btn tactile-btn ${autoLoop ? 'active' : ''}`}
              onClick={() => setAutoLoop((v) => !v)}
            >
              {autoLoop ? <Pause size={14} /> : <Play size={14} />}
              <span>{autoLoop ? '自动循环中' : '自动循环'}</span>
            </button>

            <button
              type="button"
              className="pvslash-reset-btn tactile-btn"
              onClick={() => {
                slashAngleRef.current = (-22 * Math.PI) / 180;
                slashOriginRef.current = { x: 0.5, y: 0.5 };
                shardsRef.current = generateShards(0.5, 0.5);
                setSlashAngleDeg(-22);
                renderFrame(progressRef.current);
              }}
              title="重置默认斩切角度"
            >
              <RotateCcw size={14} />
              <span>重置角度</span>
            </button>
          </div>

          <label className="pvslash-scrub-box">
            <div className="pvslash-scrub-head mono">
              <span className="pvslash-scrub-label">
                <Sliders size={13} />
                逐帧拆解 SCRUB (0%–100%)
              </span>
              <span className="pvslash-scrub-val">
                {Math.round(progress * 100)}% ·{' '}
                {progress < 0.22
                  ? '蓄力暗场'
                  : progress < 0.52
                    ? '高光斩击峰值'
                    : '分镜位移显现'}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={progress}
              onChange={(e) => handleScrub(parseFloat(e.target.value))}
              className="pvslash-range"
              aria-label="动作转场进度"
            />
          </label>

          <label className="pvslash-dur-box mono">
            <Gauge size={13} />
            <span>时长 {duration.toFixed(2)}s</span>
            <input
              type="range"
              min={0.4}
              max={1.8}
              step={0.05}
              value={duration}
              onChange={(e) => setDuration(parseFloat(e.target.value))}
              className="pvslash-range pvslash-range-sm"
              aria-label="动作转场时长"
            />
          </label>
        </div>
      </div>
    </section>
  );
}
