/* Smooth scrolling for the whole site, with Lenis. A mouse wheel moves in
   notches, so it glides between them. A trackpad already moves smoothly under
   the fingers and has its own momentum: smoothing that much more only makes the
   page lag behind the hand, so it gets a light touch. Phones and keys keep what
   the system does. With reduced motion nothing glides, and while the 3D desk is
   open the wheel is the desk's.

   Some places on a page are worth a look (`setStops`), and it helps with those:
   one scroll can't carry past the next of them, only up to it, and the one after
   goes on; and a scroll that ends just short of one is brought there. In between,
   the page is entirely the visitor's. On a touch screen the browser does the
   scrolling: a finger goes where it likes, and only what's left of a swipe once
   it's lifted is stopped or helped along.

   There's one clock. Whatever draws in step with the scroll (the film) asks for
   it with onFrame and is called right after the scroll has moved, so the
   picture is never a frame behind the page. */
import Lenis from 'lenis';

// How much of what's left is covered each 60th of a second: lower is longer.
const WHEEL = 0.115;
const TRACKPAD = 0.26;

// At a stop: how long further scrolling is let go by at the least, so what's left
// of a push ends there. After that it takes a new push. On a trackpad that shows:
// what's left of the last one only ever slows down. A wheel is all the same step,
// so there it's a pause, or turning on for so long that it must be meant.
const HOLD = 320;
const LET_GO = 800;
// How near a stop is near enough to be brought to it, in screens: ahead, behind.
const NEAR = [0.42, 0.1];

const frames = new Set();
let stops = [];
let caught = null; // the stop it's at or on its way to: { y, dir, since }
let push = { at: 0, size: 0, dir: 0, rises: 0, open: false }; // the latest scroll
let lenis = null;
let raf = 0;
let last = 0;
let sure = -1e9; // when it was last surely a trackpad
let held = false;

const inDesk = () => document.documentElement.classList.contains('is-3d');

/* Notches are big, whole and apart; a trackpad sends a stream of small steps. */
function isTrackpad(e) {
  const gap = e.timeStamp - last;
  last = e.timeStamp;
  if (e.deltaMode !== 0) return false;
  const step = Math.abs(e.deltaY);
  // One push of a trackpad has steps of every size: what it was, it still is.
  if (step < 40 || (gap < 40 && step % 1 !== 0) || (gap < 24 && step < 90)) sure = e.timeStamp;
  return e.timeStamp - sure < 400;
}

/* Holds a scroll to the next stop. Returns false for one to ignore. */
function guide(data, pad) {
  const { event } = data;
  const dir = Math.sign(data.deltaY);
  if (!dir || !stops.length || event.ctrlKey) return true;
  const now = event.timeStamp;
  const size = Math.abs(data.deltaY);
  const gap = now - push.at;
  const rested = caught?.since ? now - caught.since : 0;
  // Only once it has held: before that, it's the push that got here, still growing.
  const rises = rested > HOLD ? push.rises + (size > push.size ? 1 : 0) : 0;
  const fresh = pad ? gap > 500 || (gap > 200 && size > push.size) || size > push.size * 1.6 + 6 || rises > 2 : gap > 200;
  push = { at: now, size, dir, rises, open: true };
  if (caught && caught.dir === dir && (rested < HOLD || (!fresh && (pad || rested < LET_GO)))) {
    if (event.cancelable) event.preventDefault();
    push.open = false;
    return false;
  }
  caught = null;
  const to = lenis.targetScroll;
  const next = dir > 0 ? stops.find((y) => y > to + 2) : stops.findLast((y) => y < to - 2);
  if (next !== undefined && (to + data.deltaY - next) * dir >= 0) {
    data.deltaY = next - to;
    caught = { y: next, dir, since: 0 };
  }
  return true;
}

/* Touch. `y` is where the page was a frame ago, `idle` since when it's been still. */
const finger = { down: false, y: 0, idle: 0, swiped: false, from: 0 };
function onTouch(e) {
  if (e.type === 'touchstart') {
    Object.assign(finger, { down: true, swiped: false, from: window.scrollY });
    caught = null;
  } else if (!e.touches.length) {
    Object.assign(finger, { down: false, swiped: true, y: window.scrollY, idle: performance.now() });
    push = { at: performance.now(), size: 0, dir: Math.sign(window.scrollY - finger.from), rises: 0, open: true };
  }
}

