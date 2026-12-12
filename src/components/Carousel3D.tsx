import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MoveHorizontal } from 'lucide-react';
import './Carousel3D.css';

type CarouselMode = 'arc' | 'cylinder' | 'deck';

interface PosterItem {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  accent: string;
  bg: string;
  motif: 'rings' | 'grid' | 'lens' | 'wave' | 'prism' | 'eclipse' | 'bars';
}

const POSTERS: PosterItem[] = [
  {
    id: 'p1',
    code: '01 / SHADER',
    title: 'Obsidian Silk',
    subtitle: 'Domain-warped metallic fBM surface',
    accent: '#ff5b37',
    bg: 'radial-gradient(circle at 30% 25%, rgba(255,91,55,0.28), #0d1016 70%)',
    motif: 'wave',
  },
  {
    id: 'p2',
    code: '02 / OPTICS',
    title: 'Aperture 08',
    subtitle: 'Scroll-scrubbed iris blade choreography',
    accent: '#38bdf8',
    bg: 'radial-gradient(circle at 70% 30%, rgba(56,189,248,0.26), #0b1017 70%)',
    motif: 'lens',
  },
  {
    id: 'p3',
    code: '03 / MATRIX',
    title: 'Vermilion Grid',
    subtitle: 'Swiss halftone interference field',
    accent: '#f59e0b',
    bg: 'radial-gradient(circle at 50% 75%, rgba(245,158,11,0.25), #110f0d 72%)',
    motif: 'grid',
  },
  {
    id: 'p4',
    code: '04 / KINETIC',
    title: 'Glacier Drift',
    subtitle: 'Velocity-reactive inertial ribbons',
    accent: '#10b981',
    bg: 'radial-gradient(circle at 25% 70%, rgba(16,185,129,0.24), #0a1212 72%)',
    motif: 'rings',
  },
  {
    id: 'p5',
    code: '05 / DEPTH',
    title: 'Titanium Prism',
    subtitle: 'Multi-layer parallax architectural glass',
    accent: '#e2e8f0',
    bg: 'radial-gradient(circle at 60% 20%, rgba(226,232,240,0.22), #0d0f13 72%)',
    motif: 'prism',
  },
  {
    id: 'p6',
    code: '06 / SOLAR',
    title: 'Solar Eclipse',
    subtitle: 'High-contrast radial spotlight rim',
    accent: '#fb7185',
    bg: 'radial-gradient(circle at 50% 45%, rgba(251,113,133,0.24), #120c0f 72%)',
    motif: 'eclipse',
  },
  {
    id: 'p7',
    code: '07 / TYPE',
    title: 'Kinetic Scale',
    subtitle: 'Optical mask clip-path transitions',
    accent: '#22d3ee',
    bg: 'radial-gradient(circle at 75% 75%, rgba(34,211,238,0.24), #0a1014 72%)',
    motif: 'bars',
  },
];

