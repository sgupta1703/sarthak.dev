import { useCallback, useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { QUALITY } from '../config';
import { detectTier } from '../launch';
import { desk, useDesk } from '../store';
import { programsLinked, warmPrograms } from './warm';

/* Picks the render tier and the pixel ratio.

   The starting tier comes from the GPU's benchmark (launch.js, started on
   intent). While the desk runs, PerformanceMonitor trades pixel ratio for
   frame rate first and drops a tier only when that isn't enough.
   `quality high|mid|low` in the terminal, or ?quality= in the URL, pins a
   tier; `quality auto` hands it back.

   Also stops rendering while the tab is hidden. */
const TIERS = ['low', 'mid', 'high'];
// A fixed target avoids chasing 120/144Hz refresh rates at the expense of
// resolution. The gap keeps ordinary frame-time variation from changing DPR.
const frameBounds = () => [45, 58];
const fromUrl = () => {
  const q = new URLSearchParams(window.location.search).get('quality');
  return TIERS.includes(q) ? q : null;
};
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function Quality() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const setDpr = useThree((s) => s.setDpr);
  const setFrameloop = useThree((s) => s.setFrameloop);
  const clock = useThree((s) => s.clock);
  const get = useThree((s) => s.get);
  const quality = useDesk((s) => s.quality);
  const mode = useDesk((s) => s.qualityMode);
  const ready = useDesk((s) => s.phase === 'ready');
  const factor = useRef(1);
  const urlApplied = useRef(false);
  const pinned = mode !== 'auto';

  const applyDpr = useCallback(() => {
    const [min, max] = QUALITY[useDesk.getState().quality].dpr;
    const device = window.devicePixelRatio || 1;
    const top = Math.min(device, max);
    const low = Math.min(device, min);
    const dpr = Math.round((low + (top - low) * factor.current) * 4) / 4;
    setDpr(dpr);
    desk.dpr = dpr;
    if (useDesk.getState().renderDpr !== dpr) useDesk.setState({ renderDpr: dpr });
  }, [setDpr]);

  // The tier: pinned, or detected (launch.js; started on intent, remembered per GPU).
  useEffect(() => {
    // A URL preference seeds this visit; the visible controls can override it.
    if (!urlApplied.current) {
      urlApplied.current = true;
      const initial = fromUrl();
      if (initial && initial !== mode) {
        useDesk.setState({ quality: initial, qualityMode: initial });
        return undefined;
      }
    }
    factor.current = 1;
    if (mode !== 'auto') { useDesk.setState({ quality: mode }); applyDpr(); return undefined; }
    let cancelled = false;
    detectTier().then((result) => {
      if (!result) return;
      desk.gpu = result;
      if (cancelled || useDesk.getState().qualityMode !== 'auto') return;
      useDesk.setState({ quality: result.tier });
      applyDpr();
    });
    return () => { cancelled = true; };
  }, [mode, applyDpr]);

  useEffect(() => { applyDpr(); }, [quality, applyDpr]);

  // A tier change swaps lights, shadows and effects, so every material needs
  // a new program. Hold the last frame while they link (systems/warm.js)
  // rather than freezing while each one links in turn. Before the scene is
  // first drawn, Morph does the same.
  useEffect(() => {
    let hold = 0;
    const unsubscribe = useDesk.subscribe((s, prev) => {
      if (s.quality === prev.quality || !s.compiled) return;
      const id = ++hold;
      desk.holding = true;
      useDesk.setState({ switching: s.quality });
      setFrameloop('never');
      // 'never' doesn't cancel frames r3f has already queued (up to two). One
      // drawn after the new tier commits would link every new program in
      // turn, blocking the page for seconds before the warm-up even starts.
      get().internal.frames = 0;
      (async () => {
        const alive = () => id === hold;
        try {
          // Let the new tier commit: lights, shadow casting, the effect passes.
          await pause(50);
          if (!alive()) return;
          const { quality: tier } = useDesk.getState();
          const composer = QUALITY[tier].post !== 'none';
          await warmPrograms(gl, scene, camera, { composer, alive });
          await programsLinked(gl, { alive });
        } catch {
          // A failed warm-up can compile on the next draw. Context restoration
          // also needs an active render loop; neither failure should hold it.
        } finally {
          // A superseding tier change owns the hold until its own warm-up ends.
          if (alive()) {
            desk.holding = false;
            useDesk.setState({ switching: null });
            const { phase } = useDesk.getState();
            if (phase !== 'parked' && phase !== 'hidden' && !document.hidden) {
              clock.getDelta();
              setFrameloop('always');
            }
          }
        }
      })();
    });
    return () => {
      hold++;
      desk.holding = false;
      useDesk.setState({ switching: null });
      unsubscribe();
    };
  }, [gl, scene, camera, clock, get, setFrameloop]);

  // Nothing to draw while the tab is hidden; the first frame back shouldn't
  // see the whole time away as one huge step.
  useEffect(() => {
    const onVisibility = () => {
      const { phase } = useDesk.getState();
      // Boot and exit also need frames. A quality change can finish linking
      // while the tab is hidden during exit; resume that animation on return.
      if (phase === 'hidden' || phase === 'parked') return;
      if (document.hidden) setFrameloop('never');
      else if (!desk.holding) { clock.getDelta(); setFrameloop('always'); }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [setFrameloop, clock]);

  if (!ready || pinned) return null;
  // Unlimited flipflops keep sampling after repeated DPR changes.
  return (
    <PerformanceMonitor
      key={`${quality}:${mode}`}
      factor={factor.current}
      step={0.2}
      bounds={frameBounds}
      ms={300}
      iterations={10}
      flipflops={Infinity}
      onChange={({ factor: f }) => {
        // Exhaust this tier's DPR range before stepping down. Handle both in
        // one callback so onChange cannot overwrite the new tier's factor.
        const i = TIERS.indexOf(useDesk.getState().quality);
        if (f <= 0.01 && i > 0) {
          factor.current = 0.5;
          useDesk.setState({ quality: TIERS[i - 1] });
        } else factor.current = f;
        applyDpr();
      }}
    />
  );
}
