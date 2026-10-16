import { useEffect, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import { Shell } from '../terminal/shell';
import { createCommands } from '../terminal/commands';
import { boot } from '../terminal/boot';
import { actions } from './actions';
import { installEggs } from '../terminal/eggs';
import { checkNightOwl } from './achievements';
import { desk, useDesk } from '../store';

/* Owns the shell: ticks it every frame (cursor, typewriter, redraws) and
   exposes desk.terminal for the morph, the input layer and the palette. */
export default function TerminalSystem() {
  const portrait = useDesk((s) => s.portrait);
  const shell = useMemo(() => new Shell({ surface: null, onAnnounce: (text) => desk.announce?.(text) }), []);
  const commands = useMemo(() => {
    const c = createCommands(shell, actions);
    installEggs(c, shell, actions);
    return c;
  }, [shell]);

  useEffect(() => {
    let booted = false;
    desk.terminal = {
      shell,
      commands,
      boot(opts = {}) {
        if (booted) {
          shell.print([[{ t: `— back at ${new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} —`, c: 'dim' }]]);
          shell.hideInput = false;
          return Promise.resolve();
        }
        booted = true;
        return boot(shell, opts).then(() => checkNightOwl(shell));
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
    if (!shell.surface && desk.surface) {
      shell.surface = desk.surface;
      shell.surface.setScale(useDesk.getState().portrait ? 1.85 : 1);
    }
    shell.tick(performance.now());
  });

  return null;
}
