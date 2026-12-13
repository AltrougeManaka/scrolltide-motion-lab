import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Cpu, Music, Radio, RotateCcw, Trash2, Waves, Zap } from 'lucide-react';
import './ModularSynthRack.css';

type JackId =
  | 'vco-fm'
  | 'vco-out'
  | 'sub-out'
  | 'vcf-in'
  | 'vcf-cv'
  | 'vcf-out'
  | 'lfo-sin'
  | 'lfo-sqr'
  | 'main-in';

type JackDir = 'in' | 'out';
type JackSignal = 'audio' | 'cv';
type VcoWave = 'sawtooth' | 'square' | 'triangle';

interface JackMeta {
  id: JackId;
  label: string;
  dir: JackDir;
  signal: JackSignal;
}

interface PatchCable {
  id: string;
  from: JackId; // always 'out'
  to: JackId; // always 'in'
  color: string;
}

interface PatchPreset {
  id: string;
  label: string;
  subLabel: string;
  wave: VcoWave;
  tune: number;
  detune: number;
  cutoff: number;
  reso: number;
  lfoRate: number;
  lfoDepth: number;
  release: number;
  cables: PatchCable[];
}

const JACKS: Record<JackId, JackMeta> = {
  'vco-fm': { id: 'vco-fm', label: 'FM IN', dir: 'in', signal: 'cv' },
  'vco-out': { id: 'vco-out', label: 'VCO OUT', dir: 'out', signal: 'audio' },
  'sub-out': { id: 'sub-out', label: 'SUB OUT', dir: 'out', signal: 'audio' },
  'vcf-in': { id: 'vcf-in', label: 'AUDIO IN', dir: 'in', signal: 'audio' },
  'vcf-cv': { id: 'vcf-cv', label: 'CUTOFF CV', dir: 'in', signal: 'cv' },
  'vcf-out': { id: 'vcf-out', label: 'LPF OUT', dir: 'out', signal: 'audio' },
  'lfo-sin': { id: 'lfo-sin', label: 'LFO SIN', dir: 'out', signal: 'cv' },
  'lfo-sqr': { id: 'lfo-sqr', label: 'LFO SQR', dir: 'out', signal: 'cv' },
  'main-in': { id: 'main-in', label: 'MAIN IN', dir: 'in', signal: 'audio' },
};

const CABLE_COLORS = ['#ff5b37', '#38bdf8', '#f59e0b', '#10b981', '#fb7185', '#e2e8f0'];

const PATCH_PRESETS: PatchPreset[] = [
  {
    id: 'acid',
    label: '经典酸音',
    subLabel: 'Bass',
    wave: 'sawtooth',
    tune: -12,
    detune: 12,
    cutoff: 680,
    reso: 10.5,
    lfoRate: 3.1,
    lfoDepth: 68,
    release: 0.35,
    cables: [
      { id: 'c-acid-1', from: 'vco-out', to: 'vcf-in', color: '#ff5b37' },
      { id: 'c-acid-2', from: 'vcf-out', to: 'main-in', color: '#10b981' },
      { id: 'c-acid-3', from: 'lfo-sin', to: 'vcf-cv', color: '#38bdf8' },
    ],
  },
  {
    id: 'pad',
    label: '空间颤音',
    subLabel: 'Pad',
    wave: 'triangle',
    tune: 0,
    detune: 28,
    cutoff: 2300,
    reso: 2.8,
    lfoRate: 4.5,
    lfoDepth: 34,
    release: 1.25,
    cables: [
      { id: 'c-pad-1', from: 'vco-out', to: 'vcf-in', color: '#ff5b37' },
      { id: 'c-pad-2', from: 'sub-out', to: 'vcf-in', color: '#f59e0b' },
      { id: 'c-pad-3', from: 'vcf-out', to: 'main-in', color: '#10b981' },
      { id: 'c-pad-4', from: 'lfo-sin', to: 'vco-fm', color: '#38bdf8' },
    ],
  },
  {
    id: 'lead',
    label: '脉冲打击',
    subLabel: 'Lead',
    wave: 'square',
    tune: 0,
    detune: 16,
    cutoff: 1380,
    reso: 6.8,
    lfoRate: 7.4,
    lfoDepth: 74,
    release: 0.24,
    cables: [
      { id: 'c-lead-1', from: 'vco-out', to: 'vcf-in', color: '#ff5b37' },
      { id: 'c-lead-2', from: 'vcf-out', to: 'main-in', color: '#10b981' },
      { id: 'c-lead-3', from: 'lfo-sqr', to: 'vcf-cv', color: '#f59e0b' },
      { id: 'c-lead-4', from: 'lfo-sqr', to: 'vco-fm', color: '#38bdf8' },
    ],
  },
];

interface KeyDef {
  note: string;
  zh: string;
  hz: number;
}

const KEYS: KeyDef[] = [
  { note: 'C3', zh: 'Do', hz: 130.81 },
  { note: 'D3', zh: 'Re', hz: 146.83 },
  { note: 'E3', zh: 'Mi', hz: 164.81 },
  { note: 'F3', zh: 'Fa', hz: 174.61 },
  { note: 'G3', zh: 'Sol', hz: 196.0 },
  { note: 'A3', zh: 'La', hz: 220.0 },
  { note: 'B3', zh: 'Si', hz: 246.94 },
  { note: 'C4', zh: 'Do+', hz: 261.63 },
];

