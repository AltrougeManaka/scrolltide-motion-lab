import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Dna,
  Grid,
  Pause,
  Play,
  Shuffle,
  Sparkles,
  Trash2,
  Zap,
} from 'lucide-react';
import './CellularAutomata.css';

type RulesetId = 'conway' | 'highlife' | 'briansbrain' | 'seeds';

interface RulesetInfo {
  id: RulesetId;
  name: string;
  code: string;
  accent: string;
  desc: string;
}

const RULESETS: readonly RulesetInfo[] = [
  {
    id: 'conway',
    name: '康威生命 (Conway B3/S23)',
    code: 'B3/S23',
    accent: '#10b981',
    desc: '经典元胞生命规则，支持滑翔机枪与周期振荡器',
  },
  {
    id: 'highlife',
    name: '高繁殖 (HighLife B36/S23)',
    code: 'B36/S23',
    accent: '#38bdf8',
    desc: '扩展繁殖规则，极易涌现自复制体与对称繁花',
  },
  {
    id: 'briansbrain',
    name: "布莱恩之脑 (Brian's Brain 3-State)",
    code: '3-STATE',
    accent: '#ff5b37',
    desc: '三态神经元规则（激活 → 衰减 → 静息），高速脉冲波群',
  },
  {
    id: 'seeds',
    name: '种子爆炸 (Seeds B2/S)',
    code: 'B2/S',
    accent: '#f59e0b',
    desc: '高能链式裂变规则，每代彻底消亡并向四周炸裂扩散',
  },
];

function getRuleset(id: RulesetId): RulesetInfo {
  return RULESETS.find((r) => r.id === id) ?? RULESETS[0];
}

// Canonical 36-cell Gosper Glider Gun coordinates (width 36, height 9)
const GOSPER_GLIDER_GUN: readonly (readonly [number, number])[] = [
  [0, 4], [0, 5], [1, 4], [1, 5],
  [10, 4], [10, 5], [10, 6],
  [11, 3], [11, 7],
  [12, 2], [12, 8],
  [13, 2], [13, 8],
  [14, 5],
  [15, 3], [15, 7],
  [16, 4], [16, 5], [16, 6],
  [17, 5],
  [20, 2], [20, 3], [20, 4],
  [21, 2], [21, 3], [21, 4],
  [22, 1], [22, 5],
  [24, 0], [24, 1], [24, 5], [24, 6],
  [34, 2], [34, 3], [35, 2], [35, 3],
];

// Canonical Period-3 Pulsar (13x13, symmetric around center)
const PULSAR_QUADRANT: readonly (readonly [number, number])[] = [
  [2, 1], [3, 1], [4, 1],
  [1, 2], [1, 3], [1, 4],
  [6, 2], [6, 3], [6, 4],
  [2, 6], [3, 6], [4, 6],
];

interface GridState {
  cols: number;
  rows: number;
  cellSize: number;
  offsetX: number;
  offsetY: number;
  state: Uint8Array;
  nextState: Uint8Array;
  age: Uint16Array;
  nextAge: Uint16Array;
  trail: Float32Array;
  generation: number;
  liveCount: number;
}

function createGrid(width: number, height: number): GridState {
  const cellSize = width < 640 ? 7 : 8;
  const cols = Math.max(36, Math.floor(width / cellSize));
  const rows = Math.max(24, Math.floor(height / cellSize));
  const offsetX = Math.floor((width - cols * cellSize) * 0.5);
  const offsetY = Math.floor((height - rows * cellSize) * 0.5);
  const total = cols * rows;
  return {
    cols,
    rows,
    cellSize,
    offsetX,
    offsetY,
    state: new Uint8Array(total),
    nextState: new Uint8Array(total),
    age: new Uint16Array(total),
    nextAge: new Uint16Array(total),
    trail: new Float32Array(total),
    generation: 0,
    liveCount: 0,
  };
}

function clearGridData(grid: GridState): void {
  grid.state.fill(0);
  grid.nextState.fill(0);
  grid.age.fill(0);
  grid.nextAge.fill(0);
  grid.trail.fill(0);
  grid.generation = 0;
  grid.liveCount = 0;
}

