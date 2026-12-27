/*! Orbis — the Event Viewer in Tools, AGPL-3.0-or-later (see LICENSE). */
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { normalizePerson } from "../../runtime/person.js";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { MapPanel } from "./orbis/MapPanel.jsx";
import { Button, Figure, Icon, Label, Meta, Paper } from "./orbis/parts.jsx";
import { MarkdownStyleInjector } from "./markdown.jsx";
import { DiaryEntry } from "./life.jsx";
import { getLibraryState } from "../../runtime/library.js";
import { loadStatSheetDefinition } from "../../runtime/statsSheet.js";
import { JSON_URLS, readJson, loadRollbackSnapshot } from "../../runtime/assets.js";
import { readRoundState } from "../../runtime/roundRestore.js";
import { compareRounds, comparisonFor } from "./roundChanges.js";
import { timelineNodes, timelineStart } from "./roundTimeline.js";
import "./eventViewer.css";

const date = (day, style = "D MMMM YYYY") => formatGameDateReadable(day, style) || day || "";
const eventCount = count => count === 1 ? "1 event" : `${count} events`;
const roundTitle = round => `Round ${round}`;

function RoundStrip({ nodes, index, select }) {
    const track = useRef(null);
    useLayoutEffect(() => {
        const strip = track.current;
        const selected = strip.children[index];
        if (!selected) return;
        // Scroll only the strip. Scrolling an ancestor here can move the map.
        const center = el => el.getBoundingClientRect().left + el.clientWidth / 2;
        strip.scrollLeft += center(selected) - center(strip);
    }, [index, nodes.length]);
    const move = (event) => {
        const step = getComputedStyle(track.current).direction === "rtl" ? -1 : 1;
        const next = { ArrowRight: index + step, ArrowLeft: index - step, Home: 0, End: nodes.length - 1 }[event.key];
        if (next == null) return;
        event.preventDefault();
        if (!nodes[next]) return;
        select(nodes[next].id);
        track.current.children[next].focus({ preventScroll: true });
    };
    return (
        <nav className="viewer-strip" aria-label="Rounds and events">
            <Button quiet aria-label="Earlier in the timeline" data-guide-control="time-earlier" disabled={!index} onClick={() => select(nodes[index - 1].id)}><Icon name="back" /></Button>
            <div className="viewer-track orb-scroll" ref={track} onKeyDown={move}>
                {nodes.map((node, i) => {
                    const round = node.kind === "round";
                    const title = round ? `Round ${node.round} · ${date(node.date)}` : `${eventCount(node.count)} · ${date(node.from)} – ${date(node.to)}`;
                    return (
                        <button type="button" key={node.id} data-node={node.id} data-kind={node.kind}
                            data-guide-control={round ? "time-round" : "time-interval"}
                            aria-pressed={i === index} tabIndex={i === index ? 0 : -1}
                            title={title} aria-label={title} onClick={() => select(node.id)}>
                            <Figure data-no-translate>{round ? node.round : node.count}</Figure>
                            <span>{round ? date(node.date, "D MMM YYYY") : node.count === 1 ? "Event" : "Events"}</span>
                        </button>
                    );
                })}
            </div>
            <Button quiet aria-label="Later in the timeline" data-guide-control="time-later" disabled={index === nodes.length - 1} onClick={() => select(nodes[index + 1].id)}><Icon name="next" /></Button>
        </nav>
    );
}

function PlayerActions({ node }) {
    return (
        <>
            <Label>Player actions</Label>
            {node.actions.length ? (
                <Paper as="ol" className="viewer-orders">
                    {node.actions.map((words, i) => <li key={i} data-no-translate>{words}</li>)}
                </Paper>
            ) : <p>No player actions recorded for this round.</p>}
        </>
    );
}

function ChangeTable({ title, rows, before, after }) {
    if (!rows.length) return null;
    return (
        <table className="viewer-changes">
            <thead><tr><th scope="col">{title}</th><th scope="col">{before}</th><th scope="col">{after}</th></tr></thead>
            <tbody>{rows.map(({ label, before, after }, i) => (
                <tr key={i}>
                    <th scope="row">{label}</th><td dir="auto">{before}</td><td dir="auto">{after}</td>
                </tr>
            ))}</tbody>
        </table>
    );
}

function Changes({ pair, data, error }) {
    const { earlier, returning, end } = pair;
    const headers = returning ? { before: "Now", after: "After return" }
        : { before: roundTitle(earlier.round), after: roundTitle(end) };
    return (
        <div className="viewer-confirm">
            {returning && <p>This restores the game just before you advanced time. All later rounds and changes will be lost, including stats, actions and conversations.</p>}
            {error && <p role="alert">{error}</p>}
            {!data && !error && <p role="status">Checking changes…</p>}
            {data && <>
                {data.pending && <p>Reveal the rest of the current events to compare stats.</p>}
                {data.switched && <p>These rounds belong to different players. Their stats and chats are private.</p>}
                {!data.switched && !data.pending && !data.stats.length && !data.chats.length && <p>No visible changes to stats or chats.</p>}
                <ChangeTable title="Stats" rows={data.stats} {...headers} />
                <ChangeTable title="Chats" rows={data.chats} {...headers} />
            </>}
        </div>
    );
}

