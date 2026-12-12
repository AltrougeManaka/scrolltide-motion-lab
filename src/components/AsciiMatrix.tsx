import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import './AsciiMatrix.css';

type AsciiMode = 'donut' | 'wave' | 'vortex' | 'rain';
type PhosphorTheme = 'emerald' | 'amber' | 'ice';

const RAMP = ' .,:;i1tfLCG08@#';

const PHOSPHOR: Record<PhosphorTheme, { label: string; color: string }> = {
  emerald: { label: '绿磷终端 · Phosphor', color: '#34d399' },
  amber: { label: '琥珀金 · Amber CRT', color: '#fbbf24' },
  ice: { label: '冰川白 · Cold Mono', color: '#e2e8f0' },
};

const MODES: { id: AsciiMode; label: string }[] = [
  { id: 'donut', label: '3D 旋转甜甜圈 · 3D Donut' },
  { id: 'wave', label: '鼠标干涉波场 · Wave Field' },
  { id: 'vortex', label: '引力涡旋 · Vortex' },
  { id: 'rain', label: '赛博字符雨 · Matrix Rain' },
];

export function AsciiMatrix() {
  const sectionRef = useRef<HTMLElement>(null);
  const preRef = useRef<HTMLPreElement>(null);

  const [mode, setMode] = useState<AsciiMode>('donut');
  const [phosphor, setPhosphor] = useState<PhosphorTheme>('emerald');
  const [speed, setSpeed] = useState(1.0);
  const [copied, setCopied] = useState(false);

  const stateRef = useRef({
    mode: 'donut' as AsciiMode,
    speed: 1.0,
    inView: false,
    mx: 0.5,
    my: 0.5,
    mActive: false,
  });
  stateRef.current.mode = mode;
  stateRef.current.speed = speed;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        stateRef.current.inView = entries[0]?.isIntersecting ?? false;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const W = 86;
    const H = 32;
    const size = W * H;
    const zbuf = new Float32Array(size);
    const out = new Array<string>(size);
    const drops = Array.from({ length: W }, () => Math.random() * H);
    const dropSpeeds = Array.from({ length: W }, () => 0.25 + Math.random() * 0.55);

    let t = 0;
    let last = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = stateRef.current;

      if (st.inView && preRef.current) {
        t += dt * st.speed;

        if (st.mode === 'donut') {
          out.fill(' ');
          zbuf.fill(0);
          const A = t * 1.15 + (st.mActive ? (st.my - 0.5) * 2.2 : 0);
          const B = t * 0.68 + (st.mActive ? (st.mx - 0.5) * 2.6 : 0);
          const cosA = Math.cos(A);
          const sinA = Math.sin(A);
          const cosB = Math.cos(B);
          const sinB = Math.sin(B);

          for (let j = 0; j < 6.28; j += 0.085) {
            const ct = Math.cos(j);
            const stj = Math.sin(j);
            for (let i = 0; i < 6.28; i += 0.032) {
              const sp = Math.sin(i);
              const cp = Math.cos(i);
              const h = ct + 2.15;
              const D = 1 / (sp * h * sinA + stj * cosA + 5.1);
              const l = sp * h * cosA - stj * sinA;
              const x = Math.floor(W * 0.5 + 36 * D * (cp * h * cosB - l * sinB));
              const y = Math.floor(H * 0.5 + 16.5 * D * (cp * h * sinB + l * cosB));
              const idx = x + W * y;
              const lum =
                (stj * sinA - sp * ct * cosA) * cosB -
                sp * ct * sinA -
                stj * cosA -
                cp * ct * sinB;
              if (y >= 0 && y < H && x >= 0 && x < W && D > zbuf[idx]) {
                zbuf[idx] = D;
                const cIdx = Math.max(0, Math.min(RAMP.length - 1, Math.floor((lum + 0.65) * 7.5)));
                out[idx] = RAMP[cIdx];
              }
            }
          }
        } else if (st.mode === 'wave') {
          const cx = st.mx * W;
          const cy = st.my * H;
          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              const dx = (x - cx) * 0.52;
              const dy = y - cy;
              const d = Math.hypot(dx, dy);
              const w1 = Math.sin(d * 0.72 - t * 4.4);
              const w2 = Math.cos(x * 0.14 + y * 0.22 + t * 1.8);
              const val = (w1 * 0.62 + w2 * 0.38 + 1) * 0.5;
              const cIdx = Math.max(0, Math.min(RAMP.length - 1, Math.floor(val * (RAMP.length - 1))));
              out[x + y * W] = RAMP[cIdx];
            }
          }
        } else if (st.mode === 'vortex') {
          const cx = (st.mActive ? st.mx : 0.5) * W;
          const cy = (st.mActive ? st.my : 0.5) * H;
          for (let y = 0; y < H; y++) {
            for (let x = 0; x < W; x++) {
              const dx = (x - cx) * 0.48;
              const dy = y - cy;
              const r = Math.hypot(dx, dy) + 0.001;
              const ang = Math.atan2(dy, dx);
              const spiral = Math.sin(ang * 4 + r * 0.65 - t * 3.8);
              const falloff = Math.exp(-r * 0.045);
              const val = Math.max(0, Math.min(1, (spiral * 0.5 + 0.5) * (0.3 + 0.9 * falloff)));
              const cIdx = Math.floor(val * (RAMP.length - 1));
              out[x + y * W] = RAMP[cIdx];
            }
          }
        } else {
          // Matrix Rain
          out.fill(' ');
          const glyphs = '01アイウエオカキクケコ∑∆Ω#@*+';
          for (let x = 0; x < W; x++) {
            drops[x] += dropSpeeds[x] * st.speed;
            if (drops[x] > H + 12) drops[x] = -Math.random() * 8;
            const head = Math.floor(drops[x]);
            for (let tail = 0; tail < 11; tail++) {
              const y = head - tail;
              if (y >= 0 && y < H) {
                const distM = st.mActive ? Math.hypot((x - st.mx * W) * 0.5, y - st.my * H) : 99;
                if (tail === 0 || distM < 4.5) {
                  out[x + y * W] = glyphs[(x * 7 + y * 13 + Math.floor(t * 14)) % glyphs.length];
                } else {
                  const fadeIdx = Math.max(1, Math.min(RAMP.length - 2, 12 - tail));
                  out[x + y * W] = RAMP[fadeIdx];
                }
              }
            }
          }
        }

        const lines: string[] = [];
        for (let y = 0; y < H; y++) {
          lines.push(out.slice(y * W, (y + 1) * W).join(''));
        }
        preRef.current.textContent = lines.join('\n');
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const copyFrame = async () => {
    const text = preRef.current?.textContent;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <section ref={sectionRef} id="ascii" className="ascii-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 06 / 复古 CRT 终端 · 3D ASCII 字符矩阵 · ASCII MATRIX</div>
            <h2 className="specimen-title">
              实时字符矩阵雕刻机 <span className="serif-italic">ASCII Matrix</span>
            </h2>
          </div>
          <p className="specimen-desc">
            复古 CRT 荧光屏风格：在 86×32 纯等宽字符阵列里实时跑 Z-Buffer 3D 光照甜甜圈、鼠标干涉波、引力涡旋与赛博字符雨，支持一键复制任意一帧字符画。
          </p>
        </div>

        <div className="ascii-toolbar">
          <div className="mode-pills" role="tablist" aria-label="ASCII 矩阵模式">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                role="tab"
                aria-selected={mode === m.id}
                className={`mode-pill ${mode === m.id ? 'active' : ''}`}
                onClick={() => setMode(m.id)}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
            {(Object.keys(PHOSPHOR) as PhosphorTheme[]).map((p) => (
              <button
                key={p}
                type="button"
                className={`dock-icon-btn`}
                style={{
                  borderColor: phosphor === p ? PHOSPHOR[p].color : undefined,
                  color: phosphor === p ? PHOSPHOR[p].color : undefined,
                }}
                onClick={() => setPhosphor(p)}
              >
                {PHOSPHOR[p].label}
              </button>
            ))}

            <label className="slider-field">
              <span>速度</span>
              <input
                type="range"
                min={0.2}
                max={2.4}
                step={0.1}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                aria-label="ASCII 动画速度"
              />
              <span>{speed.toFixed(1)}x</span>
            </label>

            <button type="button" className="dock-icon-btn" onClick={copyFrame}>
              {copied ? <Check size={13} /> : <Copy size={13} />}
              {copied ? '已复制字符画' : '复制当前帧'}
            </button>
          </div>
        </div>

        <div className="ascii-crt">
          <div className="ascii-crt-header">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <Terminal size={13} color={PHOSPHOR[phosphor].color} />
              CRT-TERMINAL // 86×32 MONOSPACE Z-BUFFER
            </span>
            <span>移动鼠标可倾斜 3D 甜甜圈 / 触发波纹中心 / 扰动字符雨</span>
          </div>

          <div
            className="ascii-viewport"
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              stateRef.current.mx = (e.clientX - rect.left) / Math.max(1, rect.width);
              stateRef.current.my = (e.clientY - rect.top) / Math.max(1, rect.height);
              stateRef.current.mActive = true;
            }}
            onPointerLeave={() => {
              stateRef.current.mActive = false;
            }}
          >
            <pre
              ref={preRef}
              className="ascii-pre"
              style={{ color: PHOSPHOR[phosphor].color }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
