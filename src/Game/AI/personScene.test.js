/*! Open Historia — tests © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { readPlay, SCENE_MOST, buildEndRequest, buildPlayRequest, buildSceneRequest, isSaid, readEnd, readScene, sceneOutcome, sceneSoFar, spokenByPlayer } from "./personScene.js";
import { normalizePerson, withSceneBeat } from "../../runtime/person.js";
import { buildNextRequest, readNext } from "./personNext.js";

const carlos = normalizePerson({ name: "Carlos Rivera", ready: true, work: "Engineer", money: { unit: "$", inHand: 100, usual: 800 }, people: [{ name: "Ana Lopez", is: "a recruiter", wants: "proof", feels: 30 }] });
const page = (lines = []) => ({ id: "p", date: "2026-07-24", kind: "plan", title: "Rejection", text: "She sent him away.", who: "Ana Lopez", ...(lines.length ? { lines } : {}) });
const mine = { who: "Carlos Rivera", says: "Look.", me: true };

test("a new problem can reach a player with no current concern only through new visible narration", () => {
  const entry = page();
  const player = normalizePerson({ ...carlos, diary: [entry] });
  const quote = "The river has cut off your route home.";
  const read = (concern, who = "-") => readScene({ scene: [{ who, says: quote }], concern }, player, "What now?", entry);
  assert.match(buildSceneRequest(player, entry, "What now?").tool.schema.properties.concern.description, /visible narration/);
  assert.equal(read("Your home is destroyed.").concern, undefined);
  assert.equal(read(quote, "Ana Lopez").concern, undefined);
  const beat = read(quote);
  assert.equal(beat.concern, quote);
  const after = withSceneBeat(player, { entryId: entry.id, said: "What now?", beat }, { date: entry.date });
  assert.equal(after.trouble, quote);
  assert.equal(after.troubleSource.page, entry.id);
});

test("after an event, stepping into a witness's page does not reveal the secret explanation", () => {
  const point = { id: "case", truth: "The missing courier hid the seal under the bridge." };
  const entry = { ...page(), id: "story-case", kind: "story", text: "The museum is closed and the courier is missing." };
  const prompt = record => JSON.stringify(buildSceneRequest(carlos, entry, "What did you see?", {
    behind: sceneOutcome(point, { points: { case: record } }),
  }));
  assert.match(prompt(undefined), /under the bridge/);
  assert.match(prompt({ how: "The seal is in the boat." }), /in the boat/);
  for (const standing of ["done", "off"]) {
    for (const how of ["", "The seal is in the boat."]) {
      const request = prompt({ standing, how });
      assert.match(request, /museum is closed/);
      assert.doesNotMatch(request, /under the bridge|in the boat/);
    }
  }
});

test("a dangerous sequence does not repeatedly injure the player or give them a companion's injuries", () => {
  const entry = { ...page(), round: 3, kind: "story" };
  let player = normalizePerson({ ...carlos, diary: [entry], health: 80, trouble: "The search is still on." });
  for (const injury of [
    "Your hand slips as you fall. You do not hit the ground yet.",
    "You hit the ground hard, your knees buckling under the impact.",
    "The passage opens. You squeeze through the gap.",
    "Sharp wings dart through the air around you.",
    "The shutter crashes down just behind you.",
    "You see Ana fall and break her wrist.",
    "Ana is badly injured. You kneel beside her, putting your hand on her shoulder.",
  ]) {
    const beat = readScene({ scene: [{ who: "-", says: injury }], hurt: "badly hurt", injury,
      changed: "Ana is hurt." }, player, "*I move forward.*", player.diary[0]);
    assert.ok(beat);
    assert.equal(beat.hurt, undefined);
    player = withSceneBeat(player, { entryId: entry.id, said: "*I move forward.*", beat }, { date: entry.date });
    assert.equal(player.health, 80);
    assert.equal(player.trouble, "The search is still on.");
  }
  assert.ok(player.diary[0].lines.some(line => line.says.includes("Ana is badly injured")));
});

test("only new, visible evidence of physical injury can justify lost health", () => {
  const injury = "The blade cuts your hand";
  const hurt = "a scratch or a bruise";
  const read = (says, evidence = injury, who = "-", entry = page()) => readScene({
    injury: evidence, hurt, changed: injury, scene: [{ who, says }, { who: "Ana Lopez", says: "The race is over." }],
  }, carlos, "Watch out!", entry);
  for (const [says, quote, who] of [
    ["The blade misses your arm."], [injury, ""], [injury, injury, "Ana Lopez"],
    ["The blade cuts your hand only if you let it."], ["You imagine the blade cuts your hand."],
    ["The blade cuts your hand?"], ["Ana warns, “The blade cuts your hand.”"],
    ["You could have broken your neck.", "broken your neck"],
    ["Your old bruise is still visible.", "Your old bruise is still visible."],
    ["You break your walking stick.", "You break your walking stick."],
    ["You are cut off by the flood.", "You are cut"],
    ["You are shot at from the ridge.", "You are shot"],
    ["Your head snaps back in surprise.", "Your head snaps"],
    ["You tend the wounds you see on the pilot.", "wounds you see"],
    ["You are standing by Ana's broken leg.", "You are standing by Ana's broken leg."],
    ["You cut your friend on the arm.", "You cut your friend on the arm."],
    ["You nearly break your arm.", "break your arm"],
    ["The blade bends. [Private] The blade cuts your hand."],
  ]) assert.equal(read(says, quote, who).hurt, undefined, says);
  const repeat = read(injury + " as the last soldiers flee.", injury, "-", page([{ who: "", says: injury + "." }, mine]));
  assert.equal(repeat.hurt, undefined);
  for (const says of [injury, "You break your wrist.", "A shard slices into your left palm.", "Your ankle snaps.",
    "You suffer a concussion.", "Carlos Rivera's collarbone breaks.", "Carlos's wrist snaps.", "You cut yourself on the broken glass."]) {
    assert.equal(read(says, says).hurt, hurt, says);
  }
  const deed = readScene({ scene: [{ who: "Ana Lopez", does: "cuts your hand", says: "Look at that." }],
    hurt, injury: "cuts your hand" }, carlos, "Show me.", page());
  assert.equal(deed.hurt, hurt);
});

test("a real injury costs health once and the concern records the actual wound", () => {
  const entry = { ...page(), round: 1 };
  const player = normalizePerson({ ...carlos, diary: [entry], health: 80 });
  const injury = "The collision breaks your wrist.";
  const hurt = "hurt: it needs somebody to look after it";
  const beat = readScene({ scene: [{ who: "-", says: injury }], changed: "Ana leaves the track.", injury, hurt },
    player, "*I take the corner.*", entry);
  const after = withSceneBeat(player, { entryId: entry.id, said: "*I take the corner.*", beat }, { date: entry.date });
  assert.equal(after.health, 52);
  assert.match(after.trouble, /breaks your wrist/);
  assert.doesNotMatch(after.trouble, /Ana leaves/);
  const again = readScene({ scene: [{ who: "-", says: "You reach for the sling." }], injury, hurt }, after, "Help!", after.diary[0]);
  assert.equal(withSceneBeat(after, { entryId: entry.id, said: "Help!", beat: again }, { date: entry.date }).health, 52);
});

test("a translated injury still requires a fresh quote attributed to the player", () => {
  const language = "Spanish";
  const injury = "Te rompes la muñeca.";
  const hurt = "badly hurt";
  const request = buildSceneRequest(carlos, page(), "¡Cuidado!", { language, played: injury });
  const fields = request.tool.schema.properties;
  assert.ok(Object.keys(fields).indexOf("injury") < Object.keys(fields).indexOf("hurt"));
  assert.ok(fields.injured.enum.includes(carlos.name));
  const read = (injured, says = injury) => readScene({ scene: [{ who: "-", says }], injury, hurt, injured },
    carlos, "¡Cuidado!", page(), { language });
  assert.equal(read(carlos.name).hurt, hurt);
  assert.equal(read("somebody else").hurt, undefined);
  assert.equal(read(carlos.name, "Ana se rompe la muñeca.").hurt, undefined);
});

test("an intervention changes the player's part without replacing a fixed outcome", () => {
  const entry = { ...page(), kind: "story", hangs: { went: "part", comes: "A new record." } };
  const request = fixed => buildSceneRequest(carlos, entry, "Look!", { story: { fixed, near: [], along: [] }, behind: "The swimmer sets a record." });
  assert.match(request(true).systemPrompt, /must remain possible/);
  assert.doesNotMatch(request(true).userMessage, /swimmer sets a record/);
  assert.doesNotMatch(request(false).systemPrompt, /must remain possible/);
});

test("a private thought does not introduce a secret name to the room or the next scene", () => {
  const player = { ...carlos, trueName: "Carlos Valero" };
  const old = { ...page(), title: "Valero's medal", text: "The audience heard someone say Valero." };
  const said = "Thank you. *remembers the Valero name* {Keep Valero private.}";
  assert.equal(spokenByPlayer(said), "Thank you.");
  const request = buildSceneRequest(player, old, said);
  assert.match(request.systemPrompt, /Carlos Valero/);
  assert.doesNotMatch(request.userMessage.split("Thank you.")[0], /Valero/);
  assert.match(request.userMessage, /Keep Valero private/);
  assert.doesNotMatch(buildEndRequest(player, old).userMessage, /Valero/);
  const play = readPlay("The device announces Valero.\nAna Lopez: *holds Valero's prize* Carlos Valero, come forward.\nThe audience shouts Valero.", player, old, { said });
  assert.doesNotMatch(JSON.stringify(play), /Valero/);
  const beat = readScene({
    comes: "The presenter calls Carlos Valero from the stage.", stand: "Valero leads by a point",
    scene: [{ who: "Ana Lopez", says: "Come on, Valero." }, { who: "-", says: "Valero is on the board." }],
    changed: "Carlos Valero won.", learnt: "Ana heard that he is Valero.", ask: "Valero, another try?", wants: "Ask Valero.",
    could: ["I ask about Valero's award."],
  }, player, said, old);
  assert.match(beat.lines.map((one) => one.says).join(" "), /Come on, Rivera/);
  assert.equal(beat.learnt, undefined);
  assert.doesNotMatch(JSON.stringify(beat), /Valero/);
  assert.equal(old.title, "Valero's medal");
});

test("asking to see the next page keeps a public scene private about names, including the heading and narrator", () => {
  const player = { ...carlos, trueName: "Carlos Valero", nameTo: [{ who: "Ana Lopez" }] };
  const old = { ...page(), title: "Valero’s medal", text: "The list reads Carlos Valero." };
  const request = buildNextRequest(player, old, {
    wish: "Hear what they announce next.", after: ["A letter for Valero"],
    lore: [{ text: "Born aboard a ship.", known: "none" }, { text: "Won a medal.", known: "all" }],
  });
  assert.match(request.systemPrompt, /Won a medal/);
  assert.doesNotMatch(JSON.stringify(request), /Valero|aboard a ship/);
  const next = readNext({
    title: "A medal for Valero", opens: "Valero is on the list.", closes: "The Valeros cheer.",
    talk: [{ who: "Ana Lopez", says: "Well done, Valero." }, { who: "A friend", says: "Carlos Valero, we knew it!" }],
    ask: "Valero, will you join us?", could: ["I read the name Valero again."],
  }, player, old);
  assert.equal(next.title, "A medal for Rivera");
  assert.equal(next.lines.length, 4);
  assert.doesNotMatch(JSON.stringify(next), /Valero/);
  assert.equal(old.text, "The list reads Carlos Valero.");
});

test("a confidant can use the name privately, a silent bystander changes that, and the player can speak it", () => {
  const known = { ...carlos, trueName: "Carlos Valero", nameTo: [{ who: "Ana Lopez" }] };
  const unknown = { ...known, nameTo: [] };
  const said = "Hello.";
  const hear = (player, words, near = []) => {
    const play = readPlay("Ana Lopez: Good morning, Valero.", player, page(), { said: words, near });
    return readScene(play, player, words, page(), { near }).lines[0].says;
  };
  assert.equal(hear(known, said), "Good morning, Valero.");
  assert.equal(hear(known, said, ["a bystander"]), "Good morning, Rivera.");
  assert.equal(hear(unknown, said), "Good morning, Rivera.");
  assert.equal(hear(unknown, "My name is Carlos Valero."), "Good morning, Valero.");
  const twoAnas = { ...known, people: [...known.people, { name: "Ana Rose", is: "a neighbour" }] };
  assert.doesNotMatch(JSON.stringify(readPlay("Ana: Welcome, Valero.", twoAnas, page(), { said })), /Valero/);
  const room = readPlay("Ana Lopez: Good morning, Valero.\nA newcomer: Good morning.", known, page(), { said });
  assert.doesNotMatch(JSON.stringify(room), /Valero/);
  assert.equal(readEnd({ stands: "it ends well for them", told: "Valero takes the medal home." }, known).told, "Rivera takes the medal home.");
});

test("what is done in a scene is told as done, and the first word settles nothing", () => {
  const first = buildSceneRequest(carlos, page(), "Wait. *opens the laptop*", {});
  assert.match(first.userMessage, /She sent him away\.[\s\S]*Carlos Rivera: Wait\.\n\[Carlos Rivera does this, and it has really happened before their eyes: opens the laptop\]/);
  assert.deepEqual([first.tool.schema.properties.stands.enum.length, "new_work" in first.tool.schema.properties], [1, false]);
  assert.equal(buildSceneRequest(carlos, page([mine]), "Well?", {}).tool.schema.properties.stands.enum.length, 3);
  assert.equal(buildSceneRequest(carlos, page([mine]), "Well?", { luck: "against" }).tool.schema.properties.stands.enum.length, 4, "badly only where luck is against them");
  assert.equal(buildSceneRequest(carlos, page(Array(SCENE_MOST - 1).fill(mine)), "Well?", {}).tool.schema.properties.stands.enum.includes("it goes on"), false, "and it comes to an end");
});

test("those speak who are there or are called in, and nobody says the same again", () => {
  const seen = page([{ who: "", says: "Rain." }, { who: "the porter", says: "Closed today." }, mine]);
  const who = (said) => buildSceneRequest(carlos, seen, said, {}).tool.schema.properties.scene.items.properties.who.enum;
  assert.deepEqual(who("Wait."), ["Ana Lopez", "the porter", "somebody who comes in now", "-"]);
  const beat = readScene({ scene: [{ who: "the porter", does: "shrugs", says: "Closed today." }, { who: "somebody who comes in now", does: "", says: "Let him in." }], stands: "it goes on" }, carlos, "Wait.", seen);
  assert.deepEqual(beat.lines, [{ who: "A newcomer", says: "Let him in." }]);
  assert.equal(readScene({ scene: [{ who: "Ana Lopez", does: "nods", says: "Wait." }], stands: "it goes on" }, carlos, "*stops her* Wait.", seen), null, "the player's own words are no answer");
});

test("nobody speaks for the player, and work is given only where a scene ends so", () => {
  const answer = { scene: [{ who: "Carlos Rivera", says: "I accept everything." }, { who: "Ana Lopez", does: "*closes the laptop.*", says: "\"You start on Monday.\"" }, { who: "-", says: "She holds out her hand." }], stands: "it ends well for them", changed: "He has work.", who: "Ana Lopez", feels: "closer", new_work: "Engineer at TandilTech", pay: "the same", ask: "" };
  const beat = readScene(answer, carlos, "Well?");
  assert.deepEqual(beat.lines, [{ who: "Ana Lopez", says: "*closes the laptop* You start on Monday." }, { who: "", says: "She holds out her hand." }]);
  assert.deepEqual([beat.ends, beat.work], ["well", "Engineer at TandilTech"]);
  assert.equal(readScene({ ...answer, stands: "it ends badly for them" }, carlos, "x").work, undefined);
  assert.equal(readScene({ scene: [] }, carlos, "x"), null);
});

test("whoever stands on a told page can answer, named or not, and somebody who is spoken to does", () => {
  const told = { id: "t", date: "2026-07-24", kind: "plan", title: "On the train", text: "Carlos sits down opposite a boy with a long nose, who holds his book tight." };
  const { there, reply, scene } = buildSceneRequest(carlos, told, "Do you play football?", {}).tool.schema.properties;
  assert.ok(reply);
  assert.equal(buildSceneRequest(carlos, told, "*nods*", {}).tool.schema.properties.reply, undefined, "nothing was said");
  assert.deepEqual(readScene({ there: ["the boy with a long nose"], spoken_to: "the boy with a long nose", reply: { does: "", says: "Quidditch, you mean?" }, scene: [], stands: "it goes on" }, carlos, "Do you play football?", told, { voice: true }).lines.length, 1);
  assert.ok(there);
  assert.equal(scene.items.properties.who.enum, undefined);
  const answer = { there: ["the boy with a long nose"], scene: [{ who: "-", says: "Carlos sits down opposite a boy with a long nose, who holds his book tight. The train slows down at last." }, { who: "the boy with a long nose", says: "Quidditch, you mean?" }], stands: "it goes on" };
  assert.deepEqual(readScene(answer, carlos, "Do you play football?", told, { voice: true }).lines, [{ who: "", says: "The train slows down at last." }, { who: "the boy with a long nose", says: "Quidditch, you mean?" }]);
  assert.equal(readScene({ ...answer, scene: answer.scene.slice(0, 1) }, carlos, "Do you play football?", told, { voice: true }), null, "nobody says a word");
  assert.ok(readScene({ ...answer, scene: answer.scene.slice(0, 1) }, carlos, "Do you play football?", told));
  assert.deepEqual([isSaid("*nods*"), isSaid("Yes. *nods*"), isSaid("{he wins}")], [false, true, false]);
  assert.equal(readScene({ scene: [{ who: "Ana Lopez", says: "Here I am." }], stands: "it goes on" }, carlos, "Ana?", told, { absent: ["Ana Lopez"] }), null);
});

test("a settled story is retold through its final consequence without deciding again", () => {
  const comes = "The boat returned to the quay. ".repeat(17) + "The captain invited Ina aboard.";
  assert.ok(comes.length > 500);
  const entry = { ...page(), hangs: { comes } };
  const retelling = buildEndRequest(carlos, entry, { hidden: true, played: false });
  assert.match(retelling.userMessage, /The captain invited Ina aboard/);
  assert.match(retelling.systemPrompt, /already decided/);
  assert.match(retelling.systemPrompt, /no new actions or words/);
  assert.doesNotMatch(retelling.systemPrompt, /You decide how/);
  assert.match(buildEndRequest(carlos, entry).systemPrompt, /You decide how/);
});

test("the ending retells the exchange without copying a reversed accusation from the running summary", () => {
  const comes = "Ana called Carlos a rotten cheat. A steward escorted Ana outside.";
  const entry = { ...page([mine, { who: "Ana Lopez", says: "You're a rotten cheat, Carlos." }]),
    now: "Carlos called Ana a rotten cheat.", hangs: { comes } };
  const request = buildEndRequest(carlos, entry, { hidden: true, played: false });
  assert.ok(request.userMessage.includes(comes));
  assert.ok(request.userMessage.includes(entry.lines[1].says));
  assert.ok(!request.userMessage.includes(entry.now));
  assert.match(request.tool.schema.properties.page.description, /No recap or invented dialogue/);
  const answer = { stands: "it ends badly for them", told: comes,
    page: "Carlos Rivera steps forward, calling Ana a rotten cheat in front of the crowd. A steward escorts her outside." };
  const retell = page => readEnd({ ...answer, page }, carlos, { entry, hidden: true });
  assert.equal(retell(answer.page), null, "the caller will use the original settled text");
  assert.equal(retell("'You are a rotten cheat,' you say to Ana, while the steward escorts her outside."), null);
  assert.equal(retell("You tell the steward that Vega is responsible. Ana leaves with the steward."), null);
  const right = "“You're a rotten cheat, Carlos,” Ana says, just as the steward takes her outside.";
  assert.equal(retell(right).page, right);
  assert.ok(readEnd(answer, carlos), "an ordinary unplayed ending has no settled result to fall back on");
});

test("a retelling cannot reverse a visible recovery or a private destruction", () => {
  const entry = { ...page(), hangs: { comes: "The stolen case was recovered. The guards met outside the store." } };
  const report = "The guards went outside to meet the inspector.";
  const retell = (page, outcome, life) => readEnd({ stands: "it ends well for them", told: report, page: report + " " + page },
    carlos, { entry, hidden: true, outcome, life });
  assert.equal(retell("The stolen case is still missing."), null);
  assert.equal(retell("The necklace remains hidden.", "The necklace is destroyed."), null);
  assert.ok(retell("The ring remains hidden.", "The necklace is destroyed."));
  const life = { cast: { fox: { name: "Ember", animal: true } } };
  assert.equal(retell("Ember says, “We made it.”", "", life), null);
  assert.ok(retell("Ember runs to meet the inspector.", "", life));
});

test("a demand is not a decision, and the recap can fall back to the last visible action", () => {
  const escort = "The foreman escorts the angry visitor out of the workshop.";
  const read = (changed, says = escort) => readScene({ scene: [
    { who: "Ana Lopez", says: "I want him dismissed!" }, { who: "-", says },
  ], changed }, carlos, "What happened?", page());
  assert.equal(read("Ana is angry and dismissed.").changed, escort);
  assert.equal(read("Ana demanded that Carlos be dismissed.").changed, "Ana demanded that Carlos be dismissed.");
  assert.equal(read("Ana stays. Carlos is dismissed.").changed, "Ana stays.");
  assert.equal(read("Carlos was dismissed.", "The foreman dismissed Carlos on the spot.").changed, "Carlos was dismissed.");
  assert.equal(read("Nobody was dismissed.").changed, "Nobody was dismissed.");
});

test("an animal's scene label cannot speak in that scene but stays usable for a different visitor", () => {
  const life = { cast: { owl: { name: "The messenger", animal: true, requiredIn: ["mail"] } } };
  const visitor = { ...page(), who: "The messenger", text: "The messenger waits at the door." };
  const courier = { ...visitor, id: "scene-mail-2026-07-24" };
  const words = "The messenger: I carry an urgent letter.";
  assert.equal(readPlay(words, carlos, courier, { life }), null);
  assert.ok(readPlay(words, carlos, visitor, { life }));
  const ending = { stands: "it ends well for them", told: "The messenger says, “We are expected.”" };
  assert.equal(readEnd(ending, carlos, { entry: courier, life }), null);
  assert.ok(readEnd(ending, carlos, { entry: page(), life }));
});

test("what hangs in the balance says how it stands, moves with the player, and is decided soon", () => {
  const match = { ...page(), title: "The match", hangs: { went: "refused", comes: "They lose by a goal." }, lines: [{ who: "", says: "One to two, and a minute left." }, { who: "Ana Lopez", says: "Shoot!" }] };
  const { tool, systemPrompt } = buildSceneRequest(carlos, match, "*shoots*", {});
  assert.ok(tool.schema.properties.stand);
  assert.ok(!systemPrompt.includes("They lose by a goal"), "it does not know how it would have ended");
  assert.match(systemPrompt, /comes off in part/);
  assert.match(buildSceneRequest(carlos, match, "*shoots*", { luck: "with" }).systemPrompt, /comes off, and wins them ground/);
  assert.equal(buildSceneRequest(carlos, { ...match, lines: [...match.lines, mine, mine, mine] }, "*shoots*", {}).tool.schema.properties.stands.enum.includes("it goes on"), false);
  const beat = readScene({ scene: [{ who: "Ana Lopez", says: "It is in!" }], stand: "Two to two, half a minute left", stands: "it goes on" }, carlos, "*shoots*", match);
  assert.equal(beat.lines.at(-1).says, "Two to two, half a minute left.");
  assert.match(buildEndRequest(carlos, match, {}).userMessage, /would have ended so: They lose/);
  assert.deepEqual(readEnd({ stands: "it ends well for them", told: "They won by one goal, which was his." }), { went: "done", told: "They won by one goal, which was his." });
  assert.equal(readEnd({ stands: "x" }), null);
});

test("the draft and the referee ask about the situation, reserving the score for a match", () => {
  const lesson = { ...page(), hangs: { went: "part" } };
  const ask = entry => {
    const request = buildSceneRequest(carlos, entry, "Stop!", { story: { along: [] } });
    return [buildPlayRequest(carlos, entry, request).userMessage, request.tool.schema.properties.stand.description];
  };
  for (const prompt of ask(lesson)) {
    assert.match(prompt, /visible change/);
    assert.doesNotMatch(prompt, /the score|the lead|time left/);
  }
  for (const prompt of ask({ ...lesson, match: { id: "cup" } })) assert.match(prompt, /the score/);
  assert.match(buildSceneRequest(carlos, lesson, "Stop!", { played: "The ladder falls." }).systemPrompt, /Never announce a pause/);
});

test("a pause announcement reaches neither the second request nor the scene or its memory", () => {
  const lesson = { ...page(), hangs: { went: "part" } };
  const draft = readPlay("The game is paused. A glass ball rolls free.\nAna Lopez: Catch it!\nThe game is paused, the ball still rolls downhill.", carlos, lesson);
  assert.equal(draft.comes, "A glass ball rolls free.");
  assert.equal(draft.stand, "The ball still rolls downhill.");
  const beat = readScene({
    ...draft, comes: "The game is paused. A glass ball rolls free.",
    scene: [...draft.scene, { who: "-", says: "The game is paused, awaiting your next move." }],
    stand: "The game is paused. Ana holds the ball above her head.",
    changed: "Ana paused the lesson. The game is paused. She caught the ball.",
  }, carlos, "Stop!", lesson);
  assert.deepEqual(beat.lines.map(line => line.says), ["A glass ball rolls free.", "Catch it!", "Ana holds the ball above her head."]);
  assert.equal(beat.changed, "Ana paused the lesson. She caught the ball.");
  assert.equal(readPlay("[Game paused]", carlos, lesson), null);
  assert.equal(readScene({ scene: [{ who: "-", says: "The scene is paused." }] }, carlos, "Stop!", lesson), null);
});

test("a character can discuss a paused game, and an actual match can stop", () => {
  const draft = readPlay("Ana Lopez: The game is paused. You can put the controller down.\nThe game is paused for an injury.", carlos, page());
  const beat = readScene(draft, carlos, "What happened?", page());
  assert.deepEqual(beat.lines.map(line => line.says), ["The game is paused. You can put the controller down.", "The game is paused for an injury."]);
  const cup = { ...page(), hangs: { went: "part" }, match: { id: "cup" } };
  const match = readPlay("Ana Lopez: Time out!\nThe game is paused. The score is two to one.", carlos, cup);
  assert.equal(readScene(match, carlos, "What happened?", cup).lines.at(-1).says, "The game is paused. The score is two to one.");
});

test("a great moment goes where the player goes, and whoever is far away does not speak in it", () => {
  const request = buildSceneRequest(carlos, page([{ who: "the porter", says: "Closed." }]), "I run. Ana!", { story: { along: [] }, absent: ["Ana Lopez"] });
  const { comes, scene } = request.tool.schema.properties;
  assert.match(comes.description, /is where they were running to/);
  assert.ok(!scene.items.properties.who.enum.includes("Ana Lopez"));
  const later = buildSceneRequest(carlos, page([mine]), "I run.", { story: { along: ["Ana Lopez"] } });
  assert.match(later.userMessage, /\[Ana Lopez is in it with Carlos Rivera/);
  assert.equal(later.tool.schema.properties.stands.enum.length, 1, "it is not over with the second word");
  const played = (count) => buildSceneRequest(carlos, page(Array(count).fill(mine)), "I run.", { story: { along: [] } });
  assert.match(played(1).systemPrompt, /it is far from over/);
  assert.deepEqual([played(3), played(4), played(8)].map((request) => request.tool.schema.properties.stands.enum.length), [1, 3, 2]);
  assert.doesNotMatch(buildSceneRequest(carlos, page(), "I run.", {}).tool.schema.properties.comes.description, /running to/);
  const beat = readScene({ comes: "Carlos stands in the street.", scene: [{ who: "a driver", says: "Get in, then." }], stands: "it goes on" }, carlos, "I run.", page());
  assert.deepEqual(beat.lines.map((line) => line.says), ["Carlos stands in the street.", "Get in, then."]);
});

test("a scene is told what comes of the deed first, and is not shown the last round of the others to give back", () => {
  const lines = [{ who: "", says: "The pitch." }, { who: "Nell", says: "I race him.", me: true }, { who: "Draco", says: "Go on." }, { who: "Ron", says: "Is this a match?" }, { who: "Ida", says: "It is not." }];
  const nell = normalizePerson({ name: "Nell", ready: true, money: { unit: "$", inHand: 1, usual: 80 }, people: [] });
  const entry = { id: "p", date: "1992-09-19", title: "The pitch", lines, now: "Draco is ahead." };
  const asked = (more) => buildSceneRequest(nell, entry, "I stay low.", more).userMessage;
  assert.deepEqual([/Go on/, /Is this a match/, /It is not/, /Draco is ahead/].map((one) => one.test(asked())), [true, false, true, true]);
  assert.deepEqual([/Go on/, /It is not/, /Draco is ahead/].map((one) => one.test(asked({ again: true }))), [false, false, true]);
  assert.match(sceneSoFar(nell, entry), /Is this a match/);
  const beat = readScene({ comes: "She clips the post and stretches out her hand.", scene: [{ who: "Draco", says: "I was first." }], stands: "it goes on", changed: "Draco has won." }, nell, "I stay low.", entry);
  assert.deepEqual(beat.lines.map((line) => line.says), ["She clips the post and stretches out her hand.", "I was first."]);
});

test("nobody is given the player's own words, and who only does something says nothing", () => {
  const { scene } = readPlay("Filch: *points a finger* You are out of bed.\nFilch: I can hear you breathing. I won't tell.\nMrs Norris: *stares at the needle*\nMrs Norris: *yawns* …", { name: "Eli Whit" }, {}, { said: "*I look down.* \"I can hear you breathing. I won't tell.\"" });
  assert.deepEqual(scene.map(({ who, does, says }) => [who, does, says]), [["Filch", "points a finger", "You are out of bed."], ["Mrs Norris", "", "*stares at the needle*"], ["Mrs Norris", "", "*yawns*"]]);
});

test("an animal does something in a scene, and its words are left out", () => {
  const raised = normalizePerson({ name: "Arn Holt", ready: true, people: [{ name: "Mother", is: "his adoptive mother, a bear", animal: true, feels: 85 }, { name: "Ada Quill", is: "a teacher", feels: 50 }] });
  const den = { id: "p", date: "1991-05-15", kind: "opening", title: "The den", text: "Mother stands beside you, and Ada Quill waits.", who: "Ada Quill" };
  const { lines } = readScene({ there: ["Mother"], scene: [{ who: "Mother", does: "steps forward", says: "Danger is not food." }, { who: "Mother", does: "", says: "He stays." }, { who: "Ada Quill", does: "", says: "Good morning to you both." }], stands: "it goes on" }, raised, "Pip not eat you.", den);
  assert.deepEqual(lines, [{ who: "Mother", says: "*steps forward*" }, { who: "Ada Quill", says: "Good morning to you both." }]);
});
