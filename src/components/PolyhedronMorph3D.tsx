import { useEffect, useRef, useState } from 'react';
import { Box, Pause, Play, RotateCcw, Sparkles } from 'lucide-react';
import './PolyhedronMorph3D.css';

type GeometryId = 'icosahedron' | 'octahedron' | 'stellated' | 'torus' | 'geodesic';
type RenderStyleId = 'solid' | 'wireframe' | 'glass';

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface MeshFace {
  verts: Vec3[];
  normal: Vec3;
  centroid: Vec3;
}

interface MeshData {
  faces: MeshFace[];
  vertexCount: number;
  faceCount: number;
}

const GEOMETRY_OPTIONS: { id: GeometryId; label: string; en: string }[] = [
  { id: 'icosahedron', label: '正二十面体', en: 'Icosahedron' },
  { id: 'octahedron', label: '正八面体', en: 'Octahedron' },
  { id: 'stellated', label: '星形二十面体', en: 'Stellated' },
  { id: 'torus', label: '3D 环面结', en: 'Torus' },
  { id: 'geodesic', label: '测地线球体', en: 'Geodesic' },
];

const STYLE_OPTIONS: { id: RenderStyleId; label: string; en: string }[] = [
  { id: 'solid', label: '实体光影', en: 'PHONG' },
  { id: 'wireframe', label: '全息线框', en: 'HOLO WIRE' },
  { id: 'glass', label: '半透玻璃', en: 'GLASS' },
];

function vSub(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

function vAdd(a: Vec3, b: Vec3): Vec3 {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function vScale(a: Vec3, s: number): Vec3 {
  return { x: a.x * s, y: a.y * s, z: a.z * s };
}

function vCross(a: Vec3, b: Vec3): Vec3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function vDot(a: Vec3, b: Vec3): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function vNorm(a: Vec3): Vec3 {
  const len = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / len, y: a.y / len, z: a.z / len };
}

function buildFace(rawVerts: Vec3[], outwardRef: Vec3): MeshFace {
  const verts = [...rawVerts];
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const v of verts) {
    cx += v.x;
    cy += v.y;
    cz += v.z;
  }
  const centroid = { x: cx / verts.length, y: cy / verts.length, z: cz / verts.length };
  let normal = vNorm(vCross(vSub(verts[1], verts[0]), vSub(verts[2], verts[0])));
  if (vDot(normal, outwardRef) < 0) {
    verts.reverse();
    normal = vScale(normal, -1);
  }
  return { verts, normal, centroid };
}

function baseIcosahedron(): { verts: Vec3[]; tris: [number, number, number][] } {
  const phi = (1 + Math.sqrt(5)) / 2;
  const raw: Vec3[] = [
    { x: -1, y: phi, z: 0 },
    { x: 1, y: phi, z: 0 },
    { x: -1, y: -phi, z: 0 },
    { x: 1, y: -phi, z: 0 },
    { x: 0, y: -1, z: phi },
    { x: 0, y: 1, z: phi },
    { x: 0, y: -1, z: -phi },
    { x: 0, y: 1, z: -phi },
    { x: phi, y: 0, z: -1 },
    { x: phi, y: 0, z: 1 },
    { x: -phi, y: 0, z: -1 },
    { x: -phi, y: 0, z: 1 },
  ].map((v) => vScale(vNorm(v), 1.38));

  const tris: [number, number, number][] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  return { verts: raw, tris };
}

