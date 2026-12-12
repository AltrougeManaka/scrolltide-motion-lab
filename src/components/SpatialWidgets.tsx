import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Box,
  CheckCircle2,
  Command,
  CornerDownLeft,
  Droplets,
  Flame,
  Gem,
  Layers,
  Loader2,
  Orbit,
  Radio,
  Rocket,
  Search,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import './SpatialWidgets.css';

export interface CommandSpecimenItem {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  category: string;
}

interface DockToolDef {
  key: string;
  label: string;
  fallbackId?: string;
  matchTokens: string[];
  accent: 'vermilion' | 'cyan' | 'amber' | 'emerald' | 'silver';
  action: 'jump' | 'command';
  icon: typeof Flame;
}

type ToastVariant = 'success' | 'warning' | 'loading';

interface ToastRecord {
  id: number;
  variant: ToastVariant;
  title: string;
  meta: string;
  mounted: boolean;
}

interface DockPhysicsNode {
  scale: number;
  lift: number;
  pushX: number;
  bounceY: number;
  bounceVel: number;
}

const DOCK_TOOLS: DockToolDef[] = [
  {
    key: 'shaders',
    label: '着色器',
    fallbackId: 'shaders',
    matchTokens: ['shader', '着色'],
    accent: 'vermilion',
    action: 'jump',
    icon: Flame,
  },
  {
    key: 'particles',
    label: '粒子场',
    fallbackId: 'particles',
    matchTokens: ['particle', '粒子'],
    accent: 'cyan',
    action: 'jump',
    icon: Orbit,
  },
  {
    key: 'glass',
    label: '液态玻璃',
    fallbackId: 'glass',
    matchTokens: ['glass', '液态玻璃', '光学'],
    accent: 'cyan',
    action: 'jump',
    icon: Gem,
  },
  {
    key: 'metaballs',
    label: '融球池',
    fallbackId: 'metaballs',
    matchTokens: ['metaball', '融球'],
    accent: 'amber',
    action: 'jump',
    icon: Droplets,
  },
  {
    key: 'morph',
    label: '灵动岛',
    fallbackId: 'morph',
    matchTokens: ['morph', '灵动岛'],
    accent: 'emerald',
    action: 'jump',
    icon: Radio,
  },
  {
    key: 'fluid',
    label: '流体画板',
    fallbackId: 'fluid',
    matchTokens: ['fluid', '流体'],
    accent: 'cyan',
    action: 'jump',
    icon: Wind,
  },
  {
    key: 'voxel',
    label: '体素城',
    fallbackId: 'voxel',
    matchTokens: ['voxel', '体素'],
    accent: 'amber',
    action: 'jump',
    icon: Box,
  },
  {
    key: 'command',
    label: '命令面板',
    matchTokens: ['command', '命令'],
    accent: 'silver',
    action: 'command',
    icon: Command,
  },
];

const INITIAL_TOASTS: ToastRecord[] = [
  {
    id: 3,
    variant: 'success',
    title: 'WebGL2 着色器管线编译完成',
    meta: '60 FPS · 0 掉帧 · 边缘着色器就绪',
    mounted: true,
  },
  {
    id: 2,
    variant: 'warning',
    title: '物理弹簧阻尼系数偏低',
    meta: '建议保持 damping >= 14 以抑制过冲',
    mounted: true,
  },
  {
    id: 1,
    variant: 'success',
    title: '全局 Ctrl+K 命令索引已同步',
    meta: '零延迟键盘导航 · 支持中英文模糊检索',
    mounted: true,
  },
];

const SUCCESS_TEMPLATES = [
  { title: '设计令牌热更新成功', meta: '12ms · 42 个组件样式已完成同步' },
  { title: 'GPU 粒子缓冲提交通过', meta: '22,000 顶点 · 显存占用 3.4 MB' },
  { title: '空间布局快照已归档', meta: 'SHA-9a4e · 可随时一键回滚' },
];

const WARNING_TEMPLATES = [
  { title: '检测到高刷新率显示器波动', meta: '已自动切换至自适应时间步长 delta' },
  { title: '纹理缓存接近预设阈值', meta: '当前占用 84% · 建议清理离线帧缓冲' },
  { title: '动效减弱偏好未开启', meta: '当前运行全物理弹簧与 3D 透视栈' },
];

