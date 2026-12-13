import { useCallback, useEffect, useRef, useState } from 'react';
import { Orbit, Pause, Play, Sparkles, Sun, Trash2 } from 'lucide-react';
import './GravityOrbits.css';

type OrbitPreset = 'solar' | 'binary' | 'cluster';

interface PlanetPalette {
  core: string;
  rim: string;
  rgb: string;
}

interface Body {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
  radius: number;
  isStar: boolean;
  palette: PlanetPalette;
  trailX: number[];
  trailY: number[];
}

interface MergerFlash {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  rgb: string;
  sparks: { angle: number; dist: number; speed: number; size: number }[];
}

interface BgStar {
  nx: number;
  ny: number;
  size: number;
  baseAlpha: number;
  phase: number;
  speed: number;
}

interface DragAim {
  active: boolean;
  startX: number;
  startY: number;
  currX: number;
  currY: number;
}

interface PreviewPoint {
  x: number;
  y: number;
}

const G_CONST = 0.56;
const SOFTENING_SQ = 38;
const TRAIL_MAX = 72;
const SUBSTEPS = 4;
const LAUNCH_VELOCITY_SCALE = 0.046;
const PREVIEW_STEPS = 60;
const MAX_BODIES = 48;

const STAR_GOLD: PlanetPalette = {
  core: '#fffbeb',
  rim: '#f59e0b',
  rgb: '245, 158, 11',
};

const STAR_CYAN: PlanetPalette = {
  core: '#f0f9ff',
  rim: '#38bdf8',
  rgb: '56, 189, 248',
};

const PLANET_PALETTES: PlanetPalette[] = [
  { core: '#bae6fd', rim: '#38bdf8', rgb: '56, 189, 248' },
  { core: '#fecdd3', rim: '#ff5b37', rgb: '255, 91, 55' },
  { core: '#a7f3d0', rim: '#10b981', rgb: '16, 185, 129' },
  { core: '#fde68a', rim: '#f59e0b', rgb: '245, 158, 11' },
  { core: '#e2e8f0', rim: '#94a3b8', rgb: '148, 163, 184' },
];

const PRESET_OPTIONS: { key: OrbitPreset; label: string; swatchClass: string }[] = [
  { key: 'solar', label: '太阳系三行星 · Solar', swatchClass: 'orbits-swatch-solar' },
  { key: 'binary', label: '双星共舞 · Binary Star', swatchClass: 'orbits-swatch-binary' },
  { key: 'cluster', label: '混沌星团 · Cluster', swatchClass: 'orbits-swatch-cluster' },
];

function computeRadius(mass: number, isStar: boolean): number {
  if (isStar) {
    return Math.min(28, 11.5 + Math.cbrt(mass) * 0.92);
  }
  return Math.min(16, 3.2 + Math.cbrt(mass) * 1.48);
}

function createStarfield(count: number): BgStar[] {
  const stars: BgStar[] = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      nx: Math.random(),
      ny: Math.random(),
      size: Math.random() < 0.16 ? 1.55 : 0.75 + Math.random() * 0.65,
      baseAlpha: 0.16 + Math.random() * 0.52,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 1.7,
    });
  }
  return stars;
}

function makeBody(
  id: number,
  x: number,
  y: number,
  vx: number,
  vy: number,
  mass: number,
  isStar: boolean,
  palette: PlanetPalette
): Body {
  return {
    id,
    x,
    y,
    vx,
    vy,
    mass,
    radius: computeRadius(mass, isStar),
    isStar,
    palette,
    trailX: [x],
    trailY: [y],
  };
}

