import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Sparkles, Zap } from 'lucide-react';
import './AuroraCurtain.css';

type AuroraPaletteId = 'emerald' | 'solar' | 'glacier' | 'crimson';

type Vec3 = readonly [number, number, number];

interface AuroraPalette {
  id: AuroraPaletteId;
  name: string;
  en: string;
  swatch: string;
  bottom: Vec3;
  mid: Vec3;
  top: Vec3;
  skyHorizon: Vec3;
  cssAccent: string;
}

const AURORA_PALETTES: readonly AuroraPalette[] = [
  {
    id: 'emerald',
    name: '冰岛翠绿极光',
    en: 'Icelandic Emerald',
    swatch: '#10b981',
    bottom: [0.08, 0.96, 0.62],
    mid: [0.16, 0.78, 0.94],
    top: [0.04, 0.28, 0.48],
    skyHorizon: [0.04, 0.14, 0.16],
    cssAccent: '#10b981',
  },
  {
    id: 'solar',
    name: '太阳风暴金红',
    en: 'Solar Geomagnetic',
    swatch: '#ff5b37',
    bottom: [1.0, 0.38, 0.2],
    mid: [0.98, 0.68, 0.14],
    top: [0.56, 0.16, 0.12],
    skyHorizon: [0.16, 0.08, 0.06],
    cssAccent: '#ff5b37',
  },
  {
    id: 'glacier',
    name: '极寒冰晶蓝',
    en: 'Glacier Cryo',
    swatch: '#38bdf8',
    bottom: [0.52, 0.92, 1.0],
    mid: [0.1, 0.72, 0.88],
    top: [0.05, 0.36, 0.44],
    skyHorizon: [0.04, 0.12, 0.18],
    cssAccent: '#38bdf8',
  },
  {
    id: 'crimson',
    name: '极夜绯红幕',
    en: 'Polar Crimson Gold',
    swatch: '#fb7185',
    bottom: [0.98, 0.34, 0.42],
    mid: [0.96, 0.56, 0.2],
    top: [0.95, 0.78, 0.32],
    skyHorizon: [0.15, 0.07, 0.09],
    cssAccent: '#fb7185',
  },
];

