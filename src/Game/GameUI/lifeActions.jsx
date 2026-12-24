/*! Open Historia — what a person sets out to do © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The Actions panel of a person, in the parts of the country's (actions.jsx,
// orderResults.jsx): their plans where a government has its orders, what came
// of them, and in place of Projects what is agreed and under way. Theirs alone:
// saying who they are, the ballot, and letting days pass from here.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { isComposerSendKey } from "../../runtime/composerKeys.js";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { partiesOf } from "../../runtime/homePolitics.js";
import { useTouchPrimary } from "../../runtime/mobileUi.js";
import { ABOUT_MOST, PLANS_MOST, ballotOf, hasLived, moneyText, pageTold, splitWords } from "../../runtime/person.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { bringPersonToLife } from "../AI/gameplayLazy.js";
import { OrderComposer, OrderRow, OrdersTabIcon, PanelButton, PanelEmpty, PanelHeading, PanelTabs, ResultsTabIcon, actionsPanelStyle, ensureActionsStyles } from "./actions.jsx";
import { Launcher, LET_TIME_PASS, WENT_TOLD, Words, changePerson, openLife, selectCountry, selectDate, selectWorld, useLife, useLifeOpened } from "./life.jsx";
import { RESULT_COLORS, ResultRow, resultsHeading, resultsStyle } from "./orderResults.jsx";
import { LifeProgress } from "./lifeProgress.jsx";
import { ProjectsTabIcon } from "./projects.jsx";

const PASS = Object.freeze([{ days: 1, label: "One day" }, { days: 3, label: "Three days" }, { days: 7, label: "A week" }, { days: 30, label: "A month" }]);
const linkStyle = { background: "none", border: "none", color: "var(--oh-ui-accent, #7dd3fc)", cursor: "pointer", fontFamily: "inherit", fontSize: "0.72rem", fontWeight: 650, padding: "0.1rem 0" };
const planId = () => `plan-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
// (A word to the storyteller is no part of what they set out to do.)
const asSetOut = (plan) => splitWords(plan).filter(({ kind }) => kind !== "note").map(({ text }) => text).join(" ");
const WENT_COLOR = Object.freeze({ done: RESULT_COLORS.better, part: RESULT_COLORS.part, going: RESULT_COLORS.begun, refused: RESULT_COLORS.worse, impossible: RESULT_COLORS.worse });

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
            const written = await bringPersonToLife({ about: words });
            // (The life begins with it: there it is.)
            if (written?.diary?.at(-1)?.kind === "opening") openLife("history");
        } catch (failure) {
            setError(failure?.message || "The AI could not tell who this is. Try again.");
        } finally { setWorking(false); }
    }, []);
    useEffect(() => {
        if (person.ready || asked.current) return;
        asked.current = true;
        void write(person.about);
    }, [person.ready, person.about, write]);
    return (
        <section className="oh-life-begin" aria-busy={working}>
        <h3>{person.castId ? "Your life begins" : person.ready ? "Is this who you want to be?" : "Filling in your life"}</h3>
        <p>{person.castId ? "It is all there: your home, the people you know, what you can do. Write what you set out to do, and let the first day pass." : person.ready ? "Change the words and have it written again, as often as you like, until your first day has passed." : "The AI writes your work, your home and the people you know from what you told about yourself."}</p>
        {person.castId && <PanelButton onClick={() => openLife("me")}>Who you are</PanelButton>}
        {!person.castId && (person.ready || error) && (
            <>
            <textarea aria-label="Who you are" value={about} maxLength={ABOUT_MOST} rows={3} disabled={working} onChange={(event) => setAbout(event.target.value)} />
            <div style={{ display: "flex", gap: "0.5rem" }}>
            <PanelButton strong disabled={working} onClick={() => write(about)}>{working ? "Writing…" : "Write it again"}</PanelButton>
            {person.ready && !working && <PanelButton onClick={() => openLife("me")}>What you are good at</PanelButton>}
            </div>
            </>
        )}
        {!working && person.diary.at(-1)?.kind === "opening" && <p>Your first scene is written: it waits for you in Events, under "My days".</p>}
        {working && <LifeProgress />}
        {error && <div role="alert" className="oh-life-error">{error}</div>}
        </section>
    );
};

const Plans = ({ person, turnRunning, ballot, parties, onSave, onPass }) => (
    <div style={{ display: "flex", flex: 1, flexDirection: "column", gap: "0.875rem", minHeight: 0, overflowY: "auto", padding: "0.875rem 1.25rem", scrollbarWidth: "none" }}>
    {!hasLived(person) && <Beginning person={person} />}
    {person.ready && (
        <>
        {ballot && parties.length > 1 && <Ballot parties={parties} day={ballot} vote={person.vote} disabled={turnRunning} onChange={(vote) => onSave((now) => ({ ...now, vote }))} />}
        <div>
        <PanelHeading>{turnRunning ? "Time is passing…" : "Let time pass"}</PanelHeading>
        <div role="group" aria-label="Let time pass" style={{ display: "flex", flexShrink: 0, gap: "0.5rem" }}>
        {PASS.map(({ days, label }) => <PanelButton key={days} strong disabled={turnRunning} data-life-pass={days} onClick={() => onPass(days)}>{label}</PanelButton>)}
        </div>
        <button type="button" className="oh-tap-row" style={{ ...linkStyle, marginTop: "0.45rem" }} disabled={turnRunning} onClick={() => window.dispatchEvent(new CustomEvent(LET_TIME_PASS, { detail: { choose: true } }))}>Another length of time…</button>
        </div>
        <div>
        <PanelHeading>What you set out to do</PanelHeading>
        <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
        {person.plans.length === 0 && <PanelEmpty>Nothing planned yet. Write it below.</PanelEmpty>}
        {person.plans.map((plan) => <OrderRow key={plan.id} locked={turnRunning} deleteTitle="Remove this plan" deleteLabel="Remove this plan" onDelete={() => onSave((now) => ({ ...now, plans: (now.plans ?? []).filter((one) => one.id !== plan.id) }))}><Words text={plan.text} /></OrderRow>)}
        </div>
        </div>
        <p style={{ color: "rgba(255,255,255,0.45)", fontSize: "0.72rem", lineHeight: 1.45, margin: 0 }}>A word to the storyteller goes between braces, and comes true: {"{I find one}"}.</p>
        </>
    )}
    </div>
);

// What a page changed for them, as an order's result says what it changed for the country.
const Changes = ({ entry, unit }) => {
    const parts = [
        entry.money ? { key: "money", numbers: `${entry.money > 0 ? "+" : ""}${moneyText(entry.money, unit)}`, way: Math.sign(entry.money) } : null,
        entry.skill ? { key: "skill", name: entry.skill, numbers: `+${entry.grew}`, way: 1 } : null,
        entry.followers ? { key: "followers", label: "Followers", numbers: `${entry.followers > 0 ? "+" : "−"}${Math.abs(entry.followers).toLocaleString("en-US")}`, way: Math.sign(entry.followers) } : null,
        entry.who && entry.feels ? { key: "feels", name: entry.who, word: entry.feels > 0 ? "closer to you" : "colder to you", way: Math.sign(entry.feels) } : null,
    ].filter(Boolean);
    if (!parts.length) return null;
    return (
        <span role="list" style={{ display: "flex", flexWrap: "wrap", gap: "0.15rem 0.8rem", marginTop: "0.35rem" }}>
        {parts.map(({ key, label, name, numbers, word, way }) => (
            <span role="listitem" key={key} style={{ color: RESULT_COLORS.plain, fontSize: "0.72rem", lineHeight: 1.5 }}>
            {label && <><span>{label}</span>{" "}</>}{name && <><span data-no-translate style={{ color: "#fff" }}>{name}</span>{" "}</>}
            {numbers && <span data-no-translate style={{ color: way > 0 ? RESULT_COLORS.better : RESULT_COLORS.worse, fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{numbers}</span>}
            {word && <span style={{ color: way > 0 ? RESULT_COLORS.better : RESULT_COLORS.worse, fontWeight: 700 }}>{word}</span>}
            </span>
        ))}
        </span>
    );
};

const Results = ({ person }) => {
    const pages = [...person.diary].reverse().filter((entry) => entry.kind === "plan");
    const months = [];
    for (const entry of pages) {
        const month = formatGameDateReadable(entry.date, "MMMM YYYY") || entry.date;
        if (months.at(-1)?.month !== month) months.push({ month, pages: [] });
        months.at(-1).pages.push(entry);
    }
    return (
        <div style={resultsStyle}>
        {!pages.length && <p style={{ color: RESULT_COLORS.faint, fontSize: "0.8rem", lineHeight: 1.5, margin: 0 }}>Nothing yet. Set out to do something, let time pass, and what came of it is listed here.</p>}
        {months.map(({ month, pages: own }) => (
            <section key={month}>
            <h3 data-no-translate style={resultsHeading}>{month}</h3>
            <ul style={{ margin: 0, padding: 0 }}>
            {own.map((entry) => <ResultRow key={entry.id} title={asSetOut(entry.plan) || entry.title} outcome={entry.went ? { label: WENT_TOLD[entry.went], color: WENT_COLOR[entry.went] } : null} line={entry.title} changes={<Changes entry={entry} unit={person.money.unit} />} story={entry.lines?.length ? pageTold({ ...entry, title: "" }, 3000).replace(/^\.\s*/, "") : entry.text} />)}
            </ul>
            </section>
        ))}
        </div>
    );
};

