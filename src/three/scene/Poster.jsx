import { useEffect, useMemo } from 'react';
import { DataTexture, Group, LoadingManager, MeshStandardMaterial, SRGBColorSpace, TextureLoader } from 'three';
import { useThree } from '@react-three/fiber';
import { ROOM, SPOTS } from '../config';
import { box, mergeByMaterial, part, plane } from './geometry';
import { solid } from '../materials/library';

const URL = '/3d/poster-verstappen.webp';
// The print is 2:3; with the frame it stands exactly as tall as the corkboard.
const PRINT = { w: 0.3157, h: 0.472 };
const FRAME = 0.016; // face width of the moulding
const DEPTH = 0.022;
const LIP = 0.003;   // how far the frame overlaps the print's edges

/* A framed print of Max Verstappen, hung beside the corkboard. */
export default function Poster() {
  const gl = useThree((s) => s.gl);
  const { group, print } = useMemo(() => {
    const g = new Group();
    const [x, y] = SPOTS.poster;
    const z = ROOM.back;
    const black = solid('#0f1012', 0.42);
    const W = PRINT.w + FRAME * 2;
    const H = PRINT.h + FRAME * 2;
    part(g, box(W, FRAME, DEPTH), black, [x, y + (H - FRAME) / 2, z + DEPTH / 2]);
    part(g, box(W, FRAME, DEPTH), black, [x, y - (H - FRAME) / 2, z + DEPTH / 2]);
    part(g, box(FRAME, PRINT.h, DEPTH), black, [x - (W - FRAME) / 2, y, z + DEPTH / 2]);
    part(g, box(FRAME, PRINT.h, DEPTH), black, [x + (W - FRAME) / 2, y, z + DEPTH / 2]);
    // A satin print, no glass: glass mirrors the close-up's key light as a
    // hard white dot in the sky. Mid-grey until the photo arrives; swapping
    // the map keeps the same shader.
    const blank = new DataTexture(new Uint8Array([92, 92, 92, 255]), 1, 1);
    blank.colorSpace = SRGBColorSpace;
    blank.needsUpdate = true;
    const print = new MeshStandardMaterial({ map: blank, roughness: 0.72 });
    part(g, plane(PRINT.w + LIP * 2, PRINT.h + LIP * 2), print, [x, y, z + DEPTH - 0.006]);
    return { group: mergeByMaterial(g), print };
  }, []);

  // Outside the default loading manager, like the city photo: entering the
  // desk never waits for it.
  useEffect(() => {
    let alive = true;
    new TextureLoader(new LoadingManager()).load(URL, (photo) => {
      if (!alive) { photo.dispose(); return; }
      photo.colorSpace = SRGBColorSpace;
      photo.anisotropy = gl.capabilities.getMaxAnisotropy();
      const previous = print.map;
      print.map = photo;
      previous.dispose();
    }, undefined, () => { /* no photo: the blank print stays */ });
    return () => { alive = false; };
  }, [gl, print]);

  return <primitive object={group} />;
}
