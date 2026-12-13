import { useEffect, useRef, useState } from 'react';
import { Compass, Pause, Play, Rewind, FastForward } from 'lucide-react';
import './InfiniteCorridor3D.css';

type CorridorThemeId = 'obsidian' | 'gallery' | 'cyber';
type CruiseDir = 1 | -1;

interface ThemePalette {
  id: CorridorThemeId;
  name: string;
  tag: string;
  fogRgb: [number, number, number];
  bgTop: string;
  bgBottom: string;
  floorTop: string;
  floorBottom: string;
  archOuter: string;
  archInner: string;
  ledPrimary: string;
  ledSecondary: string;
  gridColor: string;
  frameOuter: string;
  frameMat: string;
  portalGlow: string;
  dustColor: string;
  isLight: boolean;
}

const THEMES: Record<CorridorThemeId, ThemePalette> = {
  obsidian: {
    id: 'obsidian',
    name: '黑曜石光廊',
    tag: 'OBSIDIAN',
    fogRgb: [8, 10, 14],
    bgTop: '#06070a',
    bgBottom: '#0d1017',
    floorTop: '#090b10',
    floorBottom: '#131822',
    archOuter: '#171c25',
    archInner: '#0e1118',
    ledPrimary: '#ff5b37',
    ledSecondary: '#38bdf8',
    gridColor: 'rgba(255, 255, 255, 0.08)',
    frameOuter: '#1c222e',
    frameMat: '#0e1117',
    portalGlow: 'rgba(255, 91, 55, 0.28)',
    dustColor: 'rgba(255, 224, 185, 0.72)',
    isLight: false,
  },
  gallery: {
    id: 'gallery',
    name: '极简白美术馆',
    tag: 'ALABASTER',
    fogRgb: [232, 228, 220],
    bgTop: '#dcd7ce',
    bgBottom: '#ece8e0',
    floorTop: '#cfc9be',
    floorBottom: '#e5e0d6',
    archOuter: '#f5f2eb',
    archInner: '#d8d2c6',
    ledPrimary: '#d97706',
    ledSecondary: '#1f242d',
    gridColor: 'rgba(24, 28, 36, 0.11)',
    frameOuter: '#1b1f26',
    frameMat: '#f8f6f1',
    portalGlow: 'rgba(245, 158, 11, 0.22)',
    dustColor: 'rgba(245, 158, 11, 0.45)',
    isLight: true,
  },
  cyber: {
    id: 'cyber',
    name: '赛博霓虹栅格',
    tag: 'CYBER GRID',
    fogRgb: [6, 11, 18],
    bgTop: '#04080f',
    bgBottom: '#081322',
    floorTop: '#050c17',
    floorBottom: '#0b1c30',
    archOuter: '#0e1e30',
    archInner: '#071220',
    ledPrimary: '#38bdf8',
    ledSecondary: '#ff5b37',
    gridColor: 'rgba(56, 189, 248, 0.24)',
    frameOuter: '#12283f',
    frameMat: '#06111e',
    portalGlow: 'rgba(56, 189, 248, 0.36)',
    dustColor: 'rgba(56, 189, 248, 0.85)',
    isLight: false,
  },
};

const THEME_ORDER: CorridorThemeId[] = ['obsidian', 'gallery', 'cyber'];

interface DustParticle {
  x: number;
  y: number;
  z: number;
  size: number;
  phase: number;
}

function createDust(count: number): DustParticle[] {
  const arr: DustParticle[] = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      x: (Math.random() - 0.5) * 5.2,
      y: (Math.random() - 0.5) * 3.1,
      z: Math.random() * 48 + 1,
      size: 0.7 + Math.random() * 1.6,
      phase: Math.random() * Math.PI * 2,
    });
  }
  return arr;
}

