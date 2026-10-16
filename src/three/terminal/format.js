/* Markdown-ish text → terminal lines of colored segments { t, c, b }.
   # heading, > quote, - bullet, * stat, **bold**, label: value, links. */

const URL_RE = /(https?:\/\/[^\s)]+|[\w.+-]+@[\w-]+\.[\w.]+)/g;

function inline(text, base = 'fg') {
  const out = [];
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**')) { out.push({ t: part.slice(2, -2), c: 'accent' }); continue; }
    let last = 0;
    for (const m of part.matchAll(URL_RE)) {
      if (m.index > last) out.push({ t: part.slice(last, m.index), c: base });
      out.push({ t: m[0], c: 'cyan' });
      last = m.index + m[0].length;
    }
    if (last < part.length) out.push({ t: part.slice(last), c: base });
  }
  return out;
}

export function formatDoc(text) {
  const lines = [];
  for (const raw of text.split('\n')) {
    if (raw.startsWith('# ')) { lines.push([{ t: raw.slice(2), c: 'white', b: true }]); continue; }
    if (raw.startsWith('> ')) { lines.push([{ t: '│ ', c: 'dim' }, ...inline(raw.slice(2), 'yellow')]); continue; }
    if (raw.startsWith('- ')) { lines.push([{ t: '  • ', c: 'dim' }, ...inline(raw.slice(2))]); continue; }
    if (raw.startsWith('* ')) { lines.push([{ t: '  ▸ ', c: 'green' }, ...inline(raw.slice(2), 'green')]); continue; }
    const label = raw.match(/^([a-z][\w ]{1,14}):\s(.+)$/);
    if (label) { lines.push([{ t: `${label[1]}: `, c: 'dim' }, ...inline(label[2])]); continue; }
    lines.push(raw ? inline(raw) : []);
  }
  return lines;
}

export const plain = (segments) => segments.map((s) => s.t).join('');
export const line = (text, c = 'fg') => [{ t: text, c }];
