import { useEffect, useRef, useState } from 'react';
import { Box, Globe, Grid, Orbit, RotateCcw, Type } from 'lucide-react';
import './KineticCylinderText.css';

type GeometryMode = 'cylinder' | 'helix' | 'sphere';

interface GlyphNode {
  char: string;
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  row: number;
  accent: boolean;
}

interface ProjectedGlyph {
  char: string;
  sx: number;
  sy: number;
  z: number;
  scale: number;
  facing: number;
  tiltAngle: number;
  accent: boolean;
}

const GEOMETRIES: { id: GeometryMode; label: string; en: string }[] = [
  { id: 'cylinder', label: '3D 旋转滚筒', en: 'CYLINDER' },
  { id: 'helix', label: '螺旋文字塔', en: 'HELIX RIBBON' },
  { id: 'sphere', label: '球面经纬字阵', en: 'SPHERE MATRIX' },
];

const DEFAULT_TEXT = 'SCROLLTIDE MOTION LAB · 动效实验室 · ';

function rotatePoint(
  x: number,
  y: number,
  z: number,
  rx: number,
  ry: number,
  rz: number
): [number, number, number] {
  // Rotate around Y
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const x1 = x * cy + z * sy;
  const z1 = -x * sy + z * cy;
  const y1 = y;

  // Rotate around X
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const y2 = y1 * cx - z1 * sx;
  const z2 = y1 * sx + z1 * cx;
  const x2 = x1;

  // Rotate around Z
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  const x3 = x2 * cz - y2 * sz;
  const y3 = x2 * sz + y2 * cz;

  return [x3, y3, z2];
}

