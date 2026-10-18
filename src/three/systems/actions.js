import { EXPERIENCE, PROFILE, PROJECTS } from '../../content/portfolio.js';
import { DESK_OBJECTS, ITEM_SLUGS, objectForContent } from '../../content/desk.js';
import credits from '../../../ASSETS.md?raw';
import { ask as askGuide } from '../guide';
import { desk, useDesk } from '../store';

/* Everything the terminal, palette, hotspots and the guide can do to the
   desk, in one place. Phase-specific systems fill in desk.openPanel etc. */

const ALLOWED_LINKS = new Set([PROFILE.linkedin, PROFILE.github, `mailto:${PROFILE.email}`, PROFILE.resume, ...EXPERIENCE.filter((e) => e.url).map((e) => e.url)]);

export function itemTarget(slug) {
  if (PROJECTS.some((p) => p.id === slug)) return { object: 'corkboard', panel: { kind: 'project', id: slug } };
  const exp = EXPERIENCE.find((e) => e.id === slug);
  if (exp) return { object: objectForContent('experience', slug), panel: { kind: 'experience', id: slug } };
  const kinds = { education: 'education', awards: 'awards', skills: 'skills', resume: 'resume', contact: 'contact', about: 'about' };
  if (kinds[slug]) return { object: objectForContent(slug) || 'monitor', panel: { kind: kinds[slug], id: slug } };
  return null;
}

export const actions = {
  focus(id) {
    if (!DESK_OBJECTS.some((o) => o.id === id)) return false;
    desk.activate ? desk.activate(id) : desk.focus(id);
    return true;
  },
  openItem(slug) {
    if (!ITEM_SLUGS.includes(slug)) return false;
    const target = itemTarget(slug);
    if (!target) return false;
    if (desk.openItem) desk.openItem(slug, target);
    else desk.focus(target.object);
    return true;
  },
  openLink(url) {
    if (!ALLOWED_LINKS.has(url)) return false;
    if (url.startsWith('mailto:')) window.location.href = url;
    else window.open(url, '_blank', 'noopener,noreferrer');
    return true;
  },
  setSound(on) { useDesk.getState().setSound(on); },
  setLights(on) { useDesk.setState({ lights: on }); desk.onLights?.(on); },
  tidy() { desk.physics?.tidy(); },
  // Everything back where it started: toys (wherever they were thrown) and
  // paper balls, the lamp, the mouse, the lights, the monitor (back to its
  // banner, with any answer or spoken reply stopped) and the camera at the
  // overview. Sound and quality settings, achievements and the terminal's
  // command history stay.
  reset() {
    desk.cancelPending?.();
    desk.closeDetail?.();
    // A tear or grab made while physics was still loading would otherwise run
    // as soon as it arrives, after the reset.
    if (desk.toys) desk.toys.pending = null;
    desk.physics?.tidy?.();
    desk.mouse?.reset();
    desk.voice?.stop();
    desk.keyboard?.releaseAll();
    desk.terminal?.reset();
    const { lights, focus } = useDesk.getState();
    useDesk.setState({ lampPose: null, lamp: true, party: false, subSpin: false });
    if (!lights) actions.setLights(true);
    // At the overview, focusing it again undoes any orbit; the camera skips
    // the flight when it's already in place.
    if (focus !== 'overview') desk.back?.();
    else desk.focus?.('overview');
    desk.hint?.('Desk reset.');
  },
  exit() { desk.bridge?.requestExit(); },
  achievements() { return desk.achievementList?.() || []; },
  credits() {
    // ASSETS.md, with its tables flattened for the terminal.
    return credits.split('\n')
      .filter((l) => !/^\|\s*-/.test(l) && !/^\| File/.test(l))
      .map((l) => (l.startsWith('|') ? `- ${l.split('|').map((c) => c.trim()).filter(Boolean).slice(1, 3).join(', ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')}` : l.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)').replace(/`/g, '')))
      .join('\n');
  },
  async ask(question, shell = desk.terminal?.shell) {
    if (!shell) return;
    const stream = shell.stream();
    const run = (tool) => {
      if (stream.cancelled) return;
      if (tool.name === 'focus_object') actions.focus(tool.id);
      else if (tool.name === 'open_item') actions.openItem(tool.id);
      else if (tool.name === 'open_link') actions.openLink(tool.url || tool.id);
    };
    try {
      const answer = await askGuide(question, { onText: (t) => { if (!stream.cancelled) stream.push(t); }, onTool: run, cancelled: () => stream.cancelled });
      if (answer?.text && !stream.cancelled) desk.voice?.speak(answer.text);
    } finally {
      stream.end();
    }
  },
};
