import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ClipboardEvent,
  type KeyboardEvent,
} from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import './ToggleInputCraft.css';

type TriMode = 'off' | 'auto' | 'on';
type OtpStatus = 'idle' | 'success' | 'error';
type HoldPhase = 'ready' | 'undo' | 'undone' | 'committed';

const TRI_OPTIONS: Array<{ id: TriMode; label: string }> = [
  { id: 'off', label: '关闭' },
  { id: 'auto', label: '自动' },
  { id: 'on', label: '开启' },
];

const DEMO_OTP = '842916';
const PRESET_TAGS = ['触觉反馈', '光学折射', '零抖动', '硬件加速'];
const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
const HOLD_DURATION_MS = 800;
const UNDO_DURATION_MS = 5000;
const RING_RADIUS = 7;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function evaluateStrength(value: string): { score: number; label: string; color: string } {
  if (!value) return { score: 0, label: '等待输入', color: 'rgba(255,255,255,0.2)' };
  let points = 0;
  if (value.length >= 6) points += 1;
  if (value.length >= 10) points += 1;
  if (/[A-Z]/.test(value) && /[a-z]/.test(value)) points += 1;
  if (/[0-9]/.test(value) && /[^A-Za-z0-9]/.test(value)) points += 1;
  const clamped = Math.max(1, Math.min(4, points));
  if (clamped === 1) return { score: 1, label: '强度极弱', color: '#ff5b37' };
  if (clamped === 2) return { score: 2, label: '强度一般', color: '#f59e0b' };
  if (clamped === 3) return { score: 3, label: '强度良好', color: '#38bdf8' };
  return { score: 4, label: '加密极强', color: '#10b981' };
}

