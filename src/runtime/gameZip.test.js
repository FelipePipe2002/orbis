/*! Orbis — round history in a saved game ZIP, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { importRestorePoints } from "../../server/restorePoints.js";
import { zipBundle } from "./bundleZip.js";
import { buildGameZipBlob, readGameZip } from "./gameZip.js";

const point = {
  campaignId: "river", round: 1, id: "r1", fromDate: "2016-01-01", timeline: { mode: "jump" },
  state: {
    game: { round: 1, gameDate: "2016-01-01" }, world: { notes: "First crossing" },
    colors: {}, flags: {}, intercepts: {}, events: [], chat: [], actions: [], advisor: [],
  },
};
const history = JSON.stringify([point]);
const game = { data: { game: { round: 2 } }, scenarioRef: { builtIn: true } };

// Real client, ZIP writer and reader. Only the two HTTP reads are synthetic.
function serve(t, reads) {
  let revision = 0;
  t.mock.method(globalThis, "fetch", async path => {
    if (path === "/api/games/river/export") return Response.json({ ...game, revision: ++revision });
    assert.equal(path, "/api/games/river/snapshots");
    const text = reads.shift();
    return text == null ? new Response(null, { status: 503 }) : new Response(text);
  });
}
async function unpack({ blob }) {
  const { bundle, snapshotsText } = await readGameZip(await blob.arrayBuffer());
  return { ...bundle, snapshotsText };
}

test("a real ZIP keeps the history separate and supplies the source for each new copy", async t => {
  serve(t, [history]);
  const file = await unpack(await buildGameZipBlob("river"));
  assert.equal(file.sourceCampaignId, "river");
  assert.equal(file.snapshotsText, history);
  assert.deepEqual(file.data, game.data);
  for (const id of ["river-2", "river-3"]) {
    assert.deepEqual(importRestorePoints(file, id), [{ ...point, campaignId: id }]);
  }
  assert.equal(file.snapshotsText, history);
});

test("a failed backup stops by default, and retry rereads both the current game and its history", async t => {
  serve(t, [null, null, "", history]);
  await assert.rejects(buildGameZipBlob("river"), /503/);
  const errors = [];
  const file = await unpack(await buildGameZipBlob("river", {
    onHistoryError: error => { errors.push(error.message); return "retry"; },
  }));
  assert.equal(errors.length, 2);
  assert.equal(file.revision, 4);
  assert.equal(file.snapshotsText, history);
});

test("cancel saves nothing and only an explicit choice or an empty history can omit the file", async t => {
  serve(t, [null, null, "[]"]);
  assert.equal(await buildGameZipBlob("river", { onHistoryError: () => "cancel" }), null);
  for (const options of [{ onHistoryError: () => "omit" }, {}]) {
    const file = await unpack(await buildGameZipBlob("river", options));
    assert.equal(file.sourceCampaignId, undefined);
    assert.equal(file.snapshotsText, null);
    assert.deepEqual(importRestorePoints(file, "new"), []);
  }
});

test("a ZIP promising round history cannot import as a game without it", async () => {
  const blob = await zipBundle({ "game.json": JSON.stringify({ ...game, sourceCampaignId: "river" }) });
  await assert.rejects(readGameZip(await blob.arrayBuffer()), /missing its round history/);
});

test("old ZIPs can carry one consistent history, without upgrading legacy or unfinished turns", () => {
  const legacy = { id: "old", round: 1, state: { world: {} } };
  const pending = { ...point, round: 2, id: "r2", state: { ...point.state, game: { ...point.state.game, round: 2 } } };
  const file = { ...game, snapshotsText: JSON.stringify([pending, legacy]) };
  assert.deepEqual(importRestorePoints(file, "new"), [{ ...pending, campaignId: "new" }, legacy]);
  assert.deepEqual(importRestorePoints(game, "new"), []);
  assert.throws(() => importRestorePoints({
    ...game, snapshotsText: JSON.stringify([pending, { ...point, campaignId: "unrelated" }]),
  }, "new"), /another game/);
});

test("reject an unrelated, damaged or ambiguous archive before assigning the new ID", () => {
  const file = { ...game, sourceCampaignId: "river" };
  for (const snapshotsText of [
    null, "", "{", "{}", "[]", JSON.stringify([point, point]),
    JSON.stringify([point, { ...point, id: "other" }]),
    ...[
      { campaignId: "unrelated" }, { campaignId: "" }, { id: "" }, { state: undefined },
      { state: { ...point.state, flags: null } }, { round: 2 }, { fromDate: "2016-01-03" },
    ].map(change => JSON.stringify([{ ...point, ...change }])),
  ]) {
    assert.throws(() => importRestorePoints({ ...file, snapshotsText }, "new"), /round history/);
  }
});
