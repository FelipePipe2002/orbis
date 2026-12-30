/*! Orbis — edit a scenario's cast and story without rebuilding its world, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate, normalizeGameDate } from "./gameDates.js";
import { additiveEnabled, fieldDefault, fieldType, fieldValue, MAX_FIELDS, MAX_GAUGES, MAX_VALUE, validLabel } from "./lifeProfile.js";
import { storyChallenge } from "./storyChallenge.js";
import { storyConditions } from "./storyConditions.js";
import { storyOutcomes } from "./storyOutcomes.js";
import { SKILL_NAME_MOST } from "./skills.js";
import { BARRIERS_MOST, storyBarriers } from "./storyAccess.js";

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
    subjects: [...list(life?.subjects)],
    barriers: [...list(life?.barriers)],
});
export const skillsIn = row => row.skills ?? Object.entries(row.value.skills ?? {}).map(([name, raw]) => ({
    name, value: record(raw) ? raw.value : raw, raw,
}));
export const addLifeRow = (draft, kind, date, original) => {
    if (kind === "barriers") return { ...draft, barriers: [...list(draft.barriers), { place: "" }] };
    if (kind === "subjects") return { ...draft, subjects: [...list(draft.subjects), { name: "" }] };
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

const background = ["about", "keeps", "friends"];
const calendar = ["gone", "school", "noMail"];
const dated = [...background, ...calendar, "affiliations", "relationships", "roles"];
const spelling = name => fold(name).replace(/\s+/g, " ");
export const sameStudyName = (left, right) => spelling(left) === spelling(right);

// An ID-only link protects the person from deletion, but survives a
// rename. Only lock the name when a rule actually uses that spelling.
export const linkedCastName = (draft, original, name) => {
    const key = spelling(name);
    if (!key) return false;
    const matches = value => spelling(value) === key;
    const has = values => list(values).some(matches);
    return draft.story.some(point => has(point.who) || list(point.conditions).some(one => matches(one.name))
        || list(point.outcomes).some(one => has(one.names)) || has(point.but) || has(point.elsewhere)
        || matches(point.leaves?.who) || matches(point.returns?.who) || has(point.leaves?.company)
        || has(Object.keys(point.sets?.meant ?? {})))
        || draft.cast.some(({ value }) => list(value.play?.people).some(contact => matches(contact?.name))
            || has(Object.keys(value.feels ?? {}).filter(target => target !== "all")))
        || list(draft.barriers ?? original?.barriers).some(rule => matches(rule.holder))
        || list(original?.standings).some(cup => matches(cup.rival))
        || list(original?.scenes).some(scene => has(scene.with));
};

export function lessonInCast(draft, subject, lesson = "") {
    return draft.cast.some(({ value: { play } }) => list(play?.learning).some(one =>
        spelling(one.subject) === spelling(subject) && (!lesson || spelling(one.name) === spelling(lesson))));
}
export const electiveInCast = (draft, subject) => draft.cast.some(({ value: { play } }) =>
    list(play?.courseChoices).some(choice => list(choice.subjects).some(name => spelling(name) === spelling(subject))));

export const linkedInLife = (draft, original, kind, row) => {
    if (kind === "barriers") return false;
    if (kind === "subjects") return lessonInCast(draft, row.name) || electiveInCast(draft, row.name);
    if (kind === "sheet" || kind === "gauges") {
        const key = clean(kind === "sheet" ? row.key : row.name);
        if (!key) return false;
        if (draft.cast.some(({ value }) => Object.hasOwn(value.play?.[kind] ?? {}, key))) return true;
        return kind === "sheet" && (draft.cast.some(({ value }) => Object.hasOwn(value.play?.meant ?? {}, key)
            || row.tag && list(value.affiliations).some(entry => spelling(entry?.key) === spelling(key)))
            || draft.story.some(point => point.sets?.key === key)
            || list(draft.sheet).some(field => field.when?.key === key)
            || clean(original?.stages?.place?.lives).includes("{" + key + "}"));
    }
    if (kind === "story") {
        return draft.story.some(point => list(point.rests).includes(row.id) || list(point.conditions).some(one => one.ends === row.id))
            || draft.cast.some(({ value }) => [value.until, value.by, value.diesIn].includes(row.id)
                || dated.some(field => list(value[field]).some(item => clean(item?.by) === row.id)))
            || list(original?.facts).some(fact => fact.by === row.id);
    }
    return draft.story.some(point => list(point.meets).includes(row.id))
        || draft.cast.some(({ value }) => list(value.play?.people).some(contact => contact?.id === row.id)
            || list(value.relationships).some(entry => clean(entry?.id) === row.id))
        || list(original?.scenes).some(scene => list(scene.with).includes(row.id))
        || [row.value.name, ...list(row.value.aliases)].some(name => linkedCastName(draft, original, name));
};

const skillsError = "Each skill needs a unique name and a level from 0 to 100.";
const different = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
const level = value => (typeof value === "number" || clean(value)) && Number.isInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 100;
const choicesOf = field => list(field.of).map(clean).filter(Boolean);
const definitionName = (row, kind) => clean(kind === "sheet" ? row.key : row.name);

const aliasError = "Give each person distinct aliases that differ from every full name in the cast.";
const castLinksError = "Remove links to this person or alias before changing the name or deleting it.";
const castDateError = "Check the dates in Cast. Use valid dates in order, or a pair of month and day values for a yearly period.";
const feelingError = "Trust must be a whole number from 0 to 100.";
const detailError = "Complete or remove each unfinished entry in Cast.";
const blank = value => value == null || typeof value === "string" && !clean(value);
const words = value => clean(value).replace(/\s+/g, " ");
const put = (object, key, value) => {
    if (blank(value)) delete object[key];
    else object[key] = value;
};
const groups = { voice: ["way", "calls"], reactions: ["danger", "misconduct"], feels: ["all"] };

// A range can cross New Year if it repeats every year. Full dates can
// cross the BC/AD boundary, so never compare those as strings.
const yearlyDay = date => /^\d\d-\d\d$/.test(date) && isGameDate("2000-" + date);
const dateFields = (row, fields, yearly, old) => {
    for (const key of fields) {
        if (old && row[key] === old[key]) continue;
        if (blank(row[key])) delete row[key];
        else if (yearly && yearlyDay(clean(row[key]))) row[key] = clean(row[key]);
        else if (isGameDate(clean(row[key]))) row[key] = normalizeGameDate(row[key]);
        else return false;
    }
    const [first, last] = fields.map(key => row[key]);
    if (yearlyDay(first) || yearlyDay(last)) return yearlyDay(first) && yearlyDay(last);
    return !isGameDate(first) || !isGameDate(last) || compareGameDates(first, last) <= 0;
};

function checkEntry(entry, field, draft, id) {
    if (!dateFields(entry, ["from", "to"], true)) return castDateError;
    if (!blank(entry.by) && !draft.story.some(point => point.id === clean(entry.by))) return "Choose an existing story event for each link in Cast.";
    put(entry, "by", clean(entry.by));
    if (calendar.includes(field)) {
        if (!entry.from && !entry.to && !entry.by) return "Give each attendance or absence a date or a story event.";
    } else if (field === "affiliations") {
        if (!clean(entry.key) || !clean(entry.value)) return "Give each affiliation a label and a value.";
        entry.key = clean(entry.key);
        entry.value = clean(entry.value);
    } else {
        if (!clean(entry.text)) return detailError;
        entry.text = clean(entry.text);
    }
    if (field === "relationships") {
        entry.id = clean(entry.id);
        if (!entry.id || entry.id === id || !draft.cast.some(other => other.id === entry.id)) return "Choose another person in the cast for each relationship.";
        if (!blank(entry.feels) && !level(entry.feels)) return feelingError;
        put(entry, "feels", blank(entry.feels) ? undefined : Number(entry.feels));
    }
    if (field === "roles") {
        if (!blank(entry.minStage) && (typeof entry.minStage !== "number" && !clean(entry.minStage)
            || !Number.isSafeInteger(Number(entry.minStage)) || Number(entry.minStage) < 0)) return "The minimum stage must be a whole number of zero or more.";
        if (!blank(entry.requires) && !clean(entry.requires)) return detailError;
        put(entry, "minStage", Number(entry.minStage) || undefined);
        put(entry, "requires", words(entry.requires));
    }
    return "";
}

// Validate and prepare the same copy. Imported rows may use extensions,
// old date spellings or a plain string. Adding a sibling must leave those
// rows intact, even if a deletion changed their position in the array.
function checkPerson(person, old, draft, id) {
    if (person.name !== old?.name || !old) {
        person.name = clean(person.name);
        if (draft.cast.some(other => other.id !== id && spelling(other.value.name) === spelling(person.name))) return "Use a different name for each person.";
        if (draft.cast.some(other => list(other.value.aliases).some(alias => spelling(alias) === spelling(person.name)))) return aliasError;
    }
    if (person.from !== old?.from || person.born !== old?.born) {
        if (!dateFields(person, ["born", "from"], false, old)) return castDateError;
    }
    for (const field of ["animal", "speaks"]) {
        if (person[field] === old?.[field]) continue;
        if (person[field] == null) delete person[field];
        else if (typeof person[field] !== "boolean") return detailError;
    }
    for (const field of ["manner", "guardian", "appearance"]) {
        if (person[field] === old?.[field]) continue;
        if (!blank(person[field]) && !clean(person[field])) return detailError;
        put(person, field, clean(person[field]));
    }
    for (const [key, fields] of Object.entries(groups)) {
        if (!different(person[key], old?.[key])) continue;
        if (person[key] != null && !record(person[key])) return detailError;
        const group = { ...person[key] };
        for (const field of fields) {
            const value = group[field];
            if (value === old?.[key]?.[field]) continue;
            if (blank(value)) delete group[field];
            else if (key === "feels") {
                if (!level(value)) return feelingError;
                group[field] = Number(value);
            } else if (clean(value)) group[field] = clean(value);
            else return detailError;
        }
        put(person, key, Object.keys(group).length ? group : undefined);
    }
    for (const field of ["aliases", "qualifications", ...dated]) {
        if (!different(person[field], old?.[field])) continue;
        if (person[field] != null && !Array.isArray(person[field])) return detailError;
        const rows = list(person[field]);
        if (field === "aliases" || field === "qualifications") {
            if (rows.some(row => typeof row !== "string")) return detailError;
            const names = new Map();
            for (const name of rows.map(words).filter(Boolean)) {
                const key = spelling(name);
                if (field === "aliases" && (names.has(key) || draft.cast.some(other => spelling(other.value.name) === key))) return aliasError;
                if (!names.has(key)) names.set(key, name);
            }
            put(person, field, names.size ? [...names.values()] : undefined);
            continue;
        }
        const prior = new Set(list(old?.[field]).map(row => JSON.stringify(row)));
        const next = [];
        for (const row of rows) {
            if (prior.has(JSON.stringify(row))) next.push(row);
            else if (background.includes(field) && clean(row)) next.push(clean(row));
            else {
                if (!record(row)) return detailError;
                const entry = { ...row };
                const error = checkEntry(entry, field, draft, id);
                if (error) return error;
                next.push(entry);
            }
        }
        put(person, field, next.length ? next : undefined);
    }
    return "";
}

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

// Keep subjects separate from their similarly named skills. Removing an
// elective leaves any prior experience on the character intact.
const subjectNameError = "Give each subject a different name of up to 40 characters.";
const stageError = "Check the first and last stages. Each lesson must fit within its subject.";
const lessonError = "Give each lesson a name. Avoid repeating names or aliases in the same subject and stage.";
const stageKeys = ["fromStage", "throughStage"];
const inRange = (row, from, to) => stageKeys.every(key => blank(row[key])
    || Number.isInteger(Number(row[key])) && Number(row[key]) >= from && Number(row[key]) <= to)
    && (blank(row.fromStage) || blank(row.throughStage) || Number(row.fromStage) <= Number(row.throughStage));

function subjectProblem(original, draft) {
    const rows = draft.subjects;
    if (!Array.isArray(rows)) return "";
    const changed = different(rows, list(original?.subjects));
    // A chosen subject or known technique must still be available when
    // the playable profile is loaded, even if only the subject was edited.
    for (const { id, value: { play } } of draft.cast) {
        if (!play) continue;
        const old = original?.cast?.[id]?.play;
        if (!changed && !different(play.courseChoices, old?.courseChoices) && !different(play.learning, old?.learning)) continue;
        const find = name => rows.find(row => spelling(row.name) === spelling(name));
        if (list(play.courseChoices).some(choice => list(choice.subjects).some(name => !find(name)?.elective))
            || list(play.learning).some(one => !list(find(one.subject)?.lessons).some(lesson => spelling(lesson.name) === spelling(one.name)))) {
            return "Keep the electives and techniques used in Cast, or remove them from the character first.";
        }
    }
    if (!changed) return "";
    const stages = list(original?.stages?.names).length || 1;
    const subjects = new Set();
    for (const row of rows) {
        const key = spelling(row?.name);
        if (!key || subjects.has(key)) return subjectNameError;
        subjects.add(key);
        if (list(original?.subjects).some(subject => !different(row, subject))) continue;
        if (words(row.name).length > SKILL_NAME_MOST) return subjectNameError;
        if (!inRange(row, 1, stages)) return stageError;
        const names = new Map();
        for (const lesson of list(row.lessons)) {
            if (!clean(lesson?.name)) return lessonError;
            const first = Number(row.fromStage) || 1, last = Number(row.throughStage) || stages;
            if (!inRange(lesson, first, last)) return stageError;
            // The same technique can have another instructor or a new
            // assessment later, but only one definition applies on a day.
            const from = Number(lesson.fromStage) || first, to = Number(lesson.throughStage) || last;
            for (const value of [lesson.name, ...list(lesson.aliases)].map(words).filter(Boolean)) {
                const name = fold(value).replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
                if (!name) return lessonError;
                if (value.length > 100) return "Keep each technique and its other names to 100 characters or fewer.";
                const spans = names.get(name) ?? [];
                if (spans.some(span => span.from <= to && span.to >= from)) return lessonError;
                spans.push({ from, to });
                names.set(name, spans);
            }
        }
    }
    return "";
}

function subjectDefinition(row) {
    const tidy = (source, fields) => {
        const copy = { ...source, name: words(source.name) };
        for (const key of stageKeys) put(copy, key, blank(source[key]) ? undefined : Number(source[key]));
        for (const key of fields) put(copy, key, clean(source[key]));
        return copy;
    };
    const subject = tidy(row, ["what", "supplies", "permission"]);
    if (!subject.elective) delete subject.elective;
    const lessons = list(row.lessons).map(lesson => {
        const copy = tidy(lesson, ["teacher", "assessment", "equipment", "restricted", "alternative", "permission"]);
        const aliases = list(lesson.aliases).map(words).filter(Boolean);
        put(copy, "aliases", aliases.length ? aliases : undefined);
        return copy;
    });
    put(subject, "lessons", lessons.length ? lessons : undefined);
    return subject;
}

// The runtime can skip duplicate places or shorten an imported rule. Warn
// the author instead of silently dropping a requirement while they edit it.
const barrierFields = ["place", "item", "holder", "condition"];
function barrierProblem(original, { barriers }) {
    if (!Array.isArray(barriers) || !different(barriers, list(original?.barriers))) return "";
    if (barriers.length > BARRIERS_MOST) return "Keep at most 32 access rules.";
    const rules = storyBarriers(barriers);
    if (rules.length !== barriers.length) return "Give each access rule a different place name.";
    for (const [index, row] of barriers.entries()) {
        for (const key of barrierFields) {
            const text = words(row[key]).normalize("NFKC");
            if (text.length > (key === "condition" ? 180 : 80)) return "Use up to 80 characters for names and items, and 180 for a condition.";
            if (text !== (rules[index][key] ?? "")) return "Use a public name or phrase for each access requirement.";
        }
    }
    return "";
}

function checkLife(original, draft, start, prepared) {
    if (!draft) return "";
    const problem = profileProblem(original, draft) || subjectProblem(original, draft) || barrierProblem(original, draft);
    if (problem) return problem;
    // Deleting a target changes none of the rows referring to it. Check
    // the remaining links separately from validation of edited entries.
    const cast = new Map(draft.cast.map(row => [row.id, row.value]));
    for (const [id, value] of Object.entries(original?.cast ?? {})) {
        const next = cast.get(id);
        if (!next) {
            if (linkedInLife(draft, original, "cast", { id, value })) return castLinksError;
            continue;
        }
        if (clean(value.name) !== clean(next.name) && linkedCastName(draft, original, value.name)) return castLinksError;
        if (different(next.aliases, value.aliases) && list(value.aliases).some(alias =>
            !list(next.aliases).some(name => spelling(name) === spelling(alias)) && linkedCastName(draft, original, alias))) return castLinksError;
    }
    const events = new Set(draft.story.map(point => point.id));
    for (const point of list(original?.story)) {
        if (point.id && !events.has(point.id) && linkedInLife(draft, original, "story", point)) {
            return "Remove the links to this story event before deleting it.";
        }
    }
    for (const { id, value, skills } of draft.cast) {
        const old = original?.cast?.[id];
        if (!skills && !different(value, old)) continue;
        if ((!old || value.name !== old.name) && !clean(value.name) || (!old || value.is !== old.is) && !clean(value.is)) return "Name each person and give them a role.";
        const person = { ...value };
        if (different(person.requiredIn, old?.requiredIn)) {
            const ids = list(person.requiredIn);
            if (person.requiredIn != null && !Array.isArray(person.requiredIn) ||
                ids.some(key => !clean(key) || !list(original?.scenes).some(scene => scene.id === key))) return detailError;
            put(person, "requiredIn", ids.length ? [...new Set(ids)] : undefined);
        }
        const error = checkPerson(person, old, draft, id);
        if (error) return error;
        prepared?.set(id, person);
        const opening = old?.play ? person.play?.from || start : start;
        if (person.play && isGameDate(opening) && ["born", "from"].some(key =>
            (!old?.play || person[key] !== old[key]) && isGameDate(person[key]) && compareGameDates(person[key], opening) > 0)) {
            return "A playable person must be born and available by their starting date.";
        }
        if (value.play && (different(value.play, old?.play) || old?.born && !person.born) && (!clean(value.play.town) || !person.born &&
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
    const byId = new Map(draft.story.map(point => [point.id, point]));
    for (const point of draft.story) {
        const old = oldPoints.get(point.id);
        const changed = different(point, old);
        // A recovery event can move or lose an outcome while its patient is untouched.
        for (const one of list(point.conditions)) {
            const end = byId.get(one.ends);
            if (!changed && !different(end, oldPoints.get(one.ends))) continue;
            if (one.ends && (!end || end === point) || one.endOutcome && !list(end?.outcomes).some(result => result.id === one.endOutcome)) {
                return "Choose a different event and a valid outcome for recovery.";
            }
            if (end && !end.yearly && !point.yearly && isGameDate(end.date)
                && [point.date, one.from].some(day => isGameDate(day) && compareGameDates(day, end.date) > 0)) {
                return "Check when the condition starts and ends.";
            }
        }
        if (!changed) continue;
        if (!clean(point.title) || !clean(point.seen) || !point.yearly && !isGameDate(point.date)) {
            return "Give each event a title, a date and something the player can see.";
        }
        if (!point.yearly && point.date !== old?.date && isGameDate(start) && compareGameDates(point.date, start) <= 0) {
            return "A new event must come after the start of the game.";
        }
        if (list(point.outcomes).length !== storyOutcomes(point.outcomes).length) return "Give every outcome a result and each alternative a different trigger.";
        const triggers = new Map();
        for (const outcome of list(point.outcomes).slice(1)) {
            for (const when of list(outcome.when)) {
                const words = clean(when).normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();
                if (!clean(when)) continue;
                if (!words || triggers.has(words) && triggers.get(words) !== outcome) return "Give every outcome a result and each alternative a different trigger.";
                triggers.set(words, outcome);
            }
        }
        const terms = [
            ...list(point.outcomes).flatMap(one => ["about", "names", "places", "evidence", "conflicts", "secrets", "when"].map(key => one[key])),
            ...list(point.conditions).map(one => one.conflicts),
            point.challenge?.forbidden, point.challenge?.danger, point.challenge?.safe,
        ];
        if (terms.some(values => list(values).filter(clean).length > 12 || list(values).some(value => clean(value).length > 100))) {
            return "Use up to 12 phrases per field, with up to 100 characters each.";
        }
        if (list(point.challenge?.requires).some(pair => !clean(pair.after) || !clean(pair.action) || spelling(pair.after) === spelling(pair.action))) return "Give each prerequisite both steps.";
        if (list(point.clues).some(clean) && !list(point.answers).some(clean)) return "Add the answer these clues reveal.";
        for (const one of list(point.conditions)) {
            if (!clean(one.name) || !clean(one.text)) return "Choose who is affected and describe the visible effect.";
            if (one.outcome && !list(point.outcomes).some(result => result.id === one.outcome)) return "Choose an existing outcome for the condition.";
            if (one.from && !isGameDate(one.from) || one.until && !isGameDate(one.until)
                || one.until && [one.from, point.date].some(day => isGameDate(day) && compareGameDates(day, one.until) >= 0)) {
                return "Check when the condition starts and ends.";
            }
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
}

export const lifeProblem = (original, draft, start) => checkLife(original, draft, start);

export function lifePatch(original, draft, start) {
    if (!draft) return {};
    const prepared = new Map();
    const problem = checkLife(original, draft, start, prepared);
    if (problem) throw new Error(problem);
    const life = { ...original };
    if (Array.isArray(draft.barriers) && different(draft.barriers, list(original?.barriers))) {
        if (!draft.barriers.length) delete life.barriers;
        else life.barriers = storyBarriers(draft.barriers).map((rule, index) => {
            const row = { ...draft.barriers[index] };
            for (const key of barrierFields) put(row, key, rule[key]);
            return row;
        });
    }
    const subjects = list(original?.subjects);
    if (Array.isArray(draft.subjects) && different(draft.subjects, subjects)) {
        if (!draft.subjects.length) delete life.subjects;
        else life.subjects = draft.subjects.map(row => subjects.find(old => !different(old, row)) ?? subjectDefinition(row));
    }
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
            if (!prepared.has(id)) return [id, value];
            const person = prepared.get(id);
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
        const normalize = (key, transform) => {
            if (!different(point[key], old?.[key])) return;
            const value = transform(point[key]);
            if (value && (!Array.isArray(value) || value.length)) next[key] = value;
            else delete next[key];
        };
        normalize("challenge", storyChallenge);
        normalize("outcomes", storyOutcomes);
        normalize("conditions", storyConditions);
        for (const key of ["public", "headline"]) normalize(key, clean);
        for (const key of ["clues", "answers"]) normalize(key, values => list(values).map(clean).filter(Boolean));
        if (different(point.needs, old?.needs)) next.needs = list(point.needs).map(clean).filter(Boolean);
        if (different(point.who, old?.who)) next.who = list(point.who).map(clean).filter(Boolean);
        if (!old && !clean(point.truth)) next.truth = point.seen;
        return next;
    });
    // Even empty story and cast records turn on the scripted campaign. Drop
    // them when the author removes the last entry. Imported worlds can use
    // them to run their advanced rules without cast or events, so keep those.
    if (!draft.story.length && !draft.cast.length && (list(original?.story).length || Object.keys(original?.cast ?? {}).length)
        && Object.keys(life).every(key => ["sheet", "gauges", "things", "story", "cast", "subjects", "barriers"].includes(key))) {
        delete life.story;
        delete life.cast;
    }
    return (original || Object.keys(life).length) && different(life, original) ? { life } : {};
}
