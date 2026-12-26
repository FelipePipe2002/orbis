/*! Open Historia — the card and the bar of the country panel © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Shared by the country's figures (stats.jsx) and a person's (skills.jsx, lifeDossier.jsx).
import React from "react";

const within = (value) => Math.max(0, Math.min(100, Number(value) || 0));

export const cardStyle = {
    backgroundColor: "var(--orb-sunken)",
    border: "1px solid var(--orb-line-soft)",
    borderRadius: "var(--orb-radius-in)",
    padding: "0.6rem 0.7rem",
};

export const Bar = ({ value, color }) => (
    <div style={{ backgroundColor: "var(--orb-hover)", borderRadius: "var(--orb-radius-in)", height: "6px", overflow: "hidden" }}>
    <div style={{ backgroundColor: color, borderRadius: "var(--orb-radius-in)", height: "100%", width: `${within(value)}%`, transition: "width 0.4s" }} />
    </div>
);
