import { HOME, pretty } from './vfs';
import { plain } from './format';

const MAX_LINES = 500;

export function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...new Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return d[m][n];
}

/* Split a command line into words; quotes group words. */
export function tokenize(line) {
  const out = [];
  const re = /"([^"]*)"|'([^']*)'|(\S+)/g;
  for (const m of line.matchAll(re)) out.push(m[1] ?? m[2] ?? m[3]);
  return out;
}

/* The shell's state: scrollback, the line being typed, history and a
   typewriter queue for streamed answers. It draws through a surface and
   mirrors everything it prints to a screen-reader log. */
export class Shell {
  constructor({ surface, onAnnounce }) {
    this.surface = surface;
    this.onAnnounce = onAnnounce;
    this.lines = [];
    this.input = '';
    this.cursor = 0;
    this.history = [];
    this.hIndex = -1;
    this.cwd = HOME;
    this.scroll = 0;
    this.cursorOn = true;
    this.lastBlink = 0;
    this.queue = [];
    this.streaming = null;
    this.hideInput = true;
    this.booted = false;
    this.dirty = true;
    this.handlers = null;
    this.overlay = null;
    this.promptOverride = null; // a mode's own prompt (the notes)
    this.timers = new Set();
  }

  /* A delayed step of a command (ping's replies, sudo's punchline). Ctrl+C
     and Reset cancel whatever is still waiting. */
  later(fn, ms) {
    const id = setTimeout(() => { this.timers.delete(id); fn(); }, ms);
    this.timers.add(id);
  }

  cancelLater() {
    this.timers.forEach(clearTimeout);
    this.timers.clear();
  }

  prompt() {
    if (this.promptOverride) return this.promptOverride;
    return [{ t: 'sarthak@desk', c: 'green' }, { t: ':', c: 'dim' }, { t: pretty(this.cwd), c: 'accent' }, { t: '$ ', c: 'dim' }];
  }

  /* print('text'), print([{t, c}]), print([[...], [...]]) */
  print(content, color = 'fg') {
    const lines = typeof content === 'string'
      ? content.split('\n').map((t) => (t ? [{ t, c: color }] : []))
      : Array.isArray(content[0]) || content.length === 0 ? content : [content];
    for (const l of lines) {
      this.lines.push(l);
      this.onAnnounce?.(plain(l));
    }
    if (this.lines.length > MAX_LINES) this.lines.splice(0, this.lines.length - MAX_LINES);
    this.scroll = 0;
    this.dirty = true;
  }

  blank() { this.print([[]]); }

  clear() {
    this.lines = [];
    this.scroll = 0;
    this.dirty = true;
  }

  /* Reveal text a few characters per frame, like it's being typed. */
  type(text, color = 'fg', cps = 70) {
    return new Promise((resolve) => this.queue.push({ text, color, cps, resolve, shown: 0, line: null }));
  }

  /* An answer that arrives in pieces (the guide's stream). */
  stream(prefix = [{ t: 'jarvis ', c: 'magenta' }, { t: '› ', c: 'dim' }]) {
    const line = [...prefix];
    this.lines.push(line);
    this.dirty = true;
    const self = this;
    const job = { pending: '', all: '', done: false, line, current: null };
    this.streaming = job;
    return {
      push(text) { job.pending += text; job.all += text; },
      end() { job.done = true; },
      get cancelled() { return self.streaming !== job; },
    };
  }

  setInput(value, cursor = value.length) {
    this.input = value;
    this.cursor = cursor;
    this.cursorOn = true;
    this.lastBlink = performance.now();
    this.scroll = 0;
    this.dirty = true;
  }

  historyStep(dir) {
    if (!this.history.length) return this.input;
    if (this.hIndex === -1 && dir < 0) this.hIndex = this.history.length;
    this.hIndex = Math.max(0, Math.min(this.history.length, this.hIndex + dir));
    const value = this.hIndex >= this.history.length ? '' : this.history[this.hIndex];
    if (this.hIndex >= this.history.length) this.hIndex = -1;
    return value;
  }

  get busy() { return !!this.streaming || this.queue.length > 0; }

  submit() {
    const line = this.input;
    this.print([...this.prompt(), { t: line, c: 'white' }]);
    this.setInput('');
    this.hIndex = -1;
    if (line.trim()) {
      if (this.history[this.history.length - 1] !== line) this.history.push(line);
      if (this.history.length > 100) this.history.shift();
    }
    return line;
  }

  cancel() {
    this.cancelLater();
    if (this.streaming) { this.streaming = null; this.print('^C', 'dim'); }
    this.queue.forEach((q) => q.resolve());
    this.queue = [];
    this.print([...this.prompt(), { t: `${this.input}^C`, c: 'dim' }]);
    this.setInput('');
  }

  scrollBy(rows) {
    this.scroll = Math.max(0, this.scroll + rows);
    this.dirty = true;
  }

  tick(now) {
    if (now - this.lastBlink > 530) {
      this.cursorOn = !this.cursorOn;
      this.lastBlink = now;
      this.dirty = true;
    }
    // Typewriter output.
    const q = this.queue[0];
    if (q) {
      if (!q.line) { q.line = [{ t: '', c: q.color }]; this.lines.push(q.line); }
      q.shown = Math.min(q.text.length, q.shown + Math.max(1, Math.round((q.cps / 60) * (this.speed || 1))));
      q.line[0].t = q.text.slice(0, q.shown);
      this.dirty = true;
      if (q.shown >= q.text.length) { this.onAnnounce?.(q.text); this.queue.shift(); q.resolve(); }
    }
    // Streamed answers: reveal what's arrived, a little at a time.
    const s = this.streaming;
    if (s && s.pending) {
      const n = Math.max(2, Math.ceil(s.pending.length / 12));
      const chunk = s.pending.slice(0, n);
      s.pending = s.pending.slice(n);
      const parts = chunk.split('\n');
      parts.forEach((part, i) => {
        if (i > 0) { s.line = [{ t: '  ', c: 'dim' }]; this.lines.push(s.line); }
        if (!part) return;
        const last = s.line[s.line.length - 1];
        if (last && last.c === 'fg') last.t += part; else s.line.push({ t: part, c: 'fg' });
      });
      this.scroll = 0;
      this.dirty = true;
    } else if (s && s.done) {
      this.onAnnounce?.(s.all.trim() || plain(s.line));
      this.streaming = null;
      this.dirty = true;
    }
    if (this.dirty && this.surface) {
      const { maxScroll } = this.surface.draw({
        lines: this.lines,
        prompt: this.prompt(),
        input: this.input,
        cursor: this.cursor,
        cursorOn: this.cursorOn && !this.busy,
        scroll: this.scroll,
        hideInput: this.hideInput || this.busy,
        overlay: this.overlay,
      });
      if (this.scroll > maxScroll) this.scroll = maxScroll;
      this.dirty = false;
    }
  }
}
