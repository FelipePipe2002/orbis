/*! Orbis — lesson history and assessment evidence, AGPL-3.0-or-later (see LICENSE). */
import assert from "node:assert/strict";
import test from "node:test";
import { curriculumGuide, learningRecord, lessonEvidence, lessonProblem, withLearning } from "./curriculum.js";
import { normalizePerson } from "./person.js";

const basic = {
  name: "Edge joint", aliases: ["align the board edges", "joint surface"], fromStage: 1, throughStage: 1,
  teacher: "Ila Ramos", assessment: "supervised practical", equipment: "hand plane",
  restricted: "Powered work is forbidden at home.", alternative: "draw the edge profile", permission: "Practice permit",
};
const advanced = { name: "Curved joint", aliases: ["bend the rail"], equipment: "steam press", fromStage: 2, teacher: "Sam Chen" };
const workshop = {
  stages: { day: "09-01", names: ["Apprentice", "Journeyman"], place: { from: "09-01", to: "06-30" } },
  subjects: [{ name: "Joinery", lessons: [basic, advanced, { ...basic, equipment: "power plane", teacher: "Sam Chen", assessment: "written paper", fromStage: 2, throughStage: 2 }] }],
};
const entered = "2025-09-01", date = "2025-09-04", summer = "2026-07-11";
const apprentice = normalizePerson({ name: "Ari Song", entered, skills: [{ name: "Joinery", value: 95 }] });
const page = (text, more = {}) => ({ id: "a", date, kind: "days", text, ...more });
const problem = (text, person = apprentice, on = date, extra) => lessonProblem(workshop, person, on, text, extra);
const learned = (...entries) => withLearning(apprentice, workshop, entries);

test("a demonstration, a failed attempt, improvement and independent success each need the student's own evidence", () => {
  const pages = [
    page("Ila demonstrates the edge joint while you watch."),
    page("You attempt the edge joint. The board snaps.", { id: "b", date: "2025-09-06" }),
    page("You try again, turning your wrist. The joint surface briefly holds together before coming apart.", { id: "c", date: "2025-09-09" }),
    page("You perform the edge joint correctly three times in a row under observation.", { id: "d", date: "2025-09-11" }),
  ];
  const person = learned(...pages);
  assert.deepEqual(person.learning.map(one => [one.state, one.result]), [
    ["seen", undefined], ["attempted", "failed"], ["attempted", "partial"], ["mastered", "passed"],
  ]);
  const reloaded = normalizePerson(JSON.parse(JSON.stringify(person)));
  assert.deepEqual(reloaded.learning, person.learning);
  assert.deepEqual(withLearning(reloaded, workshop, pages).learning, person.learning);
  const earlier = curriculumGuide(workshop, reloaded, "2025-09-10", "Revision for the practical exam");
  assert.match(earlier, /partial.*turning your wrist/u);
  assert.doesNotMatch(earlier, /three times|2025-09-11/u);
  assert.match(curriculumGuide(workshop, reloaded, "2025-09-12", "Practice"), /mastered.*passed/u);
  const first = curriculumGuide(workshop, reloaded, "2025-09-12", "Revise the first edge lesson.");
  assert.match(first, /Thursday 2025-09-04.*Ila demonstrates/u);
  assert.equal(lessonEvidence(workshop, reloaded, "2025-09-12", "Our first lesson", "Ila Ramos")[0].date, date);
  assert.equal(lessonEvidence(workshop, reloaded, "2025-09-10", "The edge exercise")[0].date, "2025-09-09");
  const changed = withLearning(reloaded, workshop, [{ ...pages[3], text: "The workshop is closed." }]);
  assert.deepEqual(changed.learning, person.learning.slice(0, -1));
});

