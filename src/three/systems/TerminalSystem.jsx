import { useEffect, useMemo, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Shell } from '../terminal/shell';
import { createCommands } from '../terminal/commands';
import { boot } from '../terminal/boot';
import { actions } from './actions';
import { installEggs } from '../terminal/eggs';
import { checkNightOwl } from './achievements';
import { desk, useDesk } from '../store';
import { endSession } from '../terminal/sync';

/* Owns the shell: ticks it every frame (cursor, typewriter, redraws) and
   exposes desk.terminal for the morph, the input layer and the palette. */
export default function TerminalSystem() {
  const portrait = useDesk((s) => s.portrait);
  // State, not a memo: a hot update in development re-runs memos, and a new
  // shell would leave the monitor on an empty screen with no prompt.
  const [shell] = useState(() => new Shell({ surface: null, onAnnounce: (text) => desk.announce?.(text) }));
  const commands = useMemo(() => {
    const c = createCommands(shell, actions);
    installEggs(c, shell, actions);
    return c;
  }, [shell]);

  useEffect(() => {
    desk.terminal = {
      shell,
      commands,
      boot(opts = {}) {
        if (shell.booted) {
          shell.print([[{ t: `— back at ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} —`, c: 'dim' }]]);
          shell.hideInput = false;
          return Promise.resolve();
        }
        shell.booted = true;
        return boot(shell, opts).then(() => checkNightOwl(shell));
      },
      // Start over at the banner: whatever is running stops (an answer, vim,
      // typed-out text). The command history stays.
      reset() {
        endSession({ quiet: true });
        shell.cancelLater();
        shell.streaming = null;
        shell.queue.forEach((q) => q.resolve());
        shell.queue = [];
        shell.mode = null;
        shell.overlay = null;
        shell.scroll = 0;
        shell.setInput('');
        if (desk.termInput) desk.termInput.value = '';
        shell.booted = true;
        return boot(shell, { instant: true });
      },
      submit() {
        const line = shell.submit();
        if (line.trim()) desk.sfx?.blip();
        return commands.run(line);
      },
      run(line) {
        shell.print([...shell.prompt(), { t: line, c: 'white' }]);
        if (line.trim()) shell.history.push(line);
        return commands.run(line);
      },
      focus() { desk.termInput?.focus({ preventScroll: true }); },
      blur() { desk.termInput?.blur(); },
    };
    // Mounted while the desk is already open: nothing else will boot it.
    const { phase } = useDesk.getState();
    if (!shell.booted && (phase === 'ready' || phase === 'entering')) desk.terminal.boot({ instant: true });
    return () => { if (desk.terminal?.shell === shell) desk.terminal = null; };
  }, [shell, commands]);

  // Bigger type when the panel is seen on a phone in portrait.
  useEffect(() => {
    const surface = desk.surface;
    if (!surface) return;
    surface.setScale(portrait ? 1.85 : 1);
    shell.dirty = true;
  }, [portrait, shell]);

  useFrame(() => {
    // Follow the monitor's canvas if it's ever rebuilt (a remount, a hot
    // reload): drawing into a stale one leaves the screen blank.
    if (desk.surface && shell.surface !== desk.surface) {
      shell.surface = desk.surface;
      shell.surface.setScale(useDesk.getState().portrait ? 1.85 : 1);
      shell.dirty = true;
    }
    shell.tick(performance.now());
  });

  return null;
}
