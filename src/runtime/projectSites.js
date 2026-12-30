/*! Orbis — keep a public project at the site of its dated decision, AGPL-3.0-or-later (see LICENSE). */
import { compareGameDates, isGameDate } from "./gameDates.js";
import { publicRecord, publicText } from "./recordVisibility.js";

const list = value => Array.isArray(value) ? value : [];
const fold = value => String(value || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const textOf = order => publicText(order?.text || order?.rawInput || order?.title);
const references = event => [...list(event?.impacts?.actionIds), event?.agency?.authorityRef].filter(Boolean);
const unique = items => {
  const different = [...new Set(items.filter(Boolean))];
  return different.length === 1 ? different[0] : null;
};
const identifies = (text, name) => name && (" " + fold(text) + " ").includes(" " + fold(name) + " ");
const placeWord = /\b(?:sites?|terminals?|landings?|ports?|harbou?rs?|docks?|berths?|airports?|airfields?|stations?|depots?|plants?|bases?|facilit(?:y|ies)|campus|warehouses?|factories|factory|mills?|bridges?|dams?|installations?|laborator(?:y|ies)|schools?|clinics?|hospitals?|yards?|tunnels?|towers?|buildings?|cent(?:er|re)s?|railways?|pipelines?|parks?|project|construction|works?)\b/giu;
const placeName = /\p{Lu}[\p{L}\p{M}'’-]*(?: (?:(?:de|do|da|del|des|dos|di|la|le|du|van|der|of|upon|el|al) )?\p{Lu}[\p{L}\p{M}'’-]*){0,5}/gu;
const venue = /\b(?:hearings?|meetings?|meet|met|conferences?|assembly|committee|summit|briefing|delegation|forum|consultation|offices?|auditors?|audit|reports?|documents?|officials?|engineers?|minister|parliament|press|management|discussion)\b/iu;
const tentative = /\b(?:if|unless|consider(?:s|ed|ing)?|discuss\w*|possib\w*|rumou?rs?|alternative|rejected|denied|might|could|would|whether|opposes?|instead of|rather than|not in)\b/iu;
const move = /\b(?:relocat(?:e|es|ed|ing|ion)|mov(?:e|es|ed|ing)|transfer(?:s|red|ring)?|change[sd]? (?:the )?(?:location|site))\b/iu;
const physical = value => Boolean(value.match(placeWord));

// Keep the spelling actually used in the report. Uppercase place names
// cover old saves and towns too small for the map. A city being mentioned
// is not enough: distinguish "a hearing in A for the clinic in B".
function mentions(value, gazetteer, owner, marker = false) {
  const text = publicText(value);
  if (!text || !physical(text) && !move.test(text)) return [];
  const mapped = gazetteer?.placesNamedIn?.(text, owner) || [];
  const names = new Map();
  for (const hit of text.matchAll(placeName)) {
    const label = hit[0].replace(/^(?:The|A|An) /u, "");
    const end = label.search(/ (?:Ferry |Rail |Research |Power )?(?:Landing|Terminal|Site|Station|Depot|Plant|Port|Bridge|Hospital|Clinic|Factory|School|Airport|Harbou?r|Facility|Project|Construction)\b/u);
    const name = end > 0 ? label.slice(0, end) : label;
    if (name.length > 1 && !physical(name) && !venue.test(name) && !/^(?:no|new|open|public|the|ferry|proposed|planned|approve|existing|rail|passenger|power|cargo|eastern|western|northern|southern|january|february|march|april|may|june|july|august|september|october|november|december)$/iu.test(name)) names.set(hit.index + hit[0].length - label.length, { name });
  }
  for (const place of mapped) {
    const index = text.toLowerCase().indexOf(place.name.toLowerCase());
    if (index < 0 || (names.get(index)?.name.length || 0) > place.name.length) continue;
    names.set(index, { ...place, name: text.slice(index, index + place.name.length) });
  }
  const places = [];
  for (const [index, record] of [...names].sort(([a], [b]) => a - b)) {
    const { name } = record;
    const left = text.slice(0, index).split(/[.!?;\n]/u).at(-1);
    const right = text.slice(index + name.length).split(/[.!?;\n]/u)[0];
    const prior = places.at(-1);
    const pair = prior && /^(?:,?\s+(?:and|to)\s+|,\s*)$/iu.test(text.slice(prior.end, index));
    const follows = /^(?:\s+(?:ferry|passenger|power|rail|public|planned|proposed|new|research|industrial|access|cargo|regional|medical)){0,3}\s+([\p{L}]+)/iu.exec(right);
    const direct = follows && physical(follows[1]) && !/^(?:works?|project|construction)$/iu.test(follows[1])
      && (record.kind || marker && !index || /\b(?:in|at|the|near|for|of|proposed|planned)\s+$/iu.test(left));
    const last = [...left.matchAll(placeWord)].at(-1);
    const between = last && left.slice(last.index + last[0].length);
    const at = /\b(?:at|in|near|outside|between|within|beside|around)\s+(?:the )?$/iu.test(left);
    const moving = move.exec(left);
    const moved = moving && /\bto\s+(?:the )?$/iu.test(left) && !venue.test(left.slice(moving.index));
    if (!pair && !direct && !moved && !(at && last && between.length < 64 && !venue.test(between))) continue;
    if (!pair && (tentative.test(left.slice(-95)) || /\b(?:originally|formerly|used to be|old site|previous site)\b/iu.test(left.slice(-60)))) continue;
    if (prior && prior.end > index || !direct && /\b(?:hearing|meeting|delegation|office)\b/iu.test(right.trimStart().split(/\s+/u)[0])) continue;
    places.push({ ...record, index, end: index + name.length, moved });
  }
  return places;
}

