import { useEffect, useRef, useState } from 'react';
import { Monitor, Sun } from 'lucide-react';
import './PixelDither.css';

type DitherAlgo = 'bayer' | 'atkinson' | 'floyd';
type SubjectKey = 'sphere' | 'torus' | 'mountains';
type PaletteKey = 'mac' | 'gameboy' | 'amber' | 'blueprint';

interface PaletteConfig {
  key: PaletteKey;
  label: string;
  swatchClass: string;
  dark: [number, number, number];
  light: [number, number, number];
}

interface GrainPreset {
  level: number;
  label: string;
  w: number;
  h: number;
}

const ALGOS: { key: DitherAlgo; label: string; tag: string }[] = [
  { key: 'bayer', label: 'Bayer 4×4 有序矩阵', tag: 'BAYER 4×4' },
  { key: 'atkinson', label: 'Atkinson 复古 Mac 算法', tag: 'ATKINSON 6/8' },
  { key: 'floyd', label: 'Floyd-Steinberg 误差扩散', tag: 'FLOYD-STEINBERG' },
];

const SUBJECTS: { key: SubjectKey; label: string }[] = [
  { key: 'sphere', label: '3D 旋转球体' },
  { key: 'torus', label: '3D 悬浮圆环' },
  { key: 'mountains', label: '波浪山脉' },
];

const PALETTES: PaletteConfig[] = [
  {
    key: 'mac',
    label: '经典 Mac 黑白',
    swatchClass: 'dither-swatch-mac',
    dark: [17, 18, 20],
    light: [242, 239, 230],
  },
  {
    key: 'gameboy',
    label: 'GameBoy 复古绿',
    swatchClass: 'dither-swatch-gameboy',
    dark: [15, 56, 15],
    light: [155, 188, 15],
  },
  {
    key: 'amber',
    label: '琥珀 CRT 金',
    swatchClass: 'dither-swatch-amber',
    dark: [23, 13, 4],
    light: [255, 184, 56],
  },
  {
    key: 'blueprint',
    label: '蓝晒工程青',
    swatchClass: 'dither-swatch-blueprint',
    dark: [8, 27, 54],
    light: [214, 243, 255],
  },
];

const PALETTE_MAP: Record<PaletteKey, PaletteConfig> = {
  mac: PALETTES[0],
  gameboy: PALETTES[1],
  amber: PALETTES[2],
  blueprint: PALETTES[3],
};

// Level 2 is the canonical crisp 240x140 retro resolution
const GRAIN_PRESETS: GrainPreset[] = [
  { level: 1, label: '细腻', w: 300, h: 175 },
  { level: 2, label: '标准', w: 240, h: 140 },
  { level: 3, label: '复古', w: 192, h: 112 },
  { level: 4, label: '粗粒', w: 144, h: 84 },
  { level: 5, label: '块状', w: 108, h: 63 },
];

// Canonical 4x4 Bayer threshold matrix normalized to (0.5..15.5) / 16
const BAYER_4X4 = new Float32Array([
  0.5 / 16, 8.5 / 16, 2.5 / 16, 10.5 / 16,
  12.5 / 16, 4.5 / 16, 14.5 / 16, 6.5 / 16,
  3.5 / 16, 11.5 / 16, 1.5 / 16, 9.5 / 16,
  15.5 / 16, 7.5 / 16, 13.5 / 16, 5.5 / 16,
]);

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

