/*! Orbis — navigation for the mapmaker’s desk, AGPL-3.0-or-later (see LICENSE). */
const edge = {
  background: "var(--orb-raised)", border: "1px solid var(--orb-brass-deep)",
  borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)",
  fontFamily: "var(--orb-body)", minHeight: 44, minWidth: 44,
};
export const DESK_CHROME = Object.freeze({
  button: { ...edge, fontSize: "var(--orb-base)", fontWeight: 400 },
  arrow: { ...edge, color: "var(--orb-brass-lit)" },
  dot: { on: "var(--orb-brass-bright)", off: "var(--orb-brass-deep)", radius: "var(--orb-radius-in)" },
  skip: { ...edge, color: "var(--orb-brass-lit)" },
});
