import { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Shuffle, Sparkles, Compass } from 'lucide-react';
import './RubiksCube3D.css';

type Axis = 'x' | 'y' | 'z';
type FaceKey = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Sticker {
  normal: Vec3;
  color: string;
}

interface Cubie {
  id: number;
  pos: Vec3; // integer coords in {-1, 0, 1}
  stickers: Sticker[];
}

interface MoveSpec {
  face: FaceKey;
  prime: boolean; // false = clockwise looking at face, true = counter-clockwise
  axis: Axis;
  layer: -1 | 1;
  dir: -1 | 1; // rotation sign around positive axis
  duration: number;
  record: boolean;
}

interface ActiveTurn {
  move: MoveSpec;
  elapsed: number;
}

interface RenderFace {
  depth: number;
  bodyPts: [number, number][];
  stickerPts: [number, number][] | null;
  stickerColor: string | null;
  shade: number;
  spec: number;
}

const FACE_DEFINITIONS: Record<
  FaceKey,
  { label: string; axis: Axis; layer: -1 | 1; cwDir: -1 | 1; accent: string }
> = {
  U: { label: '顶层 U', axis: 'y', layer: 1, cwDir: -1, accent: '#f4f5f7' },
  D: { label: '底层 D', axis: 'y', layer: -1, cwDir: 1, accent: '#f59e0b' },
  L: { label: '左侧 L', axis: 'x', layer: -1, cwDir: 1, accent: '#ff6b35' },
  R: { label: '右侧 R', axis: 'x', layer: 1, cwDir: -1, accent: '#ef4444' },
  F: { label: '前面 F', axis: 'z', layer: 1, cwDir: -1, accent: '#10b981' },
  B: { label: '背面 B', axis: 'z', layer: -1, cwDir: 1, accent: '#38bdf8' },
};

const FACE_ORDER: FaceKey[] = ['U', 'D', 'L', 'R', 'F', 'B'];

const STICKER_COLORS = {
  U: '#f4f5f7', // white
  D: '#f59e0b', // amber-yellow
  R: '#ef4444', // crimson-red
  L: '#ff5b37', // vermilion-orange
  F: '#10b981', // emerald-green
  B: '#38bdf8', // cyan-blue
};

function createSolvedCube(): Cubie[] {
  const cubies: Cubie[] = [];
  let id = 0;
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        const stickers: Sticker[] = [];
        if (y === 1) stickers.push({ normal: { x: 0, y: 1, z: 0 }, color: STICKER_COLORS.U });
        if (y === -1) stickers.push({ normal: { x: 0, y: -1, z: 0 }, color: STICKER_COLORS.D });
        if (x === 1) stickers.push({ normal: { x: 1, y: 0, z: 0 }, color: STICKER_COLORS.R });
        if (x === -1) stickers.push({ normal: { x: -1, y: 0, z: 0 }, color: STICKER_COLORS.L });
        if (z === 1) stickers.push({ normal: { x: 0, y: 0, z: 1 }, color: STICKER_COLORS.F });
        if (z === -1) stickers.push({ normal: { x: 0, y: 0, z: -1 }, color: STICKER_COLORS.B });
        cubies.push({ id: id++, pos: { x, y, z }, stickers });
      }
    }
  }
  return cubies;
}

function rotateVecByAxisAngle(v: Vec3, axis: Axis, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (axis === 'x') {
    return { x: v.x, y: v.y * c - v.z * s, z: v.y * s + v.z * c };
  }
  if (axis === 'y') {
    return { x: v.x * c + v.z * s, y: v.y, z: -v.x * s + v.z * c };
  }
  return { x: v.x * c - v.y * s, y: v.x * s + v.y * c, z: v.z };
}

function rotateInt90(v: Vec3, axis: Axis, dir: -1 | 1): Vec3 {
  // Exact 90-degree integer rotation so cubie state never drifts
  if (axis === 'x') {
    return dir === 1
      ? { x: v.x, y: -v.z, z: v.y }
      : { x: v.x, y: v.z, z: -v.y };
  }
  if (axis === 'y') {
    return dir === 1
      ? { x: v.z, y: v.y, z: -v.x }
      : { x: -v.z, y: v.y, z: v.x };
  }
  return dir === 1
    ? { x: -v.y, y: v.x, z: v.z }
    : { x: v.y, y: -v.x, z: v.z };
}