function site(place, gazetteer, owner) {
  const found = place.point || place.region ? place : gazetteer?.find?.(place.name, { exact: true, country: owner, kind: "city" })
    || gazetteer?.find?.(place.name, { exact: true, country: owner, kind: "region" });
  const point = found?.point;
  const region = found?.region || point && gazetteer?.regionAt?.(point);
  return { name: place.name, region: region?.id || "", point, regional: found?.kind === "region" };
}
const regionOf = (item, gazetteer) => (Number.isFinite(item?.lng) && Number.isFinite(item?.lat)
  && gazetteer?.regionAt?.([item.lng, item.lat])?.id) || item?.regionId || "";
const equivalent = (a, b) => fold(a.name) === fold(b.name) || (a.regional || b.regional) && a.region && a.region === b.region;
const approved = (decision, outcomes) => decision.source === "manual" && decision.kind !== "chat" && !decision.overdue
  && !["refused", "rejected", "postponed", "failed", "part"].includes(outcomes?.[decision.id] || decision.result?.outcome)
  && (decision.authorization
    ? ["work", "both"].includes(decision.authorization.kind) && isGameDate(decision.authorization.date) && decision.authorization.orderId
    : decision.status === "resolved" && ["done", "begun"].includes(decision.result?.outcome));

// Text identifies the physical object; action, project and storyline IDs
// identify the file. Reports may supply corroboration, never permission
// to move it. Rebuild the links on each pass, including old saves.
export function projectSites({ orders, plans, world, events, priorEvents, player, date, outcomes, gazetteer, planOf = () => null }) {
  const own = item => !player || !item?.ownerCode || item.ownerCode === player;
  const roots = orders.filter(plan => publicRecord(plan) && own(plan) && (plans.includes(plan) || !plan.authorization
    && plan.source === "manual" && plan.kind !== "chat" && /^(?:open|build|construct|install|create|found|plan|establish|commission|launch)\b/iu.test(textOf(plan))
    && physical(textOf(plan))));
  const byOrder = new Map(), byProject = new Map(), byEvent = new Map(), byStory = new Map(), byMarker = new Map();
  const files = [];
  const locations = text => [...new Map(mentions(text, gazetteer, player).map(place =>
    [fold(place.name), site(place, gazetteer, player)])).values()];
  const open = (plan, project) => {
    const fromOrder = locations(textOf(plan));
    const original = fromOrder.length ? fromOrder : locations(project?.summary || project?.name);
    const file = { plan, project, original, moves: [], disputed: new Set(), markers: [] };
    if (plan) byOrder.set(plan.id, file);
    files.push(file);
    return file;
  };
  for (const plan of roots) open(plan);
  const history = new Map(priorEvents.filter(publicRecord).map(event => [event.id, event]));
  for (const project of list(world.projects)) {
    if (!publicRecord(project) || !own(project)) continue;
    const sources = list(project.eventIds).map(id => history.get(id)).filter(Boolean);
    const plan = roots.find(one => project.mandateId === one.id)
      || roots.find(one => one.result?.eventId && list(project.eventIds).includes(one.result.eventId))
      || unique(sources.map(event => byOrder.get(planOf(event)?.id)?.plan))
      || roots.find(one => identifies(textOf(one), project.name));
    const file = byOrder.get(plan?.id) || open(null, project);
    if (!file.project || !file.original.length) file.project = project;
    if (!file.original.length) file.original = locations(project.summary);
    if (project.id) byProject.set(project.id, file);
    for (const id of list(project.eventIds)) byEvent.set(id, file);
    for (const id of list(project.linkedMarkerIds)) byMarker.set(id, file);
  }
  if (!files.length) return { events, allowBuilding: () => true, projects: list, brief: "" };
  const named = text => text && unique(files.filter(file => identifies(text, file.project?.name)));
  const fileOf = event => {
    const project = list(event?.impacts?.projectOps).map(op => byProject.get(op?.projectId || op?.project?.id) || named(op?.project?.name || op?.name));
    const explicit = [...project, byEvent.get(event?.id), ...references(event).map(id => byOrder.get(id))].filter(Boolean);
    if (explicit.length) return unique(explicit);
    return byOrder.get(planOf(event)?.id) || named([event?.title, event?.description].join(" "))
      || unique(list(event?.storylineIds).map(id => byStory.get(id)));
  };
  for (const event of [...priorEvents, ...events]) {
    if (!publicRecord(event)) continue;
    const file = fileOf(event);
    if (!file) continue;
    if (event.id) byEvent.set(event.id, file);
    for (const id of list(event.storylineIds)) byStory.set(id, byStory.has(id) && byStory.get(id) !== file ? null : file);
    if (!file.original.length && !file.project?.focus && history.get(event.id) === event) file.original = locations(event.description);
  }
  for (const marker of list(world.markers)) {
    const file = byMarker.get(marker.id) || unique(list(marker.sourceEventIds).map(id => byEvent.get(id))) || named(marker.name);
    if (!file || !own(marker)) continue;
    byMarker.set(marker.id, file);
    file.markers.push(marker);
  }
  for (const order of orders) {
    if (!publicRecord(order) || !approved(order, outcomes)) continue;
    const text = textOf(order);
    if (!move.test(text) || tentative.test(text) || /\b(?:do not|never|ask|vote on|propose|seek|request|deny|reject|pending|without)\b/iu.test(text)) continue;
    const file = order.authorization?.orderId ? byOrder.get(order.authorization.orderId) : named(text);
    const day = order.authorization?.date || order.result?.date;
    const start = file?.plan?.authorization?.date || file?.plan?.result?.date;
    if (!file || !isGameDate(day) || start && compareGameDates(day, start) < 0 ||
        order.authorization && file.plan?.status !== "resolved") continue;
    const target = mentions(text, gazetteer, player).find(place => place.moved);
    if (target) {
      byOrder.set(order.id, file);
      file.moves.push({ day, to: site(target, gazetteer, player) });
    }
  }
  const at = (file, day) => {
    const move = file.moves.filter(entry => day && compareGameDates(entry.day, day) <= 0).sort((a, b) => compareGameDates(b.day, a.day))[0];
    return move ? [move.to] : file.original;
  };
  const brief = files.filter(file => file.original.length && file.project?.name).slice(-12).map(file =>
    file.project.name + " — project site: " + at(file, date).map(place => place.name).join(", ")).join("\n");

  const reconcile = (value, file, day) => {
    if (typeof value !== "string" || !value || !file || publicText(value) !== value.trim()) return value;
    const allowed = at(file, day);
    if (!allowed.length) return value;
    let result = value.trim();
    for (const place of mentions(value, gazetteer, player).reverse()) {
      if (allowed.some(item => equivalent(site(place, gazetteer, player), item))) continue;
      file.disputed.add(fold(place.name));
      result = result.slice(0, place.index) + allowed.map(item => item.name).join(" / ") + result.slice(place.end);
    }
    return result === value.trim() ? value : result;
  };
  const wrongRegion = (item, file, day) => {
    const region = regionOf(item, gazetteer);
    if (!region || !file) return false;
    const allowed = at(file, day);
    const regions = allowed.map(place => place.region);
    if (!regions.some(Boolean) && allowed === file.original) regions.push(regionOf(file.project?.focus, gazetteer));
    if (!regions.some(Boolean) && allowed === file.original) regions.push(...file.markers.map(marker => regionOf(marker, gazetteer)));
    return regions.some(Boolean) && !regions.includes(region);
  };
  const allowBuilding = (event, entry) => {
    const item = entry.marker || entry.changes || entry;
    if (!own(item) || entry.country && player && entry.country !== player) return true;
    const city = item.city || /^city:\s*([^,]+)/iu.exec(item.at || "")?.[1]?.trim();
    const labels = city ? [city] : mentions(entry.newName || item.name, gazetteer, player, true).map(place => place.name);
    // The consequences pass sometimes attaches the building to another
    // event. Require a shared identity as well as the disputed city.
    const file = byMarker.get(entry.markerId || item.id) || byProject.get(entry.projectId || item.projectId)
      || named(item.name) || fileOf(event) || unique(files.filter(candidate => labels.some(label => candidate.disputed.has(fold(label)))
        && candidate.markers.some(marker => marker.kind === item.kind && fold(marker.name).split(" ").filter(word => word.length > 3 && identifies(item.name, word)).length >= 2)));
    if (!file) return true;
    const day = event?.date || date;
    const allowed = at(file, day);
    return !wrongRegion(item, file, day) && (!allowed.length || labels.every(name => allowed.some(place => equivalent(site({ name }, gazetteer, player), place))));
  };
  const projects = (ops, event = {}) => list(ops).map(op => {
    if (!op) return op;
    const item = op.project && typeof op.project === "object" ? op.project : op.patch || op;
    const file = byProject.get(op.projectId || item.id) || named(item.name || op.name) || fileOf(event);
    if (!file || !own(item)) return op;
    const day = event.date || date;
    const patch = { ...item };
    // An approved move can arrive as a progress update with no rewritten
    // summary. Keep the public board in step with that decision as well.
    if (file.project?.id === (op.projectId || item.id) && op.patch && at(file, day) !== file.original
        && !patch.summary && !patch.description && file.project.summary) patch.summary = file.project.summary;
    for (const key of ["summary", "description", "lastUpdate", "note"]) if (patch[key]) patch[key] = reconcile(patch[key], file, day);
    if (wrongRegion(patch.focus, file, day)) delete patch.focus;
    return item === op ? patch : { ...op, [item === op.project ? "project" : "patch"]: patch };
  });
  const reports = events.map(event => {
    const file = fileOf(event);
    if (!file || !publicRecord(event)) return event;
    const report = { ...event };
    for (const key of ["title", "description", "digest"]) if (report[key]) report[key] = reconcile(report[key], file, event.date || date);
    if (event.places && file.disputed.size) report.places = list(event.places).filter(place => {
      const name = typeof place === "string" ? place.replace(/^city:\s*/iu, "").split(",")[0] : place?.name;
      return !file.disputed.has(fold(name)) || identifies(report.title + " " + report.description, name);
    });
    return report;
  });
  const checked = reports.map(event => {
    const impacts = event.impacts;
    if (!impacts?.markerOps?.length && !impacts?.projectOps?.length) return event;
    return { ...event, impacts: { ...impacts,
      ...(impacts.markerOps?.length ? { markerOps: impacts.markerOps.filter(op => op && allowBuilding(event, op)) } : {}),
      ...(impacts.projectOps?.length ? { projectOps: projects(impacts.projectOps, event) } : {}),
    } };
  });
  return { events: checked, allowBuilding, projects, brief };
}
