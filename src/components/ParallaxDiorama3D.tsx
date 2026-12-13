import { useEffect, useRef, useState } from 'react';
import { Compass, Layers, Pause, Play } from 'lucide-react';
import './ParallaxDiorama3D.css';

type SceneId = 'fuji' | 'cyber' | 'polar';

interface LayerMeta {
  index: number;
  code: string;
  label: string;
  baseZ: number;
}

const LAYER_METAS: LayerMeta[] = [
  { index: 0, code: 'L0', label: '天穹天体', baseZ: -86 },
  { index: 1, code: 'L1', label: '远景山廓', baseZ: -48 },
  { index: 2, code: 'L2', label: '中景建筑', baseZ: -10 },
  { index: 3, code: 'L3', label: '主体栈桥', baseZ: 28 },
  { index: 4, code: 'L4', label: '浮游光粒', baseZ: 64 },
  { index: 5, code: 'L5', label: '影盒画框', baseZ: 98 },
];

const SCENES: { id: SceneId; name: string; en: string; accent: string; coords: string }[] = [
  {
    id: 'fuji',
    name: '深夜富士站台',
    en: 'MIDNIGHT FUJI STATION',
    accent: '#ff5b37',
    coords: '35.3606° N · 138.7274° E',
  },
  {
    id: 'cyber',
    name: '赛博空中庭院',
    en: 'CYBER SKY GARDEN',
    accent: '#38bdf8',
    coords: 'SECTOR 09 · ALT 420M',
  },
  {
    id: 'polar',
    name: '极地天文观测站',
    en: 'POLAR OBSERVATORY',
    accent: '#10b981',
    coords: '78.2232° N · 15.6267° E',
  },
];

const PARTICLES = [
  { left: '14%', top: '26%', size: 4, delay: '0s', dur: '5.2s' },
  { left: '24%', top: '62%', size: 3, delay: '1.1s', dur: '4.6s' },
  { left: '36%', top: '38%', size: 5, delay: '0.5s', dur: '6.1s' },
  { left: '48%', top: '22%', size: 3, delay: '2.2s', dur: '5.5s' },
  { left: '58%', top: '68%', size: 4, delay: '0.8s', dur: '4.9s' },
  { left: '68%', top: '34%', size: 5, delay: '1.7s', dur: '5.8s' },
  { left: '78%', top: '54%', size: 3, delay: '2.6s', dur: '4.4s' },
  { left: '84%', top: '28%', size: 4, delay: '0.3s', dur: '6.4s' },
  { left: '30%', top: '76%', size: 3, delay: '1.9s', dur: '5.0s' },
  { left: '62%', top: '44%', size: 4, delay: '2.9s', dur: '5.7s' },
];

