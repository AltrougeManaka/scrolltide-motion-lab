import { useCallback, useEffect, useRef, useState } from 'react';
import type { FocusEvent as ReactFocusEvent, PointerEvent as ReactPointerEvent } from 'react';
import {
  Activity,
  ArrowUpRight,
  Code2,
  Compass,
  Cpu,
  Eye,
  Grid,
  Layers,
  Sliders,
  Sparkles,
  Wand2,
} from 'lucide-react';
import './HoverCardTooltipLab.css';

interface ToolbarAction {
  id: string;
  label: string;
  sub: string;
  shortcut: string;
  icon: 'grid' | 'layers' | 'sliders' | 'eye' | 'code' | 'wand';
}

type EntityId = 'spring' | 'glass' | 'flip';

interface EntityPreview {
  id: EntityId;
  pillText: string;
  title: string;
  category: string;
  summary: string;
  accent: 'cyan' | 'emerald' | 'vermilion';
  metrics: { label: string; value: string }[];
  svgPath: string;
}

interface SpecularCardDef {
  id: string;
  eyebrow: string;
  title: string;
  desc: string;
  accentColor: string;
  statA: string;
  statB: string;
}

interface FloatingRowDef {
  id: string;
  index: string;
  title: string;
  category: string;
  metric: string;
  accent: 'vermilion' | 'cyan' | 'emerald' | 'amber';
  caption: string;
}

const TOOLBAR_ACTIONS: readonly ToolbarAction[] = [
  { id: 'grid', label: '对齐网格', sub: 'Snap Grid', shortcut: 'G', icon: 'grid' },
  { id: 'layers', label: '图层堆栈', sub: 'Layer Stack', shortcut: 'L', icon: 'layers' },
  { id: 'easing', label: '缓动曲线', sub: 'Easing Curve', shortcut: 'E', icon: 'sliders' },
  { id: 'inspect', label: '边界检查', sub: '1px Inspector', shortcut: 'I', icon: 'eye' },
  { id: 'export', label: '导出代码', sub: 'Token Export', shortcut: 'X', icon: 'code' },
  { id: 'magic', label: '微动效预设', sub: 'Motion Preset', shortcut: '⌘K', icon: 'wand' },
];

const ENTITIES: Record<EntityId, EntityPreview> = {
  spring: {
    id: 'spring',
    pillText: 'Spring 阻尼引擎',
    title: 'Spring 阻尼物理引擎',
    category: 'PHYSICS · INTERRUPTIBLE',
    summary: '以初速度与刚度阻尼替代固定时长，任何手势中断都能平滑继承当前动量而绝不生硬跳变。',
    accent: 'cyan',
    metrics: [
      { label: '中断继承', value: '100%' },
      { label: '单帧预算', value: '0.3ms' },
      { label: '阻尼系数', value: 'ζ = 0.82' },
    ],
    svgPath: 'M 4 30 C 16 4, 26 36, 44 16 C 58 6, 70 22, 86 18 C 98 16, 110 18, 124 18',
  },
  glass: {
    id: 'glass',
    pillText: 'Liquid Glass 材质',
    title: '液态玻璃光学材质系统',
    category: 'SURFACE · REFRACTION',
    summary: '融合 20px 背景饱和折射、顶部 1px 镜面高光棱线与受控深色基底，确保暗场下的极致清晰度。',
    accent: 'emerald',
    metrics: [
      { label: '折射模糊', value: '20px' },
      { label: '描边精度', value: '1.0px' },
      { label: '对比度', value: '12.4:1' },
    ],
    svgPath: 'M 4 28 Q 34 6, 64 18 T 124 10',
  },
  flip: {
    id: 'flip',
    pillText: 'FLIP 布局引擎',
    title: 'FLIP 零重排布局引擎',
    category: 'LAYOUT · COMPOSITOR',
    summary: '先测绘首尾几何差，再通过纯 GPU transform 逆向插值归位，彻底绕开昂贵的 Layout 与 Paint。',
    accent: 'vermilion',
    metrics: [
      { label: '合成层', value: 'GPU' },
      { label: '帧率稳定', value: '60fps' },
      { label: '重排次数', value: '0' },
    ],
    svgPath: 'M 4 30 L 32 30 C 48 30, 52 8, 72 8 L 124 8',
  },
};

