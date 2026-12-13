import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import {
  Eye,
  Layers,
  RotateCcw,
  Sliders,
  Sparkles,
  Type,
  Wand2,
} from 'lucide-react';
import './SplitShutterText.css';

type ShutterMode = 'blinds' | 'echo' | 'reveal' | 'curtain';

interface ModeMeta {
  id: ShutterMode;
  label: string;
  tag: string;
  hint: string;
}

const MODES: ModeMeta[] = [
  {
    id: 'blinds',
    label: '百叶窗切片',
    tag: 'HORIZONTAL BLINDS PARALLAX',
    hint: '横向移动指针驱动水平切片交错视差，错峰入场如电影胶片切幕',
  },
  {
    id: 'echo',
    label: '纵深阶梯重影',
    tag: '3D DEPTH ECHO STACK',
    hint: '多层空心描边与实心前景堆叠，平滑追踪指针 3D 视差偏移',
  },
  {
    id: 'reveal',
    label: '双层镂空揭示',
    tag: 'DUAL WIREFRAME REVEAL',
    hint: '移动指针在精刻镂空线框与朱红实心填充间切换 · 点击切换圆孔/狭缝光圈',
  },
  {
    id: 'curtain',
    label: '幕布翻折入场',
    tag: 'EDITORIAL MASK CURTAIN',
    hint: '编舞式遮罩幕布逐层翻折展开，点击「重播入场」或点击舞台随时重演',
  },
];

const PRESETS: string[] = ['CINEMA', '光影切片', 'EDITORIAL', 'ZERO LAG'];

