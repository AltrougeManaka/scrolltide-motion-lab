import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  Eraser,
  Keyboard,
  Play,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import './MechKeyboard.css';

type SwitchProfileId = 'thock' | 'clicky' | 'tactile';
type ColorwayId = 'obsidian' | 'retro' | 'cyber';
type KeyKind = 'alpha' | 'mod' | 'accent' | 'enter';

interface KeyDef {
  code: string;
  label: string;
  subLabel?: string;
  char?: string;
  span: number; // Grid tracks out of 50 (1u = 4 tracks)
  row: number;
  cx: number; // Center X in keycap units (0..12.5)
  cy: number; // Center Y in row units (0..3)
  kind: KeyKind;
  homing?: boolean;
  centered?: boolean;
  pitchBias: number; // Natural per-key / stabilizer pitch factor
}

interface SwitchMeta {
  id: SwitchProfileId;
  label: string;
  shortName: string;
  dotColor: string;
  force: string;
  travel: string;
  acousticNote: string;
}

interface ColorwayMeta {
  id: ColorwayId;
  label: string;
  swatches: [string, string, string];
  accentRgb: string;
  accentHue: number;
  waveStroke: string;
}

interface RippleWave {
  x: number;
  y: number;
  start: number;
  hue: number;
}

const SWITCH_PROFILES: SwitchMeta[] = [
  {
    id: 'thock',
    label: '麻将音线性轴 · Linear Thock',
    shortName: 'LINEAR THOCK',
    dotColor: '#ff5b37',
    force: '45gf 线性顺滑',
    travel: '2.0 / 3.8 mm',
    acousticNote: 'POM 定位板 · 低频共鸣麻将音',
  },
  {
    id: 'clicky',
    label: '青轴清脆段落 · Clicky Blue',
    shortName: 'CLICKY BLUE',
    dotColor: '#38bdf8',
    force: '55gf 强段落感',
    travel: '2.2 / 4.0 mm',
    acousticNote: '扭簧发声片 · 4.8kHz 清脆双段击键',
  },
  {
    id: 'tactile',
    label: '茶轴轻段落 · Tactile Brown',
    shortName: 'TACTILE BROWN',
    dotColor: '#f59e0b',
    force: '50gf 温和确认感',
    travel: '2.0 / 3.8 mm',
    acousticNote: '提前轻段落 · 温润中频回弹',
  },
];

const COLORWAYS: ColorwayMeta[] = [
  {
    id: 'obsidian',
    label: '黑曜朱红 · Obsidian Red',
    swatches: ['#1d212a', '#ff5b37', '#eef1f6'],
    accentRgb: '255, 91, 55',
    accentHue: 12,
    waveStroke: '#ff6b47',
  },
  {
    id: 'retro',
    label: '复古奶白 · Retro 1984',
    swatches: ['#efe9dc', '#d95432', '#3f766e'],
    accentRgb: '52, 211, 153',
    accentHue: 156,
    waveStroke: '#34d399',
  },
  {
    id: 'cyber',
    label: '冰川极客 · Cyber Ice',
    swatches: ['#152334', '#38bdf8', '#2dd4bf'],
    accentRgb: '56, 189, 248',
    accentHue: 198,
    waveStroke: '#38bdf8',
  },
];

const DEMO_SENTENCES = [
  'FEEL THE THOCK. CNC MOTION LAB.',
  'TACTILE SWITCHES, PURE ACOUSTICS.',
  'TYPE FAST, WATCH THE RGB RIPPLE.',
];

interface RawKeySpec {
  code: string;
  label: string;
  subLabel?: string;
  char?: string;
  span: number;
  kind?: KeyKind;
  homing?: boolean;
  centered?: boolean;
  pitchBias?: number;
}

const RAW_ROWS: RawKeySpec[][] = [
  [
    { code: 'Escape', label: 'ESC', subLabel: 'CLR', span: 5, kind: 'accent', pitchBias: 0.94 },
    { code: 'KeyQ', label: 'Q', char: 'Q', span: 4 },
    { code: 'KeyW', label: 'W', char: 'W', span: 4 },
    { code: 'KeyE', label: 'E', char: 'E', span: 4 },
    { code: 'KeyR', label: 'R', char: 'R', span: 4 },
    { code: 'KeyT', label: 'T', char: 'T', span: 4 },
    { code: 'KeyY', label: 'Y', char: 'Y', span: 4 },
    { code: 'KeyU', label: 'U', char: 'U', span: 4 },
    { code: 'KeyI', label: 'I', char: 'I', span: 4 },
    { code: 'KeyO', label: 'O', char: 'O', span: 4 },
    { code: 'KeyP', label: 'P', char: 'P', span: 4 },
    { code: 'Backspace', label: 'BKSP', subLabel: '⌫', span: 5, kind: 'mod', pitchBias: 0.87 },
  ],
  [
    { code: 'Tab', label: 'TAB', subLabel: '⇥', span: 6, kind: 'mod', pitchBias: 0.91 },
    { code: 'KeyA', label: 'A', char: 'A', span: 4 },
    { code: 'KeyS', label: 'S', char: 'S', span: 4 },
    { code: 'KeyD', label: 'D', char: 'D', span: 4 },
    { code: 'KeyF', label: 'F', char: 'F', span: 4, homing: true },
    { code: 'KeyG', label: 'G', char: 'G', span: 4 },
    { code: 'KeyH', label: 'H', char: 'H', span: 4 },
    { code: 'KeyJ', label: 'J', char: 'J', span: 4, homing: true },
    { code: 'KeyK', label: 'K', char: 'K', span: 4 },
    { code: 'KeyL', label: 'L', char: 'L', span: 4 },
    { code: 'Enter', label: 'ENTER', subLabel: '↵', span: 8, kind: 'enter', pitchBias: 0.84 },
  ],
  [
    { code: 'ShiftLeft', label: 'SHIFT', subLabel: '⇧', span: 8, kind: 'mod', pitchBias: 0.85 },
    { code: 'KeyZ', label: 'Z', char: 'Z', span: 4 },
    { code: 'KeyX', label: 'X', char: 'X', span: 4 },
    { code: 'KeyC', label: 'C', char: 'C', span: 4 },
    { code: 'KeyV', label: 'V', char: 'V', span: 4 },
    { code: 'KeyB', label: 'B', char: 'B', span: 4 },
    { code: 'KeyN', label: 'N', char: 'N', span: 4 },
    { code: 'KeyM', label: 'M', char: 'M', span: 4 },
    { code: 'Comma', label: ',', subLabel: '<', char: ',', span: 4 },
    { code: 'Period', label: '.', subLabel: '>', char: '.', span: 4 },
    { code: 'ShiftRight', label: 'SHIFT', subLabel: '⇧', span: 6, kind: 'mod', pitchBias: 0.88 },
  ],
  [
    { code: 'ControlLeft', label: 'CTRL', span: 7, kind: 'mod', pitchBias: 0.88 },
    { code: 'AltLeft', label: 'ALT', span: 6, kind: 'mod', pitchBias: 0.9 },
    { code: 'Space', label: '', char: ' ', span: 24, kind: 'alpha', centered: true, pitchBias: 0.75 },
    { code: 'MetaRight', label: 'CMD', subLabel: '⌘', span: 6, kind: 'mod', pitchBias: 0.9 },
    { code: 'Fn', label: 'FN', subLabel: 'WAVE', span: 7, kind: 'mod', pitchBias: 0.92 },
  ],
];

