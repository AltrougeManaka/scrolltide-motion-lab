import { useEffect, useRef, useState } from 'react';
import { ArrowDown, Check, Code2, Copy, Eye, EyeOff, Pause, Play, Sparkles, X } from 'lucide-react';
import { SHADER_PRESETS, ShaderId, VERTEX_SHADER } from '../shaders/presets';
import { scrollToSection } from '../lib/useLenisScroll';
import './ShaderHero.css';

function compileShader(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('GLSL compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext, fragSource: string) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSource);
  if (!vs || !fs) return null;

  const program = gl.createProgram();
  if (!program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('GLSL link error:', gl.getProgramInfoLog(program));
    gl.deleteProgram(program);
    return null;
  }
  return program;
}

export function ShaderHero({ onExplore }: { onExplore?: () => void } = {}) {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [activeId, setActiveId] = useState<ShaderId>('blackhole');
  const [speed, setSpeed] = useState(1.0);
  const [scale, setScale] = useState(1.0);
  const [paused, setPaused] = useState(false);
  const [inView, setInView] = useState(true);
  const [webglReady, setWebglReady] = useState(true);
  const [codeOpen, setCodeOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [cleanView, setCleanView] = useState(false);
  const [ultraSharp, setUltraSharp] = useState(false);

  const paramsRef = useRef({ speed: 1.0, scale: 1.0, paused: false, inView: true });
  paramsRef.current = { speed, scale, paused, inView };

  const activePreset = SHADER_PRESETS.find((p) => p.id === activeId) ?? SHADER_PRESETS[0];

  // Auto-pause GPU loop when hero scrolls out of viewport
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        setInView(entries[0]?.isIntersecting ?? true);
      },
      { threshold: 0.02 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // WebGL render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, powerPreference: 'high-performance' });
    if (!gl) {
      setWebglReady(false);
      return;
    }

    const program = createProgram(gl, activePreset.fragment);
    if (!program) {
      setWebglReady(false);
      return;
    }
    setWebglReady(true);

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const posLoc = gl.getAttribLocation(program, 'a_pos');
    const uRes = gl.getUniformLocation(program, 'u_res');
    const uTime = gl.getUniformLocation(program, 'u_time');
    const uMouse = gl.getUniformLocation(program, 'u_mouse');
    const uMouseVel = gl.getUniformLocation(program, 'u_mouseVel');
    const uScale = gl.getUniformLocation(program, 'u_scale');
    const uGrain = gl.getUniformLocation(program, 'u_grain');

    const resize = () => {
      // Adaptive DPR: keep heavy 92-step 3D geodesic raymarcher buttery smooth by default
      const maxDpr = ultraSharp ? 2 : activePreset.id === 'blackhole' ? 1.15 : 1.5;
      const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.floor(rect.width * dpr));
      const h = Math.max(1, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    // Smooth damped cursor state
    const targetMouse = { x: 0.52, y: 0.48 };
    const smoothMouse = { x: 0.52, y: 0.48 };
    let mouseVel = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
      const ny = 1 - (e.clientY - rect.top) / Math.max(1, rect.height);
      const dx = nx - targetMouse.x;
      const dy = ny - targetMouse.y;
      mouseVel = Math.min(1.5, mouseVel + Math.hypot(dx, dy) * 7.5);
      targetMouse.x = Math.min(1, Math.max(0, nx));
      targetMouse.y = Math.min(1, Math.max(0, ny));
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let simTime = 1.6;
    let lastNow = performance.now();
    let rafId = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;

      const { speed: spd, scale: scl, paused: isPaused, inView: visible } = paramsRef.current;

      if (visible) {
        if (!isPaused && !prefersReduced) {
          simTime += dt * spd;
        }
        smoothMouse.x += (targetMouse.x - smoothMouse.x) * 0.08;
        smoothMouse.y += (targetMouse.y - smoothMouse.y) * 0.08;
        mouseVel *= 0.92;

        gl.useProgram(program);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.enableVertexAttribArray(posLoc);
        gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

        gl.uniform2f(uRes, canvas.width, canvas.height);
        gl.uniform1f(uTime, simTime);
        gl.uniform2f(uMouse, smoothMouse.x, smoothMouse.y);
        gl.uniform1f(uMouseVel, mouseVel);
        gl.uniform1f(uScale, scl);
        gl.uniform1f(uGrain, 0.032);

        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  }, [activePreset, ultraSharp]);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activePreset.fragment.trim());
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard rejection in restricted contexts
    }
  };

  return (
    <section ref={sectionRef} id="shaders" className="shader-hero">
      <div className="shader-canvas-wrap">
        <canvas ref={canvasRef} className="shader-canvas" aria-hidden="true" />
      </div>
      <div className="shader-vignette" aria-hidden="true" />

      <div
        className="wrap hero-main"
        style={{
          opacity: cleanView ? 0 : 1,
          pointerEvents: cleanView ? 'none' : 'auto',
          transform: cleanView ? 'translateY(-10px)' : 'translateY(0)',
          transition: 'opacity 260ms var(--ease-out), transform 260ms var(--ease-out)',
        }}
      >
        <div className="hero-badge-row">
          <span className="hero-pill">
            <span className={`gpu-dot ${paused || !inView ? 'paused' : ''}`} />
            {webglReady ? (paused ? 'GPU 已暂停' : inView ? 'WebGL 实时渲染中' : '离屏自动休眠') : 'CSS 降级模式'}
          </span>
          <span className="hero-pill">
            <Sparkles size={12} />
            标本 01 / {activePreset.tag}
          </span>
        </div>

        <h1 className="hero-title">
          Motion that feels <span className="serif-italic">weighted</span>,
          <br />
          not merely animated.
        </h1>

        <div className="hero-sub-row">
          <p className="hero-lead">
            基于 Scrolltide 电影级前端设计基因打造的本地交互实验室：零依赖手写 GLSL 着色器、Lenis 惯性滚动分镜、3D 动量轮播与物理级微交互组件，每一帧都为 60fps 调校。
          </p>
          <div className="hero-actions">
            <button
              type="button"
              className="tactile-btn hero-cta-primary"
              onClick={() => (onExplore ? onExplore() : scrollToSection('#particles'))}
            >
              向下探索 30 大动效标本
              <ArrowDown size={15} />
            </button>
            <button
              type="button"
              className="tactile-btn hero-cta-secondary"
              onClick={() => setCodeOpen(true)}
            >
              <Code2 size={15} />
              查看当前 GLSL
            </button>
          </div>
        </div>
      </div>

      <div className="wrap shader-dock-wrap">
        <div className="shader-dock">
          <div className="shader-preset-list" role="tablist" aria-label="Shader Presets">
            {SHADER_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                role="tab"
                aria-selected={preset.id === activeId}
                className={`shader-preset-btn ${preset.id === activeId ? 'active' : ''}`}
                onClick={() => setActiveId(preset.id)}
              >
                <span className="shader-swatch" style={{ background: preset.accent }} />
                {preset.name.split(' · ')[0]}
              </button>
            ))}
          </div>

          <div className="shader-controls">
            <label className="slider-field">
              <span>流速</span>
              <input
                type="range"
                min={0.2}
                max={2.4}
                step={0.1}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                aria-label="着色器流速"
              />
              <span>{speed.toFixed(1)}x</span>
            </label>

            <label className="slider-field">
              <span>缩放</span>
              <input
                type="range"
                min={0.6}
                max={1.8}
                step={0.1}
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                aria-label="着色器缩放"
              />
              <span>{scale.toFixed(1)}</span>
            </label>

            <button
              type="button"
              className="dock-icon-btn"
              onClick={() => setUltraSharp((u) => !u)}
              title="切换 GPU 渲染分辨率：流畅模式帧率更高，极清模式 2x 像素"
            >
              {ultraSharp ? '画质:极清' : '画质:流畅'}
            </button>

            <button
              type="button"
              className="dock-icon-btn"
              onClick={() => setCleanView((v) => !v)}
              aria-label={cleanView ? '显示标题文字' : '纯净观影模式'}
            >
              {cleanView ? <Eye size={13} /> : <EyeOff size={13} />}
              {cleanView ? '显示文字' : '纯净观影'}
            </button>

            <button
              type="button"
              className="dock-icon-btn"
              onClick={() => setPaused((p) => !p)}
              aria-label={paused ? '继续渲染' : '暂停渲染'}
            >
              {paused ? <Play size={13} /> : <Pause size={13} />}
              {paused ? '继续' : '暂停'}
            </button>
          </div>
        </div>

        <div className="shader-meta-strip">
          <span>
            <strong style={{ color: 'var(--ink-primary)', marginRight: 8 }}>{activePreset.name}</strong>
            {activePreset.summary}
          </span>
          <span className="mono">提示：移动鼠标触发流体惯性扰动 · 滚出视口自动休眠省电</span>
        </div>
      </div>

      {codeOpen && (
        <div
          className="glsl-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="GLSL Fragment Shader Source"
          onClick={() => setCodeOpen(false)}
        >
          <div className="glsl-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="glsl-dialog-head">
              <div>
                <strong style={{ fontSize: 14 }}>{activePreset.name}</strong>
                <span className="mono" style={{ marginLeft: 10, fontSize: 11, color: 'var(--ink-secondary)' }}>
                  fragment.glsl
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="dock-icon-btn" onClick={handleCopyCode}>
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? '已复制' : '复制代码'}
                </button>
                <button
                  type="button"
                  className="dock-icon-btn"
                  onClick={() => setCodeOpen(false)}
                  aria-label="Close modal"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
            <pre className="glsl-code">
              <code>{activePreset.fragment.trim()}</code>
            </pre>
          </div>
        </div>
      )}
    </section>
  );
}
