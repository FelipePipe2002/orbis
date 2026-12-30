/*! Orbis — where a character lives. AGPL-3.0-or-later (see LICENSE). */

import { arrivesAt, journeyIn, openingPlace, personLocation } from "./personLocation.js";
import { addGameDays, isGameDate } from "../../runtime/gameDates.js";
import { pointOf, termAt } from "../../runtime/lifeWorld.js";

// An authored town may name a country, including in a phrase such as
// "northern …". Prefer the longest match so multi-word countries survive.
const countryIn = (map, part) => {
  const words = part.split(/\s+/u);
  for (let i = 0; i < words.length; i += 1) {
    const country = map.countryName(words.slice(i).join(" "));
    if (country) return country;
  }
  return "";
};
const valid = point => Array.isArray(point) && Number.isFinite(point[0]) && Math.abs(point[0]) <= 180
  && Number.isFinite(point[1]) && Math.abs(point[1]) <= 90;

// Only configured locations (home, school) may ask for an approximate
// position. Generated names go through the stricter journey check instead.
export async function homePoint(map, country, town, { capital = true, locate, interiorPoint } = {}) {
  const label = (town || "").trim();
  const [name, ...parts] = label.split(/\s*[,،，]\s*/u);
  const qualified = parts.reverse().map(part => countryIn(map, part)).find(Boolean);
  const land = qualified || country;
  const owner = point => valid(point) && map.regionAt(point)?.owner;
  const inside = point => Boolean(owner(point)) && map.samePolity(owner(point), land);
  const pin = (point, name, country) => ({ name, country, lng: point[0], lat: point[1] });
  if (!name) {
    const city = capital && map.capitalOf(land);
    return city && inside(city.point) ? pin(city.point, city.name, land) : null;
  }

  const city = map.find(name, { country: land, kind: "city", exact: true });
  if (inside(city?.point)) return pin(city.point, label, land);
  let cities = map.worldCities(name);
  if (await map.worldCitiesArrived()) cities = map.worldCities(name);
  const found = cities.find(inside);
  if (found) return pin(found, label, land);
  if (!parts.length) {
    const global = map.find(name, { kind: "city", exact: true })?.point;
    const point = global || (cities.length === 1 && cities[0]);
    if (owner(point) && (map.sharedName?.(name)?.length ?? 0) <= 1) return pin(point, label, owner(point));
  }

  const said = await locate?.(name, land, label);
  if (!said) return null;
  const province = said.province && map.find(said.province, { country: land, kind: "region", exact: true })?.region;
  const number = value => typeof value === "number" || (typeof value === "string" && value.trim()) ? Number(value) : NaN;
  const point = [number(said.longitude), number(said.latitude)];
  if (inside(point) && (!province || map.regionAt(point)?.id === province.id)) return pin(point, label, land);
  const within = province?.geometry && interiorPoint?.(province.geometry, { seed: 1 });
  return inside(within) ? pin(within, label, land) : null;
}

export function withPersonPoint(person, place, pageId) {
  if (!place) return person;
  // Old opening scenes saved a temporary return point. Once the player
  // actually moves, it must not send them home again on the next turn.
  const { back, ...rest } = person;
  const stayed = place.lat === person.place?.lat && place.lng === person.place?.lng;
  return {
    ...rest, ...(stayed && back ? { back } : {}), place, latitude: place.lat,
    ...(pageId ? { diary: person.diary.map(page => page.id === pageId ? { ...page, at: place } : page) } : {}),
  };
}