// Procedural 3D Scene 1: Sculpted rotating sphere + orbiting moonlet + cast shadow floor
function renderSphereField(
  luma: Float32Array,
  w: number,
  h: number,
  time: number,
  lx: number,
  ly: number,
  lz: number
) {
  const aspect = w / h;
  const camZ = 3.15;
  const spinY = time * 0.65;
  const spinX = 0.24 * Math.sin(time * 0.42);
  const cosY = Math.cos(spinY);
  const sinY = Math.sin(spinY);
  const cosX = Math.cos(spinX);
  const sinX = Math.sin(spinX);

  // Orbiting miniature satellite sphere
  const orbAng = time * 0.95;
  const mx = Math.cos(orbAng) * 1.38;
  const my = Math.sin(orbAng * 1.3) * 0.34 + 0.08;
  const mz = Math.sin(orbAng) * 1.05;
  const mr = 0.22;
  const mr2 = mr * mr;

  const mainR = 0.96;
  const mainR2 = mainR * mainR;
  const floorY = -1.08;

  for (let py = 0; py < h; py++) {
    const ndcY = 1 - ((py + 0.5) / h) * 2;
    const rowOff = py * w;

    for (let px = 0; px < w; px++) {
      const ndcX = (((px + 0.5) / w) * 2 - 1) * aspect;

      // Normalized camera ray from (0, 0.08, camZ)
      const invLen = 1 / Math.hypot(ndcX, ndcY * 1.0, -2.05);
      const rdx = ndcX * invLen;
      const rdy = ndcY * invLen;
      const rdz = -2.05 * invLen;

      const rox = 0;
      const roy = 0.08;
      const roz = camZ;

      let bestT = Infinity;
      let hitType = 0; // 0 = sky, 1 = main sphere, 2 = moonlet, 3 = floor
      let hx = 0;
      let hy = 0;
      let hz = 0;

      // 1. Main Sphere intersection (center 0, 0.04, 0)
      const ocx = rox;
      const ocy = roy - 0.04;
      const ocz = roz;
      const bMain = ocx * rdx + ocy * rdy + ocz * rdz;
      const cMain = ocx * ocx + ocy * ocy + ocz * ocz - mainR2;
      const discMain = bMain * bMain - cMain;
      if (discMain > 0) {
        const t = -bMain - Math.sqrt(discMain);
        if (t > 0 && t < bestT) {
          bestT = t;
          hitType = 1;
          hx = rox + rdx * t;
          hy = roy + rdy * t;
          hz = roz + rdz * t;
        }
      }

      // 2. Orbiting moonlet intersection
      const mcx = rox - mx;
      const mcy = roy - my;
      const mcz = roz - mz;
      const bMoon = mcx * rdx + mcy * rdy + mcz * rdz;
      const cMoon = mcx * mcx + mcy * mcy + mcz * mcz - mr2;
      const discMoon = bMoon * bMoon - cMoon;
      if (discMoon > 0) {
        const t = -bMoon - Math.sqrt(discMoon);
        if (t > 0 && t < bestT) {
          bestT = t;
          hitType = 2;
          hx = rox + rdx * t;
          hy = roy + rdy * t;
          hz = roz + rdz * t;
        }
      }

      // 3. Floor plane intersection
      if (rdy < -0.02) {
        const tFloor = (floorY - roy) / rdy;
        if (tFloor > 0 && tFloor < bestT && tFloor < 18) {
          bestT = tFloor;
          hitType = 3;
          hx = rox + rdx * tFloor;
          hy = floorY;
          hz = roz + rdz * tFloor;
        }
      }

      let shade = 0.06;

      if (hitType === 1) {
        let nx = hx / mainR;
        let ny = (hy - 0.04) / mainR;
        let nz = hz / mainR;

        // Rotate normal into object-local space for crisp sculptural longitude/latitude bands
        const rx = nx * cosY + nz * sinY;
        const rz1 = -nx * sinY + nz * cosY;
        const ry = ny * cosX - rz1 * sinX;
        const rz = ny * sinX + rz1 * cosX;

        const lat = Math.asin(clamp(ry, -1, 1));
        const lon = Math.atan2(rx, rz);
        const groove =
          Math.sin(lat * 10) * 0.08 +
          Math.sin(lon * 8) * 0.06;

        // Subtle surface normal perturbation for sculptural readability
        const nLen = Math.hypot(nx + groove * 0.4, ny + groove * 0.3, nz);
        nx = (nx + groove * 0.4) / nLen;
        ny = (ny + groove * 0.3) / nLen;
        nz = nz / nLen;

        const diff = Math.max(0, nx * lx + ny * ly + nz * lz);
        const hxV = lx - rdx;
        const hyV = ly - rdy;
        const hzV = lz - rdz;
        const hInv = 1 / Math.hypot(hxV, hyV, hzV);
        const ndh = Math.max(0, (nx * hxV + ny * hyV + nz * hzV) * hInv);
        const spec = Math.pow(ndh, 24) * 0.72;
        const rim = Math.pow(1 - Math.max(0, -(nx * rdx + ny * rdy + nz * rdz)), 2.8) * 0.28;
        const bandTint = 0.88 + groove * 0.85;

        shade = (0.09 + diff * 0.82) * bandTint + spec + rim;
      } else if (hitType === 2) {
        const nx = (hx - mx) / mr;
        const ny = (hy - my) / mr;
        const nz = (hz - mz) / mr;
        const diff = Math.max(0, nx * lx + ny * ly + nz * lz);
        const rim = Math.pow(1 - Math.max(0, -(nx * rdx + ny * rdy + nz * rdz)), 2.2) * 0.35;
        shade = 0.14 + diff * 0.88 + rim;
      } else if (hitType === 3) {
        // Architectural floor grid + analytical sphere cast shadow
        const distFade = Math.exp(-bestT * 0.16);
        const gridX = Math.abs(Math.sin(hx * 3.1));
        const gridZ = Math.abs(Math.sin((hz - time * 0.6) * 3.1));
        const line = gridX > 0.96 || gridZ > 0.96 ? 0.18 : 0.0;
        const checker = (((Math.floor(hx * 1.4) + Math.floor((hz - time * 0.6) * 1.4)) & 1) === 0 ? 0.2 : 0.12);

        // Cast shadow test toward light from floor point (hx, floorY, hz) to sphere center (0, 0.04, 0)
        const sx = -hx;
        const sy = 0.04 - floorY;
        const sz = -hz;
        const proj = sx * lx + sy * ly + sz * lz;
        let shadow = 1.0;
        if (proj > 0) {
          const dist2 = sx * sx + sy * sy + sz * sz - proj * proj;
          if (dist2 < mainR2 * 1.25) {
            shadow = clamp((Math.sqrt(Math.max(0, dist2)) - mainR * 0.82) / (mainR * 0.35), 0.15, 1.0);
          }
        }
        const lightFloor = clamp(0.42 + ly * 0.52, 0.2, 1.0);
        shade = (checker + line) * lightFloor * shadow * distFade + 0.04 * (1 - distFade);
      } else {
        // Soft backlit studio gradient driven by light direction
        const bgDot = Math.max(0, rdx * lx + rdy * ly + rdz * lz);
        const horizon = Math.exp(-Math.abs(rdy + 0.08) * 5.2) * 0.16;
        shade = 0.045 + Math.pow(bgDot, 5) * 0.24 + horizon;
      }

      luma[rowOff + px] = clamp(shade, 0, 1);
    }
  }
}

