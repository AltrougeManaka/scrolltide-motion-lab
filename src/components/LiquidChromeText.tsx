import { useEffect, useId, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Sparkles, Type } from 'lucide-react';
import './LiquidChromeText.css';

type ChromeMode = 'mercury' | 'molten' | 'prism' | 'paper';

interface ModeMeta {
  id: ChromeMode;
  label: string;
  en: string;
  dot: string;
  isLight?: boolean;
  stops: Array<{ offset: string; color: string }>;
  strokeColor: string;
  specularColor: string;
}

const PRESETS = ['LIQUID', 'CHROME', '液态光影', 'AURORA'] as const;

const MODES: ModeMeta[] = [
  {
    id: 'mercury',
    label: '液态水银',
    en: 'MERCURY',
    dot: '#d4dce8',
    stops: [
      { offset: '0%', color: '#454e5d' },
      { offset: '18%', color: '#f4f7fb' },
      { offset: '36%', color: '#6b778a' },
      { offset: '52%', color: '#ffffff' },
      { offset: '68%', color: '#2b323e' },
      { offset: '84%', color: '#d7e3f4' },
      { offset: '100%', color: '#5c6678' },
    ],
    strokeColor: 'rgba(255, 255, 255, 0.42)',
    specularColor: '#e0f2fe',
  },
  {
    id: 'molten',
    label: '熔岩赤金',
    en: 'MOLTEN GOLD',
    dot: '#ff6b3d',
    stops: [
      { offset: '0%', color: '#4c180c' },
      { offset: '20%', color: '#ff5b37' },
      { offset: '42%', color: '#fff3d6' },
      { offset: '56%', color: '#f59e0b' },
      { offset: '74%', color: '#7c2d12' },
      { offset: '89%', color: '#fde68a' },
      { offset: '100%', color: '#b45309' },
    ],
    strokeColor: 'rgba(253, 230, 138, 0.5)',
    specularColor: '#fef3c7',
  },
  {
    id: 'prism',
    label: '光学棱镜',
    en: 'PRISM FILM',
    dot: '#38bdf8',
    stops: [
      { offset: '0%', color: '#0f293a' },
      { offset: '20%', color: '#38bdf8' },
      { offset: '38%', color: '#f8fafc' },
      { offset: '55%', color: '#10b981' },
      { offset: '72%', color: '#f59e0b' },
      { offset: '86%', color: '#ff5b37' },
      { offset: '100%', color: '#7dd3fc' },
    ],
    strokeColor: 'rgba(240, 249, 255, 0.48)',
    specularColor: '#cffafe',
  },
  {
    id: 'paper',
    label: '瑞士纸雕',
    en: 'SWISS EMBOSS',
    dot: '#d9d2c5',
    isLight: true,
    stops: [
      { offset: '0%', color: '#fdfbf7' },
      { offset: '32%', color: '#eeeae2' },
      { offset: '52%', color: '#ffffff' },
      { offset: '78%', color: '#e4dfd4' },
      { offset: '100%', color: '#f7f4ed' },
    ],
    strokeColor: 'rgba(255, 255, 255, 0.92)',
    specularColor: '#ffffff',
  },
];

