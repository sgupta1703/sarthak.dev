import { Fragment, useEffect, useRef, useState } from 'react';
import { ABOUT, AWARDS, CERTS, CONTACT, EDUCATION, EXPERIENCE, HOME, PROFILE, PROJECTS, SKILLS } from '../content/portfolio.js';
import { DEFAULT, applyStyle, ensureFonts, fontKeys, styleProps } from './style';
import { Rich } from './components/Text';
import Toaster from './components/Toaster';
import Film, { Rest } from './film/Film';
import { jumpTo, startGlide } from './glide';
import View3DButton from '../three/View3DButton';
import View3DHost from '../three/View3DHost';
import './site.css';

/* The page, read from src/content/portfolio.js and laid out by a settings
   object (src/site/style.js). Two shapes: one column with every section, or,
   with `pages` on, a short home page plus work, projects and more pages on
   the hash (#work, #projects, #more). With `anim` on, pages fade out and
   rise in and links animate on hover; otherwise nothing moves.

   The Style Lab at /#lab renders this same component with live settings
   (`preview`), keeping its own route in memory. The 3D desk's snapshot looks
   for `header.nav` and `main.site-main`; View3DHost owns the desk. */

const external = { target: '_blank', rel: 'noopener' };
const PAGES = ['work', 'projects', 'more'];
const PAGE_LABELS = { work: 'Work', projects: 'Projects', more: 'More' };
const readHash = () => {
  const h = (typeof window !== 'undefined' ? window.location.hash : '').slice(1);
  return PAGES.includes(h) ? h : '';
};
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// The same numbers as mutex.nyc: out = fade 200ms; in = rise 50px over 500ms (cubic-out) after a 250ms pause.
const FADE_OUT = { duration: 200, easing: 'linear', fill: 'forwards' };
const FLY_IN = { duration: 500, delay: 250, easing: 'cubic-bezier(0.215, 0.61, 0.355, 1)', fill: 'backwards' };

function PageLink({ to, go, className, children }) {
  return <a href={to ? `#${to}` : '#'} className={className} onClick={go(to)}>{children}</a>;
}

/* When `id` changes, the old content stays as a ghost that fades out while
   the new content waits, then rises into place. On first mount the content
   rises in with no pause. */
function Transition({ id, on, rise = true, children }) {
  const prev = useRef({ id, children });
  const [ghost, setGhost] = useState(null);
  const ghostRef = useRef(null);
  const liveRef = useRef(null);
  const first = useRef(true);
  // Effects run in order: the first still sees the previous page when the id changes.
  useEffect(() => {
    if (prev.current.id !== id && on) setGhost(prev.current);
  }, [id, on]);
  useEffect(() => {
    prev.current = { id, children };
  });
  useEffect(() => {
    const el = liveRef.current;
    const delay = first.current ? 0 : FLY_IN.delay;
    first.current = false;
    // The film brings itself in.
    if (!el || !on || !rise) return undefined;
    const a = el.animate(
      [{ opacity: 0, transform: 'translateY(50px)' }, { opacity: 1, transform: 'translateY(0)' }],
      { ...FLY_IN, delay },
    );
    return () => a.cancel();
  }, [id, on, rise]);
  useEffect(() => {
    if (!ghost) return undefined;
    const el = ghostRef.current;
    if (!el) { setGhost(null); return undefined; }
    const a = el.animate([{ opacity: 1 }, { opacity: 0 }], FADE_OUT);
    a.onfinish = () => setGhost(null);
    return () => a.cancel();
  }, [ghost]);
  return (
    <div className="page-stage">
      {ghost && <div ref={ghostRef} className="page-ghost" inert aria-hidden="true">{ghost.children}</div>}
      <div key={id} ref={liveRef} className="page">{children}</div>
    </div>
  );
}

function Links({ s, list = false, with3d = false }) {
  return (
    <ul className={`links${list ? ' list' : ''}`}>
      <li><a href={`mailto:${PROFILE.email}`}>{PROFILE.email}</a></li>
      <li><a href={PROFILE.github} {...external}>GitHub</a></li>
      <li><a href={PROFILE.linkedin} {...external}>LinkedIn</a></li>
      <li><a href={PROFILE.resume} {...external}>Résumé</a></li>
      {with3d && (s.nav === 'none' || s.pages) && <li><View3DButton /></li>}
    </ul>
  );
}

/* Where else to find Sarthak, and the way into the 3D desk. */
function Elsewhere({ className = '' }) {
  return (
    <nav className={`links ${className}`.trim()} aria-label="Contact">
      <a href={PROFILE.linkedin} {...external}>LinkedIn</a>
      <a href={PROFILE.github} {...external}>GitHub</a>
      <a href={`mailto:${PROFILE.email}`}>Email</a>
      <a href={PROFILE.resume} {...external}>Résumé</a>
      <View3DButton />
    </nav>
  );
}

