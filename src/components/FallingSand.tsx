import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Droplets,
  Eraser,
  Flame,
  Mountain,
  Pause,
  Play,
  Shuffle,
  Sparkles,
  Trash2,
  Trees,
} from 'lucide-react';
import './FallingSand.css';

const GRID_W = 180;
const GRID_H = 100;
const TOTAL_CELLS = GRID_W * GRID_H;

// Cellular automata element IDs
const EL_EMPTY = 0;
const EL_SAND = 1;
const EL_WATER = 2;
const EL_FIRE = 3;
const EL_STONE = 4;
const EL_WOOD = 5;
const EL_STEAM = 6;
const EL_EMBER = 7;

type BrushKey = 'sand' | 'water' | 'fire' | 'stone' | 'wood' | 'erase';

interface BrushOption {
  key: BrushKey;
  label: string;
  elementId: number;
  swatchClass: string;
  activeClass: string;
}

const BRUSH_OPTIONS: BrushOption[] = [
  { key: 'sand', label: '流沙 · Sand', elementId: EL_SAND, swatchClass: 'sand-swatch-sand', activeClass: 'active-sand' },
  { key: 'water', label: '清水 · Water', elementId: EL_WATER, swatchClass: 'sand-swatch-water', activeClass: 'active-water' },
  { key: 'fire', label: '烈火 · Fire', elementId: EL_FIRE, swatchClass: 'sand-swatch-fire', activeClass: 'active-fire' },
  { key: 'stone', label: '石壁 · Stone', elementId: EL_STONE, swatchClass: 'sand-swatch-stone', activeClass: 'active-stone' },
  { key: 'wood', label: '木块 · Wood', elementId: EL_WOOD, swatchClass: 'sand-swatch-wood', activeClass: 'active-wood' },
  { key: 'erase', label: '橡皮擦 · Erase', elementId: EL_EMPTY, swatchClass: 'sand-swatch-erase', activeClass: 'active-erase' },
];

const BRUSH_ELEMENT_MAP: Record<BrushKey, number> = {
  sand: EL_SAND,
  water: EL_WATER,
  fire: EL_FIRE,
  stone: EL_STONE,
  wood: EL_WOOD,
  erase: EL_EMPTY,
};

interface Spout {
  x: number;
  y: number;
  el: number;
  rate: number;
  radius: number;
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function FallingSand() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [brush, setBrush] = useState<BrushKey>('sand');
  const [brushSize, setBrushSize] = useState<number>(4);
  const [paused, setPaused] = useState<boolean>(false);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [particleCount, setParticleCount] = useState<number>(0);

  const simRef = useRef({
    inView: true,
    paused: false,
    brush: 'sand' as BrushKey,
    brushSize: 4,
    cells: new Uint8Array(TOTAL_CELLS),
    colorVar: new Uint8Array(TOTAL_CELLS),
    life: new Uint8Array(TOTAL_CELLS),
    updated: new Uint8Array(TOTAL_CELLS),
    tick: 0,
    sceneIndex: 0,
    spouts: [] as Spout[],
    spoutBudget: 0,
    pointerDown: false,
    pointerInside: false,
    gx: 90,
    gy: 50,
    prevGx: 90,
    prevGy: 50,
    displayW: 900,
    displayH: 500,
  });

  simRef.current.brush = brush;
  simRef.current.brushSize = brushSize;
  simRef.current.paused = paused;

