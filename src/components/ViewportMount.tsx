import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  compensateScrollShift,
  scrollMetrics,
  syncLenisDimensions,
} from '../lib/useLenisScroll';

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
 * Checks 2D context first so we never accidentally create a WebGL context on a 2D canvas.
 */
function releaseSubtreeGpu(root: HTMLElement | null) {
  if (!root) return;
  const canvases = root.querySelectorAll('canvas');
  canvases.forEach((canvas) => {
    if (canvas.width > 0 && canvas.height > 0) {
      let is2D = false;
      try {
        is2D = canvas.getContext('2d') !== null;
      } catch {
        is2D = false;
      }
      if (!is2D) {
        try {
          const gl =
            (canvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
            (canvas.getContext('webgl') as WebGLRenderingContext | null);
          gl?.getExtension('WEBGL_lose_context')?.loseContext();
        } catch {
          // Ignore already-lost contexts
        }
      }
    }
    canvas.width = 0;
    canvas.height = 0;
  });
}

/**
 * Zero-jump, zero-memory-leak viewport virtualizer:
 * - Hysteresis thresholds: mount within 220px of viewport (debounced, deferred while
 *   flick-scrolling fast), unmount + release GPU memory once >520px away.
 * - Pre-paint `useLayoutEffect` scroll compensation: if mounting above the viewport
 *   changes section height, shifts scrollY + Lenis coordinates by exact delta so
 *   on-screen content never jumps by even 1px.
 * - Locks exact measured height before unmounting so scrollbar geometry stays rock solid.
 */
export function ViewportMount({
  id,
  title,
  minHeight = 960,
  initialMounted = false,
  onMountChange,
  children,
}: ViewportMountProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(initialMounted);
  const [lockedHeight, setLockedHeight] = useState<number>(minHeight);

  const mountedRef = useRef(initialMounted);
  mountedRef.current = mounted;

  const prevHeightRef = useRef<number>(minHeight);
  const lastViewportWidthRef = useRef<number>(
    typeof window !== 'undefined' ? window.innerWidth : 0
  );

  // Pre-paint height sync & upward-scroll zero-jump compensation when mounted
  useLayoutEffect(() => {
    if (!mounted) return;
    const el = hostRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const nextH = Math.round(rect.height);
    if (nextH <= 120) return;

    const delta = nextH - prevHeightRef.current;
    prevHeightRef.current = nextH;
    if (lockedHeight !== nextH) {
      setLockedHeight(nextH);
    }

    if (Math.abs(delta) >= 2) {
      const vw = window.innerWidth;
      const sameViewportWidth = vw === lastViewportWidthRef.current;
      lastViewportWidthRef.current = vw;

      // If this specimen sits above the top edge of the viewport, its height delta
      // directly pushes visible content downward; compensate synchronously before paint.
      if (sameViewportWidth && rect.top < 0) {
        compensateScrollShift(delta);
      } else {
        syncLenisDimensions();
      }
    }
  }, [mounted]);

  // Continue tracking dynamic height adjustments while mounted (e.g. font/layout settle)
  useEffect(() => {
    if (!mounted) return;
    const el = hostRef.current;
    if (!el) return;

    const ro = new ResizeObserver(() => {
      if (!mountedRef.current || !hostRef.current) return;
      const rect = hostRef.current.getBoundingClientRect();
      const nextH = Math.round(rect.height);
      if (nextH <= 120) return;

      const delta = nextH - prevHeightRef.current;
      if (Math.abs(delta) < 2) return;

      prevHeightRef.current = nextH;
      setLockedHeight(nextH);

      const vw = window.innerWidth;
      const sameViewportWidth = vw === lastViewportWidthRef.current;
      lastViewportWidthRef.current = vw;

      if (sameViewportWidth && rect.top < 0) {
        compensateScrollShift(delta);
      } else {
        syncLenisDimensions();
      }
    });

    ro.observe(el);
    return () => ro.disconnect();
  }, [mounted]);

  // Notify parent of active mounted count for live HUD telemetry
  useEffect(() => {
    onMountChange?.(id, mounted);
    return () => onMountChange?.(id, false);
  }, [id, mounted, onMountChange]);

  // Hysteresis dual-observer: mount at 220px (with fast-scroll defer), unmount at 520px
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    let mountTimer: number | null = null;
    let isNearMountZone = false;

    const cancelPendingMount = () => {
      if (mountTimer !== null) {
        window.clearTimeout(mountTimer);
        mountTimer = null;
      }
    };

    const scheduleMount = (delayMs: number) => {
      cancelPendingMount();
      mountTimer = window.setTimeout(() => {
        mountTimer = null;
        if (!isNearMountZone || mountedRef.current) return;

        // If user is mid-flick at very high velocity or flying via Ctrl+K jump,
        // wait one brief beat so we don't hitch WebGL/Canvas on flyby specimens.
        if (scrollMetrics.isJumping || Math.abs(scrollMetrics.velocity) > 36) {
          scheduleMount(65);
          return;
        }

        if (hostRef.current) {
          const currentH = Math.round(hostRef.current.getBoundingClientRect().height);
          if (currentH > 120) {
            prevHeightRef.current = currentH;
          }
        }
        setMounted(true);
      }, delayMs);
    };

    const mountIO = new IntersectionObserver(
      (entries) => {
        const intersecting = entries[0]?.isIntersecting ?? false;
        isNearMountZone = intersecting;
        if (intersecting) {
          if (!mountedRef.current && mountTimer === null) {
            scheduleMount(75);
          }
        } else {
          cancelPendingMount();
        }
      },
      { rootMargin: '220px 0px 220px 0px', threshold: 0.001 }
    );

    const unmountIO = new IntersectionObserver(
      (entries) => {
        const withinKeepZone = entries[0]?.isIntersecting ?? false;
        if (!withinKeepZone) {
          isNearMountZone = false;
          cancelPendingMount();
          if (mountedRef.current && hostRef.current) {
            // Capture exact rendered height right before unmounting so delta === 0
            const exactH = Math.round(hostRef.current.getBoundingClientRect().height);
            if (exactH > 120) {
              prevHeightRef.current = exactH;
              setLockedHeight(exactH);
            }
            releaseSubtreeGpu(hostRef.current);
            setMounted(false);
          }
        }
      },
      { rootMargin: '520px 0px 520px 0px', threshold: 0.001 }
    );

    mountIO.observe(el);
    unmountIO.observe(el);

    return () => {
      cancelPendingMount();
      mountIO.disconnect();
      unmountIO.disconnect();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      id={mounted ? undefined : id}
      data-specimen-host={id}
      style={{
        contain: 'layout style',
        overflowAnchor: 'none',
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
