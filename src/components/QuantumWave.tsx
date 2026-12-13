import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Eye,
  EyeOff,
  Radio,
  RotateCcw,
  Sparkles,
  Waves,
} from 'lucide-react';
import './QuantumWave.css';

type SlitMode = 'double' | 'single' | 'phased';

interface ModeOption {
  id: SlitMode;
  label: string;
  formula: string;
}

interface SourcePoint {
  x: number;
  y: number;
  phase: number;
  group: number;
}

interface FlyingPhoton {
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  progress: number;
  speed: number;
  collapsed: boolean;
  slitGroup: number;
}

interface ScreenHit {
  ny: number; // normalized [0..1] along detector screen height
  jx: number; // horizontal phosphor jitter in [-1..1]
  collapsed: boolean;
  slitGroup: number;
  birth: number;
}

const MODES: readonly ModeOption[] = [
  { id: 'double', label: '双缝干涉 · Double Slit', formula: '|ψ₁ + ψ₂|²' },
  { id: 'single', label: '单缝衍射 · Single Slit', formula: 'sinc²(β)' },
  { id: 'phased', label: '三源相控阵 · Phased Array', formula: '|Σ e^{i(kr+nΔφ)}|²' },
];

const FIELD_W = 240;
const FIELD_H = 144;
const HIST_BINS = 88;
const MAX_HITS = 2200;
const TWO_PI = Math.PI * 2;

// Precomputed 256-entry RGB color tables (Uint32 ABGR little-endian for fast ImageData writes)
function buildColorLut(collapsed: boolean): Uint32Array {
  const lut = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let r: number;
    let g: number;
    let b: number;

    if (!collapsed) {
      // Coherent quantum cyan-emerald spectrum on obsidian void
      if (t < 0.25) {
        const u = t / 0.25;
        r = 5 + u * 4;
        g = 7 + u * 26;
        b = 11 + u * 44;
      } else if (t < 0.65) {
        const u = (t - 0.25) / 0.4;
        r = 9 + u * 35;
        g = 33 + u * 138;
        b = 55 + u * 175;
      } else {
        const u = (t - 0.65) / 0.35;
        r = 44 + u * 184;
        g = 171 + u * 78;
        b = 230 + u * 25;
      }
    } else {
      // Collapsed classical particle bands in warm vermilion-amber
      if (t < 0.28) {
        const u = t / 0.28;
        r = 6 + u * 48;
        g = 7 + u * 16;
        b = 11 + u * 6;
      } else if (t < 0.68) {
        const u = (t - 0.28) / 0.4;
        r = 54 + u * 188;
        g = 23 + u * 86;
        b = 17 + u * 30;
      } else {
        const u = (t - 0.68) / 0.32;
        r = 242 + u * 13;
        g = 109 + u * 124;
        b = 47 + u * 136;
      }
    }

    const rr = Math.min(255, Math.max(0, Math.round(r)));
    const gg = Math.min(255, Math.max(0, Math.round(g)));
    const bb = Math.min(255, Math.max(0, Math.round(b)));
    lut[i] = (255 << 24) | (bb << 16) | (gg << 8) | rr;
  }
  return lut;
}

const COHERENT_LUT = buildColorLut(false);
const COLLAPSED_LUT = buildColorLut(true);

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Build coherent Huygens source points along the barrier for the active mode.
 */
function buildSlitSources(
  mode: SlitMode,
  barrierX: number,
  height: number,
  slitSep: number,
  phaseSteer: number
): { sources: SourcePoint[]; slitCenters: number[]; slitHalfWidth: number } {
  const cy = height * 0.5;
  const sources: SourcePoint[] = [];

  if (mode === 'double') {
    const halfSep = Math.min(slitSep * 0.5, height * 0.31);
    const y1 = cy - halfSep;
    const y2 = cy + halfSep;
    const slitHalfWidth = 9;
    // Two sub-sources per narrow slit for realistic slight single-slit envelope
    sources.push(
      { x: barrierX, y: y1 - 3.5, phase: 0, group: 0 },
      { x: barrierX, y: y1 + 3.5, phase: 0, group: 0 },
      { x: barrierX, y: y2 - 3.5, phase: 0, group: 1 },
      { x: barrierX, y: y2 + 3.5, phase: 0, group: 1 }
    );
    return { sources, slitCenters: [y1, y2], slitHalfWidth };
  }

  if (mode === 'single') {
    // Aperture width responds directly to the slit spacing slider
    const aperture = clamp(slitSep * 0.72, 26, Math.min(116, height * 0.32));
    const halfW = aperture * 0.5;
    const subCount = 7;
    for (let i = 0; i < subCount; i++) {
      const frac = i / (subCount - 1) - 0.5;
      sources.push({
        x: barrierX,
        y: cy + frac * aperture,
        phase: 0,
        group: 0,
      });
    }
    return { sources, slitCenters: [cy], slitHalfWidth: halfW };
  }

  // Three-source phased array
  const spacing = Math.min(slitSep * 0.74, height * 0.25);
  const centers = [cy - spacing, cy, cy + spacing];
  const slitHalfWidth = 7.5;
  for (let i = 0; i < 3; i++) {
    const offsetIdx = i - 1; // -1, 0, +1
    sources.push({
      x: barrierX,
      y: centers[i],
      phase: offsetIdx * phaseSteer,
      group: i,
    });
  }
  return { sources, slitCenters: centers, slitHalfWidth };
}

