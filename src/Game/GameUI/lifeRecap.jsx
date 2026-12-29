/*! Orbis — the last page and the next plans, AGPL-3.0-or-later (see LICENSE). */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PLANS_MOST } from "../../runtime/person.js";
import { getLibraryState } from "../../runtime/library.js";
import { assertNoTurnRunning } from "../AI/simulationStatus.js";
import { suggestNextPlans } from "../AI/gameplayLazy.js";
import { Button, Label, Meta, Section } from "./orbis/parts.jsx";
import { mutateWorldState } from "../../runtime/gameState.js";
import { LET_TIME_PASS, openLife } from "./life.jsx";
import { DoNotForget } from "./lifeComing.jsx";
import { planId } from "./planDraft.js";
import { nextPlanContext, queueNext, queuedAlready, recapOf } from "./lifeRecap.js";

function Summary({ changes }) {
    if (!changes.length) return null;
    return <Section>
        <Label>What changed</Label>
        <dl>{changes.map(({ label, before, after, reason }, index) => (
            <div key={index}>
                <dt>{label}</dt>
                {before === "—" || after === "—" ? <dd>
                    <strong className={after === "—" ? "recap-out" : "recap-in"}>{after === "—" ? "Removed" : "Added"}</strong>{" "}
                    <span data-no-translate>{after === "—" ? before : after}</span>
                </dd> : <dd data-no-translate><span>{before}</span> → {after}</dd>}
                {reason && <dd className="recap-reason">
                    <strong>{reason.up ? "Closer:" : "Colder:"}</strong>{" "}
                    <span data-no-translate>{reason.text}</span>
                </dd>}
            </div>
        ))}</dl>
    </Section>;
}

// Stay mounted while the player reads the pages. Only a local, unmetered
// configuration may prepare ideas in the background.
export function LifeRecap(props) {
    // A revised or cleared goal makes both cached and pending ideas stale.
    // Remounting also cancels the old request without replacing the queue.
    return <Recap key={props.saved.goal ?? ""} {...props} />;
}

function Recap({ last, saved, person, date, round, show, active, plan, disabled }) {
    const changes = useMemo(() => recapOf(last, saved, round, date), [last, saved, round, date]);
    const [ideas, setIdeas] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(false);
    const controller = useRef(null);
    const full = person.plans.length >= PLANS_MOST;
    const campaign = getLibraryState()?.activeGameId;
    const ask = useCallback(async automatic => {
        if (controller.current || full) return;
        const request = new AbortController();
        controller.current = request;
        setBusy(true);
        setError(false);
        try {
            const suggestions = await suggestNextPlans({ person: nextPlanContext(saved, date), date, automatic, signal: request.signal });
            if (!request.signal.aborted) {
                setIdeas(suggestions);
                if (!suggestions.length && !automatic) setError(true);
            }
        } catch (failure) {
            if (!request.signal.aborted) {
                console.warn("[life] No suggestions for the next days.", failure);
                setIdeas([]);
                setError(!automatic);
            }
        } finally {
            if (request === controller.current) {
                controller.current = null;
                setBusy(false);
            }
        }
    }, [date, full, saved]);
    useEffect(() => {
        if (active && !full && !ideas) void ask(true);
    }, [active, full, ideas, ask]);
    useEffect(() => {
        return () => {
            if (controller.current) setBusy(false);
            controller.current?.abort();
            controller.current = null;
        };
    }, [active, full]);
    const choose = async text => {
        setBusy(true);
        setError(false);
        try {
            await mutateWorldState(world => {
                const now = world?.person;
                assertNoTurnRunning();
                if (campaign !== getLibraryState()?.activeGameId || now?.name !== saved.name || now.goal !== saved.goal) return null;
                const next = queueNext(now, { id: planId(), text });
                return next !== now ? { ...world, person: next } : null;
            });
        } catch (failure) {
            console.warn("[life] The next plan could not be queued.", failure);
            setError(true);
        } finally { setBusy(false); }
    };
    if (!show) return null;
    return <div className="journal-recap">
        <Summary changes={changes} />
        <DoNotForget person={saved} date={date} asked={false} onAll={() => openLife("actions", { tab: "going" })} />
        <Section>
            <Label>The days ahead</Label>
            {full ? <Meta>Your plan list is full. Review it in Actions.</Meta>
                : ideas?.length ? ideas.map(text => {
                    const planned = queuedAlready(person, text);
                    return <button key={text} type="button" data-guide-control="life-recap-plan" className="oh-tap-row oh-life-line"
                        disabled={disabled || busy || planned} onClick={() => choose(text)}>
                        <span aria-hidden="true">{planned ? "✓" : "+"}</span>
                        <span data-no-translate>{text}</span>{planned && <Meta>Planned</Meta>}
                    </button>;
                }) : busy ? <Meta>Thinking of what you could do…</Meta>
                    : <Button data-guide-control="life-plan-ideas" disabled={disabled} onClick={() => ask(false)}>Ask the AI for ideas</Button>}
            {error && <p role="alert">That could not be saved. Try again.</p>}
            <div className="recap-actions">
                {plan}
                <Button data-guide-control="life-plan-time" disabled={disabled} primary onClick={() => window.dispatchEvent(new CustomEvent(LET_TIME_PASS))}>Let time pass</Button>
            </div>
        </Section>
    </div>;
}
