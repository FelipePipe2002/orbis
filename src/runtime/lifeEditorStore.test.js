/*! Orbis — character definitions from the Workshop to a reopened game, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { castDirection, castNow, castOf, isGone, standingWith } from "./castProfile.js";
import { normalizeWorldState } from "./gameState.js";
import { lifeDraft, lifePatch } from "./lifeEditor.js";
import { livesInWorld, playable, thereIn } from "./lifeWorld.js";
import { seededWorldOf } from "./newGameWorld.js";
import { worldWithPerson } from "./person.js";
import { buildFreshWorldSeedFromScenario } from "./web/models.js";

// The desktop store resolves its writable directory once, at import time.
const root = mkdtempSync(path.join(os.tmpdir(), "orbis-author-"));
test.after(() => rmSync(root, { recursive: true, force: true }));
process.env.OH_DATA_DIR = root;
assert.equal((await import("../../server/dataDir.js")).DATA_DIR, root);
const store = await import("../../server/libraryStore.js");

const date = "2026-05-01";
const save = (id, draft, extra = {}) => {
    const { world } = store.getScenarioDetails(id).data;
    store.updateScenario(id, { world: { ...world, ...lifePatch(world.life, draft, date), ...extra } });
    return store.getScenarioDetails(id).data.world;
};
const play = (scenarioId, person) => {
    const { game } = store.createGame({ scenarioId, setActive: false });
    const seed = seededWorldOf(store.getGameDetails(game.id), person.name);
    store.updateGame(game.id, { world: worldWithPerson(seed, person, { date }) });
    return normalizeWorldState(store.getGameDetails(game.id).data.world);
};

test("a protected workplace survives a fresh web template and a reopened desktop game without scripted events", () => {
    const { scenario } = store.createScenario({ name: "Workshop", setActive: false });
    const draft = lifeDraft();
    draft.barriers.push(
        { place: "Clean room", item: "Red badge", holder: "Chief Lin", condition: "The alarm is off" },
        { place: "Control room", holder: "Supervisor" },
        { place: "Machine bay", condition: "The fan is stopped" },
        { place: "Stores" },
    );
    const saved = save(scenario.id, draft);
    const fresh = buildFreshWorldSeedFromScenario({ baseWorld: {}, scenarioWorld: saved });
    const copy = store.createScenario({ name: "Factory", seedScenarioId: scenario.id, setActive: false });
    const reopened = play(copy.scenario.id, { name: "Caro" });
    for (const world of [saved, fresh, copy.data.world, reopened]) {
        assert.deepEqual(livesInWorld(world)?.barriers, draft.barriers);
        assert.deepEqual(lifePatch(world.life, lifeDraft(world.life), date), {});
    }
    assert.equal(save(copy.scenario.id, lifeDraft()).life.barriers, undefined);
    assert.deepEqual(store.getScenarioDetails(scenario.id).data.world.life.barriers, draft.barriers);
});

test("a course survives web and desktop copies with separate prior experience and enrolment", () => {
    const { scenario } = store.createScenario({ name: "Apprentices", setActive: false });
    const draft = lifeDraft();
    draft.subjects.push({ name: "Tailoring", elective: true, supplies: "Thread", lessons: [{
        name: "Sew a seam", teacher: "Tess", assessment: "Practical", equipment: "Machine",
    }] });
    const school = save(scenario.id, draft);
    assert.deepEqual(livesInWorld(school)?.subjects, draft.subjects);
    const learning = [{ subject: "Tailoring", name: "Sew a seam", state: "attempted", detail: "A few loose stitches." }];
    for (const [id, fields] of [["learner", { learning }], ["enrolled", { courseChoices: [{ subjects: ["Tailoring"] }] }]]) {
        draft.cast.push({ id, value: { name: id, is: "Apprentice", play: { town: "York", age: 19, ...fields } } });
    }
    const saved = save(scenario.id, draft);
    const fresh = buildFreshWorldSeedFromScenario({ baseWorld: {}, scenarioWorld: saved });
    assert.deepEqual(fresh.life.subjects, draft.subjects);
    const copy = store.createScenario({ name: "Training", seedScenarioId: scenario.id, setActive: false });
    assert.deepEqual(copy.data.world.life, saved.life);
    const experienced = play(copy.scenario.id, { castId: "learner" }).person;
    assert.deepEqual(experienced.learning, learning);
    assert.equal(experienced.courseChoices?.length ?? 0, 0);
    const enrolled = play(copy.scenario.id, { castId: "enrolled" }).person;
    assert.deepEqual(enrolled.courseChoices, [{ date, subjects: ["Tailoring"] }]);
    assert.equal(enrolled.learning?.length ?? 0, 0);
    assert.deepEqual(lifePatch(saved.life, lifeDraft(saved.life), date), {});
});

test("desktop and web templates keep fields and stats without enabling the scripted story", () => {
    const { scenario } = store.createScenario({ name: "Sailing", setActive: false });
    const draft = lifeDraft();
    draft.sheet.push({ key: "Port", type: "text", initial: "Bay" });
    draft.gauges.push({ name: "Stamina", usual: 0, what: "Rest helps." });
    const saved = save(scenario.id, draft);
    assert.equal(livesInWorld(saved), null);
    assert.deepEqual(lifePatch(saved.life, lifeDraft(saved.life), date), {});
    const regular = play(scenario.id, { name: "Lee", fields: { Port: "Delta" } });
    assert.deepEqual(regular.person.sheet, [{ key: "Port", value: "Delta" }]);
    assert.deepEqual(regular.person.gauges, { Stamina: 0 });
    assert.equal(regular.storyNow, undefined);

    // A map carrying old play history takes the fresh-template path on both platforms.
    const template = save(scenario.id, null, { lastJumpSummary: "A previous voyage" });
    const fresh = buildFreshWorldSeedFromScenario({ baseWorld: {}, scenarioWorld: template });
    const copy = store.createScenario({ name: "Copy", seedScenarioId: scenario.id, setActive: false });
    const reset = play(scenario.id, { name: "Ada" });
    for (const world of [fresh, copy.data.world, reset]) {
        assert.equal(world.lastJumpSummary || "", "");
        assert.deepEqual(world.life, saved.life);
        assert.equal(livesInWorld(world), null);
    }
    assert.deepEqual(reset.person.sheet, [{ key: "Port", value: "Bay" }]);
    assert.deepEqual(reset.person.gauges, { Stamina: 0 });
    assert.deepEqual(save(copy.scenario.id, lifeDraft()).life, {});
    assert.deepEqual(store.getScenarioDetails(scenario.id).data.world.life, saved.life);
});

test("desktop games keep individual values and hide dependent fields for other characters", () => {
    const { scenario } = store.createScenario({ name: "Festival", setActive: false });
    const draft = lifeDraft();
    draft.sheet.push(
        { key: "Winner", type: "choice", of: ["Yes", "No"], initial: "No" },
        { key: "Year", type: "number", when: { key: "Winner", value: "Yes" } },
    );
    draft.gauges.push({ name: "Energy", usual: 80 });
    draft.cast.push({ id: "lou", value: { name: "Lou", is: "Dancer", play: {
        age: 24, town: "Hill", sheet: { Winner: "Yes", Year: "2025" }, gauges: { Energy: 0 },
    } } });
    const saved = save(scenario.id, draft);
    const cast = play(scenario.id, { castId: "lou" });
    assert.deepEqual(cast.person.sheet, [{ key: "Winner", value: "Yes" }, { key: "Year", value: "2025" }]);
    assert.deepEqual(cast.person.gauges, { Energy: 0 });
    const guest = play(scenario.id, { name: "Finn", fields: { Year: "1992" } });
    assert.deepEqual(guest.person.sheet, [{ key: "Winner", value: "No" }]);
    assert.deepEqual(guest.person.gauges, { Energy: 80 });
    assert.deepEqual(store.exportScenarioBundle(scenario.id).data.world.life, saved.life);
    const reopened = lifeDraft(saved.life);
    reopened.cast = [];
    const profiles = save(scenario.id, reopened);
    assert.equal(livesInWorld(profiles), null);
    assert.deepEqual(profiles.life.sheet, saved.life.sheet);
});

test("an exported coach can be met in two fresh games with separate trust and knowledge", () => {
    const { scenario } = store.createScenario({ name: "Rowing club", setActive: false });
    const draft = lifeDraft();
    draft.cast.push(
        { id: "coach", value: {
            name: "Len Pratt", aliases: ["Skipper"], is: "Coach", from: date, manner: "Waits before answering.",
            voice: { way: "in short phrases", calls: "mate" }, feels: { all: "20" },
            affiliations: [{ key: "Club", value: "North Bank" }], gone: [{ from: "2026-05-03", to: "2026-05-04" }],
            about: ["A former cox."], friends: [{ text: "Misses the old crew." }], keeps: ["Hides an injury."],
            relationships: [{ id: "pat", text: "Trained together.", feels: "80" }],
            roles: [{ text: "Club captain", by: "vote" }], extra: { badge: "anchor" },
        } },
        { id: "pat", value: { name: "Pat Knox", is: "Rower", play: { age: 22, town: "Hill" } } },
    );
    draft.story.push({ id: "vote", date: "2026-05-02", title: "Election", seen: "The votes are counted.", who: ["Len Pratt"] });
    const saved = save(scenario.id, draft);
    const bundle = JSON.parse(JSON.stringify(store.exportScenarioBundle(scenario.id)));
    const imported = store.importScenarioBundle(bundle, { setSelected: false });
    const reopened = imported.data.world.life;
    assert.deepEqual(reopened, saved.life);
    assert.deepEqual(lifePatch(reopened, lifeDraft(reopened), date), {});
    assert.deepEqual(playable(reopened).map(item => item.id), ["pat"]);
    for (const player of [{ castId: "pat" }, { name: "Lee Guest" }]) {
        const world = play(imported.scenario.id, player);
        const life = livesInWorld(world);
        const coach = castOf(life, "Skipper");
        assert.deepEqual(coach, saved.life.cast.coach);
        const [meeting] = thereIn(life, life.story[0], world.person, world.storyNow);
        assert.equal(meeting.name, coach.name);
        assert.equal(meeting.says, coach.voice.way);
        assert.equal(meeting.manner, coach.manner);
        assert.doesNotMatch(JSON.stringify(meeting), /old crew|injury/);
        assert.equal(isGone(coach, "2026-05-03", world.storyNow, life), true);
        assert.equal(isGone(coach, "2026-05-05", world.storyNow, life), false);
        const trust = standingWith(life, coach, world.person.name, date, world.storyNow);
        assert.equal(trust, player.castId ? 80 : 20);
        const brief = castDirection(life, coach, date, world.storyNow, { trust });
        assert.match(brief, /North Bank/);
        assert.match(brief, /former cox/);
        assert.equal(brief.includes("old crew"), Boolean(player.castId));
        assert.doesNotMatch(brief, /injury|Club captain/);
        assert.equal(castNow(coach, date, world.storyNow, life).keeps, "Hides an injury.");
        const result = { points: { vote: { standing: player.castId ? "done" : "off" } } };
        assert.equal(castDirection(life, coach, "2026-05-05", result, { trust }).includes("Club captain"), Boolean(player.castId));
    }
    assert.deepEqual(store.getScenarioDetails(imported.scenario.id).data.world.life, saved.life);
});
