/*! Orbis — the world a scenario author edits, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { addLifeRow, lifeDraft, lifePatch, lifeProblem, linkedInLife, skillsIn } from "./lifeEditor.js";
import { factsAhead, livesInWorld, personFromCast, storyDue, storyHolds, thereIn } from "./lifeWorld.js";

const start = "2026-05-01";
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
