/* Plays the home page's film: pictures rendered in Blender (film/), drawn in
   step with the scroll. Four jobs:

   - Loading. Each scene is one file, in the version that suits the device
     (`pickVersion`; film/pack.py makes them). The first two come with the page;
     the rest wait until someone scrolls (`more`), and then stay two scenes
     ahead. A slow connection, or frames running late (`ease`), moves the scenes
     still to come to the small version.
   - Decoding, with WebCodecs. Frames are looked up, not played: every `gop`th
     stands alone and the ones after it build on it, so a group is unpacked at a
     time and only the groups around the playhead are kept.
   - Moving. A frame covers some eighteen pixels of scrolling, so most of what's
     on screen is between two. Maps of how everything travels from each frame to
     the next (film/flow.py) come with every scene; the two neighbours are slid
     along them to where they'd be by now, and meet. Where things are quick,
     that's still too far apart to look right, so those gaps have a few frames
     more (`cuts`, from film/cuts.py). They're a layer of their own, for
     scrolling slow enough to see them: too fast, or too slow a machine, and
     it's the whole frames alone, so they never hold anything up.
   - Drawing, with WebGL. The opening isn't a frame but its lamps, one picture
     each, added up here: that's what lets the sun follow the cursor. */
import manifest from './manifest.json';
import { FRAMING, joinOf } from './framing.js';

const BASE = `${import.meta.env.BASE_URL}film/`;
export const ORDER = ['opening', 'lingua', 'qualcomm', 'verg', 'mil', 'edgeai', 'fci'];
export const still = (shape, name) => `${BASE}${manifest[shape].scenes[name].still}`;
export const hasFilm = (shape) => 'VideoDecoder' in window && ORDER.every((name) => manifest[shape]?.scenes?.[name]);

/* ─── Loading ──────────────────────────────────────────────────────────── */
/* Reads one file as it arrives: `open` gets its header, `each` every piece,
   whole and in order. */
async function unpack(file, signal, open, each, count) {
  const res = await fetch(BASE + file, { signal });
  if (!res.ok || !res.body) throw new Error(`${file}: ${res.status}`);
  const reader = res.body.getReader();
  const parts = [];
  let have = 0;
  const take = (n) => {
    const out = new Uint8Array(n);
    let at = 0;
    while (at < n) {
      const p = parts[0];
      const k = Math.min(p.length, n - at);
      out.set(p.subarray(0, k), at);
      at += k;
      if (k === p.length) parts.shift(); else parts[0] = p.subarray(k);
    }
    have -= n;
    return out;
  };
  let size = -1;
  let head = null;
  let next = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (value) { parts.push(value); have += value.length; count?.(value.length); }
    if (size < 0 && have >= 4) size = new DataView(take(4).buffer).getUint32(0, true);
    if (!head && size >= 0 && have >= size) { head = JSON.parse(new TextDecoder().decode(take(size))); open?.(head); }
    while (head && next < head.frames.length && have >= head.frames[next]) { each(next, take(head.frames[next])); next += 1; }
    if (done) break;
  }
}

const bitmap = (src) => createImageBitmap(src, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });

const CODEC = { av1: 'av01.0.09M.08', h264: 'avc1.64002A', small: 'avc1.64002A' };
const net = () => navigator.connection ?? {};

/* What this device should get: full size if its screen shows the difference and
   it can unpack that without falling behind, the small version otherwise, and
   nothing (stills) if it can't or shouldn't play film at all. */
let choice = null;
export function pickVersion(shape) {
  choice ??= (async () => {
    const film = manifest[shape];
    if (/2g/.test(net().effectiveType ?? '')) return null;
    const [width, height] = film.size;
    const can = async (name) => {
      if (!film.scenes.opening[name]) return null;
      try {
        const { supported } = await VideoDecoder.isConfigSupported({ codec: CODEC[name], codedWidth: width, codedHeight: height, optimizeForLatency: true });
        if (!supported) return null;
        const info = await navigator.mediaCapabilities.decodingInfo({ type: 'file', video: { contentType: `video/mp4; codecs="${CODEC[name]}"`, width, height, bitrate: 8e6, framerate: 60 } });
        return { name, smooth: info.smooth, light: info.powerEfficient };
      } catch { return null; }
    };
    const [av1, h264] = await Promise.all([can('av1'), can('h264')]);
    const cores = navigator.hardwareConcurrency ?? 8;
    // Hardware first; AV1 in software only on a computer with cores to spare.
    const best = [av1, h264].find((c) => c?.smooth && c.light) ?? (av1?.smooth && cores >= 8 ? av1 : null) ?? h264 ?? av1;
    if (!best) return null;
    const pixels = window.innerWidth * Math.min(window.devicePixelRatio || 1, 2);
    // The browser's own guess at the connection's speed is too rough to go by
    // (`load` times the real thing), short of it saying 3G.
    const modest = pixels < width * 0.62 || (navigator.deviceMemory ?? 8) < 4 || cores < 4 || net().effectiveType === '3g' || !best.smooth;
    return modest && h264 ? 'small' : best.name;
  })();
  return choice;
}

