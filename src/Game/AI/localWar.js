/*! Open Historia — wars as a small model tells them © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/Game/AI/localWar.test.js
//
// A war is entered in a ledger by a coded line (nativeWarLedger.js), and land
// war is fought by the game itself on battlefields, by orders written as coded
// lines (nativeFrontLedger.js) or given through a function call a local model
// is never offered (frontOrderFunction.js). Qwen3.5 9B, ordered to invade
// Paraguay, told of the declaration of war and wrote the line's own column
// names in the ledger: no war, no battlefield, nothing fought (2026-12-23).
//
// So a local model writes none of them. It is asked in plain fields, and the
// code here writes the lines:
//   before the skip   what a player's orders of the turn tell troops who are
//                     fighting already, so that the period is fought by them
//   after it          of every event, whether it begins, tells or ends a war,
//                     and between whom; what a player's orders tell troops who
//                     were not fighting yet; and what each enemy does about peace
// Import-free, so it is tested.

const text = (value, max = 300) => String(value ?? "").replace(/[~\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max).trim();
const list = (value) => (Array.isArray(value) ? value : []);
const fold = (value) => text(value, 1e4).toLowerCase();
const slug = (value) => fold(value).normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const same = (one, other) => fold(one) === fold(other);
const record = (properties, description) => ({ type: "object", ...(description ? { description } : {}), properties, required: Object.keys(properties), additionalProperties: false });

export const LOCAL_TROOPS_TASK = "localTroops";
export const LOCAL_WAR_TASK = "localWar";

const active = (war) => ["active", ""].includes(fold(war?.status));
const sidesOf = (war) => [list(war?.sideA), list(war?.sideB)].map((side) => side.map((name) => text(name, 80)).filter(Boolean));
const sideOf = (war, name) => sidesOf(war).findIndex((side) => side.some((member) => same(member, name)));
// The war two countries are fighting each other in.
export const warBetween = (wars, one, other) => list(wars).find((war) => active(war) && sideOf(war, one) >= 0 && sideOf(war, other) >= 0 && sideOf(war, one) !== sideOf(war, other)) ?? null;
export const enemiesOf = (wars, name) => [...new Set(list(wars).filter(active).flatMap((war) => { const mine = sideOf(war, name); return mine < 0 ? [] : sidesOf(war)[1 - mine]; }))];

// ---- What an order tells troops -------------------------------------------------------------

const NO_TROOPS = "nothing: it is no order to troops";
// As a person says it, and as the game's staff does (runtime/fronts/constants.js FRONT_ORDERS).
const COMMANDS = Object.freeze({
  "attack along the line": "advance", "mass troops, then attack fast": "blitz", "break through at one point": "spearhead", "go round their flank": "flank",
  "surround a place": "encircle", "storm a place": "assault", "hold the line": "hold", "dig in": "dig in", "pull back": "fall back", "leave the war zone and go home": "withdraw",
  "bring more troops, call up reservists": "reinforce", "land troops from the sea": "ship",
});
// What an order says to the enemy rather than to the troops: the terms it offers, or yes to the enemy's own.
const TALKS = Object.freeze({ "offer the enemy peace, each keeping what it holds": "as held", "offer the enemy peace, back to the old borders": "restored", "accept the peace the enemy offered": "accept" });
const ATTACKS = new Set(["advance", "blitz", "spearhead", "flank", "encircle", "assault"]);
const NEEDS_PLACE = new Set(["assault", "ship"]);
const STRETCHES = ["all", "north", "south", "east", "west", "centre", "northeast", "northwest", "southeast", "southwest"];

// `where`: the battlefields, or the countries, an order can be about.
const commandsSchema = (where, description, talks = false) => ({
  type: "array", minItems: 1, maxItems: 3, description: `What this order tells troops to do${description}. One entry for each different thing; "${NO_TROOPS}" alone where it is about anything else.`,
  items: record({
    command: { type: "string", enum: [NO_TROOPS, ...Object.keys(COMMANDS), ...(talks ? Object.keys(TALKS) : [])] },
    against: { type: "string", enum: where },
    stretch: { type: "string", enum: STRETCHES, description: "The part of the line it is about; all when it names none." },
    place: { type: "string", maxLength: 60, description: "The city or town it names to be taken, surrounded or landed at. Empty when it names none." },
    formations: { type: "integer", minimum: 0, maximum: 40, description: "For a landing, the number of divisions ordered aboard, or 0 if unspecified. For reinforcements, how many divisions. A call-up of reservists is 6 to 12." },
    ...(talks ? {
      demand: { type: "string", description: "Only the player's demand in a peace offer, quoted exactly from this order. Empty for other orders, concessions by the player or no demands." },
      region: { type: "string", description: "One region the enemy must cede to the player, copied from demand. Otherwise empty." },
      percent: { type: "number", minimum: 0, maximum: 10, description: "Annual reparations the enemy must pay the player, in percent. Zero unless explicit." },
      years: { type: "integer", minimum: 0, maximum: 20, description: "Years of these payments. Zero unless explicit." },
    } : {}),
  }),
});

const commandsOf = (answer) => list(answer).flatMap((entry) => {
  const order = COMMANDS[entry?.command];
  const place = text(entry?.place, 60);
  if (!order || (NEEDS_PLACE.has(order) && !place)) return [];
  return [{ order, against: text(entry.against, 90), sector: STRETCHES.includes(entry.stretch) ? entry.stretch : "all", place, count: Math.max(0, Math.round(Number(entry.formations) || 0)) }];
});
const objectiveOf = (command) => (command.order === "reinforce" ? String(command.count || 8) : command.place ? `city: ${command.place}` : "");

// Only keep additional terms copied from the actual order. A simultaneous
// request for peace cannot stand in for consent to a transfer or payment.
const demandedTerms = (said, order, player, war) => {
  const source = fold(text(order.text || order.rawInput || order.title, 700));
  const quote = fold(said.demand);
  const enemy = sidesOf(war)[1 - sideOf(war, player)][0];
  if (!said.region && !said.percent && !said.years) return quote && !source.includes(quote) ? null : {};
  if (!quote || !same(enemy, said.against)) return null;
  const terms = {};
  const region = text(said.region, 120);
  // The name must be in both texts. Surrounding verbs may differ in tense.
  const words = (value) => " " + fold(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
  if (region && words(quote).includes(words(region)) && words(source).includes(words(region))
      && !same(region, player) && !same(region, enemy)) terms.cessions = [{ region, to: player }];
  const { percent, years } = said;
  const rate = quote.match(/(?:^|[^\d.,])(\d+(?:[.,]\d+)?)\s*(?:%|percent\b|per cent\b|por ciento\b)/u);
  const duration = quote.match(/(?:^|[^\d.,])(\d+)\s*(?:years?|años?|ans?|anni|jahre[ns]?)\b/u);
  if (source.includes(quote) && percent >= 0.5 && percent <= 10 && years >= 1 && years <= 20 && Number.isInteger(years)
      && rate && Number(rate[1].replace(",", ".")) === percent && Number(duration?.[1]) === years) {
    terms.reparations = { payer: enemy, receiver: player, share: percent / 100, years };
  }
  if ((region && !terms.cessions) || ((percent || years) && !terms.reparations)) return null;
  return terms.cessions || terms.reparations ? terms : null;
};

// Orders to troops already on a battlefield, asked before the period is fought.
export const buildLocalTroopsRequest = (orders, { player = "", battlefields = [] } = {}) => {
  const fields = battlefields.map((field) => text(field?.name, 90)).filter(Boolean);
  return {
    tool: { name: "submit_troop_orders", description: "What the orders tell the troops.", schema: record(Object.fromEntries(orders.map((_, index) => [`order${index + 1}`, commandsSchema(fields, " on the battlefields")]))) },
    systemPrompt: [
      `You are the staff officer of ${text(player, 80)}, a country at war. Its government has given the orders below. Say what each tells the troops to do; add nothing it does not ask for.`,
      `[The battlefields]\n${battlefields.map((field) => `- ${text(field?.name, 90)}: ${list(field?.sides).map((side) => list(side).join(", ")).join(" against ")}${field?.line ? `. ${text(field.line, 500)}` : ""}`).join("\n")}`,
    ].join("\n\n"),
    userMessage: orders.map((order, index) => `order${index + 1}. ${text(order.text || order.rawInput || order.title, 900)}`).join("\n"),
  };
};

// Whether the player's side holds a place at the end of the period, as the
// battlefields have it (runtime/fronts/brief.js `holds`): by the town, or by a
// region of its name.
const holdsPlace = (battlefields, player, place) => list(battlefields).some((field) => {
  const side = list(field?.sides).findIndex((members) => list(members).some((name) => same(name, player)));
  const held = list(field?.brief?.holds)[side];
  return side >= 0 && [...list(held?.cities).map((city) => city?.name ?? city), ...list(held?.regions)].some((name) => same(name, place));
});

// What became of the places the orders were about: { said, untaken }. `said` a
// line for each, `untaken` the ids of orders whose place is not taken. A story
// told of the capture of a capital that the troops had only come near.
export const placesOrdered = (answer, orders, { player = "", battlefields = [] } = {}) => {
  const said = [];
  const untaken = [];
  orders.forEach((order, index) => {
    for (const { order: what, place } of commandsOf(answer?.[`order${index + 1}`])) {
      if (!place || !ATTACKS.has(what)) continue;
      const taken = holdsPlace(battlefields, player, place);
      if (!taken) untaken.push(order.id);
      said.push(taken ? `${place} IS TAKEN: ${text(player, 60)} holds it at the end of the period.` : `${place} IS NOT TAKEN: at the end of the period the enemy still holds it. No event may say that it fell.`);
    }
  });
  return { said: [...new Set(said)].join("\n"), untaken };
};

// { lines, ordered }: the lines the order function takes (battlefield~side~
// order~sector~date~objective), and the ids of the orders they came from.
export const readLocalTroops = (answer, orders, { player = "" } = {}) => {
  const ordered = [];
  const lines = orders.flatMap((order, index) => {
    const told = commandsOf(answer?.[`order${index + 1}`]).filter((command) => command.order !== "ship");
    if (told.length) ordered.push(order.id);
    return told.map((command) => [command.against, text(player, 80), command.order, command.sector, "", objectiveOf(command)].join("~"));
  });
  return { lines: [...new Set(lines)].join("\n"), ordered };
};

// ---- What the events tell of war ----------------------------------------------------------------

const NOTHING = "no war in it";
const BEGINS = "a war begins";
const FIGHTING = "fighting in a war";
const JOINS = "a country joins a war";
const CEASEFIRE = "a ceasefire";
const PEACE = "peace is made or offered";
const WARLIKE = [BEGINS, FIGHTING, JOINS, CEASEFIRE, PEACE];

const FIGHTS_ON = "fights on";
const ASKS = "asks for peace";
const ACCEPTS = "accepts the peace it was offered";
const REFUSES = "refuses the peace it was offered";

const WAR_WORDS = /\b(?:wars?|warfare|invad\w*|invasion|offensive|troops|army|armies|battle\w*|fighting|front(?:line)?|siege|ceasefire|armistice|bombard\w*|shell(?:ed|ing)|occup(?:y|ied|ation)|surrender\w*|mobili[sz]\w*|reservists?|brigades?|divisions?|attack(?:s|ed)?|declar\w+ of war|peace (?:talks|treaty|deal|offer))\b/i;

// Whether there is anything to ask: a war under way, or words of one. In
// another language than English the words are not known, so it is asked.
// An order that is the government's own to give its army, in words that are known.
export const isWarOrder = (order) => /\b(?:declar\w* war|invad\w*|attack|offensive|assault|storm|encircle|surround|besiege|mobili[sz]e|call up|reservists?|reinforce\w*|counter-?attack|advance on|march on|dig in|hold the line|withdraw|retreat|deploy|land troops)\b/i.test(`${order?.title} ${order?.text}`);

// What an order about peace is, for the request that writes its event: the
// answer to an offer is the enemy's to give in the next period, and a story told
// of its refusal before it had been read. "" for any other order.
export const peaceNoteOf = (order, { wars = [], player = "" } = {}) => {
  if (!enemiesOf(wars, player).length || !/\b(?:peace|armistice|ceasefire|cease-fire|truce)\b/i.test(`${order?.title} ${order?.text}`)) return "";
  return /\baccept\w*|\btake\b|\bagree/i.test(`${order?.title} ${order?.text}`)
    ? "The enemy's offer is accepted: tell the signing and the end of the fighting."
    : "Tell only that the offer was sent, by whom and how it was received at home. The enemy has NOT answered yet: neither a yes nor a no may be told.";
};

export const warToAskOf = ({ events = [], orders = [], wars = [], language = "" } = {}) =>
  list(wars).some(active) || (Boolean(language) && fold(language) !== "english")
  || [...events.map((event) => `${event?.title} ${event?.description}`), ...orders.map((order) => `${order?.title} ${order?.text}`)].some((said) => WAR_WORDS.test(said));

// `countries`: the names on the map the events may mean, the player's first.
// `enemies`: those the player fights already: [{ name, offered, figures }], where
// `offered` says the terms of an offer of the player's that waits.
export const buildLocalWarRequest = (events, { player = "", orders = [], countries = [], wars = [], enemies = [], language = "" } = {}) => {
  const names = [...new Set(countries.map((name) => text(name, 80)).filter(Boolean))];
  const side = (description) => ({ type: "array", minItems: 1, maxItems: 5, items: { type: "string", enum: names }, description });
  const others = names.filter((name) => !same(name, player));
  const under = list(wars).filter(active);
  return {
    tool: {
      name: "submit_war", description: "The wars in these events.",
      schema: record({
        ...Object.fromEntries(events.map((_, index) => [`event${index + 1}`, { anyOf: [
          record({ war: { type: "string", enum: [NOTHING] } }),
          record({ war: { type: "string", enum: WARLIKE }, one_side: side("Who began or attacks; or who joins, and beside whom."), other_side: side("Whom they fight.") }),
        ] }])),
        ...(others.length ? Object.fromEntries(orders.map((_, index) => [`order${index + 1}`, commandsSchema(others, " of the army, or to say to the enemy", enemiesOf(wars, player).length > 0)])) : {}),
        ...Object.fromEntries(enemies.map((enemy, index) => [`enemy${index + 1}`, record({
          peace: { type: "string", enum: enemy.offered ? [REFUSES, ACCEPTS] : [FIGHTS_ON, ASKS] },
          land: { type: "string", enum: ["each keeps what it holds", "the old borders"], description: "Whose the ground is under that peace." },
          pays: { type: "string", enum: ["nobody pays", `${text(enemy.name, 80)} pays`, `${text(player, 80)} pays`] },
          letter: { type: "string", maxLength: 600, description: `What the leader of ${text(enemy.name, 80)} writes to ${text(player, 80)} with it, in their own voice, two to four sentences.` },
        })])),
      }),
    },
    systemPrompt: [
      "You keep the war ledger of an alternate-history strategy game. You are given the events of one period, numbered. Say of each whether it tells of a war between countries.",
      `"${BEGINS}": war is declared, or one country's army invades another. "${FIGHTING}": armies of countries at war with each other fight. A border incident, a mobilisation, an exercise, a threat, unrest at home or talks about somebody else's war are "${NOTHING}".`,
      under.length ? `[Wars under way]\n${under.map((war) => `- ${text(war.title || war.id, 120)}: ${sidesOf(war).map((members) => members.join(", ")).join(" against ")}`).join("\n")}` : "No war is under way yet.",
      orders.length ? `The government of ${text(player, 80)} gave the numbered orders. Say what each tells its army to do.` : "",
      enemies.length ? `[The enemies of ${text(player, 80)}]\n${enemies.map((enemy, index) => `enemy${index + 1}. ${text(enemy.name, 80)}. ${text(enemy.figures, 700)}${enemy.offered ? ` ${text(player, 80)} has offered it peace: ${text(enemy.offered, 300)}` : ""}`).join("\n")}\nA government asks for peace, or takes it, when it has lost much ground, its capital is near falling or its people are weary of the war; one that holds its own fights on, and one offered less than it could win refuses.` : "",
      language && fold(language) !== "english" ? `Write letters in ${text(language, 40)}.` : "",
    ].filter(Boolean).join("\n\n"),
    userMessage: [
      events.map((event, index) => `event${index + 1}. ${text(event?.date, 20)} ${text(event?.title, 200)}\n${text(event?.description, 420)}`).join("\n\n"),
      orders.length ? `[Orders]\n${orders.map((order, index) => `order${index + 1}. ${text(order.text || order.rawInput || order.title, 700)}`).join("\n")}` : "",
    ].filter(Boolean).join("\n\n"),
  };
};

// Whether an event names a country: by its name, by how that begins ("Haitian"),
// or by its initials ("US", "UK").
const isNamed = (event, country) => {
  const plain = (value) => ` ${fold(value).replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const told = plain(`${event?.title ?? ""} ${String(event?.description ?? "").slice(0, 4000)}`);
  const name = plain(country).trim();
  const initials = name.split(" ").filter((word) => !["of", "the", "and"].includes(word)).map((word) => word[0]).join("");
  return Boolean(name) && (told.includes(` ${name.includes(" ") ? name : name.slice(0, Math.max(4, name.length - 2))}`) || (initials.length > 1 && told.includes(` ${initials} `)));
};

const CHEAP = 2;
// What the answer says, as the skip's own fields have it: { warUpdates,
// frontOrders, peaceTreaties, outreach, marks }. `marks`: for each event that
// tells of a war, { index, warId, combatants }. `battlefields`: those open, whose
// names an order against the same enemy uses. The events are numbered as given.
export const readLocalWar = (answer, events, { player = "", orders = [], wars = [], enemies = [], crossings = [], battlefields = [], date = "", language = "" } = {}) => {
  const ledger = list(wars).filter(active).map((war) => ({ ...war, sideA: [...list(war.sideA)], sideB: [...list(war.sideB)] }));
  const updates = [];
  const treaties = [];
  const marks = [];
  const begun = new Map();
  const starts = [];
  // Whom the player's orders send an army against: the war with them is one the player began.
  const attacked = new Set(orders.flatMap((_, index) => commandsOf(answer?.[`order${index + 1}`]).filter((command) => ATTACKS.has(command.order) || command.order === "ship").map((command) => fold(command.against))));
  const names = (value) => [...new Set(list(value).map((name) => text(name, 80)).filter(Boolean))];
  events.forEach((event, index) => {
    const said = answer?.[`event${index + 1}`];
    if (!WARLIKE.includes(said?.war)) return;
    let one = names(said.one_side);
    let other = names(said.other_side).filter((name) => !one.some((member) => same(member, name)));
    // Nobody is put at war by an event that does not name them: a gang's attack in
    // Port-au-Prince became a war of five countries on Haiti (2026-12-23). In
    // another language a country may go by a name not known here: then only
    // where the event names one of them by the name that is. (Of a war on record,
    // those who are in it need no naming.)
    const told = (name) => same(name, player) || isNamed(event, name) || (said.war !== BEGINS && ledger.some((war) => sideOf(war, name) >= 0));
    if (!language || fold(language) === "english" || [...one, ...other].some((name) => isNamed(event, name))) [one, other] = [one.filter(told), other.filter(told)];
    if (!one.length || !other.length) return;
    if (other.some((name) => same(name, player)) && one.some((name) => attacked.has(fold(name)))) [one, other] = [other, one];
    const known = one.flatMap((a) => other.map((b) => warBetween(ledger, a, b))).find(Boolean);
    const playerIn = [...one, ...other].some((name) => same(name, player));
    if (said.war === PEACE || said.war === CEASEFIRE) {
      if (!known) return;
      marks.push({ index, warId: known.id, combatants: [] });
      // A person's war ends by that person's peace, which their order offers (`proposals`, below) and no event makes.
      if (playerIn) return;
      if (said.war === PEACE) treaties.push(`${one[0]} | ${other[0]} | as held; none`);
      else updates.push(`${known.id}~ceasefire~~~${index + 1}~${text(event?.title, 120)}`);
      return;
    }
    if (known) {
      const joining = [...one, ...other].filter((name) => sideOf(known, name) < 0);
      if (said.war === JOINS) for (const name of joining) {
        const mates = one.some((member) => same(member, name)) ? one : other;
        const mate = mates.map((member) => sideOf(known, member)).find((side) => side >= 0) ?? 1 - sideOf(known, (mates === one ? other : one)[0]);
        updates.push(`${known.id}~${mate === 0 ? "join-a" : "join-b"}~${name}~~${index + 1}~${text(event?.title, 120)}`);
        (mate === 0 ? known.sideA : known.sideB).push(name);
      }
      marks.push({ index, warId: known.id, combatants: [...one, ...other].filter((name) => sideOf(known, name) >= 0) });
      return;
    }
    // Fighting with no war on record begins one only where the player is in it:
    // elsewhere it is news of a war this game never opened.
    if (said.war === JOINS || (said.war === FIGHTING && !playerIn)) return;
    const war = { id: `war-${slug(one[0])}-${slug(other[0])}-${text(event?.date || date, 20).split("-").at(-3) || "0"}`, status: "active", sideA: [...one], sideB: [...other], title: `${one[0]}–${other[0]} War` };
    ledger.push(war);
    begun.set(war.id, index);
    starts.push({ index, sideA: [...one], sideB: [...other] });
    updates.push(`${war.id}~start~${one.join(",")}~${other.join(",")}~${index + 1}~Title: ${war.title}; ${text(event?.title, 160)}`);
    marks.push({ index, warId: war.id, combatants: [...one, ...other] });
  });

  const front = [];
  // A claim can end in a real invasion. Require the independent war ledger
  // to start the same war at the same public event, in the same direction.
  for (const { index, sideA, sideB } of starts) {
    const [attacker] = sideA;
    const [defender] = sideB;
    const event = events[index];
    if ([...sideA, ...sideB].some((name) => same(name, player))) continue;
    if (!isNamed(event, attacker) || !isNamed(event, defender)) continue;
    if (!crossings.some((entry) => entry.crossing && entry.plan?.kind === "claim" && same(entry.country, attacker)
        && same(entry.plan.against, defender) && same(entry.title, event.title) && entry.date === event.date)) continue;
    front.push([`border: ${attacker} / ${defender}`, attacker, "advance", "all", String(index + 1), "", "", "major"].join("~"));
  }
  // Peace the player's orders offer an enemy, or take: { warId, from, terms } and the enemy's name.
  const proposals = [];
  const accepts = [];
  orders.forEach((order, orderIndex) => {
    const at = events.findIndex((event) => list(event?.impacts?.actionIds).includes(order.id));
    for (const said of list(answer?.[`order${orderIndex + 1}`])) {
      const talk = TALKS[said?.command];
      const war = talk ? warBetween(wars, player, said.against) : null;
      if (!war) continue;
      if (talk === "accept") accepts.push(text(said.against, 80));
      else if (!proposals.some((entry) => entry.warId === war.id)) {
        const extras = demandedTerms(said, order, player, war);
        if (extras) proposals.push({ warId: war.id, from: player, terms: { territory: talk, ...extras } });
      }
    }
    if (at < 0) return;
    for (const command of commandsOf(answer?.[`order${orderIndex + 1}`])) {
      const enemy = command.against;
      // The voyage begins before a front exists. The transport engine checks
      // the destination and opens the front on arrival, even in peacetime.
      if (command.order === "ship") {
        front.push([`${player}–${command.place}`, player, "ship", "", String(at + 1), objectiveOf(command), "", "", "", command.count || ""].join("~"));
        continue;
      }
      const war = warBetween(ledger, player, enemy);
      const open = list(battlefields).find((field) => list(field?.sides).some((side) => list(side).some((name) => same(name, player))) && list(field?.sides).some((side) => list(side).some((name) => same(name, enemy))));
      const attack = ATTACKS.has(command.order);
      // Defending or calling up in peace is done at home; an attack across a border at peace is an invasion.
      const field = open?.name ? text(open.name, 90) : war ? `${text(sidesOf(war)[0][0], 40)}-${text(sidesOf(war)[1][0], 40)} Front` : attack ? `border: ${player} / ${enemy}` : `home: ${player}`;
      if (field.startsWith("home:") && !["reinforce", "hold", "dig in"].includes(command.order)) continue;
      const objective = field.startsWith("home:") && command.order !== "reinforce" ? `country: ${enemy}` : objectiveOf(command);
      // An order given before the war it is for began waits for the war: for the
      // next event that carries one of the player's, since only such a one may order their troops.
      const later = !open?.name && war && at < (begun.get(war.id) ?? 0)
        ? events.findIndex((event, index) => index >= begun.get(war.id) && list(event?.impacts?.actionIds).some((id) => orders.some((other) => other.id === id))) : -1;
      const from = later >= 0 ? later : at;
      front.push([field, player, command.order, command.sector, String(from + 1), objective, "", attack ? "major" : ""].join("~"));
    }
  });

  const declines = [];
  const outreach = enemies.flatMap((enemy, index) => {
    const said = answer?.[`enemy${index + 1}`];
    const territory = said?.land === "the old borders" ? "restored" : "as held";
    // The offer's own terms hold (peaceTerms.js treatyFromSkip); the leader says yes or no in a letter.
    if (enemy.offered) {
      if (said?.peace === ACCEPTS) treaties.push(`${player} | ${enemy.name} | ${territory}; none`);
      else if (said?.peace === REFUSES) declines.push(text(enemy.name, 80));
      return text(said?.letter).length < 20 ? [] : [{ title: `${text(enemy.name, 60)} answers the peace offer`, countries: [enemy.name], speaker: enemy.name, openingMessage: text(said.letter, 600), to: "", linkedEventId: "" }];
    }
    if (said?.peace !== ASKS || text(said.letter).length < 20) return [];
    // Both ask for peace at once, the player by an order: the enemy takes the player's terms.
    if (proposals.some((entry) => entry.warId === warBetween(wars, player, enemy.name)?.id && !entry.terms.cessions && !entry.terms.reparations)) {
      treaties.push(`${player} | ${enemy.name} | ${territory}; none`);
      return [{ title: `${text(enemy.name, 60)} answers the peace offer`, countries: [enemy.name], speaker: enemy.name, openingMessage: text(said.letter, 600), to: "", linkedEventId: "" }];
    }
    const payer = same(said.pays, `${enemy.name} pays`) ? enemy.name : same(said.pays, `${player} pays`) ? player : "";
    return [{
      title: `Peace offer from ${text(enemy.name, 60)}`, countries: [enemy.name], speaker: enemy.name, openingMessage: text(said.letter, 600), to: "", linkedEventId: "",
      peaceOffer: { territory, reparationsPayer: payer, reparationsPercent: payer ? CHEAP : 0, reparationsYears: payer ? 5 : 0, moreTerms: "" },
    }];
  });
  return { warUpdates: updates.join("\n"), frontOrders: [...new Set(front)].join("\n"), peaceTreaties: treaties.join("\n"), outreach, marks, starts, proposals, accepts, declines };
};
