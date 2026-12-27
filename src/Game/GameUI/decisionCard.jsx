/*! Open Historia — the decision put to the player © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// What a time skip leaves for the government to settle (runtime/decisions.js):
// who presses for what, and the answers there are, each with what it changes
// the moment it is chosen. On the card of the event it comes from (time.jsx)
// and at the top of the Actions panel (actions.jsx), until it is answered.
import { Label, Meta, Row, Section } from "./orbis/parts.jsx";
import "./events.css";
import React, { useMemo, useState } from "react";
import { chooseOption } from "../../runtime/decisions.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { takeDecision } from "../AI/gameplayLazy.js";
import { TURN_RUNNING_NOTE } from "../AI/simulationStatus.js";
import { ChangeList } from "./orderResults.jsx";
import { useTurnRunning } from "./useTurnRunning.js";
import { useUnseenEventIds } from "./useUnseenEvents.js";

// What it means to the party that presses for it (runtime/homePolitics.js MEETS).
const MEETS_TOLD = Object.freeze({
    all: { text: "gets what it asks" }, part: { text: "gets a part of it" }, nothing: { text: "gets nothing, and may leave" },
});
const selectWorld = (world) => world;
const selectCountry = (game) => game?.country ?? "";
const selectDecision = (world) => world?.decision ?? null;

// The decision that is open, once the event it comes from has been shown.
export const useOpenDecision = () => {
    const decision = useRuntimeState("world", selectDecision);
    const unseen = useUnseenEventIds();
    return decision && !(decision.eventId && unseen.has(decision.eventId)) ? decision : null;
};

export const DecisionCard = ({ decision }) => {
    const world = useRuntimeState("world", selectWorld);
    const country = useRuntimeState("game", selectCountry);
    const turnRunning = useTurnRunning(true);
    const [choosing, setChoosing] = useState("");
    const [error, setError] = useState("");
    // What each would change now, worked out as choosing it does.
    const changes = useMemo(() => new Map((decision?.options ?? []).map((option) => [
        option.id, chooseOption(world, option.id, { country, moveSupport: (current) => current })?.record.changes ?? [],
    ])), [decision, world, country]);
    if (!decision) return null;
    const choose = async (id) => {
        if (choosing || turnRunning) return;
        setChoosing(id);
        setError("");
        try {
            await takeDecision(id);
        } catch (failure) {
            console.warn("[decision] the choice could not be saved.", failure);
            setError("The decision could not be saved. Try again.");
        } finally {
            setChoosing("");
        }
    };
    return (
        <Section className="dispatch-decision" data-decision={decision.id} aria-label="Your decision">
            <Label>Your decision</Label>
            <strong data-no-translate>{decision.title}</strong>
            <div data-no-translate>{decision.text}</div>
            {decision.options.map(option => (
                <Row key={option.id} data-guide-control="time-decide" disabled={Boolean(choosing) || turnRunning}
                    title={turnRunning ? TURN_RUNNING_NOTE : undefined} onClick={() => choose(option.id)}>
                    <strong data-no-translate>{option.label}</strong>
                    <span data-no-translate>{option.text}</span>
                    <ChangeList changes={changes.get(option.id)} />
                    {decision.forceName && option.meets && (
                        <span data-decision-meets={option.meets}>
                            <span data-no-translate>{decision.forceName}</span>{": "}<span>{MEETS_TOLD[option.meets].text}</span>
                        </span>
                    )}
                </Row>
            ))}
            {error && <div role="alert">{error}</div>}
            <Meta>Your choice counts at once, and the next time skip tells what came of it. If time moves on without one, stability falls.</Meta>
        </Section>
    );
};
