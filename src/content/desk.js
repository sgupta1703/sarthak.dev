/* ─── The 3D desk's objects ──────────────────────────────────────────────────
   Plain data shared by the 3D scene, the terminal (`open <thing>`) and the
   JARVIS guide's server-side allowlist. Each object names the content it
   opens; titles and copy always come from portfolio.js.

   opens.kind: experience | projects | education | awards | resume | contact
               | terminal | sound | lamp | window | keyboard | clock | poster */
import { EXPERIENCE, PROJECTS } from './portfolio.js';

export const DESK_OBJECTS = [
  { id: 'monitor', name: 'Monitor', opens: { kind: 'terminal' }, aliases: ['terminal', 'screen', 'computer', 'pc'] },
  { id: 'keyboard', name: 'Keyboard', opens: { kind: 'keyboard' }, aliases: ['keys', 'typing'] },
  { id: 'clock', name: 'Desk clock', opens: { kind: 'clock' }, aliases: ['time', 'digital clock'] },
  { id: 'phone', name: 'Phone', opens: { kind: 'experience', id: 'qualcomm' }, aliases: ['qualcomm', 'snapdragon', 'on-device', 'voice'] },
  { id: 'laptop', name: 'Laptop', opens: { kind: 'experience', id: 'lingua' }, aliases: ['lingua', 'lms', 'deo'] },
  { id: 'devboard', name: 'Radio board', opens: { kind: 'experience', id: 'edgeai' }, aliases: ['edgeai', 'edge ai', 'radio', 'sdr', 'hil', 'dev board', 'research'] },
  { id: 'shelf', name: 'SubjuGator', opens: { kind: 'experience', id: 'mil' }, aliases: ['subjugator', 'sub', 'submarine', 'robot', 'robosub', 'mil', 'machine intelligence lab'] },
  { id: 'filmreel', name: 'Film reel', opens: { kind: 'experience', id: 'verg' }, aliases: ['verg', 'video', 'film', 'air force', 'comfyui'] },
  { id: 'rolodex', name: 'Rolodex', opens: { kind: 'experience', id: 'fci' }, aliases: ['fci', 'directory', 'langchain', 'nonprofit'] },
  { id: 'trophy', name: 'Trophy', opens: { kind: 'awards' }, aliases: ['awards', 'award', 'recognition', 'prize'] },
  { id: 'corkboard', name: 'Corkboard', opens: { kind: 'projects' }, aliases: ['projects', 'cards', 'board'] },
  { id: 'poster', name: 'F1 poster', opens: { kind: 'poster' }, aliases: ['f1', 'formula 1', 'formula one', 'verstappen', 'max verstappen', 'red bull'] },
  { id: 'books', name: 'Books', opens: { kind: 'education' }, aliases: ['education', 'coursework', 'courses', 'certifications', 'certs', 'school', 'uf', 'minor'] },
  { id: 'notebook', name: 'Notebook', opens: { kind: 'resume' }, aliases: ['resume', 'résumé', 'cv', 'pdf'] },
  { id: 'sticky', name: 'Sticky note', opens: { kind: 'contact' }, aliases: ['contact', 'email', 'socials', 'linkedin', 'github', 'note'] },
  { id: 'headphones', name: 'Headphones', opens: { kind: 'sound' }, aliases: ['sound', 'audio', 'music'] },
  { id: 'lamp', name: 'Desk lamp', opens: { kind: 'lamp' }, aliases: ['light', 'lights'] },
  { id: 'window', name: 'Window', opens: { kind: 'window' }, aliases: ['rain', 'outside', 'city', 'sky'] },
];

export const DESK_OBJECT_IDS = DESK_OBJECTS.map((o) => o.id);

/* The object that holds a piece of content, so `open qualcomm` or a JARVIS
   answer about Lingua can fly the camera to the right place. */
export function objectForContent(kind, id) {
  if (kind === 'project') return 'corkboard';
  return DESK_OBJECTS.find((o) => o.opens.kind === kind && (o.opens.id ?? null) === (id ?? null))?.id
    ?? DESK_OBJECTS.find((o) => o.opens.kind === kind)?.id
    ?? null;
}

/* Everything `open <slug>` and the guide's open_item tool may name. */
export const ITEM_SLUGS = [
  ...EXPERIENCE.map((e) => e.id),
  ...PROJECTS.map((p) => p.id),
  'education', 'awards', 'skills', 'resume', 'contact', 'about',
];
