/*! Orbis — results, rules and consequences of an event, AGPL-3.0-or-later (see LICENSE). */
import { Field, Choose } from "./LifeEditorFields.jsx";
import { auditConditions } from "../../runtime/storyConditions.js";
import { audiencePreview } from "../../runtime/storyAudience.js";

const list = rows => Array.isArray(rows) ? rows : [];
const mapAt = (rows, index, change) => rows.map((row, i) => index === i ? { ...row, ...change } : row);
const drop = (rows, index) => rows.filter((_, i) => index !== i);
const strings = (key, row, edit) => ({
    field: key, area: true, rows: 2, value: list(row[key]).join("\n"), set: text => edit({ [key]: text.split("\n") }),
});
const field = (key, row, edit) => ({ field: key, value: row[key], set: text => edit({ [key]: text }) });

function Results({ row, set }) {
    const outcomes = list(row.outcomes);
    const add = () => {
        let next = 1;
        while (outcomes.some(one => one.id === "result-" + next)) next++;
        set({ outcomes: [...outcomes, { id: "result-" + next, result: "" }] });
    };
    return <details className="oh-cast-scenes" data-story-panel="results">
        <summary>Possible outcomes</summary>
        <small>Start with the usual result. A different result needs evidence from an earlier action. Write only what someone there could see.</small>
        {outcomes.map((one, index) => {
            const edit = patch => set({ outcomes: mapAt(outcomes, index, patch) });
            const terms = key => strings(key, one, edit);
            return <fieldset key={one.id}>
                <legend>{index ? "Alternative outcome" : "Usual outcome"}</legend>
                {index > 0 && <Field label="What must have happened first" {...terms("when")} />}
                <Field label="Visible result" {...field("result", one, edit)} maxLength={260} area rows={2} />
                <small>Enter one phrase per line. Any one of the phrases in a field can match.</small>
                <div className="oh-author-pair">
                    <Field label="Names for the person affected" {...terms("names")} />
                    <Field label="Names for the place" {...terms("places")} />
                    <Field label="Signs that confirm the result" {...terms("evidence")} />
                    <Field label="Statements that contradict it" {...terms("conflicts")} />
                    <Field label="Subjects of a return visit" {...terms("about")} />
                    <Field label="Private details to keep out" {...terms("secrets")} />
                </div>
                <Field label="What a visitor can find later" {...field("revisit", one, edit)} maxLength={260} />
                <button type="button" className="oh-author-delete" disabled={!index && outcomes.length > 1}
                    onClick={() => set({ outcomes: drop(outcomes, index) })}>Remove outcome</button>
            </fieldset>;
        })}
        <button type="button" disabled={outcomes.length >= 6} onClick={add}>Add outcome</button>
    </details>;
}

function Challenge({ row, set }) {
    const challenge = row.challenge || {};
    const edit = changes => set({ challenge: { ...challenge, ...changes } });
    const steps = list(challenge.requires);
    return <details className="oh-cast-scenes" data-story-panel="challenge">
        <summary>Challenge rules</summary>
        <small>Describe legal moves and what each person can do. Use one phrase per line for moves and danger signals.</small>
        <div className="oh-cast-record">
            <Field label="Rules of the challenge" {...field("rules", challenge, edit)} area rows={3} maxLength={540} />
            <Field label="Moves that cannot happen" {...strings("forbidden", challenge, edit)} />
            <div className="oh-author-pair">
                <Field label="Immediate danger" {...strings("danger", challenge, edit)} />
                <Field label="Danger has passed" {...strings("safe", challenge, edit)} />
            </div>
            {steps.map((step, index) => {
                const update = patch => edit({ requires: mapAt(steps, index, patch) });
                return <div className="oh-author-line" key={index}>
                    <div className="oh-author-pair">
                        <Field label="First show" maxLength={100} {...field("after", step, update)} />
                        <Field label="Then allow" maxLength={100} {...field("action", step, update)} />
                    </div>
                    <button type="button" aria-label="Remove prerequisite" onClick={() => edit({ requires: drop(steps, index) })}>×</button>
                </div>;
            })}
            <button type="button" disabled={steps.length >= 8} onClick={() => edit({ requires: [...steps, {}] })}>Add prerequisite</button>
        </div>
    </details>;
}

