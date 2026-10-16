import { useEffect } from 'react';
import { desk, useDesk } from '../store';

/* Thumb-sized controls over the canvas: leave the desk, step back to the
   overview. Esc steps back too. */
export default function Hud() {
  const phase = useDesk((s) => s.phase);
  const focus = useDesk((s) => s.focus);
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
      {focus !== 'overview' && (
        <button type="button" className="desk-btn desk-back" onClick={() => desk.back()} disabled={!ready}>
          <span aria-hidden="true">⤺</span> Overview <kbd>esc</kbd>
        </button>
      )}
    </div>
  );
}
