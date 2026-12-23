/*! Open Historia — the long stories, in the Events panel © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The third way to read the Events panel (time.jsx): not one turn, but the
// matters that run across them. Each is what it is about, the question still
// open, where it stands, and the events that told it, down a line. What may be
// shown is storylineView.js's to say.
import React, { useMemo, useState } from "react";
import { readableStorylines } from "./storylineView.js";
import { SHOW_EVENT_ON_TIMELINE, findTurnIndexOfEvent } from "./turnReveal.js";

const STATUS = {
    tense: { label: "Tense", tone: "#fca5a5" },
    open: { label: "Under way", tone: "var(--oh-ui-text, #fde68a)" },
    easing: { label: "Easing", tone: "#86efac" },
    quiet: { label: "Quiet", tone: "rgba(255,255,255,0.6)" },
    settled: { label: "Settled", tone: "rgba(255,255,255,0.6)" },
};
// As many steps as show where a story comes from; the rest on asking.
const STEPS_SHOWN = 4;

const plainButton = { background: "none", border: "none", color: "inherit", cursor: "pointer", font: "inherit", padding: 0, textAlign: "left" };

const showEvent = (eventId) => window.dispatchEvent(new CustomEvent(SHOW_EVENT_ON_TIMELINE, { detail: { eventId } }));

// The model writes in the player's language: the interface translator leaves
// its words alone (data-no-translate).
const Storyline = ({ story, history, formatDate }) => {
    const [all, setAll] = useState(false);
    const settled = story.status === "settled";
    const steps = all ? story.steps : story.steps.slice(0, STEPS_SHOWN);
    const rest = story.steps.length - steps.length;
    return (
        <article aria-label={story.title} style={{ borderTop: "1px solid var(--oh-ui-line, rgba(255,255,255,0.1))", display: "grid", gap: "0.5rem", opacity: settled ? 0.75 : 1, padding: "0.95rem 0 1.05rem" }}>
        <div style={{ alignItems: "baseline", display: "flex", gap: "0.75rem", justifyContent: "space-between" }}>
        <h3 data-no-translate style={{ color: "rgba(255,255,255,0.97)", fontSize: "1.05rem", fontWeight: 720, lineHeight: 1.3, margin: 0, textWrap: "pretty" }}>{story.title}</h3>
        <span style={{ color: STATUS[story.status].tone, flexShrink: 0, fontSize: "0.76rem", fontWeight: 700 }}>{STATUS[story.status].label}</span>
        </div>
        {story.countries.length > 0 && <div data-no-translate style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.78rem", lineHeight: 1.45 }}>{story.countries.join(" · ")}</div>}
        {story.question && !settled && <p data-no-translate style={{ color: "rgba(255,255,255,0.95)", fontSize: "0.92rem", fontStyle: "italic", lineHeight: 1.5, margin: 0 }}>{story.question}</p>}
        {story.state && <p data-no-translate style={{ color: "rgba(236,236,239,0.84)", fontSize: "0.86rem", lineHeight: 1.58, margin: 0 }}>{story.state}</p>}
        {story.unread > 0 && <p style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.8rem", lineHeight: 1.5, margin: 0 }}>It moved in events you have not read yet.</p>}
        <ol style={{ borderLeft: "2px solid var(--oh-ui-line, rgba(255,255,255,0.16))", display: "grid", gap: "0.15rem", listStyle: "none", margin: "0.2rem 0 0 0.3rem", padding: 0 }}>
        {steps.map((step) => {
            const row = (
                <>
                <span style={{ color: "rgba(255,255,255,0.58)", display: "block", fontSize: "0.72rem", fontVariantNumeric: "tabular-nums" }}>{formatDate(step.date)}</span>
                <span data-no-translate style={{ color: "rgba(236,236,239,0.9)", display: "block", fontSize: "0.83rem", lineHeight: 1.4 }}>{step.title}</span>
                </>
            );
            // Only the kept turns can be reread (turnReveal.js); older events are told by their headline.
            return (
                <li key={step.id} style={{ padding: "0.25rem 0 0.25rem 0.85rem" }}>
                {findTurnIndexOfEvent(history, step.id) >= 0
                    ? <button type="button" className="oh-tap-row" onClick={() => showEvent(step.id)} title="Read this event" style={{ ...plainButton, display: "block", width: "100%" }}>{row}</button>
                    : row}
                </li>
            );
        })}
        </ol>
        {(rest > 0 || all) && story.steps.length > STEPS_SHOWN && (
            <button type="button" className="oh-tap-row" aria-expanded={all} onClick={() => setAll(!all)} style={{ ...plainButton, color: "rgba(255,255,255,0.72)", fontSize: "0.78rem", justifySelf: "start", textDecoration: "underline", textUnderlineOffset: "0.2em" }}>
            {all ? "Show fewer events" : `Show ${rest} earlier`}
            </button>
        )}
        </article>
    );
};

export const StorylinesList = ({ storylines, events, history, unseen, formatDate }) => {
    const stories = useMemo(() => readableStorylines(storylines, events, { unseen }), [storylines, events, unseen]);
    if (!stories.length) {
        return (
            <p style={{ color: "rgba(255,255,255,0.66)", fontSize: "0.86rem", lineHeight: 1.6, margin: 0 }}>
            No long stories yet. One begins when an event starts something that takes months to settle: a dispute, a crisis, a hard negotiation.
            </p>
        );
    }
    const running = stories.filter((story) => story.status !== "settled");
    const settled = stories.filter((story) => story.status === "settled");
    return (
        <div>
        {running.map((story) => <Storyline key={story.id} story={story} history={history} formatDate={formatDate} />)}
        {settled.length > 0 && <h2 style={{ color: "rgba(255,255,255,0.7)", fontSize: "0.82rem", fontWeight: 700, margin: "0.9rem 0 0.6rem" }}>Settled</h2>}
        {settled.map((story) => <Storyline key={story.id} story={story} history={history} formatDate={formatDate} />)}
        </div>
    );
};
