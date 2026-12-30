/*! Orbis — character profiles in the scenario editor, AGPL-3.0-or-later (see LICENSE). */
import { useId, useState } from "react";
import { auditCast, canReceiveMail, previewCast } from "../../runtime/castProfile.js";
import { isGameDate } from "../../runtime/gameDates.js";
import { Choose, Field } from "./LifeEditorFields.jsx";

const list = value => Array.isArray(value) ? value : [];
const sections = [
    ["profile", "Profile"], ["personality", "Personality"], ["knowledge", "Knowledge"],
    ["calendar", "Calendar"], ["relationships", "Relationships"], ["preview", "Preview & audit"],
];

function Personality({ value, set }) {
    const speech = value.speaks === true || value.animal === false ? "speaks" : value.animal === true ? "animal" : "";
    const setSpeech = choice => set(choice === "animal" ? { animal: true, speaks: false }
        : { animal: undefined, speaks: choice === "speaks" ? true : undefined });
    const nested = (group, key) => ({
        field: group + "." + key, value: value[group]?.[key],
        set: next => set({ [group]: { ...value[group], [key]: next } }),
    });
    return <>
        <div className="oh-author-pair">
            <Field label="Guardian" field="guardian" value={value.guardian} set={guardian => set({ guardian })} />
            <Field label="Appearance" field="appearance" value={value.appearance} set={appearance => set({ appearance })} />
        </div>
        <small>Anyone can know these details. Put private family history in Knowledge.</small>
        <Field label="Manner" field="manner" value={value.manner} set={manner => set({ manner })} area rows={2}
            placeholder="Patient with beginners, blunt with rivals." />
        <div className="oh-author-pair">
            <Choose label="Speech" field="speech" value={speech} set={setSpeech}>
                <option value="">Default</option>
                <option value="animal">Non-speaking animal</option>
                <option value="speaks">Can speak</option>
            </Choose>
            <Field label="Default trust (0–100)" type="number" min="0" max="100" placeholder="50" {...nested("feels", "all")} />
        </div>
        {speech !== "animal" && <div className="oh-author-pair">
            <Field label="How they speak" {...nested("voice", "way")} maxLength={230} placeholder="Short sentences, rarely raises their voice" />
            <Field label="How they address others" {...nested("voice", "calls")} maxLength={40} placeholder="By surname" />
        </div>}
        <div className="oh-author-pair">
            <Field label="In danger" {...nested("reactions", "danger")} area rows={3} placeholder="Gets others to safety before asking questions." />
            <Field label="When someone breaks a rule" {...nested("reactions", "misconduct")} area rows={3}
                placeholder="Asks for an explanation in private." />
        </div>
    </>;
}

function Timing({ entry, change, story }) {
    return <div className="oh-cast-when">
        <Field label="From" field="from" value={entry.from} set={from => change({ from })} placeholder="YYYY-MM-DD" />
        <Field label="Through" field="to" value={entry.to} set={to => change({ to })} placeholder="YYYY-MM-DD" />
        <Choose label="From event" field="by" value={entry.by} set={by => change({ by })}>
            <option value="">No event required</option>
            {entry.by && !story.some(event => event.id === entry.by) &&
                <option data-no-translate value={entry.by}>{entry.by}</option>}
            {story.map(event => <option key={event.id} data-no-translate value={event.id}>
                {[event.date, event.title || event.id].filter(Boolean).join(" · ")}
            </option>)}
        </Choose>
    </div>;
}

function Entry({ type, entry, change, row, draft }) {
    const field = key => ({ field: key, value: entry[key], set: value => change({ [key]: value }) });
    if (type === "school" || type === "gone" || type === "noMail") return null;
    if (type === "affiliations") return <div className="oh-author-pair">
        <Field label="Group label" {...field("key")} placeholder="Team" />
        <Field label="Membership" {...field("value")} placeholder="North City" />
    </div>;
    if (type === "relationships") return <>
        <div className="oh-author-pair">
            <Choose label="Other person" {...field("id")}>
                <option value="">Choose a person</option>
                {entry.id && !draft.cast.some(other => other.id === entry.id) &&
                    <option data-no-translate value={entry.id}>{entry.id}</option>}
                {draft.cast.filter(other => other.id !== row.id).map(other =>
                    <option key={other.id} data-no-translate value={other.id}>{other.value.name || other.id}</option>)}
            </Choose>
            <Field label="Trust (0–100)" type="number" min="0" max="100" placeholder={row.value.feels?.all ?? 50} {...field("feels")} />
        </div>
        <Field label="How they see this person" {...field("text")} area rows={2} />
    </>;
    if (type === "roles") {
        const qualifications = [...new Set(list(row.value.qualifications).map(item => item.trim()).filter(Boolean))];
        return <>
            <Field label="Role during this period" {...field("text")} />
            <div className="oh-author-pair">
                <Field label="Minimum stage" type="number" min="0" placeholder="0" {...field("minStage")} />
                <Choose label="Required qualification" {...field("requires")}>
                    <option value="">None required</option>
                    {entry.requires && !qualifications.includes(entry.requires) &&
                        <option data-no-translate value={entry.requires}>{entry.requires}</option>}
                    {qualifications.map(name => <option key={name} data-no-translate value={name}>{name}</option>)}
                </Choose>
            </div>
        </>;
    }
    return <Field label="What is known" {...field("text")} area rows={2} maxLength={type === "about" ? 400 : 500} />;
}

