import { memo, ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  render: () => ReactNode;
}

type VisibilityHandler = (isIntersecting: boolean) => void;

const mountHandlers = new Map<Element, VisibilityHandler>();
const unmountHandlers = new Map<Element, VisibilityHandler>();

let sharedMountIO: IntersectionObserver | null = null;
let sharedUnmountIO: IntersectionObserver | null = null;

function getSharedMountIO(): IntersectionObserver {
  if (!sharedMountIO) {
    sharedMountIO = new IntersectionObserver(
      (entries) => {
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          const cb = mountHandlers.get(entry.target);
          cb?.(entry.isIntersecting);
        }
      },
      { rootMargin: '120px 0px 120px 0px', threshold: 0.001 }
    );
  }
  return sharedMountIO;
}

function getSharedUnmountIO(): IntersectionObserver {
  if (!sharedUnmountIO) {
    sharedUnmountIO = new IntersectionObserver(
      (entries) => {
        for (let i = 0; i < entries.length; i++) {
          const entry = entries[i];
          const cb = unmountHandlers.get(entry.target);
          cb?.(entry.isIntersecting);
        }
      },
      { rootMargin: '240px 0px 240px 0px', threshold: 0.001 }
    );
  }
  return sharedUnmountIO;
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
      let ctx2d: CanvasRenderingContext2D | null = null;
      try {
        ctx2d = canvas.getContext('2d');
      } catch {
        ctx2d = null;
      }
      if (ctx2d) {
        try {
          ctx2d.clearRect(0, 0, canvas.width, canvas.height);
        } catch {
          // Ignore
        }
      } else {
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
 * - Uses 2 shared singleton IntersectionObservers for all 90 specimens (instead of 180 observers).
 * - Strict hysteresis: mount within 120px of viewport (deferred during fast flick),
 *   unmount + reclaim GPU memory once >240px away so at most 1–2 specimens are ever active.
 * - Lazy `render()` callback + React.memo guarantees unmounted specimens pay 0 JSX cost.
 * - Offscreen placeholders use `contain: strict` + `content-visibility: auto`.
 */
export const ViewportMount = memo(function ViewportMount({
  id,
  title,
  minHeight = 960,
  initialMounted = false,
  onMountChange,
  render,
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

      if (sameViewportWidth && rect.top < 0) {
        compensateScrollShift(delta);
      } else {
        syncLenisDimensions();
      }
    }
  }, [mounted]);

  // Continue tracking dynamic height adjustments while mounted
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

  // Shared dual-observer hysteresis: mount at 120px, unmount + free GPU at 240px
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

        // Defer mounting while user is flick-scrolling fast or mid-jump
        if (scrollMetrics.isJumping || Math.abs(scrollMetrics.velocity) > 28) {
          scheduleMount(75);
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

    const onMountZone: VisibilityHandler = (intersecting) => {
      isNearMountZone = intersecting;
      if (intersecting) {
        if (!mountedRef.current && mountTimer === null) {
          scheduleMount(65);
        }
      } else {
        cancelPendingMount();
      }
    };

    const onKeepZone: VisibilityHandler = (withinKeepZone) => {
      if (!withinKeepZone) {
        isNearMountZone = false;
        cancelPendingMount();
        if (mountedRef.current && hostRef.current) {
          const exactH = Math.round(hostRef.current.getBoundingClientRect().height);
          if (exactH > 120) {
            prevHeightRef.current = exactH;
            setLockedHeight(exactH);
          }
          releaseSubtreeGpu(hostRef.current);
          setMounted(false);
        }
      }
    };

    const mIO = getSharedMountIO();
    const uIO = getSharedUnmountIO();
    mountHandlers.set(el, onMountZone);
    unmountHandlers.set(el, onKeepZone);
    mIO.observe(el);
    uIO.observe(el);

    return () => {
      cancelPendingMount();
      mountHandlers.delete(el);
      unmountHandlers.delete(el);
      mIO.unobserve(el);
      uIO.unobserve(el);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      id={mounted ? undefined : id}
      data-specimen-host={id}
      style={
        mounted
          ? {
              contain: 'layout style',
              overflowAnchor: 'none',
            }
          : {
              contain: 'strict',
              contentVisibility: 'auto',
              containIntrinsicSize: `auto ${lockedHeight}px`,
              overflowAnchor: 'none',
              minHeight: lockedHeight,
              height: lockedHeight,
            }
      }
    >
      {mounted ? (
        render()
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
            scrollMarginTop: 104,
          }}
        >
          <span>已释放显存休眠 · 停留即瞬间唤醒：{title}</span>
        </div>
      )}
    </div>
  );
});