function mixWithFog(
  rgb: [number, number, number],
  fogRgb: [number, number, number],
  fogAmount: number,
  alpha = 1,
): string {
  const f = Math.max(0, Math.min(1, fogAmount));
  const r = Math.round(rgb[0] * (1 - f) + fogRgb[0] * f);
  const g = Math.round(rgb[1] * (1 - f) + fogRgb[1] * f);
  const b = Math.round(rgb[2] * (1 - f) + fogRgb[2] * f);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '');
  const n = parseInt(c, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function InfiniteCorridor3D() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inViewRef = useRef(true);

  const [themeId, setThemeId] = useState<CorridorThemeId>('obsidian');
  const [cruising, setCruising] = useState(true);
  const [direction, setDirection] = useState<CruiseDir>(1);
  const [speed, setSpeed] = useState(1.2);
  const [telemetry, setTelemetry] = useState({ distance: 0, lookYaw: 0, boost: false });

  const stateRef = useRef({
    themeId: 'obsidian' as CorridorThemeId,
    cruising: true,
    direction: 1 as CruiseDir,
    speed: 1.2,
    zPos: 0,
    targetLookX: 0,
    targetLookY: 0,
    lookX: 0,
    lookY: 0,
    holding: false,
    dust: createDust(72),
  });

  useEffect(() => {
    stateRef.current.themeId = themeId;
  }, [themeId]);

  useEffect(() => {
    stateRef.current.cruising = cruising;
  }, [cruising]);

  useEffect(() => {
    stateRef.current.direction = direction;
  }, [direction]);

  useEffect(() => {
    stateRef.current.speed = speed;
  }, [speed]);

  useEffect(() => {
    const sec = sectionRef.current;
    if (!sec) return;
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(sec);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = stage.clientWidth || 900;
    let height = stage.clientHeight || 520;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = Math.max(320, stage.clientWidth);
      height = Math.max(380, stage.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(stage);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTimer = 0;

    const CORRIDOR_W = 3.35;
    const FLOOR_Y = -1.68;
    const CEIL_Y = 2.02;
    const BAY_LEN = 4.2;
    const NUM_BAYS = 15;
    const MAX_DEPTH = BAY_LEN * NUM_BAYS;

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!inViewRef.current) return;

      const st = stateRef.current;
      const theme = THEMES[st.themeId];

      // Smooth pointer look-around
      st.lookX += (st.targetLookX - st.lookX) * Math.min(1, dt * 6.5);
      st.lookY += (st.targetLookY - st.lookY) * Math.min(1, dt * 6.5);

      // Advance along corridor
      const activeVel =
        (st.cruising ? st.speed * 3.8 * st.direction : 0) +
        (st.holding ? 6.2 * st.direction : 0);
      st.zPos += activeVel * dt;

      hudTimer += dt;
      if (hudTimer > 0.12) {
        hudTimer = 0;
        setTelemetry({
          distance: Math.abs(st.zPos),
          lookYaw: Math.round(st.lookX * 26),
          boost: st.holding,
        });
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const focal = Math.min(width, height) * 0.72;
      const camX = st.lookX * 0.65;
      const camY = 0.08 + st.lookY * 0.34 + Math.sin(st.zPos * 0.65) * 0.028;
      const vpX = width * 0.5 - st.lookX * width * 0.22;
      const vpY = height * 0.5 + st.lookY * height * 0.18;

      const project = (wx: number, wy: number, wz: number): [number, number] => {
        const z = Math.max(0.18, wz);
        const inv = focal / z;
        return [vpX + (wx - camX) * inv, vpY - (wy - camY) * inv];
      };

      // Background ceiling & floor gradient split at horizon vpY
      const topGrad = ctx.createLinearGradient(0, 0, 0, Math.max(10, vpY));
      topGrad.addColorStop(0, theme.bgTop);
      topGrad.addColorStop(1, theme.bgBottom);
      ctx.fillStyle = topGrad;
      ctx.fillRect(0, 0, width, Math.max(0, vpY));

      const floorGrad = ctx.createLinearGradient(0, vpY, 0, height);
      floorGrad.addColorStop(0, theme.floorTop);
      floorGrad.addColorStop(1, theme.floorBottom);
      ctx.fillStyle = floorGrad;
      ctx.fillRect(0, Math.max(0, vpY), width, Math.max(0, height - vpY));

      // Vanishing point luminous atmospheric portal
      const portalRadius = Math.min(width, height) * 0.38;
      const portalGrad = ctx.createRadialGradient(vpX, vpY, 4, vpX, vpY, portalRadius);
      portalGrad.addColorStop(0, theme.portalGlow);
      portalGrad.addColorStop(0.5, 'rgba(0,0,0,0)');
      ctx.fillStyle = portalGrad;
      ctx.fillRect(0, 0, width, height);

      // Perspective floor longitudinal rails
      const floorRailCount = 7;
      ctx.lineWidth = 1;
      for (let i = 0; i <= floorRailCount; i++) {
        const u = i / floorRailCount;
        const wx = -CORRIDOR_W + u * CORRIDOR_W * 2;
        const pNear = project(wx, FLOOR_Y, 0.4);
        const pFar = project(wx, FLOOR_Y, MAX_DEPTH);
        ctx.strokeStyle = theme.gridColor;
        ctx.beginPath();
        ctx.moveTo(pNear[0], pNear[1]);
        ctx.lineTo(pFar[0], pFar[1]);
        ctx.stroke();
      }

      // Compute visible bays back-to-front
      const baseBayIndex = Math.floor(st.zPos / BAY_LEN);
      const fracZ = st.zPos - baseBayIndex * BAY_LEN;

      const archOuterRgb = hexToRgb(theme.archOuter);
      const archInnerRgb = hexToRgb(theme.archInner);
      const ledPrimaryRgb = hexToRgb(theme.ledPrimary);
      const ledSecondaryRgb = hexToRgb(theme.ledSecondary);
      const frameOuterRgb = hexToRgb(theme.frameOuter);
      const frameMatRgb = hexToRgb(theme.frameMat);

      const drawQuad = (pts: [number, number][], fill: string, stroke?: string, lw = 1) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k][0], pts[k][1]);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.fill();
        if (stroke) {
          ctx.strokeStyle = stroke;
          ctx.lineWidth = lw;
          ctx.stroke();
        }
      };

      const drawWallArtwork = (
        side: -1 | 1,
        zStart: number,
        zEnd: number,
        bayId: number,
        fog: number,
        mirrored: boolean,
      ) => {
        const wallX = side * (CORRIDOR_W - 0.08);
        const yBot = mirrored ? FLOOR_Y - 1.38 : -0.68;
        const yTop = mirrored ? FLOOR_Y - 0.14 : 1.05;
        const alphaScale = mirrored ? 0.24 * (1 - fog) : 1;
        if (alphaScale < 0.02) return;

        // Helper mapping (u,v) in [0,1]x[0,1] on the frame plane into screen space
        const mapUV = (u: number, v: number): [number, number] => {
          const z = zStart + (zEnd - zStart) * u;
          const y = mirrored ? yTop + (yBot - yTop) * v : yBot + (yTop - yBot) * v;
          return project(wallX, y, z);
        };

        // Outer architectural frame
        const outerPts = [mapUV(0, 0), mapUV(1, 0), mapUV(1, 1), mapUV(0, 1)];
        drawQuad(
          outerPts,
          mixWithFog(frameOuterRgb, theme.fogRgb, fog, alphaScale),
          mixWithFog(
            bayId % 2 === 0 ? ledPrimaryRgb : ledSecondaryRgb,
            theme.fogRgb,
            fog,
            alphaScale * (theme.isLight ? 0.35 : 0.65),
          ),
          mirrored ? 0.7 : 1.2,
        );

        // Inner mat canvas
        const m = 0.08;
        const matPts = [mapUV(m, m), mapUV(1 - m, m), mapUV(1 - m, 1 - m), mapUV(m, 1 - m)];
        drawQuad(matPts, mixWithFog(frameMatRgb, theme.fogRgb, fog, alphaScale));

        // Deterministic procedural generative exhibition artwork inside the frame
        const artSeed = Math.abs(bayId * 7 + (side === 1 ? 3 : 1)) % 5;
        const accentA: [number, number, number] =
          artSeed % 2 === 0 ? [255, 91, 55] : [56, 189, 248];
        const accentB: [number, number, number] =
          artSeed % 3 === 0 ? [245, 158, 11] : [16, 185, 129];
        const neutralInk: [number, number, number] = theme.isLight
          ? [28, 32, 42]
          : [235, 240, 248];

        if (artSeed === 0) {
          // Vermilion/Cyan Architectural Monolith Blocks
          drawQuad(
            [mapUV(0.18, 0.18), mapUV(0.56, 0.18), mapUV(0.56, 0.82), mapUV(0.18, 0.82)],
            mixWithFog(accentA, theme.fogRgb, fog, alphaScale * 0.88),
          );
          drawQuad(
            [mapUV(0.46, 0.32), mapUV(0.84, 0.32), mapUV(0.84, 0.68), mapUV(0.46, 0.68)],
            mixWithFog(neutralInk, theme.fogRgb, fog, alphaScale * 0.78),
          );
        } else if (artSeed === 1) {
          // Swiss Kinetic Vertical Bars
          for (let b = 0; b < 5; b++) {
            const u0 = 0.16 + b * 0.14;
            const hTop = 0.36 + ((b * 17 + Math.abs(bayId)) % 5) * 0.11;
            drawQuad(
              [mapUV(u0, 0.16), mapUV(u0 + 0.08, 0.16), mapUV(u0 + 0.08, hTop), mapUV(u0, hTop)],
              mixWithFog(b === 2 ? accentA : neutralInk, theme.fogRgb, fog, alphaScale * 0.85),
            );
          }
        } else if (artSeed === 2) {
          // Concentric Perspective Diamond / Portal
          const layers = [
            { r: 0.32, c: accentB },
            { r: 0.21, c: frameMatRgb },
            { r: 0.12, c: accentA },
          ];
          for (const ly of layers) {
            const pts = [
              mapUV(0.5, 0.5 - ly.r),
              mapUV(0.5 + ly.r, 0.5),
              mapUV(0.5, 0.5 + ly.r),
              mapUV(0.5 - ly.r, 0.5),
            ];
            drawQuad(pts, mixWithFog(ly.c, theme.fogRgb, fog, alphaScale * 0.9));
          }
        } else if (artSeed === 3) {
          // Split Horizon Composition
          drawQuad(
            [mapUV(0.14, 0.48), mapUV(0.86, 0.48), mapUV(0.86, 0.85), mapUV(0.14, 0.85)],
            mixWithFog(accentB, theme.fogRgb, fog, alphaScale * 0.8),
          );
          drawQuad(
            [mapUV(0.24, 0.16), mapUV(0.76, 0.16), mapUV(0.76, 0.42), mapUV(0.24, 0.42)],
            mixWithFog(accentA, theme.fogRgb, fog, alphaScale * 0.85),
          );
        } else {
          // Diagonal Kinetic Ribbon
          drawQuad(
            [mapUV(0.14, 0.2), mapUV(0.45, 0.2), mapUV(0.86, 0.8), mapUV(0.55, 0.8)],
            mixWithFog(accentA, theme.fogRgb, fog, alphaScale * 0.86),
          );
          drawQuad(
            [mapUV(0.18, 0.72), mapUV(0.82, 0.72), mapUV(0.82, 0.8), mapUV(0.18, 0.8)],
            mixWithFog(neutralInk, theme.fogRgb, fog, alphaScale * 0.75),
          );
        }

        // Gallery museum spotlight wash above non-mirrored frames
        if (!mirrored && fog < 0.75) {
          const topMid = mapUV(0.5, 1.08);
          const spotR = Math.max(8, (focal / Math.max(1, (zStart + zEnd) * 0.5)) * 0.65);
          const spotGrad = ctx.createRadialGradient(topMid[0], topMid[1], 1, topMid[0], topMid[1], spotR);
          spotGrad.addColorStop(
            0,
            theme.isLight
              ? `rgba(245, 158, 11, ${(1 - fog) * 0.24})`
              : `rgba(255, 255, 255, ${(1 - fog) * 0.16})`,
          );
          spotGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
          ctx.fillStyle = spotGrad;
          ctx.fillRect(topMid[0] - spotR, topMid[1] - spotR * 0.5, spotR * 2, spotR * 1.5);
        }
      };

      for (let i = NUM_BAYS; i >= 0; i--) {
        const bayId = baseBayIndex + i;
        const zFront = i * BAY_LEN - fracZ;
        const zBack = zFront + BAY_LEN;
        if (zBack < 0.35) continue;

        const zMid = Math.max(0.4, (zFront + zBack) * 0.5);
        const fog = 1 - Math.exp(-zMid * 0.044);

        // Floor transverse seam line at zBack
        if (zBack > 0.4) {
          const fl = project(-CORRIDOR_W, FLOOR_Y, zBack);
          const fr = project(CORRIDOR_W, FLOOR_Y, zBack);
          ctx.strokeStyle = theme.gridColor;
          ctx.lineWidth = Math.max(0.6, (1 - fog) * 1.4);
          ctx.beginPath();
          ctx.moveTo(fl[0], fl[1]);
          ctx.lineTo(fr[0], fr[1]);
          ctx.stroke();
        }

        // Wall artworks mounted between zFront + 0.85 and zBack - 0.85
        const artZ0 = Math.max(0.32, zFront + 0.82);
        const artZ1 = zBack - 0.82;
        if (artZ1 > artZ0 + 0.15) {
          // Floor mirrored reflections first
          drawWallArtwork(-1, artZ0, artZ1, bayId, fog, true);
          drawWallArtwork(1, artZ0, artZ1, bayId, fog, true);
          // Real mounted art frames
          drawWallArtwork(-1, artZ0, artZ1, bayId, fog, false);
          drawWallArtwork(1, artZ0, artZ1, bayId, fog, false);
        }

        // Architectural luminous archway rib at zFront
        if (zFront > 0.32) {
          const archFog = 1 - Math.exp(-zFront * 0.046);
          const zRibBack = zFront + 0.26;
          const inset = 0.26;

          const oBL = project(-CORRIDOR_W, FLOOR_Y, zFront);
          const oTL = project(-CORRIDOR_W, CEIL_Y, zFront);
          const oTR = project(CORRIDOR_W, CEIL_Y, zFront);
          const oBR = project(CORRIDOR_W, FLOOR_Y, zFront);

          const iBL = project(-CORRIDOR_W + inset, FLOOR_Y, zFront);
          const iTL = project(-CORRIDOR_W + inset, CEIL_Y - inset, zFront);
          const iTR = project(CORRIDOR_W - inset, CEIL_Y - inset, zFront);
          const iBR = project(CORRIDOR_W - inset, FLOOR_Y, zFront);

          const bTL = project(-CORRIDOR_W + inset, CEIL_Y - inset, zRibBack);
          const bTR = project(CORRIDOR_W - inset, CEIL_Y - inset, zRibBack);
          const bBL = project(-CORRIDOR_W + inset, FLOOR_Y, zRibBack);
          const bBR = project(CORRIDOR_W - inset, FLOOR_Y, zRibBack);

          const outerFill = mixWithFog(archOuterRgb, theme.fogRgb, archFog, 0.94);
          const innerFill = mixWithFog(archInnerRgb, theme.fogRgb, archFog, 0.9);

          // Inner reveal depth strips
          drawQuad([iBL, iTL, bTL, bBL], innerFill);
          drawQuad([iBR, iTR, bTR, bBR], innerFill);
          drawQuad([iTL, iTR, bTR, bTL], innerFill);

          // Front archway beams (left pillar, right pillar, lintel)
          drawQuad([oBL, iBL, iTL, oTL], outerFill);
          drawQuad([oBR, iBR, iTR, oTR], outerFill);
          drawQuad([oTL, oTR, iTR, iTL], outerFill);

          // Luminous architectural LED arch trim
          const accentRgb = bayId % 2 === 0 ? ledPrimaryRgb : ledSecondaryRgb;
          const ledColor = mixWithFog(accentRgb, theme.fogRgb, archFog * 0.72, 1 - archFog * 0.78);
          ctx.save();
          ctx.strokeStyle = ledColor;
          ctx.lineWidth = Math.max(1.1, (1 - archFog) * (st.themeId === 'cyber' ? 3.2 : 2.3));
          ctx.beginPath();
          ctx.moveTo(iBL[0], iBL[1]);
          ctx.lineTo(iTL[0], iTL[1]);
          ctx.lineTo(iTR[0], iTR[1]);
          ctx.lineTo(iBR[0], iBR[1]);
          ctx.stroke();

          // Floor specular reflection of the archway LED
          const rTL = project(-CORRIDOR_W + inset, FLOOR_Y - (CEIL_Y - FLOOR_Y) * 0.42, zFront);
          const rTR = project(CORRIDOR_W - inset, FLOOR_Y - (CEIL_Y - FLOOR_Y) * 0.42, zFront);
          ctx.strokeStyle = mixWithFog(accentRgb, theme.fogRgb, archFog, (1 - archFog) * 0.24);
          ctx.lineWidth = Math.max(0.8, (1 - archFog) * 2.1);
          ctx.beginPath();
          ctx.moveTo(iBL[0], iBL[1]);
          ctx.lineTo(rTL[0], rTL[1]);
          ctx.moveTo(iBR[0], iBR[1]);
          ctx.lineTo(rTR[0], rTR[1]);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Floating 3D dust motes
      for (const p of st.dust) {
        p.z -= activeVel * dt * 0.9;
        if (p.z < 0.8) p.z += 48;
        if (p.z > 49) p.z -= 48;
        const driftY = p.y + Math.sin(now * 0.001 + p.phase) * 0.14;
        const pt = project(p.x, driftY, p.z);
        const fog = 1 - Math.exp(-p.z * 0.055);
        const radius = Math.max(0.6, (focal / p.z) * 0.012 * p.size);
        ctx.fillStyle = theme.dustColor;
        ctx.globalAlpha = Math.max(0, (1 - fog) * 0.72);
        ctx.beginPath();
        ctx.arc(pt[0], pt[1], radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    stateRef.current.targetLookX = Math.max(-1, Math.min(1, nx));
    stateRef.current.targetLookY = Math.max(-1, Math.min(1, ny));
  };

  const handlePointerLeave = () => {
    stateRef.current.targetLookX = 0;
    stateRef.current.targetLookY = 0;
    stateRef.current.holding = false;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    stateRef.current.holding = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    stateRef.current.holding = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const activeTheme = THEMES[themeId];

  return (
    <section ref={sectionRef} id="corridor3d" className="section-block ic3d-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 62 / 76 · 3D 空间 · 3D PERSPECTIVE GALLERY</div>
            <h2 className="specimen-title">
              3D 赛博无限画廊走廊漫游 <span className="serif-italic">Infinite Corridor</span>
            </h2>
          </div>
          <p className="specimen-desc">
            实时 3D 透视建筑画廊引擎，无缝循环生成发光门拱、双侧程序化悬浮展画、地面镜面反射与指数级空气雾效，移动指针自由环视，按住画布可瞬间加速穿梭。
          </p>
        </div>

        <div className="ic3d-shell">
          <div className={`ic3d-stage ${activeTheme.isLight ? 'ic3d-stage-light' : ''}`} ref={stageRef}>
            <canvas
              ref={canvasRef}
              className="ic3d-canvas"
              onPointerMove={handlePointerMove}
              onPointerLeave={handlePointerLeave}
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />

            <div className="ic3d-hud-top">
              <div className="ic3d-chip">
                <Compass size={13} />
                <span>{activeTheme.name}</span>
                <span className="mono ic3d-chip-sub">{activeTheme.tag}</span>
              </div>
              <div className="ic3d-chip mono">
                漫游深度 <strong>{telemetry.distance.toFixed(1)} m</strong> · 偏航 {telemetry.lookYaw}°
                {telemetry.boost && <span className="ic3d-boost-tag">加速穿梭</span>}
              </div>
            </div>

            <div className="ic3d-hud-bottom">
              <span className="ic3d-hint">移动指针自由张望 · 按住画布持续加速前进/倒退</span>
            </div>
          </div>

          <div className="ic3d-controls">
            <div className="ic3d-theme-pills" role="tablist" aria-label="走廊视觉主题">
              {THEME_ORDER.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={themeId === id}
                  className={`ic3d-pill ${themeId === id ? 'active' : ''}`}
                  onClick={() => setThemeId(id)}
                >
                  {THEMES[id].name}
                </button>
              ))}
            </div>

            <div className="ic3d-control-group">
              <button
                type="button"
                className={`ic3d-btn ${cruising ? 'active' : ''}`}
                onClick={() => setCruising((v) => !v)}
              >
                {cruising ? <Pause size={14} /> : <Play size={14} />}
                <span>{cruising ? '暂停巡航' : '开启巡航'}</span>
              </button>

              <button
                type="button"
                className="ic3d-btn"
                onClick={() => setDirection((d) => (d === 1 ? -1 : 1))}
              >
                {direction === 1 ? <FastForward size={14} /> : <Rewind size={14} />}
                <span>{direction === 1 ? '方向：前进' : '方向：倒退'}</span>
              </button>

              <label className="ic3d-slider-wrap">
                <span className="ic3d-slider-label">
                  漫游速度 <strong className="mono">{speed.toFixed(1)}x</strong>
                </span>
                <input
                  type="range"
                  min={0.2}
                  max={3.0}
                  step={0.1}
                  value={speed}
                  onChange={(e) => setSpeed(parseFloat(e.target.value))}
                  className="ic3d-slider"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
