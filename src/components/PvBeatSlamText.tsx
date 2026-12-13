import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Flame,
  Pause,
  Play,
  RefreshCw,
  Sliders,
  Sparkles,
  Type,
  Zap,
} from 'lucide-react';
import './PvBeatSlamText.css';

type SlamStyle = 'drop' | 'clash' | 'zoom' | 'slash';
type SlamTheme = 'manga' | 'street' | 'cyan';

interface ThemePalette {
  id: SlamTheme;
  label: string;
  swatch: string;
  accent: string;
  secondary: string;
  speedLine: string;
  speedLineBright: string;
  ring: string;
}

interface ShockwaveRing {
  radius: number;
  maxRadius: number;
  alpha: number;
  lineWidth: number;
  polygonSides: number;
  rotation: number;
  color: string;
}

interface SparkShard {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  vAngle: number;
  life: number;
  maxLife: number;
  color: string;
}

interface CrossFlare {
  x: number;
  y: number;
  size: number;
  rotation: number;
  life: number;
  maxLife: number;
  color: string;
}

interface SpeedLine {
  angle: number;
  innerFactor: number;
  spread: number;
  bright: boolean;
  jitter: number;
}

const SLAM_STYLES: SlamStyle[] = ['drop', 'clash', 'zoom', 'slash'];

const SLAM_STYLE_META: Record<SlamStyle, { cn: string; en: string }> = {
  drop: { cn: '巨字砸落', en: 'DROP SLAM' },
  clash: { cn: '双侧对撞', en: 'SPLIT CLASH' },
  zoom: { cn: '放大透视冲出', en: 'ZOOM PUNCH' },
  slash: { cn: '斜切斩入', en: 'DIAGONAL SLASH' },
};

const THEMES: Record<SlamTheme, ThemePalette> = {
  manga: {
    id: 'manga',
    label: '漫画红黑',
    swatch: '#ff2740',
    accent: '#ff2740',
    secondary: '#ffffff',
    speedLine: 'rgba(255, 255, 255, 0.26)',
    speedLineBright: 'rgba(255, 39, 64, 0.85)',
    ring: '#ff2740',
  },
  street: {
    id: 'street',
    label: '街头荧光黄',
    swatch: '#f5e027',
    accent: '#f5e027',
    secondary: '#ffffff',
    speedLine: 'rgba(245, 224, 39, 0.28)',
    speedLineBright: 'rgba(255, 255, 255, 0.86)',
    ring: '#f5e027',
  },
  cyan: {
    id: 'cyan',
    label: '电光青脉冲',
    swatch: '#38bdf8',
    accent: '#38bdf8',
    secondary: '#ff5b37',
    speedLine: 'rgba(56, 189, 248, 0.28)',
    speedLineBright: 'rgba(255, 91, 55, 0.86)',
    ring: '#38bdf8',
  },
};

const PHRASE_PRESETS: { label: string; text: string }[] = [
  {
    label: '热血番剧 OP',
    text: '突破音障 / 燃尽星夜 / FULL BURST / 全速暴走 / 闪光一击 / ZERO LIMIT / 决胜此刻 / OVERDRIVE',
  },
  {
    label: '电子说唱 DROP',
    text: 'BASS DROP / 重拍炸场 / 声波震碎 / TURN IT UP / 节奏失控 / MAX VOLUME / 燃爆全场',
  },
  {
    label: '赛博暴走',
    text: '系统过载 / SYSTEM SHOCK / 霓虹裂变 / CYBER PULSE / 神经同步 / BREAK OUT',
  },
];

function createSpeedLines(count: number): SpeedLine[] {
  const lines: SpeedLine[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.06;
    lines.push({
      angle,
      innerFactor: 0.24 + Math.random() * 0.36,
      spread: 0.008 + Math.random() * 0.022,
      bright: i % 5 === 0,
      jitter: Math.random() * Math.PI * 2,
    });
  }
  return lines;
}

function splitPhraseForClash(phrase: string): [string, string] {
  const words = phrase.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    const mid = Math.ceil(words.length / 2);
    return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
  }
  const chars = Array.from(phrase.trim());
  if (chars.length <= 1) return [phrase, ''];
  const mid = Math.ceil(chars.length / 2);
  return [chars.slice(0, mid).join(''), chars.slice(mid).join('')];
}

