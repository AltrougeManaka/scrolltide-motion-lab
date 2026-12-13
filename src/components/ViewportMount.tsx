import { ReactNode, useEffect, useRef, useState } from 'react';

interface ViewportMountProps {
  id: string;
  title: string;
  minHeight?: number;
  initialMounted?: boolean;
  onMountChange?: (id: string, mounted: boolean) => void;
  children: ReactNode;
}

/**
 * Forces Chromium/Skia and WebGL drivers to immediately reclaim GPU backing
 * textures and contexts instead of waiting for detached-canvas GC.
 */
function releaseSubtreeGpu(root: HTMLElement | null) {
  if (!root) return;
  const canvases = root.querySelectorAll('canvas');
  canvases.forEach((canvas) => {
    try {
      const gl =
        (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
        (canvas.getContext('webgl') as WebGLRenderingContext | null);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      // Ignore if canvas already uses a 2d context
    }
    canvas.width = 0;
    canvas.height = 0;
  });
}

/**
 * Zero-jump, zero-memory-leak viewport virtualizer:
 * - Immediate unmount + explicit GPU/Canvas memory release when >80px away.
 * - Brief 95ms debounce on mount so rapid flick-scrolling flies past intermediate
 *   specimens at 120 FPS without triggering synchronous WebGL/PDE mount storms.
 * - Locks exact measured rendered height so scrollbar & Lenis never jump.
 */
export function ViewportMount({
  id,
  title,
  minHeight = 760,
  initialMounted = false,
  onMountChange,
  children,
}: ViewportMountProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(initialMounted);
  const [lockedHeight, setLockedHeight] = useState<number>(minHeight);
  const mountedRef = useRef(initialMounted);
  mountedRef.current = mounted;

  // Measure real height while mounted so unmounting preserves exact scroll geometry
  useEffect(() => {
    if (!mounted) return;
    const el = hostRef.current;
    if (!el) return;

    const updateHeight = () => {
      const h = el.getBoundingClientRect().height;
      if (h > 120) {
        setLockedHeight(Math.round(h));
      }
    };
    updateHeight();

    const ro = new ResizeObserver(updateHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mounted]);

  // Notify parent of active mounted count for live HUD telemetry
  useEffect(() => {
    onMountChange?.(id, mounted);
    return () => onMountChange?.(id, false);
  }, [id, mounted, onMountChange]);

  // Mount near viewport (debounced to skip fast-scroll flybys), unmount immediately with GPU reclaim
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    let mountTimer: number | null = null;

    const io = new IntersectionObserver(
      (entries) => {
        const isNear = entries[0]?.isIntersecting ?? false;
        if (isNear) {
          if (mountedRef.current || mountTimer !== null) return;
          mountTimer = window.setTimeout(() => {
            mountTimer = null;
            setMounted(true);
          }, 95);
        } else {
          if (mountTimer !== null) {
            window.clearTimeout(mountTimer);
            mountTimer = null;
          }
          if (mountedRef.current) {
            // Reclaim WebGL contexts and 2D Canvas GPU textures BEFORE unmounting
            releaseSubtreeGpu(hostRef.current);
            setMounted(false);
          }
        }
      },
      { rootMargin: '80px 0px 80px 0px', threshold: 0.001 }
    );
    io.observe(el);

    return () => {
      if (mountTimer !== null) window.clearTimeout(mountTimer);
      io.disconnect();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      id={mounted ? undefined : id}
      data-specimen-host={id}
      style={{
        contain: 'layout style',
        minHeight: mounted ? undefined : lockedHeight,
        height: mounted ? undefined : lockedHeight,
      }}
    >
      {mounted ? (
        children
      ) : (
        <div
          style={{
            height: '100%',
            display: 'grid',
            placeItems: 'center',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-void)',
            color: 'var(--ink-muted)',
            fontFamily: 'var(--font-mono)',
            fontSize: 12,
            scrollMarginTop: 24,
          }}
        >
          <span>已释放显存休眠 · 停留即瞬间唤醒：{title}</span>
        </div>
      )}
    </div>
  );
}
