import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { applySound, initSound } from './sound';
import { useDesk } from '../store';

/* Starts the audio on the first gesture. Entering through the button counts,
   so most visits start with rain; a deep link waits for a tap or a key. */
export default function SoundSystem() {
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const start = () => {
      initSound(camera);
      useDesk.setState({ audioUnlocked: true });
      applySound();
    };
    if (navigator.userActivation?.hasBeenActive) start();
    const events = ['pointerdown', 'keydown', 'touchend'];
    const onGesture = () => {
      start();
      events.forEach((e) => window.removeEventListener(e, onGesture, true));
    };
    events.forEach((e) => window.addEventListener(e, onGesture, true));
    const unsub = useDesk.subscribe((s, prev) => {
      if (s.sound !== prev.sound || s.phase !== prev.phase) applySound();
    });
    document.addEventListener('visibilitychange', applySound);
    return () => {
      events.forEach((e) => window.removeEventListener(e, onGesture, true));
      unsub();
      document.removeEventListener('visibilitychange', applySound);
    };
  }, [camera]);

  return null;
}
