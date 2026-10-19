import { useEffect, useRef, useState } from 'react';
import { Vector3 } from 'three';
import { DESK_OBJECTS } from '../../content/desk.js';
import { describe } from '../labels';
import { hotspots } from '../systems/hotspotRegistry';
import { desk, useDesk } from '../store';

const v = new Vector3();

function project(anchor) {
  const cam = desk.camera;
  const root = desk.root;
  if (!cam || !root || !anchor) return null;
  v.copy(anchor).project(cam);
  if (v.z > 1) return null;
  return { x: ((v.x + 1) / 2) * root.clientWidth, y: ((1 - v.y) / 2) * root.clientHeight };
}

/* A small mono label above whatever is under the pointer (or keyboard focus). */
export function HoverLabel() {
  const hovered = useDesk((s) => s.hovered);
  const ref = useRef(null);
  useEffect(() => {
    if (!hovered) return undefined;
    let raf = 0;
    const loop = () => {
      const p = project(hotspots.get(hovered)?.anchor);
      const el = ref.current;
      if (el) {
        if (p) {
          // Kept on screen: the poster's label would hang off the right edge.
          const half = el.offsetWidth / 2 + 8;
          const x = Math.min(Math.max(p.x, half), Math.max(half, desk.root.clientWidth - half));
          el.style.transform = `translate(${x}px, ${p.y}px) translate(-50%, -100%)`;
          el.style.opacity = '1';
        }
        else el.style.opacity = '0';
      }
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [hovered]);
  if (!hovered) return null;
  const d = describe(hovered);
  return (
    <div ref={ref} className="desk-label" aria-hidden="true">
      <span>{d.name}</span>{d.about && <><i>·</i><span className="desk-label-about">{d.about}</span></>}
    </div>
  );
}

/* The objects as real buttons, in a sensible order: Tab walks through them,
   Enter picks one. Visually hidden; the hover label shows the selection. */
const ORDER = ['monitor', 'clock', 'keyboard', 'phone', 'laptop', 'notebook', 'rolodex', 'headphones', 'books', 'corkboard', 'poster', 'sticky', 'shelf', 'trophy', 'filmreel', 'lamp', 'devboard', 'window'];
export function HotspotNav() {
  const ready = useDesk((s) => s.phase === 'ready');
  if (!ready) return null;
  const ids = [...ORDER, ...DESK_OBJECTS.map((o) => o.id).filter((id) => !ORDER.includes(id))];
  return (
    <nav className="sr-only desk-nav" aria-label="Objects on the desk">
      {ids.map((id) => {
        const d = describe(id);
        return (
          <button key={id} type="button"
            onFocus={() => useDesk.setState({ hovered: id })}
            onBlur={() => useDesk.setState((s) => (s.hovered === id ? { hovered: null } : {}))}
            onClick={() => desk.activate(id)}>
            {d.name}{d.about ? `: ${d.about}` : ''}
          </button>
        );
      })}
    </nav>
  );
}

/* First visit only: after four quiet seconds, every interactable pings once. */
export function Beacons() {
  const ready = useDesk((s) => s.phase === 'ready');
  const first = useDesk((s) => s.firstVisit);
  const [points, setPoints] = useState(null);
  useEffect(() => {
    if (!ready || !first) return undefined;
    let timer = setTimeout(show, 4000);
    const reset = () => { clearTimeout(timer); timer = setTimeout(show, 4000); };
    function show() {
      const s = useDesk.getState();
      if (s.focus !== 'overview' || s.panel || s.transit) return reset();
      const pts = [...hotspots.values()].map((h) => ({ id: h.id, p: project(h.anchor) })).filter((x) => x.p);
      setPoints(pts);
      useDesk.getState().markVisited();
      setTimeout(() => setPoints(null), 2600);
    }
    window.addEventListener('pointermove', reset);
    window.addEventListener('keydown', reset);
    return () => { clearTimeout(timer); window.removeEventListener('pointermove', reset); window.removeEventListener('keydown', reset); };
  }, [ready, first]);
  if (!points) return null;
  return (
    <div className="desk-beacons" aria-hidden="true">
      {points.map(({ id, p }, i) => <span key={id} style={{ left: p.x, top: p.y, animationDelay: `${i * 45}ms` }} />)}
    </div>
  );
}

/* Hints and achievement toasts, terminal-style. */
export function Toasts() {
  const toasts = useDesk((s) => s.toasts);
  useEffect(() => {
    desk.hint = (text) => useDesk.getState().toast({ kind: 'hint', text, duration: 2800 });
  }, []);
  return (
    <div className="desk-toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`desk-toast is-${t.kind}`}>
          {t.kind === 'achievement' ? <><b>achievement unlocked</b><span>{t.title}</span><small>{t.text}</small></> : <span>{t.text}</span>}
        </div>
      ))}
    </div>
  );
}