test("a plan, a wish, a private line and someone else's skill cannot become an earned lesson", () => {
  const entries = [
    page("You wait.", { title: "Edge joint", plan: "Perform the edge joint perfectly." }),
    page("You decide to master the edge joint tomorrow."),
    page("Sam passes the edge joint assessment while you wait outside."),
    page("“You master the edge joint,” Sam says."),
    page("You master the edge joint.", { kind: "news" }),
    page("You master the edge joint.", { id: "after-1-test" }),
    page("You master the edge joint.", { private: true }),
    page("", { lines: [{ me: true, says: "I master the edge joint." }, { says: "You master the edge joint.", hidden: true }] }),
    page("You master a new pattern unknown to the teacher."),
  ];
  for (const entry of entries) assert.equal(learned(entry).learning, undefined, entry.text);
  const played = learned(page("", { kind: "story", lines: [
    { me: true, says: "I claim the certificate." }, { who: "Sam", says: "You master the edge joint!" },
    { says: "You attempt the edge joint. It almost holds." },
  ] }));
  assert.equal(played.learning[0].result, "partial");
});

test("a beginner may watch and experiment early without being issued advanced equipment or claiming prior training", () => {
  assert.equal(problem("You watch as Sam demonstrates the curved joint."), "");
  const early = "You try to bend the rail. Nothing happens.";
  assert.equal(problem(early), "");
  const failure = learned(page(early));
  assert.equal(failure.learning[0].result, "failed");
  assert.ok(problem("You bend the rail correctly.", failure));
  assert.ok(problem("You attempt to bend the rail using the movement you heard in class, but it fails."));
  assert.ok(problem("You reach out and touch the handle of a steam press."));
  assert.equal(problem("The steam press stays locked away."), "");
  const trained = { ...apprentice, learning: [{ name: advanced.name, subject: "Joinery", state: "mastered" }] };
  assert.equal(problem("You bend the rail correctly.", trained), "");
  assert.ok(problem("You take the steam press from the equipment store.", trained));
  assert.ok(problem("You take the power plane from the equipment store."));
  assert.equal(problem("You take the steam press from the equipment store.", apprentice, "2026-09-04"), "");
  const first = curriculumGuide(workshop, apprentice, date);
  assert.match(first, /Ila Ramos.*hand plane.*supervised practical/u);
  assert.doesNotMatch(first, /Sam Chen/u);
  assert.match(curriculumGuide(workshop, apprentice, "2026-09-04"), /Sam Chen.*power plane.*written paper/u);
});

test("prior knowledge requires affirmative evidence of proficiency, with no future lessons leaking into the past", () => {
  const known = (description, untrained = []) => ({ ...apprentice, setupFacts: { knowledge: [description], untrained } });
  const task = "You bend the rail correctly.";
  assert.ok(problem(task, known("Curved joint")));
  assert.ok(problem(task, known("I never mastered the curved joint.")));
  assert.ok(problem(task, known("I mastered the curved joint.", ["Joinery"])));
  assert.equal(problem(task, known("I mastered the curved joint.")), "");
  assert.ok(problem(task, { ...apprentice, learning: [{ subject: "Joinery", name: "Curved joint", state: "mastered", date: "2026-11-10" }] }));
  assert.ok(problem("Ari Song uses the steam press."));
  assert.equal(problem("Another pupil uses the steam press."), "");
  const one = learned(page("Ari Song performs the edge joint correctly without help."));
  assert.equal(one.learning[0].state, "mastered");
  const other = learned(page("You try the edge joint without help. Liam performs it correctly three times."));
  assert.equal(other.learning[0].state, "attempted");
  assert.equal(other.learning[0].result, undefined);
  const doubled = { ...apprentice, people: [{ name: "Ari Li" }] };
  assert.equal(withLearning(doubled, workshop, [page("Ari masters the edge joint.")]).learning, undefined);
});

test("holiday and homework rules distinguish the student, a permit and a graduate", () => {
  const advice = "Practise the edge joint at home.";
  assert.match(problem(advice, apprentice, date, { advice: true }), /draw the edge profile/u);
  assert.ok(problem("You practise the edge joint.", apprentice, summer));
  assert.ok(problem("This is for the summer. Practise the edge joint twice.", apprentice, date, { advice: true }));
  assert.equal(problem("At home, draw the edge profile on paper.", apprentice, summer), "");
  assert.equal(problem("Do not practise the edge joint at home.", apprentice, summer), "");
  assert.equal(problem("Practise the edge joint under supervision before you leave."), "");
  const permit = value => ({ ...apprentice, sheet: [{ key: "Practice permit", value }] });
  assert.equal(problem(advice, permit("Granted"), summer, { advice: true }), "");
  assert.ok(problem(advice, permit("No"), summer, { advice: true }));
  assert.equal(problem(advice, { ...apprentice, tags: ["Practice permit"] }, summer), "");
  assert.equal(problem(advice, apprentice, "2027-10-01"), "");
  assert.match(curriculumGuide(workshop, apprentice, summer), /draw the edge profile/u);
  assert.match(curriculumGuide(workshop, permit("Yes"), summer), /permission granted/u);
  assert.doesNotMatch(curriculumGuide(workshop, apprentice, "2027-10-01"), /draw the edge profile/u);
});

