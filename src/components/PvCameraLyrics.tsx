import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Music,
  Pause,
  Play,
  RotateCcw,
  Sliders,
  Sparkles,
  Type,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import './PvCameraLyrics.css';

type CameraMove =
  | 'whip-pan'
  | 'dutch-snap'
  | 'zoom-slam'
  | 'diagonal-wipe'
  | 'vertical-roll'
  | 'split-cross';

type LyricLayout = 'center-hero' | 'split-line' | 'vertical-mix';

type PvTheme = 'pop' | 'cyber' | 'cinema';

interface LyricCut {
  main: string;
  sub: string;
  tag: string;
  camera: CameraMove;
  layout: LyricLayout;
  invertOnCut: boolean;
}

interface PvScriptPreset {
  id: string;
  label: string;
  bpm: number;
  rawText: string;
}

const CAMERA_SEQUENCE: CameraMove[] = [
  'zoom-slam',
  'whip-pan',
  'dutch-snap',
  'diagonal-wipe',
  'vertical-roll',
  'split-cross',
];

const CAMERA_LABELS: Record<CameraMove, string> = {
  'whip-pan': '急推横摇 WHIP-PAN',
  'dutch-snap': '荷兰角切镜 DUTCH-SNAP',
  'zoom-slam': '极限推进 ZOOM-SLAM',
  'diagonal-wipe': '斜切转场 DIAGONAL-WIPE',
  'vertical-roll': '90°旋镜 VERTICAL-ROLL',
  'split-cross': '对撞分屏 SPLIT-CROSS',
};

const LAYOUT_SEQUENCE: LyricLayout[] = [
  'center-hero',
  'split-line',
  'vertical-mix',
  'center-hero',
  'vertical-mix',
  'split-line',
];

const SCRIPT_PRESETS: PvScriptPreset[] = [
  {
    id: 'yoru',
    label: '夜驱霓虹 · 148 BPM',
    bpm: 148,
    rawText: [
      '夜幕坠落之时 | INTO THE NEON MIDNIGHT',
      '心跳撞碎静默 | SHATTER THE SILENCE',
      '加速穿过城市光海 | RACING THROUGH THE LIGHTS',
      '别回头 此刻全速奔跑 | NEVER LOOK BACK NOW',
      '霓虹倒映在瞳孔深处 | REFLECTED IN YOUR EYES',
      '让节拍点燃整条长街 | IGNITE THE WHOLE AVENUE',
      '今夜不会就此停歇 | TONIGHT WILL NEVER END',
      '跃向拂晓前的极光 | LEAP INTO THE DAWN',
    ].join('\n'),
  },
  {
    id: 'star',
    label: '星河脉冲 · 128 BPM',
    bpm: 128,
    rawText: [
      '接收来自深空的频率 | SIGNAL FROM DEEP SPACE',
      '群星在轨道间共振 | ORBITAL RESONANCE',
      '脱离引力 自由漂浮 | ZERO GRAVITY DRIFT',
      '光年之外的声波回响 | ECHOES ACROSS LIGHTYEARS',
      '蓝色脉冲穿透黑夜 | CYAN PULSE IN THE VOID',
      '此刻重构宇宙坐标 | REWRITE THE CONSTELLATION',
      '频率同步 能量满载 | SYNC COMPLETE · OVERDRIVE',
      '在星海中央盛放 | BLOOM INSIDE THE GALAXY',
    ].join('\n'),
  },
  {
    id: 'rush',
    label: '极速燃曲 · 172 BPM',
    bpm: 172,
    rawText: [
      '零点一秒 引擎轰鸣 | 0.1S FULL THROTTLE',
      '突破极限 拒绝妥协 | BREAK EVERY LIMIT',
      '火花在音轨上炸裂 | SPARKS ON THE TIMELINE',
      '疾风掠过 绝不退让 | NO RETREAT · FULL SPEED',
      '锁定目标 瞬间反击 | LOCK ON · COUNTER STRIKE',
      '沸腾的鼓点贯穿胸膛 | DRUMS THROUGH THE CHEST',
      '一击改写终局剧本 | REWRITE THE FINALE',
      '燃尽今夜 巅峰相见 | BURN BRIGHT AT THE PEAK',
    ].join('\n'),
  },
];

const THEME_OPTIONS: { id: PvTheme; label: string; swatch: string }[] = [
  { id: 'pop', label: '波普红黑白', swatch: '#ff2a42' },
  { id: 'cyber', label: '赛博霓虹', swatch: '#38bdf8' },
  { id: 'cinema', label: '暗金电影', swatch: '#f59e0b' },
];

