import { useEffect, useRef, useState } from 'react';
import { Dna, Pause, Play, RotateCcw, Sparkles, Type } from 'lucide-react';
import './DNAHelix3D.css';

type BaseCode = 'A' | 'T' | 'C' | 'G';

interface BasePairDef {
  left: BaseCode;
  right: BaseCode;
  bonds: 2 | 3;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface BokehOrb {
  x: number;
  y: number;
  r: number;
  speedY: number;
  phase: number;
  color: string;
}

const BASE_COLORS: Record<BaseCode, { core: string; glow: string; dark: string }> = {
  A: { core: '#ff5b37', glow: 'rgba(255, 91, 55, 0.45)', dark: '#7c1d0d' },
  T: { core: '#f59e0b', glow: 'rgba(245, 158, 11, 0.45)', dark: '#78350f' },
  C: { core: '#38bdf8', glow: 'rgba(56, 189, 248, 0.45)', dark: '#0c4a6e' },
  G: { core: '#10b981', glow: 'rgba(16, 185, 129, 0.45)', dark: '#064e3b' },
};

const SEQUENCE: BasePairDef[] = [
  { left: 'A', right: 'T', bonds: 2 },
  { left: 'C', right: 'G', bonds: 3 },
  { left: 'G', right: 'C', bonds: 3 },
  { left: 'T', right: 'A', bonds: 2 },
  { left: 'A', right: 'T', bonds: 2 },
  { left: 'G', right: 'C', bonds: 3 },
  { left: 'C', right: 'G', bonds: 3 },
  { left: 'T', right: 'A', bonds: 2 },
  { left: 'C', right: 'G', bonds: 3 },
  { left: 'A', right: 'T', bonds: 2 },
  { left: 'T', right: 'A', bonds: 2 },
  { left: 'G', right: 'C', bonds: 3 },
  { left: 'A', right: 'T', bonds: 2 },
  { left: 'C', right: 'G', bonds: 3 },
  { left: 'T', right: 'A', bonds: 2 },
  { left: 'G', right: 'C', bonds: 3 },
  { left: 'G', right: 'C', bonds: 3 },
  { left: 'A', right: 'T', bonds: 2 },
  { left: 'C', right: 'G', bonds: 3 },
  { left: 'T', right: 'A', bonds: 2 },
  { left: 'A', right: 'T', bonds: 2 },
  { left: 'G', right: 'C', bonds: 3 },
  { left: 'C', right: 'G', bonds: 3 },
  { left: 'T', right: 'A', bonds: 2 },
];

function createBokeh(count: number): BokehOrb[] {
  const palette = [
    'rgba(56, 189, 248, 0.12)',
    'rgba(16, 185, 129, 0.11)',
    'rgba(255, 91, 55, 0.1)',
    'rgba(245, 158, 11, 0.09)',
  ];
  const arr: BokehOrb[] = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      x: Math.random(),
      y: Math.random(),
      r: 12 + Math.random() * 34,
      speedY: 0.008 + Math.random() * 0.015,
      phase: Math.random() * Math.PI * 2,
      color: palette[i % palette.length],
    });
  }
  return arr;
}

