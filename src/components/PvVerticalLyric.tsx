import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import {
  Feather,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sun,
  Zap,
} from 'lucide-react';
import './PvVerticalLyric.css';

type RevealMode = 'slash' | 'bloom' | 'stagger';
type MoodId = 'sakura' | 'dusk' | 'paper';

interface VerseItem {
  lines: string[];
  sub: string;
  tag: string;
}

interface VerseSet {
  id: string;
  name: string;
  trackCode: string;
  sealChar: string;
  verses: VerseItem[];
}

interface BokehOrb {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  depth: number;
  phase: number;
  hueIndex: number;
  ring: boolean;
}

interface DustMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  speed: number;
}

interface SlashSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

interface SlashState {
  active: boolean;
  progress: number;
  intensity: number;
}

const VERSE_SETS: VerseSet[] = [
  {
    id: 'midnight-fm',
    name: '深夜电台',
    trackCode: 'TRACK 04 // 深夜电台',
    sealChar: '詩',
    verses: [
      {
        lines: ['星屑落入未眠的海', '我们在光影缝隙重逢'],
        sub: 'Stardust falls into the sleepless sea',
        tag: '第一幕 · 序',
      },
      {
        lines: ['霓虹折断了黄昏的信', '晚风把名字写进云端'],
        sub: 'Neon folds the dusk letter into wind',
        tag: '第二幕 · 潮',
      },
      {
        lines: ['如果黎明来得太迟', '就以微光斩开长夜'],
        sub: 'Should dawn be late, cleave the night',
        tag: '第三幕 · 晓',
      },
    ],
  },
  {
    id: 'sakura-drift',
    name: '樱吹雪纪行',
    trackCode: 'TRACK 07 // 樱吹雪纪行',
    sealChar: '桜',
    verses: [
      {
        lines: ['四月电车穿过薄雾', '樱瓣停在指尖微颤'],
        sub: 'April tram glides through pale mist',
        tag: '第一幕 · 雾',
      },
      {
        lines: ['旧胶片留住那一瞬', '光斑散落整条坂道'],
        sub: 'Vintage film keeps the sunlit slope',
        tag: '第二幕 · 坂',
      },
      {
        lines: ['未寄出的白色信笺', '随春潮漂向远方'],
        sub: 'Unsent white letters drift with spring',
        tag: '第三幕 · 远',
      },
    ],
  },
  {
    id: 'summer-finale',
    name: '夏末烟火',
    trackCode: 'TRACK 11 // 夏末烟火',
    sealChar: '夏',
    verses: [
      {
        lines: ['汽水气泡升向银河', '蝉鸣停在最后半拍'],
        sub: 'Soda sparks rise toward the Milky Way',
        tag: '第一幕 · 夏',
      },
      {
        lines: ['焰火照亮侧脸轮廓', '世界只剩心跳回声'],
        sub: 'Fireworks trace the silhouette in bloom',
        tag: '第二幕 · 焰',
      },
      {
        lines: ['记忆化作金色微尘', '在快门声里永恒'],
        sub: 'Memories turn to golden dust forever',
        tag: '第三幕 · 尘',
      },
    ],
  },
];

const MOOD_PALETTES: Record<
  MoodId,
  {
    label: string;
    bgTop: string;
    bgMid: string;
    bgBottom: string;
    leakA: string;
    leakB: string;
    bokehColors: string[];
    dustColor: string;
    slashCore: string;
    slashGlow: string;
    slashSecondary: string;
    grainAlpha: number;
    isLight: boolean;
  }
