/*! Open Historia — talking with the people one knows © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Uses the same controls and record as diplomacy. Who is waiting, what a
// speaker means to the player and what they have learnt come from the life.
import React, { useContext, useEffect, useRef, useState } from "react";
import { GuidePreview } from "./GuideButton.jsx";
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
import { contactList, withContactPin } from "./lifeChoices.js";

const plainWords = (value) => String(value ?? "").replace(/[*{}]/g, "").replace(/\s+/g, " ").trim();

const Contact = ({ one, asks, current, onOpen, onPin, disabled }) => {
    const last = one.talk.at(-1);
    const pinned = Boolean(one.pinned);
    return (
        <div className="talk-item" data-life-contact={one.name}>
            <ThreadRow guidePrefix="life" plain current={current} unread={asks} onClick={onOpen} face={<Letter name={one.name} />}
                title={one.name} marked={asks} meta={<>{asks ? <span>Asks you</span> : <span data-no-translate>{whatTheyAre(one)}</span>}
                    {pinned && last?.date && <> · {formatChatDateLabel(last.date)}</>}</>}
                preview={last ? `${last.me ? "› " : ""}${plainWords(last.text)}` : ""} />
            <div className="talk-manage">
                <Button quiet data-guide-control="life-pin-contact" title={pinned ? "Unpin contact" : "Pin contact"}
                    aria-pressed={pinned} disabled={disabled} onClick={() => onPin(one.name, !pinned)}>
                    <svg className="orb-icon" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M7 3h10v2l-1 1v5l3 3v1H5v-1l3-3V6L7 5Z" fill={pinned ? "currentColor" : "none"} />
                        <path d="M12 15v7" />
                    </svg>
                    <span className="oh-visually-hidden"><span>Pin contact</span> <span data-no-translate>{one.name}</span></span>
                </Button>
            </div>
        </div>
    );
};

// Talking with somebody they know: it takes no time, and is remembered.
const Talk = ({ person, one, disabled, isTouch, onBack, draft, setDraft, setSending, example = false }) => {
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
    useEffect(() => { if (!example) end.current?.scrollIntoView({ block: "nearest" }); }, [example, one.talk.length, said, lines.length]);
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
        <div className="talk-detail" data-guide-example={example || undefined}>
            <ConversationBar guidePrefix="life" onBack={onBack} face={<Letter name={one.name} />}
                tools={!unreachable && talkedToday && <BarTool data-guide-control="life-restart-talk" title="What was said and agreed today is forgotten" disabled={working || disabled}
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
                            <Button data-guide-control="life-choose-reply" quiet key={line} data-no-translate onClick={() => { offer(line); setLines([]); }}>{line}</Button>
                        ))}
                    </Scroll>
                )}
                {!disabled && !working && prompt}
                <Composer guidePrefix="life" boxRef={box} value={draft} maxLength={600} isTouch={isTouch} disabled={working || disabled}
                    placeholder={disabled && !example ? "Please wait…" : "Say something, or *do something*…"} onChange={write} onSend={send}
                    helping={thinking} helpDisabled={working || disabled} helpTitle="Suggest what to say" onHelp={suggest} />
                {!isTouch && <ComposerNote />}
            </div>}
        </div>
    );
};

// A preview can show a conversation beside the list only when conversation.css
// has room for both. Watch the panel itself, since its saved width can be
// smaller than the desktop. Never choose a contact on the player's behalf.
function useGuideContact(split, groups, selected, isOpen) {
    const touring = useContext(GuidePreview) === "chat" && isOpen && !selected;
    const [wide, setWide] = useState(false);
    useEffect(() => {
        if (!touring || typeof ResizeObserver === "undefined") return;
        const panel = split.current?.closest('[data-panel="chat"]');
        if (!panel) return;
        const observer = new ResizeObserver(([entry]) => {
            const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
            setWide(entry.contentRect.width > 47 * rem);
        });
        observer.observe(panel);
        return () => { observer.disconnect(); setWide(false); };
    }, [split, touring]);
    return touring && wide ? groups[0]?.people[0] : null;
}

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
    const split = useRef(null);
    const example = useGuideContact(split, groups, one, isOpen);
    // Keep a draft under the person it addresses, even if another conversation
    // comes in. A message is still sent only by the player's explicit action.
    const [sending, setSending] = useState(false);
    const [pinFailed, setPinFailed] = useState(false);
    const pin = async (name, pinned) => {
        setPinFailed(false);
        try { await changePerson(now => withContactPin(now, name, pinned)); }
        catch { setPinFailed(true); }
    };
    const [drafts, setDrafts] = useState(() => new Map());
    const backToChats = () => setWho("");
    return (
        <>
            {person && (
                <WorkspaceHeader title="Conversations" isOpen={isOpen} onClose={onToggle} onBack={one ? backToChats : null}>
                    <div ref={split} className="talk-split" data-picked={Boolean(one || example)}>
                        <nav className="talk-contacts" aria-label="The people in your life">
                            {people.length > 0 && (people.length > 1 || query || waiting.size > 0) && (
                                <div className="life-contact-filter">
                                    {(people.length > 1 || query) && <Field data-guide-control="life-search-contacts" type="search" aria-label="Find a person"
                                        placeholder="Search by name or relationship" value={query} onChange={event => setQuery(event.target.value)} />}
                                    {waiting.size > 0 && <FilterPill guidePrefix="life" on={waitingOnly} onToggle={() => setWaitingOnly(on => !on)}>
                                        <span>Waiting for you</span> <span data-no-translate>({waiting.size})</span>
                                    </FilterPill>}
                                </div>
                            )}
                            {pinFailed && <div role="alert">That could not be saved. Try again.</div>}
                            <Scroll>
                                {!people.length && <div className="life-guidance">
                                    <p>{!person.ready ? "Your life is being written. Check progress in Actions." : "You haven’t met anyone yet. Step into a scene or make a plan to meet someone."}</p>
                                    {person.ready && person.diary.length > 0 && <Button data-guide-control="life-read-days" quiet onClick={() => openLife("history")}>Read my days</Button>}
                                    <Button data-guide-control="life-meet-people" quiet onClick={() => openLife("actions")}>Open Actions</Button>
                                </div>}
                                {people.length > 0 && !groups.length && <div className="life-guidance">
                                    <p role="status">No one matches this search.</p>
                                    <Button data-guide-control="life-show-everyone" quiet onClick={showEveryone}>Show everyone</Button>
                                </div>}
                                {/* One list of stable keys keeps the focused button mounted when a contact moves between groups. */}
                                {groups.flatMap(group => [
                                    <ChatGroupHeader key={group.pinned ? "pinned" : group.day || "never"}
                                        label={group.pinned ? "Pinned" : group.day ? formatChatDateLabel(group.day) : "Not talked yet"} />,
                                    ...group.people.map(entry => (
                                        <Contact key={"person-" + entry.name} one={entry} asks={waiting.has(entry.name)} current={one === entry || example === entry}
                                            onOpen={() => setWho(entry.name)} onPin={pin} disabled={turnRunning || sending} />
                                    )),
                                ])}
                            </Scroll>
                        </nav>
                        {example && <Talk key={example.name} person={person} one={example} example disabled isTouch={isTouch} draft="" />}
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
