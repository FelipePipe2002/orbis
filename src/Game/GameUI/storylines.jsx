/*! Open Historia — the long stories, in the Events panel © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The third way to read the Events panel (time.jsx): not one turn, but the
// matters that run across them. Each is what it is about, the question still
// open, where it stands, and the events that told it, down a line. What may be
// shown is storylineView.js's to say.
import { Button, Icon, Label, Meta, Row, Section, Tag } from "./orbis/parts.jsx";
import React, { useMemo, useState } from "react";
import { readableStorylines } from "./storylineView.js";
import { SHOW_EVENT_ON_TIMELINE, findTurnIndexOfEvent } from "./turnReveal.js";

const STATUS = {
    tense: { label: "Tense", tone: "risk" },
    open: { label: "Under way", tone: "watch" },
    easing: { label: "Easing", tone: "good" },
    quiet: { label: "Quiet" },
    settled: { label: "Settled" },
};
const STEPS_SHOWN = 4;

const showEvent = (eventId) => window.dispatchEvent(new CustomEvent(SHOW_EVENT_ON_TIMELINE, { detail: { eventId } }));

// The model writes in the player's language: the interface translator leaves
// its words alone (data-no-translate).
const Storyline = ({ story, history, formatDate }) => {
    const [all, setAll] = useState(false);
    const settled = story.status === "settled";
    const steps = all ? story.steps : story.steps.slice(0, STEPS_SHOWN);
    const rest = story.steps.length - steps.length;
    return (
        <Section as="article" aria-label={story.title}>
            <div className="dispatch-line">
                <h3 data-no-translate>{story.title}</h3>
                <Tag tone={STATUS[story.status].tone}>{STATUS[story.status].label}</Tag>
            </div>
            {story.countries.length > 0 && <Meta data-no-translate>{story.countries.join(" · ")}</Meta>}
            {story.question && !settled && <p data-no-translate><em>{story.question}</em></p>}
            {story.state && <p data-no-translate>{story.state}</p>}
            {story.unread > 0 && <Meta as="p">It moved in events you have not read yet.</Meta>}
            <ol>
                {steps.map(step => {
                    const row = (
                        <>
                            <Meta>{formatDate(step.date)}</Meta>
                            <span data-no-translate>{step.title}</span>
                        </>
                    );
                    // Only a kept turn can be reopened. Earlier headlines remain as context.
                    return (
                        <li key={step.id}>
                            {findTurnIndexOfEvent(history, step.id) >= 0
                                ? <Row onClick={() => showEvent(step.id)} title="Read this event">{row}<Icon name="next" /></Row>
                                : <div>{row}</div>}
                        </li>
                    );
                })}
            </ol>
            {story.steps.length > STEPS_SHOWN && (
                <Button quiet aria-expanded={all} onClick={() => setAll(!all)}>
                    {all ? "Show fewer events" : `Show ${rest} earlier`}
                </Button>
            )}
        </Section>
    );
};

export const StorylinesList = ({ storylines, events, history, unseen, formatDate }) => {
    const stories = useMemo(() => readableStorylines(storylines, events, { unseen }), [storylines, events, unseen]);
    if (!stories.length) {
        return (
            <p>
                No long stories yet. Some events will start a story that takes months to settle.
            </p>
        );
    }
    const running = stories.filter((story) => story.status !== "settled");
    const settled = stories.filter((story) => story.status === "settled");
    return (
        <div className="dispatch-threads">
        {running.map((story) => <Storyline key={story.id} story={story} history={history} formatDate={formatDate} />)}
        {settled.length > 0 && <Label>Settled</Label>}
        {settled.map((story) => <Storyline key={story.id} story={story} history={history} formatDate={formatDate} />)}
        </div>
    );
};
