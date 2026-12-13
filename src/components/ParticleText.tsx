import { useCallback, useEffect, useRef, useState } from 'react';
import { Magnet, Orbit, RotateCcw, Sparkles, Type, Zap } from 'lucide-react';
import './ParticleText.css';

type ForceMode = 'repel' | 'vortex' | 'attract';
type PaletteKey = 'vermilion' | 'cyan' | 'champagne' | 'emerald';

interface Particle {
  x: number;
  y: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  size: number;
  colorIdx: number;
  phase: number;
  drag: number;
}

interface PaletteConfig {
  label: string;
  en: string;
  colors: [string, string, string];
  glow: string;
  swatch: string;
}

const PRESETS = ['星尘矩阵', 'MOTION', '2026 LAB', '光影秩序'] as const;

const FORCE_MODES: { id: ForceMode; label: string; en: string }[] = [
  { id: 'repel', label: '排斥气场', en: 'REPEL' },
  { id: 'vortex', label: '漩涡引力', en: 'VORTEX' },
  { id: 'attract', label: '聚光吸引', en: 'ATTRACT' },
];

const PALETTES: Record<PaletteKey, PaletteConfig> = {
  vermilion: {
    label: '星火朱红',
    en: 'Vermilion',
    colors: ['#ff5b37', '#ff9a62', '#fff1e6'],
    glow: 'rgba(255, 91, 55, 0.24)',
    swatch: '#ff5b37',
  },
  cyan: {
    label: '赛博冰蓝',
    en: 'Ice Cyan',
    colors: ['#38bdf8', '#7dd3fc', '#f0f9ff'],
    glow: 'rgba(56, 189, 248, 0.22)',
    swatch: '#38bdf8',
  },
  champagne: {
    label: '鎏金香槟',
    en: 'Champagne',
    colors: ['#f59e0b', '#fcd34d', '#fffbeb'],
    glow: 'rgba(245, 158, 11, 0.22)',
    swatch: '#f59e0b',
  },
  emerald: {
    label: '极光翠影',
    en: 'Aurora Mint',
    colors: ['#10b981', '#6ee7b7', '#ecfdf5'],
    glow: 'rgba(16, 185, 129, 0.22)',
    swatch: '#10b981',
  },
};

const PALETTE_KEYS: PaletteKey[] = ['vermilion', 'cyan', 'champagne', 'emerald'];

function sampleTextTargets(
  text: string,
  width: number,
  height: number,
  targetCount = 2200
): Array<{ x: number; y: number }> {
  const clean = text.trim() || '星尘矩阵';
  const off = document.createElement('canvas');
  const w = Math.max(240, Math.floor(width));
  const h = Math.max(180, Math.floor(height));
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) return [];

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Fit font size cleanly to container
  let fontSize = Math.min(h * 0.44, 176);
  const fontStack =
    '"Plus Jakarta Sans", "PingFang SC", "Noto Sans SC", "Microsoft YaHei", sans-serif';
  ctx.font = `800 ${fontSize}px ${fontStack}`;
  const maxWidth = w * 0.84;
  const measured = ctx.measureText(clean).width;
  if (measured > maxWidth && measured > 0) {
    fontSize = Math.max(32, Math.floor(fontSize * (maxWidth / measured)));
    ctx.font = `800 ${fontSize}px ${fontStack}`;
  }

  ctx.fillText(clean, w * 0.5, h * 0.52);

  const img = ctx.getImageData(0, 0, w, h).data;
  const raw: Array<{ x: number; y: number }> = [];
  const baseStep = Math.max(2, Math.floor(Math.min(w, h) / 145));

  for (let y = 0; y < h; y += baseStep) {
    for (let x = 0; x < w; x += baseStep) {
      const alpha = img[(y * w + x) * 4 + 3];
      if (alpha > 110) {
        raw.push({ x, y });
      }
    }
  }

  if (raw.length <= targetCount) {
    return raw;
  }

  // Deterministic stride subsampling so count stays around ~2,200
  const result: Array<{ x: number; y: number }> = [];
  const stride = raw.length / targetCount;
  for (let i = 0; i < targetCount; i++) {
    const idx = Math.min(raw.length - 1, Math.floor(i * stride));
    result.push(raw[idx]);
  }
  return result;
}

