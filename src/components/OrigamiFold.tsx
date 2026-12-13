import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Layers, PlaneTakeoff, Play } from 'lucide-react';
import './OrigamiFold.css';

const BOARD_LEN = 12;
const WHEEL = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!->.:/';
const PRESETS = ['SCROLLTIDE50', 'BLUEWHALE 01', 'GEMINI NEON!', 'TOKYO -> SHA'] as const;

interface FlapCellState {
  current: string;
  next: string;
  flipping: boolean;
  flipKey: number;
}

function normalizeMessage(raw: string): string {
  const upper = raw.toUpperCase();
  let out = '';
  for (let i = 0; i < BOARD_LEN; i++) {
    const ch = upper[i] ?? ' ';
    out += WHEEL.includes(ch) ? ch : ' ';
  }
  return out;
}

function createInitialCells(msg: string): FlapCellState[] {
  const norm = normalizeMessage(msg);
  return Array.from({ length: BOARD_LEN }, (_, i) => ({
    current: norm[i],
    next: norm[i],
    flipping: false,
    flipKey: 0,
  }));
}

function buildStepQueue(fromChar: string, toChar: string, forceCycle: boolean): string[] {
  const startIdx = Math.max(0, WHEEL.indexOf(fromChar));
  const endIdx = Math.max(0, WHEEL.indexOf(toChar));

  if (startIdx === endIdx && !forceCycle) {
    return [];
  }

  const rawDist = (endIdx - startIdx + WHEEL.length) % WHEEL.length;
  const totalSteps =
    rawDist === 0 ? 4 : Math.max(3, Math.min(8, rawDist));

  const steps: string[] = [];
  for (let s = 1; s <= totalSteps; s++) {
    if (s === totalSteps) {
      steps.push(WHEEL[endIdx]);
    } else {
      // Step mechanically along the drum wheel, landing cleanly on target
      const offsetFromEnd = totalSteps - s;
      const wheelIdx = (endIdx - offsetFromEnd + WHEEL.length * 4) % WHEEL.length;
      steps.push(WHEEL[wheelIdx]);
    }
  }
  return steps;
}