interface KnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  displayValue: string;
  accent?: string;
  onChange: (val: number) => void;
}

function RotaryKnob({
  label,
  value,
  min,
  max,
  step = 1,
  displayValue,
  accent = '#ff5b37',
  onChange,
}: KnobProps) {
  const dragStartRef = useRef<{ y: number; startVal: number } | null>(null);
  const norm = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const deg = -135 + norm * 270;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { y: e.clientY, startVal: value };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    const dy = dragStartRef.current.y - e.clientY;
    const range = max - min;
    const raw = dragStartRef.current.startVal + (dy / 120) * range;
    const snapped = Math.round(raw / step) * step;
    const clamped = Math.max(min, Math.min(max, Number(snapped.toFixed(4))));
    onChange(clamped);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <div className="msr-knob-wrap">
      <div
        className="msr-knob-dial"
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        style={{ '--knob-accent': accent } as React.CSSProperties}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(Math.min(max, Number((value + step).toFixed(4))));
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(Math.max(min, Number((value - step).toFixed(4))));
          }
        }}
        title={`${label}：上下拖拽旋转旋钮`}
      >
        <div
          className="msr-knob-cap"
          style={{ transform: `rotate(${deg.toFixed(1)}deg)` }}
        >
          <span className="msr-knob-pointer" />
        </div>
      </div>
      <span className="msr-knob-label">{label}</span>
      <span className="msr-knob-val mono">{displayValue}</span>
    </div>
  );
}

interface SynthAudioGraph {
  ctx: AudioContext;
  vco1: OscillatorNode;
  vco2: OscillatorNode;
  subOsc: OscillatorNode;
  vcoOut: GainNode;
  subOut: GainNode;
  vcfFilter: BiquadFilterNode;
  vcfOut: GainNode;
  lfoSin: OscillatorNode;
  lfoSqr: OscillatorNode;
  lfoSinCutoffGain: GainNode;
  lfoSqrCutoffGain: GainNode;
  lfoSinFmGain: GainNode;
  lfoSqrFmGain: GainNode;
  mainInBus: GainNode;
  ampEnv: GainNode;
  masterGain: GainNode;
  analyser: AnalyserNode;
}

interface Point {
  x: number;
  y: number;
}

