import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Eye, Pause, Play, Radio, Sliders, Volume2, VolumeX, Waves } from 'lucide-react';
import './OscilloscopeXY.css';

type PhosphorId = 'p31' | 'p3' | 'p4';

interface PhosphorTheme {
  id: PhosphorId;
  label: string;
  code: string;
  fadeRgba: string;
  bgHex: string;
  glowRgba: string;
  beamHex: string;
  coreHex: string;
  gridRgba: string;
  accentHex: string;
}

const PHOSPHORS: Record<PhosphorId, PhosphorTheme> = {
  p31: {
    id: 'p31',
    label: '经典 P31 翠绿',
    code: 'P31 GREEN',
    fadeRgba: 'rgba(3, 13, 8, 0.22)',
    bgHex: '#030d08',
    glowRgba: 'rgba(22, 255, 132, 0.26)',
    beamHex: '#25ff8a',
    coreHex: '#d7ffe8',
    gridRgba: 'rgba(72, 255, 162, 0.14)',
    accentHex: '#10b981',
  },
  p3: {
    id: 'p3',
    label: '琥珀 P3 暖黄',
    code: 'P3 AMBER',
    fadeRgba: 'rgba(14, 9, 3, 0.22)',
    bgHex: '#0e0903',
    glowRgba: 'rgba(255, 174, 36, 0.26)',
    beamHex: '#ffb024',
    coreHex: '#fff0c8',
    gridRgba: 'rgba(255, 186, 66, 0.14)',
    accentHex: '#f59e0b',
  },
  p4: {
    id: 'p4',
    label: '冷青 P4 蓝白',
    code: 'P4 CYAN',
    fadeRgba: 'rgba(4, 11, 16, 0.22)',
    bgHex: '#040b10',
    glowRgba: 'rgba(56, 206, 255, 0.26)',
    beamHex: '#42d4ff',
    coreHex: '#e2f9ff',
    gridRgba: 'rgba(92, 214, 255, 0.14)',
    accentHex: '#38bdf8',
  },
};

interface RatioPreset {
  id: string;
  label: string;
  ratioTag: string;
  fx: number;
  fy: number;
  fm: number;
  phaseOffset: number;
}

const RATIO_PRESETS: RatioPreset[] = [
  { id: 'circle', label: '1:1 圆形', ratioTag: '1:1', fx: 1, fy: 1, fm: 0, phaseOffset: Math.PI / 2 },
  { id: 'butterfly', label: '2:3 蝴蝶', ratioTag: '2:3', fx: 2, fy: 3, fm: 0, phaseOffset: Math.PI / 4 },
  { id: 'braid', label: '3:4 编织结', ratioTag: '3:4', fx: 3, fy: 4, fm: 8, phaseOffset: Math.PI / 3 },
  { id: 'mesh', label: '5:4 精密网', ratioTag: '5:4', fx: 5, fy: 4, fm: 14, phaseOffset: 0.4 },
  { id: 'kaleido', label: '7:6 万花波', ratioTag: '7:6', fx: 7, fy: 6, fm: 26, phaseOffset: 0.2 },
];

interface ScopeAudioRig {
  ctx: AudioContext;
  oscX: OscillatorNode;
  oscY: OscillatorNode;
  fmOsc: OscillatorNode;
  fmGain: GainNode;
  masterGain: GainNode;
}

