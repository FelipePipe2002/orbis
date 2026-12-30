/*! Orbis — check care, recovery and visits against dated pages, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { addGameDays } from "./gameDates.js";
import { recoveryAt, recoveryGuide, recoveryProblem } from "./recovery.js";

const date = "2030-03-04"; // Monday
const day = offset => addGameDays(date, offset);
const life = { cast: { lead: { name: "Kai Flynn", aliases: ["Flynn"] }, nurse: { name: "Mina Lopez" } } };
const person = { name: "Dana Forester", people: [{ name: "Ana Singh" }, { name: "Kai Flynn" }] };
const row = (text, n = 0, id = "page-" + n) => ({ id, text, date: day(n) });
const saved = (...diary) => ({ ...person, diary });
const check = (current, text, offset = 0, pages) => recoveryProblem(life, current, day(offset), text, pages);

test("a brief hospital visit does not take the patients to the lake", () => {
  const hospital = row("You stand outside the hospital wing. Mina checks Kai’s pulse. “You may have five minutes,” she says. Kai is awake but his eyelids droop. You look at Ana, who is sitting up with a bruised face.");
  const current = saved(hospital);
  assert.deepEqual(recoveryAt(life, current, date).map(x => [x.name, x.visits]), [["Kai Flynn", "brief"], ["Ana Singh", "brief"]]);
  assert.match(check(current, "Kai leans back on the bench. You pass the bread. Ana turns away from the lake."), /Kai Flynn/);
  assert.match(check(current, "You find Ana sitting at the lake."), /Ana Singh/);
  assert.equal(check(current, "You visit Kai in the hospital wing for five minutes. He talks about the lake."), "");
  assert.match(check(current, "You sit beside Kai in the hospital wing all morning."), /brief/);
  assert.equal(check(current, "The nurse discharges Kai. You join Kai at the lake."), "");
  assert.match(check(current, "You join Kai at the lake. The nurse discharges Kai."), /Kai/);
  assert.equal(check(current, "You visit Kai at the hospital. Later you join Mina at the lake."), "");
  assert.equal(check(current, "Ana stands beside the lake.", 1), "", "a single visit cannot prove an indefinite hospital stay");
});

test("a recent knockout needs recovery before active play, without excluding spectators", () => {
  const impact = row("The impact knocked Kai unconscious.");
  const game = "Ana stands on the pitch. Kai has it under one arm.";
  assert.match(check(saved(impact), game, 2), /sidelined/);
  const lounge = "You set up the chessboard by the fire. Kai places his hand on his bishop.";
  assert.match(check(saved(impact), lounge, 2), /consciousness/);
  assert.match(check(saved(impact), "Kai wants Ana to defend his skills, and so Kai sulks in a corner.", 2), /bedside/);
  assert.equal(check(saved(impact), "Kai has recovered. " + lounge, 2), "");
  assert.equal(check(saved(impact), "At the hospital Kai sits up in bed and accepts a card.", 2), "");
  assert.equal(check(saved(impact), "You ask about Kai at the office.", 2), "");
  assert.equal(check(saved(impact), "Kai watches from the stands at the stadium.", 2), "");
  assert.equal(check(saved(impact, row("Kai has recovered.", 1)), game, 2), "");
  assert.equal(check(saved(impact), game, 20), "");
});

test("the same recovery and closure dates survive advance length and reload", () => {
  const ward = row("Kai is admitted to hospital for two weeks. No visitors.");
  const leave = row("Ana is on medical leave for three days.", 4);
  const patient = row("Kai is still in the hospital. No visitors.", 7);
  const pages = [ward, leave, patient];
  for (const n of [0, 3, 4, 6, 7, 13, 14, 20]) {
    const current = JSON.parse(JSON.stringify(saved(...pages.filter(page => page.date <= day(n)))));
    const short = recoveryAt(life, current, day(n));
    assert.deepEqual(recoveryAt(life, person, day(n), pages), short);
    assert.deepEqual(recoveryAt(life, saved(...pages), day(n)), short);
    assert.equal(Boolean(check(current, "Kai runs onto the field.", n)), n < 14);
    assert.equal(Boolean(check(person, "Kai runs onto the field.", n, pages)), n < 14);
    assert.equal(Boolean(check(current, "Ana clocks in at the factory.", n)), n >= 4 && n < 7);
    assert.equal(Boolean(check(current, "Ana reads by the lake.", n)), false);
  }
  assert.doesNotMatch(recoveryGuide(life, saved(...pages), date), /Ana/);
  assert.match(recoveryGuide(life, saved(...pages), day(5)), /Ana Singh.*2030-03-11/);
  assert.equal(recoveryGuide(life, saved(...pages), day(15)), "");
});

test("authorised visits, conversations and discharge have distinct effects", () => {
  const ward = row("Kai is confined to bed in hospital until Friday. All visitors are barred.");
  const current = saved(ward);
  assert.match(check(current, "You sit by Kai's bedside."), /visitors/);
  assert.match(check(current, "You visit Kai in the ward."), /visitors/);
  for (const text of [
    "You ask whether you can visit Kai at the hospital.", "You wait outside the ward for news of Kai.",
    "The nurse lets you in. You sit by Kai’s bedside.", "Kai calls on the phone from the ward.",
    "You leave a note for Kai at reception.", "“Kai was playing on the lake yesterday,” Ana says.",
    "You imagine Kai running on the field.", "Kai talks about the field.",
  ]) assert.equal(check(current, text), "", text);
  const admitted = row("The nurse lets you in. You sit by Kai’s bedside.", 1);
  assert.match(check(saved(ward, admitted), "Kai walks across the courtyard.", 2), /in care/);
  assert.equal(check(current, "Kai walks across the courtyard.", 4), "");
  const released = row("The doctor discharges Flynn.", 2);
  assert.equal(check(saved(ward, released), "Kai walks across the courtyard.", 2), "");
  assert.match(check(current, "Kai walks across the courtyard.", 2), /in care/, "rewinding the release restores the restriction");
});

test("a sports restriction does not prevent spectating, ordinary work, or a later return", () => {
  const injury = row("Ana is sidelined for two weeks.");
  const current = saved(injury);
  assert.match(check(current, "Ana runs onto the pitch.", 5), /sidelined/);
  assert.match(check(current, "Ana joins the training session.", 5), /sidelined/);
  assert.equal(check(current, "Ana watches Kai train from the stands.", 5), "");
  assert.equal(check(current, "Ana clocks in at the office.", 5), "");
  assert.equal(check(current, "Ana is cleared to play. Ana joins the practice.", 5), "");
  assert.match(check(current, "Ana is not cleared to play. Ana joins the practice.", 5), /sidelined/);
  assert.equal(check(current, "Ana runs onto the pitch.", 14), "");
  const job = saved(row("Kai is off work through 2030-03-09."));
  assert.match(check(job, "Kai starts his shift at the workshop.", 5), /on leave/);
  assert.equal(check(job, "Kai starts his shift at the workshop.", 6), "");
});

test("a sighting of an aid does not make it permanent or invent a discharge date", () => {
  const sling = row("You wave at Ana, who is sitting with her arm in a sling.");
  const repeated = row("Ana stands up, her sling still on.", 23);
  const wearing = "Ana stands up from the sofa, her sling still on, and passes you the notebook.";
  const observed = saved(sling, repeated);
  assert.equal(check(observed, wearing, 5), "");
  assert.match(check(observed, wearing, 55), /sling/);
  assert.equal(check(observed, "Ana wears a sling again after a new injury.", 55), "");
  assert.equal(check(observed, "You remember when Ana wore a sling.", 55), "");
  assert.equal(check(saved(row("Ana needs a sling for three months.")), wearing, 55), "");
  assert.doesNotMatch(recoveryGuide(life, observed, date), /Restriction ends/);
  assert.match(check(saved(sling, row("Ana no longer needs her sling.", 4)), wearing, 5), /sling/);
});

test("only visible acts count, and an earlier page cannot see a later emergency even on its own date", () => {
  const hidden = "Kai is hospitalized for five days.";
  const before = row("Kai walks into the library.", 0, "early");
  const after = row(hidden, 0, "late");
  const current = saved(before, after);
  assert.equal(check(current, before), "");
  assert.match(check(current, before.text), /Kai/);
  const claims = saved({ ...before, plan: hidden, told: hidden, lines: [{ me: true, says: hidden }, { says: hidden, hidden: true }] },
    { ...after, private: true }, row("“Kai is hospitalized,” Mina says."), row("If Kai is admitted to hospital, call me."),
    row("Kai is not hospitalized."), row("[private] " + hidden), row(hidden, 1));
  assert.deepEqual(recoveryAt(life, claims, date), []);
  const both = saved(row("Kai and Ana are confined to bed for a week."));
  assert.deepEqual(recoveryAt(life, both, date).map(x => x.name), ["Kai Flynn", "Ana Singh"]);
  assert.match(check(both, "Kai and Ana meet you at the park."), /Kai/);
  const self = saved(row("You must stay in bed for two days."));
  assert.match(check(self, "You walk to the lake."), /Dana Forester/);
  const twin = { ...current, people: [...person.people, { name: "Kai Pierce" }] };
  assert.deepEqual(recoveryAt(life, twin, date), []);
});

test("an authored absence only bounds its own visible episode and never forecasts a hidden event", () => {
  const preset = { cast: { lead: { name: "Kai Flynn", gone: [{ by: "storm", from: date, to: day(10) }] } } };
  const text = "Kai and a visiting passenger lie petrified in the hospital wing. A nurse has barred all visitors until further notice.";
  const episode = saved(row(text, 0, "story-storm"));
  assert.equal(recoveryGuide(preset, person, date), "");
  assert.equal(recoveryGuide(preset, saved(row("Kai stays clear of the storm.", 0, "story-storm")), date), "");
  assert.doesNotMatch(recoveryGuide(preset, episode, date), /storm|2030-03-1/);
  assert.equal(recoveryAt(preset, episode, day(10))[0].visits, "closed");
  assert.equal(recoveryGuide(preset, episode, day(11)), "");
  assert.match(recoveryGuide(preset, saved(row(text, 0, "story-breakdown")), day(11)), /Kai/);
});

test("a time limit on visiting, a discharge and permission to return to training are separate", () => {
  const injury = row("Kai is sidelined for three weeks. Kai is hospitalized for a week. No visitors until Wednesday.");
  const home = row("The doctor discharges Kai.", 3);
  const current = saved(injury, home);
  assert.match(check(current, "You visit Kai in hospital.", 1), /visitors/);
  assert.equal(check(current, "You visit Kai in hospital.", 2), "");
  assert.match(check(current, "Kai walks to the lake.", 2), /in care/);
  assert.equal(check(current, "Kai walks to the lake.", 3), "");
  assert.match(check(current, "Kai trains on the field.", 3), /sidelined/);
  assert.equal(check(current, "The trainer clears Kai to play. Kai trains on the field.", 4), "");
  assert.equal(check(current, "Kai trains on the field.", 21), "");
});

test("roles, school admissions and recovering a lost object are not medical evidence", () => {
  const unrelated = saved(row("Ana is admitted to the academy. Kai is ruled out as a suspect. You are in the hospital to visit a friend."));
  assert.deepEqual(recoveryAt(life, unrelated, date), []);
  const stay = saved(row("Ana is admitted to the hospital."));
  assert.match(check(stay, "Ana has recovered the stolen ring. Ana walks to the lake.", 3), /in care/);
  assert.equal(check(stay, "Ana is back from hospital. Ana walks to the lake.", 3), "");
  const guest = saved(row("You visit Kai in hospital. The nurse gives you five minutes."));
  assert.deepEqual(recoveryAt(life, guest, date).map(x => x.name), ["Kai Flynn"]);
  assert.match(check(guest, "Kai walks to the lake."), /in care/);
});