const readChanges = (pair, game, campaignId, unseen) => compareRounds(pair, {
    game, campaignId, unseen,
    loadPoint: loadRollbackSnapshot,
    loadCurrent: () => readRoundState(key => readJson(JSON_URLS[key], { force: true, clone: false })),
    loadSheet: () => loadStatSheetDefinition(),
});

// Mounted only while Tools is open. This reader never advances the live
// reveal, writes a bookmark, moves the map or offers a reply to an old scene.
export function EventViewer({ game, history, person, eventLookup, unseen, renderEvent, focusId, onClose, onOpenEvents, snapshots, campaignId, busy, onReturn }) {
    const actions = useRuntimeState("actions");
    const life = useMemo(() => normalizePerson(person), [person]);
    const nodes = useMemo(() => timelineNodes({ game, history, person: life, actions, eventLookup, unseen, snapshots, campaignId }),
        [game, history, life, actions, eventLookup, unseen, snapshots, campaignId]);
    const [picked, setPicked] = useState(null);
    const node = nodes.find(item => item.id === picked) || timelineStart(nodes, focusId);
    const pair = comparisonFor(nodes, node, game.round);
    const [review, setReview] = useState(null);
    const active = useRef(null);
    useLayoutEffect(() => () => { active.current = null; }, [game.round, campaignId]);
    const dismiss = () => {
        active.current = null;
        setReview(null);
    };
    const select = id => {
        dismiss();
        setPicked(id);
    };
    const reviewing = pair && review && review.id === node.id && review.round === game.round
        && review.start === pair.earlier.id && review.end === pair.later?.id;
    const compare = async (confirm = false) => {
        if (busy || !pair || active.current) return;
        const request = { id: node.id, round: game.round, start: pair.earlier.id, end: pair.later?.id };
        active.current = request;
        setReview({ ...request, checking: true, data: confirm ? review.data : null });
        try {
            const data = await readChanges(pair, game, campaignId, unseen);
            if (active.current !== request) return;
            if (getLibraryState()?.activeGameId !== campaignId) throw new Error("The saved round changed. Reopen the timeline and try again.");
            if (!confirm) setReview({ ...request, data });
            else if (JSON.stringify(data) !== JSON.stringify(review.data)) {
                setReview({ ...request, data, error: "The game changed. Check the new comparison before returning." });
            } else await onReturn(pair.earlier);
        } catch (failure) {
            if (active.current === request) setReview({ ...request, error: failure?.message || "The round could not be restored." });
        } finally {
            if (active.current === request) active.current = null;
        }
    };
    const focus = useRef(null);
    useLayoutEffect(() => {
        if (!reviewing && !picked && focusId) focus.current?.scrollIntoView({ block: "start" });
    }, [picked, focusId, node.id, reviewing]);
    const isRound = node.kind === "round";
    const heading = reviewing
        ? isRound ? `Return to round ${node.round}?` : "What changed"
        : isRound ? roundTitle(node.round) : eventCount(node.count);
    return (
        <MapPanel title="Events / Timeline" sizeKey="viewer" icon="time" isOpen onClose={onClose}
            headerTools={<RoundStrip nodes={nodes} index={nodes.indexOf(node)} select={select} />}
            bodyKey={node.id + (reviewing ? "-changes" : "")}
            footer={<>
                {reviewing ? <>
                    <Button onClick={dismiss} data-guide-control={isRound ? "time-stay" : "time-back"} disabled={busy}>{isRound ? "Cancel" : "Back to events"}</Button>
                    {isRound && review.data && <Button risk disabled={busy || review.checking} data-guide-control="time-confirm"
                        onClick={() => compare(true)}>{busy ? "Restoring…" : "Confirm return"}</Button>}
                    {review.error && !review.data && <Button disabled={busy} onClick={() => compare()} data-guide-control="time-recompare">Try again</Button>}
                </> : pair && <Button disabled={busy} onClick={() => compare()} data-guide-control={isRound ? "time-return" : "time-compare"}>
                    <Icon name={isRound ? "undo" : "book"} />{isRound ? "Return to this round" : "What changed"}
                </Button>}
                {!reviewing && <Button quiet onClick={onOpenEvents} data-guide-control="time-current"><Icon name="book" /> Current events <Icon name="next" /></Button>}
            </>}>
            <MarkdownStyleInjector />
            <div className="viewer-content journal">
                <div className="viewer-heading" aria-live="polite">
                    <h3>{heading}</h3>
                    <Meta>{isRound ? date(node.date) : [date(node.from), node.from !== node.to && date(node.to)].filter(Boolean).join(" – ")}</Meta>
                </div>
                {reviewing ? <Changes pair={pair} data={review.data} error={review.error} /> : isRound ? <PlayerActions node={node} /> : <>
                    {!node.count && <p>No events recorded for this period.</p>}
                    {node.items.map(({ page, event }, i) => page
                        ? <DiaryEntry key={"page-" + i} entry={page} unit={life.money.unit} past disabled />
                        : <div key={event.id} ref={event.id === focusId ? focus : null}>{renderEvent(event)}</div>)}
                    {node.unread > 0 && <p>Open Current events to reveal the rest of this round.</p>}
                </>}
            </div>
        </MapPanel>
    );
}
