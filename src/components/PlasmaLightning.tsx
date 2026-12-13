import { useEffect, useRef, useState } from 'react';
import { Activity, Pause, Play, Sparkles, Zap } from 'lucide-react';
import './PlasmaLightning.css';

type LightningPaletteId = 'cyan' | 'solar' | 'emerald';

interface PaletteConfig {
  id: LightningPaletteId;
  label: string;
  outerRgb: readonly [number, number, number];
  midRgb: readonly [number, number, number];
  coreHex: string;
  sparkRgb: readonly [number, number, number];
  chamberTint: string;
  reticleColor: string;
}

interface Vec2 {
  x: number;
  y: number;
}

interface BoltPath {
  points: Vec2[];
  depth: number;
  widthScale: number;
  alphaScale: number;
}

interface LiveArc {
  targetX: number;
  targetY: number;
  rodIndex: number; // -1 for free air or cursor
  paths: BoltPath[];
  age: number;
  life: number;
  refreshTimer: number;
  isMain: boolean;
  isOverload: boolean;
  energy: number;
}

interface PlasmaSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  hot: boolean;
}

interface ShockRing {
  radius: number;
  alpha: number;
  speed: number;
}

interface GroundingRod {
  nx: number;
  ny: number;
  x: number;
  y: number;
  hitGlow: number;
  label: string;
}

const PALETTES: Record<LightningPaletteId, PaletteConfig> = {
  cyan: {
    id: 'cyan',
    label: '冰蓝高压 · Arc Cyan',
    outerRgb: [28, 152, 245],
    midRgb: [125, 211, 252],
    coreHex: '#f4fbff',
    sparkRgb: [186, 230, 253],
    chamberTint: 'rgba(56, 189, 248, 0.14)',
    reticleColor: 'rgba(125, 211, 252, 0.75)',
  },
  solar: {
    id: 'solar',
    label: '熔金等离子 · Solar Plasma',
    outerRgb: [245, 118, 28],
    midRgb: [251, 191, 36],
    coreHex: '#fffbeb',
    sparkRgb: [254, 215, 120],
    chamberTint: 'rgba(245, 158, 11, 0.14)',
    reticleColor: 'rgba(253, 224, 71, 0.78)',
  },
  emerald: {
    id: 'emerald',
    label: '翡翠星雷 · Emerald Bolt',
    outerRgb: [16, 185, 129],
    midRgb: [110, 231, 183],
    coreHex: '#f0fdf7',
    sparkRgb: [167, 243, 208],
    chamberTint: 'rgba(16, 185, 129, 0.14)',
    reticleColor: 'rgba(110, 231, 183, 0.76)',
  },
};

const PALETTE_KEYS: readonly LightningPaletteId[] = ['cyan', 'solar', 'emerald'];

function createInitialRods(): GroundingRod[] {
  return [
    { nx: 0.17, ny: 0.24, x: 160, y: 120, hitGlow: 0, label: 'GND-01' },
    { nx: 0.83, ny: 0.24, x: 800, y: 120, hitGlow: 0, label: 'GND-02' },
    { nx: 0.17, ny: 0.76, x: 160, y: 400, hitGlow: 0, label: 'GND-03' },
    { nx: 0.83, ny: 0.76, x: 800, y: 400, hitGlow: 0, label: 'GND-04' },
  ];
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Recursive midpoint-displacement fractal lightning generator.
 * Builds a primary jagged channel plus recursive forked plasma branches.
 */
function buildFractalBolt(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  complexity: number,
  jitter: number,
  isOverload: boolean
): BoltPath[] {
  const paths: BoltPath[] = [];
  const totalDist = Math.hypot(x2 - x1, y2 - y1);
  if (totalDist < 6) return paths;

  const baseSubdivisions = clamp(Math.round(3 + complexity * 0.65), 4, 7);
  const maxBranchLevel = complexity >= 5 ? 2 : complexity >= 2 ? 1 : 0;
  const branchChance = clamp(0.11 + complexity * 0.085 + (isOverload ? 0.12 : 0), 0.12, 0.68);
  const maxTotalPaths = isOverload ? 22 + complexity * 5 : 10 + complexity * 4;

  const generateChannel = (
    sx: number,
    sy: number,
    ex: number,
    ey: number,
    subdivisions: number,
    dispScale: number,
    branchLevel: number,
    widthScale: number,
    alphaScale: number
  ) => {
    if (paths.length >= maxTotalPaths) return;

    let pts: Vec2[] = [
      { x: sx, y: sy },
      { x: ex, y: ey },
    ];
    let disp = Math.hypot(ex - sx, ey - sy) * dispScale * (0.26 + jitter * 0.42);

    for (let step = 0; step < subdivisions; step++) {
      const next: Vec2[] = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const segLen = Math.hypot(dx, dy) || 1;
        // Normal vector perpendicular to segment
        const nx = -dy / segLen;
        const ny = dx / segLen;
        const offset = (Math.random() - 0.5) * 2 * disp;
        const midPt = {
          x: mx + nx * offset,
          y: my + ny * offset,
        };
        next.push(midPt, b);
      }
      pts = next;
      disp *= 0.53;
    }

    paths.push({
      points: pts,
      depth: branchLevel,
      widthScale,
      alphaScale,
    });

    if (branchLevel >= maxBranchLevel || paths.length >= maxTotalPaths) return;

    const mainAngle = Math.atan2(ey - sy, ex - sx);
    const channelLen = Math.hypot(ex - sx, ey - sy);
    const stride = Math.max(2, Math.floor(pts.length / (3 + complexity)));

    for (let i = 2; i < pts.length - 2; i += stride) {
      if (paths.length >= maxTotalPaths) break;
      if (Math.random() > branchChance) continue;

      const origin = pts[i];
      const progress = i / (pts.length - 1);
      const sign = Math.random() < 0.5 ? 1 : -1;
      const forkAngle = mainAngle + sign * (0.32 + Math.random() * 0.58);
      const forkLen = channelLen * (0.22 + (1 - progress * 0.45) * 0.34) * (0.65 + Math.random() * 0.45);

      generateChannel(
        origin.x,
        origin.y,
        origin.x + Math.cos(forkAngle) * forkLen,
        origin.y + Math.sin(forkAngle) * forkLen,
        Math.max(3, subdivisions - 2),
        dispScale * 0.9,
        branchLevel + 1,
        widthScale * 0.56,
        alphaScale * 0.68
      );
    }
  };

  generateChannel(
    x1,
    y1,
    x2,
    y2,
    baseSubdivisions,
    isOverload ? 1.12 : 0.96,
    0,
    isOverload ? 1.35 : 1.0,
    1.0
  );

  return paths;
}

