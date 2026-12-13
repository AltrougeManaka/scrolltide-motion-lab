import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Cpu, Radio, Tv, Type, Zap } from 'lucide-react';
import './GlitchHoloText.css';

type GlitchMode = 'tear' | 'vhs' | 'holo' | 'corrupt';

const PRESETS = ['SIGNAL LOST', '零延迟协议', 'CYBERPUNK', 'SYSTEM 76'] as const;

const MODES: { id: GlitchMode; label: string; en: string }[] = [
  { id: 'tear', label: '信号撕裂', en: 'SLICE TEAR' },
  { id: 'vhs', label: 'VHS 磁带追踪', en: 'VHS TRACKING' },
  { id: 'holo', label: '全息投影重影', en: 'HOLO GHOST' },
  { id: 'corrupt', label: '数据损坏', en: 'BIT CORRUPT' },
];

function renderChannelBuffer(
  canvas: HTMLCanvasElement,
  w: number,
  h: number,
  text: string,
  color: string
) {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const clean = text.trim() || 'SIGNAL LOST';
  const fontStack =
    '"Plus Jakarta Sans", "PingFang SC", "Noto Sans SC", "JetBrains Mono", sans-serif';
  let fontSize = Math.min(h * 0.34, 138);
  ctx.font = `900 ${fontSize}px ${fontStack}`;
  const maxWidth = w * 0.84;
  const measured = ctx.measureText(clean).width;
  if (measured > maxWidth && measured > 0) {
    fontSize = Math.max(30, Math.floor(fontSize * (maxWidth / measured)));
    ctx.font = `900 ${fontSize}px ${fontStack}`;
  }

  ctx.fillText(clean, w * 0.5, h * 0.5);
}

