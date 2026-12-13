import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  Clock,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Type,
} from 'lucide-react';
import './PvChapterTitleCard.css';

type SlateTemplateId = 'act' | 'boss' | 'release' | 'poetic';

interface SlateTemplateSpec {
  id: SlateTemplateId;
  label: string;
  en: string;
  defaultTitle: string;
  defaultSub: string;
  defaultDate: string;
  backdropMark: string;
  platforms: string[];
}

const SLATE_TEMPLATES: SlateTemplateSpec[] = [
  {
    id: 'act',
    label: '章节幕间',
    en: 'ACT TITLE',
    defaultTitle: '第四幕 · 群星坠落之夜',
    defaultSub: 'ACT IV — THE NIGHT STARS DESCEND',
    defaultDate: 'CHAPTER 04 // INTERLUDE',
    backdropMark: 'ACT IV',
    platforms: [],
  },
  {
    id: 'boss',
    label: 'BOSS 降临红幕',
    en: 'BOSS REVEAL',
    defaultTitle: '终焉裁决者 · 阿瑞斯',
    defaultSub: 'WARNING // CALAMITY CLASS ENTITY DETECTED',
    defaultDate: 'THREAT LEVEL : OMEGA-09',
    backdropMark: 'DANGER',
    platforms: [],
  },
  {
    id: 'release',
    label: '版本定档落版',
    en: 'RELEASE SLATE',
    defaultTitle: 'V3.4「星海回响」全平台公测',
    defaultSub: 'ECHOES BEYOND THE HORIZON',
    defaultDate: '2026.12.24',
    backdropMark: 'V3.4',
    platforms: ['PC', 'iOS', 'Android', 'PlayStation 5'],
  },
  {
    id: 'poetic',
    label: '极简日系诗意片头',
    en: 'POETIC OPENER',
    defaultTitle: '在黎明尚未命名之前',
    defaultSub: 'BEFORE THE DAWN RECEIVES ITS NAME',
    defaultDate: 'PROLOGUE · 序章',
    backdropMark: '零',
    platforms: [],
  },
];

interface DustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
}

