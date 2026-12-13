import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Eye,
  Orbit,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Type,
  Waves,
} from 'lucide-react';
import './PathRibbonText.css';

type PathPresetId = 'bezier' | 'wave' | 'infinity' | 'spiral';

interface Point2D {
  x: number;
  y: number;
}

interface PathModeMeta {
  id: PathPresetId;
  label: string;
  tag: string;
  hint: string;
}

const PATH_MODES: PathModeMeta[] = [
  {
    id: 'bezier',
    label: '自由贝塞尔',
    tag: 'CUBIC BÉZIER CURVE',
    hint: '直接拖拽画布上的 4 枚控制锚点 (P0–P3) 实时弯曲文字流轨',
  },
  {
    id: 'wave',
    label: '正弦波浪',
    tag: 'LIVE HARMONIC SINE WAVE',
    hint: '实时起伏的多谐波正弦丝带，文字沿动态波峰丝滑漂移',
  },
  {
    id: 'infinity',
    label: '无限符号 ∞',
    tag: 'BERNOULLI LEMNISCATE',
    hint: '伯努利双纽线闭合轨道，构建无尽循环的立体视觉焦距',
  },
  {
    id: 'spiral',
    label: '螺旋星轨',
    tag: 'ARCHIMEDEAN STAR SPIRAL',
    hint: '阿基米德黄金螺旋路径，文字自星核向外延展盘旋',
  },
];

const DEFAULT_BEZIER: [Point2D, Point2D, Point2D, Point2D] = [
  { x: 96, y: 310 },
  { x: 300, y: 80 },
  { x: 660, y: 400 },
  { x: 864, y: 170 },
];

const TEXT_PRESETS: { label: string; text: string }[] = [
  { label: '动态丝带', text: 'SCROLLTIDE MOTION LAB · 自由贝塞尔曲线流式排版 · ' },
  { label: '星轨诗篇', text: 'BEYOND THE STRAIGHT LINE · KINETIC SVG PATH TYPOGRAPHY · ' },
  { label: '中文美学', text: '曲线即秩序 · 光影随路径流转 · 实时可拖拽矢量排版 · ' },
];

