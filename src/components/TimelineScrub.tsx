import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  AudioWaveform,
  Film,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Scissors,
  SkipBack,
  Sparkles,
  Volume2,
} from 'lucide-react';
import './TimelineScrub.css';

type TrackId = 'v1' | 'fx' | 'a1';
type ClipVisualKind =
  | 'nebula'
  | 'grid'
  | 'prism'
  | 'glitch'
  | 'anamorphic'
  | 'reticle'
  | 'subpulse'
  | 'syntharp';

type ClipTheme = 'vermilion' | 'cyan' | 'emerald' | 'amber' | 'ice';
type DragMode = 'move' | 'trim-left' | 'trim-right';

interface TimelineClip {
  id: string;
  track: TrackId;
  title: string;
  shortLabel: string;
  kind: ClipVisualKind;
  theme: ClipTheme;
  start: number;
  end: number;
}

interface ActiveDragState {
  clipId: string;
  track: TrackId;
  mode: DragMode;
  pointerId: number;
  startClientX: number;
  origStart: number;
  origEnd: number;
  minBound: number;
  maxBound: number;
}

interface ActiveLayerSnapshot {
  v1: string | null;
  fx: string | null;
  a1: string | null;
  idsKey: string;
}

const TOTAL_DURATION = 10;
const MIN_CLIP_DURATION = 0.6;
const RULER_TICKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

const TRACK_DEFS: ReadonlyArray<{
  id: TrackId;
  code: string;
  name: string;
  sub: string;
}> = [
  { id: 'v1', code: 'V1', name: 'V1 视觉主轨', sub: 'VIDEO BASE' },
  { id: 'fx', code: 'FX', name: 'FX 特效叠加轨', sub: 'EFFECT OVERLAY' },
  { id: 'a1', code: 'A1', name: 'A1 声效律动轨', sub: 'AUDIO REACTIVE' },
];

const WAVEFORM_BARS: ReadonlyArray<number> = [
  0.35, 0.72, 0.54, 0.92, 0.64, 0.42, 0.86, 0.98, 0.58, 0.44, 0.76, 0.9, 0.52,
  0.38, 0.82, 0.95, 0.62, 0.48, 0.84, 0.68, 0.4, 0.74, 0.88, 0.5,
];

function createDefaultClips(): TimelineClip[] {
  return [
    {
      id: 'v1-nebula',
      track: 'v1',
      title: '星云折射 · Nebula',
      shortLabel: '星云折射',
      kind: 'nebula',
      theme: 'vermilion',
      start: 0.0,
      end: 3.4,
    },
    {
      id: 'v1-grid',
      track: 'v1',
      title: '深空网格 · Cyber Grid',
      shortLabel: '深空网格',
      kind: 'grid',
      theme: 'cyan',
      start: 3.6,
      end: 7.0,
    },
    {
      id: 'v1-prism',
      track: 'v1',
      title: '极光光柱 · Prism Beam',
      shortLabel: '极光光柱',
      kind: 'prism',
      theme: 'emerald',
      start: 7.2,
      end: 9.8,
    },
    {
      id: 'fx-glitch',
      track: 'fx',
      title: '色散故障 · RGB Glitch',
      shortLabel: 'RGB 色散',
      kind: 'glitch',
      theme: 'amber',
      start: 1.6,
      end: 4.4,
    },
    {
      id: 'fx-cinema',
      track: 'fx',
      title: '宽幅光晕 · Anamorphic',
      shortLabel: '宽幅光晕',
      kind: 'anamorphic',
      theme: 'ice',
      start: 4.8,
      end: 7.7,
    },
    {
      id: 'fx-reticle',
      track: 'fx',
      title: '激光扫描 · HUD Reticle',
      shortLabel: '激光扫描',
      kind: 'reticle',
      theme: 'cyan',
      start: 7.9,
      end: 9.7,
    },
    {
      id: 'a1-pulse',
      track: 'a1',
      title: '脉冲底鼓 · Sub Pulse',
      shortLabel: '脉冲底鼓',
      kind: 'subpulse',
      theme: 'emerald',
      start: 0.4,
      end: 4.8,
    },
    {
      id: 'a1-arp',
      track: 'a1',
      title: '星尘琶音 · Synth Arp',
      shortLabel: '星尘琶音',
      kind: 'syntharp',
      theme: 'cyan',
      start: 5.1,
      end: 9.5,
    },
  ];
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function roundTime(val: number): number {
  return Math.round(val * 100) / 100;
}

function formatTimecode(seconds: number): string {
  const safe = clamp(seconds, 0, TOTAL_DURATION);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe - Math.floor(safe)) * 100);
  const mm = mins < 10 ? `0${mins}` : String(mins);
  const ss = secs < 10 ? `0${secs}` : String(secs);
  const cc = centis < 10 ? `0${centis}` : String(centis);
  return `${mm}:${ss}.${cc}`;
}

function clipEnvelope(t: number, start: number, end: number): number {
  const fade = Math.min(0.24, (end - start) * 0.25);
  if (fade <= 0.001) return 1;
  const fadeIn = clamp((t - start) / fade, 0, 1);
  const fadeOut = clamp((end - t) / fade, 0, 1);
  return Math.min(fadeIn, fadeOut);
}

