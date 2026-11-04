import { useEffect, useRef, useState } from 'react';
import { desk, useDesk } from '../store';
import { actions } from '../systems/actions';

const QUALITY_MODES = [['auto', 'Auto'], ['high', 'High'], ['mid', 'Medium'], ['low', 'Low']];
const TIER_NAMES = { high: 'High', mid: 'Medium', low: 'Low' };
const TIER_INFO = {
  high: 'Full resolution, soft lamp shadows, depth of field and film grain.',
  mid: 'Standard resolution, lighter shadows, glow only.',
  low: 'Reduced resolution, no shadows or effects. Smoothest on older devices.',
};

function DisplaySettings() {
  const [open, setOpen] = useState(false);
  const mode = useDesk((s) => s.qualityMode);
  const quality = useDesk((s) => s.quality);
  const renderDpr = useDesk((s) => s.renderDpr);
  const setQualityMode = useDesk((s) => s.setQualityMode);
  const switching = useDesk((s) => s.switching);
  const tierName = TIER_NAMES[quality] || quality;
  const root = useRef(null);
  const toggle = useRef(null);

  // High and Medium share shaders and swap in a frame; only a wait the eye
  // notices (to or from Low, the first time) gets a message.
  const [slow, setSlow] = useState(null);
  useEffect(() => {
    if (!switching) return undefined;
    const timer = setTimeout(() => setSlow(switching), 250);
    return () => { clearTimeout(timer); setSlow(null); };
  }, [switching]);

  useEffect(() => {
    if (!open) return undefined;
    const frame = requestAnimationFrame(() => root.current?.querySelector('input:checked')?.focus());
    const onPointer = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    // Labels can briefly blur their radio before forwarding a click. Close on
    // actual focus outside the popover, not that intermediate blur.
    const onFocus = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      toggle.current?.focus({ preventScroll: true });
    };
    window.addEventListener('pointerdown', onPointer);
    document.addEventListener('focusin', onFocus);
    window.addEventListener('keydown', onKey, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('focusin', onFocus);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  return (
    <div ref={root} className="desk-settings">
      <button ref={toggle} type="button" className="desk-btn desk-settings-toggle" aria-label={`Display settings, render quality ${mode === 'auto' ? `auto, ${tierName}` : tierName}`}
        aria-expanded={open} aria-controls="desk-display-settings" onClick={() => setOpen(!open)}
        title={`Render quality: ${mode === 'auto' ? `Auto (${tierName})` : tierName}`}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true">
          <path d="M2 4h12M2 12h12M5 2v4M11 10v4" />
        </svg>
        <span className="desk-settings-label">{mode === 'auto' ? `Auto · ${tierName}` : tierName}</span>
      </button>
      {open && (
        <div id="desk-display-settings" className="desk-settings-popover">
          <fieldset aria-describedby="desk-quality-hint">
            <legend>Render quality</legend>
            <div className="desk-quality-options">
              {QUALITY_MODES.map(([value, label]) => (
                <label key={value}>
                  <input type="radio" name="desk-quality" value={value} checked={mode === value} onChange={() => setQualityMode(value)} />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {/* Says what changed, so every choice has visible feedback. */}
          <p id="desk-quality-hint" aria-live="polite">
            {slow ? `Switching to ${TIER_NAMES[slow]}: preparing its shaders. The first switch to or from Low takes a few seconds.` : <>
              {mode === 'auto' ? `Auto picked ${tierName} for this device and steps down if frames drop. ` : ''}
              {TIER_INFO[quality]} Rendering at {renderDpr ?? 1}×.
            </>}
          </p>
        </div>
      )}
    </div>
  );
}

/* Thumb-sized controls over the canvas: leave the desk, step back to the
   overview. Esc steps back too. */
export default function Hud() {
  const phase = useDesk((s) => s.phase);
  const focus = useDesk((s) => s.focus);
  const sound = useDesk((s) => s.sound);
  const setSound = useDesk((s) => s.setSound);
  const ready = phase === 'ready';
  const canExit = ['boot', 'entering', 'ready'].includes(phase);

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
    <div className={`desk-hud ${canExit ? 'is-on' : ''}`} aria-hidden={!canExit}>
      <button type="button" className="desk-btn desk-exit" aria-label="Back to site" onClick={() => desk.bridge?.requestExit()} disabled={!canExit}>
        <span aria-hidden="true">←</span> Back<span className="desk-exit-more"> to site</span>
      </button>
      {ready && <div className="desk-hud-tools">
      <button type="button" className="desk-btn desk-reset" aria-label="Reset the desk"
        title="Put everything back: toys, paper, lamp, mouse, lights, monitor and camera" onClick={() => actions.reset()}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 8a5 5 0 1 0 1.6-3.7" /><path d="M3 2.5v3h3" />
        </svg>
        <span className="desk-reset-label">Reset</span>
      </button>
      <DisplaySettings />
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
      </div>}
      {ready && (
        <button type="button" className="desk-btn desk-back" data-desk-overview
          title={focus === 'overview' ? 'Recenter the desk overview' : 'Return to the desk overview'}
          onClick={() => desk.back()}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" aria-hidden="true">
            <rect x="2" y="2" width="4.5" height="4.5" rx="0.8" /><rect x="9.5" y="2" width="4.5" height="4.5" rx="0.8" />
            <rect x="2" y="9.5" width="4.5" height="4.5" rx="0.8" /><rect x="9.5" y="9.5" width="4.5" height="4.5" rx="0.8" />
          </svg>
          Overview {focus !== 'overview' && <kbd>esc</kbd>}
        </button>
      )}
    </div>
  );
}
