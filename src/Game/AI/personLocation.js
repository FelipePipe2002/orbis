/*! Orbis — where a diary page takes the player, AGPL-3.0-or-later (see LICENSE). */
import { meetingKey } from "../../runtime/week.js";

// A word in the gazetteer can also be an animal, somebody's surname or the
// name of a meeting. Start with a journey the *player* made. Never send stray
// names from a story to the model to have coordinates invented for them.
const clean = value => typeof value === "string" ? value.trim().replace(/\s+/gu, " ") : "";
const key = value => clean(value).normalize("NFC").toLowerCase();
const lines = value => String(value || "")
  .replace(/"[^"]*"|“[^”]*”|«[^»]*»|「[^」]*」|‘[^’]*’|(?:^|\s)'[^'\n]*'(?=\s|$)/gu, " ")
  .split(/(?<=[.!?…。！？؟؛;।\n])/u)
  .filter(line => !/[?？؟]\s*$/u.test(line))
  .map(line => clean(line.replace(/[.!…。！؛;।\n]+\s*$/u, ""))
    .replace(/^(?:(?:a little |hours? |days? )?later|finally|at last|then|now|afterwards|that evening|the next morning|más tarde|al fin|enfin|dann),?\s+/iu, ""))
  .filter(Boolean);

// Whole clauses only: a planned trip, a memory, a question and somebody
// else's arrival must not teleport the reader. These phrases establish
// movement; the place itself still has to be on this campaign's map.
const arrivals = [
  /^(?:you|we|i)\s+(?:(?:finally|eventually|at last|just|now|have)\s+)*(?:(?:arrived?|land(?:ed)?) (?:back )?(?:in|at)|(?:return(?:ed)?|come back|came back|get back|got back|travel(?:led|ed)?|moved?|go|went|drive|drove|ride|rode|walk(?:ed)?|fly|flew|sail(?:ed)?|get|got) to|(?:walk|step|drive|ride) into|reach(?:ed)?|enter(?:ed)?)\s+(.+)$/iu,
  /^(?:(?:your|our|my) (?:train|plane|bus|ship) (?:arrives?|arrived|lands?|pulls) (?:in|into|at)|(?:you|we|i) (?:get|got|step) off the (?:train|plane|bus|ship) (?:in|at)) (.+)$/iu,
  /^(?:(?:tú|yo|ustedes|nosotros|usted|você|eu|nós|tu|io|vous|je|nous)\s+)?(?:llegas?|llegamos|llegué|regresas?|vuelves|chega|chego|chegamos|cheguei|arrivi|arrivo|arrivez|arrivons|arrives|rentrez)\s+(?:a|à|en|em|na|no|in|au|para)\s+(.+)$/iu,
  /^(?:j['’]arrive|vous êtes arrivée?s?|tu es arrivée?)\s+à\s+(.+)$/iu,
  /^(?:du kommst|sie kommen|ich komme|wir kommen) in (.+) an$/iu,
  /^(?:ты|вы|ти|ви|я)\s+(?:прибываешь|прибываете|прибываю|прибыли|приїжджаєш|прибуваєте|прибули)\s+(?:в|у|до)\s+(.+)$/iu,
  /^(?:أنت )?(?:تصل|وصلت|تعود) إلى (.+)$/u,
  /^(?:आप|तुम|मैं|हम) (.+?) पहुँच(?:ते|ती|ता|े|ी) (?:हैं|हूँ|है|हो)$/u,
  /^(?:你|您|我)?(?:终于|終於)?(?:抵达|抵達|来到|來到|到达|到達)(.+)$/u,
  /^(?:あなたは|私は)?(.+?)(?:に|へ)到着(?:します|しました|した|する)$/u,
];
const start = /^(?:(?:i|you|we) (?:am|are|start|begin|wake up|wake|stand|sit|live|find (?:myself|yourself))|i['’]m|you['’]re|(?:the |my )?(?:scene|story|opening|game) (?:opens|starts|begins))\s+(?:in|at|near|outside)\s+(.+)$/iu;
const departure = /^(?:i|you|we) (?:leave|left|depart|departed|set out|head) (?:.{1,80} )?(?:for|towards?|to) (.+)$/iu;
const readTown = raw => {
  const [place, rest = ""] = clean(raw).split(/[,،，]/u);
  const [town] = place.split(/\s+(?:and|where|when|after|before|by|on|at|with|for|as|from|y|donde|et|où|und|e|و)\s+/iu);
  const country = /^(?:and|where|when|but|as|with|y|donde|et|où|und|e|و)\s/iu.test(rest.trim())
    ? "" : rest.trim().split(/\s+(?:and|y|et|und|e|و)\s+/iu)[0];
  return { name: town.trim(), country };
};

const destinations = (text, opening, hint) => {
  const found = [];
  for (const line of lines(text)) {
    let said;
    for (const pattern of arrivals) {
      said = line.match(pattern)?.[1];
      if (said) break;
    }
    if (!said && opening) {
      const scene = line.match(start)?.[1] || line.match(/^(?:in|at|near|outside|location:|setting:|estoy en|je suis à|estou em)\s+(.+)$/iu)?.[1];
      if (scene) said = scene.split(/\s+(?:near|outside|in the town of)\s+/iu).at(-1);
    }
    if (!said) {
      // Leaving for a town is not yet arriving there. The end-of-period
      // location can confirm a journey, never supply one on its own.
      const toward = line.match(departure)?.[1];
      if (toward && key(readTown(toward).name) === key(hint.name)) said = toward;
    }
    if (said) found.push(readTown(said));
  }
  return found;
};

export const journeyIn = (text, where) => destinations(text, false, readTown(where)).length > 0;
export const arrivesAt = (text, town) => Boolean(town) && destinations(text, false, {})
  .some(place => key(place.name) === key(readTown(town).name));

// A dated heading may be the only location supplied by the player.
// Keep its qualifier even for a fictional place absent from the atlas.
const headingOf = opening => lines(opening)[0]?.replace(/^.*\d.*?\s+[—–-]\s+/u, "");
export const openingPlace = opening => {
  if (!opening) return null;
  const first = destinations(opening, true, {}).at(0);
  if (first) {
    const parts = first.name.split(/\s+in\s+/iu);
    return !first.country && parts.length === 2 ? { name: parts[0], country: parts[1] } : first;
  }
  const heading = headingOf(opening);
  if (!heading || !/^[\p{L}\p{M}’' -]+(?:[,،，]\s*[\p{L}\p{M}’' -]+)?$/u.test(heading)) return null;
  const [name, country] = heading.split(/[,،，]/u).map(clean);
  return { name, country };
};

const valid = at => Array.isArray(at) && Number.isFinite(at[0]) && Number.isFinite(at[1])
  && Math.abs(at[0]) <= 180 && Math.abs(at[1]) <= 90;

// "current" is the preceding page's pin, even abroad. Return the same object
// when nothing moved so a quiet page cannot create a spurious return journey.
export function personLocation({
  text, opening, where, arrival, current = null, country, gazetteer, names = [], meetings = [],
} = {}) {
  if (!gazetteer) return current;
  const hint = readTown(where);
  const same = (a, b) => Boolean(a && b && (key(a) === key(b) || gazetteer.samePolity?.(a, b)));
  const excluded = new Set(names.flatMap(name => [name, ...clean(name).split(" ")]).map(key));
  const appointments = new Set(meetings.map(meetingKey));
  const resolve = (destination, pin, useHint = false) => {
    const name = destination?.name;
    if (!name || name.length > 80 || excluded.has(key(name)) || appointments.has(meetingKey(name))) return null;
    const here = pin?.country || (pin && gazetteer.regionAt?.([pin.lng, pin.lat])?.owner) || country;
    const land = destination.country || (useHint && key(name) === key(hint.name) && hint.country) || here;
    if (!land) return null;
    if (pin && key(name) === key(pin.name) && same(land, here)) return pin;
    const city = gazetteer.find(name, { country: land, kind: "city", exact: true });
    // Some gazetteers fall back to a namesake abroad when the requested
    // country is unknown. Check the actual point against the campaign map.
    const inside = point => valid(point) && same(gazetteer.regionAt?.(point)?.owner, land);
    if (city?.kind === "city" && inside(city.point)) {
      if (pin && key(city.name) === key(pin.name) && same(land, here)) return pin;
      return { name: city.name, country: land, lng: city.point[0], lat: city.point[1] };
    }
    const points = gazetteer.worldCities?.(name)?.filter(inside);
    return points?.length === 1 ? { name, country: land, lng: points[0][0], lat: points[0][1] } : null;
  };

  // A later "you enter the station" must not erase a real arrival earlier
  // on the page. The last-day hint belongs to the last destination only.
  const follow = (route, finalHint) => route.reduce((pin, destination, i) =>
    resolve(destination, pin, finalHint && i === route.length - 1) || pin, current);
  if (arrival) return resolve(readTown(arrival), current) || current;
  if (opening) {
    const authored = destinations(opening, true, hint);
    if (authored.length) return follow(authored, false);
    // A player may simply give a place as the opening heading: "Rome, Italy."
    // Require the entire name here, so "Fox and Rose" cannot become "Fox".
    const heading = openingPlace(opening);
    const given = resolve(heading, current);
    if (given) return given;
    if (heading?.country && gazetteer.countryName?.(heading.country)) return current;
  }
  return follow(destinations(text, false, hint), true);
}