test("a proctored assessment rejects automatic answers and credits only an actual independent redo", () => {
  const aid = "At the proctored exam you perform the edge joint correctly. The pen twitches, writes a perfect answer on the sheet and stops.";
  assert.match(problem(aid), /student's own work/u);
  assert.equal(learned(page(aid)).learning, undefined);
  assert.equal(learned(page(aid + " You ask to answer the exam again.")).learning, undefined);
  const redo = aid + " You repeat the edge joint correctly without help under supervision.";
  assert.equal(problem(redo), "");
  const record = learned(page(redo)).learning[0];
  assert.equal(record.state, "mastered");
  assert.doesNotMatch(record.detail, /pen/u);
  assert.ok(problem("The instructor gives you the right answer.", apprentice, date, { focus: "Practical examination with anti-cheating tools" }));
  assert.equal(problem("You write the correct answer. The pen does not write answers for you.", apprentice, date, { exam: true }), "");
  assert.equal(learned(page("In the practical exam you attempt the edge joint. The machine does it for you.")).learning, undefined);
});

test("a continuous training course can start at stage one and no preset needs to supply lessons", () => {
  const life = { subjects: workshop.subjects };
  const starter = { name: "Lin" };
  assert.match(curriculumGuide(life, starter, date), /Edge joint — available to learn/u);
  assert.equal(withLearning(starter, {}, [page("You complete the edge joint.")]), starter);
  assert.equal(curriculumGuide(null, starter, date), "");
  assert.equal(lessonProblem(null, starter, date, "You use the steam press."), "");
  assert.deepEqual(learningRecord([null, { state: "mastered" }, { state: "mastered", name: "Painting", subject: "Art", private: true }]), []);
});

test("an explicit individual exam protects the answer even with no lessons entered", () => {
  const check = (text, focus = "") => lessonProblem({}, apprentice, date, text, { focus });
  const tool = "The pen jerks, then writes the correct answer for you.";
  assert.ok(check(tool, "A quill enchanted against cheating."));
  assert.ok(check(tool, "The instructor hands you an individual assessment."));
  assert.ok(check("You get full marks without answering any questions.", "A proctored examination."));
  assert.ok(check("A perfect answer appears on the sheet automatically.", "An invigilated final."));
  assert.equal(check("You write the correct solution under observation.", "The proctor is present."), "");
  assert.equal(check("The teacher writes the answer on a board for a demonstration.", "A sample proctored assessment."), "");
  assert.equal(check("The instructor shows the answer.", "We discuss last week's proctored assessment."), "");
  assert.equal(check("I can show you the answer after the exam.", "Tell me about tomorrow's proctored test."), "");
  assert.equal(check("The clerk gives you the answer."), "");
});

test("a practical begun under observation counts only after the student operates the equipment", () => {
  const first = "Your instructor watches you set up the hand plane for the edge joint.";
  assert.equal(learned(page(first)).learning, undefined);
  const done = learned(page(first + " You push the plane. You turn the screw. The mark fades in three seconds."));
  assert.equal(done.learning[0].state, "attempted");
  assert.equal(done.learning[0].result, "partial");
});

test("a correction can separate a student's work from its first identifiable result", () => {
  const action = "You push the plane. The instructor corrects your grip. The wood bends a little. ";
  const pageEnd = "The edge joint slides away.";
  const result = learned(page(action + pageEnd));
  assert.equal(result.learning[0].result, "partial");
  assert.match(result.learning[0].detail, /corrects your grip/u);
  assert.equal(learned(page(action + "Sam performs the next cut. " + pageEnd)).learning, undefined);
});
