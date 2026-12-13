import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Gauge,
  Music,
  Pause,
  Play,
  Radio,
  Sliders,
  Tv,
  Zap,
} from 'lucide-react';
import './PvZzzPopCut.css';

type ZzzMode = 'crt' | 'pop3' | 'film35' | 'glitch';
type ZzzPaletteId = 'zzz' | 'street' | 'electric';

interface ZzzPalette {
  id: ZzzPaletteId;
  label: string;
  primary: string;
  secondary: string;
  ink: string;
  surface: string;
  osd: string;
}

const ZZZ_PALETTES: Record<ZzzPaletteId, ZzzPalette> = {
  zzz: {
    id: 'zzz',
    label: '街头荧光绿黑',
    primary: '#d4ff00',
    secondary: '#ff4d2e',
    ink: '#0b0c10',
    surface: '#161820',
    osd: '#4ade80',
  },
  street: {
    id: 'street',
    label: '波普红白黑',
    primary: '#ff2840',
    secondary: '#f8fafc',
    ink: '#0d0d10',
    surface: '#1a1a1f',
    osd: '#ff4d67',
  },
  electric: {
    id: 'electric',
    label: '电光琥珀青',
    primary: '#f59e0b',
    secondary: '#00e5ff',
    ink: '#090d14',
    surface: '#131b29',
    osd: '#38bdf8',
  },
};

const ZZZ_MODES: ReadonlyArray<{ id: ZzzMode; label: string; tag: string }> = [
  { id: 'crt', label: 'CRT 复古电视切台', tag: 'CRT CHANNEL' },
  { id: 'pop3', label: '波普三色斜冲', tag: '3-LAYER POP' },
  { id: 'film35', label: '35mm 胶片快拉', tag: '35MM WHIP' },
  { id: 'glitch', label: 'RGB 故障撕裂硬切', tag: 'RGB SLICE' },
];

const CHANNELS = [
  { code: 'CH-01', title: 'METRO BEAT // STREET', badge: 'CHANNEL 01' },
  { code: 'CH-02', title: 'TAPE DECK // VHS', badge: 'LIVE FEED' },
  { code: 'CH-03', title: 'SIGNAL TOWER // 132BPM', badge: 'ON AIR' },
] as const;

const BPM = 132;
const BEAT_SEC = 60 / BPM; // ~0.4545s per beat

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutExpo(x: number): number {
  const t = clamp01(x);
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t);
}

