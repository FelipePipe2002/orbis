/*! Orbis — the people and events in a scenario, AGPL-3.0-or-later (see LICENSE). */
import { useState } from "react";
import { addGameDays, compareGameDates, isGameDate } from "../../runtime/gameDates.js";
import { addLifeRow, lifeDraft, lifeProblem, linkedInLife, skillsIn } from "../../runtime/lifeEditor.js";
import "./lifeWorldEditor.css";

const list = value => Array.isArray(value) ? value : [];
const toggle = (values, item) => list(values).includes(item) ? values.filter(one => one !== item) : [...list(values), item];
const Field = ({ label, field, value, set, area, ...props }) => {
    const Input = area ? "textarea" : "input";
    return <label className="oh-author-field">
        <span>{label}</span>
        <Input data-life-field={field} value={value ?? ""} onChange={event => set(event.target.value)} {...props} />
    </label>;
};
const Check = ({ label, on, change, ...props }) => (
    <label className="oh-author-check">
        <input type="checkbox" {...props} checked={on} onChange={event => change(event.target.checked)} />
        <span>{label}</span>
    </label>
);

function CastFields({ row, edit, linked, original }) {
    const { value } = row;
    const set = changes => edit({ ...row, value: { ...value, ...changes } });
    const field = name => ({ field: name, value: value[name], set: text => set({ [name]: text }) });
    const skills = skillsIn(row);
    const changeSkills = next => edit({ ...row, skills: next });
    const change = (index, changes) => changeSkills(skills.map((skill, i) => index === i ? { ...skill, ...changes } : skill));
    return <>
        <div className="oh-author-pair">
            <Field label="Name" {...field("name")} readOnly={linked} maxLength={60} />
            <Field label="Role" {...field("is")} maxLength={160} />
        </div>
        <Field label="What they want" {...field("wants")} area rows={2} maxLength={300} />
        <Check label="Playable character" data-life-field="playable" on={Boolean(value.play)}
            change={on => set({ play: on ? original?.play ?? { town: "", age: 25 } : undefined })} />
        {value.play && <div className="oh-author-pair">
            <Field label="Starting town" field="town" value={value.play.town} maxLength={60} set={town => set({ play: { ...value.play, town } })} />
            {!value.born && <Field label="Starting age" field="age" type="number" min="1" max="120" value={value.play.age} set={age => set({ play: { ...value.play, age } })} />}
        </div>}
        <div className="oh-author-line">
            <strong>Skills</strong>
            <button type="button" data-add-skill="" onClick={() => changeSkills([...skills, { name: "", value: 20 }])}>Add skill</button>
        </div>
        {skills.map((skill, index) => <div key={index} className="oh-author-skill">
            <Field label="Skill name" data-skill-name="" value={skill.name} maxLength={40} set={name => change(index, { name })} />
            <Field label="Level" type="number" data-skill-level="" min="0" max="100" step="0.01" value={skill.value} set={value => change(index, { value })} />
            <button type="button" aria-label="Remove skill" title="Remove skill" onClick={() => changeSkills(skills.filter((_, i) => i !== index))}>×</button>
        </div>)}
    </>;
}

function EventFields({ row, edit, draft, original, onChange }) {
    const set = changes => edit({ ...row, ...changes });
    const field = name => ({ field: name, value: row[name], set: text => set({ [name]: text }) });
    const pause = Boolean(row.opens) || row.opens === "" && original?.opens !== "";
    const earlier = draft.story.filter(one => one.id !== row.id && (list(row.rests).includes(one.id)
        || !one.yearly && !row.yearly && isGameDate(row.date) && isGameDate(one.date) && compareGameDates(one.date, row.date) < 0));
    return <>
        <Field label="Title" {...field("title")} maxLength={120} />
        <div className="oh-author-pair">
            <Field label="Date" {...field("date")} readOnly={Boolean(row.yearly)} placeholder="YYYY-MM-DD" />
            <Field label="Place" {...field("where")} maxLength={120} />
        </div>
        {row.yearly && <small>This event repeats every year.</small>}
        <fieldset>
            <legend>Who takes part</legend>
            {draft.cast.length === 0 && <small>No cast yet</small>}
            {draft.cast.map(({ id, value }) => <Check key={id} data-life-who={id} disabled={!value.name?.trim()}
                label={<span data-no-translate>{value.name}</span>} on={list(row.who).includes(value.name)}
                change={() => set({ who: toggle(row.who, value.name) })} />)}
        </fieldset>
        <Field label="What the player sees" area rows={3} {...field("seen")} maxLength={700} />
        <Field label="What happens behind the scenes" area rows={3} {...field("truth")} maxLength={900} />
        <Check label="Pause for a choice" data-life-field="pause" on={pause} change={on => set({ opens: on ? original?.opens || "" : undefined })} />
        {pause && <Field label="Where the choice begins" area rows={2} {...field("opens")} maxLength={320} />}
        <div>
            <Field label="What must still be true" field="needs" area rows={2} value={list(row.needs).join("\n")} set={text => set({ needs: text.split("\n") })} />
            <small>One condition per line. If the player changes it, the story can change too.</small>
        </div>
        <div>
            <Field label="Objects and places in this story" field="things" area rows={2}
                value={list(draft.things).join("\n")} set={text => onChange({ ...draft, things: text.split("\n") })} />
            <small>One name per line, shared by all events. Use the same name in a condition so the game can check it when the player mentions it.</small>
        </div>
        {earlier.length > 0 && <fieldset>
            <legend>Earlier events</legend>
            {earlier.map(point => <Check key={point.id} data-life-rests={point.id} on={list(row.rests).includes(point.id)}
                label={<span data-no-translate>{point.title}</span>} change={() => set({ rests: toggle(row.rests, point.id) })} />)}
        </fieldset>}
    </>;
}

