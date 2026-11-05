/* Chooses the secret word for the desk's notes. The word is typed here with
   the echo off, used once to derive the server's check value, and dropped;
   nothing stores it, and the derivation cannot be reversed.

   node scripts/notes-setup.mjs            prints NOTES_AUTH_HASH=…
   node scripts/notes-setup.mjs --write    also puts it in .env.local

   Put the same value in Vercel → Settings → Environment Variables
   (Production and Preview) and redeploy. Changing the word later makes
   notes written under the old one unreadable, by design. */
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { derive, normalizeWord, sha256 } from '../src/three/terminal/vaultCrypto.js';

function askHidden(question) {
  return new Promise((resolve) => {
    let muted = false;
    const output = new Writable({ write(chunk, encoding, done) { if (!muted) process.stdout.write(chunk, encoding); done(); } });
    const rl = createInterface({ input: process.stdin, output, terminal: true });
    rl.question(question, (answer) => { muted = false; process.stdout.write('\n'); rl.close(); resolve(answer); });
    muted = true;
  });
}

const word = normalizeWord(await askHidden('Secret word (not shown): '));
if (!word) { console.error('Nothing typed.'); process.exit(1); }
if (/\s/.test(word)) { console.error('One word, no spaces: the terminal only tries single words.'); process.exit(1); }
if (word.length < 8) { console.error('Use at least 8 characters. Longer is better: this is the only thing protecting the notes.'); process.exit(1); }
if (word.length < 14) console.warn('Note: under 14 characters is guessable with enough tries. A longer word or two words joined is safer.');
const again = normalizeWord(await askHidden('Once more: '));
if (again !== word) { console.error('They differ. Start over.'); process.exit(1); }

const { token } = await derive(word);
const hash = await sha256(token);
const line = `NOTES_AUTH_HASH=${hash}`;
console.log(`\n${line}\n`);

if (process.argv.includes('--write')) {
  const path = '.env.local';
  const current = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const next = /^NOTES_AUTH_HASH=.*$/m.test(current)
    ? current.replace(/^NOTES_AUTH_HASH=.*$/m, line)
    : `${current.replace(/\s*$/, '')}\n${line}\n`;
  writeFileSync(path, next);
  console.log(`Written to ${path}.`);
}
console.log('Add the same line to Vercel → Settings → Environment Variables, then redeploy.');
console.log('Keep the word somewhere only you and the other person can see. It is not recoverable from this value.');
