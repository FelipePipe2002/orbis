/*! Open Historia — the Results tab: what came of the player's orders © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The orders the time skips have answered, by turn (runtime/orderResults.js):
// how each went, the event that tells of it, and what it changed. A tab of the
// Actions panel (actions.jsx). Reads only what the save holds; no request.
import { Button, Paper, Prose } from "./orbis/parts.jsx";
import React, { useMemo, useState } from "react";
import { SHEET_FIGURES, orderHistory } from "../../runtime/orderResults.js";
import { formatGameDateReadable } from "../../runtime/gameDates.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { tellsOfOrder } from "../AI/localPlayerEvents.js";
import { useUnseenEventIds } from "./useUnseenEvents.js";

const BETTER = "var(--orb-good)";
const WORSE = "var(--orb-risk)";
const PLAIN = "var(--orb-text)";
const FAINT = "var(--orb-muted)";

const OUTCOMES = {
    done: { label: "Carried out", color: BETTER },
    part: { label: "Carried out in part", color: "var(--orb-brass-bright)" },
    begun: { label: "Begun, and goes on", color: "var(--orb-info)" },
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
                <span role="listitem" key={`${change.kind}-${change.what}-${index}`} style={{ color: PLAIN, fontSize: "var(--orb-small)", lineHeight: 1.5 }}>
                <span>{label}</span>{" "}
                {name && <span data-no-translate style={{ color: "var(--orb-text)" }}>{name}</span>}{name && numbers ? " " : ""}
                {numbers && <span data-no-translate style={{ color: way > 0 ? BETTER : way < 0 ? WORSE : "var(--orb-text)", fontVariantNumeric: "tabular-nums", fontWeight: 700 }}>{numbers}</span>}
                </span>
            );
        })}
        </span>
    );
};

const ORDER_LINES = 2;

// What came of one order: `outcome` { label, color }, the line that tells of it, what it changed, and its story.
export const ResultRow = ({ open, onToggle, title, outcome = null, line = "", changes = null, story = null, missing = null }) => {
    const long = Boolean(story) || title.length > 110;
    return (
        <li style={{ borderTop: "1px solid var(--orb-line-soft)", listStyle: "none", padding: "0.65rem 0" }}>
        <div data-no-translate style={{ color: "var(--orb-text)", display: open ? "block" : "-webkit-box", fontSize: "var(--orb-base)", fontWeight: 600, lineHeight: 1.4, overflow: "hidden", overflowWrap: "anywhere", WebkitBoxOrient: "vertical", WebkitLineClamp: ORDER_LINES }}>{title}</div>
        {missing ?? (
            <>
            {outcome && <div style={{ color: outcome.color, fontSize: "var(--orb-base)", fontWeight: 600, marginTop: "0.2rem" }}>{outcome.label}</div>}
            <div data-no-translate style={{ color: "var(--orb-text)", fontSize: "var(--orb-small)", lineHeight: 1.45, marginTop: "0.15rem" }}>{line}</div>
            {changes}
            {open && story && <Paper className="order-story"><Prose data-no-translate>{story}</Prose></Paper>}
            </>
        )}
        {long && (
            <Button quiet aria-expanded={open} data-guide-control="shared-outcome" onClick={onToggle}>
            {open ? "Show less" : story ? "Read the story" : "Read the whole order"}
            </Button>
        )}
        </li>
    );
};

const OrderRow = ({ order, story, open, onToggle }) => (
    <ResultRow open={open} onToggle={onToggle} title={order.title || order.text} outcome={OUTCOMES[order.result?.outcome]} line={order.result?.title} changes={<ChangeList changes={order.result?.changes} />} story={order.result ? story : null}
        missing={order.result ? null : <div style={{ color: FAINT, fontSize: "var(--orb-small)", fontStyle: "italic", marginTop: "0.2rem" }}>No event tells what came of it. Give the order again if you still want it.</div>} />
);

export const resultsStyle = { display: "flex", flex: 1, flexDirection: "column", gap: "1.1rem", minHeight: 0, overflowY: "auto", padding: "0.9rem 1.25rem 1.2rem", scrollbarWidth: "thin" };
export const resultsHeading = { color: "var(--orb-brass-lit)", font: "600 var(--orb-small)/1.4 var(--orb-display)", textTransform: "uppercase", letterSpacing: ".08em", margin: "0 0 var(--orb-2)" };
export const RESULT_COLORS = Object.freeze({ better: BETTER, worse: WORSE, plain: PLAIN, part: "var(--orb-watch)", begun: "var(--orb-info)", faint: FAINT });

const selectDecisions = (world) => world?.decisions ?? null;

export const OrderResults = ({ isOpen }) => {
    const [reading, setReading] = useState(null);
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
            <p style={{ color: FAINT, fontSize: "var(--orb-small)", lineHeight: 1.5, margin: 0 }}>Nothing yet. Give an order, move time forward, and what came of it is listed here.</p>
        )}
        {settled.length > 0 && (
            <section>
            <h3 style={heading}>Your decisions</h3>
            <ul style={{ margin: 0, padding: 0 }}>
            {settled.map((entry, index) => (
                <li key={`${entry.id}-${index}`} style={{ borderTop: "1px solid var(--orb-line-soft)", listStyle: "none", padding: "0.65rem 0" }}>
                <div data-no-translate style={{ color: "var(--orb-text)", fontSize: "var(--orb-base)", fontWeight: 600, lineHeight: 1.4 }}>{entry.title}</div>
                {entry.chosen
                    ? <div data-no-translate style={{ color: "var(--orb-brass-bright)", fontSize: "var(--orb-base)", fontWeight: 600, marginTop: "0.15rem" }}>{entry.chosen}</div>
                    : <div style={{ color: WORSE, fontSize: "var(--orb-base)", fontWeight: 600, marginTop: "0.15rem" }}>Left undecided</div>}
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
            {turn.orders.map((order) => <OrderRow key={order.id} order={order} open={reading === order.id} onToggle={() => setReading(reading === order.id ? null : order.id)} story={stories.get(order.result?.eventId)} />)}
            </ul>
            </section>
        ))}
        </div>
    );
};
