import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Flame,
  Sliders,
  Sparkles,
  Sun,
  Type,
  Zap,
} from 'lucide-react';
import './NeonSignText.css';

type NeonThemeId = 'tokyo' | 'cyber' | 'amber' | 'dual';

interface NeonColorSpec {
  core: string;
  inner: string;
  outer: string;
  spill: string;
  spark: string;
}

interface NeonTheme {
  id: NeonThemeId;
  label: string;
  tag: string;
  primary: NeonColorSpec;
  secondary?: NeonColorSpec;
}

interface TubeState {
  lit: boolean;
  startupTimer: number; // >0 means playing realistic ballast startup stutter
  flickerDip: number;   // 0 = full bright, 1 = momentary blackout dip
  flickerHold: number;
}

interface ElectricSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  len: number;
}

const THEMES: NeonTheme[] = [
  {
    id: 'tokyo',
    label: '东京绯红',
    tag: 'TOKYO CRIMSON · 640nm Ne',
    primary: {
      core: '#fff5f5',
      inner: '#ff3b5c',
      outer: '#ff1744',
      spill: 'rgba(255, 45, 85, 0.34)',
      spark: '#ff8da1',
    },
  },
  {
    id: 'cyber',
    label: '赛博冰青',
    tag: 'ICE ARGON · 488nm Ar',
    primary: {
      core: '#f0fdff',
      inner: '#22d3ee',
      outer: '#0284c7',
      spill: 'rgba(34, 211, 238, 0.32)',
      spark: '#a5f3fc',
    },
  },
  {
    id: 'amber',
    label: '复古暖琥珀',
    tag: 'VINTAGE AMBER · 589nm Na',
    primary: {
      core: '#fffbeb',
      inner: '#fbbf24',
      outer: '#ea580c',
      spill: 'rgba(245, 158, 11, 0.34)',
      spark: '#fde68a',
    },
  },
  {
    id: 'dual',
    label: '双色霓虹',
    tag: 'DUAL GAS · Ne + Ar',
    primary: {
      core: '#fff5f2',
      inner: '#ff4d37',
      outer: '#e11d48',
      spill: 'rgba(255, 77, 55, 0.32)',
      spark: '#ffb4a2',
    },
    secondary: {
      core: '#f0fcff',
      inner: '#38bdf8',
      outer: '#0ea5e9',
      spill: 'rgba(56, 189, 248, 0.32)',
      spark: '#bae6fd',
    },
  },
];

const PRESETS: string[] = ['OPEN 24H', '星光夜色', 'MIDNIGHT', 'NEON LAB'];

