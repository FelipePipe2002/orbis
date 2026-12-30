/*! Open Historia — what a person sets out to do © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The Actions panel of a person, in the parts of the country's (actions.jsx,
// orderResults.jsx): their plans where a government has its orders, what came
// of them, and in place of Projects what is agreed and under way. Theirs alone:
// saying who they are and the ballot. Time passes from the Timeline (time.jsx).
import { Button, Figure, Icon, Label, Meta, Panel, Tag, Write } from "./orbis/parts.jsx";
import { dismissOnEscape, usePanelKeys } from "./orbis/panelKeys.js";
import { GuidePreview } from "./GuideButton.jsx";
import { useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { isComposerSendKey, isComposing } from "../../runtime/composerKeys.js";
import { partiesOf } from "../../runtime/homePolitics.js";
import { useTouchPrimary } from "../../runtime/mobileUi.js";
import { isLost, todoAt } from "../../runtime/lifeWorld.js";
import { useFollowersEnabled } from "../../runtime/gameFeatures.js";
import { GOAL_MOST, PLANS_MOST, ROUTINE_MOST, ballotOf, canChooseApproach, hasLived, isFirstTurn, moneyText, pageTold, sceneClosed, splitWords, withRoutine } from "../../runtime/person.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { getLibraryState } from "../../runtime/library.js";
import { suggestDeeds, suggestStakes } from "../AI/gameplayLazy.js";
import { OrderComposer, OrderRow, OrdersTabIcon, PanelButton, PanelEmpty, PanelHeading, PanelTabs, ResultsTabIcon, SuggestionCard, ensureActionsStyles, useActionsPanel } from "./actions.jsx";
import { Launcher, LET_TIME_PASS, WENT_TOLD, Words, changePerson, openLife, selectCountry, selectDate, selectWorld, useLife, useLifeOpened } from "./life.jsx";
import { RESULT_COLORS, ResultRow, resultsHeading, resultsStyle } from "./orderResults.jsx";
import { ComingList, useLifeCalendar } from "./lifeComing.jsx";
import { PART_TOLD, partTold } from "./lifeTime.jsx";
import { useDraftChoice } from "./LifeDraftChoice.jsx";
import { ideaContext, underWay } from "./lifeChoices.js";
import { keepPlanDraft, setPlanDraft, usePlanDraft } from "./planDraft.js";
import { chooseApproach, editQueued } from "./queuedEdit.js";
import { LifeProgress } from "./lifeProgress.jsx";
import { LifeRewrite, useFirstWriting } from "./lifeRewrite.jsx";
import { assertNoTurnRunning, isSimulationBusy } from "../AI/simulationStatus.js";

const linkStyle = { background: "none", border: "none", color: "var(--orb-brass-lit)", cursor: "pointer", fontFamily: "inherit", fontSize: "var(--orb-small)", fontWeight: 650, padding: "0.1rem 0" };
// (A word to the storyteller is no part of what they set out to do.)
const asSetOut = (plan) => splitWords(plan).filter(({ kind }) => kind !== "note").map(({ text }) => text).join(" ");
const WENT_COLOR = Object.freeze({ done: RESULT_COLORS.better, part: RESULT_COLORS.part, going: RESULT_COLORS.begun, refused: RESULT_COLORS.worse, impossible: RESULT_COLORS.worse });

const CalendarDay = ({ day, pattern }) => {
    const calendar = useLifeCalendar();
    return <span data-no-translate>{calendar.date(day, pattern)}</span>;
};

// Their vote in an election that is near. One among millions: it is told, and does not decide.
const Ballot = ({ parties, day, vote, disabled, onChange }) => (
    <fieldset className="oh-life-ballot" disabled={disabled} data-life-ballot={day}>
    <legend><span>Election on</span>{" "}<CalendarDay day={day} /></legend>
    <label htmlFor="oh-life-vote">Whom do you vote for?</label>
    <select data-guide-control="life-vote" id="oh-life-vote" value={vote?.date === day ? vote.party : ""} onChange={(event) => onChange({ date: day, party: event.target.value })}>
    <option value="">Nobody: I stay at home</option>
    {parties.map((party) => <option key={party.id} value={party.name} data-no-translate>{party.leader ? `${party.name} (${party.leader})` : party.name}</option>)}
    </select>
    </fieldset>
);

// Before the first day has passed. What the player wrote themselves they have settled, and are not asked again ("if that is info we
// already filled then remove it", a player, 2026-12-24): the scene it begins with is shown instead. Whom the AI has made up out of
// nothing is laid before them.
const Beginning = ({ person }) => {
    const writing = useFirstWriting(person);
    const opening = person.diary.at(-1)?.kind === "opening" && !sceneClosed(person.diary.at(-1)) ? person.diary.at(-1) : null;
    if (!person.ready || writing.working) {
        return (
            <section className="oh-life-begin" aria-busy={writing.working}>
            <h3>Filling in your life</h3>
            {writing.error && !writing.working ? <LifeRewrite about={person.about} writing={writing} label="Try again" /> : <LifeProgress />}
            </section>
        );
    }
    return (
        <section className="oh-life-begin is-big">
        <h3>Your life begins</h3>
        {opening ? (
            <>
            <h4 data-no-translate>{opening.title}</h4>
            <p data-no-translate className="oh-life-glimpse">{opening.lines?.[0]?.says}</p>
            <button data-guide-control="life-open-scene" type="button" className="oh-tap-row oh-life-main" onClick={() => openLife("history")}>Step into your first scene</button>
            <p>Or write below what you set out to do, and let time pass.</p>
            </>
        ) : <p>{person.castId ? "It is all there: your home, the people you know, what you can do. Write what you set out to do, and let the first day pass." : "Write what you set out to do, and let the first day pass."}</p>}
        {person.castId && <PanelButton data-guide-control="life-identity" onClick={() => openLife("me")}>Who you are</PanelButton>}
        {!person.castId && !person.about && (
            <details>
            <summary data-guide-control="life-show-identity">Who the AI made you</summary>
            <p data-no-translate>{[person.name, person.age, person.work, person.town].filter(Boolean).join(" · ")}</p>
            <p data-no-translate>{person.trouble}</p>
            <LifeRewrite about="" writing={writing} />
            </details>
        )}
        </section>
    );
};

// These two preferences share one editor. A player can leave a plan in
// the composer and change either one without adding it to that plan.
function PersonalDirection({ field, person, disabled, editing, onEdit, onSave }) {
    const hint = useId();
    const routine = field === "routine";
    const label = routine ? "My routine" : "Medium-term goal";
    const limit = routine ? ROUTINE_MOST : GOAL_MOST;
    const value = person[field] || "";
    const paused = routine && person.routinePaused;
    const editingHere = editing?.field === field;
    const text = editingHere ? editing.text : "";
    const canSave = !disabled && text.trim() && text.trim() !== value;
    const save = () => onSave(field, text.trim(), paused);
    const choice = useRef(null);
    const wasEditing = useRef(false);
    useEffect(() => {
        if (!editingHere && wasEditing.current) choice.current?.focus();
        wasEditing.current = editingHere;
    }, [editingHere]);
    return (
        <section className="personal-direction" data-life-direction={field}
            onKeyDown={editingHere ? event => dismissOnEscape(event, () => onEdit(null)) : undefined}>
            <div className="direction-head">
                <Label><Icon name={routine ? "refresh" : "flag"} />{label}</Label>
                {paused && <Tag tone="watch">Paused</Tag>}
                {editingHere && <Meta><Figure>{text.length}/{limit}</Figure></Meta>}
                {routine && value && !editingHere && (
                    <Button quiet disabled={disabled || !!editing} onClick={() => onSave(field, value, !paused)}
                        aria-label={paused ? "Resume routine" : "Pause routine"}>{paused ? "Resume" : "Pause"}</Button>
                )}
            </div>
            {editingHere ? <>
                <Write aria-label={label} aria-describedby={hint} rows={routine ? 5 : 2} maxLength={limit}
                    autoFocus value={text} disabled={disabled} dir="auto"
                    placeholder={routine ? "On school days I go to class. After school I run or meet my friends." : "What would you like to work toward?"}
                    onChange={event => onEdit({ field, text: event.target.value })}
                    onKeyDown={event => {
                        if (isComposing(event)) return;
                        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); if (canSave) save(); }
                    }} />
                <p id={hint} className="life-guidance">{routine
                    ? "Describe what you usually do and when. Your diary can show these moments when there’s time. Your plans come first."
                    : "Your character occasionally takes small steps toward this goal in their free time. Success is uncertain. Big decisions stay yours."}</p>
                <div className="goal-tools">
                    {value && <Button quiet disabled={disabled} onClick={() => onSave(field, "")}>{routine ? "Clear routine" : "Clear goal"}</Button>}
                    <Button disabled={disabled} onClick={() => onEdit(null)}>Cancel</Button>
                    <Button disabled={!canSave} onClick={save}>{routine ? "Save routine" : "Save goal"}</Button>
                </div>
            </> : (
                <Button ref={choice} className="goal-choice" disabled={disabled || !!editing} onClick={() => onEdit({ field, text: value })}
                    data-guide-control={routine ? "life-routine" : "life-personal-goal"}
                    aria-label={routine && value ? "Edit routine" : undefined} aria-describedby={routine && value ? hint : undefined}>
                    {value ? <span id={hint} data-no-translate dir="auto">{value}</span> : <span>{routine ? "Describe your routine (optional)" : "Set a goal (optional)"}</span>}
                    <Icon name="edit" />
                </Button>
            )}
        </section>
    );
}

// No request on open. A reading belongs only to the life and moment that
// asked for it. Keep it across tab changes, including while a plan is edited.
function usePlanIdeas(person, life, date, turnRunning) {
    const game = getLibraryState()?.activeGameId;
    const [topics, setTopics] = useState([]);
    const [thinking, setThinking] = useState(false);
    const [failure, setFailure] = useState("");
    const request = useRef(null);
    const context = useMemo(() => ideaContext(person), [person]);
    const stop = () => {
        request.current?.abort();
        request.current = null;
        setThinking(false);
    };
    useEffect(() => {
        setTopics([]);
        setFailure("");
        setThinking(false);
        return () => {
            request.current?.abort();
            request.current = null;
        };
    }, [game, date, turnRunning, context]);
    const known = useMemo(() => {
        if (!person?.ready || (isFirstTurn(person) && person.opening)) return [];
        const done = new Set([...person.plans.map(plan => plan.text), ...person.diary.map(entry => entry.plan)]);
        return todoAt(life, person, date).filter(idea => !done.has(idea)).slice(0, 3);
    }, [person, life, date]);
    const ask = async () => {
        if (!person?.ready || request.current || turnRunning || isSimulationBusy()) return;
        const controller = new AbortController();
        request.current = controller;
        setFailure("");
        setThinking(true);
        try {
            const ideas = [...known, ...topics.flatMap(topic => topic.actions.map(action => action.text))];
            const result = await suggestDeeds({ analysis: true, ideas, signal: controller.signal });
            if (controller.signal.aborted || game !== getLibraryState()?.activeGameId) return;
            if (result?.length) setTopics(result);
            else setFailure("The AI had nothing to suggest.");
        } catch (error) {
            if (!controller.signal.aborted) setFailure(error?.message || "The AI had nothing to suggest.");
        } finally {
            if (request.current === controller) { request.current = null; setThinking(false); }
        }
    };
    return { ask, stop, topics, thinking, failure, known };
}

function Ideas({ analysis, person, disabled, onPick, onAsk }) {
    const { topics, known, thinking, failure, stop } = analysis;
    const queued = new Set(person.plans.map(plan => plan.text));
    return (
        <section className="plan-ideas" data-life-ideas={topics.length + known.length}>
            <div className="idea-toolbar">
                <Label>Ideas for your next move</Label>
                {thinking ? <Button onClick={stop}><Icon name="close" />Stop</Button>
                    : <Button data-guide-control="life-plan-ideas" onClick={onAsk} disabled={disabled}>
                        <Icon name="refresh" />{topics.length ? "Refresh" : "Ask the AI for ideas"}
                    </Button>}
            </div>
            {thinking && <div className="idea-thinking" role="status"><Icon name="time" />Reviewing your situation…</div>}
            {failure && <p role="alert" className="oh-life-error">{failure}</p>}
            {topics.length ? <>
                <p className="life-guidance">Open a topic and choose a response to edit it in your plan box.</p>
                {topics.map(topic => <SuggestionCard key={topic.id} topic={topic} person disabled={disabled}
                    onPick={action => onPick(action.text)} queuedIds={queued} />)}
            </> : !thinking && <p className="life-guidance">Ask for options based on your goal, recent events and commitments.</p>}
            {known.length > 0 && <>
                <Label>From this scenario</Label>
                {known.map(idea => <button data-guide-control="life-choose-plan" key={idea} type="button" className="oh-tap-row oh-life-line" data-no-translate disabled={disabled} onClick={() => onPick(idea)}>{idea}</button>)}
            </>}
        </section>
    );
}

const approaches = [
    ["careful", "Careful", "A safer attempt with a smaller reward."],
    ["normal", "Normal", "Take the usual risk for the usual reward."],
    ["bold", "Bold", "Risk a bigger setback for a bigger reward."],
];

// Hints are optional and transient. A late answer cannot change a saved
// plan, attach to a revision, or hold up a turn. Reading a queue is free.
function usePlanHints(turnRunning, date) {
    const [hints, setHints] = useState({});
    const pending = useRef(new Map());
    const game = getLibraryState()?.activeGameId;
    useEffect(() => {
        const requests = pending.current;
        setHints({});
        return () => {
            for (const controller of requests.values()) controller.abort();
            requests.clear();
        };
    }, [turnRunning, date, game]);
    const forget = id => {
        pending.current.get(id)?.abort();
        setHints(all => {
            if (!all[id]) return all;
            const next = { ...all };
            delete next[id];
            return next;
        });
    };
    const ask = async plan => {
        if (!plan || turnRunning || getLibraryState()?.activeGameId !== game) return;
        const { id } = plan;
        const text = plan.text.replace(/\s+/g, " ").trim().slice(0, 300);
        forget(id);
        if (!canChooseApproach(text)) return;
        const controller = new AbortController();
        pending.current.set(id, controller);
        try {
            const hint = await suggestStakes(text, controller.signal);
            if (hint && !controller.signal.aborted) setHints(all => ({ ...all, [id]: { text, hint } }));
        } catch (error) {
            if (!controller.signal.aborted) console.warn("[life] Could not preview this plan.", error);
        } finally {
            if (pending.current.get(id) === controller) pending.current.delete(id);
        }
    };
    return { ask, forget, hints };
}

const PlanApproach = ({ plan, disabled, onSave, hint }) => {
    const current = plan.approach || "normal";
    return (
        <div className="oh-plan-approach" role="group" aria-label="Plan approach">
            <div>{approaches.map(([choice, label, explanation]) => (
                <button key={choice} type="button" className="oh-tap-row" title={explanation}
                    aria-pressed={choice === current} disabled={disabled} data-guide-control="life-plan-approach"
                    onClick={() => choice !== current && onSave(now => ({ ...now, plans: chooseApproach(now.plans, plan, choice) }))}>{label}</button>
            ))}</div>
            <span>{approaches.find(([key]) => key === current)?.[2]}</span>
            {hint?.text === plan.text && <p data-no-translate>{hint.hint}</p>}
        </div>
    );
};

const Plans = ({ person, turnRunning, ballot, parties, onSave, previews }) => (
    <>
        {ballot && parties.length > 1 && <Ballot parties={parties} day={ballot} vote={person.vote} disabled={turnRunning} onChange={(vote) => onSave((now) => ({ ...now, vote }))} />}
        <div>
        <PanelHeading>What you set out to do</PanelHeading>
        {person.plans.some(plan => canChooseApproach(plan.text)) && (
            <p className="oh-plan-scope">Choose how much to risk on this plan. Everyday actions and practice stay the same.</p>
        )}
        <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
        {person.plans.length === 0 && <PanelEmpty>Write a plan or choose a response in Ideas. You can also let time pass without a plan.</PanelEmpty>}
        {person.plans.map(plan => <div key={plan.id} className="oh-plan-entry">
        <OrderRow person entry={plan} locked={turnRunning}
            footer={canChooseApproach(plan.text) && <PlanApproach plan={plan} disabled={turnRunning} onSave={onSave} hint={previews.hints[plan.id]} />}
            onEdit={async (original, text) => {
                const saved = await changePerson(now => ({ ...now, plans: editQueued(now.plans, original, text, { person: true }) }));
                if (saved !== null) void previews.ask({ id: original.id, text });
                return saved;
            }}
            deleteTitle="Remove this plan" deleteLabel="Remove this plan"
            onDelete={() => {
                previews.forget(plan.id);
                onSave(now => ({ ...now, plans: (now.plans ?? []).filter(one => one.id !== plan.id) }));
            }}>
            <Words text={plan.text} />
        </OrderRow>
        </div>)}
        </div>
        </div>
        {!hasLived(person) && <Beginning person={person} />}
        <details className="life-guidance">
            <summary data-guide-control="life-plan-help">How to write a plan</summary>
            <p>Describe what you try to do. Choose Add plan to queue it, then Let time pass to choose how long. A draft still in the box counts too.</p>
            <p>{"Put directions for the storyteller in braces. For example, write {stop when I arrive} to play the next scene yourself."}</p>
        </details>
    </>
);

// The way on, under the box the plans are written in: time passes from the Timeline (time.jsx).
const TimeOn = ({ person, date, turnRunning, saving }) => (
    <div className="oh-life-on">
    <p><CalendarDay day={date} pattern="D MMMM YYYY" />{", "}<span>{partTold(person)}</span></p>
    <button data-guide-control="life-plan-time" type="button" className="oh-tap-row oh-life-main" data-life-time-on disabled={turnRunning || saving} onClick={() => window.dispatchEvent(new CustomEvent(LET_TIME_PASS))}>{turnRunning ? "Time is passing…" : <><span>Let time pass</span>{" "}<span aria-hidden="true">»</span></>}</button>
    </div>
);

// What a page changed for them, as an order's result says what it changed for the country.
const Changes = ({ entry, unit }) => {
    const followersEnabled = useFollowersEnabled();
    const parts = [
        entry.money ? { key: "money", numbers: `${entry.money > 0 ? "+" : ""}${moneyText(entry.money, unit)}`, way: Math.sign(entry.money) } : null,
        entry.skill ? { key: "skill", name: entry.skill, numbers: `+${entry.grew}`, way: 1 } : null,
        followersEnabled && entry.followers ? { key: "followers", label: "Followers", numbers: `${entry.followers > 0 ? "+" : "−"}${Math.abs(entry.followers).toLocaleString("en-US")}`, way: Math.sign(entry.followers) } : null,
        entry.who && entry.feels ? { key: "feels", name: entry.who, word: entry.feels > 0 ? "closer to you" : "colder to you", way: Math.sign(entry.feels) } : null,
    ].filter(Boolean);
    if (!parts.length) return null;
    return (
        <span role="list" style={{ display: "flex", flexWrap: "wrap", gap: "0.15rem 0.8rem", marginTop: "0.35rem" }}>
        {parts.map(({ key, label, name, numbers, word, way }) => (
            <span role="listitem" key={key} style={{ color: RESULT_COLORS.plain, fontSize: "var(--orb-small)", lineHeight: 1.5 }}>
            {label && <><span>{label}</span>{" "}</>}{name && <><span data-no-translate style={{ color: "var(--orb-text)" }}>{name}</span>{" "}</>}
            {numbers && <span data-no-translate style={{ color: way > 0 ? RESULT_COLORS.better : RESULT_COLORS.worse, fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{numbers}</span>}
            {word && <span style={{ color: way > 0 ? RESULT_COLORS.better : RESULT_COLORS.worse, fontWeight: 700 }}>{word}</span>}
            </span>
        ))}
        </span>
    );
};

const Results = ({ person, onPlan }) => {
    const [reading, setReading] = useState(null);
    const calendar = useLifeCalendar();
    const pages = [...person.diary].reverse().filter((entry) => entry.kind === "plan");
    const months = [];
    for (const entry of pages) {
        const month = calendar.date(entry.date, "MMMM YYYY");
        if (months.at(-1)?.month !== month) months.push({ month, pages: [] });
        months.at(-1).pages.push(entry);
    }
    return (
        <div style={resultsStyle}>
        {!pages.length && <div className="life-guidance">
            <p>After time passes, open a plan here to read what happened.</p>
            <PanelButton data-guide-control="life-plan-link" onClick={onPlan}>{person.plans.length ? "Review plans" : "Write a plan"}</PanelButton>
        </div>}
        {months.map(({ month, pages: own }) => (
            <section key={month}>
            <h3 data-no-translate style={resultsHeading}>{month}</h3>
            <ul style={{ margin: 0, padding: 0 }}>
            {own.map((entry) => <ResultRow key={entry.id} open={reading === entry.id} onToggle={() => setReading(reading === entry.id ? null : entry.id)} title={asSetOut(entry.plan) || entry.title} outcome={entry.went ? { label: WENT_TOLD[entry.went], color: WENT_COLOR[entry.went] } : null} line={entry.title} changes={<Changes entry={entry} unit={person.money.unit} />} story={entry.lines?.length ? pageTold({ ...entry, title: "" }, 3000).replace(/^\.\s*/, "") : entry.text} />)}
            </ul>
            </section>
        ))}
        </div>
    );
};

