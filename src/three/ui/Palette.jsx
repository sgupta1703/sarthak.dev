import { useEffect, useMemo, useRef, useState } from 'react';
import { DESK_OBJECTS } from '../../content/desk.js';
import { describe } from '../labels';
import { actions } from '../systems/actions';
import { desk, useDesk } from '../store';

/* ⌘K / Ctrl+K: everything on the desk, for visitors who'd rather not type
   commands. Arrow keys move, Enter runs, Esc closes. */
export default function Palette() {
  const open = useDesk((s) => s.paletteOpen);
  const sound = useDesk((s) => s.sound);
  const lights = useDesk((s) => s.lights);
  const lamp = useDesk((s) => s.lamp);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const returnFocus = useRef(null);

  const close = () => useDesk.setState({ paletteOpen: false });

  const items = useMemo(() => {
    const run = (cmd) => () => { desk.activate ? desk.activate('monitor') : desk.focus('monitor'); setTimeout(() => desk.terminal?.run(cmd), 450); };
    return [
      ...DESK_OBJECTS.map((o) => {
        const d = describe(o.id);
        return { group: 'Go to', label: d.name, hint: d.about, action: () => actions.focus(o.id) };
      }),
      ...[['help', 'All terminal commands'], ['projects', 'Everything I’ve built'], ['experience', 'Where I’ve worked'], ['research', 'Labs'], ['resume', 'Open the PDF'], ['contact', 'Email and links'], ['achievements', 'What you’ve found']]
        .map(([cmd, hint]) => ({ group: 'Terminal', label: cmd, hint, action: run(cmd), mono: true })),
      { group: 'Desk', label: sound ? 'Turn sound off' : 'Turn sound on', hint: 'or click the headphones', action: () => actions.setSound(!sound) },
      { group: 'Desk', label: lamp ? 'Switch the lamp off' : 'Switch the lamp on', hint: 'or click the lamp', action: () => useDesk.setState({ lamp: !lamp }) },
      { group: 'Desk', label: lights ? 'Lights off' : 'Lights on', hint: '`lights off` in the terminal', action: () => actions.setLights(!lights) },
      { group: 'Desk', label: 'Tidy up', hint: 'Put everything back', action: () => actions.tidy() },
      { group: 'Leave', label: 'Back to the site', hint: 'Esc in the overview', action: () => actions.exit() },
    ];
  }, [sound, lights, lamp]);

  const filtered = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    return items.filter((it) => terms.every((t) => `${it.group} ${it.label} ${it.hint}`.toLowerCase().includes(t)));
  }, [items, query]);

  useEffect(() => {
    const onKey = (e) => {
      if (!((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k')) return;
      if (useDesk.getState().phase !== 'ready') return;
      e.preventDefault();
      e.stopPropagation();
      useDesk.setState((s) => ({ paletteOpen: !s.paletteOpen }));
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement;
      setQuery('');
      setCursor(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (returnFocus.current?.isConnected) {
      returnFocus.current.focus({ preventScroll: true });
      returnFocus.current = null;
    }
  }, [open]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${cursor}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  if (!open) return null;
  const choose = (it) => { close(); requestAnimationFrame(() => it.action()); };
  let lastGroup = null;
  return (
    <div className="desk-palette-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="desk-palette" role="dialog" aria-modal="true" aria-label="Desk commands"
        onKeyDown={(e) => {
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
          else if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(filtered.length - 1, c + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
          else if (e.key === 'Enter' && filtered[cursor]) { e.preventDefault(); choose(filtered[cursor]); }
        }}>
        <div className="desk-palette-field">
          <span aria-hidden="true">›</span>
          <input ref={inputRef} value={query} onChange={(e) => { setQuery(e.target.value); setCursor(0); }} placeholder="Go somewhere, run a command…"
            role="combobox" aria-expanded="true" aria-controls="desk-palette-list" aria-activedescendant={filtered[cursor] ? `desk-opt-${cursor}` : undefined} />
          <kbd>esc</kbd>
        </div>
        <ul id="desk-palette-list" ref={listRef} role="listbox" className="desk-palette-list">
          {filtered.length === 0 && <li className="desk-palette-empty">Nothing matches “{query}”.</li>}
          {filtered.map((it, i) => {
            const header = it.group !== lastGroup ? it.group : null;
            lastGroup = it.group;
            return (
              <li key={`${it.group}-${it.label}`} role="presentation">
                {header && <div className="desk-palette-group">{header}</div>}
                <div id={`desk-opt-${i}`} role="option" aria-selected={i === cursor} data-index={i}
                  className={`desk-palette-item ${i === cursor ? 'is-on' : ''}`} onMouseMove={() => setCursor(i)} onClick={() => choose(it)}>
                  <span className={it.mono ? 'is-mono' : ''}>{it.label}</span>
                  {it.hint && <small>{it.hint}</small>}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
