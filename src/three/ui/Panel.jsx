import { useCallback, useEffect, useRef, useState } from 'react';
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

// A quiet, dot-separated line: the stack, coursework, a skill group.
function Chips({ items }) {
  return <ul className="desk-chips">{items.map((t) => <li key={t}>{t}</li>)}</ul>;
}

function Experience({ id }) {
  const e = EXPERIENCE.find((x) => x.id === id);
  if (!e) return null;
  return (
    <>
      <p className="desk-kicker">{/research/i.test(e.role) ? 'Research' : 'Experience'}</p>
      <h2>{e.url ? <a href={e.url} {...ext}>{e.org}<span className="desk-ext" aria-hidden="true"> ↗</span></a> : e.org}</h2>
      <p className="desk-role">{e.role}</p>
      <p className="desk-meta">{e.period} · {e.location}</p>
      <p className="desk-lead">{e.headline}</p>
      {/* The numbers first: they're what a skim takes away. */}
      {e.stats && <dl className="desk-stats">{e.stats.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.text || `${s.value.toLocaleString('en-US')}${s.suffix || ''}`}</dd></div>)}</dl>}
      <ul className="desk-bullets">{e.bullets.map((b, i) => <li key={i}><Rich text={b} /></li>)}</ul>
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
      <p className="desk-role">{EDUCATION.degree}</p>
      <p className="desk-meta">Minor in {EDUCATION.minor} · {EDUCATION.period}</p>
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
      {/* "RoboSub 2025 · 2025": skip a date the event's name already carries. */}
      <ul className="desk-awards">{AWARDS.map((a) => <li key={a.event}><b>{a.title}</b><span>{a.event}{a.event.includes(a.date) ? '' : ` · ${a.date}`}</span><small>{a.note}</small></li>)}</ul>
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

const SHEET = '(max-width: 760px)';
const EASE = [0.22, 1, 0.36, 1];

function useSheet() {
  const [sheet, setSheet] = useState(() => window.matchMedia(SHEET).matches);
  useEffect(() => {
    const query = window.matchMedia(SHEET);
    const change = () => setSheet(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return sheet;
}

/* Long entries scroll without a scrollbar; the edge with more beyond it
   fades out instead. Set on the element directly, so scrolling never
   re-renders the panel. */
function edgeFade(el) {
  if (!el) return undefined;
  const update = () => {
    el.dataset.above = el.scrollTop > 2;
    el.dataset.below = el.scrollTop + el.clientHeight < el.scrollHeight - 2;
  };
  update();
  el.addEventListener('scroll', update, { passive: true });
  const resize = new ResizeObserver(update);
  resize.observe(el);
  for (const child of el.children) resize.observe(child);
  return () => { el.removeEventListener('scroll', update); resize.disconnect(); };
}

/* Whether the last input was a pointer (click, tap) or the keyboard. */
let pointerInput = false;
function useInputModality() {
  useEffect(() => {
    const pointer = () => { pointerInput = true; };
    const key = () => { pointerInput = false; };
    window.addEventListener('pointerdown', pointer, true);
    window.addEventListener('keydown', key, true);
    return () => { window.removeEventListener('pointerdown', pointer, true); window.removeEventListener('keydown', key, true); };
  }, []);
}

/* The detail card beside (or, on phones, under) whatever you're looking at. */
export default function Panel() {
  const panel = useDesk((s) => s.panel);
  const reduced = useDesk((s) => s.reducedMotion);
  const sheet = useSheet();
  useInputModality();
  const closeRef = useRef(null);
  const panelRef = useRef(null);
  const returnFocus = useRef(null);
  const wasOpen = useRef(false);
  const View = panel && VIEWS[panel.kind];

  useEffect(() => {
    let frame = 0;
    if (panel) {
      if (!wasOpen.current) returnFocus.current = document.activeElement;
      wasOpen.current = true;
      // Focus moves into the dialog either way. From the keyboard it lands on
      // Close, with its ring; after a click or tap, on the card itself, so
      // there's no ring the visitor didn't ask for.
      if (!useDesk.getState().terminalFocused) {
        frame = requestAnimationFrame(() => (pointerInput ? panelRef.current : closeRef.current)?.focus({ preventScroll: true }));
      }
    } else if (wasOpen.current) {
      wasOpen.current = false;
      const active = document.activeElement;
      const previous = returnFocus.current;
      if (panelRef.current?.contains(active) || active === document.body) {
        frame = requestAnimationFrame(() => {
          const target = previous?.isConnected && previous !== document.body && !previous.disabled && !previous.closest('.desk-panel')
            ? previous : desk.root?.querySelector('[data-desk-overview]');
          target?.focus({ preventScroll: true });
        });
      }
      returnFocus.current = null;
    }
    return () => cancelAnimationFrame(frame);
  }, [panel]);

  // Slides in from the side it's docked to. No blur filter: animating one over
  // a backdrop blur costs frames. Switching objects crossfades in place, the
  // old card lifted out of the layout so the new one never shares its width.
  const axis = sheet ? 'y' : 'x';
  const motionProps = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1, transition: { duration: 0.15 } }, exit: { opacity: 0, transition: { duration: 0.12 } } }
    : {
        initial: { opacity: 0, [axis]: 14, scale: 0.985 },
        animate: { opacity: 1, x: 0, y: 0, scale: 1, transition: { duration: 0.36, ease: EASE } },
        exit: { opacity: 0, scale: 0.99, transition: { duration: 0.16, ease: 'easeOut' } },
      };
  const onClose = useCallback(() => desk.closeDetail(), []);

  return (
    <div className="desk-panel-frame">
      <AnimatePresence mode="popLayout">
        {View && (
          <Motion.aside
            ref={panelRef}
            key={`${panel.kind}-${panel.id}-${panel.book ?? ''}`}
            className="desk-panel"
            role="dialog"
            aria-label="Details"
            tabIndex={-1}
            {...motionProps}
            data-lenis-prevent
          >
            <button ref={closeRef} type="button" className="desk-panel-close" aria-label="Close details" onClick={onClose}>
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
                <path d="M2 2l8 8M10 2l-8 8" />
              </svg>
            </button>
            <div className="desk-panel-body" ref={edgeFade}><View {...panel} /></div>
          </Motion.aside>
        )}
      </AnimatePresence>
    </div>
  );
}
