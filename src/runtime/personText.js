/*! Open Historia — a character written down as text © 2026 Nicholas Krol, AGPL-3.0-or-later (see LICENSE). */
// Run the tests: node --test src/runtime/personText.test.js
//
// "Add that I can send a text to the character creator with a whole history of my character and it fills the fields" (a player, 2026-12-28,
// with thirty thousand letters about a boy raised by bears). What stands in it by itself is read here: its headings and entries, days,
// numbers of skills. Which part of the form each piece belongs to, the AI says (AI/personText.js). What the player wrote is not written
// anew: the story behind them stays in their words.
import { CUSTOM_MOST, GENERAL, SKILL_NAME_MOST } from "./skills.js";

const list = (value) => (Array.isArray(value) ? value : []);
const plain = (line) => String(line).replace(/\*\*|__/g, "").replace(/^\s*(?:[-*•–]|\d{1,2}[.)])\s+/, "").replace(/\s+/g, " ").trim();
const isBullet = (line) => /^\s*(?:[-*•–]|\d{1,2}[.)])\s+/.test(line);
const headingOf = (line) => {
  const said = line.trim();
  const hashed = /^#{1,6}\s+(.+)$/.exec(said)?.[1];
  const bold = /^(?:\*\*|__)([^*_]+)(?:\*\*|__):?$/.exec(said)?.[1];
  const loud = /^[\p{Lu}][\p{Lu}\d ,/&'’()–-]{3,60}$/u.test(said) ? said : "";
  const one = hashed ?? bold ?? loud;
  return one ? plain(one).replace(/[:\s]+$/, "") : "";
};
const isLoud = (value) => value === value.toUpperCase();
// "FULL NAME: Arn": an entry of a form, its name in capitals.
const ENTRY = /^([\p{Lu}][\p{Lu}\d ,/&'’()–-]{2,45}):\s*(.*)$/u;
const EMPTY = /^(?:none|n\/a|no|unknown|nothing|-|—|original|manual)\b[^.]{0,40}\.?$/i;

const PIECE = 480;
// The text in its pieces: [{ under, lines }], `under` its headings, the first the greater. Written without any, by its paragraphs.
export const piecesOf = (written) => {
  const pieces = [];
  let [great, small, open] = ["", "", null];
  const start = (entry = "") => { open = { under: [great, small, entry].filter((one, index, all) => one && all.indexOf(one) === index), lines: [] }; pieces.push(open); };
  start();
  for (const line of String(written ?? "").replace(/\r\n?/g, "\n").split("\n")) {
    if (!line.trim() || /^\s*(?:-{3,}|={3,}|\*{3,})\s*$/.test(line)) { if (!line.trim() && open.lines.length) open.lines.push(""); continue; }
    const heading = headingOf(line);
    if (heading) { if (isLoud(heading) || /^\s*#/.test(line)) [great, small] = [heading, ""]; else small = heading; start(); continue; }
    const [, name, value] = ENTRY.exec(line.trim().replace(/\*\*/g, "")) ?? [];
    if (name) { start(name); if (value) open.lines.push(value); continue; }
    open.lines.push(line);
  }
  const full = pieces.map((piece) => ({ under: piece.under, lines: piece.lines.join("\n").replace(/^\n+|\n+$/g, "").split("\n") })).filter((piece) => piece.lines.some((line) => line.trim()));
  // (No headings at all: it is one long telling, and goes in parts that can be told apart.)
  if (full.length > 2 || String(written ?? "").length < 900) return full;
  const parts = [];
  for (const piece of full) for (const paragraph of piece.lines.join("\n").split(/\n\s*\n|\n/).filter((one) => one.trim())) {
    // (A paragraph is about one thing. Put together, how it should be told stood in the first scene.)
    if (parts.length && paragraph.length < 90) parts.at(-1).lines.push(paragraph); else parts.push({ under: piece.under, lines: [paragraph] });
  }
  return parts;
};
export const wordsOfPiece = (piece) => piece.lines.map(plain).filter(Boolean).join(" ");
export const isEmptyPiece = (piece) => { const said = wordsOfPiece(piece); return !said || EMPTY.test(said); };

// Pieces as passages of the story behind somebody: every word of them, the lines of one piece put together and its heading before them.
// (Each line for itself, a story of six hundred short lines had room for the first eighty: runtime/lore.js passagesOf.)
const TITLE = (value) => (isLoud(value) ? value.charAt(0) + value.slice(1).toLowerCase() : value);
export const asStory = (pieces) => pieces.flatMap((piece) => {
  const head = piece.under.map(TITLE).slice(-2).join(", ");
  const found = [];
  let open = "";
  for (const line of piece.lines) {
    const said = plain(line);
    if (!said) continue;
    const next = isBullet(line) && !/[.!?…:;]$/.test(said) ? `${said};` : said;
    if (open && open.length + next.length > PIECE) { found.push(open); open = ""; }
    open += `${open ? " " : ""}${next}`;
  }
  if (open) found.push(open);
  return found.map((said) => `${head ? `${head}: ` : ""}${said.replace(/;$/, ".")}`);
}).join("\n\n");

const NUMBERED = /^\s*(?:[-*•]\s*)?(?:\*\*)?([\p{L}][\p{L}\d '’&/()-]{2,48}?)(?:\*\*)?\s*[:=–-]\s*(?:\*\*)?\s*(\d{1,3})\s*(?:\/\s*100|%|\/\s*10(?!\d))/u;
export const withoutNumbers = (piece) => ({ ...piece, lines: piece.lines.filter((line) => !NUMBERED.test(line)) });
// "Charms: 15/100", "Wandless Magic - 85 / 100", "Beast Affinity: 80%": [{ name, value, set, custom? }], with the names the scenario has.
export const skillsIn = (written, subjects = []) => {
  const known = [...Object.keys(GENERAL), ...list(subjects)];
  const found = new Map();
  for (const line of String(written ?? "").split("\n")) {
    const [, said, value] = NUMBERED.exec(line) ?? [];
    if (!said) continue;
    const name = known.find((one) => one.toLowerCase() === said.trim().toLowerCase()) ?? said.trim().slice(0, SKILL_NAME_MOST);
    const of = /\/\s*10(?!\d)/.test(line) ? Number(value) * 10 : Number(value);
    if (!found.has(name.toLowerCase())) found.set(name.toLowerCase(), { name, value: Math.max(0, Math.min(100, of)), set: true, ...(Object.hasOwn(GENERAL, name) ? {} : { custom: true }) });
  }
  const all = [...found.values()];
  return [...all.filter((one) => !one.custom), ...all.filter((one) => one.custom).slice(0, CUSTOM_MOST)];
};

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
// The first full day named in it, as YYYY-MM-DD: "May 15, 1991", "15 May 1991", "1991-05-15"; or "".
export const dayIn = (written) => {
  const said = String(written ?? "");
  const iso = /\b(\d{3,4})-(\d{2})-(\d{2})\b/.exec(said);
  const month = MONTHS.join("|");
  const a = new RegExp(`\\b(${month})\\.? (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{3,4})\\b`, "i").exec(said), b = new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${month}),? (\\d{3,4})\\b`, "i").exec(said);
  const made = (year, name, day) => `${String(year).padStart(4, "0")}-${String(MONTHS.indexOf(name.toLowerCase()) + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const found = [iso && { at: iso.index, day: iso[0] }, a && { at: a.index, day: made(a[3], a[1], a[2]) }, b && { at: b.index, day: made(b[3], b[2], b[1]) }].filter(Boolean).sort((one, other) => one.at - other.at);
  return found[0]?.day ?? "";
};
