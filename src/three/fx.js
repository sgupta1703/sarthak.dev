/* Per-frame levels the morph choreography drives and the scene reads, kept
   outside React so animating them never re-renders anything.
   light: room lights 0..1 · screenMix: snapshot 0 → terminal 1
   flicker: panel glitch 0..1 · power: panel on 0..1 · post: effects 0..1 */
export const fx = {
  light: 1,
  screenMix: 1,
  flicker: 0,
  power: 1,
  post: 1,
  screenLum: 0.12,   // average brightness of whatever the panel shows
  snapRect: null,    // [x, y, w, h] of the snapshot inside the panel's UVs
  snapshot: null,    // THREE.Texture of the page
};
