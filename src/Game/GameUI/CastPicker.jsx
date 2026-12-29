/*! Open Historia — whom to live as, in a scenario with people of its own © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import { useMemo, useState } from "react";
import { addGameDays, formatGameDateReadable, parseGameDate } from "../../runtime/gameDates.js";
import { ageOn, playable, stageTold } from "../../runtime/lifeWorld.js";
import PersonCreator, { PersonCountry } from "./PersonCreator.jsx";
import { countryForPerson, useDraft } from "./newGamePicker.js";
import { Button, Icon, Label, Letter, Row } from "./orbis/parts.jsx";

// A stage often names the school already. Keep a first sheet value only if
// it actually tells the player something else about this person.
const shortOf = (life, { born, play }) => {
  const school = play.entered ? stageTold(life, play.entered, addGameDays(play.from, 32)) : "";
  const known = school ? play.sheet?.[life.sheet?.[0]?.key] : "";
  const role = school ? school.charAt(0).toUpperCase() + school.slice(1) : play.work;
  const extra = known && known !== life.sheet[0].unset && !school.toLowerCase().includes(String(known).toLowerCase());
  return [ageOn(born, play.from) ?? play.age, role, extra && known].filter(value => value || value === 0);
};

const Detail = ({ life, one, busy, draft, countryOptions, onCreate, onBack }) => {
  const { play } = one;
  const summary = shortOf(life, one);
  const [country, setCountry] = useDraft(draft, "castCountry", "");
  const chosen = countryForPerson({ life, play, options: countryOptions, country });
  const begin = () => onCreate({ castId: one.id, name: one.name, country: chosen, date: play.from });
  return (
    <div className="creator-layout" data-cast-detail={one.id}>
      <div className="creator-scroll">
        <div className="cast-heading">
          <Letter name={one.name} />
          <div data-no-translate>
            <h3>{one.name}</h3>
            <span>{summary.join(" · ")}</span>
          </div>
        </div>
        {play.about && !summary.includes(play.about) && <p className="orb-paper orb-prose" data-no-translate>{play.about}</p>}
        {play.trouble && <div><Label>What weighs on you</Label><p data-no-translate>{play.trouble}</p></div>}
        <div><Label>It begins</Label><p data-no-translate>{[formatGameDateReadable(play.from, "D MMMM YYYY"), play.town].filter(Boolean).join(", ")}</p></div>
        {!play.country && !life.country && <PersonCountry options={countryOptions} chosen={chosen} onChoose={setCountry} />}
      </div>
      <div className="creator-actions">
        <Button onClick={onBack}>Back</Button>
        <Button primary disabled={!chosen || busy} onClick={begin}>{busy ? "Creating…" : "Begin this life"}</Button>
      </div>
    </div>
  );
};

const NEW = "new";
const CastPicker = ({ life, world = "", isMobile, busy, onCreate, onCancel, countryOptions = [], draft }) => {
  const [chosen, setChosen] = useDraft(draft, "selected", "");
  const [search, setSearch] = useState("");
  const cast = useMemo(() => playable(life), [life]);
  const one = cast.find(entry => entry.id === chosen);
  const query = search.trim().toLowerCase();
  // Filtering changes the list only. Keep the selected person and the
  // player's own draft even when the name falls outside the results.
  const years = useMemo(() => {
    const first = parseGameDate(life.starts?.[0]?.date)?.year ?? 0;
    const groups = new Map();
    for (const entry of cast) {
      if (query && !entry.name.toLowerCase().includes(query)) continue;
      const year = parseGameDate(entry.play.from)?.year ?? 0;
      if (!groups.has(year)) groups.set(year, []);
      groups.get(year).push(entry);
    }
    return [...groups].sort(([a], [b]) => (a < first) - (b < first) || (a < first ? b - a : a - b));
  }, [life, cast, query]);

  const back = () => setChosen("");
  const editor = one
    ? <Detail key={one.id} life={life} one={one} countryOptions={countryOptions} draft={draft} busy={busy} onCreate={onCreate} onBack={back} />
    : <PersonCreator life={life} world={world} draft={draft} countryOptions={countryOptions} busy={busy} onCreate={onCreate} onCancel={isMobile && cast.length ? back : onCancel} />;
  if (!cast.length || (isMobile && (one || chosen === NEW))) return editor;
  const list = (
    <div className="cast-list" data-cast-list="">
      <Row current={!one && !isMobile} aria-pressed={!one && !isMobile} onClick={() => setChosen(NEW)}>
        <Letter><Icon name="edit" /></Letter>
        <span><b>Somebody new</b>{life.starts?.length > 1 && <small>A life of your own, in the year you choose</small>}</span>
      </Row>
      {cast.length > 1 && <label className="cast-search">
        <Icon name="search" />
        <input className="orb-field" type="search" aria-label="Search the cast" placeholder="Search the cast" value={search} onChange={event => setSearch(event.target.value)} />
      </label>}
      <div className="cast-years">
        {!years.length && <p role="status" className="creator-hint">No matching characters.</p>}
        {years.map(([year, people]) => (
          <div key={year}>
            <Label className="orb-figure" data-no-translate>{year}</Label>
            {people.map(entry => (
              <Row key={entry.id} current={chosen === entry.id} data-cast={entry.id} aria-pressed={chosen === entry.id} onClick={() => setChosen(entry.id)}>
                <Letter name={entry.name} />
                <span data-no-translate>
                  <b>{entry.name}</b>
                  <small>{shortOf(life, entry).join(" · ")}</small>
                </span>
              </Row>
            ))}
          </div>
        ))}
      </div>
      {isMobile && <Button onClick={onCancel}>Cancel</Button>}
    </div>
  );
  if (isMobile) return list;
  return <div className="cast-picker">{list}{editor}</div>;
};

export default CastPicker;
