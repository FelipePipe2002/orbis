/*! Open Historia — whom to live as, in a scenario with people of its own © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The "Live as a person" tab of the new-game picker where the scenario has a world to live in
// (runtime/lifeWorld.js): one of its people, each on the day their life begins, or somebody new.
import { useMemo, useState } from "react";
import { addGameDays, formatGameDateReadable, parseGameDate } from "../../runtime/gameDates.js";
import { ageOn, playable, stageTold } from "../../runtime/lifeWorld.js";
import PersonCreator from "./PersonCreator.jsx";

const HINT = { color: "var(--orb-muted)", fontSize: "var(--orb-small)", lineHeight: 1.5, margin: 0 };
const LABEL = { color: "var(--orb-muted)", fontSize: "var(--orb-meta)", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" };
const CARD = { alignItems: "center", background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", cursor: "pointer", display: "flex", fontFamily: "inherit", gap: "0.65rem", minHeight: "3rem", padding: "0.45rem 0.6rem", textAlign: "start", width: "100%" };
const BUTTON = { border: "1px solid var(--orb-line)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", cursor: "pointer", fontFamily: "var(--orb-body)", fontSize: "var(--orb-base)", fontWeight: 700, minHeight: "2.6rem", padding: "0 1.1rem" };
const MAIN = { ...BUTTON, background: "var(--orb-act)", borderColor: "var(--orb-act-edge)", color: "var(--orb-act-ink)" };

const Initials = ({ name, size = "2.1rem" }) => (
  <span aria-hidden="true" data-no-translate style={{ alignItems: "center", background: "var(--orb-watch-bg)", border: "1px solid var(--orb-line-chosen)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-brass-bright)", display: "inline-flex", flex: "0 0 auto", fontSize: `calc(${size} * 0.36)`, fontWeight: 700, height: size, justifyContent: "center", width: size }}>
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
          <div data-no-translate style={{ fontSize: "var(--orb-title)", fontWeight: 700 }}>{one.name}</div>
          <div data-no-translate style={{ color: "var(--orb-brass-bright)", fontSize: "var(--orb-small)", fontWeight: 650 }}>{shortOf(life, one)}</div>
        </div>
      </div>
      <p data-no-translate style={{ ...HINT, color: "var(--orb-text)" }}>{play.about}</p>
      {play.trouble && <div><div style={LABEL}>What weighs on you</div><p data-no-translate style={{ ...HINT, marginTop: "0.2rem" }}>{play.trouble}</p></div>}
      <div><div style={LABEL}>It begins</div><p data-no-translate style={{ ...HINT, marginTop: "0.2rem" }}>{formatGameDateReadable(play.from, "D MMMM YYYY")}, {play.town}</p></div>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button type="button" className="oh-tap-row" disabled={busy} onClick={() => onBegin(one)} style={{ ...MAIN, flex: 1, opacity: busy ? 0.5 : 1 }}>{busy ? "Creating…" : "Begin this life"}</button>
        {onBack && <button type="button" className="oh-tap-row" onClick={onBack} style={{ ...BUTTON, background: "var(--orb-raised)" }}>Back</button>}
      </div>
    </div>
  );
};

const NEW = "new";
const CastPicker = ({ life, world = "", isMobile, busy, onCreate, onCancel }) => {
  const [chosen, setChosen] = useState("");
  const [draft] = useState(() => new Map());
  // By the year a life begins in: from the year the scenario begins on, then what lies before it.
  const years = useMemo(() => {
    const first = parseGameDate(life.starts?.[0]?.date)?.year ?? 0;
    const groups = new Map();
    for (const one of playable(life)) { const { year } = parseGameDate(one.play.from) ?? { year: 0 }; groups.set(year, [...(groups.get(year) ?? []), one]); }
    return [...groups].sort(([a], [b]) => (a < first) - (b < first) || (a < first ? b - a : a - b));
  }, [life]);
  const one = years.flatMap(([, people]) => people).find((entry) => entry.id === chosen);
  const begin = ({ id, name, play }) => onCreate({ castId: id, name, country: play.country || life.country, date: play.from });
  const creator = <PersonCreator life={life} world={world} draft={draft} busy={busy} onCreate={onCreate} onCancel={isMobile ? () => setChosen("") : onCancel} />;
  const list = (
    <div style={{ display: "grid", gap: "0.9rem" }} data-cast-list="">
      <button type="button" className="oh-tap-row" aria-pressed={chosen === NEW} onClick={() => setChosen(NEW)} style={{ ...CARD, borderColor: chosen === NEW ? "var(--orb-line-chosen)" : "var(--orb-line-chosen)" }}>
        <span aria-hidden="true" style={{ color: "var(--orb-brass-bright)", flex: "0 0 2.1rem", fontSize: "var(--orb-title)", fontWeight: 700, textAlign: "center" }}>+</span>
        <span><b style={{ display: "block", fontSize: "var(--orb-base)" }}>Somebody new</b><span style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)" }}>A life of your own, in the year you choose</span></span>
      </button>
      {years.map(([year, people]) => (
        <div key={year}>
          <div data-no-translate style={{ ...LABEL, marginBottom: "0.35rem" }}>{year}</div>
          <div style={{ display: "grid", gap: "0.4rem", gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 12.5rem), 1fr))" }}>
            {people.map((entry) => (
              <button key={entry.id} type="button" className="oh-tap-row" data-cast={entry.id} aria-pressed={chosen === entry.id} onClick={() => setChosen(entry.id)} style={{ ...CARD, ...(chosen === entry.id ? { background: "var(--orb-watch-bg)", borderColor: "var(--orb-line-chosen)" } : null) }}>
                <Initials name={entry.name} />
                <span data-no-translate style={{ minWidth: 0 }}>
                  <b style={{ display: "block", fontSize: "var(--orb-base)" }}>{entry.name}</b>
                  <span style={{ color: "var(--orb-muted)", display: "block", fontSize: "var(--orb-small)", lineHeight: 1.35 }}>{shortOf(life, entry)}</span>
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
  if (isMobile) return <div style={{ display: "grid", gap: "0.9rem" }}>{intro}{list}<button type="button" className="oh-tap-row" onClick={onCancel} style={{ ...BUTTON, background: "var(--orb-raised)" }}>Cancel</button></div>;
  return (
    <div style={{ display: "grid", gap: "1.2rem", gridTemplateColumns: "minmax(0, 1.25fr) minmax(0, 1fr)", height: "100%" }}>
      <div style={{ minHeight: 0, overflowY: "auto", paddingRight: "0.5rem" }}>{list}</div>
      <div style={{ borderLeft: "1px solid var(--orb-line-soft)", minHeight: 0, overflowY: "auto", padding: "0 0.4rem 0 1.2rem" }}>
        {chosen === NEW ? creator : one ? <Detail life={life} one={one} busy={busy} onBegin={begin} /> : <div style={{ display: "grid", gap: "0.9rem" }}>{intro}<button type="button" className="oh-tap-row" onClick={onCancel} style={{ ...BUTTON, background: "var(--orb-raised)", justifySelf: "start" }}>Cancel</button></div>}
      </div>
    </div>
  );
};

export default CastPicker;
