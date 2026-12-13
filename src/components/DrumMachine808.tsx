import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Play, Pause, RotateCcw, Sliders, Volume2, VolumeX, Zap } from 'lucide-react';
import './DrumMachine808.css';

type TrackId = 'kick' | 'snare' | 'ch' | 'oh' | 'clap' | 'tom';

interface TrackMeta {
  id: TrackId;
  nameZh: string;
  nameEn: string;
  shortTag: string;
  accent: string;
}

const TRACKS: TrackMeta[] = [
  { id: 'kick', nameZh: '底鼓', nameEn: 'KICK', shortTag: 'BD', accent: '#ff5b37' },
  { id: 'snare', nameZh: '军鼓', nameEn: 'SNARE', shortTag: 'SD', accent: '#f59e0b' },
  { id: 'ch', nameZh: '闭镲', nameEn: 'CL HAT', shortTag: 'CH', accent: '#38bdf8' },
  { id: 'oh', nameZh: '开镲', nameEn: 'OP HAT', shortTag: 'OH', accent: '#10b981' },
  { id: 'clap', nameZh: '拍手', nameEn: 'CLAP', shortTag: 'CP', accent: '#f4e8c8' },
  { id: 'tom', nameZh: '电子通鼓', nameEn: 'LO TOM', shortTag: 'LT', accent: '#fb7185' },
];

type PatternGrid = Record<TrackId, boolean[]>;

interface GroovePreset {
  id: string;
  label: string;
  subLabel: string;
  bpm: number;
  swing: number;
  grid: PatternGrid;
}

function makeSteps(indices: number[]): boolean[] {
  const row = Array<boolean>(16).fill(false);
  for (const idx of indices) {
    if (idx >= 0 && idx < 16) row[idx] = true;
  }
  return row;
}

const PRESETS: GroovePreset[] = [
  {
    id: 'techno',
    label: '电子脉冲',
    subLabel: 'Techno',
    bpm: 126,
    swing: 8,
    grid: {
      kick: makeSteps([0, 4, 8, 12]),
      snare: makeSteps([4, 12]),
      ch: makeSteps([0, 2, 3, 6, 8, 10, 11, 14]),
      oh: makeSteps([2, 10, 14]),
      clap: makeSteps([4, 12, 15]),
      tom: makeSteps([7, 13]),
    },
  },
  {
    id: 'lofi',
    label: '慵懒节奏',
    subLabel: 'Lo-Fi',
    bpm: 86,
    swing: 26,
    grid: {
      kick: makeSteps([0, 7, 10]),
      snare: makeSteps([4, 12]),
      ch: makeSteps([0, 2, 4, 6, 8, 10, 12, 14]),
      oh: makeSteps([14]),
      clap: makeSteps([12]),
      tom: makeSteps([3, 15]),
    },
  },
  {
    id: 'electro',
    label: '复古放克',
    subLabel: 'Electro',
    bpm: 114,
    swing: 16,
    grid: {
      kick: makeSteps([0, 6, 10, 14]),
      snare: makeSteps([4, 12]),
      ch: makeSteps([0, 1, 2, 4, 5, 8, 9, 10, 12, 13]),
      oh: makeSteps([3, 11]),
      clap: makeSteps([4, 12, 14]),
      tom: makeSteps([7, 15]),
    },
  },
  {
    id: 'clear',
    label: '清空节拍',
    subLabel: 'Clear',
    bpm: 120,
    swing: 0,
    grid: {
      kick: makeSteps([]),
      snare: makeSteps([]),
      ch: makeSteps([]),
      oh: makeSteps([]),
      clap: makeSteps([]),
      tom: makeSteps([]),
    },
  },
];

function cloneGrid(grid: PatternGrid): PatternGrid {
  return {
    kick: [...grid.kick],
    snare: [...grid.snare],
    ch: [...grid.ch],
    oh: [...grid.oh],
    clap: [...grid.clap],
    tom: [...grid.tom],
  };
}

function getStepGroupClass(stepIdx: number): string {
  if (stepIdx < 4) return 'dm808-grp-vermilion';
  if (stepIdx < 8) return 'dm808-grp-amber';
  if (stepIdx < 12) return 'dm808-grp-ivory';
  return 'dm808-grp-cyan';
}

