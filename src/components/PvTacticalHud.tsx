import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import {
  Activity,
  Compass,
  Gauge,
  Orbit,
  Plus,
  Radio,
  Trash2,
  Zap,
} from 'lucide-react';
import './PvTacticalHud.css';

type HudSkinId = 'endfield' | 'nikke' | 'rhodes';

interface HudSkinConfig {
  id: HudSkinId;
  label: string;
  accentHex: string;
  accentRgb: [number, number, number];
  secondaryRgb: [number, number, number];
  bgTop: string;
  bgBottom: string;
  visorCode: string;
  serial: string;
  unitTag: string;
}

const HUD_SKINS: Record<HudSkinId, HudSkinConfig> = {
  endfield: {
    id: 'endfield',
    label: '工业警示橙黑',
    accentHex: '#ff7a18',
    accentRgb: [255, 122, 24],
    secondaryRgb: [255, 204, 72],
    bgTop: '#07080a',
    bgBottom: '#12100d',
    visorCode: 'PROTOCOL // ORBITAL-VISOR V4',
    serial: 'OP-88-GRID // 9042',
    unitTag: 'PROTOCOL-09',
  },
  nikke: {
    id: 'nikke',
    label: '战术冰青白',
    accentHex: '#38e8ff',
    accentRgb: [56, 232, 255],
    secondaryRgb: [236, 248, 255],
    bgTop: '#060a10',
    bgBottom: '#0b1622',
    visorCode: 'AEGIS // BALLISTIC OPTIC HUD',
    serial: 'TAC-88-CTR // 4710',
    unitTag: 'SQUAD-ALPHA',
  },
  rhodes: {
    id: 'rhodes',
    label: '机能冷调冰蓝',
    accentHex: '#64b5ff',
    accentRgb: [100, 181, 255],
    secondaryRgb: [212, 236, 255],
    bgTop: '#06090e',
    bgBottom: '#0c131d',
    visorCode: 'SECTOR-07 // TACTICAL OPTIC',
    serial: 'SEC-88-OPT // 3108',
    unitTag: 'OP-FIELD-04',
  },
};

interface LockTarget {
  id: number;
  code: string;
  xNorm: number;
  yNorm: number;
  distMeters: number;
  createdAt: number;
}

interface TelemetrySnapshot {
  headingDeg: number;
  pitchDeg: number;
  azText: string;
  elText: string;
  cardinal: string;
  wavePath: string;
  signalDb: string;
  thermalPct: number;
  energyPct: number;
}

const COMPASS_TICKS: Array<{ deg: number; label: string; cardinal: boolean }> =
  Array.from({ length: 49 }, (_, idx) => {
    const rawDeg = -180 + idx * 15;
    const norm = ((rawDeg % 360) + 360) % 360;
    let label = String(norm).padStart(3, '0');
    let cardinal = false;
    if (norm === 0) {
      label = 'N';
      cardinal = true;
    } else if (norm === 45) {
      label = 'NE';
      cardinal = true;
    } else if (norm === 90) {
      label = 'E';
      cardinal = true;
    } else if (norm === 135) {
      label = 'SE';
      cardinal = true;
    } else if (norm === 180) {
      label = 'S';
      cardinal = true;
    } else if (norm === 225) {
      label = 'SW';
      cardinal = true;
    } else if (norm === 270) {
      label = 'W';
      cardinal = true;
    } else if (norm === 315) {
      label = 'NW';
      cardinal = true;
    }
    return { deg: rawDeg, label, cardinal };
  });

const BARCODE_WIDTHS = [2, 1, 3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 1, 2, 1, 3, 2, 1, 2, 3, 1, 2];

function getCardinalLabel(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(norm / 45) % 8];
}

function buildWavePath(time: number, intensity: number): string {
  const pts: string[] = [];
  const count = 28;
  for (let i = 0; i <= count; i++) {
    const u = i / count;
    const x = u * 150;
    const env = Math.sin(u * Math.PI);
    const wave =
      Math.sin(u * 16 + time * 7.5) * 0.55 +
      Math.sin(u * 31 - time * 11.2) * 0.3 +
      Math.cos(u * 9 + time * 4.1) * 0.25;
    const y = 18 + wave * env * (7 + intensity * 8.5);
    pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
  }
  return pts.join(' ');
}