function setCellAlive(grid: GridState, x: number, y: number): void {
  const cx = ((x % grid.cols) + grid.cols) % grid.cols;
  const cy = ((y % grid.rows) + grid.rows) % grid.rows;
  const idx = cy * grid.cols + cx;
  if (grid.state[idx] !== 1) {
    grid.state[idx] = 1;
    grid.age[idx] = 1;
    grid.trail[idx] = 1.0;
    grid.liveCount += 1;
  }
}

function recountLive(grid: GridState): number {
  let count = 0;
  const st = grid.state;
  for (let i = 0; i < st.length; i++) {
    if (st[i] === 1) count += 1;
  }
  grid.liveCount = count;
  return count;
}

function stampGosperGun(grid: GridState): void {
  clearGridData(grid);
  const startX = Math.max(2, Math.floor(grid.cols * 0.14));
  const startY = Math.max(3, Math.floor(grid.rows * 0.28));
  for (const [dx, dy] of GOSPER_GLIDER_GUN) {
    setCellAlive(grid, startX + dx, startY + dy);
  }
  // Add a complementary pulsar on the right side if arena is wide enough
  if (grid.cols > 86) {
    const px = Math.floor(grid.cols * 0.78);
    const py = Math.floor(grid.rows * 0.5);
    for (const [dx, dy] of PULSAR_QUADRANT) {
      setCellAlive(grid, px + dx, py + dy);
      setCellAlive(grid, px - dx, py + dy);
      setCellAlive(grid, px + dx, py - dy);
      setCellAlive(grid, px - dx, py - dy);
    }
  }
  recountLive(grid);
}

function stampPulsarArray(grid: GridState): void {
  clearGridData(grid);
  const centers: [number, number][] =
    grid.cols >= 74
      ? [
          [Math.floor(grid.cols * 0.28), Math.floor(grid.rows * 0.5)],
          [Math.floor(grid.cols * 0.5), Math.floor(grid.rows * 0.5)],
          [Math.floor(grid.cols * 0.72), Math.floor(grid.rows * 0.5)],
        ]
      : [[Math.floor(grid.cols * 0.5), Math.floor(grid.rows * 0.5)]];

  for (const [cx, cy] of centers) {
    for (const [dx, dy] of PULSAR_QUADRANT) {
      setCellAlive(grid, cx + dx, cy + dy);
      setCellAlive(grid, cx - dx, cy + dy);
      setCellAlive(grid, cx + dx, cy - dy);
      setCellAlive(grid, cx - dx, cy - dy);
    }
  }
  recountLive(grid);
}

function stampRandomStardust(grid: GridState, ruleset: RulesetId): void {
  clearGridData(grid);
  const { cols, rows } = grid;

  if (ruleset === 'seeds') {
    // Compact central seed crystal so Seeds B2/S blossoms symmetrically outward
    const cx = Math.floor(cols * 0.5);
    const cy = Math.floor(rows * 0.5);
    for (let dy = -6; dy <= 6; dy++) {
      for (let dx = -10; dx <= 10; dx++) {
        if (Math.random() < 0.24) {
          setCellAlive(grid, cx + dx, cy + dy);
          setCellAlive(grid, cx - dx, cy + dy);
        }
      }
    }
  } else {
    const prob = ruleset === 'briansbrain' ? 0.14 : 0.24;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (Math.random() < prob) {
          setCellAlive(grid, x, y);
        }
      }
    }
  }
  recountLive(grid);
}

