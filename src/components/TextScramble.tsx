import { type CSSProperties, useEffect, useRef, useState } from 'react';
import { MousePointer2, RotateCcw, Sparkles, Type } from 'lucide-react';
import './TextScramble.css';

type KineticMode = 'cipher' | 'slot' | 'wave' | 'spotlight' | 'typewriter';

interface ModeMeta {
  id: KineticMode;
  label: string;
  hint: string;
  tag: string;
}

const MODES: ModeMeta[] = [
  {
    id: 'cipher',
    label: '矩阵解码 · Cipher Scramble',
    hint: '字符高速轮转并自左向右依次锁定 · rAF 解码引擎',
    tag: 'CIPHER MATRIX',
  },
  {
    id: 'slot',
    label: '3D 滚筒翻转 · Slot Roll',
    hint: '每枚字符在独立 3D 机械滚筒上错峰翻落 · 悬停可微触',
    tag: '3D SLOT CYLINDER',
  },
  {
    id: 'wave',
    label: '弹性字符波 · Elastic Wave',
    hint: '逐字错峰过冲弹性升起 · 鼠标划过任意字符触发回弹',
    tag: 'SPRING GLYPH WAVE',
  },
  {
    id: 'spotlight',
    label: '聚光灯显影 · Spotlight Text',
    hint: '移动鼠标操控聚光灯束，照亮暗场中潜伏的英雄级文字',
    tag: 'RADIAL SPOTLIGHT MASK',
  },
  {
    id: 'typewriter',
    label: '机械打字流 · Typewriter',
    hint: '富有节奏感的逐字打字机律动与朱红闪烁块状光标',
    tag: 'MECHANICAL CADENCE',
  },
];

const PRESETS: string[] = [
  '星际引擎 · ZERO LATENCY',
  'DESIGN AT 120 FPS',
  '光影雕琢交互的秩序',
  'CRAFTED FOR MOTION',
];

const CIPHER_GLYPHS = '0123456789ABCDEF#/%+*=@$<>[]{}アイウエオカキクケコ∑∆Ω';
const SLOT_GHOSTS = '0189X#@%*&∆ΩΣΨΦアイウカキ';

function pickGlyph(seed: number, pool: string): string {
  const idx = Math.abs(Math.floor(seed)) % pool.length;
  return pool[idx];
}

