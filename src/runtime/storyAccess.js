/*! Orbis — credentials and protected routes in a life, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/storyAccess.test.js
import { compareGameDates, isGameDate } from "./gameDates.js";
import { publicRecord, publicText } from "./recordVisibility.js";

export const BARRIERS_MOST = 32;
const list = value => Array.isArray(value) ? value : [];
const clean = value => typeof value === "string" ? publicText(value).normalize("NFKC").replace(/\s+/gu, " ").trim() : "";
const fold = value => clean(value).toLowerCase().replace(/’/gu, "'");
const plain = value => fold(value).replace(/[^\p{L}\p{N}\p{M}]+/gu, " ").trim();
const names = (body, name) => Boolean(name) && (" " + plain(body) + " ").includes(" " + plain(name) + " ");
const dateOf = event => event?.date || event?.point?.date;

// Each route has one set of requirements. A condition is an affirmative
// observation ("the fan is stopped"), separate from custody of a pass.
export function storyBarriers(raw) {
  const seen = new Set(), result = [];
  for (const one of list(raw).filter(publicRecord)) {
    const place = clean(one.place).slice(0, 80);
    if (!plain(place) || seen.has(plain(place))) continue;
    const row = { place };
    for (const field of ["item", "holder", "condition"]) {
      const text = clean(one[field]).slice(0, field === "condition" ? 180 : 80);
      if (plain(text)) row[field] = text;
    }
    seen.add(plain(place));
    result.push(row);
    if (result.length === BARRIERS_MOST) break;
  }
  return result;
}

const credential = /\b(?:key|keycard|pass|passcard|badge|password|passcode|code|combination|token|clearance)\b/u;
const lock = /\b(?:locked|sealed|guarded|restricted|forbidden|off limits|secured)\b/u;
const uncertain = /\b(?:if|unless|would|will|cannot|could|might|may|should|no|never|not|want|wish|hope|plan|dream|imagine|think|remember|recall|ask|asks|try|tries|refuse|refuses|unable|fail|fails)\b|n't\b|[?？]/u;
const offered = /\b(?:offers?|promises?|proposes?|suggests?|claims?|says?|requests?|mentions?)\b/u;
const search = /\b(?:search|investigate|look for|look under|look in|retrieve|recover|take|pick up|collect)\b/u;
const leave = /\b(?:you|i|we) (?:walk away|turn (?:and walk )?away|head (?:home|back|away)|go (?:home|away)|leave(?! (?:a|an|the) (?:\w+ ){0,3}(?:behind|on|under|with))|exit|walk out|step (?:away|out)|depart|return home)\b/u;
const giveBack = /\b(?:you|i|we) (?:give|gave|return|returned|hand|handed|pass|drop|discard|lose|lost|leave|left|slide|slip|push|throw|put back)\b|\b(?:takes?|took|gets?)\b.*\bback\b|\b(?:is|was) (?:returned|given back|left behind|taken back|lost)\b/u;
const handover = /\b(?:hands?|handed|gives?|gave|lent|lends?|loans?|passes?|passed|issues?|issued|entrusts?|returns?|returned|puts?|places?|slips?) (?:you\b|[^,]{1,100}\b(?:to you|into your|in your)\b)/u;
const receives = /\byou (?:receive|received|borrow|collect|get|got|accept)\b[^,]{1,100}\bfrom\b/u;
const found = /\byou (?:find|found|discover|uncover|recover|retrieve|pick up|collect|take)\b/u;
const possession = /\b(?:hold|holds|held|have|has|had|own(?:s|ed)?|possess(?:es|ed)?|carry|carries|carrying|grips?|clutches|wears?|uses?|used|turns?|pulls?|takes?|took|pockets?|keeps?|picks? up|finds?|found|borrows?|shows?|gives?|hands?|passes?|lends?|knows?|whispers?|reveals?|tells?|receive[sd]?|in (?:your|her|his|their) (?:hand|palm|pocket|bag)|yours?|with)\b/u;
const gift = /\b(?:to keep|permanently|as a gift|for good)\b/iu;
// Bind the verb to the named barrier. A locker opened beside the gate
// must not count as opening the gate itself.
function crossing(one, body) {
  const text = (" " + plain(body) + " ").replaceAll(" " + plain(one.place) + " ", " # ");
  return / (?:enter(?:s|ed)?|unlock(?:s|ed)?|open(?:s|ed)?|bypass(?:es|ed)?|cross(?:es|ed)?|descend(?:s|ed)?|(?:are|were|stand|go|step|walk|slip|get|climb|pass|move|head|lets? you|escorts? you|admits? you|leads? you|takes? you) (?:now )?(?:inside|into|through|past|down)|(?:gain|grants? you) (?:entry|access) to) (?:(?:the|a|an|locked|sealed|guarded|restricted|forbidden) ){0,3}# /u.test(text)
    || / # (?:door |gate |lock )?(?:opens|swings open|gives way|is (?:now )?(?:open|unlocked|unsealed)) /u.test(text);
}

// Dialogue and intentions are not observations. An action in a speaker's
// line is distinct from their claim that somebody else gave you a pass.
const statements = text => (fold(text).replace(/“[^”]*”|"[^"]*"|«[^»]*»|\{[^}]*\}/gu, " ")
  .replace(/,\s*(?:but|and so|so|then)\s+|\band (?:then )?(?=(?:you |we |enter |unlock |open ))/gu, ";")
  .match(/[^.!?。！？;]+[.!?。！？;]*/gu) || []).filter(line => !uncertain.test(line));
