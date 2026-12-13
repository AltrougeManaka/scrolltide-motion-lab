import { useEffect, useRef, useState } from 'react';
import { Sparkles, Zap } from 'lucide-react';
import './ParticleSculptor.css';

type ShapeId = 'torus' | 'dyson' | 'helix' | 'lattice';

const PARTICLE_COUNT = 22000;

const SHAPES: { id: ShapeId; label: string; desc: string }[] = [
  { id: 'torus', label: '01 磁力环面 · Torus Knot', desc: '三叶磁力环面奇点' },
  { id: 'dyson', label: '02 戴森星核 · Dyson Core', desc: '戴森球壳 + 赤道吸积环' },
  { id: 'helix', label: '03 量子双螺旋 · Quantum Helix', desc: '量子双螺旋谐振波' },
  { id: 'lattice', label: '04 干涉曲面 · Hyper Manifold', desc: '三维正弦干涉曲面' },
];

const PARTICLE_VERT = `
attribute vec3 a_posA;
attribute vec3 a_posB;
attribute vec3 a_seed;

uniform float u_time;
uniform float u_morph;
uniform vec2 u_rot;
uniform vec2 u_mouse;
uniform float u_mouseActive;
uniform float u_implode;
uniform float u_burst;
uniform float u_turbulence;
uniform float u_dpr;
uniform vec2 u_res;

varying vec3 v_col;
varying float v_alpha;

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

void main() {
  // Smooth morph with mid-flight galaxy swirl arc
  float t = smoothstep(0.0, 1.0, u_morph);
  vec3 pos = mix(a_posA, a_posB, t);

  float swirlPhase = sin(t * 3.14159265);
  float swirlAngle = swirlPhase * (1.8 + a_seed.x * 2.2);
  pos.xz = rot2(swirlAngle) * pos.xz;
  pos += normalize(pos + vec3(0.0001)) * swirlPhase * (0.28 + a_seed.y * 0.45);

  // Subtle GPU curl-like harmonic drift
  float driftT = u_time * (0.55 + a_seed.z * 0.35);
  vec3 curl = vec3(
    sin(pos.y * 2.4 + driftT + a_seed.x * 6.28),
    cos(pos.z * 2.4 - driftT + a_seed.y * 6.28),
    sin(pos.x * 2.4 + driftT * 0.8 + a_seed.z * 6.28)
  );
  pos += curl * (0.055 * u_turbulence);

  // Hold-to-implode singularity pull + release supernova shockwave
  float distOrigin = length(pos) + 0.001;
  pos = mix(pos, pos * (0.14 + a_seed.x * 0.1), u_implode * 0.85);
  pos.xz = rot2(u_implode * 2.6 / (distOrigin + 0.35)) * pos.xz;
  pos += normalize(pos + vec3(0.001)) * u_burst * (0.7 + a_seed.y * 0.95);

  // 3D Orbit camera rotation
  pos.xz = rot2(u_rot.x) * pos.xz;
  pos.yz = rot2(u_rot.y) * pos.yz;

  // Perspective projection
  float aspect = u_res.x / max(1.0, u_res.y);
  float camZ = 3.55;
  float z = pos.z + camZ;
  float invZ = 1.65 / max(0.35, z);
  vec2 ndc = vec2(pos.x * invZ / aspect, pos.y * invZ);

  // Interactive 3D-like cursor vortex deflection in screen space
  vec2 mDelta = ndc - u_mouse;
  mDelta.x *= aspect;
  float mDist = length(mDelta) + 0.0001;
  float influence = exp(-mDist * 4.2) * u_mouseActive;
  vec2 radial = mDelta / mDist;
  vec2 tangent = vec2(-radial.y, radial.x);
  vec2 push = (radial * 0.17 + tangent * 0.22) * influence;
  ndc += vec2(push.x / aspect, push.y);

  gl_Position = vec4(ndc, clamp((z - 1.0) / 6.0, -1.0, 1.0), 1.0);

  // Depth-of-field point sizing
  float baseSize = mix(1.35, 3.6, a_seed.z);
  gl_PointSize = clamp(baseSize * invZ * 1.45 * u_dpr * (1.0 + u_burst * 0.55 + influence * 0.7), 1.2, 11.0);

  // Cinematic starlight palette: warm gold, electric vermilion, glacier cyan, ivory
  vec3 cHot = vec3(1.0, 0.38, 0.20);
  vec3 cAmber = vec3(0.98, 0.72, 0.34);
  vec3 cCyan = vec3(0.22, 0.78, 0.98);
  vec3 cIvory = vec3(0.96, 0.97, 1.0);

  float band = clamp(0.5 + pos.y * 0.42 + a_seed.x * 0.28, 0.0, 1.0);
  vec3 col = mix(cHot, cAmber, smoothstep(0.0, 0.55, band));
  col = mix(col, cCyan, smoothstep(0.45, 1.0, band));
  col = mix(col, cIvory, pow(a_seed.y, 4.0) * 0.75 + u_implode * 0.35 + influence * 0.45);

  v_col = col;
  v_alpha = clamp((0.28 + 0.65 * invZ) * (0.55 + 0.45 * a_seed.y), 0.12, 0.95);
}
`;

