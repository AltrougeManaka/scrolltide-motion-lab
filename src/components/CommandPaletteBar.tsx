import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
  Command,
  CornerDownLeft,
  Cpu,
  Download,
  Filter,
  Layers,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Sun,
  Terminal,
  X,
  Zap,
} from 'lucide-react';
import './CommandPaletteBar.css';

type PageId = 'root' | 'theme' | 'export' | 'workspace';
type AccentTheme = 'vermilion' | 'amber' | 'cyan' | 'emerald';

interface CommandItem {
  id: string;
  group: string;
  title: string;
  subtitle: string;
  shortcut?: string[];
  tag?: string;
  icon: 'palette' | 'download' | 'sliders' | 'zap' | 'terminal' | 'layers' | 'sun' | 'cpu' | 'sparkles';
  childPage?: PageId;
  accentValue?: AccentTheme;
  exportPreset?: string;
}

const COMMAND_PAGES: Record<PageId, { title: string; placeholder: string; items: CommandItem[] }> = {
  root: {
    title: '根指令',
    placeholder: '输入指令关键词，或使用 ↑↓ 导航、Enter 进入子页面…',
    items: [
      {
        id: 'open-theme',
        group: '多级子页面',
        title: '切换外观主题',
        subtitle: '调整指令面板强调色与高光色调',
        icon: 'palette',
        childPage: 'theme',
        tag: '4 方案',
      },
      {
        id: 'open-export',
        group: '多级子页面',
        title: '导出渲染预设',
        subtitle: '选择视频编码、透明通道或矢量序列格式',
        icon: 'download',
        childPage: 'export',
        tag: '4 格式',
      },
      {
        id: 'open-workspace',
        group: '多级子页面',
        title: '性能与渲染管线',
        subtitle: '切换 GPU 合成策略与帧率锁定模式',
        icon: 'cpu',
        childPage: 'workspace',
        tag: '3 模式',
      },
      {
        id: 'run-inspect',
        group: '快捷操作',
        title: '开启帧耗时遥测浮层',
        subtitle: '实时监测主线程掉帧与重排次数',
        icon: 'zap',
        shortcut: ['⇧', 'P'],
      },
      {
        id: 'run-grid',
        group: '快捷操作',
        title: '对齐 8pt 基准设计网格',
        subtitle: '在舞台上叠加建筑级基线标尺',
        icon: 'layers',
        shortcut: ['⌘', 'G'],
      },
      {
        id: 'run-cli',
        group: '快捷操作',
        title: '复制组件 Design Token JSON',
        subtitle: '将当前色板与贝塞尔缓动写入剪贴板',
        icon: 'terminal',
        shortcut: ['⌘', 'C'],
      },
    ],
  },
  theme: {
    title: '外观主题',
    placeholder: '搜索强调色方案，按 Backspace 返回上一级…',
    items: [
      {
        id: 'theme-vermilion',
        group: '强调色系统',
        title: '朱红曜石 · Vermilion Obsidian',
        subtitle: '默认建筑级暗黑画廊配色 (#ff5b37)',
        icon: 'sun',
        accentValue: 'vermilion',
      },
      {
        id: 'theme-amber',
        group: '强调色系统',
        title: '琥珀机械 · Amber Keycap',
        subtitle: '温润钨丝与机械键盘指示灯色系 (#f59e0b)',
        icon: 'sparkles',
        accentValue: 'amber',
      },
      {
        id: 'theme-cyan',
        group: '强调色系统',
        title: '极光青蓝 · Precision Cyan',
        subtitle: '冷峻工业示波器与数据蓝图色系 (#38bdf8)',
        icon: 'sliders',
        accentValue: 'cyan',
      },
      {
        id: 'theme-emerald',
        group: '强调色系统',
        title: '翠绿终端 · Studio Emerald',
        subtitle: '高可读性能监控与稳定帧率指示 (#10b981)',
        icon: 'terminal',
        accentValue: 'emerald',
      },
    ],
  },
  export: {
    title: '导出渲染预设',
    placeholder: '选择导出格式预设，按 Backspace 返回上一级…',
    items: [
      {
        id: 'exp-webm',
        group: '视频与序列',
        title: '60 FPS WebM (VP9 Alpha)',
        subtitle: '网页轻量化透明背景动效封装 · 12 Mbps',
        icon: 'download',
        exportPreset: '60 FPS WebM',
        tag: '推荐',
      },
      {
        id: 'exp-prores',
        group: '视频与序列',
        title: 'Apple ProRes 4444 XQ',
        subtitle: '无损后期合成级母版输出 · 12-bit 色彩',
        icon: 'layers',
        exportPreset: 'ProRes 4444',
      },
      {
        id: 'exp-lottie',
        group: '矢量工程',
        title: 'Lottie JSON 矢量路径',
        subtitle: '跨端原生驱动 · 自动合并冗余关键帧',
        icon: 'sparkles',
        exportPreset: 'Lottie JSON',
      },
      {
        id: 'exp-svg',
        group: '矢量工程',
        title: 'SVG 逐帧关键帧快照',
        subtitle: '导出可编辑路径用于平面设计稿排版',
        icon: 'sliders',
        exportPreset: 'SVG Sequence',
      },
    ],
  },
  workspace: {
    title: '性能与渲染管线',
    placeholder: '切换图形合成与帧率策略…',
    items: [
      {
        id: 'ws-120',
        group: '合成策略',
        title: 'ProMotion 120Hz 自适应步进',
        subtitle: '按真实 Δt 积分弹簧物理，丝滑无卡顿',
        icon: 'zap',
        tag: '当前',
      },
      {
        id: 'ws-gpu',
        group: '合成策略',
        title: '仅 Transform / Opacity 零重排模式',
        subtitle: '规避 Layout Thrashing，稳定合成层',
        icon: 'cpu',
      },
      {
        id: 'ws-reduced',
        group: '合成策略',
        title: '辅助功能精简动效校验',
        subtitle: '模拟 prefers-reduced-motion 降级表现',
        icon: 'sliders',
      },
    ],
  },
};

