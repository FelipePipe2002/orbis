/*! Orbis — Your next move, AGPL-3.0-or-later (see LICENSE). */
import React from "react";

import { ICONS, Plate, Reveal, Rule, forever, motion, noticeDate, useNarrow, useStill } from "../updateKit.jsx";
import { GOLD, PINE } from "./personalGoalsChrome.js";

const PAPER = "var(--orb-paper)";
const TRAIL = "M282 151 C305 125 397 149 425 128 S378 105 474 100 S555 134 608 114 S572 94 624 82 L662 68";
const PINES = [
  [22, 150, 1.6], [55, 165, 1.1], [109, 155, 0.65], [143, 166, 1.2], [180, 158, 0.85],
  [211, 169, 0.6], [239, 162, 1.2], [316, 125, 0.65], [343, 123, 0.95], [364, 126, 0.55],
  [557, 112, 0.5], [573, 110, 0.65], [723, 166, 1.1], [753, 152, 0.85], [811, 161, 1.25],
  [856, 147, 0.8], [890, 147, 1.55], [932, 131, 1.75],
];

// The phone crops the sides of the panorama, keeping the whole trail in view.
const MountainPass = ({ narrow }) => {
  const still = useStill();
  return (
    <svg aria-hidden="true" viewBox={narrow ? "140 0 680 172" : "0 0 960 172"} width="100%" style={{ display: "block", background: PAPER }}>
      <g transform="translate(402 88)" stroke="var(--orb-brass-lit)">
        {Array.from({ length: 33 }, (_, i) => <path key={i} transform={`rotate(${i * 5 - 80})`} d={i % 2 ? "M0 -46 V-82" : "M0 -46 V-120"} />)}
        <circle r="41" fill="#be6438" strokeWidth="2" />
        <circle r="36" fill="none" stroke={PAPER} />
      </g>
      <path fill="#829486" d="M0 39 L97 75 161 28 201 64 225 53 273 81 340 48 405 89 453 66 467 72 530 26 560 51 575 46 618 79 712 70 790 18 882 92 960 36 V172 H0Z" />
      <path fill="#f2dfb7" d="M299 69 L340 48 365 64 339 56 343 64 330 57Z M475 66 L530 26 560 51 575 46 592 59 572 52 557 58 536 39 544 61 521 45 508 58 512 48Z M738 53 L790 18 825 46 799 32 815 53 782 30Z" />
      <path fill="#41645b" d="M0 125 L141 55 186 84 263 42 318 86 364 71 438 115 541 67 595 103 698 78 752 54 792 82 870 34 960 91 V172 H0Z" />
      <path fill="#5d8074" d="M181 87 L263 42 223 87 261 59 227 113Z M285 101 L364 71 342 91 362 83 347 102Z M699 78 L752 54 724 88Z M760 102 L870 34 839 69 865 55 813 99Z" />
      <path fill="none" stroke={PINE} strokeWidth="2" strokeLinecap="round" d="M316 31 q7 -2 11 4 q3 -7 9 -8 M338 20 q5 0 7 4 q3 -5 7 -5 M308 45 q4 -1 7 3 q2 -5 6 -6" />
      <g style={{ transformOrigin: "662px 68px", ...forever(still, "ohUpdSway", 4000, 0, "ease-in-out") }}>
        <path fill="#a33f28" d="M662 19 Q677 14 687 20 T714 21 L701 30 714 40 Q699 45 687 38 T662 38Z" />
        <path fill="none" stroke={GOLD} d="M666 23 Q677 19 687 25 T705 26" />
        <path stroke={PINE} strokeWidth="3" d="M662 14 V68" />
        <circle cx="662" cy="14" r="3.5" fill={PINE} />
      </g>
      <path fill={PINE} stroke={GOLD} d="M-2 64 Q142 140 239 110 T383 100 Q476 66 541 99 L601 78 662 58 706 78 Q783 135 962 63 V175 H-2Z" />
      <path fill="none" stroke="#41645b" d="M22 95 Q142 159 263 116 L310 108 M145 144 Q205 144 249 129 M641 112 L701 88 758 114 M619 130 L701 96 754 119 M650 133 L704 109 723 116" />
      {PINES.map(([x, y, size]) => (
        <path key={x} transform={`translate(${x} ${y}) scale(${size})`} fill="var(--orb-panel)" d="M-2 0 V-13 L-17 -11 -6 -28 -14 -25 -5 -41 -10 -39 0 -68 10 -39 5 -41 14 -25 6 -28 17 -11 2 -13 V0Z" />
      ))}
      <path d={TRAIL} fill="none" stroke={GOLD} strokeWidth="3" strokeDasharray="600" style={{ "--oh-upd-length": 600, ...motion(still, "ohUpdDraw", 1350, 350, "linear") }} />
      {[[282, 151], [425, 128], [608, 114], [662, 68]].map(([cx, cy], i) => (
        <circle key={cx} cx={cx} cy={cy} r={i === 3 ? 6 : 4} fill={PINE} stroke={PAPER} strokeWidth="3" style={motion(still, "ohUpdFade", 280, 300 + i * 370)} />
      ))}
    </svg>
  );
};

const PersonalGoals = ({ banner, update }) => {
  const narrow = useNarrow(740);
  return (
    <Plate surface={{ color: "var(--orb-text)", background: "var(--orb-panel)", border: "1px solid var(--orb-brass)", borderRadius: "var(--orb-radius)" }}>
      <MountainPass narrow={narrow} />
      <div style={{
        padding: narrow ? "0.7rem 1rem" : "1rem 2rem 1.65rem", fontFamily: "var(--orb-body)", lineHeight: narrow ? 1.42 : 1.55,
        overflowWrap: "anywhere", borderTop: "1px solid var(--orb-brass-deep)",
      }}>
        <Reveal delay={120} style={{ textAlign: "center" }}>
          <time dateTime={update.date} style={{ color: "var(--orb-brass-lit)", font: "700 0.94rem/1 var(--orb-display)", letterSpacing: "0.12em", textTransform: "uppercase" }}>{noticeDate(update.date)}</time>
          <h2 style={{ color: GOLD, margin: "0.25rem 0 0.5rem", font: `700 ${narrow ? "1.9rem" : "2.8rem"}/1.05 var(--orb-display)` }}>{banner.title}</h2>
          <p style={{ margin: "auto", maxWidth: "45rem", textWrap: "balance", fontSize: narrow ? "0.92rem" : "1.03rem" }}>{banner.lead}</p>
        </Reveal>
        <Rule colour="var(--orb-brass)" margin={narrow ? "0.5rem 0" : "1.1rem 0"} />
        <div style={{ display: "grid", gridTemplateColumns: narrow ? "100%" : "repeat(3, minmax(0, 1fr))", gap: narrow ? "0.9rem" : "2rem" }}>
          {banner.sections.map(({ heading, icon, items }, i) => (
            <Reveal key={heading} delay={260 + i * 140}>
              <h3 style={{ color: GOLD, display: "flex", alignItems: "center", gap: "0.45rem", font: `700 ${narrow ? "1.3rem" : "1.45rem"}/1.15 var(--orb-display)`, margin: 0 }}>
                {ICONS[icon](19)}{heading}
              </h3>
              <ul style={{ padding: 0, listStyle: "none", margin: 0, fontSize: narrow ? "0.88rem" : "0.92rem" }}>
                {items.map(item => <li key={item} style={{ marginTop: narrow ? "0.3rem" : "0.45rem" }}>{item}</li>)}
              </ul>
            </Reveal>
          ))}
        </div>
      </div>
    </Plate>
  );
};

export default PersonalGoals;
