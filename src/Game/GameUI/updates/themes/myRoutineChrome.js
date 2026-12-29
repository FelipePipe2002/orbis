/*! Orbis — controls for Your everyday life, AGPL-3.0-or-later (see LICENSE). */
const edge = "1px solid var(--orb-brass-lit)";
const lettering = "700 1.1rem/1.2 var(--orb-display)";

export const MY_ROUTINE_CHROME = Object.freeze({
  button: {
    background: "var(--orb-sea)", color: "var(--orb-paper)", border: edge, font: lettering,
    paddingInline: "1.6rem", minHeight: 44,
  },
  arrow: { background: "var(--orb-sea)", border: edge, color: "var(--orb-paper)" },
  dot: { on: "var(--orb-brass-bright)", off: "var(--orb-sea)", radius: "var(--orb-radius-in)" },
  skip: { color: "var(--orb-paper)", font: lettering },
});
