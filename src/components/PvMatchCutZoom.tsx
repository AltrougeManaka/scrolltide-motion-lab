import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  Compass,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Zap,
} from 'lucide-react';
import './PvMatchCutZoom.css';

type ZoomModeId = 'beat' | 'steady' | 'pullback' | 'manual';

interface ZoomModeSpec {
  id: ZoomModeId;
  label: string;
  en: string;
}

interface PortalTheme {
  id: number;
  code: string;
  name: string;
  en: string;
  bgInner: string;
  bgOuter: string;
  primary: string;
  secondary: string;
  glow: string;
}

interface MatchHudState {
  portalIndex: number;
  focalMm: number;
  velocity: number;
  depthCycle: number;
}

const ZOOM_MODES: ZoomModeSpec[] = [
  { id: 'beat', label: '节拍急推冲镜', en: 'Beat Surge' },
  { id: 'steady', label: '匀速无缝穿越', en: 'Steady Dive' },
  { id: 'pullback', label: '反向抽离拉远', en: 'Pull Back' },
  { id: 'manual', label: '鼠标拖动手动推拉', en: 'Manual Scrub' },
];

const PORTALS: PortalTheme[] = [
  {
    id: 0,
    code: 'PORTAL 01',
    name: '战术取景框',
    en: 'TACTICAL VIEWFINDER',
    bgInner: '#131720',
    bgOuter: '#07090e',
    primary: '#f59e0b',
    secondary: '#94a3b8',
    glow: 'rgba(245, 158, 11, 0.4)',
  },
  {
    id: 1,
    code: 'PORTAL 02',
    name: '星轨光环',
    en: 'ASTRAL ORBIT RING',
    bgInner: '#0d1b2c',
    bgOuter: '#060a13',
    primary: '#38bdf8',
    secondary: '#e7c67e',
    glow: 'rgba(56, 189, 248, 0.42)',
  },
  {
    id: 2,
    code: 'PORTAL 03',
    name: '赛博霓虹拱门',
    en: 'CYBER NEON ARCH',
    bgInner: '#0b1c1f',
    bgOuter: '#05090b',
    primary: '#10b981',
    secondary: '#38bdf8',
    glow: 'rgba(16, 185, 129, 0.45)',
  },
  {
    id: 3,
    code: 'PORTAL 04',
    name: '绯红裂隙核心',
    en: 'CRIMSON RIFT CORE',
    bgInner: '#260b10',
    bgOuter: '#090406',
    primary: '#ff5b37',
    secondary: '#fb7185',
    glow: 'rgba(255, 91, 55, 0.5)',
  },
];

const SCALE_RATIO = 3.15;

