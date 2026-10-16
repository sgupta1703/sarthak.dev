import { ABOUT, AWARDS, CERTS, CONTACT, EDUCATION, EXPERIENCE, PROFILE, PROJECTS, SKILLS } from '../../content/portfolio.js';

/* The terminal's filesystem, generated from the content file:
   ~/about.md, contact.md, education.md, skills.md, awards.md, resume.pdf,
   ~/projects/<id>.md, ~/experience/<id>.md, ~/research/<id>.md.
   Files are markdown-ish strings; format.js colors them. */

export const HOME = '/home/sarthak';
export const isResearch = (e) => /research/i.test(e.role);

const strip = (s) => s.replace(/\*\*/g, '');

function experienceDoc(e) {
  return [
    `# ${e.org}`,
    `${e.role} · ${e.period} · ${e.location}`,
    e.url ? `link: ${e.url}` : null,
    '',
    `> ${e.headline}`,
    '',
    ...e.bullets.map((b) => `- ${b}`),
    e.stats ? '' : null,
    ...(e.stats || []).map((s) => `* ${s.text || `${s.value.toLocaleString('en-US')}${s.suffix || ''}`} ${s.label}`),
    '',
    `stack: ${e.stack.join(', ')}`,
  ].filter((l) => l !== null).join('\n');
}

function projectDoc(p) {
  return [
    `# ${p.name}`,
    `${p.period}${p.award ? ` · ★ ${p.award}` : ''}`,
    '',
    p.desc,
    '',
    ...p.bullets.map((b) => `- ${b}`),
    '',
    `stack: ${p.stack.join(', ')}`,
  ].join('\n');
}

function build() {
  const files = new Map();
  const dirs = new Map([[HOME, []]]);
  const add = (path, content, meta = {}) => {
    files.set(path, { content, ...meta });
    const dir = path.slice(0, path.lastIndexOf('/'));
    if (!dirs.has(dir)) { dirs.set(dir, []); dirs.get(HOME).push(dir.slice(HOME.length + 1)); }
    dirs.get(dir).push(path.slice(dir.length + 1));
  };
  add(`${HOME}/about.md`, [`# ${PROFILE.name}`, `> ${PROFILE.headline}`, '', ABOUT.lead, '', ABOUT.body, '', ABOUT.offClock].join('\n'), { item: 'about' });
  add(`${HOME}/education.md`, [
    `# ${EDUCATION.school}`,
    `${EDUCATION.degree} · minor in ${EDUCATION.minor} · ${EDUCATION.period}`,
    '',
    'coursework:',
    ...EDUCATION.coursework.map((c) => `- ${c}`),
    '',
    'certifications:',
    ...CERTS.map((c) => `- ${c.name} (${c.provider})`),
  ].join('\n'), { item: 'education' });
  add(`${HOME}/skills.md`, ['# Skills', '', ...SKILLS.map((g) => `- **${g.group}**: ${g.items.join(', ')}`)].join('\n'), { item: 'skills' });
  add(`${HOME}/awards.md`, ['# Awards & presentations', '', ...AWARDS.map((a) => `- **${a.title}** · ${a.event} (${a.date}): ${a.note}`)].join('\n'), { item: 'awards' });
  add(`${HOME}/contact.md`, ['# Contact', `> ${CONTACT.title}`, '', CONTACT.blurb, '', `email: ${PROFILE.email}`, `linkedin: ${PROFILE.linkedin}`, `github: ${PROFILE.github}`].join('\n'), { item: 'contact' });
  add(`${HOME}/resume.pdf`, null, { item: 'resume', binary: true });
  for (const e of EXPERIENCE) add(`${HOME}/${isResearch(e) ? 'research' : 'experience'}/${e.id}.md`, experienceDoc(e), { item: e.id });
  for (const p of PROJECTS) add(`${HOME}/projects/${p.id}.md`, projectDoc(p), { item: p.id });
  for (const [, list] of dirs) list.sort();
  return { files, dirs };
}

export const VFS = build();

/* Resolve a path against cwd: ~, .., ., absolute and relative. */
export function resolve(path = '', cwd = HOME) {
  let p = path.trim();
  if (!p || p === '~') return HOME;
  if (p.startsWith('~/')) p = `${HOME}/${p.slice(2)}`;
  else if (!p.startsWith('/')) p = `${cwd}/${p}`;
  const parts = [];
  for (const seg of p.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop(); else parts.push(seg);
  }
  return `/${parts.join('/')}`;
}

export const isDir = (path) => VFS.dirs.has(path) || path === '/' || path === '/home';
export const isFile = (path) => VFS.files.has(path);
export const pretty = (path) => (path.startsWith(HOME) ? `~${path.slice(HOME.length)}` : path);

export function list(path) {
  if (path === '/') return ['home/'];
  if (path === '/home') return ['sarthak/'];
  return (VFS.dirs.get(path) || []).map((name) => (VFS.dirs.has(`${path}/${name}`) ? `${name}/` : name));
}

/* Every path the shell can complete, relative to cwd. */
export function completions(prefix, cwd) {
  const slash = prefix.lastIndexOf('/');
  const base = slash >= 0 ? prefix.slice(0, slash + 1) : '';
  const dir = resolve(base || '.', cwd);
  const stem = prefix.slice(slash + 1);
  return list(dir).filter((n) => n.startsWith(stem)).map((n) => base + n);
}

export { strip };
