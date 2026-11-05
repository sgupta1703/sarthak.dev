import { AWARDS, CERTS, EDUCATION, EXPERIENCE, PROFILE, PROJECTS, SKILLS } from '../../content/portfolio.js';
import { DESK_OBJECTS, ITEM_SLUGS } from '../../content/desk.js';
import { VFS, completions, isDir, isFile, isResearch, list, pretty, resolve } from './vfs';
import { formatDoc } from './format';
import { levenshtein, tokenize } from './shell';
import { banner } from './boot';
import { desk, useDesk } from '../store';
import { attemptVault, lockVault } from './vault';

const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9@. -]/g, '').trim();

/* Name → { kind, id } for anything `open` understands: desk objects and
   their aliases, content slugs, project and organisation names, links. */
function buildTargets() {
  const t = new Map();
  const add = (key, target) => { const k = norm(key); if (k && !t.has(k)) t.set(k, target); };
  for (const o of DESK_OBJECTS) { add(o.id, { kind: 'object', id: o.id }); add(o.name, { kind: 'object', id: o.id }); }
  for (const s of ITEM_SLUGS) add(s, { kind: 'item', id: s });
  for (const e of EXPERIENCE) { add(e.org, { kind: 'item', id: e.id }); if (e.orgShort) add(e.orgShort, { kind: 'item', id: e.id }); }
  for (const p of PROJECTS) add(p.name, { kind: 'item', id: p.id });
  for (const o of DESK_OBJECTS) for (const a of o.aliases || []) add(a, { kind: 'object', id: o.id });
  add('linkedin', { kind: 'link', id: PROFILE.linkedin });
  add('github', { kind: 'link', id: PROFILE.github });
  add('email', { kind: 'link', id: `mailto:${PROFILE.email}` });
  add('mail', { kind: 'link', id: `mailto:${PROFILE.email}` });
  return t;
}

const TARGETS = buildTargets();

export function findTarget(query) {
  const q = norm(query);
  if (!q) return null;
  if (TARGETS.has(q)) return TARGETS.get(q);
  for (const [k, v] of TARGETS) if (k.startsWith(q) && q.length >= 3) return v;
  let best = null;
  for (const [k, v] of TARGETS) {
    const d = levenshtein(q, k);
    if (d <= Math.max(1, Math.floor(k.length / 4)) && (!best || d < best.d)) best = { d, v, k };
  }
  return best ? { ...best.v, guess: best.k } : null;
}

