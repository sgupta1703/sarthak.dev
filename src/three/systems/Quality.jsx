import { useCallback, useEffect, useRef } from 'react';
import { useThree } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { getGPUTier } from 'detect-gpu';
import { QUALITY } from '../config';
import { desk, useDesk } from '../store';

/* Picks the render tier and the pixel ratio.

   detect-gpu sets the starting tier from the GPU's benchmark (the benchmark
   files are self-hosted under /3d/benchmarks). While the desk runs,
   PerformanceMonitor trades pixel ratio for frame rate first and drops a tier
   only when that isn't enough. `quality high|mid|low` in the terminal, or
   ?quality= in the URL, pins a tier; `quality auto` hands it back.

   Also stops rendering while the tab is hidden. */
const TIERS = ['low', 'mid', 'high'];
const fromUrl = () => {
  const q = new URLSearchParams(window.location.search).get('quality');
  return TIERS.includes(q) ? q : null;
};

function startingTier(result) {
  const mobile = !!result.isMobile;
  let tier;
  // GPUs newer than the benchmark data come back as FALLBACK: assume they're
  // capable and let the monitor step down if they aren't.
  if (result.type === 'FALLBACK') tier = 'high';
  else if (result.type === 'BLOCKLISTED' || result.type === 'WEBGL_UNSUPPORTED') tier = 'low';
  else tier = result.tier >= 3 ? 'high' : result.tier === 2 ? 'mid' : 'low';
  return mobile && tier === 'high' ? 'mid' : tier;
}

export default function Quality() {
  const gl = useThree((s) => s.gl);
  const setDpr = useThree((s) => s.setDpr);
  const setFrameloop = useThree((s) => s.setFrameloop);
  const clock = useThree((s) => s.clock);
  const quality = useDesk((s) => s.quality);
  const mode = useDesk((s) => s.qualityMode);
  const ready = useDesk((s) => s.phase === 'ready');
  const factor = useRef(1);
  const pinned = mode !== 'auto' || !!fromUrl();

  const applyDpr = useCallback(() => {
    const [min, max] = QUALITY[useDesk.getState().quality].dpr;
    const device = window.devicePixelRatio || 1;
    const top = Math.min(device, max);
    const low = Math.min(device, min);
    const dpr = Math.round((low + (top - low) * factor.current) * 4) / 4;
    setDpr(dpr);
    desk.dpr = dpr;
  }, [setDpr]);

  // The tier: pinned, or detected once per visit.
  useEffect(() => {
    const pin = fromUrl() || (mode !== 'auto' ? mode : null);
    if (pin) { useDesk.setState({ quality: pin }); return undefined; }
    if (desk.gpuTier) { useDesk.setState({ quality: desk.gpuTier }); return undefined; }
    let cancelled = false;
    getGPUTier({ glContext: gl.getContext(), benchmarksURL: '/3d/benchmarks' })
      .then((result) => {
        desk.gpu = result;
        desk.gpuTier = startingTier(result);
        if (!cancelled && useDesk.getState().qualityMode === 'auto') useDesk.setState({ quality: desk.gpuTier });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [gl, mode]);

  useEffect(() => { applyDpr(); }, [quality, applyDpr]);

  // Nothing to draw while the tab is hidden; the first frame back shouldn't
  // see the whole time away as one huge step.
  useEffect(() => {
    const onVisibility = () => {
      const { phase } = useDesk.getState();
      if (phase !== 'ready' && phase !== 'entering') return;
      if (document.hidden) setFrameloop('never');
      else { clock.getDelta(); setFrameloop('always'); }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [setFrameloop, clock]);

  if (!ready || pinned) return null;
  return (
    <PerformanceMonitor
      key={quality}
      factor={factor.current}
      step={0.2}
      flipflops={4}
      onChange={({ factor: f }) => { factor.current = f; applyDpr(); }}
      onDecline={({ factor: f }) => {
        // Already at the tier's lowest pixel ratio: step down a tier.
        const i = TIERS.indexOf(useDesk.getState().quality);
        if (f <= 0.01 && i > 0) {
          useDesk.setState({ quality: TIERS[i - 1] });
          factor.current = 0.5;
        }
      }}
    />
  );
}
