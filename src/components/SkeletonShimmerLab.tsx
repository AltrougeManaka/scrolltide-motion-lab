import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  Activity,
  ArrowDown,
  Check,
  Cpu,
  FileCode2,
  FileText,
  Film,
  Image as ImageIcon,
  Pause,
  Play,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import './SkeletonShimmerLab.css';

interface FeedCardItem {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  metric: string;
  delta: string;
  accent: 'cyan' | 'emerald' | 'vermilion';
}

type UploadStatus = 'uploading' | 'paused' | 'done';
type FileKind = 'code' | 'video' | 'image' | 'doc';

interface UploadTask {
  id: string;
  name: string;
  kind: FileKind;
  sizeMb: number;
  progress: number; // 0..100
  speedMb: number;
  status: UploadStatus;
}

interface RefreshFeedRow {
  id: string;
  title: string;
  tag: string;
  time: string;
  isNew?: boolean;
}

type AiPhase = 'thinking' | 'streaming' | 'done';
type PresenceMode = 'live' | 'syncing' | 'offline';

const CARD_DATASETS: readonly FeedCardItem[][] = [
  [
    {
      id: 'c1',
      badge: 'DESIGN TOKEN',
      title: '液态玻璃光学表面规范 v4.2',
      subtitle: '1px 高光描边 · Backdrop 20px 饱和折射',
      metric: '99.4%',
      delta: '+0.8%',
      accent: 'cyan',
    },
    {
      id: 'c2',
      badge: 'MOTION SPEC',
      title: '阻尼抽屉物理释放动量基准',
      subtitle: 'Velocity > 0.11 px/ms · 零主线程卡顿',
      metric: '16.6ms',
      delta: '60fps',
      accent: 'emerald',
    },
    {
      id: 'c3',
      badge: 'ASYNC UI',
      title: '骨架屏到真实卡片错峰渐显',
      subtitle: 'Stagger 0 / 55 / 95ms · 模糊蒙版过渡',
      metric: '142ms',
      delta: '-28ms',
      accent: 'vermilion',
    },
  ],
  [
    {
      id: 'c1',
      badge: 'LAYOUT SYNC',
      title: '亚像素栅格与卡片几何锁定',
      subtitle: 'CLS = 0.000 · 骨架与实体高度 1:1 吻合',
      metric: '0.000',
      delta: 'Zero Shift',
      accent: 'emerald',
    },
    {
      id: 'c2',
      badge: 'GPU LAYER',
      title: '方向性斜角流光纯合成层扫掠',
      subtitle: 'Transform translateX · 无重绘零重排',
      metric: '0.4ms',
      delta: '-62%',
      accent: 'cyan',
    },
    {
      id: 'c3',
      badge: 'TELEMETRY',
      title: '边缘节点热缓存首屏水合耗时',
      subtitle: 'Stale-While-Revalidate · 秒级无感更新',
      metric: '88ms',
      delta: '+14%',
      accent: 'vermilion',
    },
  ],
];

const FILE_POOL: ReadonlyArray<{ name: string; kind: FileKind; sizeMb: number }> = [
  { name: 'LiquidGlass_Kit_v4.fig', kind: 'image', sizeMb: 48.2 },
  { name: 'SpringCurve_Benchmark.json', kind: 'code', sizeMb: 6.4 },
  { name: 'MicroMotion_Showcase.mp4', kind: 'video', sizeMb: 124.0 },
  { name: 'DesignSystem_Audit.pdf', kind: 'doc', sizeMb: 18.6 },
  { name: 'IconSet_Optical24.svg', kind: 'image', sizeMb: 9.8 },
  { name: 'TokenCompiler_Edge.ts', kind: 'code', sizeMb: 4.2 },
];

const INITIAL_UPLOADS: UploadTask[] = [
  {
    id: 'up-1',
    name: 'DesignTokens_Obsidian.json',
    kind: 'code',
    sizeMb: 12.4,
    progress: 100,
    speedMb: 0,
    status: 'done',
  },
  {
    id: 'up-2',
    name: 'MotionSpec_HeroCut.mp4',
    kind: 'video',
    sizeMb: 86.0,
    progress: 58,
    speedMb: 14.2,
    status: 'uploading',
  },
  {
    id: 'up-3',
    name: 'SurfaceSpecular_4K.png',
    kind: 'image',
    sizeMb: 34.5,
    progress: 32,
    speedMb: 0,
    status: 'paused',
  },
];