export function ParallaxDiorama3D() {
  const sectionRef = useRef<HTMLElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const inViewRef = useRef(true);

  const [sceneId, setSceneId] = useState<SceneId>('fuji');
  const [spread, setSpread] = useState(1.25);
  const [autoCruise, setAutoCruise] = useState(true);
  const [activeLayer, setActiveLayer] = useState<number | null>(null);
  const [tiltHud, setTiltHud] = useState({ rx: 6, ry: -12 });

  const tiltRef = useRef({
    targetX: 6,
    targetY: -12,
    currX: 6,
    currY: -12,
    hovering: false,
    autoCruise: true,
    spread: 1.25,
  });

  useEffect(() => {
    tiltRef.current.autoCruise = autoCruise;
  }, [autoCruise]);

  useEffect(() => {
    tiltRef.current.spread = spread;
  }, [spread]);

  useEffect(() => {
    const sec = sectionRef.current;
    if (!sec) return;
    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 },
    );
    io.observe(sec);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let hudAccum = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!inViewRef.current) return;

      const t = tiltRef.current;
      const isoBonus = (t.spread - 1) * 14; // opens isometric angle smoothly as layers expand

      if (!t.hovering) {
        if (t.autoCruise) {
          const s = now * 0.00062;
          t.targetY = Math.sin(s) * (17 + isoBonus * 0.55);
          t.targetX = Math.cos(s * 0.72) * (9 + isoBonus * 0.25);
        } else {
          t.targetY = -12 - isoBonus * 0.9;
          t.targetX = 6 + isoBonus * 0.35;
        }
      }

      const lerpFactor = Math.min(1, dt * 7.2);
      t.currX += (t.targetX - t.currX) * lerpFactor;
      t.currY += (t.targetY - t.currY) * lerpFactor;

      if (boxRef.current) {
        boxRef.current.style.transform = `rotateX(${t.currX.toFixed(2)}deg) rotateY(${t.currY.toFixed(2)}deg)`;
      }

      hudAccum += dt;
      if (hudAccum > 0.14) {
        hudAccum = 0;
        const rx = Math.round(t.currX);
        const ry = Math.round(t.currY);
        setTiltHud((prev) => (prev.rx === rx && prev.ry === ry ? prev : { rx, ry }));
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    const maxAngle = 22 + (spread - 1) * 12;
    tiltRef.current.hovering = true;
    tiltRef.current.targetY = nx * maxAngle;
    tiltRef.current.targetX = -ny * (maxAngle * 0.62);
  };

  const handleStagePointerLeave = () => {
    tiltRef.current.hovering = false;
  };

  const activeScene = SCENES.find((s) => s.id === sceneId)!;
  const layerZ = (idx: number) => Math.round(LAYER_METAS[idx].baseZ * spread);
  const explodedMode = spread > 1.32;

  return (
    <section ref={sectionRef} id="diorama3d" className="section-block pd3d-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 64 / 76 · 3D 空间 · 2.5D SHADOWBOX DIORAMA</div>
            <h2 className="specimen-title">
              2.5D 多层景深微缩立体影盒 <span className="serif-italic">Parallax Diorama</span>
            </h2>
          </div>
          <p className="specimen-desc">
            基于 CSS 3D <code>preserve-3d</code> 构建的 6 层微缩建筑影盒，响应指针实时俯仰偏航；拖动「图层景深展开」可将平面插画拆解为等轴测悬浮玻璃图层。
          </p>
        </div>

        <div className="pd3d-shell">
          <div
            className={`pd3d-stage pd3d-scene-${sceneId} ${explodedMode ? 'pd3d-exploded' : ''}`}
            onPointerMove={handleStagePointerMove}
            onPointerLeave={handleStagePointerLeave}
          >
            <div className="pd3d-hud-top">
              <div className="pd3d-chip">
                <span className="pd3d-dot" style={{ backgroundColor: activeScene.accent }} />
                <span>{activeScene.name}</span>
                <span className="mono pd3d-chip-muted">{activeScene.coords}</span>
              </div>
              <div className="pd3d-chip mono">
                RX {tiltHud.rx}° · RY {tiltHud.ry}° · 景深 <strong>{spread.toFixed(2)}x</strong>
              </div>
            </div>

            <div className="pd3d-viewport">
              <div className="pd3d-box" ref={boxRef}>
                {/* Layer 0: Sky & Celestial */}
                <div
                  className={`pd3d-layer pd3d-l0 ${activeLayer === 0 ? 'pd3d-layer-focus' : ''}`}
                  style={{ transform: `translateZ(${layerZ(0)}px)` }}
                >
                  <svg viewBox="0 0 800 460" className="pd3d-svg" preserveAspectRatio="xMidYMid slice">
                    <defs>
                      <linearGradient id="pd3d-sky-fuji" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#080c18" />
                        <stop offset="55%" stopColor="#141b30" />
                        <stop offset="100%" stopColor="#261f2b" />
                      </linearGradient>
                      <linearGradient id="pd3d-sky-cyber" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#050b16" />
                        <stop offset="55%" stopColor="#0b1d33" />
                        <stop offset="100%" stopColor="#12273a" />
                      </linearGradient>
                      <linearGradient id="pd3d-sky-polar" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#040b12" />
                        <stop offset="50%" stopColor="#081f29" />
                        <stop offset="100%" stopColor="#112f38" />
                      </linearGradient>
                      <radialGradient id="pd3d-moon-glow" cx="50%" cy="50%" r="50%">
                        <stop offset="0%" stopColor="#fde68a" stopOpacity="0.95" />
                        <stop offset="35%" stopColor="#f59e0b" stopOpacity="0.38" />
                        <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
                      </radialGradient>
                      <linearGradient id="pd3d-aurora" x1="0" y1="0" x2="1" y2="0.4">
                        <stop offset="0%" stopColor="#10b981" stopOpacity="0" />
                        <stop offset="32%" stopColor="#10b981" stopOpacity="0.58" />
                        <stop offset="65%" stopColor="#38bdf8" stopOpacity="0.52" />
                        <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
                      </linearGradient>
                    </defs>

                    <rect width="800" height="460" fill={`url(#pd3d-sky-${sceneId})`} />

                    {/* Starfield */}
                    {[
                      [86, 56, 1.5],
                      [148, 92, 1.1],
                      [210, 48, 1.4],
                      [298, 76, 1.2],
                      [388, 42, 1.6],
                      [470, 88, 1.1],
                      [546, 52, 1.5],
                      [654, 72, 1.3],
                      [720, 44, 1.4],
                      [610, 128, 1.1],
                      [184, 144, 1.0],
                      [434, 120, 1.2],
                    ].map(([sx, sy, sr], idx) => (
                      <circle key={idx} cx={sx} cy={sy} r={sr} fill="#f4f5f7" opacity={0.7} />
                    ))}

                    {sceneId === 'fuji' && (
                      <>
                        <circle cx="575" cy="118" r="115" fill="url(#pd3d-moon-glow)" />
                        <circle cx="575" cy="118" r="40" fill="#fef3c7" />
                        <circle cx="586" cy="110" r="36" fill="#fde68a" opacity="0.45" />
                      </>
                    )}

                    {sceneId === 'cyber' && (
                      <>
                        <circle cx="400" cy="145" r="130" fill="none" stroke="#38bdf8" strokeOpacity="0.22" strokeWidth="1.5" />
                        <circle cx="400" cy="145" r="96" fill="none" stroke="#ff5b37" strokeOpacity="0.32" strokeWidth="1.2" strokeDasharray="8 6" />
                        <circle cx="400" cy="145" r="52" fill="#38bdf8" opacity="0.16" />
                        <circle cx="400" cy="145" r="24" fill="#e0f2fe" opacity="0.72" />
                      </>
                    )}

                    {sceneId === 'polar' && (
                      <>
                        <path
                          d="M-20 165 Q 160 65, 340 135 T 700 85 L 820 120 L 820 210 Q 620 155, 420 205 T -20 235 Z"
                          fill="url(#pd3d-aurora)"
                        />
                        <path
                          d="M40 110 Q 250 38, 460 105 T 820 55 L 820 130 Q 600 95, 390 148 T 40 165 Z"
                          fill="url(#pd3d-aurora)"
                          opacity="0.6"
                        />
                        <circle cx="645" cy="88" r="22" fill="#e0f2fe" opacity="0.88" />
                      </>
                    )}
                  </svg>
                </div>

                {/* Layer 1: Distant Peaks / Mega Skyline / Glaciers */}
                <div
                  className={`pd3d-layer pd3d-l1 ${activeLayer === 1 ? 'pd3d-layer-focus' : ''}`}
                  style={{ transform: `translateZ(${layerZ(1)}px)` }}
                >
                  <svg viewBox="0 0 800 460" className="pd3d-svg" preserveAspectRatio="xMidYMid slice">
                    {sceneId === 'fuji' && (
                      <>
                        <path d="M-20 460 L190 250 L365 152 L435 152 L610 250 L820 460 Z" fill="#182136" />
                        <path
                          d="M365 152 L435 152 L478 206 L445 196 L422 214 L398 195 L374 212 L346 198 L322 206 Z"
                          fill="#e2e8f0"
                          opacity="0.92"
                        />
                        <path d="M-20 380 L130 286 L280 342 L460 290 L670 336 L820 278 L820 460 L-20 460 Z" fill="#111726" />
                      </>
                    )}

                    {sceneId === 'cyber' && (
                      <>
                        <g fill="#0c1829" stroke="#38bdf8" strokeOpacity="0.18" strokeWidth="1">
                          <rect x="30" y="170" width="68" height="290" />
                          <rect x="112" y="120" width="54" height="340" />
                          <rect x="180" y="196" width="76" height="264" />
                          <rect x="278" y="138" width="62" height="322" />
                          <rect x="462" y="128" width="72" height="332" />
                          <rect x="550" y="182" width="64" height="278" />
                          <rect x="630" y="108" width="84" height="352" />
                          <rect x="726" y="168" width="64" height="292" />
                        </g>
                        {/* Illuminated skyscraper window slits */}
                        <g fill="#38bdf8" opacity="0.55">
                          <rect x="124" y="142" width="30" height="3" />
                          <rect x="124" y="156" width="18" height="3" />
                          <rect x="478" y="148" width="38" height="3" />
                          <rect x="646" y="130" width="50" height="3" />
                          <rect x="646" y="146" width="32" height="3" />
                        </g>
                        <rect x="292" y="158" width="34" height="4" fill="#ff5b37" opacity="0.8" />
                      </>
                    )}

                    {sceneId === 'polar' && (
                      <>
                        <path
                          d="M-20 460 L80 235 L186 290 L292 184 L415 278 L535 198 L665 268 L770 212 L820 460 Z"
                          fill="#122d3a"
                        />
                        <path
                          d="M292 184 L334 252 L296 236 L262 256 Z M535 198 L578 260 L542 246 L508 258 Z"
                          fill="#bae6fd"
                          opacity="0.48"
                        />
                        <path d="M-20 355 Q 240 318, 460 348 T 820 330 L820 460 L-20 460 Z" fill="#0d212c" />
                      </>
                    )}
                  </svg>
                </div>

                {/* Layer 2: Midground Architecture */}
                <div
                  className={`pd3d-layer pd3d-l2 ${activeLayer === 2 ? 'pd3d-layer-focus' : ''}`}
                  style={{ transform: `translateZ(${layerZ(2)}px)` }}
                >
                  <svg viewBox="0 0 800 460" className="pd3d-svg" preserveAspectRatio="xMidYMid slice">
                    {sceneId === 'fuji' && (
                      <>
                        {/* Traditional Pagoda & Distant Station Roof */}
                        <g fill="#0c101b" stroke="#ff5b37" strokeOpacity="0.28" strokeWidth="1">
                          <polygon points="108,248 164,232 220,248" />
                          <rect x="130" y="248" width="68" height="34" />
                          <polygon points="118,282 164,268 210,282" />
                          <rect x="138" y="282" width="52" height="42" />
                          <polygon points="126,324 164,312 202,324" />
                          <rect x="144" y="324" width="40" height="76" />
                        </g>
                        <rect x="156" y="258" width="16" height="14" rx="2" fill="#f59e0b" opacity="0.88" />
                        <rect x="158" y="294" width="12" height="14" rx="2" fill="#ff5b37" opacity="0.82" />

                        {/* Midground Station Canopy */}
                        <polygon points="340,296 745,274 760,292 340,310" fill="#131926" />
                        <rect x="400" y="304" width="12" height="120" fill="#0d111a" />
                        <rect x="640" y="290" width="12" height="136" fill="#0d111a" />
                        {/* Illuminated Fuji Station Signboard */}
                        <rect x="466" y="308" width="122" height="28" rx="4" fill="#111622" stroke="#f4f5f7" strokeOpacity="0.45" />
                        <line x1="474" y1="322" x2="580" y2="322" stroke="#10b981" strokeWidth="3" />
                      </>
                    )}

                    {sceneId === 'cyber' && (
                      <>
                        {/* Terraced Hanging Sky Gardens */}
                        <path d="M90 272 L290 272 L265 304 L115 304 Z" fill="#10253a" stroke="#10b981" strokeOpacity="0.55" />
                        <path d="M510 248 L715 248 L690 282 L535 282 Z" fill="#10253a" stroke="#38bdf8" strokeOpacity="0.55" />
                        {/* Bioluminescent garden canopies */}
                        <ellipse cx="165" cy="264" rx="46" ry="20" fill="#10b981" opacity="0.42" />
                        <ellipse cx="225" cy="266" rx="34" ry="15" fill="#38bdf8" opacity="0.34" />
                        <ellipse cx="595" cy="240" rx="52" ry="22" fill="#10b981" opacity="0.45" />
                        <ellipse cx="655" cy="242" rx="30" ry="14" fill="#f59e0b" opacity="0.35" />
                        {/* Vertical energy pillars */}
                        <rect x="184" y="304" width="14" height="156" fill="#0b1826" />
                        <rect x="606" y="282" width="14" height="178" fill="#0b1826" />
                        <line x1="191" y1="304" x2="191" y2="460" stroke="#10b981" strokeWidth="2" strokeOpacity="0.7" />
                        <line x1="613" y1="282" x2="613" y2="460" stroke="#38bdf8" strokeWidth="2" strokeOpacity="0.7" />
                      </>
                    )}

                    {sceneId === 'polar' && (
                      <>
                        {/* Geodesic Observatory Dome */}
                        <path
                          d="M275 344 A 118 118 0 0 1 511 344 Z"
                          fill="#102634"
                          stroke="#38bdf8"
                          strokeOpacity="0.48"
                          strokeWidth="1.5"
                        />
                        <path
                          d="M393 226 L340 344 M393 226 L446 344 M314 268 L472 268 M290 306 L496 306"
                          stroke="#38bdf8"
                          strokeOpacity="0.28"
                          strokeWidth="1"
                        />
                        <rect x="372" y="242" width="42" height="58" rx="20" fill="#f59e0b" opacity="0.28" />
                        {/* Radio Telescope Dish */}
                        <path d="M580 282 Q 618 320, 668 290" fill="none" stroke="#e2e8f0" strokeWidth="5" strokeLinecap="round" />
                        <line x1="622" y1="304" x2="614" y2="352" stroke="#94a3b8" strokeWidth="4" />
                        <line x1="622" y1="304" x2="646" y2="270" stroke="#38bdf8" strokeWidth="2" />
                        <circle cx="646" cy="270" r="4" fill="#ff5b37" />
                      </>
                    )}
                  </svg>
                </div>

                {/* Layer 3: Hero Foreground Platform / Bridge / Catwalk */}
                <div
                  className={`pd3d-layer pd3d-l3 ${activeLayer === 3 ? 'pd3d-layer-focus' : ''}`}
                  style={{ transform: `translateZ(${layerZ(3)}px)` }}
                >
                  <svg viewBox="0 0 800 460" className="pd3d-svg" preserveAspectRatio="xMidYMid slice">
                    {sceneId === 'fuji' && (
                      <>
                        {/* Sleek Night Train Silhouette + Glowing Windows */}
                        <rect x="180" y="336" width="540" height="46" rx="10" fill="#121620" stroke="rgba(255,255,255,0.14)" />
                        <g fill="#fef3c7" opacity="0.88">
                          <rect x="215" y="348" width="46" height="16" rx="3" />
                          <rect x="275" y="348" width="46" height="16" rx="3" />
                          <rect x="335" y="348" width="46" height="16" rx="3" />
                          <rect x="395" y="348" width="46" height="16" rx="3" />
                          <rect x="455" y="348" width="46" height="16" rx="3" />
                          <rect x="515" y="348" width="46" height="16" rx="3" />
                        </g>
                        <circle cx="195" cy="364" r="6" fill="#ff5b37" />
                        {/* Station Platform Floor & Yellow Safety Line */}
                        <polygon points="-20,382 820,382 820,460 -20,460" fill="#0a0d14" />
                        <line x1="0" y1="392" x2="800" y2="392" stroke="#f59e0b" strokeWidth="3.5" strokeDasharray="16 8" />
                        {/* Warm Lantern Post */}
                        <rect x="112" y="274" width="6" height="130" fill="#1a2030" />
                        <circle cx="115" cy="272" r="14" fill="#ff5b37" opacity="0.28" />
                        <circle cx="115" cy="272" r="5" fill="#fef3c7" />
                      </>
                    )}

                    {sceneId === 'cyber' && (
                      <>
                        {/* Suspended Cyber Skybridge */}
                        <path d="M-20 356 Q 400 318, 820 356 L820 388 Q 400 350, -20 388 Z" fill="#0a1624" stroke="#38bdf8" strokeWidth="1.5" />
                        <path d="M-20 368 Q 400 330, 820 368" fill="none" stroke="#ff5b37" strokeWidth="2.5" strokeDasharray="24 12" />
                        {/* Hover Pod Silhouette */}
                        <rect x="348" y="324" width="104" height="22" rx="11" fill="#14293d" stroke="#38bdf8" strokeWidth="1.5" />
                        <rect x="366" y="330" width="68" height="7" rx="3.5" fill="#38bdf8" opacity="0.88" />
                        <rect x="-20" y="408" width="840" height="52" fill="#060c14" />
                      </>
                    )}

                    {sceneId === 'polar' && (
                      <>
                        {/* Elevated Snow Catwalk & Amber Beacons */}
                        <polygon points="-20,368 820,352 820,460 -20,460" fill="#0b1922" />
                        <line x1="0" y1="368" x2="800" y2="352" stroke="#38bdf8" strokeWidth="2" strokeOpacity="0.65" />
                        {[130, 290, 460, 640].map((bx) => (
                          <g key={bx}>
                            <rect x={bx} y="320" width="5" height="48" fill="#1e3a4c" />
                            <circle cx={bx + 2.5} cy="318" r="12" fill="#f59e0b" opacity="0.25" />
                            <circle cx={bx + 2.5} cy="318" r="4" fill="#fde68a" />
                          </g>
                        ))}
                      </>
                    )}
                  </svg>
                </div>

                {/* Layer 4: Floating Light Particles / Snow / Neon Motes */}
                <div
                  className={`pd3d-layer pd3d-l4 ${activeLayer === 4 ? 'pd3d-layer-focus' : ''}`}
                  style={{ transform: `translateZ(${layerZ(4)}px)` }}
                >
                  {PARTICLES.map((p, idx) => (
                    <span
                      key={idx}
                      className="pd3d-mote"
                      style={{
                        left: p.left,
                        top: p.top,
                        width: `${p.size}px`,
                        height: `${p.size}px`,
                        animationDelay: p.delay,
                        animationDuration: p.dur,
                        backgroundColor:
                          sceneId === 'fuji'
                            ? idx % 2 === 0
                              ? '#fde68a'
                              : '#ff5b37'
                            : sceneId === 'cyber'
                              ? idx % 2 === 0
                                ? '#38bdf8'
                                : '#10b981'
                              : '#e0f2fe',
                      }}
                    />
                  ))}
                </div>

                {/* Layer 5: Architectural Shadowbox Proscenium Frame */}
                <div
                  className={`pd3d-layer pd3d-l5 ${activeLayer === 5 ? 'pd3d-layer-focus' : ''}`}
                  style={{ transform: `translateZ(${layerZ(5)}px)` }}
                >
                  <div className="pd3d-proscenium">
                    <span className="pd3d-corner pd3d-c-tl" />
                    <span className="pd3d-corner pd3d-c-tr" />
                    <span className="pd3d-corner pd3d-c-bl" />
                    <span className="pd3d-corner pd3d-c-br" />
                    <div className="pd3d-plaque mono">
                      <span>DIORAMA 0{SCENES.findIndex((s) => s.id === sceneId) + 1}</span>
                      <span>{activeScene.en}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Live Z-Depth Layer Indicator Strip */}
            <div className="pd3d-depth-strip" aria-label="6层景深Z轴指示器">
              {LAYER_METAS.map((ly) => {
                const zVal = layerZ(ly.index);
                return (
                  <button
                    key={ly.code}
                    type="button"
                    className={`pd3d-depth-pill ${activeLayer === ly.index ? 'active' : ''}`}
                    onMouseEnter={() => setActiveLayer(ly.index)}
                    onMouseLeave={() => setActiveLayer(null)}
                    onFocus={() => setActiveLayer(ly.index)}
                    onBlur={() => setActiveLayer(null)}
                  >
                    <span className="mono pd3d-depth-code">{ly.code}</span>
                    <span>{ly.label}</span>
                    <span className="mono pd3d-depth-z">
                      {zVal >= 0 ? `+${zVal}` : zVal}px
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pd3d-controls">
            <div className="pd3d-scene-pills" role="tablist" aria-label="微缩影盒场景">
              {SCENES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="tab"
                  aria-selected={sceneId === s.id}
                  className={`pd3d-scene-btn ${sceneId === s.id ? 'active' : ''}`}
                  onClick={() => setSceneId(s.id)}
                >
                  <span className="pd3d-scene-dot" style={{ backgroundColor: s.accent }} />
                  <span>{s.name}</span>
                </button>
              ))}
            </div>

            <div className="pd3d-tools">
              <label className="pd3d-slider-wrap">
                <Layers size={14} />
                <span className="pd3d-slider-label">
                  图层景深展开 <strong className="mono">{spread.toFixed(2)}x</strong>
                </span>
                <input
                  type="range"
                  min={1.0}
                  max={2.4}
                  step={0.05}
                  value={spread}
                  onChange={(e) => setSpread(parseFloat(e.target.value))}
                  className="pd3d-slider"
                />
              </label>

              <button
                type="button"
                className={`pd3d-toggle-btn ${autoCruise ? 'active' : ''}`}
                onClick={() => setAutoCruise((v) => !v)}
              >
                {autoCruise ? <Pause size={14} /> : <Play size={14} />}
                <span>自动巡游视角</span>
              </button>

              <button
                type="button"
                className="pd3d-toggle-btn"
                onClick={() => setSpread((s) => (s > 1.8 ? 1.0 : 2.2))}
              >
                <Compass size={14} />
                <span>{spread > 1.8 ? '收合影盒' : '等轴测展开'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
