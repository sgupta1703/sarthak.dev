/* ─── Desk layout ────────────────────────────────────────────────────────────
   Meters, y up, z toward the viewer. The desk stands against the back wall;
   the window is in the left wall, so moonlight rims everything from the left
   and throws the rain's shadows across the desk and the back wall. */

export const ROOM = { back: -0.46, left: -1.3, right: 2.6, front: 3.2, ceiling: 2.65 };
export const DESK = { top: 0.75, thickness: 0.035, x0: -0.85, x1: 0.85, z0: -0.44, z1: 0.34 };
export const WINDOW = { z0: -0.3, z1: 0.9, y0: 0.92, y1: 2.12 };

// The monitor faces +z and stands upright, which keeps the morph's framing exact.
export const SCREEN = { center: [-0.08, 1.085, -0.236], width: 0.6, height: 0.3375 };

export const SPOTS = {
  keyboard: [-0.08, DESK.top, 0.1],
  mouse: [0.19, DESK.top, 0.12],       // centre of the small pad it slides on
  laptop: [0.66, DESK.top, -0.13],
  phone: [0.36, DESK.top, 0.22],
  notebook: [0.57, DESK.top, 0.22],
  rolodex: [-0.765, DESK.top, 0.25],   // front-left: clear of the laptop from the camera
  pencils: [-0.8, DESK.top, -0.38],     // back-left corner, beside the lamp
  mug: [-0.56, DESK.top, -0.1],
  notepad: [-0.36, DESK.top, 0.2],      // fully on the desk; it used to overhang the front edge
  devboard: [-0.6, DESK.top, 0.12],     // in front of the mug
  lamp: [-0.66, DESK.top, -0.3],
  books: [0.35, DESK.top, -0.32],
  headphones: [0.06, 1.594, -0.3],     // the hook under the shelf's right end
  duck: [0.2, DESK.top, -0.17],
  cans: [-0.38, DESK.top, -0.3],
  shelf: [-0.37, 1.62, -0.36],
  sub: [-0.62, 1.62, -0.35],
  trophy: [-0.33, 1.62, -0.35],
  filmreel: [-0.17, 1.62, -0.35],
  corkboard: [0.58, 1.36, ROOM.back],
  poster: [1.166, 1.36, ROOM.back],    // right of the corkboard, same height
  clock: [-1.07, 1.86, ROOM.back],
  bin: [-0.98, 0, 0.3],
  plant: [-1.075, 0, -0.08],
  pc: [0.62, 0, -0.1],                 // under the desk's right end
  deskClock: [-0.08, DESK.top, -0.13], // under the monitor
};

/* Camera poses. Focus poses aim at `target` from direction `dir` and back
   off until a sphere of `radius` fits the view, so they frame correctly in
   any aspect ratio. Overview is authored per orientation. */
export const OVERVIEW = {
  landscape: { position: [0.62, 1.47, 2.5], target: [-0.18, 0.98, -0.18], fov: 40 },
  portrait: { position: [0.32, 2.0, 3.0], target: [0.04, 1.02, -0.12], fov: 60 },
};

export const POSES = {
  monitor: { target: SCREEN.center, dir: [0, 0, 1], radius: 0.3 },
  keyboard: { target: [-0.08, 0.77, 0.1], dir: [0.15, 0.8, 0.58], radius: 0.24 },
  phone: { target: [0.36, 0.76, 0.22], dir: [0.1, 0.88, 0.47], radius: 0.13 },
  laptop: { target: [SPOTS.laptop[0] - 0.03, 0.86, -0.17], dir: [0.42, 0.22, 0.88], radius: 0.24 },
  devboard: { target: [SPOTS.devboard[0] + 0.02, 0.8, SPOTS.devboard[2] + 0.04], dir: [0.35, 0.55, 0.76], radius: 0.15 },
  shelf: { target: [-0.38, 1.72, -0.35], dir: [0.22, -0.05, 0.97], radius: 0.38 },
  corkboard: { target: [0.58, 1.36, -0.45], dir: [0, 0, 1], radius: 0.38 },
  poster: { target: [1.166, 1.36, -0.44], dir: [-0.12, 0.02, 1], radius: 0.29 },
  books: { target: [SPOTS.books[0], 0.83, SPOTS.books[2]], dir: [0.25, 0.42, 0.87], radius: 0.17 },
  notebook: { target: [0.57, 0.76, 0.22], dir: [0.05, 0.92, 0.38], radius: 0.14 },
  rolodex: { target: [SPOTS.rolodex[0], 0.81, SPOTS.rolodex[2]], dir: [0.35, 0.42, 0.84], radius: 0.12 },
  sticky: { target: [0.17, 0.93, -0.22], dir: [0, 0.1, 1], radius: 0.09 },
  clock: { target: [SPOTS.deskClock[0], DESK.top + 0.03, SPOTS.deskClock[2]], dir: [0, 0.3, 1], radius: 0.075 },
  headphones: { target: [SPOTS.headphones[0], 1.46, SPOTS.headphones[2]], dir: [0.18, 0.05, 1], radius: 0.17 },
  lamp: { target: [-0.5, 1.05, -0.2], dir: [0.45, 0.2, 0.87], radius: 0.38 },
  trophy: { target: [-0.33, 1.7, -0.35], dir: [0.1, 0, 1], radius: 0.15 },
  filmreel: { target: [-0.17, 1.69, -0.35], dir: [0.1, 0, 1], radius: 0.13 },
  window: { target: [-1.3, 1.5, 0.3], dir: [0.98, -0.04, 0.2], radius: 0.62 },
};

export const POSE_ORDER = ['monitor', 'clock', 'keyboard', 'phone', 'notebook', 'rolodex', 'laptop', 'books', 'headphones', 'corkboard', 'poster', 'shelf', 'trophy', 'filmreel', 'sticky', 'lamp', 'devboard', 'window'];

/* Lamp joints (radians): base yaw, then each arm's lean from vertical toward
   the desk. The head's angle folds it back so the bulb points down and forward. */
export const LAMP_POSE = { yaw: 0.62, shoulder: 0.3, elbow: 1.2, head: -2.12 };

/* Warm 2700K lamp, cool monitor, moonlight. */
export const COLORS = {
  lamp: '#ffb46b',
  monitor: '#7fd3ff',
  moon: '#8fa9e0',
  night: '#0b1020',
};

export const QUALITY = {
  high: { dpr: [1, 2], shadowMap: 2048, post: 'full', volumetrics: true, rain: true, msaa: 0 },
  mid: { dpr: [0.85, 1], shadowMap: 1024, post: 'bloom', volumetrics: true, rain: true, msaa: 0 },
  low: { dpr: [0.75, 0.75], shadowMap: 0, post: 'none', volumetrics: false, rain: false, msaa: 0 },
};