const REFRESH_HEADLINES = [
  { title: '已同步最新交互曲线配置 · easing.tokens', tag: 'SYNC' },
  { title: '完成 GPU 合成层帧率采样 · 60.0 fps', tag: 'PERF' },
  { title: '已校验 1px 描边深色对比度规范', tag: 'AUDIT' },
  { title: '边缘节点缓存已热更新 · 14ms RTT', tag: 'EDGE' },
] as const;

const STREAM_SAMPLE =
  '正在对齐骨架占位几何与目标卡片行高，启用 GPU transform 方向性流光扫掠并按 0 / 55 / 95ms 非均匀错峰呈现真实内容。';

const PULL_THRESHOLD = 66;
const MAX_PULL_PX = 104;
const RING_RADIUS = 12;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatNowTime(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function SkeletonShimmerLab() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const inViewRef = useRef<boolean>(true);

  // --- Quadrant 1: Adaptive Shimmer -> Loaded Morph ---
  const [isSkeletonLoading, setIsSkeletonLoading] = useState<boolean>(false);
  const [holdSkeleton, setHoldSkeleton] = useState<boolean>(false);
  const [datasetIdx, setDatasetIdx] = useState<number>(0);
  const [hydrateRun, setHydrateRun] = useState<number>(1);
  const shimmerTimerRef = useRef<number | null>(null);

  // --- Quadrant 2: Multi-file Upload Queue ---
  const [uploads, setUploads] = useState<UploadTask[]>(INITIAL_UPLOADS);
  const fileCursorRef = useRef<number>(0);

  // --- Quadrant 3: Pull-to-Refresh Spring List ---
  const pullListRef = useRef<HTMLDivElement | null>(null);
  const [pullOffset, setPullOffset] = useState<number>(0);
  const [isPulling, setIsPulling] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [refreshCount, setRefreshCount] = useState<number>(0);
  const [feedRows, setFeedRows] = useState<RefreshFeedRow[]>([
    { id: 'rf-1', title: '发布液态玻璃卡片 1px 高光规范', tag: 'SPEC', time: '14:20:08' },
    { id: 'rf-2', title: '优化底部抽屉松手回弹速度曲线', tag: 'SPRING', time: '14:16:42' },
    { id: 'rf-3', title: '合并异步队列并发限流控制器', tag: 'ASYNC', time: '14:09:15' },
  ]);
  const pullDragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    currentPull: number;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    currentPull: 0,
  });
  const refreshTimerRef = useRef<number | null>(null);

  // --- Quadrant 4: AI Streaming & Presence States ---
  const [aiPhase, setAiPhase] = useState<AiPhase>('thinking');
  const [streamChars, setStreamChars] = useState<number>(STREAM_SAMPLE.length);
  const [presenceMode, setPresenceMode] = useState<PresenceMode>('live');
  const [ringPercent, setRingPercent] = useState<number>(67);

  // IntersectionObserver for pausing rAF loops offscreen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          inViewRef.current = entry.isIntersecting;
        }
      },
      { threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Quadrant 1: trigger reload shimmer -> hydrated morph
  const triggerShimmerReload = useCallback(() => {
    setHoldSkeleton(false);
    setIsSkeletonLoading(true);
    if (shimmerTimerRef.current !== null) {
      window.clearTimeout(shimmerTimerRef.current);
    }
    shimmerTimerRef.current = window.setTimeout(() => {
      setDatasetIdx((prev) => (prev + 1) % CARD_DATASETS.length);
      setHydrateRun((prev) => prev + 1);
      setIsSkeletonLoading(false);
      shimmerTimerRef.current = null;
    }, 1280);
  }, []);

  // Quadrant 2: 60fps realistic concurrent upload engine (paused when offscreen)
  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let accum = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (!inViewRef.current) {
        lastTime = now;
        return;
      }
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;
      accum += dt;

      // Update React state at ~15Hz for crisp UI without excessive reconciliation
      if (accum < 0.065) return;
      const stepDt = accum;
      accum = 0;

      setUploads((prev) => {
        let changed = false;
        const next = prev.map((item, idx) => {
          if (item.status !== 'uploading') return item;
          changed = true;
          const wave = 0.72 + 0.56 * Math.sin(now * 0.0024 + idx * 1.9);
          const rateMb = Math.max(4.5, (12 + (idx % 3) * 5.2) * wave);
          const deltaPct = (rateMb * stepDt * 100) / Math.max(10, item.sizeMb);
          const nextProg = Math.min(100, item.progress + deltaPct);
          if (nextProg >= 100) {
            return {
              ...item,
              progress: 100,
              speedMb: 0,
              status: 'done' as const,
            };
          }
          return {
            ...item,
            progress: nextProg,
            speedMb: Number(rateMb.toFixed(1)),
          };
        });
        return changed ? next : prev;
      });
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const addMockFile = () => {
    const template = FILE_POOL[fileCursorRef.current % FILE_POOL.length];
    fileCursorRef.current += 1;
    const newTask: UploadTask = {
      id: `up-${Date.now()}-${fileCursorRef.current}`,
      name: template.name,
      kind: template.kind,
      sizeMb: template.sizeMb,
      progress: 4,
      speedMb: 11.8,
      status: 'uploading',
    };
    setUploads((prev) => [newTask, ...prev.slice(0, 4)]);
  };

  const reuploadAll = () => {
    setUploads((prev) =>
      prev.map((item, i) => ({
        ...item,
        progress: Math.min(18, i * 6),
        speedMb: 10.4 + i * 2.1,
        status: 'uploading',
      })),
    );
  };

  const toggleUploadPause = (id: string) => {
    setUploads((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (item.status === 'done') {
          return { ...item, progress: 0, speedMb: 12.6, status: 'uploading' };
        }
        return item.status === 'uploading'
          ? { ...item, status: 'paused', speedMb: 0 }
          : { ...item, status: 'uploading', speedMb: 13.5 };
      }),
    );
  };

  const removeUpload = (id: string) => {
    setUploads((prev) => prev.filter((item) => item.id !== id));
  };

  // Quadrant 3: Pull-to-Refresh gesture + refresh execution
  const executePullRefresh = useCallback(() => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setPullOffset(54);
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = window.setTimeout(() => {
      setRefreshCount((prev) => {
        const nextIndex = prev % REFRESH_HEADLINES.length;
        const spec = REFRESH_HEADLINES[nextIndex];
        const freshRow: RefreshFeedRow = {
          id: `rf-${Date.now()}`,
          title: spec.title,
          tag: spec.tag,
          time: formatNowTime(),
          isNew: true,
        };
        setFeedRows((rows) => [
          freshRow,
          ...rows.slice(0, 3).map((r) => ({ ...r, isNew: false })),
        ]);
        return prev + 1;
      });
      setIsRefreshing(false);
      setPullOffset(0);
      refreshTimerRef.current = null;
    }, 860);
  }, [isRefreshing]);

  const handlePullPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isRefreshing || pullDragRef.current.active) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    e.currentTarget.setPointerCapture(e.pointerId);
    pullDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      currentPull: 0,
    };
    setIsPulling(true);
  };

  const handlePullPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = pullDragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const rawDy = Math.max(0, e.clientY - drag.startY);
    // Exponential rubber-band damping
    const damped = MAX_PULL_PX * (1 - Math.exp(-rawDy / 118));
    drag.currentPull = damped;
    setPullOffset(damped);
  };

  const finishPullDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = pullDragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const pulled = drag.currentPull;
    drag.active = false;
    drag.pointerId = null;
    setIsPulling(false);

    if (pulled >= PULL_THRESHOLD) {
      executePullRefresh();
    } else {
      setPullOffset(0);
    }
  };

  // Quadrant 4: AI streaming typewriter effect
  useEffect(() => {
    if (aiPhase !== 'streaming') {
      setStreamChars(STREAM_SAMPLE.length);
      return;
    }
    setStreamChars(0);
    const interval = window.setInterval(() => {
      if (!inViewRef.current) return;
      setStreamChars((prev) => {
        if (prev >= STREAM_SAMPLE.length) {
          setAiPhase('done');
          return STREAM_SAMPLE.length;
        }
        return prev + 2;
      });
    }, 36);
    return () => window.clearInterval(interval);
  }, [aiPhase]);

  // Global timer cleanup
  useEffect(() => {
    return () => {
      if (shimmerTimerRef.current !== null) window.clearTimeout(shimmerTimerRef.current);
      if (refreshTimerRef.current !== null) window.clearTimeout(refreshTimerRef.current);
    };
  }, []);

  const showSkeleton = isSkeletonLoading || holdSkeleton;
  const activeCards = CARD_DATASETS[datasetIdx];

  const pullRatio = Math.min(1, pullOffset / PULL_THRESHOLD);
  const ringDashOffset = RING_CIRCUMFERENCE * (1 - pullRatio);
  const pullReady = pullOffset >= PULL_THRESHOLD;

  const totalSegments = 12;
  const filledSegments = Math.round((ringPercent / 100) * totalSegments);

  const renderFileIcon = (kind: FileKind) => {
    switch (kind) {
      case 'code':
        return <FileCode2 size={14} />;
      case 'video':
        return <Film size={14} />;
      case 'image':
        return <ImageIcon size={14} />;
      default:
        return <FileText size={14} />;
    }
  };

  return (
    <section ref={sectionRef} id="skeletonlab" className="section-block skel-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">前端 UI 设计 · SHIMMER SKELETONS &amp; ASYNC STATES</div>
            <h2 className="specimen-title">
              高质感流光骨架屏、上传队列与下拉刷新 <span className="serif-italic">Loaders &amp; Async UI</span>
            </h2>
          </div>
          <p className="specimen-desc">
            聚焦异步界面感知速度的四象限实验室：几何零偏移的方向性流光骨架与错峰显现、多文件并发上传进度队列、阻尼下拉刷新列表及 AI 流式同步胶囊集。
          </p>
        </div>

        <div className="skel-grid">
          {/* ================================================================
              1. Adaptive Shimmer -> Loaded Morph
             ================================================================ */}
          <article className="skel-panel">
            <div className="skel-panel-head">
              <div>
                <div className="skel-panel-eyebrow mono">01 · SHIMMER TO HYDRATED MORPH</div>
                <h3 className="skel-panel-title">自适应流光骨架屏与内容淡入</h3>
              </div>
              <div className="skel-panel-actions">
                <button
                  type="button"
                  className={`skel-chip-btn ${holdSkeleton ? 'active' : ''}`}
                  onClick={() => {
                    setIsSkeletonLoading(false);
                    setHoldSkeleton((v) => !v);
                  }}
                >
                  <span>{holdSkeleton ? '退出骨架态' : '锁定骨架'}</span>
                </button>
                <button
                  type="button"
                  className="skel-chip-btn is-primary"
                  onClick={triggerShimmerReload}
                >
                  <RotateCcw size={12} className={isSkeletonLoading ? 'skel-spin-once' : ''} />
                  <span>模拟重新加载</span>
                </button>
              </div>
            </div>

            <div className="skel-morph-stage">
              {/* Skeleton Layer */}
              <div className={`skel-layer skel-skeleton-layer ${showSkeleton ? 'is-visible' : ''}`} aria-hidden={!showSkeleton}>
                {[0, 1, 2].map((idx) => (
                  <div key={idx} className="skel-card-row skel-row-bone">
                    <div className="skel-bone-left">
                      <span className="skel-bone skel-bone-pill" />
                      <span className="skel-bone skel-bone-title" />
                      <span className="skel-bone skel-bone-sub" />
                    </div>
                    <div className="skel-bone-right">
                      <span className="skel-bone skel-bone-metric" />
                      <span className="skel-bone skel-bone-delta" />
                    </div>
                  </div>
                ))}
              </div>

              {/* Populated Content Layer with Staggered Arrival */}
              <div
                key={hydrateRun}
                className={`skel-layer skel-content-layer ${!showSkeleton ? 'is-visible' : ''}`}
                aria-hidden={showSkeleton}
              >
                {activeCards.map((card, idx) => (
                  <div
                    key={card.id}
                    className={`skel-card-row skel-row-real skel-stagger-${idx}`}
                  >
                    <div className="skel-real-left">
                      <span className={`skel-badge mono skel-accent-${card.accent}`}>
                        {card.badge}
                      </span>
                      <div className="skel-real-title">{card.title}</div>
                      <div className="skel-real-sub">{card.subtitle}</div>
                    </div>
                    <div className="skel-real-right mono">
                      <span className="skel-real-metric">{card.metric}</span>
                      <span className={`skel-real-delta skel-accent-${card.accent}`}>
                        {card.delta}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="skel-panel-foot mono">
              <span>状态: {showSkeleton ? 'SHIMMER SWEEP (GPU)' : `HYDRATED #${hydrateRun}`}</span>
              <span>Stagger: 0 / 55 / 95ms</span>
            </div>
          </article>

          {/* ================================================================
              2. Multi-file Interactive Upload Queue
             ================================================================ */}
          <article className="skel-panel">
            <div className="skel-panel-head">
              <div>
                <div className="skel-panel-eyebrow mono">02 · CONCURRENT UPLOAD QUEUE</div>
                <h3 className="skel-panel-title">多文件拖拽上传队列</h3>
              </div>
              <div className="skel-panel-actions">
                <button type="button" className="skel-chip-btn" onClick={reuploadAll}>
                  <RefreshCw size={12} />
                  <span>模拟全部重传</span>
                </button>
                <button type="button" className="skel-chip-btn is-primary" onClick={addMockFile}>
                  <Plus size={13} />
                  <span>添加模拟文件</span>
                </button>
              </div>
            </div>

            <div className="skel-upload-list">
              {uploads.length === 0 ? (
                <div className="skel-upload-empty">
                  <UploadCloud size={22} />
                  <span>队列为空，点击「添加模拟文件」启动并发传输</span>
                </div>
              ) : (
                uploads.map((task) => {
                  const pct = Math.round(task.progress);
                  const isDone = task.status === 'done';
                  const isPaused = task.status === 'paused';
                  return (
                    <div
                      key={task.id}
                      className={`skel-upload-row ${isDone ? 'is-done' : ''} ${
                        isPaused ? 'is-paused' : ''
                      }`}
                    >
                      <div className={`skel-file-badge ${isDone ? 'is-done' : ''}`}>
                        {isDone ? <Check size={14} /> : renderFileIcon(task.kind)}
                      </div>

                      <div className="skel-upload-main">
                        <div className="skel-upload-top">
                          <span className="skel-upload-name">{task.name}</span>
                          <span className="skel-upload-meta mono">
                            {isDone
                              ? `${task.sizeMb.toFixed(1)} MB · 已完成`
                              : isPaused
                                ? `${pct}% · 已暂停`
                                : `${pct}% · ${task.speedMb.toFixed(1)} MB/s`}
                          </span>
                        </div>
                        <div className="skel-progress-track">
                          <div
                            className={`skel-progress-fill ${isDone ? 'is-done' : ''} ${
                              isPaused ? 'is-paused' : ''
                            }`}
                            style={{ transform: `scaleX(${Math.max(0.01, task.progress / 100)})` }}
                          />
                        </div>
                      </div>

                      <div className="skel-upload-controls">
                        <button
                          type="button"
                          className="skel-icon-btn"
                          onClick={() => toggleUploadPause(task.id)}
                          title={isDone ? '重新上传' : isPaused ? '继续上传' : '暂停上传'}
                          aria-label={isDone ? '重新上传' : isPaused ? '继续上传' : '暂停上传'}
                        >
                          {isDone ? (
                            <RotateCcw size={12} />
                          ) : isPaused ? (
                            <Play size={12} />
                          ) : (
                            <Pause size={12} />
                          )}
                        </button>
                        <button
                          type="button"
                          className="skel-icon-btn is-danger"
                          onClick={() => removeUpload(task.id)}
                          title="移除任务"
                          aria-label="移除任务"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="skel-panel-foot mono">
              <span>
                并发传输: {uploads.filter((u) => u.status === 'uploading').length} 活跃 /{' '}
                {uploads.filter((u) => u.status === 'done').length} 完成
              </span>
              <span>GPU scaleX Progress</span>
            </div>
          </article>

          {/* ================================================================
              3. Pull-to-Refresh Spring List
             ================================================================ */}
          <article className="skel-panel">
            <div className="skel-panel-head">
              <div>
                <div className="skel-panel-eyebrow mono">03 · ELASTIC PULL-TO-REFRESH</div>
                <h3 className="skel-panel-title">液态弹性下拉刷新容器</h3>
              </div>
              <div className="skel-panel-actions">
                <button
                  type="button"
                  className="skel-chip-btn"
                  onClick={executePullRefresh}
                  disabled={isRefreshing}
                >
                  <RefreshCw size={12} className={isRefreshing ? 'skel-spin' : ''} />
                  <span>{isRefreshing ? '刷新中...' : '触发刷新'}</span>
                </button>
              </div>
            </div>

            <div className="skel-pull-viewport">
              {/* Rubber-band Spinner Reveal Track */}
              <div
                className="skel-pull-indicator"
                style={{
                  opacity: isRefreshing ? 1 : Math.min(1, pullOffset / 24),
                  transform: `translate3d(0, ${Math.max(0, pullOffset * 0.42 - 14).toFixed(1)}px, 0)`,
                }}
              >
                <div className={`skel-pull-ring-wrap ${isRefreshing ? 'is-spinning' : ''}`}>
                  <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
                    <circle
                      cx="15"
                      cy="15"
                      r={RING_RADIUS}
                      fill="none"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="2.2"
                    />
                    <circle
                      cx="15"
                      cy="15"
                      r={RING_RADIUS}
                      fill="none"
                      stroke={pullReady || isRefreshing ? '#10b981' : '#38bdf8'}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={isRefreshing ? RING_CIRCUMFERENCE * 0.28 : ringDashOffset}
                      transform="rotate(-90 15 15)"
                    />
                  </svg>
                </div>
                <span className="skel-pull-status mono">
                  {isRefreshing
                    ? '正在拉取最新记录 · Refreshing...'
                    : pullReady
                      ? '松开立即刷新 · Release'
                      : `继续向下拖拽 · ${Math.round(pullRatio * 100)}%`}
                </span>
              </div>

              {/* Draggable Inner Card List */}
              <div
                ref={pullListRef}
                className={`skel-pull-list ${isPulling ? 'is-pulling' : ''}`}
                style={{ transform: `translate3d(0, ${pullOffset.toFixed(1)}px, 0)` }}
                onPointerDown={handlePullPointerDown}
                onPointerMove={handlePullPointerMove}
                onPointerUp={finishPullDrag}
                onPointerCancel={finishPullDrag}
              >
                <div className="skel-pull-hint mono">
                  <ArrowDown size={12} />
                  <span>按住列表向下拖拽超过 66px 释放刷新 · Drag Down</span>
                </div>

                {feedRows.map((row) => (
                  <div
                    key={row.id}
                    className={`skel-feed-row ${row.isNew ? 'is-fresh' : ''}`}
                  >
                    <div className="skel-feed-left">
                      <span className="skel-feed-tag mono">{row.tag}</span>
                      <span className="skel-feed-title">{row.title}</span>
                    </div>
                    <span className="skel-feed-time mono">{row.time}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="skel-panel-foot mono">
              <span>阻尼位移: {Math.round(pullOffset)}px / 阈值 {PULL_THRESHOLD}px</span>
              <span>已刷新 {refreshCount} 次</span>
            </div>
          </article>

          {/* ================================================================
              4. AI Streaming & Presence Status Capsules
             ================================================================ */}
          <article className="skel-panel">
            <div className="skel-panel-head">
              <div>
                <div className="skel-panel-eyebrow mono">04 · STREAMING &amp; PRESENCE CAPSULES</div>
                <h3 className="skel-panel-title">AI 流式生成与同步状态胶囊集</h3>
              </div>
              <div className="skel-panel-actions">
                <button
                  type="button"
                  className="skel-chip-btn"
                  onClick={() => setRingPercent((prev) => (prev >= 100 ? 18 : Math.min(100, prev + 25)))}
                >
                  <span>推进环形 +{ringPercent >= 100 ? '重置' : '25%'}</span>
                </button>
              </div>
            </div>

            <div className="skel-ai-stack">
              {/* Block A: AI Thinking Shimmer & Live Stream */}
              <div className="skel-ai-card">
                <div className="skel-ai-top">
                  <div className="skel-ai-phase-tabs" role="tablist" aria-label="AI 状态阶段">
                    {(
                      [
                        { id: 'thinking', label: '深度思考' },
                        { id: 'streaming', label: '流式输出' },
                        { id: 'done', label: '生成完成' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={aiPhase === tab.id}
                        className={`skel-phase-tab ${aiPhase === tab.id ? 'active' : ''}`}
                        onClick={() => setAiPhase(tab.id)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <span className="skel-token-rate mono">
                    {aiPhase === 'thinking'
                      ? 'REASONING'
                      : aiPhase === 'streaming'
                        ? '64 tok/s'
                        : 'VERIFIED'}
                  </span>
                </div>

                <div className="skel-ai-output">
                  {aiPhase === 'thinking' ? (
                    <div className="skel-thinking-row">
                      <Sparkles size={14} className="skel-thinking-icon" />
                      <span className="skel-shimmer-text">
                        正在推演阻尼弹簧参数与光学折射边界 · Thinking...
                      </span>
                    </div>
                  ) : (
                    <p className="skel-stream-copy">
                      {STREAM_SAMPLE.slice(0, streamChars)}
                      {aiPhase === 'streaming' && <span className="skel-caret" aria-hidden="true" />}
                    </p>
                  )}
                </div>
              </div>

              {/* Block B: Pulsing Live-Sync Presence Capsules */}
              <div className="skel-presence-row">
                {(
                  [
                    { id: 'live', label: '在线协作 · 3 人同步', sub: '18ms RTT', tone: 'emerald' },
                    { id: 'syncing', label: '边缘增量同步中', sub: 'Delta Sync', tone: 'cyan' },
                    { id: 'offline', label: '离线队列待重连', sub: '2 Pending', tone: 'amber' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`skel-presence-pill ${presenceMode === item.id ? 'active' : ''}`}
                    onClick={() => setPresenceMode(item.id)}
                  >
                    <span className={`skel-pulse-dot skel-dot-${item.tone}`}>
                      <span className="skel-pulse-halo" />
                    </span>
                    <span className="skel-presence-text">
                      <strong>{item.label}</strong>
                      <small className="mono">{item.sub}</small>
                    </span>
                  </button>
                ))}
              </div>

              {/* Block C: Segmented Ring Progress + Precision Activity Spinner */}
              <div className="skel-loaders-row">
                <div className="skel-ring-card">
                  <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true">
                    {Array.from({ length: totalSegments }).map((_, idx) => {
                      const angle = idx * (360 / totalSegments) - 90;
                      const isLit = idx < filledSegments;
                      return (
                        <line
                          key={idx}
                          x1="23"
                          y1="5.5"
                          x2="23"
                          y2="11.5"
                          stroke={isLit ? '#38bdf8' : 'rgba(255,255,255,0.12)'}
                          strokeWidth="2.6"
                          strokeLinecap="round"
                          transform={`rotate(${angle + 90} 23 23)`}
                        />
                      );
                    })}
                  </svg>
                  <div className="skel-ring-info">
                    <span className="skel-ring-label">分段环形进度 · Segmented Ring</span>
                    <span className="skel-ring-val mono">
                      {ringPercent}% · {filledSegments}/{totalSegments} 节点
                    </span>
                  </div>
                </div>

                <div className="skel-activity-card">
                  <div className="skel-ios-spinner" aria-hidden="true">
                    {Array.from({ length: 8 }).map((_, i) => (
                      <span
                        key={i}
                        style={{
                          transform: `rotate(${i * 45}deg) translate3d(0, -10px, 0)`,
                          animationDelay: `${(-i * 0.1).toFixed(2)}s`,
                        }}
                      />
                    ))}
                  </div>
                  <div className="skel-ring-info">
                    <span className="skel-ring-label">高精度脉冲转子</span>
                    <span className="skel-ring-val mono">
                      <Radio size={10} /> 800ms / rev
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="skel-panel-foot mono">
              <span>
                <Activity size={11} /> 感知速度优先 · Perceived Speed
              </span>
              <span>
                <Cpu size={11} /> Zero Layout Shift
              </span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
