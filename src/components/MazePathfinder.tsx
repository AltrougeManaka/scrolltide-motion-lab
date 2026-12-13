import { useCallback, useEffect, useRef, useState } from 'react';
import { Compass, Eraser, Play, Route, Shuffle, Sparkles } from 'lucide-react';
import './MazePathfinder.css';

const COLS = 37;
const ROWS = 21;
const TOTAL = COLS * ROWS;

const START_X = 1;
const START_Y = 1;
const END_X = COLS - 2;
const END_Y = ROWS - 2;
const START_IDX = START_Y * COLS + START_X;
const END_IDX = END_Y * COLS + END_X;

type AlgoKey = 'astar' | 'bfs' | 'greedy';
type SimPhase = 'idle' | 'carving' | 'searching' | 'tracing' | 'solved' | 'blocked';

interface AlgoOption {
  key: AlgoKey;
  label: string;
  formula: string;
}

const ALGO_OPTIONS: AlgoOption[] = [
  { key: 'astar', label: 'A* 启发寻路', formula: 'f = g + h' },
  { key: 'bfs', label: 'BFS 广度优先', formula: 'FIFO 队列' },
  { key: 'greedy', label: '贪心最佳优先', formula: 'f = h' },
];

const DIRS_1: ReadonlyArray<readonly [number, number]> = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

const DIRS_2: ReadonlyArray<readonly [number, number]> = [
  [0, -2],
  [2, 0],
  [0, 2],
  [-2, 0],
];

function idxOf(x: number, y: number): number {
  return y * COLS + x;
}

function manhattan(idx: number): number {
  const x = idx % COLS;
  const y = (idx - x) / COLS;
  return Math.abs(x - END_X) + Math.abs(y - END_Y);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function addBraidOpenings(walls: Uint8Array, count: number): void {
  const candidates: number[] = [];
  for (let y = 1; y < ROWS - 1; y++) {
    for (let x = 1; x < COLS - 1; x++) {
      const i = idxOf(x, y);
      if (walls[i] !== 1) continue;
      const horizOpen = walls[i - 1] === 0 && walls[i + 1] === 0 && walls[i - COLS] === 1 && walls[i + COLS] === 1;
      const vertOpen = walls[i - COLS] === 0 && walls[i + COLS] === 0 && walls[i - 1] === 1 && walls[i + 1] === 1;
      if (horizOpen || vertOpen) {
        candidates.push(i);
      }
    }
  }
  for (let k = 0; k < count && candidates.length > 0; k++) {
    const pick = Math.floor(Math.random() * candidates.length);
    const cellIdx = candidates[pick];
    candidates[pick] = candidates[candidates.length - 1];
    candidates.pop();
    walls[cellIdx] = 0;
  }
}

function generateMazeSync(walls: Uint8Array): void {
  walls.fill(1);
  const visited = new Uint8Array(TOTAL);
  const stack: number[] = [START_IDX];
  walls[START_IDX] = 0;
  visited[START_IDX] = 1;

  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const cx = cur % COLS;
    const cy = (cur - cx) / COLS;
    const neighbors: Array<[number, number]> = [];

    for (let d = 0; d < 4; d++) {
      const nx = cx + DIRS_2[d][0];
      const ny = cy + DIRS_2[d][1];
      if (nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1) {
        const nIdx = idxOf(nx, ny);
        if (visited[nIdx] === 0) {
          const midIdx = idxOf(cx + DIRS_2[d][0] / 2, cy + DIRS_2[d][1] / 2);
          neighbors.push([nIdx, midIdx]);
        }
      }
    }

    if (neighbors.length > 0) {
      const [nextIdx, midIdx] = neighbors[Math.floor(Math.random() * neighbors.length)];
      walls[midIdx] = 0;
      walls[nextIdx] = 0;
      visited[nextIdx] = 1;
      stack.push(nextIdx);
    } else {
      stack.pop();
    }
  }

  walls[START_IDX] = 0;
  walls[END_IDX] = 0;
  // Carve a few subtle braid loops so A*, BFS and Greedy reveal distinct routes & explored footprints
  addBraidOpenings(walls, 10);
}

interface TelemetryState {
  explored: number;
  pathLength: number;
  steps: number;
  phase: SimPhase;
}

