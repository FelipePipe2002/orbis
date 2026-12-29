/*! Orbis — fields and stats authored for a character, AGPL-3.0-or-later (see LICENSE). */
// A preset can have a character sheet without a scripted campaign.
// Keep the definitions on the world and only the current values on the person.
export const MAX_FIELDS = 14;
export const MAX_GAUGES = 5;
export const MAX_LABEL = 30;
export const MAX_VALUE = 160;

const list = value => Array.isArray(value) ? value : [];
const clean = value => typeof value === "string" ? value.trim() : "";
const fold = value => clean(value).normalize("NFKC").toLowerCase();
const reserved = new Set(["prototype", ...Object.getOwnPropertyNames(Object.prototype)].map(fold));
export const validLabel = value => !!clean(value) && clean(value).length <= MAX_LABEL && !reserved.has(fold(value));
export const fieldType = field => Array.isArray(field?.of) ? "choice" : ["choice", "number"].includes(field?.type) ? field.type : "text";
export const additiveEnabled = field => field?.dynamic === true && field.additive === true && fieldType(field) === "number";
export const fieldDefault = field => fieldValue(field, field.initial) || (additiveEnabled(field) ? "0" : "");
export function fieldValue(field, raw) {
  const value = Number.isFinite(raw) ? String(raw) : clean(raw);
  if (!value || value.length > MAX_VALUE) return "";
  if (fieldType(field) === "choice") {
    if (value === field.unset) return value;
    return clean(list(field.of).find(option => fold(option) === fold(value)));
  }
  if (fieldType(field) === "number") {
    if (!/^[+-]?(?:\d+\.?\d*|\.\d+)$/u.test(value) || !Number.isFinite(Number(value))) return "";
    if (additiveEnabled(field) && (!Number.isSafeInteger(Number(value)) || Number(value) < 0)) return "";
    return String(Number(value));
  }
  return value;
}
const get = (values, key) => values && Object.hasOwn(values, key) ? values[key] : undefined;
export function fieldActive(field, fields, values) {
  const seen = new Set();
  let current = field;
  while (current?.when) {
    if (seen.has(current.key)) return false;
    seen.add(current.key);
    const { key, value } = current.when;
    const parent = fields.find(one => one.key === key);
    if (!parent) return false;
    const needed = fieldValue(parent, value);
    if (!needed || fold(fieldValue(parent, get(values, key))) !== fold(needed)) return false;
    current = parent;
  }
  return true;
}

const unique = (rows, key, limit) => {
  const used = new Set();
  return list(rows).filter(row => {
    if (!validLabel(row?.[key])) return false;
    const id = fold(row[key]);
    if (used.has(id)) return false;
    used.add(id);
    return true;
  }).slice(0, limit);
};
export const fieldsOf = life => unique(life?.sheet, "key", MAX_FIELDS);
export const statsOf = life => unique(life?.gauges, "name", MAX_GAUGES);
export const hasProfile = life => Boolean(fieldsOf(life).length || statsOf(life).length);
export const sheetValues = sheet => Object.fromEntries(list(sheet).filter(row => validLabel(row?.key)).map(({ key, value }) => [key, value]));
export const startStats = (life, values) => Object.fromEntries(statsOf(life).map(({ name, usual }) => {
  const raw = get(values, name);
  const valid = n => (Number.isFinite(n) || !!clean(n)) && Number.isFinite(Number(n)) && Number(n) >= 0 && Number(n) <= 100;
  return [name, valid(raw) ? Number(raw) : valid(usual) ? Number(usual) : 80];
}));

// Evaluate conditions after applying all choices, so a dependent field can
// appear before its parent. Never keep hidden data for a later turn.
export function profileRows(life, values, { tags, unknown = [], defaults = true } = {}) {
  const fields = fieldsOf(life);
  const rows = fields.flatMap(field => {
    const { key } = field;
    if (unknown.includes(key) || (tags && list(field.for).length && !field.for.some(tag => tags.includes(tag)))) return [];
    const value = fieldValue(field, get(values, key)) || (defaults ? fieldDefault(field) : "");
    return value ? [{ key, value }] : [];
  });
  const visible = sheetValues(rows);
  return rows.filter(({ key }) => fieldActive(fields.find(one => one.key === key), fields, visible));
}

// Cast files may also carry hand-written facts without a matching definition.
export function castRows(life, play) {
  const values = play?.sheet ?? {};
  const keys = new Set(fieldsOf(life).map(field => field.key));
  const extra = Object.entries(values).flatMap(([key, raw]) => {
    const value = fieldValue({}, raw);
    return !keys.has(key) && validLabel(key) && value ? [{ key, value }] : [];
  });
  return [...profileRows(life, values), ...extra].slice(0, MAX_FIELDS);
}

// Fixed fields and story-controlled outcomes cannot be set by narration.
export const writableFields = life => fieldsOf(life).filter(field =>
  field.dynamic === true && !field.unset && !field.tag && !list(life.story).some(point => point?.sets?.key === field.key));

export function withProfileChanges(person, life, updates) {
  if (!list(updates).length) return person;
  const fields = fieldsOf(life);
  const allowed = writableFields(life);
  const values = sheetValues(person.sheet);
  let changed = false;
  for (const update of updates) {
    const field = allowed.find(one => one.key === update?.key);
    if (!field) continue;
    let value = fieldValue(field, update.value);
    if (additiveEnabled(field)) {
      if (!value || Number(value) <= 0) continue;
      value = fieldValue(field, Number(values[field.key] || fieldDefault(field)) + Number(value));
    }
    if (!value || value === values[field.key]) continue;
    values[field.key] = value;
    changed = true;
  }
  if (!changed) return person;
  const active = field => fieldActive(field, fields, values) && (!list(field.for).length || field.for.some(tag => list(person.tags).includes(tag)));
  const kept = list(person.sheet).flatMap(row => {
    const field = fields.find(one => one.key === row.key);
    if (!field) return [row];
    if (!active(field)) return [];
    return [{ ...row, value: values[row.key] }];
  });
  for (const field of fields) {
    if (!active(field) || kept.some(row => row.key === field.key)) continue;
    const value = get(values, field.key) || (field.when ? fieldDefault(field) : "");
    if (value) kept.push({ key: field.key, value });
  }
  return { ...person, sheet: kept };
}
