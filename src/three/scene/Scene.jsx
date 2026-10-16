import { useGLTF } from '@react-three/drei';
import Room from './Room';
import Monitor from './Monitor';
import Keyboard from './Keyboard';
import Laptop from './Laptop';
import Phone from './Phone';
import DevBoard from './DevBoard';
import Lamp from './Lamp';
import Shelf from './Shelf';
import Corkboard from './Corkboard';
import Books from './Books';
import Props from './Props';
import Furniture from './Furniture';
import Lighting from '../systems/Lighting';
import Effects from '../systems/Effects';

// Start fetching the few downloaded models as soon as this chunk evaluates.
for (const name of ['duck', 'plant', 'succulent', 'stationery']) useGLTF.preload(`/3d/models/${name}.glb`, false, true);

export default function Scene() {
  return (
    <>
      <Lighting />
      <Room />
      <Monitor />
      <Keyboard />
      <Laptop />
      <Phone />
      <DevBoard />
      <Lamp />
      <Shelf />
      <Corkboard />
      <Books />
      <Props />
      <Furniture />
      <Effects />
    </>
  );
}
