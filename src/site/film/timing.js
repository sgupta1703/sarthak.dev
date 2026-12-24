/* How the film spends the scroll. Each scene gets `long` screens of it. `words`
   is the part of the scene, 0 to 1, during which its caption is up:
   [coming in, in, going out, gone]. */
export const TIMING = {
  opening: { long: 1.7, words: [-1, -0.5, 0.05, 0.3] },
  lingua: { long: 4, words: [0.3, 0.44, 0.7, 0.77] },
  qualcomm: { long: 7.2, words: [0.15, 0.21, 0.253, 0.283] },
  verg: { long: 3.6, words: [0.34, 0.45, 0.67, 0.74] },
  mil: { long: 3.4, words: [0.32, 0.42, 0.63, 0.7] },
  edgeai: { long: 3, words: [0.3, 0.41, 0.74, 0.8] },
  fci: { long: 4.5, words: [0.23, 0.33, 0.58, 0.635] },
};

/* The moments nobody should miss: where in each scene one scroll, however hard,
   comes to rest, and the next goes on from (glide.js). */
export const STOPS = {
  lingua: [0.57],
  qualcomm: [0.232, 0.41, 0.808, 0.905], // the headline, the voice message, its words, the calendar
  verg: [0.55],
  mil: [0.52],
  edgeai: [0.57],
  fci: [0.46],
};

/* Where each scene starts and how long it is, in screens. */
export const PLACES = Object.fromEntries(Object.entries(TIMING).map(([name, { long }], i, all) => [name, [all.slice(0, i).reduce((n, [, s]) => n + s.long, 0), long]]));