function buildPresetBodies(preset: OrbitPreset, w: number, h: number, nextIdRef: { current: number }): Body[] {
  const cx = w * 0.5;
  const cy = h * 0.5;
  const minDim = Math.min(w, h);
  const bodies: Body[] = [];

  if (preset === 'solar') {
    const sunMass = 1950;
    bodies.push(makeBody(nextIdRef.current++, cx, cy, 0, 0, sunMass, true, STAR_GOLD));

    const rings = [
      { dist: minDim * 0.17, angle: -0.45, mass: 9, ecc: 1.0, palette: PLANET_PALETTES[1] },
      { dist: minDim * 0.29, angle: 1.65, mass: 18, ecc: 0.97, palette: PLANET_PALETTES[0] },
      { dist: minDim * 0.42, angle: 3.85, mass: 26, ecc: 1.03, palette: PLANET_PALETTES[2] },
    ];

    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const px = cx + Math.cos(r.angle) * r.dist;
      const py = cy + Math.sin(r.angle) * r.dist;
      const vCirc = Math.sqrt((G_CONST * sunMass) / Math.hypot(r.dist, Math.sqrt(SOFTENING_SQ))) * r.ecc;
      const vx = -Math.sin(r.angle) * vCirc;
      const vy = Math.cos(r.angle) * vCirc;
      bodies.push(makeBody(nextIdRef.current++, px, py, vx, vy, r.mass, false, r.palette));
    }
  } else if (preset === 'binary') {
    const starMass = 1350;
    const sep = Math.max(54, minDim * 0.14);
    const orbitSpeed = Math.sqrt((G_CONST * starMass) / (4 * sep));

    bodies.push(makeBody(nextIdRef.current++, cx - sep, cy, 0, -orbitSpeed, starMass, true, STAR_GOLD));
    bodies.push(makeBody(nextIdRef.current++, cx + sep, cy, 0, orbitSpeed, starMass, true, STAR_CYAN));

    const totalM = starMass * 2;
    const outerPlanets = [
      { dist: minDim * 0.36, angle: 0.55, mass: 12, palette: PLANET_PALETTES[2] },
      { dist: minDim * 0.45, angle: 3.45, mass: 18, palette: PLANET_PALETTES[1] },
    ];

    for (let i = 0; i < outerPlanets.length; i++) {
      const p = outerPlanets[i];
      const px = cx + Math.cos(p.angle) * p.dist;
      const py = cy + Math.sin(p.angle) * p.dist;
      const vCirc = Math.sqrt((G_CONST * totalM) / p.dist) * 0.98;
      bodies.push(
        makeBody(
          nextIdRef.current++,
          px,
          py,
          -Math.sin(p.angle) * vCirc,
          Math.cos(p.angle) * vCirc,
          p.mass,
          false,
          p.palette
        )
      );
    }
  } else {
    // Chaotic swirling star cluster around a warm central anchor star
    const coreMass = 1250;
    bodies.push(makeBody(nextIdRef.current++, cx, cy, 0, 0, coreMass, true, STAR_GOLD));

    const count = 18;
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const dist = minDim * (0.14 + Math.random() * 0.31);
      const px = cx + Math.cos(angle) * dist;
      const py = cy + Math.sin(angle) * dist;
      const vCirc = Math.sqrt((G_CONST * coreMass) / dist);
      const jitter = 0.78 + Math.random() * 0.44;
      const radialDrift = (Math.random() - 0.5) * 0.65;
      const vx = -Math.sin(angle) * vCirc * jitter + Math.cos(angle) * radialDrift;
      const vy = Math.cos(angle) * vCirc * jitter + Math.sin(angle) * radialDrift;
      const mass = 6 + Math.random() * 28;
      const palette = PLANET_PALETTES[i % PLANET_PALETTES.length];
      bodies.push(makeBody(nextIdRef.current++, px, py, vx, vy, mass, false, palette));
    }
  }

  return bodies;
}

function computeLaunchVector(
  aim: DragAim,
  bodies: Body[]
): { vx: number; vy: number; speed: number; isTapAutoOrbit: boolean } {
  const pullX = aim.startX - aim.currX;
  const pullY = aim.startY - aim.currY;
  const pullDist = Math.hypot(pullX, pullY);

  // If user just clicks without dragging, suggest a clean tangential circular orbit around the heaviest star
  if (pullDist < 6) {
    let primary: Body | null = null;
    for (let i = 0; i < bodies.length; i++) {
      if (!primary || bodies[i].mass > primary.mass) {
        primary = bodies[i];
      }
    }
    if (primary) {
      const dx = aim.startX - primary.x;
      const dy = aim.startY - primary.y;
      const r = Math.hypot(dx, dy);
      if (r > primary.radius + 14) {
        const vCirc = Math.sqrt((G_CONST * primary.mass) / Math.hypot(r, Math.sqrt(SOFTENING_SQ)));
        const vx = primary.vx - (dy / r) * vCirc;
        const vy = primary.vy + (dx / r) * vCirc;
        return { vx, vy, speed: Math.hypot(vx, vy), isTapAutoOrbit: true };
      }
    }
    return { vx: 0, vy: 0, speed: 0, isTapAutoOrbit: true };
  }

  const vx = pullX * LAUNCH_VELOCITY_SCALE;
  const vy = pullY * LAUNCH_VELOCITY_SCALE;
  return { vx, vy, speed: Math.hypot(vx, vy), isTapAutoOrbit: false };
}