function parseScriptLines(raw: string): LyricCut[] {
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const safeLines =
    lines.length > 0
      ? lines
      : ['夜幕坠落之时 | INTO THE NEON MIDNIGHT', '心跳撞碎静默 | SHATTER THE SILENCE'];

  return safeLines.map((line, index) => {
    const parts = line.split('|').map((s) => s.trim());
    const main = parts[0] || 'KINETIC BEAT';
    const sub = parts[1] || `SCENE 0${index + 1} // KINETIC CUT`;
    const camera = CAMERA_SEQUENCE[index % CAMERA_SEQUENCE.length];
    const layout = LAYOUT_SEQUENCE[index % LAYOUT_SEQUENCE.length];
    const tag =
      index === 0
        ? 'INTRO CUT'
        : index === safeLines.length - 1
          ? 'CLIMAX DROP'
          : `CUT 0${index + 1}`;
    const invertOnCut = index % 2 === 0;
    return { main, sub, tag, camera, layout, invertOnCut };
  });
}

function formatTimecode(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const centis = Math.floor((safe * 100) % 100);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}

export function PvCameraLyrics() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const rigRef = useRef<HTMLDivElement>(null);
  const timecodeRef = useRef<HTMLSpanElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);

  const [presetId, setPresetId] = useState<string>(SCRIPT_PRESETS[0].id);
  const [scriptText, setScriptText] = useState<string>(SCRIPT_PRESETS[0].rawText);
  const [bpm, setBpm] = useState<number>(SCRIPT_PRESETS[0].bpm);
  const [theme, setTheme] = useState<PvTheme>('pop');
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [editorOpen, setEditorOpen] = useState<boolean>(false);
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);

  const [cutIndex, setCutIndex] = useState<number>(0);
  const [cutTriggerKey, setCutTriggerKey] = useState<number>(0);
  const [activeBeat, setActiveBeat] = useState<number>(1);
  const [isInverted, setIsInverted] = useState<boolean>(false);
  const [wipeKey, setWipeKey] = useState<number>(0);

  const cuts = useMemo(() => parseScriptLines(scriptText), [scriptText]);

  // Mutable refs for zero-jank 60fps rAF loop
  const inViewRef = useRef<boolean>(true);
  const isPlayingRef = useRef<boolean>(isPlaying);
  const bpmRef = useRef<number>(bpm);
  const cutsRef = useRef<LyricCut[]>(cuts);
  const audioEnabledRef = useRef<boolean>(audioEnabled);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const elapsedSecRef = useRef<number>(0);
  const beatAccumRef = useRef<number>(0);
  const totalBeatsRef = useRef<number>(0);
  const cutIndexRef = useRef<number>(0);
  const beatPulseRef = useRef<number>(1);
  const invertTimerRef = useRef<number | null>(null);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    bpmRef.current = bpm;
  }, [bpm]);

  useEffect(() => {
    cutsRef.current = cuts;
    if (cutIndexRef.current >= cuts.length) {
      cutIndexRef.current = 0;
      setCutIndex(0);
    }
  }, [cuts]);

  useEffect(() => {
    audioEnabledRef.current = audioEnabled;
  }, [audioEnabled]);

  const playSynthBeat = useCallback((isDownbeat: boolean) => {
    if (!audioEnabledRef.current) return;
    const ctx = audioCtxRef.current;
    if (!ctx || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    if (isDownbeat) {
      // Crisp punchy kick drum
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(42, now + 0.09);
      gain.gain.setValueAtTime(0.22, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.15);
    } else {
      // Short subtle crisp hi-hat tick
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1120, now);
      osc.frequency.exponentialRampToValueAtTime(480, now + 0.03);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.05);
    }
  }, []);

  const triggerInvertFlash = useCallback(() => {
    if (invertTimerRef.current !== null) {
      window.clearTimeout(invertTimerRef.current);
    }
    setIsInverted(true);
    invertTimerRef.current = window.setTimeout(() => {
      setIsInverted(false);
      invertTimerRef.current = null;
    }, 82);
  }, []);

  const triggerCut = useCallback(
    (nextIdx: number, withFlash: boolean) => {
      const list = cutsRef.current;
      const safeIdx = ((nextIdx % list.length) + list.length) % list.length;
      cutIndexRef.current = safeIdx;
      const nextCut = list[safeIdx];
      beatPulseRef.current = 1;
      setCutIndex(safeIdx);
      setCutTriggerKey((k) => k + 1);

      if (nextCut.camera === 'diagonal-wipe' || nextCut.camera === 'whip-pan') {
        setWipeKey((k) => k + 1);
      }
      if (withFlash || nextCut.invertOnCut) {
        triggerInvertFlash();
      }
    },
    [triggerInvertFlash]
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

  // Cleanup AudioContext & invert timer on unmount
  useEffect(() => {
    return () => {
      if (invertTimerRef.current !== null) {
        window.clearTimeout(invertTimerRef.current);
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  // Main 60fps rAF clock & camera micro-drift loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;

      if (inViewRef.current) {
        if (isPlayingRef.current) {
          elapsedSecRef.current += dt;
          const beatSec = 60 / bpmRef.current;
          beatAccumRef.current += dt;

          if (beatAccumRef.current >= beatSec) {
            beatAccumRef.current -= beatSec;
            totalBeatsRef.current += 1;
            const beatInBar = (totalBeatsRef.current % 4) + 1;
            beatPulseRef.current = 1;
            setActiveBeat(beatInBar);

            const isDownbeat = beatInBar === 1;
            playSynthBeat(isDownbeat);

            // Cut to next camera shot every 2 beats (half-bar PV rhythm)
            if (totalBeatsRef.current % 2 === 0) {
              triggerCut(cutIndexRef.current + 1, isDownbeat);
            }
          }
        }

        // Smooth decay of beat energy for CSS custom property
        beatPulseRef.current = Math.max(0, beatPulseRef.current - dt * 5.2);

        if (stageRef.current) {
          stageRef.current.style.setProperty('--pvcam-beat', beatPulseRef.current.toFixed(3));
        }

        // Subtle continuous cinema camera drift & beat zoom breathe
        if (rigRef.current) {
          const t = elapsedSecRef.current;
          const driftX = Math.sin(t * 1.8) * 5;
          const driftY = Math.cos(t * 1.4) * 3.5;
          const breathe = 1 + beatPulseRef.current * 0.032;
          rigRef.current.style.transform = `translate3d(${driftX.toFixed(2)}px, ${driftY.toFixed(2)}px, 0) scale(${breathe.toFixed(4)})`;
        }

        // Live timecode & progress rail updates without React re-renders
        if (timecodeRef.current) {
          timecodeRef.current.textContent = `${formatTimecode(elapsedSecRef.current)} // ${bpmRef.current} BPM`;
        }
        if (progressFillRef.current) {
          const totalCuts = Math.max(1, cutsRef.current.length);
          const beatSec = 60 / bpmRef.current;
          const subProgress = Math.min(1, beatAccumRef.current / (beatSec * 2));
          const progress = Math.min(1, (cutIndexRef.current + subProgress) / totalCuts);
          progressFillRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [playSynthBeat, triggerCut]);

  const handleSelectPreset = (preset: PvScriptPreset) => {
    setPresetId(preset.id);
    setScriptText(preset.rawText);
    setBpm(preset.bpm);
    elapsedSecRef.current = 0;
    beatAccumRef.current = 0;
    totalBeatsRef.current = 0;
    setActiveBeat(1);
    triggerCut(0, true);
  };

  const handleToggleAudio = () => {
    if (!audioEnabled) {
      const AudioCtor = window.AudioContext;
      if (AudioCtor) {
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtor();
        }
        if (audioCtxRef.current.state === 'suspended') {
          audioCtxRef.current.resume().catch(() => {});
        }
      }
      setAudioEnabled(true);
    } else {
      setAudioEnabled(false);
    }
  };

  const handleManualNext = () => {
    beatAccumRef.current = 0;
    totalBeatsRef.current += 2;
    const beatInBar = (totalBeatsRef.current % 4) + 1;
    setActiveBeat(beatInBar);
    playSynthBeat(true);
    triggerCut(cutIndexRef.current + 1, true);
  };

  const handleReplay = () => {
    elapsedSecRef.current = 0;
    beatAccumRef.current = 0;
    totalBeatsRef.current = 0;
    setActiveBeat(1);
    setIsPlaying(true);
    triggerCut(0, true);
  };

  const currentCut = cuts[cutIndex] ?? cuts[0];
  const mainChars = useMemo(() => Array.from(currentCut.main), [currentCut.main]);
  const splitParts = useMemo(() => {
    const words = currentCut.main.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      const mid = Math.ceil(words.length / 2);
      return [words.slice(0, mid).join(' '), words.slice(mid).join(' ')];
    }
    const chars = Array.from(currentCut.main);
    const mid = Math.ceil(chars.length / 2);
    return [chars.slice(0, mid).join(''), chars.slice(mid).join('')];
  }, [currentCut.main]);

  return (
    <section ref={sectionRef} id="pvcamera" className="section-block pvcam-section">
      <div className="wrap">
        <div className="specimen-header">
          <div>
            <div className="specimen-eyebrow">标本 77 / 80 · 文字特效 · MUSIC PV CAMERA CUT</div>
            <h2 className="specimen-title">
              音乐 PV 镜头推拉卡点歌词舞台{' '}
              <span className="serif-italic">Music PV Camera Cut</span>
            </h2>
          </div>
          <p className="specimen-desc">
            复刻日系热单 PV 与 After Effects 摄像机分镜语法：按 BPM 节拍驱动急推、荷兰角旋转、斜切转场与 80ms 黑白反色卡点闪帧，让每句歌词具备 MV 级视觉张力。
          </p>
        </div>

        <div className="pvcam-shell">
          {/* Top Bar: Presets + Playback Actions */}
          <div className="pvcam-toolbar">
            <div className="pvcam-pills" role="tablist" aria-label="歌词 PV 剧本预设">
              {SCRIPT_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  role="tab"
                  aria-selected={presetId === preset.id}
                  className={`pvcam-pill ${presetId === preset.id ? 'active' : ''}`}
                  onClick={() => handleSelectPreset(preset)}
                >
                  <Music size={13} />
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="pvcam-actions">
              <button
                type="button"
                className="pvcam-btn pvcam-btn-primary"
                onClick={() => setIsPlaying((p) => !p)}
              >
                {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                {isPlaying ? '暂停 PV' : '播放 PV'}
              </button>

              <button
                type="button"
                className="pvcam-btn pvcam-btn-accent"
                onClick={handleManualNext}
              >
                <Zap size={14} />
                手动切下一镜
              </button>

              <button type="button" className="pvcam-btn" onClick={handleReplay}>
                <RotateCcw size={14} />
                重播 PV
              </button>
            </div>
          </div>

          {/* 16:9 Cinema Stage */}
          <div
            ref={stageRef}
            className={`pvcam-stage theme-${theme}`}
            onClick={handleManualNext}
            role="button"
            tabIndex={0}
            aria-label="点击舞台手动切换下一镜 PV 歌词"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleManualNext();
              }
            }}
          >
            {/* Invertible Cinema Body */}
            <div className={`pvcam-cinema-body ${isInverted ? 'is-inverted' : ''}`}>
              {/* Background Geometric Beat-Pulse Layer */}
              <div className="pvcam-bg-layer" aria-hidden="true">
                <div className="pvcam-grid" />
                <div className="pvcam-stripes" />
                <div className="pvcam-accent-bar" />

                {/* Floating Ghost Typographic Stamps */}
                <div className="pvcam-ghost-layer">
                  <div className="pvcam-ghost-word">{currentCut.main}</div>
                  <div className="pvcam-ghost-stamp top-left">
                    BPM {bpm} // {currentCut.tag}
                  </div>
                  <div className="pvcam-ghost-stamp bottom-right">
                    PV ENGINE // {CAMERA_LABELS[currentCut.camera]}
                  </div>
                </div>

                {/* Camera Viewfinder Corners */}
                <div className="pvcam-viewfinder">
                  <span className="pvcam-corner tl" />
                  <span className="pvcam-corner tr" />
                  <span className="pvcam-corner bl" />
                  <span className="pvcam-corner br" />
                </div>
              </div>

              {/* Wipe Transition Bar */}
              <div
                key={`wipe-${wipeKey}`}
                className={`pvcam-wipe-bar ${wipeKey > 0 ? 'active' : ''}`}
                aria-hidden="true"
              />

              {/* Virtual Camera Rig & Lyric Cut */}
              <div ref={rigRef} className="pvcam-camera-rig">
                <div
                  key={`${cutIndex}-${cutTriggerKey}`}
                  className={`pvcam-cut-frame cam-${currentCut.camera}`}
                >
                  <div className={`pvcam-lyric-card layout-${currentCut.layout}`}>
                    {currentCut.layout === 'vertical-mix' && (
                      <div className="pvcam-vertical-pillar">{currentCut.tag}</div>
                    )}

                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems:
                          currentCut.layout === 'vertical-mix' ? 'flex-start' : 'center',
                        gap: '12px',
                      }}
                    >
                      {currentCut.layout !== 'vertical-mix' && (
                        <div className="pvcam-cut-badge">
                          <Sparkles size={11} />
                          {currentCut.tag} · {String(cutIndex + 1).padStart(2, '0')}/
                          {String(cuts.length).padStart(2, '0')}
                        </div>
                      )}

                      {currentCut.layout === 'split-line' ? (
                        <div className="pvcam-split-wrap">
                          <div className="pvcam-split-half top">{splitParts[0]}</div>
                          {splitParts[1] && (
                            <div className="pvcam-split-half bottom">{splitParts[1]}</div>
                          )}
                        </div>
                      ) : (
                        <h3 className="pvcam-main-line">
                          {mainChars.map((ch, idx) => (
                            <span
                              key={`${idx}-${ch}`}
                              className={`pvcam-char ${
                                idx === 0 || idx === mainChars.length - 1 ? 'is-accent' : ''
                              }`}
                              style={{ '--i': idx } as CSSProperties}
                            >
                              {ch === ' ' ? '\u00A0' : ch}
                            </span>
                          ))}
                        </h3>
                      )}

                      <p className="pvcam-sub-line">{currentCut.sub}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Top Cinema Letterbox HUD */}
            <div className="pvcam-letterbox pvcam-letterbox-top">
              <div className="pvcam-hud-group">
                <span className={`pvcam-rec-dot ${isPlaying ? '' : 'paused'}`} />
                <span ref={timecodeRef} className="pvcam-timecode">
                  00:00.00 // {bpm} BPM
                </span>
                <span className="pvcam-cam-chip">{CAMERA_LABELS[currentCut.camera]}</span>
              </div>

              <div className="pvcam-beat-dots" aria-label="当前四拍节拍指示">
                {[1, 2, 3, 4].map((beat) => (
                  <span
                    key={beat}
                    className={`pvcam-beat-dot ${beat === 1 ? 'downbeat' : ''} ${
                      activeBeat === beat ? 'active' : ''
                    }`}
                  >
                    {beat}
                  </span>
                ))}
              </div>
            </div>

            {/* Bottom Cinema Letterbox HUD */}
            <div className="pvcam-letterbox pvcam-letterbox-bottom">
              <div className="pvcam-hud-group">
                <Activity size={12} />
                <span>
                  镜头 {String(cutIndex + 1).padStart(2, '0')} /{' '}
                  {String(cuts.length).padStart(2, '0')}
                </span>
              </div>

              <div className="pvcam-progress-wrap" aria-hidden="true">
                <div ref={progressFillRef} className="pvcam-progress-fill" />
              </div>

              <div className="pvcam-hud-group">
                <span>点击舞台切镜 · 80MS 反色闪帧</span>
              </div>
            </div>
          </div>

          {/* Bottom Controls Dock */}
          <div className="pvcam-controls-dock">
            <div className="pvcam-control-row">
              <label className="pvcam-slider-chip">
                <Sliders size={13} />
                <span>节拍速度</span>
                <input
                  type="range"
                  min={80}
                  max={190}
                  step={1}
                  value={bpm}
                  onChange={(e) => setBpm(Number(e.target.value))}
                />
                <span className="pvcam-slider-val mono">{bpm} BPM</span>
              </label>

              <div className="pvcam-theme-group" role="group" aria-label="视觉配色主题">
                {THEME_OPTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={`pvcam-theme-btn ${theme === item.id ? 'active' : ''}`}
                    onClick={() => setTheme(item.id)}
                  >
                    <span
                      className="pvcam-theme-swatch"
                      style={{ backgroundColor: item.swatch }}
                    />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pvcam-control-row">
              <button
                type="button"
                className={`pvcam-btn ${audioEnabled ? 'pvcam-btn-audio-on' : ''}`}
                onClick={handleToggleAudio}
              >
                {audioEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                节拍器音效：{audioEnabled ? '开' : '关'}
              </button>

              <button
                type="button"
                className="pvcam-btn"
                onClick={() => setEditorOpen((open) => !open)}
              >
                <Type size={14} />
                {editorOpen ? '收起歌词剧本' : '自定义歌词剧本'}
              </button>
            </div>
          </div>

          {/* Expandable Custom Lyric Script Editor */}
          {editorOpen && (
            <div className="pvcam-editor-panel">
              <div className="pvcam-editor-head">
                <span>
                  每行对应一个卡点镜头，支持使用 <code>|</code> 分隔主歌词与英文/罗马音副标：
                </span>
                <span className="mono">共 {cuts.length} 镜 · 实时生效</span>
              </div>
              <textarea
                className="pvcam-editor-textarea"
                value={scriptText}
                onChange={(e) => {
                  setPresetId('custom');
                  setScriptText(e.target.value);
                }}
                placeholder="输入自定义歌词，每行一镜，例如：冲破霓虹夜空 | BREAK THE NEON SKY"
              />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
