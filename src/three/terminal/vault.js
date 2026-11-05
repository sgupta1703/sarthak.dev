import { decrypt, derive, encrypt, importKey } from './vaultCrypto';
import { desk } from '../store';

/* The secret notes. Typing the secret word into the terminal (and nothing
   else on the line) opens them; the word never goes to JARVIS and never
   leaves the browser. Everything is encrypted here before it is sent, and
   decrypted here after it arrives; the key lives in this module's memory
   for the session and nowhere else. `lock`, Esc, `exit`, a desk reset or
   leaving the page forgets it. See server/notes.js for the other half. */

let available = null;   // null: not asked yet · false: no server or not configured · true
let session = null;     // { key, token, name, shown: [entries] }

const api = (payload) => fetch('/api/notes', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(payload),
});

async function configured() {
  if (available !== null) return available;
  try {
    const res = await api({ op: 'ping' });
    available = res.ok && (await res.json()).configured === true;
  } catch {
    available = false;
  }
  return available;
}

/* Only a single word is ever tried, so questions for JARVIS cost nothing. */
export const looksLikeWord = (raw) => raw.length >= 4 && raw.length <= 48 && !/\s/.test(raw) && !/[?!.]$/.test(raw);

/* Tries the line as the secret word. Resolves true when the notes opened;
   false means the line is a question after all. */
export async function attemptVault(raw, shell) {
  if (session || !looksLikeWord(raw) || !(await configured())) return false;
  const { keyBytes, token } = await derive(raw);
  let answer;
  try { const res = await api({ op: 'auth', token }); answer = res.ok ? await res.json() : null; } catch { return false; }
  if (answer?.ok !== true) return false;
  session = { key: await importKey(keyBytes), token, name: null, shown: [] };
  // The word stays out of the ↑ history and off the screen.
  shell.history = shell.history.filter((h) => h !== raw);
  open(shell);
  return true;
}

export function lockVault({ quiet = false } = {}) {
  const shell = desk.terminal?.shell;
  if (!session) return;
  session = null;
  if (!shell) return;
  if (shell.mode?.name === 'notes') shell.mode = null;
  shell.promptOverride = null;
  shell.clear();
  desk.announceClear?.();
  if (!quiet) shell.print('locked.', 'dim');
}

if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { session = null; });

/* ── The notes mode ── */
const when = (ts) => new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

function open(shell) {
  shell.clear();
  desk.announceClear?.();
  shell.promptOverride = [{ t: 'notes', c: 'yellow' }, { t: '> ', c: 'dim' }];
  shell.print([[
    { t: 'notes', c: 'yellow', b: true },
    { t: ' · open for this session. Enter sends a line; Enter alone refreshes; ', c: 'dim' },
    { t: 'del N', c: 'accent' }, { t: ' deletes; ', c: 'dim' },
    { t: 'lock', c: 'accent' }, { t: ' or Esc closes.', c: 'dim' },
  ]]);
  shell.print([[{ t: 'your name for this session?', c: 'dim' }]]);
  shell.mode = {
    name: 'notes',
    input() {},
    escape() { lockVault(); },
    submit(value) { handle(value.trim(), shell).catch(() => shell.print('notes: something went wrong. Try again.', 'red')); },
  };
  shell.dirty = true;
}

async function handle(line, shell) {
  if (!session) return;
  shell.print([...shell.prompt(), { t: line, c: 'white' }]);
  if (session.name === null) {
    if (!line) return shell.print('a name, please.', 'dim');
    session.name = line.slice(0, 24);
    return refresh(shell);
  }
  if (!line) return refresh(shell);
  if (/^(lock|exit|quit|q|close)$/i.test(line)) return lockVault();
  const del = line.match(/^del(?:ete)?\s+(\d+)$/i);
  if (del) return remove(Number(del[1]), shell);
  return send(line, shell);
}

async function call(payload, shell) {
  const res = await api({ ...payload, token: session.token });
  if (!res.ok) { shell.print('notes: the server is not answering.', 'red'); return null; }
  const data = await res.json();
  if (data.ok === false) {
    if (data.limited) { shell.print('notes: too many requests. Give it a minute.', 'red'); return null; }
    shell.print('notes: the server no longer accepts this word.', 'red');
    lockVault({ quiet: true });
    return null;
  }
  return data;
}

async function refresh(shell) {
  const data = await call({ op: 'list' }, shell);
  if (!data || !session) return;
  const entries = [];
  for (const row of data.entries || []) {
    try { entries.push({ id: row.id, ...(await decrypt(session.key, row.c)) }); }
    catch { entries.push({ id: row.id, from: '?', text: '[unreadable: written with a different word]', ts: 0 }); }
  }
  session.shown = entries;
  if (!entries.length) return shell.print('nothing here yet. Type a line and press Enter.', 'dim');
  const start = Math.max(0, entries.length - 40);
  if (start > 0) shell.print(`… ${start} earlier`, 'dim');
  entries.slice(start).forEach((e, i) => shell.print([
    { t: `${String(start + i + 1).padStart(3)}  `, c: 'dim' },
    { t: e.ts ? when(e.ts) : '', c: 'dim' },
    { t: `  ${e.from}: `, c: 'cyan' },
    { t: e.text, c: 'fg' },
  ]));
}

async function send(text, shell) {
  const c = await encrypt(session.key, { from: session.name, text: text.slice(0, 1000), ts: Date.now() });
  const data = await call({ op: 'add', entry: c }, shell);
  if (!data || !session) return;
  session.shown.push({ id: data.id, from: session.name, text, ts: Date.now() });
  shell.print([{ t: `${String(session.shown.length).padStart(3)}  `, c: 'dim' }, { t: when(Date.now()), c: 'dim' }, { t: `  ${session.name}: `, c: 'cyan' }, { t: text, c: 'fg' }]);
}

async function remove(n, shell) {
  const entry = session.shown[n - 1];
  if (!entry) return shell.print(`del: no line ${n}. Press Enter to see the numbers.`, 'red');
  const data = await call({ op: 'del', id: entry.id }, shell);
  if (!data || !session) return;
  session.shown.splice(n - 1, 1);
  shell.print(`deleted ${n}.`, 'dim');
}
