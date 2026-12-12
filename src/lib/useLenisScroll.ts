import { useEffect, useRef } from 'react';
import Lenis from 'lenis';

export interface ScrollMetrics {
  scrollY: number;
  progress: number;
  velocity: number;
  limit: number;
}

export const scrollMetrics: ScrollMetrics = {
  scrollY: 0,
  progress: 0,
  velocity: 0,
  limit: 1,
};

let activeLenis: Lenis | null = null;

export function scrollToSection(target: string | number) {
  if (activeLenis) {
    activeLenis.scrollTo(target, { duration: 1.25 });
    return;
  }
  if (typeof target === 'number') {
    window.scrollTo({ top: target, behavior: 'smooth' });
  } else {
    document.querySelector(target)?.scrollIntoView({ behavior: 'smooth' });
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

    lenis.on('scroll', (e) => {
      scrollMetrics.scrollY = e.scroll;
      scrollMetrics.limit = Math.max(1, e.limit);
      scrollMetrics.progress = e.progress;
      scrollMetrics.velocity = e.velocity;
      if (progressEl) {
        progressEl.style.transform = `scaleX(${e.progress})`;
      }
    });

    const raf = (time: number) => {
      lenis.raf(time);
      rafRef.current = requestAnimationFrame(raf);
    };
    rafRef.current = requestAnimationFrame(raf);

    return () => {
      cancelAnimationFrame(rafRef.current);
      lenis.destroy();
      if (activeLenis === lenis) {
        activeLenis = null;
      }
    };
  }, []);
}
