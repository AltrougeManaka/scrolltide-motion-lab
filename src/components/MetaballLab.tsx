import { useEffect, useRef, useState } from 'react';
import { ArrowDownToLine, Magnet, Plus, RefreshCw, Sparkles } from 'lucide-react';
import './MetaballLab.css';

type InkTheme = 'obsidian' | 'vermilion' | 'glacier';

interface BlobBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
}

const THEME_COLORS: Record<InkTheme, { label: string; fill: string; accent: string }> = {
  obsidian: { label: '黑曜墨滴 · Obsidian', fill: '#111317', accent: '#1e222b' },
  vermilion: { label: '熔岩朱红 · Vermilion', fill: '#ff4d28', accent: '#f59e0b' },
  glacier: { label: '极光钴蓝 · Cobalt', fill: '#0284c7', accent: '#06b6d4' },
};

function createInitialBlobs(w: number, h: number): BlobBody[] {
  const count = 13;
  const list: BlobBody[] = [];
  for (let i = 0; i < count; i++) {
    list.push({
      x: w * 0.2 + Math.random() * w * 0.6,
      y: h * 0.2 + Math.random() * h * 0.6,
      vx: (Math.random() - 0.5) * 2.8,
      vy: (Math.random() - 0.5) * 2.8,
      r: 28 + Math.random() * 26,
    });
  }
  return list;
}

