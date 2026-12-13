import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Cloud,
  Flame,
  Flower2,
  Heart,
  Orbit,
  Pause,
  Play,
  Sparkles,
  Sun,
  Trees,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import './FireworksShow.css';

type ShellPattern =
  | 'peony'
  | 'kamuro'
  | 'crossette'
  | 'palm'
  | 'saturn'
  | 'heart'
  | 'butterfly'
  | 'mixed';
type ConcretePattern = Exclude<ShellPattern, 'mixed'>;

interface PatternMeta {
  key: ShellPattern;
  label: string;
  swatchClass: string;
  activeClass: string;
}

interface CaliberPreset {
  id: string;
  label: string;
  scale: number;
}

const CALIBER_PRESETS: CaliberPreset[] = [
  { id: 'small', label: '3寸 精巧', scale: 0.78 },
  { id: 'medium', label: '6寸 庆典', scale: 1.18 },
  { id: 'large', label: '12寸 巨型', scale: 1.65 },
  { id: 'shakudama', label: '24寸 尺玉漫天', scale: 2.2 },
];

const PATTERN_OPTIONS: PatternMeta[] = [
  {
    key: 'peony',
    label: '千轮双色菊 · Peony',
    swatchClass: 'fireworks-swatch-chrysanthemum',
    activeClass: 'active-chrysanthemum',
  },
  {
    key: 'kamuro',
    label: '锦冠黄金瀑 · Kamuro',
    swatchClass: 'fireworks-swatch-willow',
    activeClass: 'active-willow',
  },
  {
    key: 'crossette',
    label: '二次裂珠爆 · Crossette',
    swatchClass: 'fireworks-swatch-crossette',
    activeClass: 'active-crossette',
  },
  {
    key: 'palm',
    label: '鎏金银棕榈 · Palm',
    swatchClass: 'fireworks-swatch-palm',
    activeClass: 'active-palm',
  },
  {
    key: 'saturn',
    label: '3D 星环双爆 · Saturn',
    swatchClass: 'fireworks-swatch-saturn',
    activeClass: 'active-saturn',
  },
  {
    key: 'heart',
    label: '霓虹双心 · Heart',
    swatchClass: 'fireworks-swatch-heart',
    activeClass: 'active-heart',
  },
  {
    key: 'butterfly',
    label: '星辰万花蝶 · Butterfly',
    swatchClass: 'fireworks-swatch-butterfly',
    activeClass: 'active-butterfly',
  },
  {
    key: 'mixed',
    label: '全品种盛典 · Grand Finale',
    swatchClass: 'fireworks-swatch-mixed',
    activeClass: 'active-mixed',
  },
];

const CONCRETE_PATTERNS: ConcretePattern[] = [
  'peony',
  'kamuro',
  'crossette',
  'palm',
  'saturn',
  'heart',
  'butterfly',
];

type RGB = readonly [number, number, number];

type SmokeTintKey = 'gold' | 'crimson' | 'cyan' | 'emerald' | 'rose' | 'white';

interface ColorScheme {
  primary: RGB;
  secondary: RGB;
  tip: RGB;
  core: RGB;
  smokeTint: SmokeTintKey;
}

const CELEBRATION_PALETTES: ColorScheme[] = [
  { primary: [255, 92, 62], secondary: [255, 206, 78], tip: [125, 211, 252], core: [255, 250, 232], smokeTint: 'crimson' },
  { primary: [56, 189, 248], secondary: [167, 139, 250], tip: [253, 224, 71], core: [240, 250, 255], smokeTint: 'cyan' },
  { primary: [251, 191, 36], secondary: [255, 122, 66], tip: [255, 248, 220], core: [255, 252, 235], smokeTint: 'gold' },
  { primary: [16, 224, 162], secondary: [56, 189, 248], tip: [253, 224, 120], core: [236, 253, 245], smokeTint: 'emerald' },
  { primary: [255, 96, 146], secondary: [253, 196, 108], tip: [255, 228, 238], core: [255, 244, 248], smokeTint: 'rose' },
  { primary: [192, 132, 252], secondary: [56, 189, 248], tip: [255, 214, 130], core: [248, 244, 255], smokeTint: 'cyan' },
  { primary: [255, 145, 77], secondary: [52, 211, 153], tip: [254, 240, 138], core: [255, 250, 236], smokeTint: 'gold' },
];

const SMOKE_TINT_RGB: Record<SmokeTintKey, RGB> = {
  gold: [255, 205, 118],
  crimson: [255, 112, 82],
  cyan: [104, 205, 255],
  emerald: [74, 232, 182],
  rose: [255, 128, 174],
  white: [235, 242, 255],
};

interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  flightTime: number;
  pattern: ConcretePattern;
  palette: ColorScheme;
  scale: number;
  wobblePhase: number;
  wobbleAmp: number;
  smokeTimer: number;
  trail: Array<[number, number]>;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  drag: number;
  gravity: number;
  size: number;
  r: number;
  g: number;
  b: number;
  r2: number;
  g2: number;
  b2: number;
  colorShift: boolean;
  twinkle: boolean;
  strobe: boolean;
  isGlitter: boolean;
  shedGlitter: boolean;
  splitAt: number;
  splitCount: number;
  maxTrail: number;
  trail: Array<[number, number]>;
}

interface FlashBloom {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  initialAlpha: number;
  scale: number;
  r: number;
  g: number;
  b: number;
  tint: SmokeTintKey;
  hasLensFlare: boolean;
  starAngle: number;
}

/** Persistent dynamic light source representing the glowing cloud of sparks so smoke stays lit! */
interface BurstLight {
  x: number;
  y: number;
  radius: number;
  age: number;
  life: number;
  intensity: number;
  r: number;
  g: number;
  b: number;
  tint: SmokeTintKey;
}

/** Billowing volumetric gunpowder smoke puff */
interface SmokePuff {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  targetRadius: number;
  age: number;
  life: number;
  baseDensity: number;
  rot: number;
  vrot: number;
  variant: number;
  stretchX: number;
  isTrail: boolean;
}

/** Expanding delicate acoustic shockwave ring on giant shells */
interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  r: number;
  g: number;
  b: number;
}

/** Waterfront mortar launch flash */
interface LaunchFlash {
  x: number;
  alpha: number;
  radius: number;
}

interface ScheduledLaunch {
  delay: number;
  normX: number;
  normY: number;
  pattern: ConcretePattern;
  scaleBoost?: number;
}

interface SkyStar {
  nx: number;
  ny: number;
  size: number;
  phase: number;
  speed: number;
  baseAlpha: number;
}

interface Building {
  nx: number;
  nw: number;
  nh: number;
  hasSpire: boolean;
  hasSetback: boolean;
  windowSeed: number;
  cols: number;
  rows: number;
}

interface HorizonCloud {
  nx: number;
  ny: number;
  scaleX: number;
  scaleY: number;
  speed: number;
  variant: number;
  alpha: number;
}

interface SpriteAtlas {
  darkSmoke: HTMLCanvasElement[];
  litSmoke: Record<SmokeTintKey, HTMLCanvasElement[]>;
  sparkGlow: HTMLCanvasElement;
}

const ROCKET_GRAVITY = 410;
const MAX_SPARKS = 2600;
const MAX_SMOKES = 72;
const WATER_HEIGHT = 48;
const SMOKE_VARIANTS = 4;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildSkyStars(): SkyStar[] {
  const rand = seededRand(502026);
  const stars: SkyStar[] = [];
  for (let i = 0; i < 120; i++) {
    stars.push({
      nx: rand(),
      ny: 0.02 + rand() * 0.62,
      size: 0.65 + rand() * 1.55,
      phase: rand() * Math.PI * 2,
      speed: 1.0 + rand() * 2.4,
      baseAlpha: 0.18 + rand() * 0.56,
    });
  }
  return stars;
}

function buildHorizonClouds(): HorizonCloud[] {
  const rand = seededRand(90312);
  const clouds: HorizonCloud[] = [];
  for (let i = 0; i < 7; i++) {
    clouds.push({
      nx: i / 6.2 + (rand() - 0.5) * 0.1,
      ny: 0.54 + rand() * 0.24,
      scaleX: 220 + rand() * 220,
      scaleY: 54 + rand() * 52,
      speed: 0.002 + rand() * 0.0035,
      variant: i % SMOKE_VARIANTS,
      alpha: 0.06 + rand() * 0.06,
    });
  }
  return clouds;
}

function buildSkyline(): Building[] {
  const rand = seededRand(880050);
  const buildings: Building[] = [];
  let cursor = -0.01;
  let idx = 0;

  while (cursor < 1.02) {
    const nw = 0.02 + rand() * 0.036;
    const distCenter1 = Math.abs(cursor + nw * 0.5 - 0.22);
    const distCenter2 = Math.abs(cursor + nw * 0.5 - 0.76);
    const boost = Math.max(
      Math.max(0, 1 - distCenter1 * 4.5) * 0.085,
      Math.max(0, 1 - distCenter2 * 4.2) * 0.1
    );
    const nh = 0.048 + rand() * 0.082 + boost;
    const cols = Math.max(2, Math.floor(nw * 135));
    const rows = Math.max(3, Math.floor(nh * 58));

    buildings.push({
      nx: cursor,
      nw: nw + 0.002,
      nh,
      hasSpire: nh > 0.13 && rand() < 0.48,
      hasSetback: nh > 0.095 && rand() < 0.55,
      windowSeed: 1000 + idx * 97,
      cols,
      rows,
    });

    cursor += nw * (0.86 + rand() * 0.24);
    idx++;
  }
  return buildings;
}

/**
 * Generates procedural organic billowing smoke puff sprites & Gaussian spark glow sprite once.
 * Pre-baking avoids expensive per-frame gradient allocations and yields photographic cloud texture.
 */
