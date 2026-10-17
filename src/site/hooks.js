import { useEffect, useState } from 'react';
import { frame, cancelFrame } from 'framer-motion';
import Lenis from 'lenis';

/* The current frame's timestamp, the same value requestAnimationFrame passes
   its callbacks, so everything animated in one frame agrees on the time. */
export const frameTime = () => document.timeline?.currentTime ?? performance.now();

/* ─── Lenis (shared by every page) ───────────────────────────────────────── */
export function useLenis() {
  const [lenis, setLenis] = useState(null);
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const l = new Lenis({ lerp: 0.12, smoothWheel: !preference.matches, syncTouch: false, wheelMultiplier: 1, touchMultiplier: 1 });
    window.__lenis = l;
    setLenis(l);
    // Advance scroll before Motion measures its scroll-linked transforms.
    // Motion stamps its frames with performance.now() at whatever moment its
    // callback runs, which wobbles with input handling; on a 120–165Hz screen
    // that wobble is a large share of a frame and turns into uneven scroll
    // steps. The document timeline holds the frame's own (vsync) time.
    const loop = () => l.raf(frameTime());
    frame.setup(loop, true);
    const changePreference = () => { l.options.smoothWheel = !preference.matches; };
    preference.addEventListener('change', changePreference);
    return () => {
      cancelFrame(loop);
      preference.removeEventListener('change', changePreference);
      l.destroy();
      window.__lenis = null;
    };
  }, []);
  return lenis;
}

/* Runs fn once the page has been still for `quiet` ms, so heavy one-off work
   (pdf.js, large DOM inserts) lands in a pause rather than mid-glide, where
   it would drop frames. Returns a cancel function. */
export function whenScrollSettles(fn, quiet = 250) {
  const lenis = window.__lenis;
  let timer = 0;
  let done = false;
  const stop = () => {
    clearTimeout(timer);
    if (lenis) lenis.off('scroll', arm);
    else window.removeEventListener('scroll', arm);
  };
  const run = () => { if (!done) { done = true; stop(); fn(); } };
  function arm() { clearTimeout(timer); timer = setTimeout(run, quiet); }
  if (lenis) lenis.on('scroll', arm);
  else window.addEventListener('scroll', arm, { passive: true });
  arm();
  return () => { done = true; stop(); };
}

export function useMedia(query) {
  const [match, setMatch] = useState(() => typeof window !== 'undefined' && window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const fn = () => setMatch(mq.matches);
    fn();
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, [query]);
  return match;
}