export function SplitShutterText() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const revealWrapRef = useRef<HTMLDivElement>(null);
  const apertureRingRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<ShutterMode>('blinds');
  const [text, setText] = useState<string>(PRESETS[0]);
  const [sliceCount, setSliceCount] = useState<number>(8);
  const [replayKey, setReplayKey] = useState<number>(0);
  const [revealSlit, setRevealSlit] = useState<boolean>(false);

  const inViewRef = useRef<boolean>(true);
  const modeRef = useRef<ShutterMode>(mode);
  const revealSlitRef = useRef<boolean>(revealSlit);

  const pointerRef = useRef<{
    nx: number;
    ny: number;
    currNx: number;
    currNy: number;
    px: number;
    py: number;
    currPx: number;
    currPy: number;
    active: boolean;
    pressed: boolean;
    initialized: boolean;
  }>({
    nx: 0,
    ny: 0,
    currNx: 0,
    currNy: 0,
    px: 0,
    py: 0,
    currPx: 0,
    currPy: 0,
    active: false,
    pressed: false,
    initialized: false,
  });

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    revealSlitRef.current = revealSlit;
  }, [revealSlit]);

  const displayText = text.trim().length > 0 ? text : 'CINEMA';
  const activeMeta = MODES.find((m) => m.id === mode) ?? MODES[0];

  const sliceIndices = useMemo(
    () => Array.from({ length: sliceCount }, (_, i) => i),
    [sliceCount]
  );

  const chars = useMemo(() => Array.from(displayText), [displayText]);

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

  // Zero-React-rerender rAF Parallax & Aperture Tracking Loop
  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();
    let orbitT = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const stage = stageRef.current;
      if (inViewRef.current && stage) {
        const rect = stage.getBoundingClientRect();
        const ptr = pointerRef.current;

        if (!ptr.initialized && rect.width > 0 && rect.height > 0) {
          ptr.currPx = rect.width * 0.5;
          ptr.currPy = rect.height * 0.5;
          ptr.px = ptr.currPx;
          ptr.py = ptr.currPy;
          ptr.initialized = true;
        }

        if (!ptr.active) {
          orbitT += dt * 1.05;
          ptr.nx = Math.sin(orbitT) * 0.62;
          ptr.ny = Math.cos(orbitT * 0.78) * 0.38;
          ptr.px = rect.width * (0.5 + Math.cos(orbitT * 0.9) * 0.28);
          ptr.py = rect.height * (0.5 + Math.sin(orbitT * 1.2) * 0.14);
        }

        const ease = 1 - Math.exp(-dt * 11);
        ptr.currNx += (ptr.nx - ptr.currNx) * ease;
        ptr.currNy += (ptr.ny - ptr.currNy) * ease;
        ptr.currPx += (ptr.px - ptr.currPx) * ease;
        ptr.currPy += (ptr.py - ptr.currPy) * ease;

        stage.style.setProperty('--shutter-nx', ptr.currNx.toFixed(4));
        stage.style.setProperty('--shutter-ny', ptr.currNy.toFixed(4));
        stage.style.setProperty('--shutter-px', `${ptr.currPx.toFixed(1)}px`);
        stage.style.setProperty('--shutter-py', `${ptr.currPy.toFixed(1)}px`);

        if (modeRef.current === 'reveal' && revealWrapRef.current) {
          const wrapRect = revealWrapRef.current.getBoundingClientRect();
          const relX = ptr.currPx - (wrapRect.left - rect.left);
          const relY = ptr.currPy - (wrapRect.top - rect.top);
          const radius = ptr.pressed ? 178 : 122;
          revealWrapRef.current.style.setProperty('--rev-x', `${relX.toFixed(1)}px`);
          revealWrapRef.current.style.setProperty('--rev-y', `${relY.toFixed(1)}px`);
          revealWrapRef.current.style.setProperty('--rev-r', `${radius}px`);

          // Slit percent for slit mode
          const slitCenterPct = Math.max(0, Math.min(100, (relX / Math.max(1, wrapRect.width)) * 100));
          const halfSlit = ptr.pressed ? 24 : 14;
          const leftInset = Math.max(0, slitCenterPct - halfSlit);
          const rightInset = Math.max(0, 100 - (slitCenterPct + halfSlit));
          revealWrapRef.current.style.setProperty('--slit-l', `${leftInset.toFixed(2)}%`);
          revealWrapRef.current.style.setProperty('--slit-r', `${rightInset.toFixed(2)}%`);

          if (apertureRingRef.current) {
            if (revealSlitRef.current) {
              apertureRingRef.current.style.width = `${(halfSlit * 2 * wrapRect.width) / 100}px`;
              apertureRingRef.current.style.height = '100%';
              apertureRingRef.current.style.borderRadius = '0px';
              apertureRingRef.current.style.transform = `translate3d(${(ptr.currPx - (halfSlit * wrapRect.width) / 100).toFixed(1)}px, 0px, 0)`;
            } else {
              const d = radius * 2;
              apertureRingRef.current.style.width = `${d}px`;
              apertureRingRef.current.style.height = `${d}px`;
              apertureRingRef.current.style.borderRadius = '50%';
              apertureRingRef.current.style.transform = `translate3d(${(ptr.currPx - radius).toFixed(1)}px, ${(ptr.currPy - radius).toFixed(1)}px, 0)`;
            }
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    const stageEl = stageRef.current;
    const ro = stageEl
      ? new ResizeObserver(() => {
          if (!pointerRef.current.active) {
            pointerRef.current.initialized = false;
          }
        })
      : null;
    if (stageEl && ro) ro.observe(stageEl);

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, []);

  const handleModeChange = (next: ShutterMode) => {
    setMode(next);
    setReplayKey((k) => k + 1);
  };

  const handlePresetClick = (phrase: string) => {
    setText(phrase);
    setReplayKey((k) => k + 1);
  };

  const handleReplay = () => {
    setReplayKey((k) => k + 1);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const ptr = pointerRef.current;
    ptr.px = px;
    ptr.py = py;
    ptr.nx = ((px / Math.max(1, rect.width)) - 0.5) * 2;
    ptr.ny = ((py / Math.max(1, rect.height)) - 0.5) * 2;
    ptr.active = true;
  };

  const handleStageClick = () => {
    if (mode === 'reveal') {
      setRevealSlit((s) => !s);
    } else if (mode === 'curtain') {
      handleReplay();
    }
  };

  return (
    <section ref={sectionRef} id="shuttertext" className="section-block shutter-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 60 / 76 · 文字特效 · KINETIC SPLIT &amp; ECHO</div>
            <h2 className="specimen-title">
              电影级百叶窗切割与阶梯重影文字 <span className="serif-italic">Split &amp; Echo</span>
            </h2>
          </div>
          <p className="specimen-desc">
            先锋杂志与电影片头级动态排版引擎：支持百叶窗水平切片视差、3D 纵深阶梯重影、双层镂空探照揭示与编舞式幕布翻折入场。
          </p>
        </div>

        <div className="shutter-shell">
          <div className="shutter-toolbar">
            <div className="shutter-pills" role="tablist" aria-label="电影级切片排版模式">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === m.id}
                  className={`shutter-pill ${mode === m.id ? 'active' : ''}`}
                  onClick={() => handleModeChange(m.id)}
                >
                  {m.id === 'blinds' && <Sliders size={13} />}
                  {m.id === 'echo' && <Layers size={13} />}
                  {m.id === 'reveal' && <Eye size={13} />}
                  {m.id === 'curtain' && <Wand2 size={13} />}
                  {m.label}
                </button>
              ))}
            </div>

            <div className="shutter-right-controls">
              <label className="shutter-slider-wrap">
                <span>切片 / 重影层数</span>
                <input
                  type="range"
                  min={4}
                  max={14}
                  step={1}
                  value={sliceCount}
                  onChange={(e) => setSliceCount(Number(e.target.value))}
                />
                <span className="shutter-slider-val mono">{String(sliceCount).padStart(2, '0')}</span>
              </label>

              <button type="button" className="shutter-replay-btn" onClick={handleReplay}>
                <RotateCcw size={14} />
                重播入场
              </button>
            </div>
          </div>

          <div className="shutter-input-bar">
            <label className="shutter-input-wrap">
              <Type size={15} className="shutter-input-icon" aria-hidden="true" />
              <input
                type="text"
                className="shutter-input"
                value={text}
                maxLength={16}
                placeholder="输入电影感英雄短标题，例如：CINEMA 或 光影切片..."
                aria-label="自定义切片排版文字"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleReplay();
                }}
              />
            </label>

            <div className="shutter-presets">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`shutter-preset-btn ${text === p ? 'active' : ''}`}
                  onClick={() => handlePresetClick(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          <div
            ref={stageRef}
            className={`shutter-stage shutter-stage--${mode}`}
            onPointerMove={handlePointerMove}
            onPointerDown={() => {
              pointerRef.current.pressed = true;
            }}
            onPointerUp={() => {
              pointerRef.current.pressed = false;
            }}
            onPointerLeave={() => {
              pointerRef.current.active = false;
              pointerRef.current.pressed = false;
            }}
            onClick={handleStageClick}
          >
            <span className="shutter-corner shutter-corner--tl" aria-hidden="true" />
            <span className="shutter-corner shutter-corner--tr" aria-hidden="true" />
            <span className="shutter-corner shutter-corner--bl" aria-hidden="true" />
            <span className="shutter-corner shutter-corner--br" aria-hidden="true" />

            <div className="shutter-stage-top mono">
              <span className="shutter-live-dot">{activeMeta.tag}</span>
              <span>
                LAYERS · {String(sliceCount).padStart(2, '0')}
                {mode === 'reveal' ? ` · ${revealSlit ? 'SLIT MASK' : 'CIRCLE LENS'}` : ''}
              </span>
            </div>

            {/* Mode 1: Horizontal Venetian Blinds Parallax Slices */}
            {mode === 'blinds' && (
              <div
                key={`blinds-${replayKey}-${displayText}-${sliceCount}`}
                className="shutter-blinds-wrap"
                aria-label={displayText}
              >
                {/* Invisible layout sizer so height is exact */}
                <div className="shutter-hero-type shutter-sizer" aria-hidden="true">
                  {displayText}
                </div>

                {sliceIndices.map((i) => {
                  const topPct = (i / sliceCount) * 100;
                  const bottomPct = 100 - ((i + 1) / sliceCount) * 100;
                  const centerOffset = (i - (sliceCount - 1) * 0.5) / Math.max(1, (sliceCount - 1) * 0.5);
                  const altSign = i % 2 === 0 ? 1 : -1;
                  return (
                    <div
                      key={i}
                      className={`shutter-blind-slice ${i === 0 || i === sliceCount - 1 ? 'is-edge' : ''}`}
                      style={
                        {
                          '--slice-i': i,
                          '--slice-top': `${topPct.toFixed(3)}%`,
                          '--slice-bot': `${bottomPct.toFixed(3)}%`,
                          '--slice-factor': (centerOffset * 38 + altSign * 14).toFixed(2),
                          '--slice-y-factor': (centerOffset * 12).toFixed(2),
                        } as CSSProperties
                      }
                      aria-hidden={i !== 0}
                    >
                      <span className="shutter-hero-type">{displayText}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Mode 2: 3D Depth Stepped Echo Stack */}
            {mode === 'echo' && (
              <div
                key={`echo-${replayKey}-${displayText}-${sliceCount}`}
                className="shutter-echo-wrap"
                aria-label={displayText}
              >
                <div className="shutter-hero-type shutter-sizer" aria-hidden="true">
                  {displayText}
                </div>

                {sliceIndices.map((i) => {
                  // Render back-to-front: i = sliceCount - 1 is front solid hero
                  const depth = sliceCount - 1 - i;
                  const normDepth = depth / Math.max(1, sliceCount - 1);
                  const isFront = depth === 0;
                  const isMidAccent = depth === 1 || depth === 2;
                  return (
                    <div
                      key={i}
                      className={`shutter-echo-layer ${isFront ? 'is-front' : 'is-hollow'} ${
                        isMidAccent ? 'is-accent' : ''
                      }`}
                      style={
                        {
                          '--echo-depth': depth,
                          '--echo-norm': normDepth.toFixed(3),
                          '--echo-delay': `${(sliceCount - 1 - depth) * 42}ms`,
                          opacity: isFront ? 1 : Math.max(0.12, 0.86 - normDepth * 0.72),
                        } as CSSProperties
                      }
                      aria-hidden={!isFront}
                    >
                      <span className="shutter-hero-type">{displayText}</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Mode 3: Dual Wireframe & Solid Fill Reveal */}
            {mode === 'reveal' && (
              <>
                <div
                  ref={apertureRingRef}
                  className={`shutter-aperture-ring ${revealSlit ? 'is-slit' : ''}`}
                  aria-hidden="true"
                />
                <div
                  ref={revealWrapRef}
                  key={`reveal-${replayKey}-${displayText}`}
                  className={`shutter-reveal-wrap ${revealSlit ? 'is-slit' : ''}`}
                  aria-label={displayText}
                >
                  <div className="shutter-hero-type shutter-reveal-wire">{displayText}</div>
                  <div className="shutter-hero-type shutter-reveal-solid" aria-hidden="true">
                    {displayText}
                  </div>
                </div>
              </>
            )}

            {/* Mode 4: Editorial Mask Curtain Fold Reveal */}
            {mode === 'curtain' && (
              <div
                key={`curtain-${replayKey}-${displayText}-${sliceCount}`}
                className="shutter-curtain-wrap"
                aria-label={displayText}
              >
                <div className="shutter-curtain-scanline" aria-hidden="true" />
                <div className="shutter-curtain-row">
                  {chars.map((ch, idx) => (
                    <span
                      key={`${idx}-${ch}`}
                      className={`shutter-curtain-cell ${ch === ' ' ? 'is-space' : ''}`}
                      style={{ '--char-i': idx } as CSSProperties}
                    >
                      <span className="shutter-curtain-shutter" aria-hidden="true" />
                      <span className="shutter-curtain-glyph">
                        {ch === ' ' ? '\u00A0' : ch}
                      </span>
                    </span>
                  ))}
                </div>
                <div className="shutter-curtain-sub mono" aria-hidden="true">
                  EDITORIAL SEQUENCE · MASK UNFOLD · 00:{String(sliceCount).padStart(2, '0')}
                </div>
              </div>
            )}

            <div className="shutter-stage-hud mono">
              <span className="shutter-hud-chip">
                <Sparkles size={12} />
                {activeMeta.hint}
              </span>
              <span className="shutter-hud-chip">
                {mode === 'reveal'
                  ? `APERTURE · ${revealSlit ? 'CINEMA SLIT' : 'OPTICAL CIRCLE'} (按住放大)`
                  : `REPLAY #${String(replayKey + 1).padStart(2, '0')} · 60 FPS GPU`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
