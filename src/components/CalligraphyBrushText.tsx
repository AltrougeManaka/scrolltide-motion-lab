import { useCallback, useEffect, useRef, useState } from 'react';
import { Feather, RotateCcw, Sparkles, Sun, Type } from 'lucide-react';
import './CalligraphyBrushText.css';

type InkTheme = 'paper' | 'lacquer';

interface InkDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  maxR: number;
  alpha: number;
  settled: boolean;
}

interface GlyphBox {
  char: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
}

const PRESETS = ['风林火山', '星河璀璨', '动静生光', 'INK & FLOW'] as const;

const CALLIGRAPHY_FONT =
  '"Kaiti SC", "STKaiti", "Songti SC", "Noto Serif SC", "Instrument Serif", Georgia, serif';

function buildGlyphBuffers(
  text: string,
  w: number,
  h: number,
  theme: InkTheme
): {
  glyphCanvas: HTMLCanvasElement;
  maskCanvas: HTMLCanvasElement;
  boxes: GlyphBox[];
  sealX: number;
  sealY: number;
} {
  const clean = text.trim() || '风林火山';
  const chars = Array.from(clean);

  const glyphCanvas = document.createElement('canvas');
  glyphCanvas.width = w;
  glyphCanvas.height = h;
  const gCtx = glyphCanvas.getContext('2d');

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = w;
  maskCanvas.height = h;

  const boxes: GlyphBox[] = [];
  let sealX = w * 0.84;
  let sealY = h * 0.72;

  if (!gCtx) {
    return { glyphCanvas, maskCanvas, boxes, sealX, sealY };
  }

  // Fit font size dynamically
  let fontSize = Math.min(h * 0.48, 184);
  gCtx.font = `700 ${fontSize}px ${CALLIGRAPHY_FONT}`;
  const letterSpacing = fontSize * 0.08;
  const totalMeasure =
    chars.reduce((acc, ch) => acc + gCtx.measureText(ch).width, 0) +
    Math.max(0, chars.length - 1) * letterSpacing;
  const maxWidth = w * 0.76;

  if (totalMeasure > maxWidth && totalMeasure > 0) {
    fontSize = Math.max(42, Math.floor(fontSize * (maxWidth / totalMeasure)));
    gCtx.font = `700 ${fontSize}px ${CALLIGRAPHY_FONT}`;
  }

  const finalSpacing = fontSize * 0.08;
  const charWidths = chars.map((ch) => Math.max(fontSize * 0.45, gCtx.measureText(ch).width));
  const fullWidth =
    charWidths.reduce((a, b) => a + b, 0) + Math.max(0, chars.length - 1) * finalSpacing;

  let cursorX = (w - fullWidth) * 0.5;
  const centerY = h * 0.52;

  gCtx.textAlign = 'center';
  gCtx.textBaseline = 'middle';

  // Ink gradient fill (rich carbon ink for paper, molten gold-ink for lacquer)
  const inkGrad = gCtx.createLinearGradient(cursorX, centerY - fontSize * 0.5, cursorX + fullWidth, centerY + fontSize * 0.5);
  if (theme === 'paper') {
    inkGrad.addColorStop(0, '#181614');
    inkGrad.addColorStop(0.45, '#262320');
    inkGrad.addColorStop(0.75, '#121110');
    inkGrad.addColorStop(1, '#2d2925');
  } else {
    inkGrad.addColorStop(0, '#fde68a');
    inkGrad.addColorStop(0.42, '#f59e0b');
    inkGrad.addColorStop(0.72, '#fffbeb');
    inkGrad.addColorStop(1, '#d97706');
  }

  gCtx.fillStyle = inkGrad;

  chars.forEach((ch, idx) => {
    const cw = charWidths[idx];
    const cx = cursorX + cw * 0.5;
    const jitterY = Math.sin(idx * 2.1) * (fontSize * 0.025);
    const tilt = Math.cos(idx * 1.7) * 0.032;

    gCtx.save();
    gCtx.translate(cx, centerY + jitterY);
    gCtx.rotate(tilt);
    gCtx.fillText(ch, 0, 0);
    gCtx.restore();

    boxes.push({
      char: ch,
      cx,
      cy: centerY + jitterY,
      w: cw,
      h: fontSize * 0.96,
    });
    cursorX += cw + finalSpacing;
  });

  // Carve organic dry-brush flying-white (飞白) bristle streaks inside ink glyphs
  gCtx.save();
  gCtx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    const streakCount = 14;
    for (let s = 0; s < streakCount; s++) {
      const seed = (i + 1) * 31 + s * 17;
      const sx = b.cx - b.w * 0.42 + ((seed * 23) % 100) * 0.0085 * b.w;
      const sy = b.cy - b.h * 0.42 + ((seed * 37) % 100) * 0.0085 * b.h;
      const len = b.w * (0.28 + ((seed * 13) % 40) * 0.01);
      const ang = -0.35 + ((seed * 7) % 10) * 0.08;
      gCtx.strokeStyle = `rgba(0, 0, 0, ${(0.18 + (s % 4) * 0.12).toFixed(2)})`;
      gCtx.lineWidth = 0.8 + (s % 3) * 0.65;
      gCtx.beginPath();
      gCtx.moveTo(sx, sy);
      gCtx.quadraticCurveTo(
        sx + Math.cos(ang) * len * 0.5,
        sy + Math.sin(ang) * len * 0.5 - 3,
        sx + Math.cos(ang) * len,
        sy + Math.sin(ang) * len
      );
      gCtx.stroke();
    }
  }
  gCtx.restore();

  sealX = Math.min(w - 58, cursorX + 26);
  sealY = Math.min(h - 62, centerY + fontSize * 0.34);

  return { glyphCanvas, maskCanvas, boxes, sealX, sealY };
}

