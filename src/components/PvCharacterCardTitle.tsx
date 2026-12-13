import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  Clock,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Type,
} from 'lucide-react';
import './PvCharacterCardTitle.css';

type CardStyleId = 'arknights' | 'starrail' | 'nikke' | 'zzz';

interface CardStylePreset {
  id: CardStyleId;
  label: string;
  tag: string;
  defaultName: string;
  defaultCodename: string;
  defaultFaction: string;
  defaultCv: string;
  roleBadge: string;
  stars: number;
  serial: string;
}

const STYLE_PRESETS: CardStylePreset[] = [
  {
    id: 'arknights',
    label: '工业机能档案',
    tag: '冷灰警示橙',
    defaultName: '苍穹行者',
    defaultCodename: 'AETHERIA',
    defaultFaction: 'SECTOR-07 // TACTICAL',
    defaultCv: 'CV. 樱井晴香',
    roleBadge: 'VANGUARD · 先锋',
    stars: 6,
    serial: 'OP-084 // CLASS-A',
  },
  {
    id: 'starrail',
    label: '星夜鎏金立绘卡',
    tag: '深蓝鎏金青',
    defaultName: '白夜·霜华',
    defaultCodename: 'SHIROYA',
    defaultFaction: 'ASTRAL // DIVISION 03',
    defaultCv: 'CV. 水濑千夏',
    roleBadge: 'VANGUARD · 破晓',
    stars: 5,
    serial: 'ASTRAL // UNIT-05',
  },
  {
    id: 'nikke',
    label: '绯红战术战报',
    tag: '深黑绯红',
    defaultName: '绯刃·零式',
    defaultCodename: 'CRIMSON-0',
    defaultFaction: 'AEGIS // DIVISION-09',
    defaultCv: 'CV. 神谷光',
    roleBadge: 'SSR · BURST III',
    stars: 5,
    serial: 'TAC-001 // RED',
  },
  {
    id: 'zzz',
    label: '街头涂鸦名牌',
    tag: '高对比荧光绿黑',
    defaultName: '苍月·凛',
    defaultCodename: 'AOTSUKI',
    defaultFaction: 'STUDIO 06 // METRO',
    defaultCv: 'CV. 高桥铃音',
    roleBadge: 'S-RANK · STRIKER',
    stars: 5,
    serial: 'POP-STAGE // 06',
  },
];

function FactionEmblem({ styleId }: { styleId: CardStyleId }) {
  if (styleId === 'arknights') {
    return (
      <svg className="pvchar-emblem-svg" viewBox="0 0 88 88" aria-hidden="true">
        <polygon
          className="pvchar-emblem-stroke"
          points="44,6 77,25 77,63 44,82 11,63 11,25"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        />
        <polygon
          className="pvchar-emblem-inner"
          points="44,18 66,31 66,57 44,70 22,57 22,31"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
          opacity="0.65"
        />
        <path
          d="M28 52 L44 26 L60 52 M35 45 L53 45"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="square"
        />
      </svg>
    );
  }
  if (styleId === 'starrail') {
    return (
      <svg className="pvchar-emblem-svg" viewBox="0 0 88 88" aria-hidden="true">
        <circle
          className="pvchar-emblem-stroke"
          cx="44"
          cy="44"
          r="34"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeDasharray="16 6"
        />
        <path
          className="pvchar-emblem-inner"
          d="M44 10 L51 37 L78 44 L51 51 L44 78 L37 51 L10 44 L37 37 Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        />
        <circle cx="44" cy="44" r="5" fill="currentColor" />
      </svg>
    );
  }
  if (styleId === 'nikke') {
    return (
      <svg className="pvchar-emblem-svg" viewBox="0 0 88 88" aria-hidden="true">
        <path
          className="pvchar-emblem-stroke"
          d="M44 8 L74 20 L68 58 L44 80 L20 58 L14 20 Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        />
        <path
          className="pvchar-emblem-inner"
          d="M24 32 L44 46 L64 32 M28 48 L44 60 L60 48"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
        />
        <line x1="44" y1="16" x2="44" y2="68" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
      </svg>
    );
  }
  return (
    <svg className="pvchar-emblem-svg" viewBox="0 0 88 88" aria-hidden="true">
      <rect
        className="pvchar-emblem-stroke"
        x="12"
        y="12"
        width="64"
        height="64"
        transform="rotate(8 44 44)"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
      />
      <polygon
        className="pvchar-emblem-inner"
        points="49,18 27,48 43,48 38,70 61,40 45,40"
        fill="currentColor"
      />
    </svg>
  );
}