function buildWavePath(phase: number): string {
  const startX = 64;
  const endX = 896;
  const steps = 64;
  let d = '';
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = startX + (endX - startX) * t;
    const y =
      240 +
      Math.sin(t * Math.PI * 3.2 - phase) * 86 +
      Math.cos(t * Math.PI * 1.6 + phase * 0.6) * 24;
    d += i === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

function buildInfinityPath(): string {
  const cx = 480;
  const cy = 242;
  const a = 320;
  const steps = 120;
  let d = '';
  for (let i = 0; i <= steps; i += 1) {
    // Full loop + slight overlap for seamless textPath wrap
    const theta = (i / steps) * Math.PI * 2;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);
    const denom = 1 + sinT * sinT;
    const x = cx + (a * cosT) / denom;
    const y = cy + (a * 1.18 * sinT * cosT) / denom;
    d += i === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

function buildSpiralPath(): string {
  const cx = 480;
  const cy = 242;
  const turns = 3.15;
  const steps = 160;
  let d = '';
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const theta = t * turns * Math.PI * 2 - Math.PI * 0.5;
    const r = 24 + t * 188;
    const x = cx + Math.cos(theta) * r * 1.48;
    const y = cy + Math.sin(theta) * r;
    d += i === 0 ? `M ${x.toFixed(1)} ${y.toFixed(1)}` : ` L ${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d;
}

export function PathRibbonText() {
  const uid = useId().replace(/:/g, '');
  const pathDomId = `pathrib-curve-${uid}`;
  const gradDomId = `pathrib-grad-${uid}`;

  const sectionRef = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const pathElRef = useRef<SVGPathElement>(null);
  const textPathARef = useRef<SVGTextPathElement>(null);
  const textPathBRef = useRef<SVGTextPathElement>(null);

  const [pathMode, setPathMode] = useState<PathPresetId>('bezier');
  const [text, setText] = useState<string>(TEXT_PRESETS[0].text);
  const [speed, setSpeed] = useState<number>(62);
  const [reversed, setReversed] = useState<boolean>(false);
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [points, setPoints] = useState<[Point2D, Point2D, Point2D, Point2D]>(DEFAULT_BEZIER);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  const inViewRef = useRef<boolean>(true);
  const pathModeRef = useRef<PathPresetId>(pathMode);
  const speedRef = useRef<number>(speed);
  const reversedRef = useRef<boolean>(reversed);
  const dragIdxRef = useRef<number | null>(null);

  useEffect(() => {
    pathModeRef.current = pathMode;
  }, [pathMode]);

  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);

  useEffect(() => {
    reversedRef.current = reversed;
  }, [reversed]);

  // Repeat custom text cleanly so path always looks richly populated
  const ribbonString = useMemo(() => {
    const base = text.trim().length > 0 ? text : 'SCROLLTIDE PATH RIBBON · ';
    const unit = base.endsWith(' ') || base.endsWith('·') ? base : `${base} · `;
    return `${unit}${unit}${unit}`;
  }, [text]);

  const staticPathD = useMemo(() => {
    if (pathMode === 'bezier') {
      const [p0, p1, p2, p3] = points;
      return `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} C ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}, ${p3.x.toFixed(1)} ${p3.y.toFixed(1)}`;
    }
    if (pathMode === 'infinity') return buildInfinityPath();
    if (pathMode === 'spiral') return buildSpiralPath();
    return buildWavePath(0);
  }, [pathMode, points]);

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

  // Continuous smooth SVG textPath flow + live sine wave undulation loop
  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();
    let offsetPct = 0;
    let wavePhase = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.04, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (inViewRef.current) {
        const dir = reversedRef.current ? -1 : 1;
        const pctPerSec = speedRef.current * 0.24;
        offsetPct = (offsetPct + dir * pctPerSec * dt) % 100;
        if (offsetPct < 0) offsetPct += 100;

        if (textPathARef.current) {
          textPathARef.current.setAttribute('startOffset', `${offsetPct.toFixed(2)}%`);
        }
        if (textPathBRef.current) {
          textPathBRef.current.setAttribute('startOffset', `${(offsetPct - 100).toFixed(2)}%`);
        }

        if (pathModeRef.current === 'wave' && pathElRef.current) {
          wavePhase += dt * (1.2 + speedRef.current * 0.015);
          pathElRef.current.setAttribute('d', buildWavePath(wavePhase));
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, []);

  // Sync static path d attribute whenever mode or bezier points change
  useEffect(() => {
    if (pathElRef.current && pathMode !== 'wave') {
      pathElRef.current.setAttribute('d', staticPathD);
    }
  }, [pathMode, staticPathD]);

  const clientToSvgPoint = (clientX: number, clientY: number): Point2D => {
    const svg = svgRef.current;
    if (!svg) return { x: 480, y: 240 };
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / Math.max(1, rect.width)) * 960;
    const y = ((clientY - rect.top) / Math.max(1, rect.height)) * 480;
    return {
      x: Math.max(36, Math.min(924, x)),
      y: Math.max(46, Math.min(434, y)),
    };
  };

  const handleHandlePointerDown = (idx: number, e: React.PointerEvent<SVGGElement>) => {
    e.stopPropagation();
    svgRef.current?.setPointerCapture(e.pointerId);
    dragIdxRef.current = idx;
    setDraggingIdx(idx);
  };

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const idx = dragIdxRef.current;
    if (idx === null) return;
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    setPoints((prev) => {
      const next: [Point2D, Point2D, Point2D, Point2D] = [
        { ...prev[0] },
        { ...prev[1] },
        { ...prev[2] },
        { ...prev[3] },
      ];
      next[idx] = pt;
      return next;
    });
  };

  const handleSvgPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (dragIdxRef.current === null) return;
    if (svgRef.current?.hasPointerCapture(e.pointerId)) {
      svgRef.current.releasePointerCapture(e.pointerId);
    }
    dragIdxRef.current = null;
    setDraggingIdx(null);
  };

  const activeMeta = PATH_MODES.find((m) => m.id === pathMode) ?? PATH_MODES[0];

  return (
    <section ref={sectionRef} id="pathtext" className="section-block pathrib-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 59 / 76 · 文字特效 · CURVED PATH TYPE</div>
            <h2 className="specimen-title">
              动态贝塞尔曲线与波浪路径文字 <span className="serif-italic">Path Ribbon Type</span>
            </h2>
          </div>
          <p className="specimen-desc">
            交互式 SVG textPath 流式路径排版：支持直接在画布拖拽 4 枚贝塞尔控制点弯曲文字丝带，或无缝切换动态正弦波、无限符号与螺旋星轨。
          </p>
        </div>

        <div className="pathrib-shell">
          <div className="pathrib-toolbar">
            <div className="pathrib-pills" role="tablist" aria-label="几何曲线路径">
              {PATH_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={pathMode === m.id}
                  className={`pathrib-pill ${pathMode === m.id ? 'active' : ''}`}
                  onClick={() => setPathMode(m.id)}
                >
                  {m.id === 'bezier' && <Sparkles size={13} />}
                  {m.id === 'wave' && <Waves size={13} />}
                  {m.id === 'infinity' && <RefreshCw size={13} />}
                  {m.id === 'spiral' && <Orbit size={13} />}
                  {m.label}
                </button>
              ))}
            </div>

            <div className="pathrib-controls">
              <label className="pathrib-slider-wrap">
                <Sliders size={13} />
                <span>流动速度</span>
                <input
                  type="range"
                  min={0}
                  max={160}
                  step={2}
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                />
                <span className="pathrib-slider-val mono">{speed}</span>
              </label>

              <button
                type="button"
                className={`pathrib-toggle-btn ${reversed ? 'is-active' : ''}`}
                onClick={() => setReversed((r) => !r)}
                aria-pressed={reversed}
              >
                <RefreshCw size={13} />
                反向流动
              </button>

              <button
                type="button"
                className={`pathrib-toggle-btn ${showGuides ? 'is-active' : ''}`}
                onClick={() => setShowGuides((s) => !s)}
                aria-pressed={showGuides}
              >
                <Eye size={13} />
                参考线
              </button>

              {pathMode === 'bezier' && (
                <button
                  type="button"
                  className="pathrib-toggle-btn"
                  onClick={() => setPoints(DEFAULT_BEZIER)}
                >
                  <RotateCcw size={13} />
                  重置曲线
                </button>
              )}
            </div>
          </div>

          <div className="pathrib-input-bar">
            <label className="pathrib-input-wrap">
              <Type size={15} className="pathrib-input-icon" aria-hidden="true" />
              <input
                type="text"
                className="pathrib-input"
                value={text}
                maxLength={64}
                placeholder="输入沿曲线流动的自定义文案..."
                aria-label="自定义路径文字"
                onChange={(e) => setText(e.target.value)}
              />
            </label>

            <div className="pathrib-presets">
              {TEXT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  className={`pathrib-preset-btn ${text === p.text ? 'active' : ''}`}
                  onClick={() => setText(p.text)}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="pathrib-stage">
            <span className="pathrib-corner pathrib-corner--tl" aria-hidden="true" />
            <span className="pathrib-corner pathrib-corner--tr" aria-hidden="true" />
            <span className="pathrib-corner pathrib-corner--bl" aria-hidden="true" />
            <span className="pathrib-corner pathrib-corner--br" aria-hidden="true" />

            <div className="pathrib-stage-top mono">
              <span className="pathrib-live-dot">{activeMeta.tag}</span>
              <span>
                FLOW · {reversed ? 'REV' : 'FWD'} · {speed} u/s
              </span>
            </div>

            <svg
              ref={svgRef}
              className={`pathrib-svg ${draggingIdx !== null ? 'is-dragging' : ''}`}
              viewBox="0 0 960 480"
              preserveAspectRatio="xMidYMid meet"
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerCancel={handleSvgPointerUp}
            >
              <defs>
                <path ref={pathElRef} id={pathDomId} d={staticPathD} fill="none" />
                <linearGradient id={gradDomId} x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#ff5b37" />
                  <stop offset="35%" stopColor="#f4f5f7" />
                  <stop offset="68%" stopColor="#38bdf8" />
                  <stop offset="100%" stopColor="#f59e0b" />
                </linearGradient>
              </defs>

              {/* Subtle radial guide rings for spiral/infinity */}
              {showGuides && pathMode === 'spiral' && (
                <g className="pathrib-aux-rings" opacity="0.22">
                  <ellipse cx="480" cy="242" rx="110" ry="74" fill="none" stroke="#98a0ae" strokeDasharray="3 6" />
                  <ellipse cx="480" cy="242" rx="205" ry="138" fill="none" stroke="#98a0ae" strokeDasharray="3 6" />
                  <ellipse cx="480" cy="242" rx="296" ry="200" fill="none" stroke="#98a0ae" strokeDasharray="3 6" />
                </g>
              )}

              {/* Visible glowing guide spine */}
              {showGuides && (
                <use
                  href={`#${pathDomId}`}
                  className="pathrib-spine-guide"
                />
              )}

              {/* Dual-copy seamless kinetic text along SVG path */}
              <text
                className={`pathrib-svg-text pathrib-svg-text--${pathMode}`}
                fill={`url(#${gradDomId})`}
              >
                <textPath ref={textPathARef} href={`#${pathDomId}`} startOffset="0%">
                  {ribbonString}
                </textPath>
              </text>
              <text
                className={`pathrib-svg-text pathrib-svg-text--${pathMode}`}
                fill={`url(#${gradDomId})`}
              >
                <textPath ref={textPathBRef} href={`#${pathDomId}`} startOffset="-100%">
                  {ribbonString}
                </textPath>
              </text>

              {/* Interactive Draggable Bezier Handles (P0, P1, P2, P3) */}
              {pathMode === 'bezier' && showGuides && (
                <g className="pathrib-bezier-guides">
                  <line
                    x1={points[0].x}
                    y1={points[0].y}
                    x2={points[1].x}
                    y2={points[1].y}
                    className="pathrib-tangent-line"
                  />
                  <line
                    x1={points[3].x}
                    y1={points[3].y}
                    x2={points[2].x}
                    y2={points[2].y}
                    className="pathrib-tangent-line"
                  />

                  {points.map((pt, idx) => {
                    const isAnchor = idx === 0 || idx === 3;
                    const isActive = draggingIdx === idx;
                    return (
                      <g
                        key={idx}
                        className={`pathrib-handle ${isAnchor ? 'is-anchor' : 'is-ctrl'} ${isActive ? 'is-active' : ''}`}
                        transform={`translate(${pt.x}, ${pt.y})`}
                        onPointerDown={(e) => handleHandlePointerDown(idx, e)}
                      >
                        <circle r={20} fill="transparent" />
                        <circle
                          r={isActive ? 11 : 8}
                          className="pathrib-handle-halo"
                        />
                        {isAnchor ? (
                          <circle r={5.5} className="pathrib-handle-core" />
                        ) : (
                          <rect
                            x={-4.5}
                            y={-4.5}
                            width={9}
                            height={9}
                            transform="rotate(45)"
                            className="pathrib-handle-core"
                          />
                        )}
                        <text y={-14} textAnchor="middle" className="pathrib-handle-label">
                          {`P${idx}${isActive ? ` (${Math.round(pt.x)},${Math.round(pt.y)})` : ''}`}
                        </text>
                      </g>
                    );
                  })}
                </g>
              )}
            </svg>

            <div className="pathrib-stage-hud mono">
              <span className="pathrib-hud-chip">{activeMeta.hint}</span>
              <span className="pathrib-hud-chip">
                {pathMode === 'bezier'
                  ? `P1(${Math.round(points[1].x)},${Math.round(points[1].y)}) · P2(${Math.round(points[2].x)},${Math.round(points[2].y)})`
                  : `SVG TEXTPATH · ${showGuides ? 'GUIDES ON' : 'CLEAN VIEW'}`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