function easeInOutQuart(x: number): number {
  const t = clamp01(x);
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

function hash(n: number): number {
  const s = Math.sin(n * 91.3458 + 47.21) * 47453.5453;
  return s - Math.floor(s);
}

const halftonePatternCache = new Map<string, HTMLCanvasElement>();

function drawHalftonePattern(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  spacing = 16
) {
  const key = `${color}|${spacing}`;
  let tile = halftonePatternCache.get(key);
  if (!tile) {
    tile = document.createElement('canvas');
    tile.width = spacing * 2;
    tile.height = spacing * 2;
    const tctx = tile.getContext('2d');
    if (tctx) {
      tctx.fillStyle = color;
      tctx.beginPath();
      tctx.arc(spacing * 0.5, spacing * 0.5, 2.0, 0, Math.PI * 2);
      tctx.arc(spacing * 1.5, spacing * 0.5, 1.5, 0, Math.PI * 2);
      tctx.arc(spacing * 0.5, spacing * 1.5, 1.5, 0, Math.PI * 2);
      tctx.arc(spacing * 1.5, spacing * 1.5, 2.2, 0, Math.PI * 2);
      tctx.fill();
    }
    halftonePatternCache.set(key, tile);
  }
  const pat = ctx.createPattern(tile, 'repeat');
  if (!pat) return;
  ctx.save();
  ctx.fillStyle = pat;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
}

function drawZzzPlate(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  channelIdx: number,
  pal: ZzzPalette
) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  if (channelIdx === 0) {
    // CH-01: Urban street poster + giant cassette deck
    ctx.fillStyle = '#111318';
    ctx.fillRect(0, 0, w, h);

    // Bold diagonal street slash band
    ctx.fillStyle = pal.primary;
    ctx.beginPath();
    ctx.moveTo(w * 0.52, 0);
    ctx.lineTo(w * 0.86, 0);
    ctx.lineTo(w * 0.64, h);
    ctx.lineTo(w * 0.3, h);
    ctx.closePath();
    ctx.fill();

    // Halftone dot overlay inside lower-left
    drawHalftonePattern(ctx, 0, h * 0.45, w * 0.55, h * 0.55, 'rgba(255,255,255,0.08)', 16);

    // Stylized cassette graphic card
    const cx = w * 0.63;
    const cy = h * 0.48;
    const cw = Math.min(w * 0.38, 310);
    const ch = cw * 0.62;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.08);
    ctx.fillStyle = '#090a0e';
    ctx.fillRect(-cw * 0.5, -ch * 0.5, cw, ch);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.strokeRect(-cw * 0.5, -ch * 0.5, cw, ch);

    ctx.fillStyle = pal.secondary;
    ctx.fillRect(-cw * 0.44, -ch * 0.4, cw * 0.88, ch * 0.24);

    // Cassette twin tape reels
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(-cw * 0.2, ch * 0.08, ch * 0.16, 0, Math.PI * 2);
    ctx.arc(cw * 0.2, ch * 0.08, ch * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#090a0e';
    ctx.beginPath();
    ctx.arc(-cw * 0.2, ch * 0.08, ch * 0.07, 0, Math.PI * 2);
    ctx.arc(cw * 0.2, ch * 0.08, ch * 0.07, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Giant street typography
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(h * 0.145)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('SIGNAL', w * 0.06, h * 0.46);
    ctx.fillStyle = pal.secondary;
    ctx.fillRect(w * 0.06, h * 0.52, 168, 28);
    ctx.fillStyle = '#090a0e';
    ctx.font = `800 13px "JetBrains Mono", monospace`;
    ctx.fillText('CH-01 // METRO', w * 0.06 + 10, h * 0.52 + 19);

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = `600 12px "JetBrains Mono", monospace`;
    ctx.fillText('STUDIO DECK · STREET BEAT 132 BPM', w * 0.06, h * 0.84);
  } else if (channelIdx === 1) {
    // CH-02: Tape Deck VHS — Warm Vermilion & Cream Comic Pop
    ctx.fillStyle = '#f4ede1';
    ctx.fillRect(0, 0, w, h);

    // Thick comic halftone stripes
    drawHalftonePattern(ctx, w * 0.48, 0, w * 0.52, h, 'rgba(13,13,16,0.1)', 14);

    // Asymmetric crimson block
    ctx.fillStyle = '#ff3b2f';
    ctx.fillRect(0, 0, w * 0.44, h);

    // Comic starburst polygon right
    const sx = w * 0.72;
    const sy = h * 0.48;
    const outerR = Math.min(w, h) * 0.34;
    const innerR = outerR * 0.62;
    ctx.fillStyle = pal.primary;
    ctx.strokeStyle = '#0c0d10';
    ctx.lineWidth = 4;
    ctx.beginPath();
    const spikes = 14;
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const rad = i % 2 === 0 ? outerR : innerR;
      const px = sx + Math.cos(a) * rad;
      const py = sy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0c0d10';
    ctx.font = `900 ${Math.round(h * 0.085)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VHS', sx, sy - 10);
    ctx.font = `800 13px "JetBrains Mono", monospace`;
    ctx.fillText('PLAY ▶', sx, sy + 24);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // Left bold stamp
    ctx.fillStyle = '#0b0c10';
    ctx.fillRect(w * 0.06, h * 0.16, 134, 28);
    ctx.fillStyle = '#f4ede1';
    ctx.font = `800 12px "JetBrains Mono", monospace`;
    ctx.fillText('CH-02 // LIVE', w * 0.06 + 10, h * 0.16 + 19);

    ctx.fillStyle = '#ffffff';
    ctx.font = `900 ${Math.round(h * 0.12)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('TAPE', w * 0.06, h * 0.56);
    ctx.fillStyle = '#0b0c10';
    ctx.fillText('DECK', w * 0.06, h * 0.72);
  } else {
    // CH-03: Signal Tower Broadcast Test Card
    ctx.fillStyle = '#090f18';
    ctx.fillRect(0, 0, w, h);

    // Top broadcast SMPTE-inspired color bar strip
    const barColors = [pal.primary, '#38bdf8', '#ff4d2e', '#f8fafc', '#f59e0b', '#10b981'];
    const bw = w / barColors.length;
    barColors.forEach((col, i) => {
      ctx.fillStyle = col;
      ctx.fillRect(i * bw, 0, bw + 1, h * 0.11);
    });

    // Concentric broadcast radar rings
    const rx = w * 0.68;
    const ry = h * 0.55;
    for (let r = 1; r <= 4; r++) {
      ctx.strokeStyle = r % 2 === 0 ? pal.primary : 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = r === 2 ? 3 : 1.5;
      ctx.beginPath();
      ctx.arc(rx, ry, r * Math.min(w, h) * 0.085, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Oscilloscope wave
    ctx.strokeStyle = pal.secondary;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 8) {
      const y =
        h * 0.56 +
        Math.sin(x * 0.035) * 28 +
        Math.sin(x * 0.09) * 12;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    ctx.fillStyle = pal.primary;
    ctx.font = `800 12px "JetBrains Mono", monospace`;
    ctx.fillText('CH-03 // BROADCAST SIGNAL TOWER', w * 0.06, h * 0.25);

    ctx.fillStyle = '#f8fafc';
    ctx.font = `900 ${Math.round(h * 0.13)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText('ON AIR', w * 0.06, h * 0.52);

    ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
    ctx.font = `600 12px "JetBrains Mono", monospace`;
    ctx.fillText('SYNC CLOCK 132.0 BPM · CHANNEL READY', w * 0.06, h * 0.84);
  }

  ctx.restore();
}

export function PvZzzPopCut() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [mode, setMode] = useState<ZzzMode>('crt');
  const [paletteId, setPaletteId] = useState<ZzzPaletteId>('zzz');
  const [progress, setProgress] = useState<number>(0.42);
  const [duration, setDuration] = useState<number>(0.55);
  const [bpmAuto, setBpmAuto] = useState<boolean>(true);
  const [beatStep, setBeatStep] = useState<number>(0);
  const [channelPair, setChannelPair] = useState<[number, number]>([0, 1]);

  const inViewRef = useRef<boolean>(true);
  const playingRef = useRef<boolean>(false);
  const bpmAutoRef = useRef<boolean>(true);
  const progressRef = useRef<number>(0.42);
  const durationRef = useRef<number>(0.55);
  const modeRef = useRef<ZzzMode>('crt');
  const paletteRef = useRef<ZzzPalette>(ZZZ_PALETTES.zzz);
  const channelPairRef = useRef<[number, number]>([0, 1]);
  const beatAccumRef = useRef<number>(0);
  const beatCounterRef = useRef<number>(0);
  const noiseCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const platesRef = useRef<HTMLCanvasElement[]>([]);
  const plateMetaRef = useRef<{ w: number; h: number; palette: ZzzPaletteId }>({
    w: 0,
    h: 0,
    palette: 'zzz',
  });

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    paletteRef.current = ZZZ_PALETTES[paletteId];
  }, [paletteId]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    bpmAutoRef.current = bpmAuto;
  }, [bpmAuto]);

  const ensurePlates = useCallback((w: number, h: number, pal: ZzzPalette) => {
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
      if (cctx) drawZzzPlate(cctx, w, h, i, pal);
      list.push(c);
    }
    platesRef.current = list;
    plateMetaRef.current = { w, h, palette: pal.id };

    // Low-res reusable CRT static noise buffer (fast crisp pixel snow)
    const nc = document.createElement('canvas');
    nc.width = 160;
    nc.height = 96;
    noiseCanvasRef.current = nc;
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
      const [fromIdx, toIdx] = channelPairRef.current;
      const plateA = platesRef.current[fromIdx];
      const plateB = platesRef.current[toIdx];
      if (!plateA || !plateB) return;

      const t = clamp01(rawT);
      const activeMode = modeRef.current;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (activeMode === 'crt') {
        // 0..0.24: CRT horizontal beam collapse
        // 0.24..0.54: Static snow burst + rolling sync hum bar
        // 0.54..1.0: CRT snap-in onto next channel + RGB aberration + green OSD
        ctx.fillStyle = '#050608';
        ctx.fillRect(0, 0, w, h);

        if (t < 0.24) {
          const ct = clamp01(t / 0.24);
          const scaleY = Math.max(0.015, 1 - easeInOutQuart(ct));
          const scaleX = ct > 0.72 ? 1 - ((ct - 0.72) / 0.28) * 0.72 : 1 + ct * 0.08;
          ctx.save();
          ctx.translate(w * 0.5, h * 0.5);
          ctx.scale(scaleX, scaleY);
          ctx.drawImage(plateA, -w * 0.5, -h * 0.5, w, h);
          ctx.restore();

          // Bright white horizontal collapse beam
          ctx.fillStyle = `rgba(255, 255, 255, ${ct * 0.95})`;
          ctx.fillRect(w * 0.5 * (1 - scaleX), h * 0.5 - 2.5, w * scaleX, 5);
        } else if (t < 0.54) {
          const nt = (t - 0.24) / 0.3;
          const nc = noiseCanvasRef.current;
          if (nc) {
            const nctx = nc.getContext('2d');
            if (nctx) {
              const img = nctx.createImageData(nc.width, nc.height);
              const data = img.data;
              let seed = ((Math.floor(t * 240) + 1) * 1664525 + 1013904223) >>> 0;
              for (let i = 0; i < data.length; i += 4) {
                seed = (seed * 1664525 + 1013904223) >>> 0;
                const v = (seed >>> 24) > 115 ? 215 + ((seed >>> 18) & 31) : 18;
                data[i] = v;
                data[i + 1] = v;
                data[i + 2] = v;
                data[i + 3] = 255;
              }
              nctx.putImageData(img, 0, 0);
              ctx.imageSmoothingEnabled = false;
              ctx.drawImage(nc, 0, 0, w, h);
              ctx.imageSmoothingEnabled = true;
            }
          }

          // Rolling VHS tracking bar
          const rollY = ((nt * 1.6) % 1) * h;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.34)';
          ctx.fillRect(0, rollY, w, 24);
          ctx.fillStyle = pal.osd;
          ctx.font = `700 18px "JetBrains Mono", monospace`;
          ctx.fillText('NO SIGNAL // TUNING...', w * 0.06, h * 0.18);
        } else {
          const ot = clamp01((t - 0.54) / 0.46);
          const openY = easeOutExpo(Math.min(1, ot * 1.45));
          const aberr = (1 - easeOutExpo(ot)) * 18;

          ctx.save();
          ctx.translate(w * 0.5, h * 0.5);
          ctx.scale(1, Math.max(0.02, openY));

          // Base plate B
          ctx.drawImage(plateB, -w * 0.5, -h * 0.5, w, h);

          // RGB split aberration edges on snap-in
          if (aberr > 0.6) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.42 * (1 - ot);
            ctx.drawImage(plateB, -w * 0.5 - aberr, -h * 0.5, w, h);
            ctx.drawImage(plateB, -w * 0.5 + aberr, -h * 0.5, w, h);
          }
          ctx.restore();

          // CRT scanlines overlay
          ctx.fillStyle = 'rgba(0, 0, 0, 0.24)';
          for (let sy = 0; sy < h; sy += 4) {
            ctx.fillRect(0, sy, w, 1.5);
          }

          // Crisp phosphor green TV OSD
          const chInfo = CHANNELS[toIdx];
          ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
          ctx.fillRect(w - 196, 18, 174, 34);
          ctx.fillStyle = pal.osd;
          ctx.font = `800 15px "JetBrains Mono", monospace`;
          ctx.fillText(`${chInfo.code} // LIVE`, w - 184, 40);
        }
      } else if (activeMode === 'pop3') {
        // 3-layer staggered neon-lime / vermilion / obsidian skewed parallelogram sweeps + comic halftone + stamp
        ctx.drawImage(t >= 0.5 ? plateB : plateA, 0, 0, w, h);

        const skew = w * 0.26;
        const layers = [
          { color: pal.primary, delay: 0, width: w * 1.15, halftone: 'rgba(11,12,16,0.22)' },
          { color: pal.secondary, delay: 0.08, width: w * 1.05, halftone: 'rgba(255,255,255,0.22)' },
          { color: pal.ink, delay: 0.16, width: w * 0.96, halftone: 'rgba(255,255,255,0.1)' },
        ];

        layers.forEach((layer) => {
          const lt = clamp01((t - layer.delay) / (1 - 0.18));
          if (lt <= 0 || lt >= 1) return;
          const eased = easeInOutQuart(lt);
          const xStart = -layer.width - skew + eased * (w + layer.width + skew * 2);

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(xStart + skew, 0);
          ctx.lineTo(xStart + layer.width + skew, 0);
          ctx.lineTo(xStart + layer.width, h);
          ctx.lineTo(xStart, h);
          ctx.closePath();
          ctx.fillStyle = layer.color;
          ctx.fill();
          ctx.clip();

          drawHalftonePattern(ctx, xStart, 0, layer.width + skew, h, layer.halftone, 18);
          ctx.restore();
        });

        // Bold pop-art graphic stamp at mid-transition peak
        if (t > 0.34 && t < 0.7) {
          const st = Math.sin(((t - 0.34) / 0.36) * Math.PI);
          ctx.save();
          ctx.translate(w * 0.5, h * 0.5);
          ctx.rotate(-0.11);
          const sc = 0.72 + st * 0.36;
          ctx.scale(sc, sc);

          ctx.fillStyle = pal.primary;
          ctx.strokeStyle = '#090a0d';
          ctx.lineWidth = 5;
          ctx.fillRect(-146, -42, 292, 84);
          ctx.strokeRect(-146, -42, 292, 84);

          ctx.fillStyle = '#090a0d';
          ctx.font = `900 40px "Plus Jakarta Sans", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('NEXT >>', 0, 2);
          ctx.restore();
        }
      } else if (activeMode === 'film35') {
        // 35mm vertical filmstrip whip-scroll with sprocket holes, frame counters & motion blur
        const eased = easeInOutQuart(t);
        const speed = Math.sin(t * Math.PI);
        const frameGap = 36;
        const railW = 46;
        const innerW = w - railW * 2;
        const totalTravel = h + frameGap;
        const offsetY = eased * totalTravel;

        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, w, h);

        // Draw scrolling Scene A & Scene B frames inside film track
        const drawFilmFrame = (plate: HTMLCanvasElement, fy: number) => {
          ctx.drawImage(plate, railW, fy, innerW, h);
          // Vertical motion-blur ghost streaks during high velocity
          if (speed > 0.14) {
            ctx.save();
            ctx.globalAlpha = speed * 0.32;
            ctx.drawImage(plate, railW, fy - speed * 32, innerW, h);
            ctx.drawImage(plate, railW, fy + speed * 32, innerW, h);
            ctx.restore();
          }
        };

        drawFilmFrame(plateA, -offsetY);
        drawFilmFrame(plateB, totalTravel - offsetY);

        // Thick black frame divider bar between 35mm frames
        const dividerY = h - offsetY;
        ctx.fillStyle = '#08080a';
        ctx.fillRect(0, dividerY, w, frameGap);
        ctx.fillStyle = pal.primary;
        ctx.font = `700 11px "JetBrains Mono", monospace`;
        ctx.fillText(
          `KODAK 5219 // 35A → 36A · FRAME ${String(Math.round(t * 24)).padStart(2, '0')}`,
          railW + 14,
          dividerY + 22
        );

        // Left & right sprocket perforation rails scrolling seamlessly
        const holeSpacing = 34;
        const holeShift = offsetY % holeSpacing;
        ctx.fillStyle = '#0a0b0e';
        ctx.fillRect(0, 0, railW, h);
        ctx.fillRect(w - railW, 0, railW, h);

        ctx.fillStyle = '#e2e8f0';
        for (let y = -holeSpacing; y < h + holeSpacing; y += holeSpacing) {
          const py = y - holeShift;
          ctx.fillRect(12, py, 20, 14);
          ctx.fillRect(w - 32, py, 20, 14);
        }

        // Yellow film edge numbers
        ctx.fillStyle = pal.primary;
        ctx.font = `700 10px "JetBrains Mono", monospace`;
        ctx.fillText('35A', 12, 22);
        ctx.fillText('36A', w - 34, h - 14);
      } else {
        // RGB glitch slice displacement hard cut
        const slices = 18;
        const sliceH = h / slices;
        const chaos = Math.sin(t * Math.PI);
        const stepSeed = Math.floor(t * 28);

        ctx.fillStyle = '#08090c';
        ctx.fillRect(0, 0, w, h);

        for (let i = 0; i < slices; i++) {
          const y = i * sliceH;
          const rnd = hash(i * 19.7 + stepSeed * 3.1);
          const useB = t > 0.52 ? true : t > 0.28 && rnd < (t - 0.25) * 1.45;
          const src = useB ? plateB : plateA;

          const maxShift = chaos * w * 0.22;
          const dx = (hash(i * 41.3 + stepSeed * 7.7) - 0.5) * 2 * maxShift;

          // Base slice
          ctx.drawImage(src, 0, y, w, sliceH + 0.8, dx, y, w, sliceH + 0.8);

          // Chromatic RGB split corruption blocks on active tear slices
          if (chaos > 0.18 && rnd > 0.58) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.55 * chaos;
            ctx.fillStyle = i % 2 === 0 ? pal.primary : pal.secondary;
            ctx.fillRect(dx + (i % 2 === 0 ? 12 : -14), y, w * (0.2 + rnd * 0.4), sliceH * 0.55);
            ctx.restore();
          }
        }

        // Harsh horizontal sync tear line
        if (chaos > 0.25) {
          const tearY = hash(stepSeed * 13.7) * h;
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, tearY, w, 3);
        }
      }

      ctx.restore();
    },
    [ensurePlates]
  );

  const fireCut = useCallback(() => {
    inViewRef.current = true;
    const prev = channelPairRef.current;
    const next: [number, number] = [prev[1], (prev[1] + 1) % 3];
    channelPairRef.current = next;
    setChannelPair(next);
    progressRef.current = 0;
    setProgress(0);
    playingRef.current = true;
    beatAccumRef.current = 0;
    renderFrame(0);
  }, [renderFrame]);

  useEffect(() => {
    renderFrame(progressRef.current);
  }, [mode, paletteId, channelPair, renderFrame]);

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

    let alive = true;
    let rafId = 0;
    let lastTime = performance.now();
    let lastUiSync = 0;
    playingRef.current = true;

    const tick = (now: number) => {
      if (!alive) return;
      rafId = requestAnimationFrame(tick);

      const dt = Math.max(0.001, Math.min(0.05, (now - lastTime) / 1000));
      lastTime = now;

      if (inViewRef.current || playingRef.current) {
        if (playingRef.current) {
          progressRef.current += dt / Math.max(0.2, durationRef.current);
          if (progressRef.current >= 1) {
            progressRef.current = 1;
            playingRef.current = false;
            setProgress(1);
          } else if (now - lastUiSync > 45) {
            lastUiSync = now;
            setProgress(progressRef.current);
          }
          renderFrame(progressRef.current);
        }

        // Strict 132 BPM clock: fires channel cut every 4 beats (~1.818s)
        if (bpmAutoRef.current && inViewRef.current) {
          beatAccumRef.current += dt;
          if (beatAccumRef.current >= BEAT_SEC) {
            beatAccumRef.current -= BEAT_SEC;
            beatCounterRef.current = (beatCounterRef.current + 1) % 4;
            setBeatStep(beatCounterRef.current);

            if (beatCounterRef.current === 0) {
              const prev = channelPairRef.current;
              const next: [number, number] = [prev[1], (prev[1] + 1) % 3];
              channelPairRef.current = next;
              setChannelPair(next);
              progressRef.current = 0;
              setProgress(0);
              playingRef.current = true;
            }
          }
        }
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
    };
  }, [renderFrame]);

  const handleScrub = (val: number) => {
    playingRef.current = false;
    setBpmAuto(false);
    bpmAutoRef.current = false;
    progressRef.current = val;
    setProgress(val);
    renderFrame(val);
  };

  const activePal = ZZZ_PALETTES[paletteId];

  return (
    <section
      ref={sectionRef}
      id="pvzzzcut"
      className="section-block pvzzz-section"
      style={
        {
          '--pvzzz-primary': activePal.primary,
          '--pvzzz-secondary': activePal.secondary,
        } as React.CSSProperties
      }
    >
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 83 / 90 · 转场与遮罩 · POP &amp; CRT CHANNEL CUT
            </div>
            <h2 className="specimen-title">
              街头波普色块快切与 CRT 电视切台转场{' '}
              <span className="serif-italic">Pop &amp; CRT Cut</span>
            </h2>
          </div>
          <p className="specimen-desc">
            致敬潮流街头与复古电视媒体的高节奏 PV 转场参考：CRT 扫描束塌缩雪花切台、三层网点斜冲、35mm 胶片快拉与 RGB 故障撕裂，内置 132 BPM 卡点节拍器。
          </p>
        </div>

        {/* Mode & Palette Bar */}
        <div className="pvzzz-toolbar">
          <div className="pvzzz-mode-group" role="tablist" aria-label="波普转场模式">
            {ZZZ_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={mode === m.id}
                className={`pvzzz-mode-btn ${mode === m.id ? 'active' : ''}`}
                onClick={() => {
                  inViewRef.current = true;
                  modeRef.current = m.id;
                  setMode(m.id);
                  progressRef.current = 0;
                  setProgress(0);
                  playingRef.current = true;
                }}
              >
                <span>{m.label}</span>
                <span className="pvzzz-mode-tag mono">{m.tag}</span>
              </button>
            ))}
          </div>

          <div className="pvzzz-palette-group">
            {(Object.keys(ZZZ_PALETTES) as ZzzPaletteId[]).map((pid) => {
              const p = ZZZ_PALETTES[pid];
              return (
                <button
                  key={pid}
                  type="button"
                  className={`pvzzz-pal-btn ${paletteId === pid ? 'active' : ''}`}
                  onClick={() => setPaletteId(pid)}
                >
                  <span
                    className="pvzzz-swatch"
                    style={{
                      background: `linear-gradient(135deg, ${p.primary} 50%, ${p.secondary} 50%)`,
                    }}
                  />
                  <span>{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Broadcast Stage */}
        <div
          ref={stageRef}
          className="pvzzz-stage"
          onClick={fireCut}
          role="button"
          tabIndex={0}
          aria-label="点击画面切换电视频道"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fireCut();
            }
          }}
        >
          <canvas ref={canvasRef} className="pvzzz-canvas" />

          <div className="pvzzz-hud-top">
            <span className="pvzzz-chip mono">
              <Tv size={13} />
              <span>
                {CHANNELS[channelPair[0]].code} → {CHANNELS[channelPair[1]].code} ·{' '}
                {CHANNELS[channelPair[1]].badge}
              </span>
            </span>

            <div className="pvzzz-beat-bar mono">
              <Radio size={13} />
              <span>{BPM} BPM</span>
              <div className="pvzzz-beat-dots" aria-hidden="true">
                {[0, 1, 2, 3].map((b) => (
                  <span
                    key={b}
                    className={`pvzzz-beat-dot ${bpmAuto && beatStep === b ? 'lit' : ''}`}
                  />
                ))}
              </div>
            </div>
          </div>

          <div className="pvzzz-hud-bottom mono">
            <span>点击舞台即刻切台 · CLICK STAGE TO FIRE CHANNEL CUT</span>
            <span>SCRUB {Math.round(progress * 100)}%</span>
          </div>
        </div>

        {/* Controls Console */}
        <div className="pvzzz-console">
          <div className="pvzzz-actions">
            <button
              type="button"
              className="pvzzz-primary-btn tactile-btn"
              onClick={fireCut}
            >
              <Zap size={15} />
              <span>立即切台 Cut</span>
            </button>

            <button
              type="button"
              className={`pvzzz-bpm-btn tactile-btn ${bpmAuto ? 'active' : ''}`}
              onClick={() => {
                setBpmAuto((v) => {
                  const next = !v;
                  beatAccumRef.current = 0;
                  return next;
                });
              }}
            >
              {bpmAuto ? <Pause size={14} /> : <Play size={14} />}
              <Music size={13} />
              <span>自动卡点切台 (132 BPM)</span>
            </button>
          </div>

          <label className="pvzzz-scrub-box">
            <div className="pvzzz-scrub-head mono">
              <span className="pvzzz-scrub-label">
                <Sliders size={13} />
                逐帧检视 FRAME SCRUB
              </span>
              <span className="pvzzz-scrub-val">
                {Math.round(progress * 100)}% · F{String(Math.round(progress * 24)).padStart(2, '0')}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.002}
              value={progress}
              onChange={(e) => handleScrub(parseFloat(e.target.value))}
              className="pvzzz-range"
              aria-label="切台转场进度"
            />
          </label>

          <label className="pvzzz-dur-box mono">
            <Gauge size={13} />
            <span>速度 {duration.toFixed(2)}s</span>
            <input
              type="range"
              min={0.25}
              max={1.2}
              step={0.05}
              value={duration}
              onChange={(e) => setDuration(parseFloat(e.target.value))}
              className="pvzzz-range pvzzz-range-sm"
              aria-label="切台速度"
            />
          </label>
        </div>
      </div>
    </section>
  );
}
