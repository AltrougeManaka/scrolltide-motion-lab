import { useEffect, useRef, useState } from 'react';
import { scrollMetrics, scrollToSection } from '../lib/useLenisScroll';
import './PinnedStory.css';

const MANIFESTO_TOKENS = [
  'Scroll',
  'is',
  'no',
  'longer',
  'a',
  'scrollbar.',
  'It',
  'is',
  'a',
  'physical',
  'timeline',
  'that',
  'choreographs',
  'depth,',
  'light,',
  'and',
  'typography',
  'at',
  '60',
  'frames',
  'per',
  'second.',
];

const CHAPTERS = [
  {
    id: '01',
    label: '01 图层解构 · Stack Explode',
    title: '图层解构与透视分离',
    desc: '滚动 0%–35%：多层玻璃架构板随滚动进度沿 Z 轴展开并倾斜旋转，模拟电影分镜中的空间拉开感。',
    targetProgress: 0.12,
  },
  {
    id: '02',
    label: '02 陀螺轨道 · Orbital Wave',
    title: '陀螺仪轨道与干涉波场',
    desc: '滚动 35%–70%：平面阵列过渡为同心三维轨道环，光点按阻尼角速度沿轨道漂移并与滚动进度严格同步。',
    targetProgress: 0.52,
  },
  {
    id: '03',
    label: '03 光学锁定 · Optical Lock',
    title: '光学光圈收敛与焦平面锁定',
    desc: '滚动 70%–100%：精密刻度盘与光圈叶片向中心收束，展示 Scroll-Scrubbed 帧级擦洗的精准控制力。',
    targetProgress: 0.88,
  },
];

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function PinnedStory() {
  const trackRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wordRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const railFillRef = useRef<HTMLDivElement>(null);
  const frameTextRef = useRef<HTMLSpanElement>(null);
  const progressTextRef = useRef<HTMLSpanElement>(null);
  const velocityTextRef = useRef<HTMLSpanElement>(null);

  const [chapterIdx, setChapterIdx] = useState(0);
  const chapterIdxRef = useRef(0);

  const jumpToChapter = (targetP: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const trackTop = rect.top + window.scrollY;
    const scrollable = Math.max(1, track.offsetHeight - window.innerHeight);
    scrollToSection(trackTop + scrollable * targetP);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const track = trackRef.current;
    if (!canvas || !track) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = 1;
    let height = 1;
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    let smoothP = 0;
    let rafId = 0;

    const project3D = (x: number, y: number, z: number, rotX: number, rotY: number) => {
      // Rotate Y then X
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const y2 = y * cosX - z1 * sinX;
      const z2 = y * sinX + z1 * cosX;

      const fov = 560;
      const scale = fov / (fov + z2 + 240);
      return {
        x: width * 0.5 + x1 * scale,
        y: height * 0.5 + y2 * scale,
        scale,
        depth: z2,
      };
    };

    const drawFrame = (now: number) => {
      const rect = track.getBoundingClientRect();
      const totalScrollable = Math.max(1, track.offsetHeight - window.innerHeight);
      const rawP = clamp(-rect.top / totalScrollable, 0, 1);

      // Gentle scrub damping for buttery motion even on stepped mouse wheels
      smoothP += (rawP - smoothP) * 0.14;
      const p = Math.abs(rawP - smoothP) < 0.0005 ? rawP : smoothP;

      // Update active chapter only on transitions
      const nextChapter = p < 0.35 ? 0 : p < 0.7 ? 1 : 2;
      if (nextChapter !== chapterIdxRef.current) {
        chapterIdxRef.current = nextChapter;
        setChapterIdx(nextChapter);
      }

      // Update word illumination directly (no React re-render per frame)
      const count = MANIFESTO_TOKENS.length;
      for (let i = 0; i < count; i++) {
        const el = wordRefs.current[i];
        if (!el) continue;
        const start = (i / count) * 0.82;
        const end = start + 0.16;
        const lit = smoothstep(start, end, p);
        el.style.opacity = (0.16 + lit * 0.84).toFixed(3);
        el.style.transform = `translateY(${((1 - lit) * 5).toFixed(2)}px)`;
      }

      if (railFillRef.current) {
        railFillRef.current.style.transform = `scaleY(${Math.max(0.03, p)})`;
      }
      if (frameTextRef.current) {
        const frameNum = String(Math.round(p * 240)).padStart(3, '0');
        frameTextRef.current.textContent = `${frameNum} / 240`;
      }
      if (progressTextRef.current) {
        progressTextRef.current.textContent = `${Math.round(p * 100)}%`;
      }
      if (velocityTextRef.current) {
        velocityTextRef.current.textContent = `${Math.abs(scrollMetrics.velocity).toFixed(1)} px/f`;
      }

      // Render 3D procedural stage when near viewport
      if (rect.bottom > -200 && rect.top < window.innerHeight + 200) {
        ctx.clearRect(0, 0, width, height);

        const time = now * 0.001;
        const radius = Math.min(width, height) * 0.31;

        // Subtle coordinate reticle backdrop
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(width * 0.5, 24);
        ctx.lineTo(width * 0.5, height - 24);
        ctx.moveTo(24, height * 0.5);
        ctx.lineTo(width - 24, height * 0.5);
        ctx.stroke();

        // Phase blend factors
        const explodeAmt = smoothstep(0.0, 0.38, p) * (1 - smoothstep(0.58, 0.82, p) * 0.65);
        const orbitAmt = smoothstep(0.26, 0.56, p);
        const lockAmt = smoothstep(0.62, 0.96, p);

        const rotX = lerp(0.58, 0.25, lockAmt) + Math.sin(time * 0.4) * 0.04;
        const rotY = p * Math.PI * 2.15 + time * 0.12;

        // Layer 1: Exploded 3D Architectural Glass Plates
        const plateCount = 5;
        const plateAlpha = 1 - lockAmt * 0.55;
        for (let i = 0; i < plateCount; i++) {
          const norm = i / (plateCount - 1) - 0.5;
          const yOffset = norm * lerp(18, 175, explodeAmt);
          const half = radius * (0.94 - Math.abs(norm) * 0.22) * lerp(1, 0.72, lockAmt);
          const corners = [
            project3D(-half, yOffset, -half, rotX, rotY + norm * 0.28 * explodeAmt),
            project3D(half, yOffset, -half, rotX, rotY + norm * 0.28 * explodeAmt),
            project3D(half, yOffset, half, rotX, rotY + norm * 0.28 * explodeAmt),
            project3D(-half, yOffset, half, rotX, rotY + norm * 0.28 * explodeAmt),
          ];

          ctx.beginPath();
          ctx.moveTo(corners[0].x, corners[0].y);
          for (let c = 1; c < 4; c++) ctx.lineTo(corners[c].x, corners[c].y);
          ctx.closePath();

          const isHeroPlate = i === 2;
          ctx.fillStyle = isHeroPlate
            ? `rgba(255, 91, 55, ${0.12 * plateAlpha})`
            : `rgba(255, 255, 255, ${0.03 * plateAlpha})`;
          ctx.fill();

          ctx.strokeStyle = isHeroPlate
            ? `rgba(255, 91, 55, ${0.72 * plateAlpha})`
            : `rgba(226, 232, 240, ${0.22 * plateAlpha})`;
          ctx.lineWidth = isHeroPlate ? 1.5 : 1;
          ctx.stroke();

          // Corner registration dots
          ctx.fillStyle = isHeroPlate
            ? `rgba(255, 130, 95, ${0.9 * plateAlpha})`
            : `rgba(148, 163, 184, ${0.4 * plateAlpha})`;
          for (const pt of corners) {
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, isHeroPlate ? 2.5 : 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Layer 2: Gyroscope Orbital Rings (Chapter 2 -> 3)
        if (orbitAmt > 0.01) {
          for (let r = 0; r < 3; r++) {
            const ringRadius = radius * (0.76 + r * 0.24) * lerp(0.85, 1.0, orbitAmt);
            const tiltX = rotX + r * 0.65 * (1 - lockAmt * 0.72);
            const tiltY = rotY * (r % 2 === 0 ? 1 : -1) + r * 0.9;

            ctx.beginPath();
            const segs = 72;
            for (let s = 0; s <= segs; s++) {
              const a = (s / segs) * Math.PI * 2;
              const px = Math.cos(a) * ringRadius;
              const pz = Math.sin(a) * ringRadius;
              const py = Math.sin(a * 3 + p * 8 + r) * 14 * (1 - lockAmt);
              const pt = project3D(px, py, pz, tiltX, tiltY);
              if (s === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            }
            ctx.strokeStyle =
              r === 0
                ? `rgba(56, 189, 248, ${0.62 * orbitAmt})`
                : r === 1
                  ? `rgba(245, 158, 11, ${0.46 * orbitAmt})`
                  : `rgba(244, 245, 247, ${0.28 * orbitAmt})`;
            ctx.lineWidth = r === 0 ? 1.5 : 1;
            ctx.stroke();

            // Orbiting beacon node
            const nodeAngle = p * Math.PI * 6 + r * 2.1 + time * 0.6;
            const nodePt = project3D(
              Math.cos(nodeAngle) * ringRadius,
              0,
              Math.sin(nodeAngle) * ringRadius,
              tiltX,
              tiltY
            );
            ctx.fillStyle = r === 0 ? '#38bdf8' : r === 1 ? '#f59e0b' : '#f4f5f7';
            ctx.beginPath();
            ctx.arc(nodePt.x, nodePt.y, 3.6 * orbitAmt, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Layer 3: Precision Optical Aperture Lock (Chapter 3)
        if (lockAmt > 0.01) {
          const cx = width * 0.5;
          const cy = height * 0.5;
          const outerR = radius * 1.15;
          const innerR = lerp(outerR * 0.85, outerR * 0.34, lockAmt);

          // Calibrated tick ring
          const ticks = 48;
          for (let t = 0; t < ticks; t++) {
            const angle = (t / ticks) * Math.PI * 2 + p * 1.4;
            const len = t % 4 === 0 ? 12 : 6;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(angle) * (outerR - len), cy + Math.sin(angle) * (outerR - len));
            ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
            ctx.strokeStyle =
              t % 12 === 0
                ? `rgba(255, 91, 55, ${0.85 * lockAmt})`
                : `rgba(244, 245, 247, ${0.25 * lockAmt})`;
            ctx.lineWidth = t % 4 === 0 ? 1.5 : 1;
            ctx.stroke();
          }

          // Iris aperture blades
          const blades = 8;
          for (let b = 0; b < blades; b++) {
            const a1 = (b / blades) * Math.PI * 2 + lockAmt * 0.55;
            const a2 = a1 + Math.PI * 0.42;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(a1) * innerR, cy + Math.sin(a1) * innerR);
            ctx.lineTo(cx + Math.cos(a2) * outerR * 0.92, cy + Math.sin(a2) * outerR * 0.92);
            ctx.strokeStyle = `rgba(255, 255, 255, ${0.32 * lockAmt})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }

          // Center focal lock core
          ctx.beginPath();
          ctx.arc(cx, cy, innerR * 0.45, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(255, 91, 55, ${0.9 * lockAmt})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(cx, cy, 4 * lockAmt, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 91, 55, ${lockAmt})`;
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  const activeChapter = CHAPTERS[chapterIdx] ?? CHAPTERS[0];

  return (
    <section ref={trackRef} id="story" className="story-track">
      <div className="story-sticky">
        <div className="wrap story-grid">
          <div>
            <div className="specimen-eyebrow">标本 08 / 滚动擦洗电影分镜 · PINNED SCROLL SCRUB</div>

            <div className="story-chapters" role="tablist" aria-label="Scroll Story Chapters">
              {CHAPTERS.map((ch, idx) => (
                <button
                  key={ch.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === chapterIdx}
                  className={`story-chapter-pill ${idx === chapterIdx ? 'active' : ''}`}
                  onClick={() => jumpToChapter(ch.targetProgress)}
                >
                  {ch.label}
                </button>
              ))}
            </div>

            <p className="story-manifesto" aria-label={MANIFESTO_TOKENS.join(' ')}>
              {MANIFESTO_TOKENS.map((word, idx) => (
                <span key={`${word}-${idx}`}>
                  <span
                    ref={(el) => {
                      wordRefs.current[idx] = el;
                    }}
                    className="story-word"
                    style={{ opacity: 0.16 }}
                  >
                    {word}
                  </span>
                  {idx < MANIFESTO_TOKENS.length - 1 ? ' ' : ''}
                </span>
              ))}
            </p>

            <div className="story-chapter-note">
              <div className="story-chapter-note-title">{activeChapter.title}</div>
              <div className="story-chapter-note-desc">{activeChapter.desc}</div>
            </div>

            <div className="story-telemetry">
              <div className="telemetry-cell">
                <span className="telemetry-label">擦洗进度 · PROGRESS</span>
                <span ref={progressTextRef} className="telemetry-value">
                  0%
                </span>
              </div>
              <div className="telemetry-cell">
                <span className="telemetry-label">虚拟帧号 · FRAME</span>
                <span ref={frameTextRef} className="telemetry-value">
                  000 / 240
                </span>
              </div>
              <div className="telemetry-cell">
                <span className="telemetry-label">滚动速度 · VELOCITY</span>
                <span ref={velocityTextRef} className="telemetry-value">
                  0.0 px/f
                </span>
              </div>
            </div>
          </div>

          <div className="story-stage-frame">
            <canvas ref={canvasRef} className="story-stage-canvas" aria-hidden="true" />
            <div className="story-stage-hud-top">
              <span>PROCEDURAL 3D TIMELINE</span>
              <span>CH.{activeChapter.id}</span>
            </div>
            <div className="story-rail" aria-hidden="true">
              <div ref={railFillRef} className="story-rail-fill" />
            </div>
            <div className="story-stage-hud-bottom">
              <span>DETERMINISTIC SCRUB · ZERO VIDEO JANK</span>
              <span>60 FPS CANVAS</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