/* Unpacks one group of frames at a time, a few a screen frame, handing each over
   as it comes out. Whoever takes a frame has to close it.
   To the decoder it's all one stream that never ends. Telling it a group is over
   (`flush`) makes some browsers start the decoder afresh, which stops the whole
   screen for a tenth of a second; it's only done if frames get stuck inside. */
function createDecoder() {
  let decoder = null;
  let codec = '';
  let clock = 0;
  let job = null;
  function finish(error) {
    const { resolve, reject, timer } = job;
    clearTimeout(timer);
    job = null;
    if (error) reject(error); else resolve();
  }
  function ready(name, size) {
    if (decoder?.state === 'configured' && codec === `${name} ${size}`) return;
    if (decoder && decoder.state !== 'closed') decoder.close();
    codec = `${name} ${size}`;
    decoder = new VideoDecoder({
      output: (frame) => {
        const i = job ? Math.round((frame.timestamp - job.from) / 33333) : -1;
        if (i < 0 || i >= job.chunks.length) { frame.close(); return; }
        job.each(frame, i);
        job.out += 1;
        if (job.out === job.chunks.length) finish();
      },
      error: (error) => { decoder = null; if (job) finish(error); },
    });
    decoder.configure({ codec: name, codedWidth: size[0], codedHeight: size[1], optimizeForLatency: true });
  }
  return {
    /* Queues a group; `step` does the work. */
    group(name, size, chunks, each) {
      ready(name, size);
      return new Promise((resolve, reject) => { job = { chunks, each, resolve, reject, i: 0, out: 0, from: clock, timer: 0 }; clock += chunks.length * 33333; });
    },
    /* Unpacks up to `most` of the frames it's been given. Called once a screen
       frame: a whole group at once holds the graphics chip up for long enough
       to see. */
    step(most) {
      if (!job || job.i === job.chunks.length) return;
      try {
        for (let n = 0; n < most && job && job.i < job.chunks.length; n++) {
          const { chunks, from, i } = job;
          job.i += 1;
          decoder.decode(new EncodedVideoChunk({ type: i ? 'delta' : 'key', timestamp: from + i * 33333, data: chunks[i] }));
        }
      } catch (error) { if (job) finish(error); return; }
      if (job && job.i === job.chunks.length) job.timer = setTimeout(() => { decoder?.flush().catch(() => {}); }, 400);
    },
    close() { if (decoder && decoder.state !== 'closed') decoder.close(); decoder = null; },
  };
}