function drawPaperBackdrop(ctx: CanvasRenderingContext2D, w: number, h: number, theme: InkTheme) {
  if (theme === 'paper') {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, w * 0.7);
    bg.addColorStop(0, '#f7f2e8');
    bg.addColorStop(0.65, '#f0e9da');
    bg.addColorStop(1, '#e6ddcb');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle rice-paper fibers & ruling lines
    ctx.save();
    ctx.strokeStyle = 'rgba(180, 62, 42, 0.14)';
    ctx.lineWidth = 1;
    ctx.strokeRect(22, 22, w - 44, h - 44);

    ctx.strokeStyle = 'rgba(140, 118, 92, 0.13)';
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(22, h * 0.52);
    ctx.lineTo(w - 22, h * 0.52);
    ctx.stroke();

    // Subtle organic paper speckles
    ctx.fillStyle = 'rgba(110, 92, 68, 0.08)';
    for (let i = 0; i < 65; i++) {
      const px = ((i * 197 + 41) % 997) / 997 * w;
      const py = ((i * 313 + 73) % 991) / 991 * h;
      const len = 3 + (i % 6) * 2;
      ctx.fillRect(px, py, len, 0.9);
    }
    ctx.restore();
  } else {
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 24, w * 0.5, h * 0.5, w * 0.65);
    bg.addColorStop(0, '#161412');
    bg.addColorStop(0.6, '#0c0b0b');
    bg.addColorStop(1, '#070708');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.2)';
    ctx.lineWidth = 1;
    ctx.strokeRect(22, 22, w - 44, h - 44);

    ctx.strokeStyle = 'rgba(245, 158, 11, 0.1)';
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(22, h * 0.52);
    ctx.lineTo(w - 22, h * 0.52);
    ctx.stroke();
    ctx.restore();
  }
}

