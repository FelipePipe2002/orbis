/*! Open Historia — beginning a game as one person © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The "Live as a person" tab of the new-game picker: who they are in the
// player's words, and where they live. The rest of their life is filled in once
// the game is open (life.jsx, runtime/person.js), so nothing is asked of the AI here.
import { useMemo, useState } from "react";
import { isTouchPrimary } from "../../runtime/mobileUi.js";
import { LORE_MOST } from "../../runtime/lore.js";
import { ABOUT_MOST } from "../../runtime/person.js";
import { RULES_EXAMPLE, RULES_TOLD } from "./keptRules.jsx";
import { SkillEditor, editedSkills } from "./skills.jsx";

const LABEL = { color: "rgba(255,255,255,0.75)", display: "block", fontSize: "0.78rem", fontWeight: 700, marginBottom: "0.3rem" };
const FIELD = { background: "rgba(0,0,0,0.28)", border: "1px solid rgba(255,255,255,0.18)", borderRadius: 8, boxSizing: "border-box", color: "#fff", fontFamily: "sans-serif", fontSize: "0.88rem", minHeight: "2.5rem", padding: "0.55rem 0.7rem", width: "100%" };
const HINT = { color: "rgba(255,255,255,0.58)", fontSize: "0.74rem", lineHeight: 1.45, marginTop: "0.3rem" };
const OPTION = { background: "#1c1c20", color: "#fff" };
const PAIR = { display: "grid", gap: "0.8rem", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 14rem), 1fr))" };
const BUTTON = { border: "1px solid rgba(255,255,255,0.2)", borderRadius: 8, color: "#fff", cursor: "pointer", fontFamily: "sans-serif", fontSize: "0.86rem", fontWeight: 700, minHeight: "2.6rem", padding: "0 1.1rem" };

// `life`: a scenario's own world to live in (runtime/lifeWorld.js), which has its own country, money and days to begin on.
const PersonCreator = ({ countryOptions = [], defaultCountry = "", life = null, onCreate, onCancel, busy }) => {
  const [start, setStart] = useState(life?.starts?.[0]?.date ?? "");
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [loreText, setLoreText] = useState("");
  const [trueName, setTrueName] = useState("");
  const [rules, setRules] = useState("");
  const [country, setCountry] = useState("");
  const [town, setTown] = useState("");
  const [pay, setPay] = useState("");
  const [unit, setUnit] = useState("");
  const [skills, setSkills] = useState([]);
  const options = useMemo(() => [...countryOptions].sort((a, b) => a.name.localeCompare(b.name)), [countryOptions]);
  const chosen = life ? life.country : country || options.find((entry) => entry.code === defaultCountry || entry.name === defaultCountry)?.code || "";
  const amount = Number(pay.replace(/[^\d]/g, "")) || 0;
  const ready = Boolean(name.trim() && chosen) && !busy;
  const submit = (event) => {
    event.preventDefault();
    if (ready) onCreate({ name: name.trim(), about: about.trim(), loreText: loreText.trim(), trueName: trueName.trim(), rules: rules.trim(), country: chosen, town: town.trim(), pay: amount, unit: unit.trim(), skills: editedSkills(skills), ...(start ? { date: start } : null) });
  };
  return (
    <form onSubmit={submit} style={{ display: "grid", gap: "0.9rem" }}>
      {!life && <p style={{ color: "rgba(255,255,255,0.68)", fontSize: "0.8rem", lineHeight: 1.5, margin: 0 }}>
        Live an ordinary life while the world goes on around you. You decide what you set out to do; other people, your money and the news do the rest. Governing the country is somebody else&apos;s work.
      </p>}
      <div style={PAIR}>
        <label><span style={LABEL}>Your name</span><input autoFocus={!isTouchPrimary()} value={name} maxLength={60} onChange={(event) => setName(event.target.value)} placeholder={life ? "" : "Carlos Gomez"} style={FIELD} /></label>
        {life ? life.starts?.length > 1 && <label><span style={LABEL}>When it begins</span>
          <select value={start} onChange={(event) => setStart(event.target.value)} style={FIELD}>
            {life.starts.map((entry) => <option key={entry.date} value={entry.date} style={OPTION} data-no-translate>{entry.says}</option>)}
          </select>
        </label> : <label><span style={LABEL}>Your country</span>
          <select value={chosen} onChange={(event) => setCountry(event.target.value)} style={FIELD}>
            <option value="" style={OPTION}>Choose a country…</option>
            {options.map((entry) => <option key={entry.code} value={entry.code} style={OPTION} data-no-translate>{entry.name}</option>)}
          </select>
        </label>}
      </div>
      <label><span style={LABEL}>Who you are</span>
        <textarea value={about} rows={4} maxLength={ABOUT_MOST} onChange={(event) => setAbout(event.target.value)} placeholder={life ? life.example : "34, an electrician at a small firm. Married to Ana, a nurse. I dream of a workshop of my own."} style={{ ...FIELD, lineHeight: 1.45, resize: "vertical" }} />
        <span style={{ ...HINT, display: "block" }}>Age, work, family, what you want. Whatever you leave out, the AI fills in.</span>
      </label>
      <details open={Boolean(life)}>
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
      <details>
        <summary style={{ ...LABEL, cursor: "pointer", marginBottom: "0.5rem", minHeight: "1.6rem" }}>What you are good at (optional)</summary>
        <SkillEditor skills={skills} disabled={busy} onChange={setSkills} />
      </details>
      <details>
        <summary style={{ ...LABEL, cursor: "pointer", marginBottom: "0.5rem", minHeight: "1.6rem" }}>Your rules for this game (optional)</summary>
        <textarea aria-label="Your rules for this game" value={rules} rows={4} maxLength={4000} placeholder={RULES_EXAMPLE} onChange={(event) => setRules(event.target.value)} style={{ ...FIELD, lineHeight: 1.45, resize: "vertical" }} />
        <span style={{ ...HINT, display: "block" }}>{RULES_TOLD}</span>
      </details>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <button type="submit" className="oh-tap-row" disabled={!ready} style={{ ...BUTTON, background: "#e8c37a", borderColor: "#e8c37a", color: "#221a0a", cursor: ready ? "pointer" : "default", flex: 1, opacity: ready ? 1 : 0.5 }}>{busy ? "Creating…" : "Begin this life"}</button>
        <button type="button" className="oh-tap-row" onClick={onCancel} style={{ ...BUTTON, background: "rgba(255,255,255,0.06)" }}>Cancel</button>
      </div>
    </form>
  );
};

export default PersonCreator;
