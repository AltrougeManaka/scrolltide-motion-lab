import { useCallback, useEffect, useRef, useState } from 'react';
import { Music, Sparkles, Volume2, VolumeX } from 'lucide-react';
import './PhysicsStrings.css';

type StringsTheme = 'gold' | 'glacier';

interface HarpNoteSpec {
  note: string;
  freq: number;
  gauge: number;
}

// 10-string C-major / A-minor pentatonic harp tuning (top high -> bottom warm bass)
const HARP_NOTES: HarpNoteSpec[] = [
  { note: 'A4', freq: 440.0, gauge: 1.25 },
  { note: 'G4', freq: 392.0, gauge: 1.35 },
  { note: 'E4', freq: 329.63, gauge: 1.45 },
  { note: 'D4', freq: 293.66, gauge: 1.55 },
  { note: 'C4', freq: 261.63, gauge: 1.65 },
  { note: 'A3', freq: 220.0, gauge: 1.8 },
  { note: 'G3', freq: 196.0, gauge: 1.95 },
  { note: 'E3', freq: 164.81, gauge: 2.1 },
  { note: 'D3', freq: 146.83, gauge: 2.25 },
  { note: 'C3', freq: 130.81, gauge: 2.45 },
];

interface StringState {
  yBase: number;
  displacement: number;
  velocity: number;
  energy: number;
  grabbed: boolean;
  pluckX: number; // Normalized 0..1 along string span
  cooldownUntil: number;
  overtonePhase: number;
}

interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  hueShift: number;
}

interface ThemePalette {
  bgInner: string;
  bgOuter: string;
  railStroke: string;
  restCore: string;
  activeCore: string;
  glowRgb: [number, number, number];
  accentRgb: [number, number, number];
  sparklePrimary: string;
  sparkleSecondary: string;
  labelColor: string;
}

