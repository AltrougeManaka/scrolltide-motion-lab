import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Grid,
  Layers,
  RotateCcw,
  Sun,
  Type,
} from 'lucide-react';
import './EditorialKineticGrid.css';

type PaperTheme = 'obsidian' | 'alabaster';

interface EditorialIndexRow {
  id: string;
  num: string;
  en: string;
  zh: string;
  spec: string;
  marquee: string;
  year: string;
  colophonNote: string;
}

const HEADLINE_PRESETS: string[] = [
  'DESIGN SYSTEMS · 01',
  'SWISS GRID · 1961',
  'KINETIC TYPE · 04',
];

const EDITORIAL_ROWS: EditorialIndexRow[] = [
  {
    id: 'row-01',
    num: '01',
    en: 'MODULAR PROPORTION',
    zh: '模数网格比例系统',
    spec: 'GRID 12×8 · RATIO 1.618',
    marquee: 'MODULAR PROPORTION · 12-COL SWISS HAIRLINE · GOLDEN RATIO 1.618 · ',
    year: '1958',
    colophonNote: '12 栏建筑级细线模数网格，以严密几何秩序承载非对称版面张力',
  },
  {
    id: 'row-02',
    num: '02',
    en: 'OPTICAL KERNING WAVE',
    zh: '光学字距呼吸韵律',
    spec: 'TRACK +0.065EM · RAF',
    marquee: 'OPTICAL KERNING BREATH · CONTINUOUS PHASE WAVE · 60FPS TRANSFORM · ',
    year: '1964',
    colophonNote: '通过逐字相位正弦波驱动微字距与基线呼吸，兼顾阅读节奏与视觉律动',
  },
  {
    id: 'row-03',
    num: '03',
    en: 'HIGH-CONTRAST SWEEP',
    zh: '高反差剪裁反白扫掠',
    spec: 'CLIP-PATH INSET(0%)',
    marquee: 'HIGH-CONTRAST INVERSION · DUAL LAYER CLIP-PATH WIPE · ZERO REPAINT · ',
    year: '1972',
    colophonNote: '双层同位排版叠层 + clip-path: inset 幕布扫掠，实现刀锋般干脆的黑白反白切换',
  },
  {
    id: 'row-04',
    num: '04',
    en: 'ASYMMETRIC BALANCE',
    zh: '非对称视觉力学平衡',
    spec: 'SHEAR ±14° · LEADING',
    marquee: 'ASYMMETRIC TYPOGRAPHY · OBLIQUE SHEAR ANGLE · DYNAMIC LINE HEIGHT · ',
    year: '1981',
    colophonNote: '实时调节行高密度与倾斜切变角，观察字块重量在画报空间中的重心迁移',
  },
  {
    id: 'row-05',
    num: '05',
    en: 'KINETIC BROADSIDE',
    zh: '动态编排杂志画报',
    spec: 'STAGGERED CHOREO',
    marquee: 'KINETIC EDITORIAL POSTER · STAGGERED MASK ENTRANCE · ARCHIVAL PRINT · ',
    year: '2026',
    colophonNote: '一键重演遮罩升起与横幅剪裁编舞，在暗曜石与瑞士暖白纸张间自由切换',
  },
];

