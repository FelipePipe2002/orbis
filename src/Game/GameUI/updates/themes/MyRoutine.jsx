/*! Orbis — Your everyday life, AGPL-3.0-or-later (see LICENSE). */
import React from "react";

import { ICONS, Plate, Reveal, Rule, motion, noticeDate, useNarrow, useStill } from "../updateKit.jsx";

const PAPER = "var(--orb-paper)";
const BRASS = "var(--orb-brass-bright)";
const SKY = "var(--orb-act-ink)";
const INK = "var(--orb-panel)";
const SLATE = "var(--orb-sea)";

// The tower strikes the hour as the first windows light up at dawn.
// Crop the outer roofs on a phone to keep the face of the clock legible.
const Morning = ({ narrow }) => {
  const still = useStill();
  return (
    <svg aria-hidden="true" viewBox={narrow ? "190 0 580 166" : "0 0 960 166"} style={{ display: "block", width: "100%", background: SKY }}>
      <g transform="translate(374 107)">
        <g style={motion(still, "ohUpdRise", 1450)}>
          {Array.from({ length: 29 }, (_, i) => <path key={i} transform={`rotate(${i * 6 - 84})`} d={i % 2 ? "M0 -61 V-80" : "M0 -61 V-118"} stroke="var(--orb-brass-lit)" />)}
          <circle r="55" fill="var(--orb-brass)" />
          <circle r="50" stroke={PAPER} fill="none" />
        </g>
      </g>
      <path stroke="var(--orb-brass-lit)" strokeLinecap="round" d="M18 38h119m5 0h19m-65 7h116m36 34h95m-37 7h61m174-51h38m7 0h69m97 17h169m4 0h22M662 72h130" />
      <path fill="none" stroke={SLATE} strokeWidth="2.5" strokeLinecap="round" d="M257 36q11 -1 16 6q2 -9 13 -12m-46 28q9 1 11 6q3 -7 11 -8M585 54q10 -3 17 4q1 -10 10 -12m10 15q7 -1 11 4q1 -6 8 -8" />
      <path fill="var(--orb-muted)" d="M0 77Q94 30 219 87T445 116Q537 73 650 91T824 85Q909 44 960 64V166H0Z" />
      <path fill={SLATE} d="M0 89L84 63L131 76L178 61L301 108L407 126L550 86L597 103L703 74L749 90L812 64L865 99L960 81V166H0Z" />
      <g transform="translate(480 83)" fill={INK} stroke={BRASS}>
        <path d="M-31 84V-22H31V84M-37 -22H37L20 -36L14 -46L0 -69L-14 -46L-20 -36Z" />
        <path d="M0 -76V-62M-31 -15H31M-30 39H30M-31 44H31M-24 50V84M24 50V84M-14 71V64a6 6 0 0 1 12 0V71M2 71V64a6 6 0 0 1 12 0V71" />
        <circle cy="-72" r="3" fill={BRASS} />
        <circle cy="12" r="22" fill={SLATE} />
        <circle cy="12" r="18" fill={PAPER} />
        <g transform="translate(0 12)" stroke={INK} strokeWidth="2">
          {Array.from({ length: 12 }, (_, i) => <path key={i} transform={`rotate(${i * 30})`} d="M0 -16V-13" />)}
          <path d="M0 0L-9 5" strokeLinecap="round" />
          <path d="M0 0V-12" strokeLinecap="round" style={motion(still, "ohUpdTurn", 950, 260)} />
          <circle r="2" />
        </g>
      </g>
      {[79, 115, 91, 121, 95, 133, 109, 126, 98, 82, 111, 77].map((top, i) => (
        <g key={i} transform={`translate(${i * 80} ${top})`}>
          <path fill={INK} stroke={BRASS} d="M-2 8L11 -11H68L82 8V100H-2Z" />
          <path fill={INK} stroke={BRASS} d="M20 -5V-22H28V-5M-1 8H57M57 100V8L68 -11" />
          {[10, 25, 40, 65].map((x, j) => (
            <g key={x}>
              <rect x={x} y="18" width="7" height="14" fill={SLATE} />
              {(j + i) % 3 === 1 && <rect x={x} y="18" width="7" height="14" fill={BRASS} style={motion(still, "ohUpdFade", 450, 310 + i * 60)} />}
              <rect x={x} y="43" width="7" height="14" fill={SLATE} />
            </g>
          ))}
          <path stroke={INK} strokeWidth="2" d="M0 23H80M0 48H80" />
        </g>
      ))}
    </svg>
  );
};

const MyRoutine = ({ banner, update }) => {
  const narrow = useNarrow(700);
  return (
    <Plate surface={{ background: INK, border: "1px solid var(--orb-brass)", borderRadius: "var(--orb-radius)", color: "var(--orb-text)", fontFamily: "var(--orb-body)" }}>
      <Morning narrow={narrow} />
      <div style={{ padding: narrow ? "0.8rem 1rem 1rem" : "1.1rem 2rem 1.8rem", overflowWrap: "anywhere", lineHeight: 1.55 }}>
        <Reveal delay={120} style={{ textAlign: "center" }}>
          <time dateTime={update.date} style={{ color: "var(--orb-brass-lit)", font: "600 1rem/1.2 var(--orb-display)" }}>{noticeDate(update.date)}</time>
          <h2 style={{ color: BRASS, margin: "0.2rem 0 0.5rem", font: `700 ${narrow ? "2rem" : "2.8rem"}/1.1 var(--orb-display)` }}>{banner.title}</h2>
          <p style={{ maxWidth: "39rem", margin: "auto", textWrap: "balance", fontSize: narrow ? "0.95rem" : "1.05rem" }}>{banner.lead}</p>
        </Reveal>
        <Rule colour="var(--orb-brass)" margin={narrow ? "0.8rem 0" : "1.1rem 0"} />
        <div style={{ display: "grid", gridTemplateColumns: narrow ? "1fr" : "1fr 1fr", gap: narrow ? "1rem" : "2.5rem" }}>
          {banner.sections.map(({ heading, items, icon }, i) => (
            <Reveal key={heading} delay={240 + i * 120}>
              <h3 style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: BRASS, font: "700 1.4rem/1.1 var(--orb-display)", margin: 0 }}>
                {ICONS[icon](19)}{heading}
              </h3>
              {items.map(line => <p key={line} style={{ fontSize: narrow ? "0.9rem" : "0.95rem", margin: "0.4rem 0 0" }}>{line}</p>)}
            </Reveal>
          ))}
        </div>
      </div>
    </Plate>
  );
};

export default MyRoutine;
