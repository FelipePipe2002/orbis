/*! Open Historia — the country's newspaper © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The News button at the foot of the right-hand stack, and the front page it
// opens (runtime/newspaper.js): paper and ink whatever the game's own theme is,
// set in columns, one column on a phone. Its last editions can be leafed
// through, and a new one printed whenever something has happened since.
import { Button, Icon } from "./orbis/parts.jsx";
import { Tool } from "./orbis/Frame.jsx";
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { bundledFlagUrl } from "../../runtime/countryFlags.js";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { newsSince } from "../../runtime/newspaper.js";
import { useFollowersEnabled } from "../../runtime/gameFeatures.js";
import { inThePapers } from "../../runtime/person.js";
import { getNationFlags } from "../../runtime/assets.js";
import { SAFE_BOTTOM } from "../../runtime/mobileUi.js";
import { SHEET_FIGURES } from "../../runtime/orderResults.js";
import { resolvePolityFlag } from "../../runtime/polityFlags.js";
import { useBackToClose } from "../../runtime/backToClose.js";
import { useIsMobile } from "../../runtime/useIsMobile.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { printNewspaper } from "../AI/gameplayLazy.js";
import { useTurnRunning } from "./useTurnRunning.js";
import { useUnseenEventIds } from "./useUnseenEvents.js";
import "./newspaper.css";

const selectWorld = (world) => world;
const selectGame = (game) => ({ country: game?.country ?? "", date: game?.gameDate ?? "", start: `${game?.startDate ?? ""}` });
const selectEvents = (events) => (Array.isArray(events) ? events : events?.events ?? []);
const onDay = (date) => (date ? formatGameDateReadable(date, "D MMMM YYYY") || date : "");
const POINTS = new Set(["growth", "inflation", "unemployment"]);

// The last edition a player opened, by game: what lights the button.
const seenKey = (game) => `oh-news-seen|${game.country}|${game.start}`;
const readSeen = (key) => { try { return localStorage.getItem(key) ?? ""; } catch { return ""; } };
const writeSeen = (key, id) => { try { localStorage.setItem(key, id); } catch { /* (Private windows keep nothing.) */ } };

const Flags = ({ countries, world, flags }) => {
    const urls = countries.slice(0, 2).map((name) => ({ name, url: resolvePolityFlag({ polity: { polityKey: name, code: name, name }, world, flags }).imageUrl })).filter((entry) => entry.url);
    if (!urls.length) return null;
    return (
        <figure className="oh-paper-plate">
        {urls.map(({ name, url }) => <img key={name} src={bundledFlagUrl(url)} alt="" onError={(event) => { event.currentTarget.style.display = "none"; }} />)}
        <figcaption data-no-translate>{urls.map(({ name }) => name).join(" · ")}</figcaption>
        </figure>
    );
};

const Figures = ({ edition }) => (edition.figures.length || edition.voters !== undefined ? (
    <section className="oh-paper-box">
    <h3>In figures</h3>
    <dl>
    {edition.figures.map(({ what, now, was }) => {
        const moved = was === undefined ? 0 : Math.round((now - was) * 10) / 10;
        return (
            <div key={what}>
            <dt>{SHEET_FIGURES[what].label}</dt>
            <dd data-no-translate>{now}{POINTS.has(what) ? "%" : ""}{moved ? <small>{moved > 0 ? " ▲" : " ▼"} {Math.abs(moved)}</small> : null}</dd>
            </div>
        );
    })}
    {edition.voters !== undefined && <div><dt>Behind the government</dt><dd data-no-translate>{edition.voters}%</dd></div>}
    </dl>
    </section>
) : null);

const sections = [
    ["front", "Front page"], ["town", "Town news"], ["war", "War reports"],
    ["letters", "Letters to the editor"], ["abroad", "Foreign press"],
    ["record", "On the record"],
];

const PressComparison = ({ country, edition, story }) => {
    const local = [edition.lead, ...edition.stories].find((item) => item.eventId === story.eventId);
    return (
        <section className="oh-paper-comparison" data-no-translate>
        <div>
        <strong>{country}</strong>
        <h3>{local?.headline ?? story.standfirst}</h3>
        {local && <p>{local.standfirst || local.text}</p>}
        </div>
        <div>
        <strong>{story.countries.join(" · ")}</strong>
        <h3>{story.headline}</h3>
        <p>{story.text}</p>
        </div>
        </section>
    );
};

