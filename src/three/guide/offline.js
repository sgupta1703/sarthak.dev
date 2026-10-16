import { ABOUT, AWARDS, CERTS, CONTACT, EDUCATION, EXPERIENCE, PROFILE, PROJECTS, SKILLS } from '../../content/portfolio.js';
import { objectForContent } from '../../content/desk.js';

/* JARVIS without a network: keyword matching over the content file. It only
   ever says what's in portfolio.js; when nothing matches, it says so and
   points to Sarthak's email. Answers stay under ~80 words and may carry one
   desk action (focus an object or open an item), like the real guide. */

const STOP = new Set('a an the is are was were be been of in on at to for and or but with about what whats which who whom how did does do you your his he him sarthak sarthaks tell me more anything something any some can could would please i im my its it this that there their they show see me get give know about like work worked working on'.split(' '));
const strip = (s) => s.replace(/\*\*/g, '');
const words = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').split(/[^a-z0-9+#.]+/).filter((w) => w && !STOP.has(w));

function clamp(text, max = 80) {
  const w = text.split(/\s+/);
  return w.length <= max ? text : `${w.slice(0, max).join(' ')}…`;
}

function firstSentence(s) {
  const t = strip(s);
  const m = t.match(/^(.+?[.!?])(\s|$)/);
  return m ? m[1] : t;
}

function docs() {
  const out = [];
  for (const e of EXPERIENCE) {
    out.push({
      kind: 'experience', id: e.id, object: objectForContent('experience', e.id),
      keys: [...words(`${e.org} ${e.orgShort || ''} ${e.id}`), ...words(e.role)],
      body: words(`${e.headline} ${e.bullets.join(' ')} ${e.stack.join(' ')}`),
      answer: clamp(`${e.role} at ${e.org} (${e.period}, ${e.location}). ${firstSentence(e.bullets[0])}${e.bullets[1] ? ` ${firstSentence(e.bullets[1])}` : ''}`),
    });
  }
  for (const p of PROJECTS) {
    out.push({
      kind: 'project', id: p.id, object: 'corkboard',
      keys: words(`${p.name} ${p.id}`),
      body: words(`${p.desc} ${p.bullets.join(' ')} ${p.stack.join(' ')}`),
      answer: clamp(`${p.name} (${p.period})${p.award ? `, ${p.award}` : ''}: ${strip(p.desc)} Built with ${p.stack.slice(0, 5).join(', ')}.`),
    });
  }
  out.push({
    kind: 'education', id: 'education', object: 'books',
    keys: words('education school university college study studying degree minor major coursework courses classes uf gpa graduate graduation'),
    body: words(`${EDUCATION.school} ${EDUCATION.degree} ${EDUCATION.minor} ${EDUCATION.coursework.join(' ')} ${CERTS.map((c) => c.name).join(' ')}`),
    answer: clamp(`${ABOUT.lead} Coursework includes ${EDUCATION.coursework.slice(0, 4).join(', ')} and more. Expected ${EDUCATION.period.split('–').pop().trim()}.`),
  });
  out.push({
    kind: 'certs', id: 'education', object: 'books',
    keys: words('certification certifications certified certs aws nvidia dli'),
    body: words(CERTS.map((c) => `${c.name} ${c.provider}`).join(' ')),
    answer: clamp(`Certifications: ${CERTS.map((c) => `${c.name} (${c.provider})`).join('; ')}.`),
  });
  out.push({
    kind: 'skills', id: 'skills', object: 'keyboard',
    keys: words('skills skill languages language tools stack technologies tech frameworks programming'),
    body: words(SKILLS.map((g) => `${g.group} ${g.items.join(' ')}`).join(' ')),
    answer: clamp(SKILLS.map((g) => `${g.group}: ${g.items.slice(0, 6).join(', ')}`).join('. ') + '.'),
  });
  out.push({
    kind: 'awards', id: 'awards', object: 'trophy',
    keys: words('awards award won win wins prize recognition competition competitions hackathon talk talks presentation'),
    body: words(AWARDS.map((a) => `${a.title} ${a.event} ${a.note}`).join(' ')),
    answer: clamp(AWARDS.map((a) => `${a.title} at ${a.event} (${a.date})`).join('; ') + '.'),
  });
  out.push({
    kind: 'contact', id: 'contact', object: 'sticky',
    keys: words('contact email reach hire hiring touch message linkedin github connect talk'),
    body: [],
    answer: clamp(`${CONTACT.blurb} Email ${PROFILE.email}, or find him on LinkedIn (${PROFILE.linkedinLabel}) and GitHub (@${PROFILE.githubUser}).`),
  });
  out.push({
    kind: 'resume', id: 'resume', object: 'notebook',
    keys: words('resume résumé cv pdf'),
    body: [],
    answer: `The résumé is the notebook on the right of the desk, updated ${PROFILE.resumeUpdated}. Opening it now.`,
    tool: { name: 'open_item', id: 'resume' },
  });
  out.push({
    kind: 'about', id: 'about', object: 'monitor',
    keys: words('about who background yourself bio introduce introduction hobbies hobby free time tennis pickleball'),
    body: words(`${ABOUT.lead} ${ABOUT.body} ${ABOUT.offClock}`),
    answer: clamp(`${ABOUT.lead.replace(/^I’m/, `${PROFILE.name} is`)} ${ABOUT.offClock.replace(/you’ll find me/, 'you’ll find him')}`),
  });
  return out;
}

