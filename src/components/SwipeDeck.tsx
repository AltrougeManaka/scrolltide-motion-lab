import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';
import {
  Check,
  Heart,
  Keyboard,
  Layers,
  RotateCcw,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import './SwipeDeck.css';

type Decision = 'like' | 'pass';

interface ConceptCard {
  id: string;
  code: string;
  titleZh: string;
  titleEn: string;
  tag: string;
  note: string;
  accent: string;
  surfaceGradient: string;
  thumbGradient: string;
}

interface HistoryEntry {
  cardId: string;
  decision: Decision;
}

interface ExitingCardItem {
  uid: number;
  card: ConceptCard;
  decision: Decision;
  startX: number;
  startY: number;
  startRot: number;
  vx: number;
  vy: number;
}

interface RestoredCardInfo {
  cardId: string;
  from: Decision;
}

interface PointerSample {
  x: number;
  y: number;
  t: number;
}

// Emil Kowalski velocity-prediction thresholds
const DIST_THRESHOLD_PX = 115;
const VEL_THRESHOLD_PX_MS = 0.45;
const SPRING_STIFFNESS = 340;
const SPRING_DAMPING = 26;

const CONCEPT_CARDS: ConceptCard[] = [
  {
    id: 'terracotta-pavilion',
    code: '01 / 07',
    titleZh: '赤陶光线教堂',
    titleEn: 'Terracotta Light Pavilion',
    tag: 'ARCHITECTURAL LIGHT',
    note: '斜射日光穿过弧形混凝土穹顶的几何投影与暖色调折射研究',
    accent: '#ff5b37',
    surfaceGradient:
      'radial-gradient(circle at 72% 24%, rgba(255, 91, 55, 0.28), transparent 54%), linear-gradient(160deg, #1f1310 0%, #110d0f 56%, #090a0d 100%)',
    thumbGradient: 'linear-gradient(135deg, #2b1611 0%, #110d0f 100%)',
  },
  {
    id: 'obsidian-prism',
    code: '02 / 07',
    titleZh: '黑曜石声学棱镜',
    titleEn: 'Obsidian Acoustic Prism',
    tag: 'KINETIC OPTICS',
    note: '多面体晶体折射路径与高频干涉波纹的空间可视化骨架',
    accent: '#38bdf8',
    surfaceGradient:
      'radial-gradient(circle at 28% 22%, rgba(56, 189, 248, 0.24), transparent 55%), linear-gradient(160deg, #0d1721 0%, #0b1016 58%, #080a0d 100%)',
    thumbGradient: 'linear-gradient(135deg, #0f2030 0%, #090d13 100%)',
  },
  {
    id: 'brass-horology',
    code: '03 / 07',
    titleZh: '黄铜陀螺仪时计',
    titleEn: 'Brass Gyroscope Horology',
    tag: 'INDUSTRIAL CRAFT',
    note: '双轴平衡环与精密机械刻度盘的黄金阻尼动态节拍',
    accent: '#f59e0b',
    surfaceGradient:
      'radial-gradient(circle at 66% 28%, rgba(245, 158, 11, 0.25), transparent 54%), linear-gradient(160deg, #1d160c 0%, #110f0d 58%, #09090b 100%)',
    thumbGradient: 'linear-gradient(135deg, #2b1f0f 0%, #110e0b 100%)',
  },
  {
    id: 'emerald-atrium',
    code: '04 / 07',
    titleZh: '翡翠呼吸温室',
    titleEn: 'Emerald Biophilic Atrium',
    tag: 'ORGANIC GEOMETRY',
    note: '斐波那契叶序排布与低饱和玻璃幕墙骨架的呼吸感构图',
    accent: '#10b981',
    surfaceGradient:
      'radial-gradient(circle at 34% 26%, rgba(16, 185, 129, 0.24), transparent 56%), linear-gradient(160deg, #0c1b16 0%, #0a1110 58%, #080a0c 100%)',
    thumbGradient: 'linear-gradient(135deg, #0e261d 0%, #09100e 100%)',
  },
  {
    id: 'swiss-modular',
    code: '05 / 07',
    titleZh: '瑞士网格动态排印',
    titleEn: 'Swiss Modular Grid',
    tag: 'EDITORIAL SYSTEM',
    note: '非对称模数比例尺、对位十字线与高反差几何节奏系统',
    accent: '#ff5b37',
    surfaceGradient:
      'radial-gradient(circle at 80% 18%, rgba(255, 91, 55, 0.22), transparent 50%), linear-gradient(160deg, #1a1715 0%, #111113 58%, #090a0c 100%)',
    thumbGradient: 'linear-gradient(135deg, #271f1c 0%, #101012 100%)',
  },
  {
    id: 'tidal-contour',
    code: '06 / 07',
    titleZh: '海平面引力等高线',
    titleEn: 'Tidal Contour Field',
    tag: 'TOPOGRAPHIC MOTION',
    note: '双极引力场高度切片与潮汐等高线插值的静谧地形美学',
    accent: '#38bdf8',
    surfaceGradient:
      'radial-gradient(circle at 50% 30%, rgba(56, 189, 248, 0.22), transparent 56%), linear-gradient(160deg, #0c181d 0%, #0a1014 60%, #08090c 100%)',
    thumbGradient: 'linear-gradient(135deg, #0e232c 0%, #090e12 100%)',
  },
  {
    id: 'basalt-vessel',
    code: '07 / 07',
    titleZh: '熔岩陶釉极简容器',
    titleEn: 'Basalt Ceramic Vessel',
    tag: 'TACTILE MATERIAL',
    note: '玄武岩粗陶轮廓、边缘漫反射高光与手势阻尼的触觉隐喻',
    accent: '#f59e0b',
    surfaceGradient:
      'radial-gradient(circle at 50% 24%, rgba(245, 158, 11, 0.24), transparent 54%), linear-gradient(160deg, #1c1410 0%, #120e0d 58%, #09090b 100%)',
    thumbGradient: 'linear-gradient(135deg, #291b14 0%, #110d0c 100%)',
  },
];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function CardArtwork({ cardId, uidPrefix }: { cardId: string; uidPrefix: string }) {
  const gid = `${uidPrefix}-${cardId}`;

  switch (cardId) {
    case 'terracotta-pavilion':
      return (
        <svg viewBox="0 0 300 220" fill="none" aria-hidden="true">
          <defs>
            <radialGradient id={`${gid}-sun`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ff8c69" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#ff5b37" stopOpacity="0.45" />
              <stop offset="100%" stopColor="#ff5b37" stopOpacity="0" />
            </radialGradient>
            <linearGradient id={`${gid}-arch`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffd7c7" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#ff5b37" stopOpacity="0.06" />
            </linearGradient>
          </defs>
          <g stroke="rgba(255,255,255,0.07)" strokeWidth="1">
            <line x1="20" y1="188" x2="280" y2="188" />
            <line x1="150" y1="16" x2="150" y2="206" strokeDasharray="3 4" />
            <line x1="60" y1="188" x2="196" y2="52" stroke="rgba(255,140,105,0.22)" />
            <line x1="92" y1="188" x2="218" y2="62" stroke="rgba(255,140,105,0.14)" />
          </g>
          <circle cx="196" cy="70" r="46" fill={`url(#${gid}-sun)`} />
          <circle cx="196" cy="70" r="20" fill="#ff5b37" fillOpacity="0.88" />
          <circle cx="196" cy="70" r="32" stroke="#ff9a7e" strokeOpacity="0.4" strokeWidth="1" strokeDasharray="2 4" />
          <path
            d="M72 188 V116 A78 78 0 0 1 228 116 V188"
            stroke={`url(#${gid}-arch)`}
            strokeWidth="1.5"
            fill="rgba(255, 91, 55, 0.05)"
          />
          <path
            d="M98 188 V124 A52 52 0 0 1 202 124 V188"
            stroke="rgba(255, 224, 212, 0.45)"
            strokeWidth="1.2"
            fill="rgba(12, 10, 11, 0.46)"
          />
          <path
            d="M124 188 V138 A26 26 0 0 1 176 138 V188"
            stroke="#ff5b37"
            strokeOpacity="0.8"
            strokeWidth="1.5"
            fill="rgba(255, 91, 55, 0.14)"
          />
          <rect x="64" y="188" width="172" height="5" rx="2.5" fill="rgba(255,255,255,0.16)" />
        </svg>
      );

    case 'obsidian-prism':
      return (
        <svg viewBox="0 0 300 220" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${gid}-facet1`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.06" />
            </linearGradient>
            <linearGradient id={`${gid}-facet2`} x1="1" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#0284c7" stopOpacity="0.04" />
            </linearGradient>
          </defs>
          <line x1="20" y1="116" x2="112" y2="116" stroke="#e0f2fe" strokeWidth="1.8" strokeOpacity="0.85" />
          <line x1="176" y1="98" x2="282" y2="66" stroke="#7dd3fc" strokeWidth="1.4" strokeOpacity="0.85" />
          <line x1="184" y1="114" x2="282" y2="114" stroke="#38bdf8" strokeWidth="1.4" strokeOpacity="0.72" />
          <line x1="178" y1="130" x2="282" y2="162" stroke="#0ea5e9" strokeWidth="1.4" strokeOpacity="0.58" />
          <polygon
            points="150,34 218,168 82,168"
            fill={`url(#${gid}-facet1)`}
            stroke="rgba(186, 230, 253, 0.65)"
            strokeWidth="1.4"
          />
          <polygon
            points="150,34 218,168 150,142"
            fill={`url(#${gid}-facet2)`}
            stroke="rgba(125, 211, 252, 0.4)"
            strokeWidth="1"
          />
          <polygon
            points="150,74 186,148 114,148"
            fill="rgba(56, 189, 248, 0.1)"
            stroke="#38bdf8"
            strokeOpacity="0.55"
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <circle cx="150" cy="116" r="5" fill="#e0f2fe" />
          <circle cx="150" cy="116" r="14" stroke="#38bdf8" strokeOpacity="0.48" strokeWidth="1" />
          <path d="M40 190 Q95 174 150 190 T260 190" stroke="rgba(56,189,248,0.28)" strokeWidth="1.2" />
        </svg>
      );

    case 'brass-horology':
      return (
        <svg viewBox="0 0 300 220" fill="none" aria-hidden="true">
          <defs>
            <radialGradient id={`${gid}-glow`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="150" cy="114" r="82" fill={`url(#${gid}-glow)`} />
          <circle cx="150" cy="114" r="76" stroke="rgba(251, 191, 36, 0.35)" strokeWidth="1.2" />
          <circle cx="150" cy="114" r="68" stroke="rgba(255, 255, 255, 0.22)" strokeWidth="1" strokeDasharray="2 7" />
          <ellipse
            cx="150"
            cy="114"
            rx="78"
            ry="32"
            transform="rotate(-28 150 114)"
            stroke="#f59e0b"
            strokeOpacity="0.8"
            strokeWidth="1.4"
          />
          <ellipse
            cx="150"
            cy="114"
            rx="62"
            ry="24"
            transform="rotate(34 150 114)"
            stroke="#fde68a"
            strokeOpacity="0.55"
            strokeWidth="1.2"
          />
          <circle cx="150" cy="114" r="34" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
          <line x1="150" y1="26" x2="150" y2="202" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <line x1="62" y1="114" x2="238" y2="114" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          <line x1="150" y1="114" x2="196" y2="76" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" />
          <line x1="150" y1="114" x2="122" y2="146" stroke="#f59e0b" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="150" cy="114" r="8" fill="#15120c" stroke="#fbbf24" strokeWidth="2.2" />
          <circle cx="150" cy="114" r="2.8" fill="#fef3c7" />
        </svg>
      );

    case 'emerald-atrium':
      return (
        <svg viewBox="0 0 300 220" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${gid}-leaf`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#34d399" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.04" />
            </linearGradient>
          </defs>
          <path
            d="M150 192 C92 174 66 122 86 64 C132 76 164 114 150 192 Z"
            fill={`url(#${gid}-leaf)`}
            stroke="rgba(110, 231, 183, 0.58)"
            strokeWidth="1.3"
          />
          <path
            d="M150 192 C208 174 234 122 214 64 C168 76 136 114 150 192 Z"
            fill={`url(#${gid}-leaf)`}
            stroke="rgba(52, 211, 153, 0.58)"
            strokeWidth="1.3"
          />
          <path
            d="M150 192 C118 144 118 82 150 32 C182 82 182 144 150 192 Z"
            fill="rgba(16, 185, 129, 0.14)"
            stroke="#6ee7b7"
            strokeOpacity="0.78"
            strokeWidth="1.5"
          />
          <line x1="150" y1="36" x2="150" y2="196" stroke="#a7f3d0" strokeOpacity="0.65" strokeWidth="1.2" />
          <circle cx="150" cy="112" r="56" stroke="rgba(16, 185, 129, 0.25)" strokeWidth="1" strokeDasharray="3 5" />
          <circle cx="150" cy="112" r="24" stroke="rgba(167, 243, 208, 0.4)" strokeWidth="1" />
          <circle cx="150" cy="84" r="3" fill="#6ee7b7" />
          <circle cx="128" cy="116" r="2.5" fill="#34d399" />
          <circle cx="172" cy="116" r="2.5" fill="#34d399" />
          <circle cx="150" cy="144" r="2.5" fill="#10b981" />
        </svg>
      );

    case 'swiss-modular':
      return (
        <svg viewBox="0 0 300 220" fill="none" aria-hidden="true">
          <g stroke="rgba(255,255,255,0.09)" strokeWidth="1">
            <rect x="44" y="32" width="212" height="156" rx="6" />
            <line x1="115" y1="32" x2="115" y2="188" />
            <line x1="185" y1="32" x2="185" y2="188" />
            <line x1="44" y1="110" x2="256" y2="110" />
          </g>
          <path d="M44 110 A71 71 0 0 1 115 39 V110 Z" fill="#ff5b37" fillOpacity="0.88" />
          <circle cx="150" cy="110" r="35" fill="rgba(244,245,247,0.9)" />
          <circle cx="150" cy="110" r="14" fill="#111113" />
          <rect x="185" y="110" width="71" height="78" fill="rgba(255, 91, 55, 0.16)" stroke="#ff5b37" strokeWidth="1.4" />
          <line x1="185" y1="188" x2="256" y2="110" stroke="rgba(255,255,255,0.4)" strokeWidth="1.2" />
          <path d="M58 142 H102 M58 154 H90 M58 166 H102" stroke="rgba(244,245,247,0.55)" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="220" cy="68" r="16" stroke="rgba(244,245,247,0.45)" strokeWidth="1.3" />
          <line x1="220" y1="46" x2="220" y2="90" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
          <line x1="198" y1="68" x2="242" y2="68" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
        </svg>
      );

    case 'tidal-contour':
      return (
        <svg viewBox="0 0 300 220" fill="none" aria-hidden="true">
          <g stroke="#38bdf8" strokeLinecap="round">
            <ellipse cx="122" cy="108" rx="92" ry="66" strokeOpacity="0.14" strokeWidth="1.2" transform="rotate(-12 122 108)" />
            <ellipse cx="128" cy="108" rx="74" ry="52" strokeOpacity="0.22" strokeWidth="1.2" transform="rotate(-10 128 108)" />
            <ellipse cx="134" cy="110" rx="56" ry="38" strokeOpacity="0.34" strokeWidth="1.3" transform="rotate(-8 134 110)" />
            <ellipse cx="140" cy="112" rx="38" ry="25" strokeOpacity="0.54" strokeWidth="1.4" transform="rotate(-6 140 112)" />
            <ellipse cx="146" cy="113" rx="20" ry="13" strokeOpacity="0.86" strokeWidth="1.6" transform="rotate(-4 146 113)" />
          </g>
          <g stroke="#7dd3fc" strokeLinecap="round">
            <ellipse cx="198" cy="126" rx="52" ry="36" strokeOpacity="0.24" strokeWidth="1.2" transform="rotate(14 198 126)" />
            <ellipse cx="198" cy="126" rx="32" ry="22" strokeOpacity="0.48" strokeWidth="1.3" transform="rotate(14 198 126)" />
            <ellipse cx="198" cy="126" rx="14" ry="9" strokeOpacity="0.85" strokeWidth="1.5" transform="rotate(14 198 126)" />
          </g>
          <circle cx="146" cy="113" r="3.5" fill="#e0f2fe" />
          <circle cx="198" cy="126" r="3" fill="#7dd3fc" />
          <line x1="146" y1="113" x2="198" y2="126" stroke="rgba(224,242,254,0.45)" strokeWidth="1" strokeDasharray="2 4" />
        </svg>
      );

    case 'basalt-vessel':
    default:
      return (
        <svg viewBox="0 0 300 220" fill="none" aria-hidden="true">
          <defs>
            <linearGradient id={`${gid}-clay`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.36" />
              <stop offset="48%" stopColor="#92400e" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#14110f" stopOpacity="0.82" />
            </linearGradient>
          </defs>
          <ellipse cx="150" cy="186" rx="88" ry="12" fill="rgba(245, 158, 11, 0.1)" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
          <path
            d="M116 62 H184 L174 96 C202 110 206 154 178 178 H122 C94 154 98 110 126 96 L116 62 Z"
            fill={`url(#${gid}-clay)`}
            stroke="rgba(253, 230, 138, 0.56)"
            strokeWidth="1.4"
          />
          <ellipse cx="150" cy="62" rx="34" ry="8" fill="#1b140f" stroke="#f59e0b" strokeOpacity="0.72" strokeWidth="1.3" />
          <path
            d="M118 128 C134 136 166 136 182 128"
            stroke="rgba(254, 243, 199, 0.45)"
            strokeWidth="1.2"
            strokeDasharray="3 4"
          />
          <path
            d="M112 150 C134 159 166 159 188 150"
            stroke="rgba(245, 158, 11, 0.48)"
            strokeWidth="1.2"
          />
          <circle cx="150" cy="40" r="10" fill="rgba(245, 158, 11, 0.25)" stroke="#fbbf24" strokeWidth="1.3" />
        </svg>
      );
  }
}

function FlungCard({
  item,
  onComplete,
}: {
  item: ExitingCardItem;
  onComplete: (uid: number) => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = cardRef.current;
    if (!el) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = prefersReduced ? 120 : 380;
    const startTime = performance.now();

    let x = item.startX;
    let y = item.startY;
    let rot = item.startRot;
    let vx = item.vx;
    let vy = item.vy;
    let lastTime = startTime;
    let rafId = 0;

    const step = (now: number) => {
      const elapsed = now - startTime;
      const dtMs = Math.min(32, now - lastTime);
      lastTime = now;

      // Preserve momentum along fling vector with subtle outward acceleration + spin
      const dir = item.decision === 'like' ? 1 : -1;
      vx += dir * 0.0022 * dtMs;
      vy += 0.00085 * dtMs;
      x += vx * dtMs;
      y += vy * dtMs;
      rot += dir * 0.055 * dtMs;

      const progress = clamp(elapsed / duration, 0, 1);
      const opacity = progress < 0.55 ? 1 : 1 - (progress - 0.55) / 0.45;

      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
      el.style.opacity = opacity.toFixed(3);

      if (progress < 1) {
        rafId = requestAnimationFrame(step);
      } else {
        onComplete(item.uid);
      }
    };

    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
    rafId = requestAnimationFrame(step);

    return () => cancelAnimationFrame(rafId);
  }, [item, onComplete]);

  return (
    <div
      ref={cardRef}
      className="swipe-card is-exiting"
      style={{ background: item.card.surfaceGradient }}
      aria-hidden="true"
    >
      <div
        className={`swipe-stamp ${item.decision === 'like' ? 'swipe-stamp--like' : 'swipe-stamp--pass'}`}
        style={{
          opacity: 1,
          transform: `rotate(${item.decision === 'like' ? -11 : 11}deg) scale(1.04)`,
        }}
      >
        {item.decision === 'like' ? (
          <>
            <Heart size={14} fill="currentColor" />
            <span>收藏 LIKE</span>
          </>
        ) : (
          <>
            <X size={15} strokeWidth={2.6} />
            <span>跳过 PASS</span>
          </>
        )}
      </div>

      <div className="swipe-card-art">
        <div className="swipe-card-topmeta">
          <span className="swipe-card-tag">
            <span className="swipe-card-tag-dot" style={{ background: item.card.accent }} />
            {item.card.tag}
          </span>
          <span className="swipe-card-index">{item.card.code}</span>
        </div>
        <CardArtwork cardId={item.card.id} uidPrefix={`exit-${item.uid}`} />
      </div>

      <div className="swipe-card-body">
        <h3 className="swipe-card-title-zh">{item.card.titleZh}</h3>
        <div className="swipe-card-title-en">{item.card.titleEn}</div>
        <p className="swipe-card-note">{item.card.note}</p>
      </div>
    </div>
  );
}

export function SwipeDeck() {
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [exitingCards, setExitingCards] = useState<ExitingCardItem[]>([]);
  const [restoredInfo, setRestoredInfo] = useState<RestoredCardInfo | null>(null);

  const stackRef = useRef<HTMLDivElement>(null);
  const topCardRef = useRef<HTMLDivElement>(null);
  const likeStampRef = useRef<HTMLDivElement>(null);
  const passStampRef = useRef<HTMLDivElement>(null);
  const edgeGlowRef = useRef<HTMLDivElement>(null);

  // Live HUD DOM refs (zero React re-renders during 120fps drag)
  const dxReadoutRef = useRef<HTMLSpanElement>(null);
  const vxReadoutRef = useRef<HTMLSpanElement>(null);
  const statusBadgeRef = useRef<HTMLSpanElement>(null);

  const exitUidRef = useRef(0);
  const restoreTimerRef = useRef<number | null>(null);

  // Mutable physics state for the active top card
  const physRef = useRef({
    dragging: false,
    pointerId: -1,
    startClientX: 0,
    startClientY: 0,
    grabOffsetX: 0,
    grabOffsetY: 0,
    leverSign: 1,
    x: 0,
    y: 0,
    vx: 0, // px/ms
    vy: 0, // px/ms
    springRaf: 0,
    samples: [] as PointerSample[],
  });

  const currentIndex = history.length;
  const remainingCards = useMemo(
    () => CONCEPT_CARDS.slice(currentIndex),
    [currentIndex]
  );
  const visibleCards = useMemo(() => remainingCards.slice(0, 4), [remainingCards]);
  const topCard = visibleCards[0] ?? null;

  const likedCards = useMemo(() => {
    const likedIds = new Set(
      history.filter((entry) => entry.decision === 'like').map((entry) => entry.cardId)
    );
    return CONCEPT_CARDS.filter((card) => likedIds.has(card.id));
  }, [history]);

  const passedCount = history.length - likedCards.length;

  const updateHud = useCallback(
    (dx: number, vx: number, state: 'idle' | 'like' | 'pass' | 'spring', label: string) => {
      if (dxReadoutRef.current) {
        const rounded = Math.round(dx);
        dxReadoutRef.current.textContent = `${rounded >= 0 ? '+' : ''}${rounded}px`;
      }
      if (vxReadoutRef.current) {
        vxReadoutRef.current.textContent = `${vx >= 0 ? '+' : ''}${vx.toFixed(2)} px/ms`;
      }
      if (statusBadgeRef.current) {
        statusBadgeRef.current.dataset.state = state;
        statusBadgeRef.current.textContent = label;
      }
    },
    []
  );

  const applyTopCardVisuals = useCallback(
    (x: number, y: number, leverSign: number) => {
      const el = topCardRef.current;
      const rot = clamp((x / 18) * leverSign, -26, 26);

      if (el) {
        el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg)`;
      }

      const dragProgress = clamp(Math.hypot(x, y * 0.35) / 165, 0, 1);
      if (stackRef.current) {
        stackRef.current.style.setProperty('--drag-progress', dragProgress.toFixed(3));
      }

      // Progressive LIKE / PASS stamp reveal
      const likeAlpha = clamp((x - 18) / (DIST_THRESHOLD_PX - 18), 0, 1);
      const passAlpha = clamp((-x - 18) / (DIST_THRESHOLD_PX - 18), 0, 1);

      if (likeStampRef.current) {
        likeStampRef.current.style.opacity = likeAlpha.toFixed(3);
        const s = 0.84 + likeAlpha * 0.2;
        likeStampRef.current.style.transform = `rotate(-11deg) scale(${s.toFixed(3)})`;
      }
      if (passStampRef.current) {
        passStampRef.current.style.opacity = passAlpha.toFixed(3);
        const s = 0.84 + passAlpha * 0.2;
        passStampRef.current.style.transform = `rotate(11deg) scale(${s.toFixed(3)})`;
      }

      if (edgeGlowRef.current) {
        if (likeAlpha > 0.02) {
          edgeGlowRef.current.style.opacity = (likeAlpha * 0.9).toFixed(3);
          edgeGlowRef.current.style.boxShadow =
            'inset 0 0 0 2px rgba(16, 185, 129, 0.72), inset 0 0 42px rgba(16, 185, 129, 0.2)';
        } else if (passAlpha > 0.02) {
          edgeGlowRef.current.style.opacity = (passAlpha * 0.9).toFixed(3);
          edgeGlowRef.current.style.boxShadow =
            'inset 0 0 0 2px rgba(255, 91, 55, 0.75), inset 0 0 42px rgba(255, 91, 55, 0.22)';
        } else {
          edgeGlowRef.current.style.opacity = '0';
        }
      }

      return rot;
    },
    []
  );

  const resetTopCardTransforms = useCallback(() => {
    const p = physRef.current;
    if (p.springRaf) {
      cancelAnimationFrame(p.springRaf);
      p.springRaf = 0;
    }
    p.dragging = false;
    p.pointerId = -1;
    p.x = 0;
    p.y = 0;
    p.vx = 0;
    p.vy = 0;
    p.samples = [];

    if (stackRef.current) {
      stackRef.current.classList.remove('is-tracking');
      stackRef.current.style.setProperty('--drag-progress', '0');
    }
    if (topCardRef.current) {
      topCardRef.current.classList.remove('is-dragging', 'is-springing');
      topCardRef.current.style.transform = '';
    }
    if (likeStampRef.current) {
      likeStampRef.current.style.opacity = '0';
    }
    if (passStampRef.current) {
      passStampRef.current.style.opacity = '0';
    }
    if (edgeGlowRef.current) {
      edgeGlowRef.current.style.opacity = '0';
    }
  }, []);

  const handleExitComplete = useCallback((uid: number) => {
    setExitingCards((prev) => prev.filter((item) => item.uid !== uid));
  }, []);

  const commitSwipe = useCallback(
    (
      decision: Decision,
      launch?: { x: number; y: number; rot: number; vx: number; vy: number }
    ) => {
      if (!topCard) return;

      const dir = decision === 'like' ? 1 : -1;
      const startX = launch?.x ?? 0;
      const startY = launch?.y ?? 0;
      const startRot = launch?.rot ?? 0;

      // Guarantee crisp exit speed while honoring strong user flicks
      const rawVx = launch?.vx ?? dir * 1.75;
      const launchVx =
        Math.sign(rawVx) === dir && Math.abs(rawVx) >= 1.45 ? rawVx : dir * 1.65;
      const launchVy = launch ? clamp(launch.vy, -1.1, 1.1) : -0.18;

      exitUidRef.current += 1;
      const uid = exitUidRef.current;

      setExitingCards((prev) => [
        ...prev,
        {
          uid,
          card: topCard,
          decision,
          startX,
          startY,
          startRot,
          vx: launchVx,
          vy: launchVy,
        },
      ]);

      resetTopCardTransforms();
      setRestoredInfo(null);
      setHistory((prev) => [...prev, { cardId: topCard.id, decision }]);
      updateHud(
        0,
        launchVx,
        decision === 'like' ? 'like' : 'pass',
        decision === 'like' ? '已收藏 LIKE' : '已跳过 PASS'
      );
    },
    [resetTopCardTransforms, topCard, updateHud]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    resetTopCardTransforms();
    setHistory((prev) => prev.slice(0, -1));
    setRestoredInfo({ cardId: last.cardId, from: last.decision });

    if (restoreTimerRef.current !== null) {
      window.clearTimeout(restoreTimerRef.current);
    }
    restoreTimerRef.current = window.setTimeout(() => {
      setRestoredInfo(null);
      restoreTimerRef.current = null;
    }, 450);

    updateHud(0, 0, 'spring', '已撤销 UNDO');
  }, [history, resetTopCardTransforms, updateHud]);

  const handleReset = useCallback(() => {
    resetTopCardTransforms();
    setExitingCards([]);
    setRestoredInfo(null);
    setHistory([]);
    updateHud(0, 0, 'idle', '待命 READY');
  }, [resetTopCardTransforms, updateHud]);

  const handleRemoveLiked = useCallback((cardId: string) => {
    setHistory((prev) =>
      prev.map((entry) =>
        entry.cardId === cardId ? { ...entry, decision: 'pass' } : entry
      )
    );
  }, []);

  const startSpringReturn = useCallback(() => {
    const p = physRef.current;
    if (p.springRaf) {
      cancelAnimationFrame(p.springRaf);
    }

    if (topCardRef.current) {
      topCardRef.current.classList.remove('is-dragging');
      topCardRef.current.classList.add('is-springing');
    }
    if (stackRef.current) {
      stackRef.current.classList.add('is-tracking');
    }

    // Convert px/ms to px/s for Hooke's law integration
    let vxSec = clamp(p.vx * 1000, -2400, 2400);
    let vySec = clamp(p.vy * 1000, -2400, 2400);
    let lastNow = performance.now();

    updateHud(p.x, p.vx, 'spring', '弹簧回弹 SPRING');

    const tick = (now: number) => {
      const dt = Math.min(0.032, (now - lastNow) / 1000);
      lastNow = now;

      const subSteps = 3;
      const h = dt / subSteps;
      for (let i = 0; i < subSteps; i++) {
        const ax = -SPRING_STIFFNESS * p.x - SPRING_DAMPING * vxSec;
        const ay = -SPRING_STIFFNESS * p.y - SPRING_DAMPING * vySec;
        vxSec += ax * h;
        vySec += ay * h;
        p.x += vxSec * h;
        p.y += vySec * h;
      }

      p.vx = vxSec / 1000;
      p.vy = vySec / 1000;
      applyTopCardVisuals(p.x, p.y, p.leverSign);
      updateHud(p.x, p.vx, 'spring', '弹簧回弹 SPRING');

      const settled =
        Math.abs(p.x) < 0.35 &&
        Math.abs(p.y) < 0.35 &&
        Math.abs(vxSec) < 8 &&
        Math.abs(vySec) < 8;

      if (settled) {
        p.x = 0;
        p.y = 0;
        p.vx = 0;
        p.vy = 0;
        p.springRaf = 0;
        applyTopCardVisuals(0, 0, p.leverSign);
        if (topCardRef.current) {
          topCardRef.current.classList.remove('is-springing');
          topCardRef.current.style.transform = '';
        }
        if (stackRef.current) {
          stackRef.current.classList.remove('is-tracking');
        }
        updateHud(0, 0, 'idle', '待命 READY');
        return;
      }

      p.springRaf = requestAnimationFrame(tick);
    };

    p.springRaf = requestAnimationFrame(tick);
  }, [applyTopCardVisuals, updateHud]);

  const computeVelocity = (samples: PointerSample[]): { vx: number; vy: number } => {
    if (samples.length < 2) return { vx: 0, vy: 0 };
    const newest = samples[samples.length - 1];
    let oldest = samples[0];
    for (let i = samples.length - 2; i >= 0; i--) {
      oldest = samples[i];
      if (newest.t - oldest.t >= 28) break;
    }
    const dt = newest.t - oldest.t;
    if (dt < 6) return { vx: 0, vy: 0 };
    return {
      vx: clamp((newest.x - oldest.x) / dt, -4.5, 4.5),
      vy: clamp((newest.y - oldest.y) / dt, -4.5, 4.5),
    };
  };

  const onTopPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!topCard) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const p = physRef.current;
    // Catch mid-air spring smoothly without jumping
    if (p.springRaf) {
      cancelAnimationFrame(p.springRaf);
      p.springRaf = 0;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
    // Subtle physical leverage: grabbing upper half tilts slightly more naturally
    p.leverSign = relY > 0.72 ? 0.78 : 1.04;

    p.dragging = true;
    p.pointerId = e.pointerId;
    p.startClientX = e.clientX;
    p.startClientY = e.clientY;
    p.grabOffsetX = p.x;
    p.grabOffsetY = p.y;
    p.samples = [{ x: e.clientX, y: e.clientY, t: performance.now() }];

    setRestoredInfo(null);

    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.classList.remove('is-springing');
    e.currentTarget.classList.add('is-dragging');
    stackRef.current?.classList.add('is-tracking');
    updateHud(p.x, 0, 'idle', '拖动 DRAG');
  };

  const onTopPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging || e.pointerId !== p.pointerId) return;

    const now = performance.now();
    p.x = p.grabOffsetX + (e.clientX - p.startClientX);
    p.y = p.grabOffsetY + (e.clientY - p.startClientY) * 0.62;

    p.samples.push({ x: e.clientX, y: e.clientY, t: now });
    while (p.samples.length > 2 && now - p.samples[0].t > 80) {
      p.samples.shift();
    }

    const { vx, vy } = computeVelocity(p.samples);
    p.vx = vx;
    p.vy = vy;

    applyTopCardVisuals(p.x, p.y, p.leverSign);

    const willFlick =
      Math.abs(p.x) > DIST_THRESHOLD_PX || Math.abs(vx) > VEL_THRESHOLD_PX_MS;
    if (willFlick) {
      const dirIsLike = Math.abs(vx) > VEL_THRESHOLD_PX_MS ? vx > 0 : p.x > 0;
      updateHud(
        p.x,
        vx,
        dirIsLike ? 'like' : 'pass',
        dirIsLike ? '达到收藏阈值' : '达到跳过阈值'
      );
    } else {
      updateHud(p.x, vx, 'idle', '拖动 DRAG');
    }
  };

  const finishPointerDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const p = physRef.current;
    if (!p.dragging || e.pointerId !== p.pointerId) return;

    p.dragging = false;
    p.pointerId = -1;

    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    // Discard stale velocity if pointer sat still > 95ms before release
    const now = performance.now();
    const lastSample = p.samples[p.samples.length - 1];
    const isStale = !lastSample || now - lastSample.t > 95;
    const { vx, vy } = isStale ? { vx: 0, vy: 0 } : computeVelocity(p.samples);
    p.vx = vx;
    p.vy = vy;

    const flickedByVelocity = Math.abs(vx) > VEL_THRESHOLD_PX_MS;
    const draggedPastDist = Math.abs(p.x) > DIST_THRESHOLD_PX;

    if (flickedByVelocity || draggedPastDist) {
      const decision: Decision = flickedByVelocity
        ? vx > 0
          ? 'like'
          : 'pass'
        : p.x >= 0
          ? 'like'
          : 'pass';
      const rot = clamp((p.x / 18) * p.leverSign, -26, 26);
      commitSwipe(decision, {
        x: p.x,
        y: p.y,
        rot,
        vx,
        vy: vy * 0.62,
      });
    } else {
      startSpringReturn();
    }
  };

  const onStageKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.metaKey) return;

    if (e.key === 'ArrowLeft' && !e.ctrlKey) {
      e.preventDefault();
      commitSwipe('pass');
    } else if (e.key === 'ArrowRight' && !e.ctrlKey) {
      e.preventDefault();
      commitSwipe('like');
    } else if (e.key === 'z' || e.key === 'Z') {
      e.preventDefault();
      handleUndo();
    }
  };

  useEffect(() => {
    return () => {
      if (physRef.current.springRaf) {
        cancelAnimationFrame(physRef.current.springRaf);
      }
      if (restoreTimerRef.current !== null) {
        window.clearTimeout(restoreTimerRef.current);
      }
    };
  }, []);

  return (
    <section id="swipe" className="swipe-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 24 / 手势动量与消费级甩卡 · PHYSICS SWIPE DECK
            </div>
            <h2 className="specimen-title">
              手势物理甩卡堆叠器 <span className="serif-italic">Swipe Deck</span>
            </h2>
          </div>

          <p className="specimen-desc">
            基于速度预测与指针捕获的消费级手势甩卡交互。横向拖拽超过{' '}
            <span className="mono">115px</span> 或甩动初速度突破{' '}
            <span className="mono">0.45 px/ms</span> 即沿惯性向量顺滑飞出，否则由 Hooke
            物理弹簧优雅回弹。
          </p>
        </div>

        <div className="swipe-workspace">
          {/* Left: Interactive Deck Stage + Tactile Action Controls */}
          <div className="swipe-stage-panel" onKeyDown={onStageKeyDown}>
            <div className="swipe-hud">
              <div className="swipe-hud-left">
                <span className="swipe-pill">
                  <Layers size={12} />
                  <span>
                    剩余 <strong>{remainingCards.length}</strong> / {CONCEPT_CARDS.length} 张
                  </span>
                </span>
                <span className="swipe-pill">
                  <Keyboard size={12} />
                  <span>聚焦后支持 ← / → / Z</span>
                </span>
              </div>

              <div className="swipe-hud-right">
                <div className="swipe-telemetry" aria-live="off">
                  <span>
                    ΔX{' '}
                    <span ref={dxReadoutRef} className="swipe-telemetry-val">
                      +0px
                    </span>
                  </span>
                  <span className="swipe-telemetry-sep">|</span>
                  <span>
                    Vx{' '}
                    <span ref={vxReadoutRef} className="swipe-telemetry-val">
                      +0.00 px/ms
                    </span>
                  </span>
                  <span
                    ref={statusBadgeRef}
                    className="swipe-state-badge"
                    data-state="idle"
                  >
                    待命 READY
                  </span>
                </div>
              </div>
            </div>

            <div
              className="swipe-arena"
              tabIndex={0}
              role="region"
              aria-label="手势物理甩卡堆叠交互区，支持鼠标或触控拖拽，聚焦时可使用方向左键跳过、方向右键收藏、Z 键撤销"
            >
              <div className="swipe-zone-hint swipe-zone-hint--pass" aria-hidden="true">
                <span className="swipe-zone-ring">
                  <X size={16} />
                </span>
                <span>PASS</span>
              </div>

              <div className="swipe-zone-hint swipe-zone-hint--like" aria-hidden="true">
                <span className="swipe-zone-ring">
                  <Heart size={15} />
                </span>
                <span>LIKE</span>
              </div>

              <div ref={stackRef} className="swipe-stack">
                {remainingCards.length === 0 ? (
                  <div className="swipe-complete-card">
                    <div className="swipe-complete-icon">
                      <Check size={24} />
                    </div>
                    <h3 className="swipe-complete-title">全部 7 张灵感卡已筛选完毕</h3>
                    <p className="swipe-complete-sub">
                      本次共收藏 <strong style={{ color: 'var(--accent-emerald)' }}>{likedCards.length}</strong>{' '}
                      张视觉概念、跳过{' '}
                      <strong style={{ color: 'var(--accent-vermilion)' }}>{passedCount}</strong>{' '}
                      张。你可以撤销上一张，或重新洗牌体验手势动量。
                    </p>
                    <div className="swipe-complete-actions">
                      <button
                        type="button"
                        className="dock-icon-btn"
                        onClick={handleUndo}
                      >
                        <Undo2 size={13} />
                        撤销上一张
                      </button>
                      <button
                        type="button"
                        className="shockwave-btn"
                        onClick={handleReset}
                      >
                        <RotateCcw size={13} />
                        重置全部卡片
                      </button>
                    </div>
                  </div>
                ) : (
                  visibleCards.map((card, depth) => {
                    const isTop = depth === 0;
                    const isRestoring =
                      isTop && restoredInfo?.cardId === card.id ? restoredInfo.from : null;
                    const restoreClass =
                      isRestoring === 'like'
                        ? 'is-restoring-right'
                        : isRestoring === 'pass'
                          ? 'is-restoring-left'
                          : '';

                    return (
                      <div
                        key={card.id}
                        ref={isTop ? topCardRef : undefined}
                        className={`swipe-card ${restoreClass}`}
                        data-depth={depth}
                        style={{ background: card.surfaceGradient }}
                        onPointerDown={isTop ? onTopPointerDown : undefined}
                        onPointerMove={isTop ? onTopPointerMove : undefined}
                        onPointerUp={isTop ? finishPointerDrag : undefined}
                        onPointerCancel={isTop ? finishPointerDrag : undefined}
                      >
                        {isTop && (
                          <>
                            <div ref={edgeGlowRef} className="swipe-card-edge-glow" />
                            <div
                              ref={likeStampRef}
                              className="swipe-stamp swipe-stamp--like"
                              aria-hidden="true"
                            >
                              <Heart size={14} fill="currentColor" />
                              <span>收藏 LIKE</span>
                            </div>
                            <div
                              ref={passStampRef}
                              className="swipe-stamp swipe-stamp--pass"
                              aria-hidden="true"
                            >
                              <X size={15} strokeWidth={2.6} />
                              <span>跳过 PASS</span>
                            </div>
                          </>
                        )}

                        <div className="swipe-card-art">
                          <div className="swipe-card-topmeta">
                            <span className="swipe-card-tag">
                              <span
                                className="swipe-card-tag-dot"
                                style={{ background: card.accent }}
                              />
                              {card.tag}
                            </span>
                            <span className="swipe-card-index">{card.code}</span>
                          </div>
                          <CardArtwork cardId={card.id} uidPrefix="deck" />
                        </div>

                        <div className="swipe-card-body">
                          <h3 className="swipe-card-title-zh">{card.titleZh}</h3>
                          <div className="swipe-card-title-en">{card.titleEn}</div>
                          <p className="swipe-card-note">{card.note}</p>
                        </div>
                      </div>
                    );
                  })
                )}

                {exitingCards.map((item) => (
                  <FlungCard
                    key={item.uid}
                    item={item}
                    onComplete={handleExitComplete}
                  />
                ))}
              </div>
            </div>

            <div className="swipe-controls">
              <button
                type="button"
                className="dock-icon-btn swipe-action-btn swipe-btn-pass"
                onClick={() => commitSwipe('pass')}
                disabled={!topCard}
              >
                <X size={15} />
                <span>跳过 (←)</span>
              </button>

              <button
                type="button"
                className="dock-icon-btn swipe-action-btn swipe-btn-undo"
                onClick={handleUndo}
                disabled={history.length === 0}
              >
                <Undo2 size={14} />
                <span>撤销上一张</span>
                <span className="swipe-kbd">Z</span>
              </button>

              <button
                type="button"
                className="dock-icon-btn swipe-action-btn swipe-btn-like"
                onClick={() => commitSwipe('like')}
                disabled={!topCard}
              >
                <Heart size={14} />
                <span>收藏 (→)</span>
              </button>
            </div>
          </div>

          {/* Right: Live Liked Inspiration Collection Panel */}
          <aside className="swipe-collection-panel" aria-label="已收藏灵感列表">
            <div className="swipe-collection-head">
              <div className="swipe-collection-title-group">
                <Sparkles size={15} color="var(--accent-emerald)" />
                <h3 className="swipe-collection-title">已收藏灵感列表</h3>
                <span className="swipe-count-badge">{likedCards.length}</span>
              </div>

              <button
                type="button"
                className={remainingCards.length === 0 ? 'shockwave-btn' : 'dock-icon-btn'}
                onClick={handleReset}
                disabled={history.length === 0 && exitingCards.length === 0}
              >
                <RotateCcw size={12} />
                <span>重置全部卡片</span>
              </button>
            </div>

            <div className="swipe-stats-row">
              <div className="swipe-stat-cell">
                <div className="swipe-stat-label">待筛选</div>
                <div className="swipe-stat-value">{remainingCards.length}</div>
              </div>
              <div className="swipe-stat-cell">
                <div className="swipe-stat-label">已收藏</div>
                <div className="swipe-stat-value swipe-stat-value--like">
                  {likedCards.length}
                </div>
              </div>
              <div className="swipe-stat-cell">
                <div className="swipe-stat-label">已跳过</div>
                <div className="swipe-stat-value swipe-stat-value--pass">
                  {passedCount}
                </div>
              </div>
            </div>

            <div className="swipe-liked-list">
              {likedCards.length === 0 ? (
                <div className="swipe-liked-empty">
                  <Heart size={20} color="var(--ink-muted)" />
                  <p>
                    暂无已收藏的灵感概念。向右拖拽、快速轻甩卡片，或点击「收藏 (→)」将喜欢的视觉样本收入此列表。
                  </p>
                </div>
              ) : (
                likedCards.map((card) => (
                  <div key={card.id} className="swipe-liked-item">
                    <div
                      className="swipe-liked-thumb"
                      style={{ background: card.thumbGradient }}
                    >
                      <CardArtwork cardId={card.id} uidPrefix="thumb" />
                    </div>
                    <div className="swipe-liked-info">
                      <div className="swipe-liked-name">{card.titleZh}</div>
                      <div className="swipe-liked-sub">
                        <span style={{ color: card.accent }}>{card.code.slice(0, 2)}</span>
                        <span>·</span>
                        <span>{card.titleEn}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="swipe-liked-remove"
                      onClick={() => handleRemoveLiked(card.id)}
                      title={`移出 ${card.titleZh}`}
                      aria-label={`从已收藏列表中移出 ${card.titleZh}`}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="swipe-collection-foot">
              <div className="swipe-rule-caption">
                <strong>动量判定规则：</strong> |ΔX| &gt; 115px 或 |Vx| &gt; 0.45 px/ms
              </div>
              {remainingCards.length === 0 && (
                <button
                  type="button"
                  className="shockwave-btn"
                  onClick={handleReset}
                >
                  <RotateCcw size={12} />
                  <span>再来一轮</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
