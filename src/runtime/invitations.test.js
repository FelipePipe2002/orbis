/*! Orbis — invitations across scenes and conversations, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { pendingInvitation, sceneProposals, talkAgreement } from "./invitations.js";
import { normalizePerson, withSceneBeat, withTalk, withTalkBegunAnew } from "./person.js";

const date = "2026-12-31", tomorrow = "2027-01-01";
const who = "Sam Lee", other = "Kim Diaz";
const line = (says, name = who) => ({ who: name, says });
const page = (patch = {}) => ({ id: "p1", title: "The rosters", kind: "story", round: 2, date, you: true,
  text: '“Jo,” says Sam Lee. “Do you want to train with me tonight, or would you prefer to go home?”', ...patch });
const start = (entry = page(), patch = {}) => normalizePerson({
  name: "Jo Park", ready: true, work: "Striker", diary: [entry],
  people: [{ name: who, is: "teammate" }, { name: other, is: "coach" }], ...patch,
});
const scene = (person, said, ...lines) => withSceneBeat(person, {
  entryId: person.diary.at(-1).id, said, beat: { who, lines, feels: "the same" },
}, { date });
const talk = (person, said, says, when = date) => withTalk(person, { who, said, reply: { says, feels: "the same" } }, { date: when });
const load = p => normalizePerson(JSON.parse(JSON.stringify(p)));

test("a scene acceptance carries its speaker, hour and venue into the diary, once", () => {
  const before = start();
  assert.equal(pendingInvitation(before, who, date).part, "evening");
  const after = load(scene(before, "*I nod.* Yes, please. Can we ask Kim too?", line("Great. Meet me on the pitch at 7 pm.")));
  assert.equal(after.agreed.length, 1);
  const [one] = after.agreed;
  assert.deepEqual([one.who, one.day, one.part, one.time, one.where, one.others], [who, date, "evening", "at 7 pm", "the pitch", undefined]);
  assert.equal(one.text, "Train tonight");
  assert.equal(pendingInvitation(after, who, date), null);
  assert.deepEqual(scene(after, "Thanks!", line("Bring the red boots.")).agreed, after.agreed);
  const later = talk(after, "Is the pitch still wet?", "No, it is dry.");
  assert.deepEqual(withTalkBegunAnew(later, who).agreed, after.agreed);
});

test("accepting a page in direct chat retains the original terms and can be undone", () => {
  const before = start(page({ text: 'You stand in the workshop. Sam asks, “Meet me here tomorrow at 3 pm?”' }));
  const after = load(talk(before, "Yes, I will be there.", "Fine.", tomorrow));
  const [one] = after.agreed;
  assert.deepEqual([one.who, one.where, one.day, one.part, one.time], [who, "the workshop", tomorrow, "afternoon", "at 3 pm"]);
  const rewind = withTalkBegunAnew(after, who);
  assert.deepEqual(rewind.agreed, []);
  assert.equal(pendingInvitation(rewind, who, tomorrow).day, tomorrow);
  assert.equal(pendingInvitation(before, who, "2027-01-02"), null);
});

test("answering a remote offer uses the date it was made even on the next day", () => {
  const before = talk(start(page({ text: "A letter arrives." })), "Are you free?", "Let's meet online tomorrow at 16:30.");
  const after = talk(load(before), "Yes, see you then.", "Great!", tomorrow);
  const [one] = after.agreed;
  assert.deepEqual([one.who, one.day, one.time, one.part], [who, tomorrow, "at 16:30", "afternoon"]);
  assert.match(one.text, /online/u);
});

test("refusal, uncertainty, a proposed change of date and an unrelated yes are not consent", () => {
  const before = start();
  for (const said of ["No, thanks.", "Yes, if I finish my work.", "Maybe later.", "Yes, tomorrow instead.", "Kim, yes.", "Yes?"]) {
    assert.deepEqual(scene(before, said, line("Fine.")).agreed, [], said);
  }
  for (const says of ["No, I can't.", "Sorry, tomorrow instead?", "Maybe.", "I might be free."]) {
    assert.deepEqual(talk(before, "Let's meet in the studio tonight.", says).agreed, [], says);
  }
  const changed = page({ lines: [line("Meet me in the studio tonight?"), line("Is that your car?", other)] });
  assert.deepEqual(scene(start(changed), "Yes.", line("All right.", other)).agreed, []);
  assert.deepEqual(scene(before, "Yes.", line("Sorry, I can't make it after all.")).agreed, []);
  const tentative = start(page({ text: 'Sam says, “Let’s train together sometime.”' }));
  assert.equal(pendingInvitation(tentative, who, date), null);
  assert.equal(talkAgreement(tentative, { name: who }, "Let's train together sometime.", {
    says: "Sure.", agreed: { text: "Meet on Friday", day: tomorrow },
  }, date), null);
});

test("one speaker can accept a player proposal, without speaking for other guests", () => {
  const before = start(page({ text: "You finish closing the shop." }));
  const after = scene(before, "Shall we meet by the river tomorrow afternoon?", line("Yes, at 4 pm."));
  assert.equal(after.agreed.length, 1);
  const [one] = after.agreed;
  assert.deepEqual([one.who, one.day, one.where, one.time], [who, tomorrow, "the river", "at 4 pm"]);
  const direct = talk(before, "Let's meet by the river tomorrow afternoon.", "Sure, at 4 pm.");
  assert.equal(direct.agreed[0].where, "the river");
  assert.equal(direct.agreed[0].day, tomorrow);
});

test("two Sams, private pages, animals, overheard speech and generated player lines", () => {
  const p = start();
  p.people.push({ name: "Sam Reyes" }, { name: "Ace", animal: true });
  const offer = line("Meet me at the station tomorrow?", "Sam");
  assert.equal(sceneProposals(p, page({ text: "", lines: [offer] })).length, 0);
  const exact = sceneProposals(p, page({ text: "", lines: [offer], who: "Sam Reyes" }));
  assert.equal(exact[0].who, "Sam Reyes");
  for (const entry of [page({ private: true }), page({ lines: [{ ...offer, private: true }] }),
    page({ lines: [line(offer.says, "Ace")] }), page({ kind: "news" }),
    page({ text: 'Sam Lee asks Kim, “Meet me at the station tomorrow?”' })]) {
    assert.deepEqual(sceneProposals(p, entry), []);
  }
  const generated = page({ text: 'Sam Lee asks, “Meet me tomorrow?” “Yes,” you reply.' });
  assert.equal(sceneProposals(p, generated).some(o => o.accepted), false);
});

test("a named group and a stage rehearsal keep their actual participants across a reload", () => {
  const before = start(page({ text: "Sam asks, “Let's rehearse with Kim at the theatre tomorrow evening.”" }));
  const [one] = load(talk(before, "Yes, please.", "Good.")).agreed;
  assert.deepEqual([one.day, one.who, one.others, one.where], [tomorrow, who, other, "the theatre"]);
  const open = start(page({ text: "Sam says, “Let's rehearse together sometime. My bus leaves tomorrow.”" }));
  assert.equal(pendingInvitation(open, who, date), null);
});

test("stepping into a continuation answers only the speaker who was waiting", () => {
  const continuation = page({ kind: "next", id: "p2", text: "Sam waits for your answer.", who });
  const before = start(page(), { diary: [page(), continuation] });
  const after = scene(before, "Yes.", line("Perfect. Bring your boots."));
  assert.equal(after.agreed[0].day, date);
  assert.equal(after.agreed[0].who, who);
  const unrelated = start(page(), { diary: [page(), { ...continuation, text: 'Sam asks, “Are you hungry?”' }] });
  assert.deepEqual(scene(unrelated, "Yes.", line("Good.")).agreed, []);
  assert.deepEqual(scene(before, "Yes.", line("Good.", other)).agreed, []);
});

test("a time before the venue is preserved and a counteroffer still needs consent", () => {
  const before = start(page({ text: 'Sam asks, “Shall we meet at seven in the atrium tomorrow?”' }));
  const [one] = talk(before, "Yes.", "Great.").agreed;
  assert.deepEqual([one.time, one.where, one.day], ["at seven", "the atrium", tomorrow]);
  for (const reply of ["Sure, but Wednesday at ten works better.", "Yes, but I might not make it.", "What about Monday at five?"]) {
    assert.deepEqual(talk(before, "Yes.", reply).agreed, []);
    assert.deepEqual(scene(before, "Yes.", line(reply)).agreed, []);
  }
  const observer = start(page({ text: 'Sam asks, “Kim, meet me in the park tomorrow?”' }));
  assert.equal(pendingInvitation(observer, who, date), null);
});

test("explicit first-person action choices carry the player's answer and casual farewells stay casual", () => {
  const p = start();
  for (const said of ["I take the pen and say yes", "*I nod in agreement.*", "I tell her yes."]) {
    assert.equal(scene(p, said, line("Good.")).agreed.length, 1);
  }
  for (const said of ["I take the pen and say no", "I hesitate and say yes if I can.", "*I take the pen.*"]) {
    assert.deepEqual(scene(p, said, line("All right.")).agreed, []);
  }
  assert.equal(pendingInvitation(start(page({ text: 'Sam waves. “See you tomorrow!”' })), who, date), null);
  const changed = page({ lines: [line("Meet me at the studio tonight?"), line("You live here?", "A stranger")] });
  assert.deepEqual(scene(start(changed), "Yes.", line("All right.")).agreed, []);
});
