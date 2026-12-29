/*! Orbis — the setting of a person's scene, AGPL-3.0-or-later (see LICENSE). */
import { asPublic } from "../../runtime/lore.js";
import { publicText } from "../../runtime/recordVisibility.js";

// A page keeps the point it was played at. Before pins carried countries,
// a qualified town name may be all the map knew. Never append the campaign
// country to a different town or disclose the opening to a conversation.
export const sceneLocation = (person, entry) => {
  const point = entry?.at ?? person?.place;
  const label = value => asPublic(person, publicText(value)).replace(/\s+/g, " ").trim().slice(0, 80);
  const samePoint = Number.isFinite(point?.lat) && Number.isFinite(point?.lng)
    && point.lat === person?.place?.lat && point.lng === person?.place?.lng;
  const country = label(point?.country || (samePoint ? person.place.country : ""));
  const name = label(point?.name) || (country ? "" : label(person?.term?.town || person?.town));
  if (!name) return country;
  if (!country || (" " + name.toLowerCase().replace(/[,،，]/gu, " ")).endsWith(" " + country.toLowerCase())) return name;
  return `${name}, ${country}`;
};

export const sceneSetting = ({ person, entry, opening, remote }) => {
  if (!person || remote) return "";
  const location = sceneLocation(person, entry);
  if (opening && person.opening) {
    return `The player's opening decides where this scene starts, even abroad.${location ? ` Map reference if no place is given: ${location}.` : ""}`;
  }
  if (!entry?.at && !person.place && person.opening && entry?.kind === "opening") {
    return `Keep the exact setting on this page, even abroad.${location ? ` Usual residence: ${location}.` : ""}`;
  }
  return location ? `Current location: ${location}. Use this place for “here” even if someone said otherwise. Keep the scene's surroundings until actual travel. Mentioning home, school or a destination does not move anyone.` : "";
};