/* Previews and pages carry no ids: previews because the lab renders several
   copies, pages so a hash like #work scrolls to the top instead of mid-page. */
function Section({ id, title, bare, children }) {
  return (
    <section id={bare ? undefined : id} className="sec" aria-labelledby={bare ? undefined : `${id}-title`} aria-label={bare ? title : undefined}>
      {title && <h2 id={bare ? undefined : `${id}-title`}>{title}</h2>}
      {children}
    </section>
  );
}

/* A dated entry. Where the date goes (left column, after the title, under
   it, right edge, nowhere) and how much detail shows come from the settings. */
function Entry({ s, when, where, title, tag, link, role, line, bullets, stack }) {
  const below = s.dates === 'below';
  const whenEl = s.dates !== 'off' && !below && (
    <span className="when">
      {when}
      {where && s.dates === 'col' && <span className="where">{where}</span>}
    </span>
  );
  const titleEl = (
    <h3 className="ttl">
      <span>{title}</span>
      {tag && <span className="tag">{tag}</span>}
      {link && <a className="ext" href={link.href} {...external}>{link.label}</a>}
      {s.dates === 'inline' && whenEl}
    </h3>
  );
  const showBullets = bullets && bullets.length > 0;
  const stackInMeta = below && !role && !!s.stack && stack;
  const body = (
    <>
      {s.dates === 'right' ? <div className="head">{titleEl}{whenEl}</div> : titleEl}
      {below && (
        <p className="when-line">
          <em>{when}</em>
          {role ? <> — {role}</> : stackInMeta ? <> — {stack.join(', ')}</> : null}
        </p>
      )}
      {!below && role && <p className="role">{role}</p>}
      {s.detail !== 'title' && line && <p className="line"><Rich text={line} emph={!!s.emph} /></p>}
      {s.detail === 'para' && showBullets && (
        <p className="para">
          {bullets.map((b, i) => <Fragment key={i}><Rich text={b} emph={!!s.emph} />{i < bullets.length - 1 ? ' ' : ''}</Fragment>)}
        </p>
      )}
      {s.detail === 'bullets' && showBullets && (
        <ul className="bul">{bullets.map((b, i) => <li key={i}><Rich text={b} emph={!!s.emph} /></li>)}</ul>
      )}
      {!!s.stack && stack && !stackInMeta && <p className="stack">{stack.join(' · ')}</p>}
    </>
  );
  if (s.dates === 'col') return <article className="entry">{whenEl}<div className="body">{body}</div></article>;
  return <article className="entry">{body}</article>;
}

/* The short home page of pages mode: groups of one-line facts. The live page
   sets them over the opening of a film and follows it with the rest of the
   work; the lab's previews, which show several copies at once, are the lines
   alone. */
function Home({ go, film }) {
  const groups = [[]];
  for (const line of HOME.lines) {
    if (line === null) groups.push([]);
    else groups[groups.length - 1].push(line);
  }
  const lines = (
    <div className="home">
      {groups.map((group, i) => (
        <div className="home-group" key={i}>
          {group.map((line, j) => (
            <p key={j}>
              {line.map((seg, k) => {
                if (seg.href) return <a key={k} href={seg.href} {...external}>{seg.t}</a>;
                if (seg.to !== undefined) return <PageLink key={k} to={seg.to} go={go}>{seg.t}</PageLink>;
                if (seg.i) return <em key={k}>{seg.t}</em>;
                return <Fragment key={k}>{seg.t}</Fragment>;
              })}
            </p>
          ))}
        </div>
      ))}
      {/* The footer is a long way down once there's a film. */}
      {film && <Elsewhere className="home-links" />}
    </div>
  );
  if (!film) return <section aria-label="Introduction">{lines}</section>;
  return <><Film intro={lines} go={go} PageLink={PageLink} /><Rest /></>;
}

