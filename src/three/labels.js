import { EXPERIENCE } from '../content/portfolio.js';
import { DESK_OBJECTS } from '../content/desk.js';

/* What each desk object stands for, in words from the content file. */
export function describe(id) {
  const o = DESK_OBJECTS.find((x) => x.id === id);
  if (!o) return { name: id, about: '' };
  const { kind, id: ref } = o.opens;
  const exp = kind === 'experience' ? EXPERIENCE.find((e) => e.id === ref) : null;
  const about = exp ? exp.orgShort || exp.org : {
    terminal: 'Terminal', keyboard: 'Skills', projects: 'Projects', education: 'Education & certifications', awards: 'Awards',
    resume: 'Résumé', contact: 'Contact', sound: 'Sound on / off', lamp: 'Lamp on / off', window: 'Look outside',
    clock: 'Your local time', poster: 'Max Verstappen',
  }[kind] || '';
  return { name: o.name, about, exp };
}
