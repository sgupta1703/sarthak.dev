/* Handles the 3D desk uses to borrow the 2D backdrop. While the desk is open
   the particle cloud stops drawing; for the morph transition it draws one
   frame on request and hands back its canvas, which must be read in the same
   task (the WebGL drawing buffer is not preserved). */
export const stage = {
  paused: false,
  capture: null,
};