// Forward 60-step RK2 orbital trajectory predictor accounting for live gravitational field
function computePredictedTrajectory(
  bodies: Body[],
  startX: number,
  startY: number,
  vx0: number,
  vy0: number,
  candidateMass: number,
  dt: number
): { points: PreviewPoint[]; willCollide: boolean } {
  const simBodies = bodies.map((b) => ({
    x: b.x,
    y: b.y,
    vx: b.vx,
    vy: b.vy,
    mass: b.mass,
    radius: b.radius,
  }));

  let px = startX;
  let py = startY;
  let pvx = vx0;
  let pvy = vy0;
  const pRad = computeRadius(candidateMass, false);

  const points: PreviewPoint[] = [];
  let willCollide = false;

  const accelOnPoint = (x: number, y: number) => {
    let ax = 0;
    let ay = 0;
    for (let i = 0; i < simBodies.length; i++) {
      const b = simBodies[i];
      const dx = b.x - x;
      const dy = b.y - y;
      const distSq = dx * dx + dy * dy + SOFTENING_SQ;
      const invDist = 1 / Math.sqrt(distSq);
      const f = (G_CONST * b.mass) * invDist * invDist * invDist;
      ax += dx * f;
      ay += dy * f;
    }
    return { ax, ay };
  };

  for (let step = 0; step < PREVIEW_STEPS; step++) {
    // Advance preview with 2 RK2 substeps per dotted point so curve stays crisp over long arcs
    for (let s = 0; s < 2; s++) {
      const h = dt;
      // RK2 midpoint for candidate planet
      const a1 = accelOnPoint(px, py);
      const midX = px + pvx * (h * 0.5);
      const midY = py + pvy * (h * 0.5);
      const midVx = pvx + a1.ax * (h * 0.5);
      const midVy = pvy + a1.ay * (h * 0.5);

      // Gently advance stars/planets in the preview too (important for Binary Star!)
      const n = simBodies.length;
      for (let i = 0; i < n; i++) {
        let bx = 0;
        let by = 0;
        const bi = simBodies[i];
        for (let j = 0; j < n; j++) {
          if (i === j) continue;
          const bj = simBodies[j];
          const dx = bj.x - bi.x;
          const dy = bj.y - bi.y;
          const dSq = dx * dx + dy * dy + SOFTENING_SQ;
          const invD = 1 / Math.sqrt(dSq);
          const f = (G_CONST * bj.mass) * invD * invD * invD;
          bx += dx * f;
          by += dy * f;
        }
        bi.vx += bx * (h * 0.5);
        bi.vy += by * (h * 0.5);
        bi.x += bi.vx * h;
        bi.y += bi.vy * h;
      }

      const a2 = accelOnPoint(midX, midY);
      px += midVx * h;
      py += midVy * h;
      pvx += a2.ax * h;
      pvy += a2.ay * h;

      // Check imminent collision with any existing star or body
      for (let i = 0; i < n; i++) {
        const b = simBodies[i];
        if (Math.hypot(px - b.x, py - b.y) < (b.radius + pRad) * 0.9) {
          willCollide = true;
          break;
        }
      }
      if (willCollide) break;
    }

    points.push({ x: px, y: py });
    if (willCollide) break;
  }

  return { points, willCollide };
}