function Conditions({ row, set, draft, life }) {
    const rows = list(row.conditions);
    const issues = auditConditions(life);
    const results = point => list(point?.outcomes).map(one =>
        <option key={one.id} value={one.id} data-no-translate>{one.result}</option>);
    return <details className="oh-cast-scenes" data-story-panel="conditions">
        <summary>Temporary conditions</summary>
        <small>Only the person or animal you name is affected. A condition starts when the result is confirmed. Leave the end blank if recovery is uncertain.</small>
        {rows.map((one, index) => {
            const edit = patch => set({ conditions: mapAt(rows, index, patch) });
            const control = key => field(key, one, edit);
            const end = draft.story.find(other => other.id === one.ends);
            return <fieldset key={index}>
                <legend>Who is affected</legend>
                <div className="oh-author-pair">
                    <Choose label="Person or animal" {...control("name")}>
                        <option value="">Choose from the cast</option>
                        {one.name && !draft.cast.some(entry => entry.value.name === one.name)
                            && <option data-no-translate>{one.name}</option>}
                        {draft.cast.map(({ id, value }) => value.name && <option key={id} data-no-translate>{value.name}</option>)}
                    </Choose>
                    <Choose label="After which outcome" {...control("outcome")}>
                        <option value="">As written</option>{results(row)}
                    </Choose>
                </div>
                <Field label="Visible effect" {...control("text")} maxLength={240} area rows={2} />
                <div className="oh-author-pair">
                    <Choose label="Activity" {...control("state")}>
                        <option value="limited">Limited activity</option>
                        <option value="bed">Resting in bed</option>
                        <option value="still">Unable to move or speak</option>
                    </Choose>
                    <Choose label="Visitors" {...control("visits")}>
                        <option value="">Usual rules</option>
                        <option value="open">Allowed</option>
                        <option value="brief">Brief visits only</option>
                        <option value="closed">No visitors</option>
                    </Choose>
                    <Field label="Earliest start" {...control("from")} placeholder="YYYY-MM-DD" />
                    <Field label="First day recovered" {...control("until")} placeholder="YYYY-MM-DD" />
                    <Choose label="Recovery event" {...control("ends")} set={ends => edit({ ends, endOutcome: "" })}>
                        <option value="">No event selected</option>
                        {draft.story.map(event => event.id !== row.id && <option key={event.id} value={event.id} data-no-translate>{event.title}</option>)}
                    </Choose>
                    {end?.outcomes?.length > 0 && <Choose label="Recovery outcome" {...control("endOutcome")}>
                        <option value="">As written</option>{results(end)}
                    </Choose>}
                </div>
                <Field label="Incompatible activities, one per line" {...strings("conflicts", one, edit)} />
                {issues.filter(issue => issue.name === one.name).map(({ issue, detail }, i) =>
                    <small key={i}>{issue} <span data-no-translate>{detail}</span></small>)}
                <button type="button" className="oh-author-delete" onClick={() => set({ conditions: drop(rows, index) })}>Remove condition</button>
            </fieldset>;
        })}
        <button type="button" disabled={rows.length >= 24} onClick={() => set({ conditions: [...rows, { state: "limited" }] })}>Add condition</button>
    </details>;
}

export function StoryEditor({ row, set, draft }) {
    const life = { ...draft, cast: Object.fromEntries(draft.cast.map(({ id, value }) => [id, value])) };
    const preview = audiencePreview(life, row);
    return <>
        <details className="oh-cast-scenes" data-story-panel="audience">
            <summary>Who learns about it</summary>
            <small>Leave the public account blank to keep the event private. Only confirmed events reach the news.</small>
            <div className="oh-cast-record">
                <Field label="Public headline" {...field("headline", row, set)} maxLength={120} />
                <Field label="Public account" {...field("public", row, set)} maxLength={600} area rows={3} />
                <Field label="Private answers, one per line" {...strings("answers", row, set)} />
                <Field label="Clues needed to work out the answer" {...strings("clues", row, set)} />
                <small>Someone who has seen every clue can put them together. Keep each clue on a separate line.</small>
                <fieldset>
                    <legend>What each person can learn</legend>
                    <dl className="oh-story-audience">
                        <dt>Participant</dt>
                        <dd>{preview.participant ? <span data-no-translate>{preview.participant}</span> : <small>No eligible participant</small>}</dd>
                        <dt>Friend</dt>
                        <dd>
                            {preview.friend ? <span data-no-translate>{preview.friend}</span> : <small>No public news</small>}
                            {preview.invited && <small>A friend within reach might be invited. Friendship alone does not make someone a witness.</small>}
                        </dd>
                        <dt>Stranger</dt>
                        <dd>{preview.stranger ? <span data-no-translate>{preview.stranger}</span> : <small>No public news</small>}</dd>
                    </dl>
                </fieldset>
            </div>
        </details>
        {preview.emptyPause && <small role="status">This pause has no eligible participant. Choose someone who can take part.</small>}
        <Results row={row} set={set} />
        <Challenge row={row} set={set} />
        <Conditions row={row} set={set} draft={draft} life={life} />
    </>;
}
