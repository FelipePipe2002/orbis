/*! Orbis — protected routes, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { accessConflict, accessFacts, accessGuide, storyBarriers, BARRIERS_MOST } from "./storyAccess.js";

const date = "1978-10-08", next = "1978-10-09";
const vault = { place: "vault", item: "brass key", holder: "Mara" };
const lab = { place: "clean room", item: "red badge", holder: "shift manager" };
const life = { barriers: [vault, lab] };
const visitor = { name: "Sam", diary: [] };
const page = (text, options) => ({ date, text, ...options });
const history = (...diary) => ({ ...visitor, diary });
const issue = (text, person = visitor, event = { date }, world = life, prior) => accessConflict(world, person, event, text, prior);
const badge = page("The shift manager hands you the red badge.");
const door = "You step into the clean room.";
const key = page("Mara hands you the brass key.");
const unlocked = "You unlock the vault.";

test("authors can protect a place, require an item, name a source or set a condition", () => {
  assert.deepEqual(storyBarriers([
    null, {}, { place: 8 }, { place: "   " }, { place: "North", private: true }, { place: "[secret] North" },
    { ...vault, holder: "  Mara  ", detail: "private" }, { place: "VAULT" },
    { place: "Exit", holder: "attendant" }, { place: "Bridge", condition: "The red light is off" }, { place: "Île du Sud" },
  ]), [vault, { place: "Exit", holder: "attendant" }, { place: "Bridge", condition: "The red light is off" }, { place: "Île du Sud" }]);
  assert.deepEqual(storyBarriers({}), []);
  assert.equal(storyBarriers(Array.from({ length: 65 }, (_, i) => ({ place: "Zone " + i }))).length, BARRIERS_MOST);
});

test("an old locked-door beat bars an invented credential but keeps incidental objects and the scripted opening", () => {
  const point = { id: "room", date, seen: "A locked door gives way to a spell. A guard stands on a trapdoor.", truth: "There is an iron key to the trapdoor." };
  const legacy = { story: [point] };
  const draft = { of: "s1", date, told: point.seen };
  const line = "They leave you standing guard with the key to the trapdoor while they run.";
  assert.ok(issue(line, visitor, draft, legacy));
  assert.ok(issue("You stand guard with trapdoor key while they run.", visitor, draft, legacy));
  assert.ok(issue("A friend holds the key to the trapdoor.", visitor, { point }, legacy));
  assert.ok(issue("You hold the iron key to the trapdoor.", visitor, { id: "story-room", date }, legacy));
  assert.equal(issue("The door gives way to a spell. You open your notebook beside the trapdoor.", visitor, draft, legacy), "");
  assert.equal(issue("You hold the key to your locker.", visitor, draft, legacy), "");
  assert.equal(issue(line, visitor, { date }, {}), "");
  assert.equal(accessGuide({}, visitor, date, "trapdoor"), "");
  const old = history(page(line, { kind: "story", id: "story-room" }));
  old.facts = [
    { kind: "permission", since: date, of: "stay here", is: "Sam is standing guard with the key to the trapdoor" },
    { of: "iron key to the trapdoor", is: "You hold the iron key in your palm", origin: { page: "story-room", date } },
    { of: "locker key", is: "You have the locker key", origin: { page: "story-room", date } },
  ];
  assert.deepEqual(accessFacts(legacy, old, date).facts, [old.facts[2]]);
});

test("a protected route rejects invention in outlines, finished pages and live narration", () => {
  for (const words of [
    "A stranger gives you the brass key.", "You hold the key to the vault.", "You have the vault password.",
    "The brass key is cold in your palm.", "You pull out the red badge.", "You are now inside the clean room.",
    "A colleague escorts you into the clean room.", "A worker unlocks the vault.", "The vault opens.",
    [{ who: "Clerk", says: "*hands you the red badge*" }],
  ]) assert.ok(issue(words), JSON.stringify(words));
  assert.ok(issue(unlocked, visitor, { date, told: "Mara hands you the brass key.", happens: key.text }));
  assert.ok(issue(door, visitor, { date, plan: "I go into the clean room with my badge." }));
  assert.ok(issue(door, { ...visitor, facts: [{ kind: "permission", of: "enter the clean room" }] }));
});

test("incidental objects, requests and unsuccessful attempts remain playable", () => {
  for (const words of [
    "You open a notebook beside the vault.", "The shift manager hands you a coffee in front of the clean room.",
    "You use a locker key to open a drawer outside the vault.", "The vault stays locked. You pocket your pen.",
    "You ask Mara for the brass key.", "Could you unlock the vault?", "You try to open the vault but it sticks.",
    "You cannot enter the clean room.", "You wait outside the clean room.", "Mara holds the brass key.",
    "“I gave you the brass key yesterday,” the stranger says.", "The lift opens beside the clean room.",
    "The vaulting horse is a heavy one.", "You return the library book at the clean room desk.",
  ]) assert.equal(issue(words), "", words);
});

test("a real handover is ordered, specific to the route and visible to later pages only", () => {
  assert.equal(issue(key.text + " " + unlocked), "");
  assert.equal(issue("You receive the brass key from Mara. " + unlocked), "");
  assert.ok(issue(unlocked + " " + key.text));
  assert.equal(issue(badge.text + " " + door), "");
  assert.equal(issue(door, visitor, { date }, life, [badge]), "");
  assert.ok(issue(unlocked, history(badge)));
  assert.ok(issue(door, history(key)));
  assert.ok(issue(door, history({ ...badge, date: next })));
  assert.ok(issue(door, history({ ...badge, private: true })));
  assert.ok(issue(door, history(page("[secret] " + badge.text))));
  assert.ok(issue(door, history(page("The clerk hands you the red badge as the shift manager watches."))));
  assert.ok(issue(door, history(page("The shift manager watches as the clerk hands you the red badge."))));
  assert.ok(issue(door, history(page("The shift manager hands the red badge to Jo."))));
  assert.ok(issue(door, history(page("The shift manager offers you the red badge."))));
});

test("a witnessed discovery needs an actual search or an authored source, never an invented success in the outline", () => {
  const discovery = "You find the brass key under the mat.";
  const unclaimed = { barriers: [{ place: "vault", item: "brass key" }] };
  const visit = (words, person, event) => issue(words, person, event, unclaimed);
  assert.ok(visit(discovery + " " + unlocked));
  assert.ok(issue(discovery + " " + unlocked, visitor, { date, plan: "I search beneath the mat." }));
  assert.equal(visit(discovery + " " + unlocked, visitor, { date, plan: "I search beneath the mat." }), "");
  assert.equal(visit(discovery + " " + unlocked, visitor, { point: { date, seen: "The brass key lies under the mat." } }), "");
  assert.equal(visit(unlocked, history(page(discovery, { plan: "I search the old desk." }))), "");
  assert.ok(visit(unlocked, history(page("You find no brass key.", { plan: "I search the drawer." }))));
  assert.ok(visit(unlocked, history(page(discovery, { plan: "I walk up to the vault." }))));
});

test("an unassigned credential can be handed over by a witnessed owner, not an invented one", () => {
  const unclaimed = { barriers: [{ place: "vault", item: "brass key" }] };
  const fact = { kind: "owner", by: "Mara", of: "brass key", origin: { page: "prize", date } };
  const person = { ...visitor, facts: [fact], diary: [page("Mara holds the brass key.", { id: "prize" })] };
  const words = key.text + " " + unlocked;
  assert.equal(accessFacts(unclaimed, person, date), person);
  assert.equal(issue(words, person, { date }, unclaimed), "");
  assert.ok(issue(words, { ...person, diary: [] }, { date }, unclaimed));
  assert.ok(issue(words, { ...person, facts: [] }, { date }, unclaimed));
  assert.ok(issue(words, { ...person, diary: [{ ...person.diary[0], date: next }] }, { date }, unclaimed));
});

test("walking away, giving the credential back and ending the day expire a visit, reloading or undoing replays it", () => {
  const visit = history(badge, page(door));
  assert.equal(issue(door, JSON.parse(JSON.stringify(visit))), "");
  for (const exit of [
    "You walk away.", "You return the red badge.", "The shift manager takes the red badge back.",
    "You leave the clean room.", "You hand it back.", "You slip the red badge under the door.",
  ]) {
    const after = history(...visit.diary, page(exit));
    assert.ok(issue(door, after), exit);
    assert.ok(issue("You hold the red badge.", after), exit);
    assert.equal(issue(door, history(...after.diary.slice(0, -1))), "");
  }
  assert.ok(issue(door, visit, { date: next }));
  assert.ok(issue(badge.text + " You return the red badge. " + door));
  assert.equal(issue(door, history(badge, page("You hand over the invoice."))), "");
});

test("stepping in preserves the speaker of a gesture without treating a claim or a player's wish as permission", () => {
  const action = { who: "Mara", says: "*hands you the brass key* Be quick." };
  const opened = { says: unlocked };
  assert.equal(issue([action, opened]), "");
  for (const line of [
    { who: "Mara", says: "I handed you the brass key, remember?" },
    { me: true, says: "*Mara hands you the brass key.*" }, { ...action, who: "Jo" }, { ...action, hidden: true },
  ]) assert.ok(issue([line, opened]));
  const exchanged = page("", { lines: [action, { me: true, says: "*I return the brass key.*" }] });
  assert.ok(issue(unlocked, history(exchanged)));
  assert.equal(issue(unlocked, history({ ...exchanged, lines: [action] })), "");
});

test("starting credentials and an explicit transfer to keep can outlast a visit, a return still counts", () => {
  const owner = { ...visitor, setupFacts: { inventory: ["brass key"] } };
  assert.equal(issue(unlocked, owner), "");
  assert.ok(issue(unlocked, { ...owner, diary: [page("You give Mara the brass key.")] }));
  const gift = history(page("Mara gives you the brass key to keep."));
  assert.equal(issue(unlocked, gift, { date: next }), "");
  assert.ok(issue(unlocked, history(key), { date: next }));
  assert.ok(issue(unlocked, { ...visitor, setupFacts: { knowledge: ["brass key"] } }));
});

test("a second condition is independent of the handover and cannot be supplied by a new draft", () => {
  const world = { barriers: [{ ...lab, condition: "the fan is stopped" }] };
  assert.ok(issue(door, history(badge), { date }, world));
  assert.ok(issue("The fan is stopped. " + door, history(badge), { date }, world));
  assert.ok(issue(door, history(page("The fan is stopped.")), { date }, world));
  assert.equal(issue(door, history(badge, page("The fan is stopped.")), { date }, world), "");
  assert.equal(issue(door, history(badge), { point: { date, seen: "The fan is stopped." } }, world), "");
  assert.ok(issue(door, history(badge), { point: { date, truth: "The fan is stopped." } }, world));
  assert.equal(accessGuide(world, visitor, date, "lunch outside"), "");
  assert.match(accessGuide(world, visitor, date, "clean room"), /blocked.*red badge.*shift manager.*fan is stopped/u);
  assert.match(accessGuide(world, history(badge, page("The fan is stopped.")), date, "clean room"), /available/u);
});

test("an escort, an observed condition and an author's opening can protect routes without an object", () => {
  const world = { barriers: [{ place: "vault", holder: "Mara" }, { place: "bridge", condition: "green light is on" }, { place: "hatch" }] };
  assert.equal(issue("Mara escorts you into the vault.", visitor, { date }, world), "");
  assert.ok(issue("A guest escorts you into the vault.", visitor, { date }, world));
  assert.ok(issue("You cross the bridge.", visitor, { date }, world));
  assert.equal(issue("You cross the bridge.", history(page("The green light is on.")), { date }, world), "");
  assert.ok(issue("The hatch opens.", visitor, { date }, world));
  assert.equal(issue("The hatch opens.", visitor, { point: { date, seen: "The hatch opens." } }, world), "");
});

test("an invented item, self-authored permission or temporary assignment cannot become a lasting fact", () => {
  const own = { kind: "owner", by: "Sam", of: "red badge", is: "Sam owns the red badge" };
  const loan = { ...own, by: "shift manager", to: "Sam", is: "Sam has the borrowed red badge" };
  const guard = { kind: "permission", of: "stand guard", is: "Sam is standing guard with the key to the vault" };
  const claim = { of: "brass key", is: "You hold the brass key in your palm" };
  const access = { kind: "permission", by: "shift manager", to: "Sam", of: "enter the clean room" };
  const note = { of: "clean room", is: "The clean room is locked" };
  const other = { kind: "owner", of: "locker key", by: "Sam" };
  const record = Object.freeze({ ...visitor, facts: [own, loan, guard, claim, access, note, other] });
  assert.deepEqual(accessFacts(life, record, date).facts, [note, other]);
  assert.deepEqual(accessFacts(life, { ...record, diary: [badge] }, date).facts, [loan, note, other]);
  assert.deepEqual(accessFacts(life, { ...record, diary: [badge, page("You walk away.")] }, date).facts, [note, other]);
  assert.equal(accessFacts({}, record, date), record);
});

test("a named holder can offer the pass in one sentence and the player take it in the next", () => {
  const hand = "The shift manager steps out, holding the red badge. She offers it to you.";
  assert.ok(issue(hand + " You enter the clean room."));
  assert.equal(issue(hand + " You take the small plastic card. You enter the clean room."), "");
  assert.ok(issue(hand + " The porter takes it. You take a card and enter the clean room."));
  assert.ok(issue("The visitor offers you the red badge. You take it and enter the clean room."));
});