export function MazePathfinder() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [algo, setAlgo] = useState<AlgoKey>('astar');
  const [isEditing, setIsEditing] = useState(false);
  const [telemetry, setTelemetry] = useState<TelemetryState>({
    explored: 0,
    pathLength: 0,
    steps: 0,
    phase: 'searching',
  });

  const simRef = useRef({
    inView: true,
    algo: 'astar' as AlgoKey,
    phase: 'idle' as SimPhase,
    walls: new Uint8Array(TOTAL),
    // Search state arrays
    closed: new Uint8Array(TOTAL),
    inOpen: new Uint8Array(TOTAL),
    parent: new Int32Array(TOTAL),
    gScore: new Float32Array(TOTAL),
    fScore: new Float32Array(TOTAL),
    visitOrder: new Int32Array(TOTAL),
    visitGlow: new Float32Array(TOTAL),
    openList: [] as number[],
    bfsQueue: [] as number[],
    bfsHead: 0,
    exploredCount: 0,
    stepCount: 0,
    // Path trace state
    fullPath: [] as number[],
    pathProgress: 0,
    onPath: new Uint8Array(TOTAL),
    // Animated Recursive Backtracker carver state
    carveStack: [] as number[],
    carveVisited: new Uint8Array(TOTAL),
    carveHeadIdx: START_IDX,
    // Pointer editing state
    pointerDown: false,
    paintWall: true,
    hoverIdx: -1,
    lastPaintX: -1,
    lastPaintY: -1,
    // Layout & clock
    width: 960,
    height: 545,
    time: 0,
    lastTelemetrySync: 0,
  });

  simRef.current.algo = algo;

  const syncTelemetryNow = useCallback(() => {
    const sim = simRef.current;
    setTelemetry({
      explored: sim.exploredCount,
      pathLength: sim.fullPath.length > 0 ? sim.fullPath.length - 1 : 0,
      steps: sim.stepCount,
      phase: sim.phase,
    });
  }, []);

  const resetSearchOverlays = useCallback(() => {
    const sim = simRef.current;
    sim.closed.fill(0);
    sim.inOpen.fill(0);
    sim.parent.fill(-1);
    sim.gScore.fill(Infinity);
    sim.fScore.fill(Infinity);
    sim.visitOrder.fill(0);
    sim.visitGlow.fill(0);
    sim.openList = [];
    sim.bfsQueue = [];
    sim.bfsHead = 0;
    sim.exploredCount = 0;
    sim.stepCount = 0;
    sim.fullPath = [];
    sim.pathProgress = 0;
    sim.onPath.fill(0);
  }, []);

  const startPathfinding = useCallback(
    (overrideAlgo?: AlgoKey) => {
      const sim = simRef.current;
      const useAlgo = overrideAlgo ?? sim.algo;
      sim.algo = useAlgo;
      sim.walls[START_IDX] = 0;
      sim.walls[END_IDX] = 0;
      resetSearchOverlays();

      sim.gScore[START_IDX] = 0;
      sim.fScore[START_IDX] = manhattan(START_IDX);
      sim.inOpen[START_IDX] = 1;

      if (useAlgo === 'bfs') {
        sim.bfsQueue = [START_IDX];
        sim.bfsHead = 0;
      } else {
        sim.openList = [START_IDX];
      }

      sim.phase = 'searching';
      syncTelemetryNow();
    },
    [resetSearchOverlays, syncTelemetryNow]
  );

  const startAnimatedCarve = useCallback(() => {
    const sim = simRef.current;
    resetSearchOverlays();
    sim.walls.fill(1);
    sim.carveVisited.fill(0);
    sim.walls[START_IDX] = 0;
    sim.carveVisited[START_IDX] = 1;
    sim.carveStack = [START_IDX];
    sim.carveHeadIdx = START_IDX;
    sim.phase = 'carving';
    syncTelemetryNow();
  }, [resetSearchOverlays, syncTelemetryNow]);

  const handleClearWalls = useCallback(() => {
    const sim = simRef.current;
    resetSearchOverlays();
    sim.walls.fill(0);
    // Keep outer architectural frame crisp
    for (let x = 0; x < COLS; x++) {
      sim.walls[idxOf(x, 0)] = 1;
      sim.walls[idxOf(x, ROWS - 1)] = 1;
    }
    for (let y = 0; y < ROWS; y++) {
      sim.walls[idxOf(0, y)] = 1;
      sim.walls[idxOf(COLS - 1, y)] = 1;
    }
    sim.walls[START_IDX] = 0;
    sim.walls[END_IDX] = 0;
    sim.phase = 'idle';
    syncTelemetryNow();
  }, [resetSearchOverlays, syncTelemetryNow]);

  const handleSelectAlgo = (nextAlgo: AlgoKey) => {
    setAlgo(nextAlgo);
    simRef.current.algo = nextAlgo;
    if (simRef.current.phase !== 'carving') {
      startPathfinding(nextAlgo);
    }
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

  // Main HiDPI Canvas simulation & render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sim = simRef.current;
    // Pre-generate solvable labyrinth immediately on mount and kick off visual A* trace
    generateMazeSync(sim.walls);
    startPathfinding('astar');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, rect.width);
      const h = Math.max(1, rect.height);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sim.width = w;
      sim.height = h;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const stepCarver = () => {
      const stepsPerFrame = 5;
      for (let s = 0; s < stepsPerFrame; s++) {
        if (sim.carveStack.length === 0) {
          sim.walls[START_IDX] = 0;
          sim.walls[END_IDX] = 0;
          addBraidOpenings(sim.walls, 10);
          sim.phase = 'idle';
          syncTelemetryNow();
          return;
        }
        const cur = sim.carveStack[sim.carveStack.length - 1];
        sim.carveHeadIdx = cur;
        const cx = cur % COLS;
        const cy = (cur - cx) / COLS;

        const neighbors: Array<[number, number]> = [];
        for (let d = 0; d < 4; d++) {
          const nx = cx + DIRS_2[d][0];
          const ny = cy + DIRS_2[d][1];
          if (nx > 0 && nx < COLS - 1 && ny > 0 && ny < ROWS - 1) {
            const nIdx = idxOf(nx, ny);
            if (sim.carveVisited[nIdx] === 0) {
              const midIdx = idxOf(cx + DIRS_2[d][0] / 2, cy + DIRS_2[d][1] / 2);
              neighbors.push([nIdx, midIdx]);
            }
          }
        }

        if (neighbors.length > 0) {
          const [nextIdx, midIdx] = neighbors[Math.floor(Math.random() * neighbors.length)];
          sim.walls[midIdx] = 0;
          sim.walls[nextIdx] = 0;
          sim.carveVisited[nextIdx] = 1;
          sim.visitGlow[midIdx] = 1.0;
          sim.visitGlow[nextIdx] = 1.0;
          sim.carveStack.push(nextIdx);
          sim.carveHeadIdx = nextIdx;
        } else {
          sim.carveStack.pop();
        }
      }
    };

    const reconstructPath = () => {
      const path: number[] = [];
      let cur = END_IDX;
      let guard = 0;
      while (cur !== -1 && guard < TOTAL) {
        path.push(cur);
        if (cur === START_IDX) break;
        cur = sim.parent[cur];
        guard++;
      }
      path.reverse();
      sim.fullPath = path;
      sim.pathProgress = 0;
      sim.onPath.fill(0);
      sim.phase = 'tracing';
      syncTelemetryNow();
    };

    const stepPathfinder = () => {
      // Expand multiple nodes per frame so waves look silky and energetic
      const expansionsPerFrame = sim.algo === 'bfs' ? 6 : 4;

      for (let e = 0; e < expansionsPerFrame; e++) {
        let current = -1;

        if (sim.algo === 'bfs') {
          while (sim.bfsHead < sim.bfsQueue.length) {
            const candidate = sim.bfsQueue[sim.bfsHead++];
            if (sim.closed[candidate] === 0) {
              current = candidate;
              break;
            }
          }
        } else {
          if (sim.openList.length > 0) {
            let bestPos = 0;
            let bestF = sim.fScore[sim.openList[0]];
            let bestH = manhattan(sim.openList[0]);
            for (let i = 1; i < sim.openList.length; i++) {
              const node = sim.openList[i];
              const f = sim.fScore[node];
              if (f < bestF) {
                bestF = f;
                bestH = manhattan(node);
                bestPos = i;
              } else if (f === bestF) {
                const h = manhattan(node);
                if (h < bestH) {
                  bestH = h;
                  bestPos = i;
                }
              }
            }
            current = sim.openList[bestPos];
            sim.openList[bestPos] = sim.openList[sim.openList.length - 1];
            sim.openList.pop();
          }
        }

        if (current === -1) {
          sim.phase = 'blocked';
          syncTelemetryNow();
          return;
        }

        sim.inOpen[current] = 0;
        if (sim.closed[current] === 1) continue;

        sim.closed[current] = 1;
        sim.exploredCount += 1;
        sim.stepCount += 1;
        sim.visitOrder[current] = sim.exploredCount;
        sim.visitGlow[current] = 1.0;

        if (current === END_IDX) {
          reconstructPath();
          return;
        }

        const cx = current % COLS;
        const cy = (current - cx) / COLS;
        const curG = sim.gScore[current];

        for (let d = 0; d < 4; d++) {
          const nx = cx + DIRS_1[d][0];
          const ny = cy + DIRS_1[d][1];
          if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS) continue;
          const nIdx = idxOf(nx, ny);
          if (sim.walls[nIdx] === 1 || sim.closed[nIdx] === 1) continue;

          const tentativeG = curG + 1;
          if (sim.algo === 'bfs') {
            if (sim.inOpen[nIdx] === 0) {
              sim.parent[nIdx] = current;
              sim.gScore[nIdx] = tentativeG;
              sim.inOpen[nIdx] = 1;
              sim.bfsQueue.push(nIdx);
            }
          } else {
            if (tentativeG < sim.gScore[nIdx]) {
              sim.parent[nIdx] = current;
              sim.gScore[nIdx] = tentativeG;
              const h = manhattan(nIdx);
              sim.fScore[nIdx] = sim.algo === 'astar' ? tentativeG + h : h;
              if (sim.inOpen[nIdx] === 0) {
                sim.inOpen[nIdx] = 1;
                sim.openList.push(nIdx);
              }
            }
          }
        }
      }
    };

    const drawGrid = (dt: number) => {
      const w = sim.width;
      const h = sim.height;
      const pad = 12;
      const innerW = Math.max(1, w - pad * 2);
      const innerH = Math.max(1, h - pad * 2);
      const cellSize = Math.min(innerW / COLS, innerH / ROWS);
      const gridW = cellSize * COLS;
      const gridH = cellSize * ROWS;
      const ox = (w - gridW) * 0.5;
      const oy = (h - gridH) * 0.5;

      // Clear stage backdrop
      ctx.fillStyle = '#070a10';
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural blueprint grid frame
      ctx.fillStyle = '#0a0e16';
      ctx.fillRect(ox, oy, gridW, gridH);

      // Decay per-cell bloom glow
      const glowDecay = dt * 2.4;
      for (let i = 0; i < TOTAL; i++) {
        if (sim.visitGlow[i] > 0) {
          sim.visitGlow[i] = Math.max(0, sim.visitGlow[i] - glowDecay);
        }
      }

      const maxVisited = Math.max(1, sim.exploredCount);
      const wallInset = Math.max(0.75, cellSize * 0.06);

      // Pass 1: Floor grid lines, explored wave heatmap, frontier & walls
      for (let y = 0; y < ROWS; y++) {
        const py = oy + y * cellSize;
        for (let x = 0; x < COLS; x++) {
          const px = ox + x * cellSize;
          const i = idxOf(x, y);

          if (sim.walls[i] === 1) {
            // Architectural beveled obsidian wall block
            ctx.fillStyle = '#18202c';
            ctx.fillRect(px + wallInset, py + wallInset, cellSize - wallInset * 2, cellSize - wallInset * 2);
            ctx.fillStyle = 'rgba(148, 163, 184, 0.14)';
            ctx.fillRect(px + wallInset, py + wallInset, cellSize - wallInset * 2, Math.max(1, cellSize * 0.11));
            continue;
          }

          // Subtle passage cell border
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
          ctx.lineWidth = 0.75;
          ctx.strokeRect(px + 0.5, py + 0.5, cellSize - 1, cellSize - 1);

          // Carving trail spark glow
          if (sim.phase === 'carving' && sim.visitGlow[i] > 0.01) {
            const g = sim.visitGlow[i];
            ctx.fillStyle = `rgba(56, 189, 248, ${(g * 0.42).toFixed(3)})`;
            ctx.fillRect(px + 1, py + 1, cellSize - 2, cellSize - 2);
          }

          // Explored wave cell
          if (sim.closed[i] === 1) {
            const ageRatio = sim.visitOrder[i] / maxVisited;
            const bloom = sim.visitGlow[i];
            const alpha = 0.14 + ageRatio * 0.22 + bloom * 0.45;
            const r = Math.round(16 + bloom * 130);
            const g = Math.round(135 + ageRatio * 55 + bloom * 95);
            const b = Math.round(215 + bloom * 40);
            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${Math.min(0.92, alpha).toFixed(3)})`;
            const inset = bloom > 0.05 ? Math.max(0.5, (1 - bloom) * 1.4) : 1.4;
            ctx.fillRect(px + inset, py + inset, cellSize - inset * 2, cellSize - inset * 2);
          } else if (sim.inOpen[i] === 1) {
            // Glowing cyan search frontier leading edge
            const pulse = 0.68 + 0.32 * Math.sin(sim.time * 8 + x * 0.5 + y * 0.5);
            ctx.fillStyle = `rgba(125, 211, 252, ${(0.55 * pulse).toFixed(3)})`;
            ctx.fillRect(px + 1.2, py + 1.2, cellSize - 2.4, cellSize - 2.4);
          }
        }
      }

      // Carving head beacon during animated recursive backtracker
      if (sim.phase === 'carving') {
        const hx = sim.carveHeadIdx % COLS;
        const hy = (sim.carveHeadIdx - hx) / COLS;
        const cx = ox + (hx + 0.5) * cellSize;
        const cy = oy + (hy + 0.5) * cellSize;
        const grad = ctx.createRadialGradient(cx, cy, 1, cx, cy, cellSize * 1.6);
        grad.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
        grad.addColorStop(0.45, 'rgba(56, 189, 248, 0.55)');
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }

      // Pass 2: Blazing vermilion-gold optimal shortest path
      const visiblePathLen = Math.min(sim.fullPath.length, Math.floor(sim.pathProgress));
      if (visiblePathLen > 0) {
        // Warm cell underglow along solved path
        for (let k = 0; k < visiblePathLen; k++) {
          const pIdx = sim.fullPath[k];
          const px = ox + (pIdx % COLS) * cellSize;
          const py = oy + Math.floor(pIdx / COLS) * cellSize;
          const ratio = k / Math.max(1, sim.fullPath.length - 1);
          const gCol = Math.round(91 + ratio * 115);
          const bCol = Math.round(55 - ratio * 25);
          ctx.fillStyle = `rgba(255, ${gCol}, ${bCol}, 0.28)`;
          ctx.fillRect(px + 1, py + 1, cellSize - 2, cellSize - 2);
        }

        if (visiblePathLen >= 2) {
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          const pathGrad = ctx.createLinearGradient(
            ox + (START_X + 0.5) * cellSize,
            oy + (START_Y + 0.5) * cellSize,
            ox + (END_X + 0.5) * cellSize,
            oy + (END_Y + 0.5) * cellSize
          );
          pathGrad.addColorStop(0, '#ff5b37');
          pathGrad.addColorStop(0.55, '#f59e0b');
          pathGrad.addColorStop(1, '#fef08a');

          const tracePolyline = () => {
            ctx.beginPath();
            for (let k = 0; k < visiblePathLen; k++) {
              const pIdx = sim.fullPath[k];
              const cx = ox + ((pIdx % COLS) + 0.5) * cellSize;
              const cy = oy + (Math.floor(pIdx / COLS) + 0.5) * cellSize;
              if (k === 0) ctx.moveTo(cx, cy);
              else ctx.lineTo(cx, cy);
            }
          };

          // Soft additive bloom halo
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = 'rgba(255, 118, 55, 0.34)';
          ctx.lineWidth = Math.max(6, cellSize * 0.56);
          tracePolyline();
          ctx.stroke();

          // Crisp vermilion-gold core ribbon
          ctx.globalCompositeOperation = 'source-over';
          ctx.strokeStyle = pathGrad;
          ctx.lineWidth = Math.max(2.6, cellSize * 0.24);
          tracePolyline();
          ctx.stroke();

          // Hot white-gold inner filament
          ctx.strokeStyle = 'rgba(255, 250, 224, 0.72)';
          ctx.lineWidth = Math.max(1.1, cellSize * 0.09);
          tracePolyline();
          ctx.stroke();

          // Animated light pulses racing along solved path
          if (sim.phase === 'solved' && sim.fullPath.length > 2) {
            ctx.globalCompositeOperation = 'lighter';
            const pulseCount = 3;
            for (let p = 0; p < pulseCount; p++) {
              const frac = ((sim.time * 0.42 + p / pulseCount) % 1) * (sim.fullPath.length - 1);
              const i0 = Math.floor(frac);
              const i1 = Math.min(sim.fullPath.length - 1, i0 + 1);
              const t = frac - i0;
              const idx0 = sim.fullPath[i0];
              const idx1 = sim.fullPath[i1];
              const x0 = ox + ((idx0 % COLS) + 0.5) * cellSize;
              const y0 = oy + (Math.floor(idx0 / COLS) + 0.5) * cellSize;
              const x1 = ox + ((idx1 % COLS) + 0.5) * cellSize;
              const y1 = oy + (Math.floor(idx1 / COLS) + 0.5) * cellSize;
              const sx = x0 + (x1 - x0) * t;
              const sy = y0 + (y1 - y0) * t;

              const sg = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, cellSize * 0.72);
              sg.addColorStop(0, 'rgba(255, 253, 232, 0.95)');
              sg.addColorStop(0.5, 'rgba(251, 191, 36, 0.52)');
              sg.addColorStop(1, 'rgba(255, 91, 55, 0)');
              ctx.fillStyle = sg;
              ctx.beginPath();
              ctx.arc(sx, sy, cellSize * 0.72, 0, Math.PI * 2);
              ctx.fill();
            }
          }
          ctx.restore();
        }
      }

      // Pass 3: Start (Emerald) and Goal (Vermilion-Gold) beacons
      const drawBeacon = (gx: number, gy: number, color: string, halo: string, glyph: string) => {
        const cx = ox + (gx + 0.5) * cellSize;
        const cy = oy + (gy + 0.5) * cellSize;
        const pulse = 1 + 0.14 * Math.sin(sim.time * 4.2);

        const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, cellSize * 1.15 * pulse);
        g.addColorStop(0, halo);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, cellSize * 1.15 * pulse, 0, Math.PI * 2);
        ctx.fill();

        const r = Math.max(4, cellSize * 0.36);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#070a10';
        ctx.font = `700 ${Math.max(8, Math.round(cellSize * 0.42))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyph, cx, cy + 0.5);
      };

      drawBeacon(START_X, START_Y, '#10b981', 'rgba(16, 185, 129, 0.55)', 'S');
      drawBeacon(END_X, END_Y, '#ff5b37', 'rgba(255, 91, 55, 0.62)', 'E');

      // Pass 4: Hover cell reticle
      if (sim.hoverIdx >= 0 && sim.hoverIdx < TOTAL) {
        const hx = sim.hoverIdx % COLS;
        const hy = (sim.hoverIdx - hx) / COLS;
        const px = ox + hx * cellSize;
        const py = oy + hy * cellSize;
        ctx.strokeStyle =
          sim.hoverIdx === START_IDX || sim.hoverIdx === END_IDX
            ? 'rgba(255, 255, 255, 0.35)'
            : 'rgba(125, 211, 252, 0.78)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(px + 1, py + 1, cellSize - 2, cellSize - 2);
      }

      // Outer grid frame line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1;
      ctx.strokeRect(ox, oy, gridW, gridH);
    };

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001));
      lastTime = now;

      if (sim.inView) {
        sim.time += dt;

        if (sim.phase === 'carving') {
          stepCarver();
        } else if (sim.phase === 'searching') {
          stepPathfinder();
        } else if (sim.phase === 'tracing') {
          sim.pathProgress += Math.max(1.8, sim.fullPath.length * dt * 2.6);
          if (sim.pathProgress >= sim.fullPath.length) {
            sim.pathProgress = sim.fullPath.length;
            sim.phase = 'solved';
            syncTelemetryNow();
          }
        }

        // Throttled telemetry updates while searching
        if (sim.phase === 'searching' && now - sim.lastTelemetrySync > 65) {
          sim.lastTelemetrySync = now;
          syncTelemetryNow();
        }

        drawGrid(dt);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [startPathfinding, syncTelemetryNow]);

  const toGridCoords = (e: React.PointerEvent<HTMLDivElement>): [number, number] | null => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pad = 12;
    const innerW = Math.max(1, rect.width - pad * 2);
    const innerH = Math.max(1, rect.height - pad * 2);
    const cellSize = Math.min(innerW / COLS, innerH / ROWS);
    const gridW = cellSize * COLS;
    const gridH = cellSize * ROWS;
    const ox = (rect.width - gridW) * 0.5;
    const oy = (rect.height - gridH) * 0.5;

    const lx = e.clientX - rect.left - ox;
    const ly = e.clientY - rect.top - oy;
    if (lx < 0 || ly < 0 || lx >= gridW || ly >= gridH) return null;

    const gx = clamp(Math.floor(lx / cellSize), 0, COLS - 1);
    const gy = clamp(Math.floor(ly / cellSize), 0, ROWS - 1);
    return [gx, gy];
  };

  const applyCellPaint = (gx: number, gy: number, makeWall: boolean) => {
    const idx = idxOf(gx, gy);
    if (idx === START_IDX || idx === END_IDX) return;
    const sim = simRef.current;
    const targetVal = makeWall ? 1 : 0;
    if (sim.walls[idx] !== targetVal) {
      sim.walls[idx] = targetVal;
      if (sim.phase !== 'idle') {
        resetSearchOverlays();
        sim.phase = 'idle';
        syncTelemetryNow();
      }
    }
  };

  const paintLine = (x0: number, y0: number, x1: number, y1: number, makeWall: boolean) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let s = 0; s <= steps; s++) {
      const px = Math.round(x0 + ((x1 - x0) * s) / steps);
      const py = Math.round(y0 + ((y1 - y0) * s) / steps);
      applyCellPaint(px, py, makeWall);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const coords = toGridCoords(e);
    if (!coords) return;
    const [gx, gy] = coords;
    const idx = idxOf(gx, gy);
    if (idx === START_IDX || idx === END_IDX) return;

    const sim = simRef.current;
    e.currentTarget.setPointerCapture(e.pointerId);
    // Toggle behavior: clicking a passage draws walls, clicking a wall erases into passage
    const makeWall = sim.walls[idx] === 0;
    sim.pointerDown = true;
    sim.paintWall = makeWall;
    sim.hoverIdx = idx;
    sim.lastPaintX = gx;
    sim.lastPaintY = gy;
    setIsEditing(true);
    applyCellPaint(gx, gy, makeWall);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const coords = toGridCoords(e);
    const sim = simRef.current;
    if (!coords) {
      sim.hoverIdx = -1;
      return;
    }
    const [gx, gy] = coords;
    sim.hoverIdx = idxOf(gx, gy);
    if (sim.pointerDown) {
      paintLine(sim.lastPaintX, sim.lastPaintY, gx, gy, sim.paintWall);
      sim.lastPaintX = gx;
      sim.lastPaintY = gy;
    }
  };

  const handlePointerUp = () => {
    simRef.current.pointerDown = false;
    setIsEditing(false);
  };

  const handlePointerLeave = () => {
    simRef.current.hoverIdx = -1;
  };

  const phaseLabel =
    telemetry.phase === 'carving'
      ? '递归回溯雕刻中…'
      : telemetry.phase === 'searching'
        ? '寻路波阵扩展中…'
        : telemetry.phase === 'tracing'
          ? '点亮最短路径…'
          : telemetry.phase === 'solved'
            ? '已锁定最优路径'
            : telemetry.phase === 'blocked'
              ? '目标被封锁 · 无解'
              : '就绪 · 可手绘墙体';

  return (
    <section ref={sectionRef} id="maze" className="maze-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 49 / 递归回溯迷宫与 A* 启发寻路 · MAZE &amp; A* PATHFINDING
            </div>
            <h2 className="specimen-title">
              迷宫与 A* 寻路实验室 <span className="serif-italic">Pathfinding Lab</span>
            </h2>
          </div>
          <p className="specimen-desc">
            37×21 高清网格迷宫演练场：可直接在画布上拖拽手绘障碍墙或擦除通道，切换 A*、BFS 与贪心最佳优先算法，直观对比青色探索波阵与炽金最优路径的收敛效率。
          </p>
        </div>

        <div className="maze-toolbar">
          <div className="mode-pills maze-algo-pills" role="tablist" aria-label="寻路算法选择">
            {ALGO_OPTIONS.map((opt) => {
              const active = algo === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className={`mode-pill maze-algo-pill ${active ? 'active' : ''}`}
                  onClick={() => handleSelectAlgo(opt.key)}
                >
                  <span className={`maze-algo-dot ${opt.key}`} />
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="maze-actions">
            <button
              type="button"
              className="shockwave-btn maze-run-btn"
              onClick={() => startPathfinding()}
            >
              <Play size={13} />
              开始寻路演示
            </button>

            <button type="button" className="dock-icon-btn" onClick={startAnimatedCarve}>
              <Shuffle size={13} />
              生成新迷宫
            </button>

            <button type="button" className="dock-icon-btn" onClick={handleClearWalls}>
              <Eraser size={13} />
              清空障碍
            </button>
          </div>
        </div>

        <div
          className={`maze-stage ${isEditing ? 'editing' : ''} ${telemetry.phase === 'solved' ? 'solved' : ''}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onPointerLeave={handlePointerLeave}
        >
          <canvas ref={canvasRef} className="maze-canvas" aria-hidden="true" />
        </div>

        <div className="maze-telemetry-bar">
          <div className="maze-stat-card">
            <span className="maze-stat-label">
              <Compass size={12} />
              已探索节点 · EXPLORED
            </span>
            <span className="maze-stat-val cyan">{telemetry.explored.toLocaleString()}</span>
          </div>

          <div className="maze-stat-card">
            <span className="maze-stat-label">
              <Route size={12} />
              最短路径长度 · PATH LENGTH
            </span>
            <span className={`maze-stat-val ${telemetry.phase === 'blocked' ? 'blocked' : 'vermilion'}`}>
              {telemetry.phase === 'blocked'
                ? '不可达'
                : telemetry.pathLength > 0
                  ? `${telemetry.pathLength} 格`
                  : '—'}
            </span>
          </div>

          <div className="maze-stat-card">
            <span className="maze-stat-label">
              <Sparkles size={12} />
              耗时步骤 · STEPS
            </span>
            <span className="maze-stat-val amber">{telemetry.steps.toLocaleString()} 步</span>
          </div>

          <div className="maze-stat-card">
            <span className="maze-stat-label">当前状态 · ENGINE STATUS</span>
            <span className={`maze-stat-val ${telemetry.phase === 'blocked' ? 'blocked' : ''}`} style={{ fontSize: 14 }}>
              {phaseLabel}
            </span>
          </div>
        </div>

        <div className="maze-legend-row">
          <div className="maze-legend-items">
            <span className="maze-legend-item">
              <span className="maze-swatch maze-swatch-start" />
              起点 S (1,1)
            </span>
            <span className="maze-legend-item">
              <span className="maze-swatch maze-swatch-end" />
              终点 E (35,19)
            </span>
            <span className="maze-legend-item">
              <span className="maze-swatch maze-swatch-wave" />
              探索波阵
            </span>
            <span className="maze-legend-item">
              <span className="maze-swatch maze-swatch-path" />
              最优路径
            </span>
            <span className="maze-legend-item">
              <span className="maze-swatch maze-swatch-wall" />
              障碍墙体
            </span>
          </div>
          <span>操作提示：在通路格拖拽手绘墙体，在墙体格拖拽擦除通道 · 37×21 HIDPI GRID</span>
        </div>
      </div>
    </section>
  );
}
