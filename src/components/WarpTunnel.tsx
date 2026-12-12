import { useEffect, useRef, useState } from 'react';
import { Compass, Gauge, Pause, Play, Zap } from 'lucide-react';
import './WarpTunnel.css';

type WarpTheme = 'blue' | 'gold' | 'crimson';

interface Star3D {
  x: number;
  y: number;
  z: number;
  speedMul: number;
  size: number;
  brightness: number;
  tint: number;
  chromaCandidate: boolean;
}

interface PulseRing {
  radius: number;
  alpha: number;
  speed: number;
}

interface ThemePalette {
  label: string;
  voidInner: string;
  voidOuter: string;
  coreGlow: string;
  coreRing: string;
  starLow: [number, number, number];
  starHigh: [number, number, number];
  chromaA: string;
  chromaB: string;
  reticle: string;
  reticleHot: string;
}

const STAR_COUNT = 960;
const MIN_Z = 0.05;
const MAX_Z = 1.0;
const BOOST_TARGET_WARP = 14.0;

const THEME_PALETTES: Record<WarpTheme, ThemePalette> = {
  blue: {
    label: '星海冰蓝 · Hyper Blue',
    voidInner: '#081326',
    voidOuter: '#020409',
    coreGlow: 'rgba(56, 189, 248, 0.28)',
    coreRing: 'rgba(125, 211, 252, 0.5)',
    starLow: [96, 188, 255],
    starHigh: [236, 248, 255],
    chromaA: 'rgba(56, 189, 248, 0.62)',
    chromaB: 'rgba(255, 102, 128, 0.46)',
    reticle: 'rgba(125, 211, 252, 0.42)',
    reticleHot: 'rgba(224, 242, 254, 0.85)',
  },
  gold: {
    label: '熔金跃迁 · Solar Gold',
    voidInner: '#1f1407',
    voidOuter: '#060402',
    coreGlow: 'rgba(245, 158, 11, 0.30)',
    coreRing: 'rgba(253, 230, 138, 0.5)',
    starLow: [245, 166, 48],
    starHigh: [255, 249, 224],
    chromaA: 'rgba(251, 191, 36, 0.65)',
    chromaB: 'rgba(255, 84, 54, 0.48)',
    reticle: 'rgba(253, 230, 138, 0.42)',
    reticleHot: 'rgba(255, 248, 214, 0.88)',
  },
  crimson: {
    label: '红移脉冲 · Crimson Shift',
    voidInner: '#21090e',
    voidOuter: '#060204',
    coreGlow: 'rgba(255, 91, 55, 0.30)',
    coreRing: 'rgba(253, 164, 175, 0.5)',
    starLow: [255, 91, 55],
    starHigh: [255, 238, 234],
    chromaA: 'rgba(255, 76, 76, 0.65)',
    chromaB: 'rgba(56, 189, 248, 0.44)',
    reticle: 'rgba(255, 126, 98, 0.45)',
    reticleHot: 'rgba(255, 228, 224, 0.88)',
  },
};

const THEME_KEYS: WarpTheme[] = ['blue', 'gold', 'crimson'];

function spawnStar(initialSpread: boolean): Star3D {
  const angle = Math.random() * Math.PI * 2;
  // Bias slightly away from the exact vanishing center so the core tunnel stays clean
  const dist = 0.08 + Math.pow(Math.random(), 0.72) * 1.48;
  const z = initialSpread ? MIN_Z + Math.random() * (MAX_Z - MIN_Z) : 0.82 + Math.random() * 0.18;
  return {
    x: Math.cos(angle) * dist,
    y: Math.sin(angle) * dist,
    z,
    speedMul: 0.68 + Math.random() * 0.76,
    size: 0.75 + Math.random() * 1.65,
    brightness: 0.48 + Math.random() * 0.52,
    tint: Math.random(),
    chromaCandidate: Math.random() < 0.38,
  };
}

