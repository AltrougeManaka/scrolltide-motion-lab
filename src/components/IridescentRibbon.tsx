import { useCallback, useEffect, useRef, useState } from 'react';
import { Activity, Pause, Play, RotateCcw, Sparkles, Waves } from 'lucide-react';
import './IridescentRibbon.css';

type SilkColorwayId = 'titanium' | 'abyssal' | 'molten' | 'pearl';

type Vec3 = readonly [number, number, number];

interface SilkColorway {
  id: SilkColorwayId;
  name: string;
  en: string;
  swatch: string;
  accent: string;
  isLight: boolean;
  valley: Vec3;
  midtone: Vec3;
  ridge: Vec3;
  rimTint: Vec3;
  filmBias: Vec3;
  filmAmp: Vec3;
  filmFreq: Vec3;
  filmPhase: Vec3;
  filmStrength: number;
}

const SILK_COLORWAYS: readonly SilkColorway[] = [
  {
    id: 'titanium',
    name: '钛银虹彩流光',
    en: 'Titanium Iridescent',
    swatch: '#94a3b8',
    accent: '#38bdf8',
    isLight: false,
    valley: [0.032, 0.038, 0.052],
    midtone: [0.22, 0.25, 0.30],
    ridge: [0.76, 0.81, 0.88],
    rimTint: [0.68, 0.88, 1.0],
    filmBias: [0.58, 0.62, 0.68],
    filmAmp: [0.34, 0.30, 0.32],
    filmFreq: [1.0, 1.0, 1.0],
    filmPhase: [0.02, 0.14, 0.28],
    filmStrength: 0.72,
  },
  {
    id: 'abyssal',
    name: '深海蓝金丝绸',
    en: 'Abyssal Blue Gold',
    swatch: '#f59e0b',
    accent: '#f59e0b',
    isLight: false,
    valley: [0.014, 0.036, 0.072],
    midtone: [0.045, 0.21, 0.34],
    ridge: [0.26, 0.56, 0.72],
    rimTint: [1.0, 0.78, 0.34],
    filmBias: [0.56, 0.54, 0.44],
    filmAmp: [0.42, 0.32, 0.28],
    filmFreq: [0.85, 0.95, 1.1],
    filmPhase: [0.0, 0.12, 0.42],
    filmStrength: 0.64,
  },
  {
    id: 'molten',
    name: '熔岩琥珀绸缎',
    en: 'Molten Amber',
    swatch: '#ff5b37',
    accent: '#ff5b37',
    isLight: false,
    valley: [0.055, 0.024, 0.018],
    midtone: [0.42, 0.14, 0.06],
    ridge: [0.96, 0.52, 0.18],
    rimTint: [1.0, 0.84, 0.46],
    filmBias: [0.74, 0.48, 0.24],
    filmAmp: [0.26, 0.28, 0.20],
    filmFreq: [0.9, 1.0, 1.1],
    filmPhase: [0.0, 0.08, 0.22],
    filmStrength: 0.56,
  },
  {
    id: 'pearl',
    name: '珍珠雾白丝绸',
    en: 'Pearl Alabaster',
    swatch: '#e2e8f0',
    accent: '#0ea5e9',
    isLight: true,
    valley: [0.64, 0.68, 0.74],
    midtone: [0.84, 0.86, 0.90],
    ridge: [0.98, 0.985, 0.995],
    rimTint: [0.74, 0.90, 0.98],
    filmBias: [0.82, 0.84, 0.87],
    filmAmp: [0.16, 0.15, 0.16],
    filmFreq: [1.05, 1.0, 0.95],
    filmPhase: [0.05, 0.20, 0.36],
    filmStrength: 0.62,
  },
];

function getColorway(id: SilkColorwayId): SilkColorway {
  return SILK_COLORWAYS.find((c) => c.id === id) ?? SILK_COLORWAYS[0];
}

