import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Pause, Play, RotateCcw, Sparkles, Sun } from 'lucide-react';
import './PrismCausticStage.css';

type PrismModeId = 'classic' | 'dual' | 'diamond' | 'golden';

interface PrismMode {
  id: PrismModeId;
  name: string;
  en: string;
  swatch: string;
  accent: string;
  modeIndex: number;
  defaultIor: number;
  defaultDispersion: number;
  defaultHaze: number;
}

const PRISM_MODES: readonly PrismMode[] = [
  {
    id: 'classic',
    name: '经典暗室光谱',
    en: 'Classic Prism',
    swatch: '#38bdf8',
    accent: '#38bdf8',
    modeIndex: 0,
    defaultIor: 1.54,
    defaultDispersion: 1.05,
    defaultHaze: 0.74,
  },
  {
    id: 'dual',
    name: '双束交叉干涉',
    en: 'Dual Beam',
    swatch: '#10b981',
    accent: '#10b981',
    modeIndex: 1,
    defaultIor: 1.56,
    defaultDispersion: 1.15,
    defaultHaze: 0.82,
  },
  {
    id: 'diamond',
    name: '高色散钻石切面',
    en: 'Diamond Dispersion',
    swatch: '#e2e8f0',
    accent: '#94a3b8',
    modeIndex: 2,
    defaultIor: 1.84,
    defaultDispersion: 1.65,
    defaultHaze: 0.68,
  },
  {
    id: 'golden',
    name: '暖金光学焦散',
    en: 'Golden Caustic',
    swatch: '#f59e0b',
    accent: '#f59e0b',
    modeIndex: 3,
    defaultIor: 1.58,
    defaultDispersion: 1.22,
    defaultHaze: 0.92,
  },
];

function getPrismMode(id: PrismModeId): PrismMode {
  return PRISM_MODES.find((m) => m.id === id) ?? PRISM_MODES[0];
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
uniform float u_beamAngle;
uniform float u_prismRot;
uniform float u_ior;
uniform float u_dispersion;
uniform float u_haze;
uniform float u_mode;

const float PI = 3.14159265359;
const float PRISM_R = 0.275;
const float PRISM_IN = PRISM_R * 0.5;
const vec2 PRISM_CENTER = vec2(-0.11, 0.025);

mat2 rot2(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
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
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise2D(p);
    p = m * p * 2.02 + vec2(11.3, 7.1);
    a *= 0.5;
  }
  return v;
}

// Spectral wavelength t in [0.0 = 670nm Red .. 1.0 = 425nm Indigo]
vec3 spectralColor(float t, float goldenMix) {
  vec3 c0 = vec3(1.00, 0.14, 0.08); // Deep vermilion red
  vec3 c1 = vec3(1.00, 0.44, 0.06); // Solar orange
  vec3 c2 = vec3(1.00, 0.80, 0.14); // Amber gold
  vec3 c3 = vec3(0.18, 0.94, 0.42); // Emerald green
  vec3 c4 = vec3(0.08, 0.80, 1.00); // Electric cyan
  vec3 c5 = vec3(0.16, 0.42, 1.00); // Cobalt blue
  vec3 c6 = vec3(0.40, 0.22, 0.96); // Deep spectral indigo

  vec3 col;
  float s = clamp(t, 0.0, 1.0) * 6.0;
  if (s < 1.0) col = mix(c0, c1, s);
  else if (s < 2.0) col = mix(c1, c2, s - 1.0);
  else if (s < 3.0) col = mix(c2, c3, s - 2.0);
  else if (s < 4.0) col = mix(c3, c4, s - 3.0);
  else if (s < 5.0) col = mix(c4, c5, s - 4.0);
  else col = mix(c5, c6, s - 5.0);

  if (goldenMix > 0.01) {
    vec3 g0 = vec3(1.00, 0.30, 0.10);
    vec3 g1 = vec3(1.00, 0.64, 0.14);
    vec3 g2 = vec3(1.00, 0.90, 0.55);
    vec3 g3 = vec3(0.96, 0.76, 0.36);
    vec3 g4 = vec3(0.32, 0.82, 0.78);
    vec3 gCol;
    float gs = clamp(t, 0.0, 1.0) * 4.0;
    if (gs < 1.0) gCol = mix(g0, g1, gs);
    else if (gs < 2.0) gCol = mix(g1, g2, gs - 1.0);
    else if (gs < 3.0) gCol = mix(g2, g3, gs - 2.0);
    else gCol = mix(g3, g4, gs - 3.0);
    col = mix(col, gCol, goldenMix);
  }
  return col;
}

// Signed distance to equilateral triangle in local coordinates (circumradius r)
float sdEquilateralTriangle(vec2 p, float r) {
  const float k = 1.7320508;
  p.x = abs(p.x) - r * 0.8660254;
  p.y = p.y + r * 0.5;
  if (p.x + k * p.y > 0.0) {
    p = vec2(p.x - k * p.y, -k * p.x - p.y) * 0.5;
  }
  p.x -= clamp(p.x, -r * 1.7320508, 0.0);
  return -length(p) * sign(p.y);
}