const PARTICLE_FRAG = `
precision highp float;
varying vec3 v_col;
varying float v_alpha;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r2 = dot(c, c);
  if (r2 > 0.25) discard;
  float glow = exp(-r2 * 16.0);
  float core = exp(-r2 * 48.0);
  vec3 col = v_col * glow + vec3(1.0) * core * 0.45;
  gl_FragColor = vec4(col, v_alpha * glow);
}
`;

function generateShapePositions(shape: ShapeId, count: number): Float32Array {
  const arr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = i / count;
    const r1 = Math.random();
    const r2 = Math.random();
    const r3 = Math.random();
    let x = 0;
    let y = 0;
    let z = 0;

    if (shape === 'torus') {
      // Trefoil torus knot with luminous filament thickness
      const t = u * Math.PI * 2 * 3 + r1 * 0.08;
      const p = 2;
      const q = 3;
      const rad = 0.85 + 0.38 * Math.cos(q * t);
      const cx = rad * Math.cos(p * t);
      const cy = 0.38 * Math.sin(q * t);
      const cz = rad * Math.sin(p * t);
      const spread = (Math.pow(r2, 0.7) * 0.24) * (r3 > 0.15 ? 1 : 2.3);
      const a1 = r1 * Math.PI * 2;
      const a2 = r3 * Math.PI * 2;
      x = cx + Math.cos(a1) * Math.sin(a2) * spread;
      y = cy + Math.sin(a1) * Math.sin(a2) * spread;
      z = cz + Math.cos(a2) * spread;
    } else if (shape === 'dyson') {
      if (i < count * 0.55) {
        // Geodesic star core shell
        const phi = Math.acos(1 - 2 * r1);
        const theta = r2 * Math.PI * 2;
        const shellR = 0.82 + (Math.sin(phi * 10) * Math.cos(theta * 10)) * 0.06 + (r3 - 0.5) * 0.05;
        x = shellR * Math.sin(phi) * Math.cos(theta);
        y = shellR * Math.cos(phi);
        z = shellR * Math.sin(phi) * Math.sin(theta);
      } else {
        // Tilted equatorial accretion rings
        const ringR = 1.08 + Math.pow(r1, 0.85) * 0.78;
        const ang = r2 * Math.PI * 2;
        const thickness = (r3 - 0.5) * 0.08;
        const rx = Math.cos(ang) * ringR;
        const rz = Math.sin(ang) * ringR;
        const tilt = 0.36;
        x = rx;
        y = thickness * Math.cos(tilt) - rz * Math.sin(tilt);
        z = thickness * Math.sin(tilt) + rz * Math.cos(tilt);
      }
    } else if (shape === 'helix') {
      const strand = i % 2 === 0 ? 0 : Math.PI;
      const isBridge = i % 11 === 0;
      const h = (r1 - 0.5) * 2.5;
      const twist = h * 3.1 + strand;
      if (isBridge) {
        const lerpT = r2 * 2 - 1;
        const baseA = h * 3.1;
        x = Math.cos(baseA) * 0.72 * lerpT;
        y = h * 0.85;
        z = Math.sin(baseA) * 0.72 * lerpT;
      } else {
        const rad = 0.72 + (r2 - 0.5) * 0.16;
        x = Math.cos(twist) * rad;
        y = h * 0.85 + (r3 - 0.5) * 0.08;
        z = Math.sin(twist) * rad;
      }
    } else {
      // 3D sinusoidal interference manifold
      const gx = (r1 - 0.5) * 2.6;
      const gz = (r2 - 0.5) * 2.6;
      const dist = Math.hypot(gx, gz);
      const wave = Math.sin(dist * 4.8) * 0.42 * Math.exp(-dist * 0.45) + Math.cos(gx * 2.4) * Math.sin(gz * 2.4) * 0.24;
      x = gx;
      y = wave + (r3 - 0.5) * 0.05;
      z = gz;
    }

    arr[i * 3] = x;
    arr[i * 3 + 1] = y;
    arr[i * 3 + 2] = z;
  }
  return arr;
}

let cachedParticleGeometry: {
  shapes: Record<ShapeId, Float32Array>;
  seeds: Float32Array;
} | null = null;

