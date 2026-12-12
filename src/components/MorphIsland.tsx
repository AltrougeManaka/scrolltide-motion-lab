import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Disc3, PhoneCall, Play, Pause, ShieldCheck, Timer } from 'lucide-react';
import './MorphIsland.css';

type IslandState = 'idle' | 'music' | 'timer' | 'call' | 'pay';
type CardSkin = 'titanium' | 'glacier' | 'vermilion';

const ISLAND_MODES: { id: IslandState; label: string }[] = [
  { id: 'idle', label: '待机胶囊' },
  { id: 'music', label: '音乐频谱' },
  { id: 'timer', label: '倒计时' },
  { id: 'call', label: '来电提醒' },
  { id: 'pay', label: '支付成功' },
];

const CARD_SKINS: { id: CardSkin; label: string }[] = [
  { id: 'titanium', label: '黑金钛卡' },
  { id: 'glacier', label: '极光冰卡' },
  { id: 'vermilion', label: '朱红工牌' },
];

export function MorphIsland() {
  const [islandState, setIslandState] = useState<IslandState>('music');
  const [autoCycle, setAutoCycle] = useState(false);
  const [countdown, setCountdown] = useState(142);
  const [skin, setSkin] = useState<CardSkin>('titanium');
  const [counter, setCounter] = useState(24860);

  const cardRef = useRef<HTMLDivElement>(null);
  const foilRef = useRef<HTMLDivElement>(null);
  const glareRef = useRef<HTMLDivElement>(null);

  // Live timer ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown((c) => (c <= 0 ? 180 : c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Optional auto cycle showcase
  useEffect(() => {
    if (!autoCycle) return;
    const order: IslandState[] = ['idle', 'music', 'timer', 'call', 'pay'];
    const id = window.setInterval(() => {
      setIslandState((cur) => order[(order.indexOf(cur) + 1) % order.length]);
    }, 2200);
    return () => window.clearInterval(id);
  }, [autoCycle]);

  const handleCardMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width);
    const py = (e.clientY - rect.top) / Math.max(1, rect.height);
    const rx = (0.5 - py) * 24;
    const ry = (px - 0.5) * 28;
    card.style.transform = `rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale3d(1.03, 1.03, 1.03)`;

    if (foilRef.current) {
      foilRef.current.style.opacity = '0.52';
      foilRef.current.style.background = `linear-gradient(${110 + (px - 0.5) * 90}deg, transparent 22%, rgba(255, 91, 55, 0.5) 38%, rgba(245, 158, 11, 0.55) 48%, rgba(56, 189, 248, 0.65) 58%, rgba(16, 185, 129, 0.45) 68%, transparent 82%)`;
      foilRef.current.style.transform = `translate3d(${((px - 0.5) * 44).toFixed(1)}px, ${((py - 0.5) * 44).toFixed(1)}px, 0)`;
    }
    if (glareRef.current) {
      glareRef.current.style.opacity = '1';
      glareRef.current.style.background = `radial-gradient(240px circle at ${(px * 100).toFixed(1)}% ${(py * 100).toFixed(1)}%, rgba(255,255,255,0.28), transparent 62%)`;
    }
  };

  const handleCardLeave = () => {
    if (cardRef.current) {
      cardRef.current.style.transform = 'rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)';
    }
    if (foilRef.current) foilRef.current.style.opacity = '0';
    if (glareRef.current) glareRef.current.style.opacity = '0';
  };

  const mins = String(Math.floor(countdown / 60)).padStart(2, '0');
  const secs = String(countdown % 60).padStart(2, '0');
  const counterDigits = String(Math.max(0, counter)).padStart(6, '0').split('');

  return (
    <section id="morph" className="morph-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 05 / 产品级实用 UI 交互舱 · MORPHING UI DECK</div>
            <h2 className="specimen-title">
              灵动岛与全息卡 <span className="serif-italic">Morphing UI</span>
            </h2>
          </div>
          <p className="specimen-desc">
            面向真实产品落地的高频微交互合集：弹簧弹性变形灵动岛、真实光学衍射 3D 全息金属卡，以及独立滚轮数字翻牌计数器。
          </p>
        </div>

        <div className="morph-layout">
          {/* Left: Morphing Dynamic Island */}
          <div className="morph-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div className="bento-tag">实用组件 01 · DYNAMIC ISLAND</div>
                <h3 className="bento-title" style={{ marginBottom: 0 }}>
                  多态弹簧灵动岛
                </h3>
              </div>
              <button
                type="button"
                className="dock-icon-btn"
                onClick={() => setAutoCycle((v) => !v)}
              >
                {autoCycle ? <Pause size={12} /> : <Play size={12} />}
                {autoCycle ? '停止自动轮播' : '自动演示轮播'}
              </button>
            </div>

            <div className="island-stage">
              <div className={`island-pill state-${islandState}`}>
                {islandState === 'idle' && (
                  <div key="idle" className="island-content" style={{ justifyContent: 'center' }}>
                    <span className="gpu-dot" />
                    <span className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
                      系统待机中
                    </span>
                  </div>
                )}

                {islandState === 'music' && (
                  <div key="music" className="island-content">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div
                        style={{
                          width: 42,
                          height: 42,
                          borderRadius: 12,
                          background: 'linear-gradient(135deg, #ff5b37, #f59e0b)',
                          display: 'grid',
                          placeItems: 'center',
                        }}
                      >
                        <Disc3 size={22} color="#08090c" />
                      </div>
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>Interstellar Drift</div>
                        <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>Hans · 空间音频</div>
                      </div>
                    </div>
                    <div className="island-bars" aria-hidden="true">
                      <span className="island-bar" />
                      <span className="island-bar" />
                      <span className="island-bar" />
                      <span className="island-bar" />
                    </div>
                  </div>
                )}

                {islandState === 'timer' && (
                  <div key="timer" className="island-content">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                      <Timer size={16} color="#f59e0b" />
                      专注冲刺
                    </span>
                    <span className="mono" style={{ fontSize: 18, fontWeight: 700, color: '#f59e0b' }}>
                      {mins}:{secs}
                    </span>
                  </div>
                )}

                {islandState === 'call' && (
                  <div key="call" className="island-content">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: '50%',
                          background: 'linear-gradient(135deg, #38bdf8, #10b981)',
                          display: 'grid',
                          placeItems: 'center',
                          fontWeight: 700,
                          color: '#07080a',
                        }}
                      >
                        星
                      </div>
                      <div>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>星喵工程师</div>
                        <div style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>语音来电 · 双子星域</div>
                      </div>
                    </div>
                    <div
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: '50%',
                        background: '#10b981',
                        display: 'grid',
                        placeItems: 'center',
                        color: '#07080a',
                      }}
                    >
                      <PhoneCall size={18} />
                    </div>
                  </div>
                )}

                {islandState === 'pay' && (
                  <div
                    key="pay"
                    className="island-content"
                    style={{ flexDirection: 'column', justifyContent: 'center', gap: 8 }}
                  >
                    <CheckCircle2 size={38} color="#10b981" />
                    <div style={{ fontSize: 14, fontWeight: 600 }}>支付校验通过</div>
                    <div className="mono" style={{ fontSize: 11, color: '#10b981' }}>
                      FACE ID · ¥299.00
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="island-states-bar" role="tablist" aria-label="灵动岛形态">
              {ISLAND_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={islandState === m.id}
                  className={`shape-btn ${islandState === m.id ? 'active' : ''}`}
                  onClick={() => {
                    setAutoCycle(false);
                    setIslandState(m.id);
                  }}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Right: 3D Holographic Specular Card */}
          <div className="morph-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div className="bento-tag">实用组件 02 · HOLOGRAPHIC 3D CARD</div>
                <h3 className="bento-title" style={{ marginBottom: 0 }}>
                  3D 全息衍射金属卡
                </h3>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {CARD_SKINS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`shape-btn ${skin === s.id ? 'active' : ''}`}
                    style={{ padding: '6px 10px', fontSize: 11.5 }}
                    onClick={() => setSkin(s.id)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="holo-stage">
              <div
                ref={cardRef}
                className={`holo-card skin-${skin}`}
                onPointerMove={handleCardMove}
                onPointerLeave={handleCardLeave}
              >
                <div ref={foilRef} className="holo-foil" />
                <div ref={glareRef} className="holo-glare" />

                <div className="holo-row">
                  <span className="mono" style={{ fontSize: 11, letterSpacing: '0.1em', color: 'rgba(255,255,255,0.82)' }}>
                    SCROLLTIDE PASS
                  </span>
                  <ShieldCheck size={18} color="#38bdf8" />
                </div>

                <div className="holo-row">
                  <div className="holo-chip" />
                  <span className="mono" style={{ fontSize: 11, color: 'rgba(255,255,255,0.58)' }}>
                    NFC · 2026
                  </span>
                </div>

                <div className="holo-row">
                  <div>
                    <div className="mono" style={{ fontSize: 14, letterSpacing: '0.14em' }}>
                      4820 9012 6048 2026
                    </div>
                    <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.62)', marginTop: 4 }}>
                      ULTRA ACCESS · GEMINI NEON LAB
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="mono" style={{ fontSize: 11, color: 'var(--ink-secondary)' }}>
              提示：在卡片表面缓慢划动鼠标，观察 3D 倾角与彩虹金属色散光泽随角度实时变化
            </div>
          </div>
        </div>

        {/* Bottom: Mechanical Rolling Odometer Counter */}
        <div className="odometer-box">
          <div>
            <div className="bento-tag">实用组件 03 · ROLLING ODOMETER</div>
            <h3 className="bento-title" style={{ marginBottom: 4 }}>
              机械滚轮数字翻牌器
            </h3>
            <p className="bento-desc">每一位数字独立弹性垂直滚轮对齐，适合金融数据、实时计数与余额看板。</p>
          </div>

          <div className="odometer-digits" aria-label={`当前数值 ${counter}`}>
            <span style={{ color: 'var(--accent-vermilion)', marginRight: 4 }}>¥</span>
            {counterDigits.map((d, i) => (
              <span key={i} className="odo-col">
                <span
                  className="odo-strip"
                  style={{ transform: `translateY(-${Number(d) * 10}%)` }}
                >
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <span key={n} className="odo-digit">
                      {n}
                    </span>
                  ))}
                </span>
              </span>
            ))}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button type="button" className="dock-icon-btn" onClick={() => setCounter((v) => v + 128)}>
              +128
            </button>
            <button type="button" className="dock-icon-btn" onClick={() => setCounter((v) => v + 1024)}>
              +1024
            </button>
            <button type="button" className="dock-icon-btn" onClick={() => setCounter((v) => Math.max(0, v - 75))}>
              -75
            </button>
            <button
              type="button"
              className="shockwave-btn"
              onClick={() => setCounter(Math.floor(10000 + Math.random() * 880000))}
            >
              随机翻牌
            </button>
            <button type="button" className="dock-icon-btn" onClick={() => setCounter(0)}>
              归零
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
