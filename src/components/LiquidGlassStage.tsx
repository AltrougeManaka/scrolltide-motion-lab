import { useEffect, useRef, useState } from 'react';
import './LiquidGlassStage.css';

type LensMode = 'glass' | 'ripple' | 'prism';

const WORD_PRESETS = ['LIQUID OPTICS', 'SCROLLTIDE', 'GEMINI NEON', '60FPS CRAFT'];

const GLASS_VERT = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const GLASS_FRAG = `
precision highp float;
varying vec2 v_uv;
uniform sampler2D u_tex;
uniform vec2 u_res;
uniform vec2 u_mouse;
uniform float u_mouseVel;
uniform float u_time;
uniform int u_mode;
uniform float u_strength;
uniform vec4 u_ripples[6]; // xy = pos, z = startTime, w = amp

vec3 sampleChromatic(vec2 uv, vec2 dir, float disp) {
  vec2 cUv = clamp(uv, 0.002, 0.998);
  float r = texture2D(u_tex, clamp(cUv + dir * disp, 0.002, 0.998)).r;
  float g = texture2D(u_tex, cUv).g;
  float b = texture2D(u_tex, clamp(cUv - dir * disp, 0.002, 0.998)).b;
  return vec3(r, g, b);
}

void main() {
  vec2 uv = vec2(v_uv.x, 1.0 - v_uv.y);
  float aspect = u_res.x / max(1.0, u_res.y);
  vec2 m = vec2(u_mouse.x, 1.0 - u_mouse.y);

  vec2 delta = uv - m;
  vec2 deltaAspect = vec2(delta.x * aspect, delta.y);
  float dist = length(deltaAspect);

  vec3 col = texture2D(u_tex, uv).rgb;

  if (u_mode == 0) {
    // 0: Apple/Scrolltide-grade Liquid Glass Spherical Lens
    float radius = 0.24 * (0.8 + u_strength * 0.28);
    if (dist < radius) {
      float normR = dist / radius;
      float dome = sqrt(max(0.0, 1.0 - normR * normR));
      // Snell-like convex refraction pulls pixels inward near center, bends sharply at bevel
      float refractAmt = mix(0.28, -0.18, pow(normR, 2.2)) * u_strength;
      vec2 offset = delta * refractAmt;
      vec2 dir = normalize(delta + vec2(0.0001));

      // Chromatic dispersion strongest along glass bevel edge
      float disp = pow(normR, 2.6) * 0.014 * u_strength;
      col = sampleChromatic(uv - offset, dir, disp);

      // Subtle inner glass tint + top-left specular crescent highlight
      vec3 normal = normalize(vec3(deltaAspect / radius, dome));
      vec3 lightDir = normalize(vec3(-0.55, -0.65, 0.8));
      float spec = pow(max(dot(normal, lightDir), 0.0), 28.0);
      float rim = pow(normR, 5.0);

      col += vec3(0.95, 0.98, 1.0) * spec * 0.48;
      col += mix(vec3(1.0, 0.42, 0.22), vec3(0.32, 0.82, 1.0), uv.x) * rim * 0.42;
      col += vec3(0.04, 0.06, 0.08) * (1.0 - dome) * 0.35;
    } else {
      // Soft contact shadow right outside glass rim
      float shadow = exp(-max(0.0, dist - radius) * 32.0) * 0.35;
      col *= (1.0 - shadow);
    }
  } else if (u_mode == 1) {
    // 1: Interactive Expanding Kinetic Ripples
    vec2 totalDisp = vec2(0.0);
    float highlight = 0.0;

    // Continuous subtle cursor wake
    float wake = exp(-dist * 7.5) * (0.015 + u_mouseVel * 0.03) * u_strength;
    totalDisp += normalize(delta + 0.0001) * sin(dist * 46.0 - u_time * 7.5) * wake;

    for (int i = 0; i < 6; i++) {
      vec4 rp = u_ripples[i];
      float age = u_time - rp.z;
      if (age > 0.0 && age < 2.6 && rp.w > 0.01) {
        vec2 rCenter = vec2(rp.x, 1.0 - rp.y);
        vec2 rd = uv - rCenter;
        float rDist = length(vec2(rd.x * aspect, rd.y));
        float waveRadius = age * 0.52;
        float ring = exp(-pow((rDist - waveRadius) * 18.0, 2.0));
        float decay = exp(-age * 1.35) * rp.w;
        float osc = sin((rDist - waveRadius) * 58.0);
        vec2 dir = normalize(rd + vec2(0.0001));
        totalDisp += dir * ring * osc * 0.034 * decay * u_strength;
        highlight += ring * abs(osc) * decay * 0.25;
      }
    }

    vec2 dispDir = normalize(totalDisp + vec2(0.0001));
    float dispMag = length(totalDisp);
    col = sampleChromatic(uv + totalDisp, dispDir, dispMag * 0.45);
    col += vec3(0.95, 0.98, 1.0) * highlight;
  } else {
    // 2: Kinetic Slit-Scan Optical Prism
    float bands = 32.0;
    float bandId = floor(uv.y * bands);
    float bandPhase = sin(bandId * 1.35 + u_time * 2.2);
    float prox = exp(-abs(uv.y - m.y) * 5.2);
    float shift = (0.014 + u_mouseVel * 0.055) * prox * bandPhase * u_strength;
    float edgeGlow = smoothstep(0.45, 0.98, prox) * abs(bandPhase) * 0.14;
    col = sampleChromatic(uv + vec2(shift, 0.0), vec2(1.0, 0.0), abs(shift) * 0.9 + 0.003 * prox);
    col += mix(vec3(1.0, 0.36, 0.2), vec3(0.22, 0.78, 0.98), fract(bandId * 0.17)) * edgeGlow;
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

function renderPosterToCanvas(text: string): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = 1600;
  off.height = 900;
  const ctx = off.getContext('2d')!;

  // Rich obsidian architectural poster background
  const bgGrad = ctx.createRadialGradient(540, 320, 60, 800, 450, 980);
  bgGrad.addColorStop(0, '#181d28');
  bgGrad.addColorStop(0.55, '#0c0f15');
  bgGrad.addColorStop(1, '#07080b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 1600, 900);

  // Architectural coordinate grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let x = 80; x < 1600; x += 80) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 900);
    ctx.stroke();
  }
  for (let y = 80; y < 900; y += 80) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1600, y);
    ctx.stroke();
  }

  // Luminous vermilion & glacier geometric spheres behind type
  const orb1 = ctx.createRadialGradient(1180, 290, 20, 1180, 290, 320);
  orb1.addColorStop(0, 'rgba(255, 91, 55, 0.85)');
  orb1.addColorStop(0.5, 'rgba(245, 158, 11, 0.25)');
  orb1.addColorStop(1, 'rgba(255, 91, 55, 0)');
  ctx.fillStyle = orb1;
  ctx.fillRect(800, 0, 800, 650);

  const orb2 = ctx.createRadialGradient(380, 650, 20, 380, 650, 340);
  orb2.addColorStop(0, 'rgba(56, 189, 248, 0.65)');
  orb2.addColorStop(0.55, 'rgba(16, 185, 129, 0.16)');
  orb2.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = orb2;
  ctx.fillRect(0, 260, 780, 640);

  // Precision calibration rings
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(800, 450, 320, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([6, 10]);
  ctx.beginPath();
  ctx.arc(800, 450, 220, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Editorial corner annotations
  ctx.fillStyle = 'rgba(244, 245, 247, 0.62)';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText('OPTICAL SPECIMEN // 07', 74, 88);
  ctx.fillText('REFRACTIVE INDEX n = 1.52', 1200, 88);
  ctx.fillText('CHROMATIC DISPERSION LAB', 74, 836);
  ctx.fillText('MOVE CURSOR · CLICK FOR RIPPLE', 1125, 836);

  // Accent bar
  ctx.fillStyle = '#ff5b37';
  ctx.fillRect(74, 108, 96, 4);

  // Huge bold centerpiece typography
  const display = (text.trim() || 'LIQUID OPTICS').toUpperCase();
  const fontSize = display.length > 14 ? 112 : display.length > 10 ? 144 : 178;
  ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // Subtle layered ghost outline above and below
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 2;
  ctx.strokeText(display, 800, 290);
  ctx.strokeText(display, 800, 610);

  // Crisp main solid typography
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(display, 800, 452);

  // Crisp subtitle pill strip
  ctx.font = 'italic 400 38px "Instrument Serif", Georgia, serif';
  ctx.fillStyle = 'rgba(244, 245, 247, 0.78)';
  ctx.fillText('Real-time WebGL Snell Refraction & RGB Chromatic Aberration', 800, 545);

  return off;
}

export function LiquidGlassStage() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [mode, setMode] = useState<LensMode>('glass');
  const [posterText, setPosterText] = useState('LIQUID OPTICS');
  const [strength, setStrength] = useState(1.1);

  const modeRef = useRef<LensMode>('glass');
  modeRef.current = mode;
  const strengthRef = useRef(1.1);
  strengthRef.current = strength;

  const texUpdateRef = useRef<(txt: string) => void>(() => {});
  const rippleDropRef = useRef<(x: number, y: number, amp?: number) => void>(() => {});
  const mouseRef = useRef({ tx: 0.5, ty: 0.5, x: 0.5, y: 0.5, vel: 0, inView: true, dirty: true });

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        mouseRef.current.inView = entries[0]?.isIntersecting ?? false;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'high-performance' });
    if (!gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        console.warn('Glass shader error:', gl.getShaderInfoLog(s));
        gl.deleteShader(s);
        return null;
      }
      return s;
    };

    const vs = compile(gl.VERTEX_SHADER, GLASS_VERT);
    const fs = compile(gl.FRAGMENT_SHADER, GLASS_FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const tex = gl.createTexture();
    const uploadPoster = (txt: string) => {
      const off = renderPosterToCanvas(txt);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, off);
      mouseRef.current.dirty = true;
    };
    uploadPoster(posterText);
    texUpdateRef.current = uploadPoster;

    const ripples = new Float32Array(6 * 4);
    let rippleIdx = 0;
    let simTime = 0;

    rippleDropRef.current = (x: number, y: number, amp = 1.0) => {
      const base = rippleIdx * 4;
      ripples[base] = x;
      ripples[base + 1] = y;
      ripples[base + 2] = simTime;
      ripples[base + 3] = amp;
      rippleIdx = (rippleIdx + 1) % 6;
    };

    const aPos = gl.getAttribLocation(prog, 'a_pos');
    const uTex = gl.getUniformLocation(prog, 'u_tex');
    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uMouse = gl.getUniformLocation(prog, 'u_mouse');
    const uMouseVel = gl.getUniformLocation(prog, 'u_mouseVel');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uMode = gl.getUniformLocation(prog, 'u_mode');
    const uStrength = gl.getUniformLocation(prog, 'u_strength');
    const uRipples = gl.getUniformLocation(prog, 'u_ripples');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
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

    let lastNow = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const m = mouseRef.current;

      if (m.inView || m.dirty) {
        m.dirty = false;
        simTime += dt;
        m.x += (m.tx - m.x) * 0.14;
        m.y += (m.ty - m.y) * 0.14;
        m.vel *= 0.9;

        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.uniform1i(uTex, 0);
        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform2f(uMouse, m.x, m.y);
        gl.uniform1f(uMouseVel, m.vel);
        gl.uniform1f(uTime, simTime);
        gl.uniform1i(uMode, modeRef.current === 'glass' ? 0 : modeRef.current === 'ripple' ? 1 : 2);
        gl.uniform1f(uStrength, strengthRef.current);
        gl.uniform4fv(uRipples, ripples);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      gl.deleteTexture(tex);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
    };
  }, []);

  useEffect(() => {
    texUpdateRef.current(posterText);
  }, [posterText]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = 1 - (e.clientY - rect.top) / Math.max(1, rect.height);
    const m = mouseRef.current;
    m.vel = Math.min(2.0, m.vel + Math.hypot(nx - m.tx, ny - m.ty) * 14);
    m.tx = Math.min(1, Math.max(0, nx));
    m.ty = Math.min(1, Math.max(0, ny));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = 1 - (e.clientY - rect.top) / Math.max(1, rect.height);
    rippleDropRef.current(nx, ny, 1.25);
  };

  return (
    <section ref={sectionRef} id="glass" className="glass-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 03 / WebGL 液态光学玻璃 · LIQUID GLASS</div>
            <h2 className="specimen-title">
              液态色散玻璃 <span className="serif-italic">Liquid Glass</span>
            </h2>
          </div>
          <p className="specimen-desc">
            将动态排版海报实时喂入 WebGL 采样纹理，用片元着色器模拟球面光学折射、边缘 RGB 色散与点击扩散水波；还能直接在下方改字实时玩折射。
          </p>
        </div>

        <div className="glass-toolbar">
          <div className="mode-pills" role="tablist" aria-label="Optical Lens Mode">
            {(
              [
                ['glass', '球面液态玻璃 · Glass Lens'],
                ['ripple', '点击扩散水波 · Kinetic Ripple'],
                ['prism', '速度狭缝棱镜 · Prism Slit'],
              ] as [LensMode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={mode === m}
                className={`mode-pill ${mode === m ? 'active' : ''}`}
                onClick={() => {
                  setMode(m);
                  if (m === 'ripple') {
                    rippleDropRef.current(0.5, 0.5, 1.2);
                  }
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="glass-text-controls">
            <input
              type="text"
              className="glass-input"
              value={posterText}
              maxLength={18}
              onChange={(e) => setPosterText(e.target.value)}
              placeholder="输入任意文字实时折射..."
              aria-label="Custom poster headline"
            />
            {WORD_PRESETS.map((w) => (
              <button
                key={w}
                type="button"
                className="dock-icon-btn"
                onClick={() => setPosterText(w)}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        <div
          className="glass-stage"
          onPointerMove={handlePointerMove}
          onPointerDown={handlePointerDown}
        >
          <canvas ref={canvasRef} className="glass-canvas" aria-hidden="true" />
        </div>

        <div className="glass-footer">
          <span>
            {mode === 'glass'
              ? '移动鼠标推动液态玻璃球面透镜，观察边缘 RGB 光学色散'
              : mode === 'ripple'
                ? '在画面任意处连续点击，释放最多 6 道叠加冲击水波'
                : '快速上下/左右甩动指针，激发速度感应棱镜狭缝色散'}
          </span>
          <label className="slider-field">
            <span>折射强度</span>
            <input
              type="range"
              min={0.4}
              max={2.0}
              step={0.1}
              value={strength}
              onChange={(e) => setStrength(Number(e.target.value))}
              aria-label="折射强度"
            />
            <span>{strength.toFixed(1)}x</span>
          </label>
        </div>
      </div>
    </section>
  );
}