export function KineticCylinderText() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [geometry, setGeometry] = useState<GeometryMode>('cylinder');
  const [text, setText] = useState<string>(DEFAULT_TEXT);
  const [spinSpeed, setSpinSpeed] = useState<number>(0.75);
  const [showWireframe, setShowWireframe] = useState<boolean>(true);
  const [hudAngles, setHudAngles] = useState<{ rx: number; ry: number; count: number }>({
    rx: -14,
    ry: 0,
    count: 0,
  });

  const inViewRef = useRef<boolean>(true);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 960, h: 500 });
  const rotRef = useRef<{
    rx: number;
    ry: number;
    vx: number;
    vy: number;
    dragging: boolean;
    lastX: number;
    lastY: number;
  }>({
    rx: -0.24,
    ry: 0,
    vx: 0,
    vy: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  const cfgRef = useRef({ geometry, text, spinSpeed, showWireframe });
  cfgRef.current = { geometry, text, spinSpeed, showWireframe };

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(360, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizeRef.current = { w, h };
    };

    const ro = new ResizeObserver(syncSize);
    ro.observe(stage);
    syncSize();

    let rafId = 0;
    let last = performance.now();
    let spinClock = 0;
    let hudTimer = 0;

    const drawWireframe = (
      mode: GeometryMode,
      cx: number,
      cy: number,
      fov: number,
      radius: number,
      rx: number,
      ry: number,
      rz: number
    ) => {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;

      const project = (px: number, py: number, pz: number): [number, number] => {
        const [x, y, z] = rotatePoint(px, py, pz, rx, ry, rz);
        const s = fov / (fov + z + 380);
        return [cx + x * s, cy + y * s];
      };

      if (mode === 'cylinder') {
        const rings = [-145, -72, 0, 72, 145];
        for (const ringY of rings) {
          ctx.beginPath();
          for (let step = 0; step <= 48; step++) {
            const a = (step / 48) * Math.PI * 2;
            const [sx, sy] = project(Math.cos(a) * radius, ringY, Math.sin(a) * radius);
            if (step === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
        }
        // Vertical meridians
        for (let m = 0; m < 8; m++) {
          const a = (m / 8) * Math.PI * 2;
          const [sx1, sy1] = project(Math.cos(a) * radius, -145, Math.sin(a) * radius);
          const [sx2, sy2] = project(Math.cos(a) * radius, 145, Math.sin(a) * radius);
          ctx.beginPath();
          ctx.moveTo(sx1, sy1);
          ctx.lineTo(sx2, sy2);
          ctx.stroke();
        }
      } else if (mode === 'helix') {
        ctx.beginPath();
        for (let step = 0; step <= 140; step++) {
          const u = step / 140;
          const a = u * Math.PI * 6.4;
          const y = (u - 0.5) * 310;
          const r = radius * (0.76 + Math.sin(u * Math.PI) * 0.28);
          const [sx, sy] = project(Math.cos(a) * r, y, Math.sin(a) * r);
          if (step === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.strokeStyle = 'rgba(255, 91, 55, 0.22)';
        ctx.stroke();
      } else {
        // Sphere latitude & longitude guides
        const sphereR = radius * 1.02;
        for (let latIdx = -2; latIdx <= 2; latIdx++) {
          const lat = (latIdx / 3.2) * (Math.PI * 0.5);
          const rr = Math.cos(lat) * sphereR;
          const yy = Math.sin(lat) * sphereR;
          ctx.beginPath();
          for (let s = 0; s <= 48; s++) {
            const a = (s / 48) * Math.PI * 2;
            const [sx, sy] = project(Math.cos(a) * rr, yy, Math.sin(a) * rr);
            if (s === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
        }
        for (let lon = 0; lon < 6; lon++) {
          const a = (lon / 6) * Math.PI;
          ctx.beginPath();
          for (let s = 0; s <= 48; s++) {
            const t = (s / 48) * Math.PI * 2;
            const px = Math.cos(t) * Math.cos(a) * sphereR;
            const py = Math.sin(t) * sphereR;
            const pz = Math.cos(t) * Math.sin(a) * sphereR;
            const [sx, sy] = project(px, py, pz);
            if (s === 0) ctx.moveTo(sx, sy);
            else ctx.lineTo(sx, sy);
          }
          ctx.stroke();
        }
      }

      ctx.restore();
    };

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!inViewRef.current) return;

      const { w, h } = sizeRef.current;
      const { geometry: mode, text: rawText, spinSpeed: speed, showWireframe: wire } = cfgRef.current;
      const rot = rotRef.current;

      if (!rot.dragging) {
        rot.ry += dt * 0.48 * speed + rot.vy;
        rot.rx += rot.vx;
        rot.vx *= 0.93;
        rot.vy *= 0.93;
        // Clamp pitch subtly
        rot.rx = Math.max(-1.15, Math.min(1.15, rot.rx));
      }

      spinClock += dt * speed;

      const cx = w * 0.5;
      const cy = h * 0.5;
      const radius = Math.min(w * 0.28, h * 0.38, 215);
      const fov = 620;
      const rz = mode === 'cylinder' ? 0.14 : mode === 'helix' ? -0.1 : 0.08;

      // Clear background with radial spotlight
      ctx.fillStyle = '#07080b';
      ctx.fillRect(0, 0, w, h);

      const glow = ctx.createRadialGradient(cx, cy, 18, cx, cy, Math.max(w, h) * 0.52);
      glow.addColorStop(0, 'rgba(255, 91, 55, 0.09)');
      glow.addColorStop(0.55, 'rgba(56, 189, 248, 0.03)');
      glow.addColorStop(1, 'rgba(7, 8, 11, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      if (wire) {
        drawWireframe(mode, cx, cy, fov, radius, rot.rx, rot.ry, rz);
      }

      // Build 3D glyph nodes
      const clean = (rawText.trim() || DEFAULT_TEXT).replace(/\s+/g, ' ');
      const chars = Array.from(clean.endsWith(' ') ? clean : `${clean} `);
      const nodes: GlyphNode[] = [];

      if (mode === 'cylinder') {
        const rows = 5;
        const perRow = Math.max(24, Math.min(36, chars.length));
        for (let r = 0; r < rows; r++) {
          const y = (r - (rows - 1) * 0.5) * 66;
          const dir = r % 2 === 0 ? 1 : -1;
          const rowSpin = spinClock * 0.25 * dir;
          for (let i = 0; i < perRow; i++) {
            const ch = chars[i % chars.length];
            if (ch === ' ') continue;
            const theta = (i / perRow) * Math.PI * 2 + rowSpin;
            const nx = Math.cos(theta);
            const nz = Math.sin(theta);
            nodes.push({
              char: ch,
              x: nx * radius,
              y,
              z: nz * radius,
              nx,
              ny: 0,
              nz,
              row: r,
              accent: r === 2,
            });
          }
        }
      } else if (mode === 'helix') {
        const total = 96;
        const turns = 3.2;
        for (let i = 0; i < total; i++) {
          const ch = chars[i % chars.length];
          if (ch === ' ') continue;
          const u = i / (total - 1);
          const theta = u * Math.PI * 2 * turns + spinClock * 0.35;
          const y = (u - 0.5) * 300;
          const r = radius * (0.76 + Math.sin(u * Math.PI) * 0.28);
          const nx = Math.cos(theta);
          const nz = Math.sin(theta);
          nodes.push({
            char: ch,
            x: nx * r,
            y,
            z: nz * r,
            nx,
            ny: 0.12,
            nz,
            row: Math.floor(u * 4),
            accent: i % 12 < 3,
          });
        }
      } else {
        // Sphere latitude bands
        const bands = [-0.62, -0.31, 0, 0.31, 0.62];
        const sphereR = radius * 1.02;
        bands.forEach((latNorm, bIdx) => {
          const lat = latNorm * (Math.PI * 0.5);
          const cosLat = Math.cos(lat);
          const bandCount = Math.max(12, Math.round(30 * cosLat));
          const y = Math.sin(lat) * sphereR;
          const bandSpin = spinClock * 0.18 * (bIdx % 2 === 0 ? 1 : -1);
          for (let i = 0; i < bandCount; i++) {
            const ch = chars[(i + bIdx * 5) % chars.length];
            if (ch === ' ') continue;
            const theta = (i / bandCount) * Math.PI * 2 + bandSpin;
            const nx = cosLat * Math.cos(theta);
            const ny = Math.sin(lat);
            const nz = cosLat * Math.sin(theta);
            nodes.push({
              char: ch,
              x: nx * sphereR,
              y,
              z: nz * sphereR,
              nx,
              ny,
              nz,
              row: bIdx,
              accent: bIdx === 2,
            });
          }
        });
      }

      // Project & depth-sort back-to-front
      const projected: ProjectedGlyph[] = [];
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const [x, y, z] = rotatePoint(n.x, n.y, n.z, rot.rx, rot.ry, rz);
        const [, , nz] = rotatePoint(n.nx, n.ny, n.nz, rot.rx, rot.ry, rz);
        const depth = z + 380;
        if (depth <= 40) continue;
        const scale = fov / depth;
        projected.push({
          char: n.char,
          sx: cx + x * scale,
          sy: cy + y * scale,
          z,
          scale,
          facing: -nz, // camera sits at -Z looking toward +Z
          tiltAngle: mode === 'helix' ? 0.14 : 0,
          accent: n.accent,
        });
      }

      // Painter's algorithm: far (+z) first, near (-z) last
      projected.sort((a, b) => b.z - a.z);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < projected.length; i++) {
        const g = projected[i];
        const depthNorm = Math.max(0, Math.min(1, (radius - g.z) / (radius * 2)));
        const isFront = g.facing >= -0.05;
        const foreshorten = Math.max(0.18, Math.min(1, Math.abs(g.facing) * 0.92 + 0.16));
        const alpha = isFront
          ? 0.28 + depthNorm * 0.72
          : 0.06 + depthNorm * 0.14;

        const baseSize = mode === 'sphere' ? 21 : 23;
        const fontSize = Math.max(10, baseSize * g.scale);

        ctx.save();
        ctx.translate(g.sx, g.sy);
        if (g.tiltAngle !== 0) ctx.rotate(g.tiltAngle);
        ctx.scale(foreshorten, 1);
        ctx.font = `${isFront ? 700 : 500} ${fontSize.toFixed(1)}px "Plus Jakarta Sans", "PingFang SC", "Noto Sans SC", sans-serif`;

        if (g.accent && isFront) {
          ctx.fillStyle = `rgba(255, 118, 78, ${alpha.toFixed(3)})`;
          ctx.shadowColor = 'rgba(255, 91, 55, 0.42)';
          ctx.shadowBlur = 10 * depthNorm;
        } else if (isFront) {
          ctx.fillStyle = `rgba(244, 246, 250, ${alpha.toFixed(3)})`;
          ctx.shadowBlur = 0;
        } else {
          ctx.fillStyle = `rgba(128, 148, 178, ${alpha.toFixed(3)})`;
          ctx.shadowBlur = 0;
        }

        ctx.fillText(g.char, 0, 0);
        ctx.restore();
      }

      hudTimer += dt;
      if (hudTimer > 0.12) {
        hudTimer = 0;
        setHudAngles({
          rx: Math.round((rot.rx * 180) / Math.PI),
          ry: Math.round((((rot.ry * 180) / Math.PI) % 360 + 360) % 360),
          count: projected.length,
        });
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    rotRef.current.dragging = true;
    rotRef.current.lastX = e.clientX;
    rotRef.current.lastY = e.clientY;
    rotRef.current.vx = 0;
    rotRef.current.vy = 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!rotRef.current.dragging) return;
    const dx = e.clientX - rotRef.current.lastX;
    const dy = e.clientY - rotRef.current.lastY;
    rotRef.current.lastX = e.clientX;
    rotRef.current.lastY = e.clientY;
    const dRy = dx * 0.0085;
    const dRx = dy * 0.0075;
    rotRef.current.ry += dRy;
    rotRef.current.rx = Math.max(-1.15, Math.min(1.15, rotRef.current.rx + dRx));
    rotRef.current.vy = dRy * 0.65;
    rotRef.current.vx = dRx * 0.65;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    rotRef.current.dragging = false;
  };

  return (
    <section ref={sectionRef} id="cylindertext" className="section-block kct-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 53 / 76 · 文字特效 · 3D KINETIC CYLINDER</div>
            <h2 className="specimen-title">
              3D 圆柱环绕与球面旋转文字 <span className="serif-italic">Kinetic Cylinder</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯数学 3D 透视投影与深度缓冲排序（Painter&apos;s Algorithm），实时计算字符透视缩放、水平压扁与背面雾化。拖拽舞台体验惯性旋转。
          </p>
        </div>

        <div className="kct-toolbar">
          <div className="kct-geom-row">
            {GEOMETRIES.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`kct-geom-btn ${geometry === g.id ? 'active' : ''}`}
                onClick={() => setGeometry(g.id)}
              >
                {g.id === 'cylinder' && <Box size={14} />}
                {g.id === 'helix' && <Orbit size={14} />}
                {g.id === 'sphere' && <Globe size={14} />}
                <span>{g.label}</span>
              </button>
            ))}
          </div>

          <div className="kct-right-tools">
            <button
              type="button"
              className={`kct-toggle-btn ${showWireframe ? 'active' : ''}`}
              onClick={() => setShowWireframe((v) => !v)}
            >
              <Grid size={14} />
              <span>线框参考环</span>
            </button>

            <button
              type="button"
              className="kct-toggle-btn"
              onClick={() => {
                rotRef.current.rx = -0.24;
                rotRef.current.ry = 0;
                rotRef.current.vx = 0;
                rotRef.current.vy = 0;
                setSpinSpeed(0.75);
              }}
            >
              <RotateCcw size={14} />
              <span>重置视角</span>
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          className="kct-stage"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <canvas ref={canvasRef} className="kct-canvas" />

          <div className="kct-hud-top">
            <div className="kct-chip mono">
              <span>俯仰 {hudAngles.rx}° · 偏航 {hudAngles.ry}°</span>
            </div>
            <div className="kct-chip mono">
              <span>空间字节点 {hudAngles.count}</span>
            </div>
            <div className="kct-chip mono">
              <span>{GEOMETRIES.find((g) => g.id === geometry)?.en}</span>
            </div>
          </div>

          <div className="kct-hud-bottom mono">
            <span>按住拖拽 360° 旋转 · 松手惯性滑行</span>
            <span>Canvas 2D Z-Sort + Foreshortening</span>
          </div>
        </div>

        <div className="kct-controls">
          <label className="kct-input-box">
            <span className="kct-control-label">
              <Type size={13} />
              <span>环绕排布文字</span>
            </span>
            <input
              type="text"
              value={text}
              maxLength={48}
              onChange={(e) => setText(e.target.value)}
              className="kct-text-input"
              placeholder="输入 3D 环绕文字..."
            />
          </label>

          <label className="kct-slider-box">
            <div className="kct-slider-head">
              <span>自转角速度</span>
              <span className="mono">{spinSpeed.toFixed(2)} rad/s</span>
            </div>
            <input
              type="range"
              min={-2.0}
              max={2.0}
              step={0.05}
              value={spinSpeed}
              onChange={(e) => setSpinSpeed(Number(e.target.value))}
            />
          </label>
        </div>
      </div>
    </section>
  );
}