const THEME_PALETTES: Record<StringsTheme, ThemePalette> = {
  gold: {
    bgInner: '#15120e',
    bgOuter: '#06070a',
    railStroke: 'rgba(245, 198, 114, 0.24)',
    restCore: 'rgba(226, 206, 170, 0.56)',
    activeCore: '#fff7dc',
    glowRgb: [245, 158, 11],
    accentRgb: [255, 91, 55],
    sparklePrimary: '#fde68a',
    sparkleSecondary: '#ff7849',
    labelColor: 'rgba(245, 208, 134, 0.72)',
  },
  glacier: {
    bgInner: '#0c1824',
    bgOuter: '#05080f',
    railStroke: 'rgba(125, 211, 252, 0.24)',
    restCore: 'rgba(186, 230, 253, 0.54)',
    activeCore: '#f0f9ff',
    glowRgb: [56, 189, 248],
    accentRgb: [16, 185, 129],
    sparklePrimary: '#e0f2fe',
    sparkleSecondary: '#34d399',
    labelColor: 'rgba(125, 211, 252, 0.74)',
  },
};

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function PhysicsStrings() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [tension, setTension] = useState<number>(64);
  const [damping, setDamping] = useState<number>(18);
  const [theme, setTheme] = useState<StringsTheme>('gold');
  const [isPressing, setIsPressing] = useState<boolean>(false);
  const [lastNote, setLastNote] = useState<string>('—');

  const audioRef = useRef<{
    ctx: AudioContext | null;
    master: GainNode | null;
  }>({ ctx: null, master: null });

  const strumTimersRef = useRef<number[]>([]);

  const simRef = useRef({
    inView: true,
    soundEnabled: true,
    tension: 64,
    damping: 18,
    theme: 'gold' as StringsTheme,
    width: 960,
    height: 540,
    leftX: 72,
    rightX: 888,
    strings: HARP_NOTES.map(
      (_, idx): StringState => ({
        yBase: 80 + idx * 42,
        displacement: 0,
        velocity: 0,
        energy: 0,
        grabbed: false,
        pluckX: 0.5,
        cooldownUntil: 0,
        overtonePhase: idx * 0.7,
      })
    ),
    sparkles: [] as SparkleParticle[],
    sweepBeamY: -1,
    sweepBeamAlpha: 0,
    pointerDown: false,
    pointerInside: false,
    mx: 480,
    my: 270,
    prevMx: 480,
    prevMy: 270,
    lastFrameTime: 0,
  });

  simRef.current.soundEnabled = soundEnabled;
  simRef.current.tension = tension;
  simRef.current.damping = damping;
  simRef.current.theme = theme;

  const ensureAudio = useCallback(() => {
    if (audioRef.current.ctx) {
      if (audioRef.current.ctx.state === 'suspended') {
        audioRef.current.ctx.resume().catch(() => {});
      }
      return audioRef.current;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return audioRef.current;
    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.42;
      master.connect(ctx.destination);
      audioRef.current = { ctx, master };
    } catch {
      // Ignore if AudioContext creation is blocked
    }
    return audioRef.current;
  }, []);

  const playHarpNote = useCallback(
    (stringIdx: number, intensity: number) => {
      const spec = HARP_NOTES[stringIdx];
      if (!spec) return;
      setLastNote(`${spec.note} · ${Math.round(spec.freq)}Hz`);

      if (!simRef.current.soundEnabled) return;
      const { ctx, master } = ensureAudio();
      if (!ctx || !master) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const vel = clamp(intensity, 0.22, 1);
      // Lower strings ring slightly longer than high crystalline strings
      const ringDur = 1.25 + (stringIdx / HARP_NOTES.length) * 0.95;

      const oscFund = ctx.createOscillator();
      const oscHarm2 = ctx.createOscillator();
      const oscPluck = ctx.createOscillator();

      const filter = ctx.createBiquadFilter();
      const gainFund = ctx.createGain();
      const gainHarm2 = ctx.createGain();
      const gainPluck = ctx.createGain();

      oscFund.type = 'triangle';
      oscHarm2.type = 'sine';
      oscPluck.type = 'sine';

      oscFund.frequency.setValueAtTime(spec.freq, now);
      oscHarm2.frequency.setValueAtTime(spec.freq * 2.002, now);
      oscPluck.frequency.setValueAtTime(spec.freq * 3.0, now);

      // Plucked string filter envelope: bright metallic snap softening into warm resonance
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(1.6, now);
      filter.frequency.setValueAtTime(2400 + vel * 2400, now);
      filter.frequency.exponentialRampToValueAtTime(380 + spec.freq * 0.65, now + ringDur * 0.72);

      gainFund.gain.setValueAtTime(0.0001, now);
      gainFund.gain.linearRampToValueAtTime(0.22 * vel, now + 0.008);
      gainFund.gain.exponentialRampToValueAtTime(0.0008, now + ringDur);

      gainHarm2.gain.setValueAtTime(0.0001, now);
      gainHarm2.gain.linearRampToValueAtTime(0.095 * vel, now + 0.006);
      gainHarm2.gain.exponentialRampToValueAtTime(0.0006, now + ringDur * 0.62);

      gainPluck.gain.setValueAtTime(0.0001, now);
      gainPluck.gain.linearRampToValueAtTime(0.06 * vel, now + 0.004);
      gainPluck.gain.exponentialRampToValueAtTime(0.0005, now + 0.14);

      oscFund.connect(gainFund);
      oscHarm2.connect(gainHarm2);
      oscPluck.connect(gainPluck);

      gainFund.connect(filter);
      gainHarm2.connect(filter);
      gainPluck.connect(filter);
      filter.connect(master);

      oscFund.start(now);
      oscHarm2.start(now);
      oscPluck.start(now);

      oscFund.stop(now + ringDur + 0.05);
      oscHarm2.stop(now + ringDur * 0.7 + 0.05);
      oscPluck.stop(now + 0.18);
    },
    [ensureAudio]
  );

  const spawnSparkles = useCallback((stringIdx: number, normX: number, intensity: number) => {
    const sim = simRef.current;
    const st = sim.strings[stringIdx];
    if (!st) return;

    const spanW = Math.max(1, sim.rightX - sim.leftX);
    const originX = sim.leftX + normX * spanW;
    const count = Math.round(7 + intensity * 12);

    for (let i = 0; i < count; i++) {
      if (sim.sparkles.length >= 220) {
        sim.sparkles.shift();
      }
      const spreadX = (Math.random() - 0.5) * Math.min(spanW * 0.34, 160);
      const angle = Math.random() * Math.PI * 2;
      const speed = 28 + Math.random() * 95 * (0.45 + intensity * 0.75);
      const maxLife = 0.42 + Math.random() * 0.48;
      sim.sparkles.push({
        x: clamp(originX + spreadX, sim.leftX, sim.rightX),
        y: st.yBase + st.displacement * 0.55 + (Math.random() - 0.5) * 6,
        vx: Math.cos(angle) * speed * 0.85,
        vy: Math.sin(angle) * speed - 12,
        size: 1.2 + Math.random() * 2.1,
        life: maxLife,
        maxLife,
        hueShift: Math.random(),
      });
    }
  }, []);

  const releaseString = useCallback(
    (idx: number, normX: number, initialDisp: number) => {
      const sim = simRef.current;
      const st = sim.strings[idx];
      if (!st) return;

      const tensionNorm = sim.tension / 100;
      const intensity = clamp(Math.abs(initialDisp) / 46, 0.28, 1);

      st.grabbed = false;
      st.pluckX = clamp(normX, 0.08, 0.92);
      st.displacement = initialDisp;
      // Inject crisp opposing snap impulse for lively standing-wave harmonic ring
      st.velocity = -initialDisp * (4.2 + tensionNorm * 4.4);
      st.energy = clamp(0.55 + intensity * 0.45, 0.55, 1);
      st.cooldownUntil = performance.now() + 85;

      spawnSparkles(idx, st.pluckX, intensity);
      playHarpNote(idx, intensity);
    },
    [playHarpNote, spawnSparkles]
  );

  // Trigger a graceful cascading top-to-bottom arpeggio strum
  const handleStrumAll = () => {
    for (let i = 0; i < strumTimersRef.current.length; i++) {
      window.clearTimeout(strumTimersRef.current[i]);
    }
    strumTimersRef.current = [];
    if (simRef.current.soundEnabled) {
      ensureAudio();
    }

    HARP_NOTES.forEach((_, idx) => {
      const timerId = window.setTimeout(() => {
        const sim = simRef.current;
        const st = sim.strings[idx];
        if (!st) return;
        const normX = 0.32 + (idx / (HARP_NOTES.length - 1)) * 0.36;
        sim.sweepBeamY = st.yBase;
        sim.sweepBeamAlpha = 0.95;
        releaseString(idx, normX, 24 + (idx % 3) * 4);
      }, idx * 68);
      strumTimersRef.current.push(timerId);
    });
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (next) {
        ensureAudio();
      }
      return next;
    });
  };

  // Auto-pause via IntersectionObserver (inView: true initially)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        simRef.current.inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Cleanup timers and AudioContext on unmount
  useEffect(() => {
    return () => {
      for (let i = 0; i < strumTimersRef.current.length; i++) {
        window.clearTimeout(strumTimersRef.current[i]);
      }
      if (audioRef.current.ctx) {
        audioRef.current.ctx.close().catch(() => {});
        audioRef.current = { ctx: null, master: null };
      }
    };
  }, []);

  // Main HiDPI Damped Standing-Wave Simulation & Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const layoutStrings = (w: number, h: number) => {
      const sim = simRef.current;
      sim.width = w;
      sim.height = h;
      const sidePad = clamp(w * 0.085, 52, 92);
      sim.leftX = sidePad;
      sim.rightX = w - sidePad;

      const topPad = 76;
      const bottomPad = 68;
      const usableH = Math.max(180, h - topPad - bottomPad);
      const step = usableH / (HARP_NOTES.length - 1);

      for (let i = 0; i < sim.strings.length; i++) {
        sim.strings[i].yBase = topPad + i * step;
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      layoutStrings(w, h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Gentle opening visual pluck (silent until user interaction) so the strings shimmer alive
    const initTimeout = window.setTimeout(() => {
      const sim = simRef.current;
      for (let i = 0; i < sim.strings.length; i++) {
        sim.strings[i].displacement = (i % 2 === 0 ? 1 : -1) * 9;
        sim.strings[i].velocity = (i % 2 === 0 ? -1 : 1) * 90;
        sim.strings[i].energy = 0.42;
      }
    }, 120);

    let rafId = 0;
    const SUBSTEPS = 4;

    const frame = (now: number) => {
      const sim = simRef.current;
      const rawDt = sim.lastFrameTime > 0 ? (now - sim.lastFrameTime) * 0.001 : 0.016;
      sim.lastFrameTime = now;
      const dt = Math.min(0.032, Math.max(0.004, rawDt));

      if (sim.inView) {
        const { width: w, height: h, leftX, rightX, strings, sparkles } = sim;
        const spanW = Math.max(1, rightX - leftX);
        const palette = THEME_PALETTES[sim.theme];

        // 1. Physics integration: damped harmonic standing-wave spring oscillator
        const baseK = 220 + (sim.tension / 100) * 920; // Stiffness
        const cDamp = 1.1 + (sim.damping / 60) * 9.5; // Damping rate
        const subDt = dt / SUBSTEPS;

        for (let i = 0; i < strings.length; i++) {
          const st = strings[i];
          // Higher strings naturally oscillate faster than thicker bass strings
          const pitchFactor = 1.38 - (i / (strings.length - 1)) * 0.56;
          const k = baseK * pitchFactor;

          if (!st.grabbed) {
            for (let s = 0; s < SUBSTEPS; s++) {
              const acc = -k * st.displacement - cDamp * st.velocity;
              st.velocity += acc * subDt;
              st.displacement += st.velocity * subDt;
            }
            if (Math.abs(st.displacement) < 0.04 && Math.abs(st.velocity) < 0.15) {
              st.displacement = 0;
              st.velocity = 0;
            }
            // Gently relax pluck anchor toward center as standing wave stabilizes
            st.pluckX += (0.5 - st.pluckX) * Math.min(1, dt * 1.4);
            st.overtonePhase += dt * (28 + pitchFactor * 26);

            const vibEnergy = clamp(Math.abs(st.displacement) / 26, 0, 1);
            st.energy = Math.max(st.energy * Math.exp(-2.6 * dt), vibEnergy);
            if (st.energy < 0.005) st.energy = 0;
          } else {
            st.overtonePhase += dt * 14;
            st.energy = clamp(Math.abs(st.displacement) / 40, 0.18, 0.85);
          }
        }

        // Decay strum beam glow
        if (sim.sweepBeamAlpha > 0.01) {
          sim.sweepBeamAlpha *= Math.exp(-4.5 * dt);
        } else {
          sim.sweepBeamAlpha = 0;
        }

        // Update micro sparkle particles
        for (let i = sparkles.length - 1; i >= 0; i--) {
          const sp = sparkles[i];
          sp.life -= dt;
          if (sp.life <= 0) {
            sparkles.splice(i, 1);
            continue;
          }
          sp.vx *= Math.exp(-2.2 * dt);
          sp.vy = sp.vy * Math.exp(-1.8 * dt) + 22 * dt;
          sp.x += sp.vx * dt;
          sp.y += sp.vy * dt;
        }

        // --- RENDERING ---
        const bgGrad = ctx.createRadialGradient(
          w * 0.5,
          h * 0.45,
          20,
          w * 0.5,
          h * 0.5,
          Math.max(w, h) * 0.78
        );
        bgGrad.addColorStop(0, palette.bgInner);
        bgGrad.addColorStop(1, palette.bgOuter);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Subtle acoustic soundboard vertical resonance lines
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let frac = 0.2; frac <= 0.81; frac += 0.2) {
          const x = leftX + spanW * frac;
          ctx.moveTo(x, 54);
          ctx.lineTo(x, h - 48);
        }
        ctx.stroke();

        // Left & right machined harp bridge rails
        ctx.strokeStyle = palette.railStroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(leftX, 56);
        ctx.lineTo(leftX, h - 50);
        ctx.moveTo(rightX, 56);
        ctx.lineTo(rightX, h - 50);
        ctx.stroke();
        ctx.restore();

        // Strum sweep beam aura if active
        if (sim.sweepBeamAlpha > 0.02 && sim.sweepBeamY > 0) {
          const [gr, gg, gb] = palette.glowRgb;
          const beamGrad = ctx.createLinearGradient(0, sim.sweepBeamY - 38, 0, sim.sweepBeamY + 38);
          beamGrad.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, 0)`);
          beamGrad.addColorStop(0.5, `rgba(${gr}, ${gg}, ${gb}, ${(sim.sweepBeamAlpha * 0.18).toFixed(3)})`);
          beamGrad.addColorStop(1, `rgba(${gr}, ${gg}, ${gb}, 0)`);
          ctx.fillStyle = beamGrad;
          ctx.fillRect(leftX, sim.sweepBeamY - 38, spanW, 76);
        }

        // Draw all 10 tensioned physical strings
        const [gr, gg, gb] = palette.glowRgb;
        const [ar, ag, ab] = palette.accentRgb;

        for (let i = 0; i < strings.length; i++) {
          const st = strings[i];
          const spec = HARP_NOTES[i];
          const y0 = st.yBase;
          const ctrlX = leftX + st.pluckX * spanW;
          // Quadratic Bezier midpoint peaks at 0.5 * (y0 + ctrlY) -> multiply by 2.0 to pass cleanly through displacement!
          const ctrlY = y0 + st.displacement * 1.9;
          const energy = st.energy;

          // 1) Wide luminous resonance halo when vibrating or pulled
          if (energy > 0.03) {
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(leftX, y0);
            ctx.quadraticCurveTo(ctrlX, ctrlY, rightX, y0);
            ctx.strokeStyle = `rgba(${gr}, ${gg}, ${gb}, ${(energy * 0.32).toFixed(3)})`;
            ctx.lineWidth = spec.gauge + 8 + energy * 10;
            ctx.lineCap = 'round';
            ctx.stroke();

            // Secondary harmonic standing-wave ghost shimmer (high-frequency optical vibration blur)
            if (!st.grabbed && Math.abs(st.displacement) > 1.8) {
              const overtoneOffset = Math.sin(st.overtonePhase) * st.displacement * 0.45;
              ctx.beginPath();
              ctx.moveTo(leftX, y0);
              ctx.quadraticCurveTo(ctrlX, y0 - overtoneOffset * 1.5, rightX, y0);
              ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(energy * 0.44).toFixed(3)})`;
              ctx.lineWidth = Math.max(1, spec.gauge * 0.85);
              ctx.stroke();
            }
            ctx.restore();
          }

          // 2) Core tensioned glowing string
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(leftX, y0);
          ctx.quadraticCurveTo(ctrlX, ctrlY, rightX, y0);
          if (energy > 0.06) {
            const mix = clamp(energy, 0, 1);
            ctx.strokeStyle =
              mix > 0.48
                ? palette.activeCore
                : `rgba(${Math.round(205 + mix * 50)}, ${Math.round(210 + mix * 38)}, ${Math.round(220 + mix * 30)}, ${(0.62 + mix * 0.38).toFixed(2)})`;
            ctx.shadowColor = `rgba(${gr}, ${gg}, ${gb}, ${(0.45 + mix * 0.55).toFixed(2)})`;
            ctx.shadowBlur = 8 + mix * 18;
            ctx.lineWidth = spec.gauge + mix * 0.9;
          } else {
            ctx.strokeStyle = palette.restCore;
            ctx.lineWidth = spec.gauge;
          }
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();

          // 3) Subtle glowing pinch node when string is being bent by pointer
          if (st.grabbed) {
            const apexY = y0 + st.displacement * 0.95;
            ctx.save();
            ctx.beginPath();
            ctx.arc(ctrlX, apexY, 4.5, 0, Math.PI * 2);
            ctx.fillStyle = palette.activeCore;
            ctx.shadowColor = `rgba(${ar}, ${ag}, ${ab}, 0.95)`;
            ctx.shadowBlur = 14;
            ctx.fill();
            ctx.restore();
          }

          // 4) Left & right machined bridge tuning pegs + pitch label
          ctx.save();
          const pegRadius = 3.2 + energy * 1.3;
          for (const px of [leftX, rightX]) {
            ctx.beginPath();
            ctx.arc(px, y0, pegRadius, 0, Math.PI * 2);
            ctx.fillStyle =
              energy > 0.12
                ? `rgba(${gr}, ${gg}, ${gb}, ${(0.55 + energy * 0.45).toFixed(2)})`
                : 'rgba(148, 163, 184, 0.48)';
            ctx.fill();
          }

          ctx.font = '500 10.5px "JetBrains Mono", ui-monospace, monospace';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = energy > 0.2 ? palette.activeCore : palette.labelColor;
          ctx.fillText(spec.note, leftX - 14, y0);
          ctx.restore();
        }

        // 5) Micro sparkle particles bursting from plucked strings
        if (sparkles.length > 0) {
          ctx.save();
          for (let i = 0; i < sparkles.length; i++) {
            const sp = sparkles[i];
            const alpha = clamp(sp.life / sp.maxLife, 0, 1);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = sp.hueShift > 0.35 ? palette.sparklePrimary : palette.sparkleSecondary;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, sp.size * (0.4 + alpha * 0.65), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // 6) Subtle pointer plectrum reticle when inside stage
        if (sim.pointerInside) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(sim.mx, sim.my, sim.pointerDown ? 9 : 6, 0, Math.PI * 2);
          ctx.strokeStyle = sim.pointerDown
            ? `rgba(${ar}, ${ag}, ${ab}, 0.85)`
            : `rgba(${gr}, ${gg}, ${gb}, 0.55)`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
          ctx.restore();
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      window.clearTimeout(initTimeout);
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const interactStringsWithPointer = (x: number, y: number, prevY: number) => {
    const sim = simRef.current;
    const now = performance.now();
    const insideSpan = x >= sim.leftX - 16 && x <= sim.rightX + 16;
    const spanW = Math.max(1, sim.rightX - sim.leftX);
    const normX = clamp((x - sim.leftX) / spanW, 0.08, 0.92);

    // Deeper bending threshold when holding click-drag vs quick tactile hover-swipe
    const snapThreshold = sim.pointerDown ? 64 : 32;
    const engageDist = sim.pointerDown ? 24 : 15;

    for (let i = 0; i < sim.strings.length; i++) {
      const st = sim.strings[i];
      const yBase = st.yBase;

      if (st.grabbed) {
        if (!insideSpan) {
          releaseString(i, st.pluckX, st.displacement);
          continue;
        }
        const dy = y - yBase;
        st.pluckX = normX;
        st.displacement = dy;
        st.velocity = 0;

        if (Math.abs(dy) >= snapThreshold) {
          const clampedDisp = Math.sign(dy) * snapThreshold;
          releaseString(i, normX, clampedDisp);
        }
        continue;
      }

      if (!insideSpan || now < st.cooldownUntil) continue;

      const crossedDown = prevY <= yBase && y > yBase;
      const crossedUp = prevY >= yBase && y < yBase;
      const crossed = crossedDown || crossedUp;
      const dist = Math.abs(y - yBase);

      if (crossed) {
        const dy = y - yBase;
        if (Math.abs(dy) >= snapThreshold) {
          // Very swift sweep crossed past snap threshold in one frame: snap immediately!
          const dir = crossedDown ? 1 : -1;
          const swipeForce = clamp(Math.abs(y - prevY) * 0.62, 18, snapThreshold);
          releaseString(i, normX, dir * swipeForce);
        } else {
          // Engage string and begin physically bending it toward pointer
          st.grabbed = true;
          st.pluckX = normX;
          st.displacement = dy;
          st.velocity = 0;
        }
      } else if (sim.pointerDown && dist < engageDist) {
        st.grabbed = true;
        st.pluckX = normX;
        st.displacement = y - yBase;
        st.velocity = 0;
      }
    }
  };

  const releaseAllGrabbed = () => {
    const sim = simRef.current;
    for (let i = 0; i < sim.strings.length; i++) {
      const st = sim.strings[i];
      if (st.grabbed) {
        const disp = Math.abs(st.displacement) < 6 ? 12 : st.displacement;
        releaseString(i, st.pluckX, disp);
      }
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sim = simRef.current;

    e.currentTarget.setPointerCapture(e.pointerId);
    if (sim.soundEnabled) {
      ensureAudio();
    }

    sim.pointerDown = true;
    sim.pointerInside = true;
    sim.prevMx = x;
    sim.prevMy = y;
    sim.mx = x;
    sim.my = y;
    setIsPressing(true);

    interactStringsWithPointer(x, y, y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sim = simRef.current;

    const wasInside = sim.pointerInside;
    const prevY = wasInside ? sim.my : y;
    sim.prevMx = sim.mx;
    sim.prevMy = prevY;
    sim.mx = x;
    sim.my = y;
    sim.pointerInside = true;

    interactStringsWithPointer(x, y, prevY);
  };

  const handlePointerUp = () => {
    simRef.current.pointerDown = false;
    setIsPressing(false);
    releaseAllGrabbed();
  };

  const handlePointerLeave = () => {
    simRef.current.pointerInside = false;
    if (!simRef.current.pointerDown) {
      releaseAllGrabbed();
    }
  };

  return (
    <section ref={sectionRef} id="strings" className="strings-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 28 / 阻尼驻波物理琴弦 · PLUCKABLE HARP STRINGS
            </div>
            <h2 className="specimen-title">
              弹性物理竖琴弦 <span className="serif-italic">Physics Strings</span>
            </h2>
          </div>
          <p className="specimen-desc">
            10 根 HiDPI 张紧发光竖琴弦与 Web Audio 五声音阶实时合成：鼠标扫过或按住拉弯琴弦，越过临界张力瞬间弹脱，释放真实阻尼驻波震荡、柔光泛音与星尘火花。
          </p>
        </div>

        <div className="strings-toolbar">
          <div className="mode-pills strings-theme-pills" role="tablist" aria-label="琴弦配色主题">
            <button
              type="button"
              role="tab"
              aria-selected={theme === 'gold'}
              className={`mode-pill strings-theme-pill ${theme === 'gold' ? 'active-gold' : ''}`}
              onClick={() => setTheme('gold')}
            >
              <span className="strings-swatch strings-swatch-gold" />
              暗金星弦 · Obsidian Gold
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={theme === 'glacier'}
              className={`mode-pill strings-theme-pill ${theme === 'glacier' ? 'active-glacier' : ''}`}
              onClick={() => setTheme('glacier')}
            >
              <span className="strings-swatch strings-swatch-glacier" />
              极光冰弦 · Glacier
            </button>
          </div>

          <div className="strings-controls-group">
            <label className="slider-field strings-slider-box">
              <span>琴弦张力</span>
              <input
                type="range"
                min={20}
                max={100}
                step={1}
                value={tension}
                onChange={(e) => setTension(Number(e.target.value))}
                aria-label="琴弦张力"
              />
              <span className="strings-slider-val">{tension}</span>
            </label>

            <label className="slider-field strings-slider-box">
              <span>回弹阻尼</span>
              <input
                type="range"
                min={5}
                max={60}
                step={1}
                value={damping}
                onChange={(e) => setDamping(Number(e.target.value))}
                aria-label="回弹阻尼"
              />
              <span className="strings-slider-val">{damping}</span>
            </label>

            <button type="button" className="shockwave-btn" onClick={handleStrumAll}>
              <Music size={12} />
              一键扫弦（从上到下）
            </button>

            <button
              type="button"
              className={`dock-icon-btn ${soundEnabled ? 'sound-on' : 'sound-muted'}`}
              onClick={handleToggleSound}
            >
              {soundEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
              {soundEnabled ? '开启琴声' : '静音模式'}
            </button>
          </div>
        </div>

        <div
          className={`strings-stage theme-${theme} ${isPressing ? 'pressing' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
        >
          <canvas ref={canvasRef} className="strings-canvas" aria-hidden="true" />

          <div className="strings-hud-top">
            <span className="strings-chip">
              <span className={`strings-chip-dot ${theme === 'glacier' ? 'glacier' : ''}`} />
              滑动指针轻扫拨弦 · 按住拖拽可深度拉弯蓄力弹脱
            </span>

            <span className="strings-chip">
              <Sparkles size={12} color={theme === 'gold' ? '#f59e0b' : '#38bdf8'} />
              最近发声：{lastNote}
            </span>
          </div>

          <div className="strings-hud-bottom">
            <span className="strings-chip">
              10 STRINGS · PENTATONIC HARP (C3–A4) · DAMPED HARMONIC STANDING WAVE
            </span>
            <span className="strings-chip">
              {soundEnabled ? 'WEB AUDIO 竖琴泛音已就绪' : '静音模式（仅物理驻波可视化）'}
            </span>
          </div>
        </div>

        <div className="strings-hint-row">
          <span>演奏小技巧：直接用鼠标上下疾扫即可奏出空灵五声音阶琶音；调高「琴弦张力」与调低「回弹阻尼」可延长金属延音震荡！</span>
          <span>提示：浏览器安全策略需要首次点击舞台或按钮激活 Web Audio 声卡引擎。</span>
        </div>
      </div>
    </section>
  );
}
