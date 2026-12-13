import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Disc,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Waves,
} from 'lucide-react';
import './PvKaraokeWave.css';

type GlowThemeId = 'neon' | 'gold' | 'aurora';

interface LyricLine {
  text: string;
  sub: string;
  startBeat: number;
  endBeat: number;
}

interface PresetTrack {
  id: string;
  title: string;
  genre: string;
  defaultBpm: number;
  scaleHz: number[];
  lines: Array<{ text: string; sub: string; beats: number }>;
}

interface BeatSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
}

const PRESET_TRACKS: PresetTrack[] = [
  {
    id: 'synthpop',
    title: '星光序曲',
    genre: 'Synth Pop',
    defaultBpm: 118,
    scaleHz: [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25],
    lines: [
      { text: '霓虹在午夜的雨幕里慢慢苏醒', sub: 'Neon wakes beneath the midnight rain', beats: 8 },
      { text: '耳机里漏出一束滚烫的星光节拍', sub: 'Warm starlight beats spill from the headphones', beats: 8 },
      { text: '心跳和合成器浪潮一起向高空攀升', sub: 'Heartbeats climb with the synthwave tide', beats: 8 },
      { text: '把所有未说出口的梦折成发光纸鹤', sub: 'Folding unspoken dreams into glowing cranes', beats: 8 },
      { text: '倒数三秒冲破云层去拥抱整片银河', sub: 'Count down three, break the clouds into galaxy', beats: 8 },
      { text: '此刻的旋律将在记忆里永不褪色', sub: 'This melody will never fade inside memory', beats: 8 },
    ],
  },
  {
    id: 'citypop',
    title: '午夜电台',
    genre: 'City Pop',
    defaultBpm: 106,
    scaleHz: [220.0, 261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33],
    lines: [
      { text: '高架桥尽头的海风吹散橘色晚霞', sub: 'Coastal breeze scatters tangerine dusk', beats: 8 },
      { text: '磁带缓缓转动放出八十年代的微光', sub: 'Cassette spins out an eighties shimmer', beats: 8 },
      { text: '挡风玻璃映着整座城市的温柔灯海', sub: 'Windshield mirrors the gentle sea of lights', beats: 8 },
      { text: '收音机正播着我们最熟悉的那首副歌', sub: 'Radio plays our favorite chorus once more', beats: 8 },
      { text: '不必追问明天会在哪个路口转弯', sub: 'No need to ask where tomorrow turns', beats: 8 },
      { text: '只要今夜的律动还在指尖轻轻摇摆', sub: 'So long as tonight keeps swaying smoothly', beats: 8 },
    ],
  },
  {
    id: 'futurebass',
    title: '超新星节拍',
    genre: 'Future Bass',
    defaultBpm: 136,
    scaleHz: [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 783.99],
    lines: [
      { text: '引力归零瞬间听见超新星在耳畔轰鸣', sub: 'Zero gravity, hear the supernova roar', beats: 8 },
      { text: '棱镜折射出脉冲光束撕裂沉默夜空', sub: 'Prisms refract pulse beams across silent sky', beats: 8 },
      { text: '每一次重低音落点都点燃新的坐标', sub: 'Every sub-bass drop ignites a new coordinate', beats: 8 },
      { text: '顺着声波滑行穿越光年之外的梦境', sub: 'Surf the soundwave past light-years of dreams', beats: 8 },
      { text: '双手张开迎接这场盛大的极光骤雨', sub: 'Open arms to welcome the grand aurora shower', beats: 8 },
      { text: '让整座宇宙记住我们此刻共振频率', sub: 'Let the universe remember our resonant frequency', beats: 8 },
    ],
  },
];

const GLOW_THEMES: Record<
  GlowThemeId,
  {
    label: string;
    bgTop: string;
    bgBottom: string;
    primary: string;
    secondary: string;
    highlight: string;
    rgb1: [number, number, number];
    rgb2: [number, number, number];
  }
