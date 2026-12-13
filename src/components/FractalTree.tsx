import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Wind } from 'lucide-react';
import './FractalTree.css';

type SeasonKey = 'sakura' | 'summer' | 'autumn' | 'cyber';

interface SeasonConfig {
  key: SeasonKey;
  label: string;
  enLabel: string;
  swatchClass: string;
  isDaylight: boolean;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunGlow: string;
  groundBack: string;
  groundFront: string;
  barkBase: string;
  barkTip: string;
  blossomColors: string[];
  blossomCore: string;
  petalColors: string[];
  moteColor: string;
  isCyber: boolean;
}

const SEASONS: SeasonConfig[] = [
  {
    key: 'sakura',
    label: '春日樱花',
    enLabel: 'Spring Sakura',
    swatchClass: 'tree-swatch-sakura',
    isDaylight: true,
    skyTop: '#fcf7f4',
    skyMid: '#f6f1ee',
    skyBottom: '#efe1dc',
    sunColor: 'rgba(255, 246, 236, 0.95)',
    sunGlow: 'rgba(255, 200, 195, 0.34)',
    groundBack: '#e5d8d3',
    groundFront: '#d8c8c2',
    barkBase: '#4a3228',
    barkTip: '#7a5748',
    blossomColors: ['#ffb7c5', '#ffd1dc', '#ff9eb5', '#ffe4ec', '#f8a5b8'],
    blossomCore: '#fff5c0',
    petalColors: ['#ffb7c5', '#ffd4df', '#ff96ae', '#ffeaf0'],
    moteColor: 'rgba(255, 255, 255, 0.65)',
    isCyber: false,
  },
  {
    key: 'summer',
    label: '仲夏翠林',
    enLabel: 'Summer Canopy',
    swatchClass: 'tree-swatch-summer',
    isDaylight: true,
    skyTop: '#f5faef',
    skyMid: '#e8f3e4',
    skyBottom: '#d6ead5',
    sunColor: 'rgba(255, 252, 224, 0.95)',
    sunGlow: 'rgba(190, 242, 100, 0.28)',
    groundBack: '#c8dfc5',
    groundFront: '#b1cfa9',
    barkBase: '#453122',
    barkTip: '#70543a',
    blossomColors: ['#10b981', '#059669', '#34d399', '#65a30d', '#a3e635'],
    blossomCore: '#ecfccb',
    petalColors: ['#34d399', '#10b981', '#84cc16', '#bef264'],
    moteColor: 'rgba(254, 249, 195, 0.72)',
    isCyber: false,
  },
  {
    key: 'autumn',
    label: '深秋红枫',
    enLabel: 'Autumn Maple',
    swatchClass: 'tree-swatch-autumn',
    isDaylight: false,
    skyTop: '#241316',
    skyMid: '#5c2520',
    skyBottom: '#d97736',
    sunColor: 'rgba(255, 224, 150, 0.92)',
    sunGlow: 'rgba(245, 158, 11, 0.36)',
    groundBack: '#2d1614',
    groundFront: '#1b0d0d',
    barkBase: '#271512',
    barkTip: '#533025',
    blossomColors: ['#dc2626', '#ea580c', '#f59e0b', '#fbbf24', '#b91c1c'],
    blossomCore: '#fef08a',
    petalColors: ['#ef4444', '#f97316', '#f59e0b', '#fcd34d'],
    moteColor: 'rgba(253, 224, 71, 0.45)',
    isCyber: false,
  },
  {
    key: 'cyber',
    label: '赛博霓虹',
    enLabel: 'Cyber Wireframe',
    swatchClass: 'tree-swatch-cyber',
    isDaylight: false,
    skyTop: '#05070c',
    skyMid: '#080e18',
    skyBottom: '#0e1726',
    sunColor: 'rgba(56, 189, 248, 0.22)',
    sunGlow: 'rgba(56, 189, 248, 0.12)',
    groundBack: '#09111e',
    groundFront: '#060a13',
    barkBase: '#0ea5e9',
    barkTip: '#38bdf8',
    blossomColors: ['#38bdf8', '#ff5b37', '#7dd3fc', '#fbbf24', '#06b6d4'],
    blossomCore: '#ffffff',
    petalColors: ['#38bdf8', '#ff5b37', '#7dd3fc', '#fbbf24'],
    moteColor: 'rgba(56, 189, 248, 0.55)',
    isCyber: true,
  },
];