function drawBoltPaths(
  ctx: CanvasRenderingContext2D,
  paths: readonly BoltPath[],
  palette: PaletteConfig,
  intensity: number,
  isMain: boolean
): void {
  if (paths.length === 0 || intensity <= 0.01) return;

  const [or, og, ob] = palette.outerRgb;
  const [mr, mg, mb] = palette.midRgb;
  const baseWidth = isMain ? 2.55 : 1.65;

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  for (let p = 0; p < paths.length; p++) {
    const path = paths[p];
    const pts = path.points;
    if (pts.length < 2) continue;

    const alpha = clamp(intensity * path.alphaScale, 0, 1);
    const w = baseWidth * path.widthScale;

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }

    // Pass 1: Wide ionized outer plasma halo
    ctx.strokeStyle = `rgba(${or}, ${og}, ${ob}, ${(alpha * 0.24).toFixed(3)})`;
    ctx.lineWidth = w * 5.4;
    ctx.stroke();

    // Pass 2: Electric mid-sheath
    ctx.strokeStyle = `rgba(${mr}, ${mg}, ${mb}, ${(alpha * 0.56).toFixed(3)})`;
    ctx.lineWidth = w * 2.25;
    ctx.stroke();

    // Pass 3: White-hot dielectric breakdown core
    ctx.strokeStyle = palette.coreHex;
    ctx.globalAlpha = clamp(alpha * 0.95, 0, 1);
    ctx.lineWidth = Math.max(0.7, w * 0.72);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

export function PlasmaLightning() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [paletteId, setPaletteId] = useState<LightningPaletteId>('cyan');
  const [complexity, setComplexity] = useState<number>(4);
  const [jitter, setJitter] = useState<number>(0.62);
  const [paused, setPaused] = useState<boolean>(false);
  const [overloading, setOverloading] = useState<boolean>(false);
  const [firingBurst, setFiringBurst] = useState<boolean>(false);
  const [hudKv, setHudKv] = useState<number>(280);
  const [hudArcs, setHudArcs] = useState<number>(2);
  const [hudMode, setHudMode] = useState<string>('待机引弧 · IDLE DISCHARGE');

  const simRef = useRef({
    inView: true,
    paletteId: 'cyan' as LightningPaletteId,
    complexity: 4,
    jitter: 0.62,
    paused: false,
    width: 960,
    height: 540,
    dpr: 1,
    orbX: 480,
    orbY: 270,
    orbRadius: 34,
    rods: createInitialRods(),
    arcs: [] as LiveArc[],
    sparks: [] as PlasmaSpark[],
    rings: [] as ShockRing[],
    pointerInside: false,
    pointerX: 480,
    pointerY: 270,
    pointerDown: false,
    overloadLevel: 0,
    burstTimer: 0,
    ambientFlash: 0,
    rodCooldown: 0.12,
    coronaCooldown: 0.2,
    cursorSparkCooldown: 0,
    cursorBoltTimer: 0,
    simTime: 0,
    lastHudSync: 0,
  });

  simRef.current.paletteId = paletteId;
  simRef.current.complexity = complexity;
  simRef.current.jitter = jitter;
  simRef.current.paused = paused;

  const triggerFullBurstRef = useRef<() => void>(() => {});

  // Release pointer overload safely if released outside canvas
  useEffect(() => {
    const releasePointer = () => {
      if (simRef.current.pointerDown) {
        simRef.current.pointerDown = false;
        setOverloading(false);
      }
    };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('blur', releasePointer);
    return () => {
      window.removeEventListener('pointerup', releasePointer);
      window.removeEventListener('pointercancel', releasePointer);
      window.removeEventListener('blur', releasePointer);
    };
  }, []);

  // Auto-pause offscreen via IntersectionObserver (inView: true initially)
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

  // Main HiDPI Tesla Coil & Fractal Lightning Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = simRef.current;

    const spawnSparks = (x: number, y: number, count: number, speedScale: number, hot = false) => {
      for (let i = 0; i < count; i++) {
        if (sim.sparks.length >= 240) break;
        const angle = Math.random() * Math.PI * 2;
        const speed = (65 + Math.random() * 260) * speedScale;
        sim.sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 24,
          age: 0,
          life: 0.22 + Math.random() * 0.42,
          size: 1.1 + Math.random() * 2.0,
          hot: hot || Math.random() < 0.35,
        });
      }
    };

    const getOrbLaunchPoint = (tx: number, ty: number): Vec2 => {
      const ang = Math.atan2(ty - sim.orbY, tx - sim.orbX);
      const launchR = sim.orbRadius * 0.94;
      return {
        x: sim.orbX + Math.cos(ang) * launchR,
        y: sim.orbY + Math.sin(ang) * launchR,
      };
    };

    const strikeRod = (rodIdx: number, isOverload: boolean) => {
      const rod = sim.rods[rodIdx];
      if (!rod) return;
      const start = getOrbLaunchPoint(rod.x, rod.y);
      const paths = buildFractalBolt(
        start.x,
        start.y,
        rod.x,
        rod.y,
        sim.complexity,
        sim.jitter,
        isOverload
      );
      sim.arcs.push({
        targetX: rod.x,
        targetY: rod.y,
        rodIndex: rodIdx,
        paths,
        age: 0,
        life: isOverload ? 0.46 : 0.24 + Math.random() * 0.16,
        refreshTimer: 0.055,
        isMain: isOverload,
        isOverload,
        energy: isOverload ? 1.3 : 0.85,
      });
      rod.hitGlow = Math.min(1.4, rod.hitGlow + (isOverload ? 1.15 : 0.72));
      spawnSparks(rod.x, rod.y, isOverload ? 16 : 6, isOverload ? 1.1 : 0.75, isOverload);
    };

    const triggerFullBurst = () => {
      if (sim.paused) {
        setPaused(false);
        sim.paused = false;
      }
      sim.burstTimer = 0.75;
      sim.ambientFlash = 1.0;
      sim.overloadLevel = 1.0;

      // Strike all 4 grounding rods with braided high-energy overload bolts
      for (let i = 0; i < sim.rods.length; i++) {
        strikeRod(i, true);
        strikeRod(i, true);
      }

      // If cursor is inside canvas, also unleash a massive overload bolt to the cursor
      if (sim.pointerInside) {
        const start = getOrbLaunchPoint(sim.pointerX, sim.pointerY);
        for (let k = 0; k < 2; k++) {
          sim.arcs.push({
            targetX: sim.pointerX,
            targetY: sim.pointerY,
            rodIndex: -1,
            paths: buildFractalBolt(
              start.x,
              start.y,
              sim.pointerX,
              sim.pointerY,
              sim.complexity,
              sim.jitter,
              true
            ),
            age: 0,
            life: 0.55,
            refreshTimer: 0.05,
            isMain: true,
            isOverload: true,
            energy: 1.45,
          });
        }
        spawnSparks(sim.pointerX, sim.pointerY, 24, 1.35, true);
      }

      // Emit capacitor discharge shockwave rings from central coil
      sim.rings.push(
        { radius: sim.orbRadius + 8, alpha: 0.72, speed: 520 },
        { radius: sim.orbRadius + 2, alpha: 0.48, speed: 340 }
      );
      spawnSparks(sim.orbX, sim.orbY, 28, 1.25, true);

      setFiringBurst(true);
      window.setTimeout(() => setFiringBurst(false), 380);
    };

    triggerFullBurstRef.current = triggerFullBurst;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(240, Math.round(rect.width));
      const h = Math.max(240, Math.round(rect.height));
      const targetW = Math.floor(w * dpr);
      const targetH = Math.floor(h * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      sim.width = w;
      sim.height = h;
      sim.dpr = dpr;
      sim.orbX = w * 0.5;
      sim.orbY = h * 0.5;
      sim.orbRadius = clamp(Math.min(w, h) * 0.068, 24, 38);

      for (let i = 0; i < sim.rods.length; i++) {
        sim.rods[i].x = sim.rods[i].nx * w;
        sim.rods[i].y = sim.rods[i].ny * h;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Seed initial vivid bolts so the stage is immediately dramatic on mount
    strikeRod(0, false);
    strikeRod(3, false);

    let rafId = 0;
    let lastNow = performance.now();

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;

      if (sim.inView) {
        const w = sim.width;
        const h = sim.height;
        const palette = PALETTES[sim.paletteId];
        const [or, og, ob] = palette.outerRgb;
        const [mr, mg, mb] = palette.midRgb;
        const [sr, sg, sb] = palette.sparkRgb;

        if (!sim.paused) {
          sim.simTime += dt;

          const activeOverload = sim.pointerDown || sim.burstTimer > 0;
          if (sim.burstTimer > 0) {
            sim.burstTimer = Math.max(0, sim.burstTimer - dt);
          }

          const targetOverload = activeOverload ? 1.0 : 0;
          const ease = activeOverload ? 11 : 4.5;
          sim.overloadLevel += (targetOverload - sim.overloadLevel) * Math.min(1, dt * ease);

          // Decay ambient flash
          sim.ambientFlash = Math.max(0, sim.ambientFlash - dt * 2.6);
          if (sim.pointerDown) {
            // Subtle high-frequency strobe flash during held overload
            if (Math.random() < dt * 7.5) {
              sim.ambientFlash = Math.max(sim.ambientFlash, 0.42 + Math.random() * 0.34);
            }
          }

          // Decay grounding rod glows
          for (let i = 0; i < sim.rods.length; i++) {
            sim.rods[i].hitGlow = Math.max(0, sim.rods[i].hitGlow - dt * 2.4);
          }

          // Autonomous continuous crackling to the 4 grounding rods
          sim.rodCooldown -= dt;
          if (sim.rodCooldown <= 0) {
            const idx = Math.floor(Math.random() * sim.rods.length);
            strikeRod(idx, sim.overloadLevel > 0.65 && Math.random() < 0.45);
            if (Math.random() < 0.32) {
              const second = (idx + 1 + Math.floor(Math.random() * 3)) % sim.rods.length;
              strikeRod(second, false);
            }
            sim.rodCooldown = sim.overloadLevel > 0.4 ? 0.08 + Math.random() * 0.09 : 0.16 + Math.random() * 0.18;
          }

          // Subtle open-air corona tendrils around the Tesla orb
          sim.coronaCooldown -= dt;
          if (sim.coronaCooldown <= 0 && sim.arcs.length < 18) {
            const ang = Math.random() * Math.PI * 2;
            const reach = sim.orbRadius * (2.1 + Math.random() * 1.6);
            const sx = sim.orbX + Math.cos(ang) * (sim.orbRadius * 0.94);
            const sy = sim.orbY + Math.sin(ang) * (sim.orbRadius * 0.94);
            const tx = sim.orbX + Math.cos(ang) * reach;
            const ty = sim.orbY + Math.sin(ang) * reach;
            sim.arcs.push({
              targetX: tx,
              targetY: ty,
              rodIndex: -1,
              paths: buildFractalBolt(sx, sy, tx, ty, Math.max(1, sim.complexity - 1), sim.jitter, false),
              age: 0,
              life: 0.14 + Math.random() * 0.1,
              refreshTimer: 0.06,
              isMain: false,
              isOverload: false,
              energy: 0.55,
            });
            sim.coronaCooldown = 0.24 + Math.random() * 0.28;
          }

          // Cursor-attracted live lightning & held-pointer overload main arc
          if (sim.pointerInside) {
            sim.cursorBoltTimer -= dt;
            if (sim.cursorBoltTimer <= 0) {
              const tx = sim.pointerX;
              const ty = sim.pointerY;
              const dist = Math.hypot(tx - sim.orbX, ty - sim.orbY);
              if (dist > sim.orbRadius * 0.65) {
                const start = getOrbLaunchPoint(tx, ty);
                const count = sim.pointerDown ? 3 : 1;
                for (let k = 0; k < count; k++) {
                  sim.arcs.push({
                    targetX: tx,
                    targetY: ty,
                    rodIndex: -1,
                    paths: buildFractalBolt(
                      start.x,
                      start.y,
                      tx,
                      ty,
                      sim.complexity,
                      sim.jitter * (sim.pointerDown ? 1.15 : 0.95),
                      sim.pointerDown
                    ),
                    age: 0,
                    life: sim.pointerDown ? 0.13 : 0.11,
                    refreshTimer: 0.045,
                    isMain: true,
                    isOverload: sim.pointerDown,
                    energy: sim.pointerDown ? 1.45 : 1.05,
                  });
                }
              }
              sim.cursorBoltTimer = sim.pointerDown ? 0.042 : 0.055;
            }

            // Emit glowing plasma sparks at cursor impact point
            sim.cursorSparkCooldown -= dt;
            if (sim.cursorSparkCooldown <= 0) {
              spawnSparks(
                sim.pointerX,
                sim.pointerY,
                sim.pointerDown ? 8 : 2,
                sim.pointerDown ? 1.25 : 0.62,
                sim.pointerDown
              );
              if (sim.pointerDown && sim.rings.length < 5 && Math.random() < 0.28) {
                sim.rings.push({
                  radius: sim.orbRadius + 6,
                  alpha: 0.45,
                  speed: 440,
                });
              }
              sim.cursorSparkCooldown = sim.pointerDown ? 0.045 : 0.095;
            }
          }

          // Update live arcs (re-jitter midpoint fractal periodically during life)
          for (let i = sim.arcs.length - 1; i >= 0; i--) {
            const arc = sim.arcs[i];
            arc.age += dt;
            if (arc.age >= arc.life) {
              sim.arcs.splice(i, 1);
              continue;
            }
            arc.refreshTimer -= dt;
            if (arc.refreshTimer <= 0) {
              arc.refreshTimer = arc.isOverload ? 0.042 : 0.062;
              const tx = arc.rodIndex >= 0 ? sim.rods[arc.rodIndex].x : arc.targetX;
              const ty = arc.rodIndex >= 0 ? sim.rods[arc.rodIndex].y : arc.targetY;
              const start = getOrbLaunchPoint(tx, ty);
              arc.paths = buildFractalBolt(
                start.x,
                start.y,
                tx,
                ty,
                sim.complexity,
                sim.jitter,
                arc.isOverload
              );
            }
          }

          // Update ballistic plasma sparks
          for (let i = sim.sparks.length - 1; i >= 0; i--) {
            const sp = sim.sparks[i];
            sp.age += dt;
            if (sp.age >= sp.life) {
              sim.sparks.splice(i, 1);
              continue;
            }
            sp.vx *= Math.pow(0.24, dt);
            sp.vy = sp.vy * Math.pow(0.28, dt) + 220 * dt;
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;
          }

          // Update shockwave rings
          for (let i = sim.rings.length - 1; i >= 0; i--) {
            const ring = sim.rings[i];
            ring.radius += ring.speed * dt;
            ring.alpha *= Math.pow(0.06, dt);
            if (ring.alpha < 0.015 || ring.radius > Math.max(w, h) * 0.8) {
              sim.rings.splice(i, 1);
            }
          }
        }

        // Throttled HUD readout sync
        if (now - sim.lastHudSync > 85) {
          sim.lastHudSync = now;
          const activeCount = sim.arcs.length;
          const baseKv = sim.pointerDown || sim.burstTimer > 0
            ? 840 + Math.round(sim.overloadLevel * 180 + Math.random() * 48)
            : sim.pointerInside
              ? 460 + Math.round(Math.random() * 42)
              : 240 + Math.round(activeCount * 18 + Math.random() * 20);
          if (!sim.paused) {
            setHudKv(baseKv);
          }
          setHudArcs(activeCount);
          setHudMode(
            sim.paused
              ? '放电已暂停 · PAUSED'
              : sim.pointerDown || sim.burstTimer > 0
                ? '超载主电弧爆发 · OVERLOAD SURGE'
                : sim.pointerInside
                  ? '光标静电引弧中 · CURSOR ARC LOCK'
                  : '四极自主击穿放电 · AUTO ARCING'
          );
        }

        // Micro-shake camera offset during overload discharge
        const shakeMag = !sim.paused && sim.overloadLevel > 0.15 ? sim.overloadLevel * 3.2 : 0;
        const shakeX = shakeMag > 0 ? (Math.random() - 0.5) * shakeMag * 2 : 0;
        const shakeY = shakeMag > 0 ? (Math.random() - 0.5) * shakeMag * 2 : 0;

        // 1. Setup transform & obsidian high-voltage chamber backdrop
        ctx.setTransform(sim.dpr, 0, 0, sim.dpr, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#04060a';
        ctx.fillRect(0, 0, w, h);

        ctx.save();
        ctx.translate(shakeX, shakeY);

        // Ambient radial chamber glow centered on Tesla coil + overload flash
        const flashBoost = sim.ambientFlash * 0.32 + sim.overloadLevel * 0.16;
        const ambientGrad = ctx.createRadialGradient(
          sim.orbX,
          sim.orbY,
          sim.orbRadius * 0.6,
          sim.orbX,
          sim.orbY,
          Math.max(w, h) * 0.68
        );
        ambientGrad.addColorStop(0, `rgba(${or}, ${og}, ${ob}, ${(0.18 + flashBoost).toFixed(3)})`);
        ambientGrad.addColorStop(0.42, `rgba(${or}, ${og}, ${ob}, ${(0.045 + flashBoost * 0.35).toFixed(3)})`);
        ambientGrad.addColorStop(1, 'rgba(4, 6, 10, 0)');
        ctx.fillStyle = ambientGrad;
        ctx.fillRect(-10, -10, w + 20, h + 20);

        // Architectural drafting grid & polar dielectric field rings
        const gridStep = 48;
        ctx.beginPath();
        for (let gx = gridStep; gx < w; gx += gridStep) {
          ctx.moveTo(gx + 0.5, 0);
          ctx.lineTo(gx + 0.5, h);
        }
        for (let gy = gridStep; gy < h; gy += gridStep) {
          ctx.moveTo(0, gy + 0.5);
          ctx.lineTo(w, gy + 0.5);
        }
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.022 + sim.ambientFlash * 0.03).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Concentric laboratory distance calibration circles around Tesla orb
        const minDim = Math.min(w, h);
        ctx.strokeStyle = `rgba(${mr}, ${mg}, ${mb}, ${(0.06 + sim.ambientFlash * 0.08).toFixed(3)})`;
        ctx.lineWidth = 1;
        for (let rIdx = 1; rIdx <= 3; rIdx++) {
          ctx.beginPath();
          ctx.arc(sim.orbX, sim.orbY, minDim * 0.145 * rIdx, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Subtle busbar traces connecting central coil pedestal to the 4 grounding rods
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        for (let i = 0; i < sim.rods.length; i++) {
          ctx.moveTo(sim.orbX, sim.orbY);
          ctx.lineTo(sim.rods[i].x, sim.rods[i].y);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // 2. Render 4 Grounding Rods (metallic industrial electrodes + impact glow)
        for (let i = 0; i < sim.rods.length; i++) {
          const rod = sim.rods[i];
          const glow = rod.hitGlow;

          if (glow > 0.02) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const gRad = 28 + glow * 34;
            const rg = ctx.createRadialGradient(rod.x, rod.y, 2, rod.x, rod.y, gRad);
            rg.addColorStop(0, `rgba(${mr}, ${mg}, ${mb}, ${(0.62 * glow).toFixed(3)})`);
            rg.addColorStop(0.45, `rgba(${or}, ${og}, ${ob}, ${(0.24 * glow).toFixed(3)})`);
            rg.addColorStop(1, `rgba(${or}, ${og}, ${ob}, 0)`);
            ctx.fillStyle = rg;
            ctx.beginPath();
            ctx.arc(rod.x, rod.y, gRad, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }

          // Outer grounding collar ring
          ctx.beginPath();
          ctx.arc(rod.x, rod.y, 17, 0, Math.PI * 2);
          ctx.fillStyle = '#0b0e14';
          ctx.fill();
          ctx.strokeStyle = glow > 0.1
            ? `rgba(${mr}, ${mg}, ${mb}, ${(0.35 + glow * 0.5).toFixed(3)})`
            : 'rgba(255, 255, 255, 0.14)';
          ctx.lineWidth = 1.25;
          ctx.stroke();

          // Ceramic insulator ring
          ctx.beginPath();
          ctx.arc(rod.x, rod.y, 12.5, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Metallic electrode tip sphere
          const tipGrad = ctx.createRadialGradient(rod.x - 3, rod.y - 3, 1, rod.x, rod.y, 9.5);
          tipGrad.addColorStop(0, glow > 0.25 ? '#ffffff' : '#dce3ee');
          tipGrad.addColorStop(0.45, glow > 0.25 ? `rgb(${mr}, ${mg}, ${mb})` : '#697487');
          tipGrad.addColorStop(1, '#1c212c');
          ctx.beginPath();
          ctx.arc(rod.x, rod.y, 9, 0, Math.PI * 2);
          ctx.fillStyle = tipGrad;
          ctx.fill();

          // Subtle technical rod label
          ctx.font = '10px "JetBrains Mono", monospace';
          ctx.fillStyle = 'rgba(152, 160, 174, 0.65)';
          ctx.textAlign = 'center';
          ctx.fillText(rod.label, rod.x, rod.y + 30);
        }

        // 3. Render Central Metallic Tesla Coil Orb (primary windings + chrome sphere)
        const orbR = sim.orbRadius;
        const pulse = 0.5 + 0.5 * Math.sin(sim.simTime * 6.5);

        // Outer metallic copper/titanium primary coil torus housing
        ctx.beginPath();
        ctx.arc(sim.orbX, sim.orbY, orbR + 17, 0, Math.PI * 2);
        ctx.fillStyle = '#090c12';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.11)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // Concentric metallic primary coil windings
        for (let ring = 0; ring < 3; ring++) {
          ctx.beginPath();
          ctx.arc(sim.orbX, sim.orbY, orbR + 6 + ring * 4, 0, Math.PI * 2);
          ctx.strokeStyle = ring === 1
            ? `rgba(${mr}, ${mg}, ${mb}, ${(0.22 + sim.overloadLevel * 0.45).toFixed(3)})`
            : 'rgba(180, 192, 210, 0.18)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        // Energized plasma corona halo behind sphere
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const haloR = orbR * (2.3 + sim.overloadLevel * 1.15 + pulse * 0.14);
        const haloGrad = ctx.createRadialGradient(sim.orbX, sim.orbY, orbR * 0.4, sim.orbX, sim.orbY, haloR);
        haloGrad.addColorStop(0, `rgba(${mr}, ${mg}, ${mb}, ${(0.48 + sim.overloadLevel * 0.4).toFixed(3)})`);
        haloGrad.addColorStop(0.42, `rgba(${or}, ${og}, ${ob}, ${(0.18 + sim.overloadLevel * 0.22).toFixed(3)})`);
        haloGrad.addColorStop(1, `rgba(${or}, ${og}, ${ob}, 0)`);
        ctx.fillStyle = haloGrad;
        ctx.beginPath();
        ctx.arc(sim.orbX, sim.orbY, haloR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Brushed tungsten-chrome central discharge orb
        const orbGrad = ctx.createRadialGradient(
          sim.orbX - orbR * 0.34,
          sim.orbY - orbR * 0.36,
          orbR * 0.08,
          sim.orbX,
          sim.orbY,
          orbR
        );
        orbGrad.addColorStop(0, '#ffffff');
        orbGrad.addColorStop(0.24, '#cbd5e4');
        orbGrad.addColorStop(0.58, '#444e60');
        orbGrad.addColorStop(0.88, '#171c26');
        orbGrad.addColorStop(1, `rgba(${mr}, ${mg}, ${mb}, 0.65)`);
        ctx.beginPath();
        ctx.arc(sim.orbX, sim.orbY, orbR, 0, Math.PI * 2);
        ctx.fillStyle = orbGrad;
        ctx.fill();

        // Crisp energized rim ring on orb
        ctx.beginPath();
        ctx.arc(sim.orbX, sim.orbY, orbR - 0.5, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${mr}, ${mg}, ${mb}, ${(0.42 + sim.overloadLevel * 0.55).toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // 4. Additive Pass: Shockwave Rings, Fractal Lightning Bolts, Sparks & Cursor Impact Flare
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';

        // Capacitor shockwave rings
        for (let i = 0; i < sim.rings.length; i++) {
          const ring = sim.rings[i];
          ctx.beginPath();
          ctx.arc(sim.orbX, sim.orbY, ring.radius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${mr}, ${mg}, ${mb}, ${ring.alpha.toFixed(3)})`;
          ctx.lineWidth = 1.8;
          ctx.stroke();
        }

        // Fractal lightning bolts
        for (let i = 0; i < sim.arcs.length; i++) {
          const arc = sim.arcs[i];
          const progress = arc.age / arc.life;
          // Sharp electric attack + smooth ionized decay
          const envelope = progress < 0.14 ? progress / 0.14 : Math.pow(1 - progress, 0.72);
          const flicker = 0.82 + Math.random() * 0.28;
          drawBoltPaths(ctx, arc.paths, palette, envelope * flicker * arc.energy, arc.isMain);
        }

        // Ballistic glowing plasma sparks
        ctx.lineCap = 'round';
        for (let i = 0; i < sim.sparks.length; i++) {
          const sp = sim.sparks[i];
          const alpha = clamp(1 - sp.age / sp.life, 0, 1);
          const tailX = sp.x - sp.vx * 0.022;
          const tailY = sp.y - sp.vy * 0.022;

          ctx.strokeStyle = sp.hot
            ? `rgba(255, 255, 255, ${(alpha * 0.92).toFixed(3)})`
            : `rgba(${sr}, ${sg}, ${sb}, ${(alpha * 0.85).toFixed(3)})`;
          ctx.lineWidth = sp.size;
          ctx.beginPath();
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(sp.x, sp.y);
          ctx.stroke();
        }

        // Cursor electrostatic probe glow & precision target reticle
        if (sim.pointerInside) {
          const px = sim.pointerX;
          const py = sim.pointerY;
          const flareR = sim.pointerDown ? 52 : 26;
          const pGrad = ctx.createRadialGradient(px, py, 1, px, py, flareR);
          pGrad.addColorStop(0, '#ffffff');
          pGrad.addColorStop(0.25, `rgba(${mr}, ${mg}, ${mb}, ${sim.pointerDown ? '0.82' : '0.52'})`);
          pGrad.addColorStop(0.65, `rgba(${or}, ${og}, ${ob}, ${sim.pointerDown ? '0.28' : '0.14'})`);
          pGrad.addColorStop(1, `rgba(${or}, ${og}, ${ob}, 0)`);
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.arc(px, py, flareR, 0, Math.PI * 2);
          ctx.fill();

          // Probe reticle brackets
          const r = sim.pointerDown ? 18 : 13;
          ctx.strokeStyle = palette.reticleColor;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        ctx.restore(); // end additive

        // Brief ambient illumination flash overlay during overload bursts
        if (sim.ambientFlash > 0.02) {
          ctx.fillStyle = `rgba(${mr}, ${mg}, ${mb}, ${(sim.ambientFlash * 0.14).toFixed(3)})`;
          ctx.fillRect(-10, -10, w + 20, h + 20);
        }

        ctx.restore(); // end micro-shake translate
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const updatePointerPos = (clientX: number, clientY: number, rect: DOMRect) => {
    const sim = simRef.current;
    sim.pointerX = clamp(clientX - rect.left, 0, sim.width);
    sim.pointerY = clamp(clientY - rect.top, 0, sim.height);
    sim.pointerInside = true;
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updatePointerPos(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    const sim = simRef.current;
    sim.pointerDown = true;
    sim.ambientFlash = Math.max(sim.ambientFlash, 0.72);
    if (sim.paused) {
      setPaused(false);
    }
    setOverloading(true);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    updatePointerPos(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
  };

  const handleStagePointerUp = () => {
    simRef.current.pointerDown = false;
    setOverloading(false);
  };

  const handleStagePointerLeave = () => {
    simRef.current.pointerInside = false;
    simRef.current.pointerDown = false;
    setOverloading(false);
  };

  return (
    <section ref={sectionRef} id="lightning" className="lightning-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 35 / 中点位移递归分形闪电 · TESLA FRACTAL ARC</div>
            <h2 className="specimen-title">
              特斯拉高压电弧台 <span className="serif-italic">Tesla Lightning</span>
            </h2>
          </div>
          <p className="specimen-desc">
            中央高压金属特斯拉线圈持续向四周接地电极释放递归中点位移分形电弧：悬停即可将高压闪电牵引至光标探针，长按触发超载高能主电弧爆发与等离子火花飞溅。
          </p>
        </div>

        <div className="lightning-toolbar">
          <div className="mode-pills lightning-palette-pills" role="tablist" aria-label="电弧等离子配色">
            {PALETTE_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={paletteId === key}
                className={`mode-pill lightning-palette-pill ${paletteId === key ? 'active' : ''}`}
                onClick={() => setPaletteId(key)}
              >
                <span className={`lightning-swatch lightning-swatch-${key}`} aria-hidden="true" />
                {PALETTES[key].label}
              </button>
            ))}
          </div>

          <div className="lightning-actions">
            <button
              type="button"
              className={`shockwave-btn lightning-burst-btn palette-${paletteId} ${firingBurst ? 'firing' : ''}`}
              onClick={() => triggerFullBurstRef.current()}
            >
              <Zap size={13} />
              释放满载雷击
            </button>

            <button
              type="button"
              className={`dock-icon-btn ${paused ? 'paused' : ''}`}
              onClick={() => setPaused((p) => !p)}
              aria-pressed={paused}
            >
              {paused ? <Play size={13} /> : <Pause size={13} />}
              {paused ? '继续' : '暂停'}
            </button>
          </div>
        </div>

        <div
          className={`lightning-stage palette-${paletteId} ${overloading || firingBurst ? 'overloading' : ''}`}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          onPointerLeave={handleStagePointerLeave}
        >
          <canvas ref={canvasRef} className="lightning-canvas" aria-hidden="true" />

          <div className="lightning-hud-top">
            <span className="lightning-chip">
              <span className={`lightning-chip-dot ${paletteId}`} />
              {hudMode}
            </span>

            <div className="lightning-telemetry-group">
              <div className="lightning-readout">
                <Activity size={12} color="#98a0ae" />
                <span className="lightning-readout-label">VOLTAGE</span>
                <span className={`lightning-readout-val ${hudKv > 600 ? 'hot' : ''}`}>
                  {hudKv} kV
                </span>
              </div>
              <div className="lightning-readout">
                <Sparkles size={12} color="#98a0ae" />
                <span className="lightning-readout-label">ARCS</span>
                <span className="lightning-readout-val">{hudArcs}</span>
              </div>
            </div>
          </div>

          <div className="lightning-hud-bottom">
            <span className="lightning-chip">
              MIDPOINT DISPLACEMENT · RECURSIVE DEPTH LV.{complexity} · 4 GROUNDING RODS
            </span>
            <span className="lightning-chip">
              悬停引弧 · 长按触发超载主电弧爆发与环境闪光
            </span>
          </div>
        </div>

        <div className="lightning-controls-bar">
          <div className="lightning-sliders">
            <label className="slider-field">
              <span>分支复杂度</span>
              <input
                type="range"
                min={1}
                max={6}
                step={1}
                value={complexity}
                onChange={(e) => setComplexity(Number(e.target.value))}
                aria-label="分支复杂度"
              />
              <span className="lightning-slider-val">Lv.{complexity}</span>
            </label>

            <label className="slider-field">
              <span>击穿抖动</span>
              <input
                type="range"
                min={0.2}
                max={1.0}
                step={0.05}
                value={jitter}
                onChange={(e) => setJitter(Number(e.target.value))}
                aria-label="击穿抖动"
              />
              <span className="lightning-slider-val">{Math.round(jitter * 100)}%</span>
            </label>
          </div>

          <span className="lightning-bar-note">
            点击「释放满载雷击」可瞬间击穿全部 4 根接地柱并激发电容冲击环
          </span>
        </div>

        <div className="lightning-hint-row">
          <span>玩法提示：移动光标绕特斯拉金属球缓慢旋转，可实时观测分形闪电的多级支叉空气击穿轨迹。</span>
          <span>按住画布任意位置可持续维持超载高能主电弧，伴随等离子火花与高压环境瞬闪。</span>
        </div>
      </div>
    </section>
  );
}