function getPalette(id: AuroraPaletteId): AuroraPalette {
  return AURORA_PALETTES.find((p) => p.id === id) ?? AURORA_PALETTES[0];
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
uniform vec2 u_mouse;
uniform float u_mouseVel;
uniform float u_density;
uniform float u_magnetic;
uniform float u_pulse;
uniform vec3 u_colBottom;
uniform vec3 u_colMid;
uniform vec3 u_colTop;
uniform vec3 u_skyHorizon;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise2D(p);
    p = rot * p * 2.03 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

float ridgeNoise(float x) {
  float n1 = noise2D(vec2(x * 2.3, 1.4));
  float n2 = noise2D(vec2(x * 5.2 + 7.1, 3.8));
  float n3 = noise2D(vec2(x * 11.4 + 2.3, 9.2));
  float n4 = noise2D(vec2(x * 24.0 + 4.9, 14.1));
  return n1 * 0.52 + abs(n2 - 0.5) * 0.54 + n3 * 0.16 + n4 * 0.06;
}

float starLayer(vec2 uv, float scale, float t) {
  vec2 gv = fract(uv * scale) - 0.5;
  vec2 id = floor(uv * scale);
  float rnd = hash21(id);
  if (rnd < 0.84) return 0.0;

  vec2 offset = vec2(hash21(id + 17.3), hash21(id + 41.7)) - 0.5;
  float d = length(gv - offset * 0.65);
  float size = mix(0.025, 0.065, fract(rnd * 31.7));
  float core = smoothstep(size, 0.0, d);
  float twinkle = 0.58 + 0.42 * sin(t * (1.8 + fract(rnd * 17.0) * 4.2) + rnd * 62.8);
  return core * core * twinkle * smoothstep(0.84, 0.995, rnd);
}

vec3 renderAurora(vec2 uv, float t, vec2 mousePos, float mag, float density, float pulse) {
  vec3 acc = vec3(0.0);
  float horizon = 0.25;
  float skyY = max(0.001, (uv.y - horizon) / (1.0 - horizon));

  vec2 mDelta = uv - mousePos;
  float mDist = length(vec2(mDelta.x * 1.15, mDelta.y * 1.45));
  float mInfluence = exp(-mDist * mDist * 4.8) * mag;
  float bendField = (mousePos.x - 0.5) * 0.85 * mag;

  const int LAYERS = 24;
  for (int i = 0; i < LAYERS; i++) {
    float fi = float(i) / float(LAYERS - 1);
    float depth = mix(0.55, 2.65, fi);
    float zScale = 1.0 / depth;

    float x = (uv.x - 0.5) * (2.6 + depth * 0.55);
    float magWarp = sin(x * 1.7 + t * 0.55 + fi * 4.2) * (0.14 + 0.16 * mag);
    float ptrWarp = mInfluence * sin(mDelta.x * 9.0 - t * 2.4 + fi * 3.1) * 0.26;
    float px = x + bendField * (0.35 + fi * 0.65) + magWarp + ptrWarp;

    // Undulating aurora curtain ribbon fold
    float waveA = sin(px * (1.55 * density) + t * 0.42 + fi * 2.6) * 0.26;
    float waveB = sin(px * (3.1 * density) - t * 0.68 + fi * 5.1) * 0.11;
    float drift = fbm(vec2(px * 0.65 * density + fi * 1.9, t * 0.14 + fi * 0.7));
    float ribbonCenter = 0.22 + fi * 0.34 + waveA * 0.28 + waveB * 0.22 + (drift - 0.5) * 0.26;
    ribbonCenter += (mousePos.y - 0.55) * 0.14 * mInfluence;

    // Curtain vertical profile: crisp luminous bottom edge, soft rising ethereal plume
    float dy = skyY - ribbonCenter;
    float bottomSharp = smoothstep(-0.045, 0.018, dy);
    float topHeight = mix(0.24, 0.42, drift) * (1.0 + pulse * 0.28 + u_mouseVel * 0.18);
    float topFade = exp(-max(0.0, dy) / max(0.06, topHeight));
    float curtainBand = bottomSharp * topFade;

    // Vertical luminous pillar striations along the curtain
    float rayCoord = px * (5.5 + 3.2 * density) + drift * 2.4 - t * 0.35;
    float rays1 = noise2D(vec2(rayCoord, fi * 7.3 + t * 0.18));
    float rays2 = noise2D(vec2(rayCoord * 2.35 + 4.1, fi * 11.1 - t * 0.26));
    float streak = pow(clamp(rays1 * 0.65 + rays2 * 0.45, 0.0, 1.0), 1.75);

    // Subtle shimmering edge filament
    float rimGlow = exp(-abs(dy) * 34.0) * (0.65 + 0.55 * streak);

    // Vertical color transition inside each curtain sheet
    float gradT = clamp(dy / max(0.08, topHeight * 1.15), 0.0, 1.0);
    vec3 sheetCol = mix(u_colBottom, u_colMid, smoothstep(0.0, 0.45, gradT));
    sheetCol = mix(sheetCol, u_colTop, smoothstep(0.38, 1.0, gradT));

    float localBoost = 1.0 + mInfluence * (0.55 + u_mouseVel * 0.65) + pulse * 0.72;
    float weight = (curtainBand * (0.38 + 0.92 * streak) + rimGlow * 0.58) * zScale * localBoost;

    // Depth attenuation & horizontal frame softness
    float horizMask = smoothstep(0.0, 0.14, uv.x) * smoothstep(1.0, 0.86, uv.x);
    acc += sheetCol * weight * (0.145 + 0.03 * density) * (0.45 + 0.55 * horizMask);
  }

  return acc;
}

vec3 renderSkyAndAurora(vec2 uv, float aspect, float t, vec2 mousePos, float mag, float density, float pulse, float starBoost) {
  float horizon = 0.25;
  float skyT = clamp((uv.y - horizon) / (1.0 - horizon), 0.0, 1.0);

  // Deep polar night gradient
  vec3 zenith = vec3(0.008, 0.014, 0.028);
  vec3 midSky = mix(u_skyHorizon * 0.55, vec3(0.018, 0.032, 0.056), 0.55);
  vec3 sky = mix(u_skyHorizon, midSky, smoothstep(0.0, 0.36, skyT));
  sky = mix(sky, zenith, smoothstep(0.28, 1.0, skyT));

  // Soft zenith glow scatter
  vec3 aurora = renderAurora(uv, t, mousePos, mag, density, pulse);

  // Crisp multi-scale twinkling starfield
  vec2 starUv = vec2(uv.x * aspect, uv.y);
  float s1 = starLayer(starUv + vec2(0.0, 0.05), 34.0, t);
  float s2 = starLayer(starUv * 1.37 + vec2(12.4, 3.1), 62.0, t * 1.25);
  float starMask = smoothstep(0.02, 0.34, skyT) * starBoost;
  float auroraOcclude = 1.0 / (1.0 + dot(aurora, vec3(0.85)));
  vec3 starColor = mix(vec3(0.86, 0.93, 1.0), vec3(1.0, 0.94, 0.84), noise2D(starUv * 14.0));
  sky += starColor * (s1 * 1.25 + s2 * 0.72) * starMask * auroraOcclude;

  // Ambient polar mist near horizon
  float mist = exp(-skyT * 6.5) * (0.28 + 0.22 * pulse);
  sky += mix(u_colBottom, u_colMid, 0.5) * mist * 0.14;

  return sky + aurora;
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res.xy;
  float aspect = u_res.x / max(1.0, u_res.y);
  float t = u_time;
  float horizon = 0.25;

  // Distant and foreground alpine mountain silhouettes
  float farRidge = horizon + 0.035 + ridgeNoise(uv.x * 1.45 + 0.8) * 0.11;
  float nearRidge = horizon + 0.008 + ridgeNoise(uv.x * 2.15 + 4.2) * 0.145;
  // Carve a scenic glacial fjord valley toward center-right
  float valley = exp(-pow((uv.x - 0.54) * 3.1, 2.0)) * 0.068;
  nearRidge -= valley;
  farRidge -= valley * 0.42;

  vec3 col;

  if (uv.y >= horizon) {
    vec3 skyCol = renderSkyAndAurora(uv, aspect, t, u_mouse, u_magnetic, u_density, u_pulse, 1.0);

    // Distant ridge silhouette with subtle aurora rim scatter
    float farMask = smoothstep(farRidge + 0.004, farRidge - 0.003, uv.y);
    vec3 farMtn = mix(vec3(0.014, 0.022, 0.032), u_colBottom * 0.12 + u_skyHorizon * 0.5, 0.32);
    float farRim = exp(-abs(uv.y - farRidge) * 180.0) * 0.18;
    col = mix(skyCol, farMtn, farMask * 0.82);
    col += u_colMid * farRim * (1.0 - smoothstep(nearRidge + 0.002, nearRidge - 0.002, uv.y));

    // Crisp foreground alpine silhouette
    float nearMask = smoothstep(nearRidge + 0.0025, nearRidge - 0.002, uv.y);
    float snowGlint = smoothstep(0.62, 0.9, noise2D(vec2(uv.x * 26.0, uv.y * 38.0))) *
                      smoothstep(nearRidge - 0.045, nearRidge, uv.y);
    vec3 nearMtn = vec3(0.01, 0.013, 0.02) + (u_colBottom * 0.07 + vec3(0.03, 0.04, 0.05)) * snowGlint;
    col = mix(col, nearMtn, nearMask);
  } else {
    // Arctic lake water reflection below horizon
    float waterDepth = clamp((horizon - uv.y) / horizon, 0.0, 1.0);
    float persp = 1.0 / (waterDepth + 0.085);

    // Animated glacial water ripple distortion
    float rippleA = sin(persp * 2.6 - t * 2.1 + uv.x * 22.0);
    float rippleB = noise2D(vec2(uv.x * 18.0 + t * 0.15, persp * 1.4 - t * 0.6)) - 0.5;
    float dispX = (rippleA * 0.0055 + rippleB * 0.014) * (0.28 + waterDepth * 1.15);
    float dispY = (rippleA * 0.003 + rippleB * 0.007) * (0.2 + waterDepth * 0.9);

    vec2 reflUv = vec2(clamp(uv.x + dispX, 0.001, 0.999), clamp(horizon + (horizon - uv.y) * 1.18 + dispY, horizon + 0.002, 0.99));

    // Check reflected mountain silhouette
    float reflNearRidge = horizon + 0.008 + ridgeNoise(reflUv.x * 2.15 + 4.2) * 0.145
                        - exp(-pow((reflUv.x - 0.54) * 3.1, 2.0)) * 0.068;

    vec3 reflSky = renderSkyAndAurora(reflUv, aspect, t, u_mouse, u_magnetic, u_density, u_pulse, 0.35);
    float reflMtnMask = smoothstep(reflNearRidge + 0.008, reflNearRidge - 0.006, reflUv.y);
    vec3 reflected = mix(reflSky, vec3(0.012, 0.016, 0.024), reflMtnMask * 0.86);

    // Fresnel water darkening + subtle horizontal ice shimmer
    float fresnel = mix(0.68, 0.32, pow(waterDepth, 0.72));
    vec3 waterTint = mix(vec3(0.008, 0.014, 0.022), u_skyHorizon * 0.45, 0.4);
    col = mix(waterTint, reflected, fresnel);

    float spec = pow(max(0.0, rippleA * 0.5 + 0.5), 14.0) * (1.0 - waterDepth * 0.55);
    col += mix(u_colBottom, u_colMid, 0.5) * spec * 0.085;

    // Subtle shoreline ice rim
    float shore = exp(-waterDepth * 38.0);
    col += (u_colMid * 0.18 + vec3(0.08, 0.12, 0.16)) * shore * 0.55;
  }

  // Subtle pointer geomagnetic halo reticle in sky
  if (uv.y > horizon) {
    vec2 pDiff = (uv - u_mouse) * vec2(aspect, 1.0);
    float pD = length(pDiff);
    float ring = exp(-abs(pD - 0.042) * 150.0) * (0.14 + u_mouseVel * 0.35) * min(1.0, u_magnetic);
    col += u_colBottom * ring;
  }

  // Filmic ACES-like tone mapping
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);

  // Subtle vignette & dithering grain to eliminate dark-sky banding
  vec2 vigUv = uv * 2.0 - 1.0;
  float vig = 1.0 - dot(vigUv * vec2(0.58, 0.42), vigUv * vec2(0.58, 0.42)) * 0.42;
  col *= clamp(vig, 0.55, 1.0);
  float grain = (hash21(gl_FragCoord.xy + fract(t) * 97.0) - 0.5) * 0.014;
  col = clamp(col + grain, 0.0, 1.0);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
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

function createAuroraProgram(gl: WebGLRenderingContext): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function vec3ToRgb(c: Vec3, alpha: number): string {
  return `rgba(${Math.round(c[0] * 255)}, ${Math.round(c[1] * 255)}, ${Math.round(c[2] * 255)}, ${alpha.toFixed(3)})`;
}

export function AuroraCurtain() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [paletteId, setPaletteId] = useState<AuroraPaletteId>('emerald');
  const [flowSpeed, setFlowSpeed] = useState(1.0);
  const [density, setDensity] = useState(1.15);
  const [magnetic, setMagnetic] = useState(1.1);
  const [paused, setPaused] = useState(false);
  const [engineMode, setEngineMode] = useState<'webgl' | 'fallback'>('webgl');
  const [kpDisplay, setKpDisplay] = useState('5.4');

  const inViewRef = useRef(true);
  const pulseRef = useRef(0);
  const paramsRef = useRef({
    palette: getPalette('emerald'),
    flowSpeed: 1.0,
    density: 1.15,
    magnetic: 1.1,
    paused: false,
  });

  const activePalette = getPalette(paletteId);
  paramsRef.current = {
    palette: activePalette,
    flowSpeed,
    density,
    magnetic,
    paused,
  };

  // Pause rendering when scrolled out of viewport
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.04 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const triggerMagneticPulse = useCallback(() => {
    pulseRef.current = 1.0;
  }, []);

  const resetDefaults = useCallback(() => {
    setPaletteId('emerald');
    setFlowSpeed(1.0);
    setDensity(1.15);
    setMagnetic(1.1);
    setPaused(false);
    pulseRef.current = 0.45;
  }, []);

  // WebGL render loop with automatic graceful Canvas 2D fallback
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const targetMouse = { x: 0.52, y: 0.64 };
    const smoothMouse = { x: 0.52, y: 0.64 };
    let mouseVel = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
      const ny = Math.min(1, Math.max(0, 1 - (e.clientY - rect.top) / rect.height));
      const dx = nx - targetMouse.x;
      const dy = ny - targetMouse.y;
      mouseVel = Math.min(1.6, mouseVel + Math.hypot(dx, dy) * 8.5);
      targetMouse.x = nx;
      targetMouse.y = ny;
    };

    const onPointerDown = (e: PointerEvent) => {
      onPointerMove(e);
      pulseRef.current = Math.min(1.25, pulseRef.current + 0.72);
    };

    canvas.addEventListener('pointermove', onPointerMove, { passive: true });
    canvas.addEventListener('pointerdown', onPointerDown, { passive: true });

    const gl = canvas.getContext('webgl', {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });

    const program = gl ? createAuroraProgram(gl) : null;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let simTime = 4.2;
    let lastNow = performance.now();
    let kpTimer = 0;

    if (gl && program) {
      setEngineMode('webgl');
      const quadBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW
      );

      const posLoc = gl.getAttribLocation(program, 'a_pos');
      const uRes = gl.getUniformLocation(program, 'u_res');
      const uTime = gl.getUniformLocation(program, 'u_time');
      const uMouse = gl.getUniformLocation(program, 'u_mouse');
      const uMouseVel = gl.getUniformLocation(program, 'u_mouseVel');
      const uDensity = gl.getUniformLocation(program, 'u_density');
      const uMagnetic = gl.getUniformLocation(program, 'u_magnetic');
      const uPulse = gl.getUniformLocation(program, 'u_pulse');
      const uColBottom = gl.getUniformLocation(program, 'u_colBottom');
      const uColMid = gl.getUniformLocation(program, 'u_colMid');
      const uColTop = gl.getUniformLocation(program, 'u_colTop');
      const uSkyHorizon = gl.getUniformLocation(program, 'u_skyHorizon');

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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

      const renderWebGL = (now: number) => {
        const dt = Math.min(0.05, (now - lastNow) / 1000);
        lastNow = now;

        if (inViewRef.current) {
          const { palette, flowSpeed: spd, density: dens, magnetic: mag, paused: isPaused } =
            paramsRef.current;

          if (!isPaused && !prefersReduced) {
            simTime += dt * spd;
          }
          smoothMouse.x += (targetMouse.x - smoothMouse.x) * 0.085;
          smoothMouse.y += (targetMouse.y - smoothMouse.y) * 0.085;
          mouseVel *= 0.91;
          pulseRef.current *= 0.945;

          kpTimer += dt;
          if (kpTimer > 0.22) {
            kpTimer = 0;
            const kp = Math.min(
              9.0,
              3.2 + mag * 1.85 + pulseRef.current * 2.6 + mouseVel * 1.1 + Math.sin(simTime * 0.7) * 0.35
            );
            setKpDisplay(kp.toFixed(1));
          }

          gl.useProgram(program);
          gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

          gl.uniform2f(uRes, canvas.width, canvas.height);
          gl.uniform1f(uTime, simTime);
          gl.uniform2f(uMouse, smoothMouse.x, smoothMouse.y);
          gl.uniform1f(uMouseVel, mouseVel);
          gl.uniform1f(uDensity, dens);
          gl.uniform1f(uMagnetic, mag);
          gl.uniform1f(uPulse, pulseRef.current);
          gl.uniform3f(uColBottom, palette.bottom[0], palette.bottom[1], palette.bottom[2]);
          gl.uniform3f(uColMid, palette.mid[0], palette.mid[1], palette.mid[2]);
          gl.uniform3f(uColTop, palette.top[0], palette.top[1], palette.top[2]);
          gl.uniform3f(uSkyHorizon, palette.skyHorizon[0], palette.skyHorizon[1], palette.skyHorizon[2]);

          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }

        rafId = requestAnimationFrame(renderWebGL);
      };

      rafId = requestAnimationFrame(renderWebGL);

      return () => {
        cancelAnimationFrame(rafId);
        ro.disconnect();
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerdown', onPointerDown);
        gl.useProgram(null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        if (quadBuf) gl.deleteBuffer(quadBuf);
        gl.deleteProgram(program);
      };
    }

    // Graceful Canvas 2D Fallback
    setEngineMode('fallback');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return () => {
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('pointerdown', onPointerDown);
      };
    }

    const stars = Array.from({ length: 130 }, (_, i) => ({
      x: ((i * 73.17) % 100) / 100,
      y: ((i * 39.73) % 72) / 100,
      r: 0.6 + (i % 5) * 0.28,
      phase: i * 1.93,
    }));

    let viewW = 1;
    let viewH = 1;

    const resize2D = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      viewW = Math.max(1, rect.width);
      viewH = Math.max(1, rect.height);
      canvas.width = Math.floor(viewW * dpr);
      canvas.height = Math.floor(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize2D();
    const ro2D = new ResizeObserver(resize2D);
    ro2D.observe(canvas);

    const renderFallback = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;

      if (inViewRef.current) {
        const { palette, flowSpeed: spd, density: dens, magnetic: mag, paused: isPaused } =
          paramsRef.current;

        if (!isPaused && !prefersReduced) {
          simTime += dt * spd;
        }
        smoothMouse.x += (targetMouse.x - smoothMouse.x) * 0.085;
        smoothMouse.y += (targetMouse.y - smoothMouse.y) * 0.085;
        mouseVel *= 0.91;
        pulseRef.current *= 0.945;

        const horizonY = viewH * 0.75;

        // Polar sky backdrop
        const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
        skyGrad.addColorStop(0, '#03060c');
        skyGrad.addColorStop(0.65, '#07111b');
        skyGrad.addColorStop(1, vec3ToRgb(palette.skyHorizon, 1));
        ctx.fillStyle = skyGrad;
        ctx.fillRect(0, 0, viewW, viewH);

        // Twinkling starfield
        for (const s of stars) {
          const tw = 0.35 + 0.65 * Math.sin(simTime * 2.1 + s.phase);
          ctx.fillStyle = `rgba(226, 240, 255, ${(tw * 0.78).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(s.x * viewW, s.y * viewH, s.r, 0, Math.PI * 2);
          ctx.fill();
        }

        // Layered aurora curtains
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const layers = Math.max(3, Math.round(4 * dens));
        const cols = 72;
        const stepX = viewW / cols;

        for (let l = 0; l < layers; l++) {
          const lf = l / Math.max(1, layers - 1);
          const baseH = horizonY * (0.34 + lf * 0.32);
          const curtainH = horizonY * (0.28 + lf * 0.14);

          for (let i = 0; i <= cols; i++) {
            const nx = i / cols;
            const bend = (smoothMouse.x - 0.5) * 0.9 * mag;
            const ptrDist = Math.abs(nx - smoothMouse.x);
            const ptrBoost = Math.exp(-ptrDist * ptrDist * 14) * mag;
            const wave =
              Math.sin(nx * 5.2 * dens + simTime * 0.65 + l * 1.6 + bend) * 34 +
              Math.cos(nx * 9.5 - simTime * 0.9 + l * 2.3) * 14 +
              ptrBoost * Math.sin(simTime * 3.0 + nx * 16) * 20;

            const yBot = baseH + wave;
            const yTop = yBot - curtainH * (0.72 + 0.35 * Math.sin(nx * 7.0 + simTime + l));
            const alpha = (0.085 + 0.085 * ptrBoost + pulseRef.current * 0.08) * (1 - lf * 0.25);

            const colGrad = ctx.createLinearGradient(0, yBot, 0, yTop);
            colGrad.addColorStop(0, vec3ToRgb(palette.bottom, 0));
            colGrad.addColorStop(0.16, vec3ToRgb(palette.bottom, alpha * 1.35));
            colGrad.addColorStop(0.55, vec3ToRgb(palette.mid, alpha * 0.9));
            colGrad.addColorStop(1, vec3ToRgb(palette.top, 0));

            ctx.fillStyle = colGrad;
            ctx.fillRect(i * stepX - 1, yTop, stepX + 3, yBot - yTop);
          }
        }
        ctx.restore();

        // Alpine mountain silhouette
        ctx.fillStyle = '#05080f';
        ctx.beginPath();
        ctx.moveTo(0, horizonY);
        for (let i = 0; i <= 60; i++) {
          const nx = i / 60;
          const peak =
            Math.sin(nx * 8.2 + 0.6) * 28 +
            Math.abs(Math.sin(nx * 19.4 + 2.1)) * 22 +
            Math.cos(nx * 34.0) * 8;
          const valley = Math.exp(-Math.pow((nx - 0.54) * 3.1, 2)) * 28;
          ctx.lineTo(nx * viewW, horizonY - Math.max(4, 24 + peak - valley));
        }
        ctx.lineTo(viewW, horizonY);
        ctx.closePath();
        ctx.fill();

        // Lake reflection below horizon
        const lakeGrad = ctx.createLinearGradient(0, horizonY, 0, viewH);
        lakeGrad.addColorStop(0, vec3ToRgb(palette.bottom, 0.2));
        lakeGrad.addColorStop(0.4, vec3ToRgb(palette.mid, 0.12));
        lakeGrad.addColorStop(1, '#04060a');
        ctx.fillStyle = lakeGrad;
        ctx.fillRect(0, horizonY, viewW, viewH - horizonY);

        ctx.strokeStyle = vec3ToRgb(palette.mid, 0.16);
        ctx.lineWidth = 1;
        for (let r = 0; r < 14; r++) {
          const ry = horizonY + 6 + r * ((viewH - horizonY) / 14);
          const offset = Math.sin(simTime * 2.2 + r * 1.3) * 18;
          ctx.beginPath();
          ctx.moveTo(viewW * 0.15 + offset, ry);
          ctx.lineTo(viewW * 0.85 + offset, ry);
          ctx.stroke();
        }
      }

      rafId = requestAnimationFrame(renderFallback);
    };

    rafId = requestAnimationFrame(renderFallback);

    return () => {
      cancelAnimationFrame(rafId);
      ro2D.disconnect();
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerdown', onPointerDown);
    };
  }, []);

  return (
    <section ref={sectionRef} id="aurora" className="section-block aurora-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 67 / 76 · 光影与 Shader · WEBGL AURORA BOREALIS
            </div>
            <h2 className="specimen-title">
              WebGL 极地极光帷幕与星空光幕 <span className="serif-italic">Aurora Curtain</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯手写 WebGL 体积光幕片元着色器，实时渲染多层极地极光帷幕、闪烁星野、雪峰剪影与冰湖倒影；移动指针可弯曲扰动地磁极光流向，点击可释放磁暴脉冲。
          </p>
        </div>

        {/* Palette Bar */}
        <div className="aurora-toolbar">
          <div className="aurora-toolbar-group">
            <span className="aurora-group-label">极光光谱 · PALETTE</span>
            <div className="aurora-pills">
              {AURORA_PALETTES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`aurora-pill ${paletteId === p.id ? 'active' : ''}`}
                  onClick={() => setPaletteId(p.id)}
                >
                  <span
                    className="aurora-swatch"
                    style={{ background: p.swatch, color: p.swatch }}
                  />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="aurora-toolbar-group">
            <button
              type="button"
              className="aurora-action-btn aurora-pulse-btn"
              onClick={triggerMagneticPulse}
            >
              <Zap size={14} />
              <span>触发磁暴脉冲</span>
            </button>
          </div>
        </div>

        {/* Stage Frame */}
        <div
          className="aurora-stage-frame"
          style={{ ['--aurora-accent' as string]: activePalette.cssAccent }}
        >
          <div className="aurora-stage">
            <canvas ref={canvasRef} className="aurora-canvas" />

            <div className="aurora-hud-top">
              <div className="aurora-chip">
                <span className={`aurora-live-dot ${paused ? 'paused' : ''}`} />
                <span>{engineMode === 'webgl' ? 'WEBGL GLSL · 24 LAYER RAY' : 'CANVAS 2D FALLBACK'}</span>
              </div>
              <div className="aurora-hud-right">
                <div className="aurora-chip">
                  <Sparkles size={12} />
                  <span>{activePalette.name}</span>
                </div>
                <div className="aurora-chip">
                  <span>地磁 Kp {kpDisplay}</span>
                </div>
              </div>
            </div>

            <div className="aurora-hud-bottom">
              <span className="aurora-hint-pill">
                移动指针扰动极光磁场 · 点击夜空触发磁暴辉光
              </span>
            </div>
          </div>

          {/* Control Dock */}
          <div className="aurora-dock">
            <div className="aurora-sliders">
              <label className="aurora-slider-field">
                <span className="aurora-slider-label">光幕流速</span>
                <input
                  type="range"
                  min={0.2}
                  max={2.4}
                  step={0.05}
                  value={flowSpeed}
                  onChange={(e) => setFlowSpeed(Number(e.target.value))}
                  className="aurora-range"
                />
                <span className="aurora-slider-val mono">{flowSpeed.toFixed(2)}×</span>
              </label>

              <label className="aurora-slider-field">
                <span className="aurora-slider-label">帷幕密度</span>
                <input
                  type="range"
                  min={0.5}
                  max={2.0}
                  step={0.05}
                  value={density}
                  onChange={(e) => setDensity(Number(e.target.value))}
                  className="aurora-range"
                />
                <span className="aurora-slider-val mono">{density.toFixed(2)}</span>
              </label>

              <label className="aurora-slider-field">
                <span className="aurora-slider-label">磁暴强度</span>
                <input
                  type="range"
                  min={0.0}
                  max={2.0}
                  step={0.05}
                  value={magnetic}
                  onChange={(e) => setMagnetic(Number(e.target.value))}
                  className="aurora-range"
                />
                <span className="aurora-slider-val mono">{magnetic.toFixed(2)}</span>
              </label>
            </div>

            <div className="aurora-actions">
              <button
                type="button"
                className={`aurora-action-btn ${!paused ? 'active' : ''}`}
                onClick={() => setPaused((prev) => !prev)}
              >
                {paused ? <Play size={14} /> : <Pause size={14} />}
                <span>{paused ? '继续流动' : '暂停光幕'}</span>
              </button>
              <button
                type="button"
                className="aurora-action-btn"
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