const tabs = [["cast", "Cast"], ["story", "Story events"]];
export function LifeWorldEditor({ original, start, value, onChange, cardStyle, titleStyle }) {
    const [kind, setKind] = useState("cast");
    const [selected, setSelected] = useState("");
    const [confirm, setConfirm] = useState(false);
    const draft = value ?? lifeDraft(original);
    const rows = draft[kind], cast = kind === "cast";
    const row = rows.find(one => one.id === selected) ?? rows[0];
    const linked = row && linkedInLife(draft, original, kind, row);
    const select = id => { setSelected(id); setConfirm(false); };
    const edit = next => onChange({ ...draft, [kind]: rows.map(one => one === row ? next : one) });
    const add = () => {
        const last = rows.at(-1)?.date;
        const date = isGameDate(last) ? last : start;
        const next = addLifeRow(draft, kind, isGameDate(date) ? addGameDays(date, 1) : "", original);
        select(next[kind].at(-1).id);
        onChange(next);
    };
    const del = () => {
        const left = rows.filter(one => one !== row);
        select(left.at(Math.max(0, rows.indexOf(row) - 1))?.id ?? "");
        onChange({ ...draft, [kind]: left });
    };
    const problem = lifeProblem(original, value, start);
    return <section data-life-builder="" style={cardStyle}>
        <div style={titleStyle}>Lives and stories</div>
        <p>Create people to play or meet, then give their story a place on the calendar.</p>
        <div className="oh-author-line">
            <div className="oh-author-tabs">
                {tabs.map(([id, label]) => <button key={id} type="button" data-life-tab={id} aria-pressed={kind === id}
                    onClick={() => { setKind(id); select(""); }}>
                    <span>{label}</span> <b>{draft[id].length}</b>
                </button>)}
            </div>
            <button data-life-add={kind} type="button" className="oh-author-add" onClick={add}>{cast ? "Add person" : "Add event"}</button>
        </div>
        {!row && <p className="oh-author-empty"><span>{cast ? "No cast yet" : "No events yet"}</span>{" · "}<span>Choose an entry or add one to get started.</span></p>}
        {row && <div className="oh-author-pane">
            <div className="oh-author-list">
                {rows.map(one => <button key={one.id} type="button" data-life-select={one.id} aria-pressed={row === one} onClick={() => select(one.id)}>
                    {(cast ? one.value.name : one.title) ? <strong data-no-translate>{cast ? one.value.name : one.title}</strong> : <strong>{cast ? "New person" : "New event"}</strong>}
                    <small data-no-translate>{cast ? one.value.is : [one.date, one.where].filter(Boolean).join(" · ")}</small>
                </button>)}
            </div>
            <div key={kind + row.id} className="oh-author-fields">
                {cast ? <CastFields row={row} edit={edit} linked={linked} original={original?.cast?.[row.id]} />
                    : <EventFields row={row} edit={edit} draft={draft} onChange={onChange} original={original?.story?.find(one => one.id === row.id)} />}
                {linked ? <small>Used elsewhere in this scenario. Remove those links first.</small> : confirm ? (
                    <div className="oh-author-line">
                        <strong>Remove this entry?</strong>
                        <button type="button" onClick={() => setConfirm(false)}>Cancel</button>
                        <button type="button" onClick={del}>Remove</button>
                    </div>
                ) : <button className="oh-author-delete" type="button" onClick={() => setConfirm(true)}>{cast ? "Remove person" : "Remove event"}</button>}
            </div>
        </div>}
        {problem && <p role="alert">{problem}</p>}
        {original && <small>The editor keeps advanced settings from imported scenarios.</small>}
    </section>;
}
