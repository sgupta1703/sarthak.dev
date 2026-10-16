import { Color } from 'three';

/* The visitor's current site accent, lifted so it reads as light in a dark
   room (light themes use deep accents for contrast on white). */
export function accentColor() {
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#9bc8e8';
  const c = new Color(raw);
  const hsl = {};
  c.getHSL(hsl);
  c.setHSL(hsl.h, Math.max(hsl.s, 0.5), Math.max(hsl.l, 0.66));
  return c;
}

export const accentHex = () => `#${accentColor().getHexString()}`;