const acting = text => [...clean(text).matchAll(/\*([^*]+)\*/gu)].map(match => match[1]);
function records(page) {
  const lines = list(page?.lines).filter(publicRecord);
  const text = page?.text || page?.story;
  const all = text && !list(page?.lines).some(line => line?.says === text) ? [{ says: text }, ...lines] : lines;
  return all.flatMap(line => {
    const actions = line.who || line.me ? acting(line.says) : [line.says];
    const speaker = line.me ? "I" : line.who;
    const says = action => speaker ? speaker + " " + action.trim().replace(/^(?:I|he|she|they) /iu, "") : action;
    return actions.flatMap(action => statements(says(action))
      .map(body => ({ body, me: line.me })));
  });
}

// Never promote the writer's own outline, a plan outcome, or the hidden
// truth to a source. Match only the visible portion of this story beat.
function script(life, event) {
  const point = event?.point || list(life?.story).find(one => one?.id && (event.id === "story-" + one.id
    || event.id === one.id || (one.date === event.date && one.seen && clean(event.told).includes(one.seen))));
  if (point) {
    if (!publicRecord(point) || (point.date && compareGameDates(point.date, dateOf(event)) > 0)) return "";
    return fold([point.sight || point.seen, point.opens].filter(Boolean).join(" "));
  }
  return /^s\d+$/u.test(event?.of) ? fold(event.told).split("what comes of it:")[0] : "";
}

// An older scenario may only say that a door is locked. Protect an
// explicitly linked credential there, without inventing a rule for all
// doors in the game or refusing the author's own method of entry.
function implied(source, body) {
  if (!source || !lock.test(source) || !credential.test(body)) return [];
  const barriers = [];
  const protect = (place, key) => {
    if (place.length >= 4 && names(source, place) && !names(source, key)) {
      barriers.push({ place, item: place + " " + key, implicit: true });
    }
  };
  const linked = /\b(key|keycard|password|passcode|code|badge|pass|combination) (?:to|for|of) (?:the )?((?:[\p{L}-]+ ){0,3}[\p{L}-]+)/gu;
  for (const [, key, target] of body.matchAll(linked)) {
    const words = target.split(" ");
    while (words.length && !names(source, words.join(" "))) words.pop();
    protect(words.join(" "), key);
  }
  for (const [, place, key] of body.matchAll(/\b([\p{L}-]{4,}) (key|keycard|password|passcode|badge|pass|combination)\b/gu)) {
    protect(place, key);
  }
  return barriers;
}

const route = (one, body) => names(body, one.place);
const item = (one, body) => names(body, one.item);
const active = state => Boolean(state.owns || state.loan);
const allowed = (one, state) => (!one.condition || state.met) && (one.item ? active(state) : one.holder ? state.loan : state.met);
const close = state => { state.loan = false; state.met = false; };
const denied = one => "Keep " + one.place + " protected. No established handover or authorized way through. Leave the route closed and invent no credential.";

// Seeing someone else's name in the sentence is insufficient. The
// custodian must be the subject of a handoff or the source of a receipt.
function delivered(body, holder) {
  if (!holder) return false;
  const give = handover.exec(body);
  if (give && (" " + plain(body.slice(0, give.index))).endsWith(" " + plain(holder))) return true;
  const take = receives.exec(body);
  return Boolean(take && (plain(body.slice(take.index + take[0].length)) + " ").startsWith(plain(holder) + " "));
}

