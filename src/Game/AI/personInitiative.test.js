/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { normalizePerson } from "../../runtime/person.js";
import { beatsOf, buildIdeasRequest } from "./personChain.js";
import { buildInitiativeRequest, readInitiative } from "./personInitiative.js";
import { buildJoinsRequest, readFetched, readJoins } from "./personJoins.js";

const mara = normalizePerson({ name: "Mara Lund", ready: true, age: 30, trouble: "She owes the bank a boat.", people: [{ name: "Pim Holt", is: "a neighbour", feels: 70 }, { name: "Ida", is: "her sister", feels: 80, away: true }], sheet: [{ key: "Family", value: "from the mainland" }] });
const others = [{ name: "Odd Berg", is: "a fisherman", manner: "cannot stand people from the mainland" }];
const request = buildInitiativeRequest(mara, { others, date: "2001-02-05", to: "2001-02-09", lately: [{ who: "Pim Holt", what: "a race to the pier" }] });
const { who, spirit } = request.tool.schema.properties.idea1.properties;

test("it is asked who would come, of all who are there and with who the player is in view", () => {
  assert.deepEqual(who.enum.slice(0, 3), ["Pim Holt", "Ida", "Odd Berg"]);
  assert.match(request.systemPrompt, /Family: from the mainland[\s\S]*Odd Berg, a fisherman\. cannot stand[\s\S]*a race to the pier/);
  assert.doesNotMatch(request.systemPrompt, /owes the bank/, "with their troubles in view everybody came with those");
});

test("all eight ideas keep their fields and the same six motives, explained once", () => {
  const { schema } = request.tool;
  const motives = ["warm", "fun", "need", "matter", "contest", "spite"];
  assert.deepEqual(schema.required, Array.from({ length: 8 }, (_, index) => `idea${index + 1}`));
  for (const field of schema.required) {
    const idea = schema.properties[field];
    assert.deepEqual(idea.required, ["who", "new_one", "why", "does", "along", "spirit", "part"]);
    assert.deepEqual(idea.properties.spirit.enum, motives);
    assert.deepEqual(idea.properties.who.enum, who.enum);
  }
  assert.match(request.systemPrompt, /why .*5–9 words[\s\S]*does .*12–18 words/);
  const answers = (values) => Object.fromEntries(values.map((value, index) => [`idea${index + 1}`, { who: "Pim Holt", does: "He challenges Mara to a race.", spirit: value }]));
  const old = ["they like them, or want to know them better", "for fun, out of boredom or mischief", "they need something, or cannot do it alone", "something is going on, and they want them in it", "to measure themselves with them", "they look down on them, envy them or are angry, and mean to hurt or to scare"];
  for (const value of old) {
    assert.equal(request.systemPrompt.split(value).length, 2);
    assert.ok(!JSON.stringify(schema).includes(value));
  }
  const ideas = readInitiative(answers(motives), mara);
  assert.deepEqual(ideas.map((idea) => idea.spirit), motives);
  assert.deepEqual(readInitiative(answers(old), mara), ideas);
});

test("the answer: known, new, and nothing that comes up by itself", () => {
  const idea = (more) => ({ who: "Pim Holt", new_one: "", why: "He is bored.", does: "Pim dares you to swim to the red buoy on Sunday.", along: "", spirit: spirit.enum[1], part: "morning", ...more });
  const all = readInitiative({
    idea1: idea(), idea2: idea({ who: who.enum.at(-1), new_one: "Tove Aas, the new teacher", does: "She asks you to show her where one finds amber.", spirit: spirit.enum[0] }),
    idea3: idea({ who: "Odd Berg", does: "He spits before your feet and asks when the ferry leaves for people like you.", spirit: spirit.enum.at(-1), along: "two of his crew" }),
    idea4: idea({ does: "Pim wants his ladder back, which is still in your shed." }), idea5: idea({ does: "x" }),
  }, mara, { others, open: [{ what: "Pim's ladder is still in your shed", due: "" }] });
  assert.deepEqual(all.map((one) => [one.who, one.is ?? "", one.spirit, one.along]), [["Pim Holt", "", "fun", ""], ["Tove Aas", "the new teacher", "warm", ""], ["Odd Berg", "", "spite", "two of his crew"]]);
  assert.deepEqual(readInitiative(null, mara), []);
});

test("on the page it is theirs: they begin it and ask, or mean to hurt", () => {
  const act = (idea) => beatsOf(mara, { acts: [{ who: idea.who, date: "2001-02-06", about: idea.does, idea: { why: "", along: "", part: "evening", ...idea } }] })[0];
  const kind = act({ who: "Pim Holt", does: "Pim dares Mara to swim to the buoy", spirit: "fun" });
  assert.match(kind.told, /^Pim Holt, a neighbour, has something in mind[\s\S]*dares you to swim to the buoy\.[\s\S]*wait for what you say/);
  assert.equal(kind.hour, 3);
  assert.match(act({ who: "Odd Berg", is: "a fisherman", does: "He laughs at your boots", spirit: "spite", along: "his crew" }).told, /a fisherman, with his crew, has[\s\S]*meant to hurt/);
});

test("friends come for the one who belongs to them, and that is told as being asked along", () => {
  const point = { id: "x", title: "The Boat Is Gone", where: "the harbour", who: ["Pim Holt"], seen: "The boat is gone.", opens: "Pim runs." };
  const { tool, userMessage } = buildJoinsRequest(mara, [point], { date: "2001-02-05" });
  assert.match(userMessage, /How they are with Mara Lund\]\n- Pim Holt: /);
  const { there, would } = tool.schema.properties.moment1.properties;
  const [not, planned] = there.enum;
  const [surely, maybe, hardly, never] = would.enum;
  const read = (is, how, roll) => [readJoins({ moment1: { there: is, would: how } }, [point], () => roll), readFetched({ moment1: { there: is, would: how } }, [point], () => roll)];
  assert.deepEqual([read(planned, never, 0), read(not, surely, 0.99), read(not, never, 0)], [[["x"], []], [["x"], ["x"]], [[], []]]);
  assert.deepEqual([read(not, maybe, 0.5)[1], read(not, maybe, 0.8)[1], read(not, hardly, 0.1)[1], read(not, hardly, 0.5)[1]], [["x"], [], ["x"], []], "chance has its say where they might");
  const invitation = buildJoinsRequest(mara, [{ ...point, truth: "Ida is on it." }]).userMessage;
  assert.match(invitation, /The boat is gone/);
  assert.doesNotMatch(invitation, /Ida is on it/);
  const [beat] = beatsOf(mara, { points: [{ ...point, near: "mine", joined: true, fetched: true, date: "2001-02-06", sight: point.seen }] });
  assert.match(beat.told, /do not want to go into it without you[\s\S]*asks you to come along/);
});

test("nobody flirts with a child", () => {
  const event = { date: "2001-02-05", hour: "in the morning", goes: "x" };
  assert.match(buildIdeasRequest(mara, [event]).systemPrompt, /flirt/);
  assert.doesNotMatch(buildIdeasRequest({ ...mara, age: 11 }, [event]).systemPrompt, /flirt/);
});
