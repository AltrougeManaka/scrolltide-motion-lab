import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import './SpectrumEQDesk.css';

interface EqBand {
  freq: number;
  label: string;
}

interface EqPreset {
  id: string;
  label: string;
  en: string;
  gains: number[];
}

const EQ_BANDS: EqBand[] = [
  { freq: 32, label: '32Hz' },
  { freq: 64, label: '64Hz' },
  { freq: 125, label: '125Hz' },
  { freq: 250, label: '250Hz' },
  { freq: 500, label: '500Hz' },
  { freq: 1000, label: '1k' },
  { freq: 2000, label: '2k' },
  { freq: 4000, label: '4k' },
  { freq: 8000, label: '8k' },
  { freq: 16000, label: '16k' },
];

const EQ_PRESETS: EqPreset[] = [
  {
    id: 'flat',
    label: '平直',
    en: 'Flat',
    gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  {
    id: 'bass',
    label: '重低音',
    en: 'Bass Boost',
    gains: [8.5, 7.0, 4.5, 1.5, -1.0, -1.5, 0.5, 2.0, 3.0, 2.0],
  },
  {
    id: 'vocal',
    label: '人声清澈',
    en: 'Vocal',
    gains: [-3.5, -2.0, 0.0, 2.0, 4.5, 5.5, 4.0, 2.5, 1.0, -1.0],
  },
  {
    id: 'radio',
    label: '广播复古',
    en: 'Radio',
    gains: [-10.0, -7.5, -3.0, 2.5, 6.0, 5.5, 3.0, -2.5, -7.0, -10.5],
  },
  {
    id: 'live',
    label: 'V 型现场',
    en: 'Live',
    gains: [6.0, 4.5, 2.0, -2.5, -4.0, -2.0, 2.5, 5.0, 6.5, 5.5],
  },
];

// Ambient chill chord progression (Fmaj7 -> Em7 -> Dm9 -> Cmaj9)
const CHORD_PROG: number[][] = [
  [174.61, 220.0, 261.63, 329.63, 392.0],
  [164.81, 196.0, 246.94, 293.66, 392.0],
  [146.83, 174.61, 220.0, 261.63, 329.63],
  [130.81, 164.81, 196.0, 246.94, 293.66],
];

const BASS_LINE: number[] = [
  43.65, 43.65, 55.0, 43.65,
  41.2, 41.2, 49.0, 41.2,
  36.71, 36.71, 43.65, 36.71,
  32.7, 32.7, 49.0, 39.2,
];

interface AudioEngine {
  ctx: AudioContext;
  inputGain: GainNode;
  filters: BiquadFilterNode[];
  analyserMain: AnalyserNode;
  analyserL: AnalyserNode;
  analyserR: AnalyserNode;
  masterGain: GainNode;
  freqData: Uint8Array<ArrayBuffer>;
  timeL: Uint8Array<ArrayBuffer>;
  timeR: Uint8Array<ArrayBuffer>;
  noiseBuffer: AudioBuffer;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function gainToEqResponse(freq: number, gains: number[]): number {
  let db = 0;
  const logF = Math.log2(freq);
  for (let i = 0; i < EQ_BANDS.length; i++) {
    const bandLog = Math.log2(EQ_BANDS[i].freq);
    const dist = logF - bandLog;
    // Gaussian approximation of peaking filter Q ~ 1.4
    const influence = Math.exp(-(dist * dist) / 0.58);
    db += gains[i] * influence;
  }
  return clamp(db, -15, 15);
}

export function SpectrumEQDesk() {
  const sectionRef = useRef<HTMLElement>(null);
  const vuCanvasRef = useRef<HTMLCanvasElement>(null);
  const specCanvasRef = useRef<HTMLCanvasElement>(null);

  const [gains, setGains] = useState<number[]>(() => [...EQ_PRESETS[4].gains]);
  const [activePreset, setActivePreset] = useState<string>('live');
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);
  const [demoSignal, setDemoSignal] = useState<boolean>(true);
  const [draggingBand, setDraggingBand] = useState<number | null>(null);
  const [hudStats, setHudStats] = useState({
    vuL: -9.4,
    vuR: -8.9,
    peakL: false,
    peakR: false,
    avgGain: 1.9,
  });

  const audioRef = useRef<AudioEngine | null>(null);
  const seqTimerRef = useRef<number | null>(null);
  const stepRef = useRef<number>(0);

  const stateRef = useRef({
    inView: true,
    gains: [...EQ_PRESETS[4].gains],
    isPlaying: false,
    muted: false,
    demoSignal: true,
    // VU meter spring physics state (0..1 scale where ~0.72 = 0dB VU, 1.0 = +3dB)
    needleL: 0.2,
    velL: 0,
    needleR: 0.2,
    velR: 0,
    peakHoldL: 0,
    peakHoldR: 0,
    // 32-bar spectrum smoothed heights & peak caps
    bars: new Float32Array(32),
    peaks: new Float32Array(32),
    peakDrops: new Float32Array(32),
    phase: 0,
    lastHudTime: 0,
  });

  stateRef.current.gains = gains;
  stateRef.current.isPlaying = isPlaying;
  stateRef.current.muted = muted;
  stateRef.current.demoSignal = demoSignal;

  const ensureAudioEngine = useCallback((): AudioEngine | null => {
    if (audioRef.current) {
      if (audioRef.current.ctx.state === 'suspended') {
        audioRef.current.ctx.resume().catch(() => {});
      }
      return audioRef.current;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const inputGain = ctx.createGain();
    inputGain.gain.value = 0.85;

    const filters: BiquadFilterNode[] = EQ_BANDS.map((band, idx) => {
      const f = ctx.createBiquadFilter();
      f.type = 'peaking';
      f.frequency.value = band.freq;
      f.Q.value = 1.4;
      f.gain.value = stateRef.current.gains[idx];
      return f;
    });

    const masterGain = ctx.createGain();
    masterGain.gain.value = stateRef.current.muted ? 0 : 0.72;

    const analyserMain = ctx.createAnalyser();
    analyserMain.fftSize = 1024;
    analyserMain.smoothingTimeConstant = 0.78;

    const splitter = ctx.createChannelSplitter(2);
    const analyserL = ctx.createAnalyser();
    analyserL.fftSize = 256;
    analyserL.smoothingTimeConstant = 0.75;

    const analyserR = ctx.createAnalyser();
    analyserR.fftSize = 256;
    analyserR.smoothingTimeConstant = 0.75;

    // Chain: inputGain -> filters[0..9] -> analyserMain -> masterGain -> destination
    // Plus analyserMain -> splitter -> analyserL / analyserR
    let prev: AudioNode = inputGain;
    for (const f of filters) {
      prev.connect(f);
      prev = f;
    }
    prev.connect(analyserMain);
    analyserMain.connect(masterGain);
    masterGain.connect(ctx.destination);

    analyserMain.connect(splitter);
    splitter.connect(analyserL, 0);
    splitter.connect(analyserR, 1);

    // Pre-generate short white noise buffer for subtle percussive hi-hat
    const noiseLen = Math.floor(ctx.sampleRate * 0.08);
    const noiseBuffer = ctx.createBuffer(1, noiseLen, ctx.sampleRate);
    const ch = noiseBuffer.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) {
      ch[i] = Math.random() * 2 - 1;
    }

    const engine: AudioEngine = {
      ctx,
      inputGain,
      filters,
      analyserMain,
      analyserL,
      analyserR,
      masterGain,
      freqData: new Uint8Array(new ArrayBuffer(analyserMain.frequencyBinCount)),
      timeL: new Uint8Array(new ArrayBuffer(analyserL.fftSize)),
      timeR: new Uint8Array(new ArrayBuffer(analyserR.fftSize)),
      noiseBuffer,
    };

    audioRef.current = engine;
    return engine;
  }, []);

  // Sync EQ faders to live BiquadFilterNodes
  useEffect(() => {
    const eng = audioRef.current;
    if (!eng) return;
    const now = eng.ctx.currentTime;
    for (let i = 0; i < eng.filters.length; i++) {
      eng.filters[i].gain.setTargetAtTime(gains[i], now, 0.025);
    }
  }, [gains]);

  // Sync mute state
  useEffect(() => {
    const eng = audioRef.current;
    if (!eng) return;
    eng.masterGain.gain.setTargetAtTime(
      muted ? 0.0001 : 0.72,
      eng.ctx.currentTime,
      0.03
    );
  }, [muted]);

  // Procedural ambient chord & bass groove step trigger
  const triggerStep = useCallback((eng: AudioEngine, step: number) => {
    const { ctx, inputGain, noiseBuffer } = eng;
    const now = ctx.currentTime;
    const chordIdx = Math.floor(step / 4) % CHORD_PROG.length;
    const subStep = step % 4;

    // 1) Warm sub + analog bass note every step
    const bassFreq = BASS_LINE[step % BASS_LINE.length];
    const bassOsc = ctx.createOscillator();
    const bassSub = ctx.createOscillator();
    const bassFilter = ctx.createBiquadFilter();
    const bassGain = ctx.createGain();
    const bassPan = ctx.createStereoPanner();

    bassOsc.type = 'sawtooth';
    bassSub.type = 'sine';
    bassOsc.frequency.setValueAtTime(bassFreq * 2, now);
    bassSub.frequency.setValueAtTime(bassFreq, now);

    bassFilter.type = 'lowpass';
    bassFilter.frequency.setValueAtTime(subStep === 0 ? 520 : 340, now);
    bassFilter.frequency.exponentialRampToValueAtTime(110, now + 0.34);

    bassGain.gain.setValueAtTime(0.001, now);
    bassGain.gain.linearRampToValueAtTime(subStep === 0 ? 0.24 : 0.16, now + 0.015);
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    bassPan.pan.setValueAtTime(subStep % 2 === 0 ? -0.14 : 0.14, now);

    bassOsc.connect(bassFilter);
    bassSub.connect(bassFilter);
    bassFilter.connect(bassGain);
    bassGain.connect(bassPan);
    bassPan.connect(inputGain);

    bassOsc.start(now);
    bassSub.start(now);
    bassOsc.stop(now + 0.42);
    bassSub.stop(now + 0.42);

    // 2) Lush stereo ambient electric-piano chord on bar downbeat
    if (subStep === 0) {
      const notes = CHORD_PROG[chordIdx];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const overtone = ctx.createOscillator();
        const gain = ctx.createGain();
        const pan = ctx.createStereoPanner();
        const filt = ctx.createBiquadFilter();

        osc.type = 'triangle';
        overtone.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        overtone.frequency.setValueAtTime(freq * 2.002, now);

        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(2400 + idx * 320, now);
        filt.frequency.exponentialRampToValueAtTime(680, now + 1.4);

        gain.gain.setValueAtTime(0.0008, now);
        gain.gain.linearRampToValueAtTime(0.052, now + 0.06 + idx * 0.018);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 1.55);

        pan.pan.setValueAtTime((idx - 2) * 0.28, now);

        osc.connect(filt);
        overtone.connect(filt);
        filt.connect(gain);
        gain.connect(pan);
        pan.connect(inputGain);

        osc.start(now + idx * 0.015);
        overtone.start(now + idx * 0.015);
        osc.stop(now + 1.62);
        overtone.stop(now + 1.62);
      });
    }

    // 3) Soft analog kick on steps 0 & 2
    if (subStep === 0 || subStep === 2) {
      const kickOsc = ctx.createOscillator();
      const kickGain = ctx.createGain();
      kickOsc.type = 'sine';
      kickOsc.frequency.setValueAtTime(118, now);
      kickOsc.frequency.exponentialRampToValueAtTime(38, now + 0.14);
      kickGain.gain.setValueAtTime(0.32, now);
      kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      kickOsc.connect(kickGain);
      kickGain.connect(inputGain);
      kickOsc.start(now);
      kickOsc.stop(now + 0.26);
    }

    // 4) Crisp stereo high-hat shimmer on off-beats + bright arp chime
    const hatSrc = ctx.createBufferSource();
    hatSrc.buffer = noiseBuffer;
    const hatFilter = ctx.createBiquadFilter();
    hatFilter.type = 'highpass';
    hatFilter.frequency.setValueAtTime(subStep % 2 === 1 ? 6200 : 8800, now);
    const hatGain = ctx.createGain();
    const hatPan = ctx.createStereoPanner();
    hatGain.gain.setValueAtTime(subStep % 2 === 1 ? 0.065 : 0.028, now);
    hatGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.065);
    hatPan.pan.setValueAtTime(subStep % 2 === 1 ? 0.32 : -0.25, now);

    hatSrc.connect(hatFilter);
    hatFilter.connect(hatGain);
    hatGain.connect(hatPan);
    hatPan.connect(inputGain);
    hatSrc.start(now);
    hatSrc.stop(now + 0.075);

    // 5) High crystalline bell overtone on step 1 & 3 (feeds 2k-8k bands)
    if (subStep === 1 || subStep === 3) {
      const notes = CHORD_PROG[chordIdx];
      const pick = notes[(step + 2) % notes.length] * 4;
      const bell = ctx.createOscillator();
      const bellGain = ctx.createGain();
      const bellPan = ctx.createStereoPanner();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(pick, now);
      bellGain.gain.setValueAtTime(0.0005, now);
      bellGain.gain.linearRampToValueAtTime(0.036, now + 0.012);
      bellGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.48);
      bellPan.pan.setValueAtTime(subStep === 1 ? -0.45 : 0.45, now);
      bell.connect(bellGain);
      bellGain.connect(bellPan);
      bellPan.connect(inputGain);
      bell.start(now);
      bell.stop(now + 0.5);
    }
  }, []);

  // Manage groove sequencer lifecycle
  useEffect(() => {
    if (!isPlaying) {
      if (seqTimerRef.current !== null) {
        window.clearInterval(seqTimerRef.current);
        seqTimerRef.current = null;
      }
      return;
    }

    const eng = ensureAudioEngine();
    if (!eng) return;

    triggerStep(eng, stepRef.current);
    stepRef.current = (stepRef.current + 1) % 16;

    seqTimerRef.current = window.setInterval(() => {
      if (!audioRef.current) return;
      triggerStep(audioRef.current, stepRef.current);
      stepRef.current = (stepRef.current + 1) % 16;
    }, 375); // ~80 BPM half-time groove (160 eighth-notes)

    return () => {
      if (seqTimerRef.current !== null) {
        window.clearInterval(seqTimerRef.current);
        seqTimerRef.current = null;
      }
    };
  }, [isPlaying, ensureAudioEngine, triggerStep]);

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      if (seqTimerRef.current !== null) {
        window.clearInterval(seqTimerRef.current);
        seqTimerRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.ctx.close().catch(() => {});
        audioRef.current = null;
      }
    };
  }, []);

  // IntersectionObserver + HiDPI Resize + Main rAF Loop for Dual VU & 32-Bar FFT
  useEffect(() => {
    const section = sectionRef.current;
    const vuCanvas = vuCanvasRef.current;
    const specCanvas = specCanvasRef.current;
    if (!section || !vuCanvas || !specCanvas) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        stateRef.current.inView = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    io.observe(section);

    let vuW = 600;
    let vuH = 190;
    let specW = 600;
    let specH = 190;

    const resizeCanvases = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      const vr = vuCanvas.getBoundingClientRect();
      vuW = Math.max(260, vr.width);
      vuH = Math.max(150, vr.height);
      vuCanvas.width = Math.round(vuW * dpr);
      vuCanvas.height = Math.round(vuH * dpr);

      const sr = specCanvas.getBoundingClientRect();
      specW = Math.max(260, sr.width);
      specH = Math.max(150, sr.height);
      specCanvas.width = Math.round(specW * dpr);
      specCanvas.height = Math.round(specH * dpr);
    };

    resizeCanvases();
    const ro = new ResizeObserver(resizeCanvases);
    ro.observe(vuCanvas);
    ro.observe(specCanvas);

    const drawSingleVU = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      w: number,
      h: number,
      level: number,
      peakLit: boolean,
      channelLabel: string
    ) => {
      ctx.save();
      ctx.translate(x, y);

      // Recessed warm-amber backlit dial window
      const r = 10;
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, r);
      ctx.clip();

      // Warm backlit tungsten radial gradient
      const bgGrad = ctx.createRadialGradient(
        w * 0.5,
        h * 0.92,
        h * 0.08,
        w * 0.5,
        h * 0.52,
        Math.max(w, h) * 0.78
      );
      bgGrad.addColorStop(0, '#ffe3a3');
      bgGrad.addColorStop(0.45, '#f0ba58');
      bgGrad.addColorStop(0.84, '#b87624');
      bgGrad.addColorStop(1, '#583412');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle paper grain / vignette corners
      const vig = ctx.createRadialGradient(
        w * 0.5,
        h * 0.55,
        w * 0.25,
        w * 0.5,
        h * 0.5,
        w * 0.72
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(18,10,4,0.48)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      // Geometry of meter arc
      const pivotX = w * 0.5;
      const pivotY = h * 1.08;
      const arcRadius = Math.min(w * 0.44, h * 0.82);
      const startAngle = -Math.PI * 0.77; // -20 dB
      const endAngle = -Math.PI * 0.23; // +3 dB
      const zeroAngle = startAngle + (endAngle - startAngle) * 0.72; // 0 dB VU

      // Main black scale arc (-20 to 0)
      ctx.strokeStyle = 'rgba(26, 18, 12, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, arcRadius, startAngle, zeroAngle);
      ctx.stroke();

      // Red overload zone arc (0 to +3 dB)
      ctx.strokeStyle = '#c81e1e';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, arcRadius, zeroAngle, endAngle);
      ctx.stroke();

      // Secondary inner percentage scale arc
      ctx.strokeStyle = 'rgba(32, 22, 14, 0.35)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, arcRadius - 11, startAngle, zeroAngle);
      ctx.stroke();

      // Scale ticks & dB labels
      const marks: { norm: number; label: string; red?: boolean }[] = [
        { norm: 0.0, label: '-20' },
        { norm: 0.16, label: '-10' },
        { norm: 0.31, label: '-7' },
        { norm: 0.44, label: '-5' },
        { norm: 0.58, label: '-3' },
        { norm: 0.66, label: '-1' },
        { norm: 0.72, label: '0' },
        { norm: 0.82, label: '+1', red: true },
        { norm: 0.91, label: '+2', red: true },
        { norm: 1.0, label: '+3', red: true },
      ];

      ctx.font = `600 ${Math.max(9, Math.round(w * 0.036))}px "JetBrains Mono", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const m of marks) {
        const ang = startAngle + (endAngle - startAngle) * m.norm;
        const innerR = arcRadius - 6;
        const outerR = arcRadius + 6;
        ctx.strokeStyle = m.red ? '#c81e1e' : 'rgba(24, 16, 10, 0.88)';
        ctx.lineWidth = m.label === '0' ? 2 : 1.3;
        ctx.beginPath();
        ctx.moveTo(pivotX + Math.cos(ang) * innerR, pivotY + Math.sin(ang) * innerR);
        ctx.lineTo(pivotX + Math.cos(ang) * outerR, pivotY + Math.sin(ang) * outerR);
        ctx.stroke();

        const labelR = arcRadius + 16;
        ctx.fillStyle = m.red ? '#b91c1c' : '#1e150c';
        ctx.fillText(
          m.label,
          pivotX + Math.cos(ang) * labelR,
          pivotY + Math.sin(ang) * labelR
        );
      }

      // Fine minor ticks
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const ang = startAngle + (endAngle - startAngle) * t;
        ctx.strokeStyle = t > 0.72 ? 'rgba(185, 28, 28, 0.55)' : 'rgba(28, 18, 10, 0.38)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(
          pivotX + Math.cos(ang) * (arcRadius - 3),
          pivotY + Math.sin(ang) * (arcRadius - 3)
        );
        ctx.lineTo(
          pivotX + Math.cos(ang) * (arcRadius + 2),
          pivotY + Math.sin(ang) * (arcRadius + 2)
        );
        ctx.stroke();
      }

      // Center VU badge text & channel marking
      ctx.fillStyle = 'rgba(24, 15, 8, 0.85)';
      ctx.font = `700 ${Math.max(13, Math.round(w * 0.068))}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillText('VU', pivotX, h * 0.62);

      ctx.font = `600 9.5px "JetBrains Mono", monospace`;
      ctx.fillStyle = 'rgba(28, 18, 10, 0.62)';
      ctx.fillText(channelLabel, pivotX, h * 0.76);

      // Peak Overload LED in top-right corner of dial
      const ledX = w - 22;
      const ledY = 18;
      ctx.fillStyle = 'rgba(24, 15, 8, 0.7)';
      ctx.font = `700 8.5px "JetBrains Mono", monospace`;
      ctx.fillText('PEAK', ledX - 24, ledY + 0.5);

      ctx.beginPath();
      ctx.arc(ledX, ledY, 5, 0, Math.PI * 2);
      ctx.fillStyle = peakLit ? '#ff2a1f' : '#3d1512';
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 1;
      ctx.stroke();

      if (peakLit) {
        const glow = ctx.createRadialGradient(ledX, ledY, 1, ledX, ledY, 15);
        glow.addColorStop(0, 'rgba(255, 62, 42, 0.95)');
        glow.addColorStop(1, 'rgba(255, 42, 24, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(ledX, ledY, 15, 0, Math.PI * 2);
        ctx.fill();
      }

      // Physical needle shadow + needle blade
      const clamped = clamp(level, 0, 1.04);
      const needleAngle = startAngle + (endAngle - startAngle) * clamped;
      const tipR = arcRadius + 10;

      // Shadow
      ctx.strokeStyle = 'rgba(24, 12, 4, 0.28)';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pivotX + 3, pivotY + 3);
      ctx.lineTo(
        pivotX + 3 + Math.cos(needleAngle) * tipR,
        pivotY + 3 + Math.sin(needleAngle) * tipR
      );
      ctx.stroke();

      // Needle shaft
      ctx.strokeStyle = '#18110c';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY);
      ctx.lineTo(
        pivotX + Math.cos(needleAngle) * tipR,
        pivotY + Math.sin(needleAngle) * tipR
      );
      ctx.stroke();

      // Vermilion needle tip accent
      ctx.strokeStyle = '#ff4b2b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(
        pivotX + Math.cos(needleAngle) * (tipR - 14),
        pivotY + Math.sin(needleAngle) * (tipR - 14)
      );
      ctx.lineTo(
        pivotX + Math.cos(needleAngle) * tipR,
        pivotY + Math.sin(needleAngle) * tipR
      );
      ctx.stroke();

      // Bottom pivot cap shroud
      const capGrad = ctx.createRadialGradient(pivotX, h + 4, 4, pivotX, h + 4, 28);
      capGrad.addColorStop(0, '#2a2d33');
      capGrad.addColorStop(1, '#090a0d');
      ctx.fillStyle = capGrad;
      ctx.beginPath();
      ctx.arc(pivotX, h + 4, 26, Math.PI, 0);
      ctx.fill();

      // Glass top sheen reflection
      const sheen = ctx.createLinearGradient(0, 0, 0, h * 0.42);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h * 0.42);

      // Recessed inner bezel frame
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(1, 1, w - 2, h - 2, r);
      ctx.stroke();

      ctx.restore();
    };

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      rafId = window.requestAnimationFrame(frame);
      if (!stateRef.current.inView) {
        lastTs = ts;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000));
      lastTs = ts;

      const s = stateRef.current;
      s.phase += dt;

      let targetL = 0;
      let targetR = 0;
      const barTargets = new Float32Array(32);

      const eng = audioRef.current;
      if (s.isPlaying && eng && !s.muted) {
        // Real live Web Audio FFT & Stereo RMS
        eng.analyserMain.getByteFrequencyData(eng.freqData);
        eng.analyserL.getByteTimeDomainData(eng.timeL);
        eng.analyserR.getByteTimeDomainData(eng.timeR);

        let sumL = 0;
        let sumR = 0;
        for (let i = 0; i < eng.timeL.length; i++) {
          const vl = (eng.timeL[i] - 128) / 128;
          const vr = (eng.timeR[i] - 128) / 128;
          sumL += vl * vl;
          sumR += vr * vr;
        }
        const rmsL = Math.sqrt(sumL / eng.timeL.length);
        const rmsR = Math.sqrt(sumR / eng.timeR.length);

        targetL = clamp(Math.pow(rmsL * 3.1, 0.72), 0, 1.02);
        targetR = clamp(Math.pow(rmsR * 3.1, 0.72), 0, 1.02);

        // Log-spaced 32 FFT bars from ~30Hz to ~16kHz
        const sr = eng.ctx.sampleRate;
        const binCount = eng.freqData.length;
        for (let b = 0; b < 32; b++) {
          const fLo = 28 * Math.pow(17500 / 28, b / 32);
          const fHi = 28 * Math.pow(17500 / 28, (b + 1) / 32);
          const idxLo = clamp(Math.floor((fLo / (sr / 2)) * binCount), 0, binCount - 1);
          const idxHi = clamp(Math.ceil((fHi / (sr / 2)) * binCount), idxLo, binCount - 1);
          let maxVal = 0;
          for (let k = idxLo; k <= idxHi; k++) {
            if (eng.freqData[k] > maxVal) maxVal = eng.freqData[k];
          }
          // Subtle perceptual tilt for higher bands so 8k-16k stays lively
          const tilt = 0.88 + (b / 31) * 0.36;
          barTargets[b] = clamp((maxVal / 255) * tilt, 0, 1);
        }
      } else if (s.demoSignal) {
        // Rich procedural test signal sculpted directly by the 10 EQ faders!
        const t = s.phase;
        const beat = Math.pow(0.5 + 0.5 * Math.sin(t * 4.2), 2.4);
        const swellL = 0.5 + 0.5 * Math.sin(t * 1.9 + 0.3);
        const swellR = 0.5 + 0.5 * Math.sin(t * 2.15 + 1.1);

        let energyL = 0;
        let energyR = 0;

        for (let b = 0; b < 32; b++) {
          const freq = 30 * Math.pow(16500 / 30, b / 31);
          const eqDb = gainToEqResponse(freq, s.gains);
          const eqMul = Math.pow(10, eqDb / 26);

          // Pink-ish harmonic music envelope + dynamic rhythmic motion
          const baseShape =
            0.46 * Math.exp(-Math.pow((b - 4) / 6.5, 2)) +
            0.34 * Math.exp(-Math.pow((b - 13) / 7.5, 2)) +
            0.26 * Math.exp(-Math.pow((b - 23) / 6.8, 2)) +
            0.14;

          const wave =
            0.68 +
            0.22 * Math.sin(t * (2.6 + b * 0.21) + b * 0.7) +
            0.16 * Math.cos(t * (5.1 - b * 0.08) + b * 1.4) +
            (b < 9 ? 0.26 * beat : 0.1 * Math.sin(t * 8.4 + b));

          const val = clamp(baseShape * wave * eqMul * 0.78, 0.02, 1);
          barTargets[b] = val;

          energyL += val * (b % 2 === 0 ? 1.08 : 0.92);
          energyR += val * (b % 2 === 1 ? 1.08 : 0.92);
        }

        targetL = clamp((energyL / 32) * (1.28 + 0.22 * swellL), 0.05, 0.98);
        targetR = clamp((energyR / 32) * (1.28 + 0.22 * swellR), 0.05, 0.98);
      } else {
        targetL = 0;
        targetR = 0;
      }

      // Spring-damper physical ballistic needles (authentic VU meter inertia)
      const stiffness = 68;
      const damping = 11.2;
      const accL = (targetL - s.needleL) * stiffness - s.velL * damping;
      s.velL += accL * dt;
      s.needleL = clamp(s.needleL + s.velL * dt, 0, 1.04);

      const accR = (targetR - s.needleR) * stiffness - s.velR * damping;
      s.velR += accR * dt;
      s.needleR = clamp(s.needleR + s.velR * dt, 0, 1.04);

      if (s.needleL > 0.82) s.peakHoldL = 0.55;
      else s.peakHoldL = Math.max(0, s.peakHoldL - dt);

      if (s.needleR > 0.82) s.peakHoldR = 0.55;
      else s.peakHoldR = Math.max(0, s.peakHoldR - dt);

      // Smooth 32-bar heights & gravity peak caps
      for (let b = 0; b < 32; b++) {
        const cur = s.bars[b];
        const tgt = barTargets[b];
        const speed = tgt > cur ? 18 : 7.5;
        s.bars[b] = cur + (tgt - cur) * Math.min(1, dt * speed);

        if (s.bars[b] >= s.peaks[b]) {
          s.peaks[b] = s.bars[b];
          s.peakDrops[b] = 0;
        } else {
          s.peakDrops[b] += dt * 0.95;
          s.peaks[b] = Math.max(s.bars[b], s.peaks[b] - s.peakDrops[b] * dt);
        }
      }

      // --- Render Dual VU Canvas ---
      const vuCtx = vuCanvas.getContext('2d');
      if (vuCtx) {
        const dpr = vuCanvas.width / vuW;
        vuCtx.save();
        vuCtx.scale(dpr, dpr);
        vuCtx.clearRect(0, 0, vuW, vuH);

        const gap = 14;
        const meterW = (vuW - gap) / 2;
        drawSingleVU(
          vuCtx,
          0,
          0,
          meterW,
          vuH,
          s.needleL,
          s.peakHoldL > 0,
          'CH-L · LEFT'
        );
        drawSingleVU(
          vuCtx,
          meterW + gap,
          0,
          meterW,
          vuH,
          s.needleR,
          s.peakHoldR > 0,
          'CH-R · RIGHT'
        );
        vuCtx.restore();
      }

      // --- Render 32-Bar FFT Spectrum Analyzer + EQ Curve Overlay ---
      const spCtx = specCanvas.getContext('2d');
      if (spCtx) {
        const dpr = specCanvas.width / specW;
        spCtx.save();
        spCtx.scale(dpr, dpr);
        spCtx.clearRect(0, 0, specW, specH);

        // Dark CRT/OLED spectrum recessed panel
        const padL = 36;
        const padR = 14;
        const padT = 16;
        const padB = 26;
        const plotW = specW - padL - padR;
        const plotH = specH - padT - padB;

        const panelBg = spCtx.createLinearGradient(0, 0, 0, specH);
        panelBg.addColorStop(0, '#0a0d12');
        panelBg.addColorStop(1, '#06080b');
        spCtx.fillStyle = panelBg;
        spCtx.fillRect(0, 0, specW, specH);

        // Horizontal dB grid lines
        spCtx.font = '500 9.5px "JetBrains Mono", monospace';
        spCtx.textAlign = 'right';
        spCtx.textBaseline = 'middle';
        const gridDb = ['+12', '+6', '0dB', '-6', '-12'];
        for (let i = 0; i < gridDb.length; i++) {
          const gy = padT + (plotH * i) / (gridDb.length - 1);
          spCtx.strokeStyle =
            i === 2 ? 'rgba(245, 158, 11, 0.22)' : 'rgba(255, 255, 255, 0.06)';
          spCtx.lineWidth = i === 2 ? 1.1 : 1;
          spCtx.beginPath();
          spCtx.moveTo(padL, gy);
          spCtx.lineTo(specW - padR, gy);
          spCtx.stroke();

          spCtx.fillStyle =
            i === 2 ? 'rgba(245, 158, 11, 0.72)' : 'rgba(152, 160, 174, 0.5)';
          spCtx.fillText(gridDb[i], padL - 6, gy);
        }

        // 32 Segmented LED Bars
        const barSlot = plotW / 32;
        const barW = Math.max(3, barSlot - 3.5);
        const segCount = 20;
        const segGap = 2;
        const segH = (plotH - segGap * (segCount - 1)) / segCount;

        for (let b = 0; b < 32; b++) {
          const bx = padL + b * barSlot + (barSlot - barW) * 0.5;
          const litSegs = Math.round(s.bars[b] * segCount);
          const peakSeg = Math.min(segCount - 1, Math.floor(s.peaks[b] * segCount));

          for (let seg = 0; seg < segCount; seg++) {
            const sy = padT + plotH - (seg + 1) * segH - seg * segGap;
            const isLit = seg < litSegs;
            const isPeak = seg === peakSeg && s.peaks[b] > 0.04;

            if (isLit || isPeak) {
              if (seg >= 16) {
                spCtx.fillStyle = isPeak ? '#ff8b70' : '#ff5b37';
              } else if (seg >= 11) {
                spCtx.fillStyle = isPeak ? '#fde047' : '#f59e0b';
              } else {
                spCtx.fillStyle = isPeak ? '#6ee7b7' : '#10b981';
              }
            } else {
              spCtx.fillStyle = 'rgba(255, 255, 255, 0.035)';
            }

            spCtx.fillRect(bx, sy, barW, Math.max(1.5, segH));
          }
        }

        // Live EQ Transfer Curve Overlay (glowing cyan spline)
        spCtx.save();
        spCtx.beginPath();
        const curveSteps = 64;
        for (let i = 0; i <= curveSteps; i++) {
          const t = i / curveSteps;
          const freq = 32 * Math.pow(16000 / 32, t);
          const db = gainToEqResponse(freq, s.gains);
          const cx = padL + t * plotW;
          const cy = padT + plotH * 0.5 - (db / 14) * (plotH * 0.45);
          if (i === 0) spCtx.moveTo(cx, cy);
          else spCtx.lineTo(cx, cy);
        }
        spCtx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        spCtx.lineWidth = 2;
        spCtx.shadowColor = 'rgba(56, 189, 248, 0.55)';
        spCtx.shadowBlur = 8;
        spCtx.stroke();
        spCtx.restore();

        // Bottom frequency ticks
        spCtx.fillStyle = 'rgba(152, 160, 174, 0.58)';
        spCtx.font = '500 9px "JetBrains Mono", monospace';
        spCtx.textAlign = 'center';
        const axisFreqs = ['32', '125', '500', '1k', '4k', '16k'];
        axisFreqs.forEach((lbl, idx) => {
          const ax = padL + (idx / (axisFreqs.length - 1)) * plotW;
          spCtx.fillText(lbl, ax, specH - 9);
        });

        spCtx.restore();
      }

      // Throttled HUD telemetry update (~10Hz)
      if (ts - s.lastHudTime > 100) {
        s.lastHudTime = ts;
        const dbL = -20 + s.needleL * 23;
        const dbR = -20 + s.needleR * 23;
        const avg = s.gains.reduce((a, b) => a + b, 0) / s.gains.length;
        setHudStats({
          vuL: Number(dbL.toFixed(1)),
          vuR: Number(dbR.toFixed(1)),
          peakL: s.peakHoldL > 0,
          peakR: s.peakHoldR > 0,
          avgGain: Number(avg.toFixed(1)),
        });
      }
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      window.cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
    };
  }, []);

  const updateBandGain = (index: number, nextGain: number) => {
    const snapped =
      Math.abs(nextGain) < 0.45 ? 0 : Math.round(clamp(nextGain, -12, 12) * 2) / 2;
    setGains((prev) => {
      if (prev[index] === snapped) return prev;
      const copy = [...prev];
      copy[index] = snapped;
      return copy;
    });
    setActivePreset('custom');
  };

  const applyPreset = (preset: EqPreset) => {
    setGains([...preset.gains]);
    setActivePreset(preset.id);
  };

  const togglePlay = () => {
    if (!isPlaying) {
      ensureAudioEngine();
      setMuted(false);
      setIsPlaying(true);
    } else {
      setIsPlaying(false);
    }
  };

  const handleFaderPointerDown = (
    idx: number,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingBand(idx);
    const rect = e.currentTarget.getBoundingClientRect();
    const norm = 1 - clamp((e.clientY - rect.top) / rect.height, 0, 1);
    updateBandGain(idx, -12 + norm * 24);
  };

  const handleFaderPointerMove = (
    idx: number,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (draggingBand !== idx) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const norm = 1 - clamp((e.clientY - rect.top) / rect.height, 0, 1);
    updateBandGain(idx, -12 + norm * 24);
  };

  const handleFaderPointerUp = (
    idx: number,
    e: React.PointerEvent<HTMLDivElement>
  ) => {
    if (draggingBand === idx) {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      setDraggingBand(null);
    }
  };

  return (
    <section
      ref={sectionRef}
      id="spectrumdesk"
      className="section-block seqd-section"
    >
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 74 / 76 · 音频与硬件 · ANALOG EQ &amp; VU CONSOLE
            </div>
            <h2 className="specimen-title">
              10 段模拟图形均衡器与 VU 指针表{' '}
              <span className="serif-italic">Analog EQ Console</span>
            </h2>
          </div>
          <p className="specimen-desc">
            母带级广电调音控制台：双通道弹簧阻尼暖光 VU 指针表、实时 Web Audio
            10 段 Peaking 均衡推子与 32 段 LED 频谱分析仪联动。拖动推子或切换预设，感受模拟电路的频响重塑。
          </p>
        </div>

        <div className="seqd-chassis">
          {/* Machined corner rack screws */}
          <span className="seqd-screw seqd-screw-tl" aria-hidden="true" />
          <span className="seqd-screw seqd-screw-tr" aria-hidden="true" />
          <span className="seqd-screw seqd-screw-bl" aria-hidden="true" />
          <span className="seqd-screw seqd-screw-br" aria-hidden="true" />

          {/* Top Console Bar: Transport + Telemetry HUD */}
          <div className="seqd-topbar">
            <div className="seqd-brand">
              <span className="seqd-led-power" />
              <span className="seqd-model mono">ST-EQ10M · MASTERING DESK</span>
              <span className="seqd-badge mono">
                {isPlaying ? 'LIVE AUDIO · WEB AUDIO' : demoSignal ? 'TEST SIGNAL · SIM' : 'STANDBY'}
              </span>
            </div>

            <div className="seqd-hud-row mono">
              <span className={`seqd-hud-chip ${hudStats.peakL ? 'is-peak' : ''}`}>
                <Gauge size={12} /> L {hudStats.vuL >= 0 ? '+' : ''}
                {hudStats.vuL.toFixed(1)} dB
              </span>
              <span className={`seqd-hud-chip ${hudStats.peakR ? 'is-peak' : ''}`}>
                <Gauge size={12} /> R {hudStats.vuR >= 0 ? '+' : ''}
                {hudStats.vuR.toFixed(1)} dB
              </span>
              <span className="seqd-hud-chip">
                <Sliders size={12} /> 均增益 {hudStats.avgGain >= 0 ? '+' : ''}
                {hudStats.avgGain.toFixed(1)} dB
              </span>
            </div>
          </div>

          {/* Meter Bridge: Dual Analog VU Meters + 32-Bar FFT Spectrum */}
          <div className="seqd-meter-bridge">
            <div className="seqd-meter-card">
              <div className="seqd-panel-label mono">
                <span>双通道模拟指针表 · ANALOG VU BRIDGE</span>
                <span className="seqd-panel-sub">0 dB = +4 dBu · SPRING DAMPED</span>
              </div>
              <div className="seqd-vu-wrap">
                <canvas
                  ref={vuCanvasRef}
                  className="seqd-vu-canvas"
                  aria-label="左右声道模拟 VU 指针表"
                />
              </div>
            </div>

            <div className="seqd-meter-card">
              <div className="seqd-panel-label mono">
                <span>32 段实时 FFT 频谱与 EQ 响应曲线 · SPECTRUM</span>
                <span className="seqd-panel-sub">32Hz – 16kHz · LOG SCALE</span>
              </div>
              <div className="seqd-spec-wrap">
                <canvas
                  ref={specCanvasRef}
                  className="seqd-spec-canvas"
                  aria-label="32 段 LED 频谱分析仪"
                />
              </div>
            </div>
          </div>

          {/* 10-Band Interactive Vertical EQ Fader Bank */}
          <div className="seqd-fader-deck">
            <div className="seqd-fader-deck-head">
              <span className="mono seqd-deck-title">
                10-BAND GRAPHIC EQUALIZER · 双击推子归零 (DOUBLE-CLICK TO 0dB)
              </span>
              <div className="seqd-presets">
                {EQ_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`seqd-preset-btn tactile-btn ${
                      activePreset === preset.id ? 'active' : ''
                    }`}
                    onClick={() => applyPreset(preset)}
                  >
                    <span>{preset.label}</span>
                    <span className="seqd-preset-en mono">{preset.en}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="seqd-faders-grid">
              {/* Left dB scale legend */}
              <div className="seqd-db-scale mono" aria-hidden="true">
                <span>+12</span>
                <span>+6</span>
                <span className="is-zero">0dB</span>
                <span>-6</span>
                <span>-12</span>
              </div>

              {EQ_BANDS.map((band, idx) => {
                const g = gains[idx];
                const pct = ((g + 12) / 24) * 100;
                const isBoost = g > 0;
                const fillHeight = Math.abs(g / 12) * 50;
                const fillBottom = isBoost ? 50 : 50 - fillHeight;

                return (
                  <div
                    key={band.freq}
                    className={`seqd-fader-col ${draggingBand === idx ? 'is-dragging' : ''}`}
                  >
                    <div
                      className={`seqd-gain-readout mono ${
                        g > 0 ? 'pos' : g < 0 ? 'neg' : ''
                      }`}
                    >
                      {g > 0 ? `+${g.toFixed(1)}` : g.toFixed(1)}
                    </div>

                    <div
                      className="seqd-track-hit"
                      role="slider"
                      tabIndex={0}
                      aria-label={`${band.label} 均衡增益`}
                      aria-valuemin={-12}
                      aria-valuemax={12}
                      aria-valuenow={g}
                      onPointerDown={(e) => handleFaderPointerDown(idx, e)}
                      onPointerMove={(e) => handleFaderPointerMove(idx, e)}
                      onPointerUp={(e) => handleFaderPointerUp(idx, e)}
                      onPointerCancel={(e) => handleFaderPointerUp(idx, e)}
                      onDoubleClick={() => updateBandGain(idx, 0)}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
                          e.preventDefault();
                          updateBandGain(idx, g + 1);
                        } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
                          e.preventDefault();
                          updateBandGain(idx, g - 1);
                        } else if (e.key === 'Home' || e.key === '0') {
                          e.preventDefault();
                          updateBandGain(idx, 0);
                        }
                      }}
                    >
                      <div className="seqd-rail">
                        <span className="seqd-detent" aria-hidden="true" />
                        <span
                          className={`seqd-rail-fill ${isBoost ? 'boost' : 'cut'}`}
                          style={{
                            height: `${fillHeight}%`,
                            bottom: `${fillBottom}%`,
                          }}
                        />
                      </div>

                      <div
                        className="seqd-cap"
                        style={{ bottom: `calc(${pct}% - 13px)` }}
                      >
                        <span className="seqd-cap-line" />
                      </div>
                    </div>

                    <div className="seqd-freq-label mono">{band.label}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Hardware Transport Controls */}
          <div className="seqd-controls-bar">
            <div className="seqd-transport-group">
              <button
                type="button"
                className={`seqd-primary-btn tactile-btn ${isPlaying ? 'playing' : ''}`}
                onClick={togglePlay}
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
                <span>{isPlaying ? '停止演示音轨' : '播放演示音轨'}</span>
              </button>

              <button
                type="button"
                className={`seqd-ctrl-btn tactile-btn ${muted ? 'is-muted' : ''}`}
                onClick={() => setMuted((m) => !m)}
                disabled={!isPlaying}
              >
                {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                <span>{muted ? '已静音' : '声音开启'}</span>
              </button>

              <button
                type="button"
                className={`seqd-ctrl-btn tactile-btn ${demoSignal && !isPlaying ? 'active' : ''}`}
                onClick={() => setDemoSignal((d) => !d)}
              >
                <Activity size={15} />
                <span>演示信号波形：{demoSignal ? '开' : '关'}</span>
              </button>
            </div>

            <button
              type="button"
              className="seqd-ctrl-btn tactile-btn"
              onClick={() => applyPreset(EQ_PRESETS[0])}
            >
              <RotateCcw size={14} />
              <span>均衡归零 (0dB)</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
