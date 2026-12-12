import { useCallback, useEffect, useRef, useState } from 'react';
import { Hand, RotateCcw, Scissors, Sparkles, Unlock, Wind } from 'lucide-react';
import './VerletCloth.css';

type ClothTool = 'grab' | 'cut';

interface ClothPoint {
  x: number;
  y: number;
  oldX: number;
  oldY: number;
  pinned: boolean;
  anchorCol: boolean;
}

interface ClothStick {
  p1: number;
  p2: number;
  len: number;
  broken: boolean;
  stretch: number;
  isHorizontal: boolean;
  row: number;
}

interface SnapSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

interface SlashSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  alpha: number;
}

interface GrabbedItem {
  idx: number;
  ox: number;
  oy: number;
  weight: number;
}

const COLS = 28;
const ROWS = 17;
const SOLVER_ITERATIONS = 5;
const TEAR_THRESHOLD = 4.4;
const GRAB_RADIUS = 66;
const CUT_RADIUS = 11;

function ccw(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): boolean {
  return (cy - ay) * (bx - ax) > (by - ay) * (cx - ax);
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number
): boolean {
  return (
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
  );
}

function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-6) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

export function VerletCloth() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [tool, setTool] = useState<ClothTool>('grab');
  const [wind, setWind] = useState<number>(28);
  const [gravity, setGravity] = useState<number>(48);
  const [hooksReleased, setHooksReleased] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [integrityPct, setIntegrityPct] = useState<number>(100);
  const [severedCount, setSeveredCount] = useState<number>(0);

  const simRef = useRef({
    inView: true,
    tool: 'grab' as ClothTool,
    wind: 28,
    gravity: 48,
    gustStrength: 0,
    width: 960,
    height: 540,
    points: [] as ClothPoint[],
    sticks: [] as ClothStick[],
    hStickMap: [] as number[], // (r * (COLS - 1) + c) -> index in sticks
    vStickMap: [] as number[], // (r * COLS + c) -> index in sticks
    anchorPositions: [] as { x: number; y: number }[],
    railLeft: 120,
    railRight: 840,
    railY: 64,
    sparks: [] as SnapSpark[],
    slashes: [] as SlashSegment[],
    pointerDown: false,
    pointerInside: false,
    mx: 0,
    my: 0,
    prevMx: 0,
    prevMy: 0,
    mvx: 0,
    mvy: 0,
    grabbed: [] as GrabbedItem[],
    totalSticks: 1,
    brokenSticks: 0,
  });

  simRef.current.tool = tool;
  simRef.current.wind = wind;
  simRef.current.gravity = gravity;

  const syncStats = useCallback(() => {
    const sim = simRef.current;
    const pct = Math.max(0, Math.round(((sim.totalSticks - sim.brokenSticks) / Math.max(1, sim.totalSticks)) * 100));
    setIntegrityPct(pct);
    setSeveredCount(sim.brokenSticks);
  }, []);

  const buildCloth = useCallback(
    (w: number, h: number) => {
      const sim = simRef.current;
      const clothW = Math.min(w * 0.76, 740);
      const spacing = Math.max(11, Math.min(clothW / (COLS - 1), (h * 0.64) / (ROWS - 1)));
      const actualW = spacing * (COLS - 1);
      const startX = (w - actualW) * 0.5;
      const startY = Math.max(66, h * 0.13);

      const points: ClothPoint[] = [];
      const anchorPositions: { x: number; y: number }[] = [];

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const isHook = r === 0 && (c === 0 || c === COLS - 1 || c % 3 === 0);
          const x = startX + c * spacing;
          const y = startY + r * spacing;
          points.push({
            x,
            y,
            oldX: x - (Math.random() - 0.5) * 0.6,
            oldY: y,
            pinned: isHook,
            anchorCol: isHook,
          });
          if (isHook) {
            anchorPositions.push({ x, y });
          }
        }
      }

      const sticks: ClothStick[] = [];
      const hStickMap = new Array<number>(ROWS * (COLS - 1)).fill(-1);
      const vStickMap = new Array<number>((ROWS - 1) * COLS).fill(-1);

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const idx = r * COLS + c;
          if (c < COLS - 1) {
            const stickIdx = sticks.length;
            sticks.push({
              p1: idx,
              p2: idx + 1,
              len: spacing,
              broken: false,
              stretch: 1,
              isHorizontal: true,
              row: r,
            });
            hStickMap[r * (COLS - 1) + c] = stickIdx;
          }
          if (r < ROWS - 1) {
            const stickIdx = sticks.length;
            sticks.push({
              p1: idx,
              p2: idx + COLS,
              len: spacing,
              broken: false,
              stretch: 1,
              isHorizontal: false,
              row: r,
            });
            vStickMap[r * COLS + c] = stickIdx;
          }
        }
      }

      sim.points = points;
      sim.sticks = sticks;
      sim.hStickMap = hStickMap;
      sim.vStickMap = vStickMap;
      sim.anchorPositions = anchorPositions;
      sim.railLeft = startX - 18;
      sim.railRight = startX + actualW + 18;
      sim.railY = startY - 12;
      sim.sparks = [];
      sim.slashes = [];
      sim.grabbed = [];
      sim.totalSticks = sticks.length;
      sim.brokenSticks = 0;
      sim.gustStrength = 0.25;

      setHooksReleased(false);
      syncStats();
    },
    [syncStats]
  );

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

  const triggerGust = () => {
    simRef.current.gustStrength = 1.65;
  };

  const releaseAllHooks = () => {
    const sim = simRef.current;
    for (let i = 0; i < sim.points.length; i++) {
      if (sim.points[i].pinned) {
        sim.points[i].pinned = false;
        sim.points[i].oldY -= 1.2;
      }
    }
    setHooksReleased(true);
  };

  const resetCloth = () => {
    buildCloth(simRef.current.width, simRef.current.height);
  };

  const severAlongStroke = (x1: number, y1: number, x2: number, y2: number) => {
    const sim = simRef.current;
    const { points, sticks } = sim;
    let newlyBroken = 0;

    for (let i = 0; i < sticks.length; i++) {
      const st = sticks[i];
      if (st.broken) continue;
      const a = points[st.p1];
      const b = points[st.p2];

      const crossed = segmentsIntersect(x1, y1, x2, y2, a.x, a.y, b.x, b.y);
      const close = !crossed && distToSegment(x2, y2, a.x, a.y, b.x, b.y) < CUT_RADIUS;

      if (crossed || close) {
        st.broken = true;
        sim.brokenSticks += 1;
        newlyBroken += 1;

        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        for (let k = 0; k < 2; k++) {
          if (sim.sparks.length < 140) {
            sim.sparks.push({
              x: mx,
              y: my,
              vx: (Math.random() - 0.5) * 4.5 + (x2 - x1) * 0.12,
              vy: (Math.random() - 0.5) * 4.5 - 1.1,
              life: 1,
            });
          }
        }
      }
    }

    if (newlyBroken > 0) {
      syncStats();
    }
  };

  // Main HiDPI Verlet Physics & Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let initialized = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      simRef.current.width = w;
      simRef.current.height = h;
      if (!initialized) {
        initialized = true;
        buildCloth(w, h);
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;

    const frame = (now: number) => {
      const sim = simRef.current;

      if (sim.inView) {
        const w = sim.width;
        const h = sim.height;
        const t = now * 0.001;
        const { points, sticks } = sim;

        // Smooth decay of manual wind gust
        sim.gustStrength *= 0.968;
        if (sim.gustStrength < 0.005) sim.gustStrength = 0;

        // 1. Verlet particle integration
        const damping = 0.991;
        const gravForce = (sim.gravity / 100) * 0.72;
        const baseWind = (sim.wind / 100) * 0.34;
        const gustForce = sim.gustStrength * 1.15;

        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          if (p.pinned) continue;

          const vx = (p.x - p.oldX) * damping;
          const vy = (p.y - p.oldY) * damping;

          p.oldX = p.x;
          p.oldY = p.y;

          const turb =
            Math.sin(t * 2.4 + p.y * 0.017 + p.x * 0.009) * 0.65 +
            Math.cos(t * 4.1 + p.y * 0.032) * 0.35;
          const windX = (baseWind + gustForce) * (0.65 + 0.55 * turb);
          const windLift = (baseWind * 0.18 + gustForce * 0.25) * Math.sin(t * 3.2 + p.x * 0.02);

          p.x += vx + windX;
          p.y += vy + gravForce - windLift;

          // Gentle hover breeze wake in grab mode when not pressing
          if (sim.pointerInside && !sim.pointerDown && sim.tool === 'grab') {
            const dx = p.x - sim.mx;
            const dy = p.y - sim.my;
            const dist = Math.hypot(dx, dy);
            if (dist < 56) {
              const falloff = 1 - dist / 56;
              p.x += sim.mvx * falloff * 0.16;
              p.y += sim.mvy * falloff * 0.16;
            }
          }
        }

        // 2. Active Grab Mode manipulation (smooth stretch & fling)
        if (sim.pointerDown && sim.tool === 'grab' && sim.grabbed.length > 0) {
          for (let i = 0; i < sim.grabbed.length; i++) {
            const item = sim.grabbed[i];
            const p = points[item.idx];
            if (!p || p.pinned) continue;
            const targetX = sim.mx + item.ox * 0.42;
            const targetY = sim.my + item.oy * 0.42;
            const pull = 0.34 + item.weight * 0.46;
            p.x += (targetX - p.x) * pull;
            p.y += (targetY - p.y) * pull;
            // Preserve momentum for fling on release
            p.oldX = p.x - sim.mvx * (0.55 + item.weight * 0.35);
            p.oldY = p.y - sim.mvy * (0.55 + item.weight * 0.35);
          }
        }

        // 3. Constraint Solver (5 iterations per frame) + Natural Extreme-Tension Tear
        let naturalTears = 0;
        const floorY = h - 16;
        const padX = 14;
        const ceilY = 14;

        for (let iter = 0; iter < SOLVER_ITERATIONS; iter++) {
          for (let i = 0; i < sticks.length; i++) {
            const st = sticks[i];
            if (st.broken) continue;

            const p1 = points[st.p1];
            const p2 = points[st.p2];
            const dx = p2.x - p1.x;
            const dy = p2.y - p1.y;
            const dist = Math.hypot(dx, dy) || 0.0001;
            const ratio = dist / st.len;

            if (iter === SOLVER_ITERATIONS - 1) {
              st.stretch = ratio;
            }

            // Natural tear when stretched past extreme threshold
            if (iter === 0 && ratio > TEAR_THRESHOLD) {
              st.broken = true;
              sim.brokenSticks += 1;
              naturalTears += 1;
              if (sim.sparks.length < 140) {
                sim.sparks.push({
                  x: (p1.x + p2.x) * 0.5,
                  y: (p1.y + p2.y) * 0.5,
                  vx: (Math.random() - 0.5) * 4,
                  vy: -1.5 - Math.random() * 2,
                  life: 1,
                });
              }
              continue;
            }

            const diff = (st.len - dist) / dist;

            if (p1.pinned && p2.pinned) continue;
            if (p1.pinned) {
              p2.x += dx * diff;
              p2.y += dy * diff;
            } else if (p2.pinned) {
              p1.x -= dx * diff;
              p1.y -= dy * diff;
            } else {
              const halfX = dx * diff * 0.5;
              const halfY = dy * diff * 0.5;
              p1.x -= halfX;
              p1.y -= halfY;
              p2.x += halfX;
              p2.y += halfY;
            }
          }

          // Studio floor & wall containment
          for (let i = 0; i < points.length; i++) {
            const p = points[i];
            if (p.pinned) continue;
            if (p.x < padX) {
              p.x = padX;
            } else if (p.x > w - padX) {
              p.x = w - padX;
            }
            if (p.y < ceilY) {
              p.y = ceilY;
            } else if (p.y > floorY) {
              p.y = floorY;
              // Soft floor friction so dropped cloth drapes naturally instead of sliding endlessly
              p.oldX += (p.x - p.oldX) * 0.16;
            }
          }
        }

        if (naturalTears > 0) {
          syncStats();
        }

        // Decay mouse velocity smoothly
        sim.mvx *= 0.72;
        sim.mvy *= 0.72;

        // --- RENDERING ---
        const bg = ctx.createRadialGradient(w * 0.5, h * 0.16, 20, w * 0.5, h * 0.45, Math.max(w, h) * 0.78);
        bg.addColorStop(0, '#141925');
        bg.addColorStop(1, '#06080c');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, w, h);

        // Subtle studio drafting grid
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
        ctx.lineWidth = 1;
        const gStep = 40;
        ctx.beginPath();
        for (let x = (w * 0.5) % gStep; x < w; x += gStep) {
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
        }
        for (let y = (h * 0.5) % gStep; y < h; y += gStep) {
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
        }
        ctx.stroke();

        // Subtle floor line reflection
        ctx.beginPath();
        ctx.moveTo(24, floorY + 2);
        ctx.lineTo(w - 24, floorY + 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Wind gust ribbons when strong gust is active
        if (sim.gustStrength > 0.08) {
          ctx.save();
          ctx.strokeStyle = `rgba(56, 189, 248, ${Math.min(0.45, sim.gustStrength * 0.3)})`;
          ctx.lineWidth = 1.4;
          for (let k = 0; k < 7; k++) {
            const wy = 90 + ((k * 73 + t * 40) % (h - 140));
            const wx = ((t * 680 + k * 210) % (w + 260)) - 220;
            const len = 90 + (k % 3) * 45;
            ctx.beginPath();
            ctx.moveTo(wx, wy);
            ctx.quadraticCurveTo(wx + len * 0.5, wy - 10 * Math.sin(t * 5 + k), wx + len, wy + 4);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 4. Shaded Woven Fabric Quads (only drawn when all 4 border sticks are intact)
        const { hStickMap, vStickMap } = sim;
        for (let r = 0; r < ROWS - 1; r++) {
          for (let c = 0; c < COLS - 1; c++) {
            const topSt = sticks[hStickMap[r * (COLS - 1) + c]];
            const botSt = sticks[hStickMap[(r + 1) * (COLS - 1) + c]];
            const leftSt = sticks[vStickMap[r * COLS + c]];
            const rightSt = sticks[vStickMap[r * COLS + (c + 1)]];

            if (!topSt || !botSt || !leftSt || !rightSt) continue;
            if (topSt.broken || botSt.broken || leftSt.broken || rightSt.broken) continue;

            const pTL = points[r * COLS + c];
            const pTR = points[r * COLS + c + 1];
            const pBR = points[(r + 1) * COLS + c + 1];
            const pBL = points[(r + 1) * COLS + c];

            // Compute pseudo-lighting from quad slant and strain
            const tiltX = (pTR.y - pTL.y) / Math.max(1, topSt.len);
            const avgStretch = (topSt.stretch + botSt.stretch + leftSt.stretch + rightSt.stretch) * 0.25;
            const strain = Math.max(0, Math.min(1, (avgStretch - 1.06) / 1.15));
            const sheen = Math.max(0, Math.min(1, 0.5 + tiltX * 0.9));

            const red = Math.round(28 + sheen * 28 + strain * 175);
            const grn = Math.round(36 + sheen * 32 + strain * 38);
            const blu = Math.round(52 + sheen * 44 - strain * 16);
            const alpha = 0.24 + sheen * 0.14 + strain * 0.22;

            ctx.beginPath();
            ctx.moveTo(pTL.x, pTL.y);
            ctx.lineTo(pTR.x, pTR.y);
            ctx.lineTo(pBR.x, pBR.y);
            ctx.lineTo(pBL.x, pBL.y);
            ctx.closePath();
            ctx.fillStyle = `rgba(${red}, ${grn}, ${blu}, ${alpha.toFixed(3)})`;
            ctx.fill();
          }
        }

        // 5. Tension-Reactive Glowing Woven Mesh Fibers
        ctx.lineCap = 'round';
        for (let i = 0; i < sticks.length; i++) {
          const st = sticks[i];
          if (st.broken) continue;

          const p1 = points[st.p1];
          const p2 = points[st.p2];
          const s = st.stretch;

          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);

          if (s > 1.75) {
            // High tension: glowing vermilion stress fibers
            const intensity = Math.min(1, (s - 1.75) / 1.4);
            ctx.strokeStyle = `rgba(255, 91, 55, ${(0.72 + intensity * 0.28).toFixed(2)})`;
            ctx.lineWidth = 1.65 + intensity * 1.1;
          } else if (s > 1.14) {
            // Moderate stretch: warm amber-vermilion transition
            const mix = (s - 1.14) / 0.61;
            const rr = Math.round(168 + mix * 87);
            const gg = Math.round(188 - mix * 64);
            const bb = Math.round(212 - mix * 168);
            ctx.strokeStyle = `rgba(${rr}, ${gg}, ${bb}, ${(0.45 + mix * 0.36).toFixed(2)})`;
            ctx.lineWidth = 1.15 + mix * 0.5;
          } else {
            // Relaxed woven fiber (subtle accent stripe on every 4th row)
            const isStripe = st.isHorizontal && st.row % 4 === 0;
            ctx.strokeStyle = isStripe ? 'rgba(56, 189, 248, 0.42)' : 'rgba(212, 222, 240, 0.34)';
            ctx.lineWidth = isStripe ? 1.25 : 0.95;
          }
          ctx.stroke();
        }

        // 6. Top Metallic Mounting Rail & Machined Anchor Pins
        ctx.save();
        const railGrad = ctx.createLinearGradient(0, sim.railY - 4, 0, sim.railY + 4);
        railGrad.addColorStop(0, '#475569');
        railGrad.addColorStop(0.5, '#94a3b8');
        railGrad.addColorStop(1, '#1e293b');
        ctx.strokeStyle = railGrad;
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sim.railLeft, sim.railY);
        ctx.lineTo(sim.railRight, sim.railY);
        ctx.stroke();

        // Draw each anchor hook bracket + metallic pin head
        let anchorIdx = 0;
        for (let c = 0; c < COLS; c++) {
          const p = points[c];
          if (!p || !p.anchorCol) continue;
          const anchor = sim.anchorPositions[anchorIdx++];
          if (!anchor) continue;

          // Vertical steel shackle linking rail to pin
          ctx.beginPath();
          ctx.moveTo(anchor.x, sim.railY);
          ctx.lineTo(anchor.x, anchor.y);
          ctx.strokeStyle = p.pinned ? 'rgba(203, 213, 225, 0.72)' : 'rgba(148, 163, 184, 0.25)';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          // Metallic pin housing
          ctx.beginPath();
          ctx.arc(anchor.x, anchor.y, 4.8, 0, Math.PI * 2);
          ctx.fillStyle = p.pinned ? '#e2e8f0' : '#1e293b';
          ctx.fill();
          ctx.strokeStyle = p.pinned ? '#0f172a' : 'rgba(148, 163, 184, 0.45)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Active lock core indicator
          if (p.pinned) {
            ctx.beginPath();
            ctx.arc(anchor.x, anchor.y, 2, 0, Math.PI * 2);
            ctx.fillStyle = '#ff5b37';
            ctx.fill();
          }
        }
        ctx.restore();

        // 7. Scissor Slash Trail & Thread Snap Sparks
        for (let i = sim.slashes.length - 1; i >= 0; i--) {
          const sl = sim.slashes[i];
          sl.alpha *= 0.84;
          if (sl.alpha < 0.03) {
            sim.slashes.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(sl.x1, sl.y1);
          ctx.lineTo(sl.x2, sl.y2);
          ctx.strokeStyle = `rgba(255, 91, 55, ${sl.alpha.toFixed(2)})`;
          ctx.lineWidth = 2.4 * sl.alpha + 0.8;
          ctx.shadowColor = '#ff5b37';
          ctx.shadowBlur = 10;
          ctx.stroke();
          ctx.restore();
        }

        for (let i = sim.sparks.length - 1; i >= 0; i--) {
          const sp = sim.sparks[i];
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vy += 0.14;
          sp.life *= 0.9;
          if (sp.life < 0.04) {
            sim.sparks.splice(i, 1);
            continue;
          }
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, 1.8 * sp.life + 0.6, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 138, 92, ${sp.life.toFixed(2)})`;
          ctx.fill();
        }

        // 8. Tactile Pointer Tool Reticle
        if (sim.pointerInside) {
          ctx.save();
          if (sim.tool === 'grab') {
            ctx.beginPath();
            ctx.arc(sim.mx, sim.my, sim.pointerDown ? GRAB_RADIUS * 0.72 : GRAB_RADIUS * 0.55, 0, Math.PI * 2);
            ctx.strokeStyle = sim.pointerDown ? 'rgba(56, 189, 248, 0.75)' : 'rgba(255, 255, 255, 0.28)';
            ctx.setLineDash([5, 5]);
            ctx.lineWidth = 1.4;
            ctx.stroke();
          } else {
            // Precision vermilion scissor reticle
            ctx.beginPath();
            ctx.arc(sim.mx, sim.my, CUT_RADIUS + 4, 0, Math.PI * 2);
            ctx.strokeStyle = sim.pointerDown ? '#ff5b37' : 'rgba(255, 91, 55, 0.7)';
            ctx.lineWidth = 1.5;
            ctx.stroke();

            ctx.beginPath();
            ctx.moveTo(sim.mx - 7, sim.my - 7);
            ctx.lineTo(sim.mx + 7, sim.my + 7);
            ctx.moveTo(sim.mx + 7, sim.my - 7);
            ctx.lineTo(sim.mx - 7, sim.my + 7);
            ctx.strokeStyle = '#ff5b37';
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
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
  }, [buildCloth, syncStats]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sim = simRef.current;

    e.currentTarget.setPointerCapture(e.pointerId);
    sim.pointerDown = true;
    sim.pointerInside = true;
    sim.mx = x;
    sim.my = y;
    sim.prevMx = x;
    sim.prevMy = y;
    sim.mvx = 0;
    sim.mvy = 0;
    setIsDragging(true);

    if (sim.tool === 'grab') {
      const grabbed: GrabbedItem[] = [];
      for (let i = 0; i < sim.points.length; i++) {
        const p = sim.points[i];
        if (p.pinned) continue;
        const dx = p.x - x;
        const dy = p.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist < GRAB_RADIUS) {
          grabbed.push({
            idx: i,
            ox: dx,
            oy: dy,
            weight: 1 - dist / GRAB_RADIUS,
          });
        }
      }
      sim.grabbed = grabbed;
    } else {
      severAlongStroke(x - 1, y - 1, x + 1, y + 1);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sim = simRef.current;

    sim.prevMx = sim.mx;
    sim.prevMy = sim.my;
    sim.mvx = x - sim.mx;
    sim.mvy = y - sim.my;
    sim.mx = x;
    sim.my = y;
    sim.pointerInside = true;

    if (sim.pointerDown && sim.tool === 'cut') {
      sim.slashes.push({ x1: sim.prevMx, y1: sim.prevMy, x2: x, y2: y, alpha: 0.95 });
      if (sim.slashes.length > 28) sim.slashes.shift();
      severAlongStroke(sim.prevMx, sim.prevMy, x, y);
    } else if (sim.pointerDown && sim.tool === 'grab' && sim.grabbed.length === 0) {
      // If user clicked in empty air and swept into the cloth, capture on contact
      for (let i = 0; i < sim.points.length; i++) {
        const p = sim.points[i];
        if (p.pinned) continue;
        const dx = p.x - x;
        const dy = p.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist < GRAB_RADIUS * 0.8) {
          sim.grabbed.push({
            idx: i,
            ox: dx,
            oy: dy,
            weight: 1 - dist / (GRAB_RADIUS * 0.8),
          });
        }
      }
    }
  };

  const handlePointerUp = () => {
    const sim = simRef.current;
    sim.pointerDown = false;
    sim.grabbed = [];
    setIsDragging(false);
  };

  const handlePointerLeave = () => {
    const sim = simRef.current;
    sim.pointerInside = false;
    if (!sim.pointerDown) {
      sim.grabbed = [];
    }
  };

  return (
    <section ref={sectionRef} id="cloth" className="cloth-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 17 / Verlet 约束物理布料 · TEARABLE VERLET CLOTH</div>
            <h2 className="specimen-title">
              可撕裂物理布料网 <span className="serif-italic">Verlet Cloth</span>
            </h2>
          </div>
          <p className="specimen-desc">
            基于 28×17 质点网格与每帧 5 轮 Verlet 距离约束迭代的实时柔性物理引擎：布料纤维会根据受力张力实时泛起朱红热光，超过极限张力或划过剪刀路径时会真实裂开并垂落。
          </p>
        </div>

        <div className="cloth-toolbar">
          <div className="mode-pills" role="tablist" aria-label="布料交互工具">
            <button
              type="button"
              role="tab"
              aria-selected={tool === 'grab'}
              className={`mode-pill ${tool === 'grab' ? 'active' : ''}`}
              onClick={() => setTool('grab')}
            >
              <Hand size={12} />
              抓手拉扯模式
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tool === 'cut'}
              className={`mode-pill ${tool === 'cut' ? 'cut-active' : ''}`}
              onClick={() => setTool('cut')}
            >
              <Scissors size={12} />
              剪刀撕裂模式
            </button>
          </div>

          <div className="cloth-controls-group">
            <label className="slider-field cloth-slider-box">
              <span>风力大小</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={wind}
                onChange={(e) => setWind(Number(e.target.value))}
                aria-label="风力大小"
              />
              <span className="cloth-slider-val">{wind}</span>
            </label>

            <label className="slider-field cloth-slider-box">
              <span>重力强度</span>
              <input
                type="range"
                min={0}
                max={100}
                step={1}
                value={gravity}
                onChange={(e) => setGravity(Number(e.target.value))}
                aria-label="重力强度"
              />
              <span className="cloth-slider-val">{gravity}</span>
            </label>

            <button type="button" className="shockwave-btn" onClick={triggerGust}>
              <Wind size={12} />
              吹一阵强风
            </button>

            <button
              type="button"
              className={`dock-icon-btn ${hooksReleased ? 'released' : ''}`}
              onClick={releaseAllHooks}
              disabled={hooksReleased}
            >
              <Unlock size={13} />
              松开挂钩（自由落体）
            </button>

            <button type="button" className="dock-icon-btn" onClick={resetCloth}>
              <RotateCcw size={13} />
              重置完整布料
            </button>
          </div>
        </div>

        <div
          className={`cloth-stage mode-${tool} ${isDragging ? 'active-drag' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
        >
          <canvas ref={canvasRef} className="cloth-canvas" aria-hidden="true" />

          <div className="cloth-hud-top">
            <span className="cloth-chip">
              <span className={`cloth-chip-dot ${tool === 'cut' ? 'cut' : ''}`} />
              {tool === 'grab'
                ? '抓手拉扯模式 · 按住拽动甩飞，大力拉扯可自然撕裂'
                : '剪刀撕裂模式 · 按住划过布料即可精准剪断纤维'}
            </span>

            <span className="cloth-chip">
              <Sparkles size={12} color="#ff5b37" />
              网格完整度 {integrityPct}% · 已断纤维 {severedCount} 根
            </span>
          </div>

          <div className="cloth-hud-bottom">
            <span className="cloth-chip">
              VERLET 28×17 MESH · 5 SOLVER ITERATIONS · {hooksReleased ? 'HOOKS RELEASED' : '10 ANCHOR PINS'}
            </span>
            <span className="cloth-chip">
              张力高亮：冷银（松弛）→ 琥珀（拉伸）→ 朱红（临界撕裂）
            </span>
          </div>
        </div>

        <div className="cloth-hint-row">
          <span>小技巧：切到「剪刀撕裂模式」斜划几道口子，再点「吹一阵强风」观察碎布片在乱流中的真实飘动！</span>
          <span>点击「松开挂钩（自由落体）」可让整块布料从金属导轨脱落并自然堆叠在地面。</span>
        </div>
      </div>
    </section>
  );
}
