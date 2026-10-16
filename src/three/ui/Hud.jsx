import { useEffect } from 'react';
import { desk, useDesk } from '../store';

/* Thumb-sized controls over the canvas: leave the desk, step back to the
   overview. Esc steps back too. */
export default function Hud() {
  const phase = useDesk((s) => s.phase);
  const focus = useDesk((s) => s.focus);
  const sound = useDesk((s) => s.sound);
  const setSound = useDesk((s) => s.setSound);
  const ready = phase === 'ready';

  useEffect(() => {
    if (!ready) return undefined;
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const s = useDesk.getState();
      if (s.paletteOpen) return;
      if (s.panel || s.card || s.inspect || s.book) { e.preventDefault(); desk.closeDetail?.(); return; }
      if (s.focus !== 'overview') { e.preventDefault(); desk.back(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready]);

  return (
    <div className={`desk-hud ${ready ? 'is-on' : ''}`} aria-hidden={!ready}>
      <button type="button" className="desk-btn desk-exit" onClick={() => desk.bridge?.requestExit()} disabled={!ready}>
        <span aria-hidden="true">←</span> Back to site
      </button>
      <button
        type="button"
        className="desk-btn desk-sound"
        aria-pressed={sound}
        aria-label="Sound"
        onClick={() => { desk.sfx?.click(); setSound(!sound); }}
        disabled={!ready}
      >
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2.5 6h2.2L8 3.2v9.6L4.7 10H2.5z" />
          {sound ? <path d="M10.6 5.6a3.4 3.4 0 0 1 0 4.8M12.5 3.8a6 6 0 0 1 0 8.4" /> : <path d="M10.5 6l3.5 4M14 6l-3.5 4" />}
        </svg>
        <span className="desk-sound-label">{sound ? 'Sound on' : 'Sound off'}</span>
      </button>
      {focus !== 'overview' && (
        <button type="button" className="desk-btn desk-back" onClick={() => desk.back()} disabled={!ready}>
          <span aria-hidden="true">⤺</span> Overview <kbd>esc</kbd>
        </button>
      )}
    </div>
  );
}
