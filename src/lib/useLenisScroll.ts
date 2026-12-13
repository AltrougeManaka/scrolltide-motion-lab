import { useEffect, useRef } from 'react';
import Lenis from 'lenis';

export interface ScrollMetrics {
  scrollY: number;
  progress: number;
  velocity: number;
  limit: number;
  isJumping: boolean;
}

export const scrollMetrics: ScrollMetrics = {
  scrollY: 0,
  progress: 0,
  velocity: 0,
  limit: 1,
  isJumping: false,
};

let activeLenis: Lenis | null = null;
let jumpSafetyTimer: number | null = null;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function clearJumpFlag() {
  scrollMetrics.isJumping = false;
  if (jumpSafetyTimer !== null) {
    window.clearTimeout(jumpSafetyTimer);
    jumpSafetyTimer = null;
  }
}

function resolveScrollTarget(target: string | number): number | HTMLElement | string {
  if (typeof target !== 'string') return target;
  if (target.startsWith('#')) {
    const id = target.slice(1);
    const host = document.querySelector<HTMLElement>(`[data-specimen-host="${id}"]`);
    if (host) return host;
  }
  return target;
}

export function scrollToSection(target: string | number) {
  const resolved = resolveScrollTarget(target);
  if (activeLenis) {
    activeLenis.dimensions.resize();
    scrollMetrics.isJumping = true;
    if (jumpSafetyTimer !== null) window.clearTimeout(jumpSafetyTimer);
    jumpSafetyTimer = window.setTimeout(clearJumpFlag, 1400);

    activeLenis.scrollTo(resolved, {
      duration: 1.05,
      offset: target === '#shaders' || target === 0 ? 0 : -100,
      onComplete: () => {
        clearJumpFlag();
        // Re-align once cleanly in case target specimen mounted right at arrival
        if (typeof target === 'string' && activeLenis) {
          const finalEl = resolveScrollTarget(target);
          if (finalEl instanceof HTMLElement) {
            const top = finalEl.getBoundingClientRect().top;
            const desiredTop = target === '#shaders' ? 0 : 100;
            if (Math.abs(top - desiredTop) > 12) {
              activeLenis.dimensions.resize();
              activeLenis.scrollTo(finalEl, { immediate: true, force: true, offset: -desiredTop });
            }
          }
        }
      },
    });
    return;
  }
  if (typeof resolved === 'number') {
    window.scrollTo({ top: resolved, behavior: 'smooth' });
  } else if (resolved instanceof HTMLElement) {
    resolved.scrollIntoView({ behavior: 'smooth' });
  } else {
    document.querySelector(resolved)?.scrollIntoView({ behavior: 'smooth' });
  }
}

/**
 * Refresh Lenis scroll limit without aborting an in-flight smooth scroll.
 */
export function syncLenisDimensions() {
  activeLenis?.dimensions.resize();
}

/**
 * Immediately snap scroll to top (used when switching specimen categories)
 * and sync Lenis dimensions so scroll limits never drift.
 */
export function scrollImmediateTop() {
  clearJumpFlag();
  if (activeLenis) {
    activeLenis.reset();
    activeLenis.dimensions.resize();
    activeLenis.scrollTo(0, { immediate: true, force: true });
    window.requestAnimationFrame(() => {
      activeLenis?.dimensions.resize();
    });
    return;
  }
  window.scrollTo({ top: 0, behavior: 'auto' });
}

/**
 * Synchronously compensates for a height change occurring above the viewport
 * (e.g. a virtualized specimen mounting above the current scroll position)
 * so visible content stays locked to the exact pixel and active Lenis inertia
 * continues seamlessly without jumping or fighting browser scroll anchoring.
 */
export function compensateScrollShift(delta: number) {
  if (!Number.isFinite(delta) || Math.abs(delta) < 1) return;

  if (!activeLenis) {
    window.scrollBy(0, delta);
    return;
  }

  const lenis = activeLenis;
  lenis.dimensions.resize();

  // Never cancel an active programmatic jump (Ctrl+K / stepper); arrival re-aligns cleanly.
  if (scrollMetrics.isJumping) {
    return;
  }

  const limit = Math.max(0, lenis.limit);
  const wasSmooth = lenis.isScrolling === 'smooth';
  const prevCurrent = wasSmooth ? lenis.animatedScroll : window.scrollY;
  const prevTarget = wasSmooth ? lenis.targetScroll : prevCurrent;
  const nextCurrent = clamp(prevCurrent + delta, 0, limit);
  const nextTarget = clamp(prevTarget + delta, 0, limit);

  // Reset first so lenis.targetScroll !== nextCurrent (avoids Lenis early-return no-op)
  lenis.reset();
  if (Math.abs(nextCurrent - lenis.actualScroll) >= 0.5) {
    lenis.scrollTo(nextCurrent, { immediate: true, force: true });
  }

  if (wasSmooth && Math.abs(nextTarget - nextCurrent) > 0.5) {
    lenis.scrollTo(nextTarget, {
      programmatic: false,
      lerp: lenis.options.lerp,
    });
  }
}

export function useLenisScroll() {
  const rafRef = useRef<number>(0);

  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const progressEl = document.getElementById('lab-progress-bar');

    const updateFallback = () => {
      const limit = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const y = window.scrollY;
      scrollMetrics.scrollY = y;
      scrollMetrics.limit = limit;
      scrollMetrics.progress = Math.min(1, Math.max(0, y / limit));
      scrollMetrics.velocity = 0;
      if (progressEl) {
        progressEl.style.transform = `scaleX(${scrollMetrics.progress})`;
      }
    };

    if (prefersReduced) {
      updateFallback();
      window.addEventListener('scroll', updateFallback, { passive: true });
      return () => window.removeEventListener('scroll', updateFallback);
    }

    const lenis = new Lenis({
      lerp: 0.085,
      wheelMultiplier: 0.95,
      smoothWheel: true,
    });
    activeLenis = lenis;

    // If user manually wheels/touches during a programmatic jump, yield immediately
    const onUserInterrupt = () => {
      if (scrollMetrics.isJumping) {
        clearJumpFlag();
      }
    };
    window.addEventListener('wheel', onUserInterrupt, { passive: true });
    window.addEventListener('touchstart', onUserInterrupt, { passive: true });

    lenis.on('scroll', (e) => {
      scrollMetrics.scrollY = e.scroll;
      scrollMetrics.limit = Math.max(1, e.limit);
      scrollMetrics.progress = e.progress;
      scrollMetrics.velocity = e.velocity;
      if (progressEl) {
        progressEl.style.transform = `scaleX(${e.progress})`;
      }
    });

    // Clamp single-frame dt to <= 32ms so a synchronous WebGL/Canvas mount hitch
    // never causes Lenis to leap forward in one giant step.
    let lastRawNow = 0;
    let virtualTime = 0;

    const raf = (now: number) => {
      if (lastRawNow === 0) {
        lastRawNow = now;
        virtualTime = now;
      } else {
        const dt = Math.min(32, Math.max(0, now - lastRawNow));
        lastRawNow = now;
        virtualTime += dt;
      }
      lenis.raf(virtualTime);
      rafRef.current = requestAnimationFrame(raf);
    };
    rafRef.current = requestAnimationFrame(raf);

    return () => {
      clearJumpFlag();
      window.removeEventListener('wheel', onUserInterrupt);
      window.removeEventListener('touchstart', onUserInterrupt);
      cancelAnimationFrame(rafRef.current);
      lenis.destroy();
      if (activeLenis === lenis) {
        activeLenis = null;
      }
    };
  }, []);
}
