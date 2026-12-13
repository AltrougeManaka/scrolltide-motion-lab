import { useEffect, useRef, useState } from 'react';
import { Orbit, Pause, Play, Plus, Minus, RotateCcw, Eye } from 'lucide-react';
import './SolarSystem3D.css';

type BodyId =
  | 'sun'
  | 'mercury'
  | 'venus'
  | 'earth'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune';

interface CelestialBody {
  id: BodyId;
  name: string;
  en: string;
  orbitA: number; // semi-major axis in scene units
  ecc: number; // eccentricity
  inclination: number; // radians
  speed: number; // rad/sec at 1x
  radius: number; // visual radius in scene units
  color: string;
  secondaryColor: string;
  initialAngle: number;
  hasRing?: boolean;
  hasMoon?: boolean;
  telemetry: {
    distanceAu: string;
    period: string;
    radiusKm: string;
    temp: string;
    note: string;
  };
}

const BODIES: CelestialBody[] = [
  {
    id: 'sun',
    name: '太阳',
    en: 'SUN · G2V STAR',
    orbitA: 0,
    ecc: 0,
    inclination: 0,
    speed: 0,
    radius: 0.72,
    color: '#ffb703',
    secondaryColor: '#ff5b37',
    initialAngle: 0,
    telemetry: {
      distanceAu: '0.00 AU',
      period: '银河公转 2.3 亿年',
      radiusKm: '696,340 km',
      temp: '5,778 K (光球层)',
      note: '占太阳系总质量 99.86%，驱动八大行星轨道引力场。',
    },
  },
  {
    id: 'mercury',
    name: '水星',
    en: 'MERCURY',
    orbitA: 1.55,
    ecc: 0.14,
    inclination: 0.12,
    speed: 1.55,
    radius: 0.13,
    color: '#a8a29e',
    secondaryColor: '#57534e',
    initialAngle: 0.6,
    telemetry: {
      distanceAu: '0.39 AU',
      period: '87.97 地球日',
      radiusKm: '2,439.7 km',
      temp: '-180°C ~ 430°C',
      note: '轨道偏心率最大的岩质行星，昼夜温差超过 600°C。',
    },
  },
  {
    id: 'venus',
    name: '金星',
    en: 'VENUS',
    orbitA: 2.25,
    ecc: 0.02,
    inclination: 0.06,
    speed: 1.12,
    radius: 0.19,
    color: '#f59e0b',
    secondaryColor: '#b45309',
    initialAngle: 2.1,
    telemetry: {
      distanceAu: '0.72 AU',
      period: '224.70 地球日',
      radiusKm: '6,051.8 km',
      temp: '464°C',
      note: '浓密二氧化碳大气引发强烈温室效应，太阳系最热行星。',
    },
  },
  {
    id: 'earth',
    name: '地球',
    en: 'EARTH',
    orbitA: 3.05,
    ecc: 0.02,
    inclination: 0.0,
    speed: 0.84,
    radius: 0.21,
    color: '#38bdf8',
    secondaryColor: '#10b981',
    initialAngle: 4.0,
    hasMoon: true,
    telemetry: {
      distanceAu: '1.00 AU',
      period: '365.25 地球日',
      radiusKm: '6,371.0 km',
      temp: '15°C (均值)',
      note: '液态水海洋与强磁层守护着已知唯一的生命圈与月球系统。',
    },
  },
  {
    id: 'mars',
    name: '火星',
    en: 'MARS',
    orbitA: 3.9,
    ecc: 0.09,
    inclination: 0.04,
    speed: 0.64,
    radius: 0.16,
    color: '#ff5b37',
    secondaryColor: '#991b1b',
    initialAngle: 5.3,
    telemetry: {
      distanceAu: '1.52 AU',
      period: '686.98 地球日',
      radiusKm: '3,389.5 km',
      temp: '-63°C',
      note: '富含氧化铁的赤红星体，拥有太阳系最高的奥林匹斯山。',
    },
  },
  {
    id: 'jupiter',
    name: '木星',
    en: 'JUPITER',
    orbitA: 5.35,
    ecc: 0.05,
    inclination: 0.03,
    speed: 0.36,
    radius: 0.44,
    color: '#e5a976',
    secondaryColor: '#b45309',
    initialAngle: 1.4,
    telemetry: {
      distanceAu: '5.20 AU',
      period: '11.86 地球年',
      radiusKm: '69,911 km',
      temp: '-110°C (云顶)',
      note: '太阳系体积最大的气态巨行星，大红斑风暴已持续数百年。',
    },
  },
  {
    id: 'saturn',
    name: '土星',
    en: 'SATURN',
    orbitA: 6.95,
    ecc: 0.05,
    inclination: 0.05,
    speed: 0.24,
    radius: 0.36,
    color: '#eab308',
    secondaryColor: '#a16207',
    initialAngle: 3.4,
    hasRing: true,
    telemetry: {
      distanceAu: '9.58 AU',
      period: '29.45 地球年',
      radiusKm: '58,232 km',
      temp: '-140°C (云顶)',
      note: '由数十亿冰晶与岩粒构成的壮丽倾斜光环，密度低于液态水。',
    },
  },
  {
    id: 'uranus',
    name: '天王星',
    en: 'URANUS',
    orbitA: 8.35,
    ecc: 0.04,
    inclination: 0.02,
    speed: 0.16,
    radius: 0.25,
    color: '#67e8f9',
    secondaryColor: '#0e7490',
    initialAngle: 5.8,
    telemetry: {
      distanceAu: '19.20 AU',
      period: '84.02 地球年',
      radiusKm: '25,362 km',
      temp: '-195°C',
      note: '自转轴倾斜 97.8° 几乎“躺着”绕日公转的冰巨星。',
    },
  },
  {
    id: 'neptune',
    name: '海王星',
    en: 'NEPTUNE',
    orbitA: 9.65,
    ecc: 0.01,
    inclination: 0.04,
    speed: 0.12,
    radius: 0.24,
    color: '#3b82f6',
    secondaryColor: '#1d4ed8',
    initialAngle: 2.75,
    telemetry: {
      distanceAu: '30.05 AU',
      period: '164.79 地球年',
      radiusKm: '24,622 km',
      temp: '-200°C',
      note: '太阳系最外侧行星，大气中肆虐着时速 2,100 km 的超音速风暴。',
    },
  },
];

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Asteroid {
  r: number;
  angle: number;
  y: number;
  speed: number;
  size: number;
  alpha: number;
}