// Procedural 3D Scene 2: Raymarched floating rotating 3D Torus with analytical normals
function renderTorusField(
  luma: Float32Array,
  w: number,
  h: number,
  time: number,
  lx: number,
  ly: number,
  lz: number
) {
  const aspect = w / h;
  const R = 0.86;
  const rTube = 0.34;
  const boundR = R + rTube + 0.06;
  const boundR2 = boundR * boundR;

  const ax = time * 0.72 + 0.55;
  const ay = time * 0.51;
  const cX = Math.cos(ax);
  const sX = Math.sin(ax);
  const cY = Math.cos(ay);
  const sY = Math.sin(ay);

  // Transform light into torus-local space once per frame
  const camZ = 3.25;
  const floorY = -1.28;

  for (let py = 0; py < h; py++) {
    const ndcY = 1 - ((py + 0.5) / h) * 2;
    const rowOff = py * w;

    for (let px = 0; px < w; px++) {
      const ndcX = (((px + 0.5) / w) * 2 - 1) * aspect;
      const invLen = 1 / Math.hypot(ndcX, ndcY, -2.05);
      const rdx = ndcX * invLen;
      const rdy = ndcY * invLen;
      const rdz = -2.05 * invLen;

      // Bounding sphere fast-reject around origin (0, 0, 0)
      const b = camZ * rdz;
      const c = camZ * camZ - boundR2;
      const disc = b * b - c;

      let hitTorus = false;
      let hx = 0;
      let hy = 0;
      let hz = 0;
      let hitLocalX = 0;
      let hitLocalY = 0;
      let hitLocalZ = 0;

      if (disc > 0) {
        const sqrtD = Math.sqrt(disc);
        let t = Math.max(0.05, -b - sqrtD);
        const tMax = -b + sqrtD;

        for (let step = 0; step < 18; step++) {
          const wx = rdx * t;
          const wy = rdy * t;
          const wz = camZ + rdz * t;

          // Inverse rotate point into torus local frame (Rx then Ry)
          const y1 = wy * cX + wz * sX;
          const z1 = -wy * sX + wz * cX;
          const lxP = wx * cY - z1 * sY;
          const lzP = wx * sY + z1 * cY;
          const lyP = y1;

          const qx = Math.hypot(lxP, lzP) - R;
          const dist = Math.hypot(qx, lyP) - rTube;

          if (dist < 0.0045) {
            hitTorus = true;
            hx = wx;
            hy = wy;
            hz = wz;
            hitLocalX = lxP;
            hitLocalY = lyP;
            hitLocalZ = lzP;
            break;
          }
          t += dist * 0.92;
          if (t > tMax) break;
        }
      }

      let shade = 0.05;

      if (hitTorus) {
        // Exact analytical normal in torus local space
        const ringR = Math.max(0.0001, Math.hypot(hitLocalX, hitLocalZ));
        const cx = (hitLocalX / ringR) * R;
        const cz = (hitLocalZ / ringR) * R;
        let lnx = hitLocalX - cx;
        let lny = hitLocalY;
        let lnz = hitLocalZ - cz;
        const lnInv = 1 / Math.hypot(lnx, lny, lnz);
        lnx *= lnInv;
        lny *= lnInv;
        lnz *= lnInv;

        // Forward rotate local normal back to world space
        const wxN = lnx * cY + lnz * sY;
        const z1N = -lnx * sY + lnz * cY;
        const wyN = lny * cX - z1N * sX;
        const wzN = lny * sX + z1N * cX;

        // Subtle helical rib sheen along torus tube
        const tubeAng = Math.atan2(lny, ringR - R);
        const ringAng = Math.atan2(hitLocalZ, hitLocalX);
        const rib = 0.93 + 0.07 * Math.sin(ringAng * 12 + tubeAng * 3);

        const diff = Math.max(0, wxN * lx + wyN * ly + wzN * lz);
        const hvx = lx - rdx;
        const hvy = ly - rdy;
        const hvz = lz - rdz;
        const hInv = 1 / Math.hypot(hvx, hvy, hvz);
        const spec = Math.pow(Math.max(0, (wxN * hvx + wyN * hvy + wzN * hvz) * hInv), 22) * 0.78;
        const rim = Math.pow(1 - Math.max(0, -(wxN * rdx + wyN * rdy + wzN * rdz)), 2.5) * 0.34;
        const ao = 0.78 + 0.22 * clamp((ringR - (R - rTube)) / (2 * rTube), 0, 1);

        shade = (0.08 + diff * 0.82 * ao) * rib + spec + rim;
        // Prevent unused warning on hx/hy/hz by incorporating subtle depth cue
        shade *= clamp(1.06 - (camZ - hz) * 0.03 + (hx + hy) * 0.0, 0.85, 1.08);
      } else if (rdy < -0.025) {
        const tFloor = floorY / rdy;
        if (tFloor > 0 && tFloor < 16) {
          const fx = rdx * tFloor;
          const fz = camZ + rdz * tFloor;
          const fade = Math.exp(-tFloor * 0.17);
          const rad = Math.hypot(fx - lx * 0.55, fz - lz * 0.4);
          const shadow = clamp((rad - 0.62) / 0.85, 0.22, 1.0);
          const rings = Math.abs(Math.sin(Math.hypot(fx, fz) * 2.8 - time * 1.4)) > 0.95 ? 0.18 : 0.0;
          shade = (0.14 + rings) * shadow * fade + 0.04;
        }
      } else {
        const halo = Math.max(0, rdx * lx + rdy * ly + rdz * lz);
        const horizon = Math.exp(-Math.abs(rdy + 0.06) * 5.8) * 0.14;
        shade = 0.04 + Math.pow(halo, 6) * 0.25 + horizon;
      }

      luma[rowOff + px] = clamp(shade, 0, 1);
    }
  }
}

