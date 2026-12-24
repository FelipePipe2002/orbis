/*! Open Historia — the life of the person the player is © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// A game lived as one person (runtime/person.js) is played on the screens every
// game has, drawn with their own parts ("reuse the diplomacy chat, and add things
// to it for the player", a player, 2026-12-24):
//   the chat       lifeChat.jsx: the people they know, and talking with them
//   Actions        lifeActions.jsx: what they set out to do, what came of it, what is under way
//   the country    lifeDossier.jsx, "Myself" beside the country: who they are, what they have and can do
//   Events         LifeDays, here: "My days" beside the world's, scenes the player can step into
// What the three share is here too. `openLife` goes from one to another; main.jsx listens.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { mutateWorldState } from "../../runtime/gameState.js";
import { CALLED_UP, canStepIn, chapterPages, hasLived, moneyText, normalizePerson, withSceneClosed, openPages, splitWords } from "../../runtime/person.js";
import { daysOf, keepReading, newPages, readingAt } from "../../runtime/lifeReading.js";
import { livesInWorld } from "../../runtime/lifeWorld.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { findGifts, locatePerson, stepIn } from "../AI/gameplayLazy.js";
import { useTurnRunning } from "./useTurnRunning.js";
import { hasSkills } from "../../runtime/skills.js";
import { LEVEL_TOLD } from "./skills.jsx";
import "./life.css";

export const selectPerson = (world) => world?.person ?? null;
export const selectDate = (game) => game?.gameDate ?? "";
export const selectCountry = (game) => game?.country ?? "";
export const selectWorld = (world) => world;
// A scenario's own world to live in (runtime/lifeWorld.js), or null.
export const selectLife = (world) => livesInWorld(world);
export const selectStory = (world) => world?.storyNow ?? null;
// What a piece of news did, as the diary marks it (runtime/person.js TOUCHES).
const TOUCH_TOLD = Object.freeze({
    "it costs them something once": "Cost you", "somebody pays them something for it, once": "Brought you", "work stops for some days, unpaid": "Days without pay", "living gets dearer for them": "Living is dearer now",
    "living gets cheaper for them": "Living is cheaper now", "their pay is cut": "Your pay was cut", "their pay goes up": "Your pay went up", [CALLED_UP]: "You are called up",
});
const DAYS_LIVED = "oh:days-lived";
export const WENT_TOLD = Object.freeze({ done: "Done", part: "Partly", going: "Under way", refused: "Turned down", impossible: "Not possible" });
export const HEALTH_TOLD = Object.freeze({ "gravely ill": "Gravely ill", ill: "Ill", "not quite well": "Not quite well", well: "Well" });
export const MOOD_TOLD = Object.freeze({ "in despair": "In despair", low: "Low", "so-so": "So-so", "in good spirits": "In good spirits", happy: "Happy" });
export const feelingTold = (feels) => (feels < 15 ? "Cannot stand you" : feels < 35 ? "Cold" : feels < 55 ? "Neutral" : feels < 75 ? "Likes you" : "Close to you");
export const LET_TIME_PASS = "oh:let-time-pass";
export const SKIP_PROGRESS = "oh:skip-progress";

export const LIFE_OPEN = "oh:life-open";
// panel: "chat" (`who`), "actions" (`draft`), "history" (`view`) or "me".
export const openLife = (panel, detail = {}) => window.dispatchEvent(new CustomEvent(LIFE_OPEN, { detail: { panel, ...detail } }));
export const useLifeOpened = (panel, onOpen) => {
    const act = useRef(onOpen);
    act.current = onOpen;
    useEffect(() => {
        const heard = (event) => { if (event?.detail?.panel === panel) act.current?.(event.detail); };
        window.addEventListener(LIFE_OPEN, heard);
        return () => window.removeEventListener(LIFE_OPEN, heard);
    }, [panel]);
};

export const changePerson = (change) => mutateWorldState((world) => (world?.person ? { ...world, person: change(world.person) } : null));

// An election, and their pay following prices: the game's own words, not the AI's.
const Told = ({ entry, unit }) => (entry.kind === "skill" ? (
    <>
    <h3><span data-no-translate>{entry.title}</span>{": "}<span>{LEVEL_TOLD[entry.what] ?? entry.what}</span></h3>
    <p>Practice pays: you have come a level further.</p>
    </>
) : entry.kind === "vote" ? (
    <>
    <h3><span data-no-translate>{entry.title}</span>{" "}<span>wins the election</span></h3>
    <p>{entry.what ? <><span>You voted for</span>{" "}<span data-no-translate>{entry.what}.</span></> : <span>You did not vote.</span>}{" "}<span>{entry.went ? "The government stays." : "A new government takes office."}</span></p>
    </>
) : (
    <>
    <h3>Your pay follows prices</h3>
    <div className="oh-life-marks"><span data-no-translate>{entry.money > 0 ? "+" : ""}{moneyText(entry.money, unit)}</span><span>a month</span></div>
    </>
));

// The person as the save has them, or, while the rest of the world still has its
// turn, as their own days have just left them.
export const useLife = (active) => {
    const saved = useRuntimeState("world", selectPerson);
    const turnRunning = useTurnRunning(active);
    const [ahead, setAhead] = useState(null);
    const [progress, setProgress] = useState("");
    useEffect(() => {
        const lived = (event) => setAhead(event?.detail?.person ?? null);
        const heard = (event) => setProgress(String(event?.detail?.text ?? ""));
        window.addEventListener(DAYS_LIVED, lived);
        window.addEventListener(SKIP_PROGRESS, heard);
        return () => { window.removeEventListener(DAYS_LIVED, lived); window.removeEventListener(SKIP_PROGRESS, heard); };
    }, []);
    useEffect(() => { if (!turnRunning) setAhead(null); }, [turnRunning]);
    useEffect(() => { setAhead(null); }, [saved]);
    // (A life begun before a part of the record existed has it from here on.)
    const person = useMemo(() => normalizePerson(turnRunning && ahead ? ahead : saved), [saved, ahead, turnRunning]);
    return { person, turnRunning, progress, ahead: Boolean(turnRunning && ahead) };
};
// A life begun before there were skills is asked about once, wherever it is first looked at.
let asking = null;
export const useGifts = (person, turnRunning) => {
    const lacking = Boolean(person?.ready && !turnRunning && (!hasSkills(person.skills) || person.people.some((one) => !one.skills?.length || !one.manner || (!one.voice && !one.animal))));
    useEffect(() => {
        if (!lacking || asking) return;
        asking = findGifts().catch((failure) => console.warn("[life] what they are good at could not be asked.", failure)).finally(() => { asking = null; });
    }, [lacking]);
};

// What the player wrote, with what they do set apart from what they say.
export const Words = ({ text }) => {
    const parts = splitWords(text);
    if (!parts.length) return text;
    return parts.map(({ kind, text: said }, index) => <React.Fragment key={index}>{index ? " " : ""}{kind === "says" ? said : <em>{said}</em>}</React.Fragment>);
};

// Who somebody is, where a country has its flag: their initials, in a colour of their own.
export const faceColor = (name) => { const colors = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#14b8a6", "#3b82f6", "#94a3b8", "#ec4899"]; return colors[[...String(name)].reduce((all, letter) => (all * 31 + letter.charCodeAt(0)) >>> 0, 0) % colors.length]; };
export const Face = ({ name, size = "1.7rem" }) => (
    <span aria-hidden="true" data-no-translate className="oh-life-face" style={{ background: `color-mix(in srgb, ${faceColor(name)} 26%, #1b1d22)`, borderColor: `color-mix(in srgb, ${faceColor(name)} 60%, transparent)`, fontSize: `calc(${size} * 0.4)`, height: size, width: size }}>
    {String(name).trim().split(/\s+/).filter((part) => !/^\p{Lu}\p{Ll}{0,2}\.$/u.test(part)).filter((part, index, all) => index === 0 || index === all.length - 1).map((part) => [...part][0]).join("").toUpperCase()}
    </span>
);
// How somebody feels about the player, as the forces at home are shown (homeFront.jsx).
export const feelingColor = (feels) => (feels < 15 ? "#f87171" : feels < 35 ? "#fb923c" : feels < 55 ? "#fde047" : feels < 75 ? "#a3e635" : "#4ade80");

export const Launcher = ({ isOpen, title, icon, count = 0, onToggle }) => (
    <button type="button" title={title} aria-label={title} aria-expanded={isOpen} className={`oh-life-launch${isOpen ? " is-open" : ""}`} onClick={onToggle}>
    {icon}
    {count > 0 && !isOpen && <span data-no-translate aria-hidden="true">{count}</span>}
    </button>
);

// ---- Events: their own days ----------------------------------------------------------------

const Scene = ({ lines }) => (
    <div className="oh-life-scene">
    {lines.map((line, index) => (line.who
        ? <p key={index} data-no-translate className={line.me ? "is-mine" : ""}><b>{line.who}</b> <Words text={line.says} /></p>
        : <p key={index} data-no-translate className="is-told">{line.says}</p>))}
    </div>
);

// Stepping into a page: what the player says or does there, and what comes of it (AI/personScene.js).
const StepIn = ({ entry, disabled }) => {
    const [open, setOpen] = useState((entry.lines ?? []).some((line) => line.me));
    const [draft, setDraft] = useState("");
    const [said, setSaid] = useState("");
    const [error, setError] = useState("");
    const box = useRef(null);
    // (What could be done there, to be sent as it is or changed first: AI/personDeeds.js.)
    const could = said ? null : entry.could?.length > 0 && (
        <div className="oh-life-could">
        {entry.could.map((deed) => <button key={deed} type="button" className="oh-tap-row oh-life-line" data-no-translate disabled={disabled} onClick={() => { setOpen(true); setDraft(deed); window.setTimeout(() => box.current?.focus(), 0); }}>{deed}</button>)}
        </div>
    );
    const send = async () => {
        const words = draft.trim();
        if (!words || said || disabled) return;
        setSaid(words);
        setDraft("");
        setError("");
        try { await stepIn({ entryId: entry.id, said: words }); } catch (failure) {
            setDraft(words);
            setError(failure?.message || "Nothing came of it. Try again.");
        } finally { setSaid(""); }
    };
    // It ends when the player says so, and they go on to what they do next. (Offered in so many words once they are alone there.)
    const end = async () => {
        setError("");
        try { await changePerson((now) => withSceneClosed(normalizePerson(now), entry.id)); openLife("actions"); } catch (failure) {
            console.warn("[life] the scene could not be ended.", failure);
            setError("That could not be saved. Try again.");
        }
    };
    if (!open) return <>{could}<button type="button" className="oh-life-button oh-life-stepin" disabled={disabled} onClick={() => setOpen(true)}>Step in</button></>;
    return (
        <div className="oh-life-step">
        {said && <><Scene lines={[{ who: "", says: "" }, { who: "…", says: said, me: true }].slice(1)} /><p role="status" className="oh-life-working">What happens now…</p></>}
        {could}
        <div className="oh-life-write">
        <textarea ref={box} aria-label="What you say or do" rows={2} maxLength={600} value={draft} disabled={Boolean(said) || disabled} placeholder="Say something, or *do something*…" onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} />
        <button type="button" className="oh-life-button is-main" disabled={!draft.trim() || Boolean(said) || disabled} onClick={send}>Go on</button>
        </div>
        {!said && (entry.alone
            ? <div className="oh-life-end is-alone"><p>Nobody is with you any more. You can still do something here, or go on with your day.</p><button type="button" className="oh-life-button is-main" disabled={disabled} onClick={end}>End this scene and choose what to do next</button></div>
            : <div className="oh-life-end"><button type="button" className="oh-life-button" disabled={disabled} onClick={end}>End this scene and choose what to do next</button></div>)}
        {error && <div role="alert" className="oh-life-error">{error}</div>}
        </div>
    );
};

const Entry = ({ entry, unit, fresh, open, disabled }) => (
    <article className={`oh-life-entry${fresh ? " is-new" : ""}`} data-life-entry={entry.kind}>
    <div className="oh-life-day" data-no-translate><span>{formatGameDateReadable(entry.date, "MMM") || ""}</span><strong>{formatGameDateReadable(entry.date, "D") || ""}</strong></div>
    {["vote", "raise", "skill"].includes(entry.kind) ? <div><Told entry={entry} unit={unit} /></div> : <div>
    <h3 data-no-translate>{entry.title}</h3>
    {(entry.went || entry.money || entry.followers || entry.skill || entry.feels || entry.what) && (
        <div className="oh-life-marks">
        {entry.went && <span data-went={entry.went}>{WENT_TOLD[entry.went]}</span>}
        {entry.what && TOUCH_TOLD[entry.what] && <span data-touch={entry.what}>{TOUCH_TOLD[entry.what]}</span>}
        {entry.money ? <span data-no-translate>{entry.money > 0 ? "+" : ""}{moneyText(entry.money, unit)}</span> : null}
        {entry.followers ? <span><span data-no-translate>{entry.followers > 0 ? "+" : "−"}{Math.abs(entry.followers).toLocaleString("en-US")}</span>{" "}<span>followers</span></span> : null}
        {entry.skill ? <span data-no-translate>{entry.skill} +{entry.grew}</span> : null}
        {entry.feels && entry.who ? <span><span data-no-translate>{entry.who}</span>{": "}<span>{entry.feels > 0 ? "closer to you" : "colder to you"}</span></span> : null}
        </div>
    )}
    {entry.plan && <p className="oh-life-faint"><span>You set out to:</span>{" "}<span data-no-translate><Words text={entry.plan} /></span></p>}
    {entry.lines ? <Scene lines={entry.lines} /> : entry.text && <p data-no-translate>{entry.text}</p>}
    {entry.turned && <p data-no-translate className="oh-life-turned">{entry.turned}</p>}
    {entry.kind === "heard" && <button type="button" className="oh-life-button oh-life-stepin" disabled={disabled} onClick={() => openLife("chat", { who: entry.who })}>Write back</button>}
    {open && <StepIn entry={entry} disabled={disabled} />}
    </div>}
    </article>
);

// Months gone by (AI/personMemory.js): what mattered, a line each, and all the pages on request.
const Chapter = ({ chapter, pages, unit }) => {
    const [open, setOpen] = useState(false);
    return (
        <section className="oh-life-chapter" data-life-chapter>
        <small data-no-translate>{formatGameDateReadable(chapter.from, "MMMM YYYY")}{formatGameDateReadable(chapter.from, "MMMM YYYY") === formatGameDateReadable(chapter.to, "MMMM YYYY") ? "" : ` – ${formatGameDateReadable(chapter.to, "MMMM YYYY")}`}</small>
        <h3 data-no-translate>{chapter.title}</h3>
        <ul>{chapter.lines.map((line, index) => <li key={index}><span data-no-translate>{formatGameDateReadable(line.date, "D MMM")}</span><span data-no-translate>{line.text}</span></li>)}</ul>
        {pages.length > 0 && <button type="button" className="oh-life-button" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close the pages" : `Read all ${pages.length} pages`}</button>}
        {open && <div className="oh-life-diary">{[...pages].reverse().map((entry) => <Entry key={entry.id || `${entry.date}-${entry.title}`} entry={entry} unit={unit} />)}</div>}
        </section>
    );
};

const browserStorage = () => { try { return window.localStorage; } catch { return null; } };

export const LifeDays = ({ active = true }) => {
    const { person, turnRunning, progress, ahead } = useLife(active);
    const date = useRuntimeState("game", selectDate);
    useGifts(person, turnRunning);
    const lost = Boolean(person?.ready && !person.place);
    useEffect(() => { if (lost) locatePerson().catch((failure) => console.warn("[life] they could not be put on the map.", failure)); }, [lost]);
    const top = useRef(null);
    // (Held here, and not read from storage while drawing: what is read there is kept from the first time.)
    const [turned, setTurned] = useState(null);
    if (!person) return null;
    // What has just passed is read a page at a time, from where it began; on its last page the rest is there again.
    const pages = newPages(person);
    const at = turned && turned.days === daysOf(pages) ? turned.at : readingAt(browserStorage(), person, pages);
    const reading = at < pages.length - 1;
    const turnTo = (next) => {
        keepReading(browserStorage(), person, pages, next);
        setTurned({ days: daysOf(pages), at: next });
        window.requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
    };
    const diary = [...openPages(person)].reverse();
    const past = chapterPages(person);
    const last = diary[0]?.round ?? 0;
    const told = (entry) => <Entry key={entry.id || `${entry.date}-${entry.title}`} entry={entry} unit={person.money.unit} fresh={hasLived(person) && entry.round === last} open={!ahead && canStepIn(person, entry, date)} disabled={turnRunning} />;
    const running = turnRunning && (
            <div className="oh-life-pass" role="status">
            <span>{progress || "Time is passing…"}{ahead && <small>Your days are written. The rest of the world still has its turn.</small>}</span>
            <button type="button" className="oh-life-button" onClick={() => window.dispatchEvent(new CustomEvent(LET_TIME_PASS, { detail: { cancel: true } }))}>Cancel</button>
            </div>
    );
    const turner = pages.length > 1 && (
        <nav className={reading ? "oh-life-turner is-reading" : "oh-life-turner"} aria-label="Your new days" data-life-page={at + 1}>
        <button type="button" className="oh-life-button" disabled={at === 0} onClick={() => turnTo(at - 1)}><span aria-hidden="true">‹</span> <span>Back</span></button>
        <span><span data-no-translate>{at + 1} / {pages.length}</span></span>
        {reading && <button type="button" className="oh-life-button" onClick={() => turnTo(pages.length - 1)}>Skip to the end</button>}
        {reading && <button type="button" className="oh-life-button is-main" onClick={() => turnTo(at + 1)}><span>Next page</span> <span aria-hidden="true">›</span></button>}
        </nav>
    );
    if (reading) {
        return (
            <div ref={top} className="oh-life-days is-reading">
            {running}
            <div className="oh-life-diary">{told(pages[at])}</div>
            {turner}
            </div>
        );
    }
    const [newest, ...before] = diary;
    return (
        <div ref={top} className="oh-life-days">
        {running}
        {hasLived(person) && newest && <div className="oh-life-diary is-newest">{told(newest)}</div>}
        {turner}
        {!turnRunning && person.asks.map((ask) => (
            <div key={`${ask.who}-${ask.date}`} className="oh-life-ask">
            <p><b data-no-translate>{ask.who}</b><span data-no-translate>{ask.text}</span></p>
            <button type="button" className="oh-life-button" onClick={() => openLife("chat", { who: ask.who })}>Answer</button>
            </div>
        ))}
        {!turnRunning && <button type="button" className="oh-life-button is-main oh-life-next" onClick={() => openLife("actions")}>{person.ready ? "What do you do next?" : "Say who you are"}</button>}
        <div className="oh-life-diary">
        {(hasLived(person) ? before : diary).map(told)}
        </div>
        {person.chapters.map((chapter, index) => <Chapter key={chapter.through} chapter={chapter} pages={past[index]} unit={person.money.unit} />).reverse()}
        </div>
    );
};

