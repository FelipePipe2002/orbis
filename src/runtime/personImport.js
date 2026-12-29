/*! Open Historia — a person to live as, written down as JSON © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/personImport.test.js
//
// "Allow to use a json to import all of that … also we allow to copy a example so another ai can do it" (a player, 2026-12-25).
// What stands in the form "Live as a person" (GameUI/PersonCreator.jsx), and what is told to another AI so that it writes one.
// Read kindly: an AI puts words around it, a comma too many, a list where a text was asked for.

import { compareGameDates, isGameDate } from "./gameDates.js";
import { fieldType, fieldValue, fieldsOf, MAX_VALUE, profileRows, sheetValues } from "./lifeProfile.js";
import { LORE_MOST } from "./lore.js";
import { RULES_MOST } from "./kept.js";
import { ABOUT_MOST, OPENING_MOST } from "./person.js";
import { CUSTOM_MOST, GENERAL, SKILL_NAME_MOST } from "./skills.js";

const GENERAL_NAMES = Object.keys(GENERAL);
const list = (value) => (Array.isArray(value) ? value : value === undefined || value === null || value === "" ? [] : [value]);
const said = (value) => (typeof value === "string" || typeof value === "number" ? String(value) : "").replace(/\r\n?/g, "\n").trim();
// (Paragraphs may come as a list, or by their headings.)
const written = (value, between = "\n\n") => (Array.isArray(value) ? value.map((one) => written(one, between)).filter(Boolean).join(between) : value && typeof value === "object" ? Object.values(value).map((one) => written(one, between)).filter(Boolean).join(between) : said(value));
const plain = (key) => key.toLowerCase().replace(/[^a-z]/g, "");
const NAMES = Object.freeze({
  name: ["name", "yourname", "publicname"], trueName: ["realname", "truename", "yourrealname"], date: ["begins", "date", "startdate", "whenitbegins", "start"], about: ["about", "whoyouare", "who"],
  loreText: ["story", "lore", "thestorybehindyou", "storybehindyou", "background", "loretext"], opening: ["opening", "openingscene", "whereitbegins", "firstscene", "startingscene", "startingscenario"], country: ["country"], town: ["town", "city", "home"],
  pay: ["pay", "payamonth", "salary"], unit: ["currency", "unit"], skills: ["skills", "stats", "whatyouaregoodat"], general: ["general", "generalstats", "attributes"], custom: ["custom", "customskills"], rules: ["rules", "yourrulesforthisgame", "gamerules"],
  fields: ["fields", "characterfields", "sheet"],
});

// The form, paste and example share the same player-editable fields. Never
// disclose a scripted outcome, even through a condition on another field.
export const creatorFields = profile => {
  const eligible = fieldsOf(profile).filter(field => ["text", "number", "choice"].includes(field.type) && !field.unset && !field.tag && !field.for?.length
    && !list(profile.story).some(point => point?.sets?.key === field.key)
    && (fieldType(field) !== "choice" || Array.isArray(field.of)));
  return eligible.filter(field => {
    const seen = new Set();
    while (field?.when) {
      if (seen.has(field.key)) return false;
      seen.add(field.key);
      field = eligible.find(parent => parent.key === field.when.key);
    }
    return Boolean(field);
  });
};

const fold = value => said(value).normalize("NFKC").toLowerCase();
const readFields = (raw, profile, problems) => {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const sheet = creatorFields(profile);
  const supplied = Object.entries(raw).filter(([, value]) => value !== null && value !== "");
  const values = Object.fromEntries(supplied.flatMap(([key, value]) => {
    const field = sheet.find(row => fold(row.key) === fold(key));
    return field && fieldValue(field, value) ? [[field.key, value]] : [];
  }));
  const fields = sheetValues(profileRows({ sheet }, values).filter(row => Object.hasOwn(values, row.key)));
  if (Object.keys(fields).length < supplied.length) problems.push(DROPPED_FIELD);
  return sheet.length ? { fields } : {};
};

// The JSON in what was pasted: with a fence or words around it, and commas before a closing bracket.
const parsed = (pasted) => {
  const raw = String(pasted ?? "").replace(/^\uFEFF/, "");
  const [from, to] = [raw.indexOf("{"), raw.lastIndexOf("}")];
  if (from < 0 || to <= from) return null;
  const inside = raw.slice(from, to + 1);
  // (Outside of the words only: within them a line may be broken, and a bracket stands as it is.)
  const mended = (strict) => { let open = false, out = ""; for (let index = 0; index < inside.length; index += 1) {
    const letter = inside[index];
    if (open && letter === "\\") { out += letter + (inside[index += 1] ?? ""); continue; }
    if (letter === "\"") open = !open;
    if (open && letter === "\n") { out += "\\n"; continue; }
    if (open && letter === "\r") continue;
    if (open && letter === "\t") { out += "\\t"; continue; }
    if (!open && letter === "," && /^\s*[}\]]/.test(inside.slice(index + 1))) continue;
    out += letter;
  } return strict ? inside : out; };
  for (const strict of [true, false]) { try { const value = JSON.parse(mended(strict)); if (value && typeof value === "object" && !Array.isArray(value)) return value; } catch { /* the other way */ } }
  return null;
};