export function PvBeatSlamText() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const recoilRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [theme, setTheme] = useState<SlamTheme>('manga');
  const [autoBeat, setAutoBeat] = useState<boolean>(true);
  const [bpm, setBpm] = useState<number>(124);
  const [shakeStrength, setShakeStrength] = useState<number>(100);
  const [phraseInput, setPhraseInput] = useState<string>(PHRASE_PRESETS[0].text);

  const [hitCount, setHitCount] = useState<number>(1);
  const [phraseIdx, setPhraseIdx] = useState<number>(0);
  const [slamStyle, setSlamStyle] = useState<SlamStyle>('drop');
  const [slamKey, setSlamKey] = useState<number>(1);

  const phrases = useMemo(() => {
    const parsed = phraseInput
      .split('/')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return parsed.length > 0 ? parsed : ['重拍砸字', 'IMPACT SLAM'];
  }, [phraseInput]);

  // Refs for rAF physics & canvas rendering
  const inViewRef = useRef<boolean>(true);
  const autoBeatRef = useRef<boolean>(autoBeat);
  const bpmRef = useRef<number>(bpm);
  const shakeStrengthRef = useRef<number>(shakeStrength);
  const themeRef = useRef<SlamTheme>(theme);
  const phrasesRef = useRef<string[]>(phrases);
  const phraseIdxRef = useRef<number>(0);
  const hitCountRef = useRef<number>(1);

  const beatAccumRef = useRef<number>(0);
  const slamEnergyRef = useRef<number>(1);
  const speedLinesRef = useRef<SpeedLine[]>(createSpeedLines(84));
  const ringsRef = useRef<ShockwaveRing[]>([]);
  const shardsRef = useRef<SparkShard[]>([]);
  const flaresRef = useRef<CrossFlare[]>([]);

  // Damped spring camera shake state
  const springRef = useRef({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    rot: 0,
    vRot: 0,
    scale: 1,
    vScale: 0,
  });

  const canvasSizeRef = useRef({ w: 960, h: 520, dpr: 1 });

  useEffect(() => {
    autoBeatRef.current = autoBeat;
  }, [autoBeat]);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  useEffect(() => {
    shakeStrengthRef.current = shakeStrength;
  }, [shakeStrength]);

  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  useEffect(() => {
    phrasesRef.current = phrases;
    if (phraseIdxRef.current >= phrases.length) {
      phraseIdxRef.current = 0;
      setPhraseIdx(0);
    }
  }, [phrases]);

  const spawnImpactFx = useCallback((style: SlamStyle) => {
    const { w, h } = canvasSizeRef.current;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(w, h) * 0.62;
    const palette = THEMES[themeRef.current];
    const intensity = shakeStrengthRef.current / 100;

    // 1. Damped Spring Camera Recoil Impulse
    const dirX = (Math.random() > 0.5 ? 1 : -1) * (140 + Math.random() * 140);
    const dirY = style === 'drop' ? 320 : (Math.random() > 0.5 ? 1 : -1) * (150 + Math.random() * 140);
    springRef.current.vx += dirX * intensity;
    springRef.current.vy += dirY * intensity;
    springRef.current.vRot += (Math.random() > 0.5 ? 1 : -1) * (28 + Math.random() * 24) * intensity;
    springRef.current.vScale += (style === 'zoom' ? 1.8 : 1.15) * intensity;

    // 2. Refresh speed-line angles for crisp anime frame-step punch
    speedLinesRef.current = createSpeedLines(84);
    slamEnergyRef.current = 1;

    // 3. Expanding Geometric Shockwave Rings
    ringsRef.current.push(
      {
        radius: 26,
        maxRadius: maxR,
        alpha: 0.95,
        lineWidth: 10,
        polygonSides: style === 'clash' || style === 'slash' ? 4 : 0,
        rotation: Math.random() * Math.PI,
        color: palette.ring,
      },
      {
        radius: 16,
        maxRadius: maxR * 0.78,
        alpha: 0.85,
        lineWidth: 4,
        polygonSides: 8,
        rotation: Math.PI / 8,
        color: palette.secondary,
      }
    );

    // 4. Flying Angular Spark Shards
    const shardCount = 28;
    for (let i = 0; i < shardCount; i++) {
      const angle = (i / shardCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const speed = 280 + Math.random() * 580;
      shardsRef.current.push({
        x: cx + Math.cos(angle) * (20 + Math.random() * 44),
        y: cy + Math.sin(angle) * (12 + Math.random() * 32),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 6 + Math.random() * 14,
        angle,
        vAngle: (Math.random() - 0.5) * 14,
        life: 0,
        maxLife: 0.34 + Math.random() * 0.28,
        color: i % 3 === 0 ? palette.secondary : palette.accent,
      });
    }

    // 5. Diamond / Cross Flash Flares
    const flareCount = 7;
    for (let i = 0; i < flareCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 80 + Math.random() * Math.min(w, h) * 0.34;
      flaresRef.current.push({
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist * 0.72,
        size: 16 + Math.random() * 32,
        rotation: (Math.random() - 0.5) * 0.4,
        life: 0,
        maxLife: 0.26 + Math.random() * 0.16,
        color: i % 2 === 0 ? '#ffffff' : palette.accent,
      });
    }

    // Cap particle arrays for sustained 60fps
    if (ringsRef.current.length > 10) ringsRef.current.splice(0, ringsRef.current.length - 10);
    if (shardsRef.current.length > 120) shardsRef.current.splice(0, shardsRef.current.length - 120);
    if (flaresRef.current.length > 28) flaresRef.current.splice(0, flaresRef.current.length - 28);
  }, []);

  const triggerSlam = useCallback(
    (advancePhrase: boolean) => {
      const list = phrasesRef.current;
      const nextIdx = advancePhrase
        ? (phraseIdxRef.current + 1) % list.length
        : phraseIdxRef.current % list.length;
      phraseIdxRef.current = nextIdx;

      const nextHit = hitCountRef.current + 1;
      hitCountRef.current = nextHit;
      const nextStyle = SLAM_STYLES[nextHit % SLAM_STYLES.length];

      setPhraseIdx(nextIdx);
      setHitCount(nextHit);
      setSlamStyle(nextStyle);
      setSlamKey((k) => k + 1);
      beatAccumRef.current = 0;

      spawnImpactFx(nextStyle);
    },
    [spawnImpactFx]
  );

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
    return () => io.disconnect();
  }, []);

  // HiDPI Canvas ResizeObserver
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const resize = () => {
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(320, Math.round(rect.width + 48));
      const h = Math.max(320, Math.round(rect.height + 48));
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvasSizeRef.current = { w, h, dpr };
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  // Trigger initial museum-grade burst right on mount
  useEffect(() => {
    spawnImpactFx('drop');
  }, [spawnImpactFx]);

  // Main 60fps Canvas FX + Damped Spring Recoil + Auto-Beat Loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const drawPolygon = (
      ctx: CanvasRenderingContext2D,
      cx: number,
      cy: number,
      radius: number,
      sides: number,
      rotation: number
    ) => {
      ctx.beginPath();
      if (sides <= 0) {
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      } else {
        for (let i = 0; i <= sides; i++) {
          const a = rotation + (i / sides) * Math.PI * 2;
          const px = cx + Math.cos(a) * radius;
          const py = cy + Math.sin(a) * radius;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      }
      ctx.stroke();
    };

    const drawCrossFlare = (
      ctx: CanvasRenderingContext2D,
      x: number,
      y: number,
      size: number,
      rot: number,
      alpha: number,
      color: string
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      const inner = size * 0.16;
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? size : inner;
        const a = (i * Math.PI) / 4;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (inViewRef.current) {
        // Auto-beat trigger (slams every 2 beats so giant typography hits hard & reads clearly)
        if (autoBeatRef.current) {
          const slamInterval = (60 / bpmRef.current) * 2;
          beatAccumRef.current += dt;
          if (beatAccumRef.current >= slamInterval) {
            beatAccumRef.current -= slamInterval;
            triggerSlam(true);
          }
        }

        // Update damped spring camera shake physics
        const sp = springRef.current;
        const stiffness = 420;
        const damping = 22;

        const ax = -stiffness * sp.x - damping * sp.vx;
        const ay = -stiffness * sp.y - damping * sp.vy;
        const aRot = -stiffness * sp.rot - damping * sp.vRot;
        const aScale = -380 * (sp.scale - 1) - 21 * sp.vScale;

        sp.vx += ax * dt;
        sp.vy += ay * dt;
        sp.vRot += aRot * dt;
        sp.vScale += aScale * dt;

        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.rot += sp.vRot * dt;
        sp.scale += sp.vScale * dt;

        if (recoilRef.current) {
          const clampedX = Math.max(-24, Math.min(24, sp.x));
          const clampedY = Math.max(-24, Math.min(24, sp.y));
          const clampedRot = Math.max(-4.5, Math.min(4.5, sp.rot));
          const clampedScale = Math.max(0.95, Math.min(1.09, sp.scale));
          recoilRef.current.style.transform = `translate3d(${clampedX.toFixed(2)}px, ${clampedY.toFixed(2)}px, 0) rotate(${clampedRot.toFixed(2)}deg) scale(${clampedScale.toFixed(4)})`;
        }

        // Decay slam speed-line burst energy
        slamEnergyRef.current = Math.max(0.18, slamEnergyRef.current - dt * 2.6);

        // Draw Canvas 2D FX
        const canvas = canvasRef.current;
        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const { w, h, dpr } = canvasSizeRef.current;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, w, h);

            const cx = w * 0.5;
            const cy = h * 0.5;
            const outerR = Math.hypot(w, h) * 0.62;
            const palette = THEMES[themeRef.current];
            const energy = slamEnergyRef.current;

            // A. Manga / Anime Radiating Speed Lines
            const lines = speedLinesRef.current;
            const shimmer = Math.floor(now / 65);
            for (let i = 0; i < lines.length; i++) {
              const line = lines[i];
              const pulseOffset = Math.sin(shimmer * 1.7 + line.jitter) * 0.045;
              const innerR = outerR * Math.max(0.16, line.innerFactor + (1 - energy) * 0.18 + pulseOffset);
              const halfSpread = line.spread * (0.65 + energy * 0.75);

              ctx.beginPath();
              ctx.moveTo(cx + Math.cos(line.angle) * innerR, cy + Math.sin(line.angle) * innerR);
              ctx.lineTo(
                cx + Math.cos(line.angle - halfSpread) * outerR,
                cy + Math.sin(line.angle - halfSpread) * outerR
              );
              ctx.lineTo(
                cx + Math.cos(line.angle + halfSpread) * outerR,
                cy + Math.sin(line.angle + halfSpread) * outerR
              );
              ctx.closePath();

              ctx.fillStyle = line.bright ? palette.speedLineBright : palette.speedLine;
              ctx.globalAlpha = (line.bright ? 0.45 : 0.32) + energy * 0.5;
              ctx.fill();
            }

            // B. Impact Radial Halftone Burst Ring (during slam peak)
            if (energy > 0.35) {
              const burstAlpha = (energy - 0.35) * 0.65;
              ctx.save();
              ctx.globalAlpha = burstAlpha;
              ctx.fillStyle = palette.accent;
              const dotRingCount = 24;
              const dotR = Math.min(w, h) * (0.28 + (1 - energy) * 0.14);
              for (let i = 0; i < dotRingCount; i++) {
                const a = (i / dotRingCount) * Math.PI * 2;
                const dx = cx + Math.cos(a) * dotR;
                const dy = cy + Math.sin(a) * dotR * 0.72;
                ctx.beginPath();
                ctx.arc(dx, dy, 3 + energy * 4.5, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }

            // C. Expanding Crisp Geometric Shockwave Rings
            const rings = ringsRef.current;
            for (let i = rings.length - 1; i >= 0; i--) {
              const r = rings[i];
              r.radius += (r.maxRadius - r.radius) * Math.min(1, dt * 8.5) + dt * 260;
              r.alpha -= dt * 2.55;
              r.lineWidth = Math.max(1, r.lineWidth * (1 - dt * 4.2));

              if (r.alpha <= 0.02 || r.radius >= r.maxRadius * 1.05) {
                rings.splice(i, 1);
                continue;
              }
              ctx.save();
              ctx.globalAlpha = Math.max(0, r.alpha);
              ctx.strokeStyle = r.color;
              ctx.lineWidth = r.lineWidth;
              drawPolygon(ctx, cx, cy, r.radius, r.polygonSides, r.rotation);
              ctx.restore();
            }

            // D. Flying Angular Spark Shards
            const shards = shardsRef.current;
            for (let i = shards.length - 1; i >= 0; i--) {
              const s = shards[i];
              s.life += dt;
              if (s.life >= s.maxLife) {
                shards.splice(i, 1);
                continue;
              }
              s.x += s.vx * dt;
              s.y += s.vy * dt;
              s.vx *= Math.pow(0.08, dt);
              s.vy *= Math.pow(0.08, dt);
              s.angle += s.vAngle * dt;

              const progress = s.life / s.maxLife;
              const alpha = 1 - progress;
              ctx.save();
              ctx.translate(s.x, s.y);
              ctx.rotate(s.angle);
              ctx.globalAlpha = alpha;
              ctx.fillStyle = s.color;
              ctx.beginPath();
              ctx.moveTo(s.size * 1.4, 0);
              ctx.lineTo(-s.size * 0.6, s.size * 0.42);
              ctx.lineTo(-s.size * 0.3, 0);
              ctx.lineTo(-s.size * 0.6, -s.size * 0.42);
              ctx.closePath();
              ctx.fill();
              ctx.restore();
            }

            // E. Diamond / Cross Flash Flares
            const flares = flaresRef.current;
            for (let i = flares.length - 1; i >= 0; i--) {
              const f = flares[i];
              f.life += dt;
              if (f.life >= f.maxLife) {
                flares.splice(i, 1);
                continue;
              }
              const p = f.life / f.maxLife;
              const scale = p < 0.25 ? p / 0.25 : 1 - (p - 0.25) / 0.75;
              drawCrossFlare(
                ctx,
                f.x,
                f.y,
                f.size * Math.max(0.05, scale),
                f.rotation + p * 0.6,
                Math.max(0, 1 - p * 0.9),
                f.color
              );
            }

            ctx.globalAlpha = 1;
          }
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [triggerSlam]);

  const currentPhrase = phrases[phraseIdx] ?? phrases[0];
  const styleMeta = SLAM_STYLE_META[slamStyle];
  const [clashLeft, clashRight] = useMemo(
    () => splitPhraseForClash(currentPhrase),
    [currentPhrase]
  );

  return (
    <section ref={sectionRef} id="pvbeatslam" className="section-block pvslam-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 78 / 80 · 文字特效 · PV IMPACT SLAM</div>
            <h2 className="specimen-title">
              重拍砸字与漫画速度线爆裂字幕{' '}
              <span className="serif-italic">PV Impact Slam</span>
            </h2>
          </div>
          <p className="specimen-desc">
            高能番剧 OP、说唱与电子音乐 PV 标志性重拍砸字引擎：HiDPI Canvas 放射状漫画速度线、几何冲击波环、十字星芒与阻尼弹簧镜头震动，每一拍都砸出物理级撞击张力。
          </p>
        </div>

        <div className="pvslam-shell">
          {/* Top Bar: MV Themes + Slam Controls */}
          <div className="pvslam-toolbar">
            <div className="pvslam-theme-pills" role="tablist" aria-label="高对比 MV 配色主题">
              {(Object.values(THEMES) as ThemePalette[]).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={theme === item.id}
                  className={`pvslam-theme-pill ${theme === item.id ? 'active' : ''}`}
                  onClick={() => setTheme(item.id)}
                >
                  <span className="pvslam-swatch" style={{ backgroundColor: item.swatch }} />
                  {item.label}
                </button>
              ))}
            </div>

            <div className="pvslam-action-group">
              <button
                type="button"
                className="pvslam-btn pvslam-btn-slam"
                onClick={() => triggerSlam(true)}
              >
                <Flame size={15} />
                砸下重拍！
              </button>

              <button
                type="button"
                className={`pvslam-btn ${autoBeat ? 'pvslam-btn-auto-on' : ''}`}
                onClick={() => setAutoBeat((v) => !v)}
              >
                {autoBeat ? <Pause size={14} /> : <Play size={14} />}
                自动节拍连砸：{autoBeat ? '开' : '关'}
              </button>
            </div>
          </div>

          {/* Interactive Explosive Stage */}
          <div
            ref={stageRef}
            className={`pvslam-stage theme-${theme}`}
            onClick={() => triggerSlam(true)}
            role="button"
            tabIndex={0}
            aria-label="点击舞台立即砸下重拍歌词并触发冲击波"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                triggerSlam(true);
              }
            }}
          >
            {/* Damped Spring Camera Recoil Container */}
            <div ref={recoilRef} className="pvslam-recoil-world">
              <div className="pvslam-halftone" aria-hidden="true" />
              <canvas ref={canvasRef} className="pvslam-canvas" aria-hidden="true" />

              {/* Diagonal Katana Beam on Slash Entry */}
              <div
                key={`slash-${slamKey}`}
                className={`pvslam-slash-beam ${slamStyle === 'slash' ? 'active' : ''}`}
                aria-hidden="true"
              />

              {/* Brief High-Contrast Impact Flash */}
              <div
                key={`flash-${slamKey}`}
                className="pvslam-impact-flash pop"
                aria-hidden="true"
              />

              {/* Giant Kinetic Poster Typography */}
              <div className="pvslam-typo-center">
                <div key={`stamp-${slamKey}`} className="pvslam-style-stamp">
                  <Zap size={12} />
                  {styleMeta.cn} · {styleMeta.en}
                </div>

                <div key={`hero-${slamKey}`} className="pvslam-hero-box">
                  {slamStyle === 'drop' && (
                    <h3 className="pvslam-hero-text pvslam-anim-drop">{currentPhrase}</h3>
                  )}

                  {slamStyle === 'zoom' && (
                    <h3 className="pvslam-hero-text pvslam-anim-zoom">{currentPhrase}</h3>
                  )}

                  {slamStyle === 'clash' && (
                    <h3 className="pvslam-hero-text pvslam-clash-row">
                      <span className="pvslam-clash-left">{clashLeft}</span>
                      {clashRight && <span className="pvslam-clash-right">{clashRight}</span>}
                      <span className="pvslam-clash-seam" aria-hidden="true" />
                    </h3>
                  )}

                  {slamStyle === 'slash' && (
                    <div className="pvslam-slash-stack">
                      <h3 className="pvslam-hero-text pvslam-slash-layer pvslam-slash-top">
                        {currentPhrase}
                      </h3>
                      <h3
                        className="pvslam-hero-text pvslam-slash-layer pvslam-slash-bottom"
                        aria-hidden="true"
                      >
                        {currentPhrase}
                      </h3>
                    </div>
                  )}
                </div>

                <div className="pvslam-sub-echo">
                  HIT #{String(hitCount).padStart(2, '0')} // {bpm} BPM // SHAKE {shakeStrength}%
                </div>
              </div>
            </div>

            {/* Stage HUD Overlay */}
            <div className="pvslam-hud-top">
              <div className="pvslam-hud-chip">
                <span className="pvslam-hud-dot" />
                <span>
                  词组 {String(phraseIdx + 1).padStart(2, '0')} /{' '}
                  {String(phrases.length).padStart(2, '0')}
                </span>
              </div>

              <div className="pvslam-hud-chip">
                <Sparkles size={12} />
                <span>{THEMES[theme].label} · 4 种砸字自动轮播</span>
              </div>
            </div>

            <div className="pvslam-hud-bottom">
              <div className="pvslam-hud-chip">
                <Activity size={12} />
                <span>点击舞台任意位置立即手动重拍砸字</span>
              </div>
              <div className="pvslam-hud-chip">
                <span>SPRING RECOIL + MANGA SPEEDLINES</span>
              </div>
            </div>
          </div>

          {/* Bottom Controls Panel */}
          <div className="pvslam-controls-panel">
            <div className="pvslam-sliders-row">
              <div className="pvslam-slider-group">
                <label className="pvslam-slider-chip">
                  <Sliders size={13} />
                  <span>节拍速度</span>
                  <input
                    type="range"
                    min={70}
                    max={180}
                    step={1}
                    value={bpm}
                    onChange={(e) => setBpm(Number(e.target.value))}
                  />
                  <span className="pvslam-slider-val mono">{bpm} BPM</span>
                </label>

                <label className="pvslam-slider-chip">
                  <RefreshCw size={13} />
                  <span>冲击震动强度</span>
                  <input
                    type="range"
                    min={0}
                    max={200}
                    step={5}
                    value={shakeStrength}
                    onChange={(e) => setShakeStrength(Number(e.target.value))}
                  />
                  <span className="pvslam-slider-val mono">{shakeStrength}%</span>
                </label>
              </div>

              <div className="pvslam-presets-inline">
                {PHRASE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    className="pvslam-preset-mini"
                    onClick={() => {
                      setPhraseInput(preset.text);
                      phraseIdxRef.current = 0;
                      setPhraseIdx(0);
                      triggerSlam(false);
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="pvslam-input-row">
              <span className="pvslam-input-label">
                <Type size={13} />
                自定义歌词词组（用 <code>/</code> 分隔）：
              </span>
              <input
                type="text"
                className="pvslam-phrase-input"
                value={phraseInput}
                onChange={(e) => setPhraseInput(e.target.value)}
                placeholder="输入多组歌词，用 / 分隔，例如：突破音障 / 燃尽星夜 / BEAT DROP"
              />
            </label>
          </div>
        </div>
      </div>
    </section>
  );
}
