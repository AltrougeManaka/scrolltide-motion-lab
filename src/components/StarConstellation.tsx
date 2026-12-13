import { useCallback, useEffect, useRef, useState } from 'react';
import { Magnet, Radio, RotateCcw, Sparkles, Triangle, Wind } from 'lucide-react';
import './StarConstellation.css';

type PointerMode = 'attract' | 'repel';
type StarTone = 'ivory' | 'cyan' | 'gold' | 'vermilion';

interface StarNode {
  // Drifting equilibrium anchor (spring rest position)
  ax: number;
  ay: number;
  avx: number;
  avy: number;
  // Live elastic position & spring velocity
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  twinklePhase: number;
  twinkleSpeed: number;
  tone: StarTone;
  energy: number;
}

interface DustStar {
  nx: number;
  ny: number;
  r: number;
  alpha: number;
  phase: number;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  speed: number;
  alpha: number;
  pushed: Uint8Array;
}

const STAR_COUNT = 95;
const DUST_COUNT = 72;

const STAR_PALETTE: Record<StarTone, { core: string; rgb: string }> = {
  ivory: { core: '#f8fafc', rgb: '226, 236, 248' },
  cyan: { core: '#bae6fd', rgb: '56, 189, 248' },
  gold: { core: '#fef08a', rgb: '245, 185, 66' },
  vermilion: { core: '#fdba74', rgb: '255, 126, 86' },
};

function createStars(w: number, h: number): StarNode[] {
  const stars: StarNode[] = [];
  const pad = 28;
  const spanW = Math.max(80, w - pad * 2);
  const spanH = Math.max(80, h - pad * 2);

  for (let i = 0; i < STAR_COUNT; i++) {
    const ax = pad + Math.random() * spanW;
    const ay = pad + Math.random() * spanH;
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.24 + Math.random() * 0.42;

    const r = Math.random();
    let tone: StarTone = 'ivory';
    if (r < 0.48) tone = 'ivory';
    else if (r < 0.78) tone = 'cyan';
    else if (r < 0.94) tone = 'gold';
    else tone = 'vermilion';

    const isBright = i % 9 === 0;
    stars.push({
      ax,
      ay,
      avx: Math.cos(angle) * speed,
      avy: Math.sin(angle) * speed,
      x: ax,
      y: ay,
      vx: 0,
      vy: 0,
      radius: isBright ? 2.4 + Math.random() * 1.15 : 1.15 + Math.random() * 1.1,
      twinklePhase: Math.random() * Math.PI * 2,
      twinkleSpeed: 1.2 + Math.random() * 2.2,
      tone,
      energy: 0,
    });
  }
  return stars;
}

