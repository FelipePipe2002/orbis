/*! Open Historia — the life of the person the player is © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Where a game lived as one person is played (runtime/person.js): what they set
// out to do and how many days pass, the diary of what came of it, and beside it
// who they are, what they have and whom they know. The world's own events stay
// in the Events panel; this is the rest of the day.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { almanacFigure } from "../../runtime/almanac.js";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { mutateWorldState } from "../../runtime/gameState.js";
import { partiesOf } from "../../runtime/homePolitics.js";
import { governs } from "../../runtime/leaders.js";
import { CALLED_UP, PLANS_MOST, ballotOf, healthWord, moneyText, moodWord, normalizePerson } from "../../runtime/person.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { bringPersonToLife, suggestLines, talkWith } from "../AI/gameplayLazy.js";
import { useTurnRunning } from "./useTurnRunning.js";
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
const WENT_TOLD = Object.freeze({ done: "Done", going: "Under way", refused: "Turned down", impossible: "Not possible" });
const HEALTH_TOLD = Object.freeze({ "gravely ill": "Gravely ill", ill: "Ill", "not quite well": "Not quite well", well: "Well" });
const MOOD_TOLD = Object.freeze({ "in despair": "In despair", low: "Low", "so-so": "So-so", "in good spirits": "In good spirits", happy: "Happy" });
const feelingTold = (feels) => (feels < 15 ? "Cannot stand you" : feels < 35 ? "Cold" : feels < 55 ? "Neutral" : feels < 75 ? "Likes you" : "Close to you");
export const LET_TIME_PASS = "oh:let-time-pass";
export const SKIP_PROGRESS = "oh:skip-progress";

const changePerson = (change) => mutateWorldState((world) => (world?.person ? { ...world, person: change(world.person) } : null));
const planId = () => `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const Meter = ({ value, label }) => <span className="oh-life-meter" role="img" aria-label={label}><i style={{ width: `${Math.max(3, value)}%` }} /></span>;

const Known = ({ one, waiting, onTalk, onPlan }) => (
    <li data-life-known={one.name}>
    <div className="oh-life-row"><b data-no-translate>{one.name}</b><span className={`oh-life-feels ${one.feels < 35 ? "is-cold" : one.feels >= 75 ? "is-close" : ""}`}>{feelingTold(one.feels)}</span></div>
    <div data-no-translate className="oh-life-faint">{one.is}</div>
    <Meter value={one.feels} label={feelingTold(one.feels)} />
    {one.wants && <p data-no-translate>{one.wants}</p>}
    <div className="oh-life-links">
    <button type="button" className="oh-life-link is-strong" onClick={() => onTalk(one.name)}>{waiting ? "Answer them" : "Talk"}</button>
    <button type="button" className="oh-life-link" onClick={() => onPlan(one.name)}>Do something with them</button>
    </div>
    </li>
);

// An election, and their pay following prices: the game's own words, not the AI's.
const Told = ({ entry, unit }) => (entry.kind === "vote" ? (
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

const Entry = ({ entry, unit, fresh }) => (
    <article className={`oh-life-entry${fresh ? " is-new" : ""}`} data-life-entry={entry.kind}>
    <div className="oh-life-day" data-no-translate><span>{formatGameDateReadable(entry.date, "MMM") || ""}</span><strong>{formatGameDateReadable(entry.date, "D") || ""}</strong></div>
    {entry.kind === "vote" || entry.kind === "raise" ? <div><Told entry={entry} unit={unit} /></div> : <div>
    <h3 data-no-translate>{entry.title}</h3>
    {(entry.went || entry.money || entry.feels || entry.what) && (
        <div className="oh-life-marks">
        {entry.went && <span data-went={entry.went}>{WENT_TOLD[entry.went]}</span>}
        {entry.what && TOUCH_TOLD[entry.what] && <span data-touch={entry.what}>{TOUCH_TOLD[entry.what]}</span>}
        {entry.money ? <span data-no-translate>{entry.money > 0 ? "+" : ""}{moneyText(entry.money, unit)}</span> : null}
        {entry.feels ? <span><span data-no-translate>{entry.who}</span>{": "}<span>{entry.feels > 0 ? "closer to you" : "colder to you"}</span></span> : null}
        </div>
    )}
    {entry.text && <p data-no-translate>{entry.text}</p>}
    </div>}
    </article>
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
    const suggest = async () => {
        setThinking(true);
        setError("");
        try { setLines(await suggestLines({ who: one.name })); } catch (failure) { setError(failure?.message || "The AI had nothing to suggest."); } finally { setThinking(false); }
    };
    return (
        <section className="oh-life-talk" aria-label="Conversation" data-life-talk={one.name}>
        <div className="oh-life-talk-head">
        <button type="button" className="oh-life-button" onClick={onBack}>Back</button>
        <div><h3 data-no-translate>{one.name}</h3><p className="oh-life-faint"><span data-no-translate>{one.is}</span>{" · "}<span>{feelingTold(one.feels)}</span></p></div>
        </div>
        <div className="oh-life-lines" role="log" aria-live="polite">
        {one.talk.length === 0 && !said && <p className="oh-life-faint">You have not talked yet. What you say here is remembered, and what you agree on happens.</p>}
        {one.talk.map((line, index) => (
            <React.Fragment key={`${line.date}-${index}`}>
            {line.date && line.date !== one.talk[index - 1]?.date && <div className="oh-life-date" data-no-translate>{formatGameDateReadable(line.date, "D MMMM") || line.date}</div>}
            <p data-no-translate className={line.me ? "is-mine" : ""}><span className="oh-life-sr">{line.me ? person.name : one.name}: </span>{line.text}</p>
            </React.Fragment>
        ))}
        {said && <><p data-no-translate className="is-mine">{said}</p><p className="is-thinking" role="status"><span data-no-translate>{one.name}</span>{" "}<span>is thinking…</span></p></>}
        <span ref={end} />
        </div>
        {error && <div role="alert" className="oh-life-error">{error}</div>}
        {lines.length > 0 && !said && (
            <div className="oh-life-suggested" role="group" aria-label="What you could say">
            {lines.map((line) => <button key={line} type="button" data-no-translate onClick={() => { setDraft(line); setLines([]); box.current?.focus(); }}>{line}</button>)}
            </div>
        )}
        <div className="oh-life-write">
        <textarea ref={box} aria-label="What you say" rows={2} maxLength={600} value={draft} disabled={Boolean(said) || disabled} placeholder={disabled ? "Time is passing…" : "Say something…"} onChange={(event) => setDraft(event.target.value)}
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
const Country = ({ world, country, date, onOpenNews }) => {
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
        <button type="button" className="oh-life-link" onClick={onOpenNews}>All the news</button>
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
            </>
        )}
        {working && <div role="status" className="oh-life-working">Writing who you are…</div>}
        {error && <div role="alert" className="oh-life-error">{error}</div>}
        </section>
    );
};

const LifePanel = ({ isOpen, onClose, onOpenNews }) => {
    const saved = useRuntimeState("world", selectPerson);
    // (A life begun before a part of the record existed has it from here on.)
    const world = useRuntimeState("world", selectWorld);
    const country = useRuntimeState("game", selectCountry) ?? "";
    const date = useRuntimeState("game", selectDate);
    const turnRunning = useTurnRunning(isOpen);
    // Their days are told before the world has had its turn: read them while it does.
    const [ahead, setAhead] = useState(null);
    useEffect(() => {
        const lived = (event) => setAhead(event?.detail?.person ?? null);
        window.addEventListener(DAYS_LIVED, lived);
        return () => window.removeEventListener(DAYS_LIVED, lived);
    }, []);
    useEffect(() => { if (!turnRunning) setAhead(null); }, [turnRunning]);
    useEffect(() => { setAhead(null); }, [saved]);
    const person = useMemo(() => normalizePerson(turnRunning && ahead ? ahead : saved), [saved, ahead, turnRunning]);
    const ballot = ballotOf(world, country, date);
    const parties = useMemo(() => (ballot ? partiesOf(world, country) : []), [ballot, world, country]);
    const isMobile = useIsMobile();
    const [draft, setDraft] = useState("");
    const [error, setError] = useState("");
    const [progress, setProgress] = useState("");
    const input = useRef(null);
    const [talking, setTalking] = useState("");
    const [talkBusy, setTalkBusy] = useState(false);
    const main = useRef(null);
    useEffect(() => {
        const heard = (event) => setProgress(String(event?.detail?.text ?? ""));
        window.addEventListener(SKIP_PROGRESS, heard);
        return () => window.removeEventListener(SKIP_PROGRESS, heard);
    }, []);
    const diary = useMemo(() => [...(person?.diary ?? [])].reverse(), [person]);
    if (!person) return null;
    const lived = person.diary.some((entry) => entry.kind !== "start");
    const last = diary[0]?.round ?? 0;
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
        if (!text || turnRunning || person.plans.length >= PLANS_MOST) return;
        if (await save((now) => ({ ...now, plans: [...(now.plans ?? []), { id: planId(), text }] }))) setDraft("");
    };
    // (A plan still in the box counts, as anyone would expect.)
    const pass = async (days) => {
        if (draft.trim() && person.plans.length < PLANS_MOST) await add();
        window.dispatchEvent(new CustomEvent(LET_TIME_PASS, { detail: { days } }));
    };
    const partner = talking ? person.people.find((one) => one.name === talking) : null;
    const talkTo = (name) => { setTalking(name); if (isMobile) main.current?.scrollIntoView({ block: "start" }); };
    const planWith = (name) => { setTalking(""); setDraft(`Go with ${name} to `); window.setTimeout(() => input.current?.focus(), 0); };
    const changeAgreed = (one, next) => save((now) => ({ ...now, agreed: (now.agreed ?? []).flatMap((entry) => (entry.id !== one.id ? [entry] : next ? [next] : [])) }));
    const full = person.plans.length >= PLANS_MOST;
    const { money } = person;
    return (
        <section className={`oh-life${isOpen ? " is-open" : ""}${isMobile ? " is-narrow" : ""}`} aria-label="Your life" aria-hidden={!isOpen} inert={isOpen ? undefined : true}>
        <header>
        <div className="oh-life-who">
        <h2 data-no-translate>{person.name}{person.age ? <small>{person.age}</small> : null}</h2>
        <p data-no-translate>{[person.work, person.town].filter(Boolean).join(" · ")}</p>
        </div>
        {person.ready && (
            <dl>
            <div><dt>In hand</dt><dd data-no-translate className={money.inHand < 0 ? "is-low" : ""}>{moneyText(money.inHand, money.unit)}</dd></div>
            <div><dt>Health</dt><dd>{HEALTH_TOLD[healthWord(person.health)]}</dd><Meter value={person.health} label="Health" /></div>
            <div><dt>Mood</dt><dd>{MOOD_TOLD[moodWord(person.mood)]}</dd><Meter value={person.mood} label="Mood" /></div>
            </dl>
        )}
        <button type="button" className="oh-life-close" onClick={onClose} aria-label="Close panel">✕</button>
        </header>
        <div className="oh-life-body">
        <main ref={main} className={partner ? "is-talking" : ""}>
        {partner && <Talk key={partner.name} person={person} one={partner} disabled={turnRunning} onBack={() => setTalking("")} onBusy={setTalkBusy} />}
        {!lived && !partner && <Beginning person={person} />}
        {person.ready && !partner && (
            <section className="oh-life-plans">
            {person.asks.map((ask) => (
                <div key={`${ask.who}-${ask.date}`} className="oh-life-ask">
                <p><b data-no-translate>{ask.who}</b><span data-no-translate>{ask.text}</span></p>
                <button type="button" className="oh-life-button" onClick={() => talkTo(ask.who)}>Answer</button>
                </div>
            ))}
            {ballot && parties.length > 1 && <Ballot parties={parties} day={ballot} vote={person.vote} disabled={turnRunning} onChange={(vote) => save((now) => ({ ...now, vote }))} />}
            {person.agreed.length > 0 && <div className="oh-life-agreements"><h3>Agreed</h3>{person.agreed.map((one) => <Agreed key={one.id} one={one} disabled={turnRunning} onChange={(next) => changeAgreed(one, next)} />)}</div>}
            <label htmlFor="oh-life-plan">What do you set out to do?</label>
            {person.plans.length > 0 && (
                <ol>
                {person.plans.map((plan) => (
                    <li key={plan.id}><span data-no-translate>{plan.text}</span><button type="button" aria-label="Remove this plan" disabled={turnRunning} onClick={() => save((now) => ({ ...now, plans: (now.plans ?? []).filter((one) => one.id !== plan.id) }))}>✕</button></li>
                ))}
                </ol>
            )}
            <div className="oh-life-write">
            <textarea id="oh-life-plan" ref={input} rows={2} maxLength={300} value={draft} disabled={turnRunning || full} placeholder={full ? "Four plans are enough for now. Let some time pass." : "Ask my boss for a raise, visit my mother on Sunday…"} onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void add(); } }} />
            <button type="button" className="oh-life-button" disabled={!draft.trim() || turnRunning || full} onClick={add}>Add</button>
            </div>
            <div className="oh-life-pass" role="group" aria-label="Let time pass">
            <span>{turnRunning ? progress || "Time is passing…" : "Let time pass"}</span>
            {turnRunning
                ? <button type="button" className="oh-life-button" onClick={() => window.dispatchEvent(new CustomEvent(LET_TIME_PASS, { detail: { cancel: true } }))}>Cancel</button>
                : PASS.map(({ days, label }) => <button key={days} type="button" className="oh-life-button is-main" disabled={talkBusy} onClick={() => pass(days)}>{label}</button>)}
            </div>
            {error && <div role="alert" className="oh-life-error">{error}</div>}
            </section>
        )}
        {person.ready && !partner && (
            <section className="oh-life-diary" aria-label="Diary">
            {diary.map((entry) => <Entry key={entry.id || `${entry.date}-${entry.title}`} entry={entry} unit={money.unit} fresh={lived && entry.round === last} />)}
            </section>
        )}
        </main>
        {person.ready && (
            <aside>
            <section>
            <h3>Home</h3>
            <p data-no-translate>{person.lives}</p>
            {person.trouble && <p data-no-translate className="oh-life-faint">{person.trouble}</p>}
            </section>
            <section>
            <h3>Money</h3>
            <div className="oh-life-row"><span>Pay a month</span><b data-no-translate>{moneyText(money.pay, money.unit)}</b></div>
            <div className="oh-life-row"><span>Home, food and bills</span><b data-no-translate>{moneyText(-money.costs, money.unit)}</b></div>
            {money.log.length > 0 && (
                <ul className="oh-life-log">
                {money.log.slice(-5).reverse().map((entry, index) => <li key={`${entry.date}-${index}`} className="oh-life-row"><span><span data-no-translate>{formatGameDateReadable(entry.date, "D MMM") || date}</span>{" "}<span>{entry.about}</span></span><b data-no-translate>{entry.amount > 0 ? "+" : ""}{moneyText(entry.amount, money.unit)}</b></li>)}
                </ul>
            )}
            </section>
            {country && <Country world={world} country={country} date={date} onOpenNews={onOpenNews} />}
            <section>
            <h3>People you know</h3>
            <ul className="oh-life-people">{person.people.map((one) => <Known key={one.name} one={one} waiting={person.asks.some((ask) => ask.who === one.name)} onTalk={talkTo} onPlan={planWith} />)}</ul>
            </section>
            </aside>
        )}
        </div>
        </section>
    );
};

const LifeIcon = () => (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6z" /><path d="M6 3v18M4 7h3M4 12h3M4 17h3" /><path d="M10 8h5M10 12h5" />
    </svg>
);

// The dock's launcher, with the panel it opens (as actions.jsx).
export const LifeButton = ({ isOpen, onToggle, onOpenNews }) => {
    const asks = useRuntimeState("world", (world) => world?.person?.asks?.length ?? 0) ?? 0;
    return (
        <>
        <LifePanel isOpen={isOpen} onClose={onToggle} onOpenNews={onOpenNews} />
        <button type="button" title="Your life" aria-label="Your life" aria-expanded={isOpen} className={`oh-life-launch${isOpen ? " is-open" : ""}`} onClick={onToggle}>
        <LifeIcon />
        {asks > 0 && !isOpen && <span data-no-translate aria-hidden="true">{asks}</span>}
        </button>
        </>
    );
};
