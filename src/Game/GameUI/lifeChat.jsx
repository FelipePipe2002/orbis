/*! Open Historia — talking with the people one knows © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Uses the same controls and record as diplomacy. Who is waiting, what a
// speaker means to the player and what they have learnt come from the life.
import React, { useEffect, useRef, useState } from "react";
import { Button, Field, Label, Letter, Meta, Scroll } from "./orbis/parts.jsx";
import { useTouchPrimary } from "../../runtime/mobileUi.js";
import { isFar, isLost } from "../../runtime/lifeWorld.js";
import { normalizePerson, whatTheyAre, withTalkBegunAnew } from "../../runtime/person.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { learntOn } from "../../runtime/lore.js";
import { suggestLines, talkWith } from "../AI/gameplayLazy.js";
import { BarTool, ChatDateSeparator, ChatGroupHeader, Composer, ComposerNote, ConversationBar, FilterPill, MessageBubble, RetryIcon, ThreadRow, TypingBubble, WorkspaceHeader, formatChatDateLabel } from "./chat.jsx";
import { Launcher, Words, changePerson, feelingTold, openLife, selectDate, selectLife, selectStory, useGifts, useLife, useLifeOpened } from "./life.jsx";
import { useDraftChoice } from "./LifeDraftChoice.jsx";
import { contactList } from "./lifeChoices.js";

const plainWords = (value) => String(value ?? "").replace(/[*{}]/g, "").replace(/\s+/g, " ").trim();

const Contact = ({ one, asks, current, onOpen }) => {
    const last = one.talk.at(-1);
    return (
        <div data-life-contact={one.name}>
            <ThreadRow plain current={current} unread={asks} onClick={onOpen} face={<Letter name={one.name} />}
                title={one.name} marked={asks} meta={asks ? "Asks you" : <span data-no-translate>{whatTheyAre(one)}</span>}
                preview={last ? `${last.me ? "› " : ""}${plainWords(last.text)}` : ""} />
        </div>
    );
};

// Talking with somebody they know: it takes no time, and is remembered.
const Talk = ({ person, one, disabled, isTouch, onBack, draft, setDraft, setSending }) => {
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
    const story = useRuntimeState("world", selectStory);
    const unreachable = life && isLost(life, person, one, today, story);
    const { offer, write, prompt } = useDraftChoice(draft, setDraft, box);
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
        setSending(true);
        setSaid(words);
        write("");
        setLines([]);
        setError("");
        try { await talkWith({ who: one.name, said: words }); } catch (failure) {
            write(words);
            setError(failure?.message || "They did not answer. Try again.");
        } finally {
            setSending(false);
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
    // (Somebody who is not where they are is written to: runtime/lifeWorld.js.)
    const byLetter = !unreachable && life && isFar(life, person, one, today) ? life.letters : "";
    return (
        <div className="talk-detail">
            <ConversationBar onBack={onBack} face={<Letter name={one.name} />}
                tools={!unreachable && talkedToday && <BarTool title="What was said and agreed today is forgotten" disabled={working || disabled}
                    risk={sure} onBlur={() => setSure(false)} onClick={beginAnew}>
                    <RetryIcon />{sure ? "Forget today’s messages and agreements?" : "Restart today’s talk"}
                </BarTool>}>
                <strong data-no-translate>{one.name}</strong>
                <Meta><span data-no-translate>{whatTheyAre(one)}</span>{" · "}<span>{feelingTold(one.feels)}</span>
                    {byLetter && <>{" · "}<span data-no-translate>{byLetter}</span></>}
                </Meta>
            </ConversationBar>
            <Scroll role="log" aria-live="polite" data-life-talk={one.name} className="talk-log">
                {one.talk.length === 0 && !said && !waits && (
                    <p>{unreachable ? "You have not talked yet." : "Talk without advancing time. Put actions between asterisks, like *I show my work*. Check any plans you agree on in Actions → Under way."}</p>
                )}
                {one.talk.map((line, index) => {
                    const before = one.talk[index - 1];
                    const newDay = Boolean(line.date) && line.date !== before?.date;
                    return (
                        <React.Fragment key={`${line.date}-${index}`}>
                            {newDay && <ChatDateSeparator value={line.date} />}
                            <MessageBubble msg={{ role: line.me ? "user" : "leader", speaker: one.name, text: plainWords(line.text) }}
                                compact={!newDay && before?.me === line.me} face={<Letter name={one.name} />}>
                                <Words text={line.text} />
                            </MessageBubble>
                        </React.Fragment>
                    );
                })}
                {!said && learnt.length > 0 && (
                    <p role="status" data-life-learnt={learnt.length}>
                        <span data-no-translate>{one.name}</span>{" "}<span>now knows your secret:</span>{" "}
                        {learnt.map((title, index) => <React.Fragment key={title}>{index > 0 && ", "}{title ? <span data-no-translate>{title}</span> : <span>your real name</span>}</React.Fragment>)}
                    </p>
                )}
                {waits && !said && <MessageBubble msg={{ role: "leader", speaker: one.name, text: plainWords(waits) }} face={<Letter name={one.name} />}><Words text={waits} /></MessageBubble>}
                {said && <MessageBubble msg={{ role: "user", text: said }}><Words text={said} /></MessageBubble>}
                {said && <TypingBubble speaker={one.name} face={<Letter name={one.name} />} />}
                <div ref={end} />
            </Scroll>
            {unreachable ? <p role="status" className="life-guidance">Nobody knows how to reach them now.</p> : <div className="talk-foot">
                {error && <div role="alert">{error}</div>}
                {(thinking || lines.length > 0) && !said && (
                    <Scroll role="status" className="talk-ideas">
                        <Label>{thinking ? "Thinking of what you could say…" : "What you could say"}</Label>
                        {!thinking && lines.map(line => (
                            <Button quiet key={line} data-no-translate onClick={() => { offer(line); setLines([]); }}>{line}</Button>
                        ))}
                    </Scroll>
                )}
                {!disabled && !working && prompt}
                <Composer boxRef={box} value={draft} maxLength={600} isTouch={isTouch} disabled={working || disabled}
                    placeholder={disabled ? "Please wait…" : "Say something, or *do something*…"} onChange={write} onSend={send}
                    helping={thinking} helpDisabled={working || disabled} helpTitle="Suggest what to say" onHelp={suggest} />
                {!isTouch && <ComposerNote />}
            </div>}
        </div>
    );
};

export const LifeChat = ({ isOpen, onToggle, icon }) => {
    const { person, turnRunning } = useLife(isOpen);
    useGifts(person, turnRunning || !isOpen);
    const isTouch = useTouchPrimary();
    const [who, setWho] = useState("");
    const [waitingOnly, setWaitingOnly] = useState(false);
    const [query, setQuery] = useState("");
    const showEveryone = () => { setQuery(""); setWaitingOnly(false); };
    useLifeOpened("chat", detail => {
        setWho(detail.who ?? "");
        showEveryone();
    });
    const { people, waiting, groups } = contactList(person, query, waitingOnly);
    const one = people.find((entry) => entry.name === who) ?? null;
    // Keep a draft under the person it addresses, even if another conversation
    // comes in. A message is still sent only by the player's explicit action.
    const [sending, setSending] = useState(false);
    const [drafts, setDrafts] = useState(() => new Map());
    const backToChats = () => setWho("");
    return (
        <>
            {person && (
                <WorkspaceHeader title="Conversations" isOpen={isOpen} onClose={onToggle} onBack={one ? backToChats : null}>
                    <div className="talk-split" data-picked={Boolean(one)}>
                        <nav className="talk-contacts" aria-label="The people in your life">
                            {people.length > 0 && (people.length > 1 || query || waiting.size > 0) && (
                                <div className="life-contact-filter">
                                    {(people.length > 1 || query) && <Field type="search" aria-label="Find a person"
                                        placeholder="Search by name or relationship" value={query} onChange={event => setQuery(event.target.value)} />}
                                    {waiting.size > 0 && <FilterPill on={waitingOnly} onToggle={() => setWaitingOnly(on => !on)}>
                                        <span>Waiting for you</span> <span data-no-translate>({waiting.size})</span>
                                    </FilterPill>}
                                </div>
                            )}
                            <Scroll>
                                {!people.length && <div className="life-guidance">
                                    <p>{!person.ready ? "Your life is being written. Check progress in Actions." : "You haven’t met anyone yet. Step into a scene or make a plan to meet someone."}</p>
                                    {person.ready && person.diary.length > 0 && <Button quiet onClick={() => openLife("history")}>Read my days</Button>}
                                    <Button quiet onClick={() => openLife("actions")}>Open Actions</Button>
                                </div>}
                                {people.length > 0 && !groups.length && <div className="life-guidance">
                                    <p role="status">No one matches this search.</p>
                                    <Button quiet onClick={showEveryone}>Show everyone</Button>
                                </div>}
                                {groups.map(group => (
                                    <React.Fragment key={group.day || "never"}>
                                        <ChatGroupHeader label={group.day ? formatChatDateLabel(group.day) : "Not talked yet"} />
                                        {group.people.map(entry => (
                                            <Contact key={entry.name} one={entry} asks={waiting.has(entry.name)} current={one === entry} onOpen={() => setWho(entry.name)} />
                                        ))}
                                    </React.Fragment>
                                ))}
                            </Scroll>
                        </nav>
                        {one && <Talk key={one.name} person={person} one={one} disabled={turnRunning || sending} setSending={setSending} isTouch={isTouch}
                            draft={drafts.get(one.name) ?? ""} setDraft={text => setDrafts(previous => new Map(previous).set(one.name, text))}
                            onBack={backToChats} />}
                    </div>
                </WorkspaceHeader>
            )}
            <Launcher isOpen={isOpen} title="Conversations" icon={icon} count={waiting.size} onToggle={onToggle} />
        </>
    );
};
