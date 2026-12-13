import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { RotateCcw, Sun } from 'lucide-react';
import './PrecisionSliders.css';

// 28 crisp histogram distribution weights (0.14 .. 1.0)
const HISTOGRAM_WEIGHTS: readonly number[] = [
  0.18, 0.24, 0.31, 0.42, 0.56, 0.72, 0.85, 0.94, 1.0, 0.92,
  0.81, 0.68, 0.55, 0.49, 0.58, 0.73, 0.88, 0.96, 0.86, 0.71,
  0.58, 0.45, 0.37, 0.31, 0.26, 0.21, 0.17, 0.14,
];

const RULER_TICKS = Array.from({ length: 41 }, (_, i) => i - 20); // -2.0 EV .. +2.0 EV (step 0.1)
const RULER_TICK_SPACING = 14; // px per 0.1 EV

const STEP_STOPS: readonly string[] = ['0.5×', '1.0×', '1.5×', '2.0×', '4.0×', '8.0×'];

interface DialConfig {
  id: 'gain' | 'freq' | 'mix';
  label: string;
  en: string;
  defaultNorm: number;
  accent: string;
  format: (norm: number) => string;
}

const DIAL_CONFIGS: readonly DialConfig[] = [
  {
    id: 'gain',
    label: '增益',
    en: 'GAIN',
    defaultNorm: 0.65,
    accent: '#ff5b37',
    format: (n) => {
      const db = (n - 0.5) * 24;
      return `${db >= 0 ? '+' : ''}${db.toFixed(1)}dB`;
    },
  },
  {
    id: 'freq',
    label: '截止',
    en: 'FREQ',
    defaultNorm: 0.58,
    accent: '#38bdf8',
    format: (n) => {
      const hz = Math.round(20 * Math.pow(1000, n));
      return hz >= 1000 ? `${(hz / 1000).toFixed(1)}k` : `${hz}Hz`;
    },
  },
  {
    id: 'mix',
    label: '混合',
    en: 'MIX',
    defaultNorm: 0.64,
    accent: '#f59e0b',
    format: (n) => `${Math.round(n * 100)}%`,
  },
];