const Page = ({ paper, edition, country, world, flags }) => {
    const [page, setPage] = useState("front");
    const pages = sections.filter(([key]) => key === "front" || edition.supplements?.some((entry) => entry.kind === key));
    const current = pages.find(([key]) => key === page) ?? pages[0];
    const stories = edition.supplements?.filter((entry) => entry.kind === current[0]) ?? [];
    return (
    <article className="oh-paper" data-edition={edition.id}>
    <header className="oh-paper-head">
    <div className="oh-paper-line"><span>{`No. ${edition.number}`}</span><span data-no-translate>{country}</span><span data-no-translate>{onDay(edition.date)}</span></div>
    <h1 data-no-translate>{paper.name || country}</h1>
    {paper.motto && <p data-no-translate>{paper.motto}</p>}
    </header>
    {pages.length > 1 && (
        <nav className="oh-paper-pages" aria-label="Newspaper sections">
        {pages.map(([key, label]) => (
            <button key={key} type="button" data-paper-page={key} aria-pressed={current[0] === key} onClick={() => setPage(key)}>{label}</button>
        ))}
        </nav>
    )}
    {stories.length ? (
        <section className="oh-paper-inside">
        <h2>{current[1]}</h2>
        {stories.map((story, i) => story.kind === "abroad" ? (
            <PressComparison key={i} country={country} edition={edition} story={story} />
        ) : (
            <section key={i}>
            <Flags countries={story.countries} world={world} flags={flags} />
            {story.kind === "record" ? <h3>{story.headline}</h3> : <h3 data-no-translate>{story.headline}</h3>}
            {story.standfirst && <p className="oh-paper-standfirst" data-no-translate>{["war", "record"].includes(story.kind) ? onDay(story.standfirst) : story.standfirst}</p>}
            <p data-no-translate>{story.text}</p>
            </section>
        ))}
        </section>
    ) : <>
    {edition.special && <div className="oh-paper-special">Special edition</div>}
    <section className="oh-paper-lead">
    <h2 data-no-translate>{edition.lead.headline}</h2>
    {edition.lead.standfirst && <p data-no-translate className="oh-paper-standfirst">{edition.lead.standfirst}</p>}
    </section>
    <div className="oh-paper-grid">
    <div className="oh-paper-main">
    <div className="oh-paper-columns">
    <Flags countries={edition.lead.countries} world={world} flags={flags} />
    <p data-no-translate className="oh-paper-first">{edition.lead.text}</p>
    </div>
    {edition.stories.length > 0 && (
        <div className="oh-paper-stories">
        {edition.stories.map((story) => <section key={story.eventId || story.headline}><h3 data-no-translate>{story.headline}</h3><p data-no-translate>{story.text}</p></section>)}
        </div>
    )}
    </div>
    <aside className="oh-paper-side">
    <Figures edition={edition} />
    {edition.briefs.length > 0 && <section className="oh-paper-box"><h3>In brief</h3>{edition.briefs.map((brief) => <p key={brief.eventId || brief.text} data-no-translate>{brief.text}</p>)}</section>}
    {edition.quote && <blockquote data-no-translate>“{edition.quote.words.replace(/^["“”']+|["“”']+$/g, "")}”{edition.quote.who && <cite>{edition.quote.who}</cite>}</blockquote>}
    </aside>
    </div>
    {edition.opinion && <section className="oh-paper-opinion"><span>Our view</span><h3 data-no-translate>{edition.opinion.title}</h3><p data-no-translate>{edition.opinion.text}</p></section>}
    </>}
    </article>
    );
};

const Newspaper = ({ world, game, onClose, onSeen }) => {
    const events = useRuntimeState("events", selectEvents);
    const [flags, setFlags] = useState(null);
    useEffect(() => { let here = true; getNationFlags().then((found) => { if (here) setFlags(found); }).catch(() => {}); return () => { here = false; }; }, []);
    const unseen = useUnseenEventIds();
    const turnRunning = useTurnRunning(true);
    const [at, setAt] = useState(null);
    const [printing, setPrinting] = useState(false);
    const [error, setError] = useState("");
    const paper = world?.newspaper ?? null;
    // An edition that tells of what the player has not been shown waits for it.
    const editions = useMemo(() => (paper?.editions ?? []).filter((edition) => !edition.eventIds.some((id) => unseen.has(id))), [paper, unseen]);
    const index = Math.min(at ?? editions.length - 1, editions.length - 1);
    const edition = editions[index] ?? null;
    const followersEnabled = useFollowersEnabled();
    const fresh = useMemo(() => newsSince([...(events ?? []), ...(followersEnabled ? inThePapers(world?.person) : [])], paper, { player: game.country, hidden: unseen }).length, [events, paper, game.country, unseen, world?.person, followersEnabled]);
    const reader = useRef(null);
    useLayoutEffect(() => {
        const dialog = reader.current;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    useLayoutEffect(() => {
        reader.current.scrollTop = 0;
    }, [edition?.id]);
    const latest = editions.at(-1)?.id ?? "";
    useEffect(() => { if (latest) onSeen(latest); }, [latest, onSeen]);
    const print = async () => {
        setPrinting(true);
        setError("");
        try {
            const made = await printNewspaper({ hidden: [...unseen] });
            if (made) setAt(null);
        } catch (failure) {
            setError(failure?.message || "The paper could not be printed. Try again.");
        } finally {
            setPrinting(false);
        }
    };
    const note = printing ? "The presses are running…" : turnRunning ? "Time is moving. The paper is printed when it stands still." : fresh === 0 ? "Nothing has happened since the last edition." : "";
    return createPortal(
        <dialog ref={reader} className="oh-paper-room" onCancel={event => { event.preventDefault(); onClose(); }} aria-label="News" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
        <div className="oh-paper-tools">
        <Button onClick={() => setAt(index - 1)} disabled={index <= 0} aria-label="Older edition"><Icon name="back" /></Button>
        <Button onClick={() => setAt(index + 1)} disabled={index >= editions.length - 1} aria-label="Newer edition"><Icon name="next" /></Button>
        <Button primary className="oh-paper-print" onClick={print} disabled={printing || turnRunning || fresh === 0}>{printing ? "Printing…" : "Print today's edition"}</Button>
        <span role="status">{error || note}</span>
        <Button onClick={onClose} aria-label="Close the newspaper"><Icon name="close" /></Button>
        </div>
        {edition
            ? <Page key={edition.id} paper={paper} edition={edition} country={game.country} world={world ?? {}} flags={flags ?? {}} />
            : <div className="oh-paper oh-paper-empty"><h2>No edition yet</h2><p>The paper comes out about once a season, and when something extraordinary happens. You can also print one whenever there is news.</p></div>}
        </dialog>,
        document.body,
    );
};

// `dockStyle`: where the right-hand stack stands (main.jsx).
export const OPEN_NEWS = "oh:open-news";
export const NewsButton = ({ dockStyle }) => {
    const world = useRuntimeState("world", selectWorld);
    const game = useRuntimeState("game", selectGame) ?? { country: "", date: "", start: "" };
    const unseen = useUnseenEventIds();
    const isMobile = useIsMobile();
    const [open, setOpen] = useState(false);
    useEffect(() => {
        const show = () => setOpen(true);
        window.addEventListener(OPEN_NEWS, show);
        return () => window.removeEventListener(OPEN_NEWS, show);
    }, []);
    const [seen, setSeen] = useState("");
    const key = seenKey(game);
    useEffect(() => { setSeen(readSeen(key)); }, [key]);
    useBackToClose(open, () => setOpen(false));
    const latest = (world?.newspaper?.editions ?? []).filter((edition) => !edition.eventIds.some((id) => unseen.has(id))).at(-1);
    const isNew = Boolean(latest && latest.id !== seen);
    const close = React.useCallback(() => setOpen(false), []);
    const onSeen = React.useCallback((id) => { setSeen(id); writeSeen(key, id); }, [key]);
    if (!game.country) return null;
    return (
        <>
        <Tool
        icon="news"
        label="News"
        title="News"
        aria-label={isNew ? "News: a new edition" : "News"}
        data-oh-theme-hud=""
        data-news-button={isNew ? "new" : "read"}
        className="orb-right"
        onClick={() => setOpen(true)}
        style={{
            ...dockStyle,
            // On top of the stack: over the country's flag, or on a phone, where that is not shown, over the advisor.
            bottom: `calc(${isMobile ? "7.05rem" : "11.5rem"} + ${SAFE_BOTTOM})`,
        }}
        >
        {isNew && <span className="orb-count" aria-hidden="true">New</span>}
        </Tool>
        {open && <Newspaper world={world} game={game} onClose={close} onSeen={onSeen} />}
        </>
    );
};
