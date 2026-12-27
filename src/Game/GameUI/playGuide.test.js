/*! Orbis — first-round navigation, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { controlGuide, prerequisites } from "./guideControls.js";
import { parseRoute, formatRoute } from "../../runtime/appRoute.js";
import { findTools, firstRound, guidePage, guideTools } from "./playGuide.js";

const destinations = rows => rows.map(row => row.to);

test("a named control leads to its explanation in the right role, including translated names", () => {
    const es = JSON.parse(readFileSync(new URL("../../../public/lang/es.json", import.meta.url), "utf8"));
    for (const person of [true, false]) {
        const tools = guideTools({ person });
        for (const [key, topic] of [
            ["life-end-scene", person && "history"],
            ["gov-edit-goal", !person && "actions"],
            ["time-return", "viewer"],
        ]) {
            const label = controlGuide[key].label;
            assert.ok(prerequisites[key] && es[label] && es[prerequisites[key]]);
            for (const query of [label, es[label].toUpperCase()]) {
                const rows = findTools(tools, query, word => es[word]);
                assert.deepEqual(rows.map(({ to, control }) => [to, control]), topic ? [[topic, key]] : [], query);
            }
        }
    }
});

test("the directory excludes unavailable services and the other role's controls", () => {
    const controls = flags => guideTools(flags).flatMap(tool => tool.controls);
    const personal = controls({ person: true, espionage: true, fronts: true });
    const country = controls({ person: false });
    assert.ok(!personal.some(key => /^(gov|advisor|talk|intel|forces|org)-/.test(key)));
    assert.ok(!country.some(key => key.startsWith("life-")));
    assert.ok(!personal.includes("time-orders") && !personal.includes("time-enter-moment"));
    assert.ok(!country.includes("time-schedule") && !country.includes("time-mine"));
    assert.ok(!country.includes("talk-spy") && !country.includes("intel-overview") && !country.includes("social-write"));
    const enabled = controls({ person: false, espionage: true, social: true });
    for (const key of ["talk-spy", "intel-overview", "social-write"]) assert.ok(enabled.includes(key));
    const available = new Set([...personal, ...enabled]);
    assert.deepEqual(Object.keys(controlGuide).filter(key => !available.has(key)).sort(), ["shared-close", "shared-help", "shared-resize"]);
    for (const keys of [personal, enabled]) assert.equal(new Set(keys).size, keys.length);
});

test("exact control matches precede broader descriptions and partial names still work", () => {
    const tools = guideTools({ person: false });
    assert.equal(findTools(tools, "review orders")[0].control, "time-orders");
    assert.equal(findTools(tools, "  ediT   Goa  ")[0].control, "gov-edit-goal");
    assert.equal(findTools(tools, "EARLIER IN THE TIMELINE")[0].control, "time-earlier");
});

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