const DIAL_SEGMENTS = 21;

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function toHex(r: number, g: number, b: number): string {
  const part = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`.toUpperCase();
}

// Accurate Tanner Helland blackbody approximation for 1800K..10000K
function kelvinToHex(kelvin: number): string {
  const temp = clamp(kelvin, 1800, 10000) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }
  return toHex(r, g, b);
}

function hueToHex(deg: number): string {
  const h = ((deg % 360) + 360) % 360;
  const s = 0.88;
  const l = 0.56;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) {
    r = c;
    g = x;
  } else if (h < 120) {
    r = x;
    g = c;
  } else if (h < 180) {
    g = c;
    b = x;
  } else if (h < 240) {
    g = x;
    b = c;
  } else if (h < 300) {
    r = x;
    b = c;
  } else {
    r = c;
    b = x;
  }
  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

export function PrecisionSliders() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const inViewRef = useRef(true);

  // 01. Elastic Liquid Glass Slider
  const [elasticVal, setElasticVal] = useState(68);
  const [elasticDragging, setElasticDragging] = useState(false);
  const [elasticStretch, setElasticStretch] = useState({ side: 0, ratio: 0 }); // side: -1 left, +1 right
  const elasticTrackRef = useRef<HTMLDivElement | null>(null);

  // 02. Dual-Thumb Histogram Range
  const [rangeMin, setRangeMin] = useState(22);
  const [rangeMax, setRangeMax] = useState(76);
  const [activeThumb, setActiveThumb] = useState<'min' | 'max' | null>(null);
  const rangeTrackRef = useRef<HTMLDivElement | null>(null);

  // 03. Magnetic Precision Ruler Scrub (-2.0 .. +2.0 EV)
  const [rulerEv, setRulerEv] = useState(0.4);
  const [rulerDragging, setRulerDragging] = useState(false);
  const rulerValRef = useRef(0.4);
  const rulerVelRef = useRef(0);
  const rulerLastXRef = useRef(0);
  const rulerLastTimeRef = useRef(0);
  const rulerRafRef = useRef<number | null>(null);

  // 04. Optical Spectrum & Kelvin Slider
  const [opticalMode, setOpticalMode] = useState<'kelvin' | 'spectrum'>('kelvin');
  const [opticalNorm, setOpticalNorm] = useState(0.46);
  const [opticalDragging, setOpticalDragging] = useState(false);
  const opticalTrackRef = useRef<HTMLDivElement | null>(null);

  // 05. 3 Precision Rotary Dials
  const [dialNorms, setDialNorms] = useState<Record<DialConfig['id'], number>>({
    gain: 0.65,
    freq: 0.58,
    mix: 0.64,
  });
  const [draggingDial, setDraggingDial] = useState<DialConfig['id'] | null>(null);
  const dialDragOriginRef = useRef({ y: 0, startNorm: 0 });

  // 06. Velocity-Tilted Stepped Slider
  const [stepIdx, setStepIdx] = useState(2); // 1.5×
  const [stepDragging, setStepDragging] = useState(false);
  const [stepVisualPct, setStepVisualPct] = useState((2 / (STEP_STOPS.length - 1)) * 100);
  const [stepTilt, setStepTilt] = useState(0);
  const stepTrackRef = useRef<HTMLDivElement | null>(null);
  const stepTiltRef = useRef({ current: 0, target: 0 });
  const stepLastXRef = useRef(0);
  const stepLastTimeRef = useRef(0);
  const stepRafRef = useRef<number | null>(null);

  // Observe visibility to pause any inertia/tilt RAF loops offscreen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          inViewRef.current = entry.isIntersecting;
        }
      },
      { threshold: 0.05 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
    };
  }, []);

  // Cleanup all RAF handles on unmount
  useEffect(() => {
    return () => {
      if (rulerRafRef.current !== null) {
        window.cancelAnimationFrame(rulerRafRef.current);
      }
      if (stepRafRef.current !== null) {
        window.cancelAnimationFrame(stepRafRef.current);
      }
    };
  }, []);

  // Reset all 6 instruments cleanly
  const handleResetAll = () => {
    if (rulerRafRef.current !== null) {
      window.cancelAnimationFrame(rulerRafRef.current);
      rulerRafRef.current = null;
    }
    setElasticVal(68);
    setElasticStretch({ side: 0, ratio: 0 });
    setRangeMin(22);
    setRangeMax(76);
    rulerValRef.current = 0;
    rulerVelRef.current = 0;
    setRulerEv(0);
    setOpticalMode('kelvin');
    setOpticalNorm(0.46);
    setDialNorms({ gain: 0.65, freq: 0.58, mix: 0.64 });
    setStepIdx(2);
    setStepVisualPct((2 / (STEP_STOPS.length - 1)) * 100);
    stepTiltRef.current.target = 0;
  };

  /* ================================================================
     01. Elastic Liquid Glass Slider Handlers
     ================================================================ */
  const updateElasticFromClientX = (clientX: number) => {
    const track = elasticTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const raw = (clientX - rect.left) / Math.max(rect.width, 1);

    if (raw < 0) {
      const overPx = -raw * rect.width;
      const stretch = 0.085 * (1 - Math.exp(-overPx / 95));
      setElasticVal(0);
      setElasticStretch({ side: -1, ratio: stretch });
    } else if (raw > 1) {
      const overPx = (raw - 1) * rect.width;
      const stretch = 0.085 * (1 - Math.exp(-overPx / 95));
      setElasticVal(100);
      setElasticStretch({ side: 1, ratio: stretch });
    } else {
      setElasticVal(Math.round(raw * 100));
      setElasticStretch({ side: 0, ratio: 0 });
    }
  };

  const handleElasticDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setElasticDragging(true);
    updateElasticFromClientX(e.clientX);
  };

  const handleElasticMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!elasticDragging) return;
    updateElasticFromClientX(e.clientX);
  };

  const handleElasticUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setElasticDragging(false);
    setElasticStretch({ side: 0, ratio: 0 });
  };

  const elasticTransform =
    elasticStretch.ratio > 0.001
      ? `translate3d(${(elasticStretch.side * elasticStretch.ratio * 64).toFixed(2)}px, 0, 0) scaleX(${(1 + elasticStretch.ratio).toFixed(4)}) scaleY(${(1 - elasticStretch.ratio * 0.42).toFixed(4)})`
      : 'translate3d(0px, 0, 0) scaleX(1) scaleY(1)';
  const elasticOrigin =
    elasticStretch.side < 0 ? 'right center' : elasticStretch.side > 0 ? 'left center' : 'center center';

  /* ================================================================
     02. Dual-Thumb Histogram Range Handlers
     ================================================================ */
  const clientXToPct = (clientX: number): number => {
    const track = rangeTrackRef.current;
    if (!track) return 50;
    const rect = track.getBoundingClientRect();
    return clamp(((clientX - rect.left) / Math.max(rect.width, 1)) * 100, 0, 100);
  };

  const handleRangeTrackDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pct = clientXToPct(e.clientX);
    const distMin = Math.abs(pct - rangeMin);
    const distMax = Math.abs(pct - rangeMax);
    const picked: 'min' | 'max' = distMin <= distMax ? 'min' : 'max';
    e.currentTarget.setPointerCapture(e.pointerId);
    setActiveThumb(picked);
    if (picked === 'min') {
      setRangeMin(Math.round(Math.min(pct, rangeMax - 8)));
    } else {
      setRangeMax(Math.round(Math.max(pct, rangeMin + 8)));
    }
  };

  const handleRangeTrackMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!activeThumb) return;
    const pct = clientXToPct(e.clientX);
    if (activeThumb === 'min') {
      setRangeMin(Math.round(clamp(pct, 0, rangeMax - 8)));
    } else {
      setRangeMax(Math.round(clamp(pct, rangeMin + 8, 100)));
    }
  };

  const handleRangeTrackUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setActiveThumb(null);
  };

  let activeBarsCount = 0;
  for (let i = 0; i < HISTOGRAM_WEIGHTS.length; i += 1) {
    const barPct = ((i + 0.5) / HISTOGRAM_WEIGHTS.length) * 100;
    if (barPct >= rangeMin && barPct <= rangeMax) activeBarsCount += 1;
  }

  /* ================================================================
     03. Magnetic Precision Ruler Scrub Handlers
     ================================================================ */
  const startRulerInertia = () => {
    if (rulerRafRef.current !== null) {
      window.cancelAnimationFrame(rulerRafRef.current);
    }
    const tick = () => {
      if (!inViewRef.current) {
        rulerRafRef.current = null;
        return;
      }
      // Apply velocity & friction
      rulerValRef.current = clamp(rulerValRef.current + rulerVelRef.current, -2, 2);
      rulerVelRef.current *= 0.9;

      // Soft magnetic detent attraction toward nearest 0.1 EV when velocity slows
      const nearest = Math.round(rulerValRef.current * 10) / 10;
      const diff = nearest - rulerValRef.current;

      if (Math.abs(rulerVelRef.current) < 0.014) {
        rulerValRef.current += diff * 0.24;
      }

      setRulerEv(rulerValRef.current);

      if (Math.abs(rulerVelRef.current) < 0.0012 && Math.abs(diff) < 0.002) {
        rulerValRef.current = nearest;
        rulerVelRef.current = 0;
        setRulerEv(nearest);
        rulerRafRef.current = null;
        return;
      }
      rulerRafRef.current = window.requestAnimationFrame(tick);
    };
    rulerRafRef.current = window.requestAnimationFrame(tick);
  };

  const handleRulerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (rulerRafRef.current !== null) {
      window.cancelAnimationFrame(rulerRafRef.current);
      rulerRafRef.current = null;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setRulerDragging(true);
    rulerLastXRef.current = e.clientX;
    rulerLastTimeRef.current = performance.now();
    rulerVelRef.current = 0;
  };

  const handleRulerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!rulerDragging) return;
    const now = performance.now();
    const dx = e.clientX - rulerLastXRef.current;
    const dt = Math.max(now - rulerLastTimeRef.current, 8);
    rulerLastXRef.current = e.clientX;
    rulerLastTimeRef.current = now;

    // Dragging strip left increases EV (like iOS Camera dial)
    const deltaEv = (-dx / RULER_TICK_SPACING) * 0.1;
    rulerValRef.current = clamp(rulerValRef.current + deltaEv, -2, 2);
    rulerVelRef.current = (deltaEv / dt) * 16;
    setRulerEv(rulerValRef.current);
  };

  const handleRulerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setRulerDragging(false);
    startRulerInertia();
  };

  const resetRulerZero = () => {
    if (rulerRafRef.current !== null) {
      window.cancelAnimationFrame(rulerRafRef.current);
      rulerRafRef.current = null;
    }
    rulerValRef.current = 0;
    rulerVelRef.current = 0;
    setRulerEv(0);
  };

  const formattedEv = `${rulerEv > 0.04 ? '+' : ''}${Math.abs(rulerEv) < 0.04 ? '0.0' : rulerEv.toFixed(1)} EV`;

  /* ================================================================
     04. Optical Spectrum & Kelvin Slider Handlers
     ================================================================ */
  const updateOpticalFromX = (clientX: number) => {
    const track = opticalTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    setOpticalNorm(clamp((clientX - rect.left) / Math.max(rect.width, 1), 0, 1));
  };

  const handleOpticalDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setOpticalDragging(true);
    updateOpticalFromX(e.clientX);
  };

  const handleOpticalMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!opticalDragging) return;
    updateOpticalFromX(e.clientX);
  };

  const handleOpticalUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setOpticalDragging(false);
  };

  const kelvinVal = Math.round(1800 + opticalNorm * 8200);
  const hueVal = Math.round(opticalNorm * 360);
  const opticalHex = opticalMode === 'kelvin' ? kelvinToHex(kelvinVal) : hueToHex(hueVal);
  const opticalReadout = opticalMode === 'kelvin' ? `${kelvinVal}K` : `${hueVal}°`;

  /* ================================================================
     05. 3 Precision Rotary Dials Handlers
     ================================================================ */
  const handleDialDown = (
    id: DialConfig['id'],
    e: ReactPointerEvent<HTMLDivElement>,
  ) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingDial(id);
    dialDragOriginRef.current = { y: e.clientY, startNorm: dialNorms[id] };
  };

  const handleDialMove = (
    id: DialConfig['id'],
    e: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (draggingDial !== id) return;
    const dy = dialDragOriginRef.current.y - e.clientY; // Drag upward increases value
    const sensitivity = e.shiftKey ? 420 : 155;
    const next = clamp(dialDragOriginRef.current.startNorm + dy / sensitivity, 0, 1);
    setDialNorms((prev) => ({ ...prev, [id]: next }));
  };

  const handleDialUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setDraggingDial(null);
  };

  const handleDialDoubleClick = (cfg: DialConfig) => {
    setDialNorms((prev) => ({ ...prev, [cfg.id]: cfg.defaultNorm }));
  };

  /* ================================================================
     06. Velocity-Tilted Stepped Slider Handlers
     ================================================================ */
  const ensureStepTiltLoop = () => {
    if (stepRafRef.current !== null) return;
    const loop = () => {
      if (!inViewRef.current) {
        stepRafRef.current = null;
        return;
      }
      const st = stepTiltRef.current;
      // Smoothly converge current tilt toward target, and decay target back to 0
      st.current += (st.target - st.current) * 0.22;
      st.target *= 0.82;
      setStepTilt(st.current);

      if (Math.abs(st.current) < 0.08 && Math.abs(st.target) < 0.08) {
        st.current = 0;
        st.target = 0;
        setStepTilt(0);
        stepRafRef.current = null;
        return;
      }
      stepRafRef.current = window.requestAnimationFrame(loop);
    };
    stepRafRef.current = window.requestAnimationFrame(loop);
  };

  const updateStepFromX = (clientX: number) => {
    const track = stepTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const norm = clamp((clientX - rect.left) / Math.max(rect.width, 1), 0, 1);
    const maxIdx = STEP_STOPS.length - 1;
    const nearestIdx = Math.round(norm * maxIdx);
    setStepIdx(nearestIdx);
    setStepVisualPct(norm * 100);
  };

  const handleStepDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setStepDragging(true);
    stepLastXRef.current = e.clientX;
    stepLastTimeRef.current = performance.now();
    updateStepFromX(e.clientX);
  };

  const handleStepMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!stepDragging) return;
    const now = performance.now();
    const dx = e.clientX - stepLastXRef.current;
    const dt = Math.max(now - stepLastTimeRef.current, 8);
    stepLastXRef.current = e.clientX;
    stepLastTimeRef.current = now;

    const vx = (dx / dt) * 16; // px per frame
    stepTiltRef.current.target = clamp(vx * 0.85, -18, 18);
    ensureStepTiltLoop();
    updateStepFromX(e.clientX);
  };

  const handleStepUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setStepDragging(false);
    const snappedPct = (stepIdx / (STEP_STOPS.length - 1)) * 100;
    setStepVisualPct(snappedPct);
    stepTiltRef.current.target = 0;
    ensureStepTiltLoop();
  };

  const selectStepStop = (idx: number) => {
    const dir = idx > stepIdx ? 1 : idx < stepIdx ? -1 : 0;
    setStepIdx(idx);
    setStepVisualPct((idx / (STEP_STOPS.length - 1)) * 100);
    if (dir !== 0) {
      stepTiltRef.current.target = dir * 11;
      ensureStepTiltLoop();
    }
  };

  const activeStepLabel = STEP_STOPS[stepIdx] ?? STEP_STOPS[0];

  return (
    <section ref={sectionRef} id="precisionsliders" className="section-block pslid-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              前端 UI 设计 · TACTILE SLIDERS &amp; DIALS
            </div>
            <h2 className="specimen-title">
              精密触感滑块、刻度标尺与旋钮库{' '}
              <span className="serif-italic">Precision Sliders</span>
            </h2>
          </div>
          <p className="specimen-desc">
            六组覆盖 iOS 液态玻璃弹性过冲、直方图双端筛选、相机级磁吸惯性标尺、光学色温采样、
            工业金属旋钮与速度倾斜步进吸附的硬件级触控组件。
          </p>
        </div>

        {/* Studio Live Telemetry HUD */}
        <div className="pslid-hud" role="region" aria-label="精密滑块实时遥测">
          <div className="pslid-hud-chips">
            <span className="pslid-hud-chip">
              亮度 <strong>{elasticVal}%</strong>
            </span>
            <span className="pslid-hud-chip">
              区间 <strong>{rangeMin}–{rangeMax}%</strong>
            </span>
            <span className="pslid-hud-chip">
              曝光 <strong>{formattedEv}</strong>
            </span>
            <span className="pslid-hud-chip">
              色温 <strong>{opticalReadout}</strong>
            </span>
            <span className="pslid-hud-chip">
              倍速 <strong>{activeStepLabel}</strong>
            </span>
          </div>

          <div className="pslid-hud-right">
            <span className="pslid-hud-hint">拖拽过界触发橡皮筋弹性 · 双击旋钮归位</span>
            <button type="button" className="pslid-reset-btn" onClick={handleResetAll}>
              <RotateCcw size={12} />
              <span>全部复位</span>
            </button>
          </div>
        </div>

        {/* 2x3 Interactive Studio Grid */}
        <div className="pslid-grid">
          {/* 01. Elastic Liquid Glass Slider */}
          <article className="pslid-card">
            <div className="pslid-card-head">
              <div>
                <div className="pslid-card-eyebrow">01 / ELASTIC GLASS</div>
                <div className="pslid-card-title">iOS 液态玻璃弹性滑块</div>
              </div>
              <span className="pslid-readout">{elasticVal}%</span>
            </div>

            <div className="pslid-stage">
              <div className={`pslid-elastic-wrap${elasticDragging ? ' is-dragging' : ''}`}>
                <div className="pslid-elastic-backdrop" aria-hidden="true" />
                <div
                  className="pslid-elastic-pill"
                  style={{ left: `${clamp(elasticVal, 10, 90)}%` }}
                  aria-hidden="true"
                >
                  {elasticVal}%
                </div>
                <div
                  ref={elasticTrackRef}
                  role="slider"
                  tabIndex={0}
                  aria-label="液态玻璃弹性亮度滑块"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={elasticVal}
                  className={`pslid-elastic-track${elasticDragging ? ' is-dragging' : ''}`}
                  style={{
                    transform: elasticTransform,
                    transformOrigin: elasticOrigin,
                  }}
                  onPointerDown={handleElasticDown}
                  onPointerMove={handleElasticMove}
                  onPointerUp={handleElasticUp}
                  onPointerCancel={handleElasticUp}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') setElasticVal((v) => clamp(v + 5, 0, 100));
                    if (e.key === 'ArrowLeft') setElasticVal((v) => clamp(v - 5, 0, 100));
                  }}
                >
                  <div
                    className="pslid-elastic-fill"
                    style={{ width: `${Math.max(elasticVal, 4)}%` }}
                  >
                    <span className="pslid-elastic-edge-glint" aria-hidden="true" />
                  </div>
                  <span className="pslid-elastic-icon" aria-hidden="true">
                    <Sun size={15} strokeWidth={2.2} />
                  </span>
                </div>
              </div>
            </div>

            <div className="pslid-card-foot">
              <span>Rubber-Band Overscroll</span>
              <span>{elasticStretch.ratio > 0.004 ? '弹性过冲激活' : '拖出两端试试'}</span>
            </div>
          </article>

          {/* 02. Dual-Thumb Histogram Range */}
          <article className="pslid-card">
            <div className="pslid-card-head">
              <div>
                <div className="pslid-card-eyebrow">02 / HISTOGRAM RANGE</div>
                <div className="pslid-card-title">直方图双端区间滑块</div>
              </div>
              <span className="pslid-readout">
                {rangeMin}% – {rangeMax}%
              </span>
            </div>

            <div className="pslid-stage">
              <div className="pslid-hist-wrap">
                <div className="pslid-hist-bars" aria-hidden="true">
                  {HISTOGRAM_WEIGHTS.map((w, idx) => {
                    const barPct = ((idx + 0.5) / HISTOGRAM_WEIGHTS.length) * 100;
                    const inRange = barPct >= rangeMin && barPct <= rangeMax;
                    return (
                      <div
                        key={idx}
                        className={`pslid-hist-bar${inRange ? ' in-range' : ''}`}
                        style={{ height: `${Math.round(w * 100)}%` }}
                      />
                    );
                  })}
                </div>

                <div
                  ref={rangeTrackRef}
                  className="pslid-range-track"
                  onPointerDown={handleRangeTrackDown}
                  onPointerMove={handleRangeTrackMove}
                  onPointerUp={handleRangeTrackUp}
                  onPointerCancel={handleRangeTrackUp}
                >
                  <div className="pslid-range-rail">
                    <div
                      className="pslid-range-active"
                      style={{ left: `${rangeMin}%`, right: `${100 - rangeMax}%` }}
                    />
                  </div>
                  <div
                    role="slider"
                    tabIndex={0}
                    aria-label="区间下限"
                    aria-valuemin={0}
                    aria-valuemax={rangeMax - 8}
                    aria-valuenow={rangeMin}
                    className={`pslid-range-thumb${activeThumb === 'min' ? ' is-active' : ''}`}
                    style={{ left: `${rangeMin}%` }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight') setRangeMin((v) => clamp(v + 2, 0, rangeMax - 8));
                      if (e.key === 'ArrowLeft') setRangeMin((v) => clamp(v - 2, 0, rangeMax - 8));
                    }}
                  />
                  <div
                    role="slider"
                    tabIndex={0}
                    aria-label="区间上限"
                    aria-valuemin={rangeMin + 8}
                    aria-valuemax={100}
                    aria-valuenow={rangeMax}
                    className={`pslid-range-thumb${activeThumb === 'max' ? ' is-active' : ''}`}
                    style={{ left: `${rangeMax}%` }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowRight') setRangeMax((v) => clamp(v + 2, rangeMin + 8, 100));
                      if (e.key === 'ArrowLeft') setRangeMax((v) => clamp(v - 2, rangeMin + 8, 100));
                    }}
                  />
                </div>

                <div className="pslid-hist-meta">
                  <span>样本命中 {activeBarsCount}/28 柱</span>
                  <span>跨度 {rangeMax - rangeMin}%</span>
                </div>
              </div>
            </div>

            <div className="pslid-card-foot">
              <span>28-Bin Live Filter</span>
              <span>Min Gap 8%</span>
            </div>
          </article>

          {/* 03. Magnetic Precision Ruler Scrub */}
          <article className="pslid-card">
            <div className="pslid-card-head">
              <div>
                <div className="pslid-card-eyebrow">03 / MAGNETIC RULER</div>
                <div className="pslid-card-title">相机级精密磁吸刻度尺</div>
              </div>
              <button
                type="button"
                className="pslid-readout pslid-readout-btn"
                onClick={resetRulerZero}
                title="点击归零 0.0 EV"
              >
                {formattedEv}
              </button>
            </div>

            <div className="pslid-stage">
              <div className="pslid-ruler-wrap">
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label="相机曝光补偿精密刻度尺"
                  aria-valuemin={-2}
                  aria-valuemax={2}
                  aria-valuenow={Number(rulerEv.toFixed(1))}
                  className={`pslid-ruler-viewport${rulerDragging ? ' is-dragging' : ''}`}
                  onPointerDown={handleRulerDown}
                  onPointerMove={handleRulerMove}
                  onPointerUp={handleRulerUp}
                  onPointerCancel={handleRulerUp}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') {
                      rulerValRef.current = clamp(Math.round((rulerValRef.current + 0.1) * 10) / 10, -2, 2);
                      setRulerEv(rulerValRef.current);
                    }
                    if (e.key === 'ArrowLeft') {
                      rulerValRef.current = clamp(Math.round((rulerValRef.current - 0.1) * 10) / 10, -2, 2);
                      setRulerEv(rulerValRef.current);
                    }
                  }}
                >
                  <div className="pslid-ruler-needle" aria-hidden="true" />
                  <div className="pslid-ruler-mask" aria-hidden="true">
                    <div
                      className="pslid-ruler-strip"
                      style={{
                        transform: `translate3d(${(-rulerEv * 10 * RULER_TICK_SPACING).toFixed(2)}px, 0, 0)`,
                      }}
                    >
                      {RULER_TICKS.map((step) => {
                        const isMajor = step % 10 === 0;
                        const isMid = !isMajor && step % 5 === 0;
                        const isZero = step === 0;
                        const evNum = step / 10;
                        return (
                          <div
                            key={step}
                            className={`pslid-ruler-tick${isMajor ? ' is-major' : isMid ? ' is-mid' : ''}${isZero ? ' is-zero' : ''}`}
                            style={{ left: `${step * RULER_TICK_SPACING}px` }}
                          >
                            {isMajor && (
                              <span className="pslid-ruler-tick-num">
                                {evNum > 0 ? `+${evNum}` : evNum}
                              </span>
                            )}
                            <span className="pslid-ruler-tick-line" />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
                <div className="pslid-ruler-scale-hint">
                  <span>-2.0 EV</span>
                  <span>左右拨动可惯性滑行</span>
                  <span>+2.0 EV</span>
                </div>
              </div>
            </div>

            <div className="pslid-card-foot">
              <span>Inertia + 0.1 EV Detent</span>
              <span>点击读数归零</span>
            </div>
          </article>

          {/* 04. Optical Spectrum & Kelvin Glass Slider */}
          <article className="pslid-card">
            <div className="pslid-card-head">
              <div>
                <div className="pslid-card-eyebrow">04 / OPTICAL SPECTRUM</div>
                <div className="pslid-card-title">光学色温与色相玻璃滑条</div>
              </div>
              <span className="pslid-readout">{opticalReadout}</span>
            </div>

            <div className="pslid-stage">
              <div className="pslid-opt-wrap">
                <div className="pslid-opt-top">
                  <div className="pslid-mini-tabs" role="tablist" aria-label="光学模式切换">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={opticalMode === 'kelvin'}
                      className={`pslid-mini-tab${opticalMode === 'kelvin' ? ' active' : ''}`}
                      onClick={() => setOpticalMode('kelvin')}
                    >
                      色温 K
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={opticalMode === 'spectrum'}
                      className={`pslid-mini-tab${opticalMode === 'spectrum' ? ' active' : ''}`}
                      onClick={() => setOpticalMode('spectrum')}
                    >
                      光谱 HUE
                    </button>
                  </div>

                  <span className="pslid-color-swatch">
                    <span
                      className="pslid-color-dot"
                      style={{ backgroundColor: opticalHex, color: opticalHex }}
                    />
                    <span>{opticalHex}</span>
                  </span>
                </div>

                <div
                  ref={opticalTrackRef}
                  role="slider"
                  tabIndex={0}
                  aria-label={opticalMode === 'kelvin' ? '光学色温滑条' : '全光谱色相滑条'}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(opticalNorm * 100)}
                  className="pslid-opt-track"
                  data-mode={opticalMode}
                  onPointerDown={handleOpticalDown}
                  onPointerMove={handleOpticalMove}
                  onPointerUp={handleOpticalUp}
                  onPointerCancel={handleOpticalUp}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') setOpticalNorm((v) => clamp(v + 0.04, 0, 1));
                    if (e.key === 'ArrowLeft') setOpticalNorm((v) => clamp(v - 0.04, 0, 1));
                  }}
                >
                  <div
                    className={`pslid-opt-lens${opticalDragging ? ' is-dragging' : ''}`}
                    style={{ left: `${opticalNorm * 100}%` }}
                  >
                    <div
                      className="pslid-opt-lens-core"
                      style={{ backgroundColor: opticalHex }}
                    />
                  </div>
                </div>

                <div className="pslid-opt-scale">
                  {opticalMode === 'kelvin' ? (
                    <>
                      <span>1800K 烛光</span>
                      <span>5500K 日光</span>
                      <span>10000K 冰蓝</span>
                    </>
                  ) : (
                    <>
                      <span>0° 红</span>
                      <span>180° 青</span>
                      <span>360° 绯红</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="pslid-card-foot">
              <span>Glass Lens Magnifier</span>
              <span>Planckian RGB</span>
            </div>
          </article>

          {/* 05. 3 Precision Rotary Dials */}
          <article className="pslid-card">
            <div className="pslid-card-head">
              <div>
                <div className="pslid-card-eyebrow">05 / ROTARY DIALS</div>
                <div className="pslid-card-title">工业精密旋钮组</div>
              </div>
              <span className="pslid-readout">
                {draggingDial ? `调节 ${draggingDial.toUpperCase()}` : '垂直拖拽'}
              </span>
            </div>

            <div className="pslid-stage">
              <div className="pslid-dials-row">
                {DIAL_CONFIGS.map((cfg) => {
                  const norm = dialNorms[cfg.id];
                  const deg = -135 + norm * 270;
                  const activeSegs = Math.round(norm * DIAL_SEGMENTS);
                  return (
                    <div key={cfg.id} className="pslid-dial-unit">
                      <div
                        role="slider"
                        tabIndex={0}
                        aria-label={`${cfg.label} ${cfg.en} 旋钮`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(norm * 100)}
                        className={`pslid-dial-control${draggingDial === cfg.id ? ' is-dragging' : ''}`}
                        onPointerDown={(e) => handleDialDown(cfg.id, e)}
                        onPointerMove={(e) => handleDialMove(cfg.id, e)}
                        onPointerUp={handleDialUp}
                        onPointerCancel={handleDialUp}
                        onDoubleClick={() => handleDialDoubleClick(cfg)}
                        onKeyDown={(e) => {
                          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
                            setDialNorms((p) => ({ ...p, [cfg.id]: clamp(p[cfg.id] + 0.04, 0, 1) }));
                          }
                          if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
                            setDialNorms((p) => ({ ...p, [cfg.id]: clamp(p[cfg.id] - 0.04, 0, 1) }));
                          }
                        }}
                      >
                        <svg className="pslid-dial-svg" viewBox="0 0 80 80" aria-hidden="true">
                          {Array.from({ length: DIAL_SEGMENTS }, (_, idx) => {
                            const segDeg = -135 + (idx / (DIAL_SEGMENTS - 1)) * 270;
                            const rad = ((segDeg - 90) * Math.PI) / 180;
                            const x1 = 40 + Math.cos(rad) * 31;
                            const y1 = 40 + Math.sin(rad) * 31;
                            const x2 = 40 + Math.cos(rad) * 36;
                            const y2 = 40 + Math.sin(rad) * 36;
                            const lit = idx < activeSegs;
                            return (
                              <line
                                key={idx}
                                x1={x1.toFixed(2)}
                                y1={y1.toFixed(2)}
                                x2={x2.toFixed(2)}
                                y2={y2.toFixed(2)}
                                stroke={lit ? cfg.accent : 'rgba(255,255,255,0.14)'}
                                strokeWidth={lit ? '2.1' : '1.5'}
                                strokeLinecap="round"
                              />
                            );
                          })}
                        </svg>

                        <div
                          className="pslid-dial-knob"
                          style={{ transform: `rotate(${deg.toFixed(1)}deg)` }}
                        >
                          <span
                            className="pslid-dial-notch"
                            style={{
                              backgroundColor: cfg.accent,
                              boxShadow: `0 0 8px ${cfg.accent}`,
                            }}
                          />
                        </div>
                      </div>
                      <span className="pslid-dial-val">{cfg.format(norm)}</span>
                      <span className="pslid-dial-name">
                        {cfg.label} {cfg.en}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pslid-card-foot">
              <span>270° Segmented Arc</span>
              <span>Shift 微调 · 双击复位</span>
            </div>
          </article>

          {/* 06. Velocity-Tilted Stepped Slider */}
          <article className="pslid-card">
            <div className="pslid-card-head">
              <div>
                <div className="pslid-card-eyebrow">06 / VELOCITY STEPPED</div>
                <div className="pslid-card-title">速度倾斜步进吸附滑块</div>
              </div>
              <span className="pslid-readout">{activeStepLabel}</span>
            </div>

            <div className="pslid-stage">
              <div className="pslid-step-wrap">
                <div
                  className="pslid-step-tooltip"
                  style={{
                    left: `${clamp(stepVisualPct, 8, 92)}%`,
                    transform: `translateX(-50%) rotate(${stepTilt.toFixed(2)}deg)`,
                  }}
                  aria-hidden="true"
                >
                  {activeStepLabel}
                </div>

                <div
                  ref={stepTrackRef}
                  role="slider"
                  tabIndex={0}
                  aria-label="播放速率步进吸附滑块"
                  aria-valuemin={0}
                  aria-valuemax={STEP_STOPS.length - 1}
                  aria-valuenow={stepIdx}
                  aria-valuetext={activeStepLabel}
                  className={`pslid-step-track${stepDragging ? ' is-dragging' : ''}`}
                  onPointerDown={handleStepDown}
                  onPointerMove={handleStepMove}
                  onPointerUp={handleStepUp}
                  onPointerCancel={handleStepUp}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowRight') selectStepStop(clamp(stepIdx + 1, 0, STEP_STOPS.length - 1));
                    if (e.key === 'ArrowLeft') selectStepStop(clamp(stepIdx - 1, 0, STEP_STOPS.length - 1));
                  }}
                >
                  <div className="pslid-step-rail">
                    <div
                      className="pslid-step-fill"
                      style={{ width: `${stepVisualPct}%` }}
                    />
                    {STEP_STOPS.map((_, idx) => {
                      const pct = (idx / (STEP_STOPS.length - 1)) * 100;
                      return (
                        <span
                          key={idx}
                          className={`pslid-step-dot${idx <= stepIdx ? ' is-passed' : ''}`}
                          style={{ left: `${pct}%` }}
                        />
                      );
                    })}
                  </div>
                  <div
                    className="pslid-step-thumb"
                    style={{ left: `${stepVisualPct}%` }}
                  />
                </div>

                <div className="pslid-step-labels">
                  {STEP_STOPS.map((stop, idx) => (
                    <button
                      key={stop}
                      type="button"
                      className={`pslid-step-stop-btn${idx === stepIdx ? ' active' : ''}`}
                      onClick={() => selectStepStop(idx)}
                    >
                      {stop}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pslid-card-foot">
              <span>Drag Velocity Tilt ±18°</span>
              <span>6 Discrete Detents</span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