function getCachedParticleGeometry() {
  if (!cachedParticleGeometry) {
    const seeds = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    cachedParticleGeometry = {
      shapes: {
        torus: generateShapePositions('torus', PARTICLE_COUNT),
        dyson: generateShapePositions('dyson', PARTICLE_COUNT),
        helix: generateShapePositions('helix', PARTICLE_COUNT),
        lattice: generateShapePositions('lattice', PARTICLE_COUNT),
      },
      seeds,
    };
  }
  return cachedParticleGeometry;
}

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.warn('Particle shader compile error:', gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

export function ParticleSculptor() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [activeShape, setActiveShape] = useState<ShapeId>('torus');
  const [turbulence, setTurbulence] = useState(1.0);
  const [pressing, setPressing] = useState(false);

  const stateRef = useRef({
    inView: false,
    turbulence: 1.0,
    morph: 1.0,
    implodeTarget: 0,
    implode: 0,
    burst: 0,
    rotX: 0.2,
    rotY: 0.28,
    velRotX: 0.0028,
    velRotY: 0,
    dragging: false,
    lastX: 0,
    lastY: 0,
    mouseX: 0,
    mouseY: 0,
    mouseActive: 0,
    mouseTargetActive: 0,
  });
  stateRef.current.turbulence = turbulence;

  const triggerShapeRef = useRef<(id: ShapeId) => void>(() => {});
  const triggerShockwave = () => {
    stateRef.current.burst = 1.0;
  };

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

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return;

    const vs = compile(gl, gl.VERTEX_SHADER, PARTICLE_VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, PARTICLE_FRAG);
    if (!vs || !fs) return;
    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

    // Reuse module-cached particle clouds so scrolling back up mounts in ~0ms
    const { shapes: shapeCache, seeds } = getCachedParticleGeometry();

    const bufA = gl.createBuffer();
    const bufB = gl.createBuffer();
    const bufSeed = gl.createBuffer();

    let currentShape: ShapeId = 'torus';

    gl.bindBuffer(gl.ARRAY_BUFFER, bufA);
    gl.bufferData(gl.ARRAY_BUFFER, shapeCache.torus, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufB);
    gl.bufferData(gl.ARRAY_BUFFER, shapeCache.torus, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, bufSeed);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);

    triggerShapeRef.current = (nextId: ShapeId) => {
      if (nextId === currentShape) {
        stateRef.current.burst = 0.75;
        return;
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, bufA);
      gl.bufferData(gl.ARRAY_BUFFER, shapeCache[currentShape], gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, bufB);
      gl.bufferData(gl.ARRAY_BUFFER, shapeCache[nextId], gl.STATIC_DRAW);
      currentShape = nextId;
      stateRef.current.morph = 0;
    };

    const aPosA = gl.getAttribLocation(program, 'a_posA');
    const aPosB = gl.getAttribLocation(program, 'a_posB');
    const aSeed = gl.getAttribLocation(program, 'a_seed');

    const uTime = gl.getUniformLocation(program, 'u_time');
    const uMorph = gl.getUniformLocation(program, 'u_morph');
    const uRot = gl.getUniformLocation(program, 'u_rot');
    const uMouse = gl.getUniformLocation(program, 'u_mouse');
    const uMouseActive = gl.getUniformLocation(program, 'u_mouseActive');
    const uImplode = gl.getUniformLocation(program, 'u_implode');
    const uBurst = gl.getUniformLocation(program, 'u_burst');
    const uTurbulence = gl.getUniformLocation(program, 'u_turbulence');
    const uDpr = gl.getUniformLocation(program, 'u_dpr');
    const uRes = gl.getUniformLocation(program, 'u_res');

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.disable(gl.DEPTH_TEST);

    let simTime = 0;
    let lastNow = performance.now();
    let rafId = 0;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const st = stateRef.current;

      if (st.inView) {
        simTime += dt;
        st.morph = Math.min(1, st.morph + dt * 0.92);
        st.implode += (st.implodeTarget - st.implode) * 0.1;
        st.burst *= 0.91;
        st.mouseActive += (st.mouseTargetActive - st.mouseActive) * 0.1;

        if (!st.dragging) {
          st.rotX += st.velRotX;
          st.rotY += st.velRotY;
          st.velRotX += (0.0026 - st.velRotX) * 0.04;
          st.velRotY *= 0.94;
          st.rotY = Math.max(-1.15, Math.min(1.15, st.rotY));
        }

        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.useProgram(program);

        gl.bindBuffer(gl.ARRAY_BUFFER, bufA);
        gl.enableVertexAttribArray(aPosA);
        gl.vertexAttribPointer(aPosA, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, bufB);
        gl.enableVertexAttribArray(aPosB);
        gl.vertexAttribPointer(aPosB, 3, gl.FLOAT, false, 0, 0);

        gl.bindBuffer(gl.ARRAY_BUFFER, bufSeed);
        gl.enableVertexAttribArray(aSeed);
        gl.vertexAttribPointer(aSeed, 3, gl.FLOAT, false, 0, 0);

        gl.uniform1f(uTime, simTime);
        gl.uniform1f(uMorph, st.morph);
        gl.uniform2f(uRot, st.rotX, st.rotY);
        gl.uniform2f(uMouse, st.mouseX, st.mouseY);
        gl.uniform1f(uMouseActive, st.mouseActive);
        gl.uniform1f(uImplode, st.implode);
        gl.uniform1f(uBurst, st.burst);
        gl.uniform1f(uTurbulence, st.turbulence);
        gl.uniform1f(uDpr, dpr);
        gl.uniform2f(uRes, canvas.width, canvas.height);

        gl.drawArrays(gl.POINTS, 0, PARTICLE_COUNT);
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      gl.deleteBuffer(bufA);
      gl.deleteBuffer(bufB);
      gl.deleteBuffer(bufSeed);
      gl.deleteProgram(program);
    };
  }, []);

  const handleShapeSelect = (id: ShapeId) => {
    setActiveShape(id);
    triggerShapeRef.current(id);
  };

  const updateMouseNdc = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    stateRef.current.mouseX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    stateRef.current.mouseY = 1 - ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('.particle-dock')) return;
    const st = stateRef.current;
    st.dragging = true;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
    st.implodeTarget = 1;
    setPressing(true);
    updateMouseNdc(e);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = stateRef.current;
    st.mouseTargetActive = 1;
    updateMouseNdc(e);
    if (!st.dragging) return;
    const dx = e.clientX - st.lastX;
    const dy = e.clientY - st.lastY;
    st.rotX += dx * 0.0065;
    st.rotY = Math.max(-1.15, Math.min(1.15, st.rotY + dy * 0.0055));
    st.velRotX = dx * 0.0018;
    st.velRotY = dy * 0.0014;
    st.lastX = e.clientX;
    st.lastY = e.clientY;
  };

  const handlePointerUp = () => {
    const st = stateRef.current;
    if (!st.dragging) return;
    st.dragging = false;
    st.implodeTarget = 0;
    st.burst = 0.95; // Release supernova shockwave!
    setPressing(false);
  };

  const activeInfo = SHAPES.find((s) => s.id === activeShape) ?? SHAPES[0];

  return (
    <section ref={sectionRef} id="particles" className="particle-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 02 / 22,000 GPU 粒子变形场 · PARTICLE MORPH</div>
            <h2 className="specimen-title">
              3D 星尘奇点 <span className="serif-italic">Singularity</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯 GPU 顶点着色器驱动 22,000 颗星尘粒子实时螺旋变形：滑动触发 3D 漩涡排斥，按住画布蓄力坍缩、松手释放超新星冲击波，拖拽即可 360° 轨道环视。
          </p>
        </div>

        <div
          className={`particle-stage ${pressing ? 'pressing' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={() => {
            stateRef.current.mouseTargetActive = 0;
          }}
        >
          <canvas ref={canvasRef} className="particle-canvas" aria-hidden="true" />

          <div className="particle-hud-top">
            <span className="particle-chip">
              <Sparkles size={12} color="#ff5b37" />
              {PARTICLE_COUNT.toLocaleString()} 颗 GPU 粒子 · 加法光晕
            </span>
            <span className="particle-chip">
              {pressing ? '奇点蓄力坍缩中 — 松开引爆超新星！' : activeInfo.desc}
            </span>
          </div>

          <div className="particle-dock">
            <div className="shape-tabs" role="tablist" aria-label="3D Particle Sculptures">
              {SHAPES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={s.id === activeShape}
                  className={`shape-btn ${s.id === activeShape ? 'active' : ''}`}
                  onClick={() => handleShapeSelect(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <div className="particle-sliders">
              <label className="slider-field">
                <span>扰动强度</span>
                <input
                  type="range"
                  min={0}
                  max={2.4}
                  step={0.1}
                  value={turbulence}
                  onChange={(e) => setTurbulence(Number(e.target.value))}
                  aria-label="扰动强度"
                />
                <span>{turbulence.toFixed(1)}</span>
              </label>

              <button type="button" className="shockwave-btn" onClick={triggerShockwave}>
                <Zap size={13} />
                释放冲击波
              </button>
            </div>
          </div>
        </div>

        <div className="particle-hint-row">
          <span>INTERACTION: 悬停产生 3D 漩涡排斥 · 拖拽旋转视角 · 长按坍缩 / 松手冲击波</span>
          <span>CPU OVERHEAD &lt; 0.1ms · 100% VERTEX SHADER MORPHING</span>
        </div>
      </div>
    </section>
  );
}
