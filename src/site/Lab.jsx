import { useEffect, useRef, useState } from 'react';
import Site from './Site';
import { ALL_PRESETS, DEFAULT, FONTS, INSPIRED, INSPIRED_LABELS, KEYS, PRESETS, PRESET_LABELS, decode, encode, ensureFonts } from './style';
import './lab.css';

/* The Style Lab (/#lab). The real page fills the window; a panel on the right
   holds the controls in five tabs. Click anything on the page to jump to its
   controls. Presets and saved looks are live thumbnails of the page. Pin the
   current look to compare it side by side with whatever you change next.
   The SG1 code at the bottom captures the combination; paste it into
   DEFAULT_CODE in src/site/style.js to make it the live look. */

const STORE = 'stylelab';
const SAVED = 'stylelab-saved';
const TABS = ['Presets', 'Fonts', 'Layout', 'Content', 'Colors'];
const PALETTES = [
  ['White', 'ffffff', '171717', '737373', '171717', 'e8e8e8'],
  ['Warm paper', 'faf9f5', '141413', '6b6a64', 'c6613f', 'e4e2da'],
  ['Cool gray', 'f6f7f8', '1b1f24', '6b7280', '2d55c7', 'e2e5e9'],
  ['Cream', 'fffdf8', '1b1917', '6e6760', '7a1f1f', 'e6e0d6'],
  ['Ink', '111111', 'e8e6e1', '8c8a84', 'd8b26a', '262626'],
  ['Night blue', '0f141c', 'e6ebf2', '8a94a6', '8fb0ff', '232b38'],
];
const SAMPLE_LINE = 'Co-Founder & Lead Engineer, Lingua · Jan 2026 – Present';
const THUMB_PAGE_WIDTH = 1100;

const read = (key) => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be unavailable */ } };
const validSettings = (s) => !!s && typeof s === 'object' && KEYS.every((k) => k in s);
const matchPreset = (s) => Object.keys(ALL_PRESETS).find((p) => KEYS.every((k) => k === 'p' || String(ALL_PRESETS[p][k]) === String(s[k]))) || null;

/* ── Control primitives ── */
function Group({ id, title, hot, children }) {
  return (
    <section className="grp" id={`grp-${id}`} data-hot={hot === id ? '' : undefined}>
      <h4>{title}</h4>
      {children}
    </section>
  );
}

function Slider({ k, label, s, set, min, max, step, unit }) {
  const v = s[k];
  const shown = unit === '×' ? `${Number(v).toFixed(2)}×` : unit === 'px' || unit === 'rem' ? `${v}${unit}` : unit ? `${v} ${unit}` : String(v);
  return (
    <div className="ctl">
      <label className="lbl" htmlFor={`ctl-${k}`}>{label}<output>{shown}</output></label>
      <input id={`ctl-${k}`} type="range" min={min} max={max} step={step} value={v} onChange={(e) => set(k, Number(e.target.value))} />
    </div>
  );
}

function Seg({ k, label, s, set, options }) {
  return (
    <div className="ctl">
      <span className="lbl">{label}</span>
      <div className="seg" role="group" aria-label={label}>
        {Object.entries(options).map(([v, l]) => (
          <button key={v} type="button" className={v === String(s[k]) ? 'on' : ''} aria-pressed={v === String(s[k])} onClick={() => set(k, v)}>{l}</button>
        ))}
      </div>
    </div>
  );
}

function Toggle({ k, label, s, set }) {
  return (
    <div className="ctl toggle">
      <label className="lbl" htmlFor={`ctl-${k}`}>{label}</label>
      <input id={`ctl-${k}`} type="checkbox" checked={!!s[k]} onChange={(e) => set(k, e.target.checked ? 1 : 0)} />
    </div>
  );
}

function HexInput({ id, value, onCommit }) {
  const [draft, setDraft] = useState(`#${value}`);
  useEffect(() => { setDraft(`#${value}`); }, [value]);
  const commit = () => {
    const v = draft.replace('#', '').trim();
    if (/^[0-9a-f]{6}$/i.test(v)) onCommit(v.toLowerCase());
    else setDraft(`#${value}`);
  };
  return (
    <input
      id={id} type="text" value={draft} maxLength={7} aria-label="Hex value"
      onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
    />
  );
}

function ColorRow({ k, label, s, set }) {
  return (
    <div className="ctl color">
      <label className="lbl" htmlFor={`ctl-${k}`}>{label}</label>
      <div className="row">
        <input id={`ctl-${k}`} type="color" value={`#${s[k]}`} onChange={(e) => set(k, e.target.value.slice(1))} />
        <HexInput id={`hex-${k}`} value={s[k]} onCommit={(v) => set(k, v)} />
      </div>
    </div>
  );
}