const SEASON_MAP: Record<SeasonKey, SeasonConfig> = {
  sakura: SEASONS[0],
  summer: SEASONS[1],
  autumn: SEASONS[2],
  cyber: SEASONS[3],
};

interface TreeBranch {
  id: number;
  parentIndex: number;
  depth: number;
  maxDepth: number;
  side: number; // -1 left, 0 trunk/center, 1 right
  angleJitter: number; // radians
  lengthRatio: number;
  thicknessRatio: number;
  swayPhase: number;
  swayFreq: number;
  blossomSeed: number;
  colorIdx: number;
  hasBlossom: boolean;
  // Computed per-frame world coordinates
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  worldAngle: number;
  currentScale: number;
}

interface FallingPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  rotSpeed: number;
  flutterPhase: number;
  flutterFreq: number;
  colorIdx: number;
  alpha: number;
  landed: boolean;
  life: number;
  maxLife: number;
}

interface GustRipple {
  x: number;
  y: number;
  age: number;
  maxAge: number;
}

// Fast deterministic PRNG (Mulberry32)
function createRng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function easeOutCubic(t: number): number {
  const u = clamp(t, 0, 1);
  return 1 - (1 - u) * (1 - u) * (1 - u);
}

function buildTreeNodes(seed: number): TreeBranch[] {
  const rand = createRng(seed);
  const branches: TreeBranch[] = [];
  const maxDepth = 8;

  const addBranch = (
    parentIndex: number,
    depth: number,
    side: number,
    lenScale: number
  ) => {
    const id = branches.length;
    const isTerminal = depth >= maxDepth - 2;
    branches.push({
      id,
      parentIndex,
      depth,
      maxDepth,
      side,
      angleJitter: (rand() - 0.5) * (depth === 0 ? 0.08 : 0.24),
      lengthRatio: lenScale * (0.86 + rand() * 0.24),
      thicknessRatio: Math.pow(0.7, depth) * (0.92 + rand() * 0.16),
      swayPhase: rand() * Math.PI * 2,
      swayFreq: 0.9 + rand() * 0.7,
      blossomSeed: rand(),
      colorIdx: Math.floor(rand() * 5),
      hasBlossom: isTerminal && (depth === maxDepth || rand() < 0.78),
      x0: 0,
      y0: 0,
      x1: 0,
      y1: 0,
      worldAngle: -Math.PI / 2,
      currentScale: 0,
    });

    if (depth >= maxDepth) return;

    const childScale = lenScale * (0.72 + rand() * 0.08);
    // Natural organic pruning at very deep twigs so crown stays airy and poetic
    const skipLeft = depth >= 6 && rand() < 0.14;
    const skipRight = depth >= 6 && rand() < 0.14;

    if (!skipLeft) {
      addBranch(id, depth + 1, -1, childScale * (0.92 + rand() * 0.14));
    }
    if (!skipRight) {
      addBranch(id, depth + 1, 1, childScale * (0.92 + rand() * 0.14));
    }
    // Occasional central leader shoot on lower boughs for fuller Japanese sakura silhouette
    if (depth >= 1 && depth <= 3 && rand() < 0.28) {
      addBranch(id, depth + 1, (rand() - 0.5) * 0.35, childScale * 0.84);
    }
  };

  addBranch(-1, 0, 0, 1.0);
  return branches;
}

