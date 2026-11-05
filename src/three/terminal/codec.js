/* Encoding for the terminal's session records, shared with scripts/sync-key.mjs
   so both derive the same bytes from a phrase. WebCrypto only, which Node
   has as globalThis.crypto.

   One PBKDF2 run over the phrase yields 64 bytes: the first 32 are the
   AES-GCM key used in the browser; the last 32, as hex, are the token shown
   to the server. The server keeps SHA-256(token) and ciphertext only; PBKDF2's
   output blocks are independent, so the token does not give away the key.
   The salt is public and only keeps this site's derivation distinct. */

export const KDF = { salt: 'sarthakg.dev/sync/v1', iterations: 310000, hash: 'SHA-256' };

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unb64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export const normalizePhrase = (phrase) => String(phrase).normalize('NFKC').trim();

export async function derive(phrase) {
  const base = await subtle().importKey('raw', enc.encode(normalizePhrase(phrase)), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await subtle().deriveBits({ name: 'PBKDF2', salt: enc.encode(KDF.salt), iterations: KDF.iterations, hash: KDF.hash }, base, 512));
  return { keyBytes: bits.slice(0, 32), token: hex(bits.slice(32)) };
}

export async function sha256(text) {
  return hex(new Uint8Array(await subtle().digest('SHA-256', enc.encode(text))));
}

export const importKey = (keyBytes) => subtle().importKey('raw', keyBytes, 'AES-GCM', false, ['encrypt', 'decrypt']);

/* iv (12 bytes) + ciphertext, base64. */
export async function encrypt(key, value) {
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value))));
  const out = new Uint8Array(iv.length + ct.length);
  out.set(iv);
  out.set(ct, iv.length);
  return b64(out);
}

export async function decrypt(key, text) {
  const bytes = unb64(text);
  const pt = await subtle().decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
  return JSON.parse(dec.decode(pt));
}
