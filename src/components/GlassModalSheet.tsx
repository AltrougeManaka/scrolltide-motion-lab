import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import {
  Check,
  ChevronRight,
  Layers,
  Maximize2,
  Monitor,
  PanelRight,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import './GlassModalSheet.css';

type ActiveOverlay = 'none' | 'drawer' | 'popover' | 'modal' | 'inspector';
type PopoverAnchor = 'top-left' | 'center' | 'bottom-right';
type ViewportMode = 'desktop' | 'mobile';
type BlendModeOption = 'normal' | 'screen' | 'luminosity';

interface PopoverSpec {
  id: PopoverAnchor;
  triggerLabel: string;
  triggerSub: string;
  originCss: string;
  title: string;
  items: { label: string; shortcut: string; accent?: boolean }[];
}

interface InspectorSettings {
  backdropBlur: boolean;
  snapGrid: boolean;
  gpuComposite: boolean;
  surfaceOpacity: number;
  blendMode: BlendModeOption;
}

const POPOVER_SPECS: Record<PopoverAnchor, PopoverSpec> = {
  'top-left': {
    id: 'top-left',
    triggerLabel: '视图筛选',
    triggerSub: 'Top-Left',
    originCss: 'top left',
    title: '图层筛选 · Filter',
    items: [
      { label: '仅显示已发布组件', shortcut: '⌘1' },
      { label: '高亮 1px 描边边界', shortcut: '⌘2', accent: true },
      { label: '显示弹簧曲线叠加', shortcut: '⌘3' },
    ],
  },
  center: {
    id: 'center',
    triggerLabel: '快捷动作',
    triggerSub: 'Center Anchor',
    originCss: 'top center',
    title: '上下文操作 · Quick Action',
    items: [
      { label: '复制 Design Token', shortcut: '⌘C' },
      { label: '创建交互快照', shortcut: '⌘S', accent: true },
      { label: '重置沙盒参数', shortcut: '⌥R' },
    ],
  },
  'bottom-right': {
    id: 'bottom-right',
    triggerLabel: '导出规范',
    triggerSub: 'Bottom-Right',
    originCss: 'bottom right',
    title: '导出切图与参数 · Export',
    items: [
      { label: '导出 CSS Easing 变量', shortcut: 'CSS' },
      { label: '导出物理弹簧配置', shortcut: 'JSON', accent: true },
      { label: '生成规范预览链接', shortcut: 'URL' },
    ],
  },
};

const DRAWER_PRESETS = [
  {
    id: 'ios-spring',
    name: 'iOS 阻尼曲线 · Drawer',
    meta: 'cubic-bezier(0.32, 0.72, 0, 1)',
    tag: '推荐',
  },
  {
    id: 'snappy-out',
    name: '高速缓出 · Ease Out',
    meta: 'cubic-bezier(0.23, 1, 0.32, 1)',
    tag: '190ms',
  },
  {
    id: 'inertia-flick',
    name: '动量轻甩关闭 · Velocity',
    meta: 'threshold 96px · velocity > 0.11',
    tag: '物理手势',
  },
] as const;

const DISMISS_DISTANCE = 96;
const DISMISS_VELOCITY = 0.11;

export function GlassModalSheet() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const drawerPanelRef = useRef<HTMLDivElement | null>(null);
  const backdropSurfaceRef = useRef<HTMLDivElement | null>(null);
  const scrimRef = useRef<HTMLDivElement | null>(null);

  const [viewportMode, setViewportMode] = useState<ViewportMode>('desktop');
  const [activeOverlay, setActiveOverlay] = useState<ActiveOverlay>('none');
  const [popoverAnchor, setPopoverAnchor] = useState<PopoverAnchor>('center');
  const [selectedPreset, setSelectedPreset] = useState<string>('ios-spring');
  const [isDraggingDrawer, setIsDraggingDrawer] = useState<boolean>(false);
  const [dragReadout, setDragReadout] = useState<{ dy: number; velocity: number; backdropScale: number }>({
    dy: 0,
    velocity: 0,
    backdropScale: 1,
  });
  const [feedbackBanner, setFeedbackBanner] = useState<string>('就绪 · 点击画布或顶部按钮体验 4 种浮层机制');
  const [inspector, setInspector] = useState<InspectorSettings>({
    backdropBlur: true,
    snapGrid: true,
    gpuComposite: true,
    surfaceOpacity: 84,
    blendMode: 'normal',
  });

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startY: number;
    startTime: number;
    lastDy: number;
    panelHeight: number;
  }>({
    active: false,
    pointerId: null,
    startY: 0,
    startTime: 0,
    lastDy: 0,
    panelHeight: 320,
  });

  const feedbackTimerRef = useRef<number | null>(null);

  const pushFeedback = useCallback((msg: string) => {
    setFeedbackBanner(msg);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      feedbackTimerRef.current = null;
    }, 3600);
  }, []);

  const clearInlineDragStyles = useCallback(() => {
    if (drawerPanelRef.current) {
      drawerPanelRef.current.style.transform = '';
      drawerPanelRef.current.style.transition = '';
    }
    if (backdropSurfaceRef.current) {
      backdropSurfaceRef.current.style.transform = '';
      backdropSurfaceRef.current.style.borderRadius = '';
      backdropSurfaceRef.current.style.transition = '';
    }
    if (scrimRef.current) {
      scrimRef.current.style.opacity = '';
      scrimRef.current.style.transition = '';
    }
  }, []);

  const closeOverlay = useCallback(
    (reason?: string) => {
      dragStateRef.current.active = false;
      dragStateRef.current.pointerId = null;
      setIsDraggingDrawer(false);
      clearInlineDragStyles();
      setActiveOverlay('none');
      setDragReadout({ dy: 0, velocity: 0, backdropScale: 1 });
      if (reason) {
        pushFeedback(reason);
      }
    },
    [clearInlineDragStyles, pushFeedback],
  );

  const openDrawer = useCallback(() => {
    clearInlineDragStyles();
    setActiveOverlay('drawer');
    setDragReadout({ dy: 0, velocity: 0, backdropScale: 0.95 });
    pushFeedback('已开启弹性底抽屉 · 向上拖有阻尼摩擦，向下拖或轻甩即可关闭');
  }, [clearInlineDragStyles, pushFeedback]);

  const openPopover = useCallback(
    (anchor: PopoverAnchor) => {
      clearInlineDragStyles();
      if (activeOverlay === 'popover' && popoverAnchor === anchor) {
        setActiveOverlay('none');
        pushFeedback('已关闭触发源气泡浮层（退出快于进入 125ms）');
        return;
      }
      setPopoverAnchor(anchor);
      setActiveOverlay('popover');
      pushFeedback(`气泡已锚定至 ${POPOVER_SPECS[anchor].originCss} · 从触发源缩放展开`);
    },
    [activeOverlay, clearInlineDragStyles, popoverAnchor, pushFeedback],
  );

  const openModal = useCallback(() => {
    clearInlineDragStyles();
    setActiveOverlay('modal');
    pushFeedback('液态玻璃确认弹窗居中展开 · 保持 center 锚点与顶部高光棱线');
  }, [clearInlineDragStyles, pushFeedback]);

  const openInspector = useCallback(() => {
    clearInlineDragStyles();
    setActiveOverlay((prev) => {
      if (prev === 'inspector') {
        pushFeedback('已收起右侧属性检查器');
        return 'none';
      }
      pushFeedback('右侧检查器已滑出 · 内部开关将实时驱动画布材质');
      return 'inspector';
    });
  }, [clearInlineDragStyles, pushFeedback]);

  // Escape dismiss scoped strictly when an overlay is open
  useEffect(() => {
    if (activeOverlay === 'none') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeOverlay('按 Esc 快捷关闭浮层');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeOverlay, closeOverlay]);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  // Vaul-style pointer capture drag-to-dismiss on bottom sheet handle/header
  const handleDrawerPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (activeOverlay !== 'drawer') return;
    if (dragStateRef.current.active) return; // Multi-touch guard
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const panel = drawerPanelRef.current;
    if (!panel) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startY: e.clientY,
      startTime: performance.now(),
      lastDy: 0,
      panelHeight: panel.offsetHeight || 320,
    };
    setIsDraggingDrawer(true);

    // Disable transitions during live gesture tracking
    panel.style.transition = 'none';
    if (backdropSurfaceRef.current) {
      backdropSurfaceRef.current.style.transition = 'none';
    }
    if (scrimRef.current) {
      scrimRef.current.style.transition = 'none';
    }
  };

  const handleDrawerPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const rawDy = e.clientY - drag.startY;
    // Apply smooth hyperbolic rubber-band damping when pulling upward past 0
    const appliedDy = rawDy < 0 ? -Math.pow(-rawDy, 0.68) * 1.55 : rawDy;
    drag.lastDy = appliedDy;

    const progress = Math.max(0, Math.min(1, appliedDy / drag.panelHeight));
    const interpolatedScale = 0.95 + progress * 0.05;
    const interpolatedRadius = 16 * (1 - progress);
    const interpolatedY = 8 * (1 - progress);

    // Update element transforms directly (no CSS variable recalculation on children)
    if (drawerPanelRef.current) {
      drawerPanelRef.current.style.transform = `translate3d(0, ${appliedDy.toFixed(1)}px, 0)`;
    }
    if (backdropSurfaceRef.current) {
      backdropSurfaceRef.current.style.transform = `scale(${interpolatedScale.toFixed(4)}) translate3d(0, ${interpolatedY.toFixed(1)}px, 0)`;
      backdropSurfaceRef.current.style.borderRadius = `${interpolatedRadius.toFixed(1)}px`;
    }
    if (scrimRef.current) {
      scrimRef.current.style.opacity = `${Math.max(0, 1 - progress * 0.95).toFixed(3)}`;
    }

    const elapsed = Math.max(1, performance.now() - drag.startTime);
    const velocity = rawDy > 0 ? rawDy / elapsed : 0;
    setDragReadout({
      dy: Math.round(appliedDy),
      velocity: Number(velocity.toFixed(2)),
      backdropScale: Number(interpolatedScale.toFixed(3)),
    });
  };

  const finishDrawerDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    const elapsed = Math.max(1, performance.now() - drag.startTime);
    const velocity = drag.lastDy > 0 ? drag.lastDy / elapsed : 0;
    const shouldDismiss = drag.lastDy >= DISMISS_DISTANCE || velocity > DISMISS_VELOCITY;

    drag.active = false;
    drag.pointerId = null;
    setIsDraggingDrawer(false);
    clearInlineDragStyles();

    if (shouldDismiss) {
      setActiveOverlay('none');
      setDragReadout({ dy: 0, velocity: 0, backdropScale: 1 });
      const cause = velocity > DISMISS_VELOCITY && drag.lastDy < DISMISS_DISTANCE ? '动量轻甩触发关闭' : '越过 96px 阈值关闭';
      pushFeedback(`底抽屉已关闭 · ${cause} (v=${velocity.toFixed(2)} px/ms)`);
    } else {
      setDragReadout({ dy: 0, velocity: 0, backdropScale: 0.95 });
      pushFeedback('未达关闭阈值 · 弹簧自动回弹归位');
    }
  };

  const resetSandbox = () => {
    closeOverlay('已重置沙盒视口与检查器参数');
    setViewportMode('desktop');
    setSelectedPreset('ios-spring');
    setInspector({
      backdropBlur: true,
      snapGrid: true,
      gpuComposite: true,
      surfaceOpacity: 84,
      blendMode: 'normal',
    });
  };

  const currentPopover = POPOVER_SPECS[popoverAnchor];
  const isDrawerOpen = activeOverlay === 'drawer';
  const isModalOpen = activeOverlay === 'modal';
  const isInspectorOpen = activeOverlay === 'inspector';
  const isPopoverOpen = activeOverlay === 'popover';

  const stageCanvasStyle: CSSProperties = {
    mixBlendMode: inspector.blendMode,
  };

  const glassOpacityStyle: CSSProperties = {
    backgroundColor: `rgba(17, 20, 27, ${(inspector.surfaceOpacity / 100).toFixed(2)})`,
    backdropFilter: inspector.backdropBlur ? 'blur(20px) saturate(145%)' : 'none',
    WebkitBackdropFilter: inspector.backdropBlur ? 'blur(20px) saturate(145%)' : 'none',
  };

  const overlayLabelMap: Record<ActiveOverlay, string> = {
    none: 'IDLE · 主画布',
    drawer: 'BOTTOM SHEET · 弹性底抽屉',
    popover: `POPOVER · ${currentPopover.originCss}`,
    modal: 'DIALOG · 液态玻璃弹窗',
    inspector: 'INSPECTOR · 右侧面板',
  };

  return (
    <section ref={sectionRef} id="glassmodal" className="section-block gmodal-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">前端 UI 设计 · GLASS MODALS &amp; SPRING DRAWERS</div>
            <h2 className="specimen-title">
              液态玻璃弹窗、弹性抽屉与气泡浮层 <span className="serif-italic">Modals &amp; Sheets</span>
            </h2>
          </div>
          <p className="specimen-desc">
            在隔离视口沙盒内实测 4 类高精度浮层模式：支持真实阻尼拖拽与轻甩关闭的底部抽屉、锚定触发源的动态气泡、居中折射对话框及右侧属性检查器，全程不锁定页面滚动。
          </p>
        </div>

        {/* Top Control Dock */}
        <div className="gmodal-toolbar">
          <div className="gmodal-launcher-group" role="toolbar" aria-label="浮层模式切换">
            <button
              type="button"
              className={`gmodal-launch-btn ${isDrawerOpen ? 'active' : ''}`}
              onClick={() => (isDrawerOpen ? closeOverlay('已收起弹性底抽屉') : openDrawer())}
            >
              <Layers size={14} />
              <span>弹性底抽屉</span>
              <span className="gmodal-tag mono">Vaul</span>
            </button>

            <button
              type="button"
              className={`gmodal-launch-btn ${isPopoverOpen ? 'active' : ''}`}
              onClick={() => openPopover('center')}
            >
              <Sparkles size={14} />
              <span>触发源气泡</span>
              <span className="gmodal-tag mono">Origin</span>
            </button>

            <button
              type="button"
              className={`gmodal-launch-btn ${isModalOpen ? 'active' : ''}`}
              onClick={() => (isModalOpen ? closeOverlay('已关闭液态玻璃弹窗') : openModal())}
            >
              <Maximize2 size={14} />
              <span>玻璃确认框</span>
              <span className="gmodal-tag mono">Dialog</span>
            </button>

            <button
              type="button"
              className={`gmodal-launch-btn ${isInspectorOpen ? 'active' : ''}`}
              onClick={openInspector}
            >
              <PanelRight size={14} />
              <span>侧滑检查器</span>
              <span className="gmodal-tag mono">Sheet</span>
            </button>
          </div>

          <div className="gmodal-toolbar-right">
            <div className="gmodal-viewport-switch" role="group" aria-label="预览视口尺寸">
              <button
                type="button"
                className={`gmodal-vp-btn ${viewportMode === 'desktop' ? 'active' : ''}`}
                onClick={() => setViewportMode('desktop')}
                title="桌面视口"
              >
                <Monitor size={13} />
                <span>桌面</span>
              </button>
              <button
                type="button"
                className={`gmodal-vp-btn ${viewportMode === 'mobile' ? 'active' : ''}`}
                onClick={() => setViewportMode('mobile')}
                title="移动视口"
              >
                <Smartphone size={13} />
                <span>移动</span>
              </button>
            </div>

            <button type="button" className="gmodal-reset-btn" onClick={resetSandbox} title="重置沙盒">
              <RotateCcw size={13} />
              <span>重置</span>
            </button>
          </div>
        </div>

        {/* Contained Interactive Sandbox Frame */}
        <div className={`gmodal-stage-shell ${viewportMode === 'mobile' ? 'is-mobile' : ''}`}>
          <div className="gmodal-stage">
            {/* Inner Scalable Backdrop Surface (scales down smoothly when drawer opens!) */}
            <div
              ref={backdropSurfaceRef}
              className={`gmodal-backdrop-surface ${isDrawerOpen ? 'is-scaled' : ''} ${
                inspector.snapGrid ? 'has-grid' : ''
              }`}
              style={stageCanvasStyle}
            >
              {/* Mock App Top Bar */}
              <div className="gmodal-app-chrome">
                <div className="gmodal-traffic-lights" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </div>
                <div className="gmodal-app-path mono">
                  <span>Scrolltide Studio</span>
                  <ChevronRight size={12} />
                  <span className="gmodal-app-path-active">Overlay System v4.2</span>
                </div>
                <div className="gmodal-app-status mono">
                  <span className={`gmodal-live-dot ${activeOverlay !== 'none' ? 'active' : ''}`} />
                  <span>{overlayLabelMap[activeOverlay]}</span>
                </div>
              </div>

              {/* Interactive Workspace Interior with 3 Trigger-Origin Popover Anchors + Feature Cards */}
              <div className="gmodal-workspace">
                {/* Top-Left Anchor Trigger */}
                <div className="gmodal-workspace-top">
                  <div className="gmodal-anchor-slot">
                    <button
                      type="button"
                      className={`gmodal-trigger-chip ${
                        isPopoverOpen && popoverAnchor === 'top-left' ? 'active' : ''
                      }`}
                      onClick={() => openPopover('top-left')}
                    >
                      <Sliders size={13} />
                      <span>{POPOVER_SPECS['top-left'].triggerLabel}</span>
                      <span className="gmodal-origin-code mono">top left</span>
                    </button>
                  </div>

                  <div className="gmodal-telemetry-chips mono">
                    <span>
                      Backdrop Scale <strong>{isDrawerOpen ? dragReadout.backdropScale.toFixed(3) : '1.000'}</strong>
                    </span>
                    <span>
                      Blur <strong>{inspector.backdropBlur ? '20px' : 'OFF'}</strong>
                    </span>
                    <span>
                      GPU <strong>{inspector.gpuComposite ? 'Composite' : 'Standard'}</strong>
                    </span>
                  </div>
                </div>

                {/* Center Focal Grid */}
                <div className="gmodal-workspace-center">
                  <div className="gmodal-hero-card">
                    <div className="gmodal-hero-card-eyebrow mono">INTERACTION SANDBOX · 隔离视口层</div>
                    <h3 className="gmodal-hero-card-title">从触发源自然生长的界面层次</h3>
                    <p className="gmodal-hero-card-copy">
                      气泡浮层锚定至触发按钮坐标缩放展开；居中弹窗维持 <code>center</code> 原点与顶部折射棱线；底部抽屉拖拽时实时联动主画布缩放。
                    </p>

                    <div className="gmodal-hero-actions">
                      <button type="button" className="gmodal-primary-btn" onClick={openDrawer}>
                        <span>拉起弹性底抽屉</span>
                      </button>

                      <button
                        type="button"
                        className={`gmodal-secondary-btn ${
                          isPopoverOpen && popoverAnchor === 'center' ? 'active' : ''
                        }`}
                        onClick={() => openPopover('center')}
                      >
                        <span>中心气泡 · top center</span>
                      </button>

                      <button type="button" className="gmodal-secondary-btn" onClick={openModal}>
                        <span>确认弹窗</span>
                      </button>
                    </div>
                  </div>

                  {/* Mini Property Readout Cards */}
                  <div className="gmodal-mini-cards">
                    <button type="button" className="gmodal-mini-card" onClick={openInspector}>
                      <div className="gmodal-mini-card-head">
                        <span className="gmodal-mini-label">材质透明度 · Opacity</span>
                        <span className="gmodal-mini-val mono">{inspector.surfaceOpacity}%</span>
                      </div>
                      <div className="gmodal-mini-bar">
                        <span style={{ transform: `scaleX(${inspector.surfaceOpacity / 100})` }} />
                      </div>
                      <span className="gmodal-mini-hint">点击滑出右侧属性检查器调整</span>
                    </button>

                    <button type="button" className="gmodal-mini-card" onClick={openDrawer}>
                      <div className="gmodal-mini-card-head">
                        <span className="gmodal-mini-label">当前抽屉配置 · Curve</span>
                        <span className="gmodal-mini-val mono">
                          {DRAWER_PRESETS.find((p) => p.id === selectedPreset)?.tag}
                        </span>
                      </div>
                      <div className="gmodal-mini-preset">
                        {DRAWER_PRESETS.find((p) => p.id === selectedPreset)?.name}
                      </div>
                      <span className="gmodal-mini-hint">点击唤起 Vaul 抽屉切换预设</span>
                    </button>
                  </div>
                </div>

                {/* Bottom Row with Bottom-Right Popover Anchor + Feedback Strip */}
                <div className="gmodal-workspace-bottom">
                  <div className="gmodal-feedback-pill">
                    <span className="gmodal-feedback-dot" />
                    <span>{feedbackBanner}</span>
                  </div>

                  <div className="gmodal-anchor-slot">
                    <button
                      type="button"
                      className={`gmodal-trigger-chip ${
                        isPopoverOpen && popoverAnchor === 'bottom-right' ? 'active' : ''
                      }`}
                      onClick={() => openPopover('bottom-right')}
                    >
                      <span>{POPOVER_SPECS['bottom-right'].triggerLabel}</span>
                      <span className="gmodal-origin-code mono">bottom right</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Scrim Layer for Drawer / Modal / Inspector */}
            <div
              ref={scrimRef}
              className={`gmodal-scrim ${
                isDrawerOpen || isModalOpen || isInspectorOpen ? 'is-visible' : ''
              } ${isInspectorOpen ? 'is-subtle' : ''}`}
              onClick={() => closeOverlay('点击遮罩层已收起浮层')}
              aria-hidden="true"
            />

            {/* Click-outside scrim for Popover (transparent) */}
            {isPopoverOpen && (
              <div
                className="gmodal-popover-catcher"
                onClick={() => closeOverlay('点击画布空白处关闭气泡')}
                aria-hidden="true"
              />
            )}

            {/* 1. Trigger-Origin Popover Layer */}
            <div
              className={`gmodal-popover gmodal-popover--${popoverAnchor} ${isPopoverOpen ? 'is-open' : ''}`}
              style={{
                ...glassOpacityStyle,
                transformOrigin: currentPopover.originCss,
              }}
              role="dialog"
              aria-label={currentPopover.title}
              aria-hidden={!isPopoverOpen}
            >
              <div className="gmodal-specular-rim" aria-hidden="true" />
              <div className="gmodal-popover-head">
                <span className="gmodal-popover-title">{currentPopover.title}</span>
                <span className="gmodal-origin-badge mono">origin: {currentPopover.originCss}</span>
              </div>
              <div className="gmodal-popover-list">
                {currentPopover.items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    className={`gmodal-popover-item ${item.accent ? 'is-accent' : ''}`}
                    onClick={() => closeOverlay(`已执行气泡操作：${item.label}`)}
                  >
                    <span>{item.label}</span>
                    <kbd className="mono">{item.shortcut}</kbd>
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Liquid Glass Centered Modal Dialog */}
            <div
              className={`gmodal-dialog-layer ${isModalOpen ? 'is-open' : ''}`}
              role="dialog"
              aria-modal="true"
              aria-label="液态玻璃确认对话框"
              aria-hidden={!isModalOpen}
            >
              <div className="gmodal-dialog-card" style={glassOpacityStyle}>
                <div className="gmodal-specular-rim" aria-hidden="true" />
                <div className="gmodal-dialog-header">
                  <div className="gmodal-dialog-icon">
                    <ShieldAlert size={18} />
                  </div>
                  <button
                    type="button"
                    className="gmodal-close-icon"
                    onClick={() => closeOverlay('已取消对话框操作')}
                    aria-label="关闭弹窗"
                  >
                    <X size={15} />
                  </button>
                </div>

                <h4 className="gmodal-dialog-title">发布动效规范至生产环境？</h4>
                <p className="gmodal-dialog-desc">
                  将同步 4 组自定义贝塞尔曲线与 1px 玻璃高光 Token。居中模态框固定采用{' '}
                  <code>transform-origin: center</code>，从 <code>scale(0.95)</code> 轻盈落位，退出耗时比进入快 70ms。
                </p>

                <div className="gmodal-dialog-meta mono">
                  <span>Enter: 220ms ease-out</span>
                  <span>Exit: 150ms ease-out</span>
                </div>

                <div className="gmodal-dialog-actions">
                  <button
                    type="button"
                    className="gmodal-btn-ghost"
                    onClick={() => closeOverlay('已取消发布 · 保持草稿状态')}
                  >
                    取消 · Cancel
                  </button>
                  <button
                    type="button"
                    className="gmodal-btn-confirm"
                    onClick={() => closeOverlay('已确认发布 · 液态玻璃规范已同步')}
                  >
                    <Check size={14} />
                    <span>确认发布 · Publish</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 3. Vaul-Grade Spring Bottom Sheet */}
            <div
              ref={drawerPanelRef}
              className={`gmodal-drawer ${isDrawerOpen ? 'is-open' : ''} ${
                isDraggingDrawer ? 'is-dragging' : ''
              }`}
              style={glassOpacityStyle}
              role="dialog"
              aria-label="弹性拖拽底部抽屉"
              aria-hidden={!isDrawerOpen}
            >
              <div className="gmodal-specular-rim" aria-hidden="true" />
              {/* Draggable Handle + Header Area */}
              <div
                className="gmodal-drawer-drag-zone"
                onPointerDown={handleDrawerPointerDown}
                onPointerMove={handleDrawerPointerMove}
                onPointerUp={finishDrawerDrag}
                onPointerCancel={finishDrawerDrag}
              >
                <div className="gmodal-drawer-pill" />
                <div className="gmodal-drawer-head">
                  <div>
                    <h4 className="gmodal-drawer-title">弹性底抽屉 · Spring Bottom Sheet</h4>
                    <p className="gmodal-drawer-sub">
                      按住顶部手柄向下拖拽或快速轻甩关闭；向上拖带物理阻尼摩擦
                    </p>
                  </div>
                  <div className="gmodal-drawer-telemetry mono">
                    <span>dy {dragReadout.dy}px</span>
                    <span>v {dragReadout.velocity.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="gmodal-drawer-body">
                <div className="gmodal-preset-list">
                  {DRAWER_PRESETS.map((preset) => {
                    const active = selectedPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        className={`gmodal-preset-row ${active ? 'is-selected' : ''}`}
                        onClick={() => {
                          setSelectedPreset(preset.id);
                          pushFeedback(`已切换抽屉曲线：${preset.name}`);
                        }}
                      >
                        <div className="gmodal-preset-info">
                          <span className="gmodal-preset-name">{preset.name}</span>
                          <span className="gmodal-preset-meta mono">{preset.meta}</span>
                        </div>
                        <span className="gmodal-preset-badge mono">{active ? '已启用' : preset.tag}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="gmodal-drawer-footer">
                  <button
                    type="button"
                    className="gmodal-btn-ghost"
                    onClick={() => closeOverlay('已收起底部抽屉')}
                  >
                    收起抽屉
                  </button>
                  <button
                    type="button"
                    className="gmodal-btn-confirm"
                    onClick={() => closeOverlay(`已应用 ${DRAWER_PRESETS.find((p) => p.id === selectedPreset)?.name}`)}
                  >
                    <Check size={14} />
                    <span>应用预设</span>
                  </button>
                </div>
              </div>
            </div>

            {/* 4. Right Inspector Slide-Over Sheet (Linear / Figma style) */}
            <aside
              className={`gmodal-inspector ${isInspectorOpen ? 'is-open' : ''}`}
              style={glassOpacityStyle}
              aria-label="右侧属性检查器"
              aria-hidden={!isInspectorOpen}
            >
              <div className="gmodal-inspector-head">
                <div>
                  <div className="gmodal-inspector-eyebrow mono">INSPECTOR · 属性面板</div>
                  <h4 className="gmodal-inspector-title">材质与合成层参数</h4>
                </div>
                <button
                  type="button"
                  className="gmodal-close-icon"
                  onClick={() => closeOverlay('已关闭右侧属性检查器')}
                  aria-label="关闭检查器"
                >
                  <X size={15} />
                </button>
              </div>

              <div className="gmodal-inspector-body">
                {/* Interactive Toggle Rows */}
                <label className="gmodal-toggle-row">
                  <div>
                    <span className="gmodal-toggle-title">毛玻璃折射 · Backdrop Blur</span>
                    <span className="gmodal-toggle-desc">20px 饱和滤镜 + 顶部高光棱线</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={inspector.backdropBlur}
                    className={`gmodal-switch ${inspector.backdropBlur ? 'is-on' : ''}`}
                    onClick={() =>
                      setInspector((prev) => ({ ...prev, backdropBlur: !prev.backdropBlur }))
                    }
                  >
                    <span className="gmodal-switch-thumb" />
                  </button>
                </label>

                <label className="gmodal-toggle-row">
                  <div>
                    <span className="gmodal-toggle-title">建筑对齐网格 · Snap Grid</span>
                    <span className="gmodal-toggle-desc">主视口 32px 辅助像素基准线</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={inspector.snapGrid}
                    className={`gmodal-switch ${inspector.snapGrid ? 'is-on' : ''}`}
                    onClick={() => setInspector((prev) => ({ ...prev, snapGrid: !prev.snapGrid }))}
                  >
                    <span className="gmodal-switch-thumb" />
                  </button>
                </label>

                <label className="gmodal-toggle-row">
                  <div>
                    <span className="gmodal-toggle-title">独立 GPU 合成层 · Composite</span>
                    <span className="gmodal-toggle-desc">仅变换 transform / opacity 零重排</span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={inspector.gpuComposite}
                    className={`gmodal-switch ${inspector.gpuComposite ? 'is-on' : ''}`}
                    onClick={() =>
                      setInspector((prev) => ({ ...prev, gpuComposite: !prev.gpuComposite }))
                    }
                  >
                    <span className="gmodal-switch-thumb" />
                  </button>
                </label>

                {/* Opacity Slider */}
                <div className="gmodal-slider-block">
                  <div className="gmodal-slider-head">
                    <span>玻璃基底浓度 · Surface Alpha</span>
                    <span className="mono">{inspector.surfaceOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    min={52}
                    max={96}
                    value={inspector.surfaceOpacity}
                    onChange={(e) =>
                      setInspector((prev) => ({ ...prev, surfaceOpacity: Number(e.target.value) }))
                    }
                    className="gmodal-range"
                  />
                </div>

                {/* Blend Mode Segmented Control */}
                <div className="gmodal-blend-block">
                  <span className="gmodal-blend-label">画布混合模式 · Blend</span>
                  <div className="gmodal-blend-pills">
                    {(['normal', 'screen', 'luminosity'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        className={`gmodal-blend-btn mono ${
                          inspector.blendMode === mode ? 'active' : ''
                        }`}
                        onClick={() => setInspector((prev) => ({ ...prev, blendMode: mode }))}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="gmodal-inspector-foot mono">
                <span>Curve: (0.32, 0.72, 0, 1)</span>
                <span>Zero Scroll Lock</span>
              </div>
            </aside>
          </div>
        </div>
      </div>
    </section>
  );
}
