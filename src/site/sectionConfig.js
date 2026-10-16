import { EXPERIENCE } from './data';

/* Page order. Each section holds one cloud shape while centered.
   `chapter` is the section's one name: the nav, the command menu and the
   section kickers all use it.
   anchor 'top' sections are tall flow sections that scroll from their top
   edge and keep their backdrop shape for most of their length. */
export const SECTIONS = [
  { id: 'top', shape: 'name', chapter: 'Intro' },
  { id: 'about', shape: 'portrait', chapter: 'About' },
  ...EXPERIENCE.map((e, i) => ({ id: e.id, shape: e.shape, chapter: 'Experience', side: i % 2 ? 'left' : 'right' })),
  { id: 'projects', shape: 'galaxy', chapter: 'Projects', anchor: 'top' },
  { id: 'stage', shape: 'galaxy', chapter: 'Recognition' },
  { id: 'skills', shape: 'galaxyDim', chapter: 'Skills', anchor: 'top' },
  { id: 'resume', shape: 'galaxy', chapter: 'Résumé', anchor: 'top' },
  { id: 'contact', shape: 'hello', chapter: 'Contact' },
];
