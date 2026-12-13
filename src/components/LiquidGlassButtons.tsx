import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Compass,
  Eye,
  Feather,
  Layers,
  Magnet,
  Sliders,
  Sparkles,
  Sun,
  Zap,
} from 'lucide-react';
import './LiquidGlassButtons.css';

type CSSVars = CSSProperties & Record<`--${string}`, string | number>;
type BackdropMode = 'aurora' | 'obsidian' | 'paper';
type BeamMode = 'vermilion' | 'cyan' | 'ivory';
type DeployState = 'idle' | 'loading' | 'success';

const BACKDROP_OPTIONS: ReadonlyArray<{ id: BackdropMode; label: string; tag: string }> = [
  { id: 'aurora', label: '极光彩绘流光', tag: 'AURORA' },
  { id: 'obsidian', label: '深空黑曜石网格', tag: 'OBSIDIAN' },
  { id: 'paper', label: '极简雾白纸面', tag: 'PAPER' },
];

const DOCK_ITEMS = [
  { id: 'light', label: '光效', code: 'LIGHT', Icon: Sun },
  { id: 'layers', label: '层次', code: 'LAYERS', Icon: Layers },
  { id: 'nav', label: '导航', code: 'NAV', Icon: Compass },
  { id: 'glass', label: '材质', code: 'GLASS', Icon: Sparkles },
] as const;

const BEAM_CYCLE: ReadonlyArray<{ id: BeamMode; label: string }> = [
  { id: 'vermilion', label: '焰橙' },
  { id: 'cyan', label: '极光青' },
  { id: 'ivory', label: '象牙白' },
];

