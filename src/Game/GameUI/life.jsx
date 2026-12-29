/*! Open Historia — the life of the person the player is © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// A game lived as one person (runtime/person.js) is played on the screens every
// game has, drawn with their own parts ("reuse the diplomacy chat, and add things
// to it for the player", a player, 2026-12-24):
//   the chat       lifeChat.jsx: the people they know, and talking with them
//   Actions        lifeActions.jsx: what they set out to do, what came of it, what is under way
//   the country    lifeDossier.jsx, "Myself" beside the country: who they are, what they have and can do
//   Events         LifeDays, here: "My days" beside the world's, scenes the player can step into
// What the three share is here too. `openLife` goes from one to another; main.jsx listens.
import { Button, DateMargin, Day, Icon, Meta, Paper, Prose, Scroll, Tag, Write } from "./orbis/parts.jsx";
import { DockButton } from "./orbis/Frame.jsx";
import React, { useContext, useEffect, useMemo, useRef, useState } from "react";
import { GuidePreview } from "./GuideButton.jsx";
import { compareGameDates, formatGameDateReadable } from "../../runtime/gameDates.js";
import { mutateWorldState } from "../../runtime/gameState.js";
import { useFollowersEnabled } from "../../runtime/gameFeatures.js";
import { CALLED_UP, canStepIn, canContinuePage, sceneClosed, moneyText, normalizePerson, withSceneClosed, splitWords } from "../../runtime/person.js";
import { FLY_TO } from "../../runtime/flyTo.js";
import { keepReading, markOf, pagesForRound, readingAt } from "../../runtime/lifeReading.js";
import { checkedDiaryPath, diaryPath } from "../../runtime/lifeBack.js";
import { livesInWorld } from "../../runtime/lifeWorld.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { findGifts, lastLifeRound, locatePerson, stepIn, takeBack, tellNext } from "../AI/gameplayLazy.js";
import { LifeRecap } from "./lifeRecap.jsx";
import { getLibraryState } from "../../runtime/library.js";
import { useTurnRunning } from "./useTurnRunning.js";
import { hasSkills } from "../../runtime/skills.js";
import { LEVEL_TOLD } from "./skills.jsx";
import { useDraftChoice } from "./LifeDraftChoice.jsx";
import "./life.css";
import "./journal.css";

export const selectPerson = (world) => world?.person ?? null;
const selectLifeBack = (world) => world?.lifeBack ?? null;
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
    // A guided look at Myself, Talk or Events must not request or save missing skills.
    const preview = useContext(GuidePreview);
    const lacking = Boolean(!preview && person?.ready && !turnRunning && (!hasSkills(person.skills) || person.people.some((one) => !one.skills?.length || !one.manner || (!one.voice && !one.animal))));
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
export const Face = ({ name, size = "1.7rem" }) => (
    <span aria-hidden="true" data-no-translate className="oh-life-face" style={{ background: "var(--orb-panel)", borderColor: "var(--orb-brass-deep)", fontSize: `calc(${size} * 0.4)`, height: size, width: size }}>
    {String(name).trim().split(/\s+/).filter((part) => !/^\p{Lu}\p{Ll}{0,2}\.$/u.test(part)).filter((part, index, all) => index === 0 || index === all.length - 1).map((part) => [...part][0]).join("").toUpperCase()}
    </span>
);
// How somebody feels about the player, as the forces at home are shown (homeFront.jsx).
export const feelingColor = (feels) => (feels < 15 ? "var(--orb-risk)" : feels < 35 ? "var(--orb-watch)" : feels < 55 ? "var(--orb-muted)" : feels < 75 ? "var(--orb-rare)" : "var(--orb-good)");

export const Launcher = ({ isOpen, title, icon, count = 0, onToggle }) => (
    <DockButton icon={icon} title={title} label={icon === "chat" ? "Talk" : title}
        active={isOpen} onClick={onToggle} badge={!isOpen && count > 0 && count} />
);

// ---- Events: their own days ----------------------------------------------------------------

// Pressed twice: what it takes away does not come back.
const Twice = ({ guide, children, sure, disabled, onDo, className }) => {
    const [asked, setAsked] = useState(false);
    return (
        <Button data-guide-control={guide} quiet={!asked} risk={asked} className={className} disabled={disabled}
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
            {line.me && onTakeBack && <Twice guide="life-retract-line" className="journal-retract" disabled={disabled} sure="Take back this and all that followed?" onDo={() => onTakeBack(index)}>Take back</Twice>}
            </React.Fragment>
        )
        : <p key={index} data-no-translate className={line.says.length > PROSE_FROM ? "is-told is-prose" : "is-told"}>{line.says}</p>))}
    </div>
);

// Acting changes this scene. Simulating asks for a separate event. Both can
// start from a previous page, but only after confirming exactly what is lost.
const SceneControls = ({ path, step, again, disabled, onPage, onBusy, undo }) => {
    const { page, replace, rewindTurn } = path;
    const [open, setOpen] = useState(Boolean(again));
    const [acting, setActing] = useState(Boolean(again));
    const [draft, setDraft] = useState(again);
    const [wish, setWish] = useState("");
    const [confirming, setConfirming] = useState(false);
    const [working, setWorking] = useState(false);
    const [error, setError] = useState("");
    const box = useRef(null);
    const actions = useRef(null);
    useEffect(() => {
        if (open && !working) actions.current?.scrollIntoView({ block: "nearest" });
    }, [open, confirming, working]);
    const { offer, write, prompt } = useDraftChoice(draft, setDraft, box);
    // Reopen the player's own draft or offer an idea without overwriting it.
    const respond = (deed = draft) => { setActing(true); setOpen(true); offer(deed); };
    const changes = replace.length > 0;
    const attempt = async (work) => {
        if (disabled || working) return;
        setWorking(true);
        onBusy(true);
        setError("");
        try {
            await work();
            setOpen(false);
        } catch (failure) {
            setError(failure?.message || "That did not work. Try again.");
        } finally {
            setConfirming(false);
            setWorking(false);
            onBusy(false);
        }
    };
    const send = () => {
        if (disabled || working || (acting && !draft.trim())) return;
        if (changes && !confirming) { setConfirming(true); return; }
        void attempt(async () => {
            if (acting) {
                const { person } = await stepIn({ entryId: page.id, said: draft, replace });
                write("");
                if (changes) onPage(person, page.id);
            } else {
                const { entryId, person } = await tellNext({ entryId: page.id, wish, replace });
                setWish("");
                onPage(person, entryId);
            }
        });
    };
    const enter = (event) => {
        if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
        event.preventDefault();
        if (!confirming && !event.repeat) send();
    };
    const cancel = () => {
        if (!confirming) setOpen(false);
        setConfirming(false);
        setError("");
    };
    const canSimulate = canContinuePage(path.world.person, page);
    return (
        <div className="journal-step" data-life-after={page.id}>
            {!open ? <div className="journal-actions">
                {step && <Button data-guide-control="life-step-in" disabled={disabled} onClick={() => respond()}>Step in</Button>}
                {canSimulate && <Button data-guide-control="life-ask-to-see" disabled={disabled} onClick={() => { setActing(false); setOpen(true); }}>Simulate another event</Button>}
                {undo && <Twice guide="life-retract-page" disabled={disabled} sure="Take back this and all that followed?" onDo={() => attempt(async () => {
                    const { person } = await takeBack({ entryId: page.id, replace });
                    onPage(person, pagesForRound(person.diary, page.round).at(-1)?.id);
                })}>Take this event back</Twice>}
                {rewindTurn && <Twice guide="life-rewind-page" disabled={disabled} sure="What came after this never happened. Go back?" onDo={() => {
                    onPage(null, page.id);
                    window.dispatchEvent(new CustomEvent(LET_TIME_PASS, { detail: { backTo: page.id, replace } }));
                }}>Go back to this moment</Twice>}
            </div> : working ? <>
                {acting && <Scene lines={[{ who: "…", says: draft, me: true }]} />}
                <p role="status" className="journal-progress">{acting ? "What happens now…" : "Writing what happens next…"}</p>
            </> : <>
                {changes && <p className="journal-warning" role="status">{rewindTurn
                    ? "The round will end here. This event and earlier events stay. Later events in this round and their effects will be replaced."
                    : "This event and earlier events stay. Later events in this round and their effects will be replaced."}</p>}
                {acting ? <>
                    {page.hangs && <p className="journal-warning">{page.lines?.some((line) => line.me) ? "It is not decided yet. What do you do now?" : "It can still go either way, and it is up to you. What do you do?"}</p>}
                    {page.alone && <p>Nobody is with you any more. You can still do something here, or go on with your day.</p>}
                    {!confirming && page.could?.length > 0 && <div className="journal-ideas">
                        {page.could.map((deed) => <Button data-guide-control="life-scene-idea" key={deed} data-no-translate disabled={disabled} onClick={() => respond(deed)}>{deed}</Button>)}
                    </div>}
                    {!confirming && !disabled && prompt}
                    <Write data-guide-control="life-scene-draft" ref={box} autoFocus aria-label="What you say or do" rows={2} maxLength={600} value={draft} disabled={disabled || confirming} placeholder="Say something, or *do something*…" onChange={(event) => write(event.target.value)} onKeyDown={enter} />
                </> : <>
                    <Meta>Suggest what happens around you, or leave this blank. To speak or act yourself, choose Step in.</Meta>
                    <Write data-guide-control="life-wish" as="input" autoFocus disabled={disabled || confirming} aria-label="Direction for the next event (optional)" placeholder="Somebody has seen it, and tells the others…" maxLength={300} value={wish} onChange={(event) => setWish(event.target.value)} onKeyDown={enter} />
                </>}
                <div ref={actions} className="journal-actions">
                    {confirming
                        ? <Button risk disabled={disabled} onClick={send}>Replace later events</Button>
                        : <Button data-guide-control={acting ? "life-go-on" : "life-continue-page"} disabled={disabled || (acting && !draft.trim())} onClick={send}>{acting ? "Go on" : "Simulate"}</Button>}
                    <Button quiet disabled={disabled} onClick={cancel}>{confirming ? "Keep current events" : "Cancel"}</Button>
                </div>
            </>}
            {error && <div role="alert" className="journal-error">{error}</div>}
        </div>
    );
};

export const DiaryEntry = ({ entry, unit, disabled, past, controls = null }) => {
    const showFollowers = useFollowersEnabled() && !!entry.followers;
    // What was taken back, to be said otherwise.
    const [again, setAgain] = useState({ said: "", count: 0 });
    const [error, setError] = useState("");
    const back = async (line) => {
        setError("");
        controls.onBusy(true);
        try {
            const { said } = await takeBack({ entryId: entry.id, line });
            setAgain((was) => ({ said, count: was.count + 1 }));
        } catch (failure) { setError(failure?.message || "That did not work. Try again."); }
        finally { controls.onBusy(false); }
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
    {entry.lines ? <Scene lines={entry.lines} disabled={disabled} onTakeBack={controls && !controls.path.replace.length ? back : null} /> : entry.text && <p data-no-translate>{entry.text}</p>}
    {entry.goalQuestion && !entry.lines && !entry.turned && !entry.over && <p data-no-translate><em>{entry.goalQuestion}</em></p>}
    {entry.turned && <p data-no-translate className="journal-outcome">{entry.turned}</p>}
    </Prose>
    {(entry.went || entry.money || showFollowers || entry.skill || entry.feels || entry.what || entry.match?.team) && (
        <div className="journal-notes">
        {!entry.hangs && entry.went && <Tag data-went={entry.went}>{WENT_TOLD[entry.went]}</Tag>}
        {entry.what && TOUCH_TOLD[entry.what] && <Tag data-touch={entry.what}>{TOUCH_TOLD[entry.what]}</Tag>}
        {entry.money ? <span data-no-translate>{entry.money > 0 ? "+" : ""}{moneyText(entry.money, unit)}</span> : null}
        {showFollowers ? <span><span data-no-translate>{entry.followers > 0 ? "+" : "−"}{Math.abs(entry.followers).toLocaleString("en-US")}</span>{" "}<span>followers</span></span> : null}
        {entry.skill ? <span data-no-translate>{entry.skill} +{entry.grew}</span> : null}
        {entry.match?.team && !entry.hangs ? <span><span>Point for</span>{" "}<b data-no-translate>{entry.match.team}</b></span> : null}
        {entry.feels && entry.who ? <span><span data-no-translate>{entry.who}</span>{": "}<span>{entry.feels > 0 ? "closer to you" : "colder to you"}</span></span> : null}
        </div>
    )}
    </div>}
    </Day>
    </Paper>
    {sceneClosed(entry) && !controls?.step && <Meta role="status">{entry.hangs ? "Scene ended. The outcome will appear when time passes." : "Scene ended"}</Meta>}
    {!past && entry.kind === "heard" && <Button data-guide-control="life-write-back" disabled={disabled} onClick={() => openLife("chat", { who: entry.who })}>Write back</Button>}
    {error && <div role="alert" className="journal-error">{error}</div>}
    {controls && <SceneControls key={again.count + "/" + controls.path.replace.join("/")} {...controls} disabled={disabled} again={again.said} />}
    </article>
    );
};

const browserStorage = () => { try { return window.localStorage; } catch { return null; } };

export const LifeDays = ({ active = true, round, past = false, from, to, onProgress }) => {
    const saved = useRuntimeState("world", selectPerson);
    const lifeBack = useRuntimeState("world", selectLifeBack);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const person = useMemo(() => normalizePerson(saved), [saved]);
    const turnRunning = useTurnRunning(active);
    const date = useRuntimeState("game", selectDate);
    const preview = useContext(GuidePreview);
    const readingNow = active && !past && !preview;
    useGifts(readingNow ? person : null, turnRunning);
    const lost = Boolean(readingNow && person?.ready && !person.place);
    useEffect(() => { if (lost) locatePerson().catch((failure) => console.warn("[life] they could not be put on the map.", failure)); }, [lost]);
    const top = useRef(null);
    // (Held here, and not read from storage while drawing: what is read there is kept from the first time.)
    const [turned, setTurned] = useState(null);
    const [last, setLast] = useState(null);
    const campaign = getLibraryState()?.activeGameId;
    const currentTurn = last?.round === round && last?.campaign === campaign ? last : null;
    const canGoBack = Boolean(currentTurn);
    useEffect(() => {
        if (!readingNow || turnRunning) return undefined;
        let current = true;
        let revision = 0;
        const look = async () => {
            const at = ++revision;
            const info = await lastLifeRound().catch(() => null);
            if (current && at === revision) setLast(info ? { ...info, campaign } : null);
        };
        void look();
        window.addEventListener("oh:restore-point-saved", look);
        return () => { current = false; window.removeEventListener("oh:restore-point-saved", look); };
    }, [readingNow, round, turnRunning, campaign]);
    // The map goes where the page is: to another town than the page before, and not before the days are read.
    const pages = person ? pagesForRound(person.diary, round) : [];
    const picked = pages.findIndex((page) => markOf(page) === turned);
    const at = picked >= 0 ? picked : past || !person ? 0 : readingAt(browserStorage(), person, pages);
    const current = pages[at];
    useEffect(() => { onProgress?.({ round, at, count: pages.length }); }, [onProgress, round, at, pages.length]);
    const path = useMemo(() => current && !past ? diaryPath({ person, lifeBack }, current.id) : null, [person, lifeBack, current, past]);
    const place = readingNow && current?.at ? `${current.at.lng},${current.at.lat}` : "";
    const flown = useRef("");
    useEffect(() => {
        if (!place || flown.current === place) return;
        flown.current = place;
        const [lng, lat] = place.split(",").map(Number);
        window.dispatchEvent(new CustomEvent(FLY_TO, { detail: { lng, lat } }));
    }, [place]);
    if (!person) return null;
    const reading = at < pages.length - 1;
    const recap = !past && !turnRunning && person.ready && current && round > 0;
    const turnTo = (next, among = pages) => {
        if (!among[next]) return;
        if (!past) keepReading(browserStorage(), person, among[next]);
        setTurned(markOf(among[next]));
        window.requestAnimationFrame(() => top.current?.parentElement?.scrollTo({ top: 0 }));
    };
    const updates = person.diary.filter((entry) => entry.round === round && ["skill", "raise"].includes(entry.kind) && !pages.includes(entry));
    // (To a page that has just been written, or is about to be the last.)
    const toPage = (now, id) => { const among = now ? pagesForRound(now.diary, round) : pages; turnTo(Math.max(0, among.findIndex((page) => page.id === id)), among); };
    const controls = path && (!path.rewindTurn || canGoBack) && !["vote", "raise", "skill", "heard"].includes(current.kind) ? {
        path, onPage: toPage, onBusy: setBusy,
        step: canStepIn(path.world.person, path.page, path.rewindTurn ? path.page.date : date),
        undo: current.kind === "next" && lifeBack?.some((one) => one.page === current.id && one.line === -1),
    } : null;
    const told = (entry) => <DiaryEntry past={past} key={entry.id} entry={entry} unit={person.money.unit} controls={entry === current ? controls : null} disabled={turnRunning || busy} />;
    const endsScene = !reading && controls && canContinuePage(person, current);
    const finish = async () => {
        if (busy || turnRunning || preview) return;
        setBusy(true);
        setError("");
        try {
            if (endsScene) await changePerson((now) => {
                const latest = normalizePerson(now);
                checkedDiaryPath({ person: latest }, current.id);
                return withSceneClosed(latest, current.id);
            });
            openLife("actions");
        } catch { setError("That could not be saved. Try again."); }
        finally { setBusy(false); }
    };
    const plan = <Button data-guide-control={endsScene ? "life-end-scene" : "life-next-plan"} disabled={busy} onClick={finish}>{person.ready ? "What do you do next?" : "Say who you are"}</Button>;
    return (
        <div ref={top} className="journal" data-reading={reading || undefined}>
            {!current && <p>No diary pages were written for this round.</p>}
            {reading ? (
                <Scroll key={markOf(current)} className="journal-page">{told(current)}</Scroll>
            ) : current && told(current)}
            {pages.length > 1 && (
                <nav className="journal-turner orb-nav" aria-label="Your new days" data-life-page={at + 1}>
                    <div>
                        <Button data-guide-control="life-previous-page" disabled={busy || at === 0} onClick={() => turnTo(at - 1)}><Icon name="back" /> Back</Button>
                        {reading && at < pages.length - 2 && <Button data-guide-control="life-last-page" quiet disabled={busy} onClick={() => turnTo(pages.length - 1)}>Skip to the end</Button>}
                        {reading && <Button data-guide-control="life-next-page" disabled={busy} onClick={() => turnTo(at + 1)}>Next page <Icon name="next" /></Button>}
                    </div>
                </nav>
            )}
            {!reading && updates.map(told)}
            {!reading && current && round > 0 && <div className="journal-finished"><Icon name="book" /> End of round</div>}
            {!past && !reading && <>
                {!turnRunning && person.asks.filter((ask) => !ask.private && from && to && compareGameDates(ask.date, from) >= 0 && compareGameDates(ask.date, to) <= 0).map(ask => (
                    <div key={`${ask.who}-${ask.date}`} className="journal-request">
                        <div data-no-translate><strong>{ask.who}</strong><p>{ask.text}</p></div>
                        <Button data-guide-control="life-answer" onClick={() => openLife("chat", { who: ask.who })}>Answer</Button>
                    </div>
                ))}
                {!turnRunning && !recap && plan}
            </>}
            {recap && <LifeRecap key={[campaign, round, pages.at(-1).id, pages.at(-1).lines?.length].join("/")} last={currentTurn} saved={saved} person={person}
                round={round} date={date} active={readingNow} show={!reading} plan={plan} disabled={busy} />}
            {error && <div role="alert" className="journal-error">{error}</div>}
        </div>
    );
};

