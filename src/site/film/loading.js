/* Runs the loading screen (its markup is loading-html.js, in the page before any
   script). A letter fills for every twelfth of the film's start that has arrived,
   never faster than you can follow. When there's enough to begin with, it says
   so, and fades to the first picture. */
import { hold } from '../glide.js';

const EACH = 55; // ms between letters, at the least
const POUR = 620; // how long one takes (the transition in loading-html.js)
const SOON = 3000; // by now the opening alone will do
const LATE = 8000; // and by now, whatever there is

/* The screen, if it's up: only on a visit that starts on this page. */
export default function curtain() {
  const el = document.getElementById('loading');
  if (!el || getComputedStyle(el).display === 'none') { el?.remove(); return null; }
  const root = document.getElementById('root');
  const letters = [...el.querySelectorAll('i')];
  let full = 0; // letters
  let last = 0;
  let open = false;
  document.documentElement.classList.add('is-loading');
  root.inert = true;
  hold(true);
  function finish() {
    if (open) return;
    open = true;
    const { classList } = document.documentElement;
    classList.remove('is-loading');
    classList.add('is-arriving');
    setTimeout(() => classList.remove('is-arriving'), 2000);
    root.inert = false;
    hold(false);
  }
  return {
    get open() { return open; },
    /* Once a screen frame. `done` (0..1) is how much has arrived, `first`
       whether the opening could start, `all` whether everything it wants to
       have by then is here. Returns true once, when it's time. */
    tick(now, { done, first, all }) {
      if (open) return false;
      const enough = all || (first && now > SOON) || now > LATE;
      const due = enough ? letters.length : Math.min(letters.length - 1, Math.floor(done * letters.length) + 1);
      if (full < due && now - last >= EACH) { letters[full].classList.add('in'); full += 1; last = now; }
      if (full < letters.length || now - last < POUR) return false;
      if (!el.classList.contains('is-full')) { el.classList.add('is-full'); last = now - POUR + 260; return false; }
      finish();
      el.classList.add('is-open');
      setTimeout(() => el.remove(), 900);
      return true;
    },
    /* Leaving before it's done. */
    drop() { finish(); el.remove(); },
  };
}