interface Star {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

function createAsteroids(count: number): Asteroid[] {
  const arr: Asteroid[] = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      r: 4.38 + Math.random() * 0.56,
      angle: Math.random() * Math.PI * 2,
      y: (Math.random() - 0.5) * 0.22,
      speed: 0.18 + Math.random() * 0.14,
      size: 0.8 + Math.random() * 1.1,
      alpha: 0.22 + Math.random() * 0.42,
    });
  }
  return arr;
}

function createStars(count: number): Star[] {
  const arr: Star[] = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      x: Math.random(),
      y: Math.random(),
      r: 0.5 + Math.random() * 1.3,
      alpha: 0.2 + Math.random() * 0.65,
    });
  }
  return arr;
}

function planetPosition(body: CelestialBody, angle: number): Vec3 {
  if (body.orbitA === 0) return { x: 0, y: 0, z: 0 };
  const b = body.orbitA * Math.sqrt(1 - body.ecc * body.ecc);
  const c = body.orbitA * body.ecc;
  const x0 = Math.cos(angle) * body.orbitA - c;
  const z0 = Math.sin(angle) * b;
  const y = z0 * Math.sin(body.inclination);
  const z = z0 * Math.cos(body.inclination);
  return { x: x0, y, z };
}

export function SolarSystem3D() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inViewRef = useRef(true);

  const [selectedId, setSelectedId] = useState<BodyId>('saturn');
  const [timeScale, setTimeScale] = useState(1.0);
  const [playing, setPlaying] = useState(true);
  const [showOrbits, setShowOrbits] = useState(true);

  const stateRef = useRef({
    selectedId: 'saturn' as BodyId,
    timeScale: 1.0,
    playing: true,
    showOrbits: true,
    simTime: 0,
    yaw: 0.52,
    pitch: 0.56,
    velYaw: 0,
    velPitch: 0,
    zoom: 1.05,
    targetZoom: 1.05,
    camTarget: { x: 0, y: 0, z: 0 },
    dragging: false,
    lastX: 0,
    lastY: 0,
    asteroids: createAsteroids(210),
    stars: createStars(120),
  });

  useEffect(() => {
    stateRef.current.selectedId = selectedId;
  }, [selectedId]);

  useEffect(() => {
    stateRef.current.timeScale = timeScale;
  }, [timeScale]);

  useEffect(() => {
    stateRef.current.playing = playing;
  }, [playing]);

  useEffect(() => {
    stateRef.current.showOrbits = showOrbits;
  }, [showOrbits]);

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
      if (st.playing) {
        st.simTime += dt * st.timeScale;
      }

      if (!st.dragging) {
        st.yaw += st.velYaw;
        st.pitch += st.velPitch;
        st.velYaw *= 0.92;
        st.velPitch *= 0.92;
      }
      st.pitch = Math.max(0.12, Math.min(1.42, st.pitch));
      st.zoom += (st.targetZoom - st.zoom) * Math.min(1, dt * 6);

      // Compute all planet world positions
      const positions = new Map<BodyId, Vec3>();
      for (const body of BODIES) {
        const ang = body.initialAngle + st.simTime * body.speed;
        positions.set(body.id, planetPosition(body, ang));
      }

      // Smoothly lerp camera focus toward selected planet (scaled slightly so sun stays in context)
      const focusPos = positions.get(st.selectedId) ?? { x: 0, y: 0, z: 0 };
      const focusWeight = st.selectedId === 'sun' ? 0 : 0.48;
      st.camTarget.x += (focusPos.x * focusWeight - st.camTarget.x) * Math.min(1, dt * 4.2);
      st.camTarget.y += (focusPos.y * focusWeight - st.camTarget.y) * Math.min(1, dt * 4.2);
      st.camTarget.z += (focusPos.z * focusWeight - st.camTarget.z) * Math.min(1, dt * 4.2);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Deep space background gradient
      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.48,
        10,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.65,
      );
      bgGrad.addColorStop(0, '#0f131d');
      bgGrad.addColorStop(0.55, '#080a0f');
      bgGrad.addColorStop(1, '#050609');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle parallax background stars
      for (const s of st.stars) {
        const sx = ((s.x * width - st.yaw * 42) % width + width) % width;
        const sy = ((s.y * height + st.pitch * 24) % height + height) % height;
        ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      const cx = width * 0.5;
      const cy = height * 0.5;
      const camDist = 20.5 / st.zoom;
      const focal = Math.min(width, height) * 0.92;

      const cosY = Math.cos(st.yaw);
      const sinY = Math.sin(st.yaw);
      const cosP = Math.cos(st.pitch);
      const sinP = Math.sin(st.pitch);

      const toCam = (v: Vec3): Vec3 => {
        const dx = v.x - st.camTarget.x;
        const dy = v.y - st.camTarget.y;
        const dz = v.z - st.camTarget.z;
        const x1 = dx * cosY + dz * sinY;
        const z1 = -dx * sinY + dz * cosY;
        const y2 = dy * cosP - z1 * sinP;
        const z2 = dy * sinP + z1 * cosP;
        return { x: x1, y: y2, z: z2 };
      };

      const project = (cv: Vec3): { sx: number; sy: number; scale: number; visible: boolean } => {
        const zDepth = camDist - cv.z;
        if (zDepth < 0.8) return { sx: 0, sy: 0, scale: 0, visible: false };
        const scale = focal / zDepth;
        return { sx: cx + cv.x * scale, sy: cy - cv.y * scale, scale, visible: true };
      };

      // Draw tilted elliptical orbit paths
      if (st.showOrbits) {
        for (const body of BODIES) {
          if (body.orbitA === 0) continue;
          const isSelected = body.id === st.selectedId;
          ctx.beginPath();
          const steps = 84;
          let started = false;
          for (let i = 0; i <= steps; i++) {
            const ang = (i / steps) * Math.PI * 2;
            const p = project(toCam(planetPosition(body, ang)));
            if (!p.visible) continue;
            if (!started) {
              ctx.moveTo(p.sx, p.sy);
              started = true;
            } else {
              ctx.lineTo(p.sx, p.sy);
            }
          }
          ctx.strokeStyle = isSelected
            ? 'rgba(255, 91, 55, 0.55)'
            : 'rgba(255, 255, 255, 0.11)';
          ctx.lineWidth = isSelected ? 1.55 : 0.9;
          ctx.stroke();
        }
      }

      // Asteroid belt dots
      for (const a of st.asteroids) {
        const ang = a.angle + st.simTime * a.speed;
        const cv = toCam({ x: Math.cos(ang) * a.r, y: a.y, z: Math.sin(ang) * a.r });
        const p = project(cv);
        if (!p.visible) continue;
        ctx.fillStyle = `rgba(180, 190, 210, ${a.alpha * Math.min(1, p.scale / 36)})`;
        ctx.fillRect(p.sx, p.sy, a.size, a.size);
      }

      // Build depth-sorted renderables (Sun, 8 planets, Earth's Moon, Saturn's split ring halves)
      interface Renderable {
        depth: number;
        draw: () => void;
      }

      const drawList: Renderable[] = [];
      const sunCam = toCam({ x: 0, y: 0, z: 0 });

      const drawSaturnRingHalf = (
        centerWorld: Vec3,
        isFront: boolean,
        ringTilt: number,
      ) => {
        const innerR = 0.5;
        const outerR = 0.88;
        const steps = 42;
        const startAng = isFront ? 0 : Math.PI;
        const endAng = isFront ? Math.PI : Math.PI * 2;

        // Orient ring split plane relative to camera yaw so front half is always in front of Saturn
        const baseYaw = -st.yaw;
        const ringPt = (rad: number, phi: number): Vec3 => {
          const lx = Math.cos(phi) * rad;
          const lz = Math.sin(phi) * rad;
          // Tilt around local X
          const ty = -lz * Math.sin(ringTilt);
          const tz = lz * Math.cos(ringTilt);
          // Align split with camera yaw
          const wx = lx * Math.cos(baseYaw) - tz * Math.sin(baseYaw);
          const wz = lx * Math.sin(baseYaw) + tz * Math.cos(baseYaw);
          return { x: centerWorld.x + wx, y: centerWorld.y + ty, z: centerWorld.z + wz };
        };

        const bands = [
          { r0: innerR, r1: 0.65, color: 'rgba(226, 198, 132, 0.42)' },
          { r0: 0.68, r1: outerR, color: 'rgba(245, 222, 168, 0.56)' },
        ];

        for (const band of bands) {
          ctx.beginPath();
          for (let i = 0; i <= steps; i++) {
            const phi = startAng + (i / steps) * (endAng - startAng);
            const p = project(toCam(ringPt(band.r1, phi)));
            if (i === 0) ctx.moveTo(p.sx, p.sy);
            else ctx.lineTo(p.sx, p.sy);
          }
          for (let i = steps; i >= 0; i--) {
            const phi = startAng + (i / steps) * (endAng - startAng);
            const p = project(toCam(ringPt(band.r0, phi)));
            ctx.lineTo(p.sx, p.sy);
          }
          ctx.closePath();
          ctx.fillStyle = band.color;
          ctx.fill();
        }
      };

      for (const body of BODIES) {
        const wPos = positions.get(body.id)!;
        const cPos = toCam(wPos);
        const proj = project(cPos);
        if (!proj.visible) continue;

        const rPx = Math.max(body.id === 'sun' ? 16 : 3.2, body.radius * proj.scale);
        const isSelected = body.id === st.selectedId;

        if (body.hasRing) {
          drawList.push({
            depth: cPos.z - 0.06,
            draw: () => drawSaturnRingHalf(wPos, false, 0.44),
          });
          drawList.push({
            depth: cPos.z + 0.06,
            draw: () => drawSaturnRingHalf(wPos, true, 0.44),
          });
        }

        if (body.hasMoon) {
          const moonAng = st.simTime * 4.2;
          const moonW = {
            x: wPos.x + Math.cos(moonAng) * 0.42,
            y: wPos.y + Math.sin(moonAng) * 0.08,
            z: wPos.z + Math.sin(moonAng) * 0.42,
          };
          const moonC = toCam(moonW);
          const moonP = project(moonC);
          if (moonP.visible) {
            drawList.push({
              depth: moonC.z,
              draw: () => {
                ctx.beginPath();
                ctx.arc(moonP.sx, moonP.sy, Math.max(1.8, 0.055 * moonP.scale), 0, Math.PI * 2);
                ctx.fillStyle = '#cbd5e1';
                ctx.fill();
              },
            });
          }
        }

        drawList.push({
          depth: cPos.z,
          draw: () => {
            if (body.id === 'sun') {
              const pulse = 1 + Math.sin(now * 0.0024) * 0.04;
              // Outer volumetric corona
              const corona = ctx.createRadialGradient(
                proj.sx,
                proj.sy,
                rPx * 0.35,
                proj.sx,
                proj.sy,
                rPx * 3.1 * pulse,
              );
              corona.addColorStop(0, 'rgba(255, 236, 179, 0.92)');
              corona.addColorStop(0.28, 'rgba(255, 149, 43, 0.42)');
              corona.addColorStop(0.62, 'rgba(255, 91, 55, 0.12)');
              corona.addColorStop(1, 'rgba(255, 91, 55, 0)');
              ctx.fillStyle = corona;
              ctx.beginPath();
              ctx.arc(proj.sx, proj.sy, rPx * 3.1 * pulse, 0, Math.PI * 2);
              ctx.fill();

              // Solar photosphere core
              const core = ctx.createRadialGradient(
                proj.sx - rPx * 0.2,
                proj.sy - rPx * 0.2,
                rPx * 0.05,
                proj.sx,
                proj.sy,
                rPx,
              );
              core.addColorStop(0, '#fffbeb');
              core.addColorStop(0.55, '#fbbf24');
              core.addColorStop(1, '#ff5b37');
              ctx.fillStyle = core;
              ctx.beginPath();
              ctx.arc(proj.sx, proj.sy, rPx, 0, Math.PI * 2);
              ctx.fill();
            } else {
              // Compute screen-space direction toward Sun for realistic lit hemisphere
              const toSunX = sunCam.x - cPos.x;
              const toSunY = -(sunCam.y - cPos.y);
              const len = Math.hypot(toSunX, toSunY) || 1;
              const lx = (toSunX / len) * rPx * 0.36;
              const ly = (toSunY / len) * rPx * 0.36;

              const sphereGrad = ctx.createRadialGradient(
                proj.sx + lx,
                proj.sy + ly,
                rPx * 0.1,
                proj.sx,
                proj.sy,
                rPx,
              );
              sphereGrad.addColorStop(0, '#f8fafc');
              sphereGrad.addColorStop(0.32, body.color);
              sphereGrad.addColorStop(0.82, body.secondaryColor);
              sphereGrad.addColorStop(1, '#07090e');

              ctx.fillStyle = sphereGrad;
              ctx.beginPath();
              ctx.arc(proj.sx, proj.sy, rPx, 0, Math.PI * 2);
              ctx.fill();

              // Subtle atmospheric limb highlight on Earth/Jupiter/Neptune
              if (body.id === 'earth' || body.id === 'neptune' || body.id === 'uranus') {
                ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
                ctx.lineWidth = 1;
                ctx.stroke();
              }
            }

            // Selection tracking reticle + label
            if (isSelected) {
              const retR = rPx + 9 + Math.sin(now * 0.005) * 2;
              ctx.save();
              ctx.strokeStyle = 'rgba(255, 91, 55, 0.88)';
              ctx.lineWidth = 1.4;
              ctx.setLineDash([5, 4]);
              ctx.beginPath();
              ctx.arc(proj.sx, proj.sy, retR, 0, Math.PI * 2);
              ctx.stroke();
              ctx.setLineDash([]);
              ctx.restore();
            }

            // Crisp planet name caption
            ctx.font = `${isSelected ? '600 11.5px' : '500 10.5px'} "Plus Jakarta Sans", sans-serif`;
            ctx.fillStyle = isSelected ? '#f4f5f7' : 'rgba(152, 160, 174, 0.78)';
            ctx.textAlign = 'center';
            ctx.fillText(body.name, proj.sx, proj.sy - rPx - (isSelected ? 15 : 8));
          },
        });
      }

      // Painter's algorithm sort: farthest z first
      drawList.sort((a, b) => a.depth - b.depth);
      for (const item of drawList) {
        item.draw();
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
    st.velPitch = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.yaw += dx * 0.0075;
    st.pitch += dy * 0.0065;
    st.velYaw = dx * 0.003;
    st.velPitch = dy * 0.0025;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    stateRef.current.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleZoom = (delta: number) => {
    stateRef.current.targetZoom = Math.max(0.65, Math.min(2.1, stateRef.current.targetZoom + delta));
  };

  const handleReset = () => {
    stateRef.current.yaw = 0.52;
    stateRef.current.pitch = 0.56;
    stateRef.current.velYaw = 0;
    stateRef.current.velPitch = 0;
    stateRef.current.targetZoom = 1.05;
    setSelectedId('sun');
  };

  const activeBody = BODIES.find((b) => b.id === selectedId)!;

  return (
    <section ref={sectionRef} id="solarsystem3d" className="section-block ss3d-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 65 / 76 · 3D 空间 · 3D ORRERY OBSERVATORY</div>
            <h2 className="specimen-title">
              3D 倾斜视角太阳系行星运转仪 <span className="serif-italic">Solar System 3D</span>
            </h2>
          </div>
          <p className="specimen-desc">
            实时 3D 透视天体运行仪，内置倾斜椭圆轨道、小行星带、土星前后遮挡 3D 光环及太阳日冕光晕；点击下方天体药丸可平滑追踪锁定并读取天文遥测参数。
          </p>
        </div>

        <div className="ss3d-shell">
          <div className="ss3d-stage" ref={stageRef}>
            <canvas
              ref={canvasRef}
              className="ss3d-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />

            {/* Astronomical Telemetry HUD Card */}
            <div className="ss3d-telemetry-card">
              <div className="ss3d-tele-head">
                <span className="ss3d-tele-dot" style={{ backgroundColor: activeBody.color }} />
                <div>
                  <div className="ss3d-tele-name">{activeBody.name}</div>
                  <div className="ss3d-tele-en mono">{activeBody.en}</div>
                </div>
              </div>
              <div className="ss3d-tele-grid mono">
                <div>
                  <span>日距</span>
                  <strong>{activeBody.telemetry.distanceAu}</strong>
                </div>
                <div>
                  <span>赤道半径</span>
                  <strong>{activeBody.telemetry.radiusKm}</strong>
                </div>
                <div>
                  <span>公转周期</span>
                  <strong>{activeBody.telemetry.period}</strong>
                </div>
                <div>
                  <span>表面温度</span>
                  <strong>{activeBody.telemetry.temp}</strong>
                </div>
              </div>
              <p className="ss3d-tele-note">{activeBody.telemetry.note}</p>
            </div>

            <div className="ss3d-zoom-dock">
              <button
                type="button"
                className="ss3d-icon-btn"
                onClick={() => handleZoom(0.22)}
                title="拉近视角"
                aria-label="拉近视角"
              >
                <Plus size={14} />
              </button>
              <button
                type="button"
                className="ss3d-icon-btn"
                onClick={() => handleZoom(-0.22)}
                title="拉远视角"
                aria-label="拉远视角"
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className="ss3d-icon-btn"
                onClick={handleReset}
                title="重置观测视角"
                aria-label="重置观测视角"
              >
                <RotateCcw size={14} />
              </button>
            </div>

            <div className="ss3d-hint">按住画布拖拽可 360° 调整俯仰角与偏航角</div>
          </div>

          <div className="ss3d-controls">
            <div className="ss3d-planet-bar" role="tablist" aria-label="选择追踪天体">
              {BODIES.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedId === b.id}
                  className={`ss3d-planet-pill ${selectedId === b.id ? 'active' : ''}`}
                  onClick={() => setSelectedId(b.id)}
                >
                  <span className="ss3d-planet-dot" style={{ backgroundColor: b.color }} />
                  <span>{b.name}</span>
                </button>
              ))}
            </div>

            <div className="ss3d-control-row">
              <label className="ss3d-slider-wrap">
                <Orbit size={14} />
                <span className="ss3d-slider-label">
                  时间流速 <strong className="mono">{timeScale.toFixed(1)}x</strong>
                </span>
                <input
                  type="range"
                  min={0.2}
                  max={5.0}
                  step={0.1}
                  value={timeScale}
                  onChange={(e) => setTimeScale(parseFloat(e.target.value))}
                  className="ss3d-slider"
                />
              </label>

              <div className="ss3d-btn-group">
                <button
                  type="button"
                  className={`ss3d-btn ${playing ? 'active' : ''}`}
                  onClick={() => setPlaying((v) => !v)}
                >
                  {playing ? <Pause size={14} /> : <Play size={14} />}
                  <span>{playing ? '运转中' : '已暂停'}</span>
                </button>

                <button
                  type="button"
                  className={`ss3d-btn ${showOrbits ? 'active' : ''}`}
                  onClick={() => setShowOrbits((v) => !v)}
                >
                  <Eye size={14} />
                  <span>{showOrbits ? '隐藏轨道线' : '显示轨道线'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
