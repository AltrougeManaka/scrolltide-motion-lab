import { useCallback, useEffect, useRef, useState } from 'react';
import { Eraser, GitBranch, Move, Orbit, RotateCcw } from 'lucide-react';
import './PendulumChaos.css';

type PendulumMode = 'triple' | 'single';

interface TrailSample {
  x: number;
  y: number;
  speed: number;
}

interface PendulumBody {
  name: string;
  color: string;
  glow: string;
  rgb: string;
  t1: number;
  t2: number;
  w1: number;
  w2: number;
  trail: TrailSample[];
}

interface DerivState {
  dt1: number;
  dt2: number;
  dw1: number;
  dw2: number;
}

const L1 = 1.0;
const L2 = 1.0;
const M1 = 1.0;
const M2 = 1.0;
const EPSILON_RAD = 0.002;
const DEFAULT_T1 = 2.16;
const DEFAULT_T2 = 2.34;
const RK4_SUBSTEPS = 6;

const PALETTE = [
  { name: '朱红', color: '#ff5b37', glow: 'rgba(255, 91, 55, 0.85)', rgb: '255, 91, 55', offset: 0 },
  { name: '冰川青', color: '#38bdf8', glow: 'rgba(56, 189, 248, 0.85)', rgb: '56, 189, 248', offset: EPSILON_RAD },
  { name: '琥珀金', color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.85)', rgb: '245, 158, 11', offset: -EPSILON_RAD },
] as const;

function computeDerivatives(
  t1: number,
  t2: number,
  w1: number,
  w2: number,
  g: number
): DerivState {
  const delta = t1 - t2;
  const sinDelta = Math.sin(delta);
  const cosDelta = Math.cos(delta);
  const denom = 2 * M1 + M2 - M2 * Math.cos(2 * t1 - 2 * t2);

  const dw1 =
    (-g * (2 * M1 + M2) * Math.sin(t1) -
      M2 * g * Math.sin(t1 - 2 * t2) -
      2 * sinDelta * M2 * (w2 * w2 * L2 + w1 * w1 * L1 * cosDelta)) /
    (L1 * denom);

  const dw2 =
    (2 *
      sinDelta *
      (w1 * w1 * L1 * (M1 + M2) +
        g * (M1 + M2) * Math.cos(t1) +
        w2 * w2 * L2 * M2 * cosDelta)) /
    (L2 * denom);

  return { dt1: w1, dt2: w2, dw1, dw2 };
}

function rk4Step(body: PendulumBody, dt: number, g: number): void {
  const k1 = computeDerivatives(body.t1, body.t2, body.w1, body.w2, g);

  const k2 = computeDerivatives(
    body.t1 + 0.5 * dt * k1.dt1,
    body.t2 + 0.5 * dt * k1.dt2,
    body.w1 + 0.5 * dt * k1.dw1,
    body.w2 + 0.5 * dt * k1.dw2,
    g
  );

  const k3 = computeDerivatives(
    body.t1 + 0.5 * dt * k2.dt1,
    body.t2 + 0.5 * dt * k2.dt2,
    body.w1 + 0.5 * dt * k2.dw1,
    body.w2 + 0.5 * dt * k2.dw2,
    g
  );

  const k4 = computeDerivatives(
    body.t1 + dt * k3.dt1,
    body.t2 + dt * k3.dt2,
    body.w1 + dt * k3.dw1,
    body.w2 + dt * k3.dw2,
    g
  );

  body.t1 += (dt / 6) * (k1.dt1 + 2 * k2.dt1 + 2 * k3.dt1 + k4.dt1);
  body.t2 += (dt / 6) * (k1.dt2 + 2 * k2.dt2 + 2 * k3.dt2 + k4.dt2);
  body.w1 += (dt / 6) * (k1.dw1 + 2 * k2.dw1 + 2 * k3.dw1 + k4.dw1);
  body.w2 += (dt / 6) * (k1.dw2 + 2 * k2.dw2 + 2 * k3.dw2 + k4.dw2);
}

function shortestAngleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function createPendulums(baseT1: number, baseT2: number): PendulumBody[] {
  return PALETTE.map((item) => ({
    name: item.name,
    color: item.color,
    glow: item.glow,
    rgb: item.rgb,
    t1: baseT1 + item.offset,
    t2: baseT2,
    w1: 0,
    w2: 0,
    trail: [],
  }));
}

