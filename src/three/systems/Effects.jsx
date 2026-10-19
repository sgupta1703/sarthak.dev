import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Bloom, ChromaticAberration, DepthOfField, EffectComposer, Noise, ToneMapping, Vignette } from '@react-three/postprocessing';
import { BlendFunction, ToneMappingMode } from 'postprocessing';
import { HalfFloatType, Vector2, Vector3 } from 'three';
import { QUALITY } from '../config';
import { fx } from '../fx';
import { desk, useDesk } from '../store';

const DETAIL_FOCUS = new Set(['devboard', 'shelf', 'headphones', 'lamp', 'trophy', 'filmreel']);

/* Keep text-bearing objects sharp; only mount depth-of-field's extra passes
   for settled object close-ups. Highlights still bloom without haloing text. */
export default function Effects() {
  const postOn = useDesk((s) => s.postOn);
  const quality = useDesk((s) => s.quality);
  const reading = useDesk((s) => ['monitor', 'clock', 'laptop', 'phone', 'books', 'corkboard', 'poster', 'notebook', 'sticky', 'window'].includes(s.focus));
  const depthOn = useDesk((s) => s.phase === 'ready' && DETAIL_FOCUS.has(s.focus) && !s.transit && !s.reducedMotion && !s.card);
  const tier = QUALITY[quality] || QUALITY.high;
  const bloom = useRef();
  const noise = useRef();
  const vignette = useRef();
  const ca = useRef();
  const dof = useRef();
  const tone = useRef();
  const caOffset = useMemo(() => new Vector2(0.0003, 0.0003), []);
  const focusTarget = useMemo(() => new Vector3(), []);

  useFrame((_, dt) => {
    const k = fx.post;
    // Keep one linear render-target shader per material for the entire visit.
    // At zero the snapshot passes through unchanged; only effect uniforms fade.
    if (tone.current) tone.current.blendMode.opacity.value = k;
    if (bloom.current) bloom.current.intensity = 0.5 * k;
    if (noise.current) noise.current.blendMode.opacity.value = 0.025 * k;
    if (vignette.current) {
      vignette.current.darkness = 0.42 * k;
      vignette.current.blendMode.opacity.value = k;
    }
    if (ca.current) ca.current.offset.set(0.0003 * k, 0.0003 * k);
    if (dof.current) {
      const s = useDesk.getState();
      const want = 1.4 * k;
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
    <EffectComposer multisampling={tier.msaa} frameBufferType={HalfFloatType}>
      <Bloom ref={bloom} mipmapBlur luminanceThreshold={1.25} luminanceSmoothing={0.2} intensity={0.5} radius={0.6} />
      {full && postOn && depthOn && <DepthOfField ref={dof} focusRange={0.16} bokehScale={0} />}
      {full && !reading && <ChromaticAberration ref={ca} offset={caOffset} radialModulation modulationOffset={0.45} />}
      <ToneMapping ref={tone} mode={ToneMappingMode.AGX} blendFunction={BlendFunction.NORMAL} />
      {full && !reading && <Noise ref={noise} premultiply blendFunction={BlendFunction.SCREEN} opacity={0.025} />}
      <Vignette ref={vignette} offset={0.28} darkness={0.42} />
    </EffectComposer>
  );
}
