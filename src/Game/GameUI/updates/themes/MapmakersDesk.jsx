/*! Orbis — the surveyor's compass and a charted passage, AGPL-3.0-or-later (see LICENSE). */
import React from "react";
import { Cut, Icon, Label, Meta, Section } from "../../orbis/parts.jsx";
import { Plate, motion, noticeDate, useNarrow, useStill } from "../updateKit.jsx";
import "./mapmakersDesk.css";

// The route is drawn once, from the harbour to the headland. With motion
// off its dashed ink is already in place.
function Chart({ still }) {
  return (
    <svg aria-hidden="true" className="desk-chart" viewBox="0 0 320 244" fill="none" stroke="currentColor">
      <path d="M1 28v185m318-185v185M8 18h304M8 226h304" opacity=".5" />
      <g stroke="var(--orb-line)">
        {[30, 70, 110, 150, 190, 230, 270].map(x => <path key={x} d={`M${x} 18v208`} />)}
        {[52, 86, 120, 154, 188].map(y => <path key={y} d={`M1 ${y}h318`} />)}
        <path d="m2 24 316 195M1 218 318 22M106 18 216 226M106 226 216 18" />
      </g>
      <path fill="var(--orb-raised)" d="M2 64 15 72l5 19 26 7-11 16 14 16 15 2-7 15 14 9-19 23-19 1-12 17-19 8ZM318 25l-30 6-15 25-24 3 6 23 16 8-7 13 9 18 20 2 9 25 16 7Z" />
      <path opacity=".6" d="m2 54 20 13 6 18 30 10-14 19 10 10 22 6-9 14 15 11-26 31-17 1-10 16-21 15M318 167l-22-10-10-26-19-4-14-23 9-12-15-7-10-31 28-6 13-26" />
      <g transform="translate(158 105)">
        <circle r="65" stroke="var(--orb-line)" />
        <circle r="59" strokeDasharray="1 4.15" strokeWidth="5" />
        <circle r="54" fill="var(--orb-sunken)" />
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 45}) scale(${i % 2 ? .62 : 1})`}>
            <path d="M0-77 10-10 0 0-10-10Z" fill="var(--orb-panel)" />
            <path d="M0-77 10-10 0 0Z" fill="currentColor" />
          </g>
        ))}
        <circle r="8" fill="var(--orb-panel)" />
        <circle r="3" fill="currentColor" />
      </g>
      <path d="M53 163Q192 272 267 87" pathLength="1" strokeWidth="2" strokeDasharray="1" style={motion(still, "orbSurvey", 900, 280)} />
      <path d="m48 158 10 10m0-10-10 10m214-86 10 10m0-10-10 10" strokeWidth="2" />
    </svg>
  );
}

export default function MapmakersDesk({ banner, update }) {
  const still = useStill();
  const narrow = useNarrow(740);
  return (
    <Plate surface={{ background: "var(--orb-panel)", border: "1px solid var(--orb-line)", borderRadius: "var(--orb-radius)", boxShadow: "var(--orb-shadow)" }}>
      <Cut />
      <div className="desk-notice">
        <div>
          <Meta>{noticeDate(update.date)}</Meta>
          <h1 dir="auto">{banner.title}</h1>
          <p dir="auto">{banner.lead}</p>
        </div>
        {!narrow && <Chart still={still} />}
        <div className="desk-columns">
          {banner.sections.map(section => (
            <Section key={section.heading}>
              <Label><Icon name={({ eye: "search", note: "news", sun: "time", people: "person", gear: "settings" })[section.icon] ?? section.icon} />{section.heading}</Label>
              {section.items.map(item => <p key={item} dir="auto">{item}</p>)}
            </Section>
          ))}
        </div>
        {narrow && <div className="desk-stamp"><Chart still={still} /></div>}
      </div>
    </Plate>
  );
}