const SPECULAR_CARDS: readonly SpecularCardDef[] = [
  {
    id: 'optical',
    eyebrow: 'OPTICAL LAYER · 01',
    title: '折射镜面高光层',
    desc: '指针驱动弹簧插值倾斜，同步折射内部径向高光与 1px 边界聚光。',
    accentColor: '56, 189, 248',
    statA: 'Perspective 860px',
    statB: '±8.5° Clamp',
  },
  {
    id: 'rim',
    eyebrow: 'METALLIC RIM · 02',
    title: '亚像素边缘聚光',
    desc: '光标离开后由弹簧平滑回归中位，全程仅作用于独立合成层。',
    accentColor: '255, 91, 55',
    statA: '1px Mask Rim',
    statB: 'Damped Spring',
  },
];

const FLOATING_ROWS: readonly FloatingRowDef[] = [
  {
    id: 'row-drawer',
    index: '01',
    title: '阻尼抽屉物理模型',
    category: 'Gesture Sheet',
    metric: 'v > 0.11',
    accent: 'vermilion',
    caption: 'Vaul Scale-Down + Velocity Dismiss',
  },
  {
    id: 'row-popover',
    index: '02',
    title: '触发源锚定气泡',
    category: 'Origin Popover',
    metric: '195 / 120ms',
    accent: 'cyan',
    caption: 'Dynamic Transform-Origin & Fast Exit',
  },
  {
    id: 'row-shimmer',
    index: '03',
    title: 'GPU 方向性流光骨架',
    category: 'Async Skeleton',
    metric: 'CLS 0.000',
    accent: 'emerald',
    caption: 'Zero-Shift Staggered Hydration',
  },
  {
    id: 'row-specular',
    index: '04',
    title: '指针折射 3D 高光层',
    category: 'Specular Card',
    metric: '60fps Spring',
    accent: 'amber',
    caption: 'Radial Rim Light & Velocity Tilt',
  },
];

const TOOLTIP_WARMUP_MS = 380;
const TOOLTIP_COOLDOWN_MS = 320;

interface CardSpringState {
  targetRx: number;
  targetRy: number;
  rx: number;
  ry: number;
  targetPx: number;
  targetPy: number;
  px: number;
  py: number;
  active: boolean;
}

