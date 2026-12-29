/*! Orbis — the character editor in Cheats, AGPL-3.0-or-later (see LICENSE). */
import { useEffect, useRef, useState } from "react";
import { readCharacter, saveCharacter } from "../../runtime/characterEditor.js";
import { mutateWorldState } from "../../runtime/gameState.js";
import { additiveEnabled, MAX_FIELDS, MAX_LABEL, MAX_VALUE } from "../../runtime/lifeProfile.js";
import { useRuntimeState } from "../../runtime/useRuntimeState.js";
import { suggestCharacterFields } from "../AI/gameplayLazy.js";
import { assertNoTurnRunning } from "../AI/simulationStatus.js";
import { addFields, changeField, characterValues, visibleFields } from "./characterDraft.js";
import { Button, Field, Figure, Label } from "./orbis/parts.jsx";
import { useTurnRunning } from "./useTurnRunning.js";
import "./characterEditor.css";

const Stat = ({ name, value, change }) => (
    <label>{name}
        <Field type="number" min={0} max={100} step={1} required value={value}
            onChange={event => change(event.target.value === "" ? "" : Number(event.target.value))} />
    </label>
);

const CurrentValue = ({ field, change }) => {
    const total = additiveEnabled(field);
    const props = {
        value: field.value,
        onChange: event => change({ value: event.target.value }),
    };
    if (field.locked) return <Field value={field.value} disabled />;
    if (field.type === "choice") return (
        <select className="orb-field" {...props}>
            <option value="">—</option>
            {field.of.map(value => <option key={value} value={value} data-no-translate>{value}</option>)}
        </select>
    );
    return field.type === "number"
        ? <Field type="number" step={total ? 1 : "any"} min={total ? 0 : undefined} {...props} />
        : <Field maxLength={MAX_VALUE} {...props} />;
};

const PersonalField = ({ field, change }) => (
    <div className="character-personal">
        <div className="character-values">
            <label>Field name
                <Field maxLength={MAX_LABEL} required value={field.key} readOnly={!field.added}
                    onChange={event => change({ key: event.target.value })} />
            </label>
            <label>Type
                <select className="orb-field" value={field.type} onChange={event => change({ type: event.target.value })}>
                    <option value="text">Text</option>
                    <option value="number">Number</option>
                </select>
            </label>
            <label>Current value<CurrentValue field={field} change={change} /></label>
        </div>
        <div className="character-actions">
            <label className="character-check">
                <input type="checkbox" checked={field.dynamic} onChange={event => change({ dynamic: event.target.checked })} />
                Allow the AI to update this field as events unfold
            </label>
            {field.type === "number" && field.dynamic && (
                <label className="character-check">
                    <input type="checkbox" checked={field.additive} onChange={event => change({ additive: event.target.checked })} />
                    Add to the total
                </label>
            )}
            <Button quiet onClick={() => change(null)}>Remove field</Button>
        </div>
        {field.dynamic && (
            <label>AI instructions
                <textarea className="orb-field" rows={2} required maxLength={600} value={field.asks}
                    placeholder={field.additive ? "Count each goal I score in a match." : "Update when I join a new team."}
                    onChange={event => change({ asks: event.target.value })} />
            </label>
        )}
    </div>
);

const Suggestions = ({ disabled, cancel, onAdd }) => {
    const [text, setText] = useState("");
    const [pending, setPending] = useState(false);
    const [error, setError] = useState("");
    const request = useRef(null);
    useEffect(() => () => request.current?.abort(), []);
    const suggest = async () => {
        if (disabled || pending || !text.trim()) return;
        const controller = new AbortController();
        request.current = controller;
        setPending(true);
        setError("");
        try {
            const fields = await suggestCharacterFields({ text: text.trim(), signal: controller.signal });
            if (controller.signal.aborted) return;
            if (fields.length) onAdd(fields);
            else setError("No fields suggested. Try a more specific description.");
        } catch {
            if (!controller.signal.aborted) setError("Could not get suggestions. Try again or add a field by hand.");
        } finally {
            if (!controller.signal.aborted) setPending(false);
        }
    };
    return (
        <div className="character-suggest">
            <label>What would you like to keep track of?
                <textarea className="orb-field" rows={3} maxLength={1000} disabled={pending || disabled}
                    placeholder="Keep my career goals and assists in separate fields, and remember my current club."
                    value={text} onChange={event => setText(event.target.value)} />
            </label>
            <small>Review the suggested fields and remove any you don’t want before saving.</small>
            <div className="character-actions">
                <Button disabled={pending || disabled || !text.trim()} onClick={suggest}>{pending ? "Thinking…" : "Suggest fields"}</Button>
                <Button quiet onClick={cancel}>Cancel</Button>
            </div>
            {error && <p role="alert">{error}</p>}
        </div>
    );
};

