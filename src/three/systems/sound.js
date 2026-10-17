import { AudioListener } from 'three';
import { SPOTS, WINDOW, ROOM } from '../config';
import { desk, useDesk } from '../store';

/* Every sound on the desk is synthesized: short loops baked into buffers
   once (rain, the PC, the city) and one-shots built from oscillators and
   noise. Nothing is downloaded. The context starts on the first gesture
   (entering the desk counts) and the on/off choice is remembered. */

let listener = null;
let ctx = null;
let master = null;
let buffers = null;
const loops = [];

const rand = (a, b) => a + Math.random() * (b - a);

/* ─── Baked loops ────────────────────────────────────────────────────────── */
function bake(seconds, channels, fill) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(channels, Math.floor(seconds * rate), rate);
  for (let c = 0; c < channels; c++) fill(buffer.getChannelData(c), rate, c);
  return buffer;
}

// Rain on glass: a soft hiss with drops ticking on the pane.
function rainLoop() {
  return bake(6, 2, (d, rate, c) => {
    let lp = 0;
    let hp = 0;
    for (let i = 0; i < d.length; i++) {
      const white = Math.random() * 2 - 1;
      lp += 0.08 * (white - lp);
      hp = white - lp;
      d[i] = lp * 0.5 + hp * 0.05;
    }
    // Drops: tiny decaying pings at random, a different scatter per ear.
    for (let k = 0; k < 900; k++) {
      const at = Math.floor(Math.random() * (d.length - rate * 0.03));
      const f = rand(1800, 5200) + c * 150;
      const amp = rand(0.02, 0.11) * (Math.random() < 0.06 ? 2.2 : 1);
      for (let j = 0; j < rate * 0.025; j++) d[at + j] += Math.sin((j / rate) * f * Math.PI * 2) * amp * Math.exp(-j / (rate * 0.004));
    }
    // Seamless loop: crossfade the ends.
    const fade = Math.floor(rate * 0.2);
    for (let i = 0; i < fade; i++) { const t = i / fade; d[i] = d[i] * t + d[d.length - fade + i] * (1 - t); }
  });
}

// The PC: mains hum, a little fan noise.
function humLoop() {
  return bake(4, 1, (d, rate) => {
    let lp = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      lp += 0.02 * ((Math.random() * 2 - 1) - lp);
      d[i] = Math.sin(t * 60 * Math.PI * 2) * 0.06 + Math.sin(t * 120 * Math.PI * 2) * 0.035 + Math.sin(t * 180 * Math.PI * 2) * 0.01 + lp * 0.35;
    }
  });
}

// The city, far off: a low rumble and the odd car going by.
function cityLoop() {
  return bake(10, 2, (d, rate, c) => {
    let brown = 0;
    for (let i = 0; i < d.length; i++) {
      brown = (brown + 0.02 * (Math.random() * 2 - 1)) * 0.995;
      d[i] = brown * 0.5;
    }
    for (const at of [1.5, 6.2]) {
      const start = Math.floor((at + c * 0.15) * rate);
      let lp = 0;
      for (let j = 0; j < rate * 2.4; j++) {
        const t = j / (rate * 2.4);
        lp += (0.03 + 0.05 * Math.sin(t * Math.PI)) * ((Math.random() * 2 - 1) - lp);
        d[start + j] += lp * Math.sin(t * Math.PI) * 0.35;
      }
    }
  });
}

function keyBuffer(deep) {
  return bake(0.09, 1, (d, rate) => {
    const body = deep ? 140 : 230;
    for (let i = 0; i < d.length; i++) {
      const t = i / rate;
      const click = (Math.random() * 2 - 1) * Math.exp(-t / 0.0016) * 0.55;
      const thock = Math.sin(t * body * Math.PI * 2) * Math.exp(-t / (deep ? 0.03 : 0.018)) * 0.5;
      const rattle = (Math.random() * 2 - 1) * Math.exp(-t / 0.012) * 0.08;
      d[i] = click + thock + rattle;
    }
  });
}

/* ─── Playback ───────────────────────────────────────────────────────────── */
// The desk is small: sounds fall off gently, so the far corner is still heard.
function out(position, gain = 1, { ref = 1, rolloff = 0.8 } = {}) {
  const g = ctx.createGain();
  g.gain.value = gain;
  if (position) {
    const p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = ref;
    p.rolloffFactor = rolloff;
    p.positionX.value = position[0];
    p.positionY.value = position[1];
    p.positionZ.value = position[2];
    g.connect(p).connect(master);
  } else {
    g.connect(master);
  }
  return g;
}

