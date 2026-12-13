import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { Check, Copy, Eye, MousePointer2, Sparkles } from 'lucide-react';
import './MorphBlobHero.css';

type BlobPaletteId = 'vermilion' | 'cyan' | 'titanium';

interface BlobPalette {
  id: BlobPaletteId;
  label: string;
  subtitle: string;
  swatch: string;
  backStops: [string, string];
  coreStops: [string, string, string];
  veilStops: [string, string];
  rimStroke: string;
  ambientGlow: string;
}

const PALETTES: Record<BlobPaletteId, BlobPalette> = {
  vermilion: {
    id: 'vermilion',
    label: '朱红琥珀 · Vermilion Amber',
    subtitle: 'VERMILION #FF5B37 → AMBER #F59E0B',
    swatch: 'linear-gradient(135deg, #ff5b37 0%, #f59e0b 100%)',
    backStops: ['#ff3d2e', '#f59e0b'],
    coreStops: ['#ff6b3d', '#ff5b37', '#f59e0b'],
    veilStops: ['#ffd09b', '#ff5b37'],
    rimStroke: 'rgba(255, 214, 178, 0.55)',
    ambientGlow: 'rgba(255, 91, 55, 0.24)',
  },
  cyan: {
    id: 'cyan',
    label: '极光青翠 · Cyan Emerald',
    subtitle: 'CYAN #38BDF8 → EMERALD #10B981',
    swatch: 'linear-gradient(135deg, #38bdf8 0%, #10b981 100%)',
    backStops: ['#0284c7', '#10b981'],
    coreStops: ['#38bdf8', '#06b6d4', '#10b981'],
    veilStops: ['#bae6fd', '#34d399'],
    rimStroke: 'rgba(186, 230, 253, 0.52)',
    ambientGlow: 'rgba(56, 189, 248, 0.22)',
  },
  titanium: {
    id: 'titanium',
    label: '暖钛金属 · Warm Titanium',
    subtitle: 'WARM SILVER #E8E3D9 → TITANIUM #8F98A8',
    swatch: 'linear-gradient(135deg, #ede7dc 0%, #8f98a8 55%, #c49a6c 100%)',
    backStops: ['#9a8c7c', '#636c7d'],
    coreStops: ['#f2ede4', '#b8bec9', '#8a7a68'],
    veilStops: ['#ffffff', '#c7b8a3'],
    rimStroke: 'rgba(255, 250, 242, 0.58)',
    ambientGlow: 'rgba(226, 216, 200, 0.16)',
  },
};

interface Point2D {
  x: number;
  y: number;
}

interface LayerSpec {
  baseRadius: number;
  offsetX: number;
  offsetY: number;
  freqA: number;
  freqB: number;
  freqC: number;
  phase: number;
  rotSpeed: number;
  indentScale: number;
}

const LAYER_SPECS: LayerSpec[] = [
  {
    baseRadius: 152,
    offsetX: -12,
    offsetY: 8,
    freqA: 0.72,
    freqB: 1.18,
    freqC: 1.64,
    phase: 0.4,
    rotSpeed: -0.09,
    indentScale: 0.62,
  },
  {
    baseRadius: 130,
    offsetX: 0,
    offsetY: 0,
    freqA: 0.94,
    freqB: 1.48,
    freqC: 2.08,
    phase: 1.7,
    rotSpeed: 0.13,
    indentScale: 1.0,
  },
  {
    baseRadius: 102,
    offsetX: 16,
    offsetY: -12,
    freqA: 1.24,
    freqB: 1.82,
    freqC: 2.52,
    phase: 3.1,
    rotSpeed: -0.17,
    indentScale: 1.15,
  },
];

const VIEW_W = 600;
const VIEW_H = 460;
const CX = VIEW_W * 0.5;
const CY = VIEW_H * 0.5;
const MAX_VERTS = 14;

/**
 * Converts a closed ring of vertices into a C1-continuous SVG cubic Bezier path
 * using uniform closed Catmull-Rom spline tangents (tension = 1/6).
 */