const VERTEX_SHADER_SRC = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SHADER_SRC = `
precision highp float;

uniform vec2 u_res;
uniform float u_time;
uniform float u_folds;
uniform float u_fresnel;
uniform vec2 u_mouse;
uniform float u_mouseEnergy;
uniform vec4 u_ripples[6];

uniform vec3 u_valley;
uniform vec3 u_midtone;
uniform vec3 u_ridge;
uniform vec3 u_rimTint;
uniform vec3 u_filmBias;
uniform vec3 u_filmAmp;
uniform vec3 u_filmFreq;
uniform vec3 u_filmPhase;
uniform float u_filmStrength;
uniform float u_isLight;

const float TAU = 6.28318530718;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

// Quintic C2-continuous smooth value noise (zero normal-map grid artifacts)
float smoothNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * smoothNoise(p);
    p = rot * p * 2.02 + vec2(17.1, 9.3);
    a *= 0.5;
  }
  return v;
}

// Sculptural 3D domain-warped liquid silk heightfield + interactive wave rings
float silkHeight(vec2 p, float t, out vec2 warpVec) {
  float freq = 0.85 + 0.55 * u_folds;
  vec2 sp = p * vec2(1.15, 1.28) * freq;

  // Stage 1 domain warp: slow hydrodynamic silk current
  vec2 q = vec2(
    fbm(sp + vec2(t * 0.16, -t * 0.11)),
    fbm(sp + vec2(-t * 0.13 + 5.2, t * 0.15 + 1.3))
  );

  // Stage 2 domain warp: fluid drapery folding
  vec2 r = vec2(
    fbm(sp + 2.05 * q + vec2(1.7, 9.2) + vec2(t * 0.14, -t * 0.09)),
    fbm(sp + 2.05 * q + vec2(8.3, 2.8) + vec2(-t * 0.11, t * 0.12))
  );
  warpVec = r;

  // Broad sweeping satin ribbon folds
  float foldPhase1 = sp.x * 2.15 + sp.y * 1.05 + q.x * 3.1 + r.y * 2.1 - t * 0.42;
  float foldPhase2 = sp.x * 1.25 - sp.y * 2.25 + r.x * 3.4 - q.y * 1.9 + t * 0.34;
  float ribbon1 = sin(foldPhase1);
  float ribbon2 = cos(foldPhase2);

  // Smooth velvet pleat shaping (taut crests, plush rounded troughs)
  float primarySilk = 0.52 * ribbon1 + 0.34 * ribbon2;
  float finePleats = 0.16 * sin(foldPhase1 * (1.85 + 0.65 * u_folds) + r.x * 2.2);
  float microWave = 0.09 * cos(foldPhase2 * (2.3 + 0.5 * u_folds) - q.x * 1.7);

  float h = primarySilk + finePleats + microWave + (r.x - 0.5) * 0.48;

  // Continuous magnetic cursor wake
  vec2 dm = p - u_mouse;
  float distM = length(dm);
  float wake = exp(-distM * distM * 5.8) * sin(distM * 14.0 - t * 4.5) * 0.24 * u_mouseEnergy;
  float cursorLift = exp(-distM * distM * 7.5) * 0.22 * u_mouseEnergy;
  h += wake + cursorLift;

  // Propagating concentric pointer ripple waves (6 slots)
  for (int i = 0; i < 6; i++) {
    vec4 rp = u_ripples[i];
    float age = t - rp.z;
    if (rp.w > 0.001 && age > 0.0 && age < 4.5) {
      float dist = length(p - rp.xy);
      float waveFront = age * 0.82;
      float dw = (dist - waveFront) * 5.4;
      float band = exp(-(dw * dw));
      float decay = exp(-age * 0.92) * rp.w;
      h += sin((dist - waveFront) * 24.0) * band * decay * 0.42;
    }
  }

  return h;
}

vec3 thinFilmColor(float phase) {
  return clamp(u_filmBias + u_filmAmp * cos(TAU * (u_filmFreq * phase + u_filmPhase)), 0.0, 1.0);
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;

  float t = u_time;
  float eps = 0.0085;

  vec2 warpC, warpDummy;
  float hC = silkHeight(p, t, warpC);
  float hL = silkHeight(p - vec2(eps, 0.0), t, warpDummy);
  float hR = silkHeight(p + vec2(eps, 0.0), t, warpDummy);
  float hD = silkHeight(p - vec2(0.0, eps), t, warpDummy);
  float hU = silkHeight(p + vec2(0.0, eps), t, warpDummy);

  // Sculptural 3D surface normal from central differences
  float relief = 0.34 + 0.12 * u_folds;
  vec3 N = normalize(vec3((hL - hR) * relief / (2.0 * eps), (hD - hU) * relief / (2.0 * eps), 1.0));
  vec3 V = normalize(vec3(-p * 0.42, 1.0));

  // Studio 3-point softbox lighting rig (subtle breathing sweep)
  vec3 L1 = normalize(vec3(-0.58 + 0.14 * sin(t * 0.25), 0.62, 0.72));
  vec3 L2 = normalize(vec3(0.68, -0.42 + 0.12 * cos(t * 0.22), 0.56));
  vec3 L3 = normalize(vec3(0.08 * sin(t * 0.31), 0.88, 0.44));

  float ndv = max(dot(N, V), 0.001);
  float ndl1 = max(dot(N, L1), 0.0);
  float ndl2 = max(dot(N, L2), 0.0);
  float ndl3 = max(dot(N, L3), 0.0);

  vec3 H1 = normalize(L1 + V);
  vec3 H2 = normalize(L2 + V);
  vec3 H3 = normalize(L3 + V);

  // Dual-lobe silk specular (broad satin velvet sheen + crisp metallic ridge glint)
  float satinSpec1 = pow(max(dot(N, H1), 0.0), 18.0);
  float crispSpec1 = pow(max(dot(N, H1), 0.0), 76.0);
  float satinSpec2 = pow(max(dot(N, H2), 0.0), 14.0);
  float crispSpec2 = pow(max(dot(N, H2), 0.0), 58.0);
  float zenithStrip = pow(max(dot(N, H3), 0.0), 34.0);

  // Physically-inspired Schlick Fresnel grazing highlight
  float fresnelBase = pow(clamp(1.0 - ndv, 0.0, 1.0), 2.85);
  float fresnel = fresnelBase * (0.45 + 0.75 * u_fresnel);

  // Base velvet drapery tonal mapping (deep valley -> mid satin -> taut ridge)
  float elevation = clamp(hC * 0.44 + 0.50, 0.0, 1.0);
  vec3 baseAlbedo = mix(u_valley, u_midtone, smoothstep(0.08, 0.62, elevation));
  baseAlbedo = mix(baseAlbedo, u_ridge, smoothstep(0.54, 0.96, elevation));

  // Subtle anisotropic micro-weave modulation along silk ridges
  float weave = 0.96 + 0.04 * sin((p.x * 90.0 + p.y * 55.0 + hC * 12.0));
  baseAlbedo *= weave;

  // Optical thin-film interference shift governed by grazing angle & fold thickness
  float filmPhase = (1.0 - ndv) * 1.45 + elevation * 0.55 + warpC.x * 0.38 - t * 0.04;
  vec3 filmCol = thinFilmColor(filmPhase);

  // Combine diffuse satin shading + directional specular + thin-film rim iridescence
  float diffuseLit = 0.28 + 0.64 * ndl1 + 0.30 * ndl2 + 0.16 * ndl3;
  vec3 col = baseAlbedo * diffuseLit;

  // Satin sheen (blends metallic ridge tone with thin-film iridescence)
  vec3 sheenTint = mix(u_ridge, filmCol, u_filmStrength);
  col += sheenTint * (satinSpec1 * 0.56 + satinSpec2 * 0.34 + zenithStrip * 0.24) * (0.62 + 0.48 * u_fresnel);

  // Sharp metallic ridge highlights
  vec3 highlightTint = mix(vec3(1.0), u_rimTint, 0.38);
  col += highlightTint * (crispSpec1 * 0.92 + crispSpec2 * 0.45) * (0.55 + 0.55 * u_fresnel);

  // Grazing Fresnel iridescent rim glow
  vec3 rimColor = mix(u_rimTint, filmCol, 0.62 * u_filmStrength);
  col += rimColor * fresnel * (u_isLight > 0.5 ? 0.42 : 0.88);

  // Subtle ambient occlusion in deep drapery creases
  float creaseAO = smoothstep(-0.95, 0.35, hC);
  col *= mix(u_isLight > 0.5 ? 0.84 : 0.62, 1.06, creaseAO);

  // Filmic ACES-like tone mapping (smooth satin roll-off, zero harsh clipping)
  if (u_isLight < 0.5) {
    col = (col * (2.45 * col + 0.04)) / (col * (2.38 * col + 0.58) + 0.14);
  } else {
    // Preserve airy pearl alabaster brightness while keeping silk folds sculptural
    col = col / (0.86 + col * 0.32);
    col = mix(col, smoothstep(0.0, 1.0, col), 0.18);
  }

  col = pow(clamp(col, 0.0, 1.0), vec3(0.97));

  // Subtle studio vignette + 8-bit anti-banding grain
  float vig = smoothstep(1.38, 0.22, length(p * vec2(0.68, 0.96)));
  col *= mix(u_isLight > 0.5 ? 0.91 : 0.72, 1.02, vig);

  float dither = (hash21(gl_FragCoord.xy + fract(t) * 64.0) - 0.5) / 255.0;
  col += dither;

  // Frame softness at extreme borders
  float border = smoothstep(0.0, 0.04, uv.x) * smoothstep(1.0, 0.96, uv.x) *
                 smoothstep(0.0, 0.04, uv.y) * smoothstep(1.0, 0.96, uv.y);
  col *= mix(0.92, 1.0, border);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  src: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function IridescentRibbon() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inViewRef = useRef(true);

  const [colorwayId, setColorwayId] = useState<SilkColorwayId>('titanium');
  const [flowSpeed, setFlowSpeed] = useState(0.9);
  const [foldDetail, setFoldDetail] = useState(1.25);
  const [fresnelGloss, setFresnelGloss] = useState(1.15);
  const [paused, setPaused] = useState(false);
  const [engineMode, setEngineMode] = useState<'webgl' | 'fallback'>('webgl');
  const [fpsDisplay, setFpsDisplay] = useState(60);

  const activeColorway = getColorway(colorwayId);

  const stateRef = useRef({
    colorway: activeColorway,
    flowSpeed: 0.9,
    foldDetail: 1.25,
    fresnelGloss: 1.15,
    paused: false,
    simTime: 1.6,
    mouseX: 0,
    mouseY: 0,
    targetMouseX: 0,
    targetMouseY: 0,
    mouseEnergy: 0,
    rippleCursor: 0,
    // 6 ripples * 4 floats (x, y, startTime, amp)
    ripples: new Float32Array(24),
  });

  useEffect(() => {
    stateRef.current.colorway = activeColorway;
    stateRef.current.flowSpeed = flowSpeed;
    stateRef.current.foldDetail = foldDetail;
    stateRef.current.fresnelGloss = fresnelGloss;
    stateRef.current.paused = paused;
  }, [activeColorway, flowSpeed, foldDetail, fresnelGloss, paused]);

  const spawnRipple = useCallback((aspectX: number, aspectY: number, amp = 1.0) => {
    const st = stateRef.current;
    const idx = (st.rippleCursor % 6) * 4;
    st.ripples[idx] = aspectX;
    st.ripples[idx + 1] = aspectY;
    st.ripples[idx + 2] = st.simTime;
    st.ripples[idx + 3] = amp;
    st.rippleCursor += 1;
  }, []);

  const triggerCenterRipple = useCallback(() => {
    const jitterX = (Math.random() - 0.5) * 0.45;
    const jitterY = (Math.random() - 0.5) * 0.25;
    spawnRipple(jitterX, jitterY, 1.15);
  }, [spawnRipple]);

  const resetDefaults = useCallback(() => {
    setFlowSpeed(0.9);
    setFoldDetail(1.25);
    setFresnelGloss(1.15);
    setPaused(false);
    spawnRipple(0, 0, 0.9);
  }, [spawnRipple]);

  useEffect(() => {
    const sectionEl = sectionRef.current;
    const stageEl = stageRef.current;
    const canvas = canvasRef.current;
    if (!sectionEl || !stageEl || !canvas) return;

    let rafId = 0;
    let disposed = false;

    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.04 }
    );
    io.observe(sectionEl);

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });

    let program: WebGLProgram | null = null;
    let vs: WebGLShader | null = null;
    let fs: WebGLShader | null = null;
    let quadBuf: WebGLBuffer | null = null;
    let useWebGL = false;
    let aPos = -1;

    let uRes: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uFolds: WebGLUniformLocation | null = null;
    let uFresnel: WebGLUniformLocation | null = null;
    let uMouse: WebGLUniformLocation | null = null;
    let uMouseEnergy: WebGLUniformLocation | null = null;
    let uRipples: WebGLUniformLocation | null = null;
    let uValley: WebGLUniformLocation | null = null;
    let uMidtone: WebGLUniformLocation | null = null;
    let uRidge: WebGLUniformLocation | null = null;
    let uRimTint: WebGLUniformLocation | null = null;
    let uFilmBias: WebGLUniformLocation | null = null;
    let uFilmAmp: WebGLUniformLocation | null = null;
    let uFilmFreq: WebGLUniformLocation | null = null;
    let uFilmPhase: WebGLUniformLocation | null = null;
    let uFilmStrength: WebGLUniformLocation | null = null;
    let uIsLight: WebGLUniformLocation | null = null;

    if (gl) {
      vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
      fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
      if (vs && fs) {
        program = gl.createProgram();
        if (program) {
          gl.attachShader(program, vs);
          gl.attachShader(program, fs);
          gl.linkProgram(program);
          if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
            quadBuf = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
            gl.bufferData(
              gl.ARRAY_BUFFER,
              new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
              gl.STATIC_DRAW
            );
            aPos = gl.getAttribLocation(program, 'a_pos');
            uRes = gl.getUniformLocation(program, 'u_res');
            uTime = gl.getUniformLocation(program, 'u_time');
            uFolds = gl.getUniformLocation(program, 'u_folds');
            uFresnel = gl.getUniformLocation(program, 'u_fresnel');
            uMouse = gl.getUniformLocation(program, 'u_mouse');
            uMouseEnergy = gl.getUniformLocation(program, 'u_mouseEnergy');
            uRipples =
              gl.getUniformLocation(program, 'u_ripples') ??
              gl.getUniformLocation(program, 'u_ripples[0]');
            uValley = gl.getUniformLocation(program, 'u_valley');
            uMidtone = gl.getUniformLocation(program, 'u_midtone');
            uRidge = gl.getUniformLocation(program, 'u_ridge');
            uRimTint = gl.getUniformLocation(program, 'u_rimTint');
            uFilmBias = gl.getUniformLocation(program, 'u_filmBias');
            uFilmAmp = gl.getUniformLocation(program, 'u_filmAmp');
            uFilmFreq = gl.getUniformLocation(program, 'u_filmFreq');
            uFilmPhase = gl.getUniformLocation(program, 'u_filmPhase');
            uFilmStrength = gl.getUniformLocation(program, 'u_filmStrength');
            uIsLight = gl.getUniformLocation(program, 'u_isLight');
            useWebGL = true;
          }
        }
      }
    }

    setEngineMode(useWebGL ? 'webgl' : 'fallback');
    const ctx2d = useWebGL ? null : canvas.getContext('2d');

    const syncSize = () => {
      const rect = stageEl.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    syncSize();

    const ro = new ResizeObserver(syncSize);
    ro.observe(stageEl);

    const toShaderCoords = (clientX: number, clientY: number): [number, number] => {
      const rect = stageEl.getBoundingClientRect();
      if (rect.height <= 0) return [0, 0];
      const px = (clientX - rect.left - rect.width * 0.5) / rect.height;
      const py = -(clientY - rect.top - rect.height * 0.5) / rect.height;
      return [px, py];
    };

    let lastRippleSpawn = 0;

    const onPointerMove = (e: PointerEvent) => {
      const [sx, sy] = toShaderCoords(e.clientX, e.clientY);
      const st = stateRef.current;
      st.targetMouseX = sx;
      st.targetMouseY = sy;
      st.mouseEnergy = Math.min(1.0, st.mouseEnergy + 0.35);

      const now = performance.now();
      if (e.buttons > 0 && now - lastRippleSpawn > 160) {
        lastRippleSpawn = now;
        spawnRipple(sx, sy, 0.78);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const [sx, sy] = toShaderCoords(e.clientX, e.clientY);
      const st = stateRef.current;
      st.targetMouseX = sx;
      st.targetMouseY = sy;
      st.mouseEnergy = 1.0;
      spawnRipple(sx, sy, 1.15);
    };

    stageEl.addEventListener('pointermove', onPointerMove);
    stageEl.addEventListener('pointerdown', onPointerDown);

    // Smoothly interpolated colorway palette floats for seamless preset transitions
    const curValley = [...stateRef.current.colorway.valley];
    const curMidtone = [...stateRef.current.colorway.midtone];
    const curRidge = [...stateRef.current.colorway.ridge];
    const curRim = [...stateRef.current.colorway.rimTint];
    const curFilmBias = [...stateRef.current.colorway.filmBias];
    const curFilmAmp = [...stateRef.current.colorway.filmAmp];
    const curFilmFreq = [...stateRef.current.colorway.filmFreq];
    const curFilmPhase = [...stateRef.current.colorway.filmPhase];
    let curFilmStrength = stateRef.current.colorway.filmStrength;
    let curIsLight = stateRef.current.colorway.isLight ? 1 : 0;

    const lerpVec3 = (cur: number[], target: Vec3, k: number) => {
      cur[0] += (target[0] - cur[0]) * k;
      cur[1] += (target[1] - cur[1]) * k;
      cur[2] += (target[2] - cur[2]) * k;
    };

    let lastNow = performance.now();
    let frameCount = 0;
    let fpsClock = lastNow;

    const renderFallback2D = (ctx: CanvasRenderingContext2D, t: number) => {
      const w = canvas.width;
      const h = canvas.height;
      const cw = stateRef.current.colorway;

      const bgGrad = ctx.createLinearGradient(0, 0, w, h);
      bgGrad.addColorStop(
        0,
        `rgb(${Math.round(cw.valley[0] * 255)}, ${Math.round(cw.valley[1] * 255)}, ${Math.round(cw.valley[2] * 255)})`
      );
      bgGrad.addColorStop(
        1,
        `rgb(${Math.round(cw.midtone[0] * 255)}, ${Math.round(cw.midtone[1] * 255)}, ${Math.round(cw.midtone[2] * 255)})`
      );
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      const ribbons = 9;
      for (let i = 0; i < ribbons; i++) {
        const ratio = i / (ribbons - 1);
        const yBase = h * (0.12 + ratio * 0.78);
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += Math.max(12, Math.floor(w / 48))) {
          const nx = x / w;
          const wave =
            Math.sin(nx * 5.2 * stateRef.current.foldDetail + t * 0.9 + i * 0.85) * h * 0.08 +
            Math.cos(nx * 3.1 - t * 0.65 + i * 1.1) * h * 0.045;
          ctx.lineTo(x, yBase + wave);
        }
        ctx.lineTo(w, h);
        ctx.closePath();

        const alpha = 0.16 + 0.12 * Math.sin(ratio * Math.PI);
        ctx.fillStyle = `rgba(${Math.round(cw.ridge[0] * 255)}, ${Math.round(cw.ridge[1] * 255)}, ${Math.round(cw.ridge[2] * 255)}, ${alpha})`;
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (!inViewRef.current) return;

      frameCount += 1;
      if (now - fpsClock >= 450) {
        const measured = Math.round((frameCount * 1000) / Math.max(1, now - fpsClock));
        setFpsDisplay(Math.min(120, Math.max(1, measured)));
        frameCount = 0;
        fpsClock = now;
      }

      const st = stateRef.current;
      if (!st.paused) {
        st.simTime += dt * st.flowSpeed;
      }

      const smooth = 1 - Math.exp(-dt * 8.0);
      st.mouseX += (st.targetMouseX - st.mouseX) * smooth;
      st.mouseY += (st.targetMouseY - st.mouseY) * smooth;
      st.mouseEnergy *= Math.exp(-dt * 2.2);

      const colLerp = 1 - Math.exp(-dt * 5.2);
      const cw = st.colorway;
      lerpVec3(curValley, cw.valley, colLerp);
      lerpVec3(curMidtone, cw.midtone, colLerp);
      lerpVec3(curRidge, cw.ridge, colLerp);
      lerpVec3(curRim, cw.rimTint, colLerp);
      lerpVec3(curFilmBias, cw.filmBias, colLerp);
      lerpVec3(curFilmAmp, cw.filmAmp, colLerp);
      lerpVec3(curFilmFreq, cw.filmFreq, colLerp);
      lerpVec3(curFilmPhase, cw.filmPhase, colLerp);
      curFilmStrength += (cw.filmStrength - curFilmStrength) * colLerp;
      curIsLight += ((cw.isLight ? 1 : 0) - curIsLight) * colLerp;

      if (useWebGL && gl && program && quadBuf) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, st.simTime);
        gl.uniform1f(uFolds, st.foldDetail);
        gl.uniform1f(uFresnel, st.fresnelGloss);
        gl.uniform2f(uMouse, st.mouseX, st.mouseY);
        gl.uniform1f(uMouseEnergy, st.mouseEnergy);
        gl.uniform4fv(uRipples, st.ripples);

        gl.uniform3f(uValley, curValley[0], curValley[1], curValley[2]);
        gl.uniform3f(uMidtone, curMidtone[0], curMidtone[1], curMidtone[2]);
        gl.uniform3f(uRidge, curRidge[0], curRidge[1], curRidge[2]);
        gl.uniform3f(uRimTint, curRim[0], curRim[1], curRim[2]);
        gl.uniform3f(uFilmBias, curFilmBias[0], curFilmBias[1], curFilmBias[2]);
        gl.uniform3f(uFilmAmp, curFilmAmp[0], curFilmAmp[1], curFilmAmp[2]);
        gl.uniform3f(uFilmFreq, curFilmFreq[0], curFilmFreq[1], curFilmFreq[2]);
        gl.uniform3f(uFilmPhase, curFilmPhase[0], curFilmPhase[1], curFilmPhase[2]);
        gl.uniform1f(uFilmStrength, curFilmStrength);
        gl.uniform1f(uIsLight, curIsLight);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (ctx2d) {
        renderFallback2D(ctx2d, st.simTime);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      io.disconnect();
      ro.disconnect();
      stageEl.removeEventListener('pointermove', onPointerMove);
      stageEl.removeEventListener('pointerdown', onPointerDown);
      if (gl) {
        if (aPos >= 0) gl.disableVertexAttribArray(aPos);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        if (quadBuf) gl.deleteBuffer(quadBuf);
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        if (program) gl.deleteProgram(program);
      }
    };
  }, [spawnRipple]);

  return (
    <section ref={sectionRef} id="iridescent" className="section-block irid-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 101 · 光影与 VFX · WEBGL IRIDESCENT SILK FLUID
            </div>
            <h2 className="specimen-title">
              WebGL 虹彩丝绸流体波浪光幕{' '}
              <span className="serif-italic">Iridescent Silk</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯手写 WebGL 二阶域扭曲与 3D 曲面法线片元着色器，融合 Schlick 菲涅尔边缘光与薄膜光学干涉；
            移动指针可拂动丝绸尾迹，点击光幕任意位置可激起立体涟漪波纹。
          </p>
        </div>

        {/* Studio Colorway Toolbar */}
        <div className="irid-toolbar">
          <div className="irid-toolbar-group">
            <span className="irid-group-label">丝绸材质色系 · COLORWAY</span>
            <div className="irid-pills" role="tablist" aria-label="虹彩丝绸色系">
              {SILK_COLORWAYS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="tab"
                  aria-selected={colorwayId === c.id}
                  className={`irid-pill ${colorwayId === c.id ? 'active' : ''}`}
                  onClick={() => setColorwayId(c.id)}
                >
                  <span
                    className="irid-swatch"
                    style={{ background: c.swatch, color: c.swatch }}
                  />
                  <span>{c.name}</span>
                  <span className="irid-pill-en">{c.en}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="irid-toolbar-group">
            <button
              type="button"
              className="irid-action-btn irid-ripple-btn"
              onClick={triggerCenterRipple}
            >
              <Waves size={14} />
              <span>注入丝绸涟漪</span>
            </button>
          </div>
        </div>

        {/* Stage Frame */}
        <div
          className={`irid-stage-frame ${activeColorway.isLight ? 'is-light' : ''}`}
          style={{ ['--irid-accent' as string]: activeColorway.accent }}
        >
          <div ref={stageRef} className="irid-stage">
            <canvas ref={canvasRef} className="irid-canvas" />

            {/* Top Shader Telemetry HUD */}
            <div className="irid-hud-top">
              <div className="irid-chip">
                <span className={`irid-live-dot ${paused ? 'paused' : ''}`} />
                <span>
                  {engineMode === 'webgl'
                    ? 'WEBGL GLSL · DOMAIN WARP + THIN FILM'
                    : 'CANVAS 2D FALLBACK'}
                </span>
              </div>

              <div className="irid-hud-right">
                <div className="irid-chip">
                  <Sparkles size={12} />
                  <span>{activeColorway.name}</span>
                </div>
                <div className="irid-chip">
                  <Activity size={12} />
                  <span>{fpsDisplay} FPS</span>
                </div>
                <div className="irid-chip">
                  <span>
                    FLOW {flowSpeed.toFixed(2)}× · FRESNEL {fresnelGloss.toFixed(2)}
                  </span>
                </div>
              </div>
            </div>

            {/* Bottom Hint */}
            <div className="irid-hud-bottom">
              <span className="irid-hint-pill">
                移动指针拂动液态丝绸尾迹 · 点击或拖拽激起扩散波纹
              </span>
            </div>
          </div>

          {/* Control Dock */}
          <div className="irid-dock">
            <div className="irid-sliders">
              <label className="irid-slider-field">
                <span className="irid-slider-label">流动速度</span>
                <input
                  type="range"
                  min={0.15}
                  max={2.2}
                  step={0.05}
                  value={flowSpeed}
                  onChange={(e) => setFlowSpeed(Number(e.target.value))}
                  className="irid-range"
                />
                <span className="irid-slider-val mono">{flowSpeed.toFixed(2)}×</span>
              </label>

              <label className="irid-slider-field">
                <span className="irid-slider-label">褶皱细腻度</span>
                <input
                  type="range"
                  min={0.6}
                  max={2.4}
                  step={0.05}
                  value={foldDetail}
                  onChange={(e) => setFoldDetail(Number(e.target.value))}
                  className="irid-range"
                />
                <span className="irid-slider-val mono">{foldDetail.toFixed(2)}</span>
              </label>

              <label className="irid-slider-field">
                <span className="irid-slider-label">菲涅尔光泽度</span>
                <input
                  type="range"
                  min={0.3}
                  max={2.2}
                  step={0.05}
                  value={fresnelGloss}
                  onChange={(e) => setFresnelGloss(Number(e.target.value))}
                  className="irid-range"
                />
                <span className="irid-slider-val mono">{fresnelGloss.toFixed(2)}</span>
              </label>
            </div>

            <div className="irid-actions">
              <button
                type="button"
                className={`irid-action-btn ${!paused ? 'active' : ''}`}
                onClick={() => setPaused((v) => !v)}
              >
                {paused ? <Play size={14} /> : <Pause size={14} />}
                <span>{paused ? '继续流动' : '暂停光幕'}</span>
              </button>
              <button
                type="button"
                className="irid-action-btn"
                onClick={resetDefaults}
                title="重置参数"
              >
                <RotateCcw size={14} />
                <span>重置</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