export function HoverCardTooltipLab() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const inViewRef = useRef<boolean>(true);

  // --- 1. Grouped Smart Tooltips (Emil Kowalski warmup pattern) ---
  const dockRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const [activeTooltipIdx, setActiveTooltipIdx] = useState<number | null>(null);
  const [tooltipX, setTooltipX] = useState<number>(0);
  const [tooltipMode, setTooltipMode] = useState<'cold' | 'warming' | 'warm'>('cold');
  const [isInstantSwitch, setIsInstantSwitch] = useState<boolean>(false);
  const [selectedToolId, setSelectedToolId] = useState<string>('easing');
  const warmRef = useRef<boolean>(false);
  const warmupTimerRef = useRef<number | null>(null);
  const cooldownTimerRef = useRef<number | null>(null);

  // --- 2. Rich Liquid Glass Hover Preview Card ---
  const editorialStageRef = useRef<HTMLDivElement | null>(null);
  const [activeEntity, setActiveEntity] = useState<EntityId | null>(null);
  const [entityPos, setEntityPos] = useState<{ x: number; y: number; placement: 'top' | 'bottom' }>({
    x: 160,
    y: 48,
    placement: 'top',
  });
  const entityCloseTimerRef = useRef<number | null>(null);

  // --- 3. 3D Specular Glass Cards ---
  const cardElRefs = useRef<(HTMLDivElement | null)[]>([null, null]);
  const cardSpringsRef = useRef<CardSpringState[]>([
    { targetRx: 0, targetRy: 0, rx: 0, ry: 0, targetPx: 50, targetPy: 50, px: 50, py: 50, active: false },
    { targetRx: 0, targetRy: 0, rx: 0, ry: 0, targetPx: 50, targetPy: 50, px: 50, py: 50, active: false },
  ]);
  const [cardAngles, setCardAngles] = useState<Array<{ rx: number; ry: number }>>([
    { rx: 0, ry: 0 },
    { rx: 0, ry: 0 },
  ]);

  // --- 4. Editorial Floating Preview Rows ---
  const listStageRef = useRef<HTMLDivElement | null>(null);
  const floatingCardRef = useRef<HTMLDivElement | null>(null);
  const [hoveredRowIdx, setHoveredRowIdx] = useState<number | null>(null);
  const [floatTiltReadout, setFloatTiltReadout] = useState<number>(0);
  const floatStateRef = useRef<{
    active: boolean;
    targetX: number;
    targetY: number;
    x: number;
    y: number;
    lastPointerX: number;
    targetTilt: number;
    tilt: number;
  }>({
    active: false,
    targetX: 200,
    targetY: 80,
    x: 200,
    y: 80,
    lastPointerX: 200,
    targetTilt: 0,
    tilt: 0,
  });

  // IntersectionObserver to pause rAF when offscreen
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

  // Shared lightweight spring rAF loop for 3D Specular Cards + Floating Preview Row Card
  useEffect(() => {
    let rafId = 0;
    let frameTick = 0;

    const tick = () => {
      rafId = window.requestAnimationFrame(tick);
      if (!inViewRef.current) return;

      frameTick += 1;

      // Update 3D Specular Cards
      let anglesChanged = false;
      const nextAngles: Array<{ rx: number; ry: number }> = [
        { rx: 0, ry: 0 },
        { rx: 0, ry: 0 },
      ];

      for (let i = 0; i < 2; i += 1) {
        const s = cardSpringsRef.current[i];
        const cardEl = cardElRefs.current[i];
        const ease = s.active ? 0.16 : 0.1;

        const dRx = s.targetRx - s.rx;
        const dRy = s.targetRy - s.ry;
        const dPx = s.targetPx - s.px;
        const dPy = s.targetPy - s.py;

        if (
          Math.abs(dRx) > 0.01 ||
          Math.abs(dRy) > 0.01 ||
          Math.abs(dPx) > 0.05 ||
          Math.abs(dPy) > 0.05
        ) {
          s.rx += dRx * ease;
          s.ry += dRy * ease;
          s.px += dPx * 0.22;
          s.py += dPy * 0.22;

          if (cardEl) {
            cardEl.style.transform = `perspective(860px) rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg)`;
            const sheen = cardEl.querySelector<HTMLElement>('.hcard-3d-sheen');
            const rim = cardEl.querySelector<HTMLElement>('.hcard-3d-rim');
            const accent = SPECULAR_CARDS[i].accentColor;
            const sheenAlpha = s.active ? 0.22 : 0;
            const rimAlpha = s.active ? 0.65 : 0;
            if (sheen) {
              sheen.style.opacity = String(sheenAlpha);
              sheen.style.background = `radial-gradient(240px circle at ${s.px.toFixed(1)}% ${s.py.toFixed(1)}%, rgba(${accent}, 0.34), rgba(255, 255, 255, 0.06) 42%, transparent 72%)`;
            }
            if (rim) {
              rim.style.opacity = String(rimAlpha);
              rim.style.background = `radial-gradient(190px circle at ${s.px.toFixed(1)}% ${s.py.toFixed(1)}%, rgba(${accent}, 0.9), rgba(255, 255, 255, 0.35) 38%, transparent 70%)`;
            }
          }
          anglesChanged = true;
        }
        nextAngles[i] = {
          rx: Number(s.rx.toFixed(1)),
          ry: Number(s.ry.toFixed(1)),
        };
      }

      if (anglesChanged && frameTick % 4 === 0) {
        setCardAngles(nextAngles);
      }

      // Update Floating Preview Card position + velocity tilt
      const fl = floatStateRef.current;
      const flEl = floatingCardRef.current;
      if (flEl) {
        const dx = fl.targetX - fl.x;
        const dy = fl.targetY - fl.y;
        const dtilt = fl.targetTilt - fl.tilt;

        // Gently decay target tilt toward 0 when mouse pauses
        fl.targetTilt *= 0.86;

        if (Math.abs(dx) > 0.1 || Math.abs(dy) > 0.1 || Math.abs(dtilt) > 0.05) {
          fl.x += dx * 0.18;
          fl.y += dy * 0.18;
          fl.tilt += dtilt * 0.16;
          flEl.style.transform = `translate3d(${fl.x.toFixed(1)}px, ${fl.y.toFixed(1)}px, 0) rotate(${fl.tilt.toFixed(2)}deg)`;
          if (frameTick % 4 === 0) {
            setFloatTiltReadout(Number(fl.tilt.toFixed(1)));
          }
        }
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => {
      if (warmupTimerRef.current !== null) window.clearTimeout(warmupTimerRef.current);
      if (cooldownTimerRef.current !== null) window.clearTimeout(cooldownTimerRef.current);
      if (entityCloseTimerRef.current !== null) window.clearTimeout(entityCloseTimerRef.current);
    };
  }, []);

  // --- 1. Smart Tooltip Handlers ---
  const measureButtonCenterX = useCallback((idx: number): number => {
    const dock = dockRef.current;
    const btn = btnRefs.current[idx];
    if (!dock || !btn) return 0;
    const dockRect = dock.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    return btnRect.left - dockRect.left + btnRect.width / 2;
  }, []);

  const handleToolbarBtnEnter = (idx: number, immediateKeyboard = false) => {
    if (cooldownTimerRef.current !== null) {
      window.clearTimeout(cooldownTimerRef.current);
      cooldownTimerRef.current = null;
    }
    const centerX = measureButtonCenterX(idx);

    if (warmRef.current || immediateKeyboard) {
      // Already warm: 0ms instantaneous switch + smooth horizontal slide!
      if (warmupTimerRef.current !== null) {
        window.clearTimeout(warmupTimerRef.current);
        warmupTimerRef.current = null;
      }
      setIsInstantSwitch(true);
      setTooltipX(centerX);
      setActiveTooltipIdx(idx);
      setTooltipMode('warm');
      warmRef.current = true;
      return;
    }

    // Cold start: wait 380ms before opening first tooltip
    if (warmupTimerRef.current !== null) {
      window.clearTimeout(warmupTimerRef.current);
    }
    setTooltipMode('warming');
    setIsInstantSwitch(false);
    setTooltipX(centerX);
    warmupTimerRef.current = window.setTimeout(() => {
      warmRef.current = true;
      setTooltipMode('warm');
      setActiveTooltipIdx(idx);
      warmupTimerRef.current = null;
    }, TOOLTIP_WARMUP_MS);
  };

  const handleToolbarLeave = () => {
    if (warmupTimerRef.current !== null) {
      window.clearTimeout(warmupTimerRef.current);
      warmupTimerRef.current = null;
    }
    setActiveTooltipIdx(null);
    if (!warmRef.current) {
      setTooltipMode('cold');
      return;
    }
    if (cooldownTimerRef.current !== null) {
      window.clearTimeout(cooldownTimerRef.current);
    }
    cooldownTimerRef.current = window.setTimeout(() => {
      warmRef.current = false;
      setIsInstantSwitch(false);
      setTooltipMode('cold');
      cooldownTimerRef.current = null;
    }, TOOLTIP_COOLDOWN_MS);
  };

  // --- 2. Hover Preview Card Handlers ---
  const openEntityPreview = (id: EntityId, targetEl: HTMLElement) => {
    if (entityCloseTimerRef.current !== null) {
      window.clearTimeout(entityCloseTimerRef.current);
      entityCloseTimerRef.current = null;
    }
    const stage = editorialStageRef.current;
    if (!stage) return;

    const stageRect = stage.getBoundingClientRect();
    const pillRect = targetEl.getBoundingClientRect();
    const rawCenterX = pillRect.left - stageRect.left + pillRect.width / 2;
    const clampedX = Math.max(138, Math.min(stageRect.width - 138, rawCenterX));
    const spaceAbove = pillRect.top - stageRect.top;
    const placement: 'top' | 'bottom' = spaceAbove > 148 ? 'top' : 'bottom';
    const anchorY =
      placement === 'top'
        ? pillRect.top - stageRect.top - 10
        : pillRect.bottom - stageRect.top + 10;

    setEntityPos({ x: clampedX, y: anchorY, placement });
    setActiveEntity(id);
  };

  const scheduleEntityClose = () => {
    if (entityCloseTimerRef.current !== null) {
      window.clearTimeout(entityCloseTimerRef.current);
    }
    entityCloseTimerRef.current = window.setTimeout(() => {
      setActiveEntity(null);
      entityCloseTimerRef.current = null;
    }, 140);
  };

  const cancelEntityClose = () => {
    if (entityCloseTimerRef.current !== null) {
      window.clearTimeout(entityCloseTimerRef.current);
      entityCloseTimerRef.current = null;
    }
  };

  // --- 3. 3D Specular Glass Card Handlers ---
  const handle3DCardMove = (idx: number, e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width; // 0..1
    const ny = (e.clientY - rect.top) / rect.height; // 0..1

    const s = cardSpringsRef.current[idx];
    s.active = true;
    s.targetRy = (nx - 0.5) * 17; // ±8.5deg
    s.targetRx = (0.5 - ny) * 17;
    s.targetPx = nx * 100;
    s.targetPy = ny * 100;
  };

  const handle3DCardLeave = (idx: number) => {
    const s = cardSpringsRef.current[idx];
    s.active = false;
    s.targetRx = 0;
    s.targetRy = 0;
    s.targetPx = 50;
    s.targetPy = 50;
  };

  // --- 4. Floating Preview List Handlers ---
  const handleListPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const stage = listStageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const localX = e.clientX - rect.left;
    const localY = e.clientY - rect.top;

    const fl = floatStateRef.current;
    const vx = localX - fl.lastPointerX;
    fl.lastPointerX = localX;

    // Position floating thumbnail beside pointer, clamping inside container
    const cardW = 192;
    const cardH = 122;
    const desiredX = localX + 20 > rect.width - cardW ? localX - cardW - 18 : localX + 18;
    const clampedX = Math.max(8, Math.min(rect.width - cardW - 8, desiredX));
    const clampedY = Math.max(8, Math.min(rect.height - cardH - 8, localY - cardH / 2));

    if (!fl.active) {
      fl.x = clampedX;
      fl.y = clampedY;
    }
    fl.active = true;
    fl.targetX = clampedX;
    fl.targetY = clampedY;
    // Velocity-driven subtle Z tilt clamped to ±9.5deg
    fl.targetTilt = Math.max(-9.5, Math.min(9.5, vx * 0.65));
  };

  const handleListPointerLeave = () => {
    floatStateRef.current.active = false;
    floatStateRef.current.targetTilt = 0;
    setHoveredRowIdx(null);
  };

  const renderToolbarIcon = (icon: ToolbarAction['icon']) => {
    switch (icon) {
      case 'grid':
        return <Grid size={16} />;
      case 'layers':
        return <Layers size={16} />;
      case 'sliders':
        return <Sliders size={16} />;
      case 'eye':
        return <Eye size={16} />;
      case 'code':
        return <Code2 size={16} />;
      case 'wand':
        return <Wand2 size={16} />;
    }
  };

  const activeToolbarItem = activeTooltipIdx !== null ? TOOLBAR_ACTIONS[activeTooltipIdx] : null;
  const activeEntityData = activeEntity ? ENTITIES[activeEntity] : null;
  const hoveredRowData = hoveredRowIdx !== null ? FLOATING_ROWS[hoveredRowIdx] : FLOATING_ROWS[0];

  return (
    <section ref={sectionRef} id="hovercardlab" className="section-block hcard-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">前端 UI 设计 · SMART TOOLTIPS &amp; HOVER PREVIEWS</div>
            <h2 className="specimen-title">
              智能延迟提示组、玻璃预览卡与 3D 高光卡 <span className="serif-italic">Hover &amp; Tooltips</span>
            </h2>
          </div>
          <p className="specimen-desc">
            打磨高频悬停微交互的四组工业级范式：共享预热延迟的瞬切工具栏提示、编辑流玻璃实体预览卡、弹簧阻尼 3D 折射高光卡及指针速度倾斜浮动缩略图列表。
          </p>
        </div>

        <div className="hcard-grid">
          {/* ================================================================
              1. Emil Kowalski Grouped Smart Tooltips
             ================================================================ */}
          <article className="hcard-panel">
            <div className="hcard-panel-head">
              <div>
                <div className="hcard-panel-eyebrow mono">01 · SHARED WARMUP TOOLTIP GROUP</div>
                <h3 className="hcard-panel-title">共享预热延迟工具栏</h3>
              </div>
              <div
                className={`hcard-warmup-badge mono is-${tooltipMode}`}
                aria-live="polite"
              >
                <span className="hcard-warmup-dot" />
                <span>
                  {tooltipMode === 'warm'
                    ? '组内瞬切 0ms'
                    : tooltipMode === 'warming'
                      ? '预热计时中 380ms...'
                      : '冷启动 380ms'}
                </span>
              </div>
            </div>

            <div className="hcard-tooltip-stage">
              <p className="hcard-stage-guide">
                悬停任意图标等待 <code>380ms</code> 首次唤出，随后平行滑过相邻图标即可体验 <code>0ms</code> 瞬切与水平坐标顺滑跟踪。
              </p>

              {/* Toolbar Dock + Floating Sliding Tooltip */}
              <div
                ref={dockRef}
                className="hcard-dock-wrap"
                onPointerLeave={handleToolbarLeave}
                onBlur={(e: ReactFocusEvent<HTMLDivElement>) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    handleToolbarLeave();
                  }
                }}
              >
                {/* Floating Shared Tooltip */}
                <div
                  className={`hcard-smart-tooltip ${activeToolbarItem ? 'is-open' : ''} ${
                    isInstantSwitch ? 'is-instant' : ''
                  }`}
                  style={{
                    transform: `translate3d(${tooltipX.toFixed(1)}px, 0, 0) translate3d(-50%, ${
                      activeToolbarItem ? '0px' : '5px'
                    }, 0) scale(${activeToolbarItem ? 1 : 0.96})`,
                  }}
                  role="tooltip"
                  aria-hidden={!activeToolbarItem}
                >
                  {activeToolbarItem && (
                    <>
                      <span className="hcard-tt-label">{activeToolbarItem.label}</span>
                      <span className="hcard-tt-sub mono">{activeToolbarItem.sub}</span>
                      <kbd className="hcard-tt-kbd mono">{activeToolbarItem.shortcut}</kbd>
                    </>
                  )}
                </div>

                {/* 6 Toolbar Buttons */}
                <div className="hcard-dock" role="toolbar" aria-label="智能延迟提示工具栏">
                  {TOOLBAR_ACTIONS.map((item, idx) => {
                    const isSelected = selectedToolId === item.id;
                    const isHovered = activeTooltipIdx === idx;
                    return (
                      <button
                        key={item.id}
                        ref={(el) => {
                          btnRefs.current[idx] = el;
                        }}
                        type="button"
                        className={`hcard-dock-btn ${isSelected ? 'is-selected' : ''} ${
                          isHovered ? 'is-hovered' : ''
                        }`}
                        aria-label={`${item.label} (${item.shortcut})`}
                        onPointerEnter={() => handleToolbarBtnEnter(idx, false)}
                        onFocus={() => handleToolbarBtnEnter(idx, true)}
                        onClick={() => setSelectedToolId(item.id)}
                      >
                        {renderToolbarIcon(item.icon)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="hcard-dock-readout mono">
                <span>
                  当前工具: <strong>{TOOLBAR_ACTIONS.find((t) => t.id === selectedToolId)?.label}</strong>
                </span>
                <span>冷却重置: {TOOLTIP_COOLDOWN_MS}ms</span>
              </div>
            </div>

            <div className="hcard-panel-foot mono">
              <span>Skip Delay Pattern</span>
              <span>Zero Jitter Slide</span>
            </div>
          </article>

          {/* ================================================================
              2. Rich Liquid Glass Hover Preview Card
             ================================================================ */}
          <article className="hcard-panel">
            <div className="hcard-panel-head">
              <div>
                <div className="hcard-panel-eyebrow mono">02 · EDITORIAL HOVER PREVIEW CARD</div>
                <h3 className="hcard-panel-title">富媒体液态玻璃预览卡</h3>
              </div>
              <span className="hcard-mini-pill mono">
                {activeEntityData ? `锚点: ${entityPos.placement}` : '悬停高亮词条'}
              </span>
            </div>

            <div ref={editorialStageRef} className="hcard-editorial-stage">
              <p className="hcard-editorial-copy">
                在高精度前端动效体系中，交互质感由三项隐形底座共同托起：驱动连续手势中断与回弹的{' '}
                <button
                  type="button"
                  className={`hcard-entity-pill hcard-pill-cyan ${activeEntity === 'spring' ? 'active' : ''}`}
                  onPointerEnter={(e) => openEntityPreview('spring', e.currentTarget)}
                  onPointerLeave={scheduleEntityClose}
                  onFocus={(e) => openEntityPreview('spring', e.currentTarget)}
                  onBlur={scheduleEntityClose}
                >
                  <Activity size={12} />
                  <span>{ENTITIES.spring.pillText}</span>
                </button>
                、建立深色界面层级纵深的{' '}
                <button
                  type="button"
                  className={`hcard-entity-pill hcard-pill-emerald ${activeEntity === 'glass' ? 'active' : ''}`}
                  onPointerEnter={(e) => openEntityPreview('glass', e.currentTarget)}
                  onPointerLeave={scheduleEntityClose}
                  onFocus={(e) => openEntityPreview('glass', e.currentTarget)}
                  onBlur={scheduleEntityClose}
                >
                  <Sparkles size={12} />
                  <span>{ENTITIES.glass.pillText}</span>
                </button>
                ，以及保证复杂列表重排仍稳定 60fps 的{' '}
                <button
                  type="button"
                  className={`hcard-entity-pill hcard-pill-vermilion ${activeEntity === 'flip' ? 'active' : ''}`}
                  onPointerEnter={(e) => openEntityPreview('flip', e.currentTarget)}
                  onPointerLeave={scheduleEntityClose}
                  onFocus={(e) => openEntityPreview('flip', e.currentTarget)}
                  onBlur={scheduleEntityClose}
                >
                  <Cpu size={12} />
                  <span>{ENTITIES.flip.pillText}</span>
                </button>
                。将指针移入任意高亮胶囊，卡片会从胶囊边缘顺势展开并保持安全悬停桥接区。
              </p>

              {/* Floating Frosted Glass Hover Preview Card */}
              <div
                className={`hcard-preview-popover is-${entityPos.placement} ${
                  activeEntityData ? 'is-open' : ''
                }`}
                style={{
                  left: `${entityPos.x.toFixed(1)}px`,
                  top: `${entityPos.y.toFixed(1)}px`,
                  transformOrigin: entityPos.placement === 'top' ? 'bottom center' : 'top center',
                }}
                onPointerEnter={cancelEntityClose}
                onPointerLeave={scheduleEntityClose}
                aria-hidden={!activeEntityData}
              >
                {activeEntityData && (
                  <>
                    <div className="hcard-preview-rim" aria-hidden="true" />
                    <div className="hcard-preview-top">
                      <div>
                        <div className={`hcard-preview-cat mono hcard-tone-${activeEntityData.accent}`}>
                          {activeEntityData.category}
                        </div>
                        <h4 className="hcard-preview-title">{activeEntityData.title}</h4>
                      </div>
                      <svg
                        className={`hcard-preview-curve hcard-tone-${activeEntityData.accent}`}
                        width="84"
                        height="36"
                        viewBox="0 0 128 36"
                        aria-hidden="true"
                      >
                        <path
                          d={activeEntityData.svgPath}
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                        />
                      </svg>
                    </div>
                    <p className="hcard-preview-desc">{activeEntityData.summary}</p>
                    <div className="hcard-preview-metrics">
                      {activeEntityData.metrics.map((m) => (
                        <div key={m.label} className="hcard-preview-metric">
                          <span>{m.label}</span>
                          <strong className="mono">{m.value}</strong>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="hcard-panel-foot mono">
              <span>Origin: {entityPos.placement === 'top' ? 'bottom center' : 'top center'}</span>
              <span>Hover Bridge 140ms</span>
            </div>
          </article>

          {/* ================================================================
              3. 3D Specular Glass Cards
             ================================================================ */}
          <article className="hcard-panel">
            <div className="hcard-panel-head">
              <div>
                <div className="hcard-panel-eyebrow mono">03 · 3D SPECULAR GLASS CARDS</div>
                <h3 className="hcard-panel-title">3D 倾斜折射高光卡片组</h3>
              </div>
              <span className="hcard-mini-pill mono">Spring Pointer Tilt</span>
            </div>

            <div className="hcard-3d-grid">
              {SPECULAR_CARDS.map((card, idx) => (
                <div
                  key={card.id}
                  ref={(el) => {
                    cardElRefs.current[idx] = el;
                  }}
                  className="hcard-3d-card"
                  onPointerMove={(e) => handle3DCardMove(idx, e)}
                  onPointerLeave={() => handle3DCardLeave(idx)}
                >
                  {/* Illuminated 1px border glow layer */}
                  <div className="hcard-3d-rim" aria-hidden="true" />
                  {/* Internal radial specular sheen */}
                  <div className="hcard-3d-sheen" aria-hidden="true" />

                  <div className="hcard-3d-content">
                    <div className="hcard-3d-top">
                      <span className="hcard-3d-eyebrow mono">{card.eyebrow}</span>
                      <Compass size={15} className="hcard-3d-icon" />
                    </div>

                    <div>
                      <h4 className="hcard-3d-title">{card.title}</h4>
                      <p className="hcard-3d-desc">{card.desc}</p>
                    </div>

                    <div className="hcard-3d-stats mono">
                      <span>{card.statA}</span>
                      <span>
                        rx {cardAngles[idx].rx.toFixed(1)}° · ry {cardAngles[idx].ry.toFixed(1)}°
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="hcard-panel-foot mono">
              <span>Damped rAF Spring</span>
              <span>1px Illuminated Border</span>
            </div>
          </article>

          {/* ================================================================
              4. Editorial Floating Preview Rows (Velocity-Tilted Thumbnail)
             ================================================================ */}
          <article className="hcard-panel">
            <div className="hcard-panel-head">
              <div>
                <div className="hcard-panel-eyebrow mono">04 · VELOCITY-TILTED FLOATING PREVIEW</div>
                <h3 className="hcard-panel-title">鼠标跟随浮动预览列表</h3>
              </div>
              <span className="hcard-mini-pill mono">
                Tilt {hoveredRowIdx !== null ? `${floatTiltReadout.toFixed(1)}°` : '0.0°'}
              </span>
            </div>

            <div
              ref={listStageRef}
              className="hcard-float-stage"
              onPointerMove={handleListPointerMove}
              onPointerLeave={handleListPointerLeave}
            >
              <div className="hcard-float-list">
                {FLOATING_ROWS.map((row, idx) => (
                  <div
                    key={row.id}
                    className={`hcard-float-row ${hoveredRowIdx === idx ? 'is-active' : ''}`}
                    onPointerEnter={() => setHoveredRowIdx(idx)}
                  >
                    <div className="hcard-float-row-left">
                      <span className="hcard-float-index mono">{row.index}</span>
                      <div>
                        <div className="hcard-float-title">{row.title}</div>
                        <div className="hcard-float-cat mono">{row.category}</div>
                      </div>
                    </div>
                    <div className="hcard-float-row-right mono">
                      <span>{row.metric}</span>
                      <ArrowUpRight size={14} className="hcard-float-arrow" />
                    </div>
                  </div>
                ))}
              </div>

              {/* Velocity-Tilted Floating Visual Thumbnail */}
              <div
                ref={floatingCardRef}
                className={`hcard-float-thumb ${hoveredRowIdx !== null ? 'is-visible' : ''}`}
                aria-hidden="true"
              >
                <div className={`hcard-thumb-canvas hcard-thumb-${hoveredRowData.accent}`}>
                  <div className="hcard-thumb-chrome">
                    <span />
                    <span />
                    <span />
                  </div>
                  {/* Miniature Schematic Preview */}
                  <div className="hcard-thumb-schematic">
                    <div className="hcard-thumb-bar-lg" />
                    <div className="hcard-thumb-bar-sm" />
                    <div className="hcard-thumb-cards">
                      <span />
                      <span />
                    </div>
                  </div>
                </div>
                <div className="hcard-thumb-meta">
                  <strong>{hoveredRowData.title}</strong>
                  <span className="mono">{hoveredRowData.caption}</span>
                </div>
              </div>
            </div>

            <div className="hcard-panel-foot mono">
              <span>Pointer Velocity → RotateZ</span>
              <span>Lerp 0.18 · ±9.5°</span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
