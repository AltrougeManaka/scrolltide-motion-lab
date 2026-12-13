import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Magnet,
  Orbit,
  Sliders,
  Sparkles,
  Type,
  Waves,
  Wind,
} from 'lucide-react';
import './MagneticGlyphField.css';

type FieldMode = 'magnify' | 'gravity' | 'repel' | 'ripple';

interface ModeInfo {
  id: FieldMode;
  label: string;
  tag: string;
  hint: string;
}

interface GlyphPhysics {
  restX: number;
  restY: number;
  dx: number;
  dy: number;
  vx: number;
  vy: number;
  scale: number;
  vScale: number;
  weight: number;
  vWeight: number;
  rot: number;
  vRot: number;
  energy: number;
}

interface RippleWave {
  x: number;
  y: number;
  born: number;
  strength: number;
  speed: number;
}

const MODES: ModeInfo[] = [
  {
    id: 'magnify',
    label: '磁力放大镜',
    tag: 'OPTICAL MAGNIFY LENS',
    hint: '指针划过字符阵列，局部字重与比例同步膨胀并柔和推开邻字',
  },
  {
    id: 'gravity',
    label: '引力黑洞',
    tag: 'GRAVITY SINGULARITY',
    hint: '强引力中心将周围字形向视界聚拢并产生微弱轨道旋涡',
  },
  {
    id: 'repel',
    label: '排斥气场',
    tag: 'REPULSIVE FORCE FIELD',
    hint: '同极磁力气场将字符向四周推散，移开后由弹簧阻尼精准回位',
  },
  {
    id: 'ripple',
    label: '声波涟漪',
    tag: 'ACOUSTIC WAVE RIPPLE',
    hint: '移动或点击舞台任意位置激发同心声波，字符随波峰起落发光',
  },
];

const PRESETS: { label: string; text: string }[] = [
  { label: '磁力字距场', text: 'MAGNETIC TYPE / 磁力字距与可变字重场 / MOTION LAB' },
  { label: '光影与秩序', text: 'LIGHT & GRAVITY / 光影雕琢交互的秩序 / ZERO LAG' },
  { label: '弹性排版', text: 'SPRING GLYPHS / 逐字弹簧动力学实验 / 120 FPS' },
  { label: '声波矩阵', text: 'SONIC FIELD / 声波涟漪与微距形变 / SCROLLTIDE' },
];

function lerpColor(t: number, mode: FieldMode): string {
  const c = Math.max(0, Math.min(1, t));
  if (c < 0.04) return '#e5e8ee';
  // Base neutral: (229, 232, 238)
  let r2 = 255;
  let g2 = 91;
  let b2 = 55;
  if (mode === 'gravity') {
    r2 = 56;
    g2 = 189;
    b2 = 248;
  } else if (mode === 'repel') {
    r2 = 245;
    g2 = 158;
    b2 = 11;
  } else if (mode === 'ripple') {
    r2 = 56;
    g2 = 212;
    b2 = 255;
  }
  const r = Math.round(229 + (r2 - 229) * c);
  const g = Math.round(232 + (g2 - 232) * c);
  const b = Math.round(238 + (b2 - 238) * c);
  return `rgb(${r}, ${g}, ${b})`;
}