function play(buffer, position, { gain = 1, rate = 1 } = {}) {
  if (!ready()) return;
  const s = ctx.createBufferSource();
  s.buffer = buffer;
  s.playbackRate.value = rate;
  s.connect(out(position, gain));
  s.start();
}

function tone(freqs, { dur = 0.4, gain = 0.2, type = 'sine', position, attack = 0.004, at = 0 } = {}) {
  if (!ready()) return;
  const t0 = ctx.currentTime + at;
  const dest = out(position, 1);
  for (const [f, g, d] of freqs.map((x) => (Array.isArray(x) ? x : [x, 1, 1]))) {
    const o = ctx.createOscillator();
    const v = ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    v.gain.setValueAtTime(0, t0);
    v.gain.linearRampToValueAtTime(gain * g, t0 + attack);
    v.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * d);
    o.connect(v).connect(dest);
    o.start(t0);
    o.stop(t0 + dur * d + 0.05);
  }
}

function noise(dur, { gain = 0.3, from = 800, to = 800, q = 1, position, type = 'bandpass', at = 0, curve = 'decay' } = {}) {
  if (!ready()) return;
  const t0 = ctx.currentTime + at;
  const b = bake(dur, 1, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
  const s = ctx.createBufferSource();
  s.buffer = b;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(from, t0);
  f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
  const v = ctx.createGain();
  if (curve === 'swell') {
    v.gain.setValueAtTime(0.0001, t0);
    v.gain.exponentialRampToValueAtTime(gain, t0 + dur * 0.5);
    v.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  } else {
    v.gain.setValueAtTime(gain, t0);
    v.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }
  s.connect(f).connect(v).connect(out(position));
  s.start(t0);
}

const ready = () => !!ctx && ctx.state === 'running' && audible(useDesk.getState());
const at = (spot, dy = 0.05) => [spot[0], spot[1] + dy, spot[2]];
const KEYBOARD = at(SPOTS.keyboard, 0.02);

const sfx = {
  key(code) {
    if (!buffers || !code) return;
    const deep = code === 'Space' || code === 'Enter' || code === 'Backspace';
    play(deep ? buffers.keyDeep : buffers.key, KEYBOARD, { gain: rand(0.35, 0.5), rate: rand(0.95, 1.05) });
  },
  click() { noise(0.03, { gain: 0.4, from: 3000, to: 1800, q: 2 }); },
  lamp(on) {
    noise(0.025, { gain: 1.4, from: 2400, to: 1500, q: 3, position: at(SPOTS.lamp, 0.05) });
    tone([on ? 2200 : 1800], { dur: 0.04, gain: 0.15, position: at(SPOTS.lamp, 0.05) });
  },
  clink() { tone([[1830, 1, 1], [3120, 0.6, 0.7], [4410, 0.35, 0.5], [6020, 0.2, 0.3]], { dur: 0.9, gain: 0.24, position: at(SPOTS.mug, 0.08) }); },
  squeak() {
    if (!ready()) return;
    const t0 = ctx.currentTime;
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const v = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(820, t0);
    o.frequency.exponentialRampToValueAtTime(1500, t0 + 0.07);
    o.frequency.exponentialRampToValueAtTime(980, t0 + 0.22);
    f.type = 'bandpass';
    f.frequency.value = 1400;
    f.Q.value = 4;
    v.gain.setValueAtTime(0.0001, t0);
    v.gain.exponentialRampToValueAtTime(0.85, t0 + 0.02);
    v.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.26);
    o.connect(f).connect(v).connect(out(at(SPOTS.duck)));
    o.start(t0);
    o.stop(t0 + 0.3);
  },
  crumple() {
    for (let i = 0; i < 9; i++) noise(rand(0.02, 0.06), { gain: rand(0.2, 0.45), from: rand(1500, 5000), to: rand(800, 2000), q: 1.5, at: i * rand(0.025, 0.05), position: at(SPOTS.notepad) });
  },
  impact(kind, speed) {
    const k = Math.min(1, speed / 3);
    if (kind === 'can') tone([[620 * rand(0.95, 1.05), 1, 1], [1480, 0.6, 0.6], [2730, 0.4, 0.4], [3920, 0.25, 0.3]], { dur: 0.35, gain: 0.12 * k + 0.02, type: 'triangle' });
    else if (kind === 'squeak') sfx.squeak();
    else if (kind === 'paper') noise(0.05, { gain: 0.08 * k + 0.02, from: 1800, to: 900, q: 1 });
    else noise(0.03, { gain: 0.26 * k + 0.05, from: 2600, to: 1200, q: 2 });
  },
  blip() { tone([1320], { dur: 0.05, gain: 0.04, type: 'square' }); },
  whoosh() { noise(0.7, { gain: 0.08, from: 300, to: 1600, q: 0.8, curve: 'swell' }); },
  notify(gain = 1) { tone([[1046, 1, 1], [1568, 0.8, 1]], { dur: 0.5, gain: 0.14 * gain, position: at(SPOTS.phone, 0.02) }); tone([1568], { dur: 0.6, gain: 0.1 * gain, at: 0.12, position: at(SPOTS.phone, 0.02) }); },
  achievement() { [523, 659, 784].forEach((f, i) => tone([f, [f * 2, 0.3, 0.6]], { dur: 0.45, gain: 0.09, at: i * 0.09 })); },
  sonar() {
    [0, 0.42, 0.84].forEach((t, i) => tone([1480], { dur: 1.4, gain: 0.26 / (i + 1), at: t, position: at(SPOTS.sub, 0.1) }));
  },
  glitch() { for (let i = 0; i < 12; i++) noise(0.04, { gain: 0.26, from: rand(200, 4000), to: rand(200, 4000), q: 6, type: 'bandpass', at: i * 0.08 }); },
  swish() { noise(0.35, { gain: 0.24, from: 4000, to: 900, q: 0.7, position: at(SPOTS.bin, 0.3), curve: 'swell' }); },
  paper() { noise(0.12, { gain: 0.14, from: 3000, to: 1500, q: 1 }); },
};