export default function Site({ settings = DEFAULT, preview = false }) {
  const s = settings;
  const { vars, data, dark } = styleProps(s);
  // The live page mirrors its settings onto <html> for the 3D desk; a preview only needs its fonts.
  useEffect(() => { if (preview) ensureFonts(fontKeys(s)); else applyStyle(s); }, [s, preview]);

  const pages = !!s.pages;
  const anim = !!s.anim && !reducedMotion();
  const [hash, setHash] = useState(readHash);
  const [local, setLocal] = useState('');
  useEffect(() => {
    if (preview) return undefined;
    const onHash = () => setHash(readHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [preview]);
  const route = pages ? (preview ? local : hash) : '';
  // In a preview the route lives in memory; on the real page the hash is the route.
  const go = preview ? (to) => (e) => { e.preventDefault(); setLocal(to); } : () => undefined;
  useEffect(() => (preview ? undefined : startGlide()), [preview]);
  useEffect(() => { if (pages && !preview) jumpTo(0); }, [route, pages, preview]);

  const film = pages && !preview && route === '';

  const bare = preview || pages;
  const showIntro = !pages && (s.nav === 'none' || s.intro !== 'none');
  const skillGroups = [...SKILLS, { group: 'Certifications', items: CERTS.map((c) => `${c.name} (${c.provider})`) }];

  const work = (
    <div className="list">
      {EXPERIENCE.map((x) => (
        <Entry
          key={x.id} s={s} when={x.period} where={x.location} title={x.org} role={x.role}
          link={x.url ? { href: x.url, label: x.urlLabel } : null}
          line={x.headline} bullets={x.bullets} stack={x.stack}
        />
      ))}
    </div>
  );
  const projects = (
    <div className="list">
      {PROJECTS.map((p) => (
        <Entry key={p.id} s={s} when={p.period} title={p.name} tag={p.award} line={p.desc} bullets={p.bullets} stack={p.stack} />
      ))}
    </div>
  );
  const more = (
    <>
      {!!s.edu && (
        <Section id="education" title="Education" bare={bare}>
          <div className="list">
            <Entry
              s={s} when={EDUCATION.period} where={EDUCATION.location} title={EDUCATION.school}
              role={`${EDUCATION.degree}, minor in ${EDUCATION.minor}`}
              bullets={[`Coursework: ${EDUCATION.coursework.join(', ')}.`]}
            />
          </div>
        </Section>
      )}
      {!!s.awd && (
        <Section id="awards" title="Awards" bare={bare}>
          <div className="list">
            {AWARDS.map((a) => <Entry key={`${a.event}-${a.date}`} s={s} when={a.date} title={a.title} role={a.event} line={a.note} />)}
          </div>
        </Section>
      )}
      {!!s.skl && (
        <Section id="skills" title="Skills" bare={bare}>
          <dl className="rows">
            {skillGroups.map((g) => (
              <div className="row" key={g.group}>
                <dt className="rlab">{g.group}</dt>
                <dd>{g.items.join(', ')}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}
    </>
  );

  let page;
  if (!pages) {
    page = (
      <>
        {showIntro && (
          <section className="intro" aria-label="Introduction">
            {s.nav === 'none' && <h1 className="name">{PROFILE.name}</h1>}
            {s.intro === 'line' && <p>{ABOUT.line}</p>}
            {s.intro === 'short' && <p>{ABOUT.short}</p>}
            {s.intro === 'full' && <><p>{ABOUT.lead}</p><p>{ABOUT.body}</p><p className="muted">{ABOUT.offClock}</p></>}
            {s.nav === 'none' && <Links s={s} with3d />}
          </section>
        )}
        <Section id="work" title="Work" bare={bare}>{work}</Section>
        <Section id="projects" title="Projects" bare={bare}>{projects}</Section>
        {more}
        <Section id="contact" title={s.intro === 'full' ? CONTACT.title : 'Contact'} bare={bare}>
          <Links s={s} list={s.cl === 'list'} />
        </Section>
      </>
    );
  } else if (route === 'work') page = <Section id="work" title="" bare>{work}</Section>;
  else if (route === 'projects') page = <Section id="projects" title="" bare>{projects}</Section>;
  else if (route === 'more') page = more;
  else page = <Home go={go} film={film} />;

  return (
    <div className="site" id={preview ? undefined : 'top'} style={{ ...vars, colorScheme: dark ? 'dark' : 'light' }} {...data} data-film={film ? '' : undefined}>
      <div className="col">
        {pages ? (
          <header className="nav nav-pages">
            <h1 className="sr-only">{PROFILE.name}</h1>
            <div className="who">
              <PageLink to="" go={go} className="name">{PROFILE.name}</PageLink>
              {route === '' && <p className="loc">{PROFILE.location}</p>}
            </div>
            {(film || route !== '') && (
              <nav className="links" aria-label="Pages">
                {PAGES.map((p) => <PageLink key={p} to={p} go={go} className={p === route ? 'on' : ''}>{PAGE_LABELS[p]}</PageLink>)}
              </nav>
            )}
          </header>
        ) : s.nav !== 'none' && (
          <header className="nav">
            <h1 className="sr-only">{PROFILE.name}</h1>
            <a className="name" href="#top">{PROFILE.name}</a>
            <nav className="links" aria-label="Sections">
              <a href="#work">Work</a>
              <a href="#projects">Projects</a>
              <a href="#contact">Contact</a>
              <a href={PROFILE.resume} {...external}>Résumé</a>
              <View3DButton />
            </nav>
          </header>
        )}
        <main className="site-main">
          <Transition id={route} on={anim} rise={!film}>{page}</Transition>
        </main>
        {(pages || !!s.ftr) && (
          <footer className="foot">
            {pages ? <Elsewhere /> : (
              <>
                <span>© {new Date().getFullYear()} {PROFILE.name} · {PROFILE.location}</span>
                <View3DButton />
              </>
            )}
          </footer>
        )}
      </div>
      {!preview && <Toaster />}
      {!preview && <View3DHost />}
    </div>
  );
}
