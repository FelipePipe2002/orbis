/*! Orbis — locating a character. AGPL-3.0-or-later (see LICENSE). */
import test from "node:test";
import assert from "node:assert/strict";
import { homePoint, openingPoint, pagePoints, withPagePoints, withPersonPoint } from "./personPin.js";
import { withTakenBack, keepBack } from "../../runtime/lifeBack.js";
import { normalizePerson } from "../../runtime/person.js";

const atlas = {
  countryName: s => ["South Haven", "Fjordland", "Isles"].includes(s) ? s : "",
  samePolity: (a, b) => a === b,
  regionAt: ([x]) => x < 0 ? { owner: "Isles", id: "a" } : { owner: "Fjordland", id: "b" },
  find: name => name === "Green Lake" ? { kind: "city", name, point: [11, 62] } : null,
  worldCities: () => [], worldCitiesArrived: async () => false,
  capitalOf: () => ({ name: "Central", point: [-2, 51] }),
};
const town = "The Hermitage, northern Fjordland";
const school = { name: "The Island", country: "Fjordland", lng: 8, lat: 71 };
const home = { name: "Haven", country: "Fjordland", lng: 2, lat: 58 };
const life = { stages: { day: "09-01", names: ["First", "Second", "Third"], place: { from: "09-01", to: "06-27", town: school.name } } };
const student = { name: "Kit", people: [], town: home.name, place: school, entered: "2000-09-01",
  diary: [{ date: "2000-08-30", at: home }] };

test("departure scenes keep the old venue while the marker goes on to the new residence", async () => {
  const calendar = { stages: { ...life.stages, place: { ...life.stages.place, lives: "Meals in the old refectory." } },
    story: [
      { id: "farewell", date: "06-28", yearly: { from: 2001 }, where: "The old refectory and the ferry home" },
      { id: "train", date: "2001-09-01", part: "morning", where: "Central station and the express train" },
      { id: "unpack", date: "2001-09-01", part: "evening", where: school.name },
    ] };
  const pages = [
    { id: "story-farewell@2001", date: "2001-06-28", text: "The bell rings. The ferry still waits outside." },
    { id: "meet", date: "2001-06-28", text: "Your family has supper ready." },
    { id: "story-train", date: "2001-09-01", text: "You search the platform for a porter." },
    { id: "story-unpack", date: "2001-09-01", text: "The dormitory smells of new paint." },
  ].map(page => ({ kind: "story", title: "A journey", ...page }));
  const saved = async batch => {
    const options = { life: calendar, from: "2001-06-26", loadMap: () => atlas };
    const pins = await pagePoints(student, batch, options);
    const placed = withPagePoints({ ...student, diary: batch }, batch, pins, options);
    return normalizePerson(JSON.parse(JSON.stringify(placed)));
  };
  const departed = await saved(pages.slice(0, 1));
  assert.deepEqual(departed.diary[0].at, school);
  assert.deepEqual(departed.place, home);
  assert.equal(departed.latitude, home.lat);
  const back = await saved(pages);
  assert.deepEqual(back.diary.map(page => page.at), [school, home, home, school]);
  assert.deepEqual(back.place, school);
  const arrived = await saved([{ ...pages[0], text: "You arrive in Haven." }]);
  assert.deepEqual(arrived.diary[0].at, home);
  const detour = await saved([{ ...pages[0], text: "You arrive in Green Lake." }]);
  assert.equal(detour.diary[0].at.name, "Green Lake");
  assert.equal(detour.place.name, "Green Lake");
});

