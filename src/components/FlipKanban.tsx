import { useLayoutEffect, useRef, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  GripVertical,
  Plus,
  RotateCcw,
  Shuffle,
} from 'lucide-react';
import './FlipKanban.css';

type ColumnId = 'backlog' | 'in-progress' | 'shipped';
type TaskTag = '着色器' | '物理' | 'UI' | '音频';
type FilterTag = '全部' | TaskTag;
type Priority = '高优' | '常规';

interface KanbanTask {
  id: string;
  code: string;
  title: string;
  note: string;
  tag: TaskTag;
  priority: Priority;
  column: ColumnId;
}

interface ColumnDef {
  id: ColumnId;
  label: string;
  dotClass: string;
}

interface DropIndicator {
  cardId: string;
  position: 'before' | 'after';
}

interface FlipTelemetry {
  movedCount: number;
  maxDistance: number;
}

const COLUMNS: readonly ColumnDef[] = [
  { id: 'backlog', label: '构思池 · Backlog', dotClass: 'col-backlog' },
  { id: 'in-progress', label: '开发中 · In Progress', dotClass: 'col-in-progress' },
  { id: 'shipped', label: '已发布 · Shipped', dotClass: 'col-shipped' },
] as const;

const COLUMN_ORDER: readonly ColumnId[] = ['backlog', 'in-progress', 'shipped'] as const;

const FILTER_PILLS: readonly FilterTag[] = ['全部', '着色器', '物理', 'UI', '音频'] as const;
const TAG_CYCLE: readonly TaskTag[] = ['UI', '着色器', '物理', '音频'] as const;

const TAG_CLASS_MAP: Record<TaskTag, string> = {
  着色器: 'tag-shader',
  物理: 'tag-physics',
  UI: 'tag-ui',
  音频: 'tag-audio',
};

const INITIAL_TASKS: KanbanTask[] = [
  {
    id: 'task-201',
    code: 'MOT-201',
    title: 'GLSL 色散边界抗锯齿优化',
    note: '细化光线步进采样步长，收敛高对比视界边缘噪点',
    tag: '着色器',
    priority: '高优',
    column: 'backlog',
  },
  {
    id: 'task-202',
    code: 'MOT-202',
    title: '阻尼弹簧中断初速度继承',
    note: '拖拽释放瞬间注入真实指针动量，杜绝轨迹突兀折返',
    tag: '物理',
    priority: '常规',
    column: 'backlog',
  },
  {
    id: 'task-203',
    code: 'MOT-203',
    title: 'Web Audio 触感微瞬态点击音',
    note: '合成 18ms 短包络机械咔嗒声，增强高频微交互反馈',
    tag: '音频',
    priority: '常规',
    column: 'backlog',
  },
  {
    id: 'task-204',
    code: 'MOT-204',
    title: 'FLIP 跨列布局测量引擎',
    note: 'useLayoutEffect 批量读写 Rect，translate3d 零重排过渡',
    tag: 'UI',
    priority: '高优',
    column: 'in-progress',
  },
  {
    id: 'task-205',
    code: 'MOT-205',
    title: '流体烟雾离屏 FBO 半分辨迭代',
    note: '将压力泊松求解降至 0.5x 缓冲，释放 40% 片元带宽',
    tag: '着色器',
    priority: '高优',
    column: 'in-progress',
  },
  {
    id: 'task-206',
    code: 'MOT-206',
    title: 'Verlet 布料阵风噪声场调制',
    note: '为可撕裂织物顶点叠加时间演化的二维风力扰动',
    tag: '物理',
    priority: '常规',
    column: 'in-progress',
  },
  {
    id: 'task-207',
    code: 'MOT-207',
    title: 'Clip-Path 胶囊标签像素级反色',
    note: '双层同步裁切消除过渡期文字边缘串色与抖动伪影',
    tag: 'UI',
    priority: '常规',
    column: 'shipped',
  },
  {
    id: 'task-208',
    code: 'MOT-208',
    title: '五声音阶 FFT 极坐标丝带频谱',
    note: '60fps AnalyserNode 频段插值与柔和余辉混合渲染',
    tag: '音频',
    priority: '高优',
    column: 'shipped',
  },
];

const FLIP_EASING = 'cubic-bezier(0.23, 1, 0.32, 1)';
const FLIP_DURATION_MS = 360;

