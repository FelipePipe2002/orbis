/*! Orbis — writes arriving after the player continued typing, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { createOrderDraft, threadDraft } from "./orderDraft.js";
import { beginRoundReturn, endRoundReturn, guardConversation } from "../AI/roundBarrier.js";

test("a delayed save clears only the original revision, even when the words are typed again", async () => {
    for (const edits of [[], ["Second"], [""], ["Second", "  First  "]]) {
        const draft = createOrderDraft();
        draft.write("  First  ");
        const saved = Promise.withResolvers();
        const pending = draft.submit(async (text, accept) => {
            assert.equal(text, "First");
            await saved.promise;
            accept();
        });
        assert.equal(draft.read(), "  First  ");
        for (const change of edits) draft.write(change);
        await draft.submit(() => assert.fail("duplicate send while the save is pending"));
        saved.resolve();
        await pending;
        assert.equal(draft.read(), edits.at(-1) ?? "");
    }
});

test("a failed or blocked send leaves the original available for retry", async () => {
    const draft = createOrderDraft();
    draft.write("  Send aid  ");
    await assert.rejects(draft.submit(async () => { throw new Error("save failed"); }), /save failed/);
    assert.equal(draft.read(), "  Send aid  ");
    assert.ok(beginRoundReturn());
    try {
        await draft.submit(guardConversation(() => assert.fail("return in progress")));
    } finally {
        endRoundReturn();
    }
    assert.equal(draft.read(), "  Send aid  ");
    await draft.submit((text, accept) => { assert.equal(text, "Send aid"); accept(); });
    assert.equal(draft.read(), "");
});

test("reopening a council or a conversation keeps its own draft while a send is pending", async () => {
    const drafts = new Map();
    const council = threadDraft(drafts, "assembly");
    const letter = threadDraft(drafts, 12);
    council.write("Move to adjourn");
    letter.write("Can we meet?");
    const ready = Promise.withResolvers(), reply = Promise.withResolvers();
    const pending = letter.submit(async (_, accept) => {
        await ready.promise;
        accept();
        await reply.promise;
        accept();
    });
    const reopened = threadDraft(drafts, "12");
    assert.equal(reopened, letter);
    assert.equal(reopened.read(), "Can we meet?");
    ready.resolve();
    await ready.promise;
    assert.equal(reopened.read(), "");
    reopened.write("Tomorrow?");
    await reopened.submit((text, accept) => { assert.equal(text, "Tomorrow?"); accept(); });
    reopened.write("Friday also works.");
    reply.resolve();
    await pending;
    assert.equal(reopened.read(), "Friday also works.");
    assert.equal(threadDraft(drafts, "assembly").read(), "Move to adjourn");
});
