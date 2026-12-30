/*! Orbis — one-off appointments as time advances, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, diffGameDays, isGameDate } from "./gameDates.js";
import { hasCome, isPart } from "./lifeClock.js";
import { agreedText, meetingDetails, pendingInvitations, sceneProposals } from "./invitations.js";
import { visibleRecord } from "./recordVisibility.js";

const AGREED_DAYS = 30;
const words = value => String(value ?? "").normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const includes = (value, phrase) => Boolean(phrase) && (" " + words(value) + " ").includes(" " + words(phrase) + " ");
export const appointmentDue = ({ day, part }, to, hours) => isGameDate(day) && (compareGameDates(day, to) < 0
  || day === to && (!isPart(hours) || hasCome(part, hours)));
export const appointmentNames = one => [one.who, ...String(one.others || "").split(",").map(name => name.trim()).filter(Boolean)];
export const mentionsParticipant = (person, text, who) => {
  if (includes(text, who)) return true;
  const first = words(who).split(" ")[0];
  return includes(text, first) && ![person, ...person.people].some(other =>
    words(other.name) !== words(who) && words(other.name).split(" ")[0] === first);
};
export const namesPlace = (value, place) => includes(value, place?.replace(/^the /iu, ""));
export const appointmentDetails = one => [appointmentNames(one).join(", "), one.where, one.part, one.time].filter(Boolean).join(" · ");

// Keep the agreed details visible on the saved plan even when the
// narrator leaves out the room or skips over the precise hour.
export function planOnPage(plan) {
  if (plan.pursuit) return plan.origin;
  if (!visibleRecord(plan.appointment)) return plan.text;
  const one = plan.appointment;
  const details = [...appointmentNames(one), one.where, one.part, one.time];
  return [plan.text, ...details.filter(detail => detail && !includes(plan.text, detail))].join(" · ");
}

// Page identity, not merely its date, controls whether an appointment
// survived a stop or replay. Another conversation that day is insufficient.
const accountedFor = (one, person, entries, lived, round) => {
  if (one.id && lived?.plans?.some((plan, index) => (plan.id === one.id || plan.appointment?.id === one.id)
    && entries.some(entry => entry.id === (plan.at ? "story-" + plan.at : "life-" + round + "-p" + (index + 1))))) return true;
  if (one.broken && lived?.acts?.some((act, index) => act.who === one.who && act.because?.includes(one.text)
    && entries.some(entry => entry.id === "life-" + round + "-a" + (index + 1)))) return true;
  return [...person.diary.slice(-32), ...entries].some(entry => {
    if (entry.date !== one.day || entry.id === one.scene || entry.dayKind === "appointment"
      || !visibleRecord(entry) || ["news", "heard"].includes(entry.kind)) return false;
    const text = [entry.text, entry.plan, ...(entry.lines || []).map(line => line.says)].join(" ");
    if (entry.who !== one.who && !mentionsParticipant(person, text, one.who)) return false;
    return namesPlace(text, one.where) || includes(text, one.text) || /\b(?:met up|meet as planned|as agreed|as promised|kept the appointment)\b/iu.test(text);
  });
};

// A scene inside a long advance may invite the player to meet tomorrow
// when the next written page is already a week later. Never accept on the
// player's behalf or turn a gap into a trip, dialogue or friendship change.
export function appointmentResults(person, entries, lived, { from, to, round, hours, hash, kept } = {}) {
  const agreed = [], missed = [];
  const known = new Set(person.diary.map(page => page.id));
  const invitations = [...pendingInvitations(person, from), ...entries.flatMap(entry => sceneProposals(person, entry))];
  // The ending scene is still open to the player. Earlier pages from
  // the same day, even in another writing order, have already passed.
  const last = invitations.length && entries.filter(entry => entry.date === to).sort((a, b) =>
    (a.nth ?? 99) - (b.nth ?? 99) || Number(Boolean(a.hangs)) - Number(Boolean(b.hangs))).at(-1);
  const recorded = new Set();
  for (const one of [...person.agreed, ...invitations]) {
    if (one.declined) continue;
    if (!one.day) {
      if (one.id && (diffGameDays(one.date, to) ?? 0) <= AGREED_DAYS) agreed.push(one);
      continue;
    }
    const key = [one.who, one.day, one.time, one.part, one.where, one.others, one.text].map(words).join("|");
    if (recorded.has(key)) continue;
    recorded.add(key);
    const stored = person.agreed.includes(one);
    const accepted = stored || one.accepted;
    const id = "meeting-" + Math.floor(hash(key + "|" + (one.scene || one.id)) * 4294967296).toString(36);
    const due = appointmentDue(one, to, hours);
    if (due && (known.has(id) || accountedFor(one, person, entries, lived, round))) continue;
    // Rewinding to breakfast must not turn tonight's appointment into
    // a missed one. A missed page only returns if it survived the cut.
    if (!due || !stored && one.scene === last?.id || one.day === to && kept && !kept.has(id)) {
      if (accepted) agreed.push(stored ? one : {
        id: "scene-" + one.day + "-" + agreed.length + "-" + one.scene, date: one.date, day: one.day,
        who: one.who, text: agreedText(one), ...meetingDetails(one),
      });
      continue;
    }
    if (!visibleRecord(one)) continue;
    const title = accepted ? "A missed appointment" : "An unanswered invitation";
    const text = accepted ? "The time for the appointment passed without a meeting." : "The time to meet passed without an answer to the invitation.";
    missed.push({ id, date: compareGameDates(one.day, from) < 0 ? from : one.day, round, kind: "days",
      dayKind: "appointment", title, text: appointmentDetails(one).replace(/\.$/u, "") + ". " + text, who: one.who });
  }
  return { entries: missed, agreed };
}
