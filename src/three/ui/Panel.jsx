import { useEffect, useRef } from 'react';
import { AnimatePresence, motion as Motion } from 'framer-motion';
import { ABOUT, AWARDS, CERTS, CONTACT, EDUCATION, EXPERIENCE, PROFILE, PROJECTS, SKILLS } from '../../content/portfolio.js';
import { Rich } from '../../site/components/Text';
import { bookList } from '../scene/bookList';
import { desk, useDesk } from '../store';

const ext = { target: '_blank', rel: 'noopener noreferrer' };

async function copyEmail() {
  try {
    await navigator.clipboard.writeText(PROFILE.email);
    desk.hint?.('Email copied.');
  } catch {
    desk.hint?.(PROFILE.email);
  }
}

function Chips({ items }) {
  return <ul className="desk-chips">{items.map((t) => <li key={t}>{t}</li>)}</ul>;
}

function Experience({ id }) {
  const e = EXPERIENCE.find((x) => x.id === id);
  if (!e) return null;
  return (
    <>
      <p className="desk-kicker">{/research/i.test(e.role) ? 'Research' : 'Experience'}</p>
      <h2>{e.url ? <a href={e.url} {...ext}>{e.org} ↗</a> : e.org}</h2>
      <p className="desk-meta">{e.role} · {e.period} · {e.location}</p>
      <p className="desk-lead">{e.headline}</p>
      <ul className="desk-bullets">{e.bullets.map((b, i) => <li key={i}><Rich text={b} /></li>)}</ul>
      {e.stats && <dl className="desk-stats">{e.stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.text || `${s.value.toLocaleString('en-US')}${s.suffix || ''}`}</dd></div>)}</dl>}
      <Chips items={e.stack} />
    </>
  );
}

function Project({ id }) {
  const p = PROJECTS.find((x) => x.id === id);
  if (!p) return null;
  return (
    <>
      <p className="desk-kicker">Project{p.award ? ` · ★ ${p.award}` : ''}</p>
      <h2>{p.name}</h2>
      <p className="desk-meta">{p.period}</p>
      <p className="desk-lead">{p.desc}</p>
      <ul className="desk-bullets">{p.bullets.map((b) => <li key={b}>{b}</li>)}</ul>
      <Chips items={p.stack} />
      <p className="desk-links"><a href={PROFILE.github} {...ext}>More on GitHub ↗</a></p>
    </>
  );
}

function Education({ book }) {
  const books = bookList();
  const picked = book !== undefined && book !== null ? books[book] : null;
  if (picked) {
    return (
      <>
        <p className="desk-kicker">{picked.kind === 'certs' ? 'Certifications' : picked.kind === 'minor' ? 'Minor' : 'Coursework'}</p>
        <h2>{picked.title}</h2>
        <ul className="desk-bullets">{picked.items.map((i) => <li key={i}>{i}</li>)}</ul>
        <p className="desk-meta">{EDUCATION.degree} · {EDUCATION.school} · {EDUCATION.period}</p>
      </>
    );
  }
  return (
    <>
      <p className="desk-kicker">Education</p>
      <h2>{EDUCATION.school}</h2>
      <p className="desk-meta">{EDUCATION.degree} · minor in {EDUCATION.minor} · {EDUCATION.period}</p>
      <p className="desk-sub">Coursework</p>
      <Chips items={EDUCATION.coursework} />
      <p className="desk-sub">Certifications</p>
      <ul className="desk-bullets">{CERTS.map((c) => <li key={c.name}>{c.name} <span className="desk-dim">· {c.provider}</span></li>)}</ul>
      <p className="desk-hint">Pick a book from the stack.</p>
    </>
  );
}

function Awards() {
  return (
    <>
      <p className="desk-kicker">Recognition</p>
      <h2>Awards &amp; presentations</h2>
      <ul className="desk-awards">{AWARDS.map((a) => <li key={a.event}><b>{a.title}</b><span>{a.event} · {a.date}</span><small>{a.note}</small></li>)}</ul>
    </>
  );
}

function Skills() {
  return (
    <>
      <p className="desk-kicker">The toolbox</p>
      <h2>Skills</h2>
      {SKILLS.map((g) => <div key={g.group}><p className="desk-sub">{g.group}</p><Chips items={g.items} /></div>)}
      <p className="desk-hint">Type anything: the keys move.</p>
    </>
  );
}

function Resume() {
  const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 900px) and (hover: hover)').matches;
  return (
    <>
      <p className="desk-kicker">Résumé</p>
      <h2>{PROFILE.name}</h2>
      <p className="desk-meta">Updated {PROFILE.resumeUpdated}</p>
      {wide && <iframe className="desk-pdf" title="Résumé (PDF)" src={`${PROFILE.resume}#view=FitH&toolbar=0`} />}
      <p className="desk-actions">
        <a className="desk-btn" href={PROFILE.resume} {...ext}>Open PDF ↗</a>
        <a className="desk-btn" href={PROFILE.resume} download>Download</a>
      </p>
    </>
  );
}

function Contact() {
  return (
    <>
      <p className="desk-kicker">Contact</p>
      <h2>{CONTACT.title}</h2>
      <p className="desk-lead">{CONTACT.blurb}</p>
      <p className="desk-actions">
        <a className="desk-btn" href={`mailto:${PROFILE.email}`}>Email ↗</a>
        <button type="button" className="desk-btn" onClick={copyEmail}>Copy email</button>
        <a className="desk-btn" href={PROFILE.linkedin} {...ext}>LinkedIn ↗</a>
        <a className="desk-btn" href={PROFILE.github} {...ext}>GitHub ↗</a>
      </p>
      <p className="desk-meta">{PROFILE.email}</p>
    </>
  );
}

function About() {
  return (
    <>
      <p className="desk-kicker">About</p>
      <h2>{PROFILE.name}</h2>
      <p className="desk-lead">{ABOUT.lead}</p>
      <p>{ABOUT.body}</p>
      <p className="desk-dim">{ABOUT.offClock}</p>
    </>
  );
}

const VIEWS = { experience: Experience, project: Project, education: Education, awards: Awards, skills: Skills, resume: Resume, contact: Contact, about: About };

/* The detail card beside (or, on phones, under) whatever you're looking at. */
export default function Panel() {
  const panel = useDesk((s) => s.panel);
  const reduced = useDesk((s) => s.reducedMotion);
  const closeRef = useRef(null);
  const View = panel && VIEWS[panel.kind];

  useEffect(() => {
    if (panel && !useDesk.getState().terminalFocused) requestAnimationFrame(() => closeRef.current?.focus({ preventScroll: true }));
  }, [panel]);

  return (
    <AnimatePresence>
      {View && (
        <Motion.aside
          key={`${panel.kind}-${panel.id}-${panel.book ?? ''}`}
          className="desk-panel"
          role="dialog"
          aria-label="Details"
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: 24, filter: 'blur(6px)' }}
          animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, x: 16, filter: 'blur(4px)' }}
          transition={{ duration: reduced ? 0.15 : 0.38, ease: [0.22, 1, 0.36, 1] }}
          data-lenis-prevent
        >
          <button ref={closeRef} type="button" className="desk-panel-close" aria-label="Close details" onClick={() => desk.closeDetail()}>×</button>
          <div className="desk-panel-body"><View {...panel} /></div>
        </Motion.aside>
      )}
    </AnimatePresence>
  );
}