function stepSimulation(grid: GridState, ruleset: RulesetId): void {
  const { cols, rows, state, nextState, age, nextAge, trail } = grid;
  let live = 0;

  for (let y = 0; y < rows; y++) {
    const yUp = (y === 0 ? rows - 1 : y - 1) * cols;
    const yMid = y * cols;
    const yDn = (y === rows - 1 ? 0 : y + 1) * cols;

    for (let x = 0; x < cols; x++) {
      const xL = x === 0 ? cols - 1 : x - 1;
      const xR = x === cols - 1 ? 0 : x + 1;
      const idx = yMid + x;

      // Count Moore neighborhood cells in state === 1 (alive/firing)
      const n =
        (state[yUp + xL] === 1 ? 1 : 0) +
        (state[yUp + x] === 1 ? 1 : 0) +
        (state[yUp + xR] === 1 ? 1 : 0) +
        (state[yMid + xL] === 1 ? 1 : 0) +
        (state[yMid + xR] === 1 ? 1 : 0) +
        (state[yDn + xL] === 1 ? 1 : 0) +
        (state[yDn + x] === 1 ? 1 : 0) +
        (state[yDn + xR] === 1 ? 1 : 0);

      const cur = state[idx];
      let nxt = 0;

      if (ruleset === 'conway') {
        nxt = cur === 1 ? (n === 2 || n === 3 ? 1 : 0) : n === 3 ? 1 : 0;
      } else if (ruleset === 'highlife') {
        nxt = cur === 1 ? (n === 2 || n === 3 ? 1 : 0) : n === 3 || n === 6 ? 1 : 0;
      } else if (ruleset === 'briansbrain') {
        if (cur === 1) nxt = 2; // Firing -> Refractory
        else if (cur === 2) nxt = 0; // Refractory -> Dead
        else nxt = n === 2 ? 1 : 0; // Dead -> Firing if exactly 2 neighbors
      } else {
        // Seeds B2/S
        nxt = cur === 0 && n === 2 ? 1 : 0;
      }

      nextState[idx] = nxt;
      if (nxt === 1) {
        nextAge[idx] = cur === 1 ? Math.min(600, age[idx] + 1) : 1;
        trail[idx] = 1.0;
        live += 1;
      } else if (nxt === 2) {
        nextAge[idx] = 0;
        trail[idx] = 0.85;
      } else {
        nextAge[idx] = 0;
        trail[idx] = trail[idx] > 0.025 ? trail[idx] * 0.87 : 0;
      }
    }
  }

  // Swap buffers
  grid.state = nextState;
  grid.nextState = state;
  grid.age = nextAge;
  grid.nextAge = age;
  grid.generation += 1;
  grid.liveCount = live;
}

function ageColor(ageVal: number): string {
  if (ageVal <= 1) return '#f8fafc'; // White-hot newborn
  if (ageVal === 2) return '#bae6fd';
  if (ageVal <= 5) return '#38bdf8'; // Electric cyan
  if (ageVal <= 11) return '#10b981'; // Luminous emerald
  if (ageVal <= 22) return '#34d399';
  if (ageVal <= 40) return '#f59e0b'; // Golden amber
  return '#ff5b37'; // Deep vermilion elder
}

function renderGrid(
  ctx: CanvasRenderingContext2D,
  grid: GridState,
  viewW: number,
  viewH: number,
  hoverCell: { x: number; y: number } | null,
  brushRadius: number
): void {
  ctx.fillStyle = '#06080d';
  ctx.fillRect(0, 0, viewW, viewH);

  const { cols, rows, cellSize, offsetX, offsetY, state, age, trail } = grid;

  // Subtle architectural micro-grid lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.028)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= cols; x += 4) {
    const px = offsetX + x * cellSize + 0.5;
    ctx.moveTo(px, offsetY);
    ctx.lineTo(px, offsetY + rows * cellSize);
  }
  for (let y = 0; y <= rows; y += 4) {
    const py = offsetY + y * cellSize + 0.5;
    ctx.moveTo(offsetX, py);
    ctx.lineTo(offsetX + cols * cellSize, py);
  }
  ctx.stroke();

  const pad = cellSize >= 8 ? 1 : 0.75;
  const drawSize = Math.max(2, cellSize - pad * 2);

  for (let y = 0; y < rows; y++) {
    const rowIdx = y * cols;
    const py = offsetY + y * cellSize + pad;

    for (let x = 0; x < cols; x++) {
      const idx = rowIdx + x;
      const st = state[idx];
      const tr = trail[idx];
      if (st === 0 && tr <= 0.025) continue;

      const px = offsetX + x * cellSize + pad;

      if (st === 1) {
        const a = age[idx];
        ctx.fillStyle = ageColor(a);
        ctx.fillRect(px, py, drawSize, drawSize);

        // Newborn incandescent bloom highlight
        if (a <= 2) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
          ctx.fillRect(px - 1.5, py - 1.5, drawSize + 3, drawSize + 3);
        }
      } else if (st === 2) {
        // Brian's Brain dying / refractory state
        ctx.fillStyle = 'rgba(255, 91, 55, 0.85)';
        ctx.fillRect(px, py, drawSize, drawSize);
      } else {
        // Phosphor decay ghost trail: cyan/emerald -> deep amber fade
        const alpha = Math.min(0.42, tr * 0.44);
        if (tr > 0.55) {
          ctx.fillStyle = `rgba(16, 185, 129, ${alpha.toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(245, 158, 11, ${(alpha * 0.85).toFixed(3)})`;
        }
        ctx.fillRect(px, py, drawSize, drawSize);
      }
    }
  }

  // Hover paint brush reticle
  if (hoverCell) {
    const r = brushRadius;
    const bx = offsetX + (hoverCell.x - r) * cellSize;
    const by = offsetY + (hoverCell.y - r) * cellSize;
    const bw = (r * 2 + 1) * cellSize;
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.65)';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bw - 1);
  }
}

