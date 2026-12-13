import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Orbit,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
  Zap,
} from 'lucide-react';
import './GravityWordDrop.css';

interface LetterBody {
  id: number;
  char: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  angle: number;
  omega: number;
  mass: number;
  shape: 'circle' | 'squircle' | 'pill';
  bg: string;
  border: string;
  ink: string;
  accent: string;
  isCJK: boolean;
  hitFlash: number;
}

interface ImpactSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface ShockRing {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  color: string;
}

interface PaletteEntry {
  bg: string;
  border: string;
  ink: string;
  accent: string;
}

const TOKEN_PALETTES: PaletteEntry[] = [
  { bg: '#ff5b37', border: '#ff8a6d', ink: '#08090c', accent: '#ff5b37' },
  { bg: '#f4f5f7', border: '#ffffff', ink: '#08090c', accent: '#f4f5f7' },
  { bg: '#151922', border: 'rgba(255, 255, 255, 0.28)', ink: '#f4f5f7', accent: '#38bdf8' },
  { bg: '#f59e0b', border: '#fcd34d', ink: '#08090c', accent: '#f59e0b' },
  { bg: '#111620', border: 'rgba(56, 189, 248, 0.52)', ink: '#38bdf8', accent: '#38bdf8' },
  { bg: '#181414', border: 'rgba(255, 91, 55, 0.55)', ink: '#ff7a59', accent: '#ff5b37' },
  { bg: '#10b981', border: '#6ee7b7', ink: '#07120e', accent: '#10b981' },
];

const INITIAL_CHARS: string[] = ['M', 'O', 'T', 'I', 'O', 'N', '动', '效', '实', '验', '室'];
const PRESET_DROPS: { label: string; text: string }[] = [
  { label: '物理重力', text: '物理重力' },
  { label: 'GRAVITY', text: 'GRAVITY' },
  { label: '星光动效', text: '星光动效' },
  { label: '120 FPS', text: '120FPS' },
];

const MAX_BODIES = 52;
const GRAVITY_ACCEL = 1080;

function isCJKChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return code >= 0x4e00 && code <= 0x9fff;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.min(radius, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function GravityWordDrop() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [inputText, setInputText] = useState<string>('HELLO 动效');
  const [zeroG, setZeroG] = useState<boolean>(false);
  const [bodyCount, setBodyCount] = useState<number>(INITIAL_CHARS.length);
  const [kineticEnergy, setKineticEnergy] = useState<number>(0);
  const [quakePulse, setQuakePulse] = useState<boolean>(false);

  const inViewRef = useRef<boolean>(true);
  const zeroGRef = useRef<boolean>(false);
  const bodiesRef = useRef<LetterBody[]>([]);
  const sparksRef = useRef<ImpactSpark[]>([]);
  const ringsRef = useRef<ShockRing[]>([]);
  const nextIdRef = useRef<number>(1);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 960, h: 480 });
  const shakeRef = useRef<{ mag: number; time: number }>({ mag: 0, time: 0 });
  const dragRef = useRef<{
    bodyId: number | null;
    pointerId: number | null;
    px: number;
    py: number;
    offsetX: number;
    offsetY: number;
    vx: number;
    vy: number;
    lastTime: number;
  }>({
    bodyId: null,
    pointerId: null,
    px: 0,
    py: 0,
    offsetX: 0,
    offsetY: 0,
    vx: 0,
    vy: 0,
    lastTime: 0,
  });

  useEffect(() => {
    zeroGRef.current = zeroG;
  }, [zeroG]);

  const emitSparks = useCallback((x: number, y: number, color: string, count: number, speed = 170) => {
    const sparks = sparksRef.current;
    for (let i = 0; i < count; i += 1) {
      if (sparks.length > 140) sparks.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      sparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.28,
        color,
        size: 1.8 + Math.random() * 2.2,
      });
    }
  }, []);

  const spawnChars = useCallback(
    (chars: string[], staggered = true) => {
      const clean = chars.filter((c) => c.trim().length > 0);
      if (clean.length === 0) return;

      const { w } = sizeRef.current;
      const safeW = Math.max(320, w);
      const bodies = bodiesRef.current;
      const count = clean.length;
      const spreadW = Math.min(safeW - 120, Math.max(180, count * 66));
      const startX = (safeW - spreadW) * 0.5;

      clean.forEach((ch, idx) => {
        const id = nextIdRef.current++;
        const palette = TOKEN_PALETTES[(id - 1) % TOKEN_PALETTES.length];
        const cjk = isCJKChar(ch);
        const baseR = safeW < 560 ? (cjk ? 27 : 25) : cjk ? 35 : 32;
        const r = baseR + ((id * 7) % 7) - 3;
        const shapes: LetterBody['shape'][] = ['circle', 'squircle', 'pill'];
        const shape = shapes[id % shapes.length];
        const ratio = count === 1 ? 0.5 : idx / (count - 1);
        const jitterX = (Math.random() - 0.5) * 28;
        const x = Math.min(safeW - r - 12, Math.max(r + 12, startX + ratio * spreadW + jitterX));
        const y = staggered ? -r - 20 - idx * 34 : -r - 18 - Math.random() * 64;

        bodies.push({
          id,
          char: ch,
          x,
          y,
          vx: (Math.random() - 0.5) * 140,
          vy: zeroGRef.current ? 80 + Math.random() * 110 : 40 + Math.random() * 90,
          r,
          angle: (Math.random() - 0.5) * 0.5,
          omega: (Math.random() - 0.5) * 2.6,
          mass: r * r * 0.01,
          shape,
          bg: palette.bg,
          border: palette.border,
          ink: palette.ink,
          accent: palette.accent,
          isCJK: cjk,
          hitFlash: 0,
        });
      });

      while (bodies.length > MAX_BODIES) {
        bodies.shift();
      }
      setBodyCount(bodies.length);
    },
    []
  );

  // IntersectionObserver to pause simulation offscreen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
    };
  }, []);

  // Main HiDPI Canvas 2D + Physics Engine Loop
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const updateSize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(360, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sizeRef.current = { w, h };
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Keep existing bodies cleanly within resized bounds
      for (const b of bodiesRef.current) {
        if (b.x > w - b.r) b.x = w - b.r;
        if (b.x < b.r) b.x = b.r;
        if (b.y > h - b.r - 12) b.y = h - b.r - 12;
      }
    };

    updateSize();

    // Drop initial hero tokens on first mount
    if (bodiesRef.current.length === 0) {
      spawnChars(INITIAL_CHARS, true);
    }

    const ro = new ResizeObserver(updateSize);
    ro.observe(stage);

    let rafId = 0;
    let lastNow = performance.now();
    let hudFrames = 0;

    const stepPhysics = (dt: number) => {
      const { w, h } = sizeRef.current;
      const floorY = h - 14;
      const ceilingY = 14;
      const bodies = bodiesRef.current;
      const drag = dragRef.current;
      const isZeroG = zeroGRef.current;

      const subSteps = 3;
      const subDt = dt / subSteps;

      for (let s = 0; s < subSteps; s += 1) {
        // 1. Integrate forces & velocity
        for (let i = 0; i < bodies.length; i += 1) {
          const b = bodies[i];
          if (b.hitFlash > 0) {
            b.hitFlash = Math.max(0, b.hitFlash - subDt * 3.8);
          }

          if (drag.bodyId === b.id) {
            const targetX = drag.px - drag.offsetX;
            const targetY = drag.py - drag.offsetY;
            const springK = 36;
            b.vx = (targetX - b.x) * springK;
            b.vy = (targetY - b.y) * springK;
            b.x += b.vx * subDt;
            b.y += b.vy * subDt;
            b.omega *= 0.88;
            b.angle += b.omega * subDt;
            continue;
          }

          if (isZeroG) {
            // Subtle floating drift in zero gravity
            b.vx *= Math.pow(0.996, subDt * 60);
            b.vy *= Math.pow(0.996, subDt * 60);
            b.omega *= Math.pow(0.994, subDt * 60);
          } else {
            b.vy += GRAVITY_ACCEL * subDt;
            b.vx *= Math.pow(0.997, subDt * 60);
            b.vy *= Math.pow(0.999, subDt * 60);
            b.omega *= Math.pow(0.99, subDt * 60);
          }

          b.x += b.vx * subDt;
          b.y += b.vy * subDt;
          b.angle += b.omega * subDt;

          // Wall & floor collisions
          const restitution = isZeroG ? 0.86 : 0.56;

          if (b.x - b.r < 12) {
            b.x = 12 + b.r;
            if (b.vx < 0) {
              const impact = Math.abs(b.vx);
              b.vx = -b.vx * restitution;
              b.omega += (b.vy / Math.max(20, b.r)) * 0.14;
              if (impact > 210 && s === 0) {
                b.hitFlash = 0.7;
                emitSparks(12, b.y, b.accent, 4, 120);
              }
            }
          } else if (b.x + b.r > w - 12) {
            b.x = w - 12 - b.r;
            if (b.vx > 0) {
              const impact = Math.abs(b.vx);
              b.vx = -b.vx * restitution;
              b.omega -= (b.vy / Math.max(20, b.r)) * 0.14;
              if (impact > 210 && s === 0) {
                b.hitFlash = 0.7;
                emitSparks(w - 12, b.y, b.accent, 4, 120);
              }
            }
          }

          if (b.y + b.r > floorY) {
            b.y = floorY - b.r;
            if (b.vy > 0) {
              const impact = Math.abs(b.vy);
              b.vy = impact < 55 && !isZeroG ? 0 : -b.vy * restitution;
              // Rolling friction on floor
              b.vx *= isZeroG ? 0.99 : 0.91;
              b.omega = b.vx / Math.max(22, b.r);
              if (impact > 260 && s === 0) {
                b.hitFlash = 0.8;
                emitSparks(b.x, floorY, b.accent, 5, 130);
              }
            }
          } else if (isZeroG && b.y - b.r < ceilingY) {
            b.y = ceilingY + b.r;
            if (b.vy < 0) {
              b.vy = -b.vy * restitution;
            }
          } else if (!isZeroG && b.y < -620) {
            b.y = -620;
            if (b.vy < 0) b.vy = 0;
          }
        }

        // 2. Pairwise elastic rigid-body collisions
        for (let i = 0; i < bodies.length; i += 1) {
          const a = bodies[i];
          for (let j = i + 1; j < bodies.length; j += 1) {
            const b = bodies[j];
            const dx = b.x - a.x;
            const dy = b.y - a.y;
            const minDist = a.r + b.r;
            const distSq = dx * dx + dy * dy;

            if (distSq >= minDist * minDist || distSq < 0.0001) continue;

            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;

            const invMassA = drag.bodyId === a.id ? 0.08 : 1 / a.mass;
            const invMassB = drag.bodyId === b.id ? 0.08 : 1 / b.mass;
            const invMassSum = invMassA + invMassB;

            // Positional correction with gentle slop to prevent pile jitter
            const slop = 0.35;
            const percent = 0.82;
            const corr = (Math.max(overlap - slop, 0) / invMassSum) * percent;
            a.x -= nx * corr * invMassA;
            a.y -= ny * corr * invMassA;
            b.x += nx * corr * invMassB;
            b.y += ny * corr * invMassB;

            // Relative velocity along normal
            const rvx = b.vx - a.vx;
            const rvy = b.vy - a.vy;
            const velAlongNormal = rvx * nx + rvy * ny;

            if (velAlongNormal > 0) continue;

            const e = isZeroG ? 0.86 : 0.56;
            const jImpulse = (-(1 + e) * velAlongNormal) / invMassSum;

            const impX = jImpulse * nx;
            const impY = jImpulse * ny;

            a.vx -= impX * invMassA;
            a.vy -= impY * invMassA;
            b.vx += impX * invMassB;
            b.vy += impY * invMassB;

            // Tangential impulse for realistic rotational spin
            const tx = -ny;
            const ty = nx;
            const velAlongTangent = rvx * tx + rvy * ty;
            const friction = 0.16;
            const jt = (-velAlongTangent * friction) / invMassSum;

            a.vx -= jt * tx * invMassA;
            a.vy -= jt * ty * invMassA;
            b.vx += jt * tx * invMassB;
            b.vy += jt * ty * invMassB;

            a.omega -= (jt / Math.max(18, a.r)) * invMassA * 1.4;
            b.omega += (jt / Math.max(18, b.r)) * invMassB * 1.4;

            if (Math.abs(velAlongNormal) > 250 && s === 0) {
              const cx = a.x + nx * a.r;
              const cy = a.y + ny * a.r;
              a.hitFlash = 0.75;
              b.hitFlash = 0.75;
              emitSparks(cx, cy, '#ffffff', 4, 110);
            }
          }
        }
      }

      // Update sparks
      const sparks = sparksRef.current;
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i];
        sp.life += dt;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        sp.vy += (isZeroG ? 40 : 420) * dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
      }

      // Update shockwave rings
      const rings = ringsRef.current;
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const rg = rings[i];
        rg.life += dt * 1.9;
        rg.r = rg.maxR * (1 - Math.pow(1 - Math.min(1, rg.life), 3));
        if (rg.life >= 1) {
          rings.splice(i, 1);
        }
      }

      // Decay stage quake shake
      if (shakeRef.current.mag > 0.1) {
        shakeRef.current.mag *= Math.pow(0.06, dt);
        shakeRef.current.time += dt * 55;
      } else {
        shakeRef.current.mag = 0;
      }
    };

    const renderScene = () => {
      const { w, h } = sizeRef.current;
      const floorY = h - 14;
      const bodies = bodiesRef.current;
      const drag = dragRef.current;

      ctx.save();
      ctx.clearRect(0, 0, w, h);

      // Subtle screen shake transform on earthquake impulse
      if (shakeRef.current.mag > 0.2) {
        const sx = Math.sin(shakeRef.current.time * 1.3) * shakeRef.current.mag;
        const sy = Math.cos(shakeRef.current.time * 1.9) * shakeRef.current.mag * 0.7;
        ctx.translate(sx, sy);
      }

      // Floor rail & soft contact illumination
      const floorGrad = ctx.createLinearGradient(0, floorY - 36, 0, floorY);
      floorGrad.addColorStop(0, 'rgba(255, 91, 55, 0)');
      floorGrad.addColorStop(1, zeroGRef.current ? 'rgba(56, 189, 248, 0.08)' : 'rgba(255, 91, 55, 0.08)');
      ctx.fillStyle = floorGrad;
      ctx.fillRect(12, floorY - 36, w - 24, 36);

      ctx.strokeStyle = zeroGRef.current ? 'rgba(56, 189, 248, 0.35)' : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(16, floorY);
      ctx.lineTo(w - 16, floorY);
      ctx.stroke();

      // Draw shockwave rings
      for (const rg of ringsRef.current) {
        const alpha = Math.max(0, 1 - rg.life) * 0.55;
        ctx.save();
        ctx.strokeStyle = rg.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 2.2 * (1 - rg.life * 0.5);
        ctx.beginPath();
        ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Draw floor ambient shadows for low bodies
      if (!zeroGRef.current) {
        for (const b of bodies) {
          const distToFloor = floorY - (b.y + b.r);
          if (distToFloor < 90 && distToFloor > -10) {
            const t = 1 - Math.max(0, distToFloor) / 90;
            ctx.fillStyle = `rgba(0, 0, 0, ${(0.36 * t).toFixed(3)})`;
            ctx.beginPath();
            ctx.ellipse(b.x, floorY - 1, b.r * (0.65 + 0.3 * t), 5 * t, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Draw elastic pointer grab tether
      if (drag.bodyId !== null) {
        const grabbed = bodies.find((item) => item.id === drag.bodyId);
        if (grabbed) {
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 91, 55, 0.72)';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(grabbed.x, grabbed.y);
          ctx.lineTo(drag.px, drag.py);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.beginPath();
          ctx.arc(drag.px, drag.py, 6, 0, Math.PI * 2);
          ctx.fillStyle = '#ff5b37';
          ctx.fill();
          ctx.restore();
        }
      }

      // Draw letter rigid bodies
      for (const b of bodies) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.angle);

        const isGrabbed = drag.bodyId === b.id;

        if (isGrabbed || b.hitFlash > 0.05) {
          ctx.shadowColor = isGrabbed ? 'rgba(255, 91, 55, 0.65)' : b.accent;
          ctx.shadowBlur = isGrabbed ? 22 : 16 * b.hitFlash;
        }

        // Token body geometry
        if (b.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, b.r, 0, Math.PI * 2);
        } else if (b.shape === 'squircle') {
          const s = b.r * 1.84;
          drawRoundedRectPath(ctx, -s * 0.5, -s * 0.5, s, s, b.r * 0.56);
        } else {
          const pw = b.r * 2.02;
          const ph = b.r * 1.72;
          drawRoundedRectPath(ctx, -pw * 0.5, -ph * 0.5, pw, ph, ph * 0.48);
        }

        ctx.fillStyle = b.bg;
        ctx.fill();

        // Crisp bevel highlight rim
        ctx.lineWidth = isGrabbed ? 2.4 : 1.5;
        ctx.strokeStyle = isGrabbed ? '#ffffff' : b.border;
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Subtle inner top sheen
        ctx.save();
        ctx.clip();
        const sheen = ctx.createLinearGradient(0, -b.r, 0, b.r * 0.35);
        sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
        sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = sheen;
        ctx.fillRect(-b.r * 1.2, -b.r * 1.2, b.r * 2.4, b.r * 1.3);
        ctx.restore();

        // Center glyph typography
        const fontSize = Math.round(b.r * (b.isCJK ? 0.94 : 1.08));
        ctx.font = `700 ${fontSize}px 'Plus Jakarta Sans', 'PingFang SC', 'Microsoft YaHei', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = b.ink;
        ctx.fillText(b.char, 0, b.isCJK ? 1 : 2);

        // Micro registration dot on rim so angular spin is visibly legible
        ctx.fillStyle = b.ink;
        ctx.globalAlpha = 0.26;
        ctx.beginPath();
        ctx.arc(0, -b.r * 0.72, 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // Draw impact sparks
      for (const sp of sparksRef.current) {
        const alpha = Math.max(0, 1 - sp.life / sp.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * alpha, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Empty stage subtle prompt
      if (bodies.length === 0) {
        ctx.save();
        ctx.fillStyle = 'rgba(152, 160, 174, 0.45)';
        ctx.font = `500 15px 'Plus Jakarta Sans', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('舞台已清空 · 输入任意文字点击「抛洒文字」即可重新投入刚体字符', w * 0.5, h * 0.5);
        ctx.restore();
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (inViewRef.current) {
        stepPhysics(dt);
        renderScene();

        hudFrames += 1;
        if (hudFrames % 10 === 0) {
          let totalSpeed = 0;
          for (const b of bodiesRef.current) {
            totalSpeed += Math.hypot(b.vx, b.vy);
          }
          setKineticEnergy(Math.round(totalSpeed / Math.max(1, bodiesRef.current.length)));
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [emitSparks, spawnChars]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const { x, y } = getPointerPos(e);
    const bodies = bodiesRef.current;

    // Pick topmost matching body (reverse order)
    let hit: LetterBody | null = null;
    for (let i = bodies.length - 1; i >= 0; i -= 1) {
      const b = bodies[i];
      const dist = Math.hypot(x - b.x, y - b.y);
      if (dist <= b.r + 8) {
        hit = b;
        break;
      }
    }

    if (hit) {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        bodyId: hit.id,
        pointerId: e.pointerId,
        px: x,
        py: y,
        offsetX: x - hit.x,
        offsetY: y - hit.y,
        vx: 0,
        vy: 0,
        lastTime: performance.now(),
      };
    } else {
      // Clicking empty area sends a local radial ripple impulse!
      ringsRef.current.push({
        x,
        y,
        r: 10,
        maxR: 150,
        life: 0,
        color: '#38bdf8',
      });
      for (const b of bodies) {
        const dx = b.x - x;
        const dy = b.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist < 180 && dist > 1) {
          const force = (1 - dist / 180) * 520;
          b.vx += (dx / dist) * force;
          b.vy += (dy / dist) * force - (zeroGRef.current ? 0 : 120);
          b.omega += (Math.random() - 0.5) * 6;
          b.hitFlash = 0.6;
        }
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.bodyId === null || drag.pointerId !== e.pointerId) return;

    const { x, y } = getPointerPos(e);
    const now = performance.now();
    const dt = Math.max(0.004, (now - drag.lastTime) / 1000);
    const rawVx = (x - drag.px) / dt;
    const rawVy = (y - drag.py) / dt;

    // Smooth velocity tracking for crisp natural fling
    drag.vx = drag.vx * 0.45 + rawVx * 0.55;
    drag.vy = drag.vy * 0.45 + rawVy * 0.55;
    drag.px = x;
    drag.py = y;
    drag.lastTime = now;
  };

  const releaseDrag = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (drag.bodyId === null || drag.pointerId !== e.pointerId) return;

    const grabbed = bodiesRef.current.find((item) => item.id === drag.bodyId);
    if (grabbed) {
      const maxFling = 1450;
      grabbed.vx = Math.max(-maxFling, Math.min(maxFling, drag.vx * 0.92));
      grabbed.vy = Math.max(-maxFling, Math.min(maxFling, drag.vy * 0.92));
      grabbed.omega = Math.max(-14, Math.min(14, grabbed.vx * 0.012));
    }

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    dragRef.current.bodyId = null;
    dragRef.current.pointerId = null;
  };

  const handleDropInput = () => {
    const chars = Array.from(inputText.trim());
    if (chars.length === 0) return;
    spawnChars(chars, true);
  };

  const handleToggleZeroG = () => {
    setZeroG((prev) => {
      const next = !prev;
      if (next) {
        // Give gentle upward drift so settled tokens immediately float!
        for (const b of bodiesRef.current) {
          b.vy -= 140 + Math.random() * 140;
          b.vx += (Math.random() - 0.5) * 140;
          b.omega += (Math.random() - 0.5) * 4;
        }
      }
      return next;
    });
  };

  const handleEarthquake = () => {
    const { w, h } = sizeRef.current;
    shakeRef.current = { mag: 11, time: 0 };
    ringsRef.current.push({
      x: w * 0.5,
      y: h - 14,
      r: 20,
      maxR: Math.max(w * 0.55, 360),
      life: 0,
      color: '#ff5b37',
    });

    for (const b of bodiesRef.current) {
      b.vy = -(520 + Math.random() * 420);
      b.vx += (Math.random() - 0.5) * 580;
      b.omega += (Math.random() - 0.5) * 12;
      b.hitFlash = 0.9;
    }

    emitSparks(w * 0.5, h - 18, '#ff5b37', 16, 260);
    setQuakePulse(true);
    window.setTimeout(() => setQuakePulse(false), 320);
  };

  const handleClear = () => {
    bodiesRef.current = [];
    sparksRef.current = [];
    ringsRef.current = [];
    dragRef.current.bodyId = null;
    setBodyCount(0);
    setKineticEnergy(0);
  };

  const handleResetDefault = () => {
    bodiesRef.current = [];
    sparksRef.current = [];
    ringsRef.current = [];
    setZeroG(false);
    spawnChars(INITIAL_CHARS, true);
  };

  return (
    <section ref={sectionRef} id="gravitytext" className="section-block gwdrop-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 56 / 76 · 文字特效 · PHYSICS LETTER BOX</div>
            <h2 className="specimen-title">
              2D 物理重力掉落碰撞文字池 <span className="serif-italic">Gravity Letters</span>
            </h2>
          </div>
          <p className="specimen-desc">
            自研 2D 刚体物理碰撞引擎，实时演算重力落体、壁面回弹、字符弹性碰撞与角动量自旋。拖拽并甩出任意字符，或点击空白处释放冲击波。
          </p>
        </div>

        <div className="gwdrop-shell">
          <div className="gwdrop-control-bar">
            <div className="gwdrop-input-group">
              <label className="gwdrop-input-wrap">
                <Type size={15} className="gwdrop-input-icon" aria-hidden="true" />
                <input
                  type="text"
                  className="gwdrop-input"
                  value={inputText}
                  maxLength={24}
                  placeholder="输入任意中英文字符..."
                  aria-label="抛洒自定义文字"
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleDropInput();
                  }}
                />
              </label>

              <button type="button" className="gwdrop-primary-btn" onClick={handleDropInput}>
                <Sparkles size={14} />
                抛洒文字
              </button>
            </div>

            <div className="gwdrop-actions">
              <button
                type="button"
                className={`gwdrop-action-btn ${zeroG ? 'is-active' : ''}`}
                onClick={handleToggleZeroG}
                aria-pressed={zeroG}
              >
                <Orbit size={14} />
                零重力失重
              </button>

              <button
                type="button"
                className={`gwdrop-action-btn gwdrop-action-btn--quake ${quakePulse ? 'is-pulsing' : ''}`}
                onClick={handleEarthquake}
              >
                <Zap size={14} />
                地震冲击
              </button>

              <button type="button" className="gwdrop-action-btn" onClick={handleResetDefault}>
                <RotateCcw size={14} />
                默认字池
              </button>

              <button
                type="button"
                className="gwdrop-action-btn gwdrop-action-btn--danger"
                onClick={handleClear}
              >
                <Trash2 size={14} />
                清空舞台
              </button>
            </div>
          </div>

          <div className="gwdrop-preset-row">
            <span className="gwdrop-preset-label mono">快速投放</span>
            {PRESET_DROPS.map((item) => (
              <button
                key={item.label}
                type="button"
                className="gwdrop-preset-chip"
                onClick={() => spawnChars(Array.from(item.text), true)}
              >
                + {item.label}
              </button>
            ))}
          </div>

          <div ref={stageRef} className={`gwdrop-stage ${zeroG ? 'is-zerog' : ''}`}>
            <span className="gwdrop-corner gwdrop-corner--tl" aria-hidden="true" />
            <span className="gwdrop-corner gwdrop-corner--tr" aria-hidden="true" />
            <span className="gwdrop-corner gwdrop-corner--bl" aria-hidden="true" />
            <span className="gwdrop-corner gwdrop-corner--br" aria-hidden="true" />

            <div className="gwdrop-stage-top mono">
              <span className="gwdrop-live-badge">
                <span className={`gwdrop-live-dot ${zeroG ? 'is-cyan' : ''}`} />
                {zeroG ? 'ZERO-G DRIFT · 0.00 m/s²' : 'EARTH GRAVITY · 9.81 m/s²'}
              </span>
              <span>
                RIGID BODIES · {String(bodyCount).padStart(2, '0')} / {MAX_BODIES}
              </span>
            </div>

            <canvas
              ref={canvasRef}
              className="gwdrop-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={releaseDrag}
              onPointerCancel={releaseDrag}
            />

            <div className="gwdrop-stage-hud mono">
              <span className="gwdrop-hud-chip">
                按住拖拽任意字符甩出 · 点击空白触发弹性冲击波
              </span>
              <span className="gwdrop-hud-chip">
                <Activity size={12} />
                AVG VEL · {String(kineticEnergy).padStart(3, '0')} px/s
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
