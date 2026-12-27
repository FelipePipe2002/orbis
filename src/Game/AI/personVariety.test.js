/*! Orbis — a change of scene, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { normalizePerson, withDaysLived } from "../../runtime/person.js";
import { buildIdeasRequest, buildPagesRequest, chainTold, layDays, readIdeas, readPages } from "./personChain.js";
import { publicPages, varietyHint } from "./personVariety.js";

const from = "2026-02-01";
const me = normalizePerson({ name: "Ada", age: 23, ready: true });
const draw = { from, days: 7, count: 4, roll: () => 0.5 };
const ordinary = [{ of: "", dayKind: "joy" }];
const sample = (term = "bench") => Array.from({ length: 20 }, (_, i) => ({
  kind: "days", title: i < 2 ? term : "A day away",
  text: i < 7 ? `By the ${term}. ${i < 3 ? "She says and she smiles." : ""}` : "Out in the garden.",
}));

test("an ordinary hour remembers its kind through the plot, reading, diary and reload", () => {
  const laid = layDays(me, [], draw);
  assert.equal(new Set(laid.map(one => one.dayKind)).size, 4);
  const events = readIdeas("1. A cousin comes over for a meal.", laid.slice(0, 1), me);
  const pages = readPages("# 1. A hot supper\nYour cousin knocks at the kitchen door and holds out a box of fresh vegetables. You take the carrots and ask what happened to the potatoes. “Still growing,” he says.", events);
  const between = chainTold(pages).between.map(page => ({ ...page, story: page.text }));
  assert.equal(between.length, 1);
  const after = normalizePerson(withDaysLived(me, { between }, { from, to: "2026-02-08", round: 1 }));
  assert.equal(publicPages(after).at(-1).dayKind, laid[0].dayKind);
  assert.notEqual(layDays(after, [], draw)[0].dayKind, laid[0].dayKind);
  assert.deepEqual(layDays({ ...me, diary: [{ kind: "days", title: "Old", text: "Old page" }] }, [], draw), laid);
});

test("a preparation takes one free hour and cannot reveal a hidden or expired appointment", () => {
  const agreed = [
    { text: "An old debt", day: from }, { day: "2026-02-04", text: "A secret", hidden: true },
    { day: "2026-02-05", text: "A broken date", broken: true }, { day: "2026-02-10", text: "Relay race", who: "Ivo" },
  ];
  const beat = { id: "s0", date: "2026-02-02", told: "Meet the captain." };
  const laid = layDays({ ...me, agreed }, [beat], draw);
  const prep = laid.filter(item => item.dayKind === "prepare");
  assert.equal(prep.length, 1);
  assert.match(prep[0].goes, /Ivo.*Relay race.*outcome open/);
  assert.equal(laid[0].told, beat.told);
  assert.equal(laid[0].dayKind, undefined);
  assert.equal(layDays({ ...me, agreed: [{ ...agreed[3], day: "2026-04-04" }] }, [], draw).some(e => e.dayKind === "prepare"), false);
});

test("twenty public pages can suggest a rest, without counting a private page, a stat or repeated words in one scene", () => {
  const diary = sample();
  const hint = varietyHint({ diary }, ordinary);
  assert.match(hint, /bench/);
  assert.match(hint, /she says and she/);
  for (const change of [{ private: true }, { lines: [{ hidden: true }] }, { kind: "skill" }]) {
    assert.equal(varietyHint({ diary: [{ ...diary[0], ...change }, ...diary.slice(1)] }, ordinary), "");
  }
  assert.equal(varietyHint({ diary: [{ ...diary[0], text: diary[0].text.repeat(30) }, ...diary.slice(2), diary[19]] }, ordinary), "");
  assert.equal(varietyHint({ diary: [...diary, ...diary.slice(-14)] }, ordinary), "");
  assert.equal(varietyHint({ diary }, [{ of: "p0" }]), "");
});

test("honour required names, appointments, loose ends and words in other scripts", () => {
  const diary = sample("雪山");
  assert.match(varietyHint({ diary }, ordinary), /雪山/);
  for (const extra of [{ archive: [{ name: "雪山" }] }, { facts: [{ of: "雪山" }] }, { week: { hours: [{ meeting: "雪山" }] } },
    { plans: [{ text: "雪山" }] }, { threads: [{ what: "雪山" }] }]) {
    assert.doesNotMatch(varietyHint({ diary, ...extra }, ordinary), /雪山/);
  }
  assert.equal(varietyHint({ diary }, [...ordinary, { of: "s1", told: "雪山" }], { loose: ["She says and she nods."] }), "");
  const options = { variety: "A gentle reminder" };
  const laid = layDays(me, [], draw);
  assert.match(buildIdeasRequest(me, laid, options).systemPrompt, /gentle reminder/);
  assert.match(buildPagesRequest(me, laid, options).systemPrompt, /gentle reminder/);
  assert.doesNotMatch(buildPagesRequest(me, [{ ...laid[0], dayKind: undefined, of: "p1" }], options).systemPrompt, /gentle reminder/);
});