function getActiveClipsAt(clips: ReadonlyArray<TimelineClip>, t: number): {
  v1: TimelineClip | null;
  fx: TimelineClip | null;
  a1: TimelineClip | null;
} {
  let v1: TimelineClip | null = null;
  let fx: TimelineClip | null = null;
  let a1: TimelineClip | null = null;

  for (let i = 0; i < clips.length; i += 1) {
    const c = clips[i];
    if (t >= c.start && t <= c.end) {
      if (c.track === 'v1') v1 = c;
      else if (c.track === 'fx') fx = c;
      else if (c.track === 'a1') a1 = c;
    }
  }
  return { v1, fx, a1 };
}

function renderPreviewMonitor(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  clips: ReadonlyArray<TimelineClip>,
): { vuLeft: number; vuRight: number } {
  const active = getActiveClipsAt(clips, t);

  // Audio energy drives subtle monitor pulse & stereo VU meters
  let audioEnergy = 0;
  let vuLeft = 0.05;
  let vuRight = 0.05;

  if (active.a1) {
    const localA = t - active.a1.start;
    const envA = clipEnvelope(t, active.a1.start, active.a1.end);
    if (active.a1.kind === 'subpulse') {
      const beatPhase = (localA * 2.0) % 1;
      const kick = Math.pow(Math.max(0, 1 - beatPhase * 2.5), 2.1);
      const groove = 0.26 + 0.14 * Math.sin(localA * 9.5);
      audioEnergy = clamp((kick * 0.78 + groove) * envA, 0, 1);
      vuLeft = clamp(0.14 + audioEnergy * 0.84, 0.06, 0.98);
      vuRight = clamp(0.12 + audioEnergy * 0.78 + Math.sin(localA * 14) * 0.06, 0.06, 0.96);
    } else {
      const shimmer = 0.42 + 0.34 * Math.sin(localA * 7.2) * Math.cos(localA * 3.1);
      const ping = 0.22 * Math.pow(Math.abs(Math.sin(localA * 4.5)), 3);
      audioEnergy = clamp((shimmer + ping) * envA, 0, 1);
      vuLeft = clamp(0.15 + audioEnergy * 0.74, 0.06, 0.95);
      vuRight = clamp(0.18 + audioEnergy * 0.8 + Math.cos(localA * 11) * 0.05, 0.06, 0.96);
    }
  }

  // Clear stage
  ctx.save();
  ctx.fillStyle = '#050608';
  ctx.fillRect(0, 0, w, h);

  // Subtle camera bass scale pump when audio pulse is active
  if (audioEnergy > 0.02) {
    const pump = 1 + audioEnergy * 0.018;
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(pump, pump);
    ctx.translate(-w * 0.5, -h * 0.5);
  }

  // 1. V1 Base Video Track
  if (!active.v1) {
    // Authentic broadcast black / no-signal calibration grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.04)';
    ctx.lineWidth = 1;
    const step = 32;
    ctx.beginPath();
    for (let x = step; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = step; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.beginPath();
    ctx.moveTo(w * 0.5 - 18, h * 0.5);
    ctx.lineTo(w * 0.5 + 18, h * 0.5);
    ctx.moveTo(w * 0.5, h * 0.5 - 18);
    ctx.lineTo(w * 0.5, h * 0.5 + 18);
    ctx.stroke();

    ctx.fillStyle = 'rgba(152, 160, 174, 0.55)';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('NO V1 SIGNAL · 黑场间隙', w * 0.5, h * 0.5 + 34);
  } else {
    const vClip = active.v1;
    const localT = t - vClip.start;
    const alpha = clipEnvelope(t, vClip.start, vClip.end);
    ctx.save();
    ctx.globalAlpha = alpha;

    if (vClip.kind === 'nebula') {
      // Flowing vermilion-amber volumetric gradient + rotating orbital rings
      const cx = w * (0.46 + Math.sin(localT * 0.85) * 0.1);
      const cy = h * (0.48 + Math.cos(localT * 0.7) * 0.08);
      const g1 = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(w, h) * 0.72);
      g1.addColorStop(0, 'rgba(255, 118, 72, 0.62)');
      g1.addColorStop(0.38, 'rgba(255, 91, 55, 0.24)');
      g1.addColorStop(0.75, 'rgba(245, 158, 11, 0.08)');
      g1.addColorStop(1, 'rgba(6, 7, 10, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      // Rotating nested elliptical halo rings
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      for (let i = 0; i < 4; i += 1) {
        ctx.save();
        ctx.rotate(localT * (0.35 + i * 0.14) * (i % 2 === 0 ? 1 : -1));
        ctx.strokeStyle =
          i === 0
            ? 'rgba(255, 145, 108, 0.65)'
            : `rgba(245, 158, 11, ${0.42 - i * 0.07})`;
        ctx.lineWidth = i === 0 ? 2 : 1.2;
        ctx.beginPath();
        ctx.ellipse(0, 0, 56 + i * 28, 22 + i * 15, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Luminous core sphere
      const coreGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 34 + audioEnergy * 10);
      coreGrad.addColorStop(0, '#fff7ed');
      coreGrad.addColorStop(0.4, 'rgba(255, 91, 55, 0.85)');
      coreGrad.addColorStop(1, 'rgba(255, 91, 55, 0)');
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 34 + audioEnergy * 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Floating ember particles
      for (let i = 0; i < 22; i += 1) {
        const seed = i * 1.73;
        const px = ((seed * 97 + localT * (28 + (i % 5) * 9)) % (w + 40)) - 20;
        const py = h * (0.2 + ((Math.sin(seed + localT * 1.1) + 1) * 0.3));
        const r = 1.2 + (i % 3) * 0.8;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 178, 125, 0.72)' : 'rgba(255, 91, 55, 0.6)';
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (vClip.kind === 'grid') {
      // 3D receding architectural cyan cyber grid + rotating wireframe octahedron
      const horizonY = h * 0.48;
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, '#040914');
      skyGrad.addColorStop(0.48, '#081b2e');
      skyGrad.addColorStop(0.52, '#06111e');
      skyGrad.addColorStop(1, '#04060a');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Glowing horizon line
      const hGlow = ctx.createLinearGradient(0, horizonY - 26, 0, horizonY + 26);
      hGlow.addColorStop(0, 'rgba(56, 189, 248, 0)');
      hGlow.addColorStop(0.5, 'rgba(56, 189, 248, 0.42)');
      hGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = hGlow;
      ctx.fillRect(0, horizonY - 26, w, 52);

      // Perspective ground lines
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.36)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = -8; i <= 8; i += 1) {
        ctx.moveTo(w * 0.5 + i * 18, horizonY);
        ctx.lineTo(w * 0.5 + i * 135, h + 10);
      }
      const speedOffset = (localT * 1.45) % 1;
      for (let row = 0; row < 10; row += 1) {
        const depth = Math.pow((row + speedOffset) / 10, 2.05);
        const y = horizonY + depth * (h - horizonY);
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      // Rotating 3D wireframe octahedron above horizon
      const cx = w * 0.5;
      const cy = horizonY - 46 + Math.sin(localT * 2.2) * 8;
      const rad = 38 + audioEnergy * 8;
      const ang = localT * 1.1;
      const verts: Array<[number, number]> = [
        [cx, cy - rad * 1.18],
        [cx, cy + rad * 1.18],
      ];
      for (let i = 0; i < 4; i += 1) {
        const a = ang + (i * Math.PI) / 2;
        verts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.36]);
      }
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 2; i < 6; i += 1) {
        const next = i === 5 ? 2 : i + 1;
        ctx.moveTo(verts[0][0], verts[0][1]);
        ctx.lineTo(verts[i][0], verts[i][1]);
        ctx.moveTo(verts[1][0], verts[1][1]);
        ctx.lineTo(verts[i][0], verts[i][1]);
        ctx.moveTo(verts[i][0], verts[i][1]);
        ctx.lineTo(verts[next][0], verts[next][1]);
      }
      ctx.stroke();
    } else if (vClip.kind === 'prism') {
      // Sweeping emerald-teal volumetric light beams + crystalline diamond
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 8, w * 0.5, h * 0.5, w * 0.7);
      bg.addColorStop(0, 'rgba(16, 185, 129, 0.34)');
      bg.addColorStop(0.55, 'rgba(14, 116, 144, 0.15)');
      bg.addColorStop(1, 'rgba(5, 6, 8, 0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Sweeping diagonal prism shafts
      for (let i = 0; i < 5; i += 1) {
        const sweepX = w * (0.15 + i * 0.18 + Math.sin(localT * 1.1 + i) * 0.08);
        const beamGrad = ctx.createLinearGradient(sweepX - 50, 0, sweepX + 70, h);
        beamGrad.addColorStop(0, 'rgba(16, 185, 129, 0)');
        beamGrad.addColorStop(0.5, i % 2 === 0 ? 'rgba(16, 185, 129, 0.22)' : 'rgba(56, 189, 248, 0.18)');
        beamGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(sweepX - 30, 0);
        ctx.lineTo(sweepX + 26, 0);
        ctx.lineTo(sweepX + 95, h);
        ctx.lineTo(sweepX + 20, h);
        ctx.closePath();
        ctx.fill();
      }

      // Central crystal prism diamond
      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.rotate(Math.sin(localT * 1.3) * 0.18);
      const sz = 46 + audioEnergy * 9;
      ctx.fillStyle = 'rgba(16, 185, 129, 0.22)';
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz * 0.72, 0);
      ctx.lineTo(0, sz);
      ctx.lineTo(-sz * 0.72, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(0, sz);
      ctx.moveTo(-sz * 0.72, 0);
      ctx.lineTo(sz * 0.72, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  // 2. FX Overlay Track
  if (active.fx) {
    const fxClip = active.fx;
    const localFx = t - fxClip.start;
    const fxAlpha = clipEnvelope(t, fxClip.start, fxClip.end);
    ctx.save();
    ctx.globalAlpha = fxAlpha;

    if (fxClip.kind === 'glitch') {
      // Chromatic RGB split horizontal interference slices + scanlines
      ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
      for (let y = 0; y < h; y += 4) {
        ctx.fillRect(0, y, w, 1.5);
      }
      for (let i = 0; i < 7; i += 1) {
        const phase = Math.sin(localFx * 19 + i * 3.7);
        if (Math.abs(phase) > 0.35) {
          const sy = ((i * 43 + localFx * 120) % (h - 24)) + 8;
          const sh = 3 + ((i * 7) % 9);
          const shift = phase * 24;
          ctx.fillStyle = 'rgba(255, 91, 55, 0.34)';
          ctx.fillRect(Math.max(0, shift), sy, w * 0.65, sh);
          ctx.fillStyle = 'rgba(56, 189, 248, 0.34)';
          ctx.fillRect(Math.max(0, w * 0.28 - shift), sy + 2, w * 0.6, sh * 0.8);
        }
      }

      ctx.fillStyle = 'rgba(252, 211, 77, 0.88)';
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('FX // RGB CHROMATIC GLITCH', 14, 24);
    } else if (fxClip.kind === 'anamorphic') {
      // Cinema 2.39:1 animated letterbox bars + golden horizontal lens flare
      const barH = h * 0.135 * fxAlpha;
      ctx.fillStyle = '#030406';
      ctx.fillRect(0, 0, w, barH);
      ctx.fillRect(0, h - barH, w, barH);

      // Sweeping anamorphic horizontal flare streak
      const flareY = h * 0.5 + Math.sin(localFx * 1.2) * 14;
      const flareGrad = ctx.createLinearGradient(0, flareY, w, flareY);
      flareGrad.addColorStop(0, 'rgba(245, 158, 11, 0)');
      flareGrad.addColorStop(0.32, 'rgba(245, 158, 11, 0.25)');
      flareGrad.addColorStop(0.5, 'rgba(255, 248, 220, 0.85)');
      flareGrad.addColorStop(0.68, 'rgba(56, 189, 248, 0.25)');
      flareGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = flareGrad;
      ctx.fillRect(0, flareY - 2, w, 4);

      const bloom = ctx.createRadialGradient(w * 0.5, flareY, 2, w * 0.5, flareY, 85);
      bloom.addColorStop(0, 'rgba(255, 245, 210, 0.42)');
      bloom.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = bloom;
      ctx.beginPath();
      ctx.arc(w * 0.5, flareY, 85, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(226, 232, 240, 0.78)';
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText('FX // 2.39:1 ANAMORPHIC FLARE', 14, barH + 18);
    } else if (fxClip.kind === 'reticle') {
      // Sweeping laser scanline + precision rotating HUD reticle
      const scanX = ((localFx * 0.55) % 1) * w;
      const scanGrad = ctx.createLinearGradient(scanX - 54, 0, scanX + 4, 0);
      scanGrad.addColorStop(0, 'rgba(56, 189, 248, 0)');
      scanGrad.addColorStop(0.92, 'rgba(56, 189, 248, 0.22)');
      scanGrad.addColorStop(1, 'rgba(186, 230, 253, 0.92)');
      ctx.fillStyle = scanGrad;
      ctx.fillRect(scanX - 54, 0, 58, h);

      ctx.save();
      ctx.translate(w * 0.5, h * 0.5);
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, 54, localFx * 1.4, localFx * 1.4 + Math.PI * 1.25);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(255, 91, 55, 0.72)';
      ctx.beginPath();
      ctx.arc(0, 0, 68, -localFx * 0.9, -localFx * 0.9 + Math.PI * 0.7);
      ctx.stroke();

      // Corner bracket ticks
      const b = 22;
      ctx.strokeStyle = 'rgba(244, 245, 247, 0.75)';
      ctx.beginPath();
      ctx.moveTo(-b, -8);
      ctx.lineTo(-b, -b);
      ctx.lineTo(-8, -b);
      ctx.moveTo(b, -8);
      ctx.lineTo(b, -b);
      ctx.lineTo(8, -b);
      ctx.moveTo(-b, 8);
      ctx.lineTo(-b, b);
      ctx.lineTo(-8, b);
      ctx.moveTo(b, 8);
      ctx.lineTo(b, b);
      ctx.lineTo(8, b);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = 'rgba(125, 211, 252, 0.88)';
      ctx.font = '600 10.5px "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`FX // LASER SCAN X:${Math.round(scanX)}`, 14, 24);
    }
    ctx.restore();
  }

  // 3. A1 Audio Reactive Visual Overlay
  if (active.a1) {
    const aClip = active.a1;
    const localA = t - aClip.start;
    const aAlpha = clipEnvelope(t, aClip.start, aClip.end);
    ctx.save();
    ctx.globalAlpha = aAlpha;

    if (aClip.kind === 'subpulse') {
      // Symmetrical studio frequency equalizer bars across lower edge
      const barCount = 36;
      const spanW = Math.min(w * 0.62, 420);
      const startX = (w - spanW) * 0.5;
      const barW = spanW / barCount - 3;
      const baseY = h - 18;

      for (let i = 0; i < barCount; i += 1) {
        const distFromCenter = Math.abs((i - (barCount - 1) * 0.5) / (barCount * 0.5));
        const wave = 0.5 + 0.5 * Math.sin(localA * 9.5 + i * 0.55);
        const barH = (8 + (1 - distFromCenter * 0.65) * (16 + audioEnergy * 42) * wave);
        ctx.fillStyle =
          i % 3 === 0 ? 'rgba(16, 185, 129, 0.85)' : 'rgba(56, 189, 248, 0.68)';
        ctx.fillRect(startX + i * (barW + 3), baseY - barH, Math.max(2, barW), barH);
      }
    } else {
      // Dual harmonic oscilloscope ribbons
      const baseY = h - 38;
      for (let layer = 0; layer < 2; layer += 1) {
        ctx.strokeStyle =
          layer === 0 ? 'rgba(56, 189, 248, 0.82)' : 'rgba(16, 185, 129, 0.62)';
        ctx.lineWidth = layer === 0 ? 2 : 1.3;
        ctx.beginPath();
        const steps = 64;
        for (let i = 0; i <= steps; i += 1) {
          const u = i / steps;
          const x = w * 0.14 + u * w * 0.72;
          const env = Math.sin(u * Math.PI);
          const y =
            baseY +
            Math.sin(u * Math.PI * (5 + layer * 3) + localA * (7.5 + layer * 2.5)) *
              (12 + audioEnergy * 18) *
              env;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Subtle safe-area corner guides
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  const pad = 12;
  const arm = 10;
  ctx.beginPath();
  ctx.moveTo(pad, pad + arm);
  ctx.lineTo(pad, pad);
  ctx.lineTo(pad + arm, pad);
  ctx.moveTo(w - pad - arm, pad);
  ctx.lineTo(w - pad, pad);
  ctx.lineTo(w - pad, pad + arm);
  ctx.moveTo(pad, h - pad - arm);
  ctx.lineTo(pad, h - pad);
  ctx.lineTo(pad + arm, h - pad);
  ctx.stroke();

  ctx.restore();
  return { vuLeft, vuRight };
}

export function TimelineScrub() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const lanesColRef = useRef<HTMLDivElement>(null);

  const playheadLineRef = useRef<HTMLDivElement>(null);
  const playheadHandleRef = useRef<HTMLDivElement>(null);
  const transportTcRef = useRef<HTMLSpanElement>(null);
  const monitorTcRef = useRef<HTMLDivElement>(null);
  const vuLeftRef = useRef<HTMLDivElement>(null);
  const vuRightRef = useRef<HTMLDivElement>(null);
  const resumeLoopRef = useRef<() => void>(() => {});

  const [clips, setClips] = useState<TimelineClip[]>(() => createDefaultClips());
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(true);
  const [draggingClipId, setDraggingClipId] = useState<string | null>(null);
  const [activeLayers, setActiveLayers] = useState<ActiveLayerSnapshot>(() => {
    const initial = getActiveClipsAt(createDefaultClips(), 2.2);
    const ids = [initial.v1?.id, initial.fx?.id, initial.a1?.id].filter(Boolean).join('|');
    return {
      v1: initial.v1?.shortLabel ?? null,
      fx: initial.fx?.shortLabel ?? null,
      a1: initial.a1?.shortLabel ?? null,
      idsKey: ids,
    };
  });

  const clipsRef = useRef<TimelineClip[]>(clips);
  const playheadRef = useRef<number>(2.2);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const loopRef = useRef<boolean>(loopEnabled);
  const inViewRef = useRef<boolean>(true);
  const isScrubbingRef = useRef<boolean>(false);
  const dragRef = useRef<ActiveDragState | null>(null);
  const lastIdsKeyRef = useRef<string>(activeLayers.idsKey);
  const canvasSizeRef = useRef<{ w: number; h: number }>({ w: 800, h: 280 });

  clipsRef.current = clips;
  isPlayingRef.current = isPlaying;
  loopRef.current = loopEnabled;

  const paintAtTime = useCallback((t: number) => {
    const pct = `${(clamp(t, 0, TOTAL_DURATION) / TOTAL_DURATION) * 100}%`;
    if (playheadLineRef.current) {
      playheadLineRef.current.style.left = pct;
    }
    if (playheadHandleRef.current) {
      playheadHandleRef.current.style.left = pct;
    }

    const tc = formatTimecode(t);
    if (transportTcRef.current) {
      transportTcRef.current.textContent = tc;
    }
    if (monitorTcRef.current) {
      monitorTcRef.current.textContent = `${tc} / 00:10.00`;
    }

    const active = getActiveClipsAt(clipsRef.current, t);
    const idsKey = [active.v1?.id, active.fx?.id, active.a1?.id].filter(Boolean).join('|');
    if (idsKey !== lastIdsKeyRef.current) {
      lastIdsKeyRef.current = idsKey;
      setActiveLayers({
        v1: active.v1?.shortLabel ?? null,
        fx: active.fx?.shortLabel ?? null,
        a1: active.a1?.shortLabel ?? null,
        idsKey,
      });
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { w, h } = canvasSizeRef.current;
    const { vuLeft, vuRight } = renderPreviewMonitor(ctx, w, h, t, clipsRef.current);

    if (vuLeftRef.current) {
      vuLeftRef.current.style.transform = `scaleY(${vuLeft.toFixed(3)})`;
    }
    if (vuRightRef.current) {
      vuRightRef.current.style.transform = `scaleY(${vuRight.toFixed(3)})`;
    }
  }, []);

  // Size HiDPI canvas responsively
  useEffect(() => {
    const viewport = viewportRef.current;
    const canvas = canvasRef.current;
    if (!viewport || !canvas) return;

    const syncCanvasSize = () => {
      const rect = viewport.getBoundingClientRect();
      const w = Math.max(240, Math.round(rect.width));
      const h = Math.max(180, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      canvasSizeRef.current = { w, h };
      paintAtTime(playheadRef.current);
    };

    syncCanvasSize();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(syncCanvasSize);
    ro.observe(viewport);
    return () => {
      ro.disconnect();
    };
  }, [paintAtTime]);

  // IntersectionObserver auto-pause + playback rAF loop
  useEffect(() => {
    const section = sectionRef.current;
    let rafId = 0;
    let lastTs = 0;

    const tick = (ts: number) => {
      if (!inViewRef.current || !isPlayingRef.current || isScrubbingRef.current) {
        rafId = 0;
        lastTs = 0;
        return;
      }

      if (lastTs === 0) lastTs = ts;
      const dt = Math.min(0.05, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;

      let nextTime = playheadRef.current + dt;
      if (nextTime >= TOTAL_DURATION) {
        if (loopRef.current) {
          nextTime = nextTime % TOTAL_DURATION;
        } else {
          nextTime = TOTAL_DURATION;
          playheadRef.current = nextTime;
          paintAtTime(nextTime);
          setIsPlaying(false);
          rafId = 0;
          lastTs = 0;
          return;
        }
      }

      playheadRef.current = nextTime;
      paintAtTime(nextTime);
      rafId = window.requestAnimationFrame(tick);
    };

    const startIfReady = () => {
      if (rafId === 0 && inViewRef.current && isPlayingRef.current && !isScrubbingRef.current) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resumeLoopRef.current = startIfReady;

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTs = 0;
    };

    let observer: IntersectionObserver | null = null;
    if (section && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          inViewRef.current = entry.isIntersecting;
          if (entry.isIntersecting) {
            paintAtTime(playheadRef.current);
            startIfReady();
          } else {
            stopLoop();
          }
        },
        { threshold: 0.05 },
      );
      observer.observe(section);
    }

    paintAtTime(playheadRef.current);
    startIfReady();

    return () => {
      resumeLoopRef.current = () => {};
      stopLoop();
      if (observer) observer.disconnect();
    };
  }, [isPlaying, paintAtTime]);

  // Repaint immediately when clips are dragged, trimmed, or reset
  useEffect(() => {
    paintAtTime(playheadRef.current);
  }, [clips, paintAtTime]);

  // Spacebar play/pause when timeline is actively in viewport center
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || e.repeat) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'BUTTON' ||
          target.tagName === 'A' ||
          target.isContentEditable)
      ) {
        return;
      }

      const section = sectionRef.current;
      if (!section || !inViewRef.current) return;
      const rect = section.getBoundingClientRect();
      const vh = window.innerHeight;
      const isFocusedInSection =
        section.contains(document.activeElement) ||
        (rect.top < vh * 0.65 && rect.bottom > vh * 0.35);
      if (!isFocusedInSection) return;

      e.preventDefault();
      if (!isPlayingRef.current && playheadRef.current >= TOTAL_DURATION - 0.02) {
        playheadRef.current = 0;
        paintAtTime(0);
      }
      setIsPlaying((prev) => !prev);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [paintAtTime]);

  const timeFromClientX = (clientX: number): number => {
    const col = lanesColRef.current;
    if (!col) return playheadRef.current;
    const rect = col.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    return roundTime(ratio * TOTAL_DURATION);
  };

  // Playhead ruler / handle scrubbing
  const handleScrubPointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    isScrubbingRef.current = true;
    const nextT = timeFromClientX(e.clientX);
    playheadRef.current = nextT;
    paintAtTime(nextT);
  };

  const handleScrubPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (!isScrubbingRef.current) return;
    const nextT = timeFromClientX(e.clientX);
    playheadRef.current = nextT;
    paintAtTime(nextT);
  };

  const handleScrubPointerUp = (e: ReactPointerEvent<HTMLElement>) => {
    if (!isScrubbingRef.current) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    isScrubbingRef.current = false;
    resumeLoopRef.current();
  };

  // Clip drag & left/right trim via setPointerCapture
  const startClipInteraction = (
    e: ReactPointerEvent<HTMLElement>,
    clip: TimelineClip,
    mode: DragMode,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);

    const siblings = clipsRef.current
      .filter((c) => c.track === clip.track && c.id !== clip.id)
      .sort((a, b) => a.start - b.start);

    let minBound = 0;
    let maxBound = TOTAL_DURATION;
    for (let i = 0; i < siblings.length; i += 1) {
      const s = siblings[i];
      if (s.end <= clip.start + 0.001) {
        minBound = Math.max(minBound, s.end);
      }
      if (s.start >= clip.end - 0.001) {
        maxBound = Math.min(maxBound, s.start);
      }
    }

    dragRef.current = {
      clipId: clip.id,
      track: clip.track,
      mode,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      origStart: clip.start,
      origEnd: clip.end,
      minBound,
      maxBound,
    };
    setDraggingClipId(clip.id);
  };

  const handleClipPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const col = lanesColRef.current;
    if (!col) return;

    const width = Math.max(1, col.getBoundingClientRect().width);
    const deltaSec = ((e.clientX - drag.startClientX) / width) * TOTAL_DURATION;
    const origDur = drag.origEnd - drag.origStart;

    let nextStart = drag.origStart;
    let nextEnd = drag.origEnd;

    if (drag.mode === 'move') {
      nextStart = clamp(drag.origStart + deltaSec, drag.minBound, drag.maxBound - origDur);
      // Gentle magnetic snap to playhead when within 0.12s
      if (Math.abs(nextStart - playheadRef.current) < 0.12) {
        nextStart = clamp(playheadRef.current, drag.minBound, drag.maxBound - origDur);
      } else if (Math.abs(nextStart + origDur - playheadRef.current) < 0.12) {
        nextStart = clamp(playheadRef.current - origDur, drag.minBound, drag.maxBound - origDur);
      }
      nextStart = roundTime(nextStart);
      nextEnd = roundTime(nextStart + origDur);
    } else if (drag.mode === 'trim-left') {
      nextStart = clamp(
        drag.origStart + deltaSec,
        drag.minBound,
        drag.origEnd - MIN_CLIP_DURATION,
      );
      if (Math.abs(nextStart - playheadRef.current) < 0.12) {
        nextStart = clamp(playheadRef.current, drag.minBound, drag.origEnd - MIN_CLIP_DURATION);
      }
      nextStart = roundTime(nextStart);
    } else {
      nextEnd = clamp(
        drag.origEnd + deltaSec,
        drag.origStart + MIN_CLIP_DURATION,
        drag.maxBound,
      );
      if (Math.abs(nextEnd - playheadRef.current) < 0.12) {
        nextEnd = clamp(playheadRef.current, drag.origStart + MIN_CLIP_DURATION, drag.maxBound);
      }
      nextEnd = roundTime(nextEnd);
    }

    setClips((prev) =>
      prev.map((c) =>
        c.id === drag.clipId ? { ...c, start: nextStart, end: nextEnd } : c,
      ),
    );
  };

  const endClipInteraction = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current = null;
    setDraggingClipId(null);
  };

  const handleTogglePlay = () => {
    if (!isPlaying && playheadRef.current >= TOTAL_DURATION - 0.02) {
      playheadRef.current = 0;
      paintAtTime(0);
    }
    setIsPlaying((prev) => !prev);
  };

  const handleJumpStart = () => {
    playheadRef.current = 0;
    paintAtTime(0);
  };

  const handleResetTracks = () => {
    const fresh = createDefaultClips();
    clipsRef.current = fresh;
    setClips(fresh);
    playheadRef.current = 0;
    paintAtTime(0);
  };

  const activeIdSet = new Set(activeLayers.idsKey ? activeLayers.idsKey.split('|') : []);

  return (
    <section ref={sectionRef} id="timeline" className="timeline-section">
      <div className="wrap">
        <header className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 48 / 剪辑软件级多轨时间轴交互 · NLE TIMELINE EDITOR
            </div>
            <h2 className="specimen-title">
              多轨剪辑时间轴工坊 <span className="serif-italic">NLE Timeline</span>
            </h2>
          </div>
          <p className="specimen-desc">
            拖拽朱红播放头或按空格键实时合成三轨画面；直接水平拖动任意彩色片段改变入点，或拉伸片段左右裁切手柄实时重塑时长与叠加效果。
          </p>
        </header>

        <div className="nle-workstation">
          {/* Synchronized Live Preview Monitor */}
          <div className="nle-monitor-shell">
            <div className="nle-monitor-bar">
              <div className="nle-monitor-status">
                <span className={`nle-live-pill ${isPlaying ? 'playing' : ''}`}>
                  <span className="nle-live-dot" aria-hidden="true" />
                  <span>{isPlaying ? 'PLAYING · 实时合成' : 'PAUSED · 帧预览'}</span>
                </span>

                <div className="nle-active-layers" aria-label="当前播放头命中图层">
                  <span className={`nle-layer-chip ${activeLayers.v1 ? 'on-v1' : ''}`}>
                    <Film size={11} />
                    <span>V1: {activeLayers.v1 ?? '黑场'}</span>
                  </span>
                  <span className={`nle-layer-chip ${activeLayers.fx ? 'on-fx' : ''}`}>
                    <Sparkles size={11} />
                    <span>FX: {activeLayers.fx ?? '无叠加'}</span>
                  </span>
                  <span className={`nle-layer-chip ${activeLayers.a1 ? 'on-a1' : ''}`}>
                    <AudioWaveform size={11} />
                    <span>A1: {activeLayers.a1 ?? '静音'}</span>
                  </span>
                </div>
              </div>

              <div className="nle-monitor-meta">
                <Volume2 size={13} />
                <span>PROGRAM MONITOR · 60 FPS</span>
              </div>
            </div>

            <div className="nle-monitor-stage">
              <div ref={viewportRef} className="nle-monitor-viewport">
                <canvas
                  ref={canvasRef}
                  className="nle-monitor-canvas"
                  aria-label="多轨非线性时间轴实时视觉合成监视器"
                />
                <div ref={monitorTcRef} className="nle-monitor-tc-badge">
                  00:02.20 / 00:10.00
                </div>
              </div>

              <div className="nle-vu-meter" aria-label="立体声声效电平表">
                <div className="nle-vu-bars">
                  <div className="nle-vu-channel">
                    <div ref={vuLeftRef} className="nle-vu-fill" />
                  </div>
                  <div className="nle-vu-channel">
                    <div ref={vuRightRef} className="nle-vu-fill" />
                  </div>
                </div>
                <div className="nle-vu-labels">
                  <span>L</span>
                  <span>R</span>
                </div>
              </div>
            </div>
          </div>

          {/* Transport Controls Bar */}
          <div className="nle-transport-bar" role="toolbar" aria-label="时间轴播放控制栏">
            <div className="nle-transport-group">
              <button
                type="button"
                className="nle-btn primary"
                onClick={handleTogglePlay}
                aria-pressed={isPlaying}
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                <span>播放 / 暂停</span>
              </button>

              <button type="button" className="nle-btn" onClick={handleJumpStart}>
                <SkipBack size={14} />
                <span>回到开头</span>
              </button>

              <button
                type="button"
                className={`nle-btn ${loopEnabled ? 'toggled' : ''}`}
                onClick={() => setLoopEnabled((v) => !v)}
                aria-pressed={loopEnabled}
              >
                <Repeat size={14} />
                <span>循环播放：{loopEnabled ? '开' : '关'}</span>
              </button>

              <button type="button" className="nle-btn" onClick={handleResetTracks}>
                <RotateCcw size={14} />
                <span>重置默认轨道</span>
              </button>
            </div>

            <div className="nle-transport-group">
              <div className="nle-timecode-display" aria-label="当前时间码">
                <span ref={transportTcRef} className="nle-tc-current">
                  00:02.20
                </span>
                <span className="nle-tc-sep">/</span>
                <span className="nle-tc-total">00:10.00</span>
              </div>

              <span className="nle-kbd-hint">
                <kbd>Space</kbd>
                <span>播放/暂停</span>
              </span>
            </div>
          </div>

          {/* 3-Track Timeline Sequencer */}
          <div className="nle-sequencer">
            {/* Track Headers Column */}
            <div className="nle-headers-col">
              <div className="nle-ruler-corner">
                <span>TIMECODE</span>
                <span>10.0S</span>
              </div>
              {TRACK_DEFS.map((track) => (
                <div key={track.id} className="nle-track-header">
                  <span className={`nle-track-badge ${track.id}`}>{track.code}</span>
                  <div className="nle-track-info">
                    <span className="nle-track-name">{track.name}</span>
                    <span className="nle-track-sub">{track.sub}</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Ruler + Track Lanes + Glowing Vermilion Playhead */}
            <div ref={lanesColRef} className="nle-lanes-col">
              <div
                className="nle-ruler"
                onPointerDown={handleScrubPointerDown}
                onPointerMove={handleScrubPointerMove}
                onPointerUp={handleScrubPointerUp}
                onPointerCancel={handleScrubPointerUp}
                role="slider"
                aria-label="时间轴标尺滑擦"
                aria-valuemin={0}
                aria-valuemax={TOTAL_DURATION}
                aria-valuenow={roundTime(playheadRef.current)}
                tabIndex={0}
              >
                {RULER_TICKS.map((sec) => {
                  const isMajor = sec % 2 === 0;
                  const isEnd = sec === TOTAL_DURATION;
                  return (
                    <div
                      key={sec}
                      className={`nle-ruler-tick ${isMajor ? 'major' : ''} ${isEnd ? 'end' : ''}`}
                      style={{ left: `${(sec / TOTAL_DURATION) * 100}%` }}
                    >
                      {isMajor && (
                        <span className="nle-ruler-tick-label">
                          {sec < 10 ? `00:0${sec}` : `00:${sec}`}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {TRACK_DEFS.map((track) => {
                const trackClips = clips.filter((c) => c.track === track.id);
                return (
                  <div
                    key={track.id}
                    className="nle-track-lane"
                    onPointerDown={handleScrubPointerDown}
                    onPointerMove={handleScrubPointerMove}
                    onPointerUp={handleScrubPointerUp}
                    onPointerCancel={handleScrubPointerUp}
                  >
                    {trackClips.map((clip) => {
                      const leftPct = (clip.start / TOTAL_DURATION) * 100;
                      const widthPct = ((clip.end - clip.start) / TOTAL_DURATION) * 100;
                      const dur = clip.end - clip.start;
                      const isDragging = draggingClipId === clip.id;
                      const isActiveUnder = activeIdSet.has(clip.id);

                      return (
                        <div
                          key={clip.id}
                          className={`nle-clip theme-${clip.theme} ${
                            isDragging ? 'dragging' : ''
                          } ${isActiveUnder ? 'under-playhead' : ''}`}
                          style={{
                            left: `${leftPct}%`,
                            width: `${widthPct}%`,
                          }}
                          onPointerDown={(e) => startClipInteraction(e, clip, 'move')}
                          onPointerMove={handleClipPointerMove}
                          onPointerUp={endClipInteraction}
                          onPointerCancel={endClipInteraction}
                        >
                          {isDragging && (
                            <div className="nle-clip-drag-badge">
                              {clip.start.toFixed(2)}s → {clip.end.toFixed(2)}s · {dur.toFixed(2)}s
                            </div>
                          )}

                          <div
                            className="nle-trim-handle left"
                            title="向左/向右拖拽裁切入点"
                            onPointerDown={(e) => startClipInteraction(e, clip, 'trim-left')}
                            onPointerMove={handleClipPointerMove}
                            onPointerUp={endClipInteraction}
                            onPointerCancel={endClipInteraction}
                          />

                          <div className="nle-clip-body">
                            <div className="nle-clip-top">
                              <span className="nle-clip-title">{clip.title}</span>
                              <span className="nle-clip-dur">{dur.toFixed(2)}s</span>
                            </div>

                            {track.id === 'a1' ? (
                              <div className="nle-clip-waveform" aria-hidden="true">
                                {WAVEFORM_BARS.map((amp, idx) => (
                                  <span
                                    key={idx}
                                    className="nle-clip-wavebar"
                                    style={{ height: `${Math.round(amp * 100)}%` }}
                                  />
                                ))}
                              </div>
                            ) : (
                              <span className="nle-clip-sub">
                                IN {clip.start.toFixed(2)}s · OUT {clip.end.toFixed(2)}s
                              </span>
                            )}
                          </div>

                          <div
                            className="nle-trim-handle right"
                            title="向左/向右拖拽裁切出点"
                            onPointerDown={(e) => startClipInteraction(e, clip, 'trim-right')}
                            onPointerMove={handleClipPointerMove}
                            onPointerUp={endClipInteraction}
                            onPointerCancel={endClipInteraction}
                          />
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {/* Glowing Vermilion Playhead Scrubber Overlay */}
              <div className="nle-playhead-overlay">
                <div
                  ref={playheadLineRef}
                  className="nle-playhead-line"
                  style={{ left: '22%' }}
                />
                <div
                  ref={playheadHandleRef}
                  className="nle-playhead-handle"
                  style={{ left: '22%' }}
                  title="拖拽朱红播放头实时滑擦画面"
                  onPointerDown={handleScrubPointerDown}
                  onPointerMove={handleScrubPointerMove}
                  onPointerUp={handleScrubPointerUp}
                  onPointerCancel={handleScrubPointerUp}
                >
                  <span className="nle-playhead-cap" />
                </div>
              </div>
            </div>
          </div>

          <div className="nle-footer-strip">
            <span className="nle-footer-tip">
              <Scissors size={13} />
              <span>拖拽彩色片段重排入点 · 拖拉左右边缘手柄无级裁切时长 · 自动吸附播放头</span>
            </span>
            <span>3-TRACK NLE COMPOSITOR · POINTER CAPTURE · AUTO-PAUSE</span>
          </div>
        </div>
      </div>
    </section>
  );
}