function buildCatenaryPath(p1: Point, p2: Point): string {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);
  const sag = Math.min(138, 36 + dist * 0.3);
  const cx1 = p1.x + dx * 0.28;
  const cy1 = Math.max(p1.y, p2.y) + sag;
  const cx2 = p1.x + dx * 0.72;
  const cy2 = Math.max(p1.y, p2.y) + sag;
  return `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${cx1.toFixed(1)} ${cy1.toFixed(1)}, ${cx2.toFixed(1)} ${cy2.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
}

export function ModularSynthRack() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const rackStageRef = useRef<HTMLDivElement | null>(null);
  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const jackBtnRefs = useRef<Partial<Record<JackId, HTMLButtonElement | null>>>({});
  const inViewRef = useRef<boolean>(true);

  // Patch & Synth Parameters
  const [activePreset, setActivePreset] = useState<string>(PATCH_PRESETS[0].id);
  const [wave, setWave] = useState<VcoWave>(PATCH_PRESETS[0].wave);
  const [tune, setTune] = useState<number>(PATCH_PRESETS[0].tune);
  const [detune, setDetune] = useState<number>(PATCH_PRESETS[0].detune);
  const [cutoff, setCutoff] = useState<number>(PATCH_PRESETS[0].cutoff);
  const [reso, setReso] = useState<number>(PATCH_PRESETS[0].reso);
  const [lfoRate, setLfoRate] = useState<number>(PATCH_PRESETS[0].lfoRate);
  const [lfoDepth, setLfoDepth] = useState<number>(PATCH_PRESETS[0].lfoDepth);
  const [release, setRelease] = useState<number>(PATCH_PRESETS[0].release);
  const [volume, setVolume] = useState<number>(72);
  const [cables, setCables] = useState<PatchCable[]>(PATCH_PRESETS[0].cables);

  // Interactive patching state
  const [pendingJack, setPendingJack] = useState<JackId | null>(null);
  const [pointerPos, setPointerPos] = useState<Point | null>(null);
  const [jackCoords, setJackCoords] = useState<Partial<Record<JackId, Point>>>({});
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 960, h: 360 });

  // Keyboard & Hold state
  const [activeNote, setActiveNote] = useState<string | null>(null);
  const [holdMode, setHoldMode] = useState<boolean>(false);
  const [lfoBlink, setLfoBlink] = useState<boolean>(false);

  const audioGraphRef = useRef<SynthAudioGraph | null>(null);
  const baseHzRef = useRef<number>(KEYS[0].hz);
  const cableCounterRef = useRef<number>(10);

  // Check if audio signal currently reaches MAIN IN
  const hasAudioRoute = useMemo(() => {
    const directVco = cables.some(
      (c) => (c.from === 'vco-out' || c.from === 'sub-out') && c.to === 'main-in'
    );
    const viaVcf =
      cables.some((c) => (c.from === 'vco-out' || c.from === 'sub-out') && c.to === 'vcf-in') &&
      cables.some((c) => c.from === 'vcf-out' && c.to === 'main-in');
    return directVco || viaVcf;
  }, [cables]);

  // Measure jack socket centers relative to rackStageRef
  const measureJacks = useCallback(() => {
    const stage = rackStageRef.current;
    if (!stage) return;
    const sRect = stage.getBoundingClientRect();
    setStageSize({ w: sRect.width, h: sRect.height });
    const nextCoords: Partial<Record<JackId, Point>> = {};
    (Object.keys(JACKS) as JackId[]).forEach((id) => {
      const btn = jackBtnRefs.current[id];
      if (!btn) return;
      const bRect = btn.getBoundingClientRect();
      nextCoords[id] = {
        x: bRect.left - sRect.left + bRect.width * 0.5,
        y: bRect.top - sRect.top + bRect.height * 0.5,
      };
    });
    setJackCoords(nextCoords);
  }, []);

  useEffect(() => {
    measureJacks();
    const stage = rackStageRef.current;
    if (!stage) return;
    const ro = new ResizeObserver(measureJacks);
    ro.observe(stage);
    window.addEventListener('resize', measureJacks);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureJacks);
    };
  }, [measureJacks]);

  // LFO Visual LED blink pulse
  useEffect(() => {
    const periodMs = Math.max(70, Math.round(500 / Math.max(0.2, lfoRate)));
    const timer = window.setInterval(() => {
      if (inViewRef.current) {
        setLfoBlink((v) => !v);
      }
    }, periodMs);
    return () => window.clearInterval(timer);
  }, [lfoRate]);

  // Rewire live Web Audio graph to match active patch cables
  const rewireAudioGraph = useCallback((graph: SynthAudioGraph, activeCables: PatchCable[]) => {
    const safeDisconnect = (node: AudioNode) => {
      try {
        node.disconnect();
      } catch {
        // ignore if not connected
      }
    };

    safeDisconnect(graph.vcoOut);
    safeDisconnect(graph.subOut);
    safeDisconnect(graph.vcfOut);
    safeDisconnect(graph.lfoSinCutoffGain);
    safeDisconnect(graph.lfoSqrCutoffGain);
    safeDisconnect(graph.lfoSinFmGain);
    safeDisconnect(graph.lfoSqrFmGain);

    for (const cable of activeCables) {
      if (cable.from === 'vco-out' && cable.to === 'vcf-in') {
        graph.vcoOut.connect(graph.vcfFilter);
      } else if (cable.from === 'vco-out' && cable.to === 'main-in') {
        graph.vcoOut.connect(graph.mainInBus);
      } else if (cable.from === 'sub-out' && cable.to === 'vcf-in') {
        graph.subOut.connect(graph.vcfFilter);
      } else if (cable.from === 'sub-out' && cable.to === 'main-in') {
        graph.subOut.connect(graph.mainInBus);
      } else if (cable.from === 'vcf-out' && cable.to === 'main-in') {
        graph.vcfOut.connect(graph.mainInBus);
      } else if (cable.from === 'lfo-sin' && cable.to === 'vcf-cv') {
        graph.lfoSinCutoffGain.connect(graph.vcfFilter.frequency);
      } else if (cable.from === 'lfo-sqr' && cable.to === 'vcf-cv') {
        graph.lfoSqrCutoffGain.connect(graph.vcfFilter.frequency);
      } else if (cable.from === 'lfo-sin' && cable.to === 'vco-fm') {
        graph.lfoSinFmGain.connect(graph.vco1.frequency);
        graph.lfoSinFmGain.connect(graph.vco2.frequency);
      } else if (cable.from === 'lfo-sqr' && cable.to === 'vco-fm') {
        graph.lfoSqrFmGain.connect(graph.vco1.frequency);
        graph.lfoSqrFmGain.connect(graph.vco2.frequency);
      }
    }
  }, []);

  const syncGraphParams = useCallback(
    (
      graph: SynthAudioGraph,
      hz: number,
      w: VcoWave,
      tn: number,
      dt: number,
      co: number,
      rq: number,
      lr: number,
      ld: number,
      vol: number
    ) => {
      const t = graph.ctx.currentTime;
      const tunedHz = hz * Math.pow(2, tn / 12);
      graph.vco1.type = w;
      graph.vco2.type = w;
      graph.vco1.frequency.setTargetAtTime(tunedHz, t, 0.015);
      graph.vco2.frequency.setTargetAtTime(tunedHz, t, 0.015);
      graph.vco1.detune.setTargetAtTime(-dt * 0.5, t, 0.02);
      graph.vco2.detune.setTargetAtTime(dt * 0.5, t, 0.02);
      graph.subOsc.frequency.setTargetAtTime(tunedHz * 0.5, t, 0.015);

      graph.vcfFilter.frequency.setTargetAtTime(co, t, 0.02);
      graph.vcfFilter.Q.setTargetAtTime(rq, t, 0.02);

      graph.lfoSin.frequency.setTargetAtTime(lr, t, 0.02);
      graph.lfoSqr.frequency.setTargetAtTime(lr, t, 0.02);

      const depthNorm = ld / 100;
      const cutoffModAmt = depthNorm * Math.min(2800, co * 0.85 + 240);
      const fmModAmt = depthNorm * 28;
      graph.lfoSinCutoffGain.gain.setTargetAtTime(cutoffModAmt, t, 0.02);
      graph.lfoSqrCutoffGain.gain.setTargetAtTime(cutoffModAmt * 0.72, t, 0.02);
      graph.lfoSinFmGain.gain.setTargetAtTime(fmModAmt, t, 0.02);
      graph.lfoSqrFmGain.gain.setTargetAtTime(fmModAmt * 0.75, t, 0.02);

      graph.masterGain.gain.setTargetAtTime((vol / 100) * 0.55, t, 0.02);
    },
    []
  );

  const ensureAudioGraph = useCallback((): SynthAudioGraph | null => {
    if (typeof window === 'undefined') return null;
    if (!audioGraphRef.current) {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) return null;

      const ctx = new AudioCtxCtor();

      const vco1 = ctx.createOscillator();
      const vco2 = ctx.createOscillator();
      const subOsc = ctx.createOscillator();
      subOsc.type = 'square';

      const vcoOut = ctx.createGain();
      vcoOut.gain.value = 0.42;
      const subOut = ctx.createGain();
      subOut.gain.value = 0.34;

      vco1.connect(vcoOut);
      vco2.connect(vcoOut);
      subOsc.connect(subOut);

      const vcfFilter = ctx.createBiquadFilter();
      vcfFilter.type = 'lowpass';
      const vcfOut = ctx.createGain();
      vcfOut.gain.value = 0.95;
      vcfFilter.connect(vcfOut);

      const lfoSin = ctx.createOscillator();
      lfoSin.type = 'sine';
      const lfoSqr = ctx.createOscillator();
      lfoSqr.type = 'square';

      const lfoSinCutoffGain = ctx.createGain();
      const lfoSqrCutoffGain = ctx.createGain();
      const lfoSinFmGain = ctx.createGain();
      const lfoSqrFmGain = ctx.createGain();

      lfoSin.connect(lfoSinCutoffGain);
      lfoSin.connect(lfoSinFmGain);
      lfoSqr.connect(lfoSqrCutoffGain);
      lfoSqr.connect(lfoSqrFmGain);

      const mainInBus = ctx.createGain();
      mainInBus.gain.value = 1;

      const ampEnv = ctx.createGain();
      ampEnv.gain.value = 0.0001;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.4;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.8;

      mainInBus.connect(ampEnv);
      ampEnv.connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      vco1.start();
      vco2.start();
      subOsc.start();
      lfoSin.start();
      lfoSqr.start();

      const graph: SynthAudioGraph = {
        ctx,
        vco1,
        vco2,
        subOsc,
        vcoOut,
        subOut,
        vcfFilter,
        vcfOut,
        lfoSin,
        lfoSqr,
        lfoSinCutoffGain,
        lfoSqrCutoffGain,
        lfoSinFmGain,
        lfoSqrFmGain,
        mainInBus,
        ampEnv,
        masterGain,
        analyser,
      };
      audioGraphRef.current = graph;
      rewireAudioGraph(graph, cables);
      syncGraphParams(graph, baseHzRef.current, wave, tune, detune, cutoff, reso, lfoRate, lfoDepth, volume);
    }

    if (audioGraphRef.current.ctx.state === 'suspended') {
      void audioGraphRef.current.ctx.resume();
    }
    return audioGraphRef.current;
  }, [cables, cutoff, detune, lfoDepth, lfoRate, reso, rewireAudioGraph, syncGraphParams, tune, volume, wave]);

  // Sync live synth knobs & cables whenever updated
  useEffect(() => {
    const graph = audioGraphRef.current;
    if (!graph) return;
    syncGraphParams(graph, baseHzRef.current, wave, tune, detune, cutoff, reso, lfoRate, lfoDepth, volume);
  }, [wave, tune, detune, cutoff, reso, lfoRate, lfoDepth, volume, syncGraphParams]);

  useEffect(() => {
    const graph = audioGraphRef.current;
    if (!graph) return;
    rewireAudioGraph(graph, cables);
  }, [cables, rewireAudioGraph]);

  // Trigger / Release key notes
  const handleNoteOn = useCallback(
    (key: KeyDef) => {
      const graph = ensureAudioGraph();
      if (!graph) return;

      // Toggle off in hold mode if pressing the currently held key
      if (holdMode && activeNote === key.note) {
        const t = graph.ctx.currentTime;
        graph.ampEnv.gain.cancelScheduledValues(t);
        graph.ampEnv.gain.setTargetAtTime(0.0001, t, Math.max(0.03, release * 0.28));
        setActiveNote(null);
        return;
      }

      baseHzRef.current = key.hz;
      syncGraphParams(graph, key.hz, wave, tune, detune, cutoff, reso, lfoRate, lfoDepth, volume);

      const t = graph.ctx.currentTime;
      graph.ampEnv.gain.cancelScheduledValues(t);
      graph.ampEnv.gain.setValueAtTime(Math.max(0.0001, graph.ampEnv.gain.value), t);
      graph.ampEnv.gain.linearRampToValueAtTime(0.95, t + 0.015);
      setActiveNote(key.note);
    },
    [
      activeNote,
      cutoff,
      detune,
      ensureAudioGraph,
      holdMode,
      lfoDepth,
      lfoRate,
      release,
      reso,
      syncGraphParams,
      tune,
      volume,
      wave,
    ]
  );

  const handleNoteOff = useCallback(() => {
    if (holdMode) return;
    const graph = audioGraphRef.current;
    if (graph) {
      const t = graph.ctx.currentTime;
      graph.ampEnv.gain.cancelScheduledValues(t);
      graph.ampEnv.gain.setTargetAtTime(0.0001, t, Math.max(0.03, release * 0.3));
    }
    setActiveNote(null);
  }, [holdMode, release]);

  const toggleHoldMode = useCallback(() => {
    setHoldMode((prev) => {
      const next = !prev;
      if (!next) {
        const graph = audioGraphRef.current;
        if (graph) {
          const t = graph.ctx.currentTime;
          graph.ampEnv.gain.cancelScheduledValues(t);
          graph.ampEnv.gain.setTargetAtTime(0.0001, t, Math.max(0.03, release * 0.25));
        }
        setActiveNote(null);
      }
      return next;
    });
  }, [release]);

  // Interactive Jack Click-to-Patch logic
  const isJackCompatible = useCallback((a: JackId, b: JackId): boolean => {
    if (a === b) return false;
    const ja = JACKS[a];
    const jb = JACKS[b];
    if (ja.dir === jb.dir) return false;
    // Allow audio->audio and cv->cv patching
    return ja.signal === jb.signal;
  }, []);

  const handleJackClick = useCallback(
    (jackId: JackId) => {
      if (!pendingJack) {
        setPendingJack(jackId);
        return;
      }

      if (pendingJack === jackId) {
        setPendingJack(null);
        setPointerPos(null);
        return;
      }

      if (!isJackCompatible(pendingJack, jackId)) {
        // Switch pending source to newly clicked jack
        setPendingJack(jackId);
        return;
      }

      const fromId = JACKS[pendingJack].dir === 'out' ? pendingJack : jackId;
      const toId = JACKS[pendingJack].dir === 'in' ? pendingJack : jackId;

      setCables((prev) => {
        const existingIdx = prev.findIndex((c) => c.from === fromId && c.to === toId);
        if (existingIdx >= 0) {
          // Clicking same pair unplugs it
          return prev.filter((_, i) => i !== existingIdx);
        }
        cableCounterRef.current += 1;
        const color = CABLE_COLORS[cableCounterRef.current % CABLE_COLORS.length];
        return [...prev, { id: `cable-${cableCounterRef.current}`, from: fromId, to: toId, color }];
      });

      setActivePreset('custom');
      setPendingJack(null);
      setPointerPos(null);
    },
    [isJackCompatible, pendingJack]
  );

  const removeCable = useCallback((cableId: string) => {
    setCables((prev) => prev.filter((c) => c.id !== cableId));
    setActivePreset('custom');
  }, []);

  const applyPreset = useCallback((preset: PatchPreset) => {
    setActivePreset(preset.id);
    setWave(preset.wave);
    setTune(preset.tune);
    setDetune(preset.detune);
    setCutoff(preset.cutoff);
    setReso(preset.reso);
    setLfoRate(preset.lfoRate);
    setLfoDepth(preset.lfoDepth);
    setRelease(preset.release);
    setCables(preset.cables.map((c) => ({ ...c })));
    setPendingJack(null);
  }, []);

  const clearAllCables = useCallback(() => {
    setCables([]);
    setPendingJack(null);
    setActivePreset('custom');
  }, []);

  // Track mouse movement on rack stage for live preview cable
  const handleStagePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!pendingJack || !rackStageRef.current) return;
      const rect = rackStageRef.current.getBoundingClientRect();
      setPointerPos({
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });
    },
    [pendingJack]
  );

  // Cancel pending cable with Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingJack(null);
        setPointerPos(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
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

  // Output Module Live Oscilloscope Canvas 2D
  useEffect(() => {
    const canvas = scopeCanvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    let rafId = 0;
    let width = 180;
    let height = 92;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(140, Math.floor(rect.width));
      height = Math.max(76, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let waveBuf = new Float32Array(512);
    let idlePhase = 0;

    const renderScope = () => {
      rafId = window.requestAnimationFrame(renderScope);
      if (!inViewRef.current) return;

      idlePhase += 0.045;

      ctx2d.fillStyle = '#050b08';
      ctx2d.fillRect(0, 0, width, height);

      // Mini scope grid
      ctx2d.strokeStyle = 'rgba(16, 185, 129, 0.12)';
      ctx2d.lineWidth = 1;
      ctx2d.beginPath();
      for (let i = 1; i < 4; i++) {
        const x = (width / 4) * i;
        ctx2d.moveTo(x, 0);
        ctx2d.lineTo(x, height);
      }
      ctx2d.moveTo(0, height * 0.5);
      ctx2d.lineTo(width, height * 0.5);
      ctx2d.stroke();

      const analyser = audioGraphRef.current?.analyser;
      let peak = 0;
      if (analyser) {
        if (waveBuf.length !== analyser.fftSize) {
          waveBuf = new Float32Array(analyser.fftSize);
        }
        analyser.getFloatTimeDomainData(waveBuf);
        for (let i = 0; i < waveBuf.length; i++) {
          const a = Math.abs(waveBuf[i]);
          if (a > peak) peak = a;
        }
      }

      const activeSig = peak > 0.008;
      const midY = height * 0.5;
      const samples = activeSig ? Math.min(waveBuf.length, 320) : 84;

      ctx2d.beginPath();
      for (let i = 0; i < samples; i++) {
        const x = (i / (samples - 1)) * width;
        const y = activeSig
          ? midY - Math.max(-1, Math.min(1, waveBuf[i] * 1.65)) * (height * 0.42)
          : midY + Math.sin(i * 0.18 + idlePhase) * 2.5 * Math.sin((i / samples) * Math.PI);
        if (i === 0) ctx2d.moveTo(x, y);
        else ctx2d.lineTo(x, y);
      }

      ctx2d.strokeStyle = activeSig ? 'rgba(16, 185, 129, 0.35)' : 'rgba(56, 189, 248, 0.18)';
      ctx2d.lineWidth = 4.2;
      ctx2d.stroke();

      ctx2d.strokeStyle = activeSig ? '#34d399' : '#38bdf8';
      ctx2d.lineWidth = 1.6;
      ctx2d.stroke();
    };

    rafId = window.requestAnimationFrame(renderScope);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      const g = audioGraphRef.current;
      if (g) {
        try {
          g.vco1.stop();
          g.vco2.stop();
          g.subOsc.stop();
          g.lfoSin.stop();
          g.lfoSqr.stop();
        } catch {
          // ignore
        }
        void g.ctx.close();
        audioGraphRef.current = null;
      }
    };
  }, []);

  const renderJack = (id: JackId) => {
    const meta = JACKS[id];
    const isPending = pendingJack === id;
    const isTarget = pendingJack !== null && isJackCompatible(pendingJack, id);
    const connectedCable = cables.find((c) => c.from === id || c.to === id);
    return (
      <div className="msr-jack-item" key={id}>
        <button
          ref={(el) => {
            jackBtnRefs.current[id] = el;
          }}
          type="button"
          className={`msr-jack-socket dir-${meta.dir} sig-${meta.signal} ${
            isPending ? 'pending' : ''
          } ${isTarget ? 'compatible' : ''} ${connectedCable ? 'plugged' : ''}`}
          style={
            connectedCable
              ? ({ '--plug-color': connectedCable.color } as React.CSSProperties)
              : undefined
          }
          onClick={() => handleJackClick(id)}
          title={`${meta.label} (${meta.dir === 'out' ? '输出口' : '输入口'} · ${
            meta.signal === 'audio' ? '音频' : 'CV调制'
          })`}
          aria-label={`跳线插孔 ${meta.label}`}
        >
          <span className="msr-jack-nut">
            <span className="msr-jack-hole" />
          </span>
        </button>
        <span className="msr-jack-label mono">{meta.label}</span>
      </div>
    );
  };

  return (
    <section ref={sectionRef} id="modularrack" className="section-block msr-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 73 / 76 · 音频与硬件 · EURORACK SYNTH PATCHER
            </div>
            <h2 className="specimen-title">
              Eurorack 模块化合成器与跳线台 <span className="serif-italic">Modular Synth</span>
            </h2>
          </div>
          <p className="specimen-desc">
            4 模块深空拉丝铝 Eurorack 机架：上下拖拽旋钮调音，点击插孔自由连接或点击跳线拔除重力下垂曲线，用底部
            8 键实时演奏并观察波形输出。
          </p>
        </div>

        <div className="msr-skiff">
          {/* Top Preset & Patch Status Bar */}
          <div className="msr-top-bar">
            <div className="msr-preset-bar" role="group" aria-label="模块化跳线预设">
              {PATCH_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  className={`msr-preset-btn ${activePreset === preset.id ? 'active' : ''}`}
                  onClick={() => applyPreset(preset)}
                >
                  <span>{preset.label}</span>
                  <small className="mono">{preset.subLabel}</small>
                </button>
              ))}
              <button
                type="button"
                className="msr-preset-btn msr-clear-btn"
                onClick={clearAllCables}
              >
                <Trash2 size={12} />
                <span>拔除跳线</span>
              </button>
            </div>

            <div className="msr-status-strip mono">
              <span className={`msr-route-badge ${hasAudioRoute ? 'ok' : 'warn'}`}>
                <Radio size={11} />
                {hasAudioRoute
                  ? `信号连通 · ${cables.length} 根跳线在线`
                  : '无音频通路 · 请连接至 MAIN IN'}
              </span>
              {pendingJack && (
                <span className="msr-pending-hint">
                  已选 {JACKS[pendingJack].label} → 请点选闪烁的目标插孔
                </span>
              )}
            </div>
          </div>

          {/* Eurorack 4-Module Hardware Rail + Interactive SVG Catenary Cables */}
          <div
            ref={rackStageRef}
            className="msr-rack-stage"
            onPointerMove={handleStagePointerMove}
          >
            {/* Top Mounting Rail */}
            <div className="msr-rail top" aria-hidden="true" />

            <div className="msr-modules-grid">
              {/* Module 1: VCO 振荡器 */}
              <div className="msr-module">
                <div className="msr-mod-head">
                  <span className="msr-screw" />
                  <span className="msr-mod-title mono">
                    <Waves size={11} /> VCO 振荡器
                  </span>
                  <span className="msr-screw" />
                </div>

                <div className="msr-wave-pills" role="group" aria-label="VCO 波形选择">
                  {(
                    [
                      ['sawtooth', '锯齿'],
                      ['square', '方波'],
                      ['triangle', '三角'],
                    ] as const
                  ).map(([wId, wZh]) => (
                    <button
                      key={wId}
                      type="button"
                      className={`msr-wave-pill ${wave === wId ? 'active' : ''}`}
                      onClick={() => {
                        setWave(wId);
                        setActivePreset('custom');
                      }}
                    >
                      {wZh}
                    </button>
                  ))}
                </div>

                <div className="msr-knobs-row">
                  <RotaryKnob
                    label="音高微调"
                    value={tune}
                    min={-12}
                    max={12}
                    step={1}
                    displayValue={`${tune > 0 ? `+${tune}` : tune} st`}
                    accent="#ff5b37"
                    onChange={(v) => {
                      setTune(v);
                      setActivePreset('custom');
                    }}
                  />
                  <RotaryKnob
                    label="双振失谐"
                    value={detune}
                    min={0}
                    max={45}
                    step={1}
                    displayValue={`${detune} ct`}
                    accent="#f59e0b"
                    onChange={(v) => {
                      setDetune(v);
                      setActivePreset('custom');
                    }}
                  />
                </div>

                <div className="msr-jacks-bay">
                  {renderJack('vco-fm')}
                  {renderJack('vco-out')}
                  {renderJack('sub-out')}
                </div>
              </div>

              {/* Module 2: VCF 滤波器 */}
              <div className="msr-module">
                <div className="msr-mod-head">
                  <span className="msr-screw" />
                  <span className="msr-mod-title mono">
                    <Cpu size={11} /> VCF 滤波器
                  </span>
                  <span className="msr-screw" />
                </div>

                <div className="msr-mod-sub mono">24dB ANALOG LOWPASS</div>

                <div className="msr-knobs-row">
                  <RotaryKnob
                    label="截止频率"
                    value={cutoff}
                    min={140}
                    max={7200}
                    step={40}
                    displayValue={cutoff >= 1000 ? `${(cutoff / 1000).toFixed(1)}k` : `${cutoff}Hz`}
                    accent="#10b981"
                    onChange={(v) => {
                      setCutoff(v);
                      setActivePreset('custom');
                    }}
                  />
                  <RotaryKnob
                    label="滤波共鸣"
                    value={reso}
                    min={0.5}
                    max={18}
                    step={0.5}
                    displayValue={`Q ${reso.toFixed(1)}`}
                    accent="#38bdf8"
                    onChange={(v) => {
                      setReso(v);
                      setActivePreset('custom');
                    }}
                  />
                </div>

                <div className="msr-jacks-bay">
                  {renderJack('vcf-in')}
                  {renderJack('vcf-cv')}
                  {renderJack('vcf-out')}
                </div>
              </div>

              {/* Module 3: LFO 调制源 */}
              <div className="msr-module">
                <div className="msr-mod-head">
                  <span className="msr-screw" />
                  <span className="msr-mod-title mono">
                    <Zap size={11} /> LFO 调制源
                  </span>
                  <span className="msr-screw" />
                </div>

                <div className="msr-lfo-led-row mono">
                  <span className={`msr-lfo-led ${lfoBlink ? 'lit' : ''}`} />
                  <span>MOD CLOCK · {lfoRate.toFixed(1)} Hz</span>
                </div>

                <div className="msr-knobs-row">
                  <RotaryKnob
                    label="调制速率"
                    value={lfoRate}
                    min={0.3}
                    max={14}
                    step={0.1}
                    displayValue={`${lfoRate.toFixed(1)}Hz`}
                    accent="#38bdf8"
                    onChange={(v) => {
                      setLfoRate(v);
                      setActivePreset('custom');
                    }}
                  />
                  <RotaryKnob
                    label="调制深度"
                    value={lfoDepth}
                    min={0}
                    max={100}
                    step={1}
                    displayValue={`${lfoDepth}%`}
                    accent="#f59e0b"
                    onChange={(v) => {
                      setLfoDepth(v);
                      setActivePreset('custom');
                    }}
                  />
                </div>

                <div className="msr-jacks-bay two-col">
                  {renderJack('lfo-sin')}
                  {renderJack('lfo-sqr')}
                </div>
              </div>

              {/* Module 4: OUTPUT 功放示波 */}
              <div className="msr-module">
                <div className="msr-mod-head">
                  <span className="msr-screw" />
                  <span className="msr-mod-title mono">
                    <Activity size={11} /> OUTPUT 功放示波
                  </span>
                  <span className="msr-screw" />
                </div>

                <div className="msr-scope-frame">
                  <canvas ref={scopeCanvasRef} className="msr-scope-canvas" />
                </div>

                <div className="msr-knobs-row">
                  <RotaryKnob
                    label="包络释音"
                    value={release}
                    min={0.08}
                    max={1.8}
                    step={0.04}
                    displayValue={`${release.toFixed(2)}s`}
                    accent="#10b981"
                    onChange={(v) => {
                      setRelease(v);
                      setActivePreset('custom');
                    }}
                  />
                  <RotaryKnob
                    label="主输出量"
                    value={volume}
                    min={0}
                    max={100}
                    step={1}
                    displayValue={`${volume}%`}
                    accent="#ff5b37"
                    onChange={setVolume}
                  />
                </div>

                <div className="msr-jacks-bay one-col">{renderJack('main-in')}</div>
              </div>
            </div>

            {/* Bottom Mounting Rail */}
            <div className="msr-rail bottom" aria-hidden="true" />

            {/* SVG Physics-Sagging Patch Cables Overlay */}
            <svg
              className="msr-cables-svg"
              viewBox={`0 0 ${Math.max(1, stageSize.w)} ${Math.max(1, stageSize.h)}`}
            >
              {cables.map((cable) => {
                const p1 = jackCoords[cable.from];
                const p2 = jackCoords[cable.to];
                if (!p1 || !p2) return null;
                const d = buildCatenaryPath(p1, p2);
                return (
                  <g
                    key={cable.id}
                    className="msr-cable-group"
                    onClick={() => removeCable(cable.id)}
                  >
                    <title>点击拔除跳线 ({JACKS[cable.from].label} → {JACKS[cable.to].label})</title>
                    {/* Wide invisible click hit target */}
                    <path d={d} className="msr-cable-hit" />
                    {/* Drop shadow */}
                    <path d={d} className="msr-cable-shadow" transform="translate(0, 6)" />
                    {/* Colored braided sheath */}
                    <path d={d} className="msr-cable-body" stroke={cable.color} />
                    {/* Subtle specular filament */}
                    <path d={d} className="msr-cable-glint" />
                    {/* Plug barrels at both ends */}
                    <circle cx={p1.x} cy={p1.y} r="5.5" fill={cable.color} stroke="#0a0c10" strokeWidth="1.5" />
                    <circle cx={p2.x} cy={p2.y} r="5.5" fill={cable.color} stroke="#0a0c10" strokeWidth="1.5" />
                  </g>
                );
              })}

              {/* Live preview sagging cable while connecting */}
              {pendingJack && jackCoords[pendingJack] && pointerPos && (
                <path
                  d={buildCatenaryPath(jackCoords[pendingJack] as Point, pointerPos)}
                  className="msr-cable-preview"
                />
              )}
            </svg>
          </div>

          {/* Bottom 8-Key Tactile Pitch Keyboard */}
          <div className="msr-keyboard-dock">
            <div className="msr-kbd-head">
              <span className="msr-kbd-title mono">
                <Music size={13} /> 8 键触控演奏台 · 按住琴键或开启长音持续调音
              </span>
              <div className="msr-kbd-actions">
                <button
                  type="button"
                  className={`msr-hold-btn ${holdMode ? 'active' : ''}`}
                  onClick={toggleHoldMode}
                  aria-pressed={holdMode}
                >
                  <span className="msr-hold-dot" />
                  <span>{holdMode ? '长音保持中 HOLD ON' : '长音保持 HOLD'}</span>
                </button>
                <button
                  type="button"
                  className="msr-reset-btn mono"
                  onClick={() => applyPreset(PATCH_PRESETS[0])}
                  title="恢复默认酸音预设"
                >
                  <RotateCcw size={12} /> 复位
                </button>
              </div>
            </div>

            <div className="msr-keys-row" role="group" aria-label="8 键合成器琴键">
              {KEYS.map((k) => {
                const isPressed = activeNote === k.note;
                return (
                  <button
                    key={k.note}
                    type="button"
                    className={`msr-pitch-key ${isPressed ? 'pressed' : ''}`}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleNoteOn(k);
                    }}
                    onPointerUp={handleNoteOff}
                    onPointerLeave={() => {
                      if (activeNote === k.note && !holdMode) {
                        handleNoteOff();
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleNoteOn(k);
                      }
                    }}
                    onKeyUp={handleNoteOff}
                  >
                    <span className="msr-key-led" />
                    <strong className="mono">{k.note}</strong>
                    <small>{k.zh}</small>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
