import { useCallback, useEffect, useRef, useState } from 'react';
import { Dna, Pause, Play, RotateCcw, Sparkles } from 'lucide-react';
import './GenerativeBio.css';

type PresetId = 'coral' | 'mitosis' | 'zebra' | 'worms';
type PaletteId = 'bio' | 'porcelain' | 'lava';

interface BioPreset {
  id: PresetId;
  label: string;
  desc: string;
  f: number;
  k: number;
}

interface PaletteStop {
  pos: number;
  rgb: readonly [number, number, number];
}

interface BioPalette {
  id: PaletteId;
  label: string;
  swatch: string;
  isLight?: boolean;
  embossBoost: number;
  stops: readonly PaletteStop[];
}

const GRID_W = 180;
const GRID_H = 110;
const GRID_SIZE = GRID_W * GRID_H;
const DA = 1.0;
const DB = 0.5;
const PREWARM_STEPS = 180;

const PRESETS: readonly BioPreset[] = [
  { id: 'coral', label: '珊瑚迷宫 · Coral', desc: '分叉珊瑚虫与迷宫褶皱', f: 0.0545, k: 0.062 },
  { id: 'mitosis', label: '细胞分裂 · Mitosis', desc: '自发有丝分裂细胞群落', f: 0.0367, k: 0.0649 },
  { id: 'zebra', label: '斑马条纹 · Stripes', desc: '图灵波纹与生物条纹', f: 0.035, k: 0.06 },
  { id: 'worms', label: '蠕虫触须 · Solitons', desc: '孤立子蠕虫与游动芽体', f: 0.03, k: 0.057 },
];

const PALETTES: readonly BioPalette[] = [
  {
    id: 'bio',
    label: '深海荧光 · Bioluminescent',
    swatch: 'linear-gradient(135deg, #10b981, #38bdf8)',
    embossBoost: 24,
    stops: [
      { pos: 0.0, rgb: [6, 9, 14] },
      { pos: 0.18, rgb: [7, 29, 41] },
      { pos: 0.45, rgb: [14, 148, 128] },
      { pos: 0.74, rgb: [56, 189, 248] },
      { pos: 1.0, rgb: [238, 252, 250] },
    ],
  },
  {
    id: 'porcelain',
    label: '青花白瓷 · Porcelain',
    swatch: 'linear-gradient(135deg, #f7f5ef 42%, #1d4ed8 44%)',
    isLight: true,
    embossBoost: -18,
    stops: [
      { pos: 0.0, rgb: [247, 245, 239] },
      { pos: 0.16, rgb: [232, 234, 238] },
      { pos: 0.44, rgb: [92, 134, 194] },
      { pos: 0.72, rgb: [29, 78, 216] },
      { pos: 1.0, rgb: [13, 31, 88] },
    ],
  },
  {
    id: 'lava',
    label: '熔岩黑曜 · Obsidian Lava',
    swatch: 'linear-gradient(135deg, #ff5b37, #f59e0b)',
    embossBoost: 26,
    stops: [
      { pos: 0.0, rgb: [8, 7, 9] },
      { pos: 0.22, rgb: [38, 12, 11] },
      { pos: 0.5, rgb: [216, 46, 22] },
      { pos: 0.76, rgb: [248, 148, 26] },
      { pos: 1.0, rgb: [255, 244, 198] },
    ],
  },
];

function buildPaletteLut(stops: readonly PaletteStop[]): Uint8Array {
  const lut = new Uint8Array(256 * 3);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let s0 = stops[0];
    let s1 = stops[stops.length - 1];
    for (let j = 0; j < stops.length - 1; j++) {
      if (t >= stops[j].pos && t <= stops[j + 1].pos) {
        s0 = stops[j];
        s1 = stops[j + 1];
        break;
      }
    }
    const span = Math.max(0.0001, s1.pos - s0.pos);
    const localT = Math.min(1, Math.max(0, (t - s0.pos) / span));
    const smooth = localT * localT * (3 - 2 * localT);
    const base = i * 3;
    lut[base] = Math.round(s0.rgb[0] + (s1.rgb[0] - s0.rgb[0]) * smooth);
    lut[base + 1] = Math.round(s0.rgb[1] + (s1.rgb[1] - s0.rgb[1]) * smooth);
    lut[base + 2] = Math.round(s0.rgb[2] + (s1.rgb[2] - s0.rgb[2]) * smooth);
  }
  return lut;
}