export function CellularAutomata() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [ruleset, setRuleset] = useState<RulesetId>('conway');
  const [running, setRunning] = useState(true);
  const [speedHz, setSpeedHz] = useState(16);
  const [brushSize, setBrushSize] = useState<0 | 1>(0); // 0 = 1x1, 1 = 3x3
  const [generation, setGeneration] = useState(0);
  const [liveCells, setLiveCells] = useState(0);

  const inViewRef = useRef(true);
  const gridRef = useRef<GridState | null>(null);
  const viewSizeRef = useRef({ w: 800, h: 500 });
  const hoverCellRef = useRef<{ x: number; y: number } | null>(null);
  const paintingRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: -1,
    lastY: -1,
  });

  const paramsRef = useRef({
    ruleset,
    running,
    speedHz,
    brushSize,
  });
  paramsRef.current = { ruleset, running, speedHz, brushSize };

  const activeRule = getRuleset(ruleset);

  // Pause simulation when scrolled out of viewport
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

  const syncHud = useCallback(() => {
    const g = gridRef.current;
    if (!g) return;
    setGeneration(g.generation);
    setLiveCells(g.liveCount);
  }, []);

  const paintBrushAt = useCallback((cx: number, cy: number) => {
    const grid = gridRef.current;
    if (!grid) return;
    const r = paramsRef.current.brushSize;
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        setCellAlive(grid, cx + dx, cy + dy);
      }
    }
  }, []);

  const paintLine = useCallback(
    (x0: number, y0: number, x1: number, y1: number) => {
      let cx = x0;
      let cy = y0;
      const dx = Math.abs(x1 - x0);
      const dy = Math.abs(y1 - y0);
      const sx = x0 < x1 ? 1 : -1;
      const sy = y0 < y1 ? 1 : -1;
      let err = dx - dy;

      while (true) {
        paintBrushAt(cx, cy);
        if (cx === x1 && cy === y1) break;
        const e2 = err * 2;
        if (e2 > -dy) {
          err -= dy;
          cx += sx;
        }
        if (e2 < dx) {
          err += dx;
          cy += sy;
        }
      }
    },
    [paintBrushAt]
  );

  const clientToCell = useCallback((clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    const grid = gridRef.current;
    if (!canvas || !grid) return null;
    const rect = canvas.getBoundingClientRect();
    const x = Math.floor((clientX - rect.left - grid.offsetX) / grid.cellSize);
    const y = Math.floor((clientY - rect.top - grid.offsetY) / grid.cellSize);
    if (x < 0 || x >= grid.cols || y < 0 || y >= grid.rows) return null;
    return { x, y };
  }, []);

  // Main Canvas Resize & RAF simulation loop
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const handleResize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width));
      const h = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      viewSizeRef.current = { w, h };
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const prev = gridRef.current;
      const next = createGrid(w, h);
      if (prev) {
        // Preserve existing cells centered in the resized arena
        const copyCols = Math.min(prev.cols, next.cols);
        const copyRows = Math.min(prev.rows, next.rows);
        const srcOffX = Math.floor((prev.cols - copyCols) * 0.5);
        const srcOffY = Math.floor((prev.rows - copyRows) * 0.5);
        const dstOffX = Math.floor((next.cols - copyCols) * 0.5);
        const dstOffY = Math.floor((next.rows - copyRows) * 0.5);

        for (let y = 0; y < copyRows; y++) {
          for (let x = 0; x < copyCols; x++) {
            const sIdx = (srcOffY + y) * prev.cols + (srcOffX + x);
            const dIdx = (dstOffY + y) * next.cols + (dstOffX + x);
            next.state[dIdx] = prev.state[sIdx];
            next.age[dIdx] = prev.age[sIdx];
            next.trail[dIdx] = prev.trail[sIdx];
          }
        }
        next.generation = prev.generation;
        recountLive(next);
      } else {
        stampGosperGun(next);
      }

      gridRef.current = next;
      setGeneration(next.generation);
      setLiveCells(next.liveCount);
      renderGrid(ctx, next, w, h, hoverCellRef.current, paramsRef.current.brushSize);
    };

    handleResize();
    const ro = new ResizeObserver(handleResize);
    ro.observe(stage);

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      const cell = clientToCell(e.clientX, e.clientY);
      if (!cell) return;
      paintingRef.current = { active: true, lastX: cell.x, lastY: cell.y };
      hoverCellRef.current = cell;
      paintBrushAt(cell.x, cell.y);
      syncHud();
    };

    const onPointerMove = (e: PointerEvent) => {
      const cell = clientToCell(e.clientX, e.clientY);
      hoverCellRef.current = cell;
      if (!paintingRef.current.active || !cell) return;
      paintLine(paintingRef.current.lastX, paintingRef.current.lastY, cell.x, cell.y);
      paintingRef.current.lastX = cell.x;
      paintingRef.current.lastY = cell.y;
      syncHud();
    };

    const onPointerUp = () => {
      paintingRef.current.active = false;
    };

    const onPointerLeave = () => {
      hoverCellRef.current = null;
      paintingRef.current.active = false;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('pointerleave', onPointerLeave);

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let lastNow = performance.now();
    let accum = 0;
    let hudAccum = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;

      if (inViewRef.current && gridRef.current) {
        const { running: isRunning, speedHz: hz, ruleset: rule, brushSize: br } = paramsRef.current;

        if (isRunning && !prefersReduced) {
          accum += dt;
          const stepInterval = 1 / Math.max(1, hz);
          let stepped = false;
          let guard = 0;
          while (accum >= stepInterval && guard < 4) {
            stepSimulation(gridRef.current, rule);
            accum -= stepInterval;
            stepped = true;
            guard += 1;
          }
          hudAccum += dt;
          if (stepped && hudAccum > 0.09) {
            hudAccum = 0;
            setGeneration(gridRef.current.generation);
            setLiveCells(gridRef.current.liveCount);
          }
        }

        renderGrid(ctx, gridRef.current, viewSizeRef.current.w, viewSizeRef.current.h, hoverCellRef.current, br);
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [clientToCell, paintBrushAt, paintLine, syncHud]);

  const handleSelectRuleset = useCallback((nextRule: RulesetId) => {
    setRuleset(nextRule);
    const grid = gridRef.current;
    if (!grid) return;
    if (nextRule === 'briansbrain' || nextRule === 'seeds') {
      stampRandomStardust(grid, nextRule);
      setGeneration(grid.generation);
      setLiveCells(grid.liveCount);
    }
  }, []);

  const handleInjectGosper = useCallback(() => {
    const grid = gridRef.current;
    if (!grid) return;
    if (ruleset === 'seeds' || ruleset === 'briansbrain') {
      setRuleset('conway');
    }
    stampGosperGun(grid);
    setRunning(true);
    syncHud();
  }, [ruleset, syncHud]);

  const handleInjectPulsar = useCallback(() => {
    const grid = gridRef.current;
    if (!grid) return;
    stampPulsarArray(grid);
    setRunning(true);
    syncHud();
  }, [syncHud]);

  const handleInjectRandom = useCallback(() => {
    const grid = gridRef.current;
    if (!grid) return;
    stampRandomStardust(grid, ruleset);
    setRunning(true);
    syncHud();
  }, [ruleset, syncHud]);

  const handleSingleStep = useCallback(() => {
    const grid = gridRef.current;
    if (!grid) return;
    setRunning(false);
    stepSimulation(grid, paramsRef.current.ruleset);
    syncHud();
  }, [syncHud]);

  const handleClear = useCallback(() => {
    const grid = gridRef.current;
    if (!grid) return;
    clearGridData(grid);
    syncHud();
  }, [syncHud]);

  return (
    <section ref={sectionRef} id="automata" className="section-block auto-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 69 / 76 · 生成艺术 · CELLULAR LIFE LAB
            </div>
            <h2 className="specimen-title">
              康威生命游戏与霓虹元胞演化台 <span className="serif-italic">Cellular Life</span>
            </h2>
          </div>
          <p className="specimen-desc">
            高性能环形拓扑网格元胞自动机，将元胞年龄映射为白炽→青翠→琥珀辉光残影；支持 4 种经典演化规则、画布直接拖拽播种与经典图样一键注入。
          </p>
        </div>

        {/* Ruleset & Pattern Injector Bar */}
        <div className="auto-toolbar">
          <div className="auto-toolbar-group">
            <span className="auto-group-label">演化规则 · RULESET</span>
            <div className="auto-pills">
              {RULESETS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className={`auto-pill ${ruleset === r.id ? 'active' : ''}`}
                  onClick={() => handleSelectRuleset(r.id)}
                >
                  <span className="auto-swatch" style={{ background: r.accent, color: r.accent }} />
                  <span>{r.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="auto-toolbar-group">
            <span className="auto-group-label">经典图样 · INJECT</span>
            <button type="button" className="auto-action-btn" onClick={handleInjectGosper}>
              <Zap size={14} />
              <span>高斯帕滑翔机枪</span>
            </button>
            <button type="button" className="auto-action-btn" onClick={handleInjectPulsar}>
              <Sparkles size={14} />
              <span>脉冲星阵列</span>
            </button>
            <button type="button" className="auto-action-btn" onClick={handleInjectRandom}>
              <Shuffle size={14} />
              <span>随机星尘</span>
            </button>
          </div>
        </div>

        {/* Arena Frame */}
        <div
          className="auto-stage-frame"
          style={{ ['--auto-accent' as string]: activeRule.accent }}
        >
          <div ref={stageRef} className="auto-stage">
            <canvas ref={canvasRef} className="auto-canvas" />

            <div className="auto-hud-top">
              <div className="auto-chip">
                <span className={`auto-live-dot ${running ? '' : 'paused'}`} />
                <span>{running ? 'LIVE EVOLUTION' : 'PAUSED'}</span>
                <span className="auto-hud-sep">·</span>
                <span>{activeRule.code}</span>
              </div>

              <div className="auto-hud-right">
                <div className="auto-chip">
                  <Activity size={12} />
                  <span>世代 GEN {generation.toLocaleString()}</span>
                </div>
                <div className="auto-chip">
                  <Dna size={12} />
                  <span>存活元胞 {liveCells.toLocaleString()}</span>
                </div>
              </div>
            </div>

            <div className="auto-hud-bottom">
              <span className="auto-hint-pill">
                在网格上按住拖拽即可实时绘制活元胞 · {activeRule.desc}
              </span>
            </div>
          </div>

          {/* Control Dock */}
          <div className="auto-dock">
            <div className="auto-controls-left">
              <button
                type="button"
                className={`auto-action-btn ${running ? 'active' : ''}`}
                onClick={() => setRunning((r) => !r)}
              >
                {running ? <Pause size={14} /> : <Play size={14} />}
                <span>{running ? '暂停演化' : '开始演化'}</span>
              </button>

              <button type="button" className="auto-action-btn" onClick={handleSingleStep}>
                <Grid size={14} />
                <span>单步演化</span>
              </button>

              <button
                type="button"
                className="auto-action-btn"
                onClick={() => setBrushSize((b) => (b === 0 ? 1 : 0))}
              >
                <span>笔刷 {brushSize === 0 ? '1×1 精绘' : '3×3 广域'}</span>
              </button>

              <button type="button" className="auto-action-btn auto-danger-btn" onClick={handleClear}>
                <Trash2 size={14} />
                <span>清空网格</span>
              </button>
            </div>

            <div className="auto-controls-right">
              <label className="auto-slider-field">
                <span className="auto-slider-label">演化速率</span>
                <input
                  type="range"
                  min={2}
                  max={45}
                  step={1}
                  value={speedHz}
                  onChange={(e) => setSpeedHz(Number(e.target.value))}
                  className="auto-range"
                />
                <span className="auto-slider-val mono">{speedHz} 代/秒</span>
              </label>

              <div className="auto-legend" aria-label="年龄色谱图例">
                <span className="auto-legend-dot" style={{ background: '#f8fafc' }} />
                <span>新生</span>
                <span className="auto-legend-dot" style={{ background: '#38bdf8' }} />
                <span>青年</span>
                <span className="auto-legend-dot" style={{ background: '#10b981' }} />
                <span>稳态</span>
                <span className="auto-legend-dot" style={{ background: '#f59e0b' }} />
                <span>余晖</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
