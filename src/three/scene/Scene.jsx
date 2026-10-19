import { ContactShadows, useGLTF } from '@react-three/drei';
import { DESK } from '../config';
import { useDesk } from '../store';
import Room, { Window } from './Room';
import Monitor from './Monitor';
import Keyboard from './Keyboard';
import Laptop from './Laptop';
import Phone from './Phone';
import DevBoard from './DevBoard';
import Lamp from './Lamp';
import Shelf, { Trophy, FilmReel, ShelfSub } from './Shelf';
import Corkboard from './Corkboard';
import Poster from './Poster';
import Books from './Books';
import { DeskClock, Headphones, Mouse, Mug, Notebook, Notepad, Rolodex, Stationery, Sticky } from './Props';
import Toys from './Toys';
import Galaxy from './Galaxy';
import Furniture from './Furniture';
import Lighting from '../systems/Lighting';
import Effects from '../systems/Effects';
import { Hotspot } from '../systems/Hotspots';
import { MODELS } from './models';

// Start fetching the few downloaded models as soon as this chunk evaluates.
for (const url of MODELS) useGLTF.preload(url, false, true);

export default function Scene() {
  return (
    <>
      <Lighting />
      <Room />
      <Galaxy />
      <Hotspot id="window"><Window /></Hotspot>
      <Hotspot id="monitor" anchorOffset={[0, 0.02, 0]}><Monitor /></Hotspot>
      <Hotspot id="keyboard"><Keyboard /></Hotspot>
      <Hotspot id="laptop"><Laptop /></Hotspot>
      <Hotspot id="phone"><Phone /></Hotspot>
      <Hotspot id="devboard"><DevBoard /></Hotspot>
      <Hotspot id="lamp"><Lamp /></Hotspot>
      <Shelf />
      <Hotspot id="shelf"><ShelfSub /></Hotspot>
      <Hotspot id="trophy"><Trophy /></Hotspot>
      <Hotspot id="filmreel"><FilmReel /></Hotspot>
      <Hotspot id="corkboard"><Corkboard /></Hotspot>
      <Hotspot id="poster"><Poster /></Hotspot>
      <Hotspot id="books"><Books /></Hotspot>
      <Hotspot id="notebook"><Notebook /></Hotspot>
      <Hotspot id="sticky" anchorOffset={[0, 0.01, 0]}><Sticky /></Hotspot>
      <Hotspot id="rolodex"><Rolodex /></Hotspot>
      <Hotspot id="headphones"><Headphones /></Hotspot>
      <Mug />
      <Notepad />
      <Mouse />
      <Hotspot id="clock"><DeskClock /></Hotspot>
      <Stationery />
      <Toys />
      <Furniture />
      <BakedShadows />
      <Effects />
    </>
  );
}

/* The low tier has no shadow maps: a contact shadow under everything on the
   desk, rendered once, keeps the props from floating. Rendered only once the
   scene is being drawn; until its shaders link it's hidden and would bake nothing. */
function BakedShadows() {
  const show = useDesk((s) => s.quality === 'low' && s.compiled);
  if (!show) return null;
  const w = DESK.x1 - DESK.x0;
  const d = DESK.z1 - DESK.z0;
  return (
    <ContactShadows
      frames={1}
      position={[(DESK.x0 + DESK.x1) / 2, DESK.top + 0.0015, (DESK.z0 + DESK.z1) / 2]}
      scale={[w, d]}
      resolution={512}
      far={0.45}
      blur={2.2}
      opacity={0.6}
    />
  );
}