// Analytic convex triangle ray intersection (returns vec4(tEnter, tExit, enterFace, exitFace))
vec4 intersectPrism(vec2 ro, vec2 rd, out vec2 nEnter, out vec2 nExit) {
  vec2 normals[3];
  normals[0] = vec2(-0.8660254, 0.5);
  normals[1] = vec2(0.8660254, 0.5);
  normals[2] = vec2(0.0, -1.0);

  float tEnter = -1e5;
  float tExit = 1e5;
  float fEnter = -1.0;
  float fExit = -1.0;
  nEnter = vec2(0.0, 1.0);
  nExit = vec2(0.0, 1.0);

  for (int i = 0; i < 3; i++) {
    vec2 n = normals[i];
    float denom = dot(rd, n);
    float numer = PRISM_IN - dot(ro, n);
    if (abs(denom) < 1e-6) {
      if (numer < 0.0) {
        return vec4(1.0, -1.0, -1.0, -1.0);
      }
    } else {
      float t = numer / denom;
      if (denom < 0.0) {
        if (t > tEnter) {
          tEnter = t;
          nEnter = n;
          fEnter = float(i);
        }
      } else {
        if (t < tExit) {
          tExit = t;
          nExit = n;
          fExit = float(i);
        }
      }
    }
  }
  return vec4(tEnter, tExit, fEnter, fExit);
}

// Distance from point p to segment a->b
float distToSegment(vec2 p, vec2 a, vec2 b, out float projT) {
  vec2 ba = b - a;
  float l2 = max(dot(ba, ba), 1e-6);
  projT = clamp(dot(p - a, ba) / l2, 0.0, 1.0);
  return length(p - (a + ba * projT));
}

// Distance from point p to half-ray (ro, rd) with longitudinal coordinate along ray
float distToRay(vec2 p, vec2 ro, vec2 rd, out float along) {
  vec2 d = p - ro;
  along = dot(d, rd);
  float t = max(along, 0.0);
  return length(d - rd * t);
}

