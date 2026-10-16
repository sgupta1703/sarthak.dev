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

/* A neofetch-style card: initials in block letters beside a few facts. */
export function banner(cols) {
  const now = currentRoles();
  const theme = document.documentElement.dataset.theme || 'default';
  const facts = [
    [{ t: 'sarthak', c: 'green', b: true }, { t: '@', c: 'dim' }, { t: 'desk', c: 'green', b: true }],
    [{ t: '────────────', c: 'dim' }],
    ['now', now.length ? `${now[0].role} @ ${now[0].orgShort || now[0].org}` : EXPERIENCE[0].role],
    ['also', now[1] ? `${now[1].role} @ ${now[1].orgShort || now[1].org}` : null],
    ['study', `${EDUCATION.degree} · ${EDUCATION.school}`],
    ['based', PROFILE.location],
    ['work', `${EXPERIENCE.filter((e) => !isResearch(e)).length} roles · ${EXPERIENCE.filter(isResearch).length} labs · ${PROJECTS.length} projects`],
    ['shell', 'jsh 1.0 · type help'],
    ['uptime', uptime()],
    ['theme', theme],
  ].filter((f) => typeof f[0] !== 'string' || f[1]).map((f) => (typeof f[0] !== 'string' ? f : [{ t: `${f[0].padEnd(7)}`, c: 'accent' }, { t: f[1], c: 'fg' }]));
  if (cols < 62) return [[], ...facts, []];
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
  shell.print(banner(shell.surface?.cols ?? 100));
  shell.print([[{ t: 'Type ', c: 'dim' }, { t: 'help', c: 'accent' }, { t: ', click around the desk, or just ask a question.', c: 'dim' }]]);
  shell.blank();
  shell.hideInput = false;
  shell.dirty = true;
}
