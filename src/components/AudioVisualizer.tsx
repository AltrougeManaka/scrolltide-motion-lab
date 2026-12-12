import { useEffect, useRef, useState } from 'react';
import { AudioWaveform, Play, Square, Volume2, VolumeX } from 'lucide-react';
import './AudioVisualizer.css';

type VizMode = 'radial' | 'ribbon' | 'rings';

interface SynthPad {
  key: string;
  note: string;
  freq: number;
  color: string;
}

// Dreamy C-major / A-minor pentatonic scale — impossible to play a wrong note!
const PADS: SynthPad[] = [
  { key: 'A', note: 'C4', freq: 261.63, color: '#ff5b37' },
  { key: 'S', note: 'D4', freq: 293.66, color: '#f97316' },
  { key: 'D', note: 'E4', freq: 329.63, color: '#f59e0b' },
  { key: 'F', note: 'G4', freq: 392.0, color: '#10b981' },
  { key: 'G', note: 'A4', freq: 440.0, color: '#14b8a6' },
  { key: 'H', note: 'C5', freq: 523.25, color: '#38bdf8' },
  { key: 'J', note: 'D5', freq: 587.33, color: '#60a5fa' },
  { key: 'K', note: 'E5', freq: 659.25, color: '#f4f5f7' },
];