function drawRegularPolygon(
  ctx: CanvasRenderingContext2D,
  sides: number,
  radius: number,
  rotation: number,
) {
  ctx.beginPath();
  for (let i = 0; i <= sides; i++) {
    const a = rotation + (i / sides) * Math.PI * 2;
    const x = Math.cos(a) * radius;
    const y = Math.sin(a) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawPortalLayer(
  ctx: CanvasRenderingContext2D,
  portal: PortalTheme,
  radius: number,
  rotTime: number,
  alpha: number,
  chromaOffset: number,
) {
  if (radius < 2 || radius > 3400 || alpha <= 0.01) return;

  const drawFrameGeometry = (
    dx: number,
    dy: number,
    strokeColor: string,
    lineAlpha: number,
    fillBackdrop: boolean,
  ) => {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.globalAlpha = alpha * lineAlpha;

    if (portal.id === 0) {
      // Tactical Octagon Viewfinder
      const rOuter = radius * 1.68;
      const rInner = radius;
      if (fillBackdrop) {
        ctx.fillStyle = portal.bgInner;
        ctx.beginPath();
        ctx.rect(-rOuter * 1.4, -rOuter * 1.4, rOuter * 2.8, rOuter * 2.8);
        for (let i = 0; i <= 8; i++) {
          const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
          const x = Math.cos(a) * rInner;
          const y = Math.sin(a) * rInner;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.fill('evenodd');
      }

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(1.2, radius * 0.016);
      drawRegularPolygon(ctx, 8, rInner, Math.PI / 8);
      ctx.stroke();

      // Secondary calibration frame
      ctx.lineWidth = Math.max(0.8, radius * 0.006);
      ctx.strokeStyle = portal.secondary;
      drawRegularPolygon(ctx, 8, rInner * 1.12, Math.PI / 8);
      ctx.stroke();

      // Tactical corner brackets & range ticks
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        const c = Math.cos(a);
        const s = Math.sin(a);
        ctx.beginPath();
        ctx.moveTo(c * rInner * 1.04, s * rInner * 1.04);
        ctx.lineTo(c * rInner * 1.38, s * rInner * 1.38);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = Math.max(1, radius * 0.01);
        ctx.stroke();
      }
      // Rangefinder ticks on top/bottom
      ctx.strokeStyle = portal.primary;
      ctx.lineWidth = Math.max(0.9, radius * 0.006);
      for (let t = -4; t <= 4; t++) {
        const x = t * radius * 0.14;
        const len = t === 0 ? radius * 0.1 : radius * 0.045;
        ctx.beginPath();
        ctx.moveTo(x, -rInner * 0.94);
        ctx.lineTo(x, -rInner * 0.94 - len);
        ctx.moveTo(x, rInner * 0.94);
        ctx.lineTo(x, rInner * 0.94 + len);
        ctx.stroke();
      }
    } else if (portal.id === 1) {
      // Astral Orbit Ring
      const rInner = radius;
      if (fillBackdrop) {
        ctx.fillStyle = portal.bgInner;
        ctx.beginPath();
        ctx.rect(-radius * 2.4, -radius * 2.4, radius * 4.8, radius * 4.8);
        ctx.arc(0, 0, rInner, 0, Math.PI * 2, true);
        ctx.fill('evenodd');
      }

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(1.2, radius * 0.015);
      ctx.beginPath();
      ctx.arc(0, 0, rInner, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating segmented astrolabe rings
      ctx.save();
      ctx.rotate(rotTime * 0.35);
      ctx.strokeStyle = portal.secondary;
      ctx.lineWidth = Math.max(1, radius * 0.008);
      ctx.setLineDash([radius * 0.24, radius * 0.12, radius * 0.06, radius * 0.12]);
      ctx.beginPath();
      ctx.arc(0, 0, rInner * 1.18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const x = Math.cos(a) * rInner * 1.18;
        const y = Math.sin(a) * rInner * 1.18;
        ctx.fillStyle = i % 2 === 0 ? portal.primary : portal.secondary;
        ctx.beginPath();
        ctx.arc(x, y, Math.max(1.8, radius * 0.022), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Fine compass crosshair axes
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(0.8, radius * 0.006);
      ctx.beginPath();
      ctx.moveTo(-rInner * 1.45, 0);
      ctx.lineTo(-rInner * 1.03, 0);
      ctx.moveTo(rInner * 1.03, 0);
      ctx.lineTo(rInner * 1.45, 0);
      ctx.moveTo(0, -rInner * 1.45);
      ctx.lineTo(0, -rInner * 1.03);
      ctx.moveTo(0, rInner * 1.03);
      ctx.lineTo(0, rInner * 1.45);
      ctx.stroke();
    } else if (portal.id === 2) {
      // Cyber Neon Arch (Hexagonal Tech Gate)
      const rInner = radius;
      if (fillBackdrop) {
        ctx.fillStyle = portal.bgInner;
        ctx.beginPath();
        ctx.rect(-radius * 2.4, -radius * 2.4, radius * 4.8, radius * 4.8);
        for (let i = 0; i <= 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const x = Math.cos(a) * rInner;
          const y = Math.sin(a) * rInner;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.fill('evenodd');
      }

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(1.4, radius * 0.018);
      drawRegularPolygon(ctx, 6, rInner, 0);
      ctx.stroke();

      ctx.strokeStyle = portal.secondary;
      ctx.lineWidth = Math.max(0.9, radius * 0.008);
      drawRegularPolygon(ctx, 6, rInner * 1.15, 0);
      ctx.stroke();

      // Cyber gate side light pillars
      ctx.fillStyle = strokeColor;
      const barH = rInner * 0.52;
      const barW = Math.max(1.5, rInner * 0.032);
      ctx.fillRect(-rInner * 1.24, -barH * 0.5, barW, barH);
      ctx.fillRect(rInner * 1.24 - barW, -barH * 0.5, barW, barH);

      // Perspective ceiling & floor ribs
      for (let i = -2; i <= 2; i++) {
        const x = i * rInner * 0.28;
        ctx.beginPath();
        ctx.moveTo(x, rInner * 0.92);
        ctx.lineTo(x * 1.45, rInner * 1.48);
        ctx.moveTo(x, -rInner * 0.92);
        ctx.lineTo(x * 1.45, -rInner * 1.48);
        ctx.strokeStyle = portal.primary;
        ctx.lineWidth = Math.max(0.8, radius * 0.006);
        ctx.stroke();
      }
    } else {
      // Crimson Rift Core (Rotated Diamond Aperture)
      const rInner = radius;
      const tilt = Math.PI / 4 + Math.sin(rotTime * 0.45) * 0.05;
      if (fillBackdrop) {
        ctx.fillStyle = portal.bgInner;
        ctx.beginPath();
        ctx.rect(-radius * 2.4, -radius * 2.4, radius * 4.8, radius * 4.8);
        for (let i = 0; i <= 4; i++) {
          const a = tilt + (i / 4) * Math.PI * 2;
          const x = Math.cos(a) * rInner * 1.14;
          const y = Math.sin(a) * rInner * 1.14;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.fill('evenodd');
      }

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(1.5, radius * 0.02);
      drawRegularPolygon(ctx, 4, rInner * 1.14, tilt);
      ctx.stroke();

      // Outer fractured chevron blades
      ctx.strokeStyle = portal.secondary;
      ctx.lineWidth = Math.max(1, radius * 0.009);
      drawRegularPolygon(ctx, 4, rInner * 1.32, tilt);
      ctx.stroke();

      for (let i = 0; i < 4; i++) {
        const a = tilt + (i / 4) * Math.PI * 2;
        const x1 = Math.cos(a) * rInner * 1.18;
        const y1 = Math.sin(a) * rInner * 1.18;
        const x2 = Math.cos(a) * rInner * 1.56;
        const y2 = Math.sin(a) * rInner * 1.56;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = Math.max(1.2, radius * 0.012);
        ctx.stroke();
      }
    }

    ctx.restore();
  };

  // Chromatic aberration edge ghost passes during high zoom velocity
  if (chromaOffset > 0.6) {
    drawFrameGeometry(-chromaOffset, 0, '#ff3b5c', 0.42, false);
    drawFrameGeometry(chromaOffset, 0, '#38bdf8', 0.42, false);
  }

  // Main sharp portal layer
  drawFrameGeometry(0, 0, portal.primary, 1, true);
}

export function PvMatchCutZoom() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [mode, setMode] = useState<ZoomModeId>('beat');
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState(1.0);
  const [hud, setHud] = useState<MatchHudState>({
    portalIndex: 0,
    focalMm: 35,
    velocity: 1.2,
    depthCycle: 0,
  });

  const inViewRef = useRef(true);
  const modeRef = useRef<ZoomModeId>(mode);
  const playingRef = useRef(isPlaying);
  const speedRef = useRef(speed);

  // Continuous depth phase: 1.0 unit = traversing one complete portal
  const depthRef = useRef(0.35);
  const manualTargetDepthRef = useRef(0.35);
  const isDraggingRef = useRef(false);
  const lastDragYRef = useRef(0);
  const beatClockRef = useRef(0);
  const rotClockRef = useRef(0);

  modeRef.current = mode;
  playingRef.current = isPlaying;
  speedRef.current = speed;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) inViewRef.current = entry.isIntersecting;
      },
      { threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 960;
    let height = 500;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(320, Math.round(rect.width));
      height = Math.max(260, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Pre-seeded radial speed line angles
    const streakAngles = Array.from({ length: 44 }, (_, i) => ({
      angle: (i / 44) * Math.PI * 2 + (i % 3) * 0.04,
      offset: (i * 0.37) % 1,
      weight: 0.6 + (i % 4) * 0.35,
    }));

    let rafId = 0;
    let lastTs = performance.now();
    let lastHudTs = 0;

    const render = (now: number) => {
      rafId = window.requestAnimationFrame(render);
      if (!inViewRef.current) {
        lastTs = now;
        return;
      }

      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;

      const curMode = modeRef.current;
      const spd = speedRef.current;
      let instVelocity = 0;

      if (curMode === 'manual') {
        const diff = manualTargetDepthRef.current - depthRef.current;
        const step = diff * Math.min(1, dt * 10);
        depthRef.current += step;
        instVelocity = step / Math.max(0.008, dt);
        rotClockRef.current += dt * 0.5;
      } else if (playingRef.current) {
        rotClockRef.current += dt * spd;
        if (curMode === 'steady') {
          instVelocity = 0.72 * spd;
          depthRef.current += instVelocity * dt;
        } else if (curMode === 'pullback') {
          instVelocity = -0.78 * spd;
          depthRef.current += instVelocity * dt;
        } else {
          // Beat Surge: musical 128 BPM punchy surge curves
          beatClockRef.current += dt * spd * 1.15;
          const phase = beatClockRef.current % 1;
          // Sharp punch at start of beat, smooth glide-settle tail
          const burst = Math.pow(Math.sin(phase * Math.PI), 4) * 2.55 + 0.24;
          instVelocity = burst * spd;
          depthRef.current += instVelocity * dt;
        }
      }

      const depth = depthRef.current;
      const baseIndex = Math.floor(depth);
      const frac = depth - baseIndex;
      const absVel = Math.abs(instVelocity);

      // Compute dynamic focal surge & chromatic shift
      const focalMm = Math.min(135, Math.max(24, 32 + absVel * 32));
      const chromaShift = Math.min(7.5, Math.max(0, (absVel - 0.65) * 3.2));

      // Clear stage with active deepest core tint
      const activePortalIdx = ((baseIndex % PORTALS.length) + PORTALS.length) % PORTALS.length;
      const nextPortalIdx = (activePortalIdx + 1) % PORTALS.length;
      const deepPortal = PORTALS[(activePortalIdx + 2) % PORTALS.length];

      ctx.save();
      ctx.fillStyle = deepPortal.bgOuter;
      ctx.fillRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const baseRadius = Math.min(width, height) * 0.34;

      // Subtle core luminescence at vanishing point
      const coreGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, baseRadius * 0.9);
      coreGrad.addColorStop(0, PORTALS[nextPortalIdx].glow);
      coreGrad.addColorStop(0.55, 'rgba(10, 14, 22, 0.2)');
      coreGrad.addColorStop(1, 'rgba(5, 7, 11, 0)');
      ctx.fillStyle = coreGrad;
      ctx.fillRect(0, 0, width, height);

      // Draw nested portals back-to-front (deepest k=+4 to closest k=-1)
      ctx.translate(cx, cy);
      // Slight subtle camera roll on beat surge
      const roll = Math.sin(depth * Math.PI * 0.5) * 0.035;
      ctx.rotate(roll);

      for (let k = 4; k >= -1; k--) {
        const portalIdx =
          (((baseIndex + k) % PORTALS.length) + PORTALS.length) % PORTALS.length;
        const portal = PORTALS[portalIdx];
        const depthDelta = frac - k; // increases as portal approaches camera
        const radius = baseRadius * Math.pow(SCALE_RATIO, depthDelta);

        // Smooth fade-in from vanishing core and fade-out past camera plane
        let layerAlpha = 1;
        if (radius < 22) {
          layerAlpha = Math.max(0, (radius - 4) / 18);
        } else if (radius > baseRadius * 2.55) {
          layerAlpha = Math.max(
            0,
            1 - (radius - baseRadius * 2.55) / (baseRadius * 1.4),
          );
        }

        drawPortalLayer(
          ctx,
          portal,
          radius,
          rotClockRef.current + (baseIndex + k) * 0.8,
          layerAlpha,
          chromaShift * (radius > baseRadius * 0.65 ? 1 : 0.35),
        );
      }

      // Radial speed-blur lines scaled by instantaneous velocity
      const speedIntensity = Math.min(1, absVel / 2.2);
      if (speedIntensity > 0.14) {
        const dirSign = instVelocity >= 0 ? 1 : -1;
        const maxR = Math.hypot(cx, cy) * 1.08;
        ctx.save();
        for (let i = 0; i < streakAngles.length; i++) {
          const s = streakAngles[i];
          const progress =
            (((depth * 1.45 * dirSign + s.offset) % 1) + 1) % 1;
          const rStart = baseRadius * 0.42 + progress * (maxR - baseRadius * 0.42);
          const len = (24 + speedIntensity * 135) * s.weight * (0.4 + progress * 0.8);
          const rEnd = Math.min(maxR, rStart + len);

          const x1 = Math.cos(s.angle) * rStart;
          const y1 = Math.sin(s.angle) * rStart;
          const x2 = Math.cos(s.angle) * rEnd;
          const y2 = Math.sin(s.angle) * rEnd;

          ctx.strokeStyle =
            i % 3 === 0
              ? PORTALS[activePortalIdx].primary
              : 'rgba(244, 245, 247, 0.68)';
          ctx.globalAlpha = speedIntensity * 0.36 * Math.sin(progress * Math.PI);
          ctx.lineWidth = 0.8 + speedIntensity * 1.3;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore();

      // Cinematic edge vignette
      const vig = ctx.createRadialGradient(
        cx,
        cy,
        baseRadius * 0.72,
        cx,
        cy,
        Math.max(width, height) * 0.72,
      );
      vig.addColorStop(0, 'rgba(0,0,0,0)');
      vig.addColorStop(1, 'rgba(4, 5, 9, 0.72)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);

      if (now - lastHudTs > 65) {
        lastHudTs = now;
        setHud({
          portalIndex: activePortalIdx,
          focalMm: Math.round(focalMm),
          velocity: Number(instVelocity.toFixed(2)),
          depthCycle: Number((((depth % 4) + 4) % 4).toFixed(2)),
        });
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'manual') {
      setMode('manual');
      manualTargetDepthRef.current = depthRef.current;
    }
    isDraggingRef.current = true;
    lastDragYRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    const dy = e.clientY - lastDragYRef.current;
    lastDragYRef.current = e.clientY;
    // Dragging downward pushes forward into portal; dragging upward pulls back
    manualTargetDepthRef.current += dy * 0.011;
  };

  const handlePointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const jumpToPortal = (idx: number) => {
    const baseCycle = Math.floor(depthRef.current / 4) * 4;
    const target = baseCycle + idx + 0.25;
    if (mode === 'manual') {
      manualTargetDepthRef.current = target;
    } else {
      depthRef.current = target;
      manualTargetDepthRef.current = target;
    }
  };

  const activePortal = PORTALS[hud.portalIndex] ?? PORTALS[0];

  return (
    <section
      ref={sectionRef}
      id="pvmatchcut"
      className="section-block pvmatch-section"
    >
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 86 / 90 · 运镜与空间 · INFINITE MATCH-CUT ZOOM
            </div>
            <h2 className="specimen-title">
              无限希区柯克深渊推镜与匹配剪辑{' '}
              <span className="serif-italic">Infinite Match-Cut</span>
            </h2>
          </div>
          <p className="specimen-desc">
            二次元游戏宣传 PV 标志性的无缝穿梭匹配剪辑：递归缩放穿越 4 重几何传送门，叠加动态焦距脉冲、速度线与高速边缘色散偏移，支持鼠标直接上下拖曳手动推拉。
          </p>
        </div>

        <div className="pvmatch-shell">
          {/* Top Mode Bar */}
          <div className="pvmatch-toolbar">
            <div className="pvmatch-modes" role="tablist" aria-label="推镜模式">
              {ZOOM_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === m.id}
                  className={`pvmatch-mode-btn ${mode === m.id ? 'active' : ''}`}
                  onClick={() => {
                    setMode(m.id);
                    if (m.id === 'manual') {
                      manualTargetDepthRef.current = depthRef.current;
                    } else {
                      setIsPlaying(true);
                    }
                  }}
                >
                  <span>{m.label}</span>
                  <span className="pvmatch-mode-en mono">{m.en}</span>
                </button>
              ))}
            </div>

            <div className="pvmatch-controls-right">
              <button
                type="button"
                className="pvmatch-icon-btn"
                onClick={() => setIsPlaying((p) => !p)}
                disabled={mode === 'manual'}
                title={isPlaying ? '暂停推镜' : '播放推镜'}
                aria-label={isPlaying ? '暂停推镜' : '播放推镜'}
              >
                {isPlaying ? <Pause size={15} /> : <Play size={15} />}
              </button>
              <button
                type="button"
                className="pvmatch-icon-btn"
                onClick={() => {
                  depthRef.current = 0.35;
                  manualTargetDepthRef.current = 0.35;
                  beatClockRef.current = 0;
                  setSpeed(1.0);
                  setMode('beat');
                  setIsPlaying(true);
                }}
                title="重置推镜周期"
                aria-label="重置推镜周期"
              >
                <RotateCcw size={15} />
              </button>
            </div>
          </div>

          {/* Canvas Viewport */}
          <div className="pvmatch-viewport">
            <canvas
              ref={canvasRef}
              className={`pvmatch-canvas ${mode === 'manual' ? 'is-scrub' : ''}`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />

            {/* Top-left Active Portal Tag */}
            <div
              className="pvmatch-portal-badge mono"
              style={{ borderColor: activePortal.primary }}
            >
              <span
                className="pvmatch-portal-dot"
                style={{
                  background: activePortal.primary,
                  boxShadow: `0 0 12px ${activePortal.primary}`,
                }}
              />
              <span>{activePortal.code}</span>
              <span className="pvmatch-portal-sep">/</span>
              <strong className="pvmatch-portal-cn">{activePortal.name}</strong>
              <span className="pvmatch-portal-en">{activePortal.en}</span>
            </div>

            {/* Drag hint */}
            <div className="pvmatch-drag-hint mono">
              <Compass size={12} />
              <span>
                {mode === 'manual'
                  ? '上下拖动画面以手动推拉景深'
                  : '在画面上拖动可即时切换手动推拉'}
              </span>
            </div>

            {/* Bottom Telemetry Bar */}
            <div className="pvmatch-hud mono">
              <div className="pvmatch-hud-item">
                <span className="pvmatch-hud-k">FOCAL LENGTH</span>
                <span className="pvmatch-hud-v">{hud.focalMm}mm</span>
              </div>
              <div className="pvmatch-hud-item">
                <span className="pvmatch-hud-k">ZOOM VELOCITY</span>
                <span className="pvmatch-hud-v">
                  {hud.velocity >= 0 ? '+' : ''}
                  {hud.velocity.toFixed(2)}×/s
                </span>
              </div>
              <div className="pvmatch-hud-item">
                <span className="pvmatch-hud-k">CYCLE DEPTH</span>
                <span className="pvmatch-hud-v">
                  {hud.depthCycle.toFixed(2)} / 4.00
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Deck: Portal Sequence Jump + Speed Slider */}
          <div className="pvmatch-deck">
            <div className="pvmatch-portal-steps">
              {PORTALS.map((p, idx) => (
                <button
                  key={p.id}
                  type="button"
                  className={`pvmatch-step-btn ${hud.portalIndex === idx ? 'active' : ''}`}
                  onClick={() => jumpToPortal(idx)}
                >
                  <span
                    className="pvmatch-step-dot"
                    style={{ background: p.primary }}
                  />
                  <span className="mono">0{idx + 1}</span>
                  <span>{p.name}</span>
                </button>
              ))}
            </div>

            <div className="pvmatch-speed-wrap">
              <label className="pvmatch-slider">
                <span className="pvmatch-slider-label">
                  <Gauge size={14} />
                  <span>推进速率</span>
                  <strong className="mono">{speed.toFixed(1)}×</strong>
                </span>
                <input
                  type="range"
                  min="0.2"
                  max="2.6"
                  step="0.1"
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                />
              </label>

              <div className="pvmatch-chroma-pill mono">
                <Zap size={13} />
                <span>RGB 色散脉冲已联动速率</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
