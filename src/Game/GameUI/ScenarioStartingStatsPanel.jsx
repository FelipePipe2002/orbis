/*! Open Historia — the Scenario Editor's table of what every country begins with © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// In the Stats section, under the sheet that says which statistics there are:
// their values for each country (scenarioStartingStats.js), by hand, from a
// spreadsheet, or from the AI for what is missing. Saved with the scenario as
// they are set, each on its own; a game of it opens a country's statistics from
// them without asking the AI.

import { Icon } from "./orbis/parts.jsx";
import React, { useMemo, useRef, useState } from "react";

import { acceptFor } from "../../runtime/fileAccept.js";
import { saveBlobToDisk } from "../../runtime/saveFile.js";
import { saveScenario } from "../../runtime/library.js";
import { useTouchPrimary } from "../../runtime/mobileUi.js";
import { fillStartingStats } from "../AI/startingStatsFill.js";
import { fillBatch, fromSpreadsheet, missingRows, readFigure, shownFigures, startingRoster, startingRows, toSpreadsheet, withFigures } from "./scenarioStartingStats.js";

const buttonStyle = {
  alignItems: "center", background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", color: "var(--orb-text)", cursor: "pointer",
  display: "inline-flex", fontSize: "var(--orb-small)", fontWeight: 700, gap: "0.35rem", justifyContent: "center", minHeight: "2rem", padding: "0 0.8rem",
};
const primaryStyle = { ...buttonStyle, background: "var(--orb-act)", borderColor: "var(--orb-act-edge)", color: "var(--orb-act-ink)" };
const hintStyle = { color: "var(--orb-muted)", fontSize: "var(--orb-small)", lineHeight: 1.5 };
const inputStyle = { background: "var(--orb-panel)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", boxSizing: "border-box", color: "var(--orb-text)", colorScheme: "dark", fontSize: "var(--orb-small)", padding: "0.5rem 0.6rem", width: "100%" };
const SHOWN_FIRST = 12;
const off = (disabled) => (disabled ? { cursor: "default", opacity: 0.5 } : {});

const CountryForm = ({ name, almanac, countryKey, rows, saving, onSave }) => {
  const start = useMemo(() => Object.fromEntries(Object.entries(shownFigures(almanac, countryKey, rows)).map(([key, value]) => [key, String(value)])), [almanac, countryKey, rows]);
  const [typed, setTyped] = useState({});
  const value = (key) => typed[key] ?? start[key] ?? "";
  const changed = rows.filter((row) => typed[row.key] !== undefined && typed[row.key] !== (start[row.key] ?? ""));
  const wrong = new Set(changed.filter((row) => readFigure(row, typed[row.key]) === undefined).map((row) => row.key));
  const groups = [...new Set(rows.map((row) => row.group))];
  const save = async (event) => {
    event.preventDefault();
    if (!changed.length || wrong.size || saving) return;
    if (await onSave(Object.fromEntries(changed.map((row) => [row.key, readFigure(row, typed[row.key])])))) setTyped({});
  };
  return (
    <form onSubmit={save} style={{ borderTop: "1px solid var(--orb-line-soft)", display: "grid", gap: "0.85rem", padding: "0.8rem" }}>
      {groups.map((group) => (
        <fieldset key={group} style={{ border: 0, margin: 0, minWidth: 0, padding: 0 }}>
          <legend style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", fontWeight: 700, marginBottom: "0.45rem", padding: 0 }}>{group}</legend>
          <div style={{ display: "grid", gap: "0.6rem", gridTemplateColumns: "repeat(auto-fill, minmax(9.5rem, 1fr))" }}>
            {rows.filter((row) => row.group === group).map((row) => (
              <label key={row.key} style={{ display: "grid", gap: "0.25rem" }} title={row.description}>
                <span style={{ color: "var(--orb-muted)", fontSize: "var(--orb-meta)", fontWeight: 650 }}>{row.label}</span>
                <input
                  aria-invalid={wrong.has(row.key)}
                  inputMode={row.text ? undefined : "decimal"}
                  onChange={(event) => setTyped((now) => ({ ...now, [row.key]: event.target.value }))}
                  style={{ ...inputStyle, ...(wrong.has(row.key) ? { borderColor: "var(--orb-risk-line)" } : {}) }}
                  type="text"
                  value={value(row.key)}
                />
                {wrong.has(row.key) ? <span role="alert" style={{ color: "var(--orb-brass-bright)", fontSize: "var(--orb-meta)" }}>{Number.isFinite(row.minimum) && Number.isFinite(row.maximum) ? `A number from ${row.minimum} to ${row.maximum}.` : "A number."}</span> : null}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        <button className="oh-tap" disabled={!changed.length || wrong.size > 0 || saving} style={{ ...primaryStyle, ...off(!changed.length || wrong.size > 0 || saving) }} type="submit">{saving ? "Saving…" : `Save ${name}`}</button>
        {changed.length ? <button className="oh-tap" onClick={() => setTyped({})} style={buttonStyle} type="button">Undo changes</button> : null}
      </div>
    </form>
  );
};

//   details           the scenario as the editor holds it; onDetailsChange(saved) after each save
//   definition        its sheet as the editor holds it (StatsSheetEditor.jsx)
//   gameDate          the scenario's date
const ScenarioStartingStatsPanel = ({ details, onDetailsChange, definition, gameDate = "" }) => {
  const scenarioId = details?.scenario?.id ?? "";
  const world = details?.data?.world;
  const almanac = world?.almanac;
  const roster = useMemo(() => startingRoster(world), [world]);
  const rows = useMemo(() => startingRows(definition), [definition]);
  const counts = useMemo(() => new Map(roster.map(({ key }) => [key, rows.length - missingRows(almanac, key, rows).length])), [roster, rows, almanac]);
  const filled = roster.filter(({ key }) => counts.get(key) === rows.length).length;
  const [search, setSearch] = useState("");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [open, setOpen] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [working, setWorking] = useState("");
  const [progress, setProgress] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const stopped = useRef(false);
  const file = useRef(null);
  const touch = useTouchPrimary();

  const store = async (from, figures, options = {}) => {
    const next = withFigures(from?.data?.world?.almanac, figures, rows, { date: gameDate, ...options });
    const saved = await saveScenario(scenarioId, { worldPatch: { almanac: next } });
    onDetailsChange?.(saved);
    return saved;
  };
  const doing = async (what, work) => {
    if (working || !scenarioId) return false;
    setWorking(what); setError(""); setMessage("");
    try { await work(); return true; } catch (failure) { setError(String(failure?.message ?? failure)); return false; } finally { setWorking(""); setProgress(""); }
  };

  const fill = () => doing("fill", async () => {
    stopped.current = false;
    const tried = new Set();
    let current = details;
    const wanting = roster.length - filled;
    for (;;) {
      if (stopped.current) { setMessage("Stopped. What was filled in is saved with the scenario."); return; }
      const now = current?.data?.world ?? {};
      const batch = fillBatch(now.almanac, roster, rows, tried);
      if (!batch.length) { setMessage("Every country has been filled in. Look the figures over: the AI estimates them."); return; }
      setProgress(`Filling in ${batch.map(({ name }) => name).join(", ")} (${tried.size} of ${wanting} done)…`);
      const figures = await fillStartingStats({ countries: batch, rows, almanac: now.almanac, date: gameDate, rules: now.simulationRules ?? "" });
      batch.forEach(({ key }) => tried.add(key));
      current = await store(current, figures, { onlyMissing: true });
    }
  });
  const download = () => doing("write", async () => {
    const comma = new Intl.NumberFormat().format(1.5).includes(",");
    await saveBlobToDisk(new Blob([toSpreadsheet(almanac, roster, rows, { comma })], { type: "text/csv;charset=utf-8" }), `${details?.scenario?.name || "scenario"} statistics.csv`);
  });
  const upload = (picked) => picked && doing("load", async () => {
    const { figures, countries, unknown, refused } = fromSpreadsheet(await picked.text(), roster, rows);
    if (!countries) throw new Error("This file has no figures for a country of this scenario.");
    await store(details, figures);
    const few = (list) => `${list.slice(0, 5).join(", ")}${list.length > 5 ? ` and ${list.length - 5} more` : ""}`;
    setMessage([`${countries} countries read and saved.`, unknown.length ? `Not in this scenario: ${few(unknown)}.` : "", refused.length ? `Left out, not a figure that fits: ${few(refused)}.` : ""].filter(Boolean).join(" "));
  });

  const wanted = search.trim().toLowerCase();
  const found = roster.filter(({ key, name }) => (!wanted || name.toLowerCase().includes(wanted)) && (!onlyMissing || counts.get(key) < rows.length || key === open));
  const shown = showAll || wanted ? found : found.slice(0, SHOWN_FIRST);
  const brief = (key) => { const has = shownFigures(almanac, key, rows); return rows.filter((row) => !row.text && has[row.key] !== undefined).slice(0, 3).map((row) => `${row.label.replace(/ \(.*/, "")} ${Number(has[row.key]).toLocaleString(undefined, { maximumSignificantDigits: 3 })}${row.scale === 1e6 ? "M" : row.scale === 1e9 ? "B" : ""}`).join(" · "); };
  return (
    <div data-oh-starting-stats="" style={{ background: "var(--orb-raised)", border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", marginBottom: "0.95rem", padding: "0.9rem" }}>
      <div style={{ color: "var(--orb-text)", fontSize: "var(--orb-base)", fontWeight: 700 }}>What each country begins with</div>
      <div style={{ ...hintStyle, marginTop: "0.2rem" }}>
        A country with all its figures has its statistics from the first day of a game, the same in every game and without waiting for the AI. What you leave empty the AI works out in the game, from what you did fill in.
      </div>
      <div style={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: "0.5rem", marginTop: "0.8rem" }}>
        <span style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", fontWeight: 700, marginRight: "0.3rem" }}>{`${filled} of ${roster.length} countries are complete.`}</span>
        {working === "fill"
          ? <button className="oh-tap" onClick={() => { stopped.current = true; }} style={buttonStyle} type="button">Stop</button>
          : <button className="oh-tap" disabled={Boolean(working) || !scenarioId || filled >= roster.length} onClick={fill} style={{ ...primaryStyle, ...off(Boolean(working) || !scenarioId || filled >= roster.length) }} type="button">Fill in what is missing with AI</button>}
        <button className="oh-tap" disabled={Boolean(working) || !roster.length} onClick={download} style={{ ...buttonStyle, ...off(Boolean(working) || !roster.length) }} type="button">Save as spreadsheet</button>
        <button className="oh-tap" disabled={Boolean(working) || !scenarioId} onClick={() => file.current?.click()} style={{ ...buttonStyle, ...off(Boolean(working) || !scenarioId) }} type="button">{working === "load" ? "Reading…" : "Load a spreadsheet"}</button>
        <input accept={acceptFor(".csv,.tsv,.txt,text/csv")} aria-label="Load a spreadsheet" onChange={(event) => { const [picked] = event.target.files; event.target.value = ""; void upload(picked); }} ref={file} style={{ display: "none" }} type="file" />
      </div>
      {progress ? <div aria-live="polite" style={{ ...hintStyle, color: "var(--orb-text)", marginTop: "0.5rem" }}>{progress}</div> : null}
      {message ? <div aria-live="polite" style={{ ...hintStyle, color: "var(--orb-text)", marginTop: "0.5rem" }}>{message}</div> : null}
      {error ? <div role="alert" style={{ ...hintStyle, color: "var(--orb-brass-bright)", marginTop: "0.5rem" }}>{error}</div> : null}
      <div style={{ alignItems: "center", display: "flex", flexWrap: "wrap", gap: "0.6rem", marginTop: "0.9rem" }}>
        <input aria-label="Find a country" onChange={(event) => setSearch(event.target.value)} placeholder="Find a country…" style={{ ...inputStyle, flex: "1 1 12rem", width: "auto" }} type="search" value={search} />
        <label style={{ alignItems: "center", color: "var(--orb-text)", cursor: "pointer", display: "inline-flex", fontSize: "var(--orb-small)", gap: "0.4rem", minHeight: touch ? "2.75rem" : "2rem" }}>
          <input checked={onlyMissing} onChange={(event) => setOnlyMissing(event.target.checked)} type="checkbox" />Only those with something missing
        </label>
      </div>
      <ul style={{ border: "1px solid var(--orb-line-soft)", borderRadius: "var(--orb-radius-in)", listStyle: "none", margin: "0.6rem 0 0", overflow: "hidden", padding: 0 }}>
        {shown.map(({ key, name }, index) => {
          const opened = open === key;
          const has = counts.get(key);
          return (
            <li key={key} style={{ background: opened ? "var(--orb-raised)" : "transparent", borderTop: index ? "1px solid var(--orb-line-soft)" : 0 }}>
              <button aria-expanded={opened} onClick={() => setOpen(opened ? "" : key)} style={{ alignItems: "center", background: "none", border: 0, color: "inherit", cursor: "pointer", display: "flex", gap: "0.7rem", minHeight: touch ? "2.9rem" : "2.4rem", padding: "0.35rem 0.8rem", textAlign: "start", width: "100%" }} type="button">
                <span aria-hidden="true" style={{ color: "var(--orb-muted)", fontSize: "var(--orb-small)", width: "0.7rem" }}><Icon name={opened ? "down" : "next"} /></span>
                <span data-no-translate style={{ color: "var(--orb-text)", flex: "0 1 auto", fontSize: "var(--orb-small)", fontWeight: 700 }}>{name}</span>
                <span style={{ ...hintStyle, flex: "1 1 0", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{brief(key)}</span>
                <span style={{ color: has === rows.length ? "var(--orb-good)" : has ? "var(--orb-brass-bright)" : "var(--orb-muted)", flex: "0 0 auto", fontSize: "var(--orb-small)", fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{has === rows.length ? "Complete" : has ? `${has} of ${rows.length}` : "Empty"}</span>
              </button>
              {opened ? <CountryForm almanac={almanac} countryKey={key} name={name} onSave={(figures) => doing("save", () => store(details, { [key]: figures }))} rows={rows} saving={working === "save"} /> : null}
            </li>
          );
        })}
        {!found.length ? <li style={{ ...hintStyle, padding: "0.8rem" }}>{roster.length ? "No country fits." : "This scenario has no countries yet. Draw them in the map editor first."}</li> : null}
      </ul>
      {found.length > shown.length ? <button className="oh-tap" onClick={() => setShowAll(true)} style={{ ...buttonStyle, marginTop: "0.6rem" }} type="button">{`Show all ${found.length} countries`}</button> : null}
    </div>
  );
};

export default ScenarioStartingStatsPanel;