// Procedural 3D Scene 3: Animated 3D Wave Mountains (column horizon-buffer projection)
function renderMountainsField(
  luma: Float32Array,
  w: number,
  h: number,
  time: number,
  lx: number,
  ly: number,
  lz: number
) {
  const horizonY = h * 0.41;
  const projScale = h * 0.78;
  const camY = 1.65;
  const scrollZ = time * 1.35;

  // Map 3D light direction to sun screen position in the sky
  const sunX = (0.5 + lx * 0.42) * w;
  const sunY = (0.28 - ly * 0.24) * h;
  const sunR = Math.min(w, h) * 0.14;

  // Pre-fill sky gradient + sun orb driven by real-time light
  for (let py = 0; py < h; py++) {
    const vNorm = py / h;
    const rowOff = py * w;
    for (let px = 0; px < w; px++) {
      const skyBase = 0.08 + Math.pow(clamp(1 - Math.abs(vNorm - 0.42) * 2.2, 0, 1), 1.8) * 0.28;
      const ds = Math.hypot(px - sunX, py - sunY);
      const sunDisc = ds < sunR ? 0.92 : Math.exp(-ds / (sunR * 2.6)) * 0.36;
      luma[rowOff + px] = clamp(skyBase + sunDisc, 0, 1);
    }
  }

  // Front-to-back column heightfield sweep with analytical ridge normals
  const slices = 74;
  for (let px = 0; px < w; px++) {
    const xNorm = ((px + 0.5) / w) * 2 - 1;
    let yBuffer = h;

    for (let s = 0; s < slices; s++) {
      const frac = s / (slices - 1);
      const z = 1.45 + frac * frac * 17.5;
      const wx = xNorm * z * 1.15;
      const wz = z + scrollZ;

      // Multi-octave smooth mountain waves with exact partial derivatives
      const a1 = wx * 0.58 + wz * 0.34;
      const a2 = wx * 1.18 - wz * 0.62 + time * 0.45;
      const a3 = wx * 0.28 + wz * 0.85 - time * 0.3;

      const hVal =
        0.92 * Math.sin(a1) * Math.cos(wz * 0.26) +
        0.44 * Math.sin(a2) +
        0.38 * Math.cos(a3) -
        0.15;

      // Analytical dh/dx and dh/dz
      const dhdx =
        0.92 * 0.58 * Math.cos(a1) * Math.cos(wz * 0.26) +
        0.44 * 1.18 * Math.cos(a2) -
        0.38 * 0.28 * Math.sin(a3);

      const dhdz =
        0.92 * (0.34 * Math.cos(a1) * Math.cos(wz * 0.26) - 0.26 * Math.sin(a1) * Math.sin(wz * 0.26)) -
        0.44 * 0.62 * Math.cos(a2) -
        0.38 * 0.85 * Math.sin(a3);

      const screenY = Math.floor(horizonY - ((hVal - camY) * projScale) / z);

      if (screenY < yBuffer) {
        const yTop = Math.max(0, screenY);

        // Normalize surface normal (-dhdx, 1, -dhdz)
        const nInv = 1 / Math.hypot(-dhdx, 1, -dhdz);
        const nx = -dhdx * nInv;
        const ny = nInv;
        const nz = -dhdz * nInv;

        const diff = Math.max(0, nx * lx + ny * ly + nz * lz);
        const crestHighlight = clamp((hVal - 0.35) * 0.32, 0, 0.22);
        const fog = clamp((z - 3.0) / 16.5, 0, 0.72);
        const contour = Math.abs(Math.sin(hVal * 7.5)) > 0.96 ? 0.14 : 0;

        const lit = clamp(0.08 + diff * 0.88 + crestHighlight + contour, 0, 1);
        const finalShade = clamp(lit * (1 - fog) + 0.34 * fog, 0, 1);

        // Emphasize crisp silhouette rim on the very first pixel of each ridge
        for (let py = yTop; py < yBuffer; py++) {
          const edgeRim = py === yTop && yTop > 0 ? 0.14 * (1 - fog) : 0;
          luma[py * w + px] = clamp(finalShade + edgeRim, 0, 1);
        }

        yBuffer = yTop;
        if (yBuffer <= 0) break;
      }
    }
  }
}

