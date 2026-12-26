/*!
 * Open Historia Map Editor
 * Copyright (c) 2026 Nicholas Krol - AGPL-3.0-or-later (see LICENSE).
 */

// The editor uses the same plates as the game. OpenLayers still needs RGB
// channels for the outline of a selection, independent of the document ink.
export const ACCENT = "var(--orb-brass-lit)";
export const ACCENT_RGB = [231, 231, 234];

export const EDITOR_NAV = "var(--orb-sunken)";
export const EDITOR_PANEL = "var(--orb-panel)";
export const EDITOR_CARD = "var(--orb-raised)";

export const panelSurface = {
  backgroundColor: EDITOR_PANEL,
  border: "1px solid var(--orb-line)",
  borderRadius: "var(--orb-radius-in)",
  color: "var(--orb-text)",
  fontFamily: "var(--orb-body)",
  boxShadow: "var(--orb-shadow)",
};

export const toolButton = (active, disabled) => ({
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "6px",
  minWidth: "34px",
  minHeight: "34px",
  padding: "0 8px",
  background: active ? "var(--orb-act)" : "var(--orb-raised)",
  border: active ? "1px solid var(--orb-act-edge)" : "1px solid var(--orb-line-soft)",
  borderRadius: "var(--orb-radius-in)",
  color: disabled ? "var(--orb-muted)" : active ? "var(--orb-act-ink)" : "var(--orb-text)",
  cursor: disabled ? "not-allowed" : "pointer",
  fontSize: "var(--orb-base)",
  fontWeight: 600,
  transition: "background 140ms, border-color 140ms",
});

export const pillButton = (active) => ({
  background: active ? "var(--orb-act)" : "var(--orb-raised)",
  border: active ? "1px solid var(--orb-act-edge)" : "1px solid var(--orb-line-soft)",
  borderRadius: "var(--orb-radius-in)",
  color: active ? "var(--orb-act-ink)" : "var(--orb-text)",
  cursor: "pointer",
  fontSize: "var(--orb-small)",
  fontWeight: 600,
  padding: "6px 11px",
});

export const navButton = (active) => ({
  display: "flex",
  alignItems: "center",
  gap: "10px",
  width: "100%",
  minHeight: "34px",
  padding: "0 10px",
  background: active ? "var(--orb-act)" : "transparent",
  border: `1px solid ${active ? "var(--orb-line)" : "transparent"}`,
  borderRadius: "var(--orb-radius-in)",
  color: active ? "var(--orb-act-ink)" : "var(--orb-text)",
  cursor: "pointer",
  fontSize: "var(--orb-base)",
  fontWeight: active ? 700 : 600,
  textAlign: "start",
});

export const sectionLabel = {
  color: "var(--orb-muted)",
  fontSize: "var(--orb-meta)",
  fontWeight: 700,
  letterSpacing: "0.09em",
  textTransform: "uppercase",
};

export const inputStyle = {
  width: "100%",
  padding: "0.5rem 0.65rem",
  borderRadius: "var(--orb-radius-in)",
  border: "1px solid var(--orb-line-soft)",
  backgroundColor: "var(--orb-raised)",
  color: "var(--orb-text)",
  fontSize: "var(--orb-base)",
  fontFamily: "inherit",
  boxSizing: "border-box",
};

export const labelDim = {
  color: "var(--orb-muted)",
  fontSize: "var(--orb-small)",
  fontWeight: 600,
  letterSpacing: "0.02em",
  textTransform: "uppercase",
};