/* `act` connects the shell to the desk: focus, panels, links, toggles, the guide. */
export function createCommands(shell, act) {
  const p = (x, c) => shell.print(x, c);
  const hint = (cmd, rest = '') => [{ t: cmd, c: 'accent' }, { t: rest, c: 'dim' }];

  const listing = (items, fmt) => items.forEach((it) => p([fmt(it)]));

  const cmds = {
    help: {
      desc: 'list commands',
      run() {
        const groups = [
          ['explore', ['ls', 'cd', 'cat', 'open', 'projects', 'experience', 'research', 'skills', 'awards', 'education']],
          ['about me', ['whoami', 'neofetch', 'resume', 'contact']],
          ['ask', ['ask', 'voice']],
          ['desk', ['sound', 'lights', 'quality', 'tidy', 'reset', 'achievements', 'credits', 'exit']],
          ['shell', ['clear', 'history', 'pwd', 'echo', 'date']],
        ];
        for (const [title, names] of groups) {
          p([{ t: title, c: 'white', b: true }]);
          for (const n of names) p([{ t: `  ${n.padEnd(13)}`, c: 'accent' }, { t: cmds[n].desc, c: 'fg' }]);
        }
        p([[], [{ t: 'Anything else is a question for JARVIS. ', c: 'dim' }, ...hint('Tab', ' completes, '), ...hint('↑↓', ' history, '), ...hint('Ctrl+K', ' palette, '), ...hint('Esc', ' steps back.')]]);
      },
    },
    ls: {
      desc: 'list files',
      run([path]) {
        const target = resolve(path || '.', shell.cwd);
        if (isFile(target)) return p(pretty(target));
        if (!isDir(target)) return p(`ls: ${path}: no such file or directory`, 'red');
        const names = list(target);
        const row = [];
        names.forEach((n, i) => row.push({ t: n + (i < names.length - 1 ? '   ' : ''), c: n.endsWith('/') ? 'accent' : n.endsWith('.pdf') ? 'yellow' : 'fg' }));
        p([row]);
      },
    },
    cd: {
      desc: 'change directory',
      run([path]) {
        const target = resolve(path || '~', shell.cwd);
        if (!isDir(target)) return p(`cd: ${path}: not a directory`, 'red');
        shell.cwd = target;
      },
    },
    pwd: { desc: 'where am I', run() { p(pretty(shell.cwd)); } },
    cat: {
      desc: 'read a file',
      run([path]) {
        if (!path) return p('cat: which file? try `ls`', 'dim');
        let target = resolve(path, shell.cwd);
        if (!isFile(target) && isFile(`${target}.md`)) target = `${target}.md`;
        if (!isFile(target)) {
          const t = findTarget(path.replace(/\.md$/, ''));
          if (t?.kind === 'item') {
            const hit = [...VFS.files.entries()].find(([, f]) => f.item === t.id);
            if (hit) target = hit[0];
          }
        }
        const file = VFS.files.get(target);
        if (!file) return p(`cat: ${path}: no such file`, 'red');
        if (file.binary) return p([[{ t: `${pretty(target)} is a PDF. `, c: 'dim' }, ...hint('resume', ' opens it.')]]);
        p(formatDoc(file.content));
      },
    },
    open: {
      desc: 'open a thing on the desk (open shelf, open lingua)',
      run(args) {
        const query = args.join(' ');
        if (!query) return p([[{ t: 'open what? try ', c: 'dim' }, ...hint('open phone'), { t: ', ', c: 'dim' }, ...hint('open epoch'), { t: ' or ', c: 'dim' }, ...hint('open resume')]]);
        const t = findTarget(query);
        if (!t) return p(`open: nothing called "${query}" on this desk`, 'red');
        if (t.guess) p(`(assuming ${t.guess})`, 'dim');
        if (t.kind === 'object') act.focus(t.id);
        else if (t.kind === 'item') act.openItem(t.id);
        else act.openLink(t.id);
      },
    },
    projects: {
      desc: 'what I have built',
      run() {
        listing(PROJECTS, (pr) => [{ t: `${pr.name.padEnd(14)}`, c: 'accent' }, { t: `${pr.period.padEnd(18)}`, c: 'dim' }, ...(pr.award ? [{ t: `★ ${pr.award}  `, c: 'yellow' }] : []), { t: pr.desc.split(/[.:]/)[0], c: 'fg' }]);
        p([[...hint('open <name>', ' pins a card off the corkboard.')]]);
      },
    },
    experience: {
      desc: 'where I have worked',
      run() {
        listing(EXPERIENCE.filter((e) => !isResearch(e)), (e) => [{ t: `${(e.orgShort || e.org).padEnd(26)}`, c: 'accent' }, { t: `${e.role}`, c: 'fg' }, { t: `  ${e.period}`, c: 'dim' }]);
        p([[...hint('open <name>', ' flies to it. '), ...hint('research', ' for the labs.')]]);
      },
    },
    research: {
      desc: 'labs I research in',
      run() {
        listing(EXPERIENCE.filter(isResearch), (e) => [{ t: `${(e.orgShort || e.org).padEnd(26)}`, c: 'accent' }, { t: e.headline, c: 'fg' }, { t: `  ${e.period}`, c: 'dim' }]);
      },
    },
    skills: {
      desc: 'languages and tools',
      run() { SKILLS.forEach((g) => p([{ t: `${g.group.padEnd(20)}`, c: 'accent' }, { t: g.items.join(', '), c: 'fg' }])); },
    },
    awards: {
      desc: 'awards and talks',
      run() { AWARDS.forEach((a) => p([{ t: `${a.date.padEnd(10)}`, c: 'dim' }, { t: a.title, c: 'yellow' }, { t: ` · ${a.event}`, c: 'fg' }])); },
    },
    education: {
      desc: 'school, coursework, certs',
      run() {
        p([[{ t: EDUCATION.school, c: 'white', b: true }, { t: `  ${EDUCATION.period}`, c: 'dim' }], [{ t: `${EDUCATION.degree} · minor in ${EDUCATION.minor}`, c: 'fg' }]]);
        p([{ t: 'coursework  ', c: 'accent' }, { t: EDUCATION.coursework.join(', '), c: 'fg' }]);
        p([{ t: 'certs       ', c: 'accent' }, { t: CERTS.map((c) => c.name).join(', '), c: 'fg' }]);
      },
    },
    whoami: {
      desc: 'who is this',
      run() {
        p([[{ t: PROFILE.name, c: 'white', b: true }, { t: ` · ${PROFILE.headline}`, c: 'yellow' }]]);
        p(formatDoc(VFS.files.get('/home/sarthak/about.md').content).slice(3));
      },
    },
    neofetch: { desc: 'the banner', run() { p(banner(shell.surface?.cols ?? 100)); } },
    resume: {
      desc: 'open my résumé',
      run() {
        p([[{ t: 'opening ', c: 'dim' }, { t: `${PROFILE.resume.split('/').pop()}`, c: 'yellow' }, { t: ` (updated ${PROFILE.resumeUpdated})`, c: 'dim' }]]);
        act.openItem('resume');
      },
    },
    contact: {
      desc: 'how to reach me',
      run() {
        p([[{ t: 'email     ', c: 'accent' }, { t: PROFILE.email, c: 'cyan' }], [{ t: 'linkedin  ', c: 'accent' }, { t: PROFILE.linkedin, c: 'cyan' }], [{ t: 'github    ', c: 'accent' }, { t: PROFILE.github, c: 'cyan' }]]);
        p([[...hint('open email'), { t: ', ', c: 'dim' }, ...hint('open linkedin'), { t: ' or ', c: 'dim' }, ...hint('open github')]]);
      },
    },
    ask: {
      desc: 'ask JARVIS anything about me',
      run(args) {
        const q = args.join(' ').trim();
        if (!q) return p([[{ t: 'ask what? e.g. ', c: 'dim' }, ...hint('ask what did you build at Qualcomm?')]]);
        return act.ask(q);
      },
    },
    clear: { desc: 'clear the screen', run() { shell.clear(); } },
    history: { desc: 'what you typed', run() { shell.history.forEach((h, i) => p([{ t: `${String(i + 1).padStart(4)}  `, c: 'dim' }, { t: h, c: 'fg' }])); } },
    echo: { desc: 'say it back', run(args) { p(args.join(' ')); } },
    date: { desc: 'your local time', run() { p(new Date().toLocaleString([], { dateStyle: 'full', timeStyle: 'short' })); } },
    voice: {
      desc: 'JARVIS reads answers aloud: voice on|off',
      run([v]) {
        if (v !== 'on' && v !== 'off') return p([[{ t: 'usage: ', c: 'dim' }, ...hint('voice on'), { t: ' | ', c: 'dim' }, ...hint('voice off')]]);
        if (v === 'on' && !desk.voice?.supported) return p('voice: this browser has no speech synthesis.', 'red');
        desk.voice.set(v === 'on');
        p(v === 'on' ? 'voice on. JARVIS will read its answers aloud.' : 'voice off', 'green');
      },
    },
    quality: {
      desc: 'render quality: high|mid|low|auto',
      run([v]) {
        const s = useDesk.getState();
        if (!v) {
          const gpu = desk.gpu?.gpu ? ` · ${desk.gpu.gpu}` : '';
          return p([[{ t: 'quality ', c: 'dim' }, { t: s.quality, c: 'accent' }, { t: ` (${s.qualityMode === 'auto' ? 'auto' : 'pinned'}) · ${desk.dpr ?? 1}x${gpu}`, c: 'dim' }], [{ t: 'usage: ', c: 'dim' }, ...hint('quality high'), { t: ' | mid | low | auto', c: 'dim' }]]);
        }
        if (!['high', 'mid', 'low', 'auto'].includes(v)) return p([[{ t: 'usage: ', c: 'dim' }, ...hint('quality high'), { t: ' | mid | low | auto', c: 'dim' }]]);
        s.setQualityMode(v);
        p(v === 'auto' ? 'quality auto: picked for this GPU, adjusted as it runs' : `quality pinned to ${v}`, 'green');
      },
    },
    sound: {
      desc: 'sound on|off',
      run([v]) {
        if (v !== 'on' && v !== 'off') return p([[{ t: 'usage: ', c: 'dim' }, ...hint('sound on'), { t: ' | ', c: 'dim' }, ...hint('sound off')]]);
        act.setSound(v === 'on');
        p(`sound ${v}`, 'green');
      },
    },
    lights: {
      desc: 'lights on|off',
      run([v]) {
        if (v !== 'on' && v !== 'off') return p([[{ t: 'usage: ', c: 'dim' }, ...hint('lights on'), { t: ' | ', c: 'dim' }, ...hint('lights off')]]);
        act.setLights(v === 'on');
        p(`lights ${v}`, 'green');
      },
    },
    tidy: { desc: 'put everything back', run() { act.tidy(); p('tidied the desk.', 'green'); } },
    // The screen starts over at the banner, so there's nothing to print after.
    reset: { desc: 'reset the whole desk', run() { act.reset(); } },
    achievements: {
      desc: 'what you have found',
      run() {
        const all = act.achievements();
        const found = all.filter((a) => a.found).length;
        p([[{ t: `achievements  ${found}/${all.length}`, c: 'white', b: true }]]);
        all.forEach((a) => p([{ t: a.found ? '  ✓ ' : '  · ', c: a.found ? 'green' : 'dim' }, { t: a.found ? a.name : '???', c: a.found ? 'fg' : 'dim' }, ...(a.found ? [{ t: `  ${a.hint}`, c: 'dim' }] : [])]));
      },
    },
    credits: { desc: 'who made what', run() { p(formatDoc(act.credits())); } },
    exit: { desc: 'back to the site', run() { lockVault({ quiet: true }); p('logout', 'dim'); setTimeout(() => act.exit(), 350); } },
  };

  // Easter eggs register here (phase 5) without showing up in `help`.
  const hidden = {};

  function suggest(word) {
    let best = null;
    for (const name of [...Object.keys(cmds), ...Object.keys(hidden)]) {
      const d = levenshtein(word, name);
      if (d <= (name.length > 4 ? 2 : 1) && (!best || d < best.d)) best = { d, name };
    }
    return best?.name;
  }

  return {
    cmds,
    hidden,
    names: () => Object.keys(cmds),
    run(lineText) {
      const raw = lineText.trim();
      if (!raw) return null;
      const words = tokenize(raw);
      const name = words[0].toLowerCase();
      const special = Object.entries(hidden).find(([, h]) => h.match?.(raw));
      if (special) return special[1].run(words.slice(1), raw);
      // Own properties only: `constructor` or `__proto__` must not reach Object.prototype.
      if (Object.hasOwn(cmds, name)) return cmds[name].run(words.slice(1), raw);
      if (Object.hasOwn(hidden, name)) return hidden[name].run(words.slice(1), raw);
      // A near-miss on a short command line is probably a typo; anything else is a question.
      const guess = words.length <= 2 ? suggest(name) : null;
      if (guess) return p([[{ t: `${name}: command not found. Did you mean `, c: 'dim' }, ...hint(guess), { t: '?', c: 'dim' }]]);
      // A single word might be the secret word for the notes; it is never sent to JARVIS until that is ruled out.
      return attemptVault(raw, shell).then((opened) => (opened ? undefined : act.ask(raw)));
    },
    complete(input) {
      const words = tokenize(input);
      const trailing = /\s$/.test(input);
      if (!words.length) return [];
      if (words.length <= 1 && !trailing) {
        const stem = (words[0] || '').toLowerCase();
        return Object.keys(cmds).filter((n) => n.startsWith(stem)).map((n) => `${n} `);
      }
      const cmd = words[0].toLowerCase();
      const arg = trailing ? '' : words[words.length - 1];
      const head = input.slice(0, input.length - arg.length);
      let options = [];
      if (['cd', 'ls', 'cat'].includes(cmd)) options = completions(arg, shell.cwd).filter((o) => cmd !== 'cd' || o.endsWith('/'));
      else if (cmd === 'open') options = [...new Set([...DESK_OBJECTS.map((o) => o.id), ...ITEM_SLUGS, 'linkedin', 'github', 'email'])].filter((o) => o.startsWith(arg.toLowerCase()));
      else if (cmd === 'sound' || cmd === 'lights' || cmd === 'voice') options = ['on', 'off'].filter((o) => o.startsWith(arg));
      else if (cmd === 'quality') options = ['high', 'mid', 'low', 'auto'].filter((o) => o.startsWith(arg));
      return options.map((o) => head + o + (o.endsWith('/') ? '' : ' '));
    },
  };
}