function PosterArtwork({ motif, accent }: { motif: PosterItem['motif']; accent: string }) {
  switch (motif) {
    case 'rings':
      return (
        <svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true">
          {[24, 44, 64, 84].map((r, i) => (
            <circle
              key={r}
              cx="100"
              cy="100"
              r={r}
              fill="none"
              stroke={i === 1 ? accent : 'rgba(255,255,255,0.22)'}
              strokeWidth={i === 1 ? '1.8' : '1'}
              strokeDasharray={i % 2 === 0 ? '4 6' : undefined}
            />
          ))}
          <circle cx="100" cy="100" r="6" fill={accent} />
        </svg>
      );
    case 'grid':
      return (
        <svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, r) =>
            Array.from({ length: 6 }).map((__, c) => {
              const dist = Math.hypot(r - 2.5, c - 2.5);
              const rad = Math.max(1.8, 7.2 - dist * 1.4);
              return (
                <circle
                  key={`${r}-${c}`}
                  cx={35 + c * 26}
                  cy={35 + r * 26}
                  r={rad}
                  fill={dist < 1.8 ? accent : 'rgba(255,255,255,0.28)'}
                />
              );
            })
          )}
        </svg>
      );
    case 'lens':
      return (
        <svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true">
          <circle cx="100" cy="100" r="74" fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
          <circle cx="100" cy="100" r="34" fill="none" stroke={accent} strokeWidth="1.6" />
          {Array.from({ length: 8 }).map((_, i) => {
            const a = (i / 8) * Math.PI * 2;
            const x1 = 100 + Math.cos(a) * 34;
            const y1 = 100 + Math.sin(a) * 34;
            const x2 = 100 + Math.cos(a + 0.65) * 74;
            const y2 = 100 + Math.sin(a + 0.65) * 74;
            return (
              <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,0.34)" strokeWidth="1.1" />
            );
          })}
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true">
          {Array.from({ length: 7 }).map((_, i) => {
            const y = 42 + i * 19;
            return (
              <path
                key={i}
                d={`M 16 ${y} Q 65 ${y - 24 + i * 3} 100 ${y} T 184 ${y}`}
                fill="none"
                stroke={i === 3 ? accent : 'rgba(255,255,255,0.22)'}
                strokeWidth={i === 3 ? '2' : '1.1'}
              />
            );
          })}
        </svg>
      );
    case 'prism':
      return (
        <svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <polygon
              key={i}
              points={`100,${28 + i * 14} ${164 - i * 12},${146 - i * 8} ${36 + i * 12},${146 - i * 8}`}
              fill={i === 2 ? 'rgba(255,255,255,0.08)' : 'none'}
              stroke={i === 0 ? accent : 'rgba(255,255,255,0.28)'}
              strokeWidth="1.2"
            />
          ))}
        </svg>
      );
    case 'eclipse':
      return (
        <svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true">
          <circle cx="100" cy="100" r="56" fill="none" stroke={accent} strokeWidth="2.5" />
          <circle cx="110" cy="96" r="50" fill="#0d0f13" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <line x1="20" y1="100" x2="180" y2="100" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
        </svg>
      );
    case 'bars':
      return (
        <svg viewBox="0 0 200 200" width="100%" height="100%" aria-hidden="true">
          {[28, 52, 76, 100, 124, 148, 172].map((x, i) => {
            const h = 38 + Math.sin(i * 0.9 + 0.5) * 42 + 44;
            return (
              <rect
                key={x}
                x={x - 6}
                y={100 - h / 2}
                width="12"
                height={h}
                rx="6"
                fill={i === 3 ? accent : 'rgba(255,255,255,0.16)'}
              />
            );
          })}
        </svg>
      );
  }
}

function wrapDelta(index: number, current: number, count: number) {
  let d = index - current;
  while (d > count / 2) d -= count;
  while (d < -count / 2) d += count;
  return d;
}

