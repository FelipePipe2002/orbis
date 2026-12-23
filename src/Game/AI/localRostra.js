/*! Open Historia — what people post on Rostra, as a small model writes it © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localRostra.test.js
//
// A time skip writes the period's posts in the same answer as its events
// (runtime/socialFeed.js socialFeedPromptBlock). A small model wrote four or
// five for a month, foreign heads of state saying that they stand firm; nobody
// answered the player, and nobody at home said a word about what the player
// did. So a skip answered by a local model writes none. When its events are in
// hand, who posts and about what is settled here: the player's rivals, press
// and people on what the government did, a foreign leader on what concerns
// them, answers to the player's own posts, somebody answering somebody. The
// model is asked for the words, one place each. Import-free, so it is tested.

const text = (value, max = 300) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 1e6).toLowerCase();

export const LOCAL_ROSTRA_TASK = "localRostra";

const AGAINST = ["angry", "mocking", "worried", "doubtful"];
const FOR = ["relieved", "proud", "grateful"];
const TONES = [...AGAINST, ...FOR, "asks a question"];
// What an answer to the player's own post did for their government.
const LANDED = Object.freeze({ "won people over": 0.6, "left them as they were": 0, "put people off": -0.6 });
const LANDED_MOST = 1.5;
// People nobody knows by name: the model names them.
const ORDINARY = ["trade union leader", "newspaper columnist", "owner of a small business", "schoolteacher", "farmer", "economist", "nurse", "university student", "taxi driver", "radio host", "retired engineer", "human rights lawyer"];
const EVERYDAY = ["footballer", "singer", "television cook", "actor", "grandmother with too many cats", "comedian", "marathon runner", "bus driver"];
const MOST_ABOUT = 4;
const MOST_ANSWERED = 3;

const weight = (event) => ({ critical: 3, high: 2, major: 2 }[fold(event?.importance)] ?? 0) + (list(event?.impacts?.actionIds).length ? 2 : 0);
const namedIn = (event, name) => {
  const words = ` ${fold(`${event?.title} ${event?.description}`).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const known = fold(name).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  return Boolean(known) && words.includes(` ${known.includes(" ") ? known : known.slice(0, Math.max(4, known.length - 2))}`);
};

// Who posts, and on what: [{ key, author?, role, country, event?, answers?,
// quote?, everyday? }]. `rivals`, `allies`: party leaders of the player's
// country who are not or are in government ({ name, party }); `leaders`: heads
// of other countries ({ name, title, country }). `posts`: the player's since the
// last skip. `round` turns the wheel, so that others speak each time.
export const rostraPlan = ({ events = [], player = "", posts = [], rivals = [], allies = [], leaders = [], everyday = false, round = 0 } = {}) => {
  const slots = [];
  const taken = new Set();
  const add = (slot) => { slots.push({ key: `post${slots.length + 1}`, ...slot }); return slots.length; };
  let turn = Number(round) || 0;
  const someone = () => ({ role: ORDINARY[turn++ % ORDINARY.length], country: player });
  const oneOf = (people, asPerson) => {
    const free = list(people).filter((person) => person?.name && !taken.has(fold(person.name)));
    if (!free.length) return null;
    const person = free[(Number(round) || 0) % free.length];
    taken.add(fold(person.name));
    return asPerson(person);
  };
  const rival = () => oneOf(rivals, (person) => ({ author: person.name, role: person.party ? `Leader of ${person.party}, in opposition` : "Opposition leader", country: player, side: "against" }));
  const ally = () => oneOf(allies, (person) => ({ author: person.name, role: person.party ? `Leader of ${person.party}, in government` : "Government politician", country: player, side: "for" }));

  list(posts).slice(-MOST_ANSWERED).forEach((post) => {
    const abroad = leaders.find((leader) => !taken.has(fold(leader.name)) && namedIn({ title: post.text }, leader.country));
    if (abroad) taken.add(fold(abroad.name));
    add({ ...(abroad ? { author: abroad.name, role: abroad.title || `Leader of ${abroad.country}`, country: abroad.country } : rival() ?? someone()), answers: post.id });
    add({ ...someone(), answers: post.id });
  });

  const isMine = (event) => event?.playerRelated === true || list(event?.impacts?.actionIds).length > 0 || namedIn(event, player);
  const mine = list(events).map((event, index) => ({ event, index })).filter(({ event }) => isMine(event)).sort((one, other) => weight(other.event) - weight(one.event));
  mine.slice(0, MOST_ABOUT).forEach(({ index }, place) => {
    const at = add({ ...((place === 0 ? rival() : null) ?? someone()), event: index });
    // Somebody answers the first of them.
    if (place === 0) add({ ...(ally() ?? someone()), event: index, quote: `#${at}` });
  });
  leaders.filter((leader) => !taken.has(fold(leader.name))).map((leader) => ({ leader, index: events.findIndex((event) => namedIn(event, leader.country)) }))
    .filter(({ index }) => index >= 0).slice(0, 2).forEach(({ leader, index }) => add({ author: leader.name, role: leader.title || `Leader of ${leader.country}`, country: leader.country, event: index }));
  if (everyday) add({ role: EVERYDAY[(Number(round) || 0) % EVERYDAY.length], country: "", everyday: true });
  return slots;
};

const record = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });

export const buildLocalRostraRequest = (slots, { events = [], posts = [], polls = [], player = "", poster = "", language = "", maxChars = 280 } = {}) => {
  // `poster`: who the player posts as, where that is not the leader of their country (runtime/person.js).
  const answered = posts.filter((post) => slots.some((slot) => slot.answers === post.id));
  const told = [...new Set(slots.map((slot) => slot.event).filter((index) => index !== undefined))].sort((one, other) => one - other);
  const about = (slot) => (slot.answers ? `answering ${slot.answers}` : slot.quote ? `answering post${slot.quote.slice(1)}, on event ${slot.event + 1}` : slot.everyday ? "on something of their own life that has nothing to do with politics" : `on event ${slot.event + 1}`);
  return {
    tool: {
      name: "submit_posts", description: "The posts, and what the public made of the government's own.",
      schema: record({
        ...Object.fromEntries(slots.map((slot) => [slot.key, record({
          ...(slot.author ? {} : { first_name: { type: "string", minLength: 2, maxLength: 24, description: "As people are called there." }, family_name: { type: "string", minLength: 2, maxLength: 24 } }),
          tone: { type: "string", enum: slot.side === "against" ? AGAINST : slot.side === "for" ? FOR : TONES },
          text: { type: "string", minLength: 20, maxLength: maxChars, description: `${slot.author ?? `The ${slot.role}`}, ${about(slot)}.` },
        })])),
        ...Object.fromEntries(answered.map((post) => [`landed_${post.id}`, { type: "string", enum: Object.keys(LANDED), description: `What ${post.id} did with the public of ${text(player, 60)}. Boasts and empty words put people off or leave them as they were.` }])),
        ...Object.fromEntries(polls.map((post) => [`poll_${post.id}`, record({
          ...Object.fromEntries(list(post.poll?.choices).map((_, index) => [`choice${index + 1}`, { type: "integer", minimum: 0, maximum: 100, description: "The percentage that chose it, as that public really thinks." }])),
          thousands_of_votes: { type: "integer", minimum: 1, maximum: 60000 },
          consensus: { type: "string", minLength: 10, maxLength: 220, description: "What the public said and why, in one sentence." },
        })])),
      }),
    },
    systemPrompt: [
      "You write what people post on Rostra, the social network of an alternate-history strategy game's world.",
      `Each post is one person's own voice, as they would type it: short, direct, about what it means to them. At most ${maxChars} characters. No hashtags in a row, no press-release phrases such as "we stand firm" or "a step towards a brighter future". An opponent attacks, a union talks of wages, a farmer of the price of diesel, a leader abroad of their own country's interest.`,
      "Keep to what the events say. No two posts make the same point.",
      language && fold(language) !== "english" ? `Write the posts in ${text(language, 40)}.` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: [
      told.length ? `[What happened]\n${told.map((index) => `${index + 1}. ${text(events[index]?.title, 160)}: ${text(events[index]?.description, 420)}`).join("\n")}` : "",
      answered.length ? `[What ${poster ? `${text(poster, 140)}, one of the people of ${text(player, 60)} whom few know,` : `the leader of ${text(player, 60)}`} posted]\n${answered.map((post) => `${post.id}: "${text(post.text, 280)}"`).join("\n")}` : "",
      polls.length ? `[${poster ? "Their" : "The leader's"} open polls]\n${polls.map((post) => `${post.id}: "${text(post.text, 280)}" ${list(post.poll?.choices).map((choice, index) => `choice${index + 1}: ${text(choice, 60)}`).join("; ")}`).join("\n")}` : "",
      `[Who posts]\n${slots.map((slot) => `${slot.key}. ${slot.author ? `${slot.author}, ` : "a "}${slot.role}${slot.country && fold(slot.country) !== fold(player) ? ` (${slot.country})` : ""}${slot.side === "against" ? ", who is against this government and wants its place" : slot.side === "for" ? ", who defends this government" : ""}, ${about(slot)}`).join("\n")}`,
    ].filter(Boolean).join("\n\n"),
  };
};

// { posts, polls, landed }: the posts and poll results as the skip's own answer
// has them (socialFeed.js readSkipPosts, readSkipPollResults), and for each post
// of the player's that was answered, the points it won or lost their government.
// `dateOf(slot)`: the day a post is of.
export const readLocalRostra = (answer, slots, { posts = [], polls = [], dateOf = () => "" } = {}) => {
  const written = [];
  const placeOf = new Map();
  for (const slot of slots) {
    const said = answer?.[slot.key];
    const author = slot.author ?? (text(said?.first_name) && text(said?.family_name) ? text(`${text(said.first_name, 24)} ${text(said.family_name, 24)}`) : "");
    const body = text(said?.text, 400);
    const quoted = slot.quote ? placeOf.get(`post${slot.quote.slice(1)}`) : null;
    if (!author || !body || (slot.quote && !quoted)) continue;
    written.push({ author, role: slot.role[0].toUpperCase() + slot.role.slice(1), country: slot.country, date: dateOf(slot), text: body, quote: slot.answers ?? (quoted ? `#${quoted}` : ""), ...(slot.everyday ? { offTopic: true } : {}) });
    placeOf.set(slot.key, written.length);
  }
  let left = LANDED_MOST;
  const landed = list(posts).flatMap((post) => {
    const points = LANDED[answer?.[`landed_${post.id}`]];
    if (points === undefined) return [];
    const kept = Math.sign(points) * Math.min(Math.abs(points), Math.max(0, left));
    left -= Math.abs(kept);
    return [{ id: post.id, points: Math.round(kept * 10) / 10 }];
  });
  return {
    posts: written, landed,
    polls: list(polls).flatMap((post) => {
      const said = answer?.[`poll_${post.id}`];
      return said ? [{ poll: post.id, shares: list(post.poll?.choices).map((_, index) => Number(said[`choice${index + 1}`]) || 0), votes: (Number(said.thousands_of_votes) || 1) * 1000, consensus: text(said.consensus, 240) }] : [];
    }),
  };
};
