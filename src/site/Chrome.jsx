import { useMemo, useState } from 'react';
import { motion as Motion, useTransform } from 'framer-motion';
import { useActive, useSite } from './context';
import { openPalette, isMac } from './actions';
import { Magnetic, RollText } from './components/Motion';
import ThemePicker from './components/ThemePicker';
import View3DButton from '../three/View3DButton';
import { EASE } from './easing';

/* Content enters once, then travels naturally with the document. Particle
   transitions never change the copy's visibility or move its scroll target. */
export function Pinned({ index, className = '', children }) {
  const { reducedMotion } = useSite();
  return (
    <Motion.div className={className} data-section-index={index}
      initial={reducedMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.08 }}
      transition={{ duration: 0.55, ease: EASE }}>
      {children}
    </Motion.div>
  );
}

// Each link is named after its chapter; the extra chapters it covers keep it lit.
const NAV = [['About'], ['Experience'], ['Projects', 'Recognition'], ['Skills'], ['Contact']];

export function Nav() {
  const { sections, progress, shapeIndex, reducedMotion } = useSite();
  const active = useActive();
  const chapter = sections[active]?.chapter;
  const links = useMemo(() => NAV.map((chapters) => ({
    label: chapters[0], chapters, id: sections.find((s) => s.chapter === chapters[0]).id,
  })), [sections]);
  const [hovered, setHovered] = useState(null);
  const solid = useTransform(shapeIndex, [0, 0.4], [0.85, 1]);
  const capsuleTransition = reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 430, damping: 36 };
  return (
    <Motion.header className="nav" initial={reducedMotion ? false : { opacity: 0, top: -20 }} animate={{ opacity: 1, top: 18 }} transition={{ duration: 0.8, ease: EASE }}
      onPointerMove={(event) => {
        if (reducedMotion || event.pointerType !== 'mouse') return;
        const rect = event.currentTarget.getBoundingClientRect();
        event.currentTarget.style.setProperty('--nav-x', `${event.clientX - rect.left}px`);
        event.currentTarget.style.setProperty('--nav-y', `${event.clientY - rect.top}px`);
      }}>
      <Motion.span className="nav-glass" style={{ opacity: solid }} aria-hidden="true" />
      <span className="nav-spotlight" aria-hidden="true" />
      <Magnetic as="a" href="#top" className="nav-mark" aria-label="Sarthak Gupta — back to top">
        <span className="nav-emblem" aria-hidden="true">
          <svg className="nav-orbit" viewBox="0 0 36 36"><circle className="nav-orbit-track" cx="18" cy="18" r="16" /><Motion.circle className="nav-orbit-progress" cx="18" cy="18" r="16" style={{ pathLength: progress }} /></svg>
          <span className="nav-mark-dots">{Array.from({ length: 9 }, (_, i) => <span key={i} style={{ '--dot': i }} />)}</span>
        </span>
        <span className="nav-name">Sarthak<span className="nav-surname"> Gupta</span><span className="nav-name-period">.</span></span>
      </Magnetic>
      <nav className="nav-links" aria-label="Primary" onPointerLeave={() => setHovered(null)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setHovered(null); }}>
        {links.map((l) => {
          const on = l.chapters.includes(chapter);
          return (
            <a key={l.id} href={`#${l.id}`} className={`nav-link ${on ? 'is-on' : ''}`} aria-current={on ? 'location' : undefined}
              onPointerEnter={() => setHovered(l.id)} onFocus={() => setHovered(l.id)}>
              {on && <Motion.span layoutId="nav-active" className="nav-capsule" transition={capsuleTransition} aria-hidden="true" />}
              {hovered === l.id && !on && <Motion.span layoutId="nav-hover" className="nav-hover" transition={capsuleTransition} aria-hidden="true" />}
              <RollText>{l.label}</RollText>
              {on && <span className="nav-marker" aria-hidden="true" />}
            </a>
          );
        })}
      </nav>
      <div className="nav-end">
        <ThemePicker />
        <button className="nav-k" onClick={openPalette} aria-label="Open command menu" title={`${isMac() ? '⌘' : 'Ctrl'} K`}>
          <span className="nav-k-desktop" aria-hidden="true">{isMac() ? '⌘' : 'Ctrl'}<span>K</span></span>
          <span className="nav-k-mobile"><RollText>Menu</RollText></span>
        </button>
        <View3DButton />
        <Magnetic as="a" href="#resume" className={`nav-cta border-sweep ${chapter === 'Résumé' ? 'is-on' : ''}`} aria-current={chapter === 'Résumé' ? 'location' : undefined}>
          <RollText>Résumé</RollText><span className="nav-cta-arrow" aria-hidden="true">↗</span>
        </Magnetic>
      </div>
      <span className="nav-soft-edge" aria-hidden="true" />
    </Motion.header>
  );
}