const DOCS = docs();

const GREETING = /^(hi|hey|hello|yo|sup|hiya|good (morning|evening|night|afternoon))\b/i;
const SELF = /\b(who|what) are you\b|\byour name\b|\bare you (real|ai|a bot|human)\b/i;
const LIST_PROJECTS = /\b(projects?|built|build|portfolio)\b/i;
const LIST_WORK = /\b(experience|jobs?|internships?|worked|career|roles?)\b/i;
const SHOW = /\b(show|open|where|see|look|take me|go to|find|point|fly)\b/i;

export function offlineAnswer(question) {
  const q = question.trim();
  if (GREETING.test(q) && q.split(/\s+/).length <= 4) {
    return { text: `Hi. I'm JARVIS, the assistant living on this desk. Ask me about Sarthak's work, projects, research or how to reach him, or try \`projects\`.` };
  }
  if (SELF.test(q)) {
    return { text: `I'm JARVIS, a small guide for this desk, named after one of Sarthak's projects (his real JARVIS is a local voice assistant). I only know what's in his portfolio.` };
  }
  const qw = words(q);
  const scored = DOCS.map((d) => {
    let s = 0;
    for (const w of qw) {
      if (d.keys.includes(w)) s += 3;
      else if (d.keys.some((k) => k.length > 3 && (k.startsWith(w) || w.startsWith(k)))) s += 2;
      if (d.body.includes(w)) s += 1;
    }
    return { d, s };
  }).sort((a, b) => b.s - a.s);
  const best = scored[0];
  if (!best || best.s < 2) {
    if (LIST_PROJECTS.test(q)) return { text: `He has built ${PROJECTS.length} projects: ${PROJECTS.map((p) => p.name).join(', ')}. They're pinned on the corkboard.`, tool: { name: 'focus_object', id: 'corkboard' } };
    if (LIST_WORK.test(q)) return { text: clamp(`Roles: ${EXPERIENCE.map((e) => `${e.role} at ${e.orgShort || e.org}`).join('; ')}.`), tool: { name: 'focus_object', id: 'monitor' } };
    return { text: `I don't have that on file. Sarthak can answer directly: ${PROFILE.email}.`, unknown: true };
  }
  const { d } = best;
  // Only move the camera when they asked to see something; otherwise point the way.
  const visual = SHOW.test(q);
  const tool = d.tool || (!visual ? null : d.kind === 'project' ? { name: 'open_item', id: d.id } : d.object ? { name: 'focus_object', id: d.object } : null);
  return { text: d.answer, tool, where: !visual && d.object ? d.object : null };
}