export function GlitchHoloText() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [text, setText] = useState<string>('SIGNAL LOST');
  const [mode, setMode] = useState<GlitchMode>('tear');
  const [intensity, setIntensity] = useState<number>(0.55);
  const [empCount, setEmpCount] = useState<number>(0);
  const [hudSnr, setHudSnr] = useState<number>(84);

  const inViewRef = useRef<boolean>(true);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 960, h: 460 });
  const surgeRef = useRef<number>(0.35);

  const buffersRef = useRef<{
    base: HTMLCanvasElement | null;
    red: HTMLCanvasElement | null;
    cyan: HTMLCanvasElement | null;
    amber: HTMLCanvasElement | null;
  }>({ base: null, red: null, cyan: null, amber: null });

  const cfgRef = useRef({ text, mode, intensity });
  cfgRef.current = { text, mode, intensity };

  const rebuildBuffers = useCallback((label: string) => {
    const { w, h } = sizeRef.current;
    if (w <= 0 || h <= 0) return;

    if (!buffersRef.current.base) {
      buffersRef.current = {
        base: document.createElement('canvas'),
        red: document.createElement('canvas'),
        cyan: document.createElement('canvas'),
        amber: document.createElement('canvas'),
      };
    }

    const { base, red, cyan, amber } = buffersRef.current;
    if (base && red && cyan && amber) {
      renderChannelBuffer(base, w, h, label, '#f4f6fa');
      renderChannelBuffer(red, w, h, label, '#ff5b37');
      renderChannelBuffer(cyan, w, h, label, '#38bdf8');
      renderChannelBuffer(amber, w, h, label, '#f59e0b');
    }
  }, []);

  const triggerEmp = useCallback(() => {
    surgeRef.current = 1.0;
    setEmpCount((c) => c + 1);
  }, []);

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
    rebuildBuffers(text);
  }, [text, rebuildBuffers]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(340, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizeRef.current = { w, h };
      rebuildBuffers(cfgRef.current.text);
    };

    const ro = new ResizeObserver(syncSize);
    ro.observe(stage);
    syncSize();

    let rafId = 0;
    let time = 0;
    let last = performance.now();
    let hudTimer = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!inViewRef.current) return;

      time += dt;
      surgeRef.current *= Math.pow(0.06, dt);
      if (surgeRef.current < 0.004) surgeRef.current = 0;

      const { w, h } = sizeRef.current;
      const { mode: activeMode, intensity: baseInt } = cfgRef.current;
      const { base, red, cyan, amber } = buffersRef.current;
      if (!base || !red || !cyan || !amber) return;

      const power = Math.min(1.65, baseInt + surgeRef.current * 1.15);

      // Background dark phosphor screen
      ctx.fillStyle = activeMode === 'holo' ? '#050b10' : '#06070a';
      ctx.fillRect(0, 0, w, h);

      // Ambient telemetry grid glow
      const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.5, 20, w * 0.5, h * 0.5, w * 0.55);
      if (activeMode === 'holo') {
        bgGrad.addColorStop(0, 'rgba(56, 189, 248, 0.14)');
      } else if (activeMode === 'vhs') {
        bgGrad.addColorStop(0, 'rgba(245, 158, 11, 0.1)');
      } else {
        bgGrad.addColorStop(0, 'rgba(255, 91, 55, 0.09)');
      }
      bgGrad.addColorStop(1, 'rgba(6, 7, 10, 0)');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const jitterX = (Math.random() - 0.5) * 8 * power * (surgeRef.current > 0.1 ? 2.4 : 0.6);
      const jitterY = (Math.random() - 0.5) * 4 * power;

      // Chromatic RGB/Amber separation passes
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      if (activeMode === 'holo') {
        // Multi-layer hologram ghosts
        const floatY = Math.sin(time * 2.6) * 5;
        for (let g = 3; g >= 1; g--) {
          ctx.globalAlpha = 0.15 / g + surgeRef.current * 0.12;
          const shift = g * (6 + power * 10);
          ctx.drawImage(cyan, Math.sin(time * 3 + g) * shift, floatY - g * 3);
        }
        ctx.globalAlpha = 0.72;
        ctx.drawImage(cyan, -3 * power + jitterX * 0.5, floatY);
        ctx.globalAlpha = 0.52;
        ctx.drawImage(red, 3 * power - jitterX * 0.4, floatY + 1);
        ctx.globalAlpha = 0.92;
        ctx.drawImage(base, 0, floatY);
      } else {
        const shift = (3 + power * 14) * (activeMode === 'tear' ? 1.15 : 0.85);
        ctx.globalAlpha = 0.78;
        ctx.drawImage(red, -shift + jitterX, jitterY * 0.5);
        ctx.globalAlpha = 0.78;
        ctx.drawImage(cyan, shift - jitterX * 0.7, -jitterY * 0.5);

        if (activeMode === 'vhs' || surgeRef.current > 0.15) {
          ctx.globalAlpha = 0.42;
          ctx.drawImage(amber, Math.sin(time * 18) * shift * 0.6, 1.5);
        }

        ctx.globalAlpha = 0.96;
        ctx.drawImage(base, jitterX * 0.25, 0);
      }
      ctx.restore();

      // Horizontal slice tearing
      const sliceCount = Math.floor(
        (activeMode === 'tear' ? 14 : activeMode === 'corrupt' ? 18 : 8) * (0.4 + power)
      );
      for (let i = 0; i < sliceCount; i++) {
        if (Math.random() > 0.45 + power * 0.38) continue;
        const sy = Math.floor(Math.random() * h);
        const sh = Math.floor(3 + Math.random() * (activeMode === 'corrupt' ? 28 : 16));
        const dx = (Math.random() - 0.5) * (26 + power * 95);
        const src =
          i % 3 === 0 ? red : i % 3 === 1 ? cyan : activeMode === 'vhs' ? amber : base;

        ctx.save();
        ctx.globalAlpha = 0.82;
        ctx.drawImage(src, 0, sy, w, sh, dx, sy, w, sh);
        ctx.restore();
      }

      // VHS rolling tracking distortion bar
      if (activeMode === 'vhs' || surgeRef.current > 0.25) {
        const barY = ((time * 95) % (h + 120)) - 60;
        const barH = 32 + power * 28;
        for (let y = 0; y < barH; y += 3) {
          const rowY = Math.floor(barY + y);
          if (rowY < 0 || rowY >= h - 3) continue;
          const wave = Math.sin((y / barH) * Math.PI);
          const offset = Math.sin(time * 40 + y * 0.7) * 28 * wave * (0.6 + power);
          ctx.drawImage(base, 0, rowY, w, 3, offset, rowY, w, 3);
        }
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.fillRect(0, barY, w, barH);
      }

      // Bit-corruption blocks
      if (activeMode === 'corrupt' || surgeRef.current > 0.18) {
        const blockCount = Math.floor(10 + power * 26);
        for (let b = 0; b < blockCount; b++) {
          const bw = 12 + Math.random() * 88;
          const bh = 3 + Math.random() * 14;
          const bx = Math.random() * (w - bw);
          const by = h * 0.22 + Math.random() * h * 0.56;
          const pick = b % 4;
          ctx.fillStyle =
            pick === 0
              ? 'rgba(255, 91, 55, 0.34)'
              : pick === 1
                ? 'rgba(56, 189, 248, 0.34)'
                : pick === 2
                  ? 'rgba(245, 158, 11, 0.28)'
                  : 'rgba(6, 7, 10, 0.85)';
          ctx.fillRect(bx, by, bw, bh);
        }
      }

      // Hologram sweep beam
      if (activeMode === 'holo') {
        const scanY = ((time * 130) % (h + 80)) - 40;
        const beam = ctx.createLinearGradient(0, scanY - 26, 0, scanY + 26);
        beam.addColorStop(0, 'rgba(56, 189, 248, 0)');
        beam.addColorStop(0.5, 'rgba(56, 189, 248, 0.26)');
        beam.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = beam;
        ctx.fillRect(0, scanY - 26, w, 52);
      }

      // Phosphor scanlines
      ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
      for (let y = 0; y < h; y += 4) {
        ctx.fillRect(0, y, w, 1.5);
      }

      // EMP white flash decay
      if (surgeRef.current > 0.35) {
        ctx.fillStyle = `rgba(255, 255, 255, ${((surgeRef.current - 0.35) * 0.24).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }

      hudTimer += dt;
      if (hudTimer > 0.14) {
        hudTimer = 0;
        const snr = Math.max(12, Math.round(98 - power * 42 - Math.random() * 6));
        setHudSnr(snr);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [rebuildBuffers]);

  return (
    <section ref={sectionRef} id="glitchtext" className="section-block ght-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 54 / 76 · 文字特效 · CYBER GLITCH TYPE</div>
            <h2 className="specimen-title">
              赛博故障切片与 VHS 信号文字 <span className="serif-italic">Cyber Glitch</span>
            </h2>
          </div>
          <p className="specimen-desc">
            离屏多通道缓冲实时合成 RGB 色差偏移、水平切片撕裂、VHS 磁带追踪畸变与全息重影。点击舞台任意位置触发衰减电磁脉冲。
          </p>
        </div>

        <div className="ght-toolbar">
          <div className="ght-input-group">
            <label className="ght-input-wrap" aria-label="自定义故障文字">
              <Type size={14} className="ght-input-icon" />
              <input
                type="text"
                value={text}
                maxLength={16}
                onChange={(e) => setText(e.target.value)}
                placeholder="输入故障文本..."
                className="ght-text-input"
              />
            </label>
            <div className="ght-presets">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`ght-preset-btn ${text === preset ? 'active' : ''}`}
                  onClick={() => setText(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <button type="button" className="tactile-btn ght-emp-btn" onClick={triggerEmp}>
            <Zap size={14} />
            <span>触发电磁脉冲</span>
          </button>
        </div>

        <div className="ght-stage" ref={stageRef} onClick={triggerEmp}>
          <canvas ref={canvasRef} className="ght-canvas" />

          <div className="ght-hud-top">
            <div className="ght-chip mono">
              <span className="ght-rec-dot" />
              <span>{mode === 'vhs' ? 'PLAY ► CH-54' : 'SIGNAL LIVE'}</span>
            </div>
            <div className="ght-chip mono">
              <span>信噪比 SNR {hudSnr}%</span>
            </div>
            <div className="ght-chip mono">
              <span>EMP 脉冲 #{empCount}</span>
            </div>
          </div>

          <div className="ght-hud-bottom mono">
            <span>点击画面任意位置释放 EMP 电磁干扰</span>
            <span>{MODES.find((m) => m.id === mode)?.en} · RGB CHROMATIC SPLIT</span>
          </div>
        </div>

        <div className="ght-controls">
          <div className="ght-mode-row">
            {MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                className={`ght-mode-btn ${mode === m.id ? 'active' : ''}`}
                onClick={() => {
                  setMode(m.id);
                  surgeRef.current = Math.max(surgeRef.current, 0.45);
                }}
              >
                {m.id === 'tear' && <Activity size={13} />}
                {m.id === 'vhs' && <Tv size={13} />}
                {m.id === 'holo' && <Radio size={13} />}
                {m.id === 'corrupt' && <Cpu size={13} />}
                <span>{m.label}</span>
              </button>
            ))}
          </div>

          <label className="ght-slider-box">
            <div className="ght-slider-head">
              <span>故障干扰强度</span>
              <span className="mono">{Math.round(intensity * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1.0}
              step={0.02}
              value={intensity}
              onChange={(e) => setIntensity(Number(e.target.value))}
            />
          </label>
        </div>
      </div>
    </section>
  );
}
