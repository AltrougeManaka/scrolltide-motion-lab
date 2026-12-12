import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { scrollMetrics } from '../lib/useLenisScroll';
import './VelocityMarquee.css';

const CURTAIN_ITEMS = [
  {
    id: 'c1',
    tag: 'MASK 01',
    title: 'Optical Curtain Reveal',
    desc: '通过 clip-path: inset() 与内部 1.1x -> 1.0x 缓动缩放联动，比简单 fade-in 更有镜头感。',
    gradient: 'radial-gradient(circle at 28% 35%, rgba(255, 91, 55, 0.42), #0d1016 70%)',
    accent: '#ff5b37',
  },
  {
    id: 'c2',
    tag: 'MASK 02',
    title: 'Non-Uniform Stagger',
    desc: '按照 0ms / 90ms / 160ms 非均匀错峰节奏依次展开，避免机械呆板的齐步入场。',
    gradient: 'radial-gradient(circle at 72% 35%, rgba(56, 189, 248, 0.36), #0b1118 70%)',
    accent: '#38bdf8',
  },
  {
    id: 'c3',
    tag: 'MASK 03',
    title: 'Compositor Only',
    desc: '全程只操作 clip-path 与 transform，零布局重排，滚动过程保持丝滑 60fps。',
    gradient: 'radial-gradient(circle at 50% 65%, rgba(16, 185, 129, 0.34), #0a1211 70%)',
    accent: '#10b981',
  },
];

export function VelocityMarquee() {
  const trackARef = useRef<HTMLDivElement>(null);
  const trackBRef = useRef<HTMLDivElement>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const [revealed, setRevealed] = useState(false);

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
      { threshold: 0.22 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const replayCurtain = () => {
    setRevealed(false);
    window.setTimeout(() => setRevealed(true), 240);
  };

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
            快速上下滚动页面试试看：双排排版带会实时捕获 Lenis 滚动速度，加速冲刺并产生细微的光学斜切，停滚后按阻尼平滑回落。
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
          <span className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
            光学幕布揭示 · CLIP-PATH INSET CURTAIN (0ms / 90ms / 160ms 非均匀错峰)
          </span>
          <button type="button" className="dock-icon-btn" onClick={replayCurtain}>
            <RotateCcw size={13} />
            重播幕布动画
          </button>
        </div>

        <div className="curtain-grid">
          {CURTAIN_ITEMS.map((item, idx) => {
            const delay = idx === 0 ? '0ms' : idx === 1 ? '90ms' : '160ms';
            return (
              <article key={item.id} className={`curtain-card ${revealed ? 'revealed' : ''}`}>
                <div className="curtain-viewport" style={{ transitionDelay: delay }}>
                  <div
                    className="curtain-artwork"
                    style={{ background: item.gradient, transitionDelay: delay }}
                  >
                    <svg viewBox="0 0 260 160" width="84%" height="84%" aria-hidden="true">
                      <rect
                        x="18"
                        y="18"
                        width="224"
                        height="124"
                        rx="10"
                        fill="none"
                        stroke="rgba(255,255,255,0.16)"
                        strokeDasharray="4 5"
                      />
                      <circle cx="130" cy="80" r="42" fill="none" stroke={item.accent} strokeWidth="1.6" />
                      <circle cx="130" cy="80" r="16" fill="none" stroke="rgba(255,255,255,0.4)" strokeWidth="1" />
                      <text
                        x="130"
                        y="84"
                        textAnchor="middle"
                        fill="#f4f5f7"
                        fontSize="11"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {item.tag}
                      </text>
                    </svg>
                  </div>
                </div>
                <div className="curtain-body">
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
