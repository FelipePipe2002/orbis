/*! Orbis — the field guide, AGPL-3.0-or-later (see LICENSE). */
export const COVER = "#142e2b";
export const BRASS = "#edc778";
export const VELLUM = "#f1e4c9";
export const INK = "#26251e";
export const FIELD_GUIDE_CHROME = Object.freeze({
  button: { background: BRASS, border: "1px solid " + BRASS, color: INK, borderRadius: "4px" },
  arrow: { background: COVER, color: BRASS, border: "1px solid " + BRASS },
  dot: { on: BRASS, off: "#577570", radius: "1px" },
  skip: { color: VELLUM },
});
