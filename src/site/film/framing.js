/* What each scene must never crop, and which part to keep when something has
   to go: `safe` is the share of the width that has to stay, `x`, `y` where. */
export const FRAMING = {
  wide: {
    opening: { safe: 0.6, x: 0.05, y: 0.5 }, lingua: { safe: 0.7, x: 0.45, y: 0.15 }, qualcomm: { safe: 0.56, x: 0.62, y: 0.5 }, verg: { safe: 0.6, x: 0.35, y: 0.95 },
    // The same for both: rings at the end of one are the rings at the start of the other.
    mil: { safe: 0.62, x: 0.7, y: 0.5 }, edgeai: { safe: 0.62, x: 0.7, y: 0.5 }, fci: { safe: 0.66, x: 0.75, y: 0.55 },
  },
  tall: {
    opening: { safe: 0.9, x: 0.5, y: 0.24 }, lingua: { safe: 0.88, x: 0.5, y: 0.35 }, qualcomm: { safe: 0.7, x: 0.5, y: 0.45 }, verg: { safe: 0.7, x: 0.5, y: 0.35 },
    mil: { safe: 0.8, x: 0.5, y: 0.5 }, edgeai: { safe: 0.8, x: 0.5, y: 0.5 }, fci: { safe: 0.86, x: 0.5, y: 0.4 },
  },
};

/* How each scene turns into the next. The first of the two has stopped by then,
   on a picture that matches: `zoom` and `move` (shares of the picture) make up
   what's left between them. `way` is how the second one shows: "out" from the
   middle, "up" from the foot, "veil" a piece at a time (film/veil.py), or all of
   it at once. `long` is the share of the scene it takes. */
export const JOINS = {
  wide: {
    opening: {}, lingua: { way: 'out' }, qualcomm: { way: 'veil', long: 0.06 }, verg: { way: 'up', long: 0.05 },
    mil: { way: 'out', zoom: 1.074 }, edgeai: { zoom: 1.022 },
  },
  tall: {
    opening: {}, lingua: { way: 'out' }, qualcomm: { way: 'veil', long: 0.06 }, verg: { way: 'up', long: 0.05 },
    mil: { way: 'out' }, edgeai: { zoom: 1.046, move: [-0.007, 0.0168] },
  },
};
export const joinOf = (shape, name) => ({ long: 0.035, zoom: 1, move: [0, 0], way: '', ...JOINS[shape][name] });
