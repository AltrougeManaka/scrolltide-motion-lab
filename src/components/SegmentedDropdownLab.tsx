import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  Check,
  ChevronDown,
  Compass,
  Copy,
  Download,
  Eye,
  Grid,
  Layers,
  Moon,
  Search,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import './SegmentedDropdownLab.css';

interface SegTab {
  id: string;
  label: string;
  en: string;
  metric: string;
  desc: string;
}

const SEG_TABS: SegTab[] = [
  { id: 'all', label: '全部视图', en: 'Overview', metric: '24 图层', desc: '综合监视合成节点与性能指标' },
  { id: 'timeline', label: '时间轴', en: 'Timeline', metric: '60.0 FPS', desc: '精确编辑贝塞尔缓动与关键帧' },
  { id: 'queue', label: '渲染队列', en: 'Queue', metric: '3 待处理', desc: 'GPU 硬件编解码并行任务调度' },
  { id: 'presets', label: '导出预设', en: 'Presets', metric: 'ProRes', desc: '自定义色彩空间与 Alpha 封装模板' },
];

interface ActionItem {
  id: string;
  label: string;
  kbd: string;
  danger?: boolean;
  icon: 'copy' | 'download' | 'sparkles' | 'eye' | 'trash';
}

const ACTION_ITEMS: ActionItem[] = [
  { id: 'duplicate', label: '复制节点副本', kbd: '⌘D', icon: 'copy' },
  { id: 'export', label: '导出关键帧', kbd: '⌘E', icon: 'download' },
  { id: 'preset', label: '设为默认预设', kbd: '⇧P', icon: 'sparkles' },
  { id: 'visibility', label: '切换图层可见', kbd: '⌘H', icon: 'eye' },
  { id: 'delete', label: '移除当前图层', kbd: '⌫', icon: 'trash', danger: true },
];

interface ComboOption {
  id: string;
  label: string;
  color: string;
}

const COMBO_OPTIONS: ComboOption[] = [
  { id: 'glass', label: '液态玻璃', color: '#38bdf8' },
  { id: 'spring', label: '弹簧物理', color: '#10b981' },
  { id: 'mask', label: '光学遮罩', color: '#f59e0b' },
  { id: 'type', label: '动态排版', color: '#ff5b37' },
  { id: 'micro', label: '微交互', color: '#22d3ee' },
  { id: 'shader', label: '着色器', color: '#fb7185' },
  { id: 'particles', label: '粒子系统', color: '#a3e635' },
];

interface ExportPreset {
  id: string;
  cta: string;
  name: string;
  sub: string;
  icon: 'layers' | 'zap' | 'sparkles' | 'grid';
}

const EXPORT_PRESETS: ExportPreset[] = [
  { id: 'prores', cta: '导出 4K ProRes', name: '4K ProRes 4444', sub: '12-bit · 无损母带', icon: 'layers' },
  { id: 'h265', cta: '导出 1080p H.265', name: '1080p H.265', sub: '高压缩比 · 网页交付', icon: 'zap' },
  { id: 'webm', cta: '导出透明 WebM', name: '透明通道 WebM', sub: 'Alpha · 动效贴片', icon: 'sparkles' },
  { id: 'png', cta: '导出 PNG 序列帧', name: 'PNG 序列帧', sub: '60fps · 逐帧归档', icon: 'grid' },
];

interface MorphTool {
  id: string;
  label: string;
  kbd: string;
  icon: 'compass' | 'layers' | 'wand' | 'sliders' | 'eye';
}

const MORPH_TOOLS: MorphTool[] = [
  { id: 'select', label: '自由选择', kbd: 'V', icon: 'compass' },
  { id: 'layers', label: '图层堆栈', kbd: 'L', icon: 'layers' },
  { id: 'magic', label: '智能魔棒', kbd: 'W', icon: 'wand' },
  { id: 'tune', label: '光学参数', kbd: 'T', icon: 'sliders' },
  { id: 'preview', label: '实时预览', kbd: 'P', icon: 'eye' },
];

interface StatusOption {
  id: string;
  label: string;
  en: string;
  color: string;
  pulse?: boolean;
  keyNum: string;
}

