import { Vector3 } from 'three';
import { desk, useDesk } from './store';
import { hotspots } from './systems/hotspotRegistry';
import { SPOTS } from './config';
import { soundLevel } from './systems/sound';

/* window.__desk: a small handle for the screenshot harness and for poking at
   the scene from the console. Read-only state plus the public actions. */
export function installDebug() {
  const api = {
    get ready() { return useDesk.getState().phase === 'ready'; },
    get holding() { return desk.holding; },
    get state() { return useDesk.getState(); },
    focus: (id, opts) => desk.focus(id, opts),
    activate: (id, opts) => desk.activate?.(id, opts),
    hover: (id) => useDesk.setState({ hovered: id }),
    tear: () => desk.toys?.tear(),
    // Where a toy is on screen, for driving real pointer drags in tests.
    toyScreen: (id) => {
      const toy = desk.toys?.list.find((t) => t.id === id);
      if (!toy || !desk.camera) return null;
      const v = toy.object.getWorldPosition(new Vector3()).project(desk.camera);
      const r = desk.root.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    },
    // Where a toy's mesh is in the room (what you see, not its physics body).
    toyPos: (id) => desk.toys?.list.find((t) => t.id === id)?.object.getWorldPosition(new Vector3()).toArray().map((n) => +n.toFixed(3)) ?? null,
    // Where a hotspot's middle is on screen, for tapping it in tests.
    screenOf: (id) => {
      const h = hotspots.get(id);
      if (!h?.center || !desk.camera) return null;
      const v = h.center.clone().project(desk.camera);
      const r = desk.root.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    },
    anchors: () => Object.fromEntries([...hotspots.values()].map((h) => [h.id, h.anchor && h.anchor.toArray().map((n) => +n.toFixed(2))])),
    idle: () => {
      const s = useDesk.getState();
      return s.phase === 'ready' && !s.transit && !desk.holding;
    },
    exit: () => desk.bridge?.requestExit(),
    run: (command) => desk.terminal?.run(command),
    busy: () => !!desk.terminal?.shell.busy,
    lines: () => (desk.terminal?.shell.lines || []).map((l) => (Array.isArray(l) ? l.map((seg) => seg.t).join('') : String(l))),
    set: (patch) => useDesk.setState(patch),
    // Per-frame totals across every pass (shadows, scene, effects), from FrameStats.
    stats: () => desk.frameStats,
    cameraPos: () => desk.camera?.position.toArray(),
    mouseOffset: () => desk.mouse?.offset(),
    mouseScreen: () => {
      const m = desk.mouse?.offset();
      if (!m || !desk.camera) return null;
      const v = new Vector3(SPOTS.mouse[0] + m.x, SPOTS.mouse[1] + 0.02, SPOTS.mouse[2] + m.z).project(desk.camera);
      const r = desk.root.getBoundingClientRect();
      return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
    },
    // Put the camera anywhere (arrays), e.g. straight down for a layout check.
    place: (p) => desk.place?.({ position: new Vector3(...p.position), target: new Vector3(...p.target), fov: p.fov || 40 }),
    scene: () => desk.scene,
    sound: () => soundLevel(),
    sfx: (name, ...args) => desk.sfx?.[name]?.(...args),
  };
  window.__desk = api;
  return () => { if (window.__desk === api) delete window.__desk; };
}
