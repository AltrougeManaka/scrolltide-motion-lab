import { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Eye,
  EyeOff,
  Magnet,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import './MagneticField.css';

interface MagneticPole {
  id: number;
  /** Normalized coordinates [0..1] for responsive resizing */
  nx: number;
  ny: number;
  /** Pixel coordinates */
  x: number;
  y: number;
  /** +1 for North (vermilion), -1 for South (cyan) */
  polarity: 1 | -1;
  strength: number;
}

interface IronFiling {
  x: number;
  y: number;
  angle: number;
  angVel: number;
}

interface Vec2 {
  x: number;
  y: number;
}

interface ChargedParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  charge: 1 | -1;
  age: number;
  life: number;
  trail: Vec2[];
}

const TWO_PI = Math.PI * 2;
const POLE_RADIUS = 20;
const POLE_HIT_RADIUS = 28;
const MAX_POLES = 10;
const MAX_PARTICLES = 96;
const TARGET_FILINGS = 900;

let nextPoleUid = 10;

function createDefaultPoles(): MagneticPole[] {
  return [
    { id: 1, nx: 0.34, ny: 0.5, x: 320, y: 270, polarity: 1, strength: 1 },
    { id: 2, nx: 0.66, ny: 0.5, x: 640, y: 270, polarity: -1, strength: 1 },
  ];
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function shortestAngleDiff(target: number, current: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= TWO_PI;
  while (diff < -Math.PI) diff += TWO_PI;
  return diff;
}

/**
 * Computes net 2D magnetic field vector (bx, by) and signed scalar flux proxy bz
 * from superposition of all active magnetic poles.
 */
function sampleField(
  x: number,
  y: number,
  poles: readonly MagneticPole[]
): { bx: number; by: number; mag: number; bz: number } {
  let bx = 0;
  let by = 0;
  let bz = 0;
  const softeningSq = 580;

  for (let i = 0; i < poles.length; i++) {
    const p = poles[i];
    const dx = x - p.x;
    const dy = y - p.y;
    const r2 = dx * dx + dy * dy;
    const inv = 1 / Math.pow(r2 + softeningSq, 1.28);
    const weight = p.polarity * p.strength * 28000;
    bx += dx * weight * inv;
    by += dy * weight * inv;
    // Signed magnetic flux density proxy for perpendicular Lorentz cyclotron bending
    bz += (p.polarity * p.strength * 24000) / Math.pow(r2 + 900, 0.96);
  }

  return { bx, by, mag: Math.hypot(bx, by), bz };
}

function buildIronFilingsGrid(
  w: number,
  h: number,
  poles: readonly MagneticPole[]
): { filings: IronFiling[]; spacing: number } {
  const padX = 22;
  const padY = 22;
  const innerW = Math.max(80, w - padX * 2);
  const innerH = Math.max(80, h - padY * 2);
  const aspect = innerW / innerH;

  const rows = Math.max(16, Math.round(Math.sqrt(TARGET_FILINGS / aspect)));
  const cols = Math.max(18, Math.round(TARGET_FILINGS / rows));

  const stepX = innerW / Math.max(1, cols - 1);
  const stepY = innerH / Math.max(1, rows - 1);
  const spacing = Math.min(stepX, stepY);

  const filings: IronFiling[] = new Array(rows * cols);
  let idx = 0;

  for (let r = 0; r < rows; r++) {
    const py = padY + r * stepY;
    for (let c = 0; c < cols; c++) {
      const px = padX + c * stepX;
      const field = sampleField(px, py, poles);
      const angle = field.mag > 1e-6 ? Math.atan2(field.by, field.bx) : 0;
      filings[idx++] = {
        x: px,
        y: py,
        angle,
        angVel: 0,
      };
    }
  }

  return { filings, spacing };
}

function traceStreamline(
  startX: number,
  startY: number,
  direction: 1 | -1,
  poles: readonly MagneticPole[],
  w: number,
  h: number
): Vec2[] {
  const pts: Vec2[] = [{ x: startX, y: startY }];
  let x = startX;
  let y = startY;
  const stepSize = 9.5;
  const maxSteps = 92;
  const stopRadiusSq = (POLE_RADIUS - 2) * (POLE_RADIUS - 2);

  for (let s = 0; s < maxSteps; s++) {
    const f1 = sampleField(x, y, poles);
    if (f1.mag < 1e-5) break;
    const ux1 = (f1.bx / f1.mag) * direction;
    const uy1 = (f1.by / f1.mag) * direction;

    // RK2 midpoint integration for smooth dipole curvature
    const mx = x + ux1 * stepSize * 0.5;
    const my = y + uy1 * stepSize * 0.5;
    const f2 = sampleField(mx, my, poles);
    if (f2.mag < 1e-5) break;
    const ux2 = (f2.bx / f2.mag) * direction;
    const uy2 = (f2.by / f2.mag) * direction;

    x += ux2 * stepSize;
    y += uy2 * stepSize;
    pts.push({ x, y });

    if (x < -24 || x > w + 24 || y < -24 || y > h + 24) break;

    let hitPole = false;
    for (let k = 0; k < poles.length; k++) {
      const p = poles[k];
      const dx = x - p.x;
      const dy = y - p.y;
      if (dx * dx + dy * dy < stopRadiusSq) {
        hitPole = true;
        break;
      }
    }
    if (hitPole) break;
  }

  return pts;
}

export function MagneticField() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [showFieldLines, setShowFieldLines] = useState<boolean>(true);
  const [hoveringPole, setHoveringPole] = useState<boolean>(false);
  const [draggingPole, setDraggingPole] = useState<boolean>(false);
  const [northCount, setNorthCount] = useState<number>(1);
  const [southCount, setSouthCount] = useState<number>(1);
  const [filingCount, setFilingCount] = useState<number>(900);
  const [particleCount, setParticleCount] = useState<number>(0);
  const [hudFluxMt, setHudFluxMt] = useState<number>(42.0);
  const [hudAngleDeg, setHudAngleDeg] = useState<number>(0);

  const simRef = useRef({
    inView: true,
    showFieldLines: true,
    width: 960,
    height: 540,
    dpr: 1,
    poles: createDefaultPoles(),
    filings: [] as IronFiling[],
    filingSpacing: 22,
    particles: [] as ChargedParticle[],
    draggingPoleId: null as number | null,
    hoveredPoleId: null as number | null,
    dragOffsetX: 0,
    dragOffsetY: 0,
    pointerInside: false,
    pointerX: 480,
    pointerY: 270,
    simTime: 0,
    lastHudSync: 0,
    pendingBeamShots: 0,
    beamShotTimer: 0,
  });

  simRef.current.showFieldLines = showFieldLines;

  const actionsRef = useRef({
    fireParticleBeam: () => {},
    injectBurstAt: (_x: number, _y: number) => {},
    addPole: (_polarity: 1 | -1) => {},
    resetPoles: () => {},
  });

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

  // Main HiDPI Magnetic Vector Field & Lorentz Particle Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = simRef.current;

    const syncPoleCounts = () => {
      let n = 0;
      let s = 0;
      for (let i = 0; i < sim.poles.length; i++) {
        if (sim.poles[i].polarity > 0) n++;
        else s++;
      }
      setNorthCount(n);
      setSouthCount(s);
    };

    const spawnParticle = (
      x: number,
      y: number,
      vx: number,
      vy: number,
      charge: 1 | -1
    ) => {
      if (sim.particles.length >= MAX_PARTICLES) {
        sim.particles.shift();
      }
      sim.particles.push({
        x,
        y,
        vx,
        vy,
        charge,
        age: 0,
        life: 4.4 + Math.random() * 1.4,
        trail: [{ x, y }],
      });
    };

    const fireParticleBeam = () => {
      // Queue a collimated stream of 14 alternating charged particles from left injector
      sim.pendingBeamShots = Math.min(28, sim.pendingBeamShots + 14);
      sim.beamShotTimer = 0;
    };

    const injectBurstAt = (cx: number, cy: number) => {
      const count = 12;
      const baseAngle = Math.random() * TWO_PI;
      for (let i = 0; i < count; i++) {
        const ang = baseAngle + (i / count) * TWO_PI + (Math.random() - 0.5) * 0.14;
        const speed = 195 + Math.random() * 80;
        const charge: 1 | -1 = i % 2 === 0 ? 1 : -1;
        spawnParticle(
          cx + Math.cos(ang) * 4,
          cy + Math.sin(ang) * 4,
          Math.cos(ang) * speed,
          Math.sin(ang) * speed,
          charge
        );
      }
    };

    const addPole = (polarity: 1 | -1) => {
      if (sim.poles.length >= MAX_POLES) return;
      const w = sim.width;
      const h = sim.height;
      // Pick a clear position with comfortable margin from existing poles
      let bestNx = 0.5;
      let bestNy = 0.5;
      let bestMinDist = -1;

      for (let attempt = 0; attempt < 24; attempt++) {
        const nx = 0.16 + Math.random() * 0.68;
        const ny = 0.2 + Math.random() * 0.6;
        let minDist = Infinity;
        for (let i = 0; i < sim.poles.length; i++) {
          const d = Math.hypot((nx - sim.poles[i].nx) * w, (ny - sim.poles[i].ny) * h);
          if (d < minDist) minDist = d;
        }
        if (minDist > bestMinDist) {
          bestMinDist = minDist;
          bestNx = nx;
          bestNy = ny;
        }
      }

      sim.poles.push({
        id: ++nextPoleUid,
        nx: bestNx,
        ny: bestNy,
        x: bestNx * w,
        y: bestNy * h,
        polarity,
        strength: 1,
      });
      syncPoleCounts();
    };

    const resetPoles = () => {
      const defaults = createDefaultPoles();
      for (let i = 0; i < defaults.length; i++) {
        defaults[i].x = defaults[i].nx * sim.width;
        defaults[i].y = defaults[i].ny * sim.height;
      }
      sim.poles = defaults;
      sim.particles = [];
      sim.pendingBeamShots = 0;
      sim.draggingPoleId = null;
      sim.hoveredPoleId = null;
      setDraggingPole(false);
      setHoveringPole(false);
      syncPoleCounts();
      setParticleCount(0);
    };

    actionsRef.current = {
      fireParticleBeam,
      injectBurstAt,
      addPole,
      resetPoles,
    };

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

      for (let i = 0; i < sim.poles.length; i++) {
        sim.poles[i].x = clamp(sim.poles[i].nx * w, POLE_RADIUS + 12, w - POLE_RADIUS - 12);
        sim.poles[i].y = clamp(sim.poles[i].ny * h, POLE_RADIUS + 12, h - POLE_RADIUS - 12);
      }

      const grid = buildIronFilingsGrid(w, h, sim.poles);
      sim.filings = grid.filings;
      sim.filingSpacing = grid.spacing;
      setFilingCount(grid.filings.length);
    };

    resize();
    syncPoleCounts();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Launch a subtle showcase beam shortly after mount so field deflection is immediately alive
    sim.pendingBeamShots = 8;
    sim.beamShotTimer = 0.25;

    let rafId = 0;
    let lastNow = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) * 0.001));
      lastNow = now;

      if (sim.inView) {
        const w = sim.width;
        const h = sim.height;
        sim.simTime += dt;

        // Emit queued particle beam shots from the left cyclotron injector
        if (sim.pendingBeamShots > 0) {
          sim.beamShotTimer -= dt;
          if (sim.beamShotTimer <= 0) {
            sim.beamShotTimer = 0.065;
            const shotIdx = sim.pendingBeamShots;
            sim.pendingBeamShots -= 1;
            const spreadY = h * (0.3 + ((shotIdx % 7) / 6) * 0.4) + (Math.random() - 0.5) * 16;
            const charge: 1 | -1 = shotIdx % 2 === 0 ? 1 : -1;
            const speed = 250 + Math.random() * 45;
            const launchAngle = (Math.random() - 0.5) * 0.12;
            spawnParticle(
              18,
              spreadY,
              Math.cos(launchAngle) * speed,
              Math.sin(launchAngle) * speed,
              charge
            );
          }
        }

        // 1. Update ~900 iron-filing needles with spring-damped magnetic torque
        const filings = sim.filings;
        const poles = sim.poles;
        const stiffness = 175;
        const damping = Math.exp(-13.5 * dt);

        for (let i = 0; i < filings.length; i++) {
          const f = filings[i];
          const field = sampleField(f.x, f.y, poles);
          if (field.mag > 1e-5) {
            const targetAngle = Math.atan2(field.by, field.bx);
            const diff = shortestAngleDiff(targetAngle, f.angle);
            f.angVel = (f.angVel + diff * stiffness * dt) * damping;
            f.angle += f.angVel * dt;
          }
        }

        // 2. Update charged particles under Lorentz perpendicular deflection + dipole curvature
        const particles = sim.particles;
        const substeps = 2;
        const subDt = dt / substeps;
        for (let i = particles.length - 1; i >= 0; i--) {
          const pt = particles[i];
          pt.age += dt;
          if (
            pt.age >= pt.life ||
            pt.x < -60 ||
            pt.x > w + 60 ||
            pt.y < -60 ||
            pt.y > h + 60
          ) {
            particles.splice(i, 1);
            continue;
          }

          for (let step = 0; step < substeps; step++) {
            const field = sampleField(pt.x, pt.y, poles);
            const speed = Math.hypot(pt.vx, pt.vy) || 1;
            // Lorentz perpendicular deflection: F_L = q * (v x B_z)
            const lorentzOmega = clamp(pt.charge * field.bz * 0.085, -16, 16);
            const axLorentz = -pt.vy * lorentzOmega;
            const ayLorentz = pt.vx * lorentzOmega;
            // Subtle in-plane field drift so beams dynamically sweep across dipole lobes
            const driftScale = 14 * pt.charge;
            pt.vx += (axLorentz + field.bx * driftScale) * subDt;
            pt.vy += (ayLorentz + field.by * driftScale) * subDt;

            // Keep cyclotron speed within crisp visual bounds
            const newSpeed = Math.hypot(pt.vx, pt.vy) || 1;
            const targetSpeed = clamp(speed, 175, 340);
            const blendSpeed = newSpeed + (targetSpeed - newSpeed) * Math.min(1, subDt * 6);
            pt.vx = (pt.vx / newSpeed) * blendSpeed;
            pt.vy = (pt.vy / newSpeed) * blendSpeed;

            pt.x += pt.vx * subDt;
            pt.y += pt.vy * subDt;
          }

          pt.trail.push({ x: pt.x, y: pt.y });
          if (pt.trail.length > 26) {
            pt.trail.shift();
          }
        }

        // Throttled HUD telemetry update (~12fps)
        if (now - sim.lastHudSync > 85) {
          sim.lastHudSync = now;
          const probeX = sim.pointerInside ? sim.pointerX : w * 0.5;
          const probeY = sim.pointerInside ? sim.pointerY : h * 0.5;
          const probeField = sampleField(probeX, probeY, poles);
          const mt = Math.round(clamp(probeField.mag * 36, 0, 999) * 10) / 10;
          const deg = Math.round((Math.atan2(probeField.by, probeField.bx) * 180) / Math.PI);
          setHudFluxMt(mt);
          setHudAngleDeg(deg);
          setParticleCount(particles.length);
        }

        // 3. Render dark laboratory bench floor & precision coordinate grid
        ctx.setTransform(sim.dpr, 0, 0, sim.dpr, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#05070b';
        ctx.fillRect(0, 0, w, h);

        // Subtle pole ambient field glows on floor
        for (let i = 0; i < poles.length; i++) {
          const p = poles[i];
          const auraR = Math.min(w, h) * 0.32;
          const g = ctx.createRadialGradient(p.x, p.y, 6, p.x, p.y, auraR);
          if (p.polarity > 0) {
            g.addColorStop(0, 'rgba(255, 91, 55, 0.14)');
            g.addColorStop(0.5, 'rgba(255, 91, 55, 0.035)');
            g.addColorStop(1, 'rgba(255, 91, 55, 0)');
          } else {
            g.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
            g.addColorStop(0.5, 'rgba(56, 189, 248, 0.035)');
            g.addColorStop(1, 'rgba(56, 189, 248, 0)');
          }
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }

        // Fine laboratory bench drafting grid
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
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.022)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // 4. Optional Smooth Dipole Streamlines (RK2 traced from N poles or S fallback)
        if (sim.showFieldLines && poles.length > 0) {
          const hasNorth = poles.some((p) => p.polarity > 0);
          const seedPolarity: 1 | -1 = hasNorth ? 1 : -1;
          const seedDir: 1 | -1 = hasNorth ? 1 : -1;
          const seedsPerPole = poles.length > 4 ? 10 : 14;
          const phase = (sim.simTime * 0.42) % 1;

          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          for (let i = 0; i < poles.length; i++) {
            const pole = poles[i];
            if (pole.polarity !== seedPolarity) continue;

            for (let k = 0; k < seedsPerPole; k++) {
              const ang = (k / seedsPerPole) * TWO_PI + 0.11;
              const sx = pole.x + Math.cos(ang) * (POLE_RADIUS + 2);
              const sy = pole.y + Math.sin(ang) * (POLE_RADIUS + 2);
              const curve = traceStreamline(sx, sy, seedDir, poles, w, h);
              if (curve.length < 3) continue;

              const endPt = curve[curve.length - 1];
              const lineGrad = ctx.createLinearGradient(sx, sy, endPt.x, endPt.y);
              if (seedPolarity > 0) {
                lineGrad.addColorStop(0, 'rgba(255, 118, 86, 0.34)');
                lineGrad.addColorStop(0.5, 'rgba(186, 212, 238, 0.17)');
                lineGrad.addColorStop(1, 'rgba(56, 189, 248, 0.34)');
              } else {
                lineGrad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
                lineGrad.addColorStop(1, 'rgba(148, 163, 184, 0.1)');
              }

              ctx.beginPath();
              ctx.moveTo(curve[0].x, curve[0].y);
              for (let j = 1; j < curve.length; j++) {
                ctx.lineTo(curve[j].x, curve[j].y);
              }
              ctx.strokeStyle = lineGrad;
              ctx.lineWidth = 1.15;
              ctx.stroke();

              // Animated micro flux pulse bead gliding along the streamline
              if (curve.length > 8) {
                const beadPos = ((phase + (k % 3) * 0.33) % 1) * (curve.length - 2);
                const bIdx = Math.floor(beadPos);
                const frac = beadPos - bIdx;
                const pA = curve[bIdx];
                const pB = curve[bIdx + 1];
                const bx = pA.x + (pB.x - pA.x) * frac;
                const by = pA.y + (pB.y - pA.y) * frac;
                ctx.fillStyle = seedPolarity > 0
                  ? 'rgba(226, 240, 255, 0.55)'
                  : 'rgba(125, 211, 252, 0.5)';
                ctx.beginPath();
                ctx.arc(bx, by, 1.5, 0, TWO_PI);
                ctx.fill();
              }
            }
          }
          ctx.restore();
        }

        // 5. Render ~900 Crisp Animated Compass Iron-Filing Needles
        const halfLen = clamp(sim.filingSpacing * 0.36, 4.4, 8.8);
        const poleClearanceSq = (POLE_RADIUS + 5) * (POLE_RADIUS + 5);

        ctx.lineCap = 'round';
        ctx.lineWidth = 1.35;

        for (let i = 0; i < filings.length; i++) {
          const f = filings[i];

          // Skip needles directly beneath pole cores
          let underPole = false;
          let localEnergy = 0;
          for (let pIdx = 0; pIdx < poles.length; pIdx++) {
            const p = poles[pIdx];
            const dx = f.x - p.x;
            const dy = f.y - p.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < poleClearanceSq) {
              underPole = true;
              break;
            }
            localEnergy += 18000 / (d2 + 12000);
          }
          if (underPole) continue;

          const intensity = clamp(0.24 + localEnergy * 0.44, 0.24, 0.96);
          const ux = Math.cos(f.angle) * halfLen;
          const uy = Math.sin(f.angle) * halfLen;

          // South-facing tail half (cool metallic cyan-slate)
          ctx.strokeStyle = `rgba(125, 200, 240, ${(intensity * 0.52).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(f.x - ux, f.y - uy);
          ctx.lineTo(f.x, f.y);
          ctx.stroke();

          // North-facing pointer half (crisp bright silver-vermilion tip)
          ctx.strokeStyle = `rgba(255, 198, 178, ${(intensity * 0.92).toFixed(3)})`;
          ctx.beginPath();
          ctx.moveTo(f.x, f.y);
          ctx.lineTo(f.x + ux, f.y + uy);
          ctx.stroke();
        }

        // 6. Render Glowing Charged Particle Beams (additive luminous ribbons)
        if (particles.length > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          for (let i = 0; i < particles.length; i++) {
            const pt = particles[i];
            const fade = clamp(1 - pt.age / pt.life, 0, 1);
            const isPos = pt.charge > 0;
            const trail = pt.trail;

            if (trail.length > 1) {
              for (let j = 1; j < trail.length; j++) {
                const segAlpha = (j / trail.length) * fade;
                ctx.strokeStyle = isPos
                  ? `rgba(251, 176, 52, ${(segAlpha * 0.72).toFixed(3)})`
                  : `rgba(52, 211, 153, ${(segAlpha * 0.72).toFixed(3)})`;
                ctx.lineWidth = 1.2 + (j / trail.length) * 2.4;
                ctx.beginPath();
                ctx.moveTo(trail[j - 1].x, trail[j - 1].y);
                ctx.lineTo(trail[j].x, trail[j].y);
                ctx.stroke();
              }
            }

            // Glowing particle head bloom
            const headR = 12;
            const pg = ctx.createRadialGradient(pt.x, pt.y, 0.5, pt.x, pt.y, headR);
            pg.addColorStop(0, `rgba(255, 255, 255, ${(fade * 0.95).toFixed(3)})`);
            pg.addColorStop(
              0.35,
              isPos
                ? `rgba(251, 191, 36, ${(fade * 0.7).toFixed(3)})`
                : `rgba(16, 185, 129, ${(fade * 0.72).toFixed(3)})`
            );
            pg.addColorStop(1, 'rgba(0, 0, 0, 0)');
            ctx.fillStyle = pg;
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, headR, 0, TWO_PI);
            ctx.fill();
          }
          ctx.restore();
        }

        // 7. Render Draggable Magnetic Poles (N vermilion + / S cyan -)
        const pulse = 0.5 + 0.5 * Math.sin(sim.simTime * 3.6);
        for (let i = 0; i < poles.length; i++) {
          const p = poles[i];
          const isNorth = p.polarity > 0;
          const isHovered = sim.hoveredPoleId === p.id;
          const isDragged = sim.draggingPoleId === p.id;
          const accentRgb = isNorth ? '255, 91, 55' : '56, 189, 248';

          // Outer pulsing field ring
          const ringR = POLE_RADIUS + 8 + pulse * 3 + (isHovered || isDragged ? 4 : 0);
          ctx.beginPath();
          ctx.arc(p.x, p.y, ringR, 0, TWO_PI);
          ctx.strokeStyle = `rgba(${accentRgb}, ${isDragged ? 0.85 : isHovered ? 0.62 : 0.3})`;
          ctx.lineWidth = isDragged ? 2 : 1.25;
          ctx.stroke();

          // Dark metallic housing ring
          ctx.beginPath();
          ctx.arc(p.x, p.y, POLE_RADIUS + 2, 0, TWO_PI);
          ctx.fillStyle = '#090c12';
          ctx.fill();

          // Glowing core sphere
          const coreGrad = ctx.createRadialGradient(
            p.x - 6,
            p.y - 6,
            2,
            p.x,
            p.y,
            POLE_RADIUS
          );
          if (isNorth) {
            coreGrad.addColorStop(0, '#ffd4c8');
            coreGrad.addColorStop(0.32, '#ff6d4d');
            coreGrad.addColorStop(0.8, '#c83418');
            coreGrad.addColorStop(1, '#581208');
          } else {
            coreGrad.addColorStop(0, '#dff5ff');
            coreGrad.addColorStop(0.32, '#38bdf8');
            coreGrad.addColorStop(0.8, '#0b6ea8');
            coreGrad.addColorStop(1, '#072a45');
          }
          ctx.beginPath();
          ctx.arc(p.x, p.y, POLE_RADIUS, 0, TWO_PI);
          ctx.fillStyle = coreGrad;
          ctx.fill();

          ctx.beginPath();
          ctx.arc(p.x, p.y, POLE_RADIUS, 0, TWO_PI);
          ctx.strokeStyle = `rgba(${accentRgb}, 0.9)`;
          ctx.lineWidth = 1.5;
          ctx.stroke();

          // Crisp N+ / S- polarity typography
          ctx.font = '700 13px "JetBrains Mono", monospace';
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isNorth ? 'N+' : 'S−', p.x, p.y + 0.5);
        }

        // Subtle left-edge particle injector aperture marker
        ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
        ctx.fillRect(0, h * 0.28, 4, h * 0.44);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const findPoleAt = (x: number, y: number): MagneticPole | null => {
    const poles = simRef.current.poles;
    let closest: MagneticPole | null = null;
    let bestDist = POLE_HIT_RADIUS;
    for (let i = poles.length - 1; i >= 0; i--) {
      const d = Math.hypot(x - poles[i].x, y - poles[i].y);
      if (d <= bestDist) {
        bestDist = d;
        closest = poles[i];
      }
    }
    return closest;
  };

  const getLocalCoords = (clientX: number, clientY: number, rect: DOMRect): Vec2 => ({
    x: clamp(clientX - rect.left, 0, simRef.current.width),
    y: clamp(clientY - rect.top, 0, simRef.current.height),
  });

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x, y } = getLocalCoords(e.clientX, e.clientY, rect);
    const sim = simRef.current;
    sim.pointerX = x;
    sim.pointerY = y;
    sim.pointerInside = true;

    const hit = findPoleAt(x, y);
    if (hit) {
      e.currentTarget.setPointerCapture(e.pointerId);
      sim.draggingPoleId = hit.id;
      sim.hoveredPoleId = hit.id;
      sim.dragOffsetX = hit.x - x;
      sim.dragOffsetY = hit.y - y;
      setDraggingPole(true);
      setHoveringPole(true);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x, y } = getLocalCoords(e.clientX, e.clientY, rect);
    const sim = simRef.current;
    sim.pointerX = x;
    sim.pointerY = y;
    sim.pointerInside = true;

    if (sim.draggingPoleId !== null) {
      const pole = sim.poles.find((p) => p.id === sim.draggingPoleId);
      if (pole) {
        const margin = POLE_RADIUS + 10;
        pole.x = clamp(x + sim.dragOffsetX, margin, Math.max(margin, sim.width - margin));
        pole.y = clamp(y + sim.dragOffsetY, margin, Math.max(margin, sim.height - margin));
        pole.nx = pole.x / Math.max(1, sim.width);
        pole.ny = pole.y / Math.max(1, sim.height);
      }
      return;
    }

    const hit = findPoleAt(x, y);
    const nextHoverId = hit ? hit.id : null;
    if (sim.hoveredPoleId !== nextHoverId) {
      sim.hoveredPoleId = nextHoverId;
      setHoveringPole(nextHoverId !== null);
    }
  };

  const handleStagePointerUp = () => {
    const sim = simRef.current;
    if (sim.draggingPoleId !== null) {
      sim.draggingPoleId = null;
      setDraggingPole(false);
    }
  };

  const handleStagePointerLeave = () => {
    const sim = simRef.current;
    sim.pointerInside = false;
    sim.draggingPoleId = null;
    sim.hoveredPoleId = null;
    setDraggingPole(false);
    setHoveringPole(false);
  };

  const handleStageDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const { x, y } = getLocalCoords(e.clientX, e.clientY, rect);
    actionsRef.current.injectBurstAt(x, y);
  };

  const totalPoles = northCount + southCount;

  return (
    <section ref={sectionRef} id="magnet" className="magnet-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 36 / 偶极子矢量场与洛伦兹力 · MAGNETIC VECTOR FIELD</div>
            <h2 className="specimen-title">
              电磁力线与铁屑场 <span className="serif-italic">Magnetic Field</span>
            </h2>
          </div>
          <p className="specimen-desc">
            约 900 枚铁屑磁针随多极磁场矢量叠加实时阻尼偏转：任意拖拽朱红正极 N 与冰蓝负极 S 弯曲空间磁力线，并可发射带电粒子束观测洛伦兹力动态偏转轨迹。
          </p>
        </div>

        <div className="magnet-toolbar">
          <div className="magnet-pole-actions">
            <button
              type="button"
              className="shockwave-btn magnet-beam-btn"
              onClick={() => actionsRef.current.fireParticleBeam()}
            >
              <Sparkles size={13} />
              发射带电粒子束
            </button>

            <button
              type="button"
              className="dock-icon-btn pole-n-btn"
              onClick={() => actionsRef.current.addPole(1)}
              disabled={totalPoles >= MAX_POLES}
              title={totalPoles >= MAX_POLES ? `最多支持 ${MAX_POLES} 个磁极` : '添加一个 N+ 正磁极'}
            >
              <Plus size={13} />
              添加正极 N
            </button>

            <button
              type="button"
              className="dock-icon-btn pole-s-btn"
              onClick={() => actionsRef.current.addPole(-1)}
              disabled={totalPoles >= MAX_POLES}
              title={totalPoles >= MAX_POLES ? `最多支持 ${MAX_POLES} 个磁极` : '添加一个 S− 负磁极'}
            >
              <Minus size={13} />
              添加负极 S
            </button>
          </div>

          <div className="magnet-tool-actions">
            <button
              type="button"
              className={`dock-icon-btn ${showFieldLines ? 'lines-active' : ''}`}
              onClick={() => setShowFieldLines((v) => !v)}
              aria-pressed={showFieldLines}
            >
              {showFieldLines ? <Eye size={13} /> : <EyeOff size={13} />}
              切换磁力线显示
            </button>

            <button
              type="button"
              className="dock-icon-btn"
              onClick={() => actionsRef.current.resetPoles()}
            >
              <RotateCcw size={13} />
              重置磁极
            </button>
          </div>
        </div>

        <div
          className={`magnet-stage ${draggingPole ? 'dragging-pole' : hoveringPole ? 'hovering-pole' : ''}`}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          onPointerLeave={handleStagePointerLeave}
          onDoubleClick={handleStageDoubleClick}
        >
          <canvas ref={canvasRef} className="magnet-canvas" aria-hidden="true" />

          <div className="magnet-hud-top">
            <span className="magnet-chip">
              <Magnet size={12} color="#98a0ae" />
              <span className="magnet-pole-dot north" />
              <span>N+ {northCount}</span>
              <span className="magnet-chip-sep">/</span>
              <span className="magnet-pole-dot south" />
              <span>S− {southCount}</span>
              <span className="magnet-chip-sep">·</span>
              <span>{filingCount} 枚铁屑磁针</span>
            </span>

            <div className="magnet-telemetry-group">
              <div className="magnet-readout">
                <Compass size={12} color="#98a0ae" />
                <span className="magnet-readout-label">|B| FLUX</span>
                <span className="magnet-readout-val">{hudFluxMt.toFixed(1)} mT</span>
              </div>
              <div className="magnet-readout">
                <span className="magnet-readout-label">FIELD θ</span>
                <span className="magnet-readout-val">{hudAngleDeg}°</span>
              </div>
              <div className="magnet-readout">
                <span className="magnet-readout-label">BEAM</span>
                <span className="magnet-readout-val">{particleCount}</span>
              </div>
            </div>
          </div>

          <div className="magnet-hud-bottom">
            <span className="magnet-chip">
              <span className="magnet-legend">
                <span className="magnet-legend-item">
                  <span className="magnet-charge-dot pos" />
                  正电荷 (+q)
                </span>
                <span className="magnet-legend-item">
                  <span className="magnet-charge-dot neg" />
                  负电荷 (−q)
                </span>
              </span>
            </span>
            <span className="magnet-chip">
              拖拽磁极实时形变力线 · 双击画布任意位置注入带电粒子簇
            </span>
          </div>
        </div>

        <div className="magnet-hint-row">
          <span>玩法提示：拖拽 N+ / S− 磁极彼此靠近或构建四极子阵，观察铁屑磁针阻尼齐转与 RK2 偶极磁力线实时重构。</span>
          <span>点击「发射带电粒子束」或双击画布，正负电荷将在洛伦兹力作用下向相反方向发生回旋偏转。</span>
        </div>
      </div>
    </section>
  );
}
