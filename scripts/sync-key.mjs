/* Sets the phrase for the terminal's session records. The phrase is typed
   here with the echo off, used once to derive the server's check value, and
   dropped; nothing stores it, and the derivation cannot be reversed.

   node scripts/sync-key.mjs            prints SYNC_KEY_HASH=…
   node scripts/sync-key.mjs --write    also puts it in .env.local

   Put the same value in Vercel → Settings → Environment Variables
   (Production and Preview) and redeploy. Changing the phrase later makes
   records written under the old one unreadable, by design. */
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { derive, normalizePhrase, sha256 } from '../src/three/terminal/codec.js';

function askHidden(question) {
  return new Promise((resolve) => {
    let muted = false;
    const output = new Writable({ write(chunk, encoding, done) { if (!muted) process.stdout.write(chunk, encoding); done(); } });
    const rl = createInterface({ input: process.stdin, output, terminal: true });
    rl.question(question, (answer) => { muted = false; process.stdout.write('\n'); rl.close(); resolve(answer); });
    muted = true;
  });
}

const phrase = normalizePhrase(await askHidden('Phrase (not shown): '));
if (!phrase) { console.error('Nothing typed.'); process.exit(1); }
if (/\s/.test(phrase)) { console.error('One word, no spaces: the terminal only tries single words.'); process.exit(1); }
if (phrase.length < 8) { console.error('Use at least 8 characters. Longer is better: this is the only thing protecting the records.'); process.exit(1); }
if (phrase.length < 14) console.warn('Note: under 14 characters is guessable with enough tries. Longer, or two words joined, is safer.');
const again = normalizePhrase(await askHidden('Once more: '));
if (again !== phrase) { console.error('They differ. Start over.'); process.exit(1); }

const { token } = await derive(phrase);
const hash = await sha256(token);
const line = `SYNC_KEY_HASH=${hash}`;
console.log(`\n${line}\n`);

if (process.argv.includes('--write')) {
  const path = '.env.local';
  const current = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const next = /^SYNC_KEY_HASH=.*$/m.test(current)
    ? current.replace(/^SYNC_KEY_HASH=.*$/m, line)
    : `${current.replace(/\s*$/, '')}\n${line}\n`;
  writeFileSync(path, next);
  console.log(`Written to ${path}.`);
}
console.log('Add the same line to Vercel → Settings → Environment Variables, then redeploy.');
console.log('The phrase is not recoverable from this value.');
