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
    busy: () => !!desk.terminal?.shell.busy,
    set: (patch) => useDesk.setState(patch),
    // Per-frame totals across every pass (shadows, scene, effects), from FrameStats.
    stats: () => desk.frameStats,
  };
  window.__desk = api;
  return () => { if (window.__desk === api) delete window.__desk; };
}