const STATUS_OPTIONS: StatusOption[] = [
  { id: 'progress', label: '制作中', en: 'In Progress', color: '#f59e0b', pulse: true, keyNum: '1' },
  { id: 'review', label: '待审核', en: 'In Review', color: '#38bdf8', keyNum: '2' },
  { id: 'final', label: '已定稿', en: 'Finalized', color: '#10b981', keyNum: '3' },
  { id: 'archived', label: '已归档', en: 'Archived', color: '#8b93a5', keyNum: '4' },
];

function renderActionIcon(icon: ActionItem['icon']) {
  switch (icon) {
    case 'copy':
      return <Copy size={14} className="sgdd-menu-item-icon" />;
    case 'download':
      return <Download size={14} className="sgdd-menu-item-icon" />;
    case 'sparkles':
      return <Sparkles size={14} className="sgdd-menu-item-icon" />;
    case 'eye':
      return <Eye size={14} className="sgdd-menu-item-icon" />;
    case 'trash':
      return <Trash2 size={14} className="sgdd-menu-item-icon" />;
  }
}

function renderPresetIcon(icon: ExportPreset['icon'], size = 14) {
  switch (icon) {
    case 'layers':
      return <Layers size={size} />;
    case 'zap':
      return <Zap size={size} />;
    case 'sparkles':
      return <Sparkles size={size} />;
    case 'grid':
      return <Grid size={size} />;
  }
}

function renderToolIcon(icon: MorphTool['icon']) {
  switch (icon) {
    case 'compass':
      return <Compass size={15} />;
    case 'layers':
      return <Layers size={15} />;
    case 'wand':
      return <Wand2 size={15} />;
    case 'sliders':
      return <Sliders size={15} />;
    case 'eye':
      return <Eye size={15} />;
  }
}