function Records({ type, title, add, hint, row, draft, set }) {
    const heading = useId();
    const rows = list(row.value[type]);
    const save = records => set({ [type]: records });
    const append = event => {
        const button = event.currentTarget;
        save([...rows, {}]);
        requestAnimationFrame(() => {
            if (document.activeElement !== button && document.activeElement !== document.body) return;
            button.closest("[data-cast-group]")?.querySelector(".oh-cast-entry:last-child :is(input, select, textarea)")?.focus();
        });
    };
    return <section data-cast-group={type} className="oh-cast-group" aria-labelledby={heading}>
        <div className="oh-author-line">
            <h4 id={heading}>{title} <span>{rows.length}</span></h4>
            <button type="button" data-cast-add={type} onClick={append}>{add}</button>
        </div>
        {hint && <small>{hint}</small>}
        {rows.map((raw, index) => {
            const entry = typeof raw === "string" ? { text: raw } : raw;
            const change = patch => {
                // Old presets store some facts as plain strings. Only a new
                // condition needs an object. Never rebuild an imported row.
                const next = typeof raw === "string" && "text" in patch ? patch.text : { ...entry, ...patch };
                save(rows.map((item, i) => i === index ? next : item));
            };
            return <div className="oh-cast-entry" key={index} role="group" aria-label={title + " " + (index + 1)}>
                <div className="oh-cast-record">
                    <Entry {...{ type, entry, change, row, draft }} />
                    <Timing entry={entry} change={change} story={draft.story} />
                </div>
                <button type="button" className="oh-cast-remove" title="Remove entry" aria-label="Remove entry"
                    onClick={() => save(rows.filter((_, i) => i !== index))}>×</button>
            </div>;
        })}
    </section>;
}

function RecurringScenes({ original, row, set }) {
    const [search, setSearch] = useState("");
    const scenes = list(original?.scenes).filter(scene => typeof scene?.id === "string" && scene.id.trim());
    if (!scenes.length) return null;
    const required = list(row.value.requiredIn);
    const query = search.trim().toLowerCase();
    const options = scenes.filter(scene => !query || [scene.title, scene.where, scene.seen]
        .some(text => typeof text === "string" && text.toLowerCase().includes(query)));
    return <details className="oh-cast-scenes" data-cast-group="requiredIn">
        <summary><span>Recurring scenes</span> · {required.length}</summary>
        <small>Choose scenes that can only happen when this person is available.</small>
        {scenes.length > 8 && <Field label="Search scenes" field="scene-search" type="search" value={search} set={setSearch} />}
        <div className="oh-cast-options">
            {!options.length && <small>No matching scenes.</small>}
            {options.map(scene => {
                const seen = typeof scene.seen === "string" ? scene.seen.trim() : "";
                const excerpt = seen.length > 90 ? seen.slice(0, 89).replace(/\s+\S*$/, "") + "…" : seen;
                return <label key={scene.id} className="oh-author-check">
                    <input type="checkbox" data-life-field="requiredIn" value={scene.id} checked={required.includes(scene.id)}
                        onChange={event => set({ requiredIn: event.target.checked
                            ? [...required, scene.id] : required.filter(id => id !== scene.id) })} />
                    <span data-no-translate title={seen || undefined}>{scene.title || excerpt || scene.where || scene.id}</span>
                </label>;
            })}
        </div>
    </details>;
}