export function TextScramble() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const spotlightWrapRef = useRef<HTMLDivElement>(null);
  const reticleRef = useRef<HTMLDivElement>(null);

  const [mode, setMode] = useState<KineticMode>('cipher');
  const [text, setText] = useState<string>(PRESETS[0]);
  const [replayKey, setReplayKey] = useState<number>(0);

  // Cipher scramble rendered state
  const [cipherChars, setCipherChars] = useState<string[]>(() => Array.from(PRESETS[0]));
  const [cipherLockedCount, setCipherLockedCount] = useState<number>(PRESETS[0].length);

  // Typewriter rendered state
  const [typedCount, setTypedCount] = useState<number>(0);
  const [isTyping, setIsTyping] = useState<boolean>(false);

  // Spotlight live telemetry
  const [spotHud, setSpotHud] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });

  const inViewRef = useRef<boolean>(true);
  const spotPointerRef = useRef({
    targetX: 0,
    targetY: 0,
    currX: 0,
    currY: 0,
    active: false,
    initialized: false,
  });

  const displayText = text.trim().length > 0 ? text : '输入你的英雄级标题';
  const glyphs = Array.from(displayText);
  const activeMeta = MODES.find((m) => m.id === mode) ?? MODES[0];

  // Auto-pause rAF loops when off-screen (inView defaults to true)
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
    };
  }, []);

  // Mode 1: Cipher Scramble rAF loop
  useEffect(() => {
    if (mode !== 'cipher') return;

    const target = Array.from(displayText);
    const total = target.length;
    if (total === 0) {
      setCipherChars([]);
      setCipherLockedCount(0);
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setCipherChars(target);
      setCipherLockedCount(total);
      return;
    }

    let rafId = 0;
    let lastNow = performance.now();
    let elapsed = 0;
    let frameCount = 0;
    const lockInterval = Math.max(36, Math.min(72, 960 / Math.max(1, total)));
    const warmupMs = 140;

    setCipherLockedCount(0);

    const tick = (now: number) => {
      const dt = Math.min(48, Math.max(0, now - lastNow));
      lastNow = now;

      if (inViewRef.current) {
        elapsed += dt;
        frameCount += 1;

        const locked = Math.min(
          total,
          Math.max(0, Math.floor((elapsed - warmupMs) / lockInterval))
        );

        // Update scramble glyphs on odd frames (starting frame 1) for crisp readability
        if (frameCount % 2 === 1 || locked >= total) {
          const next = target.map((ch, idx) => {
            if (idx < locked || ch === ' ') return ch;
            return pickGlyph(frameCount * 7 + idx * 13 + elapsed * 0.09, CIPHER_GLYPHS);
          });
          setCipherChars(next);
          setCipherLockedCount(locked);
        }

        if (locked >= total) {
          setCipherChars(target);
          setCipherLockedCount(total);
          return;
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    const stageEl = stageRef.current;
    const ro = stageEl
      ? new ResizeObserver(() => {
          if (!spotPointerRef.current.active) {
            spotPointerRef.current.initialized = false;
          }
        })
      : null;
    if (stageEl && ro) ro.observe(stageEl);

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [mode, displayText, replayKey]);

  // Mode 4: Spotlight smooth rAF beam + auto-orbit when idle
  useEffect(() => {
    if (mode !== 'spotlight') return;

    let rafId = 0;
    let lastNow = performance.now();
    let orbitT = 0;
    let hudTick = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;

      const stage = stageRef.current;
      const wrap = spotlightWrapRef.current;

      if (inViewRef.current && stage && wrap) {
        const stageRect = stage.getBoundingClientRect();
        const wrapRect = wrap.getBoundingClientRect();
        const sp = spotPointerRef.current;

        if (!sp.initialized) {
          sp.currX = stageRect.width * 0.5;
          sp.currY = stageRect.height * 0.5;
          sp.targetX = sp.currX;
          sp.targetY = sp.currY;
          sp.initialized = true;
        }

        if (!sp.active) {
          orbitT += dt * 1.15;
          sp.targetX = stageRect.width * (0.5 + Math.cos(orbitT) * 0.28);
          sp.targetY = stageRect.height * (0.5 + Math.sin(orbitT * 1.45) * 0.14);
        }

        const lerp = 1 - Math.exp(-dt * 14);
        sp.currX += (sp.targetX - sp.currX) * lerp;
        sp.currY += (sp.targetY - sp.currY) * lerp;

        stage.style.setProperty('--stage-spot-x', `${sp.currX.toFixed(1)}px`);
        stage.style.setProperty('--stage-spot-y', `${sp.currY.toFixed(1)}px`);

        const relX = sp.currX - (wrapRect.left - stageRect.left);
        const relY = sp.currY - (wrapRect.top - stageRect.top);
        wrap.style.setProperty('--spot-x', `${relX.toFixed(1)}px`);
        wrap.style.setProperty('--spot-y', `${relY.toFixed(1)}px`);

        if (reticleRef.current) {
          reticleRef.current.style.transform = `translate3d(${sp.currX.toFixed(1)}px, ${sp.currY.toFixed(1)}px, 0)`;
          reticleRef.current.style.opacity = sp.active ? '1' : '0.45';
        }

        hudTick += 1;
        if (hudTick % 6 === 0 && stageRect.width > 0 && stageRect.height > 0) {
          setSpotHud({
            x: Math.round((sp.currX / stageRect.width) * 100),
            y: Math.round((sp.currY / stageRect.height) * 100),
            active: sp.active,
          });
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    const stageEl = stageRef.current;
    const ro = stageEl
      ? new ResizeObserver(() => {
          if (!spotPointerRef.current.active) {
            spotPointerRef.current.initialized = false;
          }
        })
      : null;
    if (stageEl && ro) ro.observe(stageEl);

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [mode, replayKey]);

  // Mode 5: Mechanical Typewriter cadence timer
  useEffect(() => {
    if (mode !== 'typewriter') return;

    const target = Array.from(displayText);
    const total = target.length;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || total === 0) {
      setTypedCount(total);
      setIsTyping(false);
      return;
    }

    let timerId = 0;
    let index = 0;
    setTypedCount(0);
    setIsTyping(true);

    const step = () => {
      if (!inViewRef.current) {
        timerId = window.setTimeout(step, 120);
        return;
      }

      index += 1;
      setTypedCount(index);

      if (index >= total) {
        setIsTyping(false);
        return;
      }

      const prevChar = target[index - 1];
      let delay = 52 + ((index * 19) % 34);
      if (prevChar === ' ' || prevChar === '·' || prevChar === '，' || prevChar === ',') {
        delay += 95;
      }
      timerId = window.setTimeout(step, delay);
    };

    timerId = window.setTimeout(step, 120);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [mode, displayText, replayKey]);

  const handleReplay = () => {
    setReplayKey((k) => k + 1);
  };

  const handleModeChange = (nextMode: KineticMode) => {
    setMode(nextMode);
    setReplayKey((k) => k + 1);
  };

  const handlePresetPick = (phrase: string) => {
    setText(phrase);
    setReplayKey((k) => k + 1);
  };

  return (
    <section ref={sectionRef} id="textlab" className="textlab-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 45 / 英雄级标题动态排版工坊 · KINETIC TEXT LAB</div>
            <h2 className="specimen-title">
              电影级动态排版实验室 <span className="serif-italic">Kinetic Text</span>
            </h2>
          </div>
          <p className="specimen-desc">
            输入任意中文或英文英雄标题，即时切换 5 种高质感动态排版引擎：从矩阵解码、3D 机械滚筒、弹簧字符波，到交互式聚光灯显影与机械打字流。
          </p>
        </div>

        <div className="textlab-shell">
          <div className="textlab-toolbar">
            <div className="textlab-pills" role="tablist" aria-label="动态排版模式">
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === m.id}
                  className={`textlab-pill ${mode === m.id ? 'active' : ''}`}
                  onClick={() => handleModeChange(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              className="textlab-replay-btn"
              onClick={handleReplay}
            >
              <RotateCcw size={14} />
              重播动画
            </button>
          </div>

          <div className="textlab-input-bar">
            <label className="textlab-input-wrap">
              <Type size={15} className="textlab-input-icon" aria-hidden="true" />
              <input
                type="text"
                className="textlab-input"
                value={text}
                maxLength={36}
                placeholder="输入自定义中英文标题，例如：光影雕琢交互的秩序..."
                aria-label="自定义标题输入"
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    handleReplay();
                  }
                }}
              />
              <span className="textlab-char-count">{glyphs.length}/36</span>
            </label>

            <div className="textlab-presets" aria-label="精选标题预设">
              {PRESETS.map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  className={`textlab-preset-btn ${text === phrase ? 'active' : ''}`}
                  onClick={() => handlePresetPick(phrase)}
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>

          <div
            ref={stageRef}
            className={`textlab-stage ${mode === 'spotlight' ? 'mode-spotlight' : ''}`}
            onPointerMove={(e) => {
              if (mode !== 'spotlight') return;
              const rect = e.currentTarget.getBoundingClientRect();
              spotPointerRef.current.targetX = e.clientX - rect.left;
              spotPointerRef.current.targetY = e.clientY - rect.top;
              spotPointerRef.current.active = true;
            }}
            onPointerLeave={() => {
              spotPointerRef.current.active = false;
            }}
          >
            <span className="textlab-corner textlab-corner--tl" aria-hidden="true" />
            <span className="textlab-corner textlab-corner--tr" aria-hidden="true" />
            <span className="textlab-corner textlab-corner--bl" aria-hidden="true" />
            <span className="textlab-corner textlab-corner--br" aria-hidden="true" />

            <div className="textlab-stage-top">
              <span className="textlab-live-dot">{activeMeta.tag}</span>
              <span>GLYPHS · {String(glyphs.length).padStart(2, '0')}</span>
            </div>

            {mode === 'spotlight' && (
              <>
                <div className="textlab-spotlight-beam" aria-hidden="true" />
                <div ref={reticleRef} className="textlab-spotlight-reticle" aria-hidden="true" />
              </>
            )}

            {/* Mode 1: Cipher Scramble */}
            {mode === 'cipher' && (
              <h3 className="textlab-display" aria-label={displayText}>
                {glyphs.map((ch, idx) => {
                  const shown = cipherChars[idx] ?? ch;
                  const isSpace = ch === ' ';
                  const isLocked = idx < cipherLockedCount;
                  const isFront = !isLocked && idx === cipherLockedCount;
                  return (
                    <span
                      key={`${idx}-${ch}`}
                      className={`textlab-cipher-char ${isSpace ? 'is-space' : ''} ${
                        !isLocked && !isSpace ? 'is-scrambling' : ''
                      } ${isFront && !isSpace ? 'is-front' : ''}`}
                    >
                      {isSpace ? '\u00A0' : shown}
                    </span>
                  );
                })}
              </h3>
            )}

            {/* Mode 2: 3D Slot Roll */}
            {mode === 'slot' && (
              <h3 key={`slot-${replayKey}-${displayText}`} className="textlab-display" aria-label={displayText}>
                <span className="textlab-slot-line">
                  {glyphs.map((ch, idx) => {
                    const isSpace = ch === ' ';
                    if (isSpace) {
                      return (
                        <span key={`sp-${idx}`} className="textlab-slot-cell is-space">
                          {'\u00A0'}
                        </span>
                      );
                    }
                    const g1 = pickGlyph(idx * 5 + 3 + replayKey * 7, SLOT_GHOSTS);
                    const g2 = pickGlyph(idx * 11 + 1 + replayKey * 5, SLOT_GHOSTS);
                    const g3 = pickGlyph(idx * 7 + 9 + replayKey * 3, SLOT_GHOSTS);
                    return (
                      <span
                        key={`${idx}-${ch}`}
                        className="textlab-slot-cell"
                        style={{ '--char-i': idx } as CSSProperties}
                      >
                        <span className="textlab-slot-reel">
                          <span className="textlab-slot-face textlab-slot-face--ghost" aria-hidden="true">
                            {g1}
                          </span>
                          <span className="textlab-slot-face textlab-slot-face--mid" aria-hidden="true">
                            {g2}
                          </span>
                          <span className="textlab-slot-face textlab-slot-face--ghost" aria-hidden="true">
                            {g3}
                          </span>
                          <span className="textlab-slot-face textlab-slot-face--final">{ch}</span>
                        </span>
                      </span>
                    );
                  })}
                </span>
              </h3>
            )}

            {/* Mode 3: Elastic Wave */}
            {mode === 'wave' && (
              <h3 key={`wave-${replayKey}-${displayText}`} className="textlab-display" aria-label={displayText}>
                <span className="textlab-wave-line">
                  {glyphs.map((ch, idx) => (
                    <span
                      key={`${idx}-${ch}`}
                      className={`textlab-wave-char ${ch === ' ' ? 'is-space' : ''}`}
                      style={{ '--char-i': idx } as CSSProperties}
                    >
                      {ch === ' ' ? '\u00A0' : ch}
                    </span>
                  ))}
                </span>
              </h3>
            )}

            {/* Mode 4: Spotlight Text */}
            {mode === 'spotlight' && (
              <div ref={spotlightWrapRef} className="textlab-spotlight-wrap">
                <h3 className="textlab-display textlab-spotlight-base">{displayText}</h3>
                <span className="textlab-display textlab-spotlight-lit" aria-hidden="true">
                  {displayText}
                </span>
              </div>
            )}

            {/* Mode 5: Typewriter */}
            {mode === 'typewriter' && (
              <h3 className="textlab-display" aria-label={displayText}>
                <span className="textlab-typewriter-wrap">
                  {glyphs.slice(0, typedCount).join('')}
                  <span
                    className={`textlab-caret ${isTyping ? 'is-typing' : ''}`}
                    aria-hidden="true"
                  />
                </span>
              </h3>
            )}

            <div className="textlab-stage-hud">
              <span className="textlab-hud-chip">
                {mode === 'spotlight' ? <MousePointer2 size={12} /> : <Sparkles size={12} />}
                {activeMeta.hint}
              </span>
              <span className="textlab-hud-chip">
                {mode === 'cipher' &&
                  `LOCKED ${Math.min(cipherLockedCount, glyphs.length)}/${glyphs.length}`}
                {mode === 'slot' && 'EASING · cubic-bezier(0.23, 1, 0.32, 1)'}
                {mode === 'wave' && 'SPRING · cubic-bezier(0.22, 1.48, 0.36, 1)'}
                {mode === 'spotlight' &&
                  `${spotHud.active ? 'MANUAL BEAM' : 'AUTO ORBIT'} · X ${spotHud.x}% / Y ${spotHud.y}%`}
                {mode === 'typewriter' &&
                  `STREAM ${Math.min(typedCount, glyphs.length)}/${glyphs.length} · ${isTyping ? 'TYPING' : 'READY'}`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