export function SegmentedDropdownLab() {
  const sectionRef = useRef<HTMLElement>(null);
  const [surface, setSurface] = useState<'dark' | 'light'>('dark');
  const [lastEvent, setLastEvent] = useState<string>('就绪 · 尝试点击任意控件');

  // 1. Liquid Glass Segmented Control
  const [activeSeg, setActiveSeg] = useState<string>('all');
  const [segPressed, setSegPressed] = useState<boolean>(false);
  const segTrackRef = useRef<HTMLDivElement>(null);
  const segBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [segRect, setSegRect] = useState<{ left: number; width: number; ready: boolean }>({
    left: 4,
    width: 72,
    ready: false,
  });

  useLayoutEffect(() => {
    const measure = () => {
      const btn = segBtnRefs.current[activeSeg];
      if (!btn) return;
      setSegRect((prev) => ({
        left: btn.offsetLeft,
        width: btn.offsetWidth,
        ready: prev.ready || btn.offsetWidth > 0,
      }));
    };
    measure();
    const track = segTrackRef.current;
    if (!track || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(track);
    return () => ro.disconnect();
  }, [activeSeg]);

  const handleSegKeyDown = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % SEG_TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + SEG_TABS.length) % SEG_TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = SEG_TABS.length - 1;
    if (nextIdx !== null) {
      e.preventDefault();
      const target = SEG_TABS[nextIdx];
      setActiveSeg(target.id);
      setLastEvent(`分段视图 → ${target.label}`);
      segBtnRefs.current[target.id]?.focus();
    }
  };

  // 2. Gliding-Highlight Action Dropdown
  const [actionOpen, setActionOpen] = useState<boolean>(false);
  const [hoveredActionIdx, setHoveredActionIdx] = useState<number | null>(null);
  const [glideBox, setGlideBox] = useState<{ top: number; height: number; visible: boolean; danger: boolean }>({
    top: 0,
    height: 32,
    visible: false,
    danger: false,
  });
  const [actionFeedback, setActionFeedback] = useState<string>('点击触发器体验悬停光带');
  const [actionFlash, setActionFlash] = useState<boolean>(false);
  const actionAnchorRef = useRef<HTMLDivElement>(null);
  const actionItemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const flashTimerRef = useRef<number | null>(null);

  const moveGlideTo = (idx: number | null) => {
    setHoveredActionIdx(idx);
    if (idx === null) {
      setGlideBox((prev) => ({ ...prev, visible: false }));
      return;
    }
    const el = actionItemRefs.current[idx];
    const item = ACTION_ITEMS[idx];
    if (!el || !item) return;
    setGlideBox({
      top: el.offsetTop,
      height: el.offsetHeight,
      visible: true,
      danger: Boolean(item.danger),
    });
  };

  const triggerAction = (item: ActionItem) => {
    setActionOpen(false);
    setGlideBox((prev) => ({ ...prev, visible: false }));
    setActionFeedback(`已执行：${item.label} ${item.kbd}`);
    setLastEvent(`菜单动作 → ${item.label}`);
    setActionFlash(true);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setActionFlash(false), 1400);
  };

  // 3. Searchable Multi-Select Combobox
  const [comboOpen, setComboOpen] = useState<boolean>(false);
  const [comboQuery, setComboQuery] = useState<string>('');
  const [selectedTags, setSelectedTags] = useState<string[]>(['glass', 'micro']);
  const [comboHighlight, setComboHighlight] = useState<number>(0);
  const comboRef = useRef<HTMLDivElement>(null);
  const comboInputRef = useRef<HTMLInputElement>(null);

  const filteredCombo = useMemo(() => {
    const q = comboQuery.trim().toLowerCase();
    if (!q) return COMBO_OPTIONS;
    return COMBO_OPTIONS.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.id.toLowerCase().includes(q),
    );
  }, [comboQuery]);

  const toggleTag = (id: string) => {
    const opt = COMBO_OPTIONS.find((o) => o.id === id);
    setSelectedTags((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((item) => item !== id) : [...prev, id];
      if (opt) setLastEvent(`${exists ? '移除标签' : '添加标签'} → ${opt.label}`);
      return next;
    });
  };

  const handleComboKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!comboOpen) setComboOpen(true);
      else if (filteredCombo.length > 0) {
        setComboHighlight((prev) => (prev + 1) % filteredCombo.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredCombo.length > 0) {
        setComboHighlight((prev) => (prev - 1 + filteredCombo.length) % filteredCombo.length);
      }
    } else if (e.key === 'Enter' && comboOpen && filteredCombo.length > 0) {
      e.preventDefault();
      const target = filteredCombo[Math.min(comboHighlight, filteredCombo.length - 1)];
      if (target) toggleTag(target.id);
    } else if (e.key === 'Backspace' && comboQuery === '' && selectedTags.length > 0) {
      const lastId = selectedTags[selectedTags.length - 1];
      toggleTag(lastId);
    } else if (e.key === 'Escape') {
      setComboOpen(false);
    }
  };

  // 4. Split Action Button Group
  const [splitOpen, setSplitOpen] = useState<boolean>(false);
  const [activePreset, setActivePreset] = useState<ExportPreset>(EXPORT_PRESETS[0]);
  const [isSwappingPreset, setIsSwappingPreset] = useState<boolean>(false);
  const [exportState, setExportState] = useState<'idle' | 'running' | 'done'>('idle');
  const splitRef = useRef<HTMLDivElement>(null);
  const swapTimerRef = useRef<number | null>(null);
  const exportTimersRef = useRef<number[]>([]);

  const selectPreset = (preset: ExportPreset) => {
    setSplitOpen(false);
    if (preset.id === activePreset.id) return;
    setIsSwappingPreset(true);
    setLastEvent(`导出预设 → ${preset.name}`);
    if (swapTimerRef.current !== null) window.clearTimeout(swapTimerRef.current);
    swapTimerRef.current = window.setTimeout(() => {
      setActivePreset(preset);
      setIsSwappingPreset(false);
    }, 110);
  };

  const runSplitExport = () => {
    if (exportState === 'running') return;
    exportTimersRef.current.forEach((t) => window.clearTimeout(t));
    exportTimersRef.current = [];
    setExportState('running');
    setLastEvent(`开始导出 → ${activePreset.name}`);
    const t1 = window.setTimeout(() => {
      setExportState('done');
      setLastEvent(`已加入队列 → ${activePreset.name}`);
    }, 780);
    const t2 = window.setTimeout(() => {
      setExportState('idle');
    }, 2200);
    exportTimersRef.current = [t1, t2];
  };

  // 5. Morphing Icon-Label Toolbar
  const [activeTool, setActiveTool] = useState<string>('magic');

  // 6. Status & Priority Pill Popover
  const [statusOpen, setStatusOpen] = useState<boolean>(false);
  const [activeStatus, setActiveStatus] = useState<StatusOption>(STATUS_OPTIONS[0]);
  const [statusHighlight, setStatusHighlight] = useState<number>(0);
  const statusRef = useRef<HTMLDivElement>(null);

  // Global outside-click & Escape dismissal for all 4 popovers
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (actionAnchorRef.current && !actionAnchorRef.current.contains(target)) {
        setActionOpen(false);
      }
      if (comboRef.current && !comboRef.current.contains(target)) {
        setComboOpen(false);
      }
      if (splitRef.current && !splitRef.current.contains(target)) {
        setSplitOpen(false);
      }
      if (statusRef.current && !statusRef.current.contains(target)) {
        setStatusOpen(false);
      }
    };

    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActionOpen(false);
        setComboOpen(false);
        setSplitOpen(false);
        setStatusOpen(false);
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      if (swapTimerRef.current !== null) window.clearTimeout(swapTimerRef.current);
      exportTimersRef.current.forEach((t) => window.clearTimeout(t));
    };
  }, []);

  const currentSegObj = SEG_TABS.find((t) => t.id === activeSeg) ?? SEG_TABS[0];
  const currentToolObj = MORPH_TOOLS.find((t) => t.id === activeTool) ?? MORPH_TOOLS[0];

  return (
    <section ref={sectionRef} id="dropdownlab" className="section-block sgdd-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              前端 UI 设计 · SEGMENTED CONTROLS &amp; DROPDOWNS
            </div>
            <h2 className="specimen-title">
              丝滑按钮组、分段切换与高级下拉框{' '}
              <span className="serif-italic">Segmented &amp; Dropdowns</span>
            </h2>
          </div>
          <p className="specimen-desc">
            致敬 Apple Liquid Glass 与 Linear 的交互细节：不等宽光学滑块、共享悬停光带菜单、可检索多选标签与分离式主动作按钮组。
          </p>
        </div>

        {/* Top Utility & Surface Theme Toggle */}
        <div className="sgdd-toolbar">
          <div className="sgdd-telemetry">
            <span className="sgdd-telemetry-dot" />
            <span>交互遥测</span>
            <span className="sgdd-telemetry-val">{lastEvent}</span>
          </div>

          <div
            className="sgdd-theme-switch"
            data-surface={surface}
            role="group"
            aria-label="切换展示表面主题"
          >
            <div className="sgdd-theme-thumb" aria-hidden="true" />
            <button
              type="button"
              className="sgdd-theme-btn"
              data-active={surface === 'dark'}
              onClick={() => {
                setSurface('dark');
                setLastEvent('切换表面 → 曜石深色');
              }}
            >
              <Moon size={13} />
              曜石深色
            </button>
            <button
              type="button"
              className="sgdd-theme-btn"
              data-active={surface === 'light'}
              onClick={() => {
                setSurface('light');
                setLastEvent('切换表面 → 冷瓷浅色');
              }}
            >
              <Sun size={13} />
              冷瓷浅色
            </button>
          </div>
        </div>

        <div className="sgdd-stage" data-surface={surface}>
          <div className="sgdd-grid">
            {/* 01: Liquid Glass Segmented Control */}
            <article className="sgdd-card">
              <header className="sgdd-card-head">
                <div>
                  <div className="sgdd-card-num">01 / LIQUID GLASS</div>
                  <h3 className="sgdd-card-title">液态玻璃自适应分段器</h3>
                  <p className="sgdd-card-sub">实时测算不等宽标签偏移与高光边缘</p>
                </div>
                <span className="sgdd-card-tag">OFFSET</span>
              </header>

              <div className="sgdd-card-body">
                <div className="sgdd-seg-shell">
                  <div
                    ref={segTrackRef}
                    className="sgdd-seg-track"
                    role="tablist"
                    aria-label="视图切换"
                  >
                    <div
                      className="sgdd-seg-indicator"
                      data-ready={segRect.ready}
                      data-pressed={segPressed}
                      style={{
                        width: `${segRect.width}px`,
                        transform: `translateX(${segRect.left}px)`,
                      }}
                      aria-hidden="true"
                    />
                    {SEG_TABS.map((tab, idx) => (
                      <button
                        key={tab.id}
                        ref={(el) => {
                          segBtnRefs.current[tab.id] = el;
                        }}
                        type="button"
                        role="tab"
                        aria-selected={activeSeg === tab.id}
                        tabIndex={activeSeg === tab.id ? 0 : -1}
                        className="sgdd-seg-tab"
                        onPointerDown={() => setSegPressed(true)}
                        onPointerUp={() => setSegPressed(false)}
                        onPointerLeave={() => setSegPressed(false)}
                        onClick={() => {
                          setActiveSeg(tab.id);
                          setLastEvent(`分段视图 → ${tab.label}`);
                        }}
                        onKeyDown={(e) => handleSegKeyDown(e, idx)}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="sgdd-seg-meta">
                  <span>{currentSegObj.desc}</span>
                  <span className="sgdd-seg-meta-val">{currentSegObj.metric}</span>
                </div>
              </div>

              <footer className="sgdd-card-foot">
                <span>支持方向键 ← → 切换</span>
                <span className="mono">{Math.round(segRect.width)}px</span>
              </footer>
            </article>

            {/* 02: Gliding-Highlight Action Dropdown */}
            <article className="sgdd-card" data-elevated={actionOpen}>
              <header className="sgdd-card-head">
                <div>
                  <div className="sgdd-card-num">02 / LINEAR POPOVER</div>
                  <h3 className="sgdd-card-title">悬停光带滑行下拉菜单</h3>
                  <p className="sgdd-card-sub">单一共享背景随指针丝滑纵移</p>
                </div>
                <span className="sgdd-card-tag">ORIGIN TL</span>
              </header>

              <div className="sgdd-card-body">
                <div ref={actionAnchorRef} className="sgdd-dd-anchor">
                  <button
                    type="button"
                    className="sgdd-trigger"
                    aria-expanded={actionOpen}
                    aria-haspopup="menu"
                    onClick={() => {
                      const next = !actionOpen;
                      setActionOpen(next);
                      if (!next) moveGlideTo(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        if (!actionOpen) {
                          setActionOpen(true);
                          window.requestAnimationFrame(() => moveGlideTo(0));
                        } else {
                          const next = hoveredActionIdx === null ? 0 : (hoveredActionIdx + 1) % ACTION_ITEMS.length;
                          moveGlideTo(next);
                        }
                      } else if (e.key === 'ArrowUp' && actionOpen) {
                        e.preventDefault();
                        const next =
                          hoveredActionIdx === null
                            ? ACTION_ITEMS.length - 1
                            : (hoveredActionIdx - 1 + ACTION_ITEMS.length) % ACTION_ITEMS.length;
                        moveGlideTo(next);
                      } else if (e.key === 'Enter' && actionOpen && hoveredActionIdx !== null) {
                        e.preventDefault();
                        const chosen = ACTION_ITEMS[hoveredActionIdx];
                        if (chosen) triggerAction(chosen);
                      }
                    }}
                  >
                    <span>节点操作菜单</span>
                    <ChevronDown
                      size={14}
                      className="sgdd-chevron"
                      data-open={actionOpen}
                    />
                  </button>

                  <div
                    className="sgdd-popover sgdd-popover-tl sgdd-glide-menu"
                    data-open={actionOpen}
                    role="menu"
                    aria-label="节点操作"
                  >
                    <div
                      className="sgdd-glide-list"
                      onMouseLeave={() => moveGlideTo(null)}
                    >
                      <div
                        className="sgdd-glide-bg"
                        data-visible={glideBox.visible}
                        data-danger={glideBox.danger}
                        style={{
                          transform: `translateY(${glideBox.top}px)`,
                          height: `${glideBox.height}px`,
                        }}
                        aria-hidden="true"
                      />
                      {ACTION_ITEMS.map((item, idx) => (
                        <div key={item.id}>
                          {item.danger && <div className="sgdd-menu-sep" role="separator" />}
                          <button
                            ref={(el) => {
                              actionItemRefs.current[idx] = el;
                            }}
                            type="button"
                            role="menuitem"
                            className="sgdd-menu-item"
                            data-danger={Boolean(item.danger)}
                            data-active={hoveredActionIdx === idx}
                            onMouseEnter={() => moveGlideTo(idx)}
                            onFocus={() => moveGlideTo(idx)}
                            onClick={() => triggerAction(item)}
                          >
                            <span className="sgdd-menu-item-left">
                              {renderActionIcon(item.icon)}
                              <span>{item.label}</span>
                            </span>
                            <kbd className="sgdd-kbd">{item.kbd}</kbd>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="sgdd-toast-pill" data-flash={actionFlash}>
                  <Sparkles size={12} />
                  <span>{actionFeedback}</span>
                </div>
              </div>

              <footer className="sgdd-card-foot">
                <span>展开 190ms · 收起 120ms</span>
                <span className="mono">scale 0.96→1</span>
              </footer>
            </article>

            {/* 03: Searchable Multi-Select Combobox */}
            <article className="sgdd-card" data-elevated={comboOpen}>
              <header className="sgdd-card-head">
                <div>
                  <div className="sgdd-card-num">03 / COMBOBOX</div>
                  <h3 className="sgdd-card-title">可搜索多选标签下拉框</h3>
                  <p className="sgdd-card-sub">实时检索过滤、胶囊入场与键盘导航</p>
                </div>
                <span className="sgdd-card-tag">{selectedTags.length} 已选</span>
              </header>

              <div className="sgdd-card-body">
                <div ref={comboRef} className="sgdd-combo-wrap">
                  <div
                    className="sgdd-combo-box"
                    data-focused={comboOpen}
                    onClick={() => {
                      setComboOpen(true);
                      comboInputRef.current?.focus();
                    }}
                  >
                    {selectedTags.map((id) => {
                      const opt = COMBO_OPTIONS.find((o) => o.id === id);
                      if (!opt) return null;
                      return (
                        <span key={opt.id} className="sgdd-chip">
                          <span
                            className="sgdd-chip-dot"
                            style={{ backgroundColor: opt.color }}
                          />
                          <span>{opt.label}</span>
                          <button
                            type="button"
                            className="sgdd-chip-x"
                            aria-label={`移除 ${opt.label}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleTag(opt.id);
                            }}
                          >
                            <X size={11} />
                          </button>
                        </span>
                      );
                    })}

                    <input
                      ref={comboInputRef}
                      type="text"
                      className="sgdd-combo-input"
                      value={comboQuery}
                      placeholder={selectedTags.length === 0 ? '搜索技术特性…' : '筛选…'}
                      aria-label="筛选特性标签"
                      onFocus={() => setComboOpen(true)}
                      onChange={(e) => {
                        setComboQuery(e.target.value);
                        setComboHighlight(0);
                        setComboOpen(true);
                      }}
                      onKeyDown={handleComboKeyDown}
                    />

                    <div className="sgdd-combo-actions">
                      {selectedTags.length > 0 && (
                        <button
                          type="button"
                          className="sgdd-clear-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTags([]);
                            setComboQuery('');
                            setLastEvent('多选标签 → 已清空全部');
                          }}
                        >
                          清空
                        </button>
                      )}
                      <Search size={13} className="sgdd-menu-item-icon" />
                    </div>
                  </div>

                  <div
                    className="sgdd-popover sgdd-popover-tc"
                    data-open={comboOpen}
                    role="listbox"
                    aria-multiselectable="true"
                  >
                    <div className="sgdd-combo-list">
                      {filteredCombo.length === 0 ? (
                        <div className="sgdd-combo-empty">未找到匹配「{comboQuery}」的标签</div>
                      ) : (
                        filteredCombo.map((opt, idx) => {
                          const checked = selectedTags.includes(opt.id);
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              role="option"
                              aria-selected={checked}
                              className="sgdd-combo-opt"
                              data-highlighted={comboHighlight === idx}
                              onMouseEnter={() => setComboHighlight(idx)}
                              onClick={() => toggleTag(opt.id)}
                            >
                              <span className="sgdd-combo-opt-left">
                                <span
                                  className="sgdd-chip-dot"
                                  style={{ backgroundColor: opt.color }}
                                />
                                <span>{opt.label}</span>
                              </span>
                              <span className="sgdd-combo-check" data-checked={checked}>
                                {checked && <Check size={11} strokeWidth={2.8} />}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <footer className="sgdd-card-foot">
                <span>支持 ↑↓ / Enter / Backspace</span>
                <span className="mono">{COMBO_OPTIONS.length} 项</span>
              </footer>
            </article>

            {/* 04: Split Action Button Group */}
            <article className="sgdd-card" data-elevated={splitOpen}>
              <header className="sgdd-card-head">
                <div>
                  <div className="sgdd-card-num">04 / SPLIT CTA</div>
                  <h3 className="sgdd-card-title">分离式主动作下拉按钮组</h3>
                  <p className="sgdd-card-sub">切换预设平滑替换主按钮文案与图标</p>
                </div>
                <span className="sgdd-card-tag">ORIGIN TR</span>
              </header>

              <div className="sgdd-card-body">
                <div ref={splitRef} className="sgdd-split-anchor">
                  <div className="sgdd-split-group">
                    <button
                      type="button"
                      className="sgdd-split-main"
                      onClick={runSplitExport}
                    >
                      <span
                        className="sgdd-split-label"
                        data-swapping={isSwappingPreset}
                      >
                        {exportState === 'done' ? (
                          <Check size={14} strokeWidth={2.5} />
                        ) : (
                          renderPresetIcon(activePreset.icon, 14)
                        )}
                        <span>
                          {exportState === 'running'
                            ? '正在写入队列…'
                            : exportState === 'done'
                              ? '已加入渲染队列'
                              : activePreset.cta}
                        </span>
                      </span>
                    </button>

                    <span className="sgdd-split-div" aria-hidden="true" />

                    <button
                      type="button"
                      className="sgdd-split-caret"
                      aria-label="选择导出格式"
                      aria-expanded={splitOpen}
                      aria-haspopup="menu"
                      onClick={() => setSplitOpen((prev) => !prev)}
                    >
                      <ChevronDown
                        size={14}
                        className="sgdd-chevron"
                        data-open={splitOpen}
                      />
                    </button>
                  </div>

                  <div
                    className="sgdd-popover sgdd-popover-tr sgdd-split-menu"
                    data-open={splitOpen}
                    role="menu"
                  >
                    {EXPORT_PRESETS.map((preset) => {
                      const selected = preset.id === activePreset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={selected}
                          className="sgdd-preset-row"
                          data-selected={selected}
                          onClick={() => selectPreset(preset)}
                        >
                          <span className="sgdd-preset-info">
                            <span className="sgdd-preset-icon">
                              {renderPresetIcon(preset.icon, 13)}
                            </span>
                            <span>
                              <span className="sgdd-preset-name">{preset.name}</span>
                              <br />
                              <span className="sgdd-preset-sub">{preset.sub}</span>
                            </span>
                          </span>
                          {selected && <Check size={14} color="var(--accent-emerald)" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="sgdd-split-status">
                  <span>当前规格：{activePreset.sub}</span>
                </div>
              </div>

              <footer className="sgdd-card-foot">
                <span>微模糊跨态切换 · 点击执行</span>
                <span className="mono">{activePreset.id.toUpperCase()}</span>
              </footer>
            </article>

            {/* 05: Morphing Icon-Label Toolbar */}
            <article className="sgdd-card">
              <header className="sgdd-card-head">
                <div>
                  <div className="sgdd-card-num">05 / MORPH TOOLBAR</div>
                  <h3 className="sgdd-card-title">自适应展开图标按钮组</h3>
                  <p className="sgdd-card-sub">激活项流式展开标签，其余收拢为居中图标</p>
                </div>
                <span className="sgdd-card-tag">GRID 0FR→1FR</span>
              </header>

              <div className="sgdd-card-body">
                <div className="sgdd-morph-bar" role="toolbar" aria-label="画布工具栏">
                  {MORPH_TOOLS.map((tool) => {
                    const isActive = tool.id === activeTool;
                    return (
                      <button
                        key={tool.id}
                        type="button"
                        className="sgdd-morph-btn"
                        data-active={isActive}
                        aria-pressed={isActive}
                        aria-label={tool.label}
                        title={`${tool.label} (${tool.kbd})`}
                        onClick={() => {
                          setActiveTool(tool.id);
                          setLastEvent(`工具切换 → ${tool.label}`);
                        }}
                      >
                        {renderToolIcon(tool.icon)}
                        <span className="sgdd-morph-label-wrap" aria-hidden={!isActive}>
                          <span className="sgdd-morph-label">{tool.label}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="sgdd-tool-readout">
                  <span>当前工具：{currentToolObj.label}</span>
                  <kbd className="sgdd-kbd">{currentToolObj.kbd}</kbd>
                </div>
              </div>

              <footer className="sgdd-card-foot">
                <span>零宽度抖动 · 无 JS 测量展开</span>
                <span className="mono">230ms</span>
              </footer>
            </article>

            {/* 06: Status & Priority Pill Popover */}
            <article className="sgdd-card" data-elevated={statusOpen}>
              <header className="sgdd-card-head">
                <div>
                  <div className="sgdd-card-num">06 / STATUS PILL</div>
                  <h3 className="sgdd-card-title">状态标签快捷选择器</h3>
                  <p className="sgdd-card-sub">脉冲状态圆点与锚定式快速状态流转</p>
                </div>
                <span className="sgdd-card-tag">LINEAR</span>
              </header>

              <div className="sgdd-card-body">
                <div className="sgdd-issue-card">
                  <div className="sgdd-issue-top">
                    <span className="sgdd-issue-id">SPEC-93 · UI CRAFT</span>
                    <span className="sgdd-issue-id">{activeStatus.en}</span>
                  </div>
                  <div className="sgdd-issue-title">液态玻璃光学折射与高光边调校</div>

                  <div ref={statusRef} className="sgdd-status-anchor">
                    <button
                      type="button"
                      className="sgdd-status-pill"
                      aria-expanded={statusOpen}
                      aria-haspopup="listbox"
                      onClick={() => {
                        const next = !statusOpen;
                        setStatusOpen(next);
                        if (next) {
                          const idx = STATUS_OPTIONS.findIndex((s) => s.id === activeStatus.id);
                          setStatusHighlight(idx >= 0 ? idx : 0);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') {
                          e.preventDefault();
                          setStatusOpen(true);
                          setStatusHighlight((prev) => (prev + 1) % STATUS_OPTIONS.length);
                        } else if (e.key === 'ArrowUp' && statusOpen) {
                          e.preventDefault();
                          setStatusHighlight(
                            (prev) => (prev - 1 + STATUS_OPTIONS.length) % STATUS_OPTIONS.length,
                          );
                        } else if (e.key === 'Enter' && statusOpen) {
                          e.preventDefault();
                          const opt = STATUS_OPTIONS[statusHighlight];
                          if (opt) {
                            setActiveStatus(opt);
                            setStatusOpen(false);
                            setLastEvent(`状态流转 → ${opt.label}`);
                          }
                        }
                      }}
                    >
                      <span className="sgdd-pulse-wrap" aria-hidden="true">
                        {activeStatus.pulse && (
                          <span
                            className="sgdd-pulse-ring"
                            style={{ backgroundColor: activeStatus.color }}
                          />
                        )}
                        <span
                          className="sgdd-pulse-core"
                          style={{ backgroundColor: activeStatus.color }}
                        />
                      </span>
                      <span>{activeStatus.label}</span>
                      <ChevronDown
                        size={13}
                        className="sgdd-chevron"
                        data-open={statusOpen}
                      />
                    </button>

                    <div
                      className="sgdd-popover sgdd-popover-tl sgdd-status-menu"
                      data-open={statusOpen}
                      role="listbox"
                      aria-label="选择任务状态"
                    >
                      {STATUS_OPTIONS.map((opt, idx) => {
                        const isSelected = opt.id === activeStatus.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            className="sgdd-status-opt"
                            data-highlighted={statusHighlight === idx}
                            onMouseEnter={() => setStatusHighlight(idx)}
                            onClick={() => {
                              setActiveStatus(opt);
                              setStatusOpen(false);
                              setLastEvent(`状态流转 → ${opt.label}`);
                            }}
                          >
                            <span className="sgdd-status-opt-left">
                              <span
                                className="sgdd-pulse-core"
                                style={{ backgroundColor: opt.color }}
                              />
                              <span>{opt.label}</span>
                            </span>
                            <span className="sgdd-status-opt-left">
                              {isSelected && <Check size={13} color={opt.color} />}
                              <kbd className="sgdd-kbd">{opt.keyNum}</kbd>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <footer className="sgdd-card-foot">
                <span>支持 ↑↓ / Enter 快捷切换</span>
                <span className="mono">{activeStatus.label}</span>
              </footer>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
