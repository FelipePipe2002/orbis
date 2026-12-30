/*! Orbis — dated items and quoted payments in generated pages, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "../../runtime/gameDates.js";
import { publicText } from "../../runtime/recordVisibility.js";
import { contradictsCustody } from "./pageCustody.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => (" " + String(value || "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim() + " ");

// A name in the author's list of significant things is not a ban. Require
// both a dated introduction and a physical action, with no earlier evidence.
// A different route chosen by the player can always establish the item first.
function prematureItem(life, person, page, prior) {
  if (!isGameDate(page.date) || !life?.things?.length || !life?.story?.length) return false;
  const physical = page.text.match(/\b(?:throws?|hands?|passes?|rides?|carries|holds?|wears?|uses?|draws?|wields?|gives?|takes?) (?:the|his|her|their|your) \p{Lu}[\p{L}\p{N}’'-]*(?: \p{Lu}[\p{L}\p{N}’'-]*)*/gu);
  if (!physical) return false;
  return list(life.things).some(name => {
    if (!/^\p{Lu}/u.test(name)) return false;
    const key = fold(name);
    if (!physical.some(action => fold(action).endsWith(key)) || fold(page.told).includes(key)) return false;
    let later = false;
    for (const point of list(life.story)) {
      if (!isGameDate(point.date) || !fold([point.title, point.seen, point.truth].join(" ")).includes(key)) continue;
      if (compareGameDates(point.date, page.date) <= 0) return false;
      if (/\b(?:sen[dt]s?|sent|gives?|gets?|receives?|buys?|finds?|presents?|delivered|arrives?|gift)\b/iu.test([point.seen, point.truth].join(" "))) later = true;
    }
    if (!later) return false;
    const established = [person?.opening, person?.about, ...list(person?.facts).map(fact => fact.of),
      ...[...list(person?.diary), ...prior].flatMap(entry => [entry.text, ...list(entry.lines).map(line => line.says)])];
    return !established.some(value => fold(publicText(value)).includes(key));
  });
}

// A casual favour cannot acquire an exact tip in the campaign's currency
// merely because the price guide was available to the writer.
function inventedTip(life, page) {
  const match = page.text.match(/\b(?:i['’]ll|i will|let me) (?:give|pay|tip) you (?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|fifty) (\p{L}+) for (?:the|your|that|this)\b/iu);
  if (!match || !life?.money || /\b(?:cost|charge|fee|pay|price|money|tip|sell|buy|trade|paid|earn|wage|salary|reward)\b/iu.test(page.told)) return false;
  const unit = fold(match[1]);
  return !fold(page.told).includes(unit) && fold([life.money.unit, life.money.prices].join(" ")).includes(unit);
}

// A dispatched parcel and its covering note are two things. A page that
// leaves the object in a pocket and sends only the note loses the handoff.
function missingParcel({ told, text }) {
  if (!/\b(?:sends?|delivers?|carries|posts?|mails?) (?:the |a )?(?:package|parcel) and (?:the |a )?(?:note|letter)\b/iu.test(told)) return false;
  if (/\bwrite (?:the |a )?(?:note|letter) and (?:hand|send|mail|post|give) it to\b/iu.test(text)
    && !/\b(?:package|parcel|wrap|wrapped|enclose|both|together)\b/iu.test(text)) return true;
  const post = /\b(?:tie|give|hand|mail|post|send|attach) (?:the |a )?(?:note|letter)\b/iu.exec(text);
  if (!post) return false;
  const carried = /\bthe ([\p{L}-]+) (?:still )?in your (?:pocket|bag|satchel)\b/iu.exec(text.slice(0, post.index));
  if (!carried || !fold(told).includes(fold(carried[1]))) return false;
  const rest = text.slice(carried.index + carried[0].length);
  return !/\b(?:parcel|package|pack|wrap|enclose|take it out|both)\b/iu.test(rest)
    && !fold(rest).includes(fold(carried[1])) && /\b(?:takes? off|flies|leaves|rides? away|departs?)\b/iu.test(rest);
}

export function conflictsWithRecord(person, page, life, prior = []) {
  return Boolean(page.text) && (contradictsCustody(person, page, prior)
    || prematureItem(life, person, page, prior) || inventedTip(life, page) || missingParcel(page));
}