function buildClosedCatmullRomPath(pts: Point2D[]): string {
  const n = pts.length;
  if (n < 3) return '';

  let d = `M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];

    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }
  return `${d} Z`;
}

function buildStandaloneSvg(palette: BlobPalette, paths: [string, string, string]): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW_W} ${VIEW_H}" width="${VIEW_W}" height="${VIEW_H}">`,
    `  <defs>`,
    `    <linearGradient id="blob-back" x1="12%" y1="10%" x2="88%" y2="90%">`,
    `      <stop offset="0%" stop-color="${palette.backStops[0]}" stop-opacity="0.52" />`,
    `      <stop offset="100%" stop-color="${palette.backStops[1]}" stop-opacity="0.34" />`,
    `    </linearGradient>`,
    `    <linearGradient id="blob-core" x1="18%" y1="12%" x2="86%" y2="88%">`,
    `      <stop offset="0%" stop-color="${palette.coreStops[0]}" stop-opacity="0.92" />`,
    `      <stop offset="52%" stop-color="${palette.coreStops[1]}" stop-opacity="0.82" />`,
    `      <stop offset="100%" stop-color="${palette.coreStops[2]}" stop-opacity="0.72" />`,
    `    </linearGradient>`,
    `    <radialGradient id="blob-veil" cx="38%" cy="32%" r="66%">`,
    `      <stop offset="0%" stop-color="${palette.veilStops[0]}" stop-opacity="0.74" />`,
    `      <stop offset="100%" stop-color="${palette.veilStops[1]}" stop-opacity="0.16" />`,
    `    </radialGradient>`,
    `    <filter id="blob-soft-blur" x="-25%" y="-25%" width="150%" height="150%">`,
    `      <feGaussianBlur stdDeviation="11" />`,
    `    </filter>`,
    `  </defs>`,
    `  <path d="${paths[0]}" fill="url(#blob-back)" filter="url(#blob-soft-blur)" />`,
    `  <path d="${paths[1]}" fill="url(#blob-core)" stroke="${palette.rimStroke}" stroke-width="1.2" />`,
    `  <path d="${paths[2]}" fill="url(#blob-veil)" stroke="${palette.rimStroke}" stroke-width="0.9" style="mix-blend-mode:screen" />`,
    `</svg>`,
  ].join('\n');
}

function copyTextWithFallback(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => fallbackExecCopy(text));
  }
  return Promise.resolve(fallbackExecCopy(text));
}

