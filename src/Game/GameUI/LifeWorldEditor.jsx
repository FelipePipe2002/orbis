/*! Orbis — the people and events in a scenario, AGPL-3.0-or-later (see LICENSE). */
import { useEffect, useId, useRef, useState } from "react";
import { addGameDays, compareGameDates, isGameDate } from "../../runtime/gameDates.js";
import { addLifeRow, lifeDraft, lifeProblem, linkedCastName, linkedInLife, sameStudyName, skillsIn } from "../../runtime/lifeEditor.js";
import { additiveEnabled, fieldActive, fieldDefault, fieldType, MAX_FIELDS, MAX_GAUGES, MAX_LABEL, MAX_VALUE, validLabel } from "../../runtime/lifeProfile.js";
import { BARRIERS_MOST } from "../../runtime/storyAccess.js";
import { Choose, Field } from "./LifeEditorFields.jsx";
import { StoryEditor } from "./StoryEditor.jsx";
import { CastEditor } from "./CastEditor.jsx";
import { StartingLessons, SubjectEditor } from "./SubjectEditor.jsx";
import "./lifeWorldEditor.css";

const list = value => Array.isArray(value) ? value : [];
const toggle = (values, item) => list(values).includes(item) ? values.filter(one => one !== item) : [...list(values), item];
const Check = ({ label, on, change, ...props }) => (
    <label className="oh-author-check">
        <input type="checkbox" {...props} checked={on} onChange={event => change(event.target.checked)} />
        <span>{label}</span>
    </label>
);

const choices = row => [...new Set(list(row?.of).filter(item => typeof item === "string").map(item => item.trim()).filter(Boolean))];
const labeled = (rows, label) => rows.filter(row => validLabel(row[label])).map(row => ({ ...row, [label]: row[label].trim() }));
function ValueField({ row, fallback = "", ...props }) {
    const kind = fieldType(row);
    const total = additiveEnabled(row);
    if (kind !== "choice") return <Field {...props} type={kind} min={total ? 0 : undefined} step={total ? 1 : kind === "number" ? "any" : undefined}
        placeholder={fallback || (total ? "0" : "")} maxLength={MAX_VALUE} />;
    const options = choices(row);
    return <Choose {...props}>
        <option value="">{fallback || "No default"}</option>
        {props.value && !options.includes(props.value) && <option data-no-translate value={props.value}>{props.value}</option>}
        {options.map(value => <option key={value} data-no-translate value={value}>{value}</option>)}
    </Choose>;
}

// A cast member inherits defaults. Store only overrides so the author can
// still change one shared starting value for every other character.
function StartingValues({ draft, play, set }) {
    const fields = labeled(draft.sheet, "key");
    const gauges = labeled(draft.gauges, "name");
    if (!fields.length && !gauges.length) return null;
    const change = (kind, key, value) => {
        const overrides = { ...play[kind] };
        if (value === "") delete overrides[key];
        else overrides[key] = value;
        set({ play: { ...play, [kind]: overrides } });
    };
    const values = Object.fromEntries(fields.map(row => [row.key, play.sheet?.[row.key] ?? fieldDefault(row)]));
    return <details className="oh-author-start">
        <summary>Starting fields and stats</summary>
        <small>Leave a value blank to use the scenario default.</small>
        <div className="oh-author-pair">
            {fields.map((row, index) => {
                const active = fieldActive(row, fields, values);
                const value = play.sheet?.[row.key];
                if (!active && value === undefined) return null;
                return <div key={index}>
                    <ValueField label={<span data-no-translate>{row.key}</span>} field="starting-field" row={row}
                        fallback={fieldDefault(row)} value={value} set={text => change("sheet", row.key, text)} />
                    {!active && <small>Hidden until its condition is met.</small>}
                </div>;
            })}
            {gauges.map(({ name, usual }, index) => <Field key={index} label={<span data-no-translate>{name}</span>}
                field="starting-stat" type="number" min="0" max="100" value={play.gauges?.[name]}
                placeholder={usual ?? 80} set={value => change("gauges", name, value)} />)}
        </div>
    </details>;
}

