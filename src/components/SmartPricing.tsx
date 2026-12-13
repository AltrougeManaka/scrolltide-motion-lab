import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Layers,
  ShieldCheck,
  Sparkles,
  Users,
  X,
  Zap,
} from 'lucide-react';
import './SmartPricing.css';

type BillingCycle = 'monthly' | 'yearly';
type TierId = 'starter' | 'pro' | 'enterprise';

interface PricingTier {
  id: TierId;
  name: string;
  tagline: string;
  basePerSeat: number;
  featured?: boolean;
  ctaLabel: string;
  features: readonly string[];
}

interface TierPriceTarget {
  monthlyTotal: number;
  perSeat: number;
  annualSaving: number;
}

type TierPriceMap = Record<TierId, TierPriceTarget>;

const YEARLY_DISCOUNT = 0.25;
const SEAT_PRESETS = [1, 5, 15, 30, 50] as const;

const TIERS: readonly PricingTier[] = [
  {
    id: 'starter',
    name: '个人版 · Starter',
    tagline: '独立创作者与轻量动效原型验证',
    basePerSeat: 49,
    ctaLabel: '选择个人版方案',
    features: [
      '最多 12 个活跃交互标本工程',
      '1080p 60fps 动效视频与代码导出',
      '内置物理弹簧与缓动曲线预设库',
      '实时预览链接与基础访问统计',
      '社区工单与版本更新支持',
    ],
  },
  {
    id: 'pro',
    name: '专业版 · Pro 推荐',
    tagline: '产品设计工程团队的高转化交付引擎',
    basePerSeat: 129,
    featured: true,
    ctaLabel: '立即启用专业版',
    features: [
      '无限量项目、分支版本与实时协作空间',
      '4K 无损序列帧 + WebGL Shader 源码导出',
      '设计令牌双向同步（Figma / Tailwind / CSS）',
      '指针物理追踪与自定义微交互诊断面板',
      '优先 GPU 云端渲染队列与 99.9% SLA',
      '7×12 小时专属工程顾问响应',
    ],
  },
  {
    id: 'enterprise',
    name: '团队版 · Enterprise',
    tagline: '大型研发组织与专属私有化架构部署',
    basePerSeat: 269,
    ctaLabel: '选定团队版方案',
    features: [
      '私有 VPC / 本地化容器集群部署支持',
      'SAML SSO 单点登录与细粒度 RBAC 权限',
      '多品牌设计系统与自定义组件库托管',
      '完整操作审计日志与 SOC2 合规报告',
      '无限算力配额与专属性能调优驻场',
      '1 对 1 客户成功架构师与定制合同',
    ],
  },
] as const;

function getVolumeMultiplier(tierId: TierId, seats: number): number {
  if (seats <= 10) return 1;
  if (seats <= 25) {
    if (tierId === 'starter') return 0.94;
    if (tierId === 'pro') return 0.92;
    return 0.9;
  }
  if (tierId === 'starter') return 0.88;
  if (tierId === 'pro') return 0.85;
  return 0.82;
}

function getVolumeLabel(seats: number): string {
  if (seats <= 10) return '标准阶梯价';
  if (seats <= 25) return '成长团队折上折 · 最高省 10%';
  return '规模席位尊享价 · 最高省 18%';
}

function computeTargets(billing: BillingCycle, seats: number): TierPriceMap {
  const billingFactor = billing === 'yearly' ? 1 - YEARLY_DISCOUNT : 1;

  const computeOne = (tier: PricingTier): TierPriceTarget => {
    const volMult = getVolumeMultiplier(tier.id, seats);
    const monthlyRawTotal = tier.basePerSeat * seats * volMult;
    const monthlyTotal = monthlyRawTotal * billingFactor;
    const perSeat = monthlyTotal / seats;
    const annualSaving =
      billing === 'yearly' ? monthlyRawTotal * YEARLY_DISCOUNT * 12 : 0;

    return { monthlyTotal, perSeat, annualSaving };
  };

  return {
    starter: computeOne(TIERS[0]),
    pro: computeOne(TIERS[1]),
    enterprise: computeOne(TIERS[2]),
  };
}