export function OrigamiFold() {
  const sectionRef = useRef<HTMLElement>(null);
  const inViewRef = useRef<boolean>(true);

  // --- Widget 1: Split-Flap Departure Board ---
  const [activePreset, setActivePreset] = useState<string>(PRESETS[0]);
  const [draftText, setDraftText] = useState<string>(PRESETS[0]);
  const [cells, setCells] = useState<FlapCellState[]>(() => createInitialCells(PRESETS[0]));
  const [isFlipping, setIsFlipping] = useState<boolean>(false);

  const cellsRef = useRef<FlapCellState[]>(cells);
  cellsRef.current = cells;

  const queuesRef = useRef<string[][]>(Array.from({ length: BOARD_LEN }, () => []));
  const timersRef = useRef<Set<number>>(new Set());
  const pausedResumeRef = useRef<boolean>(false);

  // --- Widget 2: 3D Tri-Fold Architectural Brochure ---
  const [foldAngle, setFoldAngle] = useState<number>(132);
  const [tilt, setTilt] = useState<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const foldAnimRef = useRef<{
    rafId: number;
    current: number;
    target: number;
    running: boolean;
  }>({
    rafId: 0,
    current: 132,
    target: 132,
    running: false,
  });

  const clearBoardTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current.clear();
  }, []);

  const scheduleBoardTimer = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, ms);
    timersRef.current.add(id);
  }, []);

  const checkAnyRemaining = useCallback(() => {
    const anyLeft = queuesRef.current.some((q) => q.length > 0);
    if (!anyLeft) {
      setIsFlipping(false);
    }
  }, []);

  const stepColumn = useCallback(
    (col: number) => {
      if (!inViewRef.current) {
        pausedResumeRef.current = true;
        return;
      }

      const queue = queuesRef.current[col];
      if (!queue || queue.length === 0) {
        checkAnyRemaining();
        return;
      }

      const nextChar = queue.shift()!;
      setCells((prev) => {
        const copy = prev.slice();
        const cur = copy[col];
        copy[col] = {
          current: cur.next,
          next: nextChar,
          flipping: true,
          flipKey: cur.flipKey + 1,
        };
        return copy;
      });

      // Settle flap bottom after CSS animation completes, then trigger next drum step
      scheduleBoardTimer(() => {
        setCells((prev) => {
          const copy = prev.slice();
          const cur = copy[col];
          copy[col] = {
            ...cur,
            current: cur.next,
            flipping: false,
          };
          return copy;
        });

        if (queuesRef.current[col].length > 0) {
          scheduleBoardTimer(() => stepColumn(col), 14);
        } else {
          checkAnyRemaining();
        }
      }, 150);
    },
    [checkAnyRemaining, scheduleBoardTimer]
  );

  const triggerSplitFlap = useCallback(
    (rawMessage: string, forceCycle = true) => {
      const normalized = normalizeMessage(rawMessage);
      clearBoardTimers();
      pausedResumeRef.current = false;

      const currentCells = cellsRef.current;
      let anyQueued = false;

      for (let i = 0; i < BOARD_LEN; i++) {
        const q = buildStepQueue(currentCells[i].next, normalized[i], forceCycle);
        queuesRef.current[i] = q;
        if (q.length > 0) {
          anyQueued = true;
          scheduleBoardTimer(() => stepColumn(i), i * 36);
        }
      }

      setIsFlipping(anyQueued);
    },
    [clearBoardTimers, scheduleBoardTimer, stepColumn]
  );

  // Auto-pause timers and animations when offscreen via IntersectionObserver
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        inViewRef.current = visible;

        if (visible && pausedResumeRef.current) {
          pausedResumeRef.current = false;
          for (let i = 0; i < BOARD_LEN; i++) {
            if (queuesRef.current[i].length > 0) {
              scheduleBoardTimer(() => stepColumn(i), i * 28);
            }
          }
        }
      },
      { threshold: 0.05 }
    );

    io.observe(el);
    return () => io.disconnect();
  }, [scheduleBoardTimer, stepColumn]);

  // Clean up all timers and rAF on unmount
  useEffect(() => {
    return () => {
      clearBoardTimers();
      if (foldAnimRef.current.rafId) {
        cancelAnimationFrame(foldAnimRef.current.rafId);
      }
    };
  }, [clearBoardTimers]);

  const handlePresetClick = (preset: string) => {
    setActivePreset(preset);
    setDraftText(preset);
    triggerSplitFlap(preset, true);
  };

  const handleBoardSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeMessage(draftText);
    setActivePreset(cleaned);
    triggerSplitFlap(cleaned, true);
  };

  // Smooth spring animation for One-Click Fold / Unfold button
  const animateFoldTo = useCallback((targetDeg: number) => {
    const anim = foldAnimRef.current;
    anim.target = targetDeg;
    if (anim.running) return;
    anim.running = true;

    const tick = () => {
      if (!inViewRef.current) {
        anim.current = anim.target;
        anim.running = false;
        setFoldAngle(Math.round(anim.target));
        return;
      }

      const delta = anim.target - anim.current;
      if (Math.abs(delta) < 0.35) {
        anim.current = anim.target;
        anim.running = false;
        setFoldAngle(Math.round(anim.target));
        return;
      }

      anim.current += delta * 0.14;
      setFoldAngle(anim.current);
      anim.rafId = requestAnimationFrame(tick);
    };

    anim.rafId = requestAnimationFrame(tick);
  }, []);

  const handleSliderChange = (val: number) => {
    const anim = foldAnimRef.current;
    if (anim.rafId) {
      cancelAnimationFrame(anim.rafId);
      anim.rafId = 0;
    }
    anim.running = false;
    anim.current = val;
    anim.target = val;
    setFoldAngle(val);
  };

  const isMostlyOpen = foldAngle >= 150;
  const handleToggleFold = () => {
    animateFoldTo(isMostlyOpen ? 0 : 180);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setTilt({ rx: -ny * 10, ry: nx * 16 });
  };

  const handleStagePointerLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  // Z-fold geometry: openRatio = 1 (flat 180deg), 0 (folded closed 0deg)
  const openRatio = foldAngle / 180;
  const closedRatio = 1 - openRatio;
  // Cap fold at 174deg so stacked pages never Z-fight and keep crisp paper thickness
  const wingFoldDeg = closedRatio * 174;
  // Isometric viewing angle eases smoothly from sculpted 3/4 view when folded to frontal view when flat
  const rigRotateX = 6 + closedRatio * 8 + tilt.rx;
  const rigRotateY = -closedRatio * 20 + tilt.ry;
  const rigScale = 0.9 + openRatio * 0.1;

  // Dynamic directional crease lighting (warm paper shading)
  const leftShade = Math.max(0, Math.sin((wingFoldDeg * Math.PI) / 180) * 0.2);
  const rightShade = Math.max(0, Math.sin((wingFoldDeg * Math.PI) / 180) * 0.28);
  const centerShade = closedRatio * 0.12;

  return (
    <section ref={sectionRef} id="origami" className="origami-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 34 / 3D 折纸透视与机场机械翻牌 · SPLIT-FLAP &amp; ORIGAMI
            </div>
            <h2 className="specimen-title">
              机场翻牌与 3D 折纸 <span className="serif-italic">Split-Flap &amp; Fold</span>
            </h2>
          </div>
          <p className="specimen-desc">
            将哑光曜石机场机械翻牌屏与暖调建筑棉纸三折画册并置对比：左侧以 12 位 3D 铰链翻叶逐列级联翻转，右侧以零穿模
            Z-Fold 透视折痕实时演译纸张开合光影。
          </p>
        </div>

        <div className="origami-grid">
          {/* WIDGET 1: 12-Character Mechanical Split-Flap Departure Board */}
          <div className="origami-hardware-card">
            <div className="origami-card-head">
              <div>
                <div className="origami-card-kicker">
                  <span className={`origami-status-led ${isFlipping ? 'is-busy' : ''}`} />
                  SOLARI-12 MECHANICAL BOARD
                </div>
                <h3 className="origami-card-title">机场出发厅 3D 机械翻牌屏</h3>
              </div>
              <span className="origami-hardware-badge">
                <PlaneTakeoff size={11} style={{ verticalAlign: '-1px', marginRight: 5 }} />
                {isFlipping ? 'FLIPPING...' : 'READY · 12 CHARS'}
              </span>
            </div>

            <div className="splitflap-bezel">
              <span className="splitflap-rivet splitflap-rivet--tl" aria-hidden="true" />
              <span className="splitflap-rivet splitflap-rivet--tr" aria-hidden="true" />
              <span className="splitflap-rivet splitflap-rivet--bl" aria-hidden="true" />
              <span className="splitflap-rivet splitflap-rivet--br" aria-hidden="true" />

              <div className="splitflap-meta-strip">
                <span>GATE A04 · DEPARTURE TELEMETRY</span>
                <span>
                  DRUM <strong>43 GLYPHS</strong>
                </span>
              </div>

              <div
                className="splitflap-row"
                role="status"
                aria-live="polite"
                aria-label={`当前翻牌屏显示：${activePreset.trim()}`}
              >
                {cells.map((cell, idx) => (
                  <div key={idx} className="flap-cell" aria-hidden="true">
                    {/* Static top half reveals the incoming next character */}
                    <div className="flap-half flap-half--top">
                      <span className="flap-glyph">{cell.next}</span>
                    </div>

                    {/* Static bottom half holds the outgoing current character */}
                    <div className="flap-half flap-half--bottom">
                      <span className="flap-glyph">{cell.current}</span>
                    </div>

                    {/* 3D hinged moving leaves during a mechanical step */}
                    {cell.flipping && (
                      <>
                        <div
                          key={`t-${cell.flipKey}`}
                          className="flap-half flap-half--top flap-leaf-top"
                        >
                          <span className="flap-glyph">{cell.current}</span>
                        </div>
                        <div
                          key={`b-${cell.flipKey}`}
                          className="flap-half flap-half--bottom flap-leaf-bottom"
                        >
                          <span className="flap-glyph">{cell.next}</span>
                        </div>
                      </>
                    )}

                    <div className="flap-hinge" />
                  </div>
                ))}
              </div>
            </div>

            <div className="splitflap-presets" role="group" aria-label="快捷航班与标语预设">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`splitflap-preset-btn ${activePreset === preset ? 'is-active' : ''}`}
                  onClick={() => handlePresetClick(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>

            <form className="splitflap-form" onSubmit={handleBoardSubmit}>
              <input
                type="text"
                maxLength={BOARD_LEN}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                placeholder="输入最多 12 位英文 / 数字 / 符号..."
                className="splitflap-input"
                aria-label="自定义翻牌文字（最多12字符）"
              />
              <button type="submit" className="splitflap-submit-btn">
                <Play size={13} fill="currentColor" />
                开始翻牌
              </button>
            </form>

            <div className="splitflap-footnote">
              <span>支持字符：A-Z · 0-9 · ! - &gt; . : /</span>
              <span>36ms STAGGER CASCADE · ROTATEX HINGE</span>
            </div>
          </div>

          {/* WIDGET 2: Warm Architectural Paper · Interactive 3D Tri-Fold Brochure */}
          <div className="origami-paper-card">
            <div className="origami-card-head">
              <div>
                <div className="origami-paper-kicker">
                  <Layers size={12} />
                  ARCHITECTURAL PAPER CRAFT
                </div>
                <h3 className="origami-paper-title">3D 三折交互画册</h3>
              </div>
              <span className="origami-paper-badge">
                Z-FOLD · {Math.round(foldAngle)}°
              </span>
            </div>

            <div
              className="trifold-stage"
              onPointerMove={handleStagePointerMove}
              onPointerLeave={handleStagePointerLeave}
              aria-label="3D 三折交互画册透视舞台"
            >
              <div
                className="trifold-shadow"
                style={{
                  transform: `scaleX(${(0.5 + openRatio * 0.58).toFixed(3)})`,
                  opacity: (0.72 + closedRatio * 0.25).toFixed(2),
                }}
              />

              <div
                className="trifold-rig"
                style={{
                  transform: `rotateX(${rigRotateX.toFixed(2)}deg) rotateY(${rigRotateY.toFixed(2)}deg) scale(${rigScale.toFixed(3)})`,
                }}
              >
                {/* CENTER PANEL (B) */}
                <div className="trifold-panel trifold-panel--center">
                  <div className="trifold-face trifold-face--front">
                    <div
                      className="trifold-shade"
                      style={{
                        background: `rgba(48, 36, 22, ${centerShade.toFixed(3)})`,
                      }}
                    />
                    <div className="trifold-meta">
                      <span>02 / SPINE</span>
                      <span className="trifold-accent-mark" />
                    </div>
                    <div>
                      <h4 className="trifold-heading">空间折痕结构</h4>
                      <p className="trifold-serif-display">Form &amp; Fold</p>
                      <svg
                        className="trifold-diagram"
                        viewBox="0 0 120 68"
                        fill="none"
                        aria-hidden="true"
                      >
                        <line x1="10" y1="54" x2="110" y2="54" stroke="#211d18" strokeOpacity="0.22" />
                        <path
                          d="M16 48 L44 16 L76 48 L104 16"
                          stroke="#1f1b16"
                          strokeWidth="1.5"
                        />
                        <circle cx="44" cy="16" r="3.2" fill="#ff5b37" />
                        <circle cx="76" cy="48" r="2.6" fill="#1f1b16" />
                        <path
                          d="M44 16 L44 54 M76 16 L76 48"
                          stroke="#211d18"
                          strokeOpacity="0.24"
                          strokeDasharray="3 3"
                        />
                      </svg>
                      <p className="trifold-copy">
                        中轴主面保持基准平面，左右折翼依 Z 字折线向前后两侧展开，杜绝穿模。
                      </p>
                    </div>
                    <div className="trifold-spec-foot">
                      <span>PRESERVE-3D</span>
                      <span>{Math.round(foldAngle)}°</span>
                    </div>
                  </div>
                  <div className="trifold-face trifold-face--back trifold-face--colophon">
                    <div className="trifold-meta">
                      <span>SPINE BACK</span>
                      <span>N°34</span>
                    </div>
                    <div className="trifold-spec-foot">
                      <span>COTTON 320G</span>
                      <span>EDITION</span>
                    </div>
                  </div>

                  {/* LEFT WING (A) - Folds forward (+Z); back face is Front Cover when folded */}
                  <div
                    className="trifold-panel trifold-panel--left"
                    style={{ transform: `rotateY(${wingFoldDeg.toFixed(2)}deg)` }}
                  >
                    <div className="trifold-face trifold-face--front">
                      <div
                        className="trifold-shade"
                        style={{
                          background: `linear-gradient(90deg, rgba(255,255,255,${(leftShade * 0.45).toFixed(3)}), rgba(48, 36, 22, ${leftShade.toFixed(3)}))`,
                        }}
                      />
                      <div className="trifold-meta">
                        <span>01 / LEFT</span>
                        <span>WING A</span>
                      </div>
                      <div>
                        <h4 className="trifold-heading">暖调建筑棉纸</h4>
                        <svg
                          className="trifold-diagram"
                          viewBox="0 0 120 68"
                          fill="none"
                          aria-hidden="true"
                        >
                          <rect
                            x="18"
                            y="10"
                            width="84"
                            height="48"
                            stroke="#211d18"
                            strokeOpacity="0.28"
                          />
                          <path
                            d="M18 58 A 48 48 0 0 1 66 10"
                            stroke="#ff5b37"
                            strokeWidth="1.4"
                          />
                          <line x1="18" y1="34" x2="102" y2="34" stroke="#211d18" strokeOpacity="0.18" />
                        </svg>
                        <p className="trifold-copy">
                          随展开角度实时调制折痕明暗梯度，还原美术馆导览折页的手感。
                        </p>
                      </div>
                      <div className="trifold-spec-foot">
                        <span>320 GSM</span>
                        <span>IVORY</span>
                      </div>
                    </div>

                    {/* Front Cover (visible when brochure is folded closed at 0°) */}
                    <div className="trifold-face trifold-face--back trifold-face--cover">
                      <div className="trifold-meta">
                        <span>ATELIER FOLIO</span>
                        <span className="trifold-accent-mark" />
                      </div>
                      <div>
                        <p className="trifold-serif-display" style={{ color: '#f6f0e4' }}>
                          Origami
                        </p>
                        <h4 className="trifold-heading" style={{ marginTop: 4 }}>
                          建筑纸艺三折页
                        </h4>
                        <p className="trifold-copy" style={{ color: '#d7cec0' }}>
                          拖动下方角度滑块或点击一键展开，阅览完整三维内页。
                        </p>
                      </div>
                      <div className="trifold-spec-foot">
                        <span>SPECIMEN 34</span>
                        <span>COVER</span>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT WING (C) - Folds backward (-Z) */}
                  <div
                    className="trifold-panel trifold-panel--right"
                    style={{ transform: `rotateY(${wingFoldDeg.toFixed(2)}deg)` }}
                  >
                    <div className="trifold-face trifold-face--front">
                      <div
                        className="trifold-shade"
                        style={{
                          background: `linear-gradient(270deg, rgba(48, 36, 22, ${rightShade.toFixed(3)}), rgba(48, 36, 22, ${(rightShade * 0.25).toFixed(3)}))`,
                        }}
                      />
                      <div className="trifold-meta">
                        <span>03 / RIGHT</span>
                        <span>WING C</span>
                      </div>
                      <div>
                        <h4 className="trifold-heading">光学阻尼折页</h4>
                        <svg
                          className="trifold-diagram"
                          viewBox="0 0 120 68"
                          fill="none"
                          aria-hidden="true"
                        >
                          {[16, 30, 44, 58].map((y, idx) => (
                            <line
                              key={y}
                              x1="14"
                              y1={y}
                              x2={106 - idx * 14}
                              y2={y}
                              stroke={idx === 1 ? '#ff5b37' : '#211d18'}
                              strokeOpacity={idx === 1 ? '0.9' : '0.32'}
                              strokeWidth={idx === 1 ? '1.8' : '1.1'}
                            />
                          ))}
                        </svg>
                        <p className="trifold-copy">
                          支持悬停微倾斜审视纸面立体轮廓，展开后自动归正至阅读视角。
                        </p>
                      </div>
                      <div className="trifold-spec-foot">
                        <span>TYO / SHA</span>
                        <span>Z-FOLD</span>
                      </div>
                    </div>

                    <div className="trifold-face trifold-face--back trifold-face--colophon">
                      <div className="trifold-meta">
                        <span>COLOPHON</span>
                        <span className="trifold-accent-mark" />
                      </div>
                      <div>
                        <h4 className="trifold-heading">动效实验室典藏</h4>
                        <p className="trifold-copy">
                          Scrolltide Motion Lab · Architectural Paper &amp; Hardware Craft.
                        </p>
                      </div>
                      <div className="trifold-spec-foot">
                        <span>BACK COVER</span>
                        <span>2026</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="trifold-controls">
              <label className="trifold-slider-wrap">
                <span>展开角度</span>
                <input
                  type="range"
                  min={0}
                  max={180}
                  step={1}
                  value={Math.round(foldAngle)}
                  onChange={(e) => handleSliderChange(Number(e.target.value))}
                  aria-label="三折画册展开角度"
                />
                <span className="trifold-angle-val">{Math.round(foldAngle)}°</span>
              </label>

              <button
                type="button"
                className="trifold-toggle-btn"
                onClick={handleToggleFold}
              >
                <BookOpen size={13} />
                {isMostlyOpen ? '一键合上' : '一键展开'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