const PALETTE_LUTS: Record<PaletteId, Uint8Array> = {
  bio: buildPaletteLut(PALETTES[0].stops),
  porcelain: buildPaletteLut(PALETTES[1].stops),
  lava: buildPaletteLut(PALETTES[2].stops),
};

const PALETTE_MAP: Record<PaletteId, BioPalette> = {
  bio: PALETTES[0],
  porcelain: PALETTES[1],
  lava: PALETTES[2],
};

const PRESET_MAP: Record<PresetId, BioPreset> = {
  coral: PRESETS[0],
  mitosis: PRESETS[1],
  zebra: PRESETS[2],
  worms: PRESETS[3],
};

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

interface SimState {
  a: Float32Array;
  b: Float32Array;
  nextA: Float32Array;
  nextB: Float32Array;
  steps: number;
  inView: boolean;
  paused: boolean;
  substeps: number;
  preset: PresetId;
  palette: PaletteId;
  painting: boolean;
  lastGx: number;
  lastGy: number;
}

function stampOrganicNucleus(
  a: Float32Array,
  b: Float32Array,
  cx: number,
  cy: number,
  radius: number
) {
  const rCeil = Math.ceil(radius + 2);
  for (let dy = -rCeil; dy <= rCeil; dy++) {
    const y = (Math.round(cy) + dy + GRID_H) % GRID_H;
    for (let dx = -rCeil; dx <= rCeil; dx++) {
      const x = (Math.round(cx) + dx + GRID_W) % GRID_W;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      // Organic ruffled edge breaks rigid grid symmetry immediately
      const ruffle = 1 + 0.18 * Math.sin(angle * 3 + cx) + 0.12 * Math.cos(angle * 5 - cy);
      if (dist <= radius * ruffle) {
        const idx = y * GRID_W + x;
        const jitter = (Math.random() - 0.5) * 0.14;
        a[idx] = Math.max(0, Math.min(1, 0.45 + jitter));
        b[idx] = Math.max(0, Math.min(1, 0.72 + jitter));
      }
    }
  }
}

function seedRichColony(a: Float32Array, b: Float32Array) {
  a.fill(1.0);
  b.fill(0.0);

  const cx = GRID_W * 0.5;
  const cy = GRID_H * 0.5;

  // Central mother nucleus cluster with organic satellite buds
  stampOrganicNucleus(a, b, cx, cy, 9.5);
  stampOrganicNucleus(a, b, cx - 10, cy - 5, 4.4);
  stampOrganicNucleus(a, b, cx + 10, cy + 5, 4.4);
  stampOrganicNucleus(a, b, cx + 9, cy - 8, 3.8);
  stampOrganicNucleus(a, b, cx - 9, cy + 8, 3.8);

  // 4 surrounding satellite nuclei positioned across quadrants with companion buds
  const satellites: readonly [number, number, number][] = [
    [GRID_W * 0.22, GRID_H * 0.27, 7.2],
    [GRID_W * 0.78, GRID_H * 0.26, 7.0],
    [GRID_W * 0.24, GRID_H * 0.74, 7.0],
    [GRID_W * 0.77, GRID_H * 0.73, 7.2],
  ];

  for (const [sx, sy, sr] of satellites) {
    stampOrganicNucleus(a, b, sx, sy, sr);
    stampOrganicNucleus(a, b, sx + 9, sy - 4, 3.8);
    stampOrganicNucleus(a, b, sx - 8, sy + 5, 3.6);
  }
}

