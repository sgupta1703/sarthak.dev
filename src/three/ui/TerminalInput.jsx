import { useEffect, useRef } from 'react';
import { desk, useDesk } from '../store';

const commonPrefix = (list) => list.reduce((a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; return a.slice(0, i); });

/* A real (hidden) textarea receives what the visitor types, so native
   mobile keyboards, IME composition and paste all work; the shell draws it
   on the monitor. Output is mirrored to a polite live region. */
export default function TerminalInput() {
  const input = useRef(null);
  const log = useRef(null);
  const ready = useDesk((s) => s.phase === 'ready');

  useEffect(() => {
    desk.termInput = input.current;
    desk.announce = (text) => {
      const el = log.current;
      if (!el || !text.trim()) return;
      const p = document.createElement('p');
      p.textContent = text;
      el.appendChild(p);
      while (el.childNodes.length > 24) el.removeChild(el.firstChild);
    };
    // The notes wipe their lines from the live region when they lock.
    desk.announceClear = () => log.current?.replaceChildren();
    return () => { desk.announce = null; desk.announceClear = null; desk.termInput = null; };
  }, []);

  // Start typing anywhere on the desk and the terminal takes it.
  useEffect(() => {
    const onKey = (e) => {
      const s = useDesk.getState();
      if (s.phase !== 'ready' || s.paletteOpen || s.panel || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.length !== 1 || e.key === ' ' && s.focus !== 'monitor') return;
      const el = document.activeElement;
      if (el === input.current || el?.isContentEditable) return;
      // A focused HUD button (Overview, Sound, Display) doesn't take text, so
      // letters still reach the terminal; only real text fields and the open
      // Display menu keep them. Space stays with a focused button or radio.
      if (el?.closest('textarea, select, .desk-settings-popover')) return;
      if (el?.tagName === 'INPUT' && !/^(radio|checkbox|button|submit|reset)$/.test(el.type)) return;
      if (e.key === ' ' && el?.closest('button, a, input, [role="button"]')) return;
      if (s.focus !== 'monitor') desk.activate ? desk.activate('monitor') : desk.focus('monitor');
      input.current?.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const sync = () => {
    const t = desk.terminal;
    const el = input.current;
    if (!t || !el) return;
    // Mobile keyboards may slip a newline in for Enter.
    if (el.value.includes('\n')) {
      el.value = el.value.replace(/\n/g, '');
      t.shell.setInput(el.value);
      t.submit();
      el.value = '';
      t.shell.setInput('');
      return;
    }
    // Virtual keyboards don't report physical keys; press the key for what was typed.
    const before = t.shell.input;
    if (el.value.length === before.length + 1 && el.value.startsWith(before)) desk.keyboard?.tapChar(el.value.slice(-1));
    t.shell.setInput(el.value, el.selectionStart ?? el.value.length);
    t.shell.mode?.input?.(el.value);
  };

  const set = (value) => {
    input.current.value = value;
    input.current.setSelectionRange(value.length, value.length);
    desk.terminal.shell.setInput(value);
  };

  const onKeyDown = (e) => {
    // Tab completes commands; Shift+Tab always returns to a visible control.
    if (e.key === 'Tab' && e.shiftKey) {
      e.preventDefault();
      desk.root?.querySelector('[data-desk-overview]')?.focus({ preventScroll: true });
      return;
    }
    const t = desk.terminal;
    if (!t) return;
    desk.sfx?.key(e.code);
    const { shell, commands } = t;
    if (shell.mode && (e.key === 'Enter' || e.key === 'Escape')) {
      // Inside vim: Enter runs the command line, Esc does what Esc does in vim.
      e.preventDefault();
      if (e.key === 'Escape') shell.mode.escape?.();
      else { shell.mode.submit?.(input.current.value); set(''); }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (shell.busy) return;
      sync();
      t.submit();
      set('');
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const options = commands.complete(input.current.value);
      if (options.length === 1) set(options[0]);
      else if (options.length > 1) {
        const prefix = commonPrefix(options);
        if (prefix.length > input.current.value.length) set(prefix);
        else shell.print([options.map((o) => ({ t: `${o.trim().split(' ').pop()}   `, c: 'accent' }))]);
      }
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      set(shell.historyStep(e.key === 'ArrowUp' ? -1 : 1));
    } else if (e.ctrlKey && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      shell.clear();
    } else if (e.ctrlKey && e.key.toLowerCase() === 'c' && input.current.selectionStart === input.current.selectionEnd) {
      e.preventDefault();
      shell.cancel();
      input.current.value = '';
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      shell.scrollBy(e.key === 'PageUp' ? 8 : -8);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      input.current.blur();
      desk.back();
    }
  };

  return (
    <>
      <textarea
        ref={input}
        className="desk-term-input"
        aria-label="Terminal. Type a command, or a question for JARVIS, then press Enter."
        aria-describedby="desk-terminal-help"
        tabIndex={ready ? 0 : -1}
        autoCapitalize="off"
        autoComplete="off"
        autoCorrect="off"
        spellCheck="false"
        enterKeyHint="send"
        rows={1}
        onInput={sync}
        onSelect={sync}
        onKeyDown={onKeyDown}
        onFocus={() => useDesk.setState({ terminalFocused: true })}
        onBlur={() => { useDesk.setState({ terminalFocused: false }); desk.keyboard?.releaseAll(); }}
      />
      <p id="desk-terminal-help" className="sr-only">Tab completes commands. Shift+Tab returns to the Overview button. Escape returns to the desk overview.</p>
      <div ref={log} className="sr-only" role="log" aria-live="polite" aria-label="Terminal output" />
    </>
  );
}
