/*! Open Historia — the card and the bar of the country panel © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Shared by the country's figures (stats.jsx) and a person's (skills.jsx, lifeDossier.jsx).
import React from "react";

const within = (value) => Math.max(0, Math.min(100, Number(value) || 0));

export const cardStyle = {
    backgroundColor: "rgba(18,32,47,0.44)",
    border: "1px solid rgba(151,190,214,0.11)",
    borderRadius: "8px",
    padding: "0.6rem 0.7rem",
};

export const Bar = ({ value, color }) => (
    <div style={{ backgroundColor: "rgba(255,255,255,0.1)", borderRadius: "999px", height: "6px", overflow: "hidden" }}>
    <div style={{ backgroundColor: color, borderRadius: "999px", height: "100%", width: `${within(value)}%`, transition: "width 0.4s" }} />
    </div>
);
