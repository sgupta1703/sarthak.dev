/* The only part of the 3D desk in the main bundle: feature detection,
   prefetching on intent, URL state, and a tiny event bus between the page and
   the lazy chunks. Never import three.js (or anything that does) here. */
import { MODELS } from './scene/models';

let webgl2 = null;
export function supportsWebGL2() {
  if (webgl2 !== null) return webgl2;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    webgl2 = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl2 = false;
  }
  return webgl2;
}

let experience = null;
let snapshot = null;
export const loadExperience = () => (experience ||= import('./Experience.jsx').catch((error) => { experience = null; throw error; }));
export const loadSnapshot = () => (snapshot ||= import('./snapshot.js').catch((error) => { snapshot = null; throw error; }));

/* Hover, focus or touch on the button: start downloading, nothing renders yet.
   The models start alongside the code. The GPU check waits for the click
   (View3DHost starts it): it makes a WebGL context, and on some drivers that
   stalls the page's own drawing a while later, which someone who only hovered
   and kept scrolling the home page shouldn't pay for. */
export function prefetch3D() {
  if (!supportsWebGL2()) return;
  loadSnapshot().then((m) => m.warmFonts()).catch(() => {});
  loadExperience().catch(() => {});
  preloadModels();
}

let preloaded = false;
function preloadModels() {
  if (preloaded) return;
  preloaded = true;
  // Matches the loader's fetch (CORS mode, same-origin credentials), so it's reused.
  for (const href of MODELS) {
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'fetch';
    link.crossOrigin = 'anonymous';
    link.href = href;
    document.head.append(link);
  }
}

/* The starting render tier, from the GPU's benchmark (detect-gpu, benchmark
   files self-hosted under /3d/benchmarks). It decides shadows and effects, so
   the desk compiles its shaders only once it's known. Remembered per GPU and
   screen (the benchmark picks the frame rate for the nearest resolution), so a
   return visit skips the benchmark download. */
const GPU_KEY = 'desk3d-gpu';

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

function readGpu() {
  try {
    const cached = JSON.parse(localStorage.getItem(GPU_KEY));
    return ['high', 'mid', 'low'].includes(cached?.tier) && typeof cached.key === 'string' ? cached : null;
  }
  catch { return null; }
}

/* The last detected tier, synchronously, as a first guess before detectTier() confirms it. */
export const cachedTier = () => readGpu()?.tier ?? null;

let gpu = null;
export function detectTier() {
  gpu ||= (async () => {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return null;
    try {
      // Firefox reports the real renderer in RENDERER and warns about the extension.
      const info = /Firefox/.test(navigator.userAgent) ? null : gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER);
      const key = `${renderer}|${window.screen.width}x${window.screen.height}@${window.devicePixelRatio}`;
      const cached = readGpu();
      if (cached?.key === key && cached.tier) return cached;
      const { getGPUTier } = await import('detect-gpu');
      const result = await getGPUTier({ glContext: gl, benchmarksURL: '/3d/benchmarks' });
      const value = { key, tier: startingTier(result), gpu: result.gpu || '' };
      // FALLBACK also covers a failed benchmark download, so only a real answer is kept.
      if (result.type === 'BENCHMARK' || result.type === 'BLOCKLISTED') {
        try { localStorage.setItem(GPU_KEY, JSON.stringify(value)); } catch { /* blocked storage: detect again next visit */ }
      }
      return value;
    } finally {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  })().catch(() => {
    gpu = null;
    return null;
  });
  return gpu;
}

export function open3D(detail = {}) {
  window.dispatchEvent(new CustomEvent('desk:open', { detail }));
}

/* ?view=3d[&focus=shelf] */
export function readDeskUrl(search = window.location.search) {
  const params = new URLSearchParams(search);
  if (params.get('view') !== '3d') return null;
  return { focus: params.get('focus') || null };
}

export function deskUrl(focus) {
  const params = new URLSearchParams(window.location.search);
  params.set('view', '3d');
  if (focus && focus !== 'overview') params.set('focus', focus);
  else params.delete('focus');
  return `${window.location.pathname}?${params}${window.location.hash}`;
}

export function pageUrl() {
  const params = new URLSearchParams(window.location.search);
  params.delete('view');
  params.delete('focus');
  const query = params.toString();
  return `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
}
