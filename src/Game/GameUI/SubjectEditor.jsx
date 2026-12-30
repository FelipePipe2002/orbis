/*! Orbis — subjects and techniques in the scenario editor, AGPL-3.0-or-later (see LICENSE). */
import { useRef, useState } from "react";
import { compareGameDates, isGameDate } from "../../runtime/gameDates.js";
import { electiveInCast, lessonInCast, sameStudyName } from "../../runtime/lifeEditor.js";
import { CUSTOM_MOST, SKILL_NAME_MOST } from "../../runtime/skills.js";
import { Choose, Field } from "./LifeEditorFields.jsx";

const list = value => Array.isArray(value) ? value : [];
const tidy = value => (value ?? "").trim().replace(/\s+/g, " ");

// A skilled apprentice can start with no formal enrolment. A signed
// elective does not grant any of the techniques in that subject.
export function StartingLessons({ draft, play, set }) {
    const [selected, select] = useState("");
    const options = list(draft.subjects).filter(one => tidy(one.name) && (one.elective || list(one.lessons).some(lesson => tidy(lesson.name))));
    if (!options.length) return null;
    const row = options.find(one => tidy(one.name) === selected) ?? options[0];
    const subject = tidy(row.name);
    const names = [...new Set(list(row.lessons).map(one => tidy(one.name)).filter(Boolean))];
    const choices = list(play.courseChoices);
    const opening = choices.findLast(choice => !choice.date) ?? choices
        .filter(choice => isGameDate(choice.date) && isGameDate(play.from) && compareGameDates(choice.date, play.from) <= 0)
        .sort((a, b) => compareGameDates(a.date, b.date)).at(-1);
    const subjects = list(opening?.subjects);
    const chosen = subjects.some(name => sameStudyName(name, subject));
    const full = !chosen && subjects.length >= CUSTOM_MOST;
    const change = patch => set({ play: { ...play, ...patch } });
    const enrol = on => {
        const next = on ? [...subjects, subject] : subjects.filter(name => !sameStudyName(name, subject));
        const history = choices.filter(choice => choice !== opening);
        if (next.length || history.length) history.push({ ...opening, subjects: next });
        change({ courseChoices: history.length ? history : undefined });
    };
    const learning = list(play.learning);
    const known = name => learning.find(one => sameStudyName(one.subject, subject) && sameStudyName(one.name, name));
    const record = (name, state, detail) => {
        const prior = known(name);
        const next = learning.filter(one => one !== prior);
        if (state) next.push({ ...prior, subject, name, state, detail: detail || undefined });
        change({ learning: next.length ? next : undefined });
    };
    return <details className="oh-author-start" data-starting-lessons="">
        <summary>Starting subjects and experience</summary>
        <div className="oh-cast-record">
            <Choose label="Subject" field="subject" value={subject} set={select}>
                {options.map((one, index) => <option key={index} data-no-translate value={tidy(one.name)}>{one.name}</option>)}
            </Choose>
            {row.elective && <label className="oh-author-check">
                <input type="checkbox" data-life-field="enrolled" checked={chosen} disabled={full} onChange={event => enrol(event.target.checked)} />
                <span>{full ? "Remove another elective to choose this one." : "Already chose this elective"}</span>
            </label>}
            {names.map(name => {
                const entry = known(name);
                return <div key={name} className="oh-author-pair">
                    <Choose label={<span data-no-translate>{name}</span>} field="experience" value={entry?.state}
                        set={state => record(name, state, entry?.detail)}>
                        <option value="">No prior experience</option>
                        <option value="seen">Seen</option>
                        <option value="attempted">Attempted</option>
                        <option value="mastered">Mastered</option>
                    </Choose>
                    {entry && <Field label="What happened" field="experience-detail" value={entry.detail} area rows={2} maxLength={230}
                        set={text => record(name, entry.state, text)} placeholder="The seam held, but the stitches were uneven." />}
                </div>;
            })}
        </div>
    </details>;
}

function StageRange({ stages, row, set, subject }) {
    if (!stages.length) return null;
    const first = Number(subject?.fromStage) || 1;
    const last = Number(subject?.throughStage) || stages.length;
    const select = (key, label, fallback) => <Choose field={key} label={label} value={row[key] || fallback}
        set={value => set({ [key]: Number(value) })}>
        {stages.map((stage, i) => i + 1 >= first && i + 1 <= last || Number(row[key]) === i + 1
            ? <option data-no-translate key={i} value={i + 1}>{stage}</option> : null)}
    </Choose>;
    return <div className="oh-author-pair">
        {select("fromStage", "First stage", first)}
        {select("throughStage", "Last stage", last)}
    </div>;
}

