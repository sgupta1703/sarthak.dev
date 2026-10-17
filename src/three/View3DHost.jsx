import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { deskUrl, loadExperience, loadSnapshot, pageUrl, readDeskUrl, supportsWebGL2 } from './launch';
import { stage } from '../site/stage';
import { toast } from '../site/actions';
import './view3d.css';

const Experience = lazy(loadExperience);
// After leaving, the desk stays parked this long so a quick return is
// instant; then it's unmounted and its GPU memory released.
const DISPOSE_AFTER = 45000;
const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { this.props.onError(error); }
  render() { return this.state.failed ? null : this.props.children; }
}

/* Owns everything the 2D page needs to know about the desk: opening it from
   the button, the palette, a deep link or the browser's forward button;
   hiding and pausing the page underneath; and handing it back on exit. */
export default function View3DHost() {
  const [session, setSession] = useState(null);
  const [open, setOpen] = useState(false);
  const [boot, setBoot] = useState(null); // null | 'pill' | 'screen'
  const busy = useRef(false);
  const isOpen = useRef(false);
  const pushed = useRef(false);
  const opener = useRef(null);
  const disposeTimer = useRef(0);

  const start = useCallback(async ({ focus = null, direct = false, fromHistory = false } = {}) => {
    if (busy.current || isOpen.current || !supportsWebGL2()) return;
    busy.current = true;
    clearTimeout(disposeTimer.current);
    opener.current = document.activeElement;
    const reduced = prefersReduced();
    const morph = !direct && !reduced;
    setBoot(morph ? 'pill' : 'screen');
    try {
      const [, shot] = await Promise.all([
        loadExperience(),
        morph ? loadSnapshot().then((m) => m.snapshot()) : null,
      ]);
      if (!fromHistory) {
        window.history.pushState({ desk: true }, '', deskUrl(focus));
        pushed.current = true;
      }
      isOpen.current = true;
      setSession({ id: Date.now(), entry: morph && shot ? 'morph' : direct ? 'direct' : 'fade', snapshot: shot, focus });
      setOpen(true);
    } catch {
      setBoot(null);
      if (fromHistory) window.history.replaceState(null, '', pageUrl());
      toast('Couldn’t load the 3D desk. Check your connection and try again.');
    } finally {
      busy.current = false;
    }
  }, []);

  const close = useCallback(() => {
    if (!isOpen.current) return;
    setOpen(false);
  }, []);

  useEffect(() => {
    const onOpen = (event) => start({ focus: event.detail?.focus || null });
    const onPop = () => {
      const want = readDeskUrl();
      if (want && !isOpen.current) start({ focus: want.focus, fromHistory: true });
      else if (!want && isOpen.current) { pushed.current = false; close(); }
    };
    const onDispose = () => { if (!isOpen.current && !busy.current) setSession(null); };
    window.addEventListener('desk:open', onOpen);
    window.addEventListener('popstate', onPop);
    window.addEventListener('desk:dispose', onDispose);
    // Deep links (?view=3d&focus=shelf) skip the morph: there's no page to capture yet.
    const want = readDeskUrl();
    if (want) {
      if (supportsWebGL2()) start({ focus: want.focus, direct: true, fromHistory: true });
      else window.history.replaceState(null, '', pageUrl());
    }
    return () => {
      window.removeEventListener('desk:open', onOpen);
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('desk:dispose', onDispose);
      clearTimeout(disposeTimer.current);
    };
  }, [start, close]);

  const bridge = useMemo(() => ({
    cover() {
      document.documentElement.classList.add('is-3d');
      document.getElementById('root')?.setAttribute('inert', '');
      stage.paused = true;
      window.__lenis?.stop();
      setBoot(null);
    },
    uncover() {
      document.getElementById('root')?.removeAttribute('inert');
      document.documentElement.classList.remove('is-3d');
      stage.paused = false;
      window.__lenis?.start();
    },
    snapshot: () => loadSnapshot().then((m) => m.snapshot()),
    setFocus(id) {
      if (isOpen.current) window.history.replaceState(window.history.state, '', deskUrl(id));
    },
    // The desk's exit button: step back through history when we added the
    // entry, so the browser's back button and ours stay in sync.
    requestExit() {
      if (pushed.current) { pushed.current = false; window.history.back(); }
      else { window.history.replaceState(null, '', pageUrl()); close(); }
    },
    exited() {
      isOpen.current = false;
      clearTimeout(disposeTimer.current);
      disposeTimer.current = setTimeout(() => window.dispatchEvent(new Event('desk:dispose')), DISPOSE_AFTER);
      const target = opener.current?.isConnected ? opener.current : document.querySelector('[data-view3d]');
      target?.focus?.({ preventScroll: true });
    },
  }), [close]);

  const failed = useCallback(() => {
    bridge.uncover();
    isOpen.current = false;
    setOpen(false);
    setSession(null);
    setBoot(null);
    if (readDeskUrl()) window.history.replaceState(null, '', pageUrl());
    toast('The 3D desk hit a problem, so you’re back on the page.');
  }, [bridge]);

  return createPortal(
    <>
      {session && (
        <Boundary onError={failed}>
          <Suspense fallback={null}>
            <Experience open={open} session={session} bridge={bridge} />
          </Suspense>
        </Boundary>
      )}
      {boot === 'pill' && <div className="desk-boot-pill" role="status" data-desk-skip=""><span className="desk-boot-spinner" aria-hidden="true" />Booting the desk…</div>}
      {boot === 'screen' && (
        <div className="desk-boot-screen" role="status" data-desk-skip="">
          <p>SG-BIOS v2.0 · Gainesville, FL</p>
          <p>Checking memory… OK</p>
          <p>Loading the desk<span className="desk-boot-dots" aria-hidden="true" /></p>
        </div>
      )}
    </>,
    document.body,
  );
}
