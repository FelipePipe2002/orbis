/*! Open Historia — the life of the person the player is © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Where a game lived as one person is played (runtime/person.js): what they set
// out to do and how many days pass, the diary of what came of it, and beside it
// who they are, what they have and whom they know. The world's own events stay
// in the Events panel; this is the rest of the day.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { mutateWorldState } from "../../runtime/gameState.js";
import { PLANS_MOST, healthWord, moneyText, moodWord } from "../../runtime/person.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { bringPersonToLife } from "../AI/gameplayLazy.js";
import { useTurnRunning } from "./useTurnRunning.js";
import "./life.css";

const selectPerson = (world) => world?.person ?? null;
const selectDate = (game) => game?.gameDate ?? "";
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

const Known = ({ one, onSpeak }) => (
    <li data-life-known={one.name}>
    <div className="oh-life-row"><b data-no-translate>{one.name}</b><span className={`oh-life-feels ${one.feels < 35 ? "is-cold" : one.feels >= 75 ? "is-close" : ""}`}>{feelingTold(one.feels)}</span></div>
    <div data-no-translate className="oh-life-faint">{one.is}</div>
    <Meter value={one.feels} label={feelingTold(one.feels)} />
    {one.wants && <p data-no-translate>{one.wants}</p>}
    <button type="button" className="oh-life-link" onClick={() => onSpeak(one.name)}>Do something with them</button>
    </li>
);

const Entry = ({ entry, unit, fresh }) => (
    <article className={`oh-life-entry${fresh ? " is-new" : ""}`} data-life-entry={entry.kind}>
    <div className="oh-life-day" data-no-translate><span>{formatGameDateReadable(entry.date, "MMM") || ""}</span><strong>{formatGameDateReadable(entry.date, "D") || ""}</strong></div>
    <div>
    <h3 data-no-translate>{entry.title}</h3>
    {(entry.went || entry.money || entry.feels) && (
        <div className="oh-life-marks">
        {entry.went && <span data-went={entry.went}>{WENT_TOLD[entry.went]}</span>}
        {entry.money ? <span data-no-translate>{entry.money > 0 ? "+" : ""}{moneyText(entry.money, unit)}</span> : null}
        {entry.feels ? <span><span data-no-translate>{entry.who}</span>{": "}<span>{entry.feels > 0 ? "closer to you" : "colder to you"}</span></span> : null}
        </div>
    )}
    {entry.text && <p data-no-translate>{entry.text}</p>}
    </div>
    </article>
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

const LifePanel = ({ isOpen, onClose }) => {
    const person = useRuntimeState("world", selectPerson);
    const date = useRuntimeState("game", selectDate);
    const turnRunning = useTurnRunning(isOpen);
    const isMobile = useIsMobile();
    const [draft, setDraft] = useState("");
    const [error, setError] = useState("");
    const [progress, setProgress] = useState("");
    const input = useRef(null);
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
    const begin = (words) => { setDraft(words); input.current?.focus(); };
    // (A plan still in the box counts, as anyone would expect.)
    const pass = async (days) => {
        if (draft.trim() && person.plans.length < PLANS_MOST) await add();
        window.dispatchEvent(new CustomEvent(LET_TIME_PASS, { detail: { days } }));
    };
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
        <main>
        {!lived && <Beginning person={person} />}
        {person.ready && (
            <section className="oh-life-plans">
            {person.asks.map((ask) => (
                <div key={`${ask.who}-${ask.date}`} className="oh-life-ask">
                <p><b data-no-translate>{ask.who}</b><span data-no-translate>{ask.text}</span></p>
                <button type="button" className="oh-life-button" disabled={turnRunning || full} onClick={() => begin(`Answer ${ask.who}: `)}>Answer</button>
                </div>
            ))}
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
                : PASS.map(({ days, label }) => <button key={days} type="button" className="oh-life-button is-main" onClick={() => pass(days)}>{label}</button>)}
            </div>
            {error && <div role="alert" className="oh-life-error">{error}</div>}
            </section>
        )}
        {person.ready && (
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
            <section>
            <h3>People you know</h3>
            <ul className="oh-life-people">{person.people.map((one) => <Known key={one.name} one={one} onSpeak={(name) => begin(`Talk to ${name} about `)} />)}</ul>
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
export const LifeButton = ({ isOpen, onToggle }) => {
    const asks = useRuntimeState("world", (world) => world?.person?.asks?.length ?? 0) ?? 0;
    return (
        <>
        <LifePanel isOpen={isOpen} onClose={onToggle} />
        <button type="button" title="Your life" aria-label="Your life" aria-expanded={isOpen} className={`oh-life-launch${isOpen ? " is-open" : ""}`} onClick={onToggle}>
        <LifeIcon />
        {asks > 0 && !isOpen && <span data-no-translate aria-hidden="true">{asks}</span>}
        </button>
        </>
    );
};