function createDust(): DustStar[] {
  const list: DustStar[] = [];
  for (let i = 0; i < DUST_COUNT; i++) {
    list.push({
      nx: Math.random(),
      ny: Math.random(),
      r: 0.55 + Math.random() * 0.95,
      alpha: 0.14 + Math.random() * 0.34,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return list;
}

export function StarConstellation() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [pointerMode, setPointerMode] = useState<PointerMode>('attract');
  const [linkDist, setLinkDist] = useState<number>(135);
  const [driftSpeed, setDriftSpeed] = useState<number>(1.0);
  const [showTriangles, setShowTriangles] = useState<boolean>(true);
  const [stats, setStats] = useState<{ edges: number; triangles: number; pulses: number }>({
    edges: 0,
    triangles: 0,
    pulses: 0,
  });

  const simRef = useRef({
    inView: true,
    pointerMode: 'attract' as PointerMode,
    linkDist: 135,
    driftSpeed: 1.0,
    showTriangles: true,
    width: 960,
    height: 540,
    stars: [] as StarNode[],
    dust: createDust(),
    waves: [] as Shockwave[],
    pulseTotal: 0,
    pointerInside: false,
    mx: 0,
    my: 0,
  });

  simRef.current.pointerMode = pointerMode;
  simRef.current.linkDist = linkDist;
  simRef.current.driftSpeed = driftSpeed;
  simRef.current.showTriangles = showTriangles;

  const spawnShockwave = useCallback((x: number, y: number) => {
    const sim = simRef.current;
    sim.waves.push({
      x,
      y,
      radius: 8,
      maxRadius: Math.hypot(sim.width, sim.height) * 0.52,
      speed: 360,
      alpha: 1,
      pushed: new Uint8Array(STAR_COUNT),
    });
    if (sim.waves.length > 8) sim.waves.shift();
    sim.pulseTotal += 1;
    setStats((prev) => ({ ...prev, pulses: sim.pulseTotal }));
  }, []);

  const resetStarfield = useCallback(() => {
    const sim = simRef.current;
    sim.stars = createStars(sim.width, sim.height);
    sim.waves = [];
    spawnShockwave(sim.width * 0.5, sim.height * 0.5);
  }, [spawnShockwave]);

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

  // Main HiDPI 60fps Constellation Topology & Spring Shockwave Engine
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
        sim.stars = createStars(w, h);
      } else if (prevW > 0 && prevH > 0) {
        const sx = w / prevW;
        const sy = h / prevH;
        for (let i = 0; i < sim.stars.length; i++) {
          const s = sim.stars[i];
          s.ax *= sx;
          s.ay *= sy;
          s.x *= sx;
          s.y *= sy;
        }
      }
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Pre-allocated adjacency structures for fast O(N^2) edges + 3-cliques
    const adjMatrix = new Uint8Array(STAR_COUNT * STAR_COUNT);
    const adjDist = new Float32Array(STAR_COUNT * STAR_COUNT);
    const neighbors: number[][] = Array.from({ length: STAR_COUNT }, () => []);

    let rafId = 0;
    let lastTime = performance.now();
    let lastHudSync = 0;

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      if (sim.inView) {
        const w = sim.width;
        const h = sim.height;
        const dtScale = rawDt * 60;
        const t = now * 0.001;
        const stars = sim.stars;
        const n = stars.length;
        const maxDist = sim.linkDist;
        const maxDistSq = maxDist * maxDist;
        const driftMul = sim.driftSpeed;

        // 1. Update expanding golden shockwave rings
        for (let wIdx = sim.waves.length - 1; wIdx >= 0; wIdx--) {
          const wave = sim.waves[wIdx];
          wave.radius += wave.speed * rawDt;
          wave.alpha = Math.max(0, 1 - wave.radius / wave.maxRadius);
          if (wave.alpha <= 0.015 || wave.radius >= wave.maxRadius) {
            sim.waves.splice(wIdx, 1);
          }
        }

        // 2. Update star anchor drift, pointer attraction/repulsion, shockwave radial impulse & spring recovery
        const springK = 0.024;
        const damping = Math.pow(0.89, dtScale);
        const pointerRadius = sim.pointerMode === 'attract' ? Math.max(155, maxDist * 1.15) : 165;
        const pointerRadiusSq = pointerRadius * pointerRadius;

        for (let i = 0; i < n; i++) {
          const s = stars[i];

          // Base anchor drift with soft boundary reflection
          if (driftMul > 0) {
            s.ax += s.avx * driftMul * dtScale;
            s.ay += s.avy * driftMul * dtScale;

            if (s.ax < 18) {
              s.ax = 18;
              s.avx = Math.abs(s.avx);
            } else if (s.ax > w - 18) {
              s.ax = w - 18;
              s.avx = -Math.abs(s.avx);
            }
            if (s.ay < 18) {
              s.ay = 18;
              s.avy = Math.abs(s.avy);
            } else if (s.ay > h - 18) {
              s.ay = h - 18;
              s.avy = -Math.abs(s.avy);
            }
          }

          // Hookean spring pulling live star smoothly back to its drifting anchor
          let fx = (s.ax - s.x) * springK;
          let fy = (s.ay - s.y) * springK;

          // Pointer interaction: gentle gravitational pull or repulsion field
          if (sim.pointerInside) {
            const dx = sim.mx - s.x;
            const dy = sim.my - s.y;
            const dSq = dx * dx + dy * dy;
            if (dSq > 1 && dSq < pointerRadiusSq) {
              const dist = Math.sqrt(dSq);
              const falloff = 1 - dist / pointerRadius;
              if (sim.pointerMode === 'attract') {
                // Soft orbital/gravitational pull that settles neatly around the cursor
                const pull = falloff * (dist > 28 ? 0.42 : -0.14);
                fx += (dx / dist) * pull;
                fy += (dy / dist) * pull;
                s.energy = Math.max(s.energy, falloff * 0.55);
              } else {
                const push = falloff * falloff * 2.1;
                fx -= (dx / dist) * push;
                fy -= (dy / dist) * push;
                s.energy = Math.max(s.energy, falloff * 0.65);
              }
            }
          }

          // Shockwave wavefront radial push (once per wave per star, crisp elastic kick)
          for (let wIdx = 0; wIdx < sim.waves.length; wIdx++) {
            const wave = sim.waves[wIdx];
            if (wave.pushed[i]) continue;
            const dx = s.x - wave.x;
            const dy = s.y - wave.y;
            const dist = Math.hypot(dx, dy);
            if (Math.abs(dist - wave.radius) < 26) {
              wave.pushed[i] = 1;
              const inv = dist > 0.001 ? 1 / dist : 0;
              const strength = (0.35 + 0.65 * wave.alpha) * 11.5;
              s.vx += (dist > 0.001 ? dx * inv : Math.cos(i)) * strength;
              s.vy += (dist > 0.001 ? dy * inv : Math.sin(i)) * strength;
              s.energy = 1;
            }
          }

          s.vx = (s.vx + fx * dtScale) * damping;
          s.vy = (s.vy + fy * dtScale) * damping;
          s.x += (s.vx + s.avx * driftMul) * dtScale;
          s.y += (s.vy + s.avy * driftMul) * dtScale;

          // Keep live star gracefully inside canvas bounds
          if (s.x < 8) {
            s.x = 8;
            s.vx = Math.abs(s.vx) * 0.5;
          } else if (s.x > w - 8) {
            s.x = w - 8;
            s.vx = -Math.abs(s.vx) * 0.5;
          }
          if (s.y < 8) {
            s.y = 8;
            s.vy = Math.abs(s.vy) * 0.5;
          } else if (s.y > h - 8) {
            s.y = h - 8;
            s.vy = -Math.abs(s.vy) * 0.5;
          }

          s.energy *= Math.pow(0.14, rawDt);
        }

        // 3. Build proximity graph adjacency list & matrix
        adjMatrix.fill(0);
        for (let i = 0; i < n; i++) {
          neighbors[i].length = 0;
        }

        let edgeCount = 0;
        for (let i = 0; i < n; i++) {
          const a = stars[i];
          for (let j = i + 1; j < n; j++) {
            const b = stars[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const dSq = dx * dx + dy * dy;
            if (dSq < maxDistSq) {
              const dist = Math.sqrt(dSq);
              adjMatrix[i * n + j] = 1;
              adjDist[i * n + j] = dist;
              neighbors[i].push(j);
              edgeCount++;
            }
          }
        }

        // --- RENDERING ---
        // Deep astronomical observatory sky gradient
        const sky = ctx.createRadialGradient(w * 0.48, h * 0.42, 24, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
        sky.addColorStop(0, '#0d1627');
        sky.addColorStop(0.55, '#060a13');
        sky.addColorStop(1, '#030408');
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, w, h);

        // Faint celestial astrolabe rings & crosshairs for architectural depth
        ctx.save();
        ctx.strokeStyle = 'rgba(148, 178, 214, 0.045)';
        ctx.lineWidth = 1;
        const cx = w * 0.5;
        const cy = h * 0.5;
        const baseR = Math.min(w, h) * 0.28;
        ctx.beginPath();
        ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, baseR * 1.52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - baseR * 1.65, cy);
        ctx.lineTo(cx + baseR * 1.65, cy);
        ctx.moveTo(cx, cy - baseR * 1.65);
        ctx.lineTo(cx, cy + baseR * 1.65);
        ctx.stroke();
        ctx.restore();

        // Distant micro-stardust background
        for (let i = 0; i < sim.dust.length; i++) {
          const d = sim.dust[i];
          const tw = 0.65 + 0.35 * Math.sin(t * 0.9 + d.phase);
          ctx.fillStyle = `rgba(196, 218, 244, ${(d.alpha * tw).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(d.nx * w, d.ny * h, d.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // 4. Delicate translucent proximity triangles (3-cliques)
        let triCount = 0;
        if (sim.showTriangles) {
          for (let i = 0; i < n; i++) {
            const list = neighbors[i];
            const len = list.length;
            if (len < 2) continue;
            const a = stars[i];
            for (let p = 0; p < len; p++) {
              const j = list[p];
              const b = stars[j];
              const dAB = adjDist[i * n + j];
              for (let q = p + 1; q < len; q++) {
                const k = list[q];
                if (adjMatrix[j * n + k]) {
                  triCount++;
                  const c = stars[k];
                  const dAC = adjDist[i * n + k];
                  const dBC = adjDist[j * n + k];
                  const maxEdge = Math.max(dAB, dAC, dBC);
                  const proximity = Math.max(0, 1 - maxEdge / maxDist);
                  const energyAvg = (a.energy + b.energy + c.energy) * 0.333;
                  const fillAlpha = (0.018 + proximity * proximity * 0.088) * (1 + energyAvg * 1.45);

                  ctx.beginPath();
                  ctx.moveTo(a.x, a.y);
                  ctx.lineTo(b.x, b.y);
                  ctx.lineTo(c.x, c.y);
                  ctx.closePath();

                  if (energyAvg > 0.2) {
                    ctx.fillStyle = `rgba(246, 194, 78, ${Math.min(0.22, fillAlpha).toFixed(3)})`;
                  } else {
                    ctx.fillStyle = `rgba(92, 198, 250, ${Math.min(0.14, fillAlpha).toFixed(3)})`;
                  }
                  ctx.fill();
                }
              }
            }
          }
        }

        // 5. Distance-faded glowing constellation edges
        ctx.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const a = stars[i];
          const list = neighbors[i];
          for (let p = 0; p < list.length; p++) {
            const j = list[p];
            const b = stars[j];
            const dist = adjDist[i * n + j];
            const fade = Math.pow(1 - dist / maxDist, 1.35);
            const energyBoost = Math.max(a.energy, b.energy);
            const alpha = Math.min(0.88, fade * 0.56 + energyBoost * fade * 0.36);

            if (energyBoost > 0.28) {
              ctx.strokeStyle = `rgba(248, 206, 102, ${alpha.toFixed(3)})`;
              ctx.lineWidth = 0.8 + fade * 0.9 + energyBoost * 0.5;
            } else {
              ctx.strokeStyle = `rgba(148, 214, 252, ${alpha.toFixed(3)})`;
              ctx.lineWidth = 0.65 + fade * 0.85;
            }
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        // 6. Pointer tether lines (in attract mode) & pointer field beacon
        if (sim.pointerInside) {
          if (sim.pointerMode === 'attract') {
            for (let i = 0; i < n; i++) {
              const s = stars[i];
              const dx = s.x - sim.mx;
              const dy = s.y - sim.my;
              const dSq = dx * dx + dy * dy;
              if (dSq < pointerRadiusSq) {
                const dist = Math.sqrt(dSq);
                const fade = Math.pow(1 - dist / pointerRadius, 1.25);
                ctx.strokeStyle = `rgba(248, 204, 104, ${(fade * 0.72).toFixed(3)})`;
                ctx.lineWidth = 0.8 + fade * 1.1;
                ctx.beginPath();
                ctx.moveTo(sim.mx, sim.my);
                ctx.lineTo(s.x, s.y);
                ctx.stroke();
              }
            }
          }

          const rgb = sim.pointerMode === 'attract' ? '245, 194, 78' : '255, 91, 55';
          const halo = ctx.createRadialGradient(sim.mx, sim.my, 2, sim.mx, sim.my, 58);
          halo.addColorStop(0, `rgba(${rgb}, 0.24)`);
          halo.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(sim.mx, sim.my, 58, 0, Math.PI * 2);
          ctx.fill();

          ctx.save();
          ctx.beginPath();
          ctx.arc(sim.mx, sim.my, sim.pointerMode === 'attract' ? 16 : 28, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${rgb}, 0.62)`;
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.restore();
        }

        // 7. Smooth golden expanding shockwave rings
        for (let wIdx = 0; wIdx < sim.waves.length; wIdx++) {
          const wave = sim.waves[wIdx];
          ctx.save();
          ctx.beginPath();
          ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(252, 211, 102, ${(wave.alpha * 0.88).toFixed(3)})`;
          ctx.lineWidth = 2.2 * wave.alpha + 0.8;
          ctx.shadowColor = 'rgba(245, 180, 56, 0.85)';
          ctx.shadowBlur = 16;
          ctx.stroke();

          if (wave.radius > 22) {
            ctx.beginPath();
            ctx.arc(wave.x, wave.y, wave.radius - 18, 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(255, 232, 158, ${(wave.alpha * 0.36).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.shadowBlur = 0;
            ctx.stroke();
          }
          ctx.restore();
        }

        // 8. Luminous star nodes with soft corona halo & twinkle
        for (let i = 0; i < n; i++) {
          const s = stars[i];
          const pal = STAR_PALETTE[s.tone];
          const twinkle = 0.78 + 0.22 * Math.sin(t * s.twinkleSpeed + s.twinklePhase);
          const glowR = s.radius * (3.6 + s.energy * 3.2);

          const corona = ctx.createRadialGradient(s.x, s.y, 0.2, s.x, s.y, glowR);
          if (s.energy > 0.25) {
            corona.addColorStop(0, `rgba(255, 236, 170, ${(0.85 * twinkle).toFixed(3)})`);
            corona.addColorStop(0.45, `rgba(245, 185, 66, ${(0.34 * twinkle).toFixed(3)})`);
            corona.addColorStop(1, 'rgba(245, 185, 66, 0)');
          } else {
            corona.addColorStop(0, `rgba(${pal.rgb}, ${(0.72 * twinkle).toFixed(3)})`);
            corona.addColorStop(0.45, `rgba(${pal.rgb}, ${(0.22 * twinkle).toFixed(3)})`);
            corona.addColorStop(1, `rgba(${pal.rgb}, 0)`);
          }
          ctx.fillStyle = corona;
          ctx.beginPath();
          ctx.arc(s.x, s.y, glowR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = s.energy > 0.35 ? '#fffbeb' : pal.core;
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.radius * (0.9 + s.energy * 0.35), 0, Math.PI * 2);
          ctx.fill();
        }

        // Throttled live topology stats readout (~3Hz)
        if (now - lastHudSync > 320) {
          lastHudSync = now;
          const nextEdges = edgeCount;
          const nextTris = triCount;
          const nextPulses = sim.pulseTotal;
          setStats((prev) =>
            prev.edges === nextEdges && prev.triangles === nextTris && prev.pulses === nextPulses
              ? prev
              : { edges: nextEdges, triangles: nextTris, pulses: nextPulses }
          );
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

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sim = simRef.current;
    sim.mx = e.clientX - rect.left;
    sim.my = e.clientY - rect.top;
    sim.pointerInside = true;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sim = simRef.current;
    sim.mx = x;
    sim.my = y;
    sim.pointerInside = true;
    spawnShockwave(x, y);
  };

  const handlePointerLeave = () => {
    simRef.current.pointerInside = false;
  };

  return (
    <section ref={sectionRef} id="constellation" className="constellation-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 42 / 邻近拓扑连线与引力星网 · CONSTELLATION NETWORK</div>
            <h2 className="specimen-title">
              交互式引力星网 <span className="serif-italic">Constellation Net</span>
            </h2>
          </div>
          <p className="specimen-desc">
            95 颗发光星体节点在深空画布中缓慢漂移，实时构建距离衰减星座连线与半透明三元闭环三角面（3-Cliques）；指针轻拂即可牵引或推开星群，点击更能引爆金色星震波纹并触发弹性回弹。
          </p>
        </div>

        <div className="constellation-toolbar">
          <div className="constellation-mode-group">
            <span className="constellation-group-label">点击波纹 / 指针模式</span>
            <div className="mode-pills" role="tablist" aria-label="指针交互模式">
              <button
                type="button"
                role="tab"
                aria-selected={pointerMode === 'attract'}
                className={`mode-pill ${pointerMode === 'attract' ? 'active' : ''}`}
                onClick={() => setPointerMode('attract')}
              >
                <Magnet size={12} />
                引力连线
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={pointerMode === 'repel'}
                className={`mode-pill ${pointerMode === 'repel' ? 'repel-active' : ''}`}
                onClick={() => setPointerMode('repel')}
              >
                <Wind size={12} />
                斥力推开
              </button>
            </div>
          </div>

          <div className="constellation-actions">
            <button
              type="button"
              className={`dock-icon-btn ${showTriangles ? 'active' : ''}`}
              aria-pressed={showTriangles}
              onClick={() => setShowTriangles((v) => !v)}
            >
              <Triangle size={13} />
              显示三角面：{showTriangles ? '开' : '关'}
            </button>

            <button
              type="button"
              className="dock-icon-btn"
              onClick={() => spawnShockwave(simRef.current.width * 0.5, simRef.current.height * 0.5)}
            >
              <Radio size={13} />
              释放星震波纹
            </button>

            <button type="button" className="dock-icon-btn" onClick={resetStarfield}>
              <RotateCcw size={13} />
              重置星图
            </button>
          </div>
        </div>

        <div
          className={`constellation-stage mode-${pointerMode}`}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerLeave={handlePointerLeave}
        >
          <canvas ref={canvasRef} className="constellation-canvas" aria-hidden="true" />

          <div className="constellation-hud-top">
            <span className="constellation-chip">
              <span className={`constellation-chip-dot ${pointerMode}`} />
              {pointerMode === 'attract'
                ? '引力连线模式 · 悬停吸附星体成网 · 点击释放金色冲击波'
                : '斥力推开模式 · 划过形成引力空洞 · 点击释放金色冲击波'}
            </span>

            <span className="constellation-chip">
              <Sparkles size={12} color="#f5b942" />
              {STAR_COUNT} STARS · 连线 {stats.edges} · 三角面 {showTriangles ? stats.triangles : 0}
            </span>
          </div>

          <div className="constellation-hud-bottom">
            <span className="constellation-chip">
              PROXIMITY GRAPH · 3-CLIQUE FACETS · HOOKEAN SPRING RECOVERY
            </span>
            <span className="constellation-chip">
              阈值 {linkDist}px · 漂移 {driftSpeed.toFixed(1)}x · 星震 {stats.pulses} 次
            </span>
          </div>
        </div>

        <div className="constellation-controls-bar">
          <div className="constellation-sliders">
            <label className="slider-field">
              <span>连线距离</span>
              <input
                type="range"
                min={70}
                max={210}
                step={5}
                value={linkDist}
                onChange={(e) => setLinkDist(Number(e.target.value))}
                aria-label="连线距离"
              />
              <span className="constellation-slider-val">{linkDist}px</span>
            </label>

            <label className="slider-field">
              <span>漂移速度</span>
              <input
                type="range"
                min={0}
                max={2.5}
                step={0.1}
                value={driftSpeed}
                onChange={(e) => setDriftSpeed(Number(e.target.value))}
                aria-label="漂移速度"
              />
              <span className="constellation-slider-val">{driftSpeed.toFixed(1)}x</span>
            </label>
          </div>

          <div className="constellation-meta">
            <span>{STAR_COUNT} 颗深空星体</span>
            <span>·</span>
            <span>胡克弹性锚点回弹</span>
          </div>
        </div>

        <div className="constellation-hint-row">
          <span>玩法建议：把「连线距离」调高至 180px 并开启三角面，再点击画布引爆星震，观察拓扑晶体面瞬间震碎又温柔重聚。</span>
          <span>支持在「引力连线」与「斥力推开」间随时切换，画布离屏后自动休眠以节省算力。</span>
        </div>
      </div>
    </section>
  );
}
