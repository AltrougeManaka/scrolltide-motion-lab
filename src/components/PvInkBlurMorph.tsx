import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Eye,
  Feather,
  Gauge,
  Pause,
  Play,
  Sliders,
  Sparkles,
  Sun,
} from 'lucide-react';
import './PvInkBlurMorph.css';

type MorphMode = 'lightleak' | 'bokeh' | 'luma' | 'inkwash';

interface BokehOrb {
  x: number;
  y: number;
  r: number;
  hue: string;
  phase: number;
  driftX: number;
  driftY: number;
  hex: boolean;
}

interface WashNode {
  x: number;
  y: number;
  r: number;
  delay: number;
  aspect: number;
  rot: number;
}

const MORPH_MODES: ReadonlyArray<{ id: MorphMode; label: string; tag: string }> = [
  { id: 'lightleak', label: '胶片暖调漏光', tag: 'FILM LIGHT LEAK' },
  { id: 'bokeh', label: '电影抽焦散景', tag: 'RACK FOCUS BOKEH' },
  { id: 'luma', label: '光羽阈值溶解', tag: 'LUMINANCE MATTE' },
  { id: 'inkwash', label: '宣纸水墨晕染', tag: 'INK WASH BLEED' },
];

const STORY_SCENES = [
  'ACT I · 暮色铁道',
  'ACT II · 苍夜星湖',
  'ACT III · 晨雾竹林',
] as const;

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function seeded(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

const BOKEH_ORBS: readonly BokehOrb[] = Array.from({ length: 34 }, (_, i) => {
  const colors = [
    '255, 198, 122',
    '255, 128, 92',
    '147, 214, 255',
    '255, 240, 206',
    '110, 231, 183',
  ];
  return {
    x: seeded(i * 17 + 3),
    y: seeded(i * 29 + 11),
    r: 18 + seeded(i * 41 + 5) * 58,
    hue: colors[i % colors.length],
    phase: seeded(i * 7 + 19) * Math.PI * 2,
    driftX: (seeded(i * 13) - 0.5) * 0.08,
    driftY: (seeded(i * 23) - 0.5) * 0.06,
    hex: i % 3 === 0,
  };
});

const WASH_NODES: readonly WashNode[] = Array.from({ length: 22 }, (_, i) => ({
  x: 0.08 + seeded(i * 19 + 4) * 0.84,
  y: 0.1 + seeded(i * 31 + 8) * 0.8,
  r: 0.18 + seeded(i * 47 + 2) * 0.24,
  delay: (i / 22) * 0.38 + seeded(i * 11) * 0.14,
  aspect: 0.72 + seeded(i * 53) * 0.62,
  rot: seeded(i * 61) * Math.PI,
}));

// Precompute low-res organic fbm-like luminance cloud field for Luminance Matte
const LUMA_W = 140;
const LUMA_H = 84;
const LUMA_FIELD = new Float32Array(LUMA_W * LUMA_H);
for (let y = 0; y < LUMA_H; y++) {
  for (let x = 0; x < LUMA_W; x++) {
    const nx = x / LUMA_W;
    const ny = y / LUMA_H;
    // Sweeping organic diagonal feather wave + harmonic clouds
    const baseSweep = nx * 0.52 + ny * 0.22;
    const wave1 = Math.sin(nx * 9.5 + ny * 4.2) * 0.14;
    const wave2 = Math.cos(nx * 18.0 - ny * 13.5) * 0.08;
    const wave3 = Math.sin((nx + ny) * 28.0) * 0.04;
    LUMA_FIELD[y * LUMA_W + x] = clamp01(baseSweep + 0.18 + wave1 + wave2 + wave3);
  }
}

function drawStoryPlate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  sceneIdx: number
) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  if (sceneIdx === 0) {
    // ACT I: Dusk Station 17:42 — Golden Hour Sunset & Railway Viaduct
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#1d1c38');
    sky.addColorStop(0.36, '#6d2d3b');
    sky.addColorStop(0.66, '#d96b38');
    sky.addColorStop(0.84, '#f8b96a');
    sky.addColorStop(1, '#261a24');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Warm setting sun disk & water shimmer
    const sx = w * 0.64;
    const sy = h * 0.56;
    const sunGlow = ctx.createRadialGradient(sx, sy, 8, sx, sy, Math.min(w, h) * 0.42);
    sunGlow.addColorStop(0, 'rgba(255, 246, 214, 0.96)');
    sunGlow.addColorStop(0.28, 'rgba(255, 168, 92, 0.48)');
    sunGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = '#fff5d6';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.min(w, h) * 0.085, 0, Math.PI * 2);
    ctx.fill();

    // Distant twilight hill silhouette
    ctx.fillStyle = '#1b1420';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.72);
    ctx.quadraticCurveTo(w * 0.25, h * 0.62, w * 0.52, h * 0.73);
    ctx.quadraticCurveTo(w * 0.78, h * 0.64, w, h * 0.71);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Railway viaduct silhouette + warm illuminated train windows
    ctx.fillStyle = '#100c14';
    ctx.fillRect(0, h * 0.69, w, h * 0.055);
    for (let px = w * 0.08; px < w; px += w * 0.16) {
      ctx.fillRect(px, h * 0.74, 18, h * 0.26);
    }

    // Commuter train cars
    ctx.fillStyle = '#14101a';
    ctx.fillRect(w * 0.18, h * 0.645, w * 0.46, h * 0.048);
    ctx.fillStyle = '#fde68a';
    for (let wx = w * 0.2; wx < w * 0.61; wx += 26) {
      ctx.fillRect(wx, h * 0.658, 15, 8);
    }

    // Overhead powerlines
    ctx.strokeStyle = 'rgba(20, 14, 24, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.26);
    ctx.quadraticCurveTo(w * 0.5, h * 0.34, w, h * 0.21);
    ctx.moveTo(0, h * 0.31);
    ctx.quadraticCurveTo(w * 0.48, h * 0.4, w, h * 0.27);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 224, 178, 0.85)';
    ctx.font = `600 11px "JetBrains Mono", monospace`;
    ctx.fillText('ACT I // DUSK STATION · 17:42', w * 0.06, h * 0.16);
    ctx.fillStyle = '#fff7ed';
    ctx.font = `700 ${Math.round(h * 0.082)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('暮色归途', w * 0.06, h * 0.88);
  } else if (sceneIdx === 1) {
    // ACT II: Starlight Lake 00:18 — Alpine Cerulean Night & Floating Lanterns
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#040a18');
    sky.addColorStop(0.55, '#0c2240');
    sky.addColorStop(0.75, '#163759');
    sky.addColorStop(1, '#050d1c');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Luminous crescent moon
    const mx = w * 0.72;
    const my = h * 0.28;
    const mGlow = ctx.createRadialGradient(mx, my, 4, mx, my, 120);
    mGlow.addColorStop(0, 'rgba(186, 230, 253, 0.62)');
    mGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = mGlow;
    ctx.fillRect(mx - 120, my - 120, 240, 240);

    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(mx, my, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#071429';
    ctx.beginPath();
    ctx.arc(mx + 10, my - 4, 22, 0, Math.PI * 2);
    ctx.fill();

    // Starfield
    for (let i = 0; i < 55; i++) {
      ctx.fillStyle = 'rgba(224, 242, 254, 0.75)';
      ctx.beginPath();
      ctx.arc(seeded(i * 19) * w, seeded(i * 37) * h * 0.62, 0.8 + seeded(i * 11) * 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mountain ridge + lake reflection
    ctx.fillStyle = '#071526';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.66);
    ctx.lineTo(w * 0.22, h * 0.45);
    ctx.lineTo(w * 0.45, h * 0.62);
    ctx.lineTo(w * 0.68, h * 0.41);
    ctx.lineTo(w, h * 0.64);
    ctx.lineTo(w, h * 0.68);
    ctx.lineTo(0, h * 0.68);
    ctx.closePath();
    ctx.fill();

    // Calm water horizon line
    ctx.fillStyle = 'rgba(125, 211, 252, 0.22)';
    ctx.fillRect(0, h * 0.68, w, 2);

    // Floating warm sky lanterns
    for (let i = 0; i < 16; i++) {
      const lx = w * (0.14 + seeded(i * 23 + 3) * 0.74);
      const ly = h * (0.24 + seeded(i * 41 + 9) * 0.46);
      const lr = 4 + seeded(i * 17) * 5;
      const lg = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr * 5);
      lg.addColorStop(0, 'rgba(255, 220, 146, 0.92)');
      lg.addColorStop(0.35, 'rgba(251, 146, 60, 0.32)');
      lg.addColorStop(1, 'transparent');
      ctx.fillStyle = lg;
      ctx.fillRect(lx - lr * 5, ly - lr * 5, lr * 10, lr * 10);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(lx - lr * 0.45, ly - lr * 0.6, lr * 0.9, lr * 1.2);
    }

    ctx.fillStyle = 'rgba(186, 230, 253, 0.85)';
    ctx.font = `600 11px "JetBrains Mono", monospace`;
    ctx.fillText('ACT II // STARLIGHT LAKE · 00:18', w * 0.06, h * 0.16);
    ctx.fillStyle = '#f0f9ff';
    ctx.font = `700 ${Math.round(h * 0.082)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('静夜浮灯', w * 0.06, h * 0.88);
  } else {
    // ACT III: Morning Mist Bamboo Grove 06:05 — Ink-Wash Sage Dawn
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#dde5df');
    bg.addColorStop(0.48, '#bac9c2');
    bg.addColorStop(1, '#7c918d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Soft sunrise veil
    const mistSun = ctx.createRadialGradient(w * 0.34, h * 0.34, 12, w * 0.34, h * 0.34, w * 0.45);
    mistSun.addColorStop(0, 'rgba(255, 248, 228, 0.95)');
    mistSun.addColorStop(0.45, 'rgba(255, 232, 198, 0.35)');
    mistSun.addColorStop(1, 'transparent');
    ctx.fillStyle = mistSun;
    ctx.fillRect(0, 0, w, h);

    // Layered ink-wash distant hills
    const hillColors = ['rgba(42, 62, 62, 0.24)', 'rgba(30, 46, 48, 0.45)', 'rgba(18, 28, 30, 0.76)'];
    hillColors.forEach((col, idx) => {
      ctx.fillStyle = col;
      ctx.beginPath();
      const baseY = h * (0.52 + idx * 0.12);
      ctx.moveTo(0, baseY);
      ctx.quadraticCurveTo(w * 0.32, baseY - 58 + idx * 14, w * 0.62, baseY + 18);
      ctx.quadraticCurveTo(w * 0.84, baseY - 34, w, baseY + 8);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
    });

    // Bamboo stalks right side
    ctx.strokeStyle = 'rgba(18, 30, 28, 0.78)';
    const stalks = [0.72, 0.78, 0.85, 0.91];
    stalks.forEach((sxRatio, idx) => {
      const bx = w * sxRatio;
      ctx.lineWidth = 4 + (idx % 2) * 2.5;
      ctx.beginPath();
      ctx.moveTo(bx, h);
      ctx.quadraticCurveTo(bx - 14, h * 0.5, bx + 8, 0);
      ctx.stroke();
    });

    // Red Chinese seal stamp
    ctx.fillStyle = '#c83b2b';
    ctx.fillRect(w * 0.06, h * 0.12, 24, 24);
    ctx.fillStyle = '#f8f5ef';
    ctx.font = `700 12px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('霁', w * 0.06 + 6, h * 0.12 + 16);

    ctx.fillStyle = 'rgba(20, 34, 34, 0.78)';
    ctx.font = `600 11px "JetBrains Mono", monospace`;
    ctx.fillText('ACT III // MORNING MIST · 06:05', w * 0.06 + 34, h * 0.12 + 16);
    ctx.fillStyle = '#111b1c';
    ctx.font = `700 ${Math.round(h * 0.082)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('晨雾初霁', w * 0.06, h * 0.88);
  }

  ctx.restore();
}

function drawBokehPolygon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  hex: boolean
) {
  ctx.beginPath();
  if (!hex) {
    ctx.arc(x, y, r, 0, Math.PI * 2);
  } else {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }
}