export const CharacterEditor = ({ header, meta, busy, runBusy, status, setStatus }) => {
    const world = useRuntimeState("world");
    const running = useTurnRunning();
    const [edit, setEdit] = useState(null);
    const [asking, setAsking] = useState(false);
    const fieldsArea = useRef(null);
    const reveal = useRef(null);
    useEffect(() => {
        if (!reveal.current) return;
        const node = fieldsArea.current?.querySelector(reveal.current);
        node?.scrollIntoView({ block: "nearest" });
        reveal.current = null;
    }, [asking, edit]);

    if (!world?.person?.ready) return <>{header(meta.title)}<p>Finish creating your character before editing.</p></>;
    const original = edit?.original ?? readCharacter(world);
    const draft = edit?.draft ?? original;
    const visible = visibleFields(draft.fields);
    const fixed = visible.filter(({ field }) => !field.custom || field.locked);
    const personal = visible.filter(({ field }) => field.custom && !field.locked);
    const blocked = busy || running;
    const full = draft.fields.length >= MAX_FIELDS;
    const update = next => {
        setStatus("");
        setEdit({ original, draft: next });
    };
    const add = suggestions => {
        reveal.current = '[data-character-field="' + draft.fields.length + '"]';
        setAsking(false);
        update(addFields(draft, suggestions));
        if (suggestions && suggestions.length + draft.fields.length > MAX_FIELDS) setStatus("Only the suggestions that fit within the 14 field limit were added.");
    };
    const save = event => {
        event.preventDefault();
        if (blocked || !edit || asking) return;
        runBusy(async () => {
            // Keep personal values out of the world-wide GM change log.
            await mutateWorldState(current => {
                assertNoTurnRunning();
                return saveCharacter(current, original, characterValues(draft));
            });
            setEdit(null);
        }, "Character saved.");
    };
    const reset = () => {
        setEdit(null);
        setAsking(false);
        setStatus("");
    };
    return <>
        {header(meta.title, meta.subtitle)}
        <form className="character-editor" onSubmit={save}>
            <div className="character-scroll" ref={fieldsArea}>
                <fieldset disabled={blocked || asking}>
                    <Label>Stats</Label>
                    <small>Each stat ranges from 0 to 100.</small>
                    <div className="character-stats">
                        <Stat name="Health" value={draft.health} change={health => update({ ...draft, health })} />
                        <Stat name="Mood" value={draft.mood} change={mood => update({ ...draft, mood })} />
                        {Object.entries(draft.gauges).map(([name, value]) => (
                            <Stat key={name} name={<span data-no-translate>{name}</span>} value={value}
                                change={amount => update({ ...draft, gauges: { ...draft.gauges, [name]: amount } })} />
                        ))}
                    </div>
                    <Label>Character fields<Figure>{draft.fields.length} / {MAX_FIELDS}</Figure></Label>
                    {fixed.length > 0 && <div className="character-preset">
                        {fixed.map(({ field, index }) => (
                            <label key={field.key}>
                                <span data-no-translate>{field.key}</span>
                                <CurrentValue field={field} change={patch => update(changeField(draft, index, patch))} />
                                {field.locked && <small>Set by the story</small>}
                            </label>
                        ))}
                    </div>}
                    {personal.map(({ field, index }) => (
                        <div key={index} data-character-field={index}>
                            <PersonalField field={field} change={patch => update(changeField(draft, index, patch))} />
                        </div>
                    ))}
                    {!asking && <div className="character-actions">
                        <Button disabled={full} onClick={() => add()}>Add field</Button>
                        <Button disabled={full} onClick={() => { reveal.current = ".character-suggest"; setAsking(true); setStatus(""); }}>Ask AI for fields</Button>
                    </div>}
                </fieldset>
                {asking && <Suggestions disabled={blocked} cancel={() => setAsking(false)} onAdd={add} />}
            </div>
            <div className="character-actions character-footer">
                <Button type="submit" disabled={blocked || !edit || asking}>Save changes</Button>
                <Button quiet disabled={busy || !edit || asking} onClick={reset}>Discard changes</Button>
                {running ? <small role="status">Wait for the turn to finish before editing.</small> : status && <small role="status">{status}</small>}
            </div>
        </form>
    </>;
};
