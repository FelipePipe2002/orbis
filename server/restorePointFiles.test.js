/*! Open Historia — restore points kept one file each on the desktop © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run: node --test server/restorePointFiles.test.js
//
// A game's restore points (up to twelve whole worlds, 8-21 MB on a long game)
// used to be one file, storage/snapshots.json, rewritten whole every turn. They
// are now one file each under storage/snapshots/, in the order
// storage/snapshots-index.json lists them (server/restorePoints.js). What has to
// hold:
//   - an install's old snapshots.json is read, moved into files and deleted,
//     with nothing lost and the order kept;
//   - a turn writes the one restore point it adds and deletes the one that falls
//     off the end, and leaves the rest untouched; an undo deletes the newest;
//   - exports, imports and the owner-rename migration still see all of them.
//
// Each case runs in its own child process because OH_DATA_DIR is read once, at
// import time.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import url from "node:url";
import { after, test } from "node:test";
import { COMMON_NAMES_SCHEMA } from "./commonNames.js";
import { OWNER_SCHEMA } from "./ownerMigration.js";
import { planRestorePointSlots } from "./restorePoints.js";
import { checkedRound, roundPoint } from "../src/runtime/roundRestore.js";
import { undoableTurns } from "../src/runtime/turnCommit.js";

const SERVER_DIR = path.dirname(url.fileURLToPath(import.meta.url));
const STORE_URL = url.pathToFileURL(path.join(SERVER_DIR, "libraryStore.js")).href;
const GAME = "campaign";

const roots = [];
const writeJson = (file, value) => {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(value), "utf-8");
};
const readJson = (file) => JSON.parse(readFileSync(file, "utf-8"));

const snap = (round, extra = {}) => ({
  id: `snap-${round}-1000`,
  round,
  fromDate: `2016-0${round}-01`,
  toDate: `2016-0${round + 1}-01`,
  capturedAt: `2026-09-2${round}T00:00:00.000Z`,
  state: { world: { note: `before turn ${round}` } },
  ...extra,
});

// One scenario and one active game on it, with `legacy` as its old single
// restore-point file when given.
const buildDataDir = ({ legacy = null, world = { ownerSchema: OWNER_SCHEMA } } = {}) => {
  const root = mkdtempSync(path.join(os.tmpdir(), "oh-restore-points-"));
  roots.push(root);
  const scenarioDir = path.join(root, "scenarios", "default");
  writeJson(path.join(scenarioDir, "scenario.json"), { id: "default", name: "Modern Day", createdAt: "2026-08-01T00:00:00.000Z", updatedAt: "2026-08-01T00:00:00.000Z" });
  writeJson(path.join(scenarioDir, "world.json"), { ownerSchema: OWNER_SCHEMA });
  writeJson(path.join(scenarioDir, "game.json"), {});
  writeJson(path.join(root, "scenario-manifest.json"), { order: ["default"], selectedScenarioId: "default", version: 2 });

  const dir = path.join(root, "games", GAME);
  writeJson(path.join(dir, "game-instance.json"), { id: GAME, name: "Campaign", scenarioId: "default", createdAt: "2026-08-01T00:00:00.000Z", updatedAt: "2026-08-01T00:00:00.000Z" });
  writeJson(path.join(dir, "world.json"), world);
  writeJson(path.join(dir, "game.json"), { country: "Testland", gameDate: "2016-05-01", round: 5 });
  writeJson(path.join(dir, "colors.json"), {});
  for (const key of ["actions", "advisor", "chat", "events"]) writeJson(path.join(dir, "storage", `${key}.json`), []);
  if (legacy) writeJson(path.join(dir, "storage", "snapshots.json"), legacy);
  writeJson(path.join(root, "game-manifest.json"), { activeGameId: GAME, order: [GAME], version: 2 });
  return root;
};

const storageOf = (root) => path.join(root, "games", GAME, "storage");
const filesOf = (root) => {
  const dir = path.join(storageOf(root), "snapshots");
  return existsSync(dir) ? readdirSync(dir).sort() : [];
};

const runStore = (root, body) => {
  const script = `const store = await import(${JSON.stringify(STORE_URL)});\n${body}`;
  const out = execFileSync(process.execPath, ["--input-type=module", "-e", script], {
    encoding: "utf-8",
    env: { ...process.env, OH_DATA_DIR: root },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const at = out.lastIndexOf("\n@@");
  return at >= 0 ? JSON.parse(out.slice(at + 3)) : null;
};
const report = (expression) => `process.stdout.write("\\n@@" + JSON.stringify(${expression}));`;

after(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

test("an old snapshots.json is moved into one file each, in order, and deleted", () => {
  const legacy = [snap(3), snap(2), snap(1)];
  const root = buildDataDir({ legacy });
  const result = runStore(root, report(`{
    list: store.readRuntimeJsonAsset("snapshots").data,
    index: store.readRuntimeJsonAsset("snapshotsIndex").data,
  }`));

  assert.deepEqual(result.list, legacy, "every restore point, as it was, newest first");
  assert.deepEqual(result.index.entries.map((entry) => entry.id), ["snap-3-1000", "snap-2-1000", "snap-1-1000"]);
  assert.equal(Object.hasOwn(result.index.entries[0], "slot"), false, "which file holds it is the store's business");
  assert.equal(existsSync(path.join(storageOf(root), "snapshots.json")), false, "the old file is gone");
  assert.deepEqual(filesOf(root), ["snap-1-1000.json", "snap-2-1000.json", "snap-3-1000.json"]);
  assert.deepEqual(readJson(path.join(storageOf(root), "snapshots", "snap-2-1000.json")), snap(2));
});

test("a turn writes the restore point it adds and deletes the one that falls off the end", () => {
  const root = buildDataDir({ legacy: [snap(2), snap(1)] });
  runStore(root, `store.readRuntimeJsonAsset("snapshots");`);
  // Marks a stored file: a write that rewrote it would drop the mark.
  const kept = path.join(storageOf(root), "snapshots", "snap-2-1000.json");
  writeJson(kept, { ...snap(2), untouched: true });

  const result = runStore(root, `
    const before = store.readRuntimeJsonAsset("snapshots").data;
    // What captureRollbackSnapshot sends, kept to two here: the new one in front.
    store.writeRuntimeJsonAsset("snapshots", [${JSON.stringify(snap(3))}, ...before].slice(0, 2), { readBack: false });
    ${report(`{ list: store.readRuntimeJsonAsset("snapshots").data }`)}
  `);

  assert.deepEqual(result.list.map((entry) => entry.id), ["snap-3-1000", "snap-2-1000"]);
  assert.equal(readJson(kept).untouched, true, "the restore point already stored was not written again");
  assert.deepEqual(filesOf(root), ["snap-2-1000.json", "snap-3-1000.json"], "the oldest one's file is gone");
});

test("an undo deletes the newest restore point's file, and the index follows", () => {
  const root = buildDataDir({ legacy: [snap(3), snap(2), snap(1)] });
  const result = runStore(root, `
    const list = store.readRuntimeJsonAsset("snapshots").data;
    store.writeRuntimeJsonAsset("snapshots", list.slice(1));
    ${report(`{ index: store.readRuntimeJsonAsset("snapshotsIndex").data }`)}
  `);
  assert.deepEqual(result.index.entries.map((entry) => entry.id), ["snap-2-1000", "snap-1-1000"]);
  assert.deepEqual(filesOf(root), ["snap-1-1000.json", "snap-2-1000.json"]);
});

test("a restore point changed under the same id is written again", () => {
  const root = buildDataDir({ legacy: [snap(1)] });
  const changed = snap(1, { capturedAt: "2026-09-29T00:00:00.000Z", state: { world: { note: "taken again" } } });
  const result = runStore(root, `
    store.readRuntimeJsonAsset("snapshots");
    store.writeRuntimeJsonAsset("snapshots", [${JSON.stringify(changed)}]);
    ${report(`{ list: store.readRuntimeJsonAsset("snapshots").data }`)}
  `);
  assert.deepEqual(result.list, [changed]);
});

test("restore points without ids, or sharing one, each keep a file of their own", () => {
  const legacy = [{ round: 2, state: { n: 2 } }, { round: 1, state: { n: 1 } }, { id: "x/../y", round: 0, state: { n: 0 } }, { id: "NUL", state: { n: 9 } }, { id: "dup", state: { n: -1 } }, { id: "dup", state: { n: -2 } }, { id: "Snap-A", state: { n: 7 } }, { id: "snap-a", state: { n: 8 } }];
  const root = buildDataDir({ legacy });
  const result = runStore(root, report(`{ list: store.readRuntimeJsonAsset("snapshots").data }`));
  // Ids that differ only in case are one file name on Windows and macOS.
  assert.deepEqual(result.list, legacy);
  assert.equal(filesOf(root).length, 8);
  assert.ok(filesOf(root).every((name) => /^[A-Za-z0-9_-]+\.json$/.test(name)), "no id reaches a file name unchecked");
  assert.equal(filesOf(root).includes("NUL.json"), false, "nor a name Windows keeps for a device");
});

test("a snapshots.json that does not parse reads as none and is kept aside, not deleted", () => {
  const root = buildDataDir();
  writeFileSync(path.join(storageOf(root), "snapshots.json"), "{ not json", "utf-8");
  const result = runStore(root, report(`{ list: store.readRuntimeJsonAsset("snapshots").data }`));
  assert.deepEqual(result.list, []);
  assert.equal(readFileSync(path.join(storageOf(root), "snapshots.json.unreadable"), "utf-8"), "{ not json");
});

test("an export and an import carry every restore point, into files of the new game", () => {
  const legacy = [snap(2), snap(1)];
  const root = buildDataDir({ legacy });
  const result = runStore(root, `
    const snapshots = store.readGameSnapshots("${GAME}");
    const imported = store.importGameBundle(store.exportGameBundle("${GAME}"));
    store.writeGameSnapshots(imported.game.id, snapshots);
    ${report(`{ id: imported.game.id, sent: snapshots, received: store.readGameSnapshots(imported.game.id) }`)}
  `);
  assert.deepEqual(result.sent, legacy);
  assert.deepEqual(result.received, legacy);
  assert.deepEqual(readJson(path.join(storageOf(root), "snapshots.json")), legacy, "export leaves the old game as it was");
  assert.deepEqual(filesOf(root), [], "export alone does not migrate a save");
  const dir = path.join(root, "games", result.id, "storage", "snapshots");
  assert.deepEqual(readdirSync(dir).sort(), ["snap-1-1000.json", "snap-2-1000.json"]);
});

// Every mutable document differs between the current round and the target.
// A partial restore cannot pass by leaving a document at its current value.
const stateAt = (round) => ({
  game: { round, gameDate: snap(round).fromDate, country: "Testland" },
  world: {
    ownerSchema: OWNER_SCHEMA, commonNames: COMMON_NAMES_SCHEMA, customRegions: true,
    ownerCodes: ["Testland", "North"],
    regionOwnershipOverrides: { coast: round < 3 ? "Testland" : "North" },
    countryStats: { Testland: { treasury: 500 * round } },
    person: { name: "Alex", people: [{ name: "Pat", trust: round }] },
  },
  colors: { Testland: [round, 20, 40] },
  flags: { Testland: `flag-${round}` },
  chat: [{ id: "thread", messages: [{ text: `Reply ${round}` }] }],
  actions: [{ id: `order-${round}`, text: `Order ${round}`, status: "planned" }],
  events: [{ id: `event-${round - 1}`, title: `Report ${round - 1}` }],
  advisor: [{ id: `advice-${round}` }],
  intercepts: { North: [{ text: `Dispatch ${round}` }] },
});
const history = [3, 2, 1].map((round) => {
  const state = stateAt(round);
  const plannedActions = state.actions.map(({ id, text }) => ({ id, text }));
  const timeline = { mode: "jump", eventIds: [`event-${round}`], plannedActions };
  return snap(round, { campaignId: GAME, state, timeline });
});

const gameWithHistory = () => {
  const root = buildDataDir();
  runStore(root, `
    for (const [key, value] of Object.entries(${JSON.stringify(stateAt(4))})) store.writeRuntimeJsonAsset(key, value);
    store.writeRuntimeJsonAsset("snapshots", ${JSON.stringify(history)});
  `);
  return root;
};

const gameFiles = (root, id) => {
  const dir = path.join(root, "games", id);
  return Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile()).map((entry) => {
      const file = path.join(entry.parentPath, entry.name);
      return [path.relative(dir, file), readFileSync(file)];
    }));
};

test("two imports can undo all three turns and returning in one leaves the other and the source intact", () => {
  const root = gameWithHistory();
  const files = (id) => gameFiles(root, id);
  const inspect = (id, round) => {
    const expected = stateAt(round);
    const { activeGame, state, index, snapshots } = runStore(root, `
      const read = (key) => store.readRuntimeJsonAsset(key).data;
      const state = Object.fromEntries(${JSON.stringify(Object.keys(expected))}.map(key => [key, read(key)]));
      const { activeGame } = store.getLibraryCatalog();
      ${report('{ activeGame, state, index: read("snapshotsIndex").entries, snapshots: read("snapshots") }')}
    `);
    assert.equal(activeGame.id, id);
    assert.equal(activeGame.currentDate, expected.game.gameDate);
    assert.deepEqual(state, expected);
    const points = history.filter((point) => point.round < round).map((point) => ({ ...point, campaignId: id }));
    assert.deepEqual(snapshots, points);
    assert.equal(index.length, points.length);
    assert.equal(undoableTurns(index, { round, campaignId: id }), points.length);
    for (const point of points) {
      const entry = roundPoint(index, point.round, round, id);
      assert.equal(entry?.id, point.id);
      assert.deepEqual(entry.timeline, point.timeline);
    }
    return { index, game: state.game };
  };
  inspect(GAME, 4);
  const original = files(GAME);
  const [copy, sibling] = runStore(root, `
    const bundle = store.exportGameBundle("${GAME}");
    const snapshotsText = JSON.stringify(store.readGameSnapshots("${GAME}"));
    const duplicate = () => store.importGameBundle({ ...bundle, sourceCampaignId: "${GAME}", snapshotsText }).game.id;
    ${report("[duplicate(), duplicate()]")}
  `);
  assert.equal(new Set([GAME, copy, sibling]).size, 3);
  runStore(root, `store.setActiveGame("${sibling}");`);
  inspect(sibling, 4);
  const untouched = files(sibling);
  runStore(root, `store.setActiveGame("${copy}");`);
  const { index, game } = inspect(copy, 4);
  const target = roundPoint(index, 2, game.round, copy);
  const point = readJson(runStore(root, report(`store.resolveRuntimeRestorePoint("${target.id}")`)));
  const selection = { currentRound: game.round, expectedRound: 2, expectedSnapshotId: target.id };
  assert.throws(() => checkedRound(history[1], selection, game, copy), /saved round changed/);
  const restoreRound = checkedRound(point, selection, game, copy);
  const payload = { ...point.state, expectedGameId: copy, restoreRound };
  runStore(root, `store.writeRuntimeTurnState(${JSON.stringify(payload)});`);

  // Reopen in a fresh process. The target and future are gone in this copy only.
  inspect(copy, 2);
  assert.deepEqual(files(GAME), original);
  assert.deepEqual(files(sibling), untouched);
});

test("a desktop branch starts at the chosen round and the two games can take different paths", () => {
  const root = gameWithHistory();
  const prompts = { story: "A quiet port" };
  writeJson(path.join(root, "games", GAME, "prompts.json"), prompts);
  runStore(root, `store.writeGameParkedTurn("${GAME}", { campaignId: "${GAME}", round: 4 });`);
  const original = gameFiles(root, GAME);
  const { first, second, active } = runStore(root, `
    const { revision } = store.readRoundReview("snap-2-1000");
    const branch = () => store.branchGame("${GAME}", {
      snapshotId: "snap-2-1000", round: 2, currentRound: 4, revision,
    }).game;
    const first = branch();
    const second = branch();
    ${report("{ first, second, active: store.getLibraryCatalog().activeGameId }")}
  `);
  assert.equal(active, GAME);
  assert.equal(new Set([first.id, second.id, GAME]).size, 3);
  assert.equal(new Set([first.name, second.name, "Campaign"]).size, 3);
  assert.match(first.name, /Campaign.*2/);
  const copy = first.id;
  assert.deepEqual(readJson(path.join(root, "games", copy, "prompts.json")), prompts);
  const sibling = gameFiles(root, second.id);
  const open = (id) => runStore(root, `
    const gameId = ${JSON.stringify(id)};
    store.setActiveGame(gameId);
    const read = key => store.readRuntimeJsonAsset(key).data;
    const state = Object.fromEntries(${JSON.stringify(Object.keys(stateAt(2)))}.map(key => [key, read(key)]));
    ${report('{ state, points: read("snapshots"), parked: store.readGameParkedTurn(gameId) }')}
  `);
  const start = open(copy);
  assert.deepEqual(start.state, stateAt(2));
  assert.equal(start.parked, null);
  assert.deepEqual(start.points, [{ ...history[2], campaignId: copy }]);
  assert.equal(undoableTurns(start.points, { round: 2, campaignId: copy }), 1);

  // Deliberately reuse the same point and event IDs in two different games.
  const advance = (id, round, decision) => {
    const state = stateAt(round);
    const snapshot = snap(round, { campaignId: id, id: "choice", state, timeline: { eventIds: ["result"] } });
    const next = {
      ...state, game: stateAt(round + 1).game, events: [{ id: "result", title: decision }],
      world: { ...state.world, person: { ...state.world.person, diary: [{ id: "trip", plan: decision }] } },
    };
    runStore(root, `
      store.changeRuntimeRestorePoints(${JSON.stringify({ campaignId: id, beforeRound: round, snapshot })});
      store.writeRuntimeTurnState(${JSON.stringify({ ...next, expectedGameId: id })});
    `);
    return next;
  };
  const alternate = advance(copy, 2, "Stay in town");
  assert.deepEqual(gameFiles(root, GAME), original, "playing the copy never touches a source file");
  const source = open(GAME);
  assert.deepEqual(source.state, stateAt(4));
  assert.deepEqual(source.points, history);
  assert.equal(source.parked.campaignId, GAME);
  const continued = advance(GAME, 4, "Board the ferry");
  for (const [id, expected, count] of [[copy, alternate, 2], [GAME, continued, 4]]) {
    const { state, points } = open(id);
    assert.deepEqual(state, expected);
    assert.equal(points.length, count);
    assert.equal(points[0].id, "choice");
    assert.ok(points.every(point => point.campaignId === id));
    assert.deepEqual(points[0].state, stateAt(count));
  }
  assert.deepEqual(gameFiles(root, second.id), sibling);
});

test("a changed game or a damaged or foreign point cannot leave a partial desktop branch", () => {
  const root = gameWithHistory();
  const request = runStore(root, `
    const { revision } = store.readRoundReview("snap-3-1000");
    ${report('{ snapshotId: "snap-3-1000", round: 3, currentRound: 4, revision }')}
  `);
  const refuse = body => {
    const before = gameFiles(root, GAME);
    const failure = runStore(root, `
      let failure = "";
      try { store.branchGame("${GAME}", ${JSON.stringify(body)}); }
      catch (error) { failure = error.message; }
      ${report("failure")}
    `);
    assert.match(failure, /game changed|round|history|restore point/i);
    assert.deepEqual(readdirSync(path.join(root, "games")), [GAME]);
    assert.deepEqual(readJson(path.join(root, "game-manifest.json")).order, [GAME]);
    assert.deepEqual(gameFiles(root, GAME), before);
  };
  refuse({ ...request, round: 1 });
  refuse({ ...request, revision: "stale" });
  const file = id => path.join(storageOf(root), "snapshots", id + ".json");
  writeJson(file(history[1].id), { ...history[1], campaignId: "another" });
  refuse(request);
  writeJson(file(history[1].id), history[1]);
  writeJson(file(history[0].id), { ...history[0], state: { ...history[0].state, advisor: null } });
  refuse(request);
});

test("a late edit between review and publication blocks a desktop return without a partial write", () => {
  const root = gameWithHistory();
  const result = runStore(root, `
    const review = () => store.readRoundReview("snap-2-1000");
    const before = review();
    const payload = ({ campaignId, revision, snapshot }) => ({
      ...snapshot.state, expectedGameId: campaignId,
      restoreRound: { id: snapshot.id, currentRound: 4, round: 2, revision },
    });
    const chat = [{ id: "thread", messages: [{ text: "Tuesday" }] }];
    store.writeRuntimeJsonAsset("chat", chat);
    let denied;
    try { store.writeRuntimeTurnState(payload(before)); } catch (error) { denied = error.status; }
    const after = review();
    const count = store.readGameSnapshots(before.campaignId).length;
    store.writeRuntimeTurnState(payload(after));
    ${report("{ denied, count, current: after.current, changed: before.revision !== after.revision, game: store.readRuntimeJsonAsset('game').data }")}
  `);
  assert.equal(result.denied, 409);
  assert.equal(result.changed, true);
  assert.equal(result.count, 3);
  assert.deepEqual(result.current, { ...stateAt(4), chat: [{ id: "thread", messages: [{ text: "Tuesday" }] }] });
  assert.deepEqual(result.game, stateAt(2).game);
});

test("an archive with one foreign restore point is rejected before a new game is created", () => {
  const root = gameWithHistory();
  const error = runStore(root, `
    const bundle = store.exportGameBundle("${GAME}");
    const snapshots = store.readGameSnapshots("${GAME}");
    snapshots[1].campaignId = "unrelated";
    let message = "";
    try {
      store.importGameBundle({ ...bundle, sourceCampaignId: "${GAME}", snapshotsText: JSON.stringify(snapshots) });
    } catch (error) { message = error.message; }
    ${report("message")}
  `);
  assert.match(error, /another game/i);
  assert.deepEqual(readdirSync(path.join(root, "games")), [GAME]);
  assert.deepEqual(readJson(path.join(root, "game-manifest.json")).order, [GAME]);
  assert.deepEqual(runStore(root, report(`store.readGameSnapshots("${GAME}")`)), history);
});

test("a missing indexed file prevents exporting a partial history", () => {
  const root = gameWithHistory();
  assert.deepEqual(runStore(root, report(`store.readGameSnapshots("${GAME}")`)), history);
  rmSync(path.join(storageOf(root), "snapshots", "snap-2-1000.json"));
  const exportError = () => runStore(root, `
    let message = "";
    try { store.readGameSnapshots("${GAME}"); } catch (error) { message = error.message; }
    ${report("message")}
  `);
  assert.match(exportError(), /restore point|history|ENOENT|snapshot/i);
  assert.deepEqual(filesOf(root), ["snap-1-1000.json", "snap-3-1000.json"]);
  assert.equal(readJson(path.join(storageOf(root), "snapshots-index.json")).entries.length, 3);
  rmSync(path.join(storageOf(root), "snapshots-index.json"));
  assert.match(exportError(), /restore point index/);
});

test("the owner-rename migration discards every restore-point file", () => {
  const root = buildDataDir({ legacy: [snap(1)] });
  runStore(root, `store.readRuntimeJsonAsset("snapshots");`);
  assert.equal(filesOf(root).length, 1);
  // A code-keyed world: the next read migrates it, and restore points taken
  // before the rename would restore code-keyed state.
  writeJson(path.join(root, "games", GAME, "world.json"), { regionOwnershipOverrides: { r1: "USA" }, ownerCodes: ["USA"] });
  const result = runStore(root, report(`{ list: store.readRuntimeJsonAsset("snapshots").data }`));
  assert.deepEqual(result.list, []);
  assert.equal(existsSync(path.join(storageOf(root), "snapshots")), false);
  assert.equal(existsSync(path.join(storageOf(root), "snapshots-index.json")), false);
});

test("the slot plan reuses what is stored and names the rest", () => {
  const slotFor = (id, attempt) => `${id || "rp"}${attempt ? `-${attempt}` : ""}`;
  const first = planRestorePointSlots([], [snap(2), snap(1)], { slotFor });
  assert.deepEqual(first.writes.map((write) => write.slot), ["snap-2-1000", "snap-1-1000"]);
  const next = planRestorePointSlots(first.entries, [snap(3), snap(2)], { slotFor });
  assert.deepEqual(next.writes.map((write) => write.slot), ["snap-3-1000"]);
  assert.deepEqual(next.drops, ["snap-1-1000"]);
  const all = planRestorePointSlots(first.entries, [snap(2), snap(1)], { slotFor, reuse: false });
  assert.equal(all.writes.length, 2, "reuse: false writes every one again");
  assert.deepEqual(all.drops, []);
});