function formatYen(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

export function SmartPricing() {
  const sectionRef = useRef<HTMLElement>(null);
  const proCardRef = useRef<HTMLElement>(null);

  const [billing, setBilling] = useState<BillingCycle>('yearly');
  const [seats, setSeats] = useState<number>(8);
  const [selectedTier, setSelectedTier] = useState<TierId | null>('pro');
  const [toastNonce, setToastNonce] = useState<number>(0);
  const [isRolling, setIsRolling] = useState<boolean>(false);

  const targets = useMemo(() => computeTargets(billing, seats), [billing, seats]);

  const [displayed, setDisplayed] = useState<TierPriceMap>(() => targets);
  const displayedRef = useRef<TierPriceMap>(targets);
  const targetRef = useRef<TierPriceMap>(targets);
  const inViewRef = useRef<boolean>(true);
  const rafRef = useRef<number>(0);

  targetRef.current = targets;

  const startInterpolation = useRef<() => void>(() => {});

  startInterpolation.current = () => {
    if (!inViewRef.current || rafRef.current !== 0) return;

    const tick = () => {
      if (!inViewRef.current) {
        rafRef.current = 0;
        return;
      }

      const cur = displayedRef.current;
      const tgt = targetRef.current;
      const factor = 0.2;
      let settled = true;

      const next: TierPriceMap = {
        starter: { ...cur.starter },
        pro: { ...cur.pro },
        enterprise: { ...cur.enterprise },
      };

      (['starter', 'pro', 'enterprise'] as const).forEach((id) => {
        const c = cur[id];
        const t = tgt[id];

        const dTotal = t.monthlyTotal - c.monthlyTotal;
        const dSeat = t.perSeat - c.perSeat;
        const dSave = t.annualSaving - c.annualSaving;

        if (Math.abs(dTotal) > 0.08 || Math.abs(dSeat) > 0.05 || Math.abs(dSave) > 0.15) {
          settled = false;
          next[id] = {
            monthlyTotal: c.monthlyTotal + dTotal * factor,
            perSeat: c.perSeat + dSeat * factor,
            annualSaving: c.annualSaving + dSave * factor,
          };
        } else {
          next[id] = { ...t };
        }
      });

      displayedRef.current = next;
      setDisplayed(next);

      if (settled) {
        rafRef.current = 0;
        setIsRolling(false);
      } else {
        rafRef.current = window.requestAnimationFrame(tick);
      }
    };

    const cur = displayedRef.current;
    const tgt = targetRef.current;
    const needsStep = (['starter', 'pro', 'enterprise'] as const).some(
      (id) =>
        Math.abs(cur[id].monthlyTotal - tgt[id].monthlyTotal) > 0.08 ||
        Math.abs(cur[id].perSeat - tgt[id].perSeat) > 0.05 ||
        Math.abs(cur[id].annualSaving - tgt[id].annualSaving) > 0.15,
    );

    if (needsStep) {
      setIsRolling(true);
      rafRef.current = window.requestAnimationFrame(tick);
    }
  };

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const visible = entry.isIntersecting;
        inViewRef.current = visible;
        if (visible) {
          startInterpolation.current();
        } else if (rafRef.current !== 0) {
          window.cancelAnimationFrame(rafRef.current);
          rafRef.current = 0;
        }
      },
      { threshold: 0.05 },
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (rafRef.current !== 0) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = 0;
      }
    };
  }, []);

  useEffect(() => {
    startInterpolation.current();
  }, [targets]);

  const handleProPointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const card = proCardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    card.style.setProperty('--mx', `${x.toFixed(1)}px`);
    card.style.setProperty('--my', `${y.toFixed(1)}px`);
    card.style.setProperty('--glow-opacity', '1');
  };

  const handleProPointerLeave = () => {
    const card = proCardRef.current;
    if (!card) return;
    card.style.setProperty('--glow-opacity', '0');
  };

  const handleSelectTier = (tierId: TierId) => {
    setSelectedTier(tierId);
    setToastNonce((n) => n + 1);
  };

  const seatRatio = (seats - 1) / 49;
  const activeTierObj = selectedTier ? TIERS.find((t) => t.id === selectedTier) : null;

  return (
    <section ref={sectionRef} id="pricing" className="pricing-section">
      <div className="wrap">
        <header className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 47 / 高转化 SaaS 定价微交互 · TACTILE SAAS PRICING
            </div>
            <h2 className="specimen-title">
              数字滚动智能定价表 <span className="serif-italic">Smart Pricing</span>
            </h2>
          </div>
          <p className="specimen-desc">
            滑动切换月付/年付与团队席位规模，三档方案价格通过 60fps 阻尼插值实时滚动演算；悬停推荐卡片体验指针追踪金属流光边框与即时选定反馈。
          </p>
        </header>

        {/* Billing Toggle + Team Seat Slider Control Deck */}
        <div className="pricing-controls-deck" role="region" aria-label="计费周期与席位调节">
          <div className="pricing-billing-block">
            <div
              className={`pricing-billing-switch ${billing === 'yearly' ? 'yearly' : ''}`}
              role="group"
              aria-label="计费周期切换"
            >
              <span className="pricing-billing-thumb" aria-hidden="true" />
              <button
                type="button"
                className={`pricing-billing-option ${billing === 'monthly' ? 'active' : ''}`}
                aria-pressed={billing === 'monthly'}
                onClick={() => setBilling('monthly')}
              >
                按月计费
              </button>
              <button
                type="button"
                className={`pricing-billing-option ${billing === 'yearly' ? 'active' : ''}`}
                aria-pressed={billing === 'yearly'}
                onClick={() => setBilling('yearly')}
              >
                按年计费
              </button>
            </div>

            <button
              type="button"
              className={`pricing-save-badge ${billing === 'yearly' ? 'active' : ''}`}
              onClick={() => setBilling('yearly')}
              title="切换至年付立省 25%"
            >
              <span className="pricing-save-dot" aria-hidden="true" />
              <span>年付立省 25%</span>
            </button>
          </div>

          <div className="pricing-seats-block">
            <div className="pricing-seats-head">
              <div className="pricing-seats-label">
                <Users size={15} />
                <span>团队席位数</span>
                <span className="pricing-seats-count">{seats} 席</span>
                <span className="pricing-seats-tier-tag">{getVolumeLabel(seats)}</span>
              </div>

              <div className="pricing-seats-presets" aria-label="快捷席位预设">
                {SEAT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`pricing-seat-preset ${seats === preset ? 'active' : ''}`}
                    onClick={() => setSeats(preset)}
                  >
                    {preset} 席
                  </button>
                ))}
              </div>
            </div>

            <div className="pricing-slider-row">
              <span className="pricing-slider-bound">1</span>
              <div className="pricing-slider-track-wrap">
                <div className="pricing-slider-rail" aria-hidden="true">
                  <div
                    className="pricing-slider-fill"
                    style={{ transform: `scaleX(${Math.max(0.015, seatRatio)})` }}
                  />
                </div>
                <input
                  type="range"
                  min={1}
                  max={50}
                  step={1}
                  value={seats}
                  onChange={(e) => setSeats(Number(e.target.value))}
                  className="pricing-range-input"
                  aria-label="团队席位数（1 到 50 席）"
                />
              </div>
              <span className="pricing-slider-bound end">50</span>
            </div>
          </div>
        </div>

        {/* 3 Pricing Tiers */}
        <div className="pricing-grid">
          {TIERS.map((tier) => {
            const isSelected = selectedTier === tier.id;
            const livePrice = displayed[tier.id];
            const TierIcon =
              tier.id === 'starter' ? Zap : tier.id === 'pro' ? Sparkles : ShieldCheck;

            return (
              <article
                key={tier.id}
                ref={tier.featured ? proCardRef : undefined}
                className={`pricing-card ${tier.featured ? 'featured' : ''} ${
                  tier.id === 'enterprise' ? 'enterprise' : ''
                } ${isSelected ? 'selected' : ''}`}
                onPointerMove={tier.featured ? handleProPointerMove : undefined}
                onPointerLeave={tier.featured ? handleProPointerLeave : undefined}
              >
                <div className="pricing-card-head">
                  <div className="pricing-tier-icon-row">
                    <span className="pricing-tier-icon" aria-hidden="true">
                      <TierIcon size={17} />
                    </span>
                    <div>
                      <h3 className="pricing-tier-name">{tier.name}</h3>
                      <p className="pricing-tier-tagline">{tier.tagline}</p>
                    </div>
                  </div>

                  <div className="pricing-badge-stack">
                    {tier.featured && (
                      <span className="pricing-rec-pill">
                        <Layers size={11} />
                        推荐
                      </span>
                    )}
                    {isSelected && (
                      <span className="pricing-selected-tag">
                        <Check size={11} />
                        已选
                      </span>
                    )}
                  </div>
                </div>

                <div className="pricing-price-block">
                  <div className="pricing-price-main">
                    <span className="pricing-currency">¥</span>
                    <span className={`pricing-amount ${isRolling ? 'rolling' : ''}`}>
                      {formatYen(livePrice.monthlyTotal)}
                    </span>
                    <span className="pricing-period">/ 月</span>
                  </div>

                  <div className="pricing-sub-metrics">
                    <span className="pricing-unit-rate">
                      折合 ¥{formatYen(livePrice.perSeat)} / 席 · 共 {seats} 席
                    </span>
                    <span
                      className={`pricing-yearly-saving ${
                        billing === 'yearly' ? 'visible' : ''
                      }`}
                    >
                      年省 ¥{formatYen(livePrice.annualSaving)}
                    </span>
                  </div>
                </div>

                <ul className="pricing-features">
                  {tier.features.map((feat) => (
                    <li key={feat} className="pricing-feature-item">
                      <span className="pricing-feature-check" aria-hidden="true">
                        <Check size={11} strokeWidth={2.5} />
                      </span>
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  className={`pricing-cta ${tier.featured ? 'primary' : ''} ${
                    isSelected ? 'selected' : ''
                  }`}
                  onClick={() => handleSelectTier(tier.id)}
                  aria-pressed={isSelected}
                >
                  {isSelected ? (
                    <>
                      <CheckCircle2 size={15} />
                      <span>已选定方案</span>
                    </>
                  ) : (
                    <>
                      <span>{tier.ctaLabel}</span>
                      <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </article>
            );
          })}
        </div>

        {/* Interactive Plan Confirmation Pill & Telemetry Footer */}
        <div className="pricing-status-bar" aria-live="polite">
          {activeTierObj ? (
            <div key={`${activeTierObj.id}-${toastNonce}`} className="pricing-toast-pill" role="status">
              <CheckCircle2 size={16} className="pricing-toast-icon" />
              <span>
                已选定方案：<strong>{activeTierObj.name}</strong>
              </span>
              <span className="pricing-toast-meta">
                {seats} 席 · {billing === 'yearly' ? '按年计费 (-25%)' : '按月计费'} · ¥
                {formatYen(displayed[activeTierObj.id].monthlyTotal)}/月
              </span>
              <button
                type="button"
                className="pricing-toast-dismiss"
                onClick={() => setSelectedTier(null)}
                aria-label="取消当前选定方案"
                title="取消选定"
              >
                <X size={13} />
              </button>
            </div>
          ) : (
            <span className="pricing-idle-note">
              点击任意档位按钮以锁定当前配置方案，并实时同步席位折扣演算。
            </span>
          )}

          <span className="pricing-telemetry-note">
            RAF DAMPED ROLLING NUMERALS · POINTER MASK BORDER · AUTO-PAUSE
          </span>
        </div>
      </div>
    </section>
  );
}