> = {
  neon: {
    label: '霓虹流光',
    bgTop: '#070a12',
    bgBottom: '#0c101b',
    primary: '#38bdf8',
    secondary: '#ff5b37',
    highlight: '#e0f2fe',
    rgb1: [56, 189, 248],
    rgb2: [255, 91, 55],
  },
  gold: {
    label: '暖阳鎏金',
    bgTop: '#0b0807',
    bgBottom: '#16100b',
    primary: '#f59e0b',
    secondary: '#ff6b35',
    highlight: '#fef3c7',
    rgb1: [245, 158, 11],
    rgb2: [255, 107, 53],
  },
  aurora: {
    label: '冰川极光',
    bgTop: '#060c0f',
    bgBottom: '#0a161b',
    primary: '#10b981',
    secondary: '#38bdf8',
    highlight: '#d1fae5',
    rgb1: [16, 185, 129],
    rgb2: [56, 189, 248],
  },
};

function formatTimecode(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function buildTimeline(rawLines: Array<{ text: string; sub: string; beats: number }>): {
  lines: LyricLine[];
  totalBeats: number;
} {
  let cursor = 0.5;
  const lines: LyricLine[] = rawLines.map((item) => {
    const startBeat = cursor;
    const endBeat = cursor + item.beats;
    cursor = endBeat + 0.5;
    return {
      text: item.text,
      sub: item.sub,
      startBeat,
      endBeat,
    };
  });
  return { lines, totalBeats: Math.max(8, cursor + 1) };
}

export function PvKaraokeWave() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inViewRef = useRef<boolean>(true);

  const [trackIndex, setTrackIndex] = useState<number>(0);
  const [bpm, setBpm] = useState<number>(PRESET_TRACKS[0].defaultBpm);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [theme, setTheme] = useState<GlowThemeId>('neon');
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const [customLyricsInput, setCustomLyricsInput] = useState<string>('');
  const [activeLineIdx, setActiveLineIdx] = useState<number>(0);
  const [activeBeatDot, setActiveBeatDot] = useState<number>(0);

  // Direct DOM refs for 60fps updates without React re-renders
  const charRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const scrubFillRef = useRef<HTMLDivElement | null>(null);
  const scrubThumbRef = useRef<HTMLDivElement | null>(null);
  const scrubInputRef = useRef<HTMLInputElement | null>(null);
  const timeCurrentRef = useRef<HTMLSpanElement | null>(null);

  // Playback engine refs
  const currentBeatRef = useRef<number>(0.8);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const bpmRef = useRef<number>(bpm);
  const themeRef = useRef<GlowThemeId>(theme);
  const audioEnabledRef = useRef<boolean>(audioEnabled);
  const activeLineIdxRef = useRef<number>(activeLineIdx);
  const lastStepIndexRef = useRef<number>(-1);
  const syllablePulseRef = useRef<number>(0);
  const lastCharIndexRef = useRef<number>(-1);

  // Web Audio refs (lazily created only on user toggle ON)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const masterGainRef = useRef<GainNode | null>(null);

  isPlayingRef.current = isPlaying;
  bpmRef.current = bpm;
  themeRef.current = theme;
  audioEnabledRef.current = audioEnabled;
  activeLineIdxRef.current = activeLineIdx;

  const currentTrack = PRESET_TRACKS[trackIndex];

  const timeline = useMemo(() => {
    const trimmed = customLyricsInput.trim();
    if (trimmed) {
      const parts = trimmed
        .split(/[/\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
        .slice(0, 10);
      if (parts.length > 0) {
        return buildTimeline(
          parts.map((text, idx) => ({
            text,
            sub: `Custom Verse 0${idx + 1}`,
            beats: Math.max(6, Math.min(10, Math.round(text.length * 0.55))),
          })),
        );
      }
    }
    return buildTimeline(currentTrack.lines);
  }, [customLyricsInput, currentTrack]);

  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;

  const scaleHzRef = useRef<number[]>(currentTrack.scaleHz);
  scaleHzRef.current = currentTrack.scaleHz;

  const totalDurationSec = (timeline.totalBeats / bpm) * 60;

  // Trigger a subtle studio melodic pulse on eighth-note step
  const triggerAudioStep = useCallback((stepIdx: number) => {
    const ctx = audioCtxRef.current;
    const master = masterGainRef.current;
    if (!ctx || !master || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const stepInBar = ((stepIdx % 8) + 8) % 8;

    // Soft warm sub-kick on beat 1 (step 0) and beat 3 (step 4)
    if (stepInBar === 0 || stepInBar === 4) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(112, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
      gain.gain.setValueAtTime(0.32, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    // Crisp subtle rhythmic tick on off-beats
    if (stepInBar % 2 === 1) {
      const tickOsc = ctx.createOscillator();
      const tickGain = ctx.createGain();
      tickOsc.type = 'triangle';
      tickOsc.frequency.setValueAtTime(stepInBar === 3 || stepInBar === 7 ? 1760 : 1320, now);
      tickGain.gain.setValueAtTime(0.045, now);
      tickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
      tickOsc.connect(tickGain);
      tickGain.connect(master);
      tickOsc.start(now);
      tickOsc.stop(now + 0.045);
    }

    // Gentle filtered pentatonic Rhodes/synth pulse
    if (stepInBar === 0 || stepInBar === 2 || stepInBar === 3 || stepInBar === 5 || stepInBar === 6) {
      const scale = scaleHzRef.current;
      const pattern = [0, 2, 4, 5, 4, 3, 2, 1];
      const noteFreq = scale[(pattern[stepInBar] + Math.floor(stepIdx / 8)) % scale.length];

      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(noteFreq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.frequency.exponentialRampToValueAtTime(460, now + 0.24);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.14, now + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      osc.start(now);
      osc.stop(now + 0.28);
    }
  }, []);

  const triggerAudioStepRef = useRef(triggerAudioStep);
  triggerAudioStepRef.current = triggerAudioStep;

  const toggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      if (next) {
        const AudioContextCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioContextCtor) {
          if (!audioCtxRef.current) {
            const ctx = new AudioContextCtor();
            const master = ctx.createGain();
            master.gain.value = 0.22;
            master.connect(ctx.destination);
            audioCtxRef.current = ctx;
            masterGainRef.current = master;
          }
          if (audioCtxRef.current.state === 'suspended') {
            void audioCtxRef.current.resume();
          }
        }
      } else if (audioCtxRef.current && audioCtxRef.current.state === 'running') {
        void audioCtxRef.current.suspend();
      }
      return next;
    });
  }, []);

  // Ensure AudioContext is cleanly closed on unmount
  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
        masterGainRef.current = null;
      }
    };
  }, []);

  const syncDomToBeat = useCallback((beat: number) => {
    const tl = timelineRef.current;
    const progress = Math.max(0, Math.min(1, beat / tl.totalBeats));

    if (scrubFillRef.current) {
      scrubFillRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
    }
    if (scrubThumbRef.current) {
      scrubThumbRef.current.style.left = `${(progress * 100).toFixed(2)}%`;
    }
    if (scrubInputRef.current) {
      scrubInputRef.current.value = String(Math.round(progress * 1000));
    }
    if (timeCurrentRef.current) {
      const sec = (beat / bpmRef.current) * 60;
      timeCurrentRef.current.textContent = formatTimecode(sec);
    }

    // Locate active line
    let foundIdx = tl.lines.length - 1;
    for (let i = 0; i < tl.lines.length; i += 1) {
      const line = tl.lines[i];
      const nextStart = tl.lines[i + 1]?.startBeat ?? tl.totalBeats;
      if (beat < nextStart - 0.12) {
        foundIdx = i;
        break;
      }
      if (beat >= line.startBeat && beat <= line.endBeat) {
        foundIdx = i;
        break;
      }
    }

    if (foundIdx !== activeLineIdxRef.current) {
      activeLineIdxRef.current = foundIdx;
      lastCharIndexRef.current = -1;
      setActiveLineIdx(foundIdx);
    }

    // Per-character karaoke sweep fill + spring syllable bounce + glow echo
    const activeLine = tl.lines[foundIdx];
    if (!activeLine) return;

    const chars = Array.from(activeLine.text);
    const charCount = Math.max(1, chars.length);
    const lineDuration = Math.max(0.5, activeLine.endBeat - activeLine.startBeat);
    const lineProgress = Math.max(
      0,
      Math.min(1, (beat - activeLine.startBeat) / lineDuration),
    );
    const exactCharPos = lineProgress * charCount;
    const currentCharIdx = Math.floor(exactCharPos);

    if (
      lineProgress > 0 &&
      lineProgress < 1 &&
      currentCharIdx !== lastCharIndexRef.current
    ) {
      lastCharIndexRef.current = currentCharIdx;
      syllablePulseRef.current = 1;
    }

    for (let i = 0; i < charCount; i += 1) {
      const el = charRefs.current[i];
      if (!el) continue;

      const charP = Math.max(0, Math.min(1, exactCharPos - i));
      const sweepPct = (charP * 100).toFixed(1);

      // Spring-like syllable lift peaks right as the sweep crosses the character
      let lift = 0;
      let glow = 0;
      if (charP > 0 && charP < 1) {
        lift = Math.sin(charP * Math.PI);
        glow = 0.55 + 0.45 * Math.sin(charP * Math.PI);
      } else if (charP >= 1) {
        const after = Math.max(0, 1 - (exactCharPos - (i + 1)) * 0.65);
        lift = after * 0.22;
        glow = 0.25 + after * 0.45;
      }

      el.style.setProperty('--sweep', `${sweepPct}%`);
      el.style.setProperty('--lift', lift.toFixed(3));
      el.style.setProperty('--glow', glow.toFixed(3));
    }
  }, []);

  const jumpToLine = useCallback(
    (idx: number) => {
      const line = timelineRef.current.lines[idx];
      if (!line) return;
      currentBeatRef.current = line.startBeat;
      lastStepIndexRef.current = Math.floor(line.startBeat * 2) - 1;
      activeLineIdxRef.current = idx;
      setActiveLineIdx(idx);
      setIsPlaying(true);
      syncDomToBeat(line.startBeat);
    },
    [syncDomToBeat],
  );

  const handleSelectTrack = (idx: number) => {
    setCustomLyricsInput('');
    setTrackIndex(idx);
    setBpm(PRESET_TRACKS[idx].defaultBpm);
    currentBeatRef.current = 0.5;
    lastStepIndexRef.current = -1;
    activeLineIdxRef.current = 0;
    setActiveLineIdx(0);
  };

  const handleScrubChange = (val: number) => {
    const beat = (val / 1000) * timelineRef.current.totalBeats;
    currentBeatRef.current = beat;
    lastStepIndexRef.current = Math.floor(beat * 2);
    syncDomToBeat(beat);
  };

  const handleRestart = () => {
    currentBeatRef.current = 0.5;
    lastStepIndexRef.current = -1;
    activeLineIdxRef.current = 0;
    setActiveLineIdx(0);
    setIsPlaying(true);
    syncDomToBeat(0.5);
  };

  // Re-sync char refs cleanly right after activeLineIdx changes
  useEffect(() => {
    syncDomToBeat(currentBeatRef.current);
  }, [activeLineIdx, timeline, syncDomToBeat]);

  // Main Canvas 2D Audio-Reactive Spectrum + Dual-Ribbon Wave + Playback Clock
  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 960;
    let height = 520;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const BAR_COUNT = 48;
    const barHeights = new Float32Array(BAR_COUNT);
    const peakCaps = new Float32Array(BAR_COUNT);
    const sparks: BeatSpark[] = [];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(320, Math.round(rect.width));
      height = Math.max(300, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(canvas);

    let rafId = 0;
    let lastTime = performance.now();
    let visualTime = 0;
    let lastQuarterBeat = -1;

    const draw = (now: number) => {
      if (!inViewRef.current) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const playing = isPlayingRef.current;
      const beatsPerSec = bpmRef.current / 60;

      if (playing) {
        visualTime += dt;
        currentBeatRef.current += dt * beatsPerSec;
        if (currentBeatRef.current >= timelineRef.current.totalBeats) {
          currentBeatRef.current = 0.5;
          lastStepIndexRef.current = -1;
        }

        // Eighth-note step trigger for optional Web Audio melodic pulse
        const stepIdx = Math.floor(currentBeatRef.current * 2);
        if (stepIdx !== lastStepIndexRef.current) {
          lastStepIndexRef.current = stepIdx;
          if (audioEnabledRef.current) {
            triggerAudioStepRef.current(stepIdx);
          }
          // Spawn subtle beat sparkles on strong downbeats
          if (stepIdx % 2 === 0 && sparks.length < 44) {
            for (let s = 0; s < 3; s += 1) {
              sparks.push({
                x: width * (0.15 + Math.random() * 0.7),
                y: height - 90 - Math.random() * 40,
                vx: (Math.random() - 0.5) * 32,
                vy: -(28 + Math.random() * 58),
                life: 0,
                maxLife: 0.9 + Math.random() * 0.8,
                r: 1.2 + Math.random() * 2,
              });
            }
          }
        }
      } else {
        visualTime += dt * 0.18;
      }

      // Sync beat indicator dots (only triggers React update 4x/bar)
      const qBeat = ((Math.floor(currentBeatRef.current) % 4) + 4) % 4;
      if (qBeat !== lastQuarterBeat) {
        lastQuarterBeat = qBeat;
        setActiveBeatDot(qBeat);
      }

      // Decay syllable burst
      syllablePulseRef.current = Math.max(0, syllablePulseRef.current - dt * 3.4);

      // Update karaoke DOM sweeps at 60fps
      syncDomToBeat(currentBeatRef.current);

      const palette = GLOW_THEMES[themeRef.current];
      const beatFrac = currentBeatRef.current - Math.floor(currentBeatRef.current);
      const kickEnv = playing ? Math.pow(1 - beatFrac, 3.2) : 0.12;
      const energy = playing ? 0.42 + kickEnv * 0.45 + syllablePulseRef.current * 0.35 : 0.14;

      // 1. Deep obsidian studio backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, palette.bgTop);
      bgGrad.addColorStop(1, palette.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Beat-pulsing atmospheric focal glow behind active hero lyric
      const [r1, g1, b1] = palette.rgb1;
      const [r2, g2, b2] = palette.rgb2;

      const glowR = width * (0.34 + kickEnv * 0.08);
      const centerGlow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.43,
        12,
        width * 0.5,
        height * 0.43,
        glowR,
      );
      centerGlow.addColorStop(0, `rgba(${r1}, ${g1}, ${b1}, ${(0.12 + kickEnv * 0.1).toFixed(3)})`);
      centerGlow.addColorStop(0.55, `rgba(${r2}, ${g2}, ${b2}, ${(0.06 + syllablePulseRef.current * 0.05).toFixed(3)})`);
      centerGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = centerGlow;
      ctx.fillRect(0, 0, width, height);

      // 3. Silky Dual-Ribbon Audio-Reactive Frequency Waveform
      const waveBaseY = height * 0.68;
      const drawRibbon = (
        phaseShift: number,
        ampScale: number,
        strokeCol: string,
        fillTop: string,
        freqMul: number,
      ) => {
        ctx.save();
        ctx.beginPath();
        const segments = 96;
        for (let i = 0; i <= segments; i += 1) {
          const u = i / segments;
          const x = u * width;
          const envelope = Math.sin(u * Math.PI);
          const harmonic =
            Math.sin(u * Math.PI * 4 * freqMul - visualTime * 3.1 + phaseShift) * 0.55 +
            Math.sin(u * Math.PI * 9 * freqMul + visualTime * 4.8 + phaseShift * 1.7) * 0.28 +
            Math.cos(u * Math.PI * 15 - visualTime * 6.2) * 0.17;
          const y = waveBaseY + harmonic * envelope * (24 + energy * 44) * ampScale;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }

        // Glow stroke
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 2.2;
        ctx.shadowColor = strokeCol;
        ctx.shadowBlur = 16;
        ctx.stroke();

        // Subtle translucent curtain fill down to spectrum baseline
        ctx.shadowBlur = 0;
        ctx.lineTo(width, height);
        ctx.lineTo(0, height);
        ctx.closePath();
        const fillGrad = ctx.createLinearGradient(0, waveBaseY - 40, 0, height);
        fillGrad.addColorStop(0, fillTop);
        fillGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = fillGrad;
        ctx.fill();
        ctx.restore();
      };

      drawRibbon(0, 1.0, palette.primary, `rgba(${r1}, ${g1}, ${b1}, 0.12)`, 1.0);
      drawRibbon(2.1, 0.82, palette.secondary, `rgba(${r2}, ${g2}, ${b2}, 0.09)`, 1.24);

      // 4. Mirrored Beat-Pulsing Spectrum Bars along bottom horizon
      const specBottom = height - 80;
      const specWidth = Math.min(width - 56, 860);
      const specLeft = (width - specWidth) * 0.5;
      const barSlot = specWidth / BAR_COUNT;
      const barW = Math.max(3, barSlot * 0.54);

      ctx.save();
      for (let i = 0; i < BAR_COUNT; i += 1) {
        const distCenter = Math.abs(i - (BAR_COUNT - 1) * 0.5) / ((BAR_COUNT - 1) * 0.5);
        const bell = Math.pow(1 - distCenter * 0.82, 1.45);
        const waveMod =
          0.5 +
          0.5 *
            Math.sin(i * 0.55 - visualTime * 5.2 + Math.cos(i * 0.23 + visualTime * 2.1));
        const target =
          (8 + bell * (22 + kickEnv * 58 + syllablePulseRef.current * 34) * (0.35 + waveMod * 0.85)) *
          (playing ? 1 : 0.26);

        const attack = target > barHeights[i] ? 0.36 : 0.14;
        barHeights[i] += (target - barHeights[i]) * attack;

        if (barHeights[i] > peakCaps[i]) {
          peakCaps[i] = barHeights[i];
        } else {
          peakCaps[i] = Math.max(barHeights[i], peakCaps[i] - dt * 42);
        }

        const x = specLeft + i * barSlot + (barSlot - barW) * 0.5;
        const h = barHeights[i];
        const y = specBottom - h;

        const t = i / (BAR_COUNT - 1);
        const cr = Math.round(r1 + (r2 - r1) * t);
        const cg = Math.round(g1 + (g2 - g1) * t);
        const cb = Math.round(b1 + (b2 - b1) * t);

        const barGrad = ctx.createLinearGradient(0, y, 0, specBottom);
        barGrad.addColorStop(0, `rgba(${cr}, ${cg}, ${cb}, 0.92)`);
        barGrad.addColorStop(1, `rgba(${cr}, ${cg}, ${cb}, 0.14)`);
        ctx.fillStyle = barGrad;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, h, [3, 3, 0, 0]);
        ctx.fill();

        // Floating peak-hold dot
        ctx.fillStyle = palette.highlight;
        ctx.globalAlpha = 0.72;
        ctx.fillRect(x, specBottom - peakCaps[i] - 4, barW, 2);
        ctx.globalAlpha = 1;
      }
      ctx.restore();

      // 5. Rising beat sparkles
      if (sparks.length > 0) {
        ctx.save();
        for (let i = sparks.length - 1; i >= 0; i -= 1) {
          const sp = sparks[i];
          sp.life += dt;
          if (sp.life >= sp.maxLife) {
            sparks.splice(i, 1);
            continue;
          }
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
          const alpha = 1 - sp.life / sp.maxLife;
          ctx.globalAlpha = alpha * 0.78;
          ctx.fillStyle = palette.highlight;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, sp.r * alpha, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    const startLoop = () => {
      if (rafId === 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(draw);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries[0]?.isIntersecting ?? true;
        inViewRef.current = visible;
        if (visible) {
          startLoop();
        } else if (rafId !== 0) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      },
      { threshold: 0.05 },
    );

    observer.observe(section);
    startLoop();

    return () => {
      inViewRef.current = false;
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      observer.disconnect();
    };
  }, [syncDomToBeat]);

  // Center active line smoothly in focal viewport
  const ROW_STEP = 88;
  const trackOffsetY = Math.round(108 - activeLineIdx * ROW_STEP);

  return (
    <section ref={sectionRef} id="pvkaraoke" className="section-block pvkara-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 80 / 80 · 文字特效 · RHYTHM KARAOKE PV
            </div>
            <h2 className="specimen-title">
              律动卡拉 OK 流光扫字与频谱字幕{' '}
              <span className="serif-italic">Rhythm Karaoke PV</span>
            </h2>
          </div>
          <p className="specimen-desc">
            灵感源自现代音乐视频与流媒体实时歌词舞台：逐字渐变流光扫字填充、音节弹性跃动与发光轮廓残影，并与双丝带频谱波形和节拍光柱精准同步。
          </p>
        </div>

        <div className="pvkara-shell">
          {/* Interactive Karaoke Stage */}
          <div className="pvkara-stage" data-theme={theme}>
            <canvas ref={canvasRef} className="pvkara-canvas" aria-hidden="true" />

            {/* Top HUD */}
            <div className="pvkara-hud-top">
              <div className="pvkara-track-chip">
                <span className={`pvkara-disc ${isPlaying ? '' : 'is-paused'}`}>
                  <Disc size={16} />
                </span>
                <strong>
                  {customLyricsInput.trim()
                    ? '自定义歌词舞台'
                    : `${currentTrack.title} · ${currentTrack.genre}`}
                </strong>
                <span className="pvkara-bpm-tag">{bpm} BPM</span>
              </div>

              <div className="pvkara-beat-dots" aria-label="四拍节拍指示器">
                {[0, 1, 2, 3].map((dot) => (
                  <span
                    key={dot}
                    className={`pvkara-beat-dot ${isPlaying && activeBeatDot === dot ? 'lit' : ''}`}
                  />
                ))}
              </div>
            </div>

            {/* Multi-line Scrolling Karaoke Viewport */}
            <div className="pvkara-viewport">
              <div
                className="pvkara-track"
                style={{ transform: `translate3d(0, ${trackOffsetY}px, 0)` }}
              >
                {timeline.lines.map((line, idx) => {
                  const delta = idx - activeLineIdx;
                  const stateClass =
                    delta === 0
                      ? 'is-active'
                      : delta < 0
                        ? delta === -1
                          ? 'is-past'
                          : 'is-far'
                        : delta === 1
                          ? 'is-upcoming'
                          : 'is-far';

                  return (
                    <button
                      key={`${idx}-${line.text}`}
                      type="button"
                      className={`pvkara-line-btn ${stateClass}`}
                      onClick={() => jumpToLine(idx)}
                      aria-label={`跳转到第 ${idx + 1} 句：${line.text}`}
                    >
                      <span className="pvkara-line-text">
                        {delta === 0
                          ? Array.from(line.text).map((ch, cIdx) => (
                              <span
                                key={`${idx}-${cIdx}`}
                                ref={(el) => {
                                  charRefs.current[cIdx] = el;
                                }}
                                className="pvkara-char"
                              >
                                <span className="pvkara-char-base">{ch}</span>
                                <span className="pvkara-char-echo" aria-hidden="true">
                                  {ch}
                                </span>
                                <span className="pvkara-char-fill" aria-hidden="true">
                                  {ch}
                                </span>
                              </span>
                            ))
                          : line.text}
                      </span>
                      <span className="pvkara-line-sub">{line.sub}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Embedded Transport & Scrubber Bar */}
            <div className="pvkara-transport">
              <button
                type="button"
                className="pvkara-play-btn"
                onClick={() => setIsPlaying((p) => !p)}
                aria-label={isPlaying ? '暂停歌词播放' : '开始歌词播放'}
              >
                {isPlaying ? <Pause size={16} /> : <Play size={16} style={{ marginLeft: 2 }} />}
              </button>

              <div className="pvkara-timecode">
                <strong ref={timeCurrentRef}>00:00</strong>{' '}
                <span>/ {formatTimecode(totalDurationSec)}</span>
              </div>

              <div className="pvkara-scrubber-wrap">
                <div className="pvkara-scrubber-rail">
                  <div ref={scrubFillRef} className="pvkara-scrubber-fill" />
                </div>
                <div className="pvkara-scrubber-ticks" aria-hidden="true">
                  {timeline.lines.map((line, idx) => (
                    <span
                      key={idx}
                      className="pvkara-scrubber-tick"
                      style={{
                        left: `${((line.startBeat / timeline.totalBeats) * 100).toFixed(2)}%`,
                      }}
                    />
                  ))}
                </div>
                <div ref={scrubThumbRef} className="pvkara-scrubber-thumb" />
                <input
                  ref={scrubInputRef}
                  type="range"
                  className="pvkara-scrubber-input"
                  min={0}
                  max={1000}
                  defaultValue={0}
                  onChange={(e) => handleScrubChange(Number(e.target.value))}
                  aria-label="拖动时间轴进度"
                />
              </div>

              <button
                type="button"
                className={`pvkara-audio-btn ${audioEnabled ? 'is-on' : ''}`}
                onClick={toggleAudio}
                aria-label="切换节拍伴奏音"
              >
                {audioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>节拍伴奏音：{audioEnabled ? '开' : '关'}</span>
              </button>
            </div>
          </div>

          {/* Control Deck */}
          <div className="pvkara-deck">
            <div className="pvkara-deck-row">
              {/* Preset Lyric Tracks */}
              <div className="pvkara-group">
                <span className="pvkara-label">
                  <Music size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  曲目歌词
                </span>
                <div className="pvkara-pills">
                  {PRESET_TRACKS.map((track, idx) => (
                    <button
                      key={track.id}
                      type="button"
                      className={`pvkara-pill ${!customLyricsInput.trim() && trackIndex === idx ? 'active' : ''}`}
                      onClick={() => handleSelectTrack(idx)}
                    >
                      {track.title} · {track.genre}
                    </button>
                  ))}
                </div>
              </div>

              {/* Glow Color Themes */}
              <div className="pvkara-group">
                <span className="pvkara-label">
                  <Sparkles size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  流光配色
                </span>
                <div className="pvkara-pills">
                  {(['neon', 'gold', 'aurora'] as GlowThemeId[]).map((tid) => (
                    <button
                      key={tid}
                      type="button"
                      className={`pvkara-pill ${theme === tid ? 'active' : ''}`}
                      onClick={() => setTheme(tid)}
                    >
                      {GLOW_THEMES[tid].label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="pvkara-deck-row">
              {/* Custom Lyric Lines Input */}
              <div className="pvkara-custom-wrap">
                <span className="pvkara-label">
                  <Waves size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                  自定义歌词
                </span>
                <input
                  type="text"
                  className="pvkara-input"
                  value={customLyricsInput}
                  onChange={(e) => {
                    setCustomLyricsInput(e.target.value);
                    currentBeatRef.current = 0.5;
                    activeLineIdxRef.current = 0;
                    setActiveLineIdx(0);
                  }}
                  placeholder="输入多行歌词，用 / 分隔（点击任意歌词行可直接跳转）"
                  aria-label="自定义卡拉 OK 多行歌词"
                />
                {customLyricsInput && (
                  <button
                    type="button"
                    className="pvkara-btn"
                    onClick={() => {
                      setCustomLyricsInput('');
                      handleRestart();
                    }}
                  >
                    恢复预设
                  </button>
                )}
              </div>

              {/* BPM Slider + Restart */}
              <div className="pvkara-group">
                <div className="pvkara-slider-wrap">
                  <span className="pvkara-label">
                    <Activity size={12} style={{ verticalAlign: '-2px', marginRight: 4 }} />
                    BPM 流速
                  </span>
                  <input
                    type="range"
                    className="pvkara-range"
                    min={72}
                    max={168}
                    step={2}
                    value={bpm}
                    onChange={(e) => setBpm(Number(e.target.value))}
                    aria-label="BPM 流速调节"
                  />
                  <span className="pvkara-range-val">{bpm} BPM</span>
                </div>

                <button
                  type="button"
                  className="pvkara-btn"
                  onClick={handleRestart}
                >
                  <RotateCcw size={13} />
                  <span>从头播放</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
