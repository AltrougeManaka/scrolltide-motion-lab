import { useCallback, useEffect, useRef, useState } from 'react';
import { Flame, Heart, Orbit, Pause, Play, Sparkles, Sun } from 'lucide-react';
import './FireworksShow.css';

type ShellPattern = 'chrysanthemum' | 'willow' | 'saturn' | 'heart' | 'mixed';
type ConcretePattern = Exclude<ShellPattern, 'mixed'>;

interface PatternMeta {
  key: ShellPattern;
  label: string;
  swatchClass: string;
  activeClass: string;
}

const PATTERN_OPTIONS: PatternMeta[] = [
  {
    key: 'chrysanthemum',
    label: '菊花球 · Chrysanthemum',
    swatchClass: 'fireworks-swatch-chrysanthemum',
    activeClass: 'active-chrysanthemum',
  },
  {
    key: 'willow',
    label: '金色垂柳 · Golden Willow',
    swatchClass: 'fireworks-swatch-willow',
    activeClass: 'active-willow',
  },
  {
    key: 'saturn',
    label: '星环双爆 · Saturn Ring',
    swatchClass: 'fireworks-swatch-saturn',
    activeClass: 'active-saturn',
  },
  {
    key: 'heart',
    label: '心形烟花 · Heart Shell',
    swatchClass: 'fireworks-swatch-heart',
    activeClass: 'active-heart',
  },
  {
    key: 'mixed',
    label: '随机混合 · Grand Finale',
    swatchClass: 'fireworks-swatch-mixed',
    activeClass: 'active-mixed',
  },
];

const CONCRETE_PATTERNS: ConcretePattern[] = ['chrysanthemum', 'willow', 'saturn', 'heart'];

type RGB = readonly [number, number, number];

interface ColorScheme {
  primary: RGB;
  secondary: RGB;
  core: RGB;
}