export function ToggleInputCraft() {
  const sectionRef = useRef<HTMLElement>(null);
  const [lastEvent, setLastEvent] = useState<string>('就绪 · 体验弹性微交互与键盘输入');

  // 1. Liquid Elastic Switches
  const [liquidOn, setLiquidOn] = useState<boolean>(true);
  const [nightMode, setNightMode] = useState<boolean>(true);
  const [triMode, setTriMode] = useState<TriMode>('auto');

  // 2. Optical Focus & Floating Label
  const [secret, setSecret] = useState<string>('Glass#2026');
  const [secretFocused, setSecretFocused] = useState<boolean>(false);
  const [showSecret, setShowSecret] = useState<boolean>(false);
  const strength = useMemo(() => evaluateStrength(secret), [secret]);

  // 3. Animated 6-Digit OTP Input
  const [otp, setOtp] = useState<string[]>(['8', '4', '2', '', '', '']);
  const [otpStatus, setOtpStatus] = useState<OtpStatus>('idle');
  const [otpMessage, setOtpMessage] = useState<string>('演示正确码：842916（支持粘贴与方向键）');
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);
  const otpTimersRef = useRef<number[]>([]);

  const clearOtpTimers = () => {
    otpTimersRef.current.forEach((id) => window.clearTimeout(id));
    otpTimersRef.current = [];
  };

  const handleOtpChange = (index: number, raw: string) => {
    const cleaned = raw.replace(/\D/g, '');
    setOtpStatus('idle');
    setOtpMessage('演示正确码：842916（支持粘贴与方向键）');

    if (!cleaned) {
      setOtp((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    const digit = cleaned[cleaned.length - 1];
    setOtp((prev) => {
      const next = [...prev];
      next[index] = digit;
      return next;
    });
    setLastEvent(`验证码位 ${index + 1} → ${digit}`);

    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      setOtpStatus('idle');
      if (otp[index]) {
        setOtp((prev) => {
          const next = [...prev];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        e.preventDefault();
        setOtp((prev) => {
          const next = [...prev];
          next[index - 1] = '';
          return next;
        });
        otpRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      otpRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      otpRefs.current[index + 1]?.focus();
    } else if (e.key === 'Enter') {
      verifyOtp();
    }
  };

  const handleOtpPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!text) return;
    e.preventDefault();
    const next = Array.from({ length: 6 }, (_, i) => text[i] ?? '');
    setOtp(next);
    setOtpStatus('idle');
    setLastEvent(`已粘贴 ${text.length} 位验证码`);
    const focusIdx = Math.min(text.length, 5);
    otpRefs.current[focusIdx]?.focus();
  };

  const fillDemoOtp = () => {
    clearOtpTimers();
    setOtpStatus('idle');
    setOtp(['', '', '', '', '', '']);
    setOtpMessage('正在逐格弹跳填入演示码…');
    setLastEvent('一键填入演示验证码 842916');

    DEMO_OTP.split('').forEach((char, idx) => {
      const t = window.setTimeout(() => {
        setOtp((prev) => {
          const next = [...prev];
          next[idx] = char;
          return next;
        });
        if (idx === 5) {
          setOtpMessage('已填入 842916 · 点击「验证校验」观看成功波浪');
        }
      }, idx * 45);
      otpTimersRef.current.push(t);
    });
  };

  const verifyOtp = () => {
    const joined = otp.join('');
    if (joined === DEMO_OTP) {
      setOtpStatus('success');
      setOtpMessage('校验通过 · 6 位安全令牌已确认');
      setLastEvent('验证码校验 → 通过');
    } else {
      setOtpStatus('idle');
      window.requestAnimationFrame(() => {
        setOtpStatus('error');
        setOtpMessage(
          joined.length < 6 ? '请填满 6 位验证码（试试一键填入）' : '验证码不匹配，请尝试 842916',
        );
        setLastEvent('验证码校验 → 触发错误抖动');
      });
    }
  };

  // 4. Animated Tag Chip Input
  const [tags, setTags] = useState<string[]>(['弹簧曲线', '毛玻璃', '60fps']);
  const [tagDraft, setTagDraft] = useState<string>('');
  const [dupTag, setDupTag] = useState<string | null>(null);
  const tagInputRef = useRef<HTMLInputElement>(null);
  const dupTimerRef = useRef<number | null>(null);

  const addTag = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (tags.includes(clean)) {
      setDupTag(clean);
      setLastEvent(`标签已存在 → ${clean}`);
      if (dupTimerRef.current !== null) window.clearTimeout(dupTimerRef.current);
      dupTimerRef.current = window.setTimeout(() => setDupTag(null), 360);
      return;
    }
    setTags((prev) => [...prev, clean]);
    setTagDraft('');
    setLastEvent(`新增胶囊标签 → ${clean}`);
  };

  const removeTag = (target: string) => {
    setTags((prev) => prev.filter((item) => item !== target));
    setLastEvent(`移除胶囊标签 → ${target}`);
  };

  const handleTagKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(tagDraft);
    } else if (e.key === 'Backspace' && tagDraft === '' && tags.length > 0) {
      removeTag(tags[tags.length - 1]);
    }
  };

  // 5. Rolling Digit Stepper (00 - 99) with hold-to-repeat
  const [stepVal, setStepVal] = useState<number>(24);
  const repeatTimeoutRef = useRef<number | null>(null);
  const repeatIntervalRef = useRef<number | null>(null);

  const stopStepperRepeat = () => {
    if (repeatTimeoutRef.current !== null) {
      window.clearTimeout(repeatTimeoutRef.current);
      repeatTimeoutRef.current = null;
    }
    if (repeatIntervalRef.current !== null) {
      window.clearInterval(repeatIntervalRef.current);
      repeatIntervalRef.current = null;
    }
  };

  const nudgeStepper = (delta: number) => {
    setStepVal((prev) => {
      const next = Math.max(0, Math.min(99, prev + delta));
      if (next !== prev) setLastEvent(`滚轮计数 → ${String(next).padStart(2, '0')}`);
      return next;
    });
  };

  const startStepperRepeat = (delta: number) => {
    stopStepperRepeat();
    nudgeStepper(delta);
    repeatTimeoutRef.current = window.setTimeout(() => {
      repeatIntervalRef.current = window.setInterval(() => {
        nudgeStepper(delta);
      }, 85);
    }, 320);
  };

  const tensDigit = Math.floor(stepVal / 10);
  const onesDigit = stepVal % 10;

  // 6. Hold-to-Confirm & Undo Pill
  const [holdPhase, setHoldPhase] = useState<HoldPhase>('ready');
  const [isHolding, setIsHolding] = useState<boolean>(false);
  const [holdHint, setHoldHint] = useState<string>('防止误触：持续按住 0.8s 触发');
  const [undoRemainingMs, setUndoRemainingMs] = useState<number>(UNDO_DURATION_MS);

  const holdTimerRef = useRef<number | null>(null);
  const undoIntervalRef = useRef<number | null>(null);
  const undoEndTimeRef = useRef<number>(0);
  const statusResetTimerRef = useRef<number | null>(null);

  const clearHoldTimers = () => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (undoIntervalRef.current !== null) {
      window.clearInterval(undoIntervalRef.current);
      undoIntervalRef.current = null;
    }
    if (statusResetTimerRef.current !== null) {
      window.clearTimeout(statusResetTimerRef.current);
      statusResetTimerRef.current = null;
    }
  };

  const beginHold = () => {
    if (holdPhase !== 'ready') return;
    setIsHolding(true);
    setHoldHint('保持按住中…松手将立即弹性回退');
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      setIsHolding(false);
      setHoldPhase('undo');
      setUndoRemainingMs(UNDO_DURATION_MS);
      setLastEvent('长按确认已触发 · 5 秒内可撤回');
      undoEndTimeRef.current = Date.now() + UNDO_DURATION_MS;

      undoIntervalRef.current = window.setInterval(() => {
        const left = Math.max(0, undoEndTimeRef.current - Date.now());
        setUndoRemainingMs(left);
        if (left <= 0) {
          if (undoIntervalRef.current !== null) {
            window.clearInterval(undoIntervalRef.current);
            undoIntervalRef.current = null;
          }
          setHoldPhase('committed');
          setHoldHint('重置已永久生效 · 点击下方重新演示');
          setLastEvent('倒计时结束 · 重置已提交');
        }
      }, 60);
    }, HOLD_DURATION_MS);
  };

  const cancelHold = () => {
    if (!isHolding) return;
    setIsHolding(false);
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldHint('松手过早 · 进度条已弹性取消');
  };

  const handleUndo = () => {
    clearHoldTimers();
    setHoldPhase('undone');
    setHoldHint('已安全撤回重置操作，正在恢复按钮…');
    setLastEvent('撤回成功 · 状态已恢复');
    statusResetTimerRef.current = window.setTimeout(() => {
      setHoldPhase('ready');
      setHoldHint('防止误触：持续按住 0.8s 触发');
    }, 1500);
  };

  const resetAllDemos = () => {
    clearOtpTimers();
    stopStepperRepeat();
    clearHoldTimers();
    setLiquidOn(true);
    setNightMode(true);
    setTriMode('auto');
    setSecret('Glass#2026');
    setShowSecret(false);
    setOtp(['8', '4', '2', '', '', '']);
    setOtpStatus('idle');
    setOtpMessage('演示正确码：842916（支持粘贴与方向键）');
    setTags(['弹簧曲线', '毛玻璃', '60fps']);
    setTagDraft('');
    setStepVal(24);
    setHoldPhase('ready');
    setIsHolding(false);
    setHoldHint('防止误触：持续按住 0.8s 触发');
    setLastEvent('全部 6 组控件已恢复初始状态');
  };

  useEffect(() => {
    return () => {
      clearOtpTimers();
      stopStepperRepeat();
      clearHoldTimers();
      if (dupTimerRef.current !== null) window.clearTimeout(dupTimerRef.current);
    };
  }, []);

  const triIndex = TRI_OPTIONS.findIndex((o) => o.id === triMode);
  const undoSeconds = Math.ceil(undoRemainingMs / 1000);
  const ringOffset = RING_CIRCUMFERENCE * (1 - undoRemainingMs / UNDO_DURATION_MS);

  return (
    <section ref={sectionRef} id="toggleinput" className="section-block tgin-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              前端 UI 设计 · SWITCHES, OTP &amp; FORM CRAFT
            </div>
            <h2 className="specimen-title">
              液态弹性开关、验证码与高质感表单{' '}
              <span className="serif-italic">Switches &amp; Inputs</span>
            </h2>
          </div>
          <p className="specimen-desc">
            将微秒级物理触感注入高频表单控件：按压拉伸液态滑块、昼夜星月变形、弹跳验证码分格、滚轮里程表计数器与防误触长按撤回。
          </p>
        </div>

        <div className="tgin-toolbar">
          <div className="tgin-telemetry">
            <span className="tgin-telemetry-dot" />
            <span>触觉遥测</span>
            <span className="tgin-telemetry-val">{lastEvent}</span>
          </div>

          <button type="button" className="tgin-reset-btn" onClick={resetAllDemos}>
            <RotateCcw size={13} />
            重置全部演示
          </button>
        </div>

        <div className="tgin-stage">
          <div className="tgin-grid">
            {/* 01: Liquid Elastic Switches */}
            <article className="tgin-card">
              <header className="tgin-card-head">
                <div>
                  <div className="tgin-card-num">01 / ELASTIC SWITCHES</div>
                  <h3 className="tgin-card-title">液态拉伸弹性开关组</h3>
                  <p className="tgin-card-sub">按压形变滑块、昼夜星月与三态轨道</p>
                </div>
                <span className="tgin-card-tag">3 形态</span>
              </header>

              <div className="tgin-card-body">
                <div className="tgin-switch-stack">
                  {/* A: iOS Liquid Glass Stretch */}
                  <div className="tgin-switch-row">
                    <div>
                      <div className="tgin-switch-label">液态光学拉伸开关</div>
                      <div className="tgin-switch-hint">
                        {liquidOn ? '按住滑块可见横向拉伸' : '已关闭 · 点击回弹'}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={liquidOn}
                      aria-label="液态光学拉伸开关"
                      className="tgin-liquid-toggle"
                      onClick={() => {
                        setLiquidOn((prev) => {
                          const next = !prev;
                          setLastEvent(`液态开关 → ${next ? '开启' : '关闭'}`);
                          return next;
                        });
                      }}
                    >
                      <span className="tgin-liquid-thumb" aria-hidden="true" />
                    </button>
                  </div>

                  {/* B: Day / Night Morph */}
                  <div className="tgin-switch-row">
                    <div>
                      <div className="tgin-switch-label">昼夜无缝变形开关</div>
                      <div className="tgin-switch-hint">
                        {nightMode ? '星月夜幕 · 微星闪烁' : '晴空日照 · 暖阳微云'}
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={nightMode}
                      aria-label="昼夜无缝变形开关"
                      className="tgin-celestial-toggle"
                      onClick={() => {
                        setNightMode((prev) => {
                          const next = !prev;
                          setLastEvent(`昼夜切换 → ${next ? '静谧夜幕' : '晴空日照'}`);
                          return next;
                        });
                      }}
                    >
                      <span className="tgin-celestial-stars" aria-hidden="true">
                        <span className="tgin-star tgin-star-1" />
                        <span className="tgin-star tgin-star-2" />
                        <span className="tgin-star tgin-star-3" />
                      </span>
                      <span className="tgin-celestial-cloud" aria-hidden="true" />
                      <span className="tgin-celestial-orb" aria-hidden="true">
                        <svg
                          className="tgin-sun-rays"
                          viewBox="0 0 24 24"
                          width="24"
                          height="24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                        >
                          <line x1="12" y1="1.5" x2="12" y2="3.5" />
                          <line x1="12" y1="20.5" x2="12" y2="22.5" />
                          <line x1="1.5" y1="12" x2="3.5" y2="12" />
                          <line x1="20.5" y1="12" x2="22.5" y2="12" />
                          <line x1="4.6" y1="4.6" x2="6" y2="6" />
                          <line x1="18" y1="18" x2="19.4" y2="19.4" />
                          <line x1="19.4" y1="4.6" x2="18" y2="6" />
                          <line x1="6" y1="18" x2="4.6" y2="19.4" />
                        </svg>
                        <span className="tgin-sun-core">
                          <span className="tgin-moon-cutout" />
                        </span>
                      </span>
                    </button>
                  </div>

                  {/* C: Tri-state Switch */}
                  <div className="tgin-switch-row">
                    <div>
                      <div className="tgin-switch-label">三态渲染模式</div>
                      <div className="tgin-switch-hint">关闭 / 自动 / 开启</div>
                    </div>
                    <div className="tgin-tri-track" role="radiogroup" aria-label="三态渲染模式">
                      <span
                        className="tgin-tri-thumb"
                        style={{ transform: `translateX(${triIndex * 100}%)` }}
                        aria-hidden="true"
                      />
                      {TRI_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={triMode === opt.id}
                          className="tgin-tri-btn"
                          onClick={() => {
                            setTriMode(opt.id);
                            setLastEvent(`三态开关 → ${opt.label}`);
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <footer className="tgin-card-foot">
                <span>支持触控按压形变与键盘切换</span>
                <span className="mono">{triMode.toUpperCase()}</span>
              </footer>
            </article>

            {/* 02: Optical Focus & Floating Label Input */}
            <article className="tgin-card">
              <header className="tgin-card-head">
                <div>
                  <div className="tgin-card-num">02 / OPTICAL INPUT</div>
                  <h3 className="tgin-card-title">光环聚焦与浮动标签输入框</h3>
                  <p className="tgin-card-sub">流光边框、平滑浮动标签与 4 段强度条</p>
                </div>
                <span className="tgin-card-tag">FOCUS RING</span>
              </header>

              <div className="tgin-card-body">
                <div className="tgin-float-wrap" data-focused={secretFocused}>
                  <div className="tgin-float-inner">
                    <div className="tgin-float-field">
                      <label
                        htmlFor="tgin-secret-input"
                        className="tgin-float-label"
                        data-floated={secretFocused || secret.length > 0}
                      >
                        安全访问密钥 Access Key
                      </label>
                      <input
                        id="tgin-secret-input"
                        type={showSecret ? 'text' : 'password'}
                        className="tgin-float-input"
                        value={secret}
                        onFocus={() => setSecretFocused(true)}
                        onBlur={() => setSecretFocused(false)}
                        onChange={(e) => {
                          setSecret(e.target.value);
                          setLastEvent(`密钥输入 · ${e.target.value.length} 字符`);
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      className="tgin-eye-btn"
                      aria-label={showSecret ? '隐藏密钥' : '显示密钥'}
                      onClick={() => setShowSecret((prev) => !prev)}
                    >
                      {showSecret ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                </div>

                <div className="tgin-strength-bars" aria-label={`密钥强度：${strength.label}`}>
                  {[1, 2, 3, 4].map((seg) => (
                    <div key={seg} className="tgin-strength-seg">
                      <div
                        className="tgin-strength-fill"
                        data-lit={strength.score >= seg}
                        style={{ backgroundColor: strength.color }}
                      />
                    </div>
                  ))}
                </div>

                <div className="tgin-strength-meta">
                  <span style={{ color: strength.score > 0 ? strength.color : undefined }}>
                    {strength.label}
                  </span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="tgin-mini-pill"
                      onClick={() => {
                        setSecret('abc');
                        setLastEvent('测试弱密钥');
                      }}
                    >
                      弱密钥
                    </button>
                    <button
                      type="button"
                      className="tgin-mini-pill"
                      onClick={() => {
                        setSecret('Liquid#2026!Pro');
                        setLastEvent('填入极强密钥');
                      }}
                    >
                      强密钥
                    </button>
                  </div>
                </div>
              </div>

              <footer className="tgin-card-foot">
                <span>聚焦激活流光边环 · 失焦即静</span>
                <span className="mono">{strength.score}/4</span>
              </footer>
            </article>

            {/* 03: Animated 6-Digit OTP Input */}
            <article className="tgin-card">
              <header className="tgin-card-head">
                <div>
                  <div className="tgin-card-num">03 / ANIMATED OTP</div>
                  <h3 className="tgin-card-title">6 位弹跳分格验证码输入</h3>
                  <p className="tgin-card-sub">键盘连打、粘贴分发与成功波浪 / 错误抖动</p>
                </div>
                <span className="tgin-card-tag">6 SLOTS</span>
              </header>

              <div className="tgin-card-body">
                <div className="tgin-otp-row" data-state={otpStatus}>
                  {otp.map((digit, idx) => (
                    <div key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      {idx === 3 && <span className="tgin-otp-sep" aria-hidden="true" />}
                      <input
                        ref={(el) => {
                          otpRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="numeric"
                        maxLength={1}
                        aria-label={`验证码第 ${idx + 1} 位`}
                        className="tgin-otp-slot"
                        data-filled={digit !== ''}
                        data-state={otpStatus}
                        style={
                          otpStatus === 'success'
                            ? { animationDelay: `${idx * 48}ms` }
                            : undefined
                        }
                        value={digit}
                        onChange={(e) => handleOtpChange(idx, e.target.value)}
                        onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                        onPaste={handleOtpPaste}
                      />
                    </div>
                  ))}
                </div>

                <div className="tgin-otp-actions">
                  <button type="button" className="tgin-btn-ghost" onClick={fillDemoOtp}>
                    <Sparkles size={12} />
                    一键填入演示
                  </button>
                  <button type="button" className="tgin-btn-primary" onClick={verifyOtp}>
                    <ShieldCheck size={13} />
                    验证校验
                  </button>
                </div>

                <div className="tgin-otp-status" data-state={otpStatus}>
                  {otpMessage}
                </div>
              </div>

              <footer className="tgin-card-foot">
                <span>支持 Backspace / ← → / 粘贴</span>
                <span className="mono">{otp.filter(Boolean).length}/6</span>
              </footer>
            </article>

            {/* 04: Animated Tag Chip Input */}
            <article className="tgin-card">
              <header className="tgin-card-head">
                <div>
                  <div className="tgin-card-num">04 / TAG CHIPS</div>
                  <h3 className="tgin-card-title">胶囊标签即时输入器</h3>
                  <p className="tgin-card-sub">回车即时铸造磨砂胶囊，退格快捷删减</p>
                </div>
                <span className="tgin-card-tag">{tags.length} 标签</span>
              </header>

              <div className="tgin-card-body">
                <div
                  className="tgin-tag-box"
                  onClick={() => tagInputRef.current?.focus()}
                >
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="tgin-chip"
                      data-dup={dupTag === tag}
                    >
                      <span>{tag}</span>
                      <button
                        type="button"
                        className="tgin-chip-del"
                        aria-label={`移除标签 ${tag}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          removeTag(tag);
                        }}
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  <input
                    ref={tagInputRef}
                    type="text"
                    className="tgin-tag-input"
                    value={tagDraft}
                    placeholder="输入标签按回车…"
                    aria-label="输入新标签"
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={handleTagKeyDown}
                  />
                </div>

                <div className="tgin-presets">
                  {PRESET_TAGS.map((preset) => {
                    const added = tags.includes(preset);
                    return (
                      <button
                        key={preset}
                        type="button"
                        className="tgin-preset-pill"
                        disabled={added}
                        onClick={() => addTag(preset)}
                      >
                        {added ? `✓ ${preset}` : `+ ${preset}`}
                      </button>
                    );
                  })}
                </div>
              </div>

              <footer className="tgin-card-foot">
                <span>重复输入自动抖动提醒</span>
                <span className="mono">ENTER / ⌫</span>
              </footer>
            </article>

            {/* 05: Rolling Digit Stepper */}
            <article className="tgin-card">
              <header className="tgin-card-head">
                <div>
                  <div className="tgin-card-num">05 / ODOMETER STEPPER</div>
                  <h3 className="tgin-card-title">滚轮数字步进计数器</h3>
                  <p className="tgin-card-sub">纵轴机械翻滚数字窗 · 支持长按连发</p>
                </div>
                <span className="tgin-card-tag">00–99</span>
              </header>

              <div className="tgin-card-body">
                <div className="tgin-stepper-wrap">
                  <div className="tgin-stepper-pill">
                    <button
                      type="button"
                      className="tgin-step-btn"
                      aria-label="减少数值"
                      disabled={stepVal <= 0}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        startStepperRepeat(-1);
                      }}
                      onPointerUp={stopStepperRepeat}
                      onPointerLeave={stopStepperRepeat}
                      onPointerCancel={stopStepperRepeat}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          nudgeStepper(-1);
                        }
                      }}
                    >
                      <Minus size={16} />
                    </button>

                    <div className="tgin-odometer" aria-live="polite" aria-label={`当前数值 ${stepVal}`}>
                      <div className="tgin-digit-col">
                        <div
                          className="tgin-digit-reel"
                          style={{ transform: `translateY(-${tensDigit * 10}%)` }}
                        >
                          {DIGITS.map((d) => (
                            <span key={d} className="tgin-digit-cell">
                              {d}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="tgin-digit-col">
                        <div
                          className="tgin-digit-reel"
                          style={{ transform: `translateY(-${onesDigit * 10}%)` }}
                        >
                          {DIGITS.map((d) => (
                            <span key={d} className="tgin-digit-cell">
                              {d}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="tgin-step-btn"
                      aria-label="增加数值"
                      disabled={stepVal >= 99}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        startStepperRepeat(1);
                      }}
                      onPointerUp={stopStepperRepeat}
                      onPointerLeave={stopStepperRepeat}
                      onPointerCancel={stopStepperRepeat}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          nudgeStepper(1);
                        }
                      }}
                    >
                      <Plus size={16} />
                    </button>
                  </div>

                  <div className="tgin-jump-row">
                    {[0, 24, 60, 99].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        className="tgin-mini-pill mono"
                        onClick={() => {
                          setStepVal(preset);
                          setLastEvent(`滚轮跳转 → ${String(preset).padStart(2, '0')}`);
                        }}
                      >
                        {String(preset).padStart(2, '0')}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <footer className="tgin-card-foot">
                <span>按住 +/- 0.3s 启动高速连发</span>
                <span className="mono">{String(stepVal).padStart(2, '0')} FPS</span>
              </footer>
            </article>

            {/* 06: Hold-to-Confirm & Undo Countdown Pill */}
            <article className="tgin-card">
              <header className="tgin-card-head">
                <div>
                  <div className="tgin-card-num">06 / HOLD &amp; UNDO</div>
                  <h3 className="tgin-card-title">长按确认与倒计时撤回胶囊</h3>
                  <p className="tgin-card-sub">慢按蓄力防误触，松手速退，触发可撤回</p>
                </div>
                <span className="tgin-card-tag">0.8S CLIP</span>
              </header>

              <div className="tgin-card-body">
                <div className="tgin-hold-stage">
                  {holdPhase === 'ready' && (
                    <button
                      type="button"
                      className="tgin-hold-btn"
                      data-holding={isHolding}
                      onPointerDown={beginHold}
                      onPointerUp={cancelHold}
                      onPointerLeave={cancelHold}
                      onPointerCancel={cancelHold}
                      onKeyDown={(e) => {
                        if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                          e.preventDefault();
                          beginHold();
                        }
                      }}
                      onKeyUp={(e) => {
                        if (e.key === ' ' || e.key === 'Enter') {
                          cancelHold();
                        }
                      }}
                    >
                      <Trash2 size={14} />
                      <span>按住 0.8s 确认重置</span>
                      <span className="tgin-hold-fill" aria-hidden="true">
                        <Trash2 size={14} />
                        <span>按住 0.8s 确认重置</span>
                      </span>
                    </button>
                  )}

                  {holdPhase === 'undo' && (
                    <div className="tgin-undo-pill" role="status" aria-live="polite">
                      <span>已执行重置操作</span>
                      <button type="button" className="tgin-undo-btn" onClick={handleUndo}>
                        <svg
                          className="tgin-ring-svg"
                          width="18"
                          height="18"
                          viewBox="0 0 18 18"
                          aria-hidden="true"
                        >
                          <circle className="tgin-ring-track" cx="9" cy="9" r={RING_RADIUS} />
                          <circle
                            className="tgin-ring-progress"
                            cx="9"
                            cy="9"
                            r={RING_RADIUS}
                            strokeDasharray={RING_CIRCUMFERENCE}
                            strokeDashoffset={ringOffset}
                          />
                        </svg>
                        <span>撤回 ({undoSeconds}s)</span>
                      </button>
                    </div>
                  )}

                  {holdPhase === 'undone' && (
                    <div className="tgin-undo-pill" role="status">
                      <Check size={14} color="var(--accent-emerald)" />
                      <span style={{ paddingRight: 8 }}>已安全撤回</span>
                    </div>
                  )}

                  {holdPhase === 'committed' && (
                    <button
                      type="button"
                      className="tgin-btn-ghost"
                      onClick={() => {
                        setHoldPhase('ready');
                        setHoldHint('防止误触：持续按住 0.8s 触发');
                        setLastEvent('重置胶囊已恢复就绪');
                      }}
                    >
                      <RotateCcw size={13} />
                      重新演示长按确认
                    </button>
                  )}

                  <div
                    className="tgin-hold-caption"
                    data-tone={holdPhase === 'undone' ? 'emerald' : undefined}
                  >
                    {holdHint}
                  </div>
                </div>
              </div>

              <footer className="tgin-card-foot">
                <span>蓄力 800ms linear · 释放 180ms ease-out</span>
                <span className="mono">{holdPhase.toUpperCase()}</span>
              </footer>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
