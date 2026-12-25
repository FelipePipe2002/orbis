/*! Open Historia — interactive events © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// An interactive event: a moment of the campaign played out as a scene, beat by
// beat, then written into the record as one event. The player does not start
// one. Now and then a time skip offers one of its own events for it
// (runtime/interactiveOffer.js); the event's card says so (time.jsx), and this
// panel opens on the offer. The player plays it out, with an angle of their own
// if they like, or lets it pass; picks or writes each move; may take a move
// back; and ends the scene or sets it aside. Time stands still while a scene is
// in progress (gameplay.js refuses a skip).
//
// Costs, said beside the buttons that spend them: playing an offer out is one
// AI request and each move one more. Ending the scene yourself is one more; a
// scene that reaches its own end is usually written up by its last move at no
// extra cost (gameplay.js resolveInteractiveScene). Letting an offer pass,
// taking a move back and setting a scene aside cost nothing.
import React, { useEffect, useRef, useState } from "react";
import Markdown, { MarkdownStyleInjector } from "./markdown.jsx";
import { Dialog } from "./orbis/Dialog.jsx";
import { Button, Icon, Label, Meta, Paper, Prose, Row, Scroll, Section, Write } from "./orbis/parts.jsx";
import "./interactive.css";
import { useTouchPrimary } from "../../runtime/mobileUi.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { isStillOpen, offeredEvent } from "../../runtime/interactiveOffer.js";
import { formatGameDateReadable, isGameDate } from "../../runtime/gameDates.js";
import { canRewindInteractiveTo, interactiveChoiceTexts, isSceneInProgress } from "../AI/interactiveRewind.js";
import { advanceActiveInteractive, createInteractive, declineInteractiveOffer, endActiveInteractive, rewindActiveInteractive, setAsideActiveInteractive } from "../AI/gameplayLazy.js";
import { useUnseenEventIds } from "./useUnseenEvents.js";

// A scene the player never took up (one a time skip proposed, before skips
// stopped proposing them) is no scene here: the next skip clears it.
const selectScene = (world) => (isSceneInProgress(world?.activeInteractive) ? world.activeInteractive : null);
const selectOffer = (world) => world?.interactiveOffer ?? null;

export const InteractivePanel = ({ open = true, onClose, onOpenTimeline }) => {
    const scene = useRuntimeState("world", selectScene);
    const offer = useRuntimeState("world", selectOffer);
    const events = useRuntimeState("events");
    const unseen = useUnseenEventIds();
    const [angle, setAngle] = useState("");
    const [move, setMove] = useState("");
    const [busy, setBusy] = useState("");
    const [error, setError] = useState("");
    const [finished, setFinished] = useState(null); // { title } of a scene just written into the record
    // Setting a scene aside throws away every move played in it, and each was a
    // request, so once there is a move it takes two presses (as deleting a chat
    // or abandoning a project does). The blur that disarms it with a mouse never
    // comes on a phone, so there the question lapses after four seconds.
    const [confirmingAside, setConfirmingAside] = useState(false);
    const touch = useTouchPrimary();
    useEffect(() => {
        if (!confirmingAside || !touch) return undefined;
        const timer = setTimeout(() => setConfirmingAside(false), 4000);
        return () => clearTimeout(timer);
    }, [confirmingAside, touch]);

    const choices = interactiveChoiceTexts(scene?.choices);
    const beats = Array.isArray(scene?.history) ? scene.history : [];
    const offered = offeredEvent({ offer, events, sceneInProgress: Boolean(scene) });
    // An offer is shown once the reveal has reached its event; the scene starts
    // from what the player has seen, so the rest of the reveal comes first.
    const offerShown = offered && !unseen.has(offered.id) ? offered : null;
    const revealing = unseen.size > 0;

    // One engine call at a time; its errors are the panel's to show.
    const run = async (label, work) => {
        if (busy) return null;
        setBusy(label);
        setError("");
        try {
            return await work();
        } catch (failure) {
            setError(String(failure?.message || failure));
            return null;
        } finally {
            setBusy("");
        }
    };

    const begin = () => run("Writing the scene…", async () => {
        setFinished(null);
        await createInteractive({ eventId: offerShown?.id, angle });
        setAngle("");
    });
    const letPass = () => run("Letting it pass…", async () => {
        await declineInteractiveOffer();
        onClose?.();
    });
    // A move: one of the offered choices, or the player's own words. When the
    // scene resolves, it is written into the record and closes.
    const play = (text) => run("Playing the move…", async () => {
        const wording = String(text ?? "").trim();
        if (!wording) return;
        const title = scene?.title || "";
        const result = await advanceActiveInteractive(wording);
        setMove("");
        if (result && !result.interactive) setFinished({ title: result.events?.at?.(-1)?.title || title });
    });
    const takeBack = (index) => run("Taking the move back…", () => rewindActiveInteractive({ beatIndex: index }));
    const end = () => run("Writing the scene into the record…", async () => {
        const title = scene?.title || "";
        const result = await endActiveInteractive();
        if (result?.resolved) setFinished({ title: result.events?.at?.(-1)?.title || title });
    });
    const setAside = () => {
        if (beats.length > 0 && !confirmingAside) {
            setConfirmingAside(true);
            return null;
        }
        setConfirmingAside(false);
        return run("Setting the scene aside…", () => setAsideActiveInteractive());
    };

    const endOfStory = useRef(null);
    useEffect(() => {
        if (open && beats.length) endOfStory.current?.scrollIntoView({ block: "nearest" });
    }, [open, beats.length]);

    if (!open) return null;
    const idle = !busy;

    return (
        <Dialog title="Interactive event" icon="book" className="scene-dialog" onClose={onClose} closeLabel="Leave"
            closeHint="Close — a scene in progress stays where it is, and an offer stays until the next time skip">
            {finished ? (
                <div className="scene-state" role="status">
                    <strong data-no-translate>{finished.title}</strong>
                    <span>The scene is over and written into the record.</span>
                    {typeof onOpenTimeline === "function" && <Button onClick={onOpenTimeline}>See it on the timeline</Button>}
                </div>
            ) : scene ? (
                <div className="scene-layout">
                    <Scroll className="scene-reading" tabIndex={0}>
                        <Paper>
                            <h3 data-no-translate>{scene.title || "Untitled scene"}</h3>
                            {scene.request && <Meta as="div"><span>Your angle</span> · <span data-no-translate>{scene.request}</span></Meta>}
                            <hr />
                            <Prose>
                                {scene.premise && <p data-no-translate>{scene.premise}</p>}
                                {!beats.length && scene.opening && scene.opening !== scene.premise && <p data-no-translate>{scene.opening}</p>}
                                {beats.map((beat, index) => (
                                    <section key={index} className="scene-beat">
                                        <div>
                                            <em data-no-translate>{beat.choice}</em>
                                            {canRewindInteractiveTo(scene, index) && (
                                                <Button quiet onClick={() => takeBack(index)} disabled={!idle}
                                                    title="Return the scene to just before this move — free. Choosing again is one request.">
                                                    <Icon name="undo" />Take back
                                                </Button>
                                            )}
                                        </div>
                                        {beat.summary && <p data-no-translate>{beat.summary}</p>}
                                    </section>
                                ))}
                                <div ref={endOfStory} />
                            </Prose>
                        </Paper>
                    </Scroll>
                    <Scroll className="scene-options">
                        <Section>
                            <Label>Your move</Label>
                            {choices.map(choice => (
                                <Row key={choice} onClick={() => play(choice)} disabled={!idle}>
                                    <span data-no-translate>{choice}</span><Icon name="next" />
                                </Row>
                            ))}
                            <Write aria-label="Write your own move" rows={3} value={move} disabled={!idle}
                                onChange={event => setMove(event.target.value)}
                                onKeyDown={event => {
                                    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
                                    event.preventDefault();
                                    play(move);
                                }}
                                placeholder="Or write your own move…" />
                            <Button primary onClick={() => play(move)} disabled={!idle || !move.trim()}>Play</Button>
                            <Meta>Each move is one AI request. The scene ends when it reaches its outcome, or when you end it.</Meta>
                        </Section>
                        <Section>
                            <div className="scene-actions">
                                <Button onClick={end} disabled={!idle || !beats.length}
                                    title={beats.length ? "Write what has happened into the record — one request" : "Play a move first. There is nothing to record yet."}>
                                    End the scene
                                </Button>
                                <Button onClick={setAside} risk={confirmingAside} quiet={!confirmingAside}
                                    onBlur={() => setConfirmingAside(false)} disabled={!idle}
                                    title={confirmingAside ? "Press again to discard every move in the scene" : "Close the scene without writing anything — free"}>
                                    {!confirmingAside ? "Set aside" : beats.length === 1
                                        ? "You've played 1 move — set it aside anyway?"
                                        : `You've played ${beats.length} moves — set it aside anyway?`}
                                </Button>
                            </div>
                            <Meta>Ending writes the scene into the record (one request). Setting it aside keeps nothing.</Meta>
                        </Section>
                    </Scroll>
                </div>
            ) : offerShown ? (
                <div className="scene-layout">
                    <Scroll className="scene-reading" tabIndex={0}>
                        <Paper>
                            <h3 data-no-translate>{offerShown.title}</h3>
                            {offerShown.date && <Meta>{isGameDate(offerShown.date) ? formatGameDateReadable(offerShown.date, "MMMM Do, YYYY") : offerShown.date}</Meta>}
                            {offerShown.description && <><hr /><MarkdownStyleInjector /><Prose><Markdown bare className="timeline-markdown" written>{offerShown.description}</Markdown></Prose></>}
                        </Paper>
                    </Scroll>
                    <Scroll className="scene-options">
                        <div>{!offer?.asked ? "The last time skip offers this moment to be played out" : isStillOpen(offerShown) ? "You step into this moment. What you do there decides how it ends." : "You step into this moment as its consequences reach you."}</div>
                        <Label as="label" htmlFor="interactive-angle">Your angle <Meta>(optional)</Meta></Label>
                        <Write id="interactive-angle" rows={4} value={angle} disabled={!idle}
                            onChange={event => setAngle(event.target.value)}
                            placeholder="Who you are in the room, what you are after…" />
                        {revealing && <div role="status">Finish revealing the last time skip before starting this scene.</div>}
                        <Button primary onClick={begin} disabled={!idle || revealing}>Play it out</Button>
                        <Button quiet onClick={letPass} disabled={!idle} title="Let the moment pass as it happened — free">Let it pass</Button>
                        <Meta>Starting costs one AI request. Each move costs one more. Ending the scene yourself costs one request. Letting it pass is free.</Meta>
                    </Scroll>
                </div>
            ) : (
                <div className="scene-state">Nothing is being played out. Press "Step into this moment" under any event of your own from the last time skip.</div>
            )}
            {busy && <div className="scene-state" role="status">{busy}</div>}
            {error && <div className="scene-state" role="alert">{error}</div>}
        </Dialog>
    );
};

export default InteractivePanel;