type FilterFieldId = 'status' | 'category' | 'fps' | 'engine';

interface FilterRule {
  id: FilterFieldId;
  label: string;
  negated: boolean;
  positiveOp: string;
  negativeOp: string;
  valueIndex: number;
  options: string[];
}

interface FilterDatasetItem {
  id: string;
  name: string;
  status: '进行中' | '已归档' | '评审中';
  category: '光影' | '排版' | '物理' | '界面';
  fps: number;
  engine: 'CSS' | 'Canvas' | 'WebGL';
}

const FILTER_DATASET: FilterDatasetItem[] = [
  { id: 'd1', name: '多级子页面指令面板', status: '进行中', category: '界面', fps: 120, engine: 'CSS' },
  { id: 'd2', name: '双层百叶窗光影切片', status: '进行中', category: '光影', fps: 90, engine: 'CSS' },
  { id: 'd3', name: '物理弹簧吸附胶囊栏', status: '进行中', category: '光影', fps: 60, engine: 'Canvas' },
  { id: 'd4', name: '瑞士网格动态排版画报', status: '评审中', category: '排版', fps: 120, engine: 'CSS' },
  { id: 'd5', name: '体渲染焦散光学透镜', status: '进行中', category: '光影', fps: 54, engine: 'WebGL' },
  { id: 'd6', name: '弹性方向感知步骤向导', status: '已归档', category: '界面', fps: 120, engine: 'CSS' },
  { id: 'd7', name: '流体墨迹粒子交互场', status: '评审中', category: '物理', fps: 60, engine: 'Canvas' },
  { id: 'd8', name: '焦散体积光影折射台', status: '已归档', category: '光影', fps: 90, engine: 'WebGL' },
];

const INITIAL_FILTERS: FilterRule[] = [
  {
    id: 'status',
    label: '状态',
    negated: false,
    positiveOp: 'is',
    negativeOp: 'is not',
    valueIndex: 0,
    options: ['进行中', '已归档', '评审中'],
  },
  {
    id: 'category',
    label: '分类',
    negated: false,
    positiveOp: 'includes',
    negativeOp: 'excludes',
    valueIndex: 0,
    options: ['光影', '界面', '排版', '物理'],
  },
  {
    id: 'fps',
    label: '帧率',
    negated: false,
    positiveOp: '>=',
    negativeOp: '<',
    valueIndex: 0,
    options: ['60 FPS', '90 FPS', '120 FPS'],
  },
];