export function FlipKanban() {
  const [tasks, setTasks] = useState<KanbanTask[]>(INITIAL_TASKS);
  const [activeFilter, setActiveFilter] = useState<FilterTag>('全部');
  const [newTitle, setNewTitle] = useState('');
  const [newTag, setNewTag] = useState<TaskTag>('UI');
  const [newPriority, setNewPriority] = useState<Priority>('高优');

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<ColumnId | null>(null);
  const [dropIndicator, setDropIndicator] = useState<DropIndicator | null>(null);
  const [telemetry, setTelemetry] = useState<FlipTelemetry>({
    movedCount: 0,
    maxDistance: 0,
  });

  const nextCodeRef = useRef(209);
  const cardElsRef = useRef<Map<string, HTMLElement>>(new Map());
  const prevRectsRef = useRef<Map<string, DOMRect>>(new Map());
  const cleanupTimersRef = useRef<Map<string, number>>(new Map());
  const shouldAnimateRef = useRef(false);

  // FIRST: capture every mounted card's current on-screen visual rect before state updates
  const captureFirstRects = () => {
    const rects = new Map<string, DOMRect>();
    cardElsRef.current.forEach((el, id) => {
      rects.set(id, el.getBoundingClientRect());
    });
    prevRectsRef.current = rects;
    shouldAnimateRef.current = true;
  };

  // LAST -> INVERT -> PLAY synchronously before browser paint
  useLayoutEffect(() => {
    if (!shouldAnimateRef.current) return;
    shouldAnimateRef.current = false;

    const prevRects = prevRectsRef.current;
    prevRectsRef.current = new Map();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    const mountedCards: Array<{ id: string; el: HTMLElement }> = [];
    cardElsRef.current.forEach((el, id) => {
      mountedCards.push({ id, el });
    });

    if (mountedCards.length === 0) return;

    // 1. Clear active inline transforms so we measure accurate LAST layout boxes
    for (const { id, el } of mountedCards) {
      const existingTimer = cleanupTimersRef.current.get(id);
      if (existingTimer !== undefined) {
        window.clearTimeout(existingTimer);
        cleanupTimersRef.current.delete(id);
      }
      el.style.transition = 'none';
      el.style.transform = '';
      el.style.opacity = '';
      el.classList.remove('is-flipping');
    }

    // 2. LAST: batch-read all new rects before writing any styles (no layout thrashing)
    const animations: Array<{
      id: string;
      el: HTMLElement;
      dx: number;
      dy: number;
      distance: number;
      entering: boolean;
    }> = [];

    for (const { id, el } of mountedCards) {
      const prev = prevRects.get(id);
      const next = el.getBoundingClientRect();
      if (prev) {
        const dx = prev.left - next.left;
        const dy = prev.top - next.top;
        const distance = Math.hypot(dx, dy);
        if (distance > 0.75) {
          animations.push({ id, el, dx, dy, distance, entering: false });
        }
      } else {
        animations.push({ id, el, dx: 0, dy: 14, distance: 14, entering: true });
      }
    }

    if (animations.length === 0) return;

    // 3. INVERT: shift cards back to their FIRST visual coordinates on the GPU
    let maxDist = 0;
    for (const item of animations) {
      if (item.distance > maxDist) maxDist = item.distance;
      item.el.style.willChange = 'transform';
      if (item.entering) {
        item.el.style.transform = 'translate3d(0, 14px, 0) scale(0.97)';
        item.el.style.opacity = '0';
      } else {
        item.el.style.transform = `translate3d(${item.dx.toFixed(2)}px, ${item.dy.toFixed(2)}px, 0)`;
        item.el.classList.add('is-flipping');
      }
    }

    // Commit inverted state with a single synchronous reflow
    void document.body.offsetHeight;

    // 4. PLAY: transition GPU transform smoothly to identity
    for (const item of animations) {
      item.el.style.transition = item.entering
        ? `transform ${FLIP_DURATION_MS}ms ${FLIP_EASING}, opacity 240ms ease`
        : `transform ${FLIP_DURATION_MS}ms ${FLIP_EASING}`;
      item.el.style.transform = 'translate3d(0, 0, 0)';
      if (item.entering) {
        item.el.style.opacity = '1';
      }

      const timer = window.setTimeout(() => {
        item.el.style.transition = '';
        item.el.style.transform = '';
        item.el.style.opacity = '';
        item.el.style.willChange = '';
        item.el.classList.remove('is-flipping');
        cleanupTimersRef.current.delete(item.id);
      }, FLIP_DURATION_MS + 40);

      cleanupTimersRef.current.set(item.id, timer);
    }

    setTelemetry({
      movedCount: animations.length,
      maxDistance: Math.round(maxDist),
    });
  }, [tasks, activeFilter]);

  useLayoutEffect(() => {
    const timers = cleanupTimersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const registerCardEl = (id: string) => (el: HTMLElement | null) => {
    if (el) {
      cardElsRef.current.set(id, el);
    } else {
      cardElsRef.current.delete(id);
    }
  };

  const handleFilterChange = (tag: FilterTag) => {
    if (tag === activeFilter) return;
    captureFirstRects();
    setActiveFilter(tag);
    if (tag !== '全部') {
      setNewTag(tag);
    }
  };

  const moveCardByStep = (taskId: string, delta: -1 | 1) => {
    const current = tasks.find((t) => t.id === taskId);
    if (!current) return;
    const currentIdx = COLUMN_ORDER.indexOf(current.column);
    const targetIdx = currentIdx + delta;
    if (targetIdx < 0 || targetIdx >= COLUMN_ORDER.length) return;
    const targetCol = COLUMN_ORDER[targetIdx];

    captureFirstRects();
    setTasks((prev) => {
      const target = prev.find((t) => t.id === taskId);
      if (!target) return prev;
      const rest = prev.filter((t) => t.id !== taskId);
      return [{ ...target, column: targetCol }, ...rest];
    });
  };

  const moveCardToTarget = (
    draggedId: string,
    targetColumn: ColumnId,
    indicator: DropIndicator | null
  ) => {
    captureFirstRects();
    setTasks((prev) => {
      const dragged = prev.find((t) => t.id === draggedId);
      if (!dragged) return prev;

      const updated: KanbanTask = { ...dragged, column: targetColumn };
      const withoutDragged = prev.filter((t) => t.id !== draggedId);

      if (indicator && indicator.cardId !== draggedId) {
        const targetIdx = withoutDragged.findIndex((t) => t.id === indicator.cardId);
        if (targetIdx !== -1) {
          const insertIdx = indicator.position === 'before' ? targetIdx : targetIdx + 1;
          const next = [...withoutDragged];
          next.splice(insertIdx, 0, updated);
          return next;
        }
      }

      return [...withoutDragged, updated];
    });
  };

  const handleShuffle = () => {
    captureFirstRects();
    setTasks((prev) => {
      const copy = [...prev];
      // Fisher-Yates shuffle order
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = copy[i];
        copy[i] = copy[j];
        copy[j] = tmp;
      }
      // Reassign columns evenly while ensuring cards visibly travel across columns
      return copy.map((task, idx) => {
        const shiftedCol = COLUMN_ORDER[(idx + Math.floor(Math.random() * 2) + 1) % COLUMN_ORDER.length];
        return { ...task, column: shiftedCol };
      });
    });
  };

  const handleReset = () => {
    captureFirstRects();
    setActiveFilter('全部');
    setTasks(INITIAL_TASKS);
  };

  const handleAddTask = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;

    const codeNum = nextCodeRef.current;
    nextCodeRef.current += 1;

    const assignedTag: TaskTag = activeFilter === '全部' ? newTag : activeFilter;
    const created: KanbanTask = {
      id: `task-${codeNum}-${Date.now()}`,
      code: `MOT-${codeNum}`,
      title: trimmed,
      note: '实时新建卡片 · 可直接拖拽跨列或点击左右箭头体验 FLIP 滑移',
      tag: assignedTag,
      priority: newPriority,
      column: 'backlog',
    };

    captureFirstRects();
    setTasks((prev) => [created, ...prev]);
    setNewTitle('');
  };

  const cycleNewTag = () => {
    const idx = TAG_CYCLE.indexOf(newTag);
    const next = TAG_CYCLE[(idx + 1) % TAG_CYCLE.length];
    setNewTag(next);
  };

  // HTML5 Drag & Drop handlers
  const handleDragStart = (e: DragEvent<HTMLElement>, taskId: string) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', taskId);
    setDraggingId(taskId);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverCol(null);
    setDropIndicator(null);
  };

  const handleColumnDragOver = (e: DragEvent<HTMLDivElement>, colId: ColumnId) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverCol !== colId) {
      setDragOverCol(colId);
    }
    if (dropIndicator !== null) {
      setDropIndicator(null);
    }
  };

  const handleCardDragOver = (
    e: DragEvent<HTMLElement>,
    targetCardId: string,
    colId: ColumnId
  ) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';

    if (dragOverCol !== colId) {
      setDragOverCol(colId);
    }
    if (draggingId === targetCardId) {
      setDropIndicator(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const position: 'before' | 'after' =
      e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';

    if (
      !dropIndicator ||
      dropIndicator.cardId !== targetCardId ||
      dropIndicator.position !== position
    ) {
      setDropIndicator({ cardId: targetCardId, position });
    }
  };

  const handleColumnDrop = (e: DragEvent<HTMLDivElement>, colId: ColumnId) => {
    e.preventDefault();
    const droppedId = draggingId ?? e.dataTransfer.getData('text/plain');
    if (droppedId) {
      moveCardToTarget(droppedId, colId, dropIndicator);
    }
    setDraggingId(null);
    setDragOverCol(null);
    setDropIndicator(null);
  };

  const visibleTasks =
    activeFilter === '全部' ? tasks : tasks.filter((t) => t.tag === activeFilter);

  return (
    <section id="kanban" className="kanban-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 20 / FLIP 布局动画与拖拽工作台 · TACTILE FLIP KANBAN
            </div>
            <h2 className="specimen-title">
              丝滑 FLIP 交互看板 <span className="serif-italic">FLIP Kanban</span>
            </h2>
          </div>
          <p className="specimen-desc">
            纯原生 React + <code>useLayoutEffect</code> 实现真实 FLIP（First · Last · Invert · Play）布局引擎：拖拽卡片、跨列快移、标签筛选或随机洗牌时，批量测量几何位移并以 <code>translate3d</code> 零重排滑入新坐标。
          </p>
        </div>

        {/* Filter pills + Shuffle / Telemetry controls */}
        <div className="kanban-toolbar">
          <div className="kanban-filter-group">
            <div className="mode-pills" role="tablist" aria-label="按技术标签筛选卡片">
              {FILTER_PILLS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  role="tab"
                  aria-selected={activeFilter === tag}
                  className={`mode-pill ${activeFilter === tag ? 'active' : ''}`}
                  onClick={() => handleFilterChange(tag)}
                >
                  {tag}
                </button>
              ))}
            </div>

            <div className="kanban-telemetry-pill" aria-live="polite">
              <span className="kanban-telemetry-dot" />
              <span>
                FLIP <strong>{telemetry.movedCount}</strong> 卡 · MAX Δ{' '}
                <strong>{telemetry.maxDistance}px</strong> · 360ms GPU
              </span>
            </div>
          </div>

          <div className="kanban-actions-group">
            <button
              type="button"
              className="shockwave-btn"
              onClick={handleShuffle}
            >
              <Shuffle size={13} />
              随机重排洗牌
            </button>
            <button
              type="button"
              className="dock-icon-btn"
              onClick={handleReset}
            >
              <RotateCcw size={13} />
              重置看板
            </button>
          </div>
        </div>

        {/* Inline quick task composer */}
        <form className="kanban-composer" onSubmit={handleAddTask}>
          <div className="kanban-composer-input-wrap">
            <Plus size={15} className="kanban-composer-plus" />
            <input
              type="text"
              className="kanban-composer-input"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="+ 新建任务卡片（输入标题回车，立即置入构思池并支持拖拽）"
              aria-label="新建任务卡片标题"
              maxLength={48}
            />
          </div>

          <div className="kanban-composer-controls">
            <button
              type="button"
              className="kanban-composer-chip"
              onClick={cycleNewTag}
              title="切换新建卡片标签"
            >
              标签：{activeFilter === '全部' ? newTag : activeFilter}
            </button>

            <button
              type="button"
              className={`kanban-composer-chip ${newPriority === '高优' ? 'is-high' : ''}`}
              onClick={() => setNewPriority((p) => (p === '高优' ? '常规' : '高优'))}
              title="切换新建卡片优先级"
            >
              <span
                className={`kanban-priority-dot ${
                  newPriority === '高优' ? 'priority-high' : 'priority-normal'
                }`}
              />
              {newPriority}
            </button>

            <button
              type="submit"
              className="dock-icon-btn kanban-add-btn"
              disabled={newTitle.trim().length === 0}
            >
              <Plus size={13} />
              添加卡片
            </button>
          </div>
        </form>

        {/* 3-Column FLIP Kanban Board */}
        <div className="kanban-board">
          {COLUMNS.map((col, colIndex) => {
            const colTasks = visibleTasks.filter((t) => t.column === col.id);
            const totalInCol = tasks.filter((t) => t.column === col.id).length;
            const isDropOver = dragOverCol === col.id;

            return (
              <div
                key={col.id}
                className={`kanban-column ${isDropOver ? 'is-drop-over' : ''}`}
                onDragOver={(e) => handleColumnDragOver(e, col.id)}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDragOverCol((prev) => (prev === col.id ? null : prev));
                    setDropIndicator(null);
                  }
                }}
                onDrop={(e) => handleColumnDrop(e, col.id)}
              >
                <div className="kanban-col-header">
                  <div className="kanban-col-title-wrap">
                    <span className={`kanban-col-dot ${col.dotClass}`} />
                    <h3 className="kanban-col-title">{col.label}</h3>
                  </div>
                  <span className="kanban-col-count" title="当前显示 / 列总计">
                    {activeFilter === '全部' ? colTasks.length : `${colTasks.length}/${totalInCol}`}
                  </span>
                </div>

                <div className="kanban-col-list">
                  {colTasks.length === 0 ? (
                    <div className="kanban-empty-slot">
                      <span>暂无匹配卡片</span>
                      <span>将任意任务拖拽至此列</span>
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const isDragging = draggingId === task.id;
                      const isDropBefore =
                        dropIndicator?.cardId === task.id &&
                        dropIndicator.position === 'before';
                      const isDropAfter =
                        dropIndicator?.cardId === task.id &&
                        dropIndicator.position === 'after';

                      return (
                        <article
                          key={task.id}
                          ref={registerCardEl(task.id)}
                          draggable
                          className={[
                            'kanban-card',
                            isDragging ? 'is-dragging' : '',
                            isDropBefore ? 'is-drop-before' : '',
                            isDropAfter ? 'is-drop-after' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          onDragStart={(e) => handleDragStart(e, task.id)}
                          onDragEnd={handleDragEnd}
                          onDragOver={(e) => handleCardDragOver(e, task.id, col.id)}
                        >
                          <div className="kanban-card-top">
                            <span className="kanban-card-id-row">
                              <GripVertical size={13} className="kanban-grip" />
                              <span>{task.code}</span>
                            </span>

                            <span className="kanban-priority">
                              <span
                                className={`kanban-priority-dot ${
                                  task.priority === '高优'
                                    ? 'priority-high'
                                    : 'priority-normal'
                                }`}
                              />
                              {task.priority}
                            </span>
                          </div>

                          <h4 className="kanban-card-title">{task.title}</h4>
                          <p className="kanban-card-note">{task.note}</p>

                          <div className="kanban-card-footer">
                            <span className={`kanban-tag ${TAG_CLASS_MAP[task.tag]}`}>
                              <span className="kanban-tag-dot" />
                              {task.tag}
                            </span>

                            <div className="kanban-card-actions">
                              <button
                                type="button"
                                className="kanban-move-btn"
                                disabled={colIndex === 0}
                                onClick={() => moveCardByStep(task.id, -1)}
                                aria-label={`将 ${task.title} 左移一列`}
                                title="左移一列"
                              >
                                <ArrowLeft size={11} />
                                左移
                              </button>
                              <button
                                type="button"
                                className="kanban-move-btn"
                                disabled={colIndex === COLUMNS.length - 1}
                                onClick={() => moveCardByStep(task.id, 1)}
                                aria-label={`将 ${task.title} 右移一列`}
                                title="右移一列"
                              >
                                右移
                                <ArrowRight size={11} />
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="kanban-hint-strip">
          <span>
            交互提示：拖拽任意卡片跨列 / 同列排序，或点击卡片底部「左移 / 右移」观察同步 FLIP 位移轨迹
          </span>
          <span>CURVE: cubic-bezier(0.23, 1, 0.32, 1) · 360ms · PURE GPU TRANSFORM</span>
        </div>
      </div>
    </section>
  );
}
