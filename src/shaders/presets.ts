export type ShaderId = 'blackhole' | 'mercury' | 'halftone' | 'aurora' | 'caustics';

export interface ShaderPreset {
  id: ShaderId;
  name: string;
  tag: string;
  summary: string;
  accent: string;
  fragment: string;
}

export const VERTEX_SHADER = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const COMMON_GLSL = `
precision highp float;
varying vec2 v_uv;
uniform vec2 u_res;
uniform float u_time;
uniform vec2 u_mouse;
uniform float u_mouseVel;
uniform float u_scale;
uniform float u_grain;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

vec3 applyGrain(vec3 col, vec2 uv, float t, float amount) {
  float g = (hash(uv * 1000.0 + fract(t) * 17.0) - 0.5) * amount;
  return col + vec3(g);
}
`;

export const SHADER_PRESETS: ShaderPreset[] = [
  {
    id: 'blackhole',
    name: '视界黑洞 · Event Horizon',
    tag: '3D 引力测地线光追 · 3D GEODESIC RAYMARCH',
    summary: '真实 3D 史瓦西广义相对论测地线光线步进 + 体积尘埃吸积盘吸收，自然生成上下引力弯曲光拱与锐利爱因斯坦光子环。',
    accent: '#ff6a3d',
    fragment: `${COMMON_GLSL}
mat2 rot2d(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

// Periodic 3D-like swirling accretion disk filament & dust density
vec2 sampleDisk(vec3 p, float t) {
  float r = length(p.xz);
  if (r < 1.50 || r > 7.6) return vec2(0.0);

  // Thin blazing inner rim flaring into thick, wispy dusty outer sheet
  float thick = mix(0.075, 0.42, smoothstep(1.55, 6.8, r));
  float vFalloff = exp(-pow(p.y / thick, 2.0));
  if (vFalloff < 0.008) return vec2(0.0);

  // Keplerian differential rotation (inner orbits much faster)
  float ang = atan(p.z, p.x);
  float kepler = t * (2.35 / pow(r, 0.72));
  float swirl1 = ang + 3.8 / (r + 0.32) - kepler;
  float swirl2 = ang * 2.0 + 6.4 / (r + 0.42) - kepler * 1.38;

  // 100% periodic multi-scale fibrous plasma streaks
  float n1 = fbm(vec2(cos(swirl1) * 2.3 + r * 1.85, sin(swirl1) * 2.3 + r * 0.55));
  float n2 = fbm(vec2(cos(swirl2) * 3.6 + r * 3.4, sin(swirl2) * 3.6 - r * 1.15));
  float fineStreaks = 0.45 + 0.55 * sin(r * 13.5 + n1 * 7.2 + n2 * 3.5);
  float broadRings = 0.52 + 0.48 * sin(r * 5.2 - n1 * 4.0);

  float innerEdge = smoothstep(1.50, 1.98, r);
  float outerEdge = smoothstep(7.6, 2.55, r);
  float radial = innerEdge * outerEdge;

  float filaments = smoothstep(0.14, 0.90, n1 * 0.52 + n2 * 0.48);
  float emission = radial * vFalloff * (0.28 + 1.25 * filaments * fineStreaks * broadRings);

  // Thick turbulent brown/black foreground dust lanes in mid-outer disk
  float dustZone = smoothstep(2.15, 3.85, r) * smoothstep(7.5, 4.6, r);
  float clumpy = smoothstep(0.28, 0.82, n2 * 0.68 + n1 * 0.32);
  float dust = dustZone * vFalloff * clumpy * (0.65 + 0.75 * abs(p.y / max(0.08, thick)));

  return vec2(emission, dust);
}

vec3 sampleStarfield(vec3 dir, float t) {
  vec3 bg = vec3(0.012, 0.015, 0.022);
  float neb = fbm(dir.xy * 2.6 + vec2(dir.z * 1.4, 0.7));
  bg += vec3(0.045, 0.06, 0.082) * smoothstep(0.36, 0.88, neb);

  vec2 sp = vec2(atan(dir.z, dir.x), asin(clamp(dir.y, -1.0, 1.0)));
  vec2 suv = sp * 54.0;
  vec2 sid = floor(suv);
  vec2 sloc = fract(suv) - 0.5;
  float sr = hash(sid);
  vec2 soff = (vec2(hash(sid + 17.3), hash(sid + 43.1)) - 0.5) * 0.56;
  float dotMask = smoothstep(0.15, 0.01, length(sloc - soff));
  float tw = 0.74 + 0.26 * sin(t * (1.8 + sr * 3.0) + sr * 6.2831);
  float star = step(0.952, sr) * dotMask * tw;
  bg += mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.88, 0.72), fract(sr * 27.1)) * star * 1.4;
  return bg;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  vec2 m = (u_mouse - 0.5);
  float t = u_time * 0.55;

  // Wide IMAX Gargantua framing: entire black hole + sweeping tilted accretion wings fit in frame
  float camDist = 13.8 / clamp(u_scale, 0.65, 1.75);
  float pitch = clamp(0.135 + m.y * 0.14, 0.075, 0.27);
  float yaw = m.x * 0.38;

  vec3 ro = vec3(0.0, sin(pitch) * camDist, cos(pitch) * camDist);
  ro.xz = rot2d(yaw) * ro.xz;

  vec3 forward = normalize(-ro);
  vec3 worldUp = normalize(vec3(-0.18, 0.984, 0.0)); // left-high to right-low cinematic diagonal roll
  vec3 right = normalize(cross(forward, worldUp));
  vec3 up = cross(right, forward);

  float fov = 1.62;
  vec3 rd = normalize(forward * fov + right * uv.x + up * uv.y);

  // Exact Schwarzschild null-geodesic raymarching (photon sphere at r = 1.5, horizon at r = 1.0)
  vec3 pos = ro;
  vec3 vel = rd;
  vec3 accum = vec3(0.0);
  float trans = 1.0;
  float minR = 100.0;
  bool captured = false;

  for (int i = 0; i < 92; i++) {
    float r = length(pos);
    minR = min(minR, r);

    if (r < 1.02) {
      captured = true;
      break;
    }
    if (r > 22.0 && dot(pos, vel) > 0.0) {
      break;
    }

    float distPlane = abs(pos.y);
    float dt = clamp(min(r * 0.068, distPlane * 0.38 + 0.062), 0.036, 0.5);

    vec3 hVec = cross(pos, vel);
    float h2 = dot(hVec, hVec);
    float r2 = r * r;
    vec3 accel = -1.5 * h2 * pos / (r2 * r2 * r);

    vel = normalize(vel + accel * dt);
    pos += vel * dt;

    if (abs(pos.y) < 0.72) {
      float dr = length(pos.xz);
      if (dr > 1.50 && dr < 7.6) {
        vec2 ds = sampleDisk(pos, t);
        float em = ds.x;
        float dust = ds.y;
        if (em > 0.001 || dust > 0.001) {
          vec3 tangentDir = normalize(vec3(-pos.z, 0.0, pos.x));
          float doppler = 1.0 + clamp(dot(tangentDir, -vel) * 0.52, -0.35, 0.72);

          float heat = smoothstep(5.8, 1.68, dr);
          vec3 cRust = vec3(0.54, 0.19, 0.08);
          vec3 cAmber = vec3(0.95, 0.57, 0.27);
          vec3 cWhite = vec3(1.0, 0.97, 0.92);

          vec3 diskCol = mix(cRust, cAmber, smoothstep(0.0, 0.52, heat));
          diskCol = mix(diskCol, cWhite, smoothstep(0.36, 1.0, heat) * (0.58 + 0.42 * em));

          // Front-to-back emission + strong dark dust silhouette absorption
          float stepEm = em * dt * 1.55 * doppler;
          accum += trans * diskCol * stepEm;
          float absorb = (em * 0.42 + dust * 3.8) * dt;
          trans *= exp(-absorb);

          if (trans < 0.012) break;
        }
      }
    }
  }

  if (!captured) {
    float photonRing = exp(-pow((minR - 1.505) * 24.0, 2.0));
    accum += trans * vec3(1.0, 0.96, 0.90) * photonRing * (0.85 + u_mouseVel * 0.25);
    accum += trans * sampleStarfield(vel, t);
  }

  // Filmic ACES tone mapping
  vec3 col = (accum * (2.51 * accum + 0.03)) / (accum * (2.43 * accum + 0.59) + 0.14);
  col = clamp(col, 0.0, 1.0);
  col = applyGrain(col, v_uv, u_time, u_grain * 0.65);
  gl_FragColor = vec4(col, 1.0);
}
`,
  },
  {
    id: 'mercury',
    name: '黑曜水银 · Obsidian Mercury',
    tag: '域扭曲金属 · DOMAIN-WARP FBM',
    summary: '液态黑曜石金属曲面与菲涅尔暖钛高光，随指针速度产生粘性涟漪。',
    accent: '#ff5b37',
    fragment: `${COMMON_GLSL}
float heightField(vec2 p, float t, vec2 m) {
  float d = length(p - m);
  float ripple = sin(d * 10.0 - t * 3.2) * exp(-d * 2.2) * (0.14 + u_mouseVel * 0.25);
  vec2 q = vec2(fbm(p + vec2(t * 0.16, -t * 0.11)), fbm(p + vec2(5.2, 1.3) - t * 0.13));
  vec2 r = vec2(fbm(p + 2.4 * q + vec2(1.7, 9.2) + t * 0.14), fbm(p + 2.4 * q + vec2(8.3, 2.8) - t * 0.1));
  return fbm(p + 2.1 * r) + ripple;
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  vec2 m = (u_mouse - 0.5) * vec2(u_res.x / min(u_res.x, u_res.y), u_res.y / min(u_res.x, u_res.y));
  vec2 p = uv * (1.55 * u_scale);
  float t = u_time * 0.72;

  float h = heightField(p, t, m * (1.55 * u_scale));
  float e = 0.015;
  float hx = heightField(p + vec2(e, 0.0), t, m * (1.55 * u_scale));
  float hy = heightField(p + vec2(0.0, e), t, m * (1.55 * u_scale));
  vec3 n = normalize(vec3((h - hx) * 14.0, (h - hy) * 14.0, 1.0));

  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 lightA = normalize(vec3(0.65, 0.55, 0.75));
  vec3 lightB = normalize(vec3(-0.75, -0.35, 0.55));

  float diffA = max(dot(n, lightA), 0.0);
  float specA = pow(max(dot(reflect(-lightA, n), viewDir), 0.0), 28.0);
  float specB = pow(max(dot(reflect(-lightB, n), viewDir), 0.0), 14.0);
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 3.0);

  vec3 base = vec3(0.032, 0.036, 0.045);
  vec3 titanium = vec3(0.42, 0.46, 0.52);
  vec3 vermilion = vec3(1.0, 0.34, 0.19);
  vec3 amber = vec3(0.96, 0.68, 0.34);

  vec3 col = base;
  col += titanium * diffA * 0.34;
  col += mix(vermilion, amber, smoothstep(0.32, 0.78, h)) * fresnel * 0.72;
  col += vec3(0.95, 0.96, 1.0) * specA * 0.65;
  col += vermilion * specB * 0.38;

  // Vignette
  float vig = smoothstep(1.35, 0.15, length(uv));
  col *= mix(0.45, 1.0, vig);
  col = applyGrain(col, v_uv, u_time, u_grain);
  gl_FragColor = vec4(col, 1.0);
}
`,
  },
  {
    id: 'halftone',
    name: '波普网点 · Solar Halftone',
    tag: '瑞士网点波 · SWISS DOT MATRIX',
    summary: '瑞士平面风格的动态半调网点波场，点阵半径由干涉波与鼠标冲击波实时驱动。',
    accent: '#f59e0b',
    fragment: `${COMMON_GLSL}
void main() {
  vec2 aspect = vec2(u_res.x / u_res.y, 1.0);
  vec2 uv = v_uv * aspect;
  vec2 m = u_mouse * aspect;

  float gridDensity = mix(26.0, 52.0, clamp((u_scale - 0.5) / 1.5, 0.0, 1.0));
  vec2 gridUv = uv * gridDensity;
  vec2 cell = floor(gridUv) + 0.5;
  vec2 local = fract(gridUv) - 0.5;
  vec2 cellWorld = cell / gridDensity;

  float t = u_time * 0.9;
  float wave1 = sin(cellWorld.x * 5.2 + t * 1.15 + cos(cellWorld.y * 3.8 - t * 0.7));
  float wave2 = cos((cellWorld.x - cellWorld.y) * 6.0 - t * 0.9);
  float nVal = fbm(cellWorld * 2.6 + vec2(t * 0.15, -t * 0.12));

  float mDist = length(cellWorld - m);
  float pulse = exp(-mDist * 3.4) * (0.45 + u_mouseVel * 0.55) * cos(mDist * 16.0 - t * 4.5);

  float intensity = clamp(0.46 + 0.24 * wave1 + 0.18 * wave2 + (nVal - 0.5) * 0.45 + pulse, 0.04, 0.98);
  float radius = mix(0.08, 0.46, intensity);
  float dist = length(local);
  float dotMask = smoothstep(radius + 0.06, radius - 0.06, dist);

  vec3 bg = vec3(0.032, 0.035, 0.043);
  vec3 cLow = vec3(0.16, 0.19, 0.24);
  vec3 cMid = vec3(0.95, 0.36, 0.18);
  vec3 cHigh = vec3(0.99, 0.78, 0.38);

  vec3 dotCol = mix(cLow, cMid, smoothstep(0.28, 0.68, intensity));
  dotCol = mix(dotCol, cHigh, smoothstep(0.68, 0.95, intensity));

  vec3 col = mix(bg, dotCol, dotMask);
  float vig = smoothstep(1.15, 0.18, length(v_uv - 0.5));
  col *= mix(0.4, 1.0, vig);
  col = applyGrain(col, v_uv, u_time, u_grain * 0.8);
  gl_FragColor = vec4(col, 1.0);
}
`,
  },
  {
    id: 'aurora',
    name: '极光冰丝 · Glacier Silk',
    tag: '大气光带 · ATMOSPHERIC RIBBONS',
    summary: '极地青蓝与暖金薄雾交织的多层流光丝带，呈现克制的电影级景深层次。',
    accent: '#38bdf8',
    fragment: `${COMMON_GLSL}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  vec2 m = (u_mouse - 0.5) * 1.4;
  float t = u_time * 0.55;

  vec2 p = uv * (1.25 * u_scale);
  p += (m - uv * 0.3) * 0.14;

  float field = 0.0;
  vec3 accum = vec3(0.025, 0.032, 0.042);

  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float phase = t * (0.45 + fi * 0.14) + fi * 1.6;
    float warp = fbm(p * (1.1 + fi * 0.35) + vec2(phase * 0.4, -phase * 0.25));
    float y = p.y + sin(p.x * (1.8 + fi * 0.45) + phase) * 0.28 + (warp - 0.5) * 0.55;
    float band = exp(-abs(y + (fi - 1.5) * 0.22) * (5.2 - fi * 0.5));

    vec3 tint = i == 0 ? vec3(0.12, 0.72, 0.92) :
                i == 1 ? vec3(0.06, 0.68, 0.56) :
                i == 2 ? vec3(0.95, 0.68, 0.30) :
                         vec3(0.84, 0.92, 0.98);
    accum += tint * band * (0.28 + 0.12 * warp);
    field += band;
  }

  float halo = exp(-length(uv - m * 0.65) * 2.4) * (0.16 + u_mouseVel * 0.22);
  accum += vec3(0.22, 0.75, 0.98) * halo;

  vec3 col = 1.0 - exp(-accum * 1.25);
  col = applyGrain(col, v_uv, u_time, u_grain);
  gl_FragColor = vec4(col, 1.0);
}
`,
  },
  {
    id: 'caustics',
    name: '光学焦散 · Chromatic Caustics',
    tag: '折射色散 · REFRACTIVE OPTICS',
    summary: '迭代折射焦散光网与细微 RGB 色散分离，模拟深海玻璃透镜的实时光影。',
    accent: '#10b981',
    fragment: `${COMMON_GLSL}
float causticLayer(vec2 uv, float t) {
  vec2 p = mod(uv * 6.2831853, 6.2831853) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.0055;
  for (int n = 0; n < 4; n++) {
    float tn = t * (1.0 - (3.2 / float(n + 1)));
    i = p + vec2(cos(tn - i.x) + sin(tn + i.y), sin(tn - i.y) + cos(tn + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + tn) / inten), p.y / (cos(i.y + tn) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return clamp(pow(abs(c), 7.5), 0.0, 1.0);
}

void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5 * u_res) / min(u_res.x, u_res.y);
  vec2 m = (u_mouse - 0.5) * 1.2;
  float t = u_time * 0.42;

  vec2 p = uv * (0.42 * u_scale);
  float dist = length(uv - m * 0.7);
  vec2 lens = normalize(uv - m * 0.7 + 0.0001) * exp(-dist * 2.8) * (0.04 + u_mouseVel * 0.05);

  float r = causticLayer(p + lens * 1.25 + vec2(0.004, 0.0), t);
  float g = causticLayer(p + lens, t * 1.01);
  float b = causticLayer(p + lens * 0.75 - vec2(0.004, 0.002), t * 1.02);

  vec3 base = vec3(0.024, 0.036, 0.044);
  vec3 tint = vec3(r * 0.92, g * 0.98, b * 1.05);
  vec3 col = base + tint * vec3(0.24, 0.78, 0.72) * 0.85 + pow(tint, vec3(2.2)) * vec3(0.98, 0.65, 0.35) * 0.45;

  float vig = smoothstep(1.3, 0.15, length(uv));
  col *= mix(0.35, 1.0, vig);
  col = applyGrain(col, v_uv, u_time, u_grain);
  gl_FragColor = vec4(col, 1.0);
}
`,
  },
];
