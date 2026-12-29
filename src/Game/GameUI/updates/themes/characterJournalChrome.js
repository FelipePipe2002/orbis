/*! Orbis — character journal page controls, AGPL-3.0-or-later (see LICENSE). */
export const CLOTH = "#183732";
export const FOIL = "#e0bd78";

export const JOURNAL_CHROME = Object.freeze({
  button: { background: FOIL, border: "1px solid var(--orb-brass)", color: "var(--orb-ink)", font: "700 1.2rem/1 var(--orb-display)", paddingInline: "0.75rem" },
  arrow: { background: CLOTH, border: "1px solid var(--orb-brass)", color: FOIL },
  dot: { on: FOIL, off: "#7c6744", radius: "2px" },
  skip: { color: "var(--orb-paper)", font: "600 1.1rem/1 var(--orb-display)" },
});