export function PendulumChaos() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [mode, setMode] = useState<PendulumMode>('triple');
  const [gravity, setGravity] = useState<number>(9.8);
  const [trailLength, setTrailLength] = useState<number>(420);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState({
    elapsed: 0,
    divergenceDeg: 0.2,
    diverged: false,
  });

  const simRef = useRef({
    inView: true,
    mode: 'triple' as PendulumMode,
    gravity: 9.8,
    trailLength: 420,
    width: 960,
    height: 540,
    pivotX: 480,
    pivotY: 224,
    armPx: 118,
    bodies: createPendulums(DEFAULT_T1, DEFAULT_T2),
    baseT1: DEFAULT_T1,
    baseT2: DEFAULT_T2,
    dragging: false,
    hoveringBob: false,
    dragElbowSign: 1,
    elapsed: 0,
    lastFrameTime: 0,
    lastTelemetrySync: 0,
  });

  simRef.current.mode = mode;
  simRef.current.gravity = gravity;
  simRef.current.trailLength = trailLength;

  const syncRelease = useCallback((t1?: number, t2?: number) => {
    const sim = simRef.current;
    const nextT1 = t1 ?? sim.baseT1;
    const nextT2 = t2 ?? sim.baseT2;
    sim.baseT1 = nextT1;
    sim.baseT2 = nextT2;
    sim.bodies = createPendulums(nextT1, nextT2);
    sim.elapsed = 0;
    setTelemetry({ elapsed: 0, divergenceDeg: 0.2, diverged: false });
  }, []);

  const clearTrails = useCallback(() => {
    const sim = simRef.current;
    for (let i = 0; i < sim.bodies.length; i++) {
      sim.bodies[i].trail.length = 0;
    }
  }, []);

  // Auto-pause physics & canvas render when offscreen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        simRef.current.inView = visible;
        if (visible) {
          simRef.current.lastFrameTime = performance.now();
        }
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Main HiDPI RK4 Physics & Luminous Chaos Trail Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const sim = simRef.current;
      sim.width = w;
      sim.height = h;
      sim.pivotX = w * 0.5;
      sim.pivotY = h * 0.44;
      sim.armPx = Math.max(76, Math.min(w * 0.21, h * 0.24, 134));
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    simRef.current.lastFrameTime = performance.now();

    const frame = (now: number) => {
      const sim = simRef.current;

      if (sim.inView) {
        const rawDt = Math.min(0.032, Math.max(0.001, (now - sim.lastFrameTime) * 0.001));
        sim.lastFrameTime = now;

        const { width: w, height: h, pivotX, pivotY, armPx, bodies } = sim;
        const activeCount = sim.mode === 'triple' ? bodies.length : 1;

        // Advance true 4th-order Runge-Kutta integration when not dragging
        if (!sim.dragging) {
          const subDt = rawDt / RK4_SUBSTEPS;
          for (let s = 0; s < RK4_SUBSTEPS; s++) {
            for (let b = 0; b < bodies.length; b++) {
              rk4Step(bodies[b], subDt, sim.gravity);
            }
          }
          sim.elapsed += rawDt;

          const maxTrail = Math.max(20, sim.trailLength);
          for (let b = 0; b < bodies.length; b++) {
            const body = bodies[b];
            const x1 = pivotX + armPx * Math.sin(body.t1);
            const y1 = pivotY + armPx * Math.cos(body.t1);
            const x2 = x1 + armPx * Math.sin(body.t2);
            const y2 = y1 + armPx * Math.cos(body.t2);
            const vx = armPx * (body.w1 * Math.cos(body.t1) + body.w2 * Math.cos(body.t2));
            const vy = -armPx * (body.w1 * Math.sin(body.t1) + body.w2 * Math.sin(body.t2));
            const speed = Math.min(1, Math.hypot(vx, vy) / 860);

            body.trail.push({ x: x2, y: y2, speed });
            while (body.trail.length > maxTrail) {
              body.trail.shift();
            }
          }
        } else {
          // Trim trails smoothly if slider lowered during drag
          const maxTrail = Math.max(20, sim.trailLength);
          for (let b = 0; b < bodies.length; b++) {
            while (bodies[b].trail.length > maxTrail) {
              bodies[b].trail.shift();
            }
          }
        }

        // Throttled telemetry update (~12Hz)
        if (now - sim.lastTelemetrySync > 85) {
          sim.lastTelemetrySync = now;
          const d01 = shortestAngleDiff(bodies[0].t2, bodies[1].t2);
          const d02 = shortestAngleDiff(bodies[0].t2, bodies[2].t2);
          const maxDiffRad = Math.max(d01, d02);
          const divergenceDeg = (maxDiffRad * 180) / Math.PI;
          setTelemetry({
            elapsed: sim.elapsed,
            divergenceDeg,
            diverged: divergenceDeg > 8,
          });
        }

        // --- CANVAS RENDER ---
        const bg = ctx.createRadialGradient(
          pivotX,
          pivotY * 0.85,
          16,
          pivotX,
          pivotY,
          Math.max(w, h) * 0.78
        );
        bg.addColorStop(0, '#131824');
        bg.addColorStop(0.55, '#090c12');
        bg.addColorStop(1, '#050609');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Observatory polar grid & cardinal axes
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.lineWidth = 1;
        for (const rMul of [0.5, 1.0, 1.5, 2.0]) {
          ctx.beginPath();
          ctx.arc(pivotX, pivotY, armPx * rMul, 0, Math.PI * 2);
          if (rMul === 2.0) {
            ctx.setLineDash([4, 6]);
          } else {
            ctx.setLineDash([]);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(pivotX - armPx * 2.18, pivotY);
        ctx.lineTo(pivotX + armPx * 2.18, pivotY);
        ctx.moveTo(pivotX, pivotY - armPx * 2.18);
        ctx.lineTo(pivotX, pivotY + armPx * 2.18);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
        ctx.stroke();
        ctx.restore();

        // 1. Luminous chaos trails (additive blending for radiant overlap)
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const BANDS = 14;
        for (let b = activeCount - 1; b >= 0; b--) {
          const body = bodies[b];
          const tr = body.trail;
          const len = tr.length;
          if (len < 2) continue;

          for (let band = 0; band < BANDS; band++) {
            const startIdx = Math.floor((band / BANDS) * (len - 1));
            const endIdx = Math.floor(((band + 1) / BANDS) * (len - 1));
            if (endIdx <= startIdx) continue;

            const progress = (band + 1) / BANDS;
            const alpha = Math.pow(progress, 2.1) * (sim.mode === 'triple' ? 0.72 : 0.88);
            const width = 0.75 + progress * 2.3;

            ctx.beginPath();
            ctx.moveTo(tr[startIdx].x, tr[startIdx].y);
            for (let i = startIdx + 1; i <= endIdx; i++) {
              ctx.lineTo(tr[i].x, tr[i].y);
            }
            ctx.strokeStyle = `rgba(${body.rgb}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = width;
            ctx.stroke();
          }

          // Bright incandescent tip on most recent segment
          const tipStart = Math.max(0, len - 14);
          ctx.beginPath();
          ctx.moveTo(tr[tipStart].x, tr[tipStart].y);
          for (let i = tipStart + 1; i < len; i++) {
            ctx.lineTo(tr[i].x, tr[i].y);
          }
          ctx.strokeStyle = `rgba(${body.rgb}, 0.92)`;
          ctx.lineWidth = 2.6;
          ctx.shadowColor = body.color;
          ctx.shadowBlur = 12;
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
        ctx.restore();

        // 2. Pendulum rods, joints & weighted bobs (draw secondary bodies first, primary on top)
        for (let b = activeCount - 1; b >= 0; b--) {
          const body = bodies[b];
          const isPrimary = b === 0;
          const x1 = pivotX + armPx * Math.sin(body.t1);
          const y1 = pivotY + armPx * Math.cos(body.t1);
          const x2 = x1 + armPx * Math.sin(body.t2);
          const y2 = y1 + armPx * Math.cos(body.t2);

          // Upper & lower rods
          ctx.save();
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(pivotX, pivotY);
          ctx.lineTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = isPrimary
            ? 'rgba(236, 240, 248, 0.76)'
            : `rgba(${body.rgb}, 0.42)`;
          ctx.lineWidth = isPrimary ? 2.2 : 1.5;
          ctx.stroke();

          // Mid elbow joint
          ctx.beginPath();
          ctx.arc(x1, y1, isPrimary ? 5.2 : 3.6, 0, Math.PI * 2);
          ctx.fillStyle = isPrimary ? '#161b26' : '#0f131b';
          ctx.fill();
          ctx.strokeStyle = isPrimary ? 'rgba(255, 255, 255, 0.65)' : `rgba(${body.rgb}, 0.75)`;
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Outer bob aura + metallic weighted sphere
          ctx.beginPath();
          ctx.arc(x2, y2, isPrimary ? 10 : 7.5, 0, Math.PI * 2);
          ctx.fillStyle = body.color;
          ctx.shadowColor = body.color;
          ctx.shadowBlur = isPrimary ? 18 : 12;
          ctx.fill();
          ctx.shadowBlur = 0;

          // Specular core highlight
          ctx.beginPath();
          ctx.arc(x2 - (isPrimary ? 2.8 : 2), y2 - (isPrimary ? 2.8 : 2), isPrimary ? 2.8 : 2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.fill();

          // Interactive grab reticle around primary outer bob
          if (isPrimary && (sim.dragging || sim.hoveringBob)) {
            const pulse = 18 + Math.sin(now * 0.008) * 2.5;
            ctx.beginPath();
            ctx.arc(x2, y2, sim.dragging ? 20 : pulse, 0, Math.PI * 2);
            ctx.strokeStyle = sim.dragging
              ? 'rgba(255, 91, 55, 0.92)'
              : 'rgba(255, 255, 255, 0.48)';
            ctx.setLineDash([4, 4]);
            ctx.lineWidth = 1.4;
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();
        }

        // 3. Central CNC pivot bearing
        ctx.save();
        ctx.beginPath();
        ctx.arc(pivotX, pivotY, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = '#141822';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(pivotX, pivotY, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#ff5b37';
        ctx.fill();
        ctx.restore();

        // 4. Drag release angle guide
        if (sim.dragging) {
          const p0 = bodies[0];
          const deg1 = Math.round((((p0.t1 * 180) / Math.PI) % 360 + 360) % 360);
          const deg2 = Math.round((((p0.t2 * 180) / Math.PI) % 360 + 360) % 360);
          ctx.save();
          ctx.font = '11px "JetBrains Mono", monospace';
          ctx.fillStyle = 'rgba(255, 218, 208, 0.9)';
          ctx.fillText(`释放初始角 θ₁=${deg1}°  θ₂=${deg2}°  (±0.002 rad)`, pivotX - 118, pivotY - armPx * 2.02);
          ctx.restore();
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

  const solvePointerToAngles = (x: number, y: number) => {
    const sim = simRef.current;
    const dx = x - sim.pivotX;
    const dy = y - sim.pivotY;
    const r = sim.armPx;
    const rawDist = Math.hypot(dx, dy);
    const dist = Math.max(r * 0.12, Math.min(r * 1.995, rawDist));

    const phi = Math.atan2(dx, dy);
    const cosAlpha = Math.max(-1, Math.min(1, dist / (2 * r)));
    const alpha = Math.acos(cosAlpha);

    const t1 = sim.dragElbowSign >= 0 ? phi - alpha : phi + alpha;
    const t2 = sim.dragElbowSign >= 0 ? phi + alpha : phi - alpha;

    sim.baseT1 = t1;
    sim.baseT2 = t2;
    for (let i = 0; i < sim.bodies.length; i++) {
      const b = sim.bodies[i];
      b.t1 = t1 + PALETTE[i].offset;
      b.t2 = t2;
      b.w1 = 0;
      b.w2 = 0;
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sim = simRef.current;

    e.currentTarget.setPointerCapture(e.pointerId);
    const primary = sim.bodies[0];
    const diff = Math.sin(primary.t2 - primary.t1);
    sim.dragElbowSign = diff >= 0 ? 1 : -1;
    sim.dragging = true;
    sim.elapsed = 0;
    clearTrails();
    solvePointerToAngles(x, y);
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sim = simRef.current;

    if (sim.dragging) {
      solvePointerToAngles(x, y);
      return;
    }

    const p0 = sim.bodies[0];
    const bx = sim.pivotX + sim.armPx * (Math.sin(p0.t1) + Math.sin(p0.t2));
    const by = sim.pivotY + sim.armPx * (Math.cos(p0.t1) + Math.cos(p0.t2));
    sim.hoveringBob = Math.hypot(x - bx, y - by) < 42;
  };

  const handlePointerUp = () => {
    const sim = simRef.current;
    if (!sim.dragging) return;
    sim.dragging = false;
    sim.lastFrameTime = performance.now();
    setIsDragging(false);
    setTelemetry({ elapsed: 0, divergenceDeg: 0.2, diverged: false });
  };

  const handlePointerLeave = () => {
    simRef.current.hoveringBob = false;
  };

  return (
    <section ref={sectionRef} id="pendulum" className="pendulum-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 33 / RK4 蝴蝶效应混沌力学 · DOUBLE PENDULUM CHAOS
            </div>
            <h2 className="specimen-title">
              双摆混沌轨迹场 <span className="serif-italic">Chaos Pendulum</span>
            </h2>
          </div>
          <p className="specimen-desc">
            采用四阶龙格-库塔（RK4）与每帧 6 步细分求解三组欧拉-拉格朗日双摆方程：三枚摆球初始夹角仅相差
            0.002 rad，前数秒几乎完全重合，随后因指数级发散分裂出截然不同的发光混沌轨迹。
          </p>
        </div>

        <div className="pendulum-toolbar">
          <div className="pendulum-mode-switch" role="tablist" aria-label="双摆模拟模式">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'single'}
              className={`pendulum-mode-btn ${mode === 'single' ? 'is-active' : ''}`}
              onClick={() => setMode('single')}
            >
              <Orbit size={13} />
              单摆对比
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'triple'}
              className={`pendulum-mode-btn ${mode === 'triple' ? 'is-active' : ''}`}
              onClick={() => setMode('triple')}
            >
              <GitBranch size={13} />
              三重蝴蝶效应
            </button>
          </div>

          <div className="pendulum-controls">
            <label className="pendulum-slider-field">
              <span>重力</span>
              <input
                type="range"
                min={2}
                max={22}
                step={0.2}
                value={gravity}
                onChange={(e) => setGravity(Number(e.target.value))}
                aria-label="重力加速度"
              />
              <span className="pendulum-slider-val">{gravity.toFixed(1)}</span>
            </label>

            <label className="pendulum-slider-field">
              <span>尾迹长度</span>
              <input
                type="range"
                min={80}
                max={900}
                step={20}
                value={trailLength}
                onChange={(e) => setTrailLength(Number(e.target.value))}
                aria-label="尾迹长度"
              />
              <span className="pendulum-slider-val">{trailLength}</span>
            </label>

            <button
              type="button"
              className="pendulum-action-btn is-primary"
              onClick={() => syncRelease()}
            >
              <RotateCcw size={13} />
              重新同步释放
            </button>

            <button
              type="button"
              className="pendulum-action-btn"
              onClick={clearTrails}
            >
              <Eraser size={13} />
              清空轨迹
            </button>
          </div>
        </div>

        <div
          className={`pendulum-stage ${isDragging ? 'is-dragging' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
          role="application"
          aria-label="双摆混沌动力学交互画布，可拖拽外侧摆球自定义释放角度"
        >
          <canvas ref={canvasRef} className="pendulum-canvas" aria-hidden="true" />

          <div className="pendulum-hud-top">
            <span className="pendulum-chip">
              <Move size={12} color="#ff5b37" />
              {isDragging
                ? '松开指针即同步释放三组双摆（Δθ₀ = 0.002 rad）'
                : '按住并拖拽外侧摆球，可从任意高位角度重新释放'}
            </span>

            {mode === 'triple' ? (
              <span className={`pendulum-chip ${telemetry.diverged ? 'is-diverged' : ''}`}>
                {telemetry.diverged ? '蝴蝶效应已分岔' : '初始同频摆动中'} · Δθ{' '}
                {telemetry.divergenceDeg.toFixed(1)}° · t={telemetry.elapsed.toFixed(1)}s
              </span>
            ) : (
              <span className="pendulum-chip">
                单双摆基准态 · RK4 6×SUBSTEP · t={telemetry.elapsed.toFixed(1)}s
              </span>
            )}
          </div>

          <div className="pendulum-hud-bottom">
            <div className="pendulum-chip">
              <div className="pendulum-legend">
                <span className="pendulum-legend-item">
                  <span className="pendulum-dot pendulum-dot--vermilion" />
                  朱红 θ₀
                </span>
                {mode === 'triple' && (
                  <>
                    <span className="pendulum-legend-item">
                      <span className="pendulum-dot pendulum-dot--cyan" />
                      冰川青 +0.002 rad
                    </span>
                    <span className="pendulum-legend-item">
                      <span className="pendulum-dot pendulum-dot--amber" />
                      琥珀金 -0.002 rad
                    </span>
                  </>
                )}
              </div>
            </div>

            <span className="pendulum-chip">
              SOLVER: RK4-ORDER4 · g={gravity.toFixed(1)} m/s²
            </span>
          </div>
        </div>

        <div className="pendulum-footer-hint">
          <span>
            小实验：将摆球拖至顶部正上方（接近 180° 倒立临界点）松手，观察重力势能转化为高速混沌翻转的瞬间分岔。
          </span>
          <span>Δθ₀ = 0.002 rad ≈ 0.115° · 无阻尼能量守恒模型</span>
        </div>
      </div>
    </section>
  );
}