export function WarpTunnel() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [theme, setTheme] = useState<WarpTheme>('blue');
  const [cruiseSpeed, setCruiseSpeed] = useState<number>(1.0);
  const [paused, setPaused] = useState<boolean>(false);
  const [isBoosting, setIsBoosting] = useState<boolean>(false);
  const [hudWarp, setHudWarp] = useState<number>(1.0);
  const [hudLightspeed, setHudLightspeed] = useState<number>(7);

  const simRef = useRef({
    inView: true,
    theme: 'blue' as WarpTheme,
    cruiseSpeed: 1.0,
    paused: false,
    boostHeldBtn: false,
    boostHeldCanvas: false,
    warpFactor: 1.0,
    boostProgress: 0,
    width: 960,
    height: 540,
    pointerInside: false,
    targetNormX: 0,
    targetNormY: 0,
    vpNormX: 0,
    vpNormY: 0,
    stars: [] as Star3D[],
    rings: [] as PulseRing[],
    ringCooldown: 0,
    lastHudSync: 0,
  });

  simRef.current.theme = theme;
  simRef.current.cruiseSpeed = cruiseSpeed;
  simRef.current.paused = paused;

  const updateBoostVisualState = () => {
    const sim = simRef.current;
    setIsBoosting(sim.boostHeldBtn || sim.boostHeldCanvas);
  };

  // Global release safety so holding the boost button or canvas never sticks
  useEffect(() => {
    const releaseAllBoost = () => {
      const sim = simRef.current;
      if (sim.boostHeldBtn || sim.boostHeldCanvas) {
        sim.boostHeldBtn = false;
        sim.boostHeldCanvas = false;
        setIsBoosting(false);
      }
    };
    window.addEventListener('pointerup', releaseAllBoost);
    window.addEventListener('pointercancel', releaseAllBoost);
    window.addEventListener('blur', releaseAllBoost);
    return () => {
      window.removeEventListener('pointerup', releaseAllBoost);
      window.removeEventListener('pointercancel', releaseAllBoost);
      window.removeEventListener('blur', releaseAllBoost);
    };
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

  // Main HiDPI 3D Perspective Warp Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = simRef.current;
    if (sim.stars.length === 0) {
      const list: Star3D[] = [];
      for (let i = 0; i < STAR_COUNT; i++) {
        list.push(spawnStar(true));
      }
      sim.stars = list;
    }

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
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      if (sim.inView) {
        const w = sim.width;
        const h = sim.height;
        const palette = THEME_PALETTES[sim.theme];
        const holdingBoost = (sim.boostHeldBtn || sim.boostHeldCanvas) && !sim.paused;

        // Smooth acceleration surge to 14.0x on hold, graceful deceleration on release
        const targetWarp = holdingBoost ? BOOST_TARGET_WARP : sim.cruiseSpeed;
        if (!sim.paused) {
          const easeRate = holdingBoost ? 3.8 : 2.6;
          sim.warpFactor += (targetWarp - sim.warpFactor) * Math.min(1, dt * easeRate);
        }

        const normBoost = Math.max(
          0,
          Math.min(1, (sim.warpFactor - Math.min(sim.cruiseSpeed, 1.5)) / (BOOST_TARGET_WARP - 1.0))
        );
        sim.boostProgress = normBoost;

        // Throttled cockpit telemetry sync (~14fps)
        if (now - sim.lastHudSync > 70) {
          sim.lastHudSync = now;
          const roundedWarp = Math.round(sim.warpFactor * 10) / 10;
          const pct = Math.min(100, Math.round((sim.warpFactor / BOOST_TARGET_WARP) * 100));
          setHudWarp(roundedWarp);
          setHudLightspeed(pct);
        }

        // Gentle vanishing point steering by cursor (or subtle drift when idle)
        const t = now * 0.001;
        const desiredX = sim.pointerInside ? sim.targetNormX : Math.sin(t * 0.42) * 0.22;
        const desiredY = sim.pointerInside ? sim.targetNormY : Math.cos(t * 0.31) * 0.16;
        if (!sim.paused) {
          sim.vpNormX += (desiredX - sim.vpNormX) * Math.min(1, dt * 4.5);
          sim.vpNormY += (desiredY - sim.vpNormY) * Math.min(1, dt * 4.5);
        }

        // Subtle camera micro-vibration at high warp
        const shakeIntensity = normBoost > 0.12 && !sim.paused ? Math.pow(normBoost, 2) * 4.2 : 0;
        const shakeX = shakeIntensity > 0 ? Math.sin(t * 78) * shakeIntensity * 0.6 + (Math.random() - 0.5) * shakeIntensity : 0;
        const shakeY = shakeIntensity > 0 ? Math.cos(t * 64) * shakeIntensity * 0.6 + (Math.random() - 0.5) * shakeIntensity : 0;

        const vpX = w * 0.5 + sim.vpNormX * w * 0.16 + shakeX;
        const vpY = h * 0.5 + sim.vpNormY * h * 0.14 + shakeY;

        // Subtle tunnel FOV expansion during hyperspace surge
        const fov = Math.min(w, h) * (0.48 + normBoost * 0.24);
        const dzBase = sim.paused ? 0 : dt * (0.145 * sim.warpFactor);

        // Emit subtle radial hyperspace shockwave rings while surging
        if (!sim.paused && normBoost > 0.35) {
          sim.ringCooldown -= dt;
          if (sim.ringCooldown <= 0 && sim.rings.length < 6) {
            sim.rings.push({
              radius: 18,
              alpha: 0.24 + normBoost * 0.22,
              speed: 420 + normBoost * 780,
            });
            sim.ringCooldown = 0.22 - normBoost * 0.09;
          }
        }

        // 1. Deep-space backdrop with vanishing-point core nebula
        const bgGrad = ctx.createRadialGradient(
          vpX,
          vpY,
          8,
          vpX,
          vpY,
          Math.max(w, h) * 0.85
        );
        bgGrad.addColorStop(0, palette.voidInner);
        bgGrad.addColorStop(0.55, palette.voidOuter);
        bgGrad.addColorStop(1, '#010205');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Hyperspace tunnel bloom aura behind vanishing point
        const bloomRadius = Math.max(w, h) * (0.24 + normBoost * 0.34);
        const coreGrad = ctx.createRadialGradient(vpX, vpY, 0, vpX, vpY, bloomRadius);
        coreGrad.addColorStop(0, palette.coreGlow);
        coreGrad.addColorStop(0.45, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = coreGrad;
        ctx.fillRect(0, 0, w, h);

        // 2. Expanding hyperspace shock rings
        for (let i = sim.rings.length - 1; i >= 0; i--) {
          const ring = sim.rings[i];
          if (!sim.paused) {
            ring.radius += ring.speed * dt;
            ring.alpha *= 0.945;
          }
          if (ring.alpha < 0.015 || ring.radius > Math.max(w, h) * 0.95) {
            sim.rings.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.beginPath();
          ctx.arc(vpX, vpY, ring.radius, 0, Math.PI * 2);
          ctx.strokeStyle = palette.coreRing;
          ctx.globalAlpha = ring.alpha;
          ctx.lineWidth = 1.2 + normBoost * 1.4;
          ctx.stroke();
          ctx.restore();
        }

        // 3. 3D Starfield with perspective velocity-elongated streaks + RGB chromatic split
        const stars = sim.stars;
        const chromaStrength = Math.max(0, Math.min(1, (sim.warpFactor - 2.8) / 9.2));
        const streakDepthFactor = 0.014 + Math.pow(sim.warpFactor, 1.15) * 0.019;

        ctx.lineCap = 'round';
        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          if (!sim.paused) {
            s.z -= dzBase * s.speedMul;
            if (s.z <= MIN_Z) {
              const respawn = spawnStar(false);
              s.x = respawn.x;
              s.y = respawn.y;
              s.z = respawn.z;
              s.speedMul = respawn.speedMul;
              s.size = respawn.size;
              s.brightness = respawn.brightness;
              s.tint = respawn.tint;
              s.chromaCandidate = respawn.chromaCandidate;
            }
          }

          const invZ = 1 / s.z;
          const sx = vpX + s.x * fov * invZ;
          const sy = vpY + s.y * fov * invZ;

          // Cull offscreen stars after passing outside margin
          if (sx < -120 || sx > w + 120 || sy < -120 || sy > h + 120) {
            if (!sim.paused && s.z < 0.35) {
              const respawn = spawnStar(false);
              s.x = respawn.x;
              s.y = respawn.y;
              s.z = respawn.z;
            }
            continue;
          }

          // Depth-based brightness and width
          const depthRatio = Math.max(0, Math.min(1, (MAX_Z - s.z) / (MAX_Z - MIN_Z)));
          const alpha = Math.min(1, (0.14 + Math.pow(depthRatio, 1.35) * 0.86) * s.brightness);
          const tailZ = Math.min(MAX_Z + 0.12, s.z + streakDepthFactor * s.speedMul);
          const invTailZ = 1 / tailZ;
          const tx = vpX + s.x * fov * invTailZ;
          const ty = vpY + s.y * fov * invTailZ;

          const dx = sx - tx;
          const dy = sy - ty;
          const streakLen = Math.hypot(dx, dy);

          const mix = Math.min(1, s.tint * 0.65 + depthRatio * 0.55 + normBoost * 0.35);
          const cr = Math.round(palette.starLow[0] + (palette.starHigh[0] - palette.starLow[0]) * mix);
          const cg = Math.round(palette.starLow[1] + (palette.starHigh[1] - palette.starLow[1]) * mix);
          const cb = Math.round(palette.starLow[2] + (palette.starHigh[2] - palette.starLow[2]) * mix);
          const lineWidth = Math.max(0.65, s.size * (0.45 + depthRatio * 1.45) * (1 - normBoost * 0.12));

          // Subtle RGB chromatic streak split at high warp speed
          if (chromaStrength > 0.06 && s.chromaCandidate && s.z < 0.78 && streakLen > 4) {
            const perpX = (-dy / streakLen) * (1.2 + chromaStrength * 2.4);
            const perpY = (dx / streakLen) * (1.2 + chromaStrength * 2.4);
            const splitAlpha = alpha * chromaStrength * 0.62;

            ctx.lineWidth = Math.max(0.75, lineWidth * 0.85);
            ctx.globalAlpha = splitAlpha;

            ctx.strokeStyle = palette.chromaA;
            ctx.beginPath();
            ctx.moveTo(tx + perpX, ty + perpY);
            ctx.lineTo(sx + perpX * 1.35, sy + perpY * 1.35);
            ctx.stroke();

            ctx.strokeStyle = palette.chromaB;
            ctx.beginPath();
            ctx.moveTo(tx - perpX, ty - perpY);
            ctx.lineTo(sx - perpX * 1.35, sy - perpY * 1.35);
            ctx.stroke();

            ctx.globalAlpha = 1;
          }

          if (streakLen < 1.6) {
            ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(0.7, lineWidth * 0.62), 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${alpha.toFixed(3)})`;
            ctx.lineWidth = lineWidth;
            ctx.beginPath();
            ctx.moveTo(tx, ty);
            ctx.lineTo(sx, sy);
            ctx.stroke();

            // Hot star head pinpoint for close bright streaks
            if (depthRatio > 0.58) {
              ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.85).toFixed(3)})`;
              ctx.beginPath();
              ctx.arc(sx, sy, Math.max(0.8, lineWidth * 0.52), 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        // 4. Minimalist Cockpit Optical Reticle anchored to vanishing point
        ctx.save();
        const reticleR = 26 + normBoost * 20;
        const reticleStroke = normBoost > 0.45 ? palette.reticleHot : palette.reticle;
        ctx.strokeStyle = reticleStroke;
        ctx.lineWidth = 1;

        // Broken precision arcs around vanishing point
        const arcSpan = Math.PI * 0.28;
        for (let k = 0; k < 4; k++) {
          const baseAng = k * (Math.PI * 0.5) + Math.PI * 0.11 + normBoost * 0.35;
          ctx.beginPath();
          ctx.arc(vpX, vpY, reticleR, baseAng, baseAng + arcSpan);
          ctx.stroke();
        }

        // Micro center crosshair ticks
        const tickIn = 6 + normBoost * 3;
        const tickOut = 12 + normBoost * 6;
        ctx.beginPath();
        ctx.moveTo(vpX - tickOut, vpY);
        ctx.lineTo(vpX - tickIn, vpY);
        ctx.moveTo(vpX + tickIn, vpY);
        ctx.lineTo(vpX + tickOut, vpY);
        ctx.moveTo(vpX, vpY - tickOut);
        ctx.lineTo(vpX, vpY - tickIn);
        ctx.moveTo(vpX, vpY + tickIn);
        ctx.lineTo(vpX, vpY + tickOut);
        ctx.stroke();

        // Corner cockpit framing hairlines
        const pad = 22;
        const arm = 16;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.beginPath();
        // Top-left
        ctx.moveTo(pad, pad + arm);
        ctx.lineTo(pad, pad);
        ctx.lineTo(pad + arm, pad);
        // Top-right
        ctx.moveTo(w - pad - arm, pad);
        ctx.lineTo(w - pad, pad);
        ctx.lineTo(w - pad, pad + arm);
        // Bottom-left
        ctx.moveTo(pad, h - pad - arm);
        ctx.lineTo(pad, h - pad);
        ctx.lineTo(pad + arm, h - pad);
        // Bottom-right
        ctx.moveTo(w - pad - arm, h - pad);
        ctx.lineTo(w - pad, h - pad);
        ctx.lineTo(w - pad, h - pad - arm);
        ctx.stroke();
        ctx.restore();

        // Subtle peripheral tunnel vignette
        const vig = ctx.createRadialGradient(
          w * 0.5,
          h * 0.5,
          Math.min(w, h) * 0.3,
          w * 0.5,
          h * 0.5,
          Math.max(w, h) * 0.72
        );
        vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
        vig.addColorStop(1, `rgba(2, 4, 8, ${(0.42 + normBoost * 0.24).toFixed(2)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const updateCursorAim = (clientX: number, clientY: number, rect: DOMRect) => {
    const sim = simRef.current;
    const nx = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ny = ((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
    sim.targetNormX = Math.max(-1, Math.min(1, nx));
    sim.targetNormY = Math.max(-1, Math.min(1, ny));
    sim.pointerInside = true;
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    updateCursorAim(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
    simRef.current.boostHeldCanvas = true;
    if (simRef.current.paused) {
      setPaused(false);
    }
    updateBoostVisualState();
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    updateCursorAim(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect());
  };

  const handleStagePointerUp = () => {
    simRef.current.boostHeldCanvas = false;
    updateBoostVisualState();
  };

  const handleStagePointerLeave = () => {
    simRef.current.pointerInside = false;
    simRef.current.boostHeldCanvas = false;
    updateBoostVisualState();
  };

  const startButtonBoost = () => {
    simRef.current.boostHeldBtn = true;
    if (simRef.current.paused) {
      setPaused(false);
    }
    updateBoostVisualState();
  };

  const stopButtonBoost = () => {
    simRef.current.boostHeldBtn = false;
    updateBoostVisualState();
  };

  return (
    <section ref={sectionRef} id="warp" className="warp-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 21 / 3D 透视超空间跃迁 · HYPERSPACE WARP TUNNEL</div>
            <h2 className="specimen-title">
              曲速星际跃迁隧道 <span className="serif-italic">Hyperspace Warp</span>
            </h2>
          </div>
          <p className="specimen-desc">
            960 颗三维深空星体沿透视深度高速掠过：移动光标微调跃迁航向灭点，按住曲速引擎即可在瞬间拉伸星轨、触发高速 RGB 色散裂变与视场扩张。
          </p>
        </div>

        <div className="warp-toolbar">
          <div className="mode-pills warp-theme-pills" role="tablist" aria-label="曲速光谱主题">
            {THEME_KEYS.map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={theme === key}
                className={`mode-pill warp-theme-pill ${theme === key ? 'active' : ''}`}
                onClick={() => setTheme(key)}
              >
                <span className={`warp-swatch warp-swatch-${key}`} aria-hidden="true" />
                {THEME_PALETTES[key].label}
              </button>
            ))}
          </div>

          <div className="warp-controls-group">
            <label className="slider-field warp-slider-box">
              <span>基础巡航速度</span>
              <input
                type="range"
                min={0.4}
                max={3.0}
                step={0.1}
                value={cruiseSpeed}
                onChange={(e) => setCruiseSpeed(Number(e.target.value))}
                aria-label="基础巡航速度"
              />
              <span className="warp-slider-val">{cruiseSpeed.toFixed(1)}x</span>
            </label>

            <button
              type="button"
              className={`shockwave-btn warp-boost-btn theme-${theme} ${isBoosting ? 'engaging' : ''}`}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                startButtonBoost();
              }}
              onPointerUp={stopButtonBoost}
              onPointerCancel={stopButtonBoost}
              onKeyDown={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  e.preventDefault();
                  startButtonBoost();
                }
              }}
              onKeyUp={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  stopButtonBoost();
                }
              }}
            >
              <Zap size={13} />
              按住启动曲速跃迁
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
          className={`warp-stage theme-${theme} ${isBoosting ? 'boosting' : ''}`}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={handleStagePointerUp}
          onPointerLeave={handleStagePointerLeave}
        >
          <canvas ref={canvasRef} className="warp-canvas" aria-hidden="true" />

          <div className="warp-hud-top">
            <span className="warp-chip">
              <span className={`warp-chip-dot ${theme}`} />
              {paused
                ? '航行已暂停 · PAUSED'
                : isBoosting
                  ? '超空间跃迁中 · HYPERSPACE ENGAGED'
                  : '亚光速巡航 · 按住画面或按钮启动 14x 曲速跃迁'}
            </span>

            <div className="warp-telemetry-group">
              <div className="warp-telemetry-readout">
                <Gauge size={12} color="#98a0ae" />
                <span className="warp-readout-label">WARP FACTOR</span>
                <span className={`warp-readout-val ${hudWarp > 5 ? 'hot' : ''}`}>
                  {hudWarp.toFixed(1)}x
                </span>
              </div>

              <div className="warp-telemetry-readout">
                <span className="warp-readout-label">LIGHTSPEED</span>
                <span className={`warp-readout-val ${hudLightspeed > 40 ? 'hot' : ''}`}>
                  {hudLightspeed}%
                </span>
                <span className="warp-meter-track" aria-hidden="true">
                  <span
                    className={`warp-meter-fill ${theme}`}
                    style={{ width: `${hudLightspeed}%` }}
                  />
                </span>
              </div>
            </div>
          </div>

          <div className="warp-hud-bottom">
            <span className="warp-chip">
              <Compass size={12} color="#98a0ae" />
              {STAR_COUNT} STARS · 3D PERSPECTIVE Z-BUFFER · CHROMATIC STREAKS
            </span>
            <span className="warp-chip">
              移动光标舵控灭点 · 松开引擎平滑减速回归巡航
            </span>
          </div>
        </div>

        <div className="warp-hint-row">
          <span>玩法提示：在画布任意位置长按并缓慢画圆，可在 14.0x 超空间隧道中实现星舰急转弯视觉冲击。</span>
          <span>支持键盘聚焦「按住启动曲速跃迁」后长按 Space / Enter 持续推进。</span>
        </div>
      </div>
    </section>
  );
}
