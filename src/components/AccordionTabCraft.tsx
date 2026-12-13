import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Folder,
  FolderOpen,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import './AccordionTabCraft.css';

/* ==========================================
   Data Models
   ========================================== */
interface AccordionEntry {
  id: string;
  code: string;
  question: string;
  answer: string;
  snippet: string;
}

const ACCORDION_ITEMS: AccordionEntry[] = [
  {
    id: 'acc-1',
    code: '01',
    question: '为什么用 grid-template-rows: 0fr → 1fr 取代 max-height？',
    answer:
      'max-height 需要预设一个偏大的硬编码上限，收起时会先消耗不可见的空跑时间，导致缓动曲线严重失真；而 CSS Grid 0fr 到 1fr 直接按内容真实固有高度插值，展开与收起严格对齐 320ms 曲线。',
    snippet: 'grid-template-rows: 0fr → 1fr',
  },
  {
    id: 'acc-2',
    code: '02',
    question: '内部文字的微位移入场如何避免溢出与裁剪闪烁？',
    answer:
      '将 overflow: hidden 放在 Grid 直接子容器上，让内容层独立执行 opacity 与 translateY(-6px → 0) 过渡。这样既保证外部零跳动，又让文本呈现丝滑的浮现层次。',
    snippet: 'min-height: 0; overflow: hidden;',
  },
  {
    id: 'acc-3',
    code: '03',
    question: '单开模式与多开模式的状态管理如何保持一致？',
    answer:
      '统一以 string[] 维护展开集合：单开模式下点击新条目替换为单元素数组，多开模式下执行集合切换；切换模式时若当前多项展开则自动收敛至首项，无状态撕裂。',
    snippet: 'mode === "single" ? [id] : toggleSet(id)',
  },
  {
    id: 'acc-4',
    code: '04',
    question: '如何在低性能设备或减弱动态偏好下优雅降级？',
    answer:
      '通过 @media (prefers-reduced-motion: reduce) 将过渡时长收敛为极短瞬时切换，完整保留展开语义与键盘可访问性（aria-expanded），绝不隐藏核心内容。',
    snippet: '@media (prefers-reduced-motion: reduce)',
  },
];

interface TreeNode {
  id: string;
  name: string;
  type: 'folder' | 'file';
  ext?: 'tsx' | 'css' | 'ts' | 'json';
  path: string;
  size?: string;
  children?: TreeNode[];
}

const FILE_TREE: TreeNode[] = [
  {
    id: 'dir-src',
    name: 'src',
    type: 'folder',
    path: 'scrolltide-lab/src',
    children: [
      {
        id: 'dir-components',
        name: 'components',
        type: 'folder',
        path: 'scrolltide-lab/src/components',
        children: [
          {
            id: 'f-cmd',
            name: 'CommandPaletteBar.tsx',
            type: 'file',
            ext: 'tsx',
            path: 'src/components/CommandPaletteBar.tsx',
            size: '14.2 KB · 420 行',
          },
          {
            id: 'f-acc',
            name: 'AccordionTabCraft.tsx',
            type: 'file',
            ext: 'tsx',
            path: 'src/components/AccordionTabCraft.tsx',
            size: '13.8 KB · 405 行',
          },
          {
            id: 'f-ed',
            name: 'EditorialKineticGrid.tsx',
            type: 'file',
            ext: 'tsx',
            path: 'src/components/EditorialKineticGrid.tsx',
            size: '12.4 KB · 360 行',
          },
        ],
      },
      {
        id: 'dir-styles',
        name: 'styles',
        type: 'folder',
        path: 'scrolltide-lab/src/styles',
        children: [
          {
            id: 'f-tok',
            name: 'tokens.css',
            type: 'file',
            ext: 'css',
            path: 'src/styles/tokens.css',
            size: '1.1 KB · 38 行',
          },
          {
            id: 'f-glb',
            name: 'global.css',
            type: 'file',
            ext: 'css',
            path: 'src/styles/global.css',
            size: '15.6 KB · 751 行',
          },
        ],
      },
      {
        id: 'dir-hooks',
        name: 'hooks',
        type: 'folder',
        path: 'scrolltide-lab/src/hooks',
        children: [
          {
            id: 'f-ro',
            name: 'useAutoHeight.ts',
            type: 'file',
            ext: 'ts',
            path: 'src/hooks/useAutoHeight.ts',
            size: '1.9 KB · 58 行',
          },
        ],
      },
    ],
  },
  {
    id: 'f-pkg',
    name: 'package.json',
    type: 'file',
    ext: 'json',
    path: 'package.json',
    size: '0.6 KB · 25 行',
  },
];

