/*! Open Historia — whom to live as, in a scenario with people of its own © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The "Live as a person" tab of the new-game picker where the scenario has a world to live in
// (runtime/lifeWorld.js): one of its people, each on the day their life begins, or somebody new.
import { useMemo } from "react";
import { addGameDays, formatGameDateReadable, parseGameDate } from "../../runtime/gameDates.js";
import { ageOn, playable, stageTold } from "../../runtime/lifeWorld.js";
import PersonCreator, { PersonCountry } from "./PersonCreator.jsx";
import { countryForPerson, useDraft } from "./newGamePicker.js";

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
  return [ageOn(born, play.from) ?? play.age, school ? school.charAt(0).toUpperCase() + school.slice(1) : play.work, known && known !== life.sheet[0].unset ? known : ""].filter(Boolean);
};

const Detail = ({ life, one, busy, draft, countryOptions, onCreate, onBack }) => {
  const { play } = one;
  const summary = shortOf(life, one);
  const [country, setCountry] = useDraft(draft, "castCountry", "");
  const chosen = countryForPerson({ life, play, options: countryOptions, country });
  const begin = () => onCreate({ castId: one.id, name: one.name, country: chosen, date: play.from });
  return (
    <div style={{ display: "grid", gap: "0.8rem" }} data-cast-detail={one.id}>
      <div style={{ alignItems: "center", display: "flex", gap: "0.8rem" }}>
        <Initials name={one.name} size="3.2rem" />
        <div style={{ minWidth: 0 }}>
          <div data-no-translate style={{ fontSize: "var(--orb-title)", fontWeight: 700 }}>{one.name}</div>
          <div data-no-translate style={{ color: "var(--orb-brass-bright)", fontSize: "var(--orb-small)", fontWeight: 650 }}>{summary.join(" · ")}</div>
        </div>
      </div>
      {play.about && !summary.includes(play.about) && <p data-no-translate style={{ ...HINT, color: "var(--orb-text)" }}>{play.about}</p>}
      {play.trouble && <div><div style={LABEL}>What weighs on you</div><p data-no-translate style={{ ...HINT, marginTop: "0.2rem" }}>{play.trouble}</p></div>}
      <div><div style={LABEL}>It begins</div><p data-no-translate style={{ ...HINT, marginTop: "0.2rem" }}>{[formatGameDateReadable(play.from, "D MMMM YYYY"), play.town].filter(Boolean).join(", ")}</p></div>
      {!play.country && !life.country && <PersonCountry options={countryOptions} chosen={chosen} onChoose={setCountry} />}
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button type="button" className="oh-tap-row" disabled={!chosen || busy} onClick={begin} style={{ ...MAIN, flex: 1, opacity: !chosen || busy ? 0.5 : 1 }}>{busy ? "Creating…" : "Begin this life"}</button>
        {onBack && <button type="button" className="oh-tap-row" onClick={onBack} style={{ ...BUTTON, background: "var(--orb-raised)" }}>Back</button>}
      </div>
    </div>
  );
};

const NEW = "new";
const CastPicker = ({ life, world = "", isMobile, busy, onCreate, onCancel, countryOptions = [], draft }) => {
  const [chosen, setChosen] = useDraft(draft, "selected", "");
  // By the year a life begins in: from the year the scenario begins on, then what lies before it.
  const years = useMemo(() => {
    const first = parseGameDate(life.starts?.[0]?.date)?.year ?? 0;
    const groups = new Map();
    for (const one of playable(life)) { const { year } = parseGameDate(one.play.from) ?? { year: 0 }; groups.set(year, [...(groups.get(year) ?? []), one]); }
    return [...groups].sort(([a], [b]) => (a < first) - (b < first) || (a < first ? b - a : a - b));
  }, [life]);
  const one = years.flatMap(([, people]) => people).find((entry) => entry.id === chosen);
  const back = () => setChosen("");
  const detail = one && <Detail life={life} one={one} countryOptions={countryOptions} draft={draft} busy={busy} onCreate={onCreate} onBack={back} />;
  const creator = <PersonCreator life={life} world={world} draft={draft} countryOptions={countryOptions} busy={busy} onCreate={onCreate} onCancel={isMobile ? back : onCancel} />;
  const list = (
    <div style={{ display: "grid", gap: "0.9rem" }} data-cast-list="">
      <button type="button" className="oh-tap-row" aria-pressed={chosen === NEW} onClick={() => setChosen(NEW)} style={{ ...CARD, borderColor: chosen === NEW ? "var(--orb-line-chosen)" : "var(--orb-line-chosen)" }}>
        <span aria-hidden="true" style={{ color: "var(--orb-brass-bright)", flex: "0 0 2.1rem", fontSize: "var(--orb-title)", fontWeight: 700, textAlign: "center" }}>+</span>
        <span><b style={{ display: "block", fontSize: "var(--orb-base)" }}>Somebody new</b>{life.starts?.length > 1 && <span style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)" }}>A life of your own, in the year you choose</span>}</span>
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
                  <span style={{ color: "var(--orb-muted)", display: "block", fontSize: "var(--orb-small)", lineHeight: 1.35 }}>{shortOf(life, entry).join(" · ")}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
  if (isMobile && chosen) return chosen === NEW ? creator : detail;
  const intro = <p style={HINT}>Live as one of the people of this world, or as somebody nobody has heard of yet. What happens there happens in its time, unless you change it.</p>;
  if (isMobile) return <div style={{ display: "grid", gap: "0.9rem" }}>{intro}{list}<button type="button" className="oh-tap-row" onClick={onCancel} style={{ ...BUTTON, background: "var(--orb-raised)" }}>Cancel</button></div>;
  return (
    <div style={{ display: "grid", gap: "1.2rem", gridTemplateColumns: "minmax(0, 1.25fr) minmax(0, 1fr)", height: "100%" }}>
      <div style={{ minHeight: 0, overflowY: "auto", paddingRight: "0.5rem" }}>{list}</div>
      <div style={{ borderLeft: "1px solid var(--orb-line-soft)", minHeight: 0, overflowY: "auto", padding: "0 0.4rem 0 1.2rem" }}>
        {chosen === NEW ? creator : detail || <div style={{ display: "grid", gap: "0.9rem" }}>{intro}<button type="button" className="oh-tap-row" onClick={onCancel} style={{ ...BUTTON, background: "var(--orb-raised)", justifySelf: "start" }}>Cancel</button></div>}
      </div>
    </div>
  );
};

export default CastPicker;