function stepGrayScott(sim: SimState, feed: number, kill: number, iterations: number) {
  let a = sim.a;
  let b = sim.b;
  let nextA = sim.nextA;
  let nextB = sim.nextB;
  const kf = kill + feed;

  for (let iter = 0; iter < iterations; iter++) {
    for (let y = 0; y < GRID_H; y++) {
      const yUp = (y === 0 ? GRID_H - 1 : y - 1) * GRID_W;
      const yMid = y * GRID_W;
      const yDn = (y === GRID_H - 1 ? 0 : y + 1) * GRID_W;

      for (let x = 0; x < GRID_W; x++) {
        const xL = x === 0 ? GRID_W - 1 : x - 1;
        const xR = x === GRID_W - 1 ? 0 : x + 1;
        const idx = yMid + x;

        const aVal = a[idx];
        const bVal = b[idx];

        const lapA =
          (a[yMid + xL] + a[yMid + xR] + a[yUp + x] + a[yDn + x]) * 0.2 +
          (a[yUp + xL] + a[yUp + xR] + a[yDn + xL] + a[yDn + xR]) * 0.05 -
          aVal;

        const lapB =
          (b[yMid + xL] + b[yMid + xR] + b[yUp + x] + b[yDn + x]) * 0.2 +
          (b[yUp + xL] + b[yUp + xR] + b[yDn + xL] + b[yDn + xR]) * 0.05 -
          bVal;

        const abb = aVal * bVal * bVal;
        let na = aVal + (DA * lapA - abb + feed * (1.0 - aVal));
        let nb = bVal + (DB * lapB + abb - kf * bVal);

        if (na < 0) na = 0;
        else if (na > 1) na = 1;
        if (nb < 0) nb = 0;
        else if (nb > 1) nb = 1;

        nextA[idx] = na;
        nextB[idx] = nb;
      }
    }

    // Swap ping-pong buffers without allocation
    const tmpA = a;
    a = nextA;
    nextA = tmpA;
    const tmpB = b;
    b = nextB;
    nextB = tmpB;
  }

  sim.a = a;
  sim.b = b;
  sim.nextA = nextA;
  sim.nextB = nextB;
  sim.steps += iterations;
}