export function PvInkBlurMorph() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [mode, setMode] = useState<MorphMode>('lightleak');
  const [progress, setProgress] = useState<number>(0.46);
  const [duration, setDuration] = useState<number>(1.35);
  const [autoLoop, setAutoLoop] = useState<boolean>(true);
  const [scenePair, setScenePair] = useState<[number, number]>([0, 1]);

  const inViewRef = useRef<boolean>(true);
  const playingRef = useRef<boolean>(false);
  const autoLoopRef = useRef<boolean>(true);
  const progressRef = useRef<number>(0.46);
  const durationRef = useRef<number>(1.35);
  const modeRef = useRef<MorphMode>('lightleak');
  const scenePairRef = useRef<[number, number]>([0, 1]);
  const holdTimerRef = useRef<number>(0);

  // Offscreen crisp plates + cached soft-defocus plates + matte scratch buffers
  const platesRef = useRef<HTMLCanvasElement[]>([]);
  const softPlatesRef = useRef<HTMLCanvasElement[]>([]);
  const lumaCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const matteCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bufferSizeRef = useRef<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    autoLoopRef.current = autoLoop;
  }, [autoLoop]);

  const ensureBuffers = useCallback((w: number, h: number) => {
    if (
      bufferSizeRef.current.w === w &&
      bufferSizeRef.current.h === h &&
      platesRef.current.length === 3
    ) {
      return;
    }

    const crisp: HTMLCanvasElement[] = [];
    const soft: HTMLCanvasElement[] = [];
    for (let i = 0; i < 3; i++) {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const cctx = c.getContext('2d');
      if (cctx) drawStoryPlate(cctx, w, h, i);
      crisp.push(c);

      // Fast pre-blurred low-res optical defocus plate (zero runtime blur lag)
      const s = document.createElement('canvas');
      s.width = Math.max(64, Math.round(w * 0.22));
      s.height = Math.max(40, Math.round(h * 0.22));
      const sctx = s.getContext('2d');
      if (sctx) {
        sctx.filter = 'blur(4px) brightness(1.08)';
        sctx.drawImage(c, 0, 0, s.width, s.height);
      }
      soft.push(s);
    }

    platesRef.current = crisp;
    softPlatesRef.current = soft;

    const lc = document.createElement('canvas');
    lc.width = LUMA_W;
    lc.height = LUMA_H;
    lumaCanvasRef.current = lc;

    const mc = document.createElement('canvas');
    mc.width = w;
    mc.height = h;
    matteCanvasRef.current = mc;

    bufferSizeRef.current = { w, h };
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
      const softA = softPlatesRef.current[fromIdx];
      const softB = softPlatesRef.current[toIdx];
      if (!plateA || !plateB || !softA || !softB) return;

      const t = clamp01(rawT);
      const activeMode = modeRef.current;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (activeMode === 'lightleak') {
        // Organic multi-lobe warm amber/crimson film light leak bridging Scene A -> B
        const blend = smoothstep(0.28, 0.72, t);
        ctx.drawImage(plateA, 0, 0, w, h);
        ctx.save();
        ctx.globalAlpha = blend;
        ctx.drawImage(plateB, 0, 0, w, h);
        ctx.restore();

        const flare = Math.sin(t * Math.PI);
        if (flare > 0.01) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';

          // Primary warm amber-crimson leak sweeping across frame
          const lx1 = w * (0.15 + t * 0.78);
          const ly1 = h * (0.46 - Math.sin(t * Math.PI) * 0.14);
          const g1 = ctx.createRadialGradient(lx1, ly1, 10, lx1, ly1, w * (0.42 + flare * 0.25));
          g1.addColorStop(0, `rgba(255, 244, 214, ${Math.min(1, flare * 1.05)})`);
          g1.addColorStop(0.32, `rgba(255, 134, 62, ${flare * 0.88})`);
          g1.addColorStop(0.66, `rgba(220, 48, 52, ${flare * 0.56})`);
          g1.addColorStop(1, 'transparent');
          ctx.fillStyle = g1;
          ctx.fillRect(0, 0, w, h);

          // Secondary peach edge burn on opposite corner
          const lx2 = w * (0.9 - t * 0.65);
          const ly2 = h * 0.76;
          const g2 = ctx.createRadialGradient(lx2, ly2, 8, lx2, ly2, w * 0.45);
          g2.addColorStop(0, `rgba(255, 208, 138, ${flare * 0.78})`);
          g2.addColorStop(0.48, `rgba(255, 92, 68, ${flare * 0.44})`);
          g2.addColorStop(1, 'transparent');
          ctx.fillStyle = g2;
          ctx.fillRect(0, 0, w, h);

          // Vertical film sprocket halation edge band
          const edgeG = ctx.createLinearGradient(0, 0, w * 0.24, 0);
          edgeG.addColorStop(0, `rgba(255, 96, 48, ${flare * 0.7})`);
          edgeG.addColorStop(1, 'transparent');
          ctx.fillStyle = edgeG;
          ctx.fillRect(0, 0, w * 0.26, h);

          // Subtle horizontal anamorphic halation streak
          ctx.fillStyle = `rgba(255, 238, 204, ${flare * 0.45})`;
          ctx.fillRect(0, ly1 - 4, w, 8);
          ctx.restore();
        }
      } else if (activeMode === 'bokeh') {
        // Cinema Rack Focus Bokeh: Scene A softens into glowing bokeh orbs, Scene B pulls sharply into focus
        const focusPeak = Math.sin(t * Math.PI);
        const cross = smoothstep(0.36, 0.64, t);

        // Draw crisp + pre-blurred layers crossfading smoothly
        ctx.drawImage(plateA, 0, 0, w, h);
        ctx.save();
        ctx.globalAlpha = clamp01(focusPeak * 1.15);
        ctx.drawImage(softA, 0, 0, w, h);
        ctx.restore();

        if (cross > 0.005) {
          ctx.save();
          ctx.globalAlpha = cross;
          ctx.drawImage(plateB, 0, 0, w, h);
          ctx.globalAlpha = cross * clamp01(focusPeak * 1.15);
          ctx.drawImage(softB, 0, 0, w, h);
          ctx.restore();
        }

        // Dreamy aperture bokeh orbs blooming at peak defocus
        if (focusPeak > 0.02) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          for (let i = 0; i < BOKEH_ORBS.length; i++) {
            const orb = BOKEH_ORBS[i];
            const ox = (orb.x + orb.driftX * (t - 0.5)) * w;
            const oy = (orb.y + orb.driftY * (t - 0.5)) * h;
            const rad = orb.r * (0.28 + focusPeak * 0.95);
            const alpha = focusPeak * (0.18 + 0.24 * Math.sin(orb.phase + t * 3.1));

            const bg = ctx.createRadialGradient(ox, oy, rad * 0.1, ox, oy, rad);
            bg.addColorStop(0, `rgba(${orb.hue}, ${alpha * 0.45})`);
            bg.addColorStop(0.76, `rgba(${orb.hue}, ${alpha * 0.72})`);
            bg.addColorStop(0.94, `rgba(${orb.hue}, ${alpha * 1.1})`);
            bg.addColorStop(1, `rgba(${orb.hue}, 0)`);

            ctx.fillStyle = bg;
            drawBokehPolygon(ctx, ox, oy, rad, orb.hex);
            ctx.fill();

            ctx.strokeStyle = `rgba(${orb.hue}, ${alpha * 0.75})`;
            ctx.lineWidth = 1.2;
            drawBokehPolygon(ctx, ox, oy, rad * 0.94, orb.hex);
            ctx.stroke();
          }
          ctx.restore();
        }
      } else if (activeMode === 'luma') {
        // Luminance Matte dissolve with molten golden feather-edge glow
        ctx.drawImage(plateA, 0, 0, w, h);

        const lc = lumaCanvasRef.current;
        const mc = matteCanvasRef.current;
        if (lc && mc) {
          const lctx = lc.getContext('2d');
          const mctx = mc.getContext('2d');
          if (lctx && mctx) {
            const threshold = t * 1.26 - 0.13;
            const feather = 0.095;

            // Build alpha matte image + ember contour glow simultaneously
            const maskImg = lctx.createImageData(LUMA_W, LUMA_H);
            const glowImg = lctx.createImageData(LUMA_W, LUMA_H);
            const md = maskImg.data;
            const gd = glowImg.data;

            for (let i = 0; i < LUMA_FIELD.length; i++) {
              const v = LUMA_FIELD[i];
              const alpha = smoothstep(threshold - feather, threshold + feather, 1 - v);
              const idx = i * 4;
              md[idx] = 255;
              md[idx + 1] = 255;
              md[idx + 2] = 255;
              md[idx + 3] = Math.round(alpha * 255);

              // Glowing ember ribbon tightly hugging the dissolve edge
              const edge = Math.max(0, 1 - Math.abs(1 - v - threshold) / (feather * 1.35));
              const eAlpha = edge * edge * Math.sin(t * Math.PI);
              gd[idx] = 255;
              gd[idx + 1] = Math.round(175 + edge * 70);
              gd[idx + 2] = Math.round(70 + edge * 140);
              gd[idx + 3] = Math.round(eAlpha * 235);
            }

            // Composite Scene B through smooth upscaled matte
            lctx.putImageData(maskImg, 0, 0);
            mctx.clearRect(0, 0, w, h);
            mctx.save();
            mctx.drawImage(plateB, 0, 0, w, h);
            mctx.globalCompositeOperation = 'destination-in';
            mctx.imageSmoothingEnabled = true;
            mctx.drawImage(lc, 0, 0, w, h);
            mctx.restore();
            ctx.drawImage(mc, 0, 0, w, h);

            // Overlay additive ember glow along exact contour
            lctx.putImageData(glowImg, 0, 0);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.drawImage(lc, 0, 0, w, h);
            ctx.restore();
          }
        }
      } else {
        // Ink Wash Bleed: soft organic cloud/ink matte reveal across rice paper texture
        ctx.drawImage(plateA, 0, 0, w, h);

        const mc = matteCanvasRef.current;
        if (mc) {
          const mctx = mc.getContext('2d');
          if (mctx) {
            mctx.clearRect(0, 0, w, h);
            mctx.save();
            mctx.drawImage(plateB, 0, 0, w, h);
            mctx.globalCompositeOperation = 'destination-in';

            const diag = Math.hypot(w, h);
            for (let i = 0; i < WASH_NODES.length; i++) {
              const n = WASH_NODES[i];
              const lt = smoothstep(n.delay, n.delay + 0.56, t);
              if (lt <= 0.002) continue;

              const cx = n.x * w;
              const cy = n.y * h;
              const rad = Math.max(2, n.r * diag * (0.1 + lt * 1.25));

              mctx.save();
              mctx.translate(cx, cy);
              mctx.rotate(n.rot);
              mctx.scale(n.aspect, 1);

              const wg = mctx.createRadialGradient(0, 0, rad * 0.25, 0, 0, rad);
              wg.addColorStop(0, 'rgba(0, 0, 0, 1)');
              wg.addColorStop(0.68, 'rgba(0, 0, 0, 0.92)');
              wg.addColorStop(1, 'rgba(0, 0, 0, 0)');
              mctx.fillStyle = wg;
              mctx.beginPath();
              mctx.arc(0, 0, rad, 0, Math.PI * 2);
              mctx.fill();
              mctx.restore();
            }

            mctx.restore();
            ctx.drawImage(mc, 0, 0, w, h);

            // Delicate sumi-e ink halo bleed ring around expanding wash edges
            const halo = Math.sin(t * Math.PI) * 0.22;
            if (halo > 0.01) {
              ctx.save();
              ctx.strokeStyle = `rgba(18, 26, 28, ${halo})`;
              ctx.lineWidth = 6;
              for (let i = 0; i < 8; i++) {
                const n = WASH_NODES[i * 2];
                const lt = smoothstep(n.delay, n.delay + 0.56, t);
                if (lt <= 0.05 || lt >= 0.95) continue;
                const rad = n.r * Math.hypot(w, h) * (0.1 + lt * 1.15);
                ctx.beginPath();
                ctx.arc(n.x * w, n.y * h, rad * 0.72, 0, Math.PI * 2);
                ctx.stroke();
              }
              ctx.restore();
            }
          }
        }
      }

      // Subtle cinematic letterbox framing bars
      const barH = Math.round(h * 0.055);
      ctx.fillStyle = 'rgba(5, 6, 9, 0.86)';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);

      ctx.restore();
    },
    [ensureBuffers]
  );

  const triggerMorph = useCallback(() => {
    setScenePair((prev) => {
      const next: [number, number] = [prev[1], (prev[1] + 1) % 3];
      scenePairRef.current = next;
      return next;
    });
    progressRef.current = 0;
    setProgress(0);
    playingRef.current = true;
    holdTimerRef.current = 0;
  }, []);

  useEffect(() => {
    renderFrame(progressRef.current);
  }, [mode, scenePair, renderFrame]);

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
        if (playingRef.current) {
          progressRef.current += dt / Math.max(0.3, durationRef.current);
          if (progressRef.current >= 1) {
            progressRef.current = 1;
            playingRef.current = false;
            holdTimerRef.current = 0;
          }
          setProgress(progressRef.current);
          renderFrame(progressRef.current);
        } else if (autoLoopRef.current) {
          holdTimerRef.current += dt;
          if (holdTimerRef.current >= 1.15) {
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

  const handleScrub = (val: number) => {
    playingRef.current = false;
    setAutoLoop(false);
    autoLoopRef.current = false;
    progressRef.current = val;
    setProgress(val);
    renderFrame(val);
  };

  const activeSpec = MORPH_MODES.find((m) => m.id === mode) ?? MORPH_MODES[0];

  return (
    <section ref={sectionRef} id="pvinkmorph" className="section-block pvmorph-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 84 / 90 · 转场与遮罩 · OPTICAL BLUR &amp; LIGHT LEAK
            </div>
            <h2 className="specimen-title">
              胶片漏光、电影抽焦散景与水墨转场{' '}
              <span className="serif-italic">Optical Leak &amp; Bokeh</span>
            </h2>
          </div>
          <p className="specimen-desc">
            面向剧情向情感 PV 的 4 种电影级光学软转场参考：多叶暖调胶片漏光过曝、大光圈抽焦散景呼吸、光羽辉度阈值熔边与宣纸水墨晕染。
          </p>
        </div>

        {/* Mode Selector */}
        <div className="pvmorph-toolbar">
          <div className="pvmorph-mode-group" role="tablist" aria-label="光学软转场模式">
            {MORPH_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={mode === m.id}
                className={`pvmorph-mode-btn ${mode === m.id ? 'active' : ''}`}
                onClick={() => {
                  setMode(m.id);
                  progressRef.current = 0;
                  setProgress(0);
                  playingRef.current = true;
                }}
              >
                {m.id === 'lightleak' && <Sun size={14} />}
                {m.id === 'bokeh' && <Eye size={14} />}
                {m.id === 'luma' && <Sparkles size={14} />}
                {m.id === 'inkwash' && <Feather size={14} />}
                <span>{m.label}</span>
                <span className="pvmorph-mode-tag mono">{m.tag}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Cinema Stage */}
        <div
          ref={stageRef}
          className="pvmorph-stage"
          onClick={triggerMorph}
          role="button"
          tabIndex={0}
          aria-label="点击画面触发电影光学软转场"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              triggerMorph();
            }
          }}
        >
          <canvas ref={canvasRef} className="pvmorph-canvas" />

          <div className="pvmorph-hud-top mono">
            <span className="pvmorph-chip">
              {STORY_SCENES[scenePair[0]]} → {STORY_SCENES[scenePair[1]]}
            </span>
            <span className="pvmorph-chip pvmorph-chip-warm">
              24 FPS · {activeSpec.tag}
            </span>
          </div>

          <div className="pvmorph-hud-bottom mono">
            <span>点击画面触发下一幕转场 · CLICK STAGE TO TRIGGER TRANSITION</span>
            <span>OPTICAL {Math.round(progress * 100)}%</span>
          </div>
        </div>

        {/* Optical Scrub & Duration Console */}
        <div className="pvmorph-console">
          <div className="pvmorph-actions">
            <button
              type="button"
              className="pvmorph-primary-btn tactile-btn"
              onClick={triggerMorph}
            >
              <Sparkles size={15} />
              <span>触发转场 Morph</span>
            </button>

            <button
              type="button"
              className={`pvmorph-toggle-btn tactile-btn ${autoLoop ? 'active' : ''}`}
              onClick={() => setAutoLoop((v) => !v)}
            >
              {autoLoop ? <Pause size={14} /> : <Play size={14} />}
              <span>{autoLoop ? '自动循环中' : '自动循环'}</span>
            </button>
          </div>

          <label className="pvmorph-scrub-box">
            <div className="pvmorph-scrub-head mono">
              <span className="pvmorph-scrub-label">
                <Sliders size={13} />
                光学曲线进度拆解 SCRUB
              </span>
              <span className="pvmorph-scrub-val">
                {Math.round(progress * 100)}% ·{' '}
                {progress < 0.35 ? '前幕渐柔' : progress < 0.68 ? '光学峰值融合' : '新幕凝焦'}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={progress}
              onChange={(e) => handleScrub(parseFloat(e.target.value))}
              className="pvmorph-range"
              aria-label="光学转场进度"
            />
          </label>

          <label className="pvmorph-dur-box mono">
            <Gauge size={13} />
            <span>时长 {duration.toFixed(2)}s</span>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={duration}
              onChange={(e) => setDuration(parseFloat(e.target.value))}
              className="pvmorph-range pvmorph-range-sm"
              aria-label="光学转场时长"
            />
          </label>
        </div>
      </div>
    </section>
  );
}
