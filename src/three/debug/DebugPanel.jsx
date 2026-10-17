import { useThree } from '@react-three/fiber';
import { useControls } from 'leva';
import { Perf } from 'r3f-perf';
import { desk, useDesk } from '../store';

/* `npm run dev`, then open the desk with ?debug: frame stats (r3f-perf) and
   a few live knobs (leva). Never part of a production build. */
export default function DebugPanel() {
  const gl = useThree((s) => s.gl);
  const s = useDesk.getState();
  const live = (fn) => (value, _path, context) => { if (!context?.initial) fn(value); };

  useControls('desk', {
    quality: { value: s.quality, options: ['high', 'mid', 'low'], onChange: live((v) => useDesk.setState({ quality: v, qualityMode: v })) },
    post: { value: true, onChange: live((v) => useDesk.setState({ postOn: v })) },
    exposure: { value: gl.toneMappingExposure, min: 0.3, max: 2, step: 0.05, onChange: live((v) => { gl.toneMappingExposure = v; }) },
    lamp: { value: s.lamp, onChange: live((v) => useDesk.setState({ lamp: v })) },
    lights: { value: s.lights, onChange: live((v) => desk.terminal?.run(`lights ${v ? 'on' : 'off'}`)) },
    party: { value: s.party, onChange: live((v) => useDesk.setState({ party: v })) },
    reducedMotion: { value: s.reducedMotion, onChange: live((v) => useDesk.setState({ reducedMotion: v })) },
  });

  return <Perf position="bottom-left" />;
}