export function GenerativeBio() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stepCounterRef = useRef<HTMLSpanElement>(null);

  const [preset, setPreset] = useState<PresetId>('coral');
  const [palette, setPalette] = useState<PaletteId>('bio');
  const [substeps, setSubsteps] = useState(8);
  const [paused, setPaused] = useState(false);
  const [isPainting, setIsPainting] = useState(false);

  const simRef = useRef<SimState | null>(null);
  if (!simRef.current) {
    simRef.current = {
      a: new Float32Array(GRID_SIZE),
      b: new Float32Array(GRID_SIZE),
      nextA: new Float32Array(GRID_SIZE),
      nextB: new Float32Array(GRID_SIZE),
      steps: 0,
      inView: true,
      paused: false,
      substeps: 8,
      preset: 'coral',
      palette: 'bio',
      painting: false,
      lastGx: 0,
      lastGy: 0,
    };
  }

  simRef.current.substeps = substeps;
  simRef.current.paused = paused;
  simRef.current.palette = palette;

  const drawFrameRef = useRef<() => void>(() => {});

  const resetAndPrewarm = useCallback((targetPreset: PresetId) => {
    const sim = simRef.current;
    if (!sim) return;
    sim.preset = targetPreset;
    sim.steps = 0;
    const cfg = PRESET_MAP[targetPreset];
    seedRichColony(sim.a, sim.b);
    stepGrayScott(sim, cfg.f, cfg.k, PREWARM_STEPS);
    if (stepCounterRef.current) {
      stepCounterRef.current.textContent = sim.steps.toLocaleString();
    }
    drawFrameRef.current();
  }, []);

  const seedRandomBurst = useCallback(() => {
    const sim = simRef.current;
    if (!sim) return;
    const count = 5;
    for (let i = 0; i < count; i++) {
      const gx = 16 + Math.random() * (GRID_W - 32);
      const gy = 14 + Math.random() * (GRID_H - 28);
      stampOrganicNucleus(sim.a, sim.b, gx, gy, 3.6 + Math.random() * 2.4);
    }
    drawFrameRef.current();
  }, []);

  const handlePresetChange = (nextPreset: PresetId) => {
    setPreset(nextPreset);
    resetAndPrewarm(nextPreset);
  };

  const handlePaletteChange = (nextPalette: PaletteId) => {
    setPalette(nextPalette);
    if (simRef.current) {
      simRef.current.palette = nextPalette;
    }
    drawFrameRef.current();
  };

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (simRef.current) {
          simRef.current.inView = entries[0]?.isIntersecting ?? true;
        }
      },
      { threshold: 0.05 }
    );
    io.observe(section);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const displayCanvas = canvasRef.current;
    const sim = simRef.current;
    if (!displayCanvas || !sim) return;

    const displayCtx = displayCanvas.getContext('2d', { alpha: false });
    if (!displayCtx) return;

    // Offscreen 180x110 buffer for fast ImageData blitting
    const offCanvas = document.createElement('canvas');
    offCanvas.width = GRID_W;
    offCanvas.height = GRID_H;
    const offCtx = offCanvas.getContext('2d', { alpha: false });
    if (!offCtx) return;

    const imgData = offCtx.createImageData(GRID_W, GRID_H);
    const pixels = imgData.data;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = displayCanvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (displayCanvas.width !== w || displayCanvas.height !== h) {
        displayCanvas.width = w;
        displayCanvas.height = h;
      }
      displayCtx.imageSmoothingEnabled = true;
      displayCtx.imageSmoothingQuality = 'high';
    };

    const renderToCanvas = () => {
      const b = sim.b;
      const lut = PALETTE_LUTS[sim.palette];
      const embossBoost = PALETTE_MAP[sim.palette].embossBoost;

      for (let y = 0; y < GRID_H; y++) {
        const row = y * GRID_W;
        const prevRow = (y > 0 ? y - 1 : 0) * GRID_W;

        for (let x = 0; x < GRID_W; x++) {
          const idx = row + x;
          const bVal = b[idx];
          // Map active chemical B concentration [0.02..0.38] smoothly across full LUT
          const norm = Math.min(1, Math.max(0, (bVal - 0.02) / 0.36));
          const lutIdx = ((norm * 255) | 0) * 3;

          // Subtle microscopic directional relief from local B gradient
          const prevIdx = prevRow + (x > 0 ? x - 1 : 0);
          const shade = (bVal - b[prevIdx]) * embossBoost;

          const p = idx * 4;
          pixels[p] = clampByte(lut[lutIdx] + shade);
          pixels[p + 1] = clampByte(lut[lutIdx + 1] + shade);
          pixels[p + 2] = clampByte(lut[lutIdx + 2] + shade);
          pixels[p + 3] = 255;
        }
      }

      offCtx.putImageData(imgData, 0, 0);
      displayCtx.drawImage(offCanvas, 0, 0, displayCanvas.width, displayCanvas.height);
    };

    drawFrameRef.current = renderToCanvas;
    resize();

    const ro = new ResizeObserver(() => {
      resize();
      renderToCanvas();
    });
    ro.observe(displayCanvas);

    // Synchronously pre-warm 180 simulation steps on mount so rich patterns appear immediately
    seedRichColony(sim.a, sim.b);
    const initialCfg = PRESET_MAP[sim.preset];
    stepGrayScott(sim, initialCfg.f, initialCfg.k, PREWARM_STEPS);
    if (stepCounterRef.current) {
      stepCounterRef.current.textContent = sim.steps.toLocaleString();
    }
    renderToCanvas();

    let rafId = 0;
    let frameTick = 0;

    const loop = () => {
      if (sim.inView && !sim.paused) {
        const cfg = PRESET_MAP[sim.preset];
        stepGrayScott(sim, cfg.f, cfg.k, sim.substeps);
        renderToCanvas();
        frameTick++;
        if (frameTick % 6 === 0 && stepCounterRef.current) {
          stepCounterRef.current.textContent = sim.steps.toLocaleString();
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const paintChemicalAt = (gx: number, gy: number) => {
    const sim = simRef.current;
    if (!sim) return;
    const radius = 3.6;
    const rCeil = 4;
    const cx = Math.round(gx);
    const cy = Math.round(gy);
    for (let dy = -rCeil; dy <= rCeil; dy++) {
      const y = (cy + dy + GRID_H) % GRID_H;
      for (let dx = -rCeil; dx <= rCeil; dx++) {
        const dist = Math.hypot(dx, dy);
        if (dist <= radius) {
          const x = (cx + dx + GRID_W) % GRID_W;
          const idx = y * GRID_W + x;
          sim.a[idx] = 0.2;
          sim.b[idx] = 0.92;
        }
      }
    }
  };

  const clientToGrid = (e: React.PointerEvent<HTMLDivElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const u = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const v = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(1, rect.height)));
    return [u * (GRID_W - 1), v * (GRID_H - 1)];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const sim = simRef.current;
    if (!sim) return;
    const [gx, gy] = clientToGrid(e);
    sim.painting = true;
    sim.lastGx = gx;
    sim.lastGy = gy;
    setIsPainting(true);
    paintChemicalAt(gx, gy);
    drawFrameRef.current();
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const sim = simRef.current;
    if (!sim || !sim.painting) return;
    const [gx, gy] = clientToGrid(e);
    const dist = Math.hypot(gx - sim.lastGx, gy - sim.lastGy);
    const steps = Math.max(1, Math.ceil(dist / 1.5));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      paintChemicalAt(sim.lastGx + (gx - sim.lastGx) * t, sim.lastGy + (gy - sim.lastGy) * t);
    }
    sim.lastGx = gx;
    sim.lastGy = gy;
    if (sim.paused) {
      drawFrameRef.current();
    }
  };

  const handlePointerUp = () => {
    const sim = simRef.current;
    if (!sim || !sim.painting) return;
    sim.painting = false;
    setIsPainting(false);
  };

  const activePreset = PRESET_MAP[preset];
  const frameThemeClass =
    palette === 'porcelain' ? 'is-porcelain' : palette === 'lava' ? 'is-lava' : '';

  return (
    <section ref={sectionRef} id="bio" className="bio-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 15 / 生物形态生成算法 · TURING REACTION-DIFFUSION
            </div>
            <h2 className="specimen-title">
              图灵生命斑图实验室 <span className="serif-italic">Reaction Diffusion</span>
            </h2>
          </div>
          <p className="specimen-desc">
            实时求解 Gray-Scott 反应扩散偏微分方程：两种虚拟化学物质在 180×110 网格中相互扩散与催化吞噬，自发涌现出珊瑚迷宫、细胞分裂与斑马条纹；在画布上点击或拖拽即可播撒新的生命种子。
          </p>
        </div>

        <div className="bio-controls-bar">
          <div className="bio-pills-group">
            <div className="mode-pills" role="tablist" aria-label="图灵生物形态预设">
              {PRESETS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={preset === item.id}
                  className={`mode-pill ${preset === item.id ? 'active' : ''}`}
                  onClick={() => handlePresetChange(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="mode-pills" role="tablist" aria-label="染色调色板">
            {PALETTES.map((pal) => (
              <button
                key={pal.id}
                type="button"
                role="tab"
                aria-selected={palette === pal.id}
                className={`mode-pill bio-palette-pill ${palette === pal.id ? 'active' : ''}`}
                onClick={() => handlePaletteChange(pal.id)}
              >
                <span
                  className={`bio-swatch ${pal.isLight ? 'is-light' : ''}`}
                  style={{ background: pal.swatch }}
                  aria-hidden="true"
                />
                {pal.label}
              </button>
            ))}
          </div>
        </div>

        <div className={`bio-stage-frame ${frameThemeClass}`}>
          <div
            className="bio-canvas-wrap"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <canvas ref={canvasRef} className="bio-canvas" aria-label="图灵反应扩散实时画布" />

            <div className="bio-hud-top">
              <span className="bio-chip">
                <span className={`bio-chip-dot ${paused ? 'is-paused' : ''}`} aria-hidden="true" />
                <Dna size={12} />
                {activePreset.desc} · f={activePreset.f.toFixed(4)} k={activePreset.k.toFixed(4)}
              </span>

              <span className="bio-chip">
                {isPainting
                  ? '正在播种化学物质 B · 斑图萌发中'
                  : paused
                    ? '演化已暂停 · 点击继续或直接涂抹播种'
                    : '点击或拖拽画布播种化学物质 B'}
                {' · '}
                <span>
                  STEP <span ref={stepCounterRef}>{PREWARM_STEPS}</span>
                </span>
              </span>
            </div>
          </div>

          <div className="bio-dock">
            <div className="bio-dock-left">
              <label className="slider-field">
                <span>演化倍率</span>
                <input
                  type="range"
                  min={2}
                  max={14}
                  step={1}
                  value={substeps}
                  onChange={(e) => setSubsteps(Number(e.target.value))}
                  aria-label="演化倍率"
                />
                <span>{substeps}x</span>
              </label>

              <span className="bio-formula-badge">
                GRAY-SCOTT PDE · {GRID_W}×{GRID_H} FLOAT32 GRID
              </span>
            </div>

            <div className="bio-dock-actions">
              <button type="button" className="shockwave-btn" onClick={seedRandomBurst}>
                <Sparkles size={13} />
                随机播种
              </button>

              <button
                type="button"
                className="dock-icon-btn"
                onClick={() => setPaused((p) => !p)}
              >
                {paused ? <Play size={13} /> : <Pause size={13} />}
                {paused ? '继续' : '暂停'}
              </button>

              <button
                type="button"
                className="dock-icon-btn"
                onClick={() => resetAndPrewarm(preset)}
              >
                <RotateCcw size={13} />
                重置并预演
              </button>
            </div>
          </div>
        </div>

        <div className="bio-hint-row">
          <span>
            PDE: ∂A/∂t = Dₐ∇²A − AB² + f(1−A) · ∂B/∂t = D_b∇²B + AB² − (k+f)B
          </span>
          <span>180 步同步预演即刻成形 · 离屏自动休眠省电</span>
        </div>
      </div>
    </section>
  );
}
