/*! Open Historia — An ordinary life: the way between its banners © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// As its banner is dressed (OrdinaryLife.jsx): a street in the evening, a lamp
// in one window, and the page of a pocket diary under it.

export const LIFE_NIGHT = "#1d2733";
export const LIFE_LAMP = "#e8c37a";
export const LIFE_PAPER = "#f1eadb";
export const LIFE_INK = "#2b2620";
export const LIFE_SERIF = "\"EB Garamond\", Georgia, \"Times New Roman\", serif";

export const ORDINARY_LIFE_CHROME = Object.freeze({
  button: { background: LIFE_LAMP, border: `1px solid ${LIFE_LAMP}`, borderRadius: "6px", color: LIFE_INK, fontFamily: LIFE_SERIF, fontSize: "1rem", fontWeight: 700 },
  arrow: { background: "rgba(241,234,219,0.08)", border: `1px solid ${LIFE_PAPER}`, color: LIFE_PAPER },
  dot: { on: LIFE_LAMP, off: "rgba(241,234,219,0.3)" },
  skip: { color: LIFE_PAPER, fontFamily: LIFE_SERIF },
});