export function MetaballLab() {
  const stageRef = useRef<HTMLDivElement>(null);
  const circleRefs = useRef<(SVGCircleElement | null)[]>([]);
  const cursorCircleRef = useRef<SVGCircleElement>(null);

  const [theme, setTheme] = useState<InkTheme>('obsidian');
  const [gravity, setGravity] = useState(false);
  const [attract, setAttract] = useState(true);
  const [viscosity, setViscosity] = useState(14);
  const [blobCount, setBlobCount] = useState(13);

  const cfgRef = useRef({ gravity: false, attract: true, inView: true });
  cfgRef.current.gravity = gravity;
  cfgRef.current.attract = attract;

  const blobsRef = useRef<BlobBody[]>([]);
  const mouseRef = useRef({ x: 360, y: 220, active: false });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const io = new IntersectionObserver(
      (entries) => {
        cfgRef.current.inView = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(stage);

    const rect = stage.getBoundingClientRect();
    blobsRef.current = createInitialBlobs(Math.max(400, rect.width), Math.max(320, rect.height));
    setBlobCount(blobsRef.current.length);

    let rafId = 0;

    const tick = () => {
      if (cfgRef.current.inView) {
        const w = stage.clientWidth || 800;
        const h = stage.clientHeight || 480;
        const blobs = blobsRef.current;
        const m = mouseRef.current;
        const { gravity: useG, attract: isAttract } = cfgRef.current;

        for (let i = 0; i < blobs.length; i++) {
          const b = blobs[i];

          // Gentle center pull in zero-G so blobs love to dance and fuse
          if (useG) {
            b.vy += 0.28;
          } else {
            b.vx += (w * 0.5 - b.x) * 0.00028;
            b.vy += (h * 0.5 - b.y) * 0.00028;
          }

          // Pointer magnetic interaction
          if (m.active) {
            const dx = m.x - b.x;
            const dy = m.y - b.y;
            const dist = Math.hypot(dx, dy) + 0.001;
            if (dist < 260) {
              const strength = ((260 - dist) / 260) * (isAttract ? 0.42 : -0.78);
              b.vx += (dx / dist) * strength;
              b.vy += (dy / dist) * strength;
            }
          }

          // Soft blob-to-blob elastic collision with sticky surface tension
          for (let j = i + 1; j < blobs.length; j++) {
            const o = blobs[j];
            const dx = o.x - b.x;
            const dy = o.y - b.y;
            const dist = Math.hypot(dx, dy) + 0.001;
            const minDist = (b.r + o.r) * 0.72;
            if (dist < minDist) {
              const push = (minDist - dist) * 0.014;
              const nx = dx / dist;
              const ny = dy / dist;
              b.vx -= nx * push;
              b.vy -= ny * push;
              o.vx += nx * push;
              o.vy += ny * push;
            }
          }

          b.vx *= useG ? 0.992 : 0.985;
          b.vy *= useG ? 0.992 : 0.985;
          b.x += b.vx;
          b.y += b.vy;

          const pad = b.r * 0.65;
          if (b.x < pad) {
            b.x = pad;
            b.vx = Math.abs(b.vx) * 0.78;
          } else if (b.x > w - pad) {
            b.x = w - pad;
            b.vx = -Math.abs(b.vx) * 0.78;
          }
          if (b.y < pad) {
            b.y = pad;
            b.vy = Math.abs(b.vy) * 0.78;
          } else if (b.y > h - pad) {
            b.y = h - pad;
            b.vy = -Math.abs(b.vy) * 0.72;
          }

          const el = circleRefs.current[i];
          if (el) {
            el.setAttribute('cx', b.x.toFixed(1));
            el.setAttribute('cy', b.y.toFixed(1));
            el.setAttribute('r', b.r.toFixed(1));
          }
        }

        if (cursorCircleRef.current) {
          cursorCircleRef.current.setAttribute('cx', m.x.toFixed(1));
          cursorCircleRef.current.setAttribute('cy', m.y.toFixed(1));
          cursorCircleRef.current.setAttribute('r', m.active ? '36' : '0');
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      io.disconnect();
    };
  }, []);

  const spawnDropletAt = (x: number, y: number) => {
    if (blobsRef.current.length >= 24) {
      blobsRef.current.shift();
    }
    blobsRef.current.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 6,
      vy: -2.5 - Math.random() * 3,
      r: 22 + Math.random() * 24,
    });
    setBlobCount(blobsRef.current.length);
  };

  const shakeContainer = () => {
    for (const b of blobsRef.current) {
      b.vx += (Math.random() - 0.5) * 18;
      b.vy += -6 - Math.random() * 12;
    }
  };

  const activeColor = THEME_COLORS[theme];

  return (
    <section id="metaballs" className="metaball-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 04 / 亮色瑞士风 · 液态融球物理池 · LIQUID METABALLS</div>
            <h2 className="specimen-title">
              液态融球物理池 <span className="serif-italic">Liquid Metaballs</span>
            </h2>
          </div>
          <p className="specimen-desc">
            切换到极简亮色建筑画风：基于 SVG <code>feColorMatrix</code> 阿尔法阈值融合滤镜与 2D 牛顿物理引擎，液滴靠近时会真实粘连拉丝；点击画布任意处即可滴入新液滴。
          </p>
        </div>

        <div className="metaball-toolbar">
          <div className="light-pills" role="tablist" aria-label="液滴材质主题">
            {(Object.keys(THEME_COLORS) as InkTheme[]).map((k) => (
              <button
                key={k}
                type="button"
                role="tab"
                aria-selected={theme === k}
                className={`light-pill ${theme === k ? 'active' : ''}`}
                onClick={() => setTheme(k)}
              >
                {THEME_COLORS[k].label}
              </button>
            ))}
          </div>

          <div className="light-actions">
            <button
              type="button"
              className={`light-btn ${gravity ? 'active' : ''}`}
              onClick={() => setGravity((g) => !g)}
            >
              <ArrowDownToLine size={14} />
              {gravity ? '重力已开启' : '失重漂浮中'}
            </button>

            <button
              type="button"
              className={`light-btn ${attract ? 'active' : ''}`}
              onClick={() => setAttract((a) => !a)}
            >
              <Magnet size={14} />
              {attract ? '鼠标模式：引力吸附' : '鼠标模式：斥力推开'}
            </button>

            <label className="light-slider">
              <span>粘稠融合度</span>
              <input
                type="range"
                min={8}
                max={22}
                step={1}
                value={viscosity}
                onChange={(e) => setViscosity(Number(e.target.value))}
                aria-label="粘稠融合度"
              />
            </label>

            <button type="button" className="light-btn" onClick={shakeContainer}>
              <RefreshCw size={13} />
              摇晃抛起
            </button>
          </div>
        </div>

        <div
          ref={stageRef}
          className="metaball-stage"
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            mouseRef.current.x = e.clientX - rect.left;
            mouseRef.current.y = e.clientY - rect.top;
            mouseRef.current.active = true;
          }}
          onPointerLeave={() => {
            mouseRef.current.active = false;
          }}
          onPointerDown={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            spawnDropletAt(e.clientX - rect.left, e.clientY - rect.top);
          }}
        >
          <svg className="metaball-svg" aria-hidden="true">
            <defs>
              <filter id="gooey-metaball-filter">
                <feGaussianBlur in="SourceGraphic" stdDeviation={viscosity} result="blur" />
                <feColorMatrix
                  in="blur"
                  mode="matrix"
                  values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11"
                  result="goo"
                />
                <feComposite in="SourceGraphic" in2="goo" operator="atop" />
              </filter>
            </defs>

            <g filter="url(#gooey-metaball-filter)">
              {Array.from({ length: blobCount }).map((_, idx) => (
                <circle
                  key={idx}
                  ref={(el) => {
                    circleRefs.current[idx] = el;
                  }}
                  cx="300"
                  cy="220"
                  r="34"
                  fill={idx % 4 === 0 ? activeColor.accent : activeColor.fill}
                />
              ))}
              <circle
                ref={cursorCircleRef}
                cx="300"
                cy="220"
                r="0"
                fill={activeColor.fill}
              />
            </g>
          </svg>

          <div className="metaball-hud">
            <span className="metaball-badge">
              <Plus size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
              点击空白处滴入新液滴（当前 {blobCount} 颗，最多 24 颗）
            </span>
            <span className="metaball-badge">
              <Sparkles size={11} style={{ verticalAlign: '-1px', marginRight: 4 }} />
              SVG GOOEY FUSION · 瑞士极简亮色主题
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