const skillsFrom = (value) => (Array.isArray(value)
  ? value.map((one) => [said(one?.name ?? one?.skill), one?.value ?? one?.level])
  : value && typeof value === "object" ? Object.entries(value).flatMap(([name, of]) => (of && typeof of === "object" && !("value" in of) ? skillsFrom(of).map((one) => [one.name, one.value]) : [[name, of?.value ?? of]])) : [])
  .map(([name, of]) => ({ name: said(name).slice(0, SKILL_NAME_MOST), value: Math.max(0, Math.min(100, Math.round(Number(of)))) })).filter((one) => one.name && Number.isFinite(one.value));

export const NO_JSON = "json", NO_NAME = "name", ODD_DATE = "date", TOO_LONG = "long", MANY_SKILLS = "skills", DROPPED_FIELD = "fields";
// { person, problems }: what could be read, and what not; `person` null where there was nothing to read.
// (`first`: the earliest day a life can begin on there.)
export const personFromJson = (pasted, { first = "", profile } = {}) => {
  const raw = parsed(pasted);
  if (!raw) return { person: null, problems: [NO_JSON] };
  const inner = Object.keys(raw).length === 1 && raw[Object.keys(raw)[0]] && typeof raw[Object.keys(raw)[0]] === "object" && !Array.isArray(raw[Object.keys(raw)[0]]) ? raw[Object.keys(raw)[0]] : raw;
  const of = Object.fromEntries(Object.entries(NAMES).map(([key, names]) => [key, Object.entries(inner).find(([name]) => names.includes(plain(name)))?.[1]]));
  const problems = [];
  const cut = (value, most) => { if (value.length > most) problems.push(TOO_LONG); return value.slice(0, most); };
  const date = said(of.date);
  const isDay = isGameDate(date) && (!first || compareGameDates(date, first) >= 0);
  if (date && !isDay) problems.push(ODD_DATE);
  const skills = [];
  for (const one of [...skillsFrom(of.general), ...skillsFrom(of.skills), ...skillsFrom(of.custom)]) {
    const general = GENERAL_NAMES.find((word) => word.toLowerCase() === one.name.toLowerCase());
    if (!skills.some((other) => other.name.toLowerCase() === one.name.toLowerCase())) skills.push({ ...one, name: general ?? one.name, set: true, ...(general ? {} : { custom: true }) });
  }
  const custom = skills.filter((one) => one.custom);
  if (custom.length > CUSTOM_MOST) problems.push(MANY_SKILLS);
  const person = {
    name: cut(said(of.name), 60), trueName: cut(said(of.trueName), 60), date: isDay ? date : "", about: cut(written(of.about), ABOUT_MOST), loreText: cut(written(of.loreText), LORE_MOST), opening: cut(written(of.opening), OPENING_MOST),
    country: said(of.country).slice(0, 80), town: cut(said(of.town), 80), pay: said(of.pay).replace(/[^\d]/g, "").slice(0, 15), unit: said(of.unit).slice(0, 20),
    ...readFields(of.fields, profile, problems),
    skills: [...skills.filter((one) => !one.custom), ...custom.slice(0, CUSTOM_MOST)], rules: list(of.rules).map((one) => written(one, " ")).filter(Boolean).join("\n").split("\n").slice(0, RULES_MOST).join("\n"),
  };
  if (!person.name) problems.push(NO_NAME);
  return { person, problems: [...new Set(problems)] };
};

