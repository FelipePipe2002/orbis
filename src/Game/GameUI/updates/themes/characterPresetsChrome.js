/*! Orbis — the character sheet notice's controls, AGPL-3.0-or-later (see LICENSE). */
export const SEAL = "#813e30";
export const GOLD = "var(--orb-brass-bright)";

export const PRESETS_CHROME = Object.freeze({
  button: {
    background: SEAL, color: "var(--orb-paper)", border: "1px solid var(--orb-brass-lit)",
    font: "700 1.15rem/1 var(--orb-display)", paddingInline: "0.4rem",
  },
  arrow: { background: "var(--orb-raised)", border: "1px solid var(--orb-brass)", color: GOLD },
  dot: { on: GOLD, off: "var(--orb-brass-deep)", radius: "1rem" },
  skip: { color: "var(--orb-text)", font: "600 1.1rem/1 var(--orb-display)" },
});