export function MagneticGlyphField() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fieldRingRef = useRef<HTMLDivElement>(null);
  const glyphElsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const statesRef = useRef<GlyphPhysics[]>([]);
  const ripplesRef = useRef<RippleWave[]>([]);

  const [mode, setMode] = useState<FieldMode>('magnify');
  const [text, setText] = useState<string>(PRESETS[0].text);
  const [radius, setRadius] = useState<number>(190);
  const [force, setForce] = useState<number>(1.15);

  const inViewRef = useRef<boolean>(true);
  const modeRef = useRef<FieldMode>(mode);
  const radiusRef = useRef<number>(radius);
  const forceRef = useRef<number>(force);
  const pointerRef = useRef<{
    x: number;
    y: number;
    active: boolean;
    lastRippleX: number;
    lastRippleY: number;
    lastRippleTime: number;
  }>({
    x: 0,
    y: 0,
    active: false,
    lastRippleX: 0,
    lastRippleY: 0,
    lastRippleTime: 0,
  });

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    radiusRef.current = radius;
  }, [radius]);

  useEffect(() => {
    forceRef.current = force;
  }, [force]);

  // Split by '/' into balanced editorial rows
  const lines = useMemo(() => {
    const raw = text.trim().length > 0 ? text : 'MAGNETIC TYPE / 磁力字距场';
    return raw
      .split('/')
      .map((l) => l.trim())
      .filter((l) => l.length > 0)
      .slice(0, 4);
  }, [text]);

  const flatGlyphs = useMemo(() => {
    const items: { char: string; lineIndex: number; charIndex: number; globalIndex: number }[] = [];
    let gi = 0;
    lines.forEach((line, li) => {
      Array.from(line).forEach((ch, ci) => {
        items.push({ char: ch, lineIndex: li, charIndex: ci, globalIndex: gi });
        gi += 1;
      });
    });
    return items;
  }, [lines]);

  // Auto-pause rAF when offscreen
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

  // Measure glyph rest positions (zero layout thrash during rAF!)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const measure = () => {
      const stageRect = stage.getBoundingClientRect();
      const count = flatGlyphs.length;
      const prev = statesRef.current;
      const next: GlyphPhysics[] = new Array(count);

      for (let i = 0; i < count; i += 1) {
        const span = glyphElsRef.current[i];
        const existing = prev[i];
        let restX = stageRect.width * 0.5;
        let restY = stageRect.height * 0.5;

        if (span) {
          // Temporarily read offset via bounding rect minus current transform offset
          const r = span.getBoundingClientRect();
          const curDx = existing ? existing.dx : 0;
          const curDy = existing ? existing.dy : 0;
          restX = r.left - stageRect.left + r.width * 0.5 - curDx;
          restY = r.top - stageRect.top + r.height * 0.5 - curDy;
        }

        next[i] = {
          restX,
          restY,
          dx: existing ? existing.dx : 0,
          dy: existing ? existing.dy : 0,
          vx: existing ? existing.vx : 0,
          vy: existing ? existing.vy : 0,
          scale: existing ? existing.scale : 1,
          vScale: existing ? existing.vScale : 0,
          weight: existing ? existing.weight : 420,
          vWeight: existing ? existing.vWeight : 0,
          rot: existing ? existing.rot : 0,
          vRot: existing ? existing.vRot : 0,
          energy: existing ? existing.energy : 0,
        };
      }
      statesRef.current = next;
    };

    const rafMeasure = requestAnimationFrame(measure);
    const ro = new ResizeObserver(measure);
    ro.observe(stage);

    return () => {
      cancelAnimationFrame(rafMeasure);
      ro.disconnect();
    };
  }, [flatGlyphs]);

  // Zero-React-rerender rAF Spring Physics Loop
  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();
    let autoPhase = 0;
    let autoRippleCooldown = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.032, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const stage = stageRef.current;
      if (inViewRef.current && stage) {
        const w = stage.clientWidth;
        const h = stage.clientHeight;
        const ptr = pointerRef.current;
        const curMode = modeRef.current;
        const rad = radiusRef.current;
        const frc = forceRef.current;

        // Autonomous gentle demonstration cursor when user hasn't entered stage
        let fx = ptr.x;
        let fy = ptr.y;
        if (!ptr.active) {
          autoPhase += dt * 0.92;
          fx = w * (0.5 + Math.cos(autoPhase) * 0.28);
          fy = h * (0.5 + Math.sin(autoPhase * 1.35) * 0.17);

          if (curMode === 'ripple') {
            autoRippleCooldown -= dt;
            if (autoRippleCooldown <= 0) {
              ripplesRef.current.push({
                x: fx,
                y: fy,
                born: now,
                strength: 0.95,
                speed: 290,
              });
              autoRippleCooldown = 1.65;
            }
          }
        }

        // Update floating field ring indicator
        const ring = fieldRingRef.current;
        if (ring) {
          const ringSize = curMode === 'ripple' ? 46 : rad * 1.5;
          ring.style.width = `${ringSize}px`;
          ring.style.height = `${ringSize}px`;
          ring.style.transform = `translate3d(${(fx - ringSize * 0.5).toFixed(1)}px, ${(fy - ringSize * 0.5).toFixed(1)}px, 0)`;
          ring.style.opacity = ptr.active ? '0.95' : '0.36';
        }

        // Prune expired ripples
        const ripples = ripplesRef.current;
        for (let r = ripples.length - 1; r >= 0; r -= 1) {
          if ((now - ripples[r].born) * 0.001 > 2.4) {
            ripples.splice(r, 1);
          }
        }

        // Spring constants scaled cleanly by user slider
        const stiffness = 135 * (0.65 + frc * 0.55);
        const damping = 14.5 * Math.sqrt(0.65 + frc * 0.55);

        const states = statesRef.current;
        const els = glyphElsRef.current;

        for (let i = 0; i < states.length; i += 1) {
          const st = states[i];
          const el = els[i];
          if (!el) continue;

          const vxToPtr = st.restX - fx;
          const vyToPtr = st.restY - fy;
          const dist = Math.hypot(vxToPtr, vyToPtr);

          let targetDx = 0;
          let targetDy = 0;
          let targetScale = 1;
          let targetWeight = 420;
          let targetRot = 0;
          let targetEnergy = 0;

          if (curMode === 'magnify') {
            if (dist < rad) {
              const norm = 1 - dist / rad;
              const smooth = norm * norm * (3 - 2 * norm);
              targetScale = 1 + smooth * 0.72 * frc;
              targetWeight = 420 + smooth * 420;
              // Gently push surrounding letters outward so zoomed glyph never collides
              const push = Math.sin(norm * Math.PI) * 26 * frc;
              if (dist > 0.5) {
                targetDx = (vxToPtr / dist) * push;
                targetDy = (vyToPtr / dist) * push * 0.45 - smooth * 8 * frc;
              }
              targetEnergy = smooth;
            }
          } else if (curMode === 'gravity') {
            if (dist < rad * 1.15) {
              const norm = 1 - dist / (rad * 1.15);
              const pull = norm * norm * 0.58 * frc;
              // Pull toward black hole center + slight tangential swirl
              targetDx = -vxToPtr * pull - vyToPtr * norm * 0.14 * frc;
              targetDy = -vyToPtr * pull + vxToPtr * norm * 0.14 * frc;
              targetScale = 1 - norm * 0.24 + norm * norm * 0.42 * frc;
              targetWeight = 420 + norm * 380;
              targetRot = (vxToPtr / Math.max(40, rad)) * norm * 24 * frc;
              targetEnergy = norm;
            }
          } else if (curMode === 'repel') {
            if (dist < rad) {
              const norm = 1 - dist / rad;
              const push = norm * norm * 78 * frc;
              if (dist > 0.5) {
                targetDx = (vxToPtr / dist) * push;
                targetDy = (vyToPtr / dist) * push;
              }
              targetScale = 1 - norm * 0.16 * frc;
              targetWeight = 420 - norm * 160;
              targetRot = ((vxToPtr >= 0 ? 1 : -1) * norm * 18) * frc;
              targetEnergy = norm;
            }
          } else if (curMode === 'ripple') {
            for (let r = 0; r < ripples.length; r += 1) {
              const rp = ripples[r];
              const age = (now - rp.born) * 0.001;
              const waveR = age * rp.speed;
              const rDist = Math.hypot(st.restX - rp.x, st.restY - rp.y);
              const bandWidth = 54 + rad * 0.18;
              const delta = rDist - waveR;
              if (Math.abs(delta) < bandWidth) {
                const env = Math.exp(-age * 1.45) * rp.strength;
                const phase = (delta / bandWidth) * Math.PI;
                const crest = Math.cos(phase * 0.5);
                const waveVal = crest * crest * env;
                targetDy -= waveVal * 32 * frc;
                targetScale += waveVal * 0.42 * frc;
                targetWeight += waveVal * 360;
                targetRot += Math.sin(phase) * env * 14 * frc;
                targetEnergy = Math.min(1, targetEnergy + waveVal * 1.15);
              }
            }
          }

          // Second-order spring integration
          const ax = (targetDx - st.dx) * stiffness - st.vx * damping;
          const ay = (targetDy - st.dy) * stiffness - st.vy * damping;
          st.vx += ax * dt;
          st.vy += ay * dt;
          st.dx += st.vx * dt;
          st.dy += st.vy * dt;

          const aScale = (targetScale - st.scale) * stiffness - st.vScale * damping;
          st.vScale += aScale * dt;
          st.scale += st.vScale * dt;

          const aWeight = (targetWeight - st.weight) * stiffness - st.vWeight * damping;
          st.vWeight += aWeight * dt;
          st.weight += st.vWeight * dt;

          const aRot = (targetRot - st.rot) * stiffness - st.vRot * damping;
          st.vRot += aRot * dt;
          st.rot += st.vRot * dt;

          st.energy += (targetEnergy - st.energy) * Math.min(1, dt * 12);

          // Direct GPU-friendly DOM mutation (zero React re-renders!)
          el.style.transform = `translate3d(${st.dx.toFixed(2)}px, ${st.dy.toFixed(2)}px, 0) scale(${st.scale.toFixed(3)}) rotate(${st.rot.toFixed(2)}deg)`;
          el.style.fontWeight = `${Math.round(Math.max(250, Math.min(850, st.weight)))}`;
          el.style.color = lerpColor(st.energy, curMode);
          if (st.energy > 0.18) {
            const glowColor =
              curMode === 'gravity' || curMode === 'ripple'
                ? `rgba(56, 189, 248, ${(st.energy * 0.48).toFixed(2)})`
                : curMode === 'repel'
                  ? `rgba(245, 158, 11, ${(st.energy * 0.45).toFixed(2)})`
                  : `rgba(255, 91, 55, ${(st.energy * 0.46).toFixed(2)})`;
            el.style.textShadow = `0 0 ${(st.energy * 22).toFixed(1)}px ${glowColor}`;
          } else {
            el.style.textShadow = 'none';
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const ptr = pointerRef.current;
    ptr.x = x;
    ptr.y = y;
    ptr.active = true;

    if (modeRef.current === 'ripple') {
      const now = performance.now();
      const moved = Math.hypot(x - ptr.lastRippleX, y - ptr.lastRippleY);
      if (moved > 42 && now - ptr.lastRippleTime > 120) {
        ripplesRef.current.push({
          x,
          y,
          born: now,
          strength: 0.72,
          speed: 310,
        });
        ptr.lastRippleX = x;
        ptr.lastRippleY = y;
        ptr.lastRippleTime = now;
      }
    }
  };

  const handleStageClick = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    ripplesRef.current.push({
      x,
      y,
      born: performance.now(),
      strength: 1.35,
      speed: 340,
    });
    if (mode !== 'ripple') {
      // Give tactile velocity kick even in non-ripple modes!
      for (const st of statesRef.current) {
        const dx = st.restX - x;
        const dy = st.restY - y;
        const dist = Math.hypot(dx, dy);
        if (dist < radiusRef.current * 1.2 && dist > 1) {
          const factor = (1 - dist / (radiusRef.current * 1.2)) * 280 * forceRef.current;
          st.vx += (dx / dist) * factor;
          st.vy += (dy / dist) * factor;
          st.vScale += 2.4;
        }
      }
    }
  };

  const activeMeta = MODES.find((m) => m.id === mode) ?? MODES[0];

  return (
    <section ref={sectionRef} id="magnetictext" className="section-block magtype-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 57 / 76 · 文字特效 · MAGNETIC VARIABLE TYPE</div>
            <h2 className="specimen-title">
              磁力字距排版与可变字重场 <span className="serif-italic">Magnetic Type</span>
            </h2>
          </div>
          <p className="specimen-desc">
            零 React 重渲染的 rAF 二阶弹簧排版引擎：每一枚字符独立追踪光标势能，实时响应放大镜、黑洞引力、磁极排斥与同心声波涟漪。
          </p>
        </div>

        <div className="magtype-shell">
          <div className="magtype-toolbar">
            <div className="magtype-pills" role="tablist" aria-label="磁力排版场模式">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === m.id}
                  className={`magtype-pill ${mode === m.id ? 'active' : ''}`}
                  onClick={() => setMode(m.id)}
                >
                  {m.id === 'magnify' && <Sparkles size={13} />}
                  {m.id === 'gravity' && <Orbit size={13} />}
                  {m.id === 'repel' && <Wind size={13} />}
                  {m.id === 'ripple' && <Waves size={13} />}
                  {m.label}
                </button>
              ))}
            </div>

            <div className="magtype-sliders">
              <label className="magtype-slider-item">
                <span className="magtype-slider-label">
                  <Magnet size={13} />
                  影响半径
                </span>
                <input
                  type="range"
                  min={100}
                  max={320}
                  step={5}
                  value={radius}
                  onChange={(e) => setRadius(Number(e.target.value))}
                />
                <span className="magtype-slider-val mono">{radius}px</span>
              </label>

              <label className="magtype-slider-item">
                <span className="magtype-slider-label">
                  <Sliders size={13} />
                  弹簧刚度
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={1.9}
                  step={0.05}
                  value={force}
                  onChange={(e) => setForce(Number(e.target.value))}
                />
                <span className="magtype-slider-val mono">{force.toFixed(2)}x</span>
              </label>
            </div>
          </div>

          <div className="magtype-input-bar">
            <label className="magtype-input-wrap">
              <Type size={15} className="magtype-input-icon" aria-hidden="true" />
              <input
                type="text"
                className="magtype-input"
                value={text}
                maxLength={72}
                placeholder="使用 / 分隔多行排版，例如：MAGNETIC TYPE / 磁力字距场"
                aria-label="自定义多行排版文案"
                onChange={(e) => setText(e.target.value)}
              />
            </label>

            <div className="magtype-presets">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={`magtype-preset-btn ${text === p.text ? 'active' : ''}`}
                  onClick={() => setText(p.text)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div
            ref={stageRef}
            className={`magtype-stage magtype-stage--${mode}`}
            onPointerMove={handlePointerMove}
            onPointerDown={handleStageClick}
            onPointerLeave={() => {
              pointerRef.current.active = false;
            }}
          >
            <span className="magtype-corner magtype-corner--tl" aria-hidden="true" />
            <span className="magtype-corner magtype-corner--tr" aria-hidden="true" />
            <span className="magtype-corner magtype-corner--bl" aria-hidden="true" />
            <span className="magtype-corner magtype-corner--br" aria-hidden="true" />

            <div className="magtype-stage-top mono">
              <span className="magtype-live-dot">{activeMeta.tag}</span>
              <span>GLYPH NODES · {String(flatGlyphs.length).padStart(2, '0')} · 0 RE-RENDERS</span>
            </div>

            <div ref={fieldRingRef} className={`magtype-field-ring is-${mode}`} aria-hidden="true" />

            <div className="magtype-editorial-grid" aria-label={lines.join(' ')}>
              {lines.map((line, li) => {
                const rowGlyphs = flatGlyphs.filter((g) => g.lineIndex === li);
                return (
                  <div key={`${li}-${line}`} className="magtype-row">
                    {rowGlyphs.map((g) => (
                      <span
                        key={g.globalIndex}
                        ref={(el) => {
                          glyphElsRef.current[g.globalIndex] = el;
                        }}
                        className={`magtype-glyph ${g.char === ' ' ? 'is-space' : ''}`}
                      >
                        {g.char === ' ' ? '\u00A0' : g.char}
                      </span>
                    ))}
                  </div>
                );
              })}
            </div>

            <div className="magtype-stage-hud mono">
              <span className="magtype-hud-chip">{activeMeta.hint}</span>
              <span className="magtype-hud-chip">
                RADIUS {radius}px · SPRING {force.toFixed(2)}x
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
