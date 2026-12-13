import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, MouseEvent, PointerEvent } from 'react';
import {
  AlignCenter,
  Compass,
  Copy,
  Crosshair,
  Download,
  Grid3x3,
  Maximize2,
  MousePointerClick,
  Pipette,
  SquarePlus,
  Terminal,
  Trash2,
  Undo2,
} from 'lucide-react';
import './RadialMenu.css';

interface SectorDef {
  id: string;
  label: string;
  shortcut: string;
  accent: string;
  fillActive: string;
  Icon: typeof SquarePlus;
}

interface MenuSession {
  x: number;
  y: number;
  rawX: number;
  rawY: number;
  pinned: boolean;
  openSeq: number;
}

interface SpatialRipple {
  id: number;
  x: number;
  y: number;
  label: string;
  color: string;
}

interface CommandLogEntry {
  id: number;
  sectorId: string;
  label: string;
  shortcut: string;
  accent: string;
  timestamp: string;
  x: number;
  y: number;
  gesture: '点击' | '松手触发' | '演示';
}

const SECTORS: readonly SectorDef[] = [
  {
    id: 'new-artboard',
    label: '新建画板',
    shortcut: 'N',
    accent: '#38bdf8',
    fillActive: 'rgba(56, 189, 248, 0.24)',
    Icon: SquarePlus,
  },
  {
    id: 'eyedropper',
    label: '吸色工具',
    shortcut: 'I',
    accent: '#f59e0b',
    fillActive: 'rgba(245, 158, 11, 0.24)',
    Icon: Pipette,
  },
  {
    id: 'export-png',
    label: '导出 PNG',
    shortcut: 'E',
    accent: '#10b981',
    fillActive: 'rgba(16, 185, 129, 0.24)',
    Icon: Download,
  },
  {
    id: 'toggle-grid',
    label: '切换网格',
    shortcut: 'G',
    accent: '#38bdf8',
    fillActive: 'rgba(56, 189, 248, 0.24)',
    Icon: Grid3x3,
  },
  {
    id: 'align-center',
    label: '对齐居中',
    shortcut: 'C',
    accent: '#ff5b37',
    fillActive: 'rgba(255, 91, 55, 0.24)',
    Icon: AlignCenter,
  },
  {
    id: 'copy-style',
    label: '复制样式',
    shortcut: 'S',
    accent: '#f59e0b',
    fillActive: 'rgba(245, 158, 11, 0.24)',
    Icon: Copy,
  },
  {
    id: 'undo',
    label: '撤销操作',
    shortcut: 'Z',
    accent: '#ff5b37',
    fillActive: 'rgba(255, 91, 55, 0.24)',
    Icon: Undo2,
  },
  {
    id: 'fullscreen',
    label: '全屏预览',
    shortcut: 'F',
    accent: '#10b981',
    fillActive: 'rgba(16, 185, 129, 0.24)',
    Icon: Maximize2,
  },
] as const;

const R_IN = 52;
const R_OUT = 142;
const R_LABEL = 98;
const DEADZONE_RADIUS = 30;
const EDGE_PADDING = 152;
const POP_DISTANCE = 9;

function polarToXY(radius: number, angleDeg: number): { x: number; y: number } {
  const rad = (angleDeg * Math.PI) / 180;
  return {
    x: Math.cos(rad) * radius,
    y: Math.sin(rad) * radius,
  };
}

