/*! Orbis — controls for the war room and after-action reports. */
export const STEEL = {
  plate: "var(--orb-panel)", seam: "var(--orb-line)", lip: "var(--orb-line-soft)",
  sunk: "var(--orb-sunken)", sunkLine: "var(--orb-line-soft)",
  raised: "var(--orb-raised)", raisedTop: "var(--orb-line)", raisedSide: "var(--orb-line)",
};
export const BONE = "var(--orb-text)";
export const BONE_SOFT = "var(--orb-muted)";
export const BONE_FAINT = BONE_SOFT;
export const BRASS = "var(--orb-brass-lit)";
export const AMBER = "var(--orb-brass-bright)";
export const RED = "var(--orb-act)";
export const RED_BRIGHT = "var(--orb-act-edge)";
export const STENCIL = "var(--orb-body)";
export const plateStyle = () => ({ background: STEEL.plate, color: BONE, fontFamily: STENCIL });
export const stencilStyle = {
  color: AMBER, fontFamily: "var(--orb-display)", fontSize: "var(--orb-title)",
  fontWeight: 600, letterSpacing: "var(--orb-caps)", lineHeight: 1.3,
};
export const keyStyle = (on, disabled) => ({
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
  background: on ? RED : STEEL.raised, border: `1px solid ${on ? RED_BRIGHT : STEEL.seam}`,
  color: disabled ? BONE_SOFT : on ? "var(--orb-act-ink)" : BONE,
  cursor: disabled ? "default" : "pointer", borderRadius: "var(--orb-radius-in)",
  minHeight: 32, minWidth: 0, padding: "6px 10px", font: "400 var(--orb-small)/1.35 var(--orb-body)",
});
export const trayStyle = (lit = false) => ({
  background: lit ? STEEL.raised : STEEL.sunk, border: `1px solid ${lit ? BRASS : STEEL.sunkLine}`,
  borderRadius: "var(--orb-radius-in)",
});
export const linkStyle = {
  background: "none", border: 0, color: AMBER, cursor: "pointer",
  font: "400 var(--orb-small)/1.35 var(--orb-body)", padding: "4px 0", textDecoration: "underline",
};