/**
 * Compute analytical probability density P(y) across `bins` vertical buckets on the detector screen.
 */
function computeDetectorProfile(
  mode: SlitMode,
  observerOn: boolean,
  barrierX: number,
  screenX: number,
  height: number,
  slitSep: number,
  wavelength: number,
  phaseSteer: number,
  outProfile: Float32Array
): void {
  const bins = outProfile.length;
  const k = TWO_PI / Math.max(8, wavelength);
  const { sources, slitCenters } = buildSlitSources(mode, barrierX, height, slitSep, phaseSteer);
  const distX = Math.max(40, screenX - barrierX);

  let maxVal = 1e-6;

  if (observerOn) {
    // Which-path measurement destroys coherence -> classical Gaussian bands behind each slit
    const sigma =
      mode === 'single'
        ? clamp(slitSep * 0.34, 22, height * 0.16)
        : clamp(20 + wavelength * 0.42, 26, height * 0.13);
    const invTwoSigSq = 1 / (2 * sigma * sigma);

    for (let b = 0; b < bins; b++) {
      const y = ((b + 0.5) / bins) * height;
      let val = 0;
      for (let s = 0; s < slitCenters.length; s++) {
        const dy = y - slitCenters[s];
        val += Math.exp(-dy * dy * invTwoSigSq);
      }
      outProfile[b] = val;
      if (val > maxVal) maxVal = val;
    }
  } else {
    // Coherent superposition: I(y) = |Σ exp(i(k*r_j + φ_j)) / sqrt(r_j)|²
    for (let b = 0; b < bins; b++) {
      const y = ((b + 0.5) / bins) * height;
      let re = 0;
      let im = 0;
      for (let s = 0; s < sources.length; s++) {
        const src = sources[s];
        const dy = y - src.y;
        const r = Math.hypot(distX, dy);
        // Subtle obliquity factor cos(theta) keeps wide-angle intensities realistic
        const obliquity = distX / r;
        const amp = (obliquity * obliquity) / Math.sqrt(r);
        const angle = k * r + src.phase;
        re += amp * Math.cos(angle);
        im += amp * Math.sin(angle);
      }
      const intensity = re * re + im * im;
      outProfile[b] = intensity;
      if (intensity > maxVal) maxVal = intensity;
    }
  }

  for (let b = 0; b < bins; b++) {
    outProfile[b] /= maxVal;
  }
}

/**
 * Sample a normalized Y coordinate in [0..1] proportionally to the probability profile.
 */
function sampleProfileY(profile: Float32Array): { ny: number; bin: number } {
  let sum = 0;
  for (let i = 0; i < profile.length; i++) {
    sum += profile[i];
  }
  let target = Math.random() * sum;
  for (let i = 0; i < profile.length; i++) {
    target -= profile[i];
    if (target <= 0) {
      return {
        ny: clamp((i + Math.random()) / profile.length, 0.015, 0.985),
        bin: i,
      };
    }
  }
  return { ny: 0.5, bin: Math.floor(profile.length * 0.5) };
}

