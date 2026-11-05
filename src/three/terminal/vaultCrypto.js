/* The notes' cryptography, shared by the browser (vault.js) and the setup
   script (scripts/notes-setup.mjs) so both derive the same bytes from the
   secret word. WebCrypto only, which Node has as globalThis.crypto.

   One PBKDF2 run over the word yields 64 bytes: the first 32 are the AES-GCM
   key that encrypts every note in the browser; the last 32, as hex, are the
   token the browser shows the server. The server stores only SHA-256(token)
   (NOTES_AUTH_HASH) and the ciphertext, and PBKDF2's output blocks are
   independent, so neither the token nor its hash gives away the key. The
   salt is public; it only keeps this site's derivation distinct. */

export const KDF = { salt: 'sarthakg.dev/notes/v1', iterations: 310000, hash: 'SHA-256' };

const enc = new TextEncoder();
const dec = new TextDecoder();
const subtle = () => globalThis.crypto.subtle;
const hex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unb64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export const normalizeWord = (word) => String(word).normalize('NFKC').trim();

export async function derive(word) {
  const base = await subtle().importKey('raw', enc.encode(normalizeWord(word)), 'PBKDF2', false, ['deriveBits']);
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