export function OscilloscopeXY() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inViewRef = useRef<boolean>(true);

  const [activePreset, setActivePreset] = useState<string>('braid');
  const [freqX, setFreqX] = useState<number>(3);
  const [freqY, setFreqY] = useState<number>(4);
  const [driftSpeed, setDriftSpeed] = useState<number>(0.65);
  const [isFrozen, setIsFrozen] = useState<boolean>(false);
  const [fmDepth, setFmDepth] = useState<number>(8);
  const [phosphor, setPhosphor] = useState<PhosphorId>('p31');
  const [audioOn, setAudioOn] = useState<boolean>(false);
  const [phaseDegHud, setPhaseDegHud] = useState<number>(60);

  // Live animation refs
  const freqXRef = useRef<number>(freqX);
  const freqYRef = useRef<number>(freqY);
  const driftSpeedRef = useRef<number>(driftSpeed);
  const isFrozenRef = useRef<boolean>(isFrozen);
  const fmDepthRef = useRef<number>(fmDepth);
  const phosphorRef = useRef<PhosphorId>(phosphor);
  const phaseRef = useRef<number>(Math.PI / 3);
  const clearFlagRef = useRef<boolean>(true);

  // Audio rig ref
  const audioRigRef = useRef<ScopeAudioRig | null>(null);

  useEffect(() => {
    freqXRef.current = freqX;
  }, [freqX]);
  useEffect(() => {
    freqYRef.current = freqY;
  }, [freqY]);
  useEffect(() => {
    driftSpeedRef.current = driftSpeed;
  }, [driftSpeed]);
  useEffect(() => {
    isFrozenRef.current = isFrozen;
  }, [isFrozen]);
  useEffect(() => {
    fmDepthRef.current = fmDepth;
  }, [fmDepth]);
  useEffect(() => {
    phosphorRef.current = phosphor;
    clearFlagRef.current = true;
  }, [phosphor]);

  // Update live audio frequencies if listening is active
  const syncAudioParams = useCallback((fx: number, fy: number, fm: number, enabled: boolean) => {
    const rig = audioRigRef.current;
    if (!rig) return;
    const t = rig.ctx.currentTime;
    // Scale ratio into a warm musical fundamental (base 88 Hz)
    const base = 88;
    const hzX = Math.max(88, Math.min(880, base * fx));
    const hzY = Math.max(88, Math.min(880, base * fy));
    rig.oscX.frequency.setTargetAtTime(hzX, t, 0.04);
    rig.oscY.frequency.setTargetAtTime(hzY, t, 0.04);
    rig.fmOsc.frequency.setTargetAtTime((hzX + hzY) * 0.25, t, 0.04);
    rig.fmGain.gain.setTargetAtTime((fm / 100) * 95, t, 0.04);
    rig.masterGain.gain.setTargetAtTime(enabled ? 0.14 : 0.0001, t, 0.05);
  }, []);

  useEffect(() => {
    syncAudioParams(freqX, freqY, fmDepth, audioOn);
  }, [freqX, freqY, fmDepth, audioOn, syncAudioParams]);

  const toggleAudio = useCallback(() => {
    setAudioOn((prev) => {
      const next = !prev;
      if (next && !audioRigRef.current && typeof window !== 'undefined') {
        const AudioCtxCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtxCtor) {
          const ctx = new AudioCtxCtor();
          const masterGain = ctx.createGain();
          masterGain.gain.value = 0.0001;
          masterGain.connect(ctx.destination);

          const oscX = ctx.createOscillator();
          oscX.type = 'sine';
          const oscY = ctx.createOscillator();
          oscY.type = 'sine';

          const fmOsc = ctx.createOscillator();
          fmOsc.type = 'sine';
          const fmGain = ctx.createGain();
          fmGain.gain.value = 0;

          fmOsc.connect(fmGain);
          fmGain.connect(oscY.frequency);

          // Stereo pan CH1 Left & CH2 Right for authentic XY stereo sound
          if (typeof ctx.createStereoPanner === 'function') {
            const panL = ctx.createStereoPanner();
            panL.pan.value = -0.68;
            const panR = ctx.createStereoPanner();
            panR.pan.value = 0.68;
            oscX.connect(panL);
            panL.connect(masterGain);
            oscY.connect(panR);
            panR.connect(masterGain);
          } else {
            oscX.connect(masterGain);
            oscY.connect(masterGain);
          }

          oscX.start();
          oscY.start();
          fmOsc.start();

          audioRigRef.current = {
            ctx,
            oscX,
            oscY,
            fmOsc,
            fmGain,
            masterGain,
          };
        }
      }

      if (audioRigRef.current) {
        if (audioRigRef.current.ctx.state === 'suspended' && next) {
          void audioRigRef.current.ctx.resume();
        }
        syncAudioParams(freqXRef.current, freqYRef.current, fmDepthRef.current, next);
      }

      return next;
    });
  }, [syncAudioParams]);

  const applyPreset = useCallback((preset: RatioPreset) => {
    setActivePreset(preset.id);
    setFreqX(preset.fx);
    setFreqY(preset.fy);
    setFmDepth(preset.fm);
    phaseRef.current = preset.phaseOffset;
    clearFlagRef.current = true;
  }, []);

  // IntersectionObserver for rAF pausing
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // HiDPI CRT Phosphor Persistence Renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    let rafId = 0;
    let width = 560;
    let height = 420;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(260, Math.floor(rect.width));
      height = Math.max(240, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      clearFlagRef.current = true;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let lastTime = performance.now();
    let scanHeadT = 0;
    let frameCount = 0;

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!inViewRef.current) return;

      const theme = PHOSPHORS[phosphorRef.current];

      if (!isFrozenRef.current) {
        phaseRef.current = (phaseRef.current + driftSpeedRef.current * dt) % (Math.PI * 2);
      }
      scanHeadT = (scanHeadT + dt * 2.4) % (Math.PI * 2);

      // Phosphor persistence decay pass
      if (clearFlagRef.current) {
        ctx2d.fillStyle = theme.bgHex;
        ctx2d.fillRect(0, 0, width, height);
        clearFlagRef.current = false;
      } else {
        ctx2d.fillStyle = theme.fadeRgba;
        ctx2d.fillRect(0, 0, width, height);
      }

      const cx = width * 0.5;
      const cy = height * 0.5;
      const radiusX = Math.min(width * 0.39, height * 0.41);
      const radiusY = Math.min(height * 0.41, width * 0.39);

      const fx = freqXRef.current;
      const fy = freqYRef.current;
      const fm = fmDepthRef.current / 100;
      const ph = phaseRef.current;

      // Compute high-resolution parametric XY curve
      const samples = 1100;
      const ptsX = new Float32Array(samples + 1);
      const ptsY = new Float32Array(samples + 1);

      // Span enough cycles to close fractional ratios cleanly
      const cycles = Math.PI * 2 * (Number.isInteger(fx) && Number.isInteger(fy) ? 1 : 2);
      for (let i = 0; i <= samples; i++) {
        const t = (i / samples) * cycles;
        const fmMod = fm > 0 ? fm * 1.45 * Math.sin(fx * t * 0.5 + ph * 0.5) : 0;
        const env = 1 - fm * 0.18 + fm * 0.18 * Math.cos((fx + fy) * t);
        const nx = Math.sin(fx * t + ph) * env;
        const ny = Math.sin(fy * t + fmMod);
        ptsX[i] = cx + nx * radiusX;
        ptsY[i] = cy - ny * radiusY;
      }

      const tracePath = () => {
        ctx2d.beginPath();
        for (let i = 0; i <= samples; i++) {
          if (i === 0) ctx2d.moveTo(ptsX[i], ptsY[i]);
          else ctx2d.lineTo(ptsX[i], ptsY[i]);
        }
      };

      ctx2d.save();
      ctx2d.lineJoin = 'round';
      ctx2d.lineCap = 'round';

      // Pass 1: Wide phosphor bloom halo
      tracePath();
      ctx2d.strokeStyle = theme.glowRgba;
      ctx2d.lineWidth = 8.5;
      ctx2d.stroke();

      // Pass 2: Primary saturated phosphor beam
      tracePath();
      ctx2d.strokeStyle = theme.beamHex;
      ctx2d.lineWidth = 2.6;
      ctx2d.stroke();

      // Pass 3: White-hot electron core
      tracePath();
      ctx2d.strokeStyle = theme.coreHex;
      ctx2d.lineWidth = 1.05;
      ctx2d.stroke();

      // Scanning electron beam spot
      const headIdx = Math.floor((scanHeadT / (Math.PI * 2)) * samples);
      const hx = ptsX[headIdx];
      const hy = ptsY[headIdx];
      const spotGrad = ctx2d.createRadialGradient(hx, hy, 0.5, hx, hy, 14);
      spotGrad.addColorStop(0, '#ffffff');
      spotGrad.addColorStop(0.32, theme.beamHex);
      spotGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx2d.fillStyle = spotGrad;
      ctx2d.beginPath();
      ctx2d.arc(hx, hy, 14, 0, Math.PI * 2);
      ctx2d.fill();

      ctx2d.restore();

      frameCount++;
      if (frameCount % 6 === 0) {
        setPhaseDegHud(Math.round(((ph * 180) / Math.PI + 360) % 360));
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // AudioContext cleanup on unmount
  useEffect(() => {
    return () => {
      const rig = audioRigRef.current;
      if (rig) {
        try {
          rig.oscX.stop();
          rig.oscY.stop();
          rig.fmOsc.stop();
        } catch {
          // ignore
        }
        void rig.ctx.close();
        audioRigRef.current = null;
      }
    };
  }, []);

  const currentTheme = PHOSPHORS[phosphor];

  return (
    <section ref={sectionRef} id="oscilloscope" className="section-block oscxy-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 72 / 76 · 音频与硬件 · ANALOG XY OSCILLOSCOPE
            </div>
            <h2 className="specimen-title">
              模拟示波器利萨如荧光波形台 <span className="serif-italic">XY Oscilloscope</span>
            </h2>
          </div>
          <p className="specimen-desc">
            致敬经典实验室阴极射线示波器：真实 P31 荧光余晖衰减、蚀刻刻度网格、双轴频率比与 FM
            谐波调制，可选开启立体声双通道正弦波监听。
          </p>
        </div>

        <div
          className="oscxy-enclosure"
          style={{ '--osc-accent': currentTheme.accentHex } as React.CSSProperties}
        >
          {/* Left: Authentic CRT Bezel & Etched Graticule Viewport */}
          <div className="oscxy-crt-bay">
            <div className="oscxy-bezel-top mono">
              <span className="oscxy-model-badge">
                <Activity size={12} /> TEK-ST72 · DUAL-TRACE XY MONITOR
              </span>
              <span className="oscxy-phosphor-tag">{currentTheme.code}</span>
            </div>

            <div className="oscxy-crt-frame">
              <canvas ref={canvasRef} className="oscxy-canvas" />

              {/* Etched Internal Graticule SVG Overlay */}
              <svg
                className="oscxy-graticule"
                viewBox="0 0 500 400"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {/* 10x8 major grid divisions */}
                {Array.from({ length: 9 }, (_, idx) => {
                  const x = (idx + 1) * 50;
                  return (
                    <line
                      key={`v-${idx}`}
                      x1={x}
                      y1={0}
                      x2={x}
                      y2={400}
                      stroke={currentTheme.gridRgba}
                      strokeWidth={idx === 4 ? 1.4 : 0.8}
                    />
                  );
                })}
                {Array.from({ length: 7 }, (_, idx) => {
                  const y = (idx + 1) * 50;
                  return (
                    <line
                      key={`h-${idx}`}
                      x1={0}
                      y1={y}
                      x2={500}
                      y2={y}
                      stroke={currentTheme.gridRgba}
                      strokeWidth={idx === 3 ? 1.4 : 0.8}
                    />
                  );
                })}
                {/* Center axis micro ticks */}
                {Array.from({ length: 49 }, (_, idx) => {
                  const x = (idx + 1) * 10;
                  return (
                    <line
                      key={`tx-${idx}`}
                      x1={x}
                      y1={196}
                      x2={x}
                      y2={204}
                      stroke={currentTheme.gridRgba}
                      strokeWidth={0.9}
                    />
                  );
                })}
                {Array.from({ length: 39 }, (_, idx) => {
                  const y = (idx + 1) * 10;
                  return (
                    <line
                      key={`ty-${idx}`}
                      x1={246}
                      y1={y}
                      x2={254}
                      y2={y}
                      stroke={currentTheme.gridRgba}
                      strokeWidth={0.9}
                    />
                  );
                })}
              </svg>

              {/* CRT Glass Curvature Vignette & Specular Glare */}
              <div className="oscxy-crt-glass" aria-hidden="true" />

              {/* HUD Overlay inside CRT corner */}
              <div className="oscxy-crt-hud mono">
                <span>CH1 X: {freqX.toFixed(1)}×</span>
                <span>CH2 Y: {freqY.toFixed(1)}×</span>
                <span>Δφ: {String(phaseDegHud).padStart(3, '0')}°</span>
                <span>FM: {fmDepth}%</span>
              </div>
            </div>
          </div>

          {/* Right: Laboratory Hardware Dial Console */}
          <div className="oscxy-console">
            {/* Frequency Ratio Presets */}
            <div className="oscxy-block">
              <div className="oscxy-block-head mono">
                <Waves size={12} /> 利萨如频率比预设 · XY RATIOS
              </div>
              <div className="oscxy-preset-grid">
                {RATIO_PRESETS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`oscxy-preset-btn ${activePreset === p.id ? 'active' : ''}`}
                    onClick={() => applyPreset(p)}
                  >
                    <span className="oscxy-ratio-tag mono">{p.ratioTag}</span>
                    <span>{p.label.replace(`${p.ratioTag} `, '')}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Manual Sliders */}
            <div className="oscxy-block">
              <div className="oscxy-block-head mono">
                <Sliders size={12} /> 双通道偏转与调制 · CH1 / CH2 / FM
              </div>

              <label className="oscxy-slider">
                <span className="oscxy-slider-row">
                  <span>X 轴频率 (CH-1)</span>
                  <strong className="mono">{freqX.toFixed(1)}×</strong>
                </span>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={0.1}
                  value={freqX}
                  onChange={(e) => {
                    setFreqX(Number(e.target.value));
                    setActivePreset('custom');
                  }}
                />
              </label>

              <label className="oscxy-slider">
                <span className="oscxy-slider-row">
                  <span>Y 轴频率 (CH-2)</span>
                  <strong className="mono">{freqY.toFixed(1)}×</strong>
                </span>
                <input
                  type="range"
                  min={1}
                  max={12}
                  step={0.1}
                  value={freqY}
                  onChange={(e) => {
                    setFreqY(Number(e.target.value));
                    setActivePreset('custom');
                  }}
                />
              </label>

              <label className="oscxy-slider">
                <span className="oscxy-slider-row">
                  <span>相位漂移速度</span>
                  <strong className="mono">{driftSpeed.toFixed(2)} rad/s</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={2.5}
                  step={0.05}
                  value={driftSpeed}
                  onChange={(e) => setDriftSpeed(Number(e.target.value))}
                />
              </label>

              <label className="oscxy-slider">
                <span className="oscxy-slider-row">
                  <span>FM 谐波调制深度</span>
                  <strong className="mono">{fmDepth}%</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={fmDepth}
                  onChange={(e) => {
                    setFmDepth(Number(e.target.value));
                    setActivePreset('custom');
                  }}
                />
              </label>
            </div>

            {/* Phosphor Color & Audio Monitor */}
            <div className="oscxy-block">
              <div className="oscxy-block-head mono">
                <Eye size={12} /> 显像管荧光粉 · PHOSPHOR &amp; AUDIO
              </div>

              <div className="oscxy-phosphor-row" role="group" aria-label="荧光粉配色切换">
                {(Object.values(PHOSPHORS) as PhosphorTheme[]).map((ph) => (
                  <button
                    key={ph.id}
                    type="button"
                    className={`oscxy-phosphor-btn ${phosphor === ph.id ? 'active' : ''}`}
                    onClick={() => setPhosphor(ph.id)}
                  >
                    <span
                      className="oscxy-phosphor-dot"
                      style={{ background: ph.beamHex, boxShadow: `0 0 8px ${ph.beamHex}` }}
                    />
                    <span>{ph.label}</span>
                  </button>
                ))}
              </div>

              <div className="oscxy-action-row">
                <button
                  type="button"
                  className={`oscxy-action-btn ${isFrozen ? 'active' : ''}`}
                  onClick={() => setIsFrozen((v) => !v)}
                >
                  {isFrozen ? <Play size={14} /> : <Pause size={14} />}
                  <span>{isFrozen ? '恢复相位漂移' : '冻结当前波形'}</span>
                </button>

                <button
                  type="button"
                  className={`oscxy-audio-btn ${audioOn ? 'on' : ''}`}
                  onClick={toggleAudio}
                  aria-pressed={audioOn}
                >
                  {audioOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
                  <span>监听双通道正弦音</span>
                  <span className="oscxy-audio-led" />
                </button>
              </div>

              <div className="oscxy-audio-note mono">
                <Radio size={11} />
                <span>
                  {audioOn
                    ? '立体声监听开启：左声道 CH1 · 右声道 CH2 正弦合成'
                    : '默认静音待机，点击右侧按钮启用双声道正弦监听'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
