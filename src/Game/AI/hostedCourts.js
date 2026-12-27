import { courtOf, dealingsWithOthers, FEELS, planCourts, PLAN_KINDS } from "../../runtime/courts.js";

const line = (value, max = 200) => typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, max) : "";
const same = (a, b) => line(a).toLowerCase() === line(b).toLowerCase();

// Never add a second request or displace a due agent report to consult a court.
export const hostedCourts = (world, { player, round, orders, events, to, days, room }) => {
  if (!player || !room) return null;
  const { guests, finished, found } = planCourts(world, { player, round, orders, events, to, days, letters: false, most: 2 });
  if (!(guests.length || finished.length || found.length)) return null;
  // No undiscovered, ongoing plan goes into the request. Only plans coming
  // to fruition are given to the writer. Rumours and inquiries stay in Intelligence.
  const rows = guests.map(({ name, move }) => {
    const prior = courtOf(world, name);
    return {
      name, mayPlan: move === "secret", wants: prior?.wants, fears: prior?.fears,
      sees: prior?.sees, recent: prior?.memory?.slice(-2), dealings: dealingsWithOthers(world, name, player).slice(0, 1),
    };
  });
  const block = [
    "[Foreign governments] Write one governments entry per country below. Keep each goal (wants), concern (fears), view of the player (sees) and one dated public development worth remembering (remembers) brief. Set feels from public dealings alone.",
    "Only for mayPlan, optionally give kind and secret (a concrete new plan for the next three months against the player). Never mention a secret in public fields, news, orders or recollections.",
    JSON.stringify(rows),
    ...finished.map(({ country, plan }) => `Due on ${plan.endsBy}: ${country} — ${plan.text}. If it comes out on or after that day, give the public event's exact title in outcome for ${country}.`),
  ].join("\n");
  return { block, guests, player, to, finished, found };
};

export const readHostedCourts = (job, payload, addDays) => {
  if (!job || (payload?.stopDate && payload.stopDate !== job.to)) return null;
  const rows = Array.isArray(payload?.governments) ? payload.governments : [];
  const events = Array.isArray(payload?.events) ? payload.events : [];
  const answerFor = (name) => rows.find((row) => same(name, row?.country));
  const minds = [];
  for (const { name, move } of job.guests) {
    const row = answerFor(name);
    if (!row) continue;
    const secret = line(row.secret, 260);
    const visible = (key) => {
      const value = line(row[key]);
      return secret && value.toLowerCase().includes(secret.toLowerCase()) ? "" : value;
    };
    const mind = { name, wants: visible("wants"), fears: visible("fears"), sees: visible("sees"), remembers: visible("remembers") };
    if (mind.remembers && Object.hasOwn(FEELS, row.feels)) mind.feels = row.feels;
    if (move === "secret" && Object.hasOwn(PLAN_KINDS, row.kind) && secret.length >= 20
        && !events.some((event) => JSON.stringify(event)?.toLowerCase().includes(secret.toLowerCase()))) {
      mind.plan = { text: secret, kind: row.kind, against: job.player, endsBy: addDays(job.to, 90) };
    }
    if (mind.plan || mind.wants || mind.fears || mind.sees || mind.remembers) minds.push(mind);
  }
  const finished = job.finished.flatMap(({ country, plan }) => {
    const title = line(answerFor(country)?.outcome);
    const event = title && events.find((entry) => same(entry?.title, title) && entry?.date >= plan.endsBy && entry.date <= job.to);
    return event ? [{ country, plan, title: event.title, date: event.date }] : [];
  });
  return { minds, finished, found: job.found };
};
