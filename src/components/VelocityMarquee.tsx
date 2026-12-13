import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Columns2, Eye, Layers, RotateCcw, Sparkles } from 'lucide-react';
import { scrollMetrics } from '../lib/useLenisScroll';
import './VelocityMarquee.css';

type StaggerMode = 'organic' | 'uniform';

export function VelocityMarquee() {
  const trackARef = useRef<HTMLDivElement>(null);
  const trackBRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);

  const [revealed, setRevealed] = useState(false);
  const [staggerMode, setStaggerMode] = useState<StaggerMode>('organic');
  const [splitPct, setSplitPct] = useState<number>(56);
  const [draggingSplit, setDraggingSplit] = useState<boolean>(false);
  const [lensPos, setLensPos] = useState<{ x: number; y: number; active: boolean }>({
    x: 52,
    y: 48,
    active: false,
  });

  // Scroll-velocity-reactive marquee loop
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    let offsetA = 0;
    let offsetB = 0;
    let smoothVel = 0;
    let rafId = 0;

    const tick = () => {
      const targetVel = Math.max(-45, Math.min(45, scrollMetrics.velocity));
      smoothVel += (targetVel - smoothVel) * 0.1;

      const baseSpeed = 0.55;
      offsetA -= baseSpeed + smoothVel * 0.22;
      offsetB += baseSpeed * 0.85 + smoothVel * 0.18;

      const elA = trackARef.current;
      const elB = trackBRef.current;

      if (elA) {
        const halfA = elA.scrollWidth / 2 || 1;
        if (offsetA <= -halfA) offsetA += halfA;
        if (offsetA > 0) offsetA -= halfA;
        const skew = Math.max(-7, Math.min(7, smoothVel * 0.22));
        elA.style.transform = `translate3d(${offsetA.toFixed(1)}px, 0, 0) skewX(${skew.toFixed(2)}deg)`;
      }

      if (elB) {
        const halfB = elB.scrollWidth / 2 || 1;
        if (offsetB >= 0) offsetB -= halfB;
        if (offsetB < -halfB) offsetB += halfB;
        const skew = Math.max(-7, Math.min(7, -smoothVel * 0.18));
        elB.style.transform = `translate3d(${offsetB.toFixed(1)}px, 0, 0) skewX(${skew.toFixed(2)}deg)`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Trigger optical curtain reveal when scrolled into view
  useEffect(() => {
    const el = galleryRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setRevealed(true);
          io.disconnect();
        }
      },
      { threshold: 0.18 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const replayCurtain = () => {
    setRevealed(false);
    window.setTimeout(() => setRevealed(true), 220);
  };

  const toggleStaggerMode = () => {
    setStaggerMode((prev) => (prev === 'organic' ? 'uniform' : 'organic'));
    setRevealed(false);
    window.setTimeout(() => setRevealed(true), 180);
  };

  const updateSplitFromPointer = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPct(Math.max(8, Math.min(92, Math.round(pct))));
  };

  const handleLensMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    setLensPos({
      x: Math.max(4, Math.min(96, x)),
      y: Math.max(6, Math.min(94, y)),
      active: true,
    });
  };

  const delays = staggerMode === 'organic' ? ['0ms', '110ms', '220ms'] : ['0ms', '0ms', '0ms'];
  const barDelays = staggerMode === 'organic' ? [0, 95, 195] : [0, 0, 0];

  return (
    <section id="kinetic" className="marquee-section">
      <div className="wrap">
        <div className="specimen-header" style={{ marginBottom: 0 }}>
          <div>
            <div className="specimen-eyebrow">标本 10 / 速度联动排版 &amp; 光学幕布 · VELOCITY KINETICS</div>
            <h2 className="specimen-title">
              滚动速度排版带 <span className="serif-italic">Velocity Type</span>
            </h2>
          </div>
          <p className="specimen-desc">
            上半区：快速上下滚动页面，双排排版带会实时捕获 Lenis 滚速加速冲刺并产生光学斜切；下半区：3 个可动手把玩的 CSS{' '}
            <code>clip-path</code> 光学遮罩演示台。
          </p>
        </div>
      </div>

      <div className="marquee-bands" aria-hidden="true">
        <div className="marquee-band">
          <div ref={trackARef} className="marquee-track">
            {[0, 1, 2, 3].map((k) => (
              <div key={k} className="marquee-chunk">
                <span>GLSL SHADERS</span>
                <span className="marquee-sep">01</span>
                <span>LENIS INERTIA</span>
                <span className="marquee-sep">02</span>
                <span>CLIP-PATH OPTICS</span>
                <span className="marquee-sep">03</span>
              </div>
            ))}
          </div>
        </div>

        <div className="marquee-band">
          <div ref={trackBRef} className="marquee-track">
            {[0, 1, 2, 3].map((k) => (
              <div key={k} className="marquee-chunk secondary">
                <span>Weighted Motion</span>
                <span className="marquee-sep">✦</span>
                <span>Zero Layout Thrash</span>
                <span className="marquee-sep">✦</span>
                <span>Tactile Craft</span>
                <span className="marquee-sep">✦</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="wrap" ref={galleryRef}>
        <div className="curtain-head">
          <div className="curtain-head-copy">
            <span className="mono curtain-head-kicker">
              CSS CLIP-PATH 光学遮罩交互实验室 · 移动鼠标 / 拖拽直接体验
            </span>
            <span className="curtain-head-sub">
              电影级网页不用生硬的淡入淡出，而是用 <code>clip-path</code> 像拉开相机快门幕布一样裁切显影。
            </span>
          </div>

          <div className="curtain-head-actions">
            <button
              type="button"
              className={`dock-icon-btn ${staggerMode === 'organic' ? 'curtain-mode-active' : ''}`}
              onClick={toggleStaggerMode}
              title="切换电影非均匀错峰与机械齐步入场对比"
            >
              <Layers size={13} />
              节奏：{staggerMode === 'organic' ? '电影错峰 (0/110/220ms)' : '机械齐步 (0/0/0ms)'}
            </button>

            <button type="button" className="dock-icon-btn" onClick={replayCurtain}>
              <RotateCcw size={13} />
              重播三卡入场
            </button>
          </div>
        </div>

        <div className="curtain-grid">
          {/* Card 1: Interactive Before/After Curtain Split using clip-path: inset() */}
          <article className={`curtain-card ${revealed ? 'revealed' : ''}`}>
            <div className="curtain-viewport" style={{ transitionDelay: delays[0] }}>
              <div
                className="curtain-artwork curtain-split-stage"
                style={{ transitionDelay: delays[0] }}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setDraggingSplit(true);
                  updateSplitFromPointer(e);
                }}
                onPointerMove={(e) => {
                  if (draggingSplit || e.pointerType === 'mouse') {
                    updateSplitFromPointer(e);
                  }
                }}
                onPointerUp={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  setDraggingSplit(false);
                }}
              >
                {/* Bottom Layer: Cold Blueprint Wireframe */}
                <div className="curtain-layer-wire">
                  <svg viewBox="0 0 320 200" className="curtain-svg-fill" aria-hidden="true">
                    <defs>
                      <pattern id="vm-wire-grid" width="20" height="20" patternUnits="userSpaceOnUse">
                        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(148,163,184,0.14)" strokeWidth="0.8" />
                      </pattern>
                    </defs>
                    <rect width="320" height="200" fill="url(#vm-wire-grid)" />
                    <circle cx="160" cy="96" r="54" fill="none" stroke="rgba(148,163,184,0.45)" strokeDasharray="4 4" strokeWidth="1.2" />
                    <polygon points="160,36 218,136 102,136" fill="none" stroke="rgba(148,163,184,0.55)" strokeWidth="1.2" />
                    <line x1="60" y1="96" x2="260" y2="96" stroke="rgba(148,163,184,0.25)" strokeDasharray="3 4" />
                    <text x="16" y="24" fill="rgba(148,163,184,0.75)" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                      WIREFRAME · 线框蓝图
                    </text>
                  </svg>
                </div>

                {/* Top Layer: Luminous Finished Render clipped by inset() */}
                <div
                  className="curtain-layer-rendered"
                  style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                >
                  <svg viewBox="0 0 320 200" className="curtain-svg-fill" aria-hidden="true">
                    <defs>
                      <radialGradient id="vm-sun-glow" cx="50%" cy="48%" r="55%">
                        <stop offset="0%" stopColor="rgba(255, 118, 72, 0.72)" />
                        <stop offset="50%" stopColor="rgba(255, 91, 55, 0.22)" />
                        <stop offset="100%" stopColor="rgba(10, 12, 18, 0)" />
                      </radialGradient>
                      <linearGradient id="vm-prism-grad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ff5b37" />
                        <stop offset="55%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#fef08a" />
                      </linearGradient>
                    </defs>
                    <rect width="320" height="200" fill="url(#vm-sun-glow)" />
                    <circle cx="160" cy="96" r="54" fill="rgba(255,91,55,0.14)" stroke="#ff7648" strokeWidth="1.8" />
                    <polygon
                      points="160,36 218,136 102,136"
                      fill="url(#vm-prism-grad)"
                      fillOpacity="0.28"
                      stroke="url(#vm-prism-grad)"
                      strokeWidth="2"
                    />
                    <circle cx="160" cy="96" r="10" fill="#fff7ed" />
                    <text x="16" y="24" fill="#ffd7b8" fontSize="9.5" fontFamily="JetBrains Mono, monospace">
                      FINAL RENDER · 光学成品
                    </text>
                  </svg>
                </div>

                {/* Glowing curtain divider handle */}
                <div className="curtain-split-line" style={{ left: `${splitPct}%` }}>
                  <span className="curtain-split-knob">
                    <Columns2 size={12} />
                  </span>
                </div>

                <span className="curtain-stage-pill mono">
                  clip-path: inset(0 {100 - splitPct}% 0 0)
                </span>
              </div>
            </div>
            <div className="curtain-body">
              <div className="curtain-body-tag mono">01 · 幕布裁切对比</div>
              <h3>左右滑开幕布 · Curtain Wipe</h3>
              <p>
                鼠标在画面上左右移动或拖拽：实时用 <code>clip-path: inset()</code> 拉开线框与光影成品的光学幕布，点“重播”还能看镜头推进显影。
              </p>
            </div>
          </article>

          {/* Card 2: Interactive Stagger Rhythm Visualizer */}
          <article className={`curtain-card ${revealed ? 'revealed' : ''}`}>
            <div className="curtain-viewport" style={{ transitionDelay: delays[1] }}>
              <div
                className="curtain-artwork curtain-stagger-stage"
                style={{ transitionDelay: delays[1] }}
                onClick={replayCurtain}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    replayCurtain();
                  }
                }}
                title="点击重播三条光栅的错峰入场节奏"
              >
                <div className="curtain-stagger-bars">
                  {[
                    { label: 'LAYER A', color: '#38bdf8', width: '92%' },
                    { label: 'LAYER B', color: '#818cf8', width: '78%' },
                    { label: 'LAYER C', color: '#10b981', width: '86%' },
                  ].map((bar, i) => (
                    <div key={bar.label} className="curtain-stagger-row">
                      <div className="curtain-stagger-meta mono">
                        <span>{bar.label}</span>
                        <span style={{ color: bar.color }}>+{barDelays[i]}ms</span>
                      </div>
                      <div className="curtain-stagger-track">
                        <div
                          className={`curtain-stagger-fill ${revealed ? 'open' : ''}`}
                          style={{
                            width: bar.width,
                            background: `linear-gradient(90deg, ${bar.color}, rgba(255,255,255,0.85))`,
                            transitionDelay: `${barDelays[i]}ms`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
                <span className="curtain-stage-pill mono">
                  <Sparkles size={11} />
                  {staggerMode === 'organic' ? '非均匀错峰 · 点击重播' : '机械齐步 · 点击切换对比'}
                </span>
              </div>
            </div>
            <div className="curtain-body">
              <div className="curtain-body-tag mono">02 · 错峰入场节拍</div>
              <h3>非均匀错峰节奏 · Stagger Timing</h3>
              <p>
                点击画面或右上角切换按钮：直观对比“机械同时弹出”与“0 / 95 / 195ms 电影感错峰依次拉开”的呼吸节奏差异。
              </p>
            </div>
          </article>

          {/* Card 3: Interactive Optical Aperture Spotlight using clip-path: circle() */}
          <article className={`curtain-card ${revealed ? 'revealed' : ''}`}>
            <div className="curtain-viewport" style={{ transitionDelay: delays[2] }}>
              <div
                className="curtain-artwork curtain-lens-stage"
                style={{ transitionDelay: delays[2] }}
                onPointerMove={handleLensMove}
                onPointerLeave={() => setLensPos((p) => ({ ...p, active: false }))}
              >
                {/* Unlit dark film cover */}
                <div className="curtain-lens-cover">
                  <span className="mono curtain-lens-hint">
                    <Eye size={13} />
                    移动鼠标开启光学透视孔径
                  </span>
                </div>

                {/* Revealed vibrant spectral grid clipped by circle() */}
                <div
                  className={`curtain-lens-reveal ${lensPos.active ? 'tracking' : 'idle'}`}
                  style={
                    lensPos.active
                      ? { clipPath: `circle(68px at ${lensPos.x.toFixed(1)}% ${lensPos.y.toFixed(1)}%)` }
                      : undefined
                  }
                >
                  <svg viewBox="0 0 320 200" className="curtain-svg-fill" aria-hidden="true">
                    <defs>
                      <linearGradient id="vm-spec-bg" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#042f2e" />
                        <stop offset="50%" stopColor="#0c4a6e" />
                        <stop offset="100%" stopColor="#3b0764" />
                      </linearGradient>
                    </defs>
                    <rect width="320" height="200" fill="url(#vm-spec-bg)" />
                    {[28, 56, 84, 112, 140, 168].map((y, idx) => (
                      <path
                        key={y}
                        d={`M 0 ${y} Q 80 ${y - 24 + idx * 5}, 160 ${y} T 320 ${y}`}
                        fill="none"
                        stroke={idx % 2 === 0 ? '#34d399' : '#38bdf8'}
                        strokeWidth="1.8"
                        strokeOpacity="0.82"
                      />
                    ))}
                    <circle cx="160" cy="100" r="38" fill="none" stroke="#fde047" strokeWidth="1.4" strokeDasharray="3 3" />
                    <text x="160" y="104" textAnchor="middle" fill="#ecfdf5" fontSize="11" fontWeight="600" fontFamily="JetBrains Mono, monospace">
                      GPU 120FPS · 0 REFLOW
                    </text>
                  </svg>
                </div>

                {lensPos.active && (
                  <div
                    className="curtain-lens-ring"
                    style={{ left: `${lensPos.x}%`, top: `${lensPos.y}%` }}
                    aria-hidden="true"
                  />
                )}

                <span className="curtain-stage-pill mono">
                  {lensPos.active
                    ? `circle(68px at ${Math.round(lensPos.x)}% ${Math.round(lensPos.y)}%)`
                    : 'clip-path: circle() · 纯 GPU 合成层'}
                </span>
              </div>
            </div>
            <div className="curtain-body">
              <div className="curtain-body-tag mono">03 · 圆形孔径探照</div>
              <h3>光学孔径透视镜 · Radial Aperture</h3>
              <p>
                鼠标滑过即可用 <code>clip-path: circle()</code> 实时切开表层暗幕透视底层光谱波纹，全程只走 GPU 合成层，零布局重排。
              </p>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
