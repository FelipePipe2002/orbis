/*! Orbis — the world a scenario author edits, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { addLifeRow, lifeDraft, lifePatch, lifeProblem, linkedInLife, skillsIn } from "./lifeEditor.js";
import { livesInWorld, personFromCast, storyDue, storyHolds, thereIn } from "./lifeWorld.js";

const start = "2026-05-01";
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