export function ParticleText() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [text, setText] = useState<string>('星尘矩阵');
  const [forceMode, setForceMode] = useState<ForceMode>('repel');
  const [palette, setPalette] = useState<PaletteKey>('vermilion');
  const [particleSize, setParticleSize] = useState<number>(2.1);
  const [stiffness, setStiffness] = useState<number>(0.075);
  const [particleCount, setParticleCount] = useState<number>(0);
  const [isVisible, setIsVisible] = useState<boolean>(true);
  const [explodeCount, setExplodeCount] = useState<number>(0);

  const inViewRef = useRef<boolean>(true);
  const particlesRef = useRef<Particle[]>([]);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 960, h: 480 });
  const pointerRef = useRef<{ x: number; y: number; active: boolean; radius: number }>({
    x: 480,
    y: 240,
    active: false,
    radius: 118,
  });

  const configRef = useRef({
    forceMode,
    palette,
    particleSize,
    stiffness,
  });
  configRef.current = { forceMode, palette, particleSize, stiffness };

  const rebuildParticles = useCallback((sourceText: string, scatterOnInit = false) => {
    const { w, h } = sizeRef.current;
    if (w <= 0 || h <= 0) return;

    const targets = sampleTextTargets(sourceText, w, h, 2200);
    const existing = particlesRef.current;
    const next: Particle[] = new Array(targets.length);
    const cx = w * 0.5;
    const cy = h * 0.5;

    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      const prev = existing[i];
      if (prev && !scatterOnInit) {
        next[i] = {
          ...prev,
          tx: t.x,
          ty: t.y,
        };
      } else {
        const angle = Math.random() * Math.PI * 2;
        const dist = scatterOnInit ? 120 + Math.random() * 240 : 18 + Math.random() * 44;
        next[i] = {
          x: scatterOnInit ? cx + Math.cos(angle) * dist : t.x + Math.cos(angle) * dist,
          y: scatterOnInit ? cy + Math.sin(angle) * dist : t.y + Math.sin(angle) * dist,
          tx: t.x,
          ty: t.y,
          vx: (Math.random() - 0.5) * 4,
          vy: (Math.random() - 0.5) * 4,
          size: 0.72 + Math.random() * 0.65,
          colorIdx: i % 3 === 0 ? 0 : i % 5 === 0 ? 2 : 1,
          phase: Math.random() * Math.PI * 2,
          drag: 0.855 + Math.random() * 0.045,
        };
      }
    }

    particlesRef.current = next;
    setParticleCount(next.length);
  }, []);

  const triggerExplode = useCallback((originX?: number, originY?: number) => {
    const { w, h } = sizeRef.current;
    const cx = originX ?? w * 0.5;
    const cy = originY ?? h * 0.5;
    const list = particlesRef.current;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      const dx = p.x - cx + (Math.random() - 0.5) * 14;
      const dy = p.y - cy + (Math.random() - 0.5) * 14;
      const dist = Math.hypot(dx, dy) || 1;
      const impulse = 14 + Math.random() * 24;
      p.vx += (dx / dist) * impulse + (Math.random() - 0.5) * 8;
      p.vy += (dy / dist) * impulse + (Math.random() - 0.5) * 8;
    }
    setExplodeCount((c) => c + 1);
  }, []);

  // IntersectionObserver for offscreen pause
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        inViewRef.current = visible;
        setIsVisible(visible);
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Rebuild targets when text changes
  useEffect(() => {
    rebuildParticles(text, false);
  }, [text, rebuildParticles]);

  // Canvas resize + main rAF physics loop
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(340, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizeRef.current = { w, h };
      rebuildParticles(textRef.current, particlesRef.current.length === 0);
    };

    const ro = new ResizeObserver(() => syncSize());
    ro.observe(stage);
    syncSize();

    let rafId = 0;
    let time = 0;

    const tick = () => {
      rafId = window.requestAnimationFrame(tick);
      if (!inViewRef.current) return;

      time += 0.018;
      const { w, h } = sizeRef.current;
      const {
        forceMode: mode,
        palette: palKey,
        particleSize: baseSize,
        stiffness: k,
      } = configRef.current;
      const pal = PALETTES[palKey];
      const ptr = pointerRef.current;
      const list = particlesRef.current;

      // Subtle motion trail fade on obsidian surface
      ctx.fillStyle = 'rgba(7, 8, 11, 0.34)';
      ctx.fillRect(0, 0, w, h);

      // Soft ambient glow behind typography
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, w * 0.44);
      grad.addColorStop(0, pal.glow);
      grad.addColorStop(1, 'rgba(7, 8, 11, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Draw interactive field indicator ring
      if (ptr.active) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(ptr.x, ptr.y, ptr.radius, 0, Math.PI * 2);
        ctx.strokeStyle =
          mode === 'repel'
            ? 'rgba(255, 91, 55, 0.28)'
            : mode === 'vortex'
              ? 'rgba(56, 189, 248, 0.30)'
              : 'rgba(16, 185, 129, 0.30)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);
        ctx.stroke();
        ctx.restore();
      }

      const radius = ptr.radius;
      const radiusSq = radius * radius;

      for (let i = 0; i < list.length; i++) {
        const p = list[i];

        // Spring restoring force
        const ax = (p.tx - p.x) * k;
        const ay = (p.ty - p.y) * k;
        p.vx += ax;
        p.vy += ay;

        // Subtle organic micro-float when settled
        p.vx += Math.cos(time * 1.4 + p.phase) * 0.028;
        p.vy += Math.sin(time * 1.2 + p.phase) * 0.028;

        // Pointer force field
        if (ptr.active) {
          const dx = p.x - ptr.x;
          const dy = p.y - ptr.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < radiusSq && distSq > 0.01) {
            const dist = Math.sqrt(distSq);
            const falloff = 1 - dist / radius;
            const nx = dx / dist;
            const ny = dy / dist;

            if (mode === 'repel') {
              const strength = falloff * falloff * 11.5;
              p.vx += nx * strength;
              p.vy += ny * strength;
            } else if (mode === 'vortex') {
              // Tangential swirl + gentle inward pull
              const swirl = falloff * 7.8;
              const pull = falloff * 2.2;
              p.vx += -ny * swirl - nx * pull;
              p.vy += nx * swirl - ny * pull;
            } else {
              // Attract spotlight
              const pull = falloff * 6.5;
              p.vx -= nx * pull;
              p.vy -= ny * pull;
            }
          }
        }

        p.vx *= p.drag;
        p.vy *= p.drag;
        p.x += p.vx;
        p.y += p.vy;

        const speed = Math.hypot(p.vx, p.vy);
        const r = Math.max(0.8, baseSize * p.size * (1 + Math.min(speed * 0.04, 0.55)));
        const color = speed > 4.2 ? pal.colors[2] : pal.colors[p.colorIdx];

        ctx.fillStyle = color;
        ctx.fillRect(p.x - r * 0.5, p.y - r * 0.5, r, r);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [rebuildParticles]);

  const textRef = useRef<string>(text);
  textRef.current = text;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    pointerRef.current.x = e.clientX - rect.left;
    pointerRef.current.y = e.clientY - rect.top;
    pointerRef.current.active = true;
  };

  const handlePointerLeave = () => {
    pointerRef.current.active = false;
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    triggerExplode(e.clientX - rect.left, e.clientY - rect.top);
  };

  return (
    <section ref={sectionRef} id="particletext" className="section-block ptxt-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 51 / 76 · 文字特效 · PARTICLE TYPOGRAPHY</div>
            <h2 className="specimen-title">
              物理粒子文字聚合与炸散台 <span className="serif-italic">Particle Text</span>
            </h2>
          </div>
          <p className="specimen-desc">
            离屏 Canvas 将任意中英文实时采样为约 2,200 颗发光弹簧粒子。移动指针切换排斥、漩涡与聚光力场，或点击舞台触发径向炸散重组。
          </p>
        </div>

        <div className="ptxt-toolbar">
          <div className="ptxt-input-group">
            <label className="ptxt-input-wrap" aria-label="自定义粒子文字">
              <Type size={14} className="ptxt-input-icon" />
              <input
                type="text"
                value={text}
                maxLength={14}
                onChange={(e) => setText(e.target.value)}
                placeholder="输入文字..."
                className="ptxt-text-input"
              />
            </label>
            <div className="ptxt-presets">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`ptxt-preset-btn ${text === preset ? 'active' : ''}`}
                  onClick={() => setText(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="tactile-btn ptxt-explode-btn"
            onClick={() => triggerExplode()}
          >
            <Zap size={14} />
            <span>一键炸散重组</span>
          </button>
        </div>

        <div
          ref={stageRef}
          className="ptxt-stage"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          onClick={handleStageClick}
        >
          <canvas ref={canvasRef} className="ptxt-canvas" />

          <div className="ptxt-hud-top">
            <div className="ptxt-chip mono">
              <span className={`ptxt-dot ${isVisible ? 'live' : ''}`} />
              <span>粒子数 {particleCount.toLocaleString()}</span>
            </div>
            <div className="ptxt-chip mono">
              <span>力场 · {FORCE_MODES.find((m) => m.id === forceMode)?.label}</span>
            </div>
            <div className="ptxt-chip mono">
              <span>{isVisible ? '60FPS 运行中' : '离屏节能休眠'}</span>
            </div>
          </div>

          <div className="ptxt-hud-bottom mono">
            <span>移动指针搅动粒子场 · 点击画布局部炸散</span>
            <span>累计脉冲 #{explodeCount}</span>
          </div>
        </div>

        <div className="ptxt-controls">
          <div className="ptxt-control-block">
            <span className="ptxt-control-label">交互力场模式</span>
            <div className="ptxt-pill-row">
              {FORCE_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`ptxt-pill ${forceMode === m.id ? 'active' : ''}`}
                  onClick={() => setForceMode(m.id)}
                >
                  {m.id === 'repel' && <Sparkles size={13} />}
                  {m.id === 'vortex' && <Orbit size={13} />}
                  {m.id === 'attract' && <Magnet size={13} />}
                  <span>{m.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="ptxt-control-block">
            <span className="ptxt-control-label">荧光配色方案</span>
            <div className="ptxt-pill-row">
              {PALETTE_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  className={`ptxt-pill ${palette === key ? 'active' : ''}`}
                  onClick={() => setPalette(key)}
                >
                  <span
                    className="ptxt-swatch"
                    style={{ backgroundColor: PALETTES[key].swatch }}
                  />
                  <span>{PALETTES[key].label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="ptxt-sliders">
            <label className="ptxt-slider-item">
              <div className="ptxt-slider-head">
                <span>粒子尺寸</span>
                <span className="mono">{particleSize.toFixed(1)} px</span>
              </div>
              <input
                type="range"
                min={1.1}
                max={4.2}
                step={0.1}
                value={particleSize}
                onChange={(e) => setParticleSize(Number(e.target.value))}
              />
            </label>

            <label className="ptxt-slider-item">
              <div className="ptxt-slider-head">
                <span>弹簧刚度</span>
                <span className="mono">{(stiffness * 100).toFixed(1)}%</span>
              </div>
              <input
                type="range"
                min={0.025}
                max={0.16}
                step={0.005}
                value={stiffness}
                onChange={(e) => setStiffness(Number(e.target.value))}
              />
            </label>

            <button
              type="button"
              className="ptxt-reset-btn"
              onClick={() => {
                setParticleSize(2.1);
                setStiffness(0.075);
                setForceMode('repel');
                rebuildParticles(text, true);
              }}
              title="重置物理参数"
            >
              <RotateCcw size={14} />
              <span>重置</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
