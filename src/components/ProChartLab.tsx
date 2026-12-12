import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  CandlestickChart,
  Radio,
  Shuffle,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import './ProChartLab.css';

type ChartMode = 'area' | 'candles' | 'bars';
type TimeframeId = '1D' | '1W' | '1M' | '1Y';

interface CandlePoint {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  timestamp: number;
}

interface AssetIdentity {
  symbol: string;
  name: string;
  exchange: string;
  basePrice: number;
}

interface MarketDataset {
  asset: AssetIdentity;
  series: Record<TimeframeId, CandlePoint[]>;
}

interface HudSnapshot {
  price: number;
  periodOpen: number;
  high: number;
  low: number;
  open: number;
  totalVolume: number;
  barDelta: number;
  barDeltaPct: number;
  periodDelta: number;
  periodDeltaPct: number;
  timestamp: number;
  volume: number;
  isScrubbing: boolean;
}

const POINT_COUNT = 60;
const MORPH_DURATION_MS = 460;
const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;

const CHART_MODES: ReadonlyArray<{
  id: ChartMode;
  label: string;
}> = [
  { id: 'area', label: '流光面积图 · Area' },
  { id: 'candles', label: '专业蜡烛 K 线 · Candles' },
  { id: 'bars', label: '动量柱状图 · Bars' },
];

const TIMEFRAMES: ReadonlyArray<{
  id: TimeframeId;
  label: string;
  stepMs: number;
  volatility: number;
  baseVol: number;
}> = [
  { id: '1D', label: '1日', stepMs: 5 * 60 * 1000, volatility: 0.0052, baseVol: 420_000 },
  { id: '1W', label: '1周', stepMs: 2.5 * 60 * 60 * 1000, volatility: 0.0115, baseVol: 1_350_000 },
  { id: '1M', label: '1月', stepMs: 12 * 60 * 60 * 1000, volatility: 0.0185, baseVol: 3_600_000 },
  { id: '1Y', label: '1年', stepMs: 6 * 24 * 60 * 60 * 1000, volatility: 0.031, baseVol: 11_800_000 },
];

const ASSETS: ReadonlyArray<AssetIdentity> = [
  { symbol: 'NVX', name: '霓虹量子算力指数', exchange: 'NASDAQ · L2', basePrice: 286.4 },
  { symbol: 'STRP', name: '星流跨境清算引擎', exchange: 'NYSE · L2', basePrice: 174.8 },
  { symbol: 'AURA', name: '极光光子芯片矩阵', exchange: 'NASDAQ · L2', basePrice: 418.2 },
  { symbol: 'QBIT', name: '零号超导计算基金', exchange: 'ARCX · L2', basePrice: 132.5 },
];

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function easeOutQuart(t: number): number {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv * inv;
}

function cloneSeries(series: ReadonlyArray<CandlePoint>): CandlePoint[] {
  return series.map((p) => ({ ...p }));
}