function inspect(one, state, page, source, checking = false) {
  const lines = records(page);
  const focus = [page.told, page.plan, page.goes, source, ...lines.map(line => line.body)].join(" ");
  const nearby = route(one, focus) || item(one, focus);
  const short = fold(one.item).match(credential)?.[0];
  const known = state.source;
  const supplied = statements(source);
  const scripted = supplied.some(line => crossing(one, line));
  if (one.condition && supplied.some(line => names(line, one.condition))) state.met = true;
  let searched = statements(page.plan).some(line => search.test(line));
  // A handover may occupy several sentences. Keep an explicit holder,
  // their offered item and the player's receipt together only within
  // this action. An offer alone grants nothing.
  let presented = 0, extended = false;
  for (const { body, me } of lines) {
    const place = route(one, body);
    const linked = body.replaceAll(plain(one.place), "#");
    const related = /# (?:key|keycard|pass|badge|password|code|combination)|\b(?:key|keycard|pass|badge|password|code|combination) (?:to|for|of) (?:the )?#/u.test(linked);
    const alias = short && names(body, short) && (related || /\b(?:a|the|your|my|his|her|their) (?:key|badge|pass|code|keycard|password)\b(?! (?:to|for|of) )/u.test(body));
    const object = item(one, body) || (nearby && alias);
    const holder = known && names(body, known);
    if (leave.test(body)) close(state);
    if (active(state) && giveBack.test(body) && (object || /\b(?:it|the pass|the key|the badge)\b/u.test(body))) {
      state.owns = false;
      close(state);
      continue;
    }
    if (me) {
      searched ||= search.test(body);
      continue;
    }
    if (presented) {
      const taking = /\byou (?:take|receive|accept|pick up)\b/u.test(body);
      const same = object || /\byou (?:take|receive|accept|pick up) it\b/u.test(body)
        || /^(?:badge|pass|keycard)$/u.test(short) && /\b(?:the|this) (?:small |plastic )*card\b/u.test(body);
      if (taking && extended && same && !/\bfrom\b/u.test(body)) {
        state.loan = true;
        presented = 0;
      } else if ((holder || /^\s*(?:he|she|they)\b/u.test(body))
        && /\b(?:offers?|hands? it over|holds? (?:it )?out|extends? (?:it|his hand|her hand|their hand))\b/u.test(body)) {
        extended = true;
      } else if (/\b(?:takes?|hands?|gives?|drops?|pockets?|walks? away|leaves?|snatches?)\b/u.test(body)) presented = 0;
      if (presented) presented--;
    }
    if (holder && object && /\b(?:holds?|holding|presents?|extends?|offers?|holding out)\b/u.test(body)
      && plain(body).replace(/^(?:the|a|an) /u, "").startsWith(plain(known).replace(/^(?:the|a|an) /u, "") + " ")) {
      presented = 3;
      extended = /\b(?:presents?|extends?|offers?|holds? out|holding out)\b/u.test(body);
    }
    if (offered.test(body)) continue;
    if (one.condition && names(body, one.condition) && (!checking || searched)) state.met = true;
    const discovery = !known && found.test(body) && (searched || supplied.some(line => item(one, line)));
    if (object && (discovery || delivered(body, known))) {
      if (gift.test(body)) state.owns = true;
      else state.loan = true;
    }
    if (!one.item && holder && place && /\b(?:lets? you|escorts? you|grants? you access|admits? you)\b/u.test(body)) state.loan = true;
    if (!checking) continue;
    if (place && !one.implicit && crossing(one, body) && !scripted && !allowed(one, state)) return denied(one);
    if (!(object || (place && related)) || (!possession.test(body) && !handover.test(body))) continue;
    if (object && active(state)) continue;
    if (holder && !/\byou(?:r)?\b/u.test(body)) continue;
    if (supplied.some(line => item(one, line) && plain(line) === plain(body))) continue;
    return denied(one);
  }
  return "";
}

// Reconstruct from what was actually shown, including a return made in
// a stepped exchange. Replaying a shorter diary automatically undoes it.
function stateAt(life, person, one, date, prior) {
  const owns = list(person?.setupFacts?.inventory).some(value => item(one, value));
  const pages = [...list(person?.diary), ...list(prior)].filter(page => publicRecord(page)
    && isGameDate(page.date) && compareGameDates(page.date, date) <= 0);
  // Without a named source a previous, witnessed owner may lend the item.
  // A note with no source or a future account cannot authorize itself.
  const owner = !one.holder && list(person?.facts).find(fact => publicRecord(fact) && fact.kind === "owner"
    && item(one, fact.of) && fact.by && fact.by !== person?.name && fact.origin?.page
    && (!fact.since || compareGameDates(fact.since, date) <= 0));
  const state = { owns, source: one.holder, loan: false, met: false };
  let last = date;
  for (const page of pages.sort((a, b) => compareGameDates(a.date, b.date))) {
    if (page.date !== last) close(state);
    last = page.date;
    if (owner && page.id === owner.origin.page && records(page).some(({ body, me }) =>
      !me && item(one, body) && names(body, owner.by) && possession.test(body))) state.source = owner.by;
    if (!state.owns && page.date !== date && !gift.test(page.text) && !list(page.lines).some(line => gift.test(line?.says))) continue;
    inspect(one, state, page, script(life, page));
  }
  if (last !== date) close(state);
  return state;
}