/* ─── Lifecycle ──────────────────────────────────────────────────────────── */
function startLoops() {
  const add = (buffer, position, gain) => {
    const s = ctx.createBufferSource();
    s.buffer = buffer;
    s.loop = true;
    const g = out(position, gain, { ref: 1.5, rolloff: 0.5 });
    s.connect(g);
    s.start(ctx.currentTime + Math.random() * 0.5);
    loops.push(s);
  };
  const windowCenter = [ROOM.left - 0.05, (WINDOW.y0 + WINDOW.y1) / 2, (WINDOW.z0 + WINDOW.z1) / 2];
  add(rainLoop(), windowCenter, 0.32);
  add(humLoop(), [SPOTS.pc[0], 0.3, SPOTS.pc[2]], 0.12);
  add(cityLoop(), null, 0.12);
}

/* Create the context (inside a gesture) and attach the listener to the camera. */
export function initSound(camera) {
  // A desk mounted again after being disposed: same context, new camera.
  if (ctx) { if (listener.parent !== camera) camera.add(listener); applySound(); return; }
  listener = new AudioListener();
  camera.add(listener);
  ctx = listener.context;
  master = ctx.createGain();
  master.gain.value = 0;
  const comp = ctx.createDynamicsCompressor();
  master.connect(comp).connect(listener.getInput());
  buffers = { key: keyBuffer(false), keyDeep: keyBuffer(true) };
  startLoops();
  desk.sfx = sfx;
  applySound();
}

/* Fade in or out with the sound setting, the page's visibility and the desk's phase. */
export function applySound() {
  if (!ctx) return;
  const s = useDesk.getState();
  const on = audible(s);
  if (on && ctx.state !== 'running') ctx.resume().catch(() => {});
  const t = ctx.currentTime;
  master.gain.cancelScheduledValues(t);
  master.gain.setTargetAtTime(on ? 0.9 : 0, t, on ? 0.6 : 0.15);
  if (!on) setTimeout(() => { if (!audible(useDesk.getState()) && ctx.state === 'running') ctx.suspend().catch(() => {}); }, 1200);
}

const audible = (s) => s.sound && !document.hidden && (s.phase === 'entering' || s.phase === 'ready');

export const soundReady = () => !!ctx;

/* For the debug handle: the context's state and the current output level (RMS). */
let analyser = null;
export function soundLevel() {
  if (!ctx) return { state: 'none', rms: 0 };
  if (!analyser) { analyser = ctx.createAnalyser(); analyser.fftSize = 2048; master.connect(analyser); }
  const data = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(data);
  let sum = 0;
  let peak = 0;
  for (const v of data) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
  return { state: ctx.state, rms: Math.sqrt(sum / data.length), peak };
}
