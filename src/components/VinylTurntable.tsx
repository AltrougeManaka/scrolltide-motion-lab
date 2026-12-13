import { useCallback, useEffect, useRef, useState } from 'react';
import { Disc, Gauge, Pause, Play, Radio, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import './VinylTurntable.css';

type BaseRpm = 33.3 | 45;
type DeckStatus = 'idle' | 'locked' | 'scratching' | 'coasting';

// Warm lo-fi jazz chord progression (Hz for Cmaj9 / Am9 / Dm9 / G13)
const CHORD_VOICINGS: number[][] = [
  [130.81, 164.81, 196.0, 246.94, 293.66], // Cmaj9
  [110.0, 164.81, 196.0, 246.94, 261.63], // Am9
  [146.83, 174.61, 220.0, 261.63, 329.63], // Dm9
  [98.0, 164.81, 174.61, 220.0, 246.94], // G13
];

interface VinylAudioEngine {
  ctx: AudioContext;
  masterGain: GainNode;
  musicGain: GainNode;
  filter: BiquadFilterNode;
  oscs: OscillatorNode[];
  crackleGain: GainNode;
  crackleSource: AudioBufferSourceNode;
  scratchGain: GainNode;
  scratchFilter: BiquadFilterNode;
  scratchSource: AudioBufferSourceNode;
}

export function VinylTurntable() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const platterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inViewRef = useRef<boolean>(true);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [baseRpm, setBaseRpm] = useState<BaseRpm>(33.3);
  const [pitchPct, setPitchPct] = useState<number>(0);
  const [crackleOn, setCrackleOn] = useState<boolean>(true);
  const [isScratching, setIsScratching] = useState<boolean>(false);
  const [hudRpm, setHudRpm] = useState<number>(0);
  const [deckStatus, setDeckStatus] = useState<DeckStatus>('idle');
  const [armAngleDeg, setArmAngleDeg] = useState<number>(0);

  // Physics refs
  const angleRef = useRef<number>(0.4); // platter rotation in radians
  const omegaRef = useRef<number>(0); // angular velocity rad/s
  const grooveProgressRef = useRef<number>(0); // 0..1 across record
  const isPlayingRef = useRef<boolean>(false);
  const baseRpmRef = useRef<BaseRpm>(33.3);
  const pitchPctRef = useRef<number>(0);
  const crackleOnRef = useRef<boolean>(true);

  // Drag / scratch pointer tracking
  const draggingRef = useRef<boolean>(false);
  const lastPointerAngleRef = useRef<number>(0);
  const scratchVelRef = useRef<number>(0);

  // Web Audio engine ref
  const audioRef = useRef<VinylAudioEngine | null>(null);
  const currentChordIdxRef = useRef<number>(0);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    baseRpmRef.current = baseRpm;
  }, [baseRpm]);
  useEffect(() => {
    pitchPctRef.current = pitchPct;
  }, [pitchPct]);
  useEffect(() => {
    crackleOnRef.current = crackleOn;
  }, [crackleOn]);

  const ensureAudioEngine = useCallback((): VinylAudioEngine | null => {
    if (typeof window === 'undefined') return null;
    if (!audioRef.current) {
      const AudioCtxCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtxCtor) return null;

      const ctx = new AudioCtxCtor();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.65;
      masterGain.connect(ctx.destination);

      // Warm lo-fi tone filter
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 1150;
      filter.Q.value = 1.4;

      const musicGain = ctx.createGain();
      musicGain.gain.value = 0.0001;
      filter.connect(musicGain);
      musicGain.connect(masterGain);

      // 5 harmonic voices for rich electric-piano vinyl chord loop
      const oscs: OscillatorNode[] = CHORD_VOICINGS[0].map((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'sine' : idx % 2 === 0 ? 'triangle' : 'sine';
        osc.frequency.value = freq;
        const vGain = ctx.createGain();
        vGain.gain.value = idx === 0 ? 0.24 : 0.12;
        osc.connect(vGain);
        vGain.connect(filter);
        osc.start();
        return osc;
      });

      // Procedural vinyl crackle & warm dust pops buffer (3 seconds looping)
      const crackleLen = ctx.sampleRate * 3;
      const crackleBuf = ctx.createBuffer(1, crackleLen, ctx.sampleRate);
      const cData = crackleBuf.getChannelData(0);
      for (let i = 0; i < crackleLen; i++) {
        const hiss = (Math.random() * 2 - 1) * 0.018;
        let pop = 0;
        const r = Math.random();
        if (r > 0.99935) {
          pop = (Math.random() * 2 - 1) * 0.62;
        } else if (r > 0.9965) {
          pop = (Math.random() * 2 - 1) * 0.16;
        }
        cData[i] = hiss + pop;
      }
      const crackleSource = ctx.createBufferSource();
      crackleSource.buffer = crackleBuf;
      crackleSource.loop = true;

      const crackleHp = ctx.createBiquadFilter();
      crackleHp.type = 'bandpass';
      crackleHp.frequency.value = 2600;
      crackleHp.Q.value = 0.7;

      const crackleGain = ctx.createGain();
      crackleGain.gain.value = 0.0001;
      crackleSource.connect(crackleHp);
      crackleHp.connect(crackleGain);
      crackleGain.connect(masterGain);
      crackleSource.start();

      // Dedicated stylus scratch scrub noise source
      const scratchLen = ctx.sampleRate * 1.5;
      const scratchBuf = ctx.createBuffer(1, scratchLen, ctx.sampleRate);
      const sData = scratchBuf.getChannelData(0);
      for (let i = 0; i < scratchLen; i++) {
        // Textured groove chirp noise
        const t = i / ctx.sampleRate;
        sData[i] =
          (Math.random() * 2 - 1) * 0.5 +
          Math.sin(t * 2 * Math.PI * 520) * 0.25 +
          Math.sin(t * 2 * Math.PI * 1080) * 0.15;
      }
      const scratchSource = ctx.createBufferSource();
      scratchSource.buffer = scratchBuf;
      scratchSource.loop = true;

      const scratchFilter = ctx.createBiquadFilter();
      scratchFilter.type = 'bandpass';
      scratchFilter.frequency.value = 1200;
      scratchFilter.Q.value = 4.2;

      const scratchGain = ctx.createGain();
      scratchGain.gain.value = 0.0001;

      scratchSource.connect(scratchFilter);
      scratchFilter.connect(scratchGain);
      scratchGain.connect(masterGain);
      scratchSource.start();

      audioRef.current = {
        ctx,
        masterGain,
        musicGain,
        filter,
        oscs,
        crackleGain,
        crackleSource,
        scratchGain,
        scratchFilter,
        scratchSource,
      };
    }

    if (audioRef.current.ctx.state === 'suspended') {
      void audioRef.current.ctx.resume();
    }
    return audioRef.current;
  }, []);

  const togglePower = useCallback(() => {
    setIsPlaying((prev) => {
      const next = !prev;
      if (next) {
        ensureAudioEngine();
      }
      return next;
    });
  }, [ensureAudioEngine]);

  const handleResetPitch = useCallback(() => {
    setPitchPct(0);
  }, []);

  // Pointer scratching handlers on platter canvas
  const getAngleFromPointer = useCallback((clientX: number, clientY: number): number => {
    const canvas = platterCanvasRef.current;
    if (!canvas) return 0;
    const rect = canvas.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    return Math.atan2(clientY - cy, clientX - cx);
  }, []);

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const canvas = platterCanvasRef.current;
      if (!canvas) return;
      canvas.setPointerCapture(e.pointerId);
      draggingRef.current = true;
      setIsScratching(true);
      lastPointerAngleRef.current = getAngleFromPointer(e.clientX, e.clientY);
      scratchVelRef.current = 0;

      // Lazily start audio engine if user scratches while deck is active
      if (isPlayingRef.current) {
        ensureAudioEngine();
      }
    },
    [ensureAudioEngine, getAngleFromPointer]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (!draggingRef.current) return;
      const curAngle = getAngleFromPointer(e.clientX, e.clientY);
      let delta = curAngle - lastPointerAngleRef.current;
      if (delta > Math.PI) delta -= Math.PI * 2;
      if (delta < -Math.PI) delta += Math.PI * 2;
      lastPointerAngleRef.current = curAngle;

      angleRef.current += delta;
      // Estimate instantaneous angular velocity (~60fps)
      scratchVelRef.current = scratchVelRef.current * 0.45 + delta * 60 * 0.55;
      omegaRef.current = scratchVelRef.current;
    },
    [getAngleFromPointer]
  );

  const endScratch = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsScratching(false);
    const canvas = platterCanvasRef.current;
    if (canvas && canvas.hasPointerCapture(e.pointerId)) {
      canvas.releasePointerCapture(e.pointerId);
    }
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

  // Main physics + HiDPI Canvas render + Audio modulation loop
  useEffect(() => {
    const canvas = platterCanvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return;

    let rafId = 0;
    let size = 380;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      size = Math.max(240, Math.floor(Math.min(rect.width, rect.height)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let lastTime = performance.now();
    let hudTick = 0;
    let smoothArm = 0;

    const renderPlatter = (now: number) => {
      rafId = window.requestAnimationFrame(renderPlatter);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      if (!inViewRef.current) return;

      // Target angular velocity rad/s from RPM & Pitch Fader
      const targetRpm = isPlayingRef.current
        ? baseRpmRef.current * (1 + pitchPctRef.current / 100)
        : 0;
      const targetOmega = (targetRpm * Math.PI * 2) / 60;

      if (draggingRef.current) {
        // Decay scratch velocity gently if user holds finger still on vinyl
        scratchVelRef.current *= Math.pow(0.02, dt);
        omegaRef.current = scratchVelRef.current;
      } else {
        // Direct-drive torque recovery when playing, bearing coast-down when off
        const response = isPlayingRef.current ? 5.2 : 1.9;
        omegaRef.current += (targetOmega - omegaRef.current) * Math.min(1, response * dt);
        if (!isPlayingRef.current && Math.abs(omegaRef.current) < 0.015) {
          omegaRef.current = 0;
        }
        angleRef.current += omegaRef.current * dt;
      }

      // Advance groove position subtly with rotation
      grooveProgressRef.current =
        (grooveProgressRef.current + omegaRef.current * dt * 0.0018 + 1) % 1;

      // Smooth articulated S-curve tonearm angle
      const targetArm = isPlayingRef.current ? 21.5 + grooveProgressRef.current * 11 : 0;
      smoothArm += (targetArm - smoothArm) * Math.min(1, 5.5 * dt);

      // Update Web Audio engine dynamically
      const audio = audioRef.current;
      if (audio && audio.ctx.state === 'running') {
        const t = audio.ctx.currentTime;
        const curRpm = (omegaRef.current * 60) / (Math.PI * 2);
        const speedRatio = curRpm / 33.3;
        const absSpeed = Math.abs(speedRatio);

        // Pick chord based on cumulative angle so scratching forward/back scrubs chords
        const chordFloat = Math.abs(angleRef.current * 0.14);
        const chordIdx = Math.floor(chordFloat) % CHORD_VOICINGS.length;
        currentChordIdxRef.current = chordIdx;

        // Subtle analog wow & flutter
        const flutter = 1 + Math.sin(now * 0.0042) * 0.0035;
        const pitchMult = Math.max(0.22, Math.min(2.6, Math.max(0.18, absSpeed) * flutter));

        const voicing = CHORD_VOICINGS[chordIdx];
        for (let i = 0; i < audio.oscs.length; i++) {
          const targetFreq = voicing[i] * pitchMult;
          audio.oscs[i].frequency.setTargetAtTime(targetFreq, t, 0.03);
        }

        // Lofi filter warmth opens slightly with higher RPM or scratching
        const scratchIntensity = draggingRef.current
          ? Math.min(1, Math.abs(omegaRef.current) / 14)
          : 0;
        const cutoff = isPlayingRef.current
          ? 760 + Math.min(2200, absSpeed * 520 + scratchIntensity * 1400)
          : 420;
        audio.filter.frequency.setTargetAtTime(cutoff, t, 0.035);

        // Music output level tracks platter spin & needle on groove
        const needleDown = smoothArm > 14;
        const musicLevel =
          needleDown && absSpeed > 0.04
            ? Math.min(0.42, 0.12 + absSpeed * 0.24)
            : 0.0001;
        audio.musicGain.gain.setTargetAtTime(musicLevel, t, 0.05);

        // Vinyl crackle noise level
        const crackleLevel =
          crackleOnRef.current && needleDown && absSpeed > 0.05
            ? Math.min(0.32, 0.14 + absSpeed * 0.1)
            : 0.0001;
        audio.crackleGain.gain.setTargetAtTime(crackleLevel, t, 0.06);

        // Stylus scratch scrub chirp when dragging briskly
        const scrubLevel =
          draggingRef.current && Math.abs(omegaRef.current) > 1.8
            ? Math.min(0.36, (Math.abs(omegaRef.current) - 1.8) * 0.024)
            : 0.0001;
        audio.scratchFilter.frequency.setTargetAtTime(
          650 + Math.min(2600, Math.abs(omegaRef.current) * 140),
          t,
          0.025
        );
        audio.scratchGain.gain.setTargetAtTime(scrubLevel, t, 0.025);
      }

      // Throttled React HUD telemetry (~15 Hz)
      hudTick++;
      if (hudTick % 4 === 0) {
        const liveRpm = (omegaRef.current * 60) / (Math.PI * 2);
        setHudRpm(liveRpm);
        setArmAngleDeg(smoothArm);
        if (draggingRef.current) {
          setDeckStatus('scratching');
        } else if (isPlayingRef.current && Math.abs(omegaRef.current - targetOmega) < 0.25) {
          setDeckStatus('locked');
        } else if (Math.abs(omegaRef.current) > 0.08) {
          setDeckStatus('coasting');
        } else {
          setDeckStatus('idle');
        }
      }

      // === DRAW HI-DPI VINYL PLATTER ===
      const cx = size * 0.5;
      const cy = size * 0.5;
      const outerR = size * 0.485;
      const vinylR = size * 0.44;
      const labelR = size * 0.165;

      ctx2d.clearRect(0, 0, size, size);

      // Platter ambient recess shadow
      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, outerR + 3, 0, Math.PI * 2);
      ctx2d.fillStyle = '#050608';
      ctx2d.fill();

      // Machined aluminum platter outer bezel
      const rimGrad = ctx2d.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
      rimGrad.addColorStop(0, '#363c48');
      rimGrad.addColorStop(0.5, '#191d24');
      rimGrad.addColorStop(1, '#2b303a');
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, outerR, 0, Math.PI * 2);
      ctx2d.fillStyle = rimGrad;
      ctx2d.fill();

      // Rotating Technics strobe dots along beveled platter edge
      const dotCount = 72;
      const strobeR = outerR - 6.5;
      ctx2d.save();
      ctx2d.translate(cx, cy);
      ctx2d.rotate(angleRef.current);
      for (let i = 0; i < dotCount; i++) {
        const a = (i / dotCount) * Math.PI * 2;
        const dx = Math.cos(a) * strobeR;
        const dy = Math.sin(a) * strobeR;
        const isMajor = i % 2 === 0;
        ctx2d.beginPath();
        ctx2d.arc(dx, dy, isMajor ? 2.1 : 1.15, 0, Math.PI * 2);
        ctx2d.fillStyle = isPlayingRef.current
          ? 'rgba(255, 165, 130, 0.85)'
          : 'rgba(215, 224, 238, 0.48)';
        ctx2d.fill();
      }
      ctx2d.restore();

      // Main obsidian vinyl disc
      const vinylGrad = ctx2d.createRadialGradient(cx, cy, labelR, cx, cy, vinylR);
      vinylGrad.addColorStop(0, '#13151a');
      vinylGrad.addColorStop(0.5, '#0b0c10');
      vinylGrad.addColorStop(1, '#14171d');
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, vinylR, 0, Math.PI * 2);
      ctx2d.fillStyle = vinylGrad;
      ctx2d.fill();

      // Concentric vinyl micro-grooves & track divider bands
      const grooveStart = labelR + 12;
      const grooveEnd = vinylR - 5;
      const grooveSteps = 34;
      for (let g = 0; g < grooveSteps; g++) {
        const tNorm = g / grooveSteps;
        const r = grooveStart + tNorm * (grooveEnd - grooveStart);
        const isTrackGap = g === 10 || g === 21 || g === 31;
        ctx2d.beginPath();
        ctx2d.arc(cx, cy, r, 0, Math.PI * 2);
        ctx2d.strokeStyle = isTrackGap
          ? 'rgba(255, 255, 255, 0.13)'
          : g % 2 === 0
            ? 'rgba(255, 255, 255, 0.045)'
            : 'rgba(0, 0, 0, 0.42)';
        ctx2d.lineWidth = isTrackGap ? 1.4 : 0.75;
        ctx2d.stroke();
      }

      // Authentic anisotropic vinyl specular light cones (fixed room light angle)
      ctx2d.save();
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, vinylR - 1, 0, Math.PI * 2);
      ctx2d.clip();

      const drawLightCone = (rotAngle: number, alpha: number) => {
        ctx2d.save();
        ctx2d.translate(cx, cy);
        ctx2d.rotate(rotAngle);
        const coneGrad = ctx2d.createLinearGradient(0, -vinylR, 0, vinylR);
        coneGrad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        coneGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.01)');
        coneGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.01)');
        coneGrad.addColorStop(1, `rgba(255, 255, 255, ${alpha * 0.8})`);
        ctx2d.beginPath();
        ctx2d.moveTo(0, 0);
        ctx2d.arc(0, 0, vinylR, -0.34, 0.34);
        ctx2d.closePath();
        ctx2d.moveTo(0, 0);
        ctx2d.arc(0, 0, vinylR, Math.PI - 0.34, Math.PI + 0.34);
        ctx2d.closePath();
        ctx2d.fillStyle = coneGrad;
        ctx2d.fill();
        ctx2d.restore();
      };
      drawLightCone(-0.62, 0.14);
      drawLightCone(0.85, 0.045);
      ctx2d.restore();

      // Rotating Center Vinyl Record Label
      ctx2d.save();
      ctx2d.translate(cx, cy);
      ctx2d.rotate(angleRef.current);

      const labelGrad = ctx2d.createRadialGradient(-8, -8, 4, 0, 0, labelR);
      labelGrad.addColorStop(0, '#ff6d47');
      labelGrad.addColorStop(0.68, '#d94524');
      labelGrad.addColorStop(1, '#9c2d15');
      ctx2d.beginPath();
      ctx2d.arc(0, 0, labelR, 0, Math.PI * 2);
      ctx2d.fillStyle = labelGrad;
      ctx2d.fill();

      // Inner decorative ring & visual rotation marker stripe
      ctx2d.beginPath();
      ctx2d.arc(0, 0, labelR - 6, 0, Math.PI * 2);
      ctx2d.strokeStyle = 'rgba(244, 245, 247, 0.35)';
      ctx2d.lineWidth = 1;
      ctx2d.stroke();

      // High-contrast cue stripe (makes spinning & scratching immediately readable!)
      ctx2d.fillStyle = '#0c0e12';
      ctx2d.fillRect(-labelR + 7, -3.5, labelR * 0.62, 7);

      ctx2d.fillStyle = 'rgba(255, 248, 240, 0.92)';
      ctx2d.font = '700 9px "JetBrains Mono", monospace';
      ctx2d.textAlign = 'center';
      ctx2d.fillText('SCROLLTIDE', 0, -labelR * 0.42);
      ctx2d.font = '600 8px "JetBrains Mono", monospace';
      ctx2d.fillStyle = 'rgba(12, 14, 18, 0.82)';
      ctx2d.fillText('SIDE A · ST-071', 0, labelR * 0.56);

      ctx2d.restore();

      // Machined center spindle pin
      const spindleGrad = ctx2d.createRadialGradient(cx - 2, cy - 2, 1, cx, cy, 7);
      spindleGrad.addColorStop(0, '#f4f6fa');
      spindleGrad.addColorStop(0.6, '#7a8496');
      spindleGrad.addColorStop(1, '#1d2027');
      ctx2d.beginPath();
      ctx2d.arc(cx, cy, 6.5, 0, Math.PI * 2);
      ctx2d.fillStyle = spindleGrad;
      ctx2d.fill();

      ctx2d.restore();
    };

    rafId = window.requestAnimationFrame(renderPlatter);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Audio cleanup on unmount
  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      if (audio) {
        try {
          audio.oscs.forEach((o) => o.stop());
          audio.crackleSource.stop();
          audio.scratchSource.stop();
        } catch {
          // ignore already-stopped nodes
        }
        void audio.ctx.close();
        audioRef.current = null;
      }
    };
  }, []);

  const statusTextMap: Record<DeckStatus, string> = {
    idle: '唱盘待机 STANDBY',
    locked: '直驱锁定 QUARTZ LOCK',
    scratching: '手动搓盘 SCRATCHING',
    coasting: '惯性滑行 COASTING',
  };

  return (
    <section ref={sectionRef} id="turntable" className="section-block vtt-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 71 / 76 · 音频与硬件 · VINYL TURNTABLE DECK
            </div>
            <h2 className="specimen-title">
              黑胶唱机物理搓盘与唱针律动台 <span className="serif-italic">Vinyl Turntable</span>
            </h2>
          </div>
          <p className="specimen-desc">
            精密拉丝金属直驱黑胶唱机：在黑胶唱片上圆周拖拽即可物理搓盘，驱动角动量惯性、S
            型机械唱臂自动落针，并实时调制 Web Audio 爵士和弦变调与黑胶爆豆底噪。
          </p>
        </div>

        <div className="vtt-plinth">
          {/* Telemetry Top Strip */}
          <div className="vtt-telemetry-bar mono">
            <div className="vtt-tele-pill">
              <span className={`vtt-status-dot ${deckStatus}`} />
              <span>{statusTextMap[deckStatus]}</span>
            </div>
            <div className="vtt-tele-metrics">
              <span>
                转速 <strong>{hudRpm.toFixed(1)} RPM</strong>
              </span>
              <span>
                音高微调 <strong>{pitchPct > 0 ? `+${pitchPct.toFixed(1)}` : pitchPct.toFixed(1)}%</strong>
              </span>
              <span>
                唱臂 <strong>{armAngleDeg > 14 ? '唱针落槽' : '唱臂归位'}</strong>
              </span>
            </div>
          </div>

          {/* Main Turntable Deck Stage */}
          <div className="vtt-deck-grid">
            {/* Left / Center: Interactive Platter + Articulated S-Curve Tonearm */}
            <div className="vtt-platter-stage">
              <div className="vtt-deck-label mono">
                <span>QUARTZ DIRECT DRIVE · SL-071</span>
                <span className="vtt-drag-hint">
                  <Disc size={12} /> 按住唱片顺/逆时针拖拽搓盘
                </span>
              </div>

              <div className="vtt-platter-assembly">
                {/* Red Strobe Lamp Indicator */}
                <div className={`vtt-strobe-lamp ${isPlaying ? 'lit' : ''}`} aria-hidden="true">
                  <span className="vtt-strobe-glow" />
                </div>

                <canvas
                  ref={platterCanvasRef}
                  className={`vtt-platter-canvas ${isScratching ? 'dragging' : ''}`}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={endScratch}
                  onPointerCancel={endScratch}
                  aria-label="可拖拽搓盘的黑胶唱片"
                />

                {/* Articulated S-Curve Metallic Tonearm Overlay */}
                <svg
                  className="vtt-tonearm-svg"
                  viewBox="0 0 180 380"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id="vttArmMetal" x1="0%" y1="0%" x2="100%" y2="0%">
                      <stop offset="0%" stopColor="#d8e0ec" />
                      <stop offset="50%" stopColor="#8590a2" />
                      <stop offset="100%" stopColor="#353b46" />
                    </linearGradient>
                    <radialGradient id="vttGimbal" cx="35%" cy="35%" r="65%">
                      <stop offset="0%" stopColor="#464d5b" />
                      <stop offset="65%" stopColor="#1b1f27" />
                      <stop offset="100%" stopColor="#0d0f13" />
                    </radialGradient>
                  </defs>

                  {/* Fixed Gimbal Base & Anti-Skate Dial */}
                  <circle cx="116" cy="96" r="46" fill="url(#vttGimbal)" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
                  <circle cx="116" cy="96" r="34" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="1" strokeDasharray="3 4" />
                  <circle cx="152" cy="144" r="11" fill="#181b22" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
                  <line x1="152" y1="144" x2="152" y2="136" stroke="#ff5b37" strokeWidth="1.5" />

                  {/* Rotating S-Curve Arm Group pivoted at Gimbal Center (116, 96) */}
                  <g
                    className="vtt-tonearm-pivot"
                    style={{
                      transformOrigin: '116px 96px',
                      transform: `rotate(${armAngleDeg.toFixed(2)}deg)`,
                    }}
                  >
                    {/* Counterweight Cylinder */}
                    <rect x="103" y="28" width="26" height="32" rx="4" fill="#232832" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
                    <rect x="106" y="42" width="20" height="4" fill="#ff5b37" opacity="0.85" />

                    {/* Arm Shaft */}
                    <path
                      d="M 116 60 L 116 175 C 116 226, 108 248, 86 276 L 72 294"
                      fill="none"
                      stroke="rgba(0,0,0,0.55)"
                      strokeWidth="10"
                      strokeLinecap="round"
                      transform="translate(4, 6)"
                    />
                    <path
                      d="M 116 60 L 116 175 C 116 226, 108 248, 86 276 L 72 294"
                      fill="none"
                      stroke="url(#vttArmMetal)"
                      strokeWidth="7.5"
                      strokeLinecap="round"
                    />

                    {/* Gimbal Bearing Cap */}
                    <circle cx="116" cy="96" r="14" fill="#272c36" stroke="rgba(255,255,255,0.24)" strokeWidth="1.2" />
                    <circle cx="116" cy="96" r="5" fill="#d0d8e5" />

                    {/* Headshell & Cartridge */}
                    <g transform="translate(72, 294) rotate(36)">
                      <rect x="-9" y="-4" width="18" height="34" rx="3" fill="#171a21" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
                      <line x1="9" y1="8" x2="21" y2="14" stroke="#c8d0de" strokeWidth="2.2" strokeLinecap="round" />
                      {/* Illuminated Stylus Tip */}
                      <circle
                        cx="0"
                        cy="28"
                        r="3"
                        fill={isPlaying ? '#ff5b37' : '#64748b'}
                      />
                    </g>
                  </g>
                </svg>
              </div>
            </div>

            {/* Right Hardware Control Console */}
            <div className="vtt-control-column">
              {/* Start/Stop & Speed Controls */}
              <div className="vtt-panel-card">
                <div className="vtt-card-title mono">主控开关 · TRANSPORT &amp; RPM</div>

                <button
                  type="button"
                  className={`vtt-start-btn ${isPlaying ? 'running' : ''}`}
                  onClick={togglePower}
                >
                  {isPlaying ? <Pause size={18} /> : <Play size={18} />}
                  <div className="vtt-start-copy">
                    <strong>{isPlaying ? '暂停唱盘' : '启动唱盘'}</strong>
                    <small className="mono">{isPlaying ? 'STOP MOTOR' : 'START / PLAY'}</small>
                  </div>
                  <span className="vtt-power-led" />
                </button>

                <div className="vtt-rpm-group" role="group" aria-label="唱盘转速选择">
                  <button
                    type="button"
                    className={`vtt-rpm-btn ${baseRpm === 33.3 ? 'active' : ''}`}
                    onClick={() => setBaseRpm(33.3)}
                  >
                    <span className="vtt-rpm-led" />
                    <span className="mono">33 RPM</span>
                    <small>标准密纹 LP</small>
                  </button>
                  <button
                    type="button"
                    className={`vtt-rpm-btn ${baseRpm === 45 ? 'active' : ''}`}
                    onClick={() => setBaseRpm(45)}
                  >
                    <span className="vtt-rpm-led" />
                    <span className="mono">45 RPM</span>
                    <small>单曲高转 EP</small>
                  </button>
                </div>
              </div>

              {/* Pitch Fader */}
              <div className="vtt-panel-card">
                <div className="vtt-fader-header">
                  <span className="vtt-card-title mono">
                    <Gauge size={12} /> 音高推子 · PITCH FADER
                  </span>
                  <button
                    type="button"
                    className="vtt-zero-btn mono"
                    onClick={handleResetPitch}
                    title="复位至 0%"
                  >
                    <RotateCcw size={11} /> 归零
                  </button>
                </div>

                <div className="vtt-pitch-readout mono">
                  <span>-12%</span>
                  <strong className={pitchPct === 0 ? 'locked' : ''}>
                    {pitchPct > 0 ? `+${pitchPct.toFixed(1)}%` : `${pitchPct.toFixed(1)}%`}
                  </strong>
                  <span>+12%</span>
                </div>

                <input
                  type="range"
                  className="vtt-pitch-slider"
                  min={-12}
                  max={12}
                  step={0.5}
                  value={pitchPct}
                  onChange={(e) => setPitchPct(Number(e.target.value))}
                  aria-label="音高微调推子"
                />

                <div className="vtt-fader-ticks mono" aria-hidden="true">
                  <span>-12</span>
                  <span>-6</span>
                  <span className="zero">0</span>
                  <span>+6</span>
                  <span>+12</span>
                </div>
              </div>

              {/* Vinyl Crackle Toggle & Info */}
              <div className="vtt-panel-card">
                <div className="vtt-card-title mono">
                  <Radio size={12} /> 模拟质感 · ANALOG TEXTURE
                </div>

                <button
                  type="button"
                  className={`vtt-crackle-btn ${crackleOn ? 'on' : ''}`}
                  onClick={() => setCrackleOn((v) => !v)}
                  aria-pressed={crackleOn}
                >
                  <span className="vtt-crackle-icon">
                    {crackleOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
                  </span>
                  <span className="vtt-crackle-text">
                    <strong>黑胶爆豆底噪</strong>
                    <small>{crackleOn ? '已开启灰尘爆豆与唱针温润底噪' : '已切换为纯净数字直出'}</small>
                  </span>
                  <span className="vtt-toggle-pill" />
                </button>

                <div className="vtt-tip-box">
                  <Sparkles size={13} />
                  <span>
                    提示：点击「启动唱盘」后，按住左侧黑胶快速前后搓动，可聆听实时变调与唱针摩擦声。
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