/* Once a frame: stops a swipe that's about to run past a stop. */
function brake(now) {
  // Asking where the page is has the browser work it out: only when there's a reason to.
  if (finger.down || !finger.swiped) return;
  const y = window.scrollY;
  const step = y - finger.y;
  finger.y = y;
  if (Math.abs(step) > 0.5) finger.idle = now;
  if (inDesk()) return;
  if (now - finger.idle > 120) { finger.swiped = false; return; }
  push.at = now;
  const dir = Math.sign(step);
  // It'll be a step further by the next frame.
  const at = dir > 0 ? stops.find((s) => s > y - step && s <= y + step) : stops.findLast((s) => s < y - step && s >= y + step);
  if (!dir || at === undefined || Math.abs(at - finger.from) < 4) return;
  // Taking the page's scrolling away for a moment is what ends the browser's own.
  const { classList } = document.documentElement;
  classList.add('is-braking');
  window.scrollTo({ top: at, behavior: 'instant' });
  requestAnimationFrame(() => { classList.remove('is-braking'); });
  Object.assign(finger, { swiped: false, y: at });
  push.open = false;
}

/* A scroll that has ended close to a stop goes the rest of the way. */
function settle(now) {
  if (caught && !caught.since && Math.abs(lenis.animatedScroll - caught.y) < 6) caught.since = now;
  if (!push.open || caught || finger.down || now - push.at < 200 || inDesk() || Math.abs(lenis.targetScroll - lenis.animatedScroll) > 2) return;
  push.open = false;
  const y = position();
  const h = window.innerHeight;
  const near = stops.find((s) => { const d = (s - y) * push.dir; return Math.abs(d) > 2 && d < NEAR[0] * h && d > -NEAR[1] * h; });
  if (near === undefined) return;
  caught = { y: near, dir: push.dir, since: now };
  lenis.scrollTo(near, { duration: 0.5 + Math.abs(near - y) / h, easing: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2) });
}

/* The places worth a look, in pixels from the top. */
export function setStops(list) {
  stops = [...list].sort((a, b) => a - b);
  caught = null;
}

function tick(now) {
  raf = requestAnimationFrame(tick);
  if (lenis) { brake(now); lenis.raf(now); settle(now); }
  frames.forEach((f) => f(now));
}

/* Starts it, and returns what stops it. */
export function startGlide() {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    lenis = new Lenis({
      autoRaf: false,
      lerp: WHEEL,
      smoothWheel: true,
      syncTouch: false,
      virtualScroll: (data) => {
        const { event } = data;
        if (inDesk()) return false;
        const wheel = event.type === 'wheel';
        const pad = wheel && isTrackpad(event);
        if (wheel) lenis.options.lerp = pad ? TRACKPAD : WHEEL;
        return wheel || event.type === 'keydown' ? guide(data, pad) : true;
      },
    });
  }
  if (held) lenis?.stop();
  const touches = ['touchstart', 'touchend', 'touchcancel'];
  touches.forEach((t) => window.addEventListener(t, onTouch, { passive: true }));
  raf = requestAnimationFrame(tick);
  return () => {
    cancelAnimationFrame(raf);
    touches.forEach((t) => window.removeEventListener(t, onTouch));
    lenis?.destroy();
    lenis = null;
  };
}

export function onFrame(f) {
  frames.add(f);
  return () => frames.delete(f);
}

/* Where the page is, finer than the whole pixels the browser scrolls by, and
   whether it's gliding there (and so already smooth). */
export const position = () => (lenis?.isScrolling === 'smooth' ? lenis.animatedScroll : window.scrollY);
export const gliding = () => lenis?.isScrolling === 'smooth';

/* Keeps the page where it is for now, while something covers it. */
export function hold(on) {
  held = on;
  if (on) lenis?.stop(); else lenis?.start();
}

/* Go somewhere at once, dropping any glide still under way. */
export function jumpTo(top) {
  caught = null;
  push.open = false;
  if (lenis) lenis.scrollTo(top, { immediate: true, force: true });
  else window.scrollTo({ top, behavior: 'instant' });
}