/* Every font rendered in itself, so the choice is made by eye. */
function FontList({ value, only, allowSame, onChange }) {
  const groups = {};
  for (const [key, font] of Object.entries(FONTS)) {
    if (only && !only.includes(font.group)) continue;
    (groups[font.group] ||= []).push([key, font]);
  }
  return (
    <div className="fonts">
      {allowSame && (
        <button type="button" className={`font-item plain${value === 'same' ? ' on' : ''}`} onClick={() => onChange('same')}>
          <span className="font-name">Same as body</span>
        </button>
      )}
      {Object.entries(groups).map(([g, list]) => (
        <div key={g} className="font-group">
          <div className="font-g">{g}</div>
          {list.map(([key, font]) => (
            <button key={key} type="button" className={`font-item${value === key ? ' on' : ''}`} style={{ fontFamily: font.stack }} onClick={() => onChange(key)}>
              <span className="font-sample">Sarthak Gupta</span>
              <span className="font-sub">{SAMPLE_LINE}</span>
              <span className="font-name">{font.label}</span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/* A live, scaled-down render of the page with the given settings. */
function Thumb({ settings, label, selected, onPick, onRemove }) {
  const ref = useRef(null);
  const [k, setK] = useState(0.15);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([entry]) => setK(entry.contentRect.width / THUMB_PAGE_WIDTH));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pick = (e) => { if (e.type === 'click' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(); } };
  return (
    <div className={`thumb${selected ? ' on' : ''}`}>
      <div ref={ref} className="thumb-view" role="button" tabIndex={0} aria-label={`Use ${label}`} onClick={pick} onKeyDown={pick}>
        <div className="thumb-inner" style={{ width: THUMB_PAGE_WIDTH, transform: `scale(${k})` }} inert="">
          <Site settings={settings} preview />
        </div>
      </div>
      <div className="thumb-row">
        <span>{label}</span>
        {onRemove && <button type="button" className="lab-x" onClick={onRemove} aria-label={`Remove ${label}`}>×</button>}
      </div>
    </div>
  );
}

export default function Lab() {
  const [s, setSRaw] = useState(() => { const stored = read(STORE); return validSettings(stored) ? stored : DEFAULT; });
  const [hist, setHist] = useState({ past: [], future: [] });
  const [tab, setTab] = useState('Presets');
  const [panel, setPanel] = useState(true);
  const [pw, setPw] = useState('desk');
  const [pinned, setPinned] = useState(null);
  const [saved, setSaved] = useState(() => { const list = read(SAVED); return Array.isArray(list) ? list : []; });
  const [status, setStatus] = useState('');
  const [hot, setHot] = useState(null);
  const [showLoad, setShowLoad] = useState(false);
  const [loadText, setLoadText] = useState('');
  const codeRef = useRef(null);
  const lastEdit = useRef({ key: null, at: 0 });
  const code = encode(s);
  const preset = matchPreset(s);

  /* History: a slider drag coalesces into one step. */
  const update = (next, key = null) => {
    const now = Date.now();
    const coalesce = key && lastEdit.current.key === key && now - lastEdit.current.at < 800;
    lastEdit.current = { key, at: now };
    if (!coalesce) setHist((h) => ({ past: [...h.past.slice(-49), s], future: [] }));
    setSRaw(next);
  };
  const set = (k, v) => update({ ...s, [k]: v }, k);
  const setMany = (o) => update({ ...s, ...o });
  const undo = () => {
    if (!hist.past.length) return;
    const prev = hist.past[hist.past.length - 1];
    setHist({ past: hist.past.slice(0, -1), future: [s, ...hist.future] });
    setSRaw(prev);
    lastEdit.current = { key: null, at: 0 };
  };
  const redo = () => {
    if (!hist.future.length) return;
    const [next, ...rest] = hist.future;
    setHist({ past: [...hist.past, s], future: rest });
    setSRaw(next);
    lastEdit.current = { key: null, at: 0 };
  };

  useEffect(() => { write(STORE, s); }, [s]);
  useEffect(() => { write(SAVED, saved); }, [saved]);
  useEffect(() => { if (tab === 'Fonts') ensureFonts(Object.keys(FONTS)); }, [tab]);
  useEffect(() => {
    if (!status) return undefined;
    const t = setTimeout(() => setStatus(''), 2500);
    return () => clearTimeout(t);
  }, [status]);
  useEffect(() => {
    if (!hot) return undefined;
    const frame = requestAnimationFrame(() => document.getElementById(`grp-${hot}`)?.scrollIntoView({ block: 'start' }));
    const t = setTimeout(() => setHot(null), 1600);
    return () => { cancelAnimationFrame(frame); clearTimeout(t); };
  }, [hot, tab]);
  useEffect(() => {
    const onKey = (e) => {
      const t = e.target;
      if (t && ((t.tagName === 'INPUT' && t.type === 'text') || t.tagName === 'TEXTAREA')) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      if (key === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      else if (key === 'y') { e.preventDefault(); redo(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const copy = async () => {
    try { await navigator.clipboard.writeText(code); setStatus('Copied. Send it to Claude with "implement this".'); }
    catch { codeRef.current?.select(); setStatus('Select the code and copy it.'); }
  };
  const load = () => {
    const parsed = decode(loadText);
    if (!parsed) { setStatus('That is not a Style Lab code.'); return; }
    update(parsed); setLoadText(''); setShowLoad(false); setStatus('Loaded.');
  };

  /* Clicking the page opens the controls for what was clicked. Its own
     anchors would change the hash and leave the lab, so they are inert. */
  const inspect = (e) => {
    const el = e.target;
    const hit = (sel) => el.closest?.(sel);
    const a = hit('a');
    if (a && (a.getAttribute('href') || '').startsWith('#')) e.preventDefault();
    let target = null;
    if (hit('.name')) target = ['Layout', 'name'];
    else if (hit('.home') || hit('.loc') || hit('.nav-pages .links')) target = ['Content', 'pages'];
    else if (hit('h2')) target = ['Layout', 'headings'];
    else if (hit('.when') || hit('.when-line') || hit('.rlab')) target = ['Layout', 'dates'];
    else if (hit('.sec .links')) target = ['Content', 'contact'];
    else if (hit('.links')) target = ['Colors', 'links'];
    else if (hit('.ttl')) target = ['Layout', 'entries'];
    else if (hit('.intro')) target = ['Content', 'intro'];
    else if (hit('.entry') || hit('.row')) target = ['Content', 'detail'];
    else if (hit('.site')) target = ['Colors', 'palette'];
    if (!target) return;
    e.preventDefault();
    setPanel(true);
    setTab(target[0]);
    setHot(target[1]);
  };

  return (
    <div className="lab">
      <header className="lab-top">
        <div className="lab-brand">Style Lab</div>
        <div className="lab-group">
          <button type="button" className="lab-btn" onClick={undo} disabled={!hist.past.length} title="Ctrl+Z">Undo</button>
          <button type="button" className="lab-btn" onClick={redo} disabled={!hist.future.length} title="Ctrl+Shift+Z">Redo</button>
        </div>
        {pinned ? (
          <div className="lab-group">
            <button type="button" className="lab-btn" onClick={() => setPinned(null)}>Unpin</button>
            <button type="button" className="lab-btn" onClick={() => { update(pinned); setStatus('The pinned look is current again.'); }}>Use pinned</button>
          </div>
        ) : (
          <button type="button" className="lab-btn" onClick={() => { setPinned(s); setStatus('Pinned. Change anything and compare.'); }}>Pin to compare</button>
        )}
        <div className="lab-seg" role="group" aria-label="Preview width">
          <button type="button" className={pw === 'desk' ? 'on' : ''} onClick={() => setPw('desk')}>Desktop</button>
          <button type="button" className={pw === 'phone' ? 'on' : ''} onClick={() => setPw('phone')}>Phone</button>
        </div>
        <span className="lab-status" role="status">{status}</span>
        <button type="button" className="lab-btn" aria-expanded={panel} onClick={() => setPanel(!panel)}>{panel ? 'Hide controls' : 'Show controls'}</button>
        <a className="lab-exit" href="#">Back to the site</a>
      </header>

      <div className={`lab-stage${panel ? ' with-panel' : ''}${pinned ? ' split' : ''}`} data-pw={pw}>
        {pinned && (
          <div className="lab-pane">
            <div className="lab-pane-label">Pinned</div>
            <div className="lab-frame"><Site settings={pinned} preview /></div>
          </div>
        )}
        <div className="lab-pane">
          {pinned && <div className="lab-pane-label">Current</div>}
          <div className="lab-frame" onClickCapture={inspect}><Site settings={s} preview /></div>
        </div>
      </div>

      {panel && (
        <aside className="lab-panel" aria-label="Controls">
          <div className="lab-tabs" role="tablist">
            {TABS.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t}</button>)}
          </div>
          <div className="lab-body">
            {tab === 'Presets' && (
              <>
                <Group id="presets" title="Presets" hot={hot}>
                  <div className="thumbs">
                    {Object.entries(PRESETS).map(([key, p]) => (
                      <Thumb key={key} settings={p} label={PRESET_LABELS[key]} selected={preset === key} onPick={() => { update({ ...p }); setStatus(`${PRESET_LABELS[key]} loaded.`); }} />
                    ))}
                  </div>
                </Group>
                <Group id="inspired" title="Inspired by real sites" hot={hot}>
                  <p className="lab-hint">Their fonts, sizes, widths and colors (read from each site's CSS), applied to this page. Self-hosted fonts are swapped for the nearest face.</p>
                  <div className="thumbs">
                    {Object.entries(INSPIRED).map(([key, p]) => (
                      <Thumb key={key} settings={p} label={INSPIRED_LABELS[key]} selected={preset === key} onPick={() => { update({ ...p }); setStatus(`${INSPIRED_LABELS[key]} loaded.`); }} />
                    ))}
                  </div>
                </Group>
                <Group id="saved" title="Saved looks" hot={hot}>
                  <button type="button" className="lab-btn" onClick={() => { setSaved([...saved, { name: `Look ${saved.length + 1}`, code }]); setStatus('Saved.'); }}>Save the current look</button>
                  {saved.length ? (
                    <div className="thumbs">
                      {saved.map((item, i) => {
                        const st = decode(item.code);
                        return st && (
                          <Thumb key={`${i}-${item.code.length}`} settings={st} label={item.name} selected={item.code === code} onPick={() => update(st)} onRemove={() => setSaved(saved.filter((_, j) => j !== i))} />
                        );
                      })}
                    </div>
                  ) : <p className="lab-hint">Nothing saved yet. Save a look to come back to it later.</p>}
                </Group>
              </>
            )}
            {tab === 'Fonts' && (
              <>
                <Group id="body" title="Body font" hot={hot}><FontList value={s.fb} onChange={(v) => set('fb', v)} /></Group>
                <Group id="headfont" title="Headings and name" hot={hot}><FontList value={s.fh} allowSame onChange={(v) => set('fh', v)} /></Group>
                <Group id="mono" title="Mono" hot={hot}>
                  <Seg k="mono" label="Used for" s={s} set={set} options={{ none: 'Nothing', dates: 'Dates', labels: 'Dates + headings', all: 'Everything' }} />
                  <FontList value={s.fm} only={['Mono', 'System']} onChange={(v) => set('fm', v)} />
                </Group>
                <Group id="size" title="Size and rhythm" hot={hot}>
                  <Slider k="bs" label="Base size" s={s} set={set} min={12} max={20} step={0.5} unit="px" />
                  <Slider k="lh" label="Line height" s={s} set={set} min={1.3} max={1.9} step={0.05} />
                </Group>
              </>
            )}
            {tab === 'Layout' && (
              <>
                <Group id="name" title="Name" hot={hot}>
                  <Slider k="nsz" label="Size" s={s} set={set} min={0.9} max={2.6} step={0.05} unit="×" />
                  <Slider k="nw" label="Weight" s={s} set={set} min={300} max={800} step={100} />
                </Group>
                <Group id="headings" title="Section headings" hot={hot}>
                  <Seg k="hst" label="Style" s={s} set={set} options={{ normal: 'Normal', label: 'Label', muted: 'Muted', italic: 'Italic' }} />
                  <Slider k="hsz" label="Size" s={s} set={set} min={0.75} max={2} step={0.05} unit="×" />
                  <Slider k="hw" label="Weight" s={s} set={set} min={300} max={800} step={100} />
                  <Slider k="hls" label="Letter-spacing" s={s} set={set} min={-4} max={12} step={1} unit="/100 em" />
                </Group>
                <Group id="entries" title="Entry titles" hot={hot}>
                  <Slider k="esz" label="Size" s={s} set={set} min={0.85} max={1.6} step={0.05} unit="×" />
                  <Slider k="ew" label="Weight" s={s} set={set} min={300} max={800} step={100} />
                </Group>
                <Group id="dates" title="Dates" hot={hot}>
                  <Seg k="dates" label="Placement" s={s} set={set} options={{ col: 'Left column', inline: 'After title', below: 'Under title', right: 'Right edge', off: 'Hidden' }} />
                  <Slider k="dw" label="Left column width" s={s} set={set} min={4} max={12} step={0.5} unit="rem" />
                </Group>
                <Group id="spacing" title="Spacing" hot={hot}>
                  <Slider k="mw" label="Column width" s={s} set={set} min={26} max={52} step={1} unit="rem" />
                  <Slider k="top" label="Top padding" s={s} set={set} min={0.5} max={10} step={0.5} unit="rem" />
                  <Slider k="sg" label="Between sections" s={s} set={set} min={0.5} max={8} step={0.25} unit="rem" />
                  <Slider k="eg" label="Between entries" s={s} set={set} min={0.25} max={4} step={0.25} unit="rem" />
                  <Slider k="pg" label="Inside an entry" s={s} set={set} min={0} max={1.5} step={0.05} unit="rem" />
                </Group>
                <Group id="nav" title="Top of page" hot={hot}>
                  <Seg k="nav" label="Name and links" s={s} set={set} options={{ bar: 'Side by side', stack: 'Stacked', none: 'Name above intro' }} />
                  <Toggle k="rules" label="Dividers between sections" s={s} set={set} />
                </Group>
              </>
            )}
            {tab === 'Content' && (
              <>
                <Group id="intro" title="Intro" hot={hot}>
                  <Seg k="intro" label="Length" s={s} set={set} options={{ none: 'None', line: 'One line', short: 'Two sentences', full: 'Full' }} />
                </Group>
                <Group id="detail" title="Entries" hot={hot}>
                  <Seg k="detail" label="Detail" s={s} set={set} options={{ title: 'Name and role', line: '+ one line', para: '+ paragraph', bullets: '+ bullets' }} />
                  <Seg k="bul" label="Bullet marker" s={s} set={set} options={{ none: 'None', dash: 'Dash', dot: 'Dot', num: 'Number' }} />
                  <Toggle k="emph" label="Bold highlights in text" s={s} set={set} />
                  <Toggle k="stack" label="Tech stack line" s={s} set={set} />
                </Group>
                <Group id="pages" title="Pages and motion" hot={hot}>
                  <Toggle k="pages" label="Split into home, work, projects, more" s={s} set={set} />
                  <Toggle k="anim" label="Page transitions and link hover" s={s} set={set} />
                  <p className="lab-hint">The home page's lines live in src/content/portfolio.js (HOME). Transitions use mutex.nyc's timings: fade out 200ms, rise in 500ms after 250ms.</p>
                </Group>
                <Group id="contact" title="Contact" hot={hot}>
                  <Seg k="cl" label="Links" s={s} set={set} options={{ row: 'In a row', list: 'Stacked' }} />
                </Group>
                <Group id="sections" title="Sections" hot={hot}>
                  <Toggle k="edu" label="Education" s={s} set={set} />
                  <Toggle k="awd" label="Awards" s={s} set={set} />
                  <Toggle k="skl" label="Skills" s={s} set={set} />
                  <Toggle k="ftr" label="Footer" s={s} set={set} />
                </Group>
              </>
            )}
            {tab === 'Colors' && (
              <>
                <Group id="palette" title="Palette" hot={hot}>
                  <div className="swatches">
                    {PALETTES.map(([name, bg, tx, mu, ac, ln]) => (
                      <button
                        key={name} type="button" className="sw" title={name} aria-label={name}
                        style={{ background: `linear-gradient(135deg, #${bg} 50%, #${tx} 50%)` }}
                        onClick={() => setMany({ bg, tx, mu, ac, ln })}
                      />
                    ))}
                  </div>
                  <ColorRow k="bg" label="Background" s={s} set={set} />
                  <ColorRow k="tx" label="Text" s={s} set={set} />
                  <ColorRow k="mu" label="Muted text" s={s} set={set} />
                  <ColorRow k="ac" label="Accent" s={s} set={set} />
                  <ColorRow k="ln" label="Rules" s={s} set={set} />
                </Group>
                <Group id="links" title="Links" hot={hot}>
                  <Seg k="ul" label="Style" s={s} set={set} options={{ under: 'Underline', accent: 'Accent', both: 'Both', plain: 'Plain' }} />
                </Group>
              </>
            )}
          </div>
          <footer className="lab-foot">
            <div className="lab-code-row">
              <input ref={codeRef} readOnly value={code} aria-label="Code for this combination" />
              <button type="button" className="lab-btn primary" onClick={copy}>Copy</button>
            </div>
            {showLoad ? (
              <div className="lab-code-row">
                <input value={loadText} placeholder="Paste a code" aria-label="Load a code" onChange={(e) => setLoadText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') load(); }} />
                <button type="button" className="lab-btn" onClick={load}>Load</button>
              </div>
            ) : (
              <button type="button" className="lab-link" onClick={() => setShowLoad(true)}>Load a code</button>
            )}
            <p className="lab-hint">Send the code to Claude with "implement this". Click anything on the page to jump to its controls.</p>
          </footer>
        </aside>
      )}
    </div>
  );
}
