/*! Open Historia — the life of the person the player is © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// A game lived as one person (runtime/person.js) is played on the screens every
// game has ("we could use the normal diplomacy chat, actions and the phone, but
// so we can use it as a player", a player, 2026-12-23):
//   the chat       LifeChat: the people they know, and talking with them
//   Actions        LifeActions: what they set out to do, what is agreed and under way, letting time pass
//   Events         LifeDays, "My days" beside the world's: scenes the player can step into
//   the country    PersonDossier, "Me" beside the country: who they are, what they have
// `openLife` goes from one to another; main.jsx listens.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { almanacFigure } from "../../runtime/almanac.js";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { mutateWorldState } from "../../runtime/gameState.js";
import { partiesOf } from "../../runtime/homePolitics.js";
import { governs } from "../../runtime/leaders.js";
import { CALLED_UP, PLANS_MOST, ballotOf, canStepIn, healthWord, moneyText, moodWord, normalizePerson, splitWords, teacherOf, withTalkBegunAnew } from "../../runtime/person.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { bringPersonToLife, findGifts, locatePerson, stepIn, suggestLines, talkWith } from "../AI/gameplayLazy.js";
import { FIND_PERSON } from "../Map/PersonMarker.jsx";
import { useTurnRunning } from "./useTurnRunning.js";
import { fameOf } from "../../runtime/fame.js";
import { openRostraProfile } from "./rostraOpen.js";
import { RANK_TOLD } from "./rostraProfile.jsx";
import { hasSkills, normalizeSkills } from "../../runtime/skills.js";
import { LEVEL_TOLD, SkillEditor, SkillList, SkillsOf, editedSkills } from "./skills.jsx";
import "./life.css";

const selectPerson = (world) => world?.person ?? null;
const selectDate = (game) => game?.gameDate ?? "";
const selectCountry = (game) => game?.country ?? "";
const selectWorld = (world) => world;
const selectEvents = (events) => (Array.isArray(events) ? events : events?.events ?? []);
// What a piece of news did, as the diary marks it (runtime/person.js TOUCHES).
const TOUCH_TOLD = Object.freeze({
    "it costs them something once": "Cost you", "somebody pays them something for it, once": "Brought you", "work stops for some days, unpaid": "Days without pay", "living gets dearer for them": "Living is dearer now",
    "living gets cheaper for them": "Living is cheaper now", "their pay is cut": "Your pay was cut", "their pay goes up": "Your pay went up", [CALLED_UP]: "You are called up",
});
const DAYS_LIVED = "oh:days-lived";
const PASS = Object.freeze([{ days: 1, label: "One day" }, { days: 3, label: "Three days" }, { days: 7, label: "A week" }]);
const WENT_TOLD = Object.freeze({ done: "Done", part: "Partly", going: "Under way", refused: "Turned down", impossible: "Not possible" });
const HEALTH_TOLD = Object.freeze({ "gravely ill": "Gravely ill", ill: "Ill", "not quite well": "Not quite well", well: "Well" });
const MOOD_TOLD = Object.freeze({ "in despair": "In despair", low: "Low", "so-so": "So-so", "in good spirits": "In good spirits", happy: "Happy" });
const feelingTold = (feels) => (feels < 15 ? "Cannot stand you" : feels < 35 ? "Cold" : feels < 55 ? "Neutral" : feels < 75 ? "Likes you" : "Close to you");
export const LET_TIME_PASS = "oh:let-time-pass";
export const SKIP_PROGRESS = "oh:skip-progress";

export const LIFE_OPEN = "oh:life-open";
// panel: "chat" (`who`), "actions" (`draft`), "history" (`view`) or "me".
export const openLife = (panel, detail = {}) => window.dispatchEvent(new CustomEvent(LIFE_OPEN, { detail: { panel, ...detail } }));
const useLifeOpened = (panel, onOpen) => {
    const act = useRef(onOpen);
    act.current = onOpen;
    useEffect(() => {
        const heard = (event) => { if (event?.detail?.panel === panel) act.current?.(event.detail); };
        window.addEventListener(LIFE_OPEN, heard);
        return () => window.removeEventListener(LIFE_OPEN, heard);
    }, [panel]);
};

const changePerson = (change) => mutateWorldState((world) => (world?.person ? { ...world, person: change(world.person) } : null));
const planId = () => `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const Meter = ({ value, label }) => <span className="oh-life-meter" role="img" aria-label={label}><i style={{ width: `${Math.max(3, value)}%` }} /></span>;

const Known = ({ one, waiting, onTalk, onPlan }) => (
    <li data-life-known={one.name}>
    <div className="oh-life-row"><b data-no-translate>{one.name}</b><span className={`oh-life-feels ${one.feels < 35 ? "is-cold" : one.feels >= 75 ? "is-close" : ""}`}>{feelingTold(one.feels)}</span></div>
    <div data-no-translate className="oh-life-faint">{one.is}</div>
    <Meter value={one.feels} label={feelingTold(one.feels)} />
    {one.wants && <p data-no-translate>{one.wants}</p>}
    <SkillsOf skills={one.skills} />
    <div className="oh-life-links">
    <button type="button" className="oh-life-link is-strong" onClick={() => onTalk(one.name)}>{waiting ? "Answer them" : "Talk"}</button>
    <button type="button" className="oh-life-link" onClick={() => onPlan(one.name)}>Do something with them</button>
    </div>
    </li>
);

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
const useLife = (active) => {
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
const useGifts = (person, turnRunning) => {
    const lacking = Boolean(person?.ready && !turnRunning && (!hasSkills(person.skills) || person.people.some((one) => !one.skills?.length)));
    useEffect(() => {
        if (!lacking || asking) return;
        asking = findGifts().catch((failure) => console.warn("[life] what they are good at could not be asked.", failure)).finally(() => { asking = null; });
    }, [lacking]);
};
const hasLived = (person) => person.diary.some((entry) => entry.kind !== "start");

// What the player wrote, with what they do set apart from what they say.
const Words = ({ text }) => {
    const parts = splitWords(text);
    if (!parts.length) return text;
    return parts.map(({ kind, text: said }, index) => <React.Fragment key={index}>{index ? " " : ""}{kind === "says" ? said : <em>{said}</em>}</React.Fragment>);
};

const Frame = ({ isOpen, title, wide = false, onClose, children }) => {
    const isMobile = useIsMobile();
    return (
        <section className={`oh-life${isOpen ? " is-open" : ""}${wide ? " is-wide" : ""}${isMobile ? " is-narrow" : ""}`} aria-label={title} aria-hidden={!isOpen} inert={isOpen ? undefined : true}>
        <header><h2>{title}</h2><button type="button" className="oh-life-close" onClick={onClose} aria-label="Close panel">✕</button></header>
        {children}
        </section>
    );
};
const Launcher = ({ isOpen, title, icon, count = 0, onToggle }) => (
    <button type="button" title={title} aria-label={title} aria-expanded={isOpen} className={`oh-life-launch${isOpen ? " is-open" : ""}`} onClick={onToggle}>
    {icon}
    {count > 0 && !isOpen && <span data-no-translate aria-hidden="true">{count}</span>}
    </button>
);

// What was agreed on in a talk: it comes to pass on its day, unless the player lets it drop.
const Agreed = ({ one, disabled, onChange }) => (
    <div className={`oh-life-agreed${one.broken ? " is-broken" : ""}`} data-life-agreed={one.day || "open"}>
    <p><span className="oh-life-faint"><span data-no-translate>{[one.day ? formatGameDateReadable(one.day, "D MMMM") || one.day : "", one.who].filter(Boolean).join(" · ")}</span></span><span data-no-translate>{one.text}</span></p>
    {one.day
        ? <button type="button" className="oh-life-link" disabled={disabled} onClick={() => onChange({ ...one, broken: !one.broken })}>{one.broken ? "Keep it after all" : "Do not keep it"}</button>
        : <button type="button" className="oh-life-link" disabled={disabled} onClick={() => onChange(null)}>Let it drop</button>}
    </div>
);

// Talking with somebody they know: it takes no time, and is remembered.
const Talk = ({ person, one, disabled, onBack, onBusy }) => {
    const [draft, setDraft] = useState("");
    const [said, setSaid] = useState("");
    const [lines, setLines] = useState([]);
    const [thinking, setThinking] = useState(false);
    // Pressed once, it asks; pressed again, the talk is begun anew.
    const [sure, setSure] = useState(false);
    const today = useRuntimeState("game", selectDate);
    const talkedToday = one.talk.findLast((line) => line.me)?.date === today;
    const [error, setError] = useState("");
    const box = useRef(null);
    const end = useRef(null);
    const working = Boolean(said) || thinking;
    useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [one.talk.length, said, lines.length]);
    useEffect(() => { onBusy(working); return () => onBusy(false); }, [working, onBusy]);
    const send = async () => {
        const words = draft.trim();
        if (!words || working || disabled) return;
        setSaid(words);
        setDraft("");
        setLines([]);
        setError("");
        try {
            await talkWith({ who: one.name, said: words });
        } catch (failure) {
            setDraft(words);
            setError(failure?.message || "They did not answer. Try again.");
        } finally {
            setSaid("");
            box.current?.focus();
        }
    };
    const beginAnew = async () => {
        if (!sure) { setSure(true); return; }
        setSure(false);
        setError("");
        try { await changePerson((now) => withTalkBegunAnew(normalizePerson(now), one.name)); } catch (failure) {
            console.warn("[life] the talk could not be begun anew.", failure);
            setError("That could not be saved. Try again.");
        }
    };
    const suggest = async () => {
        setThinking(true);
        setError("");
        try { setLines(await suggestLines({ who: one.name })); } catch (failure) { setError(failure?.message || "The AI had nothing to suggest."); } finally { setThinking(false); }
    };
    return (
        <section className="oh-life-talk" aria-label="Conversation" data-life-talk={one.name}>
        <div className="oh-life-talk-head">
        {onBack && <button type="button" className="oh-life-button" onClick={onBack}>Back</button>}
        <div><h3 data-no-translate>{one.name}</h3><p className="oh-life-faint"><span data-no-translate>{one.is}</span>{" · "}<span>{feelingTold(one.feels)}</span></p></div>
        {talkedToday && <button type="button" className="oh-life-link oh-life-anew" disabled={working || disabled} title="What was said and agreed today is forgotten" onBlur={() => setSure(false)} onClick={beginAnew}>{sure ? "Forget what was said today?" : "Start this talk over"}</button>}
        </div>
        <div className="oh-life-lines" role="log" aria-live="polite">
        {one.talk.length === 0 && !said && <p className="oh-life-faint">You have not talked yet. What you say here is remembered, and what you agree on happens. What you put between *asterisks* you really do: *I show her my work*.</p>}
        {one.talk.map((line, index) => (
            <React.Fragment key={`${line.date}-${index}`}>
            {line.date && line.date !== one.talk[index - 1]?.date && <div className="oh-life-date" data-no-translate>{formatGameDateReadable(line.date, "D MMMM") || line.date}</div>}
            <p data-no-translate className={line.me ? "is-mine" : ""}><span className="oh-life-sr">{line.me ? person.name : one.name}: </span><Words text={line.text} /></p>
            </React.Fragment>
        ))}
        {said && <><p data-no-translate className="is-mine"><Words text={said} /></p><p className="is-thinking" role="status"><span data-no-translate>{one.name}</span>{" "}<span>is thinking…</span></p></>}
        <span ref={end} />
        </div>
        {error && <div role="alert" className="oh-life-error">{error}</div>}
        {lines.length > 0 && !said && (
            <div className="oh-life-suggested" role="group" aria-label="What you could say">
            {lines.map((line) => <button key={line} type="button" data-no-translate onClick={() => { setDraft(line); setLines([]); box.current?.focus(); }}>{line}</button>)}
            </div>
        )}
        <div className="oh-life-write">
        <textarea ref={box} aria-label="What you say" rows={2} maxLength={600} value={draft} disabled={Boolean(said) || disabled} placeholder={disabled ? "Time is passing…" : "Say something, or *do something*…"} onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} />
        <div className="oh-life-stack">
        <button type="button" className="oh-life-button is-main" disabled={!draft.trim() || working || disabled} onClick={send}>Say it</button>
        <button type="button" className="oh-life-button" disabled={working || disabled} onClick={suggest}>{thinking ? "Thinking…" : "Ideas"}</button>
        </div>
        </div>
        </section>
    );
};

// The country they live in: who governs it, how things stand, and what it is talking about.
const Country = ({ world, country, date }) => {
    const events = useRuntimeState("events", selectEvents) ?? [];
    const named = country.toLowerCase();
    const news = events.filter((event) => event?.playerRelated === true || `${event?.title}`.toLowerCase().includes(named)).slice(-3).reverse();
    const leader = governs(world, country)?.name;
    // (Its own figures once they are worked out, else those the scenario began with.)
    const figure = (name) => { const value = world?.countryStats?.[country]?.economy?.[name] ?? almanacFigure(world, country, name, date); return Number.isFinite(value) ? Math.round(value * 10) / 10 : null; };
    const [prices, jobless] = [figure("inflation"), figure("unemployment")];
    const election = world?.home?.election?.date;
    return (
        <section data-life-country={country}>
        <h3 data-no-translate>{country}</h3>
        {leader && <div className="oh-life-row"><span>Governed by</span><b data-no-translate>{leader}</b></div>}
        {prices !== null && <div className="oh-life-row"><span>Prices, a year</span><b data-no-translate>{prices > 0 ? "+" : ""}{prices}%</b></div>}
        {jobless !== null && <div className="oh-life-row"><span>Without work</span><b data-no-translate>{jobless}%</b></div>}
        {election && election > date && <div className="oh-life-row"><span>Next election</span><b data-no-translate>{formatGameDateReadable(election, "D MMMM YYYY") || election}</b></div>}
        {news.length > 0 && <ul className="oh-life-headlines">{news.map((event) => <li key={event.id} data-no-translate>{event.title}</li>)}</ul>}
        <button type="button" className="oh-life-link" onClick={() => openLife("history", { view: "stories" })}>All the news</button>
        </section>
    );
};

// Their vote in an election that is near. One among millions: it is told, and does not decide.
const Ballot = ({ parties, day, vote, disabled, onChange }) => (
    <fieldset className="oh-life-ballot" disabled={disabled} data-life-ballot={day}>
    <legend><span>Election on</span>{" "}<span data-no-translate>{formatGameDateReadable(day, "D MMMM") || day}</span></legend>
    <label htmlFor="oh-life-vote">Whom do you vote for?</label>
    <select id="oh-life-vote" value={vote?.date === day ? vote.party : ""} onChange={(event) => onChange({ date: day, party: event.target.value })}>
    <option value="">Nobody: I stay at home</option>
    {parties.map((party) => <option key={party.id} value={party.name} data-no-translate>{party.leader ? `${party.name} (${party.leader})` : party.name}</option>)}
    </select>
    </fieldset>
);

// Who this is, before the first day has passed: filled in by the AI from what the player wrote.
const Beginning = ({ person }) => {
    const [about, setAbout] = useState(person.about);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState("");
    const asked = useRef(false);
    const write = useCallback(async (words) => {
        setWorking(true);
        setError("");
        try {
            await bringPersonToLife({ about: words });
        } catch (failure) {
            setError(failure?.message || "The AI could not tell who this is. Try again.");
        } finally {
            setWorking(false);
        }
    }, []);
    useEffect(() => {
        if (person.ready || asked.current) return;
        asked.current = true;
        void write(person.about);
    }, [person.ready, person.about, write]);
    return (
        <section className="oh-life-begin" aria-busy={working}>
        <h3>{person.ready ? "Is this who you want to be?" : "Filling in your life"}</h3>
        <p>{person.ready ? "Change the words and have it written again, as often as you like, until your first day has passed." : "The AI writes your work, your home and the people you know from what you told about yourself."}</p>
        {(person.ready || error) && (
            <>
            <textarea aria-label="Who you are" value={about} maxLength={1200} rows={3} disabled={working} onChange={(event) => setAbout(event.target.value)} />
            <button type="button" className="oh-life-button" disabled={working} onClick={() => write(about)}>{working ? "Writing…" : "Write it again"}</button>
            {person.ready && !working && <button type="button" className="oh-life-link" onClick={() => openLife("me")}>What you are good at</button>}
            </>
        )}
        {working && <div role="status" className="oh-life-working">Writing who you are…</div>}
        {error && <div role="alert" className="oh-life-error">{error}</div>}
        </section>
    );
};

// ---- The chat -----------------------------------------------------------------------------

export const LifeChat = ({ isOpen, onToggle, icon }) => {
    const { person, turnRunning } = useLife(isOpen);
    const isMobile = useIsMobile();
    const [who, setWho] = useState("");
    const [, setBusy] = useState(false);
    useLifeOpened("chat", (detail) => { if (detail.who) setWho(detail.who); });
    const people = person?.people ?? [];
    const waiting = new Set((person?.asks ?? []).map((ask) => ask.who));
    const one = people.find((entry) => entry.name === who) ?? (isMobile ? null : people.find((entry) => waiting.has(entry.name)) ?? people[0] ?? null);
    return (
        <>
        {person && (
            <Frame isOpen={isOpen} title="Conversations" wide onClose={onToggle}>
            <div className={`oh-life-body${one ? " has-one" : ""}`}>
            {!(isMobile && one) && (
                <nav className="oh-life-contacts" aria-label="People you know">
                {people.length === 0 && <p className="oh-life-faint">First say who you are, under Actions.</p>}
                {people.map((entry) => (
                    <button key={entry.name} type="button" aria-pressed={entry === one} onClick={() => setWho(entry.name)} data-life-contact={entry.name}>
                    <span className="oh-life-row"><b data-no-translate>{entry.name}</b>{waiting.has(entry.name) && <i>Asks you</i>}</span>
                    <span data-no-translate className="oh-life-faint">{entry.is}</span>
                    <Meter value={entry.feels} label={feelingTold(entry.feels)} />
                    </button>
                ))}
                </nav>
            )}
            {one && <main className="is-talking"><Talk key={one.name} person={person} one={one} disabled={turnRunning} onBack={isMobile ? () => setWho("") : null} onBusy={setBusy} /></main>}
            </div>
            </Frame>
        )}
        <Launcher isOpen={isOpen} title="Conversations" icon={icon} count={waiting.size} onToggle={onToggle} />
        </>
    );
};

// ---- Actions ------------------------------------------------------------------------------

export const LifeActions = ({ isOpen, onToggle, icon }) => {
    const { person, turnRunning } = useLife(isOpen);
    const world = useRuntimeState("world", selectWorld);
    const country = useRuntimeState("game", selectCountry) ?? "";
    const date = useRuntimeState("game", selectDate);
    const [draft, setDraft] = useState("");
    const [error, setError] = useState("");
    const input = useRef(null);
    useLifeOpened("actions", (detail) => { if (detail.draft) { setDraft(detail.draft); window.setTimeout(() => input.current?.focus(), 60); } });
    const ballot = ballotOf(world, country, date);
    const parties = useMemo(() => (ballot ? partiesOf(world, country) : []), [ballot, world, country]);
    const full = (person?.plans.length ?? 0) >= PLANS_MOST;
    const save = async (change) => {
        setError("");
        try { await changePerson(change); return true; } catch (failure) {
            console.warn("[life] the plan could not be saved.", failure);
            setError("That could not be saved. Try again.");
            return false;
        }
    };
    const add = async () => {
        const text = draft.trim();
        if (!text || turnRunning || full) return;
        if (await save((now) => ({ ...now, plans: [...(now.plans ?? []), { id: planId(), text }] }))) setDraft("");
    };
    // (A plan still in the box counts, as anyone would expect.)
    const pass = async (days) => {
        if (draft.trim() && !full) await add();
        window.dispatchEvent(new CustomEvent(LET_TIME_PASS, { detail: { days } }));
    };
    const changeAgreed = (one, next) => save((now) => ({ ...now, agreed: (now.agreed ?? []).flatMap((entry) => (entry.id !== one.id ? [entry] : next ? [next] : [])) }));
    return (
        <>
        {person && (
            <Frame isOpen={isOpen} title="Actions" onClose={onToggle}>
            <div className="oh-life-scroll">
            {!hasLived(person) && <Beginning person={person} />}
            {person.ready && (
                <section className="oh-life-plans">
                {ballot && parties.length > 1 && <Ballot parties={parties} day={ballot} vote={person.vote} disabled={turnRunning} onChange={(vote) => save((now) => ({ ...now, vote }))} />}
                <label htmlFor="oh-life-plan">What do you set out to do?</label>
                {person.plans.length > 0 && (
                    <ol>
                    {person.plans.map((plan) => (
                        <li key={plan.id}><span data-no-translate><Words text={plan.text} /></span><button type="button" aria-label="Remove this plan" disabled={turnRunning} onClick={() => save((now) => ({ ...now, plans: (now.plans ?? []).filter((one) => one.id !== plan.id) }))}>✕</button></li>
                    ))}
                    </ol>
                )}
                <div className="oh-life-write">
                <textarea id="oh-life-plan" ref={input} rows={3} maxLength={300} value={draft} disabled={turnRunning || full} placeholder={full ? "Four plans are enough for now. Let some time pass." : "Ask my boss for a raise, visit my mother on Sunday…"} onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void add(); } }} />
                <button type="button" className="oh-life-button" disabled={!draft.trim() || turnRunning || full} onClick={add}>Add</button>
                </div>
                <p className="oh-life-faint">A word to the storyteller goes between braces, and comes true: {"{I find one}"}.</p>
                <div className="oh-life-pass" role="group" aria-label="Let time pass">
                <span>{turnRunning ? "Time is passing…" : "Let time pass"}</span>
                {!turnRunning && PASS.map(({ days, label }) => <button key={days} type="button" className="oh-life-button is-main" onClick={() => pass(days)}>{label}</button>)}
                </div>
                {error && <div role="alert" className="oh-life-error">{error}</div>}
                </section>
            )}
            {person.agreed.length > 0 && <section className="oh-life-part"><h3>Agreed</h3>{person.agreed.map((one) => <Agreed key={one.id} one={one} disabled={turnRunning} onChange={(next) => changeAgreed(one, next)} />)}</section>}
            {person.pursuits.length > 0 && (
                <section className="oh-life-part">
                <h3>Under way</h3>
                {person.pursuits.map((one) => (
                    <div key={one.id} className="oh-life-agreed" data-life-pursuit={one.id}>
                    <p><span data-no-translate>{one.text}</span>{one.so && <span data-no-translate className="oh-life-faint">{one.so}</span>}</p>
                    <button type="button" className="oh-life-link" disabled={turnRunning} onClick={() => save((now) => ({ ...now, pursuits: (now.pursuits ?? []).filter((entry) => entry.id !== one.id) }))}>Give it up</button>
                    </div>
                ))}
                </section>
            )}
            </div>
            </Frame>
        )}
        <Launcher isOpen={isOpen} title="Actions" icon={icon} count={person?.plans.length ?? 0} onToggle={onToggle} />
        </>
    );
};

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
    if (!open) return <button type="button" className="oh-life-button oh-life-stepin" disabled={disabled} onClick={() => setOpen(true)}>Step in</button>;
    return (
        <div className="oh-life-step">
        {said && <><Scene lines={[{ who: "", says: "" }, { who: "…", says: said, me: true }].slice(1)} /><p role="status" className="oh-life-working">What happens now…</p></>}
        <div className="oh-life-write">
        <textarea aria-label="What you say or do" rows={2} maxLength={600} value={draft} disabled={Boolean(said) || disabled} placeholder="Wait. *I put my laptop on the desk and show it running*" onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} />
        <button type="button" className="oh-life-button is-main" disabled={!draft.trim() || Boolean(said) || disabled} onClick={send}>Go on</button>
        </div>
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
    {open && <StepIn entry={entry} disabled={disabled} />}
    </div>}
    </article>
);

export const LifeDays = ({ active = true }) => {
    const { person, turnRunning, progress, ahead } = useLife(active);
    const date = useRuntimeState("game", selectDate);
    useGifts(person, turnRunning);
    const lost = Boolean(person?.ready && !person.place);
    useEffect(() => { if (lost) locatePerson().catch((failure) => console.warn("[life] they could not be put on the map.", failure)); }, [lost]);
    if (!person) return null;
    const diary = [...person.diary].reverse();
    const last = diary[0]?.round ?? 0;
    return (
        <div className="oh-life-days">
        {turnRunning && (
            <div className="oh-life-pass" role="status">
            <span>{progress || "Time is passing…"}{ahead && <small>Your days are written. The rest of the world still has its turn.</small>}</span>
            <button type="button" className="oh-life-button" onClick={() => window.dispatchEvent(new CustomEvent(LET_TIME_PASS, { detail: { cancel: true } }))}>Cancel</button>
            </div>
        )}
        {!turnRunning && person.asks.map((ask) => (
            <div key={`${ask.who}-${ask.date}`} className="oh-life-ask">
            <p><b data-no-translate>{ask.who}</b><span data-no-translate>{ask.text}</span></p>
            <button type="button" className="oh-life-button" onClick={() => openLife("chat", { who: ask.who })}>Answer</button>
            </div>
        ))}
        {!turnRunning && <button type="button" className="oh-life-button is-main oh-life-next" onClick={() => openLife("actions")}>{person.ready ? "What do you do next?" : "Say who you are"}</button>}
        <div className="oh-life-diary">
        {diary.map((entry) => <Entry key={entry.id || `${entry.date}-${entry.title}`} entry={entry} unit={person.money.unit} fresh={hasLived(person) && entry.round === last} open={!ahead && canStepIn(person, entry, date)} disabled={turnRunning} />)}
        </div>
        </div>
    );
};

// ---- The country panel: themselves -----------------------------------------------------------

// What they are good at: the player's to set until days have passed with it, and to practise from then on.
const Skills = ({ person, disabled }) => {
    const [draft, setDraft] = useState(null);
    const [error, setError] = useState("");
    const save = async (change) => {
        setError("");
        try { await changePerson((now) => ({ ...now, skills: normalizeSkills(change(now.skills ?? [])) })); return true; } catch (failure) {
            console.warn("[life] the skills could not be saved.", failure);
            setError("That could not be saved. Try again.");
            return false;
        }
    };
    const settle = async () => {
        const chosen = editedSkills(draft);
        // (One given back to the AI stays as it was: it is asked only when a life is written.)
        if (await save((now) => [...chosen, ...normalizeSkills(now).filter((one) => one.general && !chosen.some((other) => other.name === one.name))])) setDraft(null);
    };
    return (
        <section data-life-skills="">
        <h3>What you are good at</h3>
        {!hasSkills(person.skills) ? <p role="status" className="oh-life-faint">Finding out what you are good at…</p> : draft ? (
            <>
            <SkillEditor life skills={draft} disabled={disabled} onChange={setDraft} />
            <div className="oh-life-links"><button type="button" className="oh-life-button is-main" disabled={disabled} onClick={settle}>Keep these</button><button type="button" className="oh-life-link" onClick={() => setDraft(null)}>Cancel</button></div>
            </>
        ) : (
            <>
            <SkillList skills={person.skills} disabled={disabled} teacher={(name) => teacherOf(person, name)?.name ?? ""} onPractice={(name, practice) => save((now) => now.map((one) => (one.name === name ? { ...one, practice } : practice === "all" && one.practice === "all" ? { ...one, practice: "" } : one)))} onLearn={(name) => save((now) => [...now, { name, value: 0, practice: "some" }])} />
            {person.skillsOpen && <p className="oh-life-faint">Not who you had in mind? Until days have passed you can still change it.{" "}<button type="button" className="oh-life-link" disabled={disabled} onClick={() => setDraft(person.skills.map((one) => ({ ...one, set: true, ...(one.general ? {} : { custom: true }) })))}>Change it</button></p>}
            </>
        )}
        {error && <div role="alert" className="oh-life-error">{error}</div>}
        </section>
    );
};

export const PersonDossier = ({ active }) => {
    const { person, turnRunning } = useLife(active);
    useGifts(person, turnRunning);
    const world = useRuntimeState("world", selectWorld);
    const country = useRuntimeState("game", selectCountry) ?? "";
    const date = useRuntimeState("game", selectDate);
    if (!person) return null;
    const { money } = person;
    return (
        <div className="oh-life-dossier" data-life-dossier="">
        <div className="oh-life-who">
        <h2 data-no-translate>{person.name}{person.age ? <small>{person.age}</small> : null}</h2>
        <p data-no-translate>{person.work}</p>
        </div>
        {person.ready && (
            <>
            <dl>
            <div><dt>In hand</dt><dd data-no-translate className={money.inHand < 0 ? "is-low" : ""}>{moneyText(money.inHand, money.unit)}</dd></div>
            <div><dt>Health</dt><dd>{HEALTH_TOLD[healthWord(person.health)]}</dd><Meter value={person.health} label="Health" /></div>
            <div><dt>Mood</dt><dd>{MOOD_TOLD[moodWord(person.mood)]}</dd><Meter value={person.mood} label="Mood" /></div>
            <div><dt>Followers</dt><dd data-no-translate>{person.followers.toLocaleString("en-US")}</dd><button type="button" className="oh-life-link" onClick={openRostraProfile}>{RANK_TOLD[fameOf(person.followers)]}</button></div>
            </dl>
            <Skills person={person} disabled={turnRunning} />
            <section>
            <h3>Where you are</h3>
            <p data-no-translate>{person.place?.name || person.town}</p>
            {person.place && <button type="button" className="oh-life-link" onClick={() => window.dispatchEvent(new CustomEvent(FIND_PERSON))}>Show on the map</button>}
            </section>
            <section>
            <h3>Money</h3>
            <div className="oh-life-row"><span>Pay a month</span><b data-no-translate>{moneyText(money.pay, money.unit)}</b></div>
            <div className="oh-life-row"><span>Home, food and bills</span><b data-no-translate>{moneyText(-money.costs, money.unit)}</b></div>
            {money.log.length > 0 && (
                <ul className="oh-life-log">
                {money.log.slice(-6).reverse().map((entry, index) => <li key={`${entry.date}-${index}`} className="oh-life-row"><span><span data-no-translate>{formatGameDateReadable(entry.date, "D MMM") || date}</span>{" "}<span>{entry.about}</span></span><b data-no-translate>{entry.amount > 0 ? "+" : ""}{moneyText(entry.amount, money.unit)}</b></li>)}
                </ul>
            )}
            </section>
            <section>
            <h3>Home</h3>
            <p data-no-translate>{person.lives}</p>
            {person.trouble && <p data-no-translate className="oh-life-faint">{person.trouble}</p>}
            </section>
            <section>
            <h3>People you know</h3>
            <ul className="oh-life-people">{person.people.map((one) => <Known key={one.name} one={one} waiting={person.asks.some((ask) => ask.who === one.name)} onTalk={(who) => openLife("chat", { who })} onPlan={(who) => openLife("actions", { draft: `Go with ${who} to ` })} />)}</ul>
            </section>
            {country && <Country world={world} country={country} date={date} />}
            </>
        )}
        </div>
    );
};