export function QuantumWave() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [mode, setMode] = useState<SlitMode>('double');
  const [observerOn, setObserverOn] = useState<boolean>(false);
  const [slitSep, setSlitSep] = useState<number>(92);
  const [wavelength, setWavelength] = useState<number>(28);
  const [photonCount, setPhotonCount] = useState<number>(0);

  const stateRef = useRef({
    inView: true,
    mode: 'double' as SlitMode,
    observerOn: false,
    slitSep: 92,
    wavelength: 28,
    width: 960,
    height: 520,
    dpr: 1,
    simTime: 0,
    phaseSteer: 0,
    pointerPhaseOverride: null as number | null,
    profile: new Float32Array(HIST_BINS),
    histBins: new Uint32Array(HIST_BINS),
    hits: [] as ScreenHit[],
    flying: [] as FlyingPhoton[],
    totalPhotons: 0,
    lastReportedCount: 0,
    emitAccumulator: 0,
    detectorFlash: [0, 0, 0] as number[],
  });

  stateRef.current.mode = mode;
  stateRef.current.observerOn = observerOn;
  stateRef.current.slitSep = slitSep;
  stateRef.current.wavelength = wavelength;

  const clearDetectorScreen = useCallback(() => {
    const st = stateRef.current;
    st.histBins.fill(0);
    st.hits.length = 0;
    st.flying.length = 0;
    st.totalPhotons = 0;
    st.lastReportedCount = 0;
    setPhotonCount(0);
  }, []);

  const emitBurst = useCallback((count: number) => {
    const st = stateRef.current;
    const barrierX = st.width * 0.19;
    const screenX = st.width * 0.77;
    const { slitCenters } = buildSlitSources(
      st.mode,
      barrierX,
      st.height,
      st.slitSep,
      st.phaseSteer
    );

    for (let i = 0; i < count; i++) {
      const { ny } = sampleProfileY(st.profile);
      const ty = ny * st.height;
      // Pick the slit origin: closest when collapsed, random coherent slit when unmeasured
      let group = 0;
      if (st.observerOn && slitCenters.length > 1) {
        let bestDist = Infinity;
        for (let s = 0; s < slitCenters.length; s++) {
          const d = Math.abs(ty - slitCenters[s]);
          if (d < bestDist) {
            bestDist = d;
            group = s;
          }
        }
      } else {
        group = Math.floor(Math.random() * slitCenters.length);
      }
      const sy = slitCenters[group] + (Math.random() - 0.5) * 8;
      if (st.observerOn) {
        st.detectorFlash[group] = 1;
      }

      st.flying.push({
        sx: barrierX + 4,
        sy,
        tx: screenX,
        ty,
        progress: Math.random() * 0.14,
        speed: 1.55 + Math.random() * 0.75,
        collapsed: st.observerOn,
        slitGroup: group,
      });
    }
  }, []);

  // Reset detector histogram whenever physical setup or observer state changes
  useEffect(() => {
    const st = stateRef.current;
    clearDetectorScreen();
    const barrierX = st.width * 0.19;
    const screenX = st.width * 0.77;
    computeDetectorProfile(
      mode,
      observerOn,
      barrierX,
      screenX,
      st.height,
      slitSep,
      wavelength,
      st.phaseSteer,
      st.profile
    );
    // Pre-seed a crisp initial set of hits so switching modes immediately shows the emerging pattern
    const { slitCenters } = buildSlitSources(mode, barrierX, st.height, slitSep, st.phaseSteer);
    const seedCount = 90;
    for (let i = 0; i < seedCount; i++) {
      const { ny, bin } = sampleProfileY(st.profile);
      st.histBins[bin]++;
      const ty = ny * st.height;
      let group = 0;
      if (slitCenters.length > 1) {
        let bestD = Infinity;
        for (let s = 0; s < slitCenters.length; s++) {
          const d = Math.abs(ty - slitCenters[s]);
          if (d < bestD) {
            bestD = d;
            group = s;
          }
        }
      }
      st.hits.push({
        ny,
        jx: (Math.random() - 0.5) * 2,
        collapsed: observerOn,
        slitGroup: group,
        birth: st.simTime - 1,
      });
    }
    st.totalPhotons = seedCount;
    st.lastReportedCount = seedCount;
    setPhotonCount(seedCount);
  }, [mode, observerOn, slitSep, wavelength, clearDetectorScreen]);

  // Auto-pause via IntersectionObserver (starts inView: true)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        stateRef.current.inView = entries[0]?.isIntersecting ?? false;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Main HiDPI Canvas & analytical wave field loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Offscreen low-res analytical wave intensity buffer (upscaled smoothly onto HiDPI canvas)
    const fieldCanvas = document.createElement('canvas');
    fieldCanvas.width = FIELD_W;
    fieldCanvas.height = FIELD_H;
    const fieldCtx = fieldCanvas.getContext('2d');
    if (!fieldCtx) return;

    const fieldImg = fieldCtx.createImageData(FIELD_W, FIELD_H);
    const fieldU32 = new Uint32Array(fieldImg.data.buffer);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(280, Math.round(rect.width));
      const cssH = Math.max(260, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(cssW * dpr);
      const targetH = Math.floor(cssH * dpr);

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const st = stateRef.current;
      st.width = cssW;
      st.height = cssH;
      st.dpr = dpr;

      computeDetectorProfile(
        st.mode,
        st.observerOn,
        cssW * 0.19,
        cssW * 0.77,
        cssH,
        st.slitSep,
        st.wavelength,
        st.phaseSteer,
        st.profile
      );
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let lastNow = performance.now();
    let rafId = 0;

    const renderFieldBuffer = (
      barrierX: number,
      screenX: number,
      w: number,
      h: number,
      sources: readonly SourcePoint[],
      slitCenters: readonly number[],
      wavelengthPx: number,
      t: number,
      observer: boolean
    ) => {
      const k = TWO_PI / Math.max(8, wavelengthPx);
      const omega = t * 6.8;
      const chamberW = Math.max(1, screenX - barrierX);
      const scaleX = screenX / FIELD_W;
      const scaleY = h / FIELD_H;
      const lut = observer ? COLLAPSED_LUT : COHERENT_LUT;
      const srcCount = sources.length;
      const invSrcNorm = 1 / Math.max(1, srcCount);
      const classicalSigma =
        stateRef.current.mode === 'single'
          ? clamp(stateRef.current.slitSep * 0.34, 22, h * 0.16)
          : clamp(20 + wavelengthPx * 0.42, 26, h * 0.13);

      for (let py = 0; py < FIELD_H; py++) {
        const wy = (py + 0.5) * scaleY;
        const rowOffset = py * FIELD_W;

        for (let px = 0; px < FIELD_W; px++) {
          const wx = (px + 0.5) * scaleX;

          if (wx < barrierX - 3) {
            // Incident plane wave traveling rightward toward barrier
            const planeWave = 0.5 + 0.5 * Math.cos(k * wx - omega);
            const envY = Math.exp(-Math.pow((wy - h * 0.5) / (h * 0.42), 2));
            const fadeNearWall = 0.78 + 0.22 * (wx / Math.max(1, barrierX));
            const lum = Math.min(1, (0.12 + 0.58 * planeWave * planeWave) * envY * fadeNearWall);
            fieldU32[rowOffset + px] = COHERENT_LUT[Math.min(255, (lum * 220) | 0)];
            continue;
          }

          if (wx <= barrierX + 3) {
            fieldU32[rowOffset + px] = 0xff0b0907;
            continue;
          }

          const dx = wx - barrierX;
          const progressX = dx / chamberW;

          if (!observer) {
            // Analytical coherent superposition of all Huygens slit sources
            let re = 0;
            let im = 0;
            let inst = 0;
            for (let s = 0; s < srcCount; s++) {
              const src = sources[s];
              const dy = wy - src.y;
              const r = Math.hypot(dx, dy) + 14;
              const atten = Math.sqrt(62 / r) * invSrcNorm;
              const phaseStatic = k * r + src.phase;
              const phaseDyn = phaseStatic - omega;
              re += atten * Math.cos(phaseStatic);
              im += atten * Math.sin(phaseStatic);
              inst += atten * Math.cos(phaseDyn);
            }

            const envelope = re * re + im * im;
            // Blend luminous standing-envelope corridors with traveling live crests
            const ripple = 0.5 + 0.5 * Math.tanh(inst * 2.1);
            const energy = Math.min(1, Math.pow(envelope * 2.4, 0.74) * (0.42 + 0.72 * ripple));
            const idx = Math.min(255, Math.max(0, (energy * 255) | 0));
            fieldU32[rowOffset + px] = lut[idx];
          } else {
            // Observer ON: wave function collapsed -> incoherent classical directional beams
            let totalBeam = 0;
            const spread = 8 + progressX * classicalSigma;
            const invTwoSpreadSq = 1 / (2 * spread * spread);
            for (let s = 0; s < slitCenters.length; s++) {
              const dy = wy - slitCenters[s];
              const gauss = Math.exp(-dy * dy * invTwoSpreadSq);
              // Subtle incoherent classical pulse moving straight along each beam
              const pulse = 0.84 + 0.16 * Math.cos(k * dx - omega + s * 2.1);
              totalBeam += gauss * pulse;
            }
            const falloff = 1 / (1 + progressX * 0.42);
            const energy = Math.min(1, Math.pow(totalBeam * falloff * 0.88, 0.82));
            const idx = Math.min(255, Math.max(0, (energy * 255) | 0));
            fieldU32[rowOffset + px] = lut[idx];
          }
        }
      }

      fieldCtx.putImageData(fieldImg, 0, 0);
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const st = stateRef.current;

      if (st.inView) {
        const motionScale = reducedMotion ? 0.35 : 1;
        st.simTime += dt * motionScale;
        const w = st.width;
        const h = st.height;
        const barrierX = w * 0.19;
        const screenX = w * 0.77;

        // Smooth phased-array beam steering when in phased mode
        if (st.mode === 'phased') {
          const targetSteer =
            st.pointerPhaseOverride !== null
              ? st.pointerPhaseOverride
              : Math.sin(st.simTime * 0.65) * 1.45;
          const prevSteer = st.phaseSteer;
          st.phaseSteer += (targetSteer - st.phaseSteer) * Math.min(1, dt * 8);
          if (Math.abs(st.phaseSteer - prevSteer) > 0.002) {
            computeDetectorProfile(
              st.mode,
              st.observerOn,
              barrierX,
              screenX,
              h,
              st.slitSep,
              st.wavelength,
              st.phaseSteer,
              st.profile
            );
          }
        } else {
          st.phaseSteer = 0;
        }

        const { sources, slitCenters, slitHalfWidth } = buildSlitSources(
          st.mode,
          barrierX,
          h,
          st.slitSep,
          st.phaseSteer
        );

        // Emit steady stream of single quantum photons
        const emitRate = reducedMotion ? 16 : 44; // photons per second
        st.emitAccumulator += dt * emitRate;
        while (st.emitAccumulator >= 1) {
          st.emitAccumulator -= 1;
          const { ny } = sampleProfileY(st.profile);
          const ty = ny * h;
          let group = 0;
          if (st.observerOn && slitCenters.length > 1) {
            let bestDist = Infinity;
            for (let s = 0; s < slitCenters.length; s++) {
              const d = Math.abs(ty - slitCenters[s]);
              if (d < bestDist) {
                bestDist = d;
                group = s;
              }
            }
          } else {
            group = Math.floor(Math.random() * slitCenters.length);
          }
          const sy = slitCenters[group] + (Math.random() - 0.5) * Math.min(12, slitHalfWidth);
          if (st.observerOn) {
            st.detectorFlash[group] = 1;
          }
          st.flying.push({
            sx: barrierX + 4,
            sy,
            tx: screenX,
            ty,
            progress: 0,
            speed: 1.45 + Math.random() * 0.6,
            collapsed: st.observerOn,
            slitGroup: group,
          });
        }

        // Decay detector flash pulses
        for (let i = 0; i < st.detectorFlash.length; i++) {
          st.detectorFlash[i] = Math.max(0, st.detectorFlash[i] - dt * 5.5);
        }

        // Advance flying photons and record impacts on detector screen
        for (let i = st.flying.length - 1; i >= 0; i--) {
          const p = st.flying[i];
          p.progress += dt * p.speed;
          if (p.progress >= 1) {
            const ny = clamp(p.ty / Math.max(1, h), 0.01, 0.99);
            const bin = Math.min(HIST_BINS - 1, Math.floor(ny * HIST_BINS));
            st.histBins[bin]++;
            st.totalPhotons++;
            st.hits.push({
              ny,
              jx: (Math.random() - 0.5) * 2,
              collapsed: p.collapsed,
              slitGroup: p.slitGroup,
              birth: st.simTime,
            });
            if (st.hits.length > MAX_HITS) {
              st.hits.shift();
            }
            st.flying.splice(i, 1);
          }
        }

        if (Math.abs(st.totalPhotons - st.lastReportedCount) >= 5) {
          st.lastReportedCount = st.totalPhotons;
          setPhotonCount(st.totalPhotons);
        }

        // 1. Render analytical 2D interference / collapsed field into offscreen buffer
        renderFieldBuffer(
          barrierX,
          screenX,
          w,
          h,
          sources,
          slitCenters,
          st.wavelength,
          st.simTime,
          st.observerOn
        );

        // 2. Paint HiDPI stage canvas
        ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = '#05070b';
        ctx.fillRect(0, 0, w, h);

        // Draw upscaled smooth wave field on left + middle chamber
        ctx.save();
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(fieldCanvas, 0, 0, screenX, h);
        ctx.restore();

        // Subtle optical chamber reference grid
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        // Horizontal optical axis
        ctx.moveTo(0, Math.round(h * 0.5) + 0.5);
        ctx.lineTo(screenX, Math.round(h * 0.5) + 0.5);
        // Subtle vertical wave markers
        for (let gx = barrierX + 64; gx < screenX - 16; gx += 64) {
          ctx.moveTo(Math.round(gx) + 0.5, 0);
          ctx.lineTo(Math.round(gx) + 0.5, h);
        }
        ctx.stroke();
        ctx.restore();

        // 3. Draw Quantum Emitter aperture on far left
        ctx.save();
        const emitterGrad = ctx.createLinearGradient(0, 0, 34, 0);
        emitterGrad.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
        emitterGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = emitterGrad;
        ctx.fillRect(0, h * 0.12, 34, h * 0.76);

        ctx.fillStyle = '#0d1118';
        ctx.fillRect(0, 0, 8, h);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(6, h * 0.2, 2.5, h * 0.6);
        ctx.restore();

        // 4. Draw Barrier Wall & Slit Apertures
        const wallW = 10;
        const wallX = barrierX - wallW * 0.5;
        const openings = slitCenters
          .map((cy) => ({ top: cy - slitHalfWidth, bottom: cy + slitHalfWidth }))
          .sort((a, b) => a.top - b.top);

        ctx.save();
        ctx.fillStyle = '#121620';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 1;

        let cursorY = 0;
        for (let i = 0; i < openings.length; i++) {
          const segH = Math.max(0, openings[i].top - cursorY);
          if (segH > 0) {
            ctx.fillRect(wallX, cursorY, wallW, segH);
            ctx.strokeRect(wallX + 0.5, cursorY + 0.5, wallW - 1, segH - 1);
          }
          // Glowing slit edge highlights
          const edgeColor = st.observerOn ? 'rgba(255, 91, 55, 0.85)' : 'rgba(56, 189, 248, 0.85)';
          ctx.fillStyle = edgeColor;
          ctx.fillRect(wallX, openings[i].top - 1.5, wallW, 2);
          ctx.fillRect(wallX, openings[i].bottom - 0.5, wallW, 2);
          ctx.fillStyle = '#121620';
          cursorY = openings[i].bottom;
        }
        if (cursorY < h) {
          const segH = h - cursorY;
          ctx.fillRect(wallX, cursorY, wallW, segH);
          ctx.strokeRect(wallX + 0.5, cursorY + 0.5, wallW - 1, segH - 1);
        }

        // Which-path observer optical sensor rings when Observer is ON
        if (st.observerOn) {
          for (let i = 0; i < slitCenters.length; i++) {
            const cy = slitCenters[i];
            const flash = st.detectorFlash[i] ?? 0;
            const ringR = slitHalfWidth + 6 + flash * 4;
            const sensorX = barrierX + 12;

            // Sensor glow halo
            const halo = ctx.createRadialGradient(sensorX, cy, 1, sensorX, cy, ringR * 1.9);
            halo.addColorStop(0, `rgba(255, 91, 55, ${(0.34 + flash * 0.42).toFixed(3)})`);
            halo.addColorStop(1, 'rgba(255, 91, 55, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(sensorX, cy, ringR * 1.9, 0, TWO_PI);
            ctx.fill();

            // Crisp sensor bracket arc
            ctx.beginPath();
            ctx.arc(sensorX, cy, slitHalfWidth + 3.5, -Math.PI * 0.42, Math.PI * 0.42);
            ctx.strokeStyle = `rgba(255, 130, 92, ${(0.72 + flash * 0.28).toFixed(3)})`;
            ctx.lineWidth = 2;
            ctx.stroke();

            // Active laser node dot
            ctx.beginPath();
            ctx.arc(sensorX + 1, cy - slitHalfWidth - 5, 2.5, 0, TWO_PI);
            ctx.fillStyle = flash > 0.2 ? '#fff0e6' : '#ff5b37';
            ctx.fill();
          }

          // Subtle vertical telemetry callout near barrier
          ctx.font = '600 10px "JetBrains Mono", monospace';
          ctx.fillStyle = 'rgba(255, 146, 118, 0.9)';
          ctx.fillText('WHICH-PATH SENSOR', barrierX + 16, Math.max(56, slitCenters[0] - 26));
        }
        ctx.restore();

        // 5. Draw Flying Quantum Wave-Packets / Classical Particles
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < st.flying.length; i++) {
          const p = st.flying[i];
          const px = p.sx + (p.tx - p.sx) * p.progress;
          const py = p.sy + (p.ty - p.sy) * p.progress;

          if (p.collapsed) {
            // Crisp classical amber-vermilion particle streak
            const tail = Math.max(0, p.progress - 0.06);
            const tx0 = p.sx + (p.tx - p.sx) * tail;
            const ty0 = p.sy + (p.ty - p.sy) * tail;
            ctx.beginPath();
            ctx.moveTo(tx0, ty0);
            ctx.lineTo(px, py);
            ctx.strokeStyle = 'rgba(255, 128, 72, 0.55)';
            ctx.lineWidth = 1.6;
            ctx.stroke();

            ctx.beginPath();
            ctx.arc(px, py, 2.2, 0, TWO_PI);
            ctx.fillStyle = '#ffe7d1';
            ctx.fill();
          } else {
            // Ethereal cyan photon wave-packet
            const r = 3.2;
            ctx.beginPath();
            ctx.arc(px, py, r * 2.1, 0, TWO_PI);
            ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
            ctx.fill();

            ctx.beginPath();
            ctx.arc(px, py, 1.8, 0, TWO_PI);
            ctx.fillStyle = 'rgba(224, 247, 255, 0.92)';
            ctx.fill();
          }
        }
        ctx.restore();

        // 6. Right Detector Screen Panel + Phosphor Hit Strip + Histogram
        const panelX = screenX;
        const panelW = w - panelX;
        const stripW = clamp(panelW * 0.14, 18, 28);
        const histStartX = panelX + stripW + 10;
        const histMaxW = Math.max(36, w - histStartX - 16);

        ctx.save();
        // Dark instrumentation backdrop for detector & histogram
        ctx.fillStyle = '#07090e';
        ctx.fillRect(panelX, 0, panelW, h);

        // Detector phosphor strip housing
        ctx.fillStyle = '#0b0e16';
        ctx.fillRect(panelX, 0, stripW, h);
        ctx.strokeStyle = st.observerOn
          ? 'rgba(255, 91, 55, 0.45)'
          : 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(panelX + 0.5, 0);
        ctx.lineTo(panelX + 0.5, h);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(panelX + stripW + 0.5, 0);
        ctx.lineTo(panelX + stripW + 0.5, h);
        ctx.stroke();

        // Render accumulated individual photon hits on the phosphor strip
        ctx.globalCompositeOperation = 'lighter';
        const stripMidX = panelX + stripW * 0.5;
        const jitterAmp = stripW * 0.36;

        for (let i = 0; i < st.hits.length; i++) {
          const hit = st.hits[i];
          const hx = stripMidX + hit.jx * jitterAmp;
          const hy = hit.ny * h;
          const age = st.simTime - hit.birth;
          const isFresh = age >= 0 && age < 0.32;

          if (hit.collapsed) {
            ctx.fillStyle = isFresh ? 'rgba(255, 232, 200, 0.96)' : 'rgba(255, 118, 68, 0.42)';
          } else {
            ctx.fillStyle = isFresh ? 'rgba(232, 250, 255, 0.96)' : 'rgba(56, 189, 248, 0.42)';
          }
          const dotR = isFresh ? 2.4 : 1.35;
          ctx.fillRect(hx - dotR * 0.5, hy - dotR * 0.5, dotR, dotR);
        }

        // Render real-time horizontal histogram bars
        ctx.globalCompositeOperation = 'source-over';
        let maxBin = 4;
        for (let b = 0; b < HIST_BINS; b++) {
          if (st.histBins[b] > maxBin) maxBin = st.histBins[b];
        }

        const binH = h / HIST_BINS;
        const barFill = st.observerOn ? 'rgba(255, 91, 55, 0.52)' : 'rgba(56, 189, 248, 0.48)';
        const barTip = st.observerOn ? '#ffb296' : '#bae6fd';

        for (let b = 0; b < HIST_BINS; b++) {
          const count = st.histBins[b];
          if (count === 0) continue;
          const barW = (count / maxBin) * histMaxW;
          const by = b * binH + 0.8;
          const bh = Math.max(1.4, binH - 1.6);
          ctx.fillStyle = barFill;
          ctx.fillRect(histStartX, by, barW, bh);

          // Bright leading cap
          ctx.fillStyle = barTip;
          ctx.fillRect(histStartX + Math.max(0, barW - 2), by, 2, bh);
        }

        // Overlay theoretical analytical probability density curve P(y)
        ctx.beginPath();
        for (let b = 0; b < HIST_BINS; b++) {
          const px = histStartX + st.profile[b] * histMaxW;
          const py = ((b + 0.5) / HIST_BINS) * h;
          if (b === 0) {
            ctx.moveTo(px, py);
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.strokeStyle = st.observerOn
          ? 'rgba(245, 158, 11, 0.92)'
          : 'rgba(16, 185, 129, 0.92)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Detector panel header labels
        ctx.font = '500 10px "JetBrains Mono", monospace';
        ctx.fillStyle = 'rgba(152, 160, 174, 0.86)';
        ctx.fillText('DETECTOR · P(y)', histStartX, h - 14);
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    emitBurst(32);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    if (st.mode !== 'phased') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normY = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
    // Map vertical cursor position to phased-array inter-source phase shift [-2.2, +2.2] rad
    st.pointerPhaseOverride = (0.5 - normY) * 4.4;
  };

  const handleStagePointerLeave = () => {
    stateRef.current.pointerPhaseOverride = null;
  };

  const physicalWavelengthNm = Math.round(380 + ((wavelength - 16) / (52 - 16)) * 300);
  const currentModeInfo = MODES.find((m) => m.id === mode) ?? MODES[0];

  return (
    <section ref={sectionRef} id="quantum" className="quantum-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 31 / 量子力学干涉与观测坍缩 · QUANTUM INTERFERENCE
            </div>
            <h2 className="specimen-title">
              量子双缝干涉实验室 <span className="serif-italic">Quantum Slit</span>
            </h2>
          </div>
          <p className="specimen-desc">
            解析求解二维惠更斯波场相干叠加与单光子逐点累积直方图：关闭路径观测器时，离散光子在右端探测屏逐步汇聚出明暗相间的量子干涉条纹；开启路径观测器后，相干交叉项消失，波函数瞬间坍缩为经典高斯双峰粒子带。
          </p>
        </div>

        <div className="quantum-toolbar">
          <div className="mode-pills quantum-mode-pills" role="tablist" aria-label="量子干涉实验模式">
            {MODES.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={item.id === mode}
                className={`mode-pill quantum-mode-pill ${item.id === mode ? 'active' : ''}`}
                onClick={() => setMode(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="quantum-toolbar-actions">
            <button
              type="button"
              className={`quantum-observer-btn ${observerOn ? 'collapsed' : ''}`}
              aria-pressed={observerOn}
              title="开启路径观测器（波函数坍缩）"
              onClick={() => setObserverOn((prev) => !prev)}
            >
              <span
                className={`quantum-status-dot ${observerOn ? 'collapsed' : ''}`}
                aria-hidden="true"
              />
              {observerOn ? <Eye size={14} /> : <EyeOff size={14} />}
              <span>
                {observerOn
                  ? '观测器：开启（粒子坍缩）'
                  : '观测器：关闭（波动干涉）'}
              </span>
            </button>
          </div>
        </div>

        <div
          className={`quantum-stage ${observerOn ? 'observer-on' : ''}`}
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerLeave={handleStagePointerLeave}
        >
          <canvas ref={canvasRef} className="quantum-canvas" aria-hidden="true" />

          <div className="quantum-hud-top">
            <span className="quantum-chip">
              <span
                className={`quantum-status-dot ${observerOn ? 'collapsed' : ''}`}
                aria-hidden="true"
              />
              <span
                className={
                  observerOn ? 'quantum-chip-accent-vermilion' : 'quantum-chip-accent-cyan'
                }
              >
                {observerOn ? '波函数坍缩 · COLLAPSED' : `相干叠加 ${currentModeInfo.formula}`}
              </span>
              <span className="quantum-chip-sep">·</span>
              <span>累计光子 {photonCount}</span>
              <span className="quantum-chip-sep">·</span>
              <span>条纹可见度 V={observerOn ? '0.00' : '1.00'}</span>
            </span>

            <span className="quantum-chip">
              <Radio size={12} color={observerOn ? '#ff5b37' : '#38bdf8'} />
              <span>λ = {physicalWavelengthNm} nm</span>
              <span className="quantum-chip-sep">·</span>
              <span>
                {mode === 'single' ? `缝宽 a = ${Math.round(slitSep * 0.72)}px` : `缝距 d = ${slitSep}px`}
              </span>
            </span>
          </div>

          <div className="quantum-hud-bottom">
            <span className="quantum-legend-pill">
              <Waves size={11} color="#38bdf8" />
              <span>入射平面波 |ψ₀⟩</span>
            </span>
            <span className="quantum-legend-pill">
              <Activity size={11} color={observerOn ? '#f59e0b' : '#10b981'} />
              <span>虚线：理论概率密度 P(y)</span>
            </span>
          </div>
        </div>

        <div className="quantum-controls-bar">
          <div className="quantum-sliders">
            <label className="slider-field">
              <span>{mode === 'single' ? '缝间距 / 缝宽' : '缝间距'}</span>
              <input
                type="range"
                min={44}
                max={156}
                step={2}
                value={slitSep}
                onChange={(e) => setSlitSep(Number(e.target.value))}
                aria-label="缝间距"
              />
              <span className="quantum-slider-val">{slitSep}px</span>
            </label>

            <label className="slider-field">
              <span>波长</span>
              <input
                type="range"
                min={16}
                max={52}
                step={1}
                value={wavelength}
                onChange={(e) => setWavelength(Number(e.target.value))}
                aria-label="波长"
              />
              <span className="quantum-slider-val">{physicalWavelengthNm}nm</span>
            </label>
          </div>

          <div className="quantum-control-buttons">
            <button
              type="button"
              className="shockwave-btn"
              onClick={() => emitBurst(64)}
            >
              <Sparkles size={13} />
              发射光子脉冲
            </button>

            <button
              type="button"
              className="dock-icon-btn"
              onClick={clearDetectorScreen}
            >
              <RotateCcw size={13} />
              清空探测屏
            </button>
          </div>
        </div>

        <div className="quantum-hint-row">
          <span>
            INTERACTION: 点击上方按钮切换「开启路径观测器（波函数坍缩）」观察干涉条纹消失 · 点击画布发射光子束 · 三源相控阵模式下移动光标可偏转主瓣波束
          </span>
          <span>ANALYTICAL HUYGENS FIELD · REAL-TIME PHOTON HISTOGRAM · AUTO-PAUSE</span>
        </div>
      </div>
    </section>
  );
}