> = {
  sakura: {
    label: '深夜樱蓝',
    bgTop: '#070d1c',
    bgMid: '#0f1830',
    bgBottom: '#161b30',
    leakA: 'rgba(255, 168, 198, 0.16)',
    leakB: 'rgba(110, 178, 255, 0.14)',
    bokehColors: [
      'rgba(255, 186, 208, 0.36)',
      'rgba(255, 224, 176, 0.28)',
      'rgba(146, 206, 255, 0.26)',
      'rgba(255, 146, 176, 0.24)',
    ],
    dustColor: 'rgba(255, 232, 206, 0.72)',
    slashCore: 'rgba(255, 252, 254, 0.96)',
    slashGlow: 'rgba(255, 176, 208, 0.62)',
    slashSecondary: 'rgba(154, 214, 255, 0.55)',
    grainAlpha: 0.045,
    isLight: false,
  },
  dusk: {
    label: '黄昏绯金',
    bgTop: '#0d090b',
    bgMid: '#1b1012',
    bgBottom: '#261410',
    leakA: 'rgba(255, 107, 66, 0.22)',
    leakB: 'rgba(245, 158, 11, 0.16)',
    bokehColors: [
      'rgba(255, 128, 78, 0.34)',
      'rgba(245, 176, 65, 0.3)',
      'rgba(255, 220, 170, 0.26)',
      'rgba(255, 91, 55, 0.22)',
    ],
    dustColor: 'rgba(255, 216, 152, 0.78)',
    slashCore: 'rgba(255, 248, 232, 0.96)',
    slashGlow: 'rgba(255, 130, 74, 0.68)',
    slashSecondary: 'rgba(245, 182, 66, 0.54)',
    grainAlpha: 0.05,
    isLight: false,
  },
  paper: {
    label: '月白宣纸',
    bgTop: '#f5f1e8',
    bgMid: '#eee7da',
    bgBottom: '#e5dccb',
    leakA: 'rgba(218, 156, 84, 0.16)',
    leakB: 'rgba(196, 86, 68, 0.09)',
    bokehColors: [
      'rgba(216, 162, 92, 0.22)',
      'rgba(196, 86, 68, 0.14)',
      'rgba(130, 154, 178, 0.16)',
      'rgba(255, 252, 244, 0.55)',
    ],
    dustColor: 'rgba(166, 118, 56, 0.45)',
    slashCore: 'rgba(255, 253, 248, 0.94)',
    slashGlow: 'rgba(214, 136, 72, 0.46)',
    slashSecondary: 'rgba(200, 62, 43, 0.32)',
    grainAlpha: 0.04,
    isLight: true,
  },
};

const VERSE_DURATION_MS = 5200;

function createGrainCanvas(): HTMLCanvasElement {
  const tile = document.createElement('canvas');
  tile.width = 128;
  tile.height = 128;
  const gctx = tile.getContext('2d');
  if (!gctx) return tile;
  const img = gctx.createImageData(128, 128);
  const data = img.data;
  for (let i = 0; i < data.length; i += 4) {
    const v = Math.floor(Math.random() * 255);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  gctx.putImageData(img, 0, 0);
  return tile;
}

function seedBokeh(count: number, w: number, h: number): BokehOrb[] {
  const orbs: BokehOrb[] = [];
  for (let i = 0; i < count; i += 1) {
    const depth = 0.3 + Math.random() * 0.9;
    orbs.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: (14 + Math.random() * 44) * depth,
      vx: (Math.random() - 0.5) * 10 * depth,
      vy: -(4 + Math.random() * 14) * depth,
      depth,
      phase: Math.random() * Math.PI * 2,
      hueIndex: i % 4,
      ring: Math.random() > 0.58,
    });
  }
  return orbs;
}

function seedDust(count: number, w: number, h: number): DustMote[] {
  const motes: DustMote[] = [];
  for (let i = 0; i < count; i += 1) {
    motes.push({
      x: Math.random() * w,
      y: Math.random() * h,
      r: 0.8 + Math.random() * 1.9,
      vx: (Math.random() - 0.45) * 14,
      vy: -(6 + Math.random() * 16),
      phase: Math.random() * Math.PI * 2,
      speed: 1.2 + Math.random() * 2.2,
    });
  }
  return motes;
}