export function FractalTree() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [season, setSeason] = useState<SeasonKey>('sakura');
  const [branchAngleDeg, setBranchAngleDeg] = useState<number>(24);
  const [windStrength, setWindStrength] = useState<number>(42);
  const [branchCount, setBranchCount] = useState<number>(0);
  const [petalCount, setPetalCount] = useState<number>(0);

  const simRef = useRef({
    inView: true,
    season: 'sakura' as SeasonKey,
    branchAngleDeg: 24,
    windStrength: 42,
    seed: 202604,
    branches: [] as TreeBranch[],
    petals: [] as FallingPetal[],
    ripples: [] as GustRipple[],
    growth: 0.02,
    time: 0,
    shakeVel: 0,
    shakeOffset: 0,
    pointerActive: false,
    pointerX: 0,
    pointerY: 0,
    pointerVx: 0,
    width: 960,
    height: 540,
  });

  simRef.current.season = season;
  simRef.current.branchAngleDeg = branchAngleDeg;
  simRef.current.windStrength = windStrength;

  const spawnPetalsFromTips = useCallback((count: number, focusX?: number, focusY?: number) => {
    const sim = simRef.current;
    const candidates = sim.branches.filter((b) => b.hasBlossom && b.currentScale > 0.5);
    if (candidates.length === 0) return;

    const maxPetals = 260;
    for (let i = 0; i < count; i++) {
      if (sim.petals.length >= maxPetals) {
        // Recycle oldest landed or fading petal
        const oldIdx = sim.petals.findIndex((p) => p.landed);
        if (oldIdx >= 0) {
          sim.petals.splice(oldIdx, 1);
        } else {
          sim.petals.shift();
        }
      }

      // Pick tip biased near click point if provided
      let chosen = candidates[Math.floor(Math.random() * candidates.length)];
      if (focusX !== undefined && focusY !== undefined && Math.random() < 0.72) {
        let bestDist = Infinity;
        for (let k = 0; k < 8; k++) {
          const probe = candidates[Math.floor(Math.random() * candidates.length)];
          const d = Math.hypot(probe.x1 - focusX, probe.y1 - focusY);
          if (d < bestDist) {
            bestDist = d;
            chosen = probe;
          }
        }
      }

      const windBias = (sim.windStrength / 100) * 55;
      const isCyber = sim.season === 'cyber';
      sim.petals.push({
        x: chosen.x1 + (Math.random() - 0.5) * 14,
        y: chosen.y1 + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.22) * 38 + windBias * (0.4 + Math.random() * 0.7),
        vy: isCyber
          ? (Math.random() - 0.65) * 32
          : 18 + Math.random() * 34,
        size: isCyber ? 2.4 + Math.random() * 3.4 : 4 + Math.random() * 5.2,
        rot: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 4.2,
        flutterPhase: Math.random() * Math.PI * 2,
        flutterFreq: 2.2 + Math.random() * 2.8,
        colorIdx: Math.floor(Math.random() * 4),
        alpha: 0.92,
        landed: false,
        life: 0,
        maxLife: 10 + Math.random() * 9,
      });
    }
  }, []);

  const triggerShake = useCallback(
    (burstCount = 46, focusX?: number, focusY?: number) => {
      const sim = simRef.current;
      sim.shakeVel += (Math.random() < 0.5 ? 1 : -1) * 0.34;
      if (focusX !== undefined && focusY !== undefined) {
        sim.ripples.push({ x: focusX, y: focusY, age: 0, maxAge: 0.75 });
      }
      spawnPetalsFromTips(burstCount, focusX, focusY);
    },
    [spawnPetalsFromTips]
  );

  const handleRegrow = useCallback(() => {
    const sim = simRef.current;
    sim.seed = (sim.seed * 1664525 + 1013904223) >>> 0;
    sim.branches = buildTreeNodes(sim.seed);
    sim.petals = [];
    sim.ripples = [];
    sim.growth = 0;
    sim.shakeVel = 0;
    sim.shakeOffset = 0;
    setBranchCount(sim.branches.length);
    setPetalCount(0);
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

  // Main HiDPI Canvas simulation & rendering loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = simRef.current;
    sim.branches = buildTreeNodes(sim.seed);
    setBranchCount(sim.branches.length);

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

    let rafId = 0;
    let lastNow = performance.now();
    let hudTimer = 0;
    let ambientPetalAccum = 0;

    // Subtle ground elevation curve so fallen petals rest organically on the hill
    const getGroundY = (x: number, w: number, h: number) => {
      const norm = x / Math.max(1, w);
      return h * 0.91 - Math.sin(norm * Math.PI) * (h * 0.045) - Math.cos(norm * Math.PI * 2.3) * 4;
    };

    const drawPetalShape = (
      p: FallingPetal,
      cfg: SeasonConfig
    ) => {
      const color = cfg.petalColors[p.colorIdx % cfg.petalColors.length];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      const tumble = p.landed ? 0.45 : 0.35 + Math.abs(Math.cos(p.flutterPhase)) * 0.65;
      ctx.scale(1, tumble);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = color;

      if (cfg.isCyber) {
        // Glowing holographic diamond shard
        ctx.shadowColor = color;
        ctx.shadowBlur = 10;
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(0, -s * 1.4);
        ctx.lineTo(s * 0.9, 0);
        ctx.lineTo(0, s * 1.4);
        ctx.lineTo(-s * 0.9, 0);
        ctx.closePath();
        ctx.fill();
      } else if (cfg.key === 'autumn') {
        // Crisp 3-lobed autumn maple leaf silhouette
        const s = p.size * 1.15;
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.36, -s * 0.22);
        ctx.lineTo(s * 0.95, -s * 0.35);
        ctx.lineTo(s * 0.48, s * 0.25);
        ctx.lineTo(s * 0.65, s * 0.78);
        ctx.lineTo(0, s * 0.42);
        ctx.lineTo(-s * 0.65, s * 0.78);
        ctx.lineTo(-s * 0.48, s * 0.25);
        ctx.lineTo(-s * 0.95, -s * 0.35);
        ctx.lineTo(-s * 0.36, -s * 0.22);
        ctx.closePath();
        ctx.fill();
      } else if (cfg.key === 'summer') {
        // Pointed summer leaf
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(-s * 1.1, 0);
        ctx.quadraticCurveTo(0, -s * 0.85, s * 1.1, 0);
        ctx.quadraticCurveTo(0, s * 0.85, -s * 1.1, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        // Delicate notched sakura petal
        const s = p.size;
        ctx.beginPath();
        ctx.moveTo(0, s * 0.85);
        ctx.bezierCurveTo(-s * 0.95, s * 0.25, -s * 0.85, -s * 0.85, -s * 0.16, -s * 0.95);
        ctx.lineTo(0, -s * 0.62);
        ctx.lineTo(s * 0.16, -s * 0.95);
        ctx.bezierCurveTo(s * 0.85, -s * 0.85, s * 0.95, s * 0.25, 0, s * 0.85);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
    };

    const renderFrame = (dt: number) => {
      const cfg = SEASON_MAP[sim.season];
      const w = sim.width;
      const h = sim.height;

      sim.time += dt;
      if (sim.growth < 1) {
        sim.growth = Math.min(1, sim.growth + dt * 0.37);
      }

      // Spring-damped shake oscillator
      const springK = 36;
      const damping = 5.4;
      const accel = -springK * sim.shakeOffset - damping * sim.shakeVel;
      sim.shakeVel += accel * dt;
      sim.shakeOffset += sim.shakeVel * dt;

      // 1. Sky backdrop
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, cfg.skyTop);
      skyGrad.addColorStop(0.56, cfg.skyMid);
      skyGrad.addColorStop(1, cfg.skyBottom);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Sun / Moon orb or Cyber horizon grid
      if (cfg.isCyber) {
        // Subtle architectural cyber wireframe horizon & scan grid
        const horizonY = h * 0.84;
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 7; i++) {
          const t = i / 7;
          const gy = horizonY + Math.pow(t, 1.8) * (h - horizonY);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
        }
        const vanishX = w * 0.5;
        for (let i = -8; i <= 8; i++) {
          ctx.beginPath();
          ctx.moveTo(vanishX + i * 28, horizonY);
          ctx.lineTo(vanishX + i * 115, h);
          ctx.stroke();
        }
        // Subtle radial glow behind tree
        const glow = ctx.createRadialGradient(w * 0.5, h * 0.52, 10, w * 0.5, h * 0.52, Math.max(w, h) * 0.45);
        glow.addColorStop(0, 'rgba(56, 189, 248, 0.13)');
        glow.addColorStop(0.5, 'rgba(255, 91, 55, 0.05)');
        glow.addColorStop(1, 'transparent');
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      } else {
        const sunX = cfg.key === 'autumn' ? w * 0.72 : w * 0.78;
        const sunY = cfg.key === 'autumn' ? h * 0.58 : h * 0.22;
        const sunR = Math.min(w, h) * (cfg.key === 'autumn' ? 0.14 : 0.11);

        const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.4);
        halo.addColorStop(0, cfg.sunGlow);
        halo.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = halo;
        ctx.fillRect(0, 0, w, h);

        ctx.fillStyle = cfg.sunColor;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunR * 0.52, 0, Math.PI * 2);
        ctx.fill();
      }

      // Soft atmospheric drifting motes
      ctx.save();
      ctx.fillStyle = cfg.moteColor;
      for (let i = 0; i < 18; i++) {
        const mx = ((i * 137.5 + sim.time * (8 + (i % 5) * 3)) % (w + 40)) - 20;
        const my = ((i * 73.1 + Math.sin(sim.time * 0.7 + i) * 18) % (h * 0.82)) + 16;
        const r = 1.1 + (i % 3) * 0.65;
        ctx.globalAlpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(sim.time * 1.4 + i));
        ctx.beginPath();
        ctx.arc(mx, my, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 2. Distant rolling hill & foreground mound
      if (!cfg.isCyber) {
        ctx.fillStyle = cfg.groundBack;
        ctx.beginPath();
        ctx.moveTo(0, h);
        ctx.lineTo(0, h * 0.87);
        ctx.quadraticCurveTo(w * 0.28, h * 0.81, w * 0.56, h * 0.87);
        ctx.quadraticCurveTo(w * 0.82, h * 0.92, w, h * 0.84);
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = cfg.groundFront;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 24) {
          ctx.lineTo(x, getGroundY(x, w, h));
        }
        ctx.lineTo(w, getGroundY(w, w, h));
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fill();
      }

      // 3. Update & draw recursive fractal tree with harmonic wind
      const branches = sim.branches;
      const baseLen = Math.min(w * 0.175, h * 0.255);
      const baseThick = Math.max(9, Math.min(w, h) * 0.026);
      const spreadRad = (sim.branchAngleDeg * Math.PI) / 180;
      const windNorm = sim.windStrength / 100;
      const gustGlobal =
        windNorm *
        (0.06 + 0.095 * Math.sin(sim.time * 1.35) + 0.045 * Math.sin(sim.time * 2.85 + 1.1));

      const rootX = w * 0.5;
      const rootY = cfg.isCyber ? h * 0.9 : getGroundY(rootX, w, h) + 5;

      // Ground contact shadow beneath trunk
      ctx.save();
      ctx.fillStyle = cfg.isCyber
        ? 'rgba(56, 189, 248, 0.16)'
        : cfg.isDaylight
          ? 'rgba(74, 50, 40, 0.14)'
          : 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(rootX, rootY + 2, baseLen * 0.65, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      const pointerGust = sim.pointerActive ? clamp(sim.pointerVx * 0.0022, -0.18, 0.18) : 0;
      sim.pointerVx *= 0.9;

      // Pass 1: Compute kinematics & draw tapered branches
      ctx.lineCap = 'round';
      for (let i = 0; i < branches.length; i++) {
        const b = branches[i];
        const startAt = (b.depth / (b.maxDepth + 1.35)) * 0.78;
        const span = 0.24;
        const localGrowth = easeOutCubic((sim.growth - startAt) / span);
        b.currentScale = localGrowth;
        if (localGrowth <= 0.001) continue;

        const depthWeight = Math.pow(b.depth / b.maxDepth, 1.35);
        const harmonic =
          windNorm *
            depthWeight *
            0.22 *
            Math.sin(sim.time * (1.6 + b.swayFreq) + b.swayPhase + b.depth * 0.55) +
          (gustGlobal + pointerGust) * (0.25 + depthWeight * 1.35) +
          sim.shakeOffset * (0.12 + depthWeight * 0.9);

        if (b.parentIndex < 0) {
          b.x0 = rootX;
          b.y0 = rootY;
          b.worldAngle = -Math.PI / 2 + b.angleJitter + harmonic * 0.22;
        } else {
          const parent = branches[b.parentIndex];
          b.x0 = parent.x1;
          b.y0 = parent.y1;
          b.worldAngle =
            parent.worldAngle +
            b.side * spreadRad +
            b.angleJitter +
            harmonic * 0.34;
        }

        const segLen = baseLen * b.lengthRatio * localGrowth;
        b.x1 = b.x0 + Math.cos(b.worldAngle) * segLen;
        b.y1 = b.y0 + Math.sin(b.worldAngle) * segLen;

        const strokeW = Math.max(0.85, baseThick * b.thicknessRatio * (0.45 + 0.55 * localGrowth));

        if (cfg.isCyber) {
          const isAccent = b.depth >= 6 && b.colorIdx === 1;
          ctx.strokeStyle = isAccent ? 'rgba(255, 91, 55, 0.85)' : 'rgba(56, 189, 248, 0.82)';
          ctx.lineWidth = Math.max(0.9, strokeW * 0.58);
          ctx.shadowColor = isAccent ? '#ff5b37' : '#38bdf8';
          ctx.shadowBlur = b.depth <= 2 ? 12 : 6;
          ctx.beginPath();
          ctx.moveTo(b.x0, b.y0);
          ctx.lineTo(b.x1, b.y1);
          ctx.stroke();

          // Subtle luminous node joint on main splits
          if (b.depth <= 4) {
            ctx.shadowBlur = 0;
            ctx.fillStyle = '#e0f2fe';
            ctx.beginPath();
            ctx.arc(b.x1, b.y1, Math.max(1.5, strokeW * 0.22), 0, Math.PI * 2);
            ctx.fill();
          }
        } else {
          ctx.shadowBlur = 0;
          ctx.strokeStyle = b.depth < 4 ? cfg.barkBase : cfg.barkTip;
          ctx.lineWidth = strokeW;
          ctx.beginPath();
          ctx.moveTo(b.x0, b.y0);
          ctx.lineTo(b.x1, b.y1);
          ctx.stroke();
        }
      }
      ctx.shadowBlur = 0;

      // Pass 2: Draw lush seasonal blossoms / foliage clusters on grown terminal twigs
      for (let i = 0; i < branches.length; i++) {
        const b = branches[i];
        if (!b.hasBlossom || b.currentScale < 0.45) continue;

        const bloomProgress = easeOutCubic((b.currentScale - 0.45) / 0.55);
        const col = cfg.blossomColors[b.colorIdx % cfg.blossomColors.length];
        const colAlt = cfg.blossomColors[(b.colorIdx + 2) % cfg.blossomColors.length];

        if (cfg.isCyber) {
          const pulse = 0.72 + 0.28 * Math.sin(sim.time * 3.4 + b.swayPhase);
          const r = (2.6 + b.blossomSeed * 3.6) * bloomProgress * pulse;
          ctx.save();
          ctx.fillStyle = col;
          ctx.shadowColor = col;
          ctx.shadowBlur = 12;
          ctx.translate(b.x1, b.y1);
          ctx.rotate(sim.time * 0.6 + b.swayPhase);
          ctx.fillRect(-r, -r, r * 2, r * 2);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(-r * 0.35, -r * 0.35, r * 0.7, r * 0.7);
          ctx.restore();
        } else if (cfg.key === 'sakura') {
          const baseR = (4.8 + b.blossomSeed * 5.4) * bloomProgress;
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.88;
          // Soft 3-puff sakura cluster for organic fullness
          ctx.beginPath();
          ctx.arc(b.x1, b.y1, baseR, 0, Math.PI * 2);
          ctx.arc(
            b.x1 + Math.cos(b.swayPhase) * baseR * 0.75,
            b.y1 + Math.sin(b.swayPhase) * baseR * 0.65,
            baseR * 0.76,
            0,
            Math.PI * 2
          );
          ctx.fill();

          ctx.fillStyle = colAlt;
          ctx.globalAlpha = 0.78;
          ctx.beginPath();
          ctx.arc(
            b.x1 - Math.sin(b.swayPhase) * baseR * 0.65,
            b.y1 + Math.cos(b.swayPhase) * baseR * 0.55,
            baseR * 0.68,
            0,
            Math.PI * 2
          );
          ctx.fill();

          if (b.blossomSeed > 0.55) {
            ctx.fillStyle = cfg.blossomCore;
            ctx.globalAlpha = 0.9;
            ctx.beginPath();
            ctx.arc(b.x1, b.y1, Math.max(1.2, baseR * 0.24), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        } else if (cfg.key === 'summer') {
          const baseR = (5.8 + b.blossomSeed * 6.5) * bloomProgress;
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.84;
          ctx.beginPath();
          ctx.ellipse(
            b.x1,
            b.y1,
            baseR * 1.25,
            baseR * 0.82,
            b.worldAngle + 0.3,
            0,
            Math.PI * 2
          );
          ctx.fill();
          ctx.fillStyle = colAlt;
          ctx.globalAlpha = 0.68;
          ctx.beginPath();
          ctx.ellipse(
            b.x1 + Math.cos(b.swayPhase) * baseR * 0.6,
            b.y1 - Math.sin(b.swayPhase) * baseR * 0.4,
            baseR * 0.9,
            baseR * 0.62,
            b.worldAngle - 0.5,
            0,
            Math.PI * 2
          );
          ctx.fill();
          ctx.globalAlpha = 1;
        } else {
          // Autumn maple foliage clusters
          const baseR = (5.2 + b.blossomSeed * 6.2) * bloomProgress;
          ctx.fillStyle = col;
          ctx.globalAlpha = 0.88;
          ctx.beginPath();
          ctx.arc(b.x1, b.y1, baseR, 0, Math.PI * 2);
          ctx.arc(
            b.x1 + Math.cos(b.swayPhase) * baseR * 0.72,
            b.y1 + Math.sin(b.swayPhase) * baseR * 0.58,
            baseR * 0.74,
            0,
            Math.PI * 2
          );
          ctx.fill();
          ctx.fillStyle = colAlt;
          ctx.globalAlpha = 0.75;
          ctx.beginPath();
          ctx.arc(
            b.x1 - Math.cos(b.swayPhase) * baseR * 0.55,
            b.y1 - baseR * 0.3,
            baseR * 0.62,
            0,
            Math.PI * 2
          );
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }

      // 4. Ambient shedding once canopy is blooming
      if (sim.growth > 0.72) {
        ambientPetalAccum += dt * (2.6 + windNorm * 10.5);
        while (ambientPetalAccum >= 1) {
          ambientPetalAccum -= 1;
          spawnPetalsFromTips(1);
        }
      }

      // 5. Update & draw fluttering petals / leaves / cyber sparks
      for (let i = sim.petals.length - 1; i >= 0; i--) {
        const p = sim.petals[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          sim.petals.splice(i, 1);
          continue;
        }

        if (!p.landed) {
          p.flutterPhase += p.flutterFreq * dt;
          p.rot += p.rotSpeed * dt;

          if (cfg.isCyber) {
            // Cyber sparks drift & rise smoothly in data streams
            p.vx += (windNorm * 35 + Math.sin(p.flutterPhase) * 26 - p.vx) * dt * 1.4;
            p.vy += (-16 + Math.cos(p.flutterPhase * 0.8) * 18 - p.vy) * dt * 1.2;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            if (p.life > p.maxLife - 2) {
              p.alpha = Math.max(0, (p.maxLife - p.life) / 2);
            }
          } else {
            const targetVx = windNorm * 95 + Math.sin(p.flutterPhase) * 44;
            const targetVy = 26 + (1 - windNorm * 0.25) * 22 + Math.cos(p.flutterPhase * 1.3) * 12;
            p.vx += (targetVx - p.vx) * dt * 1.9;
            p.vy += (targetVy - p.vy) * dt * 1.7;

            // Gentle interactive pointer wake
            if (sim.pointerActive) {
              const dx = p.x - sim.pointerX;
              const dy = p.y - sim.pointerY;
              const dist = Math.hypot(dx, dy);
              if (dist < 90 && dist > 1) {
                const push = (1 - dist / 90) * 180 * dt;
                p.vx += (dx / dist) * push + sim.pointerVx * 0.08;
                p.vy += (dy / dist) * push * 0.6;
              }
            }

            p.x += p.vx * dt;
            p.y += p.vy * dt;

            const groundY = getGroundY(clamp(p.x, 0, w), w, h) + (p.colorIdx * 3.5);
            if (p.y >= groundY) {
              p.y = groundY;
              p.landed = true;
              p.vx = 0;
              p.vy = 0;
              p.rotSpeed = 0;
            }
          }

          if (p.x < -40 || p.x > w + 40 || p.y < -40 || p.y > h + 40) {
            sim.petals.splice(i, 1);
            continue;
          }
        } else {
          // Fade out softly on the ground near end of life
          if (p.life > p.maxLife - 2.4) {
            p.alpha = Math.max(0, ((p.maxLife - p.life) / 2.4) * 0.85);
          }
        }

        drawPetalShape(p, cfg);
      }

      // 6. Click wind-gust rings
      for (let i = sim.ripples.length - 1; i >= 0; i--) {
        const rp = sim.ripples[i];
        rp.age += dt;
        if (rp.age >= rp.maxAge) {
          sim.ripples.splice(i, 1);
          continue;
        }
        const prog = rp.age / rp.maxAge;
        const radius = 12 + easeOutCubic(prog) * 76;
        ctx.save();
        ctx.strokeStyle = cfg.isCyber
          ? `rgba(56, 189, 248, ${(1 - prog) * 0.55})`
          : cfg.isDaylight
            ? `rgba(232, 93, 124, ${(1 - prog) * 0.35})`
            : `rgba(251, 191, 36, ${(1 - prog) * 0.45})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (sim.inView) {
        renderFrame(dt);
        hudTimer += dt;
        if (hudTimer >= 0.25) {
          hudTimer = 0;
          setPetalCount(sim.petals.length);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [spawnPetalsFromTips]);

  const activeSeason = SEASON_MAP[season];

  return (
    <section ref={sectionRef} id="tree" className="tree-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 39 / 递归分形与四季落花物理 · RECURSIVE FRACTAL TREE
            </div>
            <h2 className="specimen-title">
              四季风动分形树 <span className="serif-italic">Fractal Tree</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯 Canvas 2D 递归分形生长引擎：从主干到嫩梢逐层绽放，叠加坡度谐波风场与落花翻滚物理；点击画布任意位置可惊起一阵风并摇落满树花瓣。
          </p>
        </div>

        <div className="tree-toolbar">
          <div className="mode-pills tree-season-pills" role="tablist" aria-label="四季调色盘切换">
            {SEASONS.map((s) => (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={season === s.key}
                className={`mode-pill tree-season-pill ${season === s.key ? 'active' : ''}`}
                onClick={() => setSeason(s.key)}
              >
                <span className={`tree-swatch ${s.swatchClass}`} aria-hidden="true" />
                {s.label}
              </button>
            ))}
          </div>

          <div className="tree-actions-top">
            <button
              type="button"
              className="tree-action-btn"
              onClick={handleRegrow}
            >
              <RefreshCw size={13} />
              重新从种子生长
            </button>
            <button
              type="button"
              className="tree-action-btn is-primary"
              onClick={() => triggerShake(52)}
            >
              <Wind size={13} />
              摇落一阵花瓣
            </button>
          </div>
        </div>

        <div
          className={`tree-stage-frame season-${season} ${activeSeason.isDaylight ? 'is-daylight' : ''}`}
        >
          <div
            className="tree-canvas-wrap"
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = e.clientX - rect.left;
              const ny = e.clientY - rect.top;
              const sim = simRef.current;
              sim.pointerVx = sim.pointerActive ? nx - sim.pointerX : 0;
              sim.pointerX = nx;
              sim.pointerY = ny;
              sim.pointerActive = true;
            }}
            onPointerLeave={() => {
              simRef.current.pointerActive = false;
              simRef.current.pointerVx = 0;
            }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              triggerShake(42, e.clientX - rect.left, e.clientY - rect.top);
            }}
          >
            <canvas
              ref={canvasRef}
              className="tree-canvas"
              aria-label="四季风动递归分形树画布，点击可摇落花瓣"
            />

            <div className="tree-hud-top">
              <div className="tree-chip">
                <span className="tree-chip-dot" aria-hidden="true" />
                <span>
                  {activeSeason.label} · {activeSeason.enLabel.toUpperCase()}
                </span>
              </div>
              <div className="tree-chip">
                <span>枝干 {branchCount}</span>
                <span>·</span>
                <span>飘落粒子 {petalCount}</span>
              </div>
            </div>
          </div>

          <div className="tree-dock">
            <div className="tree-dock-sliders">
              <label className="tree-slider-label">
                <span>分叉角度</span>
                <input
                  type="range"
                  min={14}
                  max={38}
                  step={1}
                  value={branchAngleDeg}
                  onChange={(e) => setBranchAngleDeg(Number(e.target.value))}
                  aria-label="分叉角度"
                />
                <span className="tree-slider-val">{branchAngleDeg}°</span>
              </label>

              <label className="tree-slider-label">
                <span>风力摇曳</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={windStrength}
                  onChange={(e) => setWindStrength(Number(e.target.value))}
                  aria-label="风力摇曳"
                />
                <span className="tree-slider-val">{windStrength}%</span>
              </label>
            </div>

            <div className="tree-dock-hint">
              点击画布摇落花瓣 · 移动指针轻拂枝梢
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
