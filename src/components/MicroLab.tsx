import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Check, Flame, RotateCcw, Sparkles } from 'lucide-react';
import './MicroLab.css';

const TAB_ITEMS = ['着色器 · Shader', '弹簧 · Spring', '光学 · Optics', '60帧 · 60fps'];

export function MicroLab() {
  const gridRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const borderGlowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const innerGlowRefs = useRef<(HTMLDivElement | null)[]>([]);

  // 1. Clip-path duplicate-layer tabs state
  const [activeTab, setActiveTab] = useState(0);
  const tabBtnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tabsShellRef = useRef<HTMLDivElement>(null);
  const [clipInset, setClipInset] = useState('inset(0 75% 0 0 round 999px)');

  // 2. Magnetic spring button state
  const magBtnRef = useRef<HTMLButtonElement>(null);
  const magLabelRef = useRef<HTMLSpanElement>(null);
  const [magLocked, setMagLocked] = useState(false);
  const [magMorphing, setMagMorphing] = useState(false);

  // 3. Hold-to-confirm state
  const [holding, setHolding] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const holdTimerRef = useRef<number | null>(null);

  // 4. Optical clip-path comparator state
  const [splitPct, setSplitPct] = useState(54);
  const compareRef = useRef<HTMLDivElement>(null);
  const compareDragging = useRef(false);

  // Shared mouse-tracking radial spotlight across all Bento cards
  const handleGridPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    for (let i = 0; i < cardRefs.current.length; i++) {
      const card = cardRefs.current[i];
      const bGlow = borderGlowRefs.current[i];
      const iGlow = innerGlowRefs.current[i];
      if (!card || !bGlow || !iGlow) continue;

      const rect = card.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      bGlow.style.opacity = '1';
      bGlow.style.background = `radial-gradient(420px circle at ${x}px ${y}px, rgba(255, 91, 55, 0.65), rgba(56, 189, 248, 0.25) 45%, transparent 72%)`;

      iGlow.style.opacity = '1';
      iGlow.style.background = `radial-gradient(360px circle at ${x}px ${y}px, rgba(255, 255, 255, 0.055), transparent 65%)`;
    }
  };

  const handleGridPointerLeave = () => {
    for (let i = 0; i < borderGlowRefs.current.length; i++) {
      const bGlow = borderGlowRefs.current[i];
      const iGlow = innerGlowRefs.current[i];
      if (bGlow) bGlow.style.opacity = '0';
      if (iGlow) iGlow.style.opacity = '0';
    }
  };

  // Compute exact clip-path inset for duplicate-layer tabs
  const updateTabClip = (index: number) => {
    const shell = tabsShellRef.current;
    const btn = tabBtnRefs.current[index];
    if (!shell || !btn) return;
    const shellRect = shell.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    const innerWidth = Math.max(1, shellRect.width - 8);
    const leftPx = Math.max(0, btnRect.left - shellRect.left - 4);
    const rightPx = Math.max(0, shellRect.right - 4 - btnRect.right);
    const leftPct = (leftPx / innerWidth) * 100;
    const rightPct = (rightPx / innerWidth) * 100;
    setClipInset(`inset(0 ${rightPct.toFixed(2)}% 0 ${leftPct.toFixed(2)}% round 999px)`);
  };

  useLayoutEffect(() => {
    updateTabClip(activeTab);
    const onResize = () => updateTabClip(activeTab);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [activeTab]);

  // Magnetic spring loop (imperative transform only)
  const magTargetRef = useRef({ x: 0, y: 0 });
  const magCurrentRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const cur = magCurrentRef.current;
      const tgt = magTargetRef.current;
      cur.x += (tgt.x - cur.x) * 0.16;
      cur.y += (tgt.y - cur.y) * 0.16;

      if (magBtnRef.current) {
        magBtnRef.current.style.transform = `translate3d(${cur.x.toFixed(2)}px, ${cur.y.toFixed(2)}px, 0)`;
      }
      if (magLabelRef.current) {
        magLabelRef.current.style.transform = `translate3d(${(cur.x * 0.35).toFixed(2)}px, ${(cur.y * 0.35).toFixed(2)}px, 0)`;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleMagneticMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const btn = magBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    magTargetRef.current = {
      x: Math.max(-22, Math.min(22, dx * 0.28)),
      y: Math.max(-16, Math.min(16, dy * 0.28)),
    };
  };

  const handleMagneticLeave = () => {
    magTargetRef.current = { x: 0, y: 0 };
  };

  const handleMagneticClick = () => {
    setMagMorphing(true);
    window.setTimeout(() => {
      setMagLocked((v) => !v);
      setMagMorphing(false);
    }, 110);
  };

  // Hold-to-confirm handlers
  const startHold = () => {
    if (confirmed) return;
    setHolding(true);
    holdTimerRef.current = window.setTimeout(() => {
      setHolding(false);
      setConfirmed(true);
    }, 1500);
  };

  const cancelHold = () => {
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHolding(false);
  };

  // Comparator pointer drag
  const updateCompareFromX = (clientX: number) => {
    const el = compareRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplitPct(Math.max(4, Math.min(96, pct)));
  };

  return (
    <section id="micro" className="section-block">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 11 / 聚光灯微交互实验室 · SPOTLIGHT BENTO LAB</div>
            <h2 className="specimen-title">
              高质感微交互 <span className="serif-italic">Micro Craft</span>
            </h2>
          </div>
          <p className="specimen-desc">
            把鼠标滑过整组卡片体验跨边界 1px 聚光灯边框，并亲自点击、按住或拖拽每张卡片里的微交互标本（均遵循非对称时序与 GPU 合成规则）。
          </p>
        </div>

        <div
          ref={gridRef}
          className="bento-grid"
          onPointerMove={handleGridPointerMove}
          onPointerLeave={handleGridPointerLeave}
        >
          {/* Card 1: Clip-Path Duplicate-Layer Tabs */}
          <div
            ref={(el) => {
              cardRefs.current[0] = el;
            }}
            className="spotlight-card span-6"
          >
            <div
              ref={(el) => {
                borderGlowRefs.current[0] = el;
              }}
              className="spotlight-border-glow"
            />
            <div className="spotlight-card-inner">
              <div
                ref={(el) => {
                  innerGlowRefs.current[0] = el;
                }}
                className="spotlight-interior-glow"
              />
              <div className="bento-meta">
                <div className="bento-tag">INTERACTION 01 · CLIP-PATH LAYER</div>
                <h3 className="bento-title">零串色 Clip-Path 胶囊标签</h3>
                <p className="bento-desc">
                  复制一层高对比度激活态并用 <code>clip-path: inset()</code> 动态裁切滑动，文字在穿过胶囊边缘时实现像素级无缝反色。
                </p>
              </div>
              <div className="bento-playground" style={{ display: 'flex', flexDirection: 'column' }}>
                <div ref={tabsShellRef} className="clip-tabs-shell" role="tablist" aria-label="Clip-Path Demo Tabs">
                  <div className="clip-tabs-row">
                    {TAB_ITEMS.map((label, idx) => (
                      <button
                        key={label}
                        ref={(el) => {
                          tabBtnRefs.current[idx] = el;
                        }}
                        type="button"
                        role="tab"
                        aria-selected={activeTab === idx}
                        className="clip-tab-btn"
                        onClick={() => setActiveTab(idx)}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <div className="clip-tabs-overlay" style={{ clipPath: clipInset }} aria-hidden="true">
                    {TAB_ITEMS.map((label) => (
                      <span key={label}>{label}</span>
                    ))}
                  </div>
                </div>
                <div className="clip-tab-readout">ACTIVE CLIP: {clipInset}</div>
              </div>
            </div>
          </div>

          {/* Card 2: Magnetic Spring Button + Blur Morph */}
          <div
            ref={(el) => {
              cardRefs.current[1] = el;
            }}
            className="spotlight-card span-6"
          >
            <div
              ref={(el) => {
                borderGlowRefs.current[1] = el;
              }}
              className="spotlight-border-glow"
            />
            <div className="spotlight-card-inner">
              <div
                ref={(el) => {
                  innerGlowRefs.current[1] = el;
                }}
                className="spotlight-interior-glow"
              />
              <div className="bento-meta">
                <div className="bento-tag">INTERACTION 02 · SPRING MAGNET + BLUR MORPH</div>
                <h3 className="bento-title">磁吸阻尼按钮与柔焦状态切换</h3>
                <p className="bento-desc">
                  指针靠近时外框与内部文字按不同权重产生视差磁吸；点击时加入 2.5px 柔焦过渡遮罩，消除文字硬切换的割裂感。
                </p>
              </div>
              <div
                className="bento-playground magnetic-zone"
                onPointerMove={handleMagneticMove}
                onPointerLeave={handleMagneticLeave}
              >
                <button
                  ref={magBtnRef}
                  type="button"
                  className={`magnetic-btn ${magLocked ? 'locked' : ''}`}
                  onClick={handleMagneticClick}
                >
                  <span ref={magLabelRef} className={`magnetic-label ${magMorphing ? 'morphing' : ''}`}>
                    {magLocked ? <Check size={15} color="#10b981" /> : <Sparkles size={15} color="#ff5b37" />}
                    {magLocked ? '信号已锁定 · 点击重置' : '触发磁吸脉冲 · Trigger Pulse'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Card 3: Asymmetric Hold-to-Confirm */}
          <div
            ref={(el) => {
              cardRefs.current[2] = el;
            }}
            className="spotlight-card span-4"
          >
            <div
              ref={(el) => {
                borderGlowRefs.current[2] = el;
              }}
              className="spotlight-border-glow"
            />
            <div className="spotlight-card-inner">
              <div
                ref={(el) => {
                  innerGlowRefs.current[2] = el;
                }}
                className="spotlight-interior-glow"
              />
              <div className="bento-meta">
                <div className="bento-tag">INTERACTION 03 · ASYMMETRIC TIMING</div>
                <h3 className="bento-title">非对称长按确认</h3>
                <p className="bento-desc">
                  按住 1.5s 线性充能防止误触，松手瞬间以 200ms 强缓出（ease-out）干脆回弹——决策要稳，反馈要快。
                </p>
              </div>
              <div className="bento-playground" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <button
                  type="button"
                  className={`hold-btn ${holding ? 'holding' : ''} ${confirmed ? 'confirmed' : ''}`}
                  onPointerDown={startHold}
                  onPointerUp={cancelHold}
                  onPointerLeave={cancelHold}
                  onPointerCancel={cancelHold}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) {
                      e.preventDefault();
                      startHold();
                    }
                  }}
                  onKeyUp={cancelHold}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    {confirmed ? <Check size={15} color="#10b981" /> : <Flame size={15} color="#ff5b37" />}
                    {confirmed ? '部署已确认 · Deployed' : '长按 1.5 秒确认 · Hold to Deploy'}
                  </span>
                  <span className="hold-fill" aria-hidden="true">
                    充能部署中...
                  </span>
                </button>
                {confirmed && (
                  <button type="button" className="dock-icon-btn" onClick={() => setConfirmed(false)}>
                    <RotateCcw size={12} />
                    重置状态
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Card 4: Optical Clip-Path Comparator */}
          <div
            ref={(el) => {
              cardRefs.current[3] = el;
            }}
            className="spotlight-card span-8"
          >
            <div
              ref={(el) => {
                borderGlowRefs.current[3] = el;
              }}
              className="spotlight-border-glow"
            />
            <div className="spotlight-card-inner">
              <div
                ref={(el) => {
                  innerGlowRefs.current[3] = el;
                }}
                className="spotlight-interior-glow"
              />
              <div className="bento-meta">
                <div className="bento-tag">INTERACTION 04 · OPTICAL CLIP-PATH COMPARATOR</div>
                <h3 className="bento-title">零重排光学对比滑块（线框架构 vs 光照渲染）</h3>
                <p className="bento-desc">
                  两层视觉完全重叠，仅通过修改上层 <code>clip-path: inset(0 R% 0 0)</code> 实时分割视窗；支持指针拖拽与方向键微调。
                </p>
              </div>
              <div
                ref={compareRef}
                tabIndex={0}
                role="slider"
                aria-label="Optical render comparison slider"
                aria-valuemin={4}
                aria-valuemax={96}
                aria-valuenow={Math.round(splitPct)}
                className="compare-stage"
                onPointerDown={(e) => {
                  compareDragging.current = true;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  updateCompareFromX(e.clientX);
                }}
                onPointerMove={(e) => {
                  if (compareDragging.current) {
                    updateCompareFromX(e.clientX);
                  }
                }}
                onPointerUp={() => {
                  compareDragging.current = false;
                }}
                onPointerCancel={() => {
                  compareDragging.current = false;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(4, p - 4));
                  if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(96, p + 4));
                }}
              >
                {/* Bottom layer: Final Lit Render */}
                <div className="compare-layer compare-layer-lit">
                  <svg viewBox="0 0 560 200" width="90%" height="90%" aria-hidden="true">
                    <defs>
                      <linearGradient id="litCard" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ff5b37" stopOpacity="0.92" />
                        <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.55" />
                        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.88" />
                      </linearGradient>
                    </defs>
                    <rect x="70" y="34" width="420" height="132" rx="20" fill="rgba(16,20,28,0.82)" stroke="url(#litCard)" strokeWidth="2.2" />
                    <circle cx="155" cy="100" r="36" fill="url(#litCard)" />
                    <rect x="218" y="72" width="210" height="16" rx="8" fill="#f4f5f7" />
                    <rect x="218" y="102" width="150" height="10" rx="5" fill="rgba(244,245,247,0.52)" />
                    <rect x="218" y="122" width="96" height="10" rx="5" fill="rgba(56,189,248,0.72)" />
                  </svg>
                </div>

                {/* Top layer: Wireframe Blueprint clipped by slider */}
                <div
                  className="compare-layer compare-layer-wire"
                  style={{ clipPath: `inset(0 ${(100 - splitPct).toFixed(2)}% 0 0)` }}
                >
                  <svg viewBox="0 0 560 200" width="90%" height="90%" aria-hidden="true">
                    <rect x="70" y="34" width="420" height="132" rx="20" fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth="1.2" strokeDasharray="5 5" />
                    <circle cx="155" cy="100" r="36" fill="none" stroke="rgba(255,91,55,0.8)" strokeWidth="1.2" />
                    <line x1="119" y1="100" x2="191" y2="100" stroke="rgba(255,255,255,0.28)" />
                    <line x1="155" y1="64" x2="155" y2="136" stroke="rgba(255,255,255,0.28)" />
                    <rect x="218" y="72" width="210" height="16" rx="4" fill="none" stroke="rgba(255,255,255,0.5)" />
                    <rect x="218" y="102" width="150" height="10" rx="3" fill="none" stroke="rgba(255,255,255,0.34)" />
                    <rect x="218" y="122" width="96" height="10" rx="3" fill="none" stroke="rgba(56,189,248,0.65)" />
                  </svg>
                </div>

                <span className="compare-badge" style={{ left: 12 }}>
                  线框架构 · WIREFRAME
                </span>
                <span className="compare-badge" style={{ right: 12 }}>
                  光照渲染 · SHADED {Math.round(splitPct)}%
                </span>

                <div className="compare-divider" style={{ left: `${splitPct}%` }}>
                  <div className="compare-knob">↔</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