function fallbackExecCopy(text: string): boolean {
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function MorphBlobHero() {
  const sectionRef = useRef<HTMLElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRefs = useRef<(SVGPathElement | null)[]>([null, null, null]);
  const vertexDotRefs = useRef<(SVGCircleElement | null)[]>([]);
  const cursorRingRef = useRef<SVGCircleElement>(null);

  const [paletteId, setPaletteId] = useState<BlobPaletteId>('vermilion');
  const [vertexCount, setVertexCount] = useState<number>(9);
  const [turbulence, setTurbulence] = useState<number>(0.24);
  const [speed, setSpeed] = useState<number>(1.0);
  const [showVertices, setShowVertices] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);

  const inViewRef = useRef<boolean>(true);
  const copyTimerRef = useRef<number | null>(null);
  const latestPathsRef = useRef<[string, string, string]>(['', '', '']);

  const paramsRef = useRef({
    vertexCount: 9,
    turbulence: 0.24,
    speed: 1.0,
    showVertices: false,
  });
  paramsRef.current.vertexCount = vertexCount;
  paramsRef.current.turbulence = turbulence;
  paramsRef.current.speed = speed;
  paramsRef.current.showVertices = showVertices;

  const pointerRef = useRef({
    x: CX,
    y: CY,
    active: false,
  });

  // Per-layer spring-damped vertex radial indentation buffers
  const indentRef = useRef<number[][]>(
    LAYER_SPECS.map(() => new Array<number>(MAX_VERTS).fill(0))
  );
  const indentVelRef = useRef<number[][]>(
    LAYER_SPECS.map(() => new Array<number>(MAX_VERTS).fill(0))
  );

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(section);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastNow = performance.now();
    let simTime = 1.4;

    const tick = (now: number) => {
      const rawDt = Math.min(0.04, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (inViewRef.current) {
        const { vertexCount: n, turbulence: turb, speed: spd, showVertices: showDots } =
          paramsRef.current;
        const ptr = pointerRef.current;

        if (!reducedMotion) {
          simTime += rawDt * spd;
        }

        const stiffness = 135;
        const damping = 11.5;

        for (let l = 0; l < LAYER_SPECS.length; l++) {
          const spec = LAYER_SPECS[l];
          const indents = indentRef.current[l];
          const vels = indentVelRef.current[l];
          const cx = CX + spec.offsetX;
          const cy = CY + spec.offsetY;
          const pts: Point2D[] = [];

          for (let i = 0; i < n; i++) {
            const theta = (i / n) * Math.PI * 2 + simTime * spec.rotSpeed;
            const cosT = Math.cos(theta);
            const sinT = Math.sin(theta);

            // Multi-octave harmonic organic breathing
            const wave1 = Math.sin(simTime * spec.freqA + theta * 2 + spec.phase);
            const wave2 = Math.cos(simTime * spec.freqB - theta * 3 + spec.phase * 1.3) * 0.55;
            const wave3 = Math.sin(simTime * spec.freqC + theta * 4 - spec.phase * 0.7) * 0.28;
            const harmonic = (wave1 + wave2 + wave3) / 1.83;

            const baseR = spec.baseRadius * (1 + harmonic * turb);
            const naturalX = cx + cosT * baseR;
            const naturalY = cy + sinT * baseR;

            // Soft-jelly pointer indentation target (dents inward from outside, gently stretches from inside)
            let targetIndent = 0;
            if (ptr.active) {
              const dx = naturalX - ptr.x;
              const dy = naturalY - ptr.y;
              const dist = Math.hypot(dx, dy);
              const influenceRadius = 156;
              if (dist < influenceRadius) {
                const falloff = Math.pow(1 - dist / influenceRadius, 2);
                const ptrDistFromCenter = Math.hypot(ptr.x - cx, ptr.y - cy);
                const dentDir = ptrDistFromCenter >= baseR * 0.65 ? -1 : 0.65;
                targetIndent = dentDir * falloff * 58 * spec.indentScale;
              }
            }

            // Integrate damped spring for juicy elastic jelly rebound
            const accel = (targetIndent - indents[i]) * stiffness - vels[i] * damping;
            vels[i] += accel * rawDt;
            indents[i] += vels[i] * rawDt;

            const finalR = Math.max(spec.baseRadius * 0.36, baseR + indents[i]);
            pts.push({
              x: cx + cosT * finalR,
              y: cy + sinT * finalR,
            });
          }

          const d = buildClosedCatmullRomPath(pts);
          latestPathsRef.current[l] = d;
          const pathEl = pathRefs.current[l];
          if (pathEl) {
            pathEl.setAttribute('d', d);
          }

          // Update optional live vertex markers for the core sculptural layer
          if (l === 1) {
            for (let i = 0; i < MAX_VERTS; i++) {
              const dot = vertexDotRefs.current[i];
              if (!dot) continue;
              if (showDots && i < n) {
                dot.setAttribute('cx', pts[i].x.toFixed(1));
                dot.setAttribute('cy', pts[i].y.toFixed(1));
                dot.setAttribute('r', '3.5');
                dot.setAttribute('opacity', '0.92');
              } else {
                dot.setAttribute('opacity', '0');
              }
            }
          }
        }

        if (cursorRingRef.current) {
          cursorRingRef.current.setAttribute('cx', ptr.x.toFixed(1));
          cursorRingRef.current.setAttribute('cy', ptr.y.toFixed(1));
          cursorRingRef.current.setAttribute('r', ptr.active ? '44' : '0');
          cursorRingRef.current.setAttribute('opacity', ptr.active ? '0.65' : '0');
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const updatePointerFromEvent = (e: PointerEvent<HTMLDivElement>) => {
    const svg = svgRef.current;
    if (!svg) return;

    const ctm = svg.getScreenCTM();
    if (ctm) {
      const inv = ctm.inverse();
      const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(inv);
      pointerRef.current.x = pt.x;
      pointerRef.current.y = pt.y;
      pointerRef.current.active = true;
      return;
    }

    const rect = svg.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H) || 1;
    const offsetX = (rect.width - VIEW_W * scale) * 0.5;
    const offsetY = (rect.height - VIEW_H * scale) * 0.5;
    pointerRef.current.x = (e.clientX - rect.left - offsetX) / scale;
    pointerRef.current.y = (e.clientY - rect.top - offsetY) / scale;
    pointerRef.current.active = true;
  };

  const handleCopySvg = async () => {
    const palette = PALETTES[paletteId];
    const markup = buildStandaloneSvg(palette, latestPathsRef.current);
    const ok = await copyTextWithFallback(markup);
    if (ok) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    }
  };

  const activePalette = PALETTES[paletteId];

  return (
    <section ref={sectionRef} id="morphblob" className="morphblob-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 46 / Catmull-Rom 闭合样条液态矢量 · ORGANIC SVG BLOB
            </div>
            <h2 className="specimen-title">
              有机形变液态雕塑 <span className="serif-italic">Organic Blob</span>
            </h2>
          </div>
          <p className="specimen-desc">
            三层半透明闭合 Catmull-Rom 转三次贝塞尔样条叠加渲染：支持多谐波有机呼吸形变，指针靠近边缘时表面会像软果冻般凹陷回弹，并可一键导出当前帧的纯净 SVG 代码。
          </p>
        </div>

        <div className="morphblob-layout">
          <div
            className="morphblob-stage-card"
            onPointerMove={updatePointerFromEvent}
            onPointerDown={updatePointerFromEvent}
            onPointerLeave={() => {
              pointerRef.current.active = false;
            }}
          >
            <div className="morphblob-stage-top">
              <span className="morphblob-stage-chip">
                <Sparkles size={12} />
                CLOSED CATMULL-ROM SPLINE · 3 LAYERS
              </span>

              <button
                type="button"
                className={`morphblob-stage-toggle ${showVertices ? 'active' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setShowVertices((v) => !v);
                }}
              >
                <Eye size={12} />
                {showVertices ? '隐藏控制顶点' : '显示控制顶点'}
              </button>
            </div>

            <svg
              ref={svgRef}
              className="morphblob-svg"
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              preserveAspectRatio="xMidYMid meet"
              aria-label="有机呼吸形变 SVG 液态雕塑舞台"
            >
              <defs>
                <radialGradient id="morphblob-ambient-bg" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor={activePalette.ambientGlow} />
                  <stop offset="100%" stopColor="rgba(0, 0, 0, 0)" />
                </radialGradient>

                <linearGradient id="morphblob-grad-back" x1="12%" y1="10%" x2="88%" y2="90%">
                  <stop offset="0%" stopColor={activePalette.backStops[0]} stopOpacity="0.54" />
                  <stop offset="100%" stopColor={activePalette.backStops[1]} stopOpacity="0.34" />
                </linearGradient>

                <linearGradient id="morphblob-grad-core" x1="18%" y1="12%" x2="86%" y2="88%">
                  <stop offset="0%" stopColor={activePalette.coreStops[0]} stopOpacity="0.92" />
                  <stop offset="52%" stopColor={activePalette.coreStops[1]} stopOpacity="0.82" />
                  <stop offset="100%" stopColor={activePalette.coreStops[2]} stopOpacity="0.72" />
                </linearGradient>

                <radialGradient id="morphblob-grad-veil" cx="38%" cy="32%" r="66%">
                  <stop offset="0%" stopColor={activePalette.veilStops[0]} stopOpacity="0.72" />
                  <stop offset="100%" stopColor={activePalette.veilStops[1]} stopOpacity="0.14" />
                </radialGradient>

                <filter id="morphblob-soft-blur" x="-25%" y="-25%" width="150%" height="150%">
                  <feGaussianBlur stdDeviation="11" />
                </filter>
              </defs>

              {/* Soft ambient glow behind the sculpture */}
              <circle cx={CX} cy={CY} r="200" fill="url(#morphblob-ambient-bg)" />

              {/* Subtle architectural center reticle */}
              <g opacity="0.18" stroke="rgba(255,255,255,0.45)" strokeWidth="0.75">
                <line x1={CX - 18} y1={CY} x2={CX + 18} y2={CY} />
                <line x1={CX} y1={CY - 18} x2={CX} y2={CY + 18} />
                <circle cx={CX} cy={CY} r="175" fill="none" strokeDasharray="3 6" />
              </g>

              {/* Layer 0: Back translucent atmospheric blob */}
              <path
                ref={(el) => {
                  pathRefs.current[0] = el;
                }}
                fill="url(#morphblob-grad-back)"
                filter="url(#morphblob-soft-blur)"
              />

              {/* Layer 1: Primary sculptural spline */}
              <path
                ref={(el) => {
                  pathRefs.current[1] = el;
                }}
                fill="url(#morphblob-grad-core)"
                stroke={activePalette.rimStroke}
                strokeWidth="1.25"
              />

              {/* Layer 2: Front translucent specular highlight veil */}
              <path
                ref={(el) => {
                  pathRefs.current[2] = el;
                }}
                className="morphblob-layer-screen"
                fill="url(#morphblob-grad-veil)"
                stroke={activePalette.rimStroke}
                strokeWidth="0.9"
              />

              {/* Optional live spline control vertex indicators */}
              <g pointerEvents="none">
                {Array.from({ length: MAX_VERTS }).map((_, idx) => (
                  <circle
                    key={idx}
                    ref={(el) => {
                      vertexDotRefs.current[idx] = el;
                    }}
                    cx={CX}
                    cy={CY}
                    r="3.5"
                    fill="#ffffff"
                    stroke="#080a0e"
                    strokeWidth="1.2"
                    opacity="0"
                  />
                ))}
              </g>

              {/* Soft-jelly pointer force ring */}
              <circle
                ref={cursorRingRef}
                cx={CX}
                cy={CY}
                r="0"
                fill="none"
                stroke={activePalette.rimStroke}
                strokeWidth="1"
                strokeDasharray="4 4"
                opacity="0"
                pointerEvents="none"
              />
            </svg>

            <div className="morphblob-stage-hud">
              <span className="morphblob-stage-chip">
                <MousePointer2 size={12} />
                移动指针贴近雕塑边缘，体验果冻式软凹陷交互
              </span>
              <span className="morphblob-stage-chip">
                VERTICES {vertexCount} · TURB {Math.round(turbulence * 100)}% · {speed.toFixed(1)}x
              </span>
            </div>
          </div>

          <aside className="morphblob-panel" aria-label="液态雕塑参数面板">
            <div className="morphblob-panel-group">
              <div className="morphblob-panel-label">
                <span>材质色板 · PALETTE</span>
                <span>03 THEMES</span>
              </div>
              <div className="morphblob-themes" role="tablist" aria-label="液态雕塑配色主题">
                {(Object.keys(PALETTES) as BlobPaletteId[]).map((key) => {
                  const p = PALETTES[key];
                  return (
                    <button
                      key={p.id}
                      type="button"
                      role="tab"
                      aria-selected={paletteId === p.id}
                      className={`morphblob-theme-btn ${paletteId === p.id ? 'active' : ''}`}
                      onClick={() => setPaletteId(p.id)}
                    >
                      <span className="morphblob-theme-info">
                        <span className="morphblob-theme-name">{p.label}</span>
                        <span className="morphblob-theme-sub">{p.subtitle}</span>
                      </span>
                      <span
                        className="morphblob-swatch"
                        style={{ background: p.swatch }}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="morphblob-panel-group">
              <div className="morphblob-panel-label">
                <span>几何与谐波参数 · HARMONICS</span>
                <span>C1 BEZIER</span>
              </div>

              <div className="morphblob-sliders">
                <label className="morphblob-slider-box">
                  <div className="morphblob-slider-head">
                    <span>顶点数量</span>
                    <span className="morphblob-slider-val">{vertexCount} pts</span>
                  </div>
                  <input
                    type="range"
                    min={6}
                    max={14}
                    step={1}
                    value={vertexCount}
                    aria-label="顶点数量"
                    onChange={(e) => setVertexCount(Number(e.target.value))}
                  />
                </label>

                <label className="morphblob-slider-box">
                  <div className="morphblob-slider-head">
                    <span>有机扰动度</span>
                    <span className="morphblob-slider-val">{Math.round(turbulence * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.06}
                    max={0.42}
                    step={0.01}
                    value={turbulence}
                    aria-label="有机扰动度"
                    onChange={(e) => setTurbulence(Number(e.target.value))}
                  />
                </label>

                <label className="morphblob-slider-box">
                  <div className="morphblob-slider-head">
                    <span>呼吸速度</span>
                    <span className="morphblob-slider-val">{speed.toFixed(1)}x</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={2.4}
                    step={0.1}
                    value={speed}
                    aria-label="呼吸速度"
                    onChange={(e) => setSpeed(Number(e.target.value))}
                  />
                </label>
              </div>
            </div>

            <div className="morphblob-copy-wrap">
              <button
                type="button"
                className={`morphblob-copy-btn ${copied ? 'copied' : ''}`}
                onClick={handleCopySvg}
              >
                {copied ? <Check size={15} /> : <Copy size={15} />}
                {copied ? '已复制当前 SVG 代码' : '一键复制当前 SVG 代码'}
              </button>
              <p className="morphblob-copy-note">
                导出当前实时帧的三层渐变闭合贝塞尔矢量，支持 file:// 离线剪贴板降级
              </p>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
