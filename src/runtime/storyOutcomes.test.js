/*! Orbis — verify a scheduled event and the view from it, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { AS_WRITTEN, activeAt } from "./castProfile.js";
import { outcomeGuide, outcomeProblem, outcomeRecord, recordedOutcome, revisitGuide, revisitProblem, storyOutcomes } from "./storyOutcomes.js";

// The private reason for a missing film must not follow either ending into
// the diary. A visitor can see a picture without learning how it survived.
const date = "2030-03-17";
const show = {
  id: "show", date, truth: "The director used a stolen key to retrieve the reel.",
  who: ["Ana Diaz"], needs: ["There is power at the cinema."],
  outcomes: [
    { id: "screened", result: "Ana recognises her family in the film.", about: ["film", "cinema"],
      names: ["Ana", "Ana Diaz"], places: ["old cinema", "screening room"],
      evidence: ["her family", "your family", "parents", "her father", "my father"],
      conflicts: ["only static", "blank screen", "nothing but static"], secrets: ["stolen key"],
      revisit: "The film can be seen again in the same screening room." },
    { id: "lost", result: "The projector went dark.", about: ["film", "cinema"], places: ["old cinema"],
      when: ["cut the power", "fuse is gone"], evidence: ["went dark", "no power"],
      conflicts: ["film played", "film plays"], revisit: "The cinema remains closed until repairs." },
  ],
};
const life = { story: [show] };
const participant = { person: { name: "Ana Diaz" }, near: "mine", ending: true };
const witness = { person: { name: "Jo Li" }, near: "near", ending: true };
const away = { ...witness, near: "far" };
const now = record => ({ points: { show: { standing: "done", date, ...record } } });
const screen = "Ana recognises her father on the screen.";
const revisit = "I go back to the cinema and watch the film.";

test("participant, bystander and absent player share a world but remember their own experience", () => {
  const first = outcomeRecord(show, "You spot your parents by the window.", participant);
  const near = outcomeRecord(show, "Ana laughs. " + screen, witness);
  const missed = outcomeRecord(show, "The lights go down. You leave early.", witness);
  const far = outcomeRecord(show, screen, away);
  assert.deepEqual(first, { outcome: "screened", how: AS_WRITTEN, observation: "observed", witnessed: "You spot your parents by the window." });
  assert.deepEqual(near, { ...first, witnessed: screen });
  assert.deepEqual(missed, { observation: "missed", how: AS_WRITTEN, outcome: "screened" });
  assert.deepEqual(far, missed);
  for (const record of [first, near, missed, far]) {
    assert.equal(activeAt({ by: "show" }, date, now(record), life), true);
    assert.doesNotMatch(JSON.stringify(record), /stolen|director/iu);
  }
  assert.equal(outcomeGuide(show, away), "");
  assert.doesNotMatch(outcomeGuide(show, participant), /stolen|director|cut the power/iu);
  assert.match(outcomeGuide(show, participant), /old cinema.*Ana.*parents/u);
  assert.match(revisitGuide(life, now(near), revisit), /Ana recognises her father/u);
  assert.doesNotMatch(revisitGuide(life, now(far), revisit), /Ana|father|parents|director|stolen/iu);
  assert.match(revisitGuide(life, now(far), revisit), /did not witness/iu);
});

test("an opening can pause, but an observed ending needs a real result for the right character", () => {
  const ctx = { ...witness, observed: true };
  assert.equal(outcomeProblem(show, "The screen flickers.", { ...ctx, ending: false }), "");
  for (const wrong of [
    "The screen flickers.", "Jo recognised her father.", "You saw your parents.",
    "Ana hoped to find her family.", "Ana never saw her father.", "Did Ana see her parents?",
    "Ana asks about her parents.", "Ana asked whether her father was there.",
    "Ana scans the street for any sign of her parents.", "Ana is looking for her father.",
    "Ana waits while Jo sees her father.", "Jo sees her father while Ana waits.",
    "Jo sees her father and Ana waits.", "Ana waits and Jo sees her father.",
  ]) {
    assert.ok(outcomeProblem(show, wrong, ctx), wrong);
    assert.deepEqual(outcomeRecord(show, wrong, ctx), { observation: "unresolved" });
  }
  for (const result of [screen, "In the last row, Ana sees her parents.", "Ana looks again. She recognises her family."]) {
    assert.equal(outcomeProblem(show, result, ctx), "", result);
    assert.equal(outcomeRecord(show, result, ctx).observation, "observed");
  }
});

test("questions, denials and an unrelated viewer do not rewrite a resolution", () => {
  assert.ok(outcomeProblem(show, "Ana saw only static.", witness));
  assert.ok(outcomeProblem(show, "It was a blank screen.", { ...witness, ending: false }));
  assert.equal(outcomeProblem(show, "Was there only static?", witness), "");
  assert.equal(outcomeProblem(show, "There was no blank screen.", witness), "");
  assert.equal(outcomeProblem(show, "You saw your own reflection in the glass. " + screen, witness), "");
  assert.ok(outcomeProblem(show, "The director returns the stolen key.", witness));
  assert.ok(revisitProblem(life, now(outcomeRecord(show, screen, witness)), "The stolen key lay beside the film."));
  assert.ok(revisitProblem(life, null, "I had a stolen key."));
  assert.ok(revisitProblem(life, { points: {} }, "The key was a STOLEN-KEY."));
  assert.equal(revisitProblem(life, null, "The stolen keyboard was recovered."), "");
  assert.ok(!revisitProblem(life, now(outcomeRecord(show, screen, witness)), "You watch the rain in the street."));
});

test("an earlier public observation can complete an ending but a player line or secret cannot", () => {
  const line = { who: "Ana Diaz", says: "That's my father!" };
  const record = (...lines) => outcomeRecord(show, "The lights came up.", { ...participant, page: { date, lines } });
  assert.equal(record(line).witnessed, line.says);
  assert.equal(record({ says: screen, who: "" }).observation, "observed");
  for (const extra of [{ secret: true }, { private: true }, { me: true }, { hidden: true }, { visible: false }, { says: "[Private] That's my father!" }]) {
    assert.deepEqual(record({ ...line, ...extra }), { observation: "unresolved" });
  }
  assert.equal(record({ ...line, says: "That's my father! [Secret] The director used a stolen key." }).witnessed, "That's my father!");
  const search = { says: "Ana takes a seat. She turns, scanning the dark screen for any sign of her parents." };
  assert.equal(record(search).observation, "unresolved");
  const correction = { ...line, says: "I was mistaken. There was only static." };
  assert.equal(record(line, correction).observation, "unresolved");
  assert.equal(record(correction, line).observation, "observed");
  assert.equal(record({ ...line, says: "Jo sees her father." }).observation, "unresolved");
  assert.equal(outcomeRecord(show, screen, { ...participant, page: { text: screen, secret: true } }).observation, "unresolved");
  assert.equal(outcomeRecord(show, "", { ...participant, page: { date: "2030-03-18", lines: [line] } }).observation, "unresolved");
});

test("an earned player intervention changes the result and the next visit, even on reload", () => {
  const ctx = { ...participant, page: { date, lines: [
    { me: true, says: "I pull the master switch." },
    { who: "", says: "You cut the power to the cinema." },
  ] } };
  assert.match(outcomeGuide(show, ctx), /projector went dark/iu);
  assert.ok(outcomeProblem(show, screen, ctx));
  const changed = outcomeRecord(show, "The projector went dark.", ctx);
  assert.deepEqual(changed, { observation: "observed", outcome: "lost", how: "The projector went dark.", witnessed: "The projector went dark." });
  const story = now({ ...recordedOutcome(JSON.parse(JSON.stringify(changed))), how: changed.how });
  assert.equal(activeAt({ by: "show" }, date, story, life), false);
  assert.match(revisitGuide(life, story, revisit), /closed until repairs/u);
  assert.doesNotMatch(revisitGuide(life, story, revisit), /parents|father/iu);
  assert.ok(revisitProblem(life, story, "The film plays as usual."));
  assert.equal(revisitProblem(life, story, "The ticket office is closed.", revisit), "");
  const before = now(outcomeRecord(show, screen, witness));
  assert.match(revisitGuide(life, before, revisit), /seen again/iu);
  assert.equal(revisitProblem(life, before, "The film plays as usual."), "");
});

test("a proposed change cannot supply its own permission", () => {
  for (const page of [
    { plan: "I cut the power." }, { text: "You could cut the power." },
    { text: "You tried to cut the power." }, { text: "You did not cut the power." },
    { lines: [{ me: true, says: "I cut the power." }] },
    { lines: [{ who: "Jo", says: "I cut the power." }] },
    { text: "“You cut the power,” Jo says." },
    { hidden: true, text: "You cut the power." }, { text: "You cut the power.", date: "2030-03-20" },
    { text: "You cut the powerboat loose." },
    { turned: "You cut the power." }, { text: "You cut the power. The projector went dark." },
  ]) {
    const record = outcomeRecord(show, "You cut the power. The projector went dark.", { ...participant, page, follow: { text: "I cut the power." } });
    assert.deepEqual(record, { observation: "unresolved" }, JSON.stringify(page));
  }
  const prior = { fact: show.needs[0], words: "The fuse is gone.", date };
  const resolve = row => outcomeRecord(show, "", { ...away, storyNow: { fallen: [row] } }).outcome;
  assert.equal(resolve(prior), "lost");
  assert.equal(resolve({ ...prior, date: "2030-04-01" }), "screened");
  assert.equal(resolve({ ...prior, fact: "A different switch." }), "screened");
  const missed = { ...away, storyNow: { points: { show: { standing: "off" } } } };
  assert.deepEqual(outcomeRecord(show, "", missed), {});
  const secret = structuredClone(show);
  secret.outcomes[1].result = "A stolen key breaks.";
  assert.deepEqual(outcomeRecord(secret, "", { ...away, storyNow: { fallen: [prior] } }), { observation: "unresolved" });
});

test("a return uses the established setting, without exporting it into another story", () => {
  const story = now(outcomeRecord(show, screen, witness));
  assert.ok(revisitProblem(life, story, "You go back to the bathroom and find the film.", revisit));
  assert.equal(revisitProblem(life, story, "You return to the old cinema.", revisit), "");
  assert.equal(revisitProblem(life, story, "You head back into the screening room.", revisit), "");
  assert.equal(revisitGuide(life, story, "I call Ana on the phone."), "");
  assert.equal(revisitGuide(life, story, revisit, "2030-02-14"), "");
  assert.equal(revisitGuide(life, { ...story, open: "show" }, revisit), "");
  assert.equal(revisitGuide(life, now({ ...story.points.show, standing: "off" }), revisit), "");
  assert.equal(revisitGuide(life, now({ ...story.points.show, observation: "unresolved" }), revisit), "");
  assert.equal(revisitGuide(life, now({ ...story.points.show, outcome: "removed" }), revisit), "");
  assert.equal(revisitGuide(life, now({ ...story.points.show, witnessed: "The stolen key." }), revisit).includes("stolen key"), false);
});

test("non-Latin literal phrases work, old saves and edited branches stay safe", () => {
  const event = { outcomes: [{ result: "林收到奖杯。", names: ["林"], evidence: ["奖杯"], conflicts: ["没收到"] }] };
  assert.equal(outcomeRecord(event, "林收到奖杯。", participant).observation, "observed");
  assert.ok(outcomeProblem(event, "林没收到奖杯。", participant));
  assert.equal(outcomeGuide({ truth: "Hidden cause." }, participant), "");
  assert.deepEqual(outcomeRecord({}, "", participant), {});
  assert.deepEqual(recordedOutcome({ how: "as it was written" }), {});
  assert.deepEqual(recordedOutcome({ observation: "missed", witnessed: screen }), { observation: "missed" });
  assert.deepEqual(storyOutcomes([null, show.outcomes[1]]), []);
  assert.deepEqual(storyOutcomes([{ ...show.outcomes[0], private: true }, show.outcomes[1]]), []);
  assert.deepEqual(storyOutcomes([{ result: "[Secret] Do not tell." }]), []);
  assert.deepEqual(storyOutcomes([...show.outcomes, { id: "third", result: "No permission." }]), show.outcomes);
  assert.equal(outcomeGuide({ ...show, now: { standing: "changed", how: "The cinema burned down." } }, participant), "");
});