const ALL_FOLDER_IDS = ['dir-src', 'dir-components', 'dir-styles', 'dir-hooks'];

const WIZARD_STEPS = [
  { id: 0, short: '选择模板', title: '选择基础动效骨架' },
  { id: 1, short: '调整参数', title: '微调曲线与阻尼参数' },
  { id: 2, short: '预览校验', title: '合成层与无障碍巡检' },
  { id: 3, short: '导出部署', title: '生成工程化构建指令' },
];

type TabKey = 'compact' | 'medium' | 'detailed';

const TAB_DEFS: { id: TabKey; label: string }[] = [
  { id: 'compact', label: '精简概览' },
  { id: 'medium', label: '物理参数' },
  { id: 'detailed', label: '完整规格' },
];

export function AccordionTabCraft() {
  const sectionRef = useRef<HTMLElement>(null);

  // 1. Accordion State
  const [accMode, setAccMode] = useState<'single' | 'multi'>('single');
  const [openAccIds, setOpenAccIds] = useState<string[]>(['acc-1']);

  // 2. File Tree State
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(
    () => new Set(['dir-src', 'dir-components', 'dir-styles'])
  );
  const [selectedFile, setSelectedFile] = useState<{ path: string; size: string }>({
    path: 'src/components/AccordionTabCraft.tsx',
    size: '13.8 KB · 405 行',
  });

  // 3. Multi-Step Wizard State
  const [wizardStep, setWizardStep] = useState<number>(0);
  const [wizardDir, setWizardDir] = useState<'next' | 'prev'>('next');
  const [selectedTemplate, setSelectedTemplate] = useState<string>('Obsidian 抽屉卡片');
  const [durationMs, setDurationMs] = useState<number>(320);
  const [springDamping, setSpringDamping] = useState<number>(26);
  const [copiedCmd, setCopiedCmd] = useState<boolean>(false);
  const wizardInnerRef = useRef<HTMLDivElement>(null);
  const [wizardHeight, setWizardHeight] = useState<number | undefined>(undefined);

  // 4. Auto-Height Tab State
  const [activeTab, setActiveTab] = useState<TabKey>('compact');
  const tabBarRef = useRef<HTMLDivElement>(null);
  const tabBtnRefs = useRef<Map<TabKey, HTMLButtonElement>>(new Map());
  const [tabPill, setTabPill] = useState<{ left: number; width: number }>({ left: 4, width: 80 });
  const tabInnerRef = useRef<HTMLDivElement>(null);
  const [tabHeight, setTabHeight] = useState<number | undefined>(undefined);
  const copyTimerRef = useRef<number | null>(null);

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // ResizeObserver for Wizard Auto-Height
  useEffect(() => {
    const el = wizardInnerRef.current;
    if (!el) return;
    const sync = () => setWizardHeight(el.offsetHeight);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, [wizardStep, selectedTemplate]);

  // ResizeObserver for Auto-Height Tab Panel
  useEffect(() => {
    const el = tabInnerRef.current;
    if (!el) return;
    const sync = () => setTabHeight(el.offsetHeight);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => {
      ro.disconnect();
    };
  }, [activeTab]);

  // Measure sliding tab pill
  useLayoutEffect(() => {
    const btn = tabBtnRefs.current.get(activeTab);
    if (!btn) return;
    setTabPill({ left: btn.offsetLeft, width: btn.offsetWidth });
  }, [activeTab]);

  // Re-measure tab pill on window resize
  useEffect(() => {
    const onResize = () => {
      const btn = tabBtnRefs.current.get(activeTab);
      if (btn) setTabPill({ left: btn.offsetLeft, width: btn.offsetWidth });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [activeTab]);

  // Accordion Handlers
  const toggleAccordion = (id: string) => {
    setOpenAccIds((prev) => {
      const isOpen = prev.includes(id);
      if (accMode === 'single') {
        return isOpen ? [] : [id];
      }
      return isOpen ? prev.filter((item) => item !== id) : [...prev, id];
    });
  };

  const switchAccMode = (nextMode: 'single' | 'multi') => {
    setAccMode(nextMode);
    if (nextMode === 'single' && openAccIds.length > 1) {
      setOpenAccIds([openAccIds[0]]);
    }
  };

  // File Tree Handlers
  const toggleFolder = (id: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const renderTreeNodes = (nodes: TreeNode[]) => {
    return nodes.map((node) => {
      if (node.type === 'folder') {
        const isOpen = expandedFolders.has(node.id);
        return (
          <div key={node.id} className="acctab-tree-branch">
            <button
              type="button"
              className="acctab-tree-row"
              aria-expanded={isOpen}
              onClick={() => toggleFolder(node.id)}
            >
              <span className={`acctab-tree-chevron ${isOpen ? 'is-open' : ''}`}>
                <ChevronRight size={13} />
              </span>
              <span className="acctab-tree-folder-icon">
                {isOpen ? <FolderOpen size={14} /> : <Folder size={14} />}
              </span>
              <span className="acctab-tree-name">{node.name}</span>
              <span className="acctab-tree-meta">{node.children?.length ?? 0} 项</span>
            </button>
            <div className={`acctab-tree-collapse ${isOpen ? 'is-open' : ''}`}>
              <div className="acctab-tree-children-clip">
                <div className="acctab-tree-children">
                  {node.children && renderTreeNodes(node.children)}
                </div>
              </div>
            </div>
          </div>
        );
      }

      const isSelected = selectedFile.path === node.path;
      return (
        <button
          key={node.id}
          type="button"
          className={`acctab-tree-row ${isSelected ? 'is-selected' : ''}`}
          onClick={() =>
            setSelectedFile({
              path: node.path,
              size: node.size ?? '1.0 KB',
            })
          }
        >
          <span style={{ width: 13, flexShrink: 0 }} />
          <span className="acctab-tree-file-dot" data-ext={node.ext} />
          <span className="acctab-tree-name">{node.name}</span>
          <span className="acctab-tree-meta">{node.ext?.toUpperCase()}</span>
        </button>
      );
    });
  };

  // Wizard Navigation
  const goToStep = (targetStep: number) => {
    if (targetStep === wizardStep || targetStep < 0 || targetStep >= WIZARD_STEPS.length) return;
    setWizardDir(targetStep > wizardStep ? 'next' : 'prev');
    setWizardStep(targetStep);
  };

  const handleCopyDeploy = () => {
    setCopiedCmd(true);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => setCopiedCmd(false), 1600);
  };

  const progressScale = wizardStep / (WIZARD_STEPS.length - 1);

  return (
    <section ref={sectionRef} id="accordiontab" className="section-block acctab-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">前端 UI 设计 · SMOOTH ACCORDIONS, TREE &amp; STEPPER</div>
            <h2 className="specimen-title">
              零跳动手风琴、文件树与弹性步骤条 <span className="serif-italic">Accordions &amp; Steppers</span>
            </h2>
          </div>
          <p className="specimen-desc">
            聚焦现代 Web 界面中最易出现布局跳动的四类容器组件：CSS Grid 0fr→1fr 折叠面板、带缩进导轨高亮的文件树、方向感知多步骤向导与 ResizeObserver 动态高度选项卡。
          </p>
        </div>

        <div className="acctab-grid">
          {/* CARD 1: CSS Grid 0fr -> 1fr Zero-Jump Accordion */}
          <div className="acctab-card">
            <div className="acctab-card-head">
              <div>
                <div className="acctab-card-eyebrow">01 · CSS GRID 0FR → 1FR</div>
                <h3 className="acctab-card-title">零跳动手风琴面板</h3>
              </div>
              <div className="acctab-seg" role="group" aria-label="展开模式切换">
                <button
                  type="button"
                  className={`acctab-seg-btn ${accMode === 'single' ? 'is-active' : ''}`}
                  onClick={() => switchAccMode('single')}
                >
                  单开模式
                </button>
                <button
                  type="button"
                  className={`acctab-seg-btn ${accMode === 'multi' ? 'is-active' : ''}`}
                  onClick={() => switchAccMode('multi')}
                >
                  多开模式
                </button>
              </div>
            </div>

            <div className="acctab-acc-list">
              {ACCORDION_ITEMS.map((item) => {
                const isOpen = openAccIds.includes(item.id);
                return (
                  <div key={item.id} className={`acctab-acc-item ${isOpen ? 'is-open' : ''}`}>
                    <button
                      type="button"
                      className="acctab-acc-trigger"
                      aria-expanded={isOpen}
                      onClick={() => toggleAccordion(item.id)}
                    >
                      <span className="acctab-acc-trigger-left">
                        <span className="acctab-acc-idx">{item.code}</span>
                        <span className="acctab-acc-q">{item.question}</span>
                      </span>
                      <span className="acctab-acc-plus" aria-hidden="true">
                        <Plus size={14} />
                      </span>
                    </button>
                    <div className="acctab-acc-collapse">
                      <div className="acctab-acc-inner">
                        <div className="acctab-acc-body">
                          <div>{item.answer}</div>
                          <span className="acctab-acc-code">{item.snippet}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* CARD 2: Animated File Explorer Tree */}
          <div className="acctab-card">
            <div className="acctab-card-head">
              <div>
                <div className="acctab-card-eyebrow">02 · ANIMATED FILE EXPLORER</div>
                <h3 className="acctab-card-title">交互式折叠文件树</h3>
              </div>
              <div className="acctab-seg">
                <button
                  type="button"
                  className="acctab-seg-btn"
                  onClick={() => setExpandedFolders(new Set(ALL_FOLDER_IDS))}
                >
                  全部展开
                </button>
                <button
                  type="button"
                  className="acctab-seg-btn"
                  onClick={() => setExpandedFolders(new Set(['dir-src']))}
                >
                  精简收起
                </button>
              </div>
            </div>

            <div className="acctab-tree-shell">
              <div className="acctab-tree-topbar">
                <span className="acctab-tree-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span>WORKSPACE · 悬停子树高亮缩进导轨</span>
              </div>
              <div className="acctab-tree-body" role="tree" aria-label="工程文件目录树">
                {renderTreeNodes(FILE_TREE)}
              </div>
              <div className="acctab-tree-statusbar">
                <span>{selectedFile.path}</span>
                <span>{selectedFile.size}</span>
              </div>
            </div>
          </div>

          {/* CARD 3: Directional Multi-Step Wizard */}
          <div className="acctab-card">
            <div className="acctab-card-head">
              <div>
                <div className="acctab-card-eyebrow">03 · DIRECTIONAL MULTI-STEP WIZARD</div>
                <h3 className="acctab-card-title">弹性方向感知步骤向导</h3>
              </div>
              <span className="acctab-badge-mono">
                步骤 0{wizardStep + 1} / 0{WIZARD_STEPS.length}
              </span>
            </div>

            <div className="acctab-stepper-track" role="tablist" aria-label="多步骤流程">
              <div className="acctab-stepper-rail" aria-hidden="true">
                <div
                  className="acctab-stepper-fill"
                  style={{ transform: `scaleX(${progressScale})` }}
                />
              </div>

              {WIZARD_STEPS.map((step) => {
                const isDone = step.id < wizardStep;
                const isCurrent = step.id === wizardStep;
                return (
                  <button
                    key={step.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    className={`acctab-step-node ${isDone ? 'is-done' : ''} ${
                      isCurrent ? 'is-current' : ''
                    }`}
                    onClick={() => goToStep(step.id)}
                  >
                    <span className="acctab-step-circle">
                      {isDone ? (
                        <Check key={`chk-${step.id}`} size={13} className="acctab-check-pop" />
                      ) : (
                        `0${step.id + 1}`
                      )}
                    </span>
                    <span className="acctab-step-label">{step.short}</span>
                  </button>
                );
              })}
            </div>

            <div
              className="acctab-autoheight-box"
              style={wizardHeight !== undefined ? { height: `${wizardHeight}px` } : undefined}
            >
              <div
                ref={wizardInnerRef}
                key={wizardStep}
                className={`acctab-wizard-pane ${
                  wizardDir === 'next' ? 'acctab-wizard-pane--next' : 'acctab-wizard-pane--prev'
                }`}
              >
                {wizardStep === 0 && (
                  <div>
                    <p className="acctab-tab-lead" style={{ marginBottom: 10 }}>
                      选择目标容器交互骨架，容器外框将依据下一步表单内容自动插值高度：
                    </p>
                    <div className="acctab-preset-grid">
                      {[
                        { name: 'Obsidian 抽屉卡片', desc: '0fr 零跳动折叠' },
                        { name: '毛玻璃悬浮指令栏', desc: '键盘导航 + 子页' },
                        { name: '瑞士网格排版舞台', desc: '高反差剪裁揭示' },
                      ].map((tpl) => (
                        <button
                          key={tpl.name}
                          type="button"
                          className={`acctab-preset-opt ${
                            selectedTemplate === tpl.name ? 'is-selected' : ''
                          }`}
                          onClick={() => setSelectedTemplate(tpl.name)}
                        >
                          <strong>{tpl.name}</strong>
                          <span>{tpl.desc}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {wizardStep === 1 && (
                  <div className="acctab-param-list">
                    <div className="acctab-slider-row">
                      <div className="acctab-slider-head">
                        <span>过渡时长 (Duration)</span>
                        <span className="mono">{durationMs} ms</span>
                      </div>
                      <input
                        type="range"
                        min={160}
                        max={520}
                        step={20}
                        value={durationMs}
                        onChange={(e) => setDurationMs(Number(e.target.value))}
                      />
                    </div>
                    <div className="acctab-slider-row">
                      <div className="acctab-slider-head">
                        <span>弹性阻尼系数 (Damping)</span>
                        <span className="mono">{springDamping} ζ</span>
                      </div>
                      <input
                        type="range"
                        min={14}
                        max={40}
                        step={1}
                        value={springDamping}
                        onChange={(e) => setSpringDamping(Number(e.target.value))}
                      />
                    </div>
                    <div className="acctab-spec-row">
                      <span>当前选定骨架</span>
                      <span>{selectedTemplate}</span>
                    </div>
                  </div>
                )}

                {wizardStep === 2 && (
                  <div className="acctab-check-list">
                    <div className="acctab-check-row">
                      <span>仅触达 GPU 合成层 (Transform / Opacity)</span>
                      <span className="mono">PASS · 0 Reflow</span>
                    </div>
                    <div className="acctab-check-row">
                      <span>ResizeObserver 高度同步曲线 ({durationMs}ms)</span>
                      <span className="mono">PASS · 120Hz</span>
                    </div>
                    <div className="acctab-check-row">
                      <span>ARIA 角色与 Reduced Motion 降级策略</span>
                      <span className="mono">PASS · AA+</span>
                    </div>
                  </div>
                )}

                {wizardStep === 3 && (
                  <div className="acctab-deploy-box">
                    <p className="acctab-tab-lead" style={{ marginBottom: 0 }}>
                      配置校验全部通过！「{selectedTemplate}」已封装为无依赖独立组件（{durationMs}ms · 阻尼{' '}
                      {springDamping}），可直接导出部署：
                    </p>
                    <div className="acctab-deploy-cmd">
                      <span>npx scrolltide export --preset=&quot;{selectedTemplate}&quot;</span>
                      <button
                        type="button"
                        className="acctab-seg-btn is-active"
                        onClick={handleCopyDeploy}
                      >
                        {copiedCmd ? '已复制 ✓' : '复制'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="acctab-wizard-footer">
              <button
                type="button"
                className="acctab-btn"
                disabled={wizardStep === 0}
                onClick={() => goToStep(wizardStep - 1)}
              >
                <ChevronLeft size={14} />
                上一步
              </button>

              {wizardStep < WIZARD_STEPS.length - 1 ? (
                <button
                  type="button"
                  className="acctab-btn acctab-btn--primary"
                  onClick={() => goToStep(wizardStep + 1)}
                >
                  下一步
                  <ChevronRight size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  className="acctab-btn acctab-btn--primary"
                  onClick={() => goToStep(0)}
                >
                  <RotateCcw size={13} />
                  重新演示
                </button>
              )}
            </div>
          </div>

          {/* CARD 4: Auto-Height Smooth Tab Panel */}
          <div className="acctab-card">
            <div className="acctab-card-head">
              <div>
                <div className="acctab-card-eyebrow">04 · RESIZEOBSERVER AUTO-HEIGHT</div>
                <h3 className="acctab-card-title">动态高度自适应选项卡</h3>
              </div>
              <span className="acctab-badge-mono">
                <span className="acctab-badge-dot" />
                高度 {tabHeight !== undefined ? `${Math.round(tabHeight)}px` : '--'}
              </span>
            </div>

            <div ref={tabBarRef} className="acctab-tabbar" role="tablist" aria-label="不同高度内容面板">
              <div
                className="acctab-tab-indicator"
                aria-hidden="true"
                style={{
                  transform: `translateX(${tabPill.left}px)`,
                  width: `${tabPill.width}px`,
                }}
              />
              {TAB_DEFS.map((tab) => (
                <button
                  key={tab.id}
                  ref={(node) => {
                    if (node) {
                      tabBtnRefs.current.set(tab.id, node);
                    } else {
                      tabBtnRefs.current.delete(tab.id);
                    }
                  }}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  className={`acctab-tab-btn ${activeTab === tab.id ? 'is-active' : ''}`}
                  onClick={() => setActiveTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div
              className="acctab-autoheight-box"
              style={tabHeight !== undefined ? { height: `${tabHeight}px` } : undefined}
            >
              <div ref={tabInnerRef} key={activeTab} className="acctab-tabpanel-inner">
                {activeTab === 'compact' && (
                  <div>
                    <p className="acctab-tab-lead">
                      精简模式仅展示核心摘要。切换到「物理参数」或「完整规格」时，观察外层玻璃卡片如何以精确像素高度丝滑伸缩。
                    </p>
                    <div className="acctab-metric-chips">
                      <span className="acctab-metric-chip mono">
                        <Sparkles size={11} style={{ display: 'inline', marginRight: 5 }} />
                        紧凑态 · ~120px
                      </span>
                      <span className="acctab-metric-chip mono">cubic-bezier(0.23, 1, 0.32, 1)</span>
                    </div>
                  </div>
                )}

                {activeTab === 'medium' && (
                  <div>
                    <p className="acctab-tab-lead">
                      中等高度视图用于展示核心物理参数与缓动曲线映射，ResizeObserver 会监听内部容器尺寸变更并实时驱动高度过渡：
                    </p>
                    <div className="acctab-spec-table">
                      <div className="acctab-spec-row">
                        <span>容器缓动曲线 (Easing)</span>
                        <span>cubic-bezier(0.23, 1, 0.32, 1)</span>
                      </div>
                      <div className="acctab-spec-row">
                        <span>高度插值时长 (Duration)</span>
                        <span>340ms · 零回弹过冲</span>
                      </div>
                      <div className="acctab-spec-row">
                        <span>指示胶囊滑动 (Sliding Pill)</span>
                        <span>transform: translateX + width</span>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'detailed' && (
                  <div>
                    <p className="acctab-tab-lead">
                      完整规格态包含多段工程验收说明，用来直观验证大跨度高度切换（紧凑 → 展开 → 紧凑）时的视觉稳定度：
                    </p>
                    <div className="acctab-spec-table">
                      <div className="acctab-spec-row">
                        <span>测量机制</span>
                        <span>ResizeObserver(innerEl)</span>
                      </div>
                      <div className="acctab-spec-row">
                        <span>溢出裁剪保护</span>
                        <span>overflow: hidden (外框)</span>
                      </div>
                      <div className="acctab-spec-row">
                        <span>内存与监听清理</span>
                        <span>useEffect return ro.disconnect()</span>
                      </div>
                      <div className="acctab-spec-row">
                        <span>移动端自适应</span>
                        <span>自动响应窗口宽度折行重测</span>
                      </div>
                    </div>
                    <div className="acctab-full-notes">
                      工程贴士：与手风琴使用纯 CSS Grid 0fr→1fr 不同，多内容替换型容器（选项卡、向导、弹出菜单子页）在 DOM 节点卸载切换时必须通过 ResizeObserver 捕获目标高度，才能实现连续无缝的外框缩放体验。
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
