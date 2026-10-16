/* The only part of the 3D desk in the main bundle: feature detection,
   prefetching on intent, URL state, and a tiny event bus between the page and
   the lazy chunks. Never import three.js (or anything that does) here. */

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

/* Hover, focus or touch on the button: start downloading, nothing renders yet. */
export function prefetch3D() {
  if (!supportsWebGL2()) return;
  loadSnapshot().then((m) => m.warmFonts()).catch(() => {});
  loadExperience().catch(() => {});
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
