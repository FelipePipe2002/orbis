/*! Orbis — controls for Your next move, AGPL-3.0-or-later (see LICENSE). */
export const PINE = "#182e2a";
export const GOLD = "var(--orb-brass-bright)";

export const PERSONAL_GOALS_CHROME = Object.freeze({
  button: {
    background: PINE, color: GOLD, border: "1px solid var(--orb-brass-lit)",
    font: "700 1.15rem/1 var(--orb-display)", paddingInline: "1.6rem",
  },
  arrow: { background: PINE, color: GOLD, border: "1px solid var(--orb-brass)" },
  dot: { on: GOLD, off: "var(--orb-brass-deep)", radius: "1rem" },
  skip: { color: "var(--orb-text)", font: "600 1.1rem/1 var(--orb-display)" },
});
