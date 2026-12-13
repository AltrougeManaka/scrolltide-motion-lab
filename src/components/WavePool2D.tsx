import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudRain, Flame, Moon, Sun, Waves, Wind } from 'lucide-react';
import './WavePool2D.css';

type PoolTheme = 'pool' | 'obsidian' | 'lava';

const GRID_W = 180;
const GRID_H = 105;
const TOTAL_CELLS = GRID_W * GRID_H;
const TILE_SIZE = 12;

// Pre-normalized overhead sun / key light and Blinn-Phong half-vector
const KEY_LX = -0.44;
const KEY_LY = -0.56;
const KEY_LZ = 0.702;
const KEY_HLEN = Math.hypot(KEY_LX, KEY_LY, KEY_LZ + 1);
const KEY_HX = KEY_LX / KEY_HLEN;
const KEY_HY = KEY_LY / KEY_HLEN;
const KEY_HZ = (KEY_LZ + 1) / KEY_HLEN;

// Secondary grazing rim light for Obsidian vermilion sheen & Lava edge highlights
const RIM_LX = 0.62;
const RIM_LY = 0.46;
const RIM_LZ = 0.636;
const RIM_HLEN = Math.hypot(RIM_LX, RIM_LY, RIM_LZ + 1);
const RIM_HX = RIM_LX / RIM_HLEN;
const RIM_HY = RIM_LY / RIM_HLEN;
const RIM_HZ = (RIM_LZ + 1) / RIM_HLEN;

