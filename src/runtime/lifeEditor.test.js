/*! Orbis — the world a scenario author edits, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { addLifeRow, lifeDraft, lifePatch, lifeProblem, linkedCastName, linkedInLife, skillsIn } from "./lifeEditor.js";
import { factsAhead, livesInWorld, personFromCast, storyDue, storyHolds, thereIn } from "./lifeWorld.js";
import { castRows, startStats, withProfileChanges } from "./lifeProfile.js";

const start = "2026-05-01";
test("access rules keep their source, conditions and imported settings across edits", () => {
    const original = {
        barriers: [{ place: "Vault", holder: "Chief Lin", item: "Brass key", custom: { floor: 2 } }],
        cast: { lin: { name: "Chief Lin", is: "Supervisor" } },
    };
    const draft = addLifeRow(lifeDraft(original), "barriers");
    draft.barriers[1] = { place: " Clean   room ", item: " Red badge ", holder: "Site manager ", condition: "The alarm is off. " };
    const { life } = lifePatch(original, draft, start);
    assert.deepEqual(life.barriers, [original.barriers[0],
        { place: "Clean room", item: "Red badge", holder: "Site manager", condition: "The alarm is off." }]);
    assert.deepEqual(lifePatch(life, lifeDraft(life), start), {});
    const legacy = lifeDraft(life);
    delete legacy.barriers;
    legacy.things = ["Desk"];
    assert.deepEqual(lifePatch(life, legacy, start).life.barriers, life.barriers);
    const edit = lifeDraft(life);
    assert.ok(linkedInLife(edit, life, "cast", edit.cast[0]));
    edit.cast[0] = { ...edit.cast[0], value: { ...edit.cast[0].value, name: "Nora" } };
    assert.throws(() => lifePatch(life, edit, start), /links/);
    edit.barriers[0] = { ...edit.barriers[0], holder: "", item: " " };
    assert.deepEqual(lifePatch(life, edit, start).life.barriers[0], { place: "Vault", custom: { floor: 2 } });
    assert.equal(life.barriers[0].holder, "Chief Lin");
    edit.barriers = [];
    assert.equal(lifePatch(life, edit, start).life.barriers, undefined);
});

test("an invalid access rule cannot silently lose a required item, source or condition", () => {
    const rules = Array.from({ length: 32 }, (_, i) => ({ place: "Gate " + i }));
    assert.equal(lifeProblem(null, { ...lifeDraft(), barriers: rules }, start), "");
    for (const barriers of [
        [{ place: " " }], [{ place: "North gate" }, { place: "NORTH-GATE" }],
        [{ place: "A".repeat(81) }], [{ place: "Vault", item: "K".repeat(81) }],
        [{ place: "Vault", holder: "L".repeat(81) }], [{ place: "Vault", condition: "C".repeat(181) }],
        [{ place: "Gate", item: "[Private] key" }], [{ place: "Gate", condition: "..." }],
        [...rules, { place: "South gate" }],
    ]) {
        const draft = { ...lifeDraft(), barriers };
        assert.ok(lifeProblem(null, draft, start));
        assert.throws(() => lifePatch(null, draft, start));
    }
});

test("the editor saves stage-specific instructors, tools and practice limits without changing older subjects", () => {
    const original = {
        stages: { day: "09-01", names: ["Beginner", "Intermediate", "Advanced"] },
        subjects: [{ name: "Design", hints: ["Keep this note."], custom: { a: 1 } }],
    };
    const draft = addLifeRow(lifeDraft(original), "subjects");
    const lesson = {
        name: " Set   type ", fromStage: "2", throughStage: "2", teacher: "Supervisor", assessment: "Observed practical",
        equipment: "Hand press", restricted: "Only in the workshop.", permission: "Press permit",
        alternative: "Draw the layout.", aliases: ["Typesetting", "", "  set a page "], extra: 3,
    };
    draft.subjects[1] = {
        name: " Printing ", elective: true, what: "Print a book", supplies: "Paper and ink", permission: "Registrar",
        fromStage: "2", lessons: [lesson, { name: "Set type", fromStage: 3, teacher: "Foreman" }],
    };
    const { life } = JSON.parse(JSON.stringify(lifePatch(original, draft, start)));
    assert.deepEqual(life.subjects[0], original.subjects[0]);
    assert.equal(life.subjects[1].name, "Printing");
    assert.equal(life.subjects[1].fromStage, 2);
    assert.deepEqual(life.subjects[1].lessons[0], { ...lesson, name: "Set type", aliases: ["Typesetting", "set a page"], fromStage: 2, throughStage: 2 });
    assert.deepEqual(lifePatch(life, lifeDraft(life), start), {});
    const legacy = lifeDraft(life);
    delete legacy.subjects;
    assert.deepEqual(lifePatch(life, legacy, start), {});
    const changed = lifeDraft(life);
    changed.subjects[1] = { ...changed.subjects[1], lessons: [], permission: "", throughStage: "" };
    const clean = lifePatch(life, changed, start).life.subjects[1];
    assert.deepEqual(clean, { name: "Printing", elective: true, what: "Print a book", supplies: "Paper and ink", fromStage: 2 });
    assert.equal(life.subjects[1].lessons.length, 2);
    changed.subjects = [];
    assert.equal(lifePatch(life, changed, start).life.subjects, undefined);
});

test("the editor refuses ambiguous techniques and impossible stage ranges", () => {
    const original = { stages: { day: "09-01", names: ["One", "Two", "Three"] } };
    const draft = lifeDraft(original);
    for (const subjects of [
        [{ name: " " }], [{ name: "Joinery" }, { name: "joinery " }], [{ name: "Joinery", fromStage: 4 }],
        [{ name: "Joinery", fromStage: 2, throughStage: 1 }],
        [{ name: "Joinery", fromStage: 2, lessons: [{ name: "Fit", fromStage: 1 }] }],
        [{ name: "Joinery", lessons: [{ name: "Fit", throughStage: 1.2 }] }],
        [{ name: "Joinery", lessons: [{ name: "" }] }],
        [{ name: "Joinery", lessons: [{ name: "Fit", throughStage: 2 }, { name: "Fit", fromStage: 2 }] }],
        [{ name: "Joinery", lessons: [{ name: "Fit" }, { name: "Finish", aliases: ["fit"] }] }],
        [{ name: "Joinery", lessons: [{ name: "Fit frame" }, { name: "Finish", aliases: ["fit-frame"] }] }],
        [{ name: "Joinery", lessons: [{ name: "Fit", aliases: ["x".repeat(101)] }] }],
    ]) {
        const invalid = { ...draft, subjects };
        assert.ok(lifeProblem(original, invalid, start));
        assert.throws(() => lifePatch(original, invalid, start));
    }
});

test("linked prior study survives edits and guards against orphaned choices and techniques", () => {
    const original = {
        subjects: [{ name: "Repair", elective: true, lessons: [{ name: "Patch a tyre" }] }],
        cast: { player: { name: "Lee", is: "Trainee", play: {
            courseChoices: [{ subjects: ["Repair"] }], learning: [{ subject: "Repair", name: "Patch a tyre", state: "seen" }],
        } } },
    };
    const draft = lifeDraft(original);
    assert.ok(linkedInLife(draft, original, "subjects", draft.subjects[0]));
    for (const patch of [{ name: "Repairs" }, { lessons: [] }, { elective: false }]) {
        const subjects = [{ ...draft.subjects[0], ...patch }];
        assert.throws(() => lifePatch(original, { ...draft, subjects }, start), /Cast/);
    }
    assert.deepEqual(lifePatch(original, draft, start), {});
});

test("the author's object list reaches the real check for future conditions on save and reopen", () => {
    const draft = addLifeRow(lifeDraft(), "story", "2026-05-07");
    const need = "The footbridge is open.";
    Object.assign(draft.story[0], { title: "The crossing", seen: "The walkers gather.", needs: [need] });
    const checks = (life, said) => factsAhead(life, null, start, { said });
    const said = "I close the footbridge.";
    assert.deepEqual(checks(lifePatch(null, draft, start).life, said), []);
    draft.things = [" footbridge ", "", "Footbridge", "bus stop"];
    const { life } = JSON.parse(JSON.stringify(lifePatch(null, draft, start)));
    const reopened = lifeDraft(life);
    assert.deepEqual(reopened.things, ["footbridge", "bus stop"]);
    assert.deepEqual(checks(life, said), [need]);
    assert.deepEqual(checks(life, "I stop at the bus stop."), []);
    assert.deepEqual(checks(life, "I close the road."), []);
    assert.deepEqual(lifePatch(life, reopened, start), {});
    reopened.things = [""];
    const cleared = lifePatch(life, reopened, start).life;
    assert.equal(cleared.things, undefined);
    assert.deepEqual(checks(cleared, said), []);
    assert.deepEqual(life.things, ["footbridge", "bus stop"]);
});

const names = ["Lou Lane", "Mar Brown", "Del Silva", "Jin Day", "Flo Dale"];
function newsroom() {
    let draft = lifeDraft();
    for (const name of names) {
        draft = addLifeRow(draft, "cast");
        draft.cast.at(-1).value = { name, is: "reporter", wants: "An interview with the mayor" };
    }
    draft.cast[0].value.play = { age: "35", town: "Portstown" };
    draft.cast[0].skills = [{ name: "Shorthand", value: "31.5" }];
    for (const [i, title] of ["A tip", "An interview", "Deadline"].entries()) {
        draft = addLifeRow(draft, "story", "2026-05-0" + (2 + i * 3));
        Object.assign(draft.story.at(-1), {
            title, where: "Newsroom", who: [names[0], names[i + 1]], seen: "A reporter calls {name} over.",
            truth: "The mayor has resigned.", ...(i === 1 ? { opens: "Which question do you ask?", needs: ["A source is willing to talk.", ""], rests: ["event-1"] } : {}),
        });
    }
    return draft;
}

test("a five-person newsroom reaches the actual cast, calendar, visibility and pause readers", () => {
    const { life } = lifePatch(undefined, newsroom(), start);
    assert.equal(Object.keys(life.cast).length, 5);
    const person = personFromCast(life, "cast-1");
    assert.equal(person.age, 35);
    assert.equal(person.town, "Portstown");
    assert.equal(person.skills.find(skill => skill.name === "Shorthand").value, 31.5);
    assert.equal(personFromCast(life, "cast-2"), null);
    const due = storyDue(life, null, person, { from: start, to: "2026-05-10" });
    assert.deepEqual(due.map(point => point.title), ["A tip", "An interview", "Deadline"]);
    assert.equal(storyHolds(due).id, "event-2");
    assert.equal(due[1].seen, "A reporter calls Lou Lane over.");
    assert.doesNotMatch(due[1].seen, /resigned/);
    assert.deepEqual(due[1].needs, ["A source is willing to talk."]);
    assert.deepEqual(due[1].rests, ["event-1"]);
    assert.equal(thereIn(life, due[0], person).some(one => one.name === "Mar Brown"), true);
    assert.deepEqual(lifePatch(life, lifeDraft(life), start), {});
});

test("a non-playable editor can have a calendar, a voice, dated knowledge and a one-way relationship", () => {
    const draft = newsroom();
    Object.assign(draft.cast[4].value, {
        manner: " Watches the door. ", voice: { way: " in clipped phrases ", calls: " kid " },
        aliases: [" Chief  Dale ", "", "Flo"], born: "1982-1-1", from: " 2026-5-1 ",
        guardian: " Her aunt ", appearance: " Green glasses ",
        reactions: { danger: " Get everyone out. ", misconduct: " Ask for a correction. " },
        qualifications: [" First  aid ", "first aid ", ""], feels: { all: "0", "Lou Lane": 24 },
        about: [" Former photographer. ", { text: " Leads the desk. ", by: " event-1 ", from: "2026-5-2", to: "" }],
        friends: [{ text: " She used to work nights. ", from: "", to: "2026-06-30" }],
        keeps: [" Protected a source. "],
        gone: [{ from: "12-20", to: "01-02" }], school: [{ from: start, to: "", by: "" }], noMail: [{ from: start, to: "2026-05-06", by: "" }],
        affiliations: [{ key: " Desk ", value: " City ", by: "event-1" }],
        relationships: [{ id: "cast-2", text: " Her apprentice. ", feels: "75" }],
        roles: [{ text: " Safety officer ", minStage: "2", requires: " First   aid ", by: "event-2" },
            { text: " Pilot ", minStage: "0", requires: " Flight licence " }],
    });
    const before = structuredClone(draft);
    const { life } = JSON.parse(JSON.stringify(lifePatch(undefined, draft, start)));
    assert.deepEqual(draft, before);
    assert.deepEqual(life.cast["cast-5"], {
        name: "Flo Dale", is: "reporter", wants: "An interview with the mayor",
        manner: "Watches the door.", voice: { way: "in clipped phrases", calls: "kid" },
        aliases: ["Chief Dale", "Flo"], born: "1982-01-01", from: start, guardian: "Her aunt", appearance: "Green glasses",
        reactions: { danger: "Get everyone out.", misconduct: "Ask for a correction." },
        qualifications: ["First aid"], feels: { all: 0, "Lou Lane": 24 },
        about: ["Former photographer.", { text: "Leads the desk.", by: "event-1", from: "2026-05-02" }],
        friends: [{ text: "She used to work nights.", to: "2026-06-30" }], keeps: ["Protected a source."],
        gone: [{ from: "12-20", to: "01-02" }], school: [{ from: start }], noMail: [{ from: start, to: "2026-05-06" }],
        affiliations: [{ key: "Desk", value: "City", by: "event-1" }],
        relationships: [{ id: "cast-2", text: "Her apprentice.", feels: 75 }],
        roles: [{ text: "Safety officer", minStage: 2, requires: "First aid", by: "event-2" },
            { text: "Pilot", requires: "Flight licence" }],
    });
    assert.equal(life.cast["cast-2"].relationships, undefined);
    assert.equal(personFromCast(life, "cast-5"), null);
    assert.deepEqual(lifePatch(life, lifeDraft(life), start), {});
});

test("a change preserves other imported cast details, including unknown attributes and old records", () => {
    const original = { cast: {
        lee: { name: " Lee ", is: "artist", voice: { way: " in rhyme ", calls: "dear", accent: "local" },
            manner: " Reserved ", power: { source: "light" }, aliases: ["L", "L"], feels: { all: 101, Pat: 83 },
            about: [{ text: "Old", by: "lost", source: 1 }, "  Former chef  "],
            affiliations: [{ key: "Team", value: "Blue", code: 9 }], gone: [{ by: "lost" }] },
        pat: { name: "Pat", role: "legacy" },
    } };
    const before = structuredClone(original);
    const draft = lifeDraft(original);
    const lee = original.cast.lee;
    draft.cast[0].value = { ...lee, voice: { ...lee.voice, calls: " " }, guardian: " Aunt May ",
        about: [...lee.about, { text: " Paints signs. " }],
        affiliations: [{ ...lee.affiliations[0], value: " Red " }] };
    draft.cast[1].value = { ...original.cast.pat, appearance: " Tall " };
    const { life } = lifePatch(original, draft, start);
    assert.deepEqual(original, before);
    assert.deepEqual(life.cast.lee, { ...lee, voice: { way: " in rhyme ", accent: "local" }, guardian: "Aunt May",
        about: [...lee.about, { text: "Paints signs." }], affiliations: [{ key: "Team", value: "Red", code: 9 }] });
    assert.deepEqual(life.cast.pat, { ...original.cast.pat, appearance: "Tall" });
    const clear = lifeDraft(life);
    clear.cast[0].value = { ...life.cast.lee, guardian: "", feels: { ...lee.feels, all: "" }, gone: [] };
    const saved = lifePatch(life, clear, start).life.cast.lee;
    assert.equal("guardian" in saved, false);
    assert.equal("gone" in saved, false);
    assert.deepEqual(saved.feels, { Pat: 83 });
});

test("validate only changed details, including calendar ranges, numbers, aliases and event links", () => {
    for (const changes of [
        { born: "1999-02-29" }, { from: "2026-04-31" }, { born: "2026-07-01", from: start },
        { aliases: ["Chief", "  ＣHIEF "] }, { aliases: ["Lou  lane"] }, { aliases: ["Flo Dale"] },
        { feels: { all: "-1" } }, { feels: { all: "1.5" } },
        { about: [{ text: " ", by: "event-1" }] }, { friends: [" "] }, { keeps: [{ text: "Fact.", by: "missing" }] },
        { noMail: [{ from: start, to: "2026-03-31" }] }, { school: [{}] }, { gone: [{ from: "12-20" }] }, { school: [{ from: "02-30", to: "03-01" }] },
        { gone: [{ from: "-0001-01-01", to: "-0002-01-01" }] },
        { affiliations: [{ key: "Desk", value: "" }] }, { roles: [{ text: "Staff", minStage: "1.5" }] },
        { roles: [{ text: "Staff", minStage: "-1" }] }, { roles: [{ text: "Staff", minStage: "soon" }] },
        { relationships: [{ id: "cast-1", text: "Friend", feels: 101 }] },
        { relationships: [{ id: "cast-5", text: "Friend" }] }, { relationships: [{ id: "lost", text: "Friend" }] },
    ]) {
        const draft = newsroom();
        Object.assign(draft.cast[4].value, changes);
        assert.ok(lifeProblem(undefined, draft, start), JSON.stringify(changes));
        assert.throws(() => lifePatch(undefined, draft, start));
    }
    const draft = newsroom();
    draft.cast[0].value.aliases = ["Scoop"];
    draft.cast[4].value.aliases = ["Scoop"];
    const life = lifePatch(undefined, draft, start).life;
    const edited = lifeDraft(life);
    edited.cast[4].value = { ...edited.cast[4].value, name: "Scoop" };
    assert.match(lifeProblem(life, edited, start), /aliases/);
});

test("relationship IDs permit renames but protect their target, and rules keep names and aliases attached", () => {
    const draft = newsroom();
    draft.cast[0].value.relationships = [{ id: "cast-5", text: "Mentor" }];
    draft.cast[4].value.aliases = ["Chief"];
    const { life } = lifePatch(undefined, draft, start);
    const edit = lifeDraft(life);
    assert.ok(linkedInLife(edit, life, "cast", edit.cast[4]));
    assert.equal(linkedCastName(edit, life, "Flo Dale"), false);
    edit.cast[4].value = { ...edit.cast[4].value, name: "Flo Lea" };
    assert.equal(lifePatch(life, edit, start).life.cast["cast-5"].name, "Flo Lea");
    edit.cast.pop();
    assert.throws(() => lifePatch(life, edit, start), /links/);
    edit.cast[0].value = { ...edit.cast[0].value, relationships: [] };
    assert.ok(lifePatch(life, edit, start).life);
    const names = lifeDraft(life);
    names.cast[1].value = { ...names.cast[1].value, name: "Jane" };
    assert.ok(linkedCastName(names, life, "Mar Brown"));
    assert.throws(() => lifePatch(life, names, start), /links/);
    const aliases = lifeDraft(life);
    aliases.story[0] = { ...aliases.story[0], who: ["Chief"] };
    aliases.cast[4].value = { ...aliases.cast[4].value, aliases: ["Editor"] };
    assert.throws(() => lifePatch(life, aliases, start), /links/);
});

test("a playable start needs a valid birth date or age and cannot precede arrival", () => {
    const draft = newsroom();
    const player = draft.cast[0].value;
    delete player.play.age;
    player.born = "1996-03-01";
    player.from = "2026-05-02";
    assert.throws(() => lifePatch(undefined, draft, start), /starting date/);
    player.from = "";
    const { life } = lifePatch(undefined, draft, start);
    const edit = lifeDraft(life);
    edit.cast[0].value = { ...life.cast["cast-1"], born: "" };
    assert.throws(() => lifePatch(life, edit, start), /age/);
    edit.cast[0].value.play = { ...player.play, town: "Portstown", age: "30" };
    assert.equal(lifePatch(life, edit, start).life.cast["cast-1"].play.age, 30);
});

test("affiliations work independently and keep linked tagged fields intact", () => {
    const draft = newsroom();
    draft.sheet.push({ key: "Desk", tag: true });
    draft.cast[3].value.affiliations = [{ key: "desk", value: "City" }];
    const { life } = lifePatch(undefined, draft, start);
    const edit = lifeDraft(life);
    assert.ok(linkedInLife(edit, life, "sheet", edit.sheet[0]));
    edit.sheet = [];
    assert.throws(() => lifePatch(life, edit, start), /links/);
    edit.cast[3].value = { ...edit.cast[3].value, affiliations: [{ key: "Group", value: "City" }] };
    assert.equal(lifePatch(life, edit, start).life.sheet, undefined);
});

test("all dated details protect their story event until the link is removed", () => {
    for (const field of ["about", "friends", "keeps", "school", "gone", "roles", "affiliations", "relationships"]) {
        const draft = newsroom();
        const entry = field === "affiliations" ? { key: "Desk", value: "City" }
            : field === "relationships" ? { id: "cast-1", text: "Friend" } : { text: "Appointed" };
        draft.cast[4].value[field] = [{ ...entry, by: "event-3" }];
        const { life } = lifePatch(undefined, draft, start);
        const edit = lifeDraft(life);
        assert.ok(linkedInLife(edit, life, "story", edit.story.at(-1)), field);
        edit.story.pop();
        assert.throws(() => lifePatch(life, edit, start), /links/, field);
        edit.cast[4].value = { ...edit.cast[4].value, [field]: [] };
        assert.equal(lifePatch(life, edit, start).life.story.length, 2);
    }
});

test("editing a playable role updates the inherited job and biography when the scenario is reopened", () => {
    let { life } = lifePatch(undefined, newsroom(), start);
    for (const role of ["editor", "publisher"]) {
        const original = structuredClone(life);
        const draft = lifeDraft(life);
        draft.cast[0].value = { ...draft.cast[0].value, is: role };
        const saved = lifePatch(life, draft, start).life;
        assert.deepEqual(life, original, "the draft shares the original play record");
        assert.deepEqual(draft.cast[0].value.play, original.cast["cast-1"].play);
        life = JSON.parse(JSON.stringify(saved));
        const person = personFromCast(life, "cast-1");
        assert.equal(person.work, role);
        assert.equal(person.about, role);
        assert.equal(person.diary[0].title, role);
        assert.equal(person.diary[0].date, start);
        assert.deepEqual(lifePatch(life, lifeDraft(life), start), {});
    }
});

test("a new role leaves separately authored work and biography intact, independently of other edits", () => {
    for (const authored of [
        { work: "night correspondent" },
        { about: "Grew up above the print shop." },
        { work: "Reporter", about: "reporter on the city desk" },
    ]) {
        const { life } = lifePatch(undefined, newsroom(), start);
        const play = life.cast["cast-1"].play;
        Object.assign(play, authored, { skills: { Shorthand: 68 }, from: "2026-06-01" });
        const draft = lifeDraft(life);
        draft.cast[0].value = { ...draft.cast[0].value, is: "editor", play: { ...play, town: "Little Port" } };
        const edited = lifePatch(life, draft, start).life;
        assert.deepEqual(edited.cast["cast-1"].play, {
            ...play, town: "Little Port", work: "editor", about: "editor", ...authored,
        });
        const person = personFromCast(edited, "cast-1");
        assert.equal(person.work, authored.work ?? "editor");
        assert.equal(person.about, authored.about ?? "editor");
        assert.equal(person.skills.find(skill => skill.name === "Shorthand").value, 68);
    }
});

test("an explicit biography takes precedence when a person becomes playable or changes role", () => {
    const initial = newsroom();
    initial.cast[0].value.play.about = "A photographer learning to write.";
    const { life } = lifePatch(undefined, initial, start);
    assert.equal(life.cast["cast-1"].play.about, "A photographer learning to write.");
    const draft = lifeDraft(life);
    const row = draft.cast[0].value;
    draft.cast[0].value = { ...row, is: "editor", play: { ...row.play, work: "staff writer" } };
    const saved = lifePatch(life, draft, start).life;
    assert.equal(saved.cast["cast-1"].play.work, "staff writer");
    assert.equal(saved.cast["cast-1"].play.about, row.play.about);
    assert.equal(saved.cast["cast-2"].play, undefined);
});

test("an untouched blank form or adding then removing the only person never turns on a scripted life", () => {
    assert.deepEqual(lifePatch(undefined, null, start), {});
    const draft = addLifeRow(lifeDraft(), "cast");
    assert.ok(lifeProblem(undefined, draft, start));
    draft.cast.pop();
    assert.deepEqual(lifePatch(undefined, draft, start), {});
    assert.equal(livesInWorld(lifePatch(undefined, draft, start)), null);
});

test("editing one skill keeps advanced settings, stable links and an unedited annual event intact", () => {
    const { life } = lifePatch(undefined, newsroom(), start);
    life.cast["cast-1"].skills = { Shorthand: { value: 40, talent: "gifted", practice: "daily" }, Cycling: 25 };
    life.cast["cast-1"].play.people = [{ id: "cast-5", feels: 84 }];
    life.cast["cast-1"].voice = { way: "very quietly" };
    life.scenes = [{ id: "news", with: ["cast-3"] }];
    life.story.push({ id: "annual", yearly: { from: 2026, to: 2030 }, date: "01-01", sets: { key: "Rank" } });
    const saved = structuredClone(life);
    const draft = lifeDraft(life);
    assert.ok(linkedInLife(draft, life, "cast", draft.cast[4]));
    assert.ok(linkedInLife(draft, life, "story", draft.story[0]));
    const first = draft.cast[0];
    first.skills = skillsIn(first);
    first.skills[0].value = "47";
    const written = lifePatch(life, draft, start).life;
    assert.deepEqual(life, saved);
    saved.cast["cast-1"].skills.Shorthand.value = 47;
    assert.deepEqual(written, saved);
    draft.story.pop();
    draft.story.pop();
    assert.equal(addLifeRow(draft, "story", start, life).story.at(-1).id, "event-4");
});

test("invalid names, unfinished choices and inconsistent timelines are caught before save", () => {
    for (const edit of [
        d => { d.cast[1].value.name = "  LOU lane"; },
        d => { d.cast[0].value.play.age = "eight"; },
        d => { d.cast[0].skills[0].value = 101; },
        d => { d.cast[0].skills.push({ name: "shorthand", value: 1 }); },
        d => { d.story[0].date = "2026-02-30"; },
        d => { d.story[0].date = start; },
        d => { d.story[1].opens = " "; },
        d => { d.story[1].rests = ["event-3"]; },
        d => { d.story[1].rests = ["missing"]; },
    ]) {
        const draft = newsroom();
        edit(draft);
        assert.throws(() => lifePatch(undefined, draft, start));
    }
});

function festival() {
    const draft = lifeDraft();
    draft.sheet = [
        { key: "Prize year", type: "number", when: { key: "Winner", value: "Yes" }, dynamic: true },
        { key: "Winner", type: "choice", of: ["Yes", " No ", ""], initial: "No", dynamic: true, asks: "A victory at the festival changes this." },
        { key: "District", type: "text", initial: "Riverbank" },
    ];
    draft.gauges = [{ name: "Energy", usual: "70", what: "Rest helps." }, { name: "Fatigue", usual: "0" }];
    draft.cast = [
        { id: "lou", value: { name: "Lou", is: "painter", play: { town: "Port", age: 18, sheet: { Winner: "yes", "Prize year": "2025" }, gauges: { Energy: "0" } } } },
        { id: "mar", value: { name: "Mar", is: "writer", play: { town: "Port", age: 45 } } },
    ];
    return draft;
}

test("conditional fields, AI instructions, stat defaults and individual overrides survive reopening", () => {
    const draft = festival();
    const { life } = JSON.parse(JSON.stringify(lifePatch(undefined, draft, start)));
    assert.deepEqual(life.cast.lou.play.gauges, { Energy: 0 });
    assert.equal(life.cast.lou.play.sheet.Winner, "Yes");
    assert.deepEqual(life.sheet[1].of, ["Yes", "No"]);
    assert.deepEqual(castRows(life, life.cast.lou.play), [
        { key: "Prize year", value: "2025" }, { key: "Winner", value: "Yes" }, { key: "District", value: "Riverbank" },
    ]);
    assert.deepEqual(castRows(life, life.cast.mar.play), [{ key: "Winner", value: "No" }, { key: "District", value: "Riverbank" }]);
    assert.deepEqual(startStats(life, life.cast.lou.play.gauges), { Energy: 0, Fatigue: 0 });
    assert.deepEqual(startStats(life, life.cast.mar.play.gauges), { Energy: 70, Fatigue: 0 });
    assert.equal(life.sheet[1].asks, draft.sheet[1].asks);
    assert.equal(life.sheet[1].dynamic, true);
    assert.equal(life.gauges[0].what, draft.gauges[0].what);
    assert.deepEqual(lifePatch(life, lifeDraft(life), start), {});
});

test("character definitions alone do not create empty cast or story records and can be cleared", () => {
    const draft = addLifeRow(addLifeRow(lifeDraft(), "sheet"), "gauges");
    assert.ok(lifeProblem(undefined, draft, start));
    draft.sheet[0].key = " School ";
    draft.gauges[0].name = "Will";
    const { life } = lifePatch(undefined, draft, start);
    assert.deepEqual(life, { sheet: [{ key: "School", type: "text" }], gauges: [{ name: "Will", usual: 50 }] });
    assert.deepEqual(lifePatch(life, lifeDraft(), start), { life: {} });
    assert.deepEqual(lifePatch(life, { cast: [], story: [] }, start), {});
    assert.deepEqual(lifePatch({ ...life, world: "Old town" }, lifeDraft(), start), { life: { world: "Old town" } });
});

test("a running total starts at zero unless the preset or cast member specifies another whole number", () => {
    const draft = festival();
    const goals = { key: "Goals", type: "number", dynamic: true, additive: true, initial: "" };
    draft.sheet.push(goals);
    draft.cast[0].value.play.sheet.Goals = "12";
    const saved = lifePatch(undefined, draft, start).life;
    assert.deepEqual(saved.sheet.at(-1), { ...goals, initial: "0" });
    assert.deepEqual(castRows(saved, saved.cast.mar.play).at(-1), { key: "Goals", value: "0" });
    assert.deepEqual(castRows(saved, saved.cast.lou.play).at(-1), { key: "Goals", value: "12" });
    const lou = personFromCast(saved, "lou");
    const scored = withProfileChanges(lou, saved, [{ key: "Goals", value: "2" }, { key: "Prize year", value: "2026" }]);
    assert.deepEqual(scored.sheet.at(-1), { key: "Goals", value: "14" });
    assert.deepEqual(scored.sheet[0], { key: "Prize year", value: "2026" });
    assert.equal(lou.sheet.at(-1).value, "12");
    assert.deepEqual(lifePatch(saved, lifeDraft(saved), start), {});
    goals.initial = "121";
    assert.equal(lifePatch(undefined, draft, start).life.sheet.at(-1).initial, "121");
    for (const invalid of ["-1", "0.25", "9007199254740992"]) {
        goals.initial = invalid;
        draft.cast[0].value.play.sheet.Goals = "0";
        assert.throws(() => lifePatch(undefined, draft, start), /Totals/);
        goals.initial = "0";
        draft.cast[0].value.play.sheet.Goals = invalid;
        assert.throws(() => lifePatch(undefined, draft, start), /Totals/);
    }
});

test("leaving the running total mode clears the flag and restores ordinary number behavior", () => {
    const draft = lifeDraft();
    const total = { key: "Balance", type: "number", dynamic: true, additive: true };
    draft.sheet.push(total);
    const saved = lifePatch(undefined, draft, start).life;
    for (const changed of [{ dynamic: false }, { additive: false }, { type: "text" }, { type: "choice", of: ["-2.5", "2"] }]) {
        draft.sheet[0] = { ...total, ...changed, initial: "-2.5" };
        const field = lifePatch(saved, draft, start).life.sheet[0];
        assert.equal(Object.hasOwn(field, "additive"), false);
        assert.equal(field.initial, "-2.5");
    }
});

test("a field or stat in use remains linked to cast, conditions, residences and story decisions", () => {
    const { life } = lifePatch(undefined, festival(), start);
    life.story = [{ id: "award", sets: { key: "School" } }];
    life.stages = { place: { lives: "A cottage in {District}." } };
    life.sheet.push({ key: "School", of: ["None", "Hill"], unset: "None", for: ["student"], custom: true });
    const original = structuredClone(life);
    const draft = lifeDraft(life);
    for (const row of draft.sheet) assert.ok(linkedInLife(draft, life, "sheet", row));
    assert.ok(linkedInLife(draft, life, "gauges", draft.gauges[0]));
    draft.gauges.shift();
    assert.throws(() => lifePatch(life, draft, start), /links/);
    draft.cast[0].value = { ...draft.cast[0].value, play: { ...draft.cast[0].value.play, gauges: {} } };
    const saved = lifePatch(life, draft, start).life;
    assert.equal(saved.cast.lou.play.gauges, undefined);
    assert.deepEqual(saved.sheet, original.sheet);
    assert.deepEqual(life, original);
    draft.sheet[3] = { ...draft.sheet[3], key: "Department" };
    assert.throws(() => lifePatch(life, draft, start), /links/);
});

test("the editor blocks invalid definitions, choices, cycles and overrides before saving", () => {
    for (const edit of [
        d => { d.sheet[0].key = "__proto__"; },
        d => { d.sheet[0].key = "Constructor"; },
        d => { d.sheet[0].key = "A".repeat(31); },
        d => { d.sheet[0].key = "district "; },
        d => { d.sheet[0].initial = "next year"; },
        d => { d.sheet[0].when.key = "Absent"; },
        d => { d.sheet[0].when.value = "Maybe"; },
        d => { d.sheet[1].when = { key: "Prize year", value: "2018" }; },
        d => { d.sheet[1].of = []; },
        d => { d.sheet[1].of.push("yes"); },
        d => { d.sheet[1].initial = "Maybe"; },
        d => { d.gauges[0].name = "Mood"; },
        d => { d.gauges[0].name = "District"; },
        d => { d.gauges[1].usual = ""; },
        d => { d.gauges[1].usual = 101; },
        d => { d.gauges = Array.from({ length: 6 }, (_, i) => ({ name: String(i), usual: 20 })); },
        d => { d.sheet = Array.from({ length: 15 }, (_, i) => ({ key: String(i), type: "text" })); },
        d => { d.cast[0].value.play.gauges.Energy = "-1"; },
        d => { d.cast[0].value.play.sheet.Winner = "Maybe"; },
    ]) {
        const draft = festival();
        edit(draft);
        assert.throws(() => lifePatch(undefined, draft, start), Error, String(edit));
    }
});

test("speech is an optional boolean override on supporting cast members", () => {
    const draft = lifeDraft();
    const one = { name: "The messenger", is: "A mechanical bird", animal: true, speaks: false };
    draft.cast.push({ id: "post", value: one });
    assert.deepEqual(lifePatch(null, draft, start).life.cast.post, one);
    one.speaks = "yes";
    assert.ok(lifeProblem(null, draft, start));
    one.speaks = true;
    delete one.animal;
    assert.deepEqual(lifePatch(null, draft, start).life.cast.post, one);
});

const incidentDraft = () => {
    const draft = lifeDraft();
    draft.story.push({
        id: "bridge", date: "2026-05-05", title: "The bridge", seen: "A beam cracks.",
        truth: "A private test weakened the beam.", public: "The path is closed.", headline: "Road closed",
        clues: ["blue paint"], answers: ["the inspection crew"], who: ["Tali"],
        outcomes: [
            { id: "fell", result: "A beam fell.", evidence: ["fell"], names: ["Tali"], places: ["river"], secrets: ["private test"] },
            { id: "saved", result: "The bridge held.", when: ["raised the jack"] },
        ],
        challenge: { rules: "Secure the ropes.", requires: [{ after: "tie the rope", action: "pull" }], danger: ["the beam slips"] },
        conditions: [{ name: "Tali", text: "In a splint.", state: "bed", visits: "brief", outcome: "fell", ends: "visit", endOutcome: "healed" }],
    }, {
        id: "visit", date: "2026-05-09", title: "A visit", seen: "A nurse calls.",
        outcomes: [{ id: "healed", result: "The splint comes off." }],
    });
    return draft;
};

test("the author can reopen visible and private evidence, alternate endings, challenge rules and an outcome-linked recovery", () => {
    const draft = incidentDraft();
    const { life } = lifePatch(undefined, draft, start);
    assert.deepEqual(life.story[0], draft.story[0]);
    assert.deepEqual(lifePatch(life, lifeDraft(life), start), {});
    const edited = lifeDraft(life);
    edited.story[1] = { ...edited.story[1], date: "2026-05-02" };
    assert.throws(() => lifePatch(life, edited, start), /starts and ends/);
    edited.story[1] = { ...life.story[1], outcomes: [] };
    assert.throws(() => lifePatch(life, edited, start), /recovery/);
    const imported = structuredClone(life);
    imported.story[0].conditions[0].future = "Preserve me";
    const renamed = lifeDraft(imported);
    renamed.story[0] = { ...renamed.story[0], title: "The footbridge" };
    assert.deepEqual(lifePatch(imported, renamed, start).life.story[0].conditions, imported.story[0].conditions);
});

test("story edits reject ambiguous branches, truncated phrases, dangling links and incomplete clues or steps", () => {
    for (const [change, reason] of [
        [row => row.outcomes.push({ id: "b", result: "Another result", when: ["Raised the jack!"] }), /trigger/],
        [row => row.outcomes[0].names.push("x".repeat(101)), /100 characters/],
        [row => row.conditions[0].outcome = "gone", /existing outcome/],
        [row => row.conditions[0].ends = "bridge", /recovery/],
        [row => row.conditions[0].until = row.date, /starts and ends/],
        [row => row.answers = [], /clues/],
        [row => row.challenge.requires[0].action = "", /prerequisite/],
    ]) {
        const draft = incidentDraft();
        change(draft.story[0]);
        assert.throws(() => lifePatch(undefined, draft, start), reason);
    }
});