const EXTRA_FILTER_TEMPLATE: FilterRule = {
  id: 'engine',
  label: '引擎',
  negated: false,
  positiveOp: 'is',
  negativeOp: 'is not',
  valueIndex: 0,
  options: ['CSS', 'Canvas', 'WebGL'],
};

interface KeycapDef {
  id: string;
  legend: string;
  sub: string;
  wide?: boolean;
  matchKeys: string[];
  actionLabel: string;
}

const KEYCAPS: KeycapDef[] = [
  { id: 'meta', legend: '⌘ / Ctrl', sub: '修饰键', wide: true, matchKeys: ['meta', 'control'], actionLabel: '组合修饰键已按下' },
  { id: 'k', legend: 'K', sub: '聚焦', matchKeys: ['k'], actionLabel: '聚焦指令搜索框' },
  { id: 'shift', legend: 'Shift', sub: '切档', wide: true, matchKeys: ['shift'], actionLabel: '切换快捷动作层' },
  { id: 'p', legend: 'P', sub: '预设', matchKeys: ['p'], actionLabel: '打开导出渲染预设' },
  { id: 'up', legend: '↑', sub: '上移', matchKeys: ['arrowup'], actionLabel: '高亮上一条指令' },
  { id: 'down', legend: '↓', sub: '下移', matchKeys: ['arrowdown'], actionLabel: '高亮下一条指令' },
  { id: 'enter', legend: 'Enter', sub: '执行', wide: true, matchKeys: ['enter'], actionLabel: '执行或进入子页面' },
  { id: 'esc', legend: 'Esc', sub: '返回', matchKeys: ['escape'], actionLabel: '返回上级或清空搜索' },
];

function renderCommandIcon(icon: CommandItem['icon']) {
  switch (icon) {
    case 'palette':
      return <Palette size={15} />;
    case 'download':
      return <Download size={15} />;
    case 'sliders':
      return <Sliders size={15} />;
    case 'zap':
      return <Zap size={15} />;
    case 'terminal':
      return <Terminal size={15} />;
    case 'layers':
      return <Layers size={15} />;
    case 'sun':
      return <Sun size={15} />;
    case 'cpu':
      return <Cpu size={15} />;
    case 'sparkles':
      return <Sparkles size={15} />;
  }
}

