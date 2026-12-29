/*! Open Historia — the character sheet notice © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import React from "react";

import { Brackets, ICONS, Plate, Reveal, Rule, forever, motion, noticeDate, useNarrow, useStill } from "../updateKit.jsx";
import { GOLD, SEAL } from "./characterPresetsChrome.js";

const BRONZE = "var(--orb-brass)";
const IVORY = "var(--orb-paper)";

// Each page has its own seal for writing, victory or keeping score.
const Quill = () => (
  <g strokeLinejoin="round">
    <path d="M-31 -29 H7 L-21 18 L-11 11 L-8 24 L10 15 L24 4 V29 H-31 Z" fill="none" stroke={GOLD} strokeWidth="2" />
    <path d="M-24 -20 H-5 M-24 -14 H-10 M-24 -8 H-16 M-24 22 H-18 M8 22 H16" stroke={GOLD} strokeWidth="2" />
    <path d="M-11 9 Q-6 -17 10 -28 L10 -20 L16 -33 Q27 -41 40 -41 L29 -27 L36 -29 L27 -16 L16 -13 L25 -12 Q21 -4 14 -2 L6 -2 L10 1 Q1 8 -11 9 Z" fill={IVORY} />
    <path d="M-11 9 Q-1 -10 28 -33 Q13 -17 6 -10 L-2 4 Z" fill={SEAL} />
    <path d="M-17 17 Q-2 -8 28 -33" fill="none" stroke={GOLD} strokeWidth="2" />
  </g>
);

const Cup = () => (
  <g>
    <path d="M-20 -24 H-36 Q-35 -2 -15 0 M20 -24 H36 Q35 -2 15 0" stroke={GOLD} fill="none" strokeWidth="4" />
    <path d="M-24 -29 H24 Q22 0 6 4 Q-1 8 5 19 L15 24 H-15 L-5 19 Q1 8 -6 4 Q-22 0 -24 -29" fill={IVORY} />
    <path d="M0 -23 L3 -16 L11 -14 L5 -10 L6 -2 L0 -7 L-6 -2 L-5 -10 L-11 -14 L-3 -16Z" fill={SEAL} />
    <path d="M-16 -23 Q-16 -8 -10 -4 Q-19 -12 -19 -23 M16 -23 Q16 -8 10 -4 Q19 -12 19 -23" fill={BRONZE} />
    <path d="M-26 -33 H26 V-29 H-26 Z M-6 7 H6 V11 H-6 Z M-18 26 H18 V30 H-18 Z" fill={GOLD} />
  </g>
);

const Tally = () => (
  <g strokeLinecap="round" fill="none">
    <rect x="-32" y="-24" width="64" height="48" rx="4" stroke={IVORY} strokeWidth="3" />
    <path d="M-16 31 H16 M-16 -31 H16" stroke={IVORY} strokeWidth="2" />
    <path d="M-15 -14 V14 M-5 -14 V14 M5 -14 V14 M15 -14 V14 M-22 10 L22 -10" stroke={GOLD} strokeWidth="4" />
  </g>
);

const Wing = ({ still, mirrored }) => (
  <g style={mirrored ? { transform: "scaleX(-1)", transformBox: "view-box", transformOrigin: "0 0" } : undefined}>
    <path d="M51 -29 L147 -9 L129 4 L140 22 L49 6Z" fill={SEAL} stroke={BRONZE} />
    <path d="M80 -18 L133 -8 M80 5 L125 13" stroke={GOLD} />
    <g stroke={BRONZE} fill="none">
      <path d="M146 0 H419 M78 29 C90 48 137 64 179 39 S248 0 282 25 S369 55 383 0" />
      <path d="M78 -29 C121 -66 163 -50 203 -24 S298 -4 321 -32 Q344 -59 379 -33" />
      <path d="M84 -36 Q139 -82 214 -23 S344 16 401 0" strokeDasharray="2 5" />
      <path d="M108 55 Q143 72 201 37 Q257 3 286 34 C320 68 389 42 401 0" strokeDasharray="2 5" />
    </g>
    {[[78, -32, -23], [129, 53, -5], [183, 36, -34], [287, 28, 22], [355, -44, 5]].map(([x, y, turn]) => (
      <g key={x} transform={`translate(${x} ${y}) rotate(${turn})`}>
        <path d="M0 0 Q1 -14 18 -10 Q13 -1 0 0 M10 0 Q25 -4 28 7 Q18 8 10 0" fill={GOLD} />
        <path d="M0 0 Q15 12 34 0" fill="none" stroke={BRONZE} />
      </g>
    ))}
    {[191, 304, 421].map((x, i) => (
      <g key={x} transform={`translate(${x} 0)`}>
        <path d="M0 -9 L9 0 L0 9 L-9 0 Z" fill="var(--orb-panel)" stroke={BRONZE} />
        <path d="M0 -6 L2 -2 L6 0 L2 2 L0 6 L-2 2 L-6 0 L-2 -2Z" fill={IVORY} style={forever(still, "ohUpdTwinkle", 2800, -i * 850)} />
      </g>
    ))}
  </g>
);

const Heraldry = ({ narrow, scene }) => {
  const still = useStill();
  return (
    <div aria-hidden="true" style={{ background: "var(--orb-panel)", position: "relative" }}>
      <span style={{ position: "absolute", inset: 9, border: "1px solid var(--orb-line)" }} />
      <Brackets inset="9px" length="1.4rem" colour={GOLD} />
      <svg className="oh-upd-svg" viewBox={narrow ? "-272 -88 544 176" : "-480 -88 960 176"} style={{ display: "block", width: "100%", height: narrow ? "6.9rem" : "10.5rem" }}>
        <Wing still={still} />
        <Wing still={still} mirrored />
        <circle r="77" fill="var(--orb-sunken)" stroke={BRONZE} />
        <circle r="72" fill="none" stroke={GOLD} strokeWidth="4" strokeDasharray="1 4.655" style={forever(still, "ohUpdSpin", 72000)} />
        <path d="M0 -68 L13 -59 L32 -59 L43 -44 L59 -34 L59 -16 L68 0 L59 16 L59 34 L43 44 L32 59 L13 59 L0 68 L-13 59 L-32 59 L-43 44 L-59 34 L-59 16 L-68 0 L-59 -16 L-59 -34 L-43 -44 L-32 -59 L-13 -59Z"
          fill={SEAL} stroke={BRONZE} strokeWidth="2" />
        <circle r="54" fill="none" stroke={GOLD} strokeWidth="1.8" strokeDasharray="340"
          style={{ "--oh-upd-length": 340, ...motion(still, "ohUpdDraw", 1300, 170) }} />
        <circle r="49" fill="none" stroke={GOLD} strokeDasharray="2 4" />
        <g style={motion(still, "ohUpdRise", 700, 300)}>{scene === "victory" ? <Cup /> : scene === "tally" ? <Tally /> : <Quill />}</g>
      </svg>
    </div>
  );
};

const CharacterPresets = ({ banner, update }) => {
  const narrow = useNarrow(700);
  return (
    <Plate surface={{ background: IVORY, color: "var(--orb-ink)", border: "1px solid var(--orb-brass)", borderRadius: "var(--orb-radius)" }}>
      <Heraldry narrow={narrow} scene={banner.scene} />
      <div style={{
        padding: narrow ? "1rem 1.25rem 1.2rem" : "1.3rem 2.5rem 2rem", fontFamily: "var(--orb-body)", lineHeight: 1.55,
        boxShadow: "var(--orb-shadow-paper)", borderTop: "4px double var(--orb-paper-edge)", overflowWrap: "anywhere",
      }}>
        <Reveal delay={120} style={{ textAlign: "center" }}>
          <time dateTime={update.date} style={{ color: SEAL, font: "700 0.94rem/1 var(--orb-display)", letterSpacing: "0.1em", textTransform: "uppercase" }}>{noticeDate(update.date)}</time>
          <h2 style={{ margin: "0.25rem 0 0.55rem", font: `700 ${narrow ? "1.9rem" : "2.85rem"}/1.04 var(--orb-display)` }}>{banner.title}</h2>
          <p style={{ margin: "auto", maxWidth: "44rem", textWrap: "balance", fontSize: narrow ? "0.92rem" : "1.03rem" }}>{banner.lead}</p>
        </Reveal>
        <Rule colour="var(--orb-paper-edge)" margin={narrow ? "0.75rem 0" : "1.1rem 0"} />
        <div style={{ display: "grid", gridTemplateColumns: narrow ? "100%" : "repeat(2, minmax(0, 1fr))", gap: narrow ? "0.9rem" : "3rem" }}>
          {banner.sections.map(({ heading, icon, items }, i) => (
            <Reveal key={heading} delay={280 + i * 150}>
              <h3 style={{ color: SEAL, display: "flex", alignItems: "center", gap: "0.45rem", font: `700 ${narrow ? "1.3rem" : "1.55rem"}/1.15 var(--orb-display)`, margin: 0 }}>
                {ICONS[icon](19)}{heading}
              </h3>
              <ul style={{ listStyle: "square", margin: 0, paddingInlineStart: "1.25rem", fontSize: narrow ? "0.88rem" : "0.96rem" }}>
                {items.map(item => <li key={item} style={{ paddingInlineStart: "0.1rem", marginTop: "0.35rem" }}>{item}</li>)}
              </ul>
            </Reveal>
          ))}
        </div>
      </div>
    </Plate>
  );
};

export default CharacterPresets;