function drawVermilionSeal(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number,
  theme: InkTheme
) {
  if (progress <= 0) return;
  // Crisp stamp settle curve
  const p = Math.min(1, progress);
  const scale = 1.48 - 0.48 * (1 - Math.pow(1 - p, 3));
  const alpha = Math.min(1, p * 1.4);

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.rotate(-0.045);
  ctx.globalAlpha = alpha;

  const size = 42;
  const half = size * 0.5;
  const sealRed = theme === 'paper' ? '#c83424' : '#e0422d';

  ctx.fillStyle = sealRed;
  ctx.beginPath();
  ctx.roundRect(-half, -half, size, size, 4);
  ctx.fill();

  // Inner carved border
  ctx.strokeStyle = theme === 'paper' ? '#f5efe2' : '#120c0a';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(-half + 3.5, -half + 3.5, size - 7, size - 7);

  // Seal script glyphs 「星光印」
  ctx.fillStyle = theme === 'paper' ? '#f7f2e7' : '#fff5e6';
  ctx.font = `700 13px ${CALLIGRAPHY_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('星', 8, -7.5);
  ctx.fillText('光', 8, 8.5);
  ctx.fillText('印', -8, 1);

  ctx.restore();
}

export function CalligraphyBrushText() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [text, setText] = useState<string>('风林火山');
  const [theme, setTheme] = useState<InkTheme>('paper');
  const [splatterLevel, setSplatterLevel] = useState<number>(0.65);
  const [brushSpeed, setBrushSpeed] = useState<number>(1.0);
  const [hudProgress, setHudProgress] = useState<number>(0);
  const [sealed, setSealed] = useState<boolean>(false);

  const inViewRef = useRef<boolean>(true);
  const sizeRef = useRef<{ w: number; h: number }>({ w: 960, h: 460 });
  const cfgRef = useRef({ text, theme, splatterLevel, brushSpeed });
  cfgRef.current = { text, theme, splatterLevel, brushSpeed };

  const simRef = useRef<{
    glyphCanvas: HTMLCanvasElement | null;
    maskCanvas: HTMLCanvasElement | null;
    compCanvas: HTMLCanvasElement | null;
    boxes: GlyphBox[];
    sealX: number;
    sealY: number;
    progress: number;
    lastProgress: number;
    sealAnim: number;
    drops: InkDrop[];
  }>({
    glyphCanvas: null,
    maskCanvas: null,
    compCanvas: null,
    boxes: [],
    sealX: 800,
    sealY: 320,
    progress: 0,
    lastProgress: 0,
    sealAnim: 0,
    drops: [],
  });

  const resetStroke = useCallback(() => {
    const { w, h } = sizeRef.current;
    if (w <= 0 || h <= 0) return;
    const { text: curText, theme: curTheme } = cfgRef.current;
    const built = buildGlyphBuffers(curText, w, h, curTheme);

    const comp = simRef.current.compCanvas ?? document.createElement('canvas');
    comp.width = w;
    comp.height = h;

    simRef.current = {
      glyphCanvas: built.glyphCanvas,
      maskCanvas: built.maskCanvas,
      compCanvas: comp,
      boxes: built.boxes,
      sealX: built.sealX,
      sealY: built.sealY,
      progress: 0,
      lastProgress: 0,
      sealAnim: 0,
      drops: [],
    };
    setHudProgress(0);
    setSealed(false);
  }, []);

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

  useEffect(() => {
    resetStroke();
  }, [text, theme, resetStroke]);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const syncSize = () => {
      const rect = stage.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width));
      const h = Math.max(340, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizeRef.current = { w, h };
      resetStroke();
    };

    const ro = new ResizeObserver(syncSize);
    ro.observe(stage);
    syncSize();

    let rafId = 0;
    let last = performance.now();
    let hudTimer = 0;

    // Sample organic brush head path inside a glyph box for directional reveal
    const sampleBrushPos = (box: GlyphBox, u: number): { x: number; y: number; radius: number } => {
      // 3-pass calligraphic sweep across glyph (top-left -> middle-sweep -> bottom-right tail)
      let lx = 0;
      let ly = 0;
      if (u < 0.35) {
        const k = u / 0.35;
        lx = -0.45 + k * 0.92;
        ly = -0.44 + k * 0.26 + Math.sin(k * Math.PI) * -0.06;
      } else if (u < 0.72) {
        const k = (u - 0.35) / 0.37;
        lx = -0.48 + k * 0.98;
        ly = -0.06 + Math.sin(k * Math.PI * 1.3) * 0.22 + k * 0.14;
      } else {
        const k = (u - 0.72) / 0.28;
        lx = -0.44 + k * 0.96;
        ly = 0.22 + k * 0.32 + Math.cos(k * Math.PI) * 0.08;
      }
      const pressure = 0.24 + Math.sin(u * Math.PI) * 0.16;
      return {
        x: box.cx + lx * box.w,
        y: box.cy + ly * box.h,
        radius: Math.max(16, Math.min(box.w, box.h) * pressure),
      };
    };

    const tick = (now: number) => {
      rafId = window.requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!inViewRef.current) return;

      const { w, h } = sizeRef.current;
      const { theme: curTheme, splatterLevel: splatter, brushSpeed: spd } = cfgRef.current;
      const sim = simRef.current;
      if (!sim.glyphCanvas || !sim.maskCanvas || !sim.compCanvas) return;

      const totalGlyphs = Math.max(1, sim.boxes.length);
      const duration = Math.max(1.4, totalGlyphs * 0.56);

      if (sim.progress < 1) {
        sim.lastProgress = sim.progress;
        sim.progress = Math.min(1, sim.progress + (dt * spd) / duration);

        // Paint progressive bristle strokes onto maskCanvas
        const mCtx = sim.maskCanvas.getContext('2d');
        if (mCtx) {
          const steps = 14;
          for (let s = 0; s <= steps; s++) {
            const p = sim.lastProgress + ((sim.progress - sim.lastProgress) * s) / steps;
            const scaled = p * totalGlyphs;
            const idx = Math.min(totalGlyphs - 1, Math.floor(scaled));
            const localU = Math.min(1, scaled - idx);
            const box = sim.boxes[idx];
            if (!box) continue;

            const pt = sampleBrushPos(box, localU);

            // Multi-bristle brush head for dry-brush edges
            const bristles = 9;
            for (let b = 0; b < bristles; b++) {
              const offsetAng = (b / bristles) * Math.PI * 2 + p * 12;
              const spread = pt.radius * (0.25 + (b % 3) * 0.34);
              const bx = pt.x + Math.cos(offsetAng) * spread;
              const by = pt.y + Math.sin(offsetAng) * spread * 0.72;
              const br = pt.radius * (0.48 + (b % 2) * 0.24);

              // Skip occasional outer bristle near stroke tail to enhance 飞白 feel
              if (localU > 0.8 && b % 3 === 0) continue;

              mCtx.fillStyle = 'rgba(0, 0, 0, 0.92)';
              mCtx.beginPath();
              mCtx.ellipse(bx, by, br * 1.15, br * 0.86, -0.32, 0, Math.PI * 2);
              mCtx.fill();
            }

            // Spawn ink splatter particles along moving brush tip
            if (s === steps && splatter > 0.02 && Math.random() < splatter * 0.65) {
              const count = 1 + Math.floor(Math.random() * 2 * splatter);
              for (let d = 0; d < count; d++) {
                const ang = Math.random() * Math.PI * 2;
                const dist = 6 + Math.random() * pt.radius * 1.3;
                const baseR = 0.8 + Math.random() * (2.6 * splatter + 1.0);
                sim.drops.push({
                  x: pt.x + Math.cos(ang) * dist,
                  y: pt.y + Math.sin(ang) * dist,
                  vx: Math.cos(ang) * (1.2 + Math.random() * 2.8),
                  vy: Math.sin(ang) * (1.2 + Math.random() * 2.8),
                  r: baseR * 0.55,
                  maxR: baseR * (1.25 + Math.random() * 0.55),
                  alpha: 0.45 + Math.random() * 0.45,
                  settled: false,
                });
              }
            }
          }
        }
      } else if (sim.sealAnim < 1) {
        sim.sealAnim = Math.min(1, sim.sealAnim + dt * 3.8);
      }

      // Update ink droplets (brief flight then soak/bloom gently into paper)
      for (let i = 0; i < sim.drops.length; i++) {
        const d = sim.drops[i];
        if (!d.settled) {
          d.x += d.vx;
          d.y += d.vy;
          d.vx *= 0.84;
          d.vy *= 0.84;
          if (Math.hypot(d.vx, d.vy) < 0.14) {
            d.settled = true;
          }
        }
        if (d.r < d.maxR) {
          d.r += (d.maxR - d.r) * 0.12;
        }
      }

      // Composite masked calligraphy onto offscreen buffer
      const cCtx = sim.compCanvas.getContext('2d');
      if (cCtx) {
        cCtx.clearRect(0, 0, w, h);
        cCtx.globalCompositeOperation = 'source-over';
        cCtx.drawImage(sim.glyphCanvas, 0, 0);
        cCtx.globalCompositeOperation = 'destination-in';
        cCtx.drawImage(sim.maskCanvas, 0, 0);
        cCtx.globalCompositeOperation = 'source-over';
      }

      // Render final frame
      drawPaperBackdrop(ctx, w, h, curTheme);

      // Draw settled ink splatter drops
      ctx.save();
      for (let i = 0; i < sim.drops.length; i++) {
        const d = sim.drops[i];
        ctx.fillStyle =
          curTheme === 'paper'
            ? `rgba(24, 21, 18, ${d.alpha.toFixed(3)})`
            : `rgba(245, 178, 56, ${d.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Draw revealed calligraphy strokes
      ctx.drawImage(sim.compCanvas, 0, 0);

      // Draw subtle moving brush head tip highlight while writing
      if (sim.progress > 0 && sim.progress < 1 && sim.boxes.length > 0) {
        const scaled = sim.progress * totalGlyphs;
        const idx = Math.min(totalGlyphs - 1, Math.floor(scaled));
        const localU = Math.min(1, scaled - idx);
        const pt = sampleBrushPos(sim.boxes[idx], localU);
        ctx.save();
        ctx.strokeStyle =
          curTheme === 'paper' ? 'rgba(200, 52, 36, 0.35)' : 'rgba(253, 230, 138, 0.45)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.radius * 0.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Stamp vermilion seal upon completion
      if (sim.sealAnim > 0) {
        drawVermilionSeal(ctx, sim.sealX, sim.sealY, sim.sealAnim, curTheme);
      }

      hudTimer += dt;
      if (hudTimer > 0.08) {
        hudTimer = 0;
        const pct = Math.round(sim.progress * 100);
        setHudProgress(pct);
        setSealed(sim.sealAnim >= 0.99);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [resetStroke]);

  return (
    <section ref={sectionRef} id="brushtext" className="section-block cbt-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 55 / 76 · 文字特效 · INK CALLIGRAPHY</div>
            <h2 className="specimen-title">
              东方水墨飞白与动态笔迹描边 <span className="serif-italic">Ink Stroke Type</span>
            </h2>
          </div>
          <p className="specimen-desc">
            宣纸纤维底纹叠加动态多毫锋遮罩与飞白拉丝质感，运笔锋头实时飞溅洇墨颗粒，收笔刹那自动落下朱砂篆印「星光印」。
          </p>
        </div>

        <div className="cbt-toolbar">
          <div className="cbt-input-group">
            <label className="cbt-input-wrap" aria-label="自定义水墨书法文字">
              <Type size={14} className="cbt-input-icon" />
              <input
                type="text"
                value={text}
                maxLength={10}
                onChange={(e) => setText(e.target.value)}
                placeholder="输入书法词句..."
                className="cbt-text-input"
              />
            </label>

            <div className="cbt-presets">
              {PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`cbt-preset-btn ${text === preset ? 'active' : ''}`}
                  onClick={() => setText(preset)}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="cbt-right-actions">
            <div className="cbt-theme-switch">
              <button
                type="button"
                className={`cbt-theme-btn ${theme === 'paper' ? 'active' : ''}`}
                onClick={() => setTheme('paper')}
              >
                <Sun size={13} />
                <span>宣纸墨韵</span>
              </button>
              <button
                type="button"
                className={`cbt-theme-btn ${theme === 'lacquer' ? 'active' : ''}`}
                onClick={() => setTheme('lacquer')}
              >
                <Sparkles size={13} />
                <span>黑金漆艺</span>
              </button>
            </div>

            <button type="button" className="tactile-btn cbt-replay-btn" onClick={resetStroke}>
              <Feather size={14} />
              <span>重新挥毫</span>
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          className={`cbt-stage cbt-stage-${theme}`}
          onClick={resetStroke}
          title="点击画卷重新挥毫"
        >
          <canvas ref={canvasRef} className="cbt-canvas" />

          <div className="cbt-hud-top">
            <div className="cbt-chip mono">
              <span>笔迹进度 {hudProgress}%</span>
            </div>
            <div className="cbt-chip mono">
              <span>{theme === 'paper' ? '生宣焦墨 · RICE PAPER' : '大漆鎏金 · BLACK LACQUER'}</span>
            </div>
            <div className={`cbt-chip mono ${sealed ? 'sealed' : ''}`}>
              <span>{sealed ? '朱砂落款 · 星光印' : '挥毫运笔中...'}</span>
            </div>
          </div>

          <div className="cbt-hud-bottom mono">
            <span>点击画卷即可重新研墨挥毫</span>
            <span>Dynamic Bristle Mask + Flying-White Streaks</span>
          </div>
        </div>

        <div className="cbt-controls">
          <label className="cbt-slider-item">
            <div className="cbt-slider-head">
              <span>飞墨喷溅浓度</span>
              <span className="mono">{Math.round(splatterLevel * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={splatterLevel}
              onChange={(e) => setSplatterLevel(Number(e.target.value))}
            />
          </label>

          <label className="cbt-slider-item">
            <div className="cbt-slider-head">
              <span>挥毫运笔速率</span>
              <span className="mono">{brushSpeed.toFixed(1)}x</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.4}
              step={0.1}
              value={brushSpeed}
              onChange={(e) => setBrushSpeed(Number(e.target.value))}
            />
          </label>

          <button
            type="button"
            className="cbt-reset-btn"
            onClick={() => {
              setSplatterLevel(0.65);
              setBrushSpeed(1.0);
              resetStroke();
            }}
          >
            <RotateCcw size={14} />
            <span>重置并重播</span>
          </button>
        </div>
      </div>
    </section>
  );
}