function createSpriteAtlas(): SpriteAtlas {
  const makeCloudPuff = (seed: number, r: number, g: number, b: number, peakAlpha: number) => {
    const size = 112;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const gctx = c.getContext('2d');
    if (!gctx) return c;

    const rand = seededRand(seed);
    const cx = size * 0.5;
    const cy = size * 0.5;

    // 10 overlapping displaced soft lobes create organic swirling gunpowder cloud texture
    for (let i = 0; i < 10; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = i === 0 ? 0 : (0.08 + rand() * 0.24) * size;
      const lx = cx + Math.cos(ang) * dist;
      const ly = cy + Math.sin(ang) * dist;
      const rad = (0.22 + rand() * 0.22) * size;
      const lobeAlpha = peakAlpha * (i === 0 ? 0.55 : 0.24 + rand() * 0.28);

      const grad = gctx.createRadialGradient(lx, ly, rad * 0.06, lx, ly, rad);
      grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${lobeAlpha.toFixed(3)})`);
      grad.addColorStop(0.48, `rgba(${r}, ${g}, ${b}, ${(lobeAlpha * 0.48).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
      gctx.fillStyle = grad;
      gctx.beginPath();
      gctx.arc(lx, ly, rad, 0, Math.PI * 2);
      gctx.fill();
    }

    // Subtle soft radial edge mask so the puff never clips against canvas bounds
    gctx.globalCompositeOperation = 'destination-in';
    const mask = gctx.createRadialGradient(cx, cy, size * 0.14, cx, cy, size * 0.5);
    mask.addColorStop(0, 'rgba(255,255,255,1)');
    mask.addColorStop(0.7, 'rgba(255,255,255,0.68)');
    mask.addColorStop(1, 'rgba(255,255,255,0)');
    gctx.fillStyle = mask;
    gctx.fillRect(0, 0, size, size);
    gctx.globalCompositeOperation = 'source-over';
    return c;
  };

  const darkSmoke: HTMLCanvasElement[] = [];
  for (let v = 0; v < SMOKE_VARIANTS; v++) {
    // Cool smoky slate-blue tone visible subtly against starlit midnight sky
    darkSmoke.push(makeCloudPuff(7100 + v * 313, 38, 48, 68, 0.42));
  }

  const litSmoke = {} as Record<SmokeTintKey, HTMLCanvasElement[]>;
  (Object.keys(SMOKE_TINT_RGB) as SmokeTintKey[]).forEach((key) => {
    const [r, g, b] = SMOKE_TINT_RGB[key];
    const arr: HTMLCanvasElement[] = [];
    for (let v = 0; v < SMOKE_VARIANTS; v++) {
      arr.push(makeCloudPuff(7100 + v * 313, r, g, b, 0.56));
    }
    litSmoke[key] = arr;
  });

  // Soft Gaussian glow sprite for spark heads
  const sparkGlow = document.createElement('canvas');
  sparkGlow.width = 36;
  sparkGlow.height = 36;
  const sctx = sparkGlow.getContext('2d');
  if (sctx) {
    const g = sctx.createRadialGradient(18, 18, 0.5, 18, 18, 18);
    g.addColorStop(0, 'rgba(255, 254, 246, 0.98)');
    g.addColorStop(0.25, 'rgba(255, 244, 218, 0.56)');
    g.addColorStop(0.55, 'rgba(255, 224, 172, 0.14)');
    g.addColorStop(1, 'rgba(255, 224, 172, 0)');
    sctx.fillStyle = g;
    sctx.fillRect(0, 0, 36, 36);
  }

  return { darkSmoke, litSmoke, sparkGlow };
}

/** Lightweight procedural Web Audio synthesizer for realistic distant firework booms & crackles */
class PyrotechnicAudio {
  private ctx: AudioContext | null = null;
  private noiseBuf: AudioBuffer | null = null;

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.noiseBuf && this.ctx) {
      const len = Math.floor(this.ctx.sampleRate * 1.6);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        ch[i] = Math.random() * 2 - 1;
      }
      this.noiseBuf = buf;
    }
    return this.ctx;
  }

  public unlock() {
    this.ensure();
  }

  public playLaunch(panNorm: number) {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(520, now);
    filter.frequency.exponentialRampToValueAtTime(1650, now + 0.24);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.042, now + 0.04);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = clamp(panNorm * 2 - 1, -0.75, 0.75);
      src.connect(filter).connect(gain).connect(panner).connect(ctx.destination);
    } else {
      src.connect(filter).connect(gain).connect(ctx.destination);
    }
    src.start(now, Math.random() * 0.5, 0.3);
  }

  public playBoom(panNorm: number, scale: number) {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const vol = clamp(0.11 + scale * 0.065, 0.12, 0.28);
    const dur = clamp(0.75 + scale * 0.34, 0.8, 1.55);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = clamp(panNorm * 2 - 1, -0.82, 0.82);
      panner.connect(ctx.destination);
    }
    const out = panner ?? ctx.destination;

    // 1. Sub-bass atmospheric mortar thump
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(86 - scale * 10, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.26);
    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(vol * 0.9, now);
    oscGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.34);
    osc.connect(oscGain).connect(out);
    osc.start(now);
    osc.stop(now + 0.36);

    // 2. Rolling low-passed shockwave thunder
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, now);
    lp.frequency.exponentialRampToValueAtTime(110, now + dur);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.001, now);
    nGain.gain.linearRampToValueAtTime(vol * 0.72, now + 0.015);
    nGain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    noise.connect(lp).connect(nGain).connect(out);
    noise.start(now, Math.random() * 0.3, dur + 0.05);
  }

  public playCrackle(panNorm: number) {
    const ctx = this.ensure();
    if (!ctx || !this.noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 2600 + Math.random() * 2400;
    hp.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.048, now);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.055);

    const panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    if (panner) {
      panner.pan.value = clamp(panNorm * 2 - 1, -0.85, 0.85);
      src.connect(hp).connect(gain).connect(panner).connect(ctx.destination);
    } else {
      src.connect(hp).connect(gain).connect(ctx.destination);
    }
    src.start(now, Math.random() * 1.2, 0.065);
  }

  public dispose() {
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.noiseBuf = null;
    }
  }
}

const SKY_STARS = buildSkyStars();
const HORIZON_CLOUDS = buildHorizonClouds();
const SKYLINE_BUILDINGS = buildSkyline();