const Going = ({ person, disabled, onSave }) => {
    const change = (one, next) => onSave((now) => ({ ...now, agreed: (now.agreed ?? []).flatMap((entry) => (entry.id !== one.id ? [entry] : next ? [next] : [])) }));
    const item = { borderTop: "1px solid rgba(255,255,255,0.08)", listStyle: "none", padding: "0.65rem 0" };
    const words = { color: "#fff", fontSize: "0.8rem", fontWeight: 700, lineHeight: 1.4 };
    return (
        <div style={resultsStyle}>
        {!person.agreed.length && !person.pursuits.length && <p style={{ color: RESULT_COLORS.faint, fontSize: "0.8rem", lineHeight: 1.5, margin: 0 }}>Nothing under way. What you begin and what you agree on with others stands here until it comes about.</p>}
        {person.agreed.length > 0 && (
            <section>
            <h3 style={resultsHeading}>Agreed</h3>
            <ul style={{ margin: 0, padding: 0 }}>
            {person.agreed.map((one) => (
                <li key={one.id} data-life-agreed={one.day || "open"} style={item}>
                <div data-no-translate style={{ ...words, ...(one.broken ? { opacity: 0.55, textDecoration: "line-through" } : {}) }}>{one.text}</div>
                <div data-no-translate style={{ color: RESULT_COLORS.part, fontSize: "0.72rem", fontWeight: 750, marginTop: "0.2rem" }}>{[one.day ? formatGameDateReadable(one.day, "D MMMM") || one.day : "", one.who].filter(Boolean).join(" · ")}</div>
                {one.day
                    ? <button type="button" className="oh-tap-row" style={linkStyle} disabled={disabled} onClick={() => change(one, { ...one, broken: !one.broken })}>{one.broken ? "Keep it after all" : "Do not keep it"}</button>
                    : <button type="button" className="oh-tap-row" style={linkStyle} disabled={disabled} onClick={() => change(one, null)}>Let it drop</button>}
                </li>
            ))}
            </ul>
            </section>
        )}
        {person.pursuits.length > 0 && (
            <section>
            <h3 style={resultsHeading}>Under way</h3>
            <ul style={{ margin: 0, padding: 0 }}>
            {person.pursuits.map((one) => (
                <li key={one.id} data-life-pursuit={one.id} style={item}>
                <div data-no-translate style={words}>{one.text}</div>
                {one.so && <div data-no-translate style={{ color: "rgba(255,255,255,0.8)", fontSize: "0.76rem", lineHeight: 1.45, marginTop: "0.15rem" }}>{one.so}</div>}
                <button type="button" className="oh-tap-row" style={linkStyle} disabled={disabled} onClick={() => onSave((now) => ({ ...now, pursuits: (now.pursuits ?? []).filter((entry) => entry.id !== one.id) }))}>Give it up</button>
                </li>
            ))}
            </ul>
            </section>
        )}
        </div>
    );
};

