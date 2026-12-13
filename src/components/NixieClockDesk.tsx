import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Clock,
  Cpu,
  Flame,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import './NixieClockDesk.css';

type NixieMode = 'clock' | 'stopwatch' | 'timer' | 'worldline';

// Physical IN-14 cathode stacking order (back-to-front visual depth illusion)
const CATHODE_STACK = ['3', '8', '9', '4', '0', '5', '7', '2', '6', '1'];

const FAMOUS_WORLDLINES: { digits: string[]; field: string }[] = [
  { digits: ['1', '0', '4', '8', '5', '9'], field: '相位变动率 · α' },
  { digits: ['0', '5', '7', '1', '0', '2'], field: 'α 吸引子视野' },
  { digits: ['1', '1', '3', '0', '4', '2'], field: 'β 吸引子视野' },
  { digits: ['0', '3', '3', '7', '1', '8'], field: 'α 吸引子视野' },
  { digits: ['0', '4', '0', '9', '4', '2'], field: 'α 吸引子视野' },
];

const TIMER_PRESETS = [
  { label: '01:00', seconds: 60 },
  { label: '03:00', seconds: 180 },
  { label: '05:00', seconds: 300 },
  { label: '10:00', seconds: 600 },
];

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function formatClockDigits(d: Date): string[] {
  const s = `${pad2(d.getHours())}${pad2(d.getMinutes())}${pad2(d.getSeconds())}`;
  return s.split('');
}

function formatStopwatchDigits(ms: number): string[] {
  const totalCs = Math.floor(ms / 10);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60) % 100;
  return `${pad2(min)}${pad2(sec)}${pad2(cs)}`.split('');
}