export function LiquidChromeText() {
  const uid = useId().replace(/:/g, '');
  const filterId = `lct-filter-${uid}`;
  const gradId = `lct-grad-${uid}`;
  const sheenId = `lct-sheen-${uid}`;

  const sectionRef = useRef<HTMLElement>(null);
  const turbRef = useRef<SVGFETurbulenceElement>(null);
  const dispRef = useRef<SVGFEDisplacementMapElement>(null);
  const sheenGradRef = useRef<SVGRadialGradientElement>(null);

  const [text, setText] = useState<string>('LIQUID');
  const [mode, setMode] = useState<ChromeMode>('mercury');
  const [distortion, setDistortion] = useState<number>(16);
  const [flowSpeed, setFlowSpeed] = useState<number>(1.0);
  const [playing, setPlaying] = useState<boolean>(true);
  const [tilt, setTilt] = useState<{ rx: number; ry: number; px: number; py: number }>({
    rx: 0,
    ry: 0,
    px: 50,
    py: 45,
  });

  const inViewRef = useRef<boolean>(true);
  const targetPtrRef = useRef<{ px: number; py: number; active: boolean }>({
    px: 50,
    py: 45,
    active: false,
  });
  const smoothPtrRef = useRef<{ px: number; py: number }>({ px: 50, py: 45 });
  const paramsRef = useRef({ distortion, flowSpeed, playing, mode });
  paramsRef.current = { distortion, flowSpeed, playing, mode };

  const activeMode = MODES.find((m) => m.id === mode) ?? MODES[0];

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
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    let rafId = 0;
    let phase = 0;
    let last = performance.now();

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!inViewRef.current) return;

      const { distortion: dist, flowSpeed: spd, playing: run, mode: m } = paramsRef.current;
      if (run) {
        phase += dt * spd;
      }

      // Smooth pointer interpolation
      const tgt = targetPtrRef.current;
      const cur = smoothPtrRef.current;
      const autoX = 50 + Math.cos(phase * 0.85) * 26;
      const autoY = 48 + Math.sin(phase * 0.65) * 18;
      const goalX = tgt.active ? tgt.px : autoX;
      const goalY = tgt.active ? tgt.py : autoY;
      cur.px += (goalX - cur.px) * 0.09;
      cur.py += (goalY - cur.py) * 0.09;

      if (turbRef.current) {
        const bfX = 0.011 + Math.sin(phase * 0.9) * 0.0045 + (cur.px - 50) * 0.00005;
        const bfY = 0.022 + Math.cos(phase * 1.15) * 0.0065 + (cur.py - 50) * 0.00006;
        turbRef.current.setAttribute(
          'baseFrequency',
          `${Math.max(0.004, bfX).toFixed(4)} ${Math.max(0.006, bfY).toFixed(4)}`
        );
      }

      if (dispRef.current) {
        // Swiss paper mode stays crisp with subtle organic relief
        const scaleVal = m === 'paper' ? dist * 0.22 : dist * (0.85 + Math.sin(phase * 1.4) * 0.15);
        dispRef.current.setAttribute('scale', scaleVal.toFixed(2));
      }

      if (sheenGradRef.current) {
        sheenGradRef.current.setAttribute('cx', `${cur.px.toFixed(1)}%`);
        sheenGradRef.current.setAttribute('cy', `${cur.py.toFixed(1)}%`);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const px = nx * 100;
    const py = ny * 100;
    targetPtrRef.current = { px, py, active: true };
    setTilt({
      rx: Number(((0.5 - ny) * 14).toFixed(1)),
      ry: Number(((nx - 0.5) * 18).toFixed(1)),
      px: Math.round(px),
      py: Math.round(py),
    });
  };

  const handlePointerLeave = () => {
    targetPtrRef.current.active = false;
    setTilt({ rx: 0, ry: 0, px: 50, py: 45 });
  };

  const displayText = text.trim() || 'LIQUID';
  const charCount = Array.from(displayText).length;
  const computedFontSize = Math.max(66, Math.min(182, Math.floor(820 / Math.max(charCount, 3.6))));

  return (
    <section ref={sectionRef} id="chrometext" className="section-block lct-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 52 / 76 · 文字特效 · LIQUID CHROME TYPE</div>
            <h2 className="specimen-title">
              液态金属与流光扫描文字台 <span className="serif-italic">Liquid Chrome</span>
            </h2>
          </div>
          <p className="specimen-desc">
            基于 SVG 湍流置换滤镜与多段金属反射渐变，结合指针追踪高光扫射与 3D 视差倾角，呈现液态水银、熔岩赤金及瑞士纸雕四种材质态。
          </p>
        </div>

        <div className="lct-toolbar">
          <div className="lct-input-group">
            <label className="lct-input-wrap" aria-label="自定义液态文字">
              <Type size={14} className="lct-input-icon" />
              <input
                type="text"
                value={text}
                maxLength={12}
                onChange={(e) => setText(e.target.value)}
                placeholder="输入金属文字..."
                className="lct-text-input"
              />
            </label>
            <div className="lct-presets">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`lct-preset-btn ${text === preset ? 'active' : ''}`}
                  onClick={() => setText(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="lct-mode-row">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`lct-mode-btn ${mode === m.id ? 'active' : ''}`}
                onClick={() => setMode(m.id)}
              >
                <span className="lct-mode-dot" style={{ backgroundColor: m.dot }} />
                <span>{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div
          className={`lct-stage lct-theme-${mode}`}
          onPointerMove={handlePointerMove}
          onPointerLeave={handlePointerLeave}
          style={
            {
              '--lct-px': `${tilt.px}%`,
              '--lct-py': `${tilt.py}%`,
            } as React.CSSProperties
          }
        >
          <div className="lct-ambient-sheen" aria-hidden="true" />
          <div className="lct-grid-overlay" aria-hidden="true" />

          <div className="lct-hud-top">
            <div className="lct-hud-chip mono">
              <Sparkles size={12} />
              <span>
                {activeMode.label} · {activeMode.en}
              </span>
            </div>
            <div className="lct-hud-chip mono">
              <span>
                倾角 X {tilt.rx.toFixed(1)}° / Y {tilt.ry.toFixed(1)}°
              </span>
            </div>
            <div className="lct-hud-chip mono">
              <span>
                反射焦点 {tilt.px}%, {tilt.py}%
              </span>
            </div>
          </div>

          <div
            className="lct-tilt-plane"
            style={{
              transform: `perspective(1100px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            }}
          >
            <svg
              className="lct-svg"
              viewBox="0 0 1000 360"
              preserveAspectRatio="xMidYMid meet"
              role="img"
              aria-label={`液态金属文字：${displayText}`}
            >
              <defs>
                <filter id={filterId} x="-15%" y="-20%" width="130%" height="140%">
                  <feTurbulence
                    ref={turbRef}
                    type="fractalNoise"
                    baseFrequency="0.012 0.024"
                    numOctaves={3}
                    seed={14}
                    result="noise"
                  />
                  <feDisplacementMap
                    ref={dispRef}
                    in="SourceGraphic"
                    in2="noise"
                    scale={mode === 'paper' ? distortion * 0.22 : distortion}
                    xChannelSelector="R"
                    yChannelSelector="G"
                  />
                </filter>

                <linearGradient
                  id={gradId}
                  x1={`${Math.max(0, tilt.px - 45)}%`}
                  y1="0%"
                  x2={`${Math.min(100, tilt.px + 45)}%`}
                  y2="100%"
                >
                  {activeMode.stops.map((s) => (
                    <stop key={s.offset} offset={s.offset} stopColor={s.color} />
                  ))}
                </linearGradient>

                <radialGradient id={sheenId} ref={sheenGradRef} cx="50%" cy="45%" r="42%">
                  <stop offset="0%" stopColor={activeMode.specularColor} stopOpacity="0.92" />
                  <stop offset="45%" stopColor={activeMode.specularColor} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={activeMode.specularColor} stopOpacity="0" />
                </radialGradient>
              </defs>

              {/* Soft shadow / emboss depth layer */}
              <text
                x="500"
                y="196"
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={computedFontSize}
                className="lct-svg-text lct-svg-shadow"
                filter={`url(#${filterId})`}
              >
                {displayText}
              </text>

              {/* Main metallic gradient body */}
              <text
                x="500"
                y="188"
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={computedFontSize}
                fill={`url(#${gradId})`}
                stroke={activeMode.strokeColor}
                strokeWidth={mode === 'paper' ? 1.5 : 1.2}
                className="lct-svg-text"
                filter={`url(#${filterId})`}
              >
                {displayText}
              </text>

              {/* Pointer-tracked specular reflection pass */}
              <text
                x="500"
                y="188"
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={computedFontSize}
                fill={`url(#${sheenId})`}
                className="lct-svg-text lct-svg-sheen"
                filter={`url(#${filterId})`}
              >
                {displayText}
              </text>
            </svg>
          </div>

          <div className="lct-hud-bottom mono">
            <span>移动指针控制镜面扫光与空间倾角</span>
            <span>SVG feTurbulence + feDisplacementMap</span>
          </div>
        </div>

        <div className="lct-controls">
          <label className="lct-slider-item">
            <div className="lct-slider-head">
              <span>液态畸变幅度</span>
              <span className="mono">{distortion} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={42}
              step={1}
              value={distortion}
              onChange={(e) => setDistortion(Number(e.target.value))}
            />
          </label>

          <label className="lct-slider-item">
            <div className="lct-slider-head">
              <span>流体波动速率</span>
              <span className="mono">{flowSpeed.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.2}
              max={3.0}
              step={0.1}
              value={flowSpeed}
              onChange={(e) => setFlowSpeed(Number(e.target.value))}
            />
          </label>

          <div className="lct-action-group">
            <button
              type="button"
              className="lct-action-btn"
              onClick={() => setPlaying((p) => !p)}
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
              <span>{playing ? '暂停流动' : '继续流动'}</span>
            </button>
            <button
              type="button"
              className="lct-action-btn"
              onClick={() => {
                setDistortion(16);
                setFlowSpeed(1.0);
                setPlaying(true);
                setMode('mercury');
              }}
            >
              <RotateCcw size={14} />
              <span>默认参数</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