const CELEBRATION_PALETTES: ColorScheme[] = [
  { primary: [255, 98, 62], secondary: [255, 204, 72], core: [255, 248, 224] },
  { primary: [56, 189, 248], secondary: [186, 230, 253], core: [240, 250, 255] },
  { primary: [251, 191, 36], secondary: [255, 134, 74], core: [255, 251, 232] },
  { primary: [16, 214, 152], secondary: [94, 234, 212], core: [236, 253, 245] },
  { primary: [255, 108, 132], secondary: [253, 210, 128], core: [255, 244, 246] },
  { primary: [125, 211, 252], secondary: [251, 191, 36], core: [255, 250, 235] },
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
  twinkle: boolean;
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

interface ScheduledLaunch {
  delay: number;
  normX: number;
  normY: number;
  pattern: ConcretePattern;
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

const ROCKET_GRAVITY = 420;
const MAX_SPARKS = 2400;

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
  for (let i = 0; i < 88; i++) {
    stars.push({
      nx: rand(),
      ny: 0.03 + rand() * 0.68,
      size: 0.65 + rand() * 1.45,
      phase: rand() * Math.PI * 2,
      speed: 1.2 + rand() * 2.4,
      baseAlpha: 0.22 + rand() * 0.55,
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
    const nw = 0.022 + rand() * 0.038;
    // Taller towers near 25% and 72% for balanced cinematic silhouette
    const distCenter1 = Math.abs(cursor + nw * 0.5 - 0.24);
    const distCenter2 = Math.abs(cursor + nw * 0.5 - 0.74);
    const boost = Math.max(
      Math.max(0, 1 - distCenter1 * 4.5) * 0.095,
      Math.max(0, 1 - distCenter2 * 4.2) * 0.11
    );
    const nh = 0.055 + rand() * 0.095 + boost;
    const cols = Math.max(2, Math.floor(nw * 135));
    const rows = Math.max(3, Math.floor(nh * 62));

    buildings.push({
      nx: cursor,
      nw: nw + 0.002,
      nh,
      hasSpire: nh > 0.145 && rand() < 0.45,
      hasSetback: nh > 0.11 && rand() < 0.52,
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
  const [autoShow, setAutoShow] = useState<boolean>(true);
  const [hudSparks, setHudSparks] = useState<number>(0);
  const [hudLaunched, setHudLaunched] = useState<number>(0);

  const simRef = useRef({
    inView: true,
    pattern: 'mixed' as ShellPattern,
    autoShow: true,
    width: 960,
    height: 540,
    time: 0,
    autoCooldown: 0.25,
    mixCursor: 0,
    paletteCursor: 0,
    rockets: [] as Rocket[],
    sparks: [] as Spark[],
    flashes: [] as FlashBloom[],
    scheduled: [] as ScheduledLaunch[],
    skyFlashR: 255,
    skyFlashG: 180,
    skyFlashB: 110,
    skyFlashIntensity: 0,
    totalLaunched: 0,
    lastHudSync: 0,
  });

  simRef.current.pattern = pattern;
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
    if (concrete === 'willow') {
      return {
        primary: [255, 214, 102],
        secondary: [245, 158, 11],
        core: [255, 250, 224],
      };
    }
    if (concrete === 'heart') {
      return Math.random() < 0.65
        ? { primary: [255, 91, 55], secondary: [255, 134, 156], core: [255, 240, 212] }
        : { primary: [255, 108, 140], secondary: [251, 191, 36], core: [255, 246, 232] };
    }
    const scheme = CELEBRATION_PALETTES[sim.paletteCursor % CELEBRATION_PALETTES.length];
    sim.paletteCursor += 1;
    return scheme;
  }, []);

  const launchRocketTo = useCallback(
    (targetX: number, targetY: number, forcedPattern?: ConcretePattern) => {
      const sim = simRef.current;
      const w = sim.width;
      const h = sim.height;
      const waterH = 16;
      const launchY = h - waterH;

      const tx = clamp(targetX, w * 0.08, w * 0.92);
      const ty = clamp(targetY, h * 0.12, h * 0.66);

      // Slight horizontal offset from target so every rocket draws a graceful gravity arc
      const offsetX = (Math.random() - 0.5) * Math.min(130, w * 0.14);
      const x0 = clamp(tx + offsetX, w * 0.08, w * 0.92);

      const heightRatio = clamp((launchY - ty) / Math.max(1, h), 0.25, 0.9);
      const flightTime = 0.52 + heightRatio * 0.4 + Math.random() * 0.12;

      const vx = (tx - x0) / flightTime;
      const vy = (ty - launchY - 0.5 * ROCKET_GRAVITY * flightTime * flightTime) / flightTime;

      const concrete = forcedPattern ?? pickConcretePattern(sim.pattern);
      const palette = pickPalette(concrete);

      sim.rockets.push({
        x: x0,
        y: launchY,
        vx,
        vy,
        age: 0,
        flightTime,
        pattern: concrete,
        palette,
        trail: [[x0, launchY]],
      });
      sim.totalLaunched += 1;
    },
    [pickConcretePattern, pickPalette]
  );

  const handleGrandSalvo = useCallback(() => {
    const sim = simRef.current;
    // Choreographed 10-rocket fan salvo across the skyline
    const salvoPatterns: ConcretePattern[] = [
      'chrysanthemum',
      'willow',
      'saturn',
      'heart',
      'chrysanthemum',
      'willow',
      'saturn',
      'heart',
      'willow',
      'chrysanthemum',
    ];
    for (let i = 0; i < 10; i++) {
      const normX = 0.11 + (i / 9) * 0.78 + (Math.random() - 0.5) * 0.03;
      const arcLift = Math.sin((i / 9) * Math.PI);
      const normY = 0.2 + (1 - arcLift) * 0.24 + (Math.random() - 0.5) * 0.07;
      const usePat = sim.pattern === 'mixed' ? salvoPatterns[i] : sim.pattern;
      sim.scheduled.push({
        delay: i * 0.115 + Math.random() * 0.04,
        normX: clamp(normX, 0.09, 0.91),
        normY: clamp(normY, 0.15, 0.54),
        pattern: usePat,
      });
    }
  }, []);

  // Auto-pause via IntersectionObserver (inView: true initially)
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

    // Queue an immediate celebratory opening pair on mount
    if (sim.totalLaunched === 0) {
      sim.scheduled.push(
        { delay: 0.05, normX: 0.34, normY: 0.28, pattern: 'chrysanthemum' },
        { delay: 0.42, normX: 0.66, normY: 0.24, pattern: 'willow' }
      );
    }

    const pushSpark = (spark: Spark) => {
      sim.sparks.push(spark);
    };

    const detonateRocket = (rocket: Rocket) => {
      const { x, y, pattern: pat, palette } = rocket;
      const [pr, pg, pb] = palette.primary;
      const [sr, sg, sb] = palette.secondary;
      const [cr, cg, cb] = palette.core;

      // Ambient sky illumination & localized detonation halo
      sim.flashes.push({
        x,
        y,
        radius: 12,
        maxRadius: pat === 'willow' ? 210 : 185,
        alpha: 0.68,
        r: pr,
        g: pg,
        b: pb,
      });
      sim.skyFlashR = pr;
      sim.skyFlashG = pg;
      sim.skyFlashB = pb;
      sim.skyFlashIntensity = Math.min(0.28, sim.skyFlashIntensity + 0.16);

      if (pat === 'chrysanthemum') {
        // Volumetric 3D sphere projection for authentic chrysanthemum bloom
        const outerCount = 104;
        const speedBase = 175 + Math.random() * 55;
        for (let i = 0; i < outerCount; i++) {
          const u = Math.random();
          const v = Math.random();
          const theta = u * Math.PI * 2;
          const phi = Math.acos(2 * v - 1);
          const dirX = Math.sin(phi) * Math.cos(theta);
          const dirY = Math.sin(phi) * Math.sin(theta);
          const depth = Math.cos(phi);
          const speed = speedBase * (0.86 + Math.random() * 0.22);
          const useSec = Math.random() < 0.28;
          pushSpark({
            x,
            y,
            vx: dirX * speed,
            vy: dirY * speed,
            age: 0,
            life: 1.35 + Math.random() * 0.55,
            drag: 0.962,
            gravity: 148,
            size: 1.7 + (depth + 1) * 0.65,
            r: useSec ? sr : pr,
            g: useSec ? sg : pg,
            b: useSec ? sb : pb,
            twinkle: Math.random() < 0.25,
            maxTrail: 7,
            trail: [[x, y]],
          });
        }
        // Contrasting inner pistil core
        for (let i = 0; i < 28; i++) {
          const angle = (i / 28) * Math.PI * 2 + Math.random() * 0.15;
          const speed = 58 + Math.random() * 44;
          pushSpark({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            age: 0,
            life: 0.95 + Math.random() * 0.35,
            drag: 0.952,
            gravity: 120,
            size: 1.6,
            r: cr,
            g: cg,
            b: cb,
            twinkle: true,
            maxTrail: 5,
            trail: [[x, y]],
          });
        }
      } else if (pat === 'willow') {
        // Long slow-falling shimmering champagne-gold drooping filaments
        const count = 88;
        const speedBase = 138 + Math.random() * 42;
        for (let i = 0; i < count; i++) {
          const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
          const radial = 0.42 + Math.pow(Math.random(), 0.45) * 0.68;
          const speed = speedBase * radial;
          const warmMix = Math.random();
          pushSpark({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 18,
            age: 0,
            life: 2.15 + Math.random() * 0.9,
            drag: 0.946,
            gravity: 132,
            size: 1.65 + Math.random() * 0.85,
            r: Math.round(255),
            g: Math.round(182 + warmMix * 56),
            b: Math.round(62 + warmMix * 98),
            twinkle: true,
            maxTrail: 12,
            trail: [[x, y]],
          });
        }
      } else if (pat === 'saturn') {
        // Tilted 3D equatorial ring + contrasting spherical inner core burst
        const tiltX = 0.55 + Math.random() * 0.45;
        const rollZ = (Math.random() - 0.5) * 0.95;
        const cosTilt = Math.cos(tiltX);
        const cosRoll = Math.cos(rollZ);
        const sinRoll = Math.sin(rollZ);
        const ringCount = 68;
        const ringSpeed = 205 + Math.random() * 42;

        for (let i = 0; i < ringCount; i++) {
          const theta = (i / ringCount) * Math.PI * 2;
          const rx = Math.cos(theta) * ringSpeed;
          const ry = Math.sin(theta) * ringSpeed * cosTilt;
          const vx = rx * cosRoll - ry * sinRoll;
          const vy = rx * sinRoll + ry * cosRoll;
          pushSpark({
            x,
            y,
            vx,
            vy,
            age: 0,
            life: 1.45 + Math.random() * 0.42,
            drag: 0.958,
            gravity: 126,
            size: 2.1,
            r: sr,
            g: sg,
            b: sb,
            twinkle: i % 3 === 0,
            maxTrail: 8,
            trail: [[x, y]],
          });
        }

        // Inner planetary core burst
        const coreCount = 46;
        for (let i = 0; i < coreCount; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 35 + Math.random() * 88;
          pushSpark({
            x,
            y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            age: 0,
            life: 1.2 + Math.random() * 0.45,
            drag: 0.954,
            gravity: 138,
            size: 1.9,
            r: pr,
            g: pg,
            b: pb,
            twinkle: false,
            maxTrail: 6,
            trail: [[x, y]],
          });
        }
      } else if (pat === 'heart') {
        // Parametric heart curve: x = 16 sin^3(t), y = -(13 cos t - 5 cos 2t - 2 cos 3t - cos 4t)
        const tilt = (Math.random() - 0.5) * 0.28;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const scale = 11.2 + Math.random() * 2.4;

        const outerHeart = 76;
        for (let i = 0; i < outerHeart; i++) {
          const t = (i / outerHeart) * Math.PI * 2;
          const s = Math.sin(t);
          const hx = 16 * s * s * s;
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          const vx = (hx * cosT - hy * sinT) * scale;
          const vy = (hx * sinT + hy * cosT) * scale;
          pushSpark({
            x,
            y,
            vx,
            vy,
            age: 0,
            life: 1.55 + Math.random() * 0.42,
            drag: 0.958,
            gravity: 112,
            size: 2.2,
            r: pr,
            g: pg,
            b: pb,
            twinkle: i % 4 === 0,
            maxTrail: 7,
            trail: [[x, y]],
          });
        }

        // Inner warm gold heart contour
        const innerHeart = 32;
        for (let i = 0; i < innerHeart; i++) {
          const t = (i / innerHeart) * Math.PI * 2;
          const s = Math.sin(t);
          const hx = 16 * s * s * s;
          const hy = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
          const innerScale = scale * 0.56;
          const vx = (hx * cosT - hy * sinT) * innerScale;
          const vy = (hx * sinT + hy * cosT) * innerScale;
          pushSpark({
            x,
            y,
            vx,
            vy,
            age: 0,
            life: 1.25 + Math.random() * 0.35,
            drag: 0.955,
            gravity: 105,
            size: 1.75,
            r: sr,
            g: sg,
            b: sb,
            twinkle: true,
            maxTrail: 6,
            trail: [[x, y]],
          });
        }
      }

      // Enforce performance budget cleanly
      if (sim.sparks.length > MAX_SPARKS) {
        sim.sparks.splice(0, sim.sparks.length - MAX_SPARKS);
      }
    };

    const drawSkyline = (w: number, h: number) => {
      const waterH = 16;
      const horizonY = h - waterH;

      // Subtle atmospheric glow behind skyline when fireworks detonate
      if (sim.skyFlashIntensity > 0.005) {
        const horizonGlow = ctx.createLinearGradient(0, horizonY - h * 0.24, 0, horizonY);
        horizonGlow.addColorStop(0, 'rgba(0, 0, 0, 0)');
        horizonGlow.addColorStop(
          1,
          `rgba(${sim.skyFlashR}, ${sim.skyFlashG}, ${sim.skyFlashB}, ${(sim.skyFlashIntensity * 0.55).toFixed(3)})`
        );
        ctx.fillStyle = horizonGlow;
        ctx.fillRect(0, horizonY - h * 0.24, w, h * 0.24);
      }

      // Crisp city skyline silhouettes + warm architectural window lights
      for (let i = 0; i < SKYLINE_BUILDINGS.length; i++) {
        const b = SKYLINE_BUILDINGS[i];
        const bx = Math.floor(b.nx * w);
        const bw = Math.max(10, Math.ceil(b.nw * w));
        const bh = Math.max(24, Math.floor(b.nh * h));
        const by = horizonY - bh;

        ctx.fillStyle = '#06080f';
        ctx.fillRect(bx, by, bw, bh);

        // Stepped architectural setback crown
        if (b.hasSetback && bw >= 16) {
          const crownW = Math.floor(bw * 0.62);
          const crownH = Math.max(7, Math.floor(bh * 0.14));
          const crownX = bx + Math.floor((bw - crownW) * 0.5);
          ctx.fillRect(crownX, by - crownH, crownW, crownH);

          if (b.hasSpire) {
            const spireX = bx + Math.floor(bw * 0.5);
            const spireTop = by - crownH - Math.max(12, Math.floor(bh * 0.2));
            ctx.strokeStyle = '#111827';
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.moveTo(spireX, by - crownH);
            ctx.lineTo(spireX, spireTop);
            ctx.stroke();

            // Subtle blinking aviation beacon
            const blink = 0.35 + 0.65 * Math.max(0, Math.sin(sim.time * 2.6 + i));
            ctx.fillStyle = `rgba(255, 91, 55, ${blink.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(spireX, spireTop, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Subtle rim reflection on rooftop edge during sky flashes
        if (sim.skyFlashIntensity > 0.015) {
          ctx.fillStyle = `rgba(${sim.skyFlashR}, ${sim.skyFlashG}, ${sim.skyFlashB}, ${(sim.skyFlashIntensity * 0.65).toFixed(3)})`;
          ctx.fillRect(bx, by, bw, 1.2);
        } else {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.08)';
          ctx.fillRect(bx, by, bw, 1);
        }

        // Deterministic tiny warm office windows
        const padX = 4;
        const padY = 6;
        const innerW = bw - padX * 2;
        const innerH = bh - padY * 2;
        if (innerW >= 6 && innerH >= 10) {
          const stepX = Math.max(5, Math.floor(innerW / Math.min(b.cols, 6)));
          const stepY = Math.max(6, Math.floor(innerH / Math.min(b.rows, 10)));
          let seed = b.windowSeed;
          for (let wy = by + padY; wy < horizonY - 5; wy += stepY) {
            for (let wx = bx + padX; wx < bx + bw - padX - 2; wx += stepX) {
              seed = (seed * 1664525 + 1013904223) >>> 0;
              const rVal = (seed & 255) / 255;
              if (rVal < 0.22) {
                const warm = rVal < 0.16;
                ctx.fillStyle = warm
                  ? 'rgba(253, 224, 150, 0.24)'
                  : 'rgba(186, 230, 253, 0.16)';
                ctx.fillRect(wx, wy, 2.2, 2.8);
              }
            }
          }
        }
      }

      // Dark harbor water reflection strip at bottom
      const waterGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      waterGrad.addColorStop(0, '#050810');
      waterGrad.addColorStop(1, '#020408');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, horizonY, w, waterH);

      // Subtle shimmering water reflection of detonation flashes
      if (sim.flashes.length > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < sim.flashes.length; i++) {
          const f = sim.flashes[i];
          const rw = Math.min(180, f.maxRadius * 0.9);
          const rg = ctx.createLinearGradient(f.x - rw, horizonY, f.x + rw, horizonY);
          rg.addColorStop(0, 'rgba(0,0,0,0)');
          rg.addColorStop(0.5, `rgba(${f.r}, ${f.g}, ${f.b}, ${(f.alpha * 0.28).toFixed(3)})`);
          rg.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = rg;
          ctx.fillRect(f.x - rw, horizonY + 1, rw * 2, waterH - 2);
        }
        ctx.restore();
      }

      // Crisp waterfront shoreline hairline
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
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
            launchRocketTo(item.normX * w, item.normY * h, item.pattern);
          }
        }

        // Gentle celebratory auto-show cadence
        if (sim.autoShow) {
          sim.autoCooldown -= dt;
          if (sim.autoCooldown <= 0) {
            const nx = 0.16 + Math.random() * 0.68;
            const ny = 0.18 + Math.random() * 0.34;
            launchRocketTo(nx * w, ny * h);
            // Occasionally launch a companion shell for extra festive rhythm
            if (Math.random() < 0.26) {
              const nx2 = clamp(nx + (Math.random() < 0.5 ? -0.22 : 0.22), 0.14, 0.86);
              sim.scheduled.push({
                delay: 0.24 + Math.random() * 0.16,
                normX: nx2,
                normY: 0.2 + Math.random() * 0.28,
                pattern: pickConcretePattern(sim.pattern),
              });
            }
            sim.autoCooldown = 1.25 + Math.random() * 0.8;
          }
        }

        // Decay ambient sky flash
        sim.skyFlashIntensity = Math.max(0, sim.skyFlashIntensity - dt * 0.48);

        // Update rockets under gravity
        for (let i = sim.rockets.length - 1; i >= 0; i--) {
          const r = sim.rockets[i];
          r.age += dt;
          r.vy += ROCKET_GRAVITY * dt;
          r.x += r.vx * dt;
          r.y += r.vy * dt;
          r.trail.push([r.x, r.y]);
          if (r.trail.length > 12) r.trail.shift();

          // Tiny propellant exhaust embers
          if (Math.random() < 0.65 && sim.sparks.length < MAX_SPARKS) {
            sim.sparks.push({
              x: r.x + (Math.random() - 0.5) * 3,
              y: r.y + (Math.random() - 0.5) * 3,
              vx: -r.vx * 0.08 + (Math.random() - 0.5) * 28,
              vy: -r.vy * 0.08 + 20 + Math.random() * 26,
              age: 0,
              life: 0.24 + Math.random() * 0.22,
              drag: 0.94,
              gravity: 110,
              size: 1.15,
              r: 255,
              g: 214,
              b: 128,
              twinkle: false,
              maxTrail: 3,
              trail: [[r.x, r.y]],
            });
          }

          if (r.age >= r.flightTime) {
            sim.rockets.splice(i, 1);
            detonateRocket(r);
          }
        }

        // Update detonation flashes
        for (let i = sim.flashes.length - 1; i >= 0; i--) {
          const f = sim.flashes[i];
          f.radius += (f.maxRadius - f.radius) * Math.min(1, dt * 8.5);
          f.alpha -= dt * 1.65;
          if (f.alpha <= 0.01) {
            sim.flashes.splice(i, 1);
          }
        }

        // Update physical sparks with frame-rate-independent drag & gravity droop
        const dt60 = dt * 60;
        for (let i = sim.sparks.length - 1; i >= 0; i--) {
          const s = sim.sparks[i];
          s.age += dt;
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
          if (s.trail.length > s.maxTrail) {
            s.trail.shift();
          }
        }

        // --- RENDER FRAME ---
        // 1. Deep night sky backdrop
        const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
        skyGrad.addColorStop(0, '#03050b');
        skyGrad.addColorStop(0.62, '#080f1d');
        skyGrad.addColorStop(1, '#101a2e');
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, w, h);

        // 2. Ambient sky flash illumination wash
        if (sim.skyFlashIntensity > 0.004) {
          const flashWash = ctx.createRadialGradient(w * 0.5, h * 0.28, 10, w * 0.5, h * 0.35, Math.max(w, h) * 0.78);
          flashWash.addColorStop(
            0,
            `rgba(${sim.skyFlashR}, ${sim.skyFlashG}, ${sim.skyFlashB}, ${(sim.skyFlashIntensity * 0.55).toFixed(3)})`
          );
          flashWash.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = flashWash;
          ctx.fillRect(0, 0, w, h);
        }

        // 3. Subtle twinkling starfield
        for (let i = 0; i < SKY_STARS.length; i++) {
          const st = SKY_STARS[i];
          const tw = 0.55 + 0.45 * Math.sin(sim.time * st.speed + st.phase);
          ctx.fillStyle = `rgba(226, 238, 255, ${(st.baseAlpha * tw).toFixed(3)})`;
          ctx.fillRect(st.nx * w, st.ny * h, st.size, st.size);
        }

        // 4. Additive flashes, ascending rockets & luminous spark trails
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Localized detonation glow halos
        for (let i = 0; i < sim.flashes.length; i++) {
          const f = sim.flashes[i];
          const fg = ctx.createRadialGradient(f.x, f.y, 1, f.x, f.y, f.radius);
          fg.addColorStop(0, `rgba(255, 252, 238, ${(f.alpha * 0.85).toFixed(3)})`);
          fg.addColorStop(0.28, `rgba(${f.r}, ${f.g}, ${f.b}, ${(f.alpha * 0.45).toFixed(3)})`);
          fg.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Ascending rockets
        for (let i = 0; i < sim.rockets.length; i++) {
          const r = sim.rockets[i];
          const len = r.trail.length;
          if (len >= 2) {
            for (let k = 1; k < len; k++) {
              const frac = k / (len - 1);
              ctx.strokeStyle = `rgba(255, 222, 148, ${(frac * 0.78).toFixed(3)})`;
              ctx.lineWidth = 0.8 + frac * 1.9;
              ctx.beginPath();
              ctx.moveTo(r.trail[k - 1][0], r.trail[k - 1][1]);
              ctx.lineTo(r.trail[k][0], r.trail[k][1]);
              ctx.stroke();
            }
          }

          // Glowing rocket warhead nose
          const rg = ctx.createRadialGradient(r.x, r.y, 0.5, r.x, r.y, 9);
          rg.addColorStop(0, 'rgba(255, 253, 240, 0.98)');
          rg.addColorStop(0.45, 'rgba(251, 191, 36, 0.65)');
          rg.addColorStop(1, 'rgba(255, 91, 55, 0)');
          ctx.fillStyle = rg;
          ctx.beginPath();
          ctx.arc(r.x, r.y, 9, 0, Math.PI * 2);
          ctx.fill();
        }

        // Firework sparks & trails
        for (let i = 0; i < sim.sparks.length; i++) {
          const s = sim.sparks[i];
          const progress = s.age / s.life;
          let alpha = Math.pow(1 - progress, 1.35);

          if (s.twinkle && progress > 0.58) {
            const flicker = 0.35 + 0.65 * Math.abs(Math.sin(sim.time * 28 + i * 1.7));
            alpha *= flicker;
          }
          if (alpha <= 0.015) continue;

          const tLen = s.trail.length;
          if (tLen >= 2) {
            const headX = s.trail[tLen - 1][0];
            const headY = s.trail[tLen - 1][1];
            const tailX = s.trail[0][0];
            const tailY = s.trail[0][1];

            // Tapered luminous filament
            const tg = ctx.createLinearGradient(tailX, tailY, headX, headY);
            tg.addColorStop(0, `rgba(${s.r}, ${s.g}, ${s.b}, 0)`);
            tg.addColorStop(1, `rgba(${s.r}, ${s.g}, ${s.b}, ${(alpha * 0.88).toFixed(3)})`);
            ctx.strokeStyle = tg;
            ctx.lineWidth = Math.max(0.9, s.size * (1 - progress * 0.45));
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            for (let k = 1; k < tLen; k++) {
              ctx.lineTo(s.trail[k][0], s.trail[k][1]);
            }
            ctx.stroke();
          }

          // Hot glowing spark tip
          const tipR = Math.max(1.0, s.size * (1.15 - progress * 0.45));
          ctx.fillStyle = `rgba(255, 250, 236, ${(alpha * 0.92).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, tipR * 0.72, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(${s.r}, ${s.g}, ${s.b}, ${(alpha * 0.42).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x, s.y, tipR * 2.15, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();

        // 5. Crisp city skyline silhouette & harbor reflections on top
        drawSkyline(w, h);

        // Throttled HUD readout sync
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
      case 'chrysanthemum':
        return <Sun size={12} />;
      case 'willow':
        return <Sparkles size={12} />;
      case 'saturn':
        return <Orbit size={12} />;
      case 'heart':
        return <Heart size={12} />;
      case 'mixed':
        return <Flame size={12} />;
    }
  };

  const activePatternMeta = PATTERN_OPTIONS.find((p) => p.key === pattern) ?? PATTERN_OPTIONS[4];

  return (
    <section ref={sectionRef} id="fireworks" className="fireworks-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 50 / 50 标本终极压轴 · 物理重力烟花庆典 · PHYSICS FIREWORKS
            </div>
            <h2 className="specimen-title">
              物理重力烟花庆典 <span className="serif-italic">Grand Fireworks</span>
            </h2>
          </div>
          <p className="specimen-desc">
            50 标本终极压轴夜空舞台：点击天际任意位置从地平线发射重力抛物线礼花弹，在目标点绽放菊花球、金色垂柳、3D 星环双爆与参数心形等五种物理烟花，伴随夜空闪光照亮城市天际线。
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

          <div className="fireworks-actions">
            <button
              type="button"
              className={`dock-icon-btn fireworks-auto-btn ${autoShow ? 'on' : ''}`}
              onClick={() => setAutoShow((v) => !v)}
            >
              {autoShow ? <Pause size={13} /> : <Play size={13} />}
              {autoShow ? '自动盛大烟花秀：开' : '自动盛大烟花秀：关'}
            </button>

            <button
              type="button"
              className="shockwave-btn fireworks-salvo-btn"
              onClick={handleGrandSalvo}
            >
              <Sparkles size={13} />
              十连齐射终极礼花！
            </button>
          </div>
        </div>

        <div className="fireworks-stage" onPointerDown={handleStagePointerDown}>
          <canvas ref={canvasRef} className="fireworks-canvas" aria-hidden="true" />

          <div className="fireworks-hud-top">
            <span className="fireworks-chip">
              <span className={`fireworks-chip-dot ${autoShow ? '' : 'off'}`} />
              当前礼花弹：{activePatternMeta.label}
            </span>

            <span className="fireworks-chip">
              活跃火花 {hudSparks.toLocaleString()} · 累计升空 {hudLaunched.toLocaleString()} 发
            </span>
          </div>

          <div className="fireworks-hud-bottom">
            <span className="fireworks-chip">
              BALLISTIC GRAVITY · ADDITIVE SPARK GLOW · SKYLINE ILLUMINATION
            </span>
            <span className="fireworks-chip">
              点击夜空任意处定向发射礼花弹
            </span>
          </div>
        </div>

        <div className="fireworks-hint-row">
          <span>玩法彩蛋：连续快速点击夜空不同高度编排专属烟花交响，或点击「十连齐射终极礼花！」瞬间点燃 50 标本庆典高潮！</span>
          <span>SPECIMEN 50 / 50 · GRAND FINALE EDITION</span>
        </div>
      </div>
    </section>
  );
}
