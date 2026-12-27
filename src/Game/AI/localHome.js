/*! Open Historia — how the forces at home take what a government does, asked of a small model © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localHome.test.js
//
// runtime/homePolitics.js keeps the forces of the player's country (partners in
// government, the opposition, the streets, the army), settles which of them act
// in a period and how, and counts an election. This asks for the substance: how
// each took what was done, what it wants, and the event of those that act, in
// parts that cannot be left out. It is asked beside the skip (gameplay.js
// startLocalEvents), so what the events change is read from them like any
// other's. Who fell, who won and by how much is told to the model, never asked.

import { ACTS, ELECTS, FEELINGS, describeVote, operationsOfAct, operationsOfVote } from "../../runtime/homePolitics.js";
import { compareGameDates, normalizeGameDate } from "../../runtime/gameDates.js";

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max).trim();
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 1e4).toLowerCase();
const record = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });
const words = (minLength, maxLength, description) => ({ type: "string", minLength, maxLength, description });
const sentence = (value) => (value && !/[.!?…"”'’)]$/.test(value) ? `${value}.` : value);
// What ran into its length limit ends with its last whole sentence.
const whole = (value, max) => {
  const said = text(value, max);
  if (said.length < max - 3 || /[.!?…"”'’)]$/.test(said)) return sentence(said);
  const end = Math.max(said.lastIndexOf(". "), said.lastIndexOf("! "), said.lastIndexOf("? "));
  return end > max / 3 ? said.slice(0, end + 1) : sentence(said);
};

export const LOCAL_HOME_TASK = "localHome";
const NOTHING_NEW = "none of them";

// What each act's event has to say, by what the game settled about it.
const DEEDS = Object.freeze({
  [ACTS.march]: "Who takes to the streets, where, how many, and against which decision.",
  [ACTS.strike]: "Who stops work or fights the police, where, for how long, and what stands still or burns.",
  [ACTS.ultimatum]: "What the party publicly demands of the government: which sum, law or office, by when, and that it leaves the government otherwise. It can only ask and threaten: nothing is done yet.",
  [ACTS.leaves]: "How the party leaves the government: which of its people resign, over what, and how it will vote from now on.",
  [ACTS.challenge]: "How the opposition tries to bring the government down by the means the country's laws give it, and by how little it fails.",
  [ACTS.falls]: "How the opposition brings the government down by the means the country's laws give it: who changed sides, by how many votes, and that the government has fallen.",
  [ACTS.warning]: "What the heads of the army let the government know, how it became public, and what they want.",
  [ACTS.putsch]: "Which officers move against the government, what they seize, and how it fails.",
  [ACTS.coup]: "Which officers take power, what they seize, what becomes of the government, and who heads the country now.",
});
const HEADLINES = Object.freeze({ [ACTS.falls]: "that the government has fallen, and by whom", [ACTS.leaves]: "that the party has left the government", [ACTS.coup]: "that the army has taken power" });
const LOUD = new Set([ACTS.strike, ACTS.leaves, ACTS.falls, ACTS.warning, ACTS.coup, ACTS.putsch]);
const TAGS = Object.freeze({ [ACTS.warning]: "Military", [ACTS.coup]: "Military", [ACTS.putsch]: "Military" });
const WHO = Object.freeze({ partner: "a party in the government", opposition: "the largest force outside the government", street: "the people, in work and out of it", army: "the armed forces and their heads" });
// Who won, in so many words: shown the shares alone, the 9B gave the presidency to
// the largest party, where two governing together had more (2026-12-23).
const wonBy = (vote) => {
  const together = vote.shares.filter((share) => share.governed);
  const rival = vote.shares.find((share) => !share.governed);
  return vote.kept && together.length > 1 && rival ? `${text(vote.winner, 80)} and its partner${together.length > 2 ? "s" : ""}, who govern together, have ${Math.round(together.reduce((sum, share) => sum + share.percent, 0) * 10) / 10}% against ${rival.percent}% for ${text(rival.party, 80)}. ${text(rival.party, 80)} has LOST${rival.percent > (together.find((share) => share.party === vote.winner)?.percent ?? 0) ? ", though it is the largest single party" : ""}.` : "";
};
const ledBy = (vote) => `${text(vote.winner, 80)}${vote.leader ? `, led by ${text(vote.leader, 80)}` : ""}`;
const patienceWords = (patience) => (patience < 20 ? "has run out of patience" : patience < 40 ? "is close to breaking" : patience < 60 ? "is restless" : patience < 80 ? "bears with the government" : "stands by the government");
const ELECTED = Object.freeze({ "who governs, alone or with the legislature": ELECTS.government, "only the legislature, or part of it": ELECTS.legislature });

// `plan`: planHome's. `known`: whether the day of the next election is.
export const buildLocalHomeRequest = (plan, { player = "", days = 30, from = "", to = "", figures = "", parties = "", nextElection = "", known = true, orders = [], events = [], language = "", rules = "" } = {}) => {
  const country = text(player, 80);
  const day = { type: "integer", minimum: 1, maximum: Math.max(1, Math.round(days)), description: "The day of the period it happens on." };
  const { vote } = plan;
  const actOf = (force) => plan.acts.find(({ id }) => id === force.id)?.act;
  // Shown what it had said, each force said it again, and the cut in pensions of the
  // month went by without a word: so it first picks what it is about.
  const matters = [...new Set([...orders.map((order) => text(order, 90)), ...events.slice(-8).map((event) => text(event?.title, 90))])].filter(Boolean).slice(0, 14);
  const forces = Object.fromEntries(plan.forces.map((force, index) => {
    const act = actOf(force);
    return [`force${index + 1}`, record({
      ...(matters.length ? { over: { type: "string", enum: [...matters, NOTHING_NEW], description: "Which of these touches it most, for good or ill." } } : {}),
      because: words(20, 240, "What that does to it, and what it makes of it. One sentence."),
      feels: { type: "string", enum: Object.keys(FEELINGS), description: "How it stands to the government after that, against before." },
      wants: words(15, 200, "What it wants of the government now: one thing that can be given or refused."),
      ...(act ? {
        day, deed: words(90, 400, `${DEEDS[act]} It has happened. Two sentences, with a named place and a number, and no dates.`),
        after: words(50, 260, "What it changes at once, and for whom. One sentence."),
        ...(act === ACTS.coup ? { head: words(4, 80, "The name of the officer who heads the country from now on.") } : {}),
        title: words(14, 110, `The headline: ${HEADLINES[act] ?? "who did what"}.`),
      } : {}),
    }, text(force.name, 80))];
  }));
  return {
    tool: {
      name: "submit_home", description: `How things stand inside ${country}.`,
      schema: record({
        ...forces,
        ...(vote ? { election: record({
          night: words(120, 420, `How the day and the night went, and how ${text(vote.winner, 60)} won: turnout, where it was decided, who conceded to whom. Two or three sentences, by the count below.`),
          why: words(60, 280, "What moved the voters most, out of what this government did. One sentence."),
          ...(vote.partners.length ? { partners: { type: "array", minItems: 0, maxItems: 3, items: { type: "string", enum: vote.partners }, description: "With which of these the winner forms its government: those that could bear each other. Empty where it governs alone." } } : {}),
          ...(vote.kept ? {} : { head: words(4, 80, `Who leads the new government, by name${vote.leader ? `: ${text(vote.leader, 80)}, unless there is a reason against it` : ""}.`) }),
          next: words(50, 260, "What the winner publicly promises voters or does first. One sentence. Keep any announced deadline as YYYY-MM-DD. Invent no deadline."),
          pledge: words(0, 70, "For an explicit promise of future action to voters, copy the exact phrase naming the promised action from next. Empty for a hope, request, refusal or action already taken."),
          years: { type: "integer", minimum: 1, maximum: 8, description: "In how many years the next national election is due, by the country's laws." },
          title: words(14, 110, `The headline of the morning after: that ${text(vote.winner, 60)} won${vote.kept ? " and stays in government" : " and takes over the government"}. Only people named here are named.`),
        }, "The election held in this period.") } : known ? {} : { next_election: record({
          people_vote: { type: "string", enum: ["yes", "never"], description: "Whether the people of this country vote for those who govern it at all, whenever that is." },
          date: words(10, 10, `The day of the next national election after ${text(to, 20)}, as YYYY-MM-DD, as near as the country's laws let one say. The last day of the period where the people never vote.`),
          elects: { type: "string", enum: Object.keys(ELECTED) },
        }) }),
      }),
    },
    systemPrompt: [
      `You keep what goes on inside ${country}, the country a player governs in an alternate-history strategy game: how those a government depends on take what it does. Each looks at it from where it stands: what helps one can cost another, and nobody is pleased by everything.`,
      "Judge by what was decided and what happened, listed below, and by the figures. Little of note leaves most of them the same. A demand is of this country and this moment, and names a thing.",
      "Those marked as acting do so in this period: tell it as given, and decide nothing for the government itself. People by their office, unless they are named here.",
      `The period runs from ${text(from, 20)} to ${text(to, 20)}.`,
      figures ? `[${country} now]\n${text(figures, 900)}` : "",
      parties ? `[The parties]\n${text(parties, 900)}` : "",
      nextElection && !vote ? `The next election: ${text(nextElection, 120)}.` : "",
      text(rules, 500) ? `This world: ${text(rules, 500)}` : "",
      language && fold(language) !== "english" ? `Write in ${text(language, 40)}. Names of parties and countries stay as they are given.` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: [
      ...plan.forces.map((force, index) => [
        `[force${index + 1}: ${text(force.name, 80)}] ${WHO[force.kind]}; it ${patienceWords(force.patience)}.`,
        // (Shown to all, last month's demand was this month's word for word.)
        force.warned && force.wants ? `It has set the government a demand: ${text(force.wants, 200)}` : "",
        actOf(force) ? "IT ACTS in this period." : "",
      ].filter(Boolean).join("\n")),
      vote ? `[The election of ${text(vote.date, 20)}, as it was counted]\n${describeVote(vote, 8)}.\n${vote.elects === ELECTS.legislature ? "It renews the legislature; the government stays." : vote.kept ? `The government has WON and stays in office: ${ledBy(vote)}. ${wonBy(vote)}` : `The government has lost. ${ledBy(vote)} forms the next one.`}` : "",
      orders.length ? `[Ordered by the government in this period]\n${orders.slice(0, 10).map((order) => `- ${text(order, 260)}`).join("\n")}` : "The government ordered nothing new in this period.",
      events.length ? `[What happened lately]\n${events.slice(-10).map((event) => `- ${text(event?.date, 20)} ${text(event?.title, 160)}: ${text(event?.description, 240)}`).join("\n")}` : "",
    ].filter(Boolean).join("\n\n"),
  };
};

// { events, turn, ultimatum }: the acts and the election as events of the period,
// with what they do to who governs on them; what withHomeTurn is told; and the
// force whose demand the player has to answer, with the title of its event.
//   dateOf(day)   the date of that day of the period
//   addDays, addYears   for the next election
//   onRecord      the day of the next one, where the country's record gives it
export const readLocalHome = (answer, plan, { world = {}, player = "", dateOf = () => "", to = "", addDays = () => "", addYears = () => "", isDate = () => true, onRecord = "", language = "" } = {}) => {
  const english = !language || fold(language) === "english";
  const events = [];
  const turn = { acts: [], said: {}, election: null, vote: null };
  let ultimatum = null;
  const event = (title, description, date, { operations = [], major = false, tag = "Politics" } = {}) => events.push({
    date, title, description, importance: major ? "major" : "minor", kind: "domestic", tags: [tag], places: [`country: ${text(player, 60)}`], playerRelated: true,
    impacts: operations.length ? { politicalActorOps: operations.map(({ op, args }) => ({ op, polityKey: player, argsJson: JSON.stringify(args) })) } : {},
  });
  plan.forces.forEach((force, index) => {
    const said = answer?.[`force${index + 1}`];
    if (!said) return;
    turn.said[force.id] = { feels: said.feels, wants: text(said.wants, 220), because: sentence(text(said.because, 260)) };
    const planned = plan.acts.find(({ id }) => id === force.id);
    const title = text(said.title, 110);
    if (!planned || !title || text(said.deed).length < 40) return;
    const date = dateOf(Number(said.day) || 1);
    const early = planned.act === ACTS.falls ? addDays(to, 60) : "";
    const operations = operationsOfAct(world, { act: planned.act, force }, { player, head: said.head, next: early });
    // (What the game settled is said in its own words too, where it can say it.)
    const settled = early && english ? `The government has fallen, and stays only until the election of ${early}.` : "";
    event(title, [whole(said.deed, 400), whole(said.after, 260), settled].filter(Boolean).join(" "), date, { operations, major: LOUD.has(planned.act), tag: TAGS[planned.act] });
    turn.acts.push(planned);
    if (planned.act === ACTS.ultimatum) ultimatum = { force: force.id, title, name: force.name };
  });
  const { vote } = plan;
  if (vote) {
    const said = answer?.election ?? {};
    const next = addYears(vote.date, Math.max(1, Math.min(8, Number(said.years) || 4)));
    const operations = operationsOfVote(world, vote, { player, partners: list(said.partners), head: said.head, next });
    // (The count is the game's own, whatever the story makes of it: a headline that
    // does not name the winner first is of another election, and its story with it.)
    const told = fold(said.title);
    const loser = vote.shares.find((share) => share.party !== vote.winner && told.includes(fold(share.party)) && (!told.includes(fold(vote.winner)) || told.indexOf(fold(share.party)) < told.indexOf(fold(vote.winner))));
    event((!loser && text(said.title, 110)) || `${text(vote.winner, 80)} wins the election in ${text(player, 60)}`, [...(loser ? [] : [whole(said.night, 420), whole(said.why, 280), whole(said.next, 260)]), `${describeVote(vote)}.`].filter(Boolean).join(" "), vote.date, { operations, major: true });
    const pledge = text(said.pledge, 70);
    const promise = whole(said.next, 260);
    const deadline = normalizeGameDate(promise.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0]);
    const due = deadline && compareGameDates(deadline, vote.date) > 0 ? deadline : "";
    turn.vote = !loser && vote.elects !== ELECTS.legislature && pledge.length >= 5 && fold(promise).includes(fold(pledge))
      ? { ...vote, pledge: { name: pledge, text: promise, ...(due ? { due } : {}) } } : vote;
    turn.election = { date: next, elects: ELECTS.government };
  } else if (answer?.next_election) {
    // (A day that is on record is not the model's to say.)
    const date = [onRecord, text(answer.next_election.date, 10)].find((day) => day && isDate(day));
    if (answer.next_election.people_vote === "never" && !(onRecord && isDate(onRecord))) turn.election = "none";
    else if (date) turn.election = { date, elects: ELECTED[answer.next_election.elects] ?? ELECTS.government };
  }
  return { events, turn, ultimatum };
};
