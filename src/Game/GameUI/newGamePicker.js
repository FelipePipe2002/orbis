/*! Orbis — choices in the new-game window, AGPL-3.0-or-later (see LICENSE). */
import { useEffect, useRef, useState } from "react";
import { livesInWorld } from "../../runtime/lifeWorld.js";

// A saved editor scenario can still have an empty cast or story after the last
// row was removed. Keep the usual choice of modes in that case. A life with
// settings of its own (starts, school, standings…) still opens on its people.
export function lifeForPicker(world) {
  const life = livesInWorld(world);
  if (life && (life.story?.length || Object.keys(life.cast ?? {}).length
      || Object.keys(life).some(key => !["cast", "story", "things", "gauges", "sheet"].includes(key)))) return life;
  return null;
}

// A cast or story made in the editor need not fix the player's country.
// Only offer countries the scenario actually contains.
export function countryForPerson({ life, play, options, country, defaultCountry }) {
  return play?.country || life?.country
    || options.find(entry => entry.code === country || (!country && (entry.code === defaultCountry || entry.name === defaultCountry)))?.code
    || (life && options.length === 1 ? options[0].code : "");
}

// One pair per opening. Switching tabs can unmount a form (and its map).
// Never put a new character's private notes or a group's flag in storage.
export const creatorDrafts = () => ({ person: new Map(), group: new Map() });
export const backdropMayClose = (drafts, difficulty) => !difficulty && !drafts?.person.size && !drafts?.group.size;

export function useDraft(draft, key, first) {
  const [value, setValue] = useState(() => draft?.get(key) ?? first);
  const initial = useRef(value);
  useEffect(() => {
    // Merely looking at a blank form should still allow a click outside.
    if (draft && (draft.has(key) || value !== initial.current)) draft.set(key, value);
  }, [draft, key, value]);
  return [value, setValue];
}
