import { desk, useDesk } from '../store';

/* `voice on`: JARVIS reads its answers aloud with the browser's own speech
   synthesis, preferring a British voice. Off by default; the choice is kept. */
const KEY = 'desk3d-voice';
const PREFERRED = [/daniel/i, /uk english male/i, /ryan/i, /george/i, /arthur/i, /en-GB/i];

function pickVoice() {
  const voices = window.speechSynthesis.getVoices();
  for (const test of PREFERRED) {
    const v = voices.find((x) => test.test(x.name) || test.test(x.lang));
    if (v) return v;
  }
  return voices.find((x) => x.lang?.startsWith('en')) || null;
}

export function installVoice() {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  let on = false;
  try { on = supported && localStorage.getItem(KEY) === 'on'; } catch { /* storage blocked */ }
  desk.voice = {
    supported,
    get on() { return on; },
    set(value) {
      on = supported && value;
      try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* storage blocked */ }
      if (!on && supported) window.speechSynthesis.cancel();
    },
    speak(text) {
      if (!on) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text.replace(/\n?\(it's the .*\)$/s, '').replace(/[`*]/g, ''));
      const voice = pickVoice();
      if (voice) u.voice = voice;
      u.rate = 1.04;
      u.pitch = 0.9;
      window.speechSynthesis.speak(u);
    },
    stop() { if (supported) window.speechSynthesis.cancel(); },
  };
  // Leaving the desk ends the sentence.
  const unsub = useDesk.subscribe((s, prev) => { if (s.phase !== prev.phase && s.phase === 'exiting') desk.voice?.stop(); });
  return () => { unsub(); desk.voice?.stop(); desk.voice = null; };
}