export function CommandPaletteBar() {
  const sectionRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pageMeasureRef = useRef<HTMLDivElement>(null);
  const listWrapRef = useRef<HTMLDivElement>(null);
  const rowRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const inViewRef = useRef<boolean>(true);
  const pressTimeoutRef = useRef<number | null>(null);

  const [pageStack, setPageStack] = useState<PageId[]>(['root']);
  const [pageDirection, setPageDirection] = useState<'forward' | 'back'>('forward');
  const [query, setQuery] = useState<string>('');
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [accentTheme, setAccentTheme] = useState<AccentTheme>('vermilion');
  const [selectedPreset, setSelectedPreset] = useState<string>('60 FPS WebM');
  const [statusMessage, setStatusMessage] = useState<string>('就绪 · 支持方向键导航、回车进入子页面、Backspace 返回');
  const [viewportHeight, setViewportHeight] = useState<number | undefined>(undefined);
  const [pillStyle, setPillStyle] = useState<{ top: number; height: number; visible: boolean }>({
    top: 0,
    height: 48,
    visible: false,
  });

  // Structured Filter Pill State
  const [filters, setFilters] = useState<FilterRule[]>(INITIAL_FILTERS);

  // Tactile Keycap State
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(() => new Set());
  const [keyTelemetry, setKeyTelemetry] = useState<string>('按下键盘或点击键帽测试实体反馈');

  const currentPageId = pageStack[pageStack.length - 1] ?? 'root';
  const currentPage = COMMAND_PAGES[currentPageId];

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return currentPage.items;
    return currentPage.items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [currentPage.items, query]);

  const groupedItems = useMemo(() => {
    const groups: { name: string; items: { item: CommandItem; flatIndex: number }[] }[] = [];
    filteredItems.forEach((item, flatIndex) => {
      const existing = groups.find((g) => g.name === item.group);
      if (existing) {
        existing.items.push({ item, flatIndex });
      } else {
        groups.push({ name: item.group, items: [{ item, flatIndex }] });
      }
    });
    return groups;
  }, [filteredItems]);

  const clampedActiveIndex =
    filteredItems.length > 0 ? Math.min(activeIndex, filteredItems.length - 1) : 0;

  // IntersectionObserver so global key feedback only reacts when specimen is visible
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.08 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
    };
  }, []);

  // Auto-height ResizeObserver on Command Palette viewport
  useEffect(() => {
    const target = pageMeasureRef.current;
    if (!target) return;
    const updateHeight = () => {
      setViewportHeight(target.offsetHeight);
    };
    updateHeight();
    const ro = new ResizeObserver(updateHeight);
    ro.observe(target);
    return () => {
      ro.disconnect();
    };
  }, [currentPageId, filteredItems.length]);

  // Measure active row for glowing sliding pill
  useLayoutEffect(() => {
    const activeItem = filteredItems[clampedActiveIndex];
    const container = listWrapRef.current;
    if (!activeItem || !container) {
      setPillStyle((prev) => ({ ...prev, visible: false }));
      return;
    }
    const rowEl = rowRefs.current.get(activeItem.id);
    if (!rowEl) {
      setPillStyle((prev) => ({ ...prev, visible: false }));
      return;
    }
    setPillStyle({
      top: rowEl.offsetTop,
      height: rowEl.offsetHeight,
      visible: true,
    });
  }, [clampedActiveIndex, filteredItems, currentPageId]);

  const pushPage = (nextPage: PageId) => {
    setPageDirection('forward');
    setPageStack((prev) => [...prev, nextPage]);
    setQuery('');
    setActiveIndex(0);
    setStatusMessage(`进入子页面：${COMMAND_PAGES[nextPage].title} · 按 Backspace 或 Esc 返回`);
  };

  const popPage = () => {
    if (pageStack.length <= 1) return;
    setPageDirection('back');
    setPageStack((prev) => prev.slice(0, -1));
    setQuery('');
    setActiveIndex(0);
    setStatusMessage('已返回根指令列表');
  };

  const executeItem = (item: CommandItem) => {
    if (item.childPage) {
      pushPage(item.childPage);
      return;
    }
    if (item.accentValue) {
      setAccentTheme(item.accentValue);
      setStatusMessage(`已切换外观主题：${item.title}`);
      return;
    }
    if (item.exportPreset) {
      setSelectedPreset(item.exportPreset);
      setStatusMessage(`已选定导出预设：${item.exportPreset} · 准备渲染`);
      return;
    }
    setStatusMessage(`已执行指令：${item.title} · 耗时 8ms`);
  };

  // Real keyboard feedback for the tactile keycaps + palette shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!inViewRef.current) return;
      const lower = e.key.toLowerCase();
      const matched = KEYCAPS.find((cap) => cap.matchKeys.includes(lower));
      if (matched) {
        setPressedKeys((prev) => {
          const next = new Set(prev);
          next.add(matched.id);
          return next;
        });
        setKeyTelemetry(`${matched.legend} · ${matched.actionLabel}`);
      }

      if ((e.metaKey || e.ctrlKey) && lower === 'k') {
        e.preventDefault();
        inputRef.current?.focus();
        setKeyTelemetry('⌘ + K · 已聚焦指令搜索框');
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const lower = e.key.toLowerCase();
      const matched = KEYCAPS.find((cap) => cap.matchKeys.includes(lower));
      if (!matched) return;
      setPressedKeys((prev) => {
        if (!prev.has(matched.id)) return prev;
        const next = new Set(prev);
        next.delete(matched.id);
        return next;
      });
    };

    const handleBlur = () => {
      setPressedKeys(new Set());
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      if (pressTimeoutRef.current !== null) {
        window.clearTimeout(pressTimeoutRef.current);
      }
    };
  }, []);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex((prev) => (prev + 1) % filteredItems.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredItems.length > 0) {
        setActiveIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const activeItem = filteredItems[clampedActiveIndex];
      if (activeItem) executeItem(activeItem);
    } else if (e.key === 'Backspace' && query.length === 0 && pageStack.length > 1) {
      e.preventDefault();
      popPage();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (query.length > 0) {
        setQuery('');
      } else if (pageStack.length > 1) {
        popPage();
      }
    }
  };

  const triggerVirtualKeycap = (cap: KeycapDef) => {
    setPressedKeys((prev) => {
      const next = new Set(prev);
      next.add(cap.id);
      return next;
    });
    setKeyTelemetry(`${cap.legend} · ${cap.actionLabel}`);

    if (pressTimeoutRef.current !== null) {
      window.clearTimeout(pressTimeoutRef.current);
    }
    pressTimeoutRef.current = window.setTimeout(() => {
      setPressedKeys((prev) => {
        const next = new Set(prev);
        next.delete(cap.id);
        return next;
      });
    }, 180);

    if (cap.id === 'k') {
      inputRef.current?.focus();
    } else if (cap.id === 'p') {
      if (currentPageId !== 'export') pushPage('export');
    } else if (cap.id === 'up' && filteredItems.length > 0) {
      setActiveIndex((prev) => (prev - 1 + filteredItems.length) % filteredItems.length);
    } else if (cap.id === 'down' && filteredItems.length > 0) {
      setActiveIndex((prev) => (prev + 1) % filteredItems.length);
    } else if (cap.id === 'enter') {
      const activeItem = filteredItems[clampedActiveIndex];
      if (activeItem) executeItem(activeItem);
    } else if (cap.id === 'esc') {
      if (query.length > 0) {
        setQuery('');
      } else if (pageStack.length > 1) {
        popPage();
      }
    }
  };

  // Structured Filter Pill Handlers
  const toggleFilterOperator = (id: FilterFieldId) => {
    setFilters((prev) =>
      prev.map((f) => (f.id === id ? { ...f, negated: !f.negated } : f))
    );
  };

  const cycleFilterValue = (id: FilterFieldId) => {
    setFilters((prev) =>
      prev.map((f) =>
        f.id === id ? { ...f, valueIndex: (f.valueIndex + 1) % f.options.length } : f
      )
    );
  };

  const removeFilter = (id: FilterFieldId) => {
    setFilters((prev) => prev.filter((f) => f.id !== id));
  };

  const availableToAdd = useMemo(() => {
    const pool: FilterRule[] = [...INITIAL_FILTERS, EXTRA_FILTER_TEMPLATE];
    return pool.filter((candidate) => !filters.some((f) => f.id === candidate.id));
  }, [filters]);

  const addFilter = (template: FilterRule) => {
    setFilters((prev) => [...prev, { ...template }]);
  };

  const filteredRecords = useMemo(() => {
    return FILTER_DATASET.filter((record) => {
      return filters.every((rule) => {
        const val = rule.options[rule.valueIndex];
        if (rule.id === 'status') {
          const match = record.status === val;
          return rule.negated ? !match : match;
        }
        if (rule.id === 'category') {
          const match = record.category === val;
          return rule.negated ? !match : match;
        }
        if (rule.id === 'fps') {
          const threshold = Number.parseInt(val, 10);
          const match = record.fps >= threshold;
          return rule.negated ? !match : match;
        }
        if (rule.id === 'engine') {
          const match = record.engine === val;
          return rule.negated ? !match : match;
        }
        return true;
      });
    });
  }, [filters]);

  return (
    <section ref={sectionRef} id="commandbar" className="section-block cmdbar-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">前端 UI 设计 · COMMAND BAR &amp; STRUCTURED FILTERS</div>
            <h2 className="specimen-title">
              Raycast 级多级指令栏与胶囊筛选器 <span className="serif-italic">Command &amp; Filters</span>
            </h2>
          </div>
          <p className="specimen-desc">
            嵌入式多级子页面指令面板、Linear 风格可翻转操作符胶囊筛选栏，以及带实体下压与琥珀色 LED 反馈的 3D 机械热键指示条。
          </p>
        </div>

        <div className="cmdbar-studio">
          {/* LEFT: Nested Command Palette */}
          <div className="cmdbar-palette" data-theme-preview={accentTheme}>
            <div className="cmdbar-topbar">
              <span className="cmdbar-search-icon" aria-hidden="true">
                <Search size={16} />
              </span>

              {pageStack.length > 1 && (
                <button
                  type="button"
                  className="cmdbar-breadcrumb"
                  onClick={popPage}
                  title="点击或按 Backspace 返回上一级"
                >
                  <ChevronLeft size={13} />
                  <span>{currentPage.title}</span>
                </button>
              )}

              <input
                ref={inputRef}
                type="text"
                className="cmdbar-input"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder={currentPage.placeholder}
                aria-label="指令栏搜索"
              />

              {query.length > 0 ? (
                <button
                  type="button"
                  className="cmdbar-kbd-badge"
                  onClick={() => setQuery('')}
                  aria-label="清空搜索"
                >
                  <X size={11} />
                  清空
                </button>
              ) : (
                <span className="cmdbar-kbd-badge">
                  <Command size={10} />K
                </span>
              )}
            </div>

            <div
              className="cmdbar-viewport"
              style={viewportHeight !== undefined ? { height: `${viewportHeight}px` } : undefined}
            >
              <div
                ref={pageMeasureRef}
                key={currentPageId}
                className={`cmdbar-page ${
                  pageDirection === 'forward' ? 'cmdbar-page--forward' : 'cmdbar-page--back'
                }`}
              >
                {filteredItems.length === 0 ? (
                  <div className="cmdbar-empty">
                    未找到匹配「{query}」的指令 · 按 <span className="mono">Esc</span> 清空关键词
                  </div>
                ) : (
                  <div ref={listWrapRef} className="cmdbar-list-wrap" role="listbox" aria-label="可用指令列表">
                    <div
                      className="cmdbar-active-pill"
                      aria-hidden="true"
                      style={{
                        transform: `translateY(${pillStyle.top}px)`,
                        height: `${pillStyle.height}px`,
                        opacity: pillStyle.visible ? 1 : 0,
                      }}
                    />

                    {groupedItems.map((group) => (
                      <div key={group.name}>
                        <div className="cmdbar-group-label">
                          <span>{group.name}</span>
                          <span>{group.items.length} 项</span>
                        </div>
                        {group.items.map(({ item, flatIndex }) => {
                          const isActive = flatIndex === clampedActiveIndex;
                          const isSelectedTheme = item.accentValue === accentTheme;
                          const isSelectedPreset = item.exportPreset === selectedPreset;
                          return (
                            <button
                              key={item.id}
                              ref={(node) => {
                                if (node) {
                                  rowRefs.current.set(item.id, node);
                                } else {
                                  rowRefs.current.delete(item.id);
                                }
                              }}
                              type="button"
                              role="option"
                              aria-selected={isActive}
                              className={`cmdbar-row ${isActive ? 'is-active' : ''}`}
                              onMouseEnter={() => setActiveIndex(flatIndex)}
                              onClick={() => executeItem(item)}
                            >
                              <span className="cmdbar-row-main">
                                <span className="cmdbar-row-icon">{renderCommandIcon(item.icon)}</span>
                                <span className="cmdbar-row-text">
                                  <span className="cmdbar-row-title">
                                    <span>{item.title}</span>
                                    {item.tag && <span className="cmdbar-row-tag">{item.tag}</span>}
                                    {(isSelectedTheme || isSelectedPreset) && (
                                      <span className="cmdbar-row-tag is-selected">
                                        <Check size={10} style={{ display: 'inline', marginRight: 2 }} />
                                        已启用
                                      </span>
                                    )}
                                  </span>
                                  <span className="cmdbar-row-sub">{item.subtitle}</span>
                                </span>
                              </span>

                              <span className="cmdbar-row-right">
                                {item.childPage ? (
                                  <span className="cmdbar-subpage-hint">
                                    进入
                                    <ChevronRight size={13} />
                                  </span>
                                ) : item.shortcut ? (
                                  item.shortcut.map((k) => (
                                    <span key={k} className="cmdbar-kbd-badge">
                                      {k}
                                    </span>
                                  ))
                                ) : (
                                  <span className="cmdbar-kbd-badge">
                                    <CornerDownLeft size={10} />
                                  </span>
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="cmdbar-footer">
              <div className="cmdbar-status">
                <span className="cmdbar-status-dot" />
                <span>{statusMessage}</span>
              </div>
              <div className="cmdbar-footer-hints">
                <span className="cmdbar-footer-hint">
                  <ArrowUp size={11} />
                  <ArrowDown size={11} />
                  选择
                </span>
                <span className="cmdbar-footer-hint">
                  <CornerDownLeft size={11} />
                  确认
                </span>
                {pageStack.length > 1 && <span className="cmdbar-footer-hint mono">⌫ 返回</span>}
              </div>
            </div>
          </div>

          {/* RIGHT: Structured Filter Pill Bar + Tactile 3D Keycaps */}
          <div className="cmdbar-side-stack">
            {/* Structured Filter Card */}
            <div className="cmdbar-card">
              <div className="cmdbar-card-head">
                <div>
                  <div className="cmdbar-card-eyebrow">LINEAR STRUCTURED FILTERS</div>
                  <h3 className="cmdbar-card-title">结构化胶囊筛选栏</h3>
                </div>
                <span className="cmdbar-count-pill">
                  <Filter size={11} />
                  匹配 {filteredRecords.length} / {FILTER_DATASET.length}
                </span>
              </div>

              <div className="cmdbar-filter-bar" aria-label="激活的筛选胶囊">
                {filters.length === 0 ? (
                  <span style={{ fontSize: 12, color: 'var(--ink-muted)', padding: '3px 4px' }}>
                    当前无筛选条件，显示全部 {FILTER_DATASET.length} 项标本
                  </span>
                ) : (
                  filters.map((rule) => (
                    <div key={rule.id} className="cmdbar-filter-pill">
                      <span className="cmdbar-pill-field">{rule.label}</span>
                      <button
                        type="button"
                        className={`cmdbar-pill-op ${rule.negated ? 'is-negated' : ''}`}
                        onClick={() => toggleFilterOperator(rule.id)}
                        title="点击翻转操作符逻辑"
                      >
                        {rule.negated ? rule.negativeOp : rule.positiveOp}
                      </button>
                      <button
                        type="button"
                        className="cmdbar-pill-val"
                        onClick={() => cycleFilterValue(rule.id)}
                        title="点击切换筛选值"
                      >
                        {rule.options[rule.valueIndex]}
                      </button>
                      <button
                        type="button"
                        className="cmdbar-pill-remove"
                        onClick={() => removeFilter(rule.id)}
                        aria-label={`移除 ${rule.label} 筛选`}
                      >
                        <X size={11} />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="cmdbar-filter-actions">
                {availableToAdd.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className="cmdbar-add-pill"
                    onClick={() => addFilter(tpl)}
                  >
                    <Plus size={11} />
                    添加「{tpl.label}」
                  </button>
                ))}
                <button
                  type="button"
                  className="cmdbar-reset-link"
                  onClick={() => setFilters(INITIAL_FILTERS)}
                >
                  <RotateCcw size={11} />
                  重置默认
                </button>
              </div>

              <div className="cmdbar-result-list">
                {filteredRecords.length === 0 ? (
                  <div className="cmdbar-empty" style={{ padding: '18px 12px' }}>
                    无符合组合条件的项目 · 点击胶囊中间的琥珀色操作符即可翻转逻辑
                  </div>
                ) : (
                  filteredRecords.slice(0, 4).map((item) => (
                    <div key={item.id} className="cmdbar-result-row">
                      <div className="cmdbar-result-left">
                        <span className="cmdbar-status-badge" data-status={item.status} />
                        <span className="cmdbar-result-name">{item.name}</span>
                      </div>
                      <div className="cmdbar-result-meta">
                        <span className="cmdbar-mini-tag">{item.category}</span>
                        <span className="cmdbar-mini-tag mono">{item.engine}</span>
                        <span className="cmdbar-fps-tag">{item.fps} FPS</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Tactile 3D Keycaps Card */}
            <div className="cmdbar-card">
              <div className="cmdbar-card-head">
                <div>
                  <div className="cmdbar-card-eyebrow">TACTILE SHORTCUT KEYCAPS</div>
                  <h3 className="cmdbar-card-title">交互式 3D 实体热键指示条</h3>
                </div>
                <span className="cmdbar-count-pill">物理按压联动</span>
              </div>

              <div className="cmdbar-keydeck" role="group" aria-label="快捷键指示条">
                {KEYCAPS.map((cap) => {
                  const isPressed = pressedKeys.has(cap.id);
                  return (
                    <button
                      key={cap.id}
                      type="button"
                      className={`cmdbar-keycap ${cap.wide ? 'cmdbar-keycap--wide' : ''} ${
                        isPressed ? 'is-pressed' : ''
                      }`}
                      onClick={() => triggerVirtualKeycap(cap)}
                    >
                      <span className="cmdbar-keycap-led" aria-hidden="true" />
                      <span className="cmdbar-keycap-legend">{cap.legend}</span>
                      <span className="cmdbar-keycap-sub">{cap.sub}</span>
                    </button>
                  );
                })}
              </div>

              <div className="cmdbar-key-telemetry">
                <span>实时按键遥测</span>
                <code>{keyTelemetry}</code>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
