/*! Orbis — fields and stat corrections made in one saved game, AGPL-3.0-or-later (see LICENSE). */
import { additiveEnabled, fieldActive, fieldsOf, fieldType, fieldValue, MAX_FIELDS, sheetValues, startStats, validLabel, withProfileChanges } from "./lifeProfile.js";

const list = raw => Array.isArray(raw) ? raw : [];
const clean = raw => typeof raw === "string" ? raw.trim() : "";
const fold = label => clean(label).normalize("NFKC").toLowerCase();
const customDefinition = field => ({
  key: clean(field.key), type: field.type === "number" ? "number" : "text",
  dynamic: field.dynamic === true, asks: clean(field.asks).slice(0, 600), additive: additiveEnabled(field),
});
export function characterExtras(raw) {
  const customFields = fieldsOf({ sheet: raw.customFields }).map(customDefinition);
  const corrections = list(raw.corrections).filter(edit => validLabel(edit?.key) && Number.isSafeInteger(edit.at)
    && ["field", "gauge", "stat"].includes(edit.kind) && typeof edit.value === "string" && edit.value.length <= 160).slice(-40);
  return { ...(customFields.length ? { customFields } : {}), ...(corrections.length ? { corrections } : {}) };
}

// Added definitions belong to this person, not to the shared scenario or
// its cast. Ordinary and scripted games use exactly the same sheet values.
export function characterProfile(person, profile) {
  if (!person?.customFields?.length) return profile;
  return { ...profile, sheet: [...fieldsOf(profile), ...person.customFields] };
}

export function readCharacter(world) {
  const { person, life } = world;
  if (!person) throw new Error("This game has no player character.");
  const values = sheetValues(person.sheet);
  const preset = fieldsOf(life);
  const all = fieldsOf(characterProfile(person, life));
  for (const key of Object.keys(values)) {
    if (!all.some(field => field.key === key)) all.push({ key, type: "text" });
  }
  const fields = all.map(field => {
    const custom = !preset.includes(field) && Boolean(person.customFields?.some(one => one.key === field.key));
    const locked = !!(field.unset || field.tag || field.for?.length || list(life?.story).some(point => point.sets?.key === field.key));
    return {
      key: field.key, type: fieldType(field), ...(field.of ? { of: field.of } : {}),
      ...(field.when ? { when: field.when } : {}), value: values[field.key] ?? "",
      asks: clean(field.asks), dynamic: field.dynamic === true, additive: additiveEnabled(field), custom, locked,
    };
  });
  return {
    health: person.health ?? 80, mood: person.mood ?? 60,
    gauges: { ...startStats(life), ...person.gauges }, fields,
  };
}

export const trackingChanges = changes => list(changes).flatMap(change => {
  const value = fieldValue({}, change?.value);
  return value && validLabel(change?.key) ? [{ key: change.key, value }] : [];
}).slice(0, MAX_FIELDS);
export function withTrackedEvents(person, profile, events) {
  const definitions = characterProfile(person, profile);
  return events.reduce((next, event) => withProfileChanges(next, definitions, trackingChanges(event.updates)), person);
}

const mark = raw => {
  const value = Number(raw);
  if (raw == null || !String(raw).trim() || !Number.isInteger(value) || value < 0 || value > 100) throw new Error("Stats must be whole numbers from 0 to 100.");
  return value;
};

function checkedFields(original, draft) {
  const labels = new Set(["health", "mood", ...Object.keys(original.gauges).map(fold)]);
  if (draft.fields.length > MAX_FIELDS) throw new Error("A character can have up to 14 fields.");
  for (const field of original.fields) {
    if (!field.custom && !draft.fields.some(one => one.key === field.key)) throw new Error("A preset field cannot be removed.");
  }
  return draft.fields.map(row => {
    const key = clean(row.key);
    const existing = original.fields.find(field => field.key === key);
    if (!validLabel(key) || labels.has(fold(key))) throw new Error("Give each field and stat a different name of up to 30 characters.");
    labels.add(fold(key));
    if (existing?.locked) return existing;
    const field = existing && !existing.custom ? existing : { ...customDefinition(row), custom: true };
    if (field.custom && field.dynamic && !field.asks) throw new Error("Describe when the AI should update this field.");
    const raw = row.value ?? "";
    const value = fieldValue(field, raw);
    if (!value && String(raw).trim()) throw new Error("Check the field value. Totals must be whole numbers of zero or more.");
    return { ...field, value: value || (additiveEnabled(field) ? "0" : "") };
  });
}

export function saveCharacter(world, original, draft) {
  if (JSON.stringify(readCharacter(world)) !== JSON.stringify(original)) throw new Error("The character has changed. Reopen the editor to see the latest values.");
  const fields = checkedFields(original, draft);
  const customFields = fields.filter(field => field.custom).map(customDefinition);
  const previous = world.person;
  const values = sheetValues(fields);
  const sheet = fields.flatMap(field => {
    if (!field.value || !fieldActive(field, fields, values)) return [];
    const prior = list(previous.sheet).find(item => item.key === field.key);
    return [{ ...prior, key: field.key, value: field.value }];
  });
  const gauges = Object.fromEntries(Object.keys(original.gauges).map(key => [key, mark(draft.gauges[key])]));
  const person = { ...previous, sheet, customFields, health: mark(draft.health), mood: mark(draft.mood), gauges };
  // Keep one manual correction per key, so taking back a scene only
  // reverts what happened in the scene, including any automatic increases.
  const corrections = [...list(previous.corrections)];
  const at = lastCorrection(previous) + 1;
  const note = (kind, key, value, old) => {
    if (value === old) return;
    const index = corrections.findIndex(one => one.kind === kind && one.key === key);
    if (index >= 0) corrections.splice(index, 1);
    corrections.push({ at, kind, key, value: String(value ?? "") });
  };
  for (const key of ["health", "mood"]) note("stat", key, person[key], original[key]);
  for (const key of Object.keys(gauges)) note("gauge", key, gauges[key], original.gauges[key]);
  const old = sheetValues(previous.sheet);
  const next = sheetValues(sheet);
  for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) note("field", key, next[key], old[key]);
  person.corrections = corrections.slice(-40);
  return { ...world, person };
}

export const lastCorrection = person => Math.max(0, ...list(person?.corrections).map(one => one.at));
export function keepFieldEdits(rewound, current, since = lastCorrection(rewound)) {
  // Both a scene takeback and a shorter replay of the last turn keep the
  // player's current direction, even if they have since cleared it.
  const preferences = ["goal", "routine", "routinePaused"];
  if (current && preferences.some(key => current[key] !== rewound[key])) {
    rewound = { ...rewound };
    for (const key of preferences) {
      if (current[key]) rewound[key] = current[key];
      else delete rewound[key];
    }
  }
  const edits = list(current?.corrections).filter(edit => edit.at > since);
  if (!edits.length && !current?.customFields && !rewound?.customFields) return rewound;
  const person = { ...rewound, customFields: list(current.customFields), corrections: list(current.corrections) };
  for (const { kind, key, value } of edits) {
    if (kind === "stat" && ["health", "mood"].includes(key)) person[key] = Number(value);
    else if (kind === "gauge") person.gauges = { ...person.gauges, [key]: Number(value) };
    else if (kind === "field") {
      const rows = list(person.sheet);
      const old = rows.find(row => row.key === key);
      person.sheet = rows.filter(row => row.key !== key);
      if (value) person.sheet.push({ ...old, key, value });
    }
  }
  return person;
}
