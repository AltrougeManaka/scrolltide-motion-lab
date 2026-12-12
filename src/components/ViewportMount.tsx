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
 * Zero-jump viewport virtualizer:
 * - Mounts a specimen smoothly ~380px before it enters the viewport.
 * - Tracks its exact rendered height via ResizeObserver while mounted.
 * - Unmounts the entire subtree (freeing WebGL, Canvas buffers & rAF loops)
 *   once scrolled >380px away, holding the exact measured height so the
 *   scrollbar & Lenis smooth scroll never jump by even 1px.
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

  // Mount near viewport, cleanly unmount when scrolled far above or below
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        const isNear = entries[0]?.isIntersecting ?? false;
        setMounted(isNear);
      },
      { rootMargin: '380px 0px 380px 0px', threshold: 0.001 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (mounted) {
    return (
      <div ref={hostRef} data-specimen-host={id}>
        {children}
      </div>
    );
  }

  return (
    <div
      ref={hostRef}
      id={id}
      data-specimen-host={id}
      style={{
        height: lockedHeight,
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
      <span>已自动卸载释放显存 · 滚近即瞬间唤醒：{title}</span>
    </div>
  );
}
