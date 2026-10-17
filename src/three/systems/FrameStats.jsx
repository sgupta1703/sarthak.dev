import { useEffect } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { desk } from '../store';

/* Totals for a whole frame (shadow maps, the scene and every effect pass);
   three's info otherwise resets on each render call. Read by window.__desk. */
export default function FrameStats() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.info.autoReset = false;
    return () => { gl.info.autoReset = true; };
  }, [gl]);
  useFrame(() => {
    const { render, memory, programs } = gl.info;
    const frame = (desk.frameStats?.frame || 0) + 1;
    desk.frameStats = { frame, calls: render.calls, triangles: render.triangles, geometries: memory.geometries, textures: memory.textures, programs: programs?.length };
    gl.info.reset();
  }, -1000);
  return null;
}