const Going = ({ person, date, world, tasks, disabled, onSave }) => {
    const { open, weekly, agreed, count } = tasks;
    const dated = open.filter(one => one.day || one.pastDue);
    const requests = open.filter(one => !one.day && !one.pastDue);
    const calendar = useLifeCalendar();
    const contacts = new Set([...person.people, ...(person.archive ?? [])].map(one => one.name));
    const change = (one, next) => onSave((now) => ({ ...now, agreed: (now.agreed ?? []).flatMap((entry) => (entry.id !== one.id ? [entry] : next ? [next] : [])) }));
    const item = { borderTop: "1px solid var(--orb-line-soft)", listStyle: "none", padding: "0.65rem 0" };
    const words = { color: "var(--orb-text)", fontSize: "var(--orb-small)", fontWeight: 700, lineHeight: 1.4 };
    return (
        <div style={resultsStyle}>
        {dated.length > 0 && (
            <section>
                <Label>Due dates</Label>
                <ComingList items={dated} disabled={disabled} />
            </section>
        )}
        {!count && <div className="life-guidance">
            <p>Plans in progress and promises appear here. To arrange a weekly meeting, agree on a name, a day and a place in a conversation.</p>
            <PanelButton data-guide-control={contacts.size ? "life-open-talk" : "life-plan-link"} onClick={() => openLife(contacts.size ? "chat" : "actions")}>{contacts.size ? "Open conversations" : "Write a plan"}</PanelButton>
        </div>}
        {weekly.length > 0 && (
            <section>
                <Label>Weekly meetings</Label>
                <p className="life-guidance">To move or end a meeting, talk to the person you arranged it with.</p>
                <ul style={{ margin: 0, padding: 0 }}>
                    {weekly.map(hour => (
                        <li key={hour.id} data-life-meeting={hour.id} className="life-meeting" style={item}>
                            <div>
                                <strong data-no-translate style={words}>{hour.meeting}</strong>
                                <p style={{ ...words, color: RESULT_COLORS.part }}>
                                    <span data-no-translate>{calendar.weekday(hour.days[0])}</span>{" "}<span>{PART_TOLD[hour.part]}</span>
                                </p>
                                <p data-no-translate className="life-guidance">{[hour.with, hour.others, hour.where].filter(Boolean).join(" · ")}</p>
                                {hour.what !== hour.meeting && <p className="life-guidance" data-no-translate>{hour.what}</p>}
                            </div>
                            {contacts.has(hour.with) && !isLost(world?.life, person, { name: hour.with }, date, world?.storyNow) &&
                                <PanelButton data-guide-control="life-discuss-meeting" onClick={() => openLife("chat", { who: hour.with })}>Discuss meeting</PanelButton>}
                        </li>
                    ))}
                </ul>
            </section>
        )}
        {agreed.length > 0 && (
            <section>
            <Label>Agreed</Label>
            <ul style={{ margin: 0, padding: 0 }}>
            {agreed.map((one) => (
                <li key={one.id} data-life-agreed={one.day || "open"} style={item}>
                <div data-no-translate style={{ ...words, ...(one.broken ? { opacity: 0.55, textDecoration: "line-through" } : {}) }}>{one.text}</div>
                <div style={{ color: RESULT_COLORS.part, fontSize: "var(--orb-small)", fontWeight: 700, marginTop: "0.2rem" }}>
                    {one.day && <><span data-no-translate>{calendar.date(one.day)}</span>
                        {one.part && <> <span>{PART_TOLD[one.part]}</span></>}{" · "}</>}
                    <span data-no-translate>{[one.time, one.where, one.who, one.others].filter(Boolean).join(" · ")}</span>
                </div>
                {one.day && !one.broken && <span className="life-attend">You will be there</span>}
                {one.day
                    ? <button data-guide-control={one.broken ? "life-restore-promise" : "life-break-promise"} type="button" className="oh-tap-row" style={linkStyle} disabled={disabled} onClick={() => change(one, { ...one, broken: !one.broken })}>{one.broken ? "Keep it after all" : "Do not keep it"}</button>
                    : <button data-guide-control="life-drop-agreement" type="button" className="oh-tap-row" style={linkStyle} disabled={disabled} onClick={() => change(one, null)}>Let it drop</button>}
                </li>
            ))}
            </ul>
            </section>
        )}
        {requests.length > 0 && (
            <section>
                <Label>Open requests</Label>
                <ComingList items={requests} disabled={disabled} />
            </section>
        )}
        {person.pursuits.length > 0 && (
            <section>
            <Label>Under way</Label>
            <ul style={{ margin: 0, padding: 0 }}>
            {person.pursuits.map((one) => (
                <li key={one.id} data-life-pursuit={one.id} style={item}>
                <div data-no-translate style={words}>{one.text}</div>
                {one.so && <div data-no-translate style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", lineHeight: 1.45, marginTop: "0.15rem" }}>{one.so}</div>}
                <button data-guide-control="life-abandon" type="button" className="oh-tap-row" style={linkStyle} disabled={disabled} onClick={() => onSave((now) => ({ ...now, pursuits: (now.pursuits ?? []).filter((entry) => entry.id !== one.id) }))}>Give it up</button>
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
    const [selectedTab, setTab] = useState("actions");
    const tab = useContext(GuidePreview) === "actions" ? "actions" : selectedTab;
    const draft = usePlanDraft();
    useEffect(() => () => setPlanDraft(""), []);
    const [error, setError] = useState("");
    const { panelRef, panelStyle, grips } = useActionsPanel({ isOpen, isTouch });
    const panelKey = usePanelKeys(panelRef, isOpen && !!person, onToggle);
    const input = useRef(null);
    useEffect(() => { ensureActionsStyles(); }, []);
    const { write, offer, prompt } = useDraftChoice(draft, setPlanDraft, input);
    useLifeOpened("actions", (detail) => {
        setTab(["going", "results", "ideas"].includes(detail.tab) ? detail.tab : "actions");
        if (detail.draft) offer(detail.draft);
    });
    const ballot = ballotOf(world, country, date);
    const parties = useMemo(() => (ballot ? partiesOf(world, country) : []), [ballot, world, country]);
    const full = (person?.plans.length ?? 0) >= PLANS_MOST;
    const attempt = async (work) => {
        setError("");
        try { await work(); } catch (failure) {
            console.warn("[life] the plan could not be saved.", failure);
            setError("That could not be saved. Try again.");
        }
    };
    const save = (change) => attempt(() => changePerson(change));
    const previews = usePlanHints(turnRunning, date);
    const add = async () => {
        if (!draft.trim() || turnRunning || full) return;
        await attempt(async () => { void previews.ask(await keepPlanDraft()); });
    };
    const analysis = usePlanIdeas(person, world?.life, date, turnRunning);
    const game = getLibraryState()?.activeGameId;
    const [direction, setDirection] = useState(null);
    const editing = direction?.game === game ? direction : null;
    const [saving, setSaving] = useState(false);
    const edit = next => {
        setError("");
        setDirection(next && { ...next, game });
    };
    const saveDirection = async (field, text, paused = false) => {
        if (saving || turnRunning) return;
        setError("");
        setSaving(true);
        try {
            const result = await changePerson(now => {
                assertNoTurnRunning();
                if (getLibraryState()?.activeGameId !== game) throw new Error("No current character");
                if (field === "routine") return withRoutine(now, text, paused);
                const next = { ...now, goal: text };
                if (!text) delete next.goal;
                return next;
            });
            if (result === null) throw new Error("No current character");
            setDirection(null);
        } catch {
            setError(field === "routine" ? "The routine could not be saved. Try again." : "The goal could not be saved. Try again.");
        } finally {
            setSaving(false);
        }
    };
    const tasks = useMemo(() => person ? underWay(person, date) : null, [person, date]);
    const showIdeas = () => {
        setTab("ideas");
        if (!analysis.topics.length && !analysis.thinking) void analysis.ask();
    };
    const writing = tab === "actions" && editing !== null;
    const blocked = full || turnRunning || saving || writing;
    return (
        <>
        {person && (
            <Panel as="section" engraved className="orders-panel personal-actions" aria-label="Actions" aria-hidden={!isOpen} inert={isOpen ? undefined : true} ref={panelRef} style={panelStyle} onKeyDown={panelKey}>
            {grips}
            <PanelTabs person tabs={[
                ["actions", "Plans", <OrdersTabIcon key="a" />, person.plans.length],
                ["ideas", "Ideas", <Icon name="book" key="i" />, analysis.topics.length],
                ["going", "Schedule", <Icon name="time" key="g" />, tasks.count],
                ["results", "Results", <ResultsTabIcon key="r" />, 0],
            ]} tab={tab} onTab={setTab} onClose={onToggle} closeLabel="Close panel" />
            {error && <div role="alert" className="oh-life-error">{error}</div>}
            {tab === "results" ? <Results person={person} onPlan={() => setTab("actions")} /> : tab === "going" ? <Going person={person} date={date} world={world} tasks={tasks} disabled={turnRunning} onSave={save} /> : (
                <>
                <div className="plan-scroll" key={tab}>
                    {tab === "actions" && person.ready && ["goal", "routine"].map(field =>
                        <PersonalDirection key={field} field={field} person={person} disabled={saving || turnRunning} editing={editing} onEdit={edit} onSave={saveDirection} />)}
                    {!person.ready ? <Beginning person={person} /> : tab === "ideas" ? (
                        <Ideas analysis={analysis} person={person} disabled={blocked} onPick={offer} onAsk={analysis.ask} />
                    ) : (
                        <>
                            {!full && <Button className="plan-brainstorm" data-guide-control="life-plan-ideas" disabled={blocked} onClick={showIdeas}>
                                <Icon name="book" />{analysis.thinking ? "Reviewing your situation…" : analysis.topics.length ? "Review ideas" : "Brainstorm actions"}<Icon name="next" />
                            </Button>}
                            <Plans person={person} previews={previews} turnRunning={turnRunning} ballot={ballot} parties={parties} onSave={save} />
                        </>
                    )}
                </div>
                {person.ready && !writing && !turnRunning && !full && prompt}
                {person.ready && !writing && <OrderComposer person boxRef={input} value={draft} onChange={write} maxLength={300} isTouch={isTouch} disabled={turnRunning || full} submitLabel="Add plan" onSubmit={add}
                    placeholder={full ? "Four plans are enough for now. Let some time pass." : world?.life?.ideas || "Write a plan"}
                    onKeyDown={(event) => { if (isComposerSendKey(event, { touch: isTouch })) { event.preventDefault(); void add(); } }} />}
                {tab === "actions" && person.ready && <TimeOn person={person} date={date} turnRunning={turnRunning} saving={saving || writing} />}
                </>
            )}
            </Panel>
        )}
        <Launcher isOpen={isOpen} title="Actions" icon={icon} count={person?.plans.length ?? 0} onToggle={onToggle} />
        </>
    );
};
