/*! Orbis — reconcile the referee's short result with the finished page, AGPL-3.0-or-later (see LICENSE). */
import { performedAction } from "../../runtime/performedAction.js";
import { publicRecord, publicText } from "../../runtime/recordVisibility.js";
import { signedProse } from "./signedNotes.js";

const list = value => Array.isArray(value) ? value : [];

// A plan at a story point occurs twice in the save: in the list of
// actions and under the story's page. Keep both readings in agreement.
export function playedPlans(person, told, life) {
  const plans = new Map();
  function reconcile(plan, page) {
    if (!publicRecord(plan) || !publicRecord(page)) return { plan, page };
    const signed = text => signedProse(person, plan.text, text);
    const lines = list(page.lines).map(line => publicRecord(line) && !line.who && !line.me ? { ...line, says: signed(line.says) } : line);
    const story = signed(page.story);
    const body = lines.length ? lines.filter(line => publicRecord(line) && !line.who && !line.me).map(line => publicText(line.says)).join("\n") : story;
    const result = performedAction(body, plan.comes, life);
    const next = result ? { ...plan, comes: result.detail, ...(result.failed && plan.went === "done" ? { went: "done in part" } : {}) } : plan;
    return { plan: next, page: { ...page, story, ...(lines.length ? { lines } : {}) } };
  }
  const story = list(told.story).map(entry => {
    if (!entry.plan) return entry;
    const { page, plan } = reconcile(entry.plan, entry);
    if (entry.point?.id) plans.set(entry.point.id, plan);
    return { ...page, plan };
  });
  return { story, plans: list(told.plans).map(entry => {
    const linked = plans.get(entry.at);
    if (linked) return { ...entry, comes: linked.comes, went: linked.went };
    const { page, plan } = reconcile(entry, entry);
    return { ...page, comes: plan.comes, went: plan.went };
  }) };
}