const KEY_ROWS: KeyDef[][] = RAW_ROWS.map((row, rowIdx) => {
  let trackCursor = 0;
  return row.map((item, colIdx) => {
    const cx = (trackCursor + item.span / 2) / 4;
    trackCursor += item.span;
    // Slight deterministic acoustic variation per key position
    const posDetune = 1 + (((rowIdx * 13 + colIdx * 7) % 9) - 4) * 0.009;
    return {
      code: item.code,
      label: item.label,
      subLabel: item.subLabel,
      char: item.char,
      span: item.span,
      row: rowIdx,
      cx,
      cy: rowIdx,
      kind: item.kind ?? 'alpha',
      homing: item.homing,
      centered: item.centered,
      pitchBias: (item.pitchBias ?? 1) * posDetune,
    };
  });
});

const ALL_KEYS: KeyDef[] = KEY_ROWS.flat();
const KEY_BY_CODE = new Map<string, KeyDef>(ALL_KEYS.map((k) => [k.code, k]));

const CHAR_TO_CODE = new Map<string, string>([
  [' ', 'Space'],
  [',', 'Comma'],
  ['.', 'Period'],
  ...ALL_KEYS.filter((k) => k.char && k.char.length === 1 && k.char !== ' ' && k.char !== ',' && k.char !== '.').map(
    (k): [string, string] => [k.char as string, k.code]
  ),
]);

function mapPhysicalCode(code: string): string | null {
  if (KEY_BY_CODE.has(code)) return code;
  if (code === 'MetaLeft') return 'MetaRight';
  if (code === 'AltRight') return 'AltLeft';
  if (code === 'ControlRight') return 'ControlLeft';
  return null;
}

function hslToRgbTuple(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;

  if (hue < 60) {
    r = c; g = x; b = 0;
  } else if (hue < 120) {
    r = x; g = c; b = 0;
  } else if (hue < 180) {
    r = 0; g = c; b = x;
  } else if (hue < 240) {
    r = 0; g = x; b = c;
  } else if (hue < 300) {
    r = x; g = 0; b = c;
  } else {
    r = c; g = 0; b = x;
  }

  return `${Math.round((r + m) * 255)}, ${Math.round((g + m) * 255)}, ${Math.round((b + m) * 255)}`;
}

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el instanceof HTMLElement && el.isContentEditable) return true;
  return false;
}

