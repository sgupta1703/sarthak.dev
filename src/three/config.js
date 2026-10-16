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
  mouse: [0.27, DESK.top, 0.12],
  laptop: [0.56, DESK.top, -0.13],
  phone: [0.36, DESK.top, 0.22],
  notebook: [0.57, DESK.top, 0.22],
  rolodex: [0.77, DESK.top, 0.17],
  mug: [-0.53, DESK.top, 0.235],
  notepad: [-0.36, DESK.top, 0.26],
  devboard: [-0.64, DESK.top, -0.02],
  lamp: [-0.66, DESK.top, -0.3],
  books: [0.3, DESK.top, -0.33],
  headphones: [0.73, DESK.top, -0.33],
  duck: [0.2, DESK.top, -0.17],
  cans: [-0.38, DESK.top, -0.3],
  shelf: [-0.37, 1.62, -0.36],
  sub: [-0.62, 1.62, -0.35],
  trophy: [-0.33, 1.62, -0.35],
  filmreel: [-0.17, 1.62, -0.35],
  corkboard: [0.58, 1.36, ROOM.back],
  clock: [-1.07, 1.86, ROOM.back],
  bin: [-1.0, 0, 0.44],
  plant: [-1.08, 0, -0.24],
  pc: [1.08, 0, -0.12],
  chair: [1.82, 0, 0.62],
};

/* Camera poses. Focus poses aim at `target` from direction `dir` and back
   off until a sphere of `radius` fits the view, so they frame correctly in
   any aspect ratio. Overview is authored per orientation. */
export const OVERVIEW = {
  landscape: { position: [0.58, 1.5, 2.3], target: [-0.22, 1.1, -0.18], fov: 40 },
  portrait: { position: [0.26, 2.08, 2.75], target: [-0.08, 1.0, -0.16], fov: 50 },
};

export const POSES = {
  monitor: { target: SCREEN.center, dir: [0, 0, 1], radius: 0.36 },
  keyboard: { target: [-0.08, 0.77, 0.1], dir: [0.15, 0.8, 0.58], radius: 0.24 },
  phone: { target: [0.36, 0.76, 0.22], dir: [0.1, 0.88, 0.47], radius: 0.13 },
  laptop: { target: [0.53, 0.86, -0.17], dir: [0.42, 0.22, 0.88], radius: 0.24 },
  devboard: { target: [-0.64, 0.8, -0.02], dir: [0.35, 0.55, 0.76], radius: 0.15 },
  shelf: { target: [-0.38, 1.72, -0.35], dir: [0.22, -0.05, 0.97], radius: 0.38 },
  corkboard: { target: [0.58, 1.36, -0.45], dir: [0, 0, 1], radius: 0.38 },
  books: { target: [0.3, 0.83, -0.33], dir: [0.25, 0.42, 0.87], radius: 0.17 },
  notebook: { target: [0.57, 0.76, 0.22], dir: [0.05, 0.92, 0.38], radius: 0.14 },
  rolodex: { target: [0.77, 0.81, 0.17], dir: [-0.2, 0.42, 0.88], radius: 0.12 },
  sticky: { target: [0.17, 0.93, -0.22], dir: [0, 0.1, 1], radius: 0.09 },
  headphones: { target: [0.73, 0.9, -0.33], dir: [0.78, 0.22, 0.58], radius: 0.19 },
  lamp: { target: [-0.5, 1.05, -0.2], dir: [0.45, 0.2, 0.87], radius: 0.38 },
  trophy: { target: [-0.33, 1.7, -0.35], dir: [0.1, 0, 1], radius: 0.15 },
  filmreel: { target: [-0.17, 1.69, -0.35], dir: [0.1, 0, 1], radius: 0.13 },
  window: { target: [-1.3, 1.5, 0.3], dir: [0.98, -0.04, 0.2], radius: 0.62 },
};

export const POSE_ORDER = ['monitor', 'keyboard', 'phone', 'notebook', 'rolodex', 'laptop', 'books', 'headphones', 'corkboard', 'shelf', 'trophy', 'filmreel', 'sticky', 'lamp', 'devboard', 'window'];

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
  mid: { dpr: [1, 1.5], shadowMap: 1024, post: 'bloom', volumetrics: true, rain: true, msaa: 0 },
  low: { dpr: [1, 1], shadowMap: 0, post: 'none', volumetrics: false, rain: false, msaa: 0 },
};