function describeAnnularSector(
  rIn: number,
  rOut: number,
  startDeg: number,
  endDeg: number
): string {
  const p1 = polarToXY(rOut, startDeg);
  const p2 = polarToXY(rOut, endDeg);
  const p3 = polarToXY(rIn, endDeg);
  const p4 = polarToXY(rIn, startDeg);
  return [
    `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    `A ${rOut} ${rOut} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`,
    `L ${p3.x.toFixed(2)} ${p3.y.toFixed(2)}`,
    `A ${rIn} ${rIn} 0 0 0 ${p4.x.toFixed(2)} ${p4.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function describeOuterArc(radius: number, startDeg: number, endDeg: number): string {
  const p1 = polarToXY(radius, startDeg);
  const p2 = polarToXY(radius, endDeg);
  return `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${radius} ${radius} 0 0 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
}

// Precompute static geometry for all 8 sectors
const SECTOR_GEOMETRY = SECTORS.map((_, idx) => {
  const midDeg = -90 + idx * 45;
  const gapHalf = 1.25;
  const startDeg = midDeg - 22.5 + gapHalf;
  const endDeg = midDeg + 22.5 - gapHalf;
  const midRad = (midDeg * Math.PI) / 180;
  const labelPos = polarToXY(R_LABEL, midDeg);
  return {
    midDeg,
    path: describeAnnularSector(R_IN, R_OUT, startDeg, endDeg),
    outerArc: describeOuterArc(R_OUT - 2, startDeg + 2, endDeg - 2),
    labelX: labelPos.x,
    labelY: labelPos.y,
    popX: Math.cos(midRad) * POP_DISTANCE,
    popY: Math.sin(midRad) * POP_DISTANCE,
  };
});

function computeSectorFromVector(dx: number, dy: number): number | null {
  const dist = Math.hypot(dx, dy);
  if (dist < DEADZONE_RADIUS) return null;
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const normalized = (((angleDeg + 112.5) % 360) + 360) % 360;
  return Math.floor(normalized / 45) % SECTORS.length;
}

function formatNowTimestamp(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const ms = String(d.getMilliseconds()).padStart(3, '0').slice(0, 2);
  return `${hh}:${mm}:${ss}.${ms}`;
}

export function RadialMenu() {
  const stageRef = useRef<HTMLDivElement>(null);

  const [menu, setMenu] = useState<MenuSession | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [pointerAngleDeg, setPointerAngleDeg] = useState<number | null>(null);
  const [ripples, setRipples] = useState<SpatialRipple[]>([]);
  const [logs, setLogs] = useState<CommandLogEntry[]>([]);
  const [blueprintGrid, setBlueprintGrid] = useState(false);
  const [flashPulse, setFlashPulse] = useState(false);

  const openSeqRef = useRef(0);
  const nextIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);

  // Pointer press-sweep-release tracking refs
  const isPressingRef = useRef(false);
  const draggedOutRef = useRef(false);
  const menuRef = useRef<MenuSession | null>(null);
  const hoveredIdxRef = useRef<number | null>(null);

  menuRef.current = menu;
  hoveredIdxRef.current = hoveredIdx;

  const scheduleTimer = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(() => {
      timersRef.current = timersRef.current.filter((t) => t !== id);
      fn();
    }, delayMs);
    timersRef.current.push(id);
  }, []);

  // Cleanup all timers on unmount
  useEffect(() => {
    return () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };
  }, []);

  const spawnRipple = useCallback(
    (x: number, y: number, label: string, color: string) => {
      const id = nextIdRef.current++;
      setRipples((prev) => [...prev.slice(-4), { id, x, y, label, color }]);
      scheduleTimer(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 780);
    },
    [scheduleTimer]
  );

  const executeSector = useCallback(
    (idx: number, session: MenuSession, gesture: CommandLogEntry['gesture']) => {
      const sector = SECTORS[idx];
      if (!sector) return;

      const entry: CommandLogEntry = {
        id: nextIdRef.current++,
        sectorId: sector.id,
        label: sector.label,
        shortcut: sector.shortcut,
        accent: sector.accent,
        timestamp: formatNowTimestamp(),
        x: Math.round(session.rawX),
        y: Math.round(session.rawY),
        gesture,
      };

      setLogs((prev) => [entry, ...prev].slice(0, 24));
      spawnRipple(session.rawX, session.rawY, sector.label, sector.accent);

      if (sector.id === 'toggle-grid') {
        setBlueprintGrid((g) => !g);
      }

      if (session.pinned) {
        setFlashPulse(true);
        scheduleTimer(() => setFlashPulse(false), 260);
      } else {
        setMenu(null);
        setHoveredIdx(null);
        setPointerAngleDeg(null);
      }
    },
    [scheduleTimer, spawnRipple]
  );

  const openMenuAt = useCallback((rawX: number, rawY: number, pinned: boolean) => {
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const padX = Math.min(EDGE_PADDING, rect.width * 0.45);
    const padY = Math.min(EDGE_PADDING, rect.height * 0.45);
    const clampedX = Math.max(padX, Math.min(rect.width - padX, rawX));
    const clampedY = Math.max(padY, Math.min(rect.height - padY, rawY));

    openSeqRef.current += 1;
    setHoveredIdx(null);
    setPointerAngleDeg(null);
    setMenu({
      x: clampedX,
      y: clampedY,
      rawX,
      rawY,
      pinned,
      openSeq: openSeqRef.current,
    });
  }, []);

  const updateHoverFromClient = useCallback((clientX: number, clientY: number) => {
    const stage = stageRef.current;
    const curMenu = menuRef.current;
    if (!stage || !curMenu) return;

    const rect = stage.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const dx = px - curMenu.x;
    const dy = py - curMenu.y;

    const idx = computeSectorFromVector(dx, dy);
    if (idx !== null && isPressingRef.current) {
      draggedOutRef.current = true;
    }

    setHoveredIdx(idx);
    if (Math.hypot(dx, dy) >= DEADZONE_RADIUS) {
      setPointerAngleDeg((Math.atan2(dy, dx) * 180) / Math.PI);
    } else {
      setPointerAngleDeg(null);
    }
  }, []);

  // Global Escape & press-release listeners
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && menuRef.current) {
        setMenu(null);
        setHoveredIdx(null);
        setPointerAngleDeg(null);
        isPressingRef.current = false;
      }
    };

    const handleWindowPointerMove = (e: globalThis.PointerEvent) => {
      if (!isPressingRef.current || !menuRef.current) return;
      updateHoverFromClient(e.clientX, e.clientY);
    };

    const handleWindowPointerUp = () => {
      if (!isPressingRef.current) return;
      isPressingRef.current = false;

      const curMenu = menuRef.current;
      const curIdx = hoveredIdxRef.current;
      if (curMenu && draggedOutRef.current && curIdx !== null) {
        executeSector(curIdx, curMenu, '松手触发');
      }
      draggedOutRef.current = false;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('pointermove', handleWindowPointerMove);
    window.addEventListener('pointerup', handleWindowPointerUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointermove', handleWindowPointerMove);
      window.removeEventListener('pointerup', handleWindowPointerUp);
    };
  }, [executeSector, updateHoverFromClient]);

  const handleStagePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    // Support both left-click (0) and right-click (2)
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();

    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const rawX = e.clientX - rect.left;
    const rawY = e.clientY - rect.top;

    // Right-click always opens/repositions fresh at pointer
    if (e.button === 2) {
      isPressingRef.current = true;
      draggedOutRef.current = false;
      openMenuAt(rawX, rawY, false);
      return;
    }

    // Left-click when menu is already open
    if (menu) {
      const dx = rawX - menu.x;
      const dy = rawY - menu.y;
      const idx = computeSectorFromVector(dx, dy);

      if (idx !== null) {
        executeSector(idx, menu, menu.pinned ? '演示' : '点击');
        return;
      }

      // Clicking center hub dismisses the menu
      setMenu(null);
      setHoveredIdx(null);
      setPointerAngleDeg(null);
      return;
    }

    // Left-click on empty arena opens radial pie menu right at pointer
    isPressingRef.current = true;
    draggedOutRef.current = false;
    openMenuAt(rawX, rawY, false);
  };

  const handleStagePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!menu) return;
    updateHoverFromClient(e.clientX, e.clientY);
  };

  const handleStagePointerLeave = () => {
    if (menu && !isPressingRef.current) {
      setHoveredIdx(null);
      setPointerAngleDeg(null);
    }
  };

  const handleStageContextMenu = (e: MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const handleTogglePinnedDemo = () => {
    if (menu?.pinned) {
      setMenu(null);
      setHoveredIdx(null);
      setPointerAngleDeg(null);
      return;
    }
    const stage = stageRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    openMenuAt(rect.width / 2, rect.height / 2, true);
  };

  const activeSector = hoveredIdx !== null ? SECTORS[hoveredIdx] : null;
  const ActiveIcon = activeSector?.Icon ?? Compass;

  // Direction indicator vector on hub rim
  const hubDirPoint =
    pointerAngleDeg !== null ? polarToXY(46, pointerAngleDeg) : null;

  return (
    <section id="radial" className="radial-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 38 / Blender 级径向快捷轮盘 · RADIAL PIE MENU
            </div>
            <h2 className="specimen-title">
              径向星盘快捷轮盘 <span className="serif-italic">Radial Pie Menu</span>
            </h2>
          </div>
          <p className="specimen-desc">
            灵感源自 Blender 与专业 DCC 软件的零位移径向指令轮盘：在暗色点阵画布任意处左键或右键唤出，轻扫方向即磁吸高亮对应扇区，点击或松手瞬间执行并记录空间坐标。
          </p>
        </div>

        <div className="radial-toolbar">
          <div className="radial-toolbar-left">
            <button
              type="button"
              className={`radial-demo-btn ${menu?.pinned ? 'active' : ''}`}
              onClick={handleTogglePinnedDemo}
              aria-pressed={Boolean(menu?.pinned)}
            >
              <Crosshair size={14} />
              居中固定演示轮盘
            </button>

            <span className="radial-hint-pill">
              <MousePointerClick size={12} color="var(--accent-cyan)" />
              支持「左键/右键点击唤出 → 扫动选择」或「按住拖向扇区 → 松手即执行」
            </span>
          </div>

          <span className="radial-hint-pill">
            ESC 取消 · 网格模式：{blueprintGrid ? '蓝图线框' : '星尘点阵'}
          </span>
        </div>

        <div className="radial-arena-grid">
          {/* Interactive Dark Dot-Grid Studio Arena */}
          <div
            ref={stageRef}
            className={[
              'radial-stage',
              blueprintGrid ? 'is-blueprint' : '',
              menu ? 'is-open' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            role="application"
            aria-label="径向星盘交互舞台：点击或右键任意位置唤出 8 扇区指令轮盘"
            onPointerDown={handleStagePointerDown}
            onPointerMove={handleStagePointerMove}
            onPointerLeave={handleStagePointerLeave}
            onContextMenu={handleStageContextMenu}
          >
            <div className="radial-stage-hud-top">
              <span className="radial-hud-chip">
                <span className="radial-hud-dot" />
                STUDIO ARENA · 8-SECTOR PIE
              </span>
              <span className="radial-hud-chip">
                {activeSector
                  ? `LOCKED: ${activeSector.label} [${activeSector.shortcut}]`
                  : menu
                    ? 'SWEEP OUTWARD TO SELECT'
                    : 'CLICK OR RIGHT-CLICK ANYWHERE'}
              </span>
            </div>

            <div className="radial-stage-empty-cue">
              <div className="radial-cue-ring">
                <Compass size={26} />
              </div>
              <div className="radial-cue-title">在暗色画布任意位置点击或右键唤出星盘</div>
              <div className="radial-cue-sub">
                移动光标向 8 个方位任意轻扫触发磁吸弹簧展开；也可点击上方「居中固定演示轮盘」立即常驻检视
              </div>
            </div>

            {/* Spatial execution ripples at trigger point */}
            {ripples.map((r) => (
              <div
                key={r.id}
                className="radial-ripple-anchor"
                style={
                  {
                    left: `${r.x}px`,
                    top: `${r.y}px`,
                    '--ripple-color': r.color,
                  } as CSSProperties
                }
                aria-hidden="true"
              >
                <div className="radial-ripple-ring" />
                <div className="radial-ripple-tag">{r.label}</div>
              </div>
            ))}

            {/* 8-Sector SVG + CSS Origin-Aware Radial Pie Menu */}
            {menu && (
              <div
                key={menu.openSeq}
                className="radial-pie-anchor"
                style={{ left: `${menu.x}px`, top: `${menu.y}px` }}
                aria-live="polite"
              >
                <div className={`radial-pie-shell ${flashPulse ? 'is-flash' : ''}`}>
                  <svg
                    className="radial-pie-svg"
                    viewBox="-170 -170 340 340"
                    aria-hidden="true"
                  >
                    {/* Subtle outer compass hairline ring */}
                    <circle
                      cx={0}
                      cy={0}
                      r={R_OUT + 10}
                      fill="none"
                      stroke="rgba(255, 255, 255, 0.08)"
                      strokeDasharray="3 6"
                      strokeWidth={1}
                    />

                    {/* 8 Annular Wedges */}
                    {SECTORS.map((sector, idx) => {
                      const geo = SECTOR_GEOMETRY[idx];
                      const isActive = hoveredIdx === idx;
                      return (
                        <g
                          key={sector.id}
                          className={`radial-wedge-group ${isActive ? 'is-active' : ''}`}
                          style={
                            {
                              '--wedge-accent': sector.accent,
                              '--wedge-fill-active': sector.fillActive,
                              transform: isActive
                                ? `translate(${geo.popX.toFixed(2)}px, ${geo.popY.toFixed(2)}px)`
                                : 'translate(0px, 0px)',
                            } as CSSProperties
                          }
                        >
                          <path d={geo.path} className="radial-wedge-path" />
                          <path d={geo.outerArc} className="radial-wedge-arc-accent" />
                        </g>
                      );
                    })}

                    {/* Live directional pointer needle on center hub rim */}
                    {hubDirPoint && activeSector && (
                      <circle
                        cx={hubDirPoint.x}
                        cy={hubDirPoint.y}
                        r={3.8}
                        fill={activeSector.accent}
                      />
                    )}
                  </svg>

                  {/* Crisp HTML labels & Lucide icons synced to wedge geometry */}
                  <div className="radial-wedge-labels">
                    {SECTORS.map((sector, idx) => {
                      const geo = SECTOR_GEOMETRY[idx];
                      const isActive = hoveredIdx === idx;
                      const SectorIcon = sector.Icon;
                      const tx = geo.labelX + (isActive ? geo.popX : 0);
                      const ty = geo.labelY + (isActive ? geo.popY : 0);

                      return (
                        <div
                          key={sector.id}
                          className={`radial-wedge-label ${isActive ? 'is-active' : ''}`}
                          style={
                            {
                              '--wedge-accent': sector.accent,
                              transform: `translate(-50%, -50%) translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0)`,
                            } as CSSProperties
                          }
                        >
                          <span className="radial-wedge-icon">
                            <SectorIcon size={16} strokeWidth={2.1} />
                          </span>
                          <span className="radial-wedge-text">{sector.label}</span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Center Hub showing live hovered icon & title */}
                  <div
                    className={`radial-hub ${activeSector ? 'is-active' : ''}`}
                    style={
                      activeSector
                        ? ({ '--hub-accent': activeSector.accent } as CSSProperties)
                        : undefined
                    }
                  >
                    <ActiveIcon
                      size={18}
                      color={activeSector ? activeSector.accent : 'var(--ink-secondary)'}
                    />
                    <span className="radial-hub-title">
                      {activeSector ? activeSector.label : '星盘指令'}
                    </span>
                    <span className="radial-hub-kbd">
                      {activeSector ? `KEY ${activeSector.shortcut}` : menu.pinned ? '演示中' : '中心取消'}
                    </span>
                  </div>
                </div>
              </div>
            )}

            <div className="radial-stage-hud-bottom">
              <span>
                {menu
                  ? `ORIGIN (${Math.round(menu.rawX)}, ${Math.round(menu.rawY)}) · DEADZONE ${DEADZONE_RADIUS}px`
                  : 'READY · VECTOR ANGLE QUANTIZATION 45° × 8'}
              </span>
              <span>8 COMMANDS · SVG + GPU SPRING</span>
            </div>
          </div>

          {/* Live Trigger Command Log Panel */}
          <aside className="radial-log-panel" aria-label="触发指令日志">
            <div className="radial-log-header">
              <div className="radial-log-title-wrap">
                <Terminal size={15} color="var(--accent-vermilion)" />
                <h3 className="radial-log-title">触发指令日志</h3>
                <span className="radial-log-count">{logs.length}</span>
              </div>

              {logs.length > 0 && (
                <button
                  type="button"
                  className="radial-clear-btn"
                  onClick={() => setLogs([])}
                >
                  <Trash2 size={11} />
                  清空
                </button>
              )}
            </div>

            {logs.length === 0 ? (
              <div className="radial-log-empty">
                <Crosshair size={20} color="var(--ink-muted)" />
                <div>
                  暂无触发记录
                  <br />
                  在左侧暗色画布任意处点击或右键唤出轮盘并触发任意指令
                </div>
              </div>
            ) : (
              <div className="radial-log-list" role="log" aria-live="polite">
                {logs.map((entry) => {
                  const matched = SECTORS.find((s) => s.id === entry.sectorId);
                  const EntryIcon = matched?.Icon ?? Compass;
                  return (
                    <div key={entry.id} className="radial-log-item">
                      <div className="radial-log-item-left">
                        <span
                          className="radial-log-icon"
                          style={{
                            borderColor: `${entry.accent}55`,
                            color: entry.accent,
                          }}
                        >
                          <EntryIcon size={14} />
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div className="radial-log-cmd">{entry.label}</div>
                          <div className="radial-log-coords">
                            ({entry.x}, {entry.y}) · {entry.gesture} · [{entry.shortcut}]
                          </div>
                        </div>
                      </div>
                      <span className="radial-log-time">{entry.timestamp}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="radial-log-footer">
              <span>PIE ENGINE v2.4</span>
              <span>{menu?.pinned ? 'PINNED DEMO' : 'DYNAMIC ORIGIN'}</span>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