const THEME_OPTIONS: { key: PoolTheme; label: string; swatchClass: string }[] = [
  { key: 'pool', label: '晴空泳池蓝 · Sunlit Pool', swatchClass: 'wavepool-swatch-pool' },
  { key: 'obsidian', label: '黑曜镜湖 · Obsidian Lake', swatchClass: 'wavepool-swatch-obsidian' },
  { key: 'lava', label: '熔岩波池 · Magma Pool', swatchClass: 'wavepool-swatch-lava' },
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

export function WavePool2D() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [theme, setTheme] = useState<PoolTheme>('pool');
  const [autoRain, setAutoRain] = useState<boolean>(true);
  const [damping, setDamping] = useState<number>(0.986);
  const [rippleDrops, setRippleDrops] = useState<number>(0);

  const simRef = useRef({
    inView: true,
    theme: 'pool' as PoolTheme,
    autoRain: true,
    damping: 0.986,
    prev: new Float32Array(TOTAL_CELLS),
    curr: new Float32Array(TOTAL_CELLS),
    displayW: 900,
    displayH: 525,
    pointerDown: false,
    lastGx: -1,
    lastGy: -1,
    rainTimer: 0,
  });

  simRef.current.theme = theme;
  simRef.current.autoRain = autoRain;
  simRef.current.damping = damping;

  // Inject a smooth Gaussian displacement pulse into the wave height buffer
  const dropImpulse = useCallback((cx: number, cy: number, radius: number, strength: number, countDrop = false) => {
    const buf = simRef.current.prev;
    const rCeil = Math.ceil(radius);
    const invTwoSigmaSq = 1 / (2 * (radius * 0.44) * (radius * 0.44));

    const minY = Math.max(2, Math.floor(cy - rCeil));
    const maxY = Math.min(GRID_H - 3, Math.ceil(cy + rCeil));
    const minX = Math.max(2, Math.floor(cx - rCeil));
    const maxX = Math.min(GRID_W - 3, Math.ceil(cx + rCeil));

    for (let y = minY; y <= maxY; y++) {
      const dy = y - cy;
      const row = y * GRID_W;
      for (let x = minX; x <= maxX; x++) {
        const dx = x - cx;
        const dSq = dx * dx + dy * dy;
        if (dSq <= rCeil * rCeil) {
          const weight = Math.exp(-dSq * invTwoSigmaSq);
          const idx = row + x;
          buf[idx] = clamp(buf[idx] + strength * weight, -2.6, 2.6);
        }
      }
    }

    if (countDrop) {
      setRippleDrops((c) => c + 1);
    }
  }, []);

  const handleBoulderDrop = useCallback(() => {
    const cx = GRID_W * (0.38 + Math.random() * 0.24);
    const cy = GRID_H * (0.36 + Math.random() * 0.28);
    // Deep crater + subtle surrounding displaced rim for dramatic shockwave interference
    dropImpulse(cx, cy, 10.5, -2.35, true);
    dropImpulse(cx, cy, 15.5, 0.65, false);
  }, [dropImpulse]);

  const handleCalmWater = useCallback(() => {
    simRef.current.prev.fill(0);
    simRef.current.curr.fill(0);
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

  // Main 180x105 Discrete 2D Wave Equation + Analytical Normal Specular + Caustic Refraction Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const offCanvas = document.createElement('canvas');
    offCanvas.width = GRID_W;
    offCanvas.height = GRID_H;
    const offCtx = offCanvas.getContext('2d');
    if (!offCtx) return;

    const imgData = offCtx.createImageData(GRID_W, GRID_H);
    const pixels = imgData.data;

    // Seed initial lively interference ripples on mount
    dropImpulse(GRID_W * 0.34, GRID_H * 0.44, 6.2, -1.65, false);
    dropImpulse(GRID_W * 0.68, GRID_H * 0.56, 5.4, -1.45, false);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      simRef.current.displayW = w;
      simRef.current.displayH = h;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const stepWaveEquation = () => {
      const sim = simRef.current;
      const prev = sim.prev;
      const curr = sim.curr;
      const damp = sim.damping;

      // Discrete 2D wave equation: next = (prevNeighborsSum / 2 - current) * damping
      for (let y = 1; y < GRID_H - 1; y++) {
        const row = y * GRID_W;
        for (let x = 1; x < GRID_W - 1; x++) {
          const i = row + x;
          const neighborsHalf = (prev[i - 1] + prev[i + 1] + prev[i - GRID_W] + prev[i + GRID_W]) * 0.5;
          let nextVal = (neighborsHalf - curr[i]) * damp;
          if (nextVal > 2.6) nextVal = 2.6;
          else if (nextVal < -2.6) nextVal = -2.6;
          curr[i] = nextVal;
        }
      }

      // Reflective Neumann pool walls so ripples bounce back authentically
      const lastRow = (GRID_H - 1) * GRID_W;
      const prevLastRow = (GRID_H - 2) * GRID_W;
      for (let x = 1; x < GRID_W - 1; x++) {
        curr[x] = curr[GRID_W + x] * 0.96;
        curr[lastRow + x] = curr[prevLastRow + x] * 0.96;
      }
      for (let y = 0; y < GRID_H; y++) {
        const row = y * GRID_W;
        curr[row] = curr[row + 1] * 0.96;
        curr[row + GRID_W - 1] = curr[row + GRID_W - 2] * 0.96;
      }

      // Swap wave buffers: newly computed curr becomes prev for next frame & renderer
      sim.prev = curr;
      sim.curr = prev;
    };

    const renderOpticalWater = () => {
      const sim = simRef.current;
      const hBuf = sim.prev;
      const activeTheme = sim.theme;

      for (let y = 0; y < GRID_H; y++) {
        const row = y * GRID_W;
        const ymRow = (y > 0 ? y - 1 : 0) * GRID_W;
        const ypRow = (y < GRID_H - 1 ? y + 1 : GRID_H - 1) * GRID_W;
        const vNorm = y / GRID_H;

        for (let x = 0; x < GRID_W; x++) {
          const idx = row + x;
          const xm = x > 0 ? x - 1 : 0;
          const xp = x < GRID_W - 1 ? x + 1 : GRID_W - 1;

          const hC = hBuf[idx];
          const hL = hBuf[row + xm];
          const hR = hBuf[row + xp];
          const hU = hBuf[ymRow + x];
          const hD = hBuf[ypRow + x];

          // Surface slope & analytical normal
          const dx = hR - hL;
          const dy = hD - hU;
          const nx = -dx * 2.55;
          const ny = -dy * 2.55;
          const invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1);
          const nnx = nx * invLen;
          const nny = ny * invLen;
          const nnz = invLen;

          // Blinn-Phong key specular + diffuse lighting
          const ndotl = Math.max(0, nnx * KEY_LX + nny * KEY_LY + nnz * KEY_LZ);
          const ndoth = Math.max(0, nnx * KEY_HX + nny * KEY_HY + nnz * KEY_HZ);
          const specSoft = ndoth * ndoth * ndoth * ndoth * ndoth * ndoth * ndoth * ndoth; // pow 8
          const specSharp = specSoft * specSoft * specSoft * specSoft * specSoft; // pow 40

          // Refracted pool floor grid coordinates (Snell-style surface gradient offset)
          const rx = x + dx * 6.8;
          const ry = y + dy * 6.8;
          const tx = Math.floor(rx / TILE_SIZE);
          const ty = Math.floor(ry / TILE_SIZE);
          const fx = rx - tx * TILE_SIZE;
          const fy = ry - ty * TILE_SIZE;
          const edgeDist = Math.min(fx, TILE_SIZE - fx, fy, TILE_SIZE - fy);
          const grout = edgeDist < 0.92 ? 1 - edgeDist / 0.92 : 0;
          const tileShade = (((tx * 37 + ty * 19) & 7) - 3.5) * 2.6;

          // Convex wave curvature focusing light into bright bottom caustics
          const laplacian = -(hL + hR + hU + hD - 4 * hC);
          const slopeEnergy = dx * dx + dy * dy;
          const causticRaw = laplacian * 1.38 + slopeEnergy * 0.35;
          const caustic = causticRaw > 0 ? Math.min(1.45, causticRaw) : 0;

          const p = idx * 4;

          if (activeTheme === 'pool') {
            // Sunlit Mediterranean turquoise-sky tiled pool with crisp solar caustics & white glints
            const uNorm = x / GRID_W;
            const edgeGlow = Math.hypot(uNorm - 0.5, vNorm - 0.5) * 0.45;
            const depthMix = 1 - edgeGlow * 0.25;

            let r = (38 + tileShade * 0.8 + edgeGlow * 42) * depthMix;
            let g = (182 + tileShade * 1.1 + edgeGlow * 34) * depthMix;
            let b = (224 + tileShade * 0.7 + edgeGlow * 18) * depthMix;

            // Bright aqua-white mosaic grout lines refracting beneath the waves
            r += grout * 86;
            g += grout * 56;
            b += grout * 28;

            // Sunlit wave diffuse shading & golden-aqua caustic filaments
            const shade = 0.84 + ndotl * 0.24;
            r = r * shade + caustic * 78 + specSoft * 34 + specSharp * 245;
            g = g * shade + caustic * 74 + specSoft * 44 + specSharp * 252;
            b = b * shade + caustic * 54 + specSoft * 48 + specSharp * 255;

            pixels[p] = clampByte(r);
            pixels[p + 1] = clampByte(g);
            pixels[p + 2] = clampByte(b);
            pixels[p + 3] = 255;
          } else if (activeTheme === 'obsidian') {
            // Dark reflective obsidian lake with liquid-silver moonlight & vermilion rim highlights
            const rimDot = Math.max(0, nnx * RIM_HX + nny * RIM_HY + nnz * RIM_HZ);
            const rimSpec = Math.pow(rimDot, 22);

            let r = 10 + tileShade * 0.5 + grout * 15;
            let g = 14 + tileShade * 0.6 + grout * 19;
            let b = 22 + tileShade * 0.8 + grout * 27;

            const shade = 0.72 + ndotl * 0.45;
            r = r * shade + caustic * 28 + specSoft * 46 + specSharp * 230 + rimSpec * 225;
            g = g * shade + caustic * 38 + specSoft * 54 + specSharp * 238 + rimSpec * 78;
            b = b * shade + caustic * 52 + specSoft * 68 + specSharp * 252 + rimSpec * 48;

            pixels[p] = clampByte(r);
            pixels[p + 1] = clampByte(g);
            pixels[p + 2] = clampByte(b);
            pixels[p + 3] = 255;
          } else {
            // Molten magma pool: dark basalt tiles, glowing fissures, amber-vermilion wave crests
            const crestHeat = clamp(Math.abs(hC) * 0.95 + slopeEnergy * 1.15 + caustic * 0.75, 0, 1.5);
            const rimDot = Math.max(0, nnx * RIM_HX + nny * RIM_HY + nnz * RIM_HZ);
            const rimGlow = Math.pow(rimDot, 14);

            let r = 34 + tileShade * 1.1 + grout * 172 + crestHeat * 165;
            let g = 13 + tileShade * 0.4 + grout * 54 + crestHeat * 92;
            let b = 12 + grout * 14 + crestHeat * 22;

            // Incandescent golden-white specular & hot wave ridges
            r += specSoft * 64 + specSharp * 240 + rimGlow * 95;
            g += specSoft * 38 + specSharp * 185 + rimGlow * 46;
            b += specSoft * 12 + specSharp * 98 + rimGlow * 14;

            pixels[p] = clampByte(r);
            pixels[p + 1] = clampByte(g);
            pixels[p + 2] = clampByte(b);
            pixels[p + 3] = 255;
          }
        }
      }

      offCtx.putImageData(imgData, 0, 0);

      // Smooth bilinear upscale to HiDPI display canvas for velvety liquid optics
      const w = sim.displayW;
      const h = sim.displayH;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(offCanvas, 0, 0, w, h);
    };

    let rafId = 0;
    const frame = () => {
      const sim = simRef.current;
      if (sim.inView) {
        if (sim.autoRain) {
          sim.rainTimer += 1;
          if (sim.rainTimer >= 34) {
            sim.rainTimer = 0;
            const rx = 14 + Math.random() * (GRID_W - 28);
            const ry = 12 + Math.random() * (GRID_H - 24);
            dropImpulse(rx, ry, 3.6 + Math.random() * 2.2, -(0.95 + Math.random() * 0.75), false);
          }
        }

        stepWaveEquation();
        renderOpticalWater();
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [dropImpulse]);

  const toGridCoords = (e: React.PointerEvent<HTMLDivElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    const ny = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    return [nx * (GRID_W - 1), ny * (GRID_H - 1)];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const [gx, gy] = toGridCoords(e);
    e.currentTarget.setPointerCapture(e.pointerId);
    const sim = simRef.current;
    sim.pointerDown = true;
    sim.lastGx = gx;
    sim.lastGy = gy;
    dropImpulse(gx, gy, 5.2, -1.75, true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const sim = simRef.current;
    if (!sim.pointerDown) return;
    const [gx, gy] = toGridCoords(e);
    const dist = Math.hypot(gx - sim.lastGx, gy - sim.lastGy);
    const steps = Math.max(1, Math.min(12, Math.ceil(dist / 2.2)));
    for (let s = 1; s <= steps; s++) {
      const ix = sim.lastGx + ((gx - sim.lastGx) * s) / steps;
      const iy = sim.lastGy + ((gy - sim.lastGy) * s) / steps;
      dropImpulse(ix, iy, 3.8, -0.92, false);
    }
    sim.lastGx = gx;
    sim.lastGy = gy;
  };

  const handlePointerUp = () => {
    simRef.current.pointerDown = false;
  };

  const renderThemeIcon = (key: PoolTheme) => {
    if (key === 'pool') return <Sun size={12} />;
    if (key === 'obsidian') return <Moon size={12} />;
    return <Flame size={12} />;
  };

  return (
    <section ref={sectionRef} id="wavepool" className="wavepool-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 44 / 离散二维波动方程与法线光照 · 2D WAVE EQUATION
            </div>
            <h2 className="specimen-title">
              波动方程光学水池 <span className="serif-italic">Wave Pool 2D</span>
            </h2>
          </div>
          <p className="specimen-desc">
            在 180×105 浮点高度网格上实时求解二维离散波动方程，并逐像素计算解析水面法线高光与池底马赛克焦散折射；点击或划动水面即可激起真实反射与相干干涉涟漪。
          </p>
        </div>

        <div className="wavepool-toolbar">
          <div className="mode-pills wavepool-theme-pills" role="tablist" aria-label="光学水池主题">
            {THEME_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                type="button"
                role="tab"
                aria-selected={theme === opt.key}
                className={`mode-pill wavepool-theme-pill ${theme === opt.key ? 'active' : ''}`}
                onClick={() => setTheme(opt.key)}
              >
                <span className={`wavepool-swatch ${opt.swatchClass}`} aria-hidden="true" />
                {renderThemeIcon(opt.key)}
                {opt.label}
              </button>
            ))}
          </div>

          <div className="wavepool-actions">
            <button
              type="button"
              className={`dock-icon-btn ${autoRain ? 'rain-on' : ''}`}
              onClick={() => setAutoRain((r) => !r)}
            >
              <CloudRain size={13} />
              {autoRain ? '自动雨滴：开' : '自动雨滴：关'}
            </button>

            <button type="button" className="shockwave-btn" onClick={handleBoulderDrop}>
              <Waves size={13} />
              投入巨石激波
            </button>

            <button type="button" className="dock-icon-btn" onClick={handleCalmWater}>
              <Wind size={13} />
              平静水面
            </button>
          </div>
        </div>

        <div
          className={`wavepool-stage theme-${theme}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <canvas ref={canvasRef} className="wavepool-canvas" aria-hidden="true" />

          <div className="wavepool-hud-top">
            <span className="wavepool-chip">
              <span className="wavepool-chip-dot" />
              {theme === 'pool'
                ? '晴空泳池蓝 · 点击或拖划激起日光焦散与镜面高光'
                : theme === 'obsidian'
                  ? '黑曜镜湖 · 银月镜面反射与朱红掠射高光干涉'
                  : '熔岩波池 · 炙热岩浆波峰与龟裂玄武岩池底'}
            </span>

            <span className="wavepool-chip">
              {GRID_W}×{GRID_H} GRID · 手动激波 {rippleDrops} 次
            </span>
          </div>

          <div className="wavepool-hud-bottom">
            <span className="wavepool-chip">
              DISCRETE 2D WAVE PDE · ANALYTICAL NORMAL SPECULAR · CAUSTIC REFRACTION
            </span>
            <span className="wavepool-chip">
              DAMPING {damping.toFixed(3)} · {autoRain ? 'RAIN ON' : 'RAIN OFF'}
            </span>
          </div>
        </div>

        <div className="wavepool-controls-bar">
          <div className="wavepool-slider-group">
            <label className="slider-field">
              <span>阻尼衰减</span>
              <input
                type="range"
                min={0.94}
                max={0.996}
                step={0.002}
                value={damping}
                onChange={(e) => setDamping(Number(e.target.value))}
                aria-label="阻尼衰减"
              />
              <span className="wavepool-slider-val">{damping.toFixed(3)}</span>
            </label>
          </div>

          <div className="wavepool-meta">
            <span>方程：u(t+1) = (∑邻域 / 2 − u(t−1)) × 阻尼 · 四壁反射边界</span>
          </div>
        </div>

        <div className="wavepool-hint-row">
          <span>玩法建议：关闭「自动雨滴」并将「阻尼衰减」推至 0.994 以上，连续两点轻击水面即可清晰观察经典的「双缝相干干涉」驻波条纹！</span>
          <span>提示：按住光标在水面快速 S 形拖划，可拉出带有池底焦散畸变的船尾凯尔文尾波。</span>
        </div>
      </div>
    </section>
  );
}