export function PvTacticalHud() {
  const sectionRef = useRef<HTMLElement>(null);
  const visorRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inViewRef = useRef(true);

  const [skinId, setSkinId] = useState<HudSkinId>('endfield');
  const [warningMode, setWarningMode] = useState(false);
  const [autoCruise, setAutoCruise] = useState(true);
  const [lockCount, setLockCount] = useState(2);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    headingDeg: 45,
    pitchDeg: 0,
    azText: '045.0°',
    elText: '+00.0°',
    cardinal: 'NE',
    wavePath: buildWavePath(0, 0.35),
    signalDb: '-42.4 dBm',
    thermalPct: 48,
    energyPct: 86,
  });

  const skin = HUD_SKINS[skinId];

  // Mutable animation refs for zero-jank 60fps canvas rendering
  const skinRef = useRef(skin);
  const warningRef = useRef(warningMode);
  const cruiseRef = useRef(autoCruise);

  const pointerInsideRef = useRef(false);
  const aimTargetRef = useRef({ x: 0.5, y: 0.5 });
  const reticleInnerRef = useRef({ x: 0.5, y: 0.5 });
  const reticleOuterRef = useRef({ x: 0.5, y: 0.5 });
  const lastInnerXRef = useRef(0.5);
  const recoilRef = useRef(0);
  const flashRef = useRef(0);
  const lastShotPosRef = useRef({ x: 0.5, y: 0.5 });

  const nextTargetIdRef = useRef(3);
  const targetsRef = useRef<LockTarget[]>([
    {
      id: 1,
      code: 'TGT-01',
      xNorm: 0.35,
      yNorm: 0.43,
      distMeters: 142.8,
      createdAt: -2000,
    },
    {
      id: 2,
      code: 'TGT-02',
      xNorm: 0.67,
      yNorm: 0.55,
      distMeters: 218.4,
      createdAt: -1500,
    },
  ]);

  useEffect(() => {
    skinRef.current = skin;
  }, [skin]);

  useEffect(() => {
    warningRef.current = warningMode;
  }, [warningMode]);

  useEffect(() => {
    cruiseRef.current = autoCruise;
  }, [autoCruise]);

  const spawnTargetAt = (xNorm: number, yNorm: number) => {
    const clampedX = Math.max(0.14, Math.min(0.86, xNorm));
    const clampedY = Math.max(0.18, Math.min(0.82, yNorm));
    const id = nextTargetIdRef.current++;
    const dist = 68 + Math.hypot(clampedX - 0.5, clampedY - 0.5) * 285 + ((id * 17) % 43);
    const nextTarget: LockTarget = {
      id,
      code: `TGT-${String(id).padStart(2, '0')}`,
      xNorm: clampedX,
      yNorm: clampedY,
      distMeters: Math.round(dist * 10) / 10,
      createdAt: performance.now(),
    };

    const existing = targetsRef.current;
    const updated = [...existing, nextTarget].slice(-5);
    targetsRef.current = updated;
    setLockCount(updated.length);

    // Trigger tactical firing recoil flash
    recoilRef.current = 1;
    flashRef.current = 1;
    lastShotPosRef.current = { x: clampedX, y: clampedY };
  };

  const handleSpawnRandomTarget = () => {
    const seed = nextTargetIdRef.current * 1.618;
    const rx = 0.25 + ((Math.sin(seed * 3.1) * 0.5 + 0.5) * 0.5);
    const ry = 0.26 + ((Math.cos(seed * 2.4) * 0.5 + 0.5) * 0.48);
    aimTargetRef.current = { x: rx, y: ry };
    spawnTargetAt(rx, ry);
  };

  const handleClearTargets = () => {
    targetsRef.current = [];
    setLockCount(0);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / Math.max(1, rect.width);
    const y = (e.clientY - rect.top) / Math.max(1, rect.height);
    pointerInsideRef.current = true;
    aimTargetRef.current = {
      x: Math.max(0.05, Math.min(0.95, x)),
      y: Math.max(0.08, Math.min(0.92, y)),
    };
  };

  const handlePointerLeave = () => {
    pointerInsideRef.current = false;
  };

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / Math.max(1, rect.width);
    const y = (e.clientY - rect.top) / Math.max(1, rect.height);
    aimTargetRef.current = {
      x: Math.max(0.08, Math.min(0.92, x)),
      y: Math.max(0.12, Math.min(0.88, y)),
    };
    spawnTargetAt(x, y);
  };

  // Main HiDPI Tactical HUD Canvas Engine
  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(section);

    let width = 960;
    let height = 540;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(320, rect.width);
      height = Math.max(240, rect.height);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let lastUiSync = 0;

    const draw = (now: number) => {
      rafId = window.requestAnimationFrame(draw);
      if (!inViewRef.current) {
        lastTs = now;
        return;
      }

      const dt = Math.max(0, Math.min(0.05, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      const curSkin = skinRef.current;
      const isWarn = warningRef.current;
      const [ar, ag, ab] = isWarn ? [255, 46, 76] : curSkin.accentRgb;
      const [sr, sg, sb] = isWarn ? [255, 198, 208] : curSkin.secondaryRgb;

      // Autonomous patrol scan when cruise is active & pointer isn't steering
      if (cruiseRef.current && !pointerInsideRef.current) {
        aimTargetRef.current.x = 0.5 + Math.sin(elapsed * 0.58) * 0.24 + Math.sin(elapsed * 0.23) * 0.06;
        aimTargetRef.current.y = 0.5 + Math.cos(elapsed * 0.44) * 0.14;
      }

      // Smooth spring-damped dual reticle tracking
      const innerLerp = 1 - Math.exp(-16 * dt);
      const outerLerp = 1 - Math.exp(-7.5 * dt);
      reticleInnerRef.current.x += (aimTargetRef.current.x - reticleInnerRef.current.x) * innerLerp;
      reticleInnerRef.current.y += (aimTargetRef.current.y - reticleInnerRef.current.y) * innerLerp;
      reticleOuterRef.current.x += (aimTargetRef.current.x - reticleOuterRef.current.x) * outerLerp;
      reticleOuterRef.current.y += (aimTargetRef.current.y - reticleOuterRef.current.y) * outerLerp;

      const vx = (reticleInnerRef.current.x - lastInnerXRef.current) / Math.max(dt, 0.008);
      lastInnerXRef.current = reticleInnerRef.current.x;

      recoilRef.current = Math.max(0, recoilRef.current - dt * 4.4);
      flashRef.current = Math.max(0, flashRef.current - dt * 5.2);

      const recoilKickPx = Math.sin(recoilRef.current * Math.PI) * 14;
      const rx = reticleInnerRef.current.x * width;
      const ry = reticleInnerRef.current.y * height - recoilKickPx;
      const ox = reticleOuterRef.current.x * width;
      const oy = reticleOuterRef.current.y * height - recoilKickPx * 0.6;

      // 1. Tactical dark visor backdrop
      const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
      bgGrad.addColorStop(0, isWarn ? '#140509' : curSkin.bgTop);
      bgGrad.addColorStop(1, isWarn ? '#1f070e' : curSkin.bgBottom);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle atmospheric tactical topographic grid
      const parallaxX = (reticleOuterRef.current.x - 0.5) * -54;
      const parallaxY = (reticleOuterRef.current.y - 0.5) * -36;
      const cell = 56;
      ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${isWarn ? 0.11 : 0.075})`;
      ctx.lineWidth = 1;
      const startX = ((parallaxX % cell) + cell) % cell;
      const startY = ((parallaxY % cell) + cell) % cell;
      for (let gx = startX; gx < width; gx += cell) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
        ctx.stroke();
      }
      for (let gy = startY; gy < height; gy += cell) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
        ctx.stroke();
      }

      // Crosshair grid intersections
      ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, 0.22)`;
      for (let gx = startX; gx < width; gx += cell * 2) {
        for (let gy = startY; gy < height; gy += cell * 2) {
          ctx.fillRect(gx - 1.5, gy - 0.5, 3, 1);
          ctx.fillRect(gx - 0.5, gy - 1.5, 1, 3);
        }
      }

      // Expanding tactical sonar / radar pulse wave
      const radarCycle = ((elapsed * 0.36) % 1 + 1) % 1;
      const radarRadius = Math.max(0.5, radarCycle * Math.hypot(width, height) * 0.52);
      ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(1 - radarCycle) * 0.18})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(width * 0.5 + parallaxX * 0.4, height * 0.5 + parallaxY * 0.4, radarRadius, 0, Math.PI * 2);
      ctx.stroke();

      // 2. Smooth Parallax Pitch-Ladder Artificial Horizon
      const cx = width * 0.5 + parallaxX * 0.65;
      const cy = height * 0.5 + parallaxY * 0.9;
      const bankRad = Math.max(-0.14, Math.min(0.14, -vx * 0.16));

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(bankRad);

      // Main artificial horizon bar with central gap
      ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, 0.46)`;
      ctx.lineWidth = 1.4;
      const horizonSpan = Math.min(width * 0.27, 230);
      const centerGap = 54;
      ctx.beginPath();
      ctx.moveTo(-horizonSpan, 0);
      ctx.lineTo(-centerGap, 0);
      ctx.moveTo(centerGap, 0);
      ctx.lineTo(horizonSpan, 0);
      ctx.stroke();

      // Pitch ladder rungs (+20, +10, -10, -20)
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, 0.56)`;
      const rungs = [-20, -10, 10, 20];
      for (let i = 0; i < rungs.length; i++) {
        const deg = rungs[i];
        const yOff = -deg * 3.8;
        const halfW = Math.abs(deg) === 10 ? 74 : 52;
        const innerG = 32;
        ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${deg > 0 ? 0.34 : 0.26})`;
        ctx.setLineDash(deg < 0 ? [4, 4] : []);
        ctx.beginPath();
        ctx.moveTo(-halfW, yOff);
        ctx.lineTo(-innerG, yOff);
        ctx.moveTo(-halfW, yOff);
        ctx.lineTo(-halfW, yOff + (deg > 0 ? 6 : -6));
        ctx.moveTo(innerG, yOff);
        ctx.lineTo(halfW, yOff);
        ctx.moveTo(halfW, yOff);
        ctx.lineTo(halfW, yOff + (deg > 0 ? 6 : -6));
        ctx.stroke();
        ctx.setLineDash([]);

        const label = deg > 0 ? `+${deg}` : `${deg}`;
        ctx.textAlign = 'right';
        ctx.fillText(label, -halfW - 6, yOff + 3);
        ctx.textAlign = 'left';
        ctx.fillText(label, halfW + 6, yOff + 3);
      }

      // Upper roll bank arc
      ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, 0.25)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 128, -Math.PI * 0.72, -Math.PI * 0.28);
      ctx.stroke();
      ctx.restore();

      // 3. Target Lock-On Boxes
      const targets = targetsRef.current;
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const tx = t.xNorm * width;
        const ty = t.yNorm * height;
        const ageSec = Math.max(0, (now - t.createdAt) / 1000);
        const snapT = Math.min(1, ageSec / 0.36);
        const easeSnap = 1 - Math.pow(1 - snapT, 3);
        const lockProg = Math.min(1, ageSec / 0.64);
        const isLocked = lockProg >= 1;

        const baseHalf = 28;
        const half = baseHalf + (1 - easeSnap) * 26;
        const bracketLen = 10;

        // Subtle connecting telemetry tether if reticle is near target
        const distToReticle = Math.hypot(rx - tx, ry - ty);
        if (distToReticle < 190) {
          ctx.save();
          ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${0.35 * (1 - distToReticle / 190)})`;
          ctx.setLineDash([3, 4]);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(tx, ty);
          ctx.stroke();
          ctx.restore();
        }

        // Expanding acquisition shock ring during spawn
        const safeAge = Math.max(0, ageSec);
        if (safeAge < 0.55) {
          const ringP = safeAge / 0.55;
          ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, ${(1 - ringP) * 0.7})`;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(tx, ty, Math.max(1, 14 + ringP * 48), 0, Math.PI * 2);
          ctx.stroke();
        }

        // Subtle filled glass backdrop inside lock box
        ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${isLocked ? 0.08 : 0.04})`;
        ctx.fillRect(tx - half, ty - half, half * 2, half * 2);

        // Corner L-brackets snapping tight
        ctx.strokeStyle = isLocked
          ? `rgba(${ar}, ${ag}, ${ab}, 0.96)`
          : `rgba(${sr}, ${sg}, ${sb}, 0.85)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        // Top-left
        ctx.moveTo(tx - half, ty - half + bracketLen);
        ctx.lineTo(tx - half, ty - half);
        ctx.lineTo(tx - half + bracketLen, ty - half);
        // Top-right
        ctx.moveTo(tx + half - bracketLen, ty - half);
        ctx.lineTo(tx + half, ty - half);
        ctx.lineTo(tx + half, ty - half + bracketLen);
        // Bottom-left
        ctx.moveTo(tx - half, ty + half - bracketLen);
        ctx.lineTo(tx - half, ty + half);
        ctx.lineTo(tx - half + bracketLen, ty + half);
        // Bottom-right
        ctx.moveTo(tx + half - bracketLen, ty + half);
        ctx.lineTo(tx + half, ty + half);
        ctx.lineTo(tx + half, ty + half - bracketLen);
        ctx.stroke();

        // Circular signal lock progress ring
        ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, 0.18)`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(tx, ty, 13, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, 0.95)`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(tx, ty, 13, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * lockProg);
        ctx.stroke();

        // Center diamond marker
        const dSize = isLocked ? 4.5 : 3;
        ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, ${isLocked ? 0.95 : 0.65})`;
        ctx.beginPath();
        ctx.moveTo(tx, ty - dSize);
        ctx.lineTo(tx + dSize, ty);
        ctx.lineTo(tx, ty + dSize);
        ctx.lineTo(tx - dSize, ty);
        ctx.closePath();
        ctx.fill();

        // Rangefinder & Target Status Readout
        ctx.font = '700 9.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, 0.96)`;
        ctx.fillText(
          `${t.code} // ${isLocked ? 'LOCKED' : `ACQ ${Math.round(lockProg * 100)}%`}`,
          tx + half + 7,
          ty - half + 8
        );
        ctx.font = '500 9.5px "JetBrains Mono", monospace';
        ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, 0.85)`;
        ctx.fillText(`DIST ${t.distMeters.toFixed(1)}m`, tx + half + 7, ty - half + 21);
      }

      // 4. Dynamic Multi-Ring Optical Reticle
      const recoilSpread = recoilRef.current * 14;

      // Outer lagging graduated ring
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(elapsed * 0.45);
      ctx.strokeStyle = `rgba(${ar}, ${ag}, ${ab}, 0.5)`;
      ctx.lineWidth = 1.4;
      const outerR = 46 + recoilSpread * 0.7;
      for (let seg = 0; seg < 4; seg++) {
        const a0 = seg * (Math.PI / 2) + 0.18;
        const a1 = (seg + 1) * (Math.PI / 2) - 0.18;
        ctx.beginPath();
        ctx.arc(0, 0, outerR, a0, a1);
        ctx.stroke();
      }
      ctx.restore();

      // Secondary counter-rotating dashed ring
      ctx.save();
      ctx.translate(ox, oy);
      ctx.rotate(-elapsed * 0.72);
      ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, 0.34)`;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 32 + recoilSpread * 0.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // Crisp inner optical crosshair & tick marks
      ctx.save();
      ctx.translate(rx, ry);
      const innerGap = 8 + recoilSpread * 0.55;
      const innerLen = 16;
      ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, 0.95)`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-innerGap - innerLen, 0);
      ctx.lineTo(-innerGap, 0);
      ctx.moveTo(innerGap, 0);
      ctx.lineTo(innerGap + innerLen, 0);
      ctx.moveTo(0, -innerGap - innerLen);
      ctx.lineTo(0, -innerGap);
      ctx.moveTo(0, innerGap);
      ctx.lineTo(0, innerGap + innerLen);
      ctx.stroke();

      // Glowing center dot
      ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, 1)`;
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Micro reticle telemetry
      const headingDeg = 45 + (reticleInnerRef.current.x - 0.5) * 110;
      const pitchDeg = (0.5 - reticleInnerRef.current.y) * 44;
      const normHead = ((headingDeg % 360) + 360) % 360;

      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = `rgba(${ar}, ${ag}, ${ab}, 0.9)`;
      ctx.textAlign = 'left';
      ctx.fillText(`AZ ${normHead.toFixed(1).padStart(5, '0')}°`, 54, -8);
      ctx.fillStyle = `rgba(${sr}, ${sg}, ${sb}, 0.78)`;
      ctx.fillText(
        `EL ${pitchDeg >= 0 ? '+' : ''}${pitchDeg.toFixed(1)}°`,
        54,
        6
      );
      ctx.restore();

      // 5. Tactical Firing Recoil Flash & Hit-Marker X
      if (flashRef.current > 0.01) {
        const f = flashRef.current;
        const sx = lastShotPosRef.current.x * width;
        const sy = lastShotPosRef.current.y * height;

        // Subtle visor optical bloom
        const flashGrad = ctx.createRadialGradient(sx, sy, 4, sx, sy, 220);
        flashGrad.addColorStop(0, `rgba(${ar}, ${ag}, ${ab}, ${f * 0.32})`);
        flashGrad.addColorStop(0.5, `rgba(${sr}, ${sg}, ${sb}, ${f * 0.08})`);
        flashGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = flashGrad;
        ctx.fillRect(0, 0, width, height);

        // Hit-marker X at reticle
        ctx.save();
        ctx.translate(rx, ry);
        ctx.strokeStyle = `rgba(${sr}, ${sg}, ${sb}, ${f})`;
        ctx.lineWidth = 2;
        const hm0 = 6;
        const hm1 = 15 + (1 - f) * 5;
        ctx.beginPath();
        ctx.moveTo(-hm1, -hm1);
        ctx.lineTo(-hm0, -hm0);
        ctx.moveTo(hm1, -hm1);
        ctx.lineTo(hm0, -hm0);
        ctx.moveTo(-hm1, hm1);
        ctx.lineTo(-hm0, hm0);
        ctx.moveTo(hm1, hm1);
        ctx.lineTo(hm0, hm0);
        ctx.stroke();
        ctx.restore();
      }

      // Sync React HUD telemetry cleanly (~15fps)
      if (now - lastUiSync > 65) {
        lastUiSync = now;
        const activityIntensity =
          (isWarn ? 0.92 : 0.3) + Math.min(0.6, Math.abs(vx) * 0.7) + recoilRef.current * 0.6;
        const lockBonus = targetsRef.current.length * 7;
        const thermal = Math.min(99, Math.round((isWarn ? 82 : 38) + lockBonus + Math.sin(elapsed * 2) * 3));
        const energy = Math.max(24, Math.round((isWarn ? 64 : 92) - targetsRef.current.length * 4));
        const dbVal = (-44 + Math.sin(elapsed * 3.1) * 2.4 + (isWarn ? 11.2 : 0)).toFixed(1);

        setTelemetry({
          headingDeg,
          pitchDeg,
          azText: `${normHead.toFixed(1).padStart(5, '0')}°`,
          elText: `${pitchDeg >= 0 ? '+' : ''}${pitchDeg.toFixed(1)}°`,
          cardinal: getCardinalLabel(normHead),
          wavePath: buildWavePath(elapsed, activityIntensity),
          signalDb: `${dbVal} dBm`,
          thermalPct: thermal,
          energyPct: energy,
        });
      }
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
    };
  }, []);

  // Compute compass tape horizontal offset so telemetry.headingDeg sits dead center
  const compassShiftPx = ((telemetry.headingDeg + 180) / 15) * 36 + 18;
  const displayDegInt = String(
    ((Math.round(telemetry.headingDeg) % 360) + 360) % 360
  ).padStart(3, '0');

  const energyFilled = Math.round(telemetry.energyPct / 10);
  const thermalFilled = Math.round(telemetry.thermalPct / 10);
  const shieldFilled = warningMode ? 4 : 9;

  return (
    <section
      ref={sectionRef}
      id="pvtacticalhud"
      className="section-block pvhud-section"
    >
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 88 / 90 · 前瞻直播与 UI · TACTICAL GAME HUD
            </div>
            <h2 className="specimen-title">
              战术瞄准镜与机能 HUD 叠加层{' '}
              <span className="serif-italic">Tactical Visor HUD</span>
            </h2>
          </div>
          <p className="specimen-desc">
            面向科幻二次元游戏 PV 与实机演示的 16:9 战术目镜 HUD：指针操控多环惯性光学准星、视差人工地平线与顶部罗盘刻度带，点击画面实时锁定目标并触发测距、锁环与后坐力闪光，支持警报过载态与自动巡航扫描。
          </p>
        </div>

        <div className="pvhud-shell">
          {/* Top Tactical Control Bar */}
          <div className="pvhud-controls-bar">
            <div className="pvhud-control-group">
              <div className="pvhud-skin-pills" role="tablist" aria-label="战术目镜皮肤">
                {(Object.values(HUD_SKINS) as HudSkinConfig[]).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={skinId === item.id}
                    className={`pvhud-skin-pill ${skinId === item.id ? 'active' : ''}`}
                    style={{ '--skin-accent': item.accentHex } as CSSProperties}
                    onClick={() => setSkinId(item.id)}
                  >
                    <span className="pvhud-skin-dot" />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pvhud-control-group">
              <button
                type="button"
                className="pvhud-btn"
                onClick={handleSpawnRandomTarget}
              >
                <Plus size={14} />
                <span>锁定新目标</span>
              </button>

              <button
                type="button"
                className="pvhud-btn"
                onClick={handleClearTargets}
              >
                <Trash2 size={14} />
                <span>清除锁定</span>
              </button>

              <button
                type="button"
                className={`pvhud-btn ${autoCruise ? 'cruise-on' : ''}`}
                onClick={() => setAutoCruise((v) => !v)}
              >
                <Orbit size={14} />
                <span>{autoCruise ? '自动巡航 · ON' : '自动扫描巡航'}</span>
              </button>

              <button
                type="button"
                className={`pvhud-btn ${warningMode ? 'warning-on' : ''}`}
                onClick={() => setWarningMode((v) => !v)}
              >
                <Zap size={14} />
                <span>
                  {warningMode ? '警报过载态 · ACTIVE' : '警报过载态 (WARNING)'}
                </span>
              </button>
            </div>
          </div>

          {/* 16:9 Interactive Tactical Visor Viewport */}
          <div
            ref={visorRef}
            className="pvhud-visor"
            data-skin={skinId}
            data-warning={warningMode ? 'true' : 'false'}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onPointerDown={handlePointerDown}
            role="application"
            aria-label="战术瞄准镜交互视口，移动鼠标控制准星，点击画面锁定目标"
          >
            <canvas ref={canvasRef} className="pvhud-canvas" />
            <div className="pvhud-visor-vignette" />

            {/* Visor Corner Brackets */}
            <span className="pvhud-corner tl" aria-hidden="true" />
            <span className="pvhud-corner tr" aria-hidden="true" />
            <span className="pvhud-corner bl" aria-hidden="true" />
            <span className="pvhud-corner br" aria-hidden="true" />

            {/* WARNING MODE Hazard Strips & Banner */}
            {warningMode && (
              <>
                <div className="pvhud-hazard-strip top" aria-hidden="true" />
                <div className="pvhud-hazard-strip bottom" aria-hidden="true" />
                <div className="pvhud-warning-banner" role="alert">
                  <div className="pvhud-warning-main">
                    WARNING // HIGH ENERGY SIGNATURE
                  </div>
                  <div className="pvhud-warning-sub">
                    高能反应过载警报 · 建议立即启动防御协议
                  </div>
                </div>
              </>
            )}

            {/* Top Sliding Compass Degree Tape */}
            <div className="pvhud-compass-wrap" aria-hidden="true">
              <div className="pvhud-compass-tape-shell">
                <div
                  className="pvhud-compass-track"
                  style={{
                    transform: `translate3d(-${compassShiftPx.toFixed(1)}px, 0, 0)`,
                  }}
                >
                  {COMPASS_TICKS.map((tick) => (
                    <div
                      key={tick.deg}
                      className={`pvhud-compass-tick ${tick.cardinal ? 'cardinal' : ''}`}
                    >
                      <span>{tick.label}</span>
                      <span className="pvhud-compass-line" />
                    </div>
                  ))}
                </div>
                <span className="pvhud-compass-carrot" />
              </div>

              <div className="pvhud-heading-pill">
                HDG {displayDegInt}° {telemetry.cardinal}
              </div>
            </div>

            {/* Left Telemetry Column */}
            <div className="pvhud-side-col left" aria-hidden="true">
              <div className="pvhud-module">
                <div className="pvhud-mod-head">
                  <span>SIGNAL WAVE</span>
                  <span className="pvhud-mod-val">{telemetry.signalDb}</span>
                </div>
                <svg
                  className="pvhud-wave-svg"
                  viewBox="0 0 150 36"
                  preserveAspectRatio="none"
                >
                  <line
                    x1="0"
                    y1="18"
                    x2="150"
                    y2="18"
                    stroke="rgba(255,255,255,0.12)"
                    strokeDasharray="3 3"
                  />
                  <polyline
                    points={telemetry.wavePath}
                    fill="none"
                    stroke="var(--pvhud-accent)"
                    strokeWidth="1.6"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              <div className="pvhud-module">
                <div className="pvhud-mod-head">
                  <span>OPTICAL TELEMETRY</span>
                  <span className="pvhud-mod-val">2.4×</span>
                </div>
                <div className="pvhud-coord-grid">
                  <div className="pvhud-coord-item">
                    <span className="pvhud-coord-key">AZM</span>
                    <span>{telemetry.azText}</span>
                  </div>
                  <div className="pvhud-coord-item">
                    <span className="pvhud-coord-key">ELV</span>
                    <span>{telemetry.elText}</span>
                  </div>
                  <div className="pvhud-coord-item">
                    <span className="pvhud-coord-key">SEC</span>
                    <span>{skin.unitTag}</span>
                  </div>
                  <div className="pvhud-coord-item">
                    <span className="pvhud-coord-key">SYS</span>
                    <span>{warningMode ? 'OVLD' : 'NOM'}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Telemetry Column */}
            <div className="pvhud-side-col right" aria-hidden="true">
              <div className="pvhud-module">
                <div className="pvhud-mod-head">
                  <span>ARMOR / CORE</span>
                  <span className="pvhud-mod-val">LOCKS 0{lockCount}/05</span>
                </div>

                <div className="pvhud-bar-group">
                  <div className="pvhud-bar-row">
                    <div className="pvhud-bar-label">
                      <span>SHIELD</span>
                      <span>{shieldFilled * 10}%</span>
                    </div>
                    <div className="pvhud-seg-track">
                      {Array.from({ length: 10 }, (_, idx) => (
                        <span
                          key={`sh-${idx}`}
                          className={`pvhud-seg ${idx < shieldFilled ? 'filled' : ''}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="pvhud-bar-row">
                    <div className="pvhud-bar-label">
                      <span>ENERGY</span>
                      <span>{telemetry.energyPct}%</span>
                    </div>
                    <div className="pvhud-seg-track">
                      {Array.from({ length: 10 }, (_, idx) => (
                        <span
                          key={`en-${idx}`}
                          className={`pvhud-seg ${idx < energyFilled ? 'filled' : ''}`}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="pvhud-bar-row">
                    <div className="pvhud-bar-label">
                      <span>THERMAL</span>
                      <span>{telemetry.thermalPct}%</span>
                    </div>
                    <div className="pvhud-seg-track">
                      {Array.from({ length: 10 }, (_, idx) => (
                        <span
                          key={`th-${idx}`}
                          className={`pvhud-seg ${idx < thermalFilled ? 'filled' : ''}`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pvhud-module">
                <div className="pvhud-barcode-box">
                  <div className="pvhud-barcode-bars">
                    {BARCODE_WIDTHS.map((w, idx) => (
                      <span key={idx} style={{ flex: w }} />
                    ))}
                  </div>
                  <div className="pvhud-barcode-serial">{skin.serial}</div>
                </div>
              </div>
            </div>

            {/* Bottom Visor Footer Hints */}
            <div className="pvhud-visor-footer" aria-hidden="true">
              <span className="pvhud-footer-chip">{skin.visorCode}</span>
              <span className="pvhud-footer-chip">
                移动鼠标操控准星与地平线 · 点击任意位置锁定目标
              </span>
            </div>
          </div>

          {/* External Tactical Telemetry Strip */}
          <div className="pvhud-telemetry-strip">
            <div className="pvhud-strip-items">
              <span>
                <Compass size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                方位角:{' '}
                <strong className="pvhud-strip-val">
                  {telemetry.azText} {telemetry.cardinal}
                </strong>
              </span>
              <span>
                <Gauge size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                俯仰角: <strong className="pvhud-strip-val">{telemetry.elText}</strong>
              </span>
              <span>
                <Activity size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
                锁定目标: <strong className="pvhud-strip-val">{lockCount} / 5</strong>
              </span>
            </div>
            <span>
              <Radio size={13} style={{ verticalAlign: '-2px', marginRight: 5 }} />
              状态:{' '}
              <strong className="pvhud-strip-val">
                {warningMode
                  ? '高能过载警报'
                  : autoCruise
                    ? '自动巡航扫描'
                    : '手动战术瞄准'}
              </strong>
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
