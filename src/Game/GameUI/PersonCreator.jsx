/*! Open Historia — beginning a game as one person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The "Live as a person" tab of the new-game picker: who they are in the
// player's words, and where they live. The rest of their life is filled in once
// the game is open. Only importing a character from prose asks the AI for help.
import { useEffect, useMemo, useRef, useState } from "react";
import { isTouchPrimary } from "../../runtime/mobileUi.js";
import { fieldActive, fieldType, fieldsOf, MAX_VALUE, profileRows, sheetValues, startStats } from "../../runtime/lifeProfile.js";
import { LORE_MOST } from "../../runtime/lore.js";
import { copyToClipboard } from "../../runtime/clipboard.js";
import { compareGameDates, formatGameDateReadable, isGameDate } from "../../runtime/gameDates.js";
import { ABOUT_MOST, OPENING_MOST } from "../../runtime/person.js";
import { DROPPED_FIELD, MANY_SKILLS, NO_JSON, NO_NAME, ODD_DATE, TOO_LONG, creatorFields, personExample, personFromJson } from "../../runtime/personImport.js";
import { readCharacterText } from "../AI/gameplayLazy.js";
import { RULES_EXAMPLE, RULES_TOLD } from "./keptRules.jsx";
import { SkillEditor, editedSkills } from "./skills.jsx";
import { countryForPerson, useDraft } from "./newGamePicker.js";
import { Button, Icon, Label } from "./orbis/parts.jsx";
import { Bar } from "./statParts.jsx";
import "./orbis/characterCreator.css";

const SECTIONS = [
  ["character", "Character", "person"],
  ["backstory", "Backstory", "book"],
  ["skills", "Skills", "edit"],
  ["rules", "Rules", "orders"],
  ["import", "Import", "copy"],
];

const PROBLEM_TOLD = Object.freeze({
  [NO_JSON]: "There is no JSON in that which can be read. It begins with { and ends with }.",
  [NO_NAME]: "It has no name: write one.",
  [ODD_DATE]: "Its day could not be used: choose one.",
  [TOO_LONG]: "Something in it was too long and has been cut.",
  [MANY_SKILLS]: "It has more skills than there is room for: the last ones were left out.",
  [DROPPED_FIELD]: "Some fields were left out. Check their labels, choices and conditions.",
});
// (Read by the AI, the other way than by its brackets: AI/personText.js.)
const TEXT_PROBLEM = Object.freeze({
  name: PROBLEM_TOLD[NO_NAME], date: PROBLEM_TOLD[ODD_DATE], long: "It is longer than there is room for: the end of the story has been cut.", read: "The AI could not read that. Try again.",
});
const STEP_TOLD = Object.freeze({ sort: "Reading who this is…", who: "Putting who you are into the first person…" });
const TEXT_MOST = 60000;
const isJson = (text) => /^\s*(?:```\w*\s*)?\{/.test(text);
// The whole form out of what the player has written: a character as text, however long and in whatever form, or a JSON; and what to give
// another AI so that it writes one (runtime/personImport.js).
const FromText = ({ life, profile, world, first, busy, onRead, pasted, setPasted, onBack }) => {
  const [told, setTold] = useState([]);
  const [copied, setCopied] = useState("");
  const [step, setStep] = useState("");
  const asking = useRef(null);
  useEffect(() => () => asking.current?.abort(), []);
  const done = (person, problems, words) => {
    const warnings = problems.map(problem => words[problem]);
    if (!person) { setTold(warnings); return; }
    setPasted("");
    onRead(person, warnings);
  };
  const read = async (text) => {
    if (isJson(text)) { const { person, problems } = personFromJson(text, { first, profile }); done(person, problems, PROBLEM_TOLD); return; }
    asking.current?.abort();
    const own = asking.current = new AbortController();
    setTold([]);
    setStep("sort");
    try {
      const { person, problems } = await readCharacterText(text.slice(0, TEXT_MOST), { life, first, signal: own.signal, onStep: setStep });
      if (!own.signal.aborted) done(person, problems, TEXT_PROBLEM);
    } catch (failure) {
      if (own.signal.aborted) return;
      console.warn("[life] the character could not be read.", failure);
      setTold([failure?.message || TEXT_PROBLEM.read]);
    } finally { if (asking.current === own) { asking.current = null; setStep(""); } }
  };
  const stop = () => { asking.current?.abort(); asking.current = null; setStep(""); };
  const copy = async () => setCopied(await copyToClipboard(personExample({ life, profile, world })) ? "Copied. Paste it to any AI and write your idea at the end." : "That could not be copied.");
  return (
    <>
      <div className="creator-scroll" data-person-text="">
        <div className="creator-page creator-writing">
          <div className="creator-pair">
            <Label>Paste a character you have written</Label>
            <Button disabled={busy || Boolean(step)} onClick={copy}><Icon name="copy" />Copy an example for another AI</Button>
          </div>
          {copied && <span className="creator-hint" role="status">{copied}</span>}
          <span className="creator-hint">Paste a character sheet, a story, notes or JSON. The AI fills in the form and keeps your story in your words.</span>
          {told.map(line => <p role="alert" key={line}>{line}</p>)}
          <textarea className="orb-write creator-long" aria-label="Your character" autoFocus={!isTouchPrimary()} value={pasted} rows={10} maxLength={TEXT_MOST} disabled={Boolean(step)} placeholder="Paste it here" onChange={event => setPasted(event.target.value)} />
        </div>
      </div>
      <div className="creator-actions">
        {step ? <><Button onClick={stop}>Cancel</Button><span role="status">{STEP_TOLD[step]}</span></>
          : <><Button onClick={onBack}>Back</Button><Button primary disabled={busy || !pasted.trim()} onClick={() => void read(pasted)}>Fill in the form</Button></>}
      </div>
    </>
  );
};

export const PersonCountry = ({ options, chosen, onChoose }) => (
  <label><span className="creator-label">Your country</span>
    <select className="orb-field" value={chosen} disabled={!options.length} onChange={event => onChoose(event.target.value)}>
      <option value="">{options.length ? "Choose a country…" : "No countries found."}</option>
      {options.map(entry => <option key={entry.code} value={entry.code} data-no-translate>{entry.name}</option>)}
    </select>
  </label>
);

// The named starts and the calendar set the same day. Show the full
// description even when it takes two lines in a smaller window.
function StartDate({ life, start, setStart, first, isDay }) {
  const selected = life.starts.find(entry => entry.date === start);
  return (
    <div>
      <div className="creator-pair">
        <span className="creator-label">When it begins</span>
        {isDay && life.stages?.day && <span className="creator-hint"><span>The school year begins on</span>{" "}<span data-no-translate>{formatGameDateReadable(start.slice(0, 4) + "-" + life.stages.day, "D MMMM")}</span></span>}
      </div>
      <div className="creator-date">
        <div className="orb-field creator-select">
          <span aria-hidden="true">{selected ? <span data-no-translate>{selected.says}</span> : "A day of my own"}</span>
          <Icon name="down" />
          <select aria-label="When it begins" value={selected ? start : ""} onChange={event => { if (event.target.value) setStart(event.target.value); }}>
            {!selected && <option value="">A day of my own</option>}
            {life.starts.map(entry => <option key={entry.date} value={entry.date} data-no-translate>{entry.says}</option>)}
          </select>
        </div>
        <input className="orb-field" type="date" aria-label="The day it begins" value={start} min={first} onChange={event => setStart(event.target.value)} />
      </div>
      {!isDay && <span role="alert"><span>Choose a day from this one on:</span>{" "}<span data-no-translate>{formatGameDateReadable(first, "D MMMM YYYY")}</span></span>}
    </div>
  );
}

// A scenario may supply its own country, money and days to begin on.
function ProfileInputs({ profile, values, setValues }) {
  const fields = creatorFields(profile);
  const stats = Object.entries(startStats(profile));
  if (!fields.length && !stats.length) return null;
  return (
    <section className="creator-page">
      {!!fields.length && <div className="creator-fields">
        {fields.filter(field => fieldActive(field, fields, values)).map(field => {
          const props = {
            className: "orb-field", value: values[field.key] ?? "",
            onChange: event => setValues({ ...values, [field.key]: event.target.value }),
          };
          return <label key={field.key}>
            <span className="creator-label" data-no-translate>{field.key}</span>
            {fieldType(field) === "choice"
              ? <select {...props}>{!field.initial && <option value="">—</option>}{field.of.map(value => <option key={value} value={value} data-no-translate>{value}</option>)}</select>
              : <input {...props} type={field.type === "number" ? "number" : "text"} step={field.type === "number" ? "any" : undefined} maxLength={MAX_VALUE} placeholder={field.initial || (field.asks ? "Let the story decide" : "")} />}
          </label>;
        })}
      </div>}
      {!!stats.length && <div>
        <Label>Starting stats</Label>
        <div className="creator-stats" data-no-translate>
          {stats.map(([key, value]) => <div key={key}>
            <div className="creator-pair"><span>{key}</span><span className="orb-figure">{value}/100</span></div>
            <Bar value={value} color="var(--orb-brass-lit)" />
          </div>)}
        </div>
      </div>}
    </section>
  );
}

const PersonCreator = ({ countryOptions = [], defaultCountry = "", life = null, profile = life, world = "", draft = null, onCreate, onCancel, busy }) => {
  const [pasted, setPasted] = useDraft(draft, "pasted", "");
  const [section, setSection] = useDraft(draft, "section", pasted ? "import" : "character");
  const [messages, setMessages] = useState([]);
  const scroll = useRef(null);
  useEffect(() => { scroll.current.scrollTop = 0; }, [section]);
  const [start, setStart] = useDraft(draft, "start", life?.starts?.[0]?.date ?? "");
  const [name, setName] = useDraft(draft, "name", "");
  const [about, setAbout] = useDraft(draft, "about", "");
  const [loreText, setLoreText] = useDraft(draft, "loreText", "");
  const [trueName, setTrueName] = useDraft(draft, "trueName", "");
  const [rules, setRules] = useDraft(draft, "rules", "");
  const [opening, setOpening] = useDraft(draft, "opening", "");
  const [country, setCountry] = useDraft(draft, "country", "");
  const [town, setTown] = useDraft(draft, "town", "");
  const [pay, setPay] = useDraft(draft, "pay", "");
  const [unit, setUnit] = useDraft(draft, "unit", "");
  const [fields, setFields] = useDraft(draft, "fields", {});
  const values = { ...Object.fromEntries(fieldsOf(profile).map(field => [field.key, field.initial ?? ""])), ...fields };
  const [skills, setSkills] = useDraft(draft, "skills", []);
  const options = useMemo(() => [...countryOptions].sort((a, b) => a.name.localeCompare(b.name)), [countryOptions]);
  const chosen = countryForPerson({ life, options, country, defaultCountry });
  const amount = Number(pay.replace(/[^\d]/g, "")) || 0;
  // Named dates are suggestions. A custom start can be any day from the earliest one onward.
  const first = useMemo(() => (life?.starts ?? []).map((entry) => entry.date).sort(compareGameDates)[0] ?? "", [life]);
  const isDay = !life || !first || (isGameDate(start) && compareGameDates(start, first) >= 0);
  const ready = Boolean(name.trim() && chosen && isDay) && !busy;
  const fill = (person, warnings) => {
    setSection("character");
    setMessages(warnings);
    setFields(person.fields ?? {});
    setName(person.name); setAbout(person.about); setLoreText(person.loreText); setTrueName(person.trueName); setTown(person.town); setRules(person.rules); setOpening(person.opening); setSkills(person.skills);
    if (person.date && life) setStart(person.date);
    if (!life) { setPay(person.pay); setUnit(person.unit); }
    if (life?.country) return;
    const land = String(person.country ?? "").toLowerCase();
    setCountry(options.find((entry) => [entry.name, entry.code].some((said) => String(said).toLowerCase() === land))?.code ?? "");
  };
  const submit = (event) => {
    event.preventDefault();
    if (ready && section !== "import") onCreate({ name: name.trim(), about: about.trim(), loreText: loreText.trim(), trueName: trueName.trim(), rules: rules.trim(), opening: opening.trim(), country: chosen, town: town.trim(), pay: amount, unit: unit.trim(), skills: editedSkills(skills), ...(fieldsOf(profile).length ? { fields: sheetValues(profileRows(profile, values)) } : {}), ...(start ? { date: start } : null) });
  };
  return (
    <form onSubmit={submit} className="creator-layout">
      <div className="orb-tabs creator-tabs" role="group" aria-label="Character creation">
        {SECTIONS.map(([key, title, icon]) => (
          <button key={key} type="button" className="orb-tab" aria-pressed={section === key} onClick={() => { setSection(key); setMessages([]); }}>
            <Icon name={icon} />{title}
          </button>
        ))}
      </div>
      <div className="creator-scroll" ref={scroll} hidden={section === "import"}>
        <div className="creator-page" hidden={section !== "character"}>
          {messages.length > 0 && <div role="status">{messages.map(message => <p key={message}>{message}</p>)}</div>}
          {!life && <p className="creator-hint">Live an ordinary life while the world goes on around you. You decide what you set out to do; other people, your money and the news do the rest. Governing the country is somebody else&apos;s work.</p>}
          <div className="creator-fields">
            <label><span className="creator-label">Your name</span><input className="orb-field" autoFocus={!life && !isTouchPrimary()} value={name} maxLength={60} onChange={event => setName(event.target.value)} placeholder={life ? "" : "Carlos Gomez"} /></label>
            {!life?.country && <PersonCountry options={options} chosen={chosen} onChoose={setCountry} />}
            <label><span className="creator-label">Town (optional)</span><input className="orb-field" value={town} maxLength={80} onChange={event => setTown(event.target.value)} /></label>
          </div>
          {life?.starts?.length > 1 && <StartDate life={life} start={start} setStart={setStart} first={first} isDay={isDay} />}
          <label>
            <span className="creator-label">Who you are</span>
            <textarea className="orb-write" value={about} rows={4} maxLength={ABOUT_MOST} onChange={event => setAbout(event.target.value)} placeholder={life ? life.example : "34, an electrician at a small firm. Married to Ana, a nurse. I dream of a workshop of my own."} />
            <span className="creator-hint">Age, work, family, what you want. Whatever you leave out, the AI fills in.</span>
          </label>
          <label>
            <span className="creator-label">Where it begins (optional)</span>
            <textarea className="orb-write" value={opening} rows={3} maxLength={OPENING_MOST} onChange={event => setOpening(event.target.value)} placeholder={life?.stages?.place ? "I sit alone in the last compartment of the train to school. It is raining, and somebody opens the door…" : "I stand at the counter of the bank. It is Monday morning, and the clerk has just read my letter…"} />
            <span className="creator-hint">Set the scene for your first event. Where are you, who is there and what is about to happen?</span>
          </label>
          <ProfileInputs profile={profile} values={values} setValues={setFields} />
          {!life && <div>
            <span className="creator-label">Pay a month (optional)</span>
            <div className="creator-pay">
              <input className="orb-field" aria-label="Pay a month" inputMode="numeric" value={pay} maxLength={15} onChange={event => setPay(event.target.value)} />
              <input className="orb-field" aria-label="Currency" value={unit} maxLength={20} placeholder="pesos" onChange={event => setUnit(event.target.value)} />
            </div>
            <span className="creator-hint">Left empty, it is worked out in dollars from your country&apos;s wealth.</span>
          </div>}
        </div>
        <div className="creator-page creator-writing" hidden={section !== "backstory"}>
          <label>
            <span className="creator-label">Your real name, if you live under another</span>
            <input className="orb-field" value={trueName} maxLength={60} onChange={event => setTrueName(event.target.value)} />
            <span className="creator-hint">Only your family and those who know your secret use this name. Everyone else uses the name on the Character tab.</span>
          </label>
          <div className="creator-writing">
            <div className="creator-pair">
              <span className="creator-label">The story behind you: family, past, secrets (optional)</span>
              <span className="creator-hint orb-figure" data-no-translate>{loreText.length.toLocaleString("en-US")} / {LORE_MOST.toLocaleString("en-US")}</span>
            </div>
            <textarea className="orb-write creator-long" aria-label="The story behind you" value={loreText} rows={12} maxLength={LORE_MOST} onChange={event => setLoreText(event.target.value)} />
            <span className="creator-hint">Your story stays in your words. Say what is secret and who knows it.</span>
          </div>
        </div>
        <div className="creator-page" hidden={section !== "skills"}>
          <Label>What you are good at (optional)</Label>
          <SkillEditor skills={skills} disabled={busy} onChange={setSkills} />
        </div>
        <div className="creator-page creator-writing" hidden={section !== "rules"}>
          <label className="creator-writing">
            <span className="creator-label">Your rules for this game (optional)</span>
            <textarea className="orb-write creator-long" aria-label="Your rules for this game" value={rules} rows={10} maxLength={4000} placeholder={RULES_EXAMPLE} onChange={event => setRules(event.target.value)} />
            <span className="creator-hint">{RULES_TOLD}</span>
          </label>
        </div>
      </div>
      {section === "import" && <FromText life={life} profile={profile} world={world} first={first} busy={busy} onRead={fill} pasted={pasted} setPasted={setPasted} onBack={() => setSection("character")} />}
      <div className="creator-actions" hidden={section === "import"}>
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" primary disabled={!ready}>{busy ? "Creating…" : "Begin this life"}</Button>
      </div>
    </form>
  );
};

export default PersonCreator;