export function PvVerticalLyric() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeFillRef = useRef<HTMLDivElement | null>(null);
  const inViewRef = useRef<boolean>(true);

  const [setIndex, setSetIndex] = useState<number>(0);
  const [verseIndex, setVerseIndex] = useState<number>(0);
  const [revealMode, setRevealMode] = useState<RevealMode>('slash');
  const [mood, setMood] = useState<MoodId>('sakura');
  const [autoPlay, setAutoPlay] = useState<boolean>(true);
  const [bokehDensity, setBokehDensity] = useState<number>(68);
  const [customInput, setCustomInput] = useState<string>('');
  const [animKey, setAnimKey] = useState<number>(0);

  const moodRef = useRef<MoodId>(mood);
  const revealModeRef = useRef<RevealMode>(revealMode);
  const densityRef = useRef<number>(bokehDensity);
  const autoPlayRef = useRef<boolean>(autoPlay);
  const customActiveRef = useRef<boolean>(false);

  const slashRef = useRef<SlashState>({ active: true, progress: 0, intensity: 1 });
  const sparksRef = useRef<SlashSpark[]>([]);
  const pointerRef = useRef<{ x: number; y: number; tx: number; ty: number }>({
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
  });
  const verseElapsedRef = useRef<number>(0);

  moodRef.current = mood;
  revealModeRef.current = revealMode;
  densityRef.current = bokehDensity;
  autoPlayRef.current = autoPlay;

  const currentSet = VERSE_SETS[setIndex];

  const customColumns = useMemo(() => {
    const trimmed = customInput.trim();
    if (!trimmed) return null;
    const parts = trimmed
      .split('/')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return parts.length > 0 ? parts.slice(0, 4) : null;
  }, [customInput]);

  customActiveRef.current = Boolean(customColumns);

  const activeVerse: VerseItem = useMemo(() => {
    if (customColumns) {
      return {
        lines: customColumns,
        sub: 'Custom Poetic Vertical Edition',
        tag: '自定 · 诗行',
      };
    }
    return currentSet.verses[verseIndex % currentSet.verses.length];
  }, [customColumns, currentSet, verseIndex]);

  const triggerSlash = useCallback((intensity = 1) => {
    slashRef.current = {
      active: true,
      progress: 0,
      intensity,
    };
    verseElapsedRef.current = 0;
  }, []);

  const replayTransition = useCallback(() => {
    setAnimKey((k) => k + 1);
    triggerSlash(revealModeRef.current === 'slash' ? 1.15 : 0.65);
  }, [triggerSlash]);

  const advanceVerse = useCallback(() => {
    if (customActiveRef.current) {
      setAnimKey((k) => k + 1);
      triggerSlash(revealModeRef.current === 'slash' ? 1.15 : 0.65);
      return;
    }
    setVerseIndex((prev) => (prev + 1) % VERSE_SETS[setIndex].verses.length);
    setAnimKey((k) => k + 1);
    triggerSlash(revealModeRef.current === 'slash' ? 1.15 : 0.65);
  }, [setIndex, triggerSlash]);

  const advanceRef = useRef(advanceVerse);
  advanceRef.current = advanceVerse;

  const handleSelectSet = (idx: number) => {
    setCustomInput('');
    setSetIndex(idx);
    setVerseIndex(0);
    setAnimKey((k) => k + 1);
    triggerSlash(1.1);
  };

  const handleSelectReveal = (mode: RevealMode) => {
    setRevealMode(mode);
    setAnimKey((k) => k + 1);
    triggerSlash(mode === 'slash' ? 1.2 : 0.6);
  };

  const handleSelectVerseDot = (idx: number) => {
    setCustomInput('');
    setVerseIndex(idx);
    setAnimKey((k) => k + 1);
    triggerSlash(revealMode === 'slash' ? 1.15 : 0.65);
  };

  const handleStagePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    pointerRef.current.tx = nx;
    pointerRef.current.ty = ny;
  };

  const handleStagePointerLeave = () => {
    pointerRef.current.tx = 0;
    pointerRef.current.ty = 0;
  };

  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grainTile = createGrainCanvas();
    let width = 960;
    let height = 520;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    let bokehOrbs: BokehOrb[] = [];
    let dustMotes: DustMote[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(320, Math.round(rect.width));
      height = Math.max(300, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (bokehOrbs.length === 0) {
        bokehOrbs = seedBokeh(42, width, height);
        dustMotes = seedDust(70, width, height);
      }
    };

    resize();

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsedTotal = 0;
    let frameCount = 0;

    const drawFrame = (now: number) => {
      if (!inViewRef.current) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsedTotal += dt;
      frameCount += 1;

      // Auto-play MV verse cycle
      if (autoPlayRef.current && !customActiveRef.current) {
        verseElapsedRef.current += dt * 1000;
        const ratio = Math.min(1, verseElapsedRef.current / VERSE_DURATION_MS);
        if (activeFillRef.current) {
          activeFillRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
        }
        if (verseElapsedRef.current >= VERSE_DURATION_MS) {
          verseElapsedRef.current = 0;
          advanceRef.current();
        }
      } else if (activeFillRef.current) {
        activeFillRef.current.style.transform = 'scaleX(1)';
      }

      // Smooth pointer parallax
      pointerRef.current.x += (pointerRef.current.tx - pointerRef.current.x) * Math.min(1, dt * 4.5);
      pointerRef.current.y += (pointerRef.current.ty - pointerRef.current.y) * Math.min(1, dt * 4.5);

      const palette = MOOD_PALETTES[moodRef.current];

      // 1. Atmospheric gradient background
      const bgGrad = ctx.createLinearGradient(0, 0, width * 0.85, height);
      bgGrad.addColorStop(0, palette.bgTop);
      bgGrad.addColorStop(0.54, palette.bgMid);
      bgGrad.addColorStop(1, palette.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Soft volumetric ambient light leaks
      const leak1X = width * 0.78 + Math.sin(elapsedTotal * 0.35) * 32 - pointerRef.current.x * 24;
      const leak1Y = height * 0.22 + Math.cos(elapsedTotal * 0.28) * 20 - pointerRef.current.y * 16;
      const leakGrad1 = ctx.createRadialGradient(leak1X, leak1Y, 10, leak1X, leak1Y, width * 0.54);
      leakGrad1.addColorStop(0, palette.leakA);
      leakGrad1.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = leakGrad1;
      ctx.fillRect(0, 0, width, height);

      const leak2X = width * 0.18 + Math.cos(elapsedTotal * 0.24) * 26 + pointerRef.current.x * 18;
      const leak2Y = height * 0.82 + Math.sin(elapsedTotal * 0.31) * 24 + pointerRef.current.y * 14;
      const leakGrad2 = ctx.createRadialGradient(leak2X, leak2Y, 10, leak2X, leak2Y, width * 0.48);
      leakGrad2.addColorStop(0, palette.leakB);
      leakGrad2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = leakGrad2;
      ctx.fillRect(0, 0, width, height);

      // 3. Drifting bokeh light orbs
      const activeBokehCount = Math.max(8, Math.round((densityRef.current / 100) * bokehOrbs.length));
      ctx.save();
      ctx.globalCompositeOperation = palette.isLight ? 'source-over' : 'screen';

      for (let i = 0; i < activeBokehCount; i += 1) {
        const orb = bokehOrbs[i];
        orb.x += (orb.vx + Math.sin(elapsedTotal * 0.55 + orb.phase) * 5) * dt;
        orb.y += orb.vy * dt;

        if (orb.y < -orb.r * 1.6) {
          orb.y = height + orb.r * 1.4;
          orb.x = Math.random() * width;
        }
        if (orb.x < -orb.r * 1.6) orb.x = width + orb.r * 1.4;
        if (orb.x > width + orb.r * 1.6) orb.x = -orb.r * 1.4;

        const px = orb.x - pointerRef.current.x * 26 * orb.depth;
        const py = orb.y - pointerRef.current.y * 18 * orb.depth;
        const pulse = 0.72 + 0.28 * Math.sin(elapsedTotal * 0.9 + orb.phase);
        const color = palette.bokehColors[orb.hueIndex % palette.bokehColors.length];

        const grad = ctx.createRadialGradient(px, py, orb.r * 0.08, px, py, orb.r);
        if (orb.ring) {
          grad.addColorStop(0, 'rgba(255,255,255,0)');
          grad.addColorStop(0.65, color);
          grad.addColorStop(0.88, color);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
        } else {
          grad.addColorStop(0, color);
          grad.addColorStop(0.55, color);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
        }

        ctx.globalAlpha = pulse;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px, py, orb.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Shimmering golden dust motes
      const activeDustCount = Math.max(14, Math.round((densityRef.current / 100) * dustMotes.length));
      ctx.fillStyle = palette.dustColor;
      for (let i = 0; i < activeDustCount; i += 1) {
        const m = dustMotes[i];
        m.x += (m.vx + Math.cos(elapsedTotal * 0.8 + m.phase) * 8) * dt;
        m.y += m.vy * dt;

        if (m.y < -8) {
          m.y = height + 8;
          m.x = Math.random() * width;
        }
        if (m.x < -8) m.x = width + 8;
        if (m.x > width + 8) m.x = -8;

        const twinkle = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(elapsedTotal * m.speed + m.phase), 2);
        ctx.globalAlpha = twinkle * 0.82;
        ctx.beginPath();
        ctx.arc(
          m.x - pointerRef.current.x * 10,
          m.y - pointerRef.current.y * 8,
          m.r,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.restore();

      // 5. Diagonal Luminous Light-Slash Beam (斜向光斩)
      const slash = slashRef.current;
      if (slash.active) {
        slash.progress += dt * 1.48;
        if (slash.progress >= 1.15) {
          slash.active = false;
        } else {
          const p = Math.min(1, slash.progress);
          const eased = 1 - Math.pow(1 - p, 3);
          const fade = slash.progress < 0.14
            ? slash.progress / 0.14
            : Math.max(0, 1 - (slash.progress - 0.14) / 0.96);

          const sweepX = -width * 0.25 + eased * width * 1.55;
          const beamAngle = -0.46; // crisp cinematic ~ -26 deg diagonal

          // Emit luminous sparks along the diagonal blade during main sweep
          if (slash.progress < 0.72 && sparksRef.current.length < 75) {
            const spawnCount = slash.intensity > 0.9 ? 4 : 2;
            for (let s = 0; s < spawnCount; s += 1) {
              const along = (Math.random() - 0.5) * height * 1.25;
              const sx = sweepX - Math.sin(beamAngle) * along;
              const sy = height * 0.5 + Math.cos(beamAngle) * along;
              sparksRef.current.push({
                x: sx,
                y: sy,
                vx: (40 + Math.random() * 110) * slash.intensity,
                vy: (-35 + Math.random() * 70) * slash.intensity,
                life: 0,
                maxLife: 0.45 + Math.random() * 0.55,
                size: 1.2 + Math.random() * 2.4,
              });
            }
          }

          ctx.save();
          ctx.globalCompositeOperation = palette.isLight ? 'source-over' : 'screen';
          ctx.translate(sweepX, height * 0.5);
          ctx.rotate(beamAngle);

          const beamLen = Math.hypot(width, height) * 1.45;
          const outerWidth = (150 + 90 * (1 - eased)) * slash.intensity;

          // Wide atmospheric refraction halo
          const haloGrad = ctx.createLinearGradient(-outerWidth, 0, outerWidth, 0);
          haloGrad.addColorStop(0, 'rgba(255,255,255,0)');
          haloGrad.addColorStop(0.32, palette.slashSecondary);
          haloGrad.addColorStop(0.5, palette.slashGlow);
          haloGrad.addColorStop(0.68, palette.slashSecondary);
          haloGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = fade * 0.68 * slash.intensity;
          ctx.fillStyle = haloGrad;
          ctx.fillRect(-outerWidth, -beamLen * 0.5, outerWidth * 2, beamLen);

          // Razor-sharp luminous core blade
          const coreW = 22 * slash.intensity;
          const coreGrad = ctx.createLinearGradient(-coreW, 0, coreW, 0);
          coreGrad.addColorStop(0, 'rgba(255,255,255,0)');
          coreGrad.addColorStop(0.45, palette.slashCore);
          coreGrad.addColorStop(0.55, palette.slashCore);
          coreGrad.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.globalAlpha = fade * 0.96;
          ctx.fillStyle = coreGrad;
          ctx.fillRect(-coreW, -beamLen * 0.5, coreW * 2, beamLen);

          // Secondary offset hairline glint
          ctx.globalAlpha = fade * 0.52;
          ctx.fillStyle = palette.slashCore;
          ctx.fillRect(36, -beamLen * 0.5, 2.2, beamLen);
          ctx.fillRect(-48, -beamLen * 0.5, 1.4, beamLen);

          ctx.restore();
        }
      }

      // 6. Trailing light-slash sparks
      if (sparksRef.current.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = palette.isLight ? 'source-over' : 'screen';
        const nextSparks: SlashSpark[] = [];
        for (let i = 0; i < sparksRef.current.length; i += 1) {
          const sp = sparksRef.current[i];
          sp.life += dt;
          if (sp.life >= sp.maxLife) continue;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          sp.vx *= 0.96;
          sp.vy *= 0.96;
          const alpha = 1 - sp.life / sp.maxLife;
          ctx.globalAlpha = alpha * 0.9;
          ctx.fillStyle = palette.slashCore;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.size * alpha, 0, Math.PI * 2);
          ctx.fill();
          nextSparks.push(sp);
        }
        sparksRef.current = nextSparks;
        ctx.restore();
      }

      // 7. Subtle organic film grain overlay
      ctx.save();
      ctx.globalAlpha = palette.grainAlpha;
      const offsetX = -((frameCount * 23) % 128);
      const offsetY = -((frameCount * 37) % 128);
      const pattern = ctx.createPattern(grainTile, 'repeat');
      if (pattern) {
        ctx.translate(offsetX, offsetY);
        ctx.fillStyle = pattern;
        ctx.fillRect(-offsetX, -offsetY, width + 128, height + 128);
      }
      ctx.restore();

      // 8. Soft vignette for cinematic depth
      const vig = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        width * 0.25,
        width * 0.5,
        height * 0.5,
        width * 0.78,
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, palette.isLight ? 'rgba(92, 74, 48, 0.16)' : 'rgba(2, 4, 10, 0.54)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);

      rafId = window.requestAnimationFrame(drawFrame);
    };

    const startLoop = () => {
      if (rafId === 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        inViewRef.current = visible;
        if (visible) {
          startLoop();
        } else if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.05 },
    );

    observer.observe(section);
    startLoop();

    return () => {
      inViewRef.current = false;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      observer.disconnect();
    };
  }, []);

  return (
    <section ref={sectionRef} id="pvvertical" className="section-block pvvert-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 79 / 80 · 文字特效 · VERTICAL MV LYRIC
            </div>
            <h2 className="specimen-title">
              日系竖排 PV 诗意浮现与光斩转场{' '}
              <span className="serif-italic">Vertical MV Lyric</span>
            </h2>
          </div>
          <p className="specimen-desc">
            灵感源自日系剧场版动画与 J-Pop 歌词 PV：非对称竖排诗意排版、浮游光斑景深与胶片微尘，伴随斜向流光斩切转场在光影缝隙中逐句落幕。
          </p>
        </div>

        <div className="pvvert-shell">
          {/* Interactive Stage */}
          <div
            ref={stageRef}
            className="pvvert-stage"
            data-mood={mood}
            onClick={advanceVerse}
            onPointerMove={handleStagePointerMove}
            onPointerLeave={handleStagePointerLeave}
            role="button"
            tabIndex={0}
            aria-label="点击舞台切换下一句歌词并触发光斩转场"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                advanceVerse();
              }
            }}
          >
            <canvas ref={canvasRef} className="pvvert-canvas" aria-hidden="true" />
            <div className="pvvert-cinema-frame" aria-hidden="true" />

            {/* Top HUD */}
            <div className="pvvert-hud-top">
              <div className="pvvert-hud-chip">
                <span className={`pvvert-live-dot ${autoPlay && !customColumns ? '' : 'is-paused'}`} />
                <span>
                  {customColumns
                    ? '自定义诗行模式'
                    : autoPlay
                      ? 'MV 自动轮播中'
                      : '已暂停自动切换'}
                </span>
              </div>
              <div className="pvvert-hud-chip">
                <span>{MOOD_PALETTES[mood].label}</span>
                <span>·</span>
                <span>
                  {revealMode === 'slash'
                    ? '斜光斩切'
                    : revealMode === 'bloom'
                      ? '散焦浮现'
                      : '逐字落墨'}
                </span>
              </div>
            </div>

            {/* Asymmetric Editorial Vertical Lyric Stage */}
            <div className="pvvert-editorial">
              <div className="pvvert-left-wing">
                <div className="pvvert-stamp-col">
                  <div className="pvvert-seal" aria-hidden="true">
                    {currentSet.sealChar}
                  </div>
                  <div className="pvvert-track-meta">
                    {customColumns ? 'CUSTOM // 自定词作' : currentSet.trackCode}
                  </div>
                </div>

                <div className="pvvert-sub-block" key={`sub-${animKey}`}>
                  <span className="pvvert-sub-tag">{activeVerse.tag}</span>
                  <span className="pvvert-sub-translation">{activeVerse.sub}</span>
                </div>
              </div>

              <div
                key={`verse-${animKey}-${revealMode}`}
                className={`pvvert-verse-wrap mode-${revealMode}`}
              >
                {activeVerse.lines.map((line, colIdx) => (
                  <div
                    key={`${colIdx}-${line}`}
                    className="pvvert-column"
                    style={{ '--col-offset': colIdx } as CSSProperties}
                  >
                    {Array.from(line).map((ch, charIdx) => (
                      <span
                        key={`${colIdx}-${charIdx}`}
                        className="pvvert-char"
                        style={
                          {
                            '--char-idx': charIdx,
                            '--col-idx': colIdx,
                          } as CSSProperties
                        }
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* Bottom HUD Progress */}
            <div className="pvvert-hud-bottom">
              <div
                className="pvvert-verse-dots"
                onClick={(e) => e.stopPropagation()}
              >
                {!customColumns &&
                  currentSet.verses.map((v, idx) => {
                    const isActive = idx === verseIndex;
                    const isDone = idx < verseIndex;
                    return (
                      <button
                        key={v.tag}
                        type="button"
                        className={`pvvert-verse-dot ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}`}
                        onClick={() => handleSelectVerseDot(idx)}
                        aria-label={`切换到第 ${idx + 1} 句`}
                      >
                        <div
                          ref={isActive ? activeFillRef : null}
                          className="pvvert-verse-dot-fill"
                        />
                      </button>
                    );
                  })}
              </div>
              <div className="pvvert-stage-hint">
                点击画面触发光斩 · 移动鼠标感知景深
              </div>
            </div>
          </div>

          {/* Control Deck */}
          <div className="pvvert-deck">
            <div className="pvvert-deck-row">
              {/* Reveal Transitions */}
              <div className="pvvert-control-group">
                <span className="pvvert-label">
                  <Zap size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  转场方式
                </span>
                <div className="pvvert-pills">
                  <button
                    type="button"
                    className={`pvvert-pill ${revealMode === 'slash' ? 'active' : ''}`}
                    onClick={() => handleSelectReveal('slash')}
                  >
                    斜光斩切
                  </button>
                  <button
                    type="button"
                    className={`pvvert-pill ${revealMode === 'bloom' ? 'active' : ''}`}
                    onClick={() => handleSelectReveal('bloom')}
                  >
                    散焦烟雾浮现
                  </button>
                  <button
                    type="button"
                    className={`pvvert-pill ${revealMode === 'stagger' ? 'active' : ''}`}
                    onClick={() => handleSelectReveal('stagger')}
                  >
                    逐字落墨
                  </button>
                </div>
              </div>

              {/* Mood Selector */}
              <div className="pvvert-control-group">
                <span className="pvvert-label">
                  <Sun size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  MV 氛围
                </span>
                <div className="pvvert-pills">
                  {(['sakura', 'dusk', 'paper'] as MoodId[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      className={`pvvert-pill ${mood === m ? 'active' : ''}`}
                      onClick={() => setMood(m)}
                    >
                      {MOOD_PALETTES[m].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pvvert-deck-row">
              {/* Verse Sets */}
              <div className="pvvert-control-group">
                <span className="pvvert-label">
                  <Feather size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  诗句选段
                </span>
                <div className="pvvert-pills">
                  {VERSE_SETS.map((vs, idx) => (
                    <button
                      key={vs.id}
                      type="button"
                      className={`pvvert-pill ${!customColumns && setIndex === idx ? 'active' : ''}`}
                      onClick={() => handleSelectSet(idx)}
                    >
                      {vs.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pvvert-control-group">
                <button
                  type="button"
                  className={`pvvert-btn ${autoPlay ? 'is-primary' : ''}`}
                  onClick={() => setAutoPlay((v) => !v)}
                >
                  {autoPlay ? <Pause size={14} /> : <Play size={14} />}
                  <span>自动播放 MV</span>
                </button>
                <button
                  type="button"
                  className="pvvert-btn"
                  onClick={advanceVerse}
                >
                  <RefreshCw size={14} />
                  <span>切换下一句</span>
                </button>
                <button
                  type="button"
                  className="pvvert-btn"
                  onClick={replayTransition}
                >
                  <RotateCcw size={14} />
                  <span>重播转场</span>
                </button>
              </div>
            </div>

            <div className="pvvert-deck-row">
              {/* Custom Verse Input */}
              <div className="pvvert-custom-wrap">
                <span className="pvvert-label">自定义词句</span>
                <input
                  type="text"
                  className="pvvert-input"
                  value={customInput}
                  onChange={(e) => {
                    setCustomInput(e.target.value);
                    setAnimKey((k) => k + 1);
                  }}
                  placeholder="输入竖排歌词，使用 / 分隔分栏（如：月色落在旧屋檐 / 微风轻拂少年梦）"
                  aria-label="自定义竖排歌词"
                />
                {customInput && (
                  <button
                    type="button"
                    className="pvvert-btn"
                    onClick={() => {
                      setCustomInput('');
                      setAnimKey((k) => k + 1);
                      triggerSlash(1);
                    }}
                  >
                    恢复预设
                  </button>
                )}
              </div>

              {/* Bokeh Density Slider */}
              <div className="pvvert-slider-wrap">
                <span className="pvvert-label">
                  <Sparkles size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  光斑密度
                </span>
                <input
                  type="range"
                  className="pvvert-range"
                  min={20}
                  max={100}
                  step={5}
                  value={bokehDensity}
                  onChange={(e) => setBokehDensity(Number(e.target.value))}
                  aria-label="光斑粒子密度"
                />
                <span className="pvvert-range-val">{bokehDensity}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
