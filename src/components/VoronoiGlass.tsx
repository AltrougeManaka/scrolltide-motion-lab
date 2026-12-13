import { useCallback, useEffect, useRef, useState } from 'react';
import { Eye, EyeOff, RotateCcw, Sparkles } from 'lucide-react';
import './VoronoiGlass.css';

type VoronoiTheme = 'stained' | 'porcelain' | 'obsidian';

interface VoronoiSeed {
  x: number; // 0..OFF_W
  y: number; // 0..OFF_H
  vx: number;
  vy: number;
  paletteIndex: number;
  phase: number;
  birth: number;
}

interface DropPulse {
  nx: number;
  ny: number;
  radius: number;
  alpha: number;
}

type RGB = readonly [number, number, number];

interface ThemeSpec {
  label: string;
  swatchClass: string;
  palette: readonly RGB[];
  cursorColor: RGB;
  borderColor: RGB;
  bevelColor: RGB;
  bevelStrength: number;
  borderWidth: number;
  glowBoost: number;
  mottleAmp: number;
  lightTheme: boolean;
  hudTag: string;
}

const OFF_W = 240;
const OFF_H = 135;
const INITIAL_SEEDS = 22;
const MAX_SEEDS = 42;

const THEMES: Record<VoronoiTheme, ThemeSpec> = {
  stained: {
    label: '教堂琉璃 · Stained Glass',
    swatchClass: 'voronoi-swatch-stained',
    palette: [
      [234, 152, 28], // cathedral amber
      [226, 68, 46], // vermilion ruby
      [34, 102, 204], // chartres cobalt
      [18, 158, 126], // emerald jewel
      [244, 186, 62], // sunlit honey gold
      [186, 44, 58], // deep carmine glass
      [28, 146, 178], // cerulean teal
      [212, 106, 36], // burnt sienna amber
    ],
    cursorColor: [255, 212, 104],
    borderColor: [11, 13, 18],
    bevelColor: [255, 240, 206],
    bevelStrength: 0.32,
    borderWidth: 1.55,
    glowBoost: 1.24,
    mottleAmp: 0.085,
    lightTheme: false,
    hudTag: 'CATHEDRAL LEADED GLASS · JEWEL REFRACTION',
  },
  porcelain: {
    label: '极简白瓷 · Architectural Porcelain',
    swatchClass: 'voronoi-swatch-porcelain',
    palette: [
      [246, 243, 236], // warm gallery ivory
      [232, 235, 238], // pale architectural slate
      [239, 232, 220], // honed travertine
      [221, 229, 225], // celadon mist
      [210, 216, 224], // cool concrete stone
      [248, 246, 241], // matte bone china
      [228, 223, 214], // sand limestone
      [236, 198, 182], // subtle kiln terracotta
    ],
    cursorColor: [255, 118, 86],
    borderColor: [42, 49, 58],
    bevelColor: [255, 255, 255],
    bevelStrength: 0.42,
    borderWidth: 1.25,
    glowBoost: 1.07,
    mottleAmp: 0.025,
    lightTheme: true,
    hudTag: 'ARCHITECTURAL PORCELAIN · KILN GLAZE TESSELLATION',
  },
  obsidian: {
    label: '黑曜熔金 · Obsidian Gold',
    swatchClass: 'voronoi-swatch-obsidian',
    palette: [
      [20, 24, 34], // deep obsidian
      [28, 32, 42], // basalt slate
      [38, 34, 30], // smoked bronze
      [16, 20, 28], // volcanic void
      [54, 44, 28], // tarnished brass shadow
      [24, 30, 40], // dark steel
      [158, 112, 34], // forged gold shard
      [212, 154, 46], // molten amber shard
    ],
    cursorColor: [255, 214, 112],
    borderColor: [7, 8, 11],
    bevelColor: [248, 194, 78],
    bevelStrength: 0.72,
    borderWidth: 1.4,
    glowBoost: 1.32,
    mottleAmp: 0.06,
    lightTheme: false,
    hudTag: 'OBSIDIAN KINTSUGI · MOLTEN GOLD SEAMS',
  },
};

