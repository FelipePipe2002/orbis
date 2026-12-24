/*! Open Historia — whom to live as, in a scenario with people of its own © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The "Live as a person" tab of the new-game picker where the scenario has a world to live in
// (runtime/lifeWorld.js): one of its people, each on the day their life begins, or somebody new.
import { useMemo, useState } from "react";
import { addGameDays, formatGameDateReadable, parseGameDate } from "../../runtime/gameDates.js";
import { ageOn, playable, stageTold } from "../../runtime/lifeWorld.js";
import PersonCreator from "./PersonCreator.jsx";

const HINT = { color: "rgba(255,255,255,0.68)", fontSize: "0.8rem", lineHeight: 1.5, margin: 0 };
const LABEL = { color: "rgba(255,255,255,0.55)", fontSize: "0.68rem", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" };
const CARD = { alignItems: "center", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 8, color: "#fff", cursor: "pointer", display: "flex", fontFamily: "inherit", gap: "0.65rem", minHeight: "3rem", padding: "0.45rem 0.6rem", textAlign: "left", width: "100%" };
const BUTTON = { border: "1px solid rgba(255,255,255,0.2)", borderRadius: 8, color: "#fff", cursor: "pointer", fontFamily: "sans-serif", fontSize: "0.86rem", fontWeight: 700, minHeight: "2.6rem", padding: "0 1.1rem" };
const MAIN = { ...BUTTON, background: "#e8c37a", borderColor: "#e8c37a", color: "#221a0a" };

const Initials = ({ name, size = "2.1rem" }) => (
  <span aria-hidden="true" data-no-translate style={{ alignItems: "center", background: "rgba(232,195,122,0.16)", border: "1px solid rgba(232,195,122,0.5)", borderRadius: "50%", color: "#e8c37a", display: "inline-flex", flex: "0 0 auto", fontSize: `calc(${size} * 0.36)`, fontWeight: 800, height: size, justifyContent: "center", width: size }}>
    {name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("")}
  </span>
);

// Their age, and what they do: of a pupil, the year they are in or about to begin, and what is set down of them first.
const shortOf = (life, { born, play }) => {
  const school = play.entered ? stageTold(life, play.entered, addGameDays(play.from, 32)) : "";
  const known = school ? play.sheet?.[life.sheet?.[0]?.key] : "";
  return [ageOn(born, play.from), school ? school.charAt(0).toUpperCase() + school.slice(1) : play.work, known && known !== life.sheet[0].unset ? known : ""].filter(Boolean).join(" · ");
};

const Detail = ({ life, one, busy, onBegin, onBack }) => {
  const { play } = one;
  return (
    <div style={{ display: "grid", gap: "0.8rem" }} data-cast-detail={one.id}>
      <div style={{ alignItems: "center", display: "flex", gap: "0.8rem" }}>
        <Initials name={one.name} size="3.2rem" />
        <div style={{ minWidth: 0 }}>
          <div data-no-translate style={{ fontSize: "1.15rem", fontWeight: 800 }}>{one.name}</div>
          <div data-no-translate style={{ color: "#e8c37a", fontSize: "0.8rem", fontWeight: 650 }}>{shortOf(life, one)}</div>
        </div>
      </div>
      <p data-no-translate style={{ ...HINT, color: "rgba(255,255,255,0.86)" }}>{play.about}</p>
      {play.trouble && <div><div style={LABEL}>What weighs on you</div><p data-no-translate style={{ ...HINT, marginTop: "0.2rem" }}>{play.trouble}</p></div>}
      <div><div style={LABEL}>It begins</div><p data-no-translate style={{ ...HINT, marginTop: "0.2rem" }}>{formatGameDateReadable(play.from, "D MMMM YYYY")}, {play.town}</p></div>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button type="button" className="oh-tap-row" disabled={busy} onClick={() => onBegin(one)} style={{ ...MAIN, flex: 1, opacity: busy ? 0.5 : 1 }}>{busy ? "Creating…" : "Begin this life"}</button>
        {onBack && <button type="button" className="oh-tap-row" onClick={onBack} style={{ ...BUTTON, background: "rgba(255,255,255,0.06)" }}>Back</button>}
      </div>
    </div>
  );
};

const NEW = "new";
const CastPicker = ({ life, world = "", isMobile, busy, onCreate, onCancel }) => {
  const [chosen, setChosen] = useState("");
  // By the year a life begins in: from the year the scenario begins on, then what lies before it.
  const years = useMemo(() => {
    const first = parseGameDate(life.starts?.[0]?.date)?.year ?? 0;
    const groups = new Map();
    for (const one of playable(life)) { const { year } = parseGameDate(one.play.from) ?? { year: 0 }; groups.set(year, [...(groups.get(year) ?? []), one]); }
    return [...groups].sort(([a], [b]) => (a < first) - (b < first) || (a < first ? b - a : a - b));
  }, [life]);
  const one = years.flatMap(([, people]) => people).find((entry) => entry.id === chosen);
  const begin = ({ id, name, play }) => onCreate({ castId: id, name, country: play.country || life.country, date: play.from });
  const creator = <PersonCreator life={life} world={world} busy={busy} onCreate={onCreate} onCancel={isMobile ? () => setChosen("") : onCancel} />;
  const list = (
    <div style={{ display: "grid", gap: "0.9rem" }} data-cast-list="">
      <button type="button" className="oh-tap-row" aria-pressed={chosen === NEW} onClick={() => setChosen(NEW)} style={{ ...CARD, borderColor: chosen === NEW ? "#e8c37a" : "rgba(232,195,122,0.45)" }}>
        <span aria-hidden="true" style={{ color: "#e8c37a", flex: "0 0 2.1rem", fontSize: "1.3rem", fontWeight: 700, textAlign: "center" }}>+</span>
        <span><b style={{ display: "block", fontSize: "0.88rem" }}>Somebody new</b><span style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.74rem" }}>A life of your own, in the year you choose</span></span>
      </button>
      {years.map(([year, people]) => (
        <div key={year}>
          <div data-no-translate style={{ ...LABEL, marginBottom: "0.35rem" }}>{year}</div>
          <div style={{ display: "grid", gap: "0.4rem", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 12.5rem), 1fr))" }}>
            {people.map((entry) => (
              <button key={entry.id} type="button" className="oh-tap-row" data-cast={entry.id} aria-pressed={chosen === entry.id} onClick={() => setChosen(entry.id)} style={{ ...CARD, ...(chosen === entry.id ? { background: "rgba(232,195,122,0.14)", borderColor: "#e8c37a" } : null) }}>
                <Initials name={entry.name} />
                <span data-no-translate style={{ minWidth: 0 }}>
                  <b style={{ display: "block", fontSize: "0.86rem" }}>{entry.name}</b>
                  <span style={{ color: "rgba(255,255,255,0.6)", display: "block", fontSize: "0.72rem", lineHeight: 1.35 }}>{shortOf(life, entry)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
  if (isMobile && chosen) return chosen === NEW ? creator : <Detail life={life} one={one} busy={busy} onBegin={begin} onBack={() => setChosen("")} />;
  const intro = <p style={HINT}>Live as one of the people of this world, or as somebody nobody has heard of yet. What happens there happens in its time, unless you change it.</p>;
  if (isMobile) return <div style={{ display: "grid", gap: "0.9rem" }}>{intro}{list}<button type="button" className="oh-tap-row" onClick={onCancel} style={{ ...BUTTON, background: "rgba(255,255,255,0.06)" }}>Cancel</button></div>;
  return (
    <div style={{ display: "grid", gap: "1.2rem", gridTemplateColumns: "minmax(0, 1.25fr) minmax(0, 1fr)", height: "100%" }}>
      <div style={{ minHeight: 0, overflowY: "auto", paddingRight: "0.5rem" }}>{list}</div>
      <div style={{ borderLeft: "1px solid rgba(255,255,255,0.12)", minHeight: 0, overflowY: "auto", padding: "0 0.4rem 0 1.2rem" }}>
        {chosen === NEW ? creator : one ? <Detail life={life} one={one} busy={busy} onBegin={begin} /> : <div style={{ display: "grid", gap: "0.9rem" }}>{intro}<button type="button" className="oh-tap-row" onClick={onCancel} style={{ ...BUTTON, background: "rgba(255,255,255,0.06)", justifySelf: "start" }}>Cancel</button></div>}
      </div>
    </div>
  );
};

export default CastPicker;
