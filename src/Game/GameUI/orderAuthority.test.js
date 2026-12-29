/*! Orbis — explicit decisions in government Actions, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { authorityForOrder, decisionPlans } from "./orderAuthority.js";

const game = { country: "France", gameDate: "2031-01-01", round: 4 };
const plan = {
    id: "harbour", source: "manual", text: "Study the harbour.", status: "resolved",
    authorization: { kind: "plan", date: "2030-12-01" }, result: { eventId: "e0" },
};
const words = "Approve this proposal.";
const selection = { kind: "work", orderId: plan.id, text: words, ...game };
const decide = extra => authorityForOrder({ ...selection, ...extra }, words, game, [plan]);

test("the decision menu shows only the player's resolved, visible planning orders", () => {
    const others = [
        { status: "planned" }, { ownerCode: "Spain" }, { private: true }, { kind: "chat" },
        { result: { eventId: "hidden" } }, { source: "suggested" }, { authorization: undefined },
    ].map((change, i) => ({ ...plan, id: String(i), ...change }));
    const legacy = { id: "prior", status: "resolved", text: "No construction before a vote." };
    const plans = decisionPlans([...others, plan, legacy], game.country, new Set(["hidden"]));
    assert.deepEqual(plans.map(p => p.id), ["harbour", "prior"]);
});

test("a regular order has no grant and only a new plan needs no earlier proposal", () => {
    assert.equal(authorityForOrder(null, words, game, [plan]), null);
    assert.deepEqual(decide({ kind: "plan" }), { kind: "plan", date: game.gameDate });
    for (const kind of ["work", "payment", "both", "postponed", "rejected"]) {
        assert.deepEqual(decide({ kind }), { kind, date: game.gameDate, orderId: plan.id });
        assert.equal(decide({ kind, orderId: "" }), null);
    }
});

test("a stale selection can never approve another draft, turn, government or plan", () => {
    for (const stale of [
        { text: "" }, { text: "Hold payment." }, { gameDate: "2030-01-01" },
        { country: "Spain" }, { round: 3 }, { orderId: "missing" },
    ]) assert.equal(decide(stale), null);
    assert.equal(authorityForOrder(selection, words, game, []), null);
});

test("a transfer needs an amount and a receipt reference, and a violation needs an actor and evidence", () => {
    const actor = "Treasurer";
    const evidence = "Signed site log 7";
    assert.equal(decide({ kind: "breach", actor }), null);
    assert.equal(decide({ kind: "breach", evidence }), null);
    assert.equal(decide({ kind: "breach", actor, evidence }).evidence, evidence);
    const receipt = { amount: "€4 million", reference: "Voucher A7" };
    for (const kind of ["paid", "diversion"]) {
        for (const invalid of [{ amount: "" }, { amount: "many" }, { reference: " " }, { reference: "123" }]) {
            assert.equal(decide({ kind, actor, ...receipt, ...invalid }), null);
        }
        const record = decide({ kind, actor, ...receipt });
        assert.match(record.evidence, /€4 million/);
        assert.match(record.evidence, /Voucher A7/);
    }
    assert.equal(decide({ kind: "diversion", ...receipt }), null);
});