// What is copied for another AI: what each field is for, and one filled in.
export const personExample = ({ life = null, profile = life, world = "", date = "", ages = "" } = {}) => {
  const subjects = list(life?.subjects).map((one) => one.name);
  const starts = list(life?.starts);
  const sheet = creatorFields(profile);
  const defaults = sheetValues(profileRows({ sheet }, {}));
  const fieldGuide = sheet.map(field => {
    const type = fieldType(field);
    const kind = type === "choice" ? "one of " + field.of.map(value => JSON.stringify(value)).join(", ") : type === "number" ? "a number" : "text";
    const when = field.when ? ` only when ${JSON.stringify(field.when.key)} equals ${JSON.stringify(field.when.value)}` : "";
    return `  - Use ${kind} for ${JSON.stringify(field.key)}${when}.`;
  });
  const example = {
    name: life ? "Mara Reed" : "Carlos Gomez", realName: "", ...(life ? { begins: starts[0]?.date ?? date } : { country: "Argentina" }), town: life ? "York" : "Rosario",
    about: "Who they are now, in the first person: age, what they do, how they are with others, what they want.",
    story: ["One paragraph for each thing: the family.", "A secret, and by name who knows it. \"Only my family knows this.\"", "Who has taught or raised them, and how they get on."],
    opening: "Where I am when the game begins, what day and hour it is, who is there with me, and what is just about to happen.",
    ...(sheet.length ? { fields: Object.fromEntries(sheet.map(field => [field.key, defaults[field.key] ?? ""])) } : {}),
    skills: { ...Object.fromEntries(GENERAL_NAMES.map((word, index) => [word, [45, 55, 62, 50, 58, 48][index] ?? 50])), ...(subjects.length ? { [subjects[0]]: 35 } : { "Fixing engines": 55 }), "Reading people": 48 },
    rules: ["Keep a list of who knows my secret", "Never reveal anything about my family to somebody who has not been told"],
    ...(life ? {} : { pay: 1200, currency: "$" }),
  };
  return [
    `Write a person for me to live as in a life-simulation game${world ? `, in the world "${world}"` : ""}. Answer with nothing but one JSON object that has the fields of the example below, filled in for my idea.`,
    [
      `- "name": what everybody calls them. "realName": only if they live under another name, else "".`,
      ...(life ? [`- "begins": the day it begins, as YYYY-MM-DD.${starts.length ? ` Known days: ${starts.map((one) => `${one.date} (${one.says})`).join("; ")}. Any other day will do as well.` : ""}${life.stages?.day ? ` The school year begins on ${life.stages.day} (month-day).` : ""}`] : [`- "country": where they live, by its usual English name. The game begins on ${date || "the scenario's own day"}. "pay" is for a month.`]),
      `- "town": the town they live in or nearest to, one name.`,
      `- "about": up to ${ABOUT_MOST} characters, first person.`,
      `- "story": a list of paragraphs, all together up to ${LORE_MOST} characters, first person. One subject to a paragraph, each under 500 characters. Every secret says by name who knows it.`,
      `- "opening": up to ${OPENING_MOST} characters, first person: the place, the hour, who is there, what is about to happen. It stops before I act.`,
      ...(sheet.length ? [`- Use the labels in "fields" exactly as given. Keep each value within ${MAX_VALUE} characters. Leave unknown or inapplicable values empty.`, ...fieldGuide] : []),
      `- "skills": numbers from 0 to 100. ${GENERAL_NAMES.join(", ")}: 50 is ordinary, 80 is exceptional. Then up to ${CUSTOM_MOST} of their own, each under ${SKILL_NAME_MOST} letters: 20 is a beginner, 50 is good, 75 could live from it, 95 is the best there is. A child is seldom above 60.${subjects.length ? ` Taught at the school, to be spelled like this: ${subjects.join(", ")}.` : ""}`,
      `- "rules": up to ${RULES_MOST} short rules for the one who tells the story: what always holds, and what to keep a list or a count of.`,
      ...(ages ? [ages] : []),
    ].join("\n"),
    `The example:\n${JSON.stringify(example, null, 2)}`,
    "My idea: ",
  ].join("\n\n");
};
