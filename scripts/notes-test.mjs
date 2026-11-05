/* Exercises the notes handler against an in-memory store (no Redis or
   network needed) and the browser's crypto end to end: a wrong word is
   refused and rate limited, the right word unlocks, notes round-trip as
   ciphertext, and the server never sees anything readable.
   node scripts/notes-test.mjs */
import http from 'node:http';
import { handleNotes, memoryStore } from '../server/notes.js';
import { decrypt, derive, encrypt, importKey, sha256 } from '../src/three/terminal/vaultCrypto.js';

const WORD = 'correct-horse-battery';
const { keyBytes, token } = await derive(WORD);
const hash = await sha256(token);
const store = memoryStore();
let env = { NOTES_AUTH_HASH: hash };
let ip = 0;
const server = http.createServer((req, res) => {
  req.headers['x-forwarded-for'] = req.headers['x-test-ip'] || `10.0.0.${++ip}`;
  handleNotes(req, res, env, { store });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

async function post(payload, headers = {}) {
  const res = await fetch(`${base}/api/notes`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(payload) });
  return { status: res.status, body: await res.json() };
}
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed += 1; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `  ${detail}` : ''}`); };

// Derivation is stable, and the token does not contain the key.
const again = await derive(WORD);
check('derivation is deterministic', again.token === token && Buffer.from(again.keyBytes).equals(Buffer.from(keyBytes)));
check('token is 64 hex chars', /^[0-9a-f]{64}$/.test(token));
check('token differs from key', !token.includes(Buffer.from(keyBytes).toString('hex').slice(0, 16)));
check('a different word gives a different token', (await derive('correct-horse-battery2')).token !== token);

// Ping and configuration.
let r = await post({ op: 'ping' });
check('ping says configured', r.status === 200 && r.body.configured === true);
env = {};
r = await post({ op: 'ping' });
check('ping says not configured without the hash', r.status === 200 && r.body.configured === false);
r = await post({ op: 'auth', token });
check('503 without the hash', r.status === 503);
env = { NOTES_AUTH_HASH: hash };

// Wrong tokens.
const refused = (r) => r.status === 200 && r.body.ok === false && !r.body.entries && !r.body.id;
r = await post({ op: 'auth', token: 'f'.repeat(64) });
check('wrong token is refused', refused(r) && !r.body.limited);
r = await post({ op: 'list', token: 'nope' });
check('malformed token is refused', refused(r));
r = await post({ op: 'list' });
check('missing token is refused', refused(r));
for (let i = 0; i < 8; i++) await post({ op: 'auth', token: 'a'.repeat(64) }, { 'x-test-ip': '10.9.9.9' });
r = await post({ op: 'auth', token }, { 'x-test-ip': '10.9.9.9' });
check('eight wrong words lock the address out, even for the right one', refused(r) && r.body.limited === true);

// The right token.
r = await post({ op: 'auth', token });
check('right token is accepted', r.status === 200 && r.body.ok === true);
r = await post({ op: 'list', token });
check('empty list', r.status === 200 && Array.isArray(r.body.entries) && r.body.entries.length === 0);

// A note round-trips, and the stored form is ciphertext.
const key = await importKey(keyBytes);
const c = await encrypt(key, { from: 'a', text: 'meet at 7', ts: 1700000000000 });
r = await post({ op: 'add', entry: c, token });
check('add returns an id', r.status === 200 && typeof r.body.id === 'string');
const id = r.body.id;
const stored = await store.list();
check('server stores only ciphertext', stored.length === 1 && stored[0].c === c && !JSON.stringify(stored).includes('meet at 7'));
r = await post({ op: 'list', token });
const back = await decrypt(key, r.body.entries[0].c);
check('decrypts back in the browser', back.text === 'meet at 7' && back.from === 'a');
let other = null;
try { other = await decrypt(await importKey((await derive('wrong-word-entirely')).keyBytes), r.body.entries[0].c); } catch { other = 'failed'; }
check('a different word cannot decrypt it', other === 'failed');

// Limits and deletion.
r = await post({ op: 'add', entry: 'A'.repeat(5000), token });
check('oversized note is 413', r.status === 413);
r = await post({ op: 'add', entry: 'not base64!!', token });
check('non-base64 is 400', r.status === 400);
r = await post({ op: 'del', id, token });
check('delete works', r.status === 200 && r.body.ok === true);
r = await post({ op: 'del', id, token });
check('deleting again is ok:false', r.status === 200 && r.body.ok === false);
r = await post({ op: 'list', token });
check('list is empty again', r.body.entries.length === 0);
r = await post({ op: 'what', token });
check('unknown op is 400', r.status === 400);

// Other origins.
r = await post({ op: 'ping' }, { origin: 'https://evil.example' });
check('other origins refused', r.status === 403);

server.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
