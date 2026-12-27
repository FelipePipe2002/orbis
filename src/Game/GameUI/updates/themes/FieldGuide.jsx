/*! Orbis — the field guide, AGPL-3.0-or-later (see LICENSE). */
import { Brackets, ICONS, Plate, Reveal, noticeDate, useNarrow } from "../updateKit.jsx";
import { BRASS, COVER, INK, VELLUM } from "./fieldGuideChrome.js";

// The three stops on the flyleaf echo the playable timeline. Reveal uses
// the notice kit's reduced-motion setting for the cover and each section.
function Flyleaf() {
  return <svg aria-hidden="true" viewBox="0 0 520 62" width="100%" fill="none" stroke={BRASS} strokeWidth="1.2">
    <path d="M0 31h91m22 0h118m58 0h118m22 0h91M6 27h76m356 0h76" opacity=".64" />
    <path d="m102 20 11 11-11 11-11-11zM418 20l11 11-11 11-11-11z" />
    {[102, 418].map(x => <circle key={x} cx={x} cy="31" r="3" fill={BRASS} />)}
    <circle cx="260" cy="31" r="24" />
    <circle cx="260" cy="31" r="20" strokeDasharray="1 3" />
    <path d="m260 2 5 24 24 5-24 5-5 24-5-24-24-5 24-5Z" />
    <path d="m260 2 5 24-5 5-5-5Z M231 31h58l-29 5Z M260 31v29l5-24Z" fill={BRASS} />
  </svg>;
}

export default function FieldGuide({ banner, update }) {
  const narrow = useNarrow();
  return (
    <Plate surface={{ background: COVER, color: VELLUM, border: "1px solid #927446", borderRadius: "4px" }}>
      <Brackets colour={BRASS} />
      <div style={{ padding: narrow ? "1.4rem 1rem" : "1.6rem 2.5rem 2rem", fontFamily: "Georgia, serif" }}>
        <Reveal delay={100} style={{ textAlign: "center" }}>
          <div style={{ color: BRASS, letterSpacing: ".12em", fontSize: ".85rem" }}>{noticeDate(update.date)}</div>
          <h2 style={{ fontSize: narrow ? "1.65rem" : "2.2rem", margin: ".4rem 0 0", color: VELLUM }}>{banner.title}</h2>
          <div style={{ maxWidth: "30rem", margin: "auto" }}><Flyleaf /></div>
          <p style={{ lineHeight: 1.5, margin: "0 auto 1rem", maxWidth: "57ch" }}>{banner.lead}</p>
        </Reveal>
        <div style={{ background: VELLUM, color: INK, paddingInline: narrow ? ".9rem" : "1.45rem" }}>
          {banner.sections.map(({ icon, heading, items }, i) => (
            <Reveal key={heading} delay={200 + 110 * i} style={{
              display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", gap: ".7rem",
              paddingBlock: ".9rem", borderTop: i ? "1px solid #b7a98b" : undefined,
            }}>
              <span aria-hidden="true" style={{ color: "#295247" }}>{ICONS[icon](21)}</span>
              <div>
                <h3 style={{ fontSize: "1.15rem", margin: 0, color: COVER }}>{heading}</h3>
                {items.map(item => <p key={item} style={{ fontSize: "1rem", lineHeight: 1.5, margin: ".32rem 0 0" }}>{item}</p>)}
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </Plate>
  );
}