export function accessConflict(life, person, event, words = event?.text, prior = []) {
  const date = dateOf(event);
  if (!words || !isGameDate(date)) return "";
  const body = fold(Array.isArray(words) ? words.filter(publicRecord).map(line => line.says).join(" ") : words);
  const configured = storyBarriers(life?.barriers);
  if (!configured.length && !credential.test(body)) return "";
  const source = script(life, event);
  const barriers = [...configured, ...implied(source, body).filter(row => !configured.some(one => route(one, row.place)))];
  const plan = event.plan?.text || event.plan || (/^p\d+$/u.test(event.of) ? clean(event.told).split(/what comes of it:/iu)[0] : "");
  const page = { date, told: event.told || event.text, goes: event.goes, plan,
    ...(Array.isArray(words) ? { lines: words } : { text: words }) };
  for (const one of barriers) {
    if (!route(one, body) && !item(one, body) && !(credential.test(body) && route(one, [page.told, source].join(" ")))) continue;
    const state = stateAt(life, person, one, date, prior);
    const granted = /^s\d+$/u.test(event.of || "") && state.source && statements(event.told)
      .some(line => item(one, line) && delivered(line, state.source));
    const before = active(state);
    const problem = inspect(one, state, page, source, true);
    if (granted && !before && !active(state) && !giveBack.test(body)) {
      return "Show the scheduled handover in one sentence. Use the exact names: " + state.source + " hands you the " + one.item + ".";
    }
    if (problem) return problem;
  }
  return "";
}

export function accessGuide(life, person, date, focus = "", prior = []) {
  if (!isGameDate(date)) return "";
  return storyBarriers(life?.barriers).filter(one => route(one, focus) || item(one, focus)).map(one => {
    const state = stateAt(life, person, one, date, prior);
    const status = allowed(one, state) ? "The route is available for this visit." : "This route remains blocked.";
    return [
      one.place + ". " + status,
      one.item && (active(state) ? "Already held: " : "Needed, do not invent: ") + one.item + ".",
      state.source && !active(state) && "Authorized source: " + state.source + (one.item ? ". Require a witnessed handover." : ". Require an escort."),
      one.condition && (state.met ? "Established: " : "Required: ") + one.condition + ".",
      one.item && "When an authorized transfer happens here, name both the giver and " + one.item + " in the same action. Use the exact names. Show the return explicitly too.",
      "A temporary grant ends on departure or return. A request or instruction grants nothing.",
    ].filter(Boolean).join(" ");
  }).join("\n");
}

// A one-visit instruction is never a standing permission. Temporary
// custody is reconstructed above, so a fresh model note cannot extend it.
export function accessFacts(life, person, date) {
  if (!list(person?.facts).length || !isGameDate(date)) return person;
  const configured = storyBarriers(life?.barriers);
  if (!configured.length && !list(life?.story).length) return person;
  const facts = person.facts.filter(fact => {
    if (!publicRecord(fact) || fact.revoked || ["name", "promise"].includes(fact.kind)) return true;
    const body = fold([fact.of, fact.is].join(" "));
    const page = credential.test(body) && list(person.diary).find(entry => publicRecord(entry) && (fact.origin?.page
      ? entry.id === fact.origin.page : fact.since === entry.date && entry.kind === "story" && credential.test(fold(entry.text))));
    const extra = page ? implied(script(life, page), body).filter(row => !configured.some(one => route(one, row.place))) : [];
    for (const one of [...configured, ...extra]) {
      const object = item(one, body) || (route(one, body) && credential.test(body));
      if (fact.kind === "permission" && (object || route(one, body))) return false;
      if (!object) continue;
      if (fact.kind !== "owner" && !possession.test(body) && !/\b(?:permission|access|standing guard)\b/u.test(body)) continue;
      const state = stateAt(life, person, one, date);
      const owner = fact.kind === "owner" && state.source && fold(fact.by) === fold(state.source);
      if (owner && (!fact.to || (state.loan && fact.to === person.name))) continue;
      if (!state.owns || (fact.kind === "owner" && (fact.by !== person.name || fact.to))) return false;
    }
    return true;
  });
  return facts.length === person.facts.length ? person : { ...person, facts };
}
