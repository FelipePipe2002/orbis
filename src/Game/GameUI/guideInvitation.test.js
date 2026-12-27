/*! Orbis — first-round tutorial invitations, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createGuidePreferences, guideReady, invitations, offerTutorial } from "./guideInvitation.js";

test("a new game's invitation survives remounting and is taken once by that game alone", () => {
    offerTutorial("first", "person");
    assert.equal(invitations.take("previous"), null);
    assert.deepEqual(invitations.take("first"), { gameId: "first", mode: "person" });
    assert.equal(invitations.take("first"), null);
    offerTutorial("another", "person");
    assert.equal(invitations.take("another").mode, "person");
    offerTutorial("country", "government");
    assert.equal(invitations.take("country").mode, "government");
});

test("wait for character setup without offering the government lesson as the world loads", () => {
    assert.equal(guideReady("person", false, false), false);
    assert.equal(guideReady("person", true, false), false);
    assert.equal(guideReady("person", true, true), true);
    assert.equal(guideReady("government", false, false), true);
    assert.equal(guideReady("government", true, true), false);
    assert.equal(guideReady(null, true, true), false);
    assert.equal(guideReady(null, false, false), false);
});

for (const mode of ["government", "person"]) {
    test(`opting out of ${mode} tutorials persists independently across app launches`, () => {
        const data = new Map();
        const open = () => createGuidePreferences(() => ({
            getItem: key => data.get(key),
            setItem: (key, value) => data.set(key, value),
            removeItem: key => data.delete(key),
        }));
        const other = mode === "government" ? "person" : "government";
        assert.equal(open().shouldAsk(mode), true);
        assert.equal(data.size, 0);
        open().stopAsking(mode);
        assert.equal(open().shouldAsk(mode), false);
        assert.equal(open().shouldAsk(other), true);
        open().stopAsking(other);
        assert.equal(open().shouldAsk(mode), false);
        assert.equal(open().shouldAsk(other), false);
        const running = open();
        running.setAsking(mode, true);
        assert.equal(running.shouldAsk(mode), true);
        assert.equal(open().shouldAsk(mode), true);
        assert.equal(open().shouldAsk(other), false);
        assert.deepEqual([...data.keys()], [`orbis:tutorial:skip:${other}`]);
    });
}

test("a blocked change overrides an old device choice until the next successful write", () => {
    const data = new Map([["orbis:tutorial:skip:government", "1"]]);
    let blocked = true;
    const prefs = createGuidePreferences(() => ({
        getItem: key => data.get(key),
        setItem: (key, value) => data.set(key, value),
        removeItem(key) {
            if (blocked) throw Error("Read only");
            data.delete(key);
        },
    }));
    prefs.setAsking("government", true);
    assert.equal(prefs.shouldAsk("government"), true);
    assert.equal(prefs.sessionOnly("government"), true);
    assert.equal(prefs.sessionOnly("person"), false);
    blocked = false;
    prefs.setAsking("government", true);
    assert.equal(prefs.sessionOnly("government"), false);
    assert.equal(data.size, 0);
    prefs.stopAsking("government");
    assert.equal(prefs.shouldAsk("government"), false);
});

test("a device with storage disabled can still dismiss the invitation for this session", () => {
    const prefs = createGuidePreferences(() => { throw Error("Storage disabled"); });
    assert.ok(prefs.shouldAsk("government"));
    prefs.stopAsking("government");
    assert.ok(!prefs.shouldAsk("government"));
    assert.ok(prefs.shouldAsk("person"));
    prefs.stopAsking("person");
    prefs.setAsking("government", true);
    assert.ok(prefs.shouldAsk("government"));
    assert.ok(!prefs.shouldAsk("person"));
});

test("only starting a fresh game offers the tour, after the last setup step", () => {
    const menu = readFileSync(new URL("./libraryBar.jsx", import.meta.url), "utf8");
    const flow = name => {
        const start = menu.indexOf(`const ${name} = `);
        assert.notEqual(start, -1, name);
        return menu.slice(start, menu.indexOf("\n  };", start));
    };
    for (const name of ["handleGameActivate", "handleMissingScenarioImport", "handleGameClone", "playAppliedMap"]) {
        assert.doesNotMatch(flow(name), /offerTutorial/);
    }
    for (const name of ["startGameForCountry", "startGameForGroup", "startGameForFaction", "choosePlayCountry"]) {
        const code = flow(name);
        assert.match(code, /offerTutorial\([\w.]+, "government"\)/);
        assert.ok(code.indexOf("offerTutorial") > code.lastIndexOf("await "), name);
    }
    assert.match(flow("closeCountryPicker"), /if \(playGameId\) offerTutorial\(playGameId, "government"\)/);
    assert.match(flow("startGameForPerson"), /await activateGame\(gameId\);\s+offerTutorial\(gameId, "person"\)/);
});