function createInitialSeeds(count: number): VoronoiSeed[] {
  const seeds: VoronoiSeed[] = [];
  const cols = 6;
  const rows = Math.ceil(count / cols);
  const cellW = OFF_W / cols;
  const cellH = OFF_H / rows;

  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = Math.min(OFF_W - 6, Math.max(6, (col + 0.22 + Math.random() * 0.56) * cellW));
    const y = Math.min(OFF_H - 6, Math.max(6, (row + 0.22 + Math.random() * 0.56) * cellH));
    const angle = Math.random() * Math.PI * 2;
    const speed = 0.14 + Math.random() * 0.22;
    seeds.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      paletteIndex: i % 8,
      phase: Math.random() * Math.PI * 2,
      birth: 1,
    });
  }
  return seeds;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
}

export function VoronoiGlass() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [theme, setTheme] = useState<VoronoiTheme>('stained');
  const [showSeeds, setShowSeeds] = useState<boolean>(true);
  const [speed, setSpeed] = useState<number>(1.0);
  const [seedCount, setSeedCount] = useState<number>(INITIAL_SEEDS);

  const simRef = useRef({
    inView: true,
    theme: 'stained' as VoronoiTheme,
    showSeeds: true,
    speed: 1.0,
    width: 960,
    height: 540,
    seeds: createInitialSeeds(INITIAL_SEEDS),
    pulses: [] as DropPulse[],
    pointerInside: false,
    mx: OFF_W * 0.5,
    my: OFF_H * 0.5,
  });

  simRef.current.theme = theme;
  simRef.current.showSeeds = showSeeds;
  simRef.current.speed = speed;

  const resetLattice = useCallback(() => {
    const sim = simRef.current;
    sim.seeds = createInitialSeeds(INITIAL_SEEDS);
    sim.pulses = [{ nx: 0.5, ny: 0.5, radius: 14, alpha: 0.85 }];
    setSeedCount(INITIAL_SEEDS);
  }, []);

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

  // Real-time 240x135 Voronoi ImageData synthesizer + HiDPI glass renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const offCanvas = document.createElement('canvas');
    offCanvas.width = OFF_W;
    offCanvas.height = OFF_H;
    const offCtx = offCanvas.getContext('2d');
    if (!offCtx) return;

    const imageData = offCtx.createImageData(OFF_W, OFF_H);
    const pixels = imageData.data;

    // Pre-allocated typed arrays for tight pixel-loop performance (up to MAX_SEEDS + 1 live cursor)
    const maxTotal = MAX_SEEDS + 1;
    const sxArr = new Float32Array(maxTotal);
    const syArr = new Float32Array(maxTotal);
    const srArr = new Float32Array(maxTotal);
    const sgArr = new Float32Array(maxTotal);
    const sbArr = new Float32Array(maxTotal);
    const spArr = new Float32Array(maxTotal);
    const isCursorArr = new Uint8Array(maxTotal);

    const sim = simRef.current;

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
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      if (sim.inView) {
        const dtScale = rawDt * 60;
        const speedMul = sim.speed;
        const t = now * 0.001;
        const spec = THEMES[sim.theme];
        const seeds = sim.seeds;
        const nSeeds = seeds.length;

        // 1. Drift seeds with gentle organic sway & soft boundary bounce
        for (let i = 0; i < nSeeds; i++) {
          const s = seeds[i];
          if (s.birth < 1) {
            s.birth = Math.min(1, s.birth + rawDt * 3.4);
          }
          if (speedMul > 0) {
            const swayX = Math.sin(t * 0.65 + s.phase) * 0.018;
            const swayY = Math.cos(t * 0.58 + s.phase * 1.3) * 0.018;
            s.x += (s.vx + swayX) * speedMul * dtScale;
            s.y += (s.vy + swayY) * speedMul * dtScale;

            if (s.x < 4) {
              s.x = 4;
              s.vx = Math.abs(s.vx);
            } else if (s.x > OFF_W - 4) {
              s.x = OFF_W - 4;
              s.vx = -Math.abs(s.vx);
            }
            if (s.y < 4) {
              s.y = 4;
              s.vy = Math.abs(s.vy);
            } else if (s.y > OFF_H - 4) {
              s.y = OFF_H - 4;
              s.vy = -Math.abs(s.vy);
            }
          }

          const col = spec.palette[s.paletteIndex % spec.palette.length];
          sxArr[i] = s.x;
          syArr[i] = s.y;
          srArr[i] = col[0];
          sgArr[i] = col[1];
          sbArr[i] = col[2];
          spArr[i] = s.phase;
          isCursorArr[i] = 0;
        }

        let totalSites = nSeeds;
        if (sim.pointerInside) {
          sxArr[totalSites] = sim.mx;
          syArr[totalSites] = sim.my;
          srArr[totalSites] = spec.cursorColor[0];
          sgArr[totalSites] = spec.cursorColor[1];
          sbArr[totalSites] = spec.cursorColor[2];
          spArr[totalSites] = t * 1.4;
          isCursorArr[totalSites] = 1;
          totalSites++;
        }

        // 2. Compute 240x135 Voronoi buffer with second-nearest border detection & luminous facet shading
        const borderW = spec.borderWidth;
        const aaWidth = 0.65;
        const bevelSpan = 2.6;
        const br = spec.borderColor[0];
        const bg = spec.borderColor[1];
        const bb = spec.borderColor[2];
        const bvr = spec.bevelColor[0];
        const bvg = spec.bevelColor[1];
        const bvb = spec.bevelColor[2];
        const bevelStrength = spec.bevelStrength;
        const glowBoost = spec.glowBoost;
        const mottleAmp = spec.mottleAmp;

        // Subtle drifting top-left architectural light source direction
        const lightDirX = -0.66 + Math.sin(t * 0.35) * 0.12;
        const lightDirY = -0.75 + Math.cos(t * 0.3) * 0.1;

        let pIdx = 0;
        for (let py = 0; py < OFF_H; py++) {
          for (let px = 0; px < OFF_W; px++) {
            let d1Sq = 1e9;
            let d2Sq = 1e9;
            let bestIdx = 0;

            for (let k = 0; k < totalSites; k++) {
              const dx = px - sxArr[k];
              const dy = py - syArr[k];
              const dSq = dx * dx + dy * dy;
              if (dSq < d1Sq) {
                d2Sq = d1Sq;
                d1Sq = dSq;
                bestIdx = k;
              } else if (dSq < d2Sq) {
                d2Sq = dSq;
              }
            }

            const d1 = Math.sqrt(d1Sq);
            const d2 = Math.sqrt(d2Sq);
            const edgeDist = d2 - d1;

            // Interior stained-glass facet gradient (directional sheen + core glow + subtle mottling)
            const invD1 = d1 > 0.001 ? 1 / d1 : 0;
            const nx = (px - sxArr[bestIdx]) * invD1;
            const ny = (py - syArr[bestIdx]) * invD1;
            const directional = nx * lightDirX + ny * lightDirY; // -1..1

            const radialGlow = 1 / (1 + d1 * 0.022);
            const phase = spArr[bestIdx];
            const mottle = Math.sin(px * 0.16 + phase) * Math.cos(py * 0.16 - phase) * mottleAmp;
            const isCursorCell = isCursorArr[bestIdx] === 1;

            let shade =
              (0.76 + radialGlow * 0.34 + directional * 0.15 + mottle) *
              (isCursorCell ? glowBoost * 1.12 : glowBoost);

            // Subtle warm core hot-spot on the live movable cursor shard
            let coreAdd = 0;
            if (isCursorCell) {
              const core = Math.max(0, 1 - d1 * 0.048);
              coreAdd = core * core * 54;
            }

            let r = srArr[bestIdx] * shade + coreAdd;
            let g = sgArr[bestIdx] * shade + coreAdd * 0.92;
            let b = sbArr[bestIdx] * shade + coreAdd * 0.72;

            // Delicate luminous inner bevel right alongside the leaded seam
            if (edgeDist >= borderW - aaWidth && edgeDist < borderW + bevelSpan) {
              const tBevel = 1 - Math.abs(edgeDist - (borderW + 0.55)) / bevelSpan;
              const bv = Math.max(0, tBevel) * (isCursorCell ? Math.min(0.9, bevelStrength + 0.28) : bevelStrength);
              r = r + (bvr - r) * bv;
              g = g + (bvg - g) * bv;
              b = b + (bvb - b) * bv;
            }

            // Crisp leaded-glass cell border detected via d2 - d1 < borderWidth (with smooth anti-aliasing)
            if (edgeDist < borderW + aaWidth) {
              let borderMix = 1;
              if (edgeDist > borderW - aaWidth) {
                borderMix = 1 - (edgeDist - (borderW - aaWidth)) / (aaWidth * 2);
              }
              r = r + (br - r) * borderMix;
              g = g + (bg - g) * borderMix;
              b = b + (bb - b) * borderMix;
            }

            pixels[pIdx++] = clampByte(r);
            pixels[pIdx++] = clampByte(g);
            pixels[pIdx++] = clampByte(b);
            pixels[pIdx++] = 255;
          }
        }

        offCtx.putImageData(imageData, 0, 0);

        // 3. Upscale smoothly onto HiDPI display canvas
        const w = sim.width;
        const h = sim.height;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(offCanvas, 0, 0, w, h);

        // 4. Subtle architectural glass sheen & edge vignette overlay
        const sheen = ctx.createRadialGradient(w * 0.34, h * 0.22, 16, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
        if (spec.lightTheme) {
          sheen.addColorStop(0, 'rgba(255, 255, 255, 0.14)');
          sheen.addColorStop(0.65, 'rgba(255, 255, 255, 0)');
          sheen.addColorStop(1, 'rgba(38, 46, 56, 0.14)');
        } else {
          sheen.addColorStop(0, 'rgba(255, 244, 214, 0.1)');
          sheen.addColorStop(0.6, 'rgba(0, 0, 0, 0)');
          sheen.addColorStop(1, 'rgba(3, 5, 10, 0.34)');
        }
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, w, h);

        // 5. Crisp HiDPI drop-pulse rings
        for (let i = sim.pulses.length - 1; i >= 0; i--) {
          const p = sim.pulses[i];
          p.radius += 110 * rawDt;
          p.alpha *= Math.pow(0.08, rawDt);
          if (p.alpha < 0.02) {
            sim.pulses.splice(i, 1);
            continue;
          }
          const px = p.nx * w;
          const py = p.ny * h;
          ctx.save();
          ctx.beginPath();
          ctx.arc(px, py, p.radius, 0, Math.PI * 2);
          ctx.strokeStyle = spec.lightTheme
            ? `rgba(255, 91, 55, ${(p.alpha * 0.72).toFixed(3)})`
            : `rgba(255, 224, 138, ${(p.alpha * 0.85).toFixed(3)})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }

        // 6. Optional crisp vector Voronoi seed markers + live cursor shard indicator
        const scaleX = w / OFF_W;
        const scaleY = h / OFF_H;

        if (sim.showSeeds) {
          ctx.save();
          for (let i = 0; i < nSeeds; i++) {
            const s = seeds[i];
            const vx = s.x * scaleX;
            const vy = s.y * scaleY;
            const pop = 0.5 + 0.5 * s.birth;

            ctx.beginPath();
            ctx.arc(vx, vy, 5.2 * pop, 0, Math.PI * 2);
            ctx.strokeStyle = spec.lightTheme ? 'rgba(30, 38, 48, 0.35)' : 'rgba(255, 255, 255, 0.36)';
            ctx.lineWidth = 1;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(vx, vy, 2.2 * pop, 0, Math.PI * 2);
            ctx.fillStyle = spec.lightTheme ? 'rgba(26, 32, 42, 0.82)' : 'rgba(255, 250, 238, 0.92)';
            ctx.fill();
          }
          ctx.restore();
        }

        if (sim.pointerInside) {
          const cx = sim.mx * scaleX;
          const cy = sim.my * scaleY;
          ctx.save();
          ctx.beginPath();
          ctx.arc(cx, cy, 11, 0, Math.PI * 2);
          ctx.strokeStyle = spec.lightTheme ? 'rgba(255, 91, 55, 0.75)' : 'rgba(255, 224, 138, 0.85)';
          ctx.setLineDash([3, 3]);
          ctx.lineWidth = 1.3;
          ctx.stroke();

          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
          ctx.fillStyle = spec.lightTheme ? '#ff5b37' : '#fff3c4';
          ctx.fill();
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

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const sim = simRef.current;
    sim.mx = nx * OFF_W;
    sim.my = ny * OFF_H;
    sim.pointerInside = true;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
    const sim = simRef.current;
    sim.mx = nx * OFF_W;
    sim.my = ny * OFF_H;
    sim.pointerInside = true;

    sim.pulses.push({ nx, ny, radius: 6, alpha: 0.9 });
    if (sim.pulses.length > 10) sim.pulses.shift();

    if (sim.seeds.length < MAX_SEEDS) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 0.16 + Math.random() * 0.22;
      sim.seeds.push({
        x: Math.min(OFF_W - 5, Math.max(5, nx * OFF_W)),
        y: Math.min(OFF_H - 5, Math.max(5, ny * OFF_H)),
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        paletteIndex: sim.seeds.length % 8,
        phase: Math.random() * Math.PI * 2,
        birth: 0,
      });
      setSeedCount(sim.seeds.length);
    }
  };

  const handlePointerLeave = () => {
    simRef.current.pointerInside = false;
  };

  const currentSpec = THEMES[theme];

  return (
    <section ref={sectionRef} id="voronoi" className="voronoi-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 41 / 泰森多边形与建筑琉璃分割 · VORONOI STAINED GLASS</div>
            <h2 className="specimen-title">
              泰森多边形琉璃窗 <span className="serif-italic">Voronoi Glass</span>
            </h2>
          </div>
          <p className="specimen-desc">
            在 240×135 离屏像素缓冲中实时计算每个像素的最近与次近种子距离差，自然勾勒出建筑级铅条嵌框与发光琉璃切面；移动光标化作一枚活体光晶，点击即可嵌落新晶核。
          </p>
        </div>

        <div className="voronoi-toolbar">
          <div className="voronoi-toolbar-group">
            <div className="mode-pills" role="tablist" aria-label="建筑材质主题">
              {(Object.keys(THEMES) as VoronoiTheme[]).map((key) => {
                const item = THEMES[key];
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={theme === key}
                    className={`mode-pill ${theme === key ? 'active' : ''}`}
                    onClick={() => setTheme(key)}
                  >
                    <span className={`voronoi-swatch ${item.swatchClass}`} aria-hidden="true" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="voronoi-actions">
            <button
              type="button"
              className={`dock-icon-btn ${showSeeds ? 'active' : ''}`}
              aria-pressed={showSeeds}
              onClick={() => setShowSeeds((v) => !v)}
            >
              {showSeeds ? <Eye size={13} /> : <EyeOff size={13} />}
              显示种子点：{showSeeds ? '开' : '关'}
            </button>

            <button type="button" className="dock-icon-btn" onClick={resetLattice}>
              <RotateCcw size={13} />
              随机重置晶格
            </button>
          </div>
        </div>

        <div
          className={`voronoi-stage theme-${theme}`}
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
          onPointerLeave={handlePointerLeave}
        >
          <canvas ref={canvasRef} className="voronoi-canvas" aria-hidden="true" />

          <div className="voronoi-hud-top">
            <span className="voronoi-chip">
              <span className="voronoi-chip-dot" />
              移动光标化身动态光晶 · 点击画布新增永久漂移晶核
            </span>

            <span className="voronoi-chip">
              <Sparkles size={12} color={currentSpec.lightTheme ? '#ff5b37' : '#f5b942'} />
              晶格种子 {seedCount} / {MAX_SEEDS}
              {seedCount >= MAX_SEEDS ? '（已满）' : ''}
            </span>
          </div>

          <div className="voronoi-hud-bottom">
            <span className="voronoi-chip">{currentSpec.hudTag}</span>
            <span className="voronoi-chip">
              OFFSCREEN {OFF_W}×{OFF_H} · d₂ − d₁ &lt; {currentSpec.borderWidth.toFixed(2)}px
            </span>
          </div>
        </div>

        <div className="voronoi-controls-bar">
          <div className="voronoi-controls-left">
            <label className="slider-field">
              <span>运动速度</span>
              <input
                type="range"
                min={0}
                max={2.5}
                step={0.1}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                aria-label="运动速度"
              />
              <span className="voronoi-slider-val">{speed.toFixed(1)}x</span>
            </label>
          </div>

          <div className="voronoi-meta">
            <span>距离场嵌边检测 · 双线性平滑超采</span>
            <span>·</span>
            <span>点击上限 {MAX_SEEDS} 枚晶核</span>
          </div>
        </div>

        <div className="voronoi-hint-row">
          <span>玩法建议：将「运动速度」拖至 0.0x 凝固定格画面，再缓慢划过窗面，欣赏光标光晶切割周边多边形的几何张力。</span>
          <span>点击画布空白处可不断落子细化琉璃嵌面（最多 42 枚），或随时点击「随机重置晶格」还原初始构图。</span>
        </div>
      </div>
    </section>
  );
}