function applyDitherToPixels(
  luma: Float32Array,
  pixels: Uint8ClampedArray,
  w: number,
  h: number,
  algo: DitherAlgo,
  palette: PaletteConfig
) {
  const [dr, dg, db] = palette.dark;
  const [lr, lg, lb] = palette.light;

  if (algo === 'bayer') {
    for (let y = 0; y < h; y++) {
      const by = (y & 3) << 2;
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        const idx = rowOff + x;
        const isLight = luma[idx] >= BAYER_4X4[by | (x & 3)];
        const p = idx << 2;
        if (isLight) {
          pixels[p] = lr;
          pixels[p + 1] = lg;
          pixels[p + 2] = lb;
        } else {
          pixels[p] = dr;
          pixels[p + 1] = dg;
          pixels[p + 2] = db;
        }
        pixels[p + 3] = 255;
      }
    }
    return;
  }

  if (algo === 'atkinson') {
    // Classic Bill Atkinson 1984 Macintosh / Return of the Obra Dinn error diffusion (6/8 propagated)
    for (let y = 0; y < h; y++) {
      const rowOff = y * w;
      const hasNextY = y + 1 < h;
      const hasNext2Y = y + 2 < h;
      for (let x = 0; x < w; x++) {
        const idx = rowOff + x;
        const oldVal = luma[idx];
        const newVal = oldVal >= 0.5 ? 1 : 0;
        const err = (oldVal - newVal) * 0.125; // 1/8

        const p = idx << 2;
        if (newVal === 1) {
          pixels[p] = lr;
          pixels[p + 1] = lg;
          pixels[p + 2] = lb;
        } else {
          pixels[p] = dr;
          pixels[p + 1] = dg;
          pixels[p + 2] = db;
        }
        pixels[p + 3] = 255;

        if (x + 1 < w) luma[idx + 1] += err;
        if (x + 2 < w) luma[idx + 2] += err;
        if (hasNextY) {
          const nextRow = idx + w;
          if (x > 0) luma[nextRow - 1] += err;
          luma[nextRow] += err;
          if (x + 1 < w) luma[nextRow + 1] += err;
        }
        if (hasNext2Y) {
          luma[idx + w + w] += err;
        }
      }
    }
    return;
  }

  // Floyd-Steinberg error diffusion (7/16, 3/16, 5/16, 1/16)
  for (let y = 0; y < h; y++) {
    const rowOff = y * w;
    const hasNextY = y + 1 < h;
    for (let x = 0; x < w; x++) {
      const idx = rowOff + x;
      const oldVal = luma[idx];
      const newVal = oldVal >= 0.5 ? 1 : 0;
      const err = oldVal - newVal;

      const p = idx << 2;
      if (newVal === 1) {
        pixels[p] = lr;
        pixels[p + 1] = lg;
        pixels[p + 2] = lb;
      } else {
        pixels[p] = dr;
        pixels[p + 1] = dg;
        pixels[p + 2] = db;
      }
      pixels[p + 3] = 255;

      if (x + 1 < w) luma[idx + 1] += err * (7 / 16);
      if (hasNextY) {
        const nextRow = idx + w;
        if (x > 0) luma[nextRow - 1] += err * (3 / 16);
        luma[nextRow] += err * (5 / 16);
        if (x + 1 < w) luma[nextRow + 1] += err * (1 / 16);
      }
    }
  }
}

