import { useCallback, useEffect, useRef, useState } from 'react';
import { Bird, Fish, Magnet, RotateCcw, Sparkles, Wind } from 'lucide-react';
import './BoidsFlock.css';

type FlockStyle = 'koi' | 'swifts';
type PointerMode = 'attract' | 'repel';
type KoiVariant = 'kohaku' | 'vermilion' | 'sanke' | 'sumi';
type SwiftPaletteKey = 'cyan' | 'gold' | 'vermilion';

interface Boid {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  size: number;
  phase: number;
  koiVariant: KoiVariant;
  swiftColor: SwiftPaletteKey;
  trailX: number[];
  trailY: number[];
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  kind: PointerMode;
}

interface FoodCrumb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  radius: number;
}

interface ZenStone {
  nx: number;
  ny: number;
  rx: number;
  ry: number;
  rot: number;
  ringCount: number;
}

const BOID_COUNT = 135;
const TRAIL_LEN = 9;
const PERCEPTION_RADIUS = 56;
const PERCEPTION_SQ = PERCEPTION_RADIUS * PERCEPTION_RADIUS;
const SEPARATION_RADIUS = 23;
const SEPARATION_SQ = SEPARATION_RADIUS * SEPARATION_RADIUS;

const ZEN_STONES: ZenStone[] = [
  { nx: 0.23, ny: 0.34, rx: 34, ry: 25, rot: -0.32, ringCount: 5 },
  { nx: 0.77, ny: 0.67, rx: 42, ry: 29, rot: 0.42, ringCount: 6 },
];

const SWIFT_COLORS: Record<SwiftPaletteKey, { core: string; rgb: string }> = {
  cyan: { core: '#7dd3fc', rgb: '56, 189, 248' },
  gold: { core: '#fde68a', rgb: '245, 158, 11' },
  vermilion: { core: '#ff8a6b', rgb: '255, 91, 55' },
};

function createBoids(w: number, h: number): Boid[] {
  const boids: Boid[] = [];
  for (let i = 0; i < BOID_COUNT; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1.8 + Math.random() * 1.4;
    const x = 60 + Math.random() * Math.max(80, w - 120);
    const y = 60 + Math.random() * Math.max(80, h - 120);

    // Rich ecological sizing: ~26% hero koi, ~74% graceful smaller koi/fry
    const isHero = i % 4 === 0;
    const size = isHero ? 1.18 + Math.random() * 0.42 : 0.62 + Math.random() * 0.38;

    const rVar = Math.random();
    let koiVariant: KoiVariant = 'kohaku';
    if (rVar < 0.38) koiVariant = 'kohaku';
    else if (rVar < 0.68) koiVariant = 'vermilion';
    else if (rVar < 0.86) koiVariant = 'sanke';
    else koiVariant = 'sumi';

    const rSwift = Math.random();
    let swiftColor: SwiftPaletteKey = 'cyan';
    if (rSwift < 0.5) swiftColor = 'cyan';
    else if (rSwift < 0.8) swiftColor = 'gold';
    else swiftColor = 'vermilion';

    const trailX = new Array<number>(TRAIL_LEN).fill(x);
    const trailY = new Array<number>(TRAIL_LEN).fill(y);

    boids.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle,
      size,
      phase: Math.random() * Math.PI * 2,
      koiVariant,
      swiftColor,
      trailX,
      trailY,
    });
  }
  return boids;
}

function drawZenPondBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, time: number) {
  // Pale celadon-ivory architectural pond gradient
  const grad = ctx.createRadialGradient(w * 0.46, h * 0.44, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
  grad.addColorStop(0, '#f0f5ef');
  grad.addColorStop(0.58, '#e9efe9');
  grad.addColorStop(1, '#dce6de');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal karesansui raked sand/water texture lines
  ctx.save();
  ctx.strokeStyle = 'rgba(84, 108, 95, 0.052)';
  ctx.lineWidth = 1;
  const step = 18;
  for (let y = 14; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(
      w * 0.33,
      y + Math.sin(y * 0.04 + time * 0.25) * 3.5,
      w * 0.66,
      y - Math.cos(y * 0.035 + time * 0.22) * 3.5,
      w,
      y
    );
    ctx.stroke();
  }

  // Subtle concentric stone rings & serene zen river stones
  for (let i = 0; i < ZEN_STONES.length; i++) {
    const stone = ZEN_STONES[i];
    const sx = stone.nx * w;
    const sy = stone.ny * h;

    // Concentric raked water/sand rings radiating around stone
    for (let r = 1; r <= stone.ringCount; r++) {
      const expand = r * 20;
      const alpha = 0.145 - r * 0.018;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(stone.rot);
      ctx.beginPath();
      ctx.ellipse(0, 0, stone.rx + expand, stone.ry + expand * 0.86, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(74, 98, 86, ${Math.max(0.025, alpha).toFixed(3)})`;
      ctx.lineWidth = 1.05;
      ctx.stroke();
      ctx.restore();
    }

    // Soft underwater stone shadow
    ctx.save();
    ctx.translate(sx + 6, sy + 8);
    ctx.rotate(stone.rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, stone.rx * 1.03, stone.ry * 1.03, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(42, 60, 52, 0.11)';
    ctx.fill();
    ctx.restore();

    // Sculpted river stone body
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(stone.rot);
    const stoneGrad = ctx.createRadialGradient(-stone.rx * 0.25, -stone.ry * 0.28, 4, 0, 0, stone.rx * 1.15);
    stoneGrad.addColorStop(0, '#c3ccc4');
    stoneGrad.addColorStop(0.6, '#9ca89f');
    stoneGrad.addColorStop(1, '#79877e');
    ctx.beginPath();
    ctx.ellipse(0, 0, stone.rx, stone.ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = stoneGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 76, 68, 0.26)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Subtle celadon moss accent on stone shoulder
    ctx.beginPath();
    ctx.ellipse(-stone.rx * 0.24, -stone.ry * 0.18, stone.rx * 0.34, stone.ry * 0.24, -0.4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(116, 146, 118, 0.36)';
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

function drawKoiShape(
  ctx: CanvasRenderingContext2D,
  len: number,
  wid: number,
  wag: number,
  isShadow: boolean,
  variant: KoiVariant
) {
  const tailX = -len * 0.72;
  const tailTipX = -len * 1.24;
  const midTailY = wag * len * 0.22;
  const tipTailY = wag * len * 0.44;

  // Pectoral fins (soft translucent sweep)
  if (!isShadow) {
    ctx.fillStyle = variant === 'sumi' ? 'rgba(64, 76, 82, 0.32)' : 'rgba(255, 255, 255, 0.56)';
    ctx.beginPath();
    ctx.ellipse(len * 0.08, -wid * 0.95, len * 0.22, wid * 0.42, -0.58 + wag * 0.14, 0, Math.PI * 2);
    ctx.ellipse(len * 0.08, wid * 0.95, len * 0.22, wid * 0.42, 0.58 + wag * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Forked undulating caudal tail fin
  ctx.beginPath();
  ctx.moveTo(tailX, 0);
  ctx.quadraticCurveTo(tailX - len * 0.25, midTailY - wid * 0.55, tailTipX, tipTailY - wid * 0.72);
  ctx.quadraticCurveTo(tailX - len * 0.36, tipTailY * 0.85, tailTipX + len * 0.14, tipTailY);
  ctx.quadraticCurveTo(tailX - len * 0.36, tipTailY * 0.85, tailTipX, tipTailY + wid * 0.72);
  ctx.quadraticCurveTo(tailX - len * 0.25, midTailY + wid * 0.55, tailX, 0);
  ctx.closePath();

  if (isShadow) {
    ctx.fillStyle = 'rgba(42, 62, 54, 0.13)';
  } else if (variant === 'vermilion') {
    ctx.fillStyle = 'rgba(240, 114, 82, 0.72)';
  } else if (variant === 'sumi') {
    ctx.fillStyle = 'rgba(46, 56, 62, 0.74)';
  } else {
    ctx.fillStyle = 'rgba(250, 248, 244, 0.82)';
  }
  ctx.fill();

  // Streamlined undulating body path
  ctx.beginPath();
  ctx.moveTo(len * 0.56, 0);
  ctx.bezierCurveTo(len * 0.42, -wid, -len * 0.15, -wid * 0.92 + midTailY * 0.25, tailX, midTailY * 0.45);
  ctx.bezierCurveTo(-len * 0.15, wid * 0.92 + midTailY * 0.25, len * 0.42, wid, len * 0.56, 0);
  ctx.closePath();

  if (isShadow) {
    ctx.fillStyle = 'rgba(38, 56, 48, 0.145)';
    ctx.fill();
    return;
  }

  if (variant === 'kohaku' || variant === 'sanke') {
    ctx.fillStyle = '#faf9f5';
  } else if (variant === 'vermilion') {
    ctx.fillStyle = '#e54d30';
  } else {
    ctx.fillStyle = '#252c31';
  }
  ctx.fill();

  // Crisp koi dorsal markings (Kohaku vermilion patches, Sanke sumi ink accents, Sumi silver sheen)
  if (variant === 'kohaku') {
    ctx.fillStyle = '#e3482b';
    ctx.beginPath();
    ctx.ellipse(len * 0.22, -wid * 0.08, len * 0.18, wid * 0.54, 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-len * 0.22, wid * 0.08 + midTailY * 0.14, len * 0.16, wid * 0.42, -0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 'sanke') {
    ctx.fillStyle = '#e3482b';
    ctx.beginPath();
    ctx.ellipse(len * 0.16, 0, len * 0.19, wid * 0.56, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#20262b';
    ctx.beginPath();
    ctx.ellipse(-len * 0.18, -wid * 0.16 + midTailY * 0.12, len * 0.12, wid * 0.34, -0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 'vermilion') {
    ctx.fillStyle = 'rgba(255, 214, 170, 0.45)';
    ctx.beginPath();
    ctx.ellipse(len * 0.12, 0, len * 0.22, wid * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(220, 228, 224, 0.32)';
    ctx.beginPath();
    ctx.ellipse(len * 0.14, 0, len * 0.16, wid * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle dorsal ridge highlight
  ctx.strokeStyle = variant === 'sumi' ? 'rgba(255, 255, 255, 0.16)' : 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = Math.max(0.6, wid * 0.24);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(len * 0.3, 0);
  ctx.quadraticCurveTo(-len * 0.1, midTailY * 0.18, tailX * 0.72, midTailY * 0.35);
  ctx.stroke();
}

export function BoidsFlock() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [style, setStyle] = useState<FlockStyle>('koi');
  const [pointerMode, setPointerMode] = useState<PointerMode>('attract');
  const [sepWeight, setSepWeight] = useState<number>(1.5);
  const [aliWeight, setAliWeight] = useState<number>(1.2);
  const [cohWeight, setCohWeight] = useState<number>(1.0);
  const [rippleCount, setRippleCount] = useState<number>(0);

  const simRef = useRef({
    inView: true,
    style: 'koi' as FlockStyle,
    pointerMode: 'attract' as PointerMode,
    sepWeight: 1.5,
    aliWeight: 1.2,
    cohWeight: 1.0,
    width: 960,
    height: 540,
    boids: [] as Boid[],
    ripples: [] as Ripple[],
    crumbs: [] as FoodCrumb[],
    pointerInside: false,
    pointerDown: false,
    mx: 0,
    my: 0,
  });

  simRef.current.style = style;
  simRef.current.pointerMode = pointerMode;
  simRef.current.sepWeight = sepWeight;
  simRef.current.aliWeight = aliWeight;
  simRef.current.cohWeight = cohWeight;

  const respawnFlock = useCallback(() => {
    const sim = simRef.current;
    sim.boids = createBoids(sim.width, sim.height);
    sim.crumbs = [];
    sim.ripples = [
      {
        x: sim.width * 0.5,
        y: sim.height * 0.5,
        radius: 12,
        maxRadius: Math.min(sim.width, sim.height) * 0.42,
        alpha: 0.7,
        kind: 'attract',
      },
    ];
  }, []);

  // Auto-pause when offscreen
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

  // Main HiDPI 60fps Boids Simulation & Dual-Theme Renderer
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
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sim.width = w;
      sim.height = h;
      if (!initialized) {
        initialized = true;
        sim.boids = createBoids(w, h);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;

    const frame = (now: number) => {
      if (sim.inView) {
        const w = sim.width;
        const h = sim.height;
        const t = now * 0.001;
        const boids = sim.boids;
        const n = boids.length;
        const isKoi = sim.style === 'koi';

        const maxSpeed = isKoi ? 2.65 : 4.25;
        const minSpeed = isKoi ? 1.05 : 1.75;
        const maxForce = isKoi ? 0.072 : 0.115;

        // 1. Update food crumbs in Koi attract mode
        for (let i = sim.crumbs.length - 1; i >= 0; i--) {
          const crumb = sim.crumbs[i];
          crumb.x += crumb.vx;
          crumb.y += crumb.vy;
          crumb.vx *= 0.96;
          crumb.vy *= 0.96;
          crumb.life -= 0.0042;
          if (crumb.life <= 0) {
            sim.crumbs.splice(i, 1);
          }
        }

        // 2. Craig Reynolds Boids Physics (Separation + Alignment + Cohesion)
        const margin = 58;
        const turnMarginForce = isKoi ? 0.14 : 0.22;

        for (let i = 0; i < n; i++) {
          const b = boids[i];
          let sepX = 0;
          let sepY = 0;
          let sepCount = 0;

          let aliX = 0;
          let aliY = 0;
          let cohX = 0;
          let cohY = 0;
          let neighborCount = 0;

          for (let j = 0; j < n; j++) {
            if (i === j) continue;
            const other = boids[j];
            const dx = b.x - other.x;
            const dy = b.y - other.y;
            const dSq = dx * dx + dy * dy;

            if (dSq > 0.0001 && dSq < PERCEPTION_SQ) {
              aliX += other.vx;
              aliY += other.vy;
              cohX += other.x;
              cohY += other.y;
              neighborCount++;

              if (dSq < SEPARATION_SQ) {
                const invD = 1 / Math.sqrt(dSq);
                sepX += dx * invD * invD;
                sepY += dy * invD * invD;
                sepCount++;
              }
            }
          }

          let ax = 0;
          let ay = 0;

          if (sepCount > 0 && sim.sepWeight > 0) {
            const len = Math.hypot(sepX, sepY) || 1;
            const desiredX = (sepX / len) * maxSpeed;
            const desiredY = (sepY / len) * maxSpeed;
            ax += (desiredX - b.vx) * 0.048 * sim.sepWeight;
            ay += (desiredY - b.vy) * 0.048 * sim.sepWeight;
          }

          if (neighborCount > 0) {
            if (sim.aliWeight > 0) {
              aliX /= neighborCount;
              aliY /= neighborCount;
              const len = Math.hypot(aliX, aliY) || 1;
              const desiredX = (aliX / len) * maxSpeed;
              const desiredY = (aliY / len) * maxSpeed;
              ax += (desiredX - b.vx) * 0.036 * sim.aliWeight;
              ay += (desiredY - b.vy) * 0.036 * sim.aliWeight;
            }

            if (sim.cohWeight > 0) {
              cohX = cohX / neighborCount - b.x;
              cohY = cohY / neighborCount - b.y;
              const len = Math.hypot(cohX, cohY) || 1;
              const desiredX = (cohX / len) * maxSpeed;
              const desiredY = (cohY / len) * maxSpeed;
              ax += (desiredX - b.vx) * 0.024 * sim.cohWeight;
              ay += (desiredY - b.vy) * 0.024 * sim.cohWeight;
            }
          }

          // Pointer interaction: Attract (feed / gather) or Repel (scatter)
          if (sim.pointerInside) {
            const dx = sim.mx - b.x;
            const dy = sim.my - b.y;
            const dSq = dx * dx + dy * dy;
            const radius = sim.pointerMode === 'attract' ? 210 : 155;
            if (dSq > 16 && dSq < radius * radius) {
              const dist = Math.sqrt(dSq);
              const strength = 1 - dist / radius;
              const boost = sim.pointerDown ? 1.65 : 1.0;
              if (sim.pointerMode === 'attract') {
                ax += (dx / dist) * (0.15 * strength * boost);
                ay += (dy / dist) * (0.15 * strength * boost);
              } else {
                ax -= (dx / dist) * (0.38 * strength * boost);
                ay -= (dy / dist) * (0.38 * strength * boost);
              }
            }
          }

          // Koi gently seek active food crumbs dropped by clicking
          if (isKoi && sim.crumbs.length > 0 && sim.pointerMode === 'attract') {
            let bestDistSq = 180 * 180;
            let bestDx = 0;
            let bestDy = 0;
            let foundIdx = -1;
            for (let c = 0; c < sim.crumbs.length; c++) {
              const cr = sim.crumbs[c];
              const cdx = cr.x - b.x;
              const cdy = cr.y - b.y;
              const cdSq = cdx * cdx + cdy * cdy;
              if (cdSq < bestDistSq) {
                bestDistSq = cdSq;
                bestDx = cdx;
                bestDy = cdy;
                foundIdx = c;
              }
            }
            if (foundIdx !== -1) {
              const dist = Math.sqrt(bestDistSq) || 1;
              ax += (bestDx / dist) * 0.11;
              ay += (bestDy / dist) * 0.11;
              if (dist < 10) {
                sim.crumbs[foundIdx].life -= 0.09;
              }
            }
          }

          // Gentle obstacle avoidance around Zen stones in Koi Pond mode
          if (isKoi) {
            for (let s = 0; s < ZEN_STONES.length; s++) {
              const stone = ZEN_STONES[s];
              const sx = stone.nx * w;
              const sy = stone.ny * h;
              const avoidR = Math.max(stone.rx, stone.ry) + 28;
              const dx = b.x - sx;
              const dy = b.y - sy;
              const dSq = dx * dx + dy * dy;
              if (dSq > 0.01 && dSq < avoidR * avoidR) {
                const dist = Math.sqrt(dSq);
                const push = (1 - dist / avoidR) * 0.28;
                ax += (dx / dist) * push;
                ay += (dy / dist) * push;
              }
            }
          }

          // Soft smooth edge boundary turning
          if (b.x < margin) ax += ((margin - b.x) / margin) * turnMarginForce;
          else if (b.x > w - margin) ax -= ((b.x - (w - margin)) / margin) * turnMarginForce;
          if (b.y < margin) ay += ((margin - b.y) / margin) * turnMarginForce;
          else if (b.y > h - margin) ay -= ((b.y - (h - margin)) / margin) * turnMarginForce;

          // Clamp steering acceleration
          const accMag = Math.hypot(ax, ay);
          if (accMag > maxForce * 3.2) {
            const scale = (maxForce * 3.2) / accMag;
            ax *= scale;
            ay *= scale;
          }

          b.vx += ax;
          b.vy += ay;

          // Speed clamping
          const speed = Math.hypot(b.vx, b.vy) || 0.001;
          if (speed > maxSpeed) {
            b.vx = (b.vx / speed) * maxSpeed;
            b.vy = (b.vy / speed) * maxSpeed;
          } else if (speed < minSpeed) {
            b.vx = (b.vx / speed) * minSpeed;
            b.vy = (b.vy / speed) * minSpeed;
          }

          b.x += b.vx;
          b.y += b.vy;

          // Hard safety clamp
          if (b.x < 8) {
            b.x = 8;
            b.vx = Math.abs(b.vx);
          } else if (b.x > w - 8) {
            b.x = w - 8;
            b.vx = -Math.abs(b.vx);
          }
          if (b.y < 8) {
            b.y = 8;
            b.vy = Math.abs(b.vy);
          } else if (b.y > h - 8) {
            b.y = h - 8;
            b.vy = -Math.abs(b.vy);
          }

          const targetAngle = Math.atan2(b.vy, b.vx);
          let angleDiff = targetAngle - b.angle;
          while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
          while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
          b.angle += angleDiff * 0.24;

          // Tail undulation phase advances proportionally to swim speed
          b.phase += 0.14 + speed * 0.085;

          // Shift trail history
          for (let k = TRAIL_LEN - 1; k > 0; k--) {
            b.trailX[k] = b.trailX[k - 1];
            b.trailY[k] = b.trailY[k - 1];
          }
          b.trailX[0] = b.x;
          b.trailY[0] = b.y;
        }

        // --- RENDERING ---
        if (isKoi) {
          drawZenPondBackdrop(ctx, w, h, t);

          // Draw subtle koi shadows first so they sit beneath every fish on the pond bed
          for (let i = 0; i < n; i++) {
            const b = boids[i];
            const len = 14.5 * b.size;
            const wid = 3.55 * b.size;
            const wag = Math.sin(b.phase);
            ctx.save();
            ctx.translate(b.x + 5.5 * b.size, b.y + 7.5 * b.size);
            ctx.rotate(b.angle);
            drawKoiShape(ctx, len, wid, wag, true, b.koiVariant);
            ctx.restore();
          }

          // Draw swimming Koi bodies with undulating tails
          for (let i = 0; i < n; i++) {
            const b = boids[i];
            const len = 14.5 * b.size;
            const wid = 3.55 * b.size;
            const wag = Math.sin(b.phase);
            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.rotate(b.angle);
            drawKoiShape(ctx, len, wid, wag, false, b.koiVariant);
            ctx.restore();
          }

          // Floating koi food crumbs
          for (let i = 0; i < sim.crumbs.length; i++) {
            const cr = sim.crumbs[i];
            ctx.beginPath();
            ctx.arc(cr.x, cr.y, cr.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(180, 128, 56, ${Math.min(0.92, cr.life).toFixed(2)})`;
            ctx.fill();
            ctx.strokeStyle = `rgba(255, 250, 236, ${(cr.life * 0.65).toFixed(2)})`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }

          // Expanding concentric water ripples
          for (let i = sim.ripples.length - 1; i >= 0; i--) {
            const rp = sim.ripples[i];
            rp.radius += 2.15;
            rp.alpha *= 0.968;
            if (rp.alpha < 0.02 || rp.radius > rp.maxRadius) {
              sim.ripples.splice(i, 1);
              continue;
            }
            const ringColor = rp.kind === 'repel' ? '210, 74, 48' : '64, 96, 84';
            for (let k = 0; k < 3; k++) {
              const r = rp.radius - k * 14;
              if (r <= 2) continue;
              const ringAlpha = rp.alpha * (1 - k * 0.28);
              ctx.beginPath();
              ctx.arc(rp.x, rp.y, r, 0, Math.PI * 2);
              ctx.strokeStyle = `rgba(${ringColor}, ${(ringAlpha * 0.52).toFixed(3)})`;
              ctx.lineWidth = k === 0 ? 1.4 : 0.9;
              ctx.stroke();
            }
          }

          // Tactile Zen pointer indicator
          if (sim.pointerInside) {
            ctx.save();
            ctx.beginPath();
            ctx.arc(sim.mx, sim.my, sim.pointerMode === 'attract' ? 22 : 34, 0, Math.PI * 2);
            ctx.strokeStyle =
              sim.pointerMode === 'attract'
                ? 'rgba(54, 108, 86, 0.36)'
                : 'rgba(216, 72, 46, 0.45)';
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
          }
        } else {
          // --- NIGHT SWIFTS STYLE (Obsidian Night Sky + Luminous Trails) ---
          const sky = ctx.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
          sky.addColorStop(0, '#0d1424');
          sky.addColorStop(0.62, '#060911');
          sky.addColorStop(1, '#030509');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, w, h);

          // Subtle architectural night-sky drafting hairlines
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.026)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          for (let x = (w * 0.5) % 64; x < w; x += 64) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, h);
          }
          for (let y = (h * 0.5) % 64; y < h; y += 64) {
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
          }
          ctx.stroke();

          // Luminous silky motion trails
          ctx.lineCap = 'round';
          for (let i = 0; i < n; i++) {
            const b = boids[i];
            const palette = SWIFT_COLORS[b.swiftColor];
            for (let k = 0; k < TRAIL_LEN - 1; k++) {
              const frac = 1 - k / (TRAIL_LEN - 1);
              ctx.strokeStyle = `rgba(${palette.rgb}, ${(frac * 0.38).toFixed(3)})`;
              ctx.lineWidth = Math.max(0.6, frac * 2.1 * b.size);
              ctx.beginPath();
              ctx.moveTo(b.trailX[k], b.trailY[k]);
              ctx.lineTo(b.trailX[k + 1], b.trailY[k + 1]);
              ctx.stroke();
            }
          }

          // Aerodynamic luminous swift arrowheads
          for (let i = 0; i < n; i++) {
            const b = boids[i];
            const palette = SWIFT_COLORS[b.swiftColor];
            const s = 5.6 * (0.72 + b.size * 0.42);
            ctx.save();
            ctx.translate(b.x, b.y);
            ctx.rotate(b.angle);
            ctx.beginPath();
            ctx.moveTo(s * 1.45, 0);
            ctx.lineTo(-s * 0.95, -s * 0.68);
            ctx.lineTo(-s * 0.45, 0);
            ctx.lineTo(-s * 0.95, s * 0.68);
            ctx.closePath();
            ctx.fillStyle = palette.core;
            ctx.fill();
            ctx.restore();
          }

          // Expanding luminous energy rings
          for (let i = sim.ripples.length - 1; i >= 0; i--) {
            const rp = sim.ripples[i];
            rp.radius += 3.2;
            rp.alpha *= 0.955;
            if (rp.alpha < 0.02 || rp.radius > rp.maxRadius) {
              sim.ripples.splice(i, 1);
              continue;
            }
            const rgb = rp.kind === 'repel' ? '255, 91, 55' : '56, 189, 248';
            ctx.save();
            ctx.beginPath();
            ctx.arc(rp.x, rp.y, rp.radius, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${rgb}, ${(rp.alpha * 0.72).toFixed(3)})`;
            ctx.lineWidth = 1.8;
            ctx.shadowColor = `rgba(${rgb}, 0.8)`;
            ctx.shadowBlur = 12;
            ctx.stroke();

            if (rp.radius > 18) {
              ctx.beginPath();
              ctx.arc(rp.x, rp.y, rp.radius - 16, 0, Math.PI * 2);
              ctx.strokeStyle = `rgba(${rgb}, ${(rp.alpha * 0.34).toFixed(3)})`;
              ctx.lineWidth = 1;
              ctx.stroke();
            }
            ctx.restore();
          }

          // Luminous pointer beacon in Night Swifts mode
          if (sim.pointerInside) {
            const rgb = sim.pointerMode === 'attract' ? '56, 189, 248' : '255, 91, 55';
            const beaconGrad = ctx.createRadialGradient(sim.mx, sim.my, 2, sim.mx, sim.my, 46);
            beaconGrad.addColorStop(0, `rgba(${rgb}, 0.28)`);
            beaconGrad.addColorStop(1, `rgba(${rgb}, 0)`);
            ctx.fillStyle = beaconGrad;
            ctx.beginPath();
            ctx.arc(sim.mx, sim.my, 46, 0, Math.PI * 2);
            ctx.fill();

            ctx.save();
            ctx.beginPath();
            ctx.arc(sim.mx, sim.my, sim.pointerMode === 'attract' ? 20 : 32, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(${rgb}, 0.65)`;
            ctx.setLineDash([5, 5]);
            ctx.lineWidth = 1.25;
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const spawnClickEffect = (x: number, y: number) => {
    const sim = simRef.current;
    sim.ripples.push({
      x,
      y,
      radius: 8,
      maxRadius: Math.min(sim.width, sim.height) * 0.42,
      alpha: 0.9,
      kind: sim.pointerMode,
    });
    if (sim.ripples.length > 14) sim.ripples.shift();
    setRippleCount((c) => c + 1);

    // Drop floating fish food crumbs in Koi Pond attract mode
    if (sim.style === 'koi' && sim.pointerMode === 'attract') {
      for (let i = 0; i < 6; i++) {
        const ang = Math.random() * Math.PI * 2;
        const spd = 0.4 + Math.random() * 1.1;
        sim.crumbs.push({
          x: x + Math.cos(ang) * (2 + Math.random() * 6),
          y: y + Math.sin(ang) * (2 + Math.random() * 6),
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 1.15 + Math.random() * 0.45,
          radius: 1.8 + Math.random() * 1.5,
        });
      }
      if (sim.crumbs.length > 36) sim.crumbs.splice(0, sim.crumbs.length - 36);
    }

    // Immediate kinetic impulse on nearby boids on click
    const impulseRadius = sim.pointerMode === 'repel' ? 190 : 210;
    const impSq = impulseRadius * impulseRadius;
    for (let i = 0; i < sim.boids.length; i++) {
      const b = sim.boids[i];
      const dx = b.x - x;
      const dy = b.y - y;
      const dSq = dx * dx + dy * dy;
      if (dSq > 1 && dSq < impSq) {
        const dist = Math.sqrt(dSq);
        const factor = 1 - dist / impulseRadius;
        if (sim.pointerMode === 'repel') {
          b.vx += (dx / dist) * factor * 3.1;
          b.vy += (dy / dist) * factor * 3.1;
        } else {
          b.vx -= (dx / dist) * factor * 1.15;
          b.vy -= (dy / dist) * factor * 1.15;
        }
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sim = simRef.current;
    sim.mx = x;
    sim.my = y;
    sim.pointerInside = true;
    sim.pointerDown = true;
    spawnClickEffect(x, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sim = simRef.current;
    sim.mx = e.clientX - rect.left;
    sim.my = e.clientY - rect.top;
    sim.pointerInside = true;
  };

  const handlePointerUp = () => {
    simRef.current.pointerDown = false;
  };

  const handlePointerLeave = () => {
    simRef.current.pointerInside = false;
    simRef.current.pointerDown = false;
  };

  return (
    <section ref={sectionRef} id="boids" className="boids-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 22 / Craig Reynolds 群体智能 · EMERGENT BOIDS FLOCKING</div>
            <h2 className="specimen-title">
              枯山水锦鲤与群鸟算法 <span className="serif-italic">Boids Flocking</span>
            </h2>
          </div>
          <p className="specimen-desc">
            220 个自主智能体仅遵循「分离 · 对齐 · 凝聚」三条局部规则，却能自发涌现出栩栩如生的生物集群律动：在浅色枯山水锦鲤池与暗夜流光星群之间一键切换。
          </p>
        </div>

        <div className="boids-toolbar">
          <div className="boids-pill-row">
            <div className="mode-pills" role="tablist" aria-label="视觉风格切换">
              <button
                type="button"
                role="tab"
                aria-selected={style === 'koi'}
                className={`mode-pill ${style === 'koi' ? 'active' : ''}`}
                onClick={() => setStyle('koi')}
              >
                <span className="boids-swatch boids-swatch-koi" aria-hidden="true" />
                <Fish size={12} />
                枯山水锦鲤池
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={style === 'swifts'}
                className={`mode-pill ${style === 'swifts' ? 'active' : ''}`}
                onClick={() => setStyle('swifts')}
              >
                <span className="boids-swatch boids-swatch-swifts" aria-hidden="true" />
                <Bird size={12} />
                暗夜星群飞鸟
              </button>
            </div>

            <div className="mode-pills" role="tablist" aria-label="光标交互模式">
              <button
                type="button"
                role="tab"
                aria-selected={pointerMode === 'attract'}
                className={`mode-pill ${pointerMode === 'attract' ? 'active' : ''}`}
                onClick={() => setPointerMode('attract')}
                title="投放鱼食 / 吸引聚集"
              >
                <Magnet size={12} />
                吸引聚集
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pointerMode === 'repel'}
                className={`mode-pill ${pointerMode === 'repel' ? 'repel-active' : ''}`}
                onClick={() => setPointerMode('repel')}
              >
                <Wind size={12} />
                惊扰驱散
              </button>
            </div>
          </div>

          <button type="button" className="dock-icon-btn" onClick={respawnFlock}>
            <RotateCcw size={13} />
            重撒群体
          </button>
        </div>

        <div
          className={`boids-stage style-${style}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
        >
          <canvas ref={canvasRef} className="boids-canvas" aria-hidden="true" />

          <div className="boids-hud-top">
            <span className="boids-chip">
              <span className={`boids-chip-dot ${pointerMode}`} />
              {style === 'koi'
                ? pointerMode === 'attract'
                  ? '枯山水锦鲤池 · 点击水面投放鱼食并荡开涟漪'
                  : '枯山水锦鲤池 · 划过或点击水面惊扰鱼群四散'
                : pointerMode === 'attract'
                  ? '暗夜流光星群 · 光标牵引星群聚拢，点击释放引力环'
                  : '暗夜流光星群 · 划过或点击释放朱红脉冲驱散星群'}
            </span>

            <span className="boids-chip">
              <Sparkles size={12} color={style === 'koi' ? '#d94c30' : '#38bdf8'} />
              {BOID_COUNT} BOIDS · 涟漪触发 {rippleCount} 次
            </span>
          </div>

          <div className="boids-zen-seal" aria-hidden="true">
            鯉
          </div>

          <div className="boids-hud-bottom">
            <span className="boids-chip">
              {style === 'koi'
                ? 'ZEN KOI POND · SINE-WAVE TAIL KINEMATICS · KARESANSUI RINGS'
                : 'NIGHT SWIFTS · LUMINOUS MOTION TRAILS · 60FPS EMERGENCE'}
            </span>
            <span className="boids-chip">
              SEP {sepWeight.toFixed(1)} · ALI {aliWeight.toFixed(1)} · COH {cohWeight.toFixed(1)}
            </span>
          </div>
        </div>

        <div className="boids-controls-bar">
          <div className="boids-sliders">
            <label className="slider-field">
              <span>分离权重</span>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={sepWeight}
                onChange={(e) => setSepWeight(Number(e.target.value))}
                aria-label="分离权重"
              />
              <span className="boids-slider-val">{sepWeight.toFixed(1)}</span>
            </label>

            <label className="slider-field">
              <span>对齐权重</span>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={aliWeight}
                onChange={(e) => setAliWeight(Number(e.target.value))}
                aria-label="对齐权重"
              />
              <span className="boids-slider-val">{aliWeight.toFixed(1)}</span>
            </label>

            <label className="slider-field">
              <span>凝聚权重</span>
              <input
                type="range"
                min={0}
                max={3}
                step={0.1}
                value={cohWeight}
                onChange={(e) => setCohWeight(Number(e.target.value))}
                aria-label="凝聚权重"
              />
              <span className="boids-slider-val">{cohWeight.toFixed(1)}</span>
            </label>
          </div>

          <div className="boids-meta">
            <span>感知半径 {PERCEPTION_RADIUS}px · 避碰半径 {SEPARATION_RADIUS}px</span>
          </div>
        </div>

        <div className="boids-hint-row">
          <span>玩法建议：把「对齐权重」拉满并调低「凝聚权重」可观察整齐列队巡游；拉高「凝聚权重」则形成漩涡鱼球！</span>
          <span>点击画布任意位置都会激起同心水波涟漪（或暗夜能量环），当前模式：{pointerMode === 'attract' ? '投放鱼食 / 吸引聚集' : '惊扰驱散'}。</span>
        </div>
      </div>
    </section>
  );
}
