/*! Orbis — dialogue in a scene and over a distance, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { normalizePerson, wasThere, withDaysLived, withTalk } from "../../runtime/person.js";
import { readPlans } from "./personRequest.js";
import { absentOnPage } from "./personPresence.js";
import { talkSetting, wrongInvitation } from "./personContact.js";
import { buildLinesRequest, buildSaidRequest, buildTalkRequest, freshAnswers, readLines, readTalk, recentScenes } from "./personTalk.js";
import { buildSceneRequest, readPlay } from "./personScene.js";

const date = "2004-07-01";
const who = "Rae Dev", other = "Rae Chen", said = "Yes, for half an hour.";
const life = { letters: "by glider post", story: [{ id: "fair", date, where: "the Harvest Hall of North Wharf" }] };
const entry = { id: "story-fair", date, kind: "story", title: "The Fair", you: true,
  text: "“Kit,” says Rae Dev, sliding a timetable across the bench. “Do you want to study with me tonight?”" };
const options = { date, life, near: [who], said };
const player = (more = {}) => normalizePerson({
  name: "Kit", people: [{ name: who, away: true }, { name: other, away: true }], diary: [entry], ...more,
});
const requests = (person, name = who) => [
  buildTalkRequest(person, name, said, options), buildSaidRequest(person, name, said, options), buildLinesRequest(person, name, options),
].map(item => item.systemPrompt);
const bad = "He can come if you send a glider to the Harvest Hall tonight.";
const good = "Half an hour is plenty. Let’s ask him ourselves.";

test("a speaker in today's scene can be answered face to face before the first turn, even if they live far away", () => {
  const person = player();
  const setting = talkSetting(person, person.people[0], options);
  assert.equal(setting.together, true);
  assert.equal(setting.letters, "");
  assert.deepEqual(setting.here, [who]);
  for (const prompt of requests(person)) {
    assert.match(prompt, /face to face at the Harvest Hall/);
    assert.match(prompt, /Invitation from Rae Dev awaiting the player's answer: Thursday 1 July · evening/);
    assert.doesNotMatch(prompt, /by glider post/);
  }
  assert.match(buildSceneRequest(person, entry, said, options).systemPrompt, /face to face at the Harvest Hall/);
  assert.equal(readTalk({ says: bad }, person, who, said, options), null);
  assert.deepEqual(freshAnswers(person, who, said, [bad, good], options), [good]);
  assert.deepEqual(readLines({ warm: bad, curious: good }, person, who, options), [good]);
  assert.equal(readPlay(who + ": " + bad, person, entry, options), null);
  assert.equal(readPlay(who + ": " + good, person, entry, options).scene[0].says, good);
});

test("letters to a third party or after leaving are fine, and a different Rae can still reply from home", () => {
  const person = player();
  const setting = talkSetting(person, person.people[0], options);
  assert.equal(wrongInvitation("Send me a letter.", setting), true);
  assert.equal(wrongInvitation("Send a letter to Rae Dev.", setting), true);
  for (const offer of ["Send a glider to the lighthouse.", "Send a letter to Rae Chen.", "Send me a letter when you get home.",
    "There’s no need to send a glider to the Harvest Hall.", "Send a parcel here.", "Shall we meet in the Harvest Hall?"]) {
    assert.equal(wrongInvitation(offer, setting), false, offer);
  }
  for (const prompt of requests(person, other)) {
    assert.match(prompt, /at a distance/);
    assert.match(prompt, /by glider post/);
    assert.doesNotMatch(prompt, /Invitation from Rae Dev|face to face at|before your eyes|hands you the salt/);
  }
  assert.equal(readTalk({ says: bad }, person, other, said, options).says, bad);
});

test("ambiguous names, mentions, letters, old pages and private or finished scenes do not bring a traveller back", () => {
  const person = player();
  const [one] = person.people;
  const here = (diary, extra = {}) => talkSetting({ ...person, diary, ...extra }, one, options).together;
  assert.equal(here([{ ...entry, who: "Rae", text: "“Shall we meet?”" }]), false);
  assert.equal(here([{ ...entry, who: "Rae", text: "You sit beside Rae Dev." }]), true);
  assert.equal(here([{ ...entry, text: "“I saw Rae Dev,” says Rae Chen." }]), false);
  assert.equal(here([{ ...entry, who, text: "A letter from Rae Dev arrives." }]), false);
  assert.equal(here([{ ...entry, who, text: "You write a letter to Rae Dev." }]), false);
  assert.equal(here([{ ...entry, who, text: "You hear Rae Dev on the phone." }]), false);
  assert.equal(here([{ ...entry, you: false }]), false);
  assert.equal(here([{ ...entry, alone: true }]), false);
  assert.equal(here([{ ...entry, private: true }]), false);
  assert.equal(here([{ ...entry, lines: [{ who, says: "Yes.", private: true }] }]), false);
  assert.equal(here([entry, { date, kind: "plan", text: "You cross town on foot." }]), false);
  assert.equal(here([{ ...entry, at: { lat: 1, lng: 2 } }], { place: { lat: 2, lng: 2 } }), false);
  assert.equal(talkSetting(person, one, { life, date: "2004-07-02" }).letters, life.letters);
});

test("a letter in the last scene only puts the correspondent at a distance", () => {
  const person = player({ people: [{ name: who }, { name: other }], diary: [{ ...entry, who, text: "You read a letter from Rae Dev." }] });
  assert.equal(talkSetting(person, person.people[0], options).remote, true);
  assert.equal(talkSetting(person, person.people[1], options).remote, false);
});

test("a direct reply carries a scene invitation through a reload, and a refusal stays distinct", () => {
  const person = player();
  const reply = readTalk({ says: good }, person, who, said, options);
  const next = normalizePerson(JSON.parse(JSON.stringify(withTalk(person, { who, said, reply }, { date }))));
  for (const prompt of requests(next)) {
    assert.match(prompt, /Agreed with Rae Dev: Thursday 1 July · evening · half an hour/i);
    assert.doesNotMatch(prompt, /Invitation from Rae Dev awaiting/);
  }
  const no = readTalk({ says: "Sorry, I'm working tonight.", answer: "says no" }, person, who, said, options);
  assert.equal(no.declined, true);
  assert.equal(withTalk(person, { who, said, reply: no }, { date }).agreed.length, 0);
});

test("chat prompts retain only this speaker’s active arrangements with the actual time, venue and other participants", () => {
  const plan = { id: "a", date, day: "2004-07-03", who, text: "Try the new winch.", time: "at six", part: "evening", where: "East End", others: "Jay" };
  const person = player({ diary: [], agreed: [
    plan, { ...plan, id: "b", who: other, text: "Unrelated meeting" }, { ...plan, id: "c", broken: true, text: "Cancelled meeting" },
    { ...plan, id: "d", date: "2004-06-28", day: "2004-06-30", text: "Past meeting" }, { ...plan, id: "e", date: "2004-07-02", text: "Future knowledge" },
  ] });
  for (const prompt of requests(person)) {
    assert.match(prompt, /Agreed with Rae Dev: Saturday 3 July · evening · at six · East End · with Jay · Try the new winch/);
    assert.doesNotMatch(prompt, /Unrelated meeting|Cancelled meeting|Past meeting|Future knowledge/);
  }
});

test("an answer can repeat the player's venue without revealing private details from the same place", () => {
  const note = "Rae Dev met Quinn Morgan in the library corridor and concealed a package in the school basement.";
  const person = player({ diary: [], people: [{ name: who, away: true, own: [{ date, secret: true, text: note }] }] });
  const cast = { rae: { name: who, keeps: "This speaker has a confidential arrangement." } };
  const context = { ...options, life: { ...life, cast } };
  const invite = "Could we study together in the school library tomorrow evening?";
  const reply = "I'm at home. The library is closed until school starts.";
  const read = (says, words = invite) => readTalk({ says }, person, who, words, context);
  assert.equal(read(reply)?.says, reply);
  assert.equal(read(reply, "Are you free tomorrow?"), null);
  assert.equal(read(reply + " I concealed a package."), null);
  assert.equal(read(reply + " Quinn Morgan sent me."), null);
  assert.equal(read("Quinn Morgan will be there.", "Could we study together at Quinn Morgan tomorrow?"), null);
});

const blocked = {
  letters: "by glider post",
  cast: { dev: { name: who, noMail: [{ from: "2004-07-01", to: "2004-07-12" }] }, chen: { name: other },
    bird: { name: "The falcon", animal: true, speaks: false, requiredIn: ["mail"] } },
};
const message = "I post Rae Dev a letter about my blue bicycle.";
const writer = text => player({ diary: [], plans: [{ id: "post", text }] });
const answer = (text, comes, day = "12 July", name = who) => readPlans({
  plan1: { depends: name, reach: "easy for them", takes: "done these days", comes, went: "done", day, who: name,
    feels: "closer", wants: "An invitation", paid: "nothing", earned: "nothing" }, after: {},
}, writer(text), { life: blocked, from: date, days: 60 });

test("the date sent governs a letter even on a long skip past the interruption", () => {
  const read = answer(message, "You post the letter about your blue bicycle. Rae Dev writes back.");
  const plan = read.plans[0];
  assert.equal(plan.date, "2004-07-12");
  assert.equal(plan.who, "");
  assert.deepEqual(plan.unanswered, [who]);
  assert.match(plan.comes, /no response/u);
  assert.doesNotMatch(plan.comes, /writes back|intercept|blocked/iu);
  const sender = writer(message);
  const to = "2004-08-30";
  const next = withDaysLived(sender, { ...read, plans: [{ ...plan, nth: 0 }] }, { from: date, to, round: 1 });
  const saved = normalizePerson(JSON.parse(JSON.stringify(next)));
  const contact = saved.people.find(one => one.name === who);
  assert.equal(contact.feels, sender.people[0].feels);
  assert.deepEqual(contact.memory, []);
  assert.match(saved.diary.at(-1).text, /blue bicycle/u);
  assert.deepEqual(saved.diary.at(-1).unanswered, [who]);
  assert.equal(wasThere(saved.diary.at(-1), who, saved), false);
  assert.equal(recentScenes(saved, contact, to), "");
  const context = { life: blocked, date: to };
  const readReply = (person, words) => readTalk({ says: words }, person, who, "Did you hear from me?", context);
  assert.equal(readReply(saved, "I read your letter last night."), null);
  assert.ok(readReply(saved, "No, I never got your letter."));
  assert.ok(readReply(saved, "I received your email."));
  assert.doesNotMatch(buildSaidRequest(saved, who, "Hello.", context).systemPrompt, /blue bicycle/iu);
  const resent = answer(message, "Rae Dev writes back about the bicycle.", "13 July").plans[0];
  assert.equal(resent.who, who);
  assert.equal(resent.unanswered, undefined);
  const delivered = normalizePerson({ ...saved, diary: [...saved.diary, { id: "new", date: resent.date, title: "Sent again", who, text: resent.comes, plan: resent.text }] });
  assert.ok(readReply(delivered, "I read your letter last night."));
  assert.equal(wasThere(delivered.diary.at(-1), who, delivered), true);
  assert.equal(wasThere(delivered.diary[0], who, delivered), false);
});

test("another delivery route or a second recipient cannot license a blocked postal reply", () => {
  const mixed = message + " I phone Rae Chen to check the date.";
  const bad = text => absentOnPage(writer(mixed), { date, plan: mixed, text }, blocked);
  assert.ok(bad("Rae Chen is on the phone. Rae Dev writes back."));
  assert.ok(bad("Rae Dev reads your letter."));
  assert.ok(bad("You send Rae Dev a sketch, but the falcon goes off course, and so you receive a reply months later."));
  assert.equal(bad("Rae Chen writes back."), false);
  assert.equal(bad("Rae Dev calls on the phone."), false);
  assert.equal(bad("You meet Rae Dev in person."), false);
  const result = answer(mixed, "Rae Chen answers the phone. Rae Dev writes back.", "12 July", other).plans[0];
  assert.equal(result.who, other);
  assert.match(result.comes, /Rae Chen answers the phone/u);
  assert.doesNotMatch(result.comes, /writes back/u);
  for (const method of ["I email Rae Dev.", "I hand Rae Dev the letter in person.", "I phone Rae Dev."]) {
    assert.equal(answer(method, "Rae Dev answers.").plans[0].who, who);
  }
});