test("a skip spanning both edges of a break pins each retained page to that day's residence", async () => {
  const pages = [
    { date: "2001-06-27", text: "The last lesson begins." },
    { date: "2001-06-28", text: "You spend the day with family." },
    { date: "2001-07-12", kind: "heard", text: "You arrive in Green Lake." },
    { date: "2001-07-31", text: "The post arrives." },
    { date: "2001-07-31", kind: "skill" },
    { date: "2001-09-01", text: "The new year begins." },
    { date: "2001-09-02", text: "The first class begins." },
  ];
  const options = { life, country: home.country, from: "2001-06-04", loadMap: () => assert.fail("both locations are known") };
  assert.deepEqual(await pagePoints(student, pages, options), [school, home, home, home, home, school, school]);
  assert.deepEqual(await pagePoints(student, pages.slice(0, 4), options), [school, home, home, home]);
  assert.equal(student.place, school);
  assert.equal(pages.some(page => page.at), false);
});

test("a real trip at the change of term overrides the default until the next change", async () => {
  const pages = [
    { date: "2001-06-27" }, { date: "2001-06-28", text: "You arrive in Green Lake." },
    { date: "2001-07-20", text: "You wait for an answer." }, { date: "2001-09-02" },
  ];
  const pins = await pagePoints(student, pages, { life, country: home.country, from: "2001-06-25", loadMap: () => atlas });
  assert.deepEqual(pins.map(pin => pin.name), [school.name, "Green Lake", "Green Lake", school.name]);
  const away = { ...student, place: pins[1] };
  const next = await pagePoints(away, [pages[2]], { life, from: "2001-07-05", loadMap: () => assert.fail("no move") });
  assert.equal(next[0], away.place);
});

test("a configured residence only needs locating once, and only while enrolled", async () => {
  const pages = ["2001-07-01", "2001-09-01", "2002-07-01", "2002-09-01", "2003-07-01", "2003-09-01"].map(date => ({ date }));
  let calls = 0;
  const options = { life, from: "2001-06-20", country: home.country, loadMap: () => atlas, locate: name => {
    assert.equal(name, home.name);
    calls++;
    return { longitude: home.lng, latitude: home.lat };
  } };
  const other = { ...student, diary: [{ at: { ...home, country: "Isles", lng: -10 } }] };
  assert.deepEqual(await pagePoints(other, pages, options), [home, school, home, school, home, home]);
  assert.equal(calls, 1);
  for (const inactive of [{ ...other, entered: "" }, { ...other, company: { with: ["Jo"] } }]) {
    assert.deepEqual(await pagePoints(inactive, pages, options), pages.map(() => school));
  }
  assert.equal(calls, 1);
});
test("a qualified fictional home uses its country even in a foreign campaign", async () => {
  const pin = await homePoint(atlas, "Isles", town, { locate: async (name, country) => {
    assert.equal(name, "The Hermitage");
    assert.equal(country, "Fjordland");
    return { longitude: 15, latitude: 68 };
  } });
  assert.deepEqual(pin, { name: town, country: "Fjordland", lng: 15, lat: 68 });
});
test("a conflicting model point or province cannot turn an unknown place into the default capital", async () => {
  assert.equal(await homePoint(atlas, "Isles", town, { locate: async () => ({ longitude: -2, latitude: 51 }) }), null);
  assert.equal(await homePoint(atlas, "Isles", "Uncharted", { locate: async () => null }), null);
  const fallback = await homePoint(atlas, "Isles", "");
  assert.equal(fallback.country, "Isles");
  assert.equal(fallback.name, "Central");
});
test("a real map town can be outside the campaign country", async () => {
  assert.equal((await homePoint(atlas, "Isles", "Green Lake")).country, "Fjordland");
});
test("a trip updates the page and person together and can be undone", () => {
  const home = { name: town, country: "Fjordland", lng: 15, lat: 68 };
  const away = { name: "Dock", country: "Isles", lng: -3, lat: 54 };
  const person = { latitude: home.lat, place: home, town, diary: [{ id: "1", text: "The harbour." }] };
  const arrived = withPersonPoint({ ...person, diary: [{ ...person.diary[0], lines: [{ me: true, says: "I go" }] }] }, away, "1");
  assert.equal(arrived.place, away);
  assert.equal(arrived.diary[0].at, away);
  assert.equal(arrived.town, town);
  assert.equal(arrived.latitude, 54);
  const written = keepBack({ person }, { person: arrived }, { page: "1", line: 0, round: 1 });
  const original = withTakenBack(JSON.parse(JSON.stringify(written)), { page: "1", line: 0 });
  assert.deepEqual(original.person, person);
});

