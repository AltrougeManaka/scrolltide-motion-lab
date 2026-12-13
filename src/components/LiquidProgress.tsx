import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  Droplets,
  Globe,
  Loader2,
  Package,
  Play,
  Rocket,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import './LiquidProgress.css';

interface Bubble {
  x: number;
  y: number;
  r: number;
  speed: number;
  wobbleAmp: number;
  wobbleFreq: number;
  phase: number;
  alpha: number;
}

type StepStatus = 'idle' | 'active' | 'done' | 'error';
type PipelinePhase = 'idle' | 'running' | 'retrying' | 'done';

interface DeployStepDef {
  id: string;
  label: string;
  meta: string;
  Icon: typeof Package;
}

const DEPLOY_STEPS: readonly DeployStepDef[] = [
  { id: 'bundle', label: '打包资源', meta: 'vite build · 418 kB', Icon: Package },
  { id: 'scan', label: '安全扫描', meta: 'SAST · 依赖签名', Icon: ShieldCheck },
  { id: 'edge', label: '边缘分发', meta: '28 节点同步中', Icon: Globe },
  { id: 'live', label: '上线完成', meta: 'HTTP/3 健康校验', Icon: Rocket },
] as const;

const PRESET_LEVELS = [18, 52, 78, 100] as const;
const SEGMENT_COUNT = 24;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function createBubbles(size: number): Bubble[] {
  const list: Bubble[] = [];
  for (let i = 0; i < 16; i++) {
    list.push({
      x: size * (0.16 + Math.random() * 0.68),
      y: size * (0.35 + Math.random() * 0.65),
      r: 1.6 + Math.random() * 3.2,
      speed: 18 + Math.random() * 28,
      wobbleAmp: 2 + Math.random() * 5,
      wobbleFreq: 1.4 + Math.random() * 2.2,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.22 + Math.random() * 0.42,
    });
  }
  return list;
}

