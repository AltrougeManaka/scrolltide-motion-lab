import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Flame,
  Flower2,
  Heart,
  Orbit,
  Pause,
  Play,
  Sparkles,
  Sun,
  Trees,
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

interface ColorScheme {
  primary: RGB;
  secondary: RGB;
  tip: RGB;
  core: RGB;
}

const CELEBRATION_PALETTES: ColorScheme[] = [
  { primary: [255, 92, 62], secondary: [255, 206, 78], tip: [125, 211, 252], core: [255, 250, 232] },
  { primary: [56, 189, 248], secondary: [167, 139, 250], tip: [253, 224, 71], core: [240, 250, 255] },
  { primary: [251, 191, 36], secondary: [255, 122, 66], tip: [255, 248, 220], core: [255, 252, 235] },
  { primary: [16, 224, 162], secondary: [56, 189, 248], tip: [253, 224, 120], core: [236, 253, 245] },
  { primary: [255, 96, 146], secondary: [253, 196, 108], tip: [255, 228, 238], core: [255, 244, 248] },
  { primary: [192, 132, 252], secondary: [56, 189, 248], tip: [255, 214, 130], core: [248, 244, 255] },
  { primary: [255, 145, 77], secondary: [52, 211, 153], tip: [254, 240, 138], core: [255, 250, 236] },
];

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
  splitAt: number; // >0 triggers secondary crossette/crackle split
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
  r: number;
  g: number;
  b: number;
}

interface SmokeCloud {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  r: number;
  g: number;
  b: number;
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

const ROCKET_GRAVITY = 410;
const MAX_SPARKS = 4600;
const WATER_HEIGHT = 44;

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
  for (let i = 0; i < 110; i++) {
    stars.push({
      nx: rand(),
      ny: 0.02 + rand() * 0.64,
      size: 0.65 + rand() * 1.55,
      phase: rand() * Math.PI * 2,
      speed: 1.1 + rand() * 2.5,
      baseAlpha: 0.2 + rand() * 0.58,
    });
  }
  return stars;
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

const SKY_STARS = buildSkyStars();
const SKYLINE_BUILDINGS = buildSkyline();

export function FireworksShow() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [pattern, setPattern] = useState<ShellPattern>('mixed');
  const [sizeScale, setSizeScale] = useState<number>(1.65);
  const [crackleEnabled, setCrackleEnabled] = useState<boolean>(true);
  const [autoShow, setAutoShow] = useState<boolean>(true);
  const [hudSparks, setHudSparks] = useState<number>(0);
  const [hudLaunched, setHudLaunched] = useState<number>(0);

  const simRef = useRef({
    inView: true,
    pattern: 'mixed' as ShellPattern,
    sizeScale: 1.65,
    crackleEnabled: true,
    autoShow: true,
    width: 960,
    height: 600,
    time: 0,
    autoCooldown: 0.22,
    mixCursor: 0,
    paletteCursor: 0,
    rockets: [] as Rocket[],
    sparks: [] as Spark[],
    flashes: [] as FlashBloom[],
    smokes: [] as SmokeCloud[],
    scheduled: [] as ScheduledLaunch[],
    skyFlashR: 255,
    skyFlashG: 185,
    skyFlashB: 110,
    skyFlashIntensity: 0,
    totalLaunched: 0,
    lastHudSync: 0,
  });

