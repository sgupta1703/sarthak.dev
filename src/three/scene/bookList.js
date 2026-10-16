import { CERTS, EDUCATION } from '../../content/portfolio.js';

/* The book stack groups the résumé's coursework into a few volumes. Courses
   are sorted by keyword, so new ones land on the right book automatically;
   anything unmatched goes to "Coursework". */
const GROUPS = [
  { id: 'algorithms', title: 'Algorithms', match: /algorithm|data structure/i, color: '#24435f' },
  { id: 'systems', title: 'Systems', match: /system|organization|network|compiler/i, color: '#5e2a26' },
  { id: 'math', title: 'Mathematics', match: /algebra|calculus|statistic|discrete|probability/i, color: '#2f5a44' },
];

export function bookList() {
  const left = [...EDUCATION.coursework];
  const take = (re) => left.filter((c) => re.test(c)).map((c) => { left.splice(left.indexOf(c), 1); return c; });
  const books = GROUPS.map((g) => ({ ...g, kind: 'courses', items: take(g.match) })).filter((b) => b.items.length);
  if (left.length) books.push({ id: 'coursework', title: 'Coursework', color: '#4a4f5a', kind: 'courses', items: left });
  books.push({ id: 'minor', title: EDUCATION.minor, color: '#b08a3e', kind: 'minor', items: [`Minor in ${EDUCATION.minor}`] });
  books.push({ id: 'certs', title: 'Certifications', color: '#3b3f6e', kind: 'certs', items: CERTS.map((c) => `${c.name} (${c.provider})`) });
  return books;
}
