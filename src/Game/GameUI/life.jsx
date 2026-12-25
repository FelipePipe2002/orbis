/*! Open Historia — the life of the person the player is © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// A game lived as one person (runtime/person.js) is played on the screens every
// game has, drawn with their own parts ("reuse the diplomacy chat, and add things
// to it for the player", a player, 2026-12-24):
//   the chat       lifeChat.jsx: the people they know, and talking with them
//   Actions        lifeActions.jsx: what they set out to do, what came of it, what is under way
//   the country    lifeDossier.jsx, "Myself" beside the country: who they are, what they have and can do
//   Events         LifeDays, here: "My days" beside the world's, scenes the player can step into
// What the three share is here too. `openLife` goes from one to another; main.jsx listens.
import { Button, DateMargin, Day, Figure, Icon, Label, Meta, Paper, Prose, Scale, Scroll, Section, Tag, Write } from "./orbis/parts.jsx";
import { DockButton } from "./orbis/Frame.jsx";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { mutateWorldState } from "../../runtime/gameState.js";
import { CALLED_UP, canStepIn, stepsBack, chapterPages, moneyText, normalizePerson, withSceneClosed, openPages, splitWords } from "../../runtime/person.js";
import { FLY_TO } from "../../runtime/flyTo.js";
import { keepReading, markOf, newPages, readingAt } from "../../runtime/lifeReading.js";
import { livesInWorld } from "../../runtime/lifeWorld.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { canGoBackInLastDays, findGifts, locatePerson, stepIn, takeBack, tellNext } from "../AI/gameplayLazy.js";
import { useTurnRunning } from "./useTurnRunning.js";
import { hasSkills } from "../../runtime/skills.js";
import { LEVEL_TOLD } from "./skills.jsx";
import "./life.css";
import "./journal.css";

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
    <div className="journal-notes"><span data-no-translate>{entry.money > 0 ? "+" : ""}{moneyText(entry.money, unit)}</span><span>a month</span></div>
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
    <DockButton icon={icon} title={title} label={icon === "chat" ? "Talk" : title}
        active={isOpen} onClick={onToggle} badge={!isOpen && count > 0 && count} />
);

// ---- Events: their own days ----------------------------------------------------------------

// Pressed twice: what it takes away does not come back.
const Twice = ({ children, sure, disabled, onDo, className }) => {
    const [asked, setAsked] = useState(false);
    return (
        <Button quiet={!asked} risk={asked} className={className} disabled={disabled}
            onBlur={() => setAsked(false)} onClick={() => {
                if (asked) onDo();
                setAsked(!asked);
            }}>
            <Icon name="undo" />{asked ? sure : children}
        </Button>
    );
};

// (`onTakeBack`, with the index of a line of the player's: it and all that came after it never was.)
// (A line or two beside the talk is a stage direction; a paragraph is the page itself, and read as one.)
const PROSE_FROM = 240;
const Scene = ({ lines, disabled = false, onTakeBack = null }) => (
    <div className="journal-scene">
    {lines.map((line, index) => (line.who
        ? (
            <React.Fragment key={index}>
            <p data-no-translate className={line.me ? "is-mine" : ""}><b>{line.who}</b> <Words text={line.says} /></p>
            {line.me && onTakeBack && <Twice className="journal-retract" disabled={disabled} sure="Take back this and all that followed?" onDo={() => onTakeBack(index)}>Take back</Twice>}
            </React.Fragment>
        )
        : <p key={index} data-no-translate className={line.says.length > PROSE_FROM ? "is-told is-prose" : "is-told"}>{line.says}</p>))}
    </div>
);

// Under a page of the last days: what comes right after it, and the way back to it.
const After = ({ entry, disabled, isLast, canGoBack, onPage }) => {
    const [working, setWorking] = useState(false);
    const [saying, setSaying] = useState(false);
    const [wish, setWish] = useState("");
    const [error, setError] = useState("");
    const attempt = async (work) => { setError(""); setWorking(true); try { await work(); } catch (failure) { setError(failure?.message || "That did not work. Try again."); } finally { setWorking(false); } };
    const next = () => attempt(async () => { const { entryId, person } = await tellNext({ entryId: entry.id, wish: saying ? wish : "" }); setSaying(false); setWish(""); onPage(person, entryId); });
    return (
        <div className="journal-actions" data-life-after={entry.id}>
        {saying && !working && <Write as="input" autoFocus disabled={disabled} aria-label="What do you want to see?" placeholder="Somebody has seen it, and tells the others…" maxLength={300} value={wish} onChange={(event) => setWish(event.target.value)} onKeyDown={(event) => { if (!disabled && event.key === "Enter" && !event.nativeEvent.isComposing) { event.preventDefault(); void next(); } }} />}
        <Button disabled={disabled || working} onClick={next}>{working ? "Writing what happens next…" : "See what happens next"}</Button>
        {!saying && !working && <Button quiet disabled={disabled} onClick={() => setSaying(true)}>Say what you want to see</Button>}
        {!working && entry.kind === "next" && <Twice disabled={disabled} sure="Take this event back?" onDo={() => attempt(async () => { await takeBack({ entryId: entry.id }); })}>Take this event back</Twice>}
        {!working && !isLast && canGoBack && <Twice disabled={disabled} sure="What came after this never happened. Go back?" onDo={() => { onPage(null, entry.id); window.dispatchEvent(new CustomEvent(LET_TIME_PASS, { detail: { backTo: entry.id } })); }}>Go back to this moment</Twice>}
        {error && <div role="alert" className="journal-error">{error}</div>}
        </div>
    );
};

// Stepping into a page: what the player says or does there, and what comes of it (AI/personScene.js).
// (`rewinds`: others follow it. With the first thing done there the days end with this page, and those never were.)
const goBackFirst = (entryId) => new Promise((done) => { window.dispatchEvent(new CustomEvent(LET_TIME_PASS, { detail: { backTo: entryId, done } })); });
const StepIn = ({ entry, disabled, again = "", rewinds = false, onBack = null }) => {
    const [open, setOpen] = useState(Boolean(again) || (entry.lines ?? []).some((line) => line.me));
    const [draft, setDraft] = useState(again);
    const [said, setSaid] = useState("");
    const [error, setError] = useState("");
    const box = useRef(null);
    // (What could be done there, to be sent as it is or changed first: AI/personDeeds.js.)
    const could = said ? null : entry.could?.length > 0 && (
        <div className="journal-ideas">
        {entry.could.map((deed) => <Button key={deed} data-no-translate disabled={disabled} onClick={() => { setOpen(true); setDraft(deed); window.setTimeout(() => box.current?.focus(), 0); }}>{deed}</Button>)}
        </div>
    );
    const send = async () => {
        const words = draft.trim();
        if (!words || said || disabled) return;
        setSaid(words);
        setDraft("");
        setError("");
        try {
            if (rewinds) { onBack?.(); if (!(await goBackFirst(entry.id))) throw new Error("There is no way back to that day any more."); }
            await stepIn({ entryId: entry.id, said: words });
        } catch (failure) {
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
    // (A match, an exam, a duel: it can still go either way, and what they do now decides it.)
    const hangs = entry.hangs && !said ? <p className="journal-warning">{(entry.lines ?? []).some((line) => line.me) ? "It is not decided yet. What do you do now?" : "It can still go either way, and it is up to you. What do you do?"}</p> : null;
    if (!open) return <>{hangs}{could}<Button disabled={disabled} onClick={() => { setOpen(true); window.setTimeout(() => box.current?.focus(), 0); }}>Step in</Button></>;
    return (
        <div className="journal-step">
        {said && <><Scene lines={[{ who: "…", says: said, me: true }]} /><p role="status" className="journal-progress">What happens now…</p></>}
        {hangs}
        {rewinds && !said && <p className="journal-warning">What you do here changes what came after it: those pages are taken back, and time goes on from here.</p>}
        {could}
        <div className="journal-write">
        <Write ref={box} aria-label="What you say or do" rows={2} maxLength={600} value={draft} disabled={Boolean(said) || disabled} placeholder="Say something, or *do something*…" onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void send(); } }} />
        <Button disabled={!draft.trim() || Boolean(said) || disabled} onClick={send}>Go on</Button>
        </div>
        {!said && (entry.alone
            ? <div className="journal-end"><p>Nobody is with you any more. You can still do something here, or go on with your day.</p><Button disabled={disabled} onClick={end}>End this scene and choose what to do next</Button></div>
            : <div className="journal-end"><Button disabled={disabled} onClick={end}>{entry.hangs ? "Let it go its way, and choose what to do next" : "End this scene and choose what to do next"}</Button></div>)}
        {error && <div role="alert" className="journal-error">{error}</div>}
        </div>
    );
};

const Entry = ({ entry, unit, open, disabled, after = null, rewinds = false, onBack = null }) => {
    // What was taken back, to be said otherwise.
    const [again, setAgain] = useState({ said: "", count: 0 });
    const [error, setError] = useState("");
    const back = async (line) => {
        setError("");
        try { const { said } = await takeBack({ entryId: entry.id, line }); setAgain((was) => ({ said, count: was.count + 1 })); } catch (failure) { setError(failure?.message || "That did not work. Try again."); }
    };
    return (
    <article className="journal-entry" data-life-entry={entry.kind}>
    <Paper as="div">
    <Day>
      <DateMargin data-no-translate title={formatGameDateReadable(entry.date, "D MMMM YYYY")}>
        <span>{formatGameDateReadable(entry.date, "MMM") || ""}</span>
        <b>{formatGameDateReadable(entry.date, "D") || ""}</b>
        <span>{formatGameDateReadable(entry.date, "YYYY") || ""}</span>
      </DateMargin>
    {["vote", "raise", "skill"].includes(entry.kind) ? <div><Told entry={entry} unit={unit} /></div> : <div>
    <h3 data-no-translate>{entry.title}</h3>
    {entry.at?.name && <Meta data-no-translate>{entry.at.name}</Meta>}
    <hr />
    <Prose>
    {entry.plan && <p className="journal-plan"><span>{entry.again ? "Begun earlier, and it goes on:" : "You set out to:"}</span>{" "}<span data-no-translate><Words text={entry.plan} /></span></p>}
    {entry.lines ? <Scene lines={entry.lines} disabled={disabled} onTakeBack={after ? back : null} /> : entry.text && <p data-no-translate>{entry.text}</p>}
    {entry.turned && <p data-no-translate className="journal-outcome">{entry.turned}</p>}
    </Prose>
    {(entry.went || entry.money || entry.followers || entry.skill || entry.feels || entry.what) && (
        <div className="journal-notes">
        {!entry.hangs && entry.went && <Tag data-went={entry.went}>{WENT_TOLD[entry.went]}</Tag>}
        {entry.what && TOUCH_TOLD[entry.what] && <Tag data-touch={entry.what}>{TOUCH_TOLD[entry.what]}</Tag>}
        {entry.money ? <span data-no-translate>{entry.money > 0 ? "+" : ""}{moneyText(entry.money, unit)}</span> : null}
        {entry.followers ? <span><span data-no-translate>{entry.followers > 0 ? "+" : "−"}{Math.abs(entry.followers).toLocaleString("en-US")}</span>{" "}<span>followers</span></span> : null}
        {entry.skill ? <span data-no-translate>{entry.skill} +{entry.grew}</span> : null}
        {entry.feels && entry.who ? <span><span data-no-translate>{entry.who}</span>{": "}<span>{entry.feels > 0 ? "closer to you" : "colder to you"}</span></span> : null}
        </div>
    )}
    </div>}
    </Day>
    </Paper>
    {entry.kind === "heard" && <Button disabled={disabled} onClick={() => openLife("chat", { who: entry.who })}>Write back</Button>}
    {error && <div role="alert" className="journal-error">{error}</div>}
    {open && <StepIn key={again.count} entry={entry} disabled={disabled} again={again.said} rewinds={rewinds} onBack={onBack} />}
    {after}
    </article>
    );
};

// Earlier pages stay folded. Never put lines, outcomes or a later title
// into the navigation while the player is still reading the new days.
const Earlier = ({ entry, children }) => {
    const [open, setOpen] = useState(false);
    return (
        <Section>
            <Button quiet className="journal-earlier" aria-expanded={open} onClick={() => setOpen(!open)}>
                <Meta data-no-translate>{formatGameDateReadable(entry.date, "D MMM YYYY")}</Meta>
                <span data-no-translate>{entry.title}</span>
                <Icon name={open ? "close" : "next"} />
            </Button>
            {open && children}
        </Section>
    );
};

// Months gone by (AI/personMemory.js): what mattered, a line each, and all the pages on request.
const Chapter = ({ chapter, pages, unit }) => {
    const [open, setOpen] = useState(false);
    return (
        <section className="journal-chapter" data-life-chapter>
        <small data-no-translate>{formatGameDateReadable(chapter.from, "MMMM YYYY")}{formatGameDateReadable(chapter.from, "MMMM YYYY") === formatGameDateReadable(chapter.to, "MMMM YYYY") ? "" : ` – ${formatGameDateReadable(chapter.to, "MMMM YYYY")}`}</small>
        <h3 data-no-translate>{chapter.title}</h3>
        <ul>{chapter.lines.map((line, index) => <li key={index}><span data-no-translate>{formatGameDateReadable(line.date, "D MMM")}</span><span data-no-translate>{line.text}</span></li>)}</ul>
        {pages.length > 0 && <Button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Close the pages" : `Read all ${pages.length} pages`}</Button>}
        {open && <div className="journal-archive">{[...pages].reverse().map((entry) => <Earlier key={entry.id || `${entry.date}-${entry.title}`} entry={entry}><Entry entry={entry} unit={unit} /></Earlier>)}</div>}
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
    const round = person?.diary.at(-1)?.round ?? 0;
    const [canGoBack, setCanGoBack] = useState(false);
    useEffect(() => {
        let current = true;
        const look = () => { canGoBackInLastDays().then((can) => { if (current) setCanGoBack(can); }).catch(() => { if (current) setCanGoBack(false); }); };
        if (active && !turnRunning) look();
        window.addEventListener("oh:restore-point-saved", look);
        return () => { current = false; window.removeEventListener("oh:restore-point-saved", look); };
    }, [active, round, turnRunning]);
    // The map goes where the page is: to another town than the page before, and not before the days are read.
    const shown = person ? newPages(person) : [];
    const open = shown.find((page) => markOf(page) === turned) ?? shown[person ? readingAt(browserStorage(), person, shown) : 0];
    const place = active && open?.at ? `${open.at.lng},${open.at.lat}` : "";
    const flown = useRef("");
    useEffect(() => {
        if (!place || flown.current === place) return;
        flown.current = place;
        const [lng, lat] = place.split(",").map(Number);
        window.dispatchEvent(new CustomEvent(FLY_TO, { detail: { lng, lat } }));
    }, [place]);
    if (!person) return null;
    // What has just passed is read a page at a time, from where it began; on its last page the rest is there again.
    const pages = newPages(person);
    const at = pages.some((page) => markOf(page) === turned) ? pages.findIndex((page) => markOf(page) === turned) : readingAt(browserStorage(), person, pages);
    const reading = at < pages.length - 1;
    const turnTo = (next, among = pages) => {
        keepReading(browserStorage(), person, among[next]);
        setTurned(markOf(among[next]));
        window.requestAnimationFrame(() => top.current?.parentElement?.scrollTo({ top: 0 }));
    };
    const diary = [...openPages(person)].reverse();
    const past = chapterPages(person);
    // (To a page that has just been written, or is about to be the last.)
    const toPage = (now, id) => { const among = now ? newPages(now) : pages; turnTo(Math.max(0, among.findIndex((page) => page.id === id)), among); };
    const afterOf = (entry) => (!ahead && pages.includes(entry) && !["vote", "raise", "skill", "heard"].includes(entry.kind) ? <After key={entry.id} entry={entry} disabled={turnRunning} isLast={entry === pages.at(-1)} canGoBack={canGoBack} onPage={toPage} /> : null);
    const told = (entry) => <Entry after={afterOf(entry)} key={entry.id || `${entry.date}-${entry.title}`} entry={entry} unit={person.money.unit} rewinds={!ahead && stepsBack(person, entry, canGoBack)} onBack={() => toPage(null, entry.id)} open={!ahead && (canStepIn(person, entry, date) || stepsBack(person, entry, canGoBack))} disabled={turnRunning} />;
    const newest = pages.at(-1) ?? diary[0];
    const current = reading ? pages[at] : newest;
    const earlier = reading ? [] : diary.filter(entry => entry !== current);
    return (
        <div ref={top} className="journal" data-reading={reading || undefined}>
            {turnRunning && (
                <div className="journal-pass" role="status">
                    <span>{progress || "Time is passing…"}{ahead && <Meta as="div">Your days are written. The rest of the world still has its turn.</Meta>}</span>
                    <Button onClick={() => window.dispatchEvent(new CustomEvent(LET_TIME_PASS, { detail: { cancel: true } }))}>Cancel</Button>
                </div>
            )}
            {reading ? (
                <Scroll key={markOf(current)} className="journal-page">{told(current)}</Scroll>
            ) : current && told(current)}
            {pages.length > 1 && (
                <nav className="journal-turner orb-nav" aria-label="Your new days" data-life-page={at + 1}>
                    <Scale count={pages.length} current={at} />
                    <div>
                        <Button disabled={at === 0} onClick={() => turnTo(at - 1)}><Icon name="back" /> Back</Button>
                        <Figure aria-live="polite" data-no-translate>{at + 1} / {pages.length}</Figure>
                        {reading && <Button quiet onClick={() => turnTo(pages.length - 1)}>Skip to the end</Button>}
                        {reading && <Button onClick={() => turnTo(at + 1)}>Next page <Icon name="next" /></Button>}
                    </div>
                </nav>
            )}
            {!reading && <>
                {!turnRunning && person.asks.map(ask => (
                    <div key={`${ask.who}-${ask.date}`} className="journal-request">
                        <div data-no-translate><strong>{ask.who}</strong><p>{ask.text}</p></div>
                        <Button onClick={() => openLife("chat", { who: ask.who })}>Answer</Button>
                    </div>
                ))}
                {!turnRunning && <Button onClick={() => openLife("actions")}>{person.ready ? "What do you do next?" : "Say who you are"}</Button>}
                {(earlier.length > 0 || person.chapters.length > 0) && <div className="journal-archive">
                    <Label>Earlier days</Label>
                    {earlier.map(entry => <Earlier key={entry.id || `${entry.date}-${entry.title}`} entry={entry}>{told(entry)}</Earlier>)}
                    {person.chapters.map((chapter, index) => <Chapter key={chapter.through} chapter={chapter} pages={past[index]} unit={person.money.unit} />).reverse()}
                </div>}
            </>}
        </div>
    );
};

