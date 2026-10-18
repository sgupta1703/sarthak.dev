import { Vector3 } from 'three';
import { OVERVIEW, POSES, SCREEN } from '../config';

const DEG = Math.PI / 180;

export const isPortrait = (aspect) => aspect < 0.9;

/* Where the camera sits for a pose at this aspect ratio. Focus poses back
   off until a sphere of `radius` around the target fits the narrower FOV. */
export function computePose(id, aspect) {
  const portrait = isPortrait(aspect);
  const ov = OVERVIEW[portrait ? 'portrait' : 'landscape'];
  const pose = POSES[id];
  if (!pose) {
    // Preserve the desk's width on especially narrow phones without putting
    // the camera outside the room. Close-ups retain their tighter lens.
    const fov = portrait
      ? 2 * Math.atan(Math.tan(ov.fov * DEG / 2) * Math.max(1, 0.46 / Math.max(aspect, 0.3))) / DEG
      : ov.fov;
    return { position: new Vector3(...ov.position), target: new Vector3(...ov.target), fov };
  }
  const fov = portrait ? 50 : 40;
  const vf = fov * DEG;
  const hf = 2 * Math.atan(Math.tan(vf / 2) * aspect);
  const dist = (pose.radius / Math.sin(Math.min(vf, hf) / 2)) * 1.04;
  const target = new Vector3(...pose.target);
  const position = new Vector3(...pose.dir).normalize().multiplyScalar(dist).add(target);
  return { position, target, fov };
}


/* Camera pose that makes the snapshot fill the viewport exactly. The page is
   letterboxed inside the panel when the aspects differ, so the bars sit just
   outside the frame and the bezel appears as the camera pulls back. */
export function morphPose(shotAspect, viewAspect, fov) {
  const W = SCREEN.width;
  const H = SCREEN.height;
  let ws = W;
  let hs = W / shotAspect;
  if (shotAspect < W / H) { hs = H; ws = H * shotAspect; }
  const tanV = Math.tan((fov * DEG) / 2);
  const d = Math.max(hs / 2 / tanV, ws / 2 / (tanV * viewAspect));
  const target = new Vector3(...SCREEN.center);
  return {
    position: target.clone().add(new Vector3(0, 0, d)),
    target,
    fov,
    rect: [(1 - ws / W) / 2, (1 - hs / H) / 2, ws / W, hs / H],
  };
}

