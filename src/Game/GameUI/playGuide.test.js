/*! Orbis — first-round navigation, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { parseRoute, formatRoute } from "../../runtime/appRoute.js";
import { findTools, firstRound, guidePage, guideTools } from "./playGuide.js";

const destinations = rows => rows.map(row => row.to);

test("both tutorials lead to screens the player can open without sending or advancing", () => {
    for (const person of [true, false]) {
        const lessons = firstRound(person);
        const tools = destinations(guideTools({ person }));
        assert.deepEqual(destinations(lessons), person
            ? ["me", "actions", "skip", "history", "chat"]
            : ["country", "actions", "skip", "history", "results"]);
        for (const [step, lesson] of lessons.entries()) {
            assert.ok(lesson.example && tools.includes(lesson.to));
            assert.deepEqual(guidePage(lesson.to, person), { step, directory: false, topic: lesson.to });
        }
    }
});

test("the finder follows the current role and the game's optional tools", () => {
    const life = destinations(guideTools({ person: true, fronts: true }));
    const government = destinations(guideTools({ person: false }));
    assert.deepEqual(findTools(guideTools({ person: false }), "spy"), []);
    assert.deepEqual(destinations(findTools(guideTools({ person: false, espionage: true }), "spy")), ["chat"]);
    assert.deepEqual(destinations(findTools(guideTools({ person: false }), "vote")), ["chat"]);
    for (const key of ["me", "going"]) assert.ok(life.includes(key) && !government.includes(key));
    for (const key of ["projects", "country", "advisor", "forces"]) assert.ok(!life.includes(key) && government.includes(key));
    for (const key of ["social", "war-room"]) {
        assert.ok(!life.includes(key) && !government.includes(key));
        assert.ok(destinations(guideTools({ person: false, social: true, fronts: true })).includes(key));
    }
});

test("find by task, translated name, or a combination, with no translation requests", () => {
    const tools = guideTools({ person: true });
    const find = query => destinations(findTools(tools, query, text => text === "Talk" ? "Conversación" : null));
    assert.deepEqual(find("  WEEKLY   meetings "), ["going"]);
    assert.deepEqual(find("friends conversacion"), ["chat"]);
    assert.deepEqual(find("history compare"), ["viewer"]);
    assert.deepEqual(find("   "), destinations(tools));
    assert.deepEqual(find("unknown"), []);
});

test("panel shortcuts distinguish the date chooser from history and the timeline viewer", () => {
    assert.equal(guidePage("", true).directory, false);
    assert.equal(guidePage("timeline", false).topic, "skip");
    assert.equal(guidePage("events", true).topic, "history");
    assert.equal(guidePage("rostra", false).topic, "social");
    assert.equal(guidePage("viewer", true).directory, true);
});

test("opening the guide over Time preserves the screen below on reload and Back", () => {
    const before = parseRoute("#/game/forge/time");
    const after = parseRoute("#/game/forge/time+guide");
    assert.deepEqual(after.panels, ["time", "guide"]);
    assert.equal(formatRoute(after), "#/game/forge/time+guide");
    assert.deepEqual({ ...after, panels: after.panels.slice(0, -1) }, before);
});