function applyLayerMove(cubies: Cubie[], axis: Axis, layer: -1 | 1, dir: -1 | 1): void {
  for (const cubie of cubies) {
    if (cubie.pos[axis] === layer) {
      cubie.pos = rotateInt90(cubie.pos, axis, dir);
      for (const s of cubie.stickers) {
        s.normal = rotateInt90(s.normal, axis, dir);
      }
    }
  }
}

function buildMoveSpec(face: FaceKey, prime: boolean, duration = 230, record = true): MoveSpec {
  const def = FACE_DEFINITIONS[face];
  const dir = (prime ? -def.cwDir : def.cwDir) as -1 | 1;
  return {
    face,
    prime,
    axis: def.axis,
    layer: def.layer,
    dir,
    duration,
    record,
  };
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function shadeColor(hex: string, shade: number, spec: number): string {
  const [r, g, b] = hexToRgb(hex);
  const rr = Math.min(255, Math.max(0, Math.round(r * shade + 255 * spec)));
  const gg = Math.min(255, Math.max(0, Math.round(g * shade + 255 * spec)));
  const bb = Math.min(255, Math.max(0, Math.round(b * shade + 255 * spec)));
  return `rgb(${rr}, ${gg}, ${bb})`;
}

// Local 6 faces of a unit cubie centered at origin
const LOCAL_FACES: { normal: Vec3; corners: Vec3[] }[] = [
  {
    normal: { x: 0, y: 0, z: 1 },
    corners: [
      { x: -1, y: -1, z: 1 },
      { x: 1, y: -1, z: 1 },
      { x: 1, y: 1, z: 1 },
      { x: -1, y: 1, z: 1 },
    ],
  },
  {
    normal: { x: 0, y: 0, z: -1 },
    corners: [
      { x: 1, y: -1, z: -1 },
      { x: -1, y: -1, z: -1 },
      { x: -1, y: 1, z: -1 },
      { x: 1, y: 1, z: -1 },
    ],
  },
  {
    normal: { x: 1, y: 0, z: 0 },
    corners: [
      { x: 1, y: -1, z: 1 },
      { x: 1, y: -1, z: -1 },
      { x: 1, y: 1, z: -1 },
      { x: 1, y: 1, z: 1 },
    ],
  },
  {
    normal: { x: -1, y: 0, z: 0 },
    corners: [
      { x: -1, y: -1, z: -1 },
      { x: -1, y: -1, z: 1 },
      { x: -1, y: 1, z: 1 },
      { x: -1, y: 1, z: -1 },
    ],
  },
  {
    normal: { x: 0, y: 1, z: 0 },
    corners: [
      { x: -1, y: 1, z: 1 },
      { x: 1, y: 1, z: 1 },
      { x: 1, y: 1, z: -1 },
      { x: -1, y: 1, z: -1 },
    ],
  },
  {
    normal: { x: 0, y: -1, z: 0 },
    corners: [
      { x: -1, y: -1, z: -1 },
      { x: 1, y: -1, z: -1 },
      { x: 1, y: -1, z: 1 },
      { x: -1, y: -1, z: 1 },
    ],
  },
];

function drawRoundedQuad(
  ctx: CanvasRenderingContext2D,
  pts: [number, number][],
  cornerRatio: number,
): void {
  const n = pts.length;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = pts[(i + n - 1) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const p1x = curr[0] + (prev[0] - curr[0]) * cornerRatio;
    const p1y = curr[1] + (prev[1] - curr[1]) * cornerRatio;
    const p2x = curr[0] + (next[0] - curr[0]) * cornerRatio;
    const p2y = curr[1] + (next[1] - curr[1]) * cornerRatio;
    if (i === 0) {
      ctx.moveTo(p1x, p1y);
    } else {
      ctx.lineTo(p1x, p1y);
    }
    ctx.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  ctx.closePath();
}

export function RubiksCube3D() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inViewRef = useRef(true);

  const cubiesRef = useRef<Cubie[]>(createSolvedCube());
  const queueRef = useRef<MoveSpec[]>([]);
  const activeTurnRef = useRef<ActiveTurn | null>(null);
  const historyRef = useRef<{ face: FaceKey; prime: boolean }[]>([]);

  const cameraRef = useRef({
    yaw: -0.62,
    pitch: 0.44,
    velYaw: 0,
    velPitch: 0,
    targetYaw: -0.62,
    targetPitch: 0.44,
    dragging: false,
    lastX: 0,
    lastY: 0,
    autoIdle: 0,
  });

  const [moveCount, setMoveCount] = useState(0);
  const [historyDisplay, setHistoryDisplay] = useState<string[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [statusLabel, setStatusLabel] = useState('已复原');
  const [cameraAngles, setCameraAngles] = useState({ yaw: -36, pitch: 25 });

  const syncHudState = useCallback(() => {
    const hist = historyRef.current;
    setMoveCount(hist.length);
    setHistoryDisplay(hist.slice(-10).map((m) => (m.prime ? `${m.face}'` : m.face)));
    if (queueRef.current.length > 0 || activeTurnRef.current) {
      setIsBusy(true);
    } else {
      setIsBusy(false);
      setStatusLabel(hist.length === 0 ? '已复原' : `已偏离 · 可逆序还原 (${hist.length} 步)`);
    }
  }, []);

  const enqueueMove = useCallback(
    (face: FaceKey, prime: boolean) => {
      if (statusLabel === '自动还原中...') return;
      queueRef.current.push(buildMoveSpec(face, prime, 210, true));
      setStatusLabel(`执行旋转 ${face}${prime ? "'" : ''}`);
      setIsBusy(true);
    },
    [statusLabel],
  );

  const handleScramble = useCallback(() => {
    if (queueRef.current.length > 0 || activeTurnRef.current) return;
    let lastFace: FaceKey | null = null;
    for (let i = 0; i < 12; i++) {
      const candidates = FACE_ORDER.filter((f) => f !== lastFace);
      const face = candidates[Math.floor(Math.random() * candidates.length)];
      const prime = Math.random() > 0.5;
      lastFace = face;
      queueRef.current.push(buildMoveSpec(face, prime, 115, true));
    }
    setStatusLabel('随机打乱中 (12 步)...');
    setIsBusy(true);
  }, []);

  const handleSolve = useCallback(() => {
    if (queueRef.current.length > 0 || activeTurnRef.current) return;
    if (historyRef.current.length === 0) {
      setStatusLabel('魔方已处于复原态');
      return;
    }
    const movesToUndo = [...historyRef.current].reverse();
    historyRef.current = [];
    for (const m of movesToUndo) {
      queueRef.current.push(buildMoveSpec(m.face, !m.prime, 130, false));
    }
    setStatusLabel('自动逆序还原中...');
    setIsBusy(true);
    setMoveCount(0);
    setHistoryDisplay([]);
  }, []);

  const handleResetView = useCallback(() => {
    const cam = cameraRef.current;
    cam.yaw = -0.62;
    cam.pitch = 0.44;
    cam.velYaw = 0;
    cam.velPitch = 0;
    setCameraAngles({ yaw: -36, pitch: 25 });
  }, []);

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

    let width = stage.clientWidth || 720;
    let height = stage.clientHeight || 500;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = Math.max(300, stage.clientWidth);
      height = Math.max(360, stage.clientHeight);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(stage);

    let rafId = 0;
    let lastTime = performance.now();
    let hudTick = 0;

    // Key light & rim light (normalized in camera/world view space)
    const lightDir = { x: -0.42, y: 0.68, z: 0.6 };
    const halfVec = { x: -0.23, y: 0.37, z: 0.9 };

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      const dt = Math.min(48, now - lastTime);
      lastTime = now;

      if (!inViewRef.current) return;

      // Advance active move or dequeue next
      if (!activeTurnRef.current && queueRef.current.length > 0) {
        const nextMove = queueRef.current.shift()!;
        activeTurnRef.current = { move: nextMove, elapsed: 0 };
      }

      let activeTurn = activeTurnRef.current;
      let turnAngle = 0;
      if (activeTurn) {
        activeTurn.elapsed += dt;
        const t = Math.min(1, activeTurn.elapsed / activeTurn.move.duration);
        turnAngle = easeOutCubic(t) * (Math.PI / 2) * activeTurn.move.dir;
        if (t >= 1) {
          applyLayerMove(
            cubiesRef.current,
            activeTurn.move.axis,
            activeTurn.move.layer,
            activeTurn.move.dir,
          );
          if (activeTurn.move.record) {
            const hist = historyRef.current;
            const prev = hist[hist.length - 1];
            // Compress immediate exact inverse move
            if (prev && prev.face === activeTurn.move.face && prev.prime !== activeTurn.move.prime) {
              hist.pop();
            } else {
              hist.push({ face: activeTurn.move.face, prime: activeTurn.move.prime });
            }
          }
          activeTurnRef.current = null;
          activeTurn = null;
          turnAngle = 0;
          syncHudState();
        }
      }

      // Camera inertia
      const cam = cameraRef.current;
      if (!cam.dragging) {
        cam.yaw += cam.velYaw;
        cam.pitch += cam.velPitch;
        cam.velYaw *= 0.92;
        cam.velPitch *= 0.92;
        if (Math.abs(cam.velYaw) < 0.0002 && Math.abs(cam.velPitch) < 0.0002) {
          cam.autoIdle += dt * 0.00022;
          cam.yaw += Math.sin(cam.autoIdle) * 0.0008;
        }
      }
      cam.pitch = Math.max(-1.25, Math.min(1.25, cam.pitch));

      hudTick += dt;
      if (hudTick > 140) {
        hudTick = 0;
        const yawDeg = Math.round((((cam.yaw * 180) / Math.PI) % 360 + 540) % 360 - 180);
        const pitchDeg = Math.round((cam.pitch * 180) / Math.PI);
        setCameraAngles((prev) =>
          prev.yaw === yawDeg && prev.pitch === pitchDeg ? prev : { yaw: yawDeg, pitch: pitchDeg },
        );
      }

      // Clear & background studio gradient
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.49;
      const baseScale = Math.min(width, height) * 0.235;
      const camDist = 7.4;

      // Subtle architectural radial studio glow
      const bgGlow = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(width, height) * 0.56);
      bgGlow.addColorStop(0, 'rgba(56, 189, 248, 0.08)');
      bgGlow.addColorStop(0.45, 'rgba(255, 91, 55, 0.035)');
      bgGlow.addColorStop(1, 'rgba(7, 8, 10, 0)');
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, 0, width, height);

      // Subtle floating contact shadow underneath cube
      const shadowY = cy + baseScale * 1.48;
      const shadowGrad = ctx.createRadialGradient(cx, shadowY, 4, cx, shadowY, baseScale * 1.25);
      shadowGrad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
      shadowGrad.addColorStop(0.6, 'rgba(0, 0, 0, 0.22)');
      shadowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.save();
      ctx.translate(cx, shadowY);
      ctx.scale(1, 0.24);
      ctx.beginPath();
      ctx.arc(0, 0, baseScale * 1.25, 0, Math.PI * 2);
      ctx.fillStyle = shadowGrad;
      ctx.fill();
      ctx.restore();

      const cosY = Math.cos(cam.yaw);
      const sinY = Math.sin(cam.yaw);
      const cosP = Math.cos(cam.pitch);
      const sinP = Math.sin(cam.pitch);

      const toCameraSpace = (v: Vec3): Vec3 => {
        // Rotate around Y (yaw) then X (pitch)
        const x1 = v.x * cosY + v.z * sinY;
        const z1 = -v.x * sinY + v.z * cosY;
        const y2 = v.y * cosP - z1 * sinP;
        const z2 = v.y * sinP + z1 * cosP;
        return { x: x1, y: y2, z: z2 };
      };

      const project = (v: Vec3): [number, number] => {
        const f = camDist / (camDist - v.z);
        return [cx + v.x * baseScale * f, cy - v.y * baseScale * f];
      };

      const half = 0.468; // matte obsidian cubie half-size (leaves crisp seams)
      const stickerInset = 0.82;
      const renderFaces: RenderFace[] = [];

      for (const cubie of cubiesRef.current) {
        const isTurning =
          activeTurn !== null && cubie.pos[activeTurn.move.axis] === activeTurn.move.layer;

        for (const face of LOCAL_FACES) {
          // Find matching sticker on this face
          let stickerColor: string | null = null;
          for (const st of cubie.stickers) {
            if (
              st.normal.x === face.normal.x &&
              st.normal.y === face.normal.y &&
              st.normal.z === face.normal.z
            ) {
              stickerColor = st.color;
              break;
            }
          }

          // Compute world normal
          let worldN = face.normal;
          if (isTurning && activeTurn) {
            worldN = rotateVecByAxisAngle(worldN, activeTurn.move.axis, turnAngle);
          }
          const camN = toCameraSpace(worldN);

          // Center of face in camera space for accurate perspective backface culling
          let faceCenter: Vec3 = {
            x: cubie.pos.x + face.normal.x * half,
            y: cubie.pos.y + face.normal.y * half,
            z: cubie.pos.z + face.normal.z * half,
          };
          if (isTurning && activeTurn) {
            faceCenter = rotateVecByAxisAngle(faceCenter, activeTurn.move.axis, turnAngle);
          }
          const camCenter = toCameraSpace(faceCenter);

          // View vector from face center to camera at (0, 0, camDist)
          const vx = -camCenter.x;
          const vy = -camCenter.y;
          const vz = camDist - camCenter.z;
          const dotView = camN.x * vx + camN.y * vy + camN.z * vz;
          if (dotView <= 0) continue;

          // Project 4 body corners
          const bodyPts: [number, number][] = [];
          let avgZ = 0;
          for (const corner of face.corners) {
            let p: Vec3 = {
              x: cubie.pos.x + corner.x * half,
              y: cubie.pos.y + corner.y * half,
              z: cubie.pos.z + corner.z * half,
            };
            if (isTurning && activeTurn) {
              p = rotateVecByAxisAngle(p, activeTurn.move.axis, turnAngle);
            }
            const cp = toCameraSpace(p);
            avgZ += cp.z;
            bodyPts.push(project(cp));
          }
          avgZ *= 0.25;

          // Optional sticker inset quad
          let stickerPts: [number, number][] | null = null;
          if (stickerColor) {
            stickerPts = [];
            for (const corner of face.corners) {
              const sx = face.normal.x !== 0 ? corner.x : corner.x * stickerInset;
              const sy = face.normal.y !== 0 ? corner.y : corner.y * stickerInset;
              const sz = face.normal.z !== 0 ? corner.z : corner.z * stickerInset;
              let sp: Vec3 = {
                x: cubie.pos.x + sx * half + face.normal.x * 0.008,
                y: cubie.pos.y + sy * half + face.normal.y * 0.008,
                z: cubie.pos.z + sz * half + face.normal.z * 0.008,
              };
              if (isTurning && activeTurn) {
                sp = rotateVecByAxisAngle(sp, activeTurn.move.axis, turnAngle);
              }
              stickerPts.push(project(toCameraSpace(sp)));
            }
          }

          // Lambertian + subtle specular
          const ndotl = Math.max(
            0,
            camN.x * lightDir.x + camN.y * lightDir.y + camN.z * lightDir.z,
          );
          const shade = 0.56 + ndotl * 0.48;
          const ndoth = Math.max(
            0,
            camN.x * halfVec.x + camN.y * halfVec.y + camN.z * halfVec.z,
          );
          const spec = Math.pow(ndoth, 28) * 0.26;

          renderFaces.push({
            depth: avgZ,
            bodyPts,
            stickerPts,
            stickerColor,
            shade,
            spec,
          });
        }
      }

      // Painter's algorithm: farthest first (smallest z -> largest z)
      renderFaces.sort((a, b) => a.depth - b.depth);

      for (const rf of renderFaces) {
        // Matte obsidian cubie face
        ctx.beginPath();
        ctx.moveTo(rf.bodyPts[0][0], rf.bodyPts[0][1]);
        ctx.lineTo(rf.bodyPts[1][0], rf.bodyPts[1][1]);
        ctx.lineTo(rf.bodyPts[2][0], rf.bodyPts[2][1]);
        ctx.lineTo(rf.bodyPts[3][0], rf.bodyPts[3][1]);
        ctx.closePath();

        const bodyLum = Math.round(14 + rf.shade * 18);
        ctx.fillStyle = `rgb(${bodyLum}, ${bodyLum + 2}, ${bodyLum + 5})`;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
        ctx.lineWidth = 0.85;
        ctx.stroke();

        // Crisp beveled colored sticker
        if (rf.stickerPts && rf.stickerColor) {
          drawRoundedQuad(ctx, rf.stickerPts, 0.16);
          ctx.fillStyle = shadeColor(rf.stickerColor, rf.shade, rf.spec);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [syncHudState]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cam = cameraRef.current;
    cam.dragging = true;
    cam.lastX = e.clientX;
    cam.lastY = e.clientY;
    cam.velYaw = 0;
    cam.velPitch = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cam = cameraRef.current;
    if (!cam.dragging) return;
    const dx = e.clientX - cam.lastX;
    const dy = e.clientY - cam.lastY;
    cam.lastX = e.clientX;
    cam.lastY = e.clientY;
    const sens = 0.0082;
    cam.yaw += dx * sens;
    cam.pitch += dy * sens;
    cam.velYaw = dx * sens * 0.45;
    cam.velPitch = dy * sens * 0.45;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    cameraRef.current.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <section ref={sectionRef} id="rubikscube" className="section-block rc3d-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 61 / 76 · 3D 空间 · INTERACTIVE 3D CUBE</div>
            <h2 className="specimen-title">
              可交互 3D 空间魔方实验室 <span className="serif-italic">Rubik&apos;s Cube 3D</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯数学 3×3×3 空间投影引擎，结合画家算法深度排序与整数矩阵零漂移层转，支持自由惯性拖拽、任意面正逆旋转与完整逆序还原队列。
          </p>
        </div>

        <div className="rc3d-shell">
          <div className="rc3d-stage" ref={stageRef}>
            <canvas
              ref={canvasRef}
              className="rc3d-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />

            <div className="rc3d-hud-top">
              <div className="rc3d-chip">
                <span className="rc3d-status-dot" data-busy={isBusy} />
                <span>{statusLabel}</span>
              </div>
              <div className="rc3d-chip mono">
                步数 <strong>{moveCount}</strong> · YAW {cameraAngles.yaw}° · PITCH {cameraAngles.pitch}°
              </div>
            </div>

            <div className="rc3d-hud-bottom">
              <div className="rc3d-hint">按住画布任意方向拖拽即可 3D 惯性旋转观察</div>
              {historyDisplay.length > 0 && (
                <div className="rc3d-seq mono" aria-label="最近旋转记录">
                  {historyDisplay.map((token, idx) => (
                    <span key={`${token}-${idx}`} className="rc3d-seq-tag">
                      {token}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rc3d-panel">
            <div className="rc3d-panel-block">
              <div className="rc3d-panel-title">
                <span>快捷操作</span>
                <span className="mono">MACRO QUEUE</span>
              </div>
              <div className="rc3d-actions">
                <button
                  type="button"
                  className="rc3d-action-btn rc3d-action-primary"
                  onClick={handleScramble}
                  disabled={isBusy}
                >
                  <Shuffle size={15} />
                  <span>随机打乱 (12步)</span>
                </button>
                <button
                  type="button"
                  className="rc3d-action-btn rc3d-action-accent"
                  onClick={handleSolve}
                  disabled={isBusy || moveCount === 0}
                >
                  <Sparkles size={15} />
                  <span>自动逆序还原</span>
                </button>
                <button type="button" className="rc3d-action-btn" onClick={handleResetView}>
                  <Compass size={15} />
                  <span>重置视角</span>
                </button>
              </div>
            </div>

            <div className="rc3d-panel-block">
              <div className="rc3d-panel-title">
                <span>六面层转控制</span>
                <span className="mono">CW / CCW (&apos;)</span>
              </div>
              <div className="rc3d-face-grid">
                {FACE_ORDER.map((face) => {
                  const def = FACE_DEFINITIONS[face];
                  return (
                    <div key={face} className="rc3d-face-row">
                      <span
                        className="rc3d-face-swatch"
                        style={{ backgroundColor: def.accent }}
                      />
                      <button
                        type="button"
                        className="rc3d-face-btn"
                        onClick={() => enqueueMove(face, false)}
                        title={`顺时针旋转 ${def.label}`}
                      >
                        {def.label}
                      </button>
                      <button
                        type="button"
                        className="rc3d-face-btn rc3d-face-prime mono"
                        onClick={() => enqueueMove(face, true)}
                        title={`逆时针旋转 ${def.label} (${face}')`}
                      >
                        <RotateCcw size={12} />
                        {face}&apos;
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
