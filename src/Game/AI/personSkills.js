/*! Open Historia — what somebody is good at, as a small model is asked for it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/personSkills.test.js
//
// Two small questions. Once: what this person is good at, by what the player
// wrote. And before each judging of plans: what each asks for and what it
// teaches, so that a beginner who challenges a champion meets one. The AI picks
// words; runtime/skills.js knows what they are worth.

import { seemsOf } from "../../runtime/lore.js";
import { competitionFor } from "../../runtime/standings.js";
import { GENERAL, GENERAL_WORDS, HOURS, LEVEL_WORDS, NEEDS, SKILL_NAME_MOST, TALENTS, abilityList, describeSkills, normalizeSkills, startingTalent, valueOf } from "../../runtime/skills.js";
import { setupContext } from "../../runtime/lifeSetup.js";
import { canChooseApproach, hash, personNamed, splitWords, sumNamed } from "../../runtime/person.js";
import { inLanguage, pick, record, text, words, worldLine } from "./personRequest.js";

export const PERSON_GIFTS_TASK = "personGifts";
export const PERSON_NEEDS_TASK = "personNeeds";
export const PERSON_OTHERS_TASK = "personOthers";

const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 80).toLowerCase();
const SCALE = "none: has never done it; beginner: knows the first steps; trained: decent, for pleasure; skilled: better than nearly all amateurs; professional: could live from it; expert: among the best of the country; world class: among the best alive; legend: the best there has ever been.";

// ---- What they are good at ------------------------------------------------------------------------

const SKILLS_ASKED = 5;
// `subjects`: what everybody learns there, and `cap`, how far somebody of their stage can have come (runtime/lifeWorld.js).
const levelsTo = (cap) => LEVEL_WORDS.filter((word) => valueOf(word, false, 0) <= cap);
export const buildGiftsRequest = (person, { country = "", date = "", facts = "", rules = "", language = "", subjects = [], cap = 100 } = {}) => {
  const set = new Set(person.skills.map((skill) => fold(skill.name)));
  const own = person.skills.filter((skill) => !skill.general);
  // (Skills the player has named are the player's; only where there is none are some made up.)
  return {
    tool: { name: "submit_gifts", description: "What this person is good at.", schema: record({
      ...Object.fromEntries(Object.entries(GENERAL).filter(([name]) => !set.has(fold(name))).map(([name, what]) => [name.toLowerCase(), pick(GENERAL_WORDS, `${name}: ${what}. Two or three of all these stand out, for better or worse; the others are average.`)])),
      ...Object.fromEntries(subjects.filter((subject) => !set.has(fold(subject.name))).map((subject, index) => [`subject${index + 1}`, pick(levelsTo(cap), `${subject.name}: ${subject.what}. How far they have come in it. They are better at two or three and worse at others.`)])),
      ...(own.length || subjects.length ? {} : { skills: { type: "array", minItems: 3, maxItems: SKILLS_ASKED, description: "What they can do: their trade first, then what the player says they are good at, then a craft, a sport, an art, a kitchen or a language that fits a life like theirs. No habits and no traits.", items: record({
        name: words(3, SKILL_NAME_MOST, "In one or two words: \"Welding\"."), level: pick(LEVEL_WORDS.slice(1), SCALE), talent: pick(Object.keys(TALENTS), "Ordinary, unless what is written shows otherwise."),
      }) } }),
      ...Object.fromEntries(own.map((skill, index) => [`talent${index + 1}`, pick(Object.keys(TALENTS), `How gifted they are at ${text(skill.name, 40)}. Ordinary, unless what is written shows otherwise.`)])),
    }) },
    systemPrompt: ["You set up one person of a life-simulation game: what they are good at.", worldLine({ country, date, facts, rules }), "What the player wrote is true. Somebody who has worked in a trade for years is a professional at it; whoever has just begun is a beginner; a hobby of some years is trained; what the player says they are good at is at least trained. Only the famous are world class.",
      "Lack of lessons, literacy or a shared language says nothing about intelligence, charisma or talent. Give no classroom experience for age or eligibility alone. Count self-taught practical skills separately.", inLanguage(language)].filter(Boolean).join("\n\n"),
    userMessage: [
      setupContext(person),
      `${person.name}${person.age ? `, ${person.age}` : ""}. ${person.work}`, person.about ? `In the player's words: ${text(person.about, 1200)}` : "", person.lore?.length ? `The story behind them: ${text(person.lore.map((one) => one.text).join(" "), 3000)}` : "", person.lives ? `Home: ${person.lives}` : "",
      person.diary.length > 1 ? `[Lately]\n${person.diary.filter((entry) => entry.kind === "plan").slice(-8).map((entry) => `- ${text(entry.plan || entry.title, 140)}: ${text(entry.title, 90)}`).join("\n")}` : "",
      person.skills.length ? `[Known already]\n${describeSkills(person.skills).join("\n")}` : "",
    ].filter(Boolean).join("\n"),
  };
};

export const readGifts = (answer, person, { subjects = [], cap = 100 } = {}) => {
  const roll = (name) => hash(`${person.name}:${name}`);
  const known = new Map(person.skills.map((skill) => [fold(skill.name), skill]));
  const own = person.skills.filter((skill) => !skill.general);
  const general = Object.keys(GENERAL).map((name) => known.get(fold(name)) ?? { name, value: valueOf(answer?.[name.toLowerCase()], true, roll(name)), talent: "ordinary" });
  const untrained = new Set(list(person.setupFacts?.untrained).map(fold));
  const taught = subjects.filter((subject) => !known.has(fold(subject.name))).map((subject, index) => ({
    name: subject.name, talent: "ordinary",
    value: untrained.has(fold(subject.name)) ? 0 : Math.min(cap, valueOf(answer?.[`subject${index + 1}`], false, roll(subject.name))),
  }));
  if (subjects.length || own.length) return [...general, ...taught, ...own.map((skill, index) => ({
    ...skill, talent: startingTalent(skill, answer?.[`talent${index + 1}`], untrained.has(fold(skill.name))),
  }))];
  return [...general, ...list(answer?.skills).filter((one) => text(one?.name) && !known.has(fold(one.name)) && !Object.hasOwn(GENERAL, text(one.name))).map((one) => ({ name: text(one.name, SKILL_NAME_MOST).replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()), value: valueOf(one.level, false, roll(one.name)), talent: one.talent }))];
};

// ---- What the people they know are good at -----------------------------------------------------------
//
// Once for each, a few words: what they are best at, and what stands out. The rest of what everybody has is
// an ordinary share, worked out here.

const NONE_STANDS_OUT = "nothing stands out";
// Asked for a message "in their own way", everybody wrote the same tidy three sentences.
const VOICES = Object.freeze([
  "in very few words, and leaves the rest to be guessed", "correctly, with a greeting, in whole sentences", "without a pause, one thing after another in a single breath", "with a question first, and the news behind it", "making a joke of the worst of it", "about something small first, and says the important thing last",
  "dramatically, as if the walls came down", "dryly, as a report: what, where, when", "with a saying of their own for everything", "warmly, and asks after the other in between", "complaining, and enjoys it a little",
]);
// (A life begun before there were voices is asked again: what is known of them stays.)
export const lackingSkills = (person) => person.people.filter((one) => !one.skills?.length || !one.manner || (!one.voice && !one.animal));
export const buildOthersRequest = (person, others, { country = "", date = "", language = "", rules = "" } = {}) => ({
  tool: { name: "submit_people", description: "What each of them is good at.", schema: record(Object.fromEntries(others.map((one, index) => [`person${index + 1}`, record(one.animal ? {
    // (Known to be one already: asked as a person, a bear who had raised a boy was "a weary woman who speaks in hushed tones".)
    manner: words(15, 110, `How ${one.name}, an animal, is with ${person.name} and with strangers, in one line: what one sees it do. It has no words, no hands and no clothes.`),
    skill: words(3, SKILL_NAME_MOST, `What ${one.name} is best at, in one or two words, as such an animal is: tracking, climbing, fishing.`),
    level: pick(LEVEL_WORDS.slice(1, -1), SCALE), strong: pick([...Object.keys(GENERAL), NONE_STANDS_OUT], "What it has more of than most."), weak: pick([...Object.keys(GENERAL), NONE_STANDS_OUT], "What it has less of than most."),
  } : {
    // (A cat wrote on Rostra that hers was dreaming of the stew.)
    being: pick(["a person", "an animal"]),
    manner: words(15, 110, `How ${one.name} is with people, in one line: a temper, a habit, a way of talking. No two alike, and what is written of them holds.`),
    talks: pick(VOICES, `How ${one.name} writes and talks. Each of them otherwise.`),
    calls: words(0, 24, `What ${one.name} calls ${person.name} to their face: a first name, a short form, a pet name, a surname with Mr or Ms, or "boss". By how close they are.`),
    skill: words(3, SKILL_NAME_MOST, `What ${one.name} is best at, in one or two words: a trade, a craft, a sport, an art, a science. No trait of character.`),
    level: pick(LEVEL_WORDS.slice(1, -1), SCALE), strong: pick([...Object.keys(GENERAL), NONE_STANDS_OUT], "What they have more of than most."), weak: pick([...Object.keys(GENERAL), NONE_STANDS_OUT], "What they have less of than most."),
  }, `${one.name}, ${one.is}`)]))) },
  systemPrompt: ["You set up the people around somebody in a life-simulation game: how each is, and what each is good at. Real people: some are hard to bear, some are funny, some say little.", worldLine({ country, date, rules }), "Fit to who they are. Whoever has worked in a trade for years is a professional; a child or a pupil is a beginner or trained.", inLanguage(language)].filter(Boolean).join("\n\n"),
  userMessage: `[${person.name}] ${person.work}. ${seemsOf(person) ? `As people see them: ${text(seemsOf(person), 500)} ` : ""}${person.skills.some((skill) => !skill.general) ? `Skills of their own, to be named the same if somebody shares them: ${person.skills.filter((skill) => !skill.general).map((skill) => skill.name).join(", ")}.` : ""}\n\n${others.map((one, index) => `person${index + 1}. ${one.name}, ${one.is}.${one.animal ? " An animal." : ""} Wants: ${text(one.wants, 120) || "nothing in particular"}`).join("\n")}`,
});
// { [name]: { skills, manner, voice, animal } }.
export const readOthers = (answer, person, others) => Object.fromEntries(others.flatMap((one, index) => {
  const said = answer?.[`person${index + 1}`];
  if (!text(said?.skill)) return [];
  const nature = { manner: text(said.manner, 140), ...(one.animal || (one.animal !== false && said.being === "an animal") ? { animal: true } : VOICES.includes(said.talks) ? { voice: { way: said.talks, calls: text(said.calls, 40).replace(/^["“”']+|["“”'.]+$/g, "") } } : {}) };
  const roll = (what) => hash(`${person.name}:${one.name}:${what}`);
  const general = Object.keys(GENERAL).map((name) => ({ name, talent: "ordinary", value: name === said.strong ? 66 + Math.round(20 * roll(name)) : name === said.weak ? 18 + Math.round(18 * roll(name)) : 40 + Math.round(20 * roll(name)) }));
  const own = person.skills.find((skill) => fold(skill.name) === fold(said.skill))?.name;
  return [[one.name, { ...nature, skills: normalizeSkills([...general, { name: own ?? text(said.skill, SKILL_NAME_MOST).replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()), value: valueOf(said.level, false, roll("skill")), talent: "ordinary" }]) }]];
}));

// ---- What a plan asks for, and what it teaches ----------------------------------------------------------

const NOTHING = "nothing";
const HEAD = ["Intelligence", "Charisma", "Willpower", "Creativity"];
const NEW = "something new, which is not named here";
// (Told apart first: to train all day long was a trial of a professional's strength, and was refused.)
const KIND = Object.freeze({ contest: "it is a match, a race, a fight or a bet, which either they or somebody else wins", trains: "it is a lesson, study, exercise or practice", tries: "it tries out what they can do: an interview, a performance, a piece of work, winning somebody over", neither: "neither: anybody can simply do it, such as to look at something, visit, buy, ask or travel" });
// Read the player's instructions before the referee knows whether they
// succeed. A cost of trying is independent of winning or being accepted.
const SPEND = "I pay it to make the attempt";
const amountAtStake = (person, plan) => !plan.pursuit && !plan.day && canChooseApproach(plan.text)
  && sumNamed(plan.text, person.money?.unit || "$");
export const buildNeedsRequest = (person, plans, { days = 1 } = {}) => {
  const names = person.skills.map((skill) => skill.name);
  const abilities = abilityList(person.skills).map(one => one.skill + " · " + one.title);
  const named = [...new Set(plans.map((plan) => personNamed(person, plan.text)).filter((one) => one?.skills?.length))];
  return {
    tool: { name: "submit_needs", description: "What each plan asks for, and what it teaches.", schema: record(Object.fromEntries(plans.map((plan, index) => [`plan${index + 1}`, record({
      kind: pick(Object.values(KIND)),
      ...(amountAtStake(person, plan) ? {
        spending: pick([SPEND, "only on success or not my expense"], "Read the player's words. An explicit payment for entry or supplies is spent to try. An offer, potential price or prize is conditional."),
        expense: words(0, 160, "Copy the exact phrase where the player says they spend money to make the attempt, including the amount. Otherwise empty."),
      } : {}),
      uses: pick([NOTHING, ...names, NEW], "What it comes off or fails by. Nothing, for what anybody can simply do: a visit, a purchase, a journey."),
      ...(abilities.length ? { technique: pick([NOTHING, ...abilities], "Only for a test or contest. Which earned technique does this plan directly use? Pick nothing if the subject alone matches.") } : {}),
      // (Named before it is looked for in the list; and of what everybody has, only what the body can be trained
      // in is offered below: a night school in German was "Intelligence".)
      subject: words(0, SKILL_NAME_MOST, "What is practised or tried out, as a school would name the whole subject and not a part of it, in one or two words. Empty where it is neither."),
      needs: pick(Object.keys(NEEDS), "How good one has to be for it to come off, against those one meets there."),
      practises: pick([NOTHING, ...names.filter((name) => !HEAD.includes(name)), NEW], "What they practise by doing it. A language, an instrument, a sport or a craft that is not named here is something new. Nothing, for a visit, a purchase, an application or a talk."),
      hours: pick(Object.keys(HOURS), `How much of these ${Math.max(1, Math.round(days))} days they really practise it.`),
      talent: pick(Object.keys(TALENTS), "How gifted they are at that. Ordinary, unless it is written that they are not."),
    }, text(splitWords(plan.text).map((part) => part.text).join(" "), 200))]))) },
    systemPrompt: `You are the referee of a life-simulation game. ${person.name} sets out to do something; you say which ability each thing comes down to, and which it trains. You do not say how it ends. Match the task to the actual skill. Speaking or learning a language is separate from persuasion and intelligence.\n${setupContext(person)}\n\n[What ${person.name} is good at]\n${describeSkills(person.skills).join("\n") || "- Nothing out of the ordinary."}${named.length ? `\n\n[Those it is about]\n${named.map((one) => `- ${one.name}, ${one.is}: ${one.skills.filter((skill) => !skill.general).map((skill) => skill.name).join(", ")}`).join("\n")}` : ""}`,
    userMessage: plans.map((plan, index) => `${index + 1}. ${text(splitWords(plan.text).map((part) => part.text).join(" "), 400)}`).join("\n"),
  };
};

// For each plan { skill, needs, learned }: the skill it comes down to (one never learned is at 0), what it
// asks for, and what it teaches.
// `days`: of more than a week, what is done again and again trains as often as it is done.
export const readNeeds = (answer, person, plans, { days = 1, from = "", to = "" } = {}) => plans.map((plan, index) => {
  const one = answer?.[`plan${index + 1}`];
  const fresh = text(one?.subject, SKILL_NAME_MOST).replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
  const named = (value) => person.skills.find((skill) => skill.name === value) ?? (value === NEW && fresh ? person.skills.find((skill) => fold(skill.name) === fold(fresh)) ?? { name: fresh, value: 0, talent: "ordinary" } : null);
  // (The subject is named rightly where the list is misread: "German", and that nothing is practised.)
  const alike = (value) => (value ? person.skills.find((skill) => !skill.general && (fold(skill.name).includes(fold(value)) || fold(value).includes(fold(skill.name)))) ?? null : null);
  const bodily = (value) => person.skills.find((skill) => skill.general && skill.name === value) ?? null;
  // (Whoever they go to teaches what is theirs: one's father's trade was boxing, by the list.)
  const teaches = personNamed(person, plan.text)?.skills?.find((skill) => !skill.general && fresh && (fold(skill.name).includes(fold(fresh)) || fold(fresh).includes(fold(skill.name))));
  const shown = teaches ? person.skills.find((skill) => fold(skill.name) === fold(teaches.name)) ?? { name: teaches.name, value: 0, talent: "ordinary" } : null;
  const [trains, tried] = [one?.kind === KIND.trains, [KIND.tries, KIND.contest].includes(one?.kind)];
  const expense = text(one?.expense, 160);
  const cost = tried && one?.spending === SPEND && amountAtStake(person, plan);
  const prepaid = cost && cost <= person.money?.inHand && plan.text.includes(expense) && sumNamed(expense, person.money.unit) === cost;
  const skill = named(one?.uses);
  const technique = tried && skill && abilityList([skill]).find(option => one.technique === option.skill + " · " + option.title);
  // Against somebody they know, it goes by how good that one is at it.
  const rival = tried && skill ? [personNamed(person, plan.text)].find((other) => one.kind === KIND.contest && other?.skills?.length) : null;
  const cup = rival && !plan.pursuit && !plan.day && !splitWords(plan.text).some(part => part.kind === "note")
    && competitionFor(person, skill, rival, from, to);
  const theirs = rival ? rival.skills.find((other) => fold(other.name) === fold(skill.name))?.value ?? (skill.general ? 50 : 8) : null;
  const learns = tried && skill ? skill : trains ? bodily(one.practises) ?? alike(fresh) ?? shown ?? named(one.practises) ?? named(NEW) : named(one?.practises);
  return {
    // (What anybody can simply do is done: a boy's walk to the gamekeeper's hut waited for signed forms: personRequest.js.)
    ...(one?.kind === KIND.neither ? { simple: true } : {}),
    ...(tried ? { tried: true } : {}),
    ...(prepaid ? { prepaid: true } : {}),
    ...(cup ? { cup } : {}),
    ...(technique && (rival || NEEDS[one.needs]) ? { technique: technique.title } : {}),
    ...(trains ? { trains } : {}),
    ...(rival ? { skill, rival: { name: rival.name, value: theirs } } : skill && tried && NEEDS[one.needs] ? { skill, needs: one.needs } : {}),
    // (What is tried out for the first time is not learned by it.)
    // (How gifted they are at what they know is known; only the player's word shows more.)
    ...(learns && (trains || (tried && person.skills.includes(learns))) && HOURS[one.hours] !== 0 && one.hours in HOURS ? { learned: { name: learns.name, hours: trains || days > 7 ? one.hours : "once", talent: one.talent, ...(trains ? { keeps: true } : {}), shown: splitWords(plan.text).some(({ kind }) => kind === "note") } } : {}),
  };
});
