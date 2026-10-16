import { desk, useDesk } from './store';

/* window.__desk: a small handle for the screenshot harness and for poking at
   the scene from the console. Read-only state plus the public actions. */
export function installDebug() {
  const api = {
    get ready() { return useDesk.getState().phase === 'ready'; },
    get state() { return useDesk.getState(); },
    focus: (id, opts) => desk.focus(id, opts),
    idle: () => {
      const s = useDesk.getState();
      return s.phase === 'ready' && !s.transit;
    },
    exit: () => desk.bridge?.requestExit(),
    run: (command) => desk.terminal?.run(command),
    stats: () => {
      const info = desk.gl?.info;
      return info && { calls: info.render.calls, triangles: info.render.triangles, geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length };
    },
  };
  window.__desk = api;
  return () => { if (window.__desk === api) delete window.__desk; };
}