function createMesh(id: GeometryId): MeshData {
  if (id === 'octahedron') {
    const r = 1.5;
    const verts: Vec3[] = [
      { x: 0, y: r, z: 0 },
      { x: r, y: 0, z: 0 },
      { x: 0, y: 0, z: r },
      { x: -r, y: 0, z: 0 },
      { x: 0, y: 0, z: -r },
      { x: 0, y: -r, z: 0 },
    ];
    const tris: [number, number, number][] = [
      [0, 2, 1],
      [0, 3, 2],
      [0, 4, 3],
      [0, 1, 4],
      [5, 1, 2],
      [5, 2, 3],
      [5, 3, 4],
      [5, 4, 1],
    ];
    const faces = tris.map(([a, b, c]) => {
      const mid = vScale(vAdd(vAdd(verts[a], verts[b]), verts[c]), 1 / 3);
      return buildFace([verts[a], verts[b], verts[c]], mid);
    });
    return { faces, vertexCount: verts.length, faceCount: faces.length };
  }

  if (id === 'icosahedron') {
    const { verts, tris } = baseIcosahedron();
    const faces = tris.map(([a, b, c]) => {
      const mid = vScale(vAdd(vAdd(verts[a], verts[b]), verts[c]), 1 / 3);
      return buildFace([verts[a], verts[b], verts[c]], mid);
    });
    return { faces, vertexCount: verts.length, faceCount: faces.length };
  }

  if (id === 'stellated') {
    const { verts, tris } = baseIcosahedron();
    const scaled = verts.map((v) => vScale(v, 0.78));
    const faces: MeshFace[] = [];
    for (const [a, b, c] of tris) {
      const va = scaled[a];
      const vb = scaled[b];
      const vc = scaled[c];
      const mid = vScale(vAdd(vAdd(va, vb), vc), 1 / 3);
      const outN = vNorm(mid);
      const apex = vAdd(mid, vScale(outN, 0.88));
      const pairs: [Vec3, Vec3][] = [
        [va, vb],
        [vb, vc],
        [vc, va],
      ];
      for (const [p1, p2] of pairs) {
        const triMid = vScale(vAdd(vAdd(p1, p2), apex), 1 / 3);
        faces.push(buildFace([p1, p2, apex], triMid));
      }
    }
    return { faces, vertexCount: scaled.length + tris.length, faceCount: faces.length };
  }

  if (id === 'geodesic') {
    const { verts, tris } = baseIcosahedron();
    const radius = 1.38;
    const midVert = (u: Vec3, v: Vec3) => vScale(vNorm(vAdd(u, v)), radius);
    const faces: MeshFace[] = [];
    for (const [a, b, c] of tris) {
      const va = verts[a];
      const vb = verts[b];
      const vc = verts[c];
      const ab = midVert(va, vb);
      const bc = midVert(vb, vc);
      const ca = midVert(vc, va);
      const sub: [Vec3, Vec3, Vec3][] = [
        [va, ab, ca],
        [vb, bc, ab],
        [vc, ca, bc],
        [ab, bc, ca],
      ];
      for (const [p0, p1, p2] of sub) {
        const m = vScale(vAdd(vAdd(p0, p1), p2), 1 / 3);
        faces.push(buildFace([p0, p1, p2], m));
      }
    }
    return { faces, vertexCount: 42, faceCount: faces.length };
  }

  // 3D Torus Knot (p=2, q=3) tubular faceted mesh
  const segs = 44;
  const sides = 8;
  const tubeR = 0.27;
  const p = 2;
  const q = 3;

  const knotPos = (t: number): Vec3 => {
    const r = 0.92 + 0.36 * Math.cos(q * t);
    return {
      x: r * Math.cos(p * t),
      y: r * Math.sin(p * t),
      z: 0.44 * Math.sin(q * t),
    };
  };

  const rings: Vec3[][] = [];
  const centers: Vec3[] = [];
  for (let i = 0; i < segs; i++) {
    const t = (i / segs) * Math.PI * 2;
    const c = knotPos(t);
    const next = knotPos(t + 0.005);
    const prev = knotPos(t - 0.005);
    const tangent = vNorm(vSub(next, prev));
    const upRef = Math.abs(tangent.z) < 0.9 ? { x: 0, y: 0, z: 1 } : { x: 0, y: 1, z: 0 };
    const binorm = vNorm(vCross(tangent, upRef));
    const norm = vNorm(vCross(binorm, tangent));

    const ring: Vec3[] = [];
    for (let j = 0; j < sides; j++) {
      const phi = (j / sides) * Math.PI * 2;
      const offset = vAdd(vScale(norm, Math.cos(phi) * tubeR), vScale(binorm, Math.sin(phi) * tubeR));
      ring.push(vAdd(c, offset));
    }
    rings.push(ring);
    centers.push(c);
  }

  const faces: MeshFace[] = [];
  for (let i = 0; i < segs; i++) {
    const ni = (i + 1) % segs;
    const midCenter = vScale(vAdd(centers[i], centers[ni]), 0.5);
    for (let j = 0; j < sides; j++) {
      const nj = (j + 1) % sides;
      const v0 = rings[i][j];
      const v1 = rings[ni][j];
      const v2 = rings[ni][nj];
      const v3 = rings[i][nj];
      const qMid = vScale(vAdd(vAdd(v0, v1), vAdd(v2, v3)), 0.25);
      const radialOut = vSub(qMid, midCenter);
      faces.push(buildFace([v0, v1, v2, v3], radialOut));
    }
  }
  return { faces, vertexCount: segs * sides, faceCount: faces.length };
}