export function GravityOrbits() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [preset, setPreset] = useState<OrbitPreset>('solar');
  const [newMass, setNewMass] = useState<number>(14);
  const [timeScale, setTimeScale] = useState<number>(1.0);
  const [paused, setPaused] = useState<boolean>(false);
  const [isAiming, setIsAiming] = useState<boolean>(false);
  const [bodyCount, setBodyCount] = useState<number>(4);
  const [mergerCount, setMergerCount] = useState<number>(0);

  const nextIdRef = useRef<number>(1);
  const paletteCursorRef = useRef<number>(0);

  const simRef = useRef({
    inView: true,
    paused: false,
    newMass: 14,
    timeScale: 1.0,
    width: 960,
    height: 540,
    bodies: [] as Body[],
    flashes: [] as MergerFlash[],
    bgStars: createStarfield(110),
    aim: {
      active: false,
      startX: 0,
      startY: 0,
      currX: 0,
      currY: 0,
    } as DragAim,
  });

  simRef.current.paused = paused;
  simRef.current.newMass = newMass;
  simRef.current.timeScale = timeScale;

  const loadPreset = useCallback((target: OrbitPreset) => {
    const sim = simRef.current;
    sim.bodies = buildPresetBodies(target, sim.width, sim.height, nextIdRef);
    sim.flashes = [];
    sim.aim.active = false;
    setPreset(target);
    setIsAiming(false);
    setBodyCount(sim.bodies.length);
    setMergerCount(0);
  }, []);

  const handleClearPlanets = useCallback(() => {
    const sim = simRef.current;
    const starsOnly = sim.bodies.filter((b) => b.isStar);
    if (starsOnly.length === 0) {
      // Ensure a central gravity well exists for slingshot launches
      starsOnly.push(makeBody(nextIdRef.current++, sim.width * 0.5, sim.height * 0.5, 0, 0, 1950, true, STAR_GOLD));
    } else {
      for (let i = 0; i < starsOnly.length; i++) {
        starsOnly[i].trailX = [starsOnly[i].x];
        starsOnly[i].trailY = [starsOnly[i].y];
      }
    }
    sim.bodies = starsOnly;
    sim.flashes = [];
    setBodyCount(starsOnly.length);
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

  // Main HiDPI N-Body Newtonian Physics & Luminous Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = simRef.current;
    let initialized = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      const prevW = sim.width;
      const prevH = sim.height;

      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sim.width = w;
      sim.height = h;

      if (!initialized) {
        initialized = true;
        sim.bodies = buildPresetBodies('solar', w, h, nextIdRef);
        setBodyCount(sim.bodies.length);
      } else if (prevW > 0 && prevH > 0) {
        // Keep orbital system smoothly centered on container resize
        const dx = (w - prevW) * 0.5;
        const dy = (h - prevH) * 0.5;
        for (let i = 0; i < sim.bodies.length; i++) {
          const b = sim.bodies[i];
          b.x += dx;
          b.y += dy;
          for (let k = 0; k < b.trailX.length; k++) {
            b.trailX[k] += dx;
            b.trailY[k] += dy;
          }
        }
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let trailCounter = 0;

    const stepPhysics = (dtTotal: number) => {
      const bodies = sim.bodies;
      const subDt = dtTotal / SUBSTEPS;

      for (let sub = 0; sub < SUBSTEPS; sub++) {
        const n = bodies.length;
        // Symplectic velocity Verlet half-step & pairwise Newtonian attraction
        for (let i = 0; i < n; i++) {
          const bi = bodies[i];
          let ax = 0;
          let ay = 0;
          for (let j = 0; j < n; j++) {
            if (i === j) continue;
            const bj = bodies[j];
            const dx = bj.x - bi.x;
            const dy = bj.y - bi.y;
            const distSq = dx * dx + dy * dy + SOFTENING_SQ;
            const invDist = 1 / Math.sqrt(distSq);
            const forceOverM = (G_CONST * bj.mass) * invDist * invDist * invDist;
            ax += dx * forceOverM;
            ay += dy * forceOverM;
          }
          bi.vx += ax * subDt;
          bi.vy += ay * subDt;
        }

        for (let i = 0; i < n; i++) {
          bodies[i].x += bodies[i].vx * subDt;
          bodies[i].y += bodies[i].vy * subDt;
        }

        // Soft momentum-conserving mergers on close collision
        let mergedAny = false;
        for (let i = 0; i < bodies.length; i++) {
          for (let j = i + 1; j < bodies.length; j++) {
            const a = bodies[i];
            const b = bodies[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = (a.radius + b.radius) * 0.86;
            if (dx * dx + dy * dy < minDist * minDist) {
              const heavier = a.mass >= b.mass ? a : b;
              const lighter = a.mass >= b.mass ? b : a;
              const totalMass = heavier.mass + lighter.mass;
              const mx = (heavier.x * heavier.mass + lighter.x * lighter.mass) / totalMass;
              const my = (heavier.y * heavier.mass + lighter.y * lighter.mass) / totalMass;

              heavier.vx = (heavier.vx * heavier.mass + lighter.vx * lighter.mass) / totalMass;
              heavier.vy = (heavier.vy * heavier.mass + lighter.vy * lighter.mass) / totalMass;
              heavier.x = mx;
              heavier.y = my;
              heavier.mass = Math.min(6000, totalMass);
              heavier.isStar = heavier.isStar || lighter.isStar || heavier.mass > 650;
              heavier.radius = computeRadius(heavier.mass, heavier.isStar);

              // Emit soft luminous merger shockwave + radial sparks
              const sparks: { angle: number; dist: number; speed: number; size: number }[] = [];
              const sparkCount = 12;
              for (let s = 0; s < sparkCount; s++) {
                sparks.push({
                  angle: (s / sparkCount) * Math.PI * 2 + Math.random() * 0.4,
                  dist: heavier.radius * 0.7,
                  speed: 0.9 + Math.random() * 2.1,
                  size: 1.2 + Math.random() * 1.4,
                });
              }

              sim.flashes.push({
                x: mx,
                y: my,
                radius: heavier.radius * 0.7,
                maxRadius: Math.max(44, heavier.radius * 4.2),
                alpha: 0.95,
                rgb: lighter.isStar ? STAR_GOLD.rgb : lighter.palette.rgb,
                sparks,
              });

              const removeIdx = a.mass >= b.mass ? j : i;
              bodies.splice(removeIdx, 1);
              mergedAny = true;
              setMergerCount((c) => c + 1);
              break;
            }
          }
          if (mergedAny) break;
        }
      }

      // Cull planets that escaped far beyond the canvas
      const pad = Math.max(sim.width, sim.height) * 1.4;
      let removed = false;
      for (let i = bodies.length - 1; i >= 0; i--) {
        const b = bodies[i];
        if (!b.isStar && (b.x < -pad || b.x > sim.width + pad || b.y < -pad || b.y > sim.height + pad)) {
          bodies.splice(i, 1);
          removed = true;
        }
      }

      // Record orbital trails
      trailCounter++;
      if (trailCounter % 2 === 0) {
        for (let i = 0; i < bodies.length; i++) {
          const b = bodies[i];
          const maxLen = b.isStar ? 38 : TRAIL_MAX;
          b.trailX.push(b.x);
          b.trailY.push(b.y);
          if (b.trailX.length > maxLen) {
            b.trailX.shift();
            b.trailY.shift();
          }
        }
      }

      if (removed) {
        setBodyCount(bodies.length);
      }
    };

    const drawScene = (now: number) => {
      const w = sim.width;
      const h = sim.height;
      const t = now * 0.001;

      // 1. Deep space obsidian-navy backdrop
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 24, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
      bg.addColorStop(0, '#0c1220');
      bg.addColorStop(0.55, '#060911');
      bg.addColorStop(1, '#030408');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 2. Subtle architectural astrolabe polar rings & crosshairs
      const cx = w * 0.5;
      const cy = h * 0.5;
      const minDim = Math.min(w, h);
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
      ctx.lineWidth = 1;
      for (let r = 1; r <= 4; r++) {
        ctx.beginPath();
        ctx.arc(cx, cy, minDim * 0.115 * r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx - minDim * 0.48, cy);
      ctx.lineTo(cx + minDim * 0.48, cy);
      ctx.moveTo(cx, cy - minDim * 0.48);
      ctx.lineTo(cx, cy + minDim * 0.48);
      ctx.stroke();
      ctx.restore();

      // 3. Twinkling background starfield
      const stars = sim.bgStars;
      for (let i = 0; i < stars.length; i++) {
        const st = stars[i];
        const alpha = st.baseAlpha * (0.65 + 0.35 * Math.sin(t * st.speed + st.phase));
        ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(st.nx * w, st.ny * h, st.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Tapered glowing orbital trails
      const bodies = sim.bodies;
      ctx.lineCap = 'round';
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        const len = b.trailX.length;
        if (len < 2) continue;

        for (let k = 1; k < len; k++) {
          const frac = k / len;
          const alpha = frac * frac * (b.isStar ? 0.34 : 0.68);
          ctx.strokeStyle = `rgba(${b.palette.rgb}, ${alpha.toFixed(3)})`;
          ctx.lineWidth = Math.max(0.7, frac * (b.isStar ? 2.6 : Math.min(3.4, b.radius * 0.44)));
          ctx.beginPath();
          ctx.moveTo(b.trailX[k - 1], b.trailY[k - 1]);
          ctx.lineTo(b.trailX[k], b.trailY[k]);
          ctx.stroke();
        }
      }

      // 5. Soft merger flashes & spark bursts
      for (let i = sim.flashes.length - 1; i >= 0; i--) {
        const fl = sim.flashes[i];
        fl.radius += (fl.maxRadius - fl.radius) * 0.14 + 0.9;
        fl.alpha *= 0.92;
        if (fl.alpha < 0.02) {
          sim.flashes.splice(i, 1);
          continue;
        }

        // Soft glowing plasma bloom
        const bloom = ctx.createRadialGradient(fl.x, fl.y, 1, fl.x, fl.y, fl.radius);
        bloom.addColorStop(0, `rgba(255, 252, 235, ${(fl.alpha * 0.72).toFixed(3)})`);
        bloom.addColorStop(0.45, `rgba(${fl.rgb}, ${(fl.alpha * 0.36).toFixed(3)})`);
        bloom.addColorStop(1, `rgba(${fl.rgb}, 0)`);
        ctx.fillStyle = bloom;
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.radius, 0, Math.PI * 2);
        ctx.fill();

        // Expanding shockwave ring
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.radius * 0.88, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${fl.rgb}, ${(fl.alpha * 0.75).toFixed(3)})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Radial luminous sparks
        for (let s = 0; s < fl.sparks.length; s++) {
          const sp = fl.sparks[s];
          sp.dist += sp.speed;
          sp.speed *= 0.96;
          const sx = fl.x + Math.cos(sp.angle) * sp.dist;
          const sy = fl.y + Math.sin(sp.angle) * sp.dist;
          ctx.fillStyle = `rgba(255, 248, 220, ${(fl.alpha * 0.85).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, sp.size * fl.alpha, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Stars & Planets with radial corona and specular depth
      for (let i = 0; i < bodies.length; i++) {
        const b = bodies[i];
        if (b.isStar) {
          const pulse = 1 + Math.sin(t * 2.4 + b.id) * 0.06;
          const coronaR = b.radius * 4.4 * pulse;
          const corona = ctx.createRadialGradient(b.x, b.y, b.radius * 0.25, b.x, b.y, coronaR);
          corona.addColorStop(0, `rgba(255, 253, 240, 0.96)`);
          corona.addColorStop(0.24, `rgba(${b.palette.rgb}, 0.62)`);
          corona.addColorStop(0.55, `rgba(${b.palette.rgb}, 0.16)`);
          corona.addColorStop(1, `rgba(${b.palette.rgb}, 0)`);
          ctx.fillStyle = corona;
          ctx.beginPath();
          ctx.arc(b.x, b.y, coronaR, 0, Math.PI * 2);
          ctx.fill();

          // Crisp luminous solar photosphere
          const bodyGrad = ctx.createRadialGradient(
            b.x - b.radius * 0.25,
            b.y - b.radius * 0.25,
            1,
            b.x,
            b.y,
            b.radius
          );
          bodyGrad.addColorStop(0, '#ffffff');
          bodyGrad.addColorStop(0.55, b.palette.core);
          bodyGrad.addColorStop(1, b.palette.rim);
          ctx.fillStyle = bodyGrad;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Soft atmospheric halo
          const halo = ctx.createRadialGradient(b.x, b.y, b.radius * 0.4, b.x, b.y, b.radius * 2.5);
          halo.addColorStop(0, `rgba(${b.palette.rgb}, 0.42)`);
          halo.addColorStop(1, `rgba(${b.palette.rgb}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius * 2.5, 0, Math.PI * 2);
          ctx.fill();

          // Planet sphere with subtle directional highlight
          const sphere = ctx.createRadialGradient(
            b.x - b.radius * 0.32,
            b.y - b.radius * 0.32,
            b.radius * 0.1,
            b.x,
            b.y,
            b.radius
          );
          sphere.addColorStop(0, '#ffffff');
          sphere.addColorStop(0.35, b.palette.core);
          sphere.addColorStop(1, b.palette.rim);
          ctx.fillStyle = sphere;
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 7. Killer Slingshot Launch Vector & 60-step RK2 Predicted Curved Orbital Trajectory
      const aim = sim.aim;
      if (aim.active) {
        const launch = computeLaunchVector(aim, bodies);
        const preview = computePredictedTrajectory(
          bodies,
          aim.startX,
          aim.startY,
          launch.vx,
          launch.vy,
          sim.newMass,
          0.95
        );

        const previewPalette = PLANET_PALETTES[paletteCursorRef.current % PLANET_PALETTES.length];
        const previewR = computeRadius(sim.newMass, false);

        // Dotted predicted curved orbital trajectory (60 RK2 steps)
        const pts = preview.points;
        for (let i = 0; i < pts.length; i++) {
          const p = pts[i];
          const frac = 1 - i / Math.max(1, PREVIEW_STEPS);
          const dotAlpha = 0.14 + frac * 0.82;
          const dotR = 1.35 + frac * 1.95;
          ctx.fillStyle = preview.willCollide
            ? `rgba(255, 91, 55, ${dotAlpha.toFixed(3)})`
            : `rgba(${previewPalette.rgb}, ${dotAlpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, dotR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Collision warning crosshair if predicted path hits a star
        if (preview.willCollide && pts.length > 0) {
          const last = pts[pts.length - 1];
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 91, 55, 0.92)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(last.x, last.y, 9, 0, Math.PI * 2);
          ctx.moveTo(last.x - 5, last.y - 5);
          ctx.lineTo(last.x + 5, last.y + 5);
          ctx.moveTo(last.x + 5, last.y - 5);
          ctx.lineTo(last.x - 5, last.y + 5);
          ctx.stroke();
          ctx.restore();
        }

        // Slingshot elastic tension line (from pull point to spawn anchor)
        if (!launch.isTapAutoOrbit) {
          ctx.save();
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.52)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(aim.currX, aim.currY);
          ctx.lineTo(aim.startX, aim.startY);
          ctx.stroke();
          ctx.restore();

          // Pull handle ring
          ctx.beginPath();
          ctx.arc(aim.currX, aim.currY, 5, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }

        // Forward velocity arrow from spawn anchor
        const arrowLen = Math.min(110, launch.speed * 18);
        if (arrowLen > 4) {
          const ang = Math.atan2(launch.vy, launch.vx);
          const tipX = aim.startX + Math.cos(ang) * arrowLen;
          const tipY = aim.startY + Math.sin(ang) * arrowLen;

          ctx.save();
          ctx.strokeStyle = preview.willCollide ? '#ff5b37' : '#fde68a';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(aim.startX, aim.startY);
          ctx.lineTo(tipX, tipY);
          ctx.stroke();

          ctx.fillStyle = preview.willCollide ? '#ff5b37' : '#fde68a';
          ctx.beginPath();
          ctx.moveTo(tipX, tipY);
          ctx.lineTo(tipX - Math.cos(ang - 0.45) * 9, tipY - Math.sin(ang - 0.45) * 9);
          ctx.lineTo(tipX - Math.cos(ang + 0.45) * 9, tipY - Math.sin(ang + 0.45) * 9);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Candidate planet preview orb at launch anchor
        ctx.save();
        ctx.beginPath();
        ctx.arc(aim.startX, aim.startY, previewR + 7, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${previewPalette.rgb}, 0.42)`;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(aim.startX, aim.startY, previewR, 0, Math.PI * 2);
        ctx.fillStyle = previewPalette.core;
        ctx.shadowColor = `rgba(${previewPalette.rgb}, 0.9)`;
        ctx.shadowBlur = 14;
        ctx.fill();

        // Inline telemetry pill beside launch anchor
        const tag = launch.isTapAutoOrbit
          ? `自动圆轨 v=${launch.speed.toFixed(2)}`
          : preview.willCollide
            ? `碰撞预警 v=${launch.speed.toFixed(2)}`
            : `弹弓初速 v=${launch.speed.toFixed(2)}`;
        ctx.shadowBlur = 0;
        ctx.font = '11px "JetBrains Mono", monospace';
        const tw = ctx.measureText(tag).width;
        const lx = Math.min(w - tw - 22, Math.max(12, aim.startX + 14));
        const ly = Math.max(26, aim.startY - 16);
        ctx.fillStyle = 'rgba(8, 10, 16, 0.82)';
        ctx.strokeStyle = preview.willCollide ? 'rgba(255, 91, 55, 0.55)' : 'rgba(255, 255, 255, 0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(lx - 7, ly - 13, tw + 14, 20, 99);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = preview.willCollide ? '#ff8a6b' : '#f4f5f7';
        ctx.fillText(tag, lx, ly + 1);
        ctx.restore();
      }
    };

    const frame = (now: number) => {
      if (sim.inView) {
        if (!sim.paused) {
          stepPhysics(0.85 * sim.timeScale);
        }
        drawScene(now);
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const getStageCoords = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const { x, y } = getStageCoords(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    const aim = simRef.current.aim;
    aim.active = true;
    aim.startX = x;
    aim.startY = y;
    aim.currX = x;
    aim.currY = y;
    setIsAiming(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const aim = simRef.current.aim;
    if (!aim.active) return;
    const { x, y } = getStageCoords(e);
    aim.currX = x;
    aim.currY = y;
  };

  const handlePointerUp = () => {
    const sim = simRef.current;
    if (!sim.aim.active) return;

    const launch = computeLaunchVector(sim.aim, sim.bodies);
    const palette = PLANET_PALETTES[paletteCursorRef.current % PLANET_PALETTES.length];
    paletteCursorRef.current += 1;

    // Enforce comfortable max body cap by retiring oldest non-star planet if needed
    if (sim.bodies.length >= MAX_BODIES) {
      const oldestPlanetIdx = sim.bodies.findIndex((b) => !b.isStar);
      if (oldestPlanetIdx !== -1) {
        sim.bodies.splice(oldestPlanetIdx, 1);
      }
    }

    sim.bodies.push(
      makeBody(
        nextIdRef.current++,
        sim.aim.startX,
        sim.aim.startY,
        launch.vx,
        launch.vy,
        sim.newMass,
        false,
        palette
      )
    );

    sim.aim.active = false;
    setIsAiming(false);
    setBodyCount(sim.bodies.length);
  };

  const handlePointerCancel = () => {
    simRef.current.aim.active = false;
    setIsAiming(false);
  };

  return (
    <section ref={sectionRef} id="orbits" className="orbits-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 43 / 牛顿万有引力 N 体轨道力学 · N-BODY GRAVITY SLINGSHOT
            </div>
            <h2 className="specimen-title">
              引力弹弓与行星沙盘 <span className="serif-italic">Gravity Orbits</span>
            </h2>
          </div>
          <p className="specimen-desc">
            实时辛积分牛顿 N 体万有引力沙盘：在深空任意位置按住反向拖拽拉弓，60 步 RK2 预测虚线将实时推演受引力弯曲的轨道弧线，助你精准发射稳定椭圆行星或借力引力弹弓加速。
          </p>
        </div>

        <div className="orbits-toolbar">
          <div className="mode-pills orbits-preset-pills" role="tablist" aria-label="天体系统预设">
            {PRESET_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={preset === opt.key}
                className={`mode-pill orbits-preset-pill ${preset === opt.key ? 'active' : ''}`}
                onClick={() => loadPreset(opt.key)}
              >
                <span className={`orbits-swatch ${opt.swatchClass}`} aria-hidden="true" />
                {opt.key === 'solar' ? <Sun size={12} /> : opt.key === 'binary' ? <Orbit size={12} /> : <Sparkles size={12} />}
                {opt.label}
              </button>
            ))}
          </div>

          <div className="orbits-action-group">
            <button
              type="button"
              className={`dock-icon-btn ${paused ? 'paused' : ''}`}
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? <Play size={13} /> : <Pause size={13} />}
              {paused ? '继续' : '暂停'}
            </button>

            <button type="button" className="dock-icon-btn" onClick={handleClearPlanets}>
              <Trash2 size={13} />
              清空行星
            </button>
          </div>
        </div>

        <div
          className={`orbits-stage ${isAiming ? 'aiming' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
        >
          <canvas ref={canvasRef} className="orbits-canvas" aria-hidden="true" />

          <div className="orbits-hud-top">
            <span className="orbits-chip">
              <span className={`orbits-chip-dot ${isAiming ? 'aiming' : paused ? 'paused' : ''}`} />
              {isAiming
                ? '弹弓瞄准中 · 松开即可沿 RK2 预测轨道发射新行星'
                : paused
                  ? '演化已暂停 · 仍可拖拽瞄准布设行星轨道'
                  : '按住并反向拖拽拉弓发射行星 · 轻点自动切入圆轨'}
            </span>

            <span className="orbits-chip">
              天体数量 {bodyCount} · 碰撞并合 {mergerCount} 次
            </span>
          </div>

          <div className="orbits-hud-bottom">
            <span className="orbits-chip">
              SYMPLECTIC N-BODY · 60-STEP RK2 TRAJECTORY PREVIEW
            </span>
            <span className="orbits-chip">
              MASS {newMass} M⊕ · TIME {timeScale.toFixed(1)}×
            </span>
          </div>
        </div>

        <div className="orbits-controls-bar">
          <div className="orbits-sliders">
            <label className="slider-field">
              <span>新行星质量</span>
              <input
                type="range"
                min={2}
                max={60}
                step={2}
                value={newMass}
                onChange={(e) => setNewMass(Number(e.target.value))}
                aria-label="新行星质量"
              />
              <span className="orbits-slider-val">{newMass} M⊕</span>
            </label>

            <label className="slider-field">
              <span>时间流速</span>
              <input
                type="range"
                min={0.2}
                max={2.4}
                step={0.1}
                value={timeScale}
                onChange={(e) => setTimeScale(Number(e.target.value))}
                aria-label="时间流速"
              />
              <span className="orbits-slider-val">{timeScale.toFixed(1)}×</span>
            </label>
          </div>

          <div className="orbits-meta">
            <span>引力常数 G={G_CONST} · 动量守恒软合并 · 渐隐尾迹</span>
          </div>
        </div>

        <div className="orbits-hint-row">
          <span>玩法建议：切换「双星共舞」后，利用 60 步弯曲轨迹预览瞄准两颗恒星之间的鞍点，可甩出华丽的「8 字形」引力弹弓轨道！</span>
          <span>提示：若预测虚线转为朱红色并出现十字准星，代表该速度将坠入恒星或行星触发并合闪光。</span>
        </div>
      </div>
    </section>
  );
}