export function AudioVisualizer() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [vizMode, setVizMode] = useState<VizMode>('radial');
  const [muted, setMuted] = useState(false);
  const [autoArp, setAutoArp] = useState(true);
  const [hitKey, setHitKey] = useState<string | null>(null);

  const audioRef = useRef<{
    ctx: AudioContext | null;
    analyser: AnalyserNode | null;
    data: Uint8Array<ArrayBuffer> | null;
  }>({ ctx: null, analyser: null, data: null });

  const visualRef = useRef({
    inView: false,
    vizMode: 'radial' as VizMode,
    muted: false,
    energy: 0.25,
    pulseColor: '#ff5b37',
    rings: [] as { r: number; alpha: number; color: string }[],
    synthSpectrum: new Float32Array(64),
  });
  visualRef.current.vizMode = vizMode;
  visualRef.current.muted = muted;

  const ensureAudio = () => {
    if (audioRef.current.ctx) {
      if (audioRef.current.ctx.state === 'suspended') {
        audioRef.current.ctx.resume().catch(() => {});
      }
      return audioRef.current;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return audioRef.current;
    const ctx = new AudioCtx();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;
    analyser.connect(ctx.destination);
    const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    audioRef.current = { ctx, analyser, data };
    return audioRef.current;
  };

  const triggerNote = (pad: SynthPad, allowSound = true) => {
    const v = visualRef.current;
    v.energy = Math.min(1.6, v.energy + 0.75);
    v.pulseColor = pad.color;
    v.rings.push({ r: 22, alpha: 0.95, color: pad.color });
    if (v.rings.length > 14) v.rings.shift();

    // Inject synthetic harmonic spike so visual stays vivid even in silent mode
    const band = Math.min(60, Math.max(2, Math.floor((pad.freq / 700) * 48)));
    for (let i = -4; i <= 4; i++) {
      const idx = Math.max(0, Math.min(63, band + i));
      v.synthSpectrum[idx] = Math.min(1.0, v.synthSpectrum[idx] + (1 - Math.abs(i) / 5) * 0.95);
    }

    setHitKey(pad.key);
    window.setTimeout(() => setHitKey((cur) => (cur === pad.key ? null : cur)), 160);

    if (!allowSound || visualRef.current.muted) return;
    const { ctx, analyser } = ensureAudio();
    if (!ctx || !analyser) return;

    const now = ctx.currentTime;
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc1.type = 'triangle';
    osc2.type = 'sine';
    osc1.frequency.setValueAtTime(pad.freq, now);
    osc2.frequency.setValueAtTime(pad.freq * 2.003, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.85);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.16, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.95);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(analyser);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.0);
    osc2.stop(now + 1.0);
  };

  // Gentle auto-arpeggio visual demo (silent until user clicks a pad or toggles audio)
  useEffect(() => {
    if (!autoArp) return;
    const pattern = [0, 2, 3, 5, 4, 6, 5, 7];
    let step = 0;
    const id = window.setInterval(() => {
      if (!visualRef.current.inView) return;
      // Auto demo drives visuals silently unless AudioContext was already unlocked by user interaction
      const unlocked = audioRef.current.ctx?.state === 'running' && !visualRef.current.muted;
      triggerNote(PADS[pattern[step % pattern.length]], unlocked);
      step += 1;
    }, 520);
    return () => window.clearInterval(id);
  }, [autoArp]);

  // Keyboard play support when section is visible and no text input is focused
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!visualRef.current.inView) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const pad = PADS.find((p) => p.key === e.key.toUpperCase());
      if (pad) triggerNote(pad, true);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        visualRef.current.inView = entries[0]?.isIntersecting ?? false;
      },
      { threshold: 0.08 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // 60fps Audio-Reactive Canvas Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 800;
    let h = 320;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;

    const draw = (now: number) => {
      const v = visualRef.current;
      if (v.inView) {
        const t = now * 0.001;
        v.energy = Math.max(0.16, v.energy * 0.95);

        // Blend live WebAudio FFT if running + synthetic harmonic envelope
        const live = audioRef.current;
        if (live.analyser && live.data && live.ctx?.state === 'running') {
          live.analyser.getByteFrequencyData(live.data);
          for (let i = 0; i < 64; i++) {
            const fftVal = live.data[i] / 255;
            v.synthSpectrum[i] = Math.max(v.synthSpectrum[i] * 0.91, fftVal);
          }
        } else {
          for (let i = 0; i < 64; i++) {
            const ambient = (Math.sin(i * 0.25 + t * 2.4) * 0.5 + 0.5) * 0.14;
            v.synthSpectrum[i] = Math.max(ambient, v.synthSpectrum[i] * 0.92);
          }
        }

        ctx.fillStyle = 'rgba(6, 7, 10, 0.28)';
        ctx.fillRect(0, 0, w, h);

        const cx = w * 0.5;
        const cy = h * 0.52;

        if (v.vizMode === 'radial') {
          const baseR = Math.min(w, h) * 0.24;
          const bars = 64;
          for (let i = 0; i < bars; i++) {
            const ang = (i / bars) * Math.PI * 2 - Math.PI / 2;
            const amp = v.synthSpectrum[i];
            const len = 10 + amp * 92;
            const x1 = cx + Math.cos(ang) * baseR;
            const y1 = cy + Math.sin(ang) * baseR;
            const x2 = cx + Math.cos(ang) * (baseR + len);
            const y2 = cy + Math.sin(ang) * (baseR + len);

            ctx.beginPath();
            ctx.moveTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.strokeStyle = i % 3 === 0 ? '#ff5b37' : i % 3 === 1 ? '#38bdf8' : '#f59e0b';
            ctx.lineWidth = 2.4;
            ctx.lineCap = 'round';
            ctx.stroke();
          }

          ctx.beginPath();
          ctx.arc(cx, cy, baseR * (0.78 + v.energy * 0.12), 0, Math.PI * 2);
          ctx.strokeStyle = v.pulseColor;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        } else if (v.vizMode === 'ribbon') {
          const layers = [
            { color: '#ff5b37', scale: 1.0, phase: 0 },
            { color: '#f59e0b', scale: 0.72, phase: 1.4 },
            { color: '#38bdf8', scale: 0.52, phase: 2.8 },
          ];
          for (const layer of layers) {
            ctx.beginPath();
            for (let i = 0; i < 64; i++) {
              const x = (i / 63) * w;
              const env = Math.sin((i / 63) * Math.PI);
              const wave =
                Math.sin(i * 0.24 + t * 3.6 + layer.phase) *
                (18 + v.synthSpectrum[i] * 110) *
                layer.scale *
                env;
              const y = cy + wave;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = layer.color;
            ctx.lineWidth = 2.4;
            ctx.stroke();
          }
        } else {
          // Beat Rings Mode
          for (let i = v.rings.length - 1; i >= 0; i--) {
            const ring = v.rings[i];
            ring.r += 3.2;
            ring.alpha *= 0.965;
            if (ring.alpha < 0.02) {
              v.rings.splice(i, 1);
              continue;
            }
            ctx.beginPath();
            ctx.arc(cx, cy, ring.r, 0, Math.PI * 2);
            ctx.strokeStyle = ring.color;
            ctx.globalAlpha = ring.alpha;
            ctx.lineWidth = 2.2;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          ctx.beginPath();
          ctx.arc(cx, cy, 24 + v.energy * 20, 0, Math.PI * 2);
          ctx.fillStyle = v.pulseColor;
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <section ref={sectionRef} id="synth" className="synth-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 07 / 硬件合成器风格 · 声波可视化场 · SYNTH VISUALIZER</div>
            <h2 className="specimen-title">
              交互式声波合成器 <span className="serif-italic">Synth Visualizer</span>
            </h2>
          </div>
          <p className="specimen-desc">
            灵感来自 Teenage Engineering 桌面合成器：内置纯 Web Audio API 五声音阶复音引擎（怎么按都好听！），支持鼠标点按或键盘 A–K 弹奏，凌晨也可一键静音欣赏实时声波谱。
          </p>
        </div>

        <div className="synth-chassis">
          <div className="synth-top-bar">
            <div className="mode-pills" role="tablist" aria-label="声波可视化样式">
              {(
                [
                  ['radial', '极坐标声波环 · Radial'],
                  ['ribbon', '多层流光丝带 · Ribbon'],
                  ['rings', '节拍扩散光环 · Beat Rings'],
                ] as [VizMode, string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  role="tab"
                  aria-selected={vizMode === m}
                  className={`mode-pill ${vizMode === m ? 'active' : ''}`}
                  onClick={() => setVizMode(m)}
                >
                  {label}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="dock-icon-btn"
                onClick={() => setAutoArp((a) => !a)}
              >
                {autoArp ? <Square size={12} /> : <Play size={12} />}
                {autoArp ? '停止自动琶音' : '开启自动琶音'}
              </button>

              <button
                type="button"
                className="dock-icon-btn"
                onClick={() => {
                  const nextMuted = !muted;
                  setMuted(nextMuted);
                  if (!nextMuted) ensureAudio();
                }}
              >
                {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                {muted ? '已静音（纯视觉）' : '声音已开启'}
              </button>
            </div>
          </div>

          <div className="synth-screen">
            <canvas ref={canvasRef} className="synth-canvas" aria-hidden="true" />
            <div className="synth-screen-hud">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <AudioWaveform size={13} color="#ff5b37" />
                WEB AUDIO PENTATONIC ENGINE · FFT 256
              </span>
              <span>点击下方打击垫或按键盘 A–K 即可实时发声与触发声波</span>
            </div>
          </div>

          <div className="synth-pads">
            {PADS.map((pad) => (
              <button
                key={pad.key}
                type="button"
                className={`synth-pad ${hitKey === pad.key ? 'hit' : ''}`}
                onPointerDown={() => triggerNote(pad, true)}
              >
                <span className="synth-pad-key">{pad.key}</span>
                <span className="synth-pad-note" style={{ color: pad.color }}>
                  {pad.note}
                </span>
                <span className="synth-pad-hz">{Math.round(pad.freq)} Hz</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
