import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Play, Zap } from 'lucide-react';
import './SpringStudio.css';

interface SpringPreset {
  name: string;
  stiffness: number;
  damping: number;
  mass: number;
}

const SPRING_PRESETS: SpringPreset[] = [
  { name: '利落交互 · Snappy', stiffness: 320, damping: 26, mass: 1.0 },
  { name: '灵动岛 · Dynamic Island', stiffness: 180, damping: 14, mass: 1.0 },
  { name: '电影厚重 · Heavy Cinema', stiffness: 95, damping: 16, mass: 1.8 },
  { name: '果冻回弹 · Playful Jelly', stiffness: 240, damping: 8, mass: 0.9 },
];

export function SpringStudio() {
  const [stiffness, setStiffness] = useState(210);
  const [damping, setDamping] = useState(14);
  const [mass, setMass] = useState(1.0);
  const [copied, setCopied] = useState(false);

  const arenaRef = useRef<HTMLDivElement>(null);
  const puckRef = useRef<HTMLDivElement>(null);
  const tetherLineRef = useRef<SVGLineElement>(null);
  const oscCanvasRef = useRef<HTMLCanvasElement>(null);

  // Race track runner refs
  const raceRefs = useRef<(HTMLDivElement | null)[]>([]);
  const raceStateRef = useRef({ running: false, startTime: 0, springX: 0, springV: 0, dir: 1 });

  const paramsRef = useRef({ stiffness, damping, mass });
  paramsRef.current = { stiffness, damping, mass };

  const physRef = useRef({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    dragging: false,
    lastClientX: 0,
    lastClientY: 0,
    lastT: 0,
    history: new Array<number>(180).fill(0),
  });

  const fireImpulse = () => {
    const p = physRef.current;
    p.x = -135;
    p.y = -42;
    p.vx = 920;
    p.vy = 260;
  };

  const triggerRace = () => {
    const rs = raceStateRef.current;
    rs.dir = rs.dir === 1 ? 0 : 1;
    rs.running = true;
    rs.startTime = performance.now();
    rs.springV = 0;
  };

  useEffect(() => {
    const canvas = oscCanvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;

    let oscW = 400;
    let oscH = 196;
    const resizeOsc = () => {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      oscW = Math.max(1, rect.width);
      oscH = Math.max(1, rect.height);
      canvas.width = Math.floor(oscW * dpr);
      canvas.height = Math.floor(oscH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeOsc();
    const ro = canvas ? new ResizeObserver(resizeOsc) : null;
    if (canvas && ro) ro.observe(canvas);

    let lastNow = performance.now();
    let rafId = 0;

    // Cubic bezier evaluator for curve race
    const easeIn = (t: number) => t * t * t;
    const emilEaseOut = (t: number) => 1 - Math.pow(1 - t, 4.2);

    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - lastNow) / 1000);
      lastNow = now;

      const { stiffness: k, damping: c, mass: m } = paramsRef.current;
      const p = physRef.current;

      // Integrate 2D Hooke's law spring (substepped for stability at high stiffness)
      if (!p.dragging) {
        const subSteps = 3;
        const h = dt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          const ax = (-k * p.x - c * p.vx) / m;
          const ay = (-k * p.y - c * p.vy) / m;
          p.vx += ax * h;
          p.vy += ay * h;
          p.x += p.vx * h;
          p.y += p.vy * h;
        }
      }

      if (puckRef.current) {
        puckRef.current.style.transform = `translate3d(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px, 0)`;
      }

      if (tetherLineRef.current && arenaRef.current) {
        const cx = arenaRef.current.clientWidth / 2;
        const cy = arenaRef.current.clientHeight / 2;
        tetherLineRef.current.setAttribute('x1', String(cx));
        tetherLineRef.current.setAttribute('y1', String(cy));
        tetherLineRef.current.setAttribute('x2', String(cx + p.x));
        tetherLineRef.current.setAttribute('y2', String(cy + p.y));
      }

      // Push normalized radial displacement into oscilloscope buffer
      p.history.shift();
      p.history.push(Math.max(-1, Math.min(1, p.x / 150)));

      // Draw live oscilloscope + analytical step-response preview
      if (ctx) {
        ctx.clearRect(0, 0, oscW, oscH);

        // Baseline & subtle horizontal guides
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, oscH * 0.5);
        ctx.lineTo(oscW, oscH * 0.5);
        ctx.stroke();

        // Analytical spring step-response preview (cyan dashed)
        ctx.beginPath();
        let simX = -1.0;
        let simV = 0;
        const simSteps = 140;
        const simDt = 1.6 / simSteps;
        for (let i = 0; i <= simSteps; i++) {
          const px = (i / simSteps) * oscW;
          const py = oscH * 0.5 - simX * (oscH * 0.34);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
          const a = (-k * simX - c * simV) / m;
          simV += a * simDt;
          simX += simV * simDt;
        }
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Live puck displacement waveform (vermilion solid)
        ctx.beginPath();
        const len = p.history.length;
        for (let i = 0; i < len; i++) {
          const px = (i / (len - 1)) * oscW;
          const py = oscH * 0.5 - p.history[i] * (oscH * 0.4);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.strokeStyle = '#ff5b37';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }

      // 4-Track Curve Race animation
      const rs = raceStateRef.current;
      const targetNorm = rs.dir;
      const elapsed = Math.min(1, (now - rs.startTime) / 680);

      // Integrate race spring runner
      const sub = 3;
      const sh = dt / sub;
      for (let s = 0; s < sub; s++) {
        const a = (-k * (rs.springX - targetNorm) - c * rs.springV) / m;
        rs.springV += a * sh;
        rs.springX += rs.springV * sh;
      }

      const startNorm = 1 - targetNorm;
      const vals = [
        startNorm + (targetNorm - startNorm) * elapsed, // linear
        startNorm + (targetNorm - startNorm) * easeIn(elapsed), // ease-in
        startNorm + (targetNorm - startNorm) * emilEaseOut(elapsed), // emil ease-out
        rs.springX, // custom spring
      ];

      for (let i = 0; i < 4; i++) {
        const runner = raceRefs.current[i];
        const lane = runner?.parentElement;
        if (!runner || !lane) continue;
        const maxTravel = Math.max(0, lane.clientWidth - runner.clientWidth - 10);
        runner.style.transform = `translate3d(${(vals[i] * maxTravel).toFixed(2)}px, 0, 0)`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, []);

  const handlePuckDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    p.dragging = true;
    p.vx = 0;
    p.vy = 0;
    p.lastClientX = e.clientX;
    p.lastClientY = e.clientY;
    p.lastT = performance.now();
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePuckMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging) return;
    const now = performance.now();
    const dt = Math.max(8, now - p.lastT) / 1000;
    const dx = e.clientX - p.lastClientX;
    const dy = e.clientY - p.lastClientY;
    p.x = Math.max(-165, Math.min(165, p.x + dx));
    p.y = Math.max(-105, Math.min(105, p.y + dy));
    p.vx = (dx / dt) * 0.65;
    p.vy = (dy / dt) * 0.65;
    p.lastClientX = e.clientX;
    p.lastClientY = e.clientY;
    p.lastT = now;
  };

  const handlePuckUp = () => {
    physRef.current.dragging = false;
  };

  const copyConfig = async () => {
    const snippet = `{ type: "spring", stiffness: ${stiffness}, damping: ${damping}, mass: ${mass} }`;
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <section id="physics" className="spring-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 12 / 弹簧物理示波器 · SPRING PHYSICS STUDIO</div>
            <h2 className="specimen-title">
              物理弹簧示波器 <span className="serif-italic">Spring Studio</span>
            </h2>
          </div>
          <p className="specimen-desc">
            抓住发光球体往任意方向甩飞，右侧示波器实时绘制阻尼谐振位移波形（青色虚线为理论响应，朱红实线为实时物理轨迹），并在下方对比 4 种缓动曲线的真实手感。
          </p>
        </div>

        <div className="spring-grid">
          {/* Left: Interactive 2D Spring Arena */}
          <div className="spring-panel">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
                2D 胡克定律弹性场 · 拖拽甩飞球体
              </span>
              <button type="button" className="shockwave-btn" onClick={fireImpulse}>
                <Zap size={13} />
                发射脉冲
              </button>
            </div>

            <div ref={arenaRef} className="spring-arena">
              <svg className="spring-tether-svg" aria-hidden="true">
                <line
                  ref={tetherLineRef}
                  x1="50%"
                  y1="50%"
                  x2="50%"
                  y2="50%"
                  stroke="rgba(255, 91, 55, 0.55)"
                  strokeWidth="2"
                  strokeDasharray="5 5"
                />
                <circle cx="50%" cy="50%" r="5" fill="rgba(255, 255, 255, 0.35)" />
              </svg>

              <div
                ref={puckRef}
                role="button"
                tabIndex={0}
                aria-label="Draggable spring puck"
                className="spring-puck"
                onPointerDown={handlePuckDown}
                onPointerMove={handlePuckMove}
                onPointerUp={handlePuckUp}
                onPointerCancel={handlePuckUp}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fireImpulse();
                  }
                }}
              >
                甩飞
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {SPRING_PRESETS.map((pr) => (
                <button
                  key={pr.name}
                  type="button"
                  className="dock-icon-btn"
                  onClick={() => {
                    setStiffness(pr.stiffness);
                    setDamping(pr.damping);
                    setMass(pr.mass);
                    fireImpulse();
                  }}
                >
                  {pr.name}
                </button>
              ))}
            </div>
          </div>

          {/* Right: Live Oscilloscope & Parameters */}
          <div className="spring-panel">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
                实时位移示波器 · WAVEFORM x(t)
              </span>
              <button type="button" className="dock-icon-btn" onClick={copyConfig}>
                {copied ? <Check size={12} /> : <Copy size={12} />}
                {copied ? '已复制参数' : '复制弹簧配置'}
              </button>
            </div>

            <canvas ref={oscCanvasRef} className="spring-osc-canvas" aria-hidden="true" />

            <div className="spring-sliders-grid">
              <label className="spring-slider-box">
                <div className="spring-slider-head">
                  <span>刚度 · Stiffness</span>
                  <span>{stiffness}</span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={480}
                  step={5}
                  value={stiffness}
                  onChange={(e) => setStiffness(Number(e.target.value))}
                />
              </label>

              <label className="spring-slider-box">
                <div className="spring-slider-head">
                  <span>阻尼 · Damping</span>
                  <span>{damping}</span>
                </div>
                <input
                  type="range"
                  min={4}
                  max={45}
                  step={1}
                  value={damping}
                  onChange={(e) => setDamping(Number(e.target.value))}
                />
              </label>

              <label className="spring-slider-box">
                <div className="spring-slider-head">
                  <span>质量 · Mass</span>
                  <span>{mass.toFixed(1)}</span>
                </div>
                <input
                  type="range"
                  min={0.4}
                  max={3.0}
                  step={0.1}
                  value={mass}
                  onChange={(e) => setMass(Number(e.target.value))}
                />
              </label>
            </div>
          </div>
        </div>

        {/* 4-Track Curve Comparison Race */}
        <div className="race-card">
          <div className="race-head">
            <div>
              <strong style={{ fontSize: 15 }}>四曲线同场手感竞速 · 4-Curve Race</strong>
              <span className="mono" style={{ marginLeft: 12, fontSize: 11, color: 'var(--ink-secondary)' }}>
                同一时长下，对比为什么 ease-in 显得迟钝而 ease-out / spring 显得极速干脆
              </span>
            </div>
            <button type="button" className="tactile-btn hero-cta-primary" style={{ padding: '9px 18px' }} onClick={triggerRace}>
              <Play size={13} />
              开始同场竞速
            </button>
          </div>

          <div className="race-tracks">
            {[
              { label: '01 linear (机械均速)', color: '#64748b' },
              { label: '02 ease-in (迟钝拖沓)', color: '#f59e0b' },
              { label: '03 --ease-out (瞬间响应)', color: '#38bdf8' },
              { label: '04 Custom Spring (物理过冲)', color: '#ff5b37' },
            ].map((track, i) => (
              <div key={track.label} className="race-row">
                <span className="race-label">{track.label}</span>
                <div className="race-lane">
                  <div
                    ref={(el) => {
                      raceRefs.current[i] = el;
                    }}
                    className="race-runner"
                    style={{ background: track.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
