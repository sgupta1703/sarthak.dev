import { EDUCATION, EXPERIENCE, PROFILE, PROJECTS } from '../../content/portfolio.js';
import { isResearch } from './vfs';

const LOGO = [
  '███████╗ ██████╗ ',
  '██╔════╝██╔════╝ ',
  '███████╗██║  ███╗',
  '╚════██║██║   ██║',
  '███████║╚██████╔╝',
  '╚══════╝ ╚═════╝ ',
];

const since = performance.now();

function uptime() {
  const s = Math.floor((performance.now() - since) / 1000);
  const m = Math.floor(s / 60);
  return m ? `${m} min${m > 1 ? 's' : ''}, ${s % 60} s` : `${s} s`;
}

/* The roles marked "Present", most recent first. */
export function currentRoles() {
  return EXPERIENCE.filter((e) => /present/i.test(e.period));
}

// Without the logo (phones), the least useful lines go first until the
// banner fits the screen; the name, roles and degree stay.
const DROP_ORDER = ['theme', 'shell', 'based', 'gap-top', 'work', 'rule', 'gap-end', 'study', 'also'];

/* A neofetch-style card: initials in block letters beside a few facts.
   `fit` is how many rows it may use (the boot screen passes what's left). */
export function banner(cols, fit = Infinity) {
  const now = currentRoles();
  const theme = document.documentElement.dataset.theme || 'default';
  const withLogo = cols >= 62;
  // Narrow screens skip uptime, so the labels need one column less.
  const label = withLogo ? 7 : 6;
  const valueWidth = Math.max(12, cols - (withLogo ? LOGO[0].length + 6 : 0) - label);
  let groups = [
    ['header', [{ t: 'sarthak', c: 'green', b: true }, { t: '@', c: 'dim' }, { t: 'desk', c: 'green', b: true }]],
    ['rule', [{ t: '────────────', c: 'dim' }]],
    ['now', now.length ? `${now[0].role} @ ${now[0].orgShort || now[0].org}` : EXPERIENCE[0].role],
    ['also', now[1] ? `${now[1].role} @ ${now[1].orgShort || now[1].org}` : null],
    ['study', `${EDUCATION.degree} · ${EDUCATION.school}`],
    ['based', PROFILE.location],
    ['work', `${EXPERIENCE.filter((e) => !isResearch(e)).length} roles · ${EXPERIENCE.filter(isResearch).length} labs · ${PROJECTS.length} projects`],
    ['shell', 'jsh 1.0 · type help'],
    withLogo && ['uptime', uptime()],
    ['theme', theme],
  ].filter((f) => f && f[1]).map(([key, value]) => {
    if (typeof value !== 'string') return { key, rows: [value] };
    // Wrap inside the facts column, keeping continuation lines out of the logo.
    const rows = [];
    let row = '';
    for (const word of value.split(' ')) {
      if (row && row.length + word.length + 1 > valueWidth) { rows.push(row); row = ''; }
      row += (row ? ' ' : '') + word;
    }
    rows.push(row);
    return { key, rows: rows.map((text, i) => [{ t: (i ? '' : key).padEnd(label), c: 'accent' }, { t: text, c: 'fg' }]) };
  });
  if (!withLogo) {
    groups = [{ key: 'gap-top', rows: [[]] }, ...groups, { key: 'gap-end', rows: [[]] }];
    const size = () => groups.reduce((n, g) => n + g.rows.length, 0);
    for (const key of DROP_ORDER) {
      if (size() <= fit) break;
      groups = groups.filter((g) => g.key !== key);
    }
    return groups.flatMap((g) => g.rows);
  }
  const facts = groups.flatMap((g) => g.rows);
  return [[], ...Array.from({ length: Math.max(LOGO.length, facts.length) }, (_, i) => [
    { t: `  ${(LOGO[i] || '').padEnd(LOGO[0].length)}    `, c: 'cyan' },
    ...(facts[i] || []),
  ]), []];
}

/* Power-on self test, then the banner. Counts come from the content. */
export async function boot(shell, { instant = false } = {}) {
  const wait = (ms) => (instant ? Promise.resolve() : new Promise((r) => setTimeout(r, ms)));
  shell.hideInput = true;
  shell.clear();
  const post = [
    [[{ t: 'SG-BIOS v2.0', c: 'white', b: true }, { t: '  (c) 2026 Gainesville, FL', c: 'dim' }], 120],
    [[{ t: 'CPU  ', c: 'dim' }, { t: 'curiosity @ 2.00 AM', c: 'fg' }, { t: ' ........ ', c: 'dim' }, { t: 'OK', c: 'green' }], 140],
    [[{ t: 'MEM  ', c: 'dim' }, { t: '65536K', c: 'fg' }, { t: ' ..................... ', c: 'dim' }, { t: 'OK', c: 'green' }], 110],
    [[{ t: 'DEV  ', c: 'dim' }, { t: `/dev/experience (${EXPERIENCE.length})  /dev/projects (${PROJECTS.length})`, c: 'fg' }], 120],
    [[{ t: 'NET  ', c: 'dim' }, { t: 'rain on the window, city at 2am', c: 'fg' }], 120],
    [[{ t: 'boot ', c: 'dim' }, { t: 'mounting ~ ... starting jarvis ... ', c: 'fg' }, { t: 'done', c: 'green' }], 220],
  ];
  for (const [l, ms] of post) {
    shell.print([l]);
    await wait(ms);
  }
  await wait(160);
  shell.clear();
  const surface = shell.surface;
  const cols = surface?.cols ?? 100;
  const hint = [{ t: 'Type ', c: 'dim' }, { t: 'help', c: 'accent' }, { t: cols < 62 ? ', or just ask a question.' : ', click around the desk, or just ask a question.', c: 'dim' }];
  // Fit the banner above the hint, a blank line and the prompt, so the
  // first screen on a phone starts with the name instead of halfway down.
  const fit = surface ? surface.rows - surface.wrap(hint, cols).length - 2 : Infinity;
  shell.print(banner(cols, fit));
  shell.print([hint]);
  shell.blank();
  shell.hideInput = false;
  shell.dirty = true;
}
