/*! Orbis — open choices and fallback drafts, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { beatsOf, buildIdeasRequest, buildPagesRequest, layDays, readIdeas, readPages } from "./personChain.js";
import { firstGoodPage } from "./personBest.js";
import { normalizePerson } from "../../runtime/person.js";

const date = "2010-01-02";
const player = normalizePerson({ name: "Ria Lee", people: [{ name: "Sam Cole", is: "a mechanic" }], ready: true });
const why = "Wants to see if you can handle a serious task.";
const does = "Sam brings a box of taps and asks you to file them.";
const [beat] = beatsOf(player, { acts: [{ date, who: "Sam Cole", idea: { part: "morning", does, why } }] });
const event = { ...beat, of: beat.id };
const note = "Sam brings a crate but there is no room, and so you promise to clear a shelf.";
const ask = "Sam lifts the lid. “Can you make room for these?” A loose bolt rolls off the bench, rattles across the tiles and disappears under a chair.";
const draft = text => "# 1. The spare shelf\n" + text;

test("a visitor's action survives planning and editing without exposing a private motive or committing the player", () => {
  assert.match(event.told, /box of taps/);
  assert.doesNotMatch(event.told, /serious task/);
  const [planned] = readIdeas("1. " + note, [event], player);
  assert.equal(planned.happens, "Sam brings a crate but there is no room.");
  for (const build of [buildIdeasRequest, buildPagesRequest]) {
    const request = build(player, [planned], {});
    assert.ok(request.userMessage.includes(does));
    assert.doesNotMatch(request.systemPrompt + request.userMessage, /serious task|you promise to clear/);
  }
  const steps = layDays(player, [beat], { from: "2010-01-01", to: date, days: 1, roll: () => 0.4 });
  assert.equal(steps.find(row => row.of === beat.id)?.motive, why);
});

test("private explanations, unauthorized promises, invented answers and absent visitors have distinct feedback on both reads", () => {
  for (const again of [false, true]) {
    const read = (text, options = {}) => {
      let problem = "";
      const pages = readPages(draft(text), [event], { again, onIssue: why => { problem = why; }, ...options });
      return { pages, problem };
    };
    assert.match(read(ask + " He wants to see if you can handle a serious task.").problem, /private reason/);
    assert.match(read(ask + " You promise to make room.").problem, /choice/);
    assert.match(read("You agree to clear the shelf. " + ask).problem, /choice/);
    assert.match(read(ask + " “Yes,” you reply.").problem, /choice/);
    assert.match(read("“Take it back,” says Sam Cole. " + ask, { elsewhere: ["Sam Cole"] }).problem, /away/);
    assert.equal(read(ask).pages.length, 1);
  }
});

test("a player-chosen answer remains playable, and a letter does not bring its sender into the room", () => {
  const told = "You have set out to do this, in your own words: “I promise to clear a shelf.”";
  const value = "Sam brings a crate, but there is no room, and so you promise to clear a shelf.";
  const [chosen] = readIdeas("1. " + value, [{ of: "p0", date, told }], player);
  assert.equal(chosen.happens, value);
  assert.equal(readPages(draft("You promise to deliver a piano. " + ask), [chosen], { again: true }).length, 0);
  assert.equal(readPages(draft("You promise to clear a shelf. " + ask), [chosen], { again: true }).length, 1);
  const letter = { date, of: "o0", told: "A letter from Sam Cole arrives." };
  const text = "The postman knocks and hands you a blue envelope. You read the note twice. “Could you spare a drawer for the tools?” The address on the back belongs to Sam Cole.";
  assert.equal(readPages(draft(text), [letter], { elsewhere: ["Sam Cole"] }).length, 1);
});

test("a reusable earlier draft wins over a weak strict result without allowing a distant visitor through", async () => {
  const weak = { title: "Room", text: "Dust fills the air. Shadows fall across your face." };
  const same = { title: "Box", text: "“The box is here. What do you think we should do with it?” Sam sets it down." };
  const away = { title: "Gone", text: "“The box is here. What do you think we should do with it?” says Kim Ford." };
  const options = { pages: [], elsewhere: ["Kim Ford"], reread: () => [away, same] };
  assert.deepEqual(await firstGoodPage(async () => [weak], options), [same]);
  assert.deepEqual(await firstGoodPage(async () => [away], { ...options, reread: () => [away] }), []);
});

test("ordinary actions cannot hide a later commitment on either reading", () => {
  for (const again of [false, true]) {
    const read = prose => readPages(draft(prose + " " + ask), [event], { again });
    const before = "You choose a chair. You sign your name on the receipt.";
    assert.equal(read(before).length, 1);
    assert.equal(read(before + " You promise to keep the tools safe.").length, 0);
    assert.equal(read(before + " You sign the contract.").length, 0);
    assert.equal(read(before + " You accept Sam’s offer.").length, 0);
    assert.equal(read("You accepted Sam’s offer yesterday.").length, 1);
  }
});

test("the writer may quote part of the title but must finish every quotation", () => {
  for (const again of [false, true]) {
    const read = (title, text = ask, options = {}) => readPages("# 1. " + title + "\n" + text, [event], { again, ...options });
    for (const title of ["The name “Storm”", "“Help!” at last", '"Left" or "Right"', "「声」が届く"]) {
      assert.equal(read(title)[0]?.title, title);
    }
    assert.equal(read("“The spare shelf.”")[0]?.title, "The spare shelf");
    assert.equal(read("The name “Storm")[0], undefined);
    assert.equal(read("A ruler", ask + ' The mark reads 5".').length, 1);
    let problem = "";
    const options = { onIssue: why => { problem = why; } };
    assert.equal(read("Dust", ask + " “Get a broom.", options).length, 0);
    assert.match(problem, /quotation/);
    const before = "“There is dust all over the cupboard.";
    assert.equal(read("Dust", ask + " " + before + " Get a broom!”", { ...options, earlier: [before] }).length, 0);
    assert.match(problem, /quotation/);
  }
});

test("a discarded draft does not remove sentences from a later valid page", () => {
  const rejected = "A loose bolt rolls off the bench, rattles across the tiles and disappears under a chair.";
  const got = readPages(draft(rejected) + "\n# 2. A request\n" + ask, [event, event]);
  assert.deepEqual(got.map(page => page.text), [ask]);
});
