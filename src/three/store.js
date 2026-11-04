import { create } from 'zustand';
import { cachedTier } from './launch';

const STORAGE = 'desk3d';
const TIERS = ['high', 'mid', 'low'];

function load() {
  try { return JSON.parse(localStorage.getItem(STORAGE)) || {}; }
  catch { return {}; }
}

function save(patch) {
  try { localStorage.setItem(STORAGE, JSON.stringify({ ...load(), ...patch })); }
  catch { /* Private windows and blocked storage: the desk still works, it just forgets. */ }
}

const saved = load();

/* phase: hidden → boot → entering → ready → exiting → parked
   focus: 'overview' or a desk object id; transit is true while the camera flies. */
export const useDesk = create((set, get) => ({
  phase: 'hidden',
  entry: 'morph',
  focus: 'overview',
  transit: false,
  hovered: null,
  panel: null,            // { kind, id } of the open detail panel
  inspect: false,         // SubjuGator held in front of the camera
  card: null,             // project id of the corkboard card in hand
  book: null,             // book pulled from the stack
  // A pinned tier, else the one detected for this GPU last time (confirmed before any shader compiles).
  quality: TIERS.includes(saved.quality) ? saved.quality : TIERS.includes(cachedTier()) ? cachedTier() : 'high',
  qualityMode: TIERS.includes(saved.quality) ? saved.quality : 'auto',
  reducedMotion: false,
  portrait: false,
  postOn: false,          // effects run once the screen has switched to the terminal
  compiled: false,        // the scene's shaders are linked and it's being drawn (systems/warm.js)
  switching: null,        // the tier whose shaders are linking while the last frame holds (systems/Quality.jsx)
  lamp: true,
  lights: true,           // `lights off` from the terminal
  party: false,           // Konami code
  phoneAwake: false,
  physics: false,         // Rapier loaded and props are live
  sound: saved.sound ?? true,
  audioUnlocked: false,
  achievements: saved.achievements || [],
  firstVisit: !saved.visited,
  counters: { squeaks: 0, baskets: 0 },
  toasts: [],
  paletteOpen: false,
  terminalFocused: false,

  set: (patch) => set(patch),
  setSound(on) { save({ sound: on }); set({ sound: on }); },
  setQualityMode(mode) { save({ quality: mode }); set(mode === 'auto' ? { qualityMode: mode } : { qualityMode: mode, quality: mode }); },
  markVisited() { save({ visited: true }); set({ firstVisit: false }); },
  unlock(id) {
    const { achievements } = get();
    if (achievements.includes(id)) return false;
    const next = [...achievements, id];
    save({ achievements: next });
    set({ achievements: next });
    return true;
  },
  toast(toast) {
    const id = `${Date.now()}-${Math.random()}`;
    set((s) => ({ toasts: [...s.toasts, { id, ...toast }] }));
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), toast.duration || 4200);
  },
  bump(counter) {
    const counters = { ...get().counters, [counter]: get().counters[counter] + 1 };
    set({ counters });
    return counters[counter];
  },
}));

/* Imperative handles set by systems inside the canvas (camera director,
   terminal, audio). Plain module state so callers outside React can reach them. */
export const desk = {
  focus: () => {},
  back: () => {},
  exit: () => {},
  bridge: null,
  terminal: null,
  audio: null,
  physics: {},
  camera: null,
  gl: null,
  environment: null,      // resolves once the prefiltered environment is set (systems/Lighting.jsx)
  holding: false,         // rendering paused while a new tier's shaders link (systems/Quality.jsx)
};