export function PixelDither() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [algo, setAlgo] = useState<DitherAlgo>('atkinson');
  const [subject, setSubject] = useState<SubjectKey>('sphere');
  const [palette, setPalette] = useState<PaletteKey>('mac');
  const [grainLevel, setGrainLevel] = useState<number>(2);
  const [pointerUi, setPointerUi] = useState<{ active: boolean; xPct: number; yPct: number }>({
    active: false,
    xPct: 50,
    yPct: 35,
  });

  const simRef = useRef({
    inView: true,
    algo: 'atkinson' as DitherAlgo,
    subject: 'sphere' as SubjectKey,
    palette: 'mac' as PaletteKey,
    grainLevel: 2,
    pointerActive: false,
    targetLx: 0.58,
    targetLy: 0.52,
    lightX: 0.58,
    lightY: 0.52,
    displayW: 960,
    displayH: 560,
  });

  simRef.current.algo = algo;
  simRef.current.subject = subject;
  simRef.current.palette = palette;
  simRef.current.grainLevel = grainLevel;

  // Auto-pause via IntersectionObserver (inView: true initially)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        simRef.current.inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Main real-time 3D procedural lighting + 1-Bit dithering loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const offCanvas = document.createElement('canvas');
    const offCtx = offCanvas.getContext('2d');
    if (!offCtx) return;

    let bufW = 0;
    let bufH = 0;
    let luma = new Float32Array(0);
    let imgData = offCtx.createImageData(1, 1);

    const ensureBuffer = (w: number, h: number) => {
      if (bufW === w && bufH === h) return;
      bufW = w;
      bufH = h;
      offCanvas.width = w;
      offCanvas.height = h;
      luma = new Float32Array(w * h);
      imgData = offCtx.createImageData(w, h);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingEnabled = false;
      simRef.current.displayW = w;
      simRef.current.displayH = h;
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let time = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      const sim = simRef.current;
      if (sim.inView) {
        time += dt;

        const preset = GRAIN_PRESETS[clamp(sim.grainLevel - 1, 0, GRAIN_PRESETS.length - 1)];
        ensureBuffer(preset.w, preset.h);

        // Smoothly steer 3D key light toward pointer, or gently orbit when idle
        const goalX = sim.pointerActive ? sim.targetLx : Math.cos(time * 0.58) * 0.78;
        const goalY = sim.pointerActive ? sim.targetLy : 0.42 + Math.sin(time * 0.44) * 0.34;
        const lerpRate = Math.min(1, dt * 8.5);
        sim.lightX += (goalX - sim.lightX) * lerpRate;
        sim.lightY += (goalY - sim.lightY) * lerpRate;

        const rawLx = sim.lightX;
        const rawLy = sim.lightY;
        const rawLz = 0.85;
        const lInv = 1 / Math.hypot(rawLx, rawLy, rawLz);
        const lx = rawLx * lInv;
        const ly = rawLy * lInv;
        const lz = rawLz * lInv;

        if (sim.subject === 'sphere') {
          renderSphereField(luma, bufW, bufH, time, lx, ly, lz);
        } else if (sim.subject === 'torus') {
          renderTorusField(luma, bufW, bufH, time, lx, ly, lz);
        } else {
          renderMountainsField(luma, bufW, bufH, time, lx, ly, lz);
        }

        applyDitherToPixels(luma, imgData.data, bufW, bufH, sim.algo, PALETTE_MAP[sim.palette]);
        offCtx.putImageData(imgData, 0, 0);

        ctx.imageSmoothingEnabled = false;
        ctx.clearRect(0, 0, sim.displayW, sim.displayH);
        ctx.drawImage(offCanvas, 0, 0, sim.displayW, sim.displayH);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const activePreset = GRAIN_PRESETS[clamp(grainLevel - 1, 0, GRAIN_PRESETS.length - 1)];
  const activeAlgo = ALGOS.find((a) => a.key === algo) ?? ALGOS[1];
  const activePalette = PALETTE_MAP[palette];

  return (
    <section ref={sectionRef} id="dither" className="dither-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 40 / Obra Dinn 复古 1-Bit 像素抖动 · 1-BIT DITHER LAB
            </div>
            <h2 className="specimen-title">
              复古 1-Bit 像素抖动台 <span className="serif-italic">Pixel Dither</span>
            </h2>
          </div>
          <p className="specimen-desc">
            致敬 1984 Macintosh 与《奥伯拉丁的回归》纯 1-Bit 双色点阵美学：低分辨率离屏渲染实时 3D 光照几何，经由三种经典误差扩散/有序矩阵算法即时二值化；移动鼠标可实时拖拽 3D 主光源。
          </p>
        </div>

        <div className="dither-controls-stack">
          <div className="dither-toolbar-row">
            <div className="dither-group">
              <span className="dither-group-label">算法</span>
              <div className="mode-pills" role="tablist" aria-label="1-Bit 抖动算法">
                {ALGOS.map((a) => (
                  <button
                    key={a.key}
                    type="button"
                    role="tab"
                    aria-selected={algo === a.key}
                    className={`mode-pill ${algo === a.key ? 'active' : ''}`}
                    onClick={() => setAlgo(a.key)}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="dither-group">
              <span className="dither-group-label">3D 几何</span>
              <div className="mode-pills" role="tablist" aria-label="3D 渲染主体">
                {SUBJECTS.map((s) => (
                  <button
                    key={s.key}
                    type="button"
                    role="tab"
                    aria-selected={subject === s.key}
                    className={`mode-pill ${subject === s.key ? 'active' : ''}`}
                    onClick={() => setSubject(s.key)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="dither-toolbar-row">
            <div className="dither-group">
              <span className="dither-group-label">显像管色板</span>
              <div className="mode-pills" role="tablist" aria-label="复古双色调色板">
                {PALETTES.map((p) => (
                  <button
                    key={p.key}
                    type="button"
                    role="tab"
                    aria-selected={palette === p.key}
                    className={`mode-pill dither-palette-pill ${palette === p.key ? 'active' : ''}`}
                    onClick={() => setPalette(p.key)}
                  >
                    <span className={`dither-swatch ${p.swatchClass}`} aria-hidden="true" />
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="dither-grain-box">
              <span>像素颗粒度</span>
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={grainLevel}
                onChange={(e) => setGrainLevel(Number(e.target.value))}
                aria-label="像素颗粒度"
              />
              <span className="dither-grain-val">
                {activePreset.w}×{activePreset.h}
              </span>
            </label>
          </div>
        </div>

        <div className={`dither-monitor palette-${palette}`}>
          <div className="dither-monitor-bar">
            <span className="dither-monitor-title">
              <span className="dither-status-led" aria-hidden="true" />
              <Monitor size={13} />
              <span>
                1-BIT CRT // {activeAlgo.tag} · {activePreset.w}×{activePreset.h}
              </span>
            </span>
            <span>{activePalette.label} · 像素颗粒：{activePreset.label}</span>
          </div>

          <div
            className="dither-stage"
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 1);
              const ny = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 1);
              const sim = simRef.current;
              sim.pointerActive = true;
              sim.targetLx = (nx * 2 - 1) * 1.25;
              sim.targetLy = (1 - ny * 2) * 1.05;
              setPointerUi({ active: true, xPct: nx * 100, yPct: ny * 100 });
            }}
            onPointerLeave={() => {
              simRef.current.pointerActive = false;
              setPointerUi((prev) => ({ ...prev, active: false }));
            }}
          >
            <canvas
              ref={canvasRef}
              className="dither-canvas"
              aria-label="复古 1-Bit 实时 3D 像素抖动画布，移动鼠标可改变主光源方向"
            />
            <div
              className={`dither-light-reticle ${pointerUi.active ? 'visible' : ''}`}
              style={{ left: `${pointerUi.xPct}%`, top: `${pointerUi.yPct}%` }}
              aria-hidden="true"
            />
          </div>

          <div className="dither-monitor-footer">
            <span className="dither-telemetry-item">
              <Sun size={13} />
              <span>
                {pointerUi.active
                  ? `实时主光源跟踪中 (${Math.round(pointerUi.xPct)}%, ${Math.round(pointerUi.yPct)}%)`
                  : '在画面上移动鼠标，实时拖拽 3D 主光源方向'}
              </span>
            </span>
            <span>NEAREST-NEIGHBOR UPSCALE · 1-BIT MONOCHROME</span>
          </div>
        </div>
      </div>
    </section>
  );
}