export function NeonSignText() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sparkCanvasRef = useRef<HTMLCanvasElement>(null);
  const charBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const wallSpillRef = useRef<HTMLDivElement>(null);

  const [themeId, setThemeId] = useState<NeonThemeId>('tokyo');
  const [text, setText] = useState<string>(PRESETS[0]);
  const [flickerIntensity, setFlickerIntensity] = useState<number>(48);
  const [litMask, setLitMask] = useState<boolean[]>(() => Array.from(PRESETS[0]).map(() => true));

  const inViewRef = useRef<boolean>(true);
  const flickerRef = useRef<number>(flickerIntensity);
  const themeRef = useRef<NeonThemeId>(themeId);
  const tubeStatesRef = useRef<TubeState[]>([]);
  const sparksRef = useRef<ElectricSpark[]>([]);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 960, h: 480 });

  useEffect(() => {
    flickerRef.current = flickerIntensity;
  }, [flickerIntensity]);

  useEffect(() => {
    themeRef.current = themeId;
  }, [themeId]);

  const displayText = text.trim().length > 0 ? text : 'NEON';
  const glyphs = useMemo(() => Array.from(displayText), [displayText]);
  const activeTheme = THEMES.find((t) => t.id === themeId) ?? THEMES[0];

  // Sync tube array whenever text changes
  useEffect(() => {
    tubeStatesRef.current = glyphs.map((_, i) => ({
      lit: true,
      startupTimer: 0.45 + i * 0.06,
      flickerDip: 0,
      flickerHold: 0,
    }));
    setLitMask(glyphs.map(() => true));
  }, [glyphs]);

  const getColorForIndex = useCallback(
    (idx: number, tId: NeonThemeId): NeonColorSpec => {
      const theme = THEMES.find((t) => t.id === tId) ?? THEMES[0];
      if (tId === 'dual' && theme.secondary) {
        const splitAt = Math.ceil(glyphs.length * 0.5);
        return idx < splitAt ? theme.primary : theme.secondary;
      }
      return theme.primary;
    },
    [glyphs.length]
  );

  const emitTubeSparks = useCallback((idx: number, count: number, burstSpeed = 190) => {
    const stage = stageRef.current;
    const btn = charBtnRefs.current[idx];
    if (!stage || !btn) return;
    const sRect = stage.getBoundingClientRect();
    const bRect = btn.getBoundingClientRect();
    const cx = bRect.left - sRect.left + bRect.width * 0.5;
    const cy = bRect.top - sRect.top + bRect.height * 0.52;
    const spec = getColorForIndex(idx, themeRef.current);

    const sparks = sparksRef.current;
    for (let i = 0; i < count; i += 1) {
      if (sparks.length > 160) sparks.shift();
      const ang = -Math.PI * 0.85 + Math.random() * Math.PI * 1.7;
      const spd = (0.3 + Math.random() * 0.9) * burstSpeed;
      sparks.push({
        x: cx + (Math.random() - 0.5) * bRect.width * 0.45,
        y: cy + (Math.random() - 0.5) * bRect.height * 0.35,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 45,
        life: 0,
        maxLife: 0.24 + Math.random() * 0.34,
        color: Math.random() < 0.4 ? '#ffffff' : spec.spark,
        len: 4 + Math.random() * 7,
      });
    }
  }, [getColorForIndex]);

  // IntersectionObserver to pause rAF offscreen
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

  // Ballast Flicker Physics + Canvas 2D Electrical Sparks Loop
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = sparkCanvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const updateSize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(340, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      sizeRef.current = { w, h };
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(stage);

    let rafId = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (inViewRef.current) {
        const tubes = tubeStatesRef.current;
        const btns = charBtnRefs.current;
        const intensity = flickerRef.current / 100;
        let totalGlow = 0;
        let activeChars = 0;

        for (let i = 0; i < tubes.length; i += 1) {
          const tb = tubes[i];
          const el = btns[i];
          if (!el) continue;

          let brightness = 0;

          if (tb.lit) {
            activeChars += 1;

            if (tb.startupTimer > 0) {
              // Authentic fluorescent/neon ballast startup stutter
              tb.startupTimer = Math.max(0, tb.startupTimer - dt);
              const stutter = Math.sin(now * 0.085 + i * 3.1) > 0.15 ? 1 : 0.12;
              brightness = tb.startupTimer < 0.14 ? 1 : stutter;
              if (Math.random() < dt * 7) {
                emitTubeSparks(i, 4, 150);
              }
            } else if (tb.flickerHold > 0) {
              tb.flickerHold = Math.max(0, tb.flickerHold - dt);
              brightness = 1 - tb.flickerDip;
            } else {
              // Subtle 60Hz AC hum + probabilistic ballast glitch
              const acHum = 0.96 + Math.sin(now * 0.045 + i * 1.7) * 0.04;
              brightness = acHum;

              const glitchChance = intensity * intensity * dt * 1.65;
              if (Math.random() < glitchChance) {
                tb.flickerDip = 0.55 + Math.random() * 0.42;
                tb.flickerHold = 0.035 + Math.random() * 0.095;
                if (tb.flickerDip > 0.72) {
                  emitTubeSparks(i, 5 + Math.floor(Math.random() * 5), 175);
                }
              }
            }
          }

          totalGlow += brightness;
          el.style.setProperty('--tube-bright', brightness.toFixed(3));
        }

        // Modulate overall ambient wall spill smoothly
        if (wallSpillRef.current) {
          const avg = activeChars > 0 ? totalGlow / Math.max(1, tubes.length) : 0;
          wallSpillRef.current.style.opacity = (0.14 + avg * 0.86).toFixed(3);
        }

        // Render electrical sparks on Canvas 2D
        const { w, h } = sizeRef.current;
        ctx.clearRect(0, 0, w, h);

        const sparks = sparksRef.current;
        if (sparks.length > 0) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.lineCap = 'round';
          for (let i = sparks.length - 1; i >= 0; i -= 1) {
            const sp = sparks[i];
            sp.life += dt;
            if (sp.life >= sp.maxLife) {
              sparks.splice(i, 1);
              continue;
            }
            sp.vy += 680 * dt;
            sp.vx *= Math.pow(0.95, dt * 60);
            sp.x += sp.vx * dt;
            sp.y += sp.vy * dt;

            const alpha = Math.max(0, 1 - sp.life / sp.maxLife);
            const speed = Math.hypot(sp.vx, sp.vy) || 1;
            const tailX = sp.x - (sp.vx / speed) * sp.len;
            const tailY = sp.y - (sp.vy / speed) * sp.len;

            ctx.strokeStyle = sp.color;
            ctx.globalAlpha = alpha;
            ctx.lineWidth = 1.6 * alpha + 0.5;
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(sp.x, sp.y);
            ctx.stroke();

            // Hot spark tip
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 1.3 * alpha, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [emitTubeSparks]);

  const handleToggleTube = (idx: number) => {
    const tb = tubeStatesRef.current[idx];
    if (!tb) return;

    const nextLit = !tb.lit;
    tb.lit = nextLit;
    tb.flickerHold = 0;
    tb.flickerDip = 0;

    if (nextLit) {
      // Slap-on realistic startup stutter + bright spark spray
      tb.startupTimer = 0.52;
      emitTubeSparks(idx, 12, 220);
    } else {
      // Turn off to cold dark glass with tiny discharge pop
      tb.startupTimer = 0;
      emitTubeSparks(idx, 5, 130);
    }

    setLitMask((prev) => {
      const copy = [...prev];
      copy[idx] = nextLit;
      return copy;
    });
  };

  const handleLightAll = () => {
    tubeStatesRef.current.forEach((tb, idx) => {
      tb.lit = true;
      tb.startupTimer = 0.35 + idx * 0.055;
      tb.flickerHold = 0;
      if (glyphs[idx] !== ' ') {
        emitTubeSparks(idx, 6, 175);
      }
    });
    setLitMask(glyphs.map(() => true));
  };

  const nonSpaceTotal = glyphs.filter((c) => c !== ' ').length;
  const litCount = glyphs.reduce(
    (acc, ch, idx) => (ch !== ' ' && (litMask[idx] ?? true) ? acc + 1 : acc),
    0
  );

  return (
    <section ref={sectionRef} id="neontext" className="section-block neonsign-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 58 / 76 · 文字特效 · REALISTIC NEON TUBE</div>
            <h2 className="specimen-title">
              真实物理玻璃霓虹灯管文字 <span className="serif-italic">Neon Tube Sign</span>
            </h2>
          </div>
          <p className="specimen-desc">
            多层玻璃气体放电光学模型：白炽灯芯、气体辉光、暗墙漫反射溢出、电极支架与镇流器概率电火花。点击任意字符可单独拍打或熄灭该玻璃灯管。
          </p>
        </div>

        <div className="neonsign-shell">
          <div className="neonsign-toolbar">
            <div className="neonsign-pills" role="tablist" aria-label="霓虹灯管色系">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={themeId === t.id}
                  className={`neonsign-pill ${themeId === t.id ? 'active' : ''}`}
                  style={{ '--pill-accent': t.primary.inner } as CSSProperties}
                  onClick={() => setThemeId(t.id)}
                >
                  <span className="neonsign-pill-dot" />
                  {t.label}
                </button>
              ))}
            </div>

            <div className="neonsign-right-controls">
              <label className="neonsign-slider-wrap">
                <Sliders size={13} />
                <span>闪烁强度</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={flickerIntensity}
                  onChange={(e) => setFlickerIntensity(Number(e.target.value))}
                />
                <span className="neonsign-slider-val mono">{flickerIntensity}%</span>
              </label>

              <button type="button" className="neonsign-ignite-btn" onClick={handleLightAll}>
                <Sun size={14} />
                全部点亮
              </button>
            </div>
          </div>

          <div className="neonsign-input-bar">
            <label className="neonsign-input-wrap">
              <Type size={15} className="neonsign-input-icon" aria-hidden="true" />
              <input
                type="text"
                className="neonsign-input"
                value={text}
                maxLength={18}
                placeholder="输入霓虹灯牌文案，例如：OPEN 24H 或 星光夜色..."
                aria-label="自定义霓虹灯牌文字"
                onChange={(e) => setText(e.target.value)}
              />
            </label>

            <div className="neonsign-presets">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`neonsign-preset-btn ${text === p ? 'active' : ''}`}
                  onClick={() => setText(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div ref={stageRef} className={`neonsign-stage neonsign-stage--${themeId}`}>
            <div className="neonsign-brick-wall" aria-hidden="true" />
            <div
              ref={wallSpillRef}
              className="neonsign-wall-spill"
              style={
                {
                  '--spill-a': activeTheme.primary.spill,
                  '--spill-b': (activeTheme.secondary ?? activeTheme.primary).spill,
                } as CSSProperties
              }
              aria-hidden="true"
            />

            <div className="neonsign-stage-top mono">
              <span className="neonsign-live-badge">
                <Zap size={12} />
                {activeTheme.tag}
              </span>
              <span>
                TUBES LIT · {String(litCount).padStart(2, '0')} / {String(nonSpaceTotal).padStart(2, '0')}
              </span>
            </div>

            {/* Steel wall mounting frame & power conduit */}
            <div className="neonsign-sign-frame">
              <div className="neonsign-mount-rail neonsign-mount-rail--top" aria-hidden="true" />
              <div className="neonsign-mount-rail neonsign-mount-rail--bottom" aria-hidden="true" />

              <div className="neonsign-tubes-row" role="group" aria-label="可点击交互的霓虹玻璃灯管">
                {glyphs.map((ch, idx) => {
                  const isSpace = ch === ' ';
                  if (isSpace) {
                    return (
                      <span key={`sp-${idx}`} className="neonsign-space" aria-hidden="true">
                        {'\u00A0'}
                      </span>
                    );
                  }
                  const spec = getColorForIndex(idx, themeId);
                  const isLit = litMask[idx] ?? true;
                  return (
                    <button
                      key={`${idx}-${ch}`}
                      ref={(el) => {
                        charBtnRefs.current[idx] = el;
                      }}
                      type="button"
                      className={`neonsign-tube ${isLit ? 'is-lit' : 'is-cold'}`}
                      style={
                        {
                          '--neon-core': spec.core,
                          '--neon-inner': spec.inner,
                          '--neon-outer': spec.outer,
                          '--neon-spill': spec.spill,
                        } as CSSProperties
                      }
                      aria-pressed={isLit}
                      title={isLit ? `点击熄灭「${ch}」玻璃灯管` : `点击重启点亮「${ch}」灯管`}
                      onClick={() => handleToggleTube(idx)}
                    >
                      <span className="neonsign-bracket neonsign-bracket--top" aria-hidden="true" />
                      <span className="neonsign-bracket neonsign-bracket--bot" aria-hidden="true" />
                      <span className="neonsign-glyph-back" aria-hidden="true">
                        {ch}
                      </span>
                      <span className="neonsign-glyph-core">{ch}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <canvas ref={sparkCanvasRef} className="neonsign-spark-canvas" aria-hidden="true" />

            <div className="neonsign-stage-hud mono">
              <span className="neonsign-hud-chip">
                <Sparkles size={12} />
                点击任意单个字符可熄灭为冷玻璃或拍打重燃起辉
              </span>
              <span className="neonsign-hud-chip">
                <Flame size={12} />
                BALLAST FLICKER · {flickerIntensity}%
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