function CastFields({ row, edit, original, draft }) {
    const { value } = row;
    const set = changes => edit({ ...row, value: { ...value, ...changes } });
    const field = name => ({ field: name, value: value[name], set: text => set({ [name]: text }) });
    const skills = skillsIn(row);
    // A new name can briefly match a referenced person while it is typed.
    const fixedName = original?.cast?.[row.id]?.name === value.name && linkedCastName(draft, original, value.name);
    const changeSkills = next => edit({ ...row, skills: next });
    const change = (index, changes) => changeSkills(skills.map((skill, i) => index === i ? { ...skill, ...changes } : skill));
    return <>
        <div className="oh-author-pair">
            <Field label="Name" {...field("name")} readOnly={fixedName} maxLength={60} />
            <Field label="Role" {...field("is")} maxLength={160} />
        </div>
        <div className="oh-author-pair">
            <Field label="Date of birth" {...field("born")} placeholder="YYYY-MM-DD" />
            <Field label="First available" {...field("from")} placeholder="YYYY-MM-DD" />
        </div>
        <Field label="Aliases, one per line" field="aliases" area rows={2} value={list(value.aliases).join("\n")}
            set={text => set({ aliases: text.split("\n") })} />
        <Field label="What they want" {...field("wants")} area rows={2} maxLength={300} />
        <Check label="Playable character" data-life-field="playable" on={Boolean(value.play)}
            change={on => set({ play: on ? original?.cast?.[row.id]?.play ?? { town: "", age: 25 } : undefined })} />
        {value.play && <div className="oh-author-pair">
            <Field label="Starting town" field="town" value={value.play.town} maxLength={60} set={town => set({ play: { ...value.play, town } })} />
            {!value.born && <Field label="Starting age" field="age" type="number" min="1" max="120" value={value.play.age} set={age => set({ play: { ...value.play, age } })} />}
        </div>}
        {value.play && <StartingValues draft={draft} play={value.play} set={set} />}
        {value.play && <StartingLessons draft={draft} play={value.play} set={set} />}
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

function StatFields({ row, edit, linked }) {
    return <>
        <div className="oh-author-pair">
            <Field label="Stat label" field="name" readOnly={linked} maxLength={MAX_LABEL}
                value={row.name} set={name => edit({ ...row, name })} placeholder="Stamina" />
            <Field label="Starting value (0–100)" field="usual" type="number" min="0" max="100"
                value={row.usual ?? 80} set={usual => edit({ ...row, usual })} />
        </div>
        <Field area rows={4} label="What affects this stat" field="what" value={row.what} maxLength={600}
            placeholder="Rest restores stamina. Long journeys and illness reduce it." set={what => edit({ ...row, what })} />
        <small>The AI uses these instructions when time passes. Set individual starting values in Cast.</small>
    </>;
}

function ProfileFields({ row, edit, linked, draft }) {
    const kind = fieldType(row);
    const fields = labeled(draft.sheet.filter(field => field !== row), "key");
    const parent = fields.find(field => field.key === row.when?.key);
    const scripted = row.unset || row.tag || draft.story.some(event => event.sets?.key === row.key && row.key);
    const changeType = type => edit({ ...row, type, of: type === "choice" ? [] : undefined, initial: "", additive: undefined });
    return <>
        <div className="oh-author-pair">
            <Field label="Field label" field="key" maxLength={MAX_LABEL} readOnly={linked}
                value={row.key} set={key => edit({ ...row, key })} placeholder="District" />
            <Choose label="Field type" field="type" value={kind} disabled={linked || Boolean(scripted)} set={changeType}>
                <option value="text">Text</option>
                <option value="number">Number</option>
                <option value="choice">Choice</option>
            </Choose>
        </div>
        {kind === "choice" && <Field label="Choices, one per line" field="of" area rows={3} readOnly={Boolean(scripted)} value={list(row.of).join("\n")}
            set={text => edit({ ...row, of: text.split("\n") })} />}
        <ValueField label="Default value" field="initial" row={row} value={row.initial} set={initial => edit({ ...row, initial })} />
        <div className="oh-author-pair">
            <Choose label="Show when" field="when" value={row.when?.key}
                set={key => edit({ ...row, when: key ? { key, value: "" } : undefined })}>
                <option value="">Always</option>
                {fields.map((field, index) => <option key={index} data-no-translate value={field.key}>{field.key}</option>)}
            </Choose>
            {parent && <ValueField label="Equals" field="equals" row={parent} fallback="Choose a value" value={row.when.value}
                set={value => edit({ ...row, when: { ...row.when, value } })} />}
        </div>
        <Field label="Instructions for the AI" field="asks" area rows={3} maxLength={600}
            value={row.asks} set={asks => edit({ ...row, asks })} />
        {scripted ? <small>The scenario controls changes to this field.</small>
            : <Check label="Allow the AI to update this field as events unfold" data-life-field="dynamic"
                on={Boolean(row.dynamic)} change={dynamic => edit({ ...row, dynamic, additive: undefined })} />}
        {!scripted && kind === "number" && row.dynamic && <Check label="Add to the total" data-life-field="additive"
            on={additiveEnabled(row)} change={additive => edit({ ...row, additive })} />}
        {additiveEnabled(row)
            ? <small>The AI adds only what happened in a completed event. Scoring two goals in a match adds 2 to your total. Leave the default blank to start at 0.</small>
            : <small>The AI can fill a blank field from a new character’s story when you give it instructions. Set individual starting values in Cast.</small>}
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
        <StoryEditor row={row} set={set} draft={draft} />
        {earlier.length > 0 && <fieldset>
            <legend>Earlier events</legend>
            {earlier.map(point => <Check key={point.id} data-life-rests={point.id} on={list(row.rests).includes(point.id)}
                label={<span data-no-translate>{point.title}</span>} change={() => set({ rests: toggle(row.rests, point.id) })} />)}
        </fieldset>}
    </>;
}

function AccessFields({ row, edit, draft }) {
    const people = useId();
    const field = key => ({ field: key, dir: "auto", value: row[key], maxLength: key === "condition" ? 180 : 80,
        set: text => edit({ ...row, [key]: text }) });
    return <>
        <Field label="Protected place" {...field("place")} placeholder="Clean room" />
        <div className="oh-author-pair">
            <Field label="Required item" {...field("item")} placeholder="Red badge" />
            <Field label="Who can grant access" {...field("holder")} list={people} placeholder="Name or role" />
            <datalist id={people}>{draft.cast.map(({ id, value }) => value.name &&
                <option key={id} value={value.name} data-no-translate />)}</datalist>
        </div>
        <Field label="Required condition" {...field("condition")} area rows={2} placeholder="The fan is stopped." />
        <small>The player must meet every requirement you set. Leave all three blank if only a story event can grant access.</small>
    </>;
}

const tabs = {
    cast: { label: "Cast", add: "Add person", empty: "New person", remove: "Remove person" },
    story: { label: "Story events", add: "Add event", empty: "New event", remove: "Remove event" },
    sheet: { label: "Fields", add: "Add field", empty: "New field", remove: "Remove field", limit: MAX_FIELDS },
    gauges: { label: "Stats", add: "Add stat", empty: "New stat", remove: "Remove stat", limit: MAX_GAUGES },
    subjects: { label: "Subjects", add: "Add subject", empty: "New subject", remove: "Remove subject" },
    barriers: { label: "Access rules", add: "Add rule", empty: "New rule", remove: "Remove rule", limit: BARRIERS_MOST },
};
export function LifeWorldEditor({ original, start, value, onChange, cardStyle, titleStyle }) {
    const [kind, setKind] = useState("cast");
    const [selected, setSelected] = useState("");
    const [confirm, setConfirm] = useState(false);
    const [section, setSection] = useState("profile");
    const [search, setSearch] = useState("");
    const [previewDate, setPreviewDate] = useState(null);
    const listRef = useRef(null);
    const pane = useRef(null);
    const draft = value ? { subjects: list(original?.subjects), barriers: list(original?.barriers), ...value } : lifeDraft(original);
    const rows = draft[kind], cast = kind === "cast", field = kind === "sheet", stat = kind === "gauges", subject = kind === "subjects";
    const access = kind === "barriers", tab = tabs[kind];
    const full = tab.limit && rows.length >= tab.limit;
    const rowId = (one, index) => cast || kind === "story" ? one?.id : String(index);
    const row = rows.find((one, index) => rowId(one, index) === selected) ?? rows[0];
    const label = one => field ? one.key : one.name;
    // A new label can briefly match an existing one as it is typed. Keep
    // the duplicate editable so the author can finish typing.
    const duplicate = row && (field || stat || subject) && rows.find(one => subject
        ? sameStudyName(one.name, row.name) : label(one) === label(row)) !== row;
    const linked = row && !duplicate && linkedInLife(draft, original, kind, row);
    const select = id => { setSelected(id); setConfirm(false); };
    const choosePerson = id => {
        setSearch("");
        select(id);
        requestAnimationFrame(() => pane.current?.querySelector('[data-cast-section="preview"]')?.focus());
    };
    const query = cast && search.trim().toLowerCase();
    const entries = query ? rows.filter(({ value }) => [value.name, value.is, ...list(value.aliases)]
        .some(name => name?.toLowerCase().includes(query))) : rows;
    useEffect(() => {
        const item = listRef.current?.querySelector('[aria-pressed="true"]');
        if (!item || query) return;
        const bounds = listRef.current.getBoundingClientRect();
        const active = item.getBoundingClientRect();
        if (active.bottom > bounds.bottom) listRef.current.scrollTop += active.bottom - bounds.bottom;
        else if (active.top < bounds.top) listRef.current.scrollTop += active.top - bounds.top;
    }, [selected, kind, query]);
    const edit = next => onChange({ ...draft, [kind]: rows.map(one => one === row ? next : one) });
    const add = () => {
        const last = rows.at(-1)?.date;
        const date = isGameDate(last) ? last : start;
        const next = addLifeRow(draft, kind, isGameDate(date) ? addGameDays(date, 1) : "", original);
        if (cast || subject || access) {
            setSearch("");
            setSection("profile");
            requestAnimationFrame(() => pane.current?.querySelector(access ? '[data-life-field="place"]' : '[data-life-field="name"]')?.focus());
        }
        select(rowId(next[kind].at(-1), next[kind].length - 1));
        onChange(next);
    };
    const del = () => {
        const left = rows.filter(one => one !== row);
        const index = Math.max(0, rows.indexOf(row) - 1);
        if (cast) setSearch("");
        select(rowId(left[index], index) ?? "");
        onChange({ ...draft, [kind]: left });
    };
    const problem = lifeProblem(original, value, start);
    return <section data-life-builder="" style={cardStyle}>
        <div style={titleStyle}>Lives and stories</div>
        <p>Create people and events. Choose which fields and stats appear on each character’s sheet.</p>
        <div className="oh-author-line">
            <div className="oh-author-tabs">
                {Object.entries(tabs).map(([id, { label }]) => <button key={id} type="button" data-life-tab={id} aria-pressed={kind === id}
                    onClick={() => { setKind(id); select(""); }}>
                    <span>{label}</span> <b>{draft[id].length}</b>
                </button>)}
            </div>
            <button data-life-add={kind} type="button" className="oh-author-add" disabled={full} onClick={add}>
                {tab.add}
            </button>
        </div>
        {!row && <p className="oh-author-empty">
            {field ? "Add fields for details like a district, school or rank. You can show a victory year only for winners."
                : stat ? "Add stats like stamina or morale. Each appears alongside health and mood and can change over time."
                : subject ? "Add a subject for a school, apprenticeship or training course. You can set lessons, teachers and equipment."
                : access ? "Protect a place by setting what the player needs to enter and who can let them in."
                    : <><span>{cast ? "No cast yet" : "No events yet"}</span>{" · "}<span>Choose an entry or add one to get started.</span></>}
        </p>}
        {row && <div className="oh-author-pane" ref={pane}>
            <div className="oh-author-index">
                {cast && rows.length > 4 && <input className="oh-cast-search" type="search" value={search}
                    aria-label="Search the cast" placeholder="Search the cast" onChange={event => setSearch(event.target.value)} />}
                <div className="oh-author-list" ref={listRef}>
                    {!entries.length && <small>No matching characters.</small>}
                    {entries.map((one, index) => {
                        const id = rowId(one, index);
                        const name = field ? one.key : stat || subject ? one.name : access ? one.place : cast ? one.value.name : one.title;
                        return <button key={id} type="button" data-life-select={id} aria-pressed={row === one} onClick={() => select(id)}>
                            {name ? <strong data-no-translate>{name}</strong> : <strong>{tab.empty}</strong>}
                            {access ? <small>{one.item || one.holder || one.condition
                                ? <span data-no-translate>{one.item || one.holder || one.condition}</span> : "Story events only"}</small>
                                : subject ? <small><span>{one.elective ? "Elective" : "Required"}</span>{" · "}<span>Lessons</span> {list(one.lessons).length}</small> : field ? <small>
                                <span>{fieldType(one) === "choice" ? "Choice" : fieldType(one) === "number" ? "Number" : "Text"}</span>
                                {one.when && <span data-no-translate> · {one.when.key} = {one.when.value}</span>}
                            </small> : <small data-no-translate>{stat ? (one.usual ?? 80) + "/100" : cast ? one.value.is : [one.date, one.where].filter(Boolean).join(" · ")}</small>}
                        </button>;
                    })}
                </div>
            </div>
            <div key={kind + rowId(row, rows.indexOf(row))} className="oh-author-fields">
                {field ? <ProfileFields row={row} edit={edit} linked={linked} draft={draft} />
                    : stat ? <StatFields row={row} edit={edit} linked={linked} />
                    : subject ? <SubjectEditor row={row} edit={edit} original={original} draft={draft} linked={linked} />
                    : access ? <AccessFields row={row} edit={edit} draft={draft} />
                    : cast ? <CastEditor row={row} edit={edit} draft={draft} original={original} section={section}
                        changeSection={setSection} date={previewDate ?? start ?? ""} setDate={setPreviewDate} select={choosePerson}>
                        <CastFields row={row} edit={edit} original={original} draft={draft} />
                    </CastEditor>
                    : <EventFields row={row} edit={edit} draft={draft} onChange={onChange} original={original?.story?.find(one => one.id === row.id)} />}
                {(!cast || section === "profile") && (linked ? <small>Used elsewhere in this scenario. Remove those links first.</small> : confirm ? (
                    <div className="oh-author-line">
                        <strong>Remove this entry?</strong>
                        <button type="button" onClick={() => setConfirm(false)}>Cancel</button>
                        <button type="button" onClick={del}>Remove</button>
                    </div>
                ) : <button className="oh-author-delete" type="button" onClick={() => setConfirm(true)}>
                    {tab.remove}
                </button>)}
            </div>
        </div>}
        {problem && <p role="alert">{problem}</p>}
        {original && <small>The editor keeps advanced settings from imported scenarios.</small>}
    </section>;
}