export const LifeActions = ({ isOpen, onToggle, icon }) => {
    const { person, turnRunning } = useLife(isOpen);
    const world = useRuntimeState("world", selectWorld);
    const country = useRuntimeState("game", selectCountry) ?? "";
    const date = useRuntimeState("game", selectDate);
    const isTouch = useTouchPrimary();
    const [tab, setTab] = useState("actions");
    const [draft, setDraft] = useState("");
    const [error, setError] = useState("");
    const input = useRef(null);
    useEffect(() => { ensureActionsStyles(); }, []);
    useLifeOpened("actions", (detail) => { setTab("actions"); if (detail.draft) { setDraft(detail.draft); window.setTimeout(() => input.current?.focus(), 60); } });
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
    const going = (person?.agreed.length ?? 0) + (person?.pursuits.length ?? 0);
    return (
        <>
        {person && (
            <section aria-label="Actions" aria-hidden={!isOpen} inert={isOpen ? undefined : true} style={actionsPanelStyle({ isOpen })}>
            <PanelTabs tabs={[["actions", "Actions", <OrdersTabIcon key="a" />, person.plans.length], ["results", "Results", <ResultsTabIcon key="r" />, 0], ["going", "Under way", <ProjectsTabIcon key="g" />, going]]} tab={tab} onTab={setTab} onClose={onToggle} closeLabel="Close panel" isTouch={isTouch} />
            {tab === "results" ? <Results person={person} /> : tab === "going" ? <Going person={person} disabled={turnRunning} onSave={save} /> : (
                <>
                <Plans person={person} turnRunning={turnRunning} ballot={ballot} parties={parties} onSave={save} onPass={pass} />
                {error && <div role="alert" style={{ color: "rgba(253,186,116,0.9)", fontSize: "0.72rem", lineHeight: "1.45", padding: "0 1.25rem 0.5rem" }}>{error}</div>}
                {person.ready && <OrderComposer boxRef={input} value={draft} onChange={setDraft} maxLength={300} isTouch={isTouch} disabled={turnRunning || full} submitLabel="Set out to do this" onSubmit={add}
                    placeholder={full ? "Four plans are enough for now. Let some time pass." : world?.life?.ideas || "Ask my boss for a raise, visit my mother on Sunday…"}
                    onKeyDown={(event) => { if (isComposerSendKey(event, { touch: isTouch })) { event.preventDefault(); void add(); } }} />}
                </>
            )}
            </section>
        )}
        <Launcher isOpen={isOpen} title="Actions" icon={icon} count={person?.plans.length ?? 0} onToggle={onToggle} />
        </>
    );
};