export function PvCharacterCardTitle() {
  const sectionRef = useRef<HTMLElement>(null);
  const inViewRef = useRef(true);

  const [styleId, setStyleId] = useState<CardStyleId>('arknights');
  const [charName, setCharName] = useState(STYLE_PRESETS[0].defaultName);
  const [codename, setCodename] = useState(STYLE_PRESETS[0].defaultCodename);
  const [faction, setFaction] = useState(STYLE_PRESETS[0].defaultFaction);
  const [cvCredit, setCvCredit] = useState(STYLE_PRESETS[0].defaultCv);

  const [slowMo, setSlowMo] = useState(false);
  const [autoLoop, setAutoLoop] = useState(true);
  const [playKey, setPlayKey] = useState(1);
  const [elapsedSec, setElapsedSec] = useState(0);

  const slowMoRef = useRef(slowMo);
  const autoLoopRef = useRef(autoLoop);
  const cycleStartRef = useRef(performance.now());

  slowMoRef.current = slowMo;
  autoLoopRef.current = autoLoop;

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) inViewRef.current = entry.isIntersecting;
      },
      { threshold: 0.05 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Choreography timeline tracker + auto-loop scheduler
  useEffect(() => {
    cycleStartRef.current = performance.now();
    setElapsedSec(0);

    let rafId = 0;
    let lastTs = performance.now();
    let localElapsed = 0;
    let lastUiUpdate = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (!inViewRef.current) {
        lastTs = now;
        return;
      }

      const dt = Math.min((now - lastTs) / 1000, 0.06);
      lastTs = now;
      const rate = slowMoRef.current ? 0.5 : 1;
      localElapsed += dt * rate;

      const totalCycle = 3.6;
      if (autoLoopRef.current && localElapsed >= totalCycle) {
        localElapsed = 0;
        setPlayKey((k) => k + 1);
      }

      if (now - lastUiUpdate > 50) {
        lastUiUpdate = now;
        setElapsedSec(Math.min(localElapsed, totalCycle));
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playKey]);

  const applyStylePreset = (preset: CardStylePreset) => {
    setStyleId(preset.id);
    setCharName(preset.defaultName);
    setCodename(preset.defaultCodename);
    setFaction(preset.defaultFaction);
    setCvCredit(preset.defaultCv);
    setPlayKey((k) => k + 1);
  };

  const triggerReplay = () => {
    setPlayKey((k) => k + 1);
  };

  const activePreset =
    STYLE_PRESETS.find((p) => p.id === styleId) ?? STYLE_PRESETS[0];
  const nameChars = Array.from(charName.trim() || '未知角色');
  const speedScale = slowMo ? 2 : 1;
  const timelinePct = Math.min(100, (elapsedSec / 2.2) * 100);

  return (
    <section
      ref={sectionRef}
      id="pvchartitle"
      className="section-block pvchar-section"
    >
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 89 / 90 · PV 文字排版 · CHARACTER REVEAL TITLE
            </div>
            <h2 className="specimen-title">
              角色 PV 登场姓名卡与阵营徽章片头{' '}
              <span className="serif-italic">Character Reveal Card</span>
            </h2>
          </div>
          <p className="specimen-desc">
            高还原工业机能 / 轻奢星夜 / 战术战报 / 街头涂鸦四大风格角色演示 PV 定格姓名卡。融合巨幅英文代号水印、斜切动能色带、逐字遮罩姓名与徽章落锁，支持 0.5× 慢放逐帧研究。
          </p>
        </div>

        <div className="pvchar-shell">
          {/* Top Art Direction Presets & Study Toggles */}
          <div className="pvchar-toolbar">
            <div className="pvchar-presets" role="tablist" aria-label="美术流派预设">
              {STYLE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  role="tab"
                  aria-selected={styleId === preset.id}
                  className={`pvchar-preset-btn ${styleId === preset.id ? 'active' : ''}`}
                  onClick={() => applyStylePreset(preset)}
                >
                  <span>{preset.label}</span>
                  <span className="pvchar-preset-tag">{preset.tag}</span>
                </button>
              ))}
            </div>

            <div className="pvchar-actions">
              <button
                type="button"
                className="pvchar-replay-btn"
                onClick={triggerReplay}
              >
                <RotateCcw size={14} />
                <span>重播登场定格</span>
              </button>

              <button
                type="button"
                className={`pvchar-study-btn ${slowMo ? 'active' : ''}`}
                onClick={() => {
                  setSlowMo((v) => !v);
                  setPlayKey((k) => k + 1);
                }}
              >
                <Clock size={14} />
                <span>0.5× 慢放逐帧研究</span>
              </button>

              <button
                type="button"
                className={`pvchar-loop-btn ${autoLoop ? 'active' : ''}`}
                onClick={() => setAutoLoop((v) => !v)}
              >
                <RefreshCw size={14} />
                <span>自动循环</span>
              </button>
            </div>
          </div>

          {/* 16:9 Widescreen Choreographed Reveal Stage */}
          <div className="pvchar-stage-wrap">
            <div
              key={playKey}
              className={`pvchar-stage pvchar-theme-${styleId}`}
              style={{ '--pvchar-speed': speedScale } as CSSProperties}
            >
              {/* Subtle Texture & Technical Grid */}
              <div className="pvchar-bg-grid" aria-hidden="true" />
              <div className="pvchar-vignette" aria-hidden="true" />

              {/* Stylized Character Silhouette Backdrop */}
              <svg
                className="pvchar-silhouette"
                viewBox="0 0 600 540"
                aria-hidden="true"
              >
                <path
                  d="M368 48 C416 74 446 132 454 202 L512 248 L470 302 L536 474 L430 540 L218 540 L256 364 L198 318 L272 224 C276 138 308 72 368 48 Z"
                  fill="currentColor"
                />
                <polygon
                  points="116,448 548,74 562,88 130,462"
                  fill="currentColor"
                  opacity="0.45"
                />
              </svg>

              {/* Oversized Background English Watermark */}
              <div className="pvchar-watermark mono" aria-hidden="true">
                {codename.trim() || 'CODENAME'}
              </div>

              {/* Angled Kinetic Color Accent Slash Bar */}
              <div className="pvchar-slash-bar" aria-hidden="true" />
              <div className="pvchar-slash-thin" aria-hidden="true" />

              {/* Animated Hairline Frame Brackets */}
              <div className="pvchar-brackets" aria-hidden="true">
                <span className="pvchar-br tl" />
                <span className="pvchar-br tr" />
                <span className="pvchar-br bl" />
                <span className="pvchar-br br" />
              </div>

              {/* Top Metadata Strip */}
              <div className="pvchar-top-meta mono">
                <span className="pvchar-serial">{activePreset.serial}</span>
                <span className="pvchar-meta-rule" />
                <span className="pvchar-faction-top">
                  {faction.trim() || 'FACTION'}
                </span>
              </div>

              {/* Core Title Composition */}
              <div className="pvchar-content">
                <div className="pvchar-left-col">
                  {/* Role & Rarity Stars */}
                  <div className="pvchar-rarity-row">
                    <div className="pvchar-stars" aria-label={`${activePreset.stars} 星稀有度`}>
                      {Array.from({ length: activePreset.stars }, (_, i) => (
                        <span
                          key={i}
                          className="pvchar-star"
                          style={{ '--i': i } as CSSProperties}
                        >
                          ★
                        </span>
                      ))}
                    </div>
                    <span className="pvchar-role-tag mono">
                      {activePreset.roleBadge}
                    </span>
                  </div>

                  {/* Bold Chinese Character Name with Staggered Mask Reveal */}
                  <div className="pvchar-name-row">
                    {nameChars.map((ch, idx) => (
                      <span key={`${ch}-${idx}`} className="pvchar-char-mask">
                        <span
                          className="pvchar-char"
                          style={{ '--char-i': idx } as CSSProperties}
                        >
                          {ch}
                        </span>
                      </span>
                    ))}
                  </div>

                  {/* Codename + Accent Rule */}
                  <div className="pvchar-codename-row">
                    <span className="pvchar-codename-bar" />
                    <span className="pvchar-codename-text mono">
                      {codename.trim() || 'CODENAME'}
                    </span>
                  </div>

                  {/* CV / VA Credit Line */}
                  <div className="pvchar-cv-row mono">
                    <span className="pvchar-cv-dot" />
                    <span>{cvCredit.trim() || 'CV. VOICE ACTOR'}</span>
                    <span className="pvchar-cv-sep">//</span>
                    <span>{faction.trim() || 'SQUAD'}</span>
                  </div>
                </div>

                {/* Geometric Faction Emblem Right Lockup */}
                <div className="pvchar-emblem-box">
                  <FactionEmblem styleId={styleId} />
                  <div className="pvchar-emblem-caption mono">
                    <span>FACTION EMBLEM</span>
                    <strong>{activePreset.label}</strong>
                  </div>
                </div>
              </div>

              {/* Stage Study HUD */}
              <div className="pvchar-stage-hud mono">
                <div className="pvchar-hud-left">
                  <span className="pvchar-speed-chip">
                    {slowMo ? 'SLOW-MO 0.5× 逐帧拉片' : 'REALTIME 1.0×'}
                  </span>
                  <span className="pvchar-cue-text">
                    {elapsedSec < 0.35
                      ? 'CUE 01 · 遮罩裁切与色带斜切'
                      : elapsedSec < 0.85
                        ? 'CUE 02 · 角色姓名逐字升起'
                        : elapsedSec < 1.35
                          ? 'CUE 03 · 阵营徽章与星级落锁'
                          : 'CUE 04 · 定格保持与呼吸漂移'}
                  </span>
                </div>
                <span className="pvchar-timecode">
                  T+{elapsedSec.toFixed(2)}s
                </span>
              </div>

              {/* Choreography Timeline Scrub Progress */}
              <div className="pvchar-progress-track" aria-hidden="true">
                <div
                  className="pvchar-progress-fill"
                  style={{ width: `${timelinePct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Editable Inputs Deck */}
          <div className="pvchar-editor-deck">
            <div className="pvchar-editor-head">
              <Type size={14} />
              <span>自定义角色片头文案（修改后即时生效，点击「重播登场定格」观察入场曲线）</span>
              <span className="pvchar-editor-badge mono">
                <Sparkles size={12} /> 16:9 WIDESCREEN
              </span>
            </div>

            <div className="pvchar-inputs-grid">
              <label className="pvchar-field">
                <span>角色姓名</span>
                <input
                  type="text"
                  maxLength={12}
                  value={charName}
                  onChange={(e) => setCharName(e.target.value)}
                />
              </label>

              <label className="pvchar-field">
                <span>英文代号 / 水印</span>
                <input
                  type="text"
                  maxLength={18}
                  value={codename}
                  onChange={(e) => setCodename(e.target.value.toUpperCase())}
                />
              </label>

              <label className="pvchar-field">
                <span>所属阵营 / 编号</span>
                <input
                  type="text"
                  maxLength={24}
                  value={faction}
                  onChange={(e) => setFaction(e.target.value.toUpperCase())}
                />
              </label>

              <label className="pvchar-field">
                <span>声优落款 (CV / VA)</span>
                <input
                  type="text"
                  maxLength={20}
                  value={cvCredit}
                  onChange={(e) => setCvCredit(e.target.value)}
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
