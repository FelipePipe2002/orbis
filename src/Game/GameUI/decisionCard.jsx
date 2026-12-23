/*! Open Historia — the decision put to the player © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// What a time skip leaves for the government to settle (runtime/decisions.js):
// who presses for what, and the answers there are, each with what it changes
// the moment it is chosen. On the card of the event it comes from (time.jsx)
// and at the top of the Actions panel (actions.jsx), until it is answered.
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
    all: { text: "gets what it asks", color: "#86efac" }, part: { text: "gets a part of it", color: "#fde047" }, nothing: { text: "gets nothing, and may leave", color: "#fca5a5" },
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
        <section data-decision={decision.id} aria-label="Your decision" style={{ background: "rgba(250,204,21,0.06)", border: "1px solid rgba(250,204,21,0.4)", borderRadius: "12px", display: "grid", flexShrink: 0, gap: "0.55rem", padding: "0.75rem 0.85rem" }}>
        <div>
        <div style={{ color: "#fde047", fontSize: "0.72rem", fontWeight: 800 }}>Your decision</div>
        <div data-no-translate style={{ color: "#fff", fontSize: "0.88rem", fontWeight: 750, lineHeight: 1.35, marginTop: "0.15rem" }}>{decision.title}</div>
        <div data-no-translate style={{ color: "rgba(255,255,255,0.72)", fontSize: "0.76rem", lineHeight: 1.5, marginTop: "0.25rem" }}>{decision.text}</div>
        </div>
        {decision.options.map((option) => (
            <button
            key={option.id}
            type="button"
            className="oh-tap-row"
            disabled={Boolean(choosing) || turnRunning}
            title={turnRunning ? TURN_RUNNING_NOTE : undefined}
            onClick={() => choose(option.id)}
            style={{ background: "rgba(0,0,0,0.22)", border: "1px solid rgba(255,255,255,0.16)", borderRadius: "10px", color: "#fff", cursor: choosing || turnRunning ? "default" : "pointer", display: "block", fontFamily: "inherit", opacity: choosing && choosing !== option.id ? 0.5 : 1, padding: "0.6rem 0.7rem", textAlign: "left", width: "100%" }}
            >
            <span data-no-translate style={{ display: "block", fontSize: "0.8rem", fontWeight: 750 }}>{option.label}</span>
            <span data-no-translate style={{ color: "rgba(255,255,255,0.65)", display: "block", fontSize: "0.74rem", lineHeight: 1.45, marginTop: "0.15rem" }}>{option.text}</span>
            <ChangeList changes={changes.get(option.id)} />
            {decision.forceName && option.meets && (
                <span data-decision-meets={option.meets} style={{ color: MEETS_TOLD[option.meets].color, display: "block", fontSize: "0.72rem", fontWeight: 700, marginTop: "0.25rem" }}>
                <span data-no-translate>{decision.forceName}</span>{": "}<span>{MEETS_TOLD[option.meets].text}</span>
                </span>
            )}
            </button>
        ))}
        {error && <div role="alert" style={{ color: "#fdba74", fontSize: "0.72rem" }}>{error}</div>}
        <div style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.7rem", lineHeight: 1.45 }}>Your choice counts at once, and the next time skip tells what came of it. If time moves on without one, stability falls.</div>
        </section>
    );
};