  simRef.current.pattern = pattern;
  simRef.current.sizeScale = sizeScale;
  simRef.current.crackleEnabled = crackleEnabled;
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
      };
    }
    if (concrete === 'palm') {
      return Math.random() < 0.55
        ? { primary: [255, 235, 170], secondary: [255, 152, 68], tip: [224, 242, 254], core: [255, 255, 245] }
        : { primary: [186, 230, 253], secondary: [56, 189, 248], tip: [254, 240, 138], core: [248, 252, 255] };
    }
    if (concrete === 'heart') {
      return Math.random() < 0.6
        ? { primary: [255, 86, 118], secondary: [255, 186, 110], tip: [255, 230, 238], core: [255, 244, 246] }
        : { primary: [255, 98, 72], secondary: [251, 191, 36], tip: [255, 240, 210], core: [255, 248, 236] };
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
      const ty = clamp(targetY, h * 0.14, h * 0.56);

      const offsetX = (Math.random() - 0.5) * Math.min(140, w * 0.14);
      const x0 = clamp(tx + offsetX, w * 0.08, w * 0.92);

      const heightRatio = clamp((launchY - ty) / Math.max(1, h), 0.28, 0.88);
      const flightTime = 0.56 + heightRatio * 0.42 + Math.random() * 0.1;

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
        trail: [[x0, launchY]],
      });
      sim.totalLaunched += 1;
    },
    [pickConcretePattern, pickPalette]
  );

  const handleGrandSalvo = useCallback(() => {
    const sim = simRef.current;
    // 3-wave choreographed 16-shell festival finale:
    // Wave 1: 6-shell symmetrical low fan
    for (let i = 0; i < 6; i++) {
      const normX = 0.12 + (i / 5) * 0.76;
      const pat: ConcretePattern =
        sim.pattern === 'mixed'
          ? (i % 2 === 0 ? 'peony' : 'palm')
          : sim.pattern;
      sim.scheduled.push({
        delay: i * 0.075,
        normX,
        normY: 0.36 + Math.abs(i - 2.5) * 0.035,
        pattern: pat,
        scaleBoost: 0.95,
      });
    }
    // Wave 2: 6-shell mid-sky showcase (crossette / saturn / heart / butterfly)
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
    // Wave 3: 4 giant Shakudama Golden Kamuro + Peony crown finale high in the sky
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

  // Main HiDPI Night-Sky Physics Fireworks Loop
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

    // Queue a grand opening pair immediately on mount
    if (sim.totalLaunched === 0) {
      sim.scheduled.push(
        { delay: 0.06, normX: 0.34, normY: 0.27, pattern: 'peony', scaleBoost: 1.08 },
        { delay: 0.45, normX: 0.66, normY: 0.24, pattern: 'kamuro', scaleBoost: 1.15 }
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
      splitAt: opts.splitAt ?? 0,
      splitCount: opts.splitCount ?? 0,
      maxTrail: opts.maxTrail ?? 11,
      trail: [[x, y]],
    });

    const detonateRocket = (rocket: Rocket) => {
      const { x, y, pattern: pat, palette, scale } = rocket;
      const [pr, pg, pb] = palette.primary;
      const [sr, sg, sb] = palette.secondary;
      const [tr, tg, tb] = palette.tip;
      const [cr, cg, cb] = palette.core;
      const allowExtraCrackle = sim.crackleEnabled;

      // Ambient sky illumination, localized detonation flash & soft glowing smoke cloud
      sim.flashes.push({
        x,
        y,
        radius: 16,
        maxRadius: (pat === 'kamuro' ? 280 : 230) * Math.min(1.65, 0.72 + scale * 0.42),
        alpha: 0.85,
        r: pr,
        g: pg,
        b: pb,
      });
      sim.smokes.push({
        x,
        y,
        radius: 18 * scale,
        maxRadius: 125 * scale,
        alpha: 0.14,
        r: pr,
        g: pg,
        b: pb,
      });
      sim.skyFlashR = pr;
      sim.skyFlashG = pg;
      sim.skyFlashB = pb;
      sim.skyFlashIntensity = Math.min(0.36, sim.skyFlashIntensity + 0.18 * Math.min(1.4, scale * 0.75));

      const spdMul = 0.78 + scale * 0.62;
      const sizeMul = 0.85 + scale * 0.26;
      const lifeMul = 0.88 + scale * 0.18;

      if (pat === 'peony') {
        // Grand multi-layer color-shifting peony with contrasting pistil core & strobe tips
        const outerCount = Math.round(118 + scale * 32);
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
          const isCrackler = allowExtraCrackle && i % 16 === 0;
          pushSpark(
            makeSpark(x, y, dirX * speed, dirY * speed, {
              life: (1.55 + Math.random() * 0.55) * lifeMul,
              drag: 0.968,
              gravity: 118,
              size: (2.0 + (depth + 1) * 0.75) * sizeMul,
              r: pr,
              g: pg,
              b: pb,
              r2: tr,
              g2: tg,
              b2: tb,
              colorShift: true,
              twinkle: Math.random() < 0.42,
              strobe: Math.random() < 0.18,
              splitAt: isCrackler ? 0.68 + Math.random() * 0.2 : 0,
              splitCount: isCrackler ? 4 : 0,
              maxTrail: 12,
            })
          );
        }
        // Contrasting inner ring pistil
        const innerCount = Math.round(46 + scale * 12);
        for (let i = 0; i < innerCount; i++) {
          const angle = (i / innerCount) * Math.PI * 2 + Math.random() * 0.12;
          const speed = (95 + Math.random() * 58) * spdMul;
          pushSpark(
            makeSpark(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed, {
              life: (1.15 + Math.random() * 0.35) * lifeMul,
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
        // Monumental Golden Kamuro waterfall — sweeping luminous champagne-gold curtains drooping toward skyline
        const count = Math.round(126 + scale * 36);
        const speedBase = (230 + Math.random() * 48) * spdMul;
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
          const radial = 0.36 + Math.pow(Math.random(), 0.42) * 0.72;
          const speed = speedBase * radial;
          const warmMix = Math.random();
          pushSpark(
            makeSpark(x, y, Math.cos(angle) * speed, Math.sin(angle) * speed - 28 * spdMul, {
              life: (2.6 + Math.random() * 1.05) * lifeMul,
              drag: 0.959,
              gravity: 132,
              size: (1.9 + Math.random() * 0.95) * sizeMul,
              r: 255,
              g: Math.round(210 + warmMix * 38),
              b: Math.round(105 + warmMix * 95),
              r2: 245,
              g2: 148,
              b2: 44,
              colorShift: true,
              twinkle: true,
              strobe: i % 5 === 0,
              maxTrail: 19,
            })
          );
        }
        // Bright silver flash core
        for (let i = 0; i < 36; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = (40 + Math.random() * 75) * spdMul;
          pushSpark(
            makeSpark(x, y, Math.cos(a) * sp, Math.sin(a) * sp, {
              life: 0.95,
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
        // Signature Crossette: chunky comet stars that split mid-flight into secondary mini-bursts!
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
              size: 3.1 * sizeMul,
              r: useSec ? sr : pr,
              g: useSec ? sg : pg,
              b: useSec ? sb : pb,
              r2: cr,
              g2: cg,
              b2: cb,
              colorShift: true,
              twinkle: false,
              splitAt: 0.42 + Math.random() * 0.18,
              splitCount: 6,
              maxTrail: 14,
            })
          );
        }
      } else if (pat === 'palm') {
        // Sculptural Grand Palm: 10-14 thick blazing golden/silver fronds curving gracefully outward
        const fronds = Math.round(10 + scale * 2.5);
        const speedBase = (255 + Math.random() * 38) * spdMul;
        for (let i = 0; i < fronds; i++) {
          const baseAng = (i / fronds) * Math.PI * 2 + (Math.random() - 0.5) * 0.16;
          // Each frond consists of a bright thick leader + clustered trailing sparks
          for (let k = 0; k < 5; k++) {
            const ang = baseAng + (Math.random() - 0.5) * 0.06;
            const speed = speedBase * (0.72 + k * 0.085);
            const isLeader = k === 4;
            pushSpark(
              makeSpark(x, y, Math.cos(ang) * speed, Math.sin(ang) * speed - 35 * spdMul, {
                life: (1.85 + Math.random() * 0.45) * lifeMul,
                drag: 0.964,
                gravity: 158,
                size: (isLeader ? 3.4 : 2.1) * sizeMul,
                r: isLeader ? cr : pr,
                g: isLeader ? cg : pg,
                b: isLeader ? cb : pb,
                r2: sr,
                g2: sg,
                b2: sb,
                colorShift: true,
                twinkle: !isLeader,
                strobe: isLeader,
                splitAt: allowExtraCrackle && isLeader ? 0.82 : 0,
                splitCount: allowExtraCrackle && isLeader ? 5 : 0,
                maxTrail: isLeader ? 18 : 13,
              })
            );
          }
        }
        // Subtle glittering base burst
        for (let i = 0; i < 40; i++) {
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
        // Grand 3D Double Saturn Ring + brilliant glowing planetary core
        const tiltX = 0.52 + Math.random() * 0.42;
        const rollZ = (Math.random() - 0.5) * 0.85;
        const cosTilt = Math.cos(tiltX);
        const cosRoll = Math.cos(rollZ);
        const sinRoll = Math.sin(rollZ);
        const ringCount = Math.round(88 + scale * 22);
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
                life: (1.65 + Math.random() * 0.45) * lifeMul,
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

        // Dense 3D spherical planetary core
        const coreCount = Math.round(64 + scale * 16);
        for (let i = 0; i < coreCount; i++) {
          const u = Math.random();
          const v = Math.random();
          const theta = u * Math.PI * 2;
          const phi = Math.acos(2 * v - 1);
          const speed = (65 + Math.random() * 95) * spdMul;
          pushSpark(
            makeSpark(x, y, Math.sin(phi) * Math.cos(theta) * speed, Math.sin(phi) * Math.sin(theta) * speed, {
              life: (1.35 + Math.random() * 0.4) * lifeMul,
              drag: 0.96,
              gravity: 118,
              size: 2.2 * sizeMul,
              r: pr,
              g: pg,
              b: pb,
              twinkle: Math.random() < 0.3,
              maxTrail: 8,
            })
          );
        }
      } else if (pat === 'heart') {
        // Large luminous double-layered parametric heart + ambient stardust halo
        const tilt = (Math.random() - 0.5) * 0.24;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const hScale = (15.5 + Math.random() * 2.5) * spdMul;

        const outerHeart = Math.round(92 + scale * 22);
        for (let i = 0; i < outerHeart; i++) {
          const t = (i / outerHeart) * Math.PI * 2;
          const s = Math.sin(t);
          const hx = 16 * s * s * s;
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          const vx = (hx * cosT - hy * sinT) * hScale;
          const vy = (hx * sinT + hy * cosT) * hScale;
          pushSpark(
            makeSpark(x, y, vx, vy, {
              life: (1.75 + Math.random() * 0.42) * lifeMul,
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
              maxTrail: 11,
            })
          );
        }

        const innerHeart = 44;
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
        // Parametric Butterfly curve in the sky: r(t) = e^sin(t) - 2cos(4t) + sin^5((2t-pi)/24)
        const tilt = (Math.random() - 0.5) * 0.32;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const bScale = (76 + Math.random() * 14) * spdMul;
        const count = Math.round(120 + scale * 28);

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
              life: (1.8 + Math.random() * 0.45) * lifeMul,
              drag: 0.967,
              gravity: 98,
              size: (wingOuter ? 2.5 : 1.95) * sizeMul,
              r: wingOuter ? pr : sr,
              g: wingOuter ? pg : sg,
              b: wingOuter ? pb : sb,
              r2: tr,
              g2: tg,
              b2: tb,
              colorShift: true,
              twinkle: true,
              strobe: i % 7 === 0,
              maxTrail: 12,
            })
          );
        }
      }

      if (sim.sparks.length > MAX_SPARKS) {
        sim.sparks.splice(0, sim.sparks.length - MAX_SPARKS);
      }
    };

    const drawSkylineAndWater = (w: number, h: number) => {
      const horizonY = h - WATER_HEIGHT;

      // Atmospheric skyline backlight glow
      if (sim.skyFlashIntensity > 0.005) {
        const horizonGlow = ctx.createLinearGradient(0, horizonY - h * 0.28, 0, horizonY);
        horizonGlow.addColorStop(0, 'rgba(0, 0, 0, 0)');
        horizonGlow.addColorStop(
          1,
          `rgba(${sim.skyFlashR}, ${sim.skyFlashG}, ${sim.skyFlashB}, ${(sim.skyFlashIntensity * 0.62).toFixed(3)})`
        );
        ctx.fillStyle = horizonGlow;
        ctx.fillRect(0, horizonY - h * 0.28, w, h * 0.28);
      }

      // City skyline silhouettes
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

        // Rooftop rim light reflecting active fireworks
        if (sim.skyFlashIntensity > 0.015) {
          ctx.fillStyle = `rgba(${sim.skyFlashR}, ${sim.skyFlashG}, ${sim.skyFlashB}, ${(sim.skyFlashIntensity * 0.72).toFixed(3)})`;
          ctx.fillRect(bx, by, bw, 1.4);
        } else {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
          ctx.fillRect(bx, by, bw, 1);
        }

        // Tiny warm architectural windows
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

      // Harbor Mirror Bay Water Strip (44px tall)
      const waterGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      waterGrad.addColorStop(0, '#070d1c');
      waterGrad.addColorStop(0.45, '#040812');
      waterGrad.addColorStop(1, '#020409');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, horizonY, w, WATER_HEIGHT);

      // Shimmering colored water reflections of both detonation flashes & active bright sparks
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      for (let i = 0; i < sim.flashes.length; i++) {
        const f = sim.flashes[i];
        const rw = Math.min(260, f.maxRadius * 1.05);
        const rg = ctx.createLinearGradient(f.x - rw, horizonY, f.x + rw, horizonY);
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(0.5, `rgba(${f.r}, ${f.g}, ${f.b}, ${(f.alpha * 0.34).toFixed(3)})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        for (let row = 0; row < 5; row++) {
          const ry = horizonY + 3 + row * 8;
          const waveShift = Math.sin(sim.time * 4.5 + row * 1.4 + i) * (5 + row * 2);
          ctx.fillRect(f.x - rw + waveShift, ry, rw * 2, 3.2);
        }
      }

      // Sampled active spark shimmer streaks on the bay surface
      const sampleStep = Math.max(1, Math.floor(sim.sparks.length / 75));
      for (let i = 0; i < sim.sparks.length; i += sampleStep) {
        const s = sim.sparks[i];
        const lifeFrac = 1 - s.age / s.life;
        if (lifeFrac < 0.15) continue;
        const distFromHorizon = Math.max(10, horizonY - s.y);
        const ry = horizonY + 4 + (distFromHorizon / Math.max(1, horizonY)) * (WATER_HEIGHT - 8);
        const rippleW = 8 + lifeFrac * 18;
        const shift = Math.sin(sim.time * 6 + i) * 3;
        ctx.fillStyle = `rgba(${s.r}, ${s.g}, ${s.b}, ${(lifeFrac * 0.22).toFixed(3)})`;
        ctx.fillRect(s.x - rippleW * 0.5 + shift, ry, rippleW, 1.6);
      }

      ctx.restore();

      // Subtle waterfront shoreline hairline
      ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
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
            const ny = 0.18 + Math.random() * 0.28;
            launchRocketTo(nx * w, ny * h);
            if (Math.random() < 0.3) {
              const nx2 = clamp(nx + (Math.random() < 0.5 ? -0.25 : 0.25), 0.15, 0.85);
              sim.scheduled.push({
                delay: 0.28 + Math.random() * 0.2,
                normX: nx2,
                normY: 0.19 + Math.random() * 0.24,
                pattern: pickConcretePattern(sim.pattern),
              });
            }
            sim.autoCooldown = 1.45 + Math.random() * 0.85;
          }
        }

        // Decay ambient sky flash
        sim.skyFlashIntensity = Math.max(0, sim.skyFlashIntensity - dt * 0.44);

        // Update ascending rockets
        for (let i = sim.rockets.length - 1; i >= 0; i--) {
          const r = sim.rockets[i];
          r.age += dt;
          r.vy += ROCKET_GRAVITY * dt;
          r.x += r.vx * dt;
          r.y += r.vy * dt;
          r.trail.push([r.x, r.y]);
          if (r.trail.length > 14) r.trail.shift();

          if (Math.random() < 0.72 && sim.sparks.length < MAX_SPARKS) {
            sim.sparks.push(
              makeSpark(
                r.x + (Math.random() - 0.5) * 3,
                r.y + (Math.random() - 0.5) * 3,
                -r.vx * 0.08 + (Math.random() - 0.5) * 32,
                -r.vy * 0.08 + 22 + Math.random() * 28,
                {
                  life: 0.24 + Math.random() * 0.22,
                  drag: 0.94,
                  gravity: 115,
                  size: 1.25,
                  r: 255,
                  g: 220,
                  b: 138,
                  maxTrail: 4,
                }
              )
            );
          }

          if (r.age >= r.flightTime) {
            sim.rockets.splice(i, 1);
            detonateRocket(r);
          }
        }

        // Update flashes & glowing smoke clouds
        for (let i = sim.flashes.length - 1; i >= 0; i--) {
          const f = sim.flashes[i];
          f.radius += (f.maxRadius - f.radius) * Math.min(1, dt * 8.2);
          f.alpha -= dt * 1.45;
          if (f.alpha <= 0.01) sim.flashes.splice(i, 1);
        }

        for (let i = sim.smokes.length - 1; i >= 0; i--) {
          const sm = sim.smokes[i];
          sm.radius += (sm.maxRadius - sm.radius) * Math.min(1, dt * 1.8);
          sm.y -= dt * 8;
          sm.alpha -= dt * 0.048;
          if (sm.alpha <= 0.004) sim.smokes.splice(i, 1);
        }

        // Update sparks + secondary crossette/crackle splits
        const dt60 = dt * 60;
        for (let i = sim.sparks.length - 1; i >= 0; i--) {
          const s = sim.sparks[i];
          s.age += dt;

          // Secondary mid-air split burst!
          if (s.splitAt > 0 && s.age >= s.splitAt) {
            s.splitAt = 0;
            const childCount = s.splitCount || 5;
            if (sim.sparks.length < MAX_SPARKS - childCount) {
              sim.flashes.push({
                x: s.x,
                y: s.y,
                radius: 4,
                maxRadius: 42,
                alpha: 0.55,
                r: 255,
                g: 248,
                b: 224,
              });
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
          s.vx *= damp;
          s.vy = s.vy * damp + s.gravity * dt;
          s.x += s.vx * dt;
          s.y += s.vy * dt;
          s.trail.push([s.x, s.y]);
          if (s.trail.length > s.maxTrail) s.trail.shift();
        }

        // --- RENDER FRAME ---
        // 1. Deep twilight-to-midnight sky backdrop
        const skyGrad = ctx.createLinearGradient(0, 0, 0, h - WATER_HEIGHT);
        skyGrad.addColorStop(0, '#02040a');
        skyGrad.addColorStop(0.55, '#070e1d');
        skyGrad.addColorStop(1, '#111e35');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, w, h);

        // 2. Ambient sky illumination wash
        if (sim.skyFlashIntensity > 0.004) {
          const flashWash = ctx.createRadialGradient(
            w * 0.5,
            h * 0.25,
            10,
            w * 0.5,
            h * 0.32,
            Math.max(w, h) * 0.85
          );
          flashWash.addColorStop(
            0,
            `rgba(${sim.skyFlashR}, ${sim.skyFlashG}, ${sim.skyFlashB}, ${(sim.skyFlashIntensity * 0.58).toFixed(3)})`
          );
          flashWash.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = flashWash;
          ctx.fillRect(0, 0, w, h);
        }

        // 3. Soft glowing post-explosion smoke clouds
        for (let i = 0; i < sim.smokes.length; i++) {
          const sm = sim.smokes[i];
          const sg = ctx.createRadialGradient(sm.x, sm.y, 4, sm.x, sm.y, sm.radius);
          sg.addColorStop(0, `rgba(${sm.r}, ${sm.g}, ${sm.b}, ${sm.alpha.toFixed(3)})`);
          sg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = sg;
          ctx.beginPath();
          ctx.arc(sm.x, sm.y, sm.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // 4. Twinkling starfield
        for (let i = 0; i < SKY_STARS.length; i++) {
          const st = SKY_STARS[i];
          const tw = 0.55 + 0.45 * Math.sin(sim.time * st.speed + st.phase);
          ctx.fillStyle = `rgba(226, 238, 255, ${(st.baseAlpha * tw).toFixed(3)})`;
          ctx.fillRect(st.nx * w, st.ny * h, st.size, st.size);
        }

        // 5. Additive flashes, rockets, and glowing spark filaments
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        for (let i = 0; i < sim.flashes.length; i++) {
          const f = sim.flashes[i];
          const fg = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, f.radius);
          fg.addColorStop(0, `rgba(255, 253, 240, ${(f.alpha * 0.92).toFixed(3)})`);
          fg.addColorStop(0.24, `rgba(${f.r}, ${f.g}, ${f.b}, ${(f.alpha * 0.52).toFixed(3)})`);
          fg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        for (let i = 0; i < sim.rockets.length; i++) {
          const r = sim.rockets[i];
          const len = r.trail.length;
          if (len >= 2) {
            ctx.strokeStyle = 'rgba(255, 224, 152, 0.75)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(r.trail[0][0], r.trail[0][1]);
            for (let k = 1; k < len; k++) {
              ctx.lineTo(r.trail[k][0], r.trail[k][1]);
            }
            ctx.stroke();
          }

          const rg = ctx.createRadialGradient(r.x, r.y, 0.5, r.x, r.y, 11);
          rg.addColorStop(0, 'rgba(255, 254, 244, 1)');
          rg.addColorStop(0.42, 'rgba(251, 191, 36, 0.7)');
          rg.addColorStop(1, 'rgba(255, 91, 55, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(r.x, r.y, 11, 0, Math.PI * 2);
          ctx.fill();
        }

        // Fast & lush multi-segment spark trails (avoids expensive per-spark createLinearGradient!)
        for (let i = 0; i < sim.sparks.length; i++) {
          const s = sim.sparks[i];
          const progress = s.age / s.life;
          let alpha = Math.pow(1 - progress, 1.25);

          if (s.strobe && progress > 0.35) {
            const flash = Math.sin(sim.time * 42 + i * 2.3);
            if (flash < 0.15) alpha *= 0.16;
            else alpha = Math.min(1, alpha * 1.35);
          } else if (s.twinkle && progress > 0.52) {
            alpha *= 0.35 + 0.65 * Math.abs(Math.sin(sim.time * 28 + i * 1.7));
          }
          if (alpha <= 0.015) continue;

          // Smooth late-stage color transition (e.g., gold -> crimson or blue -> gold)
          let cr = s.r;
          let cg = s.g;
          let cb = s.b;
          if (s.colorShift && progress > 0.38) {
            const mix = clamp((progress - 0.38) / 0.52, 0, 1);
            cr = Math.round(s.r + (s.r2 - s.r) * mix);
            cg = Math.round(s.g + (s.g2 - s.g) * mix);
            cb = Math.round(s.b + (s.b2 - s.b) * mix);
          }

          const tLen = s.trail.length;
          if (tLen >= 2) {
            const mid = Math.max(1, Math.floor(tLen * 0.5));
            const lw = Math.max(1.0, s.size * (1.05 - progress * 0.4));

            // Back half (softer fading ember tail)
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(alpha * 0.34).toFixed(3)})`;
            ctx.lineWidth = lw * 0.72;
            ctx.beginPath();
            ctx.moveTo(s.trail[0][0], s.trail[0][1]);
            for (let k = 1; k <= mid; k++) {
              ctx.lineTo(s.trail[k][0], s.trail[k][1]);
            }
            ctx.stroke();

            // Front half (intense luminous filament)
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${(alpha * 0.9).toFixed(3)})`;
            ctx.lineWidth = lw;
            ctx.beginPath();
            ctx.moveTo(s.trail[mid - 1][0], s.trail[mid - 1][1]);
            for (let k = mid; k < tLen; k++) {
              ctx.lineTo(s.trail[k][0], s.trail[k][1]);
            }
            ctx.stroke();
          }

          // White-hot spark core + soft colored aura
          const tipR = Math.max(1.1, s.size * (1.18 - progress * 0.42));
          ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${(alpha * 0.38).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, tipR * 2.35, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(255, 252, 240, ${(alpha * 0.94).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, tipR * 0.78, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();

        // 6. Crisp city skyline silhouette & shimmering bay mirror reflections
        drawSkylineAndWater(w, h);

        if (now - sim.lastHudSync > 110) {
          sim.lastHudSync = now;
          setHudSparks(sim.sparks.length);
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
              标本 50 / 50 标本终极压轴 · 物理重力烟花庆典 · GRAND FIREWORKS FINALE
            </div>
            <h2 className="specimen-title">
              物理重力烟花庆典 <span className="serif-italic">Grand Fireworks</span>
            </h2>
          </div>
          <p className="specimen-desc">
            50 标本压轴海湾夜空舞台：自由调节 3 寸至 24 寸尺玉级巨型礼花口径，绽放千轮双色菊、锦冠黄金瀑、二次裂珠爆、鎏金棕榈、3D 双环与星辰万花蝶等 7 种物理烟花，伴随海湾水岸彩色波光倒影。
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

        {/* Size Caliber Selector + Slider + Special FX + Salvo Controls */}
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
              className={`dock-icon-btn fireworks-crackle-btn ${crackleEnabled ? 'on' : ''}`}
              onClick={() => setCrackleEnabled((v) => !v)}
            >
              <Zap size={13} />
              二次裂变火花：{crackleEnabled ? '开' : '关'}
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
              活跃火花 {hudSparks.toLocaleString()} · 累计升空 {hudLaunched.toLocaleString()} 发
            </span>
          </div>

          <div className="fireworks-hud-bottom">
            <span className="fireworks-chip">
              DUAL-STAGE CRACKLE · COLOR-SHIFTING FILAMENTS · HARBOR BAY REFLECTIONS
            </span>
            <span className="fireworks-chip">
              点击夜空任意处定向发射礼花弹
            </span>
          </div>
        </div>

        <div className="fireworks-hint-row">
          <span>玩法推荐：切到「24寸 尺玉漫天」并点「三波 16 连压轴大齐射！」体验铺满整片夜空与海湾倒影的终极庆典高潮！</span>
          <span>SPECIMEN 50 / 50 · SHAKUDAMA EDITION</span>
        </div>
      </div>
    </section>
  );
}
