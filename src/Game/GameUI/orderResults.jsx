/*! Open Historia — the Results tab: what came of the player's orders © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The orders the time skips have answered, by turn (runtime/orderResults.js):
// how each went, the event that tells of it, and what it changed. A tab of the
// Actions panel (actions.jsx). Reads only what the save holds; no request.
import React, { useMemo, useState } from "react";
import { SHEET_FIGURES, orderHistory } from "../../runtime/orderResults.js";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { tellsOfOrder } from "../AI/localPlayerEvents.js";
import { useUnseenEventIds } from "./useUnseenEvents.js";

const BETTER = "#86efac";
const WORSE = "#fca5a5";
const PLAIN = "rgba(255,255,255,0.72)";
const FAINT = "rgba(255,255,255,0.5)";

const OUTCOMES = {
    done: { label: "Carried out", color: BETTER },
    part: { label: "Carried out in part", color: "#fde047" },
    begun: { label: "Begun, and goes on", color: "#7dd3fc" },
    refused: { label: "Blocked or refused", color: WORSE },
};

const signed = (value) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)}`;
const shown = (value, points) => `${value < 0 ? "−" : ""}${Math.abs(value)}${points ? "%" : ""}`;

// What a change is called, its numbers, and whether it is good for the country.
const describeChange = (change) => {
    if (change.kind === "figure") {
        const { label, good, points } = SHEET_FIGURES[change.what];
        const known = change.from !== undefined && change.to !== undefined;
        return { label, numbers: known ? `${shown(change.from, points)} → ${shown(change.to, points)}` : "", way: known ? Math.sign(change.to - change.from) * good : 0 };
    }
    if (change.kind === "support") return { label: "Support for the government", numbers: signed(change.to ?? 0), way: Math.sign(change.to ?? 0) };
    if (change.kind === "relation") return { label: "Relations with", name: change.what, numbers: change.to === undefined ? "" : `${signed(change.from ?? 0)} → ${signed(change.to)}`, way: Math.sign((change.to ?? 0) - (change.from ?? 0)) };
    return { label: { agreement: "Signed:", project: "New project:", structure: "On the map:" }[change.kind] ?? "", name: change.what, numbers: "", way: 0 };
};

export const ChangeList = ({ changes }) => {
    if (!changes?.length) return null;
    return (
        <span role="list" style={{ display: "flex", flexWrap: "wrap", gap: "0.15rem 0.8rem", marginTop: "0.35rem" }}>
        {changes.map((change, index) => {
            const { label, name, numbers, way } = describeChange(change);
            return (
                <span role="listitem" key={`${change.kind}-${change.what}-${index}`} style={{ color: PLAIN, fontSize: "0.72rem", lineHeight: 1.5 }}>
                <span>{label}</span>{" "}
                {name && <span data-no-translate style={{ color: "#fff" }}>{name}</span>}{name && numbers ? " " : ""}
                {numbers && <span data-no-translate style={{ color: way > 0 ? BETTER : way < 0 ? WORSE : "#fff", fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{numbers}</span>}
                </span>
            );
        })}
        </span>
    );
};

const ORDER_LINES = 2;

// What came of one order: `outcome` { label, color }, the line that tells of it, what it changed, and its story.
export const ResultRow = ({ title, outcome = null, line = "", changes = null, story = null, missing = null }) => {
    const [open, setOpen] = useState(false);
    const long = Boolean(story) || title.length > 110;
    return (
        <li style={{ borderTop: "1px solid rgba(255,255,255,0.08)", listStyle: "none", padding: "0.65rem 0" }}>
        <div data-no-translate style={{ color: "#fff", display: open ? "block" : "-webkit-box", fontSize: "0.8rem", fontWeight: 700, lineHeight: 1.4, overflow: "hidden", overflowWrap: "anywhere", WebkitBoxOrient: "vertical", WebkitLineClamp: ORDER_LINES }}>{title}</div>
        {missing ?? (
            <>
            {outcome && <div style={{ color: outcome.color, fontSize: "0.72rem", fontWeight: 750, marginTop: "0.2rem" }}>{outcome.label}</div>}
            <div data-no-translate style={{ color: "rgba(255,255,255,0.8)", fontSize: "0.76rem", lineHeight: 1.45, marginTop: "0.15rem" }}>{line}</div>
            {changes}
            {open && story && <div data-no-translate style={{ color: PLAIN, fontSize: "0.76rem", lineHeight: 1.55, marginTop: "0.4rem" }}>{story}</div>}
            </>
        )}
        {long && (
            <button type="button" className="oh-tap-row" aria-expanded={open} onClick={() => setOpen((value) => !value)} style={{ background: "none", border: "none", color: "var(--oh-ui-accent, #7dd3fc)", cursor: "pointer", fontFamily: "inherit", fontSize: "0.72rem", fontWeight: 650, marginTop: "0.25rem", padding: "0.1rem 0" }}>
            {open ? "Show less" : story ? "Read the story" : "Read the whole order"}
            </button>
        )}
        </li>
    );
};

const OrderRow = ({ order, story }) => (
    <ResultRow title={order.title} outcome={OUTCOMES[order.result?.outcome]} line={order.result?.title} changes={<ChangeList changes={order.result?.changes} />} story={order.result ? story : null}
        missing={order.result ? null : <div style={{ color: FAINT, fontSize: "0.74rem", fontStyle: "italic", marginTop: "0.2rem" }}>No event tells what came of it. Give the order again if you still want it.</div>} />
);

export const resultsStyle = { display: "flex", flex: 1, flexDirection: "column", gap: "1.1rem", minHeight: 0, overflowY: "auto", padding: "0.9rem 1.25rem 1.2rem", scrollbarWidth: "thin" };
export const resultsHeading = { color: "rgba(255,255,255,0.92)", fontSize: "0.8rem", fontWeight: 750, margin: "0 0 0.35rem" };
export const RESULT_COLORS = Object.freeze({ better: BETTER, worse: WORSE, plain: PLAIN, part: "#fde047", begun: "#7dd3fc", faint: FAINT });

const selectDecisions = (world) => world?.decisions ?? null;

export const OrderResults = ({ isOpen }) => {
    const actions = useRuntimeState("actions");
    const events = useRuntimeState("events");
    const decisions = useRuntimeState("world", selectDecisions);
    const unseen = useUnseenEventIds();
    const turns = useMemo(
        () => (isOpen ? orderHistory(actions, events, { hidden: unseen, tells: (event, action) => tellsOfOrder(event, action) }) : []),
        [isOpen, actions, events, unseen],
    );
    const stories = useMemo(() => new Map((Array.isArray(events) ? events : []).map((event) => [event?.id, event?.description])), [events]);
    const settled = useMemo(() => [...(decisions ?? [])].reverse(), [decisions]);
    const heading = resultsHeading;
    return (
        <div style={resultsStyle}>
        {!turns.length && !settled.length && (
            <p style={{ color: FAINT, fontSize: "0.8rem", lineHeight: 1.5, margin: 0 }}>Nothing yet. Give an order, move time forward, and what came of it is listed here.</p>
        )}
        {settled.length > 0 && (
            <section>
            <h3 style={heading}>Your decisions</h3>
            <ul style={{ margin: 0, padding: 0 }}>
            {settled.map((entry, index) => (
                <li key={`${entry.id}-${index}`} style={{ borderTop: "1px solid rgba(255,255,255,0.08)", listStyle: "none", padding: "0.65rem 0" }}>
                <div data-no-translate style={{ color: "#fff", fontSize: "0.8rem", fontWeight: 700, lineHeight: 1.4 }}>{entry.title}</div>
                {entry.chosen
                    ? <div data-no-translate style={{ color: "#fde047", fontSize: "0.74rem", fontWeight: 700, marginTop: "0.15rem" }}>{entry.chosen}</div>
                    : <div style={{ color: WORSE, fontSize: "0.74rem", fontWeight: 700, marginTop: "0.15rem" }}>Left undecided</div>}
                <ChangeList changes={entry.changes} />
                </li>
            ))}
            </ul>
            </section>
        )}
        {turns.map((turn) => (
            <section key={turn.round}>
            <h3 style={heading}>{turn.date ? formatGameDateReadable(turn.date, "MMMM YYYY") || turn.date : `Round ${turn.round}`}</h3>
            <ul style={{ margin: 0, padding: 0 }}>
            {turn.orders.map((order) => <OrderRow key={order.id} order={order} story={stories.get(order.result?.eventId)} />)}
            </ul>
            </section>
        ))}
        </div>
    );
};
