/*! Open Historia — character journal banners © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import React from "react";

import { Brackets, ICONS, Plate, Reveal, Rule, forever, motion, noticeDate, useNarrow, useStill } from "../updateKit.jsx";
import { CLOTH, FOIL } from "./characterJournalChrome.js";

const SHADOW = "#102824";
const COPPER = "#c08c4d";
const mirror = { transform: "scaleX(-1)", transformBox: "view-box", transformOrigin: "center" };

// A profile cut in two colours of foil. On the second cover a second reader faces the first.
const Cameo = ({ x, y, width, facing = false }) => (
  <svg x={x} y={y} width={width} height={width * 1.25} viewBox="0 0 160 200">
    <g style={facing ? mirror : undefined} fill={facing ? COPPER : FOIL}>
      <path d="M13 180 Q25 163 49 150 Q63 143 60 113 C29 91 19 52 45 25 C65 2 112 5 124 36 Q129 48 127 59 L132 65 L129 71 L142 91 Q142 95 130 96 L132 103 L126 107 L130 111 L126 116 Q130 134 113 130 L98 127 Q89 145 112 158 L146 180 Q84 214 13 180Z"/>
      <g fill={SHADOW}>
        <path d="M123 35 C117 50 97 42 95 65 L87 75 C76 62 68 78 80 94 L78 105 Q57 101 54 122 Q31 103 29 71 C20 14 72 3 99 13Z"/>
        <path d="M105 67 Q116 59 124 65 Q113 65 105 67 M109 72 L124 70 L117 76Z M97 126 L74 111 L94 136Z M57 141 Q68 158 108 155 Q77 168 54 146Z M54 150 L104 190 L49 153Z"/>
        {!facing && <path d="M59 97 C34 62 8 95 18 116 Q32 133 52 117Z"/>}
      </g>
      <g fill="none" stroke={facing ? COPPER : FOIL} strokeWidth="1.6">
        <path d="M28 72 C19 35 53 0 92 10 Q110 11 123 33 C92 20 93 71 54 58 M101 16 C77 8 43 31 42 51 M37 58 C38 90 67 77 64 102 M67 37 Q79 24 92 26 M32 89 Q36 109 52 111"/>
        {!facing && <path d="M34 85 C5 84 7 131 38 124 Q55 120 53 110 M20 108 Q26 124 42 116"/>}
      </g>
      <path d="M32 170 Q66 193 130 180 M40 165 Q68 184 114 177 M81 90 Q73 75 84 81" fill="none" stroke={SHADOW} strokeWidth="1.5"/>
    </g>
  </svg>
);

const Sprig = ({ flip }) => (
  <g style={flip ? mirror : undefined} fill={FOIL}>
    <path d="M155 351 Q57 337 31 243" stroke={FOIL} strokeWidth="2" fill="none"/>
    <path d="M40 269 Q19 253 24 222 Q39 241 40 269 M53 291 Q22 283 14 255 Q40 264 53 291 M71 314 Q33 312 26 288 Q52 293 71 314 M100 334 Q64 337 49 318 Q80 317 100 334 M131 346 Q104 363 81 344 Q106 337 131 346"/>
    <path fill={COPPER} d="M53 291 Q42 276 46 262 Q59 276 53 291 M73 316 Q58 302 63 285 Q77 301 73 316 M102 335 Q78 321 84 306 Q102 320 102 335 M131 347 Q108 339 108 323 Q128 331 131 347"/>
    <path d="M40 115 Q62 54 132 36 Q113 51 89 52 M66 74 Q53 78 49 94" stroke={FOIL} fill="none"/>
    <path d="M59 79 Q56 51 79 48 Q75 65 59 79 M82 58 Q86 33 108 29 Q100 49 82 58 M110 43 Q120 24 137 28 Q128 40 110 43"/>
  </g>
);

const Cover = ({ voices, narrow }) => {
  const still = useStill();
  return (
    <div aria-hidden="true" style={{ display: "grid", placeItems: "center", position: "relative", background: CLOTH, color: FOIL, boxShadow: "inset 0 0 30px #081d19" }}>
      <span style={{ position: "absolute", inset: 10, border: "1px solid #887446", outline: "1px solid #685d3c", outlineOffset: 3 }} />
      <Brackets inset="10px" colour={FOIL} length="1.6rem" />
      {narrow && <span style={{ position: "absolute", insetInline: "12%", borderTop: "3px double #887446" }} />}
      <svg className="oh-upd-svg" viewBox="0 0 300 392" style={{ width: narrow ? "auto" : "90%", height: narrow ? "6.6rem" : "auto", margin: narrow ? "0.4rem" : "1.8rem 0", position: "relative" }}>
        <ellipse cx="150" cy="196" rx="111" ry="140" fill={SHADOW} stroke={COPPER} />
        <ellipse cx="150" cy="196" rx="106" ry="135" fill="none" stroke={FOIL} strokeDasharray="1 5" strokeWidth="3" />
        <ellipse cx="150" cy="196" rx="116" ry="145" fill="none" stroke={FOIL} strokeWidth="2" strokeDasharray="840"
          style={{ "--oh-upd-length": 840, ...motion(still, "ohUpdDraw", 1600, 210) }} />
        <Sprig /><Sprig flip />
        <path fill={FOIL} d="M150 9 L155 30 L171 36 L155 41 L150 61 L145 41 L129 36 L145 30Z M150 336 L154 348 L165 351 L154 355 L150 370 L146 355 L135 351 L146 348Z"/>
        <path fill={SHADOW} d="M150 26 L154 36 L150 45 L146 36Z M150 345 L153 351 L150 358 L147 351Z"/>
        {voices ? (
          <>
            <Cameo x={55} y={153} width={101} />
            <Cameo x={144} y={153} width={101} facing />
            <path fill={FOIL} d="M120 109 Q137 107 148 116 V150 Q135 141 120 143Z M180 109 Q163 107 152 116 V150 Q165 141 180 143Z"/>
            <path fill="none" stroke={COPPER} strokeWidth="2" d="M115 115 V148 Q136 147 150 156 Q164 147 185 148 V115 M125 119 L143 123 M125 126 L143 130 M175 119 L157 123 M175 126 L157 130"/>
          </>
        ) : <Cameo x={63} y={89} width={174} />}
        {[[92, 121, 6], [125, 90, 4], [195, 105, 7], [222, 148, 4], [150, 84, 8], [164, 319, 3], [136, 319, 3]].map(([x, y, r], i) => (
          <svg key={x} x={x - r} y={y - r} width={2 * r} height={2 * r} viewBox="0 0 8 8">
            <path d="M4 0 L5 3 L8 4 L5 5 L4 8 L3 5 L0 4 L3 3Z" fill={FOIL} style={forever(still, "ohUpdTwinkle", 3400, -i * 630)} />
          </svg>
        ))}
      </svg>
    </div>
  );
};

const CharacterJournal = ({ banner, update }) => {
  const narrow = useNarrow(680);
  return (
    <Plate surface={{ display: "grid", gridTemplateColumns: narrow ? "100%" : "35% minmax(0, 1fr)", background: CLOTH, border: "1px solid var(--orb-brass)", borderRadius: "var(--orb-radius)" }}>
      <Cover narrow={narrow} voices={banner.scene === "voices"} />
      <div style={{
        position: "relative", padding: narrow ? "1.2rem" : "2.1rem 2.6rem", background: "var(--orb-paper)", color: "var(--orb-ink)",
        boxShadow: "var(--orb-shadow-paper)", borderInlineStart: narrow ? undefined : "6px double var(--orb-paper-edge)",
        fontFamily: "var(--orb-body)", lineHeight: 1.55, overflowWrap: "anywhere",
      }}>
        <span aria-hidden="true" style={{ position: "absolute", top: 0, insetInlineEnd: "7%", background: "#8d3e2b", width: narrow ? 18 : 29, height: narrow ? 31 : 52, clipPath: "polygon(0 0,100% 0,100% 100%,50% 80%,0 100%)" }} />
        <Reveal delay={150}>
          <time dateTime={update.date} style={{ display: "block", paddingInlineEnd: "16%", color: "var(--orb-ink-muted)", font: "700 0.95rem/1.25 var(--orb-display)", letterSpacing: "0.09em", textTransform: "uppercase" }}>{noticeDate(update.date)}</time>
          <h2 style={{ margin: "0.35rem 0 0.6rem", font: `700 ${narrow ? "1.85rem" : "2.65rem"}/1.05 var(--orb-display)` }}>{banner.title}</h2>
          <p style={{ margin: 0, fontSize: narrow ? "0.96rem" : "1.08rem" }}>{banner.lead}</p>
        </Reveal>
        <Rule colour="var(--orb-paper-edge)" margin={narrow ? "0.85rem 0" : "1.2rem 0"} />
        {banner.sections.map(({ heading, icon, items }, i) => (
          <Reveal key={heading} delay={320 + i * 120} style={{ marginTop: i ? "1rem" : 0 }}>
            <h3 style={{ display: "flex", alignItems: "center", gap: "0.5rem", color: CLOTH, margin: 0, font: `700 ${narrow ? "1.35rem" : "1.6rem"}/1.1 var(--orb-display)` }}>
              {ICONS[icon](20)}{heading}
            </h3>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, fontSize: narrow ? "0.9rem" : "1rem" }}>
              {items.map(item => (
                <li key={item} style={{ display: "flex", alignItems: "baseline", gap: "0.7rem", marginTop: "0.35rem" }}>
                  <span aria-hidden="true" style={{ flex: "none", background: "var(--orb-brass-deep)", width: 6, height: 6, transform: "translateY(-0.12em) rotate(45deg)" }} />
                  {item}
                </li>
              ))}
            </ul>
          </Reveal>
        ))}
      </div>
    </Plate>
  );
};

export default CharacterJournal;