export function LiquidGlassButtons() {
  const sectionRef = useRef<HTMLElement | null>(null);
  const inViewRef = useRef(true);

  // Showcase optical parameters
  const [backdrop, setBackdrop] = useState<BackdropMode>('aurora');
  const [glassBlur, setGlassBlur] = useState(18);
  const [specular, setSpecular] = useState(100);

  // 01. Liquid Glass Primary state
  const [glassClicks, setGlassClicks] = useState(0);
  const [glassOrb, setGlassOrb] = useState({ x: 50, y: 50, active: false });

  // 02. Liquid Glass Pill Dock state
  const [dockIdx, setDockIdx] = useState(1);

  // 03. Conic Shimmer Perimeter state
  const [beamIdx, setBeamIdx] = useState(0);

  // 04. Morphing Async CTA state
  const [deployState, setDeployState] = useState<DeployState>('idle');
  const deployTimersRef = useRef<number[]>([]);

  // 05. Dual-Layer Magnetic CTA refs & telemetry
  const magBtnRef = useRef<HTMLButtonElement | null>(null);
  const magInnerRef = useRef<HTMLSpanElement | null>(null);
  const magTargetRef = useRef({ x: 0, y: 0, pressed: false });
  const magCurrentRef = useRef({ x: 0, y: 0, vx: 0, vy: 0 });
  const magRafRef = useRef<number | null>(null);
  const [magReadout, setMagReadout] = useState('0, 0');

  // 06. Slot-Swap Typography state (supports click toggle on touch + hover on desktop)
  const [slotSwapped, setSlotSwapped] = useState(false);

  // 07. Tactile 3D Keycap state
  const [keyCount, setKeyCount] = useState(4);
  const [keyPressed, setKeyPressed] = useState(false);
  const [keyLedLit, setKeyLedLit] = useState(false);
  const keyLedTimerRef = useRef<number | null>(null);

  // 08. Cursor-Origin Ink Fill state
  const [inkFilled, setInkFilled] = useState(false);
  const [inkOrigin, setInkOrigin] = useState({ x: 50, y: 50, d: 280 });

  // IntersectionObserver to pause spring RAF when offscreen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          inViewRef.current = entry.isIntersecting;
        }
      },
      { threshold: 0.05 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
    };
  }, []);

  // Cleanup all timers & RAF on unmount
  useEffect(() => {
    return () => {
      for (const t of deployTimersRef.current) {
        window.clearTimeout(t);
      }
      deployTimersRef.current = [];
      if (keyLedTimerRef.current !== null) {
        window.clearTimeout(keyLedTimerRef.current);
      }
      if (magRafRef.current !== null) {
        window.cancelAnimationFrame(magRafRef.current);
      }
    };
  }, []);

  // Magnetic spring loop (runs on demand until settled, respects inViewRef)
  const ensureMagneticLoop = () => {
    if (magRafRef.current !== null) return;
    const step = () => {
      if (!inViewRef.current) {
        magRafRef.current = null;
        return;
      }
      const tgt = magTargetRef.current;
      const cur = magCurrentRef.current;
      const stiffness = 0.16;
      const damping = 0.72;

      cur.vx = (cur.vx + (tgt.x - cur.x) * stiffness) * damping;
      cur.vy = (cur.vy + (tgt.y - cur.y) * stiffness) * damping;
      cur.x += cur.vx;
      cur.y += cur.vy;

      const scale = tgt.pressed ? 0.965 : 1;
      if (magBtnRef.current) {
        magBtnRef.current.style.transform = `translate3d(${cur.x.toFixed(2)}px, ${cur.y.toFixed(2)}px, 0) scale(${scale})`;
      }
      if (magInnerRef.current) {
        // Differential parallax for inner typography
        magInnerRef.current.style.transform = `translate3d(${(cur.x * 0.42).toFixed(2)}px, ${(cur.y * 0.42).toFixed(2)}px, 0)`;
      }

      const settled =
        Math.abs(tgt.x - cur.x) < 0.08 &&
        Math.abs(tgt.y - cur.y) < 0.08 &&
        Math.abs(cur.vx) < 0.05 &&
        Math.abs(cur.vy) < 0.05;

      if (settled && !tgt.pressed && tgt.x === 0 && tgt.y === 0) {
        cur.x = 0;
        cur.y = 0;
        cur.vx = 0;
        cur.vy = 0;
        if (magBtnRef.current) {
          magBtnRef.current.style.transform = 'translate3d(0px, 0px, 0) scale(1)';
        }
        if (magInnerRef.current) {
          magInnerRef.current.style.transform = 'translate3d(0px, 0px, 0)';
        }
        magRafRef.current = null;
        return;
      }
      magRafRef.current = window.requestAnimationFrame(step);
    };
    magRafRef.current = window.requestAnimationFrame(step);
  };

  // Handlers: 01 Liquid Glass Primary
  const handleGlassMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.round(((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100);
    const y = Math.round(((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100);
    setGlassOrb({ x, y, active: true });
  };

  const handleGlassLeave = () => {
    setGlassOrb((prev) => ({ ...prev, active: false }));
  };

  // Handlers: 04 Morphing Async CTA
  const handleDeployClick = () => {
    if (deployState !== 'idle') return;
    setDeployState('loading');
    const t1 = window.setTimeout(() => {
      setDeployState('success');
      const t2 = window.setTimeout(() => {
        setDeployState('idle');
      }, 1750);
      deployTimersRef.current.push(t2);
    }, 1150);
    deployTimersRef.current.push(t1);
  };

  // Handlers: 05 Dual-Layer Magnetic CTA
  const handleMagneticMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const tx = Math.max(-16, Math.min(16, dx * 0.28));
    const ty = Math.max(-12, Math.min(12, dy * 0.3));
    magTargetRef.current.x = tx;
    magTargetRef.current.y = ty;
    setMagReadout(`${Math.round(tx)}, ${Math.round(ty)}`);
    ensureMagneticLoop();
  };

  const handleMagneticLeave = () => {
    magTargetRef.current.x = 0;
    magTargetRef.current.y = 0;
    magTargetRef.current.pressed = false;
    setMagReadout('0, 0');
    ensureMagneticLoop();
  };

  const handleMagneticDown = () => {
    magTargetRef.current.pressed = true;
    ensureMagneticLoop();
  };

  const handleMagneticUp = () => {
    magTargetRef.current.pressed = false;
    ensureMagneticLoop();
  };

  // Handlers: 07 Keycap Actuation
  const triggerKeycap = () => {
    setKeyCount((c) => c + 1);
    setKeyLedLit(true);
    if (keyLedTimerRef.current !== null) {
      window.clearTimeout(keyLedTimerRef.current);
    }
    keyLedTimerRef.current = window.setTimeout(() => {
      setKeyLedLit(false);
    }, 420);
  };

  // Handlers: 08 Cursor-Origin Ink Fill
  const updateInkCoords = (e: ReactMouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const d = Math.ceil(Math.hypot(rect.width, rect.height) * 2.15);
    setInkOrigin({ x, y, d });
  };

  const stageVars: CSSVars = {
    '--lgbtn-blur': `${glassBlur}px`,
    '--lgbtn-spec': (specular / 100).toFixed(2),
  };

  const activeDock = DOCK_ITEMS[dockIdx] ?? DOCK_ITEMS[0];
  const activeBeam = BEAM_CYCLE[beamIdx] ?? BEAM_CYCLE[0];

  const glassPrimaryVars: CSSVars = {
    '--mx': `${glassOrb.x}%`,
    '--my': `${glassOrb.y}%`,
    '--orb-alpha': glassOrb.active ? 1 : 0,
  };

  const inkVars: CSSVars = {
    '--ix': `${inkOrigin.x}px`,
    '--iy': `${inkOrigin.y}px`,
    '--id': `${inkOrigin.d}px`,
  };

  return (
    <section ref={sectionRef} id="glassbuttons" className="section-block lgbtn-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              前端 UI 设计 · LIQUID GLASS &amp; TACTILE BUTTONS
            </div>
            <h2 className="specimen-title">
              液态玻璃按钮与高质感触控按钮库{' '}
              <span className="serif-italic">Liquid Glass Buttons</span>
            </h2>
          </div>
          <p className="specimen-desc">
            参照 iOS 26 液态玻璃光学折射与 Linear 精密触控质感，在三种实景材质底板下实时检验
            1px 高光倒角、指针焦散、磁吸视差与异步形变反馈。
          </p>
        </div>

        {/* Optical Control Toolbar */}
        <div className="lgbtn-toolbar" role="region" aria-label="光学背景与玻璃参数控制">
          <div className="lgbtn-backdrop-group">
            <span className="lgbtn-toolbar-label">
              <Eye size={13} /> 底板材质
            </span>
            <div className="lgbtn-seg-wrap" role="tablist" aria-label="背景切换">
              {BACKDROP_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={backdrop === opt.id}
                  className={`lgbtn-seg-btn${backdrop === opt.id ? ' active' : ''}`}
                  onClick={() => setBackdrop(opt.id)}
                >
                  <span className="lgbtn-seg-dot" data-swatch={opt.id} />
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="lgbtn-sliders-group">
            <label className="lgbtn-param-control">
              <span className="lgbtn-toolbar-label">
                <Sliders size={12} /> 模糊度
              </span>
              <input
                type="range"
                min={8}
                max={28}
                step={1}
                value={glassBlur}
                onChange={(e) => setGlassBlur(Number(e.target.value))}
                className="lgbtn-range"
                aria-label="玻璃模糊度"
              />
              <span className="lgbtn-param-val">{glassBlur}px</span>
            </label>

            <label className="lgbtn-param-control">
              <span className="lgbtn-param-name">高光强度</span>
              <input
                type="range"
                min={45}
                max={135}
                step={5}
                value={specular}
                onChange={(e) => setSpecular(Number(e.target.value))}
                className="lgbtn-range"
                aria-label="高光反射强度"
              />
              <span className="lgbtn-param-val">{specular}%</span>
            </label>
          </div>
        </div>

        {/* Interactive Backdrop Stage + 2x4 Bento Showcase Grid */}
        <div className="lgbtn-stage" data-backdrop={backdrop} style={stageVars}>
          <div className="lgbtn-aurora-layer" aria-hidden="true">
            <div className="lgbtn-aurora-orb lgbtn-aurora-orb-1" />
            <div className="lgbtn-aurora-orb lgbtn-aurora-orb-2" />
            <div className="lgbtn-aurora-orb lgbtn-aurora-orb-3" />
            <div className="lgbtn-aurora-orb lgbtn-aurora-orb-4" />
          </div>

          <div className="lgbtn-grid">
            {/* 01. Liquid Glass Primary */}
            <article className="lgbtn-card">
              <div className="lgbtn-card-head">
                <div>
                  <div className="lgbtn-card-index">01 / LIQUID GLASS</div>
                  <div className="lgbtn-card-title">液态玻璃主按钮</div>
                </div>
                <span className="lgbtn-card-chip">
                  {glassOrb.active ? `${glassOrb.x}%, ${glassOrb.y}%` : `点击 ${glassClicks}`}
                </span>
              </div>

              <div className="lgbtn-card-center">
                <button
                  type="button"
                  className="lgbtn-glass-primary"
                  style={glassPrimaryVars}
                  onPointerMove={handleGlassMove}
                  onPointerLeave={handleGlassLeave}
                  onClick={() => setGlassClicks((c) => c + 1)}
                >
                  <Sparkles size={15} />
                  <span>探索液态光学</span>
                </button>
              </div>

              <div className="lgbtn-card-foot">
                <span>Fresnel Rim · Specular Orb</span>
                <span>blur({glassBlur}px)</span>
              </div>
            </article>

            {/* 02. Liquid Glass Pill Dock */}
            <article className="lgbtn-card">
              <div className="lgbtn-card-head">
                <div>
                  <div className="lgbtn-card-index">02 / GLASS DOCK</div>
                  <div className="lgbtn-card-title">液态玻璃胶囊图标栏</div>
                </div>
                <span className="lgbtn-card-chip">{activeDock.label}</span>
              </div>

              <div className="lgbtn-card-center">
                <div className="lgbtn-dock" role="tablist" aria-label="液态玻璃图标胶囊栏">
                  <div
                    className="lgbtn-dock-bubble"
                    style={{ transform: `translate3d(${dockIdx * 46}px, 0, 0)` }}
                    aria-hidden="true"
                  />
                  {DOCK_ITEMS.map(({ id, label, Icon }, idx) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={dockIdx === idx}
                      aria-label={label}
                      title={label}
                      className={`lgbtn-dock-item${dockIdx === idx ? ' active' : ''}`}
                      onClick={() => setDockIdx(idx)}
                    >
                      <Icon size={17} strokeWidth={1.85} />
                    </button>
                  ))}
                </div>
              </div>

              <div className="lgbtn-card-foot">
                <span>Sliding Lens Bubble</span>
                <span>{activeDock.code}</span>
              </div>
            </article>

            {/* 03. Conic Shimmer Perimeter */}
            <article className="lgbtn-card">
              <div className="lgbtn-card-head">
                <div>
                  <div className="lgbtn-card-index">03 / CONIC BEAM</div>
                  <div className="lgbtn-card-title">流光扫边按钮</div>
                </div>
                <span className="lgbtn-card-chip">光束 · {activeBeam.label}</span>
              </div>

              <div className="lgbtn-card-center">
                <button
                  type="button"
                  className="lgbtn-shimmer"
                  data-beam={activeBeam.id}
                  onClick={() => setBeamIdx((i) => (i + 1) % BEAM_CYCLE.length)}
                >
                  <span className="lgbtn-shimmer-dot" aria-hidden="true" />
                  <span>切换光束频率</span>
                </button>
              </div>

              <div className="lgbtn-card-foot">
                <span>@property Conic Mask</span>
                <span>1.25px Rim</span>
              </div>
            </article>

            {/* 04. Morphing Async CTA */}
            <article className="lgbtn-card">
              <div className="lgbtn-card-head">
                <div>
                  <div className="lgbtn-card-index">04 / MORPHING CTA</div>
                  <div className="lgbtn-card-title">物理变形状态按钮</div>
                </div>
                <span className="lgbtn-card-chip">
                  {deployState === 'idle'
                    ? '待命'
                    : deployState === 'loading'
                      ? '构建中'
                      : '已上线'}
                </span>
              </div>

              <div className="lgbtn-card-center">
                <button
                  type="button"
                  className="lgbtn-morph"
                  data-state={deployState}
                  onClick={handleDeployClick}
                  aria-live="polite"
                >
                  {deployState === 'idle' && (
                    <span className="lgbtn-morph-content">
                      <Zap size={14} strokeWidth={2.2} />
                      <span>部署发布</span>
                    </span>
                  )}
                  {deployState === 'loading' && (
                    <span className="lgbtn-morph-content">
                      <svg
                        className="lgbtn-spinner"
                        viewBox="0 0 20 20"
                        fill="none"
                        aria-hidden="true"
                      >
                        <circle
                          cx="10"
                          cy="10"
                          r="7.5"
                          stroke="rgba(255,255,255,0.22)"
                          strokeWidth="2.2"
                        />
                        <path
                          d="M10 2.5A7.5 7.5 0 0 1 17.5 10"
                          stroke="#ffffff"
                          strokeWidth="2.2"
                          strokeLinecap="round"
                        />
                      </svg>
                      <span>构建中...</span>
                    </span>
                  )}
                  {deployState === 'success' && (
                    <span className="lgbtn-morph-content">
                      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
                        <path
                          className="lgbtn-check-path"
                          d="M4.5 10.5L8.2 14.2L15.6 6.4"
                          stroke="#ffffff"
                          strokeWidth="2.3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                      <span>发布成功</span>
                    </span>
                  )}
                </button>
              </div>

              <div className="lgbtn-card-foot">
                <span>Async Width Morph</span>
                <span>360ms Ease</span>
              </div>
            </article>

            {/* 05. Dual-Layer Magnetic CTA */}
            <article className="lgbtn-card">
              <div className="lgbtn-card-head">
                <div>
                  <div className="lgbtn-card-index">05 / MAGNETIC</div>
                  <div className="lgbtn-card-title">双层磁吸悬浮按钮</div>
                </div>
                <span className="lgbtn-card-chip">Δ {magReadout}</span>
              </div>

              <div className="lgbtn-card-center">
                <div
                  className="lgbtn-magnetic-zone"
                  onPointerMove={handleMagneticMove}
                  onPointerLeave={handleMagneticLeave}
                >
                  <button
                    ref={magBtnRef}
                    type="button"
                    className="lgbtn-magnetic"
                    onPointerDown={handleMagneticDown}
                    onPointerUp={handleMagneticUp}
                  >
                    <span ref={magInnerRef} className="lgbtn-magnetic-inner">
                      <Magnet size={14} />
                      <span>引力磁吸捕获</span>
                    </span>
                  </button>
                </div>
              </div>

              <div className="lgbtn-card-foot">
                <span>Spring 1.0× / Text 1.42×</span>
                <span>RAF Physics</span>
              </div>
            </article>

            {/* 06. Slot-Swap Typography Hover */}
            <article className="lgbtn-card">
              <div className="lgbtn-card-head">
                <div>
                  <div className="lgbtn-card-index">06 / SLOT SWAP</div>
                  <div className="lgbtn-card-title">滚筒双层文字按钮</div>
                </div>
                <span className="lgbtn-card-chip">{slotSwapped ? '锁定态' : '悬停滚筒'}</span>
              </div>

              <div className="lgbtn-card-center">
                <button
                  type="button"
                  className={`lgbtn-slot${slotSwapped ? ' is-swapped' : ''}`}
                  onClick={() => setSlotSwapped((s) => !s)}
                >
                  <span className="lgbtn-slot-viewport">
                    <span className="lgbtn-slot-row lgbtn-slot-row-primary">
                      <span>立即体验</span>
                      <svg width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <path
                          d="M4.5 11.5L11.5 4.5M11.5 4.5H6M11.5 4.5V10"
                          stroke="currentColor"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    </span>
                    <span className="lgbtn-slot-row lgbtn-slot-row-secondary" aria-hidden="true">
                      <span>Start Exploring →</span>
                    </span>
                  </span>
                </button>
              </div>

              <div className="lgbtn-card-foot">
                <span>Clip-Mask Twin Roll</span>
                <span>Serif Accent</span>
              </div>
            </article>

            {/* 07. Tactile 3D Keycap CTA */}
            <article className="lgbtn-card">
              <div className="lgbtn-card-head">
                <div>
                  <div className="lgbtn-card-index">07 / 3D KEYCAP</div>
                  <div className="lgbtn-card-title">实体键程机械按压键</div>
                </div>
                <span className="lgbtn-card-chip">
                  触发 {String(keyCount).padStart(2, '0')}
                </span>
              </div>

              <div className="lgbtn-card-center">
                <div className="lgbtn-keycap-well">
                  <button
                    type="button"
                    className={`lgbtn-keycap${keyPressed ? ' is-down' : ''}`}
                    onPointerDown={() => setKeyPressed(true)}
                    onPointerUp={() => setKeyPressed(false)}
                    onPointerLeave={() => setKeyPressed(false)}
                    onClick={triggerKeycap}
                  >
                    <span className={`lgbtn-keycap-led${keyLedLit ? ' is-lit' : ''}`} />
                    <span>执行指令</span>
                    <span className="lgbtn-keycap-kbd">⌘↵</span>
                  </button>
                </div>
              </div>

              <div className="lgbtn-card-foot">
                <span>4px Physical Travel</span>
                <span>2.2mm Actuation</span>
              </div>
            </article>

            {/* 08. Cursor-Origin Ink Fill */}
            <article className="lgbtn-card">
              <div className="lgbtn-card-head">
                <div>
                  <div className="lgbtn-card-index">08 / INK ORIGIN</div>
                  <div className="lgbtn-card-title">指针原点液态扩散按钮</div>
                </div>
                <span className="lgbtn-card-chip">{inkFilled ? '扩散展开' : '边缘追踪'}</span>
              </div>

              <div className="lgbtn-card-center">
                <button
                  type="button"
                  className={`lgbtn-ink${inkFilled ? ' is-filled' : ''}`}
                  style={inkVars}
                  onPointerEnter={(e) => {
                    updateInkCoords(e);
                    setInkFilled(true);
                  }}
                  onPointerLeave={(e) => {
                    updateInkCoords(e);
                    setInkFilled(false);
                  }}
                  onClick={(e) => {
                    updateInkCoords(e);
                    setInkFilled((v) => !v);
                  }}
                >
                  <span className="lgbtn-ink-circle" aria-hidden="true" />
                  <span className="lgbtn-ink-label">
                    <Feather size={14} />
                    <span>原点墨迹扩散</span>
                  </span>
                </button>
              </div>

              <div className="lgbtn-card-foot">
                <span>Entry Coord Bloom</span>
                <span>Scale Origin</span>
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
