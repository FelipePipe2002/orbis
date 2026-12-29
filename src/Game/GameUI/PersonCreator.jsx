/*! Open Historia — beginning a game as one person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The "Live as a person" tab of the new-game picker: who they are in the
// player's words, and where they live. The rest of their life is filled in once
// the game is open (life.jsx, runtime/person.js), so nothing is asked of the AI here.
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

const LABEL = { color: "var(--orb-text)", display: "block", fontSize: "var(--orb-small)", fontWeight: 700, marginBottom: "0.3rem" };
const FIELD = { background: "var(--orb-sunken)", border: "1px solid var(--orb-line)", borderRadius: "var(--orb-radius-in)", boxSizing: "border-box", color: "var(--orb-text)", fontFamily: "var(--orb-body)", fontSize: "var(--orb-base)", minHeight: "2.5rem", padding: "0.55rem 0.7rem", width: "100%" };
const HINT = { color: "var(--orb-muted)", fontSize: "var(--orb-small)", lineHeight: 1.45, marginTop: "0.3rem" };
const OPTION = { background: "var(--orb-panel)", color: "var(--orb-text)" };
const PAIR = { display: "grid", gap: "0.8rem", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))" };
const BUTTON = { border: "1px solid var(--orb-line)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", cursor: "pointer", fontFamily: "var(--orb-body)", fontSize: "var(--orb-base)", fontWeight: 700, minHeight: "2.6rem", padding: "0 1.1rem" };

const LINK = { background: "none", border: "none", color: "var(--orb-brass-bright)", cursor: "pointer", fontFamily: "var(--orb-body)", fontSize: "var(--orb-small)", fontWeight: 700, minHeight: "2rem", padding: 0 };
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
const FromText = ({ life, profile, world, first, busy, onRead, draft }) => {
  const [pasted, setPasted] = useDraft(draft, "pasted", "");
  const [open, setOpen] = useState(Boolean(pasted));
  const [told, setTold] = useState([]);
  const [copied, setCopied] = useState("");
  const [step, setStep] = useState("");
  const asking = useRef(null);
  useEffect(() => () => asking.current?.abort(), []);
  const done = (person, problems, words) => {
    setTold(person ? ["Everything is filled in. Look it over, then begin.", ...problems.map((problem) => words[problem])] : problems.map((problem) => words[problem]));
    if (!person) return;
    onRead(person);
    setPasted("");
    setOpen(false);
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
    <div data-person-text="" style={{ background: "var(--orb-watch-bg)", border: "1px solid var(--orb-line-chosen)", borderRadius: "var(--orb-radius-in)", padding: "0.35rem 0.8rem 0.45rem" }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0 1.4rem" }}>
        <button type="button" className="oh-tap-row" aria-expanded={open} disabled={busy || Boolean(step)} style={LINK} onClick={() => { setOpen(!open); setTold([]); }}>Paste a character you have written</button>
        <button type="button" className="oh-tap-row" disabled={busy || Boolean(step)} style={LINK} onClick={copy}>Copy an example for another AI</button>
      </div>
      {open && (
        <div style={{ display: "grid", gap: "0.5rem", margin: "0.3rem 0 0.4rem" }}>
          <span style={{ ...HINT, marginTop: 0 }}>Any text will do, short or long: a sheet with headings, a story, notes, or JSON. The AI puts each part where it belongs, and your story stays in your words.</span>
          <textarea aria-label="Your character" autoFocus={!isTouchPrimary()} value={pasted} rows={9} maxLength={TEXT_MOST} disabled={Boolean(step)} placeholder="Paste it here" style={{ ...FIELD, fontFamily: "var(--orb-body)", fontSize: "var(--orb-small)", lineHeight: 1.45, resize: "vertical" }} onChange={(event) => setPasted(event.target.value)} />
          <div style={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: "0.5rem 1rem" }}>
            <button type="button" className="oh-tap-row" disabled={!pasted.trim() || Boolean(step)} style={{ ...BUTTON, background: "var(--orb-raised)", minHeight: "2.2rem", opacity: pasted.trim() && !step ? 1 : 0.5 }} onClick={() => void read(pasted)}>Fill in the form</button>
            {step && <><span role="status" style={{ ...HINT, marginTop: 0 }}>{STEP_TOLD[step]}</span><button type="button" className="oh-tap-row" style={LINK} onClick={stop}>Cancel</button></>}
          </div>
        </div>
      )}
      <div role="status">{[...told, copied].filter(Boolean).map((line) => <p key={line} style={{ ...HINT, margin: "0.2rem 0 0" }}>{line}</p>)}</div>
    </div>
  );
};

export const PersonCountry = ({ options, chosen, onChoose }) => (
  <label><span style={LABEL}>Your country</span>
    <select value={chosen} disabled={!options.length} onChange={event => onChoose(event.target.value)} style={FIELD}>
      <option value="" style={OPTION}>{options.length ? "Choose a country…" : "No countries found."}</option>
      {options.map(entry => <option key={entry.code} value={entry.code} style={OPTION} data-no-translate>{entry.name}</option>)}
    </select>
  </label>
);

// A scenario may supply its own country, money and days to begin on.
function ProfileInputs({ profile, values, setValues }) {
  const fields = creatorFields(profile);
  const stats = Object.entries(startStats(profile));
  if (!fields.length && !stats.length) return null;
  return (
    <section style={{ display: "grid", gap: "0.6rem" }}>
      {!!fields.length && <div style={PAIR}>
        {fields.filter(field => fieldActive(field, fields, values)).map(field => {
          const props = {
            style: FIELD, value: values[field.key] ?? "",
            onChange: event => setValues({ ...values, [field.key]: event.target.value }),
          };
          return <label key={field.key}>
            <span style={LABEL} data-no-translate>{field.key}</span>
            {fieldType(field) === "choice"
              ? <select {...props}>{!field.initial && <option value="">—</option>}{field.of.map(value => <option key={value} value={value} data-no-translate>{value}</option>)}</select>
              : <input {...props} type={field.type === "number" ? "number" : "text"} step={field.type === "number" ? "any" : undefined} maxLength={MAX_VALUE} placeholder={field.initial || (field.asks ? "Let the story decide" : "")} />}
          </label>;
        })}
      </div>}
      {!!stats.length && <div><span style={LABEL}>Starting stats</span>
        <span data-no-translate>{stats.map(([key, value]) => key + " " + value + "/100").join(" · ")}</span>
      </div>}
    </section>
  );
}

const PersonCreator = ({ countryOptions = [], defaultCountry = "", life = null, profile = life, world = "", draft = null, onCreate, onCancel, busy }) => {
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
  // (On any day from the first the scenario knows: 1 September, for whoever wants to begin with the train to school.)
  const first = useMemo(() => (life?.starts ?? []).map((entry) => entry.date).sort(compareGameDates)[0] ?? "", [life]);
  const isDay = !life || !first || (isGameDate(start) && compareGameDates(start, first) >= 0);
  const ready = Boolean(name.trim() && chosen && isDay) && !busy;
  const fill = (person) => {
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
    if (ready) onCreate({ name: name.trim(), about: about.trim(), loreText: loreText.trim(), trueName: trueName.trim(), rules: rules.trim(), opening: opening.trim(), country: chosen, town: town.trim(), pay: amount, unit: unit.trim(), skills: editedSkills(skills), ...(fieldsOf(profile).length ? { fields: sheetValues(profileRows(profile, values)) } : {}), ...(start ? { date: start } : null) });
  };
  return (
    <form onSubmit={submit} style={{ display: "grid", gap: "0.9rem" }}>
      {!life && <p style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", lineHeight: 1.5, margin: 0 }}>
        Live an ordinary life while the world goes on around you. You decide what you set out to do; other people, your money and the news do the rest. Governing the country is somebody else&apos;s work.
      </p>}
      <FromText life={life} profile={profile} world={world} first={first} busy={busy} onRead={fill} draft={draft} />
      <div style={PAIR}>
        <label><span style={LABEL}>Your name</span><input autoFocus={!isTouchPrimary()} value={name} maxLength={60} onChange={(event) => setName(event.target.value)} placeholder={life ? "" : "Carlos Gomez"} style={FIELD} /></label>
        {!life?.country && <PersonCountry options={options} chosen={chosen} onChoose={setCountry} />}
        {life?.starts?.length > 1 && <div style={{ display: "grid", gap: "0.4rem" }}><label><span style={LABEL}>When it begins</span>
          <select value={life.starts.some((entry) => entry.date === start) ? start : ""} onChange={(event) => { if (event.target.value) setStart(event.target.value); }} style={FIELD}>
            {!life.starts.some((entry) => entry.date === start) && <option value="" style={OPTION}>A day of my own</option>}
            {life.starts.map((entry) => <option key={entry.date} value={entry.date} style={OPTION} data-no-translate>{entry.says}</option>)}
          </select></label>
          <input type="date" aria-label="The day it begins" value={start} min={first} onChange={(event) => setStart(event.target.value)} style={{ ...FIELD, colorScheme: "dark" }} />
          {isDay ? life.stages?.day && <span style={{ ...HINT, marginTop: 0 }}><span>The school year begins on</span>{" "}<span data-no-translate>{formatGameDateReadable(`${start.slice(0, 4)}-${life.stages.day}`, "D MMMM")}</span></span> : <span role="alert" style={{ ...HINT, color: "var(--orb-brass-bright)", marginTop: 0 }}><span>Choose a day from this one on:</span>{" "}<span data-no-translate>{formatGameDateReadable(first, "D MMMM YYYY")}</span></span>}
        </div>}
      </div>
      <label><span style={LABEL}>Who you are</span>
        <textarea value={about} rows={4} maxLength={ABOUT_MOST} onChange={(event) => setAbout(event.target.value)} placeholder={life ? life.example : "34, an electrician at a small firm. Married to Ana, a nurse. I dream of a workshop of my own."} style={{ ...FIELD, lineHeight: 1.45, resize: "vertical" }} />
        <span style={{ ...HINT, display: "block" }}>Age, work, family, what you want. Whatever you leave out, the AI fills in.</span>
      </label>
      <ProfileInputs profile={profile} values={values} setValues={setFields} />
      <label><span style={LABEL}>Where it begins (optional)</span>
        <textarea value={opening} rows={3} maxLength={OPENING_MOST} onChange={(event) => setOpening(event.target.value)} placeholder={life?.stages?.place ? "I sit alone in the last compartment of the train to school. It is raining, and somebody opens the door…" : "I stand at the counter of the bank. It is Monday morning, and the clerk has just read my letter…"} style={{ ...FIELD, lineHeight: 1.45, resize: "vertical" }} />
        <span style={{ ...HINT, display: "block" }}>Where you are, who is there, what is about to happen. It becomes your first scene, and you step into it.</span>
      </label>
      <details open={Boolean(life || loreText) || undefined}>
        <summary style={{ ...LABEL, cursor: "pointer", marginBottom: "0.5rem", minHeight: "1.6rem" }}>The story behind you: family, past, secrets (optional)</summary>
        <div style={{ display: "grid", gap: "0.7rem" }}>
          <label>
            <textarea aria-label="The story behind you" value={loreText} rows={9} maxLength={LORE_MOST} onChange={(event) => setLoreText(event.target.value)} style={{ ...FIELD, lineHeight: 1.45, resize: "vertical" }} />
            <span style={{ ...HINT, display: "flex", gap: "1rem", justifyContent: "space-between" }}><span>Write as much as you like; it is kept in your words. Say what is a secret and who knows it: nobody else will.</span><span data-no-translate style={{ whiteSpace: "nowrap" }}>{loreText.length.toLocaleString("en-US")} / {LORE_MOST.toLocaleString("en-US")}</span></span>
          </label>
          <label><span style={LABEL}>Your real name, if you live under another</span><input value={trueName} maxLength={60} onChange={(event) => setTrueName(event.target.value)} style={FIELD} />
            <span style={{ ...HINT, display: "block" }}>Everybody calls you by the name above. Only your family and those who know your secret use this one.</span>
          </label>
        </div>
      </details>
      <div style={PAIR}>
        <label><span style={LABEL}>Town (optional)</span><input value={town} maxLength={80} onChange={(event) => setTown(event.target.value)} style={FIELD} /></label>
        {!life && <div>
          <span style={LABEL}>Pay a month (optional)</span>
          <div style={{ display: "grid", gap: "0.4rem", gridTemplateColumns: "1fr 6.5rem" }}>
            <input aria-label="Pay a month" inputMode="numeric" value={pay} maxLength={15} onChange={(event) => setPay(event.target.value)} style={FIELD} />
            <input aria-label="Currency" value={unit} maxLength={20} placeholder="pesos" onChange={(event) => setUnit(event.target.value)} style={FIELD} />
          </div>
          <span style={{ ...HINT, display: "block" }}>Left empty, it is worked out in dollars from your country&apos;s wealth.</span>
        </div>}
      </div>
      <details open={skills.length > 0 || undefined}>
        <summary style={{ ...LABEL, cursor: "pointer", marginBottom: "0.5rem", minHeight: "1.6rem" }}>What you are good at (optional)</summary>
        <SkillEditor skills={skills} disabled={busy} onChange={setSkills} />
      </details>
      <details open={Boolean(rules) || undefined}>
        <summary style={{ ...LABEL, cursor: "pointer", marginBottom: "0.5rem", minHeight: "1.6rem" }}>Your rules for this game (optional)</summary>
        <textarea aria-label="Your rules for this game" value={rules} rows={4} maxLength={4000} placeholder={RULES_EXAMPLE} onChange={(event) => setRules(event.target.value)} style={{ ...FIELD, lineHeight: 1.45, resize: "vertical" }} />
        <span style={{ ...HINT, display: "block" }}>{RULES_TOLD}</span>
      </details>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button type="submit" className="oh-tap-row" disabled={!ready} style={{ ...BUTTON, background: "var(--orb-act)", borderColor: "var(--orb-act-edge)", color: "var(--orb-act-ink)", cursor: ready ? "pointer" : "default", flex: 1, opacity: ready ? 1 : 0.5 }}>{busy ? "Creating…" : "Begin this life"}</button>
        <button type="button" className="oh-tap-row" onClick={onCancel} style={{ ...BUTTON, background: "var(--orb-raised)" }}>Cancel</button>
      </div>
    </form>
  );
};

export default PersonCreator;