function Lessons({ subject, stages, draft, change }) {
    const lessons = list(subject.lessons);
    const [selected, select] = useState(0);
    const [confirm, setConfirm] = useState(false);
    const editor = useRef(null);
    const index = Math.min(selected, lessons.length - 1);
    const row = lessons[index];
    const linked = row && lessonInCast(draft, subject.name, row.name)
        && !lessons.some(one => one !== row && sameStudyName(one.name, row.name));
    const choose = next => { select(next); setConfirm(false); };
    const add = () => {
        change([...lessons, { name: "" }]);
        choose(lessons.length);
        requestAnimationFrame(() => editor.current?.querySelector('[data-life-field="technique"]')?.focus());
    };
    const remove = () => {
        change(lessons.filter((_, i) => i !== index));
        choose(Math.max(0, index - 1));
    };
    const set = patch => change(lessons.map((one, i) => i === index ? { ...one, ...patch } : one));
    const field = (key, maxLength = 100) => ({ field: key, value: row[key], maxLength, set: text => set({ [key]: text }) });
    return <div ref={editor} className="oh-cast-group" data-lessons="">
        <div className="oh-author-line">
            <h4>Lessons <span>{lessons.length}</span></h4>
            <button type="button" data-add-lesson="" onClick={add}>Add lesson</button>
        </div>
        {!row ? <small>Add a technique to track what a student has seen, tried or mastered.</small> : <>
            {lessons.length > 1 && <Choose label="Edit lesson" field="lesson" value={index} set={value => choose(Number(value))}>
                {lessons.map((one, i) => <option key={i} value={i} data-no-translate>
                    {[i + 1, one.name, stages[(one.fromStage || subject.fromStage || 1) - 1]].filter(Boolean).join(" · ")}
                </option>)}
            </Choose>}
            <div className="oh-author-pair">
                <Field label="Technique" {...field("name")} field="technique" readOnly={linked} placeholder="Sew a flat seam" />
                <Field label="Teacher or instructor" {...field("teacher")} placeholder="Workshop supervisor" />
            </div>
            <StageRange stages={stages} row={row} set={set} subject={subject} />
            <div className="oh-author-pair">
                <Field label="Equipment" {...field("equipment")} placeholder="Sewing machine" />
                <Field label="Assessment" {...field("assessment", 180)} placeholder="Demonstrate the seam under supervision" />
            </div>
            <details className="oh-author-start">
                <summary>Practice rules and other names</summary>
                <div className="oh-author-pair">
                    <Field label="Limits outside lessons" {...field("restricted", 180)} area rows={2} placeholder="Only use the machine in class." />
                    <Field label="Allowed alternative" {...field("alternative", 180)} area rows={2} placeholder="Mark the seam by hand." />
                    <div>
                        <Field label="Permission to practise" {...field("permission")} field="practice-permission" placeholder="Machine permit" />
                        <small>Enter a character tag or field that grants an exception.</small>
                    </div>
                    <Field label="Other names, one per line" field="aliases" area rows={2} value={list(row.aliases).join("\n")}
                        set={text => set({ aliases: text.split("\n") })} />
                </div>
            </details>
            {linked ? <small>Used in Cast. Remove the starting experience before changing the name or deleting this lesson.</small> : confirm ? <div className="oh-author-line">
                <strong>Remove this lesson?</strong>
                <button type="button" onClick={() => setConfirm(false)}>Cancel</button>
                <button type="button" onClick={remove}>Remove</button>
            </div> : <button type="button" className="oh-author-delete" onClick={() => setConfirm(true)}>Remove lesson</button>}
        </>}
    </div>;
}

export function SubjectEditor({ row, edit, original, draft, linked }) {
    const stages = list(original?.stages?.names);
    const set = patch => edit({ ...row, ...patch });
    const field = key => ({ field: key, value: row[key], set: text => set({ [key]: text }) });
    return <>
        <div className="oh-author-pair">
            <Field label="Subject name" {...field("name")} readOnly={linked} maxLength={SKILL_NAME_MOST} placeholder="Tailoring" />
            <Choose label="Enrolment" field="elective" value={row.elective ? "elective" : "required"}
                set={value => set({ elective: value === "elective", permission: value === "elective" ? row.permission : undefined })}>
                <option value="required" disabled={electiveInCast(draft, row.name)}>Required</option>
                <option value="elective">Elective</option>
            </Choose>
        </div>
        <StageRange stages={stages} row={row} set={set} />
        {row.elective && <Field label="Who can approve a change" {...field("permission")} placeholder="Any instructor or supervisor" />}
        <div className="oh-author-pair">
            <Field label="What students learn" {...field("what")} area rows={2} placeholder="Make and alter garments." />
            <Field label="Supplies" {...field("supplies")} area rows={2} placeholder="Measuring tape, chalk and thread" />
        </div>
        <Lessons subject={row} stages={stages} draft={draft} change={lessons => set({ lessons })} />
    </>;
}
