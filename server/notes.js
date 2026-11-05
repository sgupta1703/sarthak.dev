/* The secret notes behind the desk's terminal: the server half. One handler
   serves the Vercel function (api/notes.js) and the Vite dev server.

   What the server knows: NOTES_AUTH_HASH, the SHA-256 of a token the browser
   derives from the secret word (src/three/terminal/vaultCrypto.js), and the
   ciphertext of each note. The word never arrives here; neither does the key
   that encrypts the notes. Reading this code, the environment or the
   database yields nothing readable without the word.

   POST /api/notes { op, token?, entry?, id? } → JSON
     ping                 { configured }            no token
     auth                 { ok: true }              the token checks out
     list                 { entries: [{ id, c }] }  c is ciphertext
     add   { entry: c }   { id }
     del   { id }         { ok }
   A wrong token gets 200 { ok: false } (and { limited: true } once an
   address has tried too often) rather than a 4xx, so a visitor's console
   stays clean; 503 when the feature is not configured. */
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

export const LIMITS = {
  entry: 4096,          // characters of ciphertext per note (about 3 KB of text)
  entries: 500,         // notes kept; older ones fall off
  body: 8 * 1024,       // bytes
  authPerMinute: 8,     // wrong words per address
  authPerDay: 60,
  opsPerMinute: 60,     // calls per address once unlocked
};

/* ── Storage ──
   Upstash Redis over REST. Vercel's marketplace integration sets
   KV_REST_API_URL/TOKEN; Upstash's own console gives UPSTASH_REDIS_REST_*. */
const KEY = 'notes:v1';

export function redisStore(env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  async function cmd(...parts) {
    const res = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify(parts) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.error) throw new Error(`redis ${res.status}: ${json.error || ''}`);
    return json.result;
  }
  return {
    async list() { return (await cmd('LRANGE', KEY, '0', '-1')).map((s) => JSON.parse(s)); },
    async add(entry) { await cmd('RPUSH', KEY, JSON.stringify(entry)); await cmd('LTRIM', KEY, String(-LIMITS.entries), '-1'); },
    async del(id) {
      const hit = (await cmd('LRANGE', KEY, '0', '-1')).find((s) => JSON.parse(s).id === id);
      if (!hit) return false;
      await cmd('LREM', KEY, '1', hit);
      return true;
    },
  };
}

/* For tests. */
export function memoryStore(initial = []) {
  const list = [...initial];
  return {
    async list() { return list.slice(); },
    async add(entry) { list.push(entry); if (list.length > LIMITS.entries) list.splice(0, list.length - LIMITS.entries); },
    async del(id) { const i = list.findIndex((e) => e.id === id); if (i < 0) return false; list.splice(i, 1); return true; },
  };
}

/* For `npm run dev` without Redis: a git-ignored JSON file (ciphertext only). */
export function fileStore(path) {
  const read = () => { try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return []; } };
  const write = (list) => writeFileSync(path, JSON.stringify(list));
  return {
    async list() { return read(); },
    async add(entry) { const l = read(); l.push(entry); write(l.slice(-LIMITS.entries)); },
    async del(id) { const l = read(); const i = l.findIndex((e) => e.id === id); if (i < 0) return false; l.splice(i, 1); write(l); return true; },
  };
}

/* ── Rate limiting (per instance, like the guide's: a speed bump) ── */
const tries = new Map();  // wrong words per address
const ops = new Map();    // calls per address

function bucket(map, ip, now) {
  if (map.size > 5000) for (const [k, v] of map) if (now - v.dayStart > 864e5) map.delete(k);
  let v = map.get(ip);
  if (!v || now - v.dayStart > 864e5) { v = { dayStart: now, day: 0, recent: [] }; map.set(ip, v); }
  v.recent = v.recent.filter((t) => now - t < 60e3);
  return v;
}
const tooManyTries = (ip, now = Date.now()) => { const v = bucket(tries, ip, now); return v.recent.length >= LIMITS.authPerMinute || v.day >= LIMITS.authPerDay; };
const noteTry = (ip, now = Date.now()) => { const v = bucket(tries, ip, now); v.recent.push(now); v.day += 1; };
const tooManyOps = (ip, now = Date.now()) => { const v = bucket(ops, ip, now); if (v.recent.length >= LIMITS.opsPerMinute) return true; v.recent.push(now); return false; };