export function FireworksShow() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<PyrotechnicAudio | null>(null);

  const [pattern, setPattern] = useState<ShellPattern>('mixed');
  const [sizeScale, setSizeScale] = useState<number>(1.65);
  const [crackleEnabled, setCrackleEnabled] = useState<boolean>(true);
  const [smokeEnabled, setSmokeEnabled] = useState<boolean>(true);
  const [glareEnabled, setGlareEnabled] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [autoShow, setAutoShow] = useState<boolean>(true);
  const [hudSparks, setHudSparks] = useState<number>(0);
  const [hudSmokes, setHudSmokes] = useState<number>(0);
  const [hudLaunched, setHudLaunched] = useState<number>(0);

  const simRef = useRef({
    inView: true,
    pattern: 'mixed' as ShellPattern,
    sizeScale: 1.65,
    crackleEnabled: true,
    smokeEnabled: true,
    glareEnabled: true,
    soundEnabled: false,
    autoShow: true,
    width: 960,
    height: 600,
    time: 0,
    windX: 16,
    shakePower: 0,
    autoCooldown: 0.22,
    mixCursor: 0,
    paletteCursor: 0,
    rockets: [] as Rocket[],
    sparks: [] as Spark[],
    flashes: [] as FlashBloom[],
    lights: [] as BurstLight[],
    smokes: [] as SmokePuff[],
    shockwaves: [] as ShockwaveRing[],
    launchFlashes: [] as LaunchFlash[],
    scheduled: [] as ScheduledLaunch[],
    skyFlashR: 255,
    skyFlashG: 185,
    skyFlashB: 110,
    skyFlashX: 0.5,
    skyFlashIntensity: 0,
    totalLaunched: 0,
    lastHudSync: 0,
    lastCrackleAudio: 0,
  });

  simRef.current.pattern = pattern;
  simRef.current.sizeScale = sizeScale;
  simRef.current.crackleEnabled = crackleEnabled;
  simRef.current.smokeEnabled = smokeEnabled;
  simRef.current.glareEnabled = glareEnabled;
  simRef.current.soundEnabled = soundEnabled;
  simRef.current.autoShow = autoShow;

  const pickConcretePattern = useCallback((selected: ShellPattern): ConcretePattern => {
    if (selected !== 'mixed') return selected;
    const sim = simRef.current;
    const next = CONCRETE_PATTERNS[sim.mixCursor % CONCRETE_PATTERNS.length];
    sim.mixCursor += 1;
    return next;
  }, []);

  const pickPalette = useCallback((concrete: ConcretePattern): ColorScheme => {
    const sim = simRef.current;
    if (concrete === 'kamuro') {
      return {
        primary: [255, 222, 128],
        secondary: [245, 166, 35],
        tip: [255, 250, 232],
        core: [255, 253, 240],
        smokeTint: 'gold',
      };
    }
    if (concrete === 'palm') {
      return Math.random() < 0.55
        ? {
            primary: [255, 235, 170],
            secondary: [255, 152, 68],
            tip: [224, 242, 254],
            core: [255, 255, 245],
            smokeTint: 'gold',
          }
        : {
            primary: [186, 230, 253],
            secondary: [56, 189, 248],
            tip: [254, 240, 138],
            core: [248, 252, 255],
            smokeTint: 'cyan',
          };
    }
    if (concrete === 'heart') {
      return Math.random() < 0.6
        ? {
            primary: [255, 86, 118],
            secondary: [255, 186, 110],
            tip: [255, 230, 238],
            core: [255, 244, 246],
            smokeTint: 'rose',
          }
        : {
            primary: [255, 98, 72],
            secondary: [251, 191, 36],
            tip: [255, 240, 210],
            core: [255, 248, 236],
            smokeTint: 'crimson',
          };
    }
    const scheme = CELEBRATION_PALETTES[sim.paletteCursor % CELEBRATION_PALETTES.length];
    sim.paletteCursor += 1;
    return scheme;
  }, []);

  const launchRocketTo = useCallback(
    (targetX: number, targetY: number, forcedPattern?: ConcretePattern, scaleBoost = 1) => {
      const sim = simRef.current;
      const w = sim.width;
      const h = sim.height;
      const launchY = h - WATER_HEIGHT;

      const tx = clamp(targetX, w * 0.08, w * 0.92);
      const ty = clamp(targetY, h * 0.14, h * 0.54);

      const offsetX = (Math.random() - 0.5) * Math.min(130, w * 0.13);
      const x0 = clamp(tx + offsetX, w * 0.08, w * 0.92);

      const heightRatio = clamp((launchY - ty) / Math.max(1, h), 0.28, 0.88);
      const flightTime = 0.58 + heightRatio * 0.42 + Math.random() * 0.1;

      const vx = (tx - x0) / flightTime;
      const vy = (ty - launchY - 0.5 * ROCKET_GRAVITY * flightTime * flightTime) / flightTime;

      const concrete = forcedPattern ?? pickConcretePattern(sim.pattern);
      const palette = pickPalette(concrete);
      const effectiveScale = clamp(sim.sizeScale * scaleBoost, 0.6, 2.75);

      sim.rockets.push({
        x: x0,
        y: launchY,
        vx,
        vy,
        age: 0,
        flightTime,
        pattern: concrete,
        palette,
        scale: effectiveScale,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleAmp: 5 + Math.random() * 9,
        smokeTimer: 0,
        trail: [[x0, launchY]],
      });

      // Waterfront mortar launch muzzle flash & rising ground smoke
      sim.launchFlashes.push({
        x: x0,
        alpha: 0.9,
        radius: 26 + effectiveScale * 14,
      });
      if (sim.smokeEnabled && sim.smokes.length < MAX_SMOKES) {
        sim.smokes.push({
          x: x0,
          y: launchY - 6,
          vx: sim.windX * 0.3 + (Math.random() - 0.5) * 14,
          vy: -16 - Math.random() * 14,
          radius: 14,
          targetRadius: 48,
          age: 0,
          life: 4.2 + Math.random() * 1.8,
          baseDensity: 0.34,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.25,
          variant: Math.floor(Math.random() * SMOKE_VARIANTS),
          stretchX: 1.2,
          isTrail: true,
        });
      }
      if (sim.soundEnabled) {
        audioRef.current?.playLaunch(x0 / Math.max(1, w));
      }
      sim.totalLaunched += 1;
    },
    [pickConcretePattern, pickPalette]
  );

  const handleGrandSalvo = useCallback(() => {
    const sim = simRef.current;
    // Wave 1: 6-shell symmetrical low fan
    for (let i = 0; i < 6; i++) {
      const normX = 0.12 + (i / 5) * 0.76;
      const pat: ConcretePattern =
        sim.pattern === 'mixed' ? (i % 2 === 0 ? 'peony' : 'palm') : sim.pattern;
      sim.scheduled.push({
        delay: i * 0.075,
        normX,
        normY: 0.36 + Math.abs(i - 2.5) * 0.035,
        pattern: pat,
        scaleBoost: 0.95,
      });
    }
    // Wave 2: 6-shell mid-sky showcase
    const wave2: ConcretePattern[] = ['crossette', 'saturn', 'heart', 'butterfly', 'saturn', 'crossette'];
    for (let i = 0; i < 6; i++) {
      const normX = 0.16 + (i / 5) * 0.68;
      sim.scheduled.push({
        delay: 0.78 + i * 0.11,
        normX,
        normY: 0.26 + (i % 2) * 0.07,
        pattern: sim.pattern === 'mixed' ? wave2[i] : sim.pattern,
        scaleBoost: 1.1,
      });
    }
    // Wave 3: 4 giant Shakudama Golden Kamuro + Crossette crown finale
    const wave3Pos = [0.24, 0.5, 0.76, 0.5];
    const wave3Pat: ConcretePattern[] = ['kamuro', 'kamuro', 'kamuro', 'crossette'];
    for (let i = 0; i < 4; i++) {
      sim.scheduled.push({
        delay: 1.72 + i * 0.16,
        normX: wave3Pos[i],
        normY: i === 1 ? 0.18 : 0.23,
        pattern: sim.pattern === 'mixed' ? wave3Pat[i] : sim.pattern,
        scaleBoost: i === 1 ? 1.38 : 1.24,
      });
    }
  }, []);

  const toggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        if (!audioRef.current) audioRef.current = new PyrotechnicAudio();
        audioRef.current.unlock();
      }
      return next;
    });
  };

  useEffect(() => {
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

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

  // Main HiDPI Photorealistic Night-Sky Fireworks Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = simRef.current;
    const atlas = createSpriteAtlas();
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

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

    // Grand opening pair immediately on mount
    if (sim.totalLaunched === 0) {
      sim.scheduled.push(
        { delay: 0.06, normX: 0.34, normY: 0.27, pattern: 'peony', scaleBoost: 1.08 },
        { delay: 0.48, normX: 0.66, normY: 0.23, pattern: 'kamuro', scaleBoost: 1.18 }
      );
    }

    const pushSpark = (spark: Spark) => {
      sim.sparks.push(spark);
    };

    const makeSpark = (
      x: number,
      y: number,
      vx: number,
      vy: number,
      opts: Partial<Omit<Spark, 'x' | 'y' | 'vx' | 'vy' | 'age' | 'trail'>> & {
        r: number;
        g: number;
        b: number;
      }
    ): Spark => ({
      x,
      y,
      vx,
      vy,
      age: 0,
      life: opts.life ?? 1.7,
      drag: opts.drag ?? 0.968,
      gravity: opts.gravity ?? 122,
      size: opts.size ?? 2.3,
      r: opts.r,
      g: opts.g,
      b: opts.b,
      r2: opts.r2 ?? opts.r,
      g2: opts.g2 ?? opts.g,
      b2: opts.b2 ?? opts.b,
      colorShift: opts.colorShift ?? false,
      twinkle: opts.twinkle ?? false,
      strobe: opts.strobe ?? false,
      isGlitter: opts.isGlitter ?? false,
      shedGlitter: opts.shedGlitter ?? false,
      splitAt: opts.splitAt ?? 0,
      splitCount: opts.splitCount ?? 0,
      maxTrail: opts.maxTrail ?? 11,
      trail: [[x, y]],
    });

    const spawnDetonationSmoke = (x: number, y: number, scale: number) => {
      if (!sim.smokeEnabled) return;
      const puffCount = Math.round(4 + Math.min(3, scale * 1.35));
      for (let i = 0; i < puffCount; i++) {
        const ang = (i / puffCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.65;
        const speed = (22 + Math.random() * 44) * Math.min(1.5, 0.7 + scale * 0.4);
        const startRad = (24 + Math.random() * 18) * Math.min(1.45, 0.72 + scale * 0.3);
        sim.smokes.push({
          x: x + Math.cos(ang) * (10 + Math.random() * 16),
          y: y + Math.sin(ang) * (10 + Math.random() * 16),
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed - 6,
          radius: startRad,
          targetRadius: startRad * (2.4 + Math.random() * 1.1),
          age: 0,
          life: 6.4 + Math.random() * 4.4,
          baseDensity: 0.34 + Math.random() * 0.18,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.16,
          variant: Math.floor(Math.random() * SMOKE_VARIANTS),
          stretchX: 1.08 + Math.random() * 0.36,
          isTrail: false,
        });
      }
      if (sim.smokes.length > MAX_SMOKES) {
        sim.smokes.splice(0, sim.smokes.length - MAX_SMOKES);
      }
    };

    const detonateRocket = (rocket: Rocket) => {
      const { x, y, pattern: pat, palette, scale } = rocket;
      const [pr, pg, pb] = palette.primary;
      const [sr, sg, sb] = palette.secondary;
      const [tr, tg, tb] = palette.tip;
      const [cr, cg, cb] = palette.core;
      const allowExtraCrackle = sim.crackleEnabled;

      // 1. Multi-stage HDR optical flash + anamorphic flare trigger
      const bloomRadius = (pat === 'kamuro' ? 320 : 255) * Math.min(1.75, 0.74 + scale * 0.44);
      sim.flashes.push({
        x,
        y,
        radius: 18,
        maxRadius: bloomRadius,
        alpha: 0.96,
        initialAlpha: 0.96,
        scale,
        r: pr,
        g: pg,
        b: pb,
        tint: palette.smokeTint,
        hasLensFlare: true,
        starAngle: (Math.random() - 0.5) * 0.35,
      });

      // 2. Persistent volumetric light source so billowing smoke clouds stay illuminated as petals unfold
      sim.lights.push({
        x,
        y,
        radius: (280 + scale * 125),
        age: 0,
        life: pat === 'kamuro' ? 2.8 : 1.95,
        intensity: clamp(0.85 + scale * 0.25, 0.85, 1.45),
        r: pr,
        g: pg,
        b: pb,
        tint: palette.smokeTint,
      });

      // 3. Billowing volumetric smoke cluster
      spawnDetonationSmoke(x, y, scale);

      // 4. Subtle acoustic shockwave ring + whisper-soft camera rumble for big calibers
      if (scale >= 1.15) {
        sim.shockwaves.push({
          x,
          y,
          radius: 12,
          maxRadius: (95 + scale * 58),
          alpha: clamp(0.22 + scale * 0.08, 0.22, 0.4),
          r: pr,
          g: pg,
          b: pb,
        });
      }
      if (!prefersReducedMotion && scale >= 1.35) {
        sim.shakePower = Math.min(3.2, sim.shakePower + (scale - 1.0) * 1.1);
      }

      // 5. Ambient sky wash & skyline rim bounce light
      sim.skyFlashR = pr;
      sim.skyFlashG = pg;
      sim.skyFlashB = pb;
      sim.skyFlashX = clamp(x / Math.max(1, sim.width), 0.1, 0.9);
      sim.skyFlashIntensity = Math.min(0.42, sim.skyFlashIntensity + 0.21 * Math.min(1.45, scale * 0.78));

      // 6. Optional stereo-panned pyrotechnic boom audio
      if (sim.soundEnabled) {
        audioRef.current?.playBoom(x / Math.max(1, sim.width), scale);
      }

      const spdMul = 0.78 + scale * 0.62;
      const sizeMul = 0.85 + scale * 0.26;
      const lifeMul = 0.88 + scale * 0.18;

      if (pat === 'peony') {
        const outerCount = Math.round(126 + scale * 36);
        const speedBase = (235 + Math.random() * 50) * spdMul;
        for (let i = 0; i < outerCount; i++) {
          const u = Math.random();
          const v = Math.random();
          const theta = u * Math.PI * 2;
          const phi = Math.acos(2 * v - 1);
          const dirX = Math.sin(phi) * Math.cos(theta);
          const dirY = Math.sin(phi) * Math.sin(theta);
          const depth = Math.cos(phi);
          const speed = speedBase * (0.86 + Math.random() * 0.22);
          const isCrackler = allowExtraCrackle && i % 15 === 0;
          pushSpark(
            makeSpark(x, y, dirX * speed, dirY * speed, {
              life: (1.58 + Math.random() * 0.56) * lifeMul,
              drag: 0.968,
              gravity: 118,
              size: (2.0 + (depth + 1) * 0.78) * sizeMul,
              r: pr,
              g: pg,
              b: pb,
              r2: tr,
              g2: tg,
              b2: tb,
              colorShift: true,
              twinkle: Math.random() < 0.44,
              strobe: Math.random() < 0.2,
              shedGlitter: i % 8 === 0,
              splitAt: isCrackler ? 0.68 + Math.random() * 0.2 : 0,
              splitCount: isCrackler ? 4 : 0,
              maxTrail: 12,
            })
          );
        }
        const innerCount = Math.round(48 + scale * 14);
        for (let i = 0; i < innerCount; i++) {
          const angle = (i / innerCount) * Math.PI * 2 + Math.random() * 0.12;
          const speed = (95 + Math.random() * 58) * spdMul;
          pushSpark(
            makeSpark(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, {
              life: (1.18 + Math.random() * 0.35) * lifeMul,
              drag: 0.962,
              gravity: 105,
              size: 1.95 * sizeMul,
              r: cr,
              g: cg,
              b: cb,
              r2: sr,
              g2: sg,
              b2: sb,
              colorShift: true,
              twinkle: true,
              maxTrail: 8,
            })
          );
        }
      } else if (pat === 'kamuro') {
        const count = Math.round(134 + scale * 38);
        const speedBase = (232 + Math.random() * 48) * spdMul;
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
          const radial = 0.36 + Math.pow(Math.random(), 0.42) * 0.72;
          const speed = speedBase * radial;
          const warmMix = Math.random();
          pushSpark(
            makeSpark(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed - 28 * spdMul, {
              life: (2.7 + Math.random() * 1.05) * lifeMul,
              drag: 0.959,
              gravity: 132,
              size: (1.9 + Math.random() * 0.98) * sizeMul,
              r: 255,
              g: Math.round(212 + warmMix * 36),
              b: Math.round(108 + warmMix * 96),
              r2: 245,
              g2: 140,
              b2: 40,
              colorShift: true,
              twinkle: true,
              strobe: i % 5 === 0,
              shedGlitter: i % 3 === 0,
              maxTrail: 20,
            })
          );
        }
        for (let i = 0; i < 40; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = (40 + Math.random() * 75) * spdMul;
          pushSpark(
            makeSpark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, {
              life: 0.98,
              drag: 0.95,
              gravity: 95,
              size: 1.8 * sizeMul,
              r: 255,
              g: 252,
              b: 238,
              strobe: true,
              maxTrail: 7,
            })
          );
        }
      } else if (pat === 'crossette') {
        const cometCount = Math.round(22 + scale * 8);
        const speedBase = (220 + Math.random() * 40) * spdMul;
        for (let i = 0; i < cometCount; i++) {
          const angle = (i / cometCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
          const ring = i % 2 === 0 ? 1.0 : 0.66;
          const speed = speedBase * ring * (0.9 + Math.random() * 0.2);
          const useSec = i % 2 === 1;
          pushSpark(
            makeSpark(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, {
              life: 1.15 * lifeMul,
              drag: 0.974,
              gravity: 112,
              size: 3.15 * sizeMul,
              r: useSec ? sr : pr,
              g: useSec ? sg : pg,
              b: useSec ? sb : pb,
              r2: cr,
              g2: cg,
              b2: cb,
              colorShift: true,
              shedGlitter: true,
              splitAt: 0.42 + Math.random() * 0.18,
              splitCount: 6,
              maxTrail: 14,
            })
          );
        }
      } else if (pat === 'palm') {
        const fronds = Math.round(10 + scale * 2.5);
        const speedBase = (255 + Math.random() * 38) * spdMul;
        for (let i = 0; i < fronds; i++) {
          const baseAng = (i / fronds) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
          for (let k = 0; k < 5; k++) {
            const ang = baseAng + (Math.random() - 0.5) * 0.06;
            const speed = speedBase * (0.72 + k * 0.085);
            const isLeader = k === 4;
            pushSpark(
              makeSpark(x, y, Math.cos(ang) * speed, Math.sin(ang) * speed - 35 * spdMul, {
                life: (1.9 + Math.random() * 0.45) * lifeMul,
                drag: 0.964,
                gravity: 158,
                size: (isLeader ? 3.45 : 2.1) * sizeMul,
                r: isLeader ? cr : pr,
                g: isLeader ? cg : pg,
                b: isLeader ? cb : pb,
                r2: sr,
                g2: sg,
                b2: sb,
                colorShift: true,
                twinkle: !isLeader,
                strobe: isLeader,
                shedGlitter: isLeader || k === 3,
                splitAt: allowExtraCrackle && isLeader ? 0.82 : 0,
                splitCount: allowExtraCrackle && isLeader ? 5 : 0,
                maxTrail: isLeader ? 19 : 13,
              })
            );
          }
        }
        for (let i = 0; i < 42; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = (60 + Math.random() * 95) * spdMul;
          pushSpark(
            makeSpark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, {
              life: 1.15,
              drag: 0.955,
              gravity: 110,
              size: 1.65 * sizeMul,
              r: tr,
              g: tg,
              b: tb,
              strobe: true,
              maxTrail: 7,
            })
          );
        }
      } else if (pat === 'saturn') {
        const tiltX = 0.52 + Math.random() * 0.42;
        const rollZ = (Math.random() - 0.5) * 0.85;
        const cosTilt = Math.cos(tiltX);
        const cosRoll = Math.cos(rollZ);
        const sinRoll = Math.sin(rollZ);
        const ringCount = Math.round(92 + scale * 22);
        const ringSpeed = (275 + Math.random() * 40) * spdMul;

        for (let layer = 0; layer < 2; layer++) {
          const rScale = layer === 0 ? 1.0 : 0.78;
          const cnt = layer === 0 ? ringCount : Math.round(ringCount * 0.65);
          for (let i = 0; i < cnt; i++) {
            const theta = (i / cnt) * Math.PI * 2;
            const rx = Math.cos(theta) * ringSpeed * rScale;
            const ry = Math.sin(theta) * ringSpeed * rScale * cosTilt;
            const vx = rx * cosRoll - ry * sinRoll;
            const vy = rx * sinRoll + ry * cosRoll;
            pushSpark(
              makeSpark(x, y, vx, vy, {
                life: (1.68 + Math.random() * 0.45) * lifeMul,
                drag: 0.966,
                gravity: 108,
                size: (layer === 0 ? 2.45 : 1.85) * sizeMul,
                r: layer === 0 ? sr : cr,
                g: layer === 0 ? sg : cg,
                b: layer === 0 ? sb : cb,
                r2: tr,
                g2: tg,
                b2: tb,
                colorShift: true,
                twinkle: i % 2 === 0,
                strobe: i % 6 === 0,
                maxTrail: 12,
              })
            );
          }
        }

        const coreCount = Math.round(64 + scale * 16);
        for (let i = 0; i < coreCount; i++) {
          const u = Math.random();
          const v = Math.random();
          const theta = u * Math.PI * 2;
          const phi = Math.acos(2 * v - 1);
          const speed = (65 + Math.random() * 95) * spdMul;
          pushSpark(
            makeSpark(
              x,
              y,
              Math.sin(phi) * Math.cos(theta) * speed,
              Math.sin(phi) * Math.sin(theta) * speed,
              {
                life: (1.35 + Math.random() * 0.4) * lifeMul,
                drag: 0.96,
                gravity: 118,
                size: 2.2 * sizeMul,
                r: pr,
                g: pg,
                b: pb,
                twinkle: Math.random() < 0.32,
                maxTrail: 8,
              }
            )
          );
        }
      } else if (pat === 'heart') {
        const tilt = (Math.random() - 0.5) * 0.24;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const hScale = (15.5 + Math.random() * 2.5) * spdMul;

        const outerHeart = Math.round(94 + scale * 22);
        for (let i = 0; i < outerHeart; i++) {
          const t = (i / outerHeart) * Math.PI * 2;
          const s = Math.sin(t);
          const hx = 16 * s * s * s;
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          const vx = (hx * cosT - hy * sinT) * hScale;
          const vy = (hx * sinT + hy * cosT) * hScale;
          pushSpark(
            makeSpark(x, y, vx, vy, {
              life: (1.78 + Math.random() * 0.42) * lifeMul,
              drag: 0.966,
              gravity: 96,
              size: 2.55 * sizeMul,
              r: pr,
              g: pg,
              b: pb,
              r2: sr,
              g2: sg,
              b2: sb,
              colorShift: true,
              twinkle: i % 3 === 0,
              strobe: i % 8 === 0,
              shedGlitter: i % 7 === 0,
              maxTrail: 11,
            })
          );
        }

        const innerHeart = 46;
        for (let i = 0; i < innerHeart; i++) {
          const t = (i / innerHeart) * Math.PI * 2;
          const s = Math.sin(t);
          const hx = 16 * s * s * s;
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          const vx = (hx * cosT - hy * sinT) * hScale * 0.58;
          const vy = (hx * sinT + hy * cosT) * hScale * 0.58;
          pushSpark(
            makeSpark(x, y, vx, vy, {
              life: (1.45 + Math.random() * 0.35) * lifeMul,
              drag: 0.962,
              gravity: 92,
              size: 2.0 * sizeMul,
              r: cr,
              g: cg,
              b: cb,
              r2: tr,
              g2: tg,
              b2: tb,
              colorShift: true,
              twinkle: true,
              maxTrail: 9,
            })
          );
        }
      } else if (pat === 'butterfly') {
        const tilt = (Math.random() - 0.5) * 0.32;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const bScale = (76 + Math.random() * 14) * spdMul;
        const count = Math.round(124 + scale * 28);

        for (let i = 0; i < count; i++) {
          const t = (i / count) * Math.PI * 2;
          const rVal = Math.exp(Math.sin(t)) - 2 * Math.cos(4 * t) + Math.pow(Math.sin((2 * t - Math.PI) / 24), 5);
          const bx = Math.cos(t) * rVal * bScale;
          const by = -Math.sin(t) * rVal * bScale;
          const vx = bx * cosT - by * sinT;
          const vy = bx * sinT + by * cosT;
          const wingOuter = rVal > 2.1;
          pushSpark(
            makeSpark(x, y, vx, vy, {
              life: (1.82 + Math.random() * 0.45) * lifeMul,
              drag: 0.967,
              gravity: 98,
              size: (wingOuter ? 2.55 : 1.95) * sizeMul,
              r: wingOuter ? pr : sr,
              g: wingOuter ? pg : sg,
              b: wingOuter ? pb : sb,
              r2: tr,
              g2: tg,
              b2: tb,
              colorShift: true,
              twinkle: true,
              strobe: i % 7 === 0,
              shedGlitter: wingOuter && i % 6 === 0,
              maxTrail: 12,
            })
          );
        }
      }

      if (sim.sparks.length > MAX_SPARKS) {
        sim.sparks.splice(0, sim.sparks.length - MAX_SPARKS);
      }
    };

    const drawOpticalGlare = (f: FlashBloom, w: number, h: number, exposure: number) => {
      const intensity = clamp(f.alpha / Math.max(0.01, f.initialAlpha), 0, 1);
      if (intensity <= 0.02) return;
      const expAlpha = f.alpha * exposure;

      // 1. Filmic atmospheric Tyndall scatter halo (preserves color, never clips to white blob)
      const haloR = f.radius * 1.28;
      const halo = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, haloR);
      halo.addColorStop(0, `rgba(255, 253, 242, ${(expAlpha * 0.78).toFixed(3)})`);
      halo.addColorStop(0.11, `rgba(${f.r}, ${f.g}, ${f.b}, ${(expAlpha * 0.38).toFixed(3)})`);
      halo.addColorStop(0.36, `rgba(${f.r}, ${f.g}, ${f.b}, ${(expAlpha * 0.12).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(f.x, f.y, haloR, 0, Math.PI * 2);
      ctx.fill();

      if (!sim.glareEnabled || !f.hasLensFlare) return;

      const flareStrength =
        Math.pow(intensity, 1.45) * clamp(0.62 + f.scale * 0.26, 0.65, 1.2) * exposure;

      // 2. Cinema Anamorphic Horizontal Lens Streak
      const streakHalfW = (125 + f.scale * 110) * (0.62 + 0.38 * intensity);
      const streakH = Math.max(1.8, (2.6 + f.scale * 1.1) * intensity);

      const streakGrad = ctx.createLinearGradient(f.x - streakHalfW, f.y, f.x + streakHalfW, f.y);
      streakGrad.addColorStop(0, 'rgba(0,0,0,0)');
      streakGrad.addColorStop(0.3, `rgba(${f.r}, ${f.g}, ${f.b}, ${(0.18 * flareStrength).toFixed(3)})`);
      streakGrad.addColorStop(0.5, `rgba(255, 253, 244, ${(0.64 * flareStrength).toFixed(3)})`);
      streakGrad.addColorStop(0.7, `rgba(${f.r}, ${f.g}, ${f.b}, ${(0.18 * flareStrength).toFixed(3)})`);
      streakGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = streakGrad;
      ctx.fillRect(f.x - streakHalfW, f.y - streakH * 0.5, streakHalfW * 2, streakH);

      // Subtle cinema cyan-blue optical coating wing on bright shells
      const coatHalfW = streakHalfW * 1.24;
      const coatGrad = ctx.createLinearGradient(f.x - coatHalfW, f.y, f.x + coatHalfW, f.y);
      coatGrad.addColorStop(0, 'rgba(0,0,0,0)');
      coatGrad.addColorStop(0.35, `rgba(110, 200, 255, ${(0.14 * flareStrength).toFixed(3)})`);
      coatGrad.addColorStop(0.5, `rgba(215, 240, 255, ${(0.24 * flareStrength).toFixed(3)})`);
      coatGrad.addColorStop(0.65, `rgba(110, 200, 255, ${(0.14 * flareStrength).toFixed(3)})`);
      coatGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = coatGrad;
      ctx.fillRect(f.x - coatHalfW, f.y - streakH * 0.24, coatHalfW * 2, streakH * 0.48);

      // 3. 6-Point Camera Aperture Diffraction Starburst
      const rayLen = (48 + f.scale * 34) * (0.45 + 0.55 * intensity);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.rotate(f.starAngle);
      for (let arm = 0; arm < 3; arm++) {
        ctx.save();
        ctx.rotate((arm * Math.PI) / 3);
        const armGrad = ctx.createLinearGradient(-rayLen, 0, rayLen, 0);
        armGrad.addColorStop(0, 'rgba(0,0,0,0)');
        armGrad.addColorStop(0.38, `rgba(${f.r}, ${f.g}, ${f.b}, ${(0.24 * flareStrength).toFixed(3)})`);
        armGrad.addColorStop(0.5, `rgba(255, 254, 248, ${(0.68 * flareStrength).toFixed(3)})`);
        armGrad.addColorStop(0.62, `rgba(${f.r}, ${f.g}, ${f.b}, ${(0.24 * flareStrength).toFixed(3)})`);
        armGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = armGrad;
        ctx.fillRect(-rayLen, -0.85, rayLen * 2, 1.7);
        ctx.restore();
      }
      ctx.restore();

      // 4. Chromatic Optical Lens Ghost Orbs along lens axis through stage center
      if (flareStrength > 0.18 && f.scale >= 0.95) {
        const cx = w * 0.5;
        const cy = (h - WATER_HEIGHT) * 0.48;
        const dx = cx - f.x;
        const dy = cy - f.y;

        const gx1 = cx + dx * 0.34;
        const gy1 = cy + dy * 0.34;
        const gr1 = 15 + f.scale * 8;
        const g1 = ctx.createRadialGradient(gx1, gy1, 1, gx1, gy1, gr1);
        g1.addColorStop(0, `rgba(${f.r}, ${f.g}, ${f.b}, ${(0.07 * flareStrength).toFixed(3)})`);
        g1.addColorStop(0.75, `rgba(120, 210, 255, ${(0.05 * flareStrength).toFixed(3)})`);
        g1.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g1;
        ctx.beginPath();
        ctx.arc(gx1, gy1, gr1, 0, Math.PI * 2);
        ctx.fill();

        const gx2 = cx + dx * 0.78;
        const gy2 = cy + dy * 0.78;
        const gr2 = 22 + f.scale * 13;
        ctx.strokeStyle = `rgba(${f.r}, ${f.g}, ${f.b}, ${(0.07 * flareStrength).toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(gx2, gy2, gr2, 0, Math.PI * 2);
        ctx.stroke();

        const gx3 = cx + dx * 1.12;
        const gy3 = cy + dy * 1.12;
        const gr3 = 5.5 + f.scale * 3;
        ctx.fillStyle = `rgba(180, 235, 255, ${(0.075 * flareStrength).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(gx3, gy3, gr3, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawVolumetricSmokeLayer = (exposure: number) => {
      if (!sim.smokeEnabled || sim.smokes.length === 0) return;

      // Pass A: Dark twilight gunpowder smoke body (veils background stars realistically)
      for (let i = 0; i < sim.smokes.length; i++) {
        const sm = sim.smokes[i];
        const t = sm.age / sm.life;
        const fadeIn = clamp(t / 0.09, 0, 1);
        const fadeOut = Math.pow(1 - t, 1.35);
        const density = sm.baseDensity * fadeIn * fadeOut;
        if (density <= 0.006) continue;

        ctx.save();
        ctx.translate(sm.x, sm.y);
        ctx.rotate(sm.rot);
        ctx.globalAlpha = density * (sm.isTrail ? 0.42 : 0.62);
        const rx = sm.radius * sm.stretchX;
        const ry = sm.radius;
        ctx.drawImage(atlas.darkSmoke[sm.variant], -rx, -ry, rx * 2, ry * 2);
        ctx.restore();
      }

      // Pass B: Filmic 'screen' volumetric scattering — illuminates smoke softly with ZERO white-out blowout!
      if (sim.lights.length === 0 && sim.flashes.length === 0) return;

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      for (let i = 0; i < sim.smokes.length; i++) {
        const sm = sim.smokes[i];
        const t = sm.age / sm.life;
        const fadeIn = clamp(t / 0.07, 0, 1);
        const fadeOut = Math.pow(1 - t, 1.2);
        const density = sm.baseDensity * fadeIn * fadeOut;
        if (density <= 0.008) continue;

        let bestTint: SmokeTintKey | null = null;
        let bestEnergy = 0;
        let secondTint: SmokeTintKey | null = null;
        let secondEnergy = 0;

        for (let l = 0; l < sim.lights.length; l++) {
          const lt = sim.lights[l];
          const ltFade = Math.pow(1 - lt.age / lt.life, 1.45);
          if (ltFade <= 0.01) continue;
          const dx = sm.x - lt.x;
          const dy = sm.y - lt.y;
          const distSq = dx * dx + dy * dy;
          const range = lt.radius + sm.radius * 0.7;
          if (distSq >= range * range) continue;
          const falloff = 1 - Math.sqrt(distSq) / range;
          const energy = falloff * falloff * lt.intensity * ltFade * 0.52;
          if (energy > bestEnergy) {
            secondTint = bestTint;
            secondEnergy = bestEnergy;
            bestTint = lt.tint;
            bestEnergy = energy;
          } else if (energy > secondEnergy) {
            secondTint = lt.tint;
            secondEnergy = energy;
          }
        }

        for (let fIdx = 0; fIdx < sim.flashes.length; fIdx++) {
          const fl = sim.flashes[fIdx];
          if (fl.alpha <= 0.05) continue;
          const dx = sm.x - fl.x;
          const dy = sm.y - fl.y;
          const range = fl.maxRadius * 1.3 + sm.radius;
          const distSq = dx * dx + dy * dy;
          if (distSq >= range * range) continue;
          const falloff = 1 - Math.sqrt(distSq) / range;
          const energy = falloff * falloff * fl.alpha * 0.62;
          if (energy > bestEnergy) {
            secondTint = bestTint;
            secondEnergy = bestEnergy;
            bestTint = fl.tint;
            bestEnergy = energy;
          } else if (energy > secondEnergy) {
            secondTint = fl.tint;
            secondEnergy = energy;
          }
        }

        if (bestTint && bestEnergy > 0.015) {
          const rx = sm.radius * sm.stretchX;
          const ry = sm.radius;
          ctx.save();
          ctx.translate(sm.x, sm.y);
          ctx.rotate(sm.rot);

          ctx.globalAlpha = clamp(density * bestEnergy * 0.78 * exposure, 0, 0.28);
          ctx.drawImage(atlas.litSmoke[bestTint][sm.variant], -rx, -ry, rx * 2, ry * 2);

          if (secondTint && secondTint !== bestTint && secondEnergy > 0.04) {
            ctx.globalAlpha = clamp(density * secondEnergy * 0.45 * exposure, 0, 0.16);
            ctx.drawImage(atlas.litSmoke[secondTint][sm.variant], -rx, -ry, rx * 2, ry * 2);
          }
          ctx.restore();
        }
      }

      ctx.restore();
    };

    const drawSkylineAndWater = (w: number, h: number) => {
      const horizonY = h - WATER_HEIGHT;

      // Atmospheric coastal horizon mist illuminated by active bursts (zero hard cutoff)
      const mistH = Math.min(horizonY, h * 0.38);
      const baseMist = ctx.createLinearGradient(0, horizonY - mistH, 0, horizonY);
      baseMist.addColorStop(0, 'rgba(10, 18, 34, 0)');
      baseMist.addColorStop(0.55, 'rgba(14, 24, 44, 0.12)');
      baseMist.addColorStop(1, 'rgba(18, 30, 52, 0.34)');
      ctx.fillStyle = baseMist;
      ctx.fillRect(0, horizonY - mistH, w, mistH);

      if (sim.skyFlashIntensity > 0.005) {
        const glowRadius = Math.min(w * 0.58, horizonY * 0.92);
        const horizonGlow = ctx.createRadialGradient(
          w * sim.skyFlashX,
          horizonY,
          16,
          w * sim.skyFlashX,
          horizonY,
          glowRadius
        );
        horizonGlow.addColorStop(
          0,
          `rgba(${sim.skyFlashR}, ${sim.skyFlashG}, ${sim.skyFlashB}, ${(sim.skyFlashIntensity * 0.5).toFixed(3)})`
        );
        horizonGlow.addColorStop(
          0.45,
          `rgba(${sim.skyFlashR}, ${sim.skyFlashG}, ${sim.skyFlashB}, ${(sim.skyFlashIntensity * 0.16).toFixed(3)})`
        );
        horizonGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = horizonGlow;
        ctx.fillRect(0, 0, w, horizonY);
      }

      // Waterfront mortar launch muzzle flashes right behind the skyline
      if (sim.launchFlashes.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < sim.launchFlashes.length; i++) {
          const lf = sim.launchFlashes[i];
          const lg = ctx.createRadialGradient(lf.x, horizonY, 1, lf.x, horizonY, lf.radius);
          lg.addColorStop(0, `rgba(255, 245, 210, ${(lf.alpha * 0.85).toFixed(3)})`);
          lg.addColorStop(0.42, `rgba(255, 148, 66, ${(lf.alpha * 0.45).toFixed(3)})`);
          lg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = lg;
          ctx.beginPath();
          ctx.arc(lf.x, horizonY, lf.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // City skyline silhouettes with directional firework bounce rim light
      for (let i = 0; i < SKYLINE_BUILDINGS.length; i++) {
        const b = SKYLINE_BUILDINGS[i];
        const bx = Math.floor(b.nx * w);
        const bw = Math.max(10, Math.ceil(b.nw * w));
        const bh = Math.max(20, Math.floor(b.nh * h));
        const by = horizonY - bh;

        ctx.fillStyle = '#05070d';
        ctx.fillRect(bx, by, bw, bh);

        if (b.hasSetback && bw >= 16) {
          const crownW = Math.floor(bw * 0.62);
          const crownH = Math.max(6, Math.floor(bh * 0.14));
          const crownX = bx + Math.floor((bw - crownW) * 0.5);
          ctx.fillRect(crownX, by - crownH, crownW, crownH);

          if (b.hasSpire) {
            const spireX = bx + Math.floor(bw * 0.5);
            const spireTop = by - crownH - Math.max(12, Math.floor(bh * 0.22));
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(spireX, by - crownH);
            ctx.lineTo(spireX, spireTop);
            ctx.stroke();

            const blink = 0.35 + 0.65 * Math.max(0, Math.sin(sim.time * 2.6 + i));
            ctx.fillStyle = `rgba(255, 91, 55, ${blink.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(spireX, spireTop, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Rooftop bounce light proportional to proximity to active detonation
        if (sim.skyFlashIntensity > 0.015) {
          const distFactor = clamp(1 - Math.abs(b.nx + b.nw * 0.5 - sim.skyFlashX) * 1.4, 0.25, 1);
          ctx.fillStyle = `rgba(${sim.skyFlashR}, ${sim.skyFlashG}, ${sim.skyFlashB}, ${(
            sim.skyFlashIntensity *
            0.78 *
            distFactor
          ).toFixed(3)})`;
          ctx.fillRect(bx, by, bw, 1.5);
        } else {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
          ctx.fillRect(bx, by, bw, 1);
        }

        // Warm architectural windows
        const padX = 4;
        const padY = 5;
        const innerW = bw - padX * 2;
        const innerH = bh - padY * 2;
        if (innerW >= 6 && innerH >= 9) {
          const stepX = Math.max(5, Math.floor(innerW / Math.min(b.cols, 6)));
          const stepY = Math.max(6, Math.floor(innerH / Math.min(b.rows, 9)));
          let seed = b.windowSeed;
          for (let wy = by + padY; wy < horizonY - 5; wy += stepY) {
            for (let wx = bx + padX; wx < bx + bw - padX - 2; wx += stepX) {
              seed = (seed * 1664525 + 1013904223) >>> 0;
              const rVal = (seed & 255) / 255;
              if (rVal < 0.2) {
                ctx.fillStyle =
                  rVal < 0.14 ? 'rgba(253, 224, 150, 0.24)' : 'rgba(186, 230, 253, 0.16)';
                ctx.fillRect(wx, wy, 2, 2.5);
              }
            }
          }
        }
      }

      // Harbor Mirror Bay Water Strip
      const waterGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      waterGrad.addColorStop(0, '#070e1f');
      waterGrad.addColorStop(0.45, '#040814');
      waterGrad.addColorStop(1, '#020409');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, horizonY, w, WATER_HEIGHT);

      // Rich shimmering colored water reflections of lights, flashes & active sparks
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < sim.lights.length; i++) {
        const lt = sim.lights[i];
        const ltFade = Math.pow(1 - lt.age / lt.life, 1.35);
        if (ltFade <= 0.02) continue;
        const rw = Math.min(240, lt.radius * 0.62);
        const rg = ctx.createLinearGradient(lt.x - rw, horizonY, lt.x + rw, horizonY);
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(0.5, `rgba(${lt.r}, ${lt.g}, ${lt.b}, ${(ltFade * 0.26).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        for (let row = 0; row < 6; row++) {
          const ry = horizonY + 3 + row * 7.2;
          const waveShift = Math.sin(sim.time * 4.2 + row * 1.45 + i) * (5 + row * 2.2);
          ctx.fillRect(lt.x - rw + waveShift, ry, rw * 2, 2.6);
        }
      }

      for (let i = 0; i < sim.flashes.length; i++) {
        const f = sim.flashes[i];
        const rw = Math.min(280, f.maxRadius * 1.05);
        const rg = ctx.createLinearGradient(f.x - rw, horizonY, f.x + rw, horizonY);
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(0.5, `rgba(${f.r}, ${f.g}, ${f.b}, ${(f.alpha * 0.36).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        for (let row = 0; row < 5; row++) {
          const ry = horizonY + 2 + row * 8.5;
          const waveShift = Math.sin(sim.time * 5.2 + row * 1.6 + i) * (6 + row * 2.4);
          ctx.fillRect(f.x - rw + waveShift, ry, rw * 2, 3.2);
        }
      }

      // Launch flash reflection on shoreline water
      for (let i = 0; i < sim.launchFlashes.length; i++) {
        const lf = sim.launchFlashes[i];
        ctx.fillStyle = `rgba(255, 196, 110, ${(lf.alpha * 0.38).toFixed(3)})`;
        ctx.fillRect(lf.x - 18, horizonY + 2, 36, 4);
        ctx.fillRect(lf.x - 10, horizonY + 9, 20, 2.5);
      }

      // Sampled spark shimmer streaks on the bay surface
      const sampleStep = Math.max(1, Math.floor(sim.sparks.length / 85));
      for (let i = 0; i < sim.sparks.length; i += sampleStep) {
        const s = sim.sparks[i];
        const lifeFrac = 1 - s.age / s.life;
        if (lifeFrac < 0.14) continue;
        const distFromHorizon = Math.max(8, horizonY - s.y);
        const ry = horizonY + 4 + (distFromHorizon / Math.max(1, horizonY)) * (WATER_HEIGHT - 8);
        const rippleW = 8 + lifeFrac * 20;
        const shift = Math.sin(sim.time * 6 + i) * 3.5;
        ctx.fillStyle = `rgba(${s.r}, ${s.g}, ${s.b}, ${(lifeFrac * 0.24).toFixed(3)})`;
        ctx.fillRect(s.x - rippleW * 0.5 + shift, ry, rippleW, 1.6);
      }

      ctx.restore();

      // Subtle waterfront shoreline hairline
      ctx.fillStyle = 'rgba(186, 230, 253, 0.16)';
      ctx.fillRect(0, horizonY, w, 1);
    };

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      if (sim.inView) {
        const w = sim.width;
        const h = sim.height;
        sim.time += dt;
        // Gently undulating coastal night breeze
        sim.windX = 14 + Math.sin(sim.time * 0.28) * 9;
        sim.shakePower = Math.max(0, sim.shakePower - dt * 10);

        // Drain scheduled salvo rockets
        for (let i = sim.scheduled.length - 1; i >= 0; i--) {
          sim.scheduled[i].delay -= dt;
          if (sim.scheduled[i].delay <= 0) {
            const item = sim.scheduled[i];
            sim.scheduled.splice(i, 1);
            launchRocketTo(item.normX * w, item.normY * h, item.pattern, item.scaleBoost ?? 1);
          }
        }

        // Celebratory auto-show cadence
        if (sim.autoShow) {
          sim.autoCooldown -= dt;
          if (sim.autoCooldown <= 0) {
            const nx = 0.18 + Math.random() * 0.64;
            const ny = 0.18 + Math.random() * 0.27;
            launchRocketTo(nx * w, ny * h);
            if (Math.random() < 0.34) {
              const nx2 = clamp(nx + (Math.random() < 0.5 ? -0.25 : 0.25), 0.15, 0.85);
              sim.scheduled.push({
                delay: 0.28 + Math.random() * 0.22,
                normX: nx2,
                normY: 0.19 + Math.random() * 0.24,
                pattern: pickConcretePattern(sim.pattern),
              });
            }
            sim.autoCooldown = 1.48 + Math.random() * 0.85;
          }
        }

        sim.skyFlashIntensity = Math.max(0, sim.skyFlashIntensity - dt * 0.42);

        // Update ascending rockets + exhaust trail smoke wisps
        for (let i = sim.rockets.length - 1; i >= 0; i--) {
          const r = sim.rockets[i];
          r.age += dt;
          r.vy += ROCKET_GRAVITY * dt;
          const wobbleVx = Math.cos(r.age * 16 + r.wobblePhase) * r.wobbleAmp;
          r.x += (r.vx + wobbleVx) * dt;
          r.y += r.vy * dt;
          r.trail.push([r.x, r.y]);
          if (r.trail.length > 16) r.trail.shift();

          // Exhaust ember sparks
          if (Math.random() < 0.78 && sim.sparks.length < MAX_SPARKS) {
            sim.sparks.push(
              makeSpark(
                r.x + (Math.random() - 0.5) * 3,
                r.y + (Math.random() - 0.5) * 3,
                -r.vx * 0.08 + (Math.random() - 0.5) * 34,
                -r.vy * 0.08 + 24 + Math.random() * 28,
                {
                  life: 0.24 + Math.random() * 0.24,
                  drag: 0.94,
                  gravity: 115,
                  size: 1.3,
                  r: 255,
                  g: 224,
                  b: 146,
                  maxTrail: 4,
                }
              )
            );
          }

          // Curling ascent smoke wisps
          r.smokeTimer += dt;
          if (sim.smokeEnabled && r.smokeTimer >= 0.085 && sim.smokes.length < MAX_SMOKES) {
            r.smokeTimer = 0;
            sim.smokes.push({
              x: r.x,
              y: r.y + 4,
              vx: sim.windX * 0.25 + (Math.random() - 0.5) * 10,
              vy: -6 - Math.random() * 8,
              radius: 10,
              targetRadius: 34 + Math.random() * 14,
              age: 0,
              life: 3.4 + Math.random() * 1.6,
              baseDensity: 0.24,
              rot: Math.random() * Math.PI * 2,
              vrot: (Math.random() - 0.5) * 0.22,
              variant: Math.floor(Math.random() * SMOKE_VARIANTS),
              stretchX: 1.12,
              isTrail: true,
            });
          }

          if (r.age >= r.flightTime) {
            sim.rockets.splice(i, 1);
            detonateRocket(r);
          }
        }

        // Update flashes, dynamic burst lights, shockwaves & waterfront launch flashes
        for (let i = sim.flashes.length - 1; i >= 0; i--) {
          const f = sim.flashes[i];
          f.radius += (f.maxRadius - f.radius) * Math.min(1, dt * 9.5);
          f.alpha -= dt * 2.15;
          if (f.alpha <= 0.01) sim.flashes.splice(i, 1);
        }

        for (let i = sim.lights.length - 1; i >= 0; i--) {
          const lt = sim.lights[i];
          lt.age += dt;
          lt.y += dt * 14; // Light center gently follows drooping petals
          lt.x += sim.windX * 0.22 * dt;
          if (lt.age >= lt.life) sim.lights.splice(i, 1);
        }

        for (let i = sim.shockwaves.length - 1; i >= 0; i--) {
          const sw = sim.shockwaves[i];
          sw.radius += (sw.maxRadius - sw.radius) * Math.min(1, dt * 9.5);
          sw.alpha -= dt * 1.15;
          if (sw.alpha <= 0.008) sim.shockwaves.splice(i, 1);
        }

        for (let i = sim.launchFlashes.length - 1; i >= 0; i--) {
          const lf = sim.launchFlashes[i];
          lf.alpha -= dt * 4.5;
          if (lf.alpha <= 0.01) sim.launchFlashes.splice(i, 1);
        }

        // Update billowing volumetric smoke puffs
        const smokeDamp = Math.pow(0.955, dt * 60);
        for (let i = sim.smokes.length - 1; i >= 0; i--) {
          const sm = sim.smokes[i];
          sm.age += dt;
          if (sm.age >= sm.life) {
            sim.smokes.splice(i, 1);
            continue;
          }
          sm.vx = sm.vx * smokeDamp + (sim.windX - sm.vx) * Math.min(1, dt * 0.45);
          sm.vy = sm.vy * smokeDamp - 2.6 * dt; // Gentle warm smoke buoyancy
          sm.x += sm.vx * dt;
          sm.y += sm.vy * dt;
          sm.radius += (sm.targetRadius - sm.radius) * Math.min(1, dt * 0.72);
          sm.rot += sm.vrot * dt;
        }

        // Update sparks + glitter shedding + secondary crossette/crackle splits
        const dt60 = dt * 60;
        for (let i = sim.sparks.length - 1; i >= 0; i--) {
          const s = sim.sparks[i];
          s.age += dt;

          // Shed tiny lingering gold/silver glitter micro-sparks in flight
          if (
            s.shedGlitter &&
            s.age > 0.16 &&
            s.age < s.life * 0.78 &&
            Math.random() < dt * 7.5 &&
            sim.sparks.length < MAX_SPARKS
          ) {
            sim.sparks.push(
              makeSpark(
                s.x + (Math.random() - 0.5) * 4,
                s.y + (Math.random() - 0.5) * 4,
                s.vx * 0.12 + (Math.random() - 0.5) * 26,
                s.vy * 0.12 + (Math.random() - 0.5) * 22,
                {
                  life: 0.45 + Math.random() * 0.45,
                  drag: 0.91,
                  gravity: 38,
                  size: 1.05,
                  r: 255,
                  g: 232,
                  b: 168,
                  twinkle: true,
                  strobe: true,
                  isGlitter: true,
                  maxTrail: 2,
                }
              )
            );
          }

          // Secondary mid-air split burst
          if (s.splitAt > 0 && s.age >= s.splitAt) {
            s.splitAt = 0;
            const childCount = s.splitCount || 5;
            if (sim.sparks.length < MAX_SPARKS - childCount) {
              sim.flashes.push({
                x: s.x,
                y: s.y,
                radius: 4,
                maxRadius: 48,
                alpha: 0.62,
                initialAlpha: 0.62,
                scale: 0.55,
                r: 255,
                g: 248,
                b: 224,
                tint: 'gold',
                hasLensFlare: false,
                starAngle: 0,
              });
              if (sim.soundEnabled && now - sim.lastCrackleAudio > 45) {
                sim.lastCrackleAudio = now;
                audioRef.current?.playCrackle(s.x / Math.max(1, w));
              }
              for (let c = 0; c < childCount; c++) {
                const a = (c / childCount) * Math.PI * 2 + Math.random() * 0.45;
                const sp = 75 + Math.random() * 95;
                sim.sparks.push(
                  makeSpark(s.x, s.y, s.vx * 0.35 + Math.cos(a) * sp, s.vy * 0.35 + Math.sin(a) * sp, {
                    life: 0.72 + Math.random() * 0.38,
                    drag: 0.955,
                    gravity: 135,
                    size: 1.85,
                    r: 255,
                    g: 246,
                    b: 214,
                    r2: s.r,
                    g2: s.g,
                    b2: s.b,
                    colorShift: true,
                    twinkle: true,
                    strobe: true,
                    maxTrail: 9,
                  })
                );
              }
            }
            sim.sparks.splice(i, 1);
            continue;
          }

          if (s.age >= s.life) {
            sim.sparks.splice(i, 1);
            continue;
          }
          const damp = Math.pow(s.drag, dt60);
          s.vx = s.vx * damp + sim.windX * (s.isGlitter ? 0.42 : 0.08) * dt;
          s.vy = s.vy * damp + s.gravity * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.trail.push([s.x, s.y]);
          if (s.trail.length > s.maxTrail) s.trail.shift();
        }

        // --- RENDER CINEMATIC FRAME ---
        ctx.save();
        if (sim.shakePower > 0.08) {
          const sx = (Math.random() - 0.5) * sim.shakePower;
          const sy = (Math.random() - 0.5) * sim.shakePower;
          ctx.translate(sx, sy);
        }

        // 1. Deep photographic twilight-to-midnight sky backdrop
        const skyGrad = ctx.createLinearGradient(0, 0, 0, h - WATER_HEIGHT);
        skyGrad.addColorStop(0, '#02040a');
        skyGrad.addColorStop(0.52, '#060d1c');
        skyGrad.addColorStop(1, '#101d34');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(-6, -6, w + 12, h + 12);

        // 2. Ambient sky illumination wash centered on active bursts
        if (sim.skyFlashIntensity > 0.004) {
          const flashWash = ctx.createRadialGradient(
            w * sim.skyFlashX,
            h * 0.28,
            10,
            w * sim.skyFlashX,
            h * 0.34,
            Math.max(w, h) * 0.88
          );
          flashWash.addColorStop(
            0,
            `rgba(${sim.skyFlashR}, ${sim.skyFlashG}, ${sim.skyFlashB}, ${(sim.skyFlashIntensity * 0.54).toFixed(3)})`
          );
          flashWash.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = flashWash;
          ctx.fillRect(0, 0, w, h);
        }

        // 3. Twinkling starfield
        for (let i = 0; i < SKY_STARS.length; i++) {
          const st = SKY_STARS[i];
          const tw = 0.55 + 0.45 * Math.sin(sim.time * st.speed + st.phase);
          ctx.fillStyle = `rgba(226, 238, 255, ${(st.baseAlpha * tw).toFixed(3)})`;
          ctx.fillRect(st.nx * w, st.ny * h, st.size, st.size);
        }

        // 4. Subtle drifting high-altitude horizon clouds illuminated by fireworks
        for (let i = 0; i < HORIZON_CLOUDS.length; i++) {
          const cl = HORIZON_CLOUDS[i];
          const cx = ((cl.nx + sim.time * cl.speed) % 1.3 - 0.15) * w;
          const cy = cl.ny * (h - WATER_HEIGHT);
          ctx.save();
          ctx.globalAlpha = cl.alpha + sim.skyFlashIntensity * 0.18;
          ctx.drawImage(
            atlas.darkSmoke[cl.variant],
            cx - cl.scaleX * 0.5,
            cy - cl.scaleY * 0.5,
            cl.scaleX,
            cl.scaleY
          );
          ctx.restore();
        }

        // Compute filmic auto-exposure compression so multi-shell salvos stay crisp & colorful (zero white-out!)
        let sceneEnergy = 0;
        for (let i = 0; i < sim.flashes.length; i++) sceneEnergy += sim.flashes[i].alpha;
        for (let i = 0; i < sim.lights.length; i++) {
          sceneEnergy += (1 - sim.lights[i].age / sim.lights[i].life) * 0.35;
        }
        const exposure = 1 / (1 + Math.max(0, sceneEnergy - 1.1) * 0.34);

        // 5. Volumetric billowing firework smoke + real-time internal scattering illumination!
        drawVolumetricSmokeLayer(exposure);

        // 6. Additive layer: shockwaves, HDR optical glare/lens flares, rockets & incandescent sparks
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Acoustic shockwave rings on large shells
        for (let i = 0; i < sim.shockwaves.length; i++) {
          const sw = sim.shockwaves[i];
          ctx.strokeStyle = `rgba(${sw.r}, ${sw.g}, ${sw.b}, ${(sw.alpha * exposure).toFixed(3)})`;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
          ctx.stroke();
        }

        // HDR flashes + Anamorphic streaks + 6-point diffraction starbursts + Optical ghost rings
        for (let i = 0; i < sim.flashes.length; i++) {
          drawOpticalGlare(sim.flashes[i], w, h, exposure);
        }

        // Ascending rockets with burning fuse halo
        for (let i = 0; i < sim.rockets.length; i++) {
          const r = sim.rockets[i];
          const len = r.trail.length;
          if (len >= 2) {
            ctx.strokeStyle = 'rgba(255, 224, 152, 0.78)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(r.trail[0][0], r.trail[0][1]);
            for (let k = 1; k < len; k++) {
              ctx.lineTo(r.trail[k][0], r.trail[k][1]);
            }
            ctx.stroke();
          }

          ctx.globalAlpha = 0.95;
          ctx.drawImage(atlas.sparkGlow, r.x - 14, r.y - 14, 28, 28);
          ctx.globalAlpha = 1;
        }

        // Incandescent sparks with blackbody ignition-to-ember color cooling & soft optical bloom
        for (let i = 0; i < sim.sparks.length; i++) {
          const s = sim.sparks[i];
          const progress = s.age / s.life;
          let alpha = Math.pow(1 - progress, s.isGlitter ? 1.05 : 1.25);

          if (s.strobe && progress > 0.3) {
            const flash = Math.sin(sim.time * 46 + i * 2.3);
            if (flash < 0.14) alpha *= 0.14;
            else alpha = Math.min(1, alpha * 1.4);
          } else if (s.twinkle && progress > 0.48) {
            alpha *= 0.32 + 0.68 * Math.abs(Math.sin(sim.time * 30 + i * 1.7));
          }
          if (alpha <= 0.015) continue;

          // Blackbody thermal color curve: white-hot ignition -> vivid salt hue -> late color shift -> ember cooling
          let cr = s.r;
          let cg = s.g;
          let cb = s.b;
          if (s.colorShift && progress > 0.36) {
            const mix = clamp((progress - 0.36) / 0.5, 0, 1);
            cr = Math.round(s.r + (s.r2 - s.r) * mix);
            cg = Math.round(s.g + (s.g2 - s.g) * mix);
            cb = Math.round(s.b + (s.b2 - s.b) * mix);
          }
          if (progress < 0.09) {
            const hot = 1 - progress / 0.09;
            cr = Math.round(cr + (255 - cr) * hot * 0.72);
            cg = Math.round(cg + (252 - cg) * hot * 0.72);
            cb = Math.round(cb + (242 - cb) * hot * 0.72);
          } else if (progress > 0.78 && !s.isGlitter) {
            const cool = (progress - 0.78) / 0.22;
            cr = Math.round(cr * (1 - cool * 0.12) + 235 * cool * 0.12);
            cg = Math.round(cg * (1 - cool * 0.38) + 110 * cool * 0.22);
            cb = Math.round(cb * (1 - cool * 0.55));
          }

          const tLen = s.trail.length;
          if (!s.isGlitter && tLen >= 2) {
            const mid = Math.max(1, Math.floor(tLen * 0.5));
            const lw = Math.max(1.0, s.size * (1.06 - progress * 0.42));

            // Back half ember tail
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(alpha * 0.32).toFixed(3)})`;
            ctx.lineWidth = lw * 0.7;
            ctx.beginPath();
            ctx.moveTo(s.trail[0][0], s.trail[0][1]);
            for (let k = 1; k <= mid; k++) {
              ctx.lineTo(s.trail[k][0], s.trail[k][1]);
            }
            ctx.stroke();

            // Front half incandescent filament
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(alpha * 0.92).toFixed(3)})`;
            ctx.lineWidth = lw;
            ctx.beginPath();
            ctx.moveTo(s.trail[mid - 1][0], s.trail[mid - 1][1]);
            for (let k = mid; k < tLen; k++) {
              ctx.lineTo(s.trail[k][0], s.trail[k][1]);
            }
            ctx.stroke();
          }

          // Crisp spark head with selective soft optical bloom (fast & non-clipping)
          const tipR = Math.max(0.95, s.size * (1.08 - progress * 0.42));
          const sparkExp = 0.65 + 0.35 * exposure;
          if (!s.isGlitter && sim.glareEnabled && tipR >= 1.75 && alpha > 0.32) {
            const gs = tipR * 4.4;
            ctx.globalAlpha = clamp(alpha * 0.56 * sparkExp, 0, 0.72);
            ctx.drawImage(atlas.sparkGlow, s.x - gs * 0.5, s.y - gs * 0.5, gs, gs);
            ctx.globalAlpha = 1;
          } else {
            ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${(alpha * 0.28 * sparkExp).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(s.x, s.y, tipR * 1.85, 0, Math.PI * 2);
            ctx.fill();
          }

          ctx.fillStyle = `rgba(255, 252, 240, ${(alpha * 0.9 * sparkExp).toFixed(3)})`;
          ctx.fillRect(s.x - tipR * 0.55, s.y - tipR * 0.55, tipR * 1.1, tipR * 1.1);
        }

        ctx.restore();

        // 7. Crisp city skyline silhouette, waterfront launch glow & mirror bay reflections
        drawSkylineAndWater(w, h);

        // 8. Subtle photographic edge vignette for optical lens depth
        const vig = ctx.createRadialGradient(w * 0.5, h * 0.46, Math.min(w, h) * 0.32, w * 0.5, h * 0.5, Math.max(w, h) * 0.76);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(2, 4, 10, 0.44)');
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);

        ctx.restore();

        if (now - sim.lastHudSync > 120) {
          sim.lastHudSync = now;
          setHudSparks(sim.sparks.length);
          setHudSmokes(sim.smokes.length);
          setHudLaunched(sim.totalLaunched);
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [launchRocketTo, pickConcretePattern]);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (simRef.current.soundEnabled) {
      if (!audioRef.current) audioRef.current = new PyrotechnicAudio();
      audioRef.current.unlock();
    }
    launchRocketTo(x, y);
    setHudLaunched(simRef.current.totalLaunched);
  };

  const renderPatternIcon = (key: ShellPattern) => {
    switch (key) {
      case 'peony':
        return <Sun size={12} />;
      case 'kamuro':
        return <Sparkles size={12} />;
      case 'crossette':
        return <Zap size={12} />;
      case 'palm':
        return <Trees size={12} />;
      case 'saturn':
        return <Orbit size={12} />;
      case 'heart':
        return <Heart size={12} />;
      case 'butterfly':
        return <Flower2 size={12} />;
      case 'mixed':
        return <Flame size={12} />;
    }
  };

  const activePatternMeta = PATTERN_OPTIONS.find((p) => p.key === pattern) ?? PATTERN_OPTIONS[7];

  return (
    <section ref={sectionRef} id="fireworks" className="fireworks-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 50 / 50 标本终极压轴 · 电影级物理烟花庆典 · CINEMATIC FIREWORKS FINALE
            </div>
            <h2 className="specimen-title">
              电影级物理烟花庆典 <span className="serif-italic">Grand Fireworks</span>
            </h2>
          </div>
          <p className="specimen-desc">
            50 标本压轴海湾夜空舞台：搭载实时体积照明烟雾（随海风飘散并被邻近爆炸从内部点亮）、电影宽银幕横向眩光、6 芒光圈衍射星芒与镜头鬼影，搭配 3–24 寸尺玉口径与黑体冷却星尘拖尾。
          </p>
        </div>

        <div className="fireworks-toolbar">
          <div className="mode-pills fireworks-pattern-pills" role="tablist" aria-label="烟花弹礼花类型">
            {PATTERN_OPTIONS.map((opt) => {
              const isSelected = pattern === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`mode-pill fireworks-pattern-pill ${isSelected ? opt.activeClass : ''}`}
                  onClick={() => setPattern(opt.key)}
                >
                  <span className={`fireworks-swatch ${opt.swatchClass}`} />
                  {renderPatternIcon(opt.key)}
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Size Caliber Selector + Realism FX Toggles + Salvo Controls */}
        <div className="fireworks-subbar">
          <div className="fireworks-caliber-group">
            <span className="mono fireworks-caliber-label">礼花口径</span>
            <div className="fireworks-caliber-pills">
              {CALIBER_PRESETS.map((preset) => {
                const isActive = Math.abs(sizeScale - preset.scale) < 0.08;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className={`fireworks-caliber-btn ${isActive ? 'active' : ''}`}
                    onClick={() => setSizeScale(preset.scale)}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <label className="fireworks-slider-wrap">
              <span className="mono">缩放</span>
              <input
                type="range"
                min={0.65}
                max={2.45}
                step={0.05}
                value={sizeScale}
                onChange={(e) => setSizeScale(parseFloat(e.target.value))}
                aria-label="烟花爆炸尺寸倍率"
              />
              <span className="mono fireworks-slider-val">{sizeScale.toFixed(2)}×</span>
            </label>
          </div>

          <div className="fireworks-actions">
            <button
              type="button"
              className={`dock-icon-btn fireworks-fx-btn ${smokeEnabled ? 'on-smoke' : ''}`}
              onClick={() => setSmokeEnabled((v) => !v)}
              title="切换体积火药烟雾与邻近烟花实时散射照明"
            >
              <Cloud size={13} />
              体积烟雾：{smokeEnabled ? '开' : '关'}
            </button>

            <button
              type="button"
              className={`dock-icon-btn fireworks-fx-btn ${glareEnabled ? 'on-glare' : ''}`}
              onClick={() => setGlareEnabled((v) => !v)}
              title="切换电影宽银幕横向眩光、6芒光圈衍射星芒与镜头鬼影"
            >
              <Sun size={13} />
              光学眩光：{glareEnabled ? '开' : '关'}
            </button>

            <button
              type="button"
              className={`dock-icon-btn fireworks-crackle-btn ${crackleEnabled ? 'on' : ''}`}
              onClick={() => setCrackleEnabled((v) => !v)}
            >
              <Zap size={13} />
              二次裂变：{crackleEnabled ? '开' : '关'}
            </button>

            <button
              type="button"
              className={`dock-icon-btn fireworks-fx-btn ${soundEnabled ? 'on-sound' : ''}`}
              onClick={toggleSound}
              title="开启 Web Audio 立体声礼花升空呼啸、空中轰鸣与裂珠脆响"
            >
              {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
              礼花音效：{soundEnabled ? '开' : '关'}
            </button>

            <button
              type="button"
              className={`dock-icon-btn fireworks-auto-btn ${autoShow ? 'on' : ''}`}
              onClick={() => setAutoShow((v) => !v)}
            >
              {autoShow ? <Pause size={13} /> : <Play size={13} />}
              {autoShow ? '自动盛典：开' : '自动盛典：关'}
            </button>

            <button
              type="button"
              className="shockwave-btn fireworks-salvo-btn"
              onClick={handleGrandSalvo}
            >
              <Sparkles size={13} />
              三波 16 连压轴大齐射！
            </button>
          </div>
        </div>

        <div className="fireworks-stage" onPointerDown={handleStagePointerDown}>
          <canvas ref={canvasRef} className="fireworks-canvas" aria-hidden="true" />

          <div className="fireworks-hud-top">
            <span className="fireworks-chip">
              <span className={`fireworks-chip-dot ${autoShow ? '' : 'off'}`} />
              {activePatternMeta.label} · 口径 {sizeScale.toFixed(2)}×
            </span>

            <span className="fireworks-chip">
              <Wind size={11} color="#7dd3fc" />
              火花 {hudSparks.toLocaleString()} · 体积烟团 {hudSmokes} · 升空 {hudLaunched.toLocaleString()} 发
            </span>
          </div>

          <div className="fireworks-hud-bottom">
            <span className="fireworks-chip">
              VOLUMETRIC LIT SMOKE · ANAMORPHIC FLARE · 6-POINT DIFFRACTION · BAY REFLECTIONS
            </span>
            <span className="fireworks-chip">
              点击夜空任意处定向发射礼花弹
            </span>
          </div>
        </div>

        <div className="fireworks-hint-row">
          <span>玩法推荐：保持「体积烟雾 + 光学眩光」开启，切到「24寸 尺玉漫天」点「三波 16 连压轴大齐射！」，看连环礼花把漫天余烟从内部层层照亮！</span>
          <span>SPECIMEN 50 / 50 · CINEMATIC REALISM EDITION</span>
        </div>
      </div>
    </section>
  );
}