const MESH_CACHE: Record<GeometryId, MeshData> = {
  icosahedron: createMesh('icosahedron'),
  octahedron: createMesh('octahedron'),
  stellated: createMesh('stellated'),
  torus: createMesh('torus'),
  geodesic: createMesh('geodesic'),
};

export function PolyhedronMorph3D() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inViewRef = useRef(true);

  const [geometry, setGeometry] = useState<GeometryId>('stellated');
  const [renderStyle, setRenderStyle] = useState<RenderStyleId>('solid');
  const [explode, setExplode] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);

  const stateRef = useRef({
    geometry: 'stellated' as GeometryId,
    renderStyle: 'solid' as RenderStyleId,
    targetExplode: 0,
    explode: 0,
    autoRotate: true,
    rotX: 0.48,
    rotY: -0.58,
    velX: 0,
    velY: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    stateRef.current.geometry = geometry;
  }, [geometry]);

  useEffect(() => {
    stateRef.current.renderStyle = renderStyle;
  }, [renderStyle]);

  useEffect(() => {
    stateRef.current.targetExplode = explode;
  }, [explode]);

  useEffect(() => {
    stateRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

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

    let width = stage.clientWidth || 800;
    let height = stage.clientHeight || 510;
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

    const keyLight = vNorm({ x: -0.48, y: 0.65, z: 0.59 });
    const rimLight = vNorm({ x: 0.72, y: -0.32, z: 0.62 });
    const halfKey = vNorm(vAdd(keyLight, { x: 0, y: 0, z: 1 }));

    let rafId = 0;
    let lastTime = performance.now();

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!inViewRef.current) return;

      const st = stateRef.current;
      st.explode += (st.targetExplode - st.explode) * Math.min(1, dt * 8.5);

      if (!st.dragging) {
        st.rotY += st.velY;
        st.rotX += st.velX;
        st.velY *= 0.94;
        st.velX *= 0.94;
        if (st.autoRotate) {
          st.rotY += dt * 0.48;
          st.rotX += Math.sin(now * 0.00055) * dt * 0.14;
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const cx = width * 0.5;
      const cy = height * 0.5;
      const scale = Math.min(width, height) * 0.25;
      const camDist = 5.4;

      // Ambient studio backdrop glow
      const halo = ctx.createRadialGradient(cx, cy, 12, cx, cy, Math.min(width, height) * 0.52);
      if (st.renderStyle === 'wireframe') {
        halo.addColorStop(0, 'rgba(56, 189, 248, 0.12)');
        halo.addColorStop(0.55, 'rgba(255, 91, 55, 0.04)');
      } else if (st.renderStyle === 'glass') {
        halo.addColorStop(0, 'rgba(56, 189, 248, 0.11)');
        halo.addColorStop(0.55, 'rgba(16, 185, 129, 0.045)');
      } else {
        halo.addColorStop(0, 'rgba(255, 91, 55, 0.11)');
        halo.addColorStop(0.5, 'rgba(56, 189, 248, 0.045)');
      }
      halo.addColorStop(1, 'rgba(7, 8, 10, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);

      // Floor orbital reference ring
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(cx, cy + scale * 1.48, scale * 1.28, scale * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      const cosY = Math.cos(st.rotY);
      const sinY = Math.sin(st.rotY);
      const cosX = Math.cos(st.rotX);
      const sinX = Math.sin(st.rotX);

      const rotatePt = (v: Vec3): Vec3 => {
        const x1 = v.x * cosY + v.z * sinY;
        const z1 = -v.x * sinY + v.z * cosY;
        const y2 = v.y * cosX - z1 * sinX;
        const z2 = v.y * sinX + z1 * cosX;
        return { x: x1, y: y2, z: z2 };
      };

      const project = (v: Vec3): [number, number] => {
        const f = camDist / Math.max(0.6, camDist - v.z);
        return [cx + v.x * scale * f, cy - v.y * scale * f];
      };

      const mesh = MESH_CACHE[st.geometry];
      const explodeDist = st.explode * 0.92;

      interface DrawItem {
        depth: number;
        pts: [number, number][];
        camN: Vec3;
        frontFacing: boolean;
      }

      const items: DrawItem[] = [];

      for (const f of mesh.faces) {
        const camN = rotatePt(f.normal);
        const offset = vScale(f.normal, explodeDist);

        // Micro-tilt each exploded facet slightly around its local centroid for sculptural depth
        const tilt = st.explode * 0.22;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);

        const pts: [number, number][] = [];
        let sumZ = 0;
        let centerCam: Vec3 = { x: 0, y: 0, z: 0 };

        for (const v of f.verts) {
          let lv = v;
          if (tilt > 0.002) {
            const rel = vSub(v, f.centroid);
            const rx = rel.x * cosT - rel.y * sinT;
            const ry = rel.x * sinT + rel.y * cosT;
            lv = vAdd(f.centroid, { x: rx, y: ry, z: rel.z });
          }
          const moved = vAdd(lv, offset);
          const cv = rotatePt(moved);
          sumZ += cv.z;
          centerCam = vAdd(centerCam, cv);
          pts.push(project(cv));
        }
        const invLen = 1 / f.verts.length;
        const depth = sumZ * invLen;
        centerCam = vScale(centerCam, invLen);

        const viewVec = { x: -centerCam.x, y: -centerCam.y, z: camDist - centerCam.z };
        const frontFacing = vDot(camN, viewVec) > 0;

        if (st.renderStyle === 'solid' && !frontFacing && explodeDist < 0.01) {
          continue;
        }

        items.push({ depth, pts, camN, frontFacing });
      }

      // Painter's algorithm sort: back-to-front
      items.sort((a, b) => a.depth - b.depth);

      for (const item of items) {
        ctx.beginPath();
        ctx.moveTo(item.pts[0][0], item.pts[0][1]);
        for (let k = 1; k < item.pts.length; k++) {
          ctx.lineTo(item.pts[k][0], item.pts[k][1]);
        }
        ctx.closePath();

        // Flip normal for visible inside of exploded solid facets
        const n = item.frontFacing ? item.camN : vScale(item.camN, -1);
        const keyDiff = Math.max(0, vDot(n, keyLight));
        const rimDiff = Math.max(0, vDot(n, rimLight));
        const spec = Math.pow(Math.max(0, vDot(n, halfKey)), 32);

        if (st.renderStyle === 'solid') {
          if (item.frontFacing) {
            // Obsidian sculptural alloy bathed in warm vermilion-amber key + cool cyan rim
            const r = Math.min(255, Math.round(20 + keyDiff * 175 + rimDiff * 24 + spec * 210));
            const g = Math.min(255, Math.round(23 + keyDiff * 76 + rimDiff * 98 + spec * 195));
            const b = Math.min(255, Math.round(30 + keyDiff * 56 + rimDiff * 145 + spec * 205));
            ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
            ctx.fill();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.lineWidth = 0.85;
            ctx.stroke();
          } else {
            // Inner cavity face exposed when exploding
            const r = Math.round(14 + keyDiff * 36);
            const g = Math.round(18 + keyDiff * 44);
            const b = Math.round(26 + keyDiff * 62);
            ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
            ctx.fill();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.18)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
        } else if (st.renderStyle === 'wireframe') {
          const depthAlpha = Math.max(0.14, Math.min(0.95, (item.depth + 2.2) / 4.2));
          ctx.fillStyle = item.frontFacing
            ? `rgba(12, 22, 34, ${0.12 + keyDiff * 0.08})`
            : 'rgba(6, 10, 16, 0.05)';
          ctx.fill();
          ctx.strokeStyle = item.frontFacing
            ? `rgba(56, 189, 248, ${depthAlpha})`
            : `rgba(255, 91, 55, ${depthAlpha * 0.42})`;
          ctx.lineWidth = item.frontFacing ? 1.35 : 0.75;
          ctx.stroke();

          // Glowing vertex nodes on front-facing wireframe facets
          if (item.frontFacing && mesh.faceCount <= 90) {
            ctx.fillStyle = `rgba(244, 245, 247, ${depthAlpha * 0.85})`;
            for (const pt of item.pts) {
              ctx.beginPath();
              ctx.arc(pt[0], pt[1], 1.75, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        } else {
          // Translucent Refractive Glass
          const fresnel = Math.pow(1 - Math.abs(n.z), 2.1);
          const alpha = item.frontFacing
            ? 0.14 + fresnel * 0.28 + spec * 0.34
            : 0.07 + fresnel * 0.12;
          const r = Math.min(255, Math.round(68 + keyDiff * 70 + spec * 180));
          const g = Math.min(255, Math.round(172 + rimDiff * 60 + spec * 170));
          const b = Math.min(255, Math.round(238 + spec * 165));
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${Math.min(0.72, alpha)})`;
          ctx.fill();
          ctx.strokeStyle = item.frontFacing
            ? `rgba(210, 242, 255, ${0.28 + fresnel * 0.42})`
            : 'rgba(56, 189, 248, 0.14)';
          ctx.lineWidth = item.frontFacing ? 1.05 : 0.65;
          ctx.stroke();
        }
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
    st.velX = 0;
    st.velY = 0;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const st = stateRef.current;
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    const sens = 0.0085;
    st.rotY += dx * sens;
    st.rotX += dy * sens;
    st.velY = dx * sens * 0.45;
    st.velX = dy * sens * 0.45;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    stateRef.current.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleReset = () => {
    setExplode(0);
    setAutoRotate(true);
    stateRef.current.rotX = 0.48;
    stateRef.current.rotY = -0.58;
    stateRef.current.velX = 0;
    stateRef.current.velY = 0;
  };

  const activeMesh = MESH_CACHE[geometry];
  const activeGeoInfo = GEOMETRY_OPTIONS.find((g) => g.id === geometry)!;
  const activeStyleInfo = STYLE_OPTIONS.find((s) => s.id === renderStyle)!;

  return (
    <section ref={sectionRef} id="polyhedron3d" className="section-block pm3d-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 63 / 76 · 3D 空间 · 3D POLYHEDRON LAB</div>
            <h2 className="specimen-title">
              3D 柏拉图多面体线框与光影雕塑 <span className="serif-italic">Polyhedron 3D</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯数学 3D 网格实时着色引擎，融合双光源 Lambertian 漫反射、Blinn-Phong 高光与法向炸裂分解算法，支持 5 种空间几何体与 3 种材质着色实时切换。
          </p>
        </div>

        <div className="pm3d-shell">
          <div className="pm3d-stage" ref={stageRef}>
            <canvas
              ref={canvasRef}
              className="pm3d-canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            />

            <div className="pm3d-hud-top">
              <div className="pm3d-chip">
                <Box size={13} />
                <span>{activeGeoInfo.label}</span>
                <span className="mono pm3d-sub">{activeGeoInfo.en}</span>
              </div>
              <div className="pm3d-chip mono">
                顶点 <strong>{activeMesh.vertexCount}</strong> · 面片 <strong>{activeMesh.faceCount}</strong> ·{' '}
                {activeStyleInfo.en}
              </div>
            </div>

            <div className="pm3d-hud-bottom">
              <span className="pm3d-hint">按住画布拖拽自由旋转雕塑 · 拖动「炸裂分解」沿法向量展开面片</span>
              {explode > 0.01 && (
                <span className="pm3d-explode-badge mono">
                  <Sparkles size={12} /> 炸裂偏移 +{Math.round(explode * 100)}%
                </span>
              )}
            </div>
          </div>

          <div className="pm3d-controls">
            <div className="pm3d-row">
              <span className="pm3d-label">几何体</span>
              <div className="pm3d-pills">
                {GEOMETRY_OPTIONS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className={`pm3d-pill ${geometry === g.id ? 'active' : ''}`}
                    onClick={() => setGeometry(g.id)}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pm3d-row pm3d-row-split">
              <div className="pm3d-style-group">
                <span className="pm3d-label">着色模式</span>
                <div className="pm3d-pills">
                  {STYLE_OPTIONS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`pm3d-pill pm3d-pill-style ${renderStyle === s.id ? 'active' : ''}`}
                      onClick={() => setRenderStyle(s.id)}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pm3d-right-tools">
                <label className="pm3d-slider-box">
                  <span className="pm3d-slider-text">
                    炸裂分解 <strong className="mono">{Math.round(explode * 100)}%</strong>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={explode}
                    onChange={(e) => setExplode(parseFloat(e.target.value))}
                    className="pm3d-slider"
                  />
                </label>

                <button
                  type="button"
                  className={`pm3d-tool-btn ${autoRotate ? 'active' : ''}`}
                  onClick={() => setAutoRotate((v) => !v)}
                >
                  {autoRotate ? <Pause size={14} /> : <Play size={14} />}
                  <span>{autoRotate ? '自转中' : '已暂停'}</span>
                </button>

                <button type="button" className="pm3d-tool-btn" onClick={handleReset}>
                  <RotateCcw size={14} />
                  <span>重置</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
