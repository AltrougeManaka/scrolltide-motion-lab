import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Music,
  Radio,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import './ThereminField.css';

type ScaleMode = 'continuous' | 'pentatonic' | 'major';
type WaveType = 'sine' | 'triangle' | 'sawtooth';

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const PENTATONIC_SEMITONES = new Set([0, 2, 4, 7, 9]);
const MAJOR_SEMITONES = new Set([0, 2, 4, 5, 7, 9, 11]);

const MIN_MIDI = 48; // C3 (~130.81 Hz)
const MAX_MIDI = 84; // C6 (~1046.50 Hz)

interface ThereminAudio {
  ctx: AudioContext;
  osc: OscillatorNode;
  subOsc: OscillatorNode;
  subGain: GainNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  toneFilter: BiquadFilterNode;
  vca: GainNode;
  delay: DelayNode;
  delayFeedback: GainNode;
  delayWet: GainNode;
  masterGain: GainNode;
}

interface IonParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  hue: string;
  size: number;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function snapMidi(rawMidi: number, mode: ScaleMode): number {
  const clamped = clamp(rawMidi, MIN_MIDI, MAX_MIDI);
  if (mode === 'continuous') return clamped;

  const allowed = mode === 'pentatonic' ? PENTATONIC_SEMITONES : MAJOR_SEMITONES;
  let best = Math.round(clamped);
  let bestDist = Infinity;
  for (let m = MIN_MIDI; m <= MAX_MIDI; m++) {
    if (allowed.has(m % 12)) {
      const d = Math.abs(m - clamped);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
  }
  return best;
}

function midiToLabel(midi: number): { note: string; cents: number } {
  const nearest = Math.round(midi);
  const cents = Math.round((midi - nearest) * 100);
  const name = NOTE_NAMES[((nearest % 12) + 12) % 12];
  const octave = Math.floor(nearest / 12) - 1;
  return { note: `${name}${octave}`, cents };
}

export function ThereminField() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [scaleMode, setScaleMode] = useState<ScaleMode>('pentatonic');
  const [waveType, setWaveType] = useState<WaveType>('sine');
  const [vibratoDepth, setVibratoDepth] = useState<number>(36);
  const [continuousPlay, setContinuousPlay] = useState<boolean>(false);
  const [muted, setMuted] = useState<boolean>(false);

  const [hud, setHud] = useState({
    note: 'A4',
    cents: 0,
    freq: 440.0,
    volDb: -12.0,
    capacitancePf: 14.2,
    sounding: false,
  });

  const audioRef = useRef<ThereminAudio | null>(null);

  const fieldRef = useRef({
    inView: true,
    scaleMode: 'pentatonic' as ScaleMode,
    waveType: 'sine' as WaveType,
    vibratoDepth: 36,
    continuousPlay: false,
    muted: false,
    pointerInside: false,
    pointerDown: false,
    pointerX: 0.56,
    pointerY: 0.44,
    smoothX: 0.56,
    smoothY: 0.44,
    targetFreq: 440,
    currentFreq: 440,
    targetVol: 0,
    currentVol: 0,
    sounding: false,
    phase: 0,
    lastHudTs: 0,
    particles: [] as IonParticle[],
  });

  fieldRef.current.scaleMode = scaleMode;
  fieldRef.current.waveType = waveType;
  fieldRef.current.vibratoDepth = vibratoDepth;
  fieldRef.current.continuousPlay = continuousPlay;
  fieldRef.current.muted = muted;

  const ensureAudio = useCallback((): ThereminAudio | null => {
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
    const osc = ctx.createOscillator();
    osc.type = fieldRef.current.waveType;
    osc.frequency.value = 440;

    // Gentle warm sub-octave harmonic layer for cello/etherwave body
    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = 220;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.22;

    // LFO Vibrato modulating pitch oscillator
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 5.6;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = (fieldRef.current.vibratoDepth / 100) * 14;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    // Warm lowpass vocal formant filter
    const toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = 2400;
    toneFilter.Q.value = 1.6;

    // Expressive VCA
    const vca = ctx.createGain();
    vca.gain.value = 0.0001;

    // Warm analog echo loop
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.27;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 1650;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.34;
    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.28;

    const masterGain = ctx.createGain();
    masterGain.gain.value = fieldRef.current.muted ? 0.0001 : 0.42;

    // Connections
    osc.connect(toneFilter);
    subOsc.connect(subGain);
    subGain.connect(toneFilter);
    toneFilter.connect(vca);

    // Dry path
    vca.connect(masterGain);

    // Wet echo path
    vca.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delay);
    delayFilter.connect(delayWet);
    delayWet.connect(masterGain);

    masterGain.connect(ctx.destination);

    osc.start();
    subOsc.start();
    lfo.start();

    const engine: ThereminAudio = {
      ctx,
      osc,
      subOsc,
      subGain,
      lfo,
      lfoGain,
      toneFilter,
      vca,
      delay,
      delayFeedback,
      delayWet,
      masterGain,
    };

    audioRef.current = engine;
    return engine;
  }, []);

  // Sync waveType & vibrato depth to live audio nodes
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.osc.type = waveType;
    const now = a.ctx.currentTime;
    const cutoff = waveType === 'sawtooth' ? 1750 : waveType === 'triangle' ? 2500 : 3200;
    a.toneFilter.frequency.setTargetAtTime(cutoff, now, 0.04);
  }, [waveType]);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const now = a.ctx.currentTime;
    a.masterGain.gain.setTargetAtTime(muted ? 0.0001 : 0.42, now, 0.03);
  }, [muted]);

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      if (audioRef.current) {
        try {
          audioRef.current.osc.stop();
          audioRef.current.subOsc.stop();
          audioRef.current.lfo.stop();
        } catch {
          // ignore if already stopped
        }
        audioRef.current.ctx.close().catch(() => {});
        audioRef.current = null;
      }
    };
  }, []);

  // Main HiDPI Canvas 2D Electromagnetic Field & Hardware Renderer
  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        fieldRef.current.inView = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    io.observe(section);

    let width = 960;
    let height = 500;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(320, rect.width);
      height = Math.max(380, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      rafId = window.requestAnimationFrame(frame);
      const st = fieldRef.current;
      if (!st.inView) {
        lastTs = ts;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.004, (ts - lastTs) / 1000));
      lastTs = ts;
      st.phase += dt;

      // Idle phantom motion if pointer hasn't entered yet so first paint is mesmerizing
      let tgtX = st.pointerX;
      let tgtY = st.pointerY;
      if (!st.pointerInside) {
        tgtX = 0.54 + Math.sin(st.phase * 0.62) * 0.17;
        tgtY = 0.42 + Math.cos(st.phase * 0.88) * 0.12;
      }

      st.smoothX += (tgtX - st.smoothX) * Math.min(1, dt * 14);
      st.smoothY += (tgtY - st.smoothY) * Math.min(1, dt * 14);

      // Compute authentic Theremin Pitch & Volume from electromagnetic coordinates
      // Right Pitch Antenna sits at x = 0.84; closer to right = higher pitch
      const pitchNorm = clamp((st.smoothX - 0.16) / 0.68, 0, 1);
      const rawMidi = MIN_MIDI + pitchNorm * (MAX_MIDI - MIN_MIDI);
      const activeMidi = snapMidi(rawMidi, st.scaleMode);
      const activeFreq = midiToFreq(activeMidi);

      // Volume Loop sits low on the left (y ~ 0.72); raising hand upward increases volume
      const volNorm = clamp((0.8 - st.smoothY) / 0.64, 0, 1);
      const sounding =
        !st.muted &&
        ((st.pointerDown && st.pointerInside) ||
          (st.continuousPlay && st.pointerInside));

      st.targetFreq = activeFreq;
      st.currentFreq += (activeFreq - st.currentFreq) * Math.min(1, dt * 16);
      st.targetVol = sounding ? Math.pow(volNorm, 1.35) : 0;
      st.currentVol += (st.targetVol - st.currentVol) * Math.min(1, dt * 12);
      st.sounding = sounding;

      // Drive live Web Audio Theremin oscillator
      const a = audioRef.current;
      if (a) {
        const now = a.ctx.currentTime;
        a.osc.frequency.setTargetAtTime(activeFreq, now, 0.028);
        a.subOsc.frequency.setTargetAtTime(activeFreq * 0.5, now, 0.028);
        const vibHz = (st.vibratoDepth / 100) * (activeFreq * 0.032);
        a.lfoGain.gain.setTargetAtTime(vibHz, now, 0.04);
        a.vca.gain.setTargetAtTime(sounding ? Math.max(0.0001, st.targetVol * 0.58) : 0.0001, now, sounding ? 0.035 : 0.075);
      }

      // Spawn ionized field sparks near hand when sounding or moving
      const handPx = st.smoothX * width;
      const handPy = st.smoothY * height;
      if (sounding && Math.random() < 0.45) {
        st.particles.push({
          x: handPx + (Math.random() - 0.5) * 20,
          y: handPy + (Math.random() - 0.5) * 20,
          vx: (Math.random() - 0.5) * 42,
          vy: -14 - Math.random() * 34,
          life: 0,
          maxLife: 0.6 + Math.random() * 0.5,
          hue: Math.random() > 0.45 ? '#38bdf8' : '#f59e0b',
          size: 1.4 + Math.random() * 2.2,
        });
      }
      for (let i = st.particles.length - 1; i >= 0; i--) {
        const p = st.particles[i];
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.life >= p.maxLife) st.particles.splice(i, 1);
      }

      // --- Canvas Drawing ---
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = canvas.width / width;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Deep obsidian studio backdrop
      const bg = ctx.createRadialGradient(
        width * 0.5,
        height * 0.42,
        40,
        width * 0.5,
        height * 0.55,
        width * 0.72
      );
      bg.addColorStop(0, '#10151f');
      bg.addColorStop(0.55, '#090b10');
      bg.addColorStop(1, '#050608');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Subtle architectural coordinate grid
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
      ctx.lineWidth = 1;
      const gridStep = 44;
      for (let gx = gridStep; gx < width; gx += gridStep) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = gridStep; gy < height; gy += gridStep) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      // Hardware geometry coordinates
      const cabW = Math.min(340, width * 0.4);
      const cabH = 68;
      const cabX = width * 0.5 - cabW * 0.5;
      const cabY = height - 88;

      // Pitch Antenna (right vertical brass rod)
      const pitchBaseX = cabX + cabW + Math.min(82, width * 0.09);
      const pitchBaseY = cabY + 26;
      const pitchTopY = Math.max(66, height * 0.14);
      const pitchMidY = (pitchBaseY + pitchTopY) * 0.5;

      // Volume Antenna (left horizontal brass loop)
      const volLoopCenterX = cabX - Math.min(92, width * 0.105);
      const volLoopCenterY = cabY + 24;
      const volLoopRx = Math.min(54, width * 0.065);
      const volLoopRy = 16;

      // 1) Electromagnetic Concentric Capacitance Rings — Pitch Antenna (Cyan/Amber)
      const pitchFreqFactor = 0.65 + pitchNorm * 1.45;
      const ringCount = 9;
      for (let i = 0; i < ringCount; i++) {
        const prog = ((st.phase * 0.42 * pitchFreqFactor + i / ringCount) % 1);
        const rad = 18 + prog * Math.min(width * 0.44, 340);
        const alpha = (1 - prog) * (sounding ? 0.34 : 0.18);
        ctx.strokeStyle = `rgba(56, 189, 248, ${alpha.toFixed(3)})`;
        ctx.lineWidth = sounding ? 1.5 : 1.1;
        ctx.beginPath();
        ctx.ellipse(pitchBaseX, pitchMidY, rad * 0.92, rad * 1.12, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // 2) Electromagnetic Concentric Capacitance Rings — Volume Loop (Warm Amber/Vermilion)
      const volRingCount = 7;
      for (let i = 0; i < volRingCount; i++) {
        const prog = ((st.phase * 0.34 + i / volRingCount) % 1);
        const rad = 22 + prog * (170 + volNorm * 110);
        const alpha = (1 - prog) * (0.13 + volNorm * (sounding ? 0.28 : 0.12));
        ctx.strokeStyle = `rgba(245, 158, 11, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.ellipse(
          volLoopCenterX,
          volLoopCenterY - prog * 36,
          rad * 0.95,
          rad * 0.68,
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }

      // 3) Subtle pitch scale horizon markers (C3, C4, C5, C6)
      const markerMidis = [48, 60, 72, 84];
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      for (const mm of markerMidis) {
        const mn = (mm - MIN_MIDI) / (MAX_MIDI - MIN_MIDI);
        const mx = (0.16 + mn * 0.68) * width;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.moveTo(mx, 36);
        ctx.lineTo(mx, cabY - 24);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(152, 160, 174, 0.55)';
        ctx.fillText(midiToLabel(mm).note, mx, 26);
      }

      // 4) Live Harmonic Waveform Ribbon connecting Volume Loop -> Hand Node -> Pitch Antenna
      const drawHarmonicRibbon = (
        x1: number,
        y1: number,
        x2: number,
        y2: number,
        amp: number,
        cycles: number,
        color: string,
        glowColor: string
      ) => {
        const dx = x2 - x1;
        const dy = y2 - y1;
        const dist = Math.hypot(dx, dy) || 1;
        const nx = -dy / dist;
        const ny = dx / dist;
        const steps = 72;

        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const env = Math.sin(t * Math.PI);
          const vib = Math.sin(st.phase * 35) * (st.vibratoDepth / 100) * 0.25;
          const phaseArg = t * cycles * Math.PI * 2 - st.phase * (11 + pitchNorm * 12) + vib;

          let waveSample = Math.sin(phaseArg);
          if (st.waveType === 'triangle') {
            waveSample = (2 / Math.PI) * Math.asin(Math.sin(phaseArg));
          } else if (st.waveType === 'sawtooth') {
            const frac = ((phaseArg / (Math.PI * 2)) % 1 + 1) % 1;
            waveSample = frac * 2 - 1;
          }

          const offset = waveSample * amp * env;
          const px = x1 + dx * t + nx * offset;
          const py = y1 + dy * t + ny * offset;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }

        ctx.strokeStyle = color;
        ctx.lineWidth = sounding ? 2.4 : 1.5;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = sounding ? 16 : 8;
        ctx.stroke();
        ctx.restore();
      };

      const ribbonAmp = (sounding ? 16 : 8) + volNorm * (sounding ? 24 : 9);
      const ribbonCycles = 3 + pitchNorm * 8;

      // Volume Loop -> Hand Ribbon (Warm Amber)
      drawHarmonicRibbon(
        volLoopCenterX,
        volLoopCenterY - 4,
        handPx,
        handPy,
        ribbonAmp * 0.72,
        2.5 + volNorm * 3.5,
        sounding ? 'rgba(245, 158, 11, 0.92)' : 'rgba(245, 158, 11, 0.42)',
        'rgba(245, 158, 11, 0.75)'
      );

      // Hand -> Pitch Antenna Ribbon (Electric Cyan + Vermilion overtone)
      const pitchAnchorY = clamp(handPy, pitchTopY + 18, pitchBaseY - 18);
      drawHarmonicRibbon(
        handPx,
        handPy,
        pitchBaseX,
        pitchAnchorY,
        ribbonAmp,
        ribbonCycles,
        sounding ? 'rgba(56, 189, 248, 0.95)' : 'rgba(56, 189, 248, 0.48)',
        'rgba(56, 189, 248, 0.85)'
      );

      // Secondary ghost harmonic ribbon
      if (sounding) {
        drawHarmonicRibbon(
          handPx,
          handPy,
          pitchBaseX,
          pitchAnchorY,
          ribbonAmp * 0.45,
          ribbonCycles * 2,
          'rgba(255, 91, 55, 0.55)',
          'rgba(255, 91, 55, 0.5)'
        );
      }

      // 5) Draw Ionized Particles
      for (const p of st.particles) {
        const aAlpha = 1 - p.life / p.maxLife;
        ctx.globalAlpha = aAlpha * 0.85;
        ctx.fillStyle = p.hue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 6) Draw Walnut & Brushed-Brass Etherwave Hardware Unit
      // Soft ambient table reflection shadow
      const shadowGrad = ctx.createRadialGradient(
        width * 0.5,
        cabY + cabH + 6,
        30,
        width * 0.5,
        cabY + cabH + 6,
        cabW * 0.9
      );
      shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
      shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.fillRect(cabX - 120, cabY + cabH - 8, cabW + 240, 32);

      // Left Brass Volume Loop Antenna
      ctx.save();
      // Connecting neck from cabinet
      const brassStroke = ctx.createLinearGradient(
        volLoopCenterX - volLoopRx,
        volLoopCenterY - 12,
        cabX,
        volLoopCenterY + 12
      );
      brassStroke.addColorStop(0, '#f3d285');
      brassStroke.addColorStop(0.5, '#c89b44');
      brassStroke.addColorStop(1, '#78551f');

      ctx.strokeStyle = brassStroke;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cabX + 2, volLoopCenterY);
      ctx.lineTo(volLoopCenterX + volLoopRx - 4, volLoopCenterY);
      ctx.stroke();

      // Looped brass oval
      ctx.beginPath();
      ctx.ellipse(volLoopCenterX, volLoopCenterY, volLoopRx, volLoopRy, 0, 0, Math.PI * 2);
      ctx.strokeStyle = brassStroke;
      ctx.lineWidth = 5.5;
      ctx.stroke();

      // Specular rim highlight on brass loop
      ctx.beginPath();
      ctx.ellipse(
        volLoopCenterX,
        volLoopCenterY - 1,
        volLoopRx - 1,
        volLoopRy - 1,
        0,
        Math.PI * 1.05,
        Math.PI * 1.92
      );
      ctx.strokeStyle = 'rgba(255, 245, 210, 0.7)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();

      // Right Vertical Brass Pitch Antenna
      ctx.save();
      // Horizontal arm out from cabinet right side
      const rodGrad = ctx.createLinearGradient(pitchBaseX - 5, 0, pitchBaseX + 5, 0);
      rodGrad.addColorStop(0, '#7a571f');
      rodGrad.addColorStop(0.4, '#f8dc94');
      rodGrad.addColorStop(0.75, '#c9993f');
      rodGrad.addColorStop(1, '#5e4115');

      ctx.strokeStyle = '#b98d3c';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(cabX + cabW - 2, pitchBaseY);
      ctx.lineTo(pitchBaseX, pitchBaseY);
      ctx.stroke();

      // Brass collar nut
      ctx.fillStyle = '#c89b44';
      ctx.beginPath();
      ctx.roundRect(pitchBaseX - 7, pitchBaseY - 8, 14, 15, 3);
      ctx.fill();

      // Vertical gleaming brass rod
      ctx.fillStyle = rodGrad;
      ctx.beginPath();
      ctx.roundRect(pitchBaseX - 3.5, pitchTopY, 7, pitchBaseY - pitchTopY, 3);
      ctx.fill();

      // Glowing capacitance aura on Pitch rod when active
      if (sounding) {
        const rodGlow = ctx.createRadialGradient(
          pitchBaseX,
          pitchAnchorY,
          2,
          pitchBaseX,
          pitchAnchorY,
          44
        );
        rodGlow.addColorStop(0, 'rgba(56, 189, 248, 0.65)');
        rodGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = rodGlow;
        ctx.beginPath();
        ctx.arc(pitchBaseX, pitchAnchorY, 44, 0, Math.PI * 2);
        ctx.fill();
      }

      // Spherical brass finial tip
      const tipGrad = ctx.createRadialGradient(
        pitchBaseX - 2,
        pitchTopY - 2,
        1,
        pitchBaseX,
        pitchTopY,
        7.5
      );
      tipGrad.addColorStop(0, '#fff4cf');
      tipGrad.addColorStop(0.55, '#d4a348');
      tipGrad.addColorStop(1, '#5d4013');
      ctx.fillStyle = tipGrad;
      ctx.beginPath();
      ctx.arc(pitchBaseX, pitchTopY, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Walnut Cabinet Body
      ctx.save();
      const woodGrad = ctx.createLinearGradient(cabX, cabY, cabX, cabY + cabH);
      woodGrad.addColorStop(0, '#5a351e');
      woodGrad.addColorStop(0.28, '#3f2313');
      woodGrad.addColorStop(0.85, '#27150a');
      woodGrad.addColorStop(1, '#1a0d06');

      ctx.beginPath();
      ctx.roundRect(cabX, cabY, cabW, cabH, 9);
      ctx.fillStyle = woodGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(243, 210, 133, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Subtle horizontal walnut wood grain striations
      ctx.strokeStyle = 'rgba(18, 8, 2, 0.35)';
      ctx.lineWidth = 1;
      for (let g = 10; g < cabH - 6; g += 9) {
        ctx.beginPath();
        ctx.moveTo(cabX + 8, cabY + g);
        ctx.lineTo(cabX + cabW - 8, cabY + g);
        ctx.stroke();
      }

      // Inset anodized black & brass control faceplate
      const plateX = cabX + 18;
      const plateY = cabY + 12;
      const plateW = cabW - 36;
      const plateH = cabH - 24;
      ctx.fillStyle = '#0e1015';
      ctx.beginPath();
      ctx.roundRect(plateX, plateY, plateW, plateH, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 163, 72, 0.42)';
      ctx.lineWidth = 1;
      ctx.stroke();

      // Brass rotary knobs on faceplate
      const knobPositions = [0.16, 0.34, 0.66, 0.84];
      knobPositions.forEach((kp, idx) => {
        const kx = plateX + plateW * kp;
        const ky = plateY + plateH * 0.5;
        const kGrad = ctx.createRadialGradient(kx - 2, ky - 2, 1, kx, ky, 10);
        kGrad.addColorStop(0, '#e5c16d');
        kGrad.addColorStop(0.55, '#8e6928');
        kGrad.addColorStop(1, '#261d0e');
        ctx.fillStyle = kGrad;
        ctx.beginPath();
        ctx.arc(kx, ky, 9.5, 0, Math.PI * 2);
        ctx.fill();

        const kAng = -2.2 + (idx === 2 ? (st.vibratoDepth / 100) * 4.4 : idx * 1.1);
        ctx.strokeStyle = '#fff3cf';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(kx, ky);
        ctx.lineTo(kx + Math.cos(kAng) * 7.5, ky + Math.sin(kAng) * 7.5);
        ctx.stroke();
      });

      // Center brass nameplate + glowing amber pilot jewel lamp
      const lampX = plateX + plateW * 0.5;
      const lampY = plateY + plateH * 0.36;
      ctx.beginPath();
      ctx.arc(lampX, lampY, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = sounding ? '#ff6a33' : '#c2781a';
      ctx.fill();

      const lampGlow = ctx.createRadialGradient(lampX, lampY, 1, lampX, lampY, sounding ? 22 : 12);
      lampGlow.addColorStop(0, sounding ? 'rgba(255, 106, 51, 0.9)' : 'rgba(245, 158, 11, 0.55)');
      lampGlow.addColorStop(1, 'rgba(255, 91, 55, 0)');
      ctx.fillStyle = lampGlow;
      ctx.beginPath();
      ctx.arc(lampX, lampY, sounding ? 22 : 12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#e5c16d';
      ctx.font = '600 8.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('ETHERWAVE · 75', lampX, plateY + plateH - 7);
      ctx.restore();

      // Antenna labels
      ctx.font = '600 10px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
      ctx.textAlign = 'center';
      ctx.fillText('音量环 · VOLUME', volLoopCenterX, volLoopCenterY + 34);

      ctx.fillStyle = 'rgba(56, 189, 248, 0.88)';
      ctx.fillText('音高杆 · PITCH', pitchBaseX, pitchBaseY + 26);

      // 7) Hand Node Reticle in the Electromagnetic Field
      const reticleR = sounding ? 19 + Math.sin(st.phase * 14) * 2.5 : 14;
      const nodeGlow = ctx.createRadialGradient(handPx, handPy, 2, handPx, handPy, reticleR * 2.6);
      nodeGlow.addColorStop(
        0,
        sounding ? 'rgba(255, 255, 255, 0.9)' : 'rgba(56, 189, 248, 0.5)'
      );
      nodeGlow.addColorStop(
        0.4,
        sounding ? 'rgba(56, 189, 248, 0.5)' : 'rgba(56, 189, 248, 0.14)'
      );
      nodeGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = nodeGlow;
      ctx.beginPath();
      ctx.arc(handPx, handPy, reticleR * 2.6, 0, Math.PI * 2);
      ctx.fill();

      // Crisp outer ring & crosshair
      ctx.strokeStyle = sounding ? '#f4f5f7' : 'rgba(186, 230, 253, 0.72)';
      ctx.lineWidth = sounding ? 2 : 1.3;
      ctx.beginPath();
      ctx.arc(handPx, handPy, reticleR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = sounding ? '#ff5b37' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(handPx, handPy, 4.2, 0, Math.PI * 2);
      ctx.fill();

      // Floating mini note badge next to cursor reticle
      const noteInfo = midiToLabel(activeMidi);
      const badgeText = `${noteInfo.note} · ${activeFreq.toFixed(1)}Hz`;
      ctx.font = '600 11px "JetBrains Mono", monospace';
      const tw = ctx.measureText(badgeText).width + 16;
      const bx = clamp(handPx + 24, 12, width - tw - 12);
      const by = clamp(handPy - 28, 12, height - 42);
      ctx.fillStyle = 'rgba(10, 12, 18, 0.84)';
      ctx.strokeStyle = sounding ? 'rgba(255, 91, 55, 0.65)' : 'rgba(56, 189, 248, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(bx, by, tw, 24, 999);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f4f5f7';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, bx + 8, by + 12);

      ctx.restore();

      // Throttled HUD updates
      if (ts - st.lastHudTs > 80) {
        st.lastHudTs = ts;
        const dbVal = volNorm <= 0.01 ? -48 : 20 * Math.log10(Math.max(0.004, volNorm));
        const capPf = 6.4 + pitchNorm * 18.6 + volNorm * 5.2;
        setHud({
          note: noteInfo.note,
          cents: noteInfo.cents,
          freq: Number(activeFreq.toFixed(1)),
          volDb: Number(clamp(dbVal, -48, 0).toFixed(1)),
          capacitancePf: Number(capPf.toFixed(1)),
          sounding,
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

  const updatePointerCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    fieldRef.current.pointerX = clamp((e.clientX - rect.left) / rect.width, 0.04, 0.96);
    fieldRef.current.pointerY = clamp((e.clientY - rect.top) / rect.height, 0.06, 0.88);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    ensureAudio();
    fieldRef.current.pointerInside = true;
    fieldRef.current.pointerDown = true;
    updatePointerCoords(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    fieldRef.current.pointerInside = true;
    updatePointerCoords(e);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    fieldRef.current.pointerDown = false;
  };

  const handlePointerLeave = () => {
    fieldRef.current.pointerDown = false;
    fieldRef.current.pointerInside = false;
  };

  const toggleContinuous = () => {
    if (!continuousPlay) {
      ensureAudio();
      setMuted(false);
    }
    setContinuousPlay((v) => !v);
  };

  return (
    <section
      ref={sectionRef}
      id="theremin"
      className="section-block thrm-section"
    >
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 75 / 76 · 音频与硬件 · INTERACTIVE THEREMIN
            </div>
            <h2 className="specimen-title">
              隔空电磁感应特雷门琴舞台{' '}
              <span className="serif-italic">Etherwave Theremin</span>
            </h2>
          </div>
          <p className="specimen-desc">
            经典胡桃木与拉丝黄铜双天线特雷门琴：按住舞台并滑动指针即可隔空演奏——靠近右侧直杆提升音高，抬离左侧铜环放大音量，实时渲染电容干涉波纹与谐波光带。
          </p>
        </div>

        <div className="thrm-shell">
          {/* Top Live Telemetry HUD */}
          <div className="thrm-hud-bar">
            <div className="thrm-hud-pills mono">
              <span className={`thrm-pill ${hud.sounding ? 'is-live' : ''}`}>
                <Radio size={13} />
                <span>{hud.sounding ? '发射中 · LIVE' : '按住舞台演奏 · HOLD'}</span>
              </span>
              <span className="thrm-pill">
                <Music size={13} />
                <span>
                  音高 {hud.note}
                  {hud.cents !== 0 ? ` (${hud.cents > 0 ? '+' : ''}${hud.cents}¢)` : ''} ·{' '}
                  {hud.freq.toFixed(1)} Hz
                </span>
              </span>
              <span className="thrm-pill">
                <Activity size={13} />
                <span>音量 {hud.volDb <= -47 ? '-∞' : `${hud.volDb.toFixed(1)}`} dB</span>
              </span>
              <span className="thrm-pill">
                <Waves size={13} />
                <span>电容耦合 {hud.capacitancePf.toFixed(1)} pF</span>
              </span>
            </div>

            <div className="thrm-quick-actions">
              <button
                type="button"
                className={`thrm-toggle-btn tactile-btn ${continuousPlay ? 'active' : ''}`}
                onClick={toggleContinuous}
              >
                <span>持续发声模式：{continuousPlay ? '开' : '关'}</span>
              </button>
              <button
                type="button"
                className={`thrm-toggle-btn tactile-btn ${muted ? 'is-muted' : ''}`}
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? '解除静音' : '静音'}
              >
                {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
                <span>{muted ? '已静音' : '音频就绪'}</span>
              </button>
            </div>
          </div>

          {/* Interactive HiDPI Electromagnetic Stage */}
          <div className="thrm-stage-wrap">
            <canvas
              ref={canvasRef}
              className="thrm-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={handlePointerLeave}
              aria-label="隔空电磁感应特雷门琴演奏舞台"
            />
            <div className="thrm-stage-hint mono" aria-hidden="true">
              ← 靠近铜环静音 / 抬高放大音量 · 向右靠近天线升高音调 →
            </div>
          </div>

          {/* Control Deck */}
          <div className="thrm-controls">
            <div className="thrm-ctrl-group">
              <span className="thrm-ctrl-label mono">音阶吸附 · SCALE QUANTIZE</span>
              <div className="thrm-seg-pills">
                {(
                  [
                    { id: 'continuous', label: '无极滑音' },
                    { id: 'pentatonic', label: '五声音阶' },
                    { id: 'major', label: 'C大调' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`thrm-seg-btn tactile-btn ${
                      scaleMode === item.id ? 'active' : ''
                    }`}
                    onClick={() => setScaleMode(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="thrm-ctrl-group">
              <span className="thrm-ctrl-label mono">音色波形 · OSCILLATOR</span>
              <div className="thrm-seg-pills">
                {(
                  [
                    { id: 'sine', label: '古典正弦' },
                    { id: 'triangle', label: '温暖三角' },
                    { id: 'sawtooth', label: '弦乐锯齿' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`thrm-seg-btn tactile-btn ${
                      waveType === item.id ? 'active' : ''
                    }`}
                    onClick={() => setWaveType(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="thrm-ctrl-group thrm-slider-group">
              <div className="thrm-slider-head mono">
                <span className="thrm-ctrl-label">颤音深度 · LFO VIBRATO</span>
                <span className="thrm-slider-val">{vibratoDepth}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={vibratoDepth}
                onChange={(e) => setVibratoDepth(Number(e.target.value))}
                className="thrm-range"
                aria-label="颤音深度"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