const MAX_TOASTS = 5;
const DOCK_INFLUENCE_RADIUS = 152;
const DOCK_MAX_EXTRA_SCALE = 0.65;
const DOCK_BASE_ICON_SIZE = 50;

function fuzzyScore(query: string, target: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  const text = target.toLowerCase();
  const directIdx = text.indexOf(q);
  if (directIdx !== -1) {
    return 100 - Math.min(directIdx, 60) + (directIdx === 0 ? 25 : 0);
  }
  let qi = 0;
  let score = 0;
  let consecutive = 0;
  for (let i = 0; i < text.length && qi < q.length; i += 1) {
    if (text[i] === q[qi]) {
      qi += 1;
      consecutive += 1;
      score += 10 + consecutive * 4;
    } else {
      consecutive = 0;
    }
  }
  return qi === q.length ? score : 0;
}

export function SpatialWidgets({
  items,
  onJump,
}: {
  items: CommandSpecimenItem[];
  onJump: (id: string) => void;
}) {
  // ---------------------------------------------------------------------------
  // 1. macOS Magnetic Magnification Dock State & Physics
  // ---------------------------------------------------------------------------
  const dockTrayRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const tooltipAnchorRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const pointerXRef = useRef<number | null>(null);
  const rafIdRef = useRef<number>(0);
  const dockNodesRef = useRef<DockPhysicsNode[]>(
    DOCK_TOOLS.map(() => ({ scale: 1, lift: 0, pushX: 0, bounceY: 0, bounceVel: 0 }))
  );

  const [hoveredDockIdx, setHoveredDockIdx] = useState<number | null>(null);
  const [dockWarm, setDockWarm] = useState(false);
  const [activeDockKey, setActiveDockKey] = useState<string>('shaders');
  const [peakScaleReadout, setPeakScaleReadout] = useState<string>('1.00');

  // ---------------------------------------------------------------------------
  // 2. Sonner 3D Stacked Toast Deck State
  // ---------------------------------------------------------------------------
  const [toasts, setToasts] = useState<ToastRecord[]>(INITIAL_TOASTS);
  const [deckExpanded, setDeckExpanded] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const toastIdCounterRef = useRef(10);
  const toastCountRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  // ---------------------------------------------------------------------------
  // 3. Raycast Instant Ctrl+K Command Palette State
  // ---------------------------------------------------------------------------
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listItemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  // Clean up pending timers & RAF on unmount
  useEffect(() => {
    return () => {
      if (rafIdRef.current) cancelAnimationFrame(rafIdRef.current);
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const openCommandPalette = useCallback((initialQuery = '') => {
    setQuery(initialQuery);
    setActiveIndex(0);
    setPaletteOpen(true);
  }, []);

  const closeCommandPalette = useCallback(() => {
    setPaletteOpen(false);
  }, []);

  // Global keyboard shortcut (Ctrl+K / Cmd+K) + custom event from navbar
  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => {
          if (!prev) {
            setQuery('');
            setActiveIndex(0);
          }
          return !prev;
        });
      }
    };

    const onCustomOpen = () => {
      openCommandPalette('');
    };

    window.addEventListener('keydown', onGlobalKeyDown);
    window.addEventListener('open-command-palette', onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onGlobalKeyDown);
      window.removeEventListener('open-command-palette', onCustomOpen);
    };
  }, [openCommandPalette]);

  // Focus input immediately on open (zero delay) + global Escape fallback
  useEffect(() => {
    if (!paletteOpen) return;
    inputRef.current?.focus();
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [paletteOpen]);

  // Real-time fuzzy filter across CommandSpecimenItem list
  const filteredItems = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return items;
    return items
      .map((item) => {
        const haystack = `${item.code} ${item.title} ${item.subtitle} ${item.category} ${item.id}`;
        const score = Math.max(
          fuzzyScore(trimmed, item.title) * 1.25,
          fuzzyScore(trimmed, item.code) * 1.2,
          fuzzyScore(trimmed, item.category) * 1.05,
          fuzzyScore(trimmed, haystack)
        );
        return { item, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((entry) => entry.item);
  }, [items, query]);

  // Keep active index within filtered bounds
  const clampedActiveIndex =
    filteredItems.length === 0 ? 0 : Math.min(activeIndex, filteredItems.length - 1);

  useEffect(() => {
    if (!paletteOpen) return;
    listItemRefs.current[clampedActiveIndex]?.scrollIntoView({ block: 'nearest' });
  }, [paletteOpen, clampedActiveIndex]);

  const handleSelectSpecimen = useCallback(
    (item: CommandSpecimenItem) => {
      setPaletteOpen(false);
      onJump(item.id);
    },
    [onJump]
  );

  const handlePaletteKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeCommandPalette();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredItems.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % filteredItems.length);
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredItems.length === 0) return;
      setActiveIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredItems[clampedActiveIndex];
      if (target) {
        handleSelectSpecimen(target);
      }
    }
  };

  // Resolve dock click target dynamically against provided items
  const resolveSpecimenId = useCallback(
    (tool: DockToolDef): string => {
      const matched = items.find((item) => {
        const combined = `${item.id} ${item.title} ${item.subtitle}`.toLowerCase();
        return tool.matchTokens.some((tok) => combined.includes(tok.toLowerCase()));
      });
      return matched?.id ?? tool.fallbackId ?? 'shaders';
    },
    [items]
  );

  // Smooth RAF physics loop for macOS Dock cosine bell falloff + click spring bounce
  const runDockPhysicsFrame = useCallback(() => {
    const tray = dockTrayRef.current;
    if (!tray) {
      rafIdRef.current = 0;
      return;
    }

    const trayRect = tray.getBoundingClientRect();
    const pointerX = pointerXRef.current;
    const nodes = dockNodesRef.current;

    // 1. Compute target scales & lifts from cosine bell falloff
    const targetScales: number[] = [];
    const targetLifts: number[] = [];
    let maxScaleNow = 1;

    for (let i = 0; i < DOCK_TOOLS.length; i += 1) {
      const slot = slotRefs.current[i];
      let influence = 0;
      if (pointerX !== null && slot) {
        const centerX = slot.offsetLeft + slot.offsetWidth * 0.5;
        const dist = Math.abs(pointerX - centerX);
        if (dist < DOCK_INFLUENCE_RADIUS) {
          influence = 0.5 * (1 + Math.cos((Math.PI * dist) / DOCK_INFLUENCE_RADIUS));
        }
      }
      const targetScale = 1 + DOCK_MAX_EXTRA_SCALE * influence;
      targetScales.push(targetScale);
      targetLifts.push(influence * 18);
    }

    // 2. Compute non-overlapping horizontal repulsion offsets (pure transform, zero reflow)
    const extraWidths = targetScales.map((s) => (s - 1) * DOCK_BASE_ICON_SIZE * 0.72);
    const totalExtra = extraWidths.reduce((acc, v) => acc + v, 0);
    let accum = 0;
    const targetPushes = extraWidths.map((ew) => {
      const push = accum + ew * 0.5 - totalExtra * 0.5;
      accum += ew;
      return push;
    });

    // 3. Step smoothing + click bounce spring and apply GPU transforms
    let needsMoreFrames = false;
    const lerp = 0.24;

    for (let i = 0; i < nodes.length; i += 1) {
      const n = nodes[i];
      n.scale += (targetScales[i] - n.scale) * lerp;
      n.lift += (targetLifts[i] - n.lift) * lerp;
      n.pushX += (targetPushes[i] - n.pushX) * lerp;

      // Damped harmonic bounce on click
      const springForce = -0.26 * n.bounceY;
      n.bounceVel = (n.bounceVel + springForce) * 0.78;
      n.bounceY += n.bounceVel;

      if (Math.abs(n.bounceY) < 0.05 && Math.abs(n.bounceVel) < 0.05) {
        n.bounceY = 0;
        n.bounceVel = 0;
      }

      if (n.scale > maxScaleNow) maxScaleNow = n.scale;

      if (
        Math.abs(targetScales[i] - n.scale) > 0.002 ||
        Math.abs(targetLifts[i] - n.lift) > 0.05 ||
        Math.abs(targetPushes[i] - n.pushX) > 0.05 ||
        n.bounceY !== 0 ||
        n.bounceVel !== 0
      ) {
        needsMoreFrames = true;
      }

      const btn = btnRefs.current[i];
      if (btn) {
        const y = -(n.lift + Math.max(0, n.bounceY));
        btn.style.transform = `translate3d(${n.pushX.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${n.scale.toFixed(4)})`;
      }
      const tooltipAnchor = tooltipAnchorRefs.current[i];
      if (tooltipAnchor) {
        const tipY = -Math.max(0, n.bounceY * 0.45);
        tooltipAnchor.style.transform = `translate3d(${n.pushX.toFixed(2)}px, ${tipY.toFixed(2)}px, 0)`;
      }
    }

    // Keep readout updated calmly without excess allocations
    const formattedPeak = maxScaleNow.toFixed(2);
    setPeakScaleReadout((prev) => (prev === formattedPeak ? prev : formattedPeak));

    // Avoid unused trayRect warning while verifying layout attachment
    if (trayRect.width > 0 && needsMoreFrames) {
      rafIdRef.current = requestAnimationFrame(runDockPhysicsFrame);
    } else {
      rafIdRef.current = 0;
    }
  }, []);

  const ensureDockPhysicsRunning = useCallback(() => {
    if (!rafIdRef.current) {
      rafIdRef.current = requestAnimationFrame(runDockPhysicsFrame);
    }
  }, [runDockPhysicsFrame]);

  const handleDockPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const tray = dockTrayRef.current;
    if (!tray) return;
    const rect = tray.getBoundingClientRect();
    pointerXRef.current = e.clientX - rect.left;
    ensureDockPhysicsRunning();
  };

  const handleDockPointerLeave = () => {
    pointerXRef.current = null;
    setHoveredDockIdx(null);
    setDockWarm(false);
    ensureDockPhysicsRunning();
  };

  const handleDockItemClick = (tool: DockToolDef, idx: number) => {
    // Inject crisp upward spring velocity for physical click bounce
    const node = dockNodesRef.current[idx];
    if (node) {
      node.bounceVel = 11.5;
      ensureDockPhysicsRunning();
    }
    setActiveDockKey(tool.key);

    if (tool.action === 'command') {
      openCommandPalette('');
      return;
    }
    const targetId = resolveSpecimenId(tool);
    onJump(targetId);
  };

  // ---------------------------------------------------------------------------
  // Sonner Stacked Toast Helpers
  // ---------------------------------------------------------------------------
  const pushToast = useCallback(
    (variant: ToastVariant, title: string, meta: string): number => {
      const id = ++toastIdCounterRef.current;
      setToasts((prev) => [{ id, variant, title, meta, mounted: false }, ...prev].slice(0, MAX_TOASTS));
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, mounted: true } : t)));
        });
      });
      return id;
    },
    []
  );

  const handleEmitSuccess = () => {
    const tpl = SUCCESS_TEMPLATES[toastCountRef.current % SUCCESS_TEMPLATES.length];
    toastCountRef.current += 1;
    pushToast('success', tpl.title, tpl.meta);
  };

  const handleEmitWarning = () => {
    const tpl = WARNING_TEMPLATES[toastCountRef.current % WARNING_TEMPLATES.length];
    toastCountRef.current += 1;
    pushToast('warning', tpl.title, tpl.meta);
  };

  const handleSimulateDeploy = () => {
    if (deploying) return;
    setDeploying(true);
    const id = pushToast('loading', '正在执行异步边缘部署...', '构建容器镜像 · 推送至 32 个节点');

    scheduleTimeout(() => {
      setToasts((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                variant: 'success',
                title: '生产环境部署完成',
                meta: '耗时 1.6s · 全球 32 个边缘节点已生效',
              }
            : t
        )
      );
      setDeploying(false);
    }, 1600);
  };

  const handleDismissToast = (id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const handleClearToasts = () => {
    setToasts([]);
  };

  const activeHoverLabel = hoveredDockIdx !== null ? DOCK_TOOLS[hoveredDockIdx].label : '悬停图标体验磁吸';

  return (
    <section id="spatial" className="spatial-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 14 / 空间产品交互工坊 · SPATIAL UI WIDGETS</div>
            <h2 className="specimen-title">
              磁吸 Dock 与命令面板 <span className="serif-italic">Spatial UI</span>
            </h2>
          </div>
          <p className="specimen-desc">
            面向桌面级与现代 Web 应用的三套高频交互范式：余弦钟形物理磁吸 Dock、Sonner 3D 景深堆叠通知栈，以及零动画延迟的 Raycast 风格全局 Ctrl+K 命令面板。
          </p>
        </div>

        <div className="spatial-stack">
          {/* 1. macOS Magnetic Magnification Dock */}
          <div className="spatial-card">
            <div className="spatial-card-head">
              <div>
                <div className="spatial-tag">实用组件 01 · MAGNETIC MAGNIFICATION DOCK</div>
                <h3 className="spatial-card-title">macOS 物理磁吸放大 Dock</h3>
                <p className="spatial-card-desc">
                  基于指针实时水平距离的余弦钟形衰减曲线，图标最高平滑放大至 1.65x 并向上浮起；点击触发物理弹簧弹跳并直达对应实验标本或命令面板。
                </p>
              </div>
              <div className="spatial-telemetry-pill" aria-live="polite">
                <span className="spatial-telemetry-dot" />
                <span>{activeHoverLabel}</span>
                <span style={{ opacity: 0.4 }}>|</span>
                <span>{peakScaleReadout}x</span>
              </div>
            </div>

            <div className="dock-stage">
              <div className="dock-stage-hint">
                <span>COSINE BELL FALLOFF · RADIUS 152PX · MAX 1.65X</span>
                <span>点击任意图标弹跳并快速跳转</span>
              </div>

              <div
                ref={dockTrayRef}
                className="macos-dock-tray"
                role="toolbar"
                aria-label="实验标本磁吸快捷栏"
                onPointerMove={handleDockPointerMove}
                onPointerLeave={handleDockPointerLeave}
              >
                {DOCK_TOOLS.map((tool, idx) => {
                  const Icon = tool.icon;
                  const isHovered = hoveredDockIdx === idx;
                  const isCommand = tool.action === 'command';

                  return (
                    <Fragment key={tool.key}>
                      {isCommand && <span className="macos-dock-divider" aria-hidden="true" />}
                      <div
                        ref={(el) => {
                          slotRefs.current[idx] = el;
                        }}
                        className="macos-dock-slot"
                        onPointerEnter={() => {
                          setHoveredDockIdx(idx);
                          if (!dockWarm) {
                            scheduleTimeout(() => setDockWarm(true), 120);
                          }
                        }}
                      >
                        <span
                          ref={(el) => {
                            tooltipAnchorRefs.current[idx] = el;
                          }}
                          className="macos-dock-tooltip-anchor"
                        >
                          <span
                            className={`macos-dock-tooltip ${isHovered ? 'visible' : ''} ${dockWarm ? 'instant' : ''}`}
                            role="tooltip"
                          >
                            {tool.label}
                          </span>
                        </span>
                        <button
                          ref={(el) => {
                            btnRefs.current[idx] = el;
                          }}
                          type="button"
                          className={`macos-dock-item accent-${tool.accent}`}
                          aria-label={tool.label}
                          onClick={() => handleDockItemClick(tool, idx)}
                        >
                          <Icon size={22} strokeWidth={1.85} />
                        </button>
                        <span
                          className={`macos-dock-dot ${activeDockKey === tool.key ? 'active' : ''}`}
                          aria-hidden="true"
                        />
                      </div>
                    </Fragment>
                  );
                })}
              </div>
            </div>

            <div className="dock-footer-bar">
              <span>纯 GPU transform 合成（零布局重排）· 支持邻近图标动态避让与点击弹簧回弹</span>
              <span>8 个工具位 · 含命令面板快捷入口</span>
            </div>
          </div>

          {/* Bottom 2-Column Interactive Grid */}
          <div className="spatial-grid">
            {/* 2. Sonner 3D Stacked Toast Deck */}
            <div className="spatial-card">
              <div className="spatial-card-head">
                <div>
                  <div className="spatial-tag">实用组件 02 · SONNER STACKED TOAST DECK</div>
                  <h3 className="spatial-card-title">Sonner 风格 3D 堆叠通知中心</h3>
                  <p className="spatial-card-desc">
                    最多收纳 5 条通知于独立预览托盘中，按景深缩放层叠；鼠标悬停堆叠区域即可平滑扇形展开阅读，支持逐条关闭与异步状态原位变形。
                  </p>
                </div>
                <div className="spatial-telemetry-pill">
                  <Layers size={12} />
                  <span>
                    {toasts.length} / {MAX_TOASTS} 条活跃
                  </span>
                </div>
              </div>

              <div className="toast-controls">
                <button type="button" className="dock-icon-btn" onClick={handleEmitSuccess}>
                  <CheckCircle2 size={13} color="var(--accent-emerald)" />
                  发射成功通知
                </button>
                <button type="button" className="dock-icon-btn" onClick={handleEmitWarning}>
                  <AlertTriangle size={13} color="var(--accent-amber)" />
                  发射告警通知
                </button>
                <button
                  type="button"
                  className="shockwave-btn"
                  onClick={handleSimulateDeploy}
                  disabled={deploying}
                >
                  {deploying ? <Loader2 size={13} className="sonner-toast-spin" /> : <Rocket size={13} />}
                  模拟异步部署
                </button>
                <button type="button" className="dock-icon-btn" onClick={handleClearToasts}>
                  <Trash2 size={13} />
                  清空全部
                </button>
              </div>

              <div className="toast-stage">
                <div className="toast-stage-header">
                  <span className="toast-stage-badge">
                    {deckExpanded ? '展开态 · 逐条清晰可读' : '3D 堆叠态 · 悬停扇形展开'}
                  </span>
                  <button
                    type="button"
                    className="dock-icon-btn"
                    style={{ padding: '4px 10px', fontSize: 10.5 }}
                    onClick={() => setDeckExpanded((v) => !v)}
                  >
                    {deckExpanded ? '收起堆栈' : '展开堆栈'}
                  </button>
                </div>

                <div className="toast-deck-viewport">
                  {toasts.length === 0 ? (
                    <div className="toast-empty">
                      <Layers size={22} />
                      <span>通知队列已清空，点击上方按钮发射新通知</span>
                    </div>
                  ) : (
                    <div
                      className={`toast-deck-stack ${deckExpanded ? 'expanded' : ''}`}
                      onMouseEnter={() => setDeckExpanded(true)}
                      onMouseLeave={() => setDeckExpanded(false)}
                      aria-label="堆叠通知预览区"
                    >
                      {toasts.map((toast, idx) => {
                        const stackedY = -idx * 13;
                        const stackedScale = 1 - idx * 0.055;
                        const expandedY = -idx * 74;
                        const transformStyle = !toast.mounted
                          ? undefined
                          : deckExpanded
                            ? `translate3d(0, ${expandedY}px, 0) scale(1)`
                            : `translate3d(0, ${stackedY}px, 0) scale(${stackedScale.toFixed(3)})`;
                        const opacityStyle = !toast.mounted
                          ? undefined
                          : deckExpanded
                            ? 1
                            : Math.max(0.36, 1 - idx * 0.16);

                        return (
                          <div
                            key={toast.id}
                            className={`sonner-toast variant-${toast.variant}`}
                            data-mounted={toast.mounted ? 'true' : 'false'}
                            style={{
                              zIndex: MAX_TOASTS + 10 - idx,
                              transform: transformStyle,
                              opacity: opacityStyle,
                            }}
                          >
                            <div className={`sonner-toast-icon variant-${toast.variant}`}>
                              {toast.variant === 'success' && <CheckCircle2 size={16} />}
                              {toast.variant === 'warning' && <AlertTriangle size={16} />}
                              {toast.variant === 'loading' && (
                                <Loader2 size={16} className="sonner-toast-spin" />
                              )}
                            </div>

                            <div className="sonner-toast-body">
                              <div className="sonner-toast-title">{toast.title}</div>
                              <div className="sonner-toast-meta">{toast.meta}</div>
                            </div>

                            <button
                              type="button"
                              className="sonner-toast-dismiss"
                              aria-label="关闭通知"
                              onClick={() => handleDismissToast(toast.id)}
                            >
                              <X size={14} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 3. Raycast Instant Ctrl+K Command Palette Card */}
            <div className="spatial-card">
              <div className="spatial-card-head">
                <div>
                  <div className="spatial-tag">实用组件 03 · RAYCAST INSTANT PALETTE</div>
                  <h3 className="spatial-card-title">全局 Ctrl+K 极速命令面板</h3>
                  <p className="spatial-card-desc">
                    遵循高频快捷键零延迟原则，任意位置按下 Ctrl+K 或 ⌘K 瞬间呼出，支持全站标本实时模糊检索与纯键盘高速跳转。
                  </p>
                </div>
              </div>

              <div className="cmd-launcher-stage">
                <button
                  type="button"
                  className="cmd-fake-trigger"
                  onClick={() => openCommandPalette('')}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 13.5 }}>
                    <Search size={16} color="var(--accent-vermilion)" />
                    <span>检索 {items.length} 个交互标本或输入编号...</span>
                  </span>
                  <span className="cmd-kbd-group" aria-hidden="true">
                    <kbd className="cmd-kbd">Ctrl</kbd>
                    <kbd className="cmd-kbd">K</kbd>
                  </span>
                </button>

                <div className="cmd-quick-presets">
                  <div className="spatial-tag">一键带词呼出测试 · QUICK FUZZY QUERY</div>
                  <div className="cmd-presets-row">
                    {['着色器', '玻璃', '粒子', '流体', '体素'].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className="dock-icon-btn"
                        onClick={() => openCommandPalette(preset)}
                      >
                        <Search size={11} />
                        搜索「{preset}」
                      </button>
                    ))}
                  </div>
                </div>

                <div className="cmd-principle-box">
                  <div className="cmd-principle-title">RAYCAST 0MS DESIGN PRINCIPLE</div>
                  <p className="cmd-principle-text">
                    对于每日触发上百次的键盘命令面板，任何开合过渡动画都会带来粘滞感。本面板刻意去除开关延迟，实现 0ms 瞬时响应、方向键无缝循环与 Enter 直达。
                  </p>
                </div>

                <div className="cmd-cta-row">
                  <button
                    type="button"
                    className="shockwave-btn"
                    onClick={() => openCommandPalette('')}
                  >
                    <Command size={13} />
                    打开命令面板 (Ctrl + K)
                  </button>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--ink-muted)' }}>
                    支持 ↑↓ / Enter / Esc
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Global Raycast-Style Instant Command Palette Modal */}
      {paletteOpen && (
        <div
          className="cmd-backdrop"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              closeCommandPalette();
            }
          }}
        >
          <div
            className="cmd-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="全局实验标本命令面板"
            onKeyDown={handlePaletteKeyDown}
          >
            <div className="cmd-input-row">
              <Search size={17} color="var(--accent-vermilion)" />
              <input
                ref={inputRef}
                type="text"
                className="cmd-input"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                placeholder="输入标本名称、分类、英文关键词或编号 (如 03 / 玻璃 / Shader)..."
                aria-label="模糊搜索实验标本"
              />
              {query && (
                <button
                  type="button"
                  className="sonner-toast-dismiss"
                  aria-label="清空搜索词"
                  onClick={() => {
                    setQuery('');
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}
                >
                  <X size={14} />
                </button>
              )}
              <button
                type="button"
                className="cmd-kbd"
                onClick={closeCommandPalette}
                aria-label="关闭命令面板"
              >
                ESC
              </button>
            </div>

            <div className="cmd-list" role="listbox" aria-label="匹配的实验标本列表">
              {filteredItems.length === 0 ? (
                <div className="cmd-empty">
                  未找到与「{query}」匹配的实验标本，试试输入「着色器」「玻璃」「流体」或编号 01-14。
                </div>
              ) : (
                filteredItems.map((item, idx) => {
                  const isActive = idx === clampedActiveIndex;
                  return (
                    <button
                      key={item.id}
                      ref={(el) => {
                        listItemRefs.current[idx] = el;
                      }}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      className={`cmd-item ${isActive ? 'active' : ''}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectSpecimen(item)}
                    >
                      <div className="cmd-item-main">
                        <span className="cmd-item-code">{item.code}</span>
                        <div className="cmd-item-text">
                          <div className="cmd-item-title">{item.title}</div>
                          <div className="cmd-item-sub">{item.subtitle}</div>
                        </div>
                      </div>
                      <div className="cmd-item-right">
                        <span className="cmd-item-cat">{item.category}</span>
                        {isActive && <CornerDownLeft size={14} color="var(--accent-vermilion)" />}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            <div className="cmd-footer">
              <div className="cmd-footer-hints">
                <span className="cmd-footer-hint">
                  <ArrowUpDown size={11} />
                  <span>↑↓ 选择</span>
                </span>
                <span className="cmd-footer-hint">
                  <CornerDownLeft size={11} />
                  <span>Enter 跳转</span>
                </span>
                <span className="cmd-footer-hint">
                  <span>Esc 关闭</span>
                </span>
              </div>
              <span>
                命中 {filteredItems.length} / {items.length} 个标本 · 0ms 瞬时面板
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
