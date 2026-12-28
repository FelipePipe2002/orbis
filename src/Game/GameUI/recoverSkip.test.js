/*! Orbis — pending time skips, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import {
    HELD_TURN, canBeginSkip, discardHeldTurns, discardParkedTurn, getHeldTurn,
    getParkedTurn, holdTurn, parkFinishedTurn, setCampaignResolver,
} from "../AI/simulationStatus.js";

test("a new skip cannot replace any held turn, even between saving the plan and starting", () => {
    for (const kind of Object.values(HELD_TURN)) {
        const turn = { kind };
        assert.ok(canBeginSkip());
        holdTurn(kind, turn);
        assert.equal(canBeginSkip(), false);
        assert.equal(canBeginSkip(turn), kind === HELD_TURN.events);
        assert.equal(getHeldTurn(kind), turn);
        discardHeldTurns();
        assert.equal(canBeginSkip(turn), false);
    }
});

test("a whole retry is for one held turn in one campaign and cannot erase a parked result", () => {
    let id = "a";
    setCampaignResolver(() => id);
    try {
        const first = { campaignId: id };
        holdTurn(HELD_TURN.events, first);
        const parked = { campaignId: id, applyArgs: {} };
        parkFinishedTurn(parked);
        assert.equal(canBeginSkip(first), false);
        assert.equal(getParkedTurn(), parked);
        id = "b";
        assert.ok(canBeginSkip());
        assert.equal(canBeginSkip(first), false);
        id = "a";
        discardHeldTurns();
        assert.equal(canBeginSkip(), false);
        discardParkedTurn();
        holdTurn(HELD_TURN.events, { ...first });
        assert.equal(canBeginSkip(first), false);
        assert.ok(canBeginSkip(getHeldTurn(HELD_TURN.events)));
    } finally {
        id = "a";
        discardHeldTurns();
        discardParkedTurn();
        setCampaignResolver(null);
    }
});

test("Timeline waits for the stored turn before offering presets, Enter, automatic or new drafts", () => {
    const source = fs.readFileSync(new URL("./time.jsx", import.meta.url), "utf8");
    assert.match(source, /const waiting = checkingParked \|\| parkedHeld \|\| Boolean\(held\)/);
    assert.match(source, /sizeKey="timeline" tall=\{!waiting\}/);
    assert.match(source, /footer=\{!waiting && \([\s\S]*?Let time pass/);
    assert.match(source, /\{!waiting && <>[\s\S]*?time-choices[\s\S]*?time-amount[\s\S]*?runCustomJump\(\)/);
    assert.match(source, /const passFor = async \(begin\) => \{\s*if \(.*!canBeginSkip\(\)\) return;[\s\S]*?await keepPlanDraft\(\)/);
    assert.match(source, /const runJump = async [\s\S]*?!canBeginSkip\(retryOf\)\) return;[\s\S]*?setHeld\(null\)/);
    assert.match(source, /retryDirective: rerun.directive, retryOf/);
    assert.doesNotMatch(source, /notice.playerEvents \? null/);
});