/* ─── Drawing ──────────────────────────────────────────────────────────── */
const VERT = `#version 300 es
in vec2 p; out vec2 v;
void main() { v = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float; precision highp sampler2DArray;
in vec2 v; out vec4 o;
uniform sampler2D a, b, flow, after, veil;
uniform float sliding;     // whether there are two frames and a map between them
uniform float crisp;       // whether there's time for the better way to read a picture
uniform int way;           // how the next scene shows: all at once, out, up, or by the veil
uniform sampler2DArray lamps;
uniform vec2 reach;        // how far this motion map goes
uniform vec2 base[6];      // and what everything in it has in common: the camera's own move
uniform float blend, into, lit, fade, hush, range, seed;
uniform vec4 map, mapped;  // screen to picture: offset, scale; and the next scene's
uniform vec4 which, much;  // the four nearest lamps
uniform float room;        // the lamps that stay put
uniform vec3 page, wall;   // the page's paper; the scene's own colour, past its edges
// Blender's own "Khronos PBR Neutral", so the lamps' sum matches the frames.
vec3 tone(vec3 c) {
  float x = min(c.r, min(c.g, c.b));
  c -= x < .08 ? x - 6.25 * x * x : .04;
  float peak = max(c.r, max(c.g, c.b));
  if (peak < .76) return c;
  float n = 1. - .0576 / (peak + .24 - .76);
  c *= n / peak;
  return mix(c, vec3(n), 1. - 1. / (.15 * (peak - n) + 1.));
}
// film/pack.py keeps a distance as its square root: across on top, down in the
// middle, and at the foot which of the two frames to believe.
float row(vec2 q, float n) { return texture(flow, vec2(q.x, (clamp(q.y, .004, .996) + n) / 3.)).r; }
vec2 travel(vec2 q) {
  vec2 e = vec2(row(q, 0.), row(q, 1.)) * 2. - 1.;
  // What's as good as nothing is nothing. The rest goes the whole of its way:
  // half a pixel short is already soft.
  e *= smoothstep(vec2(.004), vec2(.014), abs(e));
  vec2 c = clamp(q, 0., 1.);
  return e * abs(e) * reach + base[0] + base[1] * c.x + base[2] * c.y + base[3] * c.x * c.x + base[4] * c.x * c.y + base[5] * c.y * c.y;
}
// A picture that's slid by part of a pixel loses a sixth of its fine detail the
// quick way. This (Catmull-Rom, in five reads) keeps nearly all of it.
vec3 pick(sampler2D s, vec2 q) {
  if (crisp < .5) return texture(s, q).rgb;
  vec2 size = vec2(textureSize(s, 0));
  vec2 p = q * size;
  vec2 c = floor(p - .5) + .5;
  vec2 f = p - c;
  vec2 w0 = f * (-.5 + f * (1. - .5 * f));
  vec2 w3 = f * f * (-.5 + .5 * f);
  vec2 w2 = f * (.5 + f * (2. - 1.5 * f));
  vec2 w1 = 1. - w0 - w3;
  vec2 m = (c + w2 / w1) / size;
  vec2 l = (c - 1.) / size;
  vec2 h = (c + 2.) / size;
  vec4 r = vec4(texture(s, m).rgb, 1.) * w1.x * w1.y
    + vec4(texture(s, vec2(m.x, l.y)).rgb, 1.) * w1.x * w0.y + vec4(texture(s, vec2(m.x, h.y)).rgb, 1.) * w1.x * w3.y
    + vec4(texture(s, vec2(l.x, m.y)).rgb, 1.) * w0.x * w1.y + vec4(texture(s, vec2(h.x, m.y)).rgb, 1.) * w3.x * w1.y;
  return clamp(r.rgb / r.a, 0., 1.);
}
// The moment between the two. The map is of the one halfway, so it's read where
// what's here now is by then.
vec3 between(vec2 q) {
  float late = .5 - blend;
  vec2 m = q + travel(q) * late;
  vec2 f = travel(m);
  float w = clamp(row(q + f * late, 2.), .02, .98);
  float k = blend * w / (blend * w + (1. - blend) * (1. - w) + 1e-5);
  return mix(pick(a, q - f * blend), pick(b, q + f * (1. - blend)), k);
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.)), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
// film/pack.py squeezed the light into 8 bits: its cube root, over the brightest.
vec3 lamp(vec2 q, float i) { vec3 x = texture(lamps, vec3(q, i)).rgb; return x * x * x * range; }
void main() {
  vec2 q = map.xy + vec2(v.x, 1. - v.y) * map.zw;
  vec3 c = vec3(0.);
  if (lit < 1.) {
    c = sliding > 0. ? between(q) : pick(a, q);
    if (into > 0.) {
      vec2 r = mapped.xy + vec2(v.x, 1. - v.y) * mapped.zw;
      float k = into;
      if (way == 1) { float d = min(1., length((r - .5) * vec2(1.4, 1.4))); k = smoothstep(d * .6, d * .6 + .4, into); }
      else if (way == 2) { float d = 1. - r.y + .025 * sin(r.x * 9. + into * 5.); k = smoothstep(d * .86, d * .86 + .1, into); }
      else if (way == 3) { float d = texture(veil, r).r; k = smoothstep(d * .9, d * .9 + .1, into); }
      c = mix(c, texture(after, r).rgb, k);
    }
  }
  if (lit > 0.) {
    vec3 l = lamp(q, 10.) * room;
    for (int i = 0; i < 4; i++) if (much[i] > .001) l += lamp(q, which[i]) * much[i];
    c = mix(c, srgb(tone(l)), lit);
  }
  // Past the picture's edge (screens squarer than it) the wall's paint goes on.
  vec2 e = smoothstep(vec2(0.), vec2(.10), min(q, 1. - q));
  c = mix(wall, c, (map.z > 1. ? e.x : 1.) * (map.w > 1. ? e.y : 1.));
  c = mix(c * (1. - hush), page, fade);
  // A little grain keeps long soft slopes from banding.
  float n = fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453);
  o = vec4(c + (n - .5) * .009, 1.);
}`;

