import { DESK_OBJECTS } from '../../content/desk.js';
import { POSES } from '../config';
import { desk, useDesk } from '../store';

/* Things to find. Saved in localStorage (wrapped, so blocked storage just
   means they don't persist). Locked ones show as ??? in `achievements`. */
export const ACHIEVEMENTS = [
  { id: 'duck', name: 'Rubber Duck Debugging', hint: 'squeaked the duck five times' },
  { id: 'net', name: 'Nothing But Net', hint: 'three paper balls in the bin' },
  { id: 'lightsout', name: 'Lights Out', hint: 'lamp off and `lights off`' },
  { id: 'owl', name: 'Night Owl', hint: 'came by between midnight and 5am' },
  { id: 'konami', name: 'Up Up Down Down', hint: 'the Konami code' },
  { id: 'sudo', name: 'Nice Try', hint: 'sudo rm -rf /' },
  { id: 'vim', name: 'Vim Trap', hint: 'got out of vim' },
  { id: 'ping', name: 'Sonar', hint: 'pinged the sub' },
  { id: 'explorer', name: 'Explorer', hint: 'visited every object on the desk' },
];

const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'KeyB', 'KeyA'];
const VISIT_KEY = 'desk3d-visited';

function loadVisited() {
  try { return new Set(JSON.parse(localStorage.getItem(VISIT_KEY)) || []); }
  catch { return new Set(); }
}

export function installAchievements() {
  desk.achieve = (id) => {
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a || !useDesk.getState().unlock(id)) return;
    useDesk.getState().toast({ kind: 'achievement', title: a.name, text: a.hint, duration: 5200 });
    desk.sfx?.achievement();
  };
  desk.achievementList = () => {
    const found = useDesk.getState().achievements;
    return ACHIEVEMENTS.map((a) => ({ ...a, found: found.includes(a.id) }));
  };

  // Explorer: every object with a camera pose, across visits.
  const visited = loadVisited();
  const targets = DESK_OBJECTS.map((o) => o.id).filter((id) => POSES[id]);
  const onArrive = (e) => {
    if (!POSES[e.detail]) return;
    visited.add(e.detail);
    try { localStorage.setItem(VISIT_KEY, JSON.stringify([...visited])); } catch { /* fine */ }
    if (targets.every((id) => visited.has(id))) desk.achieve('explorer');
  };
  window.addEventListener('desk:arrive', onArrive);

  // Konami code: RGB party.
  let seq = [];
  const onKey = (e) => {
    if (useDesk.getState().phase !== 'ready') return;
    seq = [...seq, e.code].slice(-KONAMI.length);
    if (seq.join() === KONAMI.join()) {
      seq = [];
      const party = !useDesk.getState().party;
      useDesk.setState({ party });
      desk.hint?.(party ? 'RGB party mode.' : 'Party over.');
      desk.achieve('konami');
    }
  };
  window.addEventListener('keydown', onKey);

  // Lights Out: the lamp off and `lights off`; the window fills with stars.
  const unsubscribe = useDesk.subscribe((s, prev) => {
    const out = !s.lamp && !s.lights;
    if (out !== s.lightsOut) useDesk.setState({ lightsOut: out });
    if (out && !prev.lightsOut && s.phase === 'ready') desk.achieve('lightsout');
  });

  return () => {
    window.removeEventListener('desk:arrive', onArrive);
    window.removeEventListener('keydown', onKey);
    unsubscribe();
  };
}

/* Night Owl: checked once the desk is up; JARVIS notices. */
export function checkNightOwl(shell) {
  const now = new Date();
  if (now.getHours() >= 5) return;
  const time = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  setTimeout(() => {
    shell?.print([[{ t: 'jarvis ', c: 'magenta' }, { t: '› ', c: 'dim' }, { t: `It's ${time} where you are. Night owl, then. You'll fit right in here.`, c: 'fg' }]]);
    desk.achieve('owl');
  }, 2600);
}