// Evaluate one complete collimated optical beam interacting with the prism
void evaluateBeam(
  vec2 lp,
  vec2 ro,
  vec2 rd,
  float beamStrength,
  float goldenMix,
  float diamondMix,
  float tyndallField,
  inout vec3 accumColor,
  inout float internalEnergy,
  inout vec3 floorCaustic,
  vec2 worldP,
  mat2 invPrismRot
) {
  vec2 nEnter, nExit;
  vec4 hit = intersectPrism(ro, rd, nEnter, nExit);

  // Incident collimated beam before entry
  float hitDist = (hit.x < hit.y && hit.x > 0.0) ? hit.x : 3.0;
  vec2 pIn = ro + rd * hitDist;

  float segT;
  float dInc = distToSegment(lp, ro, pIn, segT);
  float coreW = 0.0052;
  float core = exp(- (dInc * dInc) / (coreW * coreW));
  float midHalo = exp(-dInc / 0.022) * 0.42;
  float outerHaze = exp(-dInc / 0.095) * (0.14 + 0.24 * u_haze) * tyndallField;

  vec3 incTint = mix(vec3(0.98, 0.99, 1.04), vec3(1.06, 0.88, 0.62), goldenMix);
  accumColor += incTint * (core * 1.45 + midHalo + outerHaze) * beamStrength;

  if (hit.x >= hit.y || hit.x <= 0.0) {
    return;
  }

  // Entry crystal glint & subtle Fresnel grazing exterior reflection
  float dEntryPt = length(lp - pIn);
  accumColor += incTint * exp(-dEntryPt / 0.032) * 0.55 * beamStrength;
  accumColor += incTint * exp(-dEntryPt / 0.11) * 0.18 * beamStrength;

  vec2 reflDir = reflect(rd, nEnter);
  float rAlong;
  float dRefl = distToRay(lp, pIn, reflDir, rAlong);
  float reflFade = exp(-max(rAlong, 0.0) * 1.45) * smoothstep(-0.01, 0.015, rAlong);
  float fresnelExt = 0.08 + 0.34 * pow(clamp(1.0 - abs(dot(rd, nEnter)), 0.0, 1.0), 3.0);
  float reflBeam = (exp(-(dRefl * dRefl) / (0.007 * 0.007)) * 0.65 + exp(-dRefl / 0.035) * 0.24) * reflFade;
  accumColor += incTint * reflBeam * fresnelExt * beamStrength;

  // Spectral 14-band Cauchy dispersion inside & exiting prism
  const int BANDS = 14;
  float invBands = 1.0 / float(BANDS - 1);

  for (int i = 0; i < BANDS; i++) {
    float w = float(i) * invBands;
    float wc = w - 0.42;
    // Physically motivated Cauchy dispersion curve (short wavelengths bend stronger)
    float nBand = u_ior + u_dispersion * (0.068 * wc + 0.044 * wc * wc + 0.018 * diamondMix * wc);
    nBand = clamp(nBand, 1.18, 2.48);

    vec3 bandCol = spectralColor(w, goldenMix);
    float bandWeight = (1.95 / float(BANDS)) * beamStrength;

    vec2 rdIn = refract(rd, nEnter, 1.0 / nBand);
    if (dot(rdIn, rdIn) < 0.001) {
      continue;
    }
    rdIn = normalize(rdIn);

    vec2 nInDummy, nOut;
    vec4 hitOut = intersectPrism(pIn + rdIn * 0.0015, rdIn, nInDummy, nOut);
    if (hitOut.y <= 0.001) {
      continue;
    }

    vec2 pOut = pIn + rdIn * (hitOut.y + 0.0015);

    // Internal refracted beam (widens gracefully from entry point to exit facet)
    float intT;
    float dInt = distToSegment(lp, pIn, pOut, intT);
    float intW = mix(0.0055, 0.015 + 0.006 * u_dispersion, intT);
    float intGlow = exp(-(dInt * dInt) / (intW * intW)) * 0.72 + exp(-dInt / 0.036) * 0.16;
    accumColor += bandCol * intGlow * bandWeight * 1.12;
    internalEnergy += intGlow * (1.0 / float(BANDS)) * beamStrength;

    // Exit facet refraction (with Total Internal Reflection diamond bounce fallback!)
    vec2 rdOut = refract(rdIn, -nOut, nBand);
    vec2 exitPt = pOut;
    bool didTir = false;

    if (dot(rdOut, rdOut) < 0.001) {
      didTir = true;
      vec2 rdTir = reflect(rdIn, -nOut);
      vec2 nD2, nOut2;
      vec4 hitTir = intersectPrism(pOut + rdTir * 0.0015, rdTir, nD2, nOut2);
      if (hitTir.y > 0.001) {
        vec2 pOut2 = pOut + rdTir * (hitTir.y + 0.0015);
        float tirT;
        float dTir = distToSegment(lp, pOut, pOut2, tirT);
        float tirW = 0.012;
        accumColor += bandCol * (exp(-(dTir * dTir) / (tirW * tirW)) * 0.75 + exp(-dTir / 0.03) * 0.2) * bandWeight;
        vec2 rdExit2 = refract(rdTir, -nOut2, nBand);
        if (dot(rdExit2, rdExit2) > 0.001) {
          rdOut = normalize(rdExit2);
          exitPt = pOut2;
        } else {
          rdOut = normalize(reflect(rdTir, -nOut2));
          exitPt = pOut2;
        }
      }
    } else {
      rdOut = normalize(rdOut);
    }

    // Subtle secondary internal Fresnel ghost bounce (extra optical realism, stronger in Diamond mode)
    if (!didTir) {
      vec2 rdGhost = reflect(rdIn, -nOut);
      vec2 nGD, nGOut;
      vec4 hitG = intersectPrism(pOut + rdGhost * 0.0015, rdGhost, nGD, nGOut);
      if (hitG.y > 0.001) {
        vec2 pGOut = pOut + rdGhost * (hitG.y + 0.0015);
        float gT;
        float dG = distToSegment(lp, pOut, pGOut, gT);
        float gStrength = 0.14 + 0.24 * diamondMix;
        accumColor += bandCol * exp(-(dG * dG) / (0.011 * 0.011)) * bandWeight * gStrength;

        vec2 rdGExit = refract(rdGhost, -nGOut, nBand);
        if (dot(rdGExit, rdGExit) > 0.001) {
          rdGExit = normalize(rdGExit);
          float gAlong;
          float dGExt = distToRay(lp, pGOut, rdGExit, gAlong);
          float gSpread = 0.012 + max(gAlong, 0.0) * 0.065;
          float gFade = smoothstep(-0.006, 0.012, gAlong) * exp(-max(gAlong, 0.0) * 1.35);
          accumColor += bandCol * exp(-(dGExt * dGExt) / (gSpread * gSpread)) * gFade * bandWeight * gStrength * 1.1;
        }
      }
    }

    // Main exiting dispersed spectral ray (diverges naturally into a continuous rainbow ribbon!)
    if (dot(rdOut, rdOut) > 0.5) {
      float along;
      float dOut = distToRay(lp, exitPt, rdOut, along);
      float maskAhead = smoothstep(-0.008, 0.010, along);
      float distClamped = max(along, 0.0);

      // Diverging beam radius creates smooth overlapping continuous rainbow fan
      float beamWidth = 0.011 + distClamped * (0.042 + 0.018 * u_dispersion);
      float coreRay = exp(-(dOut * dOut) / (beamWidth * beamWidth));
      float wideGlow = exp(-dOut / (0.036 + distClamped * 0.095)) * (0.18 + 0.28 * u_haze) * tyndallField;
      float atten = 1.0 / (1.0 + distClamped * 0.55);

      accumColor += bandCol * (coreRay * 1.42 + wideGlow) * maskAhead * atten * bandWeight;

      // Subtle diamond sparkle glint at exit point
      float dExitPt = length(lp - exitPt);
      accumColor += bandCol * exp(-dExitPt / 0.022) * (0.18 + 0.35 * diamondMix) * bandWeight;

      // Project caustic onto optical table floor (world y = -0.31)
      vec2 exitWorld = PRISM_CENTER + invPrismRot * exitPt;
      vec2 dirWorld = normalize(invPrismRot * rdOut);
      if (dirWorld.y < -0.025) {
        float tFloor = (-0.31 - exitWorld.y) / dirWorld.y;
        if (tFloor > 0.0 && tFloor < 3.5) {
          float xFloor = exitWorld.x + dirWorld.x * tFloor;
          float dx = worldP.x - xFloor;
          float dy = (worldP.y + 0.345) * 4.2;
          float spreadX = 0.055 + tFloor * 0.065;
          float spot = exp(-(dx * dx) / (spreadX * spreadX) - dy * dy);
          floorCaustic += bandCol * spot * bandWeight * 0.95;
        }
      } else {
        // Grazing rainbow reflection even for near-horizontal rays
        float rx = worldP.x - (exitWorld.x + 0.45);
        float dy = (worldP.y + 0.36) * 5.0;
        float shimmer = exp(-(rx * rx) / 0.24 - dy * dy) * 0.22;
        floorCaustic += bandCol * shimmer * bandWeight;
      }
    }
  }
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  float minDim = min(u_res.x, u_res.y);
  vec2 p = (gl_FragCoord.xy - 0.5 * u_res) / u_res.y;
  float px = 1.0 / max(minDim, 1.0);

  float isDual = smoothstep(0.5, 1.0, u_mode) * (1.0 - smoothstep(1.5, 2.0, u_mode));
  float isDiamond = smoothstep(1.5, 2.0, u_mode) * (1.0 - smoothstep(2.5, 3.0, u_mode));
  float isGolden = smoothstep(2.5, 3.0, u_mode);

  // Obsidian optical darkroom background with subtle depth vignette
  vec3 bgCol = mix(
    vec3(0.015, 0.018, 0.025),
    vec3(0.026, 0.019, 0.014),
    isGolden * 0.85
  );
  float vignette = smoothstep(1.28, 0.16, length(p * vec2(0.72, 1.0)));
  vec3 col = bgCol * (0.55 + 0.65 * vignette);

  // Optical bench architectural hairlines & circular protractor around prism
  vec2 gridUV = (p - PRISM_CENTER) * 10.0;
  vec2 gridLine = abs(fract(gridUV - 0.5) - 0.5);
  float gridMask = 1.0 - smoothstep(0.0, px * 16.0, min(gridLine.x, gridLine.y));
  col += vec3(0.16, 0.20, 0.26) * gridMask * 0.055 * vignette;

  float rCenter = length(p - PRISM_CENTER);
  float ring1 = 1.0 - smoothstep(0.0, px * 2.0, abs(rCenter - 0.355));
  float ring2 = 1.0 - smoothstep(0.0, px * 1.8, abs(rCenter - 0.42));
  float ang = atan(p.y - PRISM_CENTER.y, p.x - PRISM_CENTER.x) - u_prismRot;
  float tickPattern = smoothstep(0.92, 0.99, cos(ang * 36.0));
  float tickBand = smoothstep(0.355, 0.362, rCenter) * (1.0 - smoothstep(0.382, 0.39, rCenter));
  col += vec3(0.32, 0.42, 0.54) * (ring1 * 0.14 + ring2 * 0.055 + tickPattern * tickBand * 0.16);

  // Transform fragment into prism local coordinates
  mat2 toLocal = rot2(-u_prismRot);
  mat2 toWorld = rot2(u_prismRot);
  vec2 lp = toLocal * (p - PRISM_CENTER);

  // Volumetric Tyndall fog noise drifting subtly through darkroom air
  float tFlow = u_time * 0.12;
  float n1 = fbm(p * 3.1 + vec2(tFlow, -tFlow * 0.45));
  float n2 = fbm(p * 6.4 - vec2(tFlow * 0.65, tFlow * 0.32));
  float tyndallField = mix(0.62, 1.38, n1 * 0.65 + n2 * 0.35);

  // Primary incident beam (originating off-screen left, aimed smoothly through left facet)
  vec2 aimWorld = PRISM_CENTER + vec2(-0.03, 0.025 + sin(u_beamAngle) * 0.06);
  vec2 rdWorld1 = normalize(vec2(cos(u_beamAngle), sin(u_beamAngle)));
  vec2 roWorld1 = aimWorld - rdWorld1 * 1.45;

  vec2 roLocal1 = toLocal * (roWorld1 - PRISM_CENTER);
  vec2 rdLocal1 = normalize(toLocal * rdWorld1);

  vec3 lightAccum = vec3(0.0);
  float internalEnergy = 0.0;
  vec3 floorCaustic = vec3(0.0);

  evaluateBeam(
    lp,
    roLocal1,
    rdLocal1,
    1.0,
    isGolden,
    isDiamond,
    tyndallField,
    lightAccum,
    internalEnergy,
    floorCaustic,
    p,
    toWorld
  );

  // Mode 2: Dual Beam interference (second counter-angled beam creating spectral cross-caustics)
  if (isDual > 0.01) {
    float angle2 = -u_beamAngle * 0.72 - 0.18 + sin(u_time * 0.45) * 0.04;
    vec2 rdWorld2 = normalize(vec2(cos(angle2), sin(angle2)));
    vec2 aimWorld2 = PRISM_CENTER + vec2(-0.04, -0.055);
    vec2 roWorld2 = aimWorld2 - rdWorld2 * 1.45;

    vec2 roLocal2 = toLocal * (roWorld2 - PRISM_CENTER);
    vec2 rdLocal2 = normalize(toLocal * rdWorld2);

    vec3 secondAccum = vec3(0.0);
    evaluateBeam(
      lp,
      roLocal2,
      rdLocal2,
      0.86 * isDual,
      0.0,
      0.0,
      tyndallField,
      secondAccum,
      internalEnergy,
      floorCaustic,
      p,
      toWorld
    );

    // Optical constructive interference fringes where the two beams overlap
    float overlap = length(lightAccum) * length(secondAccum);
    float fringe = 0.5 + 0.5 * sin(p.x * 78.0 - p.y * 44.0 - u_time * 2.6);
    lightAccum += secondAccum + (lightAccum * secondAccum) * (0.45 + 0.55 * fringe) * smoothstep(0.02, 0.35, overlap);
  }

  // Crystal Glass Prism Body SDF & Fresnel Facet Highlights
  float dPrism = sdEquilateralTriangle(lp, PRISM_R);
  float insideMask = 1.0 - smoothstep(-px * 1.8, px * 1.8, dPrism);

  // Subtle internal glass body tint, top-left softbox sheen & faceted bevel lines
  if (insideMask > 0.001) {
    float edgeDist = clamp(-dPrism, 0.0, PRISM_R);
    float glassFresnel = exp(-edgeDist / 0.032);
    float internalVein = fbm(lp * 9.0 + vec2(u_time * 0.08, -u_time * 0.05));

    vec3 glassTint = mix(vec3(0.055, 0.085, 0.125), vec3(0.11, 0.09, 0.065), isGolden);
    vec3 softbox = vec3(0.55, 0.68, 0.85) * smoothstep(0.18, -0.18, lp.x - lp.y * 0.85) * 0.14;
    vec3 causticVeins = mix(vec3(0.35, 0.68, 1.0), vec3(1.0, 0.78, 0.42), isGolden)
      * pow(max(internalVein, 0.0), 2.2) * (0.14 + 0.45 * clamp(internalEnergy, 0.0, 1.5));

    // Diamond internal facet ridge lines (mode 2)
    float facetLines = 0.0;
    if (isDiamond > 0.01) {
      float f1 = 1.0 - smoothstep(0.0, px * 2.2, abs(lp.x));
      float f2 = 1.0 - smoothstep(0.0, px * 2.2, abs(lp.y + lp.x * 0.57735));
      float f3 = 1.0 - smoothstep(0.0, px * 2.2, abs(lp.y - lp.x * 0.57735));
      facetLines = (f1 + f2 + f3) * 0.22 * isDiamond;
    }

    col = mix(col, col * 0.72 + glassTint + softbox + causticVeins + vec3(0.82, 0.92, 1.0) * (glassFresnel * 0.26 + facetLines), insideMask);
  }

  // Chromatic dispersion rim bevel on the prism perimeter
  float rimR = 1.0 - smoothstep(0.0, px * 2.4, abs(dPrism + 0.0022));
  float rimG = 1.0 - smoothstep(0.0, px * 2.2, abs(dPrism));
  float rimB = 1.0 - smoothstep(0.0, px * 2.4, abs(dPrism - 0.0022));
  float rimGlow = exp(-abs(dPrism) / 0.018);

  vec3 prismRim = vec3(rimR * 1.05, rimG * 1.02, rimB * 1.15) * (0.48 + 0.35 * isDiamond);
  prismRim += mix(vec3(0.45, 0.76, 1.0), vec3(1.0, 0.78, 0.42), isGolden) * rimGlow * (0.14 + 0.22 * clamp(internalEnergy, 0.0, 1.2));

  // Specular apex pinpoints on the 3 triangle vertices
  vec2 v0 = vec2(0.0, PRISM_R);
  vec2 v1 = vec2(-PRISM_R * 0.8660254, -PRISM_R * 0.5);
  vec2 v2 = vec2(PRISM_R * 0.8660254, -PRISM_R * 0.5);
  float vSpark = exp(-length(lp - v0) / 0.024) + exp(-length(lp - v1) / 0.022) + exp(-length(lp - v2) / 0.022);
  prismRim += vec3(0.92, 0.96, 1.0) * vSpark * (0.28 + 0.40 * isDiamond);

  // Optical bench floor plane & shimmering caustic reflection below y = -0.30
  float floorMask = smoothstep(-0.295, -0.325, p.y);
  if (floorMask > 0.001) {
    float horizonLine = exp(-abs(p.y + 0.305) / 0.0045);
    float ripple1 = sin(p.x * 26.0 + u_time * 1.35 + fbm(p * 8.0) * 4.5);
    float ripple2 = sin(p.x * 41.0 - u_time * 1.1 + p.y * 18.0);
    float causticShimmer = 0.62 + 0.38 * smoothstep(-0.3, 0.9, ripple1 * 0.6 + ripple2 * 0.4);

    vec3 floorBase = mix(vec3(0.012, 0.015, 0.022), vec3(0.022, 0.015, 0.010), isGolden);
    vec3 reflectedPrism = vec3(0.18, 0.24, 0.32) * exp(-abs(p.x - PRISM_CENTER.x) / 0.22) * exp(-abs(p.y + 0.35) / 0.07) * 0.32;
    vec3 causticGlow = floorCaustic * causticShimmer * (1.05 + 0.65 * isGolden + 0.35 * isDiamond);

    col = mix(col, floorBase + reflectedPrism + causticGlow, floorMask * 0.88);
    col += mix(vec3(0.26, 0.34, 0.44), vec3(0.65, 0.46, 0.22), isGolden) * horizonLine * 0.22;
  }

  // Floating Tyndall micro-dust motes illuminated strictly by light shafts
  vec2 dustCell = floor(p * 26.0 + vec2(0.0, u_time * 0.35));
  vec2 dustFrac = fract(p * 26.0 + vec2(0.0, u_time * 0.35)) - 0.5;
  float dh = hash21(dustCell);
  vec2 dustPos = (vec2(dh, fract(dh * 37.1)) - 0.5) * 0.65;
  dustPos.x += sin(u_time * 0.7 + dh * 6.28) * 0.08;
  float dustDot = smoothstep(0.095, 0.015, length(dustFrac - dustPos));
  float lightLum = dot(lightAccum, vec3(0.3, 0.59, 0.11));
  vec3 dustMotes = lightAccum * dustDot * smoothstep(0.05, 0.45, lightLum) * (0.45 + 1.15 * u_haze);

  // Composite optical energy + crystal rim + dust
  col += lightAccum + prismRim + dustMotes;

  // Filmic tone mapping (preserves spectral saturation without harsh clipping)
  col = (col * (2.51 * col + 0.03)) / (col * (2.43 * col + 0.59) + 0.14);
  col = pow(clamp(col, 0.0, 1.0), vec3(0.96));

  // Subtle 8-bit anti-banding dither
  float dither = (hash21(gl_FragCoord.xy + fract(u_time) * 100.0) - 0.5) / 255.0;
  col += dither;

  // Corner vignette framing
  float edgeVig = smoothstep(0.0, 0.08, uv.x) * smoothstep(1.0, 0.92, uv.x) *
                  smoothstep(0.0, 0.08, uv.y) * smoothstep(1.0, 0.92, uv.y);
  col *= 0.88 + 0.12 * edgeVig;

  gl_FragColor = vec4(col, 1.0);
}
`;

interface OpticalTelemetry {
  incidentDeg: string;
  dispersionDeg: string;
  deviationDeg: string;
}

function computeOpticalTelemetry(
  beamAngle: number,
  prismRot: number,
  ior: number,
  dispersion: number
): OpticalTelemetry {
  // Left facet outward normal in local space is (-sqrt(3)/2, 0.5)
  const relAngle = beamAngle - prismRot;
  const rdx = Math.cos(relAngle);
  const rdy = Math.sin(relAngle);
  const dotN = -(rdx * -0.8660254 + rdy * 0.5);
  const cosI = Math.min(0.999, Math.max(0.08, dotN));
  const sinI = Math.sqrt(Math.max(0, 1 - cosI * cosI));
  const incidentRad = Math.asin(sinI);

  const nRed = Math.max(1.18, ior + dispersion * (0.068 * -0.42 + 0.044 * 0.1764));
  const nBlue = Math.min(2.48, ior + dispersion * (0.068 * 0.58 + 0.044 * 0.3364));

  const apexRad = Math.PI / 3;
  const calcExit = (n: number): number => {
    const r1 = Math.asin(Math.min(0.995, sinI / n));
    const r2 = Math.max(0.02, apexRad - r1);
    const sinE = n * Math.sin(r2);
    if (sinE >= 0.995) {
      return Math.PI * 0.5;
    }
    return Math.asin(sinE);
  };

  const exitRed = calcExit(nRed);
  const exitBlue = calcExit(nBlue);
  const spreadDeg = Math.abs((exitBlue - exitRed) * (180 / Math.PI));
  const midDevDeg = Math.max(
    8,
    (incidentRad + (exitRed + exitBlue) * 0.5 - apexRad) * (180 / Math.PI)
  );

  return {
    incidentDeg: (incidentRad * (180 / Math.PI)).toFixed(1),
    dispersionDeg: Math.max(1.2, spreadDeg).toFixed(1),
    deviationDeg: midDevDeg.toFixed(1),
  };
}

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

export function PrismCausticStage() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inViewRef = useRef(true);

  const [modeId, setModeId] = useState<PrismModeId>('classic');
  const [ior, setIor] = useState(1.54);
  const [dispersion, setDispersion] = useState(1.05);
  const [haze, setHaze] = useState(0.74);
  const [autoSweep, setAutoSweep] = useState(false);
  const [paused, setPaused] = useState(false);
  const [engineMode, setEngineMode] = useState<'webgl' | 'fallback'>('webgl');
  const [telemetry, setTelemetry] = useState<OpticalTelemetry>(() =>
    computeOpticalTelemetry(0.18, 0.02, 1.54, 1.05)
  );

  const activeMode = getPrismMode(modeId);

  const paramsRef = useRef({
    modeIndex: 0,
    ior: 1.54,
    dispersion: 1.05,
    haze: 0.74,
    autoSweep: false,
    paused: false,
    targetBeamAngle: 0.18,
    targetPrismRot: 0.02,
    currentBeamAngle: 0.18,
    currentPrismRot: 0.02,
    pointerActive: false,
  });

  useEffect(() => {
    paramsRef.current.modeIndex = activeMode.modeIndex;
    paramsRef.current.ior = ior;
    paramsRef.current.dispersion = dispersion;
    paramsRef.current.haze = haze;
    paramsRef.current.autoSweep = autoSweep;
    paramsRef.current.paused = paused;
  }, [activeMode.modeIndex, ior, dispersion, haze, autoSweep, paused]);

  const handleSelectMode = useCallback((id: PrismModeId) => {
    const m = getPrismMode(id);
    setModeId(id);
    setIor(m.defaultIor);
    setDispersion(m.defaultDispersion);
    setHaze(m.defaultHaze);
  }, []);

  const resetDefaults = useCallback(() => {
    const m = getPrismMode(modeId);
    setIor(m.defaultIor);
    setDispersion(m.defaultDispersion);
    setHaze(m.defaultHaze);
    setAutoSweep(false);
    setPaused(false);
    paramsRef.current.targetBeamAngle = 0.18;
    paramsRef.current.targetPrismRot = 0.02;
    paramsRef.current.pointerActive = false;
  }, [modeId]);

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

    let uRes: WebGLUniformLocation | null = null;
    let uTime: WebGLUniformLocation | null = null;
    let uBeamAngle: WebGLUniformLocation | null = null;
    let uPrismRot: WebGLUniformLocation | null = null;
    let uIor: WebGLUniformLocation | null = null;
    let uDispersion: WebGLUniformLocation | null = null;
    let uHaze: WebGLUniformLocation | null = null;
    let uMode: WebGLUniformLocation | null = null;
    let aPos = -1;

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
            uBeamAngle = gl.getUniformLocation(program, 'u_beamAngle');
            uPrismRot = gl.getUniformLocation(program, 'u_prismRot');
            uIor = gl.getUniformLocation(program, 'u_ior');
            uDispersion = gl.getUniformLocation(program, 'u_dispersion');
            uHaze = gl.getUniformLocation(program, 'u_haze');
            uMode = gl.getUniformLocation(program, 'u_mode');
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

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = stageEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const ny = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
      // Vertical pointer steers incident laser angle; horizontal steers prism rotation
      paramsRef.current.targetBeamAngle = (0.52 - ny) * 0.72 + 0.14;
      paramsRef.current.targetPrismRot = (nx - 0.5) * 0.58;
      paramsRef.current.pointerActive = true;
    };

    const onPointerMove = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
    };

    const onPointerDown = (e: PointerEvent) => {
      updatePointer(e.clientX, e.clientY);
    };

    const onPointerLeave = () => {
      paramsRef.current.pointerActive = false;
    };

    stageEl.addEventListener('pointermove', onPointerMove);
    stageEl.addEventListener('pointerdown', onPointerDown);
    stageEl.addEventListener('pointerleave', onPointerLeave);

    let simTime = 0;
    let lastNow = performance.now();
    let lastHudUpdate = 0;

    const renderFallback2D = (ctx: CanvasRenderingContext2D, t: number) => {
      const w = canvas.width;
      const h = canvas.height;
      const st = paramsRef.current;

      ctx.fillStyle = '#07090d';
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.44;
      const cy = h * 0.5;
      const r = Math.min(w, h) * 0.25;

      // Incident white laser beam
      const entryX = cx - r * 0.45;
      const entryY = cy - Math.sin(st.currentBeamAngle) * r * 0.28;
      const startX = 0;
      const startY = entryY + Math.tan(st.currentBeamAngle) * entryX;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(245, 250, 255, 0.92)';
      ctx.lineWidth = Math.max(3, h * 0.008);
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(entryX, entryY);
      ctx.stroke();

      // Dispersed spectral fan
      const exitX = cx + r * 0.38;
      const exitY = cy + r * 0.06;
      const colors = [
        '#ff2a1a',
        '#ff7b1c',
        '#ffd028',
        '#2ee872',
        '#14cbff',
        '#2c6dff',
        '#6a3ef5',
      ];
      colors.forEach((hex, idx) => {
        const frac = idx / (colors.length - 1);
        const fanAngle =
          0.12 +
          st.currentBeamAngle * 0.3 +
          (frac - 0.35) * (0.28 * st.dispersion) +
          (st.ior - 1.5) * 0.22;
        const endX = w * 1.05;
        const endY = exitY + Math.tan(fanAngle) * (endX - exitX);
        const grad = ctx.createLinearGradient(exitX, exitY, endX, endY);
        grad.addColorStop(0, hex);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.strokeStyle = grad;
        ctx.lineWidth = Math.max(10, h * 0.032);
        ctx.beginPath();
        ctx.moveTo(entryX, entryY);
        ctx.lineTo(exitX, exitY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
      });
      ctx.restore();

      // Crystal glass triangle
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(st.currentPrismRot + Math.sin(t * 0.6) * 0.01);
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(-r * 0.866, r * 0.5);
      ctx.lineTo(r * 0.866, r * 0.5);
      ctx.closePath();
      ctx.fillStyle = 'rgba(130, 175, 220, 0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 238, 255, 0.72)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    };

    const tick = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);

      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (!inViewRef.current) return;

      const st = paramsRef.current;
      if (!st.paused) {
        simTime += dt;
      }

      if (st.autoSweep && !st.paused) {
        st.targetBeamAngle = 0.16 + Math.sin(simTime * 0.78) * 0.24;
        st.targetPrismRot = Math.cos(simTime * 0.52) * 0.18;
      } else if (!st.pointerActive && !st.paused) {
        // Gentle optical lab micro-drift when idle
        const idleAngle = 0.18 + Math.sin(simTime * 0.45) * 0.035;
        const idleRot = 0.02 + Math.cos(simTime * 0.35) * 0.025;
        st.targetBeamAngle += (idleAngle - st.targetBeamAngle) * Math.min(1, dt * 1.4);
        st.targetPrismRot += (idleRot - st.targetPrismRot) * Math.min(1, dt * 1.4);
      }

      const smooth = 1 - Math.exp(-dt * 7.5);
      st.currentBeamAngle += (st.targetBeamAngle - st.currentBeamAngle) * smooth;
      st.currentPrismRot += (st.targetPrismRot - st.currentPrismRot) * smooth;

      if (now - lastHudUpdate > 110) {
        lastHudUpdate = now;
        setTelemetry(
          computeOpticalTelemetry(
            st.currentBeamAngle,
            st.currentPrismRot,
            st.ior,
            st.dispersion
          )
        );
      }

      if (useWebGL && gl && program && quadBuf) {
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
        gl.enableVertexAttribArray(aPos);
        gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, simTime);
        gl.uniform1f(uBeamAngle, st.currentBeamAngle);
        gl.uniform1f(uPrismRot, st.currentPrismRot);
        gl.uniform1f(uIor, st.ior);
        gl.uniform1f(uDispersion, st.dispersion);
        gl.uniform1f(uHaze, st.haze);
        gl.uniform1f(uMode, st.modeIndex);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else if (ctx2d) {
        renderFallback2D(ctx2d, simTime);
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
      stageEl.removeEventListener('pointerleave', onPointerLeave);
      if (gl) {
        if (aPos >= 0) gl.disableVertexAttribArray(aPos);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        if (quadBuf) gl.deleteBuffer(quadBuf);
        if (vs) gl.deleteShader(vs);
        if (fs) gl.deleteShader(fs);
        if (program) gl.deleteProgram(program);
      }
    };
  }, []);

  return (
    <section ref={sectionRef} id="prismcaustic" className="section-block prism-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 100 · 光影与 VFX · WEBGL SPECTRAL PRISM DISPERSION
            </div>
            <h2 className="specimen-title">
              WebGL 光学棱镜色散光谱与彩虹折射台{' '}
              <span className="serif-italic">Spectral Prism</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯手写 WebGL 光学片元着色器，基于斯涅尔折射定律与柯西色散曲线实时追踪 14 波段可见光；
            移动或拖拽指针即可微调入射激光仰角与棱镜旋转，观察全反射钻石焦散与丁达尔暗室散射。
          </p>
        </div>

        {/* Optical Mode Selector Bar */}
        <div className="prism-toolbar">
          <div className="prism-toolbar-group">
            <span className="prism-group-label">光学模式 · OPTICAL MODE</span>
            <div className="prism-pills" role="tablist" aria-label="棱镜光学模式">
              {PRISM_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={modeId === m.id}
                  className={`prism-pill ${modeId === m.id ? 'active' : ''}`}
                  onClick={() => handleSelectMode(m.id)}
                >
                  <span
                    className="prism-swatch"
                    style={{ background: m.swatch, color: m.swatch }}
                  />
                  <span>{m.name}</span>
                  <span className="prism-pill-en">{m.en}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="prism-toolbar-group">
            <button
              type="button"
              className={`prism-action-btn ${autoSweep ? 'active' : ''}`}
              onClick={() => setAutoSweep((v) => !v)}
            >
              <Compass size={14} />
              <span>{autoSweep ? '自动扫角中' : '开启自动扫角'}</span>
            </button>
          </div>
        </div>

        {/* Stage Frame */}
        <div
          className="prism-stage-frame"
          style={{ ['--prism-accent' as string]: activeMode.accent }}
        >
          <div ref={stageRef} className="prism-stage">
            <canvas ref={canvasRef} className="prism-canvas" />

            {/* Top Optical Telemetry HUD */}
            <div className="prism-hud-top">
              <div className="prism-chip">
                <span className={`prism-live-dot ${paused ? 'paused' : ''}`} />
                <span>
                  {engineMode === 'webgl'
                    ? 'WEBGL GLSL · 14-BAND SNELL'
                    : 'CANVAS 2D FALLBACK'}
                </span>
              </div>

              <div className="prism-hud-right">
                <div className="prism-chip">
                  <Sparkles size={12} />
                  <span>IOR {ior.toFixed(2)}</span>
                </div>
                <div className="prism-chip">
                  <span>INCIDENT {telemetry.incidentDeg}°</span>
                </div>
                <div className="prism-chip">
                  <Sun size={12} />
                  <span>DISPERSION {telemetry.dispersionDeg}°</span>
                </div>
              </div>
            </div>

            {/* Bottom Interactive Hint */}
            <div className="prism-hud-bottom">
              <span className="prism-hint-pill">
                横向移动旋转晶棱 · 纵向移动调整激光入射角 · 偏向角 {telemetry.deviationDeg}°
              </span>
            </div>
          </div>

          {/* Control Dock */}
          <div className="prism-dock">
            <div className="prism-sliders">
              <label className="prism-slider-field">
                <span className="prism-slider-label">玻璃折射率 IOR</span>
                <input
                  type="range"
                  min={1.3}
                  max={2.1}
                  step={0.01}
                  value={ior}
                  onChange={(e) => setIor(Number(e.target.value))}
                  className="prism-range"
                />
                <span className="prism-slider-val mono">{ior.toFixed(2)}</span>
              </label>

              <label className="prism-slider-field">
                <span className="prism-slider-label">阿贝色散强度</span>
                <input
                  type="range"
                  min={0.25}
                  max={2.0}
                  step={0.05}
                  value={dispersion}
                  onChange={(e) => setDispersion(Number(e.target.value))}
                  className="prism-range"
                />
                <span className="prism-slider-val mono">{dispersion.toFixed(2)}×</span>
              </label>

              <label className="prism-slider-field">
                <span className="prism-slider-label">暗室散射雾度</span>
                <input
                  type="range"
                  min={0.1}
                  max={1.5}
                  step={0.05}
                  value={haze}
                  onChange={(e) => setHaze(Number(e.target.value))}
                  className="prism-range"
                />
                <span className="prism-slider-val mono">{Math.round(haze * 100)}%</span>
              </label>
            </div>

            <div className="prism-actions">
              <button
                type="button"
                className={`prism-action-btn ${!paused ? 'active' : ''}`}
                onClick={() => setPaused((v) => !v)}
              >
                {paused ? <Play size={14} /> : <Pause size={14} />}
                <span>{paused ? '继续渲染' : '暂停暗室'}</span>
              </button>
              <button
                type="button"
                className="prism-action-btn"
                onClick={resetDefaults}
                title="重置光学参数"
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