function randNormal(): number {
  // Box-Muller transform for realistic return distribution
  const u1 = Math.max(1e-6, Math.random());
  const u2 = Math.random();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function generateTimeframeSeries(
  tf: TimeframeId,
  anchorPrice: number,
  nowMs: number,
  regimeBias: number,
): CandlePoint[] {
  const cfg = TIMEFRAMES.find((t) => t.id === tf) ?? TIMEFRAMES[0];
  const points: CandlePoint[] = [];

  // Choose an expressive multi-phase market curve shape
  const phaseA = Math.random() * Math.PI * 2;
  const phaseB = Math.random() * Math.PI * 2;
  const startOffset =
    (regimeBias * -1 * (0.04 + Math.random() * 0.07) + (Math.random() - 0.5) * 0.04) *
    (tf === '1D' ? 0.45 : tf === '1W' ? 0.8 : tf === '1M' ? 1.25 : 1.9);

  let price = Math.max(18, anchorPrice * (1 + startOffset));
  let momentum = regimeBias * 0.14;

  for (let i = 0; i < POINT_COUNT; i += 1) {
    const progress = i / (POINT_COUNT - 1);
    const wave =
      Math.sin(progress * Math.PI * 2.4 + phaseA) * 0.24 +
      Math.cos(progress * Math.PI * 5.2 + phaseB) * 0.14;

    // Slight volatility clustering so charts look authentically institutional
    const volCluster = 0.72 + 0.55 * Math.abs(Math.sin(progress * Math.PI * 3.1 + phaseA));
    const shock = randNormal() * cfg.volatility * volCluster;

    momentum = momentum * 0.62 + (regimeBias * 0.16 + wave * 0.22) * 0.38;
    const ret = momentum * cfg.volatility * 0.95 + shock;

    const open = price;
    const close = Math.max(12, open * (1 + ret));
    const bodySpan = Math.abs(close - open);
    const wickBase = Math.max(open * cfg.volatility * 0.34, bodySpan * 0.45);
    const high = Math.max(open, close) + Math.abs(randNormal() * 0.55 + 0.25) * wickBase;
    const low = Math.max(8, Math.min(open, close) - Math.abs(randNormal() * 0.55 + 0.25) * wickBase);

    const energy = 0.55 + Math.min(2.2, (bodySpan / Math.max(1e-4, open * cfg.volatility)) * 0.65);
    const volume = Math.round(cfg.baseVol * energy * (0.7 + Math.random() * 0.7));
    const timestamp = nowMs - (POINT_COUNT - 1 - i) * cfg.stepMs;

    points.push({
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume,
      timestamp,
    });

    price = close;
  }

  return points;
}

function generateMarketDataset(assetIndex: number): MarketDataset {
  const asset = ASSETS[assetIndex % ASSETS.length];
  const nowMs = Date.now();
  const basePrice = Number((asset.basePrice * (0.9 + Math.random() * 0.22)).toFixed(2));

  // Give each timeframe a distinct realistic regime (mix of bullish and bearish periods)
  const dayBias = Math.random() > 0.35 ? 1 : -1;
  const weekBias = Math.random() > 0.4 ? 1 : -1;
  const monthBias = Math.random() > 0.35 ? 1 : -1;
  const yearBias = Math.random() > 0.25 ? 1 : -1;

  const series: Record<TimeframeId, CandlePoint[]> = {
    '1D': generateTimeframeSeries('1D', basePrice, nowMs, dayBias),
    '1W': generateTimeframeSeries('1W', basePrice, nowMs, weekBias),
    '1M': generateTimeframeSeries('1M', basePrice, nowMs, monthBias),
    '1Y': generateTimeframeSeries('1Y', basePrice, nowMs, yearBias),
  };

  // Anchor the very latest close across timeframes closely around the 1D spot price for continuity
  const spotPrice = series['1D'][POINT_COUNT - 1].close;
  (['1W', '1M', '1Y'] as const).forEach((tf) => {
    const arr = series[tf];
    const last = arr[arr.length - 1];
    const ratio = spotPrice / Math.max(1, last.close);
    for (let i = 0; i < arr.length; i += 1) {
      arr[i] = {
        ...arr[i],
        open: Number((arr[i].open * ratio).toFixed(2)),
        high: Number((arr[i].high * ratio).toFixed(2)),
        low: Number((arr[i].low * ratio).toFixed(2)),
        close: Number((arr[i].close * ratio).toFixed(2)),
      };
    }
  });

  return { asset, series };
}

function formatPrice(val: number): string {
  return `$${val.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatVolume(vol: number): string {
  if (vol >= 1_000_000_000) return `${(vol / 1_000_000_000).toFixed(2)}B`;
  if (vol >= 1_000_000) return `${(vol / 1_000_000).toFixed(2)}M`;
  if (vol >= 1_000) return `${(vol / 1_000).toFixed(1)}K`;
  return String(Math.round(vol));
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatTooltipTime(ts: number, tf: TimeframeId): string {
  const d = new Date(ts);
  if (tf === '1D') {
    return `今日 ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  if (tf === '1W') {
    return `${WEEKDAYS[d.getDay()]} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  if (tf === '1M') {
    return `${pad2(d.getMonth() + 1)}月${pad2(d.getDate())}日 ${pad2(d.getHours())}:00`;
  }
  return `${d.getFullYear()}年${pad2(d.getMonth() + 1)}月${pad2(d.getDate())}日`;
}

function formatAxisTime(ts: number, tf: TimeframeId): string {
  const d = new Date(ts);
  if (tf === '1D') {
    return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
  }
  if (tf === '1W') {
    return `${WEEKDAYS[d.getDay()]} ${pad2(d.getHours())}h`;
  }
  if (tf === '1M') {
    return `${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
  }
  return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}`;
}

function computeSeriesBounds(series: ReadonlyArray<CandlePoint>): {
  minPrice: number;
  maxPrice: number;
  maxVolume: number;
} {
  let minP = Infinity;
  let maxP = -Infinity;
  let maxV = 1;
  for (let i = 0; i < series.length; i += 1) {
    const p = series[i];
    if (p.low < minP) minP = p.low;
    if (p.high > maxP) maxP = p.high;
    if (p.volume > maxV) maxV = p.volume;
  }
  const span = Math.max(0.5, maxP - minP);
  return {
    minPrice: minP - span * 0.22,
    maxPrice: maxP + span * 0.13,
    maxVolume: maxV,
  };
}

function computeEma(series: ReadonlyArray<CandlePoint>, period: number): number[] {
  const result = new Array<number>(series.length);
  const k = 2 / (period + 1);
  let ema = series[0]?.close ?? 0;
  for (let i = 0; i < series.length; i += 1) {
    ema = i === 0 ? series[i].close : series[i].close * k + ema * (1 - k);
    result[i] = ema;
  }
  return result;
}

function traceSmoothSpline(
  ctx: CanvasRenderingContext2D,
  xs: ReadonlyArray<number>,
  ys: ReadonlyArray<number>,
): void {
  const n = xs.length;
  if (n === 0) return;
  ctx.moveTo(xs[0], ys[0]);
  if (n === 1) return;

  // Monotone-safe Catmull-Rom spline prevents financial overshoots
  for (let i = 0; i < n - 1; i += 1) {
    const x0 = xs[Math.max(0, i - 1)];
    const y0 = ys[Math.max(0, i - 1)];
    const x1 = xs[i];
    const y1 = ys[i];
    const x2 = xs[i + 1];
    const y2 = ys[i + 1];
    const x3 = xs[Math.min(n - 1, i + 2)];
    const y3 = ys[Math.min(n - 1, i + 2)];

    const dx = x2 - x1;
    const m1 = clamp(((y2 - y0) / Math.max(1e-4, x2 - x0)) * dx * 0.33, -Math.abs(y2 - y1) * 0.85, Math.abs(y2 - y1) * 0.85);
    const m2 = clamp(((y3 - y1) / Math.max(1e-4, x3 - x1)) * dx * 0.33, -Math.abs(y2 - y1) * 0.85, Math.abs(y2 - y1) * 0.85);

    const cp1x = x1 + dx * 0.33;
    const cp1y = y1 + m1;
    const cp2x = x2 - dx * 0.33;
    const cp2y = y2 - m2;

    ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, x2, y2);
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function mixRgb(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
): readonly [number, number, number] {
  return [
    Math.round(lerp(a[0], b[0], t)),
    Math.round(lerp(a[1], b[1], t)),
    Math.round(lerp(a[2], b[2], t)),
  ] as const;
}

function rgba(rgb: readonly [number, number, number], alpha: number): string {
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
}

const EMERALD_RGB = [16, 185, 129] as const;
const VERMILION_RGB = [255, 91, 55] as const;
const CYAN_RGB = [56, 189, 248] as const;

function buildHudSnapshot(
  series: ReadonlyArray<CandlePoint>,
  hoveredIndex: number | null,
): HudSnapshot {
  const activeIdx = hoveredIndex !== null ? clamp(hoveredIndex, 0, series.length - 1) : series.length - 1;
  const activeBar = series[activeIdx];
  const periodOpen = series[0].open;

  let high = -Infinity;
  let low = Infinity;
  let totalVolume = 0;
  for (let i = 0; i < series.length; i += 1) {
    if (series[i].high > high) high = series[i].high;
    if (series[i].low < low) low = series[i].low;
    totalVolume += series[i].volume;
  }

  const prevClose = activeIdx > 0 ? series[activeIdx - 1].close : activeBar.open;
  const barDelta = activeBar.close - prevClose;
  const barDeltaPct = prevClose > 0 ? (barDelta / prevClose) * 100 : 0;
  const periodDelta = activeBar.close - periodOpen;
  const periodDeltaPct = periodOpen > 0 ? (periodDelta / periodOpen) * 100 : 0;

  return {
    price: activeBar.close,
    periodOpen,
    high,
    low,
    open: periodOpen,
    totalVolume,
    barDelta,
    barDeltaPct,
    periodDelta,
    periodDeltaPct,
    timestamp: activeBar.timestamp,
    volume: activeBar.volume,
    isScrubbing: hoveredIndex !== null,
  };
}

export function ProChartLab() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);

  const initialDataset = useMemo(() => generateMarketDataset(0), []);
  const datasetRef = useRef<MarketDataset>(initialDataset);
  const assetCursorRef = useRef<number>(0);

  const [mode, setMode] = useState<ChartMode>('area');
  const [timeframe, setTimeframe] = useState<TimeframeId>('1D');
  const [liveEnabled, setLiveEnabled] = useState<boolean>(true);
  const [inView, setInView] = useState<boolean>(true);
  const [assetMeta, setAssetMeta] = useState<AssetIdentity>(initialDataset.asset);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [tickFlash, setTickFlash] = useState<'up' | 'down' | null>(null);
  const [tickCount, setTickCount] = useState<number>(0);
  const [hud, setHud] = useState<HudSnapshot>(() =>
    buildHudSnapshot(initialDataset.series['1D'], null),
  );
  const [hoveredBar, setHoveredBar] = useState<CandlePoint | null>(null);

  const modeRef = useRef<ChartMode>(mode);
  const timeframeRef = useRef<TimeframeId>(timeframe);
  const liveEnabledRef = useRef<boolean>(liveEnabled);
  const hoveredIndexRef = useRef<number | null>(hoveredIndex);
  const inViewRef = useRef<boolean>(true);
  const flashTimerRef = useRef<number | null>(null);

  // Mutable real-time rendering & physics interpolation state
  const engineRef = useRef<{
    width: number;
    height: number;
    dpr: number;
    sourceSeries: CandlePoint[];
    targetSeries: CandlePoint[];
    displaySeries: CandlePoint[];
    morphStartMs: number;
    morphing: boolean;
    viewMin: number;
    viewMax: number;
    viewMaxVol: number;
    colorBlend: number;
    shimmerPhase: number;
    beaconPhase: number;
    tickPulse: number;
    ticksSinceRoll: number;
    pointerActive: boolean;
    pointerX: number;
    pointerY: number;
    smoothX: number;
    smoothY: number;
    hoverAlpha: number;
    snappedIndex: number;
  }>({
    width: 960,
    height: 440,
    dpr: 1,
    sourceSeries: cloneSeries(initialDataset.series['1D']),
    targetSeries: cloneSeries(initialDataset.series['1D']),
    displaySeries: cloneSeries(initialDataset.series['1D']),
    morphStartMs: 0,
    morphing: false,
    ...(() => {
      const b = computeSeriesBounds(initialDataset.series['1D']);
      const isUp =
        initialDataset.series['1D'][POINT_COUNT - 1].close >=
        initialDataset.series['1D'][0].open;
      return {
        viewMin: b.minPrice,
        viewMax: b.maxPrice,
        viewMaxVol: b.maxVolume,
        colorBlend: isUp ? 1 : 0,
      };
    })(),
    shimmerPhase: 0,
    beaconPhase: 0,
    tickPulse: 0,
    ticksSinceRoll: 0,
    pointerActive: false,
    pointerX: 0,
    pointerY: 0,
    smoothX: 0,
    smoothY: 0,
    hoverAlpha: 0,
    snappedIndex: POINT_COUNT - 1,
  });

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    liveEnabledRef.current = liveEnabled;
  }, [liveEnabled]);

  const startMorphToSeries = useCallback((nextSeries: ReadonlyArray<CandlePoint>) => {
    const eng = engineRef.current;
    eng.sourceSeries = cloneSeries(eng.displaySeries);
    eng.targetSeries = cloneSeries(nextSeries);
    eng.morphStartMs = performance.now();
    eng.morphing = true;
  }, []);

  const syncHudFromTarget = useCallback((idx: number | null) => {
    const series = engineRef.current.targetSeries;
    setHud(buildHudSnapshot(series, idx));
    setHoveredBar(idx !== null ? series[clamp(idx, 0, series.length - 1)] : null);
  }, []);

  const handleSelectTimeframe = useCallback(
    (nextTf: TimeframeId) => {
      if (nextTf === timeframeRef.current) return;
      timeframeRef.current = nextTf;
      setTimeframe(nextTf);
      const nextSeries = datasetRef.current.series[nextTf];
      startMorphToSeries(nextSeries);
      syncHudFromTarget(hoveredIndexRef.current);
    },
    [startMorphToSeries, syncHudFromTarget],
  );

  const handleRandomizeMarket = useCallback(() => {
    assetCursorRef.current = (assetCursorRef.current + 1) % ASSETS.length;
    const nextDataset = generateMarketDataset(assetCursorRef.current);
    datasetRef.current = nextDataset;
    setAssetMeta(nextDataset.asset);
    engineRef.current.ticksSinceRoll = 0;

    const nextSeries = nextDataset.series[timeframeRef.current];
    startMorphToSeries(nextSeries);
    syncHudFromTarget(hoveredIndexRef.current);
  }, [startMorphToSeries, syncHudFromTarget]);

  // Apply one realistic simulated live market tick
  const applySimulatedTick = useCallback(() => {
    const tf = timeframeRef.current;
    const cfg = TIMEFRAMES.find((item) => item.id === tf) ?? TIMEFRAMES[0];
    const activeSeries = datasetRef.current.series[tf];
    const eng = engineRef.current;

    const lastIdx = activeSeries.length - 1;
    const lastBar = activeSeries[lastIdx];

    // Gentle mean-reverting tick movement
    const drift = (Math.random() - 0.485) * cfg.volatility * 0.58;
    const nextClose = Number(Math.max(10, lastBar.close * (1 + drift)).toFixed(2));
    const isUpTick = nextClose >= lastBar.close;
    const addedVol = Math.round(cfg.baseVol * (0.04 + Math.random() * 0.09));

    eng.ticksSinceRoll += 1;

    if (eng.ticksSinceRoll >= 4) {
      // Roll a fresh bar onto the right edge smoothly
      eng.ticksSinceRoll = 0;
      const newBar: CandlePoint = {
        open: lastBar.close,
        high: Number(Math.max(lastBar.close, nextClose).toFixed(2)),
        low: Number(Math.min(lastBar.close, nextClose).toFixed(2)),
        close: nextClose,
        volume: Math.round(cfg.baseVol * (0.35 + Math.random() * 0.45)),
        timestamp: lastBar.timestamp + cfg.stepMs,
      };
      const rolled = [...activeSeries.slice(1), newBar];
      datasetRef.current.series[tf] = rolled;
      // Smoothly morph shifted bars so rolling feels fluid
      eng.sourceSeries = cloneSeries(eng.displaySeries);
      eng.targetSeries = cloneSeries(rolled);
      eng.morphStartMs = performance.now();
      eng.morphing = true;
    } else {
      const updated: CandlePoint = {
        ...lastBar,
        close: nextClose,
        high: Number(Math.max(lastBar.high, nextClose).toFixed(2)),
        low: Number(Math.min(lastBar.low, nextClose).toFixed(2)),
        volume: lastBar.volume + addedVol,
      };
      activeSeries[lastIdx] = updated;
      eng.targetSeries[lastIdx] = { ...updated };
    }

    eng.tickPulse = 1;
    setTickCount((prev) => prev + 1);
    setTickFlash(isUpTick ? 'up' : 'down');
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    flashTimerRef.current = window.setTimeout(() => {
      setTickFlash(null);
    }, 340);

    syncHudFromTarget(hoveredIndexRef.current);
  }, [syncHudFromTarget]);

  // Pointer interaction handlers for magnetic crosshair
  const updatePointer = useCallback((clientX: number, clientY: number) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const x = clamp(clientX - rect.left, 0, rect.width);
    const y = clamp(clientY - rect.top, 0, rect.height);
    const eng = engineRef.current;

    if (!eng.pointerActive) {
      eng.smoothX = x;
      eng.smoothY = y;
      const tipEl = tooltipRef.current;
      if (tipEl) {
        const tipW = tipEl.offsetWidth || 224;
        const tipH = tipEl.offsetHeight || 156;
        const padRight = rect.width < 520 ? 64 : 78;
        const plotRight = rect.width - padRight;
        const gap = 18;
        const shouldFlipLeft = x + gap + tipW > plotRight - 4;
        const rawTx = shouldFlipLeft ? x - tipW - gap : x + gap;
        const tx = clamp(rawTx, 10, rect.width - tipW - 10);
        const ty = clamp(y - tipH * 0.5, 14, rect.height - tipH - 36);
        tipEl.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
      }
    }
    eng.pointerActive = true;
    eng.pointerX = x;
    eng.pointerY = y;
  }, []);

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      updatePointer(e.clientX, e.clientY);
    },
    [updatePointer],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      updatePointer(e.clientX, e.clientY);
    },
    [updatePointer],
  );

  const handlePointerLeave = useCallback(() => {
    const eng = engineRef.current;
    eng.pointerActive = false;
    if (hoveredIndexRef.current !== null) {
      hoveredIndexRef.current = null;
      setHoveredIndex(null);
      syncHudFromTarget(null);
    }
  }, [syncHudFromTarget]);

  // Main Canvas rAF loop + ResizeObserver + IntersectionObserver auto-pause + Live tick scheduler
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    const section = sectionRef.current;
    if (!canvas || !stage || !section) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastFrameMs = performance.now();

    const resizeCanvas = () => {
      const rect = stage.getBoundingClientRect();
      const width = Math.max(280, Math.round(rect.width));
      const height = Math.max(260, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const eng = engineRef.current;
      eng.width = width;
      eng.height = height;
      eng.dpr = dpr;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };

    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(stage);

    const renderFrame = (nowMs: number) => {
      if (!inViewRef.current) {
        rafId = 0;
        return;
      }

      const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
      lastFrameMs = nowMs;

      const eng = engineRef.current;
      const { width, height, dpr } = eng;
      const padLeft = width < 520 ? 12 : 20;
      const padRight = width < 520 ? 64 : 78;
      const padTop = 46;
      const padBottom = 30;
      const plotLeft = padLeft;
      const plotRight = width - padRight;
      const plotTop = padTop;
      const plotBottom = height - padBottom;
      const plotW = Math.max(40, plotRight - plotLeft);
      const plotH = Math.max(40, plotBottom - plotTop);

      // 1. Interpolate displaySeries during timeframe/dataset morph or smooth live tick
      if (eng.morphing) {
        const rawProgress = (nowMs - eng.morphStartMs) / MORPH_DURATION_MS;
        const eased = easeOutQuart(rawProgress);
        for (let i = 0; i < POINT_COUNT; i += 1) {
          const s = eng.sourceSeries[i];
          const t = eng.targetSeries[i];
          const d = eng.displaySeries[i];
          d.open = lerp(s.open, t.open, eased);
          d.high = lerp(s.high, t.high, eased);
          d.low = lerp(s.low, t.low, eased);
          d.close = lerp(s.close, t.close, eased);
          d.volume = lerp(s.volume, t.volume, eased);
          d.timestamp = t.timestamp;
        }
        if (rawProgress >= 1) {
          eng.morphing = false;
        }
      } else {
        // Frame-rate independent smooth damping toward latest live candle changes
        const liveDamp = 1 - Math.exp(-dt * 14);
        for (let i = 0; i < POINT_COUNT; i += 1) {
          const t = eng.targetSeries[i];
          const d = eng.displaySeries[i];
          d.open = lerp(d.open, t.open, liveDamp);
          d.high = lerp(d.high, t.high, liveDamp);
          d.low = lerp(d.low, t.low, liveDamp);
          d.close = lerp(d.close, t.close, liveDamp);
          d.volume = lerp(d.volume, t.volume, liveDamp);
          d.timestamp = t.timestamp;
        }
      }

      const series = eng.displaySeries;
      const targetBounds = computeSeriesBounds(series);
      const boundDamp = 1 - Math.exp(-dt * 10);
      eng.viewMin = lerp(eng.viewMin, targetBounds.minPrice, boundDamp);
      eng.viewMax = lerp(eng.viewMax, targetBounds.maxPrice, boundDamp);
      eng.viewMaxVol = lerp(eng.viewMaxVol, targetBounds.maxVolume, boundDamp);

      const isPeriodUp = series[POINT_COUNT - 1].close >= series[0].open;
      eng.colorBlend = lerp(eng.colorBlend, isPeriodUp ? 1 : 0, 1 - Math.exp(-dt * 8));
      const accentRgb = mixRgb(VERMILION_RGB, EMERALD_RGB, eng.colorBlend);

      eng.shimmerPhase = (eng.shimmerPhase + dt * 0.24) % 1;
      eng.beaconPhase = (eng.beaconPhase + dt * 0.85) % 1;
      eng.tickPulse = Math.max(0, eng.tickPulse - dt * 1.15);

      const priceRange = Math.max(0.01, eng.viewMax - eng.viewMin);
      const stepX = plotW / (POINT_COUNT - 1);
      const indexToX = (idx: number) => plotLeft + idx * stepX;
      const priceToY = (price: number) =>
        plotBottom - ((price - eng.viewMin) / priceRange) * plotH;

      // 2. Magnetic crosshair snap & damped glide
      const targetAlpha = eng.pointerActive ? 1 : 0;
      eng.hoverAlpha = lerp(eng.hoverAlpha, targetAlpha, 1 - Math.exp(-dt * 18));

      if (eng.pointerActive) {
        const clampedX = clamp(eng.pointerX, plotLeft, plotRight);
        const nearestIdx = clamp(Math.round((clampedX - plotLeft) / stepX), 0, POINT_COUNT - 1);
        eng.snappedIndex = nearestIdx;

        const snappedX = indexToX(nearestIdx);
        const snappedY = priceToY(series[nearestIdx].close);
        const magnetDamp = 1 - Math.exp(-dt * 26);
        eng.smoothX = lerp(eng.smoothX, snappedX, magnetDamp);
        eng.smoothY = lerp(eng.smoothY, snappedY, magnetDamp);

        if (hoveredIndexRef.current !== nearestIdx) {
          hoveredIndexRef.current = nearestIdx;
          setHoveredIndex(nearestIdx);
          syncHudFromTarget(nearestIdx);
        }

        // Position floating glass tooltip card with smart edge flip
        const tipEl = tooltipRef.current;
        if (tipEl) {
          const tipW = tipEl.offsetWidth || 224;
          const tipH = tipEl.offsetHeight || 156;
          const gap = 18;
          const shouldFlipLeft = eng.smoothX + gap + tipW > plotRight - 4;
          const rawTx = shouldFlipLeft ? eng.smoothX - tipW - gap : eng.smoothX + gap;
          const tx = clamp(rawTx, 10, width - tipW - 10);
          const ty = clamp(eng.smoothY - tipH * 0.5, 14, height - tipH - 36);
          tipEl.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`;
        }
      }

      // 3. Begin HiDPI Canvas draw
      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      // Subtle architectural gridlines & right Y-axis price labels
      const gridRows = 5;
      ctx.font = '500 10.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = 'middle';

      for (let i = 0; i <= gridRows; i += 1) {
        const frac = i / gridRows;
        const y = Math.round(plotTop + frac * plotH) + 0.5;
        const priceVal = eng.viewMax - frac * priceRange;

        ctx.strokeStyle =
          i === gridRows ? 'rgba(255, 255, 255, 0.09)' : 'rgba(255, 255, 255, 0.045)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(plotLeft, y);
        ctx.lineTo(plotRight, y);
        ctx.stroke();

        ctx.fillStyle = 'rgba(152, 160, 174, 0.72)';
        ctx.textAlign = 'left';
        ctx.fillText(formatPrice(priceVal), plotRight + 10, y);
      }

      // Vertical time gridlines & X-axis labels
      const timeTickCount = width < 560 ? 4 : 6;
      const currentTf = timeframeRef.current;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let i = 0; i < timeTickCount; i += 1) {
        const idx = Math.round((i / (timeTickCount - 1)) * (POINT_COUNT - 1));
        const x = Math.round(indexToX(idx)) + 0.5;

        if (i > 0 && i < timeTickCount - 1) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, plotTop);
          ctx.lineTo(x, plotBottom);
          ctx.stroke();
        }

        ctx.fillStyle = 'rgba(152, 160, 174, 0.62)';
        const label = formatAxisTime(series[idx].timestamp, currentTf);
        const clampedLabelX = clamp(x, plotLeft + 26, plotRight - 26);
        ctx.fillText(label, clampedLabelX, plotBottom + 10);
      }

      // Opening price dashed reference baseline (Apple Stocks signature)
      const openBaselineY = clamp(priceToY(series[0].open), plotTop + 2, plotBottom - 2);
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(plotLeft, Math.round(openBaselineY) + 0.5);
      ctx.lineTo(plotRight, Math.round(openBaselineY) + 0.5);
      ctx.stroke();
      ctx.restore();

      // Hover vertical column band behind active candle/bar
      if (eng.hoverAlpha > 0.02) {
        const colW = Math.max(8, stepX * 0.92);
        const colGrad = ctx.createLinearGradient(0, plotTop, 0, plotBottom);
        colGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.015 * eng.hoverAlpha).toFixed(4)})`);
        colGrad.addColorStop(0.5, `rgba(255, 255, 255, ${(0.055 * eng.hoverAlpha).toFixed(4)})`);
        colGrad.addColorStop(1, `rgba(255, 255, 255, ${(0.015 * eng.hoverAlpha).toFixed(4)})`);
        ctx.fillStyle = colGrad;
        ctx.fillRect(eng.smoothX - colW * 0.5, plotTop, colW, plotH);
      }

      const activeMode = modeRef.current;

      // Subtle bottom volume histogram underlay for Area & Candles modes
      if (activeMode !== 'bars') {
        const volMaxH = plotH * 0.17;
        const barW = Math.max(2, stepX * 0.54);
        for (let i = 0; i < POINT_COUNT; i += 1) {
          const bar = series[i];
          const x = indexToX(i);
          const h = Math.max(2, (bar.volume / Math.max(1, eng.viewMaxVol)) * volMaxH);
          const isUp = bar.close >= bar.open;
          const isHovered = eng.hoverAlpha > 0.05 && i === eng.snappedIndex;
          const alpha = isHovered ? 0.34 : 0.11;
          ctx.fillStyle = rgba(isUp ? EMERALD_RGB : VERMILION_RGB, alpha);
          ctx.fillRect(x - barW * 0.5, plotBottom - h, barW, h);
        }
      }

      // Precompute coordinates & EMA-9
      const xs = new Array<number>(POINT_COUNT);
      const closeYs = new Array<number>(POINT_COUNT);
      for (let i = 0; i < POINT_COUNT; i += 1) {
        xs[i] = indexToX(i);
        closeYs[i] = priceToY(series[i].close);
      }

      // 4. Mode-specific primary visualization
      if (activeMode === 'area') {
        const drawAreaLayer = (opacityScale: number) => {
          // Vertical luminance gradient fill
          const fillGrad = ctx.createLinearGradient(0, plotTop, 0, plotBottom);
          fillGrad.addColorStop(0, rgba(accentRgb, 0.3 * opacityScale));
          fillGrad.addColorStop(0.58, rgba(accentRgb, 0.085 * opacityScale));
          fillGrad.addColorStop(1, rgba(accentRgb, 0));

          ctx.beginPath();
          traceSmoothSpline(ctx, xs, closeYs);
          ctx.lineTo(xs[POINT_COUNT - 1], plotBottom);
          ctx.lineTo(xs[0], plotBottom);
          ctx.closePath();
          ctx.fillStyle = fillGrad;
          ctx.fill();

          // Soft ambient outer bloom stroke
          ctx.beginPath();
          traceSmoothSpline(ctx, xs, closeYs);
          ctx.strokeStyle = rgba(accentRgb, 0.22 * opacityScale);
          ctx.lineWidth = 6.5;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.stroke();

          // Crisp primary line stroke
          ctx.beginPath();
          traceSmoothSpline(ctx, xs, closeYs);
          ctx.strokeStyle = rgba(accentRgb, 0.96 * opacityScale);
          ctx.lineWidth = 2.2;
          ctx.stroke();
        };

        if (eng.hoverAlpha > 0.02) {
          // Left active region (full luminance)
          ctx.save();
          ctx.beginPath();
          ctx.rect(plotLeft - 6, plotTop - 10, eng.smoothX - plotLeft + 6, plotH + 20);
          ctx.clip();
          drawAreaLayer(1);
          ctx.restore();

          // Right scrubbed-past region (gracefully dimmed)
          ctx.save();
          ctx.beginPath();
          ctx.rect(eng.smoothX, plotTop - 10, plotRight - eng.smoothX + 10, plotH + 20);
          ctx.clip();
          drawAreaLayer(lerp(1, 0.32, eng.hoverAlpha));
          ctx.restore();
        } else {
          drawAreaLayer(1);

          // Subtle traveling light shimmer pulse gliding along the curve
          const shimmerCenterX = lerp(plotLeft - plotW * 0.2, plotRight + plotW * 0.2, eng.shimmerPhase);
          const shimmerGrad = ctx.createLinearGradient(
            shimmerCenterX - 90,
            0,
            shimmerCenterX + 90,
            0,
          );
          shimmerGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
          shimmerGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0.65)');
          shimmerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

          ctx.beginPath();
          traceSmoothSpline(ctx, xs, closeYs);
          ctx.strokeStyle = shimmerGrad;
          ctx.lineWidth = 2.2;
          ctx.stroke();
        }
      } else if (activeMode === 'candles') {
        const emaVals = computeEma(series, 9);
        const emaYs = emaVals.map((v) => priceToY(v));

        // Subtle cyan EMA-9 ribbon behind candles
        ctx.save();
        ctx.beginPath();
        traceSmoothSpline(ctx, xs, emaYs);
        ctx.strokeStyle = rgba(CYAN_RGB, 0.56);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();

        const candleW = clamp(stepX * 0.62, 3.5, 13);
        for (let i = 0; i < POINT_COUNT; i += 1) {
          const bar = series[i];
          const cx = xs[i];
          const openY = priceToY(bar.open);
          const closeY = priceToY(bar.close);
          const highY = priceToY(bar.high);
          const lowY = priceToY(bar.low);
          const isUp = bar.close >= bar.open;
          const rgb = isUp ? EMERALD_RGB : VERMILION_RGB;
          const isHovered = eng.hoverAlpha > 0.05 && i === eng.snappedIndex;
          const dimFactor = eng.hoverAlpha > 0.05 && !isHovered ? lerp(1, 0.68, eng.hoverAlpha) : 1;

          // 1px crisp high-low wick
          const wickX = Math.round(cx) + 0.5;
          ctx.strokeStyle = rgba(rgb, (isHovered ? 1 : 0.82) * dimFactor);
          ctx.lineWidth = isHovered ? 1.5 : 1;
          ctx.beginPath();
          ctx.moveTo(wickX, highY);
          ctx.lineTo(wickX, lowY);
          ctx.stroke();

          // Candle body with luminous vertical gradient
          const bodyTop = Math.min(openY, closeY);
          const bodyH = Math.max(2, Math.abs(closeY - openY));
          const bodyGrad = ctx.createLinearGradient(0, bodyTop, 0, bodyTop + bodyH);
          bodyGrad.addColorStop(0, rgba(rgb, (isHovered ? 1 : 0.92) * dimFactor));
          bodyGrad.addColorStop(1, rgba(rgb, (isHovered ? 0.82 : 0.58) * dimFactor));

          drawRoundedRect(ctx, cx - candleW * 0.5, bodyTop, candleW, bodyH, 1.8);
          ctx.fillStyle = bodyGrad;
          ctx.fill();

          if (isHovered) {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
            ctx.lineWidth = 1;
            ctx.stroke();
          }
        }
      } else {
        // Momentum Bars mode: luminous directional columns + H/L whiskers + EMA-9 overlay
        const barW = clamp(stepX * 0.64, 3.5, 13);
        const emaVals = computeEma(series, 9);
        const emaYs = emaVals.map((v) => priceToY(v));

        for (let i = 0; i < POINT_COUNT; i += 1) {
          const bar = series[i];
          const cx = xs[i];
          const closeY = closeYs[i];
          const highY = priceToY(bar.high);
          const lowY = priceToY(bar.low);
          const isUp = bar.close >= bar.open;
          const rgb = isUp ? EMERALD_RGB : VERMILION_RGB;
          const isHovered = eng.hoverAlpha > 0.05 && i === eng.snappedIndex;
          const dimFactor = eng.hoverAlpha > 0.05 && !isHovered ? lerp(1, 0.58, eng.hoverAlpha) : 1;

          // Momentum intensity based on relative candle move
          const moveRatio = clamp(Math.abs(bar.close - bar.open) / Math.max(0.01, priceRange * 0.09), 0.25, 1);
          const barH = Math.max(4, plotBottom - closeY);

          // Delicate high-low range whisker
          ctx.strokeStyle = rgba(rgb, 0.34 * dimFactor);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(Math.round(cx) + 0.5, highY);
          ctx.lineTo(Math.round(cx) + 0.5, Math.min(plotBottom, lowY));
          ctx.stroke();

          const colGrad = ctx.createLinearGradient(0, closeY, 0, plotBottom);
          colGrad.addColorStop(0, rgba(rgb, (0.48 + 0.44 * moveRatio) * dimFactor));
          colGrad.addColorStop(0.55, rgba(rgb, (0.18 + 0.16 * moveRatio) * dimFactor));
          colGrad.addColorStop(1, rgba(rgb, 0.03 * dimFactor));

          drawRoundedRect(ctx, cx - barW * 0.5, closeY, barW, barH, 2.5);
          ctx.fillStyle = colGrad;
          ctx.fill();

          // Crisp luminous cap at top edge of each momentum column
          ctx.fillStyle = isHovered ? '#ffffff' : rgba(rgb, 0.96 * dimFactor);
          ctx.fillRect(cx - barW * 0.5, closeY, barW, isHovered ? 2.5 : 2);
        }

        // Smooth cyan EMA-9 trendline weaving across momentum tops
        ctx.save();
        ctx.beginPath();
        traceSmoothSpline(ctx, xs, emaYs);
        ctx.strokeStyle = rgba(CYAN_RGB, 0.22);
        ctx.lineWidth = 5;
        ctx.stroke();

        ctx.beginPath();
        traceSmoothSpline(ctx, xs, emaYs);
        ctx.strokeStyle = rgba(CYAN_RGB, 0.85);
        ctx.lineWidth = 1.75;
        ctx.stroke();
        ctx.restore();
      }

      // 5. Latest live price dashed line, pulsing beacon dot, and right-axis live price pill
      const lastX = xs[POINT_COUNT - 1];
      const lastY = closeYs[POINT_COUNT - 1];
      const lastPrice = series[POINT_COUNT - 1].close;

      ctx.save();
      ctx.setLineDash([2, 3]);
      ctx.strokeStyle = rgba(accentRgb, 0.48);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(lastX, Math.round(lastY) + 0.5);
      ctx.lineTo(plotRight, Math.round(lastY) + 0.5);
      ctx.stroke();
      ctx.restore();

      // Pulsing live radar beacon at rightmost tip
      if (liveEnabledRef.current) {
        const ringRadius = 5 + eng.beaconPhase * 16;
        const ringAlpha = (1 - eng.beaconPhase) * 0.55;
        ctx.beginPath();
        ctx.arc(lastX, lastY, ringRadius, 0, Math.PI * 2);
        ctx.strokeStyle = rgba(accentRgb, ringAlpha);
        ctx.lineWidth = 1.4;
        ctx.stroke();

        if (eng.tickPulse > 0.02) {
          const burstR = 4 + (1 - eng.tickPulse) * 24;
          ctx.beginPath();
          ctx.arc(lastX, lastY, burstR, 0, Math.PI * 2);
          ctx.fillStyle = rgba(accentRgb, eng.tickPulse * 0.24);
          ctx.fill();
        }
      }

      // Crisp tip dot
      ctx.beginPath();
      ctx.arc(lastX, lastY, 4.2, 0, Math.PI * 2);
      ctx.fillStyle = rgba(accentRgb, 0.98);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lastX, lastY, 1.9, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      // Right-axis live price badge pill
      const pillText = formatPrice(lastPrice);
      const pillH = 20;
      const pillW = padRight - 10;
      const pillX = plotRight + 5;
      const pillY = clamp(lastY - pillH * 0.5, plotTop, plotBottom - pillH);

      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 5);
      ctx.fillStyle = rgba(accentRgb, 0.94);
      ctx.fill();

      ctx.font = '700 10.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#07090d';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(pillText, pillX + pillW * 0.5, pillY + pillH * 0.5 + 0.5);

      // 6. Magnetic Crosshair + Glowing Halo + Axis Readout Pills
      if (eng.hoverAlpha > 0.02) {
        const ha = eng.hoverAlpha;
        const cx = eng.smoothX;
        const cy = eng.smoothY;
        const snappedBar = series[eng.snappedIndex];
        const barAccent = snappedBar.close >= snappedBar.open ? EMERALD_RGB : VERMILION_RGB;
        const haloRgb = activeMode === 'area' ? accentRgb : barAccent;

        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1;

        // Vertical guide line
        ctx.strokeStyle = `rgba(244, 245, 247, ${(0.34 * ha).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(Math.round(cx) + 0.5, plotTop);
        ctx.lineTo(Math.round(cx) + 0.5, plotBottom);
        ctx.stroke();

        // Horizontal guide line
        ctx.strokeStyle = `rgba(244, 245, 247, ${(0.24 * ha).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(plotLeft, Math.round(cy) + 0.5);
        ctx.lineTo(plotRight, Math.round(cy) + 0.5);
        ctx.stroke();
        ctx.restore();

        // Multi-ring glowing crosshair dot halo
        const haloGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, 20);
        haloGrad.addColorStop(0, rgba(haloRgb, 0.55 * ha));
        haloGrad.addColorStop(0.5, rgba(haloRgb, 0.18 * ha));
        haloGrad.addColorStop(1, rgba(haloRgb, 0));
        ctx.beginPath();
        ctx.arc(cx, cy, 20, 0, Math.PI * 2);
        ctx.fillStyle = haloGrad;
        ctx.fill();

        ctx.beginPath();
        ctx.arc(cx, cy, 6.2, 0, Math.PI * 2);
        ctx.fillStyle = '#090b10';
        ctx.fill();
        ctx.strokeStyle = rgba(haloRgb, 0.96 * ha);
        ctx.lineWidth = 2.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, 2.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 255, ${ha.toFixed(3)})`;
        ctx.fill();

        // Right Y-axis magnetic price pill
        const hoverPriceY = clamp(cy - pillH * 0.5, plotTop, plotBottom - pillH);
        drawRoundedRect(ctx, pillX, hoverPriceY, pillW, pillH, 5);
        ctx.fillStyle = `rgba(22, 26, 36, ${(0.96 * ha).toFixed(3)})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.34 * ha).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.font = '600 10.5px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = `rgba(244, 245, 247, ${ha.toFixed(3)})`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(formatPrice(snappedBar.close), pillX + pillW * 0.5, hoverPriceY + pillH * 0.5 + 0.5);

        // Bottom X-axis magnetic timestamp pill
        const timeText = formatAxisTime(snappedBar.timestamp, currentTf);
        ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
        const timeW = Math.max(66, ctx.measureText(timeText).width + 16);
        const timeH = 19;
        const timeX = clamp(cx - timeW * 0.5, plotLeft, plotRight - timeW);
        const timeY = plotBottom + 6;

        drawRoundedRect(ctx, timeX, timeY, timeW, timeH, 5);
        ctx.fillStyle = `rgba(22, 26, 36, ${(0.96 * ha).toFixed(3)})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.28 * ha).toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.fillStyle = `rgba(244, 245, 247, ${ha.toFixed(3)})`;
        ctx.fillText(timeText, timeX + timeW * 0.5, timeY + timeH * 0.5 + 0.5);
      }

      ctx.restore();

      rafId = requestAnimationFrame(renderFrame);
    };

    const startLoop = () => {
      if (rafId === 0 && inViewRef.current) {
        lastFrameMs = performance.now();
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    // IntersectionObserver auto-pause for rAF & live market ticks
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        const visible = Boolean(entry?.isIntersecting);
        inViewRef.current = visible;
        setInView(visible);
        if (visible) {
          startLoop();
        } else {
          stopLoop();
        }
      },
      { threshold: 0.02, rootMargin: '80px 0px' },
    );

    io.observe(section);
    startLoop();

    return () => {
      stopLoop();
      io.disconnect();
      ro.disconnect();
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, [syncHudFromTarget]);

  // Single unified live market tick scheduler (auto-pauses when off-screen or toggled off)
  useEffect(() => {
    if (!liveEnabled || !inView) return;
    let cancelled = false;
    let timerId = 0;

    const arm = (delay: number) => {
      timerId = window.setTimeout(() => {
        if (cancelled || !inViewRef.current || !liveEnabledRef.current) return;
        applySimulatedTick();
        arm(1050 + Math.round(Math.random() * 480));
      }, delay);
    };

    arm(950);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
    };
  }, [liveEnabled, inView, applySimulatedTick]);

  const isPeriodUp = hud.periodDelta >= 0;
  const isBarUp = hoveredBar ? hoveredBar.close >= hoveredBar.open : isPeriodUp;
  const tooltipDelta = hoveredBar ? hoveredBar.close - hoveredBar.open : 0;
  const tooltipDeltaPct =
    hoveredBar && hoveredBar.open > 0 ? (tooltipDelta / hoveredBar.open) * 100 : 0;

  return (
    <section ref={sectionRef} id="chart" className="chart-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 29 / 金融级交互数据可视化 · INTERACTIVE FINTECH CHART
            </div>
            <h2 className="specimen-title">
              实时交互金融图表 <span className="serif-italic">Pro Chart</span>
            </h2>
          </div>
          <p className="specimen-desc">
            对标 Apple Stocks、Stripe 与 TradingView 的 HiDPI Canvas 交互行情终端：支持流光面积图、专业蜡烛 K 线与动量柱状图三态切换，4 档时间跨度平滑插值形变、磁吸十字准星与智能防裁切玻璃浮窗，以及实时模拟行情推送。
          </p>
        </div>

        {/* Controls Toolbar */}
        <div className="chart-toolbar">
          <div className="chart-toolbar-left">
            <div className="mode-pills chart-mode-pills" role="tablist" aria-label="图表视图模式">
              {CHART_MODES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === item.id}
                  className={`mode-pill chart-mode-pill ${mode === item.id ? 'active' : ''}`}
                  onClick={() => setMode(item.id)}
                >
                  {item.id === 'area' && <Activity size={12} />}
                  {item.id === 'candles' && <CandlestickChart size={12} />}
                  {item.id === 'bars' && <BarChart3 size={12} />}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>

            <div className="mode-pills chart-timeframe-pills" role="tablist" aria-label="时间跨度">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf.id}
                  type="button"
                  role="tab"
                  aria-selected={timeframe === tf.id}
                  className={`mode-pill chart-timeframe-pill ${timeframe === tf.id ? 'active' : ''}`}
                  onClick={() => handleSelectTimeframe(tf.id)}
                >
                  {tf.label}
                </button>
              ))}
            </div>
          </div>

          <div className="chart-actions">
            <button
              type="button"
              className={`dock-icon-btn ${liveEnabled ? 'live-active' : ''}`}
              aria-pressed={liveEnabled}
              onClick={() => setLiveEnabled((prev) => !prev)}
            >
              <span className={`chart-live-dot ${liveEnabled ? 'on' : ''}`} aria-hidden="true" />
              <Radio size={13} />
              <span>{liveEnabled ? '实时行情推送：开' : '实时行情推送：关'}</span>
            </button>

            <button
              type="button"
              className="shockwave-btn"
              onClick={handleRandomizeMarket}
            >
              <Shuffle size={13} />
              <span>随机生成新行情</span>
            </button>
          </div>
        </div>

        {/* Main Terminal Frame */}
        <div className="chart-terminal">
          {/* Hero Financial HUD Header */}
          <div className="chart-hud-header">
            <div className="chart-quote-block">
              <div className="chart-ticker-row">
                <span className="chart-symbol-badge">{assetMeta.symbol}</span>
                <span className="chart-asset-name">{assetMeta.name}</span>
                <span className="chart-exchange-tag">{assetMeta.exchange}</span>
              </div>

              <div className="chart-price-row">
                <span
                  className={`chart-hero-price ${
                    !hud.isScrubbing && tickFlash === 'up'
                      ? 'flash-up'
                      : !hud.isScrubbing && tickFlash === 'down'
                        ? 'flash-down'
                        : ''
                  }`}
                >
                  {formatPrice(hud.price)}
                </span>

                <span className={`chart-delta-pill ${isPeriodUp ? 'up' : 'down'}`}>
                  {isPeriodUp ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
                  <span>
                    {isPeriodUp ? '+' : ''}
                    {hud.periodDelta.toFixed(2)} ({isPeriodUp ? '+' : ''}
                    {hud.periodDeltaPct.toFixed(2)}%)
                  </span>
                </span>

                <span className={`chart-status-chip ${hud.isScrubbing ? 'scrubbing' : ''}`}>
                  {hud.isScrubbing ? (
                    <>回溯时刻 · {formatTooltipTime(hud.timestamp, timeframe)}</>
                  ) : liveEnabled ? (
                    <>
                      <span className="chart-live-dot on" aria-hidden="true" />
                      <span>LIVE · 实时推送中</span>
                    </>
                  ) : (
                    <span>PAUSED · 行情已暂停</span>
                  )}
                </span>
              </div>
            </div>

            <div className="chart-stats-grid" aria-label="区间行情统计">
              <div className="chart-stat-cell">
                <span className="chart-stat-label">区间最高</span>
                <span className="chart-stat-val up">{formatPrice(hud.high)}</span>
              </div>
              <div className="chart-stat-cell">
                <span className="chart-stat-label">区间最低</span>
                <span className="chart-stat-val down">{formatPrice(hud.low)}</span>
              </div>
              <div className="chart-stat-cell">
                <span className="chart-stat-label">期初开盘</span>
                <span className="chart-stat-val">{formatPrice(hud.open)}</span>
              </div>
              <div className="chart-stat-cell">
                <span className="chart-stat-label">累计成交量</span>
                <span className="chart-stat-val">{formatVolume(hud.totalVolume)}</span>
              </div>
            </div>
          </div>

          {/* Interactive HiDPI Canvas Stage */}
          <div
            ref={stageRef}
            className="chart-stage"
            onPointerMove={handlePointerMove}
            onPointerDown={handlePointerDown}
            onPointerLeave={handlePointerLeave}
            onPointerCancel={handlePointerLeave}
          >
            <canvas ref={canvasRef} className="chart-canvas" aria-label="实时交互金融行情画布" />

            <div className="chart-canvas-legend" aria-hidden="true">
              <span className="chart-legend-item">
                <span
                  className={`chart-legend-swatch ${isPeriodUp ? 'emerald' : 'vermilion'}`}
                />
                <span>
                  {mode === 'area'
                    ? '价格流光曲线 + 成交量底纹'
                    : mode === 'candles'
                      ? 'OHLC 蜡烛 K 线'
                      : '动量柱 + 高低振幅须'}
                </span>
              </span>
              {mode !== 'area' && (
                <span className="chart-legend-item">
                  <span className="chart-legend-swatch cyan" />
                  <span>EMA(9) 指数均线</span>
                </span>
              )}
            </div>

            {/* Smart Edge-Flipping Floating Glass Tooltip Card */}
            <div
              ref={tooltipRef}
              className={`chart-tooltip ${hoveredIndex !== null && hoveredBar ? 'visible' : ''}`}
              role="status"
              aria-live="polite"
            >
              {hoveredBar && (
                <>
                  <div className="chart-tooltip-head">
                    <span className="chart-tooltip-time">
                      {formatTooltipTime(hoveredBar.timestamp, timeframe)}
                    </span>
                    <span className={`chart-tooltip-badge ${isBarUp ? 'up' : 'down'}`}>
                      {isBarUp ? '+' : ''}
                      {tooltipDeltaPct.toFixed(2)}%
                    </span>
                  </div>

                  <div className="chart-tooltip-grid">
                    <div className="chart-tooltip-row">
                      <span className="chart-tooltip-key">开 O</span>
                      <span className="chart-tooltip-val">{formatPrice(hoveredBar.open)}</span>
                    </div>
                    <div className="chart-tooltip-row">
                      <span className="chart-tooltip-key">高 H</span>
                      <span className="chart-tooltip-val up">{formatPrice(hoveredBar.high)}</span>
                    </div>
                    <div className="chart-tooltip-row">
                      <span className="chart-tooltip-key">低 L</span>
                      <span className="chart-tooltip-val down">{formatPrice(hoveredBar.low)}</span>
                    </div>
                    <div className="chart-tooltip-row">
                      <span className="chart-tooltip-key">收 C</span>
                      <span className={`chart-tooltip-val ${isBarUp ? 'up' : 'down'}`}>
                        {formatPrice(hoveredBar.close)}
                      </span>
                    </div>
                  </div>

                  <div className="chart-tooltip-foot">
                    <span className="chart-tooltip-vol-label">成交量 VOL</span>
                    <span className="chart-tooltip-vol-val">
                      {formatVolume(hoveredBar.volume)} · {isBarUp ? '+' : ''}
                      {tooltipDelta.toFixed(2)}
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Terminal Telemetry Footer */}
          <div className="chart-terminal-foot">
            <div className="chart-foot-meta">
              <span>周期：{TIMEFRAMES.find((t) => t.id === timeframe)?.label}</span>
              <span className="chart-foot-sep">·</span>
              <span>采样精度：{POINT_COUNT} K-BARS</span>
              <span className="chart-foot-sep">·</span>
              <span>已接收实时脉冲：{tickCount} TICKS</span>
            </div>
            <span>HIDPI 2× CANVAS · MONOTONE SPLINE MORPH · AUTO-PAUSE</span>
          </div>
        </div>

        <div className="chart-hint-row">
          <span>
            INTERACTION: 悬停或按住横向滑擦磁吸十字准星回溯任意 K 线 · 切换时间跨度体验丝滑插值形变
          </span>
          <span>MAGNETIC CROSSHAIR · SMART EDGE-FLIP HUD · LIVE MARKET BEACON</span>
        </div>
      </div>
    </section>
  );
}