function program(gl) {
  const make = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const p = gl.createProgram();
  gl.attachShader(p, make(gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, make(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader');
  return p;
}

/* The sun was rendered from ten places, five across and two down. A place on
   the picture (0..1) is some mix of the nearest four. REST is where the first
   frame has it: START in film/opening.py. */
export const REST = [0.0875, 0];
function lampsFor(u, v) {
  const x = Math.min(0.9999, Math.max(0, u)) * 4;
  const j = Math.floor(x);
  const f = x - j;
  const d = Math.min(1, Math.max(0, v));
  return { which: [j, j + 1, j + 5, j + 6], much: [(1 - f) * (1 - d), f * (1 - d), (1 - f) * d, f * d] };
}

const WALLS = {
  opening: [0.42, 0.68, 0.92], lingua: [0.98, 0.55, 0.27], qualcomm: [0.1, 0.3, 0.68], verg: [0.99, 0.74, 0.58],
  mil: [0.12, 0.54, 0.75], edgeai: [0.97, 0.91, 0.83], fci: [0.34, 0.64, 0.92],
};

/* A scene as manifest.json has it, and where in it everything is. `cuts` has a
   digit for each gap between two whole frames: into how many parts it's cut. A
   gap in n parts has n - 1 extra frames, and n maps between them. */
function layout(scene) {
  const parts = Array.from({ length: scene.count - 1 }, (_, i) => Number(scene.cuts?.[i] ?? 1));
  const extraFrom = [];
  const finerFrom = [];
  const extras = [];
  const finers = [];
  parts.forEach((n, g) => {
    extraFrom.push(extras.length);
    finerFrom.push(finers.length);
    if (n < 2) return;
    for (let j = 0; j < n; j++) { if (j) extras.push(g + j / n); finers.push(g + (j + 0.5) / n); }
  });
  const gop = scene.cut?.gop ?? 1;
  const s = {
    ...scene, parts, extraFrom, finerFrom, state: 'idle', more: 'idle',
    picture: { data: [], count: scene.count, gop: scene.gop },
    motion: { data: [], count: scene.count, gop: scene.gop },
    extra: { data: [], count: extras.length, gop, when: extras },
    finer: { data: [], count: finers.length, gop, when: finers },
  };
  /* Which group of a track goes with a moment. */
  s.groupAt = (track, x) => {
    if (track === 'picture' || track === 'motion') return Math.floor(Math.round(x) / s.gop);
    const g = Math.min(Math.floor(x), parts.length - 1);
    const i = (track === 'extra' ? extraFrom[g] : finerFrom[g]) + (parts[g] > 1 ? Math.floor((x - g) * parts[g]) : 0);
    return Math.floor(Math.min(i, Math.max(0, s[track].count - 1)) / gop);
  };
  return s;
}

export default function createPlayer(canvas, shape, { onLit, onFrame, onFail, page = [0.984, 0.969, 0.937] } = {}) {
  const film = manifest[shape];
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const prog = program(gl);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(prog, 0, 'p');
  gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(['a', 'b', 'lamps', 'blend', 'lit', 'fade', 'hush', 'range', 'seed', 'map', 'which', 'much', 'room', 'page', 'wall', 'flow', 'reach', 'base', 'sliding', 'crisp', 'after', 'into', 'mapped', 'veil', 'way'].map((n) => [n, gl.getUniformLocation(prog, n)]));
  gl.uniform3f(at.page, ...page);
  gl.uniform1f(at.range, film.lights.range);
  gl.uniform1f(at.crisp, 1);
  const smooth = (target) => {
    gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  const [W, H] = film.size;
  // Every unpacked frame lives on the graphics card, in a texture from here.
  // Drawing one is then only pointing at it.
  const pool = [];
  function slot(w, h) {
    let s = pool.find((x) => !x.key && x.w === w && x.h === h) ?? pool.find((x) => !x.key && !x.w);
    if (!s) {
      s = { t: gl.createTexture(), key: '', w: 0, h: 0 };
      pool.push(s);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, s.t);
      smooth(gl.TEXTURE_2D);
    }
    return s;
  }
  function upload(key, img) {
    const w = img.displayWidth ?? img.width;
    const h = img.displayHeight ?? img.height;
    const s = slot(w, h);
    s.key = key;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, s.t);
    if (s.w === w && s.h === h) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, img);
    else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); s.w = w; s.h = h; }
    return s;
  }
  const show = (unit, s) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, s.t); };
  gl.uniform1i(at.a, 0);
  gl.uniform1i(at.b, 1);
  gl.uniform1i(at.flow, 3);
  gl.uniform1i(at.after, 4);
  gl.uniform1i(at.lamps, 2);
  gl.uniform1i(at.veil, 5);
  let lampsReady = false;
  const stop = new AbortController();
  let gone = false;
  let scrolling = false;
  let got = 0; // bytes, of everything
  const count = (n) => { got += n; };

  /* Each scene has four tracks, as downloaded: its pictures and the motion after
     each of them, and for the gaps that are cut, the `extra` pictures in them
     and the `finer` motion between those. `open` is what's unpacked, by name
     (`lingua 12`, `lingua 12 motion`), and the texture it's in; `queue` what's
     still to be put in one. */
  const scenes = Object.fromEntries(ORDER.map((name) => [name, layout(film.scenes[name])]));
  const TAGS = { picture: '', motion: ' motion', extra: ' extra', finer: ' finer' };
  const idOf = (key) => { const [name, i, track = 'picture'] = key.split(' '); return { name, i, track }; };
  const open = new Map();
  const queue = [];
  const busy = new Set();
  // Two for pictures, and one for the motion maps, which are next to nothing.
  const free = { picture: [createDecoder(), createDecoder()], motion: [createDecoder()] };
  free.extra = free.picture;
  free.finer = free.motion;
  const decoders = [...free.picture, ...free.motion];
  let head = { scene: 'opening', x: 0, i: 0, dir: 1, groups: '' };
  let kind = null;
  // How many groups to keep: more ahead where there's memory for it.
  const memory = navigator.deviceMemory ?? 8;
  const reach = memory < 4 ? 2 : memory < 8 ? 3 : 4;
  // And whether there's any to spare for the frames in between.
  let finely = memory >= 4;

  const groupsOf = (track) => Math.ceil(track.count / track.gop);
  /* The groups of a track around the playhead: its own, the next, the one after
     that, and the one behind. Runs on into the neighbouring scenes. */
  function around(kindOf, most) {
    const list = [];
    const at = (step) => {
      let k = ORDER.indexOf(head.scene);
      let g = scenes[head.scene].groupAt(kindOf, head.x) + step;
      while (g < 0 && k > 0) { k -= 1; g += groupsOf(scenes[ORDER[k]][kindOf]); }
      while (k < ORDER.length - 1 && g >= groupsOf(scenes[ORDER[k]][kindOf])) { g -= groupsOf(scenes[ORDER[k]][kindOf]); k += 1; }
      if (g >= 0 && g < groupsOf(scenes[ORDER[k]][kindOf])) list.push([ORDER[k], kindOf, g]);
    };
    (most > 3 ? [0, head.dir, head.dir * 2, -head.dir] : [0, head.dir, -head.dir]).slice(0, most).forEach(at);
    return list;
  }

  function work() {
    if (gone) return;
    // The whole frames first: nothing works without those.
    const list = [...around('picture', reach), ...around('motion', reach), ...(finely ? [...around('extra', reach - 1), ...around('finer', reach - 1)] : [])];
    const near = new Set(list.map((x) => x.join(' ')));
    const kept = (key) => { const { name, i, track } = idOf(key); return i === 'still' || near.has(`${name} ${track} ${Math.floor(i / scenes[name][track].gop)}`); };
    for (const [key, s] of open) if (!kept(key)) { open.delete(key); s.key = ''; }
    for (let i = queue.length - 1; i >= 0; i--) if (!kept(queue[i].key)) queue.splice(i, 1)[0].frame.close();
    for (const [name, track, g] of list) {
      if (!free[track].length) continue;
      const { data, codec, size, gop, count: all } = scenes[name][track];
      const from = g * gop;
      const to = Math.min(all, from + gop);
      const tail = TAGS[track];
      const key = `${name} ${g}${tail}`;
      const last = `${name} ${to - 1}${tail}`;
      if (busy.has(key) || !data[to - 1] || open.has(last) || queue.some((q) => q.key === last)) continue;
      busy.add(key);
      const decoder = free[track].pop();
      decoder.group(codec, size, data.slice(from, to), (frame, i) => {
        if (gone) frame.close(); else queue.push({ key: `${name} ${from + i}${tail}`, frame });
      }).catch(() => {}).finally(() => { busy.delete(key); free[track].push(decoder); if (!gone) work(); });
    }
  }
  /* Makes the textures before they're needed: a new one costs a built-in
     graphics chip a dropped frame or two. One at a time, while nothing moves. */
  function prepare() {
    if (!kind) return false;
    const { size } = kind === 'small' ? { size: film.small } : film;
    const { flow, gop } = film.scenes.opening;
    const more = finely && kind !== 'small' ? (reach - 1) * film.extraGop : 0;
    for (const [[w, h], n] of [[size, reach * gop + 2 + more], [flow.size, reach * gop + more]]) {
      if (pool.filter((x) => x.w === w && x.h === h).length >= n) continue;
      const s = { t: gl.createTexture(), key: '', w, h };
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, s.t);
      smooth(gl.TEXTURE_2D);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      pool.push(s);
      return true;
    }
    return false;
  }

  /* Puts waiting frames on the card, soonest wanted first: `most` pictures (and
     the maps that go with them) a screen frame. A group comes out of the decoder
     all at once, and putting it all on at once is a stutter anyone can see. */
  function feed(most) {
    // Somewhere new, with nothing to show yet: as fast as it can.
    const lost = !open.has(`${head.scene} ${head.i}`);
    decoders.forEach((d) => d.step(lost ? most * 4 : most));
    let left = lost ? most * 2 : most;
    let maps = left * 2;
    let fed = false;
    const score = (q) => {
      const { name, i, track } = idOf(q.key);
      const x = scenes[name][track].when?.[i] ?? +i;
      // The frames in between can wait for the whole ones they're between.
      return (name === head.scene ? 0 : 500) + Math.abs(x - head.x) + (Math.sign(x - head.x) === -head.dir ? 6 : 0) + (track === 'extra' || track === 'finer' ? 2 : 0);
    };
    const isMap = (key) => key.endsWith('motion') || key.endsWith('finer');
    while (queue.length && (left > 0 || maps > 0)) {
      let k = -1;
      let best = Infinity;
      queue.forEach((q, i) => {
        if ((isMap(q.key) ? maps : left) <= 0) return;
        const d = score(q);
        if (d < best) { best = d; k = i; }
      });
      if (k < 0) break;
      const { key, frame } = queue.splice(k, 1)[0];
      if (isMap(key)) maps -= 1; else left -= 1;
      if (!open.has(key)) open.set(key, upload(key, frame));
      frame.close();
      fed = true;
    }
    return fed;
  }

  /* One picture of a scene, for the moment before its film has arrived. */
  const stand = new Map();
  function standIn(name) {
    if (!stand.has(name)) {
      stand.set(name, null);
      fetch(still(shape, name), { signal: stop.signal }).then((r) => r.blob()).then(bitmap).then((img) => { if (!gone) { stand.set(name, upload(`${name} still`, img)); onFrame?.(); } img.close(); }, () => {});
    }
    return stand.get(name);
  }

  let veil = null;
  function loadVeil() {
    if (veil || !film.veil) return;
    veil = {};
    fetch(BASE + film.veil, { signal: stop.signal }).then((r) => r.blob()).then(bitmap).then((img) => {
      if (!gone) {
        veil.t = gl.createTexture();
        gl.activeTexture(gl.TEXTURE5);
        gl.bindTexture(gl.TEXTURE_2D, veil.t);
        smooth(gl.TEXTURE_2D);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img);
      }
      img.close();
    }, () => { veil = null; });
  }

  const fetchTrack = (s, track, file) => unpack(file, stop.signal, (h) => { Object.assign(s[track], { data: [], codec: h.codec, size: h.size, base: h.base?.map((c) => Float32Array.from({ length: 12 }, (_, i) => c[(i >> 1) + (i & 1) * 6])) }); }, (i, data) => { s[track].data[i] = data; if ((i + 1) % s[track].gop === 0 || i === s[track].count - 1) work(); }, count);

  /* Downloads, one at a time, whatever's most useful: the scene being watched
     and the next, the frames in between for those, then the same for the one
     after, then any that were skipped. */
  let loading = false;
  async function load() {
    if (loading || gone || !kind) return;
    const k = ORDER.indexOf(head.scene);
    const near = scrolling ? ORDER.slice(k, k + 2) : ORDER.slice(0, 2);
    const then = scrolling ? ORDER.slice(k + 2, k + 3) : [];
    const idle = (names) => names.find((n) => scenes[n].state === 'idle');
    const coarse = (names) => (finely && kind !== 'small' ? names.find((n) => scenes[n].state === 'here' && scenes[n].more === 'idle' && scenes[n].cut) : undefined);
    const jobs = [[idle, near], [coarse, near], [idle, then], [coarse, then], [idle, scrolling ? ORDER.slice(0, k).reverse() : []]];
    let name;
    let extra = false;
    for (const [pick, names] of jobs) { name = pick(names); if (name) { extra = pick === coarse; break; } }
    if (!name) return;
    loading = true;
    const s = scenes[name];
    if (extra) {
      s.more = 'loading';
      try {
        await Promise.all([fetchTrack(s, 'extra', s.cut[kind].file), fetchTrack(s, 'finer', s.cut.flow.file)]);
        s.more = 'here';
      } catch {
        s.extra.data = [];
        s.finer.data = [];
        s.more = 'failed'; // it does without
      }
    } else {
      s.state = 'loading';
      const began = performance.now();
      try {
        const pictures = fetchTrack(s, 'picture', s[kind].file);
        const maps = fetchTrack(s, 'motion', s.flow.file).catch(() => {}); // without them it only ticks
        await pictures;
        const took = performance.now() - began;
        await maps;
        s.state = 'here';
        // A scene lasts a few seconds of scrolling. If one takes that long to
        // arrive, the next should be the small version.
        const rate = s[kind].bytes / took / 1000; // MB/s
        if (rate < 0.8 && s[kind].bytes > 4e5) kind = 'small';
      } catch {
        s.picture.data = [];
        s.state = 'idle';
        await new Promise((r) => { setTimeout(r, 4000); });
      }
    }
    loading = false;
    load();
  }

  async function loadLamps() {
    const all = [];
    const get = (type) => unpack(film.lights[type].file, stop.signal, null, (i, data) => { all[i] = bitmap(new Blob([data], { type: `image/${type}` })); }, count).then(() => Promise.all(all));
    const lamps = await get('avif').catch(() => get('webp'));
    if (gone) { lamps.forEach((x) => x.close()); return; }
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, gl.createTexture());
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.RGBA8, lamps[0].width, lamps[0].height, lamps.length);
    smooth(gl.TEXTURE_2D_ARRAY);
    // One a frame: eleven at once would hold up whatever else is moving.
    for (const [i, img] of lamps.entries()) {
      gl.activeTexture(gl.TEXTURE2);
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, img.width, img.height, 1, gl.RGBA, gl.UNSIGNED_BYTE, img);
      img.close();
      await new Promise((r) => { requestAnimationFrame(r); });
      if (gone) return;
    }
    lampsReady = true;
    onLit?.();
  }
  let lamps = memory >= 4; // worth waiting for
  if (lamps) loadLamps().catch(() => { lamps = false; });
  pickVersion(shape).then((k) => { kind = k; if (!k) onFail?.(); else load(); });

  /* The closest frame that's ready, or the scene's stand-in. */
  function nearest(name, i) {
    for (let d = 0; d < 40; d++) {
      for (const k of d ? [i + d, i - d] : [i]) if (open.has(`${name} ${k}`)) return `${name} ${k}`;
    }
    return standIn(name) ? `${name} still` : null;
  }
  /* The two pictures around a moment and the motion between them: the finest
     there is, or the whole frames, or nothing if those aren't ready either. */
  function pairAt(name, s, x) {
    const g = Math.min(Math.floor(x), s.count - 2);
    const n = s.parts[g];
    const ready = (gap) => (gap.base && open.has(gap.a) && open.has(gap.b) && open.has(gap.map) ? gap : null);
    if (n > 1 && finely) {
      const j = Math.min(n - 1, Math.floor((x - g) * n));
      const map = s.finerFrom[g] + j;
      const fine = ready({
        a: j ? `${name} ${s.extraFrom[g] + j - 1} extra` : `${name} ${g}`,
        b: j < n - 1 ? `${name} ${s.extraFrom[g] + j} extra` : `${name} ${g + 1}`,
        map: `${name} ${map} finer`,
        reach: s.cut.flow.reach[Math.floor(map / s.finer.gop)],
        base: s.finer.base?.[map],
        blend: (x - g) * n - j,
      });
      if (fine) return fine;
    }
    return ready({ a: `${name} ${g}`, b: `${name} ${g + 1}`, map: `${name} ${g} motion`, reach: s.flow.reach[Math.floor(g / s.gop)], base: s.motion.base?.[g], blend: x - g });
  }
  const texture = (key) => open.get(key) ?? stand.get(key.split(' ')[0]);

  /* How the picture sits on the screen for a scene: fills it, unless that would
     crop what mustn't be. Toward its end (`pos`) that turns into the way the next
     one sits, so they're cropped alike when one becomes the other. */
  function framing(name, pos = 0) {
    let f = FRAMING[shape][name];
    const next = FRAMING[shape][ORDER[ORDER.indexOf(name) + 1]];
    const x = Math.max(0, (pos - 0.8) / 0.2);
    const k = next ? x * x * (3 - 2 * x) : 0;
    if (k) f = { safe: f.safe + (next.safe - f.safe) * k, x: f.x + (next.x - f.x) * k, y: f.y + (next.y - f.y) * k };
    const w = canvas.width;
    const h = canvas.height;
    const fill = Math.max(w / W, h / H);
    const scale = Math.min(fill, w / (W * f.safe));
    const sx = w / (W * scale);
    const sy = h / (H * scale);
    const m = [(1 - sx) * f.x, sy > 1 ? 0 : (1 - sy) * f.y, sx, sy];
    if (!k) return m;
    const { zoom, move } = joinOf(shape, name);
    const z = 1 + (zoom - 1) * k;
    return [0.5 + (m[0] - 0.5 - move[0] * k) / z, 0.5 + (m[1] - 0.5 - move[1] * k) / z, m[2] / z, m[3] / z];
  }

  return {
    shape,
    /* Where the last card is, frame by frame (film/fci.py). */
    card: film.card,
    get lit() { return lampsReady; },
    /* For the loading screen. How much of what a visit starts with has come (the
       lamps, the scene it's on and the one after), whether the first picture
       could go up, and whether all of it is here and unpacked. */
    get arrived() {
      const two = ORDER.slice(ORDER.indexOf(head.scene)).slice(0, 2).map((name) => scenes[name]);
      if (!kind) return { done: 0, first: false, all: false };
      const size = two.reduce((n, s) => n + s[kind].bytes + s.flow.bytes, lamps ? film.lights.avif.bytes : 0);
      const first = (!lamps || lampsReady) && open.has(`${head.scene} ${head.i}`);
      return { done: Math.min(1, got / size), first, all: first && two.every((s) => s.state === 'here') && !queue.length && !busy.size };
    },
    /* Once a screen frame: puts waiting pictures on the card, and says whether
       there were any. */
    feed,
    /* Once a screen frame while nothing moves. */
    prepare,
    /* Someone's scrolling: fetch the scenes ahead. */
    more() { if (!scrolling) { scrolling = true; load(); loadVeil(); } },
    /* Frames are running late here: ask less of the machine from now on. */
    ease() { if (kind) kind = 'small'; finely = false; work(); },
    /* Whether to read pictures the better way, which takes longer. */
    set crisp(on) { gl.uniform1f(at.crisp, on ? 1 : 0); },
    get version() { return kind; },
    /* Where on the picture (0..1) a point of the screen (0..1) is. */
    toPicture(name, u, v) { const m = framing(name); return [m[0] + u * m[2], m[1] + v * m[3]]; },
    /* And where on the screen a point of the picture is, late in a scene. */
    toScreen(name, pos, u, v) { const m = framing(name, pos); return [(u - m[0]) / m[2], (v - m[1]) / m[3]]; },
    /* The frame it's on, and how far past it. */
    frameAt(name, pos, rest = 0) { const x = pos * (scenes[name].count - 1); return x + (Math.round(x) - x) * rest; },
    resize(w, h) {
      if (canvas.width === w && canvas.height === h) return false;
      canvas.width = w;
      canvas.height = h;
      gl.viewport(0, 0, w, h);
      return true;
    },
    /* Draws `pos` (0..1) of a scene. `into` is how far it has melted into the
       next one's first frame; `rest` (0..1) is how settled it is on a
       whole frame; `light` is where the lamp is, if the opening is
       still lit by it (`lit` 1..0); `hush` dims the picture, `fade` turns it to paper. Returns whether there was a picture. */
    draw({ scene, pos, rest = 0, into = 0, next = null, lit = 0, light = REST, fade = 0, hush = 0 }) {
      if (fade >= 1) {
        gl.clearColor(...page, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        return true;
      }
      const s = scenes[scene];
      let where = pos * (s.count - 1);
      // Standing still, it settles on a whole frame, which is a real picture.
      where += (Math.round(where) - where) * rest;
      const i = Math.round(where);
      if (scene !== head.scene || i !== head.i || Math.abs(where - head.x) > 0.2) {
        const step = (ORDER.indexOf(scene) - ORDER.indexOf(head.scene)) * 1e4 + where - head.x;
        const groups = [scene, step < 0, ...['picture', 'extra', 'finer'].map((k) => s.groupAt(k, where))].join(' ');
        const moved = groups !== head.groups;
        head = { scene, i, x: where, dir: step < 0 ? -1 : 1, groups };
        if (moved) { work(); load(); }
      }
      const useLamps = lit > 0 && lampsReady;
      const key = nearest(scene, i);
      if (!key && !(useLamps && lit >= 1)) return false;
      let blend = 0;
      let between = false;
      let fine = false;
      let melt = 0;
      if (key) {
        const gap = where > 0 ? pairAt(scene, s, where) : null;
        if (gap) {
          show(0, open.get(gap.a));
          show(1, open.get(gap.b));
          show(3, open.get(gap.map));
          gl.uniform2f(at.reach, ...gap.reach);
          gl.uniform2fv(at.base, gap.base);
          blend = gap.blend;
          between = true;
          fine = gap.map.endsWith('finer');
        } else show(0, texture(key));
        // Melting into the next scene goes on top, so this one never stops moving.
        const other = into > 0 && next ? nearest(next, 0) : null;
        if (other) { show(4, texture(other)); melt = into; gl.uniform4f(at.mapped, ...framing(next)); }
      }
      gl.uniform1f(at.sliding, between ? 1 : 0);
      gl.uniform1f(at.into, melt);
      gl.uniform4f(at.map, ...framing(scene, pos));
      if (melt) { const { way } = joinOf(shape, scene); gl.uniform1i(at.way, way === 'veil' ? (veil?.t ? 3 : 0) : { out: 1, up: 2 }[way] ?? 0); }
      gl.uniform1f(at.blend, blend);
      gl.uniform1f(at.lit, useLamps ? (key ? lit : 1) : 0);
      gl.uniform1f(at.fade, fade);
      gl.uniform1f(at.hush, hush);
      gl.uniform3f(at.wall, ...WALLS[scene].map((v, k) => v + ((melt ? WALLS[next][k] : v) - v) * melt));
      gl.uniform1f(at.seed, (i * 7.13) % 97);
      if (useLamps) {
        const { which, much } = lampsFor(...light);
        gl.uniform4f(at.which, ...which);
        gl.uniform4f(at.much, ...much);
        gl.uniform1f(at.room, 1);
      }
      // For film-test's --perf: the moment that was due, and the one that went up.
      if (import.meta.env.DEV) { const base = ORDER.slice(0, ORDER.indexOf(scene)).reduce((n, k) => n + scenes[k].count, 0); window.__film = { target: base + where, shown: between ? base + where : key ? base + Number(key.split(' ')[1].replace('still', '-999')) : base + where, version: kind, fine: fine && between ? 1 : 0, cut: s.parts[Math.min(Math.floor(where), s.count - 2)] }; }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return true;
    },
    destroy() {
      gone = true;
      stop.abort();
      decoders.forEach((d) => d.close());
      queue.splice(0).forEach((q) => q.frame.close());
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