export function EditorialKineticGrid() {
  const sectionRef = useRef<HTMLElement>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const inViewRef = useRef<boolean>(true);
  const breathOnRef = useRef<boolean>(true);

  const [paper, setPaper] = useState<PaperTheme>('obsidian');
  const [headline, setHeadline] = useState<string>(HEADLINE_PRESETS[0]);
  const [breathEnabled, setBreathEnabled] = useState<boolean>(true);
  const [lineHeight, setLineHeight] = useState<number>(0.96);
  const [skewDeg, setSkewDeg] = useState<number>(-4);
  const [replayKey, setReplayKey] = useState<number>(0);
  const [pinnedRowId, setPinnedRowId] = useState<string | null>(null);
  const [hoveredRowId, setHoveredRowId] = useState<string | null>(null);

  useEffect(() => {
    breathOnRef.current = breathEnabled;
  }, [breathEnabled]);

  const displayHeadline = headline.trim().length > 0 ? headline : HEADLINE_PRESETS[0];
  const chars = useMemo(() => Array.from(displayHeadline), [displayHeadline]);
  charRefs.current.length = chars.length;

  // IntersectionObserver to pause rAF offscreen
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

  // Zero-rerender rAF Kerning Breath Wave directly driving CSS custom vars on character spans
  useEffect(() => {
    let rafId = 0;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let phase = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;

      if (inViewRef.current) {
        if (breathOnRef.current && !reduced) {
          phase += dt * 2.15;
          const nodes = charRefs.current;
          for (let i = 0; i < nodes.length; i += 1) {
            const node = nodes[i];
            if (!node) continue;
            const wave = Math.sin(phase - i * 0.42);
            const kernPx = (wave * 0.5 + 0.5) * 4.2;
            const liftPx = Math.cos(phase - i * 0.42) * 2.4;
            node.style.setProperty('--char-kern', `${kernPx.toFixed(2)}px`);
            node.style.setProperty('--char-lift', `${liftPx.toFixed(2)}px`);
          }
        } else {
          const nodes = charRefs.current;
          for (let i = 0; i < nodes.length; i += 1) {
            const node = nodes[i];
            if (!node) continue;
            node.style.setProperty('--char-kern', '0px');
            node.style.setProperty('--char-lift', '0px');
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [chars.length, replayKey]);

  const activeRow =
    EDITORIAL_ROWS.find((r) => r.id === (hoveredRowId ?? pinnedRowId)) ?? EDITORIAL_ROWS[0];

  const heroStyle: CSSProperties = {
    '--edgrid-leading': lineHeight.toFixed(2),
    '--edgrid-skew': `${skewDeg}deg`,
  } as CSSProperties;

  const handleReplay = () => {
    setReplayKey((k) => k + 1);
  };

  return (
    <section ref={sectionRef} id="editorialgrid" className="section-block edgrid-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">文字排版 · SWISS KINETIC EDITORIAL POSTER</div>
            <h2 className="specimen-title">
              瑞士网格动态排版画报与字距呼吸台 <span className="serif-italic">Swiss Kinetic Grid</span>
            </h2>
          </div>
          <p className="specimen-desc">
            致敬国际主义瑞士平面排版的动态画报引擎：支持暗曜石与暖白纸双材质切换、逐字相位字距呼吸波、悬停高反差剪裁反白扫掠与横幅跑马灯预览。
          </p>
        </div>

        {/* Studio Controls */}
        <div className="edgrid-controls">
          <div className="edgrid-controls-row">
            <div className="edgrid-input-group">
              <label className="edgrid-input-wrap">
                <Type size={14} style={{ color: 'var(--ink-muted)', flexShrink: 0 }} />
                <input
                  type="text"
                  maxLength={28}
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="输入巨幅展示标题…"
                  aria-label="自定义主标题"
                />
              </label>

              <div className="edgrid-preset-chips" aria-label="快捷标题预设">
                {HEADLINE_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`edgrid-chip ${headline === preset ? 'is-active' : ''}`}
                    onClick={() => {
                      setHeadline(preset);
                      setReplayKey((k) => k + 1);
                    }}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="edgrid-action-group">
              <div className="edgrid-theme-toggle" role="group" aria-label="画报材质主题">
                <button
                  type="button"
                  className={`edgrid-theme-btn ${paper === 'obsidian' ? 'is-active' : ''}`}
                  onClick={() => setPaper('obsidian')}
                >
                  <Layers size={12} />
                  暗曜石
                </button>
                <button
                  type="button"
                  className={`edgrid-theme-btn ${paper === 'alabaster' ? 'is-active' : ''}`}
                  onClick={() => setPaper('alabaster')}
                >
                  <Sun size={12} />
                  瑞士白纸
                </button>
              </div>

              <button
                type="button"
                className={`edgrid-toggle-btn ${breathEnabled ? 'is-active' : ''}`}
                aria-pressed={breathEnabled}
                onClick={() => setBreathEnabled((b) => !b)}
              >
                <Activity size={13} />
                字距呼吸波 {breathEnabled ? 'ON' : 'OFF'}
              </button>

              <button type="button" className="edgrid-replay-btn" onClick={handleReplay}>
                <RotateCcw size={13} />
                重播编排
              </button>
            </div>
          </div>

          <div className="edgrid-sliders-row">
            <label className="edgrid-slider">
              <span className="edgrid-slider-label">行高密度 (Leading)</span>
              <input
                type="range"
                min={0.82}
                max={1.32}
                step={0.02}
                value={lineHeight}
                onChange={(e) => setLineHeight(Number(e.target.value))}
              />
              <span className="edgrid-slider-val">{lineHeight.toFixed(2)}</span>
            </label>

            <label className="edgrid-slider">
              <span className="edgrid-slider-label">倾斜角度 (Oblique)</span>
              <input
                type="range"
                min={-14}
                max={14}
                step={1}
                value={skewDeg}
                onChange={(e) => setSkewDeg(Number(e.target.value))}
              />
              <span className="edgrid-slider-val">
                {skewDeg > 0 ? `+${skewDeg}°` : `${skewDeg}°`}
              </span>
            </label>
          </div>
        </div>

        {/* Swiss Editorial Poster */}
        <div className="edgrid-poster" data-paper={paper}>
          <div className="edgrid-poster-grid-bg" aria-hidden="true" />

          <div key={replayKey} className="edgrid-poster-inner">
            {/* Top Swiss Meta Strip */}
            <div className="edgrid-meta-strip">
              <div className="edgrid-meta-cell">
                <span className="edgrid-red-square" />
                <span>EDITION 01 · SWISS KINETIC ARCHIVE</span>
              </div>
              <div className="edgrid-meta-cell edgrid-meta-cell--center">
                <Grid size={12} />
                <span>12-COL MODULAR GRID · {paper === 'obsidian' ? 'OBSIDIAN' : 'ALABASTER PAPER'}</span>
              </div>
              <div className="edgrid-meta-cell edgrid-meta-cell--right">
                <span>
                  LEAD {lineHeight.toFixed(2)} / SKEW {skewDeg}° / WAVE {breathEnabled ? 'ACTIVE' : 'STATIC'}
                </span>
              </div>
            </div>

            {/* Giant Hero Display Field */}
            <div className="edgrid-hero">
              <div className="edgrid-hero-kicker">
                <span>DISPLAY SPECIMEN · 逐字相位字距呼吸台</span>
                <span>{chars.length} GLYPHS · INTERACTIVE TYPOGRAPHY</span>
              </div>

              <h3 className="edgrid-hero-headline" style={heroStyle}>
                {chars.map((ch, idx) => {
                  const isSpace = ch === ' ';
                  const isAccent = ch === '·' || ch === '/' || ch === '•';
                  return (
                    <span key={`${idx}-${ch}`} className="edgrid-char-mask">
                      <span
                        ref={(el) => {
                          charRefs.current[idx] = el;
                        }}
                        className={`edgrid-char ${isSpace ? 'edgrid-char--space' : ''} ${
                          isAccent ? 'edgrid-char--accent' : ''
                        }`}
                        style={{ '--char-i': idx } as CSSProperties}
                      >
                        {isSpace ? '\u00A0' : ch}
                      </span>
                    </span>
                  );
                })}
              </h3>

              <div className="edgrid-hero-subgrid">
                <span>
                  悬停下方任意排版索引行，触发 <strong>clip-path 反白扫掠</strong>、<strong>微字距呼吸扩张</strong> 与{' '}
                  <strong>动态横幅跑马灯</strong>
                </span>
                <span className="mono">点击任意行可锁定 / 解锁反白焦点</span>
              </div>
            </div>

            {/* Interactive Multi-Row Typographic Index */}
            <div className="edgrid-index" role="list" aria-label="瑞士动态排版索引行">
              {EDITORIAL_ROWS.map((row, rowIndex) => {
                const isPinned = pinnedRowId === row.id;
                return (
                  <button
                    key={row.id}
                    type="button"
                    role="listitem"
                    className={`edgrid-row ${isPinned ? 'is-pinned' : ''}`}
                    style={{ '--row-i': rowIndex } as CSSProperties}
                    onMouseEnter={() => setHoveredRowId(row.id)}
                    onMouseLeave={() => setHoveredRowId(null)}
                    onFocus={() => setHoveredRowId(row.id)}
                    onBlur={() => setHoveredRowId(null)}
                    onClick={() => setPinnedRowId((prev) => (prev === row.id ? null : row.id))}
                  >
                    {/* Base Normal Layer */}
                    <div className="edgrid-row-layer">
                      <span className="edgrid-row-num">
                        <span>{row.num}</span>
                      </span>
                      <span className="edgrid-row-title-col">
                        <span className="edgrid-row-en">{row.en}</span>
                        <span className="edgrid-row-zh">{row.zh}</span>
                      </span>
                      <span className="edgrid-row-marquee-col">
                        <span className="edgrid-row-static-spec">{row.spec}</span>
                      </span>
                      <span className="edgrid-row-year">{row.year}</span>
                    </div>

                    {/* High-Contrast Inverted Sweep Layer */}
                    <div className="edgrid-row-layer edgrid-row-layer--inv" aria-hidden="true">
                      <span className="edgrid-row-num">
                        <span>{row.num}</span>
                      </span>
                      <span className="edgrid-row-title-col">
                        <span className="edgrid-row-en">{row.en}</span>
                        <span className="edgrid-row-zh">{row.zh}</span>
                      </span>
                      <span className="edgrid-row-marquee-col">
                        <span className="edgrid-marquee-track">
                          <span>{row.marquee}</span>
                          <span>{row.marquee}</span>
                        </span>
                      </span>
                      <span className="edgrid-row-year">
                        {isPinned ? 'PIN' : row.year}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom Colophon */}
            <div className="edgrid-colophon">
              <span>
                <span className="edgrid-colophon-accent">INDEX {activeRow.num} · </span>
                {activeRow.colophonNote}
              </span>
              <span className="mono">{activeRow.spec}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