const words = value => " " + String(value || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ";
// At a change of residence, a scheduled scene may be about the departure
// itself. Use its authored starting venue, never a stray mention in dialogue.
const beforeDeparture = (point, origin) => {
  if (!point?.where) return false;
  const [venue] = point.where.split(/\s+(?:and|then|to|before)\s+|[,;→]/iu);
  const start = words(venue);
  const town = words(origin.town?.split(",")[0]);
  if (town.trim() && start.includes(town)) return true;
  if (start.trim().length > 4 && words(origin.lives).includes(start)) return true;
  return point.part === "morning" && /\b(?:station|platform|airport|terminal|train|ferry|coach|flight|departure)\b/iu.test(point.where);
};

// The itinerary follows the player through the end of the day. A diary
// stamp records where that particular scene happened, even after a reload.
export function withPagePoints(person, pages, pins, { life, from } = {}) {
  const byPage = new Map();
  let prior = person.place;
  let origin;
  for (const [i, page] of pages.entries()) {
    const pin = pins[i];
    if (!pin) continue;
    if (page.date !== pages[i - 1]?.date) {
      origin = null;
      if (life?.stages?.place && !person.company && isGameDate(page.date) && page.date !== from) {
        const past = termAt(life, person, addGameDays(page.date, -1));
        const next = termAt(life, person, page.date);
        const residence = past || person;
        if (Boolean(past) !== Boolean(next) && prior?.name === residence.town
          && pin.name === (next?.town || person.town)) origin = { town: residence.town, lives: residence.lives, pin: prior };
      }
    }
    const point = origin && page.id?.startsWith("story-") && pointOf(life, page.id.slice(6));
    if (point && point.date === page.date && beforeDeparture(point, origin) && !arrivesAt(page.text, pin.name)) {
      byPage.set(page.id, origin.pin);
    } else {
      origin = null;
      byPage.set(page.id, pin);
    }
    prior = pin;
  }
  return withPersonPoint({ ...person, diary: person.diary.map(page => byPage.has(page.id) ? { ...page, at: byPage.get(page.id) } : page) }, pins.at(-1));
}

// If a player supplied a different starting location, the campaign's
// default town must not override it. Only an explicit, recognized country
// permits an estimate for an unmapped opening, never a generated retelling.
export async function openingPoint(map, opening, current, options) {
  const start = openingPlace(opening);
  if (!start?.name || !start.country || start.name.length > 80) return current;
  const land = countryIn(map, start.country);
  if (!land) return current;
  const here = current?.country || (current && map.regionAt([current.lng, current.lat])?.owner);
  const sameLand = here && map.samePolity(here, land);
  if (sameLand && current.name?.split(",")[0].toLowerCase() === start.name.toLowerCase()) return current;
  const found = await homePoint(map, land, `${start.name}, ${start.country}`, { ...options, capital: false });
  return found || current;
}

// Follow the retained pages in reading order, after the simulation has
// stopped for a decision. A letter, a spoken line and the player's own
// attempted actions are not evidence that the player reached a new town.
export async function pagePoints(person, pages, { loadMap, country, opening, where, names = [], start = person.place, life, from, ...options }) {
  // A single skip can leave a residence and return to it. Change the
  // default only on the first retained page across each boundary, so a
  // real trip during the break still carries through to the next page.
  const calendar = life?.stages?.place && !person.company;
  let inTerm = Boolean(calendar && (isGameDate(from) ? termAt(life, person, from) : person.term));
  const route = pages.map((page, i) => {
    const narration = (page.lines || []).filter(line => !line.who && !line.me).map(line => line.says);
    const text = page.kind === "heard" ? "" : [page.text, ...narration].filter(Boolean).join("\n");
    let move = "";
    if (calendar && isGameDate(page.date)) {
      const term = termAt(life, person, page.date);
      if (Boolean(term) !== inTerm) move = term?.town || person.town;
      inTerm = Boolean(term);
    }
    return { text, where: i === pages.length - 1 ? where : "", move };
  });
  const travel = opening || route.some(page => journeyIn(page.text, page.where));
  const towns = new Set(route.map(page => page.move).filter(Boolean));
  if (!travel && !towns.size) return pages.map(() => start);
  // Reuse an established pin, especially for a fictional residence the
  // atlas cannot locate. Resolve each new town at most once per skip.
  const places = new Map();
  let gazetteer = travel ? await loadMap() : null;
  for (const town of towns) {
    const matches = pin => pin?.name === town && (!country || pin.country === country);
    const known = matches(start) ? start : person.diary?.findLast(page => matches(page.at))?.at;
    if (!known) gazetteer ??= await loadMap();
    places.set(town, known || await homePoint(gazetteer, country, town, { ...options, capital: false }));
  }
  const known = [person.name, ...(person.people || []).map(one => one.name), ...names];
  const meetings = (person.week?.hours || []).map(hour => hour.meeting).filter(Boolean);
  const follow = () => {
    let current = start;
    return route.map(page => {
      current = places.get(page.move) ?? current;
      if (travel) current = personLocation({ ...page, current, gazetteer, country, names: known, meetings, opening });
      return current;
    });
  };
  let points = follow();
  if (travel && await gazetteer.worldCitiesArrived()) points = follow();
  if (opening && points[0] === start) points[0] = await openingPoint(gazetteer, opening, start, options);
  return points;
}
