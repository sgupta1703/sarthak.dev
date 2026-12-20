import { Component, Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { deskUrl, detectTier, loadExperience, loadSnapshot, pageUrl, prefetch3D, readDeskUrl, supportsWebGL2 } from './launch';
import { toast } from '../site/actions';
import './view3d.css';

const Experience = lazy(loadExperience);
// After leaving, the desk stays parked this long so a quick return is
// instant; then it's unmounted and its GPU memory released.
const DISPOSE_AFTER = 45000;
const LOAD_TIMEOUT = 25000;
const prefersReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The page can still scroll unseen under the desk (wheel, arrow keys), so it's
// put back before anyone sees it again.
let heldScroll = null;
function restoreScroll() {
  if (heldScroll !== null && window.scrollY !== heldScroll) window.scrollTo({ top: heldScroll, behavior: 'instant' });
}

function uncoverPage() {
  restoreScroll();
  heldScroll = null;
  document.getElementById('root')?.removeAttribute('inert');
  document.documentElement.classList.remove('is-3d');
}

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
  const attempt = useRef(0);
  const cancelLoad = useRef(null);

  const restoreFocus = useCallback(() => {
    const target = opener.current?.isConnected ? opener.current : document.querySelector('[data-view3d]');
    target?.focus?.({ preventScroll: true });
  }, []);

  const start = useCallback(async ({ focus = null, direct = false, fromHistory = false } = {}) => {
    if (busy.current || isOpen.current || !supportsWebGL2()) return;
    const id = ++attempt.current;
    busy.current = true;
    clearTimeout(disposeTimer.current);
    opener.current = document.activeElement;
    const reduced = prefersReduced();
    const morph = !direct && !reduced;
    setBoot(morph ? 'pill' : 'screen');
    // Deep links and clicks that came without a hover start everything here,
    // and the GPU check always starts here.
    prefetch3D();
    detectTier();
    let timer;
    try {
      const [, shot] = await Promise.race([
        Promise.all([
          loadExperience(),
          morph ? loadSnapshot().then((m) => m.snapshot()) : null,
        ]),
        new Promise((_, reject) => {
          cancelLoad.current = () => reject(new Error('Desk loading cancelled.'));
          timer = setTimeout(() => reject(new Error('Desk loading timed out.')), LOAD_TIMEOUT);
        }),
      ]);
      if (attempt.current !== id) return;
      if (!fromHistory) {
        window.history.pushState({ desk: true }, '', deskUrl(focus));
      }
      pushed.current = window.history.state?.desk === true;
      isOpen.current = true;
      setSession({ id, entry: morph && shot ? 'morph' : direct ? 'direct' : 'fade', snapshot: shot, focus });
      setOpen(true);
    } catch {
      if (attempt.current !== id) return;
      setBoot(null);
      if (fromHistory) window.history.replaceState(null, '', pageUrl());
      toast('Couldn’t load the 3D desk. Check your connection and try again.');
    } finally {
      clearTimeout(timer);
      if (attempt.current === id) {
        busy.current = false;
        cancelLoad.current = null;
      }
    }
  }, []);

  const close = useCallback(() => {
    ++attempt.current;
    cancelLoad.current?.();
    cancelLoad.current = null;
    busy.current = false;
    const wasOpen = isOpen.current;
    isOpen.current = false;
    setBoot(null);
    setOpen(false);
    if (!wasOpen) {
      uncoverPage();
      restoreFocus();
    }
  }, [restoreFocus]);

  const requestExit = useCallback(() => {
    const goBack = pushed.current;
    pushed.current = false;
    close();
    if (goBack) window.history.back();
    else if (readDeskUrl()) window.history.replaceState(null, '', pageUrl());
  }, [close]);

  const failed = useCallback(() => {
    close();
    uncoverPage();
    pushed.current = false;
    setSession(null);
    if (readDeskUrl()) window.history.replaceState(null, '', pageUrl());
    restoreFocus();
    toast('The 3D desk hit a problem, so you’re back on the page.');
  }, [close, restoreFocus]);

  useEffect(() => {
    const onOpen = (event) => start({ focus: event.detail?.focus || null });
    const onPop = () => {
      const want = readDeskUrl();
      if (want && !isOpen.current && !busy.current) start({ focus: want.focus, fromHistory: true });
      else if (!want && (isOpen.current || busy.current)) { pushed.current = false; close(); }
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
      ++attempt.current;
      cancelLoad.current?.();
      cancelLoad.current = null;
      busy.current = false;
      uncoverPage();
    };
  }, [start, close]);

  const bridge = useMemo(() => ({
    cover() {
      heldScroll = window.scrollY;
      document.documentElement.classList.add('is-3d');
      document.getElementById('root')?.setAttribute('inert', '');
      setBoot(null);
    },
    uncover: uncoverPage,
    snapshot: () => loadSnapshot().then((m) => { restoreScroll(); return m.snapshot(); }),
    setFocus(id) {
      if (isOpen.current) window.history.replaceState(window.history.state, '', deskUrl(id));
    },
    // The desk's exit button: step back through history when we added the
    // entry, so the browser's back button and ours stay in sync.
    requestExit,
    failed,
    exited() {
      if (isOpen.current || busy.current) return;
      clearTimeout(disposeTimer.current);
      disposeTimer.current = setTimeout(() => window.dispatchEvent(new Event('desk:dispose')), DISPOSE_AFTER);
      restoreFocus();
    },
  }), [requestExit, failed, restoreFocus]);

  return createPortal(
    <>
      {session && (
        <Boundary onError={failed}>
          <Suspense fallback={null}>
            <Experience open={open} session={session} bridge={bridge} />
          </Suspense>
        </Boundary>
      )}
      {boot === 'pill' && (
        <div className="desk-boot-pill" data-desk-skip="">
          <span className="desk-boot-spinner" aria-hidden="true" />
          <span role="status">Booting the desk…</span>
          <button type="button" className="desk-boot-exit" onClick={requestExit}>Back to site</button>
        </div>
      )}
      {boot === 'screen' && (
        <div className="desk-boot-screen" role="status" data-desk-skip="">
          <button type="button" className="desk-boot-exit" onClick={requestExit}>← Back to site</button>
          <p>SG-BIOS v2.0 · Gainesville, FL</p>
          <p>Checking memory… OK</p>
          <p>Loading the desk<span className="desk-boot-dots" aria-hidden="true" /></p>
        </div>
      )}
    </>,
    document.body,
  );
}
