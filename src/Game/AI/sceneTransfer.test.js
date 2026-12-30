/*! Orbis — a witnessed exchange precedes a change of hands, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { abruptTransfer } from "./sceneTransfer.js";

const person = { name: "Cam", people: [{ name: "Noa Hill" }, { name: "Coach Reid" }] };
const picks = { who: "Noa Hill", says: "*Kneels to pick up the glass ball* It didn't break." };
const coach = { who: "Coach Reid", says: "*Steps closer to Noa* That was dangerous." };
const end = { says: "Coach Reid holds the glass ball in her hand, her eyes fixed on the trees." };
const exchanged = [picks, coach, end];

test("a final narration cannot silently put the same object in a different character's hand", () => {
  assert.ok(abruptTransfer(person, {}, exchanged));
  assert.ok(abruptTransfer(person, { lines: [picks, coach] }, [end]));
  assert.ok(abruptTransfer(person, { text: "Noa catches the glass ball." }, [end]));
  assert.ok(abruptTransfer(person, {}, [{ says: "Ari picks up the plaque." }, { says: "Morgan holds the plaque." }]));
  assert.equal(abruptTransfer(person, { lines: exchanged }, [{ says: "The crowd disperses." }]), false);
});

test("physical handovers, a retrieval and changes of location explain a new holder", () => {
  for (const bridge of [
    { who: picks.who, says: "*hands it to the coach* Here." },
    { says: "Noa passes the glass ball to Coach Reid." },
    { says: "She takes the glass ball from Noa." },
    { says: "He gives it back, smiling." },
    { who: "Noa", says: "*drops the glass ball on the mat*" },
  ]) assert.equal(abruptTransfer(person, { lines: [picks] }, [bridge, end]), false, bridge.says);
  assert.equal(abruptTransfer(person, { text: "You catch the glass ball." }, [end], "*I hand it to the coach.*"), false);
  assert.ok(abruptTransfer(person, { text: "You catch the glass ball." }, [end], "I'll give it to Coach Reid tomorrow."));
});

test("a bystander's remark, a refusal and an offer are not completed transfers", () => {
  for (const line of [
    { who: "Noa Hill", says: "I gave it away." }, { says: "Noa says, “I hand it over.”" },
    { who: "Noa Hill", says: "*offers to hand it over* Shall I?" },
    { who: "Noa Hill", says: "*refuses to return the glass ball*" },
    { who: "Noa Hill", says: "*gives it back*", hidden: true },
    { says: "Noa hands over the whistle." },
  ]) assert.ok(abruptTransfer(person, {}, [picks, line, end]), line.says);
});

test("keep claims, another object and the actual current holder", () => {
  for (const line of [
    { says: "Noa holds the glass ball." }, { says: "Noa Hill holds the glass ball." },
    { says: "Coach Reid holds the blue ball." }, { says: "Coach Reid holds another glass ball." },
    { who: "Coach Reid", says: "I hold the glass ball. Who would dare challenge me?" },
    { says: "“Coach Reid holds the glass ball!” a boy shouts." },
    { says: "If Coach Reid holds the glass ball, be quiet." },
    { says: "Coach Reid holds the glass ball.", private: true },
  ]) assert.equal(abruptTransfer(person, {}, [picks, line]), false, line.says);
});
