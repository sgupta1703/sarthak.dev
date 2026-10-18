import { DESK_OBJECTS, objectForContent } from '../../content/desk.js';
import { PROJECTS } from '../../content/portfolio.js';
import { itemTarget } from './actions';
import { desk, useDesk } from '../store';
import { PINNED } from '../scene/screens/cards';

/* What happens when you pick an object: the camera flies there, and once it
   lands the object does its thing (the phone plays its demo, the sub lifts
   off the shelf, a card leaves the corkboard) and a detail panel opens. */

let pending = null;

const openPanel = (panel) => useDesk.setState({ panel });

const behaviors = {
  terminal(o, opts) {
    if (opts.panel) return openPanel(opts.panel);
    if (window.matchMedia('(hover: hover)').matches) desk.terminal?.focus();
  },
  keyboard() { openPanel({ kind: 'skills', id: 'skills' }); },
  experience(o, opts) {
    const panel = { kind: 'experience', id: o.opens.id };
    if (o.id === 'phone') {
      useDesk.setState({ phoneAwake: true });
      const demo = desk.phoneDemo?.play();
      if (demo && !opts.skipDemo) demo.then((finished) => { if (finished && useDesk.getState().focus === 'phone') openPanel(panel); });
      else openPanel(panel);
      return;
    }
    if (o.id === 'shelf') useDesk.setState({ inspect: true });
    openPanel(panel);
  },
  projects(o, opts) {
    const id = opts.card;
    if (id && PROJECTS.some((p) => p.id === id)) {
      // Projects past the eighth aren't on the board: just the details.
      if (PINNED.some((p) => p.id === id)) useDesk.setState({ card: id });
      openPanel({ kind: 'project', id });
    } else {
      desk.hint?.('Click a card to take it off the board.');
    }
  },
  education(o, opts) {
    if (opts.book !== undefined) useDesk.setState({ book: opts.book });
    openPanel({ kind: 'education', id: 'education', book: opts.book });
  },
  awards() { openPanel({ kind: 'awards', id: 'awards' }); },
  resume() { openPanel({ kind: 'resume', id: 'resume' }); },
  contact() { openPanel({ kind: 'contact', id: 'contact' }); },
  window() { desk.hint?.(useDesk.getState().sound ? 'Rain, and the city at 2am.' : 'Turn the sound on (the headphones) to hear the rain.'); },
  clock() { desk.hint?.(`${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} where you are.`); },
};

export function closeDetail() {
  const s = useDesk.getState();
  if (s.phoneAwake) desk.phoneDemo?.stop();
  useDesk.setState({ panel: null, card: null, book: null, inspect: false, phoneAwake: false });
}

export function installInteraction() {
  const onArrive = (e) => {
    if (!pending || pending.id !== e.detail) return;
    const run = pending.run;
    pending = null;
    run();
  };
  window.addEventListener('desk:arrive', onArrive);

  desk.activate = (id, opts = {}) => {
    const o = DESK_OBJECTS.find((x) => x.id === id);
    if (!o) return;
    const s = useDesk.getState();
    if (s.phase !== 'ready') return;
    const kind = o.opens.kind;
    // Toggles act in place.
    if (kind === 'sound') { desk.sfx?.click(); s.setSound(!s.sound); desk.hint?.(!s.sound ? 'Sound on.' : 'Sound off.'); return; }
    if (kind === 'lamp') { useDesk.setState({ lamp: !s.lamp }); desk.sfx?.lamp(!s.lamp); return; }
    closeDetail();
    const run = () => behaviors[kind]?.(o, opts);
    if (s.focus === id && !s.transit) run();
    else {
      pending = { id, run };
      desk.focus(id);
    }
  };

  desk.openItem = (slug, target = itemTarget(slug)) => {
    if (!target) return;
    if (target.panel.kind === 'project') return desk.activate('corkboard', { card: slug });
    if (target.panel.kind === 'experience') return desk.activate(objectForContent('experience', slug));
    return desk.activate(target.object, { panel: target.panel });
  };

  desk.closeDetail = closeDetail;
  desk.cancelPending = () => { pending = null; };

  return () => window.removeEventListener('desk:arrive', onArrive);
}
