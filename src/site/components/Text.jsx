import { Fragment } from 'react';

/* `**text**` → emphasized run (what the résumé bolds), or plain text when
   `emph` is off. Shared with the desk's panels, which keep the emphasis. */
export function Rich({ text, emph = true }) {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return parts.map((p, i) => (i % 2 && emph ? <strong key={i} className="hl">{p}</strong> : <Fragment key={i}>{p}</Fragment>));
}