export function LiquidProgress() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Liquid sphere state
  const [targetProgress, setTargetProgress] = useState(64);
  const [displayProgress, setDisplayProgress] = useState(64);
  const [isSimulatingLoad, setIsSimulatingLoad] = useState(false);

  // Deploy state machine state
  const [stepStatuses, setStepStatuses] = useState<StepStatus[]>([
    'done',
    'done',
    'active',
    'idle',
  ]);
  const [pipelinePhase, setPipelinePhase] = useState<PipelinePhase>('running');
  const [pipelineMessage, setPipelineMessage] = useState(
    '正在同步边缘节点缓存 · 预计剩余 1.2s'
  );
  const [elapsedMs, setElapsedMs] = useState(1420);

  // Refs for rAF & timers cleanup
  const inViewRef = useRef(true);
  const reducedMotionRef = useRef(false);
  const targetProgressRef = useRef(64);
  const currentLevelRef = useRef(64);
  const lastRoundedRef = useRef(64);
  const bubblesRef = useRef<Bubble[]>(createBubbles(210));
  const loadRafRef = useRef<number>(0);
  const pipelineTimersRef = useRef<number[]>([]);

  targetProgressRef.current = targetProgress;

  // Track prefers-reduced-motion live
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      reducedMotionRef.current = mq.matches;
    };
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Draw a single frame of the dual-wave liquid sphere
  const drawWaveFrame = useCallback(
    (ctx: CanvasRenderingContext2D, size: number, levelPct: number, timeSec: number, dt: number) => {
      ctx.clearRect(0, 0, size, size);

      const clamped = clamp(levelPct, 0, 100);
      const fillRatio = clamped / 100;
      const waterY = size * (1 - fillRatio);

      // Wave amplitude dampens naturally at empty (0%) and full (100%)
      const envelope = Math.sin(fillRatio * Math.PI);
      const ampBack = 3 + envelope * 7.5;
      const ampFront = 2.5 + envelope * 9.5;

      // Color blend from electric cyan to fresh emerald as completion rises
      const hueShift = fillRatio;
      const backTop = `rgba(${Math.round(14 + hueShift * 6)}, ${Math.round(165 + hueShift * 25)}, ${Math.round(233 - hueShift * 82)}, 0.58)`;
      const backBottom = `rgba(${Math.round(8 + hueShift * 8)}, ${Math.round(78 + hueShift * 42)}, ${Math.round(138 - hueShift * 44)}, 0.85)`;

      const frontTop = `rgba(${Math.round(56 - hueShift * 30)}, ${Math.round(189 + hueShift * 26)}, ${Math.round(248 - hueShift * 96)}, 0.92)`;
      const frontMid = `rgba(${Math.round(14 + hueShift * 6)}, ${Math.round(154 + hueShift * 36)}, ${Math.round(218 - hueShift * 88)}, 0.96)`;
      const frontBottom = `rgba(${Math.round(7 + hueShift * 5)}, ${Math.round(62 + hueShift * 46)}, ${Math.round(112 - hueShift * 36)}, 0.99)`;

      if (clamped > 0.2) {
        // 1. Back counter-moving wave (left -> right)
        ctx.beginPath();
        ctx.moveTo(0, size);
        for (let x = 0; x <= size; x += 2) {
          const nx = (x / size) * Math.PI * 2;
          const y =
            waterY +
            Math.sin(nx * 1.15 - timeSec * 1.75 + 1.2) * ampBack +
            Math.cos(nx * 2.1 - timeSec * 1.1) * (ampBack * 0.25);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(size, size);
        ctx.closePath();

        const backGrad = ctx.createLinearGradient(0, Math.max(0, waterY - 12), 0, size);
        backGrad.addColorStop(0, backTop);
        backGrad.addColorStop(1, backBottom);
        ctx.fillStyle = backGrad;
        ctx.fill();

        // 2. Front wave (right -> left)
        ctx.beginPath();
        ctx.moveTo(0, size);
        const crestPoints: Array<{ x: number; y: number }> = [];
        for (let x = 0; x <= size; x += 2) {
          const nx = (x / size) * Math.PI * 2;
          const y =
            waterY +
            Math.sin(nx * 1.35 + timeSec * 2.35) * ampFront +
            Math.sin(nx * 2.5 + timeSec * 1.65 + 0.8) * (ampFront * 0.22);
          ctx.lineTo(x, y);
          crestPoints.push({ x, y });
        }
        ctx.lineTo(size, size);
        ctx.closePath();

        const frontGrad = ctx.createLinearGradient(0, Math.max(0, waterY - 16), 0, size);
        frontGrad.addColorStop(0, frontTop);
        frontGrad.addColorStop(0.45, frontMid);
        frontGrad.addColorStop(1, frontBottom);
        ctx.fillStyle = frontGrad;
        ctx.fill();

        // Crisp luminous meniscus rim along front wave crest
        if (clamped < 99.5) {
          ctx.beginPath();
          for (let i = 0; i < crestPoints.length; i++) {
            const p = crestPoints[i];
            if (i === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          }
          ctx.strokeStyle = 'rgba(224, 247, 255, 0.56)';
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // 3. Rising micro-bubbles trapped inside the liquid volume
        const bubbles = bubblesRef.current;
        for (let i = 0; i < bubbles.length; i++) {
          const b = bubbles[i];
          if (dt > 0) {
            b.y -= b.speed * dt;
            if (b.y < waterY + 6) {
              b.y = size + Math.random() * 14;
              b.x = size * (0.14 + Math.random() * 0.72);
            }
          }
          if (b.y > waterY + 5 && b.y < size + 4) {
            const bx = b.x + Math.sin(timeSec * b.wobbleFreq + b.phase) * b.wobbleAmp;
            const depthFade = clamp((b.y - waterY) / 36, 0, 1);
            ctx.beginPath();
            ctx.arc(bx, b.y, b.r, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(232, 250, 255, ${(b.alpha * depthFade).toFixed(3)})`;
            ctx.fill();
          }
        }
      }

      // Subtle inner horizontal measurement ticks for SaaS telemetry precision
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 1;
      for (const mark of [0.25, 0.5, 0.75]) {
        const my = size * (1 - mark);
        ctx.beginPath();
        ctx.moveTo(size - 16, my);
        ctx.lineTo(size - 7, my);
        ctx.stroke();
      }
      ctx.restore();
    },
    []
  );

  // Main HiDPI Canvas rAF loop + IntersectionObserver viewport gating
  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    if (!section || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = 210;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const io = new IntersectionObserver(
      (entries) => {
        inViewRef.current = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    io.observe(section);

    let rafId = 0;
    let lastTs = performance.now();
    let elapsedSec = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (inViewRef.current) {
        const reduced = reducedMotionRef.current;
        const target = targetProgressRef.current;

        if (reduced) {
          currentLevelRef.current = target;
        } else {
          // Smooth physical approach toward target level
          const diff = target - currentLevelRef.current;
          currentLevelRef.current += diff * Math.min(1, dt * 8.5);
          if (Math.abs(diff) < 0.08) {
            currentLevelRef.current = target;
          }
          elapsedSec += dt;
        }

        const rounded = Math.round(currentLevelRef.current);
        if (rounded !== lastRoundedRef.current) {
          lastRoundedRef.current = rounded;
          setDisplayProgress(rounded);
        }

        drawWaveFrame(ctx, size, currentLevelRef.current, elapsedSec, reduced ? 0 : dt);
      }

      rafId = window.requestAnimationFrame(frame);
    };

    drawWaveFrame(ctx, size, currentLevelRef.current, 0, 0);
    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      io.disconnect();
    };
  }, [drawWaveFrame]);

  // Cancel full-load simulation cleanly
  const stopLoadSimulation = useCallback(() => {
    if (loadRafRef.current) {
      window.cancelAnimationFrame(loadRafRef.current);
      loadRafRef.current = 0;
    }
    setIsSimulatingLoad(false);
  }, []);

  // Simulate realistic 0 -> 100% upload/loading curve
  const handleSimulateFullLoad = useCallback(() => {
    stopLoadSimulation();

    if (reducedMotionRef.current) {
      setTargetProgress(100);
      setDisplayProgress(100);
      return;
    }

    setIsSimulatingLoad(true);
    setTargetProgress(0);
    currentLevelRef.current = 0;
    lastRoundedRef.current = 0;
    setDisplayProgress(0);

    const startTime = performance.now();
    const durationMs = 2900;

    const step = (now: number) => {
      const t = clamp((now - startTime) / durationMs, 0, 1);
      // Organic staged curve: brisk ramp -> brief verification breath -> crisp finish
      const eased =
        t < 0.65
          ? (t / 0.65) * 0.72
          : t < 0.8
            ? 0.72 + ((t - 0.65) / 0.15) * 0.08
            : 0.8 + Math.pow((t - 0.8) / 0.2, 0.78) * 0.2;

      const pct = Math.round(clamp(eased * 100, 0, 100));
      setTargetProgress(pct);

      if (t < 1) {
        loadRafRef.current = window.requestAnimationFrame(step);
      } else {
        loadRafRef.current = 0;
        setIsSimulatingLoad(false);
      }
    };

    loadRafRef.current = window.requestAnimationFrame(step);
  }, [stopLoadSimulation]);

  // Cleanup load simulation on unmount
  useEffect(() => {
    return () => {
      if (loadRafRef.current) {
        window.cancelAnimationFrame(loadRafRef.current);
      }
    };
  }, []);

  // Deploy state machine helpers
  const clearPipelineTimers = useCallback(() => {
    for (const id of pipelineTimersRef.current) {
      window.clearTimeout(id);
    }
    pipelineTimersRef.current = [];
  }, []);

  const schedulePipeline = useCallback((fn: () => void, delayMs: number) => {
    const id = window.setTimeout(fn, delayMs);
    pipelineTimersRef.current.push(id);
  }, []);

  const runDeploySequence = useCallback(
    (withErrorRetry: boolean) => {
      clearPipelineTimers();

      if (reducedMotionRef.current) {
        setStepStatuses(['done', 'done', 'done', 'done']);
        setPipelinePhase('done');
        setElapsedMs(withErrorRetry ? 3420 : 2180);
        setPipelineMessage(
          withErrorRetry
            ? '节点 HKG-04 重试校验通过 · 全部 4 个阶段已完成'
            : '构建产物已全量发布至边缘网络 · 状态健康'
        );
        return;
      }

      setPipelinePhase('running');
      setElapsedMs(320);
      setStepStatuses(['active', 'idle', 'idle', 'idle']);
      setPipelineMessage('阶段 1/4 · 正在执行 Tree-Shaking 与资源分块打包...');

      schedulePipeline(() => {
        setElapsedMs(940);
        setStepStatuses(['done', 'active', 'idle', 'idle']);
        setPipelineMessage('阶段 2/4 · 正在进行依赖签名与安全静态扫描...');
      }, 680);

      schedulePipeline(() => {
        setElapsedMs(1580);
        setStepStatuses(['done', 'done', 'active', 'idle']);
        setPipelineMessage('阶段 3/4 · 正在向全球 28 个边缘节点推送增量快照...');
      }, 1360);

      if (withErrorRetry) {
        schedulePipeline(() => {
          setPipelinePhase('retrying');
          setElapsedMs(2040);
          setStepStatuses(['done', 'done', 'error', 'idle']);
          setPipelineMessage('边缘节点 HKG-04 握手超时 · 触发指数退避重试 (1/1)...');
        }, 1980);

        schedulePipeline(() => {
          setPipelinePhase('running');
          setElapsedMs(2820);
          setStepStatuses(['done', 'done', 'active', 'idle']);
          setPipelineMessage('已切换至备用链路 SIN-02 · 边缘校验恢复同步...');
        }, 3020);

        schedulePipeline(() => {
          setElapsedMs(3460);
          setStepStatuses(['done', 'done', 'done', 'active']);
          setPipelineMessage('阶段 4/4 · 正在执行 HTTP/3 探活与零停机流量切换...');
        }, 3720);

        schedulePipeline(() => {
          setPipelinePhase('done');
          setElapsedMs(3890);
          setStepStatuses(['done', 'done', 'done', 'done']);
          setPipelineMessage('容错重试成功 · 生产版本 v4.2.8 已全量上线！');
        }, 4340);
      } else {
        schedulePipeline(() => {
          setElapsedMs(2180);
          setStepStatuses(['done', 'done', 'done', 'active']);
          setPipelineMessage('阶段 4/4 · 正在执行 HTTP/3 探活与零停机流量切换...');
        }, 2060);

        schedulePipeline(() => {
          setPipelinePhase('done');
          setElapsedMs(2640);
          setStepStatuses(['done', 'done', 'done', 'done']);
          setPipelineMessage('全部 4 步发布完成 · 生产版本 v4.2.8 运行健康');
        }, 2720);
      }
    },
    [clearPipelineTimers, schedulePipeline]
  );

  // Auto-finish initial demo pipeline gracefully once mounted
  useEffect(() => {
    if (reducedMotionRef.current) {
      setStepStatuses(['done', 'done', 'done', 'done']);
      setPipelinePhase('done');
      setElapsedMs(2640);
      setPipelineMessage('全部 4 步发布完成 · 生产版本 v4.2.8 运行健康');
      return;
    }
    schedulePipeline(() => {
      setStepStatuses(['done', 'done', 'done', 'active']);
      setElapsedMs(2180);
      setPipelineMessage('阶段 4/4 · 正在执行 HTTP/3 探活与零停机流量切换...');
    }, 900);
    schedulePipeline(() => {
      setStepStatuses(['done', 'done', 'done', 'done']);
      setPipelinePhase('done');
      setElapsedMs(2640);
      setPipelineMessage('全部 4 步发布完成 · 生产版本 v4.2.8 运行健康');
    }, 1650);

    return clearPipelineTimers;
  }, [clearPipelineTimers, schedulePipeline]);

  // Compute connecting progress line ratio across the 4 steps (3 intervals)
  const doneCount = stepStatuses.filter((s) => s === 'done').length;
  const activeOrErrorIdx = stepStatuses.findIndex((s) => s === 'active' || s === 'error');
  const trackRatio =
    doneCount >= 4
      ? 1
      : activeOrErrorIdx >= 0
        ? clamp((activeOrErrorIdx + 0.15) / (DEPLOY_STEPS.length - 1), 0, 1)
        : clamp(doneCount / (DEPLOY_STEPS.length - 1), 0, 1);

  // Derived segmented energy telemetry reacting smoothly to displayProgress
  const p = displayProgress / 100;
  const telemetryChannels = [
    {
      id: 'throughput',
      label: '传输吞吐 · STREAM THROUGHPUT',
      ratio: clamp(p * 0.94 + (p > 0.02 ? 0.06 : 0), 0, 1),
      reading: `${(p * 640).toFixed(0)} MB/s`,
      baseTone: 'cyan' as const,
    },
    {
      id: 'compute',
      label: '校验算力 · WORKER COMPUTE',
      ratio: clamp(p < 0.85 ? p * 1.08 : 0.92 - (p - 0.85) * 1.4, 0, 1),
      reading: `${Math.round(clamp(p < 0.85 ? p * 100 : 92 - (p - 0.85) * 120, 0, 99))}% CPU`,
      baseTone: 'emerald' as const,
    },
    {
      id: 'cache',
      label: '边缘热缓存 · EDGE CACHE FILL',
      ratio: clamp(Math.pow(p, 0.85), 0, 1),
      reading: `${Math.round(Math.pow(p, 0.85) * 28)} / 28 节点`,
      baseTone: 'amber' as const,
    },
  ];

  const sphereStateLabel =
    displayProgress === 0
      ? 'STANDBY'
      : displayProgress >= 100
        ? 'COMPLETE'
        : isSimulatingLoad
          ? 'UPLOADING'
          : 'STREAMING';

  const haloBackground =
    displayProgress >= 96
      ? 'radial-gradient(circle, rgba(16, 185, 129, 0.65), transparent 70%)'
      : 'radial-gradient(circle, rgba(56, 189, 248, 0.6), transparent 70%)';

  return (
    <section ref={sectionRef} id="liquidui" className="liquidui-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 37 / 实用仪表盘与状态机微交互 · LIQUID PROGRESS UI
            </div>
            <h2 className="specimen-title">
              液态进度球与上传状态机 <span className="serif-italic">Liquid Meters</span>
            </h2>
          </div>
          <p className="specimen-desc">
            面向真实 SaaS 控制台的高质感进度与状态反馈体系：HiDPI 双层相向正弦波液态玻璃球、带错误自愈重试的 4 步发布管线，以及随负载联动的呼吸能耗段条。
          </p>
        </div>

        <div className="liquidui-bento">
          {/* Left Column: Dual-Wave Liquid Glass Sphere */}
          <article className="liquidui-card">
            <div className="liquidui-card-head">
              <div>
                <div className="liquidui-tag">实用组件 01 · DUAL-WAVE LIQUID SPHERE</div>
                <h3 className="liquidui-card-title">双层正弦波液态玻璃进度球</h3>
                <p className="liquidui-card-sub">
                  相向双频正弦波峰 + 液下微气泡上浮 + 边缘满溢阻尼衰减
                </p>
              </div>
              <span
                className={`liquidui-status-badge ${displayProgress >= 100 ? 'is-done' : ''}`}
              >
                <span className="liquidui-status-dot" />
                {sphereStateLabel}
              </span>
            </div>

            <div className="liquidui-sphere-stage">
              <div
                className="liquidui-sphere-halo"
                style={{ background: haloBackground }}
                aria-hidden="true"
              />
              <div className="liquidui-sphere-shell">
                <div className="liquidui-sphere-inner">
                  <canvas
                    ref={canvasRef}
                    className="liquidui-canvas"
                    aria-label={`液态波浪进度球当前进度 ${displayProgress}%`}
                  />
                  <div className="liquidui-glass-specular" aria-hidden="true" />
                  <div className="liquidui-readout">
                    <div className="liquidui-percent-row">
                      <span className="liquidui-percent-value">{displayProgress}</span>
                      <span className="liquidui-percent-unit">%</span>
                    </div>
                    <span className="liquidui-readout-sub">
                      {displayProgress >= 100 ? 'SYNC COMPLETE' : 'ASSET STREAM'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="liquidui-controls">
              <div>
                <div className="liquidui-slider-head">
                  <label htmlFor="liquidui-progress-slider" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Droplets size={13} color="var(--accent-cyan)" />
                    进度值
                  </label>
                  <span className="liquidui-slider-val">{targetProgress}%</span>
                </div>
                <input
                  id="liquidui-progress-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={targetProgress}
                  className="liquidui-slider"
                  style={{ '--fill-pct': `${targetProgress}%` } as CSSProperties}
                  onChange={(e) => {
                    stopLoadSimulation();
                    setTargetProgress(Number(e.target.value));
                  }}
                />
              </div>

              <div className="liquidui-btn-row">
                <button
                  type="button"
                  className="liquidui-primary-btn"
                  onClick={handleSimulateFullLoad}
                >
                  <Play size={13} />
                  {isSimulatingLoad ? '重新模拟 0→100%' : '模拟完整加载 0→100%'}
                </button>

                <div className="liquidui-presets" aria-label="快捷进度档位">
                  {PRESET_LEVELS.map((lv) => (
                    <button
                      key={lv}
                      type="button"
                      className={`liquidui-chip ${targetProgress === lv ? 'active' : ''}`}
                      onClick={() => {
                        stopLoadSimulation();
                        setTargetProgress(lv);
                      }}
                    >
                      {lv}%
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </article>

          {/* Right Column: 4-Step Deploy State Machine + Segmented Live Bars */}
          <div className="liquidui-right-stack">
            {/* Module 2: 4-Step Deploy State Machine */}
            <article className="liquidui-card">
              <div className="liquidui-card-head">
                <div>
                  <div className="liquidui-tag">实用组件 02 · DEPLOY STATE MACHINE</div>
                  <h3 className="liquidui-card-title">丝滑 4 步发布状态机</h3>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className="liquidui-ghost-btn"
                    onClick={() => runDeploySequence(false)}
                  >
                    <RotateCcw size={12} />
                    重播发布流程
                  </button>
                  <button
                    type="button"
                    className="liquidui-ghost-btn is-danger"
                    onClick={() => runDeploySequence(true)}
                  >
                    <AlertTriangle size={12} />
                    模拟报错重试
                  </button>
                </div>
              </div>

              <div className="liquidui-pipeline-box">
                <div className="liquidui-stepper" role="list" aria-label="发布流水线步骤">
                  <div className="liquidui-track-rail" aria-hidden="true">
                    <div
                      className={`liquidui-track-fill ${pipelinePhase === 'retrying' ? 'is-error' : ''}`}
                      style={{ transform: `scaleX(${trackRatio.toFixed(3)})` }}
                    />
                  </div>

                  {DEPLOY_STEPS.map((step, idx) => {
                    const status = stepStatuses[idx];
                    const StepIcon = step.Icon;
                    return (
                      <div
                        key={step.id}
                        role="listitem"
                        className={`liquidui-step is-${status}`}
                      >
                        <div className="liquidui-step-node">
                          {status === 'done' ? (
                            <Check size={19} strokeWidth={2.6} />
                          ) : status === 'active' ? (
                            <Loader2 size={19} className="liquidui-spin" />
                          ) : status === 'error' ? (
                            <AlertTriangle size={18} />
                          ) : (
                            <StepIcon size={17} />
                          )}
                        </div>
                        <div className="liquidui-step-label">{step.label}</div>
                        <div className="liquidui-step-meta">{step.meta}</div>
                      </div>
                    );
                  })}
                </div>

                <div
                  className={`liquidui-deploy-banner ${
                    pipelinePhase === 'retrying'
                      ? 'is-error'
                      : pipelinePhase === 'done'
                        ? 'is-done'
                        : ''
                  }`}
                  aria-live="polite"
                >
                  <span className="liquidui-deploy-banner-msg">
                    {pipelinePhase === 'retrying' ? (
                      <AlertTriangle size={13} />
                    ) : pipelinePhase === 'done' ? (
                      <Check size={13} />
                    ) : (
                      <Loader2 size={13} className="liquidui-spin" />
                    )}
                    {pipelineMessage}
                  </span>
                  <span>{(elapsedMs / 1000).toFixed(2)}s</span>
                </div>
              </div>
            </article>

            {/* Module 3: Segmented Live Bars */}
            <article className="liquidui-card">
              <div className="liquidui-card-head">
                <div>
                  <div className="liquidui-tag">实用组件 03 · SEGMENTED LIVE BARS</div>
                  <h3 className="liquidui-card-title">动态呼吸能耗条</h3>
                  <p className="liquidui-card-sub">
                    拖动左侧「进度值」滑块或触发完整加载，观察多通道段式指示条与前沿呼吸脉冲联动
                  </p>
                </div>
                <span className="liquidui-status-badge">
                  <Activity size={12} color="var(--accent-emerald)" />
                  LIVE TELEMETRY
                </span>
              </div>

              <div className="liquidui-bars-list">
                {telemetryChannels.map((ch) => {
                  const litCount = Math.round(ch.ratio * SEGMENT_COUNT);
                  return (
                    <div key={ch.id} className="liquidui-bar-row">
                      <div className="liquidui-bar-meta">
                        <span className="liquidui-bar-name">{ch.label}</span>
                        <span className="liquidui-bar-val">{ch.reading}</span>
                      </div>
                      <div
                        className="liquidui-segments"
                        role="meter"
                        aria-label={ch.label}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(ch.ratio * 100)}
                      >
                        {Array.from({ length: SEGMENT_COUNT }, (_, i) => {
                          const isLit = i < litCount;
                          const isFrontier = isLit && i >= litCount - 2 && litCount > 0 && litCount < SEGMENT_COUNT;
                          const tone =
                            i >= 20
                              ? 'tone-vermilion'
                              : i >= 15
                                ? 'tone-amber'
                                : ch.baseTone === 'amber'
                                  ? i >= 10
                                    ? 'tone-emerald'
                                    : 'tone-cyan'
                                  : `tone-${ch.baseTone}`;

                          return (
                            <span
                              key={i}
                              className={[
                                'liquidui-seg',
                                isLit ? 'is-lit' : '',
                                isLit ? tone : '',
                                isFrontier ? 'is-frontier' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                            />
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </article>
          </div>
        </div>
      </div>
    </section>
  );
}
