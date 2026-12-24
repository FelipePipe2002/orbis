/*! Open Historia — talking with the people one knows © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// The diplomacy chat of a person: the same window, list, head, bubbles and box
// (chat.jsx), with people for countries. What is theirs alone is added here:
// what somebody is to them, who waits for an answer, words that are deeds, and
// a talk that can be begun anew. AI/personTalk.js answers.
import React, { useEffect, useRef, useState } from "react";
import { PanelCorner, usePanelSize } from "./panelResize.jsx";
import { useTouchPrimary } from "../../runtime/mobileUi.js";
import { isFar } from "../../runtime/lifeWorld.js";
import { normalizePerson, whatTheyAre, withTalkBegunAnew } from "../../runtime/person.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { learntOn } from "../../runtime/lore.js";
import { suggestLines, talkWith } from "../AI/gameplayLazy.js";
import { BarTool, ChatDateSeparator, ChatGroupHeader, Composer, ComposerNote, ConversationBar, FilterPill, MessageBubble, RetryIcon, ThreadRow, TypingBubble, WorkspaceHeader, chatPanelStyle, composerFootStyle, formatChatDateLabel, threadStyle, wordingCardStyle } from "./chat.jsx";
import { Face, Launcher, Words, changePerson, faceColor, feelingTold, selectDate, selectLife, useGifts, useLife, useLifeOpened } from "./life.jsx";

const plainWords = (value) => String(value ?? "").replace(/[*{}]/g, "").replace(/\s+/g, " ").trim();

const Row = ({ one, asks, onOpen }) => {
    const [hovered, setHovered] = useState(false);
    const last = one.talk.at(-1);
    return (
        <div data-life-contact={one.name} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} style={{ position: "relative" }}>
        <ThreadRow plain hovered={hovered} unread={asks} room="2rem" onClick={onOpen} face={<Face name={one.name} />} title={one.name} marked={asks}
            meta={asks ? "Asks you" : <span data-no-translate>{whatTheyAre(one)}</span>} preview={last ? `${last.me ? "› " : ""}${plainWords(last.text)}` : whatTheyAre(one)} />
        <span aria-hidden="true" style={{ color: "rgba(255,255,255,.2)", fontSize: "1rem", lineHeight: 1, position: "absolute", right: ".72rem", top: "50%", transform: "translateY(-50%)" }}>›</span>
        </div>
    );
};

// Talking with somebody they know: it takes no time, and is remembered.
const Talk = ({ person, one, disabled, isTouch, onBack }) => {
    const [draft, setDraft] = useState("");
    const [said, setSaid] = useState("");
    const [lines, setLines] = useState([]);
    const [thinking, setThinking] = useState(false);
    // Pressed once, it asks; pressed again, the talk is begun anew.
    const [sure, setSure] = useState(false);
    const [error, setError] = useState("");
    const box = useRef(null);
    const end = useRef(null);
    const today = useRuntimeState("game", selectDate);
    const life = useRuntimeState("world", selectLife);
    const talkedToday = one.talk.findLast((line) => line.me)?.date === today;
    const working = Boolean(said) || thinking;
    // (Asked in a scene, it was in no line of the talk: "ASKS YOU", and nothing to be seen.)
    const asking = person.asks.findLast((ask) => ask.who === one.name)?.text ?? "";
    const waits = asking && !one.talk.slice(-6).some((line) => !line.me && line.text.includes(asking.slice(0, 40))) ? asking : "";
    const learnt = learntOn(person, one.name, today);
    useEffect(() => { end.current?.scrollIntoView({ block: "nearest" }); }, [one.talk.length, said, lines.length]);
    useEffect(() => {
        const field = box.current;
        if (!field) return;
        field.style.height = "auto";
        field.style.height = `${Math.min(field.scrollHeight + field.offsetHeight - field.clientHeight, 192)}px`;
    }, [draft]);
    const send = async () => {
        const words = draft.trim();
        if (!words || working || disabled) return;
        setSaid(words);
        setDraft("");
        setLines([]);
        setError("");
        try { await talkWith({ who: one.name, said: words }); } catch (failure) {
            setDraft(words);
            setError(failure?.message || "They did not answer. Try again.");
        } finally {
            setSaid("");
            box.current?.focus();
        }
    };
    const suggest = async () => {
        if (working || disabled) return;
        setThinking(true);
        setError("");
        try { setLines(await suggestLines({ who: one.name })); } catch (failure) { setError(failure?.message || "The AI had nothing to suggest."); } finally { setThinking(false); }
    };
    const beginAnew = async () => {
        if (!sure) { setSure(true); return; }
        setSure(false);
        setError("");
        try { await changePerson((now) => withTalkBegunAnew(normalizePerson(now), one.name)); } catch (failure) {
            console.warn("[life] the talk could not be begun anew.", failure);
            setError("That could not be saved. Try again.");
        }
    };
    const face = <Face name={one.name} size="1.05rem" />;
    // (Somebody who is not where they are is written to: runtime/lifeWorld.js.)
    const byLetter = life && isFar(life, person, one, today) ? life.letters : "";
    return (
        <>
        <ConversationBar backLabel="Back to conversations" onBack={onBack} isTouch={isTouch} face={<Face name={one.name} size="1.9rem" />}
            tools={talkedToday && <BarTool title="What was said and agreed today is forgotten" disabled={working || disabled} onBlur={() => setSure(false)} onClick={beginAnew}><RetryIcon /> {sure ? "Forget what was said today?" : isTouch ? "Start over" : "Start this talk over"}</BarTool>}>
            <div data-no-translate style={{ fontWeight: 750, fontSize: ".93rem", color: "rgba(255,255,255,.95)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{one.name}</div>
            <div style={{ marginTop: ".12rem", color: "rgba(255,255,255,.42)", fontSize: ".66rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}><span data-no-translate>{whatTheyAre(one)}</span>{" · "}<span>{feelingTold(one.feels)}</span>{byLetter && <>{" · "}<span data-no-translate>{byLetter}</span></>}</div>
        </ConversationBar>
        <div role="log" aria-live="polite" data-life-talk={one.name} style={threadStyle}>
            {one.talk.length === 0 && !said && !waits && <p style={{ fontSize: "0.85rem", color: "rgba(255,255,255,0.5)", lineHeight: 1.55, margin: "2rem auto 0", maxWidth: "30rem", textAlign: "center" }}>You have not talked yet. What you say here is remembered, and what you agree on happens. What you put between *asterisks* you really do: *I show her my work*.</p>}
            {one.talk.map((line, index) => {
                const [before, after] = [one.talk[index - 1], one.talk[index + 1]];
                const newDay = Boolean(line.date) && line.date !== before?.date;
                return (
                    <React.Fragment key={`${line.date}-${index}`}>
                    {newDay && <ChatDateSeparator value={line.date} />}
                    <MessageBubble msg={{ role: line.me ? "user" : "leader", speaker: one.name, text: plainWords(line.text), time: "" }} compact={!newDay && before?.me === line.me} showTime={after?.me !== line.me} face={face} accent={faceColor(one.name)}><Words text={line.text} /></MessageBubble>
                    </React.Fragment>
                );
            })}
            {!said && learnt.length > 0 && <p role="status" data-life-learnt={learnt.length} style={{ color: "#fbbf24", fontSize: "0.72rem", lineHeight: 1.5, margin: "0.2rem auto", textAlign: "center" }}><span data-no-translate>{one.name}</span>{" "}<span>now knows your secret:</span>{" "}{learnt.map((title, index) => <React.Fragment key={title}>{index > 0 && ", "}{title ? <span data-no-translate>{title}</span> : <span>your real name</span>}</React.Fragment>)}</p>}
            {waits && !said && <MessageBubble msg={{ role: "leader", speaker: one.name, text: plainWords(waits), time: "" }} face={face} accent={faceColor(one.name)}><Words text={waits} /></MessageBubble>}
            {said && <MessageBubble msg={{ role: "user", text: said }}><Words text={said} /></MessageBubble>}
            {said && <TypingBubble speaker={one.name} face={face} />}
            <div ref={end} />
        </div>
        <div style={composerFootStyle}>
            {error && <div role="alert" style={{ color: "#fca5a5", fontSize: ".72rem", lineHeight: 1.45, marginBottom: ".45rem" }}>{error}</div>}
            {(thinking || lines.length > 0) && !said && (
                <div role="status" style={wordingCardStyle}>
                    <div style={{ color: "rgba(255,255,255,.6)", fontSize: ".68rem", fontWeight: 700 }}>{thinking ? "Thinking of what you could say…" : "What you could say"}</div>
                    {!thinking && <div style={{ display: "grid", gap: ".35rem", marginTop: ".45rem", maxHeight: isTouch ? "30vh" : "14rem", overflowY: "auto" }}>
                        {lines.map((line) => <button key={line} type="button" className="oh-tap-row oh-life-line" data-no-translate onClick={() => { setDraft(line); setLines([]); box.current?.focus(); }}>{line}</button>)}
                    </div>}
                </div>
            )}
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <Composer boxRef={box} value={draft} maxLength={600} isTouch={isTouch} disabled={Boolean(said) || disabled} placeholder={disabled ? "Time is passing…" : "Say something, or *do something*…"} onChange={setDraft} onSend={send}
                    helping={thinking} helpDisabled={working || disabled} helpTitle="Suggest what to say" onHelp={suggest} />
            </div>
            {!isTouch && <ComposerNote />}
        </div>
        </>
    );
};

export const LifeChat = ({ isOpen, onToggle, icon }) => {
    const { person, turnRunning } = useLife(isOpen);
    useGifts(person, turnRunning || !isOpen);
    const isTouch = useTouchPrimary();
    const [who, setWho] = useState("");
    const [waitingOnly, setWaitingOnly] = useState(false);
    const panelRef = useRef(null);
    const [panelSize, setPanelSize] = usePanelSize("chat");
    useLifeOpened("chat", (detail) => { if (detail.who) setWho(detail.who); });
    const people = person?.people ?? [];
    const waiting = new Set((person?.asks ?? []).map((ask) => ask.who));
    const one = people.find((entry) => entry.name === who) ?? null;
    const shown = waitingOnly && waiting.size ? people.filter((entry) => waiting.has(entry.name)) : people;
    // By the day they last spoke, the latest first; those never spoken with come last.
    const groups = [];
    for (const entry of [...shown].sort((a, b) => String(b.talk.at(-1)?.date ?? "").localeCompare(String(a.talk.at(-1)?.date ?? "")))) {
        const day = entry.talk.at(-1)?.date ?? "";
        if (groups.at(-1)?.day !== day || !groups.length) groups.push({ day, people: [] });
        groups.at(-1).people.push(entry);
    }
    return (
        <>
        {person && (
            <section aria-label="Conversations" aria-hidden={!isOpen} inert={isOpen ? undefined : true} ref={panelRef} style={chatPanelStyle(isOpen, isTouch, panelSize)}>
            {!isTouch && <PanelCorner panelRef={panelRef} size={panelSize} onCommit={setPanelSize} shown={isOpen} />}
            {one ? <Talk key={one.name} person={person} one={one} disabled={turnRunning} isTouch={isTouch} onBack={() => setWho("")} /> : (
                <>
                <WorkspaceHeader title="Conversations" subtitle="The people in your life" closeLabel="Close panel" onClose={onToggle} isTouch={isTouch} />
                {people.length > 0 && (
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", padding: "0.55rem 1.25rem", borderBottom: "1px solid rgba(255,255,255,0.06)", flexShrink: 0 }}>
                    <FilterPill on={waitingOnly && waiting.size > 0} onToggle={() => setWaitingOnly((on) => !on)}>{waiting.size ? <><span>Waiting for you</span>{" "}<span data-no-translate>({waiting.size})</span></> : "Nobody waits for you"}</FilterPill>
                    </div>
                )}
                <div style={{ flex: 1, overflowY: "auto", scrollbarWidth: "none", padding: "0.75rem 1rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                {people.length === 0 && <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", color: "rgba(255,255,255,0.45)", fontSize: "0.82rem", fontStyle: "italic", textAlign: "center", padding: "2rem" }}>First say who you are, under Actions.</div>}
                {groups.map((group) => (
                    <React.Fragment key={group.day || "never"}>
                    <ChatGroupHeader label={group.day ? formatChatDateLabel(group.day) : "Not talked yet"} />
                    {group.people.map((entry) => <Row key={entry.name} one={entry} asks={waiting.has(entry.name)} onOpen={() => setWho(entry.name)} />)}
                    </React.Fragment>
                ))}
                </div>
                </>
            )}
            </section>
        )}
        <Launcher isOpen={isOpen} title="Conversations" icon={icon} count={waiting.size} onToggle={onToggle} />
        </>
    );
};