test("only a narrated arrival moves the diary pin and subsequent pages follow it", async () => {
  const place = { name: "Wood", country: "Fjordland", lng: 1, lat: 66 };
  const arrival = { name: "Green Lake", country: "Fjordland", lng: 11, lat: 62 };
  const person = { name: "Lou", place, people: [] };
  const trip = "You arrive in Green Lake.";
  const pages = [
    { lines: [{ me: true, says: trip }, { who: "May", says: trip }] },
    { kind: "heard", text: trip },
    { lines: [{ says: trip }] },
    { text: "The streets are quiet." },
  ];
  const points = await pagePoints(person, pages, { loadMap: () => atlas, country: "Isles" });
  assert.deepEqual(points, [place, place, arrival, arrival]);
  assert.equal(points[0], place);
  assert.equal(points[2], points[3]);
  assert.equal(person.place, place);
});
test("a second pass resolves the first journey when the world atlas loads late", async () => {
  let ready = false;
  const gazetteer = { ...atlas, worldCities: name => ready && name === "West" ? [[-7, 57]] : [],
    worldCitiesArrived: async () => { ready = true; return true; } };
  const person = { name: "Lu", place: null, people: [] };
  const points = await pagePoints(person, [{ text: "You reach West." }, {}], { loadMap: () => gazetteer, country: "Isles" });
  assert.deepEqual(points[0], { name: "West", country: "Isles", lng: -7, lat: 57 });
  assert.equal(points[1], points[0]);
});

test("an authored country can override an unrelated starting town even without a mapped city", async () => {
  const initial = { name: "Central", country: "Isles", lng: -2, lat: 51 };
  const home = { name: town, country: "Fjordland", lng: 15, lat: 68 };
  const opening = "July 8, 1982 — The Hermitage, Fjordland. Birds are singing.";
  const unexpected = () => assert.fail("no estimate when the original pin already matches");
  assert.equal(await openingPoint(atlas, opening, home, { locate: unexpected }), home);
  for (const written of [opening, "I start in a forest in northern Fjordland."]) {
    const placed = await openingPoint(atlas, written, initial, { locate: async (_, country, label) => {
      assert.equal(country, "Fjordland");
      assert.match(label, /Fjordland/);
      return { longitude: 13, latitude: 66 };
    } });
    assert.deepEqual([placed.country, placed.lng, placed.lat], ["Fjordland", 13, 66]);
  }
  assert.equal(await openingPoint(atlas, "Birds, trees and clouds.", initial, { locate: unexpected }), initial);
});

test("the end-of-period hint cannot move an earlier page before the train arrives", async () => {
  const place = { name: "Central", country: "Fjordland", lng: 1, lat: 66 };
  const person = { name: "Ro", place, people: [], back: { name: "Old", lng: 5, lat: 70 } };
  const pages = ["You leave Central for Green Lake.", "You are still on the train.", "You arrive in Green Lake."].map(text => ({ text }));
  const pins = await pagePoints(person, pages, { loadMap: () => atlas, where: "Green Lake, Fjordland" });
  assert.deepEqual(pins.map(point => point.name), ["Central", "Central", "Green Lake"]);
  assert.equal(withPersonPoint(person, pins[0]).back, person.back);
  assert.equal(withPersonPoint(person, pins[2]).back, undefined);
});

test("a conversation never needs to load the map to stay where it is", async () => {
  const place = { name: "Haven", country: "Isles", lng: -5, lat: 51 };
  const pages = [{ lines: [{ who: "Jo", says: "You arrive in Green Lake." }, { says: "You wait." }] }];
  const pins = await pagePoints({ place }, pages, { loadMap: () => assert.fail("unnecessary atlas") });
  assert.equal(pins[0], place);
});