export function DrumMachine808() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inViewRef = useRef<boolean>(true);

  const [grid, setGrid] = useState<PatternGrid>(() => cloneGrid(PRESETS[0].grid));
  const [activePreset, setActivePreset] = useState<string>(PRESETS[0].id);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [bpm, setBpm] = useState<number>(PRESETS[0].bpm);
  const [swing, setSwing] = useState<number>(PRESETS[0].swing);
  const [currentStep, setCurrentStep] = useState<number>(-1);
  const [muted, setMuted] = useState<Record<TrackId, boolean>>({
    kick: false,
    snare: false,
    ch: false,
    oh: false,
    clap: false,
    tom: false,
  });
  const [flashTracks, setFlashTracks] = useState<Record<TrackId, number>>({
    kick: 0,
    snare: 0,
    ch: 0,
    oh: 0,
    clap: 0,
    tom: 0,
  });

  // Live refs for audio scheduler
  const gridRef = useRef<PatternGrid>(grid);
  const bpmRef = useRef<number>(bpm);
  const swingRef = useRef<number>(swing);
  const mutedRef = useRef<Record<TrackId, boolean>>(muted);
  const isPlayingRef = useRef<boolean>(isPlaying);

  useEffect(() => {
    gridRef.current = grid;
  }, [grid]);
  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);
  useEffect(() => {
    swingRef.current = swing;
  }, [swing]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  // Web Audio nodes
  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterBusRef = useRef<GainNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const noiseBufferRef = useRef<AudioBuffer | null>(null);

  // Scheduler state
  const nextNoteTimeRef = useRef<number>(0);
  const nextStepRef = useRef<number>(0);
  const schedulerTimerRef = useRef<number | null>(null);
  const pendingUiTimersRef = useRef<number[]>([]);

  const ensureAudioContext = useCallback((): AudioContext | null => {
    if (typeof window === 'undefined') return null;
    if (!audioCtxRef.current) {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) return null;

      const ctx = new AudioCtxCtor();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -10;
      compressor.knee.value = 18;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.16;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.78;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.82;

      masterGain.connect(compressor);
      compressor.connect(analyser);
      analyser.connect(ctx.destination);

      // Shared white noise buffer for snare / clap / hi-hat synthesis
      const bufferLen = ctx.sampleRate * 1.2;
      const noiseBuf = ctx.createBuffer(1, bufferLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufferLen; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      audioCtxRef.current = ctx;
      masterBusRef.current = masterGain;
      analyserRef.current = analyser;
      noiseBufferRef.current = noiseBuf;
    }

    if (audioCtxRef.current.state === 'suspended') {
      void audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  }, []);

  const triggerSynthVoice = useCallback((track: TrackId, time: number) => {
    const ctx = audioCtxRef.current;
    const dest = masterBusRef.current;
    const noiseBuf = noiseBufferRef.current;
    if (!ctx || !dest || !noiseBuf) return;

    if (track === 'kick') {
      // TR-808 sub boom + punchy attack click
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(158, time);
      osc.frequency.exponentialRampToValueAtTime(52, time + 0.055);
      osc.frequency.exponentialRampToValueAtTime(39, time + 0.36);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(1.05, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.44);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + 0.46);

      const clickOsc = ctx.createOscillator();
      const clickGain = ctx.createGain();
      clickOsc.type = 'triangle';
      clickOsc.frequency.setValueAtTime(420, time);
      clickOsc.frequency.exponentialRampToValueAtTime(95, time + 0.018);
      clickGain.gain.setValueAtTime(0.42, time);
      clickGain.gain.exponentialRampToValueAtTime(0.001, time + 0.022);
      clickOsc.connect(clickGain);
      clickGain.connect(dest);
      clickOsc.start(time);
      clickOsc.stop(time + 0.025);
    } else if (track === 'snare') {
      // Dual resonant body + snappy high-pass noise
      const body1 = ctx.createOscillator();
      const body2 = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      body1.type = 'triangle';
      body2.type = 'sine';
      body1.frequency.setValueAtTime(205, time);
      body1.frequency.exponentialRampToValueAtTime(145, time + 0.09);
      body2.frequency.setValueAtTime(340, time);
      body2.frequency.exponentialRampToValueAtTime(220, time + 0.08);

      bodyGain.gain.setValueAtTime(0.55, time);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, time + 0.13);
      body1.connect(bodyGain);
      body2.connect(bodyGain);
      bodyGain.connect(dest);
      body1.start(time);
      body2.start(time);
      body1.stop(time + 0.14);
      body2.stop(time + 0.14);

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1650, time);
      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.68, time);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, time + 0.19);
      noise.connect(hp);
      hp.connect(noiseGain);
      noiseGain.connect(dest);
      noise.start(time);
      noise.stop(time + 0.21);
    } else if (track === 'ch' || track === 'oh') {
      // Classic 808 6-oscillator metallic square cluster + highpass
      const isOpen = track === 'oh';
      const decay = isOpen ? 0.34 : 0.055;
      const ratios = [205.3, 304.4, 369.6, 522.7, 540.0, 800.0];

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(9800, time);
      bp.Q.setValueAtTime(1.1, time);

      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(6800, time);

      const hatGain = ctx.createGain();
      hatGain.gain.setValueAtTime(0.001, time);
      hatGain.gain.linearRampToValueAtTime(isOpen ? 0.36 : 0.32, time + 0.003);
      hatGain.gain.exponentialRampToValueAtTime(0.001, time + decay);

      bp.connect(hp);
      hp.connect(hatGain);
      hatGain.connect(dest);

      for (const freq of ratios) {
        const osc = ctx.createOscillator();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, time);
        osc.connect(bp);
        osc.start(time);
        osc.stop(time + decay + 0.02);
      }

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(isOpen ? 0.18 : 0.15, time);
      nGain.gain.exponentialRampToValueAtTime(0.001, time + decay * 0.9);
      noise.connect(hp);
      noise.start(time);
      noise.stop(time + decay + 0.02);
    } else if (track === 'clap') {
      // Multi-burst handclap envelope through resonant bandpass
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuf;

      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1180, time);
      bp.Q.setValueAtTime(2.1, time);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, time);
      const bursts = [0, 0.011, 0.022, 0.034];
      bursts.forEach((offset, i) => {
        const peak = i === bursts.length - 1 ? 0.72 : 0.52;
        gain.gain.setValueAtTime(peak, time + offset);
        gain.gain.exponentialRampToValueAtTime(
          i === bursts.length - 1 ? 0.001 : 0.08,
          time + offset + (i === bursts.length - 1 ? 0.22 : 0.009)
        );
      });

      noise.connect(bp);
      bp.connect(gain);
      gain.connect(dest);
      noise.start(time);
      noise.stop(time + 0.28);
    } else if (track === 'tom') {
      // Punchy analog low-mid synth tom
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(218, time);
      osc.frequency.exponentialRampToValueAtTime(86, time + 0.22);

      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.76, time + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.27);

      osc.connect(gain);
      gain.connect(dest);
      osc.start(time);
      osc.stop(time + 0.29);
    }
  }, []);

  const flashTrack = useCallback((track: TrackId) => {
    setFlashTracks((prev) => ({ ...prev, [track]: prev[track] + 1 }));
  }, []);

  // Schedule step audio & synced UI playhead
  const scheduleStep = useCallback(
    (stepIdx: number, stepTime: number) => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;

      const curGrid = gridRef.current;
      const curMuted = mutedRef.current;
      const hitTracks: TrackId[] = [];

      for (const tr of TRACKS) {
        if (curGrid[tr.id][stepIdx] && !curMuted[tr.id]) {
          triggerSynthVoice(tr.id, stepTime);
          hitTracks.push(tr.id);
        }
      }

      const delayMs = Math.max(0, (stepTime - ctx.currentTime) * 1000);
      const tid = window.setTimeout(() => {
        if (!isPlayingRef.current) return;
        setCurrentStep(stepIdx);
        if (hitTracks.length > 0) {
          setFlashTracks((prev) => {
            const next = { ...prev };
            for (const id of hitTracks) {
              next[id] = prev[id] + 1;
            }
            return next;
          });
        }
      }, delayMs);

      pendingUiTimersRef.current.push(tid);
      if (pendingUiTimersRef.current.length > 64) {
        pendingUiTimersRef.current = pendingUiTimersRef.current.slice(-32);
      }
    },
    [triggerSynthVoice]
  );

  const stopSequencer = useCallback(() => {
    if (schedulerTimerRef.current !== null) {
      window.clearInterval(schedulerTimerRef.current);
      schedulerTimerRef.current = null;
    }
    for (const id of pendingUiTimersRef.current) {
      window.clearTimeout(id);
    }
    pendingUiTimersRef.current = [];
    setIsPlaying(false);
    setCurrentStep(-1);
  }, []);

  const togglePlay = useCallback(() => {
    if (isPlayingRef.current) {
      stopSequencer();
      return;
    }

    const ctx = ensureAudioContext();
    if (!ctx) return;

    nextStepRef.current = 0;
    nextNoteTimeRef.current = ctx.currentTime + 0.04;
    setIsPlaying(true);

    schedulerTimerRef.current = window.setInterval(() => {
      const activeCtx = audioCtxRef.current;
      if (!activeCtx) return;

      const lookahead = 0.1;
      while (nextNoteTimeRef.current < activeCtx.currentTime + lookahead) {
        const step = nextStepRef.current;
        const sixteenthSec = 60 / bpmRef.current / 4;
        const swingOffset = step % 2 === 1 ? (swingRef.current / 100) * sixteenthSec * 0.65 : 0;

        scheduleStep(step, nextNoteTimeRef.current + swingOffset);

        nextNoteTimeRef.current += sixteenthSec;
        nextStepRef.current = (step + 1) % 16;
      }
    }, 24);
  }, [ensureAudioContext, scheduleStep, stopSequencer]);

  const handleManualPad = useCallback(
    (track: TrackId) => {
      const ctx = ensureAudioContext();
      if (!ctx) return;
      triggerSynthVoice(track, ctx.currentTime + 0.005);
      flashTrack(track);
    },
    [ensureAudioContext, triggerSynthVoice, flashTrack]
  );

  const toggleStep = useCallback((track: TrackId, stepIdx: number) => {
    setGrid((prev) => {
      const nextRow = [...prev[track]];
      nextRow[stepIdx] = !nextRow[stepIdx];
      return { ...prev, [track]: nextRow };
    });
    setActivePreset('custom');
  }, []);

  const toggleMute = useCallback((track: TrackId) => {
    setMuted((prev) => ({ ...prev, [track]: !prev[track] }));
  }, []);

  const applyPreset = useCallback((preset: GroovePreset) => {
    setGrid(cloneGrid(preset.grid));
    setBpm(preset.bpm);
    setSwing(preset.swing);
    setActivePreset(preset.id);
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

  // Master mini oscilloscope Canvas 2D
  useEffect(() => {
    const canvas = scopeCanvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    let rafId = 0;
    let width = 320;
    let height = 74;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(180, Math.floor(rect.width));
      height = Math.max(58, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let waveBuffer = new Float32Array(512);
    let phase = 0;

    const render = () => {
      rafId = window.requestAnimationFrame(render);
      if (!inViewRef.current) return;

      phase += 0.04;

      // Dark phosphor scope background
      ctx2d.fillStyle = '#070a09';
      ctx2d.fillRect(0, 0, width, height);

      // Subtle scope graticule
      ctx2d.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      for (let gx = 1; gx < 8; gx++) {
        const x = (width / 8) * gx;
        ctx2d.moveTo(x, 0);
        ctx2d.lineTo(x, height);
      }
      ctx2d.moveTo(0, height * 0.5);
      ctx2d.lineTo(width, height * 0.5);
      ctx2d.stroke();

      const analyser = analyserRef.current;
      let peak = 0;

      if (analyser) {
        if (waveBuffer.length !== analyser.fftSize) {
          waveBuffer = new Float32Array(analyser.fftSize);
        }
        analyser.getFloatTimeDomainData(waveBuffer);
        for (let i = 0; i < waveBuffer.length; i++) {
          const abs = Math.abs(waveBuffer[i]);
          if (abs > peak) peak = abs;
        }
      }

      const midY = height * 0.5;
      ctx2d.save();
      ctx2d.lineJoin = 'round';
      ctx2d.lineCap = 'round';

      const hasSignal = peak > 0.006;

      // Soft outer glow pass
      ctx2d.beginPath();
      const samples = hasSignal ? Math.min(waveBuffer.length, 384) : 96;
      for (let i = 0; i < samples; i++) {
        const x = (i / (samples - 1)) * width;
        const y = hasSignal
          ? midY - Math.max(-1, Math.min(1, waveBuffer[i] * 1.35)) * (height * 0.42)
          : midY + Math.sin(i * 0.14 + phase) * 1.8 * Math.sin((i / samples) * Math.PI);
        if (i === 0) ctx2d.moveTo(x, y);
        else ctx2d.lineTo(x, y);
      }

      ctx2d.strokeStyle = hasSignal ? 'rgba(255, 91, 55, 0.36)' : 'rgba(56, 189, 248, 0.22)';
      ctx2d.lineWidth = 4.5;
      ctx2d.stroke();

      ctx2d.strokeStyle = hasSignal ? '#ff7d5c' : '#38bdf8';
      ctx2d.lineWidth = 1.65;
      ctx2d.stroke();
      ctx2d.restore();

      // Peak meter ticks on right edge
      const barCount = 8;
      const litBars = Math.min(barCount, Math.round(peak * 11));
      for (let b = 0; b < barCount; b++) {
        const bx = width - 10;
        const by = height - 8 - b * 7;
        const lit = b < litBars;
        ctx2d.fillStyle = lit
          ? b >= 6
            ? '#ff5b37'
            : b >= 4
              ? '#f59e0b'
              : '#10b981'
          : 'rgba(255, 255, 255, 0.08)';
        ctx2d.fillRect(bx, by, 5, 4);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Full cleanup on unmount
  useEffect(() => {
    return () => {
      if (schedulerTimerRef.current !== null) {
        window.clearInterval(schedulerTimerRef.current);
      }
      for (const id of pendingUiTimersRef.current) {
        window.clearTimeout(id);
      }
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, []);

  const activeStepsTotal = TRACKS.reduce(
    (sum, tr) => sum + grid[tr.id].filter(Boolean).length,
    0
  );

  return (
    <section ref={sectionRef} id="drummachine" className="section-block dm808-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 70 / 76 · 音频与硬件 · TR-808 STEP SEQUENCER
            </div>
            <h2 className="specimen-title">
              TR-808 硬件步进鼓机与节奏台 <span className="serif-italic">808 Drum Machine</span>
            </h2>
          </div>
          <p className="specimen-desc">
            受 Dieter Rams 工业设计与 Roland TR-808 启发的纯 Web Audio
            模拟合成鼓机：零外部采样，6 路实时合成音色、16 步四色分组 LED 矩阵与主总线示波器。
          </p>
        </div>

        <div className="dm808-chassis">
          {/* Top Hardware Nameplate & Transport Bar */}
          <div className="dm808-top-bar">
            <div className="dm808-brand">
              <div className="dm808-badge-row">
                <span className="dm808-model mono">RHYTHM COMPOSER ST-808</span>
                <span className="dm808-chip mono">WEB AUDIO ANALOG SYNTH</span>
              </div>
              <div className="dm808-accent-stripe" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </div>
            </div>

            <div className="dm808-transport-group">
              <button
                type="button"
                className={`dm808-play-btn ${isPlaying ? 'playing' : ''}`}
                onClick={togglePlay}
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                <span>{isPlaying ? '停止播放' : '播放节奏'}</span>
                <span className="dm808-led-dot" aria-hidden="true" />
              </button>

              <div className="dm808-readout mono" aria-label="当前速度与步进">
                <div className="dm808-readout-cell">
                  <span className="dm808-readout-label">TEMPO</span>
                  <span className="dm808-readout-val">{bpm} BPM</span>
                </div>
                <div className="dm808-readout-sep" />
                <div className="dm808-readout-cell">
                  <span className="dm808-readout-label">STEP</span>
                  <span className="dm808-readout-val">
                    {currentStep >= 0 ? String(currentStep + 1).padStart(2, '0') : '--'} / 16
                  </span>
                </div>
                <div className="dm808-readout-sep" />
                <div className="dm808-readout-cell">
                  <span className="dm808-readout-label">HITS</span>
                  <span className="dm808-readout-val">{activeStepsTotal}</span>
                </div>
              </div>
            </div>

            <div className="dm808-scope-wrap">
              <div className="dm808-scope-label mono">
                <Activity size={11} />
                <span>主总线示波 MASTER SCOPE</span>
              </div>
              <canvas ref={scopeCanvasRef} className="dm808-scope-canvas" />
            </div>
          </div>

          {/* Sliders & Groove Presets Control Strip */}
          <div className="dm808-control-strip">
            <div className="dm808-sliders">
              <label className="dm808-slider-field">
                <span className="dm808-slider-head">
                  <span>
                    <Sliders size={12} /> 速度节拍 BPM
                  </span>
                  <strong className="mono">{bpm}</strong>
                </span>
                <input
                  type="range"
                  min={70}
                  max={165}
                  step={1}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                />
              </label>

              <label className="dm808-slider-field">
                <span className="dm808-slider-head">
                  <span>
                    <Zap size={12} /> 摇摆律动 Swing
                  </span>
                  <strong className="mono">{swing}%</strong>
                </span>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={swing}
                  onChange={(e) => setSwing(Number(e.target.value))}
                />
              </label>
            </div>

            <div className="dm808-presets" role="group" aria-label="节奏预设">
              {PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`dm808-preset-btn ${activePreset === preset.id ? 'active' : ''}`}
                  onClick={() => applyPreset(preset)}
                >
                  {preset.id === 'clear' && <RotateCcw size={12} />}
                  <span>{preset.label}</span>
                  <small className="mono">{preset.subLabel}</small>
                </button>
              ))}
            </div>
          </div>

          {/* 16-Step Color-Coded LED Matrix */}
          <div className="dm808-matrix-scroll">
            <div className="dm808-matrix">
              {/* Step Ruler Header */}
              <div className="dm808-ruler-row">
                <div className="dm808-track-head-spacer mono">音色触发 PAD / 静音</div>
                <div className="dm808-step-nums">
                  {Array.from({ length: 16 }, (_, idx) => {
                    const isQuarter = idx % 4 === 0;
                    const isCurrent = currentStep === idx;
                    return (
                      <div
                        key={idx}
                        className={`dm808-step-num mono ${isQuarter ? 'quarter' : ''} ${
                          isCurrent ? 'current' : ''
                        }`}
                      >
                        <span className="dm808-playhead-pip" />
                        {String(idx + 1).padStart(2, '0')}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 6 Instrument Rows */}
              {TRACKS.map((track) => {
                const isMuted = muted[track.id];
                const flashKey = flashTracks[track.id];
                return (
                  <div
                    key={track.id}
                    className={`dm808-track-row ${isMuted ? 'is-muted' : ''}`}
                  >
                    <div className="dm808-track-controls">
                      <button
                        type="button"
                        key={`${track.id}-${flashKey}`}
                        className={`dm808-pad-btn ${flashKey > 0 ? 'hit' : ''}`}
                        style={{ '--track-accent': track.accent } as React.CSSProperties}
                        onClick={() => handleManualPad(track.id)}
                        title={`试听 ${track.nameZh} (${track.nameEn})`}
                      >
                        <span className="dm808-pad-code mono">{track.shortTag}</span>
                        <span className="dm808-pad-names">
                          <strong>{track.nameZh}</strong>
                          <small className="mono">{track.nameEn}</small>
                        </span>
                      </button>

                      <button
                        type="button"
                        className={`dm808-mute-btn ${isMuted ? 'muted' : ''}`}
                        onClick={() => toggleMute(track.id)}
                        title={isMuted ? '取消静音' : '静音此轨'}
                        aria-label={`${track.nameZh} ${isMuted ? '取消静音' : '静音'}`}
                      >
                        {isMuted ? <VolumeX size={13} /> : <Volume2 size={13} />}
                      </button>
                    </div>

                    <div className="dm808-steps-row">
                      {grid[track.id].map((active, stepIdx) => {
                        const isCur = currentStep === stepIdx;
                        return (
                          <button
                            key={stepIdx}
                            type="button"
                            className={`dm808-step-key ${getStepGroupClass(stepIdx)} ${
                              active ? 'on' : ''
                            } ${isCur ? 'playhead' : ''} ${
                              stepIdx % 4 === 0 && stepIdx > 0 ? 'beat-gap' : ''
                            }`}
                            onClick={() => toggleStep(track.id, stepIdx)}
                            aria-pressed={active}
                            aria-label={`${track.nameZh} 第 ${stepIdx + 1} 步`}
                          >
                            <span className="dm808-key-led" />
                            <span className="dm808-key-cap" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="dm808-footer-bar mono">
            <span>提示：点击左侧音色键可即时点奏试听；点击矩阵步进格编排 16 步循环节拍</span>
            <span>6-CH SYNTH · 16-STEP · SWING ENGINE</span>
          </div>
        </div>
      </div>
    </section>
  );
}
