/*! Orbis — character definitions from the Workshop to a reopened game, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { normalizeWorldState } from "./gameState.js";
import { lifeDraft, lifePatch } from "./lifeEditor.js";
import { livesInWorld } from "./lifeWorld.js";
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