export function MechKeyboard() {
  const sectionRef = useRef<HTMLElement>(null);
  const scopeCanvasRef = useRef<HTMLCanvasElement>(null);

  const [switchProfile, setSwitchProfile] = useState<SwitchProfileId>('thock');
  const [colorway, setColorway] = useState<ColorwayId>('obsidian');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [rgbRipple, setRgbRipple] = useState(true);
  const [inView, setInView] = useState(false);
  const [isDemoRunning, setIsDemoRunning] = useState(false);

  const [oledText, setOledText] = useState('MOTION LAB // READY');
  const [pressedCodes, setPressedCodes] = useState<string[]>([]);
  const [lastKeyLabel, setLastKeyLabel] = useState('—');
  const [totalPresses, setTotalPresses] = useState(0);
  const [wpm, setWpm] = useState(0);

  // Synced refs for zero-latency event & rAF handlers
  const switchRef = useRef<SwitchProfileId>(switchProfile);
  const colorwayRef = useRef<ColorwayId>(colorway);
  const soundRef = useRef<boolean>(soundEnabled);
  const rgbRef = useRef<boolean>(rgbRipple);
  const inViewRef = useRef<boolean>(inView);
  const hasUserTypedRef = useRef<boolean>(false);

  switchRef.current = switchProfile;
  colorwayRef.current = colorway;
  soundRef.current = soundEnabled;
  rgbRef.current = rgbRipple;
  inViewRef.current = inView;

  // DOM registry for direct 60fps CSS-variable ripple illumination
  const keyElsRef = useRef<Map<string, HTMLButtonElement>>(new Map());
  const ripplesRef = useRef<RippleWave[]>([]);
  const rippleRafRef = useRef<number>(0);
  const hueCounterRef = useRef<number>(12);

  // Timing & WPM metrics
  const recentTimestampsRef = useRef<number[]>([]);
  const releaseTimersRef = useRef<Map<string, number>>(new Map());
  const demoTimersRef = useRef<number[]>([]);
  const demoIndexRef = useRef<number>(0);

  // Acoustic oscilloscope state
  const scopeRafRef = useRef<number>(0);
  const scopeEnergyRef = useRef<number>(0);
  const scopeFreqRef = useRef<number>(1);
  const scopePhaseRef = useRef<number>(0);

  // Web Audio Engine refs
  const audioRef = useRef<{
    ctx: AudioContext | null;
    master: DynamicsCompressorNode | null;
    analyser: AnalyserNode | null;
    timeData: Uint8Array<ArrayBuffer> | null;
    noiseBuffer: AudioBuffer | null;
  }>({
    ctx: null,
    master: null,
    analyser: null,
    timeData: null,
    noiseBuffer: null,
  });

  const ensureAudio = useCallback(() => {
    const store = audioRef.current;
    if (store.ctx) {
      if (store.ctx.state === 'suspended') {
        store.ctx.resume().catch(() => {});
      }
      return store;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return store;

    const ctx = new AudioCtx();
    const master = ctx.createDynamicsCompressor();
    master.threshold.setValueAtTime(-14, ctx.currentTime);
    master.knee.setValueAtTime(16, ctx.currentTime);
    master.ratio.setValueAtTime(4, ctx.currentTime);
    master.attack.setValueAtTime(0.002, ctx.currentTime);
    master.release.setValueAtTime(0.09, ctx.currentTime);

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.72;

    master.connect(analyser);
    analyser.connect(ctx.destination);

    // Pre-generate 0.16s reusable white noise buffer for transient switch clicks
    const sampleLength = Math.floor(ctx.sampleRate * 0.16);
    const noiseBuffer = ctx.createBuffer(1, sampleLength, ctx.sampleRate);
    const ch = noiseBuffer.getChannelData(0);
    for (let i = 0; i < sampleLength; i++) {
      ch[i] = Math.random() * 2 - 1;
    }

    const timeData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
    audioRef.current = { ctx, master, analyser, timeData, noiseBuffer };
    return audioRef.current;
  }, []);

  const playSwitchSound = useCallback(
    (profile: SwitchProfileId, pitchBias: number) => {
      // Always kick the visual oscilloscope pulse even if muted
      scopeEnergyRef.current = 1.0;
      scopeFreqRef.current = profile === 'clicky' ? 2.4 : profile === 'tactile' ? 1.55 : 0.95;

      if (!soundRef.current) return;
      const { ctx, master, noiseBuffer } = ensureAudio();
      if (!ctx || !master || !noiseBuffer) return;

      const now = ctx.currentTime;
      const jitter = 0.965 + Math.random() * 0.07;
      const p = pitchBias * jitter;

      if (profile === 'thock') {
        // 1. Deep resonant low-mid body thock (POM plate + PE foam)
        const bodyOsc = ctx.createOscillator();
        const bodyGain = ctx.createGain();
        bodyOsc.type = 'triangle';
        bodyOsc.frequency.setValueAtTime(225 * p, now);
        bodyOsc.frequency.exponentialRampToValueAtTime(66 * p, now + 0.048);

        bodyGain.gain.setValueAtTime(0.0001, now);
        bodyGain.gain.linearRampToValueAtTime(0.42, now + 0.003);
        bodyGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.068);

        bodyOsc.connect(bodyGain);
        bodyGain.connect(master);
        bodyOsc.start(now);
        bodyOsc.stop(now + 0.075);

        // 2. Warm damped mahjong bottom-out bandpass transient
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(690 * p, now);
        bp.Q.setValueAtTime(2.3, now);

        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.0001, now);
        nGain.gain.linearRampToValueAtTime(0.36, now + 0.0025);
        nGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.036);

        noise.connect(bp);
        bp.connect(nGain);
        nGain.connect(master);
        noise.start(now);
        noise.stop(now + 0.042);

        // 3. Soft PBT cap surface tap
        const tapNoise = ctx.createBufferSource();
        tapNoise.buffer = noiseBuffer;
        const lp = ctx.createBiquadFilter();
        lp.type = 'bandpass';
        lp.frequency.setValueAtTime(1750 * p, now);
        lp.Q.setValueAtTime(1.4, now);
        const tGain = ctx.createGain();
        tGain.gain.setValueAtTime(0.0001, now);
        tGain.gain.linearRampToValueAtTime(0.09, now + 0.0015);
        tGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.015);
        tapNoise.connect(lp);
        lp.connect(tGain);
        tGain.connect(master);
        tapNoise.start(now);
        tapNoise.stop(now + 0.02);
      } else if (profile === 'clicky') {
        // 1. Crisp high-frequency metallic click-bar snap
        const clickNoise = ctx.createBufferSource();
        clickNoise.buffer = noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.setValueAtTime(4800 * p, now);
        hp.Q.setValueAtTime(3.4, now);

        const cGain = ctx.createGain();
        cGain.gain.setValueAtTime(0.0001, now);
        cGain.gain.linearRampToValueAtTime(0.42, now + 0.001);
        cGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.013);

        clickNoise.connect(hp);
        hp.connect(cGain);
        cGain.connect(master);
        clickNoise.start(now);
        clickNoise.stop(now + 0.018);

        // 2. Metallic click jacket ping
        const pingOsc = ctx.createOscillator();
        const pingGain = ctx.createGain();
        pingOsc.type = 'square';
        pingOsc.frequency.setValueAtTime(3350 * p, now);
        pingOsc.frequency.exponentialRampToValueAtTime(1580 * p, now + 0.012);

        const pingFilter = ctx.createBiquadFilter();
        pingFilter.type = 'highpass';
        pingFilter.frequency.setValueAtTime(1800, now);

        pingGain.gain.setValueAtTime(0.0001, now);
        pingGain.gain.linearRampToValueAtTime(0.11, now + 0.001);
        pingGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.015);

        pingOsc.connect(pingFilter);
        pingFilter.connect(pingGain);
        pingGain.connect(master);
        pingOsc.start(now);
        pingOsc.stop(now + 0.018);

        // 3. Delayed (9ms) bottom-out impact
        const bottomAt = now + 0.009;
        const bNoise = ctx.createBufferSource();
        bNoise.buffer = noiseBuffer;
        const bBp = ctx.createBiquadFilter();
        bBp.type = 'bandpass';
        bBp.frequency.setValueAtTime(1450 * p, bottomAt);
        bBp.Q.setValueAtTime(1.8, bottomAt);
        const bGain = ctx.createGain();
        bGain.gain.setValueAtTime(0.0001, bottomAt);
        bGain.gain.linearRampToValueAtTime(0.24, bottomAt + 0.002);
        bGain.gain.exponentialRampToValueAtTime(0.0008, bottomAt + 0.026);
        bNoise.connect(bBp);
        bBp.connect(bGain);
        bGain.connect(master);
        bNoise.start(bottomAt);
        bNoise.stop(bottomAt + 0.032);

        const bOsc = ctx.createOscillator();
        const boGain = ctx.createGain();
        bOsc.type = 'triangle';
        bOsc.frequency.setValueAtTime(300 * p, bottomAt);
        bOsc.frequency.exponentialRampToValueAtTime(112 * p, bottomAt + 0.026);
        boGain.gain.setValueAtTime(0.0001, bottomAt);
        boGain.gain.linearRampToValueAtTime(0.18, bottomAt + 0.002);
        boGain.gain.exponentialRampToValueAtTime(0.0008, bottomAt + 0.032);
        bOsc.connect(boGain);
        boGain.connect(master);
        bOsc.start(bottomAt);
        bOsc.stop(bottomAt + 0.036);
      } else {
        // Tactile Brown: gentle tactile bump + balanced warm mid bottom-out
        const bumpNoise = ctx.createBufferSource();
        bumpNoise.buffer = noiseBuffer;
        const bumpBp = ctx.createBiquadFilter();
        bumpBp.type = 'bandpass';
        bumpBp.frequency.setValueAtTime(2250 * p, now);
        bumpBp.Q.setValueAtTime(2.4, now);
        const bumpGain = ctx.createGain();
        bumpGain.gain.setValueAtTime(0.0001, now);
        bumpGain.gain.linearRampToValueAtTime(0.2, now + 0.0018);
        bumpGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.013);
        bumpNoise.connect(bumpBp);
        bumpBp.connect(bumpGain);
        bumpGain.connect(master);
        bumpNoise.start(now);
        bumpNoise.stop(now + 0.018);

        const bumpOsc = ctx.createOscillator();
        const bumpOscGain = ctx.createGain();
        bumpOsc.type = 'sine';
        bumpOsc.frequency.setValueAtTime(920 * p, now);
        bumpOsc.frequency.exponentialRampToValueAtTime(420 * p, now + 0.013);
        bumpOscGain.gain.setValueAtTime(0.0001, now);
        bumpOscGain.gain.linearRampToValueAtTime(0.08, now + 0.0015);
        bumpOscGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.015);
        bumpOsc.connect(bumpOscGain);
        bumpOscGain.connect(master);
        bumpOsc.start(now);
        bumpOsc.stop(now + 0.018);

        // Rounded bottom-out 7ms later
        const landAt = now + 0.007;
        const landOsc = ctx.createOscillator();
        const landGain = ctx.createGain();
        landOsc.type = 'triangle';
        landOsc.frequency.setValueAtTime(260 * p, landAt);
        landOsc.frequency.exponentialRampToValueAtTime(90 * p, landAt + 0.036);
        landGain.gain.setValueAtTime(0.0001, landAt);
        landGain.gain.linearRampToValueAtTime(0.28, landAt + 0.0025);
        landGain.gain.exponentialRampToValueAtTime(0.0008, landAt + 0.044);
        landOsc.connect(landGain);
        landGain.connect(master);
        landOsc.start(landAt);
        landOsc.stop(landAt + 0.05);

        const landNoise = ctx.createBufferSource();
        landNoise.buffer = noiseBuffer;
        const landBp = ctx.createBiquadFilter();
        landBp.type = 'bandpass';
        landBp.frequency.setValueAtTime(1060 * p, landAt);
        landBp.Q.setValueAtTime(1.9, landAt);
        const lnGain = ctx.createGain();
        lnGain.gain.setValueAtTime(0.0001, landAt);
        lnGain.gain.linearRampToValueAtTime(0.24, landAt + 0.002);
        lnGain.gain.exponentialRampToValueAtTime(0.0008, landAt + 0.028);
        landNoise.connect(landBp);
        landBp.connect(lnGain);
        lnGain.connect(master);
        landNoise.start(landAt);
        landNoise.stop(landAt + 0.034);
      }
    },
    [ensureAudio]
  );

  const playUpstrokeSound = useCallback((pitchBias: number) => {
    if (!soundRef.current) return;
    const { ctx, master, noiseBuffer } = audioRef.current;
    if (!ctx || !master || !noiseBuffer || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400 * pitchBias, now);
    bp.Q.setValueAtTime(2.6, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.042, now + 0.0015);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + 0.011);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(master);
    src.start(now);
    src.stop(now + 0.015);
  }, []);

  // Self-stopping 60fps RGB/backlight ripple wave propagator
  const startRippleLoop = useCallback(() => {
    if (rippleRafRef.current) return;

    const tick = (now: number) => {
      const waves = ripplesRef.current;
      const LIFETIME_MS = 1150;
      const SPEED_U_PER_SEC = 11.4;
      const RING_WIDTH_U = 1.65;

      // Prune expired waves
      let writeIdx = 0;
      for (let i = 0; i < waves.length; i++) {
        if (now - waves[i].start < LIFETIME_MS) {
          waves[writeIdx++] = waves[i];
        }
      }
      waves.length = writeIdx;

      const els = keyElsRef.current;
      const activeTheme = COLORWAYS.find((c) => c.id === colorwayRef.current) ?? COLORWAYS[0];

      if (waves.length === 0 || !rgbRef.current) {
        els.forEach((el) => {
          el.style.setProperty('--ripple-alpha', '0');
          el.style.setProperty('--ripple-color', activeTheme.accentRgb);
        });
        rippleRafRef.current = 0;
        return;
      }

      for (let k = 0; k < ALL_KEYS.length; k++) {
        const key = ALL_KEYS[k];
        const el = els.get(key.code);
        if (!el) continue;

        let totalIntensity = 0;
        let peakWeight = 0;
        let winningHue = activeTheme.accentHue;

        for (let w = 0; w < waves.length; w++) {
          const wave = waves[w];
          const ageMs = now - wave.start;
          const ageSec = ageMs / 1000;
          const radius = ageSec * SPEED_U_PER_SEC;
          const dist = Math.hypot(key.cx - wave.x, (key.cy - wave.y) * 1.18);
          const delta = dist - radius;
          const ring = Math.exp(-(delta * delta) / (2 * RING_WIDTH_U * RING_WIDTH_U));
          const fade = Math.max(0, 1 - ageMs / LIFETIME_MS);
          const fadeSmooth = fade * fade;
          const intensity = ring * fadeSmooth;

          if (intensity > 0.008) {
            totalIntensity += intensity;
            if (intensity > peakWeight) {
              peakWeight = intensity;
              // Chromatic shift as wave radiates outward across keycaps
              winningHue = wave.hue + dist * 24 + ageSec * 45;
            }
          }
        }

        const clamped = Math.min(1, totalIntensity);
        if (clamped > 0.012) {
          el.style.setProperty('--ripple-alpha', clamped.toFixed(3));
          el.style.setProperty('--ripple-color', hslToRgbTuple(winningHue, 0.92, 0.6));
        } else {
          el.style.setProperty('--ripple-alpha', '0');
        }
      }

      rippleRafRef.current = requestAnimationFrame(tick);
    };

    rippleRafRef.current = requestAnimationFrame(tick);
  }, []);

  const spawnRipple = useCallback(
    (x: number, y: number, hueOverride?: number) => {
      if (!rgbRef.current) return;
      hueCounterRef.current = (hueCounterRef.current + 38) % 360;
      ripplesRef.current.push({
        x,
        y,
        start: performance.now(),
        hue: hueOverride ?? hueCounterRef.current,
      });
      if (ripplesRef.current.length > 12) {
        ripplesRef.current.shift();
      }
      startRippleLoop();
    },
    [startRippleLoop]
  );

  // Stop auto-typing demo helper
  const stopDemo = useCallback(() => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
    setIsDemoRunning(false);
  }, []);

  const depressKey = useCallback(
    (code: string, options?: { autoReleaseMs?: number; fromDemo?: boolean }) => {
      const keyDef = KEY_BY_CODE.get(code);
      if (!keyDef) return;

      if (!options?.fromDemo) {
        stopDemo();
      }

      // Cancel any queued auto-release for this key
      const existingTimer = releaseTimersRef.current.get(code);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
        releaseTimersRef.current.delete(code);
      }

      setPressedCodes((prev) => (prev.includes(code) ? prev : [...prev, code]));
      setLastKeyLabel(keyDef.code === 'Space' ? 'SPACE' : keyDef.label || keyDef.code);
      setTotalPresses((n) => n + 1);

      // Rolling WPM calculation (last 6 seconds window)
      const now = performance.now();
      const recent = recentTimestampsRef.current;
      recent.push(now);
      while (recent.length > 0 && now - recent[0] > 6000) {
        recent.shift();
      }
      if (recent.length >= 2) {
        const spanSec = Math.max(1.2, (now - recent[0]) / 1000);
        const charsPerMin = (recent.length / spanSec) * 60;
        setWpm(Math.min(260, Math.round(charsPerMin / 5)));
      }

      // Play authentic Web Audio mechanical switch synthesis
      playSwitchSound(switchRef.current, keyDef.pitchBias);

      // Fire propagating RGB backlight ripple wave
      if (keyDef.code === 'Fn') {
        // Special full-board twin-wave celebration
        spawnRipple(2.5, 1.5, 12);
        spawnRipple(10.0, 1.5, 195);
      } else {
        spawnRipple(keyDef.cx, keyDef.cy);
      }

      // Update embedded OLED screen buffer
      if (keyDef.code === 'Escape') {
        hasUserTypedRef.current = true;
        setOledText('');
      } else if (keyDef.code === 'Backspace') {
        hasUserTypedRef.current = true;
        setOledText((prev) => prev.slice(0, -1));
      } else if (keyDef.code === 'Enter') {
        hasUserTypedRef.current = true;
        setOledText((prev) => {
          const base = prev.trim();
          return base ? `${base} ↵ ` : '↵ ';
        });
      } else if (keyDef.code === 'Tab') {
        hasUserTypedRef.current = true;
        setOledText((prev) => (prev + '  ').slice(-42));
      } else if (keyDef.char) {
        const ch = keyDef.char;
        setOledText((prev) => {
          const seed = hasUserTypedRef.current ? prev : '';
          hasUserTypedRef.current = true;
          return (seed + ch).slice(-42);
        });
      }

      if (options?.autoReleaseMs) {
        const timerId = window.setTimeout(() => {
          setPressedCodes((prev) => prev.filter((c) => c !== code));
          releaseTimersRef.current.delete(code);
        }, options.autoReleaseMs);
        releaseTimersRef.current.set(code, timerId);
      }
    },
    [playSwitchSound, spawnRipple, stopDemo]
  );

  const releaseKey = useCallback(
    (code: string) => {
      const keyDef = KEY_BY_CODE.get(code);
      setPressedCodes((prev) => {
        if (!prev.includes(code)) return prev;
        if (keyDef) {
          playUpstrokeSound(keyDef.pitchBias);
        }
        return prev.filter((c) => c !== code);
      });
    },
    [playUpstrokeSound]
  );

  // Clear ripple glow immediately if toggled off
  useEffect(() => {
    if (!rgbRipple) {
      ripplesRef.current = [];
      const activeTheme = COLORWAYS.find((c) => c.id === colorway) ?? COLORWAYS[0];
      keyElsRef.current.forEach((el) => {
        el.style.setProperty('--ripple-alpha', '0');
        el.style.setProperty('--ripple-color', activeTheme.accentRgb);
      });
    }
  }, [rgbRipple, colorway]);

  // Observe section visibility for real physical keyboard sync
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setInView(entry.isIntersecting);
        }
      },
      { threshold: 0.16 }
    );

    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Real physical keyboard synchronization while section is visible
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!inViewRef.current) return;
      if (isEditableElement(document.activeElement)) return;

      // Preserve OS / browser / lab shortcuts like Ctrl+K, Cmd+R, Ctrl+C
      const isModifierOnly =
        e.code === 'ControlLeft' ||
        e.code === 'ControlRight' ||
        e.code === 'MetaLeft' ||
        e.code === 'MetaRight' ||
        e.code === 'AltLeft' ||
        e.code === 'AltRight';
      if ((e.ctrlKey || e.metaKey) && !isModifierOnly) return;

      const mapped = mapPhysicalCode(e.code);
      if (!mapped) return;

      // Prevent Spacebar from scrolling the page while typing on the keyboard lab
      if (e.code === 'Space' && document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
      }
      if (e.code === 'Tab') {
        e.preventDefault();
      }

      if (e.repeat && mapped !== 'Backspace' && !KEY_BY_CODE.get(mapped)?.char) {
        return;
      }

      depressKey(mapped);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const mapped = mapPhysicalCode(e.code);
      if (!mapped) return;
      releaseKey(mapped);
    };

    const clearStuckKeys = () => {
      setPressedCodes([]);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearStuckKeys);
    document.addEventListener('visibilitychange', clearStuckKeys);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearStuckKeys);
      document.removeEventListener('visibilitychange', clearStuckKeys);
    };
  }, [depressKey, releaseKey]);

  // Embedded Acoustic Mini-Oscilloscope loop (runs only while section is in view)
  useEffect(() => {
    const canvas = scopeCanvasRef.current;
    if (!canvas || !inView) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = 136;
    const height = 34;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      // Subtle center baseline
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, height / 2);
      ctx.lineTo(width, height / 2);
      ctx.stroke();

      const activeTheme = COLORWAYS.find((c) => c.id === colorwayRef.current) ?? COLORWAYS[0];
      const { analyser, timeData, ctx: audioCtx } = audioRef.current;
      const energy = scopeEnergyRef.current;
      scopeEnergyRef.current = Math.max(0, energy * 0.89 - 0.004);
      scopePhaseRef.current += 0.34;

      let hasLiveAudio = false;
      if (analyser && timeData && audioCtx && audioCtx.state === 'running' && soundRef.current) {
        analyser.getByteTimeDomainData(timeData);
        let peak = 0;
        for (let i = 0; i < timeData.length; i++) {
          const dev = Math.abs(timeData[i] - 128);
          if (dev > peak) peak = dev;
        }
        hasLiveAudio = peak > 2;
      }

      ctx.strokeStyle = activeTheme.waveStroke;
      ctx.lineWidth = 1.6;
      ctx.lineJoin = 'round';
      ctx.beginPath();

      const samples = 48;
      for (let i = 0; i < samples; i++) {
        const t = i / (samples - 1);
        const x = t * width;
        const windowEnv = Math.sin(t * Math.PI);
        let amp = 0;

        if (hasLiveAudio && timeData) {
          const idx = Math.floor(t * (timeData.length - 1));
          amp = ((timeData[idx] - 128) / 128) * 18 * windowEnv;
        } else if (energy > 0.015) {
          const freq = scopeFreqRef.current;
          const wave =
            Math.sin(t * Math.PI * 6 * freq + scopePhaseRef.current) * 0.65 +
            Math.sin(t * Math.PI * 13 * freq - scopePhaseRef.current * 1.4) * 0.35;
          amp = wave * energy * 13 * windowEnv;
        }

        const y = height / 2 + amp;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      scopeRafRef.current = requestAnimationFrame(draw);
    };

    scopeRafRef.current = requestAnimationFrame(draw);
    return () => {
      if (scopeRafRef.current) {
        cancelAnimationFrame(scopeRafRef.current);
        scopeRafRef.current = 0;
      }
    };
  }, [inView]);

  // Cleanup timers, rAFs & AudioContext on unmount
  useEffect(() => {
    const timersMap = releaseTimersRef.current;
    return () => {
      demoTimersRef.current.forEach((id) => window.clearTimeout(id));
      timersMap.forEach((id) => window.clearTimeout(id));
      timersMap.clear();
      if (rippleRafRef.current) cancelAnimationFrame(rippleRafRef.current);
      if (scopeRafRef.current) cancelAnimationFrame(scopeRafRef.current);
      if (audioRef.current.ctx) {
        audioRef.current.ctx.close().catch(() => {});
      }
    };
  }, []);

  const handleClearOled = () => {
    stopDemo();
    hasUserTypedRef.current = true;
    setOledText('');
    setLastKeyLabel('CLR');
    spawnRipple(0.6, 0, COLORWAYS.find((c) => c.id === colorway)?.accentHue ?? 12);
  };

  const handleToggleDemo = () => {
    if (isDemoRunning) {
      stopDemo();
      return;
    }

    ensureAudio();
    stopDemo();
    setIsDemoRunning(true);
    hasUserTypedRef.current = true;
    setOledText('');

    const sentence = DEMO_SENTENCES[demoIndexRef.current % DEMO_SENTENCES.length];
    demoIndexRef.current += 1;

    let elapsed = 120;
    const scheduled: number[] = [];

    for (let i = 0; i < sentence.length; i++) {
      const ch = sentence[i];
      const code = CHAR_TO_CODE.get(ch);
      if (!code) continue;

      const delay = elapsed;
      const tid = window.setTimeout(() => {
        depressKey(code, { autoReleaseMs: 88, fromDemo: true });
      }, delay);
      scheduled.push(tid);

      // Human-like variable typing cadence
      const step = ch === ' ' ? 135 : ch === '.' || ch === ',' ? 230 : 78 + ((i * 29) % 52);
      elapsed += step;
    }

    // Finish with an Enter press and celebratory ripple
    const finishTid = window.setTimeout(() => {
      depressKey('Enter', { autoReleaseMs: 120, fromDemo: true });
      setIsDemoRunning(false);
    }, elapsed + 160);
    scheduled.push(finishTid);

    demoTimersRef.current = scheduled;
  };

  const handleKeyPointerDown = (e: ReactPointerEvent<HTMLButtonElement>, code: string) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    depressKey(code);
  };

  const handleKeyPointerUp = (code: string) => {
    releaseKey(code);
  };

  const activeSwitch = SWITCH_PROFILES.find((s) => s.id === switchProfile) ?? SWITCH_PROFILES[0];
  const activeColorway = COLORWAYS.find((c) => c.id === colorway) ?? COLORWAYS[0];
  const pressedSet = new Set(pressedCodes);

  return (
    <section ref={sectionRef} id="keyboard" className="kb-section">
      <div className="wrap">
        <header className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 26 / 工业设计客制化键帽与轴体声学 · MECHANICAL KEYBOARD
            </div>
            <h2 className="specimen-title">
              机械键盘物理声学台 <span className="serif-italic">Mechanical Keys</span>
            </h2>
          </div>
          <p className="specimen-desc">
            CNC 阳极氧化铝机身与 39 颗 3D 雕刻立体键帽。实时同步你的实体机械键盘敲击，零外部音频文件纯
            Web Audio 合成麻将音 / 青轴 / 茶轴声学瞬态，并触发 60fps 扩散背光波纹。
          </p>
        </header>

        <div className="kb-workbench">
          {/* Interactive Control Deck */}
          <div className="kb-controls-panel" role="region" aria-label="客制化机械键盘控制台">
            <div className="kb-control-row">
              <div className="kb-control-group" role="group" aria-label="切换轴体声学">
                <span className="kb-group-label">轴体声学</span>
                {SWITCH_PROFILES.map((sw) => (
                  <button
                    key={sw.id}
                    type="button"
                    className={`kb-pill ${switchProfile === sw.id ? 'is-active' : ''}`}
                    onClick={(e) => {
                      if (e.detail > 0) e.currentTarget.blur();
                      setSwitchProfile(sw.id);
                      // Immediate acoustic preview click when switching switch profile
                      playSwitchSound(sw.id, 1.0);
                    }}
                    aria-pressed={switchProfile === sw.id}
                  >
                    <span className="kb-pill-dot" style={{ background: sw.dotColor }} />
                    <span>{sw.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="kb-control-row">
              <div className="kb-control-group" role="group" aria-label="切换键帽配色">
                <span className="kb-group-label">键帽配色</span>
                {COLORWAYS.map((cw) => (
                  <button
                    key={cw.id}
                    type="button"
                    className={`kb-pill ${colorway === cw.id ? 'is-active' : ''}`}
                    onClick={(e) => {
                      if (e.detail > 0) e.currentTarget.blur();
                      setColorway(cw.id);
                    }}
                    aria-pressed={colorway === cw.id}
                  >
                    <span className="kb-swatch" aria-hidden="true">
                      <i style={{ background: cw.swatches[0] }} />
                      <i style={{ background: cw.swatches[1] }} />
                      <i style={{ background: cw.swatches[2] }} />
                    </span>
                    <span>{cw.label}</span>
                  </button>
                ))}
              </div>

              <div className="kb-control-group">
                <button
                  type="button"
                  className={`kb-action-btn ${soundEnabled ? 'is-on' : ''}`}
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    setSoundEnabled((v) => !v);
                  }}
                  aria-pressed={soundEnabled}
                >
                  {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                  <span>键盘音效：{soundEnabled ? '开' : '关'}</span>
                </button>

                <button
                  type="button"
                  className={`kb-action-btn ${rgbRipple ? 'is-rgb' : ''}`}
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    setRgbRipple((v) => !v);
                  }}
                  aria-pressed={rgbRipple}
                >
                  <Sparkles size={14} />
                  <span>RGB 波纹灯效：{rgbRipple ? '开' : '关'}</span>
                </button>

                <button
                  type="button"
                  className={`kb-action-btn is-demo ${isDemoRunning ? 'is-running' : ''}`}
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleToggleDemo();
                  }}
                >
                  {isDemoRunning ? <Square size={13} /> : <Play size={13} />}
                  <span>{isDemoRunning ? '停止演示' : '自动打字演示'}</span>
                </button>

                <button
                  type="button"
                  className="kb-action-btn"
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleClearOled();
                  }}
                >
                  <Eraser size={14} />
                  <span>清空 OLED 屏幕</span>
                </button>
              </div>
            </div>
          </div>

          {/* Main 3D Extruded Aluminum Keyboard Stage */}
          <div className="kb-stage">
            <div className="kb-stage-hud">
              <div className={`kb-sync-badge ${inView ? 'is-live' : ''}`}>
                <span className="kb-sync-dot" aria-hidden="true" />
                <Keyboard size={13} />
                <span>
                  {inView
                    ? '实体键盘同步已激活 · 直接敲击物理键盘或点击键帽'
                    : '实体键盘待命 · 滚入视口自动接管敲击'}
                </span>
              </div>

              <div className="kb-hud-telemetry">
                <span className="kb-hud-chip">
                  KEY <strong>{lastKeyLabel}</strong>
                </span>
                <span className="kb-hud-chip">
                  WPM <strong>{wpm}</strong>
                </span>
                <span className="kb-hud-chip">
                  HITS <strong>{totalPresses}</strong>
                </span>
              </div>
            </div>

            <div className="kb-desk-wrap">
              <div
                className="kb-chassis"
                data-theme={colorway}
                role="application"
                aria-label="交互式客制化机械键盘"
              >
                <span className="kb-screw kb-screw--tl" aria-hidden="true" />
                <span className="kb-screw kb-screw--tr" aria-hidden="true" />
                <span className="kb-screw kb-screw--bl" aria-hidden="true" />
                <span className="kb-screw kb-screw--br" aria-hidden="true" />

                {/* Top CNC Bezel: Badge + Embedded OLED Mini-Screen + Live Acoustic Scope */}
                <div className="kb-bezel-top">
                  <div className="kb-brand-plate">
                    <div className="kb-brand-code">
                      <span className="kb-brand-led" aria-hidden="true" />
                      <span>SC-26 // CNC6063</span>
                    </div>
                    <div className="kb-brand-sub">{activeSwitch.shortName}</div>
                  </div>

                  <div className="kb-oled-window" aria-live="polite" aria-label="键盘嵌入式 OLED 屏幕">
                    <div className="kb-oled-meta">
                      <span>OLED 128×32 · {activeColorway.id.toUpperCase()}</span>
                      <span className="kb-oled-meta-accent">
                        {isDemoRunning ? 'AUTO TYPING' : soundEnabled ? 'AUDIO LIVE' : 'SILENT'}
                      </span>
                    </div>
                    <div className="kb-oled-line">
                      {oledText ? (
                        <>
                          <span>{oledText}</span>
                          <span className="kb-oled-cursor" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          <span className="kb-oled-placeholder">TYPE ON YOUR KEYBOARD...</span>
                          <span className="kb-oled-cursor" aria-hidden="true" />
                        </>
                      )}
                    </div>
                  </div>

                  <div className="kb-scope-window" aria-hidden="true">
                    <div className="kb-scope-label">
                      <span>ACOUSTIC</span>
                      <span>WAVE</span>
                    </div>
                    <canvas ref={scopeCanvasRef} className="kb-scope-canvas" />
                  </div>
                </div>

                {/* Recessed Switch Plate & 39 Sculpted 3D Keycaps */}
                <div className="kb-plate">
                  {KEY_ROWS.map((row, rowIndex) => (
                    <div key={rowIndex} className="kb-row">
                      {row.map((keyDef) => {
                        const isPressed = pressedSet.has(keyDef.code);
                        return (
                          <button
                            key={keyDef.code}
                            ref={(node) => {
                              if (node) {
                                keyElsRef.current.set(keyDef.code, node);
                              } else {
                                keyElsRef.current.delete(keyDef.code);
                              }
                            }}
                            type="button"
                            className={`kb-key ${isPressed ? 'is-pressed' : ''}`}
                            style={{ gridColumn: `span ${keyDef.span}` }}
                            data-kind={keyDef.kind}
                            data-centered={keyDef.centered ? 'true' : undefined}
                            aria-label={keyDef.code === 'Space' ? 'Spacebar' : keyDef.label}
                            onPointerDown={(e) => handleKeyPointerDown(e, keyDef.code)}
                            onPointerUp={() => handleKeyPointerUp(keyDef.code)}
                            onPointerLeave={() => handleKeyPointerUp(keyDef.code)}
                            onPointerCancel={() => handleKeyPointerUp(keyDef.code)}
                          >
                            <span className="kb-cap-face">
                              {keyDef.code === 'Space' ? (
                                <span className="kb-space-bar" aria-hidden="true" />
                              ) : (
                                <>
                                  <span className="kb-legend">{keyDef.label}</span>
                                  {keyDef.subLabel ? (
                                    <span className="kb-sublegend">{keyDef.subLabel}</span>
                                  ) : null}
                                  {keyDef.homing ? (
                                    <span className="kb-homing-bar" aria-hidden="true" />
                                  ) : null}
                                </>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Industrial Switch & Craftsmanship Spec Strip */}
            <div className="kb-spec-strip">
              <div className="kb-spec-card">
                <span className="kb-spec-k">当前轴体 · ACTIVE SWITCH</span>
                <span className="kb-spec-v">{activeSwitch.shortName}</span>
                <span className="kb-spec-hint">{activeSwitch.acousticNote}</span>
              </div>
              <div className="kb-spec-card">
                <span className="kb-spec-k">触发压力 · ACTUATION</span>
                <span className="kb-spec-v">{activeSwitch.force}</span>
                <span className="kb-spec-hint">导通 / 总行程 {activeSwitch.travel}</span>
              </div>
              <div className="kb-spec-card">
                <span className="kb-spec-k">背光波纹 · RIPPLE WAVE</span>
                <span className="kb-spec-v">{rgbRipple ? '全键 2D 欧氏径向扩散' : '已静音背光波纹'}</span>
                <span className="kb-spec-hint">按 FN 键可触发双源全盘扫光波</span>
              </div>
              <div className="kb-spec-card">
                <span className="kb-spec-k">工艺结构 · CHASSIS</span>
                <span className="kb-spec-v">CNC 6063 阳极铝 · 39 Keys</span>
                <span className="kb-spec-hint">PBT 凹面键帽 · 4px 实体按压行程</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