export function DNAHelix3D() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inViewRef = useRef(true);

  const [unzip, setUnzip] = useState(false);
  const [rotSpeed, setRotSpeed] = useState(1.0);
  const [twist, setTwist] = useState(0.42);
  const [showLabels, setShowLabels] = useState(true);
  const [playing, setPlaying] = useState(true);

  const stateRef = useRef({
    unzip: false,
    unzipProgress: 0,
    rotSpeed: 1.0,
    twist: 0.42,
    showLabels: true,
    playing: true,
    spinAngle: 0,
    tiltX: 0.14,
    tiltZ: -0.18,
    yawOffset: 0,
    velYaw: 0,
    velTilt: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    bokeh: createBokeh(22),
  });

  useEffect(() => {
    stateRef.current.unzip = unzip;
  }, [unzip]);

  useEffect(() => {
    stateRef.current.rotSpeed = rotSpeed;
  }, [rotSpeed]);

  useEffect(() => {
    stateRef.current.twist = twist;
  }, [twist]);

  useEffect(() => {
    stateRef.current.showLabels = showLabels;
  }, [showLabels]);

  useEffect(() => {
    stateRef.current.playing = playing;
  }, [playing]);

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

    let width = stage.clientWidth || 860;
    let height = stage.clientHeight || 520;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = Math.max(300, stage.clientWidth);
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

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!inViewRef.current) return;

      const st = stateRef.current;
      const targetUnzip = st.unzip ? 1 : 0;
      st.unzipProgress += (targetUnzip - st.unzipProgress) * Math.min(1, dt * 3.8);

      if (st.playing) {
        st.spinAngle += dt * 0.85 * st.rotSpeed;
      }

      if (!st.dragging) {
        st.yawOffset += st.velYaw;
        st.tiltX += st.velTilt;
        st.velYaw *= 0.92;
        st.velTilt *= 0.92;
      }
      st.tiltX = Math.max(-1.05, Math.min(1.05, st.tiltX));

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Laboratory dark gradient background
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        14,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.62,
      );
      bgGrad.addColorStop(0, '#0e1521');
      bgGrad.addColorStop(0.55, '#080b11');
      bgGrad.addColorStop(1, '#06070a');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Floating molecular bokeh background
      for (const orb of st.bokeh) {
        orb.y -= orb.speedY * dt;
        if (orb.y < -0.1) orb.y = 1.1;
        const ox = orb.x * width + Math.sin(now * 0.0005 + orb.phase) * 18;
        const oy = orb.y * height;
        const g = ctx.createRadialGradient(ox, oy, 1, ox, oy, orb.r);
        g.addColorStop(0, orb.color);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(ox, oy, orb.r, 0, Math.PI * 2);
        ctx.fill();
      }

      const cx = width * 0.5;
      const cy = height * 0.5;
      const camDist = 9.2;
      const focal = Math.min(width, height) * 1.15;

      const cosY = Math.cos(st.yawOffset);
      const sinY = Math.sin(st.yawOffset);
      const cosX = Math.cos(st.tiltX);
      const sinX = Math.sin(st.tiltX);
      const cosZ = Math.cos(st.tiltZ * (1 - st.unzipProgress * 0.72));
      const sinZ = Math.sin(st.tiltZ * (1 - st.unzipProgress * 0.72));

      const toCam = (v: Vec3): Vec3 => {
        // Gentle Z roll (uprights smoothly when unzipping so replication fork is clear)
        const rx = v.x * cosZ - v.y * sinZ;
        const ry = v.x * sinZ + v.y * cosZ;
        // Yaw around Y
        const x1 = rx * cosY + v.z * sinY;
        const z1 = -rx * sinY + v.z * cosY;
        // Pitch around X
        const y2 = ry * cosX - z1 * sinX;
        const z2 = ry * sinX + z1 * cosX;
        return { x: x1, y: y2, z: z2 };
      };

      const project = (cv: Vec3) => {
        const depthDist = Math.max(1.2, camDist - cv.z);
        const scale = focal / depthDist;
        return {
          sx: cx + cv.x * scale,
          sy: cy - cv.y * scale,
          scale,
          depthAlpha: Math.max(0.28, Math.min(1, (cv.z + 2.2) / 3.8)),
        };
      };

      const count = SEQUENCE.length;
      const totalH = 4.6;
      const stepY = totalH / (count - 1);
      const helixR = 0.88;
      const splitStartIdx = 11; // lower half (i >= 11) unzips into Y-shaped fork

      const strandAWorld: Vec3[] = [];
      const strandBWorld: Vec3[] = [];
      const splitFactors: number[] = [];

      for (let i = 0; i < count; i++) {
        const y = totalH * 0.5 - i * stepY;
        const forkRaw = i >= splitStartIdx ? (i - splitStartIdx + 1) / (count - splitStartIdx) : 0;
        const split = Math.pow(forkRaw, 1.15) * st.unzipProgress;
        splitFactors.push(split);

        // Gently unwind phase on separated replication arms
        const theta = st.spinAngle + i * st.twist * (1 - split * 0.55);
        const baseAx = Math.cos(theta) * helixR * (1 - split * 0.35);
        const baseAz = Math.sin(theta) * helixR * (1 - split * 0.45);
        const baseBx = Math.cos(theta + Math.PI) * helixR * (1 - split * 0.35);
        const baseBz = Math.sin(theta + Math.PI) * helixR * (1 - split * 0.45);

        // Diverge lower replication forks cleanly left & right
        const forkShift = split * 1.48;
        strandAWorld.push({ x: baseAx - forkShift, y, z: baseAz });
        strandBWorld.push({ x: baseBx + forkShift, y, z: baseBz });
      }

      const strandACam = strandAWorld.map(toCam);
      const strandBCam = strandBWorld.map(toCam);
      const strandAProj = strandACam.map(project);
      const strandBProj = strandBCam.map(project);

      interface DrawCmd {
        depth: number;
        draw: () => void;
      }

      const drawCmds: DrawCmd[] = [];

      const drawGlossySphere = (
        sx: number,
        sy: number,
        r: number,
        colorHex: string,
        darkHex: string,
        alpha: number,
        label?: string,
      ) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        const grad = ctx.createRadialGradient(sx - r * 0.32, sy - r * 0.32, r * 0.08, sx, sy, r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.28, colorHex);
        grad.addColorStop(0.85, darkHex);
        grad.addColorStop(1, '#05070c');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();

        if (label && r > 6.5) {
          ctx.font = `700 ${Math.round(Math.max(8, r * 0.92))}px "JetBrains Mono", monospace`;
          ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(label, sx, sy + 0.5);
        }
        ctx.restore();
      };

      // 1. Backbone sugar-phosphate connecting segments
      for (let i = 0; i < count - 1; i++) {
        const a0 = strandAProj[i];
        const a1 = strandAProj[i + 1];
        const depthA = (strandACam[i].z + strandACam[i + 1].z) * 0.5;

        drawCmds.push({
          depth: depthA - 0.02,
          draw: () => {
            const alpha = (a0.depthAlpha + a1.depthAlpha) * 0.45;
            ctx.strokeStyle = `rgba(226, 232, 240, ${alpha * 0.55})`;
            ctx.lineWidth = Math.max(1.8, ((a0.scale + a1.scale) * 0.5) * 0.044);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(a0.sx, a0.sy);
            ctx.lineTo(a1.sx, a1.sy);
            ctx.stroke();
          },
        });

        const b0 = strandBProj[i];
        const b1 = strandBProj[i + 1];
        const depthB = (strandBCam[i].z + strandBCam[i + 1].z) * 0.5;

        drawCmds.push({
          depth: depthB - 0.02,
          draw: () => {
            const alpha = (b0.depthAlpha + b1.depthAlpha) * 0.45;
            ctx.strokeStyle = `rgba(148, 163, 184, ${alpha * 0.55})`;
            ctx.lineWidth = Math.max(1.8, ((b0.scale + b1.scale) * 0.5) * 0.044);
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(b0.sx, b0.sy);
            ctx.lineTo(b1.sx, b1.sy);
            ctx.stroke();
          },
        });
      }

      // 2. Hydrogen-bond rungs & nucleotide spheres
      for (let i = 0; i < count; i++) {
        const pair = SEQUENCE[i];
        const split = splitFactors[i];
        const pA = strandAProj[i];
        const pB = strandBProj[i];
        const cA = strandACam[i];
        const cB = strandBCam[i];

        const leftPalette = BASE_COLORS[pair.left];
        const rightPalette = BASE_COLORS[pair.right];
        const avgDepth = (cA.z + cB.z) * 0.5;
        const avgAlpha = (pA.depthAlpha + pB.depthAlpha) * 0.5;

        if (split < 0.28) {
          // Intact base-pair rung with hydrogen bond dots
          const bondAlpha = avgAlpha * (1 - split / 0.28);
          drawCmds.push({
            depth: avgDepth - 0.01,
            draw: () => {
              const mx = (pA.sx + pB.sx) * 0.5;
              const my = (pA.sy + pB.sy) * 0.5;
              const lw = Math.max(1.6, ((pA.scale + pB.scale) * 0.5) * 0.032);

              ctx.save();
              ctx.globalAlpha = bondAlpha * 0.88;
              ctx.lineWidth = lw;
              ctx.lineCap = 'round';

              // Left base arm
              ctx.strokeStyle = leftPalette.core;
              ctx.beginPath();
              ctx.moveTo(pA.sx, pA.sy);
              ctx.lineTo(mx + (pA.sx - mx) * 0.14, my + (pA.sy - my) * 0.14);
              ctx.stroke();

              // Right base arm
              ctx.strokeStyle = rightPalette.core;
              ctx.beginPath();
              ctx.moveTo(pB.sx, pB.sy);
              ctx.lineTo(mx + (pB.sx - mx) * 0.14, my + (pB.sy - my) * 0.14);
              ctx.stroke();

              // Glowing hydrogen bond dots (2 for A-T, 3 for C-G)
              ctx.fillStyle = '#f8fafc';
              const dotR = Math.max(1.2, lw * 0.45);
              for (let b = 0; b < pair.bonds; b++) {
                const offset = (b - (pair.bonds - 1) * 0.5) * 0.08;
                const bx = mx + (pB.sx - pA.sx) * offset;
                const by = my + (pB.sy - pA.sy) * offset;
                ctx.beginPath();
                ctx.arc(bx, by, dotR, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            },
          });
        } else {
          // Unzipped exposed base stubs + nascent incoming daughter nucleotides!
          const stubFactor = Math.min(1, (split - 0.28) / 0.45);
          const dirX = pB.sx - pA.sx;
          const dirY = pB.sy - pA.sy;
          const dist = Math.hypot(dirX, dirY) || 1;
          const ux = dirX / dist;
          const uy = dirY / dist;
          const stubLen = Math.min(28, pA.scale * 0.34);

          drawCmds.push({
            depth: cA.z - 0.01,
            draw: () => {
              ctx.save();
              ctx.globalAlpha = pA.depthAlpha * 0.9;
              ctx.strokeStyle = leftPalette.core;
              ctx.lineWidth = Math.max(1.8, pA.scale * 0.032);
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(pA.sx, pA.sy);
              ctx.lineTo(pA.sx + ux * stubLen, pA.sy + uy * stubLen);
              ctx.stroke();

              // Incoming complementary base bead aligning to left arm
              const floatGap = 14 + Math.sin(now * 0.004 + i) * 4;
              const nx = pA.sx + ux * (stubLen + floatGap);
              const ny = pA.sy + uy * (stubLen + floatGap);
              ctx.globalAlpha = pA.depthAlpha * stubFactor * 0.68;
              ctx.fillStyle = rightPalette.core;
              ctx.beginPath();
              ctx.arc(nx, ny, Math.max(2.6, pA.scale * 0.048), 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            },
          });

          drawCmds.push({
            depth: cB.z - 0.01,
            draw: () => {
              ctx.save();
              ctx.globalAlpha = pB.depthAlpha * 0.9;
              ctx.strokeStyle = rightPalette.core;
              ctx.lineWidth = Math.max(1.8, pB.scale * 0.032);
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(pB.sx, pB.sy);
              ctx.lineTo(pB.sx - ux * stubLen, pB.sy - uy * stubLen);
              ctx.stroke();

              // Incoming complementary base bead aligning to right arm
              const floatGap = 14 + Math.cos(now * 0.004 + i) * 4;
              const nx = pB.sx - ux * (stubLen + floatGap);
              const ny = pB.sy - uy * (stubLen + floatGap);
              ctx.globalAlpha = pB.depthAlpha * stubFactor * 0.68;
              ctx.fillStyle = leftPalette.core;
              ctx.beginPath();
              ctx.arc(nx, ny, Math.max(2.6, pB.scale * 0.048), 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            },
          });
        }

        // Strand A nucleotide sphere
        drawCmds.push({
          depth: cA.z,
          draw: () => {
            const rad = Math.max(4.5, pA.scale * 0.115);
            drawGlossySphere(
              pA.sx,
              pA.sy,
              rad,
              leftPalette.core,
              leftPalette.dark,
              pA.depthAlpha,
              st.showLabels ? pair.left : undefined,
            );
          },
        });

        // Strand B nucleotide sphere
        drawCmds.push({
          depth: cB.z,
          draw: () => {
            const rad = Math.max(4.5, pB.scale * 0.115);
            drawGlossySphere(
              pB.sx,
              pB.sy,
              rad,
              rightPalette.core,
              rightPalette.dark,
              pB.depthAlpha,
              st.showLabels ? pair.right : undefined,
            );
          },
        });
      }

      // 3. Helicase enzyme energy ring at replication fork when unzipping
      if (st.unzipProgress > 0.04) {
        const forkY = totalH * 0.5 - (splitStartIdx - 0.5) * stepY;
        const forkCam = toCam({ x: 0, y: forkY, z: 0 });
        const forkProj = project(forkCam);
        drawCmds.push({
          depth: forkCam.z + 0.05,
          draw: () => {
            const ringR = Math.max(18, forkProj.scale * 0.62);
            const pulse = 1 + Math.sin(now * 0.006) * 0.08;
            const halo = ctx.createRadialGradient(
              forkProj.sx,
              forkProj.sy,
              ringR * 0.15,
              forkProj.sx,
              forkProj.sy,
              ringR * 1.8 * pulse,
            );
            halo.addColorStop(0, `rgba(56, 189, 248, ${0.42 * st.unzipProgress})`);
            halo.addColorStop(0.55, `rgba(245, 158, 11, ${0.18 * st.unzipProgress})`);
            halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(forkProj.sx, forkProj.sy, ringR * 1.8 * pulse, 0, Math.PI * 2);
            ctx.fill();

            ctx.save();
            ctx.strokeStyle = `rgba(56, 189, 248, ${0.75 * st.unzipProgress})`;
            ctx.lineWidth = 1.5;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.ellipse(forkProj.sx, forkProj.sy, ringR * 1.15, ringR * 0.36, 0, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          },
        });
      }

      // Depth sort farthest-to-nearest
      drawCmds.sort((a, b) => a.depth - b.depth);
      for (const cmd of drawCmds) {
        cmd.draw();
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    st.dragging = true;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.velYaw = 0;
    st.velTilt = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.yawOffset += dx * 0.0085;
    st.tiltX += dy * 0.0075;
    st.velYaw = dx * 0.0035;
    st.velTilt = dy * 0.003;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    stateRef.current.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleReset = () => {
    setUnzip(false);
    setRotSpeed(1.0);
    setTwist(0.42);
    setPlaying(true);
    stateRef.current.yawOffset = 0;
    stateRef.current.tiltX = 0.14;
    stateRef.current.velYaw = 0;
    stateRef.current.velTilt = 0;
  };

  return (
    <section ref={sectionRef} id="dnahelix3d" className="section-block dna3d-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 66 / 76 · 3D 空间 · 3D MOLECULAR HELIX</div>
            <h2 className="specimen-title">
              3D 双螺旋分子结构旋转台 <span className="serif-italic">DNA Helix 3D</span>
            </h2>
          </div>
          <p className="specimen-desc">
            真 3D 深度排序分子双螺旋模型，精准区分 A-T 双氢键（朱红/琥珀）与 C-G 三氢键（天青/翠绿）碱基对，支持自由拖拽旋转与实时解旋复制叉模拟。
          </p>
        </div>

        <div className="dna3d-shell">
          <div className="dna3d-stage" ref={stageRef}>
            <canvas
              ref={canvasRef}
              className="dna3d-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />

            <div className="dna3d-hud-top">
              <div className="dna3d-chip">
                <Dna size={13} />
                <span>{unzip ? '解旋复制叉激活 (HELICASE ACTIVE)' : 'B-DNA 右手双螺旋'}</span>
                <span className="mono dna3d-sub">24 BP</span>
              </div>

              <div className="dna3d-legend mono">
                <span className="dna3d-leg-item">
                  <i style={{ backgroundColor: '#ff5b37' }} />A
                  <i style={{ backgroundColor: '#f59e0b' }} />T · 2H
                </span>
                <span className="dna3d-leg-item">
                  <i style={{ backgroundColor: '#38bdf8' }} />C
                  <i style={{ backgroundColor: '#10b981' }} />G · 3H
                </span>
              </div>
            </div>

            <div className="dna3d-hud-bottom">
              <span className="dna3d-hint">按住画布拖拽可自由翻转 3D 螺旋姿态 · 点击「解旋复制动画」观察氢键断裂与复制叉展开</span>
            </div>
          </div>

          <div className="dna3d-controls">
            <div className="dna3d-primary-actions">
              <button
                type="button"
                className={`dna3d-unzip-btn ${unzip ? 'active' : ''}`}
                onClick={() => setUnzip((v) => !v)}
              >
                <Sparkles size={15} />
                <span>{unzip ? '停止解旋并合拢双链' : '解旋复制动画 (Unzip)'}</span>
              </button>

              <button
                type="button"
                className={`dna3d-btn ${showLabels ? 'active' : ''}`}
                onClick={() => setShowLabels((v) => !v)}
              >
                <Type size={14} />
                <span>碱基标签 (A/T/C/G)</span>
              </button>

              <button
                type="button"
                className={`dna3d-btn ${playing ? 'active' : ''}`}
                onClick={() => setPlaying((v) => !v)}
              >
                {playing ? <Pause size={14} /> : <Play size={14} />}
                <span>{playing ? '旋转中' : '已暂停'}</span>
              </button>

              <button type="button" className="dna3d-btn" onClick={handleReset}>
                <RotateCcw size={14} />
                <span>重置</span>
              </button>
            </div>

            <div className="dna3d-sliders">
              <label className="dna3d-slider-wrap">
                <span className="dna3d-slider-label">
                  旋转速度 <strong className="mono">{rotSpeed.toFixed(1)}x</strong>
                </span>
                <input
                  type="range"
                  min={0.1}
                  max={2.8}
                  step={0.1}
                  value={rotSpeed}
                  onChange={(e) => setRotSpeed(parseFloat(e.target.value))}
                  className="dna3d-slider"
                />
              </label>

              <label className="dna3d-slider-wrap">
                <span className="dna3d-slider-label">
                  螺旋扭转度 <strong className="mono">{Math.round((twist / 0.42) * 36)}°/bp</strong>
                </span>
                <input
                  type="range"
                  min={0.18}
                  max={0.78}
                  step={0.02}
                  value={twist}
                  onChange={(e) => setTwist(parseFloat(e.target.value))}
                  className="dna3d-slider"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
