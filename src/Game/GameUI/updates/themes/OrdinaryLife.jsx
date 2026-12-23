/*! Open Historia — An ordinary life: its banner © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The update that lets a game be lived as one person (runtime/person.js): a
// street at dusk where windows light up one after another and one of them is
// yours, and below it the page of a pocket diary, a day in the margin of each
// part. Flat shapes and flat colours.
import React from "react";

import { Plate, Reveal, forever, motion, noticeDate, useNarrow, useStill } from "../updateKit.jsx";
import { LIFE_INK, LIFE_LAMP, LIFE_NIGHT, LIFE_PAPER, LIFE_SERIF } from "./ordinaryLifeChrome.js";

const DAYS = ["Mon", "Wed", "Fri", "Sun"];
// Each house: where it stands, how wide and high it is, and its windows as [column, row].
const HOUSES = [
  { x: 0, width: 92, height: 96, colour: "#2b3746", windows: [[0, 0], [1, 1]] }, { x: 92, width: 74, height: 124, colour: "#334152", windows: [[0, 1], [1, 2]] },
  { x: 166, width: 108, height: 84, colour: "#26313f", windows: [[2, 0]] }, { x: 274, width: 88, height: 138, colour: "#364456", windows: [[0, 0], [1, 2]], yours: [1, 1] },
  { x: 362, width: 120, height: 100, colour: "#2b3746", windows: [[1, 0], [2, 1]] }, { x: 482, width: 78, height: 120, colour: "#334152", windows: [[0, 2]] }, { x: 560, width: 100, height: 90, colour: "#26313f", windows: [[0, 0], [2, 1]] },
];
const GROUND = 170;

const Street = ({ still }) => (
  <svg viewBox="0 0 660 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true" style={{ display: "block", height: "clamp(7rem, 30vw, 18rem)", width: "100%" }}>
    <rect width="660" height="200" fill={LIFE_NIGHT} />
    <circle cx="556" cy="34" r="13" fill="#dfe3e6" />
    {[[40, 28], [130, 18], [218, 40], [330, 14], [430, 34], [620, 22]].map(([x, y], index) => <circle key={x} cx={x} cy={y} r="1.3" fill="#dfe3e6" style={forever(still, "ohUpdTwinkle", 3200, index * 500, "ease-in-out")} />)}
    {HOUSES.map(({ x, width, height, colour, windows, yours }, house) => {
      const columns = Math.floor((width - 14) / 28);
      const rows = Math.floor((height - 16) / 32);
      const gap = (width - columns * 14) / (columns + 1);
      return (
        <g key={x}>
          <rect x={x} y={GROUND - height} width={width} height={height} fill={colour} />
          <rect x={x - 2} y={GROUND - height - 5} width={width + 4} height="6" fill="#18202a" />
          {Array.from({ length: columns * rows }, (_, index) => {
            const [column, row] = [index % columns, Math.floor(index / columns)];
            const mine = yours && yours[0] === column && yours[1] === row;
            const lit = mine || windows.some(([one, other]) => one === column && other === row);
            const box = { x: x + gap + column * (14 + gap), y: GROUND - height + 14 + row * 32, width: 14, height: 19 };
            return (
              <React.Fragment key={index}>
                <rect {...box} fill="#151c25" />
                {lit && <rect {...box} fill={mine ? LIFE_LAMP : "#a98f5c"} style={motion(still, "ohUpdFade", 900, mine ? 2100 : 500 + house * 190)} />}
                {mine && <g fill={LIFE_INK} style={motion(still, "ohUpdFade", 700, 2500)}><circle cx={box.x + 7} cy={box.y + 9} r="3" /><path d={`M${box.x + 1.5} ${box.y + 19}c0-5 2-7 5.5-7s5.5 2 5.5 7z`} /></g>}
              </React.Fragment>
            );
          })}
        </g>
      );
    })}
    <rect y={GROUND} width="660" height="30" fill="#131a22" />
    <rect y={GROUND + 13} width="660" height="1.5" fill="#3b4857" />
    <g style={{ "--oh-upd-from": "-90px", "--oh-upd-to": "700px", ...(still ? { transform: "translateX(120px)" } : forever(still, "ohUpdDrift", 15000)) }}>
      <rect y={GROUND - 17} width="66" height="24" rx="4" fill="#8f3f34" />
      {[6, 21, 36, 51].map((at) => <rect key={at} x={at} y={GROUND - 12} width="10" height="9" fill={LIFE_LAMP} />)}
      <circle cx="14" cy={GROUND + 8} r="5" fill="#0c1116" /><circle cx="52" cy={GROUND + 8} r="5" fill="#0c1116" />
    </g>
  </svg>
);

const OrdinaryLife = ({ banner, update }) => {
  const still = useStill();
  const narrow = useNarrow();
  return (
    <Plate surface={{ background: LIFE_PAPER, border: "1px solid #0f151c", borderRadius: "8px", color: LIFE_INK, fontFamily: LIFE_SERIF }}>
      <Street still={still} />
      <div style={{ padding: narrow ? "1.25rem 1.1rem 1.5rem" : "1.6rem 2.25rem 2rem" }}>
        <Reveal delay={250}>
          <div style={{ color: "#6f6353", fontSize: "0.95rem" }}>{noticeDate(update.date)}</div>
          <h2 style={{ fontSize: narrow ? "2rem" : "2.7rem", fontWeight: 700, lineHeight: 1.08, margin: "0.15rem 0 0.5rem", textWrap: "balance" }}>{banner.title}</h2>
          {banner.lead && <p style={{ fontSize: "1.15rem", lineHeight: 1.5, margin: 0, maxWidth: "62ch" }}>{banner.lead}</p>}
        </Reveal>
        <div style={{ marginTop: "1.1rem" }}>
          {(banner.sections ?? []).map((section, index) => (
            <Reveal key={section.heading} delay={500 + index * 160} style={{ borderTop: "1px solid #cfc3ab", display: "grid", gap: narrow ? "0.8rem" : "1.4rem", gridTemplateColumns: narrow ? "2.4rem 1fr" : "3.6rem 1fr", padding: "0.9rem 0" }}>
              <div aria-hidden="true" data-no-translate style={{ color: "#8f3f34", fontSize: narrow ? "1.05rem" : "1.3rem", lineHeight: 1.2, textAlign: "right" }}>{DAYS[index % DAYS.length]}</div>
              <div>
                <h3 style={{ fontSize: "1.25rem", fontWeight: 700, margin: "0 0 0.25rem" }}>{section.heading}</h3>
                {(section.items ?? []).map((item) => <p key={item} style={{ fontSize: "1.05rem", lineHeight: 1.5, margin: "0 0 0.35rem", maxWidth: "65ch" }}>{item}</p>)}
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </Plate>
  );
};

export default OrdinaryLife;