  const setCell = useCallback((x: number, y: number, el: number) => {
    if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) return;
    const sim = simRef.current;
    const idx = y * GRID_W + x;
    sim.cells[idx] = el;

    if (el === EL_EMPTY) {
      sim.colorVar[idx] = 0;
      sim.life[idx] = 0;
    } else if (el === EL_SAND) {
      sim.colorVar[idx] = Math.floor(Math.random() * 256);
      sim.life[idx] = 0;
    } else if (el === EL_WATER) {
      sim.colorVar[idx] = Math.floor(Math.random() * 256);
      sim.life[idx] = 0;
    } else if (el === EL_FIRE) {
      sim.colorVar[idx] = Math.floor(Math.random() * 256);
      sim.life[idx] = 18 + Math.floor(Math.random() * 24);
    } else if (el === EL_STONE) {
      // Subtle architectural strata texture
      sim.colorVar[idx] = ((y * 23 + x * 7 + Math.floor(Math.random() * 34)) & 255);
      sim.life[idx] = 0;
    } else if (el === EL_WOOD) {
      // Warm horizontal timber grain
      sim.colorVar[idx] = ((y * 37 + (x >> 1) * 5 + Math.floor(Math.random() * 18)) & 255);
      sim.life[idx] = 0;
    } else if (el === EL_STEAM) {
      sim.colorVar[idx] = Math.floor(Math.random() * 256);
      sim.life[idx] = 36 + Math.floor(Math.random() * 44);
    } else if (el === EL_EMBER) {
      sim.colorVar[idx] = Math.floor(Math.random() * 256);
      sim.life[idx] = 65 + Math.floor(Math.random() * 85);
    }
  }, []);

  const drawThickLine = useCallback(
    (x0: number, y0: number, x1: number, y1: number, thickness: number, el: number) => {
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let s = 0; s <= steps; s++) {
        const cx = Math.round(x0 + ((x1 - x0) * s) / steps);
        const cy = Math.round(y0 + ((y1 - y0) * s) / steps);
        for (let dy = -thickness; dy <= thickness; dy++) {
          for (let dx = -thickness; dx <= thickness; dx++) {
            if (dx * dx + dy * dy <= thickness * thickness + 1) {
              setCell(cx + dx, cy + dy, el);
            }
          }
        }
      }
    },
    [setCell]
  );

  const fillRect = useCallback(
    (x: number, y: number, w: number, h: number, el: number) => {
      for (let py = y; py < y + h; py++) {
        for (let px = x; px < x + w; px++) {
          setCell(px, py, el);
        }
      }
    },
    [setCell]
  );

  const countActiveParticles = useCallback(() => {
    const cells = simRef.current.cells;
    let count = 0;
    for (let i = 0; i < TOTAL_CELLS; i++) {
      if (cells[i] !== EL_EMPTY) count++;
    }
    return count;
  }, []);

  // Build an alive architectural hourglass + waterfall + glowing campfire scene
  const buildScene = useCallback(
    (variant: number) => {
      const sim = simRef.current;
      sim.cells.fill(EL_EMPTY);
      sim.colorVar.fill(0);
      sim.life.fill(0);
      sim.updated.fill(0);
      sim.spouts = [];
      sim.spoutBudget = 220;

      if (variant % 3 === 0) {
        // Default signature scene: Two stone funnel platforms + sand & water waterfall + glowing campfire!
        // Upper-left & upper-right hourglass funnel walls
        drawThickLine(18, 22, 54, 42, 2, EL_STONE);
        drawThickLine(98, 22, 62, 42, 2, EL_STONE);

        // Second mid-level deflecting stone funnel shelf
        drawThickLine(32, 62, 74, 72, 2, EL_STONE);
        drawThickLine(104, 56, 82, 72, 2, EL_STONE);

        // Right-side terraced waterfall aqueduct & stone catch basin
        drawThickLine(108, 28, 134, 34, 2, EL_STONE);
        drawThickLine(126, 52, 162, 46, 2, EL_STONE);

        // Lower stone basin on the left-center to catch flowing water & sand
        drawThickLine(14, 86, 14, 97, 2, EL_STONE);
        drawThickLine(14, 97, 114, 97, 2, EL_STONE);
        drawThickLine(114, 84, 114, 97, 2, EL_STONE);

        // Cozy stone firepit hearth on bottom-right
        drawThickLine(126, 93, 166, 93, 2, EL_STONE);
        drawThickLine(126, 88, 126, 93, 1, EL_STONE);
        drawThickLine(166, 88, 166, 93, 1, EL_STONE);

        // Warm wood logs stacked in the campfire hearth
        fillRect(136, 87, 20, 4, EL_WOOD);
        fillRect(140, 83, 12, 4, EL_WOOD);
        // Ignite top of logs into embers & lively flame
        for (let x = 141; x <= 151; x++) {
          setCell(x, 83, EL_EMBER);
          setCell(x, 82, EL_FIRE);
          if (x % 2 === 0) setCell(x, 81, EL_FIRE);
        }

        // Pre-fill golden sand pile sitting inside the upper hourglass funnel + mid-air cascade
        for (let y = 11; y <= 39; y++) {
          const halfSpan = Math.max(2, Math.floor((41 - y) * 0.92));
          for (let x = 58 - halfSpan; x <= 58 + halfSpan; x++) {
            if (sim.cells[y * GRID_W + x] === EL_EMPTY && Math.random() < 0.78) {
              setCell(x, y, EL_SAND);
            }
          }
        }

        // Initial shimmering water pool & cascading waterfall stream on the right
        for (let y = 14; y <= 28; y++) {
          for (let x = 113; x <= 130; x++) {
            if (sim.cells[y * GRID_W + x] === EL_EMPTY && Math.random() < 0.82) {
              setCell(x, y, EL_WATER);
            }
          }
        }
        // Shallow pool already waiting in the lower basin
        for (let y = 90; y <= 95; y++) {
          for (let x = 18; x <= 110; x++) {
            if (sim.cells[y * GRID_W + x] === EL_EMPTY) {
              setCell(x, y, EL_WATER);
            }
          }
        }

        // Gentle short-lived initial pour spouts so the waterfall & sand hourglass stay lively right after mount
        sim.spouts = [
          { x: 58, y: 6, el: EL_SAND, rate: 0.75, radius: 2 },
          { x: 121, y: 8, el: EL_WATER, rate: 0.85, radius: 2 },
        ];
      } else if (variant % 3 === 1) {
        // Variant 2: Twin Alchemy Hourglasses + Wooden Bridge + Furnace
        drawThickLine(14, 18, 48, 40, 2, EL_STONE);
        drawThickLine(86, 18, 56, 40, 2, EL_STONE);

        drawThickLine(94, 18, 124, 40, 2, EL_STONE);
        drawThickLine(166, 18, 132, 40, 2, EL_STONE);

        // Wooden plank bridge across the central chasm
        fillRect(44, 64, 92, 4, EL_WOOD);
        // Stone support pillars
        drawThickLine(42, 64, 42, 96, 2, EL_STONE);
        drawThickLine(138, 64, 138, 96, 2, EL_STONE);
        drawThickLine(20, 96, 160, 96, 2, EL_STONE);

        // Campfire on the right end of the wooden bridge
        for (let x = 116; x <= 128; x++) {
          setCell(x, 64, EL_EMBER);
          setCell(x, 62, EL_FIRE);
          setCell(x, 63, EL_FIRE);
        }

        // Sand in left hourglass, water in right hourglass
        for (let y = 10; y <= 36; y++) {
          const span = Math.max(2, Math.floor((38 - y) * 0.95));
          for (let x = 52 - span; x <= 52 + span; x++) {
            if (sim.cells[y * GRID_W + x] === EL_EMPTY && Math.random() < 0.82) {
              setCell(x, y, EL_SAND);
            }
          }
          for (let x = 128 - span; x <= 128 + span; x++) {
            if (sim.cells[y * GRID_W + x] === EL_EMPTY && Math.random() < 0.78) {
              setCell(x, y, EL_WATER);
            }
          }
        }

        sim.spouts = [
          { x: 52, y: 6, el: EL_SAND, rate: 0.7, radius: 2 },
          { x: 128, y: 6, el: EL_WATER, rate: 0.75, radius: 2 },
        ];
      } else {
        // Variant 3: Zig-Zag Cascade Terraces + Central Volcano Hearth
        drawThickLine(16, 24, 78, 34, 2, EL_STONE);
        drawThickLine(164, 24, 102, 34, 2, EL_STONE);
        drawThickLine(44, 54, 136, 54, 2, EL_STONE);
        // Carve center drain gap in middle terrace
        fillRect(85, 51, 10, 7, EL_EMPTY);

        // Lower angled deflectors
        drawThickLine(20, 74, 62, 86, 2, EL_STONE);
        drawThickLine(160, 74, 118, 86, 2, EL_STONE);
        drawThickLine(54, 96, 126, 96, 2, EL_STONE);

        // Wood pile on the lower left terrace with flickering embers
        fillRect(26, 67, 20, 5, EL_WOOD);
        for (let x = 31; x <= 41; x++) {
          setCell(x, 67, EL_EMBER);
          setCell(x, 65, EL_FIRE);
        }

        // Sand on left upper ramp, water on right upper ramp
        for (let y = 10; y <= 26; y++) {
          for (let x = 22; x <= 68; x++) {
            if (sim.cells[y * GRID_W + x] === EL_EMPTY && Math.random() < 0.65) {
              setCell(x, y, EL_SAND);
            }
          }
          for (let x = 112; x <= 158; x++) {
            if (sim.cells[y * GRID_W + x] === EL_EMPTY && Math.random() < 0.7) {
              setCell(x, y, EL_WATER);
            }
          }
        }

        sim.spouts = [
          { x: 42, y: 6, el: EL_SAND, rate: 0.65, radius: 2 },
          { x: 138, y: 6, el: EL_WATER, rate: 0.7, radius: 2 },
        ];
      }

      setParticleCount(countActiveParticles());
    },
    [countActiveParticles, drawThickLine, fillRect, setCell]
  );

  const paintBrushAt = useCallback(
    (gx: number, gy: number) => {
      const sim = simRef.current;
      const el = BRUSH_ELEMENT_MAP[sim.brush];
      const r = sim.brushSize;
      const r2 = r * r;

      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r2) continue;
          const x = gx + dx;
          const y = gy + dy;
          if (x < 0 || x >= GRID_W || y < 0 || y >= GRID_H) continue;

          // Scatter granular/fluid brushes naturally so streams feel organic
          if ((el === EL_SAND || el === EL_WATER || el === EL_FIRE) && r > 1 && Math.random() > 0.62) {
            continue;
          }
          const idx = y * GRID_W + x;
          // Erase & solid builders always overwrite; granular brushes respect stone/wood
          if (el === EL_EMPTY || el === EL_STONE || el === EL_WOOD) {
            setCell(x, y, el);
          } else if (el === EL_FIRE) {
            if (sim.cells[idx] === EL_WOOD) {
              setCell(x, y, EL_EMBER);
            } else if (sim.cells[idx] === EL_EMPTY || sim.cells[idx] === EL_STEAM) {
              setCell(x, y, EL_FIRE);
            }
          } else if (sim.cells[idx] === EL_EMPTY || sim.cells[idx] === EL_STEAM) {
            setCell(x, y, el);
          }
        }
      }
    },
    [setCell]
  );

  const paintStroke = useCallback(
    (x0: number, y0: number, x1: number, y1: number) => {
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let s = 0; s <= steps; s++) {
        const px = Math.round(x0 + ((x1 - x0) * s) / steps);
        const py = Math.round(y0 + ((y1 - y0) * s) / steps);
        paintBrushAt(px, py);
      }
    },
    [paintBrushAt]
  );

  const handleRandomScene = () => {
    simRef.current.sceneIndex += 1;
    buildScene(simRef.current.sceneIndex);
  };

  const handleClear = () => {
    const sim = simRef.current;
    sim.cells.fill(EL_EMPTY);
    sim.colorVar.fill(0);
    sim.life.fill(0);
    sim.spouts = [];
    sim.spoutBudget = 0;
    setParticleCount(0);
  };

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

  // Main Cellular Automata & Crisp Retro Upscaled Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Offscreen 180x100 pixel buffer for crisp nearest-neighbor upscaling
    const offCanvas = document.createElement('canvas');
    offCanvas.width = GRID_W;
    offCanvas.height = GRID_H;
    const offCtx = offCanvas.getContext('2d');
    if (!offCtx) return;
    const imgData = offCtx.createImageData(GRID_W, GRID_H);
    const pixels = imgData.data;

    // Initialize attractive opening scene on mount
    buildScene(0);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      simRef.current.displayW = w;
      simRef.current.displayH = h;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const swapCells = (a: number, b: number, stamp: number) => {
      const sim = simRef.current;
      const tmpEl = sim.cells[a];
      const tmpCol = sim.colorVar[a];
      const tmpLife = sim.life[a];

      sim.cells[a] = sim.cells[b];
      sim.colorVar[a] = sim.colorVar[b];
      sim.life[a] = sim.life[b];

      sim.cells[b] = tmpEl;
      sim.colorVar[b] = tmpCol;
      sim.life[b] = tmpLife;

      sim.updated[a] = stamp;
      sim.updated[b] = stamp;
    };

    const stepSimulation = () => {
      const sim = simRef.current;
      const { cells, colorVar, life, updated } = sim;
      sim.tick = (sim.tick + 1) & 0xffff;
      const stamp = (sim.tick & 254) + 1; // 1..255 non-zero stamp

      // Emit initial waterfall/hourglass spouts for the first ~220 ticks so the scene cascades organically
      if (sim.spoutBudget > 0 && sim.spouts.length > 0) {
        sim.spoutBudget -= 1;
        for (let s = 0; s < sim.spouts.length; s++) {
          const sp = sim.spouts[s];
          if (Math.random() < sp.rate) {
            for (let dx = -sp.radius; dx <= sp.radius; dx++) {
              if (Math.random() < 0.55) {
                const sx = sp.x + dx;
                const sy = sp.y;
                if (sx >= 0 && sx < GRID_W && cells[sy * GRID_W + sx] === EL_EMPTY) {
                  setCell(sx, sy, sp.el);
                }
              }
            }
          }
        }
      }

      // Continuous drawing while holding pointer down
      if (sim.pointerDown) {
        paintBrushAt(sim.gx, sim.gy);
      }

      const flipDir = (sim.tick & 1) === 0;

      // Bottom-up scan for gravity-driven elements + fire/wood reactions
      for (let y = GRID_H - 1; y >= 0; y--) {
        for (let stepX = 0; stepX < GRID_W; stepX++) {
          const x = flipDir ? stepX : GRID_W - 1 - stepX;
          const idx = y * GRID_W + x;
          if (updated[idx] === stamp) continue;

          const el = cells[idx];
          if (el === EL_EMPTY || el === EL_STONE || el === EL_WOOD) continue;

          if (el === EL_SAND) {
            if (y < GRID_H - 1) {
              const below = idx + GRID_W;
              const belowEl = cells[below];
              if (belowEl === EL_EMPTY || belowEl === EL_WATER || belowEl === EL_STEAM) {
                swapCells(idx, below, stamp);
                continue;
              }
              const dirFirst = Math.random() < 0.5 ? -1 : 1;
              const x1 = x + dirFirst;
              const x2 = x - dirFirst;
              if (x1 >= 0 && x1 < GRID_W) {
                const diag1 = below + dirFirst;
                const d1El = cells[diag1];
                if (d1El === EL_EMPTY || d1El === EL_WATER || d1El === EL_STEAM) {
                  swapCells(idx, diag1, stamp);
                  continue;
                }
              }
              if (x2 >= 0 && x2 < GRID_W) {
                const diag2 = below - dirFirst;
                const d2El = cells[diag2];
                if (d2El === EL_EMPTY || d2El === EL_WATER || d2El === EL_STEAM) {
                  swapCells(idx, diag2, stamp);
                  continue;
                }
              }
            }
          } else if (el === EL_WATER) {
            // Check immediate neighbors for Fire / Ember -> extinguish into rising Steam!
            let quenched = false;
            const nOffsets = [
              y > 0 ? idx - GRID_W : -1,
              y < GRID_H - 1 ? idx + GRID_W : -1,
              x > 0 ? idx - 1 : -1,
              x < GRID_W - 1 ? idx + 1 : -1,
            ];
            for (let k = 0; k < 4; k++) {
              const nIdx = nOffsets[k];
              if (nIdx < 0) continue;
              const nEl = cells[nIdx];
              if (nEl === EL_FIRE || nEl === EL_EMBER) {
                // Fire + Water -> rising Steam!
                cells[nIdx] = EL_STEAM;
                life[nIdx] = 44 + Math.floor(Math.random() * 38);
                colorVar[nIdx] = Math.floor(Math.random() * 256);
                updated[nIdx] = stamp;

                if (Math.random() < 0.65) {
                  cells[idx] = EL_STEAM;
                  life[idx] = 34 + Math.floor(Math.random() * 34);
                  updated[idx] = stamp;
                  quenched = true;
                }
                break;
              }
            }
            if (quenched) continue;

            if (y < GRID_H - 1) {
              const below = idx + GRID_W;
              if (cells[below] === EL_EMPTY || cells[below] === EL_STEAM) {
                swapCells(idx, below, stamp);
                continue;
              }
              const dir = Math.random() < 0.5 ? -1 : 1;
              const nx1 = x + dir;
              const nx2 = x - dir;
              if (nx1 >= 0 && nx1 < GRID_W && cells[below + dir] === EL_EMPTY) {
                swapCells(idx, below + dir, stamp);
                continue;
              }
              if (nx2 >= 0 && nx2 < GRID_W && cells[below - dir] === EL_EMPTY) {
                swapCells(idx, below - dir, stamp);
                continue;
              }
            }

            // Horizontal dispersion so water pools level out swiftly
            const hDir = Math.random() < 0.5 ? -1 : 1;
            let moved = false;
            for (let dist = 1; dist <= 3; dist++) {
              const tx = x + hDir * dist;
              if (tx < 0 || tx >= GRID_W) break;
              const tIdx = y * GRID_W + tx;
              if (cells[tIdx] === EL_EMPTY) {
                swapCells(idx, tIdx, stamp);
                moved = true;
                break;
              } else if (cells[tIdx] !== EL_WATER) {
                break;
              }
            }
            if (!moved) {
              const tx = x - hDir;
              if (tx >= 0 && tx < GRID_W && cells[y * GRID_W + tx] === EL_EMPTY) {
                swapCells(idx, y * GRID_W + tx, stamp);
              }
            }
          } else if (el === EL_FIRE) {
            if (life[idx] <= 1) {
              cells[idx] = EL_EMPTY;
              life[idx] = 0;
              updated[idx] = stamp;
              continue;
            }
            life[idx] -= 1;

            // Ignite neighboring wood or boil neighboring water into steam
            const nCoords: [number, number][] = [
              [x, y - 1],
              [x, y + 1],
              [x - 1, y],
              [x + 1, y],
            ];
            let turnedToSteam = false;
            for (let k = 0; k < 4; k++) {
              const nx = nCoords[k][0];
              const ny = nCoords[k][1];
              if (nx < 0 || nx >= GRID_W || ny < 0 || ny >= GRID_H) continue;
              const nIdx = ny * GRID_W + nx;
              const nEl = cells[nIdx];
              if (nEl === EL_WATER) {
                cells[idx] = EL_STEAM;
                life[idx] = 48 + Math.floor(Math.random() * 34);
                updated[idx] = stamp;
                if (Math.random() < 0.45) {
                  cells[nIdx] = EL_STEAM;
                  life[nIdx] = 36 + Math.floor(Math.random() * 28);
                  updated[nIdx] = stamp;
                }
                turnedToSteam = true;
                break;
              } else if (nEl === EL_WOOD && Math.random() < 0.085) {
                cells[nIdx] = EL_EMBER;
                life[nIdx] = 75 + Math.floor(Math.random() * 90);
                updated[nIdx] = stamp;
              }
            }
            if (turnedToSteam) continue;

            // Flicker upward
            if (y > 0) {
              const drift = Math.floor(Math.random() * 3) - 1;
              const tx = clamp(x + drift, 0, GRID_W - 1);
              const tIdx = (y - 1) * GRID_W + tx;
              if (cells[tIdx] === EL_EMPTY) {
                swapCells(idx, tIdx, stamp);
                continue;
              }
            }
          } else if (el === EL_EMBER) {
            if (life[idx] <= 1) {
              cells[idx] = Math.random() < 0.25 ? EL_FIRE : EL_EMPTY;
              life[idx] = cells[idx] === EL_FIRE ? 14 : 0;
              updated[idx] = stamp;
              continue;
            }
            if ((sim.tick & 1) === 0) {
              life[idx] -= 1;
            }

            // Emit rising tongues of fire & slowly spread to adjacent wood
            if (y > 0) {
              const above = idx - GRID_W;
              if (cells[above] === EL_EMPTY && Math.random() < 0.26) {
                cells[above] = EL_FIRE;
                life[above] = 16 + Math.floor(Math.random() * 22);
                colorVar[above] = Math.floor(Math.random() * 256);
                updated[above] = stamp;
              }
            }
            if (Math.random() < 0.045) {
              const dir = Math.floor(Math.random() * 4);
              const nx = x + (dir === 0 ? 1 : dir === 1 ? -1 : 0);
              const ny = y + (dir === 2 ? 1 : dir === 3 ? -1 : 0);
              if (nx >= 0 && nx < GRID_W && ny >= 0 && ny < GRID_H) {
                const nIdx = ny * GRID_W + nx;
                if (cells[nIdx] === EL_WOOD) {
                  cells[nIdx] = EL_EMBER;
                  life[nIdx] = 70 + Math.floor(Math.random() * 90);
                  updated[nIdx] = stamp;
                }
              }
            }
          }
        }
      }

      // Top-down scan for rising Steam so it ascends smoothly without skipping multiple rows per tick
      for (let y = 0; y < GRID_H; y++) {
        for (let stepX = 0; stepX < GRID_W; stepX++) {
          const x = flipDir ? stepX : GRID_W - 1 - stepX;
          const idx = y * GRID_W + x;
          if (updated[idx] === stamp || cells[idx] !== EL_STEAM) continue;

          if (life[idx] <= 1) {
            cells[idx] = EL_EMPTY;
            life[idx] = 0;
            updated[idx] = stamp;
            continue;
          }
          life[idx] -= 1;

          if (y > 0) {
            const drift = Math.floor(Math.random() * 3) - 1;
            const tx = clamp(x + drift, 0, GRID_W - 1);
            const upIdx = (y - 1) * GRID_W + tx;
            if (cells[upIdx] === EL_EMPTY) {
              swapCells(idx, upIdx, stamp);
              continue;
            }
          }
          // Lateral billow when trapped under ceiling or stone overhang
          const side = Math.random() < 0.5 ? -1 : 1;
          const sx = x + side;
          if (sx >= 0 && sx < GRID_W && cells[y * GRID_W + sx] === EL_EMPTY) {
            swapCells(idx, y * GRID_W + sx, stamp);
          }
        }
      }
    };

    const renderPixels = () => {
      const sim = simRef.current;
      const { cells, colorVar, life, tick } = sim;
      let activeCount = 0;

      for (let y = 0; y < GRID_H; y++) {
        const rowOffset = y * GRID_W;
        for (let x = 0; x < GRID_W; x++) {
          const idx = rowOffset + x;
          const el = cells[idx];
          const p = idx * 4;

          if (el === EL_EMPTY) {
            // Architectural dark obsidian lab grid backdrop
            const onGrid = x % 15 === 0 || y % 15 === 0;
            const vGrad = (y * 6) / GRID_H;
            pixels[p] = (onGrid ? 15 : 8) + vGrad;
            pixels[p + 1] = (onGrid ? 18 : 10) + vGrad;
            pixels[p + 2] = (onGrid ? 25 : 15) + vGrad;
            pixels[p + 3] = 255;
            continue;
          }

          activeCount++;
          const v = colorVar[idx];

          if (el === EL_SAND) {
            // Warm gold / ochre / sunbaked amber grain variation
            const tone = (v & 63) - 24;
            pixels[p] = clamp(228 + Math.round(tone * 0.65), 188, 252);
            pixels[p + 1] = clamp(178 + Math.round(tone * 0.85), 130, 224);
            pixels[p + 2] = clamp(88 + Math.round(tone * 0.65), 48, 138);
            pixels[p + 3] = 255;
          } else if (el === EL_WATER) {
            // Shimmering translucent cerulean/cyan water
            const shimmer = Math.sin((tick * 0.14) + x * 0.25 + y * 0.35 + v * 0.04) * 14;
            const depth = ((v & 31) - 15) * 0.6;
            pixels[p] = clamp(Math.round(32 + shimmer * 0.8 + depth), 14, 90);
            pixels[p + 1] = clamp(Math.round(158 + shimmer + depth), 118, 212);
            pixels[p + 2] = clamp(Math.round(234 + shimmer * 0.6), 196, 255);
            pixels[p + 3] = 255;
          } else if (el === EL_FIRE) {
            // Hot yellow-white core -> tangerine -> glowing vermilion tips
            const heat = clamp(life[idx] / 38, 0, 1);
            const flicker = ((tick * 17 + v) & 31) - 15;
            pixels[p] = 255;
            pixels[p + 1] = clamp(Math.round(62 + heat * 185 + flicker), 35, 252);
            pixels[p + 2] = clamp(Math.round(heat > 0.65 ? (heat - 0.65) * 340 : 18), 10, 175);
            pixels[p + 3] = 255;
          } else if (el === EL_STONE) {
            // Dark architectural basalt/slate barrier
            const grain = ((v & 63) - 30) * 0.45;
            pixels[p] = clamp(Math.round(62 + grain), 42, 86);
            pixels[p + 1] = clamp(Math.round(70 + grain), 48, 96);
            pixels[p + 2] = clamp(Math.round(84 + grain), 60, 112);
            pixels[p + 3] = 255;
          } else if (el === EL_WOOD) {
            // Warm timber planks with horizontal grain strata
            const grain = ((v & 47) - 22) * 0.7;
            pixels[p] = clamp(Math.round(134 + grain), 96, 168);
            pixels[p + 1] = clamp(Math.round(82 + grain * 0.65), 54, 108);
            pixels[p + 2] = clamp(Math.round(44 + grain * 0.4), 26, 66);
            pixels[p + 3] = 255;
          } else if (el === EL_STEAM) {
            // Soft luminous mist fading gently into obsidian backdrop
            const fade = clamp(life[idx] / 62, 0.18, 1);
            const puff = (v & 31) - 12;
            pixels[p] = clamp(Math.round(12 + (178 + puff) * fade), 12, 224);
            pixels[p + 1] = clamp(Math.round(16 + (192 + puff) * fade), 16, 236);
            pixels[p + 2] = clamp(Math.round(24 + (208 + puff) * fade), 24, 248);
            pixels[p + 3] = 255;
          } else if (el === EL_EMBER) {
            // Pulsing molten charcoal ember
            const pulse = Math.sin(tick * 0.25 + v * 0.1) * 34;
            pixels[p] = clamp(Math.round(225 + pulse), 165, 255);
            pixels[p + 1] = clamp(Math.round(72 + pulse * 0.8), 28, 138);
            pixels[p + 2] = 22;
            pixels[p + 3] = 255;
          }
        }
      }

      offCtx.putImageData(imgData, 0, 0);

      // Crisp nearest-neighbor upscale to HiDPI display canvas
      const w = sim.displayW;
      const h = sim.displayH;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(offCanvas, 0, 0, w, h);

      // Draw crisp pixel-aligned brush cursor reticle when hovering
      if (sim.pointerInside) {
        const cellW = w / GRID_W;
        const cellH = h / GRID_H;
        const cx = (sim.gx + 0.5) * cellW;
        const cy = (sim.gy + 0.5) * cellH;
        const rx = Math.max(cellW * 0.7, (sim.brushSize + 0.5) * cellW);
        const ry = Math.max(cellH * 0.7, (sim.brushSize + 0.5) * cellH);

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        const brushColors: Record<BrushKey, string> = {
          sand: 'rgba(253, 230, 138, 0.9)',
          water: 'rgba(125, 211, 252, 0.9)',
          fire: 'rgba(255, 91, 55, 0.92)',
          stone: 'rgba(203, 213, 225, 0.88)',
          wood: 'rgba(251, 191, 36, 0.85)',
          erase: 'rgba(255, 255, 255, 0.82)',
        };
        ctx.strokeStyle = brushColors[sim.brush];
        ctx.lineWidth = 1.5;
        if (sim.brush === 'erase') {
          ctx.setLineDash([4, 4]);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Periodically sync HUD particle count (~6x/sec) to avoid React re-render overhead
      if ((sim.tick & 9) === 0) {
        setParticleCount(activeCount);
      }
    };

    let rafId = 0;
    const frame = () => {
      const sim = simRef.current;
      if (sim.inView) {
        if (!sim.paused) {
          stepSimulation();
        } else if (sim.pointerDown) {
          paintBrushAt(sim.gx, sim.gy);
        }
        renderPixels();
      }
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [buildScene, paintBrushAt, setCell]);

  const toGridCoords = (e: React.PointerEvent<HTMLDivElement>): [number, number] => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = clamp((e.clientX - rect.left) / Math.max(1, rect.width), 0, 0.9999);
    const ny = clamp((e.clientY - rect.top) / Math.max(1, rect.height), 0, 0.9999);
    return [Math.floor(nx * GRID_W), Math.floor(ny * GRID_H)];
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const [gx, gy] = toGridCoords(e);
    const sim = simRef.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    sim.pointerDown = true;
    sim.pointerInside = true;
    sim.gx = gx;
    sim.gy = gy;
    sim.prevGx = gx;
    sim.prevGy = gy;
    setIsDrawing(true);
    paintBrushAt(gx, gy);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const [gx, gy] = toGridCoords(e);
    const sim = simRef.current;
    sim.prevGx = sim.gx;
    sim.prevGy = sim.gy;
    sim.gx = gx;
    sim.gy = gy;
    sim.pointerInside = true;
    if (sim.pointerDown) {
      paintStroke(sim.prevGx, sim.prevGy, gx, gy);
    }
  };

  const handlePointerUp = () => {
    simRef.current.pointerDown = false;
    setIsDrawing(false);
    setParticleCount(countActiveParticles());
  };

  const handlePointerLeave = () => {
    simRef.current.pointerInside = false;
  };

  const renderBrushIcon = (key: BrushKey) => {
    switch (key) {
      case 'sand':
        return <Sparkles size={12} />;
      case 'water':
        return <Droplets size={12} />;
      case 'fire':
        return <Flame size={12} />;
      case 'stone':
        return <Mountain size={12} />;
      case 'wood':
        return <Trees size={12} />;
      case 'erase':
        return <Eraser size={12} />;
    }
  };

  const activeBrushMeta = BRUSH_OPTIONS.find((b) => b.key === brush) ?? BRUSH_OPTIONS[0];

  return (
    <section ref={sectionRef} id="sand" className="sand-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 27 / 元胞自动机像素物理沙盒 · FALLING SAND ALCHEMY
            </div>
            <h2 className="specimen-title">
              像素粒子炼金沙盒 <span className="serif-italic">Falling Sand</span>
            </h2>
          </div>
          <p className="specimen-desc">
            180×100 实时元胞自动机网格与零模糊像素放大渲染：流沙重力堆积、清水水平漫流、烈火点燃木块化作炽炭余烬，水火交汇瞬间沸腾出袅袅升腾的蒸汽。
          </p>
        </div>

        <div className="sand-toolbar">
          <div className="mode-pills sand-element-pills" role="tablist" aria-label="像素炼金元素画笔">
            {BRUSH_OPTIONS.map((opt) => {
              const isSelected = brush === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`mode-pill sand-element-pill ${isSelected ? opt.activeClass : ''}`}
                  onClick={() => setBrush(opt.key)}
                >
                  <span className={`sand-swatch ${opt.swatchClass}`} />
                  {renderBrushIcon(opt.key)}
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="sand-controls-group">
            <label className="slider-field sand-slider-box">
              <span>笔刷大小</span>
              <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={brushSize}
                onChange={(e) => setBrushSize(Number(e.target.value))}
                aria-label="笔刷大小"
              />
              <span className="sand-slider-val">{brushSize}</span>
            </label>

            <button type="button" className="shockwave-btn" onClick={handleRandomScene}>
              <Shuffle size={12} />
              随机沙漏造景
            </button>

            <button
              type="button"
              className={`dock-icon-btn ${paused ? 'paused' : ''}`}
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? <Play size={13} /> : <Pause size={13} />}
              {paused ? '继续' : '暂停'}
            </button>

            <button type="button" className="dock-icon-btn" onClick={handleClear}>
              <Trash2 size={13} />
              清空沙盒
            </button>
          </div>
        </div>

        <div
          className={`sand-stage ${isDrawing ? 'drawing' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
        >
          <canvas ref={canvasRef} className="sand-canvas" aria-hidden="true" />

          <div className="sand-hud-top">
            <span className="sand-chip">
              <span className={`sand-chip-dot ${paused ? 'paused' : ''}`} />
              当前画笔：{activeBrushMeta.label} · {paused ? '已暂停（仍可绘制构景）' : '实时演化中'}
            </span>

            <span className="sand-chip">
              活跃粒子 {particleCount.toLocaleString()} / {TOTAL_CELLS.toLocaleString()}
            </span>
          </div>

          <div className="sand-hud-bottom">
            <span className="sand-chip">
              180×100 CELLULAR AUTOMATA · CRISP NEAREST-NEIGHBOR UPSCALE
            </span>
            <span className="sand-chip">
              炼金反应：清水 + 烈火 → 蒸汽 · 烈火 + 木块 → 炽炭余烬
            </span>
          </div>
        </div>

        <div className="sand-hint-row">
          <span>玩法灵感：先用「石壁」筑起漏斗或蓄水池，架起「木块」栈桥，再泼洒「流沙」「清水」与「烈火」触发连锁元素反应！</span>
          <span>提示：暂停状态下可精雕建筑关卡，点击「继续」瞬间释放物理瀑布。</span>
        </div>
      </div>
    </section>
  );
}