/* ── HTTP ── */
const sha256 = async (text) => Buffer.from(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))).toString('hex');
const sameHex = (a, b) => { const x = Buffer.from(a, 'utf8'); const y = Buffer.from(b, 'utf8'); return x.length === y.length && timingSafeEqual(x, y); };

function readBody(req) {
  if (req.body !== undefined) {
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : req.body;
    return Promise.resolve(typeof raw === 'string' ? JSON.parse(raw || '{}') : raw);
  }
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => { size += c.length; if (size <= LIMITS.body) chunks.push(c); });
    req.on('end', () => {
      if (size > LIMITS.body) { reject(Object.assign(new Error('too large'), { status: 413 })); return; }
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); }
      catch { reject(Object.assign(new Error('bad json'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  return (typeof forwarded === 'string' && forwarded.split(',')[0].trim()) || req.headers['x-real-ip'] || req.socket?.remoteAddress || 'unknown';
}

function sendJson(res, status, payload) {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(payload));
}

export async function handleNotes(req, res, env = process.env, { store = redisStore(env) } = {}) {
  if (req.method !== 'POST') { res.setHeader('allow', 'POST'); return sendJson(res, 405, { message: 'POST only.' }); }
  const origin = req.headers.origin;
  if (origin) {
    try { if (new URL(origin).host !== req.headers.host) return sendJson(res, 403, { message: 'Not allowed.' }); }
    catch { return sendJson(res, 403, { message: 'Not allowed.' }); }
  }
  let body;
  try { body = await readBody(req); }
  catch (error) { return sendJson(res, error.status || 400, { message: 'That request didn’t parse.' }); }

  const hash = typeof env.NOTES_AUTH_HASH === 'string' ? env.NOTES_AUTH_HASH.trim().toLowerCase() : '';
  const ready = /^[0-9a-f]{64}$/.test(hash) && !!store;
  if (body?.op === 'ping') return sendJson(res, 200, { configured: ready });
  if (!ready) return sendJson(res, 503, { message: 'Not configured.' });

  const ip = clientIp(req);
  if (tooManyTries(ip)) return sendJson(res, 200, { ok: false, limited: true });
  const token = typeof body?.token === 'string' ? body.token.toLowerCase() : '';
  if (!/^[0-9a-f]{64}$/.test(token) || !sameHex(await sha256(token), hash)) {
    noteTry(ip);
    return sendJson(res, 200, { ok: false });
  }
  if (tooManyOps(ip)) return sendJson(res, 200, { ok: false, limited: true });

  try {
    switch (body.op) {
      case 'auth': return sendJson(res, 200, { ok: true });
      case 'list': return sendJson(res, 200, { entries: await store.list() });
      case 'add': {
        const c = typeof body.entry === 'string' ? body.entry : '';
        if (!c || !/^[A-Za-z0-9+/=]+$/.test(c)) return sendJson(res, 400, { message: 'Nothing to add.' });
        if (c.length > LIMITS.entry) return sendJson(res, 413, { message: 'Too long.' });
        const entry = { id: randomUUID(), c };
        await store.add(entry);
        return sendJson(res, 200, { id: entry.id });
      }
      case 'del': {
        const id = typeof body.id === 'string' ? body.id : '';
        if (!id) return sendJson(res, 400, { message: 'Which one?' });
        return sendJson(res, 200, { ok: await store.del(id) });
      }
      default: return sendJson(res, 400, { message: 'Unknown op.' });
    }
  } catch (error) {
    console.error('[notes]', String(error.message).slice(0, 200));
    return sendJson(res, 502, { message: 'Storage is not answering.' });
  }
}