function Preview({ original, draft, row, date, setDate, select }) {
    const life = { ...original, cast: Object.fromEntries(draft.cast.map(person => [person.id, person.value])), story: draft.story, sheet: draft.sheet };
    const preview = isGameDate(date) ? previewCast(life, row.id, date) : null;
    const issues = preview ? auditCast(life, date) : [];
    return <>
        <div className="oh-cast-preview-date">
            <Field label="Preview date" field="preview-date" value={date} set={setDate} placeholder="YYYY-MM-DD" />
            {preview && <strong role="status" data-available={preview.available}>{preview.available ? "Available" : "Unavailable"}</strong>}
        </div>
        {preview && !canReceiveMail(life, row.value, date) && <small>Interrupted mail</small>}
        {!preview ? <small>Enter a date as YYYY-MM-DD.</small> : <>
            <small>The preview assumes scheduled events happen as written.</small>
            <div className="oh-cast-views">
                <div><h4>What a stranger knows</h4><p data-no-translate>{preview.public || "—"}</p></div>
                <div><h4>What a friend also knows</h4><p data-no-translate>{preview.shared || "—"}</p></div>
            </div>
            <details className="oh-author-start">
                <summary>Private knowledge</summary>
                <p data-no-translate>{preview.private || "—"}</p>
            </details>
            {(row.value.reactions?.danger || row.value.reactions?.misconduct) && <section className="oh-cast-group">
                <h4>How they react</h4>
                <div className="oh-cast-views">
                    <div><strong>In danger</strong><p data-no-translate>{row.value.reactions.danger || "—"}</p></div>
                    <div><strong>When someone breaks a rule</strong><p data-no-translate>{row.value.reactions.misconduct || "—"}</p></div>
                </div>
            </section>}
            {preview.relationships.length > 0 && <section className="oh-cast-group">
                <h4>Both sides of each relationship</h4>
                {preview.relationships.map(({ name, outgoing, incoming }, index) => <div className="oh-cast-views" key={index}>
                    <div><strong data-no-translate>{row.value.name} → {name}</strong><p data-no-translate>{outgoing || "—"}</p></div>
                    <div><strong data-no-translate>{name} → {row.value.name}</strong><p data-no-translate>{incoming || "—"}</p></div>
                </div>)}
            </section>}
            <section className="oh-cast-group" data-cast-audit="">
                <h4>Cast audit <span>{issues.length}</span></h4>
                {issues.length ? <div className="oh-cast-issues">
                    {issues.map(({ id, name, issue, detail }, index) => <div key={index}>
                        {id && id !== row.id
                            ? <button type="button" data-no-translate onClick={() => select(id)}>{name || id}</button>
                            : <strong data-no-translate>{name || id}</strong>}
                        <div><span>{issue}</span>{detail && <small data-no-translate>{detail}</small>}</div>
                    </div>)}
                </div> : <small>No issues found.</small>}
            </section>
        </>}
    </>;
}

export function CastEditor({ row, edit, original, draft, section, changeSection, date, setDate, select, children }) {
    const set = patch => edit({ ...row, value: { ...row.value, ...patch } });
    const records = { row, draft, set };
    return <>
        <div className="oh-author-line oh-cast-heading">
            {row.value.name ? <h3 data-no-translate>{row.value.name}</h3> : <h3>New person</h3>}
            <small>{row.value.play ? "Playable character" : "Supporting character"}</small>
        </div>
        <div className="oh-cast-sections" role="group" aria-label="Character details">
            {sections.map(([id, label]) => <button key={id} type="button" data-cast-section={id}
                aria-pressed={section === id} onClick={() => changeSection(id)}>{label}</button>)}
        </div>
        {section === "profile" && children}
        {section === "personality" && <Personality value={row.value} set={set} />}
        {["knowledge", "calendar", "relationships"].includes(section) &&
            <small>Use YYYY-MM-DD or a pair of MM-DD dates for a yearly period. “From event” applies only if that event happens as written.</small>}
        {section === "knowledge" && <>
            <Records {...records} type="about" title="Public background" add="Add public fact" hint="Anyone can learn this." />
            <Records {...records} type="friends" title="Trusted friends" add="Add shared fact" hint="Shared at 65 trust or higher." />
            <Records {...records} type="keeps" title="Private knowledge" add="Add private fact" hint="Keep these details out of conversations, even with friends." />
        </>}
        {section === "calendar" && <>
            <Records {...records} type="school" title="Attendance" add="Add attendance" hint="When they study or work on site. Give a date or an event." />
            <Records {...records} type="gone" title="Absences" add="Add absence" hint="When they cannot visit or reply. Give a date or an event." />
            <Records {...records} type="noMail" title="Interrupted mail" add="Add interruption" hint="Letters can be sent, but no reply arrives. In-person meetings can still happen." />
            <RecurringScenes {...{ original, row, set }} />
            <Records {...records} type="affiliations" title="Affiliations" add="Add affiliation" hint="Give a team, house or department a name." />
            <Field label="Qualifications, one per line" field="qualifications" area rows={2}
                value={list(row.value.qualifications).join("\n")} set={text => set({ qualifications: text.split("\n") })} />
            <Records {...records} type="roles" title="Roles over time" add="Add role"
                hint="Stage 1 starts with their first school year. Leave it blank for a role open to any stage." />
        </>}
        {section === "relationships" && <Records {...records} type="relationships" title="Relationships" add="Add relationship"
            hint="This is one person’s view. Edit the other character for their side of the relationship." />}
        {section === "preview" && <Preview {...{ original, draft, row, date, setDate, select }} />}
    </>;
}
