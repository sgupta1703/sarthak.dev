import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Bloom, ChromaticAberration, DepthOfField, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { HalfFloatType, Vector2, Vector3 } from 'three';
import { QUALITY } from '../config';
import { fx } from '../fx';
import { desk, useDesk } from '../store';

/* Bloom on anything brighter than 1.0 (screens, bulb, LEDs; lit surfaces stay
   below it), AgX tone mapping, a little grain and vignette, the faintest
   chromatic fringe at the edges, and depth of field only while focused. */
export default function Effects() {
  const postOn = useDesk((s) => s.postOn);
  const quality = useDesk((s) => s.quality);
  const tier = QUALITY[quality] || QUALITY.high;
  const bloom = useRef();
  const noise = useRef();
  const vignette = useRef();
  const ca = useRef();
  const dof = useRef();
  const caOffset = useMemo(() => new Vector2(0.0006, 0.0006), []);
  const focusTarget = useMemo(() => new Vector3(), []);

  useFrame((_, dt) => {
    const k = fx.post;
    if (bloom.current) bloom.current.intensity = 0.95 * k;
    if (noise.current) noise.current.blendMode.opacity.value = 0.055 * k;
    if (vignette.current) vignette.current.darkness = 0.62 * k;
    if (ca.current) ca.current.offset.set(0.0006 * k, 0.0006 * k);
    if (dof.current) {
      const s = useDesk.getState();
      const focused = s.focus !== 'overview' && !s.transit && !s.reducedMotion;
      const want = focused ? 2.2 : 0;
      dof.current.bokehScale += (want - dof.current.bokehScale) * Math.min(1, dt * 3);
      // Focus on what's in hand (a card, the sub), otherwise on the camera's target.
      if ((s.card || s.inspect) && desk.held) focusTarget.copy(desk.held);
      else desk.controls?.getTarget(focusTarget);
      dof.current.target = focusTarget;
    }
  });

  if (tier.post === 'none') return null;
  const full = tier.post === 'full';
  return (
    <EffectComposer enabled={postOn} multisampling={tier.msaa} frameBufferType={HalfFloatType}>
      <Bloom ref={bloom} mipmapBlur luminanceThreshold={1.0} luminanceSmoothing={0.25} intensity={0.95} radius={0.72} />
      {full && <DepthOfField ref={dof} focusRange={0.12} bokehScale={0} />}
      {full && <ChromaticAberration ref={ca} offset={caOffset} radialModulation modulationOffset={0.45} />}
      <ToneMapping mode={ToneMappingMode.AGX} />
      {full && <Noise ref={noise} premultiply blendFunction={BlendFunction.SCREEN} opacity={0.055} />}
      <Vignette ref={vignette} offset={0.28} darkness={0.62} />
    </EffectComposer>
  );
}
