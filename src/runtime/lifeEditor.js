/*! Orbis — edit a scenario's cast and story without rebuilding its world, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "./gameDates.js";
import { additiveEnabled, fieldDefault, fieldType, fieldValue, MAX_FIELDS, MAX_GAUGES, MAX_VALUE, validLabel } from "./lifeProfile.js";

const list = value => Array.isArray(value) ? value : [];
const record = value => value && typeof value === "object" && !Array.isArray(value);
const clean = value => typeof value === "string" ? value.trim() : "";
const fold = value => clean(value).normalize("NFKC").toLowerCase();

// Work on shallow copies. Unedited rows and advanced fields stay as the
// author supplied them. Draft skill names may be incomplete or duplicated.
export const lifeDraft = life => ({
    cast: Object.entries(life?.cast ?? {}).map(([id, value]) => ({ id, value })),
    story: [...list(life?.story)],
    things: [...list(life?.things)],
    sheet: [...list(life?.sheet)],
    gauges: [...list(life?.gauges)],
});
export const skillsIn = row => row.skills ?? Object.entries(row.value.skills ?? {}).map(([name, raw]) => ({
    name, value: record(raw) ? raw.value : raw, raw,
}));
export const addLifeRow = (draft, kind, date, original) => {
    if (kind === "sheet") return { ...draft, sheet: [...draft.sheet, { key: "", type: "text" }] };
    if (kind === "gauges") return { ...draft, gauges: [...draft.gauges, { name: "", usual: 50 }] };
    const used = new Set([...draft[kind], ...lifeDraft(original)[kind]].map(row => row.id));
    const prefix = kind === "cast" ? "cast-" : "event-";
    let i = 1;
    while (used.has(prefix + i)) i++;
    const id = prefix + i;
    const row = kind === "cast" ? { id, value: { name: "", is: "", wants: "" } }
        : { id, date, title: "", seen: "", where: "", truth: "", who: [] };
    return { ...draft, [kind]: [...draft[kind], row] };
};

// A name is a reference in some parts of a scenario. IDs are references
// in others. Never silently detach a condition, a contact or a scene.
export const linkedInLife = (draft, original, kind, row) => {
    if (kind === "sheet" || kind === "gauges") {
        const key = clean(kind === "sheet" ? row.key : row.name);
        if (!key) return false;
        if (draft.cast.some(({ value }) => Object.hasOwn(value.play?.[kind] ?? {}, key))) return true;
        return kind === "sheet" && (draft.cast.some(({ value }) => Object.hasOwn(value.play?.meant ?? {}, key))
            || draft.story.some(point => point.sets?.key === key)
            || list(draft.sheet).some(field => field.when?.key === key)
            || clean(original?.stages?.place?.lives).includes("{" + key + "}"));
    }
    if (kind === "story") {
        return draft.story.some(point => list(point.rests).includes(row.id))
            || draft.cast.some(({ value }) => [value.until, value.by, ...list(value.gone).map(item => item.by)].includes(row.id))
            || list(original?.facts).some(fact => fact.by === row.id);
    }
    const name = clean(row.value.name);
    if (!name) return false;
    const has = values => list(values).includes(name);
    return draft.story.some(point => has(point.who) || has(point.but) || has(point.elsewhere) || list(point.meets).includes(row.id)
        || [point.leaves?.who, point.returns?.who].includes(name) || has(point.leaves?.company) || Object.hasOwn(point.sets?.meant ?? {}, name))
        || draft.cast.some(({ value }) => list(value.play?.people).some(contact => contact.id === row.id || contact.name === name)
            || Object.hasOwn(value.feels ?? {}, name))
        || list(original?.standings).some(cup => cup.rival === name)
        || list(original?.scenes).some(scene => list(scene.with).includes(row.id) || has(scene.with));
};

const skillsError = "Each skill needs a unique name and a level from 0 to 100.";
const different = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
const level = value => (typeof value === "number" || clean(value)) && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 100;
const choicesOf = field => list(field.of).map(clean).filter(Boolean);
const definitionName = (row, kind) => clean(kind === "sheet" ? row.key : row.name);

// Preserve advanced fields, even ones from an older scenario format. The
// author should be able to adjust one stat without changing other entries.
const definition = (row, kind) => {
    if (kind === "gauges") return { ...row, name: clean(row.name), usual: Number(row.usual ?? 80) };
    const { of, when, initial, dynamic, additive, ...rest } = row;
    const next = { ...rest, key: clean(row.key) };
    if (of) next.of = choicesOf(row);
    if (when) next.when = { key: clean(when.key), value: String(when.value).trim() };
    if (dynamic) next.dynamic = true;
    if (additive && additiveEnabled(row)) next.additive = true;
    const value = fieldDefault({ ...next, initial });
    if (value) next.initial = value;
    return next;
};
const entryError = "Give each character field and stat a different label. Health and Mood are already in use.";
const valueError = "A starting value does not match its field. Check the default and any values in Cast.";
const totalError = "Totals must start at zero or a positive whole number. Check the default and any values in Cast.";
const linkedError = "Remove the links to this field or stat before renaming or deleting it.";
const levelError = "Starting stats must be whole numbers from 0 to 100.";
const profileProblem = (original, draft) => {
    const names = new Set(["health", "mood"]);
    const fields = new Map(list(draft.sheet).map(field => [clean(field.key), field]));
    const fieldsChanged = different(list(draft.sheet), list(original?.sheet));
    const profileChanged = fieldsChanged || different(list(draft.gauges), list(original?.gauges));
    for (const kind of ["sheet", "gauges"]) {
        const rows = draft[kind];
        // Drafts created by older versions have no profile tabs.
        if (!Array.isArray(rows)) continue;
        const prior = list(original?.[kind]);
        if (different(rows, prior)) {
            if (rows.length > (kind === "sheet" ? MAX_FIELDS : MAX_GAUGES)) return "A character can have up to 14 fields and 5 stats.";
            for (const old of prior) {
                if (linkedInLife(draft, original, kind, old) && !rows.some(row => definitionName(row, kind) === definitionName(old, kind))) return linkedError;
            }
        }
        for (const row of rows) {
            const key = definitionName(row, kind);
            const old = prior.find(one => definitionName(one, kind) === key);
            const changed = different(row, old);
            if (changed && !validLabel(key)) return "Choose a valid label of up to 30 characters.";
            if (profileChanged && names.has(fold(key))) return entryError;
            names.add(fold(key));
            const gauge = kind === "gauges";
            if (changed && gauge && !level(row.usual ?? 80)) return levelError;
            if (changed && !gauge) {
                const choices = choicesOf(row);
                if (fieldType(row) === "choice" && (!choices.length || choices.length > 40 ||
                    choices.some(choice => choice.length > MAX_VALUE) || new Set(choices.map(fold)).size !== choices.length)) {
                    return "Give a choice field 1 to 40 different options, each up to 160 characters.";
                }
                if (row.initial !== undefined && String(row.initial).trim() && !fieldValue(definition(row, kind), row.initial)) {
                    return additiveEnabled(row) ? totalError : valueError;
                }
                if (row.unset && different(row.of, old?.of) && !choices.includes(row.unset)) return "Keep the original unassigned option for this field.";
            }
            // Changing a parent field can invalidate a condition even when
            // the conditional field itself hasn't been touched.
            if (!gauge && row.when && fieldsChanged) {
                const seen = new Set([key]);
                let item = row;
                while (item?.when) {
                    const parent = fields.get(clean(item.when.key));
                    if (!parent || !fieldValue(definition(parent, "sheet"), item.when.value)) return "Choose an existing field and a matching value for each condition.";
                    if (seen.has(clean(parent.key))) return "A field cannot depend on itself, even through another field.";
                    seen.add(clean(parent.key));
                    item = parent;
                }
            }
            for (const { id, value } of draft.cast) {
                const override = value.play?.[kind]?.[key];
                if (override === undefined || !changed && override === original?.cast?.[id]?.play?.[kind]?.[key]) continue;
                if (gauge ? !level(override) : !fieldValue(definition(row, kind), override)) {
                    return gauge ? levelError : additiveEnabled(row) ? totalError : valueError;
                }
            }
        }
    }
    return "";
};

export const lifeProblem = (original, draft, start) => {
    if (!draft) return "";
    const problem = profileProblem(original, draft);
    if (problem) return problem;
    for (const { id, value, skills } of draft.cast) {
        const old = original?.cast?.[id];
        if (!skills && !different(value, old)) continue;
        if (!clean(value.name) || !clean(value.is)) return "Name each person and give them a role.";
        if (draft.cast.some(other => other.id !== id && fold(other.value.name) === fold(value.name))) return "Use a different name for each person.";
        if (value.play && different(value.play, old?.play) && (!clean(value.play.town) || !value.born &&
            (!Number.isInteger(Number(value.play.age)) || Number(value.play.age) < 1 || Number(value.play.age) > 120))) {
            return "A playable person needs a starting town and an age from 1 to 120.";
        }
        if (skills) {
            const names = new Set();
            for (const skill of skills) {
                const name = fold(skill.name);
                if (!name || names.has(name) || skill.value === "" || !Number.isFinite(Number(skill.value))
                    || Number(skill.value) < 0 || Number(skill.value) > 100) return skillsError;
                names.add(name);
            }
        }
    }
    const oldPoints = new Map(list(original?.story).map(point => [point.id, point]));
    for (const point of draft.story) {
        const old = oldPoints.get(point.id);
        if (!different(point, old)) continue;
        if (!clean(point.title) || !clean(point.seen) || !point.yearly && !isGameDate(point.date)) {
            return "Give each event a title, a date and something the player can see.";
        }
        if (!point.yearly && point.date !== old?.date && isGameDate(start) && compareGameDates(point.date, start) <= 0) {
            return "A new event must come after the start of the game.";
        }
        if (point.opens !== undefined && !clean(point.opens) && point.opens !== old?.opens) return "Give the player a choice before pausing.";
    }
    for (const point of draft.story) {
        if (point.yearly) continue;
        for (const id of list(point.rests)) {
            const earlier = draft.story.find(other => other.id === id);
            if (earlier?.yearly || oldPoints.get(id)?.date === earlier?.date && oldPoints.get(point.id)?.date === point.date
                && list(oldPoints.get(point.id)?.rests).includes(id)) continue;
            if (!earlier || compareGameDates(earlier.date, point.date) >= 0) return "Only earlier events can be prerequisites.";
        }
    }
    return "";
};

export function lifePatch(original, draft, start) {
    if (!draft) return {};
    const problem = lifeProblem(original, draft, start);
    if (problem) throw new Error(problem);
    const life = { ...original };
    for (const kind of ["sheet", "gauges"]) {
        const rows = draft[kind];
        const prior = list(original?.[kind]);
        if (!Array.isArray(rows) || !different(rows, prior)) continue;
        if (rows.length) life[kind] = rows.map(row => prior.find(one => !different(one, row)) ?? definition(row, kind));
        else delete life[kind];
    }
    // Keep spelling and order from the first mention. An unrelated edit must
    // leave an imported list alone, including in drafts from older versions.
    if (Array.isArray(draft.things) && different(draft.things, list(original?.things))) {
        const names = new Map();
        for (const name of draft.things.map(clean)) {
            if (name && !names.has(fold(name))) names.set(fold(name), name);
        }
        if (names.size) life.things = [...names.values()];
        else delete life.things;
    }
    if (draft.cast.length || original?.cast) {
        life.cast = Object.fromEntries(draft.cast.map(({ id, value, skills }) => {
            const old = original?.cast?.[id];
            if (!skills && !different(value, old)) return [id, value];
            const person = { ...value, name: clean(value.name) };
            if (skills) person.skills = Object.fromEntries(skills.map(({ name, value: level, raw }) =>
                [clean(name), record(raw) ? { ...raw, value: Number(level) } : Number(level)]));
            if (person.play && different(person.play, old?.play)) {
                person.play = { ...person.play, ...(person.play.age ? { age: Number(person.play.age) } : {}) };
                for (const kind of ["sheet", "gauges"]) {
                    if (!record(person.play[kind]) || !different(person.play[kind], old?.play?.[kind])) continue;
                    const overrides = { ...person.play[kind] };
                    for (const row of list(life[kind])) {
                        const key = definitionName(row, kind);
                        if (!Object.hasOwn(overrides, key) || overrides[key] === old?.play?.[kind]?.[key]) continue;
                        overrides[key] = kind === "sheet" ? fieldValue(row, overrides[key]) : Number(overrides[key]);
                    }
                    if (Object.keys(overrides).length) person.play[kind] = overrides;
                    else delete person.play[kind];
                }
                if (!old?.play) person.play = { work: person.is, about: person.is, ...person.play, from: start };
            }
            // The form copies the original role into both fields. Scenarios
            // can override either one, so only follow an unchanged exact copy.
            // The draft may still share its play record with the original.
            if (person.play && old?.play && old.is !== person.is) {
                for (const field of ["work", "about"]) {
                    if (old.play[field] === old.is && person.play[field] === old.is) {
                        person.play = { ...person.play, [field]: person.is };
                    }
                }
            }
            return [id, person];
        }));
    }
    if (draft.story.length || original?.story) life.story = draft.story.map(point => {
        const old = list(original?.story).find(other => other.id === point.id);
        if (!different(old, point)) return point;
        const next = { ...point };
        if (different(point.needs, old?.needs)) next.needs = list(point.needs).map(clean).filter(Boolean);
        if (different(point.who, old?.who)) next.who = list(point.who).map(clean).filter(Boolean);
        if (!old && !clean(point.truth)) next.truth = point.seen;
        return next;
    });
    // Even empty story and cast records turn on the scripted campaign. Drop
    // them when the author removes the last entry. Imported worlds can use
    // them to run their advanced rules without cast or events, so keep those.
    if (!draft.story.length && !draft.cast.length && (list(original?.story).length || Object.keys(original?.cast ?? {}).length)
        && Object.keys(life).every(key => ["sheet", "gauges", "things", "story", "cast"].includes(key))) {
        delete life.story;
        delete life.cast;
    }
    return (original || Object.keys(life).length) && different(life, original) ? { life } : {};
}