function formatTimerDigits(ms: number): string[] {
  const clamped = Math.max(0, ms);
  const totalSec = Math.ceil(clamped / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const min = Math.floor((totalSec % 3600) / 60);
  const sec = totalSec % 60;
  if (hrs > 0) {
    return `${pad2(hrs)}${pad2(min)}${pad2(sec)}`.split('');
  }
  const cs = Math.floor((clamped % 1000) / 10);
  return `${pad2(min)}${pad2(sec)}${pad2(cs)}`.split('');
}

export function NixieClockDesk() {
  const sectionRef = useRef<HTMLElement>(null);

  const [mode, setMode] = useState<NixieMode>('clock');
  const [digits, setDigits] = useState<string[]>(() => formatClockDigits(new Date()));
  const [colonLit, setColonLit] = useState<boolean>(true);
  const [brightness, setBrightness] = useState<number>(96);
  const [relaySound, setRelaySound] = useState<boolean>(false);
  const [isSweeping, setIsSweeping] = useState<boolean>(false);

  // Stopwatch state
  const [swRunning, setSwRunning] = useState<boolean>(false);
  const [swElapsedMs, setSwElapsedMs] = useState<number>(0);
  const [swLap, setSwLap] = useState<string | null>(null);

  // Timer state
  const [timerRunning, setTimerRunning] = useState<boolean>(false);
  const [timerRemainMs, setTimerRemainMs] = useState<number>(180_000);
  const [timerPresetSec, setTimerPresetSec] = useState<number>(180);
  const [timerDone, setTimerDone] = useState<boolean>(false);

  // Worldline Meter state
  const [worldlineDigits, setWorldlineDigits] = useState<string[]>(
    () => [...FAMOUS_WORLDLINES[0].digits]
  );
  const [worldlineField, setWorldlineField] = useState<string>(
    FAMOUS_WORLDLINES[0].field
  );
  const [isDiverging, setIsDiverging] = useState<boolean>(false);

  // Clock date banner
  const [dateLabel, setDateLabel] = useState<string>(() => {
    const now = new Date();
    return `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}`;
  });

  // Web Audio lazy ref for optional subtle mechanical relay click (default OFF)
  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseBufRef = useRef<AudioBuffer | null>(null);

  const inViewRef = useRef<boolean>(true);
  const modeRef = useRef<NixieMode>(mode);
  const relayRef = useRef<boolean>(relaySound);
  const swRunningRef = useRef<boolean>(swRunning);
  const swElapsedRef = useRef<number>(swElapsedMs);
  const timerRunningRef = useRef<boolean>(timerRunning);
  const timerRemainRef = useRef<number>(timerRemainMs);
  const worldlineDigitsRef = useRef<string[]>(worldlineDigits);

  // Anti-poisoning sweep & worldline divergence animation refs
  const sweepRef = useRef<{
    active: boolean;
    startTs: number;
    durationMs: number;
    lastTickStep: number;
  }>({ active: false, startTs: 0, durationMs: 2200, lastTickStep: -1 });

  const divergeRef = useRef<{
    active: boolean;
    startTs: number;
    targetDigits: string[];
    targetField: string;
    lastTickStep: number;
  }>({
    active: false,
    startTs: 0,
    targetDigits: [...FAMOUS_WORLDLINES[0].digits],
    targetField: FAMOUS_WORLDLINES[0].field,
    lastTickStep: -1,
  });

  modeRef.current = mode;
  relayRef.current = relaySound;
  swRunningRef.current = swRunning;
  swElapsedRef.current = swElapsedMs;
  timerRunningRef.current = timerRunning;
  timerRemainRef.current = timerRemainMs;
  worldlineDigitsRef.current = worldlineDigits;

  const playRelayClick = useCallback((accent = false) => {
    if (!relayRef.current) return;
    if (!audioCtxRef.current) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const len = Math.floor(ctx.sampleRate * 0.018);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        const env = Math.exp(-i / (len * 0.24));
        ch[i] = (Math.random() * 2 - 1) * env;
      }
      audioCtxRef.current = ctx;
      noiseBufRef.current = buf;
    }

    const ctx = audioCtxRef.current;
    const buf = noiseBufRef.current;
    if (!ctx || !buf) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    // Mechanical reed-relay transient snap
    const src = ctx.createBufferSource();
    src.buffer = buf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(accent ? 2600 : 1850, now);
    filter.Q.setValueAtTime(2.8, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(accent ? 0.14 : 0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.022);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + 0.025);
  }, []);

  // Cleanup AudioContext on unmount
  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  // Main IntersectionObserver + rAF Engine (Clock, Stopwatch, Timer, Anti-Poisoning Sweep, Divergence)
  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;

    const io = new IntersectionObserver(
      ([entry]) => {
        inViewRef.current = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    io.observe(section);

    let rafId = 0;
    let lastTs = performance.now();
    let lastSec = new Date().getSeconds();
    let lastDigitsKey = '';
    let lastColon = true;

    const tick = (ts: number) => {
      rafId = window.requestAnimationFrame(tick);
      if (!inViewRef.current) {
        lastTs = ts;
        return;
      }

      const dtMs = Math.min(80, Math.max(0, ts - lastTs));
      lastTs = ts;

      // Advance stopwatch / timer state even during cathode sweep
      if (swRunningRef.current) {
        swElapsedRef.current += dtMs;
      }
      if (timerRunningRef.current && timerRemainRef.current > 0) {
        timerRemainRef.current = Math.max(0, timerRemainRef.current - dtMs);
        if (timerRemainRef.current <= 0) {
          timerRunningRef.current = false;
          setTimerRunning(false);
          setTimerRemainMs(0);
          setTimerDone(true);
          playRelayClick(true);
        }
      }

      // Compute natural underlying 6 digits for current mode
      const now = new Date();
      const curSec = now.getSeconds();
      let baseDigits: string[];
      let nextColon = true;

      if (modeRef.current === 'clock') {
        baseDigits = formatClockDigits(now);
        nextColon = now.getMilliseconds() < 550;
        if (curSec !== lastSec) {
          lastSec = curSec;
          playRelayClick(false);
          setDateLabel(
            `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())}`
          );
        }
      } else if (modeRef.current === 'stopwatch') {
        baseDigits = formatStopwatchDigits(swElapsedRef.current);
        nextColon = !swRunningRef.current || Math.floor(swElapsedRef.current / 500) % 2 === 0;
      } else if (modeRef.current === 'timer') {
        baseDigits = formatTimerDigits(timerRemainRef.current);
        nextColon =
          timerRemainRef.current === 0
            ? Math.floor(ts / 320) % 2 === 0
            : !timerRunningRef.current || Math.floor(timerRemainRef.current / 500) % 2 === 0;
      } else {
        baseDigits = worldlineDigitsRef.current;
        nextColon = false;
      }

      let displayDigits = baseDigits;

      // Override with Worldline Divergence Cascade animation if active
      if (divergeRef.current.active) {
        const elapsed = ts - divergeRef.current.startTs;
        const step = Math.floor(elapsed / 42);
        if (step !== divergeRef.current.lastTickStep) {
          divergeRef.current.lastTickStep = step;
          if (step % 2 === 0) playRelayClick(false);
        }

        const out: string[] = [];
        let allLocked = true;
        for (let i = 0; i < 6; i++) {
          const lockTime = 620 + i * 210;
          if (elapsed < lockTime) {
            allLocked = false;
            out.push(String((step + i * 3) % 10));
          } else {
            out.push(divergeRef.current.targetDigits[i]);
          }
        }
        displayDigits = out;

        if (allLocked) {
          divergeRef.current.active = false;
          setIsDiverging(false);
          setWorldlineDigits([...divergeRef.current.targetDigits]);
          setWorldlineField(divergeRef.current.targetField);
          playRelayClick(true);
        }
      }

      // Override with Cathode Anti-Poisoning Slot-Machine Cycle if active
      if (sweepRef.current.active) {
        const elapsed = ts - sweepRef.current.startTs;
        const step = Math.floor(elapsed / 52);
        if (step !== sweepRef.current.lastTickStep) {
          sweepRef.current.lastTickStep = step;
          if (step % 2 === 0) playRelayClick(false);
        }

        const out: string[] = [];
        let doneAll = true;
        for (let i = 0; i < 6; i++) {
          const tubeEnd = 1350 + i * 165;
          if (elapsed < tubeEnd) {
            doneAll = false;
            // Cycle cleanly through all 10 cathodes 0..9
            out.push(String((step + i * 2) % 10));
          } else {
            out.push(displayDigits[i]);
          }
        }
        displayDigits = out;

        if (doneAll) {
          sweepRef.current.active = false;
          setIsSweeping(false);
          playRelayClick(true);
        }
      }

      const key = displayDigits.join('');
      if (key !== lastDigitsKey) {
        lastDigitsKey = key;
        setDigits(displayDigits);
      }
      if (nextColon !== lastColon) {
        lastColon = nextColon;
        setColonLit(nextColon);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      io.disconnect();
    };
  }, [playRelayClick]);

  const triggerAntiPoisonSweep = () => {
    sweepRef.current = {
      active: true,
      startTs: performance.now(),
      durationMs: 2300,
      lastTickStep: -1,
    };
    setIsSweeping(true);
    playRelayClick(true);
  };

  const triggerWorldlineJump = () => {
    // 55% chance to land on an iconic worldline, 45% fresh random 0.xxxxxx / 1.xxxxxx
    let targetDigits: string[];
    let targetField: string;

    if (Math.random() < 0.55) {
      const pick =
        FAMOUS_WORLDLINES[Math.floor(Math.random() * FAMOUS_WORLDLINES.length)];
      targetDigits = [...pick.digits];
      targetField = pick.field;
    } else {
      const lead = Math.random() < 0.65 ? '0' : '1';
      targetDigits = [
        lead,
        ...Array.from({ length: 5 }, () => String(Math.floor(Math.random() * 10))),
      ];
      targetField = lead === '0' ? 'α 吸引子分支' : 'β 吸引子分支';
    }

    divergeRef.current = {
      active: true,
      startTs: performance.now(),
      targetDigits,
      targetField,
      lastTickStep: -1,
    };
    setIsDiverging(true);
    playRelayClick(true);
  };

  const handleModeChange = (nextMode: NixieMode) => {
    setMode(nextMode);
    playRelayClick(true);
    if (nextMode === 'worldline') {
      triggerWorldlineJump();
    }
  };

  const toggleRelaySound = () => {
    const next = !relaySound;
    setRelaySound(next);
    relayRef.current = next;
    if (next) {
      playRelayClick(true);
    }
  };

  const selectTimerPreset = (seconds: number) => {
    setTimerRunning(false);
    timerRunningRef.current = false;
    setTimerDone(false);
    setTimerPresetSec(seconds);
    setTimerRemainMs(seconds * 1000);
    timerRemainRef.current = seconds * 1000;
    playRelayClick(true);
  };

  const isWorldline = mode === 'worldline';
  const glowFactor = brightness / 100;

  return (
    <section
      ref={sectionRef}
      id="nixieclock"
      className="section-block nixie-section"
    >
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">
              标本 76 / 76 · 音频与硬件 · NIXIE TUBE HARDWARE
            </div>
            <h2 className="specimen-title">
              复古辉光管时钟与电子仪表台{' '}
              <span className="serif-italic">Nixie Tube Clock</span>
            </h2>
          </div>
          <p className="specimen-desc">
            苏联 IN-14 玻壳辉光管桌面仪器：六支独立玻璃真空管叠加六角金属阳极网、多层未点亮阴极灯丝剪影与炽热暖橙氖气等离子体辉光，内置实时时钟、秒表、倒计时与世界线变动率演算。
          </p>
        </div>

        <div
          className="nixie-stage"
          style={
            {
              '--nixie-glow': glowFactor.toFixed(2),
            } as React.CSSProperties
          }
        >
          {/* Top Instrument Status Bar */}
          <div className="nixie-topbar">
            <div className="nixie-mode-pills">
              {(
                [
                  { id: 'clock', label: '实时时钟', sub: 'CLOCK' },
                  { id: 'stopwatch', label: '高精度秒表', sub: 'STOPWATCH' },
                  { id: 'timer', label: '倒计时器', sub: 'TIMER' },
                  { id: 'worldline', label: '随机数演算', sub: 'WORLDLINE' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`nixie-mode-btn tactile-btn ${mode === m.id ? 'active' : ''}`}
                  onClick={() => handleModeChange(m.id)}
                >
                  <span>{m.label}</span>
                  <span className="nixie-mode-sub mono">{m.sub}</span>
                </button>
              ))}
            </div>

            <div className="nixie-telemetry mono">
              <span className="nixie-chip">
                <Flame size={12} /> HV 170V DC
              </span>
              <span className="nixie-chip">
                <Cpu size={12} />{' '}
                {isSweeping
                  ? '阴极防中毒轮扫中...'
                  : isWorldline
                    ? worldlineField
                    : mode === 'clock'
                      ? `本地时间 · ${dateLabel}`
                      : mode === 'stopwatch'
                        ? swLap
                          ? `分段 ${swLap}`
                          : '精度 10ms'
                        : timerDone
                          ? '计时结束 · COMPLETE'
                          : '倒计时就绪'}
              </span>
            </div>
          </div>

          {/* Photorealistic IN-14 6-Tube Hardware Unit */}
          <div className="nixie-hardware-stage">
            <div className={`nixie-tubes-row ${timerDone && mode === 'timer' ? 'is-alarm' : ''}`}>
              {digits.map((digit, idx) => (
                <div key={idx} className="nixie-slot-wrap">
                  {/* Single IN-14 Glass Nixie Tube */}
                  <div className="nixie-tube" aria-label={`辉光管 ${idx + 1} 显示 ${digit}`}>
                    {/* Glass top evacuation exhaust pip */}
                    <span className="nixie-pip" aria-hidden="true" />

                    {/* Borosilicate curved glass dome */}
                    <div className="nixie-glass">
                      {/* Hexagonal stainless-steel anode mesh overlay */}
                      <div className="nixie-anode-mesh" aria-hidden="true" />

                      {/* Warm internal plasma ambient cloud */}
                      <div className="nixie-plasma-cloud" aria-hidden="true" />

                      {/* Depth-stacked unlit wire cathodes 0-9 */}
                      <div className="nixie-cathode-stack" aria-hidden="true">
                        {CATHODE_STACK.map((num, layerIdx) => {
                          const isActive = num === digit;
                          return (
                            <span
                              key={num}
                              className={`nixie-wire-digit ${isActive ? 'is-active' : 'is-unlit'}`}
                              style={{
                                transform: `translate(-50%, -50%) scale(${(0.95 + layerIdx * 0.008).toFixed(3)})`,
                                zIndex: isActive ? 20 : layerIdx + 1,
                              }}
                            >
                              {num}
                            </span>
                          );
                        })}
                      </div>

                      {/* Left & Right specular curved glass highlights */}
                      <span className="nixie-glass-glint-l" aria-hidden="true" />
                      <span className="nixie-glass-glint-r" aria-hidden="true" />

                      {/* Right-hand neon decimal point electrode (illuminates after Tube 0 in Worldline mode) */}
                      {idx === 0 && (
                        <span
                          className={`nixie-dp-dot ${isWorldline ? 'is-lit' : ''}`}
                          aria-hidden="true"
                        />
                      )}

                      {/* Ceramic base insulator & internal anode posts */}
                      <div className="nixie-ceramic-base" aria-hidden="true">
                        <span />
                        <span />
                        <span />
                        <span />
                      </div>
                    </div>

                    {/* Machined anodized socket collar */}
                    <div className="nixie-socket" aria-hidden="true" />
                    {/* Warm orange light spill onto metal deck */}
                    <div className="nixie-deck-spill" aria-hidden="true" />
                  </div>

                  {/* INS-1 Neon Colon Separator Bulbs after Tube 1 and Tube 3 */}
                  {(idx === 1 || idx === 3) && (
                    <div
                      className={`nixie-colon-tube ${!isWorldline && colonLit ? 'is-lit' : ''}`}
                      aria-hidden="true"
                    >
                      <span className="nixie-colon-dot" />
                      <span className="nixie-colon-dot" />
                      <span className="nixie-colon-socket" />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Brushed Anodized Aluminum & Walnut Desk Plinth */}
            <div className="nixie-base-plinth">
              <div className="nixie-base-walnut-strip" aria-hidden="true" />
              <div className="nixie-base-front">
                <div className="nixie-base-engraving mono">
                  <span className="nixie-engraving-badge">IN-14 · USSR</span>
                  <span>
                    {isWorldline
                      ? 'DIVERGENCE METER · 0.000000 – 1.999999'
                      : mode === 'clock'
                        ? 'CHRONOMETER · HH : MM : SS'
                        : mode === 'stopwatch'
                          ? 'PRECISION STOPWATCH · MM : SS : CS'
                          : 'COUNTDOWN INSTRUMENT · MM : SS : CS'}
                  </span>
                </div>
                <div className="nixie-base-status mono">
                  <span className={`nixie-pilot-led ${isSweeping || isDiverging ? 'is-busy' : ''}`} />
                  <span>{Math.round(brightness)}% LUM</span>
                </div>
              </div>
            </div>
          </div>

          {/* Mode-Specific Sub-Controls + Hardware Maintenance Controls */}
          <div className="nixie-controls-bar">
            <div className="nixie-left-actions">
              {mode === 'clock' && (
                <div className="nixie-inline-hint mono">
                  <Clock size={14} />
                  <span>实时同步系统时钟 · 1Hz 辉光脉冲</span>
                </div>
              )}

              {mode === 'stopwatch' && (
                <div className="nixie-action-group">
                  <button
                    type="button"
                    className={`nixie-primary-btn tactile-btn ${swRunning ? 'is-running' : ''}`}
                    onClick={() => {
                      setSwRunning((r) => !r);
                      playRelayClick(true);
                    }}
                  >
                    {swRunning ? <Pause size={14} /> : <Play size={14} />}
                    <span>{swRunning ? '暂停秒表' : '开始计时'}</span>
                  </button>
                  <button
                    type="button"
                    className="nixie-ctrl-btn tactile-btn"
                    onClick={() => {
                      const d = formatStopwatchDigits(swElapsedRef.current);
                      setSwLap(`${d[0]}${d[1]}:${d[2]}${d[3]}.${d[4]}${d[5]}`);
                      playRelayClick(false);
                    }}
                  >
                    <span>记录分段</span>
                  </button>
                  <button
                    type="button"
                    className="nixie-ctrl-btn tactile-btn"
                    onClick={() => {
                      setSwRunning(false);
                      swRunningRef.current = false;
                      swElapsedRef.current = 0;
                      setSwElapsedMs(0);
                      setSwLap(null);
                      playRelayClick(true);
                    }}
                  >
                    <RotateCcw size={14} />
                    <span>归零</span>
                  </button>
                </div>
              )}

              {mode === 'timer' && (
                <div className="nixie-action-group">
                  <button
                    type="button"
                    className={`nixie-primary-btn tactile-btn ${timerRunning ? 'is-running' : ''}`}
                    onClick={() => {
                      if (timerRemainRef.current <= 0) {
                        timerRemainRef.current = timerPresetSec * 1000;
                        setTimerRemainMs(timerPresetSec * 1000);
                      }
                      setTimerDone(false);
                      setTimerRunning((r) => !r);
                      playRelayClick(true);
                    }}
                  >
                    {timerRunning ? <Pause size={14} /> : <Play size={14} />}
                    <span>{timerRunning ? '暂停倒计时' : '启动倒计时'}</span>
                  </button>

                  {TIMER_PRESETS.map((p) => (
                    <button
                      key={p.seconds}
                      type="button"
                      className={`nixie-preset-pill tactile-btn mono ${
                        timerPresetSec === p.seconds ? 'active' : ''
                      }`}
                      onClick={() => selectTimerPreset(p.seconds)}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              )}

              {mode === 'worldline' && (
                <div className="nixie-action-group">
                  <button
                    type="button"
                    className="nixie-primary-btn tactile-btn"
                    onClick={triggerWorldlineJump}
                    disabled={isDiverging}
                  >
                    <Shuffle size={14} />
                    <span>{isDiverging ? '世界线演算中...' : '跃迁演算 (Divergence)'}</span>
                  </button>
                  <span className="nixie-worldline-tag mono">
                    变动率 {digits[0]}.{digits.slice(1).join('')}
                  </span>
                </div>
              )}
            </div>

            <div className="nixie-right-actions">
              <button
                type="button"
                className={`nixie-ctrl-btn tactile-btn ${isSweeping ? 'is-sweeping' : ''}`}
                onClick={triggerAntiPoisonSweep}
              >
                <RefreshCw size={14} className={isSweeping ? 'nixie-spin' : ''} />
                <span>阴极防中毒轮扫</span>
              </button>

              <button
                type="button"
                className={`nixie-ctrl-btn tactile-btn ${relaySound ? 'active' : ''}`}
                onClick={toggleRelaySound}
              >
                {relaySound ? <Volume2 size={14} /> : <VolumeX size={14} />}
                <span>继电器声：{relaySound ? '开' : '关'}</span>
              </button>

              <label className="nixie-dimmer">
                <Sun size={13} />
                <span className="mono">辉光亮度</span>
                <input
                  type="range"
                  min={35}
                  max={120}
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  aria-label="辉光管亮度调节"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