export function Carousel3D() {
  const [mode, setMode] = useState<CarouselMode>('arc');
  const [activeIndex, setActiveIndex] = useState(0);
  const [dragging, setDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const modeRef = useRef<CarouselMode>('arc');
  modeRef.current = mode;

  // Physics state stored in refs for 60fps imperative transforms
  const physicsRef = useRef({
    current: 0,
    target: 0,
    velocity: 0,
    isDown: false,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    dragDistance: 0,
  });

  const stepBy = (delta: number) => {
    physicsRef.current.target = Math.round(physicsRef.current.target) + delta;
  };

  const focusIndex = (idx: number) => {
    const count = POSTERS.length;
    const cur = physicsRef.current.target;
    const curMod = ((Math.round(cur) % count) + count) % count;
    let diff = idx - curMod;
    if (diff > count / 2) diff -= count;
    if (diff < -count / 2) diff += count;
    physicsRef.current.target = Math.round(cur) + diff;
  };

  useEffect(() => {
    let rafId = 0;
    const count = POSTERS.length;

    const tick = () => {
      const st = physicsRef.current;

      if (!st.isDown) {
        // Spring-damper settling toward target index
        const force = (st.target - st.current) * 0.11;
        st.velocity = (st.velocity + force) * 0.78;
        st.current += st.velocity;
      }

      const normActive = ((Math.round(st.current) % count) + count) % count;
      setActiveIndex((prev) => (prev === normActive ? prev : normActive));

      const currentMode = modeRef.current;

      for (let i = 0; i < count; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;

        const d = wrapDelta(i, st.current, count);
        const absD = Math.abs(d);

        let transform = '';
        let opacity = 1;
        let zIndex = Math.round(50 - absD * 10);

        if (currentMode === 'arc') {
          const tx = d * 248;
          const tz = -absD * absD * 68;
          const ry = -d * 18;
          const rz = d * 2.2;
          const sc = Math.max(0.74, 1 - absD * 0.08);
          transform = `translate3d(${tx.toFixed(1)}px, ${(absD * 10).toFixed(1)}px, ${tz.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
          opacity = Math.max(0.18, 1 - absD * 0.28);
        } else if (currentMode === 'cylinder') {
          const angle = (d / count) * Math.PI * 2;
          const rad = 430;
          const tx = Math.sin(angle) * rad;
          const tz = Math.cos(angle) * rad - rad;
          const ry = (angle * 180) / Math.PI;
          transform = `translate3d(${tx.toFixed(1)}px, 0px, ${tz.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg)`;
          opacity = Math.max(0.14, 0.35 + Math.cos(angle) * 0.65);
          zIndex = Math.round(50 + Math.cos(angle) * 40);
        } else {
          // Stacked perspective deck
          const tx = d * 88;
          const ty = absD * 12;
          const tz = -absD * 115;
          const ry = -d * 10;
          const rz = d * 6.5;
          const sc = Math.max(0.76, 1 - absD * 0.065);
          transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, ${tz.toFixed(1)}px) rotateY(${ry.toFixed(2)}deg) rotateZ(${rz.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
          opacity = Math.max(0.12, 1 - absD * 0.27);
        }

        el.style.transform = transform;
        el.style.opacity = opacity.toFixed(3);
        el.style.zIndex = String(zIndex);
        el.style.borderColor = absD < 0.35 ? 'rgba(255, 255, 255, 0.32)' : 'rgba(255, 255, 255, 0.1)';
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = physicsRef.current;
    if (st.isDown) return; // Multi-touch guard
    st.isDown = true;
    st.startX = e.clientX;
    st.lastX = e.clientX;
    st.lastTime = performance.now();
    st.dragDistance = 0;
    st.velocity = 0;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = physicsRef.current;
    if (!st.isDown) return;
    const now = performance.now();
    const dx = e.clientX - st.lastX;
    const dt = Math.max(8, now - st.lastTime);
    st.dragDistance += Math.abs(dx);
    st.current -= dx / 250;
    st.target = st.current;
    st.velocity = -(dx / dt) * 0.095;
    st.lastX = e.clientX;
    st.lastTime = now;
  };

  const finishDrag = () => {
    const st = physicsRef.current;
    if (!st.isDown) return;
    st.isDown = false;
    setDragging(false);

    // Momentum projection: flick velocity carries over to next/prev card
    const projected = st.current + st.velocity * 4.5;
    st.target = Math.round(projected);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepBy(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepBy(-1);
    }
  };

  return (
    <section id="carousel" className="section-block grid-backdrop">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 09 / 3D 动量拖拽轮播 · 3D MOMENTUM CAROUSEL</div>
            <h2 className="specimen-title">
              3D 空间海报轮播 <span className="serif-italic">Crate Carousel</span>
            </h2>
          </div>
          <p className="specimen-desc">
            支持 Pointer Capture 拖拽、甩手速度惯性预测与弹簧回弹吸附；一键切换弧形海报、360° 圆柱体与透视叠卡三种空间几何形态。
          </p>
        </div>

        <div className="carousel-controls-bar">
          <div className="mode-pills" role="tablist" aria-label="3D Carousel Geometry Mode">
            {(
              [
                ['arc', '弧形陈列 · Curved Arc'],
                ['cylinder', '360° 圆柱 · 3D Cylinder'],
                ['deck', '透视叠卡 · Stacked Deck'],
              ] as [CarouselMode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                className={`mode-pill ${mode === m ? 'active' : ''}`}
                onClick={() => setMode(m)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="carousel-arrows">
            <span className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)', marginRight: 8 }}>
              <MoveHorizontal size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              左右拖拽或点击卡片切换
            </span>
            <button
              type="button"
              className="carousel-arrow-btn"
              onClick={() => stepBy(-1)}
              aria-label="Previous card"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              className="carousel-arrow-btn"
              onClick={() => stepBy(1)}
              aria-label="Next card"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          tabIndex={0}
          role="region"
          aria-label="3D Interactive Carousel — use left and right arrows or drag horizontally"
          className={`carousel-stage ${dragging ? 'dragging' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
          onKeyDown={handleKeyDown}
        >
          <div className="carousel-world">
            {POSTERS.map((item, idx) => (
              <div
                key={item.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                className="carousel-card"
                onClick={() => {
                  if (physicsRef.current.dragDistance < 8) {
                    focusIndex(idx);
                  }
                }}
              >
                <div className="carousel-card-top">
                  <span>{item.code}</span>
                  <span style={{ color: item.accent }}>●</span>
                </div>

                <div className="carousel-card-art" style={{ background: item.bg }}>
                  <PosterArtwork motif={item.motif} accent={item.accent} />
                </div>

                <div className="carousel-card-bottom">
                  <h3>{item.title}</h3>
                  <p>{item.subtitle}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="carousel-footer-strip">
          <span>
            当前标本：<strong style={{ color: 'var(--ink-primary)' }}>{POSTERS[activeIndex]?.title}</strong>
          </span>
          <div className="carousel-dots" aria-hidden="true">
            {POSTERS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                className={`carousel-dot ${i === activeIndex ? 'active' : ''}`}
                onClick={() => focusIndex(i)}
                aria-label={`Jump to ${p.title}`}
              />
            ))}
          </div>
          <span>SPRING STIFFNESS 0.11 · DAMPING 0.78</span>
        </div>
      </div>
    </section>
  );
}