export function PvChapterTitleCard() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inViewRef = useRef(true);

  const [templateId, setTemplateId] = useState<SlateTemplateId>('act');
  const [mainTitle, setMainTitle] = useState(SLATE_TEMPLATES[0].defaultTitle);
  const [subTitle, setSubTitle] = useState(SLATE_TEMPLATES[0].defaultSub);
  const [dateLine, setDateLine] = useState(SLATE_TEMPLATES[0].defaultDate);

  const [slowMo, setSlowMo] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [playKey, setPlayKey] = useState(1);
  const [elapsedSec, setElapsedSec] = useState(0);

  const templateRef = useRef<SlateTemplateId>(templateId);
  const slowMoRef = useRef(slowMo);
  const loopRef = useRef(loopEnabled);

  templateRef.current = templateId;
  slowMoRef.current = slowMo;
  loopRef.current = loopEnabled;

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

  // HiDPI Canvas ambient atmospheric starlight / ember particles
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 900;
    let height = 500;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const particles: DustParticle[] = Array.from({ length: 68 }, (_, i) => ({
      x: ((i * 137.5) % 100) / 100,
      y: ((i * 73.1) % 100) / 100,
      vx: (Math.sin(i * 1.7) * 0.015),
      vy: -0.014 - (i % 5) * 0.006,
      r: 0.8 + (i % 4) * 0.65,
      alpha: 0.25 + (i % 6) * 0.11,
      phase: i * 0.6,
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(300, Math.round(rect.width));
      height = Math.max(200, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let rafId = 0;
    let lastTs = performance.now();
    let clock = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (!inViewRef.current) {
        lastTs = now;
        return;
      }

      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      const speedMul = slowMoRef.current ? 0.5 : 1;
      clock += dt * speedMul;

      ctx.clearRect(0, 0, width, height);
      const tpl = templateRef.current;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        const driftX = tpl === 'boss' ? p.vx * 2.2 : p.vx;
        const driftY = tpl === 'boss' ? p.vy * 2.5 : tpl === 'release' ? p.vy * 1.35 : p.vy * 0.7;

        p.x = (p.x + driftX * dt * speedMul + 1) % 1;
        p.y = (p.y + driftY * dt * speedMul + 1) % 1;

        const px = p.x * width;
        const py = p.y * height;
        const twinkle = 0.55 + 0.45 * Math.sin(clock * 2.2 + p.phase);

        if (tpl === 'release') {
          ctx.fillStyle = i % 3 === 0 ? '#e6c27a' : i % 3 === 1 ? '#38bdf8' : '#ffffff';
          ctx.globalAlpha = p.alpha * twinkle * 0.95;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 1.25, 0, Math.PI * 2);
          ctx.fill();
        } else if (tpl === 'boss') {
          ctx.fillStyle = i % 2 === 0 ? '#ff3b30' : '#ff9f43';
          ctx.globalAlpha = p.alpha * twinkle * 0.8;
          ctx.fillRect(px, py, p.r * 2.4, p.r * 1.1);
        } else if (tpl === 'act') {
          ctx.fillStyle = i % 4 === 0 ? '#38bdf8' : '#f4f5f7';
          ctx.globalAlpha = p.alpha * twinkle * 0.45;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 0.95, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Poetic gentle film dust
          ctx.fillStyle = '#e5e7eb';
          ctx.globalAlpha = p.alpha * twinkle * 0.28;
          ctx.beginPath();
          ctx.arc(px, py, p.r * 0.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  // Playback timer & auto-loop
  useEffect(() => {
    setElapsedSec(0);
    let rafId = 0;
    let lastTs = performance.now();
    let localSec = 0;
    let lastUi = 0;

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (!inViewRef.current) {
        lastTs = now;
        return;
      }
      const dt = Math.min((now - lastTs) / 1000, 0.06);
      lastTs = now;
      localSec += dt * (slowMoRef.current ? 0.5 : 1);

      const cycleDuration = 4.2;
      if (loopRef.current && localSec >= cycleDuration) {
        localSec = 0;
        setPlayKey((k) => k + 1);
      }

      if (now - lastUi > 55) {
        lastUi = now;
        setElapsedSec(Math.min(localSec, cycleDuration));
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playKey]);

  const handleSelectTemplate = (tpl: SlateTemplateSpec) => {
    setTemplateId(tpl.id);
    setMainTitle(tpl.defaultTitle);
    setSubTitle(tpl.defaultSub);
    setDateLine(tpl.defaultDate);
    setPlayKey((k) => k + 1);
  };

  const activeTemplate =
    SLATE_TEMPLATES.find((t) => t.id === templateId) ?? SLATE_TEMPLATES[0];
  const speedScale = slowMo ? 2 : 1;

  const frames = Math.floor((elapsedSec % 1) * 24);
  const secs = Math.floor(elapsedSec);
  const tcText = `00:00:${String(secs).padStart(2, '0')}:${String(frames).padStart(2, '0')}`;

  return (
    <section
      ref={sectionRef}
      id="pvchapter"
      className="section-block pvchap-section"
    >
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 90 / 90 · PV 文字排版 · PV CHAPTER TITLE CARD
            </div>
            <h2 className="specimen-title">
              PV 章节幕间标题与版本定档落版{' '}
              <span className="serif-italic">PV Chapter Slate</span>
            </h2>
          </div>
          <p className="specimen-desc">
            覆盖游戏 PV 最核心的 4 类电影级幕间落版模板：章节字距呼吸光扫、BOSS 绯红切幕故障冲击、版本定档星尘落版与极简日系诗意片头，内置 0.5× 慢放拉片模式。
          </p>
        </div>

        <div className="pvchap-shell">
          {/* Top Switcher & Controls */}
          <div className="pvchap-toolbar">
            <div className="pvchap-tabs" role="tablist" aria-label="PV 片头模板">
              {SLATE_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  role="tab"
                  aria-selected={templateId === tpl.id}
                  className={`pvchap-tab ${templateId === tpl.id ? 'active' : ''}`}
                  onClick={() => handleSelectTemplate(tpl)}
                >
                  <span>{tpl.label}</span>
                  <span className="pvchap-tab-en mono">{tpl.en}</span>
                </button>
              ))}
            </div>

            <div className="pvchap-actions">
              <button
                type="button"
                className="pvchap-replay-btn"
                onClick={() => setPlayKey((k) => k + 1)}
              >
                <RotateCcw size={14} />
                <span>重播片头</span>
              </button>

              <button
                type="button"
                className={`pvchap-toggle-btn ${slowMo ? 'active' : ''}`}
                onClick={() => {
                  setSlowMo((v) => !v);
                  setPlayKey((k) => k + 1);
                }}
              >
                <Clock size={14} />
                <span>0.5× 慢放研究</span>
              </button>

              <button
                type="button"
                className={`pvchap-toggle-btn pvchap-loop-btn ${loopEnabled ? 'active' : ''}`}
                onClick={() => setLoopEnabled((v) => !v)}
              >
                <RefreshCw size={14} />
                <span>循环预览</span>
              </button>
            </div>
          </div>

          {/* 16:9 Cinema Slate Viewport */}
          <div className="pvchap-stage-wrap">
            <div className={`pvchap-stage pvchap-tpl-${templateId}`}>
              {/* Persistent HiDPI Canvas for Starlight / Embers / Film Dust */}
              <canvas ref={canvasRef} className="pvchap-canvas" aria-hidden="true" />

              {/* Animated Template Layer (remounts cleanly on replay) */}
              <div
                key={playKey}
                className="pvchap-anim-layer"
                style={{ '--pvchap-speed': speedScale } as CSSProperties}
              >
                {/* Template 1: ACT TITLE */}
                {templateId === 'act' && (
                  <div className="pvchap-act">
                    <div className="pvchap-act-roman serif-italic" aria-hidden="true">
                      {activeTemplate.backdropMark}
                    </div>
                    <div className="pvchap-act-flare" aria-hidden="true" />
                    <div className="pvchap-act-rule top" aria-hidden="true" />
                    <div className="pvchap-act-sub mono">{subTitle}</div>
                    <h3 className="pvchap-act-title">{mainTitle}</h3>
                    <div className="pvchap-act-date mono">{dateLine}</div>
                    <div className="pvchap-act-rule bottom" aria-hidden="true" />
                  </div>
                )}

                {/* Template 2: BOSS REVEAL */}
                {templateId === 'boss' && (
                  <div className="pvchap-boss">
                    <div className="pvchap-boss-stripe top" aria-hidden="true">
                      <span className="mono">
                        WARNING // HOSTILE ENTITY DETECTED // EVACUATE SECTOR // WARNING // HOSTILE ENTITY DETECTED //
                      </span>
                    </div>
                    <div className="pvchap-boss-slash" aria-hidden="true" />
                    <div className="pvchap-boss-core">
                      <div className="pvchap-boss-alert mono">{subTitle}</div>
                      <h3
                        className="pvchap-boss-title"
                        data-text={mainTitle}
                      >
                        {mainTitle}
                      </h3>
                      <div className="pvchap-boss-meta mono">{dateLine}</div>
                    </div>
                    <div className="pvchap-boss-stripe bottom" aria-hidden="true">
                      <span className="mono">
                        CRITICAL IMPACT // LOCK ON // CRITICAL IMPACT // LOCK ON // CRITICAL IMPACT //
                      </span>
                    </div>
                  </div>
                )}

                {/* Template 3: RELEASE SLATE */}
                {templateId === 'release' && (
                  <div className="pvchap-release">
                    <div className="pvchap-release-halo" aria-hidden="true" />
                    <div className="pvchap-release-ring" aria-hidden="true" />
                    <div className="pvchap-release-sub mono">{subTitle}</div>
                    <h3 className="pvchap-release-title">{mainTitle}</h3>
                    <div className="pvchap-release-date-wrap">
                      <span className="pvchap-release-date mono">{dateLine}</span>
                    </div>
                    <div className="pvchap-platforms mono">
                      {activeTemplate.platforms.map((plat, i) => (
                        <span
                          key={plat}
                          className="pvchap-plat-pill"
                          style={{ '--i': i } as CSSProperties}
                        >
                          {plat}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Template 4: POETIC OPENER */}
                {templateId === 'poetic' && (
                  <div className="pvchap-poetic">
                    <div className="pvchap-poetic-vignette" aria-hidden="true" />
                    <div className="pvchap-poetic-kanji" aria-hidden="true">
                      {activeTemplate.backdropMark}
                    </div>
                    <div className="pvchap-poetic-date mono">{dateLine}</div>
                    <div className="pvchap-poetic-line-wrap">
                      <span className="pvchap-poetic-hairline left" />
                      <h3 className="pvchap-poetic-title">{mainTitle}</h3>
                      <span className="pvchap-poetic-hairline right" />
                    </div>
                    <div className="pvchap-poetic-sub serif-italic">
                      {subTitle}
                    </div>
                  </div>
                )}
              </div>

              {/* Cinema Timecode HUD */}
              <div className="pvchap-hud mono">
                <span className="pvchap-hud-tag">
                  {activeTemplate.en} · {slowMo ? '0.5× SLOW-MO' : '24FPS REALTIME'}
                </span>
                <span className="pvchap-hud-tc">TC {tcText}</span>
              </div>
            </div>
          </div>

          {/* Custom Copy Controls */}
          <div className="pvchap-editor">
            <div className="pvchap-editor-head">
              <Type size={14} />
              <span>自定义幕间标题与定档落版文案</span>
              <span className="pvchap-editor-chip mono">
                <Sparkles size={12} /> 2.39 / 16:9 CINEMA SLATE
              </span>
            </div>

            <div className="pvchap-inputs">
              <label className="pvchap-field">
                <span>主标题 (Main Title)</span>
                <input
                  type="text"
                  maxLength={28}
                  value={mainTitle}
                  onChange={(e) => setMainTitle(e.target.value)}
                />
              </label>

              <label className="pvchap-field">
                <span>副标题 / 英文幕号 (Subtitle)</span>
                <input
                  type="text"
                  maxLength={44}
                  value={subTitle}
                  onChange={(e) => setSubTitle(e.target.value)}
                />
              </label>

              <label className="pvchap-field">
                <span>定档日期 / 章节编号 (Date / Tag)</span>
                <input
                  type="text"
                  maxLength={26}
                  value={dateLine}
                  onChange={(e) => setDateLine(e.target.value)}
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
